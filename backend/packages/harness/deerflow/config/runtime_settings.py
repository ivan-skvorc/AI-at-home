"""Runtime-toggleable server settings, persisted separately from ``config.yaml``.

`config.yaml` is the operator's config file (models, sandbox, credentials); we
deliberately do not let the Web UI rewrite it. This module owns the small set of
settings a user is allowed to flip from the UI at runtime, persisted as JSON
under the DeerFlow home directory so the choice survives restarts and is shared
by every worker reading the same data dir.

**Multi-user mode** (fork feature). Default ``True`` = per-user thread isolation
(each login only sees its own conversations — upstream behavior). When set to
``False`` the server treats every conversation as one shared workspace: thread
listing and per-thread access ignore the owner filter, so all conversations are
visible regardless of which login/device created them (matching the passwordless
"personal server" use case, where the effective user is always ``default`` but
older per-account histories may be stranded under other ids). Writes still stamp
the real owner, so turning multi-user mode back ON cleanly restores isolation.

**Run limits** (fork feature, FORK.md §46) live here too, under ``run_limits``;
:mod:`deerflow.config.run_limit_overrides` owns their shape and validation.

**Subagent models** (fork feature, FORK.md §3) live here as well, under
``subagent_models``; see :mod:`deerflow.config.subagent_model_settings`.

**Tool approvals** (fork feature) live under ``tool_approvals``;
:mod:`deerflow.config.tool_approval_overrides` owns their shape and validation.

**The assistant's search over past conversations** (fork feature, FORK.md §72):
Settings → Memory switches it off for the whole server. A rebuilt ``config.yaml``
switches the search extension on again, so the choice is kept here.

Security note: with multi-user mode OFF, anyone who can reach the server sees all
conversations. That is the intended semantics for a trusted personal/LAN setup;
do not disable it on a shared or public deployment.
"""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path
from typing import Any

from deerflow.config.json_file_store import JsonFileStore

_SETTINGS_FILENAME = "runtime_settings.json"
MULTI_USER_MODE_KEY = "multi_user_mode"
DEFAULT_MULTI_USER_MODE = True
ASSISTANT_CONVERSATION_SEARCH_KEY = "assistant_conversation_search"

# Cached, because every thread read/access check asks for the multi-user mode.
_store = JsonFileStore("runtime_settings")


def _settings_path() -> Path:
    # Lazy import: config.paths has no dependency on this module, but keeping the
    # import local avoids any import-time ordering surprises.
    from deerflow.config.paths import get_paths

    return get_paths().base_dir / _SETTINGS_FILENAME


def _read_settings() -> dict[str, Any]:
    return _store.read(_settings_path())


def is_multi_user_mode_enabled() -> bool:
    """Whether per-user thread isolation is active (default ``True``).

    ``False`` means a single shared workspace: owner scoping is bypassed on
    reads/access so every conversation is visible regardless of login.
    """
    value = _read_settings().get(MULTI_USER_MODE_KEY, DEFAULT_MULTI_USER_MODE)
    return value if isinstance(value, bool) else DEFAULT_MULTI_USER_MODE


def set_multi_user_mode(enabled: bool) -> None:
    """Persist the multi-user-mode setting (atomic write) and refresh the cache."""
    set_runtime_setting(MULTI_USER_MODE_KEY, bool(enabled))


def may_assistant_search_conversations() -> bool:
    """Whether the assistant may be given the search over past conversations (default ``True``).

    What it finds goes to the model of the chat, so "off" is a privacy choice: a
    file nobody can read and a value that is no boolean do not switch it on. A
    file that is not JSON has lost every setting, this one too, and the log says so.
    """
    try:
        return _store.read(_settings_path(), strict=True).get(ASSISTANT_CONVERSATION_SEARCH_KEY, True) is True
    except OSError:
        return False


def get_runtime_setting(key: str) -> Any:
    """Return one stored setting, or ``None`` when it is absent."""
    return _read_settings().get(key)


def set_runtime_setting(key: str, value: Any) -> None:
    """Persist one JSON-serializable setting atomically; ``None`` removes it."""
    update_runtime_setting(key, lambda _current: value)


def update_runtime_setting(key: str, change: Callable[[Any], Any]) -> None:
    """Replace one setting with ``change(stored value)``; ``None`` removes it.

    *change* sees the value as it is in the file while the write holds the lock,
    so two requests that each edit a part of one setting do not drop each other.
    """

    def apply(data: dict[str, Any]) -> None:
        value = change(data.get(key))
        if value is None:
            data.pop(key, None)
        else:
            data[key] = value

    _store.update(_settings_path(), apply)


def reset_cache_for_tests() -> None:
    """Drop the in-process cache so a test's fresh settings file is re-read."""
    _store.reset()


def resolve_owner_scope(value: Any, *, method_name: str = "repository read") -> str | None:
    """Resolve the owner filter for a **read/access** repository call.

    In normal (multi-user) mode this is exactly :func:`resolve_user_id`. When
    multi-user mode is OFF it returns ``None`` — the documented "no owner WHERE
    clause / bypass ownership check" value — so shared-workspace reads see every
    conversation. Write/stamp paths must keep calling :func:`resolve_user_id`
    directly so new rows still record their real owner.

    It stats (and after a change re-reads) ``runtime_settings.json``, so a
    coroutine calls it, and :func:`is_multi_user_mode_enabled`, through
    ``asyncio.to_thread`` (``tests/blocking_io/test_run_start_config_reads.py``).
    """
    if not is_multi_user_mode_enabled():
        return None
    from deerflow.runtime.user_context import resolve_user_id

    return resolve_user_id(value, method_name=method_name)
