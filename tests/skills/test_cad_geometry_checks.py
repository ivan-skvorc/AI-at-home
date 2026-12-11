"""cadkit's geometry checks from roadmap item 76: each catches its defect and passes the fixed model.

A floating body, a sealed void, a hole the first layer squashes shut, a part
printed captive, a fit that rattles, a joint with no stop, bores the size of bare
hardware or off one axis, a belt loop that does not close, and where a change
landed. Poses may name the model's sizes and drive several bodies from one sweep
value. The offline group runs in Skill Review CI; the end-to-end group renders
real models and needs openscad, trimesh and manifold3d, as test_cadkit.py's does.
"""

from __future__ import annotations

import importlib.util
import json
import math
import re
import shutil
import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
SKILL = REPO_ROOT / "skills" / "public" / "cad-modeling"
CADKIT = SKILL / "scripts" / "cadkit.py"


def _load():
    spec = importlib.util.spec_from_file_location("cadkit_for_geometry_checks", CADKIT)
    module = importlib.util.module_from_spec(spec)
    previous = sys.dont_write_bytecode
    sys.dont_write_bytecode = True
    try:
        spec.loader.exec_module(module)
    finally:
        sys.dont_write_bytecode = previous
    return module


cadkit = _load()


def run(capsys, *argv) -> tuple[int, str]:
    code = cadkit.main([str(arg) for arg in argv])
    out, err = capsys.readouterr()
    return code, out + err


# ---------------------------------------------------------------- offline


def test_the_hardware_table_is_fdm_md_s():
    rows = re.findall(r"^\| (M[\d.]+) \| (.+) \|$", (SKILL / "references" / "fdm.md").read_text(), re.M)
    table = {size: tuple(float(v) for cell in cells.split(" | ") for v in cell.split(" × ")) for size, cells in rows}
    assert table == {size: tuple(float(v) for v in values) for size, values in cadkit.HARDWARE.items()}


@pytest.mark.parametrize(
    ("text", "value"),
    [("box_h", 20), ("box_h + seat", 20.2), ("-(lift + 1)", -6), ("max(wall, 3) * 2", 6), ("abs(-wall) % 3", 2), ("half", 10)],
)
def test_a_pose_value_is_arithmetic_on_the_model_s_top_level_names(text, value):
    names = cadkit._model_lines("box_h = 20;\nseat = 0.2;\nlift = 5;\nwall = 2;\nhalf = box_h / 2;\nmodule m() { box_h = 99; }\n", False, "model.scad")
    assert names["box_h"] == "20" and cadkit._arith(text, names, "poses") == pytest.approx(value)


@pytest.mark.parametrize(
    ("text", "message"),
    [("depth", "sets no top-level 'depth'"), ("gear_dist(1)", "not plain arithmetic"), ("a", "defined through itself"), ("w / 0", "divides by zero"), ("w; import os", "not plain arithmetic")],
)
def test_a_pose_value_cadkit_cannot_compute_says_to_write_the_number(text, message):
    with pytest.raises(cadkit.Unusable, match=re.escape(message)):
        cadkit._arith(text, {"a": "a + 1", "w": "2"}, "poses")


def test_names_resolve_in_sizes_only_and_the_defines_win(tmp_path):
    model = tmp_path / "model.scad"
    model.write_text("box_h = 20;\nseat = 0.2;\n")
    data = {"poses": [{"name": "box_h", "place": {"lid": [{"translate": [0, 0, "box_h + seat"]}]}}], "ignore": [["lid", "box"]], "free": ["lid"]}
    resolved = cadkit._resolve_names(data, (model, ["box_h=30"]))
    assert resolved["poses"][0]["name"] == "box_h" and resolved["poses"][0]["place"]["lid"][0]["translate"] == [0, 0, pytest.approx(30.2)]
    assert resolved["ignore"] == [["lid", "box"]] and resolved["free"] == ["lid"]
    with pytest.raises(cadkit.Unusable, match="reads no model"):
        cadkit._resolve_names(data, None)


def test_a_coupled_motion_moves_by_its_ratio_or_along_its_table():
    assert cadkit._motion_amount({"ratio": -0.4}, 30, "m") == pytest.approx(-12)
    table = {"at": [[60, 75], [0, 0], [30, 41.2]]}
    assert cadkit._motion_amount(table, 15, "m") == pytest.approx(20.6) and cadkit._motion_amount(table, 45, "m") == pytest.approx(58.1)
    with pytest.raises(cadkit.Unusable, match="covers 0..60"):
        cadkit._motion_amount(table, 70, "m")


@pytest.mark.parametrize(
    ("sweep", "message"),
    [
        ({"motions": []}, "motions is a list"),
        ({"body": "a", "motions": [{"body": "a", "axis": [0, 0, 1], "ratio": 1}]}, "move ['body'] into the motions"),
        ({"motions": [{"body": "a", "axis": [0, 0, 1], "direction": [1, 0, 0], "ratio": 1}]}, "one of them"),
        ({"motions": [{"body": "a", "axis": [0, 0, 1]}]}, "give ratio"),
        ({"motions": [{"body": "a", "axis": [0, 0, 1], "ratio": 1}, {"body": "a", "direction": [1, 0, 0], "ratio": 1}]}, "has a motion already"),
        ({"motions": [{"body": "a", "axis": [0, 0, 1], "at": [[0, 0]]}]}, "at least two"),
        ({"motions": [{"body": "a", "axis": [0, 0, 1], "ratio": 1, "speed": 2}]}, "unknown key"),
    ],
)
def test_a_malformed_coupled_sweep_is_refused(sweep, message):
    with pytest.raises(cadkit.Unusable, match=re.escape(message)):
        cadkit._sweep_bodies(sweep, "sweep")


def test_a_belt_loop_is_its_runs_and_its_wraps():
    # Two equal pulleys: 2C + pi d. Unequal: 2C cos(phi) + pi (D + d) / 2 + phi (D - d), sin(phi) = (D - d) / 2C.
    assert cadkit._belt_length([(0, 0, 12.73), (60, 0, 12.73)]) == pytest.approx(120 + math.pi * 12.73)
    phi = math.asin(0.1)
    assert cadkit._belt_length([(0, 0, 40), (100, 0, 20)]) == pytest.approx(200 * math.cos(phi) + math.pi * 30 + phi * 20)
    # Three equal pulleys, either way round: the triangle's perimeter plus one turn.
    triangle = [(0, 0, 20), (100, 0, 20), (50, 80, 20)]
    perimeter = 100 + 2 * math.hypot(50, 80)
    assert cadkit._belt_length(triangle) == pytest.approx(perimeter + math.pi * 20) == pytest.approx(cadkit._belt_length(triangle[::-1]))
    with pytest.raises(cadkit.Unusable, match="sits inside the loop"):
        cadkit._belt_length([(0, 0, 10), (100, 0, 10), (50, 10, 10), (50, 80, 10)])


def test_belt_passes_a_loop_on_whole_teeth_and_fails_one_between(capsys):
    code, out = run(capsys, "belt", "--pulley", "0,0,12.73", "--pulley", "60,0,12.73")
    assert code == 0 and "loop over 2 pulleys: 159.99 mm, 80.00 teeth of 2 mm" in out and "PASS: the loop closes on 160 mm (80 teeth)" in out
    code, out = run(capsys, "belt", "--pulley", "0,0,12.73", "--pulley", "60.5,0,12.73")
    assert code == 1 and "a 160 mm loop (80): centres 60.00 mm apart (now 60.50)" in out and "FAIL: no whole number of teeth fits" in out
    # A chain takes an even number of links: 81 links fit this loop, 80 and 82 do not.
    code, out = run(capsys, "belt", "--pulley", "0,0,12.73", "--pulley", "61,0,12.73", "--even")
    assert code == 1 and "FAIL: no whole even number of links fits" in out
    code, out = run(capsys, "belt", "--pulley", "0,0,10", "--pulley", "100,0,10", "--pulley", "50,10,10", "--pulley", "50,80,10")
    assert code == 2 and "sits inside the loop" in out


# ---------------------------------------------------------------- end to end

E2E_MISSING = [name for name in ("trimesh", "manifold3d") if importlib.util.find_spec(name) is None] + ([] if shutil.which("openscad") else ["openscad"])
needs_cad = pytest.mark.skipif(bool(E2E_MISSING), reason=f"end to end needs {', '.join(E2E_MISSING)} (the CAD sandbox image has them)")

# An open box with a hole through its floor and a lid on top, `lift` above it; the print layout lays the lid beside.
BOX = """
part = "all";
layout = "assembled";
BODIES = ["box", "lid"];
box_w = 40;
box_h = 20;
wall = 2;
lift = 0;
hole_d = 3.6;
chamfer = 0;
$fn = 48;
module box() difference() {
  cube([box_w, box_w, box_h]);
  translate([wall, wall, wall]) cube([box_w - 2 * wall, box_w - 2 * wall, box_h]);
  translate([box_w / 2, box_w / 2, -1]) cylinder(d = hole_d, h = wall + 2);
  if (chamfer > 0) translate([box_w / 2, box_w / 2, -0.01]) cylinder(d1 = hole_d + 2 * chamfer, d2 = hole_d, h = chamfer + 0.01);
}
if (part == "box" || part == "all") box();
if (part == "lid" || part == "all") translate(layout == "print" ? [box_w + 10, 0, 0] : [0, 0, box_h + lift]) cube([box_w, box_w, 2]);
"""

# A base with a pocket and a cap whose plug sits in it, `gap` per side; a screw hole through both, the cap's `off` along
# x, and a nut trap under the base's.
CAP = """
part = "all";
layout = "assembled";
BODIES = ["base", "cap"];
gap = 0.2;
off = 0;
hole_d = 3.6;
nut_af = 5.8;
$fn = 48;
module base() difference() {
  cube([30, 30, 10]);
  translate([5, 5, 4]) cube([20, 20, 10]);
  translate([15, 15, -1]) cylinder(d = hole_d, h = 6);
  translate([15, 15, -1]) cylinder(d = nut_af / cos(30), h = 3, $fn = 6);  // a nut trap under the screw
}
module cap() difference() {
  union() { translate([0, 0, 10]) cube([30, 30, 2]); translate([5 + gap, 5 + gap, 6]) cube([20 - 2 * gap, 20 - 2 * gap, 4]); }
  translate([15 + off, 15, 0]) cylinder(d = hole_d, h = 20);
}
if (part == "base" || part == "all") base();
if (part == "cap" || part == "all") translate(layout == "print" ? [40, 0, 12] : [0, 0, 0]) rotate(layout == "print" ? [180, 0, 0] : [0, 0, 0]) translate(layout == "print" ? [0, -30, 0] : [0, 0, 0]) cap();
"""

# A cube that slides or swings, and a block 10 mm beyond it along x, wider in y, so the swing's corner meets a face.
SLIDER = """
part = "all";
BODIES = ["slider", "stop"];
if (part == "slider" || part == "all") cube(10);
if (part == "stop" || part == "all") translate([20, -5, 0]) cube([10, 20, 10]);
"""

# A ball inside a ring, as printed in place, or `apart` beside it.
BALL = """
part = "all";
layout = "assembled";
BODIES = ["ball", "ring"];
apart = 0;
$fn = 48;
if (part == "ball" || part == "all") translate([apart, 0, 6]) sphere(r = 5);
if (part == "ring" || part == "all") difference() { cylinder(r = 9, h = 12); translate([0, 0, 6]) sphere(r = 6); translate([0, 0, 11]) cylinder(r = 3, h = 5); }
"""

# A block with a ball-shaped cavity, sealed or vented to the top.
VOID = """
part = "all";
BODIES = ["block"];
vent = 0;
$fn = 32;
difference() { cube(20); translate([10, 10, 10]) sphere(r = 5); if (vent > 0) translate([10, 10, 10]) cylinder(d = vent, h = 20); }
"""


def render(capsys, tmp_path, source, *extra) -> tuple[Path, int, str]:
    work = tmp_path / "workspace"
    work.mkdir(exist_ok=True)
    (work / "model.scad").write_text(source)
    design = tmp_path / "outputs" / "design"
    code, out = run(capsys, "render", work / "model.scad", "--design", design, *extra)
    return design, code, out


def poses(tmp_path, data) -> Path:
    path = tmp_path / "workspace" / "poses.json"
    path.write_text(json.dumps(data))
    return path


@needs_cad
def test_a_lid_drawn_in_the_air_floats_unless_free_lists_it(tmp_path, capsys):
    design, code, out = render(capsys, tmp_path, BOX, "-D", "lift=5")
    assert code == 0, out
    code, out = run(capsys, "check", design)
    assert code == 1 and "FLOATING lid at [assembled]: no chain of bodies within 0.5 mm joins it to the ground" in out and "FAIL: 1 floating" in out
    code, out = run(capsys, "check", design, "--poses", poses(tmp_path, {"poses": [{"name": "held"}], "free": ["lid"]}))
    assert code == 0 and "FLOATING" not in out, out
    # Seated, or 0.3 mm above, the lid rests on the box: a modelled fit is contact, not air.
    for lift in ("0", "0.3"):
        design, code, out = render(capsys, tmp_path, BOX, "-D", f"lift={lift}")
        code, out = run(capsys, "check", design, "--clearance", "0.2")
        assert code == 0 and "PASS: no overlap in any state" in out and "FLOATING" not in out, out


@needs_cad
def test_a_body_a_pose_swings_below_the_table_does_not_lower_the_ground(tmp_path, capsys):
    design, _, _ = render(capsys, tmp_path, BOX)
    # The lid hinges about the box's top edge at x = 0, past upright, and dips under that edge: held, not floating.
    swing = {"poses": [{"name": "opens", "sweep": {"body": "lid", "axis": [0, 1, 0], "about": [0, 0, "box_h"], "from": 0, "to": -170, "steps": 5}}]}
    code, out = run(capsys, "check", design, "--poses", poses(tmp_path, swing))
    assert "FLOATING" not in out and "opens @ -170 deg" in json.dumps(json.loads((design / "v1" / "check.json").read_text())), out


@needs_cad
def test_pose_sizes_follow_the_model_and_its_defines(tmp_path, capsys):
    # Dropped 1 mm past its seat, the lid cuts 1 mm into the box's walls whatever lift the version was rendered with.
    dropped = {"poses": [{"name": "seated", "place": {"lid": [{"translate": [0, 0, "-lift"]}]}}, {"name": "dropped", "place": {"lid": [{"translate": [0, 0, "-(lift + 1)"]}]}}]}
    for lift in ("3", "8"):
        design, code, _ = render(capsys, tmp_path, BOX, "-D", f"lift={lift}")
        code, out = run(capsys, "check", design, "--poses", poses(tmp_path, dropped))
        assert code == 1 and "CLASH box / lid at [dropped]: 304.0 mm3" in out and "CLASH box / lid at [seated]" not in out, out
    code, out = run(capsys, "check", design, "--poses", poses(tmp_path, {"poses": [{"name": "x", "place": {"lid": [{"translate": [0, 0, "depth"]}]}}]}))
    assert code == 2 and "the model sets no top-level 'depth'" in out


@needs_cad
def test_a_coupled_sweep_moves_each_body_by_its_share(tmp_path, capsys):
    design, _, _ = render(capsys, tmp_path, SLIDER)
    together = {"poses": [{"name": "push", "sweep": {"from": 0, "to": 20, "steps": 5, "motions": [{"body": "slider", "direction": [1, 0, 0], "ratio": 1}, {"body": "stop", "direction": [1, 0, 0], "ratio": 1}]}}], "free": ["slider", "stop"]}
    code, out = run(capsys, "check", design, "--poses", poses(tmp_path, together))
    assert code == 0 and "PASS: no overlap in any state" in out, out
    # The stop moves at half the slider's speed: they meet past 20 mm of the sweep.
    together["poses"][0]["sweep"]["motions"][1]["ratio"] = 0.5
    together["poses"][0]["sweep"]["to"] = 40
    code, out = run(capsys, "check", design, "--poses", poses(tmp_path, together))
    states = [r["state"] for r in json.loads((design / "v1" / "check.json").read_text())["results"] if r["clashes"]]
    assert code == 1 and states == ["push @ 30", "push @ 40"], out


@needs_cad
def test_a_sealed_cavity_is_named_and_a_vented_one_is_not(tmp_path, capsys):
    _, code, out = render(capsys, tmp_path, VOID)
    assert re.search(r"SEALED void of [\d.]+ mm3 at x 5\.0\.\.15\.0 .*: it prints as infill", out), out
    _, code, out = render(capsys, tmp_path, VOID, "-D", "vent=3")
    assert code == 0 and "SEALED" not in out, out


@needs_cad
def test_a_hole_on_the_bed_needs_a_chamfer_for_its_first_layer(tmp_path, capsys):
    design, _, _ = render(capsys, tmp_path, BOX, "--print-layout")
    code, out = run(capsys, "print", design)
    assert code == 1 and "box: first layer: hole d3.60 at (20.0, 20.0) opens on the bed with no chamfer" in out, out
    design, _, _ = render(capsys, tmp_path, BOX, "--print-layout", "-D", "chamfer=0.4")
    code, out = run(capsys, "print", design)
    assert "first layer" not in out and "PASS: prints without supports on this layout" in out, out


@needs_cad
def test_a_body_inside_another_on_the_bed_is_captive(tmp_path, capsys):
    design, _, _ = render(capsys, tmp_path, BALL, "--print-layout")
    code, out = run(capsys, "print", design)
    assert "CAPTIVE ball lies inside ring's outline on the bed: it prints in place, captive" in out, out
    design, _, _ = render(capsys, tmp_path, BALL, "--print-layout", "-D", "apart=30")
    code, out = run(capsys, "print", design)
    assert "CAPTIVE" not in out, out


@needs_cad
def test_fit_measures_the_play_and_calls_twice_the_clearance_loose(tmp_path, capsys):
    design, _, _ = render(capsys, tmp_path, CAP)
    code, out = run(capsys, "fit", design, "--pair", "cap,base", "--clearance", "0.2")
    assert code == 0 and re.search(r"x: -0\.2\d / \+0\.2\d mm, play 0\.4\d mm", out) and "free past 5" in out and "PASS: no play" in out, out
    design, _, _ = render(capsys, tmp_path, CAP, "-D", "gap=1")
    code, out = run(capsys, "fit", design, "--pair", "cap,base", "--clearance", "0.2")
    assert code == 1 and re.search(r"LOOSE cap in base: x play 2\.0\d mm > 0\.50 mm", out), out


@needs_cad
def test_stop_finds_the_first_contact_of_a_slide_and_a_swing(tmp_path, capsys):
    design, _, _ = render(capsys, tmp_path, SLIDER)
    sweeps = {
        "poses": [
            {"name": "slide", "sweep": {"body": "slider", "direction": [1, 0, 0], "from": 0, "to": 20}},
            {"name": "back", "sweep": {"body": "slider", "direction": [1, 0, 0], "from": 0, "to": -20}},
            # Clockwise about x = 15: the corner at (10, 10) meets the stop's face at 2 atan(1/2) = 53.13 degrees.
            {"name": "swing", "sweep": {"body": "slider", "axis": [0, 0, 1], "about": [15, 0, 0], "from": 0, "to": -90}},
        ]
    }
    path = poses(tmp_path, sweeps)
    code, out = run(capsys, "stop", design, "--poses", path, "--pose", "slide")
    assert code == 0 and re.search(r"first contact at 10\.0\d mm: slider / stop", out), out
    code, out = run(capsys, "stop", design, "--poses", path, "--pose", "swing")
    angle = float(re.search(r"first contact at (-[\d.]+) deg", out).group(1))
    assert angle == pytest.approx(-2 * math.degrees(math.atan(0.5)), abs=0.05), out
    code, out = run(capsys, "stop", design, "--poses", path, "--pose", "back")
    assert code == 0 and "no contact from 0 to -20 mm: nothing stops the joint in this range" in out, out


@needs_cad
def test_bores_flag_bare_hardware_sizes_and_bores_off_one_axis(tmp_path, capsys):
    design, _, _ = render(capsys, tmp_path, CAP)
    code, out = run(capsys, "bores", design)
    assert code == 0 and "PASS: no bore is bare hardware's size" in out and "hexagon 5.80 across flats along z" in out, out
    assert json.loads((design / "v1" / "bores.json").read_text())["bodies"]["cap"][0]["size"] == pytest.approx(3.6, abs=0.01)
    design, _, _ = render(capsys, tmp_path, CAP, "-D", "hole_d=3", "-D", "nut_af=5.5")
    code, out = run(capsys, "bores", design)
    assert code == 1 and "is the bare M3 size: a screw binds; fdm.md: clearance 3.4 (model 3.6)" in out, out
    assert "is the bare M3 nut: it will not go in; fdm.md models the trap at 5.8 across flats" in out
    design, _, _ = render(capsys, tmp_path, CAP, "-D", "hole_d=3.4")
    code, out = run(capsys, "bores", design)
    assert code == 1 and "is M3's clearance as drawn: it prints about 3.2; fdm.md models it at 3.6" in out, out
    design, _, _ = render(capsys, tmp_path, CAP, "-D", "off=0.4")
    code, out = run(capsys, "bores", design)
    assert code == 1 and re.search(r"BORE base d3\.60 along z at \(15\.0, 15\.0\) and cap d3\.60 along z at \(15\.4, 15\.0\) are 0\.40 mm off one axis", out), out


@needs_cad
def test_render_and_diff_say_where_a_body_gained_and_lost_material(tmp_path, capsys):
    design, _, _ = render(capsys, tmp_path, CAP)
    _, code, out = render(capsys, tmp_path, CAP, "-D", "off=5")
    assert re.search(r"cap changed at: \+[\d.]+ mm3 at x 1[34]\.\d\.\.1[67]\.\d .*; -[\d.]+ mm3 at x 1[89]\.\d\.\.2[12]\.\d", out), out
    assert "base" not in out.split("changed at")[0].split("since v1:")[1].split(";")[0] or "base unchanged" in out, out
    code, out = run(capsys, "diff", design, "--against", "v1")
    assert code == 0 and out.startswith("v2 against v1:") and "cap changed at:" in out, out
    code, out = run(capsys, "diff", design / "v1")
    assert code == 2 and "v1 is the first version" in out
