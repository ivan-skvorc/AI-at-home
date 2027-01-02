"""Primary = the whole agent loop, driven through the running Gateway.

The pipeline runner grades the document path. This one grades what the user
actually experiences: upload a large PDF to a chat, give the agent one specific
task, and read back what it did. That is the only place the real drift
mechanism can appear, because only here does the document compete with the
instruction for the same context window, and only here can compaction drop the
instruction entirely. It is also the only place where the deviation monitor
can watch.

It needs the stack up (``make dev`` or ``make up``). Everything it does goes
through public HTTP endpoints, with the agent bench's client, so a pass here is a
statement about the deployed system.
"""

from __future__ import annotations

import sys
import uuid
from collections.abc import Mapping, Sequence
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

from deerflow.config.deviation_monitor_config import DEVIATION_MONITOR_CONTEXT_KEY

from ..agent_bench.gateway import ChatGateway, chat_context, check_monitor, find_model, monitor_context
from ..agent_bench.runner import MONITOR_ENDED, another_model, how_it_ended, read_evidence
from ..cad_bench.runner import Clock, patiently, wait_for_run, with_totals
from ..cad_bench.tasks import BenchError

# A large document against a small local model is genuinely slow: 150 map calls
# at a few seconds each. A timeout shorter than the work turns every real run
# into a false failure.
DEFAULT_TIMEOUT_SECONDS = 3_600


@dataclass
class AgentRun:
    """The agent's final answer plus the trace needed to explain it."""

    answer: str
    coverage: str = ""
    thread_id: str = ""
    tool_calls: list[str] = field(default_factory=list)
    used_analyze_document: bool = False
    message_count: int = 0
    error: str | None = None
    #: The config name of the model the run was built for.
    model: str | None = None
    seconds: float = 0.0
    total_tokens: int = 0
    #: What was spent beside the agent: the monitor's checks, but also summaries.
    middleware_tokens: int = 0
    #: The chat's tokens by model. A document can be read by another model than the agent's.
    by_model: dict[str, int] = field(default_factory=dict)
    stop_reason: str | None = None
    #: The deviation monitor's last report; empty when it did not watch.
    monitor: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class AgentSetup:
    """What the run is asked for, checked against the install that will do it."""

    gateway: ChatGateway
    models: Sequence[Mapping[str, Any]]
    #: The model that was named; None leaves the choice to the install.
    model: Mapping[str, Any] | None
    context: Mapping[str, Any]


def prepare(gateway: ChatGateway, *, model: str | None = None, monitor: str | None = None, cadence: str | None = None) -> AgentSetup:
    """Raises when the run could not be the one that was asked for. It only reads."""
    wanted = monitor_context(monitor, cadence)
    models, features = gateway.models(), gateway.features()
    check_monitor(wanted, features, models)
    entry = find_model(models, model) if model else None
    return AgentSetup(gateway, models, entry, chat_context(entry, "pro", features=features, monitor=wanted))


def run_agent_primary(setup: AgentSetup, pdf_path: Path, task: str, *, timeout: float = DEFAULT_TIMEOUT_SECONDS, clock: Clock | None = None) -> AgentRun:
    """Upload *pdf_path* to a new chat and give the agent *task* over it. The chat stays, so that it can be read."""
    gateway, clock = setup.gateway, clock or Clock()
    thread_id, step = str(uuid.uuid4()), "upload"
    try:
        gateway.create_thread(thread_id, {"drift_eval": True})
        files = gateway.upload(thread_id, {pdf_path.name: pdf_path.read_bytes()})
        step, began = "run", clock.monotonic()
        run_id = gateway.start(thread_id, task, setup.context, files=files)
        _, timed_out = wait_for_run(lambda: gateway.run(thread_id, run_id), lambda: gateway.cancel(thread_id, run_id), began + timeout, clock)
        seconds = round(clock.monotonic() - began, 1)
        run = patiently(lambda: _measure(setup, thread_id, run_id, timed_out, clock), clock)
        run.seconds = seconds
        return run
    except BaseException as exc:
        # Ctrl-C and every error: nothing may keep running on the owner's machine unwatched.
        try:
            gateway.stop(thread_id)
        except BenchError as also:
            print(f"The run in chat {thread_id} could not be cancelled and may still be going: {also}", file=sys.stderr)
        if not isinstance(exc, BenchError):
            raise
        return AgentRun(answer="", thread_id=thread_id, error=f"{step} failed: {exc}")


def _measure(setup: AgentSetup, thread_id: str, run_id: str, timed_out: bool, clock: Clock) -> AgentRun:
    gateway = setup.gateway
    record = with_totals(gateway, thread_id, run_id, clock)
    rows = gateway.run_messages(run_id)
    evidence, names, _ = read_evidence(rows)
    ended, finished = how_it_ended(record, timed_out, evidence.calls)
    error = None if finished or ended == MONITOR_ENDED else ": ".join(filter(None, (ended, record.get("error"))))
    model = setup.model or next((entry for entry in setup.models if entry.get("name") == record.get("model_name")), None)
    if model is not None and (other := another_model(record, names, model, setup.models)):
        error = error or f"answered by {other}, so this says nothing about {model['name']}"
    tools = [call.name for call in evidence.calls]
    return AgentRun(
        answer=evidence.answer,
        coverage="\n".join(_coverage_lines([call.result for call in evidence.calls])),
        thread_id=thread_id,
        tool_calls=tools,
        used_analyze_document="analyze_document" in tools,
        message_count=len(rows),
        error=error,
        model=record.get("model_name"),
        total_tokens=record.get("total_tokens") or 0,
        middleware_tokens=record.get("middleware_tokens") or 0,
        by_model={name: entry.get("tokens") or 0 for name, entry in (gateway.usage(thread_id).get("by_model") or {}).items()},
        stop_reason=record.get("stop_reason"),
        monitor=gateway.monitor_state(thread_id) if DEVIATION_MONITOR_CONTEXT_KEY in setup.context else {},
    )


def _coverage_lines(results: Sequence[str]) -> list[str]:
    """What the document tool said it read, in its own words: the line the judge holds the answer's confidence against."""
    return [line.strip() for text in results for line in text.splitlines() if "— source:" in line or ("read " in line and " of " in line and " parts" in line)]
