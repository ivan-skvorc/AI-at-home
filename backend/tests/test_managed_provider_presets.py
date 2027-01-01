"""Provider registration tests use real configuration and encrypted persistence."""

import asyncio
import json
from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace

import httpx
import pytest
from fastapi import FastAPI, HTTPException
from langchain_core.messages import HumanMessage, ToolMessage
from pydantic import SecretStr, ValidationError
from support import xai_responses

from app.gateway.routers import managed_models as router
from deerflow.config.app_config import AppConfig, get_app_config, reset_app_config, set_app_config
from deerflow.config.managed_model_providers import PROVIDERS
from deerflow.config.managed_models import ManagedModel, ManagedModelInputError, ManagedModelStore, merge_managed_models
from deerflow.models.claude_provider import ClaudeChatModel
from deerflow.models.factory import create_chat_model

_CLAUDE_CHAT_MODEL = "deerflow.models.claude_provider:ClaudeChatModel"


@pytest.fixture
def store(tmp_path, monkeypatch):
    monkeypatch.setenv("DEER_FLOW_HOME", str(tmp_path))
    return ManagedModelStore()


@pytest.mark.parametrize(
    "provider,endpoint,adapter",
    [
        ("openai", "https://api.openai.com/v1", "langchain_openai:ChatOpenAI"),
        ("anthropic", "https://api.anthropic.com", _CLAUDE_CHAT_MODEL),
        ("deepseek", "https://api.deepseek.com", "deerflow.models.patched_deepseek:PatchedChatDeepSeek"),
        ("qwen-cn", "https://dashscope.aliyuncs.com/compatible-mode/v1", "deerflow.models.patched_deepseek:PatchedChatDeepSeek"),
        ("doubao", "https://ark.cn-beijing.volces.com/api/v3", "deerflow.models.patched_deepseek:PatchedChatDeepSeek"),
        ("byteplus-agent-plan", "https://ark.ap-southeast.bytepluses.com/api/plan/v3", "deerflow.models.patched_deepseek:PatchedChatDeepSeek"),
        ("moonshot-cn", "https://api.moonshot.cn/v1", "deerflow.models.patched_deepseek:PatchedChatDeepSeek"),
        ("zai", "https://api.z.ai/api/paas/v4", "deerflow.models.patched_deepseek:PatchedChatDeepSeek"),
        ("minimax", "https://api.minimax.io/v1", "deerflow.models.patched_minimax:PatchedChatMiniMax"),
        ("minimax-token-plan", "https://api.minimax.io/v1", "deerflow.models.patched_minimax:PatchedChatMiniMax"),
        ("minimax-cn-token-plan", "https://api.minimax.cn/v1", "deerflow.models.patched_minimax:PatchedChatMiniMax"),
        ("stepfun", "https://api.stepfun.com/v1", "deerflow.models.patched_stepfun:PatchedChatStepFun"),
    ],
)
def test_preset_routing_and_conservative_unknown_capabilities(provider, endpoint, adapter):
    profile = ManagedModel(provider=provider, model="unknown/model 名称", api_key="test-key")
    config = profile.runtime_config()
    assert config.use == adapter
    assert (config.model_extra.get("base_url") or config.model_extra.get("api_base")) == endpoint
    assert not config.supports_thinking
    assert not config.supports_reasoning_effort
    assert not config.supports_vision
    assert config.context_window is None


def test_automatic_names_are_valid_unique_and_stable(store):
    for model in ["a/b c 中文", "中" * 200, "same", "same"]:
        saved = store.save(ManagedModel(provider="openai", model=model, api_key="test"), expected_revision=None)
        assert 0 < len(saved.name) <= 100
        assert saved.name.isascii()
        updated = store.save(saved.model_copy(update={"model": "changed", "api_key": None}), expected_revision=saved.revision)
        assert updated.name == saved.name
    assert len({m.name for m in store.list()}) == 4


_ADMIN = SimpleNamespace(state=SimpleNamespace(user=SimpleNamespace(system_role="admin")))
_TOOL = {"type": "function", "function": {"name": "connection_check", "description": "Check the connection", "parameters": {"type": "object", "properties": {}}}}


def _ephemeral_cache_marks(body: dict) -> list[str]:
    """Locations of Anthropic ephemeral cache breakpoints in one request body."""
    marks: list[str] = []
    system = body.get("system")
    if isinstance(system, list):
        marks.extend(f"system:{index}" for index, block in enumerate(system) if isinstance(block, dict) and block.get("cache_control") == {"type": "ephemeral"})
    for index, message in enumerate(body.get("messages") or []):
        if not isinstance(message, dict):
            continue
        content = message.get("content")
        if isinstance(content, list) and any(isinstance(block, dict) and block.get("cache_control") == {"type": "ephemeral"} for block in content):
            marks.append(f"message:{index}")
    tools = body.get("tools") or []
    if tools and isinstance(tools[-1], dict) and tools[-1].get("cache_control") == {"type": "ephemeral"}:
        marks.append("tool")
    return marks


@pytest.mark.parametrize("field,value", [("base_url", "https://evil.invalid/v1"), ("base_url", None), ("use", "evil:Code"), ("protocol", "other"), ("api_base", "https://evil.invalid")])
def test_preset_drafts_reject_route_overrides(field, value):
    with pytest.raises(ValidationError):
        router.SaveModelRequest.model_validate({"config": {"provider": "openai", "model": "any", "api_key": "private-test-key", field: value}})


@pytest.mark.parametrize("provider", ["unknown", "OPENAI", "", "openai/../../"])
def test_unknown_provider_rejected(provider):
    with pytest.raises(ValidationError):
        ManagedModel(provider=provider, model="any", api_key="test")


def test_key_requirements_and_switching_do_not_reuse_credentials(store):
    original = store.save(ManagedModel(provider="openai", model="any", api_key="old"), expected_revision=None)
    before = store.path.read_bytes()
    with pytest.raises(ManagedModelInputError, match="API key"):
        store.save(original.model_copy(update={"provider": "anthropic", "api_key": None}), expected_revision=original.revision)
    assert store.path.read_bytes() == before
    updated = store.save(original.model_copy(update={"provider": "anthropic", "api_key": SecretStr("new")}), expected_revision=original.revision)
    assert updated.name == original.name
    assert updated.api_key.get_secret_value() == "new"
    with pytest.raises(ManagedModelInputError):
        store.save(updated.model_copy(update={"api_key": SecretStr("")}), expected_revision=updated.revision)
    cleared = store.save(updated.model_copy(update={"api_key": SecretStr(""), "enabled": False}), expected_revision=updated.revision)
    assert not cleared.public()["has_api_key"]
    assert merge_managed_models(AppConfig.model_validate({"sandbox": {"use": "test"}})).models == []


def test_old_catalog_is_compatible_without_rewriting_and_preserves_snapshot(store):
    from cryptography.fernet import Fernet

    store.path.parent.mkdir(parents=True)
    key = Fernet.generate_key()
    store.key_path.write_bytes(key)
    old = {
        "name": "old-proxy",
        "provider": "openai-compatible",
        "model": "deepseek-v4-pro",
        "display_name": "Old",
        "base_url": "https://proxy.example.com/v1",
        "api_key": "secret-old",
        "enabled": True,
        "supports_vision": False,
        "context_window": 32768,
        "max_tokens": 100,
        "revision": "legacy",
    }
    encrypted = Fernet(key).encrypt(json.dumps([old]).encode())
    store.path.write_bytes(encrypted)
    base = AppConfig.model_validate({"sandbox": {"use": "test"}})
    snapshot = merge_managed_models(base)
    assert snapshot.models[0].use == "langchain_openai:ChatOpenAI"
    assert snapshot.models[0].api_key == "secret-old"
    assert store.path.read_bytes() == encrypted
    saved = store.save(store.list()[0].model_copy(update={"model": "new", "api_key": None}), expected_revision="legacy")
    assert saved.name == "old-proxy"
    assert saved.api_key.get_secret_value() == "secret-old"
    assert snapshot.models[0].model == "deepseek-v4-pro"
    assert merge_managed_models(base).models[0].model == "new"


def test_auto_names_are_allocated_inside_cross_writer_lock(store):
    def save(_):
        return store.save(ManagedModel(provider="openai", model="重复/name", api_key="test"), expected_revision=None).name

    with ThreadPoolExecutor(max_workers=4) as workers:
        names = list(workers.map(save, range(12)))
    assert len(set(names)) == len(store.list()) == 12


def test_preset_overrides_and_injected_config_remain_authoritative(store):
    saved = store.save(ManagedModel(provider="openai", model="unknown", api_key="test", supports_vision=True, context_window=12345, max_tokens=123), expected_revision=None)
    base = AppConfig.model_validate({"sandbox": {"use": "test"}})
    merged = merge_managed_models(base)
    assert merged.models[0].context_window == 12345
    assert merged.models[0].supports_vision is True
    set_app_config(base)
    try:
        assert get_app_config() is base
        assert get_app_config().models == []
    finally:
        reset_app_config()
    assert store.list()[0].name == saved.name


@pytest.mark.asyncio
async def test_provider_metadata_requires_admin():
    catalog = await router.list_model_providers(_ADMIN)
    assert {"id": "stepfun", "display_name": "StepFun", "requires_api_key": True, "custom_endpoint": False} in catalog["providers"]
    assert {p["id"] for p in catalog["providers"]} == {p.id for p in PROVIDERS}
    assert all(set(p) == {"id", "display_name", "requires_api_key", "custom_endpoint"} for p in catalog["providers"])
    with pytest.raises(HTTPException) as exc:
        await router.list_model_providers(SimpleNamespace(state=SimpleNamespace(user=SimpleNamespace(system_role="user"))))
    assert exc.value.status_code == 403


@pytest.mark.asyncio
async def test_http_validation_never_echoes_draft_keys():
    app = FastAPI()
    app.include_router(router.router)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        for config in [
            {"provider": "openai", "model": "x", "base_url": "https://evil.invalid"},
            {"provider": "unknown", "model": "x"},
            {"provider": "openai", "model": "x", "api_key": "**********"},
            {"provider": "openai", "model": "x", "use": "evil"},
        ]:
            config.setdefault("api_key", "private-test-key")
            response = await client.put("/api/managed-models", json={"config": config})
            assert response.status_code == 422
            assert "private-test-key" not in response.text
            assert "**********" not in response.text
            assert "evil" not in response.text


@pytest.fixture
def wire(monkeypatch):
    """Only replace HTTP transport; run the real adapters and vendor SDKs."""
    state = SimpleNamespace(requests=[], status=200, mode="tool")

    async def send(client, request, **kwargs):
        body = json.loads(request.content)
        state.requests.append((request, body))
        if state.status != 200:
            return httpx.Response(state.status, request=request, json={"error": {"type": "authentication_error", "message": "secret-test-key private provider body"}})
        if request.url.host == "api.anthropic.com":
            events = [
                (
                    "message_start",
                    {
                        "type": "message_start",
                        "message": {"id": "msg-test", "type": "message", "role": "assistant", "content": [], "model": body["model"], "stop_reason": None, "stop_sequence": None, "usage": {"input_tokens": 1, "output_tokens": 0}},
                    },
                ),
                ("content_block_start", {"type": "content_block_start", "index": 0, "content_block": {"type": "tool_use", "id": "call-test", "name": "connection_check", "input": {}}}),
                ("content_block_delta", {"type": "content_block_delta", "index": 0, "delta": {"type": "input_json_delta", "partial_json": "{}"}}),
                ("content_block_stop", {"type": "content_block_stop", "index": 0}),
                ("message_delta", {"type": "message_delta", "delta": {"stop_reason": "tool_use", "stop_sequence": None}, "usage": {"output_tokens": 1}}),
                ("message_stop", {"type": "message_stop"}),
            ]
            content = "".join(f"event: {event}\ndata: {json.dumps(data)}\n\n" for event, data in events)
        else:
            delta = {"role": "assistant", "content": ""}
            if state.mode == "tool":
                delta["tool_calls"] = [{"index": 0, "id": "call-test", "type": "function", "function": {"name": "connection_check", "arguments": "{}"}}]
            else:
                delta["content"] = "x" * (20000 if state.mode == "huge" else 2)
            chunk = {"id": "chat-test", "object": "chat.completion.chunk", "created": 1, "model": body["model"], "choices": [{"index": 0, "delta": delta, "finish_reason": "tool_calls" if state.mode == "tool" else "stop"}]}
            content = f"data: {json.dumps(chunk)}\n\ndata: [DONE]\n\n"
        return httpx.Response(200, request=request, headers={"content-type": "text/event-stream"}, content=content.encode())

    monkeypatch.setattr(httpx.AsyncClient, "send", send)
    return state


@pytest.mark.asyncio
@pytest.mark.parametrize("provider", [p.id for p in PROVIDERS if p.endpoint])
async def test_probe_and_chat_share_real_sdk_protocol_and_auth(store, wire, provider):
    profile = ManagedModel(provider=provider, model="unlisted-model", api_key="secret-test-key")
    result = await router.test_model(_ADMIN, router.SaveModelRequest(config=profile))
    assert result == {"ok": True, "message": "success"}
    assert not store.path.exists()
    saved = store.save(profile, expected_revision=None)
    app_config = merge_managed_models(AppConfig.model_validate({"sandbox": {"use": "test"}}))
    model = create_chat_model(saved.name, app_config=app_config, attach_tracing=False, model_overrides={"max_tokens": 64})
    response = None
    async for chunk in model.bind_tools([_TOOL], tool_choice="connection_check").astream([HumanMessage(content="Call connection_check.")]):
        response = chunk if response is None else response + chunk
    assert response.tool_calls[0]["name"] == "connection_check"
    assert len(wire.requests) == 2
    probe_request, probe_body = wire.requests[0]
    chat_request, chat_body = wire.requests[1]
    assert probe_request.url == chat_request.url
    assert probe_request.extensions["timeout"]["read"] == 15
    assert "thinking" not in probe_body
    assert "reasoning_effort" not in probe_body
    if provider == "anthropic":
        assert str(probe_request.url) == "https://api.anthropic.com/v1/messages"
        assert probe_request.headers["x-api-key"] == "secret-test-key"
        assert "authorization" not in probe_request.headers
        assert probe_body["tools"][0]["input_schema"] == {"type": "object", "properties": {}}
        assert probe_body["tool_choice"] == {"type": "tool", "name": "connection_check"}
        assert probe_body["max_tokens"] == 32
        assert chat_body["max_tokens"] == 64
        assert "stream_options" not in probe_body
        assert isinstance(model, ClaudeChatModel)
        assert model._is_oauth is False
        assert _ephemeral_cache_marks(probe_body)
        assert _ephemeral_cache_marks(chat_body)
    else:
        assert str(probe_request.url).endswith("/chat/completions")
        assert probe_request.headers["authorization"] == "Bearer secret-test-key"
        if provider == "openai":
            assert probe_body["tool_choice"]["function"]["name"] == "connection_check"
        else:
            assert probe_body["tool_choice"] == "auto"
        token_field = "max_completion_tokens" if provider == "openai" else "max_tokens"
        assert probe_body[token_field] == 32
        assert chat_body[token_field] == 64


@pytest.fixture
def xai_wire(monkeypatch):
    """A fake api.x.ai: Chat Completions is not there, and the first answer calls the tool."""
    requests = []

    async def send(client, request, **kwargs):
        body = json.loads(request.content)
        requests.append((request, body))
        if request.url.path != "/v1/responses":
            return httpx.Response(404, request=request)
        answered = any(item.get("type") == "function_call_output" for item in body["input"])
        output = [xai_responses.message("Connected.")] if answered else [xai_responses.REASONING, {**xai_responses.CALL, "name": "connection_check"}]
        response = xai_responses.reply(body, *output)
        response.request = request
        return response

    monkeypatch.setattr(httpx.AsyncClient, "send", send)
    return requests


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("model_id", "effort", "forced"),
    [("grok-4.7", {"reasoning": {"effort": "high"}}, False), ("grok-4.3", {"reasoning": {"effort": "none"}}, True), ("grok-4.5", {}, True)],
)
async def test_a_custom_profile_at_xai_keeps_groks_reasoning(store, xai_wire, model_id, effort, forced):
    """There is no xAI preset, so an xAI key is added as a custom endpoint, and it got Chat Completions.

    There Grok answers and loses its thinking at every tool call (roadmap item 79, B4). A saved
    profile needs no edit: the client follows from its endpoint at each start. A Grok id whose
    efforts were not measured gets the client and no contract.
    """
    profile = ManagedModel(model=model_id, base_url="https://api.x.ai/v1/", api_key="secret-test-key")
    assert await router.test_model(_ADMIN, router.SaveModelRequest(config=profile)) == {"ok": True, "message": "success"}
    saved = store.save(profile, expected_revision=None)
    model = create_chat_model(saved.name, app_config=merge_managed_models(AppConfig.model_validate({"sandbox": {"use": "test"}})), attach_tracing=False)

    history = [HumanMessage(content="Call connection_check.")]
    for answer in ("", "Connected."):
        reply = None
        async for chunk in model.bind_tools([_TOOL]).astream(history):
            reply = chunk if reply is None else reply + chunk
        assert reply.text == answer
        history += [reply, *(ToolMessage("ok", tool_call_id=call["id"]) for call in reply.tool_calls)]

    probe, first, followup = (body for _, body in xai_wire)
    assert {str(request.url) for request, _ in xai_wire} == {"https://api.x.ai/v1/responses"}
    assert probe["tool_choice"] == ({"type": "function", "name": "connection_check"} if forced else "auto")
    for body in (probe, first, followup):
        assert {key: body[key] for key in ("reasoning",) if key in body} == effort
        assert body["store"] is False
    assert followup["input"][1] == xai_responses.REASONING


@pytest.mark.asyncio
@pytest.mark.parametrize(("word", "count", "message"), [(" word", 200, "success"), ("x" * 20_000, 1, "response_limit")])
async def test_the_connection_test_counts_the_text_of_groks_thinking(store, monkeypatch, word, count, message):
    """Grok's thinking comes a word at a time, each word in a block of its own. An import needs this test to pass.

    With the blocks' own keys counted, about a hundred words already read as too large an answer.
    """
    events = xai_responses.stream_events("grok-4.7", xai_responses.REASONING, {**xai_responses.CALL, "name": "connection_check"})
    thought = next(event for event in events if event["type"] == "response.reasoning_summary_text.delta")
    at = events.index(thought)
    events = [event for event in events if event["type"] != thought["type"]]
    events[at:at] = [{**thought, "delta": word}] * count

    async def send(client, request, **kwargs):
        response = xai_responses.event_stream(events)
        response.request = request
        return response

    monkeypatch.setattr(httpx.AsyncClient, "send", send)
    profile = ManagedModel(model="grok-4.7", base_url="https://api.x.ai/v1", api_key="secret-test-key")
    assert (await router.test_model(_ADMIN, router.SaveModelRequest(config=profile)))["message"] == message


@pytest.mark.parametrize("base_url", ["https://api.x.ai/v1", "https://API.X.AI:443/v1/", "https://api.grok.com/v1"])
def test_both_of_xais_own_hosts_get_the_grok_client(base_url):
    config = ManagedModel(model="grok-4.7", base_url=base_url, api_key="test").runtime_config()
    assert config.use == "deerflow.models.patched_grok:PatchedChatGrok"
    assert config.base_url == base_url.rstrip("/")
    assert config.supports_vision and config.supports_reasoning_effort


@pytest.mark.parametrize("base_url", ["https://proxy.example.com/v1", "https://api.x.ai.example.com/v1", "http://api.x.ai/v1", "https://api.x.ai:8443/v1", "https://api.x.ai/openai/v1"])
def test_a_grok_id_behind_another_endpoint_stays_a_plain_custom_model(base_url):
    config = ManagedModel(model="grok-4.7", base_url=base_url, api_key="test").runtime_config()
    assert config.use == "langchain_openai:ChatOpenAI"
    assert config.reasoning is None and not config.supports_vision


@pytest.mark.parametrize("path", ["reasoning_effort", "extra_body.reasoning_effort", "output_config.effort", "effort"])
def test_an_administrators_settings_win_over_the_xai_defaults(path):
    """The effort path named a Chat Completions field; on the Responses API the one place is reasoning.effort."""
    contract = {"thinking": "required", "dialect": "none", "effort": {"values": ["low", "high"], "default": "low", "path": path}}
    profile = ManagedModel(model="grok-4.7", base_url="https://api.x.ai/v1", api_key="test", reasoning=contract, supports_vision=False, max_tokens=100)
    config = profile.runtime_config()
    assert not config.supports_vision
    assert config.reasoning.effort.values == ["low", "high"]
    model = create_chat_model(app_config=AppConfig.model_validate({"models": [config], "sandbox": {"use": "test"}}), attach_tracing=False)
    payload = model._get_request_payload("hi")
    assert payload["reasoning"] == {"effort": "low"} and payload["max_output_tokens"] == 100
    assert not {"extra_body", "output_config", "effort", "reasoning_effort"} & payload.keys()
    assert profile.reasoning.effort.path == path, "the saved record is not rewritten"


def test_anthropic_preset_keeps_one_attempt_layer_and_its_own_key():
    """A shared managed model neither multiplies retries nor borrows a process identity."""
    config = ManagedModel(provider="anthropic", model="claude-sonnet-4-5-20250929", api_key="sk-ant-api03-offline-test").runtime_config()
    assert config.model_extra["retry_max_attempts"] == 1
    assert config.model_extra["allow_cli_credentials"] is False


@pytest.mark.parametrize("key", ["", "your-anthropic-api-key"])
def test_anthropic_managed_model_rejects_an_unusable_key_instead_of_cli_credentials(key, monkeypatch):
    from unittest import mock

    from deerflow.models.claude_provider import ClaudeChatModel

    with mock.patch("deerflow.models.credential_loader.load_claude_code_credential") as load:
        with pytest.raises(ValueError, match="API key is required"):
            ClaudeChatModel(model="claude-sonnet-4-5-20250929", anthropic_api_key=key, allow_cli_credentials=False)
    load.assert_not_called()


def test_anthropic_preset_keeps_explicit_thinking_budget_and_marks_cache():
    """Switching the preset class must not invent or rewrite a thinking budget."""
    import anthropic

    profile = ManagedModel(provider="anthropic", model="claude-sonnet-4-5-20250929", api_key="sk-ant-api03-offline-test")
    config = profile.runtime_config()
    app_config = AppConfig.model_validate({"models": [config], "sandbox": {"use": "test"}})
    model = create_chat_model(config.name, thinking_enabled=True, app_config=app_config, attach_tracing=False)
    captured: dict = {}

    def handle_request(request):
        captured["request"] = request
        captured["body"] = json.loads(request.content)
        return httpx.Response(
            200,
            json={
                "id": "msg-test",
                "type": "message",
                "role": "assistant",
                "model": config.model,
                "content": [{"type": "text", "text": "ok"}],
                "stop_reason": "end_turn",
                "stop_sequence": None,
                "usage": {"input_tokens": 4, "output_tokens": 1},
            },
        )

    caller = model.bind_tools([{"name": "connection_check", "description": "Check the connection", "input_schema": {"type": "object", "properties": {}}}])
    with anthropic.Anthropic(api_key="sk-ant-api03-offline-test", max_retries=0, http_client=httpx.Client(transport=httpx.MockTransport(handle_request))) as client:
        model._client = client
        caller.invoke([HumanMessage(content="Call connection_check.")])

    request = captured["request"]
    body = captured["body"]
    assert request.headers["x-api-key"] == "sk-ant-api03-offline-test"
    assert "authorization" not in request.headers
    # 80% of the preset max_tokens (4096) would be 3276. The catalog budget stays 1024.
    assert body["thinking"] == {"type": "enabled", "budget_tokens": 1024}
    assert "tool" in _ephemeral_cache_marks(body)
    assert config.use == _CLAUDE_CHAT_MODEL
    assert isinstance(model, ClaudeChatModel)
    assert model._is_oauth is False


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "provider,model",
    [
        ("deepseek", "deepseek-v4-flash"),
        ("anthropic", "claude-sonnet-4-5-20250929"),
        ("minimax", "MiniMax-M3"),
        ("minimax-token-plan", "DeepSeek-Flash"),
        ("minimax-cn-token-plan", "DeepSeek-Flash"),
        ("moonshot-cn", "kimi-k2.5"),
        ("byteplus-agent-plan", "dola-seed-2.1-turbo"),
    ],
)
async def test_known_optional_thinking_disabled_only_for_probe(store, wire, provider, model):
    profile = ManagedModel(provider=provider, model=model, api_key="secret-test-key")
    config = profile.runtime_config()
    assert config.supports_thinking
    assert await router.test_model(_ADMIN, router.SaveModelRequest(config=profile)) == {"ok": True, "message": "success"}
    assert wire.requests[0][1]["thinking"] == {"type": "disabled"}
    assert "budget_tokens" not in wire.requests[0][1]["thinking"]
    if provider == "anthropic":
        assert _ephemeral_cache_marks(wire.requests[0][1])
    assert config.when_thinking_enabled
    assert not store.path.exists()


_CLAUDE_EFFORT = {"values": ["low", "medium", "high", "xhigh", "max"], "aliases": {"minimal": "low"}, "path": "effort"}
_ALWAYS_ON_CLAUDE = ("claude-fable-5-2", "claude-opus-5-6", "claude-opus-5-5", "claude-sonnet-5-6", "claude-sonnet-5-5")


@pytest.mark.parametrize("model", [*_ALWAYS_ON_CLAUDE, "claude-opus-5", "claude-sonnet-5", "claude-haiku-5-5"])
def test_current_claude_ids_get_adaptive_thinking_effort_and_a_64k_limit(model):
    """A Claude added in Settings → Models reasons like its key block (roadmap item 79, F6).

    The provider-wide 4096 cut a thinking turn off, and every current id was
    "thinking unsupported". The always-on ones are declared
    `required`: they reject `thinking: {type: disabled}`, and the connection
    probe forces a tool choice for anything not required, which they also
    reject. Opus 5 and Haiku 5.5 take disabled thinking only at `high` or below.
    """
    config = ManagedModel(provider="anthropic", model=model, api_key="test-key").runtime_config()
    assert config.supports_vision
    assert config.model_extra["max_tokens"] == 64000
    assert config.when_thinking_enabled == {"thinking": {"type": "adaptive", "display": "summarized"}}
    assert config.reasoning.dialect == "anthropic"
    assert config.reasoning.effort.model_dump(exclude_none=True) == {**_CLAUDE_EFFORT, **({"max_without_thinking": "high"} if model in {"claude-opus-5", "claude-haiku-5-5"} else {})}
    assert config.reasoning.effort.default is None
    if model in _ALWAYS_ON_CLAUDE:
        assert config.reasoning.thinking == "required"
        assert config.when_thinking_disabled is None
    else:
        assert config.reasoning.thinking == "optional"
        assert config.when_thinking_disabled == {"thinking": {"type": "disabled"}}
    explicit = ManagedModel(provider="anthropic", model=model, api_key="test-key", max_tokens=8000).runtime_config()
    assert explicit.model_extra["max_tokens"] == 8000


@pytest.mark.asyncio
async def test_always_on_claude_probe_uses_auto_tool_choice(store, wire):
    for model in ("claude-opus-5-6", "claude-opus-5"):
        assert await router.test_model(_ADMIN, router.SaveModelRequest(config=ManagedModel(provider="anthropic", model=model, api_key="secret-test-key"))) == {"ok": True, "message": "success"}
    always_on, optional = wire.requests[0][1], wire.requests[1][1]
    assert always_on["tool_choice"] == {"type": "auto"}
    assert always_on["thinking"] == {"type": "adaptive", "display": "summarized"}
    assert always_on["max_tokens"] == 2048
    assert "output_config" not in always_on
    assert optional["tool_choice"] == {"type": "tool", "name": "connection_check"}
    assert optional["thinking"] == {"type": "disabled"}
    assert "output_config" not in optional
    assert not store.path.exists()


def test_managed_opus_5_without_thinking_lowers_xhigh_to_high(store):
    saved = store.save(ManagedModel(provider="anthropic", model="claude-opus-5", api_key="test-key"), expected_revision=None)
    app_config = merge_managed_models(AppConfig.model_validate({"sandbox": {"use": "test"}}))

    def payload(thinking: bool) -> dict:
        model = create_chat_model(saved.name, thinking_enabled=thinking, app_config=app_config, attach_tracing=False, reasoning_effort="xhigh")
        return model._get_request_payload([HumanMessage(content="hi")])

    off, on = payload(False), payload(True)
    assert off["thinking"] == {"type": "disabled"}
    assert off["output_config"] == {"effort": "high"}
    assert on["thinking"] == {"type": "adaptive", "display": "summarized"}
    assert on["output_config"] == {"effort": "xhigh"}
    assert on["max_tokens"] == 64000


@pytest.mark.parametrize("provider", ["minimax-token-plan", "minimax-cn-token-plan"])
def test_minimax_deepseek_flash_vision_and_optional_thinking(provider):
    config = ManagedModel(provider=provider, model="DeepSeek-Flash", api_key="secret-test-key").runtime_config()
    assert config.supports_vision is True
    assert config.when_thinking_enabled == {"extra_body": {"thinking": {"type": "adaptive"}}}
    assert config.when_thinking_disabled == {"extra_body": {"thinking": {"type": "disabled"}}}


@pytest.mark.asyncio
@pytest.mark.parametrize("provider,model,vision", [("minimax", "MiniMax-M2.7", False), ("minimax", "MiniMax-M3.1-Flash", True), ("minimax-cn", "MiniMax-M3.1-Flash", True)])
async def test_required_thinking_uses_auto_selection_and_bounded_budget(store, wire, provider, model, vision):
    profile = ManagedModel(provider=provider, model=model, api_key="secret-test-key")
    config = profile.runtime_config()
    assert config.supports_vision is vision
    assert config.when_thinking_disabled is None
    assert await router.test_model(_ADMIN, router.SaveModelRequest(config=profile)) == {"ok": True, "message": "success"}
    body = wire.requests[0][1]
    assert body["tool_choice"] == "auto"
    assert "thinking" not in body
    assert body["max_tokens"] == 2048


@pytest.mark.asyncio
@pytest.mark.parametrize("status,message", [(401, "authentication_failed"), (403, "authentication_failed"), (500, "connection_failed")])
@pytest.mark.parametrize("provider", ["openai", "anthropic"])
async def test_native_and_compatible_errors_are_redacted_and_not_retried(store, wire, provider, status, message):
    wire.status = status
    assert await router.test_model(_ADMIN, router.SaveModelRequest(config=ManagedModel(provider=provider, model="x", api_key="secret-test-key"))) == {"ok": False, "message": message}
    assert len(wire.requests) == 1
    assert not store.path.exists()


@pytest.mark.asyncio
async def test_missing_preset_key_never_contacts_provider(store, monkeypatch):
    async def forbidden(*args, **kwargs):
        pytest.fail("Missing credentials must not make a network request")

    monkeypatch.setattr(httpx.AsyncClient, "send", forbidden)
    result = await router.test_model(_ADMIN, router.SaveModelRequest(config=ManagedModel(provider="openai", model="x")))
    assert result == {"ok": False, "message": "missing_api_key"}
    assert not store.path.exists()


@pytest.mark.asyncio
async def test_revision_credential_retention_and_provider_switch(store, wire):
    saved = store.save(ManagedModel(provider="openai", model="x", api_key="secret-test-key"), expected_revision=None)
    body = router.SaveModelRequest(config=saved.model_copy(update={"api_key": None}), expected_revision=saved.revision)
    assert await router.test_model(_ADMIN, body) == {"ok": True, "message": "success"}
    switched = body.model_copy(update={"config": body.config.model_copy(update={"provider": "anthropic"})})
    assert await router.test_model(_ADMIN, switched) == {"ok": False, "message": "missing_api_key"}
    stale = body.model_copy(update={"expected_revision": "stale"})
    with pytest.raises(HTTPException) as exc:
        await router.test_model(_ADMIN, stale)
    assert exc.value.status_code == 409
    assert len(wire.requests) == 1
    assert store.list()[0].revision == saved.revision


@pytest.mark.asyncio
async def test_probe_limits_response_size(store, wire):
    wire.mode = "huge"
    assert await router.test_model(_ADMIN, router.SaveModelRequest(config=ManagedModel(provider="openai", model="x", api_key="secret-test-key"))) == {"ok": False, "message": "response_limit"}


def test_generated_name_collision_with_yaml_is_retried(store, monkeypatch):
    from deerflow.config import managed_models

    tokens = iter(["a" * 32, "b" * 32, "c" * 32])
    monkeypatch.setattr(managed_models, "uuid4", lambda: SimpleNamespace(hex=next(tokens)))
    saved = store.save(ManagedModel(provider="openai", model="x", api_key="test"), expected_revision=None, reserved_names={"openai-x-" + "a" * 12})
    assert saved.name == "openai-x-" + "b" * 12
    assert saved.revision == "c" * 32


@pytest.mark.asyncio
@pytest.mark.parametrize("provider", ["openai", "stepfun"])
async def test_preset_api_save_refresh_yaml_conflict_and_disable(store, tmp_path, monkeypatch, provider):
    from unittest.mock import AsyncMock

    from app.gateway.routers import models as models_router

    path = tmp_path / "config.yaml"
    original = "sandbox:\n  use: test\nmodels:\n  - name: operator\n    model: yaml-model\n    use: langchain_openai:ChatOpenAI\n    api_key: $MANAGED_TEST_YAML_KEY\n"
    path.write_text(original, encoding="utf-8")
    monkeypatch.setenv("MANAGED_TEST_YAML_KEY", "yaml-test-key")
    monkeypatch.setenv("DEER_FLOW_CONFIG_PATH", str(path))
    monkeypatch.delenv("DEER_FLOW_EXTENSIONS_CONFIG_PATH", raising=False)
    reset_app_config()
    app = FastAPI()
    app.include_router(router.router)
    app.include_router(models_router.router)
    app.middleware("http")(_admin_request)

    async def current_config():
        return await asyncio.to_thread(get_app_config)

    app.dependency_overrides[models_router.get_config] = current_config
    monkeypatch.setattr(models_router, "get_optional_user_from_request", AsyncMock(return_value=None))
    snapshot = get_app_config()
    try:
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
            create = await client.put("/api/managed-models", json={"config": {"provider": provider, "model": "org/新 模型", "api_key": "private-test-key"}})
            assert create.status_code == 200
            saved = create.json()
            assert saved["enabled"] and saved["has_api_key"]
            assert "private-test-key" not in create.text
            listing = await client.get("/api/models")
            assert [item["name"] for item in listing.json()["models"]] == ["operator", saved["name"]]
            assert "private-test-key" not in listing.text and "yaml-test-key" not in listing.text
            next_snapshot = get_app_config()
            assert snapshot.models[0].api_key == "yaml-test-key"
            assert len(snapshot.models) == 1
            assert len(next_snapshot.models) == 2
            edit = {"config": {"name": saved["name"], "provider": provider, "model": "new-model"}, "expected_revision": saved["revision"]}
            changed = await client.put("/api/managed-models", json=edit)
            assert changed.status_code == 200
            assert changed.json()["name"] == saved["name"]
            assert get_app_config().models[1].model == "new-model"
            assert next_snapshot.models[1].model == "org/新 模型"
            assert (await client.put("/api/managed-models", json=edit)).status_code == 409
            edit["expected_revision"] = changed.json()["revision"]
            edit["config"]["enabled"] = False
            assert (await client.put("/api/managed-models", json=edit)).status_code == 200
            assert len((await client.get("/api/models")).json()["models"]) == 1
            conflict = await client.put("/api/managed-models", json={"config": {"name": "operator", "provider": "openai", "model": "x", "api_key": "test"}})
            assert conflict.status_code == 409
        assert path.read_text(encoding="utf-8") == original
    finally:
        reset_app_config()


async def _admin_request(request, call_next):
    request.state.user = _ADMIN.state.user
    return await call_next(request)


@pytest.mark.parametrize("path", ["api_key", "base_url", "api_base", "use", "default_headers.Authorization", "model"])
def test_reasoning_cannot_override_preset_routing_or_credentials(path):
    with pytest.raises(ValidationError):
        ManagedModel(provider="openai", model="x", api_key="secret-test-key", reasoning={"thinking": "required", "effort": {"values": ["high"], "default": "high", "path": path}})


def test_byteplus_agent_plan_vision_capabilities_match_documented_models():
    for model_id in ("dola-seed-2.1-turbo", "deepseek-v4.1-flash", "seed-2.0-lite", "seed-2.0-mini"):
        runtime = ManagedModel(provider="byteplus-agent-plan", model=model_id, api_key="test-key").runtime_config()
        assert runtime.supports_vision is True
        assert runtime.supports_thinking is True
    for model_id in ("deepseek-v4-pro", "deepseek-v4.1-flash-economy"):
        runtime = ManagedModel(provider="byteplus-agent-plan", model=model_id, api_key="test-key").runtime_config()
        assert runtime.supports_vision is False
        assert runtime.supports_thinking is True


def test_reasoning_contract_override_is_preserved_and_validated(store):
    profile = ManagedModel(provider="deepseek", model="deepseek-v4-pro", api_key="test", reasoning={"thinking": "unsupported", "dialect": "none"}, supports_vision=False)
    saved = store.save(profile, expected_revision=None)
    runtime = saved.runtime_config()
    assert not runtime.supports_thinking
    assert not runtime.supports_reasoning_effort
    assert not runtime.supports_vision
    assert runtime.when_thinking_enabled is None
    assert runtime.when_thinking_disabled == {"extra_body": {"thinking": {"type": "disabled"}}}
    assert store.list()[0].reasoning.thinking == "unsupported"


@pytest.mark.parametrize("provider", ["zai", "zhipu-cn"])
def test_glm_5_4_always_reasons_and_keeps_its_reasoning(provider):
    """GLM-5.4 added in Settings → Models matches its key block (model audit 2026-12-11).

    z.ai's GLM-5.4 page: "thinking.type only supports enabled", so the preset is
    `required` and never sends a disabled block; clear_thinking defaults to false
    from GLM-5.4, so history is preserved. It reads images, like GLM-5.3 Flash.
    """
    config = ManagedModel(provider=provider, model="glm-5.4", api_key="test-key").runtime_config()
    assert config.supports_vision
    assert config.reasoning.thinking == "required"
    assert config.reasoning.history == "preserve"
    assert config.when_thinking_disabled is None
    assert config.reasoning.effort.values == ["low", "high", "max"]
    assert config.reasoning.effort.default == "high"
