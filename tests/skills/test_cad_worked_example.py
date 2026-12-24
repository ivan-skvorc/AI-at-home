"""The cad-modeling worked example, the CadQuery page and the SolidCraft page run as written.

references/example.md quotes a model, its poses, the cadkit commands and the
lines cadkit prints, then a round part (a knob) with its spec.json and the
spec lines it gets, then a tray whose edges are rounded in 2D and the line its
render prints; references/cadquery.md quotes the same box and lid as a
CadQuery design with the lines its cycle prints, then a CadQuery template that
rebuilds the OpenSCAD example's lid. A page whose model no longer renders, or that
quotes a line cadkit no longer prints, teaches the model a wrong answer to
expect. The offline tests read the pages and cadkit's source; the end-to-end
group renders the example and needs openscad, trimesh and manifold3d (and
cadquery for the STEP), so Skill Review CI skips it the way it skips
test_cadkit.py's. docker/sandbox-cad/smoke.sh renders the example and the tray
in the image.
"""

from __future__ import annotations

import argparse
import ast
import importlib.util
import json
import math
import os
import re
import shlex
import shutil
import subprocess
import sys
from pathlib import Path
from unittest import mock

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
SKILL = REPO_ROOT / "skills" / "public" / "cad-modeling"
CADKIT = SKILL / "scripts" / "cadkit.py"
EXAMPLE = SKILL / "references" / "example.md"
CADQUERY = SKILL / "references" / "cadquery.md"
SOLIDCRAFT = SKILL / "references" / "solidcraft.md"
WORKSPACE = "/mnt/user-data/workspace/box"
DESIGN = "/mnt/user-data/outputs/box"


def _load():
    spec = importlib.util.spec_from_file_location("cadkit_for_worked_example", CADKIT)
    module = importlib.util.module_from_spec(spec)
    # A scripts/__pycache__ would land in the committed skill tree, which the skill review scans.
    previous = sys.dont_write_bytecode
    sys.dont_write_bytecode = True
    try:
        spec.loader.exec_module(module)
    finally:
        sys.dont_write_bytecode = previous
    return module


cadkit = _load()


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8-sig")


def _blocks(path: Path, language: str) -> list[str]:
    return re.findall(rf"```{language}\n(.*?)```", _read(path), flags=re.DOTALL)


#: Where example.md's round part and its rounded tray start: the box's lines come first, then the knob's, then the tray's.
ROUND = "## A round part"
TRAY = "## Round edges"


def _quoted_lines(path: Path, part: str | None = None) -> list[str]:
    """The lines a page quotes as cadkit's output: every line of its text blocks, or those of example.md's box, knob or tray."""
    text = _read(path)
    if part is not None:
        box, rest = text.split(ROUND, 1)
        knob, tray = rest.split(TRAY, 1)
        text = {"box": box, "knob": knob, "tray": tray}[part]
    blocks = re.findall(r"```text\n(.*?)```", text, flags=re.DOTALL)
    return [line.rstrip() for block in blocks for line in block.splitlines() if line.strip()]


def _cadkit_commands(path: Path) -> list[list[str]]:
    """The arguments of each cadkit command in a page's bash blocks."""
    lines = [line for block in _blocks(path, "bash") for line in block.splitlines() if "cadkit.py " in line]
    return [shlex.split(line.split("cadkit.py", 1)[1]) for line in lines]


def _source_fragments() -> set[str]:
    """The literal text of every string in cadkit.py, f-strings split at their fields."""
    tree = ast.parse(_read(CADKIT))
    texts = {node.value.strip() for node in ast.walk(tree) if isinstance(node, ast.Constant) and isinstance(node.value, str)}
    return {text for text in texts if len(text) >= 5 and re.search("[A-Za-z]", text)}


def _parser():
    """cadkit's argparse tree, caught at parse_args as test_cad_modeling.py does."""

    class Captured(Exception):
        pass

    def capture(self, *args, **kwargs):
        raise Captured(self)

    with mock.patch.object(argparse.ArgumentParser, "parse_args", capture):
        try:
            cadkit.main([])
        except Captured as caught:
            return caught.args[0]
    raise AssertionError("cadkit.main did not build its parser")


PARSER = _parser()


# ---------------------------------------------------------------- offline


def test_the_example_holds_one_model_one_poses_file_and_the_loop_on_absolute_paths():
    model, _knob, _tray = _blocks(EXAMPLE, "openscad")
    poses, _spec = _blocks(EXAMPLE, "json")
    bodies = cadkit._bodies_of(model, None)
    assert bodies == ["box", "lid"]
    assert set(re.findall(r'part == "([^"]+)"', model)) - {"all"} == set(bodies)
    assert re.search(r'^part = "all";', model, flags=re.MULTILINE) and re.search(r'^layout = "assembled";', model, flags=re.MULTILINE)
    assert "module place(name)" in model and "$fn = " in model and "assert(" in model and "echo(" in model
    data = json.loads(poses)
    assert [pose["name"] for pose in data["poses"]] == ["seated", "lid lifts out"]
    commands = _cadkit_commands(EXAMPLE)
    assert [argv[0] for argv in commands] == ["render", "check", "print"]
    for argv in commands:
        args = PARSER.parse_args(argv)
        for value in (getattr(args, "model", None), getattr(args, "design", None), getattr(args, "path", None), getattr(args, "poses", None)):
            assert value is None or value.startswith((WORKSPACE, DESIGN)), argv
    cycle, compare = _cadkit_commands(CADQUERY)
    args = PARSER.parse_args(cycle)
    assert (args.command, args.model, args.design) == ("cycle", f"{WORKSPACE}/model.py", DESIGN)
    args = PARSER.parse_args(compare)
    assert (args.a, args.b) == (f"{DESIGN}/v1/lid.stl", f"{DESIGN}/v1/lid-cq.step")


def test_the_poses_are_ones_cadkit_accepts(tmp_path):
    path = tmp_path / "poses.json"
    path.write_text(_blocks(EXAMPLE, "json")[0])
    poses = cadkit._read_poses(path, ["box", "lid"])
    assert poses["poses"][1]["sweep"]["steps"] == 11


def test_the_round_example_is_turned_and_its_spec_counts_its_holes(tmp_path):
    """Every example a box taught a model to build round flanges as boxes; one round example fixed it (FORK.md §61)."""
    knob = _blocks(EXAMPLE, "openscad")[1]
    assert cadkit._bodies_of(knob, None) == ["knob"]
    assert "rotate_extrude()" in knob and "cylinder(" in knob and "cube(" not in knob
    # Its sizes carry their ranges and its count is held whole, as openscad.md teaches.
    assert re.search(r"^flutes = \d+;\s*// \[\d+:1:\d+\]", knob, flags=re.MULTILINE) and "flutes == floor(flutes)" in knob
    path = tmp_path / "spec.json"
    path.write_text(_blocks(EXAMPLE, "json")[1])
    items = cadkit._read_spec(path)
    assert {key for item in items for key in item} >= {"through_holes", "holes", "at", "exact"}


def test_the_tray_rounds_its_corners_in_2d_and_insets_the_same_outline():
    """No page showed a round edge, which steered every model to boxy parts (docs/cad-parity-fixes.md E6)."""
    tray = _blocks(EXAMPLE, "openscad")[2]
    assert cadkit._bodies_of(tray, None) == ["tray"]
    # Rounded in 2D, then extruded: the outline keeps its drawn size, the bed edges get no fillet as fdm.md asks, and the
    # same outline moved in by the wall cuts an even pocket. No 3D rounding, which is slow on CGAL, and no box.
    assert "offset(r = r) offset(delta = -r)" in tray and "offset(delta = -inset)" in tray and "linear_extrude(" in tray
    assert not re.search(r"\b(minkowski|hull|cube)\s*\(", tray)
    assert re.search(r"^r = \d+;\s*// \[\d+:1:\d+\]", tray, flags=re.MULTILINE) and "r > wall" in tray
    card = " ".join(_read(SKILL / "references" / "openscad.md").split())
    assert "`offset(r = r) offset(delta = -r)`" in card and "(`example.md`, the tray)" in card
    # The opening rounds only the outer corners: an L's inside corner, where a fillet matters most, stays sharp.
    assert "rounds an outline's outer corners" in card


@pytest.mark.parametrize("page", [EXAMPLE, CADQUERY, SOLIDCRAFT], ids=lambda path: path.name)
def test_every_line_a_page_quotes_as_cadkit_output_has_words_cadkit_prints(page):
    fragments = _source_fragments()
    lines = _quoted_lines(page)
    assert lines
    for line in lines:
        assert any(fragment in line for fragment in fragments), f"{page.name} quotes a line with no words from cadkit.py: {line}"


def test_the_cadquery_page_stays_small_and_its_template_writes_the_editable_step():
    # 3.5 KiB held the editable-STEP template alone; the CadQuery design's contract and worked example (roadmap
    # item 80) take the rest. Only a CadQuery design run, or an OpenSCAD delivery with an editable STEP, reads it.
    assert CADQUERY.stat().st_size <= 7 * 1024
    _, template = _blocks(CADQUERY, "python")
    compile(template, "cadquery.md", "exec")
    assert f'OUT = "{DESIGN}/v1/lid-cq.step"' in template and "cq.exporters.export(" in template and "isValid()" in template


def test_the_cadquery_design_follows_the_contract_cadkit_reads():
    model, _ = _blocks(CADQUERY, "python")
    assert cadkit._bodies_of(model, None, python=True) == ["box", "lid"]
    # Every size takes a -D, and part and layout are set as cadkit sets them.
    sizes = re.findall(r"^([a-z_]+) = ", model, flags=re.MULTILINE)
    assert {"part", "layout", "wall", "slip", "seat"} <= set(sizes)
    cadkit._cq_source(model, ['part="lid"', 'layout="print"', *(f"{name}=1" for name in sizes if name not in ("part", "layout"))], "model.py")
    assert "def build(name):" in model and 'layout == "print"' in model and "export" not in model and "show_object" not in model


def _solidcraft_commands() -> list[list[dict]]:
    """solidcraft.md's three command files: the box and lid, the change, and the shapes."""
    return [json.loads(block)["commands"] for block in _blocks(SOLIDCRAFT, "json")]


def test_the_solidcraft_page_s_command_files_follow_the_convention_it_teaches():
    # It stands in for openscad.md and example.md on a SolidCraft design, so it stays under either.
    assert SOLIDCRAFT.stat().st_size <= 9 * 1024
    files = _solidcraft_commands()
    assert len(files) == 3
    for commands in files:
        for item in commands:
            assert set(item) == {"command", "params"}, item
            # Every feature is named, so a later change can find it; sketch steps draw into the sketch named above them.
            if item["command"].startswith("solid.") or item["command"] == "sketch.create":
                assert re.fullmatch(r"[A-Za-z]\w*", item["params"]["name"]), item
    build = files[0]
    sizes = [item["params"]["name"] for item in build if item["command"] == "parameters.add"]
    assert [item["command"] for item in build[: len(sizes)]] == ["parameters.add"] * len(sizes)
    assert [item["params"]["body"] for item in build if item["command"] == "body.print_face"] == ["box", "lid"]
    # Both commands of the page stop on a misspelled key, and the second changes the design in place.
    runs = [line for line in "\n".join(_blocks(SOLIDCRAFT, "bash")).splitlines() if line.startswith("solidcraft-cli run ")]
    assert len(runs) == 2 and all("--param-check strict" in line and f"--save {WORKSPACE}/model.json" in line for line in runs)
    assert f"--in {WORKSPACE}/model.json" in runs[1]


# ---------------------------------------------------------------- end to end

# The same condition and reason as test_cadkit.py's needs_cad, so CI skips both groups alike.
E2E_MISSING = [name for name in ("trimesh", "manifold3d") if importlib.util.find_spec(name) is None] + ([] if shutil.which("openscad") else ["openscad"])
needs_cad = pytest.mark.skipif(bool(E2E_MISSING), reason=f"end to end needs {', '.join(E2E_MISSING)} (the CAD sandbox image has them)")


def _run(capsys, *argv) -> tuple[int, str]:
    code = cadkit.main([str(arg) for arg in argv])
    out, err = capsys.readouterr()
    return code, out + err


def _normal(text: str, tmp_path: Path) -> str:
    """Output as the page writes it: the page's paths, and a render time that varies."""
    text = text.replace(str(tmp_path / "workspace" / "box"), WORKSPACE).replace(str(tmp_path / "outputs" / "box"), DESIGN)
    return re.sub(r"rendered in [\d.]+ s", "rendered in T s", text)


def _example(tmp_path: Path) -> tuple[Path, Path, Path]:
    work = tmp_path / "workspace" / "box"
    work.mkdir(parents=True)
    (work / "model.scad").write_text(_blocks(EXAMPLE, "openscad")[0])
    (work / "poses.json").write_text(_blocks(EXAMPLE, "json")[0])
    return work / "model.scad", work / "poses.json", tmp_path / "outputs" / "box"


@needs_cad
def test_the_example_renders_checks_and_breaks_as_the_page_says(tmp_path, capsys):
    model, poses, design = _example(tmp_path)
    outputs = []
    # Right: the page's three commands, each exit 0.
    code, out = _run(capsys, "render", model, "--design", design, "--print-layout")
    assert code == 0, out
    report = json.loads((design / "v1" / "report.json").read_text())
    for name in ("box", "lid"):
        assert report["bodies"][name]["watertight"] and report["bodies"][name]["shells"] == 1, name
    assert report["assembled"]["clashes"] == [] and report["echo"]
    outputs.append(out)
    code, out = _run(capsys, "check", design, "--poses", poses, "--clearance", "0.2")
    assert code == 0 and "PASS: no overlap in any state" in out, out
    outputs.append(out)
    code, out = _run(capsys, "print", design)
    assert code == 0, out
    outputs.append(out)
    # Broken, in the page's order: the lid drawn into the rim, the lip short of the plate, an assert.
    code, out = _run(capsys, "render", model, "--design", design, "-D", "seat=-0.5")
    assert code == 1 and "CLASH as modelled: box / lid" in out, out
    outputs.append(out)
    code, out = _run(capsys, "check", design, "--poses", poses, "--clearance", "0.2")
    assert code == 1, out
    outputs.append(out)
    code, out = _run(capsys, "render", model, "--design", design, "-D", "join=-0.1")
    assert code == 0 and "2 separate shells" in out, out
    outputs.append(out)
    versions = sorted(p.name for p in design.iterdir())
    code, out = _run(capsys, "render", model, "--design", design, "-D", "slip=-0.3")
    # The parse pass stops it before a version folder exists (roadmap item 78).
    assert code == 2 and "Assertion '(slip > 0)' failed" in out and sorted(p.name for p in design.iterdir()) == versions, out
    outputs.append(out)
    answers = _normal("\n".join(outputs), tmp_path)
    for line in _quoted_lines(EXAMPLE, "box"):
        assert _normal(line, tmp_path) in answers, f"example.md quotes a line cadkit did not print: {line}"


@needs_cad
def test_the_round_example_renders_and_spec_catches_the_bore_through_the_top(tmp_path, capsys):
    work = tmp_path / "workspace" / "knob"
    work.mkdir(parents=True)
    (work / "model.scad").write_text(_blocks(EXAMPLE, "openscad")[1])
    (work / "spec.json").write_text(_blocks(EXAMPLE, "json")[1])
    design = tmp_path / "outputs" / "knob"
    outputs = []
    for define, render_code, spec_code in (([], 0, 0), (["-D", "cap_t=-1"], 0, 1)):
        code, out = _run(capsys, "render", work / "model.scad", "--design", design, *define)
        assert code == render_code, out
        outputs.append(out)
        code, out = _run(capsys, "spec", design, "--spec", work / "spec.json")
        assert code == spec_code, out
        outputs.append(out)
    answers = "\n".join(outputs)
    for line in _quoted_lines(EXAMPLE, "knob"):
        assert line in answers, f"example.md quotes a line cadkit did not print: {line}"
    # The page's arithmetic: a 6.3 mm bore through 2 mm more takes pi d^2 t / 4.
    assert f"vol -{math.pi * 6.3**2 * 2 / 4:.1f} mm3" in answers


@needs_cad
def test_the_rounded_tray_renders_at_its_drawn_size(tmp_path, capsys):
    work = tmp_path / "workspace" / "tray"
    work.mkdir(parents=True)
    (work / "model.scad").write_text(_blocks(EXAMPLE, "openscad")[2])
    design = tmp_path / "outputs" / "tray"
    code, out = _run(capsys, "render", work / "model.scad", "--design", design)
    assert code == 0, out
    body = json.loads((design / "v1" / "report.json").read_text())["bodies"]["tray"]
    assert body["watertight"] and body["shells"] == 1, body
    # The rounding took the corners, not the length: the box is the one drawn, as the page says.
    assert body["size_mm"] == [90, 60, 25], body
    lines = _quoted_lines(EXAMPLE, "tray")
    assert lines
    for line in lines:
        assert line in out, f"example.md quotes a line cadkit did not print: {line}"


@needs_cad
def test_the_cadquery_template_writes_a_step_that_compare_passes(tmp_path, capsys):
    pytest.importorskip("cadquery")
    model, _, design = _example(tmp_path)
    code, out = _run(capsys, "render", model, "--design", design)
    assert code == 0, out
    _, template = _blocks(CADQUERY, "python")
    step = design / "v1" / "lid-cq.step"
    script = tmp_path / "lid_cq.py"
    script.write_text(template.replace(f"{DESIGN}/v1/lid-cq.step", str(step)))
    run = subprocess.run([sys.executable, str(script)], capture_output=True, text=True, timeout=300, env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"})
    assert run.returncode == 0, run.stderr
    # The template's own comment says what it prints.
    claimed = [line[2:] for line in template.splitlines() if line.startswith("# valid") or line.startswith("# bbox")]
    assert claimed and run.stdout.splitlines() == claimed
    code, out = _run(capsys, "compare", design / "v1" / "lid.stl", step)
    assert code == 0, out
    for line in _quoted_lines(CADQUERY)[CADQUERY_CYCLE_LINES:]:
        assert line.strip() in out, line


#: The lines cadquery.md quotes from its design's cycle come before the editable STEP's compare line.
CADQUERY_CYCLE_LINES = 5


@needs_cad
def test_the_cadquery_design_cycles_and_exports_as_the_page_says(tmp_path, capsys):
    pytest.importorskip("cadquery")
    work = tmp_path / "workspace" / "box"
    work.mkdir(parents=True)
    (work / "model.py").write_text(_blocks(CADQUERY, "python")[0])
    (work / "poses.json").write_text(_blocks(EXAMPLE, "json")[0])
    (cycle, _) = _cadkit_commands(CADQUERY)
    argv = [arg.replace(WORKSPACE, str(work)).replace(DESIGN, str(tmp_path / "outputs" / "box")) for arg in cycle]
    code, out = _run(capsys, *argv)
    assert code == 0 and out.splitlines()[-1].startswith("cycle v1: render 0,"), out
    quoted = _quoted_lines(CADQUERY)[:CADQUERY_CYCLE_LINES]
    assert quoted[-1] == "  PASS: prints without supports on this layout"
    for line in quoted:
        assert line in out, line
    code, out = _run(capsys, "export", tmp_path / "outputs" / "box", "--step")
    assert code == 0 and "kept the exact STEP CadQuery wrote at render: box.step, lid.step" in out, out


@pytest.mark.skipif(bool([name for name in E2E_MISSING if name != "openscad"]) or not shutil.which("solidcraft-cli"), reason="end to end needs trimesh, manifold3d and solidcraft-cli (the CAD sandbox image has them)")
def test_the_solidcraft_page_builds_changes_and_draws_its_shapes(tmp_path, capsys):
    work, design = tmp_path / "workspace" / "box", tmp_path / "outputs" / "box"
    work.mkdir(parents=True)
    (work / "poses.json").write_text(_blocks(EXAMPLE, "json")[0])
    build, change, shapes = _solidcraft_commands()
    first, second = [line for line in "\n".join(_blocks(SOLIDCRAFT, "bash")).splitlines() if line.startswith("solidcraft-cli run ")]

    def apply(line, name, commands):
        (work / name).write_text(json.dumps({"commands": commands}))
        ran = subprocess.run(shlex.split(line.replace(WORKSPACE, str(work))), capture_output=True, text=True, timeout=60)
        assert (ran.returncode, ran.stdout, ran.stderr) == (0, "", ""), ran.stderr

    apply(first, "build.json", build)
    code, out = _run(capsys, "cycle", work / "model.json", "--design", design, "--clearance", "0.2")
    assert code == 0, out
    for line in _quoted_lines(SOLIDCRAFT):
        assert line in _normal(out, tmp_path), line
    # The change keeps the fit, and the next version says what it was.
    apply(second, "change-1.json", change)
    code, out = _run(capsys, "cycle", work / "model.json", "--design", design, "--clearance", "0.2")
    assert code == 0 and "in the design: wall 2 mm -> 2.4 mm; new Cable; changed PlateCorners" in out, out
    apply(second, "change-1.json", [json.loads(re.search(r"`(\{\"command\": \"timeline.delete\".*\})`", _read(SOLIDCRAFT)).group(1))])
    code, out = _run(capsys, "render", work / "model.json", "--design", design)
    assert code == 0 and "in the design: gone Cable" in out, out

    apply(first, "build.json", shapes)
    code, out = _run(capsys, "render", work / "model.json", "--design", tmp_path / "outputs" / "shapes")
    report = json.loads((tmp_path / "outputs" / "shapes" / "v1" / "report.json").read_text())
    # The ribs are drawn inside the plate, so the render ends on their clashes; every body is one closed solid.
    assert code == 1 and list(report["bodies"]) == ["base", "rib", "rib_b", "knob"] and report["defect_warnings"] == [], out
    assert all(body["watertight"] and body["shells"] == 1 for body in report["bodies"].values())
    assert report["bodies"]["rib_b"]["min_mm"] == [-10, 17, 0] and report["bodies"]["knob"]["size_mm"] == [16, 16, 10]
