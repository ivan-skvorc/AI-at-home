"""Compute how full a thread's context is.

The figure shown is the one the context guard decided with for the last model
call: the whole request (system prompt, tool definitions, injected context and
messages) against the room one request has on that model. The guard puts it on
the answer (``REQUEST_FIT_KEY``). Until a thread has such an answer, or when its
messages changed since, the figure comes from the captured composition, and
without one from the stored messages, which leaves out the prompt and the tools.
"""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Callable, Mapping
from dataclasses import replace
from typing import Any

from fastapi import HTTPException, Request
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage

from app.gateway.deps import get_config
from app.gateway.services import build_thread_checkpoint_state_accessor
from deerflow.agents.middlewares.context_usage_middleware import CONTEXT_USAGE_KEY, ContextUsageSnapshot
from deerflow.agents.middlewares.context_window_guard_middleware import REQUEST_FIT_KEY, count_request_tokens
from deerflow.utils.context_budget import ContextBudget, configured_model_budget
from deerflow.utils.messages import read_context_compactions

logger = logging.getLogger(__name__)


def _count_messages_approximately(messages: list[Any]) -> int:
    """Count checkpoint messages with LangChain's network-free heuristic."""
    if not messages:
        return 0
    from langchain_core.messages.utils import count_tokens_approximately

    return int(count_tokens_approximately(messages))


def _read_current_stamp(messages: list[Any], key: str, parse: Callable[[Any, int], dict[str, Any] | None]) -> dict[str, Any] | None:
    """Return the newest usable *key* stamp that still describes the thread.

    Each model response carries the figures of the request that produced it.
    They are current while no other assistant message follows. A later user turn
    has not reached the model yet and is not counted. Tool results after it are:
    a run that asks the user a question or is stopped ends on one, and without
    the stamp the figure would fall to the stored messages alone until the next
    answer. *parse* gets the persisted value and the tokens of those results.
    """
    for index in range(len(messages) - 1, -1, -1):
        message = messages[index]
        if not isinstance(message, AIMessage):
            continue
        additional_kwargs = getattr(message, "additional_kwargs", None)
        if not isinstance(additional_kwargs, dict):
            continue
        later = messages[index + 1 :]
        if any(not isinstance(message, (HumanMessage, ToolMessage)) for message in later):
            return None
        payload = parse(additional_kwargs.get(key), count_request_tokens(message for message in later if isinstance(message, ToolMessage)))
        if payload is not None:
            return payload
    return None


def _breakdown_payload(raw: Any, later_results: int) -> dict[str, Any] | None:
    snapshot = ContextUsageSnapshot.from_dict(raw)
    if snapshot is None:
        return None
    return replace(snapshot, tool_result_tokens=snapshot.tool_result_tokens + later_results).to_payload()


def _read_context_usage_breakdown(messages: list[Any]) -> dict[str, Any] | None:
    """Return the composition ``ContextUsageMiddleware`` recorded for the last model call."""
    return _read_current_stamp(messages, CONTEXT_USAGE_KEY, _breakdown_payload)


def _request_fit_payload(raw: Any, later_results: int) -> dict[str, Any] | None:
    """Validate the context guard's record; ``None`` when it is not usable.

    Checkpoints written by other versions or direct integrations are untrusted,
    so every field is type-checked. The percentage is not capped: a request the
    guard refused reads above 100.
    """
    if not isinstance(raw, Mapping):
        return None
    counts = {field: raw.get(field, 0) for field in ("total", "limit", "masked_results", "elided_results", "dropped_messages")}
    # ``bool`` is an ``int`` subclass; a boolean count is malformed.
    if any(type(value) is not int or value < 0 for value in counts.values()) or counts["limit"] == 0:
        return None
    first_kept, model = raw.get("first_kept_message_id"), raw.get("model")
    if any(value is not None and not isinstance(value, str) for value in (first_kept, model)):
        return None
    total = counts["total"] + later_results
    return {
        "total_tokens": total,
        "limit_tokens": counts["limit"],
        "percentage": round(total / counts["limit"] * 100, 1),
        "masked_results": counts["masked_results"],
        "elided_results": counts["elided_results"],
        "dropped_messages": counts["dropped_messages"],
        "first_kept_message_id": first_kept,
        "model": model,
    }


def _read_request_fit(messages: list[Any]) -> dict[str, Any] | None:
    """Return what the context guard recorded for the last model call."""
    return _read_current_stamp(messages, REQUEST_FIT_KEY, _request_fit_payload)


async def _load_checkpoint_values(accessor: Any, config: dict[str, Any]) -> dict[str, Any]:
    """Read materialized values so full and delta checkpoints behave alike."""
    snapshot = await accessor.aget(config)
    values = getattr(snapshot, "values", None) or {}
    return values if isinstance(values, dict) else {}


async def _load_checkpoint_messages(accessor: Any, config: dict[str, Any]) -> list[Any]:
    """The stored messages alone, for the notification worker's check (``app.py``)."""
    return list((await _load_checkpoint_values(accessor, config)).get("messages") or [])


async def _resolve_thread_model_name(run_store: Any, thread_id: str, app_config: Any, user_id: str | None = None) -> str | None:
    """Prefer the latest run's model, then fall back to the first configured model.

    ``user_id`` scopes the latest-run lookup (``None`` = unfiltered, matching
    the thread-scoped aggregate semantics).
    """
    try:
        runs = await run_store.list_by_thread(thread_id, limit=1, user_id=user_id)
    except Exception:
        runs = []
    if runs:
        latest = runs[0]
        name = latest.get("model_name") if isinstance(latest, dict) else getattr(latest, "model_name", None)
        if isinstance(name, str) and name:
            return name
    models = getattr(app_config, "models", None) or []
    return models[0].name if models else None


def build_context_usage_payload(
    *,
    token_count: int,
    budget: ContextBudget | None,
    request: dict[str, Any] | None = None,
    breakdown: dict[str, Any] | None = None,
    compactions: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Build the stable API payload for a thread and the budget of its model.

    ``request`` is the context guard's record of the last model call and
    ``breakdown`` the composition captured with it; each is ``None`` when the
    thread has none that is current. ``compactions`` says where the chat was
    summarized. Without ``request``, ``percentage`` comes from the composition (an
    answer from before the guard kept its record), and without that from
    ``token_count``, an estimate that counts the stored messages only.
    """
    limit = budget.request_limit if budget is not None else None
    percentage: float | None = None
    if request is not None:
        percentage = request["percentage"]
    elif limit:
        percentage = round((breakdown["total_tokens"] if breakdown is not None else token_count) / limit * 100, 1)
    return {
        "token_count": token_count,
        "max_context_tokens": budget.context_window if budget is not None else None,
        "limit_tokens": limit,
        "percentage": percentage,
        "request": request,
        "breakdown": breakdown,
        "compactions": compactions or [],
    }


async def build_context_usage(request: Request, thread_id: str, run_store: Any, user_id: str | None = None) -> dict[str, Any] | None:
    """Return approximate usage for the latest materialized thread checkpoint."""
    try:
        # ``get_config`` revalidates ``config.yaml`` and
        # ``extensions_config.json`` on every call (stat + full-file hash), so
        # reading it here would put that IO on the loop every thread view pays.
        app_config = await asyncio.to_thread(get_config)
    except HTTPException:
        return None

    try:
        accessor, checkpoint_config = await build_thread_checkpoint_state_accessor(request, thread_id=thread_id)
        values = await _load_checkpoint_values(accessor, checkpoint_config)
        messages = list(values.get("messages") or [])
    except Exception:
        logger.warning("Failed to load checkpoint for context usage on thread %s", thread_id, exc_info=True)
        return None

    try:
        token_count = await asyncio.to_thread(_count_messages_approximately, messages)
    except Exception:
        logger.warning("Failed to count context messages for thread %s", thread_id, exc_info=True)
        return None

    model_name = await _resolve_thread_model_name(run_store, thread_id, app_config, user_id=user_id)
    try:
        fit = _read_request_fit(messages)
        breakdown = _read_context_usage_breakdown(messages)
        if fit is not None and sum(getattr(entry, "model", None) == fit["model"] for entry in getattr(app_config, "models", None) or []) > 1:
            # Two entries can serve one provider model with different windows. The
            # guard only knows the provider's name, so it does not say whose room
            # this was, and the page must not apply it to the entry picked there.
            fit["model"] = None
    except Exception:
        logger.warning("Failed to read the recorded context figures for thread %s", thread_id, exc_info=True)
        fit = breakdown = None
    return build_context_usage_payload(token_count=token_count, budget=configured_model_budget(app_config, model_name), request=fit, breakdown=breakdown, compactions=read_context_compactions(values))
