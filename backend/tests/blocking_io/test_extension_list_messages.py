"""AgentRuns.list_messages (API 0.2.16) must keep the feed read off the event loop.

The handle reads the thread's message feed through the chat's page route. With
``run_events.backend: jsonl`` that read is file IO, so the whole path (owner
check, visibility scan, enrichment) runs here under the strict gate.
"""

from unittest.mock import AsyncMock

import pytest
from fastapi import FastAPI, Request

# Imported here, not in the test: a first import can read files, and the gate
# below is about the read path, not about module loading.
import app.gateway.routers.thread_runs  # noqa: F401
from app.gateway.auth.models import User
from app.gateway.authz import AuthContext
from app.gateway.extension_agent_runs import GatewayAgentRunsHost


@pytest.mark.asyncio
async def test_list_messages_over_the_jsonl_feed_does_not_block_event_loop(tmp_path, monkeypatch):
    from langgraph.store.memory import InMemoryStore

    from deerflow.persistence.thread_meta.memory import MemoryThreadMetaStore
    from deerflow.runtime import RunManager
    from deerflow.runtime.events.store.jsonl import JsonlRunEventStore
    from deerflow.runtime.runs.store.memory import MemoryRunStore

    user = User(email="alice@example.com")
    app = FastAPI()
    app.state.thread_store = MemoryThreadMetaStore(InMemoryStore())
    app.state.run_manager = RunManager(store=MemoryRunStore())
    app.state.run_event_store = store = JsonlRunEventStore(base_dir=str(tmp_path))
    app.state.feedback_repo = AsyncMock(**{"list_by_run_ids.return_value": {}})
    await app.state.thread_store.create("thread-1", user_id=str(user.id))
    for index, (kind, event_type) in enumerate([("human", "llm.human.input"), ("ai", "llm.ai.response")] * 3):
        content = {"type": kind, "id": f"m-{index}", "content": f"text {index}", "additional_kwargs": {}}
        await store.put(thread_id="thread-1", run_id=f"run-{index // 2}", event_type=event_type, category="message", content=content, metadata={"caller": "lead_agent"})

    request = Request({"type": "http", "app": app, "headers": [], "state": {}})
    request.state.user = user
    request.state.auth_source = "session"
    request.state.auth = AuthContext(user, ["runs:read"])
    monkeypatch.setattr("app.gateway.extension_agent_runs.resolve_route_permissions", AsyncMock(return_value=["runs:read"]))
    runs = GatewayAgentRunsHost(app, load_user=AsyncMock(return_value=user)).bind(request)

    newest = await runs.list_messages(thread_id="thread-1", limit=4)
    older = await runs.list_messages(thread_id="thread-1", limit=4, before_seq=newest["next_before_seq"])

    assert [row["content"]["content"] for row in older["data"] + newest["data"]] == [f"text {index}" for index in range(6)]
    assert newest["has_more"] is True and older["has_more"] is False
