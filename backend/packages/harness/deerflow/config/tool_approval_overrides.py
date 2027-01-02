"""The tool approval settings the Web UI may replace at runtime (fork feature).

``hitl_approval`` in ``config.yaml`` holds the whole approval policy. Settings →
Tool approvals changes two parts of it server-wide without editing that file:
whether calls to MCP servers wait for a person, and which MCP servers run
without asking. They live under ``tool_approvals`` in ``runtime_settings.json``
(:mod:`deerflow.config.runtime_settings`), so an update that writes
``config.yaml`` anew keeps them.

Each value is either **absent** (``config.yaml`` applies) or a complete
replacement. :func:`effective_hitl_approval` is called wherever the policy is
read, so a saved change applies to the next run with no restart. A run reads it
once and keeps it (:func:`pin_hitl_approval`). A stored value
that no longer validates is ignored with an error log and falls back to
``config.yaml``: a hand-edited file must never stop every run.
"""

from __future__ import annotations

import logging
import threading
from typing import TYPE_CHECKING, Annotated, Any

from pydantic import BaseModel, ConfigDict, Field, StrictBool, StringConstraints, ValidationError, field_validator

from deerflow.config.hitl_approval_config import HitlApprovalConfig
from deerflow.config.runtime_settings import get_runtime_setting, set_runtime_setting

if TYPE_CHECKING:
    from deerflow.config.app_config import AppConfig

logger = logging.getLogger(__name__)

TOOL_APPROVALS_KEY = "tool_approvals"

_MAX_SERVERS = 500
_ServerName = Annotated[str, StringConstraints(strict=True, strip_whitespace=True, min_length=1, max_length=200)]


class ToolApprovalOverrides(BaseModel):
    """What Settings replaced; ``None`` means config.yaml applies."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    enabled: StrictBool | None = None
    allow_mcp_servers: list[_ServerName] | None = Field(default=None, max_length=_MAX_SERVERS)

    @field_validator("allow_mcp_servers")
    @classmethod
    def _deduplicate(cls, value: list[str] | None) -> list[str] | None:
        return None if value is None else list(dict.fromkeys(value))


def get_tool_approval_overrides() -> ToolApprovalOverrides:
    """The stored overrides, validated value by value."""
    raw = get_runtime_setting(TOOL_APPROVALS_KEY)
    if not isinstance(raw, dict):
        if raw is not None:
            logger.error("runtime_settings: %s is not an object; tool approval uses config.yaml", TOOL_APPROVALS_KEY)
        return ToolApprovalOverrides()
    values: dict[str, Any] = {}
    for name in ToolApprovalOverrides.model_fields:
        if raw.get(name) is None:
            continue
        try:
            ToolApprovalOverrides.model_validate({name: raw[name]})
        except ValidationError as exc:
            logger.error("runtime_settings: ignoring invalid tool approval setting %r (%s); config.yaml applies", name, ", ".join(sorted({err["type"] for err in exc.errors()})))
            continue
        values[name] = raw[name]
    return ToolApprovalOverrides.model_validate(values)


def set_tool_approval_overrides(overrides: ToolApprovalOverrides) -> ToolApprovalOverrides:
    """Persist *overrides* (absent values removed) and return what was stored."""
    payload = overrides.model_dump(exclude_none=True)
    set_runtime_setting(TOOL_APPROVALS_KEY, payload or None)
    return get_tool_approval_overrides()


def effective_hitl_approval(app_config: Any) -> Any:
    """The approval policy runs follow: ``config.yaml`` with the saved settings on top.

    Returns the policy object itself when nothing is saved, and always for the
    policy of a run (:func:`pin_hitl_approval`).

    Reads a file (cached until it changes), so a coroutine calls it through
    ``asyncio.to_thread``.
    """
    policy = getattr(app_config, "hitl_approval", None)
    if not isinstance(policy, HitlApprovalConfig) or policy._pinned:
        return policy
    overrides = get_tool_approval_overrides()
    update: dict[str, Any] = overrides.model_dump(exclude_none=True)
    if not update:
        return policy
    if overrides.enabled:
        # The page's switch says that calls to MCP servers wait for a yes. A
        # config.yaml whose policy only names single tools must not make that untrue.
        update["review_mcp_tools"] = True
    elif overrides.enabled is False and (policy.tools or policy.deny_tools or policy.always_ask_tools):
        # The switch speaks of MCP servers. What config.yaml says about named tools
        # stays: a tool the operator always blocks must not start to run.
        update |= {"enabled": policy.enabled, "review_mcp_tools": False, "review_unknown_tools": False}
    return policy.model_copy(update=update)


_pin_lock = threading.Lock()
_last_pin: tuple[AppConfig, HitlApprovalConfig, AppConfig] | None = None


def pin_hitl_approval(app_config: AppConfig) -> AppConfig:
    """The config one run keeps to: a copy whose approval policy no longer follows Settings.

    Admission, the worker, the agent build, the tools and the subagents of a run
    each read the policy. If the switch went off between two of these reads, the
    gate would be missing for a call the person has just rejected. So the first of
    them pins what it read, and the rest find it in the config they are handed.

    Runs under one config and one policy share the copy, because caches such as
    the enabled skills are keyed by the config object. Call it through
    ``asyncio.to_thread``, as :func:`effective_hitl_approval`.
    """
    global _last_pin
    policy = effective_hitl_approval(app_config)
    if not isinstance(policy, HitlApprovalConfig) or policy._pinned:
        return app_config
    with _pin_lock:
        if _last_pin is not None and _last_pin[0] is app_config and _last_pin[1] == policy:
            return _last_pin[2]
        pinned = policy.model_copy(deep=True)
        pinned._pinned = True
        copy = app_config.model_copy(update={"hitl_approval": pinned})
        _last_pin = (app_config, policy.model_copy(deep=True), copy)
        return copy
