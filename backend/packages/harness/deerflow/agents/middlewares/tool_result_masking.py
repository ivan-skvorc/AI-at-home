"""Decide which old tool results a model request can carry as a one-line pointer (fork, roadmap item 70).

A long run is mostly tool results the model has already used: file listings,
pages, logs. On a small window they push out the conversation, and compacting
them costs a summary call on the same slow model and loses detail. A pointer
costs a line and loses nothing, because it names the file that holds the text.

This module is the decision only, without I/O. The middleware
(``tool_result_masking_middleware``) checks or writes the files and rewrites the
request; ``summarization_middleware`` uses the same plan to count what the next
request will really carry, so compaction waits for what is left after masking.

**Why the boundary moves in steps.** Providers and local servers reuse the
work for the part of a request that has the same bytes as the last one. Masking
one more result on every turn would change the start of the request on every
turn, and a local model would read the whole conversation again each time. So
nothing here may depend on a turn made since the last step:

- the boundary is found by replaying the turns of the message list, and moves by
  several turns at once (``step_turns``, or enough to free half of the room that
  visible results may take);
- the files that stay visible are the ones named by the newest user message or
  by the tool calls of the turn at which the boundary last moved;
- so are the results the model had to fetch a second time, as of that turn.

A call made later in the step names files the model chose while it already saw
the pointer, so leaving that result masked takes nothing away from it.

**Why a result that was fetched again stays.** The pointer says to read the file
again when it is needed. A file the work keeps coming back to would be masked
and read again every few turns, and LoopDetectionMiddleware counts equal calls
with equal results: it warned at the third read and ended the run at the fifth.
"""

from __future__ import annotations

import posixpath
import re
from collections.abc import Iterator, Mapping, Sequence
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any

from langchain_core.messages import AIMessage, ToolMessage

from deerflow.agents.middlewares.context_window_guard_middleware import ELIDED_TOOL_RESULT_PREFIX
from deerflow.agents.middlewares.input_sanitization_middleware import neutralize_untrusted_tags
from deerflow.agents.middlewares.message_utils import latest_genuine_user_message
from deerflow.agents.middlewares.skill_context import (
    SKILL_CONTEXT_DENIED_KEY,
    SKILL_CONTEXT_ENTRY_KEY,
    SKILL_PAGE_READ_KEY,
    _is_tool_error_text,
    _normalize_under_root,
    _tool_call_path,
)
from deerflow.agents.middlewares.tool_call_args import ToolCallOccurrence, pair_tool_call_results
from deerflow.agents.middlewares.tool_output_budget_middleware import _VIRTUAL_OUTPUTS_BASE, _sanitize_tool_name, _split_budgetable_content
from deerflow.agents.middlewares.tool_result_meta import APPROVED_ARGS_KEY, TOOL_META_KEY
from deerflow.agents.middlewares.tool_transform_meta import read_tool_transforms
from deerflow.config.summarization_config import DEFAULT_SKILL_FILE_READ_TOOL_NAMES
from deerflow.config.tool_output_config import ToolOutputConfig, ToolResultMaskingConfig
from deerflow.constants import CONVERSATION_TOOL_NAME, DEFAULT_SKILLS_CONTAINER_PATH
from deerflow.sandbox.lease import get_sandbox_lease_manager, sandbox_lease_owner
from deerflow.sandbox.overwrite import unwrap_sandbox
from deerflow.sandbox.recovery import supports_instance_recovery
from deerflow.sandbox.sandbox_provider import get_initialized_sandbox_provider
from deerflow.utils.context_budget import READ_FILE_SHARE, estimate_tokens, resolve_context_budget
from deerflow.utils.messages import get_original_user_content_text

if TYPE_CHECKING:
    from deerflow.sandbox.sandbox import Sandbox

MASKED_TOOL_RESULT_PREFIX = "[Old tool result masked to save context:"

# Visible results may fill this share of the prompt space; past it the older ones
# are masked before their turns are up. Turn counts alone come too late on a small
# window: a synced 32K model compacts at 10,118 tokens, about eight ordinary
# results, and would spend a summary call on the very text a pointer stands in
# for. The simulated run of 40 tool calls in test_tool_result_masking_middleware.py
# needed no compaction with this share for pages of 30 to 200 lines, and two to
# four with 0.25 to 0.35 for the longer ones (measured 2026-12-31).
VISIBLE_RESULTS_SHARE = 0.2
# The result the model is about to read, and the one before it. The one before
# goes too when the two alone fill twice the room: they would start a compaction
# on every turn, as two whole-file reads of 24,000 characters do on a 32K model.
MIN_VISIBLE_TURNS = 2

# Results that are not raw material: the user's own words and approvals, reports
# another agent wrote for this one, and the run's own to-do list. Each is short
# for what it says and cannot be produced again by reading a file.
NEVER_MASKED_TOOLS = frozenset(
    {
        "ask_clarification",
        "batch_task",
        "computer_request_takeover",
        "get_background_task",
        "invoke_acp_agent",
        "manage_current_work",
        "read_batch_result",
        "task",
        "write_todos",
        CONVERSATION_TOOL_NAME,
    }
)
# Stamps that mark such a result, or a skill page, whatever the tool is called.
# "subagent_status" is subagents.status_contract.SUBAGENT_STATUS_KEY, spelled out
# because that package imports this one.
_NEVER_MASKED_STAMPS = ("subagent_status", APPROVED_ARGS_KEY, SKILL_CONTEXT_ENTRY_KEY, SKILL_CONTEXT_DENIED_KEY, SKILL_PAGE_READ_KEY)

# The argument that says most about a call, in the order to look for it. A
# search is told apart by what it looked for, not by the folder it looked in.
_MAIN_ARGUMENTS = ("url", "query", "command", "pattern", "path", "file_path", "filepath", "name")
_MAX_ARGUMENT_CHARS = 100
_MAX_NAME_CHARS = 64
# A path is named in full or not at all: a shortened one cannot be opened.
_MAX_PATH_CHARS = 300
# Enough of an argument to find the file names in it; a write_file body is not
# searched to its end.
_MAX_SEARCHED_CHARS = 2_000
_CONTROL_OR_SPACE = re.compile(r"[\s\x00-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202e\u2066-\u2069]+")
_PATH_CHAR = r"[\w./-]"


@dataclass(frozen=True, slots=True)
class MaskedResult:
    """One tool result the request can do without."""

    #: Position of the ToolMessage in the planned message list.
    index: int
    message: ToolMessage
    call: ToolCallOccurrence
    #: What the model would see without masking.
    text: str
    #: The file this call read, when it was a file read.
    read_path: str | None
    #: Where ToolOutputBudgetMiddleware saved the full output, and how long that was.
    saved_path: str | None
    saved_chars: int | None


@dataclass(frozen=True, slots=True)
class ToolResultMaskingPolicy:
    """The masking rules of one agent build."""

    config: ToolResultMaskingConfig
    storage_subdir: str
    read_tool_names: frozenset[str]
    skills_root: str

    @classmethod
    def from_app_config(cls, app_config: Any) -> ToolResultMaskingPolicy | None:
        """The configured rules, or ``None`` when masking is off."""
        tool_output = getattr(app_config, "tool_output", None)
        if not isinstance(tool_output, ToolOutputConfig) or not tool_output.enabled or not tool_output.masking.enabled:
            return None
        names = getattr(getattr(app_config, "summarization", None), "skill_file_read_tool_names", None)
        root = getattr(getattr(app_config, "skills", None), "container_path", None)
        return cls(
            config=tool_output.masking,
            storage_subdir=tool_output.storage_subdir,
            read_tool_names=frozenset(names if isinstance(names, (list, tuple, set, frozenset)) else DEFAULT_SKILL_FILE_READ_TOOL_NAMES),
            skills_root=posixpath.normpath(root if isinstance(root, str) and root else DEFAULT_SKILLS_CONTAINER_PATH),
        )

    def policy_parameters(self) -> dict[str, object]:
        return {
            "config": self.config.model_dump(mode="python"),
            "storage_subdir": self.storage_subdir,
            "read_tool_names": sorted(self.read_tool_names),
            "skills_root": self.skills_root,
            "never_masked_tools": sorted(NEVER_MASKED_TOOLS),
            "visible_results_share": VISIBLE_RESULTS_SHARE,
            "min_visible_turns": MIN_VISIBLE_TURNS,
            "refetched_results_share": READ_FILE_SHARE,
        }

    def prompt_tokens_for(self, model: Any, app_config: Any) -> int | None:
        """The prompt space of *model*, or ``None`` when its requests are left alone.

        The declared window is compared with the limit, not the prompt space,
        so the limit reads the same as the number on the model's page. A model
        with an unknown window is left alone: it may well be a large one.
        """
        budget = resolve_context_budget(model, app_config)
        return budget.prompt_tokens if budget is not None and budget.context_window < self.config.max_window_tokens else None

    def plan(self, messages: Sequence[Any], prompt_tokens: int) -> list[MaskedResult]:
        """Every result to mask in *messages*, oldest first, for a model with *prompt_tokens* of prompt space.

        A pure function of its arguments. Results fetched again may fill as much
        as the largest single file read.
        """
        turn_indexes = [index for index, message in enumerate(messages) if isinstance(message, AIMessage) and message.tool_calls]
        if len(turn_indexes) < 2:
            return []
        turn_of = {index: turn for turn, index in enumerate(turn_indexes)}
        positions = {id(message): index for index, message in enumerate(messages) if isinstance(message, ToolMessage)}
        calls = pair_tool_call_results(messages)
        found = [result for call in calls if (result := self._maskable(call, positions)) is not None]
        turns: list[list[tuple[MaskedResult, int]]] = [[] for _ in turn_indexes]
        for result in found:
            turns[turn_of[result.call.index]].append((result, estimate_tokens(result.text)))
        boundary = replay_boundary(
            turns,
            keep=self.config.keep_turns,
            step=self.config.step_turns,
            room=int(prompt_tokens * VISIBLE_RESULTS_SHARE),
            refetch_room=int(prompt_tokens * READ_FILE_SHARE),
        )
        old = [result for result in found if turn_of[result.call.index] < boundary.masked]
        if not old:
            return []
        kept = _results_about_named_files(messages, found, turn_indexes[boundary.decided_at]) | boundary.fetched_again
        return [result for result in old if id(result.message) not in kept]

    def _maskable(self, call: ToolCallOccurrence, positions: Mapping[int, int]) -> MaskedResult | None:
        message = call.result
        if message is None or call.name in NEVER_MASKED_TOOLS or message.name in NEVER_MASKED_TOOLS or _is_error(message):
            return None
        stamps = message.additional_kwargs if isinstance(message.additional_kwargs, Mapping) else {}
        if any(key in stamps for key in _NEVER_MASKED_STAMPS):
            return None
        text = plain_text(message.content)
        if text is None or len(text) <= self.config.min_chars or text.startswith((MASKED_TOOL_RESULT_PREFIX, ELIDED_TOOL_RESULT_PREFIX)):
            return None
        read_path = None
        if call.name in self.read_tool_names and (path := _tool_call_path(call.tool_call)) is not None:
            # Skill pages are instructions, and other middlewares restore them
            # by the stamp on the visible read. A read from before the stamps
            # existed is recognised by its path, as summarisation does.
            if _normalize_under_root(path, self.skills_root) is not None:
                return None
            read_path = nameable_path(posixpath.normpath(path))
        saved_path, saved_chars = self._saved_output(message, text)
        return MaskedResult(index=positions[id(message)], message=message, call=call, text=text, read_path=read_path, saved_path=saved_path, saved_chars=saved_chars)

    def _saved_output(self, message: ToolMessage, text: str) -> tuple[str | None, int | None]:
        """The file named by ToolOutputBudgetMiddleware's preview, trusted only on a result it stamped."""
        if not any(entry["kind"] == "externalized" and entry.get("by") == "ToolOutputBudgetMiddleware" for entry in read_tool_transforms(message)):
            return None, None
        directory = re.escape(f"{_VIRTUAL_OUTPUTS_BASE}/{self.storage_subdir}/")
        match = re.search(rf"({directory}[^\s/]+-[0-9a-f]{{64}}\.[a-z]+)(?: \((\d+) chars)?", text)
        if match is None:
            return None, None
        return match.group(1), int(match.group(2)) if match.group(2) else None

    def expected_view(self, messages: list[Any], prompt_tokens: int, state: Mapping[str, Any], runtime: Any) -> list[Any]:
        """*messages* as the next request will carry them, for counting only.

        No file is checked or written, so the pointers are stand-ins of the
        right length. Without a place to save copies the middleware masks
        nothing, and neither does this.
        """
        planned = self.plan(messages, prompt_tokens) if _has_storage(state, runtime) else []
        if not planned:
            return messages
        view = list(messages)
        for result in planned:
            stand_in = f"{_VIRTUAL_OUTPUTS_BASE}/{self.storage_subdir}/{_sanitize_tool_name(result.call.name)}-{'0' * 64}.txt"
            pointer = render_pointer(result, location=result.saved_path or result.read_path or stand_in, chars=len(result.text), reader="read_file")
            if len(pointer) < len(result.text):
                view[result.index] = result.message.model_copy(update={"content": pointer})
        return view


@dataclass(frozen=True, slots=True)
class MaskingBoundary:
    """Where the full results of a request begin, after the newest turn of a list."""

    #: How many of the oldest turns are masked.
    masked: int = 0
    #: The turn at which that was decided.
    decided_at: int = 0
    #: Identities of the results that stay although their turn is masked, because the model fetched them again.
    fetched_again: frozenset[int] = frozenset()


def replay_boundary(turns: Sequence[Sequence[tuple[MaskedResult, int]]], *, keep: int, step: int, room: int, refetch_room: int) -> MaskingBoundary:
    """Walk the turns of a list, oldest first, and return the boundary the last one leaves.

    *turns* holds the results of each turn that could be masked, with their
    tokens. Replaying them makes the answer depend on the list alone: a new turn
    either moves the boundary or leaves everything before it as it was.

    A result whose text the model fetched again, because its first copy was
    masked, stays once its turn is masked. The newest such results stay, up to
    *refetch_room* tokens in all, and what they fill is taken from *room*.
    """
    boundary = MaskingBoundary()
    sizes = [sum(tokens for _, tokens in results) for results in turns]
    fetched_in: dict[tuple[str, str], int] = {}
    again: dict[tuple[str, str], tuple[MaskedResult, int, int]] = {}
    left = room
    for newest, results in enumerate(turns):
        for result, tokens in results:
            key = (result.call.name, result.text)
            # The request this call answered showed a pointer for the earlier copy.
            if key in again or fetched_in.get(key, newest) < min(boundary.masked, newest):
                again.pop(key, None)
                again[key] = (result, tokens, newest)
            fetched_in[key] = newest
        masked, end = boundary.masked, newest + 1
        if end - masked >= keep + step:
            masked = end - keep
        elif sum(sizes[masked:end]) > left:
            # Free half the room at once, so the next turns fit without another move.
            while end - masked > MIN_VISIBLE_TURNS and sum(sizes[masked:end]) > left // 2:
                masked += 1
            if end - masked == MIN_VISIBLE_TURNS and sum(sizes[masked:end]) > room + left:
                masked += 1
        if masked > boundary.masked:
            kept, filled = set(), 0
            for result, tokens, turn in reversed(again.values()):
                if turn < masked and filled + tokens <= refetch_room:
                    kept.add(id(result.message))
                    filled += tokens
            boundary, left = MaskingBoundary(masked, newest, frozenset(kept)), max(0, room - filled)
    return boundary


def render_pointer(result: MaskedResult, *, location: str, chars: int, reader: str | None) -> str:
    """The line that stands in for *result*.

    *location* holds the text now: the file the call read, or a saved copy.
    *reader* is the tool that opens it, or ``None`` when this agent has none.
    The arguments came from a model that read untrusted pages, so they are cut
    to one line and cannot open a framework tag.
    """
    name = one_line(result.call.name or result.message.name or "tool", _MAX_NAME_CHARS)
    size = f"{chars:,} characters"
    if location == result.read_path:
        what = f"{name} of {location}{_line_range(result.call.args)}, {size}. The file may have changed since."
        how = f" Read it again with {reader} if you need it." if reader else ""
    else:
        argument = _main_argument(result.call.args)
        what = f"{name}{f' `{argument}`' if argument else ''}, {size}. Saved in {location}."
        how = f" Open that file with {reader} if you need it." if reader else ""
    return f"{MASKED_TOOL_RESULT_PREFIX} {what}{how}]"


def one_line(value: str, limit: int) -> str:
    """Untrusted text on one short line, with framework tags made harmless."""
    # Cut first: a write_file body can be an argument too.
    flat = _CONTROL_OR_SPACE.sub(" ", value[: limit * 4]).strip()
    safe = neutralize_untrusted_tags(flat).replace("`", "'")
    return safe if len(safe) <= limit else f"{safe[: limit - 3].rstrip()}..."


def nameable_path(path: str) -> str | None:
    """*path* when it can stand in a pointer exactly as it is, else ``None``."""
    return path if one_line(path, _MAX_PATH_CHARS) == path else None


def plain_text(content: Any) -> str | None:
    """The whole text of a result, or ``None`` when it also holds an image or a document."""
    split = _split_budgetable_content(content)
    return None if split.retained else split.text


def _is_error(message: ToolMessage) -> bool:
    if message.status == "error":
        return True
    meta = (message.additional_kwargs or {}).get(TOOL_META_KEY)
    if isinstance(meta, Mapping):
        return meta.get("status") == "error"
    # Results from before the stamp existed say it in the text only.
    return isinstance(message.content, str) and _is_tool_error_text(message.content)


def _results_about_named_files(messages: Sequence[Any], found: Sequence[MaskedResult], step_turn: int) -> set[int]:
    """Identities of the newest result about each file the work is about right now.

    Only results long enough to be masked compete: after a read and an edit the
    newest result about the file is the edit's "OK", and keeping that one would
    mask the text the user asked about.

    "Right now" is the newest user message and the turn at *step_turn*, and
    only results up to the later of the two count as newest. A turn after that
    could otherwise move the choice in the middle of a step (module docstring).
    """
    user = latest_genuine_user_message(list(messages))
    user_index = next((index for index, message in enumerate(messages) if message is user), -1)
    # The user's own words: the list of uploads added in front of them names
    # every file of the thread, and would keep every one of them in the request.
    texts = [get_original_user_content_text(user.content, user.additional_kwargs)] if user is not None else []
    for call in messages[step_turn].tool_calls:
        texts.extend(value[:_MAX_SEARCHED_CHARS] for value in _strings(call.get("args")))
    newest: dict[str, int] = {}
    for result in found:
        if result.call.index <= max(step_turn, user_index) and (path := _tool_call_path(result.call.tool_call)):
            newest[posixpath.normpath(path)] = id(result.message)
    return {result for path, result in newest.items() if any(_names_file(text, path) for text in texts)}


def _names_file(text: str, path: str) -> bool:
    """Whether *text* names *path* in full or by its file name."""
    if path in text and re.search(rf"(?<!{_PATH_CHAR}){re.escape(path)}(?![\w/-]|\.\w)", text):
        return True
    name = posixpath.basename(path)
    return len(name) >= 3 and name in text and re.search(rf"(?<![\w.-]){re.escape(name)}(?![\w/-]|\.\w)", text) is not None


def _strings(value: Any) -> Iterator[str]:
    if isinstance(value, str):
        yield value
    elif isinstance(value, Mapping):
        for child in value.values():
            yield from _strings(child)
    elif isinstance(value, (list, tuple)):
        for child in value:
            yield from _strings(child)


def _main_argument(args: Mapping[str, Any]) -> str:
    named = (args.get(key) for key in _MAIN_ARGUMENTS)
    value = next((value for value in [*named, *args.values()] if isinstance(value, str) and value.strip()), "")
    return one_line(value, _MAX_ARGUMENT_CHARS)


def _line_range(args: Mapping[str, Any]) -> str:
    start, end = args.get("start_line"), args.get("end_line")
    if not any(isinstance(value, int) and not isinstance(value, bool) for value in (start, end)):
        return ""
    return f" (lines {start if isinstance(start, int) else 1}-{end if isinstance(end, int) else 'end'})"


def _has_storage(state: Mapping[str, Any], runtime: Any) -> bool:
    """Whether the next request can save copies, read from memory only.

    A run that has not used its remote sandbox yet has nowhere to save them, so
    its request carries the full results and compaction has to count those.
    """
    provider = get_initialized_sandbox_provider()
    if provider is not None and not getattr(provider, "uses_thread_data_mounts", False):
        sandbox, _ = unwrap_sandbox(state.get("sandbox"))
        sandbox_id = sandbox.get("sandbox_id") if isinstance(sandbox, Mapping) else None
        return bool(sandbox_id) and held_sandbox(runtime, provider, sandbox_id) is not None
    thread_data = state.get("thread_data")
    return isinstance(thread_data, Mapping) and bool(thread_data.get("outputs_path"))


def held_sandbox(runtime: Any, provider: Any, sandbox_id: str) -> Sandbox | None:
    """The remote sandbox this run already holds. Saving space is no reason to start one."""
    owner = sandbox_lease_owner(getattr(runtime, "context", None))
    if owner is None:
        return None
    manager = get_sandbox_lease_manager(provider)
    if supports_instance_recovery(provider):
        return manager.bound_instance(owner, sandbox_id)
    return provider.get(sandbox_id) if manager.binding_for(owner) == sandbox_id else None
