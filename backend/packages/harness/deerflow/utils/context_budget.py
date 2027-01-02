"""Context-window-aware size budgets (fork feature).

Every size limit that protects the model context — the sandbox tools'
truncation caps, the tool-output budget thresholds, the chunk size used to
analyse a long document — shipped as a fixed character constant calibrated for
a 200K-token cloud model. Those constants are wrong in one direction only: on a
32K local model a single 50,000-character ``read_file`` result is ~40% of the
whole window, and on an 8K model it is larger than the window itself. The
result is a run that overflows (or, on Ollama, is silently truncated from the
*head*, dropping the system prompt) rather than one that reads less at a time.

This module resolves the window of the model that is actually serving the run
and turns it into character budgets. Two rules keep it safe:

* A configured value is a **ceiling, never a floor**. The budget can only lower
  it. A frontier model with a 200K window keeps every default it has today.
* An **unknown** window resolves to ``None``, and every helper here is then a
  no-op. A provider that does not declare its window behaves exactly as before.

``num_ctx`` (Ollama) and ``context_window`` (a config entry) both describe
prompt **and** generation, so the output reservation (``num_predict`` /
``max_tokens``) is subtracted: a model pinned at ``num_ctx: 32768`` with
``num_predict: 8192`` has 24576 tokens of prompt space, not 32768.
"""

from __future__ import annotations

import contextlib
from collections.abc import Iterator
from contextvars import ContextVar
from dataclasses import dataclass
from functools import lru_cache
from types import SimpleNamespace
from typing import Any

# Characters per token. Deliberately conservative for English prose (~4) — the
# budgets it feeds are guards, so over-estimating the token cost of a string is
# the safe direction to be wrong in.
CHARS_PER_TOKEN = 4

# Floor for any derived character budget. A window so small that its share
# computes to a few hundred characters would make a tool useless; better to
# return a small-but-workable read and let the provider reject it loudly.
MIN_TOOL_CHARS = 2_000
MIN_CHUNK_CHARS = 4_000

# Chunk size used when the window is unknown. ~6K tokens: small enough that a
# mid-sized model handles it comfortably, large enough to hold a section.
DEFAULT_CHUNK_CHARS = 24_000

# Share of the usable prompt window a single value may consume. A tool result
# has to leave room for the conversation, the system prompt and the answer, so
# these are fractions rather than the whole window.
READ_FILE_SHARE = 0.25
COMMAND_OUTPUT_SHARE = 0.15
TOOL_RESULT_SHARE = 0.20
EXTERNALIZE_SHARE = 0.10
# The chunk *is* the payload of a map step, so it may claim a larger share —
# but never so much that the instructions and the answer have nowhere to go.
CHUNK_SHARE = 0.45

# Prompt space at or below which a window counts as small: what a local GPU
# serves (a synced Ollama entry is 32,768 with 8,192 kept for the reply). There
# the fixed part of every request — system prompt and tool schemas — is a large
# share of the window, so the request is built smaller: skills listed by name
# and tool schemas in short form (FORK.md §47). Cloud windows stay above it.
SMALL_WINDOW_PROMPT_TOKENS = 65_536

# Share of the prompt space a whole request may fill. The token estimate is
# right for prose and ~25% low for JSON, and the tool schemas on every request
# are JSON, so the context guard aims this far inside the window.
REQUEST_FIT_SHARE = 0.9

# What the fixed part of a request (system prompt + tool schemas) may cost on a
# small window, in any composer mode, with the stock config. Compaction's token
# trigger is placed below the room this leaves, so a long chat is compacted
# before the context guard has to refuse it. `test_context_fit_critical.py`
# fails when the stock prompt or tool set outgrows it.
FIXED_REQUEST_ALLOWANCE_TOKENS = 12_000

# Attributes a chat-model client may expose, most authoritative first.
_WINDOW_ATTRS = ("num_ctx", "context_window")
_RESERVE_ATTRS = ("num_predict", "max_tokens")
# Attributes that may hold the model's identifier, for config lookup.
_IDENTIFIER_ATTRS = ("name", "model_name", "model", "deployment_name")


def estimate_tokens(text: str) -> int:
    """Estimate the tokens *text* costs, erring high.

    ``CHARS_PER_TOKEN`` is right for English prose and four times too optimistic
    for Chinese or Japanese, where a character is about a token. Counting each
    UTF-8 continuation byte twice keeps ASCII at ``CHARS_PER_TOKEN`` characters
    per token, puts accented Latin at ~0.75 tokens per character and CJK at
    ~1.25 — so a guard fed this estimate fails safe on every script.
    """
    if not text:
        return 0
    weighted = 2 * len(text.encode("utf-8", errors="replace")) - len(text)
    return -(-weighted // CHARS_PER_TOKEN)


@dataclass(frozen=True)
class ContextBudget:
    """The usable context of the model serving the current run, in tokens."""

    context_window: int
    reserved_output: int = 0

    @property
    def prompt_tokens(self) -> int:
        """Tokens available for the prompt, after the output reservation.

        A reservation that swallows the whole window is nonsense config rather
        than a reason to return zero, so it degrades to half the window.
        """
        reserve = max(0, self.reserved_output)
        if reserve >= self.context_window:
            return max(1, self.context_window // 2)
        return self.context_window - reserve

    @property
    def request_limit(self) -> int:
        """Tokens one whole request may fill: what the context guard enforces and
        what the context display divides by, so a full ring means a full request."""
        return int(self.prompt_tokens * REQUEST_FIT_SHARE)

    def chars(self, share: float, *, minimum: int = MIN_TOOL_CHARS) -> int:
        """Return ``share`` of the usable prompt window, in characters."""
        computed = int(self.prompt_tokens * CHARS_PER_TOKEN * share)
        return max(minimum, computed)

    @property
    def is_small(self) -> bool:
        """Whether this is a local-GPU-sized window (see ``SMALL_WINDOW_PROMPT_TOKENS``)."""
        return self.prompt_tokens <= SMALL_WINDOW_PROMPT_TOKENS


def clamp_to_context(
    configured: int,
    budget: ContextBudget | None,
    *,
    share: float,
    minimum: int = MIN_TOOL_CHARS,
) -> int:
    """Lower a configured character limit to fit ``budget``.

    ``configured`` is a ceiling: the result is never larger than it, so a model
    with a big window keeps the shipped default. ``configured <= 0`` is the
    explicit "no limit" switch in both the sandbox and tool-output configs and
    is left alone — a budget may lower a limit, never impose one the operator
    turned off.
    """
    if budget is None or configured <= 0:
        return configured
    return min(configured, budget.chars(share, minimum=minimum))


def chunk_chars_for(
    budget: ContextBudget | None,
    *,
    default: int = DEFAULT_CHUNK_CHARS,
    maximum: int | None = None,
) -> int:
    """Return the chunk size to feed one map step, in characters.

    This is the knob that makes one code path serve both ends: a frontier model
    reads a whole chapter per step, a local 8B reads a few pages, and neither
    is configured by hand.
    """
    if budget is None:
        chunk = default
    else:
        chunk = budget.chars(CHUNK_SHARE, minimum=MIN_CHUNK_CHARS)
    if maximum is not None and maximum > 0:
        chunk = min(chunk, maximum)
    return max(MIN_CHUNK_CHARS, chunk)


def _positive_int(value: Any) -> int | None:
    """Coerce to a positive int, or ``None`` for anything else."""
    if isinstance(value, bool) or not isinstance(value, (int, float, str)):
        return None
    try:
        number = int(value)
    except (TypeError, ValueError):
        return None
    return number if number > 0 else None


def _first_positive(source: Any, attrs: tuple[str, ...]) -> int | None:
    for attr in attrs:
        found = _positive_int(getattr(source, attr, None))
        if found is not None:
            return found
    return None


def _identifiers(model: Any) -> list[str]:
    values: list[str] = []
    for attr in _IDENTIFIER_ATTRS:
        value = getattr(model, attr, None)
        if isinstance(value, str) and value and value not in values:
            values.append(value)
    return values


def _config_entry(model: Any, app_config: Any) -> Any | None:
    """Find the config entry for *model*.

    Cloud clients never carry ``context_window``: the model factory strips it
    from provider kwargs precisely so it cannot reach the completion payload,
    which means the config entry is the only place it exists.
    """
    if app_config is None:
        return None
    try:
        entries = list(app_config.models or [])
    except Exception:  # pragma: no cover - defensive; a broken config is not fatal here
        return None
    identifiers = _identifiers(model)
    if not identifiers:
        return None
    for entry in entries:
        for attr in ("name", "model"):
            value = getattr(entry, attr, None)
            if isinstance(value, str) and value in identifiers:
                return entry
    return None


def _profile_input_tokens(model: Any) -> int | None:
    """Read ``max_input_tokens`` from a LangChain model profile, if present.

    A profile's value is an *input* limit, so it is already prompt space and no
    output reservation is subtracted from it.
    """
    profile = getattr(model, "profile", None)
    if isinstance(profile, dict):
        return _positive_int(profile.get("max_input_tokens"))
    return None


def resolve_context_budget(model: Any, app_config: Any | None = None) -> ContextBudget | None:
    """Resolve the usable context of *model*, or ``None`` when it is unknown.

    A ``fallback:`` chain has the window of its first member, the model that was
    chosen. The smallest window of the chain would shrink a large cloud model to
    its local backup; the chain itself keeps a request from a local backup that
    it does not fit.

    Never raises: a budget that cannot be resolved must degrade to today's
    behaviour, not fail the run it was meant to protect.
    """
    try:
        from deerflow.models.fallback import chosen_model

        model = chosen_model(model)
        window = _first_positive(model, _WINDOW_ATTRS)
        reserve = _first_positive(model, _RESERVE_ATTRS)

        if window is None:
            entry = _config_entry(model, app_config)
            if entry is not None:
                window = _first_positive(entry, _WINDOW_ATTRS)
                if reserve is None:
                    reserve = _first_positive(entry, _RESERVE_ATTRS)

        if window is None:
            profile_tokens = _profile_input_tokens(model)
            if profile_tokens is not None:
                return ContextBudget(context_window=profile_tokens, reserved_output=0)
            return None

        return ContextBudget(context_window=window, reserved_output=reserve or 0)
    except Exception:  # pragma: no cover - defensive
        return None


def configured_model_budget(app_config: Any, model_name: str | None) -> ContextBudget | None:
    """Budget of the configured model *model_name*, or ``None`` when unknown.

    For build-time decisions made before a client exists. Never raises.
    """
    if not model_name:
        return None
    try:
        getter = getattr(app_config, "get_model_config", None)
        model_config = getter(model_name) if callable(getter) else None
        return resolve_context_budget(model_config, app_config) if model_config is not None else None
    except Exception:
        return None


@lru_cache(maxsize=256)
def _class_profile_input_tokens(use: str, model_id: str, betas: tuple[str, ...]) -> int | None:
    """``max_input_tokens`` of LangChain's profile for *model_id*, or ``None``.

    Runs the class's own step that gives a new client its profile, on a stand-in
    for the client, because building one searches for credentials and some classes
    refuse without a key. The whole step, and not only the lookup inside it:
    Google's class replaces the step and leaves the lookup empty. Both are
    private to LangChain, so any failure reads as "no profile";
    ``test_model_picker_metadata.py`` fails when an update moves it.
    """
    from deerflow.reflection import resolve_class

    try:
        model_class = resolve_class(use)
        client = SimpleNamespace(model=model_id, model_name=model_id, deployment_name=None, betas=list(betas), profile=None)
        client._resolve_model_profile = lambda: model_class._resolve_model_profile(client)
        model_class._set_model_profile(client)
        return _profile_input_tokens(client)
    except Exception:
        return None


def window_is_known(model_config: Any, app_config: Any | None = None) -> bool:
    """Whether a run on this config entry will have a context budget.

    A statement for the model lists, never a number: an entry whose window only
    its class's profile knows still resolves to ``None`` above, where the running
    client brings the profile along. May import the provider's module, so an
    async caller runs it in a worker thread.
    """
    if resolve_context_budget(model_config, app_config) is not None:
        return True
    use, model_id = getattr(model_config, "use", None), getattr(model_config, "model", None)
    if not isinstance(use, str) or not isinstance(model_id, str):
        return False
    betas = getattr(model_config, "betas", None)
    return _class_profile_input_tokens(use, model_id, tuple(str(beta) for beta in betas) if isinstance(betas, (list, tuple)) else ()) is not None


# ---------------------------------------------------------------------------
# Active budget (published for code that has no model reference)
# ---------------------------------------------------------------------------
#
# The sandbox tools compute their own truncation caps and have no way to reach
# the model serving the run. The middleware that *does* hold the model publishes
# the resolved budget here for the duration of a tool call, so the tools read it
# without a signature change and fall back to their configured values when
# nothing published one (a direct unit test, an extension calling a tool
# outside the agent loop).

_ACTIVE_BUDGET: ContextVar[ContextBudget | None] = ContextVar("deerflow_active_context_budget", default=None)


def active_context_budget() -> ContextBudget | None:
    """Return the budget published for the current call, if any."""
    return _ACTIVE_BUDGET.get()


@contextlib.contextmanager
def use_context_budget(budget: ContextBudget | None) -> Iterator[None]:
    """Publish *budget* for the duration of the block."""
    token = _ACTIVE_BUDGET.set(budget)
    try:
        yield
    finally:
        _ACTIVE_BUDGET.reset(token)
