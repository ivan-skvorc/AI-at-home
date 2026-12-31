"""One logged run as the canonical record ``cad-design.trace/1``, for the Library's export.

The record is built here, from the stored calls (traces.py), so the page only
converts it to a file format. Its parts:

- ``run``: what was asked (model, mode, effort) and what answered: the
  effective config model from the host's assembly evidence and the provider
  models the calls reported, with counts, tokens and times.
- ``segments``: the run as training examples. A segment is a stretch of calls
  whose requests only grew by answers and tool results: same system text, same
  tools, each call's messages starting with the previous call's, and no user
  message added. Compaction, a new date reminder, a system text that grew, a
  durable-context message of the host's (it lists the skills the model read
  and the files named by tool output no longer in the request, so one follows
  the skill read and one follows a compaction, not a render, whose result
  shows its own folder), a message the host adds for one request (a
  loop or budget warning, and on a window of 64K or less the images a
  view_image call loaded) or one it drops (on a larger window a look's images,
  which stay after it until a newer look's cap evicts them) start the next
  one. So every trainable turn of a segment comes after its last user message,
  where Qwen-style chat templates write reasoning. Its ``messages`` are the
  last call's request plus that call's answer, in OpenAI chat form (assistant
  ``reasoning_content``, and ``tool_calls`` with JSON-string ``arguments``
  beside ``content`` that is ``""`` when the model wrote no text); assistant
  turns before ``trainable_from`` came from an earlier context and carry
  ``"weight": 0``. From ``trainable_from`` on, an assistant turn is the answer
  as recorded, not a later request's copy of it, which the host may have
  rewritten (a blocked write's payload is elided in every later request). A
  turn holding a tool call the provider could not parse keeps it, with its raw
  arguments, so its tool result still has its call, and carries ``"weight": 0``.
  A segment lists ``tools`` only when they differ from the record's.
  ``durable_context`` lists the positions in ``messages`` of the host's
  durable-context messages (``additional_kwargs.durable_context_data``), user
  messages the host builds from the run's state. ``context_from`` is the
  first message after the previous segment's last answer (its tool results,
  and what the host added, come from there), or None. ``continues`` says the
  segment goes on with the previous one's conversation: the same tools, a
  system text equal or grown by passages the host added (``grew``), and the
  messages before that answer the previous segment's, less those the host
  added for some requests only (user or system messages, at the end or, for a
  look's images, earlier on) and the durable-context message on either side. A rewritten context (compaction) does not continue, even
  when it kept only the prompt and that answer.
- ``ending``: when the run's last model call failed or was stopped, what it
  had been sent after the last answer (the results the run never answered),
  as context only, and its error; else None.
- ``calls``: every attempt, retries and failures included, for filtering;
  ``complete`` is false for one the log was too full to store.

``run.stop_reason`` is the host's reason for ending a run it capped (a
model-length, loop, token or safety cap ends it as ``success`` with a
reason), so a filter on finished runs can leave such runs out.

What the student model will not see is removed by default: secrets in the
shapes of API keys, tokens and PEM private keys (``redact``), the user's
``<memory>`` facts (``strip_memory``), and the detailed-log note and the note
for the model's family (``strip_detail_note``); images become ``[image]``
unless ``images`` is set. The family's note goes because the student is usually
of another family; the reading line and the loop card stay, because it gets
those too. ``run.variant``, ``variant_reason``, ``family``, ``family_key`` and
``small_window`` say what the run was told and why (variants.py), and are None
on a run logged before that was chosen; ``run.family_note`` says whether it got
its family's note.
Images are stored apart from their messages (trace_middleware.stored_message)
and read only when ``images`` is set (``image_refs``).
"""

from __future__ import annotations

import json
import os
import re
from collections.abc import Callable, Iterable, Mapping, Sequence
from typing import Any

from .constants import DURABLE_CONTEXT, IMAGE_REF
from .notes import DETAIL_NOTE
from .traces import stamp

SCHEMA = "cad-design.trace/1"
REDACTED = "[REDACTED]"
IMAGE = "[image]"
OPTIONS = {"redact": True, "strip_memory": True, "strip_detail_note": True, "images": False}

#: Secret shapes, replaced wherever they appear: private keys, provider and platform tokens.
SECRETS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----.*?-----END [A-Z0-9 ]*PRIVATE KEY-----", re.S), REDACTED),
    (re.compile(r"\bsk-[A-Za-z0-9_-]{16,}"), REDACTED),
    (re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}"), REDACTED),
    (re.compile(r"\bgithub_pat_[A-Za-z0-9_]{20,}"), REDACTED),
    (re.compile(r"\bxox[abposr]-[A-Za-z0-9-]{10,}"), REDACTED),
    (re.compile(r"\bAKIA[0-9A-Z]{16}\b"), REDACTED),
    (re.compile(r"\bAIza[0-9A-Za-z_-]{35}"), REDACTED),
    (re.compile(r"\bhf_[A-Za-z0-9]{30,}"), REDACTED),
    (re.compile(r"(?i)\b(bearer)\s+[A-Za-z0-9._~+/-]{8,}=*"), r"\1 " + REDACTED),
)
MEMORY = re.compile(r"<memory>.*?</memory>\n*", re.S)
_ROLES = {
    "system": "system",
    "SystemMessageChunk": "system",
    "human": "user",
    "user": "user",
    "HumanMessageChunk": "user",
    "ai": "assistant",
    "assistant": "assistant",
    "AIMessageChunk": "assistant",
    "tool": "tool",
    "ToolMessageChunk": "tool",
}


def redact(text: str) -> str:
    for pattern, replacement in SECRETS:
        text = pattern.sub(replacement, text)
    return text


def strip_memory(text: str) -> str:
    return MEMORY.sub("", text)


def strip_notes(text: str, family_note: str | None) -> str:
    """The system text without the detailed-log note and the family's note this run was sent."""
    for note in filter(None, (DETAIL_NOTE, family_note)):
        text = text.replace("\n\n" + note, "").replace(note, "")
    return text


def check_options(payload: Mapping[str, Any]) -> dict[str, bool]:
    options = {}
    for key, default in OPTIONS.items():
        value = payload.get(key, default)
        if type(value) is not bool:
            raise ValueError(f"{key} must be true or false")
        options[key] = value
    return options


class _Clean:
    """The export options applied to text: memory only in context (system, user), secrets everywhere."""

    def __init__(self, options: Mapping[str, bool]):
        self.options = options

    def text(self, value: str, *, context: bool = False) -> str:
        if context and self.options["strip_memory"]:
            value = strip_memory(value)
        return redact(value) if self.options["redact"] else value

    def data(self, value: Any) -> Any:
        if isinstance(value, str):
            return self.text(value)
        if isinstance(value, list):
            return [self.data(item) for item in value]
        if isinstance(value, Mapping):
            return {key: self.data(item) for key, item in value.items()}
        return value


def reasoning_of(message: Any) -> str:
    """The reasoning text of a message, or of the dump the log keeps of it."""
    extra, content = (message.get(key) if isinstance(message, Mapping) else getattr(message, key, None) for key in ("additional_kwargs", "content"))
    text = extra.get("reasoning_content") if isinstance(extra, Mapping) else None
    if isinstance(text, str) and text:
        return text
    if isinstance(content, list):
        return "".join(str(part.get("reasoning") or part.get("thinking") or part.get("text") or "") for part in content if isinstance(part, Mapping) and part.get("type") in ("reasoning", "thinking"))
    return ""


def _image_url(part: Mapping[str, Any]) -> str | None:
    image = part.get("image_url")
    if isinstance(image, Mapping) and isinstance(image.get("url"), str):
        return image["url"]
    if isinstance(image, str):
        return image
    if isinstance(part.get("url"), str):
        return part["url"]
    data = part.get("base64") or (part.get("data") if part.get("source_type") == "base64" else None)
    if isinstance(data, str):
        return f"data:{part.get('mime_type') or 'image/png'};base64,{data}"
    return None


def _content(content: Any, clean: _Clean, *, context: bool, images: Mapping[str, Any] | None, joiner: str) -> str | list[dict[str, Any]]:
    """Message content as text, or as OpenAI parts when images are kept (``images``: their bodies) and present."""
    if isinstance(content, str):
        return clean.text(content, context=context)
    parts: list[dict[str, Any]] = []
    for part in content if isinstance(content, list) else []:
        if isinstance(part, str):
            parts.append({"type": "text", "text": clean.text(part, context=context)})
        elif isinstance(part, Mapping) and part.get("type", "text") == "text" and isinstance(part.get("text"), str):
            parts.append({"type": "text", "text": clean.text(part["text"], context=context)})
        elif isinstance(part, Mapping) and part.get("type") in ("image_url", "image", IMAGE_REF):
            image = images.get(part.get("sha")) if images is not None and part.get("type") == IMAGE_REF else part
            url = _image_url(image) if images is not None and isinstance(image, Mapping) else None
            parts.append({"type": "image_url", "image_url": {"url": url}} if url else {"type": "text", "text": IMAGE})
    if any(part["type"] == "image_url" for part in parts):
        return parts
    return joiner.join(part["text"] for part in parts)


def role_of(dump: Any) -> str | None:
    """A stored message's OpenAI role, or None for a kind it has none for."""
    if not isinstance(dump, Mapping):
        return None
    kind = dump.get("type")
    return _ROLES.get(dump.get("role") if kind == "chat" else kind)


def durable(dump: Any) -> bool:
    """Whether a stored message is one of the host's durable-context messages, which are context, not conversation."""
    extra = dump.get("additional_kwargs") if isinstance(dump, Mapping) else None
    return isinstance(extra, Mapping) and extra.get(DURABLE_CONTEXT) is True


def openai_message(dump: Mapping[str, Any], clean: _Clean, *, images: Mapping[str, Any] | None, reasoning: Mapping[str, str]) -> dict[str, Any] | None:
    """One stored LangChain message dump in OpenAI chat form, or None for a kind it has no form for.

    ``images`` holds the image bodies when images are exported, else None.
    """
    role = role_of(dump)
    if role is None:
        return None
    if role in ("system", "user"):
        return {"role": role, "content": _content(dump.get("content"), clean, context=True, images=images if role == "user" else None, joiner="\n")}
    if role == "tool":
        return {"role": "tool", "tool_call_id": str(dump.get("tool_call_id") or ""), "name": str(dump.get("name") or ""), "content": _content(dump.get("content"), clean, context=False, images=None, joiner="\n")}
    text = _content(dump.get("content"), clean, context=False, images=None, joiner="")
    calls = [
        {"id": str(call.get("id") or ""), "type": "function", "function": {"name": str(call.get("name") or ""), "arguments": json.dumps(clean.data(call.get("args") if call.get("args") is not None else {}), ensure_ascii=False)}}
        for call in dump.get("tool_calls") or ()
        if isinstance(call, Mapping)
    ]
    # A call the provider sent unparseable arguments for (LangChain's invalid_tool_calls):
    # the host answers it with an error result for its id, so it stays, as the provider
    # was sent it, with its raw arguments; it is no answer to imitate.
    invalid = [
        {"id": str(call.get("id") or ""), "type": "function", "function": {"name": str(call.get("name") or ""), "arguments": clean.text(call["args"]) if isinstance(call.get("args"), str) else ""}}
        for call in dump.get("invalid_tool_calls") or ()
        if isinstance(call, Mapping)
    ]
    calls += invalid
    # Content stays a string beside tool calls: Qwen templates concatenate it, and null breaks them.
    message: dict[str, Any] = {"role": "assistant", "content": text}
    # The request's copy of an earlier answer may have lost its reasoning; the recorded answer has it.
    thought = reasoning_of(dump) or reasoning.get(str(dump.get("id") or ""), "")
    if thought:
        message["reasoning_content"] = clean.text(thought)
    if calls:
        message["tool_calls"] = calls
    if invalid:
        message["weight"] = 0
    return message


def as_answered(copy: Mapping[str, Any], answer: Mapping[str, Any]) -> dict[str, Any]:
    """A request's copy of an earlier answer, with what the model wrote.

    The host may rewrite an answer in later requests: a blocked write's payload
    becomes a placeholder. The text and reasoning are the answer's; the calls
    are the copy's (the ones whose results follow), each with the answer's
    arguments where the answer holds a call of that id. Call ids repeat across
    turns, so they are matched within this one message only.
    """

    def calls(key: str) -> list[Any]:
        recorded = {str(call.get("id")): call for call in answer.get(key) or () if isinstance(call, Mapping) and call.get("id")}
        return [recorded.get(str(call.get("id") or ""), call) if isinstance(call, Mapping) else call for call in copy.get(key) or ()]

    return {**answer, "tool_calls": calls("tool_calls"), "invalid_tool_calls": calls("invalid_tool_calls")}


def image_refs(bodies: Iterable[Any]) -> set[str]:
    """The image bodies the stored messages refer to; read only when images are exported."""
    shas: set[str] = set()
    for dump in bodies:
        content = dump.get("content") if isinstance(dump, Mapping) else None
        for part in content if isinstance(content, list) else ():
            if isinstance(part, Mapping) and part.get("type") == IMAGE_REF and isinstance(part.get("sha"), str):
                shas.add(part["sha"])
    return shas


def _usable(call: Mapping[str, Any], bodies: Mapping[str, Any]) -> bool:
    shas = [call["system_sha"], call["tools_sha"], call["response_sha"], *call["message_shas"]]
    return call["ok"] and call["complete"] and all(isinstance(sha, str) and sha in bodies for sha in shas)


def _grows(call: Mapping[str, Any], previous: Mapping[str, Any], bodies: Mapping[str, Any]) -> bool:
    """Whether ``call``'s request is ``previous``'s plus answers and tool results, no user message among them."""
    before = previous["message_shas"]
    if (call["system_sha"], call["tools_sha"]) != (previous["system_sha"], previous["tools_sha"]) or call["message_shas"][: len(before)] != before:
        return False
    return not any(role_of(bodies[sha]) == "user" for sha in call["message_shas"][len(before) :])


def _groups(calls: Sequence[Mapping[str, Any]], bodies: Mapping[str, Any]) -> list[list[Mapping[str, Any]]]:
    """The final good attempt of each call, grouped into segments whose requests only grew."""
    final: dict[int, Mapping[str, Any]] = {}
    for call in calls:  # ordered by seq, attempt: a later good attempt wins
        if _usable(call, bodies):
            final[call["seq"]] = call
    groups: list[list[Mapping[str, Any]]] = []
    for seq in sorted(final):
        call = final[seq]
        if groups and _grows(call, groups[-1][-1], bodies):
            groups[-1].append(call)
        else:
            groups.append([call])
    return groups


def _paragraphs_kept(before: str, after: str) -> bool:
    """Whether ``before``'s paragraphs appear in ``after`` in order, with others between them."""
    remaining = iter(after.split("\n\n"))
    return all(any(paragraph == candidate for candidate in remaining) for paragraph in before.split("\n\n"))


def grew(before: str, after: str) -> bool:
    """Whether ``after`` is ``before`` with passages added.

    One passage added anywhere, or whole paragraphs added between ``before``'s
    paragraphs. The host now sends its tool-result note and the durable-context
    authority contract from a design run's first call. In logs from before that,
    the note came once a request held a tool result, before the date reminder
    that closes the system text, and the contract at its end at the same call,
    once the model had read a skill.
    """
    if len(after) < len(before):
        return False
    head = len(os.path.commonprefix([before, after]))
    tail = len(os.path.commonprefix([before[::-1], after[::-1]]))
    return head + tail >= len(before) or _paragraphs_kept(before, after)


def _link(first: Mapping[str, Any], previous: Mapping[str, Any], bodies: Mapping[str, Any]) -> tuple[int | None, bool]:
    """Where a segment's first request holds the previous segment's last answer, and whether it continues it.

    Returns the position just after that answer's copy (found by message id;
    None when the request no longer holds it) and whether the segment goes on
    with the same conversation: same tools, a system text that only grew
    (``grew``), and the messages before the copy the previous request's own.
    Messages the previous request had and this one lacks rode some requests
    only, so they are user or system messages the host adds (the images a
    view_image call loaded, a warning); an answer or a tool result among them
    is history a compaction summarized away, as when the kept tail starts at
    that very answer behind the rescued prompt. The host's durable-context
    messages are left out on both sides: one is added once a skill is read or
    a file tool output named leaves the request, and a compaction replaces
    them (one holds its summary).
    """
    answer = bodies[previous["response_sha"]]
    answer_id = answer.get("id") if isinstance(answer, Mapping) else None
    shas = first["message_shas"]
    at = None
    if isinstance(answer_id, str) and answer_id:
        at = next((i for i in range(len(shas) - 1, -1, -1) if isinstance(bodies[shas[i]], Mapping) and bodies[shas[i]].get("id") == answer_id), None)
    if at is None:
        return None, False
    system, before = bodies[first["system_sha"]], bodies[previous["system_sha"]]
    grown = isinstance(system, str) and isinstance(before, str) and grew(before, system)
    mine = [sha for sha in shas[:at] if not durable(bodies[sha])]
    theirs = [sha for sha in previous["message_shas"] if not durable(bodies[sha])]
    return at + 1, grown and first["tools_sha"] == previous["tools_sha"] and _less_added_messages(theirs, mine, bodies)


def _less_added_messages(theirs: Sequence[str], mine: Sequence[str], bodies: Mapping[str, Any]) -> bool:
    """Whether ``mine`` is ``theirs`` in order, less user or system messages only.

    Those rode some requests only: after the last answer (a warning, the images
    of a look on a small window), or earlier on (on a larger window a look's
    images stay after it until a newer look's cap drops them).
    """
    position = 0
    for sha in theirs:
        if position < len(mine) and mine[position] == sha:
            position += 1
        elif role_of(bodies[sha]) in ("assistant", "tool"):
            return False
    return position == len(mine)


def _ending(calls: Sequence[Mapping[str, Any]], groups: Sequence[Sequence[Mapping[str, Any]]], bodies: Mapping[str, Any]) -> tuple[list[Any], str | None] | None:
    """The run's last call when it failed after the last usable one: what it was sent after that answer, and its error.

    The failed request holds the tool results of the last answer, which no
    segment has (a segment ends at an answer). They are the run's evidence of
    what that answer did, a render's version among them.
    """
    last = calls[-1] if calls else None
    if last is None or last["ok"] or (groups and last["seq"] <= groups[-1][-1]["seq"]):
        return None
    error = last["error"]
    sent = next((call for call in reversed(calls) if call["seq"] == last["seq"] and call["complete"] and all(sha in bodies for sha in call["message_shas"])), None)
    if sent is None or not groups:
        return [], error
    answer = bodies.get(groups[-1][-1]["response_sha"])
    answer_id = answer.get("id") if isinstance(answer, Mapping) else None
    shas = sent["message_shas"]
    at = next((i for i in range(len(shas) - 1, -1, -1) if isinstance(answer_id, str) and answer_id and isinstance(bodies[shas[i]], Mapping) and bodies[shas[i]].get("id") == answer_id), None)
    if at is None:
        return [], error
    return [bodies[sha] for sha in shas[at + 1 :] if not durable(bodies[sha])], error


def needed_bodies(calls: Sequence[Mapping[str, Any]]) -> set[str]:
    shas: set[str] = set()
    for call in calls:
        shas.update(sha for sha in (call["system_sha"], call["tools_sha"], call["response_sha"]) if sha)
        shas.update(call["message_shas"])
    return shas


def build_record(
    *,
    design: Mapping[str, Any],
    run: Mapping[str, Any],
    calls: Sequence[Mapping[str, Any]],
    bodies: Mapping[str, Any],
    evidence: Mapping[str, Any] | None,
    status: str | None,
    options: Mapping[str, bool],
    stop_reason: str | None = None,
) -> dict[str, Any]:
    clean = _Clean(options)
    note: Callable[[str], str] = (lambda text: strip_notes(text, run["family_note"])) if options["strip_detail_note"] else (lambda text: text)
    groups = _groups(calls, bodies)
    # Each answer as recorded, by message id: the request copies of earlier
    # answers may have lost their reasoning, or been rewritten.
    answers = {str(bodies[call["response_sha"]].get("id") or ""): bodies[call["response_sha"]] for group in groups for call in group}
    answers.pop("", None)
    reasoning = {key: reasoning_of(answer) for key, answer in answers.items()}
    images = bodies if options["images"] else None
    tools_sha = groups[0][0]["tools_sha"] if groups else None
    segments, segment_of = [], {}
    for index, group in enumerate(groups):
        first, last = group[0], group[-1]
        after, continues = _link(first, groups[index - 1][-1], bodies) if index else (None, False)
        dumps = [bodies[sha] for sha in last["message_shas"]] + [bodies[last["response_sha"]]]
        messages, trainable_from, context_from, host = [], None, None, []
        for position, dump in enumerate(dumps):
            if position == len(first["message_shas"]):
                trainable_from = len(messages)
            if position == after:
                context_from = len(messages)
            if not isinstance(dump, Mapping):
                continue
            answer = answers.get(str(dump.get("id") or "")) if position >= len(first["message_shas"]) else None
            if answer is not None and role_of(dump) == "assistant":
                dump = as_answered(dump, answer)
            message = openai_message(dump, clean, images=images, reasoning=reasoning)
            if message is None:
                continue
            if message["role"] == "assistant" and position < len(first["message_shas"]):
                message["weight"] = 0
            if durable(dump):
                host.append(len(messages))
            messages.append(message)
        segment: dict[str, Any] = {
            "system": clean.text(note(str(bodies[last["system_sha"]])), context=True),
            "messages": messages,
            "trainable_from": trainable_from,
            "context_from": context_from,
            "continues": continues,
            "durable_context": host,
            "calls": [call["seq"] for call in group],
        }
        if last["tools_sha"] != tools_sha:
            segment["tools"] = clean.data(bodies[last["tools_sha"]])
        segments.append(segment)
        segment_of.update({id(call): index for call in group})
    final = [call for group in groups for call in group]
    ending: dict[str, Any] | None = None
    if (unanswered := _ending(calls, groups, bodies)) is not None:
        sent, error = unanswered
        converted = (openai_message(dump, clean, images=images, reasoning=reasoning) for dump in sent if isinstance(dump, Mapping))
        ending = {"messages": [message for message in converted if message is not None], "error": clean.text(error) if error else None}
    tool_ms = sum(max(0, after["started_ms"] - before["started_ms"] - before["latency_ms"]) for before, after in zip(final, final[1:], strict=False) if before["tool_calls"])
    return {
        "schema": SCHEMA,
        "exported_at": stamp(),
        "options": dict(options),
        "design": {key: design[key] for key in ("id", "title", "thread_id")},
        "run": {
            "run_id": run["run_id"],
            "started_at": run["started_at"],
            "ended_at": run["ended_at"],
            "status": status,
            "stop_reason": stop_reason,
            "fidelity": "detailed",
            "requested": run["requested"],
            "effective_model": evidence.get("model") if isinstance(evidence, Mapping) and isinstance(evidence.get("model"), str) else None,
            "parameters": dict(evidence.get("parameters") or {}) if isinstance(evidence, Mapping) and isinstance(evidence.get("parameters"), Mapping) else {},
            "provider_models": run["provider_models"],
            "calls": len({call["seq"] for call in calls}),
            "attempts": len(calls),
            "tool_calls": sum(call["tool_calls"] for call in final),
            "tokens": {"input": run["input_tokens"], "output": run["output_tokens"]},
            "reasoning_chars": run["reasoning_chars"],
            "model_seconds": round(run["model_ms"] / 1000, 3),
            "tool_seconds": round(tool_ms / 1000, 3),
            "truncated": bool(run["truncated"]) or any(not call["complete"] for call in calls),
            "detail_note": run["detail_note"],
            **{key: run[key] for key in ("variant", "variant_reason", "family", "family_key", "small_window")},
            "family_note": bool(run["family_note"]),
        },
        "tools": clean.data(bodies[tools_sha]) if tools_sha else [],
        "segments": segments,
        "ending": ending,
        "calls": [
            {
                "seq": call["seq"],
                "attempt": call["attempt"],
                "ok": call["ok"],
                "complete": call["complete"],
                "started_at": stamp(call["started_ms"]),
                "latency_ms": call["latency_ms"],
                "model": call["model"],
                "provider_model": call["provider_model"],
                "finish_reason": call["finish_reason"],
                "usage": call["usage"],
                "tool_calls": call["tool_calls"],
                "reasoning_chars": call["reasoning_chars"],
                "error": clean.text(call["error"]) if call["error"] else None,
                "segment": segment_of.get(id(call)),
            }
            for call in calls
        ],
    }
