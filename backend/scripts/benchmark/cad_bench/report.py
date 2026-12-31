"""What the bench prints at the end, and the row it adds to docs/cad-bench-log.md."""

from __future__ import annotations

from collections.abc import Sequence
from pathlib import Path
from typing import Any

from .compare import Comparison, arm_totals, compare

LOG = Path(__file__).resolve().parents[4] / "docs/cad-bench-log.md"


def _table(rows: Sequence[Sequence[str]]) -> list[str]:
    widths = [max(len(row[column]) for row in rows) for column in range(len(rows[0]))]
    return ["  ".join(cell.ljust(width) for cell, width in zip(row, widths)).rstrip() for row in rows]


def comparisons(results: dict[str, Any]) -> list[Comparison]:
    """Every arm against the last one, the baseline."""
    *arms, baseline = results["settings"]["arms"]
    return [compare(results["runs"], arm, baseline) for arm in arms]


def _kilo(tokens: float) -> str:
    return f"{tokens / 1000:.0f}k"


def render(results: dict[str, Any]) -> str:
    runs, settings = results["runs"], results["settings"]
    lines = [f"{settings['model']} ({results['model']['id']}), {settings['mode']} mode", ""]
    head = ["arm", "runs", "hard failures", "expectations", "checks", "calls", "tool calls", "tokens", "minutes"]
    body = []
    for arm in settings["arms"]:
        total = arm_totals(runs, arm)
        body.append(
            [
                arm,
                str(total["runs"]),
                str(total["hard_failures"]),
                f"{total['met']}/{total['expected']}",
                f"{total['passed']}/{total['checks']}",
                f"{total['calls']:g}",
                f"{total['tool_calls']:g}",
                _kilo(total["tokens"]),
                f"{total['seconds'] / 60:.1f}",
            ]
        )
    lines += [*_table([head, *body]), "(calls, tool calls, tokens and minutes are medians per run)"]

    for comparison in comparisons(results):
        lines += ["", f"{comparison.arm} against {comparison.baseline}, pair by pair:"]
        verdicts = {1: f"{comparison.arm} better", -1: f"{comparison.baseline} better", 0: "tie"}
        if comparison.pairs:
            lines += ["  " + line for line in _table([[pair["task"], f"round {pair['round']}", verdicts[pair["result"]], pair["reason"]] for pair in comparison.pairs])]
        lines.append(f"{comparison.wins} won, {comparison.losses} lost, {comparison.ties} tied; one-sided sign test p = {comparison.p:.3f}")
        if comparison.left_out:
            lines.append(f"{comparison.left_out} pairs left out: a run is missing or excluded")
        lines.append(comparison.sentence())

    excluded = [run for run in runs if run["excluded"]]
    if excluded:
        lines += ["", "Excluded runs:", *(f"  {run['task']}, round {run['round']}, {run['arm']}: {run['excluded']}" for run in excluded)]
    names = sorted({name for run in runs if not run["excluded"] for name in run["answered_by"]})
    if names != [results["model"]["id"]]:
        # An unknown spelling is accepted as the model's own, so the owner must be able to see it.
        lines += ["", f"The provider named the answering model: {', '.join(names) or 'not at all'} (asked for {results['model']['id']})."]
    return "\n".join(lines)


def log_rows(results: dict[str, Any]) -> list[str]:
    settings = results["settings"]
    rows = []
    for comparison in comparisons(results):
        arm, baseline = (arm_totals(results["runs"], name) for name in (comparison.arm, comparison.baseline))
        commit = str(results["revision"]["commit"] or "unknown")[:9] + (" (changed)" if results["revision"]["changed"] else "")
        cells = [
            results["finished_at"][:10],
            f"{settings['model']} (`{results['model']['id']}`)",
            settings["mode"],
            f"{comparison.arm} / {comparison.baseline}",
            f"{len(settings['tasks'])} x {settings['rounds']}",
            f"{comparison.wins} / {comparison.losses} / {comparison.ties}",
            f"{comparison.p:.3f}",
            f"{arm['hard_failures']} / {baseline['hard_failures']}",
            f"{arm['met']}/{arm['expected']} / {baseline['met']}/{baseline['expected']}",
            f"{arm['calls']:g} / {baseline['calls']:g}",
            f"{_kilo(arm['tokens'])} / {_kilo(baseline['tokens'])}",
            commit,
            comparison.sentence(),
        ]
        rows.append("| " + " | ".join(cell.replace("|", "\\|") for cell in cells) + " |")
    return rows


def append_log(results: dict[str, Any], path: Path = LOG) -> list[str]:
    """Add the result to the committed log; a row that is there already is not added twice."""
    text = path.read_text(encoding="utf-8")
    new = [row for row in log_rows(results) if row not in text]
    if new:
        path.write_text(text.rstrip("\n") + "\n" + "\n".join(new) + "\n", encoding="utf-8", newline="\n")
    return new
