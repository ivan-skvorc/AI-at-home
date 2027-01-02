"""Run the tasks one chat at a time, grade each run, and remove what the bench created.

The results file is written after every run and lists the chats that are not
deleted yet. There is no resume: a bench is short, and its two setups are only
comparable when each ran in one piece.
"""

from __future__ import annotations

import signal
import threading
import uuid
from collections import defaultdict
from collections.abc import Callable, Iterator, Mapping, Sequence
from contextlib import contextmanager, suppress
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

from deerflow.model_ids import normalize_reported_model_name
from deerflow.utils.llm_text import strip_think_blocks

from ..cad_bench.gateway import Refused, Unreachable
from ..cad_bench.runner import CANCEL_SECONDS, POLL_SECONDS, RESTARTED, UNREACHABLE_SECONDS, Clock, Step, answered_by_another, make_plan, patiently, revision, save, wait_for_run, wait_until_idle, with_totals
from ..cad_bench.tasks import BenchError
from .gateway import MARK, MONITOR_STOPPED, TEMPORARY, ChatGateway, auto_approves, chat_context, check_monitor, find_model, text_of, waiting_for
from .tasks import TASKS, Call, Evidence, Task

FORMAT = 1
NOTES_DIR = Path(__file__).resolve().parent / "notes"
ROOT = Path(__file__).resolve().parents[4]
MAX_NOTE_CHARS = 1_200
AGENT_PREFIX = "agent-bench-"
#: Tells the agent of a bench from one the owner gave such a name.
AGENT_DESCRIPTION = "Temporary agent of make agent-bench. The bench creates and deletes it."
#: A bench whose chats were all silent for this long was cut off. The longest pause of a
#: running one is an upload (ten minutes) to a Gateway that was away (five).
SILENT = timedelta(minutes=30)
#: How long the cleaning up waits for a Gateway that is away. Ctrl-C does nothing meanwhile.
CLEAN_UP_SECONDS = 60
ONLY, WITH_NOTE, WITHOUT_NOTE = "", "with the note", "without the note"
MONITOR_ENDED = "stopped by the monitor"

Results = dict[str, Any]


def load_note(name: str) -> tuple[str, str]:
    """A note's name and its text: one of notes/, or any .md file, a relative path being one from the repository's root."""
    drafts = {path.stem: path for path in sorted(NOTES_DIR.glob("*.md"))}
    path = drafts.get(name) or (ROOT / name)
    if path.suffix != ".md":
        raise BenchError(f"No note named {name!r}. There are {', '.join(drafts)}; anything else must be the path of a .md file.")
    try:
        text = path.read_text(encoding="utf-8").strip()
    except (OSError, ValueError) as exc:
        raise BenchError(f"The note {path} cannot be read ({exc}).") from None
    if not text or len(text) > MAX_NOTE_CHARS:
        raise BenchError(f"The note {name} has {len(text)} characters. A note has 1 to {MAX_NOTE_CHARS}.")
    if "<" in text or "&" in text:
        # The prompt escapes them in an agent's soul, so the model would not read what the note says.
        raise BenchError(f"The note {name} contains < or &, which the prompt would change. Say it in other words.")
    return path.stem, text


# -- other benches ---------------------------------------------------------------------------


def agent_name(bench: str) -> str:
    """The temporary custom agent of one bench: a memory of its own for the recall task, and a note as its soul.

    Each bench has its own, so that two at once cannot delete each other's.
    """
    return AGENT_PREFIX + bench[:8]


@dataclass(frozen=True)
class Others:
    """What other benches have on this install."""

    #: Of benches that were cut off.
    agents: Sequence[str]
    chats: Sequence[str]
    #: Whether another one is running now.
    running: bool


def _in_use(chat: Mapping[str, Any]) -> bool:
    try:
        touched = datetime.fromisoformat(chat["updated_at"])
    except ValueError:
        return True  # nothing is deleted on a guess
    return chat["status"] == "running" or datetime.fromisoformat(Clock.stamp()) - touched.replace(tzinfo=touched.tzinfo or UTC) < SILENT


def other_benches(gateway: ChatGateway, *, agents: bool) -> Others:
    """What benches that were cut off left behind, and whether one is running.

    The agents are asked for first. A bench makes its chat before its agent, so a
    bench that starts in between has its chat in the later answer and keeps its agent.
    """
    names = [agent["name"] for agent in gateway.agents() if agent["name"].startswith(AGENT_PREFIX) and agent.get("description") == AGENT_DESCRIPTION] if agents else []
    benches: dict[str, list[Mapping[str, Any]]] = defaultdict(list)
    for chat in gateway.temporary_chats():
        benches[str(chat["metadata"].get(MARK))].append(chat)
    running = {bench for bench, chats in benches.items() if any(map(_in_use, chats))}
    kept = {agent_name(bench) for bench in running}
    return Others([name for name in names if name not in kept], [chat["thread_id"] for bench, chats in benches.items() if bench not in running for chat in chats], bool(running))


# -- before the first run --------------------------------------------------------------------


@dataclass(frozen=True)
class Install:
    """What the running install says about itself, as far as the bench needs it."""

    model: Mapping[str, Any]
    models: Sequence[Mapping[str, Any]]
    features: Mapping[str, Any]
    others: Others
    #: What the owner should know before the first run.
    remarks: list[str] = field(default_factory=list)


def preflight(gateway: ChatGateway, model_name: str, tasks: Sequence[Task], *, note: bool = False, monitor: Mapping[str, Any] | None = None) -> Install:
    """Raises when a run could not work. It only reads."""
    models = gateway.models()
    model = find_model(models, model_name)
    if model.get("supports_tools") is False:
        raise BenchError(f"{model_name} is configured without tool calls, which four of the five tasks need.")
    features = gateway.features()
    check_monitor(monitor, features, models)
    ids, remarks = {task.id for task in tasks}, []
    agents_on = bool((features.get("agents_api") or {}).get("enabled"))
    if not agents_on and (note or any(task.fact for task in tasks)):
        raise BenchError("The recall task and NOTE need a custom agent, and this install has them switched off. Set `agents_api: enabled: true` in config.yaml, or leave both out (TASKS=research,coding,tool_choice,long_run).")
    others = other_benches(gateway, agents=agents_on)
    if others.running:
        remarks.append("Another agent bench is running here. Both can go on, but each slows the other down, so their minutes say nothing.")
    if others.agents or others.chats:
        remarks.append(f"An earlier bench was cut off and left {len(others.chats)} chat(s) and {len(others.agents)} agent(s). A bench removes them before its first run.")
    if "recall" in ids and not gateway.memory_on():
        remarks.append("Memory is off, so the recall task will score 0.")
    if "coding" in ids and gateway.container_on() is False:
        remarks.append("Chats get no container here, so the coding task has to manage without a shell.")
    if (features.get("tool_approval") or {}).get("enabled"):
        remarks.append("Tool calls can need a yes here. " + ("The runs ask for automatic review." if auto_approves(features) else "A run that waits for one is left out of the score."))
    return Install(model, models, features, others, remarks)


def new_results(install: Install, *, mode: str, tasks: Sequence[str], rounds: int, timeout_minutes: float, setup: str = "", note: tuple[str, str] | None = None, monitor: Mapping[str, Any] | None = None) -> Results:
    return {
        "format": FORMAT,
        "bench": uuid.uuid4().hex,
        "started_at": Clock.stamp(),
        "finished_at": None,
        "settings": {
            "model": install.model["name"],
            "mode": mode,
            "setup": setup,
            "tasks": list(tasks),
            "rounds": rounds,
            "timeout_minutes": timeout_minutes,
            "note": {"name": note[0], "text": note[1]} if note else None,
            "monitor": dict(monitor) if monitor else None,
        },
        "model": {"id": install.model.get("model")},
        "context": chat_context(install.model, mode, features=install.features, monitor=monitor),
        "revision": revision(),
        # Chats of this bench that still exist.
        "chats": [],
        "runs": [],
    }


def arms(results: Results) -> list[str]:
    return [WITH_NOTE, WITHOUT_NOTE] if results["settings"]["note"] else [ONLY]


def plan(results: Results) -> list[Step]:
    """With a note every task runs twice, A B and then B A, so that a slow hour falls on both."""
    settings = results["settings"]
    return make_plan(settings["tasks"], arms(results), settings["rounds"])


# -- what a run left behind --------------------------------------------------------------------


def read_evidence(rows: Sequence[Mapping[str, Any]]) -> tuple[Evidence, list[str], int]:
    """The answer and the tool calls with their results, the models that answered, and how often one did."""
    messages = [(row["content"], row.get("metadata") or {}) for row in rows if isinstance(row.get("content"), dict)]
    results = {message.get("tool_call_id"): text_of(message.get("content")) for message, _ in messages if message.get("type") == "tool"}
    calls: list[Call] = []
    answer, names, answers = "", [], 0
    for message, metadata in messages:
        if message.get("type") != "ai":
            continue
        answers += 1
        calls += [Call(call.get("name") or "", call.get("args") or {}, results.get(call.get("id"), "")) for call in message.get("tool_calls") or []]
        if str(metadata.get("caller") or "lead_agent").startswith("lead_agent"):
            answer = strip_think_blocks(text_of(message.get("content"))) or answer
            if metadata.get("model"):
                names.append(normalize_reported_model_name(metadata["model"]))
    return Evidence(answer, calls), list(dict.fromkeys(names)), answers


def how_it_ended(record: Mapping[str, Any], timed_out: bool, calls: Sequence[Call]) -> tuple[str, bool]:
    """How the run ended, in a few words, and whether it ended by itself with an answer."""
    status, stop_reason = record["status"], record.get("stop_reason")
    if timed_out:
        return "timed out", False
    if status == "waiting_for_input":
        return waiting_for(record), False
    if stop_reason == MONITOR_STOPPED:
        return MONITOR_ENDED, False
    if stop_reason and stop_reason != RESTARTED:
        return f"capped ({stop_reason})", False
    if status != "success":
        return {"error": "failed", "timeout": "failed", "interrupted": "stopped"}.get(status, status), False
    if calls and calls[-1].name == "ask_clarification":
        return "asked a question", False
    return "finished", True


def another_model(record: Mapping[str, Any], names: Sequence[str], model: Mapping[str, Any], models: Sequence[Mapping[str, Any]]) -> str | None:
    """The other model that answered the run or a part of it, or None."""
    built_for = record.get("model_name")
    return built_for if built_for and built_for != model["name"] else answered_by_another(names, model, models)


# -- the bench ---------------------------------------------------------------------------------


@contextmanager
def stop_signals() -> Iterator[Callable[[], None]]:
    """Let a closed terminal and a ``kill`` end the bench the way Ctrl-C does.

    After the first one, or after a call of the function this yields, further ones
    are ignored: nothing may break off the cleaning up, or the recall run goes on
    and memory learns its made-up fact. A signal the caller ignores already
    (``nohup``) stays ignored.
    """
    numbers = [getattr(signal, name) for name in ("SIGINT", "SIGTERM", "SIGHUP") if hasattr(signal, name)]
    handlers = {number: signal.getsignal(number) for number in numbers} if threading.current_thread() is threading.main_thread() else {}
    handlers = {number: handler for number, handler in handlers.items() if handler not in (signal.SIG_IGN, None)}

    def ignore() -> None:
        for number in handlers:
            signal.signal(number, signal.SIG_IGN)

    def stop(*_: object) -> None:
        ignore()
        raise KeyboardInterrupt

    try:
        for number in handlers:
            signal.signal(number, stop)
        yield ignore
    finally:
        for number, handler in handlers.items():
            signal.signal(number, handler)


class Bench:
    def __init__(self, gateway: ChatGateway, results: Results, path: Path, install: Install, *, keep: bool = False, clock: Clock | None = None, say: Callable[[str], None] = print):
        self.gateway, self.results, self.path, self.install, self.keep, self.say = gateway, results, path, install, keep, say
        self.tasks = {task.id: task for task in TASKS}
        self.clock = clock or Clock()
        self.chat: str | None = None  # of the run in progress
        self.agent, self.agent_exists = agent_name(results["bench"]), False
        self.patience: float = UNREACHABLE_SECONDS

    def save(self) -> None:
        save(self.path, self.results)

    def go(self) -> None:
        """Run the plan. However it ends, the run in progress is cancelled and what the bench created is removed."""
        steps = plan(self.results)
        with stop_signals() as ignore_signals:
            try:
                self.save()
                self._remove_leftovers()
                for number, step in enumerate(steps, 1):
                    self.say(f"[{number}/{len(steps)}] {step.task}, round {step.round}" + (f", {step.arm}" if step.arm else ""))
                    run = self.one(step)
                    self.results["runs"].append(run)
                    self.save()
                    self.say(f"    {describe(run)}")
                    self._put_away(self.tasks[step.task], run["thread_id"])
                self.results["finished_at"] = self.clock.stamp()
                ignore_signals()
            finally:
                ignore_signals()
                self.clean_up()

    def _ask(self, action: Callable[[], Any], *, arrived: int | None = None) -> Any:
        """Ask the Gateway, again while it is away. ``arrived`` is its refusal when an earlier try got there and only the answer was lost."""
        tries = 0

        def once() -> Any:
            nonlocal tries
            tries += 1
            try:
                return action()
            except Refused as exc:
                if tries > 1 and exc.status == arrived:
                    return None
                raise

        try:
            return patiently(once, self.clock, self.patience)
        except Unreachable:
            self.patience = 0  # waited for once; what is left is only tried
            raise

    def _new_chat(self, task: Task) -> tuple[str, list[dict[str, Any]]]:
        """A chat with the task's files. A repeated upload would keep both copies, so the next try takes another chat."""
        metadata = {MARK: self.results["bench"]} if self.keep else {MARK: self.results["bench"], TEMPORARY: True}
        give_up = self.clock.monotonic() + self.patience
        while True:
            # Named before it exists: an interruption then always knows which chat to remove.
            self.chat = thread_id = str(uuid.uuid4())
            self.results["chats"].append(thread_id)
            self.save()
            self._ask(lambda: self.gateway.create_thread(thread_id, metadata))
            try:
                return thread_id, self.gateway.upload(thread_id, task.files) if task.files else []
            except Unreachable:
                if self.clock.monotonic() >= give_up:
                    raise
            self.clock.sleep(POLL_SECONDS)

    def _start(self, thread_id: str, task: Task, context: Mapping[str, Any], stored: Sequence[Mapping[str, Any]], agent: str | None) -> str:
        attached = [entry for name in task.attached for entry in stored if entry["filename"] == name]

        def start() -> str:
            # The chat is new, so a run in it is the one whose answer was lost.
            runs = self.gateway.runs(thread_id)
            return runs[0]["run_id"] if runs else self.gateway.start(thread_id, task.prompt, context, files=attached, agent=agent)

        return self._ask(start)

    def one(self, step: Step) -> dict[str, Any]:
        task, settings = self.tasks[step.task], self.results["settings"]
        context = dict(self.results["context"])
        thread_id, stored = self._new_chat(task)
        remark = ""
        agent = self.agent if settings["note"] or task.fact else None
        if agent:
            self.agent_exists = True
            soul = settings["note"]["text"] if step.arm == WITH_NOTE else ""
            self._ask(lambda: self.gateway.create_agent(agent, AGENT_DESCRIPTION, soul), arrived=409)
        if task.fact:
            # The one run that reads memory: the agent's own, which is removed with it.
            context["memory_enabled"] = True
            try:
                self._ask(lambda: self.gateway.remember(agent, task.fact), arrived=409)
            except Refused as exc:
                if exc.status in (401, 403):
                    raise
                remark = f"memory did not take the fact: {exc}"

        began, started_at = self.clock.monotonic(), self.clock.stamp()
        run_id = self._start(thread_id, task, context, stored, agent)
        record, timed_out = wait_for_run(lambda: self.gateway.run(thread_id, run_id), lambda: self.gateway.cancel(thread_id, run_id), began + settings["timeout_minutes"] * 60, self.clock)
        seconds = round(self.clock.monotonic() - began, 1)
        measured = self._ask(lambda: self._measure(task, thread_id, run_id, timed_out))
        self.chat = None
        return {"task": step.task, "round": step.round, "arm": step.arm, "thread_id": thread_id, "run_id": run_id, "started_at": started_at, "seconds": seconds, "remark": remark, **measured}

    def _measure(self, task: Task, thread_id: str, run_id: str, timed_out: bool) -> dict[str, Any]:
        record = with_totals(self.gateway, thread_id, run_id, self.clock)
        evidence, names, answers = read_evidence(self.gateway.run_messages(run_id))
        stop_reason, error = record.get("stop_reason"), record.get("error")
        if stop_reason == "spend_capped":
            raise BenchError("Your spend cap stopped the run, and would stop the next ones too. Raise it or wait, then start the bench again.")
        answered = bool(record.get("llm_call_count") or evidence.calls or evidence.answer)
        if not answered and stop_reason != RESTARTED and not any(run["calls"] for run in self.results["runs"]):
            # Every later run would fail the same way.
            raise BenchError(f"{self.install.model['name']} did not answer at all: {error or 'the run ended without a reason'}.")
        ended, finished = how_it_ended(record, timed_out, evidence.calls)
        checks = []
        if finished:
            if task.result_file:
                evidence = Evidence(evidence.answer, evidence.calls, self.gateway.read_json(thread_id, task.result_file))
            checks = task.grade(evidence)
        return {
            "ended": ended,
            "finished": finished,
            "error": error,
            "left_out": self._left_out(record, timed_out, answered, names, evidence, thread_id),
            "score": sum(item["ok"] for item in checks) / len(checks) if checks else 0.0,
            "checks": checks,
            "answer": evidence.answer[:2_000],
            # An install that counts no tokens counts no calls either; every answer was one.
            "calls": record.get("llm_call_count") or answers,
            "tool_calls": len(evidence.calls),
            "input_tokens": record.get("total_input_tokens") or 0,
            "output_tokens": record.get("total_output_tokens") or 0,
            "answered_by": names,
            "monitor": self.gateway.monitor_state(thread_id) if self.results["settings"]["monitor"] else None,
        }

    def _left_out(self, record: Mapping[str, Any], timed_out: bool, answered: bool, names: Sequence[str], evidence: Evidence, thread_id: str) -> str | None:
        """Why this run says nothing about the setup, or None."""
        if other := another_model(record, names, self.install.model, self.install.models):
            return f"answered by {other}"
        if record.get("stop_reason") == RESTARTED:
            return "cut off by a restart of the Gateway"
        if record["status"] == "waiting_for_input":
            return "it waits for a yes that nobody gives here"
        if record["status"] == "interrupted" and not timed_out:
            return "stopped from outside the bench"
        if not answered:
            return "the model did not answer"
        others = {*self.results["chats"], *(run["thread_id"] for run in self.results["runs"])} - {thread_id}
        if any(chat in call.result for call in evidence.calls for chat in others):
            return "it read another chat of this bench"
        return None

    # -- cleaning up -------------------------------------------------------------------------

    def _put_away(self, task: Task, thread_id: str) -> None:
        """What the next run must not find. Only after this one is written down: a Gateway that stays away must not cost it."""
        if task.fact and not self.keep:
            # A chat can only be deleted once its run has ended, and only then is its memory cleared for good.
            self._delete_chat(thread_id)
        if self.agent_exists:
            self._remove_agent(self.agent)
            self.agent_exists = False

    def _remove_leftovers(self) -> None:
        """What benches that were cut off left behind. What stays is no reason not to start."""
        for name in self.install.others.agents:
            self._try(f"delete the agent {name} of an earlier bench", lambda: self._remove_agent(name))
        for thread_id in self.install.others.chats:
            self._try(f"delete the chat {thread_id} of an earlier bench", lambda: self._delete_chat(thread_id))

    def _remove_agent(self, name: str) -> None:
        """Delete a bench's agent and its memory. That drops the chat waiting to be learned from too, so it is done even when the agent is gone."""
        for action, harmless in ((self.gateway.forget, 501), (self.gateway.delete_agent, 404)):  # 501: this install's memory keeps nothing per agent
            try:
                self._ask(lambda: action(name))
            except Refused as exc:
                if exc.status != harmless:
                    raise

    def _delete_chat(self, thread_id: str) -> None:
        """Delete one chat. 409 means its run is still ending, so that is waited for."""
        give_up = self.clock.monotonic() + CANCEL_SECONDS
        while True:
            try:
                self._ask(lambda: self.gateway.delete_thread(thread_id))
            except Refused as exc:
                if exc.status == 409 and self.clock.monotonic() < give_up:
                    self.clock.sleep(POLL_SECONDS)
                    continue
                if exc.status != 404:
                    raise
            if thread_id in self.results["chats"]:
                self.results["chats"].remove(thread_id)
                self.save()
            return

    def _stop_run(self) -> None:
        thread_id, self.chat = self.chat, None
        if thread_id is not None and self._ask(lambda: self.gateway.stop(thread_id)):
            self._tell("    cancelled the run in progress")
            # Until it has ended it could still hand its chat to the memory that is cleared next.
            self._ask(lambda: wait_until_idle(self.gateway, thread_id, self.clock, CANCEL_SECONDS))

    def clean_up(self) -> None:
        """Remove the run, the agent and the chats of this bench, each even when another one fails."""
        self._tell("Cleaning up, please wait. Ctrl-C does nothing until this is done.")
        self.patience = min(self.patience, CLEAN_UP_SECONDS)
        self._try("cancel the run in progress", self._stop_run)
        if self.agent_exists:
            self._try(f"delete the agent {self.agent}", lambda: self._remove_agent(self.agent))
        if not self.keep:
            # Only now: a deleted chat leaves the spend caps, which should hold during the bench.
            for thread_id in list(self.results["chats"]):
                self._try(f"delete the chat {thread_id}", lambda: self._delete_chat(thread_id))
        self.save()

    def _try(self, what: str, action: Callable[[], None]) -> None:
        try:
            action()
        except BenchError as exc:
            self._tell(f"    could not {what}: {exc}")

    def _tell(self, text: str) -> None:
        """Say it if anyone is there: a closed terminal must not break off the cleaning up."""
        with suppress(OSError):
            self.say(text)


def describe(run: Mapping[str, Any]) -> str:
    """One line about one run."""
    parts = [f"{100 * run['score']:.0f}%", run["ended"] + (f" ({run['error'][:200]})" if run["error"] else "")]
    if run["left_out"]:
        parts.insert(0, f"LEFT OUT, {run['left_out']}")
    parts += [f"{run['calls']} calls", f"{run['input_tokens'] + run['output_tokens']:,} tokens", f"{run['seconds'] / 60:.1f} min"]
    missed = [item["name"] + (f" ({item['detail']})" if item["detail"] else "") for item in run["checks"] if not item["ok"]]
    if missed:
        parts.append(f"missed: {', '.join(missed)}")
    if run["remark"]:
        parts.append(run["remark"])
    if run["monitor"]:
        parts.append(monitor_line(run["monitor"]))
    return "; ".join(parts)


def monitor_line(state: Mapping[str, Any]) -> str:
    """What the deviation monitor last reported."""
    line = f"monitor: {state.get('status')} after {state.get('checks') or 0} check(s)"
    if state.get("retried"):
        line += ", corrected once"
    return line + (f": {state['reason']}" if state.get("reason") else "")
