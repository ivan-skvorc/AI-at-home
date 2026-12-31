"""The one-command endpoint check: real clients over a fake wire, and nothing private in its output."""

from __future__ import annotations

import asyncio
import base64
import json
import re
from io import BytesIO
from types import SimpleNamespace

import httpx
import pytest
from langsmith import utils as langsmith_utils
from PIL import Image
from support import xai_responses

from deerflow.models import subscriptions
from scripts import cad_endpoint_checks as checks

SECRETS = {
    "chatgpt": {
        "access_token": "plan-token-aaa",
        "refresh_token": "plan-refresh-bbb",
        "id_token": "plan-identity-ccc",
        "client_id": "oaiapp_registered",
        "subject": "user-subject-ddd",
        "email": "owner@example.com",
        "expires_at": 4_000_000_000,
    },
    "grok": {"access_token": "grok-token-eee", "refresh_token": "grok-refresh-fff", "client_id": "grok-client-ggg", "expires_at": 4_000_000_000},
    "kimi": {"api_key": "kimi-key-hhh"},
}
XAI_KEY = "xai-paid-key-iii"
SEALED = "sealed-reasoning-jjj"  # Grok's encrypted reasoning, as api.x.ai would hand it out
# What a careless provider could echo: in a body, an error message, a header or a stream.
LEAK = "plan-token-aaa grok-token-eee kimi-key-hhh xai-paid-key-iii owner@example.com acct_998877665544 org-Ab12Cd34Ef56Gh78Ij90Kl12"


def _model(provider: str, model: str, use: str, **extra: object) -> dict:
    return {"name": f"subscription-{provider}-{model}", "model": model, "use": f"deerflow.models.subscription_providers:{use}", "subscription_provider": provider, **extra}


@pytest.fixture
def server(tmp_path, monkeypatch):
    """Every provider behind one fake transport; a test changes ``state`` to change an answer."""
    monkeypatch.setenv("DEER_FLOW_HOME", str(tmp_path))
    monkeypatch.setenv("XAI_API_KEY", XAI_KEY)
    state = SimpleNamespace(
        requests=[],
        colour="Green.",
        refuse_image=False,
        stream_error=None,
        refuse_text=False,
        streams_reasoning=True,
        refuse_reasoning=False,
        seals_reasoning=True,
        takes_sealed_reasoning=True,
        checks_sealed_reasoning=True,
        refuse_key=False,
        efforts={"grok-4.7": {"low", "medium", "high", "xhigh"}, "grok-4.3": {"none", "low", "medium"}},
        grok_catalog=[{"id": "grok-blind", "_meta": {"supportsImages": False, "email": LEAK}}, {"id": "grok-sees", "_meta": {"supportsImages": True}}],
        traced=[],
        status={},
        home=tmp_path,
    )

    def sse(events):
        data = "".join(f"data: {json.dumps(event)}\n\n" for event in events) + "data: [DONE]\n\n"
        return httpx.Response(200, headers={"content-type": "text/event-stream", "x-account": LEAK}, content=data.encode())

    def refuse(code, status=400):
        return httpx.Response(status, json={"error": {"message": f"Rejected for {LEAK}", "code": code, "param": "input[0].content"}})

    def chat(body, deltas):
        chunk = {"id": "chat-one", "object": "chat.completion.chunk", "created": 1, "model": body["model"]}
        return sse([{**chunk, "choices": [{"index": 0, "delta": delta, "finish_reason": None}]} for delta in deltas] + [{**chunk, "choices": [{"index": 0, "delta": {}, "finish_reason": "stop"}]}])

    def answer(request):
        url, host = str(request.url), request.url.host
        if url == "https://auth.x.ai/oauth2/token":  # a form, not JSON, and not one of the questions
            return httpx.Response(200, json={"access_token": "grok-token-new", "refresh_token": "grok-refresh-new", "expires_in": 3600})
        body = json.loads(request.content) if request.content else {}
        state.requests.append((request, body))
        if url in state.status:
            return httpx.Response(state.status[url], json={"error": {"message": LEAK, "code": LEAK}})
        has_image = "input_image" in json.dumps(body) or "image_url" in json.dumps(body)
        if has_image and state.stream_error:
            error = {"code": state.stream_error, "message": LEAK, "param": "input"}
            return sse([{"type": "response.failed", "response": {"error": error}} if host == "api.openai.com" else {"error": error}])
        if url == "https://api.openai.com/v1/models":
            item = {"visibility": "list", "supported_reasoning_levels": [{"effort": "low"}, {"effort": "high"}], "owner": LEAK, "acct_998877665544": 1}
            return httpx.Response(
                200,
                json={
                    "models": [
                        {**item, "slug": "gpt-text", "input_modalities": ["text"], "context_window": 400000},
                        {**item, "slug": "gpt-sees", "input_modalities": ["text", "image"], "context_window": 1050000},
                        {"slug": "gpt-hidden", "visibility": "hide", "secret_note": LEAK},
                    ]
                },
            )
        if url == "https://api.openai.com/v1/responses":
            if has_image and state.refuse_image:
                return sse([{"type": "response.failed", "response": {"error": {"code": "unsupported_image", "message": LEAK}}}])
            if state.refuse_text:
                return refuse("bad_request")
            text = state.colour if has_image else "OK"
            return sse([{"type": "response.completed", "response": {"model": body["model"], "output": [{"type": "message", "content": [{"type": "output_text", "text": f"{text} {LEAK}"}]}], "usage": None}}])
        if host == "cli-chat-proxy.grok.com" and request.method == "GET":
            return httpx.Response(200, json={"data": state.grok_catalog})
        if host == "cli-chat-proxy.grok.com":
            if has_image:
                return refuse("image_not_supported") if state.refuse_image else chat(body, [{"role": "assistant", "content": f"{state.colour} {LEAK}"}])
            if any("reasoning_content" in message for message in body["messages"]) and state.refuse_reasoning:
                return refuse("unknown_field")
            if state.refuse_text:
                return refuse("bad_request")
            if body["messages"][-1]["role"] == "user" and body.get("tools"):
                thinking = [{"reasoning_content": f"Private thought {LEAK}"}] if state.streams_reasoning else []
                return chat(body, [{"role": "assistant"}, *thinking, {"tool_calls": [{"index": 0, "type": "function", "id": "call-one", "function": {"name": "lookup", "arguments": "{}"}}]}])
            return chat(body, [{"role": "assistant", "content": "42"}])
        if host == "api.kimi.ai":
            return httpx.Response(200, json={"data": [{"id": "kimi-for-coding", "supports_image_in": True, "owner": LEAK}]})
        if state.refuse_key and request.headers["authorization"] == f"Bearer {XAI_KEY}":
            return refuse("bad_key")
        if url == "https://api.x.ai/v1/models":
            return httpx.Response(200, json={"data": [{"id": "grok-4.7", "owned_by": LEAK}]})
        if url == "https://api.x.ai/v1/language-models":
            return httpx.Response(200, json={"models": [{"id": "grok-4.7", "input_modalities": ["text", "image"], "output_modalities": ["text"]}]})
        if url == "https://api.x.ai/v1/responses":
            sealed = [item["encrypted_content"] for item in body["input"] if item["type"] == "reasoning"]
            if sealed and not state.takes_sealed_reasoning:
                return refuse("unknown_item")
            if state.checks_sealed_reasoning and any(value != SEALED for value in sealed):
                return httpx.Response(400, json={"code": "Client specified an invalid argument", "error": f"Could not decrypt the provided encrypted_content for {LEAK}"})
            if any(item["type"] == "function_call_output" for item in body["input"]):
                return xai_responses.reply(body, xai_responses.message(f"42 {LEAK}"))
            thinking = {**xai_responses.REASONING, "summary": [{"type": "summary_text", "text": f"Private thought {LEAK}"}], "encrypted_content": SEALED if state.seals_reasoning else ""}
            return xai_responses.reply(body, thinking, xai_responses.CALL)
        assert url == "https://api.x.ai/v1/chat/completions"
        if "reasoning_effort" in body and body["reasoning_effort"] not in state.efforts[body["model"]]:
            return refuse("invalid_effort")
        return httpx.Response(200, json={"id": "one", "object": "chat.completion", "created": 1, "model": body["model"], "choices": [{"index": 0, "message": {"role": "assistant", "content": LEAK}, "finish_reason": "length"}]})

    def respond(request):
        response = answer(request)
        response.request = request
        return response

    async def arespond(client, request, **kwargs):
        state.traced.append(langsmith_utils.tracing_is_enabled())
        return respond(request)

    monkeypatch.setattr(httpx.Client, "send", lambda client, request, **kwargs: respond(request))
    monkeypatch.setattr(httpx.AsyncClient, "send", arespond)
    return state


@pytest.fixture
def connected(server):
    """All three plans signed in, with a saved catalog that has two CLI-proxy models."""
    store = subscriptions.SubscriptionStore()
    models = {
        "chatgpt": [_model("chatgpt", "gpt-sees", "ChatGPTSubscriptionChatModel")],
        "grok": [
            _model("grok", "grok-direct", "GrokResponsesSubscriptionChatModel"),
            _model("grok", "grok-blind", "GrokSubscriptionChatModel", reasoning={"thinking": "required"}),
            _model("grok", "grok-sees", "GrokSubscriptionChatModel"),
        ],
        "kimi": [],
    }
    for provider, secrets in SECRETS.items():
        store.save(provider, {**secrets, "connected": True, "models": models[provider]})
    return server


def _files(home):
    return {path: path.read_bytes() for path in home.rglob("*") if path.is_file()}


def _run(capsys, *argv: str) -> list[str]:
    assert checks.main(list(argv)) == 0
    output = capsys.readouterr()
    printed = output.out + output.err
    for secret in [*(value for record in SECRETS.values() for value in record.values() if isinstance(value, str)), XAI_KEY, SEALED[:10], *LEAK.split()]:
        assert secret not in printed
    for private in ("Bearer", "Private thought", "Rejected", "deerflow-managed-subscription", "base64"):
        assert private not in printed
    return output.out.splitlines()


def test_one_run_answers_every_question(connected, capsys):
    before = _files(connected.home)
    lines = _run(capsys)

    assert "C1 chatgpt catalog items=2 keys=?,context_window,input_modalities,owner,slug,supported_reasoning_levels,visibility" in lines
    assert "C1 chatgpt catalog image-key input_modalities list-with-image:gpt-sees list-without-image:gpt-text" in lines
    assert "C1 chatgpt catalog window-key context_window gpt-text=400000,gpt-sees=1050000" in lines
    assert "C1 chatgpt image gpt-sees yes" in lines
    assert "C2 grok-proxy catalog image-key _meta.supportsImages false:grok-blind true:grok-sees" in lines
    assert "C2 grok-proxy image grok-sees yes" in lines
    assert "B3 grok-proxy reasoning grok-blind yes tool_call=true" in lines
    assert "C2 kimi catalog image-key supports_image_in true:kimi-for-coding" in lines
    assert "C2 xai models via=key image-key none" in lines
    assert "C2 xai language-models image-key input_modalities list-with-image:grok-4.7" in lines
    assert "F2 grok-4.7 via=key accepts=low,medium,high,xhigh refuses=none made-up-value=refused" in lines
    assert "F2 grok-4.3 via=key accepts=none,low,medium refuses=high,xhigh made-up-value=refused" in lines
    assert "B4 grok-4.7 via=key yes tool_call=true damaged-copy=refused" in lines

    assert len(connected.requests) <= checks.MAX_REQUESTS
    assert lines[-1] == f"--- to here ({len(connected.requests)} of at most {checks.MAX_REQUESTS} requests) ---"
    assert _files(connected.home) == before
    paid = [(request.url.path, body) for request, body in connected.requests if str(body.get("model")).startswith("grok-4")]
    assert {body["max_completion_tokens"] for path, body in paid if path == "/v1/chat/completions"} == {checks.EFFORT_MAX_TOKENS}
    assert [body["max_output_tokens"] for path, body in paid if path == "/v1/responses"] == [checks.REASONING_MAX_TOKENS] * 3


def test_the_questions_go_out_the_way_a_run_sends_them(connected, capsys):
    shipped = checks.GrokSubscriptionChatModel.replay_reasoning_content
    _run(capsys)
    image = next(part for _, body in connected.requests if "input" in body for part in body["input"][0]["content"] if part["type"] == "input_image")
    png = base64.b64decode(image["image_url"].removeprefix("data:image/png;base64,"))
    red, green, blue = Image.open(BytesIO(png)).convert("RGB").getpixel((10, 10))
    assert green > 150 and red == blue == 0
    proxied = [body["messages"] for request, body in connected.requests if request.url.host == "cli-chat-proxy.grok.com" and body]
    replayed = [message for message in proxied[-1] if message["role"] == "assistant"]
    assert replayed[0]["reasoning_content"].startswith("Private thought") and replayed[0]["tool_calls"]
    first, second, damaged = (body for request, body in connected.requests if str(request.url) == "https://api.x.ai/v1/responses")
    assert first["stream"] is True and first["store"] is False
    assert [item["encrypted_content"] for body in (second, damaged) for item in body["input"] if item["type"] == "reasoning"] == [SEALED, SEALED[: len(SEALED) // 2]]
    # ChatGPT's list is asked for as Settings → Models asks for it.
    assert connected.requests[0][0].headers["user-agent"] == "DeerFlow/subscription-models"
    # The switch belongs to the question; the shipped class keeps its own.
    assert checks.GrokSubscriptionChatModel.replay_reasoning_content is shipped


@pytest.mark.parametrize("shipped_replay", [False, True])
def test_a_refusal_counts_only_when_the_same_request_works_without_it(connected, capsys, monkeypatch, shipped_replay):
    monkeypatch.setattr(checks.GrokSubscriptionChatModel, "replay_reasoning_content", shipped_replay)
    connected.refuse_image = connected.refuse_reasoning = True
    connected.takes_sealed_reasoning = False
    lines = _run(capsys)
    assert "C1 chatgpt image gpt-sees no unsupported_image; without the image: ok" in lines
    assert "C2 grok-proxy image grok-sees no http=400 image_not_supported input[0].content; without the image: ok" in lines
    assert "B3 grok-proxy reasoning grok-blind no http=400 unknown_field input[0].content; without it: ok" in lines
    assert "B4 grok-4.7 via=key no http=400 unknown_item input[0].content tool_call=true; without it: ok" in lines
    assert len(connected.requests) <= checks.MAX_REQUESTS

    connected.refuse_text = True
    lines = _run(capsys)
    assert any(line.startswith("C1 chatgpt image gpt-sees unclear unsupported_image; without the image: http=400") for line in lines)
    assert any(line.startswith("C2 grok-proxy image grok-sees unclear http=400") for line in lines)


def test_an_answer_that_proves_nothing_is_not_a_yes(connected, capsys):
    connected.colour = "I cannot see an image"
    connected.streams_reasoning = connected.seals_reasoning = False
    connected.efforts["grok-4.7"] = {*checks.EFFORTS, checks.MADE_UP_EFFORT}
    lines = _run(capsys)
    assert "C1 chatgpt image gpt-sees unclear accepted, but the colour was not named" in lines
    assert "B3 grok-proxy reasoning grok-blind nothing-to-send the proxy streamed no reasoning_content" in lines
    assert any(line.startswith("F2 grok-4.7") and line.endswith("made-up-value=accepted, so the field is ignored") for line in lines)
    assert "B4 grok-4.7 via=key nothing-to-send the stream held no encrypted_content tool_call=true" in lines

    connected.seals_reasoning, connected.checks_sealed_reasoning = True, False
    assert "B4 grok-4.7 via=key unclear accepted tool_call=true, but a damaged copy: ok" in _run(capsys)


@pytest.mark.parametrize("status", [401, 429, 503])
def test_an_account_or_outage_failure_is_unclear_never_a_refusal(connected, capsys, status):
    connected.status = {
        url: status for url in ("https://api.openai.com/v1/responses", "https://cli-chat-proxy.grok.com/v1/chat/completions", "https://api.x.ai/v1/chat/completions", "https://api.x.ai/v1/responses", "https://api.kimi.ai/coding/v1/models")
    }
    lines = _run(capsys)
    for start in ("C1 chatgpt image gpt-sees", "C2 grok-proxy image grok-sees", "B3 grok-proxy reasoning grok-blind", "C2 kimi catalog", "F2 grok-4.7 via=key", "F2 grok-4.3 via=key", "B4 grok-4.7 via=key"):
        line = next(line for line in lines if line.startswith(start))
        assert " unclear " in line and f"http={status}" in line
    # Each of those questions stopped at its first request.
    assert sum(str(request.url) in connected.status for request, _ in connected.requests) == 7


@pytest.mark.parametrize("code", ["rate_limit_exceeded", "usage_limit_reached", "insufficient_quota", "server_is_overloaded", "server_error", 429, "a sentence, not a code"])
def test_a_quota_or_an_outage_inside_a_stream_is_unclear_too(connected, capsys, code):
    """The stream opens with a 200, and the same question without the image can work a moment later."""
    connected.stream_error = code
    lines = _run(capsys)
    for start in ("C1 chatgpt image gpt-sees", "C2 grok-proxy image grok-sees"):
        assert next(line for line in lines if line.startswith(start)).startswith(f"{start} unclear ")

    connected.stream_error = "unsupported_image"
    lines = _run(capsys)
    assert "C1 chatgpt image gpt-sees no unsupported_image; without the image: ok" in lines
    assert "C2 grok-proxy image grok-sees no unsupported_image input; without the image: ok" in lines


@pytest.mark.parametrize(
    ("item", "line"),
    [
        ({"input_modalities": ["text", "image"]}, "input_modalities list-with-image:m"),
        ({"modalities": {"input": ["text"]}}, "modalities.input list-without-image:m"),
        ({"_meta": {"supportsImages": True}}, "_meta.supportsImages true:m"),
        # What the catalog parser does not read as it stands must look different.
        ({"input_modalities": ["TEXT", "IMAGE"]}, "input_modalities list-naming-IMAGE:m"),
        ({"capabilities": ["tools", "vision"]}, "capabilities list-naming-vision:m"),
        ({"capabilities": [{"type": "image_input", "supported": True}]}, "capabilities list-naming-image_input:m"),
        ({"modality": "text+image->text"}, "modality str-naming-image:m"),
        ({"supports_vision": "true"}, "supports_vision str-true:m"),
        # What a model draws says nothing about what it sees.
        ({"output_modalities": ["image"]}, "none"),
    ],
)
def test_an_image_key_is_found_and_says_whether_the_parser_reads_it(monkeypatch, item, line):
    report = checks.Report()
    checks._describe(report, "C2", [{"id": "m", **item}])
    assert f"C2 image-key {line}" in report.lines
    monkeypatch.setitem(subscriptions._VISION_KEYS, "grok", (line.split()[0],))
    assert subscriptions.catalog_reads_images("grok", item) is line.endswith((" true:m", " list-with-image:m"))


def test_a_traced_server_sends_no_trace_of_the_questions(connected, capsys, monkeypatch):
    monkeypatch.setattr(langsmith_utils, "get_env_var", lambda name, default=None, **kwargs: "true" if name == "TRACING" else default)
    assert langsmith_utils.tracing_is_enabled()
    _run(capsys)
    assert connected.traced and not any(connected.traced)


def test_a_grant_refreshed_by_the_run_is_cut_out_too(connected, capsys):
    store = subscriptions.SubscriptionStore()
    store.save("grok", {**store.get("grok"), "expires_at": 1})
    connected.grok_catalog = [{"id": "grok-refresh-new", "supports_vision": True}, {"id": "grok-token-new", "supports_vision": True}]
    lines = _run(capsys)
    assert "C2 grok-proxy catalog image-key supports_vision true:?,?" in lines
    assert store.get("grok")["refresh_token"] == "grok-refresh-new"


def test_a_key_that_may_not_list_models_still_answers_the_effort_question(connected, capsys):
    connected.status = {"https://api.x.ai/v1/models": 403}
    lines = _run(capsys)
    assert "C2 xai models unclear via=grant http=403 provider_error" in lines
    assert "F2 grok-4.7 via=key accepts=low,medium,high,xhigh refuses=none made-up-value=refused" in lines
    assert len(connected.requests) <= checks.MAX_REQUESTS


def test_a_refused_key_falls_back_to_the_grok_grant(connected, capsys):
    connected.refuse_key = True
    assert any(line.startswith("F2 grok-4.7 via=grant accepts=low") for line in _run(capsys))
    assert len(connected.requests) <= checks.MAX_REQUESTS


def test_nothing_connected_sends_nothing_and_writes_nothing(server, capsys, monkeypatch):
    monkeypatch.delenv("XAI_API_KEY")
    lines = _run(capsys)
    assert [line for line in lines if "skipped: not connected" in line] == ["chatgpt skipped: not connected", "grok skipped: not connected", "kimi skipped: not connected", "xai skipped: not connected (no XAI_API_KEY and no Grok grant)"]
    assert server.requests == [] and _files(server.home) == {}


def test_a_dry_run_lists_every_request_and_sends_none(connected, capsys):
    lines = _run(capsys, "--dry-run")
    assert lines[0] == f"At most {checks.MAX_REQUESTS} requests, none sent now:"
    assert sum(int(re.match(r"\s+\w+\s+(\d+)", line).group(1)) for line in lines[1:]) == checks.MAX_REQUESTS
    assert not any("skipped" in line for line in lines) and connected.requests == []


def test_a_slow_provider_is_cut_off_and_the_others_still_answer(connected, capsys, monkeypatch):
    async def hang(self, headers, payload):
        await asyncio.Event().wait()

    monkeypatch.setattr(checks.ChatGPTSubscriptionChatModel, "_astream_response", hang)
    lines = _run(capsys, "--timeout", "0.2")
    assert "C1 chatgpt image gpt-sees unclear timeout" in lines
    assert any(line.startswith("C2 kimi catalog image-key") for line in lines)


@pytest.mark.parametrize(
    ("value", "shown"),
    [
        ("supported_reasoning_levels", True),
        ("supportedReasoningEfforts", True),
        ("x-ai/grok-4.20-0309-reasoning", True),
        ("deepseek-v4.1-flash-20261214", True),
        ("owner@example.com", False),
        ("two words", False),
        ("acct_998877665544", False),
        ("org-Ab12Cd34Ef56Gh78Ij90Kl12", False),
        ("0f8fad5b-d9cb-469f-a165-70867728950e", False),
        (None, False),
    ],
)
def test_only_short_identifiers_can_be_printed(value, shown):
    assert checks._safe(value) == (value if shown else "?")
