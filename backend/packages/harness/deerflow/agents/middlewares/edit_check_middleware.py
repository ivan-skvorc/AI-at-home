"""Append the project's own checker output to a successful edit (fork, FORK.md §55).

After a successful ``write_file`` or ``str_replace`` this middleware runs the
project's linter or type checker on that file in the sandbox
(``deerflow.sandbox.edit_check``, which says what a checker may do) and adds its
first problems to the tool result. Option: ``harness_guard.check_after_edit``.

Silent when broken, each in its own way:

- **It wraps ReadBeforeWriteMiddleware.** That gate stamps the version it reads
  back once its handler returned. A check inside the gate would let a change
  somebody else makes during the check pass as a version the model has seen, and
  its next overwrite would lose that change. A check inside also keeps every
  other call on that path waiting.
- **One check at a time per conversation.** The lead agent and its subagents
  share one sandbox, with 2 GB of memory by default, and one ESLint or tsc of a
  larger project needs about half of that. Three parallel edits would get
  something in the container killed, possibly the agent's own dev server.
- **It fails open.** The edit is done and its result stands. Every failure, and
  every edit that found no free turn within the time box, means "not checked".
"""

from __future__ import annotations

import asyncio
import logging
import threading
import time
import weakref
from collections import OrderedDict
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any, override

from langchain.agents.middleware import AgentMiddleware
from langchain_core.messages import ToolMessage
from langgraph.prebuilt.tool_node import ToolCallRequest
from langgraph.types import Command

from deerflow.agents.middlewares._bounded_dict import BoundedDict
from deerflow.agents.middlewares.input_sanitization_middleware import neutralize_untrusted_tags
from deerflow.agents.middlewares.tool_result_meta import _command_messages
from deerflow.agents.middlewares.tool_transform_meta import append_tool_transform, tool_content_fingerprint
from deerflow.approvals.policy import reviews_tool_name
from deerflow.config.harness_guard_config import HarnessGuardConfig
from deerflow.config.tool_approval_overrides import effective_hitl_approval
from deerflow.folder_ledger.mounts import configured_mounts
from deerflow.sandbox.edit_check import USER_DATA_ROOTS, EditCheck, check_root
from deerflow.sandbox.lease import run_sync_lifecycle_operation
from deerflow.sandbox.local.local_sandbox import LocalSandbox
from deerflow.sandbox.sandbox import Sandbox
from deerflow.sandbox.security import is_host_bash_allowed
from deerflow.sandbox.syntax_check import UNPARSEABLE_NOTE
from deerflow.sandbox.tools import ensure_sandbox_initialized, is_local_sandbox
from deerflow.utils.run_scope import context_scope, runtime_run_id

logger = logging.getLogger(__name__)

_EDIT_TOOLS = frozenset({"write_file", "str_replace"})
# Stored among a run's slow checkers once the time box itself did not hold.
_NO_MORE_CHECKS = "*"
_TURN_POLL_SECONDS = 0.05

type _RunKey = tuple[str, str | None]

# Shared by every chain in the process: a subagent has a middleware of its own
# but works in the sandbox of its conversation.
_TURNS: weakref.WeakValueDictionary[str, threading.Lock] = weakref.WeakValueDictionary()
_TURNS_GUARD = threading.Lock()


def _turn_of(thread_id: str) -> threading.Lock:
    with _TURNS_GUARD:
        turn = _TURNS.get(thread_id)
        if turn is None:
            turn = _TURNS[thread_id] = threading.Lock()
        return turn


async def _take_turn(turn: threading.Lock, seconds: float) -> bool:
    """Wait on the event loop: a waiting edit must not hold a worker thread the running check needs."""
    deadline = time.monotonic() + seconds
    while not turn.acquire(blocking=False):
        if time.monotonic() >= deadline:
            return False
        await asyncio.sleep(_TURN_POLL_SECONDS)
    return True


def edit_check_roots(app_config: Any) -> tuple[str, ...]:
    """The folders whose files are checked after an edit; empty when the check is off.

    A checker runs the project's code (an ESLint configuration is a program), so
    this is a shell command in all but name. It needs a sandbox that offers
    ``bash``, and it stays off where a person or a policy judges each command:
    this one is not a tool call they could see. Tool approval judges commands only
    when its policy covers ``bash``; as shipped it asks about MCP servers alone.
    """
    guard = getattr(app_config, "harness_guard", None)
    if getattr(guard, "enabled", None) is not True or getattr(guard, "check_after_edit", None) is not True or not is_host_bash_allowed(app_config):
        return ()
    guardrails = getattr(app_config, "guardrails", None)
    approval = effective_hitl_approval(app_config)
    bash_is_reviewed = getattr(approval, "enabled", False) is True and reviews_tool_name(approval, "bash") and "bash" not in approval.allow_tools
    if bash_is_reviewed or (getattr(guardrails, "enabled", False) and getattr(guardrails, "provider", None)):
        return ()
    return (*USER_DATA_ROOTS, *(mount.container_path for mount in configured_mounts(app_config)))


def _runs_on_the_host(sandbox: Sandbox, runtime: Any) -> bool:
    """The refusal of the bash tool: a local sandbox would execute in the Gateway's own environment."""
    return isinstance(sandbox, LocalSandbox) or is_local_sandbox(runtime)


@dataclass(frozen=True)
class _Edit:
    """A successful edit of a file some checker knows."""

    path: str
    root: str
    message: ToolMessage


class EditCheckMiddleware(AgentMiddleware):
    """Run the project's own checker after an edit and append its first problems."""

    def __init__(self, config: HarnessGuardConfig | None = None, *, roots: tuple[str, ...] = USER_DATA_ROOTS) -> None:
        config = config if config is not None else HarnessGuardConfig()
        self._timeout_seconds = config.check_after_edit_timeout_seconds
        self._roots = roots
        self._lock = threading.Lock()
        self._fallback_run_ids: OrderedDict[int, tuple[object, str]] = OrderedDict()
        self._max_fallback_run_ids = max(1, config.max_tracked_scopes * 2)
        # "<checker> <project>" pairs that used up their time box in a run.
        self._slow: BoundedDict[_RunKey, frozenset[str]] = BoundedDict(maxsize=config.max_tracked_scopes)

    def release_policy_parameters(self) -> dict[str, object]:
        return {"timeout_seconds": self._timeout_seconds, "roots": list(self._roots)}

    def _run_key(self, request: ToolCallRequest) -> _RunKey:
        run_id = runtime_run_id(request.runtime, self._fallback_run_ids, self._lock, max_entries=self._max_fallback_run_ids)
        return context_scope(request.runtime, "thread_id"), run_id

    def _slow_in(self, run: _RunKey) -> frozenset[str]:
        with self._lock:
            return self._slow.get(run, frozenset())

    def _checkable_edit(self, request: ToolCallRequest, result: ToolMessage | Command) -> _Edit | None:
        """Decide without I/O, so that it stays on the event loop."""
        call = request.tool_call
        args = call.get("args")
        if call.get("name") not in _EDIT_TOOLS or not isinstance(args, dict):
            return None
        # An append is one part of a file that is still being written, and an
        # empty old_str changes nothing.
        if args.get("append") not in (None, False) or args.get("old_str") == "":
            return None
        path = args.get("path")
        root = check_root(path, self._roots)
        if root is None or not any(getattr(tool, "name", None) == "bash" for tool in getattr(request.runtime, "tools", None) or ()):
            return None
        messages = [result] if isinstance(result, ToolMessage) else _command_messages(result)
        message = next((item for item in messages or () if isinstance(item, ToolMessage) and item.tool_call_id == call.get("id")), None)
        if message is None or message.status == "error" or not isinstance(message.content, str):
            return None
        # A write reports OK on its first line. A file that does not parse
        # already carries its error; a checker would only repeat it.
        if message.content.partition("\n")[0].strip() != "OK" or UNPARSEABLE_NOTE in message.content:
            return None
        if _NO_MORE_CHECKS in self._slow_in(self._run_key(request)):
            return None
        return _Edit(path, root, message)

    def _new_check(self, request: ToolCallRequest, edit: _Edit) -> EditCheck | None:
        """Called with the turn taken, so it knows what the check before it found out."""
        slow = self._slow_in(self._run_key(request))
        if _NO_MORE_CHECKS in slow:
            return None
        return EditCheck(edit.path, edit.root, timeout_seconds=self._timeout_seconds, slow=slow)

    def _run(self, request: ToolCallRequest, check: EditCheck, message: ToolMessage) -> None:
        """Run the check and append what it found; blocking."""
        sandbox = ensure_sandbox_initialized(request.runtime)
        if _runs_on_the_host(sandbox, request.runtime):
            return
        outcome = check.run(sandbox)
        found = outcome.slow | ({_NO_MORE_CHECKS} if outcome.overran else frozenset())
        if found:
            run = self._run_key(request)
            with self._lock:
                self._slow[run] = self._slow.get(run, frozenset()) | found
        if outcome.report:
            # The digest names the tool's own result, so a loop of one repeated
            # edit still looks the same to the loop detector while line numbers
            # move. The kind is not "diagnostic_observation": that one counts as
            # a sign of a failing run (deviation_monitor_judge).
            digest = tool_content_fingerprint(message.content)
            message.content = f"{message.content}\n\n{neutralize_untrusted_tags(outcome.report)}"
            append_tool_transform(message.additional_kwargs, "check_after_edit", by="EditCheckMiddleware", source_sha256=digest)

    @override
    def wrap_tool_call(
        self,
        request: ToolCallRequest,
        handler: Callable[[ToolCallRequest], ToolMessage | Command],
    ) -> ToolMessage | Command:
        result = handler(request)
        try:
            if (edit := self._checkable_edit(request, result)) is not None:
                turn = _turn_of(context_scope(request.runtime, "thread_id"))
                if turn.acquire(timeout=self._timeout_seconds):
                    try:
                        if (check := self._new_check(request, edit)) is not None:
                            self._run(request, check, edit.message)
                    finally:
                        turn.release()
        except Exception:
            logger.debug("The check after an edit failed; the edit's result is unchanged", exc_info=True)
        return result

    @override
    async def awrap_tool_call(
        self,
        request: ToolCallRequest,
        handler: Callable[[ToolCallRequest], Awaitable[ToolMessage | Command]],
    ) -> ToolMessage | Command:
        result = await handler(request)
        try:
            if (edit := self._checkable_edit(request, result)) is not None:
                turn = _turn_of(context_scope(request.runtime, "thread_id"))
                if await _take_turn(turn, self._timeout_seconds):
                    try:
                        if (check := self._new_check(request, edit)) is not None:
                            await run_sync_lifecycle_operation(self._run, request, check, edit.message, _on_cancel=check.cancel)
                    finally:
                        turn.release()
        except Exception:
            logger.debug("The check after an edit failed; the edit's result is unchanged", exc_info=True)
        return result
