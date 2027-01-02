"""The lead chain records context composition before system-message coalescing."""

from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from langchain.agents.middleware import AgentMiddleware
from langchain.agents.middleware.types import ModelRequest, ModelResponse
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage
from langchain_core.tools import tool

from app.gateway import context_usage
from deerflow.agents.lead_agent.agent import build_middlewares
from deerflow.agents.middlewares.context_usage_middleware import CONTEXT_USAGE_KEY, ContextUsageMiddleware
from deerflow.agents.middlewares.context_window_guard_middleware import (
    ContextWindowGuardMiddleware,
    count_request_tokens,
    estimate_request_tokens,
)
from deerflow.config.app_config import AppConfig
from deerflow.config.model_config import ModelConfig
from deerflow.config.sandbox_config import SandboxConfig
from deerflow.tools.mcp_metadata import tag_mcp_tool


def _stack(*, token_usage_enabled: bool = True, context_window: int | None = None, **model_extra):
    config = AppConfig(sandbox=SandboxConfig(use="deerflow.sandbox.local:LocalSandboxProvider"))
    config.title.enabled = config.memory.enabled = config.summarization.enabled = False
    config.token_usage.enabled = token_usage_enabled
    config.models = [ModelConfig(name="offline", use="langchain_openai.ChatOpenAI", model="offline", context_window=context_window, **model_extra)]
    config._build_name_indexes()
    return build_middlewares(
        config={"configurable": {}},
        model_name="offline",
        app_config=config,
        memory_enabled=False,
        owns_agent_skill_projection=False,
    )


def test_context_usage_middleware_is_installed_before_coalescing() -> None:
    names = [type(middleware).__name__ for middleware in _stack()]

    assert "ContextUsageMiddleware" in names
    assert names.index("ContextUsageMiddleware") < names.index("SystemMessageCoalescingMiddleware")
    # It must observe the request after the dynamic/durable-context producers.
    assert names.index("DynamicContextMiddleware") < names.index("ContextUsageMiddleware")
    assert names.index("DurableContextMiddleware") < names.index("ContextUsageMiddleware")


def test_context_usage_middleware_follows_the_token_usage_switch() -> None:
    names = [type(middleware).__name__ for middleware in _stack(token_usage_enabled=False)]

    assert "ContextUsageMiddleware" not in names


def test_context_usage_middleware_receives_the_model_capacity() -> None:
    stack = _stack(context_window=64000)
    middleware = next(item for item in stack if isinstance(item, ContextUsageMiddleware))
    runtime = SimpleNamespace(context={"thread_id": "thread-1"})
    request = ModelRequest(
        model=SimpleNamespace(),
        messages=[],
        system_message=SystemMessage(content="prompt"),
        tools=[],
        state={"messages": []},
        runtime=runtime,
    )

    returned = middleware.wrap_model_call(request, lambda _request: ModelResponse(result=[AIMessage(content="done", id="ai-1")]))

    snapshot = returned.result[0].additional_kwargs[CONTEXT_USAGE_KEY]
    assert snapshot["context_window"] == 64000
    assert snapshot["model_name"] == "offline"
    assert middleware.release_policy_parameters()["snapshot_version"] == 2


@pytest.mark.parametrize(("num_ctx", "short"), [(32_768, True), (262_144, False)], ids=["local-window", "large-window"])
def test_the_breakdown_counts_the_tool_schemas_the_guard_sends(num_ctx: int, short: bool) -> None:
    """Fork: the guard sits further in and shortens tool schemas on a small
    window, so the full ones counted here doubled the tools' share. An Ollama
    entry declares its window as ``num_ctx`` alone."""

    @tool
    def builtin(query: str) -> str:
        """Look something up."""
        return query

    @tool
    def remote(query: str) -> str:
        """Ask a server."""
        return query

    builtin.description = remote.description = "Explains itself at length. " * 80
    stack = _stack(num_ctx=num_ctx, num_predict=8_192)
    usage = next(item for item in stack if isinstance(item, ContextUsageMiddleware))
    guard = next(item for item in stack if isinstance(item, ContextWindowGuardMiddleware))
    assert stack.index(usage) < stack.index(guard)
    request = ModelRequest(
        model=SimpleNamespace(num_ctx=num_ctx, num_predict=8_192),
        messages=[],
        system_message=SystemMessage(content="prompt"),
        tools=[builtin, tag_mcp_tool(remote)],
        state={"messages": []},
        runtime=SimpleNamespace(context={"thread_id": "thread-1"}),
    )
    sent = []

    def provider(final: ModelRequest) -> ModelResponse:
        sent.extend(final.tools)
        return ModelResponse(result=[AIMessage(content="done", id="ai-1")])

    returned = usage.wrap_model_call(request, lambda inner: guard.wrap_model_call(inner, provider))

    snapshot = returned.result[0].additional_kwargs[CONTEXT_USAGE_KEY]
    assert (sent != request.tools) is short
    assert snapshot["builtin_tools_tokens"] == count_request_tokens([], tools=sent[:1])
    assert snapshot["mcp_tools_tokens"] == count_request_tokens([], tools=sent[1:])
    assert snapshot["context_window"] == num_ctx


@pytest.mark.anyio
async def test_the_chat_shows_the_figures_the_guard_decided_with(monkeypatch: pytest.MonkeyPatch) -> None:
    """Fork: the display counted the stored messages with another estimate and
    divided by the whole window, so it read 40% while messages were left out."""
    stack = _stack(num_ctx=32_768, num_predict=8_192)
    usage = next(item for item in stack if isinstance(item, ContextUsageMiddleware))
    guard = next(item for item in stack if isinstance(item, ContextWindowGuardMiddleware))
    monkeypatch.setattr(context_usage, "get_config", lambda: usage._app_config)
    limit = int((32_768 - 8_192) * 0.9)
    sent = []

    def provider(final: ModelRequest) -> ModelResponse:
        sent.append(final)
        return ModelResponse(result=[AIMessage(content="done", id="reply")])

    async def ask(messages):
        request = ModelRequest(
            model=SimpleNamespace(model="offline", num_ctx=32_768, num_predict=8_192),
            messages=messages,
            system_message=SystemMessage(content="You are DeerFlow. " * 40),
            tools=[],
            state={"messages": []},
            runtime=SimpleNamespace(context={"thread_id": "thread-1"}),
        )
        reply = usage.wrap_model_call(request, lambda inner: guard.wrap_model_call(inner, provider)).result[0]
        accessor = SimpleNamespace(aget=AsyncMock(return_value=SimpleNamespace(values={"messages": [*messages, reply]})))
        monkeypatch.setattr(context_usage, "build_thread_checkpoint_state_accessor", AsyncMock(return_value=(accessor, {})))
        return await context_usage.build_context_usage(SimpleNamespace(), "thread-1", SimpleNamespace(list_by_thread=AsyncMock(return_value=[])))

    def read(index: int) -> list:
        call = AIMessage("", id=f"a{index}", tool_calls=[{"id": f"c{index}", "name": "read_file", "args": {"path": "/mnt/user-data/uploads/book.txt"}}])
        return [call, ToolMessage("x" * 40_000, id=f"t{index}", tool_call_id=f"c{index}", name="read_file")]

    question = HumanMessage("compare the two books", id="h1")
    fits = await ask([question, *read(1)])
    assert fits["limit_tokens"] == fits["request"]["limit_tokens"] == limit
    assert fits["request"]["total_tokens"] == estimate_request_tokens(sent[0])
    assert fits["percentage"] == fits["request"]["percentage"] == round(estimate_request_tokens(sent[0]) / limit * 100, 1)
    # Nothing was left out, so the parts of the composition are the whole.
    assert fits["breakdown"]["total_tokens"] == fits["request"]["total_tokens"]

    over = await ask([question, *read(1), *read(2), *read(3)])
    assert over["request"]["elided_results"] == 1
    assert over["request"]["total_tokens"] == estimate_request_tokens(sent[1]) <= limit
    # The composition still counts what was left out.
    assert over["breakdown"]["total_tokens"] > limit


def test_context_usage_middleware_registers_no_after_model_node() -> None:
    """LangChain gives every middleware that overrides ``after_model`` its own
    graph node, and each node execution emits an extra ``values`` SSE event per
    model call. That drifted the replay golden, so the stamp must ride the model
    node's own response instead.
    """
    assert ContextUsageMiddleware.after_model is AgentMiddleware.after_model
    assert ContextUsageMiddleware.aafter_model is AgentMiddleware.aafter_model
