"""Fork feature. The local Ollama daemon's settings, read at runtime.

`make setup` writes the top-level `ollama:` block and
`scripts/sync-ollama-models.py` sizes every local model's `num_ctx` against it,
but until the subagent residency gate nothing in the *running* Gateway read it
back: the numbers described the GPU at sync time and were never consulted at
dispatch time. `deerflow/subagents/local_residency.py` is the first runtime
reader, which is why the section is typed here instead of being left to
``AppConfig``'s ``extra="allow"``.

Every field is optional and every default is the "nothing configured" answer, so
a deployment with no GPU (or no `ollama:` block at all) parses to a config that
turns the gate off rather than to a validation error.

Settings → Models can also store the GPU memory (``ollama_vram_gb`` in
``runtime_settings.json`` under the DeerFlow home). It lives outside
``config.yaml`` on purpose: a config upgrade or the launch sync can never
rewrite it, and it wins over ``ollama.vram_gb`` while it is set. The sync reads
the same key; :func:`effective_vram_gb` is the runtime's reader.

With neither set, the launch sync detects the card. A Gateway in a container
cannot: it sees no card, and not that the daemon runs on the same PC. So the sync
leaves what it found in ``ollama-gpu.json`` beside ``runtime_settings.json``, and
:func:`sizing_vram_gb` reads it, for what the Gateway says about a model's size
only. Behavior at runtime stays off until the memory is configured. Where it found
the daemon is in ``ollama-daemon.json`` (:func:`last_daemon_address`).
"""

import logging
import math
import os
import re
from typing import Any, Literal
from urllib.parse import urlsplit

from pydantic import BaseModel, ConfigDict, Field, field_validator

from deerflow.config.json_file_store import JsonFileStore
from deerflow.config.runtime_settings import get_runtime_setting, set_runtime_setting

logger = logging.getLogger(__name__)

#: Key in ``runtime_settings.json``. ``scripts/sync-ollama-models.py`` names it too.
VRAM_GB_SETTING_KEY = "ollama_vram_gb"
#: What the last launch sync detected; ``scripts/sync-ollama-models.py`` names it too.
DETECTED_GPU_FILENAME = "ollama-gpu.json"
#: Where that sync last found a daemon; the script names it too.
LAST_DAEMON_FILENAME = "ollama-daemon.json"
_sync_notes = JsonFileStore("ollama_sync_notes")
#: Upper bound on a saved value: a typo, not a card, beyond this.
MAX_VRAM_GB = 1024.0

#: Where `ollama pull` looks when a name has no host.
DEFAULT_REGISTRY = "registry.ollama.ai"
_REGISTRY_HOST = re.compile(r"[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*(?::[0-9]{1,5})?")

#: Wins over ``ollama.training_signal``: an update can rebuild ``config.yaml``, and ``.env`` stays.
TRAINING_SIGNAL_ENV_VAR = "DEER_FLOW_TRAINING_SIGNAL"

KV_CACHE_BYTES_PER_ELEMENT: dict[str, float] = {"f16": 2.0, "q8_0": 34 / 32, "q4_0": 18 / 32}


class OllamaConfig(BaseModel):
    """Mirror of the `ollama:` block that `make setup` and the sync script own."""

    model_config = ConfigDict(extra="allow")

    vram_gb: float | None = Field(
        default=None,
        ge=0,
        description=(
            "GPU memory budget in GiB, summed across cards. Unset: the launch sync detects a local dedicated GPU for context sizing, and every runtime VRAM-derived behavior "
            "stays off rather than guessing. 0: GPU sizing off everywhere (the sync keeps its flat 32768 cap)."
        ),
    )
    system_ram_gb: float | None = Field(
        default=None,
        gt=0,
        description="System RAM in GiB that Ollama's offloaded layers spill into. Warn-only; it never reassigns a model choice.",
    )
    kv_cache_type: Literal["f16", "q8_0", "q4_0"] = Field(
        default="f16",
        description="KV-cache quantization the sizing assumes. Must match the daemon's OLLAMA_KV_CACHE_TYPE to be accurate.",
    )
    num_parallel: int = Field(
        default=1,
        ge=1,
        le=64,
        description=(
            "The daemon's OLLAMA_NUM_PARALLEL: how many requests one loaded copy of a model serves at once. Ollama allocates a KV cache per slot up front, so this both divides the sized "
            "`num_ctx` and is the real ceiling on how many subagents can share one resident model."
        ),
    )
    keep_alive: str | None = Field(
        default=None,
        description="How long the daemon keeps each model resident (e.g. `30m`, `-1` for never unload). Passed to Ollama verbatim; unset leaves its own 5-minute default.",
    )
    preload: bool = Field(
        default=False,
        description="Warm `models[0]` at launch so the first turn is not a cold start.",
    )
    keep_alive_overrides: dict[str, str] = Field(
        default_factory=dict,
        description="Per-model `keep_alive`, winning over the global value above.",
    )
    vendor_settings: bool = Field(
        default=True,
        description=("Whether the launch sync writes each model's own or its vendor's sampling, and its effort levels. False writes temperature 0.7 and `reasoning: true` for every model. Read by the sync only."),
    )
    specialist_patterns: list[str] = Field(
        default_factory=list,
        description=(
            "More names of models tuned for one fixed prompt, as patterns for the whole Ollama name (`my-tune-*`; case is ignored). They get no model entry, so no picker, subagent or panel "
            "can choose them. Adds to the built-in `fr-*` and `flowlang-*`, which always apply (deerflow/models/local.py)."
        ),
    )
    # The three limits on Settings → Models. An admin is whoever reaches the server
    # when login is off, and no API writes config.yaml, so the operator's word on
    # what may be downloaded stands here (app/gateway/ollama_models.py).
    manage_models: bool = Field(
        default=True,
        description="Whether an admin may download and delete Ollama models in Settings → Models. False removes the controls and refuses the requests.",
    )
    pull_max_gb: float = Field(
        default=80,
        gt=0,
        description="Largest model, in GiB, that Settings → Models may download. Checked before the download and again while it runs.",
    )
    pull_registries: list[str] = Field(
        default_factory=lambda: [DEFAULT_REGISTRY],
        description="Registry hosts Settings → Models may download from, as `host` or `host:port`. Always asked over https. Add `hf.co` for the GGUF files on Hugging Face.",
    )
    training_signal: str | None = Field(
        default=None,
        description=(
            "Where to see that FrontalRobotomy trains on this card: the absolute path of its `gpu.lock`, or an http(s) address that answers JSON with `holder`. While it trains, calls to local models wait "
            "(see `while_training`). Unset: nothing is asked. DEER_FLOW_TRAINING_SIGNAL overrides it."
        ),
    )
    while_training: Literal["wait", "fallback"] = Field(
        default="wait",
        description=(
            "`wait` holds a local model's answer until the training is done and says so in the chat. `fallback` passes the call on to the first model in the chain of `fallback`, `fallbacks` or `model_fallback` that is not on "
            "this card, which can cost money and sends the chat to that provider; a model without one waits."
        ),
    )

    @field_validator("pull_registries")
    @classmethod
    def _registry_hosts(cls, hosts: list[str]) -> list[str]:
        hosts = [host.strip().lower() for host in hosts]
        for host in hosts:
            if not _REGISTRY_HOST.fullmatch(host):
                raise ValueError(f"{host!r} is not a registry host; write the host alone, such as hf.co, without https:// and without a path")
        return hosts

    @field_validator("training_signal")
    @classmethod
    def _check_training_signal(cls, value: str | None) -> str | None:
        value = (value or "").strip() or None
        if value is not None and not is_training_signal(value):
            raise ValueError("training_signal must be an absolute path to gpu.lock or an http(s) address")
        return value


def _is_vram_gb(value: object) -> bool:
    return not isinstance(value, bool) and isinstance(value, (int, float)) and math.isfinite(value) and 0 <= value <= MAX_VRAM_GB


def is_training_signal(value: str) -> bool:
    """Whether *value* names a lock file by its absolute path, or an http(s) address."""
    try:
        parts = urlsplit(value)
        return os.path.isabs(value) or (parts.scheme in {"http", "https"} and bool(parts.hostname))
    except ValueError:
        return False


def resolve_training_signal(config: OllamaConfig) -> str | None:
    """The signal to ask, or None when this feature is off.

    A wrong value in the environment is logged and ignored: it must not stop
    every local model, and ``make doctor`` reports it.
    """
    value = os.getenv(TRAINING_SIGNAL_ENV_VAR, "").strip()
    if not value:
        return config.training_signal
    if is_training_signal(value):
        return value
    logger.error("%s is neither an absolute path nor an http(s) address; no training is looked for", TRAINING_SIGNAL_ENV_VAR)
    return None


def get_saved_vram_gb() -> float | None:
    """The GPU memory Settings → Models saved, or None when it saved none.

    A hand-edited value that is not a number in ``[0, MAX_VRAM_GB]`` is ignored
    (and logged) so ``config.yaml`` applies, rather than sizing from garbage.
    """
    raw = get_runtime_setting(VRAM_GB_SETTING_KEY)
    if raw is None:
        return None
    if not _is_vram_gb(raw):
        logger.error("runtime_settings: ignoring invalid %s; config.yaml applies", VRAM_GB_SETTING_KEY)
        return None
    return float(raw)


def set_saved_vram_gb(value: float | None) -> float | None:
    """Persist the GPU memory (None removes it, so config.yaml applies again)."""
    set_runtime_setting(VRAM_GB_SETTING_KEY, None if value is None else float(value))
    return get_saved_vram_gb()


def effective_vram_gb(configured: float | None) -> float | None:
    """The budget to size against: the saved Settings value, else ``ollama.vram_gb``."""
    saved = get_saved_vram_gb()
    return configured if saved is None else saved


def sizing_vram_gb(configured: float | None) -> float | None:
    """What the next launch will size a model's window against, as far as it can be known here.

    The configured budget, else the card the last launch sync detected. Only to
    say how a model will sit on the GPU; see the module text for the difference
    from :func:`effective_vram_gb`.
    """
    budget = effective_vram_gb(configured)
    if budget is not None:
        return budget
    detected = _sync_note(DETECTED_GPU_FILENAME).get("vram_gb")
    return float(detected) if _is_vram_gb(detected) else None


def last_daemon_address() -> str | None:
    """Where the launch sync last found Ollama, or None when it never did.

    The sign that Ollama is used here while it is off and ``config.yaml`` was
    rebuilt without the entries of its models.
    """
    address = _sync_note(LAST_DAEMON_FILENAME).get("base_url")
    return address if isinstance(address, str) and address else None


def _sync_note(filename: str) -> dict[str, Any]:
    from deerflow.config.paths import get_paths

    return _sync_notes.read(get_paths().base_dir / filename)
