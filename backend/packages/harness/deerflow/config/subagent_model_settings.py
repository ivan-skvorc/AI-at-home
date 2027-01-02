"""The model of each built-in subagent kind, set under Settings > Subagents (fork feature, FORK.md §3).

Stored in ``runtime_settings.json`` under ``subagent_models``, one object per
kind: ``{"coder": {"model": "qwen3:32b", "escalate_to": "premium"}}``. An absent
kind has no model of its own and follows the lead. ``subagents.agents.<kind>.model``
in ``config.yaml`` wins over ``model``, and a kind whose name an install gave to
its own agent never reads its entry (``registry.get_subagent_config``).
``escalate_to`` is the model that gets one second attempt when a check of the task
failed (``subagents/escalation.py``, FORK.md §60); absent means never.

An entry that does not validate is ignored with an error in the log, so a file
edited by hand cannot stop a delegation.
"""

from __future__ import annotations

import logging
from collections.abc import Mapping
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from deerflow.config.runtime_settings import get_runtime_setting, update_runtime_setting

logger = logging.getLogger(__name__)

SUBAGENT_MODELS_KEY = "subagent_models"


class SubagentModelSetting(BaseModel):
    """What Settings stores for one built-in kind; ``None`` means not set."""

    model_config = ConfigDict(frozen=True)

    model: str | None = Field(default=None, min_length=1, max_length=200)
    escalate_to: str | None = Field(default=None, min_length=1, max_length=200)


def get_subagent_model_setting(name: str) -> SubagentModelSetting:
    """The stored setting of built-in kind *name*; an empty one when nothing valid is stored."""
    stored = get_runtime_setting(SUBAGENT_MODELS_KEY)
    if stored is None:
        return SubagentModelSetting()
    if not isinstance(stored, dict):
        logger.error("runtime_settings: %s is not an object; no subagent kind has a model of its own", SUBAGENT_MODELS_KEY)
        return SubagentModelSetting()
    if name not in stored:
        return SubagentModelSetting()
    try:
        return SubagentModelSetting.model_validate(stored[name])
    except ValidationError as exc:
        # Error kinds only: a hand-edited file may hold anything.
        logger.error("runtime_settings: ignoring the invalid model setting of subagent kind %r (%s)", name, ", ".join(sorted({err["type"] for err in exc.errors()})))
        return SubagentModelSetting()


def set_subagent_model_setting(name: str, changes: Mapping[str, str | None]) -> SubagentModelSetting:
    """Change the given fields of kind *name* (``None`` clears one) and return what is stored."""
    SubagentModelSetting.model_validate(dict(changes))

    def change(stored: Any) -> dict[str, Any] | None:
        kinds = dict(stored) if isinstance(stored, dict) else {}
        entry = kinds.pop(name, None)
        entry = {**(entry if isinstance(entry, dict) else {}), **changes}
        entry = {field: value for field, value in entry.items() if value is not None}
        if entry:
            kinds[name] = entry
        return kinds or None

    update_runtime_setting(SUBAGENT_MODELS_KEY, change)
    return get_subagent_model_setting(name)
