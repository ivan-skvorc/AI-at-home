"""cadkit.py, the cad-modeling skill's script: helpers offline, the loop end to end.

The offline tests run in Skill Review CI's backend environment, which has numpy
but neither trimesh, manifold3d nor openscad. The end-to-end group renders real
models and runs only where openscad, trimesh and manifold3d are present: in the
CAD sandbox image (docker/sandbox-cad/smoke.sh runs the same loop there) or a
local environment that has them. Every test writes under tmp_path.
"""

from __future__ import annotations

import ast
import contextlib
import hashlib
import importlib.util
import json
import math
import os
import re
import shutil
import struct
import subprocess
import sys
import threading
import time
import types
import zipfile
from pathlib import Path

import cadkit_support
import pytest
from cadkit_support import CADKIT, cadkit, poses

REPO_ROOT = Path(__file__).resolve().parents[2]


numpy_only = cadkit_support.numpy_only


def run(capsys, *argv) -> tuple[int, str, str]:
    code = cadkit.main([str(arg) for arg in argv])
    out, err = capsys.readouterr()
    return code, out, err


# ---------------------------------------------------------------- bodies


def test_bodies_come_from_the_bodies_line_and_comments_do_not_count():
    source = """
    // BODIES = ["old"];
    /* BODIES = ["older"];
    */
    part = "all";
    BODIES = ["base", "rest_2", "strut-a"];  // the bodies
    """
    assert cadkit._bodies_of(source, None) == ["base", "rest_2", "strut-a"]


def test_bodies_given_on_the_command_line_win_and_a_model_without_them_is_one_part():
    assert cadkit._bodies_of('BODIES = ["a", "b"];', "b, c") == ["b", "c"]
    assert cadkit._bodies_of("cube(10);", None) == []


@pytest.mark.parametrize(
    ("source", "message"),
    [
        ('BODIES = ["my part"];', "body name 'my part'"),
        ('BODIES = ["a.b"];', "body name 'a.b'"),
        (f'BODIES = ["{"x" * 41}"];', "at most 40"),
        ('BODIES = ["a", "a"];', "listed twice"),
    ],
)
def test_bad_or_repeated_body_names_are_refused(source, message):
    with pytest.raises(cadkit.Unusable, match=message):
        cadkit._bodies_of(source, None)


# ---------------------------------------------------------------- arguments


@pytest.mark.parametrize(("text", "bed"), [("250x210x220", [250, 210, 220]), ("180.5x180x180", [180.5, 180, 180])])
def test_a_bed_is_width_depth_height(text, bed):
    assert cadkit._parse_bed(text) == bed


@pytest.mark.parametrize("text", ["250x210", "250 x 210 x 220", "-1x2x3", "250x210x220mm"])
def test_a_malformed_bed_is_refused(text):
    with pytest.raises(cadkit.Unusable, match="WxDxH"):
        cadkit._parse_bed(text)


def test_sections_are_axis_value_planes(numpy_only):
    assert cadkit._parse_sections("z=5,y=0, x = -12.5 ", {}) == [("z", 5.0), ("y", 0.0), ("x", -12.5)]


@pytest.mark.parametrize(("text", "message"), [("w=1", "axis=value"), ("z=", "axis=value"), ("z=5;y=0", "axis=value"), (",".join(["z=1"] * 10), "at most 9")])
def test_malformed_sections_are_refused(numpy_only, text, message):
    with pytest.raises(cadkit.Unusable, match=message):
        cadkit._parse_sections(text, {})


def test_without_sections_the_planes_cut_the_middle_of_each_axis(numpy_only):
    import numpy as np

    meshes = {"a": types.SimpleNamespace(bounds=np.array([[0, 0, 0], [10, 20, 30]])), "b": types.SimpleNamespace(bounds=np.array([[-10, 0, 0], [0, 4, 4]]))}
    assert cadkit._parse_sections(None, meshes) == [("z", 15.0), ("y", 10.0), ("x", 0.0)]


def test_without_a_slicer_print_skips_slicing(tmp_path, monkeypatch):
    monkeypatch.setenv("PATH", str(tmp_path))
    assert "skipped" in cadkit._slice(tmp_path, [], [250, 210, 220])


# ---------------------------------------------------------------- poses


def test_without_a_poses_file_the_bodies_are_checked_as_modelled():
    assert cadkit._read_poses(None, ["a", "b"]) == {"poses": [{"name": "assembled"}], "ignore": [], "tolerance_mm3": 0.01}


@pytest.mark.parametrize(
    ("poses", "message"),
    [
        ("{not json", "poses.json"),
        ({}, "expected"),
        ({"poses": []}, "expected"),
        ({"poses": [{"place": {}}]}, "every pose has a name"),
        ({"poses": [{"name": "p", "spin": 1}]}, "unknown key"),
        ({"poses": [{"name": "p", "place": {"lid": []}}]}, "no body 'lid'"),
        ({"poses": [{"name": "p", "place": [{"translate": [0, 0, 1]}]}]}, "place maps each body"),
        ({"poses": [{"name": "p", "sweep": {"direction": [0, 0, 1], "from": 0, "to": 5}}]}, "name the moving body"),
        ({"poses": [{"name": "p", "sweep": {"body": "lid", "direction": [0, 0, 1], "from": 0, "to": 5}}]}, "name the moving body"),
        ({"poses": [{"name": "p", "sweep": [{"body": "a"}]}]}, "sweep is an object"),
        ({"poses": [{"name": "p"}], "ignore": ["a", "b"]}, "ignore is a list of body pairs"),
        ({"poses": [{"name": "p"}], "ignore": 5}, "ignore is a list of body pairs"),
    ],
)
def test_a_malformed_poses_file_is_refused_with_its_cause(tmp_path, poses, message):
    path = tmp_path / "poses.json"
    path.write_text(poses if isinstance(poses, str) else json.dumps(poses))
    with pytest.raises(cadkit.Unusable, match=message):
        cadkit._read_poses(path, ["a", "b"])


def _apply(matrix, point):
    return [round(float(v), 6) for v in (matrix @ [*point, 1.0])[:3]]


def test_placement_steps_follow_openscad(numpy_only):
    # rotate([x, y, z]) turns about X, then Y, then Z: (1, 0, 0) stays on X, then Z turns it to Y.
    assert _apply(cadkit._place([{"rotate": [90, 0, 90]}], "t"), [1, 0, 0]) == [0, 1, 0]
    # A turn about a point, and steps applied in the order listed.
    assert _apply(cadkit._place([{"rotate": [0, 0, 90], "about": [10, 0, 0]}], "t"), [20, 0, 0]) == [10, 10, 0]
    assert _apply(cadkit._place([{"translate": [10, 0, 0]}, {"rotate": [0, 0, 90]}], "t"), [0, 0, 0]) == [0, 10, 0]
    assert _apply(cadkit._place({"axis": [0, 0, 2], "angle": 180}, "t"), [1, 0, 0]) == [-1, 0, 0]


def test_a_sweep_has_one_state_per_step_both_ends_included(numpy_only):
    pose = {"name": "lift", "sweep": {"body": "lid", "direction": [0, 0, 2], "from": 0, "to": 30, "steps": 4}}
    states = cadkit._pose_states(pose, ["base", "lid"])
    assert [label for label, _ in states] == ["lift @ 0 mm", "lift @ 10 mm", "lift @ 20 mm", "lift @ 30 mm"]
    assert _apply(states[-1][1]["lid"], [0, 0, 0]) == [0, 0, 30]
    assert _apply(states[-1][1]["base"], [0, 0, 0]) == [0, 0, 0]
    with pytest.raises(cadkit.Unusable, match="steps must be"):
        cadkit._pose_states({**pose, "sweep": {**pose["sweep"], "steps": cadkit.MAX_SWEEP_STEPS + 1}}, ["base", "lid"])


# ---------------------------------------------------------------- versions


def test_each_render_takes_the_next_version_number(tmp_path):
    design = tmp_path / "outputs" / "design"
    assert cadkit._next_version(design).name == "v1"
    assert cadkit._next_version(design).name == "v2"
    assert sorted(p.name for p in design.iterdir()) == ["v1", "v2"]


def test_the_next_version_counts_folders_only(tmp_path):
    design = tmp_path / "design"
    for name in ("v1", "v2", "v10", "v3b", "version"):
        (design / name).mkdir(parents=True)
    (design / "v20").write_text("a file, not a version")
    assert cadkit._next_version(design).name == "v11"


def test_a_design_folder_means_its_newest_rendered_version(tmp_path):
    design = tmp_path / "design"
    for name in ("v2", "v9", "v10", "v11", "v12b"):
        (design / name).mkdir(parents=True)
    for name in ("v2", "v9", "v10", "v12b"):
        (design / name / "report.json").write_text("{}")
    # v11 has no report.json (a render that failed); v10 beats v9 by number, not by spelling.
    assert cadkit._version_dir(design) == (design / "v10").resolve()
    assert cadkit._version_dir(design / "v2") == (design / "v2").resolve()


def test_a_design_folder_without_a_version_says_how_to_make_one(tmp_path):
    with pytest.raises(cadkit.Unusable, match="no rendered version .* cadkit.py render model.scad --design"):
        cadkit._version_dir(tmp_path)


# ---------------------------------------------------------------- could not run


def _model(tmp_path) -> Path:
    model = tmp_path / "model.scad"
    model.write_text('part = "all";\nBODIES = ["a"];\nif (part == "a" || part == "all") cube(10);\n')
    return model


def test_a_missing_library_exits_2_with_an_error_line(tmp_path, capsys, monkeypatch):
    monkeypatch.setitem(sys.modules, "trimesh", None)
    code, out, err = run(capsys, "render", _model(tmp_path), "--design", tmp_path / "design")
    assert code == 2 and out == ""
    assert err.startswith("ERROR: trimesh is not installed here.") and "make sandbox-enable MODE=container IMAGE=cad" in err
    assert not (tmp_path / "design").exists()


def test_a_missing_openscad_exits_2_and_makes_no_version(tmp_path, capsys, monkeypatch, numpy_only):
    monkeypatch.setenv("PATH", str(tmp_path / "empty"))
    code, out, err = run(capsys, "render", _model(tmp_path), "--design", tmp_path / "design")
    assert code == 2 and out == ""
    assert err.startswith("ERROR: openscad is not installed here.") and "make sandbox-enable MODE=container IMAGE=cad" in err
    assert not (tmp_path / "design").exists()


def test_the_command_line_exits_2_with_an_error_line_on_stderr(tmp_path):
    # Without openscad on PATH this fails for trimesh or for openscad, whichever is missing first.
    empty = tmp_path / "empty"
    empty.mkdir()
    run_ = subprocess.run(
        [sys.executable, str(CADKIT), "render", str(_model(tmp_path)), "--design", str(tmp_path / "design")],
        capture_output=True,
        text=True,
        timeout=120,
        env={**os.environ, "PATH": str(empty), "PYTHONDONTWRITEBYTECODE": "1"},
        cwd=tmp_path,
    )
    assert run_.returncode == 2, run_.stderr
    assert run_.stdout == ""
    assert run_.stderr.startswith("ERROR: ") and "is not installed here" in run_.stderr
    assert not (tmp_path / "design").exists()


def test_a_missing_model_exits_2(tmp_path, capsys, numpy_only):
    code, out, err = run(capsys, "render", tmp_path / "missing.scad", "--design", tmp_path / "design")
    assert code == 2 and err.startswith("ERROR: ") and "does not exist" in err
    assert not (tmp_path / "design").exists()


# ---------------------------------------------------------------- study, testpiece, guide and the zip


@pytest.mark.parametrize(("text", "box"), [("0,0,0,30,20,15", ([0, 0, 0], [30, 20, 15])), ("-5,-2.5,0,5,2.5,1e1", ([-5, -2.5, 0], [5, 2.5, 10]))])
def test_a_box_is_two_corners(text, box):
    assert cadkit._parse_box(text) == box


@pytest.mark.parametrize(
    ("text", "message"),
    [("0,0,0,30,20", "six numbers"), ("0,0,0,a,20,15", "six numbers"), ("0,0,0,inf,1,1", "six numbers"), ("0,0,0,30,0,15", "larger than"), ("10,0,0,5,5,5", "larger than")],
)
def test_a_malformed_box_is_refused(text, message):
    with pytest.raises(cadkit.Unusable, match=message):
        cadkit._parse_box(text)


def test_a_bad_box_exits_2_before_anything_is_loaded(tmp_path, capsys):
    code, out, err = run(capsys, "testpiece", tmp_path, "--box", "0,0,0,1,1")
    assert code == 2 and out == "" and err.startswith("ERROR: --box '0,0,0,1,1': six numbers")


def test_a_study_parameter_is_a_name_and_values_each_with_a_safe_folder():
    assert cadkit._parse_param("r=8, 10,12.5", []) == ("r", [("8", "8"), ("10", "10"), ("12.5", "12.5")])
    # A value is what -D takes; its folder keeps safe characters only, so no value names a path.
    assert cadkit._parse_param('label="M3",-0.5,true', ["wall=2"])[1] == [('"M3"', "M3"), ("-0.5", "-0.5"), ("true", "true")]
    assert cadkit._parse_param("gap=..", [])[1] == [("..", "value")]


@pytest.mark.parametrize(
    ("text", "defines", "message"),
    [
        ("r", [], "name=v1,v2"),
        ("2r=1,2", [], "name=v1,v2"),
        ("r=1,,2", [], "a value is empty"),
        ("r=" + ",".join(str(v) for v in range(13)), [], "at most 12 values"),
        ("r=1,2", ["r=3"], "sets r, which --param varies"),
        ("r=1,../x", [], "without spaces or slashes"),
        ("r=1,a b", [], "without spaces or slashes"),
        ("r=1,1", [], "would share the folder 1"),
        ('r="a",a', [], "would share the folder a"),
    ],
)
def test_a_malformed_study_parameter_is_refused(text, defines, message):
    with pytest.raises(cadkit.Unusable, match=message):
        cadkit._parse_param(text, defines)


def test_a_bad_study_parameter_exits_2_and_makes_no_folder(tmp_path, capsys, numpy_only):
    code, out, err = run(capsys, "study", _model(tmp_path), "--design", tmp_path / "design", "--param", "r=1,../x")
    assert code == 2 and out == "" and "without spaces or slashes" in err
    assert not (tmp_path / "design").exists()


def test_assembly_steps_are_paragraphs_with_their_own_numbering_dropped(tmp_path):
    path = tmp_path / "steps.md"
    path.write_text(
        "# Assembly\n\n1. Push the pin\n   through the hole.\n\nStep 2: Turn it.\n- Snap the lid on.\n* Check it turns.\n\n2.5 mm spacer goes first.\n\n\n",
        encoding="utf-8",
    )
    # A list written without blank lines is still one step per item; a heading is not a step.
    assert cadkit._read_steps(path) == (["Push the pin through the hole.", "Turn it.", "Snap the lid on.", "Check it turns.", "2.5 mm spacer goes first."], False)


def test_assembly_steps_are_bounded(tmp_path):
    path = tmp_path / "steps.md"
    path.write_text("\n\n".join(["x" * 2000] + [f"part {i} goes in" for i in range(40)]), encoding="utf-8")
    steps, cut = cadkit._read_steps(path)
    assert cut and len(steps) == cadkit.MAX_STEPS and len(steps[0]) == cadkit.MAX_STEP_CHARS and steps[0].endswith("…")
    with pytest.raises(cadkit.Unusable, match="--steps"):
        cadkit._read_steps(tmp_path / "missing.md")


def test_a_body_page_lists_the_print_problems_that_name_the_body():
    problems = [
        "base starts at z=1.00, above the bed (z=0.00): it would print in mid-air",
        "base: 3 of 3000 samples thinner than 0.8 mm at x 0.0..1.0",
        "rest / base only 0.1 mm apart (< 0.3): may fuse",
        "baseplate has no flat face on the bed",
        "slicer says: Low bed adhesion / base.stl, strut.stl",
        "slicer says: Low bed adhesion / database.stl",
    ]
    assert cadkit._problems_of("base", problems) == [problems[0], problems[1], problems[2], problems[4]]


def test_the_checks_page_says_what_was_not_checked():
    lines = cadkit._check_lines(None, None, None)
    assert [line.split(";")[0] for line in lines] == ["Poses and sweeps: not checked", "Print: not checked"]


def test_the_checks_page_reads_the_check_print_and_export_results():
    check = {
        "clearance_mm": 0.3,
        "results": [
            {"pose": "seated", "state": "seated", "clashes": [], "gaps": [{"pair": ["a", "b"], "min_gap_mm": 0.5, "tight": False}]},
            {"pose": "swing", "state": "swing @ 0 deg", "clashes": [], "gaps": [{"pair": ["a", "b"], "min_gap_mm": 0.2, "tight": True}]},
            {"pose": "swing", "state": "swing @ 90 deg", "clashes": [{"pair": ["a", "b"], "overlap_mm3": 5.0, "where": "x 0.0..1.0"}], "gaps": []},
        ],
    }
    printed = {"version": "v1/print", "bed_mm": [250, 210, 220], "problems": ["a: bridge spans 20 mm"], "slicer": {"filament_g": "3.84", "time": "22m 17s", "settings": "0.4 mm nozzle"}}
    exported = {"verified": [{"file": "a.step", "ok": True}, {"file": "b.step", "ok": False, "problems": ["volume off"]}]}
    assert cadkit._check_lines(check, printed, exported) == [
        "Poses and sweeps: 3 states across 2 poses (1 sweeps), clearance 0.3 mm.",
        "Clash: a / b in pose swing, worst 5.0 mm3 at [swing @ 90 deg], x 0.0..1.0.",
        "Smallest gap: 0.2 mm, a / b at [swing @ 0 deg].",
        "Print check of v1/print on a 250 x 210 x 220 mm bed: 1 problems.",
        "Problem: a: bridge spans 20 mm",
        "Slicer, the whole plate in one print: 3.84 g, 22m 17s (0.4 mm nozzle).",
        "Export: 1 of 2 files read back as the bodies they came from.",
        "Mismatch: b.step: volume off",
    ]


def _delivery(tmp_path) -> Path:
    """A rendered version as files only: what the zip may take, a link out of it, and a report that names a path."""
    version = tmp_path / "outputs" / "stand" / "v2"
    (version / "print").mkdir(parents=True)
    (version / "views").mkdir()
    (tmp_path / "secret.png").write_bytes(b"not yours")
    body = {"file": "base.stl", "size_mm": [10, 20, 30], "volume_mm3": 6000.0, "solid_mass_g_pla": 7.4, "triangles": 12}
    (version / "report.json").write_text(json.dumps({"version": "v2", "bodies": {"base": body, "ghost": {"error": "empty", "file": "ghost.stl"}}}))
    (version / "print" / "report.json").write_text(json.dumps({"version": "v2/print", "bodies": {"base": body, "evil": {"file": "../../../secret.png"}}}))
    for name in ("base.stl", "print/base.stl", "base.step", "base-cq.step", "model.scad", "views/shaded.png", "notes.txt", "stand-v1.zip"):
        (version / name).write_bytes(name.encode() * 3)
    digest = {name: hashlib.sha256((version / name).read_bytes()).hexdigest() for name in ("base.stl", "base-cq.step")}
    proof = {"passed": True, "a": str(version / "base.stl"), "b": str(version / "base-cq.step"), "symmetric_difference_pct": 0.2}
    (version / "base-cq.compare.json").write_text(json.dumps({**proof, "a_sha256": digest["base.stl"], "b_sha256": digest["base-cq.step"]}))
    (version / "views" / "link.png").symlink_to(tmp_path / "secret.png")
    return version


def test_the_zip_takes_only_deliverables_inside_the_version_folder(tmp_path):
    version = _delivery(tmp_path)
    members = [arcname for _, arcname in cadkit._zip_members(version)]
    # The print layout's STLs before the assembled ones; no link, no ../ name, no notes, no older zip.
    assert members == ["print/base.stl", "base.step", "base-cq.step", "model.scad", "views/shaded.png", "report.json", "print/report.json"]
    # An editable STEP goes in only on a passing compare against this version's body, both files as they are now.
    proof = json.loads((version / "base-cq.compare.json").read_text())
    older = version.parent / "v1" / "base.stl"
    older.parent.mkdir()
    older.write_bytes(b"the v1 plate, 10 mm shorter")
    against = {
        "a failed compare": {"passed": False},
        "the print layout's STL": {"a": str(version / "print" / "base.stl"), "a_sha256": hashlib.sha256((version / "print" / "base.stl").read_bytes()).hexdigest()},
        "another version's STL": {"a": str(older), "a_sha256": hashlib.sha256(older.read_bytes()).hexdigest()},
        "an STL changed since": {"a_sha256": hashlib.sha256(b"before").hexdigest()},
    }
    for why, changed in against.items():
        (version / "base-cq.compare.json").write_text(json.dumps({**proof, **changed}))
        assert "base-cq.step" not in [arcname for _, arcname in cadkit._zip_members(version)], why
    (version / "base-cq.compare.json").write_text(json.dumps(proof))
    assert "base-cq.step" in [arcname for _, arcname in cadkit._zip_members(version)]
    (version / "base-cq.step").write_bytes(b"edited after its compare")
    assert "base-cq.step" not in [arcname for _, arcname in cadkit._zip_members(version)]


def test_a_body_in_pieces_is_a_solid_per_piece_each_with_the_voids_inside_it():
    # A wall (0) round a cavity (1) round a captive part (2), and a loose piece (3) beside them.
    volumes = [1728.0, -512.0, 64.0, 125.0]
    inside = {(0, 1), (0, 2)}
    assert cadkit._nest_shells(volumes, lambda outer, void: (outer, void) in inside) == [[0, 1], [2], [3]]
    # A cavity inside the captive part goes to the smallest shell that holds it, not to the wall.
    assert cadkit._nest_shells([1728.0, -512.0, 64.0, -8.0], lambda outer, void: (outer, void) in {(0, 1), (0, 2), (0, 3), (2, 3)}) == [[0, 1], [2, 3]]
    # A void that no shell holds stays alone, so the STEP check counts one solid too many.
    assert cadkit._nest_shells([100.0, -8.0], lambda outer, void: False) == [[0], [1]]


def test_the_zip_carries_a_manifest_and_reads_back_against_it(tmp_path):
    version = _delivery(tmp_path)
    entry = cadkit._write_zip(version, [{"file": "base.stl", "kind": "STL", "ok": True, "problems": []}])
    assert entry["ok"] and entry["file"] == "stand-v2.zip" and entry["files"] == 8
    with zipfile.ZipFile(version / "stand-v2.zip") as archive:
        names = archive.namelist()
        manifest = json.loads(archive.read("manifest.json"))
        assert names == [item["path"] for item in manifest["files"]] + ["manifest.json"]
        for item in manifest["files"]:
            assert item["sha256"] == hashlib.sha256(archive.read(item["path"])).hexdigest() == hashlib.sha256((version / item["path"]).read_bytes()).hexdigest()
            assert item["bytes"] == (version / item["path"]).stat().st_size
    assert (manifest["design"], manifest["version"], manifest["made_by"]) == ("stand", "v2", "cadkit.py export --zip")
    assert manifest["bodies"] == {"base": {"size_mm": [10, 20, 30], "volume_mm3": 6000.0, "solid_mass_g_pla": 7.4}}
    assert manifest["editable_step"] == {"base": {"file": "base-cq.step", "symmetric_difference_pct": 0.2}}
    assert manifest["checks"] == {"poses": "not run", "print": "not run", "export": {"files_read_back": 1, "mismatches": 0}}
    assert manifest["print"] is None and "nothing was printed" in manifest["limit"]
    assert not list(version.glob(".*.partial"))


def test_export_needs_something_to_write(tmp_path, capsys, numpy_only):
    version = _delivery(tmp_path)
    code, out, err = run(capsys, "export", version)
    assert code == 2 and out == "" and err.startswith("ERROR: choose --step, --3mf, --zip or several.")


@pytest.mark.parametrize(
    ("argv", "message"),
    [
        (["a.obj", "b.stl"], "A a.obj: compare reads .stl, .3mf (one body), .step or .stp."),
        (["a.stl", "b.stl"], "does not exist"),
        (["a.stl", "b.stl", "--tolerance", "0"], "--tolerance is a percentage"),
        (["a.stl", "b.stl", "--samples", "10"], "--samples is 100 to 50000"),
    ],
)
def test_compare_refuses_what_it_cannot_measure_before_loading_anything(tmp_path, capsys, argv, message):
    code, out, err = run(capsys, "compare", *[tmp_path / arg if arg.endswith((".obj", ".stl")) else arg for arg in argv])
    assert code == 2 and out == "" and err.startswith("ERROR: ") and message in err


# ---------------------------------------------------------------- end to end

E2E_MISSING = [name for name in ("trimesh", "manifold3d") if importlib.util.find_spec(name) is None] + ([] if shutil.which("openscad") else ["openscad"])
needs_cad = pytest.mark.skipif(bool(E2E_MISSING), reason=f"end to end needs {', '.join(E2E_MISSING)} (the CAD sandbox image has them)")

# Two 10 x 20 x 30 boxes side by side, `gap` apart; the print layout moves b 30 mm further.
TWO_BOXES = """
part = "all";
layout = "assembled";
BODIES = ["a", "b"];
gap = 0.5;
module place(name) { if (layout == "print" && name == "b") translate([30, 0, 0]) children(); else children(); }
if (part == "a" || part == "all") place("a") cube([10, 20, 30]);
if (part == "b" || part == "all") place("b") translate([10 + gap, 0, 0]) cube([10, 20, 30]);
"""

# A cube that slides and swings, and a cube 10 mm beyond it that stops it.
SLIDER = """
part = "all";
BODIES = ["slider", "stop"];
if (part == "slider" || part == "all") cube(10);
if (part == "stop" || part == "all") translate([20, 0, 0]) cube(10);
"""

# A beam on two posts (a 10 mm bridge) and an arm held on one side (a ledge), both flat on the bed.
BRIDGE_AND_LEDGE = """
part = "all";
layout = "assembled";
BODIES = ["bridge", "ledge"];
if (part == "bridge" || part == "all") union() { cube([5, 10, 10]); translate([15, 0, 0]) cube([5, 10, 10]); translate([0, 0, 9.9]) cube([20, 10, 3.1]); }
if (part == "ledge" || part == "all") translate([0, 30, 0]) union() { cube([10, 10, 20]); translate([0, 0, 17]) cube([25, 10, 3]); }
"""


def render(capsys, tmp_path, source, *extra):
    work = tmp_path / "workspace"
    work.mkdir(exist_ok=True)
    (work / "model.scad").write_text(source)
    design = tmp_path / "outputs" / "design"
    code, out, err = run(capsys, "render", work / "model.scad", "--design", design, *extra)
    return design, code, out, err


@needs_cad
def test_render_writes_each_body_and_the_preview_into_a_new_version(tmp_path, capsys):
    import trimesh

    design, code, out, err = render(capsys, tmp_path, TWO_BOXES, "--print-layout")
    assert code == 0, out + err
    version = design / "v1"
    assert {"model.scad", "a.stl", "b.stl", "assembly.glb", "report.json"} <= {p.name for p in version.iterdir()}
    assert {"a.stl", "b.stl", "report.json"} <= {p.name for p in (version / "print").iterdir()}
    report = json.loads((version / "report.json").read_text())
    for name in ("a", "b"):
        body = report["bodies"][name]
        assert body["watertight"] and body["shells"] == 1 and body["size_mm"] == [10, 20, 30] and body["volume_mm3"] == 6000
    assert report["assembled"]["clashes"] == [] and report["assembled"]["gaps"][0]["min_gap_mm"] == pytest.approx(0.5)
    # The print layout is the same file rendered with layout="print".
    assert trimesh.load(version / "print" / "b.stl").bounds[0][0] == pytest.approx(40.5)
    # The preview: one node per body, in metres, Y up.
    scene = trimesh.load(version / "assembly.glb")
    assert set(scene.graph.nodes_geometry) == {"a", "b"}
    assert scene.bounds.flatten().tolist() == pytest.approx([0, 0, -0.02, 0.0205, 0.03, 0], abs=1e-6)
    # The next render is the next version; v1 stays as it was.
    _, code, out, _ = render(capsys, tmp_path, TWO_BOXES)
    assert code == 0 and out.startswith("v2: 2/2 bodies rendered") and (design / "v2" / "a.stl").is_file()


@needs_cad
def test_a_body_with_nothing_drawn_is_a_render_error(tmp_path, capsys):
    design, code, out, _ = render(capsys, tmp_path, TWO_BOXES.replace('BODIES = ["a", "b"]', 'BODIES = ["a", "b", "ghost"]'))
    assert code == 2
    assert "ghost: ERROR" in out and "top level object is empty" in out
    assert "empty" in json.loads((design / "v1" / "report.json").read_text())["bodies"]["ghost"]["error"]


@needs_cad
def test_overlapping_bodies_fail_check_and_are_named(tmp_path, capsys):
    design, code, out, _ = render(capsys, tmp_path, TWO_BOXES, "-D", "gap=-2")
    assert code == 1
    assert "CLASH as modelled: a / b overlap 1200.0 mm3 at x 8.0..10.0 y 0.0..20.0 z 0.0..30.0" in out
    code, out, _ = run(capsys, "check", design)
    assert code == 1
    assert "CLASH a / b at [assembled]: 1200.0 mm3 at x 8.0..10.0 y 0.0..20.0 z 0.0..30.0" in out and "FAIL: 1 overlaps" in out
    assert json.loads((design / "v1" / "check.json").read_text())["clashes"] == 1
    # A pair listed under ignore may overlap.
    code, out, _ = run(capsys, "check", design, "--poses", poses(tmp_path, {"poses": [{"name": "glued"}], "ignore": [["b", "a"]]}))
    assert code == 0 and "PASS: no overlap in any state" in out


@needs_cad
def test_a_gap_passes_and_is_reported(tmp_path, capsys):
    design, code, _, _ = render(capsys, tmp_path, TWO_BOXES)
    assert code == 0
    code, out, _ = run(capsys, "check", design)
    assert code == 0
    assert "smallest gap: 0.5 mm, a / b at [assembled]" in out and "PASS: no overlap in any state" in out and "tight" not in out
    # Closer than the clearance asked for is reported, and is not a clash.
    code, out, _ = run(capsys, "check", design, "--clearance", "1")
    assert code == 0 and "tight a / b at [assembled]: gap 0.5 mm < 1.0 mm" in out


@needs_cad
def test_a_sweep_collision_is_caught_at_the_states_where_it_happens(tmp_path, capsys):
    design, code, _, _ = render(capsys, tmp_path, SLIDER)
    assert code == 0
    sweeps = {
        "poses": [
            {"name": "slide", "sweep": {"body": "slider", "direction": [1, 0, 0], "from": 0, "to": 20, "steps": 5}},
            # Swung clockwise about the stop's near edge line x = 15: clear at -30 degrees, into the stop from -60.
            {"name": "swing", "sweep": {"body": "slider", "axis": [0, 0, 1], "about": [15, 0, 0], "from": 0, "to": -90, "steps": 4}},
        ]
    }
    code, out, _ = run(capsys, "check", design, "--poses", poses(tmp_path, sweeps))
    assert code == 1
    result = json.loads((design / "v1" / "check.json").read_text())
    assert result["states"] == 9
    assert [r["state"] for r in result["results"] if r["clashes"]] == ["slide @ 15 mm", "slide @ 20 mm", "swing @ -60 deg", "swing @ -90 deg"]
    assert "CLASH slider / stop in 2 states, worst at [slide @ 20 mm]: 1000.0 mm3 at x 20.0..30.0" in out
    assert "CLASH slider / stop in 2 states, worst at [swing @ -90 deg]: " in out
    worst = next(r for r in result["results"] if r["state"] == "swing @ -90 deg")["clashes"][0]
    assert worst["overlap_mm3"] == pytest.approx(250, abs=0.1)
    # Touching at 10 mm is not an overlap, but it is the smallest gap.
    assert "smallest gap: 0.0 mm, slider / stop at [slide @ 10 mm]" in out


@needs_cad
def test_views_write_a_shaded_render_and_sections(tmp_path, capsys):
    pytest.importorskip("matplotlib")
    design, code, _, _ = render(capsys, tmp_path, SLIDER)
    assert code == 0
    code, out, _ = run(capsys, "views", design, "--sections", "z=5,x=25")
    assert code == 0 and "z=5 cuts slider/stop, x=25 cuts stop" in out
    folder = design / "v1" / "views"
    for name in ("shaded.png", "sections.png"):
        assert (folder / name).read_bytes()[:8] == b"\x89PNG\r\n\x1a\n", name
    # The design page's card shows the top-left quarter of a 1320 x 990 shaded.png, the iso view (ui/style.js).
    assert struct.unpack(">II", (folder / "shaded.png").read_bytes()[16:24]) == (1320, 990)
    swing = poses(tmp_path, {"poses": [{"name": "swing", "sweep": {"body": "slider", "axis": [0, 0, 1], "about": [15, 0, 0], "from": 0, "to": -90}}]})
    code, _, _ = run(capsys, "views", design, "--poses", swing, "--pose", "swing", "--at", "-90")
    assert code == 0 and (folder / "shaded-swing--90.png").is_file() and (folder / "sections-swing--90.png").is_file()


def test_a_section_draws_its_cut_as_one_artist():
    """A line artist for each segment of the cut took 1 GB for the 58,000 segments of a plate of 900 holes."""
    plt = pytest.importorskip("matplotlib.pyplot")
    trimesh = pytest.importorskip("trimesh")
    figure, ax = plt.subplots()
    ball = trimesh.creation.icosphere(subdivisions=3, radius=10)
    assert cadkit._draw_section(ax, {"ball": ball}, "z", 1.0) == ["ball"]
    # The one line left is the legend's; the cut is a collection, and it still sets the picture's limits.
    assert len(ax.lines) == 1 and len(ax.collections) == 1 and len(ax.collections[0].get_segments()) > 40
    assert ax.dataLim.x0 == pytest.approx(-math.sqrt(99), abs=0.2) and ax.dataLim.y1 == pytest.approx(math.sqrt(99), abs=0.2)
    plt.close(figure)


@needs_cad
def test_a_body_too_fine_for_a_step_says_what_works(tmp_path, capsys, monkeypatch):
    design, code, out, err = render(capsys, tmp_path, TWO_BOXES)
    monkeypatch.setattr(cadkit, "MAX_STEP_TRIANGLES", 10)
    code, out, err = run(capsys, "export", design, "--step")
    assert code == 2 and "a has 12 triangles (> 10)" in err and "lower $fn in model.scad and render again, or export --3mf" in err, out + err
    # A -D names a variable of the file, so cadkit refuses -D '$fn=64' and no message may advise it.
    with pytest.raises(cadkit.Unusable, match="write name=value"):
        cadkit._parsed("openscad", tmp_path / "model.scad", ["$fn=64"])
    assert "-D '$fn" not in CADKIT.read_text()
    assert run(capsys, "export", design, "--3mf")[0] == 0


@needs_cad
def test_print_flags_a_one_sided_ledge_and_passes_a_bridge(tmp_path, capsys):
    design, code, out, err = render(capsys, tmp_path, BRIDGE_AND_LEDGE, "--print-layout")
    assert code == 0, out + err
    code, out, _ = run(capsys, "print", design)
    assert code == 1
    assert "PROBLEM ledge: 150.0 mm2 flat ledge held on one side only" in out
    assert "PROBLEM bridge" not in out and "FAIL: 1 problems" in out
    result = json.loads((design / "v1" / "print" / "print.json").read_text())
    assert result["version"] == "v1/print"
    assert [r["kind"] for r in result["bodies"]["bridge"]["regions"]] == ["bridge"]
    assert [r["kind"] for r in result["bodies"]["ledge"]["regions"]] == ["ledge"]
    # The bridge is measured: a shorter limit than its 10 mm span flags it.
    code, out, _ = run(capsys, "print", design, "--max-bridge", "8")
    assert code == 1 and "PROBLEM bridge: bridge spans 10.0 mm (> 8.0)" in out


@needs_cad
def test_an_exact_45_degree_bevel_and_a_slightly_sloped_side_are_no_print_problem():
    import numpy as np
    import trimesh

    def stl(points):
        """The hull as an STL holds it: seven digits a number, so no face is exactly where it was drawn."""
        mesh = trimesh.convex.convex_hull(points)
        return trimesh.Trimesh(mesh.vertices.astype(np.float32), mesh.faces, process=False)

    rect = lambda half, z: [(x + 1 / 3, y + 0.1, z) for x in (-half, half) for y in (-half, half)]  # noqa: E731
    # fdm.md advises this bevel; one degree more is a real overhang.
    for rise, flagged in ((3, False), (3 / math.tan(math.radians(46)), True)):
        regions, _ = cadkit._overhang_regions(stl([*rect(20.123, 0), *rect(23.123, rise), *rect(23.123, 10.3)]), 45.0, 0.0)
        assert bool(regions) == flagged, rise
    # Beside the lower edge a ray straight up leaves through the sloped side a hair further on: no wall is thin there.
    assert cadkit._thin_walls(stl([*rect(20, 0), *rect(18, 20)]), 0.8)["below_min"] == 0
    assert cadkit._thin_walls(stl([*rect(20, 0), *rect(20, 0.6)]), 0.8)["below_min"] > 2000


@needs_cad
@pytest.mark.skipif(not (shutil.which("prusa-slicer") or shutil.which("PrusaSlicer")), reason="needs prusa-slicer (the CAD sandbox image has it)")
def test_print_slices_every_body_of_the_layout_on_one_plate(tmp_path, capsys):
    design, code, out, err = render(capsys, tmp_path, BRIDGE_AND_LEDGE, "--print-layout")
    assert code == 0, out + err
    code, out, _ = run(capsys, "print", design, "--slice")
    result = json.loads((design / "v1" / "print" / "print.json").read_text())
    sliced = result["slicer"]
    assert "error" not in sliced and (design / "v1" / "print" / "print.gcode").is_file()
    assert f"slicer: {sliced['filament_g']} g, {sliced['time']}" in out
    # The slicer's own warnings are problems like cadkit's own, and decide the exit status with them.
    assert [p for p in result["problems"] if p.startswith("slicer says: ")] == [f"slicer says: {w}" for w in sliced.get("warnings", [])]
    assert code == (1 if result["problems"] else 0)
    # Sliced file by file, the last body's G-code would replace the rest: the plate weighs more than the last body alone.
    (tmp_path / "workspace" / "ledge.scad").write_text(BRIDGE_AND_LEDGE)
    alone = tmp_path / "outputs" / "ledge"
    assert run(capsys, "render", tmp_path / "workspace" / "ledge.scad", "--design", alone, "--bodies", "ledge", "--print-layout")[0] == 0
    run(capsys, "print", alone, "--slice")
    ledge = json.loads((alone / "v1" / "print" / "print.json").read_text())["slicer"]
    assert float(sliced["filament_g"]) > 1.5 * float(ledge["filament_g"])


@needs_cad
def test_export_writes_a_3mf_with_every_body(tmp_path, capsys):
    pytest.importorskip("lxml")
    import trimesh

    design, code, _, _ = render(capsys, tmp_path, TWO_BOXES)
    assert code == 0
    code, out, _ = run(capsys, "export", design, "--3mf")
    assert code == 0 and "wrote bodies.3mf" in out
    scene = trimesh.load(design / "v1" / "bodies.3mf")
    assert len(scene.geometry) == 2 and sum(m.volume for m in scene.geometry.values()) == pytest.approx(12000)


@needs_cad
def test_export_writes_a_step_per_body_that_reads_back_as_the_solid(tmp_path, capsys):
    pytest.importorskip("OCP")
    from OCP.BRepGProp import BRepGProp
    from OCP.GProp import GProp_GProps
    from OCP.IFSelect import IFSelect_RetDone
    from OCP.STEPControl import STEPControl_Reader

    design, code, _, _ = render(capsys, tmp_path, TWO_BOXES)
    assert code == 0
    code, out, _ = run(capsys, "export", design, "--step")
    assert code == 0 and "wrote a.step, b.step" in out and "STEP files are faceted" in out
    reader = STEPControl_Reader()
    assert reader.ReadFile(str(design / "v1" / "a.step")) == IFSelect_RetDone
    reader.TransferRoots()
    props = GProp_GProps()
    BRepGProp.VolumeProperties_s(reader.OneShape(), props)
    assert props.Mass() == pytest.approx(6000, rel=0.01)


@needs_cad
def test_export_reads_every_file_back_and_zips_the_delivery(tmp_path, capsys):
    pytest.importorskip("OCP")
    pytest.importorskip("lxml")
    design, code, out, err = render(capsys, tmp_path, TWO_BOXES, "--print-layout")
    assert code == 0, out + err
    assert run(capsys, "views", design)[0] == 0
    code, out, err = run(capsys, "export", design, "--step", "--3mf", "--zip")
    assert code == 0, out + err
    version = design / "v1"
    assert "read back as written: a.stl, b.stl, print/a.stl, print/b.stl, a.step, b.step, bodies.3mf, design-v1.zip" in out
    assert "PASS: every file reads back as the body it came from" in out
    result = json.loads((version / "export.json").read_text())
    assert result["mismatches"] == 0 and [v["file"] for v in result["verified"]] == ["a.stl", "b.stl", "print/a.stl", "print/b.stl", "a.step", "b.step", "bodies.3mf"]
    step = next(v for v in result["verified"] if v["file"] == "a.step")
    assert (step["solids"], step["open_shells"]) == (1, 0) and step["volume_off_pct"] < 0.5 and step["box_off_mm"] <= 0.05
    assert next(v for v in result["verified"] if v["file"] == "bodies.3mf")["volumes_mm3"] == {"a": 6000, "b": 6000}
    with zipfile.ZipFile(version / "design-v1.zip") as archive:
        manifest = json.loads(archive.read("manifest.json"))
        assert archive.namelist() == ["print/a.stl", "print/b.stl", "bodies.3mf", "a.step", "b.step", "model.scad", "views/sections.png", "views/shaded.png", "report.json", "print/report.json", "manifest.json"]
        for item in manifest["files"]:
            assert hashlib.sha256(archive.read(item["path"])).hexdigest() == item["sha256"] == hashlib.sha256((version / item["path"]).read_bytes()).hexdigest()
    assert (manifest["design"], manifest["version"], manifest["bodies"]["a"]["volume_mm3"]) == ("design", "v1", 6000)
    assert manifest["checks"] == {"poses": "not run", "print": "not run", "export": {"files_read_back": 7, "mismatches": 0}}
    # A STEP that is not its body's: export says which file and why, and leaves no zip to deliver.
    shutil.copyfile(version / "b.step", version / "a.step")
    code, out, _ = run(capsys, "export", design, "--zip")
    assert code == 1
    assert "FAIL a.step: bounding box 10.500 mm off its mesh's (> 0.05 mm)" in out and "FAIL: 1 file does not read back as written" in out
    assert "zip not written, and the earlier design-v1.zip removed" in out and not (version / "design-v1.zip").exists()


# Bodies whose STEP is more than one shell: two loose cubes, a box with a cavity, and a cube held in a cavity.
PIECES = """
part = "all";
BODIES = ["pair", "hollow", "captive"];
if (part == "pair" || part == "all") { cube(5); translate([10, 0, 0]) cube(5); }
if (part == "hollow" || part == "all") translate([0, 20, 0]) difference() { cube(10); translate([2, 2, 2]) cube(6); }
if (part == "captive" || part == "all") translate([20, 20, 0]) { difference() { cube(12); translate([2, 2, 2]) cube(8); } translate([4, 4, 4]) cube(4); }
"""


@needs_cad
def test_a_body_in_pieces_exports_a_solid_per_piece_and_zips(tmp_path, capsys):
    pytest.importorskip("OCP")
    pytest.importorskip("lxml")
    design, code, out, err = render(capsys, tmp_path, PIECES)
    assert code == 0, out + err
    code, out, err = run(capsys, "export", design, "--step", "--3mf", "--zip")
    assert code == 0, out + err
    assert "read back as written: pair.stl, hollow.stl, captive.stl, pair.step, hollow.step, captive.step, bodies.3mf, design-v1.zip" in out
    steps = {v["file"]: v for v in json.loads((design / "v1" / "export.json").read_text())["verified"] if v["kind"] == "STEP"}
    # The captive cube is a solid of its own, not a second void that would take its volume off the box's.
    facts = {name: (v["solids"], v["shells"], v["mesh_pieces"], v["volume_mm3"]) for name, v in steps.items()}
    assert facts == {"pair.step": (2, 2, 2, 250), "hollow.step": (1, 2, 1, 784), "captive.step": (2, 3, 2, 1280)}
    for name in ("pair", "captive"):
        assert run(capsys, "compare", design / "v1" / f"{name}.stl", design / "v1" / f"{name}.step")[0] == 0


@needs_cad
def test_guide_writes_a_page_per_part_and_says_what_was_not_checked(tmp_path, capsys):
    pytest.importorskip("matplotlib")
    design, code, _, _ = render(capsys, tmp_path, TWO_BOXES, "--print-layout")
    assert code == 0
    # Nothing checked and no steps: every page is still there, each gap a line saying so. A "$" is text, not math.
    code, out, err = run(capsys, "guide", design, "--title", "Two $boxes$ for 5$")
    assert code == 0, out + err
    # Cover, parts, a page and a dimensioned drawing per body (roadmap item 78), assembly, checks.
    assert out.startswith("v1: guide.pdf written, 8 pages")
    assert "note: no check.json" in out and "note: no print.json" in out and "note: no --steps" in out
    pdf = (design / "v1" / "guide.pdf").read_bytes()
    assert pdf.startswith(b"%PDF") and len(re.findall(rb"/Type\s*/Page\b", pdf)) == 8
    assert not list((design / "v1").glob(".*.partial"))
    assert run(capsys, "check", design)[0] == 0
    run(capsys, "print", design)
    steps = tmp_path / "workspace" / "steps.md"
    steps.write_text("1. Stand a on the bench.\n\n2. Set b beside it, 0.5 mm away.\n")
    code, out, _ = run(capsys, "guide", design, "--steps", steps)
    assert code == 0 and "note:" not in out
    code, _, err = run(capsys, "guide", design, "--steps", tmp_path / "missing.md")
    assert code == 2 and err.startswith("ERROR: --steps")


@needs_cad
def test_study_renders_each_value_outside_the_versions_and_tabulates_them(tmp_path, capsys):
    pytest.importorskip("matplotlib")
    work = tmp_path / "workspace"
    work.mkdir()
    (work / "model.scad").write_text(TWO_BOXES)
    design = tmp_path / "outputs" / "design"
    code, out, err = run(capsys, "study", work / "model.scad", "--design", design, "--param", "gap=0.5,-2,0.1")
    assert code == 0, out + err
    lines = out.splitlines()
    assert lines[0].startswith("study gap: 3 values rendered in ") and lines[0].endswith(str(design / "studies" / "gap"))
    assert [line.split() for line in lines[2:6]] == [
        ["gap", "clashes", "smallest", "gap", "a", "mm3", "b", "mm3"],
        ["0.5", "0", "0.5", "6000", "6000"],
        ["-2", "1", "-", "6000", "6000"],
        ["0.1", "0", "0.1", "6000", "6000"],
    ]
    assert "passes: 0.5, 0.1 (every body a closed solid, no clash in any state)" in out
    # The study is no version: the design page's list stays as it was.
    assert sorted(p.name for p in design.iterdir()) == ["studies"]
    root = design / "studies" / "gap"
    assert (root / "-2" / "a.stl").is_file() and (root / "compare.png").read_bytes()[:8] == b"\x89PNG\r\n\x1a\n"
    study = json.loads((root / "study.json").read_text())
    assert [(r["value"], r["clashes"], r["passes"]) for r in study["results"]] == [("0.5", 0, True), ("-2", 1, False), ("0.1", 0, True)]
    # check and views take a value's folder like a version.
    code, out, _ = run(capsys, "check", root / "-2")
    assert code == 1 and out.startswith("studies/gap/-2: 1 states checked")
    # Run again under the same name, it replaces the last run; no value passing exits 1.
    code, out, _ = run(capsys, "study", work / "model.scad", "--design", design, "--param", "gap=-2,-1", "--section", "y=10")
    assert code == 1 and "no value passes" in out and "the y = 10 section" in out
    assert sorted(p.name for p in root.iterdir()) == ["-1", "-2", "compare.png", "model.scad", "study.json"]


@needs_cad
def test_testpiece_cuts_the_joint_out_of_each_body(tmp_path, capsys):
    design, code, _, _ = render(capsys, tmp_path, TWO_BOXES)
    assert code == 0
    # A slab across the gap between a (x 0..10) and b (x 10.5..20.5), 10 mm tall.
    code, out, err = run(capsys, "testpiece", design, "--box", "6,0,0,14.5,20,10")
    assert code == 0, out + err
    assert out.startswith("v1/test: 2 pieces cut by the box x 6.0..14.5 y 0.0..20.0 z 0.0..10.0")
    assert "  a: 4 x 20 x 10 mm, vol 800 mm3, ~1 g solid PLA, 13.3% of the body" in out
    assert "smallest gap: 0.5 mm, a / b" in out and "PASS: the pieces do not overlap" in out
    folder = design / "v1" / "test"
    result = json.loads((folder / "test.json").read_text())
    assert {name: piece["volume_mm3"] for name, piece in result["pieces"].items()} == {"a": 800, "b": 800}
    assert result["box_mm"] == [6, 0, 0, 14.5, 20, 10] and result["clashes"] == []
    code, out, _ = run(capsys, "views", folder)
    assert code == 0 and out.startswith("v1/test: views written")
    # By default a body the box misses is left out; a body named in --bodies must be cut.
    code, out, _ = run(capsys, "testpiece", design, "--box", "0,0,0,5,5,5")
    assert code == 0 and "1 piece cut" in out and "left out, the box misses them: b" in out
    code, out, err = run(capsys, "testpiece", design, "--box", "0,0,0,5,5,5", "--bodies", "a,b")
    assert code == 2 and out == ""
    assert err.startswith("ERROR: the box x 0.0..5.0 y 0.0..5.0 z 0.0..5.0 holds nothing of b (b spans x 10.5..20.5")
    assert sorted(p.name for p in folder.glob("*.stl")) == ["a.stl"]
    code, _, err = run(capsys, "testpiece", design, "--box", "0,0,0,5,5,5", "--bodies", "c")
    assert code == 2 and "no body 'c'" in err


@needs_cad
def test_compare_proves_a_step_against_its_stl_and_catches_another_solid(tmp_path, capsys):
    pytest.importorskip("OCP")
    design, code, _, _ = render(capsys, tmp_path, TWO_BOXES)
    assert code == 0 and run(capsys, "export", design, "--step")[0] == 0
    version = design / "v1"
    code, out, err = run(capsys, "compare", version / "a.stl", version / "a.step")
    assert code == 0, out + err
    assert "symmetric difference: 0.0 mm3, 0.00% of A" in out and "PASS: symmetric difference 0.00% < 1% of A" in out
    result = json.loads((version / "a.compare.json").read_text())
    assert result["passed"] and result["b_info"]["solids"] == 1 and result["max_deviation_mm"] < 0.01
    # b is a 6000 mm3 box beside a: the volumes agree, so only the symmetric difference and the deviation tell them apart.
    code, out, _ = run(capsys, "compare", version / "a.stl", version / "b.stl")
    assert code == 1 and "volume differs by +0.0 mm3 (0.00% of A)" in out and "FAIL: symmetric difference 200.00% >= 1% of A" in out
    # Every point of a's far face is 10.5 mm from b's near face, and b's far face as far from a.
    assert "largest surface deviation: 10.500 mm at (" in out


@needs_cad
def test_a_body_rebuilt_in_cadquery_is_proven_and_joins_the_zip(tmp_path, capsys):
    cq = pytest.importorskip("cadquery")
    pytest.importorskip("lxml")
    design, code, _, _ = render(capsys, tmp_path, TWO_BOXES)
    assert code == 0
    version = design / "v1"
    cq.exporters.export(cq.Workplane().box(10, 20, 30, centered=False), str(version / "a-cq.step"))
    # 1 mm short: compare fails it, so export leaves it out.
    cq.exporters.export(cq.Workplane().box(10.5, 20, 29, centered=False).translate((10, 0, 0)), str(version / "b-cq.step"))
    assert run(capsys, "compare", version / "a.stl", version / "a-cq.step")[0] == 0
    assert run(capsys, "compare", version / "b.stl", version / "b-cq.step")[0] == 1
    code, out, err = run(capsys, "export", design, "--3mf", "--zip")
    assert code == 0, out + err
    assert "b-cq.step left out of the zip: no passing compare. Run cadkit.py compare b.stl b-cq.step in this folder." in out
    with zipfile.ZipFile(version / "design-v1.zip") as archive:
        assert "a-cq.step" in archive.namelist() and "b-cq.step" not in archive.namelist()
        editable = json.loads(archive.read("manifest.json"))["editable_step"]
    assert list(editable) == ["a"] and editable["a"]["symmetric_difference_pct"] == pytest.approx(0, abs=0.01)
    # A 3MF holds both bodies: compare takes one solid per file.
    code, _, err = run(capsys, "compare", version / "a.stl", version / "bodies.3mf")
    assert code == 2 and "holds 2 bodies" in err


def test_non_finite_pose_numbers_cannot_pass_a_check(tmp_path):
    """NaN or inf in poses.json would place nothing or hide every overlap: refused as could-not-run."""
    bodies = ["a", "b"]
    cases = [
        {"poses": [{"name": "swing", "sweep": {"body": "a", "axis": [0, 0, 1], "from": "nan", "to": 10}}]},
        {"poses": [{"name": "swing", "sweep": {"body": "a", "axis": [0, 0, 1], "from": 0, "to": float("inf")}}]},
        {"poses": [{"name": "swing", "sweep": {"body": "a", "direction": [1, 0, 0], "from": 0, "to": 5, "steps": 2.5}}]},
        {"poses": [{"name": "seated"}], "tolerance_mm3": "inf"},
        {"poses": [{"name": "seated"}], "tolerance_mm3": -1},
    ]
    for index, data in enumerate(cases):
        path = tmp_path / f"poses{index}.json"
        path.write_text(json.dumps(data))
        with pytest.raises(cadkit.Unusable):
            poses = cadkit._read_poses(path, bodies)
            for pose in poses["poses"]:
                if pose.get("sweep"):
                    cadkit._sweep_values(pose["sweep"], "test")


# ---------------------------------------------------------------- the arithmetic cadkit does for the model (offline)

#: Warnings OpenSCAD printed for real files: each exits 0, yet the model is not what the file says. First the words of
#: 2021.01, then those that the image's 2026.12-RC2 words differently or adds.
DEFECTS = [
    "WARNING: x was assigned on line 2 but was overwritten in file t.scad, line 3",
    "WARNING: Ignoring unknown function 'bar' in file t.scad, line 8",
    "WARNING: Ignoring unknown variable 'y' in file t.scad, line 4",
    "WARNING: Ignoring unknown module 'foo' in file t.scad, line 5",
    "WARNING: Mixing 2D and 3D objects is not supported in file d.scad, line 6",
    "WARNING: Ignoring 2D child object for 3D operation in file d.scad, line 6",
    "WARNING: undefined operation (string + number) in file u.scad, line 1",
    "WARNING: variable diameter not specified as parameter in file c.scad, line 1",
    'WARNING: "x" was assigned on line 2 but was overwritten in file t.scad, line 3',
    'WARNING: Ignoring unknown variable "y" in file t.scad, line 4',
    'WARNING: unexpected argument "diameter" in file c.scad, line 1',
    "WARNING: begin is greater than the end, but step is positive in file r.scad, line 1",
    "WARNING: begin is smaller than the end, but step is negative in file r.scad, line 1",
    # A file it cannot read, and a list, a move or a size it cannot use: the shape is gone, or drawn as if that were not there.
    "WARNING: Can't open import file '/work/phone.stl', import() at line 1",
    "WARNING: Can't open DXF file '/work/gone.dxf'.",
    "WARNING: Can't open include file 'gone.scad'.",
    "WARNING: Can't find include file 'gone.scad'. in file i.scad, line 1",
    "WARNING: Can't open library 'gone.scad'.",
    "WARNING: The file '/work/gone.dat' couldn't be opened.",
    "WARNING: Bad range parameter in for statement: too many elements (4294967295) in file r.scad, line 1",
    "WARNING: Children index (1) out of bounds (1 children)",
    "WARNING: Point index 7 is out of bounds (from paths[0][3]) in file p.scad, line 1",
    'WARNING: Unable to convert translate(["a", 5, 0]) parameter to a vec3 or vec2 of numbers in file t.scad, line 1',
    "WARNING: Problem converting rotate(a=[0, undef, 0]) parameter in file t.scad, line 1",
    "WARNING: sqrt() parameter could not be converted in file s.scad, line 1",
    "WARNING: height when specified should be a number in file h.scad, line 1",
]


@pytest.mark.parametrize("line", DEFECTS)
def test_the_warnings_that_mean_a_defect_are_recognised(line):
    assert cadkit.DEFECT_WARNING.search(line)


@pytest.mark.parametrize(
    "line",
    [
        "DEPRECATED: The assign() module will be removed in future releases.",
        "WARNING: Normalized tree is growing past 200000 elements. Aborting normalization.",
        'WARNING: Unable to parse color "nocolor" in file c.scad, line 1',
        'WARNING: Unknown color name "nocolor" in file c.scad, line 1',
    ],
)
def test_warnings_that_do_not_change_the_shape_are_not_defects(line):
    assert not cadkit.DEFECT_WARNING.search(line)


def _version(tmp_path, name, bodies, source="cube(1);", defines=()):
    folder = tmp_path / "design" / name
    folder.mkdir(parents=True)
    (folder / "model.scad").write_text(source)
    (folder / "report.json").write_text(json.dumps({"version": name, "defines": list(defines), "bodies": bodies}))
    return folder


BOX = {"file": "a.stl", "size_mm": [10, 20, 30], "min_mm": [0, 0, 0], "max_mm": [10, 20, 30], "shells": 1, "volume_mm3": 6000, "solid_mass_g_pla": 7.4}


def test_a_render_says_what_changed_since_the_version_before(tmp_path):
    old = _version(tmp_path, "v1", {"a": BOX, "b": BOX, "gone": BOX})
    taller = {**BOX, "size_mm": [10, 20, 31], "max_mm": [10, 20, 31], "volume_mm3": 6200}
    new = _version(tmp_path, "v2", {"a": BOX, "b": taller, "c": BOX}, source="cube(2);")
    changes = cadkit._render_changes(new, json.loads((new / "report.json").read_text()), old)
    assert changes["previous"] == "v1" and not changes["same_source"]
    assert changes["bodies"] == {"a": "unchanged", "b": "10 x 20 x 31 mm (was 10 x 20 x 30), vol +200 mm3", "c": "new", "gone": "gone"}
    # The same file, the same -D values and the same bodies: the edit never reached model.scad.
    again = _version(tmp_path, "v3", {"a": BOX, "b": taller, "c": BOX}, source="cube(2);")
    assert cadkit._render_changes(again, json.loads((again / "report.json").read_text()), new)["same_source"]
    other_define = _version(tmp_path, "v4", {"a": BOX, "b": taller, "c": BOX}, source="cube(2);", defines=["r=3"])
    assert not cadkit._render_changes(other_define, json.loads((other_define / "report.json").read_text()), again)["same_source"]
    assert cadkit._render_changes(old, {}, None) == {}


def test_the_same_file_with_other_bodies_is_a_change_not_a_lost_edit(tmp_path):
    """An included file changed, or this render drew more bodies: model.scad is the same, the bodies are not."""
    old = _version(tmp_path, "v1", {"a": BOX})
    bigger = _version(tmp_path, "v2", {"a": {**BOX, "size_mm": [20, 20, 30], "volume_mm3": 12000}})
    changes = cadkit._render_changes(bigger, json.loads((bigger / "report.json").read_text()), old)
    assert not changes["same_source"] and changes["bodies"]["a"] == "20 x 20 x 30 mm (was 10 x 20 x 30), vol +6000 mm3"
    more = _version(tmp_path, "v3", {"a": {**BOX, "size_mm": [20, 20, 30], "volume_mm3": 12000}, "b": BOX})
    assert not cadkit._render_changes(more, json.loads((more / "report.json").read_text()), bigger)["same_source"]
    moved = _version(tmp_path, "v4", {"a": {**BOX, "min_mm": [0, 0, 0.7], "max_mm": [10, 20, 30.7]}})
    changes = cadkit._render_changes(moved, json.loads((moved / "report.json").read_text()), old)
    assert changes["bodies"] == {"a": "moved z +0.7 mm"} and not changes["same_source"]
    split = _version(tmp_path, "v5", {"a": {**BOX, "shells": 2}})
    assert cadkit._render_changes(split, json.loads((split / "report.json").read_text()), old)["bodies"]["a"] == "2 shell(s) (was 1)"


def test_a_defect_repeated_by_every_body_is_listed_once():
    lines = [
        "a: WARNING: Ignoring unknown module 'foo' in file m.scad, line 6",
        "b: WARNING: Ignoring unknown module 'foo' in file m.scad, line 6",
        "b: WARNING: Ignoring unknown variable 'w' in file m.scad, line 2",
        "a: DEPRECATED: assign",
    ]
    assert cadkit._defect_lines(lines, "print/") == ["print/a: WARNING: Ignoring unknown module 'foo' in file m.scad, line 6", "print/b: WARNING: Ignoring unknown variable 'w' in file m.scad, line 2"]


def _spec(tmp_path, requirements) -> Path:
    path = tmp_path / "spec.json"
    path.write_text(json.dumps({"requirements": requirements}))
    return path


def test_spec_checks_each_requirement_against_the_measured_bodies(tmp_path, capsys):
    version = _version(tmp_path, "v1", {"a": BOX, "b": {**BOX, "min_mm": [12, 0, 0], "max_mm": [22, 20, 30], "shells": 2}})
    spec = _spec(
        tmp_path,
        [
            {"id": "R1", "body": "a", "size": [10.4, 20, None]},
            {"id": "R2", "body": "b", "shells": 1},
            {"id": "R3", "assembly": True, "max_size": [25, 20, 30], "max_mass_g": 20},
            {"id": "R4", "body": "a", "volume_mm3": [5000, 7000], "closed": True},
        ],
    )
    code, out, _ = run(capsys, "spec", version, "--spec", spec)
    assert code == 1, out
    assert "SPEC OK   R1 a x 10 mm (want 10.4 ± 0.5)" in out and "SPEC FAIL R2 b 2 shell(s) (want 1)" in out
    assert "SPEC OK   R3 assembly x 22 mm (want at most 25)" in out and "SPEC OK   R3 assembly ~14.8 g solid PLA" in out
    assert "SPEC OK   R4 a vol 6000 mm3 (want 5000 to 7000)" in out and "FAIL: R2 do not hold" in out
    assert json.loads((version / "spec.json").read_text())["failed"] == ["R2"]
    # Out of tolerance on one axis is a FAIL; a body the spec names that does not exist is one too.
    spec = _spec(tmp_path, [{"id": "R1", "body": "a", "size": [None, None, 29], "tolerance": 0.2}, {"id": "R2", "body": "lid", "shells": 1}])
    code, out, _ = run(capsys, "spec", version, "--spec", spec)
    assert code == 1 and "SPEC FAIL R1 a z 30 mm (want 29 ± 0.2)" in out and "SPEC FAIL R2 lid: no such body" in out
    code, out, _ = run(capsys, "spec", version, "--spec", _spec(tmp_path, [{"id": "R1", "body": "a", "min_size": [5, 5, 5]}]))
    assert code == 0 and "PASS: every requirement holds" in out


@pytest.mark.parametrize(
    ("requirements", "message"),
    [
        ([], "expected"),
        ([{"id": "R1", "body": "a"}], "checks nothing"),
        ([{"id": "R1", "body": "a", "assembly": True, "shells": 1}], "name one"),
        ([{"id": "R1", "body": "a", "size": [1, 2]}], "three sizes"),
        ([{"id": "R1", "body": "a", "shells": 1}, {"id": "R1", "body": "a", "shells": 1}], "unique"),
        ([{"id": "R1", "body": "a", "colour": "red"}], "unknown key"),
        ([{"id": "R1", "assembly": True, "shells": 1}], "belong to one body"),
    ],
)
def test_a_malformed_spec_is_refused(tmp_path, capsys, requirements, message):
    version = _version(tmp_path, "v1", {"a": BOX})
    code, out, err = run(capsys, "spec", version, "--spec", _spec(tmp_path, requirements))
    assert code == 2 and message in err, err


def test_section_properties_match_the_textbook_for_a_plate_with_a_hole():
    # A 20 x 30 rectangle (u by v) with a 4 x 6 rectangular hole at its centre, drawn either way round.
    outer = [(0, 0), (20, 0), (20, 30), (0, 30), (0, 0)]
    hole = [(8, 12), (8, 18), (12, 18), (12, 12), (8, 12)]
    props = cadkit._section_properties([(outer, False), (hole, True)])
    assert props["area_mm2"] == pytest.approx(600 - 24)
    assert props["centroid"] == pytest.approx((10, 15))
    assert props["I_u"] == pytest.approx(20 * 30**3 / 12 - 4 * 6**3 / 12)  # about the u axis: v is the depth
    assert props["I_v"] == pytest.approx(30 * 20**3 / 12 - 6 * 4**3 / 12)
    assert (props["c_u"], props["c_v"]) == pytest.approx((15, 10))
    assert cadkit._section_properties([(list(reversed(outer)), False)])["area_mm2"] == pytest.approx(600)


@pytest.mark.parametrize(
    ("argv", "lines", "code"),
    [
        (["beam", "--force", "24.5", "--length", "40", "--rect", "10,4"], ["M = F L = 980.0 N mm", "53.33 mm4", "stress = M c / I = 36.75 MPa against 40 MPa", "= 4.083 mm (E 2.4 GPa)", "FAIL: bending safety factor 1.09 < 3"], 1),
        (["beam", "--force", "2", "--length", "40", "--rod", "8", "--material", "PETG"], ["stress = M c / I = 1.59 MPa against 35 MPa", "PASS: bending safety factor 21.99 >= 3"], 0),
        (["beam", "--force", "2", "--length", "40", "--inertia", "53.33", "--fibre", "2", "--across", "--cycled"], ["against 20 MPa", "PASS: bending safety factor 6.67 >= 5"], 0),
        (
            ["snap", "--length", "15", "--thick", "1.6", "--width", "6", "--deflect", "1", "--material", "PETG", "--taper"],
            ["strain = 0.92 y h / L^2 = 0.65 %", "P = b h^2 E e / (6 L) = 2.23 N", "= 2.84 N (mu 0.4, lead-in 30 deg)", "PASS"],
            0,
        ),
        (["snap", "--length", "8", "--thick", "2", "--width", "6", "--deflect", "1.5"], ["strain = 1.5 y h / L^2 = 7.03 % against 2 %", "FAIL: strain 7.03 % > 2 %"], 1),
        (
            ["pin", "--force", "100", "--diameter", "3", "--planes", "2", "--bearing", "4"],
            ["shear = F / (n pi d^2 / 4) = 100 / (2 x pi x 3^2 / 4) = 7.07 MPa against 25 MPa", "bearing on the printed hole = F / (d t) = 8.33 MPa", "PASS: the pin's safety factor 3.53 >= 3"],
            0,
        ),
        (["flex", "--thick", "0.8", "--bend", "30", "--length", "10"], ["= 2.09 % against 1.2 %", "L = h theta / (2 e) = 17.5 mm", "FAIL"], 1),
        (["flex", "--thick", "0.8", "--bend", "30", "--length", "10", "--material", "PETG"], ["= 2.09 % against 2.1 %", "PASS"], 0),
        (["beam", "--force", "5", "--length", "40", "--rect", "10,4", "--fatigue"], ["FAIL: bending safety factor 5.33 < 10"], 1),
        # A snap cycled a million times takes the repeated strain, as --cycled does.
        (["snap", "--length", "20", "--thick", "2", "--width", "6", "--deflect", "1.5", "--fatigue"], ["= 1.12 % against 1.2 % (many snaps)", "PASS"], 0),
        # A face too steep to slide is an answer, not bad input: the strain verdict stands.
        (["snap", "--length", "20", "--thick", "2", "--width", "6", "--deflect", "1.5", "--lead-angle", "70"], ["W: self-locking at 70 deg (mu 0.4 x tan a >= 1)", "PASS: strain 1.12 %"], 0),
        (["snap", "--length", "20", "--thick", "2", "--width", "6", "--deflect", "1.5", "--lead-angle", "90", "--friction", "0"], ["W: self-locking at 90 deg (a face square to the push)"], 0),
        # atan(1 / 0.4): rounding leaves mu tan a a hair under 1, which is still a face that locks.
        (["snap", "--length", "20", "--thick", "2", "--width", "6", "--deflect", "1.5", "--lead-angle", "68.19859051364818"], ["W: self-locking at 68.1986 deg"], 0),
    ],
)
def test_calc_shows_its_working_and_judges_it(capsys, argv, lines, code):
    got, out, err = run(capsys, "calc", *argv)
    assert got == code, out + err
    for line in lines:
        assert line in out, out


@pytest.mark.parametrize(
    ("argv", "message"),
    [
        (["beam", "--force", "2", "--length", "40"], "one section"),
        (["beam", "--force", "2", "--length", "40", "--rect", "10,4", "--rod", "3"], "one section"),
        (["beam", "--force", "2", "--rect", "10,4"], "needs --length"),
        (["beam", "--force", "-2", "--length", "40", "--rect", "10,4"], "positive"),
        (["beam", "--force", "2", "--length", "40", "--rect", "10"], "--rect takes 2"),
        (["snap", "--length", "8", "--thick", "2", "--width", "6", "--deflect", "1", "--friction", "1.5"], "--friction"),
        (["snap", "--length", "8", "--thick", "2", "--width", "6", "--deflect", "1", "--lead-angle", "95"], "--lead-angle"),
        (["pin", "--force", "10", "--diameter", "3", "--steel"], "needs --bearing"),
        (["pin", "--force", "10", "--diameter", "3", "--planes", "3"], "--planes"),
    ],
)
def test_calc_refuses_what_it_cannot_work_out(capsys, argv, message):
    code, out, err = run(capsys, "calc", *argv)
    assert code == 2 and message in err, err


def test_orientation_angles_read_back_as_the_same_turn(numpy_only):
    import numpy as np

    rng = np.random.default_rng(3)
    turns = [cadkit._rotation(rng.normal(size=3), float(rng.uniform(-180, 180))) for _ in range(40)]
    turns += [cadkit._step_matrix({"rotate": r}, "t") for r in ([0, 90, 0], [30, -90, 0], [90, 0, 0], [180, 0, 180], [0, 0, 0])]
    for turn in turns:
        angles = cadkit._openscad_angles(turn[:3, :3])
        assert np.allclose(cadkit._step_matrix({"rotate": angles}, "t")[:3, :3], turn[:3, :3], atol=2e-3), angles
    assert cadkit._openscad_angles(cadkit._step_matrix({"rotate": [90, 0, 0]}, "t")[:3, :3]) == [90, 0, 0]


@pytest.mark.parametrize(("text", "load"), [("0,40,120:24.5", {"body": None, "at": [0, 40, 120], "N": 24.5}), ("lid@-5,0,2.5:3", {"body": "lid", "at": [-5, 0, 2.5], "N": 3})])
def test_a_load_is_a_point_and_a_force(text, load):
    assert cadkit._parse_loads([text], ["lid", "base"]) == [load]


@pytest.mark.parametrize(("text", "message"), [("0,40:24", "x,y,z:N"), ("0,0,0:-3", "x,y,z:N"), ("arm@0,0,0:3", "no body")])
def test_a_malformed_load_is_refused(text, message):
    with pytest.raises(cadkit.Unusable, match=message):
        cadkit._parse_loads([text], ["lid", "base"])


# ---------------------------------------------------------------- the arithmetic, end to end


@needs_cad
def test_render_says_what_changed_and_fails_on_a_warning_that_is_a_defect(tmp_path, capsys):
    design, code, out, _ = render(capsys, tmp_path, TWO_BOXES)
    assert code == 0 and "since" not in out
    _, code, out, _ = render(capsys, tmp_path, TWO_BOXES)
    assert code == 0 and "WARNING: model.scad, the -D values and every body are the same as v1: the edit did not land" in out
    _, code, out, _ = render(capsys, tmp_path, TWO_BOXES.replace("gap = 0.5;", "gap = 1;"))
    assert code == 0 and "since v2: a unchanged; b moved x +0.5 mm" in out
    _, code, out, _ = render(capsys, tmp_path, TWO_BOXES.replace('cube([10, 20, 30]);\nif (part == "b"', 'cube([10, 20, 31]);\nif (part == "b"'))
    assert code == 0 and "a 10 x 20 x 31 mm (was 10 x 20 x 30), vol +200 mm3; b moved x -0.5 mm" in out
    _, code, out, _ = render(capsys, tmp_path, TWO_BOXES + "\nwidth = 3;\nwidth = 4;\nfoo();\n")
    assert code == 1 and "DEFECT: 2 OpenSCAD warning(s)" in out and "    a: WARNING: Ignoring unknown module 'foo'" in out
    report = json.loads((design / "v5" / "report.json").read_text())
    assert len(report["defect_warnings"]) == 2 and report["since"]["previous"] == "v4"


@needs_cad
def test_section_measures_the_cut_of_each_body(tmp_path, capsys):
    holed = TWO_BOXES.replace('place("a") cube([10, 20, 30]);', 'place("a") difference() { cube([10, 20, 30]); translate([5, 10, -1]) cylinder(d = 4, h = 32, $fn = 64); }')
    design, code, out, _ = render(capsys, tmp_path, holed)
    assert code == 0, out
    code, out, _ = run(capsys, "section", design, "--at", "x=15,z=10")
    assert code == 0, out
    # b cut across x: 20 wide in y, 30 deep in z.
    assert "b @ x=15: area 600.0 mm2, centroid (y 10.00, z 15.00); about y: I 45000.0 mm4, c 15.00, Z 3000.0 mm3; about z: I 20000.0 mm4, c 10.00, Z 2000.0 mm3" in out
    assert "a @ x=15: cuts nothing" in out
    line = next(line for line in out.splitlines() if line.strip().startswith("a @ z=10"))
    assert "1 hole(s): d4.00 at (5.0, 10.0)" in line and "area 187.5 mm2" in line
    saved = json.loads((design / "v1" / "section.json").read_text())["sections"]
    assert {(s["plane"], s["body"], s["cut"]) for s in saved} == {("x=15", "a", False), ("x=15", "b", True), ("z=10", "a", True), ("z=10", "b", True)}


# An L: a post with an arm out at the top, a ledge when it stands as drawn.
ELL = """
part = "all";
layout = "assembled";
BODIES = ["ell"];
PLACE
if (part == "ell" || part == "all") place("ell") union() { cube([10, 10, 40]); translate([0, 0, 36]) cube([30, 10, 4]); }
"""


@needs_cad
def test_orient_finds_a_flat_way_down_and_its_line_prints_clean(tmp_path, capsys):
    design, code, out, _ = render(capsys, tmp_path, ELL.replace("PLACE", "module place(name) { children(); }"), "--print-layout")
    code, out, _ = run(capsys, "print", design / "v1" / "print")
    assert code == 1 and "PROBLEM" in out  # standing as drawn, the arm is a ledge
    code, out, _ = run(capsys, "orient", design, "--body", "ell")
    assert code == 0, out
    first = out.splitlines()[1]
    assert "unsupported 0 mm2" in first and "bed contact 480 mm2" in first, out
    branch = out.splitlines()[2].strip()
    assert branch.startswith('else if (name == "ell") translate([') and branch.endswith("children();")
    assert "now (print/ell): bed contact 100 mm2" in out
    # Pasted into place() as printed, the body lies flat and print passes.
    pasted = 'module place(name) { if (layout != "print") children(); ' + branch + " }"
    design, code, out, _ = render(capsys, tmp_path, ELL.replace("PLACE", pasted), "--print-layout")
    assert code == 0, out
    code, out, _ = run(capsys, "print", design / "v2" / "print")
    assert code == 0, out
    assert json.loads((design / "v1" / "orient-ell.json").read_text())["candidates"][0]["unsupported_mm2"] == 0


@needs_cad
def test_stability_finds_the_pose_and_the_load_that_tip_it(tmp_path, capsys):
    design, code, out, _ = render(capsys, tmp_path, TWO_BOXES)
    code, out, _ = run(capsys, "check", design, "--stability")
    assert code == 0 and "PASS: stands in every state" in out and "smallest margin: 10 mm at [assembled]" in out
    code, out, _ = run(capsys, "check", design, "--stability", "--load", "60,10,30:50")
    assert code == 1 and "TIPS at [assembled]" in out and "FAIL: tips in 1 states" in out
    # A load on a body moves with it: b stacked on a and slid out past a's edge tips the pair.
    stacked = {"name": "b out", "place": {"b": [{"translate": [-10.5, 0, 31]}]}, "sweep": {"body": "b", "direction": [1, 0, 0], "from": 0, "to": 40, "steps": 5}}
    lift = poses(tmp_path, {"poses": [stacked]})
    code, out, _ = run(capsys, "check", design, "--poses", lift, "--stability", "--load", "b@15,10,30:40")
    assert code == 1 and "TIPS at [b out @ 40 mm]: the centre of mass" in out, out
    stability = json.loads((design / "v1" / "stability.json").read_text())
    assert len(stability["results"]) == 5 and stability["loads"][0]["body"] == "b"
    # The 40 N rides on b, so the centre of mass follows b out step by step.
    xs = [row["centre_of_mass_mm"][0] for row in stability["results"]]
    assert xs == sorted(xs) and xs[-1] - xs[0] > 30
    code, _, err = run(capsys, "check", design, "--load", "0,0,0:1")
    assert code == 2 and "--load goes with --stability" in err


# ---------------------------------------------------------------- what the review of the new commands found


def test_spec_holds_a_size_exactly_at_its_tolerance(tmp_path, capsys):
    lid = {**BOX, "size_mm": [100.3, 60, 3], "max_mm": [100.3, 60, 3]}
    version = _version(tmp_path, "v1", {"lid": lid})
    code, out, _ = run(capsys, "spec", version, "--spec", _spec(tmp_path, [{"id": "R1", "body": "lid", "size": [100.4, None, 3.1], "tolerance": 0.1}]))
    assert code == 0 and "SPEC OK   R1 lid z 3 mm (want 3.1 ± 0.1)" in out, out


def test_spec_does_not_weigh_an_assembly_with_an_open_body(tmp_path, capsys):
    open_box = {k: v for k, v in BOX.items() if k not in ("volume_mm3", "solid_mass_g_pla")}
    version = _version(tmp_path, "v1", {"a": BOX, "shell": open_box})
    code, out, _ = run(capsys, "spec", version, "--spec", _spec(tmp_path, [{"id": "M1", "assembly": True, "max_mass_g": 50}]))
    assert code == 1 and "SPEC FAIL M1 assembly ~unknown g" in out, out


def test_a_hole_reads_as_the_file_drew_it():
    pytest.importorskip("shapely")

    def polygon(d, sides, at=(0.0, 0.0)):
        return [(at[0] + d / 2 * math.cos(2 * math.pi * k / sides), at[1] + d / 2 * math.sin(2 * math.pi * k / sides)) for k in range(sides)] + [(at[0] + d / 2, at[1])]

    assert cadkit._hole_text(polygon(4, 64, (5, 10))) == "d4.00 at (5.0, 10.0)"
    assert cadkit._hole_text(polygon(3, 5)) == "d3.00 5-sided, 2.43 across flats, at (0.0, 0.0)"
    assert cadkit._hole_text(polygon(6.35, 6)) == "d6.35 6-sided, 5.50 across flats, at (0.0, 0.0)"
    # A mesh cut leaves points along the straight edges, and the ring can start at any of them.
    hexagon = polygon(6.35, 6)[:-1]
    cut = [q for k, p in enumerate(hexagon) for q in (p, tuple((a + b) / 2 for a, b in zip(p, hexagon[(k + 1) % 6])), tuple((3 * a + b) / 4 for a, b in zip(p, hexagon[(k + 1) % 6])))]
    for start in range(len(cut)):
        ring = cut[start:] + cut[:start]
        assert cadkit._hole_text([*ring, ring[0]]) == "d6.35 6-sided, 5.50 across flats, at (0.0, 0.0)", start
    assert cadkit._hole_text([(25, 7.5), (30, 7.5), (30, 12.5), (25, 12.5), (25, 7.5)]) == "5 x 5 slot at (27.5, 10.0)"
    assert cadkit._hole_text([(0, 0), (12, 0), (12, 4), (0, 4), (0, 0)]) == "12 x 4 slot at (6.0, 2.0)"


def test_a_bad_plane_names_the_flag_it_came_from(numpy_only):
    with pytest.raises(cadkit.Unusable, match="--at 'q5'"):
        cadkit._parse_sections("z=5,q5", {}, "--at")


OPEN_AND_SHUT = """
part = "all";
BODIES = ["base", "shell"];
if (part == "base" || part == "all") cube(10);
// A box with its +x side left off: every cut across it is an open U.
if (part == "shell" || part == "all") translate([20, 0, 0]) polyhedron(
    [[0, 0, 0], [40, 0, 0], [40, 40, 0], [0, 40, 0], [0, 0, 40], [40, 0, 40], [40, 40, 40], [0, 40, 40]],
    [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [3, 2, 6, 7], [0, 3, 7, 4]]);
"""


@needs_cad
def test_an_open_body_is_not_measured_as_if_it_were_solid(tmp_path, capsys):
    design, code, out, _ = render(capsys, tmp_path, OPEN_AND_SHUT)
    assert code == 1 and "NOT A CLOSED SOLID" in out, out
    code, out, _ = run(capsys, "section", design, "--at", "z=5", "--bodies", "shell")
    assert code == 0 and "shell @ z=5: the cut does not close" in out, out
    code, out, err = run(capsys, "check", design, "--stability")
    assert code == 2 and "body shell is not a closed solid" in err, out + err
    # Alone, the check has no clash part to refuse it, so the tipping check says it cannot weigh the body.
    design, code, out, _ = render(capsys, tmp_path, OPEN_AND_SHUT, "--bodies", "shell")
    code, out, _ = run(capsys, "check", design, "--stability")
    assert code == 2 and "stability not checked: shell is not a closed solid" in out, out


@needs_cad
def test_a_change_in_an_included_file_or_the_print_layout_is_seen(tmp_path, capsys):
    work = tmp_path / "workspace"
    work.mkdir()
    (work / "dims.scad").write_text("size = 10;")
    design, code, out, _ = render(capsys, tmp_path, 'include <dims.scad>\npart = "all";\nBODIES = ["part"];\ncube(size);\n')
    (work / "dims.scad").write_text("size = 20;")
    _, code, out, _ = render(capsys, tmp_path, 'include <dims.scad>\npart = "all";\nBODIES = ["part"];\ncube(size);\n')
    assert "since v1: part 20 x 20 x 20 mm (was 10 x 10 x 10), vol +7000 mm3" in out and "did not land" not in out, out
    dropped = TWO_BOXES.replace("translate([30, 0, 0]) children();", "translate([30, 0, 0]) { children(); mouse_ears(); }")
    _, code, out, _ = render(capsys, tmp_path, dropped, "--print-layout")
    assert code == 1 and "DEFECT: 1 OpenSCAD warning(s)" in out and "    print/b: WARNING: Ignoring unknown module 'mouse_ears'" in out, out


@needs_cad
@pytest.mark.parametrize(
    ("body", "before", "after"),
    [
        ("translate([30 - at, 10, -1]) cylinder(d = 4, h = 7, $fn = 32); translate([30 + at, 10, -1]) cylinder(d = 4, h = 7, $fn = 32);", "10", "10.1"),
        ('translate([30, 10, 4.4]) linear_extrude(1) text("OOOO", size = 8, halign = "center", valign = "center", spacing = at);', "1", "1.02"),
    ],
    ids=["two holes", "cut letters"],
)
def test_cuts_that_moved_apart_are_seen_and_an_equal_body_is_not(tmp_path, capsys, body, before, after):
    """Both leave the box, the volume and the centre of mass as they were, which is all that report.json holds of a place."""
    source = f'include <dims.scad>\npart = "all";\nBODIES = ["plate"];\ndifference() {{ cube([60, 20, 5]); {body} }}\n'
    work = tmp_path / "workspace"
    work.mkdir()
    for at in (before, after, after):
        (work / "dims.scad").write_text(f"at = {at};")
        design, code, out, err = render(capsys, tmp_path, source)
        assert code == 0, out + err
    reports = [json.loads((design / version / "report.json").read_text()) for version in ("v1", "v2", "v3")]
    sizes = ("size_mm", "min_mm", "center_of_mass_mm", "volume_mm3")
    assert [reports[0]["bodies"]["plate"][key] for key in sizes] == [reports[1]["bodies"]["plate"][key] for key in sizes]
    assert reports[1]["since"]["bodies"] == {"plate": "reshaped inside the same box (volume and centre of mass as before)"}
    where = reports[1]["since"]["where"]["plate"]
    assert where["added"] and where["removed"] and not reports[1]["since"]["same_source"]
    # Rendered again without a change, it is the same body.
    assert reports[2]["since"]["bodies"] == {"plate": "unchanged"} and "the edit did not land" in out
    # A body that is no closed solid has no volume and no centre of mass, so nothing is said of them.
    for version in ("v1", "v2"):
        for key in ("volume_mm3", "center_of_mass_mm"):
            del reports[int(version[1]) - 1]["bodies"]["plate"][key]
        (design / version / "report.json").write_text(json.dumps(reports[int(version[1]) - 1]))
    assert cadkit._render_changes(design / "v2", reports[1], design / "v1")["bodies"] == {"plate": "reshaped inside the same box"}


@needs_cad
def test_a_body_that_moved_and_changed_its_shape_says_both(tmp_path, capsys):
    """The move alone would hide a hole that went elsewhere in the same edit. Where it went is given on the moved body."""
    source = 'include <dims.scad>\npart = "all";\nBODIES = ["plate", "ball"];\n'
    source += 'if (part == "plate" || part == "all") translate([0, 0, up]) difference() { cube([40, 20, 5]); translate([hole, 10, -1]) cylinder(d = 8, h = 7, $fn = 32); }\n'
    source += 'if (part == "ball" || part == "all") translate([up, 100, 0]) sphere(d = 33.3, $fn = 64);\n'
    work = tmp_path / "workspace"
    work.mkdir()
    for up, hole in ((0, 10), (2.3, 25), (7, 25)):
        (work / "dims.scad").write_text(f"up = {up}; hole = {hole};")
        design, code, out, err = render(capsys, tmp_path, source)
        assert code == 0, out + err
    since = [json.loads((design / version / "report.json").read_text())["since"] for version in ("v2", "v3")]
    assert since[0]["bodies"] == {"plate": "moved z +2.3 mm and reshaped", "ball": "moved x +2.3 mm"}
    assert list(since[0]["where"]) == ["plate"]
    added, removed = (since[0]["where"]["plate"][side] for side in ("added", "removed"))
    assert [part["where"] for part in added + removed] == ["x 6.0..14.0 y 6.0..14.0 z 2.3..7.3", "x 21.0..29.0 y 6.0..14.0 z 2.3..7.3"]
    # A move alone stays one, whatever the file's rounding at the new place.
    assert since[1]["bodies"] == {"plate": "moved z +4.7 mm", "ball": "moved x +4.7 mm"} and "where" not in since[1]


@needs_cad
def test_the_float_noise_of_another_writer_is_no_change(tmp_path):
    """The same body from another OpenSCAD has other bytes and points a few nanometres off; a file that is gone or open is not compared."""
    import numpy as np
    import trimesh

    old = _version(tmp_path, "v1", {"a": BOX, "b": BOX})
    new = _version(tmp_path, "v2", {"a": BOX, "b": BOX})
    ball = trimesh.creation.icosphere(subdivisions=4, radius=30)
    ball.export(old / "a.stl")
    ball.vertices += np.random.default_rng(1).uniform(-4e-6, 4e-6, ball.vertices.shape)
    ball.export(new / "a.stl")
    (new / "b.stl").write_bytes((new / "a.stl").read_bytes())
    assert (old / "a.stl").read_bytes() != (new / "a.stl").read_bytes()
    assert cadkit._render_changes(new, json.loads((new / "report.json").read_text()), old)["bodies"] == {"a": "unchanged", "b": "unchanged"}


@needs_cad
def test_a_finer_curve_is_located_in_one_pass():
    """A ball drawn again with another $fn leaves a sliver for each crossing of the two surfaces.

    Measured one by one, these 1,500 took 16 s, and the 27,000 of a ball of 181,000 triangles were not done after four minutes.
    """
    import trimesh

    def moved(subdivisions):
        ball = trimesh.creation.icosphere(subdivisions=subdivisions, radius=30)
        turned = ball.copy()
        turned.apply_transform(trimesh.transformations.rotation_matrix(0.3, [1, 2, 3]))
        return cadkit._to_manifold("b", turned) - cadkit._to_manifold("a", ball)

    coarse = moved(3)
    largest = sorted(((part.volume(), part.bounding_box()) for part in coarse.decompose()), key=lambda part: -part[0])
    pieces = cadkit._largest_pieces(coarse, 3)
    assert [volume for volume, _ in pieces] == pytest.approx([volume for volume, _ in largest[:3]], rel=1e-5)
    assert pieces[0][1] == pytest.approx(list(largest[0][1]), abs=1e-4)
    fine = moved(5)
    started = time.monotonic()
    parts = cadkit._located_parts(fine)
    assert len(parts) == 1 and parts[0]["mm3"] == pytest.approx(6.6, abs=0.2)
    assert time.monotonic() - started < 8, "the slivers are measured one by one"
    assert cadkit._largest_pieces(coarse - coarse, 2) == [] and cadkit._located_parts(coarse - coarse) == []


TETRA = """
part = "all";
BODIES = ["tet"];
rotate([20, 35, 50]) polyhedron([[0, 0, 0], [40, 0, 0], [0, 40, 0], [0, 0, 40]], [[0, 1, 2], [0, 3, 1], [0, 2, 3], [1, 3, 2]]);
"""

PLATE = """
part = "all";
BODIES = ["plate"];
rotate([13.37, 27.71, 41.13]) union() { cube([180, 150, 4]); translate([0, 0, 4]) cube([10, 150, 20]); }
"""


@needs_cad
def test_orient_lays_a_single_triangle_or_a_large_tilted_face_flat(tmp_path, capsys):
    design, code, out, _ = render(capsys, tmp_path, TETRA)
    code, out, _ = run(capsys, "orient", design, "--body", "tet")
    first = out.splitlines()[1]
    assert code == 0 and "bed contact 0 mm2" not in first and "unsupported 0 mm2" in first, out
    design, code, out, _ = render(capsys, tmp_path, PLATE)
    code, out, _ = run(capsys, "orient", design, "--body", "plate")
    first = out.splitlines()[1]
    assert code == 0 and "bed contact 27000 mm2, unsupported 0 mm2, height 24 mm" in first, out


@needs_cad
@pytest.mark.parametrize(
    ("body", "line"),
    [
        ("translate([0, 0, 20 * sqrt(2)]) rotate([0, 45, 0]) cube([40, 30, 40], center = true);", "rests on an edge or a point"),
        # OpenSCAD draws both with one narrow flat facet at the bottom, which a nudge rolls off.
        ("translate([0, 0, 20]) sphere(r = 20, $fn = 96);", "under 5: a nudge knocks it over"),
        ("translate([0, 0, 15]) rotate([0, 90, 0]) cylinder(r = 15, h = 100, $fn = 120);", "under 5: a nudge knocks it over"),
    ],
)
def test_a_body_that_rolls_or_balances_does_not_stand(tmp_path, capsys, body, line):
    design, code, out, _ = render(capsys, tmp_path, f'part = "all";\nBODIES = ["thing"];\n{body}\n')
    code, out, _ = run(capsys, "check", design, "--stability")
    assert code == 1 and line in out and "FAIL: tips in 1 states" in out, out


@needs_cad
def test_a_body_that_fails_again_unchanged_is_a_lost_edit_and_a_moved_hole_is_not(tmp_path, capsys):
    failing = 'part = "all";\nBODIES = ["a", "b"];\nif (part == "a" || part == "all") cube(5);\nif (part == "b" || part == "all") square(5);\n'
    render(capsys, tmp_path, failing)
    _, code, out, _ = render(capsys, tmp_path, failing)
    assert "the edit did not land" in out, out
    work = tmp_path / "workspace"
    plate = 'include <dims.scad>\npart = "all";\nBODIES = ["plate"];\ndifference() { cube([60, 20, 5]); translate([hx, 10, -1]) cylinder(d = 4, h = 10, $fn = 32); }\n'
    (work / "dims.scad").write_text("hx = 10;")
    render(capsys, tmp_path, plate)
    (work / "dims.scad").write_text("hx = 40;")
    _, code, out, _ = render(capsys, tmp_path, plate)
    assert "since v3: plate reshaped inside the same box (centre of mass x -0.32 mm)" in out and "did not land" not in out, out


@needs_cad
def test_a_print_layout_change_is_seen_and_its_defects_count_once(tmp_path, capsys):
    work = tmp_path / "workspace"
    work.mkdir()
    model = 'include <lay.scad>\npart = "all";\nlayout = "assembled";\nBODIES = ["a"];\nif (part == "a" || part == "all") place("a") cube([20, 10, 5]);\nfoo();\n'
    (work / "lay.scad").write_text('module place(name) { if (layout == "print") translate([0, 0, 0]) children(); else children(); }')
    design, code, out, _ = render(capsys, tmp_path, model, "--print-layout")
    assert code == 1 and "DEFECT: 1 OpenSCAD warning(s)" in out and "print/" not in out.split("DEFECT")[1], out
    (work / "lay.scad").write_text('module place(name) { if (layout == "print") translate([50, 0, 20]) rotate([0, 90, 0]) children(); else children(); }')
    _, code, out, _ = render(capsys, tmp_path, model, "--print-layout")
    assert "print/a 5 x 10 x 20 mm (was 20 x 10 x 5)" in out and "did not land" not in out, out


@needs_cad
def test_a_plane_between_the_pieces_of_a_closed_body_cuts_nothing(tmp_path, capsys):
    pins = 'part = "all";\nBODIES = ["pins"];\ncube(10); translate([0, 0, 20]) cube(10); translate([30, 0, 0]) cube(10);\n'
    design, code, out, _ = render(capsys, tmp_path, pins)
    code, out, _ = run(capsys, "section", design, "--at", "z=15,x=20")
    assert code == 0 and "pins @ z=15: cuts nothing" in out and "pins @ x=20: cuts nothing" in out, out


@needs_cad
@pytest.mark.parametrize(
    ("body", "code", "line"),
    [
        # One piece: a flat foot in front and a leg whose edge rests on the desk behind; it stands between them.
        (
            "union() { cube([70, 30, 4]); translate([0, 30, 0]) rotate([-25, 0, 0]) translate([0, -4, 0]) cube([70, 4, 110]); translate([0, 95, 0]) rotate([35, 0, 0]) cube([70, 4, 72]); }",
            0,
            "PASS: stands in every state",
        ),
        # A rod on the line between two facets: no face lies flat.
        ("translate([0, 0, 10]) rotate([90, 0, 0]) cylinder(r = 10, h = 40, center = true, $fn = 64);", 1, "rests on an edge or a point"),
    ],
)
def test_edge_contacts_count_and_a_round_side_does_not(tmp_path, capsys, body, code, line):
    design, _, out, _ = render(capsys, tmp_path, f'part = "all";\nBODIES = ["thing"];\n{body}\n')
    got, out, _ = run(capsys, "check", design, "--stability")
    assert got == code and line in out, out


@needs_cad
def test_section_names_each_hole_as_the_file_drew_it(tmp_path, capsys):
    """A default d3 (5 sides), an M3 nut trap, a square, an octagon and a smooth hole, through one plate."""
    plate = (
        'part = "all";\nBODIES = ["plate"];\n'
        "difference() { cube([60, 20, 5]);\n"
        "  translate([5, 10, -1]) cylinder(d = 3, h = 10);\n"
        "  translate([15, 10, -1]) cylinder(d = 6.35, h = 10, $fn = 6);\n"
        "  translate([25, 7.5, -1]) cube([5, 5, 10]);\n"
        "  translate([35, 10, -1]) cylinder(d = 10, h = 10, $fn = 8);\n"
        "  translate([47, 10, -1]) cylinder(d = 8, h = 10, $fn = 64); }\n"
    )
    design, code, out, _ = render(capsys, tmp_path, plate)
    code, out, _ = run(capsys, "section", design, "--at", "z=2.5")
    assert (
        code == 0
        and ("5 hole(s): d3.00 5-sided, 2.43 across flats, at (5.0, 10.0), d6.35 6-sided, 5.50 across flats, at (15.0, 10.0), 5 x 5 slot at (27.5, 10.0), d10.00 8-sided, 9.24 across flats, at (35.0, 10.0), d8.00 at (47.0, 10.0)") in out
    ), out


# ---------------------------------------------------------------- holes, gaps, references and shells (FORK.md §61)


def _fake_shell(faces, volume, box):
    """A closed shell as trimesh would give it, from its triangles: what the genus and the shell list read."""
    import numpy as np

    faces = np.asarray(faces, dtype=np.int64)
    edges = np.unique(np.sort(faces[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2), axis=1), axis=0)
    return types.SimpleNamespace(faces=faces, edges_unique=edges, is_watertight=True, volume=volume, bounds=np.asarray(box, dtype=float))


TETRA_FACES = [(0, 1, 2), (0, 3, 1), (0, 2, 3), (1, 3, 2)]


def _torus_faces(n: int, m: int) -> list[tuple[int, int, int]]:
    """A quad grid wrapped round both ways, two triangles a quad: V = nm, E = 3nm, F = 2nm, so V - E + F = 0."""
    faces = []
    for i in range(n):
        for j in range(m):
            a, b, c, d = i * m + j, i * m + (j + 1) % m, (i + 1) % n * m + (j + 1) % m, (i + 1) % n * m + j
            faces += [(a, b, c), (a, c, d)]
    return faces


def test_through_holes_are_the_genus_of_each_closed_shell_summed(numpy_only):
    whole = types.SimpleNamespace(is_watertight=True)
    tetra = _fake_shell(TETRA_FACES, 10.0, [[0, 0, 0], [1, 1, 1]])
    ring = _fake_shell(_torus_faces(6, 4), 200.0, [[0, 0, 0], [10, 10, 2]])
    assert cadkit._shell_genus(tetra) == 0 and cadkit._shell_genus(ring) == 1
    assert cadkit._shell_facts(whole, [ring, tetra, ring])["through_holes"] == 2
    # Two tetrahedra sharing one corner, read as one shell: V - E + F = 3, so no hole count is honest.
    pinched = _fake_shell(TETRA_FACES + [(0, 4, 5), (0, 6, 4), (0, 5, 6), (4, 6, 5)], 20.0, [[0, 0, 0], [2, 2, 2]])
    assert cadkit._shell_genus(pinched) is None and "through_holes" not in cadkit._shell_facts(whole, [pinched])
    # An open body is not counted at all.
    assert "through_holes" not in cadkit._shell_facts(types.SimpleNamespace(is_watertight=False), [tetra])


def test_a_body_in_pieces_says_where_each_shell_is_largest_first(numpy_only):
    whole = types.SimpleNamespace(is_watertight=True)
    plate = _fake_shell(TETRA_FACES, 6000.0, [[0, 0, 0], [60, 40, 8]])
    stray = _fake_shell(TETRA_FACES, 27.0, [[70, 0, 6], [73, 3, 9]])
    void = _fake_shell(TETRA_FACES, -216.0, [[2, 2, 2], [8, 8, 8]])
    info = {"shells": 3, **cadkit._shell_facts(whole, [stray, void, plate])}
    assert cadkit._shell_lines(info) == (
        "\n    shells, largest first: 6000 mm3 at x 0.0..60.0 y 0.0..40.0 z 0.0..8.0; void 216 mm3 at x 2.0..8.0 y 2.0..8.0 z 2.0..8.0\n      27 mm3 at x 70.0..73.0 y 0.0..3.0 z 6.0..9.0"
        "\n    SEALED void of 216 mm3 at x 2.0..8.0 y 2.0..8.0 z 2.0..8.0: it prints as infill; open it to the outside if it must stay empty"
    )
    # At most four on two lines, the rest counted; one shell says nothing.
    many = {"shells": 6, **cadkit._shell_facts(whole, [stray] * 6)}
    assert cadkit._shell_lines(many).count(" mm3 at ") == 4 and cadkit._shell_lines(many).endswith("; and 2 more")
    assert cadkit._shell_lines({"shells": 1, **cadkit._shell_facts(whole, [plate])}) == ""


def test_a_reference_body_is_drawn_and_checked_but_never_made():
    assert cadkit._made_names(["base", "ref_tablet", "lid"]) == ["base", "lid"]
    # Every body a reference, or a file without BODIES: the render still draws what it has.
    assert cadkit._made_names(["ref_a"]) == ["ref_a"] and cadkit._made_names([]) == []
    info = {"volume_mm3": 1000.0, "solid_mass_g_pla": 1.2}
    assert cadkit._volume_text("ref_tablet", info) == "vol 1000 mm3, reference, not printed"
    assert cadkit._volume_text("base", info) == "vol 1000 mm3, ~1.2 g solid PLA"
    with pytest.raises(cadkit.Unusable, match="every body in v1 is a reference"):
        cadkit._made({"ref_a": object()}, Path("v1"))


def test_the_zip_and_its_manifest_leave_a_reference_out(tmp_path):
    version = _delivery(tmp_path)
    tablet = {"file": "ref_tablet.stl", "size_mm": [250, 180, 7], "volume_mm3": 300000.0, "solid_mass_g_pla": 372.0, "triangles": 12}
    for report in (version / "report.json", version / "print" / "report.json"):
        data = json.loads(report.read_text())
        data["bodies"]["ref_tablet"] = tablet
        report.write_text(json.dumps(data))
    for name in ("ref_tablet.stl", "print/ref_tablet.stl", "ref_tablet.step"):
        (version / name).write_bytes(b"a tablet")
    members = cadkit._zip_members(version)
    assert [arcname for _, arcname in members if "ref_" in arcname] == []
    manifest = cadkit._manifest(version, members, [])
    assert list(manifest["bodies"]) == ["base"] and manifest["references"] == ["ref_tablet"]


def test_spec_leaves_a_reference_out_of_the_assembly(tmp_path, capsys):
    tablet = {**BOX, "size_mm": [250, 180, 7], "min_mm": [-100, 0, 0], "max_mm": [150, 180, 7], "solid_mass_g_pla": 372.0}
    version = _version(tmp_path, "v1", {"a": BOX, "ref_tablet": tablet})
    code, out, _ = run(capsys, "spec", version, "--spec", _spec(tmp_path, [{"id": "R1", "assembly": True, "max_size": [20, 20, 40], "max_mass_g": 10}]))
    assert code == 0 and "SPEC OK   R1 assembly x 10 mm (want at most 20)" in out and "SPEC OK   R1 assembly ~7.4 g solid PLA" in out, out
    # A reference is still a body a requirement can name, so its modelled size can be checked against the product's.
    code, out, _ = run(capsys, "spec", version, "--spec", _spec(tmp_path, [{"id": "R2", "body": "ref_tablet", "size": [250, 180, 7]}]))
    assert code == 0, out


def test_spec_counts_through_holes_from_the_render(tmp_path, capsys):
    open_plate = {k: v for k, v in BOX.items() if k not in ("volume_mm3", "solid_mass_g_pla")}
    version = _version(tmp_path, "v1", {"plate": {**BOX, "through_holes": 4}, "open": open_plate})
    spec = _spec(tmp_path, [{"id": "R1", "body": "plate", "through_holes": 4}, {"id": "R2", "body": "plate", "through_holes": 3}, {"id": "R3", "body": "open", "through_holes": 0}])
    code, out, _ = run(capsys, "spec", version, "--spec", spec)
    assert code == 1, out
    assert "SPEC OK   R1 plate 4 through-hole(s) (want 4)" in out and "SPEC FAIL R2 plate 4 through-hole(s) (want 3)" in out
    assert "SPEC FAIL R3 open through-holes not counted: the body is not a closed solid" in out


def test_spec_holds_a_gap_in_its_range_as_modelled_and_over_a_pose(tmp_path, capsys):
    version = _version(tmp_path, "v1", {"box": BOX, "lid": BOX, "pin": BOX})
    report = json.loads((version / "report.json").read_text())
    report["assembled"] = {"clashes": [], "gaps": [{"pair": ["box", "lid"], "min_gap_mm": 0.25, "tight": True, "search_mm": 2.0}]}
    (version / "report.json").write_text(json.dumps(report))
    results = [
        {"pose": "lift", "state": "lift @ 0 mm", "clashes": [], "gaps": [{"pair": ["box", "lid"], "min_gap_mm": 0.6, "tight": False}]},
        {"pose": "lift", "state": "lift @ 5 mm", "clashes": [], "gaps": [{"pair": ["box", "lid"], "min_gap_mm": 0.4, "tight": False}]},
        {"pose": "jam", "state": "jam", "clashes": [{"pair": ["lid", "box"], "overlap_mm3": 3.5, "where": "x 0.0..1.0"}], "gaps": []},
        {"pose": "glued", "state": "glued", "clashes": [], "gaps": []},
        {"pose": "far", "state": "far", "clashes": [], "gaps": [{"pair": ["box", "pin"], "min_gap_mm": None, "tight": False, "search_mm": 2.0}]},
    ]
    (version / "check.json").write_text(json.dumps({"clearance_mm": 0.3, "results": results}))
    pair = {"pair": ["lid", "box"]}
    requirements = [
        {"id": "G1", **pair, "gap": [0.2, 0.35]},
        {"id": "G2", **pair, "gap": [0.1, 0.2]},
        {"id": "G3", **pair, "gap": [0.3, 0.5]},
        {"id": "G4", **pair, "pose": "lift", "gap": [0.2, 0.5]},
        {"id": "G5", **pair, "pose": "jam", "gap": [0.2, 0.5]},
        {"id": "G6", **pair, "pose": "open", "gap": [0.2, 0.5]},
        {"id": "G7", "pair": ["box", "pin"], "pose": "far", "gap": [0.2, 0.5]},
        {"id": "G8", **pair, "pose": "glued", "gap": [0, 0.1]},
    ]
    code, out, _ = run(capsys, "spec", version, "--spec", _spec(tmp_path, requirements))
    assert code == 1, out
    # As modelled, from report.json: inside the range, looser than it, tighter than it.
    assert "SPEC OK   G1 lid / box gap 0.25 mm at [as modelled] (want 0.2 to 0.35)" in out
    assert "SPEC FAIL G2 lid / box gap 0.25 mm at [as modelled] (want 0.1 to 0.2): too loose" in out
    assert "SPEC FAIL G3 lid / box gap 0.25 mm at [as modelled] (want 0.3 to 0.5): too tight" in out
    # Over a pose, from check.json: the smallest gap of every state, and an overlap is no gap at all.
    assert "SPEC OK   G4 lid / box gap 0.4 mm at [lift @ 5 mm] (want 0.2 to 0.5)" in out
    assert "SPEC FAIL G5 lid / box overlap 3.5 mm3 at [jam] (want a gap of 0.2 to 0.5)" in out
    assert "SPEC FAIL G6 lid / box: no pose 'open' in check.json; its poses are ['far', 'glued', 'jam', 'lift']" in out
    assert "SPEC FAIL G7 box / pin gap over 2 mm at [far] (want 0.2 to 0.5): too loose" in out
    assert "SPEC FAIL G8 lid / box gap not measured at [glued]: the pair is under ignore" in out
    (version / "check.json").unlink()
    code, out, _ = run(capsys, "spec", version, "--spec", _spec(tmp_path, [requirements[3]]))
    assert code == 1 and "no check.json in this version; run cadkit.py check with --poses first" in out


def test_spec_matches_each_listed_hole_by_its_d_and_centre(tmp_path, capsys, monkeypatch):
    pytest.importorskip("shapely")
    from shapely.geometry import Polygon

    def circle(d, at, sides=32):
        return [(at[0] + d / 2 * math.cos(2 * math.pi * k / sides), at[1] + d / 2 * math.sin(2 * math.pi * k / sides)) for k in range(sides)]

    holes = [circle(3.4, (8, 8)), circle(3.4, (52, 8)), circle(3.4, (8, 32)), circle(3.0, (52, 32)), circle(10, (30, 20))]
    cuts, planes = [Polygon([(0, 0), (60, 0), (60, 40), (0, 40)], holes=holes)], []
    monkeypatch.setattr(cadkit, "_spec_mesh", lambda version, name, info, cache: "the plate's mesh")
    monkeypatch.setattr(cadkit, "_section_regions", lambda mesh, axis, value: planes.append((mesh, axis, value)) or cuts)
    version = _version(tmp_path, "v1", {"plate": BOX})
    listed = [{"d": 3.4, "centre": [8, 8]}, {"d": 3.4, "centre": [52, 8]}, {"d": 3.4, "centre": [8, 32]}, {"d": 3.4, "centre": [52, 32]}]
    spec = _spec(tmp_path, [{"id": "R6", "body": "plate", "at": "z=3", "holes": listed}, {"id": "R7", "body": "plate", "at": "z = 3", "holes": [{"d": 3.4}, {"d": 3.4}], "exact": True}])
    code, out, _ = run(capsys, "spec", version, "--spec", spec)
    assert code == 1 and planes == [("the plate's mesh", "z", 3.0)] * 2, out
    assert "SPEC OK   R6 plate hole d3.4 at (8, 8) @ z=3: d3.40 at (8.0, 8.0)" in out
    # The fourth is drawn 0.4 mm small: named, with the hole found nearest to where it belongs.
    assert "SPEC FAIL R6 plate hole d3.4 at (52, 32) @ z=3: none within 0.2 mm (nearest d3.00 at (52.0, 32.0))" in out
    # Two listed by size alone take two of the three that size; the third is one too many, the d10 no concern of R7.
    assert out.count("SPEC OK   R7 plate hole d3.4 @ z=3") == 2 and "SPEC FAIL R7 plate extra hole d3.40 at (8.0, 32.0) @ z=3: not listed" in out
    assert "d10" not in out and json.loads((version / "spec.json").read_text())["failed"] == ["R6", "R7"]
    cuts.clear()
    code, out, _ = run(capsys, "spec", version, "--spec", _spec(tmp_path, [{"id": "R6", "body": "plate", "at": "z=30", "holes": listed[:1]}]))
    assert code == 1 and "SPEC FAIL R6 plate @ z=30: the plane cuts nothing of the body, so no hole is found" in out


@pytest.mark.parametrize(
    ("requirement", "message"),
    [
        ({"id": "R1", "body": "a", "through_holes": -1}, "whole number"),
        ({"id": "R1", "body": "a", "through_holes": 1.5}, "whole number"),
        ({"id": "R1", "body": "a", "holes": [{"d": 3}]}, '"at": "z=3"'),
        ({"id": "R1", "body": "a", "at": "z=3", "holes": []}, "holes is a list"),
        ({"id": "R1", "body": "a", "at": "z=3", "holes": [{"d": 3, "at": [1, 2]}]}, "each hole is"),
        ({"id": "R1", "body": "a", "at": "z=3", "holes": [{"d": 0}]}, "more than 0"),
        ({"id": "R1", "body": "a", "at": "z=3", "holes": [{"d": 3, "centre": [1]}]}, "centre is two numbers"),
        ({"id": "R1", "body": "a", "at": "w=3", "holes": [{"d": 3}]}, "is one plane"),
        ({"id": "R1", "body": "a", "exact": True, "shells": 1}, "beside holes"),
        ({"id": "R1", "pair": ["a", "a"], "gap": [0.1, 0.2]}, "two different bodies"),
        ({"id": "R1", "pair": ["a", "b"], "gap": [0.3, 0.2]}, "least <= most"),
        ({"id": "R1", "pair": ["a", "b"], "gap": 0.2}, "[least, most]"),
        ({"id": "R1", "pair": ["a", "b"]}, "checks nothing"),
        ({"id": "R1", "body": "a", "gap": [0.1, 0.2]}, 'go with a "pair"'),
        ({"id": "R1", "pair": ["a", "b"], "gap": [0.1, 0.2], "size": [1, 1, 1]}, "checks its gap only"),
        ({"id": "R1", "pair": ["a", "b"], "gap": [0.1, 0.2], "body": "a"}, "name one"),
        ({"id": "R1", "assembly": True, "through_holes": 1}, "through_holes belong to one body"),
        ({"id": "R1", "body": "a", "size": [1, 1, 1], "tolerance": -0.1}, "tolerance is 0 or more"),
        ({"id": "R1", "body": "a", "at": "z=3", "holes": [{"d": 3}], "hole_tolerance": -1}, "hole_tolerance is 0 or more"),
        ({"id": "R1", "body": "a", "at": "z=3", "holes": [{"d": 3}], "tolerance": 0.5}, 'holes take "hole_tolerance"'),
        ({"id": "R1", "body": "a", "shells": 1, "hole_tolerance": 0.3}, 'hole_tolerance goes with "holes"'),
    ],
)
def test_a_malformed_hole_or_gap_requirement_is_refused(tmp_path, capsys, requirement, message):
    version = _version(tmp_path, "v1", {"a": BOX})
    code, out, err = run(capsys, "spec", version, "--spec", _spec(tmp_path, [requirement]))
    assert code == 2 and message in err, err


# A plate with two holes through and one blind, a block with two that cross, a ring, a box with a sealed cavity,
# and a lid with a stray cube beside it.
TOPOLOGY = """
part = "all";
BODIES = ["plate", "cross", "ring", "hollow", "lid"];
$fn = 24;
if (part == "plate" || part == "all") difference() { cube([40, 20, 6]);
  translate([10, 10, -1]) cylinder(d = 4, h = 8); translate([20, 10, -1]) cylinder(d = 4, h = 8); translate([30, 10, 2]) cylinder(d = 4, h = 8); }
if (part == "cross" || part == "all") translate([50, 0, 0]) difference() { cube(20);
  translate([10, 10, -1]) cylinder(d = 6, h = 22); translate([-1, 10, 10]) rotate([0, 90, 0]) cylinder(d = 6, h = 22); }
if (part == "ring" || part == "all") translate([90, 10, 2]) rotate_extrude() translate([6, 0]) circle(r = 2);
if (part == "hollow" || part == "all") translate([0, 30, 0]) difference() { cube(10); translate([2, 2, 2]) cube(6); }
if (part == "lid" || part == "all") translate([0, 50, 0]) { cube([30, 20, 2]); translate([40, 0, 0]) cube(3); }
"""


@needs_cad
def test_render_counts_through_holes_and_says_where_each_shell_is(tmp_path, capsys):
    design, code, out, err = render(capsys, tmp_path, TOPOLOGY)
    assert code == 0, out + err
    report = json.loads((design / "v1" / "report.json").read_text())
    assert {name: body["through_holes"] for name, body in report["bodies"].items()} == {"plate": 2, "cross": 3, "ring": 1, "hollow": 0, "lid": 0}
    assert "lid: 43 x 20 x 3 mm, vol 1227 mm3, ~1.5 g solid PLA, 2 separate shells, 24 triangles\n    shells, largest first: 1200 mm3 at x 0.0..30.0 y 50.0..70.0 z 0.0..2.0; 27 mm3 at x 40.0..43.0 y 50.0..53.0 z 0.0..3.0\n" in out, out
    assert "shells, largest first: 1000 mm3 at x 0.0..10.0 y 30.0..40.0 z 0.0..10.0; void 216 mm3 at x 2.0..8.0 y 32.0..38.0 z 2.0..8.0" in out, out
    # The blind hole is no through-hole; a plane through it finds it, one below it does not.
    two = [{"d": 4, "centre": [10, 10]}, {"d": 4, "centre": [20, 10]}]
    spec = _spec(tmp_path, [{"id": "R1", "body": "plate", "through_holes": 2}, {"id": "R2", "body": "plate", "at": "z=1", "holes": two, "exact": True}, {"id": "R3", "body": "plate", "at": "z=4", "holes": two, "exact": True}])
    code, out, _ = run(capsys, "spec", design, "--spec", spec)
    assert code == 1 and "SPEC OK   R1 plate 2 through-hole(s) (want 2)" in out and "SPEC OK   R2 plate no other hole of a listed d @ z=1" in out, out
    assert "SPEC FAIL R3 plate extra hole d4.00 at (30.0, 10.0) @ z=4: not listed" in out and "FAIL: R3 do not hold" in out
    # A version rendered before cadkit counted them is counted from its mesh.
    for body in report["bodies"].values():
        body.pop("through_holes")
    (design / "v1" / "report.json").write_text(json.dumps(report))
    code, out, _ = run(capsys, "spec", design, "--spec", _spec(tmp_path, [{"id": "R4", "body": "cross", "through_holes": 3}]))
    assert code == 0, out


# A plate, and a tablet resting 0.3 mm above it that overhangs it far to -x: weighed as PLA, it would tip the plate.
WITH_TABLET = """
part = "all";
layout = "assembled";
BODIES = ["stand", "ref_tablet"];
if (part == "stand" || part == "all") cube([40, 40, 5]);
if (part == "ref_tablet" || part == "all") translate([-60, 0, 5.3]) cube([100, 40, 8]);
"""


@needs_cad
def test_a_reference_body_is_checked_but_never_printed_exported_or_weighed(tmp_path, capsys):
    pytest.importorskip("lxml")
    pytest.importorskip("matplotlib")
    design, code, out, err = render(capsys, tmp_path, WITH_TABLET, "--print-layout")
    assert code == 0, out + err
    version = design / "v1"
    assert "  ref_tablet: 100 x 40 x 8 mm, vol 32000 mm3, reference, not printed, 12 triangles" in out
    assert (version / "ref_tablet.stl").is_file() and sorted(p.name for p in (version / "print").glob("*.stl")) == ["stand.stl"]
    # check measures it like any body, and the tipping check leaves its weight out.
    lifted = poses(tmp_path, {"poses": [{"name": "seated"}, {"name": "lifted", "place": {"ref_tablet": [{"translate": [0, 0, 1]}]}}]})
    code, out, _ = run(capsys, "check", design, "--poses", lifted, "--clearance", "0.2", "--stability")
    assert code == 0 and "smallest gap: 0.3 mm, stand / ref_tablet at [seated]" in out and "PASS: stands in every state" in out, out
    # Its weight given as a load on it tips the stand, as the real tablet would.
    code, out, _ = run(capsys, "check", design, "--stability", "--load", "ref_tablet@-50,20,13:5")
    assert code == 1 and "TIPS at [assembled]" in out, out
    requirements = [
        {"id": "R1", "assembly": True, "max_size": [40, 40, 5], "max_mass_g": 10},
        {"id": "R2", "pair": ["ref_tablet", "stand"], "gap": [0.2, 0.35]},
        {"id": "R3", "pair": ["ref_tablet", "stand"], "pose": "lifted", "gap": [0.2, 0.35]},
    ]
    # The --load run above wrote check.json without the poses; R3 reads the lifted pose from it.
    run(capsys, "check", design, "--poses", lifted, "--clearance", "0.2")
    code, out, _ = run(capsys, "spec", design, "--spec", _spec(tmp_path, requirements))
    assert "SPEC OK   R1 assembly ~9.9 g solid PLA" in out and "SPEC OK   R2 ref_tablet / stand gap 0.3 mm at [as modelled]" in out, out
    assert code == 1 and "SPEC FAIL R3 ref_tablet / stand gap 1.3 mm at [lifted] (want 0.2 to 0.35): too loose" in out, out
    code, out, _ = run(capsys, "print", design)
    assert code == 0 and list(json.loads((version / "print" / "print.json").read_text())["bodies"]) == ["stand"], out
    # Without a print layout, print checks the bodies as assembled and names the reference it left out.
    shutil.rmtree(version / "print")
    code, out, _ = run(capsys, "print", design)
    assert code == 0 and "references, not printed: ref_tablet" in out, out
    code, out, err = run(capsys, "export", design, "--3mf", "--zip")
    assert code == 0 and "references, not exported: ref_tablet" in out, out + err
    with zipfile.ZipFile(version / "design-v1.zip") as archive:
        assert not [name for name in archive.namelist() if "ref_" in name]
        assert json.loads(archive.read("manifest.json"))["references"] == ["ref_tablet"]
    code, out, err = run(capsys, "guide", design)
    assert code == 0 and "references left out of the guide, not made: ref_tablet" in out, out + err
    code, _, err = run(capsys, "orient", design, "--body", "ref_tablet")
    assert code == 2 and "is a reference" in err
    code, _, err = run(capsys, "testpiece", design, "--box", "0,0,0,20,20,8", "--bodies", "ref_tablet")
    assert code == 2 and "is a reference" in err
    code, out, _ = run(capsys, "testpiece", design, "--box=-10,0,0,20,20,8")
    assert code == 0 and "1 piece cut" in out and "ref_tablet" not in out, out


# ---------------------------------------------------------------- holes and gaps, after review (FORK.md §61)


def _ring(d, at, sides=32):
    return [(at[0] + d / 2 * math.cos(2 * math.pi * k / sides), at[1] + d / 2 * math.sin(2 * math.pi * k / sides)) for k in range(sides)]


def _plate_cut(monkeypatch, holes):
    """section's cut of a 60 x 40 plate with these holes, wherever spec cuts it, without a mesh."""
    pytest.importorskip("shapely")
    from shapely.geometry import Polygon

    monkeypatch.setattr(cadkit, "_spec_mesh", lambda version, name, info, cache: "the plate's mesh")
    monkeypatch.setattr(cadkit, "_section_regions", lambda mesh, axis, value: [Polygon([(0, 0), (60, 0), (60, 40), (0, 40)], holes=holes)])


def test_hole_matching_does_not_depend_on_the_order_of_the_list(tmp_path, capsys, monkeypatch):
    _plate_cut(monkeypatch, [_ring(3.4, (8, 8)), _ring(3.4, (52, 8))])
    version = _version(tmp_path, "v1", {"plate": BOX})
    by_size, at_8 = {"d": 3.4}, {"d": 3.4, "centre": [8, 8]}
    requirements = [{"id": "R1", "body": "plate", "at": "z=3", "holes": [by_size, at_8], "exact": True}, {"id": "R2", "body": "plate", "at": "z=3", "holes": [at_8, by_size], "exact": True}]
    code, out, _ = run(capsys, "spec", version, "--spec", _spec(tmp_path, requirements))
    assert code == 0, out
    for rid in ("R1", "R2"):
        assert f"SPEC OK   {rid} plate hole d3.4 at (8, 8) @ z=3: d3.40 at (8.0, 8.0) (within 0.2 mm)" in out
        assert f"SPEC OK   {rid} plate hole d3.4 @ z=3: d3.40 at (52.0, 8.0) (within 0.2 mm)" in out
    # One hole listed twice: the second finds it taken, and says so rather than point at the hole it lost to.
    code, out, _ = run(capsys, "spec", version, "--spec", _spec(tmp_path, [{"id": "R3", "body": "plate", "at": "z=3", "holes": [at_8, at_8]}]))
    assert code == 1 and out.count("SPEC OK   R3") == 1, out
    assert "SPEC FAIL R3 plate hole d3.4 at (8, 8) @ z=3: none within 0.2 mm (nearest d3.40 at (8.0, 8.0), already matched to listed hole 1)" in out


def test_holes_keep_their_own_tolerance_whatever_the_size_allows(tmp_path, capsys, monkeypatch):
    _plate_cut(monkeypatch, [_ring(3.4, (8, 8))])
    version = _version(tmp_path, "v1", {"plate": {**BOX, "size_mm": [60, 40, 6]}})
    sized = {"id": "R1", "body": "plate", "size": [60, 40, 6], "tolerance": 0.5, "at": "z=3", "holes": [{"d": 3.0, "centre": [8, 8]}]}
    code, out, _ = run(capsys, "spec", version, "--spec", _spec(tmp_path, [sized]))
    assert code == 1 and "SPEC OK   R1 plate x 60 mm (want 60 ± 0.5)" in out, out
    assert "SPEC FAIL R1 plate hole d3 at (8, 8) @ z=3: none within 0.2 mm (nearest d3.40 at (8.0, 8.0))" in out
    code, out, _ = run(capsys, "spec", version, "--spec", _spec(tmp_path, [{**sized, "hole_tolerance": 0.5}]))
    assert code == 0 and "SPEC OK   R1 plate hole d3 at (8, 8) @ z=3: d3.40 at (8.0, 8.0) (within 0.5 mm)" in out, out


def test_a_teardrop_hole_reads_as_the_circle_inside_it():
    pytest.importorskip("shapely")
    from shapely.geometry import MultiPoint

    r, sides = 4, 48
    circle = _ring(2 * r, (0, 0), sides)
    # fdm.md's hull() { circle(r); rotate(45) square(r); }: the square turned onto its corner, its point at r * sqrt 2.
    square = [(0, 0), (r * math.cos(math.pi / 4), r * math.sin(math.pi / 4)), (0, r * math.sqrt(2)), (-r * math.cos(math.pi / 4), r * math.sin(math.pi / 4))]
    outline = list(MultiPoint([(15 + x, 10 + y) for x, y in circle + square]).convex_hull.exterior.coords)
    facts = cadkit._hole_facts(outline)
    # The circle's own inscribed d at the circle's centre: the pin the hole takes, not an outline as round as its area.
    assert facts["kind"] == "inscribed" and facts["d"] == pytest.approx(2 * r * math.cos(math.pi / sides), abs=0.005)
    assert facts["centre"] == pytest.approx((15, 10), abs=0.01)
    assert facts["round_d"] == pytest.approx(2 * r, abs=0.001)
    assert cadkit._hole_text(outline) == "d7.98 inscribed, d8.00 round, outline not round, at (15.0, 10.0)"


def test_a_sealed_ring_shaped_cavity_is_no_through_hole(numpy_only):
    whole = types.SimpleNamespace(is_watertight=True)
    block = _fake_shell(TETRA_FACES, 19000.0, [[-20, -20, -6], [20, 20, 6]])
    channel = _fake_shell(_torus_faces(6, 4), -500.0, [[-12, -12, -2], [12, 12, 2]])
    assert cadkit._shell_genus(channel) == 1 and cadkit._shell_facts(whole, [block, channel])["through_holes"] == 0
    # The same ring as a body of its own, a doughnut, is a hole through.
    doughnut = _fake_shell(_torus_faces(6, 4), 500.0, [[30, 30, 0], [54, 54, 4]])
    assert cadkit._shell_facts(whole, [block, doughnut])["through_holes"] == 1


def test_a_gap_past_checks_search_is_too_loose_only_when_the_search_reached_the_range(tmp_path, capsys):
    version = _version(tmp_path, "v1", {"stand": BOX, "ref_tablet": BOX})
    far = {"pair": ["stand", "ref_tablet"], "min_gap_mm": None, "tight": False, "search_mm": 2.0}
    results = [{"pose": "seated", "state": "seated", "clashes": [], "gaps": [far]}]
    (version / "check.json").write_text(json.dumps({"poses_file": "poses.json", "clearance_mm": 0.3, "results": results}))
    loose = {"id": "G1", "pair": ["ref_tablet", "stand"], "pose": "seated", "gap": [0.5, 1.5]}
    code, out, _ = run(capsys, "spec", version, "--spec", _spec(tmp_path, [loose, {**loose, "id": "G2", "gap": [0.5, 3]}]))
    assert code == 1 and "SPEC FAIL G1 ref_tablet / stand gap over 2 mm at [seated] (want 0.5 to 1.5): too loose" in out, out
    # Past 2 mm, but perhaps short of 3: no verdict, and the check that would measure it.
    line = next(line for line in out.splitlines() if " G2 " in line)
    assert f"G2 ref_tablet / stand gap at [seated] is past check's 2 mm search, short of 3: run cadkit.py check {version} --poses poses.json --clearance 0.77" in line
    assert "too loose" not in line
    # A check.json from before check recorded its search: 4 x its clearance, and at least 2 mm.
    del far["search_mm"]
    (version / "check.json").write_text(json.dumps({"poses_file": None, "clearance_mm": 1.0, "results": results}))
    code, out, _ = run(capsys, "spec", version, "--spec", _spec(tmp_path, [{**loose, "gap": [0.5, 3]}]))
    assert code == 1 and "SPEC FAIL G1 ref_tablet / stand gap over 4 mm at [seated] (want 0.5 to 3): too loose" in out, out


def test_an_unmeasured_pair_names_the_body_that_cannot_be_measured(tmp_path, capsys):
    clip = {k: v for k, v in BOX.items() if k not in ("volume_mm3", "solid_mass_g_pla")}
    broken = {"error": "ERROR: Parser error in file model.scad, line 3", "file": "lid.stl"}
    version = _version(tmp_path, "v1", {"box": BOX, "clip": clip, "lid": broken})
    report = json.loads((version / "report.json").read_text())
    report["assembled"] = {"clashes": [], "gaps": []}
    (version / "report.json").write_text(json.dumps(report))
    requirements = [{"id": "G1", "pair": ["clip", "box"], "gap": [0.2, 0.4]}, {"id": "G2", "pair": ["box", "lid"], "pose": "seated", "gap": [0.2, 0.4]}]
    code, out, _ = run(capsys, "spec", version, "--spec", _spec(tmp_path, requirements))
    assert code == 1 and "ignore" not in out, out
    assert "SPEC FAIL G1 clip / box gap not measured: clip is not a closed solid, so no gap to it is measured (want 0.2 to 0.4)" in out
    assert "SPEC FAIL G2 box / lid gap not measured: lid did not render (ERROR: Parser error in file model.scad, line 3) (want 0.2 to 0.4)" in out


def test_spec_refuses_a_mesh_it_cannot_read_and_names_its_path(tmp_path, capsys):
    pytest.importorskip("trimesh")
    version = _version(tmp_path, "v1", {"plate": {**BOX, "file": "plate.stl"}})
    holes = _spec(tmp_path, [{"id": "R1", "body": "plate", "at": "z=3", "holes": [{"d": 3}]}])
    code, out, err = run(capsys, "spec", version, "--spec", holes)
    assert code == 2 and f"{version / 'plate.stl'}: plate's mesh cannot be read" in err, out + err
    (version / "plate.stl").write_text("not an STL")
    code, out, err = run(capsys, "spec", version, "--spec", holes)
    assert code == 2 and "plate's mesh is empty or not an STL; render the model again" in err, out + err
    # A version rendered before render counted through-holes is counted from the same mesh, refused the same way.
    code, _, err = run(capsys, "spec", version, "--spec", _spec(tmp_path, [{"id": "R2", "body": "plate", "through_holes": 0}]))
    assert code == 2 and "not an STL" in err


# A block with a ring-shaped channel sealed inside, a block with fdm.md's teardrop through it, a stand with a slot that
# holds a tablet with 2.5 mm of play on every side, and a tray over a box drawn without its top (an open shell).
REVIEWED = """
part = "all";
BODIES = ["channel", "block", "stand", "ref_tablet", "tray", "clip"];
$fn = 48;
module teardrop(r) hull() { circle(r); rotate(45) square(r); }
if (part == "channel" || part == "all") translate([20, -40, 6]) difference() { cube([40, 40, 12], center = true);
  rotate_extrude($fn = 24) translate([10, 0]) circle(r = 2, $fn = 24); }
if (part == "block" || part == "all") difference() { cube([30, 20, 20]);
  translate([15, -1, 10]) rotate([-90, 0, 0]) rotate([0, 0, 180]) linear_extrude(22) teardrop(4); }
if (part == "stand" || part == "all") translate([50, 0, 0]) difference() { cube([40, 30, 20]); translate([-1, 9, 5]) cube([42, 12, 20]); }
if (part == "ref_tablet" || part == "all") translate([55, 11.5, 7.5]) cube([30, 7, 40]);
if (part == "tray" || part == "all") translate([0, 40, 5]) cube([20, 20, 10]);
if (part == "clip" || part == "all") translate([0, 40, 0]) polyhedron(
  points = [[0, 0, 0], [20, 0, 0], [20, 20, 0], [0, 20, 0], [0, 0, 4.7], [20, 0, 4.7], [20, 20, 4.7], [0, 20, 4.7]],
  faces = [[0, 1, 2, 3], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]]);
"""


@needs_cad
def test_spec_on_a_channel_a_teardrop_a_loose_fit_and_an_open_body(tmp_path, capsys):
    pytest.importorskip("shapely")
    design, code, out, err = render(capsys, tmp_path, REVIEWED)
    assert code == 1 and "not closed solids: clip" in out, out + err
    bodies = json.loads((design / "v1" / "report.json").read_text())["bodies"]
    assert (bodies["channel"]["through_holes"], bodies["block"]["through_holes"]) == (0, 1)
    code, out, _ = run(capsys, "section", design, "--at", "y=10", "--bodies", "block")
    assert code == 0 and "1 hole(s): d7.98 inscribed, d8.00 round, outline not round, at (15.0, 10.0)" in out, out
    requirements = [
        {"id": "T1", "body": "channel", "through_holes": 0},
        {"id": "H1", "body": "block", "at": "y=10", "holes": [{"d": 8, "centre": [15, 10]}], "exact": True},
        {"id": "G1", "pair": ["ref_tablet", "stand"], "gap": [0.5, 3]},
        {"id": "G2", "pair": ["clip", "tray"], "gap": [0.2, 0.4]},
    ]
    code, out, _ = run(capsys, "spec", design, "--spec", _spec(tmp_path, requirements))
    assert "SPEC OK   T1 channel 0 through-hole(s) (want 0)" in out, out
    assert "SPEC OK   H1 block hole d8 at (15, 10) @ y=10: d7.98 inscribed, d8.00 round, outline not round, at (15.0, 10.0) (within 0.2 mm)" in out
    # 2.5 mm is past render's 2 mm search: spec measures it, to the range's top.
    assert "SPEC OK   G1 ref_tablet / stand gap 2.5 mm at [as modelled] (want 0.5 to 3)" in out
    assert code == 1 and "SPEC FAIL G2 clip / tray gap not measured: clip is not a closed solid" in out
    assert json.loads((design / "v1" / "spec.json").read_text())["failed"] == ["G2"]


# ---------------------------------------------------------------- holes that are not regular polygons, after review (FORK.md §61)


def _teardrop(r, sides, at):
    """fdm.md's hull() { circle(r); rotate(45) square(r); } with `sides` on the circle, point up, centred at `at`."""
    from shapely.geometry import MultiPoint

    corner = r * math.cos(math.pi / 4)
    square = [(0, 0), (corner, corner), (0, r * math.sqrt(2)), (-corner, corner)]
    return list(MultiPoint([(at[0] + x, at[1] + y) for x, y in _ring(2 * r, (0, 0), sides) + square]).convex_hull.exterior.coords)


def _d_hole(d, sides, at, flat):
    """circle(d) with the part below `flat` mm above its lowest point cut away: the hole for a D-shaft."""
    from shapely.geometry import Polygon, box

    circle = Polygon(_ring(d, at, sides))
    return list(circle.difference(box(at[0] - d, at[1] - d, at[0] + d, at[1] - d / 2 + flat)).exterior.coords)


def test_a_teardrop_or_a_d_reads_the_files_d_at_its_axis_at_any_fn(tmp_path, capsys, monkeypatch):
    pytest.importorskip("shapely")
    # No $fn: OpenSCAD draws circle(4) with 13 sides, so the circle inside the teardrop is only d7.77.
    default = _teardrop(4, 13, (10, 10))
    shaft = _d_hole(5, 48, (30, 10), 0.5)
    assert cadkit._hole_text(default) == "d7.77 inscribed, d8.00 round, outline not round, at (10.0, 10.0)"
    # The circle inside the D sits 0.25 mm off the shaft's axis; the arcs keep it.
    assert cadkit._hole_facts(shaft)["inscribed_centre"] == pytest.approx((30, 10.25), abs=0.01)
    assert cadkit._hole_text(shaft) == "d4.49 inscribed, d5.00 round, outline not round, at (30.0, 10.0)"
    # Five sides is a teardrop still, not a slot; an ellipse has no arcs to read a round d from.
    assert cadkit._hole_text(_teardrop(4, 5, (0, 0))) == "d6.77 inscribed, d8.00 round, outline not round, at (0.0, 0.0)"
    ellipse = [(4 * math.cos(2 * math.pi * k / 48), 3.2 * math.sin(2 * math.pi * k / 48)) for k in range(48)]
    assert cadkit._hole_facts(ellipse)["round_d"] is None and cadkit._hole_text(ellipse) == "d6.39 inscribed, outline not round, at (0.0, 0.0)"
    _plate_cut(monkeypatch, [default, shaft])
    version = _version(tmp_path, "v1", {"block": BOX})
    holes = [{"d": 8, "centre": [10, 10]}, {"d": 5, "centre": [30, 10]}, {"d": 7.6, "centre": [10, 10]}, {"d": 5.3, "centre": [30, 10]}]
    code, out, _ = run(capsys, "spec", version, "--spec", _spec(tmp_path, [{"id": "R1", "body": "block", "at": "y=10", "holes": holes[:2], "exact": True}]))
    assert code == 0, out
    assert "SPEC OK   R1 block hole d8 at (10, 10) @ y=10: d7.77 inscribed, d8.00 round, outline not round, at (10.0, 10.0) (within 0.2 mm)" in out
    assert "SPEC OK   R1 block hole d5 at (30, 10) @ y=10: d4.49 inscribed, d5.00 round, outline not round, at (30.0, 10.0) (within 0.2 mm)" in out
    # Any d from the circle inside less the tolerance to the round d plus it: d7.6 fits the teardrop, d5.3 is past the D.
    code, out, _ = run(capsys, "spec", version, "--spec", _spec(tmp_path, [{"id": "R2", "body": "block", "at": "y=10", "holes": holes[2:]}]))
    assert code == 1 and "SPEC OK   R2 block hole d7.6 at (10, 10)" in out, out
    assert "SPEC FAIL R2 block hole d5.3 at (30, 10) @ y=10: none within 0.2 mm (nearest d4.49 inscribed, d5.00 round" in out


# fdm.md's teardrop with no $fn line, and the hole for a 5 mm D-shaft with a 0.5 mm flat, both along y.
TEARDROP_AND_D = """
part = "all";
BODIES = ["block"];
module teardrop(r) hull() { circle(r); rotate(45) square(r); }
if (part == "block" || part == "all") difference() {
  cube([40, 20, 20]);
  translate([10, -1, 10]) rotate([-90, 0, 0]) rotate([0, 0, 180]) linear_extrude(22) teardrop(4);
  translate([30, -1, 10]) rotate([-90, 0, 0]) linear_extrude(22) difference() { circle(d = 5, $fn = 48); translate([-3, 2, 0]) square([6, 3]); }
}
"""


@needs_cad
def test_spec_finds_the_files_d_in_a_default_teardrop_and_a_d_hole(tmp_path, capsys):
    pytest.importorskip("shapely")
    design, code, out, err = render(capsys, tmp_path, TEARDROP_AND_D)
    assert code == 0, out + err
    code, out, _ = run(capsys, "section", design, "--at", "y=10")
    holes = "d7.77 inscribed, d8.00 round, outline not round, at (10.0, 10.0), d4.49 inscribed, d5.00 round, outline not round, at (30.0, 10.0)"
    assert code == 0 and f"2 hole(s): {holes}" in out, out
    requirement = {"id": "R1", "body": "block", "at": "y=10", "holes": [{"d": 8, "centre": [10, 10]}, {"d": 5, "centre": [30, 10]}], "exact": True}
    code, out, _ = run(capsys, "spec", design, "--spec", _spec(tmp_path, [requirement]))
    assert code == 0 and out.count("SPEC OK   R1") == 3, out


# ---------------------------------------------------------------- the picture, cycle, bodies side by side (FORK.md §61, item 79)


def test_the_waived_calls_stay_on_their_lines():
    """Skill Review CI waives cadkit's six subprocess.run calls by file hash and line (.github/skill-review-waivers.v1.json).

    A call moved off its line is an error no manifest can waive, and a new one is waived by a waiver the base branch
    already holds (FORK.md §61's preapproval order); this fails in the skill tests before the review job does. The env-dump-plus-network-sink rule is a blocker that cannot be waived at all: cadkit reads
    os.environ, so it holds no http(s):// string.
    """
    tree = ast.parse(CADKIT.read_text(encoding="utf-8"))
    calls = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute) and isinstance(node.func.value, ast.Name):
            owner, name = node.func.value.id, node.func.attr
            if owner == "subprocess" or (owner == "os" and (name in ("system", "popen") or name.startswith(("exec", "spawn")))):
                calls.append((node.lineno, f"{owner}.{name}"))
    # 3649 builds one body of a CadQuery model.py (python3 -I) or a SolidCraft model.json (solidcraft-cli); 4824 is the
    # parse pass before a render, for OpenSCAD and SolidCraft (FORK.md §64); 5278 runs
    # CalculiX for fea (roadmap item 78).
    assert sorted(calls) == [(427, "subprocess.run"), (509, "subprocess.run"), (977, "subprocess.run"), (3649, "subprocess.run"), (4824, "subprocess.run"), (5278, "subprocess.run")]
    imports = [alias for node in ast.walk(tree) if isinstance(node, (ast.Import, ast.ImportFrom)) for alias in node.names]
    assert all(alias.asname is None for alias in imports if alias.name.startswith("subprocess"))
    assert not any(isinstance(node, ast.ImportFrom) and node.module == "subprocess" for node in ast.walk(tree))
    constants = [node.value for node in ast.walk(tree) if isinstance(node, ast.Constant) and isinstance(node.value, str)]
    assert not [text for text in constants if re.search(r"https?://", text)]


def _box(lo, hi):
    """An axis-aligned box as the 12 triangles _raster reads, wound outward."""
    import numpy as np

    (x0, y0, z0), (x1, y1, z1) = lo, hi
    corners = np.array([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], dtype=float)
    faces = [(0, 2, 1), (0, 3, 2), (4, 5, 6), (4, 6, 7), (0, 1, 5), (0, 5, 4), (1, 2, 6), (1, 6, 5), (2, 3, 7), (2, 7, 6), (3, 0, 4), (3, 4, 7)]
    return types.SimpleNamespace(triangles=corners[np.array(faces)])


def _pixel(point, view, bounds, size, mm_per_px):
    """Where a point lands in a picture framed on *bounds*: the box's centre is the picture's centre."""
    import numpy as np

    right, up, _ = cadkit._view_basis(*view)
    offset = np.asarray(point, dtype=float) - (np.asarray(bounds[0], dtype=float) + np.asarray(bounds[1], dtype=float)) / 2
    width, height = size
    return int(height / 2 - offset @ up / mm_per_px), int(width / 2 + offset @ right / mm_per_px)


@pytest.mark.parametrize("batch", [cadkit.RASTER_BATCH_PX, 1])
def test_the_picture_puts_the_nearer_body_in_front_whatever_the_order(numpy_only, monkeypatch, batch):
    # A batch of 1 pixel puts each triangle in a batch of its own, so the depth buffer decides across batches too.
    monkeypatch.setattr(cadkit, "RASTER_BATCH_PX", batch)
    # Looking +Y: the small box at y 0..10 hides the middle of the larger one at y 20..30 behind it.
    near, far = _box((0, 0, 0), (10, 10, 10)), _box((-5, 20, -5), (15, 30, 15))
    for bodies, front, back in (([near, far], 0, 1), ([far, near], 1, 0)):
        _, ids, _, mm_per_px = cadkit._raster(bodies, 0, -90, 64, 48)
        assert ids[24, 32] == front
        # 15 pixels right of the middle is x 12, beside the small box: the far one shows there.
        assert ids[24, 32 + 15] == back and 5 + 15 * mm_per_px > 10
        assert ids[0, 0] == -1


def test_a_face_split_into_many_triangles_draws_no_line_inside_it(numpy_only):
    """The defect of the old picture: a flat face cut into triangles shattered. A fan of 16, half wound backwards."""
    import numpy as np

    side = [(0, 0), (2.5, 0), (5, 0), (7.5, 0)]
    rim = side + [(10, x) for x, _ in side] + [(10 - x, 10) for x, _ in side] + [(0, 10 - x) for x, _ in side]
    fan = []
    for k, (x, z) in enumerate(rim):
        nx, nz = rim[(k + 1) % len(rim)]
        triangle = [(5, 0, 5), (x, 0, z), (nx, 0, nz)]
        fan.append(triangle if k % 2 else triangle[::-1])
    rgb, ids, edges, _ = cadkit._raster([types.SimpleNamespace(triangles=np.array(fan, dtype=float))], 0, -90, 60, 60)
    # The square spans pixels 3.6 to 56.4 each way.
    assert (ids[8:52, 8:52] == 0).all()
    assert not edges[6:54, 6:54].any()
    assert edges[30, 2:6].any() and edges[30, 54:58].any() and edges[2:6, 30].any() and edges[54:58, 30].any()
    assert (rgb[30, 30] < 1).any() and (rgb[0, 0] == 1).all()


def test_a_fold_and_a_step_are_outlined(numpy_only):
    import numpy as np

    # A cube in iso: the crease between its front and right faces is a line, the middle of a face is not.
    bounds = ((0, 0, 0), (10, 10, 10))
    _, ids, edges, mm_per_px = cadkit._raster([_box(*bounds)], 28, -58, 120, 100, bounds)
    row, column = _pixel((10, 0, 5), (28, -58), bounds, (120, 100), mm_per_px)
    assert ids[row, column] == 0 and edges[row - 1 : row + 2, column - 1 : column + 2].any()
    row, column = _pixel((5, 0, 5), (28, -58), bounds, (120, 100), mm_per_px)
    assert ids[row, column] == 0 and not edges[row - 2 : row + 3, column - 2 : column + 3].any()
    # One body, seen from above: a slab and a boss on it. Both tops face up and it is one body, so only the jump in
    # depth at the boss's side can draw its outline.
    slab, boss = _box((0, 0, 0), (20, 20, 5)), _box((5, 5, 5), (15, 15, 10))
    block = types.SimpleNamespace(triangles=np.concatenate([slab.triangles, boss.triangles]))
    bounds = ((0, 0, 0), (20, 20, 10))
    _, ids, edges, mm_per_px = cadkit._raster([block], 90, -90, 100, 100, bounds)
    assert set(np.unique(ids)) == {-1, 0}
    row, column = _pixel((5, 10, 10), (90, -90), bounds, (100, 100), mm_per_px)
    assert edges[row - 1 : row + 2, column - 1 : column + 2].any()
    for point in ((2.5, 10, 5), (10, 10, 10)):
        row, column = _pixel(point, (90, -90), bounds, (100, 100), mm_per_px)
        assert ids[row, column] == 0 and not edges[row - 2 : row + 3, column - 2 : column + 3].any(), point


@pytest.mark.parametrize("name", ["front", "right", "top"])
def test_the_view_basis_matches_the_panel_titles(numpy_only, name):
    import numpy as np

    title, elev, azim = next(view for view in cadkit.SHADED_VIEWS if view[0].startswith(name))
    right, up, eye = cadkit._view_basis(elev, azim)
    assert {"front": ((1, 0, 0), (0, 0, 1)), "right": ((0, 1, 0), (0, 0, 1)), "top": ((1, 0, 0), (0, 1, 0))}[name] == (
        tuple(int(round(v)) for v in right),
        tuple(int(round(v)) for v in up),
    )
    assert np.allclose(np.cross(right, up), eye) and np.isclose(np.abs(eye).max(), 1)
    axis = int(np.abs(eye).argmax())
    looking = ("+" if eye[axis] < 0 else "-") + "XYZ"[axis]
    assert f"(looking {looking}): {'xyz'[int(np.abs(right).argmax())]} right, {'xyz'[int(np.abs(up).argmax())]} up" in title
    assert cadkit.SHADED_VIEWS[0][0] == "iso"


def test_views_colour_each_body_by_its_place_in_the_report(tmp_path, capsys, monkeypatch):
    # The first body failed to render: the second keeps the colour it has in assembly.glb and on the page.
    version = tmp_path / "v1"
    version.mkdir()
    (version / "report.json").write_text(json.dumps({"bodies": {"base": {"error": "render took longer than 600 s"}, "strut": {"file": "strut.stl"}}}))
    drawn = {}
    monkeypatch.setattr(cadkit, "_placed_meshes", lambda version, args: {"strut": types.SimpleNamespace(faces=[0])})
    monkeypatch.setattr(cadkit, "_shaded", lambda meshes, target, colours=None: drawn.update(colours=colours))
    monkeypatch.setattr(cadkit, "_parse_sections", lambda text, meshes: [])
    monkeypatch.setattr(cadkit, "_sections", lambda meshes, specs, target: [])
    code, _, _ = run(capsys, "views", version)
    assert code == 0 and (drawn["colours"] or {}).get("strut") == cadkit.PALETTE[1]


# A render cycle runs with each stage replaced by a recorder; the fake render makes the next v<N> as render does.
def _cycle(monkeypatch, codes=None, raises=None, renders=True):
    calls = []

    def stage(name):
        def fake(args):
            calls.append((name, args))
            if raises and name in raises:
                raise raises[name]
            return (codes or {}).get(name, 0)

        return fake

    def render(args):
        calls.append(("render", args))
        if raises and "render" in raises:
            raise raises["render"]
        design = Path(args.design)
        version = design / f"v{len(list(design.glob('v*'))) + 1}"
        if renders:
            (version / "print").mkdir(parents=True)
            (version / "report.json").write_text("{}")
            (version / "print" / "report.json").write_text("{}")
            print(f"{version.name}: 2/2 bodies rendered in 1.0 s -> {version}")
        return (codes or {}).get("render", 0)

    monkeypatch.setattr(cadkit, "cmd_render_checked", render)
    for name, function in (("spec", "cmd_spec"), ("check", "cmd_check_all"), ("views", "cmd_views"), ("print", "cmd_print")):
        monkeypatch.setattr(cadkit, function, stage(name))
    return calls


def _workspace(tmp_path, *side_files):
    work = tmp_path / "workspace"
    work.mkdir(exist_ok=True)
    (work / "model.scad").write_text("cube(1);")
    for name in side_files:
        (work / name).write_text("{}")
    return work / "model.scad", tmp_path / "outputs" / "design"


def test_cycle_runs_render_spec_check_views_print_in_order_on_the_new_version(tmp_path, capsys, monkeypatch):
    model, design = _workspace(tmp_path, "spec.json", "poses.json")
    (design / "v1").mkdir(parents=True)
    (design / "v1" / "report.json").write_text("{}")
    calls = _cycle(monkeypatch, codes={"spec": 1, "print": 1})
    argv = ["cycle", model, "--design", design, "--clearance", "0.2", "-D", "w=2", "--jobs", "2", "--sections", "z=5", "--slice", "--load=-5,0,2:3"]
    code, out, _ = run(capsys, *argv)
    assert [name for name, _ in calls] == list(cadkit.CYCLE_STAGES) == ["render", "spec", "check", "views", "print"]
    args = dict(calls)
    version = str(design.resolve() / "v2")
    assert args["render"].print_layout and args["render"].design == str(design.resolve()) and args["render"].model == str(model.resolve())
    assert (args["render"].define, args["render"].jobs, args["render"].clearance, args["render"].timeout) == (["w=2"], 2, 0.2, 600)
    assert (args["spec"].path, args["spec"].spec) == (version, str(model.parent / "spec.json"))
    assert args["check"].stability and (args["check"].path, args["check"].poses, args["check"].clearance, args["check"].load) == (version, str(model.parent / "poses.json"), 0.2, ["-5,0,2:3"])
    assert (args["views"].path, args["views"].sections) == (version, "z=5")
    assert (args["print"].path, args["print"].slice) == (version + "/print", True)
    # Every other default is the stage command's own: cycle parses each stage with cadkit's parser.
    assert (args["print"].bed, args["print"].min_wall, args["check"].load) == ("250x210x220", 0.8, ["-5,0,2:3"])
    lines = out.splitlines()
    # The design page reads render's own line from column 0 (ui/library.js); the headers name no path.
    assert re.search(r"^v2: 2/2 bodies rendered", out, flags=re.MULTILINE)
    headers = [line for line in lines if line.startswith("-- ")]
    assert headers == ["-- render", "-- spec (spec.json beside the model)", "-- check (poses.json beside the model)", "-- views", "-- print (the print layout, sliced)"]
    assert lines[-1] == "cycle v2: render 0, spec 1, check 0, views 0, print 1 -> exit 1" and code == 1


@pytest.mark.parametrize(
    ("codes", "raises", "renders", "line"),
    [
        ({"render": 2}, None, True, None),
        (None, {"render": cadkit.Unusable("openscad is not installed here.")}, False, "  ERROR: openscad is not installed here."),
        (None, None, False, None),
    ],
)
def test_cycle_stops_after_a_render_that_made_no_usable_version(tmp_path, capsys, monkeypatch, codes, raises, renders, line):
    model, design = _workspace(tmp_path, "spec.json", "poses.json")
    calls = _cycle(monkeypatch, codes=codes, raises=raises, renders=renders)
    code, out, _ = run(capsys, "cycle", model, "--design", design)
    assert code == 2 and [name for name, _ in calls] == ["render"]
    assert out.splitlines()[-1] == "cycle: no usable version; nothing else ran"
    assert line is None or line in out.splitlines()


def test_cycle_reports_a_stage_that_could_not_run_and_goes_on(tmp_path, capsys, monkeypatch):
    model, design = _workspace(tmp_path, "spec.json", "poses.json")
    calls = _cycle(monkeypatch, raises={"check": cadkit.Unusable("poses.json: pose 1 has no name."), "spec": cadkit.Failed("R1 is not met")})
    code, out, _ = run(capsys, "cycle", model, "--design", design)
    assert [name for name, _ in calls] == ["render", "spec", "check", "views", "print"]
    assert "  ERROR: poses.json: pose 1 has no name." in out.splitlines() and "  FAIL: R1 is not met" in out.splitlines()
    assert out.splitlines()[-1] == "cycle v1: render 0, spec 1, check 2, views 0, print 0 -> exit 2" and code == 2
    # A stage that breaks on the model (a traceback on its own) still leaves print and the verdict line.
    calls = _cycle(monkeypatch, raises={"views": ValueError("no faces to draw")})
    code, out, _ = run(capsys, "cycle", model, "--design", design)
    assert [name for name, _ in calls] == ["render", "spec", "check", "views", "print"]
    assert "  ERROR: views stopped: ValueError: no faces to draw" in out.splitlines()
    assert out.splitlines()[-1] == "cycle v2: render 0, spec 0, check 0, views 2, print 0 -> exit 2" and code == 2


def test_cycle_finds_spec_and_poses_beside_the_model_or_skips_them(tmp_path, capsys, monkeypatch):
    model, design = _workspace(tmp_path)
    assert cadkit._side_file(model, "spec.json", None) is None
    calls = _cycle(monkeypatch)
    code, out, _ = run(capsys, "cycle", model, "--design", design)
    assert code == 0 and [name for name, _ in calls] == ["render", "check", "views", "print"]
    assert dict(calls)["check"].poses is None and dict(calls)["check"].stability
    assert "-- spec skipped: no spec.json beside the model" in out and "-- check (as modelled: no poses.json beside the model)" in out
    assert out.splitlines()[-1] == "cycle v1: render 0, spec skipped, check 0, views 0, print 0 -> exit 0"
    # Given files win over the ones beside the model, which are found once they exist.
    _workspace(tmp_path, "spec.json", "poses.json")
    other = tmp_path / "other.json"
    other.write_text("{}")
    calls = _cycle(monkeypatch)
    code, out, _ = run(capsys, "cycle", model, "--design", design, "--spec", other)
    args = dict(calls)
    assert (args["spec"].spec, args["check"].poses) == (str(other), str(model.parent / "poses.json"))
    assert "-- spec (other.json)" in out and out.splitlines()[-1].startswith("cycle v2: ")


def _one_body_reports(calls, kills=(), sleep=None, meet=None):
    """A stand-in for _render_set: one report per call, each body's own; *kills* names the calls that are OOM-killed."""
    lock = threading.Lock()
    state = {"now": 0, "peak": 0}

    def fake(exe, flags, source_path, folder, bodies, defines, timeout):
        with lock:
            calls.append(list(bodies))
            state["now"] += 1
            state["peak"] = max(state["peak"], state["now"])
            first_two = len(calls) <= 2
        if meet is not None and first_two:
            with contextlib.suppress(threading.BrokenBarrierError):
                meet.wait()
        if sleep and bodies[0] in sleep:
            time.sleep(sleep[bodies[0]])
        with lock:
            state["now"] -= 1
        bodies_out = {}
        for name in bodies or ["part"]:
            killed = (name, sum(1 for call in calls if name in call)) in kills
            bodies_out[name] = {"error": cadkit.KILLED, "file": f"{name}.stl"} if killed else {"file": f"{name}.stl", "triangles": 12}
        return {"model": str(source_path), "defines": defines, "bodies": bodies_out, "warnings": [f"{b}: WARNING w" for b in bodies], "echo": [f"{b}: e" for b in bodies], "seconds": 0.1}

    return fake, state


def test_bodies_render_side_by_side_and_merge_in_body_order(tmp_path, monkeypatch):
    calls = []
    fake, state = _one_body_reports(calls, sleep={"a": 0.2}, meet=threading.Barrier(2, timeout=10))
    monkeypatch.setattr(cadkit, "_render_set", fake)
    report = cadkit._render_bodies("openscad", [], tmp_path / "m.scad", tmp_path, ["a", "b", "c"], ["w=2"], 600, jobs=2)
    # The first two ran at once, never more than two; a finished first does not reorder the report.
    assert state["peak"] == 2 and sorted(calls) == [["a"], ["b"], ["c"]]
    assert list(report["bodies"]) == ["a", "b", "c"] and report["jobs"] == 2 and report["defines"] == ["w=2"]
    assert report["warnings"] == ["a: WARNING w", "b: WARNING w", "c: WARNING w"] and report["echo"] == ["a: e", "b: e", "c: e"]


@pytest.mark.parametrize(("bodies", "jobs"), [(["a", "b", "c"], 1), (["a"], 4), ([], 4)])
def test_one_job_renders_as_before(tmp_path, monkeypatch, bodies, jobs):
    calls = []
    fake, _ = _one_body_reports(calls)
    monkeypatch.setattr(cadkit, "_render_set", fake)
    report = cadkit._render_bodies("openscad", [], tmp_path / "m.scad", tmp_path, bodies, [], 600, jobs=jobs)
    assert calls == [bodies] and "jobs" not in report and list(report["bodies"]) == (bodies or ["part"])


def test_a_body_killed_in_parallel_is_rendered_again_alone(tmp_path, monkeypatch):
    calls = []
    fake, _ = _one_body_reports(calls, kills={("b", 1)})
    monkeypatch.setattr(cadkit, "_render_set", fake)
    report = cadkit._render_bodies("openscad", [], tmp_path / "m.scad", tmp_path, ["a", "b"], [], 600, jobs=2)
    assert sorted(calls[:2]) == [["a"], ["b"]] and calls[2:] == [["b"]]
    assert report["bodies"]["b"] == {"file": "b.stl", "triangles": 12}
    # Killed alone as well: the error says it was memory, and what to do.
    calls.clear()
    fake, _ = _one_body_reports(calls, kills={("b", 1), ("b", 2)})
    monkeypatch.setattr(cadkit, "_render_set", fake)
    error = cadkit._render_bodies("openscad", [], tmp_path / "m.scad", tmp_path, ["a", "b"], [], 600, jobs=2)["bodies"]["b"]["error"]
    assert error.startswith(cadkit.KILLED) and "out of memory, even rendering alone" in error and "DEER_FLOW_SANDBOX_MEMORY" in error


def test_a_body_killed_with_one_job_says_it_was_memory_too(tmp_path, monkeypatch):
    # One job is a design of one body, --jobs 1 and every render through OpenSCAD's Manifold backend.
    calls = []
    fake, _ = _one_body_reports(calls, kills={("b", 1)})
    monkeypatch.setattr(cadkit, "_render_set", fake)
    bodies = cadkit._render_bodies("openscad", ["--backend=manifold"], tmp_path / "m.scad", tmp_path, ["a", "b"], [], 600)["bodies"]
    assert calls == [["a", "b"]] and bodies["a"] == {"file": "a.stl", "triangles": 12}
    assert bodies["b"]["error"].startswith(cadkit.KILLED) and "lower $fn for a draft, or give the sandbox more memory" in bodies["b"]["error"]
    # A CadQuery body has no $fn to lower.
    report = cadkit._memory_named({"bodies": {"a": {"error": "python3 exited -9"}, "b": {"error": "python3 exited 1"}}})
    assert report["bodies"]["a"]["error"].endswith("even rendering alone; give the sandbox more memory (DEER_FLOW_SANDBOX_MEMORY=4g)")
    assert report["bodies"]["b"] == {"error": "python3 exited 1"}


# ---------------------------------------------------------------- triangles that enclose nothing (docs/cad-parity-fixes.md, E8)


def test_the_triangles_that_enclose_nothing_are_found_and_no_other(numpy_only):
    import numpy as np

    # A tetrahedron, and point 4 on its bottom edge from 0 to 1.
    vertices = np.array([[0, 0, 0], [10, 0, 0], [0, 10, 0], [0, 0, 10], [5, 0, 0]], dtype=float)
    solid = [[0, 2, 1], [0, 1, 3], [0, 3, 2], [1, 2, 3]]
    nothing = [[3, 3, 1], [0, 1, 4], [1, 0, 4]]  # two corners on one point; a flat triangle, and it again the other way round
    assert cadkit._encloses_nothing(vertices, np.array(solid)).tolist() == [False] * 4
    assert cadkit._encloses_nothing(vertices, np.array(solid + nothing)).tolist() == [False] * 4 + [True] * 3
    # The same triangle with its corners in another order of the same turn is no mirror image, and a flat one alone joins two edges.
    assert cadkit._encloses_nothing(vertices, np.array([*solid, [0, 1, 4], [4, 0, 1]])).tolist() == [False] * 6
    # A mirrored pair that covers something is a wall of no thickness: the model's fault, so render has to see it.
    assert cadkit._encloses_nothing(vertices, np.array([*solid, [1, 2, 4], [2, 1, 4]])).tolist() == [False] * 6


def test_a_rendered_stl_is_written_again_only_when_it_loses_such_a_triangle(tmp_path):
    # The flat pair is what OpenSCAD's Manifold backend leaves where two surfaces meet on one circle; 2021.01 writes none, so the file is made here.
    trimesh = pytest.importorskip("trimesh")
    solid = [((0, 0, 0), (0, 10, 0), (10, 0, 0)), ((0, 0, 0), (10, 0, 0), (0, 0, 10)), ((0, 0, 0), (0, 0, 10), (0, 10, 0)), ((10, 0, 0), (0, 10, 0), (0, 0, 10))]
    pair = [((0, 0, 0), (10, 0, 0), (5, 0, 0)), ((10, 0, 0), (0, 0, 0), (5, 0, 0))]

    def stl(name, triangles):
        corners = ("".join(f"vertex {x} {y} {z}\n" for x, y, z in triangle) for triangle in triangles)
        path = tmp_path / name
        path.write_text("solid a\n" + "".join(f"facet normal 0 0 0\nouter loop\n{text}endloop\nendfacet\n" for text in corners) + "endsolid a\n")
        return path

    path = stl("paired.stl", solid + pair)
    assert not trimesh.load(path, force="mesh").is_watertight
    for mesh in (cadkit._rendered(path), trimesh.load(path, force="mesh")):
        assert mesh.is_watertight and len(mesh.faces) == 4 and mesh.volume == pytest.approx(1000 / 6)
    # A sound body keeps its file byte for byte. So does one that is nothing else, or the report would name an empty file.
    for path in (stl("sound.stl", solid), stl("nothing.stl", pair)):
        before = path.read_bytes()
        cadkit._rendered(path)
        assert path.read_bytes() == before, path.name


#: Each of these has a sphere patch or a cone tip, where OpenCASCADE's mesh has triangles with two corners on one point.
CQ_ROUND = """import cadquery as cq

part = "all"
layout = "assembled"
BODIES = ["case", "knob", "tip"]


def build(name):
    if name == "case":
        return cq.Workplane("XY").box(30, 20, 10).edges().fillet(2)
    if name == "knob":
        return cq.Workplane("XY").sphere(10).intersect(cq.Workplane("XY").box(40, 40, 16).translate((0, 0, 2))).translate((40, 0, 0))
    if name == "tip":
        return cq.Workplane(obj=cq.Solid.makeCone(6, 0, 15)).translate((70, 0, 0))
"""


@pytest.mark.parametrize(("text", "jobs"), [("200000 100000\n", 2), ("150000 100000", 2), ("800000 100000", 4), ("max 100000", 3), (None, 3), ("garbage", 3)])
def test_the_cpu_budget_follows_the_cgroup_quota(tmp_path, monkeypatch, text, jobs):
    # The quota first: os.cpu_count() counts the host's CPUs, not the container's.
    monkeypatch.setattr(os, "sched_getaffinity", lambda pid: {0, 1, 2}, raising=False)
    cpu_max = tmp_path / "cpu.max"
    if text is not None:
        cpu_max.write_text(text)
    assert cadkit._cpu_budget([], cpu_max) == jobs
    # Manifold renders are threaded: one body at a time.
    assert cadkit._cpu_budget(["--backend=manifold"], cpu_max) == 1


@pytest.mark.parametrize("text", ["0", "-1", "two", "1.5"])
def test_jobs_is_a_whole_number_of_one_or_more(capsys, text):
    with pytest.raises(SystemExit):
        cadkit.main(["render", "m.scad", "--design", "d", f"--jobs={text}"])
    assert "a whole number, 1 or more" in capsys.readouterr().err


def test_a_render_past_its_timeout_says_how_to_keep_the_feature(tmp_path, numpy_only):
    # Dropping a fillet or a hole to get under the limit is a different design; the message says how to keep it.
    slow = tmp_path / "openscad"
    slow.write_text("#!/bin/sh\nexec sleep 30\n")
    slow.chmod(0o755)
    (tmp_path / "m.scad").write_text("cube(1);")
    report = cadkit._render_set(str(slow), [], tmp_path / "m.scad", tmp_path, ["a"], [], 1)
    error = report["bodies"]["a"]["error"]
    assert error.startswith("render took longer than 1 s; keep the feature: render again with a higher --timeout")
    assert "lower $fn for a draft only" in error and "simplify" not in error


def test_a_body_that_openscad_drew_without_one_of_its_shapes_is_an_error(tmp_path, numpy_only):
    """OpenSCAD prints an ERROR for a shape it cannot build, draws the rest and exits 0: the rest would pass every check."""
    openscad = tmp_path / "openscad"
    openscad.write_text("#!/bin/sh\necho 'ERROR: Children of rotate_extrude() may not lie across the Y axis' >&2\n: > \"$2\"\n")
    openscad.chmod(0o755)
    (tmp_path / "m.scad").write_text("cube(1);")
    report = cadkit._render_set(str(openscad), [], tmp_path / "m.scad", tmp_path, ["a"], [], 30)
    assert report["bodies"]["a"]["error"] == "ERROR: Children of rotate_extrude() may not lie across the Y axis; OpenSCAD left that shape out"
    # As after every other failed render there is no file, so none is delivered or compared with.
    assert not (tmp_path / "a.stl").exists()
    # What the exit status and the file say still counts, and only a line that starts so is OpenSCAD's: a design may echo the word.
    made = tmp_path / "b.stl"
    made.write_bytes(b"solid")
    assert cadkit._render_error(['ECHO: "ERROR: none"', "WARNING: x"], 0, made) == "" and made.exists()
    assert cadkit._render_error([], 0, tmp_path / "none.stl") == "openscad exited 0"
    assert cadkit._render_error([], -9, made) == cadkit.KILLED
    assert cadkit._render_error(["Current top level object is empty."], 1, made) == "Current top level object is empty."


@needs_cad
def test_cycle_checks_a_version_end_to_end(tmp_path, capsys):
    pytest.importorskip("matplotlib")
    model, design = _workspace(tmp_path)
    model.write_text(SLIDER)
    poses(tmp_path, {"poses": [{"name": "slide", "sweep": {"body": "slider", "direction": [1, 0, 0], "from": 0, "to": 5, "steps": 3}}]})
    (model.parent / "spec.json").write_text(json.dumps({"requirements": [{"id": "R1", "body": "slider", "size": [10, 10, 10]}]}))
    code, out, err = run(capsys, "cycle", model, "--design", design)
    assert code == 0, out + err
    assert re.search(r"^v1: 2/2 bodies rendered", out, flags=re.MULTILINE)
    assert "SPEC OK   R1 slider x 10 mm" in out and "PASS: no overlap in any state" in out and "PASS: stands in every state" in out
    assert "views written" in out and "PASS: prints without supports" in out
    assert out.splitlines()[-1] == "cycle v1: render 0, spec 0, check 0, views 0, print 0 -> exit 0"
    for name in ("spec.json", "check.json", "stability.json", "views/shaded.png", "views/sections.png", "print/report.json", "print/print.json"):
        assert (design / "v1" / name).is_file(), name
    assert json.loads((design / "v1" / "check.json").read_text())["states"] == 3


@needs_cad
def test_a_hole_cut_in_2d_with_its_chamfer_cut_in_3d_is_a_closed_solid(tmp_path, capsys):
    # Both circles have the same points up to rounding, which OpenSCAD's Manifold backend keeps apart and the STL does not.
    # OpenSCAD 2021.01 has no such backend and always closed this body, so this one can fail only on a newer OpenSCAD.
    source = "difference() {\n  linear_extrude(7) difference() { square([45, 38]); translate([17.5, 11.75]) circle(d = 5.3, $fn = 24); }\n"
    source += "  translate([17.5, 11.75, -0.01]) cylinder(d1 = 6.1, d2 = 5.3, h = 0.41, $fn = 24);\n}\n"
    _, code, out, err = render(capsys, tmp_path, source)
    assert code == 0 and "NOT A CLOSED SOLID" not in out, out + err


@needs_cad
def test_render_with_two_jobs_matches_one_job(tmp_path, capsys):
    design, code, out, err = render(capsys, tmp_path, TWO_BOXES, "--print-layout", "--jobs", "2")
    assert code == 0 and out.startswith("v1: 2/2 bodies rendered"), out + err
    _, code, out, _ = render(capsys, tmp_path, TWO_BOXES, "--print-layout", "--jobs", "1")
    assert code == 0 and out.startswith("v2: 2/2 bodies rendered")
    for folder in ("", "print"):
        two, one = (json.loads((design / version / folder / "report.json").read_text()) for version in ("v1", "v2"))
        assert two["jobs"] == 2 and "jobs" not in one
        assert list(two["bodies"]) == list(one["bodies"]) == ["a", "b"]
        for name in ("a", "b"):
            keys = ("size_mm", "min_mm", "max_mm", "volume_mm3", "triangles", "shells")
            assert {k: two["bodies"][name][k] for k in keys} == {k: one["bodies"][name][k] for k in keys}, (folder, name)


# ---------------------------------------------------------------- CadQuery designs (roadmap item 80)


def test_a_define_replaces_only_the_value_of_its_one_top_level_assignment_and_keeps_every_line_number():
    source = 'import cadquery as cq\n\npart = "all"  # cadkit sets it\nlabel = "Ä"\nwall = max(\n    2,\n    1)\nwidth: float = 10\n\n\ndef build(name):\n    wall = 1\n    return wall\n'
    out = cadkit._cq_source(source, ['part="lid"', "wall=2.5", "width=12", 'label="Ö"', "wall=3"], "model.py")
    assert out.splitlines()[2] == "part = 'lid'  # cadkit sets it" and out.splitlines()[3] == "label = 'Ö'"
    # The last -D of a name wins, as in openscad; a value over several lines keeps its line count, so tracebacks match.
    assert "wall = (3\n\n)" in out and len(out.splitlines()) == len(source.splitlines())
    assert "width: float = 12" in out and "    wall = 1\n" in out
    assert cadkit._cq_source(source, ["wall=true"], "model.py").count("wall = (True") == 1


@pytest.mark.parametrize(
    ("source", "define", "message"),
    [
        ("a, b = 1, 2\n", "a=3", "sets it together with other names"),
        ("a = 1\na = 2\n", "a=3", "assigns it more than once"),
        ("def f():\n    a = 1\n", "a=3", "has no such line"),
        ("a = 1\n", 'a=__import__("os")', "a CadQuery model takes a Python value"),
        ("a = 1\n", "a=b", "a CadQuery model takes a Python value"),
        ("a = (1\n", "a=2", "model.py line 1: "),
    ],
)
def test_a_define_cadquery_cannot_apply_stops_before_any_build(source, define, message):
    with pytest.raises(cadkit.Unusable, match=re.escape(message)):
        cadkit._cq_source(source, [define], "model.py")


def test_cadquery_bodies_come_from_the_top_level_bodies_list():
    assert cadkit._bodies_of('BODIES = [\n    "box",\n    "lid",\n]\n', None, python=True) == ["box", "lid"]
    assert cadkit._bodies_of("x = 1\n", None, python=True) == []
    with pytest.raises(cadkit.Unusable, match="list of names in quotes"):
        cadkit._bodies_of("BODIES = [box, lid]\n", None, python=True)


def test_a_cadquery_error_names_the_deepest_line_of_model_py(tmp_path):
    script = tmp_path / "model.py"
    source = "import cadquery as cq\n\ndef lid():\n    return cq.Workplane().box(1, 1, 1).edges().fillet(5)\n"
    stderr = (
        "Traceback (most recent call last):\n"
        f'  File "{script}", line 30, in <module>\n'
        f'  File "{script}", line 4, in lid\n'
        '  File "/usr/lib/python3/dist-packages/cadquery/cq.py", line 1300, in fillet\n'
        "OCP.OCP.StdFail.StdFail_NotDone: BRep_API: command not done\n"
    )
    error = cadkit._python_error(stderr, script, source)
    # Line 30 is the appended footer, past model.py's end, so the error points at line 4.
    assert error == "OCP.OCP.StdFail.StdFail_NotDone: BRep_API: command not done (model.py line 4: return cq.Workplane().box(1, 1, 1).edges().fillet(5))"
    assert cadkit._killed("python3 exited -9") and cadkit._killed(cadkit.KILLED) and not cadkit._killed("python3 exited 1")


#: A stand-in for CadQuery's two kernel methods: a size up to LIMIT works, one above it fails as the kernel does, and one from
#: BREAKS up leaves a solid that is not valid, without an error. Each call prints its size, and one below 6 takes WAIT seconds.
FAKE_CADQUERY = {
    "OCP.py": "",
    "cadquery/__init__.py": "from .occ_impl.shapes import *\n",
    "cadquery/occ_impl/__init__.py": "",
    "cadquery/occ_impl/shapes.py": """import time
from pathlib import Path

NotDone = type("StdFail_NotDone", (Exception,), {"__module__": "OCP.StdFail"})
LIMIT, BREAKS, WAIT = 4.99, float("inf"), 0


class Mixin3D:
    def _round(self, size, edgeList):
        print("kernel", size, flush=True)
        time.sleep(WAIT if size < 6 else 0)
        if not list(edgeList) or size <= 0 or LIMIT < size < BREAKS:
            raise NotDone("BRep_API: command not done")
        return Solid(self.valid and size <= LIMIT)

    def fillet(self, radius, edgeList):
        return self._round(radius, edgeList)

    def chamfer(self, length, length2, edgeList):
        return self._round(max(length, length2 or 0), edgeList)


class Shape:
    pass


class Solid(Shape, Mixin3D):
    def __init__(self, valid=True):
        self.valid = valid

    def isValid(self):
        return self.valid

    def Volume(self):
        return 1.0


class Workplane:
    pass


class exporters:
    @staticmethod
    def export(made, path, **options):
        Path(path).write_text("made")
""",
}


def _built(tmp_path, body: str, kernel: str = "", timeout: int = 600):
    """build(name) with *body*, run in the child cadkit starts for a CadQuery body, on the stand-in: its error, its warnings and the sizes the kernel was asked for."""
    scratch = tmp_path / "scratch"
    for name, text in FAKE_CADQUERY.items():
        (scratch / name).parent.mkdir(parents=True, exist_ok=True)
        (scratch / name).write_text(text)
    with (scratch / "cadquery/occ_impl/shapes.py").open("a") as shapes:
        shapes.write(kernel)
    source = f'import cadquery as cq\n\npart = "all"\nsolid = cq.Solid()\n\n\ndef build(name):\n{body}'
    made = tmp_path / "a.step"
    made.unlink(missing_ok=True)
    script, command = cadkit._child(sys.executable, scratch, Path("model.py"), source, "a", [], tmp_path / "a.stl", made, timeout)
    # -I would keep the stand-in out: the child runs as cadkit starts it, but for that.
    assert command[1] == "-I"
    run = subprocess.run([command[0], *command[2:]], capture_output=True, text=True, timeout=60)
    rendered = run.returncode == 0 or cadkit._search_ended(run.returncode, made)
    assert rendered == made.is_file(), run.stderr
    error = "" if rendered else cadkit._child_error(run.stderr, script, source)
    return error, cadkit._child_warnings(run.stderr, script, Path("model.py"), source, []), [line.split()[1] for line in run.stdout.splitlines() if line.startswith("kernel")]


@pytest.mark.parametrize(
    ("body", "said"),
    [
        ("    return solid.fillet(6, range(4))\n", "OCP.StdFail.StdFail_NotDone: BRep_API: command not done: a fillet of 6 mm is too large for these 4 edges; 4.99 mm works (model.py line 8: return solid.fillet(6, range(4)))"),
        ("    return solid.fillet(radius=6, edgeList=iter([1]))\n", "a fillet of 6 mm is too large for this edge; 4.99 mm works (model.py line 8: "),
        # Both lengths of a chamfer shrink together, and the named pair is rounded down.
        ("    return solid.chamfer(5, 9, [1, 2])\n", "a chamfer of 5 x 9 mm is too large for these 2 edges; 2.77 x 4.98 mm works (model.py line 8: "),
        ("    return solid.chamfer(5, None, [1])\n", "a chamfer of 5 mm is too large for this edge; 4.99 mm works"),
        ("    return solid.fillet(0, [1])\n", "a fillet of 0 mm cannot be made: the size must be above 0"),
        # No size works: none is invented.
        ("    return solid.fillet(1, [])\n", "a fillet of 1 mm fails on these 0 edges and so does every smaller one tried, down to 0.01 mm: change the edges, not the size"),
        # A second length of 0 is one that was left out, to CadQuery: a very short one keeps more decimals instead.
        ("    return solid.chamfer(5, 0.005, [1])\n", "a chamfer of 5 x 0.005 mm is too large for this edge; 4.99 x 0.0049 mm works"),
        # The model's own error keeps its words and gains the cause's, with the line of the fillet: cadkit names the raise.
        (
            "    try:\n        return solid.fillet(6, [1])\n    except Exception:\n        raise ValueError('no rim')\n",
            "ValueError: no rim: before it, on model.py line 9, a fillet of 6 mm is too large for this edge; 4.99 mm works (model.py line 11: ",
        ),
    ],
)
def test_a_cadquery_fillet_that_is_too_large_names_the_largest_size_that_works(tmp_path, body, said):
    error, _, _ = _built(tmp_path, body)
    assert said in error


def test_a_fillet_the_model_catches_costs_no_search_and_other_errors_stay_as_they_are(tmp_path):
    retry = "    for size in (8, 7, 6, 2):\n        try:\n            return solid.fillet(size, [1])\n        except Exception as exc:\n            assert type(exc).__name__ == 'StdFail_NotDone'\n"
    error, warnings, sizes = _built(tmp_path, retry)
    assert (error, warnings, sizes) == ("", [], ["8", "7", "6", "2"])
    error, _, sizes = _built(tmp_path, "    try:\n        solid.fillet(8, [1])\n    except Exception:\n        pass\n    return 1 / 0\n")
    assert error == "ZeroDivisionError: division by zero (model.py line 12: return 1 / 0)" and sizes == ["8"]
    # Faces where edges belong: the kernel's wrapper refuses them at any size, so the size is not what is wrong.
    refuses = "def refuses(solid, radius, edgeList):\n    print('kernel', radius)\n    raise TypeError('Add(): incompatible function arguments')\n\n\nMixin3D.fillet = refuses\n"
    error, _, sizes = _built(tmp_path, "    return solid.fillet(2, ['a face'])\n", refuses)
    assert error == "TypeError: Add(): incompatible function arguments (model.py line 8: return solid.fillet(2, ['a face']))" and sizes == ["2"]


def test_a_fillet_that_leaves_a_broken_solid_without_an_error_is_named_too(tmp_path):
    # The kernel does this for a radius of 6 on every edge of a 10 mm cube: the body renders in open pieces.
    error, warnings, _ = _built(tmp_path, "    good = solid.fillet(1, [1])\n    return good.fillet(6, range(12))\n", "BREAKS = 5\n")
    assert error == "" and warnings == [
        "WARNING: build('a') made a shape that is not a valid solid (isValid() is False)",
        "WARNING: model.py line 9 made it so: a fillet of 6 mm is too large for these 12 edges; 4.99 mm works",
    ]
    # The next call fails on what it left. That call's own size is not the cause, so the first one is named.
    error, _, _ = _built(tmp_path, "    broken = solid.fillet(6, range(12))\n    return broken.chamfer(7, None, [])\n", "BREAKS = 5\n")
    assert "the solid was not valid before this chamfer; model.py line 8 made it so: a fillet of 6 mm is too large for these 12 edges; 4.99 mm works" in error


def test_the_search_for_a_fillet_ends_in_time_even_inside_a_kernel_call(tmp_path):
    # A quarter of --timeout is left for it at most, and it says that it was not finished.
    error, _, sizes = _built(tmp_path, "    return solid.fillet(600, [1])\n", "WAIT = 0.2\nLIMIT = 4\n", timeout=4)
    assert re.search(r"a fillet of 600 mm is too large for this edge; [0-3][.\d]* mm works, and a larger one may: the search stopped after 0\.\d+ s", error) and len(sizes) < 14
    error, _, _ = _built(tmp_path, "    return solid.fillet(8, [1])\n", "WAIT = 0.9\nLIMIT = 0.001\n", timeout=3)
    assert re.search(r"a fillet of 8 mm fails on this edge; the search for one that works stopped after 0\.\d+ s without one", error)
    # A call that never returns takes the child with it; the kernel's own error was printed before, and is what the model reads.
    started = time.monotonic()
    error, _, _ = _built(tmp_path, "    return solid.fillet(8, [1])\n", "WAIT = 50\n", timeout=3)
    assert error == "OCP.StdFail.StdFail_NotDone: BRep_API: command not done (model.py line 8: return solid.fillet(8, [1]))" and time.monotonic() - started < 10


def test_the_search_never_costs_a_body_that_was_made(tmp_path):
    """A body that is not a valid solid still has its files to look at, as it had before there was a search."""
    first = "WARNING: build('a') made a shape that is not a valid solid (isValid() is False)"
    error, warnings, _ = _built(tmp_path, "    return solid.fillet(6, range(12))\n", "BREAKS = 5\nWAIT = 50\n", timeout=3)
    assert (error, warnings) == ("", [first])  # a kernel call that never returns: the alarm ended the child after both files
    # Many calls to look through, none of them the cause, and looking at each takes a while: one limit holds for all of it.
    slow = "def slow(solid):\n    time.sleep(0.2)\n    return solid.valid\n\n\nSolid.isValid = slow\n"
    started = time.monotonic()
    error, warnings, _ = _built(tmp_path, "    for _ in range(60):\n        solid.fillet(1, [1])\n    return cq.Solid(False)\n", slow, timeout=4)
    assert (error, warnings) == ("", [first]) and time.monotonic() - started < 6


def test_render_picks_the_runner_by_the_working_file(tmp_path, monkeypatch):
    seen = []
    monkeypatch.setattr(cadkit, "_render_set", lambda *a: seen.append("openscad") or {"bodies": {}})
    monkeypatch.setattr(cadkit, "_render_set_cq", lambda *a: seen.append("cadquery") or {"bodies": {}})
    for name in ("model.scad", "model.py"):
        cadkit._render_bodies("exe", [], tmp_path / name, tmp_path, ["a"], [], 10, 1)
    assert seen == ["openscad", "cadquery"]
    assert (cadkit._working_name(Path("x/model.py")), cadkit._working_name(Path("x/model.scad"))) == ("model.py", "model.scad")


CQ_MISSING = [name for name in ("cadquery", "trimesh", "manifold3d") if importlib.util.find_spec(name) is None]
needs_cq = pytest.mark.skipif(bool(CQ_MISSING), reason=f"CadQuery end to end needs {', '.join(CQ_MISSING)} (the CAD sandbox image has them)")

# A 20 mm cube with filleted vertical edges, and a 10 mm one 5 mm beside it that the print layout moves 10 mm further.
CQ_TWO = """import cadquery as cq

part = "all"
layout = "assembled"
BODIES = ["block", "cap"]
size = 20
fillet_r = 2


def build(name):
    if name == "block":
        return cq.Workplane("XY").box(size, size, size, centered=False).edges("|Z").fillet(fillet_r)
    if name == "cap":
        shift = 10 if layout == "print" else 0
        return cq.Workplane("XY").box(10, 10, 10, centered=False).translate((size + 5 + shift, 0, 0))
    raise ValueError(f"no body {name!r}")
"""


def _cq_render(capsys, tmp_path, source, *extra):
    work = tmp_path / "workspace"
    work.mkdir(exist_ok=True)
    (work / "model.py").write_text(source)
    design = tmp_path / "outputs" / "design"
    code, out, err = run(capsys, "render", work / "model.py", "--design", design, *extra)
    return design, code, out, err


@needs_cq
def test_a_cadquery_design_renders_each_body_as_an_stl_and_its_exact_step(tmp_path, capsys):
    design, code, out, err = _cq_render(capsys, tmp_path, CQ_TWO, "--print-layout")
    assert code == 0 and out.startswith("v1: 2/2 bodies rendered"), out + err
    v1 = design / "v1"
    for name in ("block.stl", "block.step", "cap.stl", "cap.step", "model.py", "print/cap.stl"):
        assert (v1 / name).is_file(), name
    assert not (v1 / "model.scad").exists() and (v1 / "model.py").read_text() == CQ_TWO
    report = json.loads((v1 / "report.json").read_text())
    # A filleted cube: 20^3 less the four corners a fillet of 2 takes, (4 - pi) * 2^2 * 20 mm3.
    assert report["bodies"]["block"]["volume_mm3"] == pytest.approx(8000 - (4 - math.pi) * 4 * 20, abs=1)
    assert report["bodies"]["block"]["step"] == "block.step" and report["bodies"]["cap"]["min_mm"][0] == 25
    assert json.loads((v1 / "print" / "report.json").read_text())["bodies"]["cap"]["min_mm"][0] == 35

    design, code, out, err = _cq_render(capsys, tmp_path, CQ_TWO, "-D", "size=30")
    assert code == 0 and "block: 30 x 30 x 30 mm" in out and "cap: 10 x 10 x 10 mm" in out, out + err


@needs_cq
def test_a_cadquery_body_that_fails_names_its_line_and_the_other_body_still_renders(tmp_path, capsys):
    design, code, out, err = _cq_render(capsys, tmp_path, CQ_TWO, "-D", "fillet_r=15")
    assert code == 2 and out.startswith("v1: 1/2 bodies rendered"), out + err
    found = re.search(r"block: ERROR .*StdFail_NotDone.* a fillet of 15 mm is too large for these 4 edges; ([\d.]+) mm works \(model\.py line 12: return cq\.Workplane", out)
    assert found and float(found[1]) == 9.99, out
    assert "cap: 10 x 10 x 10 mm" in out
    # The size it names works in the model itself, where the next hundredth does not.
    _, code, out, err = _cq_render(capsys, tmp_path, CQ_TWO, "-D", f"fillet_r={found[1]}")
    assert code == 0 and "not a valid solid" not in out, out + err
    assert _cq_render(capsys, tmp_path, CQ_TWO, "-D", "fillet_r=10")[1] == 2


@needs_cq
def test_a_fillet_at_the_top_level_and_one_the_kernel_breaks_name_their_limit_too(tmp_path, capsys):
    top = 'import cadquery as cq\n\npart = "all"\nlayout = "assembled"\nBODIES = ["block"]\nr = 5\nblock = cq.Workplane("XY").box(10, 10, 10).edges().fillet(r)\n\n\ndef build(name):\n    return block\n'
    _, code, out, err = _cq_render(capsys, tmp_path, top)
    assert code == 2 and "a fillet of 5 mm is too large for these 12 edges; 4.99 mm works (model.py line 7: " in out, out + err
    # Half a millimetre more, and the kernel returns open pieces without an error.
    _, code, out, err = _cq_render(capsys, tmp_path, top, "-D", "r=5.5")
    assert code == 1 and "NOT A CLOSED SOLID" in out and "WARNING: model.py line 7 made it so: a fillet of 5.5 mm is too large for these 12 edges; 4.99 mm works" in out, out + err


@needs_cq
def test_export_keeps_a_cadquery_design_s_exact_step_and_reads_it_back(tmp_path, capsys):
    design, code, out, err = _cq_render(capsys, tmp_path, CQ_TWO, "--print-layout")
    assert code == 0, out + err
    before = (design / "v1" / "block.step").read_bytes()
    code, out, err = run(capsys, "export", design, "--step", "--zip")
    assert code == 0, out + err
    assert "kept the exact STEP CadQuery wrote at render: block.step, cap.step" in out and "STEP files are CadQuery's exact solids" in out
    assert "faceted" not in out and (design / "v1" / "block.step").read_bytes() == before
    with zipfile.ZipFile(design / "v1" / "design-v1.zip") as archive:
        assert {"model.py", "block.step", "cap.step"} <= set(archive.namelist()) and "model.scad" not in archive.namelist()
    steps = {v["file"]: v for v in json.loads((design / "v1" / "export.json").read_text())["verified"] if v["kind"] == "STEP"}
    assert steps["block.step"]["ok"] and steps["block.step"]["volume_off_pct"] < 0.1


@needs_cq
def test_a_rounded_cadquery_body_is_a_closed_solid_and_exports(tmp_path, capsys):
    design, code, out, err = _cq_render(capsys, tmp_path, CQ_ROUND)
    assert code == 0 and "not closed" not in out and "NOT A CLOSED SOLID" not in out, out + err
    report = json.loads((design / "v1" / "report.json").read_text())
    for name, info in report["bodies"].items():
        assert info["watertight"] and info["shells"] == 1, name
        # The file lost the triangles too: the STL is 84 bytes and 50 for each triangle the report counts.
        assert (design / "v1" / info["file"]).stat().st_size == 84 + 50 * info["triangles"], name
    # export measures each mesh against the exact STEP, within 1% of its volume.
    code, out, err = run(capsys, "export", design, "--step", "--3mf")
    assert code == 0, out + err
    verified = json.loads((design / "v1" / "export.json").read_text())["verified"]
    assert {v["file"] for v in verified if v["ok"]} == {v["file"] for v in verified} >= {"case.step", "knob.step", "tip.step"}


@needs_cq
def test_orient_prints_a_cadquery_line_for_a_cadquery_design(tmp_path, capsys):
    design, code, out, err = _cq_render(capsys, tmp_path, CQ_TWO)
    assert code == 0, out + err
    code, out, _ = run(capsys, "orient", design, "--body", "block", "--top", "1")
    assert code == 0 and 'if name == "block": return body' in out and "children();" not in out


# ---------------------------------------------------------------- SolidCraft designs (model.json)


def _sc_design(params=(), features=(), marked=()):
    """The parts of a SolidCraft file cadkit reads: format, params, features and print_faces."""
    return json.dumps(
        {
            "format": "solidcraft/99",
            "params": [{"name": name, "expr": expr, "unit": "mm", "model": model} for name, expr, model in params],
            "features": [{"id": index, "name": name, **fields} for index, name, fields in features],
            "print_faces": {name: {} for name in marked},
        }
    )


@pytest.fixture
def fake_solidcraft(tmp_path, monkeypatch):
    """A solidcraft-cli on PATH that answers eval with a prepared report, or refuses with prepared lines."""
    folder = tmp_path / "bin"
    folder.mkdir()
    answer = folder / "answer.json"
    calls = folder / "calls.txt"
    program = folder / "solidcraft-cli"
    program.write_text(
        f"#!{sys.executable}\n"
        "import json, sys\n"
        f"answer = json.load(open({str(answer)!r}))\n"
        f"open({str(calls)!r}, 'a').write(json.dumps(sys.argv[1:]) + '\\n')\n"
        "if answer.get('stderr'):\n"
        "    sys.exit(answer['stderr'])\n"
        "json.dump(answer, open(sys.argv[sys.argv.index('--json-out') + 1], 'w'))\n"
    )
    program.chmod(0o755)
    monkeypatch.setenv("PATH", f"{folder}{os.pathsep}{os.environ['PATH']}")
    monkeypatch.setattr(cadkit, "_SC_SEEN", {})

    def prepare(bodies=(), timeline=(), stderr=""):
        answer.write_text(json.dumps({"bodies": [{"name": name} for name in bodies], "timeline": list(timeline), "stderr": stderr}))
        cadkit._SC_SEEN.clear()
        return lambda: [json.loads(line) for line in calls.read_text().splitlines()]

    return prepare


def test_a_solidcraft_design_s_bodies_come_from_the_program_with_file_safe_names(fake_solidcraft):
    calls = fake_solidcraft(bodies=["box", "Side (2)", "ref_phone"])
    source = _sc_design()
    assert cadkit._bodies_of(source, None) == ["box", "Side-2", "ref_phone"]
    assert cadkit._solidcraft_bodies(source)["Side-2"] == "Side (2)"
    # One evaluation serves every reader of the same text.
    assert len(calls()) == 1 and calls()[0][0] == "eval"
    assert cadkit._bodies_of(source, "box") == ["box"]

    fake_solidcraft(bodies=["Side (2)", "Side 2"])
    with pytest.raises(cadkit.Unusable, match="would both be saved as Side-2.stl"):
        cadkit._bodies_of(source, None)
    fake_solidcraft()
    with pytest.raises(cadkit.Unusable, match="holds no body yet"):
        cadkit._bodies_of(source, None)


def test_a_solidcraft_design_with_a_failing_feature_makes_no_version(fake_solidcraft):
    fake_solidcraft(bodies=["box"], timeline=[{"name": "Hollow", "error": "the wall is too thick", "warning": None}, {"name": "Block", "error": None, "warning": None}])
    with pytest.raises(cadkit.Unusable, match=r"1 feature\(s\) of model.json fail, so no version was made: Hollow: the wall is too thick"):
        cadkit._bodies_of(_sc_design(), None)


def test_a_solidcraft_define_the_design_does_not_have_stops_before_a_version(fake_solidcraft, tmp_path):
    model = tmp_path / "model.json"
    model.write_text(_sc_design())
    calls = fake_solidcraft(bodies=["box"])
    exe = cadkit._engine(model, ["wall=3"])
    assert Path(exe).name == "solidcraft-cli" and cadkit._engine_flags(exe) == []
    assert calls()[-1][-2:] == ["--param", "wall=3"] and calls()[-2][-1] == "--quiet"
    fake_solidcraft(stderr="error: eval: --param nope: no parameter `nope` in the design")
    with pytest.raises(cadkit.Unusable, match="model.json does not parse, so no version was made: --param nope: no parameter `nope` in the design"):
        cadkit._parsed(exe, model, ["nope=1"])
    with pytest.raises(cadkit.Unusable, match="write name=value"):
        cadkit._parsed(exe, model, ["nope"])


def test_a_command_file_is_not_taken_for_a_solidcraft_design(tmp_path, monkeypatch):
    script = tmp_path / "change-1.json"
    script.write_text('{"commands": []}')
    with pytest.raises(cadkit.Unusable, match="change-1.json is not a SolidCraft design"):
        cadkit._engine(script, [])
    monkeypatch.setenv("PATH", str(tmp_path))
    with pytest.raises(cadkit.Unusable, match="solidcraft-cli is not installed here"):
        cadkit._solidcraft()


def test_a_solidcraft_body_is_exported_by_a_script_beside_the_render(fake_solidcraft, tmp_path):
    fake_solidcraft(bodies=["Side (2)"])
    model, source = tmp_path / "model.json", _sc_design()
    out, step = tmp_path / "Side-2.stl", tmp_path / "Side-2.step"
    script, command = cadkit._child("solidcraft-cli", tmp_path, model, source, "Side-2", ["wall=3"], out, step, 600)
    assert command[:6] == ["solidcraft-cli", "run", str(script), "--in", str(model), "--quiet"] and command[-2:] == ["--param", "wall=3"]
    exports = [item["params"] for item in json.loads(script.read_text())["commands"]]
    assert [(item["path"], item["bodies"]) for item in exports] == [(str(out), ["Side (2)"]), (str(step), ["Side (2)"])]
    assert exports[0]["lay_on_print_faces"] is False
    # The print layout is a mesh of the same body on its marked face, and layout names no parameter of the design.
    script, command = cadkit._child("solidcraft-cli", tmp_path, model, source, "Side-2", ['layout="print"'], out, step, 600)
    exports = [item["params"] for item in json.loads(script.read_text())["commands"]]
    assert [item["path"] for item in exports] == [str(out)] and exports[0]["lay_on_print_faces"] is True and "--param" not in command


def test_a_solidcraft_cut_that_misses_is_a_defect(fake_solidcraft, tmp_path):
    fake_solidcraft(bodies=["box"], timeline=[{"name": "Vent", "error": None, "warning": "the cut removes no material; check that the box overlaps a body"}])
    source = _sc_design()
    cadkit._bodies_of(source, None)
    warned = cadkit._child_warnings("", tmp_path / "export.json", tmp_path / "model.json", source, [])
    assert warned == ["WARNING: Vent: the cut removes no material; check that the box overlaps a body"]
    assert cadkit._defect_lines([f"box: {warned[0]}", f"lid: {warned[0]}"]) == [f"box: {warned[0]}"]
    for miss in ("the join adds no material: what it builds lies inside `box` already", "the hole removes no material", "2 cut copies remove no material"):
        assert cadkit._defect_lines([f"box: WARNING: X: {miss}"]), miss
    # In the print layout, an export that lists no print face says the body prints as it stands.
    (tmp_path / cadkit.SC_RESULTS).write_text('[{"path": "a.stl", "warnings": ["`lid` was exported as it lies"]}]')
    calls = [cadkit._child_warnings("", tmp_path / "export.json", tmp_path / "model.json", source, defines) for defines in ([], ['layout="print"'])]
    assert [line for lines in calls for line in lines if line == f"WARNING: {cadkit.SC_NOT_LAID}"] == [f"WARNING: {cadkit.SC_NOT_LAID}"]
    assert all("WARNING: `lid` was exported as it lies" in lines for lines in calls)
    assert "SolidCraft warning(s)" in cadkit._defect_kind(Path("model.json")) and "OpenSCAD warning(s)" in cadkit._defect_kind(Path("model.scad"))


def test_a_solidcraft_error_loses_the_program_s_advice_on_its_own_flags():
    said = "error: 2 timeline feature(s) failed, so nothing was written (--allow-errors writes anyway):\n  BoxIn: invalid value\n"
    assert cadkit._solidcraft_said(said) == ["2 timeline feature(s) failed", "BoxIn: invalid value"]
    many = cadkit._solidcraft_said("\n".join(f"  F{index}: failed" for index in range(9)))
    assert len(many) == cadkit.SC_MAX_ERRORS + 1 and many[-1] == "and 3 more"


def test_solidcraft_sizes_read_as_plain_numbers_in_poses_and_robust(tmp_path):
    model = tmp_path / "model.json"
    model.write_text(_sc_design(params=[("box_h", "3 cm", False), ("seat", ".2 mm", False), ("turn", "30 deg", False), ("lid_z", "box_h + seat + 1 in", False), ("d1", "9 mm", True)]))
    assert cadkit._numeric_params(model) == {"box_h": "30", "turn": "30"} | {"seat": "0.2"}
    names = cadkit._model_names((model, ["seat=1 mm"]), "poses[0]")
    assert "d1" not in names and cadkit._arith("lid_z + 1", names, "poses[0]") == pytest.approx(30 + 1 + 25.4 + 1)


def test_what_changed_inside_a_solidcraft_design_is_named(tmp_path):
    before, now = tmp_path / "v1.json", tmp_path / "v2.json"
    before.write_text(_sc_design([("wall", "2 mm", False), ("old", "1 mm", False), ("d1", "5 mm", True)], [(1, "Block", {"height": "wall", "face_names": ["a"]}), (2, "Vent", {}), (3, "Rib", {})]))
    now.write_text(_sc_design([("wall", "3 mm", False), ("d1", "6 mm", True)], [(1, "Block", {"height": "wall", "face_names": ["b"]}), (3, "Rib", {"width": 2}), (4, "Hole", {})]))
    assert cadkit._design_changes(before, now) == {"design": ["wall 2 mm -> 3 mm", "old 1 mm -> gone", "new Hole", "gone Vent", "changed Rib"]}
    assert cadkit._design_changes(before, before) == {"design": []}
    assert cadkit._design_changes(tmp_path / "missing.json", now) == {} == cadkit._design_changes(Path("model.scad"), Path("model.scad"))


def test_a_version_s_working_file_is_found_whatever_its_language(tmp_path):
    for name in ("model.json", "model.py", "model.scad"):
        folder = tmp_path / name
        folder.mkdir()
        (folder / name).write_text("")
        assert cadkit._working_file(folder).name == name == cadkit._working_name(Path(f"x/{name}"))
    assert cadkit._working_file(tmp_path).name == "model.scad"


SC_MISSING = [name for name in ("trimesh", "manifold3d") if importlib.util.find_spec(name) is None] + ([] if shutil.which("solidcraft-cli") else ["solidcraft-cli"])
needs_sc = pytest.mark.skipif(bool(SC_MISSING), reason=f"SolidCraft end to end needs {', '.join(SC_MISSING)} (the CAD sandbox image has them)")

# A 20 mm cube and a wedge-topped cap standing on its narrow end, whose wide face is marked for the bed.
SC_TWO = [
    {"command": "parameters.add", "params": {"name": "size", "expression": "20 mm"}},
    {"command": "solid.box", "params": {"name": "Block", "body_name": "block", "length": "size", "width": "size", "height": "size", "corner": [0, 0, 0]}},
    {"command": "solid.box", "params": {"name": "Cap", "body_name": "cap", "operation": "new", "length": 10, "width": 10, "height": 30, "corner": ["size + 5 mm", 0, 0]}},
    {"command": "body.print_face", "params": {"body": "cap", "point": [25, 5, 15]}},
]


def _sc_render(capsys, tmp_path, commands, *extra):
    work = tmp_path / "workspace"
    work.mkdir(exist_ok=True)
    script, model = work / "build.json", work / "model.json"
    script.write_text(json.dumps({"commands": commands}))
    known = ["--in", str(model)] if model.is_file() else []
    subprocess.run(["solidcraft-cli", "run", str(script), *known, "--save", str(model), "--param-check", "strict", "--quiet"], check=True, timeout=60)
    design = tmp_path / "outputs" / "design"
    code, out, err = run(capsys, "render", model, "--design", design, *extra)
    return design, code, out, err


@needs_sc
def test_a_solidcraft_design_renders_each_body_and_lays_it_on_its_marked_face(tmp_path, capsys):
    design, code, out, err = _sc_render(capsys, tmp_path, SC_TWO, "--print-layout")
    assert code == 0 and out.startswith("v1: 2/2 bodies rendered"), out + err
    v1 = design / "v1"
    for name in ("block.stl", "block.step", "cap.stl", "cap.step", "model.json", "print/cap.stl"):
        assert (v1 / name).is_file(), name
    assert not (v1 / "print" / "cap.step").exists() and not (v1 / "model.scad").exists()
    report, layout = (json.loads((v1 / name).read_text()) for name in ("report.json", "print/report.json"))
    assert report["bodies"]["block"]["volume_mm3"] == pytest.approx(8000) and report["bodies"]["cap"]["size_mm"] == [10, 10, 30]
    # Laid on the marked side, the 30 mm runs along the bed; the block, unmarked, stands as drawn and is named.
    assert layout["bodies"]["cap"]["size_mm"][2] == 10 and layout["unmarked"] == ["block"]
    assert f"{cadkit.SC_NOT_LAID}: block" in out and "sizes: size = 20 mm" in out and "features: Block, Cap" in out
    # Side by side with a gap, on the bed.
    assert layout["bodies"]["cap"]["min_mm"][0] == layout["bodies"]["block"]["max_mm"][0] + cadkit.SC_APART_MM
    assert {body["min_mm"][2] for body in layout["bodies"].values()} == {0}

    design, code, out, err = _sc_render(capsys, tmp_path, [{"command": "timeline.edit", "params": {"feature": "Cap", "set": {"height": 40}}}], "-D", "size=30")
    assert code == 0 and "block: 30 x 30 x 30 mm" in out and "cap: 10 x 10 x 40 mm" in out, out + err
    assert "in the design: changed Cap" in out


@needs_sc
def test_a_value_solidcraft_cannot_build_fails_the_render_and_names_the_feature(tmp_path, capsys):
    design, code, out, err = _sc_render(capsys, tmp_path, SC_TWO, "-D", "size=0")
    assert code == 2 and "block: ERROR" in out and "Block: " in out, out + err


@needs_sc
def test_orient_prints_the_command_that_marks_a_solidcraft_print_face_and_it_works(tmp_path, capsys):
    design, code, out, err = _sc_render(capsys, tmp_path, SC_TWO[:3], "--print-layout")
    assert code == 0, out + err
    code, out, _ = run(capsys, "orient", design, "--body", "cap", "--top", "1")
    command = json.loads(re.search(r'^\s+(\{"command": "body.print_face".*\})$', out, flags=re.MULTILINE).group(1))
    assert code == 0 and command["params"]["body"] == "cap" and "children();" not in out
    design, code, out, err = _sc_render(capsys, tmp_path, [command], "--print-layout")
    layout = json.loads((design / "v2" / "print" / "report.json").read_text())
    assert code == 0 and layout["unmarked"] == ["block"], out + err


@needs_sc
def test_export_keeps_a_solidcraft_design_s_exact_step(tmp_path, capsys):
    pytest.importorskip("cadquery")
    design, code, out, err = _sc_render(capsys, tmp_path, SC_TWO, "--print-layout")
    before = (design / "v1" / "block.step").read_bytes()
    code, out, err = run(capsys, "export", design, "--step", "--zip")
    assert code == 0 and "kept the exact STEP SolidCraft wrote at render: block.step, cap.step" in out, out + err
    assert "STEP files are SolidCraft's exact solids" in out and (design / "v1" / "block.step").read_bytes() == before
    with zipfile.ZipFile(design / "v1" / "design-v1.zip") as archive:
        assert {"model.json", "block.step", "cap.step"} <= set(archive.namelist())


# ---------------------------------------------------------------- face: what the user points at (roadmap item 83)


@pytest.mark.parametrize(
    ("argv", "message"),
    [
        (["--at=1,2"], "--at '1,2': give three numbers x,y,z"),
        (["--at=1,2,nan"], "--at '1,2,nan': give three numbers x,y,z"),
        (["--at=1e160,0,5"], "give three numbers x,y,z, like 20,15,2.5, none beyond 100000"),
        (["--at=1,2,3", "--normal=up"], "--normal 'up': give three numbers x,y,z"),
        (["--at=1,2,3", "--normal=0,0,0"], "a direction has a length above 0"),
    ],
)
def test_face_refuses_a_malformed_point_before_anything_is_loaded(tmp_path, capsys, argv, message):
    code, out, err = run(capsys, "face", tmp_path, "--body", "a", *argv)
    assert code == 2 and message in err and out == ""


def test_a_value_that_starts_with_a_minus_is_no_flag(capsys, tmp_path, numpy_only):
    # argparse alone answers "expected one argument", which says nothing about the minus.
    assert cadkit._signed(["face", "--at", "-5,0,-2.5", "--normal", "-1,0,0", "v1"]) == ["face", "--at=-5,0,-2.5", "--normal=-1,0,0", "v1"]
    assert cadkit._signed(["render", "m.scad", "-D", "x=-5", "--step", "-zip", "--jobs", "-1"]) == ["render", "m.scad", "-D", "x=-5", "--step", "-zip", "--jobs", "-1"]
    code, _, err = run(capsys, "face", tmp_path, "--body", "a", "--at", "-5,0,2")
    assert code == 2 and "holds no rendered version" in err


def test_face_refuses_a_body_the_version_does_not_hold(tmp_path, capsys, numpy_only):
    version = _version(tmp_path, "v1", {"a": BOX, "b": {"error": "nothing drawn"}})
    for body in ("lid", "b", "a"):  # a is listed, but its file is gone
        code, _, err = run(capsys, "face", version, "--body", body, "--at=0,0,0")
        assert code == 2 and f"{body}: no rendered body of that name" in err and "the bodies are a, b" in err


@pytest.mark.parametrize(
    ("arcs", "covered"),
    [
        ([(0, 360)], 360),
        ([(-90, 90), (90, 270)], 360),  # a hole drawn as two halves
        ([(-45, 45)], 90),
        ([(350, 370), (5, 15)], 25),  # over the start of the circle, and over each other
        ([(0, 90), (0, 90), (180, 200)], 110),
    ],
)
def test_the_arcs_of_one_round_face_add_up_once(arcs, covered):
    assert cadkit._covered(arcs) == pytest.approx(covered)


def _faces(capsys, design, body, points) -> None:
    """Each (--at, --normal or None, exit code, text) in *points* answered as it says."""
    for at, normal, code, text in points:
        got, out, err = run(capsys, "face", design, "--body", body, f"--at={at}", *([f"--normal={normal}"] if normal else []))
        assert got == code and text in out + err, (at, normal, out + err)


#: The plate of CQ_FACES in OpenSCAD, with a nut trap and a hole that runs along no axis besides.
SCAD_FACES = """
part = "all";
BODIES = ["plate"];
$fn = 48;
difference() {
  union() {
    linear_extrude(6) offset(4) translate([4, 4]) square([52, 32]);
    translate([20, 30, 6]) cylinder(d = 10, h = 12);
    translate([45, 30, 6]) sphere(5);
  }
  translate([20, 15, -1]) cylinder(d = 5, h = 8);
  translate([40, 15, -1]) cylinder(d = 4, h = 8);
  translate([40, 15, 4]) cylinder(d1 = 4, d2 = 8.04, h = 2.02);
  translate([-1, 20, 3]) rotate([0, 90, 0]) cylinder(d = 2, h = 62);
  translate([52, 15, -1]) cylinder(d = 5.5 / cos(30), h = 8, $fn = 6);
  translate([30, 35, 3]) rotate([45, 0, 0]) cylinder(d = 3, h = 30, center = true);
}
"""


@needs_cad
def test_face_says_what_lies_at_a_point_of_an_openscad_body(tmp_path, capsys):
    design, code, out, err = render(capsys, tmp_path, SCAD_FACES)
    assert code == 0, out + err
    hole = "round hole: diameter 5 mm, radius 2.5, 6 mm long along z from 0 to 6, centre x 20, y 15"
    top = "flat face looking +z at z 6: 60 x 40 mm, x 0 to 60, y 0 to 40"
    _faces(
        capsys,
        design,
        "plate",
        [
            ("22.49,15,2", None, 0, hole),  # the file's d, across the facets' corners, as bores and section say it
            ("22.4,15,2", None, 0, hole),  # a viewer's mesh may be 0.1 mm off
            ("20,17.5,6", "0,0,1", 0, top),
            ("20,17.5,6", "0,-1,0", 0, hole),
            ("42,15,2", None, 0, "round hole: diameter 4 mm, radius 2, 4 mm long along z from 0 to 4, centre x 40, y 15"),
            ("30,20.97,3.2", None, 0, "round hole: diameter 2 mm, radius 1, 60 mm long along x from 0 to 60, centre y 20, z 3"),
            ("55.1,15,2", None, 0, "6-sided hole: 5.5 mm across its flats, 6.35 across its corners, 6 mm long along z"),
            ("30,36.06,3.9", None, 0, "round hole: diameter 3 mm, radius 1.5, "),
            ("25,30,10", None, 0, "round outside, a shaft or boss: diameter 10 mm, radius 5, 12 mm long along z from 6 to 18, centre x 20, y 30"),
            ("1.17,1.17,3", None, 0, "round outside, part of a shaft or a rounded edge: diameter 8 mm, radius 4, 90 of 360 degrees, 6 mm long along z from 0 to 6, centre x 4, y 4"),
            # A flat side between two rounded edges is flat, and so is one facet of a ball or a cone, which says that it may be one.
            ("0,20,1", "-1,0,0", 0, "flat face looking -x at x 0: 32 x 6 mm, y 4 to 36, z 0 to 6, area 188.9 mm2"),
            ("48.5,30,9.5", None, 0, "one facet of a curved face"),
            ("50,30,6.1", "1,0,0", 0, "one facet of a curved face"),
            ("43,15,5", None, 0, "one facet of a curved face"),
            ("30,20,8", None, 2, "(30, 20, 8) is 2.00 mm from the nearest face of plate, so it is not on it"),
            ("30,35,0", "0,0,1", 2, f"no face of plate at (30, 35, 0) looks along +z; there is: {top.replace('+z at z 6', '-z at z 0')}"),
        ],
    )
    # At an edge, without the way it looks, the other face is named too; the same hole is not named once per facet.
    _, out, _ = run(capsys, "face", design, "--body", "plate", "--at=20,17.5,6")
    assert out.count("within 0.2 mm too, at the edge: ") == 1 and top in out and hole in out
    assert out.startswith("v1 plate at (20, 17.5, 6): the face is 0.00 mm away; measured on plate.stl")


@needs_cad
def test_face_measures_a_fine_circle_as_well_as_a_coarse_one(tmp_path, capsys):
    """Two facets of a 1 degree step hardly bend: the circle has to be fitted to all of them, 60 mm from the origin in a float32 file."""
    source = 'part = "all";\nBODIES = ["ring"];\n$fn = 360;\ntranslate([60, 0, 0]) difference() {\n  cylinder(r = 12, h = 8);\n'
    source += "  translate([0, 0, -1]) cylinder(r = 10, h = 12);\n  translate([0, 0, 4]) rotate([90, 0, 0]) cylinder(d = 4, h = 40, $fn = 32);\n}\n"
    design, code, out, err = render(capsys, tmp_path, source)
    assert code == 0, out + err
    _faces(
        capsys,
        design,
        "ring",
        [
            ("70,0,2", None, 0, "round hole: diameter 20 mm, radius 10, 8 mm long along z from 0 to 8, centre x 60, y 0"),
            ("72,0,2", None, 0, "round outside, a shaft or boss: diameter 24 mm, radius 12, 8 mm long along z from 0 to 8, centre x 60, y 0"),
        ],
    )


@needs_cad
def test_face_claims_no_radius_the_mesh_does_not_give():
    """Each of these facets lies on some circle with its neighbours, and none of those circles is a round face of the part."""
    import numpy as np
    import trimesh

    def said(mesh, point) -> str:
        found, _ = cadkit._mesh_faces(mesh, point)
        return min(found, key=lambda face: face["off"])["text"]()

    # The long side of a bar between two coarse roundings of 30 degrees a facet.
    corners = [(x + 2 * math.cos(math.radians(a)), y + 2 * math.sin(math.radians(a))) for x, y, turn in ((10, 3, 0), (-10, 3, 90), (-10, -3, 180), (10, -3, 270)) for a in range(turn, turn + 91, 30)]
    bar = trimesh.convex.convex_hull([(x, y, z) for x, y in corners for z in (0, 4)])
    assert said(bar, [0, 5, 2]).startswith("flat face looking +y at y 5: 20 x 4 mm")
    assert said(bar, [11.5, 4.3, 2]).startswith("round outside, part of a shaft or a rounded edge: diameter 4 mm, radius 2, 90 of 360 degrees")
    # A square with its corners cut off: all eight are on one circle, but it is 20 mm wide, not the 20.66 of an 8-sided prism.
    post = trimesh.convex.convex_hull([(x, y, z) for a, b in ((10, 5), (5, 10)) for x in (a, -a) for y in (b, -b) for z in (0, 10)])
    assert said(post, [10, 0, 5]).startswith("flat face looking +x at x 10: 10 x 10 mm")
    # A hole with a slight taper: a few of its facets pass for a part of a cylinder that leans.
    draft = trimesh.creation.revolve([(5, 0), (15, 0), (15, 22), (5.1, 22), (5, 0)], sections=48)
    assert said(draft, [5.05 * math.cos(math.pi / 48), 5.05 * math.sin(math.pi / 48), 11]).endswith("one facet of a curved face")
    # A crown of three facets over 24 degrees, which may as well be a flat top with two slopes.
    crown = [(50 * math.sin(math.radians(a)), 50 * math.cos(math.radians(a))) for a in (-12, -4, 4, 12)]
    crown = trimesh.convex.convex_hull([(x, y, z) for x, y in [*crown, (10, 40), (-10, 40)] for z in (0, 20)])
    assert said(crown, [0, 49.88, 10]).startswith("flat face looking +y at y 49.88: 6.98 x 20 mm")
    # A ball, and one with 16 slices of many facets: the facets of a slice lie on a circle too.
    arc = [(10 * math.cos(a), 10 * math.sin(a)) for a in np.linspace(-math.pi / 2, math.pi / 2, 101)]
    for slices in (200, 16):
        ball = trimesh.creation.revolve([(0, -10), *arc[1:-1], (0, 10)], sections=slices)
        x = 10 * math.cos(math.pi / 4) * math.cos(math.pi / slices)
        assert said(ball, [x * math.cos(math.pi / slices), x * math.sin(math.pi / slices), 7.07]).endswith("one facet of a curved face"), slices
    # Facets so fine that they run together: a nearly flat rim, which looks up like the top it surrounds, and a whole shaft.
    rim = trimesh.creation.revolve([(0, 0), (10, 0), (10, 4), (9.5, 4.9), (8, 5), (0, 5)], sections=192)
    assert said(rim, [3, 0, 5]).startswith("flat face looking +z at z 5: 16 x 16 mm")
    assert said(rim, [10, 0, 2]).startswith("round outside, a shaft or boss: diameter 20 mm, radius 10, 4 mm long along z from 0 to 4")
    top = np.flatnonzero(rim.face_normals[:, 2] > 0.99999)
    drawn = types.SimpleNamespace(areas=rim.area_faces, normals=rim.face_normals)
    assert cadkit._mesh_circle(drawn, top, cadkit._mesh_normal(drawn, top), top) is None  # two faces that look the same way have no bend to measure
    assert said(trimesh.creation.cylinder(radius=10, height=4, sections=1500), [10, 0, 0]) == "curved face, drawn with facets too fine to measure its radius; x -10 to 10, y -10 to 10, z -2 to 2"
    # A sliver beside the face: the way it looks is rounding, so it is not offered as a second face.
    sliver = trimesh.Trimesh([(0, 0, 0), (10, 0, 0), (10, 10, 0), (5, -1e-5, 1e-5)], [(0, 1, 2), (1, 0, 3)], process=False)
    found, _ = cadkit._mesh_faces(sliver, [5, 0, 0])
    assert [face["normal"] for face in found] == [[0, 0, 1]]


#: A plate with a plain hole, a countersunk one, a boss with a filleted rim, a ball, and a bore along x.
CQ_FACES = """import cadquery as cq

part = "all"
layout = "assembled"
BODIES = ["plate"]


def build(name):
    plate = cq.Workplane("XY").box(60, 40, 6, centered=False).edges("|Z").fillet(4)
    plate = plate.faces(">Z").workplane(origin=(0, 0, 6)).pushPoints([(20, 15)]).hole(5)
    plate = plate.faces(">Z").workplane(origin=(0, 0, 6)).pushPoints([(40, 15)]).cskHole(4, 8, 90)
    boss = cq.Workplane("XY").circle(5).extrude(12).faces(">Z").edges().fillet(1)
    plate = plate.union(boss.translate((20, 30, 6))).union(cq.Workplane("XY").sphere(5).translate((45, 30, 6)))
    return plate.cut(cq.Workplane("YZ").circle(1).extrude(60).translate((0, 20, 3)))
"""


@needs_cq
def test_face_reads_an_exact_face_from_the_step(tmp_path, capsys):
    design, code, out, err = _cq_render(capsys, tmp_path, CQ_FACES)
    assert code == 0, out + err
    hole = "round hole: diameter 5 mm, radius 2.5, 6 mm long along z from 0 to 6, centre x 20, y 15"
    top = "flat face looking +z at z 6: 60 x 40 mm, x 0 to 60, y 0 to 40"
    _faces(
        capsys,
        design,
        "plate",
        [
            ("22.5,15,2", None, 0, f"the face is 0.00 mm away; measured on plate.step, the exact solid\n  {hole}\n"),
            ("22.4,15,2", None, 0, f"the face is 0.10 mm away; measured on plate.step, the exact solid\n  {hole}\n"),
            ("20,17.5,6", "0,0,1", 0, top),
            ("20,17.5,6", "0,-1,0", 0, hole),
            ("20,17.5,6", None, 0, "within 0.2 mm too, at the edge: "),
            ("43,15,5", None, 0, "inside of a cone, diameter 4 to 8 mm, 45 degrees to its axis, which runs along +z through (40, 15, 6); x 36 to 44, y 11 to 19, z 4 to 6"),
            ("25,30,10", None, 0, "round outside, a shaft or boss: diameter 10 mm, radius 5, 11 mm long along z from 6 to 17, centre x 20, y 30"),
            ("24.71,30,17.71", None, 0, "outside of a ring, as the fillet of a round edge: radius 1 mm, along a circle of diameter 8 round (20, 30, 17)"),
            ("45,30,11", None, 0, "outside of a ball, radius 5 mm, diameter 10, centre (45, 30, 6)"),
            ("1.17,1.17,3", None, 0, "round outside, part of a shaft or a rounded edge: diameter 8 mm, radius 4, 90 of 360 degrees, 6 mm long along z from 0 to 6, centre x 4, y 4"),
            ("30,20.97,3.2", None, 0, "round hole: diameter 2 mm, radius 1, 60 mm long along x from 0 to 60, centre y 20, z 3"),
            ("30,20,8", None, 2, "(30, 20, 8) is 2.00 mm from the nearest face of plate, so it is not on it"),
            ("30,35,0", "0,0,1", 2, "no face of plate at (30, 35, 0) looks along +z; there is: flat face looking -z at z 0"),
        ],
    )


#: A hole drawn as two halves, a boss of the same diameter on the same axis above it, two knuckles on one bore line, a wedge,
#: a pierced tile whose cutter was extruded both ways, and a coupling whose half rims share a radius, one inside and one outside.
CQ_SPLIT = """import cadquery as cq

part = "all"
layout = "assembled"
BODIES = ["plate"]


def build(name):
    hole = cq.Workplane("XY").center(10, 10).circle(3).extrude(5)
    half = cq.Workplane("XY").box(10, 20, 5, centered=False)
    made = half.cut(hole).union(half.translate((10, 0, 0)).cut(hole), clean=False)
    made = made.union(cq.Workplane("XY").box(20, 20, 2, centered=False).translate((0, 0, 5)), clean=False)
    made = made.union(cq.Workplane("XY").center(10, 10).circle(3).extrude(4).translate((0, 0, 7)), clean=False)
    for y in (0, 14):
        bore = cq.Workplane("XZ").center(3, 12).circle(1.5).extrude(-20)
        made = made.union(cq.Workplane("XY").box(6, 6, 8, centered=False).translate((0, y, 7)).cut(bore), clean=False)
    made = made.union(cq.Workplane("XZ").polyline([(20, 0), (30, 0), (20, 7)]).close().extrude(-20), clean=False)
    tile = cq.Workplane("XY").box(12, 12, 10).cut(cq.Workplane("XY").circle(4).extrude(20, both=True)).translate((50, 0, 0))
    rims = [cq.Workplane("XY").circle(o).circle(i).extrude(5).intersect(cq.Workplane("XY").box(40, 20, 20).translate((0, y, 0))) for i, o, y in ((5, 8, 10.5), (8, 11, -10.5))]
    return made.union(tile).union(cq.Workplane("XY").circle(12).extrude(-3).union(rims[0]).union(rims[1]).translate((80, 0, 0)))
"""


@needs_cq
def test_face_joins_the_halves_of_one_hole_and_keeps_two_holes_on_one_line_apart(tmp_path, capsys):
    design, code, out, err = _cq_render(capsys, tmp_path, CQ_SPLIT)
    assert code == 0, out + err
    _faces(
        capsys,
        design,
        "plate",
        [
            ("13,10,2", None, 0, "round hole: diameter 6 mm, radius 3, 5 mm long along z from 0 to 5, centre x 10, y 10"),
            ("13,10,10", None, 0, "round outside, a shaft or boss: diameter 6 mm, radius 3, 4 mm long along z from 7 to 11, centre x 10, y 10"),
            ("1.5,3,12", None, 0, "round hole: diameter 3 mm, radius 1.5, 6 mm long along y from 0 to 6, centre x 3, z 12"),
            ("1.5,17,12", None, 0, "round hole: diameter 3 mm, radius 1.5, 6 mm long along y from 14 to 20, centre x 3, z 12"),
            # Its two faces have axes that point opposite ways, and it is one hole through the tile.
            ("54,0,2", None, 0, "round hole: diameter 8 mm, radius 4, 10 mm long along z from -5 to 5, centre x 50, y 0"),
            ("80,8,3", None, 0, "round outside, part of a shaft or a rounded edge: diameter 16 mm, radius 8, 173 of 360 degrees"),
            # A slope is measured in its own plane: 20 along y by the 12.21 of its length.
            ("25,10,3.5", None, 0, "flat face looking (0.57, 0, 0.82): 20 x 12.21 mm, x 20 to 30, y 0 to 20, z 0 to 7, area 244.1 mm2"),
        ],
    )


@needs_sc
def test_face_reads_a_solidcraft_body_from_its_exact_step(tmp_path, capsys):
    pytest.importorskip("cadquery")
    design, code, out, err = _sc_render(capsys, tmp_path, [*SC_TWO[:3], {"command": "solid.hole", "params": {"name": "Pin", "position": [10, 10, 20], "diameter": 6, "depth": 8}}])
    assert code == 0, out + err
    _faces(capsys, design, "block", [("13,10,15", None, 0, "measured on block.step, the exact solid\n  round hole: diameter 6 mm, radius 3, 8 mm long along z from 12 to 20, centre x 10, y 10\n")])
