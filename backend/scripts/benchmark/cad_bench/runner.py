"""Run the plan one design run at a time, and keep every finished run in one results file.

The results file is the bench's only state. It is written after each run, and
before a run starts it names the design in progress. So an interrupted bench, a
crashed one included, can be resumed: the run it left is cancelled, finished
runs are kept, and the rest of the plan goes on.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import time
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from itertools import combinations
from pathlib import Path
from typing import Any

from deerflow_extension_api import model_family_key

from deerflow.model_ids import normalize_reported_model_name

from .gateway import CONTAINER_HINT, Gateway, Refused, Unreachable, run_context
from .grading import GRADED_FILES, grade
from .tasks import BenchError, Task

FORMAT = 1
OPENSCAD, CADQUERY, SOLIDCRAFT = "openscad", "cadquery", "solidcraft"


@dataclass(frozen=True)
class Arm:
    """What an arm sets; the rest is what a design of the owner's gets."""

    #: The language its designs are created in; the page creates an OpenSCAD design by default.
    language: str = OPENSCAD
    #: The text it forces, ``(variant, notes)``; None leaves the text to the extension's selector.
    text: tuple[str, bool] | None = None


ARMS = {
    "tuned": Arm(),
    "standard": Arm(text=("standard", False)),
    "compact": Arm(text=("compact", False)),
    "notes": Arm(text=("standard", True)),
    # One arm for each language of the extension. OpenSCAD's is `tuned` under the name a language comparison reads by.
    "openscad": Arm(OPENSCAD),
    "cadquery": Arm(CADQUERY),
    "solidcraft": Arm(SOLIDCRAFT),
}
ACTIVE = ("pending", "running")
POLL_SECONDS = 5
#: A Gateway that restarts comes back within this; a run it was working on is then reported as failed.
UNREACHABLE_SECONDS = 300
#: How long a cancelled run gets to end before the bench goes on.
CANCEL_SECONDS = 60
#: How long the Gateway gets to write down the calls and tokens of a run that has ended.
TOTALS_SECONDS = 30
NO_VERSION = "No new version:"
#: The host's stop reason for a run that a restart of the Gateway cut off
#: (``ORPHAN_RECOVERY_STOP_REASON`` in deerflow.runtime.runs.manager).
RESTARTED = "orphan_recovered"
#: A model turn with its tool calls takes 17 or 18 of the graph steps a design's step limit
#: counts (actions.py MIN_DESIGN_STEPS in the extension), so this bounds the calls of a run.
STEPS_PER_CALL = 17

Results = dict[str, Any]


@dataclass(frozen=True)
class Step:
    task: str
    round: int
    arm: str


def make_plan(tasks: Sequence[str], arms: Sequence[str], rounds: int) -> list[Step]:
    """Every task in every round with each arm in turn: A B, then B A.

    The order flips from one pair to the next, and for one task from round to
    round, so a machine that slows down or a provider that has a bad hour falls
    on both arms.
    """
    plan = []
    for round_ in range(1, rounds + 1):
        for index, task in enumerate(tasks):
            order = arms if (index + round_) % 2 else list(reversed(arms))
            plan += [Step(task, round_, arm) for arm in order]
    return plan


@dataclass
class Clock:
    """Time as the bench sees it, replaced in tests."""

    monotonic: Callable[[], float] = time.monotonic
    sleep: Callable[[float], None] = time.sleep

    @staticmethod
    def stamp() -> str:
        return datetime.now(UTC).isoformat(timespec="seconds")


def patiently(ask: Callable[[], Any], clock: Clock, seconds: float = UNREACHABLE_SECONDS) -> Any:
    """The answer, asked for again while the Gateway is away, for that many seconds.

    A restart takes a moment, and one lost answer is no reason to lose a long run.
    """
    lost_at = None
    while True:
        try:
            return ask()
        except Unreachable:
            now = clock.monotonic()
            lost_at = now if lost_at is None else lost_at
            if now >= lost_at + seconds:
                raise
        clock.sleep(POLL_SECONDS)


def wait_until_idle(gateway: Gateway, thread_id: str, clock: Clock, seconds: float) -> None:
    """Wait until the chat no longer counts as running, for that many seconds at most."""
    give_up = clock.monotonic() + seconds
    while gateway.busy(thread_id) and clock.monotonic() < give_up:
        clock.sleep(1)


def with_totals(gateway: Gateway, thread_id: str, run_id: str, clock: Clock) -> dict[str, Any]:
    """The record of a run that has ended, with all its calls and tokens.

    The Gateway writes them a moment after the status. Until then the record holds a
    snapshot from during the run, which looks like a total and lacks the last calls.
    The chat counts as running until they are written, so that is waited for.
    """
    wait_until_idle(gateway, thread_id, clock, TOTALS_SECONDS)
    return gateway.run(thread_id, run_id)


def wait_for_run(look: Callable[[], dict[str, Any]], cancel: Callable[[], Any], deadline: float, clock: Clock) -> tuple[dict[str, Any], bool]:
    """The run's last status, and whether it was cancelled here at the time limit."""
    cancelled_at = None
    while True:
        status = patiently(look, clock)
        now = clock.monotonic()
        if status["status"] not in ACTIVE:
            return status, cancelled_at is not None
        if cancelled_at is None and now >= deadline:
            try:
                patiently(cancel, clock)
                cancelled_at = now
            except Refused as exc:
                # 409: it ended by itself just now, and the next look says how.
                if exc.status != 409:
                    raise
        elif cancelled_at is not None and now >= cancelled_at + CANCEL_SECONDS:
            return status, True
        clock.sleep(POLL_SECONDS)


def save(path: Path, results: Results) -> None:
    """Whole or not at all: an interrupted write must not lose the finished runs."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(results, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    os.replace(temporary, path)


def load(path: Path) -> Results:
    try:
        results = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise BenchError(f"{path} is not a results file of this bench ({exc}).") from None
    if not isinstance(results, dict) or results.get("format") != FORMAT:
        raise BenchError(f"{path} is not a results file of this bench, or of another version of it.")
    return results


def revision() -> dict[str, Any]:
    """The checkout the bench ran from; the install it talks to is normally built from it."""

    def git(*args: str) -> str | None:
        try:
            done = subprocess.run(["git", *args], cwd=Path(__file__).parent, capture_output=True, text=True, encoding="utf-8", timeout=20)
        except (OSError, subprocess.SubprocessError):
            return None
        return done.stdout.strip() if done.returncode == 0 else None

    # The benches' own rows are no change to what a run is told.
    changes = git("status", "--porcelain", "--untracked-files=no", "--", ":(top)", ":(top,exclude)docs/cad-bench-log.md", ":(top,exclude)docs/agent-bench-log.md")
    return {"commit": git("rev-parse", "HEAD"), "changed": None if changes is None else bool(changes)}


def remaining(results: Results) -> list[Step]:
    """The plan without the runs the results file already has."""
    settings = results["settings"]
    done = {(run["task"], run["round"], run["arm"]) for run in results["runs"]}
    return [step for step in make_plan(settings["tasks"], settings["arms"], settings["rounds"]) if (step.task, step.round, step.arm) not in done]


# -- before the first run --------------------------------------------------------------------


def makeable(tasks: Sequence[Task], arms: Sequence[str]) -> list[Task]:
    """The tasks that can be met in the language of every arm.

    cadkit lays the bodies of a SolidCraft design side by side to print, so none of
    them prints inside another, and that arm would lose such a task whatever the
    model did.
    """
    if all(ARMS[arm].language != SOLIDCRAFT for arm in arms):
        return list(tasks)
    return [task for task in tasks if not task.expect.get("captive")]


def same_text(arms: Sequence[str], model: Mapping[str, Any]) -> str | None:
    """Why two of the arms would be the same design with the same text for this model, or None.

    Comparing a text with itself costs as much as a real bench and shows nothing.
    An arm that leaves the text to the extension (``tuned``, or a language) equals one
    of the forced arms of its language when the model's family has no note, and
    ``notes`` when the model is hosted and its family has one. An entry with a
    weight size is a local model's; for one without it that is a guess, which is
    why the answer says what it took the model for.
    """
    for one, other in combinations(arms, 2):
        if ARMS[one] == ARMS[other]:
            return f"{one} and {other} are the same design: {ARMS[one].language}, with the text the extension chooses. Leave one of them out."
    try:
        from deerflow_extension_cad_design.notes import FAMILY_NOTES
        from deerflow_extension_cad_design.variants import family_of
    except ImportError:  # an extension from before the variants
        return None
    family = family_of(model_family_key(model.get("model")))
    noted, local = bool(FAMILY_NOTES.get(family)), bool(model.get("size_bytes"))
    chosen = ("compact" if local else "standard", True)
    seen: dict[tuple[str, str, bool], str] = {}
    for arm in arms:
        variant, notes = ARMS[arm].text or chosen
        text = (ARMS[arm].language, variant, notes and noted)
        if text in seen:
            kind = "local (its entry has a size_bytes)" if local else "hosted (its entry has no size_bytes)"
            why = f"the bench takes it for {kind}, and the extension has {'a' if noted else 'no'} note for its family ({family or 'none it knows'})"
            return f"{seen[text]} and {arm} are the same text for {model['name']}: {why}. Leave one of them out; compact and standard always differ."
        seen[text] = arm
    return None


def preflight(gateway: Gateway, model_name: str, arms: Sequence[str]) -> tuple[dict[str, Any], list[dict[str, Any]], int]:
    """The model's entry, every configured model, and a design's step limit. Raises when a run could not work."""
    gateway.plugin()
    models = gateway.models()
    model = next((item for item in models if item.get("name") == model_name), None)
    if model is None:
        raise BenchError(f"No model named {model_name!r} in this install's config. It has: {', '.join(sorted(item['name'] for item in models)) or 'none'}.")
    if model.get("supports_tools") is False:
        raise BenchError(f"{model_name} is configured without tool calls, so it cannot render a design.")
    status = gateway.action("list_designs", {})
    if status.get("container") is not True:
        raise BenchError(CONTAINER_HINT)
    if same := same_text(arms, model):
        raise BenchError(same)
    return model, models, int(status.get("default_steps") or 1000)


def new_results(model: Mapping[str, Any], *, mode: str, arms: Sequence[str], tasks: Sequence[str], rounds: int, timeout_minutes: float) -> Results:
    return {
        "format": FORMAT,
        "started_at": Clock.stamp(),
        "finished_at": None,
        "settings": {"model": model["name"], "mode": mode, "arms": list(arms), "tasks": list(tasks), "rounds": rounds, "timeout_minutes": timeout_minutes},
        "model": {"id": model.get("model"), "family": model_family_key(model.get("model")), "size_bytes": model.get("size_bytes")},
        "context": run_context(model, mode),
        "revision": revision(),
        # The design being run now, or left behind by an interruption.
        "current": None,
        "abandoned": [],
        "runs": [],
    }


# -- who answered ----------------------------------------------------------------------------


def _build_free(model_id: str | None) -> str | None:
    """A model's key without the date of its build: ``claude-haiku-5-20261001`` is ``claude-haiku-5``."""
    key = model_family_key(model_id)
    return key and re.sub(r"-(\d{8}|\d{4}-\d{2}-\d{2}|\d{4})$", "", key)


def answered_by_another(names: Sequence[str], model: Mapping[str, Any], models: Sequence[Mapping[str, Any]]) -> str | None:
    """The other model that answered part of a run, or None.

    A fallback is always one of the configured models, so a reported name that is
    another entry's is one. Providers add the date of the build that answered, so
    names are compared without it. A name no entry has is the provider's own
    spelling of the id it was sent as long as it is the only name in the run; a
    second name means the run changed models.
    """

    def keys(entry: Mapping[str, Any]) -> set[str | None]:
        return {_build_free(entry.get("name")), _build_free(entry.get("model"))} - {None}

    own = keys(model)
    others = {key: str(entry["name"]) for entry in models if entry.get("name") != model.get("name") for key in keys(entry) - own}
    strangers = [name for name in names if _build_free(name) not in own]
    for name in strangers:
        if _build_free(name) in others:
            return others[_build_free(name)]
    return strangers[0] if strangers and len(names) > 1 else None


# -- one run ---------------------------------------------------------------------------------


class Bench:
    def __init__(self, gateway: Gateway, results: Results, path: Path, tasks: Sequence[Task], model: Mapping[str, Any], models: Sequence[Mapping[str, Any]], *, clock: Clock | None = None, say: Callable[[str], None] = print):
        self.gateway, self.results, self.path, self.say = gateway, results, path, say
        self.tasks = {task.id: task for task in tasks}
        self.model, self.models = model, models
        self.clock = clock or Clock()

    def save(self) -> None:
        save(self.path, self.results)

    def go(self) -> None:
        """Run what is left of the plan. Leaving early, for whatever reason, cancels the run in progress."""
        self.save()  # before the first design, so that whatever stops the bench leaves a file to resume from
        if not self.leave_current():
            raise BenchError("The run this bench left may still be going, so no other one is started beside it.")
        steps = remaining(self.results)
        for number, step in enumerate(steps, 1):
            self.say(f"[{number}/{len(steps)}] {step.task}, round {step.round}, {step.arm}")
            try:
                run = self.one(step)
            except BaseException:
                # Ctrl-C and every error: nothing may keep running on the owner's machine unwatched.
                self.leave_current()
                raise
            self.results["runs"].append(run)
            self.results["current"] = None
            self.save()
            self.say(f"    {describe(run)}")
        self.results["finished_at"] = self.results["finished_at"] or self.clock.stamp()
        self.save()

    def leave_current(self) -> bool:
        """Cancel the design run in progress and set it aside; it is not measured, and is run again on resume.

        False when it could not be cancelled: it then stays the run in progress in
        the results file, so resuming tries again before it starts another.
        """
        current = self.results["current"]
        if current is None:
            return True
        design_id = current["design_id"]
        try:
            # The interruption may have come between the start and its answer; the design knows its last run.
            run_id = current.get("run_id") or ((self.gateway.action("get_design", {"design_id": design_id}).get("last_run") or {}).get("id"))
            if run_id and self._status(design_id, run_id)["status"] in ACTIVE:
                self.gateway.action("cancel", {"design_id": design_id, "run_id": run_id})
                self.say(f"    cancelled the run in progress ({current['task']}, {current['arm']})")
        except BenchError as exc:
            if not isinstance(exc, Refused) or exc.status != 404:  # 404: the owner deleted the design
                self.say(f"    could not cancel the run in progress of the design {current['title']!r}: {exc} Stop it on the Designs page, or resume, which cancels it first.")
                return False
        self.results["abandoned"].append(current)
        self.results["current"] = None
        self.save()
        return True

    def one(self, step: Step) -> dict[str, Any]:
        task, settings = self.tasks[step.task], self.results["settings"]
        context = self.results["context"]
        title = f"Bench: {step.task}, {step.arm}, round {step.round}"
        choice = {key: context[key] for key in ("model_name", "mode", "reasoning_effort") if key in context}
        arm = ARMS[step.arm]
        design = self.gateway.action("create_design", {"title": title, "choice": choice, "language": arm.language})["design"]
        current = {"task": step.task, "round": step.round, "arm": step.arm, "title": title, "design_id": design["id"], "thread_id": design["thread_id"], "run_id": None}
        self.results["current"] = current
        self.save()

        if arm.text is not None:
            self.gateway.force(design["id"], *arm.text)
        began, started_at = self.clock.monotonic(), self.clock.stamp()
        current["run_id"] = self.gateway.prompt(design["id"], task.prompt, context)["run_id"]
        self.save()
        run = {"design_id": design["id"], "run_id": current["run_id"]}
        status, timed_out = wait_for_run(lambda: self._status(**run), lambda: self.gateway.action("cancel", run), began + settings["timeout_minutes"] * 60, self.clock)
        seconds = round(self.clock.monotonic() - began, 1)
        measured = patiently(lambda: self._measure(task, current, status, timed_out), self.clock)
        return {**{key: current[key] for key in ("task", "round", "arm", "title", "design_id", "thread_id", "run_id")}, "started_at": started_at, "seconds": seconds, **measured}

    def _status(self, design_id: str, run_id: str) -> dict[str, Any]:
        return self.gateway.action("run_status", {"design_id": design_id, "run_id": run_id})

    def _measure(self, task: Task, current: Mapping[str, Any], status: Mapping[str, Any], timed_out: bool) -> dict[str, Any]:
        thread_id, run_id = current["thread_id"], current["run_id"]
        record = with_totals(self.gateway, thread_id, run_id, self.clock)
        answers = [row for row in self.gateway.conversation(current["design_id"]) if row["role"] == "assistant" and row.get("run_id") in (run_id, None)]
        names = list(dict.fromkeys(normalize_reported_model_name(row["model"]) for row in answers if row.get("model")))
        answer = next((row["text"] for row in reversed(answers) if row["text"].strip()), "")
        tool_calls = sum(len(row.get("tool_calls") or []) for row in answers)
        # The host counts calls with its token accounting; with that switched off, every answer was one.
        calls = record.get("llm_call_count") or len(answers)
        stop_reason, error = status.get("stop_reason"), status.get("error")

        restarted = stop_reason == RESTARTED
        if (timed_out or status["status"] in ("error", "timeout")) and not restarted and not record.get("llm_call_count") and not tool_calls:
            # Every later run would fail the same way, and none of it says anything about an arm.
            raise BenchError(f"{self.results['settings']['model']} did not answer at all: {error or 'the run ended without a reason'}. Fix that, then resume.")
        if stop_reason == "spend_capped":
            raise BenchError("Your spend cap stopped the run, and would stop the next ones too. Raise it or wait, then resume.")

        excluded = None
        built_for = record.get("model_name")
        other = built_for if built_for and built_for != self.model["name"] else answered_by_another(names, self.model, self.models)
        if other:
            excluded = f"answered by {other}"
        elif restarted:
            excluded = "cut off by a restart of the Gateway"
        elif status["status"] == "interrupted" and not timed_out:
            excluded = "stopped from outside the bench"

        folder = self.gateway.action("get_design", {"design_id": current["design_id"]})["folder"]
        versions = self.gateway.versions(thread_id, folder)
        files = {name: self.gateway.read_json(thread_id, f"{folder}/v{versions[-1]}/{name}") for name in GRADED_FILES} if versions else {}
        graded = grade(files, task.expect)

        ended, finished = how_it_ended(status["status"], stop_reason, timed_out, answer)
        hard_failure = None
        if not finished:
            hard_failure = ended
        elif not versions:
            hard_failure = f"{ended}, no version folder"
        elif graded.unusable:
            hard_failure = f"v{versions[-1]}: {graded.unusable}"
        return {
            "ended": ended,
            "error": error,
            "excluded": excluded,
            "hard_failure": hard_failure,
            "version": versions[-1] if versions else None,
            "met": graded.met,
            "expected": len(graded.expectations),
            "passed": graded.passed,
            "checked": len(graded.checks),
            "expectations": graded.expectations,
            "checks": graded.checks,
            "calls": calls,
            "tool_calls": tool_calls,
            "input_tokens": record.get("total_input_tokens") or 0,
            "output_tokens": record.get("total_output_tokens") or 0,
            "total_tokens": record.get("total_tokens") or 0,
            "answered_by": names,
        }

    # -- cleaning up -------------------------------------------------------------------------

    def delete_designs(self) -> int:
        """Delete the designs this results file created, for good. Nothing else is ever touched."""
        deleted = 0
        for entry in [*self.results["runs"], *self.results["abandoned"]]:
            if entry.get("deleted"):
                continue
            try:
                for action in ("delete_design", "purge_design"):
                    try:
                        self.gateway.action(action, {"design_id": entry["design_id"]})
                    except Refused as exc:
                        # In the Trash already, or gone: the owner was here first.
                        if exc.status != 404:
                            raise
            except BenchError as exc:
                self.say(f"could not delete the design {entry['title']!r}: {exc}")
                continue
            entry["deleted"] = True
            deleted += 1
        self.save()
        return deleted


def how_it_ended(status: str, stop_reason: str | None, timed_out: bool, answer: str) -> tuple[str, bool]:
    """How the run ended, in a few words, and whether it ended by itself.

    A run cut off by a cap, an error or the bench's time limit is unfinished
    work even when it left a version: its owner would have to prompt again.
    """
    if timed_out:
        return "timed out", False
    if stop_reason and stop_reason != RESTARTED:
        return f"capped ({stop_reason})", False
    if status == "waiting_for_input":
        return "asked a question", True
    if status != "success":
        return {"error": "failed", "timeout": "failed", "interrupted": "stopped"}.get(status, status), False
    return ("said it made no version" if answer.lstrip().startswith(NO_VERSION) else "finished"), True


def describe(run: Mapping[str, Any]) -> str:
    """One line about one run."""
    parts = [run["ended"] if not run["hard_failure"] else f"hard failure: {run['hard_failure']}"]
    if run["error"]:
        # The host's reason tells a broken provider from a run the brief led astray.
        parts[0] += f" ({run['error'][:200]})"
    parts += [f"{run['met']}/{run['expected']} expectations", f"{run['passed']}/{run['checked']} checks", f"{run['calls']} calls", f"{run['total_tokens']:,} tokens", f"{run['seconds'] / 60:.1f} min"]
    if run["excluded"]:
        parts.insert(0, f"EXCLUDED, {run['excluded']}")
    missed = [item["name"] for item in (*run["expectations"], *run["checks"]) if not item["ok"]]
    if missed and not run["hard_failure"]:
        parts.append(f"missed: {', '.join(missed)}")
    return "; ".join(parts)
