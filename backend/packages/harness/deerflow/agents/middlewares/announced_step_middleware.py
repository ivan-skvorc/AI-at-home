"""One automatic "Continue" when a local model announces a step and stops.

Local models end a turn on "Now let me run the tests:" without making the call.
The run then ends, and the person types "Continue" to get the step they were
just told about. This middleware sends that word once. In the one published
test (github.com/warpdotdev/warp/issues/12909: one tester, one session, a
Qwen3.8-27B) the plain word restarted the model, a prompt note against the
habit never did, and the word sent after a real final answer made the model
start work nobody had asked for, every time. So the decision is a narrow rule
on the last sentence, and a miss is cheaper than a false hit. The dearest false
hit is a reply that asks the user something: the model reads the word as a yes.
So a question or a request anywhere in the reply rules it out, and so does a
call the user rejected, or nobody approved, earlier in the turn: after "do not
retry without new user authorization" the word would be that authorization.

The rule reads English only. A reply in another language ends the turn as it
always did: the run is not worse off, it just gets no help.

It is built only for a model on the Ollama client that can call tools, and
only when ``harness_guard.continue_announced_step`` is on. A reply that a hosted
fallback wrote is left alone. It honors the stops of ``TodoMiddleware``'s
completion reminder (a loop, token or spend cap, a provider stop, an error
fallback, a tool call).

``CompletionReviewMiddleware`` calls it at the start of its own ``after_model``.
A hook of its own would be one more graph step in every model turn, and each
local run would reach its step limit about 5 percent earlier. Only without a
completion review does it stand in the chain itself, at the same place, before
``TodoMiddleware``. ``after_model`` runs in reverse: an open to-do list asks
first, and the one completion review of a run is kept for the answer that
follows.

Visible, not silent: the reply keeps its words and gets a stamp, which the chat
shows as a line under it. "Continue." stays in the thread as a hidden message,
so a retried call still carries it, and the next run of the same turn (after an
approval) can see that the turn was continued. Only when a compaction removed
that message and an approval then started a new run is the turn continued a
second time, which costs one more local call.
"""

from __future__ import annotations

import logging
import re
from typing import Any, override

from deerflow_extension_api import ContentKind, provenance_kwargs
from langchain.agents.middleware import AgentMiddleware
from langchain.agents.middleware.types import hook_config
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from langgraph.runtime import Runtime

from deerflow.agents.middlewares.message_utils import genuine_user_turn_id, is_genuine_user_message
from deerflow.agents.middlewares.model_response import finish_reason
from deerflow.agents.middlewares.todo_middleware import (
    _COMPLETION_REMINDER_RESPONSE_STOP_MARKERS,
    _COMPLETION_REMINDER_RUN_STOP_REASONS,
    _TODO_TERMINAL_STATUSES,
    _has_tool_call_intent_or_error,
    _stored_todo_status,
    _usable_todos,
)
from deerflow.agents.middlewares.tool_result_meta import has_refused_approval
from deerflow.models.local import is_ollama_model
from deerflow.utils.llm_text import strip_think_blocks
from deerflow.utils.messages import AUTO_CONTINUE_MESSAGE_NAME, AUTO_CONTINUED_KEY, message_to_text

logger = logging.getLogger(__name__)

#: The word of the published test. A longer text would be a prompt note, and
#: those did not help.
CONTINUE_TEXT = "Continue."
#: Run-context key: the user message whose turn this run already continued.
#: Compaction keeps the current request and may summarize the "Continue." after
#: it, and then the messages alone would allow a second one.
_CONTINUED_TURN_CONTEXT_KEY = "__auto_continued_turn"
#: What the Ollama client writes as ``model_provider`` into each finished reply.
#: Another name there, or none (Codex), means that a hosted fallback answered.
_LOCAL_PROVIDER = "ollama"

LEAD_WORDS = ("now", "next", "first", "then", "so", "ok", "okay", "alright", "great", "good", "perfect")
OPENERS = ("let me", "I'll", "I will", "I'm going to", "I am going to")
FILLERS = ("now", "first", "also", "quickly", "just", "then", "go ahead and")
# What an agent does with a tool. Left out on purpose, because they end real
# answers: know, explain, summarize, use, do, keep, wait, stop, remember.
WORK_VERBS = (
    *("read", "check", "look", "open", "view", "inspect", "examine", "list", "search", "find", "fetch", "download"),
    *("run", "rerun", "re-run", "execute", "test", "verify", "build", "rebuild", "render", "compile", "install", "start", "launch"),
    *("create", "write", "add", "update", "edit", "fix", "replace", "remove", "rename", "implement", "refactor", "generate", "load", "convert"),
    *("analyse", "analyze", "investigate", "debug", "measure", "calculate", "compute", "gather", "continue", "proceed", "retry", "try"),
)
# A reply that speaks to the user may wait for an answer, wherever it does so.
# "I'll help you with ..." is the exception: local models open with it.
ADDRESS_WORDS = ("you", "your", "yours", "please")
# A request that names nobody: "Waiting for confirmation." Looked for before the
# last sentence, which may hold such a word itself ("I'll write the reply.").
REQUEST_WORDS = ("tell me", "send me", "let me know", "reply", "confirmation", "approval")
# "I'll run it once the upload is done" is a promise for later. Not applied to
# "let me": "Let me check if the header exists" is the step itself.
LATER_WORDS = (
    *("if", "once", "when", "whenever", "as soon as", "before", "after", "unless", "until", "later", "future", "tomorrow", "next time", "next message"),
    *("always", "every", "each", "daily", "from now on", "going forward", "minute", "minutes", "hour", "hours"),
)
MAX_SENTENCE_CHARS = 200


def _any_of(words: tuple[str, ...]) -> str:
    return "(?:" + "|".join(re.escape(word) for word in words) + ")"


_ANNOUNCEMENT_RE = re.compile(
    rf"(?:{_any_of(LEAD_WORDS)}\b[,.!:]?\s+){{0,2}}(?P<opener>{_any_of(OPENERS)})\s+(?:{_any_of(FILLERS)}\s+)*(?!add\s+that\b){_any_of(WORK_VERBS)}\b",
    re.IGNORECASE,
)
_ADDRESS_RE = re.compile(rf"\?|(?<!\bhelp )\b{_any_of(ADDRESS_WORDS)}\b", re.IGNORECASE)
_REQUEST_RE = re.compile(rf"\b{_any_of(REQUEST_WORDS)}\b", re.IGNORECASE)
_LATER_RE = re.compile(rf"\b{_any_of(LATER_WORDS)}\b|\bthen\W*$", re.IGNORECASE)
_CODE_BLOCK_RE = re.compile(r"(```|~~~).*?\1", re.DOTALL)
# A list item, heading, quote, table row or code fence: part of a structure the
# answer laid out, not a sentence the model ended on.
_STRUCTURE_RE = re.compile(r"[-*+]\s|\d+[.)]\s|#|>|\||```|~~~")
_SENTENCE_END_RE = re.compile(r"(?<=[.!?:\u2026])\s+")
_EMPHASIS = str.maketrans("", "", "*_")


def _plain(text: str) -> str:
    return text.replace("\u2019", "'").translate(_EMPHASIS).strip()


def announces_step(text: str, *, tool_called: bool) -> bool:
    """Whether *text* ends on a sentence that announces the model's own next step (English only).

    ``tool_called`` says whether the current turn already holds a tool call.
    Without one, "I will ..." is as likely the end of a letter, a translation or
    a promise ("Understood. I'll write in German."), and only "let me" counts.
    """
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    if not lines or _STRUCTURE_RE.match(lines[-1]) or any(text.count(fence) % 2 for fence in ("```", "~~~")):
        return False
    sentence = _SENTENCE_END_RE.split(_plain(lines[-1]))[-1]
    prose = _plain(_CODE_BLOCK_RE.sub("\n", text))
    if len(sentence) > MAX_SENTENCE_CHARS or _ADDRESS_RE.search(prose) or _REQUEST_RE.search(prose.removesuffix(sentence)):
        return False
    announcement = _ANNOUNCEMENT_RE.match(sentence)
    if announcement is None:
        return False
    return announcement["opener"].lower() == "let me" or (tool_called and _LATER_RE.search(sentence) is None)


def _turn_messages(messages: list[Any]) -> list[Any]:
    start = next((index for index in range(len(messages) - 1, -1, -1) if is_genuine_user_message(messages[index])), -1)
    return messages[start + 1 :]


class AnnouncedStepMiddleware(AgentMiddleware):
    """Send a local model one "Continue." per user message when its reply only announces a step."""

    @classmethod
    def from_app_config(cls, app_config: Any, model_name: str | None) -> AnnouncedStepMiddleware | None:
        """Build for the run's model, or ``None`` when the setting or the model rules it out."""
        harness_guard = getattr(app_config, "harness_guard", None)
        if not (getattr(harness_guard, "enabled", False) and getattr(harness_guard, "continue_announced_step", False)):
            return None
        model = app_config.get_model_config(model_name) if model_name else None
        if not is_ollama_model(model) or getattr(model, "supports_tools", True) is False:
            return None
        return cls()

    def release_policy_parameters(self) -> dict[str, object]:
        from deerflow_extension_api import canonical_hash

        return {
            "continue_text": CONTINUE_TEXT,
            "continues_per_user_message": 1,
            "max_sentence_chars": MAX_SENTENCE_CHARS,
            "sentence_rule_hash": canonical_hash([rule.pattern for rule in (_ANNOUNCEMENT_RE, _ADDRESS_RE, _REQUEST_RE, _LATER_RE, _STRUCTURE_RE)]),
            "i_will_needs_a_tool_call": True,
            "reply_provider": _LOCAL_PROVIDER,
            # Reused from TodoMiddleware: a change there changes this gate too.
            "run_stop_reasons": list(_COMPLETION_REMINDER_RUN_STOP_REASONS),
            "response_stop_markers": dict(_COMPLETION_REMINDER_RESPONSE_STOP_MARKERS),
            "todo_terminal_statuses": sorted(_TODO_TERMINAL_STATUSES),
        }

    @hook_config(can_jump_to=["model"])
    @override
    def after_model(self, state: Any, runtime: Runtime) -> dict[str, Any] | None:
        context = getattr(runtime, "context", None)
        context = context if isinstance(context, dict) else {}
        if context.get("is_subagent") or context.get("stop_reason") in _COMPLETION_REMINDER_RUN_STOP_REASONS:
            return None
        messages = state.get("messages") or []
        reply = messages[-1] if messages else None
        if not isinstance(reply, AIMessage) or _has_tool_call_intent_or_error(reply) or finish_reason(reply) not in (None, "stop"):
            return None
        if (reply.response_metadata or {}).get("model_provider") != _LOCAL_PROVIDER:
            return None
        metadata = reply.additional_kwargs or {}
        if metadata.get("deerflow_error_fallback") or any(metadata.get(marker) for marker in _COMPLETION_REMINDER_RESPONSE_STOP_MARKERS.values()):
            return None
        if any(_stored_todo_status(todo) not in _TODO_TERMINAL_STATUSES for todo in _usable_todos(state)):
            return None
        in_turn = _turn_messages(messages)
        if has_refused_approval(in_turn):
            return None
        if not announces_step(strip_think_blocks(message_to_text(reply)), tool_called=any(isinstance(message, ToolMessage) for message in in_turn)):
            return None
        turn = genuine_user_turn_id(messages) or ""
        if context.get(_CONTINUED_TURN_CONTEXT_KEY) == turn or any(isinstance(message, HumanMessage) and message.name == AUTO_CONTINUE_MESSAGE_NAME for message in in_turn):
            return None

        context[_CONTINUED_TURN_CONTEXT_KEY] = turn
        stamped = reply.model_copy(update={"additional_kwargs": {**metadata, AUTO_CONTINUED_KEY: True}})
        self._record(context, stamped)
        logger.info("The model announced a step and made no call; continuing the run once (message %s)", reply.id)
        follow_up = HumanMessage(
            content=CONTINUE_TEXT,
            name=AUTO_CONTINUE_MESSAGE_NAME,
            additional_kwargs={"hide_from_ui": True, **provenance_kwargs(ContentKind.MIDDLEWARE_INJECTION, AUTO_CONTINUE_MESSAGE_NAME)},
        )
        return {"messages": [stamped, follow_up], "jump_to": "model"}

    @hook_config(can_jump_to=["model"])
    @override
    async def aafter_model(self, state: Any, runtime: Runtime) -> dict[str, Any] | None:
        return self.after_model(state, runtime)

    @staticmethod
    def _record(context: dict[str, Any], stamped: AIMessage) -> None:
        """Put the stamp into the run history too, which wrote the reply before this hook ran.

        The checkpoint copy carries it only until the next compaction, and a
        small window compacts often, sometimes in the same run.
        """
        journal = context.get("__run_journal")
        if journal is None:
            return
        try:
            journal.record_auto_continued_response(stamped)
        except Exception:
            logger.warning("The automatic Continue could not be recorded in the run history; the run is unaffected", exc_info=True)
