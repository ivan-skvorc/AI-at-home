"""Grade a design from the files cadkit wrote into its newest version folder.

No model judges anything. ``Files`` holds what the version folder has, parsed
(None for a file that is missing or unreadable), and the task's ``expect`` says
what a right part measures:

- ``bodies``: name to ``size_mm`` (any order of the three: a part turned by 90
  degrees is the same part), ``volume_mm3`` and ``through_holes``. The volume and
  the hole count are what tells a full part from a block of the right size. A
  single body may have any name.
- ``gaps``: the smallest gap between two bodies as assembled, as a range.
- ``captive``: pairs ``[inner, outer]`` that must print one inside the other.
- ``max_print_problems``: print problems cadkit may leave open.

The files are written by the graded run, so nothing in them is trusted: a value
of the wrong type fails its expectation, it never raises.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any

SIZE_TOLERANCE_MM = 0.5
#: Room for round shapes drawn with 48 segments (0.3%), for the bed chamfers a task allows
#: (0.8% on the grille's slots) and for the two ways a loft joins a square to a circle
#: (0.6% either side on the adapter). A missing pocket, flat, gusset or fillet is worth more.
VOLUME_TOLERANCE = 0.01
#: A body with this prefix stands for a real object and is not made (cadkit's rule).
REFERENCE_PREFIX = "ref_"

#: The files the grader reads, relative to the version folder. ``print`` writes beside
#: the print layout, or into the version itself when the model has none.
REPORT, SPEC, CHECK, PRINT, PRINT_PLAIN = "report.json", "spec.json", "check.json", "print/print.json", "print.json"
GRADED_FILES = (REPORT, SPEC, CHECK, PRINT, PRINT_PLAIN)

#: Only a run that asked for a slice gets the slicer's warnings, so they are not counted:
#: they would mark down the run that checked more.
SLICER_PROBLEM = "slicer says:"

Files = Mapping[str, Any]


@dataclass
class Grade:
    """``unusable`` says why there is no part to measure, None when there is one."""

    unusable: str | None = None
    expectations: list[dict[str, Any]] = field(default_factory=list)
    checks: list[dict[str, Any]] = field(default_factory=list)

    @property
    def met(self) -> int:
        return sum(item["ok"] for item in self.expectations)

    @property
    def passed(self) -> int:
        return sum(item["ok"] for item in self.checks)


def _mapping(value: Any) -> Mapping[str, Any]:
    return value if isinstance(value, Mapping) else {}


def _list(value: Any) -> list[Any]:
    return value if isinstance(value, list) else []


def _number(value: Any) -> float | None:
    return float(value) if isinstance(value, int | float) and not isinstance(value, bool) else None


def _item(name: str, ok: bool, detail: str) -> dict[str, Any]:
    return {"name": name, "ok": bool(ok), "detail": detail}


def _size(info: Mapping[str, Any]) -> list[float] | None:
    size = [_number(value) for value in _list(info.get("size_mm"))]
    return sorted(size) if len(size) == 3 and None not in size else None


def _body_expectations(name: str, want: Mapping[str, Any], info: Mapping[str, Any]) -> list[dict[str, Any]]:
    size, wanted = _size(info), sorted(want["size_mm"])
    volume, wanted_volume = _number(info.get("volume_mm3")), want["volume_mm3"]
    closed = info.get("watertight") is True and volume is not None
    holes = info.get("through_holes")
    return [
        _item(f"{name}: size", size is not None and all(abs(a - b) <= SIZE_TOLERANCE_MM for a, b in zip(size, wanted)), f"{info.get('size_mm')} mm, want {want['size_mm']}"),
        _item(f"{name}: closed solid in one piece", closed and info.get("shells") == 1, f"closed {closed}, {info.get('shells')} shells"),
        _item(f"{name}: volume", volume is not None and abs(volume - wanted_volume) <= wanted_volume * VOLUME_TOLERANCE, f"{volume} mm3, want {wanted_volume}"),
        _item(f"{name}: through holes", holes == want["through_holes"] and not isinstance(holes, bool), f"{holes}, want {want['through_holes']}"),
    ]


def _gap(report: Mapping[str, Any], pair: list[str]) -> float | None:
    for gap in _list(_mapping(report.get("assembled")).get("gaps")):
        if sorted(map(str, _list(_mapping(gap).get("pair")))) == sorted(pair):
            return _number(gap.get("min_gap_mm"))
    return None


def grade(files: Files, expect: Mapping[str, Any]) -> Grade:
    report = _mapping(files.get(REPORT))
    bodies = {name: _mapping(info) for name, info in _mapping(report.get("bodies")).items() if not str(name).startswith(REFERENCE_PREFIX)}
    result = Grade()
    # An unusable version still goes through every expectation, so both arms count out of the same total.
    if not report:
        result.unusable = "no readable report.json"
    elif not any("size_mm" in info for info in bodies.values()):
        result.unusable = "no body rendered"

    wanted: Mapping[str, Any] = expect["bodies"]
    printed = _mapping(files.get(PRINT) or files.get(PRINT_PLAIN))
    names_right = len(bodies) == 1 if len(wanted) == 1 else set(bodies) == set(wanted)
    result.expectations.append(_item("bodies", names_right, f"{sorted(bodies)}, want {'one body' if len(wanted) == 1 else sorted(wanted)}"))
    for name, want in wanted.items():
        # A single body may have any name; one of several is found by the name the task gave it.
        info = next(iter(bodies.values())) if len(wanted) == 1 and len(bodies) == 1 else bodies.get(name, {})
        result.expectations += _body_expectations(name, want, info)
    for gap in expect.get("gaps", []):
        found = _gap(report, gap["pair"])
        result.expectations.append(_item(f"gap {' / '.join(gap['pair'])}", found is not None and gap["min_mm"] <= found <= gap["max_mm"], f"{found} mm, want {gap['min_mm']} to {gap['max_mm']}"))
    for inner, outer in expect.get("captive", []):
        lines = [line for line in _list(printed.get("captive")) if isinstance(line, str)]
        result.expectations.append(_item(f"{inner} prints inside {outer}", any(line.startswith(f"{inner} lies inside {outer}'s outline") for line in lines), "; ".join(lines) or "nothing prints in place"))

    result.checks = _checks(files, printed, multi=len(wanted) > 1, max_problems=expect["max_print_problems"])
    return result


def _checks(files: Files, printed: Mapping[str, Any], *, multi: bool, max_problems: int) -> list[dict[str, Any]]:
    """cadkit's own verdicts, read from what each command wrote. A check that never ran did not pass."""
    spec = _mapping(files.get(SPEC))
    asked, failed = _list(spec.get("results")), _list(spec.get("failed"))
    checks = [_item("spec", bool(asked) and not failed and all(_mapping(row).get("passed") is True for row in asked), f"{len(asked)} requirements, failed: {failed}" if spec else "not run")]
    if multi:
        poses = _mapping(files.get(CHECK))
        floating = sorted({str(name) for row in _list(poses.get("results")) for name in _list(_mapping(row).get("floating"))})
        checks.append(_item("poses", poses.get("clashes") == 0 and not isinstance(poses.get("clashes"), bool) and not floating, f"{poses.get('clashes')} clashes, floating: {floating}" if poses else "not run"))
    waived = _mapping(printed.get("waived"))
    problems = [problem for problem in map(str, _list(printed.get("problems"))) if problem not in waived and not problem.startswith(SLICER_PROBLEM)]
    checks.append(_item("print", isinstance(printed.get("problems"), list) and len(problems) <= max_problems, "; ".join(problems) or "no problem" if printed else "not run"))
    return checks
