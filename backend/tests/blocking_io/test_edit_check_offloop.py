"""Regression anchor: the check after an edit never blocks the event loop.

Looking the sandbox up and running the checker are blocking work for a worker
thread, and an edit that waits for its turn must leave the loop free. The
middleware catches every ``Exception``, so it would swallow a ``BlockingError``:
the test therefore asserts where each step ran, not only that it succeeded.
"""

from __future__ import annotations

import asyncio
import threading
from types import SimpleNamespace

import pytest
from langchain_core.messages import ToolMessage
from langgraph.prebuilt.tool_node import ToolCallRequest

from deerflow.agents.middlewares import edit_check_middleware
from deerflow.agents.middlewares.edit_check_middleware import EditCheckMiddleware

pytestmark = pytest.mark.asyncio


async def test_parallel_checks_run_and_wait_off_the_loop(monkeypatch):
    steps: list[tuple[str, int]] = []
    first_is_running, finish_first = threading.Event(), threading.Event()

    class Sandbox:
        def execute_command(self, command, env=None, timeout=None):
            steps.append(("check", threading.get_ident()))
            first_is_running.set()
            finish_first.wait(10)
            return "\n@deerflow-edit-check ruff 1 /mnt/user-data/workspace\na.py:1:1: E1 wrong\n"

    def initialize(_runtime):
        steps.append(("sandbox", threading.get_ident()))
        return Sandbox()

    monkeypatch.setattr(edit_check_middleware, "ensure_sandbox_initialized", initialize)
    middleware = EditCheckMiddleware()

    async def edit(call_id: str) -> ToolMessage:
        runtime = SimpleNamespace(context={"thread_id": "t-offloop", "run_id": "r"}, state={}, tools=[SimpleNamespace(name="bash")])
        call = {"name": "write_file", "args": {"path": "/mnt/user-data/workspace/a.py", "content": "x"}, "id": call_id}

        async def write(_request):
            return ToolMessage(content="OK", tool_call_id=call_id, name="write_file")

        return await middleware.awrap_tool_call(ToolCallRequest(tool_call=call, tool=None, state={}, runtime=runtime), write)

    first = asyncio.create_task(edit("call-1"))
    try:
        assert await asyncio.to_thread(first_is_running.wait, 10)
        second = asyncio.create_task(edit("call-2"))
        # The loop still answers while one check runs and another edit waits for its turn.
        for _ in range(3):
            await asyncio.sleep(0)
        assert not first.done() and not second.done() and len(steps) == 2
    finally:
        finish_first.set()
    messages = await asyncio.gather(first, second)
    assert all(message.content == "OK\n\n[check after edit] ruff: a.py:1:1 E1 wrong" for message in messages)
    assert [step for step, _ in steps] == ["sandbox", "check"] * 2
    assert threading.get_ident() not in {thread for _, thread in steps}
