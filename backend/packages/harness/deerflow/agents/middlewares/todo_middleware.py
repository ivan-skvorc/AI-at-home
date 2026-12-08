"""Middleware that extends TodoListMiddleware with context-loss detection and premature-exit prevention.

When the message history is truncated (e.g., by SummarizationMiddleware), the
original `write_todos` tool call and its ToolMessage can be scrolled out of the
active context window. This middleware detects that situation and injects a
reminder message so the model still knows about the outstanding todo list.

Additionally, this middleware prevents the agent from exiting the loop while
there are still incomplete todo items. When the model produces a final response
(no tool calls) but todos are not yet complete, the middleware queues a reminder
for the next model request and jumps back to the model node to force continued
engagement. The completion reminder is injected via ``wrap_model_call`` instead
of being persisted into graph state as a normal user-visible message. It lets an
item blocked by an error the model cannot fix stay ``in_progress`` and asks for
the blocker to be reported plainly, never as completed work.

The completion guard defers to ``model_length_termination``: when a length-capped
turn has already been terminalized by ``ModelLengthFinishReasonMiddleware``,
re-engaging would only re-emit the same oversized tool call into the same cap.
Run-level loop and token stops, and a provider safety or length stop of the
current response, also suppress completion reminders, leaving unfinished todos
available for a later user run. An earlier response's provider stop does not
suppress reminders in later Goal continuation turns of the same run.
"""

from __future__ import annotations

import threading
from collections.abc import Awaitable, Callable, Iterable, Mapping
from typing import Any, override

from langchain.agents.middleware import TodoListMiddleware
from langchain.agents.middleware.types import ModelCallResult, ModelRequest, ModelResponse, hook_config
from langchain_core.messages import AIMessage, HumanMessage
from langgraph.runtime import Runtime

from deerflow.agents.interaction_policy import resolve_run_interaction_policy
from deerflow.agents.middlewares.model_length_finish_reason_middleware import MODEL_LENGTH_CAPPED_STOP_REASON, MODEL_LENGTH_TERMINATION_MARKER
from deerflow.agents.middlewares.safety_finish_reason_middleware import SAFETY_CAPPED_STOP_REASON, SAFETY_TERMINATION_MARKER
from deerflow.agents.thread_state import ThreadState
from deerflow.utils.run_scope import context_scope

TODO_REMINDER_MESSAGE_NAME = "todo_reminder"
# Source-inventory and graph tests pin these values to the actual guard stamps;
# the provider-stop vocabulary is imported from the guards that write it.
# Loop and token stops cap the whole run: their budgets stay exhausted and a
# Goal stands down on them, so runtime.context["stop_reason"] is authoritative.
# Fork: the money cap's "spend_capped" (spend_budget_middleware.STOP_REASON,
# FORK.md §10) is the same kind of run-level stop; a reminder after it would
# resume a run the cap just ended and spend past the cap. The deviation
# monitor's "deviation_stopped" (deviation_monitor_middleware.STOP_REASON) ends
# a run that drifted from the user's request; resuming it would continue the
# off-task work.
_COMPLETION_REMINDER_RUN_STOP_REASONS = ("loop_capped", "token_capped", "spend_capped", "deviation_stopped")
# Provider safety and length stops end one response, which carries the marker.
# runtime.context keeps the first cap across hidden Goal turns, and a Goal
# continues after these, so the context alone does not mean the current
# response was capped.
_COMPLETION_REMINDER_RESPONSE_STOP_MARKERS = {SAFETY_CAPPED_STOP_REASON: SAFETY_TERMINATION_MARKER, MODEL_LENGTH_CAPPED_STOP_REASON: MODEL_LENGTH_TERMINATION_MARKER}


def _todos_in_messages(messages: list[Any]) -> bool:
    """Return True if any AIMessage in *messages* contains a write_todos tool call."""
    for msg in messages:
        if isinstance(msg, AIMessage) and msg.tool_calls:
            for tc in msg.tool_calls:
                if tc.get("name") == "write_todos":
                    return True
    return False


def _reminder_in_messages(messages: list[Any]) -> bool:
    """Return True if a todo_reminder HumanMessage is already present in *messages*."""
    for msg in messages:
        if isinstance(msg, HumanMessage) and getattr(msg, "name", None) == TODO_REMINDER_MESSAGE_NAME:
            return True
    return False


def _usable_todos(state: ThreadState) -> list[Mapping[str, Any]]:
    """Return the stored todo entries this middleware can render.

    ``todos`` is a reducer channel that checkpoint writes and direct integrations
    can Overwrite with any shape, so a stored value is not guaranteed to be the
    list of mappings ``write_todos`` produces. Entries of any other shape are
    dropped: one of them would otherwise raise on every model call of the thread,
    because both hooks read this channel before the model runs.
    """
    todos = state.get("todos")
    if not isinstance(todos, list):
        return []
    return [todo for todo in todos if isinstance(todo, Mapping)]


def _format_todos(todos: Iterable[Mapping[str, Any]]) -> str:
    """Format a list of Todo items into a human-readable string."""
    lines: list[str] = []
    for todo in todos:
        status = todo.get("status", "pending")
        content = todo.get("content", "")
        lines.append(f"- [{status}] {content}")
    return "\n".join(lines)


# Fork (FORK.md §58): a question asked in plain text is a clean final answer,
# so it draws the reminder; only `ask_clarification` ends a run cleanly while
# to-dos are open. Offered only where the run has a human to answer it.
_COMPLETION_REMINDER_ASK = "If you cannot go on without the user's answer, ask your question with `ask_clarification` and stop. "


def _format_completion_reminder(todos: Iterable[Mapping[str, Any]], *, can_ask: bool = False) -> str:
    """Format a completion reminder for incomplete todo items.

    The reminder must agree with the plan-mode prompt
    (``lead_agent/agent.py::_create_todo_list_middleware``): errors, partial
    work or a blocker keep an item ``in_progress``. A reminder that demands
    every item be finished sends a model that has just reported an error it
    cannot fix back to say "done", so it lets a blocked item stay open and asks
    for the blocker to be reported plainly.

    ``can_ask`` is true for a run whose interaction policy allows
    clarification: the reminder then lets a question the model needs answered
    end the run through ``ask_clarification``. A run without a human has no
    such tool, and naming it would offer an escape from the list.
    """
    incomplete = [t for t in todos if t.get("status") != "completed"]
    incomplete_text = "\n".join(f"- [{t.get('status', 'pending')}] {t.get('content', '')}" for t in incomplete)
    return (
        "<system_reminder>\n"
        "Your todo list still has items that are not completed:\n\n"
        f"{incomplete_text}\n\n"
        "Continue working on them, and call `write_todos` to mark each item completed as soon as it is fully done. "
        "If an item is blocked by an error you cannot fix, keep it `in_progress` and say plainly in your answer "
        f"what is blocked and why. {_COMPLETION_REMINDER_ASK if can_ask else ''}Never mark or report an item completed unless it is fully done.\n"
        "</system_reminder>"
    )


def _run_can_ask(runtime: Runtime) -> bool:
    """Whether the run has a human to answer ``ask_clarification``, by its interaction policy.

    The same resolution ``ClarificationMiddleware`` applies to the call. The
    resolver raises on an unknown ``interaction_mode``; after_model must not,
    so such a run is treated as one without a human.
    """
    try:
        return resolve_run_interaction_policy({"context": getattr(runtime, "context", None)}).allows_clarification
    except ValueError:
        return False


_TOOL_CALL_FINISH_REASONS = {"tool_calls", "function_call"}


def _has_tool_call_intent_or_error(message: AIMessage) -> bool:
    """Return True when an AIMessage is not a clean final answer.

    Todo completion reminders should only fire when the model has produced a
    plain final response. Provider/tool parsing details have moved across
    LangChain versions and integrations, so keep all tool-intent/error signals
    behind this helper instead of checking one concrete field at the call site.
    """
    if message.tool_calls:
        return True

    if getattr(message, "invalid_tool_calls", None):
        return True

    # Backward/provider compatibility: some integrations preserve raw or legacy
    # tool-call intent in additional_kwargs even when structured tool_calls is
    # empty. If this helper changes, update the matching sentinel test
    # `TestToolCallIntentOrError.test_langchain_ai_message_tool_fields_are_explicitly_handled`;
    # if that test fails after a LangChain upgrade, review this helper so new
    # tool-call/error fields are not silently treated as clean final answers.
    additional_kwargs = getattr(message, "additional_kwargs", {}) or {}
    if additional_kwargs.get("tool_calls") or additional_kwargs.get("function_call"):
        return True

    response_metadata = getattr(message, "response_metadata", {}) or {}
    return response_metadata.get("finish_reason") in _TOOL_CALL_FINISH_REASONS


class TodoMiddleware(TodoListMiddleware):
    """Extends TodoListMiddleware with `write_todos` context-loss detection.

    When the original `write_todos` tool call has been truncated from the message
    history (e.g., after summarization), the model loses awareness of the current
    todo list. This middleware detects that gap in `before_model` / `abefore_model`
    and injects a reminder message so the model can continue tracking progress.
    """

    state_schema = ThreadState

    @property
    def _todo_capability_enabled(self) -> bool:
        """False when authorization Layer 1 narrowed away this build's ``write_todos``.

        An empty narrowed ``tools`` disables the middleware's todo behavior for
        the build: no system-prompt injection, no context-loss or completion
        reminders, no ``jump_to: model`` — the model cannot call a tool that is
        not bound, so demanding updates wastes model rounds against an
        unreachable tool. Keyed off instance state so the state-preserving
        copy chain carries the degradation automatically and the caller-owned
        instance is never touched.
        """
        return bool(getattr(self, "tools", None))

    def release_policy_parameters(self) -> dict[str, object]:
        from deerflow_extension_api import canonical_hash

        return {
            "system_prompt_hash": canonical_hash(self.system_prompt),
            "tool_description_hash": canonical_hash(self.tool_description),
            # The reminder is model-facing text like the prompt: a rewording
            # changes what a run does, so it moves the assembly fingerprint.
            # Both variants: an interactive run's reminder also offers ask_clarification.
            "completion_reminder_hash": canonical_hash([_format_completion_reminder([]), _format_completion_reminder([], can_ask=True)]),
            "state_channel": "todos",
            "skip_completion_reminder_on_length_cap": True,
            "skip_completion_reminder_on_safety_cap": True,
            # Every stop_reason that suppresses reminders, for the stop-reason
            # inventory test. Only the run-level reasons are read from
            # runtime.context; provider stops are matched by response marker.
            "completion_reminder_hard_stop_reasons": [*_COMPLETION_REMINDER_RUN_STOP_REASONS, *_COMPLETION_REMINDER_RESPONSE_STOP_MARKERS],
            "completion_reminder_response_stop_markers": dict(_COMPLETION_REMINDER_RESPONSE_STOP_MARKERS),
        }

    @override
    def before_model(
        self,
        state: ThreadState,
        runtime: Runtime,
    ) -> dict[str, Any] | None:
        """Inject a todo-list reminder when write_todos has left the context window."""
        if not self._todo_capability_enabled:
            # write_todos was denied for this build; context-loss detection only
            # exists to protect todo state the model cannot update anyway.
            return None
        todos = _usable_todos(state)
        if not todos:
            return None

        messages = state.get("messages") or []
        if _todos_in_messages(messages):
            # write_todos is still visible in context — nothing to do.
            return None

        if _reminder_in_messages(messages):
            # A reminder was already injected and hasn't been truncated yet.
            return None

        # The todo list exists in state but the original write_todos call is gone.
        # Inject a reminder as a HumanMessage so the model stays aware.
        formatted = _format_todos(todos)
        reminder = HumanMessage(
            name=TODO_REMINDER_MESSAGE_NAME,
            additional_kwargs={"hide_from_ui": True},
            content=(
                "<system_reminder>\n"
                "Your todo list from earlier is no longer visible in the current context window, "
                "but it is still active. Here is the current state:\n\n"
                f"{formatted}\n\n"
                "Continue tracking and updating this todo list as you work. "
                "Call `write_todos` whenever the status of any item changes.\n"
                "</system_reminder>"
            ),
        )
        return {"messages": [reminder]}

    @override
    async def abefore_model(
        self,
        state: ThreadState,
        runtime: Runtime,
    ) -> dict[str, Any] | None:
        """Async version of before_model."""
        return self.before_model(state, runtime)

    # Maximum number of completion reminders before allowing the agent to exit.
    # This prevents infinite loops when the agent cannot make further progress.
    _MAX_COMPLETION_REMINDERS = 2
    # Hard cap for per-run reminder bookkeeping in long-lived middleware instances.
    _MAX_COMPLETION_REMINDER_KEYS = 4096

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, **kwargs)
        self._lock = threading.Lock()
        self._pending_completion_reminders: dict[tuple[str, str], list[str]] = {}
        self._completion_reminder_counts: dict[tuple[str, str], int] = {}
        self._completion_reminder_touch_order: dict[tuple[str, str], int] = {}
        self._completion_reminder_next_order = 0

    @staticmethod
    def _pending_key(runtime: Runtime) -> tuple[str, str]:
        return context_scope(runtime, "thread_id"), context_scope(runtime, "run_id")

    def _touch_completion_reminder_key_locked(self, key: tuple[str, str]) -> None:
        self._completion_reminder_next_order += 1
        self._completion_reminder_touch_order[key] = self._completion_reminder_next_order

    def _completion_reminder_keys_locked(self) -> set[tuple[str, str]]:
        keys = set(self._pending_completion_reminders)
        keys.update(self._completion_reminder_counts)
        keys.update(self._completion_reminder_touch_order)
        return keys

    def _drop_completion_reminder_key_locked(self, key: tuple[str, str]) -> None:
        self._pending_completion_reminders.pop(key, None)
        self._completion_reminder_counts.pop(key, None)
        self._completion_reminder_touch_order.pop(key, None)

    def _prune_completion_reminder_state_locked(self, protected_key: tuple[str, str]) -> None:
        keys = self._completion_reminder_keys_locked()
        overflow = len(keys) - self._MAX_COMPLETION_REMINDER_KEYS
        if overflow <= 0:
            return

        candidates = [key for key in keys if key != protected_key]
        candidates.sort(key=lambda key: self._completion_reminder_touch_order.get(key, 0))
        for key in candidates[:overflow]:
            self._drop_completion_reminder_key_locked(key)

    def _queue_completion_reminder(self, runtime: Runtime, reminder: str) -> None:
        key = self._pending_key(runtime)
        with self._lock:
            self._pending_completion_reminders.setdefault(key, []).append(reminder)
            self._completion_reminder_counts[key] = self._completion_reminder_counts.get(key, 0) + 1
            self._touch_completion_reminder_key_locked(key)
            self._prune_completion_reminder_state_locked(protected_key=key)

    def _completion_reminder_count_for_runtime(self, runtime: Runtime) -> int:
        key = self._pending_key(runtime)
        with self._lock:
            return self._completion_reminder_counts.get(key, 0)

    def _drain_completion_reminders(self, runtime: Runtime) -> list[str]:
        key = self._pending_key(runtime)
        with self._lock:
            reminders = self._pending_completion_reminders.pop(key, [])
            if reminders or key in self._completion_reminder_counts:
                self._touch_completion_reminder_key_locked(key)
            return reminders

    def _restore_completion_reminders(self, runtime: Runtime, reminders: list[str]) -> None:
        """Requeue reminders taken for a model call that raised.

        LLMErrorHandlingMiddleware sits outside this middleware and retries a
        failed call by running this wrap again, so the retry must still find
        the reminder. The count is not bumped again: it was spent when the
        reminder was queued. A run whose reminder state was dropped meanwhile
        stays dropped.
        """
        if not reminders:
            return
        key = self._pending_key(runtime)
        with self._lock:
            if key not in self._completion_reminder_counts:
                return
            queued = self._pending_completion_reminders.setdefault(key, [])
            queued[:0] = [reminder for reminder in reminders if reminder not in queued]
            self._touch_completion_reminder_key_locked(key)

    def _clear_other_run_completion_reminders(self, runtime: Runtime) -> None:
        thread_id, current_run_id = self._pending_key(runtime)
        with self._lock:
            for key in self._completion_reminder_keys_locked():
                if key[0] == thread_id and key[1] != current_run_id:
                    self._drop_completion_reminder_key_locked(key)

    def _clear_current_run_completion_reminders(self, runtime: Runtime) -> None:
        key = self._pending_key(runtime)
        with self._lock:
            self._drop_completion_reminder_key_locked(key)

    @override
    def before_agent(self, state: ThreadState, runtime: Runtime) -> dict[str, Any] | None:
        self._clear_other_run_completion_reminders(runtime)
        return None

    @override
    async def abefore_agent(self, state: ThreadState, runtime: Runtime) -> dict[str, Any] | None:
        self._clear_other_run_completion_reminders(runtime)
        return None

    @hook_config(can_jump_to=["model"])
    @override
    def after_model(
        self,
        state: ThreadState,
        runtime: Runtime,
    ) -> dict[str, Any] | None:
        """Prevent premature agent exit when todo items are still incomplete.

        In addition to the base class check for parallel ``write_todos`` calls,
        this override intercepts model responses that have no tool calls while
        there are still incomplete todo items. It injects a reminder
        ``HumanMessage`` and jumps back to the model node so the agent
        continues working through the todo list.

        A retry cap of ``_MAX_COMPLETION_REMINDERS`` (default 2) prevents
        infinite loops when the agent cannot make further progress.
        """
        if not self._todo_capability_enabled:
            # write_todos was denied for this build: no completion reminders and
            # no jump_to — the model cannot update todos through an unbound tool.
            return None

        # Guards run before this reversed after_model hook. They strip tool
        # calls and stamp loop/token/safety/model-length stops. Check before
        # the parent hook so its parallel-write retry cannot override a stop.
        context = getattr(runtime, "context", None)
        if isinstance(context, dict) and context.get("stop_reason") in _COMPLETION_REMINDER_RUN_STOP_REASONS:
            return None
        messages = state.get("messages") or []
        last_ai = next((m for m in reversed(messages) if isinstance(m, AIMessage)), None)
        termination_metadata = (last_ai.additional_kwargs or {}) if last_ai else {}
        if any(termination_metadata.get(marker) for marker in _COMPLETION_REMINDER_RESPONSE_STOP_MARKERS.values()):
            return None

        # 1. Preserve base class logic (parallel write_todos detection).
        base_result = super().after_model(state, runtime)
        if base_result is not None:
            return base_result

        # 2. Only intervene when the agent wants to exit cleanly. Tool-call
        # intent or tool-call parse errors should be handled by the tool path
        # instead of being masked by todo reminders.
        if not last_ai or _has_tool_call_intent_or_error(last_ai):
            return None

        if termination_metadata.get("deerflow_error_fallback"):
            return None

        # 3. Allow exit when all todos are completed or there are no todos.
        todos = _usable_todos(state)
        if not todos or all(t.get("status") == "completed" for t in todos):
            return None

        # 4. Enforce a reminder cap to prevent infinite re-engagement loops.
        if self._completion_reminder_count_for_runtime(runtime) >= self._MAX_COMPLETION_REMINDERS:
            return None

        # 5. Queue a reminder for the next model request and jump back. We must
        # not persist this control prompt as a normal HumanMessage, otherwise it
        # can leak into user-visible message streams and saved transcripts.
        self._queue_completion_reminder(runtime, _format_completion_reminder(todos, can_ask=_run_can_ask(runtime)))
        return {"jump_to": "model"}

    @override
    @hook_config(can_jump_to=["model"])
    async def aafter_model(
        self,
        state: ThreadState,
        runtime: Runtime,
    ) -> dict[str, Any] | None:
        """Async version of after_model."""
        return self.after_model(state, runtime)

    @staticmethod
    def _format_pending_completion_reminders(reminders: list[str]) -> str:
        return "\n\n".join(dict.fromkeys(reminders))

    def _inject_completion_reminders(self, request: ModelRequest, reminders: list[str]) -> ModelRequest:
        if not reminders:
            return request
        new_messages = [
            *request.messages,
            HumanMessage(
                content=self._format_pending_completion_reminders(reminders),
                name="todo_completion_reminder",
                additional_kwargs={"hide_from_ui": True},
            ),
        ]
        return request.override(messages=new_messages)

    @override
    def wrap_model_call(
        self,
        request: ModelRequest,
        handler: Callable[[ModelRequest], ModelResponse],
    ) -> ModelCallResult:
        if not self._todo_capability_enabled:
            # write_todos was denied for this build: no system-prompt injection
            # and no completion reminders for a tool the model cannot call.
            return handler(request)
        # The base class appends the `write_todos` system prompt to the request;
        # without calling it the model is never told about the todo list feature.
        # Augment with pending completion reminders on the request that already
        # carries the injected system prompt.
        reminders = self._drain_completion_reminders(request.runtime)
        try:
            return super().wrap_model_call(request, lambda req: handler(self._inject_completion_reminders(req, reminders)))
        except Exception:
            self._restore_completion_reminders(request.runtime, reminders)
            raise

    @override
    async def awrap_model_call(
        self,
        request: ModelRequest,
        handler: Callable[[ModelRequest], Awaitable[ModelResponse]],
    ) -> ModelCallResult:
        if not self._todo_capability_enabled:
            # See wrap_model_call: capability denied — pass the request through.
            return await handler(request)

        # See wrap_model_call: preserve the base class system-prompt injection.
        reminders = self._drain_completion_reminders(request.runtime)

        async def augmented_handler(req: ModelRequest) -> ModelResponse:
            return await handler(self._inject_completion_reminders(req, reminders))

        try:
            return await super().awrap_model_call(request, augmented_handler)
        except Exception:
            self._restore_completion_reminders(request.runtime, reminders)
            raise

    @override
    def after_agent(self, state: ThreadState, runtime: Runtime) -> dict[str, Any] | None:
        self._clear_current_run_completion_reminders(runtime)
        return None

    @override
    async def aafter_agent(self, state: ThreadState, runtime: Runtime) -> dict[str, Any] | None:
        self._clear_current_run_completion_reminders(runtime)
        return None
