"""Push a notification when a run finishes or waits for an approval (fork feature).

The fork's use case is "start a run from my phone over Tailscale, pocket it, get
pinged when it's done". That needs the notification to arrive with the browser
closed, which the plain `Notification` API cannot do — hence Web Push and a
service worker.

Two judgement calls live here rather than in the transport layer:

**Only runs worth interrupting for.** A notification for a two-second question
is noise, and noise is how a user turns notifications off for good. Only runs
past :data:`MIN_RUN_SECONDS` are announced — by then the user has almost
certainly switched away, which is exactly when a push is useful. It must also be
a run the user started and did not stop: see :func:`_is_the_users_own_run`. A run
that stopped for an approval is announced however short it was: it does nothing
more until the user answers.

**Never fail a run.** This hook runs on the completion path; a push service
outage, a missing dependency, or a malformed subscription must leave the run
exactly as successful as it was.
"""

from __future__ import annotations

import logging
from collections.abc import Callable, Mapping
from datetime import datetime
from typing import Any
from urllib.parse import quote

from deerflow.mcp.user_config import mcp_server_label
from deerflow.runtime import RunRecord, RunStatus, ThreadOperationKind
from deerflow.runtime.run_origin import origin_kind_of

logger = logging.getLogger(__name__)

# Below this, the user was almost certainly still watching. Chosen to be longer
# than an ordinary chat turn and shorter than anything that involves a sandbox.
MIN_RUN_SECONDS = 30.0

# A notification is a nudge; the answer is in the app.
MAX_TITLE_CHARS = 80
MAX_BODY_CHARS = 200

# The agent id admission records for a chat without a custom agent.
_DEFAULT_AGENT_ID = "lead_agent"


def _is_the_users_own_run(record: RunRecord) -> bool:
    """Whether the user started this run and is still waiting for it to end."""
    if record.operation_kind != ThreadOperationKind.run:
        return False
    # The server marks every run it starts itself. A schedule and an IM or GitHub
    # chat report through their own channel; the other kinds are helper runs.
    if origin_kind_of(record.metadata) is not None:
        return False
    # Stopping with undo ends as ``error``, so the status alone misses it.
    return record.status != RunStatus.interrupted and not record.abort_event.is_set()


def _elapsed_seconds(record: RunRecord) -> float | None:
    """From admission to the final status: the duration the chat shows."""
    try:
        return (datetime.fromisoformat(record.updated_at) - datetime.fromisoformat(record.created_at)).total_seconds()
    except (TypeError, ValueError):
        logger.warning("run notification skipped: run %s has unreadable times (%r to %r)", record.run_id, record.created_at, record.updated_at)
        return None


def _conversation_url(record: RunRecord) -> str:
    """The page ``pathOfThread`` (frontend/src/core/threads/utils.ts) opens."""
    chat = f"chats/{quote(record.thread_id, safe='')}"
    agent = record.evidence_agent_id
    if agent is None or agent == _DEFAULT_AGENT_ID:
        return f"/workspace/{chat}"
    return f"/workspace/agents/{quote(agent, safe='')}/{chat}"


def build_run_notification(record: RunRecord, *, min_seconds: float = MIN_RUN_SECONDS) -> dict[str, Any] | None:
    """The payload for a finished run, or ``None`` when it is not worth sending.

    Returns ``None`` for runs the user did not start or stopped, for short runs
    and for runs whose elapsed time cannot be determined — an unknown duration is
    treated as "probably short", because a missed notification costs less than a
    stream of unwanted ones.
    """
    if not _is_the_users_own_run(record):
        return None
    elapsed = _elapsed_seconds(record)
    if elapsed is None or elapsed < min_seconds:
        return None

    status = record.status.value
    title = "Run finished" if status == "success" else f"Run {status}"

    minutes = int(elapsed // 60)
    duration = f"{minutes} min" if minutes else f"{int(elapsed)}s"
    body = f"Your conversation finished after {duration}."
    if status != "success":
        body = f"Your conversation ended with status '{status}' after {duration}."

    return {
        "title": title[:MAX_TITLE_CHARS],
        "body": body[:MAX_BODY_CHARS],
        # Deep-link straight to the conversation: a notification that only opens
        # the app makes the user hunt for what it was about.
        "url": _conversation_url(record),
        # One notification per thread — a re-run replaces rather than stacks.
        "tag": f"deerflow-run-{record.thread_id}",
    }


def build_approval_notification(record: RunRecord) -> dict[str, Any] | None:
    """The payload for a run that waits for an approval, or ``None`` when there is none to give.

    Names the tool and its server only. The arguments can hold private text, and a
    notification is shown on a locked screen.
    """
    approval = record.metadata.get("hitl_approval")
    actions = approval.get("actions") if isinstance(approval, Mapping) else None
    if not actions or not _is_the_users_own_run(record):
        return None
    if len(actions) > 1:
        body = f"{len(actions)} tool calls wait for your answer."
    else:
        server = (actions[0].get("source") or {}).get("mcp_server")
        target = f" on the MCP server '{mcp_server_label(record.user_id, server)}'" if server else ""
        body = f"'{actions[0]['tool_name']}'{target} waits for your answer."
    return {
        "title": "Your approval is needed",
        "body": body[:MAX_BODY_CHARS],
        "url": _conversation_url(record),
        # The same tag as the finished run: the answer's outcome replaces the question.
        "tag": f"deerflow-run-{record.thread_id}",
    }


def notify_run_completed(record: RunRecord) -> int:
    """Deliver the finished-run notification. Never raises."""
    return _deliver(record, build_run_notification)


def notify_run_paused(record: RunRecord) -> int:
    """Deliver the notification of a run that waits for an approval. Never raises."""
    return _deliver(record, build_approval_notification)


def _deliver(record: RunRecord, build: Callable[[RunRecord], dict[str, Any] | None]) -> int:
    try:
        payload = build(record)
        if payload is None:
            return 0
        if not record.user_id:
            return 0
        from app.gateway.web_push import notify_user

        return notify_user(record.user_id, payload)
    except Exception:
        logger.warning("run notification failed (non-fatal)", exc_info=True)
        return 0
