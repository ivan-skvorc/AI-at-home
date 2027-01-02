"""Tests for the context-window guard (fork feature, roadmap item 34).

Ollama does not reject a prompt longer than ``num_ctx``: it truncates it and
keeps the most recent tokens, so the system prompt, the tool rules and the
user's question are the first things lost. Every protection the fork had was per
value (each tool result clamped to a share of the window) or late (compaction at
32,000 tokens, the whole window of a synced Ollama entry); none bounded the
*sum* of what one request carries. A local model asked about a cookbook read on
until the window was gone and ended the run by creating a GitHub repository.

The properties under test:
- a request that fits is sent untouched, and an unknown window is a no-op;
- a request that does not fit loses its *oldest* tool results first, in the
  request view only — the system prompt, the question and the result the model
  is waiting for always survive, and stored history is never modified;
- tool schemas count against the window, because they ride along on every call;
- on a small window tool schemas always go out in short form (same names and
  parameters, shorter text), and on a large one only as the last step before a
  refusal (FORK.md §47);
- a long chat whose older turns are what does not fit goes on without the oldest
  of them, in the request view only;
- what the guard did rides on the answer as numbers (``deerflow_request_fit``),
  the one record of it the context display can show;
- a request that still cannot fit is never sent: the run ends with a visible
  error naming the model, the room it really has, and — when the system prompt
  and tools are what fills it — the fix that applies, not "start a new chat";
- compaction's token trigger follows the run model's window, as a ceiling, and
  on a small window leaves room for the fixed part of the request.
"""

from __future__ import annotations

import asyncio
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
from langchain.agents.middleware.types import ModelRequest, ModelResponse
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage

from deerflow.agents.middlewares.context_budget_middleware import ContextBudgetMiddleware
from deerflow.agents.middlewares.context_window_guard_middleware import (
    ELIDED_TOOL_RESULT_PREFIX,
    REQUEST_FIT_KEY,
    ContextWindowGuardMiddleware,
    estimate_request_tokens,
    short_tool_schema,
)
from deerflow.agents.middlewares.llm_error_handling_middleware import LLMErrorHandlingMiddleware
from deerflow.agents.middlewares.tool_transform_meta import MASKED_TRANSFORM_KIND, append_tool_transform
from deerflow.config.app_config import AppConfig
from deerflow.config.sandbox_config import SandboxConfig
from deerflow.utils.context_budget import estimate_tokens

# A synced Ollama entry: 32,768 total with 8,192 reserved for the answer leaves
# 24,576 tokens of prompt space, of which the guard fills 90%.
LOCAL = SimpleNamespace(model="qwen3:8b", num_ctx=32_768, num_predict=8_192)
PROMPT_TOKENS = 24_576
LIMIT = int(PROMPT_TOKENS * 0.9)
# Above the small-window line: full tool guidance until it would not fit.
LARGE = SimpleNamespace(model="qwen3:32b", num_ctx=131_072, num_predict=8_192)
LARGE_LIMIT = int((131_072 - 8_192) * 0.9)
NO_CONFIG = SimpleNamespace(models=[])
ANALYZE_DOCUMENT = {"type": "function", "function": {"name": "analyze_document", "description": "Read a long document in parts.", "parameters": {"type": "object", "properties": {}}}}


def _guard() -> ContextWindowGuardMiddleware:
    return ContextWindowGuardMiddleware(app_config=NO_CONFIG)


def _request(messages, *, model=LOCAL, tools=(), system="You are DeerFlow.") -> ModelRequest:
    return ModelRequest(model=model, messages=list(messages), system_message=SystemMessage(content=system), tools=list(tools), state={})


def _read(index: int, chars: int) -> list:
    call = AIMessage(content="", tool_calls=[{"id": f"c{index}", "name": "read_file", "args": {"path": "/mnt/user-data/uploads/book.html", "start_line": index}}])
    return [call, ToolMessage(content="x" * chars, tool_call_id=f"c{index}", name="read_file")]


def _schema_tool(index: int, description_chars: int) -> dict:
    return {"type": "function", "function": {"name": f"tool_{index}", "description": "d" * description_chars, "parameters": {"type": "object", "properties": {}}}}


async def _send(request: ModelRequest, asynchronous: bool):
    """Run the guard and return (what reached the model, what came back)."""
    sent: list[ModelRequest] = []

    def handler(req):
        sent.append(req)
        return AIMessage(content="ok")

    async def ahandler(req):
        return handler(req)

    if asynchronous:
        result = await _guard().awrap_model_call(request, ahandler)
    else:
        result = await asyncio.to_thread(_guard().wrap_model_call, request, handler)
    return (sent[0] if sent else None), result


ASYNC = pytest.mark.parametrize("asynchronous", [False, True], ids=["sync", "async"])


@pytest.mark.anyio
@ASYNC
async def test_a_request_that_fits_is_sent_untouched(asynchronous):
    request = _request([HumanMessage("find easy recipes"), *_read(1, 4_000)])
    sent, _ = await _send(request, asynchronous)
    assert sent is request


@pytest.mark.anyio
@ASYNC
async def test_an_unknown_window_changes_nothing_however_large(asynchronous):
    request = _request([HumanMessage("z" * 400_000)], model=SimpleNamespace(model="mystery-model"))
    sent, _ = await _send(request, asynchronous)
    assert sent is request


@pytest.mark.anyio
@ASYNC
async def test_old_tool_results_are_elided_until_the_request_fits(asynchronous):
    question = HumanMessage("find a few recipes a beginner could manage")
    messages = [question, *_read(1, 40_000), *_read(2, 40_000), *_read(3, 20_000)]
    request = _request(messages, tools=[ANALYZE_DOCUMENT])
    assert estimate_request_tokens(request) > PROMPT_TOKENS

    sent, _ = await _send(request, asynchronous)

    assert estimate_request_tokens(sent) <= PROMPT_TOKENS
    assert sent.system_message.content == "You are DeerFlow."
    assert sent.messages[0] is question
    assert sent.messages[-1].content == "x" * 20_000, "the result the model is waiting for must survive"
    elided = [m for m in sent.messages if isinstance(m, ToolMessage) and m.content.startswith(ELIDED_TOOL_RESULT_PREFIX)]
    assert [m.tool_call_id for m in elided] == ["c1"], "only the oldest result needed to go"
    assert "analyze_document" in elided[0].content
    # Request view only: the conversation's stored messages keep their content.
    assert messages[2].content == "x" * 40_000


@pytest.mark.anyio
@ASYNC
async def test_tool_schemas_count_against_the_window(asynchronous):
    # ~75K tokens of tool schema leave too little room for two reads that
    # would fit comfortably without them.
    tools = [_schema_tool(i, 30_000) for i in range(10)]
    request = _request([HumanMessage("q"), *_read(1, 160_000), *_read(2, 16_000)], model=LARGE, tools=tools)
    assert estimate_request_tokens(_request(request.messages, model=LARGE)) < LARGE_LIMIT
    assert estimate_request_tokens(request) > LARGE_LIMIT

    sent, _ = await _send(request, asynchronous)

    assert estimate_request_tokens(sent) <= LARGE_LIMIT
    assert sent.messages[2].content.startswith(ELIDED_TOOL_RESULT_PREFIX)
    # analyze_document is not bound here, so the note must not send the model after it.
    assert "analyze_document" not in sent.messages[2].content
    # A large window keeps its full tool guidance while the request fits with it.
    assert sent.tools == tools


@pytest.mark.anyio
@ASYNC
async def test_a_masked_result_keeps_its_pointer_while_a_full_one_can_go(asynchronous):
    """Fork, roadmap item 70: a pointer is the oldest result and nearly free, so it goes last."""
    pointer = "[Old tool result masked to save context: read_file of /mnt/user-data/uploads/book.html, 40,000 characters. " + "The file may have changed since. " * 12 + "]"
    masked = _read(1, 0)
    masked[1] = masked[1].model_copy(update={"content": pointer, "additional_kwargs": {"deerflow_tool_transforms": [{"kind": "masked", "by": "ToolResultMaskingMiddleware", "version": "1"}]}})
    sent, _ = await _send(_request([HumanMessage("go on"), *masked, *_read(2, 80_000), *_read(3, 20_000)]), asynchronous)
    assert sent.messages[2].content == pointer
    assert sent.messages[4].content.startswith(ELIDED_TOOL_RESULT_PREFIX)


def _long_tool() -> dict:
    return {
        "type": "function",
        "function": {
            "name": "write_file",
            "description": "Write a file to the workspace. " + "Worked example with caveats. " * 200,
            "parameters": {
                "type": "object",
                "title": "WriteFileArgs",
                "properties": {
                    "path": {"type": "string", "title": "Path", "description": "Where to write it. " + "More detail. " * 60},
                    # A parameter that happens to be called "title" is a parameter, not a schema title.
                    "title": {"type": "string", "description": "Document title."},
                    "mode": {"anyOf": [{"type": "string", "enum": ["w", "a"], "title": "Mode"}, {"type": "null"}], "default": "w"},
                },
                "required": ["path", "title"],
            },
        },
    }


@pytest.mark.anyio
@ASYNC
async def test_a_small_window_always_sends_tool_schemas_in_short_form(asynchronous):
    # The reported case was a brand-new chat: ~8K tokens of full tool schemas
    # is a third of a synced 32K entry before the user has typed anything.
    from langchain_core.tools import StructuredTool
    from pydantic import BaseModel, Field

    class LookupArgs(BaseModel):
        city: str = Field(description="The city to look up. " + "Background the model does not need. " * 10)
        units: str = Field(default="metric", description="metric or imperial.")

    lookup = StructuredTool.from_function(
        func=lambda city, units="metric": city,
        name="lookup",
        description="Look up the weather for a city. " + "This paragraph is long background the model does not need every turn. " * 20,
        args_schema=LookupArgs,
    )

    original = _long_tool()
    request = _request([HumanMessage("hi")], tools=[original, lookup])
    assert estimate_request_tokens(request) < LIMIT, "it fits either way; small windows shorten anyway"

    sent, _ = await _send(request, asynchronous)

    short, short_lookup = sent.tools
    function = short["function"]
    assert function["name"] == "write_file"
    assert function["description"].startswith("Write a file to the workspace.") and len(function["description"]) <= 280
    params = function["parameters"]
    assert set(params["properties"]) == {"path", "title", "mode"} and params["required"] == ["path", "title"]
    assert "title" not in params and "title" not in params["properties"]["path"]
    # An optional argument keeps its type, enum and a real default; the null branch goes.
    assert params["properties"]["mode"] == {"type": "string", "enum": ["w", "a"], "default": "w"}
    assert len(params["properties"]["path"]["description"]) <= 120
    # A LangChain tool is rendered the same way, under its own name.
    assert short_lookup["function"]["name"] == "lookup" and set(short_lookup["function"]["parameters"]["properties"]) == {"city", "units"}
    assert len(short_lookup["function"]["description"]) <= 280
    assert estimate_request_tokens(sent) < estimate_request_tokens(request)
    # Request view only: the bound tools are untouched.
    assert original == _long_tool() and lookup.name == "lookup" and len(lookup.description) > 280


@pytest.mark.anyio
@ASYNC
async def test_a_large_window_shortens_tool_schemas_before_refusing(asynchronous):
    tools = [_schema_tool(i, 50_000) for i in range(10)]  # ~125K tokens in full
    request = _request([HumanMessage("q")], model=LARGE, tools=tools)

    sent, _ = await _send(request, asynchronous)

    assert sent is not None, "short form fits, so the request goes out"
    assert estimate_request_tokens(sent) <= LARGE_LIMIT
    assert [tool["function"]["name"] for tool in sent.tools] == [f"tool_{i}" for i in range(10)]


@pytest.mark.anyio
@ASYNC
async def test_a_request_whose_setup_fills_the_window_names_the_real_limit_and_cause(asynchronous):
    # The reported message said "needs about 22,910 tokens, and the window leaves
    # 24,576" — a refusal that read as a bug, because the limit enforced is 90%
    # of that. And it told the user to start a new chat, which would be just as
    # large: the system prompt and tool schemas were what filled the window.
    request = _request([HumanMessage("hi")], system="s" * 100_000)

    sent, result = await _send(request, asynchronous)

    assert sent is None
    assert f"{LIMIT:,}" in result.content and f"{PROMPT_TOKENS:,}" in result.content
    assert "32,768" in result.content and "8,192" in result.content
    assert "system prompt and 0 tool definitions" in result.content
    assert "num_ctx" in result.content
    assert "new chat" not in result.content and "new one" not in result.content


@pytest.mark.anyio
@ASYNC
async def test_a_request_that_cannot_fit_is_never_sent(asynchronous):
    request = _request([HumanMessage("summarise this: " + "y" * 120_000)])

    sent, result = await _send(request, asynchronous)

    assert sent is None
    assert isinstance(result, AIMessage)
    assert result.additional_kwargs["deerflow_error_fallback"] is True
    assert result.additional_kwargs["error_type"] == "context_window_exceeded"
    assert "qwen3:8b" in result.content
    assert f"{PROMPT_TOKENS:,}" in result.content and f"{LIMIT:,}" in result.content
    # The conversation is what outgrew the window here, so compaction is the fix.
    assert "/compact" in result.content
    assert result.additional_kwargs["error_detail"] == result.content


@pytest.mark.anyio
@ASYNC
@pytest.mark.parametrize("model", [LOCAL, LARGE], ids=["32k", "128k"])
async def test_a_long_chat_goes_on_without_its_oldest_turns(asynchronous, model):
    # Text-only turns that compaction did not shrink (it is off, failed or in
    # its cooldown). The inner ContextBudgetMiddleware trims such a request, but
    # this guard is outside it and used to end the run first.
    limit = LIMIT if model is LOCAL else LARGE_LIMIT
    turn = limit // 5 * 4  # characters for a fifth of the room, so six turns do not fit
    history = [message for index in range(6) for message in (HumanMessage(f"question {index}"), AIMessage(content=f"{index}" * turn))]
    question = HumanMessage("and what did you conclude?")
    request = _request([*history, question], model=model, tools=[_long_tool()])
    assert estimate_request_tokens(request) > limit

    sent, _ = await _send(request, asynchronous)

    assert sent is not None, "older turns can go, so the chat goes on"
    assert estimate_request_tokens(sent) <= limit
    assert sent.system_message.content == "You are DeerFlow."
    assert sent.messages[-1].content == question.content
    # Oldest first: what is left is the end of the conversation, in order.
    kept = [message.content for message in sent.messages]
    assert 1 < len(kept) < len(request.messages)
    assert kept == [message.content for message in request.messages][-len(kept) :]
    assert len(request.messages) == 13, "request view only"


def test_the_short_form_leaves_out_what_a_call_must_not_hold():
    # The bound tool checks a `not` and says what to do instead. str_replace
    # spelled its refused placeholder texts out twice, ~350 tokens a request.
    tool = {
        "type": "function",
        "function": {
            "name": "edit",
            "description": "Edit a file.",
            "parameters": {
                "type": "object",
                "oneOf": [{"required": ["text"], "not": {"required": ["edits"]}}, {"required": ["edits"]}],
                "properties": {
                    "text": {"type": "string", "not": {"pattern": "elided"}},
                    "edits": {"type": "array", "items": {"type": "object", "properties": {"not": {"type": "string"}}}},
                },
            },
        },
    }
    parameters = short_tool_schema(tool)["function"]["parameters"]
    assert parameters["oneOf"] == [{"required": ["text"]}, {"required": ["edits"]}], "which arguments go together stays"
    assert parameters["properties"]["text"] == {"type": "string"}
    assert set(parameters["properties"]["edits"]["items"]["properties"]) == {"not"}, "a parameter named `not` is a parameter"


def test_cjk_text_is_not_undercounted():
    # Four characters per token is right for English prose and four times too
    # optimistic for Chinese, where a character is about a token.
    assert estimate_tokens("食谱" * 500) >= 1_000
    assert estimate_tokens("a" * 1_000) == 250
    assert estimate_tokens("") == 0


class TestCompactionTrigger:
    """Compaction must fire before the window is full, not after."""

    def _trigger(self, monkeypatch, model, configured: int = 150_000) -> object:
        from deerflow.agents.middlewares.summarization_middleware import create_summarization_middleware
        from deerflow.config.memory_config import MemoryConfig
        from deerflow.config.summarization_config import ContextSize, SummarizationConfig

        model.with_config.return_value = model
        monkeypatch.setattr("deerflow.agents.middlewares.summarization_middleware.create_chat_model", lambda **kw: model)
        # The shipped config.example.yaml trigger, unless a test passes its own.
        summarization = SummarizationConfig(enabled=True, trigger=ContextSize(type="tokens", value=configured))
        app_config = SimpleNamespace(summarization=summarization, memory=MemoryConfig(enabled=False), models=[])
        return create_summarization_middleware(app_config=app_config).trigger

    def test_a_small_window_lowers_the_token_trigger(self, monkeypatch):
        # Half the prompt space (12,288) was above what the guard leaves for
        # messages once the system prompt and tool schemas ride along, so a long
        # text-only chat was refused before compaction ever fired: 90% of 24,576
        # less the 12,000-token allowance for the fixed part of the request.
        model = MagicMock(num_ctx=32_768, num_predict=8_192)
        assert self._trigger(monkeypatch, model) == ("tokens", 10_118)

    def test_a_mid_sized_local_window_keeps_half_its_prompt_space(self, monkeypatch):
        model = MagicMock(num_ctx=65_536, num_predict=8_192)
        assert self._trigger(monkeypatch, model) == ("tokens", 28_672)

    @pytest.mark.parametrize(
        ("window", "expected"),
        [(131_072, 61_440), (200_000, 95_904), (500_000, 150_000), (1_000_000, 150_000)],
        ids=["128k", "200k", "500k", "1m"],
    )
    def test_a_large_window_compacts_at_half_its_prompt_space_up_to_the_configured_trigger(self, monkeypatch, window, expected):
        # A 500K or 1M window compacted at 32,000 tokens, a 32K model's whole
        # window, whatever its size (roadmap item 79, A1). The shipped trigger
        # is now the ceiling a large window reaches.
        model = MagicMock(num_ctx=window, num_predict=8_192)
        assert self._trigger(monkeypatch, model) == ("tokens", expected)

    def test_an_unknown_window_compacts_at_the_fallback(self, monkeypatch):
        # An undeclared window may be a 32K model, so the shipped ceiling meant
        # for a declared large one does not reach it.
        model = MagicMock()  # every attribute is a Mock, never a usable window
        assert self._trigger(monkeypatch, model) == ("tokens", 32_000)

    def test_an_unknown_window_keeps_an_operator_trigger_below_the_fallback(self, monkeypatch):
        model = MagicMock()
        assert self._trigger(monkeypatch, model, configured=20_000) == ("tokens", 20_000)

    def test_the_shipped_trigger_is_the_ceiling_tested_here(self):
        import yaml

        example = yaml.safe_load((Path(__file__).resolve().parents[2] / "config.example.yaml").read_text(encoding="utf-8"))
        assert example["summarization"]["trigger"] == [{"type": "tokens", "value": 150_000}]


class TestWiring:
    def _sandbox_config(self):
        from deerflow.config.app_config import AppConfig
        from deerflow.config.sandbox_config import SandboxConfig

        return AppConfig(sandbox=SandboxConfig(use="deerflow.sandbox.local:LocalSandboxProvider"))

    def test_the_lead_chain_guards_right_after_the_last_built_in_request_transform(self):
        from deerflow.agents.lead_agent.agent import build_middlewares
        from deerflow.agents.middlewares.model_content_compatibility_middleware import ModelContentCompatibilityMiddleware

        stack = build_middlewares(config={"configurable": {}}, model_name="gpt-4o", app_config=self._sandbox_config())
        guard = next(i for i, m in enumerate(stack) if isinstance(m, ContextWindowGuardMiddleware))
        assert isinstance(stack[guard - 1], ModelContentCompatibilityMiddleware)

    def test_both_chains_mask_old_results_before_anything_measures_the_request(self):
        from deerflow.agents.lead_agent.agent import build_middlewares
        from deerflow.agents.middlewares.llm_error_handling_middleware import LLMErrorHandlingMiddleware
        from deerflow.agents.middlewares.tool_error_handling_middleware import build_subagent_runtime_middlewares
        from deerflow.agents.middlewares.tool_result_masking_middleware import ToolResultMaskingMiddleware

        config = self._sandbox_config()
        lead = build_middlewares(config={"configurable": {}}, model_name="gpt-4o", app_config=config)
        for stack in (lead, build_subagent_runtime_middlewares(app_config=config, model_name="gpt-4o")):
            names = [type(middleware).__name__ for middleware in stack]
            masking = names.index("ToolResultMaskingMiddleware")
            # A fallback model must be judged by its own window, on every attempt.
            assert isinstance(stack[masking - 1], LLMErrorHandlingMiddleware)
            assert names.index("ToolOutputBudgetMiddleware") < masking < names.index("ToolErrorHandlingMiddleware") < names.index("ContextWindowGuardMiddleware")
        config.tool_output.masking.enabled = False
        assert not any(isinstance(middleware, ToolResultMaskingMiddleware) for middleware in build_middlewares(config={"configurable": {}}, model_name="gpt-4o", app_config=config))

    def test_the_subagent_chain_is_guarded_too(self):
        from deerflow.agents.middlewares.model_content_compatibility_middleware import ModelContentCompatibilityMiddleware
        from deerflow.agents.middlewares.tool_error_handling_middleware import build_subagent_runtime_middlewares

        stack = build_subagent_runtime_middlewares(app_config=self._sandbox_config(), model_name="gpt-4o")
        guard = next(i for i, m in enumerate(stack) if isinstance(m, ContextWindowGuardMiddleware))
        assert isinstance(stack[guard - 1], ModelContentCompatibilityMiddleware)


def _fit(result) -> dict | None:
    message = result if isinstance(result, AIMessage) else result.result[-1]
    return message.additional_kwargs.get(REQUEST_FIT_KEY)


@pytest.mark.anyio
@ASYNC
async def test_the_answer_records_what_its_request_cost_and_had_room_for(asynchronous):
    request = _request([HumanMessage("find easy recipes"), *_read(1, 4_000)], tools=[ANALYZE_DOCUMENT])

    sent, result = await _send(request, asynchronous)

    assert _fit(result) == {
        "total": estimate_request_tokens(sent),
        "limit": LIMIT,
        "masked_results": 0,
        "elided_results": 0,
        "dropped_messages": 0,
        "first_kept_message_id": None,
        "model": "qwen3:8b",
    }


@pytest.mark.anyio
@ASYNC
async def test_an_unknown_window_records_nothing(asynchronous):
    _, result = await _send(_request([HumanMessage("hi")], model=SimpleNamespace(model="mystery-model")), asynchronous)
    assert _fit(result) is None


@pytest.mark.anyio
@ASYNC
async def test_the_record_counts_the_results_sent_as_pointers_and_the_ones_left_out(asynchronous):
    masked = _read(1, 400)
    append_tool_transform(masked[1].additional_kwargs, MASKED_TRANSFORM_KIND, by="ToolResultMaskingMiddleware")
    request = _request([HumanMessage("find a few recipes"), *masked, *_read(2, 60_000), *_read(3, 60_000), *_read(4, 40_000)])

    sent, result = await _send(request, asynchronous)

    fit = _fit(result)
    assert fit["total"] == estimate_request_tokens(sent) <= fit["limit"]
    assert (fit["masked_results"], fit["elided_results"], fit["dropped_messages"]) == (1, 2, 0)


@pytest.mark.anyio
@ASYNC
async def test_the_record_names_the_first_message_of_the_conversation_that_was_sent(asynchronous):
    turn = LIMIT // 5 * 4
    history = [message for index in range(6) for message in (HumanMessage(f"SECRET question {index}", id=f"h{index}"), AIMessage(content=f"{index}" * turn, id=f"a{index}"))]
    memory = SystemMessage("SECRET memory", id="memory", additional_kwargs={"hide_from_ui": True})
    request = _request([memory, *history, HumanMessage("and what did you conclude?", id="now")])

    sent, result = await _send(request, asynchronous)

    fit = _fit(result)
    kept = [message.id for message in sent.messages if message.id != "memory"]
    assert fit["dropped_messages"] == len(request.messages) - len(sent.messages) > 0
    assert fit["first_kept_message_id"] == kept[0]
    assert fit["total"] == estimate_request_tokens(sent)
    # Numbers, one message id and the model name: never any of the conversation.
    assert "SECRET" not in repr(fit)


@pytest.mark.anyio
@ASYNC
@pytest.mark.parametrize("cause", ["reported usage", "refused request"])
async def test_the_record_includes_what_the_budget_behind_the_guard_left_out(asynchronous, cause):
    """``ContextBudgetMiddleware`` trims by the provider's own counts, and once more
    after the provider refused a request. The chat then said nothing was left out."""
    turn = "word " * 860
    history = [message for index in range(10) for message in (HumanMessage(turn, id=f"h{index}"), AIMessage(turn, id=f"a{index}"))]
    if cause == "reported usage":
        history[-1].usage_metadata = {"input_tokens": 26_000, "output_tokens": 900, "total_tokens": 26_900}
        history[-1].response_metadata = {"model_provider": "openai"}
    request = _request([*history, HumanMessage("and now?", id="now")])
    assert estimate_request_tokens(request) <= LIMIT, "the guard itself has nothing to leave out"
    delivered: list[ModelRequest] = []

    def provider(final):
        delivered.append(final)
        if cause == "refused request" and len(delivered) == 1:
            error = RuntimeError("Error code: 400 - This model's maximum context length is 16000 tokens. However, your messages resulted in 21000 tokens.")
            error.status_code = 400
            raise error
        return ModelResponse(result=[AIMessage(content="ok", id="reply")])

    async def aprovider(final):
        return provider(final)

    handler = LLMErrorHandlingMiddleware(app_config=AppConfig(sandbox=SandboxConfig(use="test")))
    budget = ContextBudgetMiddleware(32_768, output_reserve_tokens=8_192)
    guard = _guard()
    if asynchronous:

        async def inner(outer):
            return await guard.awrap_model_call(outer, lambda guarded: budget.awrap_model_call(guarded, aprovider))

        result = await handler.awrap_model_call(request, inner)
    else:
        result = handler.wrap_model_call(request, lambda outer: guard.wrap_model_call(outer, lambda guarded: budget.wrap_model_call(guarded, provider)))

    sent = delivered[-1].messages
    fit = _fit(result)
    assert fit["dropped_messages"] == len(request.messages) - len(sent) > 0
    assert fit["first_kept_message_id"] == sent[0].id
    assert fit["total"] == estimate_request_tokens(delivered[-1])


@pytest.mark.anyio
@ASYNC
async def test_a_dropped_internal_notice_is_not_a_message_of_the_conversation(asynchronous):
    # The step-limit notice is worth less than the results next to it, so it goes
    # first. Nobody wrote it, so the chat must not say a message was left out.
    notice = HumanMessage("n" * 4_000, name="final_turn_notice", additional_kwargs={"hide_from_ui": True})
    question = HumanMessage("q" * int((LIMIT - 400) * 4), id="now")

    sent, result = await _send(_request([question, notice]), asynchronous)

    assert [message.id for message in sent.messages] == ["now"]
    assert _fit(result)["dropped_messages"] == 0
    assert _fit(result)["first_kept_message_id"] is None


@pytest.mark.anyio
@ASYNC
async def test_a_refusal_records_the_size_that_did_not_fit(asynchronous):
    sent, result = await _send(_request([HumanMessage("summarise this: " + "y" * 120_000)]), asynchronous)

    assert sent is None
    fit = _fit(result)
    assert fit["total"] > fit["limit"] == LIMIT
    assert f"{fit['total']:,}" in result.content, "the message and the figure say the same number"
    assert fit["dropped_messages"] == 0


@pytest.mark.anyio
@ASYNC
async def test_the_record_lands_on_a_copy_of_the_models_own_message(asynchronous):
    original = AIMessage(content="done", id="a1", additional_kwargs={"refusal": None})
    response = ModelResponse(result=[original, ToolMessage("structured", tool_call_id="s1")])
    request = _request([HumanMessage("hi")])

    async def ahandler(_request):
        return response

    returned = await _guard().awrap_model_call(request, ahandler) if asynchronous else _guard().wrap_model_call(request, lambda _request: response)

    assert returned.result[0].additional_kwargs["refusal"] is None
    assert REQUEST_FIT_KEY in returned.result[0].additional_kwargs
    assert REQUEST_FIT_KEY not in returned.result[1].additional_kwargs
    assert REQUEST_FIT_KEY not in original.additional_kwargs
