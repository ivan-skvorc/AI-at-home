"""Parts cadkit writes for the model, and the rules around a failing check (roadmap item 77).

hardware prints the OpenSCAD cut for a screw hole, insert, nut trap or counterbore
from fdm.md's table; coupon writes and renders the page's fit-test coupon; robust
renders each size 10% either side; cycle's ledger says when the same check failed
three versions in a row; and waivers.json keeps a print judgement call with its
reason while a physical defect stays a defect. The offline group runs in Skill
Review CI; the end-to-end group needs openscad, trimesh and manifold3d.
"""

from __future__ import annotations

import importlib.util
import json
import re
import shutil
import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
CADKIT = REPO_ROOT / "skills" / "public" / "cad-modeling" / "scripts" / "cadkit.py"


def _load():
    spec = importlib.util.spec_from_file_location("cadkit_for_generated_parts", CADKIT)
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


@pytest.mark.parametrize(
    ("kind", "sizes"),
    [
        ("clearance", ["d3.6 (drawn 3.608 at $fn = 48): clearance 3.4 + 0.2"]),
        ("tap", ["d2.7 (drawn 2.706 at $fn = 48)"]),
        ("insert", ["d4 (drawn 4.009 at $fn = 48)"]),
        ("nut-trap", ["hexagon 5.8 across flats, 2.7 deep", "d3.6 (drawn 3.608"]),
        ("counterbore", ["d6.1 (drawn 6.113 at $fn = 48), 3.3 deep: head 5.5 + 0.6, 3 tall + 0.3", "d3.6 (drawn 3.608"]),
    ],
)
def test_hardware_prints_fdm_md_s_sizes_as_one_module(capsys, kind, sizes):
    code, out = run(capsys, "hardware", "M3", "--kind", kind)
    assert code == 0 and out.startswith(f"// cadkit.py hardware M3 --kind {kind} --axis z: fdm.md's M3 row")
    for size in sizes:
        assert size in out, out
    assert re.search(rf"^module m3_{kind.replace('-', '_')}\(depth = 10\) \{{$", out, re.M) and out.rstrip().endswith("}")
    assert "runs down -z" in out


def test_along_the_bed_a_hole_is_a_teardrop_point_up_and_a_trap_lies_flat_on_top(capsys):
    code, out = run(capsys, "hardware", "M2.5", "--kind", "nut-trap", "--axis", "x", "--depth", "8", "--name", "side_trap")
    assert code == 0 and "module side_trap(depth = 8) rotate([0, 90, 0]) {" in out
    assert "rotate(30) circle(d = 6.120, $fn = 6)" in out  # 5.3 across flats, a corner on each side
    # rotate([0, 90, 0]) turns 2D -x up: the teardrop's point, at r x sqrt(2).
    r = 3.1 / 2 / cadkit.math.cos(cadkit.math.pi / 48)
    assert f"polygon([[{-r * 2**0.5:.3f}, 0]" in out


@pytest.mark.parametrize(("argv", "message"), [(["M6"], "fdm.md's table has"), (["M3", "--depth", "0"], "more than 0"), (["M3", "--name", "3hole"], "module name")])
def test_hardware_refuses_what_the_table_does_not_hold(capsys, argv, message):
    code, out = run(capsys, "hardware", *argv)
    assert code == 2 and message in out


@pytest.mark.parametrize(("text", "values"), [("2", ["1", "3"]), ("30", ["27", "33"]), ("-5", ["-6", "-4"]), ("0.2", ["0.18", "0.22"]), ("12.5", ["11.25", "13.75"])])
def test_robust_moves_a_size_ten_percent_and_a_whole_number_by_one_or_more(text, values):
    assert cadkit._robust_values(text, 10) == values


def test_robust_tries_the_model_s_plain_numbers_only(tmp_path):
    model = tmp_path / "model.scad"
    model.write_text('part = "all";\nBODIES = ["a"];\nw = 30;\nlift = 0;\nh = w / 2;\n$fn = 48;\nmodule a() { inner = 4; }\nd = 6; t = 2.5;  // one line\nlabel = "a; b";\n')
    assert cadkit._numeric_params(model) == {"w": "30", "d": "6", "t": "2.5"}


def test_a_print_problem_matches_across_versions_without_its_measures():
    a = cadkit._problem_key("rest: 31.2 mm2 overhang steeper than 45.0 deg at x 1.0..2.0 y 0.0..3.0 z 4.0..5.0")
    b = cadkit._problem_key("rest: 12.9 mm2 overhang steeper than 45.0 deg at x 7.0..9.0 y 0.0..3.0 z 4.0..6.0")
    assert a == b == "rest: # mm2 overhang steeper than # deg"
    assert cadkit._problem_key("a / b overlap on the bed (38.2 mm3): they would print fused") == "a / b overlap on the bed (# mm3): they would print fused"


def _version(design: Path, name: str, clashes=(), problems=(), waived=None, failed=(), checked=True) -> None:
    version = design / name
    (version / "print").mkdir(parents=True)
    (version / "report.json").write_text("{}")
    if checked:
        (version / "check.json").write_text(json.dumps({"results": [{"clashes": [{"pair": list(pair)} for pair in clashes], "floating": []}]}))
    (version / "print" / "print.json").write_text(json.dumps({"problems": list(problems), "waived": waived or {}}))
    (version / "spec.json").write_text(json.dumps({"failed": list(failed)}))


def test_the_ledger_counts_a_failure_back_from_the_newest_version(tmp_path):
    design = tmp_path / "design"
    _version(design, "v1", clashes=[("lid", "box")])
    _version(design, "v2", clashes=[("lid", "box")], failed=["R2"])
    assert cadkit._ledger(design) == []
    ledge = "rest: {} mm2 flat ledge held on one side only at x {}..{} y 0..1 z 2..3"
    _version(design, "v3", clashes=[("lid", "box")], failed=["R2"], problems=[ledge.format(4.0, 1, 2)])
    assert [line.split(";")[0] for line in cadkit._ledger(design)] == ["  ATTEMPT 3 in v1, v2, v3: CLASH lid / box"]
    _version(design, "v4", clashes=[("lid", "box")], failed=["R2"], problems=[ledge.format(9.5, 3, 4)])
    lines = cadkit._ledger(design)
    assert lines[0].startswith("  ATTEMPT 4 in v1, v2, v3, v4: CLASH lid / box; stop, show the line and the changes, and ask")
    assert lines[1].startswith("  ATTEMPT 3 in v2, v3, v4: SPEC FAIL R2;") and len(lines) == 2
    # The same ledge on the same body counts across its sizes and places, once the newest three share it.
    _version(design, "v5", failed=["R2"], problems=[ledge.format(2.5, 5, 6)])
    assert [line.split(";")[0] for line in cadkit._ledger(design)] == ["  ATTEMPT 3 in v3, v4, v5: PROBLEM " + ledge.format(2.5, 5, 6), "  ATTEMPT 4 in v2, v3, v4, v5: SPEC FAIL R2"]
    # A version whose check did not run breaks the count; a waived problem is not a failure.
    _version(design, "v6", checked=False)
    _version(design, "v7", clashes=[("lid", "box")])
    assert cadkit._ledger(design) == []


def test_a_waiver_keeps_a_judgement_call_and_never_a_physical_defect(tmp_path, capsys):
    path = tmp_path / "waivers.json"
    out = {"problems": ["rest: 31.2 mm2 overhang steeper than 45.0 deg at x 1..2", "lid starts at z=2.00, above the bed (z=0.00): it would print in mid-air", "slicer says: low bed adhesion"]}
    path.write_text(json.dumps({"waive": [{"body": "rest", "kind": "overhang", "reason": "a support the user removes"}, {"body": "lid", "kind": "bridge", "reason": "kept from v2 on purpose"}]}))
    left = cadkit._waived(out, path)
    printed = capsys.readouterr().out
    assert left == out["problems"][1:] and list(out["waived"]) == [out["problems"][0]]
    assert "WAIVED rest: 31.2 mm2 overhang steeper than 45.0 deg at x 1..2: a support the user removes" in printed
    assert "WAIVER lid bridge matches no problem: remove it from waivers.json" in printed
    for bad, message in [
        ({"kind": "mid-air", "reason": "held by hand later"}, "physical defect, never waived"),
        ({"kind": "overhang", "reason": "fine"}, "give the reason"),
        ({"kind": "wall", "reason": "a b c", "body": 3}, "one body's name"),
    ]:
        path.write_text(json.dumps({"waive": [bad]}))
        with pytest.raises(cadkit.Unusable, match=re.escape(message)):
            cadkit._waived({"problems": []}, path)


@pytest.mark.parametrize(
    ("argv", "message"),
    [
        (["--hardware", "M3", "--peg", "5"], "one of them"),
        ([], "one of them"),
        (["--peg", "5", "--gap", "0.05"], "below 0"),
        (["--hardware", "M3", "--step", "2"], "at most 1 mm"),
        (["--hardware", "M3", "--kind", "insert", "--depth", "0"], "the insert's length + 1"),
    ],
)
def test_coupon_refuses_before_it_writes(tmp_path, capsys, argv, message):
    code, out = run(capsys, "coupon", tmp_path / "coupon.scad", "--design", tmp_path / "out", *argv)
    assert code == 2 and message in out and not (tmp_path / "coupon.scad").exists()


def test_coupon_never_overwrites_a_model_it_did_not_write(tmp_path, capsys):
    (tmp_path / "model.scad").write_text("cube(1);\n")
    code, out = run(capsys, "coupon", tmp_path / "model.scad", "--design", tmp_path / "out", "--hardware", "M3")
    assert code == 2 and "is not a coupon cadkit wrote" in out and (tmp_path / "model.scad").read_text() == "cube(1);\n"


# ---------------------------------------------------------------- end to end

E2E_MISSING = [name for name in ("trimesh", "manifold3d") if importlib.util.find_spec(name) is None] + ([] if shutil.which("openscad") else ["openscad"])
needs_cad = pytest.mark.skipif(bool(E2E_MISSING), reason=f"end to end needs {', '.join(E2E_MISSING)} (the CAD sandbox image has them)")


def _hardware(capsys, *argv) -> str:
    code, out = run(capsys, "hardware", *argv)
    assert code == 0, out
    return out


@needs_cad
@pytest.mark.parametrize("kind", cadkit.HARDWARE_KINDS)
@pytest.mark.parametrize("axis", ["z", "x"])
def test_every_hardware_cut_renders_into_a_block_as_one_closed_shell(tmp_path, capsys, kind, axis):
    cut = _hardware(capsys, "M3", "--kind", kind, "--axis", axis, "--depth", "12", "--name", "cut")
    entry = "[15, 15, 16]" if axis == "z" else "[30, 15, 8]"
    (tmp_path / "model.scad").write_text(f'part = "all";\nBODIES = ["block"];\n{cut}\ndifference() {{ cube([30, 30, 16]); translate({entry}) cut(); }}\n')
    code, out = run(capsys, "render", tmp_path / "model.scad", "--design", tmp_path / "out")
    report = json.loads((tmp_path / "out" / "v1" / "report.json").read_text())["bodies"]["block"]
    assert code == 0 and report["watertight"] and report["shells"] == 1, out
    if axis == "z":
        code, out = run(capsys, "bores", tmp_path / "out")
        expected = {"clearance": "d3.61", "tap": "d2.71", "insert": "d4.01", "nut-trap": "hexagon 5.80 across flats", "counterbore": "d6.11"}[kind]
        assert code == 0 and expected in out, out


@needs_cad
def test_check_proves_a_generated_nut_trap_with_its_nut(tmp_path, capsys):
    trap = _hardware(capsys, "M3", "--kind", "nut-trap", "--depth", "12")
    nut_af, nut_h = cadkit.HARDWARE["M3"][2], cadkit.HARDWARE["M3"][4]
    source = f'part = "all";\nlayout = "assembled";\nBODIES = ["block", "nut"];\n{trap}\n'
    source += 'if (part == "block" || part == "all") difference() { cube([20, 20, 10]); translate([10, 10, 10]) m3_nut_trap(); }\n'
    source += f'if (part == "nut" || part == "all") translate([10, 10, 10 - 2.7]) cylinder(d = {nut_af} / cos(30), h = {nut_h}, $fn = 6);\n'
    (tmp_path / "model.scad").write_text(source)
    code, out = run(capsys, "render", tmp_path / "model.scad", "--design", tmp_path / "out")
    assert code == 0, out
    code, out = run(capsys, "check", tmp_path / "out")
    assert code == 0 and "PASS: no overlap in any state" in out and "FLOATING" not in out, out
    # The trap's 0.3 mm over the nut's flats is 0.15 a side: the nut slides 0.3 across the flats and seats.
    code, out = run(capsys, "fit", tmp_path / "out", "--pair", "nut,block", "--clearance", "0.15", "--axes", "y")
    assert code == 0 and re.search(r"y: -0\.1[45] / \+0\.1[45] mm, play 0\.(29|30|31) mm", out), out


@needs_cad
@pytest.mark.parametrize(
    ("argv", "bores"),
    [
        (["--hardware", "M3"], ["d3.41", "d3.61", "d3.81"]),
        (["--hardware", "M3", "--kind", "nut-trap"], ["hexagon 5.60", "hexagon 5.80", "hexagon 6.00"]),
        (["--peg", "5", "--gap", "0.2"], ["d5.21", "d5.41", "d5.61"]),
    ],
)
def test_a_coupon_renders_three_variants_that_print_without_supports(tmp_path, capsys, argv, bores):
    code, out = run(capsys, "coupon", tmp_path / "coupon.scad", "--design", tmp_path / "out", *argv)
    assert code == 0 and re.search(r"1 notch +\S", out) and "2 notches" in out and "3 notches" in out, out
    assert (tmp_path / "coupon.scad").read_text().startswith(cadkit.COUPON_MARK)
    code, out = run(capsys, "print", tmp_path / "out")
    assert code == 0 and "PASS: prints without supports on this layout" in out, out
    code, out = run(capsys, "bores", tmp_path / "out", "--bodies", "coupon")
    found = json.loads((tmp_path / "out" / "v1" / "bores.json").read_text())["bodies"]["coupon"]
    texts = [f"{'hexagon ' if b['hex'] else 'd'}{b['size']:.2f}" for b in found]
    # The clearance coupon's -0.2 variant is ISO's 3.4 as drawn, and bores says so: that variant is the tight one.
    assert all(bore in texts for bore in bores) and code == (1 if argv == ["--hardware", "M3"] else 0), (texts, out)
    # Written again, it replaces its own file.
    code, _ = run(capsys, "coupon", tmp_path / "coupon.scad", "--design", tmp_path / "out", *argv)
    assert code == 0


@needs_cad
def test_a_coupon_along_the_bed_prints_its_teardrops_without_supports(tmp_path, capsys):
    code, out = run(capsys, "coupon", tmp_path / "coupon.scad", "--design", tmp_path / "out", "--hardware", "M3", "--axis", "x")
    assert code == 0, out
    code, out = run(capsys, "print", tmp_path / "out")
    assert code == 0 and "PROBLEM" not in out, out


# A plate with a peg in its hole, and a boss drawn at z = 10 rather than on top of the plate.
PLATE = """
part = "all";
layout = "assembled";
BODIES = ["base", "peg"];
w = 30;
h = 10;
peg_d = 5;
gap = 0.2;
boss_z = 0;
$fn = 32;
if (part == "base" || part == "all") union() {
  difference() { cube([w, w, h]); translate([w / 2, w / 2, 2]) cylinder(d = peg_d + 2 * gap, h = h); }
  translate([5, 5, boss_z > 0 ? boss_z : h]) cube(3);
}
if (part == "peg" || part == "all") translate([w / 2, w / 2, 2]) cylinder(d = peg_d, h = 15);
"""


@needs_cad
def test_robust_passes_sizes_that_carry_their_features_and_names_one_that_does_not(tmp_path, capsys):
    (tmp_path / "model.scad").write_text(PLATE)
    code, out = run(capsys, "robust", tmp_path / "model.scad", "--design", tmp_path / "out", "--params", "w,h,gap")
    assert code == 0 and "h = 10: 9 ok; 11 ok" in out and "PASS: every size renders" in out, out
    # The boss placed at z = 10 floats off a plate 9 mm thick: a second shell.
    (tmp_path / "model.scad").write_text(PLATE.replace("boss_z = 0;", "boss_z = 10;"))
    code, out = run(capsys, "robust", tmp_path / "model.scad", "--design", tmp_path / "out", "--params", "h,gap")
    assert code == 1 and "FRAGILE h = 9: base: 2 shells (was 1)" in out and "h = 10: 9 base: 2 shells (was 1); 11 ok" in out, out
    assert json.loads((tmp_path / "out" / "studies" / "robust" / "robust.json").read_text())["params"][0]["param"] == "h"
    # A peg wider than its hole fails as written: robust says to fix that first.
    code, out = run(capsys, "robust", tmp_path / "model.scad", "--design", tmp_path / "out", "-D", "gap=-0.5")
    assert code == 2 and "the model fails as written (CLASH base / peg" in out, out


@needs_cad
def test_cycle_names_the_third_version_to_fail_one_check_and_reads_its_waivers(tmp_path, capsys):
    (tmp_path / "model.scad").write_text(PLATE)
    # A gap of -0.3 draws the peg into its hole's wall: the same clash, three versions running.
    for peg in ("5", "5.1", "5.2"):
        code, out = run(capsys, "cycle", tmp_path / "model.scad", "--design", tmp_path / "out", "-D", "gap=-0.3", "-D", f"peg_d={peg}")
        assert code == 1
    assert "ATTEMPT 3 in v1, v2, v3: CLASH base / peg; stop" in out, out
    assert out.rstrip().splitlines()[-1].startswith("cycle v3:")
    (tmp_path / "waivers.json").write_text(json.dumps({"waive": [{"body": "base", "kind": "overhang", "reason": "a support under the boss, by choice"}]}))
    code, out = run(capsys, "cycle", tmp_path / "model.scad", "--design", tmp_path / "out")
    assert "-- print (the print layout, waivers.json)" in out and "WAIVER base overhang matches no problem" in out, out
    # The clash is fixed, so its count ends; the peg drawn above the bed in every layout is still counted.
    assert "CLASH base / peg" not in out and "ATTEMPT 4 in v1, v2, v3, v4: PROBLEM peg starts at z=2.00" in out, out
