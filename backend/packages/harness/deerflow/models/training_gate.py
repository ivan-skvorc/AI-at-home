"""Fork feature. Calls to local models wait while FrontalRobotomy trains on the same graphics card.

FrontalRobotomy holds a file lock on ``gpu.lock`` in its home for a whole
training and writes who holds it into the file (its ``gpu.py``). With
``ollama.training_signal`` set, every call to a local model looks there first. A
training that loses its memory to a chat fails hours in, so the chat waits and
says so. Nothing here stops a training, unloads a model or writes to the lock.

The gate sits below ``_generate``, ``_agenerate``, ``_stream`` and ``_astream``
and not in LangChain's ``rate_limiter``: the fork's ``fallback:`` chain calls a
member's ``_generate`` itself, past any limiter (``fallback.py``), and the slot
of the limiter belongs to ``request_admission``.

A signal that cannot be read counts as "no training": a broken path must not
stop the chats. The exception is one that named a training moments ago: a
machine that trains can be too busy to answer in time.
"""

from __future__ import annotations

import asyncio
import logging
import os
import re
import threading
import time
from collections.abc import AsyncIterator, Iterator, Sequence
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass, replace
from functools import cache
from typing import Any

import httpx
from langchain_core.callbacks import AsyncCallbackManagerForLLMRun, CallbackManagerForLLMRun
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import BaseMessage
from langchain_core.outputs import ChatGenerationChunk, ChatResult
from langchain_core.runnables import RunnableBinding
from pydantic import PrivateAttr

from deerflow.utils.custom_events import StreamWriter, aemit_custom_event, emit_custom_event
from deerflow.utils.http_policy import control_plane_trust_env

logger = logging.getLogger(__name__)

POLL_SECONDS = 15.0
# The chat keeps the last message, and a page that joins the run later gets the
# buffered ones. Repeated only now and then: each one takes a place in that buffer.
REPEAT_SECONDS = 300.0
# Longer than a night. Past this the lock is more likely forgotten than in use.
MAX_WAIT_SECONDS = 12 * 3600.0
# An answer is shared by all calls for a moment, and a signal that cannot be read is left alone for a while.
_ANSWER_SECONDS = 5.0
_FAILURE_SECONDS = 60.0
# How long a training still counts after the last answer that named it.
_TRUST_SECONDS = 300.0
_HTTP_TIMEOUT_SECONDS = 2.0
_MAX_HOLDER_CHARS = 200

EVENT_TYPE = "local_model_wait"


class LocalCardTrainingError(RuntimeError):
    """A training holds the card and ``while_training: fallback`` is set, so the next model of the chain takes the call.

    The only error here that moves a call to another model: that one can cost
    money and sends the chat somewhere else, which the operator has to ask for.
    """


class TrainingWaitError(RuntimeError):
    """The call ends without an answer: it must not wait, waited too long, or the server stops."""


# ── Who trains ───────────────────────────────────────────────────────────────


@dataclass(frozen=True)
class _Answer:
    holder: str | None
    ask_again_at: float
    read_at: float | None  # None when it could not be read


_answers: dict[str, _Answer] = {}
_answers_lock = threading.Lock()


def read_training_holder(signal: str) -> str | None:
    """What trains on the card now, in FrontalRobotomy's words, or None.

    Reads a file or an address, so call it off the event loop.
    """
    with _answers_lock:
        last = _answers.get(signal)
        if last is not None and time.monotonic() < last.ask_again_at:
            return last.holder
        try:
            holder = ask_training_signal(signal)
        except Exception as exc:  # noqa: BLE001 - a signal nobody can read must not stop the chats
            now = time.monotonic()
            if last is not None and last.holder is not None and last.read_at is not None and now - last.read_at < _TRUST_SECONDS:
                _answers[signal] = replace(last, ask_again_at=now + _ANSWER_SECONDS)
                return last.holder
            if last is None or last.read_at is not None:
                # Without the value: an address can hold a password.
                logger.warning("The training signal (ollama.training_signal) cannot be read (%s); local models answer as if nothing trains", type(exc).__name__)
            _answers[signal] = _Answer(None, now + _FAILURE_SECONDS, None)
            return None
        now = time.monotonic()
        _answers[signal] = _Answer(holder, now + _ANSWER_SECONDS, now)
        return holder


def ask_training_signal(signal: str) -> str | None:
    """Ask once and raise when that fails: what ``make doctor`` shows. Everything else uses read_training_holder."""
    return _ask_address(signal) if signal.startswith(("http://", "https://")) else _ask_lock(signal)


def _training(text: str) -> str | None:
    """*text* when it names a training. The same lock is held for scoring, which is short and uses the local models itself."""
    line = "".join(char for char in text.partition("\n")[0] if char.isprintable()).strip()
    return line[:_MAX_HOLDER_CHARS] if line.startswith("training ") else None


def _ask_lock(path: str) -> str | None:
    import fcntl  # not on Windows, where FrontalRobotomy does not run either

    fd = os.open(path, os.O_RDONLY)
    try:
        # The text first. A holder that ends empties the file, so the lock is only
        # tried when there is something in it: while it is tried, a training that
        # starts in that moment would be refused.
        holder = _training(os.pread(fd, 500, 0).decode("utf-8", errors="replace"))
        if holder is None:
            return None
        try:
            fcntl.flock(fd, fcntl.LOCK_SH | fcntl.LOCK_NB)
        except BlockingIOError:
            return holder
        fcntl.flock(fd, fcntl.LOCK_UN)  # left over from a training that crashed
        return None
    finally:
        os.close(fd)


def _ask_address(url: str) -> str | None:
    with httpx.Client(timeout=_HTTP_TIMEOUT_SECONDS, trust_env=control_plane_trust_env(url)) as client:
        response = client.get(url)
    response.raise_for_status()
    holder = response.json()["holder"]
    return None if holder is None else _training(holder)


def _described(holder: str) -> tuple[str, str | None]:
    """The training's name and the time it began, out of ``training x (process 7, since 21:14)``."""
    found = re.fullmatch(r"(training .+) \(process \d+, since (\d\d:\d\d)\)", holder)
    return (found[1], found[2]) if found else (holder, None)


def _holds_the_card(holder: str) -> str:
    name, since = _described(holder)
    return f"{name} holds the graphics card" + (f" (since {since})" if since else "")


def names_a_training(error: object) -> bool:
    """Whether a run's stored error is this module's own sentence, which a messaging channel may show word for word."""
    return isinstance(error, str) and re.match(r"The training .+ holds the graphics card", error) is not None


# ── How a call waits ─────────────────────────────────────────────────────────

_can_wait: ContextVar[bool] = ContextVar("deerflow_local_model_can_wait", default=True)
_shown_by: ContextVar[StreamWriter | None] = ContextVar("deerflow_local_model_wait_writer", default=None)
_stopping = threading.Event()


@contextmanager
def without_waiting(*, when: bool = True) -> Iterator[None]:
    """Let local calls in this block fail at once while a training runs, unless *when* is false.

    For calls that somebody waits for without seeing why, and that have a way out
    of their own: a title or a goal check would keep a finished answer "running"
    for hours, a suggestion would hold a web request until the proxy ends it, and
    a messaging channel shows no events.
    """
    token = _can_wait.set(_can_wait.get() and not when)
    try:
        yield
    finally:
        _can_wait.reset(token)


@contextmanager
def wait_shown_by(writer: StreamWriter) -> Iterator[None]:
    """Report the waits of work that starts in this block to *writer*.

    For a subagent: the events of its own graph go nowhere, because the chat does
    not stream subgraphs.
    """
    token = _shown_by.set(writer)
    try:
        yield
    finally:
        _shown_by.reset(token)


def stop_waiting() -> None:
    """End the waits of worker threads, which would otherwise keep a stopping process alive until the training is done."""
    global _stopping
    _stopping.set()
    _stopping = threading.Event()


class TrainingGate:
    """What one local model does while the card trains."""

    def __init__(self, signal: str, while_training: str = "wait") -> None:
        self.signal = signal
        self.while_training = while_training
        # Whether a model that is not on this card comes after this one: see let_hand_over.
        self.has_successor = False

    def wait(self) -> None:
        """Return once no training holds the card. For worker threads."""
        waiting = _Wait(self)
        stopping = _stopping
        try:
            while (holder := read_training_holder(self.signal)) is not None:
                waiting.go_on(holder)
                if (event := waiting.due_event(holder)) is not None:
                    _report(event)
                if stopping.wait(POLL_SECONDS):
                    raise TrainingWaitError("The server is stopping, so this request no longer waits for the training to end.")
        finally:
            if waiting.reported:
                _report(_done_event())

    async def await_card(self) -> None:
        """Return once no training holds the card. Cancelling the run ends the wait."""
        waiting = _Wait(self)
        try:
            while (holder := await asyncio.to_thread(read_training_holder, self.signal)) is not None:
                waiting.go_on(holder)
                if (event := waiting.due_event(holder)) is not None:
                    await _areport(event)
                await asyncio.sleep(POLL_SECONDS)
        finally:
            if waiting.reported:
                await _areport(_done_event())


class _Wait:
    """One call's wait: how long it has lasted, and when it was last reported."""

    def __init__(self, gate: TrainingGate) -> None:
        self._gate = gate
        self._started: float | None = None
        self._last_report: float | None = None

    @property
    def reported(self) -> bool:
        return self._last_report is not None

    def go_on(self, holder: str) -> None:
        """Raise when this call must not wait, or must not wait any longer."""
        now = time.monotonic()
        if self._started is None:
            if self._gate.while_training == "fallback" and self._gate.has_successor:
                raise LocalCardTrainingError(f"The {_holds_the_card(holder)}.")
            if not _can_wait.get():
                raise TrainingWaitError(f"The {_holds_the_card(holder)}, and this request does not wait for it. Try again when the training is done.")
            self._started = now
            logger.info("A call to a local model waits: %s", _holds_the_card(holder))
        elif now - self._started >= MAX_WAIT_SECONDS:
            raise TrainingWaitError(f"A training has held the graphics card for more than {MAX_WAIT_SECONDS / 3600:g} hours, so this request was given up. Send it again when the training is done.")

    def due_event(self, holder: str) -> dict[str, Any] | None:
        now = time.monotonic()
        if self._last_report is not None and now - self._last_report < REPEAT_SECONDS:
            return None
        self._last_report = now
        name, since = _described(holder)
        return {
            "type": EVENT_TYPE,
            "state": "waiting",
            "holder": name,
            "since": since,
            "message": f"Waiting: {_holds_the_card(holder)}. The answer starts when it is done. Stop ends the wait.",
        }


def _done_event() -> dict[str, Any]:
    return {"type": EVENT_TYPE, "state": "done"}


def _writer() -> StreamWriter:
    from langgraph.config import get_stream_writer

    return _shown_by.get() or get_stream_writer()


def _report(event: dict[str, Any]) -> None:
    try:
        emit_custom_event(event, writer=_writer())
    except Exception:  # noqa: BLE001 - outside a run there is nobody to tell
        logger.debug("No stream to report %s to", EVENT_TYPE, exc_info=True)


async def _areport(event: dict[str, Any]) -> None:
    try:
        await aemit_custom_event(event, writer=_writer())
    except Exception:  # noqa: BLE001 - outside a run there is nobody to tell
        logger.debug("No stream to report %s to", EVENT_TYPE, exc_info=True)


# ── The gate on a model ──────────────────────────────────────────────────────


@cache
def with_training_gate(model_class: type[BaseChatModel]) -> type[BaseChatModel]:
    """*model_class* asking its ``_training_gate`` before each request."""

    class GatedModel(model_class):
        __module__ = model_class.__module__

        _training_gate: Any = PrivateAttr(default=None)

        def _generate(self, messages: list[BaseMessage], stop: list[str] | None = None, run_manager: CallbackManagerForLLMRun | None = None, **kwargs: Any) -> ChatResult:
            self._training_gate.wait()
            return super()._generate(messages, stop=stop, run_manager=run_manager, **kwargs)

        async def _agenerate(self, messages: list[BaseMessage], stop: list[str] | None = None, run_manager: AsyncCallbackManagerForLLMRun | None = None, **kwargs: Any) -> ChatResult:
            await self._training_gate.await_card()
            return await super()._agenerate(messages, stop=stop, run_manager=run_manager, **kwargs)

        def _stream(self, messages: list[BaseMessage], stop: list[str] | None = None, run_manager: CallbackManagerForLLMRun | None = None, **kwargs: Any) -> Iterator[ChatGenerationChunk]:
            self._training_gate.wait()
            yield from super()._stream(messages, stop=stop, run_manager=run_manager, **kwargs)

        async def _astream(self, messages: list[BaseMessage], stop: list[str] | None = None, run_manager: AsyncCallbackManagerForLLMRun | None = None, **kwargs: Any) -> AsyncIterator[ChatGenerationChunk]:
            await self._training_gate.await_card()
            async for chunk in super()._astream(messages, stop=stop, run_manager=run_manager, **kwargs):
                yield chunk

    # LangChain uses the class name in cache keys and tracing.
    GatedModel.__name__ = model_class.__name__
    return GatedModel


def gate_of(model: Any) -> TrainingGate | None:
    while isinstance(model, RunnableBinding):
        model = model.bound
    gate = getattr(model, "_training_gate", None)
    return gate if isinstance(gate, TrainingGate) else None


def let_hand_over(models: Sequence[Any]) -> None:
    """Tell the local models of a fallback chain, in its order, whether one after them is not on this card.

    Only then does ``while_training: fallback`` have somewhere to go. Handing over
    to another local model would only move the wait to a model nobody picked.
    """
    for index, model in enumerate(models):
        gate = gate_of(model)
        if gate is not None:
            gate.has_successor = any(gate_of(later) is None for later in models[index + 1 :])
