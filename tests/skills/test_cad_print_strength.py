"""Print and strength by the programs the CAD image adds (roadmap item 78).

render parses the file before it makes a version; print --slice slices each body
alone, with and without the supports the slicer would add, and reads the settings
back from the G-code; print --load says when a load acts across the layers of a
body as printed; guide.pdf draws each body with its sizes and holes; and fea
meshes a body with gmsh, solves it with CalculiX and prints the result beside
calc's hand figure. The offline group runs in Skill Review CI; the end-to-end
group needs openscad, trimesh and manifold3d, and PrusaSlicer, gmsh and CalculiX
where it uses them.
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
    spec = importlib.util.spec_from_file_location("cadkit_for_print_strength", CADKIT)
    module = importlib.util.module_from_spec(spec)
    previous = sys.dont_write_bytecode
    sys.dont_write_bytecode = True
    try:
        spec.loader.exec_module(module)
    finally:
        sys.dont_write_bytecode = previous
    return module


cadkit = _load()
MESHES = importlib.util.find_spec("trimesh") is not None
needs_trimesh = pytest.mark.skipif(not MESHES, reason="needs trimesh (the CAD sandbox image has it)")


def run(capsys, *argv) -> tuple[int, str]:
    code = cadkit.main([str(arg) for arg in argv])
    out, err = capsys.readouterr()
    return code, out + err


# ---------------------------------------------------------------- offline


def test_a_region_is_one_or_more_axis_bounds_in_the_model_s_millimetres():
    assert cadkit._region("x<1", "--fix") == [(0, "<", 1.0)]
    assert cadkit._region("z > 79.5 & y<-2", "--load") == [(2, ">", 79.5), (1, "<", -2.0)]
    for bad in ("x<", "w<1", "x<1&", "x=1"):
        with pytest.raises(cadkit.Unusable, match="write a region of the body"):
            cadkit._region(bad, "--fix")


def test_a_load_is_a_body_and_a_force_in_newtons(capsys):
    assert cadkit._load_arg("rest=0,0,-20") == ("rest", [0.0, 0.0, -20.0])
    for bad in ("rest=0,0", "rest=0,0,0", "=1,0,0", "rest=a,b,c"):
        with pytest.raises(cadkit.argparse.ArgumentTypeError, match="body=x,y,z in N"):
            cadkit._load_arg(bad)
    with pytest.raises(SystemExit):
        cadkit._parser().parse_args(["print", "v1", "--load", "rest=1,2"])
    assert "body=x,y,z in N" in capsys.readouterr().err


def test_the_g_code_s_own_settings_are_reported_and_a_change_is_a_slicer_warning(tmp_path):
    gcode = tmp_path / "print.gcode"
    config = {
        "layer_height": "0.2",
        "first_layer_height": "0.2",
        "perimeters": "2",
        "top_solid_layers": "5",
        "bottom_solid_layers": "3",
        "fill_density": "15%",
        "fill_pattern": "gyroid",
        "support_material": "0",
        "brim_width": "0",
        "nozzle_diameter": "0.4,0.4",
        "filament_diameter": "1.75",
    }
    gcode.write_text("G1 X1\n; prusaslicer_config = begin\n" + "".join(f"; {k} = {v}\n" for k, v in config.items()) + "; prusaslicer_config = end\n")
    found: dict = {}
    settings = cadkit._gcode_settings(gcode, found, supports=False)
    assert settings == "0.4 mm nozzle, 0.2 mm layers (0.2 mm first), 2 perimeters, 5 top and 3 bottom layers, 15% gyroid infill, no supports, brim 0 mm, as the G-code records them"
    assert "warnings" not in found
    # With supports asked for, the G-code saying none is a warning, as is a layer height print did not ask for.
    gcode.write_text(gcode.read_text().replace("; layer_height = 0.2", "; layer_height = 0.3"))
    cadkit._gcode_settings(gcode, found, supports=True)
    assert found["warnings"] == ["the G-code records layer_height = 0.3, not the 0.2 print asked for", "the G-code records support_material = 0, not the 1 print asked for"]
    gcode.write_text("G1 X1\n")
    assert cadkit._gcode_settings(gcode, {}, supports=False) == "settings not recorded in the G-code"


@needs_trimesh
def test_the_square_turns_are_the_24_rotations_of_a_cube():
    np = pytest.importorskip("numpy")
    turns = cadkit._square_turns()
    assert len(turns) == 24 and len({tuple(t.flatten()) for t in turns}) == 24
    assert all(np.isclose(np.linalg.det(t), 1) and np.allclose(t @ t.T, np.eye(3)) for t in turns)


@needs_trimesh
@pytest.mark.parametrize(
    ("extents", "turn", "force", "across", "words"),
    [
        ((60, 8, 4), None, (0, 0, -5), False, "long body lying along the bed"),
        ((4, 8, 60), None, (5, 0, 0), True, "long body that stands up as printed"),
        ((40, 30, 4), None, (0, 0, -50), False, "flat body lying on the bed"),
        ((4, 30, 40), None, (5, 0, 0), True, "flat body that stands on edge"),
        ((4, 30, 40), None, (0, 5, 0), False, "in the plane of a flat body standing on edge"),
        ((20, 16, 12), None, (0, 0, 10), True, "runs across the layers as printed (90 deg"),
        ((20, 16, 12), None, (10, 0, 0), False, "runs along the layers"),
        # A load along y as assembled runs along z once the body is turned a quarter about x.
        ((20, 16, 12), [[1, 0, 0], [0, 0, -1], [0, 1, 0]], (0, 10, 0), True, "runs across the layers"),
    ],
)
def test_a_load_is_judged_by_how_the_body_s_length_or_plane_lies_as_printed(extents, turn, force, across, words):
    np = pytest.importorskip("numpy")
    import trimesh

    body = trimesh.creation.box(extents=extents)
    note, problem = cadkit._load_note("part", force, body, [np.array(turn or np.eye(3), dtype=float)])
    assert problem is across and words in note, note
    assert (cadkit.JUDGEMENT_KINDS["layers"] in note) is across


@needs_trimesh
def test_the_print_turn_is_found_from_the_bodies_and_a_symmetric_body_gives_several():
    np = pytest.importorskip("numpy")
    import trimesh

    # A block with a pocket off its centre: only one turn carries it onto its copy turned a quarter about x.
    block = trimesh.creation.box(extents=(30, 16, 12))
    slot = trimesh.creation.box(extents=(8, 4, 10), transform=trimesh.transformations.translation_matrix((11, 4, 4)))
    assembled = block.difference(slot)
    quarter = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], dtype=float)
    printed = assembled.copy()
    printed.apply_transform(np.vstack([np.hstack([quarter, [[5], [7], [9]]]), [0, 0, 0, 1]]))
    turns = cadkit._print_turns(assembled, printed)
    assert len(turns) == 1 and np.allclose(turns[0], quarter)
    # A plain box looks the same turned half a turn about any axis: four turns carry it.
    box = trimesh.creation.box(extents=(30, 16, 12))
    assert len(cadkit._print_turns(box, box.copy())) == 4


@needs_trimesh
def test_calculix_s_frd_blocks_and_the_von_mises_stress(tmp_path):
    np = pytest.importorskip("numpy")
    frd = tmp_path / "fea.frd"
    fields = lambda values: "".join(f"{v:12.5E}" for v in values)  # noqa: E731
    frd.write_text(
        "    1C\n -4  DISP        4    1\n -5  D1          1    2    1    0\n"
        + f" -1{1:10d}{fields([0.0, 0.0, -1.5])}\n -1{2:10d}{fields([0.1, 0.0, -2.0])}\n -3\n"
        + " -4  STRESS      6    1\n"
        + f" -1{1:10d}{fields([12.0, 0, 0, 0, 0, 0])}\n -1{2:10d}{fields([0, 0, 0, 3.0, 0, 0])}\n -3\n"
    )
    moved = cadkit._frd_block(frd, "DISP", 2, 3)
    assert np.allclose(moved, [[0, 0, -1.5], [0.1, 0, -2.0]])
    stress = cadkit._von_mises(cadkit._frd_block(frd, "STRESS", 2, 6))
    # Uniaxial stress is its own von Mises stress; pure shear tau gives sqrt(3) tau.
    assert np.allclose(stress, [12.0, 3.0 * 3**0.5])


def test_the_calculix_deck_spreads_each_force_over_its_nodes():
    np = pytest.importorskip("numpy")
    nodes = np.zeros((12, 3))
    tets = np.arange(10).reshape(1, 10)
    deck = cadkit._ccx_input(nodes, tets, [0, 1], [8, 9, 10, 11], [0, 0, -5], cadkit.MATERIALS["PETG"])
    loads = re.findall(r"^(\d+), (\d), (-?[\d.]+)$", deck, flags=re.MULTILINE)
    assert [(n, a) for n, a, _ in loads] == [("9", "3"), ("10", "3"), ("11", "3"), ("12", "3")]
    assert sum(float(v) for _, _, v in loads) == pytest.approx(-5)
    assert "1, 2\n*BOUNDARY\nFIXED, 1, 3" in deck and "2000, 0.35" in deck and "TYPE=C3D10" in deck


@needs_trimesh
def test_fea_needs_calc_s_hand_figure_for_the_same_load(tmp_path, capsys):
    version = tmp_path / "design" / "v1"
    version.mkdir(parents=True)
    (version / "arm.stl").write_text("solid arm\nendsolid arm\n")
    (version / "report.json").write_text(json.dumps({"version": "v1", "bodies": {"arm": {"file": "arm.stl"}}}))
    code, out = run(capsys, "fea", version, "--body", "arm", "--fix", "x<1", "--load", "x>79:0,0,-5")
    assert code == 2 and "fea prints beside calc's hand figure" in out
    code, out = run(capsys, "fea", version, "--body", "lid", "--fix", "x<1", "--load", "x>79:0,0,-5", "--calc", "beam --force 5 --length 79 --rect 10,4")
    assert code == 2 and "no rendered body of that name" in out
    code, out = run(capsys, "fea", version, "--body", "arm", "--fix", "x<1", "--load", "x>79:0,0,0", "--calc", "beam --force 5 --length 79 --rect 10,4")
    assert code == 2 and "write region:fx,fy,fz in N" in out
    code, out = run(capsys, "fea", version, "--body", "arm", "--fix", "x<1", "--load", "x>79:0,0,-5", "--calc", "beam --force 5")
    assert code == 2 and "calc beam needs --length" in out


# ---------------------------------------------------------------- end to end

E2E_MISSING = [name for name in ("trimesh", "manifold3d") if importlib.util.find_spec(name) is None] + ([] if shutil.which("openscad") else ["openscad"])
needs_cad = pytest.mark.skipif(bool(E2E_MISSING), reason=f"end to end needs {', '.join(E2E_MISSING)} (the CAD sandbox image has them)")
needs_slicer = pytest.mark.skipif(not (shutil.which("prusa-slicer") or shutil.which("PrusaSlicer")), reason="needs PrusaSlicer (the CAD sandbox image has it)")
FEA_MISSING = [name for name in ("gmsh",) if importlib.util.find_spec(name) is None] + ([] if shutil.which("ccx") else ["ccx"])
needs_fea = pytest.mark.skipif(bool(FEA_MISSING), reason=f"fea needs {', '.join(FEA_MISSING)} (the CAD sandbox image has them)")


@needs_cad
@pytest.mark.parametrize(
    ("source", "message"),
    [
        ('part = "all";\nBODIES = ["a"];\nw = 3 +;\ncube(w);\n', "Parser error"),
        ('part = "all";\nBODIES = ["a"];\nw = 3;\nassert(w > 5, "w too small");\ncube(w);\n', "w too small"),
        ('part = "all";\nlayout = "assembled";\nBODIES = ["a"];\nassert(layout != "print", "no print branch");\ncube(3);\n', 'does not parse with layout="print"'),
    ],
)
def test_render_parses_first_and_makes_no_version_on_an_error(tmp_path, capsys, source, message):
    model = tmp_path / "model.scad"
    model.write_text(source)
    code, out = run(capsys, "render", model, "--design", tmp_path / "out", "--print-layout")
    assert code == 2 and "so no version was made" in out and message in out, out
    assert not (tmp_path / "out").exists()


TURNED = """\
part = "all";
layout = "assembled";
BODIES = ["arm", "post"];
module place(t, r) { if (layout == "print") translate(t) rotate(r) children(); else children(); }
// The same bar twice: the arm lies along the bed, the post is printed standing up.
if (part == "arm" || part == "all") place([0, 0, 0], [0, 0, 0]) cube([60, 8, 4]);
if (part == "post" || part == "all") place([0, 30, 0], [0, -90, 0]) translate([0, 20, 0]) cube([60, 8, 4]);
"""


@needs_cad
def test_print_says_when_a_load_acts_across_the_layers_and_a_waiver_can_keep_it(tmp_path, capsys):
    model = tmp_path / "model.scad"
    model.write_text(TURNED)
    design = tmp_path / "out"
    assert run(capsys, "render", model, "--design", design, "--print-layout")[0] == 0
    code, out = run(capsys, "print", design / "v1", "--load", "arm=0,0,-5", "--load", "post=0,0,-5")
    assert code == 1 and "  load arm: the load 0,0,-5 N bends or pulls a long body lying along the bed, along its layers" in out, out
    assert "PROBLEM post: the load 0,0,-5 N bends or pulls a long body that stands up as printed, so it acts across the layers" in out
    printed = json.loads((design / "v1" / "print" / "print.json").read_text())
    assert [(load["body"], load["across_layers"]) for load in printed["loads"]] == [("arm", False), ("post", True)]
    waivers = tmp_path / "waivers.json"
    waivers.write_text(json.dumps({"waive": [{"body": "post", "kind": "layers", "reason": "calc --across passes at a factor of 6"}]}))
    code, out = run(capsys, "print", design / "v1", "--load", "post=0,0,-5", "--waive", waivers)
    assert code == 0 and "WAIVED post: the load 0,0,-5 N" in out, out
    code, out = run(capsys, "print", design / "v1", "--load", "lid=0,0,-5")
    assert code == 2 and "--load lid: no such body" in out


OVERHANG = """\
part = "all";
BODIES = ["plate", "tee"];
if (part == "plate" || part == "all") cube([30, 20, 3]);
// A tee standing on its stem: the cross-bar's underside needs support.
if (part == "tee" || part == "all") translate([50, 0, 0]) { translate([12, 0, 0]) cube([6, 20, 15]); translate([0, 0, 15]) cube([30, 20, 3]); }
"""


@needs_cad
@needs_slicer
def test_print_slices_each_body_alone_and_names_the_support_one_takes(tmp_path, capsys):
    model = tmp_path / "model.scad"
    model.write_text(OVERHANG)
    design = tmp_path / "out"
    assert run(capsys, "render", model, "--design", design)[0] == 0
    code, out = run(capsys, "print", design / "v1", "--slice", "--max-overhang-area", "1000", "--max-bridge", "100")
    sliced = json.loads((design / "v1" / "print.json").read_text())["slicer"]
    assert sliced["settings"].endswith("no supports, brim 0 mm, as the G-code records them") and "0.2 mm layers" in sliced["settings"], sliced
    bodies = sliced["bodies"]
    assert set(bodies) == {"plate", "tee"} and bodies["plate"]["support_g"] < cadkit.SUPPORT_MIN_G <= bodies["tee"]["support_g"], bodies
    assert float(sliced["filament_g"]) == pytest.approx(bodies["plate"]["filament_g"] + bodies["tee"]["filament_g"], abs=0.1)
    assert code == 1 and f"PROBLEM slicer says: tee takes {bodies['tee']['support_g']:.2f} g of support when supports are allowed" in out, out
    assert re.search(r"    plate: [\d.]+ g alone, 0\.0 g more with supports", out), out


PLATE = """\
part = "all";
BODIES = ["plate"];
$fn = 48;
if (part == "plate" || part == "all") difference() { cube([40, 30, 5]); translate([20, 15, -1]) cylinder(d = 7, h = 7); translate([8, 8, -1]) cylinder(d = 3.4, h = 7); }
"""


@needs_cad
def test_the_guide_draws_each_body_with_its_sizes_and_the_holes_through_it(tmp_path, capsys, monkeypatch):
    import trimesh

    model = tmp_path / "model.scad"
    model.write_text(PLATE)
    design = tmp_path / "out"
    assert run(capsys, "render", model, "--design", design)[0] == 0
    mesh = trimesh.load(design / "v1" / "plate.stl")
    plan = cadkit._outline(mesh, 2, (0, 1))
    assert plan.bounds == pytest.approx((0, 0, 40, 30), abs=0.01)
    holes = [(round(d, 1), round(u, 1), round(v, 1)) for d, u, v in cadkit._round_holes(plan)]
    assert holes == [(3.4, 8.0, 8.0), (7.0, 20.0, 15.0)]
    assert cadkit._round_holes(cadkit._outline(mesh, 1, (0, 2))) == []
    pages = []
    finish = cadkit._Guide.finish
    monkeypatch.setattr(cadkit._Guide, "finish", lambda self, fig: pages.append([t.get_text() for t in fig.texts]) or finish(self, fig))
    assert run(capsys, "guide", design / "v1")[0] == 0
    drawing = next(texts for texts in pages if "Drawing: plate" in texts)
    assert "plan: 1. Ø3.40 at 8.0, 8.0; 2. Ø7.00 at 20.0, 15.0" in drawing, drawing


BEAM = """\
part = "all";
BODIES = ["arm"];
if (part == "arm" || part == "all") cube([80, 10, 4]);
"""


@needs_cad
@needs_fea
def test_fea_agrees_with_calc_on_a_cantilever_within_15_percent(tmp_path, capsys):
    model = tmp_path / "model.scad"
    model.write_text(BEAM)
    design = tmp_path / "out"
    assert run(capsys, "render", model, "--design", design)[0] == 0
    code, out = run(capsys, "fea", design / "v1", "--body", "arm", "--fix", "x<0.01", "--load", "x>79.99:0,0,-5", "--calc", "beam --force 5 --length 80 --rect 10,4")
    result = json.loads((design / "v1" / "fea" / "arm" / "fea.json").read_text())
    assert abs(result["ratio_stress"] - 1) <= 0.15 and abs(result["ratio_deflection"] - 1) <= 0.15, result
    assert result["hand"]["stress_mpa"] == 15.0 and result["hand"]["deflection_mm"] == pytest.approx(6.667)
    assert "hand figure, calc beam --force 5 --length 80 --rect 10,4:" in out and "fea / hand: stress" in out
    # 15 MPa against PLA's 40 is a factor under 3, as calc says too.
    assert code == 1 and "FAIL: fea safety factor" in out and "FAIL: bending safety factor 2.67 < 3" in out, out
    assert sorted(p.name for p in (design / "v1" / "fea" / "arm").iterdir()) == ["fea.inp", "fea.json", "fea.png"]
    code, out = run(capsys, "fea", design / "v1", "--body", "arm", "--fix", "x<-5", "--load", "x>79:0,0,-5", "--calc", "beam --force 5 --length 80 --rect 10,4")
    assert code == 2 and "--fix x<-5 holds no node of arm" in out
