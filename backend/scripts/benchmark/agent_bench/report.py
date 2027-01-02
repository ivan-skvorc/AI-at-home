"""What the bench prints at the end, and the rows for its log."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from pathlib import Path
from statistics import mean
from typing import Any

from ..cad_bench.report import append_rows, kilo, table
from .runner import MONITOR_ENDED, ONLY, ROOT, WITH_NOTE, arms, monitor_line
from .tasks import TASKS

#: The bench's own log, which git ignores, and the committed one a row can be pasted into.
LOG = Path(__file__).resolve().parent / "results/log.md"
COMMITTED_LOG = ROOT / "docs/agent-bench-log.md"


def _counted(results: Mapping[str, Any], arm: str) -> dict[str, list[dict[str, Any]]]:
    """The runs that count, by task. A task whose runs were all left out has none."""
    return {task: [run for run in results["runs"] if run["task"] == task and run["arm"] == arm and not run["left_out"]] for task in results["settings"]["tasks"]}


def totals(results: Mapping[str, Any], arm: str) -> dict[str, Any]:
    """The score of one arm and what one round of it cost.

    Each task counts the same, so the score is the mean of the tasks' means. The
    costs are the tasks' means added up: a run that was left out, or another
    number of rounds, then does not make a setup look cheaper.
    """
    by_task = {task: runs for task, runs in _counted(results, arm).items() if runs}
    scores = {task: 100 * mean(run["score"] for run in runs) for task, runs in by_task.items()}
    counted = [run for runs in by_task.values() for run in runs]
    return {
        "scores": scores,
        "score": mean(scores.values()) if scores else None,
        "unfinished": [run for run in counted if not run["finished"]],
        "left_out": [run for run in results["runs"] if run["arm"] == arm and run["left_out"]],
        **{key: sum(mean(run[key] for run in runs) for runs in by_task.values()) for key in ("calls", "input_tokens", "output_tokens", "seconds")},
    }


def _points(score: float | None) -> str:
    return "-" if score is None else f"{score:.0f}"


def monitor_name(settings: Mapping[str, Any]) -> str:
    monitor = settings["monitor"]
    return f"{monitor['model']}, {monitor['cadence']['mode']}:{monitor['cadence']['every']}" if monitor else "off"


def render(results: Mapping[str, Any]) -> str:
    settings = results["settings"]
    lines = [f"{settings['model']} ({results['model']['id']}), {settings['mode']} mode, {settings['rounds']} round(s), monitor {monitor_name(settings)}"]
    for arm in arms(results):
        total, counted = totals(results, arm), _counted(results, arm)
        rows = [["task", "score", "runs", "calls", "tokens", "minutes"]]
        for task, runs in counted.items():
            cost = {key: mean(run[key] for run in runs) if runs else 0 for key in ("calls", "input_tokens", "output_tokens", "seconds")}
            rows.append([task, _points(total["scores"].get(task)), str(len(runs)), f"{cost['calls']:.0f}", kilo(cost["input_tokens"] + cost["output_tokens"]), f"{cost['seconds'] / 60:.1f}"])
        rows.append(["all", _points(total["score"]), str(sum(map(len, counted.values()))), f"{total['calls']:.0f}", kilo(total["input_tokens"] + total["output_tokens"]), f"{total['seconds'] / 60:.1f}"])
        lines += ["", *([f"{arm} ({settings['note']['name']}):"] if arm else []), *table(rows)]
    lines.append("(a score is the share of right answers in percent; the rest is the mean of a run, and their sum in the last row)")

    def listed(title: str, runs: Sequence[Mapping[str, Any]], text: str) -> None:
        if runs:
            lines.extend(["", title, *(f"  {run['task']}, round {run['round']}{', ' + run['arm'] if run['arm'] else ''}: {run[text]}" for run in runs)])

    counted = [run for run in results["runs"] if not run["left_out"]]
    listed("Did not finish, so they scored 0:", [run for run in counted if not run["finished"]], "ended")
    listed("Left out of the score:", [run for run in results["runs"] if run["left_out"]], "left_out")
    # Every task has a right answer, so each of these may be a false stop. The reason tells.
    listed("Stopped by the monitor, each perhaps wrongly:", [{**run, "why": monitor_line(run["monitor"] or {})} for run in results["runs"] if run["ended"] == MONITOR_ENDED], "why")
    names = sorted({name for run in counted for name in run["answered_by"]})
    if names != [results["model"]["id"]]:
        # An unknown spelling is accepted as the model's own, so the owner must be able to see it.
        lines += ["", f"The provider named the answering model: {', '.join(names) or 'not at all'} (asked for {results['model']['id']})."]
    return "\n".join(lines)


def _cell(text: str) -> str:
    return " ".join(text.replace("|", "/").split())


def log_rows(results: Mapping[str, Any]) -> list[str]:
    settings, rows = results["settings"], []
    commit = str(results["revision"]["commit"] or "unknown")[:9] + (" (changed)" if results["revision"]["changed"] else "")
    for arm in arms(results):
        total = totals(results, arm)
        stopped = sum(run["ended"] == MONITOR_ENDED for run in results["runs"] if run["arm"] == arm)
        note = {ONLY: "", WITH_NOTE: f"note: {(settings['note'] or {}).get('name')}"}.get(arm, "no note")
        cells = [
            results["finished_at"][:10],
            "; ".join(part for part in (settings["setup"], note) if part) or "-",
            f"{settings['model']} (`{results['model']['id']}`)",
            settings["mode"],
            monitor_name(settings) + (f", stopped {stopped}" if settings["monitor"] else ""),
            str(settings["rounds"]),
            _points(total["score"]),
            *(_points(total["scores"].get(task.id)) for task in TASKS),
            f"{len(total['unfinished'])} / {len(total['left_out'])}",
            kilo(total["input_tokens"]),
            kilo(total["output_tokens"]),
            f"{total['calls']:.0f}",
            f"{total['seconds'] / 60:.1f}",
            commit,
        ]
        rows.append("| " + " | ".join(map(_cell, cells)) + " |")
    return rows


def append_log(results: Mapping[str, Any], path: Path = LOG) -> list[str]:
    return append_rows(log_rows(results), path, COMMITTED_LOG)
