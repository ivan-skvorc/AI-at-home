"""Client for a speech service of the operator's own: an answer's text in, audio out.

One call, ``POST /v1/audio/speech`` in the OpenAI shape, which Kokoro-FastAPI
and speaches both speak, so no engine is named in the code.

The button that leads here says that the text stays on the operator's server.
Three things keep that true: an address that is set is the only one asked (the
Gateway never tries Grok instead), redirects are not followed, and a service on
the private network is not reached through the proxy of the environment. What
counts as private is ``is_local_endpoint``, which also decides the button's label.

Errors name the address and the status, never the service's answer or the text:
what is read aloud is the user's conversation (see AGENTS.md).
"""

from __future__ import annotations

import asyncio
import os
from typing import TYPE_CHECKING
from urllib.parse import urlsplit, urlunsplit

import httpx

from deerflow.community.speech.stt_client import is_local_endpoint
from deerflow.utils.http_policy import control_plane_trust_env

if TYPE_CHECKING:
    from deerflow.config.voice_config import TextToSpeechConfig

# Each wins over its key under `voice.tts`. An update can rebuild config.yaml
# from the example, and then .env is where these three settings last.
TTS_BASE_URL_ENV_VAR = "DEER_FLOW_TTS_BASE_URL"
TTS_MODEL_ENV_VAR = "DEER_FLOW_TTS_MODEL"
TTS_VOICE_ENV_VAR = "DEER_FLOW_TTS_VOICE"

# The longest text one request may hold is about a quarter of an hour of speech,
# 15 MB as MP3. Beyond this the service is not sending an answer read aloud.
MAX_SPEECH_AUDIO_BYTES = 32 * 1024 * 1024
# A service that is switched off is noticed at once, however long a text may take.
_CONNECT_TIMEOUT_SECONDS = 10.0


class TextToSpeechError(RuntimeError):
    """Read-aloud failed in a way the caller should be told about."""


class TextToSpeechConfigError(TextToSpeechError):
    """The configured address cannot be used at all."""


class TextToSpeechTimeoutError(TextToSpeechError):
    """The service did not finish in time."""


def resolve_tts_base_url(config: TextToSpeechConfig) -> str:
    """The speech service's address; empty means that there is none."""
    return os.getenv(TTS_BASE_URL_ENV_VAR, "").strip() or config.base_url.strip()


def _address(base_url: str) -> str:
    """The root of the service, without the ``/v1`` that some write after it."""
    from deerflow.community.url_safety import validate_public_http_url

    problem = validate_public_http_url(base_url, allow_private_addresses=True, action="reach")
    if problem or not urlsplit(base_url).hostname:
        raise TextToSpeechConfigError("The address of the speech service is not an http:// or https:// address (voice.tts.base_url, or DEER_FLOW_TTS_BASE_URL in .env).")
    return base_url.rstrip("/").removesuffix("/v1")


def _without_password(address: str) -> str:
    parts = urlsplit(address)
    return urlunsplit(parts._replace(netloc=parts.netloc.rpartition("@")[2]))


async def synthesize(text: str, config: TextToSpeechConfig, *, transport: httpx.AsyncBaseTransport | None = None) -> tuple[bytes, str]:
    """Speak *text* on the configured service. Returns the audio and its media type."""
    address = _address(resolve_tts_base_url(config))
    named = f"The speech service at {_without_password(address)}"
    payload = {
        "model": os.getenv(TTS_MODEL_ENV_VAR, "").strip() or config.model,
        "voice": os.getenv(TTS_VOICE_ENV_VAR, "").strip() or config.voice,
        "input": text,
        "response_format": "mp3",
    }
    timeout = httpx.Timeout(config.request_timeout, connect=min(_CONNECT_TIMEOUT_SECONDS, config.request_timeout))
    # By the looked-up address and not by the name alone: a home server can be called homeserver.tailnet.ts.net.
    use_proxy = control_plane_trust_env(address) and not await asyncio.to_thread(is_local_endpoint, address)
    try:
        # httpx counts from the last chunk, and these services send the audio while they make it.
        async with (
            asyncio.timeout(config.request_timeout),
            httpx.AsyncClient(timeout=timeout, trust_env=use_proxy, transport=transport) as client,
            client.stream("POST", f"{address}/v1/audio/speech", json=payload, headers={"Accept-Encoding": "identity"}) as response,
        ):
            if response.status_code != 200:
                raise TextToSpeechError(f"{named} returned HTTP {response.status_code}.")
            media_type = response.headers.get("content-type", "").split(";")[0].strip().lower()
            if not media_type.startswith("audio/"):
                raise TextToSpeechError(f"{named} returned no audio.")
            # httpx unpacks a whole network chunk before the size below is looked at, and 48 KB can hold gigabytes.
            if response.headers.get("content-encoding", "identity").strip().lower() != "identity":
                raise TextToSpeechError(f"{named} sent compressed audio, which was not asked for.")
            audio = bytearray()
            async for chunk in response.aiter_bytes():
                audio += chunk
                if len(audio) > MAX_SPEECH_AUDIO_BYTES:
                    raise TextToSpeechError(f"{named} sent more than {MAX_SPEECH_AUDIO_BYTES} bytes of audio.")
    except httpx.ConnectTimeout:
        raise TextToSpeechTimeoutError(f"{named} did not answer within {timeout.connect:g} seconds.") from None
    except (TimeoutError, httpx.TimeoutException):
        raise TextToSpeechTimeoutError(f"{named} did not finish within {config.request_timeout:g} seconds.") from None
    except httpx.HTTPError as exc:
        # The class only: on some transports the exception's own text holds the request.
        raise TextToSpeechError(f"{named} did not answer ({type(exc).__name__}).") from None
    if not audio:
        raise TextToSpeechError(f"{named} returned no audio.")
    return bytes(audio), media_type
