"""Ask the model endpoints what docs/cad-parity-fixes.md still waits on, in one run.

Only the server that holds the subscriptions can see how the providers answer, so
a fix that depends on an answer waits for a run of this. The run of 2027-01-01
settled all but Kimi; run it again when a provider or a plan changes. It asks each
question once, through the repository's own clients and the grants or keys it already stores:

* C1  Does ChatGPT's plan endpoint take an image, and which catalog key says so?
* A2  Does ChatGPT's catalog give a context window per model, and under which key?
* C2  Which catalog key names image input at the Grok CLI proxy, api.x.ai and Kimi?
      Does the Grok proxy take an image?
* B3  Does the Grok proxy take a model's own ``reasoning_content`` back?
* B4  Does api.x.ai's Responses API stream encrypted reasoning, and take it back
      after a tool call?
* F2  Which ``reasoning_effort`` values do grok-4.7 and grok-4.3 accept on api.x.ai?

Run it on the host whose Gateway is connected, then paste the printed block back::

    docker exec deer-flow-gateway sh -c "cd /app/backend && .venv/bin/python scripts/cad_endpoint_checks.py"

``--dry-run`` lists the requests and sends none.

**What it prints.** Model ids, the names of catalog keys, true/false, window sizes
and HTTP statuses with the provider's short error code. Every printed word passes
``_safe``; a value, a message, a header or a body is never printed.

**What it changes.** Nothing: no file is written and no setting is switched. A
grant that has expired is refreshed first, as before any run, and the
repository saves the new grant as it always does.

**What it costs.** At most ``MAX_REQUESTS`` requests besides a token refresh, never
retried and never traced to LangSmith. F2 stops at ``EFFORT_MAX_TOKENS`` tokens.
B4 stops at ``REASONING_MAX_TOKENS``, which on xAI's Responses API does not count the
reasoning, so its three short questions can think for a few hundred tokens more.
The subscription questions ask for one word and carry no output limit: ChatGPT's
plan endpoint rejects one, and a limit the Grok proxy might reject would spoil the
answer.
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import logging
import os
import re
import struct
import sys
import time
import zlib
from collections.abc import Awaitable, Iterator
from dataclasses import dataclass
from typing import Any, ClassVar

import httpx
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, ToolMessage
from langchain_openai import ChatOpenAI
from langsmith.run_helpers import tracing_context

from deerflow.models import chatgpt_subscription_login, subscriptions
from deerflow.models.patched_grok import REASONING_ITEMS_KEY, PatchedChatGrok
from deerflow.models.subscription_providers import USER_AGENT, ChatGPTSubscriptionChatModel, GrokSubscriptionChatModel

EFFORT_MODELS = ("grok-4.7", "grok-4.3")
EFFORTS = ("none", "low", "medium", "high", "xhigh")
# An endpoint that takes this too ignores the field, so its other answers mean nothing.
MADE_UP_EFFORT = "deerflow-check"
EFFORT_MAX_TOKENS = 16
REASONING_MODEL = "grok-4.7"
REASONING_MAX_TOKENS = 256

PLAN = (
    ("chatgpt", 1, "C1, A2: the plan's model list"),
    ("chatgpt", 2, "C1: what colour is this image; the same model without the image, only if it is refused"),
    ("grok", 1, "C2: the CLI proxy's model list"),
    ("grok", 2, "C2: what colour is this image; the same model without the image, only if it is refused"),
    ("grok", 3, "B3: one tool call; its follow-up with reasoning_content sent back; the follow-up without it, only if it is refused"),
    ("kimi", 1, "C2: the plan's model list"),
    ("xai", 3, "C2: api.x.ai's two model lists; the first again with the Grok grant, only if XAI_API_KEY is refused"),
    ("xai", len(EFFORT_MODELS) * (len(EFFORTS) + 2), f"F2: {' and '.join(EFFORT_MODELS)}, each without an effort, with a made-up one and with {', '.join(EFFORTS)}"),
    ("xai", 3, f"B4: one tool call from {REASONING_MODEL} on the Responses API; its follow-up with the encrypted reasoning sent back; then with a damaged copy, or without it if it is refused"),
)
MAX_REQUESTS = sum(count for _, count, _ in PLAN)

# Not red: a model that cannot see the image and guesses says red or blue first.
COLOUR = "green"
_COLOUR_RGB = bytes((0, 170, 0))
_TOOL = {"type": "function", "function": {"name": "lookup", "description": "Look up the value.", "parameters": {"type": "object", "properties": {}}}}
_ONE_WORD = "Reply with the one word OK."

_VISION_NAME = re.compile(r"image|vision|visual|modal", re.IGNORECASE)
_SEES = re.compile(r"true$|list-with-image$|(list|str)-naming-")  # the states of _image_state that say yes
_WINDOW_NAME = re.compile(r"window|context|max_?input|input_?token", re.IGNORECASE)


# ---------------------------------------------------------------- what may be printed

_SAFE_WORD = re.compile(r"[A-Za-z_][A-Za-z0-9_.:/\[\]-]{0,63}")
# A long run of letters mixed with digits, a UUID, or a number as long as an account's.
# A date in a model id (20261214) stays readable.
_OPAQUE = re.compile(r"(?=[A-Za-z]*[0-9])[A-Za-z0-9]{20,}|[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-|(?<![0-9])(?!20[0-9]{6}(?![0-9]))[0-9]{5,}")


def _safe(value: object) -> str:
    """The value if it is a short identifier, else ``?``. An address, a sentence or a credential never is."""
    if isinstance(value, str) and _SAFE_WORD.fullmatch(value) and not _OPAQUE.search(value):
        return value
    return "?"


def _secrets_in(value: object) -> set[str]:
    """Every string a stored connection holds, apart from its model list, which is what gets printed."""
    if isinstance(value, dict):
        return {found for key, item in value.items() if key not in {"models", "api_probe", "provider"} for found in _secrets_in(item)}
    if isinstance(value, list):
        return {found for item in value for found in _secrets_in(item)}
    return {value} if isinstance(value, str) and len(value) >= 5 else set()


class Report:
    """The lines to paste back. ``_safe`` decides what goes in; known credentials are cut out again here."""

    def __init__(self) -> None:
        self.lines: list[str] = []
        self.secrets: set[str] = set()

    def add(self, *words: object) -> None:
        self.lines.append(" ".join(str(word) for word in words if word != ""))

    def text(self) -> str:
        text = "\n".join(self.lines)
        for secret in sorted(self.secrets, key=len, reverse=True):
            text = text.replace(secret, "?")
        return text


# ---------------------------------------------------------------- sending

# A provider can also report a used-up quota or an outage inside a stream it had accepted.
_ACCOUNT_OR_OUTAGE = re.compile(r"limit|quota|usage|billing|credit|payment|auth|token|permission|account|overload|capacity|busy|unavailable|timeout|server|internal", re.IGNORECASE)


@dataclass(frozen=True)
class Answer:
    value: Any = None
    status: int | None = None
    code: str = ""
    in_stream: bool = False  # the provider accepted the connection, then named the failure in its stream

    @property
    def ok(self) -> bool:
        return self.value is not None

    @property
    def refused(self) -> bool:
        """The provider turned down what was asked; an account, quota or network failure says nothing about it."""
        if self.in_stream:
            return not _ACCOUNT_OR_OUTAGE.search(self.code)
        return self.status in {400, 404, 413, 415, 422}

    @property
    def short(self) -> str:
        return "ok" if self.ok else " ".join(part for part in (f"http={self.status}" if self.status else "", self.code) if part)


def _failure(exc: Exception) -> Answer:
    """Status and short code of a failed request. The text can quote the request or the account, so it is dropped."""
    if isinstance(exc, (TimeoutError, httpx.TimeoutException)) or type(exc).__name__ == "APITimeoutError":
        return Answer(code="timeout")
    if isinstance(exc, subscriptions.SubscriptionError):
        # Its own `status_code` is what the Gateway tells the browser.
        return Answer(status=exc.http_status, code=_safe(exc.code))
    code = getattr(exc, "code", None)
    status = getattr(exc, "status_code", None) or getattr(getattr(exc, "response", None), "status_code", None) or (code if type(code) is int else None)
    # The ChatGPT transport reports a failure inside the stream as text: "Codex API <event> (<code>): <message>".
    streamed = re.match(r"Codex API [a-z.]+ \(([^()\s]+)\):", str(exc)) if isinstance(exc, RuntimeError) else None
    named = _safe(streamed.group(1) if streamed else code)
    names = [name for name in (named, _safe(getattr(exc, "param", None))) if name != "?"]
    # The OpenAI SDK raises its bare APIError for an error event inside a stream. Without a
    # code, nothing says whether it was about the question.
    in_stream = named != "?" and (streamed is not None or type(exc).__name__ == "APIError")
    return Answer(status=status if isinstance(status, int) else None, code=" ".join(names) or type(exc).__name__, in_stream=in_stream)


class Probe:
    """Sends one request at a time, each with its own deadline, and never more than the stated number."""

    def __init__(self, timeout: float) -> None:
        self.timeout = timeout
        self.sent = 0

    async def send(self, request: Awaitable[Any]) -> Answer:
        if self.sent >= MAX_REQUESTS:
            if asyncio.iscoroutine(request):
                request.close()
            raise RuntimeError("The stated number of requests is used up")
        self.sent += 1
        try:
            return Answer(value=await asyncio.wait_for(request, self.timeout))
        except Exception as exc:
            return _failure(exc)

    async def catalog(self, url: str, token: str, **headers: str) -> Answer:
        """A provider's model list, asked for with the same headers as for Settings → Models."""
        answer = await self.send(asyncio.to_thread(subscriptions._request_json, "GET", url, headers={"Authorization": f"Bearer {token}", **headers}))
        if not answer.ok:
            return answer
        items = next((answer.value[key] for key in ("models", "data") if isinstance(answer.value.get(key), list)), None)
        return Answer(code="no-model-list") if items is None else Answer(value=[item for item in items if isinstance(item, dict)])


# ---------------------------------------------------------------- reading a catalog


def _fields(item: dict, prefix: str = "", depth: int = 0) -> Iterator[tuple[str, object]]:
    for key, value in item.items():
        name = prefix + _safe(key)
        yield name, value
        if isinstance(value, dict) and depth < 2:
            yield from _fields(value, name + ".", depth + 1)


def _model_id(item: dict) -> str:
    return next((name for name in (_safe(item.get(key)) for key in ("slug", "id", "model", "modelId")) if name != "?"), "?")


def _image_state(value: object) -> str:
    """What a vision key says, showing of its value only the one word that speaks of images.

    ``subscriptions.catalog_reads_images`` reads ``true`` and ``list-with-image`` as they
    are. ``list-naming-WORD`` and ``str-naming-WORD`` need a rule there first.
    """
    if isinstance(value, bool):
        return str(value).lower()
    if not isinstance(value, (list, str)):
        return type(value).__name__
    if isinstance(value, list) and "image" in value:
        return "list-with-image"
    kind, entries = type(value).__name__, value if isinstance(value, list) else [value]
    objects = [entry for entry in entries if isinstance(entry, dict)]
    for word in (*entries, *(part for entry in objects for part in entry.values())):
        if isinstance(word, str) and (named := _VISION_NAME.search(word)):
            return f"{kind}-naming-{_safe(word) if _safe(word) != '?' else named.group().lower()}"
    if isinstance(value, str) and value.lower() in {"true", "false"}:
        return f"str-{value.lower()}"
    return "list-of-objects" if objects else f"{kind}-without-image"


def _is_image_key(name: str, value: object) -> bool:
    """A key about image input: by its own name, or by a word in its list. What a model puts out is another question."""
    return "output" not in name.lower() and bool(_VISION_NAME.search(name) or (isinstance(value, list) and _SEES.match(_image_state(value))))


def _says_image(item: dict) -> bool:
    return any(_is_image_key(name, value) and _SEES.match(_image_state(value)) for name, value in _fields(item))


def _names(ids: list[str]) -> str:
    return ",".join(ids[:12]) + (f",+{len(ids) - 12}" if len(ids) > 12 else "")


def _describe(report: Report, label: str, items: list[dict], *, windows: bool = False) -> None:
    """Every key name the catalog uses, which of them speak of images, and what each says for which model."""
    report.add(label, f"items={len(items)}", "keys=" + ",".join(sorted({name for item in items for name, _ in _fields(item)})))
    vision: dict[str, dict[str, list[str]]] = {}
    sizes: dict[str, list[str]] = {}
    for item in items:
        for name, value in _fields(item):
            if _is_image_key(name, value):
                vision.setdefault(name, {}).setdefault(_image_state(value), []).append(_model_id(item))
            elif windows and _WINDOW_NAME.search(name) and type(value) is int:
                sizes.setdefault(name, []).append(f"{_model_id(item)}={value}")
    for name, states in sorted(vision.items()):
        report.add(label, "image-key", name, *(f"{state}:{_names(ids)}" for state, ids in sorted(states.items())))
    if not vision:
        report.add(label, "image-key none")
    if windows:
        for name, values in sorted(sizes.items()):
            report.add(label, "window-key", name, _names(values))
        if not sizes:
            report.add(label, "window-key none")


# ---------------------------------------------------------------- the questions


def _png(side: int = 64) -> str:
    """A square of ``COLOUR`` as a data URL. Large enough that no provider turns it down for its size."""

    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    rows = (b"\x00" + _COLOUR_RGB * side) * side
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", side, side, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")
    return "data:image/png;base64," + base64.b64encode(png).decode("ascii")


async def _takes_image(probe: Probe, model: Any) -> str:
    """yes: it named the colour. no: it takes the same request only without the image. Anything else is unclear."""
    question = HumanMessage(content=[{"type": "text", "text": "What colour is this image? Answer with one word."}, {"type": "image_url", "image_url": {"url": _png()}}])
    answer = await probe.send(model.ainvoke([question]))
    if answer.ok:
        named = COLOUR in str(answer.value.content).lower()
        return "yes" if named else "unclear accepted, but the colour was not named"
    if not answer.refused:
        return f"unclear {answer.short}"
    twin = await probe.send(model.ainvoke([HumanMessage(content=_ONE_WORD)]))
    return f"{'no' if twin.ok else 'unclear'} {answer.short}; without the image: {twin.short}"


class _GrokWithReplay(GrokSubscriptionChatModel):
    """B3's switch turned on for this process's question only."""

    replay_reasoning_content: ClassVar[bool] = True


class _GrokWithoutReplay(GrokSubscriptionChatModel):
    """The control for B3, whatever the shipped switch says by then."""

    replay_reasoning_content: ClassVar[bool] = False


async def _takes_reasoning_back(probe: Probe, model_id: str) -> str:
    history: list[BaseMessage] = [HumanMessage(content="Call the lookup tool once, then reply with the value it returned.")]
    plain = _GrokWithoutReplay(model=model_id).bind_tools([_TOOL])
    first = await probe.send(plain.ainvoke(history))
    if not first.ok:
        return f"unclear first step: {first.short}"
    message: AIMessage = first.value
    if not message.additional_kwargs.get("reasoning_content"):
        return "nothing-to-send the proxy streamed no reasoning_content"
    history.append(message)
    history.extend(ToolMessage(content="42", tool_call_id=call["id"]) for call in message.tool_calls)
    if not message.tool_calls:
        history.append(HumanMessage(content=_ONE_WORD))
    second = await probe.send(_GrokWithReplay(model=model_id).bind_tools([_TOOL]).ainvoke(history))
    if second.ok:
        return f"yes tool_call={str(bool(message.tool_calls)).lower()}"
    if not second.refused:
        return f"unclear {second.short}"
    twin = await probe.send(plain.ainvoke(history))
    return f"{'no' if twin.ok else 'unclear'} {second.short}; without it: {twin.short}"


class _GrokOnce(PatchedChatGrok):
    """The shipped entry's client without its second attempt, which would hide the refusal this looks for."""

    retry_without_refused_reasoning: ClassVar[bool] = False


async def _takes_encrypted_reasoning_back(probe: Probe, token: str) -> str:
    """yes: the endpoint takes the items back and refuses a damaged copy, so it reads them."""

    def ask(history: list[BaseMessage]) -> Awaitable[Any]:
        # Streamed, as a run is: a streamed item is where the encrypted part can get lost.
        model = _GrokOnce(model=REASONING_MODEL, api_key=token, base_url=subscriptions.XAI_API, streaming=True, max_tokens=REASONING_MAX_TOKENS, max_retries=0, timeout=probe.timeout)
        return model.bind_tools([_TOOL]).ainvoke(history)

    question = HumanMessage(content="Call the lookup tool once, then reply with the value it returned.")
    first = await probe.send(ask([question]))
    if not first.ok:
        return f"unclear first step: {first.short}"
    message: AIMessage = first.value
    items = [item for item in message.additional_kwargs.get(REASONING_ITEMS_KEY, []) if item.get("encrypted_content")]
    called = f"tool_call={str(bool(message.tool_calls)).lower()}"
    if not items:
        return f"nothing-to-send the stream held no encrypted_content {called}"
    results: list[BaseMessage] = [ToolMessage(content="42", tool_call_id=call["id"]) for call in message.tool_calls] or [HumanMessage(content=_ONE_WORD)]

    def followup(reasoning: list[dict]) -> Awaitable[Any]:
        return ask([question, message.model_copy(update={"additional_kwargs": {REASONING_ITEMS_KEY: reasoning}}), *results])

    second = await probe.send(followup(items))
    if second.ok:
        # xAI documents a 400 for this. An endpoint that takes it too has not read the items.
        damaged = await probe.send(followup([{**item, "encrypted_content": item["encrypted_content"][: len(item["encrypted_content"]) // 2]} for item in items]))
        if damaged.refused:
            return f"yes {called} damaged-copy=refused"
        return f"unclear accepted {called}, but a damaged copy: {damaged.short}"
    if not second.refused:
        return f"unclear {second.short}"
    twin = await probe.send(followup([]))
    return f"{'no' if twin.ok else 'unclear'} {second.short} {called}; without it: {twin.short}"


async def _efforts(probe: Probe, model_id: str, token: str) -> str:
    def ask(**effort: str) -> Awaitable[Any]:
        return ChatOpenAI(model=model_id, api_key=token, base_url=subscriptions.XAI_API, max_tokens=EFFORT_MAX_TOKENS, max_retries=0, timeout=probe.timeout, **effort).ainvoke([HumanMessage(content=_ONE_WORD)])

    plain = await probe.send(ask())
    if not plain.ok:
        return f"unclear without an effort: {plain.short}"
    results: dict[str, list[str]] = {"accepts": [], "refuses": [], "unclear": []}
    for value in (MADE_UP_EFFORT, *EFFORTS):
        answer = await probe.send(ask(reasoning_effort=value))
        group = "accepts" if answer.ok else "refuses" if answer.refused else "unclear"
        results[group].append(value if answer.ok or answer.refused else f"{value}({answer.short})")
    summary = " ".join(f"{group}={','.join(value for value in values if value != MADE_UP_EFFORT) or 'none-of-them'}" for group, values in results.items() if values or group != "unclear")
    return f"{summary} made-up-value={'accepted, so the field is ignored' if MADE_UP_EFFORT in results['accepts'] else 'refused' if MADE_UP_EFFORT in results['refuses'] else 'unclear'}"


async def _chatgpt(probe: Probe, report: Report, token: str, record: dict) -> None:
    catalog = await probe.catalog(f"{chatgpt_subscription_login.RESOURCE}/models", token, **{"User-Agent": USER_AGENT})
    if not catalog.ok:
        report.add("C1 chatgpt catalog unclear", catalog.short)
        return
    listed = [item for item in catalog.value if item.get("visibility") == "list" and _safe(item.get("slug")) != "?"]
    _describe(report, "C1 chatgpt catalog", listed, windows=True)
    if not listed:
        return
    item = next((item for item in listed if _says_image(item)), listed[0])
    levels = item.get("supported_reasoning_levels")
    offered = {level.get("effort") for level in levels if isinstance(level, dict)} if isinstance(levels, list) else set()
    effort = next((value for value in ("low", "medium", "high") if value in offered), "medium")
    report.add("C1 chatgpt image", _model_id(item), await _takes_image(probe, ChatGPTSubscriptionChatModel(model=item["slug"], reasoning_effort=effort)))


async def _grok(probe: Probe, report: Report, token: str, record: dict) -> None:
    catalog = await probe.catalog(f"{subscriptions.GROK_BASE}/models", token, **{"X-XAI-Token-Auth": "xai-grok-cli"})
    if catalog.ok:
        _describe(report, "C2 grok-proxy catalog", catalog.value)
    else:
        report.add("C2 grok-proxy catalog unclear", catalog.short)
    # The saved catalog already says which models go through the proxy and which through api.x.ai.
    proxied = [model for model in record.get("models", []) if isinstance(model, dict) and str(model.get("use", "")).endswith(":GrokSubscriptionChatModel") and isinstance(model.get("model"), str)]
    if not proxied:
        report.add("C2 grok-proxy image not-applicable no saved model uses the CLI proxy")
        report.add("B3 grok-proxy reasoning not-applicable no saved model uses the CLI proxy")
        return
    seeing = {value for item in catalog.value or [] if _says_image(item) for value in (item.get("model"), item.get("modelId"), item.get("id")) if isinstance(value, str)}
    model_id = next((model["model"] for model in proxied if model["model"] in seeing), proxied[0]["model"])
    report.add("C2 grok-proxy image", _safe(model_id), await _takes_image(probe, GrokSubscriptionChatModel(model=model_id)))
    model_id = next((model["model"] for model in proxied if model.get("reasoning")), proxied[0]["model"])
    report.add("B3 grok-proxy reasoning", _safe(model_id), await _takes_reasoning_back(probe, model_id))


async def _kimi(probe: Probe, report: Report, token: str, record: dict) -> None:
    catalog = await probe.catalog(f"{subscriptions.KIMI_BASE}/models", token)
    if catalog.ok:
        _describe(report, "C2 kimi catalog", catalog.value)
    else:
        report.add("C2 kimi catalog unclear", catalog.short)


async def _xai(probe: Probe, report: Report, access: list[tuple[str, str]]) -> None:
    catalog = Answer()
    for via, token in access:
        catalog = await probe.catalog(f"{subscriptions.XAI_API}/models", token)
        if catalog.ok or catalog.status not in {400, 401, 403}:
            break
    if catalog.ok:
        _describe(report, f"C2 xai models via={via}", catalog.value)
        # The plain list may hold ids only; this one is documented to describe what each model reads.
        details = await probe.catalog(f"{subscriptions.XAI_API}/language-models", token)
        if details.ok:
            _describe(report, "C2 xai language-models", details.value)
        else:
            report.add("C2 xai language-models unclear", details.short)
    else:
        report.add("C2 xai models unclear", f"via={via}", catalog.short)
        # An xAI key can be limited to some endpoints, so one that may not list models can still answer F2 and B4.
        via, token = access[0]
    for model_id in EFFORT_MODELS:
        report.add("F2", model_id, f"via={via}", await _efforts(probe, model_id, token))
    report.add("B4", REASONING_MODEL, f"via={via}", await _takes_encrypted_reasoning_back(probe, token))


# ---------------------------------------------------------------- the run


def _connections() -> dict[str, dict]:
    """The stored connections that are switched on, read without the network and without creating a file."""
    records = subscriptions.SubscriptionStore()._read()
    return {provider: records[provider] for provider in subscriptions.PROVIDERS if subscriptions._usable(records.get(provider, {}))}


async def run(report: Report, timeout: float) -> int:
    """Ask every question whose provider is connected. One provider's trouble never costs another its answer."""
    probe = Probe(timeout)
    key = os.getenv("XAI_API_KEY", "").strip()
    report.secrets |= {key} - {""}
    try:
        connected = _connections()
    except Exception as exc:
        report.add("subscriptions unclear", type(exc).__name__)
        connected = {}
    tokens: dict[str, str] = {}
    for provider, ask in (("chatgpt", _chatgpt), ("grok", _grok), ("kimi", _kimi)):
        if provider not in connected:
            report.add(provider, "skipped: not connected")
            continue
        report.secrets |= _secrets_in(connected[provider])
        try:
            tokens[provider] = await asyncio.to_thread(subscriptions.get_access_token, provider)
            # A refresh has just replaced what the record above held.
            report.secrets |= {tokens[provider]} | _secrets_in(_connections().get(provider, {}))
            await ask(probe, report, tokens[provider], connected[provider])
        except Exception as exc:
            report.add(provider, "stopped:", _failure(exc).short)
    access = [(via, token) for via, token in (("key", key), ("grant", tokens.get("grok", ""))) if token]
    if access:
        try:
            await _xai(probe, report, access)
        except Exception as exc:
            report.add("xai stopped:", _failure(exc).short)
    else:
        report.add("xai skipped: not connected (no XAI_API_KEY and no Grok grant)")
    return probe.sent


def _dry_run() -> str:
    try:
        connected = set(_connections())
    except Exception:
        connected = set()
    if "grok" in connected or os.getenv("XAI_API_KEY", "").strip():
        connected.add("xai")
    lines = [f"At most {MAX_REQUESTS} requests, none sent now:"]
    lines += [f"  {provider:<8} {count:>2}  {question}{'' if provider in connected else '  [skipped: not connected]'}" for provider, count, question in PLAN]
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.partition("\n")[0])
    parser.add_argument("--dry-run", action="store_true", help="list the requests and send none")
    parser.add_argument("--timeout", type=float, default=90.0, help="seconds one request may take (default 90)")
    args = parser.parse_args(argv)
    if args.dry_run:
        print(_dry_run())
        return 0
    # A client's own log line can name the account or quote a body.
    previous = logging.root.manager.disable
    logging.disable(logging.CRITICAL)
    report = Report()
    try:
        print(f"Asking at most {MAX_REQUESTS} short questions; this can take a few minutes.", file=sys.stderr)
        # With LANGSMITH_TRACING on, every question would also be sent there.
        with tracing_context(enabled=False):
            sent = asyncio.run(run(report, args.timeout))
    finally:
        logging.disable(previous)
    print(f"--- cad endpoint checks {time.strftime('%Y-%m-%d', time.gmtime())}: paste from here ---")
    print(report.text())
    print(f"--- to here ({sent} of at most {MAX_REQUESTS} requests) ---")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
