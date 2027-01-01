"""Grok on xAI's Responses API: encrypted reasoning goes back, and the thread can go anywhere."""

from __future__ import annotations

import asyncio
import json
import re
from pathlib import Path
from types import SimpleNamespace

import httpx
import openai
import pytest
import yaml
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage, message_chunk_to_message
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_ollama import ChatOllama
from langchain_openai.chat_models import base as langchain_openai_base
from support import xai_responses
from support.xai_responses import CALL, REASONING

from deerflow.agents.middlewares.llm_error_handling_middleware import LLMErrorHandlingMiddleware
from deerflow.config.app_config import AppConfig
from deerflow.config.model_config import ModelConfig
from deerflow.config.sandbox_config import SandboxConfig
from deerflow.models import patched_grok
from deerflow.models.factory import create_chat_model
from deerflow.models.subscription_providers import ChatGPTSubscriptionChatModel

TOOL = {"type": "function", "function": {"name": "lookup", "description": "Look up a value", "parameters": {"type": "object", "properties": {}}}}
QUESTION = HumanMessage("Find the value")
RESULT = ToolMessage("42", tool_call_id="call-one")
# What the page sends per mode: a contract that lists `xhigh` puts every mode one rung up
# (frontend/src/core/models/reasoning.ts). The page turns Flash into Reasoning on a model
# that always thinks; an API caller can still ask for it.
MODES = {"flash": (False, "minimal"), "thinking": (True, "medium"), "pro": (True, "high"), "ultra": (True, "xhigh")}
ENTRY = {"name": "xai-grok-4.7", "use": "deerflow.models.patched_grok:PatchedChatGrok", "model": "grok-4.7", "api_key": "xai-key", "base_url": "https://api.x.ai/v1", "max_retries": 0, "max_tokens": 32000, "supports_thinking": True}


def _stock_entries() -> dict[str, dict]:
    """The xAI blocks of config.example.yaml, uncommented as the key sync does it."""
    example = (Path(__file__).resolve().parents[2] / "config.example.yaml").read_text(encoding="utf-8")
    block = example.split("BEGIN auto-model-config: xai", 1)[1].split("\n", 1)[1].split("# === END auto-model-config: xai", 1)[0]
    return {entry["model"]: {**entry, "api_key": "xai-key"} for entry in yaml.safe_load(re.sub(r"(?m)^( *)# ?", r"\1", block))}


@pytest.mark.parametrize(
    ("model", "sent", "nothing_asked"),
    [
        ("grok-4.7", {"flash": "low", "thinking": "medium", "pro": "high", "ultra": "xhigh"}, {False: "high", True: "high"}),
        ("grok-4.3", {"flash": "none", "thinking": "medium", "pro": "high", "ultra": "xhigh"}, {False: "none", True: "low"}),
    ],
)
def test_each_mode_sends_its_effort_from_the_stock_entry(model, sent, nothing_asked):
    """Without a contract no effort was sent, and every mode ran at xAI's default (roadmap item 79, F2).

    ``nothing_asked`` is a call without a mode, by its thinking switch: titles, summaries and
    memory ask for no thinking, an IM channel for thinking. Neither may name an effort that
    xAI refuses, and ``none`` is refused by grok-4.7.
    """
    requests = []

    def handle(request):
        requests.append((str(request.url), json.loads(request.content)))
        return xai_responses.reply(requests[-1][1], xai_responses.message("Hi"))

    config = AppConfig(models=[ModelConfig(**_stock_entries()[model])], sandbox=SandboxConfig(use="deerflow.sandbox.local:LocalSandboxProvider"))

    def effort(thinking: bool, asked: str | None) -> str:
        with httpx.Client(transport=httpx.MockTransport(handle), trust_env=False) as client:
            chat = create_chat_model(app_config=config, thinking_enabled=thinking, reasoning_effort=asked, attach_tracing=False, http_client=client)
            assert chat.invoke([QUESTION]).content == "Hi"
        url, body = requests[-1]
        assert url == "https://api.x.ai/v1/responses"
        assert "reasoning_effort" not in body, "the Responses API takes the effort as reasoning.effort"
        return body["reasoning"]["effort"]

    assert {mode: effort(*asked) for mode, asked in MODES.items()} == sent
    assert {thinking: effort(thinking, None) for thinking in (False, True)} == nothing_asked
    assert effort(True, "max") == "xhigh"


@pytest.fixture
def xai():
    """The configured entry over a fake api.x.ai that calls a tool, then answers."""
    state = SimpleNamespace(requests=[], early_reasoning=None, refuse=None, refusal_status=400, failure=None, answer=xai_responses.message("It is 42"))

    def handle(request):
        body = json.loads(request.content)
        state.requests.append((str(request.url), body))
        if state.refuse and state.refuse(body):
            return httpx.Response(state.refusal_status, json={"code": "Client specified an invalid argument", "error": state.refuse(body)})
        answered = any(item.get("type") == "function_call_output" for item in body["input"])
        output = [state.answer] if answered else [REASONING, CALL]
        if state.failure:
            return xai_responses.event_stream([*xai_responses.stream_events(body["model"], *output)[:-2], state.failure])
        return xai_responses.reply(body, *output, early_reasoning=state.early_reasoning)

    transport = httpx.MockTransport(handle)
    client, async_client = httpx.Client(transport=transport, trust_env=False), httpx.AsyncClient(transport=transport, trust_env=False)
    config = AppConfig(models=[ModelConfig(**ENTRY)], sandbox=SandboxConfig(use="deerflow.sandbox.local:LocalSandboxProvider"))
    state.model = create_chat_model(app_config=config, attach_tracing=False, http_client=client, http_async_client=async_client)
    yield state
    client.close()
    asyncio.run(async_client.aclose())


def _ask(model, history, mode: str) -> AIMessage:
    bound = model.bind_tools([TOOL])

    async def drain():
        return [chunk async for chunk in bound.astream(history)]

    if mode == "invoke":
        return bound.invoke(history)
    if mode == "ainvoke":
        return asyncio.run(bound.ainvoke(history))
    chunks = asyncio.run(drain()) if mode == "astream" else list(bound.stream(history))
    assert len({chunk.id for chunk in chunks}) == 1, "the page would show one reply as two messages"
    reply = chunks[0]
    for chunk in chunks[1:]:
        reply += chunk
    return message_chunk_to_message(reply)


# DeerFlow streams every run; OpenAI's servers also put an unfinished value in the item's first event.
@pytest.mark.parametrize(("mode", "early_reasoning"), [("invoke", None), ("ainvoke", None), ("stream", None), ("astream", None), ("astream", "unfinished")])
def test_the_reasoning_of_a_tool_call_goes_back_as_it_came(xai, mode, early_reasoning):
    xai.early_reasoning = early_reasoning
    first = _ask(xai.model, [QUESTION], mode)
    second = _ask(xai.model, [QUESTION, first, RESULT], mode)
    third = _ask(xai.model, [QUESTION, first, RESULT, second, HumanMessage("Thanks")], mode)

    assert [call["name"] for call in first.tool_calls] == ["lookup"]
    assert [second.content, third.content] == ["It is 42", "It is 42"]
    url, body = xai.requests[1]
    assert url == "https://api.x.ai/v1/responses"
    assert body["store"] is False and body["include"] == ["reasoning.encrypted_content"] and body["max_output_tokens"] == 32000
    call = {key: CALL[key] for key in ("type", "name", "arguments", "call_id")}
    followup = [{"type": "message", "role": "user", "content": "Find the value"}, REASONING, call, {"type": "function_call_output", "call_id": "call-one", "output": "42"}]
    assert body["input"] == followup
    answer = {"type": "message", "role": "assistant", "content": [{"type": "output_text", "text": "It is 42", "annotations": []}]}
    assert xai.requests[2][1]["input"] == [*followup, answer, {"type": "message", "role": "user", "content": "Thanks"}]


def test_a_grok_thread_continues_on_any_other_model(xai):
    """Ollama and Gemini raise on Responses content blocks, and the ChatGPT plan would paste them into the prompt."""
    first = _ask(xai.model, [QUESTION], "astream")
    history = [QUESTION, first, RESULT, _ask(xai.model, [QUESTION, first, RESULT], "astream"), HumanMessage("Thanks")]
    assert [message.content for message in history if isinstance(message, AIMessage)] == ["", "It is 42"]

    ollama = ChatOllama(model="qwen3.8:27b")._convert_messages_to_ollama_messages(history)
    gemini = ChatGoogleGenerativeAI(model="gemini-4-neon", api_key="key")._prepare_request(history)["contents"]
    plan = ChatGPTSubscriptionChatModel(model="account-model")._convert_messages(history)
    chat = langchain_openai_base.ChatOpenAI(model="m", api_key="key")._get_request_payload(history)["messages"]
    for request in (ollama, gemini, plan, chat):
        assert "It is 42" in str(request) and "sealed-reasoning" not in str(request)


def test_another_providers_blocks_and_unfinished_reasoning_stay_out_of_groks_history(xai):
    gpt = AIMessage(
        [
            {"type": "reasoning", "id": "rs_gpt", "summary": [], "encrypted_content": "openai-only"},
            {"type": "text", "text": "Looking.", "id": "msg_gpt"},
            {"type": "function_call", "id": "fc_gpt", "call_id": "call-one", "name": "lookup", "arguments": "{}"},
        ],
        tool_calls=[{"name": "lookup", "args": {}, "id": "call-one"}],
        response_metadata={"id": "resp_gpt", "model_provider": "openai"},
    )
    claude = AIMessage([{"type": "thinking", "thinking": "Hm.", "signature": "s"}, {"type": "text", "text": "Done."}])
    cut_off = AIMessage("Half", additional_kwargs={patched_grok.REASONING_ITEMS_KEY: [{key: value for key, value in REASONING.items() if key != "encrypted_content"}]})
    _ask(xai.model, [QUESTION, gpt, RESULT, claude, cut_off, HumanMessage("Go on")], "invoke")

    sent = xai.requests[0][1]["input"]
    assert [item["type"] for item in sent] == ["message", "message", "function_call", "function_call_output", "message", "message", "message"]
    assert [item["content"][0]["text"] for item in sent if item.get("role") == "assistant"] == ["Looking.", "Done.", "Half"]
    assert not any("id" in item for item in sent)


# The first is the wording xAI documents for a damaged item. The others are what a server says to a shape it does not take.
@pytest.mark.parametrize(
    ("status", "refusal"),
    [(400, "Could not decrypt the provided encrypted_content"), (400, "Invalid reasoning item"), (422, "Failed to deserialize the JSON body into the target type")],
)
@pytest.mark.parametrize("mode", ["invoke", "ainvoke", "stream", "astream"])
def test_reasoning_that_xai_refuses_does_not_end_the_thread(xai, mode, status, refusal):
    history = [QUESTION, _ask(xai.model, [QUESTION], mode), RESULT]
    xai.refusal_status = status
    xai.refuse = lambda body: any(item["type"] == "reasoning" for item in body["input"]) and refusal
    assert _ask(xai.model, history, mode).content == "It is 42"
    refused, retried = (body["input"] for _, body in xai.requests[1:])
    assert retried == [item for item in refused if item["type"] != "reasoning"]


@pytest.mark.parametrize("mode", ["invoke", "astream"])
def test_a_refusal_with_another_cause_reaches_the_caller(xai, mode):
    history = [QUESTION, _ask(xai.model, [QUESTION], mode), RESULT]
    xai.refuse = lambda body: "This model's maximum prompt length was exceeded"
    with pytest.raises(openai.BadRequestError, match="maximum prompt length"):
        _ask(xai.model, history, mode)
    assert len(xai.requests) == 3
    # With no reasoning in the history there is nothing to leave out.
    with pytest.raises(openai.BadRequestError):
        _ask(xai.model, [QUESTION], mode)
    assert len(xai.requests) == 4


@pytest.mark.parametrize(
    "failure",
    [
        {"type": "error", "code": "server_error", "message": "Overloaded", "param": None, "sequence_number": 9},
        {"type": "response.failed", "sequence_number": 9, "response": {"id": "r", "object": "response", "status": "failed", "output": [], "error": {"code": "server_error", "message": "Overloaded"}}},
    ],
    ids=["error", "response.failed"],
)
@pytest.mark.parametrize("mode", ["stream", "astream"])
def test_a_stream_that_fails_is_not_a_finished_reply(xai, mode, failure):
    """Chat Completions raises here. A skipped event would show half an answer as the whole one."""
    xai.failure = failure
    history = [QUESTION, AIMessage("", tool_calls=[{"name": "lookup", "args": {}, "id": "call-one"}]), RESULT]
    with pytest.raises(openai.APIError, match="Overloaded") as raised:
        _ask(xai.model, history, mode)
    middleware = LLMErrorHandlingMiddleware(app_config=AppConfig(sandbox=SandboxConfig(use="deerflow.sandbox.local:LocalSandboxProvider")))
    assert middleware._classify_error(raised.value) == (True, "transient")


@pytest.mark.parametrize("mode", ["invoke", "astream"])
def test_a_refusal_is_shown_and_marked(xai, mode):
    xai.answer = {**xai_responses.message(""), "content": [{"type": "refusal", "refusal": "I can't help with that."}]}
    message = _ask(xai.model, [QUESTION, AIMessage("", tool_calls=[{"name": "lookup", "args": {}, "id": "call-one"}]), RESULT], mode)
    assert message.content == message.additional_kwargs["refusal"] == "I can't help with that."


def test_a_langchain_that_reads_finished_reasoning_itself_is_left_alone(monkeypatch):
    seen = []

    def newer(event, *args, **kwargs):
        seen.append(event.type)
        return 0, 0, 0, f"read {event.type}"

    monkeypatch.setattr(langchain_openai_base, "_convert_responses_chunk_to_generation_chunk", newer)
    patched_grok._complete_responses_stream_reading()
    done = openai.types.responses.ResponseOutputItemDoneEvent.model_validate({"type": "response.output_item.done", "output_index": 0, "sequence_number": 1, "item": REASONING})
    assert langchain_openai_base._convert_responses_chunk_to_generation_chunk(done)[-1] == "read response.output_item.done"
    assert seen == ["response.output_item.done"]

    # A release that renamed the function must not stop the import.
    monkeypatch.delattr(langchain_openai_base, "_convert_responses_chunk_to_generation_chunk")
    patched_grok._complete_responses_stream_reading()
