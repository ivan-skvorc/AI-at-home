"""Shared steps of the routes that spend one model call on stored conversations.

Used by the manual rename (``routers/threads.py``, FORK.md §38), the chat
clean-up pass (``routers/chat_organize.py``) and agent generation
(``routers/agent_generation.py``).
"""

from __future__ import annotations

import logging
from typing import Any

from fastapi import HTTPException, Request

from app.gateway.checkpoint_mode_errors import CHECKPOINT_MODE_ERRORS, checkpoint_mode_http_error
from app.gateway.services import build_thread_checkpoint_state_accessor
from app.gateway.utils import sanitize_log_param
from deerflow.config.app_config import AppConfig

logger = logging.getLogger(__name__)


def resolve_requested_model_name(config: AppConfig, requested: str | None, *, default: str | None) -> str | None:
    """The caller's pick, checked against the catalog, else *default*.

    The name arrives from a browser and selects which model spends money, so an
    unknown one is refused (400). The per-run auto-title preference drops an
    unknown name silently because the run must still finish; these routes answer
    an explicit press of a button, and a model the user did not choose is worse
    than a refusal.
    """
    name = requested.strip() if isinstance(requested, str) else ""
    if not name:
        return default
    configured = {model_name for model_name in (getattr(model, "name", "") for model in (getattr(config, "models", None) or [])) if model_name}
    if configured and name not in configured:
        raise HTTPException(status_code=400, detail=f"Model {name} is not configured")
    return name


def resolve_title_model_name(config: AppConfig, requested: str | None) -> str | None:
    """The caller's pick, checked against the catalog, else ``title.model_name``."""
    return resolve_requested_model_name(config, requested, default=config.title.model_name)


async def read_thread_snapshot(request: Request, thread_id: str) -> Any:
    """The thread's latest state snapshot; 404 when it has no checkpoint."""
    try:
        accessor, state_config = await build_thread_checkpoint_state_accessor(request, thread_id=thread_id)
        snapshot = await accessor.aget(state_config)
    except CHECKPOINT_MODE_ERRORS as exc:
        raise checkpoint_mode_http_error(exc, thread_id) from exc
    except Exception:
        logger.exception("Failed to read state for thread %s", sanitize_log_param(thread_id))
        raise HTTPException(status_code=500, detail="Failed to read thread state") from None
    if snapshot is None or not (snapshot.config or {}).get("configurable", {}).get("checkpoint_id"):
        raise HTTPException(status_code=404, detail=f"Thread {thread_id} not found")
    return snapshot
