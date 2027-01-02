"""Run inputs are durable, owner-scoped and cannot race terminal admission."""

import asyncio
import os
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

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
async def input_backend(request, tmp_path):
    engine = None
    if request.param == "memory":
        store = MemoryRunStore()
    else:
        engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'runs.db'}")
        async with engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)
        store = RunRepository(async_sessionmaker(engine, expire_on_commit=False))
    yield store
    if engine is not None:
        await engine.dispose()


@pytest_asyncio.fixture
async def input_store(input_backend, run_lease_clock):
    await input_backend.put("run", thread_id="thread", user_id=USER_ID, status="running", owner_worker_id="worker", lease_expires_at=(run_lease_clock.current + timedelta(minutes=5)).isoformat())
    return input_backend


@pytest.mark.asyncio
async def test_startup_sweep_keeps_inflight_and_retryable_queued_uploads(input_store, tmp_path, monkeypatch):
    from app.gateway import app as gateway_app
    from app.gateway import run_input_files
    from app.gateway.run_inputs import _cancel_input
    from deerflow.config import paths as paths_module
    from deerflow.config.paths import Paths

    paths = Paths(tmp_path)
    monkeypatch.setattr(paths_module, "_paths", paths)
    old = (datetime.now(UTC) - timedelta(days=7)).timestamp()

    def stage(thread_id, staging_id, *, owner=USER_ID, age=old):
        directory = paths.thread_dir(thread_id, user_id=owner) / ".queued-uploads" / staging_id
        directory.mkdir(parents=True)
        (directory / "0").write_bytes(b"staged bytes")
        os.utime(directory, (age, age))
        return directory

    retryable = stage("thread", "a" * 32)
    inputs = RunInputs(input_store, "run", USER_ID, "worker")
    await inputs.reopen()
    await inputs.submit("retry", "Retry this upload", "queue", attachment_stage={"id": retryable.name, "files": []})
    admitted = stage("thread", "9" * 32)
    await inputs.submit("admitted", "Still awaiting publication", "queue", attachment_stage={"id": admitted.name, "files": []})
    cancelled = stage("thread", "f" * 32)
    await inputs.submit("cancel", "Remove this upload", "queue", attachment_stage={"id": cancelled.name, "files": []})
    remove_stage = Mock(side_effect=PermissionError("temporary staging deletion failure"))
    with monkeypatch.context() as cancel_patch:
        cancel_patch.setattr(run_input_files.shutil, "rmtree", remove_stage)
        await _cancel_input(inputs, "thread", USER_ID, "cancel")
    remove_stage.assert_called_once()
    assert cancelled.is_dir()
    assert (await inputs.read())["items"][-1]["status"] == "cancelled"
    assert await input_store.update_status("run", "error", stop_reason="error")
    await inputs.claim("admitted", retry=True)
    await inputs.dispatched("admitted", "admitted-run")
    # The cleanup must see the old receipt even beyond the API history limit.
    for index in range(11):
        run_id = f"later-{index}"
        await input_store.put(run_id, thread_id="thread", user_id=USER_ID, status="running")
        await RunInputs(input_store, run_id, USER_ID).submit(f"input-{index}", "later text", "queue")
        assert await input_store.update_run_completion(run_id, status="success")

    await input_store.put("peer", thread_id="Peer-Thread", user_id=USER_ID, status="running")
    inflight = stage("peer-thread", "b" * 32)
    orphan = stage("thread", "c" * 32)
    fresh = stage("thread", "d" * 32, age=datetime.now(UTC).timestamp())
    different_owner = stage("thread", retryable.name, owner="other-owner")
    other_path = stage("thread", "other-directory")
    await input_store.put("alias", thread_id="Case-Alias", user_id="Alias-Owner", status="running", owner_worker_id="worker")
    alias = stage("case-alias", "e" * 32, owner="alias-owner")
    alias_inputs = RunInputs(input_store, "alias", "Alias-Owner", "worker")
    await alias_inputs.reopen()
    await alias_inputs.submit("aliased", "Keep this upload", "queue", attachment_stage={"id": alias.name, "files": []})
    assert await input_store.update_status("alias", "error", stop_reason="error")

    app = SimpleNamespace(state=SimpleNamespace(run_store=input_store))
    await gateway_app._run_startup_storage_sweeps(app, SimpleNamespace())

    assert not orphan.exists()
    assert not different_owner.exists()
    assert not cancelled.exists()
    for kept in (admitted, retryable, inflight, fresh, other_path, alias):
        assert (kept / "0").read_bytes() == b"staged bytes"


@pytest.mark.asyncio
async def test_startup_sweep_keeps_replacement_at_a_discovered_stage_path(tmp_path, monkeypatch):
    from app.gateway.run_input_cleanup import cleanup_abandoned_queued_uploads
    from deerflow.config.paths import Paths

    paths = Paths(tmp_path)
    stage = paths.thread_dir("thread", user_id=USER_ID) / ".queued-uploads" / ("a" * 32)
    stage.mkdir(parents=True)
    old = (datetime.now(UTC) - timedelta(days=7)).timestamp()
    os.utime(stage, (old, old))
    store = MemoryRunStore()
    lookup = store.list_input_runs
    replaced = False

    async def replace_during_lookup(*args, **kwargs):
        nonlocal replaced
        stage.rename(stage.with_name("moved-stage"))
        stage.mkdir()
        (stage / "0").write_bytes(b"replacement")
        os.utime(stage, (old, old))
        replaced = True
        return await lookup(*args, **kwargs)

    monkeypatch.setattr(store, "list_input_runs", replace_during_lookup)
    assert await cleanup_abandoned_queued_uploads(store, paths) == 0
    assert replaced
    assert (stage / "0").read_bytes() == b"replacement"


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
async def test_concurrent_distinct_inputs_are_all_stored(input_store):
    """Concurrent appends must not overwrite each other's ``run_inputs_json``.

    An append reads the row before it writes it, so the store has to serialize
    peers itself; without that, every concurrent append starts from the same
    state and the last commit wins.
    """
    inputs = RunInputs(input_store, "run", USER_ID, "worker")
    await asyncio.gather(*(inputs.submit(f"i{n}", f"One correction {n}", "queue") for n in range(8)))
    assert sorted(item["id"] for item in (await inputs.read())["items"]) == [f"i{n}" for n in range(8)]


@pytest.mark.asyncio
async def test_input_append_does_not_take_the_run_change_clock(tmp_path):
    """An input append rewrites ``run_inputs_json`` and publishes no position.

    The clock is a single global row, so bumping it without writing the value
    onto the run row makes every queued or steering message contend for a row
    that no changed-run cursor can observe afterwards.
    """
    from deerflow.persistence.run.model import RunChangeClockRow

    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'clock.db'}")
    try:
        async with engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)
        store = RunRepository(async_sessionmaker(engine, expire_on_commit=False))
        await store.put("run", thread_id="thread", user_id=USER_ID, status="running")

        async def position():
            async with engine.connect() as connection:
                clock = await connection.scalar(sa.select(RunChangeClockRow.value).where(RunChangeClockRow.id == 1))
            return clock, (await store.get("run", user_id=USER_ID))["change_seq"]

        before = await position()
        queued = await RunInputs(store, "run", USER_ID).submit("q", "Make a presentation", "queue")
        assert queued["id"] == "q"
        assert await position() == before
    finally:
        await engine.dispose()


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
async def test_only_the_last_definite_dispatch_rejection_reopens_an_input(input_backend):
    from app.gateway.run_inputs import _input_receipt

    await input_backend.put("run", thread_id="thread", user_id=USER_ID, status="running")
    inputs = RunInputs(input_backend, "run", USER_ID)
    for key in ("remove", "retry", "bound"):
        await inputs.submit(key, "Follow up", "queue")
    await input_backend.update_status("run", "success")

    # The first rejection cannot resolve the other caller's admission.
    claimed = await inputs.claim("remove")
    assert "dispatch_claims" not in _input_receipt(claimed, "run")
    await inputs.claim("remove", retry=True)
    await inputs.reject_dispatch("remove", attempt=0)
    with pytest.raises(InputConflict):
        await inputs.cancel("remove")
    await inputs.reject_dispatch("remove", attempt=0)
    assert (await inputs.cancel("remove"))["status"] == "cancelled"

    await inputs.claim("retry")
    await inputs.reject_dispatch("retry", attempt=0)
    assert (await inputs.read())["items"][1]["status"] == "not_applied"
    assert (await inputs.claim("retry", retry=True)).get("attachment_attempt", 0) == 0

    await inputs.claim("bound")
    await inputs.claim("bound", retry=True)
    await inputs.dispatched("bound", "next-run")
    await inputs.reject_dispatch("bound", attempt=0)
    assert (await inputs.claim("bound", retry=True))["run_id"] == "next-run"


@pytest.mark.asyncio
async def test_rejected_retry_does_not_release_an_attachment_being_published(input_backend):
    await input_backend.put("run", thread_id="thread", user_id=USER_ID, status="running", owner_worker_id="worker")
    inputs = RunInputs(input_backend, "run", USER_ID, "worker")
    await inputs.reopen()
    await inputs.submit("q", "Read this", "queue", attachment_stage={"id": "a" * 32, "files": []})
    await input_backend.update_status("run", "success")
    await inputs.claim("q")
    await inputs.begin_attachment_publication("q", "child", attempt=0)
    await inputs.reject_dispatch("q", attempt=0)
    with pytest.raises(InputConflict):
        await inputs.cancel("q")
    await inputs.publication_succeeded("q", "child", attempt=0)
    await inputs.reject_dispatch("q", attempt=0)
    with pytest.raises(InputConflict):
        await inputs.cancel("q")


@pytest.mark.asyncio
@pytest.mark.live
async def test_live_rejected_queued_inputs_can_be_removed_after_approval():
    """Use a dedicated Gateway with ls in always_ask_tools and modes ask/auto."""
    from uuid import uuid4

    import httpx

    url = os.getenv("DEER_FLOW_LIVE_GATEWAY_URL")
    if os.getenv("CI") or os.getenv("DEER_FLOW_RUN_LIVE_TESTS") != "1" or not url:
        pytest.skip("Requires an opt-in live Gateway with tool approval enabled")
    csrf = os.environ["DEER_FLOW_LIVE_CSRF_TOKEN"]
    cookies = {"access_token": os.environ["DEER_FLOW_LIVE_SESSION_COOKIE"], "csrf_token": csrf}
    async with httpx.AsyncClient(base_url=url, cookies=cookies, headers={"X-CSRF-Token": csrf}, timeout=90) as client:
        tid = (await client.post("/api/threads", json={})).raise_for_status().json()["thread_id"]
        thread = f"/api/threads/{tid}"
        prompt = "Use ls once on /mnt/user-data/workspace. If denied, reply DECLINED and stop. No other tools."
        body = {"assistant_id": "lead_agent", "input": {"messages": [{"role": "user", "content": prompt}]}, "context": {"tool_approval_mode": "ask"}}
        rid = (await client.post(f"{thread}/runs", json=body)).raise_for_status().json()["run_id"]
        run = f"{thread}/runs/{rid}"
        async with asyncio.timeout(90):
            while (await client.get(f"{thread}/inputs")).raise_for_status().json()["active_run_id"] != rid:
                await asyncio.sleep(0.05)
            contexts = {"paused": {"tool_approval_mode": "ask"}, "mode": {"tool_approval_mode": "full"}, "model": {"model_name": f"removed-{uuid4().hex}"}}
            for key, context in contexts.items():
                data = {"request_id": key, "mode": "queue", "text": "Follow up", "context": context}
                (await client.post(f"{run}/inputs", json=data)).raise_for_status()
            while (status := (await client.get(run)).raise_for_status().json()["status"]) in ("pending", "running"):
                await asyncio.sleep(0.1)
        assert status == "waiting_for_input"
        paused = await client.post(f"{run}/inputs/paused/retry")
        assert (paused.status_code, paused.json()["detail"]["code"]) == (409, "approval_pending")
        interrupts = (await client.get(thread)).raise_for_status().json()["interrupts"]
        decisions = [{"option_id": "reject", "tool_call_id": a["tool_call_id"], "request_id": a["request_id"]} for group in interrupts.values() for item in group for a in item["value"]["actions"]]
        resume = {"assistant_id": "lead_agent", "command": {"resume": {"responses": decisions}}}
        (await client.post(f"{thread}/runs/wait", json=resume)).raise_for_status()
        invalid = await client.post(f"{run}/inputs/mode/retry")
        assert (invalid.status_code, invalid.json()["detail"]["code"]) == (422, "invalid_approval_mode")
        missing = await client.post(f"{run}/inputs/model/retry")
        assert missing.status_code == 400
        items = (await client.get(f"{thread}/inputs")).raise_for_status().json()["items"]
        assert {i["id"]: i["status"] for i in items} == dict.fromkeys(contexts, "not_applied")
        for item in items:
            assert not item.get("run_id") and "dispatch_claims" not in item
            assert (await client.delete(f"{run}/inputs/{item['id']}")).raise_for_status().json()["removed"]


@pytest.mark.asyncio
async def test_attachment_publication_failure_ignores_a_late_dispatch_receipt(run_lease_clock, input_store):
    inputs = RunInputs(input_store, "run", USER_ID, "worker")
    await inputs.reopen()
    await inputs.submit("q", "Read this attachment", "queue", attachment_stage={"id": "a" * 32, "files": []})
    await inputs.submit("cancel", "Remove this request", "queue")
    run_lease_clock.current += timedelta(seconds=35)
    await input_store.update_status("run", "success")
    finished_at = run_lease_clock.current.isoformat()
    completed = await input_store.get("run", user_id=USER_ID)
    assert completed["updated_at"] == finished_at
    assert run_lease_clock.current - datetime.fromisoformat(completed["created_at"]) == timedelta(seconds=35)
    run_lease_clock.current += timedelta(hours=2)
    assert (await inputs.cancel("cancel"))["status"] == "cancelled"
    await inputs.claim("q")

    await inputs.publication_failed("q", "failed-run", attempt=0)
    await inputs.dispatched("q", "failed-run")
    item = (await inputs.read())["items"][0]
    assert item["status"] == "not_applied"
    assert "run_id" not in item
    with pytest.raises(InputConflict):
        await inputs.begin_attachment_publication("q", "failed-run", attempt=0)

    retry = await inputs.claim("q", retry=True)
    assert retry["attachment_attempt"] == 1
    await inputs.dispatched("q", "next-run", attempt=1)
    await inputs.publication_succeeded("q", "failed-run", attempt=0)
    await inputs.publication_failed("q", "failed-run", attempt=0)
    retry = await inputs.claim("q", retry=True)
    assert retry["run_id"] == "next-run"
    assert "published" not in retry["attachment_stage"]

    await inputs.begin_attachment_publication("q", "next-run", attempt=1)
    uncertain = await inputs.publication_failed("q", "next-run", attempt=1, require_unstarted=True)
    assert uncertain["status"] == "dispatching"
    assert uncertain["run_id"] == "next-run"

    await inputs.publication_succeeded("q", "next-run", attempt=1)
    await inputs.publication_failed("q", "next-run", attempt=1)
    retry = await inputs.claim("q", retry=True)
    assert retry["run_id"] == "next-run"
    assert retry["attachment_stage"]["published"] is True
    assert (await input_store.get("run", user_id=USER_ID))["updated_at"] == finished_at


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
        await dispatch_queued_inputs(inputs, agent_runs=SimpleNamespace(dispatch_input=dispatch_input, wait=wait), thread_id="thread", awaiting_reply=AsyncMock(return_value=False))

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
@pytest.mark.parametrize("failure", ["checkpoint_read", "conflict", "permission", "uncertain_admission", "wait", "cancelled_wait"])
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

    awaiting_reply = AsyncMock(side_effect=OSError("Checkpoint unavailable")) if failure == "checkpoint_read" else AsyncMock(return_value=False)
    await dispatch_queued_inputs(inputs, agent_runs=SimpleNamespace(dispatch_input=dispatch_input, wait=wait), thread_id="thread", awaiting_reply=awaiting_reply)

    if failure == "checkpoint_read":
        assert attempted == []
        assert [item["status"] for item in (await inputs.read())["items"]] == ["not_applied"] * 3
        return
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
async def test_a_queued_input_keeps_its_plugin_options_and_subagent_models(input_store, monkeypatch):
    """A message queued behind a Plus/Double Plus run must stay that mode.

    ``mode`` alone lifts the host's limits; the extension reads the workflow
    choice from ``plugin_options``, so dropping it ran an unlimited plain turn.
    The chat's subagent models were dropped the same way (FORK.md §3), and the
    run delegated to another model without a word.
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
    sent = {
        "mode": "double_ultracode",
        "plugin_options": options,
        "subagent_enabled": True,
        "model_name": "lead",
        "model_selection_requested": "lead",
        "subagent_model_name": "cheap",
        "subagent_models": {"coder": "strong"},
    }
    context = {**sent, "github_token": "never-stored"}
    item = await run_inputs.submit_run_input("thread", "run", run_inputs.RunInputRequest(request_id="q", text="Then add tests", mode="queue", context=context), request)
    assert item["context"] == sent

    # The same boundary as a new run: a malformed value is refused, never
    # stored for a dispatch that would then fail after the user has left.
    for malformed in (
        {"plugin_options": "double_ultracode"},
        {"plugin_options": {"a:b": {}}},
        {"plugin_options": {"plugin": "not-an-object"}},
        {"subagent_model_name": " "},
        {"subagent_models": {"coder": {"model": "strong"}}},
        {"model_name": "lead", "model_selection_requested": "another"},
    ):
        with pytest.raises(HTTPException) as refused:
            await run_inputs.submit_run_input("thread", "run", run_inputs.RunInputRequest(request_id="bad", text="x", mode="queue", context=malformed), request)
        assert refused.value.status_code == 400

    # No choice is not a malformed value: an explicit null is stored as absent.
    nulls = {"plugin_options": None, "subagent_model_name": None, "subagent_models": None}
    unset = await run_inputs.submit_run_input("thread", "run", run_inputs.RunInputRequest(request_id="null", text="x", mode="queue", context={"mode": "ultracode", **nulls}), request)
    assert unset["context"] == {"mode": "ultracode"}
    # A steer input joins the running turn and starts no run, so these keys are
    # neither validated nor stored for it.
    steer = await run_inputs.submit_run_input("thread", "run", run_inputs.RunInputRequest(request_id="steer", text="x", mode="steer", context={"plugin_options": "double_ultracode", "subagent_models": "strong"}), request)
    assert steer["context"] == {}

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
    assert admitted[0].context == sent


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
async def test_a_spend_cap_refusal_leaves_the_queued_input_removable(input_store, monkeypatch):
    """Fork: 402 (FORK.md section 10) refuses before a run exists, so the message must not stay "dispatching"."""
    from fastapi import HTTPException

    from app.gateway import run_inputs

    async def current_user(_):
        return USER_ID

    async def assistant_id(*_, **__):
        return "lead_agent"

    refusals = [HTTPException(402, "The daily spend cap is reached"), HTTPException(409, "Idempotency-Key was already used")]

    async def refuse(*_, **__):
        raise refusals.pop(0)

    monkeypatch.setattr(run_inputs, "get_current_user", current_user)
    monkeypatch.setattr(run_inputs, "_store", lambda _: input_store)
    monkeypatch.setattr("app.gateway.routers.thread_runs.create_run", refuse)
    monkeypatch.setattr("app.gateway.services.resolve_thread_assistant_id", assistant_id)
    inputs = RunInputs(input_store, "run", USER_ID, "worker")
    await inputs.reopen()
    await inputs.submit("q", "Then add tests", "queue")
    await input_store.update_status("run", "success")
    request = SimpleNamespace(state=SimpleNamespace(run_origin=None))

    with pytest.raises(HTTPException) as capped:
        await run_inputs.dispatch_one_input("thread", "run", "q", request)
    assert capped.value.status_code == 402
    assert (await inputs.read())["items"][0]["status"] == "not_applied"

    # An unexplained conflict may hide an admitted run, so it stays claimed.
    with pytest.raises(HTTPException):
        await run_inputs.dispatch_one_input("thread", "run", "q", request, retry=True)
    assert (await inputs.read())["items"][0]["status"] == "dispatching"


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
