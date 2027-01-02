"""The page's backend actions. Every one re-reads the design under the caller's user id.

Runs go through the host's AgentRuns handle, so the host checks thread
ownership again and stamps the input messages as this plugin's. A design run
carries ``plugin_options["cad-design"] = {design_id}``; that flag is what turns
the design brief on (middleware.py).

Nothing here reads or writes the design's files: the model renders them in the
run's container, and the page lists and reads them through the host's thread
file routes. ``container`` tells the page whether this host runs those
containers at all (``HostPolicySnapshot.sandbox_container``, API 0.2.15).
A design run names the design folder as one the page shows the user itself
(``SURFACE_PRESENTED_PATHS_CONTEXT_KEY``, API 0.2.17), so the host
counts a version rendered without calling ``present_files`` as delivered, and
``run_status`` passes on why a failed run failed (``AgentRun.error``). It asks
for the chat's step budget (``DESIGN_RUN_STEPS``, API 0.2.18), or the step
limit its owner chose (``design_steps``), which the host clamps as it clamps a
chat run's; the page offers limits up to that ceiling
(``HostPolicySnapshot.max_recursion_limit``, API 0.2.19), read per call
(``ActionContext.policy``, API 0.2.20) so a ceiling raised in Settings → Run
limits shows without a Gateway restart. A message may carry
images the page stored in the thread's uploads (``threadUploads``): they ride
the message as the chat's attachments do, ``additional_kwargs.files``.

The conversation comes from the thread's durable message feed
(``AgentRuns.list_messages``, API 0.2.16), page by page, never from the
checkpoint alone: compaction rewrites the checkpoint's messages. A host without
the feed, or a thread whose feed is empty, falls back to the checkpoint.

Each design remembers the model, mode and effort of its last prompt
(``design_choices``) and the id and start time of the run it started
(``design_runs``), and a design can keep a detailed log of its runs
(traces.py), which the Library lists and exports (export.py).
"""

from __future__ import annotations

import asyncio
import json
import math
import re
from collections.abc import Callable, Mapping
from typing import Any

from deerflow_extension_api import PLUGIN_OPTIONS_CONTEXT_KEY, SURFACE_PRESENTED_PATHS_CONTEXT_KEY, AgentRunError

from .constants import CHOICE_KEYS, FOLDER, ID, LANGUAGES, NAMESPACE, OPENSCAD, RUN_ID, SOLIDCRAFT, WORKING_FILES
from .export import build_record, check_options, image_refs, needed_bodies
from .notes import ATTACHED_SUFFIX, CADKIT, EDITED_SUFFIX, PICKED_SUFFIX, VIEWING_SUFFIX
from .store import MAX_STEPS, Conflict, NotFound, Store, clean_title, new_id, now
from .traces import Traces

ACTIVE = frozenset({"pending", "running"})
STREAM_MODE = ["values", "messages-tuple"]
#: The host's key of this name (API 0.2.23), spelled here because an older host has no
#: such name to import. It drops the key, so this does not raise the package's floor.
USER_WRITTEN_INPUT_CONTEXT_KEY = "deerflow_user_written_input"
#: A design run's step budget: the chat's, ``THREAD_RUN_RECURSION_LIMIT`` in the
#: host's frontend/src/core/threads/hooks.ts, so a mode gets as many steps here as
#: in the chat (backend/tests/test_bundled_cad_design_extension.py ties the two).
#: The host clamps it to its max_recursion_limit; Double Plus Ultracode has no limit.
DESIGN_RUN_STEPS = 1000
#: The smallest step limit a design may choose: one model turn with its tool calls
#: passes through 17 or 18 steps, so fewer could not finish a single turn.
MIN_DESIGN_STEPS = 20
#: Images a message may carry, as the page stores them in the thread's uploads.
MAX_ATTACHMENTS = 4
#: view_image's own limit, so an attachment the model is told to look at can be seen.
MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024
#: The types view_image reads.
IMAGE_SUFFIXES = (".png", ".jpg", ".jpeg", ".webp", ".gif")
#: A plain file name as the host stores uploads: no folder, backslash or control character.
ATTACHMENT_NAME = re.compile(r"[^/\\\x00-\x1f\x7f]{1,255}")
#: A design edited by hand, as the host stored it: the name goes into a shell command the model
#: runs, so it holds nothing a shell reads as more than a name.
EDITED_NAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]{0,99}\.json")
#: The host's own default limit for one upload.
MAX_EDITED_BYTES = 50 * 1024 * 1024
#: A body's name as cadkit takes it (``NAME`` in cadkit.py): a marked spot's body goes into a
#: shell command the model runs.
BODY_NAME = re.compile(r"[A-Za-z0-9_-]{1,40}")
#: How far from the origin a marked spot may be: 100 m, beyond any part and any room around it.
MAX_COORDINATE_MM = 100_000
MAX_PROMPT_CHARS = 8000
#: The most messages one page of the conversation asks the host for (its own bound), and
#: the default. The whole history is never capped: the page asks for older pages.
MAX_MESSAGES = 200
DEFAULT_MESSAGES = 100
#: Feed refusals that mean "no feed here", so the conversation comes from the checkpoint.
FEED_UNAVAILABLE = frozenset({404, 501, 503})
#: The host's sequence numbers are SQLite integers.
MAX_SEQ = 2**63 - 1
MAX_MESSAGE_CHARS = 20000
#: A tool result is output the user skims (a cadkit summary, a file read): the page shows its start.
MAX_TOOL_CHARS = 4000
#: A tool call is shown as its name and one line of its arguments.
MAX_SUMMARY_CHARS = 200
#: The argument that says best what a call does, in order: a bash command, a file, the files presented,
#: the question ``ask_clarification`` asks (whose ``clarification_type`` a model may send first).
SUMMARY_KEYS = ("command", "path", "image_path", "filepaths", "description", "question")
MAX_VERSION = 100_000
#: The most of a failed run's error text ``run_status`` passes on (the host's own reasons are a line or two).
MAX_ERROR_CHARS = 2000
MODEL_NAME = re.compile(r"[A-Za-z0-9._:/@+-]{1,128}")

# -- the run context the page sends -----------------------------------------------
#
# The page sends what the main chat sends for the model and mode the user chose
# (the host's composer controls, ``runContext()``). These keys are all it may set;
# anything else is dropped. The Gateway applies its own rules to the run as to
# any chat run: the model allowlist and ``model:use``, the reasoning contract,
# the subagent clamps and its ``plugin_options`` bounds.

RUN_MODES = frozenset({"flash", "thinking", "pro", "ultra", "democracy", "ultracode", "double_ultracode"})
#: Effort values are each model's own vocabulary (a contract may add ``max`` or
#: ``xhigh``), so the check is the config's token pattern for them.
EFFORT = re.compile(r"[A-Za-z0-9_.-]{1,32}")
DEMOCRACY_GRADINGS = frozenset({"five_point", "boolean"})
#: The host's clamps (``deerflow.config.subagents_config``).
MAX_TOTAL_SUBAGENTS = 50
MAX_CONCURRENT_SUBAGENTS = 64
#: A Democracy panel's size, as the chat's setup allows it.
DEMOCRACY_PARTICIPANTS = (2, 12)
#: The Gateway's bounds for ``plugin_options`` (``sanitize_plugin_options``).
PLUGIN_OPTIONS_MAX_NAMESPACES = 8
PLUGIN_OPTIONS_MAX_BYTES = 4096


def _model_name(key: str) -> Callable[[Any], str]:
    def check(value: Any) -> str:
        if not isinstance(value, str) or not MODEL_NAME.fullmatch(value):
            raise ValueError(f"invalid {key}")
        return value

    return check


def _flag(key: str) -> Callable[[Any], bool]:
    def check(value: Any) -> bool:
        if type(value) is not bool:
            raise ValueError(f"{key} must be true or false")
        return value

    return check


def _count(key: str, ceiling: int) -> Callable[[Any], int]:
    def check(value: Any) -> int:
        if type(value) is not int or not 1 <= value <= ceiling:
            raise ValueError(f"{key} must be a whole number from 1 to {ceiling}")
        return value

    return check


def _choice(key: str, choices: frozenset[str]) -> Callable[[Any], str]:
    def check(value: Any) -> str:
        # A list or object is not hashable: refuse it as a bad value (422), not a server error.
        if not isinstance(value, str) or value not in choices:
            raise ValueError(f"{key} must be one of {sorted(choices)}")
        return value

    return check


def _effort(value: Any) -> str:
    if not isinstance(value, str) or not EFFORT.fullmatch(value):
        raise ValueError("invalid reasoning_effort")
    return value


def _participants(value: Any) -> list[str]:
    low, high = DEMOCRACY_PARTICIPANTS
    if not isinstance(value, list) or not low <= len(value) <= high:
        raise ValueError(f"democracy_participants must list {low} to {high} models")
    names = [_model_name("democracy_participants")(name) for name in value]
    if len(set(names)) != len(names):
        raise ValueError("democracy_participants must not repeat a model")
    return names


def _plugin_options(value: Any) -> dict[str, dict[str, Any]]:
    """Other plugins' per-run options (Plus Ultracode's, for one), as plain JSON."""
    if not isinstance(value, Mapping) or len(value) > PLUGIN_OPTIONS_MAX_NAMESPACES:
        raise ValueError(f"plugin_options must be an object of at most {PLUGIN_OPTIONS_MAX_NAMESPACES} namespaces")
    for namespace, options in value.items():
        if not isinstance(namespace, str) or not 1 <= len(namespace) <= 96 or ":" in namespace or not isinstance(options, Mapping):
            raise ValueError("plugin_options must map plugin namespaces to objects")
    try:
        return json.loads(json.dumps(value, allow_nan=False))
    except (TypeError, ValueError):
        raise ValueError("plugin_options must hold JSON values only") from None


RUN_CONTEXT_KEYS: dict[str, Callable[[Any], Any]] = {
    "model_name": _model_name("model_name"),
    "mode": _choice("mode", RUN_MODES),
    "thinking_enabled": _flag("thinking_enabled"),
    "is_plan_mode": _flag("is_plan_mode"),
    "subagent_enabled": _flag("subagent_enabled"),
    "reasoning_effort": _effort,
    "subagent_model_name": _model_name("subagent_model_name"),
    "max_total_subagents": _count("max_total_subagents", MAX_TOTAL_SUBAGENTS),
    "max_concurrent_subagents": _count("max_concurrent_subagents", MAX_CONCURRENT_SUBAGENTS),
    "democracy_participants": _participants,
    "democracy_grading": _choice("democracy_grading", DEMOCRACY_GRADINGS),
    PLUGIN_OPTIONS_CONTEXT_KEY: _plugin_options,
}


def design_run_context(raw: Any, design_id: str, *, detail: bool = False) -> dict[str, Any]:
    """The run's context: the page's allowed keys, checked, this design's flag and the folder the page shows.

    A key the page leaves out, or sends as ``null``, is the server's default.
    The ``cad-design`` entry of ``plugin_options`` is always this design's, set
    after the page's entries are merged, so a page cannot point a run at another
    design or switch its detailed log: ``detail`` comes from the store. Like the
    chat, a subagent model rides only on a run that delegates.

    The design folder is named as shown by the page itself
    (``SURFACE_PRESENTED_PATHS_CONTEXT_KEY``): the page lists every version
    under it, so a render the model did not ``present_files`` is no failed
    delivery. It is set here, never taken from the page, which cannot name it.

    A design run never runs in plan mode, whatever mode the page chose: the
    page shows no to-do list, and plan mode's tool, section and reminders cost
    every request of the run about 335 tokens and each turn two graph steps.
    ``is_plan_mode`` is set to False rather than dropped, so no value the
    thread kept from an earlier run turns it back on; ``mode`` stays, so the
    composer still shows the mode the user picked.

    The run also says that the user typed its message
    (``USER_WRITTEN_INPUT_CONTEXT_KEY``), so the user's memory learns from it.
    """
    if raw is None:
        raw = {}
    if not isinstance(raw, Mapping):
        raise ValueError("context must be an object")
    context = {key: check(raw[key]) for key, check in RUN_CONTEXT_KEYS.items() if raw.get(key) is not None}
    if context.get("subagent_enabled") is not True:
        context.pop("subagent_model_name", None)
    options = context.pop(PLUGIN_OPTIONS_CONTEXT_KEY, {})
    options[NAMESPACE] = {"design_id": design_id, "detail": True} if detail else {"design_id": design_id}
    if len(options) > PLUGIN_OPTIONS_MAX_NAMESPACES or len(json.dumps(options, ensure_ascii=False).encode()) > PLUGIN_OPTIONS_MAX_BYTES:
        raise ValueError(f"plugin_options must stay within {PLUGIN_OPTIONS_MAX_NAMESPACES} namespaces and {PLUGIN_OPTIONS_MAX_BYTES} bytes")
    context[PLUGIN_OPTIONS_CONTEXT_KEY] = options
    context[SURFACE_PRESENTED_PATHS_CONTEXT_KEY] = [FOLDER]
    context["is_plan_mode"] = False
    context[USER_WRITTEN_INPUT_CONTEXT_KEY] = True
    return context


def design_choice(run_context: Mapping[str, Any]) -> dict[str, str]:
    """What a design remembers of a run it started: the model, mode and effort, from the checked context."""
    return {key: run_context[key] for key in CHOICE_KEYS if isinstance(run_context.get(key), str)}


def checked_choice(raw: Any) -> dict[str, str] | None:
    """A new design's starting choice from the page, checked like a run context; None for none."""
    if raw is None:
        return None
    if not isinstance(raw, Mapping):
        raise ValueError("choice must be an object")
    choice = {key: RUN_CONTEXT_KEYS[key](raw[key]) for key in CHOICE_KEYS if raw.get(key) is not None}
    return choice or None


class HostSandbox:
    """The host's sandbox mode, as the Gateway projects it at start (an ExtensionService).

    ``sandbox`` is startup-only configuration, so the value read once at start
    holds until the Gateway restarts. Before start, and on a host older than
    API 0.2.15, it reads False.
    """

    def __init__(self) -> None:
        self.container = False
        #: The host's run step ceiling at start (``max_recursion_limit``), or None
        #: before API 0.2.19. Actions prefer the per-call value (API 0.2.20).
        self.max_steps: int | None = None

    async def start(self, deps: Any) -> None:
        policy = getattr(deps, "policy", None)
        self.container = getattr(policy, "sandbox_container", False) is True
        ceiling = getattr(policy, "max_recursion_limit", None)
        self.max_steps = ceiling if type(ceiling) is int and ceiling > 0 else None

    async def stop(self) -> None:
        return None


def _id(payload: Mapping[str, Any], key: str) -> str:
    value = payload.get(key)
    if not isinstance(value, str) or not ID.fullmatch(value):
        raise ValueError(f"invalid {key}")
    return value


def _run_id(payload: Mapping[str, Any]) -> str:
    value = payload.get("run_id")
    if not isinstance(value, str) or not RUN_ID.fullmatch(value):
        raise ValueError("invalid run_id")
    return value


def _version(payload: Mapping[str, Any], key: str) -> int | None:
    value = payload.get(key)
    if value is None:
        return None
    if type(value) is not int or not 1 <= value <= MAX_VERSION:
        raise ValueError(f"{key} must be a version number")
    return value


def _optional_int(payload: Mapping[str, Any], key: str, low: int, high: int, default: int | None) -> int | None:
    value = payload.get(key)
    if value is None:
        return default
    if type(value) is not int or not low <= value <= high:
        raise ValueError(f"{key} must be a whole number from {low} to {high}")
    return value


def _attachments(value: Any) -> list[dict[str, Any]]:
    """The images a message carries, ``[{filename, size}]``, as the host stored them in uploads.

    Each name is the plain name the upload returned, with an image type view_image
    reads; the uploads middleware checks again that the file exists.
    """
    if value is None:
        return []
    if not isinstance(value, list) or len(value) > MAX_ATTACHMENTS:
        raise ValueError(f"files must be a list of at most {MAX_ATTACHMENTS} images")
    files = []
    for item in value:
        name = item.get("filename") if isinstance(item, Mapping) else None
        size = item.get("size") if isinstance(item, Mapping) else None
        if not isinstance(name, str) or not ATTACHMENT_NAME.fullmatch(name) or name.strip(" .") == "" or not name.lower().endswith(IMAGE_SUFFIXES):
            raise ValueError("each file needs the plain name of an uploaded png, jpg, webp or gif image")
        if type(size) is not int or not 0 < size <= MAX_ATTACHMENT_BYTES:
            raise ValueError(f"each file needs its size in bytes, at most {MAX_ATTACHMENT_BYTES}")
        if any(seen["filename"] == name for seen in files):
            raise ValueError("each file may be attached once")
        files.append({"filename": name, "size": size})
    return files


def _edited(value: Any) -> dict[str, Any] | None:
    """The design the user changed by hand, ``{filename, size, version}``, as the page stored it in uploads.

    ``version`` is the one the change starts from, None for a design drawn from nothing.
    """
    if value is None:
        return None
    name = value.get("filename") if isinstance(value, Mapping) else None
    if not isinstance(name, str) or not EDITED_NAME.fullmatch(name):
        raise ValueError("edited needs the plain name of an uploaded .json design")
    if type(value.get("size")) is not int or not 0 < value["size"] <= MAX_EDITED_BYTES:
        raise ValueError(f"edited needs its size in bytes, at most {MAX_EDITED_BYTES}")
    return {"filename": name, "version": _version(value, "version")}


def _vector(value: Any, limit: float) -> list[float] | None:
    """Three finite numbers of at most ``limit``, rounded to 2 decimals, or None for anything else."""
    # ``not <=`` also refuses NaN, which Python's JSON reader accepts; type() leaves out booleans.
    if not isinstance(value, list) or len(value) != 3 or any(type(number) not in (int, float) or not abs(number) <= limit for number in value):
        return None
    return [round(number, 2) + 0.0 for number in value]  # + 0.0 turns -0.0 into 0.0


def _pick(value: Any, viewing: int | None) -> dict[str, Any] | None:
    """The spot the user marked in the preview, ``{version, body, point, normal}``, in the model's own axes (mm, Z up).

    The page clears a mark when another version is opened, so one of another
    version than ``viewing`` is refused: its coordinates would name another face.
    """
    if value is None:
        return None
    if not isinstance(value, Mapping):
        raise ValueError("pick must be an object")
    version = _version(value, "version")
    if version is None or version != viewing:
        raise ValueError("pick.version must be the version on screen (viewing)")
    body = value.get("body")
    if not isinstance(body, str) or not BODY_NAME.fullmatch(body):
        raise ValueError("pick.body must be a body's name: letters, digits, '-' or '_', at most 40")
    point = _vector(value.get("point"), MAX_COORDINATE_MM)
    if point is None:
        raise ValueError(f"pick.point must be three numbers in mm within {MAX_COORDINATE_MM} of the origin")
    normal = _vector(value.get("normal"), 1.01)
    if normal is None or not 0.9 <= math.hypot(*normal) <= 1.1:
        raise ValueError("pick.normal must be a direction: three numbers of length 1")
    return {"version": version, "body": body, "point": point, "normal": normal}


def _numbers(vector: list[float]) -> str:
    """Three numbers the way cadkit's options take them: ``12.5,-3,0``."""
    return ",".join(f"{number:.2f}".rstrip("0").rstrip(".") for number in vector)


def _cursor(value: Any) -> int | None:
    return value if type(value) is int and 1 <= value <= MAX_SEQ else None


def _text(content: Any) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return "".join(part.get("text", "") if isinstance(part, Mapping) and part.get("type", "text") == "text" else part if isinstance(part, str) else "" for part in content)
    return ""


def _cut(text: str, limit: int) -> str:
    return text if len(text) <= limit else text[:limit] + "..."


def _line(value: Any) -> str:
    if isinstance(value, str):
        lines = value.strip().splitlines()
        return lines[0].strip() if lines else ""
    if isinstance(value, list):
        names = [item.strip() for item in value if isinstance(item, str) and item.strip()]
        return ", ".join(names[:5]) + (f" (+{len(names) - 5} more)" if len(names) > 5 else "")
    return ""


def summarize_args(args: Any) -> str:
    """One bounded line for a tool call: a bash command's first line, a path, else the first text argument."""
    if not isinstance(args, Mapping):
        return ""
    for key in SUMMARY_KEYS:
        line = _line(args.get(key))
        if line:
            return _cut(line, MAX_SUMMARY_CHARS)
    for value in args.values():
        line = _line(value)
        if line:
            return _cut(line, MAX_SUMMARY_CHARS)
    return ""


_ROLES = {"human": "user", "user": "user", "ai": "assistant", "assistant": "assistant", "tool": "tool"}


#: The head and tail of each note ``prompt`` appends for the model alone, the last one appended first.
_NOTES = tuple((suffix[: suffix.index("{")], suffix[suffix.rindex("}") + 1 :]) for suffix in (EDITED_SUFFIX, ATTACHED_SUFFIX, PICKED_SUFFIX))
#: The body and point of a marked spot, read back from its note: the message carries them nowhere else.
_PICKED = re.compile(re.escape(PICKED_SUFFIX[: PICKED_SUFFIX.index("{")]) + rf"({BODY_NAME.pattern}) of v\d+ in the preview: x,y,z = {','.join([r'(-?[0-9]+(?:[.][0-9]+)?)'] * 3)} mm")


def _without_notes(text: str) -> str:
    """The user's own words: the notes ``prompt`` adds for a marked spot, attached images and a design changed by hand are the model's."""
    for head, tail in _NOTES:
        at = text.rfind(head)
        if at >= 0 and text.endswith(tail):
            text = text[:at]
    return text


def _entry(message: Mapping[str, Any]) -> dict[str, Any] | None:
    """One message as the page shows it, or None when the chat hides it.

    Text is cut at a bound, and ``truncated`` says so; a tool call is its id,
    name and one line of its arguments, never the arguments themselves.
    """
    role = _ROLES.get(message.get("type", message.get("role")))
    extra = message.get("additional_kwargs") or {}
    if role is None or (isinstance(extra, Mapping) and extra.get("hide_from_ui")):
        return None
    text = _text(message.get("content"))
    picked = None
    if role == "user":
        words = _without_notes(text)
        picked = _PICKED.search(text, len(words))
        text = words
    limit = MAX_TOOL_CHARS if role == "tool" else MAX_MESSAGE_CHARS
    entry: dict[str, Any] = {"id": str(message.get("id") or ""), "seq": None, "run_id": None, "role": role, "text": _cut(text, limit), "truncated": len(text) > limit, "tool_calls": []}
    if role == "assistant" and isinstance(message.get("tool_calls"), list):
        entry["tool_calls"] = [{"id": str(call.get("id") or ""), "name": str(call.get("name") or ""), "summary": summarize_args(call.get("args"))} for call in message["tool_calls"] if isinstance(call, Mapping)]
    if role == "tool":
        entry["tool_name"] = str(message.get("name") or "")
        entry["tool_call_id"] = str(message.get("tool_call_id") or "")
    if role == "user" and isinstance(extra, Mapping) and isinstance(extra.get("files"), list):
        names = [str(item["filename"])[:255] for item in extra["files"] if isinstance(item, Mapping) and isinstance(item.get("filename"), str)]
        if names:
            entry["files"] = names[: MAX_ATTACHMENTS * 4]
    if picked:
        entry["pick"] = {"body": picked[1], "point": [float(number) for number in picked.groups()[1:]]}
    return entry


def simplify_messages(messages: Any) -> list[dict[str, Any]]:
    """The checkpoint's messages as the page shows them (the fallback without a feed): all of them."""
    entries = (_entry(message) for message in messages if isinstance(message, Mapping)) if isinstance(messages, list) else ()
    return [entry for entry in entries if entry is not None]


def simplify_rows(rows: Any) -> list[dict[str, Any]]:
    """One page of the durable feed as the page shows it, with each row's ``seq`` and ``run_id``.

    The host applies the chat's visibility rules; what the chat hides on the
    client is dropped here: ``hide_from_ui`` messages and subagent rows, which
    the chat shows inside the task card.
    """
    shown = []
    for row in rows if isinstance(rows, list) else []:
        if not isinstance(row, Mapping) or not isinstance(row.get("content"), Mapping):
            continue
        metadata = row.get("metadata") if isinstance(row.get("metadata"), Mapping) else {}
        caller = metadata.get("caller")
        if isinstance(caller, str) and caller.startswith(("subagent:", "middleware:")):
            continue
        entry = _entry(row["content"])
        if entry is None:
            continue
        entry["seq"] = _cursor(row.get("seq"))
        entry["run_id"] = row["run_id"] if isinstance(row.get("run_id"), str) else None
        if entry["role"] == "assistant" and isinstance(metadata.get("model"), str) and metadata["model"]:
            entry["model"] = metadata["model"]
        shown.append(entry)
    return shown


class Designs:
    def __init__(self, store: Store, sandbox: HostSandbox, traces: Traces | None = None):
        self.store = store
        self.sandbox = sandbox
        self.traces = traces if traces is not None else Traces.beside(store.path)

    # -- helpers ---------------------------------------------------------------

    async def _call(self, method, *args, **kwargs):
        try:
            return await asyncio.to_thread(method, *args, **kwargs)
        except NotFound as exc:
            raise AgentRunError(404, str(exc)) from None
        except Conflict as exc:
            raise AgentRunError(409, str(exc)) from None

    @staticmethod
    def _owner(context: Any) -> str:
        owner = getattr(context.principal, "user_id", None)
        if not isinstance(owner, str) or not owner:
            raise AgentRunError(403, "No signed-in user")
        return owner

    @staticmethod
    def _runs(context: Any):
        if context.agent_runs is None:
            raise AgentRunError(503, "Design runs need a signed-in browser session")
        return context.agent_runs

    # -- designs ---------------------------------------------------------------

    async def list_designs(self, payload: Mapping[str, Any], context: Any) -> dict[str, Any]:
        trash = payload.get("trash", False)
        if type(trash) is not bool:
            raise ValueError("trash must be boolean")
        designs = await self._call(self.store.list_designs, self._owner(context), trash=trash)
        # thread_id lets the page list each design's outputs for its thumbnail; language labels its card.
        return {"designs": [{key: d[key] for key in ("id", "title", "thread_id", "updated_at", "deleted_at", "language")} for d in designs], "container": self.sandbox.container, **self._step_bounds(context)}

    def _step_bounds(self, context: Any) -> dict[str, int]:
        """What the page offers for a step limit: the default, and the range the host honours.

        The ceiling is the host's as it stands for this call (``ActionContext.policy``,
        API 0.2.20), so one raised in Settings shows without a restart; an older
        host gives the one read at start, and one older still ``MAX_STEPS``.
        """
        ceiling = getattr(getattr(context, "policy", None), "max_recursion_limit", None)
        if type(ceiling) is not int or ceiling <= 0:
            ceiling = self.sandbox.max_steps or MAX_STEPS
        return {"default_steps": min(DESIGN_RUN_STEPS, ceiling), "min_steps": min(MIN_DESIGN_STEPS, ceiling), "max_steps": ceiling}

    def _steps(self, value: Any, context: Any) -> int | None:
        """A step limit the owner chose, inside what the host honours; None keeps the default."""
        if value is None:
            return None
        bounds = self._step_bounds(context)
        if type(value) is not int or not bounds["min_steps"] <= value <= bounds["max_steps"]:
            raise ValueError(f"steps must be a whole number from {bounds['min_steps']} to {bounds['max_steps']}")
        return value

    async def create_design(self, payload: Mapping[str, Any], context: Any) -> dict[str, Any]:
        """Create a design in ``language`` (default OpenSCAD), fixed for its life.

        It starts from ``choice`` (the page's last pick), else the owner's most
        recent one. ``steps`` is the step limit of its runs, which ``set_steps``
        changes later; None keeps the default.
        """
        owner = self._owner(context)
        title = clean_title(payload.get("title"))
        choice = checked_choice(payload.get("choice"))
        language = payload.get("language", OPENSCAD)
        if language not in LANGUAGES:
            raise ValueError(f"language must be one of {', '.join(LANGUAGES)}")
        steps = self._steps(payload.get("steps"), context)
        runs = self._runs(context)
        design_id = new_id()
        # Hidden from the chat lists (deerflow_listed); still reachable by URL.
        thread_id = await runs.create_thread(metadata={"cad_design_id": design_id, "deerflow_listed": False})
        try:
            design = await self._call(self.store.create_design, owner, design_id, title, thread_id, choice=choice, language=language, steps=steps)
        except BaseException:
            # A refused row (the per-owner cap) would orphan the thread: it is unlisted
            # and only purge_design, which needs the row, ever deletes it.
            try:
                await runs.delete_thread(thread_id=thread_id)
            except AgentRunError:
                pass
            raise
        return {"design": design, "choice": await self._call(self.store.choice, owner, design_id)}

    async def get_design(self, payload: Mapping[str, Any], context: Any) -> dict[str, Any]:
        """The design, where its versions are, whether the host can render, and what it runs with.

        ``choice`` is the model, mode and effort of the design's last prompt (or
        what it was created with), for the page's controls; ``detailed`` is
        whether its detailed log is on, and ``log_full`` whether that log has
        reached its size limit, so new calls are no longer stored.
        ``default_steps``, ``min_steps`` and ``max_steps`` bound the design's
        step limit (``design.steps``, None for the default).
        ``last_run`` is the last run a prompt started, ``{id, started_at}``, or
        None: it outlives the run, so after a reload or a reopen the page can
        still tell whether that run left a version folder.
        """
        owner = self._owner(context)
        design_id = _id(payload, "design_id")
        design = await self._call(self.store.get_design, owner, design_id)
        choice = await self._call(self.store.choice, owner, design_id)
        last_run = await self._call(self.store.last_run, owner, design_id)
        detailed = await self._call(self.traces.detailed, design_id)
        full = await self._call(self.traces.full, design_id) if detailed else False
        return {"design": design, "folder": FOLDER, "container": self.sandbox.container, "choice": choice, "last_run": last_run, "detailed": detailed, "log_full": bool(full), **self._step_bounds(context)}

    async def rename_design(self, payload: Mapping[str, Any], context: Any) -> dict[str, Any]:
        if not isinstance(payload.get("title"), str):
            raise ValueError("title must be text")
        return {"design": await self._call(self.store.rename, self._owner(context), _id(payload, "design_id"), clean_title(payload["title"]))}

    async def set_steps(self, payload: Mapping[str, Any], context: Any) -> dict[str, Any]:
        """Change the design's step limit for its next runs; ``steps`` None returns it to the default."""
        owner = self._owner(context)
        design_id = _id(payload, "design_id")
        if "steps" not in payload:
            raise ValueError("steps is required (null for the default)")
        return {"design": await self._call(self.store.set_steps, owner, design_id, self._steps(payload["steps"], context))}

    async def delete_design(self, payload: Mapping[str, Any], context: Any) -> dict[str, Any]:
        return {"design": await self._call(self.store.delete, self._owner(context), _id(payload, "design_id"))}

    async def restore_design(self, payload: Mapping[str, Any], context: Any) -> dict[str, Any]:
        return {"design": await self._call(self.store.restore, self._owner(context), _id(payload, "design_id"))}

    async def purge_design(self, payload: Mapping[str, Any], context: Any) -> dict[str, Any]:
        """Delete for good: the row, the design's thread, which holds every prompt and version folder, and its log.

        The thread is unlisted, so the user has no other place to delete it. It goes
        first: a refusal (work in flight) leaves the design in the Trash to try again.
        The detailed log goes before the row, so no log outlives its design.
        """
        owner = self._owner(context)
        design_id = _id(payload, "design_id")
        design = await self._call(self.store.get_design, owner, design_id, deleted=True)
        try:
            await self._runs(context).delete_thread(thread_id=design["thread_id"])
        except AgentRunError as exc:
            if exc.status_code != 404:
                raise
        await self._call(self.traces.purge, design_id)
        await self._call(self.store.purge, owner, design_id)
        return {"purged": True}

    # -- runs ------------------------------------------------------------------

    async def prompt(self, payload: Mapping[str, Any], context: Any) -> dict[str, Any]:
        """Start a design run with the user's message.

        ``viewing`` is the version the page shows and ``newest`` the newest it
        listed, both optional. When the user looks at an older version (or the
        page sends ``viewing`` alone), the message names it, so "make this one
        taller" reaches the model with the version it means. ``context`` is the
        run context of the model and mode the user chose (``design_run_context``).

        Once the host has admitted the run, the design remembers its model, mode
        and effort, so it reopens on them. A page that sent no context (an older
        host without composer controls) leaves the record alone, and a refused
        start records nothing. A design with its detailed log on gets
        ``detail`` in its run option; the store says so, never the page.
        ``files`` names images the page stored in the thread's uploads first
        (``_attachments``); the message carries them as the chat's does, and one
        line asks the model to look at them. ``edited`` names a design changed by
        hand in the Edit tab, stored the same way (``_edited``), which only a
        SolidCraft design takes; the message tells the model to make it the next
        version. ``pick`` is a spot the user marked on the part in the preview
        (``_pick``); one line tells the model where it is. The run asks for the
        design's step limit, else ``DESIGN_RUN_STEPS``.
        The run becomes the design's ``last_run``, started at a time read
        before the host admitted it, so it is never later than the run's first
        file.
        """
        owner = self._owner(context)
        design_id = _id(payload, "design_id")
        text = payload.get("text")
        if not isinstance(text, str) or not text.strip() or len(text) > MAX_PROMPT_CHARS:
            raise ValueError(f"text must be 1 to {MAX_PROMPT_CHARS} characters")
        files = _attachments(payload.get("files"))
        edited = _edited(payload.get("edited"))
        viewing, newest = _version(payload, "viewing"), _version(payload, "newest")
        if viewing is not None and newest is not None and viewing > newest:
            raise ValueError("viewing must not be newer than newest")
        pick = _pick(payload.get("pick"), viewing)
        if viewing is not None and (newest is None or viewing < newest):
            text += VIEWING_SUFFIX.format(seq=viewing, folder=FOLDER)
        if pick:
            text += PICKED_SUFFIX.format(body=pick["body"], version=pick["version"], at=_numbers(pick["point"]), normal=_numbers(pick["normal"]), cadkit=CADKIT, folder=FOLDER)
        if files:
            text += ATTACHED_SUFFIX.format(names=", ".join(item["filename"] for item in files))
        raw_context = payload.get("context")
        design_run_context(raw_context, design_id)  # a bad context is refused before any store read
        design = await self._call(self.store.get_design, owner, design_id)
        if edited:
            if design["language"] != SOLIDCRAFT:
                raise ValueError("only a SolidCraft design is changed by hand")
            since = f", starting from v{edited['version']}" if edited["version"] else ""
            text += EDITED_SUFFIX.format(since=since, name=edited["filename"], file=WORKING_FILES[SOLIDCRAFT])
        detailed = await self._call(self.traces.detailed, design_id)
        run_context = design_run_context(raw_context, design_id, detail=detailed)
        message: dict[str, Any] = {"role": "user", "content": text}
        if files:
            message["additional_kwargs"] = {"files": files}
        started_at = now()
        run = await self._runs(context).start(
            thread_id=design["thread_id"],
            input={"messages": [message]},
            context=run_context,
            stream_mode=list(STREAM_MODE),
            recursion_limit=design.get("steps") or DESIGN_RUN_STEPS,
        )
        choice = design_choice(run_context) if raw_context is not None else None
        await self._call(self.store.set_run, owner, design_id, run.run_id, choice=choice, started_at=started_at)
        return {"run_id": run.run_id, "thread_id": design["thread_id"]}

    async def messages(self, payload: Mapping[str, Any], context: Any) -> dict[str, Any]:
        """One page of the design's conversation, newest first in pages, oldest first within one.

        ``before_seq`` asks for the page before that feed position (the
        ``next_before_seq`` of the previous answer) and ``limit`` for its size.
        The cursor is the host's, never derived from the shown entries: hidden
        rows are left out, so a page can be short, or empty while ``has_more``.
        ``source`` says where the page came from: ``feed`` (durable, paged) or
        ``checkpoint`` (an older host, a thread with no feed rows, or a host
        that cannot serve the feed): then the whole checkpoint comes back at
        once and an older page is empty.
        """
        design = await self._call(self.store.get_design, self._owner(context), _id(payload, "design_id"))
        before_seq = _optional_int(payload, "before_seq", 1, MAX_SEQ, None)
        limit = _optional_int(payload, "limit", 1, MAX_MESSAGES, DEFAULT_MESSAGES)
        runs = self._runs(context)
        read_feed = getattr(runs, "list_messages", None)
        if callable(read_feed):
            try:
                page = await read_feed(thread_id=design["thread_id"], before_seq=before_seq, limit=limit)
            except AgentRunError as exc:
                # No feed to read: the memory database backend has no feedback
                # store, so a page holding a run's last answer is refused (503),
                # and a host may not serve the route (404, 501). The checkpoint
                # still holds the conversation. A refusal (403, 422) is the answer.
                if exc.status_code not in FEED_UNAVAILABLE:
                    raise
                page = None
            rows = page.get("data") if isinstance(page, Mapping) else None
            if isinstance(page, Mapping) and (rows or before_seq is not None):
                more = page.get("has_more") is True
                return {"messages": simplify_rows(rows), "has_more": more, "next_before_seq": _cursor(page.get("next_before_seq")) if more else None, "source": "feed"}
        if before_seq is not None:
            return {"messages": [], "has_more": False, "next_before_seq": None, "source": "checkpoint"}
        state = await runs.get_state(thread_id=design["thread_id"])
        values = state.get("values") if isinstance(state, Mapping) else None
        return {"messages": simplify_messages(values.get("messages") if isinstance(values, Mapping) else None), "has_more": False, "next_before_seq": None, "source": "checkpoint"}

    async def run_status(self, payload: Mapping[str, Any], context: Any) -> dict[str, Any]:
        """The run's status, why the host stopped it (``stop_reason``, a cap, else None) and when it started.

        ``error`` is the error the host recorded on the run (``AgentRun.error``,
        API 0.2.17), the reason the chat shows for a failed run, cut at
        ``MAX_ERROR_CHARS``; None when it recorded none. The page shows it as
        text, never as markup. ``started_at`` is known for the design's last
        run only (``last_run``), else None. Once the run has ended,
        ``log_full`` says whether it filled the design's detailed log.
        """
        owner = self._owner(context)
        design_id = _id(payload, "design_id")
        run_id = _run_id(payload)
        design = await self._call(self.store.get_design, owner, design_id)
        run = await self._runs(context).get(thread_id=design["thread_id"], run_id=run_id)
        last_run = await self._call(self.store.last_run, owner, design_id)
        stop_reason = getattr(run, "stop_reason", None)
        error = getattr(run, "error", None)
        status = {
            "status": run.status,
            "stop_reason": stop_reason if isinstance(stop_reason, str) and stop_reason else None,
            "error": _cut(error.strip(), MAX_ERROR_CHARS) if isinstance(error, str) and error.strip() else None,
            "started_at": last_run["started_at"] if last_run is not None and last_run["id"] == run_id else None,
        }
        if run.status in ACTIVE:
            return status
        if design.get("run_id") == run_id:
            await self._call(self.store.set_run, owner, design_id, None)
        # A finished run may have filled the design's log; the page shows it beside the switch.
        return {**status, "log_full": await self._call(self._log_full, design_id)}

    def _log_full(self, design_id: str) -> bool:
        """Whether the design's log is on and full: its calls are counted but no longer stored."""
        return self.traces.detailed(design_id) and self.traces.full(design_id)

    async def cancel(self, payload: Mapping[str, Any], context: Any) -> dict[str, Any]:
        design = await self._call(self.store.get_design, self._owner(context), _id(payload, "design_id"))
        await self._runs(context).cancel(thread_id=design["thread_id"], run_id=_run_id(payload))
        return {"cancelled": True}

    async def set_variant(self, payload: Mapping[str, Any], context: Any) -> dict[str, Any]:
        """Set what the design's next runs are told, whatever their model (variants.py); null leaves it to the configuration.

        For comparing two texts on one task. The page has no control for it. It is
        stored with the design and never read from a run's options.
        """
        owner = self._owner(context)
        design_id = _id(payload, "design_id")
        if not {"variant", "notes"} <= set(payload):
            raise ValueError("variant and notes are required (null for what the configuration says)")
        variant, notes = payload["variant"], payload["notes"]
        await self._call(self.store.set_variant, owner, design_id, variant, notes)
        return {"variant": variant, "notes": notes}

    # -- the detailed log and the Library ----------------------------------------

    async def set_detailed(self, payload: Mapping[str, Any], context: Any) -> dict[str, Any]:
        """Switch the design's detailed log on or off; it applies from the next model call."""
        owner = self._owner(context)
        design_id = _id(payload, "design_id")
        on = payload.get("on")
        if type(on) is not bool:
            raise ValueError("on must be true or false")
        await self._call(self.store.get_design, owner, design_id)
        return {"detailed": await self._call(self.traces.set_detailed, owner, design_id, on)}

    async def library(self, payload: Mapping[str, Any], context: Any) -> dict[str, Any]:
        """The owner's live designs, each with its log's switch, size and whether it is full.

        ``trash`` lists the trashed designs that still hold a log: their logs
        count toward the owner's cap, so the page offers to clear them.
        """
        owner = self._owner(context)
        designs = await self._call(self.store.list_designs, owner)
        trashed = await self._call(self.store.list_designs, owner, trash=True)
        stats = await self._call(self.traces.stats, [design["id"] for design in [*designs, *trashed]])
        return {
            "designs": [{**{key: design[key] for key in ("id", "title", "thread_id", "updated_at", "language")}, **stats[design["id"]]} for design in designs],
            "trash": [{"id": design["id"], "title": design["title"], "runs": stats[design["id"]]["runs"], "bytes": stats[design["id"]]["bytes"]} for design in trashed if stats[design["id"]]["bytes"] > 0],
        }

    async def trace_runs(self, payload: Mapping[str, Any], context: Any) -> dict[str, Any]:
        """The design's logged runs, oldest first, with their counts and sizes."""
        design = await self._call(self.store.get_design, self._owner(context), _id(payload, "design_id"))
        return {"runs": await self._call(self.traces.runs, design["id"])}

    async def export_run(self, payload: Mapping[str, Any], context: Any) -> dict[str, Any]:
        """One logged run as the canonical record ``cad-design.trace/1`` (export.py)."""
        owner = self._owner(context)
        design = await self._call(self.store.get_design, owner, _id(payload, "design_id"))
        run_id = _run_id(payload)
        options = check_options(payload)
        run = await self._call(self.traces.run, design["id"], run_id)
        runs = self._runs(context)
        evidence = await self._host_read(getattr(runs, "configuration_evidence", None), thread_id=design["thread_id"], run_id=run_id)
        current = await self._host_read(runs.get, thread_id=design["thread_id"], run_id=run_id)
        status = getattr(current, "status", None)
        # A run the host capped (model length, loop, tokens, safety) ends as success with a reason.
        stop_reason = getattr(current, "stop_reason", None)

        def build() -> dict[str, Any]:
            calls = self.traces.calls(design["id"], run_id)
            bodies = self.traces.bodies(design["id"], needed_bodies(calls))
            # Images are bodies of their own, read only when they are exported.
            if options["images"]:
                bodies.update(self.traces.bodies(design["id"], image_refs(bodies.values())))
            return build_record(
                design=design, run=run, calls=calls, bodies=bodies, evidence=evidence, status=status if isinstance(status, str) else None, options=options, stop_reason=stop_reason if isinstance(stop_reason, str) and stop_reason else None
            )

        return {"record": await self._call(build)}

    async def clear_trace(self, payload: Mapping[str, Any], context: Any) -> dict[str, Any]:
        """Remove the design's logged runs, in the Trash too (its log counts toward the cap); its switch stays as it is."""
        design = await self._call(self.store.get_design, self._owner(context), _id(payload, "design_id"), deleted=None)
        await self._call(self.traces.clear, design["id"])
        return {"cleared": True}

    @staticmethod
    async def _host_read(method, **kwargs) -> Any:
        """A host read the export can do without: None when the host lacks it or has no answer (404, 409)."""
        if not callable(method):
            return None
        try:
            return await method(**kwargs)
        except AgentRunError as exc:
            if exc.status_code in (404, 409):
                return None
            raise


ACTIONS = (
    "list_designs",
    "create_design",
    "get_design",
    "rename_design",
    "set_steps",
    "delete_design",
    "restore_design",
    "purge_design",
    "prompt",
    "messages",
    "run_status",
    "cancel",
    "set_variant",
    "set_detailed",
    "library",
    "trace_runs",
    "export_run",
    "clear_trace",
)
