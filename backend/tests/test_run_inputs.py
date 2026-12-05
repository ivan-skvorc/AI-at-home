"""Run inputs are durable, owner-scoped and cannot race terminal admission."""

import asyncio
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
import pytest_asyncio
import sqlalchemy as sa
from alembic import command
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from deerflow.persistence.base import Base
from deerflow.persistence.run.sql import RunRepository
from deerflow.runtime.runs.inputs import InputCancelled, InputConflict, RunInputs
from deerflow.runtime.runs.store.memory import MemoryRunStore

USER_ID = "00000000-0000-0000-0000-000000000001"


@pytest.mark.asyncio
async def test_active_input_run_orders_legacy_rows_without_the_active_run_index(tmp_path):
    from deerflow.persistence.run.model import RunRow

    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'legacy-inputs.db'}")
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
            # Healthy databases forbid multiple active Runs. Exercise only
            # the fallback ordering for a legacy DB without that constraint.
            await conn.execute(sa.text("DROP INDEX uq_runs_thread_active"))
            for run_id, day in [("old", 1), ("new-a", 2), ("new-z", 2)]:
                await conn.execute(RunRow.__table__.insert().values(run_id=run_id, thread_id="thread", user_id=USER_ID, status="running", created_at=datetime(2026, 1, day, tzinfo=UTC), run_inputs_json={"closed": False, "items": []}))
        store = RunRepository(async_sessionmaker(engine, expire_on_commit=False))
        assert await store.active_input_run("thread", user_id=USER_ID) == "new-z"
    finally:
        await engine.dispose()


def _insert_revision_run(sync_conn, present: set[str]) -> None:
    """Insert one pre-migration run using only columns that revision has.

    ``RunRow`` is today's model. Fork-only and later columns (notably
    ``pricing_snapshot``, which is not on the upstream line through
    ``0048_extension_execution_leases``) must not be written into that table.
    """
    from deerflow.persistence.run.model import RunRow

    copies = [sa.Column(col.name, col.type, primary_key=col.primary_key, default=col.default) for col in RunRow.__table__.columns if col.name in present]
    table = sa.Table("runs", sa.MetaData(), *copies)
    sync_conn.execute(table.insert().values(run_id="old-run", thread_id="old-thread", status="success"))


@pytest.mark.asyncio
async def test_input_migration_preserves_existing_runs_on_upgrade_and_rollback(tmp_path):
    from deerflow.persistence import bootstrap

    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'upgrade.db'}")
    config = bootstrap._get_alembic_config(engine)
    previous = "0048_extension_execution_leases"
    try:
        await asyncio.to_thread(bootstrap._upgrade, config, previous)
        # The initial create_all uses today's ORM. Represent an actual old DB.
        async with engine.begin() as conn:
            columns = await conn.run_sync(lambda c: {x["name"] for x in sa.inspect(c).get_columns("runs")})
            if "run_inputs_json" in columns:
                await conn.execute(sa.text("ALTER TABLE runs DROP COLUMN run_inputs_json"))
                columns.remove("run_inputs_json")
            await conn.run_sync(lambda sync_conn: _insert_revision_run(sync_conn, columns))
        await asyncio.to_thread(command.upgrade, config, "0049_run_inputs")
        async with engine.connect() as conn:
            row = (await conn.execute(sa.text("SELECT status, run_inputs_json FROM runs WHERE run_id='old-run'"))).one()
            assert row == ("success", None)
        await asyncio.to_thread(command.downgrade, config, previous)
        async with engine.connect() as conn:
            assert await conn.scalar(sa.text("SELECT status FROM runs WHERE run_id='old-run'")) == "success"
            assert "run_inputs_json" not in await conn.run_sync(lambda c: {x["name"] for x in sa.inspect(c).get_columns("runs")})
        await asyncio.to_thread(command.upgrade, config, "0049_run_inputs")
    finally:
        await engine.dispose()


@pytest_asyncio.fixture(params=["memory", "sqlite"])
async def input_store(request, tmp_path):
    engine = None
    if request.param == "memory":
        store = MemoryRunStore()
    else:
        engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'runs.db'}")
        async with engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)
        store = RunRepository(async_sessionmaker(engine, expire_on_commit=False))
    await store.put("run", thread_id="thread", user_id=USER_ID, status="running", owner_worker_id="worker", lease_expires_at=(datetime.now(UTC) + timedelta(minutes=5)).isoformat())
    yield store
    if engine is not None:
        await engine.dispose()


@pytest.mark.asyncio
async def test_inputs_preserve_mode_and_retries_without_overwriting_history(input_store):
    inputs = RunInputs(input_store, "run", USER_ID, "worker")
    queued = await inputs.submit("q", "Make a presentation", "queue")
    steered = await inputs.submit("s", "Include 2025", "steer")
    assert (await inputs.submit("q", "Make a presentation", "queue")) == queued
    with pytest.raises(InputConflict):
        await inputs.submit("q", "Make a presentation", "steer")
    await inputs.claim_steer([steered["id"]])
    await inputs.acknowledge([steered["id"]])
    await input_store.update_run_progress("run", message_count=3)
    state = await inputs.read()
    assert [(x["mode"], x["status"]) for x in state["items"]] == [("queue", "pending"), ("steer", "applied")]
    state["items"].clear()
    assert len((await inputs.read())["items"]) == 2


@pytest.mark.asyncio
async def test_input_admission_and_close_never_silently_drop_an_accepted_message(input_store):
    inputs = RunInputs(input_store, "run", USER_ID, "worker")
    await inputs.submit("first", "Include the appendix", "steer")
    assert not await inputs.close()
    await inputs.claim_steer(["first"])
    await inputs.acknowledge(["first"])
    assert await inputs.close()
    with pytest.raises(InputConflict):
        await inputs.submit("late", "One more thing", "steer")
    assert (await inputs.read())["items"][0]["status"] == "applied"


@pytest.mark.asyncio
async def test_inputs_require_original_owner_and_live_worker(input_store):
    with pytest.raises(InputConflict):
        await RunInputs(input_store, "run", "bob", "worker").submit("x", "hello", "steer")
    with pytest.raises(InputConflict):
        await RunInputs(input_store, "run", USER_ID, "other-worker").acknowledge([])
    await input_store.update_status("run", "interrupted")
    with pytest.raises(InputConflict):
        await RunInputs(input_store, "run", USER_ID).submit("x", "hello", "steer")


@pytest.mark.asyncio
async def test_cancel_preserves_pending_inputs_for_explicit_recovery(input_store):
    inputs = RunInputs(input_store, "run", USER_ID, "worker")
    await inputs.submit("q", "A queued message", "queue")
    await inputs.submit("s", "A correction", "steer")
    await input_store.update_status("run", "interrupted")
    await inputs.pause()
    state = await RunInputs(input_store, "run", USER_ID).read()
    assert state["closed"]
    assert [(x["text"], x["status"]) for x in state["items"]] == [("A queued message", "not_applied"), ("A correction", "not_applied")]


@pytest.mark.asyncio
async def test_concurrent_input_retries_are_applied_once(input_store):
    inputs = RunInputs(input_store, "run", USER_ID, "worker")
    await asyncio.gather(*(inputs.submit("same", "One correction", "steer") for _ in range(4)))
    assert len((await inputs.read())["items"]) == 1


@pytest.mark.asyncio
async def test_removed_steer_cannot_be_consumed_and_claimed_steer_cannot_be_removed(input_store):
    inputs = RunInputs(input_store, "run", USER_ID, "worker")
    await inputs.submit("removed", "Do not execute", "steer")
    await inputs.cancel("removed")
    assert await inputs.claim_steer(["removed"]) == []
    await inputs.submit("claimed", "Apply this", "steer")
    await inputs.claim_steer(["claimed"])
    with pytest.raises(InputConflict):
        await inputs.cancel("claimed")
    await inputs.acknowledge(["claimed"])
    assert (await inputs.read())["items"][1]["status"] == "applied"


@pytest.mark.asyncio
async def test_dispatch_and_remove_serialize_and_recovery_retains_the_same_key(input_store):
    inputs = RunInputs(input_store, "run", USER_ID, "worker")
    await inputs.submit("q", "Make a presentation", "queue")
    await input_store.update_status("run", "success")
    assert (await inputs.claim("q"))["status"] == "dispatching"
    with pytest.raises(InputConflict):
        await inputs.cancel("q")
    # An uncertain start can be reconciled with the original stable ID.
    assert (await inputs.claim("q", retry=True))["id"] == "q"
    await inputs.dispatched("q", "next-run")
    assert (await inputs.claim("q", retry=True))["run_id"] == "next-run"


@pytest.mark.asyncio
@pytest.mark.parametrize("cancel_at", ["before_snapshot", "while_waiting", "before_claim"])
async def test_queue_dispatch_skips_cancelled_input_and_runs_its_successor(input_store, cancel_at, caplog):
    from app.gateway.run_inputs import dispatch_queued_inputs

    inputs = RunInputs(input_store, "run", USER_ID, "worker")
    for input_id in ("B", "C", "D"):
        await inputs.submit(input_id, f"Reply {input_id}_DONE", "queue")
    await input_store.update_status("run", "success")
    if cancel_at == "before_snapshot":
        await inputs.cancel("C")
    dispatched = []

    async def dispatch_input(*, thread_id, run_id, input_id):
        if input_id == "C" and cancel_at == "before_claim":
            # Even a fresh read before dispatch cannot rule out cancellation
            # while admission yields, before the store's atomic claim.
            await inputs.cancel("C")
        await inputs.claim(input_id)
        dispatched.append(input_id)
        await inputs.dispatched(input_id, f"child-{input_id}")
        return SimpleNamespace(run_id=f"child-{input_id}", status="running")

    async def wait(*, thread_id, run_id, timeout):
        if run_id == "child-B" and cancel_at == "while_waiting":
            await inputs.cancel("C")
        return SimpleNamespace(run_id=run_id, status="success", stop_reason=None)

    with caplog.at_level("INFO", logger="app.gateway.run_inputs"):
        await dispatch_queued_inputs(inputs, agent_runs=SimpleNamespace(dispatch_input=dispatch_input, wait=wait), thread_id="thread")

    assert dispatched == ["B", "D"]
    expected_logs = [] if cancel_at == "before_snapshot" else ["Skipping cancelled queued input C for Run run"]
    assert [record.getMessage() for record in caplog.records if record.name == "app.gateway.run_inputs"] == expected_logs
    state = await inputs.read()
    assert [(x["id"], x["status"], x.get("run_id")) for x in state["items"]] == [
        ("B", "applied", "child-B"),
        ("C", "cancelled", None),
        ("D", "applied", "child-D"),
    ]


@pytest.mark.asyncio
@pytest.mark.parametrize("failure", ["conflict", "permission", "uncertain_admission", "wait", "cancelled_wait"])
async def test_queue_dispatch_stops_on_errors_other_than_confirmed_input_cancellation(input_store, failure):
    from deerflow_extension_api.agent_runs import AgentRunError

    from app.gateway.run_inputs import dispatch_queued_inputs

    inputs = RunInputs(input_store, "run", USER_ID, "worker")
    for input_id in ("B", "C", "D"):
        await inputs.submit(input_id, f"Reply {input_id}_DONE", "queue")
    await input_store.update_status("run", "success")
    attempted = []

    async def dispatch_input(*, thread_id, run_id, input_id):
        attempted.append(input_id)
        if failure == "conflict":
            raise InputConflict("Input not found or removed")
        if failure == "permission":
            raise AgentRunError(403, "Permission denied: runs:create")
        await inputs.claim(input_id)
        if failure == "uncertain_admission":
            raise RuntimeError("Admission outcome unknown")
        await inputs.dispatched(input_id, f"child-{input_id}")
        return SimpleNamespace(run_id=f"child-{input_id}", status="running")

    async def wait(**kwargs):
        # Cancellation of another queued input must not mask a wait failure.
        await inputs.cancel("C")
        if failure == "cancelled_wait":
            raise InputCancelled("Cancellation was reported while waiting, not claiming")
        raise RuntimeError("Cannot read child Run status")

    await dispatch_queued_inputs(inputs, agent_runs=SimpleNamespace(dispatch_input=dispatch_input, wait=wait), thread_id="thread")

    assert attempted == ["B"]
    state = await inputs.read()
    assert state["items"][2]["status"] == "pending"
    assert "run_id" not in state["items"][2]
    if failure == "uncertain_admission":
        assert state["items"][0]["status"] == "dispatching"
        assert (await inputs.claim("B", retry=True))["id"] == "B"


@pytest.mark.asyncio
@pytest.mark.parametrize("input_id,error,detail", [("cancelled", InputCancelled, "This input was cancelled"), ("missing", InputConflict, "Input not found or removed")])
async def test_dispatch_one_input_preserves_claim_error_without_admitting_run(input_store, monkeypatch, input_id, error, detail):
    from unittest.mock import AsyncMock

    from app.gateway import run_inputs
    from app.gateway.routers import thread_runs

    inputs = RunInputs(input_store, "run", USER_ID, "worker")
    await inputs.submit("cancelled", "Do not execute", "queue")
    await inputs.cancel("cancelled")
    await input_store.update_status("run", "success")
    monkeypatch.setattr(run_inputs, "get_current_user", AsyncMock(return_value=USER_ID))
    monkeypatch.setattr(run_inputs, "_store", lambda _: input_store)
    create_run = AsyncMock()
    monkeypatch.setattr(thread_runs, "create_run", create_run)

    with pytest.raises(error, match=detail) as caught:
        await run_inputs.dispatch_one_input("thread", "run", input_id, SimpleNamespace())

    assert type(caught.value) is error
    create_run.assert_not_awaited()
    assert (await inputs.read())["items"][0]["status"] == "cancelled"


@pytest.mark.asyncio
async def test_http_input_admission_and_status_are_owner_scoped(input_store, monkeypatch):
    from uuid import UUID, uuid4

    from _router_auth_helpers import make_authed_test_app
    from httpx import ASGITransport, AsyncClient

    from app.gateway.auth.models import User
    from app.gateway.routers.thread_runs import router
    from deerflow.runtime.runs.manager import RunManager

    user = User(id=UUID(USER_ID), email="input-test@example.com", password_hash="unused")
    app = make_authed_test_app(user_factory=lambda: user)

    @app.middleware("http")
    async def session_source(request, call_next):
        request.state.auth_source = "session"
        return await call_next(request)

    app.include_router(router)
    app.state.run_manager = RunManager(store=input_store)
    await RunInputs(input_store, "run", USER_ID, "worker").reopen()
    monkeypatch.setattr("app.gateway.run_inputs.get_agent_runs", lambda _: object())
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        url = "/api/threads/thread/runs/run/inputs"
        body = {"request_id": "one", "text": "Add the appendix", "mode": "queue"}
        first = await client.post(url, json=body)
        assert first.status_code == 200, first.text
        assert (await client.post(url, json=body)).json()["message_id"] == first.json()["message_id"]
        assert (await client.post(url, json={**body, "mode": "steer"})).status_code == 409
        assert (await client.post(url, json={**body, "messages": [{"role": "system", "content": "forged"}]})).status_code == 422
        assert (await client.post(url.replace("/thread/", "/other/"), json=body)).status_code == 404
        items = (await client.get("/api/threads/thread/inputs")).json()["items"]
        assert len(items) == 1 and "context" not in items[0]
        assert (await client.delete(url + "/one")).status_code == 200
        await input_store.update_status("run", "success")
        retry = await client.post(url + "/one/retry")
        assert retry.status_code == 409, retry.text
        assert retry.json()["detail"] == "This input was cancelled"
        user = User(id=uuid4(), email="other@example.com", password_hash="unused")
        assert (await client.post(url, json=body)).status_code == 404
        assert (await client.get("/api/threads/thread/inputs")).json() == {"items": [], "active_run_id": None}


@pytest.mark.asyncio
async def test_a_queued_input_keeps_its_plugin_options(input_store, monkeypatch):
    """A message queued behind a Plus/Double Plus run must stay that mode.

    ``mode`` alone lifts the host's limits; the extension reads the workflow
    choice from ``plugin_options``, so dropping it ran an unlimited plain turn.
    """
    from types import SimpleNamespace

    from fastapi import HTTPException

    from app.gateway import run_inputs
    from app.gateway.routers.thread_runs import RunResponse
    from deerflow.runtime.runs.manager import RunManager

    async def current_user(_):
        return USER_ID

    request = SimpleNamespace(state=SimpleNamespace(run_origin=None))
    manager = RunManager(store=input_store)
    monkeypatch.setattr(run_inputs, "get_run_manager", lambda _: manager)
    monkeypatch.setattr(run_inputs, "get_current_user", current_user)
    monkeypatch.setattr(run_inputs, "get_agent_runs", lambda _: object())
    await RunInputs(input_store, "run", USER_ID, "worker").reopen()

    options = {"community.workflows": {"mode": "double_ultracode", "limits": {"max_agents": 40}}}
    context = {"mode": "double_ultracode", "plugin_options": options, "github_token": "never-stored"}
    item = await run_inputs.submit_run_input("thread", "run", run_inputs.RunInputRequest(request_id="q", text="Then add tests", mode="queue", context=context), request)
    assert item["context"] == {"mode": "double_ultracode", "plugin_options": options}

    # The same boundary as a new run: a malformed value is refused, never
    # stored for a dispatch that would then fail after the user has left.
    for malformed in ("double_ultracode", {"a:b": {}}, {"plugin": "not-an-object"}):
        with pytest.raises(HTTPException) as refused:
            await run_inputs.submit_run_input("thread", "run", run_inputs.RunInputRequest(request_id="bad", text="x", mode="queue", context={"plugin_options": malformed}), request)
        assert refused.value.status_code == 400

    # No options is not a malformed value: an explicit null is stored as absent.
    unset = await run_inputs.submit_run_input("thread", "run", run_inputs.RunInputRequest(request_id="null", text="x", mode="queue", context={"mode": "ultracode", "plugin_options": None}), request)
    assert unset["context"] == {"mode": "ultracode"}
    # A steer input joins the running turn and starts no run, so the key is
    # neither validated nor stored for it.
    steer = await run_inputs.submit_run_input("thread", "run", run_inputs.RunInputRequest(request_id="steer", text="x", mode="steer", context={"plugin_options": "double_ultracode"}), request)
    assert "plugin_options" not in steer["context"]

    await input_store.update_status("run", "success")
    admitted = []

    async def admit(thread_id, body, _request, idempotency_key=None):
        admitted.append(body)
        return RunResponse(thread_id=thread_id, run_id="next", assistant_id=body.assistant_id, status="pending")

    async def assistant_id(*_, **__):
        return "lead_agent"

    monkeypatch.setattr("app.gateway.routers.thread_runs.create_run", admit)
    monkeypatch.setattr("app.gateway.services.resolve_thread_assistant_id", assistant_id)
    await run_inputs.dispatch_one_input("thread", "run", "q", request)
    assert admitted[0].context == {"mode": "double_ultracode", "plugin_options": options}


@pytest.mark.asyncio
async def test_dispatch_input_reports_the_error_of_a_run_that_failed(input_store, monkeypatch):
    """``AgentRuns.dispatch_input`` carries ``AgentRun.error`` (API 0.2.17) like start, get and wait.

    Both returns: a run admission reused under the input's idempotency key,
    and the run an input already dispatched to, read again.
    """
    from app.gateway import run_inputs
    from app.gateway.routers.thread_runs import RunResponse

    async def current_user(_):
        return USER_ID

    async def assistant_id(*_, **__):
        return "lead_agent"

    delivery = "Artifact delivery incomplete: no produced output artifact was presented"
    capped = "The run stopped at its step limit (recursion_limit=250) before finishing. Send a message to continue."

    async def admit(thread_id, body, _request, idempotency_key=None):
        return RunResponse(thread_id=thread_id, run_id="next", assistant_id=body.assistant_id, status="error", error=delivery)

    async def read(thread_id, run_id, _request):
        return RunResponse(thread_id=thread_id, run_id=run_id, assistant_id="lead_agent", status="error", stop_reason="recursion_capped", error=capped)

    monkeypatch.setattr(run_inputs, "get_current_user", current_user)
    monkeypatch.setattr(run_inputs, "_store", lambda _: input_store)
    monkeypatch.setattr("app.gateway.routers.thread_runs.create_run", admit)
    monkeypatch.setattr("app.gateway.routers.thread_runs.get_run", read)
    monkeypatch.setattr("app.gateway.services.resolve_thread_assistant_id", assistant_id)
    inputs = RunInputs(input_store, "run", USER_ID, "worker")
    await inputs.reopen()
    await inputs.submit("q", "Then add tests", "queue")
    await input_store.update_status("run", "success")
    request = SimpleNamespace(state=SimpleNamespace(run_origin=None))

    admitted = await run_inputs.dispatch_one_input("thread", "run", "q", request)
    assert (admitted.thread_id, admitted.run_id, admitted.status, admitted.stop_reason, admitted.error) == ("thread", "next", "error", None, delivery)
    again = await run_inputs.dispatch_one_input("thread", "run", "q", request)
    assert (again.run_id, again.status, again.stop_reason, again.error) == ("next", "error", "recursion_capped", capped)


@pytest.mark.asyncio
async def test_list_thread_inputs_keeps_retryable_inputs_ahead_of_terminal_receipts(monkeypatch):
    """Regression for #7972: 32 recent receipts must not hide an older retryable input."""
    from app.gateway import run_inputs as gateway_run_inputs

    def entry(index: int, status: str):
        return {"id": f"input-{index:03d}", "status": status, "text": f"instruction {index}", "mode": "queue"}

    # The store returns runs newest-first; list_thread_inputs reverses them.
    failed_row = {
        "run_id": "run-failed",
        "status": "failed",
        "stop_reason": "error",
        "run_inputs": {"items": [entry(0, "pending")]},
    }
    later_rows = []
    for run_index in (1, 2):
        items = [entry(run_index * 16 + i, "applied" if i % 16 else "cancelled") for i in range(16)]
        later_rows.append({"run_id": f"run-{run_index}", "status": "success", "run_inputs": {"items": items}})
    rows = list(reversed(later_rows)) + [failed_row]

    class _FakeStore:
        async def list_input_runs(self, thread_id, *, user_id):
            return rows

        async def active_input_run(self, thread_id, *, user_id):
            return "run-2"

    async def _current_user(_request):
        return USER_ID

    monkeypatch.setattr(gateway_run_inputs, "get_current_user", _current_user)
    monkeypatch.setattr(gateway_run_inputs, "_store", lambda _request: _FakeStore())

    result = await gateway_run_inputs.list_thread_inputs("thread", SimpleNamespace())
    items = result["items"]
    assert len(items) == 32
    assert items[0]["id"] == "input-000" and items[0]["status"] == "not_applied"
    assert items[-1]["id"] == "input-047"
    assert [i["id"] for i in items] == sorted(i["id"] for i in items)
    assert "context" not in items[0]
    assert result["active_run_id"] == "run-2"


@pytest.mark.asyncio
async def test_list_thread_inputs_starves_receipts_when_all_inputs_are_unresolved(monkeypatch):
    """Record the deliberate trade-off: >32 unresolved inputs leave no receipt slots."""
    from app.gateway import run_inputs as gateway_run_inputs

    def entry(index: int, status: str):
        return {"id": f"input-{index:03d}", "status": status, "text": f"instruction {index}", "mode": "queue"}

    rows = [
        {"run_id": "run-a", "status": "failed", "stop_reason": "error", "run_inputs": {"items": [entry(i, "pending") for i in range(16)]}},
        {"run_id": "run-b", "status": "failed", "stop_reason": "error", "run_inputs": {"items": [entry(16 + i, "pending") for i in range(16)]}},
        {"run_id": "run-c", "status": "success", "run_inputs": {"items": [entry(32, "applied")]}},
    ]

    class _FakeStore:
        async def list_input_runs(self, thread_id, *, user_id):
            return rows

        async def active_input_run(self, thread_id, *, user_id):
            return None

    async def _current_user(_request):
        return USER_ID

    monkeypatch.setattr(gateway_run_inputs, "get_current_user", _current_user)
    monkeypatch.setattr(gateway_run_inputs, "_store", lambda _request: _FakeStore())

    items = (await gateway_run_inputs.list_thread_inputs("thread", SimpleNamespace()))["items"]
    assert len(items) == 32
    assert all(i["status"] == "not_applied" for i in items)
    assert not any(i["id"] == "input-032" for i in items)
