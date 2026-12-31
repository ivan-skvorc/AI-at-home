"""The detailed log's recorder: every provider call of a logged design run, exactly as sent.

A lead-scoped middleware at ``Placement.MODEL_PHYSICAL``: inner of every
request transform (tool-result envelopes, elision, system coalescing, the
context guard's short tool schemas), so it sees the request the provider
receives, and a retry or fallback re-enters it as another attempt. It only
observes: it hands on the request it was given and returns the handler's
answer, and the host's wrapper drops anything else.

It records only when the run's ``cad-design`` option carries ``detail``, which
``prompt`` sets from the design's stored switch, never from the page. That
flag is checked first, so an ordinary run touches no store at all. A flagged
run must then be a live design's own conversation (the same thread binding as
the brief) whose switch is still on; a run whose switch went off part-way is
marked truncated. Recording fails open: an error is logged and the run goes on.
Store work runs in a worker thread, never on the event loop; a call the run's
stop cancels is recorded from one without being awaited.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import re
import time
from collections.abc import Callable, Mapping
from typing import Any

from deerflow_extension_api import plugin_run_options
from langchain.agents.middleware import AgentMiddleware
from langchain_core.utils.function_calling import convert_to_openai_tool

from .constants import DURABLE_CONTEXT, ID, IMAGE_REF, NAMESPACE, RUN_ID
from .notes import DETAIL_NOTE
from .store import Store
from .traces import Body, Call, Traces

logger = logging.getLogger(__name__)

#: What the run asked for, from its context: the record keeps it beside the model that answered,
#: whose ``effort`` is what was sent (model_identity).
REQUESTED_KEYS = ("model_name", "mode", "thinking_enabled", "is_plan_mode", "subagent_enabled", "reasoning_effort")
MAX_ERROR_CHARS = 300
#: An effort as a model config spells it (the run context's own check, actions.py EFFORT).
EFFORT = re.compile(r"[A-Za-z0-9_.-]{1,32}")
#: The host's view-image context message (ViewImageMiddleware): built anew for every request,
#: its id this prefix and a random suffix, or on a window over 64K its view round's assistant message id.
IMAGE_CONTEXT_ID = "view-image-context"
IMAGE_CONTEXT_MARKER = "deerflow_view_image_context"


def canonical(value: Any) -> str:
    return json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":"), default=str)


def body(kind: str, value: Any) -> Body:
    text = canonical(value)
    return Body(hashlib.sha256(text.encode()).hexdigest(), kind, text)


def dump_message(message: Any) -> dict[str, Any]:
    if hasattr(message, "model_dump"):
        return message.model_dump()
    if isinstance(message, Mapping):
        return dict(message)
    return {"type": "unknown", "content": str(message)}


def _is_image(part: Any) -> bool:
    return isinstance(part, Mapping) and part.get("type") in ("image_url", "image")


def stored_message(message: Any) -> tuple[dict[str, Any], list[Body]]:
    """A message as the log stores it, and the images it held.

    Each image part goes into a body of its own (kind ``image``), keyed by its
    digest, and the message keeps ``{"type": "image_ref", "sha": ...}`` in its
    place: an image is stored once per design however many requests resend it.
    The host builds its view-image context message anew for every request,
    with a fresh random id (on a window over 64K it keeps one message per
    look, under that look's id, until a newer look evicts it); that id is left
    out, so the same images are the same message and a retried request has
    the same digest (the next attempt). A durable-context message gets its id
    and the host's bookkeeping about it (``durable_context_...``) only after
    the first request that carries it, so those are left out too: the later
    requests only grew.
    """
    dump = dump_message(message)
    extra = dump.get("additional_kwargs")
    message_id = dump.get("id")
    if (isinstance(message_id, str) and message_id.startswith(IMAGE_CONTEXT_ID)) or (isinstance(extra, Mapping) and extra.get(IMAGE_CONTEXT_MARKER) is True):
        dump = {**dump, "id": None}
    elif isinstance(extra, Mapping) and extra.get(DURABLE_CONTEXT) is True:
        dump = {**dump, "id": None, "additional_kwargs": {key: value for key, value in extra.items() if key == DURABLE_CONTEXT or not key.startswith("durable_context_")}}
    content = dump.get("content")
    if not isinstance(content, list) or not any(_is_image(part) for part in content):
        return dump, []
    images: list[Body] = []
    parts = []
    for part in content:
        if _is_image(part):
            image = body("image", part)
            images.append(image)
            parts.append({"type": IMAGE_REF, "sha": image.sha})
        else:
            parts.append(part)
    return {**dump, "content": parts}, images


def system_text(message: Any) -> str:
    content = getattr(message, "content", "") if message is not None else ""
    if isinstance(content, str):
        return content
    return "\n".join(part.get("text", "") if isinstance(part, dict) else str(part) for part in content or ())


def tool_schema(tool: Any) -> dict[str, Any]:
    """A bound tool as the provider receives it; the guard may already have sent the short dict form."""
    if isinstance(tool, Mapping):
        return dict(tool)
    try:
        return convert_to_openai_tool(tool)
    except Exception:
        return {"type": "function", "function": {"name": str(getattr(tool, "name", type(tool).__name__))}}


def _effort(model: Any) -> str | None:
    """The reasoning effort the chat model was built with, where its class keeps one; else None.

    The run's ``reasoning_effort`` is what the composer asked for; the factory
    drops it for a model with no effort control and maps it for one that has,
    so only the built model says what the provider was sent. Read from the
    fields the chat classes use, in order: ``effort`` (ChatAnthropic),
    ``reasoning_effort`` (ChatOpenAI), ``output_config.effort``, and
    ``reasoning``'s ``effort`` or, as ChatOllama spells a level, ``reasoning``
    itself; ChatOllama's ``reasoning=True`` is a switch, not an effort. Last,
    an ``effort`` or ``reasoning_effort`` key in ``extra_body`` or
    ``model_kwargs``, at most two levels down: where a contract's custom
    ``effort.path`` (``extra_body.thinking.effort``) puts it.
    """
    for attribute in ("effort", "reasoning_effort", "output_config", "reasoning"):
        value = getattr(model, attribute, None)
        if isinstance(value, Mapping):
            value = value.get("effort") if attribute in ("output_config", "reasoning") else None
        if isinstance(value, str) and EFFORT.fullmatch(value):
            return value
    for attribute in ("extra_body", "model_kwargs"):
        value = _effort_in(getattr(model, attribute, None), depth=2)
        if value is not None:
            return value
    return None


def _effort_in(value: Any, *, depth: int) -> str | None:
    """An effort-shaped ``effort`` or ``reasoning_effort`` in a request mapping, *depth* levels down at most."""
    if not isinstance(value, Mapping):
        return None
    for key in ("effort", "reasoning_effort"):
        found = value.get(key)
        if isinstance(found, str) and EFFORT.fullmatch(found):
            return found
    if depth > 0:
        for nested in value.values():
            found = _effort_in(nested, depth=depth - 1)
            if found is not None:
                return found
    return None


def model_identity(model: Any) -> dict[str, Any]:
    """The chat model's class, model id and the effort it was built with; never its URL, headers or keys."""
    identity: dict[str, Any] = {"class": type(model).__name__}
    for attribute in ("model", "model_name", "model_id"):
        value = getattr(model, attribute, None)
        if isinstance(value, str) and value:
            identity["id"] = value
            break
    effort = _effort(model)
    if effort is not None:
        identity["effort"] = effort
    return identity


def answer_message(response: Any) -> Any:
    """The assistant message in a handler's answer (a ModelResponse, its extended form, or a message)."""
    response = getattr(response, "model_response", response)
    result = getattr(response, "result", None)
    for message in reversed(result if isinstance(result, list) else [response]):
        if getattr(message, "type", None) in ("ai", "AIMessageChunk"):
            return message
    return None


def reasoning_of(message: Any) -> str:
    extra = getattr(message, "additional_kwargs", None) or {}
    text = extra.get("reasoning_content") if isinstance(extra, Mapping) else None
    if isinstance(text, str) and text:
        return text
    content = getattr(message, "content", None)
    if isinstance(content, list):
        return "".join(str(part.get("reasoning") or part.get("thinking") or part.get("text") or "") for part in content if isinstance(part, Mapping) and part.get("type") in ("reasoning", "thinking"))
    return ""


def _context(runtime: Any) -> Mapping[str, Any]:
    context = getattr(runtime, "context", None)
    return context if isinstance(context, Mapping) else {}


class DesignTrace(AgentMiddleware):
    def __init__(self, store: Store, traces: Traces, *, chosen: Callable[[str, str], dict[str, Any]] | None = None):
        super().__init__()
        self.store = store
        self.traces = traces
        #: What the brief's middleware chose for a run (DesignMode.chosen), by design and run.
        self.chosen = chosen

    @staticmethod
    def target(runtime: Any) -> tuple[str, str, str, Mapping[str, Any]] | None:
        """The design, thread and run of a logged run, from the run options alone (no store)."""
        context = _context(runtime)
        options = plugin_run_options(context, NAMESPACE)
        if options.get("detail") is not True:
            return None
        design_id, thread_id, run_id = options.get("design_id"), context.get("thread_id"), context.get("run_id")
        if not isinstance(design_id, str) or not ID.fullmatch(design_id) or not isinstance(thread_id, str) or not thread_id or not isinstance(run_id, str) or not RUN_ID.fullmatch(run_id):
            return None
        return design_id, thread_id, run_id, context

    def capture(self, request: Any, target: tuple[str, str, str, Mapping[str, Any]]) -> Call | None:
        """The request as sent, if this run's design is bound to its thread and still logged."""
        design_id, thread_id, run_id, context = target
        if self.store.design_for_thread(design_id, thread_id) is None:
            return None
        if not self.traces.detailed(design_id):
            # Switched off during this run: what it recorded is not the whole run.
            self.traces.cut(design_id, run_id)
            return None
        system = system_text(request.system_message)
        system_body = body("system", system)
        tools_body = body("tools", [tool_schema(tool) for tool in request.tools or ()])
        messages, images = [], []
        for message in request.messages:
            stored, held = stored_message(message)
            messages.append(body("message", stored))
            images.extend(held)
        request_sha = hashlib.sha256("".join([system_body.sha, tools_body.sha, *(message.sha for message in messages)]).encode()).hexdigest()
        requested = {key: context[key] for key in REQUESTED_KEYS if isinstance(context.get(key), str | bool)}
        return Call(
            design_id=design_id,
            run_id=run_id,
            thread_id=thread_id,
            requested=requested,
            model=model_identity(request.model),
            system=system_body,
            tools=tools_body,
            messages=messages,
            images=images,
            request_sha=request_sha,
            detail_note=DETAIL_NOTE in system,
            choice=self.chosen(design_id, run_id) if self.chosen is not None else {},
            started_ms=int(time.time() * 1000),
        )

    def finish(self, call: Call, response: Any, error: BaseException | None, latency_ms: int) -> None:
        call.latency_ms = latency_ms
        message = answer_message(response) if error is None else None
        if message is None:
            detail = str(error)[:MAX_ERROR_CHARS] if error is not None else ""
            call.error = (f"{type(error).__name__}: {detail}" if detail else type(error).__name__) if error is not None else "no assistant message"
        else:
            call.ok = True
            call.response = body("response", dump_message(message))
            metadata = getattr(message, "response_metadata", None) or {}
            provider = next((metadata.get(key) for key in ("model_name", "model") if isinstance(metadata.get(key), str) and metadata.get(key)), None)
            call.provider_model = provider
            call.finish_reason = next((str(metadata[key]) for key in ("finish_reason", "done_reason", "stop_reason") if metadata.get(key)), None)
            usage = getattr(message, "usage_metadata", None)
            call.usage = json.loads(canonical(usage)) if isinstance(usage, Mapping) else {}
            call.tool_calls = len(getattr(message, "tool_calls", None) or ())
            call.reasoning_chars = len(reasoning_of(message))
        self.traces.record(call)

    @staticmethod
    def _safely(step, *args) -> Any:
        try:
            return step(*args)
        except Exception:
            logger.warning("cad-design: the detailed log skipped a model call", exc_info=True)
            return None

    def wrap_model_call(self, request, handler):
        target = self.target(request.runtime)
        if target is None:
            return handler(request)
        call = self._safely(self.capture, request, target)
        if call is None:
            return handler(request)
        call.started_ms, started = int(time.time() * 1000), time.monotonic()
        try:
            response = handler(request)
        except Exception as exc:
            self._safely(self.finish, call, None, exc, int((time.monotonic() - started) * 1000))
            raise
        self._safely(self.finish, call, response, None, int((time.monotonic() - started) * 1000))
        return response

    async def awrap_model_call(self, request, handler):
        target = self.target(request.runtime)
        if target is None:
            return await handler(request)
        call = await asyncio.to_thread(self._safely, self.capture, request, target)
        if call is None:
            return await handler(request)
        call.started_ms, started = int(time.time() * 1000), time.monotonic()
        try:
            response = await handler(request)
        except asyncio.CancelledError as exc:
            # A stopped run: its last request holds the results it never answered. The
            # write is handed to a worker thread and not awaited, so the stop goes on at once.
            try:
                asyncio.get_running_loop().run_in_executor(None, self._safely, self.finish, call, None, exc, int((time.monotonic() - started) * 1000))
            except RuntimeError:
                pass
            raise
        except Exception as exc:
            await asyncio.to_thread(self._safely, self.finish, call, None, exc, int((time.monotonic() - started) * 1000))
            raise
        await asyncio.to_thread(self._safely, self.finish, call, response, None, int((time.monotonic() - started) * 1000))
        return response
