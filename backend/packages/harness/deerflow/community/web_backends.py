"""Shared backend choice for the pluggable web tools' ``tools:`` entries."""

from __future__ import annotations

import os
from typing import Any


def resolve_backends(tool_config: Any, *, env_var: str, default: str) -> tuple[str, str | None]:
    """Return ``(primary, fallback or None)`` for one web tool.

    The environment variable wins over the entry's ``backend``, which wins over
    ``default``. The fallback comes from the entry only. A blank or non-string
    value counts as absent.
    """
    extras = getattr(tool_config, "model_extra", None) or {}

    def named(key: str) -> str | None:
        value = extras.get(key)
        return value.strip() or None if isinstance(value, str) else None

    return os.getenv(env_var, "").strip() or named("backend") or default, named("fallback")
