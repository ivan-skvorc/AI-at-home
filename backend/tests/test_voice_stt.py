"""Server-side speech-to-text and the voice capability contract (fork feature).

The feature exists to stop the composer's microphone from shipping audio to a
model vendor, so the asserts that matter are the refusals: an unconfigured
install must not pretend it can transcribe, an oversized recording must be
rejected while it is still being read, and a public `base_url` must be refused
unless the operator said in writing that it is theirs.
"""

from __future__ import annotations

import json
from unittest.mock import patch

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.gateway.routers import voice as voice_router
from deerflow.community.speech import SpeechToTextError, SpeechToTextUnavailableError, TextToSpeechError, TextToSpeechTimeoutError, build_client, is_local_endpoint, resolve_base_url, synthesize, tts_client
from deerflow.community.speech.stt_client import BASE_URL_ENV_VAR, SpeechToTextClient
from deerflow.config.voice_config import SpeechToTextConfig, TextToSpeechConfig, VoiceConfig


@pytest.fixture(autouse=True)
def _isolated_runtime_home(tmp_path, monkeypatch):
    # The Grok voice tier reads the subscription store; an empty runtime home
    # keeps these tests on the local tiers whatever the developer has connected.
    monkeypatch.setenv("DEER_FLOW_HOME", str(tmp_path))
    for name in ("DEER_FLOW_TTS_BASE_URL", "DEER_FLOW_TTS_MODEL", "DEER_FLOW_TTS_VOICE"):
        monkeypatch.delenv(name, raising=False)


def _app() -> FastAPI:
    app = FastAPI()
    app.include_router(voice_router.router)
    return app


def _config(**overrides) -> VoiceConfig:
    stt = SpeechToTextConfig(**overrides.pop("stt", {}))
    tts = TextToSpeechConfig(**overrides.pop("tts", {}))
    return VoiceConfig(stt=stt, tts=tts, **overrides)


class _AppConfigStub:
    def __init__(self, voice: VoiceConfig):
        self.voice = voice


def _with_config(voice: VoiceConfig):
    return patch.object(voice_router, "get_app_config", lambda: _AppConfigStub(voice))


def _transport(handler) -> httpx.MockTransport:
    return httpx.MockTransport(handler)


# --- capability reporting ----------------------------------------------------


def test_voice_config_reports_the_permitted_tiers(monkeypatch):
    async def grok_voice_off() -> bool:
        return False

    monkeypatch.setattr(voice_router, "_grok_voice_ready", grok_voice_off)
    voice = _config(stt={"enabled": True}, prefer_on_device=True, allow_cloud_fallback=False)
    with _with_config(voice), TestClient(_app()) as client:
        body = client.get("/api/voice/config").json()

    assert body == {
        "prefer_on_device": True,
        "server_transcription": True,
        "allow_cloud_fallback": False,
        "local_service": True,
        "transcription_provider": None,
        "read_aloud": False,
        "read_aloud_provider": None,
        "read_aloud_host": None,
        "read_aloud_max_chars": 12000,
    }


def test_cloud_fallback_is_off_by_default():
    """The whole point of the feature: no silent vendor fallback."""
    assert VoiceConfig().allow_cloud_fallback is False
    assert VoiceConfig().prefer_on_device is True
    assert VoiceConfig().stt.enabled is False


# --- the transcribe endpoint -------------------------------------------------


def test_transcribe_returns_503_when_server_transcription_is_disabled():
    """503 is the composer's signal to try the next tier, not an error to show."""
    with _with_config(_config(stt={"enabled": False})), TestClient(_app()) as client:
        response = client.post("/api/voice/transcribe", files={"file": ("speech.webm", b"audio", "audio/webm")})

    assert response.status_code == 503
    assert "voice.stt.enabled" in response.json()["detail"]


def test_transcribe_rejects_audio_over_the_cap_without_calling_the_service():
    called = False

    def handler(request: httpx.Request) -> httpx.Response:  # pragma: no cover - must not run
        nonlocal called
        called = True
        return httpx.Response(200, json={"text": "should never happen"})

    voice = _config(stt={"enabled": True, "max_audio_bytes": 16})
    with _with_config(voice), patch.object(voice_router, "build_client", lambda cfg: SpeechToTextClient("http://stt", model="m", transport=_transport(handler))):
        with TestClient(_app()) as client:
            response = client.post("/api/voice/transcribe", files={"file": ("speech.webm", b"x" * 64, "audio/webm")})

    assert response.status_code == 413
    assert "max_audio_bytes" in response.json()["detail"]
    assert called is False, "the size cap must be enforced before the service is called"


def test_transcribe_rejects_an_empty_upload():
    with _with_config(_config(stt={"enabled": True})), TestClient(_app()) as client:
        response = client.post("/api/voice/transcribe", files={"file": ("speech.webm", b"", "audio/webm")})

    assert response.status_code == 400


def test_transcribe_returns_the_transcript_from_the_local_service():
    seen: dict[str, object] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["url"] = str(request.url)
        seen["body"] = request.content
        return httpx.Response(200, json={"text": "  hello from the local box  "})

    voice = _config(stt={"enabled": True})
    client_stub = SpeechToTextClient("http://stt.local", model="tiny", transport=_transport(handler))
    with _with_config(voice), patch.object(voice_router, "build_client", lambda cfg: client_stub):
        with TestClient(_app()) as client:
            response = client.post("/api/voice/transcribe", files={"file": ("speech.webm", b"audio-bytes", "audio/webm")})

    assert response.status_code == 200
    assert response.json() == {"text": "hello from the local box"}
    assert seen["url"] == "http://stt.local/v1/audio/transcriptions"
    assert b"audio-bytes" in seen["body"]


def test_transcribe_maps_an_unreachable_service_to_502():
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("connection refused")

    voice = _config(stt={"enabled": True})
    client_stub = SpeechToTextClient("http://stt.local", model="tiny", transport=_transport(handler))
    with _with_config(voice), patch.object(voice_router, "build_client", lambda cfg: client_stub):
        with TestClient(_app()) as client:
            response = client.post("/api/voice/transcribe", files={"file": ("speech.webm", b"audio", "audio/webm")})

    assert response.status_code == 502


# --- the client --------------------------------------------------------------


@pytest.mark.asyncio
async def test_client_accepts_a_bare_text_body():
    """Several local servers answer response_format=text with a bare string."""

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, text="  plain text transcript ")

    client = SpeechToTextClient("http://stt", model="m", transport=_transport(handler))
    assert await client.transcribe(b"audio") == "plain text transcript"


@pytest.mark.asyncio
async def test_client_sends_the_configured_model_and_language():
    seen: dict[str, str] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        body = request.content.decode("utf-8", "replace")
        seen["body"] = body
        return httpx.Response(200, json={"text": "ok"})

    client = SpeechToTextClient("http://stt", model="faster-whisper-small", language="de", transport=_transport(handler))
    await client.transcribe(b"audio")

    assert "faster-whisper-small" in seen["body"]
    assert "de" in seen["body"]


@pytest.mark.asyncio
async def test_client_refuses_empty_audio_without_a_request():
    called = False

    def handler(request: httpx.Request) -> httpx.Response:  # pragma: no cover - must not run
        nonlocal called
        called = True
        return httpx.Response(200, json={"text": ""})

    client = SpeechToTextClient("http://stt", model="m", transport=_transport(handler))
    with pytest.raises(SpeechToTextError):
        await client.transcribe(b"")
    assert called is False


@pytest.mark.asyncio
async def test_client_error_text_never_echoes_the_service_body():
    """A transcript is speech; an error that quotes the body can leak it into logs."""

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(500, text="internal error: transcript was 'my bank password is hunter2'")

    client = SpeechToTextClient("http://stt", model="m", transport=_transport(handler))
    with pytest.raises(SpeechToTextError) as exc_info:
        await client.transcribe(b"audio")

    assert "hunter2" not in str(exc_info.value)
    assert "500" in str(exc_info.value)


@pytest.mark.asyncio
async def test_client_raises_unavailable_for_transport_failures():
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectTimeout("timed out")

    client = SpeechToTextClient("http://stt", model="m", transport=_transport(handler))
    with pytest.raises(SpeechToTextUnavailableError):
        await client.transcribe(b"audio")


# --- endpoint screening ------------------------------------------------------


def test_build_client_refuses_a_loopback_host_when_private_addresses_are_disallowed():
    """The shared SSRF guard still applies: opting out of it must actually bite."""
    cfg = SpeechToTextConfig(enabled=True, base_url="http://127.0.0.1:8000", allow_private_addresses=False)
    with pytest.raises(SpeechToTextError) as exc_info:
        build_client(cfg)
    assert "allow_private_addresses" in str(exc_info.value)


def test_a_public_endpoint_is_reported_as_not_local():
    """The feature's own risk runs the other way from SSRF: audio leaving the box.

    The shared guard cannot catch this — a public host is exactly what it
    permits — so `is_local_endpoint` is what lets the operator be warned and the
    composer label the tier.
    """
    assert is_local_endpoint("http://127.0.0.1:8000") is True
    assert is_local_endpoint("http://localhost:8000") is True
    assert is_local_endpoint("http://192.168.1.50:8000") is True
    assert is_local_endpoint("http://8.8.8.8:8000") is False
    assert is_local_endpoint("not a url") is False


def test_a_tailnet_endpoint_counts_as_local():
    """CGNAT is not `is_private` on CPython, so this needs its own rule.

    Reaching the stack over Tailscale is this fork's documented access path
    (FORK.md), which makes 100.64.0.0/10 a machine the household owns. Without
    this the composer would label a tailnet STT service as sending audio off
    the host, which is the opposite of true.
    """
    assert is_local_endpoint("http://100.101.102.103:8000") is True
    assert is_local_endpoint("http://100.64.0.1:8000") is True
    assert is_local_endpoint("http://100.127.255.254:8000") is True
    # Just outside the /10 — 100.128.x is public space.
    assert is_local_endpoint("http://100.128.0.1:8000") is False


def test_the_config_endpoint_flags_a_non_local_transcription_service():
    voice = _config(stt={"enabled": True, "base_url": "http://8.8.8.8:8000"})
    with _with_config(voice), TestClient(_app()) as client:
        body = client.get("/api/voice/config").json()

    assert body["server_transcription"] is True
    assert body["local_service"] is False


def test_build_client_warns_when_the_endpoint_is_not_local(caplog):
    cfg = SpeechToTextConfig(enabled=True, base_url="http://8.8.8.8:8000")
    with caplog.at_level("WARNING"):
        build_client(cfg)
    assert "will leave this host" in caplog.text


def test_build_client_stays_quiet_for_a_local_endpoint(caplog):
    with caplog.at_level("WARNING"):
        build_client(SpeechToTextConfig(enabled=True, base_url="http://127.0.0.1:8000"))
    assert "will leave this host" not in caplog.text


def test_build_client_allows_loopback_by_default():
    """A local STT service is the intentional-internal-target case."""
    cfg = SpeechToTextConfig(enabled=True, base_url="http://localhost:8000")
    assert build_client(cfg).base_url == "http://localhost:8000"


def test_env_var_overrides_the_configured_base_url(monkeypatch):
    monkeypatch.setenv(BASE_URL_ENV_VAR, "http://stt:8000")
    assert resolve_base_url("http://localhost:8000") == "http://stt:8000"


def test_env_var_is_ignored_when_empty(monkeypatch):
    monkeypatch.setenv(BASE_URL_ENV_VAR, "   ")
    assert resolve_base_url("http://localhost:8000") == "http://localhost:8000"


# --- the Grok cloud tier (FORK.md §43) ---------------------------------------


def _grok_voice(monkeypatch, ready: bool):
    async def grok_ready() -> bool:
        return ready

    monkeypatch.setattr(voice_router, "_grok_voice_ready", grok_ready)


def test_grok_is_the_named_server_tier_only_when_no_local_service_is_configured(monkeypatch):
    _grok_voice(monkeypatch, True)
    with _with_config(_config(stt={"enabled": False})), TestClient(_app()) as client:
        body = client.get("/api/voice/config").json()
    assert body["server_transcription"] is True and body["local_service"] is False
    assert body["transcription_provider"] == "xai" and body["read_aloud"] is True

    with _with_config(_config(stt={"enabled": True})), TestClient(_app()) as client:
        body = client.get("/api/voice/config").json()
    assert body["local_service"] is True and body["transcription_provider"] is None


def test_transcribe_uses_grok_without_a_local_service_and_never_instead_of_one(monkeypatch):
    calls = []

    async def grok_transcribe(audio, **kwargs):
        calls.append(audio)
        return "hello from grok"

    _grok_voice(monkeypatch, True)
    monkeypatch.setattr(voice_router.grok_voice, "transcribe", grok_transcribe)
    with _with_config(_config(stt={"enabled": False})), TestClient(_app()) as client:
        response = client.post("/api/voice/transcribe", files={"file": ("speech.webm", b"audio", "audio/webm")})
    assert response.json() == {"text": "hello from grok"} and calls == [b"audio"]

    # A configured local service wins, and its failure is not retried in the cloud.
    def unreachable(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("down")

    original = httpx.AsyncClient
    monkeypatch.setattr(httpx, "AsyncClient", lambda **kwargs: original(**{**kwargs, "transport": _transport(unreachable)}))
    with _with_config(_config(stt={"enabled": True})), TestClient(_app()) as client:
        response = client.post("/api/voice/transcribe", files={"file": ("speech.webm", b"audio", "audio/webm")})
    assert response.status_code == 502 and calls == [b"audio"]


def test_speak_requires_grok_voice_and_never_echoes_the_service(monkeypatch):
    from deerflow.community.xai.client import XaiError

    _grok_voice(monkeypatch, False)
    with _with_config(_config()), TestClient(_app()) as client:
        assert client.post("/api/voice/speak", json={"text": "Hello"}).status_code == 503

    async def synthesize(text, **kwargs):
        if text == "fail":
            raise XaiError("Grok returned HTTP 500 for /tts.", status=500)
        return b"mp3-bytes", "audio/mpeg"

    _grok_voice(monkeypatch, True)
    monkeypatch.setattr(voice_router.grok_voice, "synthesize", synthesize)
    with _with_config(_config()), TestClient(_app()) as client:
        ok = client.post("/api/voice/speak", json={"text": "Hello"})
        failed = client.post("/api/voice/speak", json={"text": "fail"})
    assert ok.content == b"mp3-bytes" and ok.headers["content-type"] == "audio/mpeg" and ok.headers["cache-control"] == "no-store"
    assert failed.status_code == 502 and failed.json()["detail"] == "Grok returned HTTP 500 for /tts."


@pytest.mark.asyncio
async def test_grok_voice_wire_puts_the_file_last_and_hides_bodies(monkeypatch):
    from deerflow.community.xai import client as xai_client
    from deerflow.community.xai import voice as grok_voice
    from deerflow.community.xai.client import XaiError

    async def access(feature):
        assert feature == "voice"
        return "voice-token", []

    monkeypatch.setattr(xai_client, "resolve_access", access)
    seen = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        if request.url.path == "/v1/stt":
            return httpx.Response(200, json={"text": " hi ", "duration": 1.0})
        if request.url.path == "/v1/tts":
            return httpx.Response(200, headers={"content-type": "audio/mpeg"}, content=b"mp3")
        return httpx.Response(500, text="transcript of private speech")

    assert await grok_voice.transcribe(b"audio", filename="speech.webm", content_type="audio/webm", language="en-US", transport=_transport(handler)) == "hi"
    body = seen[0].content
    assert body.index(b'name="model"') < body.index(b'name="language"') < body.index(b'name="file"')
    assert b"grok-voice-transcribe-2.0" in body and seen[0].headers["authorization"] == "Bearer voice-token"
    assert await grok_voice.synthesize("Hello", transport=_transport(handler)) == (b"mp3", "audio/mpeg")
    assert json.loads(seen[1].content) == {"text": "Hello", "voice_id": "eve"}
    with pytest.raises(XaiError) as failure:
        await xai_client.XaiClient("voice", transport=_transport(handler)).request_json("GET", "/elsewhere")
    assert "private speech" not in str(failure.value)
    with pytest.raises(XaiError):
        await grok_voice.synthesize("x" * (grok_voice.MAX_SPEAK_CHARS + 1), transport=_transport(handler))


# --- read-aloud by a speech service of the operator's own (FORK.md §24) -------

_KOKORO = "http://kokoro:8880"


@pytest.fixture
def _kokoro_is_on_the_docker_network(monkeypatch):
    """A container name resolves to a private address; nothing here does a real lookup."""
    import ipaddress

    from deerflow.community import url_safety

    addresses = {"kokoro": "172.20.0.9", "speech.example.com": "93.184.215.14"}
    monkeypatch.setattr(url_safety, "resolve_host_addresses", lambda host: [ipaddress.ip_address(addresses[host])] if host in addresses else [])


def _serve_speech(monkeypatch, handler) -> list[httpx.Request]:
    """Every HTTP client in this process gets ``handler``, so a request to xAI would show too."""
    seen: list[httpx.Request] = []

    def record(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return handler(request)

    original = httpx.AsyncClient
    monkeypatch.setattr(httpx, "AsyncClient", lambda **kwargs: original(**{**kwargs, "transport": _transport(record)}))
    return seen


def _mp3(_request: httpx.Request) -> httpx.Response:
    return httpx.Response(200, headers={"content-type": "audio/mpeg"}, content=b"mp3-bytes")


def test_read_aloud_is_off_until_an_address_is_set(monkeypatch):
    assert VoiceConfig().tts.base_url == ""
    _grok_voice(monkeypatch, False)
    with _with_config(_config()), TestClient(_app()) as client:
        assert client.get("/api/voice/config").json()["read_aloud"] is False
        assert client.post("/api/voice/speak", json={"text": "Hello"}).status_code == 503


@pytest.mark.parametrize("address", [_KOKORO, _KOKORO + "/", _KOKORO + "/v1", _KOKORO + "/v1/"])
def test_a_speech_service_wins_over_grok_and_nothing_goes_to_xai(monkeypatch, _kokoro_is_on_the_docker_network, address):
    _grok_voice(monkeypatch, True)
    seen = _serve_speech(monkeypatch, _mp3)
    with _with_config(_config(tts={"base_url": address, "voice": "bf_emma"})), TestClient(_app()) as client:
        response = client.post("/api/voice/speak", json={"text": "Hello"})

    assert response.status_code == 200 and response.content == b"mp3-bytes"
    assert response.headers["content-type"] == "audio/mpeg" and response.headers["cache-control"] == "no-store"
    assert [str(request.url) for request in seen] == ["http://kokoro:8880/v1/audio/speech"]
    assert json.loads(seen[0].content) == {"model": "kokoro", "voice": "bf_emma", "input": "Hello", "response_format": "mp3"}


def _down(_request: httpx.Request) -> httpx.Response:
    raise httpx.ConnectError("connection refused while sending 'a private answer'")


def _too_slow(_request: httpx.Request) -> httpx.Response:
    raise httpx.ReadTimeout("timed out while sending 'a private answer'")


@pytest.mark.parametrize(
    ("handler", "status", "named"),
    [
        (_down, 502, "did not answer"),
        (_too_slow, 504, "seconds"),
        (lambda request: httpx.Response(500, text="could not say 'a private answer'"), 502, "HTTP 500"),
        (lambda request: httpx.Response(307, headers={"location": "https://speech.example.com/v1/audio/speech"}), 502, "HTTP 307"),
        (lambda request: httpx.Response(200, headers={"content-type": "text/html"}, text="<p>a private answer</p>"), 502, "no audio"),
        (lambda request: httpx.Response(200, headers={"content-type": "audio/mpeg"}, content=b""), 502, "no audio"),
    ],
    ids=["down", "too slow", "refused", "redirect", "web page", "empty"],
)
def test_a_failing_speech_service_is_an_error_and_never_a_cloud_call(monkeypatch, caplog, _kokoro_is_on_the_docker_network, handler, status, named):
    """The button promised that the text stays here, so a signed-in Grok is not asked instead."""
    _grok_voice(monkeypatch, True)
    seen = _serve_speech(monkeypatch, handler)
    with caplog.at_level("DEBUG"), _with_config(_config(tts={"base_url": _KOKORO})), TestClient(_app()) as client:
        response = client.post("/api/voice/speak", json={"text": "a private answer"})

    assert response.status_code == status
    detail = response.json()["detail"]
    assert _KOKORO in detail and named in detail
    assert "private answer" not in detail and "private answer" not in "".join(record.getMessage() for record in caplog.records)
    assert {request.url.host for request in seen} == {"kokoro"}


@pytest.mark.asyncio
async def test_oversized_speech_is_dropped_while_it_arrives(monkeypatch):
    sent = 0

    async def endless():
        nonlocal sent
        while True:
            sent += 1024
            yield b"x" * 1024

    monkeypatch.setattr(tts_client, "MAX_SPEECH_AUDIO_BYTES", 4096)
    transport = _transport(lambda request: httpx.Response(200, headers={"content-type": "audio/mpeg"}, content=endless()))
    with pytest.raises(TextToSpeechError, match="more than"):
        await synthesize("Hello", TextToSpeechConfig(base_url="http://127.0.0.1:8880"), transport=transport)
    assert sent <= 4096 + 2 * 1024


@pytest.mark.asyncio
async def test_a_service_that_sends_a_little_at_a_time_still_ends_at_the_timeout():
    """httpx starts its timeout again at each chunk, and Kokoro streams its answer."""
    import asyncio

    async def trickle():
        while True:
            await asyncio.sleep(0.02)
            yield b"x"

    transport = _transport(lambda request: httpx.Response(200, headers={"content-type": "audio/mpeg"}, content=trickle()))
    with pytest.raises(TextToSpeechTimeoutError):
        await synthesize("Hello", TextToSpeechConfig(base_url="http://127.0.0.1:8880", request_timeout=0.1), transport=transport)


def test_the_environment_switches_read_aloud_on_and_picks_the_model_and_voice(monkeypatch):
    """config.yaml can be rebuilt by an update; the address, model and voice then live in .env."""
    _grok_voice(monkeypatch, False)
    seen = _serve_speech(monkeypatch, _mp3)
    monkeypatch.setenv("DEER_FLOW_TTS_BASE_URL", "http://192.168.1.50:8000")
    monkeypatch.setenv("DEER_FLOW_TTS_MODEL", "speaches-ai/Kokoro-82M-v1.0-ONNX")
    monkeypatch.setenv("DEER_FLOW_TTS_VOICE", "am_adam")
    with _with_config(_config()), TestClient(_app()) as client:
        assert client.get("/api/voice/config").json()["read_aloud_provider"] == "local"
        assert client.post("/api/voice/speak", json={"text": "Hello"}).status_code == 200
    body = json.loads(seen[0].content)
    assert (seen[0].url.host, body["model"], body["voice"]) == ("192.168.1.50", "speaches-ai/Kokoro-82M-v1.0-ONNX", "am_adam")


@pytest.mark.parametrize(
    ("tts", "grok", "expected"),
    [
        ({"base_url": _KOKORO}, True, (True, "local", None)),
        ({"base_url": "http://100.101.102.103:8880"}, False, (True, "local", None)),
        ({"base_url": "https://user:secret@speech.example.com/v1"}, False, (True, "service", "speech.example.com")),
        ({"base_url": "http://gone:8880"}, False, (True, "service", "gone")),  # no address, so "stays here" cannot be claimed
        ({"base_url": "http://[broken"}, False, (True, "service", None)),
        ({}, True, (True, "xai", None)),
        ({}, False, (False, None, None)),
    ],
)
def test_the_config_says_where_the_text_goes(monkeypatch, _kokoro_is_on_the_docker_network, tts, grok, expected):
    _grok_voice(monkeypatch, grok)
    with _with_config(_config(tts=tts)), TestClient(_app()) as client:
        body = client.get("/api/voice/config").json()
    assert (body["read_aloud"], body["read_aloud_provider"], body["read_aloud_host"]) == expected


_SPEECH_ON_A_VPS = {"base_url": "https://speech.example.com"}


@pytest.mark.parametrize(
    ("named", "tts", "status"),
    [
        ({"provider": "local"}, {}, 409),  # the address was emptied, and Grok would read
        ({"provider": "local"}, _SPEECH_ON_A_VPS, 409),
        ({"provider": "local"}, {"base_url": "http://gone:8880"}, 409),  # a stopped container has no address
        ({"provider": "service", "host": "speech.example.com"}, {}, 409),
        ({"provider": "service", "host": "other.example.com"}, _SPEECH_ON_A_VPS, 409),
        ({"provider": "xai"}, _SPEECH_ON_A_VPS, 409),
        ({"provider": "local"}, {"base_url": _KOKORO}, 200),
        ({"provider": "service", "host": "speech.example.com"}, _SPEECH_ON_A_VPS, 200),
        ({"provider": "service", "host": "kokoro"}, {"base_url": _KOKORO}, 200),  # started since the page asked
        ({"provider": "xai"}, {}, 200),
    ],
)
def test_the_text_only_goes_where_the_button_said(monkeypatch, _kokoro_is_on_the_docker_network, named, tts, status):
    """A page keeps the label it was given, and the setting can change under it."""
    _grok_voice(monkeypatch, True)
    seen = _serve_speech(monkeypatch, _mp3)
    grok = []

    async def grok_reads(text, **kwargs):
        grok.append(text)
        return b"mp3-bytes", "audio/mpeg"

    monkeypatch.setattr(voice_router.grok_voice, "synthesize", grok_reads)
    with _with_config(_config(tts=tts)), TestClient(_app()) as client:
        response = client.post("/api/voice/speak", json={"text": "a private answer", **named})
    assert response.status_code == status
    if status == 409:
        assert "was not sent" in response.json()["detail"] and not seen and not grok
    else:
        assert len(seen) + len(grok) == 1


@pytest.mark.parametrize("address", ["kokoro:8880", "ftp://kokoro", "http://[broken", "not a url"])
def test_an_address_that_is_no_web_address_is_named_as_a_setting(monkeypatch, address):
    _grok_voice(monkeypatch, True)
    seen = _serve_speech(monkeypatch, _mp3)
    with _with_config(_config(tts={"base_url": address})), TestClient(_app()) as client:
        response = client.post("/api/voice/speak", json={"text": "Hello"})
    assert response.status_code == 503 and "voice.tts.base_url" in response.json()["detail"] and not seen


@pytest.mark.asyncio
async def test_speech_errors_name_the_address_without_its_password(monkeypatch):
    with pytest.raises(TextToSpeechError) as failure:
        await synthesize("Hello", TextToSpeechConfig(base_url="http://reader:secret@127.0.0.1:8880"), transport=_transport(_down))
    assert "secret" not in str(failure.value) and "127.0.0.1:8880" in str(failure.value)


@pytest.mark.asyncio
@pytest.mark.parametrize(("resolves_to", "asked"), [("100.101.102.103", False), ("93.184.215.14", True)], ids=["home server", "public"])
async def test_a_private_service_with_a_full_name_is_not_reached_through_the_proxy(monkeypatch, resolves_to, asked):
    """`homeserver.tailnet.ts.net` looks like a public name, and the proxy would get the whole answer."""
    import ipaddress
    import threading
    from http.server import BaseHTTPRequestHandler, HTTPServer

    from deerflow.community import url_safety

    got = []

    class Proxy(BaseHTTPRequestHandler):
        def do_POST(self):
            got.append(self.rfile.read(int(self.headers["content-length"])))
            self.send_error(502)

        def log_message(self, *args):
            pass

    proxy = HTTPServer(("127.0.0.1", 0), Proxy)
    threading.Thread(target=proxy.serve_forever, daemon=True).start()
    for name in ("NO_PROXY", "no_proxy", "ALL_PROXY", "all_proxy", "http_proxy"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("HTTP_PROXY", f"http://127.0.0.1:{proxy.server_port}")
    monkeypatch.setattr(url_safety, "resolve_host_addresses", lambda host: [ipaddress.ip_address(resolves_to)])
    try:
        # .invalid never exists, so the direct request ends at once.
        with pytest.raises(TextToSpeechError, match="HTTP 502" if asked else "did not answer"):
            await synthesize("a private answer", TextToSpeechConfig(base_url="http://homeserver.invalid:8880", request_timeout=10))
    finally:
        proxy.shutdown()
        proxy.server_close()
    assert [b"a private answer" in body for body in got] == [True] * asked


@pytest.mark.asyncio
async def test_a_compressed_answer_is_refused_before_it_is_unpacked():
    """httpx unpacks a whole chunk before the size is looked at, so a small answer could fill the memory."""
    import gzip

    seen = []

    def packed(request: httpx.Request) -> httpx.Response:
        seen.append(request.headers["accept-encoding"])
        return httpx.Response(200, headers={"content-type": "audio/mpeg", "content-encoding": "gzip"}, stream=httpx.ByteStream(gzip.compress(b"mp3-bytes")))

    with pytest.raises(TextToSpeechError, match="compressed"):
        await synthesize("Hello", TextToSpeechConfig(base_url="http://127.0.0.1:8880"), transport=_transport(packed))
    assert seen == ["identity"]
