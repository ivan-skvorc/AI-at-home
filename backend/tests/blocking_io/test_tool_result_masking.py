"""Regression anchor: masking old tool results never blocks the event loop.

Every request with a masked result looks its file up, and the first one writes
it. Both belong in a worker thread.
"""

from __future__ import annotations

import asyncio
from types import SimpleNamespace

import pytest
from langchain.agents.middleware.types import ModelRequest
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage

from deerflow.agents.middlewares.tool_result_masking import ToolResultMaskingPolicy
from deerflow.agents.middlewares.tool_result_masking_middleware import ToolResultMaskingMiddleware
from deerflow.agents.middlewares.tool_transform_meta import is_masked_tool_result
from deerflow.config.tool_output_config import ToolOutputConfig
from deerflow.sandbox import sandbox_provider

pytestmark = pytest.mark.asyncio


async def test_files_are_looked_up_and_written_off_the_loop(tmp_path, monkeypatch):
    monkeypatch.setattr(sandbox_provider, "_default_sandbox_provider", None)
    messages: list = [HumanMessage("Study.", id="user")]
    for number in range(12):
        name, args = ("read_file", {"path": "/mnt/user-data/workspace/gone.py"}) if number == 0 else ("web_fetch", {"url": f"https://example.com/{number}"})
        messages.append(AIMessage("", tool_calls=[{"name": name, "args": args, "id": f"c{number}"}]))
        messages.append(ToolMessage("text " * 400, name=name, tool_call_id=f"c{number}", id=f"tool-{number}"))
    folders = {f"{name}_path": str(tmp_path / name) for name in ("workspace", "uploads", "outputs")}
    request = ModelRequest(model=SimpleNamespace(num_ctx=128_000), messages=messages, tools=[], state={"messages": messages, "thread_data": folders}, runtime=SimpleNamespace(context={}))
    middleware = ToolResultMaskingMiddleware(ToolResultMaskingPolicy.from_app_config(SimpleNamespace(tool_output=ToolOutputConfig())))
    sent = []

    async def handler(inner):
        sent.append(inner.messages)
        return AIMessage("ok")

    await middleware.awrap_model_call(request, handler)
    await middleware.awrap_model_call(request, handler)

    assert sent[0] == sent[1] and sum(is_masked_tool_result(message) for message in sent[0]) == 4
    saved = await asyncio.to_thread(lambda: list((tmp_path / "outputs" / ".tool-results").iterdir()))
    assert len(saved) == 4
