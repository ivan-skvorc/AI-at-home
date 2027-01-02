"""Speech against services of the operator's own: dictation and read-aloud (fork feature)."""

from deerflow.community.speech.stt_client import (
    SpeechToTextClient,
    SpeechToTextError,
    SpeechToTextUnavailableError,
    build_client,
    is_local_endpoint,
    resolve_base_url,
)
from deerflow.community.speech.tts_client import (
    TextToSpeechConfigError,
    TextToSpeechError,
    TextToSpeechTimeoutError,
    resolve_tts_base_url,
    synthesize,
)

__all__ = [
    "SpeechToTextClient",
    "SpeechToTextError",
    "SpeechToTextUnavailableError",
    "TextToSpeechConfigError",
    "TextToSpeechError",
    "TextToSpeechTimeoutError",
    "build_client",
    "is_local_endpoint",
    "resolve_base_url",
    "resolve_tts_base_url",
    "synthesize",
]
