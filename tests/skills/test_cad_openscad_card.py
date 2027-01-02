"""references/openscad.md teaches the language, the template and the parse step the cad-modeling skill relies on.

A model with a 32K window reads the page on demand and copies its template, so the template must keep cadkit's
bodies convention, its assert() and echo() must name the sizes it defines, and the language card, the parse command
and the lettering rules must say what the image's OpenSCAD does. These tests read the page as text, run offline with the
standard library and pytest, and import nothing from cadkit (test_cad_modeling.py ties the convention to cadkit).
"""

from __future__ import annotations

import re
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
SKILL = REPO_ROOT / "skills" / "public" / "cad-modeling"
PAGE = (SKILL / "references" / "openscad.md").read_text(encoding="utf-8-sig")
FLAT = " ".join(PAGE.split())
BLOCKS = re.findall(r"```openscad\n(.*?)```", PAGE, flags=re.DOTALL)


def _section(heading: str) -> str:
    match = re.search(rf"^## {re.escape(heading)}\n(.*?)(?=^## |\Z)", PAGE, flags=re.DOTALL | re.MULTILINE)
    assert match, f"no section {heading!r}"
    return " ".join(match.group(1).split())


def _template() -> str:
    assert len(BLOCKS) == 1, "SKILL.md holds the other openscad block; test_cad_modeling counts exactly two"
    return BLOCKS[0]


def _bodies(block: str) -> list[str]:
    code = re.sub(r"//[^\n]*", "", re.sub(r"/\*.*?\*/", "", block, flags=re.DOTALL))
    line = re.search(r"^\s*BODIES\s*=\s*\[([^\]\n]*)\]\s*;", code, flags=re.MULTILINE)
    assert line, "BODIES must be one line of quoted names"
    return re.findall(r'"([^"]+)"', line.group(1))


# ---------------------------------------------------------------- the template


def test_the_template_keeps_the_bodies_convention():
    block = _template()
    assert re.search(r'^part = "all";', block, flags=re.MULTILINE)
    assert re.search(r'^layout = "assembled";', block, flags=re.MULTILINE)
    bodies = _bodies(block)
    assert bodies and len(set(bodies)) == len(bodies)
    assert all(re.fullmatch(r"[A-Za-z0-9_-]+", name) for name in bodies)
    for name in bodies:
        assert re.search(rf'^if \(part == "{name}"\s*\|\| part == "all"\) place\("{name}"\)\s*{name}\(\);', block, flags=re.MULTILINE), name
        assert re.search(rf"^module {name}\(\)", block, flags=re.MULTILINE), name
    assert set(re.findall(r'part == "([^"]+)"', block)) - {"all"} == set(bodies)
    assert set(re.findall(r'name == "([^"]+)"', block)) <= set(bodies)


def test_the_template_asserts_a_relation_and_echoes_a_size_it_defines():
    block = _template()
    assigned = set(re.findall(r"^(\w+)\s*=", block, flags=re.MULTILINE)) | set(re.findall(r";\s*(\w+)\s*=", block))
    condition, message = re.search(r'^assert\((.+?), "([^"]+)"\);', block, flags=re.MULTILINE).groups()
    names = set(re.findall(r"[A-Za-z_]\w*", condition))
    assert len(names) >= 2 and names <= assigned, condition
    echoed = re.search(r"^echo\((\w+) = (\w+)\);", block, flags=re.MULTILINE).groups()
    assert echoed[0] == echoed[1] and echoed[0] in assigned
    # The page quotes the line OpenSCAD prints for that very assert.
    assert f"ERROR: Assertion '({condition})' failed: \"{message}\"" in FLAT


# ---------------------------------------------------------------- the language card


def test_the_language_card_names_the_python_habits_that_fail():
    card = _section("OpenSCAD is not Python")
    for phrase in [
        "+=",
        "return",
        "while",
        "break",
        "continue",
        "let(",
        "? y : 0",
        "[for (i = [0 : n - 1])",
        "[0 : 3]` is 0, 1, 2, 3",
        "`d1` is the bottom",
        "keeps its first child",
        "x >= 0",
        "Ignoring unknown function 'cube'",
        "Ignoring unknown module 'while'",
        "Can't call function on undefined",
        "was assigned on line N but was overwritten",
        "one short comment per variable or module",
    ]:
        assert phrase in card, phrase


def test_the_centring_rule_gives_the_positions_the_card_states():
    card = _section("OpenSCAD is not Python")
    assert "(i - (n - 1) / 2) * pitch" in card
    n, pitch, listed = re.search(r"(\d+) at (\d+) mm are at ([-\d, ]+)\.", card).groups()
    positions = [(i - (int(n) - 1) / 2) * int(pitch) for i in range(int(n))]
    assert positions == [float(v) for v in listed.split(",")]
    assert sum(positions) == 0


def test_the_mirror_example_lands_where_the_card_says():
    card = _section("OpenSCAD is not Python")
    lo, hi, new_lo, new_hi = (float(v) for v in re.search(r"x ([\d.]+)\.\.([\d.]+) lands at (-[\d.]+)\.\.(-[\d.]+)", card).groups())
    assert (new_lo, new_hi) == (-hi, -lo)


# ---------------------------------------------------------------- parse before you render


def test_the_parse_step_gives_a_command_that_reads_the_lines_not_the_exit_code():
    section = _section("Parse before you render")
    command = "openscad -o /tmp/parse.csg /mnt/user-data/workspace/<design>/model.scad 2>&1 | grep -E '^(ERROR|WARNING|DEPRECATED)' || echo clean"
    assert command in section
    assert "exit 0" in section and "read the lines, not the exit code" in section
    # An STL render that left a shape out exits 0 as well; only cadkit turns its ERROR line into a failure.
    assert "only in the render, where `openscad` exits 0 too: read its lines" in " ".join(section.split())
    assert "-D 'layout=\"print\"'" in section
    # render runs the parse pass itself since roadmap item 78, so SKILL.md no longer sends the model here first.
    assert "`render` runs it first and stops on an error" in " ".join(section.split())
    assert "Parse it before every render" not in " ".join((SKILL / "SKILL.md").read_text(encoding="utf-8-sig").split())


# ---------------------------------------------------------------- lettering


def _mm(pattern: str) -> float:
    return float(re.search(pattern, FLAT).group(1))


def test_lettering_rules_are_stroke_widths_that_fit_the_fdm_page():
    raised_stroke = _mm(r"raised strokes at least two nozzle widths, ([\d.]+) mm")
    cut_stroke = _mm(r"cut strokes at least ([\d.]+) mm")
    bold_ratio = _mm(r"Bold strokes are about ([\d.]+) × `size`")
    raised_tall = _mm(r"Raised letters at least ([\d.]+) mm tall")
    cut_tall = _mm(r"cut ones ([\d.]+) mm")
    # Two nozzle widths is fdm.md's thinnest wall; a groove prints narrower than drawn, so a cut stroke is no thinner.
    assert f"Walls at least two nozzle widths, {raised_stroke:g} mm" in " ".join((SKILL / "references" / "fdm.md").read_text(encoding="utf-8-sig").split())
    assert cut_stroke >= raised_stroke
    # A bold font at the smallest size the page allows meets its own stroke rules.
    assert bold_ratio * raised_tall >= raised_stroke and bold_ratio * cut_tall >= cut_stroke
    assert cut_tall > raised_tall
    assert "mirror([1, 0, 0])" in FLAT and "bed is cut, not raised" in FLAT


def test_a_users_size_carries_its_range_and_an_assert_that_holds_it():
    """A range in the Customizer's form on the variable's line, and an assert at its bounds; a count also whole."""
    block = _template()
    ranged = re.findall(r"^(\w+) = ([\d.]+);\s*// \[([\d.]+):([\d.]+):([\d.]+)\]", block, flags=re.MULTILINE)
    assert len(ranged) >= 2
    asserts = re.findall(r"^assert\((.+?), \"", block, flags=re.MULTILINE)
    for name, value, least, step, most in ranged:
        assert float(least) <= float(value) <= float(most) and float(step) > 0, name
        held = [a for a in asserts if f"{name} >= {least}" in a and f"{name} <= {most}" in a]
        assert held, f"no assert holds {name} in [{least}, {most}]"
        if step == "1" and float(least) >= 1:
            # A count: n = 0 draws nothing at all, n = 2.5 an off-centre row.
            assert f"{name} == floor({name})" in held[0], name
    assert "With `n = 0`, `[0 : n - 1]` is empty, so the feature is gone and nothing warns; `n = 2.5` gives a row off centre" in FLAT
    assert "A body named `ref_<name>` stands for a real object the part must fit" in FLAT


def test_the_page_stays_small_enough_for_a_small_window():
    # 8.5 KB since the parameter ranges, the count rule and the reference bodies (FORK.md §61); it loads at Step 2 only.
    assert len(PAGE.encode("utf-8")) < 8500
