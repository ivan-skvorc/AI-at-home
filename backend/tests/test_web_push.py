"""Tests for Web Push delivery and subscription storage (roadmap item 7).

The fork's premise is "start a run from my phone over Tailscale, pocket it, get
pinged when it's done". That needs a notification with the browser closed, which
is why this exists at all.

The behaviors worth pinning are the ones that are silent when wrong: VAPID keys
that get regenerated (invalidating every subscription), a private key that lands
world-readable, a dead subscription that is never pruned, a notification
failure that takes a successful run down with it, and a run record the
notification cannot read, so that nothing is ever sent.
"""

from __future__ import annotations

import asyncio
import json
import stat
import sys
import threading
import tomllib
from datetime import UTC, datetime, timedelta
from pathlib import Path
from types import SimpleNamespace

import pytest

from app.gateway import web_push
from app.gateway.deps import _build_run_completion_hook
from app.gateway.run_notifications import MIN_RUN_SECONDS, build_approval_notification, build_run_notification, notify_run_completed
from deerflow.config import user_ui_state
from deerflow.runtime import RunManager, RunRecord, RunStatus, ThreadOperationKind
from deerflow.runtime.run_origin import DEERFLOW_ORIGIN_KEY, ORIGIN_KINDS, make_origin
from deerflow.runtime.runs import manager as run_manager_module


@pytest.fixture(autouse=True)
def _isolated_home(tmp_path, monkeypatch):
    from deerflow.config import paths

    monkeypatch.setenv("DEER_FLOW_HOME", str(tmp_path))
    paths.get_paths.cache_clear() if hasattr(paths.get_paths, "cache_clear") else None
    user_ui_state.reset_cache_for_tests()
    yield
    user_ui_state.reset_cache_for_tests()


SUBSCRIPTION = {
    "endpoint": "https://push.example.com/abc",
    "keys": {"p256dh": "BPublicKey", "auth": "AuthSecret"},
}


# ---------------------------------------------------------------------------
# VAPID keys
# ---------------------------------------------------------------------------


class TestVapidKeys:
    def test_generated_keys_are_base64url_without_padding(self):
        keys = web_push.generate_vapid_keys()
        assert "=" not in keys.public_key and "=" not in keys.private_key
        assert "+" not in keys.public_key and "/" not in keys.public_key

    def test_keys_are_reused_across_calls(self, tmp_path, caplog):
        # Regenerating silently invalidates every subscription a user has made.
        path = tmp_path / "vapid.json"
        with caplog.at_level("WARNING", logger=web_push.__name__):
            first = web_push.load_or_create_vapid_keys(path=path)
            second = web_push.load_or_create_vapid_keys(path=path)
        assert first.public_key == second.public_key
        assert first.private_key == second.private_key
        assert not caplog.records  # a first start is not a lost key

    def test_an_existing_file_wins_over_the_requested_subject(self, tmp_path):
        path = tmp_path / "vapid.json"
        first = web_push.load_or_create_vapid_keys("mailto:a@example.com", path=path)
        second = web_push.load_or_create_vapid_keys("mailto:b@example.com", path=path)
        assert second.public_key == first.public_key
        assert second.subject == "mailto:a@example.com"

    def test_the_private_key_file_is_owner_only(self, tmp_path):
        path = tmp_path / "vapid.json"
        web_push.load_or_create_vapid_keys(path=path)
        assert stat.S_IMODE(path.stat().st_mode) == 0o600

    @pytest.mark.parametrize("damaged", ["{not json", "{}"])
    def test_a_corrupt_key_file_is_replaced_with_a_warning_rather_than_fatal(self, tmp_path, caplog, damaged):
        path = tmp_path / "vapid.json"
        path.write_text(damaged, encoding="utf-8")
        with caplog.at_level("WARNING", logger=web_push.__name__):
            keys = web_push.load_or_create_vapid_keys(path=path)
        assert keys.public_key
        assert any(str(path) in record.getMessage() for record in caplog.records)
        assert json.loads(path.read_text(encoding="utf-8"))["public_key"] == keys.public_key


# ---------------------------------------------------------------------------
# Subscription storage
# ---------------------------------------------------------------------------


class TestSubscriptionStore:
    def test_round_trip(self):
        user_ui_state.add_push_subscription("default", SUBSCRIPTION)
        stored = user_ui_state.get_push_subscriptions("default")
        assert len(stored) == 1
        assert stored[0]["endpoint"] == SUBSCRIPTION["endpoint"]

    def test_resubscribing_the_same_endpoint_replaces_rather_than_duplicates(self):
        user_ui_state.add_push_subscription("default", SUBSCRIPTION)
        user_ui_state.add_push_subscription("default", {**SUBSCRIPTION, "label": "Chrome on Linux"})
        stored = user_ui_state.get_push_subscriptions("default")
        assert len(stored) == 1
        assert stored[0]["label"] == "Chrome on Linux"

    def test_several_devices_coexist(self):
        user_ui_state.add_push_subscription("default", SUBSCRIPTION)
        user_ui_state.add_push_subscription("default", {**SUBSCRIPTION, "endpoint": "https://push.example.com/phone"})
        assert len(user_ui_state.get_push_subscriptions("default")) == 2

    def test_the_newest_device_is_never_the_one_evicted_at_the_cap(self):
        for index in range(user_ui_state.MAX_PUSH_SUBSCRIPTIONS + 3):
            user_ui_state.add_push_subscription("default", {**SUBSCRIPTION, "endpoint": f"https://push.example.com/{index}"})
        stored = user_ui_state.get_push_subscriptions("default")
        assert len(stored) == user_ui_state.MAX_PUSH_SUBSCRIPTIONS
        # The device the user just opted in from is the one they are looking at.
        assert stored[-1]["endpoint"].endswith(f"/{user_ui_state.MAX_PUSH_SUBSCRIPTIONS + 2}")

    def test_a_non_https_endpoint_is_dropped(self):
        user_ui_state.add_push_subscription("default", {**SUBSCRIPTION, "endpoint": "http://push.example.com/abc"})
        assert user_ui_state.get_push_subscriptions("default") == []

    def test_a_subscription_without_keys_is_dropped(self):
        user_ui_state.add_push_subscription("default", {"endpoint": "https://push.example.com/x"})
        assert user_ui_state.get_push_subscriptions("default") == []

    def test_removing_by_endpoint(self):
        user_ui_state.add_push_subscription("default", SUBSCRIPTION)
        user_ui_state.remove_push_subscription("default", SUBSCRIPTION["endpoint"])
        assert user_ui_state.get_push_subscriptions("default") == []

    def test_push_state_and_chat_folders_share_the_file_without_clobbering(self):
        # Both live in one JSON bag; a writer that knows only one must not
        # delete the other.
        user_ui_state.set_chat_folders("default", [{"id": "f1", "name": "Work"}])
        user_ui_state.add_push_subscription("default", SUBSCRIPTION)
        assert len(user_ui_state.get_chat_folders("default")) == 1
        assert len(user_ui_state.get_push_subscriptions("default")) == 1


# ---------------------------------------------------------------------------
# Delivery
# ---------------------------------------------------------------------------


class TestNotifyUser:
    def test_no_subscriptions_is_a_no_op(self):
        assert web_push.notify_user("default", {"title": "x"}) == 0

    def test_delivers_to_every_registered_device(self, monkeypatch):
        user_ui_state.add_push_subscription("default", SUBSCRIPTION)
        user_ui_state.add_push_subscription("default", {**SUBSCRIPTION, "endpoint": "https://push.example.com/phone"})
        monkeypatch.setattr(web_push, "send_push", lambda *a, **k: (True, False))
        assert web_push.notify_user("default", {"title": "x"}) == 2

    def test_the_push_service_keeps_a_notification_for_a_sleeping_phone(self, monkeypatch):
        """``pywebpush`` defaults to a TTL of 0: deliver now or drop it."""
        user_ui_state.add_push_subscription("default", SUBSCRIPTION)
        sent = []
        monkeypatch.setitem(sys.modules, "pywebpush", SimpleNamespace(WebPushException=RuntimeError, webpush=lambda **kwargs: sent.append(kwargs)))
        assert web_push.notify_user("default", {"title": "x"}) == 1
        assert sent[0]["ttl"] == 24 * 60 * 60

    def test_a_dead_subscription_is_pruned(self, monkeypatch):
        user_ui_state.add_push_subscription("default", SUBSCRIPTION)
        # A push service 410s a subscription the browser discarded; nothing else
        # ever cleans those up.
        monkeypatch.setattr(web_push, "send_push", lambda *a, **k: (False, True))
        assert web_push.notify_user("default", {"title": "x"}) == 0
        assert user_ui_state.get_push_subscriptions("default") == []

    def test_a_transient_failure_keeps_the_subscription(self, monkeypatch):
        user_ui_state.add_push_subscription("default", SUBSCRIPTION)
        monkeypatch.setattr(web_push, "send_push", lambda *a, **k: (False, False))
        assert web_push.notify_user("default", {"title": "x"}) == 0
        assert len(user_ui_state.get_push_subscriptions("default")) == 1

    def test_a_missing_dependency_stops_cleanly_rather_than_raising(self, monkeypatch):
        user_ui_state.add_push_subscription("default", SUBSCRIPTION)

        def unavailable(*args, **kwargs):
            raise web_push.WebPushUnavailable("pywebpush is not installed")

        monkeypatch.setattr(web_push, "send_push", unavailable)
        assert web_push.notify_user("default", {"title": "x"}) == 0

    def test_an_unexpected_error_never_escapes(self, monkeypatch):
        user_ui_state.add_push_subscription("default", SUBSCRIPTION)
        monkeypatch.setattr(web_push, "send_push", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("boom")))
        assert web_push.notify_user("default", {"title": "x"}) == 0

    def test_availability_reports_the_install_hint_when_the_extra_is_missing(self, monkeypatch):
        import builtins

        real_import = builtins.__import__

        def fake_import(name, *args, **kwargs):
            if name == "pywebpush":
                raise ImportError("no module")
            return real_import(name, *args, **kwargs)

        monkeypatch.setattr(builtins, "__import__", fake_import)
        available, reason = web_push.push_availability()
        assert available is False
        assert "UV_EXTRAS=camoufox,webpush" in reason

    def test_the_install_hint_names_an_extra_the_backend_project_defines(self):
        # `uv sync --extra X` inside backend/ reads extras from the root project,
        # not from the harness workspace member, so the hint only works while
        # backend/pyproject.toml forwards the harness extra.
        backend_root = Path(__file__).resolve().parents[1]
        root = tomllib.loads((backend_root / "pyproject.toml").read_text(encoding="utf-8"))
        harness = tomllib.loads((backend_root / "packages" / "harness" / "pyproject.toml").read_text(encoding="utf-8"))
        assert root["project"]["optional-dependencies"]["webpush"] == ["deerflow-harness[webpush]"]
        assert any(dep.startswith("pywebpush") for dep in harness["project"]["optional-dependencies"]["webpush"])


# ---------------------------------------------------------------------------
# Run-completion notification
# ---------------------------------------------------------------------------


@pytest.fixture
def finish_run(monkeypatch):
    """Take a run through the real ``RunManager``; only its clock is a stub.

    A hand-written record hid that the manager keeps its times as ISO text.
    """

    def finish(seconds: float, *, status: RunStatus = RunStatus.success, cancel: str | None = None, thread_id: str = "t1", user_id: str = "default", agent: str | None = "lead_agent", metadata: dict | None = None) -> RunRecord:
        now = datetime(2026, 1, 1, 12, 0, 0, tzinfo=UTC)

        async def drive() -> RunRecord:
            nonlocal now
            manager = RunManager()
            record = await manager.create_or_reject(thread_id, user_id=user_id, evidence_agent_id=agent, metadata=metadata)
            await manager.set_status(record.run_id, RunStatus.running)
            now += timedelta(seconds=seconds)
            if cancel is not None:
                await manager.cancel(record.run_id, action=cancel)
            await manager.set_status(record.run_id, status)
            return record

        monkeypatch.setattr(run_manager_module, "_now_iso", lambda: now.isoformat())
        return asyncio.run(drive())

    return finish


class TestRunNotification:
    def test_a_short_run_is_not_worth_interrupting_for(self, finish_run):
        assert build_run_notification(finish_run(2)) is None

    def test_a_long_run_produces_a_payload(self, finish_run):
        payload = build_run_notification(finish_run(MIN_RUN_SECONDS + 90))
        assert payload is not None
        assert payload["title"] == "Run finished"
        assert payload["body"] == "Your conversation finished after 2 min."

    @pytest.mark.parametrize(
        ("agent", "url"),
        [
            ("lead_agent", "/workspace/chats/a%2Fb"),
            # No agent is recorded for a run that is creating one.
            (None, "/workspace/chats/a%2Fb"),
            ("report-writer", "/workspace/agents/report-writer/chats/a%2Fb"),
        ],
    )
    def test_the_payload_deep_links_to_the_conversation(self, finish_run, agent, url):
        # The two pages `pathOfThread` in frontend/src/core/threads/utils.ts opens.
        payload = build_run_notification(finish_run(120, thread_id="a/b", agent=agent))
        assert payload["url"] == url
        # One notification per thread — a re-run replaces rather than stacks.
        assert payload["tag"] == "deerflow-run-a/b"

    def test_a_failed_run_says_so(self, finish_run):
        payload = build_run_notification(finish_run(120, status=RunStatus.error))
        assert "error" in payload["body"]
        assert payload["title"] != "Run finished"

    @pytest.mark.parametrize("updated_at", ["", "yesterday", None])
    def test_an_unreadable_duration_is_treated_as_short_and_logged(self, finish_run, caplog, updated_at):
        # A missed notification costs less than a stream of unwanted ones, but a
        # silent one is how this feature once sent nothing at all.
        record = finish_run(120)
        record.updated_at = updated_at
        with caplog.at_level("WARNING", logger="app.gateway.run_notifications"):
            assert build_run_notification(record) is None
        assert record.run_id in caplog.text

    @pytest.mark.parametrize("kind", sorted(ORIGIN_KINDS))
    def test_a_run_the_server_started_is_not_announced(self, finish_run, kind):
        # A schedule and an IM chat already report through their own channel.
        assert build_run_notification(finish_run(120, metadata={DEERFLOW_ORIGIN_KEY: make_origin(kind)})) is None

    def test_an_operation_that_only_reserves_the_thread_is_not_announced(self, finish_run):
        record = finish_run(120)
        record.operation_kind = ThreadOperationKind.checkpoint_write
        assert build_run_notification(record) is None

    @pytest.mark.parametrize(
        ("cancel", "status"),
        [
            ("interrupt", RunStatus.interrupted),
            # Stop with undo ends as an error, not as an interrupted run.
            ("rollback", RunStatus.error),
            # A Gateway shutdown cancels the task without a stop request.
            (None, RunStatus.interrupted),
        ],
    )
    def test_a_run_that_was_stopped_is_not_announced(self, finish_run, cancel, status):
        assert build_run_notification(finish_run(120, cancel=cancel, status=status)) is None

    def test_delivery_never_raises_out_of_the_completion_path(self, finish_run, monkeypatch):
        def explode(*args, **kwargs):
            raise RuntimeError("push service down")

        monkeypatch.setattr(web_push, "notify_user", explode)
        assert notify_run_completed(finish_run(120)) == 0

    def test_a_run_with_no_owner_is_skipped(self, finish_run):
        record = finish_run(120)
        record.user_id = None
        assert notify_run_completed(record) == 0

    def test_a_run_that_waits_for_an_approval_is_announced_at_once_and_without_arguments(self, finish_run):
        def paused(*actions, **kwargs):
            metadata = {**kwargs.pop("metadata", {}), "hitl_approval": {"kind": "hitl_approval", "actions": list(actions)}}
            return build_approval_notification(finish_run(1, status=RunStatus.waiting_for_input, metadata=metadata, **kwargs))

        call = {"tool_name": "create_repository", "args": {"name": "secret-plan"}, "source": {"mcp_server": "github"}}
        assert paused(call) == {
            "title": "Your approval is needed",
            "body": "'create_repository' on the MCP server 'github' waits for your answer.",
            "url": "/workspace/chats/t1",
            "tag": "deerflow-run-t1",
        }
        assert paused({**call, "tool_name": "bash", "source": {}})["body"] == "'bash' waits for your answer."
        assert paused(call, call)["body"] == "2 tool calls wait for your answer."
        assert paused(call, cancel="interrupt") is None
        for kind in sorted(ORIGIN_KINDS):
            assert paused(call, metadata={DEERFLOW_ORIGIN_KEY: make_origin(kind)}) is None
        # A question of the agent pauses nothing; only an approval carries this payload.
        assert build_approval_notification(finish_run(1, status=RunStatus.waiting_for_input)) is None

    def test_the_completion_hook_delivers_without_holding_up_the_run(self, finish_run, monkeypatch):
        """The worker ends the run's stream only after the hook returns."""
        user_ui_state.add_push_subscription("default", SUBSCRIPTION)
        record = finish_run(120)
        release, delivered, sent = threading.Event(), threading.Event(), []

        def slow_push(subscription, payload, keys):
            release.wait(10)
            sent.append((subscription["endpoint"], payload["url"]))
            delivered.set()
            return True, False

        monkeypatch.setattr(web_push, "send_push", slow_push)

        async def complete() -> None:
            try:
                await asyncio.wait_for(_build_run_completion_hook(scheduled_task_service=None)(record), timeout=5)
                assert sent == []
            finally:
                release.set()
            assert await asyncio.to_thread(delivered.wait, 10)

        asyncio.run(complete())

        assert sent == [(SUBSCRIPTION["endpoint"], "/workspace/chats/t1")]
