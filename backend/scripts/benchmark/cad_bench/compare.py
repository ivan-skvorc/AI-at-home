"""Compare two arms pair by pair, and say what the count of wins allows to say.

A pair is one task in one round, run by both arms. The better run is the first
that differs in this order: it did not fail hard, it met more of the task's
expectations, more of cadkit's checks passed, it took fewer model calls. Calls
decide between two texts only: each language has its own pages for the model to
read first, so between two languages they say how long those are. A pair with an
excluded or missing run is left out, on both sides.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from math import comb
from statistics import median
from typing import Any

#: Fewer decided pairs than this are too few tasks to speak for a model, whatever their p-value.
MIN_DECIDED = 8
#: The chance of so many wins from a coin toss at which a difference counts as shown.
SHOWN_BELOW = 0.1

Run = Mapping[str, Any]


def sign_test(wins: int, losses: int) -> float:
    """The exact one-sided p-value: the chance that a coin gives at least ``wins`` of ``wins + losses``."""
    decided = wins + losses
    return sum(comb(decided, k) for k in range(wins, decided + 1)) / 2**decided


def better(arm: Run, baseline: Run, by_calls: bool = True) -> tuple[int, str]:
    """1 when ``arm``'s run is the better one, -1 when ``baseline``'s is, 0 for a tie, and what decided it."""
    for reason, a, b in (
        ("hard failure", not arm["hard_failure"], not baseline["hard_failure"]),
        ("expectations met", arm["met"], baseline["met"]),
        ("checks passed", arm["passed"], baseline["passed"]),
    ):
        if a != b:
            return (1 if a > b else -1), reason
    # Two runs that failed alike: the one that gave up sooner is not the better one.
    if by_calls and not arm["hard_failure"] and arm["calls"] != baseline["calls"]:
        return (1 if arm["calls"] < baseline["calls"] else -1), "calls"
    return 0, "no difference"


@dataclass
class Comparison:
    arm: str
    baseline: str
    #: Whether fewer model calls decide a pair that is equal otherwise.
    by_calls: bool = True
    pairs: list[dict[str, Any]] = field(default_factory=list)
    #: Pairs of the plan without two measured runs.
    left_out: int = 0
    #: Hard failures inside the compared pairs, the arm's and the baseline's.
    hard_failures: tuple[int, int] = (0, 0)

    @property
    def wins(self) -> int:
        return sum(pair["result"] > 0 for pair in self.pairs)

    @property
    def losses(self) -> int:
        return sum(pair["result"] < 0 for pair in self.pairs)

    @property
    def ties(self) -> int:
        return sum(pair["result"] == 0 for pair in self.pairs)

    @property
    def p(self) -> float:
        return sign_test(self.wins, self.losses)

    def sentence(self) -> str:
        """What the result allows to say, in one sentence; it never says more."""
        decided = self.wins + self.losses
        if decided < MIN_DECIDED:
            return f"The result is too small to say which is better: {decided} of {len(self.pairs)} pairs were decided, and it takes {MIN_DECIDED}."
        failed, baseline_failed = self.hard_failures
        for name, other, wins, losses, own, theirs in (
            (self.arm, self.baseline, self.wins, self.losses, failed, baseline_failed),
            (self.baseline, self.arm, self.losses, self.wins, baseline_failed, failed),
        ):
            p = sign_test(wins, losses)
            if p <= SHOWN_BELOW and own > theirs:
                return f"{name} won {wins} of {decided} decided pairs (p = {p:.3f}) but failed hard more often ({own} against {theirs}), so it is not shown to be better than {other}."
            if p <= SHOWN_BELOW:
                return f"{name} is better than {other} on these tasks: it won {wins} of {decided} decided pairs, and chance alone gives that many with p = {p:.3f}."
        return f"No difference is shown: {self.arm} won {self.wins} of {decided} decided pairs, and chance alone gives that many with p = {self.p:.3f}."


def compare(runs: Sequence[Run], arm: str, baseline: str, by_calls: bool = True) -> Comparison:
    by_key = {(run["task"], run["round"], run["arm"]): run for run in runs}
    result = Comparison(arm, baseline, by_calls)
    hard = [0, 0]
    for task, round_ in dict.fromkeys((run["task"], run["round"]) for run in runs):
        pair = [by_key.get((task, round_, name)) for name in (arm, baseline)]
        if any(run is None or run["excluded"] for run in pair):
            result.left_out += 1
            continue
        outcome, reason = better(*pair, by_calls)
        hard = [count + bool(run["hard_failure"]) for count, run in zip(hard, pair)]
        result.pairs.append({"task": task, "round": round_, "result": outcome, "reason": reason})
    result.hard_failures = (hard[0], hard[1])
    return result


def arm_totals(runs: Sequence[Run], arm: str) -> dict[str, Any]:
    """One arm's measured runs added up; medians, because one stuck run would carry a mean."""
    measured = [run for run in runs if run["arm"] == arm and not run["excluded"]]

    def middle(key: str) -> float:
        return median(run[key] for run in measured) if measured else 0

    return {
        "runs": len(measured),
        "hard_failures": sum(bool(run["hard_failure"]) for run in measured),
        "met": sum(run["met"] for run in measured),
        "expected": sum(run["expected"] for run in measured),
        "passed": sum(run["passed"] for run in measured),
        "checks": sum(run["checked"] for run in measured),
        "calls": middle("calls"),
        "tool_calls": middle("tool_calls"),
        "tokens": middle("total_tokens"),
        "seconds": middle("seconds"),
    }
