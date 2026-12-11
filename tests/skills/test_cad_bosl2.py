"""The cad-modeling BOSL2 page runs as written (roadmap item 80).

references/bosl2.md teaches the one library the CAD image installs: a gear
pair, a nut on its bolt and rounded edges, each with the gap it measured. A page
whose gear pair clashes, or whose nut fits at a slop it does not state, teaches
a model to trust a number that is wrong. The offline tests read the page and
cadkit's source; the end-to-end group renders the page's models and needs
openscad with BOSL2 in its library path, trimesh and manifold3d, so Skill Review
CI skips it the way it skips test_cadkit.py's. docker/sandbox-cad/smoke.sh renders
the gear pair in the image, where BOSL2 is installed.
"""

from __future__ import annotations

import importlib.util
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
SKILL = REPO_ROOT / "skills" / "public" / "cad-modeling"
CADKIT = SKILL / "scripts" / "cadkit.py"
PAGE = SKILL / "references" / "bosl2.md"
TEXT = PAGE.read_text(encoding="utf-8-sig")


def _load():
    spec = importlib.util.spec_from_file_location("cadkit_for_bosl2_test", CADKIT)
    module = importlib.util.module_from_spec(spec)
    previous = sys.dont_write_bytecode
    sys.dont_write_bytecode = True
    try:
        spec.loader.exec_module(module)
    finally:
        sys.dont_write_bytecode = previous
    return module


cadkit = _load()


def _blocks(language: str) -> list[str]:
    return re.findall(rf"```{language}\n(.*?)```", TEXT, re.S)


GEARS, NUT = _blocks("openscad")[1:3]
POSES = _blocks("json")[0]


def _value(source: str, name: str) -> float:
    return float(re.search(rf"^{name} = ([\d.]+);", source, re.M).group(1))


# ---------------------------------------------------------------- offline


def test_the_page_includes_only_bosl2_and_links_pages_that_exist():
    for line in re.findall(r"^\s*(?:include|use)\b.*$", "\n".join(_blocks("openscad")), re.M):
        assert re.fullmatch(r"include <BOSL2/\w+\.scad>(\s*//.*)?", line.strip()), line
    for page in re.findall(r"`(\w+\.md)`", TEXT):
        assert (SKILL / "references" / page).is_file(), page
    # It loads only for a part with gears, threads or rounded edges; keep it small.
    assert len(TEXT.encode("utf-8")) <= 7 * 1024


def test_the_examples_follow_the_bodies_convention_cadkit_reads():
    assert cadkit._bodies_of(GEARS, None) == ["pinion", "wheel"]
    assert cadkit._bodies_of(NUT, None) == ["bolt", "nut"]
    for source in (GEARS, NUT):
        assert 'part = "all";' in source and 'layout = "assembled";' in source and "module place(name)" in source


def test_the_gear_sweep_turns_the_wheel_by_the_tooth_ratio_about_its_centre(tmp_path):
    (tmp_path / "poses.json").write_text(POSES)
    data = cadkit._read_poses(tmp_path / "poses.json", ["pinion", "wheel"])
    ratio = _value(GEARS, "teeth1") / _value(GEARS, "teeth2")
    dist = float(re.search(r"Here `dist` is ([\d.]+)", " ".join(TEXT.split())).group(1))
    (sweep,) = [pose["sweep"] for pose in data["poses"] if pose.get("sweep")]
    motions = {m["body"]: m for m in sweep["motions"]}
    assert motions["pinion"]["about"] == [0, 0, 0] and motions["wheel"]["about"] == [dist, 0, 0]
    assert motions["wheel"]["ratio"] == pytest.approx(-motions["pinion"]["ratio"] * ratio)
    # Across one tooth in 8 to 12 steps, so every contact along the flank is checked.
    assert 0 < sweep["to"] - sweep["from"] <= 360 / _value(GEARS, "teeth1") and 8 <= sweep["steps"] <= 12


def test_the_nut_sweep_is_one_cadkit_accepts(tmp_path):
    sweep = json.loads(re.search(r"`(\{\"name\": \"seat\".*?\}\})`", " ".join(TEXT.split())).group(1))
    (tmp_path / "poses.json").write_text(json.dumps({"poses": [sweep]}))
    data = cadkit._read_poses(tmp_path / "poses.json", ["bolt", "nut"])
    # _sweep_values, not _pose_states: the states need numpy and trimesh, which the skill-test job lacks.
    seat = data["poses"][0]["sweep"]
    assert "axis" in seat and len(cadkit._sweep_values(seat, "seat")) == 12


def test_the_slop_the_page_gives_is_elements_md_s_radial_offset_halved():
    elements = " ".join((SKILL / "references" / "elements.md").read_text(encoding="utf-8").split())
    assert "Start at a radial offset of 0.3 to 0.4 for M6 to M12" in elements
    assert "radial offset of 0.3 to 0.4 for M6 to M12 is a `$slop` of 0.15 to 0.2" in " ".join(TEXT.split())
    assert 0.15 <= _value(NUT, "slop") <= 0.2


# ---------------------------------------------------------------- end to end


def _bosl2_installed() -> bool:
    """openscad finds BOSL2 on its library path, as it does in the CAD image."""
    exe = shutil.which("openscad")
    if not exe:
        return False
    with tempfile.TemporaryDirectory() as probe:
        source = Path(probe) / "p.scad"
        source.write_text("include <BOSL2/std.scad>\ncuboid(1);\n")
        run = subprocess.run([exe, "-o", str(Path(probe) / "p.stl"), str(source)], capture_output=True, text=True, timeout=120)
    return run.returncode == 0


E2E_MISSING = [name for name in ("trimesh", "manifold3d") if importlib.util.find_spec(name) is None] + ([] if _bosl2_installed() else ["openscad with BOSL2"])
needs_bosl2 = pytest.mark.skipif(bool(E2E_MISSING), reason=f"end to end needs {', '.join(E2E_MISSING)} (the CAD sandbox image has them)")


def _run(capsys, *argv) -> tuple[int, str]:
    code = cadkit.main([str(arg) for arg in argv])
    out, err = capsys.readouterr()
    return code, out + err


def _smallest_gap(out: str) -> float:
    return float(re.search(r"smallest gap: ([\d.]+) mm", out).group(1))


@needs_bosl2
def test_the_gear_pair_meshes_through_a_turn_at_its_backlash(tmp_path, capsys):
    (tmp_path / "model.scad").write_text(GEARS)
    (tmp_path / "poses.json").write_text(POSES)
    code, out = _run(capsys, "cycle", tmp_path / "model.scad", "--design", tmp_path / "out", "--clearance", _value(GEARS, "backlash"))
    assert code == 0, out
    assert "PASS: no overlap in any state" in out
    # The page quotes 0.106 to 0.108 mm for a backlash of 0.1.
    assert 0.1 <= _smallest_gap(out) <= 0.11, out
    # The formula's centre distance, which the page warns against, clashes.
    code, out = _run(capsys, "render", tmp_path / "model.scad", "--design", tmp_path / "out", "-D", "dist=31.5")
    assert code == 1 and "CLASH as modelled: pinion / wheel" in out, out


@needs_bosl2
def test_the_nut_clears_its_bolt_by_its_slop_only_when_turned_to_its_seat(tmp_path, capsys):
    (tmp_path / "model.scad").write_text(NUT)
    code, out = _run(capsys, "render", tmp_path / "model.scad", "--design", tmp_path / "out")
    assert code == 0, out
    code, out = _run(capsys, "check", tmp_path / "out", "--clearance", "0.1")
    assert code == 0 and "PASS: no overlap in any state" in out, out
    assert _smallest_gap(out) == pytest.approx(_value(NUT, "slop"), abs=0.005), out
    code, out = _run(capsys, "render", tmp_path / "model.scad", "--design", tmp_path / "out", "-D", "nut_turn=0")
    assert code == 1 and "CLASH as modelled: bolt / nut" in out, out
    code, out = _run(capsys, "render", tmp_path / "model.scad", "--design", tmp_path / "out", "-D", "slop=0")
    assert code == 1 and "CLASH as modelled: bolt / nut" in out, out


@needs_bosl2
def test_the_rounded_edges_render_without_a_warning(tmp_path):
    (tmp_path / "round.scad").write_text("include <BOSL2/std.scad>\n" + _blocks("openscad")[3])
    run = subprocess.run([shutil.which("openscad"), "-o", str(tmp_path / "round.stl"), str(tmp_path / "round.scad")], capture_output=True, text=True, timeout=300)
    assert run.returncode == 0 and not re.search(r"^(WARNING|ERROR)", run.stderr, re.M), run.stderr
