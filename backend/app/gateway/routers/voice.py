"""Voice: capability reporting, server-side transcription and read-aloud (fork feature).

The split between the first two routes is the feature.

``GET /api/voice/config`` tells the browser which tiers this install permits, so
the composer can decide *before* it opens a microphone. The browser can see for
itself whether it does on-device recognition, but only the server knows whether
a local transcription service is configured and whether the cloud tier is
allowed at all.

``POST /api/voice/transcribe`` is the second tier: recorded audio in, transcript
out, transcribed by a service on this machine. It exists so that a browser
without on-device recognition still does not have to send its audio to Google.
When no local service is configured and the operator switched the Grok
``voice`` feature on, the same route transcribes through xAI instead, and the
config response says so (``local_service: false``, ``transcription_provider:
"xai"``) so the composer can name the destination. A configured local service
always wins, and its failures are never retried against the cloud.

``POST /api/voice/speak`` is read-aloud: an answer's text in, speech out. A
speech service of the operator's own (``voice.tts``, FORK.md §24) is the only one
asked once its address is set. Without one, Grok reads while its ``voice`` feature
is on (FORK.md §43). ``read_aloud_provider`` in the config response says which, so
the button can name where the text goes. The request repeats what the button
named, because the setting can change while a page stays open.

The audio is streamed to a bounded in-memory buffer and forwarded; it is never
written to disk and never logged. A transcript is speech, and speech that lands
in a log file outlives the conversation it belonged to.
"""

from __future__ import annotations

import asyncio
import logging
from typing import Literal
from urllib.parse import urlsplit

from fastapi import APIRouter, File, HTTPException, Response, UploadFile
from pydantic import BaseModel, Field

from deerflow.community.speech import (
    SpeechToTextError,
    SpeechToTextUnavailableError,
    TextToSpeechConfigError,
    TextToSpeechError,
    TextToSpeechTimeoutError,
    build_client,
    is_local_endpoint,
    resolve_base_url,
    resolve_tts_base_url,
    synthesize,
)
from deerflow.community.xai import voice as grok_voice
from deerflow.community.xai.client import XaiError
from deerflow.config import get_app_config

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/voice", tags=["voice"])

# Read in chunks rather than calling `.read()` unbounded: the cap has to be
# enforced while consuming the stream, not after a client already made the
# process hold an arbitrary body in memory.
_CHUNK_BYTES = 64 * 1024


ReadAloudProvider = Literal["local", "service", "xai"]


class VoiceConfigResponse(BaseModel):
    """Which voice-input tiers this install permits."""

    prefer_on_device: bool = Field(description="Ask the browser to recognize speech on-device when it can.")
    server_transcription: bool = Field(description="Whether POST /api/voice/transcribe is backed by a configured local service.")
    allow_cloud_fallback: bool = Field(description="Whether the browser's cloud recognition may be used as a last resort. False means voice reports itself unavailable instead.")
    local_service: bool = Field(
        default=True, description="Whether the configured transcription endpoint resolves to this machine or its private network. False means the server tier still sends audio off this host, and the composer says so."
    )
    transcription_provider: str | None = Field(default=None, description="'xai' when the server tier is Grok's cloud transcription on the connected Grok subscription; null for an operator-configured service.")
    read_aloud: bool = Field(default=False, description="Whether POST /api/voice/speak reads answers aloud.")
    read_aloud_provider: ReadAloudProvider | None = Field(
        default=None, description="Where the text goes: 'local' is a service on this machine or its private network, 'service' one that is not, 'xai' Grok on the connected subscription. Null when read-aloud is off."
    )
    read_aloud_host: str | None = Field(default=None, description="The host that gets the text when read_aloud_provider is 'service'.")
    read_aloud_max_chars: int = Field(default=grok_voice.MAX_SPEAK_CHARS, description="Longest text one read-aloud request accepts.")


class SpeakRequest(BaseModel):
    text: str = Field(min_length=1, max_length=grok_voice.MAX_SPEAK_CHARS, description="Plain text to read aloud.")
    provider: ReadAloudProvider | None = Field(default=None, description="The read_aloud_provider the button named. The text is not sent when it would go somewhere else by now. Left out by a caller that named nothing to anybody.")
    host: str | None = Field(default=None, description="The read_aloud_host the button named.")


class TranscriptionResponse(BaseModel):
    text: str = Field(description="The recognized transcript. Empty when the service heard nothing.")


@router.get("/config", response_model=VoiceConfigResponse)
async def get_voice_config() -> VoiceConfigResponse:
    """Report the permitted tiers so the composer can pick one up front."""
    voice = get_app_config().voice
    grok = await _grok_voice_ready()
    speech_url = resolve_tts_base_url(voice.tts)
    speaker, speaker_host = await asyncio.to_thread(_speech_destination, speech_url) if speech_url else ("xai" if grok else None, None)
    local_service = True
    provider = None
    if voice.stt.enabled:
        local_service = await asyncio.to_thread(is_local_endpoint, resolve_base_url(voice.stt.base_url))
    elif grok:
        local_service, provider = False, "xai"
    return VoiceConfigResponse(
        prefer_on_device=voice.prefer_on_device,
        server_transcription=voice.stt.enabled or grok,
        allow_cloud_fallback=voice.allow_cloud_fallback,
        local_service=local_service,
        transcription_provider=provider,
        read_aloud=speaker is not None,
        read_aloud_provider=speaker,
        read_aloud_host=speaker_host if speaker == "service" else None,
    )


def _speech_destination(base_url: str) -> tuple[ReadAloudProvider, str | None]:
    """Whether the text stays on the private network, and the host it goes to. Looks the name up, so call it in a thread."""
    try:
        return "local" if is_local_endpoint(base_url) else "service", urlsplit(base_url).hostname
    except ValueError:  # not an address at all; a click on the button says so
        return "service", None


def _require_the_named_destination(body: SpeakRequest, provider: ReadAloudProvider, host: str | None) -> None:
    """Refuse to send the text anywhere but where the button said it goes.

    A service that was named by its host may have turned out to be a local one
    since: its name can only be looked up while its container runs.
    """
    if body.provider is None:
        return
    if body.provider == "service":
        as_named = provider != "xai" and host == body.host
    else:
        as_named = provider == body.provider
    if as_named:
        return
    if body.provider == "local" and provider == "service":
        raise HTTPException(status_code=409, detail=f"The text was not sent: the speech service at {host} cannot be found on your own network. It may be stopped.")
    raise HTTPException(status_code=409, detail="The text was not sent: the read-aloud setting has changed, and the text would go somewhere else than the button said. Look at the button again, or reload the page.")


async def _grok_voice_ready() -> bool:
    """Whether the operator switched Grok voice on; storage problems read as off."""
    from deerflow.models.subscriptions import SubscriptionError, grok_feature_ready

    try:
        return await asyncio.to_thread(grok_feature_ready, "voice")
    except SubscriptionError:
        logger.warning("voice: subscription storage is unavailable; Grok voice is off")
        return False


@router.post("/transcribe", response_model=TranscriptionResponse)
async def transcribe(file: UploadFile = File(...)) -> TranscriptionResponse:
    """Transcribe recorded audio on this machine.

    A 503 here means "not configured", which the composer treats as "fall back
    to the next tier". A 413 means the recording was too long. Both are
    deliberately distinguishable from a 502, which means the configured service
    exists but did not answer.
    """
    voice = get_app_config().voice
    if not voice.stt.enabled:
        if not await _grok_voice_ready():
            raise HTTPException(status_code=503, detail="Server-side transcription is not enabled. Set voice.stt.enabled: true and point voice.stt.base_url at a local transcription service.")
        audio = await _read_bounded(file, voice.stt.max_audio_bytes)
        try:
            text = await grok_voice.transcribe(audio, filename=file.filename or "speech.webm", content_type=file.content_type or "audio/webm", language=voice.stt.language)
        except XaiError as exc:
            logger.warning("voice: Grok transcription failed (HTTP %s)", exc.status)
            raise HTTPException(status_code=502, detail=str(exc)) from None
        return TranscriptionResponse(text=text)

    audio = await _read_bounded(file, voice.stt.max_audio_bytes)

    try:
        client = build_client(voice.stt)
    except SpeechToTextError as exc:
        # A misconfigured endpoint is an operator problem, not a transient one.
        logger.warning("voice: speech-to-text endpoint rejected: %s", exc)
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    try:
        text = await client.transcribe(audio, filename=file.filename or "speech.webm", content_type=file.content_type or "audio/webm")
    except SpeechToTextUnavailableError as exc:
        logger.warning("voice: speech-to-text service unreachable: %s", exc)
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except SpeechToTextError as exc:
        logger.warning("voice: transcription failed: %s", exc)
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    return TranscriptionResponse(text=text)


@router.post("/speak", response_class=Response, responses={200: {"content": {"audio/mpeg": {}}}})
async def speak(body: SpeakRequest) -> Response:
    """Read text aloud through ``voice.tts``, or through Grok when that is not set.

    503 means that nothing is set up (or that the address is no address); 502 and
    504 mean that the service failed or ran out of time. A failure of the
    operator's own service is not retried at Grok, because the button said that
    the text stays there. 409 means that the text would go somewhere else than
    the button said, so nothing was sent. The text is never logged, and errors
    never echo it or the service's body.
    """
    voice = get_app_config().voice
    if speech_url := resolve_tts_base_url(voice.tts):
        _require_the_named_destination(body, *await asyncio.to_thread(_speech_destination, speech_url))
        try:
            audio, media_type = await synthesize(body.text, voice.tts)
        except TextToSpeechError as exc:
            logger.warning("voice: read-aloud failed: %s", exc)
            status = 503 if isinstance(exc, TextToSpeechConfigError) else 504 if isinstance(exc, TextToSpeechTimeoutError) else 502
            raise HTTPException(status_code=status, detail=str(exc)) from None
        return Response(content=audio, media_type=media_type, headers={"Cache-Control": "no-store"})
    if not await _grok_voice_ready():
        raise HTTPException(status_code=503, detail="Read-aloud needs a speech service (voice.tts.base_url) or the Grok voice feature switched on in Settings → Models → Subscriptions.")
    _require_the_named_destination(body, "xai", None)
    try:
        audio, media_type = await grok_voice.synthesize(body.text, language=voice.stt.language)
    except XaiError as exc:
        logger.warning("voice: Grok read-aloud failed (HTTP %s)", exc.status)
        raise HTTPException(status_code=502, detail=str(exc)) from None
    return Response(content=audio, media_type=media_type, headers={"Cache-Control": "no-store"})


async def _read_bounded(file: UploadFile, limit: int) -> bytes:
    """Read the upload, refusing anything past ``limit`` while still reading."""
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await file.read(_CHUNK_BYTES)
        if not chunk:
            break
        total += len(chunk)
        if total > limit:
            raise HTTPException(status_code=413, detail=f"The recording is larger than the configured limit of {limit} bytes (voice.stt.max_audio_bytes).")
        chunks.append(chunk)
    if total == 0:
        raise HTTPException(status_code=400, detail="No audio was uploaded.")
    return b"".join(chunks)
