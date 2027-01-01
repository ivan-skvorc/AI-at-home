"""Subscription inference contracts through real serializers and offline HTTP."""

from __future__ import annotations

import json
import os
from types import SimpleNamespace

import httpx
import pytest
from langchain.agents.middleware.types import ModelRequest
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage
from langchain_core.runnables.config import var_child_runnable_config
from support import xai_responses

from deerflow.models import subscription_providers as providers

TOOL = {"type": "function", "function": {"name": "lookup", "description": "Look up a value", "parameters": {"type": "object", "properties": {}}, "strict": False}}


@pytest.fixture
def wire(monkeypatch):
    state = SimpleNamespace(requests=[], tokens=[], token="subscription-secret-one", failure=False)

    def token(provider):
        state.tokens.append(provider)
        return state.token

    monkeypatch.setattr(providers, "get_access_token", token)

    def response(request):
        body = json.loads(request.content)
        state.requests.append((request, body))
        assert body["stream"] is True
        if request.url.path == "/v1/responses":
            if state.failure:
                events = [{"type": "response.failed", "response": {"error": {"code": "subscription_sharing_usage_limit_exceeded", "message": "Plan usage limit reached"}}}]
            else:
                followup = any(item.get("type") == "function_call_output" for item in body["input"])
                output = (
                    [{"type": "message", "role": "assistant", "content": [{"type": "output_text", "text": "Done"}]}]
                    if followup
                    else [
                        {"type": "reasoning", "id": "rs-one", "encrypted_content": "opaque-reasoning", "summary": []},
                        {"type": "function_call", "namespace": "deerflow", "name": "lookup", "call_id": "call-one", "arguments": "{}"},
                    ]
                )
                events = [{"type": "response.completed", "response": {"model": body["model"], "output": output, "usage": None}}]
        else:
            if state.failure:
                return httpx.Response(429, request=request, json={"error": {"message": "Subscription usage exhausted", "type": "rate_limit_error"}})
            followup = body["messages"][-1]["role"] == "tool"
            deltas = (
                [{"role": "assistant", "content": "Done"}]
                if followup
                else [
                    {"role": "assistant", "reasoning_content": "Checking "},
                    {"reasoning_content": "the value."},
                    {"tool_calls": [{"index": 0, "type": "function", "id": "call-one", "function": {"name": "lookup", "arguments": "{}"}}]},
                ]
            )
            events = [{"id": "chat-one", "object": "chat.completion.chunk", "created": 1, "model": body["model"], "choices": [{"index": 0, "delta": delta, "finish_reason": None}]} for delta in deltas]
            events.append({"id": "chat-one", "object": "chat.completion.chunk", "created": 1, "model": body["model"], "choices": [{"index": 0, "delta": {}, "finish_reason": "stop" if followup else "tool_calls"}]})
        data = "".join(f"data: {json.dumps(event)}\n\n" for event in events) + "data: [DONE]\n\n"
        return httpx.Response(200, request=request, headers={"content-type": "text/event-stream"}, content=data.encode())

    def send(client, request, **kwargs):
        return response(request)

    async def asend(client, request, **kwargs):
        return response(request)

    monkeypatch.setattr(httpx.Client, "send", send)
    monkeypatch.setattr(httpx.AsyncClient, "send", asend)
    return state


@pytest.mark.asyncio
@pytest.mark.parametrize("asynchronous", [False, True])
async def test_chatgpt_public_endpoint_namespaces_history_and_refresh(wire, asynchronous):
    model = providers.ChatGPTSubscriptionChatModel(model="account-model", temperature=0.2, max_tokens=500, metadata={"private": "ignored"})
    bound = model.bind_tools([TOOL])
    history = [SystemMessage(content="Use tools"), HumanMessage(content="Find the value")]
    first = await bound.ainvoke(history) if asynchronous else bound.invoke(history)
    assert first.tool_calls == [{"name": "lookup", "args": {}, "id": "call-one", "type": "tool_call"}]
    wire.token = "subscription-secret-two"
    history.extend([first, ToolMessage(content="42", tool_call_id="call-one")])
    second = await bound.ainvoke(history) if asynchronous else bound.invoke(history)
    assert second.content == "Done"
    assert second.response_metadata["model_name"] == "subscription-chatgpt-account-model"
    assert wire.tokens == ["chatgpt", "chatgpt"]
    for index, (request, body) in enumerate(wire.requests):
        assert str(request.url) == "https://api.openai.com/v1/responses"
        assert request.headers["authorization"] == f"Bearer subscription-secret-{'one' if index == 0 else 'two'}"
        assert request.headers["user-agent"].startswith("DeerFlow/")
        assert "originator" not in request.headers
        assert "chatgpt-account-id" not in request.headers
        assert body["store"] is False
        assert set(body) <= {"model", "instructions", "input", "store", "stream", "reasoning", "tools", "include"}
        assert body["tools"] == [{"type": "namespace", "name": "deerflow", "description": "DeerFlow tools executed by this application.", "tools": [{"type": "function", **TOOL["function"]}]}]
    replay = wire.requests[1][1]["input"]
    assert next(item for item in replay if item.get("type") == "function_call")["namespace"] == "deerflow"
    assert {"type": "reasoning", "id": "rs-one", "encrypted_content": "opaque-reasoning", "summary": []} in replay
    serialized = json.dumps(model.to_json(), default=str)
    assert "subscription-secret" not in serialized


@pytest.mark.parametrize("event", ["quota", "interrupted"])
def test_chatgpt_requires_completion_and_never_retries_subscription_limits(wire, monkeypatch, event):
    wire.failure = True
    model = providers.ChatGPTSubscriptionChatModel(model="account-model")
    if event == "interrupted":

        def send(client, request, **kwargs):
            wire.requests.append((request, json.loads(request.content)))
            return httpx.Response(200, request=request, headers={"content-type": "text/event-stream"}, content=b'data: {"type":"response.output_text.delta","delta":"Partial"}\n\n')

        monkeypatch.setattr(httpx.Client, "send", send)
    with pytest.raises(RuntimeError, match="subscription_sharing_usage_limit_exceeded" if event == "quota" else "without response.completed"):
        model.invoke("Hello")
    assert len(wire.requests) == 1


@pytest.mark.parametrize("allow_none", [False, True])
def test_chatgpt_disables_reasoning_only_when_the_catalog_supports_none(wire, allow_none):
    model = providers.ChatGPTSubscriptionChatModel(model="account-model", reasoning_effort="none", allow_reasoning_none=allow_none)
    model.invoke("Hello")
    payload = wire.requests[0][1]
    assert payload.get("reasoning") == ({"effort": "none"} if allow_none else None)


_IMAGE_BASE64 = "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAI"
_IMAGE_DATA_URL = f"data:image/png;base64,{_IMAGE_BASE64}"


@pytest.mark.asyncio
@pytest.mark.parametrize("asynchronous", [False, True])
@pytest.mark.parametrize(
    ("block", "detail"),
    [
        ({"type": "image_url", "image_url": {"url": _IMAGE_DATA_URL}}, "auto"),
        ({"type": "image_url", "image_url": {"url": _IMAGE_DATA_URL, "detail": "high"}}, "high"),
        ({"type": "image_url", "image_url": _IMAGE_DATA_URL}, "auto"),
        ({"type": "image", "base64": _IMAGE_BASE64, "mime_type": "image/png"}, "auto"),
        ({"type": "image", "url": _IMAGE_DATA_URL}, "auto"),
    ],
    ids=["view-image", "detail", "string-url", "standard-base64", "standard-url"],
)
async def test_chatgpt_sends_a_viewed_image_as_an_input_image_part(wire, asynchronous, block, detail):
    """An image block used to be JSON-dumped into the user text, base64 and all."""
    model = providers.ChatGPTSubscriptionChatModel(model="account-model")
    history = [SystemMessage(content="Look"), HumanMessage(content=[{"type": "text", "text": "Make a bracket"}, "with a hole"]), HumanMessage(content=[{"type": "text", "text": "Here are the images you've viewed:"}, block])]
    await model.ainvoke(history) if asynchronous else model.invoke(history)
    body = wire.requests[0][1]
    assert body["instructions"] == "Look"
    assert body["input"] == [
        # Text-only content is sent as before: one string.
        {"role": "user", "content": "Make a bracket\nwith a hole"},
        {"role": "user", "content": [{"type": "input_text", "text": "Here are the images you've viewed:"}, {"type": "input_image", "image_url": _IMAGE_DATA_URL, "detail": detail}]},
    ]


def test_chatgpt_keeps_an_image_it_cannot_fetch_as_text(wire):
    """A sandbox path is no URL the endpoint can fetch, so it never becomes an input_image part."""
    block = {"type": "image_url", "image_url": {"url": "/mnt/user-data/outputs/part.png"}}
    providers.ChatGPTSubscriptionChatModel(model="account-model").invoke([HumanMessage(content=[{"type": "text", "text": "Look"}, block])])
    assert wire.requests[0][1]["input"] == [{"role": "user", "content": "Look\n" + json.dumps(block)}]


def _through_the_compatibility_middleware(model, messages, supports_vision=True):
    """The history as a run hands it to *model*: what the model cannot take is replaced in the request."""
    from deerflow.agents.middlewares.model_content_compatibility_middleware import ModelContentCompatibilityMiddleware

    seen = []
    request = ModelRequest(model=model, messages=messages, tools=[])
    ModelContentCompatibilityMiddleware(supports_vision=supports_vision).wrap_model_call(request, lambda prepared: seen.append(prepared.messages))
    return seen[0]


def _shown_image(kind):
    """An image as the MCP layer, view_image, a Responses tool and a Claude thread store it."""
    return {
        "standard": {"type": "image", "base64": _IMAGE_BASE64, "mime_type": "image/png"},
        "chat-completions": {"type": "image_url", "image_url": {"url": _IMAGE_DATA_URL}},
        "responses": {"type": "input_image", "image_url": _IMAGE_DATA_URL},
        "anthropic": {"type": "image", "source": {"type": "base64", "media_type": "image/png", "data": _IMAGE_BASE64}},
        "older-langchain": {"type": "image", "source_type": "base64", "mime_type": "image/png", "data": _IMAGE_BASE64},
    }[kind]


_CALL_MESSAGE = AIMessage(content="", tool_calls=[{"name": "lookup", "args": {}, "id": "call-one"}])


@pytest.mark.parametrize("kind", ["standard", "chat-completions", "responses", "anthropic", "older-langchain"])
def test_chatgpt_sends_the_images_of_a_tool_result_inside_the_result(wire, kind):
    """The base class would paste a screenshot from an MCP tool as its base64; OpenAI takes a list of parts as the output."""
    model = providers.ChatGPTSubscriptionChatModel(model="account-model")
    result = ToolMessage(content=[{"type": "text", "text": "Two views"}, _shown_image(kind), _shown_image("standard")], tool_call_id="call-one")
    model.invoke(_through_the_compatibility_middleware(model, [HumanMessage(content="Look"), _CALL_MESSAGE, result]))
    image = {"type": "input_image", "image_url": _IMAGE_DATA_URL, "detail": "auto"}
    assert wire.requests[0][1]["input"] == [
        {"role": "user", "content": "Look"},
        {"type": "function_call", "namespace": "deerflow", "name": "lookup", "arguments": "{}", "call_id": "call-one"},
        {"type": "function_call_output", "call_id": "call-one", "output": [{"type": "input_text", "text": "Two views"}, image, image]},
    ]
    # Anthropic's image in a user message takes the same form.
    model.invoke([HumanMessage(content=[_shown_image(kind)])])
    assert wire.requests[1][1]["input"] == [{"role": "user", "content": [image]}]


def test_chatgpt_keeps_a_text_result_as_one_string_and_still_drops_a_blank_call_id(wire):
    model = providers.ChatGPTSubscriptionChatModel(model="account-model")
    model.invoke([HumanMessage(content="Look"), _CALL_MESSAGE, ToolMessage(content=[{"type": "text", "text": "One"}, "Two"], tool_call_id="call-one"), ToolMessage(content=[_shown_image("standard")], tool_call_id=" ")])
    assert wire.requests[0][1]["input"][2:] == [{"type": "function_call_output", "call_id": "call-one", "output": "One\nTwo"}]


def test_a_chat_keeps_its_images_for_when_it_returns_to_a_model_that_sees(wire):
    """A model without vision gets a note in the request; the stored thread keeps the picture."""
    model = providers.ChatGPTSubscriptionChatModel(model="account-model")
    thread = [HumanMessage(content=[{"type": "text", "text": "Like this"}, _shown_image("chat-completions")]), _CALL_MESSAGE, ToolMessage(content=[_shown_image("standard")], tool_call_id="call-one")]
    model.invoke(_through_the_compatibility_middleware(model, thread, supports_vision=False))
    blind = json.dumps(wire.requests[0][1]["input"])
    assert _IMAGE_BASE64 not in blind and blind.count("Image omitted") == 2
    model.invoke(_through_the_compatibility_middleware(model, thread))
    assert json.dumps(wire.requests[1][1]["input"]).count("input_image") == 2


@pytest.mark.asyncio
@pytest.mark.parametrize("provider,model_name,endpoint", [("grok", "grok-code", "https://cli-chat-proxy.grok.com/v1/chat/completions"), ("kimi", "kimi-for-coding", "https://api.kimi.ai/coding/v1/chat/completions")])
@pytest.mark.parametrize("mode", ["invoke", "ainvoke", "stream", "astream"])
async def test_proxy_tools_always_stream_refresh_and_preserve_kimi_reasoning(wire, provider, model_name, endpoint, mode):
    cls = providers.GrokSubscriptionChatModel if provider == "grok" else providers.KimiSubscriptionChatModel
    model = cls(model=model_name, api_key="accidental-paid-key", base_url="https://wrong.invalid/v1")
    bound = model.bind_tools([TOOL])

    async def call(history):
        if mode == "invoke":
            return bound.invoke(history)
        if mode == "ainvoke":
            return await bound.ainvoke(history)
        chunks = [chunk async for chunk in bound.astream(history)] if mode == "astream" else list(bound.stream(history))
        result = chunks[0]
        for chunk in chunks[1:]:
            result += chunk
        return result

    history = [HumanMessage(content="Find the value")]
    first = await call(history)
    assert first.tool_calls[0]["name"] == "lookup"
    assert first.tool_calls[0]["args"] == {}
    wire.token = "subscription-secret-two"
    history.extend([first, ToolMessage(content="42", tool_call_id="call-one")])
    second = await call(history)
    assert second.content == "Done"
    assert second.response_metadata["model_name"].startswith(f"subscription-{provider}-")
    assert wire.tokens == [provider, provider]
    for index, (request, body) in enumerate(wire.requests):
        assert str(request.url) == endpoint
        assert request.headers["authorization"] == f"Bearer subscription-secret-{'one' if index == 0 else 'two'}"
        assert request.headers["user-agent"].startswith("DeerFlow/")
        assert "subscription_provider" not in body
        if provider == "grok":
            assert request.headers["x-xai-token-auth"] == "xai-grok-cli"
            assert request.headers["x-grok-model-override"] == model_name
    # Both show the thinking phase; without it a reasoning model looks idle
    # until its first answer token.
    assert first.additional_kwargs["reasoning_content"] == "Checking the value."
    assistant = next(message for message in wire.requests[1][1]["messages"] if message["role"] == "assistant")
    if provider == "kimi":
        assert assistant["reasoning_content"] == "Checking the value."
        assert assistant["content"] == ""
    else:
        # Display only: Grok's proxy is never sent its own thinking back.
        assert "reasoning_content" not in assistant
    serialized = json.dumps(model.to_json(), default=str)
    assert "subscription-secret" not in serialized
    assert "accidental-paid-key" not in serialized


@pytest.mark.parametrize("provider", ["grok", "kimi"])
def test_reasoning_replay_is_one_switch_on_the_shared_base(wire, monkeypatch, provider):
    """Grok's proxy stays display-only until a live check shows it takes the field back."""
    assert providers.GrokSubscriptionChatModel.replay_reasoning_content is False
    # The Responses route carries its reasoning as encrypted items instead.
    assert providers.GrokResponsesSubscriptionChatModel.replay_reasoning_content is False
    assert providers.KimiSubscriptionChatModel.replay_reasoning_content is True
    monkeypatch.setattr(providers.GrokSubscriptionChatModel, "replay_reasoning_content", True)
    cls = providers.GrokSubscriptionChatModel if provider == "grok" else providers.KimiSubscriptionChatModel
    bound = cls(model="test").bind_tools([TOOL])
    history = [HumanMessage(content="Find the value")]
    first = bound.invoke(history)
    history.extend([first, ToolMessage(content="42", tool_call_id="call-one")])
    assert bound.invoke(history).content == "Done"
    assistant = next(message for message in wire.requests[1][1]["messages"] if message["role"] == "assistant")
    tool_calls = [{"id": "call-one", "type": "function", "function": {"name": "lookup", "arguments": "{}"}}]
    # Kimi's empty-content fix stays Kimi's own; the switch moves only the field.
    assert assistant == {"role": "assistant", "content": "" if provider == "kimi" else None, "tool_calls": tool_calls, "reasoning_content": "Checking the value."}


@pytest.mark.parametrize("cls_name", ["GrokSubscriptionChatModel", "GrokResponsesSubscriptionChatModel", "KimiSubscriptionChatModel"])
def test_proxy_requests_are_bounded_unless_the_caller_set_a_timeout(cls_name):
    """A request that never got response headers used to wait forever.

    langchain passes ``timeout=None`` to the SDK, which switches off the SDK's
    own default, and the chunk timer only starts once the stream is open.
    """
    from deerflow.models.factory import _DEFAULT_STREAM_CHUNK_TIMEOUT_SECONDS

    cls = getattr(providers, cls_name)
    model = cls(model="test")
    for client in (model.root_client, model.root_async_client):
        assert client.timeout.connect == 10
        assert client.timeout.read == _DEFAULT_STREAM_CHUNK_TIMEOUT_SECONDS
    assert cls(model="test", timeout=httpx.Timeout(5.0)).root_async_client.timeout == httpx.Timeout(5.0)
    assert cls(model="test", request_timeout=7).root_client.timeout == 7


@pytest.mark.asyncio
@pytest.mark.parametrize("provider", ["grok", "kimi"])
async def test_proxy_subscription_limit_is_reported_without_paid_fallback(wire, provider):
    wire.failure = True
    cls = providers.GrokSubscriptionChatModel if provider == "grok" else providers.KimiSubscriptionChatModel
    with pytest.raises(Exception, match="Subscription usage exhausted"):
        await cls(model="test", max_retries=9).ainvoke("Hello")
    assert len(wire.requests) == 1


@pytest.mark.asyncio
@pytest.mark.parametrize("mode", ["invoke", "ainvoke", "stream", "astream"])
@pytest.mark.parametrize("config_source", ["inherited", "explicit", "explicit_context"])
async def test_kimi_blocks_unattended_context_before_auth(wire, mode, config_source):
    model = providers.KimiSubscriptionChatModel(model="kimi-for-coding")
    config = {"context" if config_source == "explicit_context" else "configurable": {"non_interactive": True}}
    marker = var_child_runnable_config.set(config if config_source == "inherited" else None)
    call_options = {} if config_source == "inherited" else {"config": config}
    try:
        with pytest.raises(ValueError, match="interactive"):
            if mode == "invoke":
                model.invoke("Hello", **call_options)
            elif mode == "ainvoke":
                await model.ainvoke("Hello", **call_options)
            elif mode == "stream":
                list(model.stream("Hello", **call_options))
            else:
                [chunk async for chunk in model.astream("Hello", **call_options)]
    finally:
        var_child_runnable_config.reset(marker)
    assert wire.tokens == []
    assert wire.requests == []


@pytest.mark.asyncio
@pytest.mark.parametrize(("cls_name", "model_name"), [("GrokSubscriptionChatModel", "grok-code"), ("ChatGPTSubscriptionChatModel", "account-model")])
async def test_async_token_refresh_runs_off_the_event_loop(wire, monkeypatch, cls_name, model_name):
    # ChatGPT: upstream #8053 gave CodexChatModel its own async request path, so
    # the subscription subclass must build that request off the event loop too.
    event_loop_thread = __import__("threading").get_ident()
    refresh_threads = []

    def token(provider):
        refresh_threads.append(__import__("threading").get_ident())
        return "refresh-secret"

    monkeypatch.setattr(providers, "get_access_token", token)
    await getattr(providers, cls_name)(model=model_name).ainvoke("Hello")
    assert refresh_threads and all(thread != event_loop_thread for thread in refresh_threads)


def _chat_events_cut_in_a_tool_call(body: dict) -> list[dict]:
    chunk = {"id": "chat-one", "object": "chat.completion.chunk", "created": 1, "model": body["model"]}
    call = {"index": 0, "type": "function", "id": "call-one", "function": {"name": "lookup", "arguments": '{"key": "pri'}}
    return [{**chunk, "choices": [{"index": 0, "delta": {"role": "assistant", "tool_calls": [call]}, "finish_reason": None}]}]


@pytest.mark.asyncio
@pytest.mark.parametrize("cls_name", ["GrokSubscriptionChatModel", "GrokResponsesSubscriptionChatModel", "KimiSubscriptionChatModel"])
@pytest.mark.parametrize("asynchronous", [False, True])
async def test_a_tool_call_cut_off_mid_stream_is_not_run(monkeypatch, cls_name, asynchronous):
    """These classes stream on the wire even for ``invoke``, so a dropped connection
    can leave half a tool call that LangChain completes into a whole-looking one."""
    from deerflow.agents.middlewares.model_length_finish_reason_middleware import ModelLengthFinishReasonMiddleware
    from deerflow.models.response_errors import STREAM_TRUNCATED_METADATA_KEY

    monkeypatch.setattr(providers, "get_access_token", lambda provider: "subscription-secret")

    def respond(request):
        body = json.loads(request.content)
        # The Responses stream stops before ``output_item.done`` and ``response.completed``.
        events = xai_responses.stream_events(body["model"], xai_responses.REASONING, xai_responses.CALL)[:-2] if "input" in body else _chat_events_cut_in_a_tool_call(body)
        data = "".join(f"data: {json.dumps(event)}\n\n" for event in events)
        return httpx.Response(200, request=request, headers={"content-type": "text/event-stream"}, content=data.encode())

    async def asend(client, request, **kwargs):
        return respond(request)

    monkeypatch.setattr(httpx.Client, "send", lambda client, request, **kwargs: respond(request))
    monkeypatch.setattr(httpx.AsyncClient, "send", asend)
    bound = getattr(providers, cls_name)(model="plan-model").bind_tools([TOOL])

    message = await bound.ainvoke("Find the value") if asynchronous else bound.invoke("Find the value")

    assert [call["name"] for call in message.tool_calls] == ["lookup"]
    assert message.response_metadata[STREAM_TRUNCATED_METADATA_KEY] is True
    result = ModelLengthFinishReasonMiddleware()._apply({"messages": [message]}, SimpleNamespace(context={"thread_id": "thread-1", "run_id": "run-1"}))
    assert result["messages"][0].tool_calls == []


def test_subscription_factory_never_uses_paid_fallbacks_or_api_prices(wire):
    from app.gateway.routers.models import _price_response
    from deerflow.config.app_config import AppConfig
    from deerflow.models.factory import create_chat_model
    from deerflow.pricing import build_pricing_map

    config = AppConfig.model_validate(
        {
            "sandbox": {"use": "test"},
            "models": [
                {"name": "subscription-chatgpt-account-model", "model": "account-model", "use": "deerflow.models.subscription_providers:ChatGPTSubscriptionChatModel", "subscription_provider": "chatgpt"},
                {"name": "paid", "model": "account-model", "use": "langchain_openai:ChatOpenAI", "api_key": "paid-key", "price": {"input": 1, "output": 2}},
            ],
            "model_fallback": {"enabled": True, "chain": ["paid"]},
        }
    )
    model = create_chat_model("subscription-chatgpt-account-model", app_config=config, attach_tracing=False)
    assert isinstance(model, providers.ChatGPTSubscriptionChatModel)
    assert _price_response(build_pricing_map(config.models), config.models[0]) is None


_PLAN_WINDOW = 272_000


@pytest.mark.parametrize("window", [_PLAN_WINDOW, None], ids=["window", "record-without-window"])
def test_a_reported_total_counts_for_compaction_only_with_the_plans_window(wire, monkeypatch, window):
    """A2 (docs/cad-parity-fixes.md): without a window the trigger is 32,000 tokens, which a whole request
    passes long before its messages do, so a record from before the window was read stays as it was."""
    from deerflow.agents.middlewares.summarization_middleware import create_summarization_middleware
    from deerflow.config.app_config import AppConfig
    from deerflow.models.factory import create_chat_model
    from deerflow.utils.context_budget import resolve_context_budget

    usage = {"input_tokens": 139_000, "output_tokens": 1_000, "total_tokens": 140_000}
    plan = {
        "name": "subscription-chatgpt-account-model",
        "model": "account-model",
        "use": "deerflow.models.subscription_providers:ChatGPTSubscriptionChatModel",
        "subscription_provider": "chatgpt",
        **({"context_window": window} if window else {}),
    }
    config = AppConfig.model_validate({"sandbox": {"use": "test"}, "models": [plan], "summarization": {"enabled": True, "trigger": {"type": "tokens", "value": 150_000}}})
    model = create_chat_model(plan["name"], app_config=config, attach_tracing=False)
    reply = model._parse_response({"model": "account-model", "output": [{"type": "message", "content": [{"type": "output_text", "text": "Hi"}]}], "usage": usage}).generations[0].message
    middleware = create_summarization_middleware(app_config=config, run_model_name=plan["name"])
    messages = [HumanMessage(content="Hello"), reply, HumanMessage(content="Go on")]

    assert middleware.token_trigger == (_PLAN_WINDOW // 2 if window else 32_000)
    assert middleware._should_summarize(messages, middleware.token_counter(messages)) is bool(window)
    params = model._get_ls_params()
    if window:
        assert reply.response_metadata["model_provider"] == params["ls_provider"] == "openai"
        # LangSmith prices a trace by provider and model id, and this one is paid for by the plan.
        assert params["ls_model_name"] == reply.response_metadata["model"] == "subscription-chatgpt-account-model"
    else:
        assert "model_provider" not in reply.response_metadata
        assert params["ls_provider"] != "openai" and params["ls_model_name"] == "account-model"

    # An API entry for the same model id has a window of its own, and comes first in the config.
    paid = {"name": "paid", "model": "account-model", "use": "langchain_openai:ChatOpenAI", "api_key": "paid-key", "context_window": 1_050_000}
    both = AppConfig.model_validate({"sandbox": {"use": "test"}, "models": [paid, plan]})
    assert resolve_context_budget(model, both).context_window == (window or 1_050_000)


@pytest.mark.parametrize("effort", ["none", "xhigh"])
def test_chatgpt_sends_the_catalog_effort_chosen_in_a_thinking_mode(wire, effort):
    """A catalog that lists ``none`` and ``xhigh``: either one, picked in a thinking mode, is the effort on the wire."""
    from deerflow.config.app_config import AppConfig
    from deerflow.models.factory import create_chat_model

    profile = {
        "name": "subscription-chatgpt-account-model",
        "model": "account-model",
        "use": "deerflow.models.subscription_providers:ChatGPTSubscriptionChatModel",
        "subscription_provider": "chatgpt",
        "allow_reasoning_none": True,
        "reasoning": {"thinking": "optional", "effort": {"path": "reasoning_effort", "values": ["none", "low", "medium", "high", "xhigh"], "default": "medium"}},
    }
    config = AppConfig.model_validate({"sandbox": {"use": "test"}, "models": [profile]})
    create_chat_model(profile["name"], thinking_enabled=True, reasoning_effort=effort, app_config=config, attach_tracing=False).invoke("Hello")

    assert wire.requests[0][1]["reasoning"] == {"effort": effort}


@pytest.mark.asyncio
@pytest.mark.parametrize("mode", ["invoke", "astream"])
async def test_grok_responses_models_replay_reasoning_on_xais_public_api(monkeypatch, mode):
    requests, tokens = [], iter(["grok-secret-one", "grok-secret-two"])
    monkeypatch.setattr(providers, "get_access_token", lambda provider: next(tokens))

    def respond(request):
        body = json.loads(request.content)
        requests.append((request, body))
        answered = any(item.get("type") == "function_call_output" for item in body["input"])
        response = xai_responses.reply(body, *([xai_responses.message("Done")] if answered else [xai_responses.REASONING, xai_responses.CALL]))
        response.request = request
        return response

    async def asend(client, request, **kwargs):
        return respond(request)

    monkeypatch.setattr(httpx.Client, "send", lambda client, request, **kwargs: respond(request))
    monkeypatch.setattr(httpx.AsyncClient, "send", asend)
    model = providers.GrokResponsesSubscriptionChatModel(model="grok-agentic", api_key="accidental-paid-key")
    bound = model.bind_tools([TOOL])

    async def call(history):
        if mode == "invoke":
            return bound.invoke(history)
        chunks = [chunk async for chunk in bound.astream(history)]
        result = chunks[0]
        for chunk in chunks[1:]:
            result += chunk
        return result

    history = [HumanMessage(content="Find the value")]
    first = await call(history)
    assert first.tool_calls[0]["name"] == "lookup"
    history.extend([first, ToolMessage(content="42", tool_call_id="call-one")])
    second = await call(history)
    # Plan usage keeps a subscription identity, never the paid API alias.
    assert second.response_metadata["model_name"] == "subscription-grok-grok-agentic"
    assert second.content == "Done"
    assert xai_responses.REASONING in requests[1][1]["input"]
    for index, (request, body) in enumerate(requests):
        assert str(request.url) == "https://api.x.ai/v1/responses"
        assert request.headers["authorization"] == f"Bearer grok-secret-{'one' if index == 0 else 'two'}"
        assert "x-grok-model-override" not in request.headers
        assert body["store"] is False and body["include"] == ["reasoning.encrypted_content"]
    serialized = json.dumps(model.to_json(), default=str)
    assert "grok-secret" not in serialized and "accidental-paid-key" not in serialized


@pytest.fixture
def xai_wire(monkeypatch):
    """What reaches api.x.ai on the plan's grant; each request is answered with a short text."""
    bodies = []
    monkeypatch.setattr(providers, "get_access_token", lambda provider: "grok-secret")

    def send(client, request, **kwargs):
        bodies.append(json.loads(request.content))
        response = xai_responses.reply(bodies[-1], xai_responses.message("Done"))
        response.request = request
        return response

    monkeypatch.setattr(httpx.Client, "send", send)
    return bodies


@pytest.mark.parametrize("kind", ["standard", "chat-completions", "responses", "anthropic", "older-langchain"])
def test_grok_gets_an_image_in_the_form_xai_documents(xai_wire, kind):
    """``input_image`` with a data URL, in a user message (Image understanding) and in a tool result (Responses reference)."""
    model = providers.GrokResponsesSubscriptionChatModel(model="grok-4.7")
    look = HumanMessage(content=[{"type": "text", "text": "Here are the images you've viewed:"}, _shown_image(kind), _shown_image("chat-completions")])
    result = ToolMessage(content=[{"type": "text", "text": "A view"}, _shown_image(kind)], tool_call_id="call-one")
    model.invoke(_through_the_compatibility_middleware(model, [HumanMessage(content="Look"), _CALL_MESSAGE, result, look]))
    image = {"type": "input_image", "image_url": _IMAGE_DATA_URL}
    sent = xai_wire[0]["input"]
    assert sent[-1] == {"type": "message", "role": "user", "content": [{"type": "input_text", "text": "Here are the images you've viewed:"}, image, image]}
    assert sent[-2] == {"type": "function_call_output", "call_id": "call-one", "output": [{"type": "input_text", "text": "A view"}, image]}


def test_grok_gets_a_note_in_place_of_an_image_type_it_refuses(xai_wire):
    """The picture stays in the thread, so a refused one would fail every later turn."""
    model = providers.GrokResponsesSubscriptionChatModel(model="grok-4.7")
    gif = {"type": "image_url", "image_url": {"url": "data:image/gif;base64,R0lGODlhAQABAAAAACw="}}
    result = ToolMessage(content=[{"type": "text", "text": "A view"}, gif], tool_call_id="call-one")
    model.invoke([HumanMessage(content="Look"), _CALL_MESSAGE, result, HumanMessage(content=[gif, _shown_image("chat-completions")])])
    sent = xai_wire[0]["input"]
    note = {"type": "input_text", "text": "[Image omitted: xAI reads JPEG, PNG, WebP and ICO. Convert it to PNG to look at it.]"}
    assert sent[-1]["content"] == [note, {"type": "input_image", "image_url": _IMAGE_DATA_URL}]
    assert sent[-2]["output"] == [{"type": "input_text", "text": "A view"}, note]


# The effort each mode sends, and the one where a contract lists ``xhigh`` (both tables are in
# frontend/src/core/models/reasoning.ts). Flash is the one mode with thinking off.
_MODES = {"flash": (False, "minimal"), "thinking": (True, "low"), "pro": (True, "medium"), "ultra": (True, "high")}
_XHIGH_MODES = {"flash": (False, "minimal"), "thinking": (True, "medium"), "pro": (True, "high"), "ultra": (True, "xhigh")}


@pytest.mark.parametrize(
    ("model_name", "efforts", "default", "sent"),
    [
        # Flash asks for no thinking, which grok-4.7 refuses, so it gets the least there is.
        ("grok-4.7", ["low", "medium", "high", "xhigh"], "high", {"flash": "low", "thinking": "medium", "pro": "high", "ultra": "xhigh"}),
        ("grok-4.3", ["none", "low", "medium", "high", "xhigh"], "low", {"flash": "none", "thinking": "medium", "pro": "high", "ultra": "xhigh"}),
        # The list decides, not what the endpoint would take: xAI's page names only these for the two.
        ("grok-4.3", ["none", "low", "medium"], "low", {"flash": "none", "thinking": "low", "pro": "medium", "ultra": "medium"}),
        ("grok-4.5", ["low", "medium", "high"], "high", {"flash": "low", "thinking": "low", "pro": "medium", "ultra": "high"}),
    ],
)
def test_each_mode_sends_its_effort_to_a_grok_plan_model(xai_wire, monkeypatch, model_name, efforts, default, sent):
    """From xAI's list to the request. The first two rows are what the grant took on 2027-01-01 (docs/cad-parity-fixes.md, F2)."""
    from deerflow.config.app_config import AppConfig
    from deerflow.models import subscriptions
    from deerflow.models.factory import create_chat_model

    listed = {model_name: {"image": True, "efforts": efforts, "default_effort": default}}
    monkeypatch.setattr(subscriptions, "_request_json", lambda *args, **kwargs: {"data": [{"id": model_name, "api_backend": "responses", "context_window": 500000}]})
    (profile,) = subscriptions._catalog("grok", "token", {"api": "available", "language_models": listed})
    config = AppConfig.model_validate({"sandbox": {"use": "test"}, "models": [profile]})

    def effort(thinking_enabled, reasoning_effort):
        create_chat_model(profile["name"], thinking_enabled=thinking_enabled, reasoning_effort=reasoning_effort, app_config=config, attach_tracing=False).invoke("Hello")
        assert "reasoning_effort" not in xai_wire[-1]
        return xai_wire[-1]["reasoning"]["effort"]

    assert {mode: effort(*asked) for mode, asked in (_XHIGH_MODES if "xhigh" in efforts else _MODES).items()} == sent
    # A caller that asks for nothing gets what xAI ran before. ``none`` and ``max``, picked on another model,
    # get the least and the most there is.
    assert effort(True, None) == default
    assert effort(True, "none") == efforts[0]
    assert effort(True, "max") == efforts[-1]


@pytest.mark.live
@pytest.mark.skipif(
    os.getenv("DEER_FLOW_RUN_LIVE_TESTS") != "1" or not os.getenv("GROK_SUBSCRIPTION_TEST_MODEL") or bool(os.getenv("CI")),
    reason="Needs the live opt-in, a connected Grok subscription and GROK_SUBSCRIPTION_TEST_MODEL; never runs in CI",
)
def test_grok_proxy_takes_its_reasoning_back_live(monkeypatch):
    """B3's live check (docs/cad-parity-fixes.md): uses plan usage, prints no token.

    Run on the host that holds the grant, with DEER_FLOW_HOME pointing at its
    runtime home. A proxy that rejects the field fails the follow-up with a 400.
    """
    bound = providers.GrokSubscriptionChatModel(model=os.environ["GROK_SUBSCRIPTION_TEST_MODEL"]).bind_tools([TOOL])
    history = [HumanMessage(content="Call the lookup tool once, then tell me the value it returned.")]
    first = bound.invoke(history)
    streamed = bool(first.additional_kwargs.get("reasoning_content"))
    print(f"\nGrok proxy streamed reasoning_content: {streamed}")
    assert first.tool_calls, "The model answered without calling the tool; run again or choose a model that calls tools"
    if not streamed:
        pytest.skip("The proxy streamed no reasoning_content for this model, so there is nothing to send back")
    monkeypatch.setattr(providers.GrokSubscriptionChatModel, "replay_reasoning_content", True)
    history.extend([first, ToolMessage(content="42", tool_call_id=first.tool_calls[0]["id"])])
    second = bound.invoke(history)
    print("Grok proxy accepted its reasoning_content back: True")
    assert second.content or second.tool_calls
