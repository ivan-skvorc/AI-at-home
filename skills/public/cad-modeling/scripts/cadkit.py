#!/usr/bin/env python3
"""cadkit: render, check, look at and export a multi-body OpenSCAD, CadQuery or SolidCraft model.

Runs inside the conversation's sandbox container (the CAD image), never in the Gateway. Every command reads and
writes one version folder, so a design keeps its history: ``render`` makes ``<design>/v<N>/`` and the other
commands take that folder, or the design folder for its newest version.

    cadkit.py render    model.scad --design /mnt/user-data/outputs/stand [-D name=value ...] [--jobs 2]
    cadkit.py cycle     model.scad --design /mnt/user-data/outputs/stand [--spec spec.json] [--poses poses.json] [--slice]
    cadkit.py check     /mnt/user-data/outputs/stand [--poses poses.json] [--clearance 0.3] [--stability [--load x,y,z:N]]
    cadkit.py views     /mnt/user-data/outputs/stand [--sections z=5,y=0] [--poses p.json --pose NAME [--at 40]]
    cadkit.py print     /mnt/user-data/outputs/stand/print [--bed 250x210x220] [--slice]
    cadkit.py export    /mnt/user-data/outputs/stand [--step] [--3mf] [--zip]
    cadkit.py guide     /mnt/user-data/outputs/stand [--title T] [--steps steps.md]
    cadkit.py study     model.scad --design /mnt/user-data/outputs/stand --param r=8,10,12 [--poses poses.json]
    cadkit.py testpiece /mnt/user-data/outputs/stand --box 0,0,0,30,20,15 [--bodies base,pin]
    cadkit.py compare   base.stl base-cq.step [--tolerance 1]
    cadkit.py spec      /mnt/user-data/outputs/stand --spec spec.json
    cadkit.py section   /mnt/user-data/outputs/stand --at z=5 [--bodies strut]
    cadkit.py calc      beam --force 24.5 --length 40 --rect 10,4 [--material PETG] [--across] [--cycled]
    cadkit.py orient    /mnt/user-data/outputs/stand --body strut

``study`` renders into ``<design>/studies/<name>/<value>/``, outside the versions; ``testpiece`` writes
``v<N>/test/``. Both of those folders, like ``v<N>/print/``, hold a report.json, so ``views`` and ``print`` take them too.

Units are millimetres, Z up. A model of several bodies declares them in one top-level list (model.py: cadquery.md; model.json: solidcraft.md):

    part = "all";                       // cadkit sets this per body
    BODIES = ["base", "strut"];
    if (part == "base" || part == "all") base();
    if (part == "strut" || part == "all") strut();

Each command prints a short summary for the model to read and writes the full result as JSON next to the meshes. Exit status: 0 pass, 1 a check failed, 2 the command could not run (bad input, a render error, a missing tool).
"""

from __future__ import annotations

import argparse
import contextlib
import hashlib
import itertools
import json
import math
import os
import re
import shutil
import subprocess
import sys
import textwrap
import time
import warnings as warnings_module
import zipfile
from pathlib import Path

NAME = re.compile(r"^[A-Za-z0-9_-]{1,40}$")
BODIES_LINE = re.compile(r"^\s*BODIES\s*=\s*\[([^\]]*)\]\s*;", re.MULTILINE)
QUOTED = re.compile(r'"([^"]*)"')
DEFINE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*=.+$")
IDENTIFIER = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
PLA_DENSITY_G_CM3 = 1.24
PALETTE = ["#4C78A8", "#F58518", "#54A24B", "#E45756", "#72B7B2", "#B279A2", "#EECA3B", "#9D755D", "#FF9DA6", "#BAB0AC"]
MAX_SWEEP_STEPS = 360
MAX_STEP_TRIANGLES = 60000
# PrusaSlicer's own log lines ("[2026-...] [0x7f...] [trace]   Initializing StaticPrintConfigs"), printed on every run.
SLICER_LOG = re.compile(r"^\[[^\]]*\] \[0x[0-9a-fA-F]+\] \[(trace|debug|info)\]")
# A written file reads back as its body within these: STEP volume and box against the mesh, STL against report.json.
VERIFY_VOLUME_PCT = 0.5
VERIFY_BOX_MM = 0.05
MAX_STUDY_VALUES = 12
# steps.md is model-written text: read this much, keep this many paragraphs of this length.
MAX_STEPS_BYTES = 20000
MAX_STEPS = 30
MAX_STEP_CHARS = 600
# Chord and angle tolerance when a STEP's B-rep is turned into triangles for compare.
STEP_DEFLECTION_MM = 0.01
STEP_ANGLE_RAD = 0.05
# A file the zip may carry: a plain name, at most one known subfolder deep.
ARCNAME = re.compile(r"^(?:(?:print|views|test)/)?[A-Za-z0-9_+-][A-Za-z0-9_.+-]{0,99}$")
LIMIT = "Every figure here is a check on the model, not on a print: nothing was printed, and a test print decides the fits."
OCP_MISSING = "CadQuery (OCP) is not installed here; it is in the CAD sandbox image."


class Failed(Exception):
    """A check ran and the part failed it (exit 1)."""


class Unusable(Exception):
    """The command could not run (exit 2)."""


# ---------------------------------------------------------------- helpers


def _lazy_imports():
    try:
        import numpy as np
        import trimesh
    except ImportError as exc:  # pragma: no cover - the image provides both
        raise Unusable(f"{exc.name} is not installed here. This needs the CAD sandbox image (make sandbox-enable MODE=container IMAGE=cad).") from exc
    return np, trimesh


def _manifold():
    try:
        import manifold3d
    except ImportError as exc:  # pragma: no cover
        raise Unusable("manifold3d is not installed here. This needs the CAD sandbox image (make sandbox-enable MODE=container IMAGE=cad).") from exc
    return manifold3d


def _r(value: float, digits: int = 3) -> float:
    return float(round(float(value), digits))


def _version_dir(path: Path) -> Path:
    """A version folder (has report.json), or the newest v<N> inside a design folder."""
    path = path.resolve()
    if (path / "report.json").is_file():
        return path
    versions = sorted(
        (p for p in path.glob("v*") if p.is_dir() and re.fullmatch(r"v\d+", p.name) and (p / "report.json").is_file()),
        key=lambda p: int(p.name[1:]),
    )
    if not versions:
        raise Unusable(f"{path} holds no rendered version (no report.json). Run: cadkit.py render model.scad --design {path}")
    return versions[-1]


def _next_version(design: Path) -> Path:
    design.mkdir(parents=True, exist_ok=True)
    numbers = [int(p.name[1:]) for p in design.glob("v*") if p.is_dir() and re.fullmatch(r"v\d+", p.name)]
    target = design / f"v{max(numbers, default=0) + 1}"
    target.mkdir()
    return target


def _bodies_of(source: str, given: str | None, python: bool = False) -> list[str]:
    if given:
        names = [n.strip() for n in given.split(",") if n.strip()]
    else:
        # model.scad and model.py list their bodies in BODIES; SolidCraft names the ones a model.json builds.
        names = _listed_bodies(source, python)
    for name in names:
        if not NAME.match(name):
            raise Unusable(f"body name {name!r}: use letters, digits, '-' or '_' (at most 40).")
    if len(set(names)) != len(names):
        raise Unusable("a body name is listed twice in BODIES.")
    return names


def _strip_comments(source: str) -> str:
    source = re.sub(r"/\*.*?\*/", "", source, flags=re.DOTALL)
    return re.sub(r"//[^\n]*", "", source)


def _load_report(version: Path) -> dict:
    return json.loads((version / "report.json").read_text())


def _label(folder: Path) -> str:
    """How a summary names a folder: its report.json says (v3, v3/print, v3/test, studies/r/8)."""
    named = (_read_json(folder / "report.json") or {}).get("version")
    return named if isinstance(named, str) and re.fullmatch(r"[A-Za-z0-9_.+/-]{1,120}", named) else folder.name


def _load_meshes(version: Path) -> dict:
    np, trimesh = _lazy_imports()
    report = _load_report(version)
    meshes = {}
    for name, info in report["bodies"].items():
        if "error" in info:
            continue
        mesh = trimesh.load(version / info["file"], force="mesh", process=True)
        meshes[name] = mesh
    if not meshes:
        raise Unusable(f"{version} has no body that rendered.")
    return meshes


def _version_root(path: Path) -> Path:
    """The version folder itself: a version's print/ or test/ folder stands for the version it belongs to."""
    version = _version_dir(path)
    if version.name in ("print", "test") and re.fullmatch(r"v\d+", version.parent.name) and (version.parent / "report.json").is_file():
        return version.parent
    return version


def _to_manifold(name: str, mesh, hint: str = "fix the model (render reports which bodies are not watertight) before checking it"):
    np, _ = _lazy_imports()
    m3d = _manifold()
    solid = m3d.Manifold(m3d.Mesh(vert_properties=np.asarray(mesh.vertices, dtype=np.float32), tri_verts=np.asarray(mesh.faces, dtype=np.uint32)))
    if solid.status() != m3d.Error.NoError:
        raise Unusable(f"body {name} is not a closed solid ({solid.status()}); {hint}.")
    return solid


def _from_manifold(solid):
    np, trimesh = _lazy_imports()
    mesh = solid.to_mesh()
    return trimesh.Trimesh(vertices=np.asarray(mesh.vert_properties, dtype=float)[:, :3], faces=np.asarray(mesh.tri_verts, dtype=np.int64), process=True)


def _write_json(path: Path, data) -> None:
    path.write_text(json.dumps(data, indent=2, sort_keys=False) + "\n")


def _read_json(path: Path) -> dict | None:
    """A JSON object cadkit wrote earlier, or None when the file is missing or unreadable."""
    try:
        data = json.loads(path.read_text())
    except (OSError, ValueError):
        return None
    return data if isinstance(data, dict) else None


def _clear(folder: Path) -> None:
    """Remove a folder cadkit writes afresh; a link there is removed, never followed."""
    if folder.is_symlink() or folder.is_file():
        folder.unlink()
    elif folder.exists():
        shutil.rmtree(folder)


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


def _utc_now() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


@contextlib.contextmanager
def _quiet_stdout():
    """The OCP kernel prints transfer statistics on file descriptor 1; keep them out of the summary."""
    sys.stdout.flush()
    saved = os.dup(1)
    try:
        with open(os.devnull, "w") as sink:
            os.dup2(sink.fileno(), 1)
            yield
    finally:
        os.dup2(saved, 1)
        os.close(saved)


def _colours(report: dict) -> dict:
    """Body name -> colour, in report order: the colour it has in assembly.glb and on the design page."""
    return {name: PALETTE[index % len(PALETTE)] for index, name in enumerate(report.get("bodies", {}))}


def _fmt_box(lo, hi) -> str:
    return " ".join(f"{axis} {lo[i]:.1f}..{hi[i]:.1f}" for i, axis in enumerate("xyz"))


# ---------------------------------------------------------------- poses


def _rotation(axis, degrees):
    np, _ = _lazy_imports()
    axis = np.asarray(axis, dtype=float)
    norm = np.linalg.norm(axis)
    if norm == 0:
        raise Unusable("a rotation axis is [0, 0, 0].")
    x, y, z = axis / norm
    a = math.radians(degrees)
    c, s, t = math.cos(a), math.sin(a), 1 - math.cos(a)
    m = np.eye(4)
    m[:3, :3] = [[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x], [t * x * z - s * y, t * y * z + s * x, t * z * z + c]]
    return m


def _translation(vector):
    np, _ = _lazy_imports()
    m = np.eye(4)
    m[:3, 3] = vector
    return m


def _vec(value, what: str) -> list[float]:
    if not (isinstance(value, list) and len(value) == 3 and all(isinstance(v, (int, float)) and math.isfinite(v) for v in value)):
        raise Unusable(f"{what} must be three numbers, like [0, 0, 10].")
    return [float(v) for v in value]


def _step_matrix(step: dict, where: str):
    """One placement step, in OpenSCAD's meaning: translate, rotate([x,y,z]) or rotate(a, v), about a point."""
    if not isinstance(step, dict):
        raise Unusable(f'{where}: each step is an object such as {{"rotate": [0, 30, 0], "about": [0, 0, 10]}}.')
    unknown = set(step) - {"translate", "rotate", "axis", "angle", "about"}
    if unknown:
        raise Unusable(f"{where}: unknown key(s) {sorted(unknown)}; use translate, rotate, axis with angle, and about.")
    if "translate" in step:
        if set(step) != {"translate"}:
            raise Unusable(f"{where}: a translate step stands alone.")
        return _translation(_vec(step["translate"], f"{where}.translate"))
    about = _vec(step.get("about", [0, 0, 0]), f"{where}.about")
    if "rotate" in step:
        rx, ry, rz = _vec(step["rotate"], f"{where}.rotate")
        # OpenSCAD's rotate([x, y, z]) turns about X, then Y, then Z.
        turn = _rotation([0, 0, 1], rz) @ _rotation([0, 1, 0], ry) @ _rotation([1, 0, 0], rx)
    elif "axis" in step and "angle" in step:
        angle = step["angle"]
        if not isinstance(angle, (int, float)) or not math.isfinite(angle):
            raise Unusable(f"{where}.angle must be a number of degrees.")
        turn = _rotation(_vec(step["axis"], f"{where}.axis"), float(angle))
    else:
        raise Unusable(f"{where}: give translate, rotate, or axis with angle.")
    return _translation(about) @ turn @ _translation([-c for c in about])


def _place(steps, where: str):
    np, _ = _lazy_imports()
    if isinstance(steps, dict):
        steps = [steps]
    if not isinstance(steps, list):
        raise Unusable(f"{where}: a list of steps.")
    matrix = np.eye(4)
    for index, step in enumerate(steps):
        # Each later step acts on the already placed body, as nested OpenSCAD transforms read from the inside out.
        matrix = _step_matrix(step, f"{where}[{index}]") @ matrix
    return matrix


def _sweep_values(sweep: dict, where: str) -> list[float]:
    try:
        start, stop = float(sweep["from"]), float(sweep["to"])
    except (KeyError, TypeError, ValueError) as exc:
        raise Unusable(f"{where}: a sweep needs numbers from and to.") from exc
    # NaN or inf would place every body nowhere, and the check would pass states it never evaluated.
    if not (math.isfinite(start) and math.isfinite(stop)):
        raise Unusable(f"{where}: from and to must be finite numbers.")
    steps = sweep.get("steps", 12)
    if isinstance(steps, bool) or not isinstance(steps, int) or not 1 <= steps <= MAX_SWEEP_STEPS:
        raise Unusable(f"{where}.steps must be a whole number 1..{MAX_SWEEP_STEPS}.")
    if steps == 1:
        return [start]
    return [start + (stop - start) * i / (steps - 1) for i in range(steps)]


def _sweep_matrix(sweep: dict, value: float, where: str):
    if "axis" in sweep:
        return _step_matrix({"axis": sweep["axis"], "angle": value, "about": sweep.get("about", [0, 0, 0])}, where)
    if "direction" in sweep:
        np, _ = _lazy_imports()
        d = np.asarray(_vec(sweep["direction"], f"{where}.direction"))
        n = np.linalg.norm(d)
        if n == 0:
            raise Unusable(f"{where}.direction is [0, 0, 0].")
        return _translation(d / n * value)
    raise Unusable(f"{where}: a sweep turns about an axis (axis, about, from, to in degrees) or slides along a direction (direction, from, to in mm).")


def _read_poses(path: Path | None, bodies: list[str], model=None) -> dict:
    if path is None:
        return {"poses": [{"name": "assembled"}], "ignore": [], "tolerance_mm3": 0.01}
    try:
        data = _resolve_names(json.loads(path.read_text()), model)
    except (OSError, json.JSONDecodeError) as exc:
        raise Unusable(f"{path}: {exc}") from exc
    if not isinstance(data, dict) or not isinstance(data.get("poses"), list) or not data["poses"]:
        raise Unusable(f'{path}: expected {{"poses": [{{"name": ..., "place": {{body: [steps]}}, "sweep": {{...}}}}]}}.')
    for index, pose in enumerate(data["poses"]):
        where = f"poses[{index}]"
        if not isinstance(pose, dict) or not isinstance(pose.get("name"), str) or not pose["name"]:
            raise Unusable(f"{where}: every pose has a name.")
        unknown = set(pose) - {"name", "place", "sweep"}
        if unknown:
            raise Unusable(f"{where}: unknown key(s) {sorted(unknown)}.")
        if not isinstance(pose.get("place", {}), dict):
            raise Unusable(f'{where}.place maps each body to its steps, like {{"lid": [{{"translate": [0, 0, 5]}}]}}.')
        for body in pose.get("place", {}):
            if body not in bodies:
                raise Unusable(f"{where}.place: no body {body!r}; bodies are {bodies}.")
        sweep = pose.get("sweep")
        if sweep is not None:
            if not isinstance(sweep, dict):
                raise Unusable(f'{where}.sweep is an object, like {{"body": "lid", "direction": [0, 0, 1], "from": 0, "to": 30}}.')
            moving = _sweep_bodies(sweep, f"{where}.sweep")
            if not moving or any(b not in bodies for b in moving):
                raise Unusable(f"{where}.sweep: name the moving body (body) or bodies (bodies) from {bodies}.")
    ignore = data.get("ignore", [])
    if not isinstance(ignore, list) or not all(isinstance(p, list) and len(p) == 2 and all(b in bodies for b in p) for p in ignore):
        raise Unusable(f'{path}: ignore is a list of body pairs, like [["pin", "base"]].')
    data.setdefault("tolerance_mm3", 0.01)
    tolerance = data["tolerance_mm3"]
    # A non-finite tolerance would hide every overlap.
    if isinstance(tolerance, bool) or not isinstance(tolerance, (int, float)) or not math.isfinite(tolerance) or tolerance < 0:
        raise Unusable(f"{path}: tolerance_mm3 is a finite number of mm3, 0 or more, like 0.01.")
    data["ignore"] = ignore
    return _poses_extras(data, bodies, path)


def _pose_states(pose: dict, bodies: list[str]):
    """(label, {body: 4x4}) for each state of a pose: one, or one per sweep value."""
    np, _ = _lazy_imports()
    where = f"pose {pose['name']!r}"
    base = {b: _place(pose.get("place", {}).get(b, []), f"{where}.place.{b}") for b in bodies}
    sweep = pose.get("sweep")
    if not sweep:
        return [(pose["name"], base)]
    # Each state moves the sweep's bodies by its value: one move for all of them, or each motion its share.
    unit = _sweep_unit(sweep)
    states = []
    for value in _sweep_values(sweep, f"{where}.sweep"):
        moves = _sweep_moves(sweep, value, f"{where}.sweep")
        placed = {b: (moves[b] @ m if b in moves else m) for b, m in base.items()}
        states.append((f"{pose['name']} @ {value:g}{unit}", placed))
    return states


# ---------------------------------------------------------------- render


def _openscad() -> str:
    exe = shutil.which("openscad")
    if not exe:
        raise Unusable("openscad is not installed here. CAD runs in the CAD sandbox image: make sandbox-enable MODE=container IMAGE=cad.")
    return exe


def _openscad_flags(exe: str) -> list[str]:
    try:
        run = subprocess.run([exe, "--help"], capture_output=True, text=True, timeout=30)
    except (OSError, subprocess.TimeoutExpired):
        return []
    text = run.stdout + run.stderr
    # Newer OpenSCAD builds render through Manifold, often a hundred times faster than CGAL.
    return ["--backend=manifold"] if "--backend" in text else []


def _measure(mesh) -> dict:
    np, trimesh = _lazy_imports()
    lo, hi = mesh.bounds
    shells = mesh.split(only_watertight=False)
    info = {
        "size_mm": [_r(v, 2) for v in (hi - lo)],
        "min_mm": [_r(v, 2) for v in lo],
        "max_mm": [_r(v, 2) for v in hi],
        "triangles": int(len(mesh.faces)),
        "watertight": bool(mesh.is_watertight),
        "shells": int(len(shells)),
        "area_mm2": _r(mesh.area, 1),
    }
    if mesh.is_volume:
        info["volume_mm3"] = _r(mesh.volume, 1)
        info["solid_mass_g_pla"] = _r(mesh.volume / 1000 * PLA_DENSITY_G_CM3, 1)
        info["center_of_mass_mm"] = [_r(v, 2) for v in mesh.center_mass]
    return {**info, **_shell_facts(mesh, shells)}


def _assembly_glb(meshes: dict, target: Path) -> None:
    np, trimesh = _lazy_imports()
    # glTF is metres and Y-up: (x, y, z) mm -> (x, z, -y) m, as the file preview expects.
    to_gltf = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1]], dtype=float) * np.array([0.001, 0.001, 0.001, 1.0])[:, None]
    scene = trimesh.Scene()
    for index, (name, mesh) in enumerate(meshes.items()):
        copy = mesh.copy()
        colour = PALETTE[index % len(PALETTE)].lstrip("#")
        rgba = [int(colour[i : i + 2], 16) for i in (0, 2, 4)] + [255]
        copy.visual = trimesh.visual.ColorVisuals(copy, face_colors=np.tile(rgba, (len(copy.faces), 1)))
        copy.apply_transform(to_gltf)
        scene.add_geometry(copy, node_name=name, geom_name=name)
    target.write_bytes(scene.export(file_type="glb"))


def _overlaps(meshes: dict, matrices: dict | None, ignore: list, tolerance: float, clearance: float) -> tuple[list, list]:
    """Pairwise intersection volume and smallest gap of the placed bodies."""
    solids = {}
    for name, mesh in meshes.items():
        solid = _to_manifold(name, mesh)
        if matrices is not None:
            solid = solid.transform(matrices[name][:3, :4])
        solids[name] = solid
    skip = {frozenset(p) for p in ignore}
    clashes, gaps = [], []
    for a, b in itertools.combinations(solids, 2):
        if frozenset((a, b)) in skip:
            continue
        common = solids[a] ^ solids[b]
        volume = common.volume()
        if volume > tolerance:
            box = common.bounding_box()
            clashes.append({"pair": [a, b], "overlap_mm3": _r(volume, 3), "where": _fmt_box(box[:3], box[3:])})
            continue
        search = max(clearance * 4, 2.0)
        gap = solids[a].min_gap(solids[b], search)
        gaps.append({"pair": [a, b], "min_gap_mm": _r(gap, 3) if gap < search else None, "tight": bool(gap < clearance), "search_mm": _r(search, 3)})
    return clashes, gaps


def _render_set(exe: str, flags: list[str], source_path: Path, folder: Path, bodies: list[str], defines: list[str], timeout: int) -> dict:
    """Render each body of *source_path* into *folder* and measure it; the report as a dict."""
    _lazy_imports()  # a missing library stops here, not after a long render
    started = time.monotonic()
    report = {"model": str(source_path), "defines": defines, "bodies": {}, "warnings": [], "echo": []}
    for name in bodies or ["part"]:
        out = folder / f"{name}.stl"
        command = [exe, "-o", str(out), "--export-format", "binstl", *flags]
        if bodies:
            command += ["-D", f'part="{name}"']
        for define in defines:
            command += ["-D", define]
        command.append(str(source_path))
        try:
            run = subprocess.run(command, capture_output=True, text=True, timeout=timeout, cwd=source_path.parent)
        except subprocess.TimeoutExpired:
            report["bodies"][name] = {"error": f"render took longer than {timeout} s; keep the feature: render again with a higher --timeout, lower $fn for a draft only, and round in 2D or with BOSL2 where a minkowski does it."}
            continue
        log = (run.stdout + run.stderr).splitlines()
        report["warnings"] += [f"{name}: {line}" for line in log if line.startswith(("WARNING", "DEPRECATED"))]
        report["echo"] += [f"{name}: {line[6:]}" for line in log if line.startswith("ECHO:")][:50]
        failed = _render_error(log, run.returncode, out)
        if failed:
            report["bodies"][name] = {"error": failed, "file": out.name}
            continue
        mesh = _rendered(out)
        if len(mesh.faces) == 0:
            report["bodies"][name] = {"error": "the body is empty: nothing is drawn for this part value", "file": out.name}
            continue
        report["bodies"][name] = {"file": out.name, **_measure(mesh)}
    report["seconds"] = _r(time.monotonic() - started, 1)
    return report


def _print_bodies(report: dict) -> None:
    for name, info in report["bodies"].items():
        if "error" in info:
            print(f"  {name}: ERROR {info['error']}")
            continue
        size = " x ".join(f"{v:g}" for v in info["size_mm"])
        extra = _volume_text(name, info)
        shells = "" if info["shells"] == 1 else f", {info['shells']} separate shells"
        print(f"  {name}: {size} mm, {extra}{shells}, {info['triangles']} triangles" + _shell_lines(info))


def cmd_render(args) -> int:
    np, trimesh = _lazy_imports()
    source_path = Path(args.model).resolve()
    if not source_path.is_file():
        raise Unusable(f"{source_path} does not exist.")
    source = source_path.read_text(errors="replace")
    bodies = _bodies_of(source, args.bodies, source_path.suffix == ".py")
    for define in args.define:
        if not DEFINE.match(define):
            raise Unusable(f"-D {define!r}: write name=value, like -D wall=2 or -D 'label=\"A\"'.")
    exe = _engine(source_path, args.define)
    flags = _engine_flags(exe)
    version = _next_version(Path(args.design).resolve())
    shutil.copyfile(source_path, version / _working_name(source_path))
    report = {"version": version.name, **_render_bodies(exe, flags, source_path, version, bodies, args.define, args.timeout, args.jobs)}
    meshes = {n: trimesh.load(version / i["file"], force="mesh") for n, i in report["bodies"].items() if "error" not in i}
    if meshes:
        _assembly_glb(meshes, version / "assembly.glb")
    solid = {n: m for n, m in meshes.items() if m.is_volume}
    if len(solid) > 1:
        clashes, gaps = _overlaps(solid, None, [], 0.01, args.clearance)
        report["assembled"] = {"clashes": clashes, "gaps": gaps}
    layout = None
    if args.print_layout:
        folder = version / "print"
        folder.mkdir()
        layout = {"version": f"{version.name}/print", **_render_bodies(exe, flags, source_path, folder, _made_names(bodies), [*args.define, 'layout="print"'], args.timeout, args.jobs)}
        _write_json(folder / "report.json", _laid_out(source_path, folder, layout))
    _write_json(version / "report.json", report)

    count = len(bodies or ["part"])
    print(f"{version.name}: {len(meshes)}/{count} bodies rendered in {report['seconds']} s -> {version}")
    _print_rendered(report, _working_file(version))
    for clash in report.get("assembled", {}).get("clashes", []):
        print(f"  CLASH as modelled: {clash['pair'][0]} / {clash['pair'][1]} overlap {clash['overlap_mm3']} mm3 at {clash['where']}")
    for line in report["warnings"][:10]:
        print(f"  {line}")
    if report["echo"]:
        print(f"  echo: {len(report['echo'])} lines in report.json")
    if layout is not None:
        print(f'  print layout (layout="print") -> {version / "print"}')
        _print_layout(layout)
    print(f"  files: {', '.join(sorted(p.name for p in version.iterdir()))}")
    failed = any("error" in i for r in (report, layout or {"bodies": {}}) for i in r["bodies"].values())
    unsound = [n for n, m in meshes.items() if not m.is_volume]
    if unsound:
        print(f"  not closed solids: {', '.join(unsound)} - check unions that only touch, zero-thickness walls, or 2D shapes left in the part.")
    return 2 if failed or not meshes else (1 if unsound or report.get("assembled", {}).get("clashes") else 0)


# ---------------------------------------------------------------- check


def cmd_check(args) -> int:
    version = _version_dir(Path(args.path))
    meshes = _load_meshes(version)
    bodies = list(meshes)
    poses = _read_poses(Path(args.poses).resolve() if args.poses else None, bodies, version)
    if len(bodies) < 2:
        raise Unusable("collision checks need at least two bodies.")
    results, worst = [], None
    clash_count = 0
    for pose in poses["poses"]:
        for label, matrices in _pose_states(pose, bodies):
            clashes, gaps = _overlaps(meshes, matrices, poses["ignore"], float(poses["tolerance_mm3"]), args.clearance)
            clash_count += len(clashes)
            results.append({"pose": pose["name"], "state": label, "clashes": clashes, "gaps": gaps, "floating": _floating(meshes, matrices, pose, poses, clashes, gaps, args.clearance)})
            for gap in gaps:
                if gap["min_gap_mm"] is not None and (worst is None or gap["min_gap_mm"] < worst[0]):
                    worst = (gap["min_gap_mm"], gap["pair"], label)
    states = len(results)
    out = {"version": version.name, "poses_file": args.poses, "clearance_mm": args.clearance, "states": states, "clashes": clash_count, "results": results}
    _write_json(version / "check.json", out)

    print(f"{_label(version)}: {states} states checked across {len(poses['poses'])} poses, {len(bodies)} bodies")
    # One line per pair and pose: a sweep that clashes in ten states is one finding, shown at its worst.
    findings: dict[tuple, dict] = {}
    for result in results:
        items = [("CLASH", c, c["overlap_mm3"]) for c in result["clashes"]] + [("tight", g, -g["min_gap_mm"]) for g in result["gaps"] if g["tight"]]
        for kind, item, badness in items:
            key = (kind, item["pair"][0], item["pair"][1], result["pose"])
            entry = findings.setdefault(key, {"states": [], "worst": None, "badness": None})
            entry["states"].append(result["state"])
            if entry["badness"] is None or badness > entry["badness"]:
                entry["worst"], entry["badness"], entry["at"] = item, badness, result["state"]
    for shown, ((kind, a, b, _), entry) in enumerate(findings.items()):
        if shown == 15:
            print(f"  ... {len(findings) - 15} more in check.json")
            break
        item = entry["worst"]
        text = f"{item['overlap_mm3']} mm3 at {item['where']}" if kind == "CLASH" else f"gap {item['min_gap_mm']} mm < {args.clearance} mm"
        count = len(entry["states"])
        spread = f" in {count} states, worst at [{entry['at']}]" if count > 1 else f" at [{entry['at']}]"
        print(f"  {kind} {a} / {b}{spread}: {text}")
    if worst:
        print(f"  smallest gap: {worst[0]} mm, {worst[1][0]} / {worst[1][1]} at [{worst[2]}]")
    floating = _print_floating(results, args.clearance)
    return _check_verdict(clash_count, floating)


# ---------------------------------------------------------------- views


def _plt():
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    return plt


def _placed_meshes(version: Path, args) -> dict:
    meshes = _load_meshes(version)
    if not args.pose:
        return meshes
    if not args.poses:
        raise Unusable("--pose needs --poses FILE.")
    poses = _read_poses(Path(args.poses).resolve(), list(meshes), version)
    match = [p for p in poses["poses"] if p["name"] == args.pose]
    if not match:
        raise Unusable(f"no pose named {args.pose!r} in {args.poses}.")
    pose = dict(match[0])
    if pose.get("sweep") and args.at is not None:
        pose["sweep"] = {**pose["sweep"], "from": args.at, "to": args.at, "steps": 1}
    elif pose.get("sweep"):
        pose.pop("sweep")
    _, matrices = _pose_states(pose, list(meshes))[0]
    placed = {}
    for name, mesh in meshes.items():
        copy = mesh.copy()
        copy.apply_transform(matrices[name])
        placed[name] = copy
    return placed


def _bounds(meshes: dict):
    np, _ = _lazy_imports()
    lo = np.min([m.bounds[0] for m in meshes.values()], axis=0)
    hi = np.max([m.bounds[1] for m in meshes.values()], axis=0)
    return lo, hi


def _draw_shaded(ax, meshes: dict, elev: float, azim: float, bounds=None, colours: dict | None = None) -> None:
    """The bodies on a 2D axis as an orthographic picture with a depth buffer and edge lines, and a scale bar.

    The picture is rasterised at the axis's own size in pixels (_raster, under "picture"), so it shows 1:1: every
    face hides what is behind it, a flat face cut into many triangles shows no line inside it, and creases, steps
    and outlines are drawn. matplotlib's 3D axis sorted whole triangles by depth with no depth buffer, so faces
    shattered and inner faces showed through outer ones. *bounds* frames the picture on a box, so pictures drawn
    side by side share a scale; without it the picture fits the bodies. The legend's proxies are the colours used.
    """
    fig = ax.figure
    # The axis's size in pixels at the figure's dpi: the picture is drawn for exactly that box.
    box = ax.get_position()
    width = max(int(round(box.width * fig.get_figwidth() * fig.dpi)), 32)
    height = max(int(round(box.height * fig.get_figheight() * fig.dpi)), 32)
    names = list(meshes)
    palette = [(colours or {}).get(name, PALETTE[index % len(PALETTE)]) for index, name in enumerate(names)]
    rgb, _, _, mm_per_px = _raster([meshes[name] for name in names], elev, azim, width, height, bounds, palette)
    # Pixel coordinates, y down as in the picture: the scale bar is drawn in the same units.
    ax.imshow(rgb, interpolation="nearest", extent=(0, width, height, 0))
    for name, colour in zip(names, palette):
        ax.plot([], [], color=colour, label=name, linewidth=6)
    _scale_bar(ax, mm_per_px, width, height)
    ax.set_xlim(0, width)
    ax.set_ylim(height, 0)
    ax.set_axis_off()


def _shaded(meshes: dict, target: Path, colours: dict | None = None) -> None:
    """shaded.png: iso, front, right and top on one 1320 x 990 image, each an orthographic picture with a scale bar.

    Four fixed quarters of 660 x 495 pixels, iso top left with the legend, and a title strip over each picture that
    names its directions, so a feature on the wrong face reads from the picture, not from axis ticks. No
    tight_layout: each picture maps 1:1 to its pixels at the figure's 110 dpi, and the design page's card, which
    crops the image to its top-left quarter (ui/style.js), shows the iso view. One image rather than four keeps
    the model to one view_image call per version, and to one of the few images the conversation keeps in view.
    The section pictures stay in sections.png (_sections): a cut shows what no outside view can.
    """
    plt = _plt()
    bounds = _bounds(meshes)
    fig = plt.figure(figsize=(12, 9), dpi=110)
    # A quarter is 660 x 495 pixels: the strip at its top holds the title, the picture the rest.
    strip = SHADED_TITLE_PX / (9 * 110)
    for index, (title, elev, azim) in enumerate(SHADED_VIEWS):
        left, bottom = index % 2 / 2, 0.5 - index // 2 / 2
        ax = fig.add_axes((left, bottom, 0.5, 0.5 - strip))
        # Every panel is framed on the same box, so a posed part keeps its place in the picture from view to view.
        _draw_shaded(ax, meshes, elev, azim, bounds, colours)
        fig.text(left + 0.008, bottom + 0.5 - strip / 2, title, fontsize=11, va="center", parse_math=False)
        if index == 0:
            ax.legend(loc="upper left", fontsize=8)
    # savefig keeps the figure's dpi, the one each picture was sized for, so nothing is resampled.
    fig.savefig(target)
    plt.close(fig)


SECTION_AXES = {"x": (1, 2, [1, 0, 0]), "y": (0, 2, [0, 1, 0]), "z": (0, 1, [0, 0, 1])}
SECTION_NAMES = {"x": "side", "y": "front", "z": "plan"}


def _draw_section(ax, meshes: dict, axis: str, value: float, colours: dict | None = None, limits=None) -> list[str]:
    """One section plane through the bodies on a 2D axis; the names of the bodies it cuts."""
    np, trimesh = _lazy_imports()
    from matplotlib.collections import LineCollection
    from matplotlib.patches import Polygon as Patch

    u, v, normal = SECTION_AXES[axis]
    origin = [value if letter == axis else 0.0 for letter in "xyz"]
    cut = []
    for colour_index, (name, mesh) in enumerate(meshes.items()):
        colour = (colours or {}).get(name, PALETTE[colour_index % len(PALETTE)])
        lines = trimesh.intersections.mesh_plane(mesh, plane_normal=normal, plane_origin=origin)
        if len(lines) == 0:
            continue
        cut.append(name)
        for polygon in _polygons(lines[:, :, [u, v]]):
            ax.add_patch(Patch(polygon, closed=True, facecolor=colour, alpha=0.35, edgecolor=colour, linewidth=1.2))
        # One artist for the whole cut, drawn as its lines were: one for each segment took 1 GB for a plate of 900 holes.
        ax.add_collection(LineCollection(lines[:, :, [u, v]], colors=colour, linewidths=1.0, capstyle="projecting", joinstyle="round", zorder=2))
        ax.plot([], [], color=colour, label=name, linewidth=4)
    ax.grid(True, linewidth=0.3)
    ax.set_xlabel(f"{'xyz'[u]} mm")
    ax.set_ylabel(f"{'xyz'[v]} mm")
    if limits is not None:
        # Fixed limits, so sheets side by side share one scale; the axes box takes the aspect instead.
        (u_lo, u_hi), (v_lo, v_hi) = limits
        ax.set_xlim(u_lo, u_hi)
        ax.set_ylim(v_lo, v_hi)
        ax.set_aspect("equal", adjustable="box")
    else:
        ax.set_aspect("equal", adjustable="datalim")
        ax.autoscale_view()
    return cut


def _sections(meshes: dict, specs: list[tuple[str, float]], target: Path) -> list[dict]:
    plt = _plt()
    columns = min(3, len(specs))
    rows = math.ceil(len(specs) / columns)
    fig, grid = plt.subplots(rows, columns, figsize=(6 * columns, 5 * rows), dpi=110, squeeze=False)
    summary = []
    for index, (axis, value) in enumerate(specs):
        ax = grid[index // columns][index % columns]
        cut = _draw_section(ax, meshes, axis, value)
        ax.set_title(f"{SECTION_NAMES[axis]} section at {axis} = {value:g} mm" + ("" if cut else " (cuts nothing)"))
        if cut:
            ax.legend(fontsize=8, loc="best")
        summary.append({"plane": f"{axis}={value:g}", "bodies_cut": cut})
    for index in range(len(specs), rows * columns):
        grid[index // columns][index % columns].axis("off")
    with warnings_module.catch_warnings():
        warnings_module.simplefilter("ignore")
        fig.tight_layout()
    fig.savefig(target)
    plt.close(fig)
    return summary


def _polygons(segments):
    """Closed outlines from 2D segments, for filling; an outline that does not close is drawn as lines only."""
    try:
        from shapely.geometry import MultiLineString
        from shapely.ops import polygonize, unary_union
    except ImportError:
        return []
    merged = unary_union(MultiLineString([[tuple(p) for p in s] for s in segments.round(4)]))
    return [list(p.exterior.coords) for p in polygonize(merged) if p.area > 1e-6]


def _parse_sections(text: str | None, meshes: dict, flag: str = "--sections") -> list[tuple[str, float]]:
    np, _ = _lazy_imports()
    if not text:
        lo = np.min([m.bounds[0] for m in meshes.values()], axis=0)
        hi = np.max([m.bounds[1] for m in meshes.values()], axis=0)
        mid = (lo + hi) / 2
        return [("z", _r(mid[2], 2)), ("y", _r(mid[1], 2)), ("x", _r(mid[0], 2))]
    specs = []
    for item in text.split(","):
        match = re.fullmatch(r"\s*([xyz])\s*=\s*(-?\d+(?:\.\d+)?)\s*", item)
        if not match:
            raise Unusable(f"{flag} {item!r}: write axis=value, like z=5,y=0,x=12.5.")
        specs.append((match.group(1), float(match.group(2))))
    if len(specs) > 9:
        raise Unusable(f"at most 9 planes in {flag}.")
    return specs


def cmd_views(args) -> int:
    version = _version_dir(Path(args.path))
    meshes = _placed_meshes(version, args)
    folder = version / "views"
    folder.mkdir(exist_ok=True)
    suffix = "" if not args.pose else "-" + re.sub(r"[^A-Za-z0-9_-]+", "-", args.pose).strip("-") + ("" if args.at is None else f"-{args.at:g}")
    shaded = folder / f"shaded{suffix}.png"
    sections = folder / f"sections{suffix}.png"
    triangles = sum(len(m.faces) for m in meshes.values())
    if triangles > 150000:
        print(f"  note: {triangles} triangles; render and check take longer at this size: lower $fn for a draft only, not on the version you deliver.")
    _shaded(meshes, shaded, _colours(_load_report(version)))
    summary = _sections(meshes, _parse_sections(args.sections, meshes), sections)
    print(f"{_label(version)}: views written. Look at both images before judging the part:")
    print(f"  {shaded}  (iso, front, right, top)")
    print(f"  {sections}  ({', '.join(s['plane'] + (' cuts ' + '/'.join(s['bodies_cut']) if s['bodies_cut'] else ' cuts nothing') for s in summary)})")
    return 0


# ---------------------------------------------------------------- print


def _parse_bed(text: str) -> list[float]:
    match = re.fullmatch(r"(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)", text)
    if not match:
        raise Unusable("--bed is WxDxH in mm, like 250x210x220.")
    return [float(g) for g in match.groups()]


def _overhang_regions(mesh, angle: float, bed_z: float) -> tuple[list[dict], float]:
    np, trimesh = _lazy_imports()
    normals = mesh.face_normals
    limit = -math.sin(math.radians(angle + 0.1))  # an exact 45 degree bevel reads a hair steeper from an STL's rounded corners
    on_bed = (normals[:, 2] < -0.999) & (np.abs(mesh.triangles[:, :, 2] - bed_z).max(axis=1) < 0.05)
    down = (normals[:, 2] < limit) & ~on_bed
    contact = float(mesh.area_faces[on_bed].sum())
    if not down.any():
        return [], contact
    index = np.nonzero(down)[0]
    keep = set(index.tolist())
    pairs = [p for p in mesh.face_adjacency if p[0] in keep and p[1] in keep]
    groups = trimesh.graph.connected_components(pairs, nodes=index, min_len=1)
    regions = []
    for group in groups:
        group = np.asarray(sorted(group))
        area = float(mesh.area_faces[group].sum())
        if area < 1.0:
            continue
        points = mesh.triangles[group].reshape(-1, 3)
        lo, hi = points.min(axis=0), points.max(axis=0)
        flat = bool((normals[group, 2] < -0.999).all())
        span = float(min(hi[0] - lo[0], hi[1] - lo[1]))
        kind = "overhang"
        if flat:
            kind = "bridge" if _held_both_sides(mesh, group, float(lo[2])) else "ledge"
        regions.append(
            {
                "kind": kind,
                "area_mm2": _r(area, 1),
                "z_mm": [_r(lo[2], 2), _r(hi[2], 2)],
                "where": _fmt_box(lo, hi),
                "span_mm": _r(span, 1) if flat else None,
                # Across its narrow side: the top of a small horizontal hole is a strip a few mm wide.
                "width_mm": _r(span, 1),
                # A surface's angle from vertical: 0 for a wall, 90 for a flat ceiling.
                "steepest_deg_from_vertical": _r(math.degrees(math.asin(min(1.0, float(-normals[group, 2].min())))), 1),
            }
        )
    regions.sort(key=lambda r: -r["area_mm2"])
    return regions, contact


def _narrow(region: dict, width: float) -> bool:
    """The top of a small horizontal hole or a short chamfer: a strip a few mm wide and under 1.5 mm tall prints anyway."""
    low, high = region["z_mm"]
    return region["width_mm"] <= width and high - low <= 1.5


def _held_both_sides(mesh, group, z: float, probes: int = 40) -> bool:
    """Whether a flat ceiling rests on material at both ends (a bridge) rather than one (a ledge).

    Points on the ceiling look out along eight directions in the layer just below it; a
    point is held when two opposite directions both meet material. Most points held is a bridge.
    """
    np, trimesh = _lazy_imports()
    try:
        from shapely.geometry import LineString, MultiLineString, Point
        from shapely.ops import polygonize, unary_union
    except ImportError:
        return True
    lines = trimesh.intersections.mesh_plane(mesh, plane_normal=[0, 0, 1], plane_origin=[0, 0, z - 0.3])
    if len(lines) == 0:
        return False
    below = unary_union(list(polygonize(unary_union(MultiLineString([[tuple(p) for p in seg] for seg in lines[:, :, :2].round(4)])))))
    if below.is_empty:
        return False
    centres = mesh.triangles_center[group][:, :2]
    weights = mesh.area_faces[group]
    rng = np.random.default_rng(7)
    picks = centres[rng.choice(len(centres), size=min(probes, len(centres)), replace=False, p=weights / weights.sum())]
    reach = float(np.ptp(mesh.bounds[:, :2], axis=0).max()) + 1.0
    directions = [(1, 0), (0, 1), (0.7071, 0.7071), (0.7071, -0.7071)]
    held = 0
    for x, y in picks:
        start = Point(x, y)
        if below.buffer(0.05).contains(start):
            held += 1  # material directly under this point
            continue
        for dx, dy in directions:
            ahead = LineString([(x, y), (x + dx * reach, y + dy * reach)])
            behind = LineString([(x, y), (x - dx * reach, y - dy * reach)])
            if ahead.intersects(below) and behind.intersects(below):
                held += 1
                break
    return held >= 0.8 * len(picks)


def _thin_walls(mesh, minimum: float, samples: int = 3000) -> dict:
    np, trimesh = _lazy_imports()
    points, faces = trimesh.sample.sample_surface_even(mesh, samples, seed=7)
    directions = -mesh.face_normals[faces]
    origins = points + directions * 1e-3
    hits, rays, struck = mesh.ray.intersects_location(origins, directions, multiple_hits=False)
    wall = (mesh.face_normals[struck] * directions[rays]).sum(axis=1) > 0.2  # beside a sharp edge a ray grazes the next face: no wall there
    if not wall.any():
        return {"sampled": int(len(points))}
    thickness = np.linalg.norm(hits - origins[rays], axis=1)[wall]
    thin = rays[wall][thickness < minimum]
    result = {"sampled": int(len(points)), "min_mm": _r(thickness.min(), 2), "p1_mm": _r(np.percentile(thickness, 1), 2), "below_min": int(len(thin))}
    if len(thin):
        result["thin_where"] = _fmt_box(points[thin].min(axis=0), points[thin].max(axis=0))
    return result


def _slice(version: Path, files: list[Path], bed: list[float], supports: bool = False) -> dict:
    exe = shutil.which("prusa-slicer") or shutil.which("PrusaSlicer")
    if not exe:
        return {"skipped": "no slicer here (prusa-slicer is in the CAD sandbox image)"}
    gcode = version / "print.gcode"
    w, d, _ = bed
    command = [
        exe, "--export-gcode", "--output", str(gcode), "--bed-shape", f"0x0,{w:g}x0,{w:g}x{d:g},0x{d:g}",
        "--layer-height", "0.2", "--fill-density", "15%", "--perimeters", "2", "--filament-density", str(PLA_DENSITY_G_CM3),
        "--filament-diameter", "1.75", "--nozzle-diameter", "0.4",
        # One plate: without --merge the slicer slices each file on its own and the last one overwrites the G-code.
        "--merge", *(["--support-material"] if supports else []), *[str(f) for f in files],
    ]  # fmt: skip
    try:
        run = subprocess.run(command, capture_output=True, text=True, timeout=600)
    except subprocess.TimeoutExpired:
        return {"error": "the slicer took longer than 600 s"}
    if run.returncode != 0 or not gcode.is_file():
        tail = (run.stderr or run.stdout).strip().splitlines()[-3:]
        return {"error": " / ".join(tail) or f"slicer exited {run.returncode}"}
    found = {}
    # The slicer's own warnings ("Low bed adhesion / rest.stl, strut.stl") are everything but progress lines.
    notes = [line.strip() for line in (run.stdout + run.stderr).splitlines() if line.strip() and "=>" not in line and not line.startswith("Slicing result") and not SLICER_LOG.match(line.strip())]
    if notes:
        found["warnings"] = [" ".join(notes)[:400]]
    with gcode.open(errors="replace") as handle:
        for line in handle:
            for key, label in (("filament used [g]", "filament_g"), ("filament used [mm]", "filament_mm"), ("estimated printing time (normal mode)", "time")):
                if line.startswith(f"; {key} ="):
                    found[label] = line.split("=", 1)[1].strip()
    found["settings"] = _gcode_settings(gcode, found, supports)
    found["gcode"] = gcode.name
    return found


def cmd_print(args) -> int:
    np, trimesh = _lazy_imports()
    version = _version_dir(Path(args.path))
    if (version / "print" / "report.json").is_file():
        version = version / "print"
    elif version.name != "print":
        print(f"  note: {version.name} has no print layout, so the bodies are checked where they sit in the assembly. Render with --print-layout to check them laid out for the bed.")
    label = _label(version)
    report = _load_report(version)
    every = _load_meshes(version)
    meshes = _made(every, version)
    bed = _parse_bed(args.bed)
    lo = np.min([m.bounds[0] for m in meshes.values()], axis=0)
    hi = np.max([m.bounds[1] for m in meshes.values()], axis=0)
    bed_z = float(lo[2])
    problems, bodies = _first_layer(meshes, bed_z), {}
    for name, mesh in meshes.items():
        own_lo, own_hi = mesh.bounds
        regions, contact = _overhang_regions(mesh, args.overhang, float(own_lo[2]))
        info = {"contact_mm2": _r(contact, 1), "regions": regions[:8], "walls": _thin_walls(mesh, args.min_wall) if mesh.is_volume else {"skipped": "not a closed solid"}}
        if abs(own_lo[2] - bed_z) > 0.05:
            problems.append(f"{name} starts at z={own_lo[2]:.2f}, above the bed (z={bed_z:.2f}): it would print in mid-air")
        if contact < 1.0:
            problems.append(f"{name} has no flat face on the bed")
        for region in regions:
            if region["kind"] == "bridge" and region["span_mm"] is not None and region["span_mm"] > args.max_bridge:
                problems.append(f"{name}: bridge spans {region['span_mm']} mm (> {args.max_bridge}) at {region['where']}")
            elif region["kind"] == "ledge" and region["area_mm2"] > args.max_overhang_area:
                problems.append(f"{name}: {region['area_mm2']} mm2 flat ledge held on one side only at {region['where']}: needs support, or a 45 deg chamfer under it")
            elif region["kind"] == "overhang" and region["area_mm2"] > args.max_overhang_area and not _narrow(region, args.narrow):
                problems.append(f"{name}: {region['area_mm2']} mm2 overhang steeper than {args.overhang} deg at {region['where']}")
        walls = info["walls"]
        if walls.get("below_min"):
            problems.append(f"{name}: {walls['below_min']} of {walls['sampled']} samples thinner than {args.min_wall} mm at {walls.get('thin_where')}")
        bodies[name] = info
    size = hi - lo
    if any(size[i] > bed[i] for i in range(3)):
        problems.append(f"layout is {size[0]:.1f} x {size[1]:.1f} x {size[2]:.1f} mm, the bed {args.bed} mm")
    solids = {n: m for n, m in meshes.items() if m.is_volume}
    gaps = []
    if len(solids) > 1:
        clashes, gaps = _overlaps(solids, None, [], 0.01, args.min_gap)
        problems += [f"{c['pair'][0]} / {c['pair'][1]} overlap on the bed ({c['overlap_mm3']} mm3): they would print fused" for c in clashes]
        problems += [f"{g['pair'][0]} / {g['pair'][1]} only {g['min_gap_mm']} mm apart (< {args.min_gap}): may fuse" for g in gaps if g["tight"]]
    sliced = _slice_bodies(version, meshes, report, bed) if args.slice else {"skipped": "run with --slice"}
    # A slicer warning (low bed adhesion, "consider enabling supports") is a print problem like ours.
    problems += [f"slicer says: {warning}" for warning in sliced.get("warnings", [])]
    out = {"version": label, "bed_mm": bed, "overhang_deg": args.overhang, "min_wall_mm": args.min_wall, "layout_mm": [_r(v, 2) for v in size], "bodies": bodies, "gaps": gaps, "slicer": sliced, "problems": problems}
    out["references"], out["captive"] = [n for n in every if n not in meshes], _captive(solids)
    _write_json(version / "print.json", out)

    print(f"{label}: print layout {size[0]:.1f} x {size[1]:.1f} x {size[2]:.1f} mm on a {args.bed} mm bed")
    if len(every) > len(meshes):
        print(f"  references, not printed: {', '.join(n for n in every if n not in meshes)}")
    for name, info in bodies.items():
        regions = info["regions"]
        worst = f", largest {regions[0]['kind']} {regions[0]['area_mm2']} mm2 at z {regions[0]['z_mm'][0]}..{regions[0]['z_mm'][1]}" if regions else ""
        walls = info["walls"]
        wall = f", thinnest wall {walls['min_mm']} mm" if "min_mm" in walls else ""
        print(f"  {name}: bed contact {info['contact_mm2']} mm2, {len(regions)} down-facing regions{worst}{wall}")
    if "error" in sliced:
        print(f"  slicer: ERROR {sliced['error']}")
    elif "skipped" in sliced:
        print(f"  slicer: {sliced['skipped']}")
    else:
        print(_slicer_text(sliced))
    problems = _waived(_loads(out, args, version, meshes), Path(args.waive).resolve() if args.waive else None)
    for problem in problems:
        print(f"  PROBLEM {problem}")
    return _print_verdict(out, problems, sliced, version)


# ---------------------------------------------------------------- STEP


def _nest_shells(volumes: list[float], holds) -> list[list[int]]:
    """A body's closed shells grouped into solids: each outer shell, then the voids directly inside it.

    `volumes` are the shells' signed volumes (a void's is negative); `holds(outer, void)` says whether that outer
    shell encloses that void. A void goes to the smallest outer shell that holds it, so a part captive in a cavity
    is a solid of its own and the cavity stays with the wall around it. A void nothing holds stays alone, and the
    STEP check then reports the body rather than hiding the fault.
    """
    outers = sorted((i for i, v in enumerate(volumes) if v > 0), key=lambda i: volumes[i])
    groups = {i: [i] for i in outers}
    alone = []
    for i, volume in enumerate(volumes):
        if volume > 0:
            continue
        holder = next((o for o in outers if holds(o, i)), None)
        if holder is None:
            alone.append([i])
        else:
            groups[holder].append(i)
    return [groups[i] for i in sorted(groups)] + alone


def _outer_shells(mesh) -> int:
    """How many solids a closed mesh is: its shells that enclose material rather than a void."""
    return sum(1 for shell in mesh.split(only_watertight=False) if shell.volume > 0)


def _step(mesh, target: Path) -> None:
    try:
        from OCP.BRep import BRep_Builder
        from OCP.BRepBuilderAPI import BRepBuilderAPI_MakeSolid, BRepBuilderAPI_Sewing
        from OCP.IFSelect import IFSelect_RetDone
        from OCP.STEPControl import STEPControl_AsIs, STEPControl_Writer
        from OCP.StlAPI import StlAPI_Reader
        from OCP.TopAbs import TopAbs_SHELL
        from OCP.TopExp import TopExp_Explorer
        from OCP.TopoDS import TopoDS, TopoDS_Compound, TopoDS_Shape
    except ImportError as exc:
        raise Unusable(OCP_MISSING) from exc
    scratch = target.with_suffix(".tmp.stl")

    def sewn(part):
        part.export(scratch)
        shape = TopoDS_Shape()
        StlAPI_Reader().Read(shape, str(scratch))
        scratch.unlink()
        sewing = BRepBuilderAPI_Sewing(1e-4)
        sewing.Add(shape)
        sewing.Perform()
        result = sewing.SewedShape()
        explorer, shells = TopExp_Explorer(result, TopAbs_SHELL), []
        while explorer.More():
            shells.append(TopoDS.Shell_s(explorer.Current()))
            explorer.Next()
        return result, shells

    def solid(shells):
        maker = BRepBuilderAPI_MakeSolid()
        for shell in shells:
            maker.Add(shell)
        return maker.Solid()

    # STEP writes a solid's first shell as its outside and every other shell as a void, so a body in pieces
    # is one solid per piece, each holding only the voids inside it.
    parts = mesh.split(only_watertight=False) if mesh.is_volume else []
    if len(parts) > 1:

        def holds(outer, void):
            (lo, hi), (vlo, vhi) = parts[outer].bounds, parts[void].bounds
            return bool((vlo >= lo).all() and (vhi <= hi).all() and parts[outer].contains(parts[void].vertices[:1])[0])

        shells = [sewn(part)[1] for part in parts]
        result, builder = TopoDS_Compound(), BRep_Builder()
        builder.MakeCompound(result)
        for group in _nest_shells([float(part.volume) for part in parts], holds):
            builder.Add(result, solid([shell for i in group for shell in shells[i]]))
    else:
        whole, shells = sewn(mesh)
        result = solid(shells) if shells else whole
    writer = STEPControl_Writer()
    with _quiet_stdout():
        writer.Transfer(result, STEPControl_AsIs)
        status = writer.Write(str(target))
    if status != IFSelect_RetDone:
        raise Unusable(f"the STEP writer failed for {target.name}")


def _read_step(path: Path):
    """The shape a STEP file holds, or None when it does not read as one."""
    try:
        from OCP.IFSelect import IFSelect_RetDone
        from OCP.STEPControl import STEPControl_Reader
    except ImportError as exc:
        raise Unusable(OCP_MISSING) from exc
    reader = STEPControl_Reader()
    with _quiet_stdout():
        status = reader.ReadFile(str(path))
        if status == IFSelect_RetDone:
            reader.TransferRoots()
    if status != IFSelect_RetDone:
        return None
    shape = reader.OneShape()
    return None if shape.IsNull() else shape


def _step_facts(shape) -> dict:
    """Solids, open shells, volume and the tight bounding box of a B-rep shape."""
    from OCP.Bnd import Bnd_Box
    from OCP.BRep import BRep_Tool
    from OCP.BRepBndLib import BRepBndLib
    from OCP.BRepGProp import BRepGProp
    from OCP.GProp import GProp_GProps
    from OCP.TopAbs import TopAbs_SHELL, TopAbs_SOLID
    from OCP.TopExp import TopExp_Explorer

    def each(kind):
        explorer = TopExp_Explorer(shape, kind)
        while explorer.More():
            yield explorer.Current()
            explorer.Next()

    shells = list(each(TopAbs_SHELL))
    props = GProp_GProps()
    BRepGProp.VolumeProperties_s(shape, props)
    facts = {
        "solids": sum(1 for _ in each(TopAbs_SOLID)),
        "shells": len(shells),
        # A shell is closed when every edge joins two of its faces.
        "open_shells": sum(1 for shell in shells if not BRep_Tool.IsClosed_s(shell)),
        "volume_mm3": float(props.Mass()),
    }
    box = Bnd_Box()
    BRepBndLib.AddOptimal_s(shape, box, False, False)
    if not box.IsVoid():
        x0, y0, z0, x1, y1, z1 = box.Get()
        facts["min_mm"], facts["max_mm"] = [_r(v, 4) for v in (x0, y0, z0)], [_r(v, 4) for v in (x1, y1, z1)]
    return facts


def _tessellate(shape):
    """A B-rep shape as one triangle mesh, faces joined along their shared edges."""
    np, trimesh = _lazy_imports()
    from OCP.BRep import BRep_Tool
    from OCP.BRepMesh import BRepMesh_IncrementalMesh
    from OCP.TopAbs import TopAbs_FACE, TopAbs_REVERSED
    from OCP.TopExp import TopExp_Explorer
    from OCP.TopLoc import TopLoc_Location
    from OCP.TopoDS import TopoDS

    BRepMesh_IncrementalMesh(shape, STEP_DEFLECTION_MM, False, STEP_ANGLE_RAD, True)
    vertices, faces = [], []
    explorer = TopExp_Explorer(shape, TopAbs_FACE)
    while explorer.More():
        face = TopoDS.Face_s(explorer.Current())
        location = TopLoc_Location()
        triangulation = BRep_Tool.Triangulation_s(face, location)
        if triangulation is not None:
            transform = location.Transformation()
            offset = len(vertices) - 1  # OCP counts nodes from 1
            vertices += [triangulation.Node(i).Transformed(transform).Coord() for i in range(1, triangulation.NbNodes() + 1)]
            flip = face.Orientation() == TopAbs_REVERSED
            for i in range(1, triangulation.NbTriangles() + 1):
                a, b, c = triangulation.Triangle(i).Get()
                faces.append((offset + a, offset + c, offset + b) if flip else (offset + a, offset + b, offset + c))
        explorer.Next()
    if not faces:
        return trimesh.Trimesh()
    mesh = trimesh.Trimesh(vertices=np.asarray(vertices, dtype=float), faces=np.asarray(faces, dtype=np.int64), process=False)
    # Neighbouring faces repeat the nodes of their shared edge; joining them closes the surface.
    mesh.merge_vertices(digits_vertex=6)
    mesh.update_faces(mesh.nondegenerate_faces())
    mesh.remove_unreferenced_vertices()
    return mesh


# ---------------------------------------------------------------- export


def _off_pct(value: float, expected: float) -> float:
    return abs(value - expected) / abs(expected) * 100 if expected else (0.0 if value == expected else math.inf)


def _verify_step(path: Path, mesh) -> dict:
    """Re-import a body's STEP: a solid per piece of its mesh, closed shells, and the volume and box of the mesh."""
    entry = {"file": path.name, "kind": "STEP", "ok": False, "problems": []}
    problems = entry["problems"]
    shape = _read_step(path)
    if shape is None:
        problems.append("does not read back as STEP")
        return entry
    facts = _step_facts(shape)
    entry.update({**facts, "volume_mm3": _r(facts["volume_mm3"], 3)})
    if facts["open_shells"]:
        problems.append(f"{facts['open_shells']} of {facts['shells']} shells are open")
    if not mesh.is_volume:
        problems.append("its mesh is not a closed solid, so the STEP is not one either")
    else:
        pieces = entry["mesh_pieces"] = _outer_shells(mesh)
        if facts["solids"] != pieces:
            problems.append(f"{facts['solids']} solids where its mesh is {pieces} piece{'' if pieces == 1 else 's'}")
        expected = float(mesh.volume)
        off = _off_pct(facts["volume_mm3"], expected)
        entry.update(mesh_volume_mm3=_r(expected, 3), volume_off_pct=_r(off, 3))
        if off > VERIFY_VOLUME_PCT:
            problems.append(f"volume {facts['volume_mm3']:.1f} mm3, its mesh {expected:.1f} mm3 ({off:.2f}% > {VERIFY_VOLUME_PCT}%)")
    if "min_mm" not in facts:
        problems.append("holds no geometry")
    else:
        box_off = max(abs(a - float(b)) for a, b in zip([*facts["min_mm"], *facts["max_mm"]], [*mesh.bounds[0], *mesh.bounds[1]]))
        entry["box_off_mm"] = _r(box_off, 4)
        if box_off > VERIFY_BOX_MM:
            problems.append(f"bounding box {box_off:.3f} mm off its mesh's (> {VERIFY_BOX_MM} mm)")
    entry["ok"] = not problems
    return entry


def _verify_3mf(path: Path, meshes: dict) -> dict:
    """Re-load bodies.3mf: one object per body, each with its body's volume."""
    np, trimesh = _lazy_imports()
    entry = {"file": path.name, "kind": "3MF", "ok": False, "problems": []}
    problems = entry["problems"]
    try:
        scene = trimesh.load(path, file_type="3mf", force="scene")
    except Exception as exc:  # a damaged archive raises anything from zipfile to lxml
        problems.append(f"does not load ({type(exc).__name__}: {exc})"[:300])
        return entry
    found = {}
    for node in scene.graph.nodes_geometry:
        transform, geometry = scene.graph[node]
        placed = scene.geometry[geometry].copy()
        placed.apply_transform(transform)
        found[node] = placed
    entry["bodies"] = len(found)
    if len(found) != len(meshes):
        problems.append(f"{len(found)} bodies where the version has {len(meshes)}")
    volumes = {}
    for name, mesh in meshes.items():
        back = found.get(name)
        if back is None:
            problems.append(f"no body named {name}")
            continue
        volumes[name] = _r(back.volume, 1) if back.is_volume else None
        if not mesh.is_volume:
            continue
        if not back.is_volume:
            problems.append(f"{name} is not a closed solid in the 3MF")
        elif _off_pct(float(back.volume), float(mesh.volume)) > VERIFY_VOLUME_PCT:
            problems.append(f"{name}: volume {back.volume:.1f} mm3, its mesh {mesh.volume:.1f} mm3")
    entry["volumes_mm3"] = volumes
    entry["ok"] = not problems
    return entry


def _verify_stl(path: Path, info: dict, label: str) -> dict:
    """Re-read an STL: the triangles and volume its report.json recorded."""
    np, trimesh = _lazy_imports()
    entry = {"file": label, "kind": "STL", "ok": False, "problems": []}
    problems = entry["problems"]
    try:
        mesh = trimesh.load(path, force="mesh", process=True)
    except Exception as exc:  # a missing or truncated file
        problems.append(f"does not load ({type(exc).__name__}: {exc})"[:300])
        return entry
    entry["triangles"] = int(len(mesh.faces))
    if entry["triangles"] != info.get("triangles"):
        problems.append(f"{entry['triangles']} triangles where report.json has {info.get('triangles')}")
    expected = info.get("volume_mm3")
    if isinstance(expected, (int, float)):
        if not mesh.is_volume:
            problems.append("no longer a closed solid")
        else:
            entry["volume_mm3"] = _r(mesh.volume, 1)
            # report.json rounds to 0.1 mm3, so a tiny body is allowed that much.
            if abs(mesh.volume - expected) > max(abs(expected) * VERIFY_VOLUME_PCT / 100, 0.1):
                problems.append(f"volume {mesh.volume:.1f} mm3 where report.json has {expected}")
    entry["ok"] = not problems
    return entry


def _proven(version: Path, body: str) -> dict | None:
    """The passing compare of an editable <body>-cq.step against this version's <body>.stl, both files as they are now."""
    result = _read_json(version / f"{body}-cq.compare.json")
    step, stl = version / f"{body}-cq.step", version / f"{body}.stl"
    if not result or result.get("passed") is not True or not step.is_file() or not stl.is_file():
        return None
    # compare records resolved paths: a pass against another version's STL or the print layout's proves nothing here.
    if Path(str(result.get("a", ""))).resolve() != stl.resolve() or Path(str(result.get("b", ""))).resolve() != step.resolve():
        return None
    # A file changed after its compare is not the one that passed.
    return result if result.get("a_sha256") == _sha256(stl) and result.get("b_sha256") == _sha256(step) else None


def _zip_candidates(version: Path) -> list[str]:
    """Names, relative to the version folder, of what a delivery holds, in order."""
    report = _load_report(version)
    rendered = {n: i for n, i in report.get("bodies", {}).items() if isinstance(i, dict) and "error" not in i and isinstance(i.get("file"), str) and not _is_ref(n)}
    layout = _read_json(version / "print" / "report.json")
    if layout and isinstance(layout.get("bodies"), dict):
        meshes = [f"print/{i['file']}" for n, i in layout["bodies"].items() if isinstance(i, dict) and "error" not in i and isinstance(i.get("file"), str) and not _is_ref(n)]
    else:
        meshes = [i["file"] for i in rendered.values()]
    steps = [f"{n}.step" for n in rendered] + [f"{n}-cq.step" for n in rendered if _proven(version, n)]

    def listing(folder: str, pattern: str) -> list[str]:
        path = version / folder
        return sorted(f"{folder}/{p.name}" for p in path.glob(pattern)) if path.is_dir() and not path.is_symlink() else []

    return [
        *meshes, "bodies.3mf", *steps, _working_file(version).name, "guide.pdf", *listing("views", "*.png"),
        "report.json", "check.json", "print/report.json", "print/print.json", "print.json",
        *listing("test", "*.stl"), "test/test.json",
    ]  # fmt: skip


def _zip_members(version: Path) -> list[tuple[Path, str]]:
    """(file, name in the zip) for each deliverable: only regular files inside the version folder, no links."""
    root = version.resolve()
    members, seen = [], set()
    for arcname in _zip_candidates(root):
        if arcname in seen or not ARCNAME.fullmatch(arcname):
            continue
        path = root / arcname
        if path.is_symlink() or not path.is_file() or not path.resolve().is_relative_to(root):
            continue
        seen.add(arcname)
        members.append((path, arcname))
    return members


def _manifest(version: Path, members: list[tuple[Path, str]], verified: list[dict]) -> dict:
    report = _load_report(version)
    bodies = {n: {k: i.get(k) for k in ("size_mm", "volume_mm3", "solid_mass_g_pla")} for n, i in report.get("bodies", {}).items() if isinstance(i, dict) and "error" not in i and not _is_ref(n)}
    printed = _read_json(version / "print" / "print.json") or _read_json(version / "print.json")
    check = _read_json(version / "check.json")
    problems = [p for p in (printed or {}).get("problems", []) if isinstance(p, str)]
    slicer = (printed or {}).get("slicer") if isinstance((printed or {}).get("slicer"), dict) else {}
    editable = {n: {"file": f"{n}-cq.step", "symmetric_difference_pct": r.get("symmetric_difference_pct")} for n in bodies if (r := _proven(version, n))}
    return {
        "design": version.parent.name,
        "version": version.name,
        "date_utc": _utc_now(),
        "made_by": "cadkit.py export --zip",
        "bodies": bodies,
        "references": [n for n in report.get("bodies", {}) if _is_ref(n)],
        "editable_step": editable,
        "print": None if printed is None else {"checked": printed.get("version"), "bed_mm": printed.get("bed_mm"), "settings": slicer.get("settings"), "filament_g": slicer.get("filament_g"), "time": slicer.get("time")},
        "checks": {
            "poses": {"states": check.get("states"), "clashes": check.get("clashes")} if check else "not run",
            "print": "not run" if printed is None else {"problems": len(problems)},
            "export": {"files_read_back": len(verified), "mismatches": sum(1 for v in verified if not v["ok"])},
        },
        "files": [{"path": arcname, "bytes": path.stat().st_size, "sha256": _sha256(path)} for path, arcname in members],
        "limit": LIMIT,
    }


def _write_zip(version: Path, verified: list[dict]) -> dict:
    """<design>-v<N>.zip with the deliverables and manifest.json, read back member by member."""
    members = _zip_members(version)
    manifest = _manifest(version, members, verified)
    target = version / f"{version.parent.name}-{version.name}.zip"
    partial = version / f".{target.name}.partial"
    with zipfile.ZipFile(partial, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for path, arcname in members:
            archive.write(path, arcname)
        archive.writestr("manifest.json", json.dumps(manifest, indent=2) + "\n")
    os.replace(partial, target)
    entry = {"file": target.name, "kind": "zip", "files": len(members) + 1, "bytes": target.stat().st_size, "sha256": _sha256(target), "problems": []}
    expected = {item["path"]: item["sha256"] for item in manifest["files"]}
    with zipfile.ZipFile(target) as archive:
        broken = archive.testzip()
        if broken:
            entry["problems"].append(f"{broken} is damaged in the zip")
        names = archive.namelist()
        if sorted(names) != sorted([*expected, "manifest.json"]):
            entry["problems"].append("the zip's file list differs from its manifest")
        for name, digest in expected.items():
            if name in names and hashlib.sha256(archive.read(name)).hexdigest() != digest:
                entry["problems"].append(f"{name} differs from its manifest entry")
    entry["ok"] = not entry["problems"]
    return entry


def _exact_steps(version: Path, meshes: dict) -> list[str]:
    """The <body>.step files a CadQuery or SolidCraft render wrote with this version's STLs, for each body that has one."""
    if _working_file(version).suffix not in WORKING:
        return []
    bodies = _load_report(version).get("bodies", {})
    return [f"{n}.step" for n in meshes if isinstance(bodies.get(n), dict) and bodies[n].get("step") == f"{n}.step" and (version / f"{n}.step").is_file()]


def cmd_export(args) -> int:
    np, trimesh = _lazy_imports()
    version = _version_root(Path(args.path))
    if not (args.step or args.threemf or args.zip):
        raise Unusable("choose --step, --3mf, --zip or several.")
    every = _load_meshes(version)
    meshes = _made(every, version)
    written = []
    # A CadQuery or SolidCraft render wrote each body's exact STEP beside its STL: export keeps it, and meshes no other.
    exact = _exact_steps(version, meshes) if args.step else []
    if args.step:
        for name, mesh in meshes.items():
            if f"{name}.step" not in exact and len(mesh.faces) > MAX_STEP_TRIANGLES:
                raise Unusable(f"{name} has {len(mesh.faces)} triangles (> {MAX_STEP_TRIANGLES}), too many for a faceted STEP; lower $fn in model.scad and render again, or export --3mf, which has no such limit.")
        for name, mesh in meshes.items():
            target = version / f"{name}.step"
            if target.name not in exact:
                _step(mesh, target)
                written.append(target.name)
    if args.threemf:
        scene = trimesh.Scene()
        for name, mesh in meshes.items():
            scene.add_geometry(mesh, node_name=name, geom_name=name)
        target = version / "bodies.3mf"
        target.write_bytes(scene.export(file_type="3mf"))
        written.append(target.name)

    # Read back what goes out: every STL the version holds, and each STEP and 3MF written now or zipped.
    verified = []
    for sub in ("", "print", "test"):
        layout = _read_json(version / sub / "report.json")
        for name, info in (layout or {}).get("bodies", {}).items():
            if isinstance(info, dict) and "error" not in info and isinstance(info.get("file"), str) and ARCNAME.fullmatch(f"{sub}/{info['file']}".lstrip("/")) and not _is_ref(name):
                verified.append(_verify_stl(version / sub / info["file"], info, f"{sub}/{info['file']}".lstrip("/")))
    for name, mesh in meshes.items():
        path = version / f"{name}.step"
        if path.name in written or path.name in exact or (args.zip and path.is_file()):
            verified.append(_verify_step(path, mesh))
    if "bodies.3mf" in written or (args.zip and (version / "bodies.3mf").is_file()):
        verified.append(_verify_3mf(version / "bodies.3mf", meshes))
    failed = [v for v in verified if not v["ok"]]
    zipped, stale, removed = None, version / f"{version.parent.name}-{version.name}.zip", False
    if args.zip and failed and stale.is_file():
        stale.unlink()  # an earlier zip no longer matches the folder; delivering it would hide the mismatch
        removed = True
    if args.zip and not failed:
        zipped = _write_zip(version, verified)
        written.append(zipped["file"])
        if not zipped["ok"]:
            failed.append(zipped)
    unproven = [f"{n}-cq.step" for n in meshes if (version / f"{n}-cq.step").is_file() and not _proven(version, n)]
    _write_json(version / "export.json", {"version": version.name, "written": written, "verified": verified, "zip": zipped, "mismatches": len(failed)})

    print(f"{version.name}: wrote {', '.join(written) or 'nothing'} in {version}")
    if exact:
        print(f"  kept the exact STEP {_exact_maker(version)} wrote at render: {', '.join(exact)}")
    if len(every) > len(meshes):
        print(f"  references, not exported: {', '.join(n for n in every if n not in meshes)}")
    good = [v["file"] for v in verified if v["ok"]] + ([zipped["file"]] if zipped and zipped["ok"] else [])
    if good:
        print(f"  read back as written: {', '.join(good[:12])}" + (f" and {len(good) - 12} more" if len(good) > 12 else ""))
    for entry in failed:
        print(f"  FAIL {entry['file']}: {'; '.join(entry['problems'])}")
    if zipped:
        print(f"  {zipped['file']}: {zipped['files']} files with manifest.json (sizes and sha256 of each), {zipped['bytes']} bytes")
    elif args.zip:
        print(f"  zip not written{f', and the earlier {stale.name} removed' if removed else ''}: a file above does not match its body. Fix the cause and export again.")
    for name in unproven:
        print(f"  {name} left out of the zip: no passing compare. Run cadkit.py compare {name.removesuffix('-cq.step')}.stl {name} in this folder.")
    if args.step and len(exact) < len(meshes):
        print("  STEP files are faceted: each triangle of the mesh is a face. Good for fit-checking in a CAD program, not for editing features.")
    elif args.step:
        print(f"  STEP files are {_exact_maker(version)}'s exact solids: faces, holes and fillets open as features in a CAD program.")
    print("  PASS: every file reads back as the body it came from" if not failed else f"  FAIL: {len(failed)} {'file does' if len(failed) == 1 else 'files do'} not read back as written")
    return 1 if failed else 0


# ---------------------------------------------------------------- guide

A4 = (8.27, 11.69)
# "1. ", "2) ", "Step 3: ", "- ": the marker needs a space after it, so "2.5 mm spacer" keeps its number.
STEP_MARK = re.compile(r"^(?:step\s*)?\d{1,3}\s*[.):]\s+|^[-*]\s+", re.IGNORECASE)


def _read_steps(path: Path) -> tuple[list[str], bool]:
    """Assembly steps from model-written plain text, one per paragraph, its own numbering dropped; and whether any was cut."""
    try:
        with path.open("rb") as handle:
            data = handle.read(MAX_STEPS_BYTES + 1)
    except OSError as exc:
        raise Unusable(f"--steps {path}: {exc.strerror or exc}.") from exc
    cut = len(data) > MAX_STEPS_BYTES
    text = data[:MAX_STEPS_BYTES].decode("utf-8", errors="replace").replace("\r\n", "\n")
    steps = []
    for paragraph in re.split(r"\n[ \t]*\n", text):
        # A heading is a title, not a step; a list written without blank lines is still one step per item.
        lines = [line for line in paragraph.split("\n") if not line.lstrip().startswith("#")]
        for item in re.split(r"\n(?=[ \t]*(?:(?:step\s*)?\d{1,3}\s*[.):]|[-*])\s)", "\n".join(lines), flags=re.IGNORECASE):
            flat = STEP_MARK.sub("", " ".join(item.split()))
            if len(flat) > MAX_STEP_CHARS:
                flat, cut = flat[: MAX_STEP_CHARS - 1].rstrip() + "…", True
            if flat:
                steps.append(flat)
    if len(steps) > MAX_STEPS:
        steps, cut = steps[:MAX_STEPS], True
    return steps, cut


def _problems_of(name: str, problems) -> list[str]:
    """The print problems that concern one body: its own, a pair it is in, a slicer warning naming its file."""
    mine = []
    for problem in problems if isinstance(problems, list) else []:
        if not isinstance(problem, str):
            continue
        own = problem.startswith((f"{name} ", f"{name}:")) or re.match(rf"^\S+ / {re.escape(name)} ", problem)
        if own or re.search(rf"(?<![A-Za-z0-9_-]){re.escape(name)}\.stl\b", problem):
            mine.append(problem)
    return mine


def _bed_note(name: str, layout: dict | None, printed: dict | None) -> str:
    """How a body lies on the bed, from the print layout's report and print.json."""
    if not layout:
        return "as modelled (no print layout)"
    info = layout.get("bodies", {}).get(name)
    if not isinstance(info, dict) or "error" in info or not isinstance(info.get("size_mm"), list):
        return "not in the print layout"
    x, y, z = info["size_mm"]
    note = f"{x:g} x {y:g} mm footprint, {z:g} mm tall"
    body = ((printed or {}).get("bodies") or {}).get(name)
    if isinstance(body, dict) and isinstance(body.get("contact_mm2"), (int, float)):
        note += f", {body['contact_mm2']:g} mm2 flat on the bed"
    return note


def _slicer_line(printed: dict | None) -> str:
    if printed is None:
        return "Slicer: not run; this version has no print.json (cadkit.py print --slice)."
    slicer = printed.get("slicer") if isinstance(printed.get("slicer"), dict) else {}
    if slicer.get("filament_g"):
        return f"Slicer, the whole plate in one print: {slicer['filament_g']} g, {slicer.get('time', '?')} ({slicer.get('settings', 'settings not recorded')})."
    if slicer.get("error"):
        return f"Slicer: failed ({slicer['error']})."
    return f"Slicer: not run ({slicer.get('skipped', 'cadkit.py print --slice')})."


def _check_lines(check: dict | None, printed: dict | None, exported: dict | None) -> list[str]:
    """The checks page as lines; a check that did not run is a line saying so."""
    lines = []
    if not check:
        lines.append("Poses and sweeps: not checked; this version has no check.json (cadkit.py check).")
    else:
        results = [r for r in check.get("results", []) if isinstance(r, dict)]
        states: dict = {}
        for result in results:
            states[result.get("pose")] = states.get(result.get("pose"), 0) + 1
        sweeps = sum(1 for count in states.values() if count > 1)
        lines.append(f"Poses and sweeps: {len(results)} states across {len(states)} poses ({sweeps} sweeps), clearance {check.get('clearance_mm')} mm.")
        worst: dict = {}
        for result in results:
            for clash in result.get("clashes", []):
                key = (tuple(clash.get("pair", [])), result.get("pose"))
                if key not in worst or clash.get("overlap_mm3", 0) > worst[key][0].get("overlap_mm3", 0):
                    worst[key] = (clash, result.get("state"))
        for (pair, pose), (clash, state) in list(worst.items())[:10]:
            lines.append(f"Clash: {' / '.join(map(str, pair))} in pose {pose}, worst {clash.get('overlap_mm3')} mm3 at [{state}], {clash.get('where')}.")
        if not worst:
            lines.append("Clashes: none in any state.")
        gaps = [(g["min_gap_mm"], g.get("pair", []), r.get("state")) for r in results for g in r.get("gaps", []) if isinstance(g, dict) and isinstance(g.get("min_gap_mm"), (int, float))]
        if gaps:
            gap, pair, state = min(gaps, key=lambda item: item[0])
            lines.append(f"Smallest gap: {gap} mm, {' / '.join(map(str, pair))} at [{state}].")
        else:
            lines.append("Smallest gap: no pair of bodies within the search distance.")
    if not printed:
        lines.append("Print: not checked; this version has no print.json (cadkit.py print --slice).")
    else:
        problems = [p for p in printed.get("problems", []) if isinstance(p, str)]
        lines.append(f"Print check of {printed.get('version')} on a {' x '.join(f'{v:g}' for v in printed.get('bed_mm') or [])} mm bed: " + (f"{len(problems)} problems." if problems else "no problem found."))
        lines += [f"Problem: {problem}" for problem in problems[:15]]
        if len(problems) > 15:
            lines.append(f"... {len(problems) - 15} more in print.json.")
        lines.append(_slicer_line(printed))
    if exported:
        verified = [v for v in exported.get("verified", []) if isinstance(v, dict)]
        bad = [v for v in verified if not v.get("ok")]
        lines.append(f"Export: {len(verified) - len(bad)} of {len(verified)} files read back as the bodies they came from.")
        lines += [f"Mismatch: {v.get('file')}: {'; '.join(map(str, v.get('problems', [])))}" for v in bad[:10]]
    return lines


def _wrap(lines: list[str], width: int) -> list[str]:
    wrapped = []
    for line in lines:
        wrapped += textwrap.wrap(line, width=width, subsequent_indent="    ") or [""]
    return wrapped


class _Guide:
    """The pages of guide.pdf: A4, text in points, renders rasterized."""

    def __init__(self, pdf, plt, footer: str):
        self.pdf, self.plt, self.footer, self.pages = pdf, plt, footer, 0

    def page(self, heading: str | None = None):
        fig = self.plt.figure(figsize=A4, dpi=150)
        if heading:
            fig.text(0.07, 0.95, heading, fontsize=17, weight="bold", va="top", parse_math=False)
        return fig

    def text(self, fig, lines: list[str], x: float = 0.07, top: float = 0.9, bottom: float = 0.07, size: float = 9.5, width: int = 100) -> list[str]:
        """Write wrapped lines down the page; the lines that did not fit."""
        step = size * 1.45 / 72 / A4[1]
        wrapped = _wrap(lines, width)
        y = top
        for index, line in enumerate(wrapped):
            if y < bottom:
                return wrapped[index:]
            fig.text(x, y, line, fontsize=size, va="top", parse_math=False)
            y -= step
        return []

    def flow(self, heading: str, lines: list[str], **kwargs) -> None:
        """As many pages as the lines need, the heading repeated."""
        rest = _wrap(lines, kwargs.pop("width", 100))
        first = True
        while first or rest:
            fig = self.page(heading if first else f"{heading} (continued)")
            rest = self.text(fig, rest, width=10_000, **kwargs)
            self.finish(fig)
            first = False

    def finish(self, fig) -> None:
        self.pages += 1
        fig.text(0.5, 0.025, f"{self.footer} · page {self.pages}", ha="center", fontsize=7, color="#666666", parse_math=False)
        self.pdf.savefig(fig)
        self.plt.close(fig)


def cmd_guide(args) -> int:
    np, trimesh = _lazy_imports()
    plt = _plt()
    from matplotlib.backends.backend_pdf import PdfPages

    version = _version_root(Path(args.path))
    steps, steps_cut = _read_steps(Path(args.steps).resolve()) if args.steps else (None, False)
    report = _load_report(version)
    every = _load_meshes(version)
    meshes = _made(every, version)
    colours = _colours(report)
    layout_report = _read_json(version / "print" / "report.json")
    try:
        layout = {n: m for n, m in _load_meshes(version / "print").items() if not _is_ref(n)} if layout_report else {}
    except Unusable:
        layout = {}
    printed = _read_json(version / "print" / "print.json") or _read_json(version / "print.json")
    check = _read_json(version / "check.json")
    exported = _read_json(version / "export.json")
    design = version.parent.name
    title = " ".join((args.title or design).split())[:80] or design
    date = _utc_now()[:10]
    notes = []
    if check is None:
        notes.append("no check.json: the checks page says the poses were not checked")
    if printed is None:
        notes.append("no print.json: the parts and checks pages say printing was not checked")
    if steps is None:
        notes.append("no --steps: the assembly page says no steps were given")
    elif steps_cut:
        notes.append(f"steps.md was cut to {MAX_STEPS} steps of at most {MAX_STEP_CHARS} characters")
    if not layout:
        notes.append("no print layout: each body page shows the body as assembled")
    if len(every) > len(meshes):
        notes.append(f"references left out of the guide, not made: {', '.join(n for n in every if n not in meshes)}")

    target = version / "guide.pdf"
    partial = version / ".guide.pdf.partial"
    metadata = {"Title": f"{title} ({version.name})", "Subject": "Print and assembly guide", "Creator": "cadkit.py guide"}
    with warnings_module.catch_warnings():
        warnings_module.simplefilter("ignore")
        with PdfPages(partial, metadata=metadata) as pdf:
            guide = _Guide(pdf, plt, f"{design} {version.name} · {date}")
            # Cover: the title, the version and the shaded assembly.
            fig = guide.page()
            fig.text(0.07, 0.93, title, fontsize=24, weight="bold", va="top", parse_math=False)
            guide.text(fig, [f"Print and assembly guide · design {design}, version {version.name} · {date} (UTC)", f"{len(meshes)} bodies: {', '.join(meshes)}"], top=0.88, size=11, width=85)
            ax = fig.add_axes([0.03, 0.1, 0.94, 0.7])
            _draw_shaded(ax, meshes, 28, -58, colours=colours)
            ax.legend(loc="upper left", fontsize=8)
            ax.set_title("assembled", fontsize=10)
            guide.finish(fig)

            # Parts: one row per body; the slicer's grams are for the whole plate.
            rows = []
            for name, info in report.get("bodies", {}).items():
                if _is_ref(name):
                    continue
                if not isinstance(info, dict) or "error" in info:
                    rows.append([name, "render error", "", ""])
                    continue
                mass = f"~{info['solid_mass_g_pla']:g} g" if isinstance(info.get("solid_mass_g_pla"), (int, float)) else "not a closed solid"
                rows.append([name, " x ".join(f"{v:g}" for v in info.get("size_mm", [])), mass, _bed_note(name, layout_report, printed)])
            for start in range(0, max(len(rows), 1), 16):
                fig = guide.page("Parts" if start == 0 else "Parts (continued)")
                lines = [_slicer_line(printed), f"Solid mass is the volume in PLA ({PLA_DENSITY_G_CM3} g/cm3) as if printed solid; the slicer's grams are what the print uses."]
                guide.text(fig, lines, top=0.9, size=9.5)
                ax = fig.add_axes([0.07, 0.1, 0.86, 0.72])
                ax.axis("off")
                # A table cell does not wrap on its own: wrap each to its column and give the row the height of its tallest cell.
                chunk = [["\n".join(_wrap([cell], width)) for cell, width in zip(row, (22, 22, 16, 52))] for row in rows[start : start + 16] or [["(no body)", "", "", ""]]]
                table = ax.table(cellText=chunk, colLabels=["Body", "Size, mm", "Solid mass", "On the bed"], loc="upper left", cellLoc="left", colLoc="left", colWidths=[0.2, 0.2, 0.15, 0.45])
                table.auto_set_font_size(False)
                table.set_fontsize(8.5)
                tallest = [1] + [max(cell.count("\n") + 1 for cell in row) for row in chunk]
                for (row, _), cell in table.get_celld().items():
                    cell.get_text().set_parse_math(False)
                    cell.set_height(cell.get_height() * (0.6 + tallest[row]))
                guide.finish(fig)

            # One page per body: its numbers, its print notes and problems, the way it lies on the bed.
            for name, mesh in meshes.items():
                info = report["bodies"][name]
                fig = guide.page(f"Body: {name}")
                size = " x ".join(f"{v:g}" for v in info.get("size_mm", []))
                lines = [f"Size as assembled: {size} mm" + (f", volume {info['volume_mm3']:g} mm3, ~{info['solid_mass_g_pla']:g} g solid PLA." if "volume_mm3" in info else ", not a closed solid.")]
                lines.append(f"On the bed: {_bed_note(name, layout_report, printed)}.")
                body = ((printed or {}).get("bodies") or {}).get(name)
                if printed is None:
                    lines.append("Print: not checked; this version has no print.json (cadkit.py print).")
                elif isinstance(body, dict):
                    regions = [r for r in body.get("regions", []) if isinstance(r, dict)]
                    walls = body.get("walls") if isinstance(body.get("walls"), dict) else {}
                    note = f"Print check: {len(regions)} down-facing regions"
                    if regions:
                        note += f", the largest a {regions[0].get('kind')} of {regions[0].get('area_mm2')} mm2"
                    if "min_mm" in walls:
                        note += f"; thinnest wall {walls['min_mm']} mm"
                    lines.append(note + ".")
                    lines += [f"Problem: {p}" for p in _problems_of(name, printed.get("problems"))] or ["No print problem found for this body."]
                rest = guide.text(fig, lines, top=0.9)
                ax = fig.add_axes([0.05, 0.06, 0.9, 0.62])
                shown = {name: layout[name]} if name in layout else {name: mesh}
                _draw_shaded(ax, shown, 28, -58, colours=colours)
                ax.set_title("laid out for printing (the print layout)" if name in layout else "as assembled (no print layout)", fontsize=10)
                if rest:
                    fig.text(0.07, 0.69, f"... {len(rest)} more lines in print.json", fontsize=8, parse_math=False)
                _finish_body(guide, fig, name, mesh)

            # Assembly: the model's steps next to the assembled render.
            if steps is None:
                lines = ["No assembly steps were given. Write them to steps.md, one step per paragraph, and run cadkit.py guide with --steps steps.md."]
            elif not steps:
                lines = ["The steps file holds no step."]
            else:
                lines = [f"{index}. {step}" for index, step in enumerate(steps, 1)]
            rest, first = _wrap(lines, 52), True
            while first or rest:
                fig = guide.page("Assembly" if first else "Assembly (continued)")
                if first:
                    ax = fig.add_axes([0.47, 0.35, 0.52, 0.55])
                    _draw_shaded(ax, meshes, 28, -58, colours=colours)
                    ax.legend(loc="upper left", fontsize=7)
                rest = guide.text(fig, rest, top=0.9, width=10_000, size=10)
                guide.finish(fig)
                first = False

            # Checks, and the limit of every figure in the guide.
            guide.flow("Checks", [*_check_lines(check, printed, exported), "", f"Limit: {LIMIT}"], top=0.9)
    os.replace(partial, target)

    print(f"{version.name}: guide.pdf written, {guide.pages} pages -> {target}")
    for note in notes:
        print(f"  note: {note}")
    return 0


# ---------------------------------------------------------------- study


def _parse_param(text: str, defines: list[str]) -> tuple[str, list[tuple[str, str]]]:
    """--param name=v1,v2,...: the name and (value, folder name) pairs, each value one -D would take."""
    name, equals, rest = text.partition("=")
    name = name.strip()
    if not equals or not IDENTIFIER.match(name):
        raise Unusable(f"--param {text!r}: write name=v1,v2,..., like --param r=8,10,12.")
    values = [value.strip() for value in rest.split(",")]
    if any(not value for value in values):
        raise Unusable(f"--param {text!r}: a value is empty; write name=v1,v2,..., like --param r=8,10,12.")
    if len(values) > MAX_STUDY_VALUES:
        raise Unusable(f"--param: at most {MAX_STUDY_VALUES} values in one study.")
    for define in defines:
        if define.partition("=")[0].strip() == name:
            raise Unusable(f"-D {define!r} sets {name}, which --param varies; leave it out.")
    pairs, folders = [], {}
    for value in values:
        if not DEFINE.match(f"{name}={value}") or len(value) > 40 or re.search(r"[\s/\\]", value):
            raise Unusable(f"--param value {value!r}: a number or a short OpenSCAD value without spaces or slashes, like 2.5, true or '\"M3\"'.")
        folder = re.sub(r"[^A-Za-z0-9.+-]+", "_", value).strip("_.") or "value"
        if folder in folders:
            raise Unusable(f"--param values {folders[folder]!r} and {value!r} would share the folder {folder}; give each value once.")
        folders[folder] = value
        pairs.append((value, folder))
    return name, pairs


def _study_sheet(name: str, drawn: list[tuple[str, dict]], plane: tuple[str, float] | None, colours: dict, target: Path) -> tuple[str, float]:
    """compare.png: one column per value, the shaded iso above one section plane, every column at one scale."""
    np, _ = _lazy_imports()
    plt = _plt()
    present = [meshes for _, meshes in drawn if meshes]
    lo = np.min([_bounds(m)[0] for m in present], axis=0)
    hi = np.max([_bounds(m)[1] for m in present], axis=0)
    axis, value = plane or ("z", _r((lo[2] + hi[2]) / 2, 2))
    u, v, _ = SECTION_AXES[axis]
    pad = 0.05 * max(hi[u] - lo[u], hi[v] - lo[v], 1.0)
    limits = ((lo[u] - pad, hi[u] + pad), (lo[v] - pad, hi[v] + pad))
    columns = len(drawn)
    fig = plt.figure(figsize=(3.4 * columns + 0.6, 7.4), dpi=90)
    pictures = []
    for index, (label, meshes) in enumerate(drawn):
        top = fig.add_subplot(2, columns, index + 1)
        bottom = fig.add_subplot(2, columns, columns + index + 1)
        top.set_title(f"{name} = {label}", parse_math=False)
        top.set_axis_off()
        if not meshes:
            bottom.text(0.5, 0.5, "render error", ha="center", va="center", transform=bottom.transAxes)
            continue
        pictures.append((top, meshes))
        cut = _draw_section(bottom, meshes, axis, value, colours, limits)
        bottom.set_title(f"{SECTION_NAMES[axis]} section at {axis} = {value:g}" + ("" if cut else " (cuts nothing)"), fontsize=9)
    with warnings_module.catch_warnings():
        warnings_module.simplefilter("ignore")
        fig.tight_layout()
    # Drawn once the layout is final, so each picture is rasterised at its own box's size; every column on one box.
    for index, (top, meshes) in enumerate(pictures):
        _draw_shaded(top, meshes, 28, -58, (lo, hi), colours)
        if index == 0:
            top.legend(loc="upper left", fontsize=7)
    fig.savefig(target)
    plt.close(fig)
    return axis, value


def cmd_study(args) -> int:
    np, trimesh = _lazy_imports()
    source_path = Path(args.model).resolve()
    if not source_path.is_file():
        raise Unusable(f"{source_path} does not exist.")
    source = source_path.read_text(errors="replace")
    bodies = _bodies_of(source, args.bodies, source_path.suffix == ".py")
    for define in args.define:
        if not DEFINE.match(define):
            raise Unusable(f"-D {define!r}: write name=value, like -D wall=2 or -D 'label=\"A\"'.")
    name, values = _parse_param(args.param, args.define)
    plane = None
    if args.section:
        planes = _parse_sections(args.section, {})
        if len(planes) != 1:
            raise Unusable("--section is one plane, like z=5.")
        plane = planes[0]
    poses_path = Path(args.poses).resolve() if args.poses else None
    if poses_path is not None:
        _read_poses(poses_path, bodies, (source_path, args.define))  # a bad file stops the study before any render
    exe = _engine(source_path, [*args.define, *(f"{name}={value}" for value, _ in values)])
    flags = _engine_flags(exe)
    root = Path(args.design).resolve() / "studies" / name
    _clear(root)  # a study run again replaces its last run
    root.mkdir(parents=True)
    shutil.copyfile(source_path, root / _working_name(source_path))
    started = time.monotonic()
    names = bodies or ["part"]
    colours = {body: PALETTE[index % len(PALETTE)] for index, body in enumerate(names)}
    rows, drawn = [], []
    for value, folder_name in values:
        folder = root / folder_name
        folder.mkdir()
        report = {"version": f"studies/{name}/{folder_name}", "study": {name: value}, **_render_bodies(exe, flags, source_path, folder, bodies, [*args.define, f"{name}={value}"], args.timeout, None)}
        _write_json(folder / "report.json", report)
        meshes = {n: trimesh.load(folder / i["file"], force="mesh") for n, i in report["bodies"].items() if "error" not in i}
        errors = {n: i["error"] for n, i in report["bodies"].items() if "error" in i}
        unsound = [n for n, m in meshes.items() if not m.is_volume]
        row = {"value": value, "folder": folder_name, "bodies": {n: {"size_mm": i.get("size_mm"), "volume_mm3": i.get("volume_mm3"), **({"error": i["error"]} if "error" in i else {})} for n, i in report["bodies"].items()}}
        row.update(errors=errors, not_closed=unsound, states=0, clashes=None, smallest_gap=None)
        if not errors and not unsound and len(meshes) > 1:
            poses = _read_poses(poses_path, list(meshes), (source_path, [*args.define, f"{name}={value}"]))
            row["clashes"] = 0
            for pose in poses["poses"]:
                for label, matrices in _pose_states(pose, list(meshes)):
                    clashes, gaps = _overlaps(meshes, matrices, poses["ignore"], float(poses["tolerance_mm3"]), args.clearance)
                    row["states"] += 1
                    row["clashes"] += len(clashes)
                    for gap in gaps:
                        if gap["min_gap_mm"] is not None and (row["smallest_gap"] is None or gap["min_gap_mm"] < row["smallest_gap"]["mm"]):
                            row["smallest_gap"] = {"mm": gap["min_gap_mm"], "pair": gap["pair"], "state": label}
        row["passes"] = bool(meshes) and not errors and not unsound and not row["clashes"]
        rows.append(row)
        drawn.append((value, meshes))
    sheet = None
    if any(meshes for _, meshes in drawn):
        sheet = root / "compare.png"
        plane = _study_sheet(name, drawn, plane, colours, sheet)
    out = {"param": name, "values": [value for value, _ in values], "defines": args.define, "poses_file": args.poses, "clearance_mm": args.clearance}
    out.update(section=f"{plane[0]}={plane[1]:g}" if plane else None, seconds=_r(time.monotonic() - started, 1), results=rows)
    _write_json(root / "study.json", out)

    print(f"study {name}: {len(values)} values rendered in {out['seconds']} s -> {root}")
    if not _is_solidcraft(source) and not re.search(rf"^\s*{name}\s*=", _strip_comments(source), flags=re.MULTILINE):
        print(f"  note: {source_path.name} assigns no {name} at the top level, so every value may render the same model.")
    checked = [row["states"] for row in rows if row["states"]]
    if checked:
        print(f"  each value checked in {max(checked)} states" + (f" from {args.poses}" if args.poses else " (as modelled)") + f", clearance {args.clearance} mm")
    header = [name, "clashes", "smallest gap", *[f"{body} mm3" for body in names]]
    table = []
    for row in rows:
        clash = "render error" if row["errors"] else ("not closed" if row["not_closed"] else ("-" if row["clashes"] is None else str(row["clashes"])))
        gap = f"{row['smallest_gap']['mm']:g}" if row["smallest_gap"] else "-"
        cells = []
        for body in names:
            info = row["bodies"].get(body, {})
            cells.append("ERROR" if "error" in info else (f"{info['volume_mm3']:g}" if isinstance(info.get("volume_mm3"), (int, float)) else "open"))
        table.append([row["value"], clash, gap, *cells])
    widths = [max(len(str(line[i])) for line in [header, *table]) for i in range(len(header))]
    for line in [header, *table]:
        print("  " + "  ".join(str(cell).ljust(width) for cell, width in zip(line, widths)).rstrip())
    for row in rows:
        for body, error in row["errors"].items():
            print(f"  {name}={row['value']}: {body}: ERROR {error}")
    passing = [row["value"] for row in rows if row["passes"]]
    if sheet:
        print(f"  {sheet}  (shaded iso and the {plane[0]} = {plane[1]:g} section, one column per value)")
    if not any(meshes for _, meshes in drawn):
        raise Unusable(f"no value of {name} rendered a body; see the errors above.")
    print(f"  passes: {', '.join(passing)} (every body a closed solid, no clash in any state)" if passing else "  no value passes: each has a clash, a render error or a body that is not closed")
    return 0 if passing else 1


# ---------------------------------------------------------------- testpiece


def _parse_box(text: str) -> tuple[list[float], list[float]]:
    try:
        numbers = [float(part) for part in text.split(",")]
    except ValueError:
        numbers = []
    if len(numbers) != 6 or not all(math.isfinite(n) for n in numbers):
        raise Unusable(f"--box {text!r}: six numbers x0,y0,z0,x1,y1,z1 in mm, like --box 0,0,0,30,20,15 (write --box=-5,... when the first is negative).")
    lo, hi = numbers[:3], numbers[3:]
    if any(hi[i] <= lo[i] for i in range(3)):
        raise Unusable("--box: x1, y1 and z1 must each be larger than x0, y0 and z0.")
    return lo, hi


def cmd_testpiece(args) -> int:
    lo, hi = _parse_box(args.box)
    np, trimesh = _lazy_imports()
    m3d = _manifold()
    version = _version_root(Path(args.path))
    meshes = _load_meshes(version)
    named = _bodies_of("", args.bodies) if args.bodies else []
    unknown = [n for n in named if n not in meshes]
    if unknown:
        raise Unusable(f"no body {unknown[0]!r} in {version.name}; its bodies are {', '.join(meshes)}.")
    if any(_is_ref(n) for n in named):
        raise Unusable(f"{next(n for n in named if _is_ref(n))} is a reference ({REF_PREFIX}...): it is never printed, so it has no test piece.")
    where = _fmt_box(lo, hi)
    box = m3d.Manifold.cube([hi[i] - lo[i] for i in range(3)]).translate(lo)
    pieces, missed = {}, []
    for name in named or list(_made(meshes, version)):
        solid = _to_manifold(name, meshes[name])
        piece = solid ^ box
        if piece.is_empty() or piece.volume() < 1e-6:
            missed.append(name)
        else:
            pieces[name] = (piece, solid.volume())
    spans = "; ".join(f"{n} spans {_fmt_box(*meshes[n].bounds)}" for n in missed)
    if named and missed:
        raise Unusable(f"the box {where} holds nothing of {', '.join(missed)} ({spans}); move the box or leave {'it' if len(missed) == 1 else 'them'} out of --bodies.")
    if not pieces:
        raise Unusable(f"the box {where} holds nothing of any body ({spans}); move the box.")

    folder = version / "test"
    _clear(folder)  # a new cut replaces the last one
    folder.mkdir()
    report = {"version": f"{version.name}/test", "model": str(_working_file(version)), "box_mm": [*lo, *hi], "bodies": {}}
    loaded, results = {}, {}
    for name, (piece, whole) in pieces.items():
        target = folder / f"{name}.stl"
        _from_manifold(piece).export(target)
        mesh = trimesh.load(target, force="mesh", process=True)
        loaded[name] = mesh
        measured = _measure(mesh)
        report["bodies"][name] = {"file": target.name, **measured}
        results[name] = {"file": target.name, **{k: measured.get(k) for k in ("size_mm", "min_mm", "max_mm", "volume_mm3", "solid_mass_g_pla", "shells")}}
        results[name]["share_of_body_pct"] = _r(piece.volume() / whole * 100, 1) if whole else None
    clashes, gaps = _overlaps(loaded, None, [], 0.01, args.clearance) if len(loaded) > 1 else ([], [])
    _write_json(folder / "report.json", report)
    _write_json(folder / "test.json", {"version": f"{version.name}/test", "box_mm": [*lo, *hi], "pieces": results, "left_out": missed, "clearance_mm": args.clearance, "clashes": clashes, "gaps": gaps})

    print(f"{version.name}/test: {len(pieces)} piece{'' if len(pieces) == 1 else 's'} cut by the box {where} -> {folder}")
    for name, piece in results.items():
        size = " x ".join(f"{v:g}" for v in piece["size_mm"])
        volume = f"vol {piece['volume_mm3']:g} mm3, ~{piece['solid_mass_g_pla']:g} g solid PLA" if piece["volume_mm3"] is not None else "NOT A CLOSED SOLID"
        shells = "" if piece["shells"] == 1 else f", {piece['shells']} separate shells"
        print(f"  {name}: {size} mm, {volume}, {piece['share_of_body_pct']:g}% of the body{shells}")
    if missed:
        print(f"  left out, the box misses them: {', '.join(missed)}")
    for clash in clashes:
        print(f"  CLASH {clash['pair'][0]} / {clash['pair'][1]}: {clash['overlap_mm3']} mm3 at {clash['where']}")
    for gap in gaps:
        if gap["tight"]:
            print(f"  tight {gap['pair'][0]} / {gap['pair'][1]}: gap {gap['min_gap_mm']} mm < {args.clearance} mm")
    measured = [g for g in gaps if g["min_gap_mm"] is not None]
    if measured:
        smallest = min(measured, key=lambda g: g["min_gap_mm"])
        print(f"  smallest gap: {smallest['min_gap_mm']} mm, {smallest['pair'][0]} / {smallest['pair'][1]}")
    print(f"  The pieces sit where they are in the assembly: lay each flat to print it. views and print take {version.name}/test like a version.")
    print("  PASS: the pieces do not overlap" if not clashes else f"  FAIL: {len(clashes)} overlaps")
    return 1 if clashes else 0


# ---------------------------------------------------------------- compare

COMPARE_SUFFIXES = (".stl", ".3mf", ".step", ".stp")


def _load_solid(path: Path, label: str):
    """One solid from an .stl, a one-body .3mf or a .step/.stp (tessellated), and what the file said about itself."""
    if path.suffix.lower() not in COMPARE_SUFFIXES:
        raise Unusable(f"{label} {path.name}: compare reads .stl, .3mf (one body), .step or .stp.")
    if not path.is_file():
        raise Unusable(f"{label} {path} does not exist.")
    np, trimesh = _lazy_imports()
    info = {"file": str(path)}
    suffix = path.suffix.lower()
    if suffix == ".stl":
        mesh = trimesh.load(path, force="mesh", process=True)
    elif suffix == ".3mf":
        try:
            scene = trimesh.load(path, file_type="3mf", force="scene")
        except Exception as exc:  # a damaged archive raises anything from zipfile to lxml
            raise Unusable(f"{label} {path.name} does not load as 3MF ({type(exc).__name__}).") from exc
        nodes = list(scene.graph.nodes_geometry)
        if len(nodes) != 1:
            raise Unusable(f"{label} {path.name} holds {len(nodes)} bodies; compare takes one solid per file, so compare that body's STL.")
        transform, geometry = scene.graph[nodes[0]]
        mesh = scene.geometry[geometry].copy()
        mesh.apply_transform(transform)
    else:
        shape = _read_step(path)
        if shape is None:
            raise Unusable(f"{label} {path.name} does not read as STEP.")
        facts = _step_facts(shape)
        info.update(solids=facts["solids"], open_shells=facts["open_shells"], brep_volume_mm3=_r(facts["volume_mm3"], 3))
        mesh = _tessellate(shape)
    if len(mesh.faces) == 0:
        raise Unusable(f"{label} {path.name} holds no surface.")
    info.update(triangles=int(len(mesh.faces)), min_mm=[_r(v, 3) for v in mesh.bounds[0]], max_mm=[_r(v, 3) for v in mesh.bounds[1]])
    return mesh, info


def cmd_compare(args) -> int:
    if not 0 < args.tolerance <= 100:
        raise Unusable("--tolerance is a percentage of A's volume, above 0 and at most 100.")
    if not 100 <= args.samples <= 50000:
        raise Unusable("--samples is 100 to 50000 points per solid.")
    a_path, b_path = Path(args.a).resolve(), Path(args.b).resolve()
    mesh_a, info_a = _load_solid(a_path, "A")
    mesh_b, info_b = _load_solid(b_path, "B")
    np, trimesh = _lazy_imports()
    hint = "compare measures volumes, so both files must be closed solids"
    solid_a = _to_manifold(f"A ({a_path.name})", mesh_a, hint)
    solid_b = _to_manifold(f"B ({b_path.name})", mesh_b, hint)
    volume_a, volume_b = solid_a.volume(), solid_b.volume()
    if volume_a <= 0:
        raise Unusable(f"A ({a_path.name}) has no volume.")
    common = (solid_a ^ solid_b).volume()
    symmetric = max(volume_a + volume_b - 2 * common, 0.0)
    percent = symmetric / volume_a * 100
    box_off = float(np.abs(np.asarray(mesh_a.bounds) - np.asarray(mesh_b.bounds)).max())
    # The largest distance from a point on one surface to the other, both ways: a sampled Hausdorff distance.
    points_a, _ = trimesh.sample.sample_surface(mesh_a, args.samples, seed=7)
    points_b, _ = trimesh.sample.sample_surface(mesh_b, args.samples, seed=7)
    _, from_a, _ = trimesh.proximity.closest_point(mesh_b, points_a)
    _, from_b, _ = trimesh.proximity.closest_point(mesh_a, points_b)
    worst_a, worst_b = int(np.argmax(from_a)), int(np.argmax(from_b))
    deviation, at = (float(from_a[worst_a]), points_a[worst_a]) if from_a[worst_a] >= from_b[worst_b] else (float(from_b[worst_b]), points_b[worst_b])
    passed = percent < args.tolerance
    out = {
        "a": str(a_path), "b": str(b_path), "a_info": info_a, "b_info": info_b, "a_sha256": _sha256(a_path), "b_sha256": _sha256(b_path),
        "volume_a_mm3": _r(volume_a, 3), "volume_b_mm3": _r(volume_b, 3), "volume_difference_mm3": _r(volume_b - volume_a, 3),
        "box_difference_mm": _r(box_off, 4), "symmetric_difference_mm3": _r(symmetric, 3), "symmetric_difference_pct": _r(percent, 4),
        "max_deviation_mm": _r(deviation, 4), "max_deviation_at_mm": [_r(v, 2) for v in at], "samples_per_solid": args.samples,
        "tolerance_pct": args.tolerance, "passed": passed,
    }  # fmt: skip
    result = b_path.parent / f"{b_path.stem}.compare.json"
    try:
        _write_json(result, out)
    except OSError:
        result = None

    print(f"compare A {a_path.name} with B {b_path.name}" + (f" -> {result}" if result else " (the result could not be written next to B)"))
    for label, mesh, volume, info in (("A", mesh_a, volume_a, info_a), ("B", mesh_b, volume_b, info_b)):
        solids = f", {info['solids']} solids in the STEP" if info.get("solids", 1) != 1 else ""
        print(f"  {label}: vol {volume:.1f} mm3, {_fmt_box(*mesh.bounds)}{solids}")
    print(f"  volume differs by {volume_b - volume_a:+.1f} mm3 ({_off_pct(volume_b, volume_a):.2f}% of A); the bounding boxes by at most {box_off:.3f} mm")
    print(f"  symmetric difference: {symmetric:.1f} mm3, {percent:.2f}% of A")
    print(f"  largest surface deviation: {deviation:.3f} mm at ({', '.join(f'{v:.1f}' for v in at)}), over {args.samples} points on each surface")
    verdict = f"symmetric difference {percent:.2f}% {'<' if passed else '>='} {args.tolerance:g}% of A"
    print(f"  PASS: {verdict}" if passed else f"  FAIL: {verdict}")
    return 0 if passed else 1


# ---------------------------------------------------------------- render: what changed, and warnings that are defects

# OpenSCAD exits 0 on these, yet each means the model is not what the file says: a name it skipped, a 2D shape dropped from
# a 3D body, a file, a value or a range it could not use (it goes on without the shape or the move), a variable set twice.
# SolidCraft builds on after a cut or a join that changes nothing, which means the feature is not where it was meant.
DEFECT_WARNING = re.compile(
    r"Ignoring unknown (?:module|variable|function)|Mixing 2D and 3D|Ignoring [23]D child object"
    r"|Can't (?:open|find|read|parse)|couldn't be opened|Bad range parameter|out of bounds"
    r"|Unable to convert|Problem converting|could not be converted|should be a number"
    r"|undefined operation|but step is (?:positive|negative)"
    r"|was assigned on line \d+ but was overwritten"
    r"|not specified as parameter|unexpected argument"
    r"|Too many unnamed arguments"
    r"|\b(?:removes?|adds?|cuts?) no material"
)


def _numbered_versions(design: Path) -> list[Path]:
    """The v<N> folders of a design that hold a report.json, oldest first."""
    if not design.is_dir():
        return []
    found = [p for p in design.glob("v*") if p.is_dir() and re.fullmatch(r"v\d+", p.name) and (p / "report.json").is_file()]
    return sorted(found, key=lambda p: int(p.name[1:]))


def _body_changes(before: dict, now: dict, prefix: str = "") -> dict:
    """Each body against the version before: new, gone, unchanged, or what changed in size, place, shape, volume and shells."""
    bodies = {}
    for name in [*now, *(n for n in before if n not in now)]:
        a, b = before.get(name), now.get(name)
        key = prefix + name
        if a is None:
            bodies[key] = "new"
        elif b is None:
            bodies[key] = "gone"
        elif "error" in a or "error" in b:
            bodies[key] = "rendered now" if "error" in a and "error" not in b else ("failed now" if "error" in b and "error" not in a else "failed in both")
        else:
            parts = []
            if a.get("size_mm") != b.get("size_mm"):
                parts.append(f"{' x '.join(f'{v:g}' for v in b['size_mm'])} mm (was {' x '.join(f'{v:g}' for v in a['size_mm'])})")
            elif a.get("min_mm") and b.get("min_mm") and a["min_mm"] != b["min_mm"]:
                parts.append("moved " + ", ".join(f"{axis} {v - u:+g}" for axis, u, v in zip("xyz", a["min_mm"], b["min_mm"]) if v != u) + " mm")
            elif a.get("center_of_mass_mm") and b.get("center_of_mass_mm") and a["center_of_mass_mm"] != b["center_of_mass_mm"]:
                # Same box, same place: a hole, slot or boss inside it moved.
                parts.append("reshaped inside the same box (centre of mass " + ", ".join(f"{axis} {v - u:+g}" for axis, u, v in zip("xyz", a["center_of_mass_mm"], b["center_of_mass_mm"]) if v != u) + " mm)")
            if "volume_mm3" in a and "volume_mm3" in b and a["volume_mm3"] != b["volume_mm3"]:
                parts.append(f"vol {b['volume_mm3'] - a['volume_mm3']:+g} mm3")
            if a.get("shells") != b.get("shells"):
                parts.append(f"{b.get('shells')} shell(s) (was {a.get('shells')})")
            bodies[key] = ", ".join(parts) or "unchanged"
    return bodies


def _render_changes(version: Path, report: dict, previous: Path | None) -> dict:
    """The version against the one before: each body, and the print layout's bodies when both versions have one."""
    if previous is None:
        return {}
    earlier = _read_json(previous / "report.json") or {}
    before, now = earlier.get("bodies", {}), report.get("bodies", {})
    source = _working_file(version)
    same_file = (previous / source.name).is_file() and source.is_file() and source.read_bytes() == (previous / source.name).read_bytes()
    same_defines = report.get("defines", []) == earlier.get("defines", [])
    bodies = _moved_inside(_body_changes(before, now), previous, version)
    layouts = [(_read_json(v / "print" / "report.json") or {}).get("bodies") for v in (previous, version)]
    if layouts[0] and layouts[1]:
        bodies.update({k: v for k, v in _body_changes(*layouts, "print/").items() if v != "unchanged"})
    # The edit did not land only when the file, the -D values and every body are as before: a change in an
    # included file, or a render of more bodies than last time, changes the bodies with the same model.scad.
    same = bool(same_file and same_defines and set(before) == set(now) and all(v in ("unchanged", "failed in both") for v in bodies.values()))
    return {"previous": previous.name, "same_source": same, "bodies": bodies, **_design_changes(previous / source.name, source)}


def _defect_lines(lines: list[str], prefix: str = "", seen: set | None = None) -> list[str]:
    """The warnings that mean the model is not what the file says, once each (every body repeats a file-level one)."""
    found, seen = [], set() if seen is None else seen
    for line in lines:
        if DEFECT_WARNING.search(line):
            text = line.split(": ", 1)[1] if re.match(r"^[\w.-]+: ", line) else line
            if text not in seen:
                seen.add(text)
                found.append(prefix + line)
    return found


def cmd_render_checked(args) -> int:
    """render, then say what changed since the previous version and which warnings are defects."""
    design = Path(args.design).resolve()
    before = {p.name for p in _numbered_versions(design)}
    code = cmd_render(args)
    made = [p for p in _numbered_versions(design) if p.name not in before]
    if not made:
        return code
    version = made[-1]
    report = _read_json(version / "report.json") or {}
    older = [p for p in _numbered_versions(design) if int(p.name[1:]) < int(version.name[1:])]
    changes = _located(_render_changes(version, report, older[-1] if older else None), version)
    layout = _read_json(version / "print" / "report.json") or {}
    seen: set = set()
    defects = _defect_lines(report.get("warnings", []), "", seen) + _defect_lines(layout.get("warnings", []), "print/", seen)
    report["since"] = changes
    report["defect_warnings"] = defects
    _write_json(version / "report.json", report)
    if changes:
        if changes["same_source"]:
            source = _working_file(version).name
            print(f"  WARNING: {source}, the -D values and every body are the same as {changes['previous']}: the edit did not land; read {source} again before the next render")
        else:
            _print_since(changes)
    if defects:
        # What the count means differs by language: OpenSCAD skips what it cannot read, SolidCraft builds on after a miss.
        print(f"  DEFECT: {len(defects)} {_defect_kind(_working_file(version))}; fix each:")
        for line in defects:
            print(f"    {line}")
        return code if code == 2 else 1
    return code


# ---------------------------------------------------------------- spec


SPEC_KEYS = {
    "id", "body", "assembly", "pair", "size", "tolerance", "min_size", "max_size", "shells", "closed", "volume_mm3", "max_mass_g",
    "through_holes", "holes", "at", "exact", "hole_tolerance", "gap", "pose", "note",
}  # fmt: skip
SPEC_CHECKS = {"size", "min_size", "max_size", "shells", "closed", "volume_mm3", "max_mass_g", "through_holes", "holes", "gap"}
#: What one body has and the assembly or a pair does not.
SPEC_BODY_ONLY = {"shells", "closed", "volume_mm3", "through_holes", "holes", "at", "exact", "hole_tolerance"}


def _spec_number(value, where: str) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise Unusable(f"{where} must be a number.")
    return float(value)


def _spec_triple(value, where: str) -> list[float | None]:
    if not (isinstance(value, list) and len(value) == 3):
        raise Unusable(f"{where} is three sizes [x, y, z] in mm; write null for an axis the requirement leaves free.")
    return [None if v is None else _spec_number(v, where) for v in value]


def _read_spec(path: Path) -> list[dict]:
    try:
        data = json.loads(path.read_text())
    except (OSError, json.JSONDecodeError) as exc:
        raise Unusable(f"{path}: {exc}") from exc
    items = data.get("requirements") if isinstance(data, dict) else None
    if not isinstance(items, list) or not items:
        raise Unusable(f'{path}: expected {{"requirements": [{{"id": "R1", "body": "base", "size": [160, 120, null]}}]}}.')
    seen = set()
    for index, item in enumerate(items):
        where = f"requirements[{index}]"
        if not isinstance(item, dict):
            raise Unusable(f"{where} is an object.")
        unknown = set(item) - SPEC_KEYS
        if unknown:
            raise Unusable(f"{where}: unknown key(s) {sorted(unknown)}; use {sorted(SPEC_KEYS - {'note'})}.")
        rid = item.get("id")
        if not isinstance(rid, str) or not re.fullmatch(r"[A-Za-z0-9_.-]{1,20}", rid) or rid in seen:
            raise Unusable(f"{where}.id is a short unique name, like R3.")
        seen.add(rid)
        if [item.get("assembly") is True, isinstance(item.get("body"), str), "pair" in item].count(True) != 1:
            raise Unusable(f'{where} ({rid}): name one "body", set "assembly": true for all bodies together, or give a "pair" of bodies.')
        if not set(item) & SPEC_CHECKS:
            raise Unusable(f"{where} ({rid}) checks nothing: give {', '.join(sorted(SPEC_CHECKS))}.")
        if not isinstance(item.get("body"), str) and set(item) & SPEC_BODY_ONLY:
            raise Unusable(f"{where} ({rid}): {', '.join(sorted(set(item) & SPEC_BODY_ONLY))} belong to one body.")
        if ("pair" in item) != ("gap" in item) or ("pose" in item and "pair" not in item):
            raise Unusable(f'{where} ({rid}): a "gap" and its "pose" go with a "pair" of bodies, like "pair": ["lid", "box"], "gap": [0.2, 0.35].')
        if "pair" in item and set(item) & {"size", "min_size", "max_size", "max_mass_g"}:
            raise Unusable(f"{where} ({rid}): a pair checks its gap only; give sizes on a body or the assembly.")
        _check_spec_extras(item, where)
    return items


def _spec_lines(item: dict, report: dict, version: Path | None = None, cache: dict | None = None) -> list[tuple[bool, str]]:
    """(passed, text) per check of one requirement, against the bodies as report.json measured them; holes from the
    body's mesh, a pair's gap from report.json as modelled or from check.json for a pose."""
    rid = item["id"]
    cache = {} if cache is None else cache
    if "pair" in item:
        return _spec_gap_lines(item, report, version, cache)
    bodies = {n: i for n, i in report.get("bodies", {}).items()}
    if item.get("assembly"):
        # The assembly is what gets made: a ref_ body stands for a real object and counts in no size or mass.
        made = {n: i for n, i in bodies.items() if not _is_ref(n)}
        good = [i for i in made.values() if "error" not in i]
        if not good or len(good) != len(made):
            return [(False, f"{rid} assembly: a body did not render, so the assembly is not measured")]
        lo = [min(i["min_mm"][k] for i in good) for k in range(3)]
        hi = [max(i["max_mm"][k] for i in good) for k in range(3)]
        name, info = "assembly", {"size_mm": [_r(top - bottom, 2) for bottom, top in zip(lo, hi)], "solid_mass_g_pla": _r(sum(i["solid_mass_g_pla"] for i in good), 1) if all("solid_mass_g_pla" in i for i in good) else None}
    else:
        name = item["body"]
        info = bodies.get(name)
        if info is None:
            return [(False, f"{rid} {name}: no such body; bodies are {sorted(bodies)}")]
        if "error" in info:
            return [(False, f"{rid} {name}: the body did not render ({info['error'][:120]})")]
    out = []
    size = info["size_mm"]
    tolerance = _spec_number(item.get("tolerance", 0.5), f"{rid}.tolerance")
    for key, test, want in (
        ("size", lambda got, v: abs(got - v) <= tolerance + 1e-6, lambda v: f"{v:g} ± {tolerance:g}"),
        ("min_size", lambda got, v: got >= v - 1e-6, lambda v: f"at least {v:g}"),
        ("max_size", lambda got, v: got <= v + 1e-6, lambda v: f"at most {v:g}"),
    ):
        if key in item:
            for axis, value in zip("xyz", _spec_triple(item[key], f"{rid}.{key}")):
                if value is not None:
                    passed = test(size["xyz".index(axis)], value)
                    out.append((passed, f"{rid} {name} {axis} {size['xyz'.index(axis)]:g} mm (want {want(value)})"))
    if "shells" in item:
        want = int(_spec_number(item["shells"], f"{rid}.shells"))
        out.append((info.get("shells") == want, f"{rid} {name} {info.get('shells')} shell(s) (want {want})"))
    if "closed" in item:
        closed = "volume_mm3" in info
        out.append((closed == bool(item["closed"]), f"{rid} {name} {'a closed solid' if closed else 'NOT A CLOSED SOLID'} (want {'closed' if item['closed'] else 'open'})"))
    if "volume_mm3" in item:
        lo, hi = (_spec_number(v, f"{rid}.volume_mm3") for v in item["volume_mm3"]) if isinstance(item["volume_mm3"], list) and len(item["volume_mm3"]) == 2 else (None, None)
        if lo is None:
            raise Unusable(f"{rid}.volume_mm3 is [least, most] in mm3.")
        got = info.get("volume_mm3")
        out.append((got is not None and lo <= got <= hi, f"{rid} {name} vol {got if got is not None else 'unknown'} mm3 (want {lo:g} to {hi:g})"))
    if "max_mass_g" in item:
        most = _spec_number(item["max_mass_g"], f"{rid}.max_mass_g")
        got = info.get("solid_mass_g_pla")
        out.append((got is not None and got <= most, f"{rid} {name} ~{got if got is not None else 'unknown'} g solid PLA (want at most {most:g}; the slicer's grams at 15% infill are lower)"))
    if "through_holes" in item:
        out.append(_spec_through_holes(item, name, info, version, cache))
    # holes take hole_tolerance, never the size's tolerance: 0.5 mm on a size would let a d3 hole pass as d3.4.
    if "holes" in item:
        out += _spec_hole_lines(item, name, info, version, cache)
    return out


def cmd_spec(args) -> int:
    version = _version_root(Path(args.path))
    report = _load_report(version)
    items = _read_spec(Path(args.spec).resolve())
    cache: dict = {}
    lines = [(item, passed, text) for item in items for passed, text in _spec_lines(item, report, version, cache)]
    failed = sorted({item["id"] for item, passed, _ in lines if not passed})
    _write_json(version / "spec.json", {"version": version.name, "spec_file": args.spec, "results": [{"id": i["id"], "passed": p, "line": t} for i, p, t in lines], "failed": failed})
    print(f"{version.name}: {len(items)} requirements, {len(lines)} checks, sizes as modelled (assembled), against {args.spec}")
    for _, passed, text in lines:
        print(f"  {'SPEC OK  ' if passed else 'SPEC FAIL'} {text}")
    print(f"  PASS: every requirement holds on the model ({len(items)})" if not failed else f"  FAIL: {', '.join(failed)} do not hold: fix the model, not the spec")
    return 1 if failed else 0


# ---------------------------------------------------------------- section


def _ring_moments(points) -> tuple[float, float, float, float, float]:
    """Signed area, first moments and second moments (about the u and v axes through 0) of one closed ring."""
    area = su = sv = iuu = ivv = 0.0
    count = len(points)
    for k in range(count - 1 if points[0] == points[-1] else count):
        (u0, v0), (u1, v1) = points[k], points[(k + 1) % count]
        cross = u0 * v1 - u1 * v0
        area += cross / 2
        su += (u0 + u1) * cross / 6
        sv += (v0 + v1) * cross / 6
        iuu += (v0 * v0 + v0 * v1 + v1 * v1) * cross / 12  # about the u axis: the integral of v squared
        ivv += (u0 * u0 + u0 * u1 + u1 * u1) * cross / 12  # about the v axis: the integral of u squared
    return area, su, sv, iuu, ivv


def _section_properties(rings) -> dict:
    """Area, centroid and second moments of a region given as (points, is_hole) rings, in plane coordinates (u, v)."""
    total = [0.0] * 5
    for points, hole in rings:
        values = _ring_moments(points)
        sign = -1.0 if hole else 1.0
        # Each ring counts by its magnitude: outer rings add, holes subtract, whatever way round they are drawn.
        direction = 1.0 if values[0] >= 0 else -1.0
        total = [t + sign * direction * v for t, v in zip(total, values)]
    area, su, sv, iuu, ivv = total
    if area <= 1e-9:
        return {"area_mm2": 0.0}
    cu, cv = su / area, sv / area
    every = [p for points, _ in rings for p in points]
    i_u = iuu - area * cv * cv
    i_v = ivv - area * cu * cu
    c_u = max(abs(v - cv) for _, v in every)  # the farthest fibre from the u axis is a distance in v
    c_v = max(abs(u - cu) for u, _ in every)
    return {"area_mm2": area, "centroid": (cu, cv), "I_u": i_u, "c_u": c_u, "I_v": i_v, "c_v": c_v}


def _section_regions(mesh, axis: str, value: float):
    """The cut of one body as shapely polygons with holes, in the plane's (u, v) coordinates."""
    np, trimesh = _lazy_imports()
    try:
        from shapely.geometry import MultiLineString, Polygon
        from shapely.ops import polygonize, unary_union
    except ImportError as exc:  # pragma: no cover - the image provides shapely
        raise Unusable("shapely is not installed here; it is in the CAD sandbox image.") from exc
    u, v, normal = SECTION_AXES[axis]
    origin = [0.0, 0.0, 0.0]
    origin["xyz".index(axis)] = value
    lines = trimesh.intersections.mesh_plane(mesh, plane_normal=normal, plane_origin=origin)
    if len(lines) == 0:
        return []
    faces = list(polygonize(unary_union(MultiLineString([[tuple(p) for p in s] for s in lines[:, :, [u, v]].round(4)]))))
    # Each closed loop is the outside of exactly one face; material is where an odd number of loops overlap.
    region = None
    for face in faces:
        loop = Polygon(face.exterior)
        region = loop if region is None else region.symmetric_difference(loop)
    if region is None or region.is_empty:
        return []
    return [p for p in getattr(region, "geoms", [region]) if p.area > 1e-6]


def _corners(points: list) -> list:
    """The ring's corners: points closer than 0.001 mm merged, and every point on the straight line between its neighbours dropped."""
    ring = []
    for p in points:
        if not ring or math.dist(p, ring[-1]) > 1e-3:
            ring.append(p)
    if len(ring) > 1 and math.dist(ring[0], ring[-1]) <= 1e-3:
        ring.pop()
    changed = True
    while changed and len(ring) > 3:
        changed = False
        for k in range(len(ring)):
            a, b, c = ring[k - 1], ring[k], ring[(k + 1) % len(ring)]
            cross = (c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])
            # Within 0.002 mm of the line from a to c: the cut's points are rounded to 0.0001 mm, a corner of any
            # polygon OpenSCAD draws for a hole stands farther out than that.
            if abs(cross) <= 0.002 * math.dist(a, c):
                del ring[k]
                changed = True
                break
    return ring


def _inscribed_circle(shape) -> tuple[tuple[float, float], float]:
    """The centre and radius of the largest circle inside a polygon, to 0.0001 of its size."""
    try:
        from shapely import maximum_inscribed_circle  # shapely 2.1, as the CAD image pins it
    except ImportError:  # pragma: no cover - an older shapely: the same centre by the pole of inaccessibility
        from shapely.ops import polylabel

        point = polylabel(shape, tolerance=max(shape.length, 1e-6) * 1e-4)
        return (round(point.x, 3) + 0.0, round(point.y, 3) + 0.0), shape.exterior.distance(point)
    lo_x, lo_y, hi_x, hi_y = shape.bounds
    line = maximum_inscribed_circle(shape, tolerance=max(hi_x - lo_x, hi_y - lo_y, 1e-6) * 1e-4)
    (x, y), _ = line.coords
    return (round(x, 3) + 0.0, round(y, 3) + 0.0), line.length


def _arc_circle(corners: list) -> tuple[tuple[float, float], float] | None:
    """The circle most of an outline's corners lie on, as OpenSCAD puts a circle's corners on its d: a least-squares
    circle refitted without its worst corner (a teardrop's tip, the ends of a flat) until every corner left lies on it.
    None when fewer than 5, or under 60% of the corners, do: an ellipse, a slot with two round ends."""
    import numpy as np

    points = np.asarray(corners, dtype=float)
    keep = np.ones(len(points), dtype=bool)
    while keep.sum() >= max(5, 0.6 * len(points)):
        x, y = points[keep, 0], points[keep, 1]
        solution, *_ = np.linalg.lstsq(np.column_stack([x, y, np.ones(len(x))]), -(x * x + y * y), rcond=None)
        cx, cy = -solution[0] / 2, -solution[1] / 2
        radius = math.sqrt(max(cx * cx + cy * cy - solution[2], 0.0))
        off = np.abs(np.hypot(points[:, 0] - cx, points[:, 1] - cy) - radius)
        off[~keep] = -1.0
        worst = int(off.argmax())
        # The cut's points are rounded to 0.0001 mm from a float32 STL: 0.001 mm and 0.01% of the radius is still on it.
        if off[worst] <= 1e-3 + 1e-4 * radius:
            return (float(cx), float(cy)), radius
        keep[worst] = False
    return None


def _hole_facts(hole) -> dict:
    """A hole as OpenSCAD drew it: its centre and the d in the file (a circle of $fn sides, a polygon with its width
    across flats; for any other round outline the largest circle inside it, and the circle its arcs lie on), or a
    slot's sides and no d."""
    from shapely.geometry import Polygon

    shape = Polygon(hole)
    centre = (round(shape.centroid.x, 3) + 0.0, round(shape.centroid.y, 3) + 0.0)
    corners = _corners(list(shape.exterior.coords)[:-1])
    reach = [math.dist(p, centre) for p in corners]
    if len(corners) >= 5 and max(reach) - min(reach) <= 0.02 * max(reach):
        # A regular polygon: cylinder(d = D, $fn = N) puts its corners on the circle of diameter D.
        if len(corners) > 12:
            return {"kind": "round", "d": 2 * max(reach), "centre": centre}
        return {"kind": "polygon", "d": 2 * max(reach), "sides": len(corners), "flats": 2 * max(reach) * math.cos(math.pi / len(corners)), "centre": centre}
    roundness = 4 * math.pi * shape.area / shape.length**2 if shape.length else 0
    arc = _arc_circle(corners) if len(corners) >= 5 else None
    if arc is not None or roundness >= 0.9:
        # Round but not a regular polygon (a teardrop, a D for a flatted shaft): the largest circle inside it is the
        # pin it takes, the circle its arcs lie on is the file's d at the file's centre. fdm.md's teardrop of d 8 at
        # the default $fn (13 sides) is d7.77 inscribed, d8.00 round; a d5 D with a 0.5 mm flat d4.49 and d5.00.
        inner, radius = _inscribed_circle(shape)
        if arc is not None and arc[1] >= radius - 1e-3 and math.dist(arc[0], inner) <= arc[1]:
            at = (round(arc[0][0], 3) + 0.0, round(arc[0][1], 3) + 0.0)
            return {"kind": "inscribed", "d": 2 * radius, "round_d": 2 * arc[1], "centre": at, "inscribed_centre": inner}
        return {"kind": "inscribed", "d": 2 * radius, "round_d": None, "centre": inner, "inscribed_centre": inner}
    box = shape.minimum_rotated_rectangle.exterior.coords
    return {"kind": "slot", "d": None, "slot": sorted((_r(math.dist(box[k], box[k + 1]), 1) for k in range(2)), reverse=True), "centre": centre}


def _hole_text(hole) -> str:
    return _facts_text(_hole_facts(hole))


def _facts_text(facts: dict) -> str:
    at = f"at ({facts['centre'][0]:.1f}, {facts['centre'][1]:.1f})"
    if facts["kind"] == "round":
        return f"d{facts['d']:.2f} {at}"
    if facts["kind"] == "polygon":
        return f"d{facts['d']:.2f} {facts['sides']}-sided, {facts['flats']:.2f} across flats, {at}"
    if facts["kind"] == "inscribed":
        both = f"d{facts['d']:.2f} inscribed, d{facts['round_d']:.2f} round" if facts.get("round_d") else f"d{facts['d']:.2f} inscribed"
        return f"{both}, outline not round, {at}"
    return f"{' x '.join(f'{s:g}' for s in facts['slot'])} slot {at}"


def cmd_section(args) -> int:
    version = _version_dir(Path(args.path))
    meshes = _load_meshes(version)
    wanted = [b.strip() for b in args.bodies.split(",")] if args.bodies else list(meshes)
    missing = [b for b in wanted if b not in meshes]
    if missing:
        raise Unusable(f"no body {missing}; bodies are {list(meshes)}.")
    specs = _parse_sections(args.at, {n: meshes[n] for n in wanted}, "--at")
    out = []
    print(f"{_label(version)}: sections, mm; I is the second moment of area about an axis through the centroid, Z = I / c the section modulus (stress = M / Z)")
    for axis, value in specs:
        u, v, _ = SECTION_AXES[axis]
        un, vn = "xyz"[u], "xyz"[v]
        for name in wanted:
            regions = _section_regions(meshes[name], axis, value)
            if not regions:
                k = "xyz".index(axis)
                if not meshes[name].is_volume and meshes[name].bounds[0][k] < value < meshes[name].bounds[1][k]:
                    print(f"  {name} @ {axis}={value:g}: the cut does not close (the body is not a closed solid); no section properties")
                    out.append({"plane": f"{axis}={value:g}", "body": name, "cut": False, "open": True})
                else:
                    print(f"  {name} @ {axis}={value:g}: cuts nothing")
                    out.append({"plane": f"{axis}={value:g}", "body": name, "cut": False})
                continue
            rings = [(list(p.exterior.coords), False) for p in regions] + [(list(h.coords), True) for p in regions for h in p.interiors]
            props = _section_properties(rings)
            holes = [_hole_text(h) for p in regions for h in p.interiors]
            cu, cv = props["centroid"]
            pieces = f", {len(regions)} separate regions" if len(regions) > 1 else ""
            print(
                f"  {name} @ {axis}={value:g}: area {props['area_mm2']:.1f} mm2, centroid ({un} {cu:.2f}, {vn} {cv:.2f}){pieces}; "
                f"about {un}: I {props['I_u']:.1f} mm4, c {props['c_u']:.2f}, Z {props['I_u'] / props['c_u']:.1f} mm3; "
                f"about {vn}: I {props['I_v']:.1f} mm4, c {props['c_v']:.2f}, Z {props['I_v'] / props['c_v']:.1f} mm3"
                + (f"; {len(holes)} hole(s): {', '.join(holes[:8])}" + (f" and {len(holes) - 8} more" if len(holes) > 8 else "") if holes else "")
            )
            out.append(
                {
                    "plane": f"{axis}={value:g}", "body": name, "cut": True, "regions": len(regions), "area_mm2": _r(props["area_mm2"], 2),
                    "centroid_mm": {un: _r(cu, 3), vn: _r(cv, 3)},
                    f"about_{un}": {"I_mm4": _r(props["I_u"], 2), "c_mm": _r(props["c_u"], 3), "Z_mm3": _r(props["I_u"] / props["c_u"], 2)},
                    f"about_{vn}": {"I_mm4": _r(props["I_v"], 2), "c_mm": _r(props["c_v"], 3), "Z_mm3": _r(props["I_v"] / props["c_v"], 2)},
                    "holes": holes,
                }
            )  # fmt: skip
    _write_json(version / "section.json", {"version": _label(version), "sections": out})
    return 0


# ---------------------------------------------------------------- calc

# Design values for printed parts, along the layers: strength.md's table, which a test keeps equal to this one.
# Tensile is the low end of the page's range, E in MPa. The strains are the snap limits for an arm bent a few times
# and one opened again and again; a flexure that bends in use takes the repeated one.
MATERIALS = {
    "PLA": {"tensile": 40.0, "shear": 25.0, "E": 2400.0, "snap_once": 0.02, "snap_repeated": 0.012},
    "PETG": {"tensile": 35.0, "shear": 22.0, "E": 2000.0, "snap_once": 0.035, "snap_repeated": 0.021},
    "ABS": {"tensile": 30.0, "shear": 20.0, "E": 2000.0, "snap_once": 0.018, "snap_repeated": 0.011},
    "ASA": {"tensile": 30.0, "shear": 20.0, "E": 2000.0, "snap_once": 0.018, "snap_repeated": 0.011},
}
CALC_NEEDS = {
    "beam": ("force", "length"),
    "snap": ("length", "thick", "width", "deflect"),
    "pin": ("force", "diameter"),
    "flex": ("thick", "bend", "length"),
}


def _calc_pair(text: str | None, flag: str, count: int) -> list[float]:
    try:
        values = [float(v) for v in text.split(",")]
    except (AttributeError, ValueError):
        values = []
    if len(values) != count or not all(math.isfinite(v) and v > 0 for v in values):
        raise Unusable(f"{flag} takes {count} positive number(s) in mm" + (", like 10,4 (width, then height in the direction of the load)." if count == 2 else "."))
    return values


def _verdict(lines: list[str], factor: float, target: float, what: str) -> int:
    for line in lines:
        print(f"  {line}")
    passed = factor >= target
    print(f"  {'PASS' if passed else 'FAIL'}: {what} safety factor {factor:.2f} {'>=' if passed else '<'} {target:g}")
    return 0 if passed else 1


def cmd_calc(args) -> int:
    missing = [f"--{name}" for name in CALC_NEEDS[args.kind] if getattr(args, name) is None]
    if missing:
        raise Unusable(f"calc {args.kind} needs {', '.join(missing)}.")
    for name in ("force", "length", "thick", "width", "deflect", "diameter", "bearing", "bend"):
        value = getattr(args, name)
        if value is not None and not (math.isfinite(value) and value > 0):
            raise Unusable(f"--{name} must be a positive number.")
    material = MATERIALS[args.material]
    strength = material["tensile"] / (2 if args.across else 1)
    layers = "across the layers (half strength)" if args.across else "along the layers"
    target = 10.0 if args.fatigue else (5.0 if args.cycled else 3.0)
    if args.kind == "beam" and sum(v is not None for v in (args.rect, args.rod, args.inertia)) != 1:
        raise Unusable("calc beam takes one section: --rect B,H, --rod D, or --inertia I with --fibre c from cadkit.py section.")
    print(f"calc {args.kind}: {args.material} {layers}, strength.md's values; an estimate for a part never printed, as every figure here")
    if args.kind == "beam":
        if args.rect is not None:
            b, h = _calc_pair(args.rect, "--rect", 2)
            inertia, fibre, shape = b * h**3 / 12, h / 2, f"I = b h^3 / 12 = {b:g} x {h:g}^3 / 12"
        elif args.rod is not None:
            (d,) = _calc_pair(args.rod, "--rod", 1)
            inertia, fibre, shape = math.pi * d**4 / 64, d / 2, f"I = pi d^4 / 64, d {d:g}"
        else:
            if args.fibre is None or not (math.isfinite(args.inertia) and args.inertia > 0 and math.isfinite(args.fibre) and args.fibre > 0):
                raise Unusable("--inertia takes I in mm4 and --fibre the distance c in mm, both from cadkit.py section.")
            inertia, fibre, shape = args.inertia, args.fibre, "I from cadkit.py section"
        moment = args.force * args.length
        stress = moment * fibre / inertia
        deflection = args.force * args.length**3 / (3 * material["E"] * inertia)
        lines = [
            f"cantilever {args.length:g} mm, end load {args.force:g} N: M = F L = {moment:.1f} N mm",
            f"{shape} = {inertia:.2f} mm4; c = {fibre:.3g} mm",
            f"stress = M c / I = {stress:.2f} MPa against {strength:g} MPa",
            f"deflection at the end = F L^3 / (3 E I) = {deflection:.3f} mm (E {material['E'] / 1000:g} GPa)",
        ]
        return _verdict(lines, strength / stress, target, "bending")
    if args.kind == "snap":
        factor = 0.92 if args.taper else 1.5
        strain = factor * args.deflect * args.thick / args.length**2
        repeated = args.cycled or args.fatigue
        limit = material["snap_repeated" if repeated else "snap_once"] / (2 if args.across else 1)
        force = args.width * args.thick**2 * material["E"] * strain / (6 * args.length)
        mu, lead = args.friction, math.radians(args.lead_angle)
        if not (0 <= mu < 1 and 0 < args.lead_angle <= 90):
            raise Unusable("--friction is 0 to under 1 and --lead-angle more than 0 and at most 90 degrees.")
        if args.lead_angle < 90 and mu * math.tan(lead) < 1 - 1e-9:
            push = force * (mu + math.tan(lead)) / (1 - mu * math.tan(lead))
            slide = f"force to push it home W = P (mu + tan a) / (1 - mu tan a) = {push:.2f} N (mu {mu:g}, lead-in {args.lead_angle:g} deg); a 90 deg return face does not let go"
        else:
            why = "a face square to the push" if args.lead_angle >= 90 else f"mu {mu:g} x tan a >= 1"
            slide = f"W: self-locking at {args.lead_angle:g} deg ({why}): a face this steep does not slide, so it neither pushes home nor releases"
        lines = [
            f"arm {args.length:g} long, {args.thick:g} thick, {args.width:g} wide, hook {args.deflect:g} deep{', tapered to half at the tip' if args.taper else ''}",
            f"strain = {factor:g} y h / L^2 = {strain * 100:.2f} % against {limit * 100:g} % ({'many snaps' if repeated else 'snapped a few times'})",
            f"force to bend the arm P = b h^2 E e / (6 L) = {force:.2f} N",
            slide,
        ]
        for line in lines:
            print(f"  {line}")
        passed = strain <= limit
        print(f"  {'PASS' if passed else 'FAIL'}: strain {strain * 100:.2f} % {'<=' if passed else '>'} {limit * 100:g} %" + ("" if passed else ": lengthen the arm, thin it, taper it or make the hook shallower"))
        return 0 if passed else 1
    if args.kind == "pin":
        if args.planes not in (1, 2):
            raise Unusable("--planes is 1 (single shear) or 2 (a pin held on both sides).")
        lines, worst = [], math.inf
        area = args.planes * math.pi * args.diameter**2 / 4
        if args.steel:
            lines.append("steel pin: its own shear is not the limit here")
        else:
            tau = args.force / area
            shear = material["shear"] / (2 if args.across else 1)
            worst = min(worst, shear / tau)
            lines.append(f"shear = F / (n pi d^2 / 4) = {args.force:g} / ({args.planes} x pi x {args.diameter:g}^2 / 4) = {tau:.2f} MPa against {shear:g} MPa (factor {shear / tau:.2f})")
        if args.bearing is not None:
            bearing = args.force / (args.diameter * args.bearing)
            worst = min(worst, strength / bearing)
            lines.append(f"bearing on the printed hole = F / (d t) = {bearing:.2f} MPa against {strength:g} MPa (factor {strength / bearing:.2f})")
        if worst == math.inf:
            raise Unusable("a steel pin needs --bearing T, the wall length it bears on, to check anything.")
        return _verdict(lines, worst, target, "the pin's")
    # flex
    theta = math.radians(args.bend)
    strain = args.thick * theta / (2 * args.length)
    limit = material["snap_repeated"] / (2 if args.across else 1)
    shortest = args.thick * theta / (2 * limit)
    for line in (
        f"blade {args.thick:g} thick and {args.length:g} long, bent {args.bend:g} deg ({theta:.3f} rad)",
        f"surface strain = h theta / (2 L) = {strain * 100:.2f} % against {limit * 100:g} %",
        f"shortest blade that stays elastic: L = h theta / (2 e) = {shortest:.1f} mm",
    ):
        print(f"  {line}")
    passed = strain <= limit
    print(f"  {'PASS' if passed else 'FAIL'}: strain {strain * 100:.2f} % {'<=' if passed else '>'} {limit * 100:g} %")
    return 0 if passed else 1


# ---------------------------------------------------------------- orient


def _openscad_angles(rotation) -> list[float]:
    """rotate([a, b, c]) angles, in degrees, whose matrix Rz(c) Ry(b) Rx(a) is *rotation* (3x3)."""
    r = [[float(rotation[i][j]) for j in range(3)] for i in range(3)]
    sb = max(-1.0, min(1.0, -r[2][0]))
    if abs(sb) > 1 - 1e-9:
        # Looking straight along Y: only a + c or a - c is fixed, so take c = 0.
        a, b, c = math.atan2(-r[1][2], r[1][1]), math.copysign(math.pi / 2, sb), 0.0
    else:
        a, b, c = math.atan2(r[2][1], r[2][2]), math.asin(sb), math.atan2(r[1][0], r[0][0])
    out = []
    for angle in (a, b, c):
        degrees = math.degrees(angle)
        snapped = round(degrees / 90) * 90
        # Four decimals: 0.0001 deg tilts a 300 mm face by 0.0005 mm, well inside the 0.05 mm the bed check allows.
        degrees = float(snapped) if abs(degrees - snapped) < 1e-4 else round(degrees, 4)
        out.append(0.0 if degrees == 0 else degrees)
    return out


def _orientation_score(mesh, args) -> dict:
    np, _ = _lazy_imports()
    regions, contact = _overhang_regions(mesh, args.overhang, 0.0)
    unsupported = 0.0
    for region in regions:
        if region["kind"] == "bridge" and (region["span_mm"] or 0) <= args.max_bridge:
            continue
        if _narrow(region, args.narrow):
            continue
        unsupported += region["area_mm2"]
    height = float(mesh.bounds[1][2] - mesh.bounds[0][2])
    return {"contact_mm2": _r(contact, 1), "unsupported_mm2": _r(unsupported, 1), "height_mm": _r(height, 2)}


def cmd_orient(args) -> int:
    np, trimesh = _lazy_imports()
    version = _version_root(Path(args.path))
    meshes = _load_meshes(version)
    if args.body not in meshes:
        raise Unusable(f"no body {args.body!r}; bodies are {list(meshes)}.")
    if _is_ref(args.body):
        raise Unusable(f"{args.body} is a reference ({REF_PREFIX}...): it stands for a real object and is never printed, so it has no way down.")
    if not 1 <= args.top <= 10:
        raise Unusable("--top is 1 to 10.")
    mesh = meshes[args.body]
    hull = mesh.convex_hull
    # Each flat face of the hull is a way the body can rest on the bed: its facets (coplanar triangles) and every
    # triangle in none of them, largest first. The six axis directions are always tried.
    grouped = {int(f) for facet in hull.facets for f in facet}
    faces = [(float(a), n) for a, n in zip(hull.facets_area, hull.facets_normal)]
    faces += [(float(hull.area_faces[i]), hull.face_normals[i]) for i in range(len(hull.faces)) if i not in grouped]
    normals = [n for _, n in sorted(faces, key=lambda item: -item[0])[:24]]
    normals = [*[np.array(n, dtype=float) for n in ((0, 0, -1), (0, 0, 1), (1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0))], *normals]
    seen, rows = [], []
    for normal in normals:
        normal = normal / np.linalg.norm(normal)
        turn = trimesh.geometry.align_vectors(normal, [0, 0, -1])
        angles = _openscad_angles(turn[:3, :3])
        key = tuple(angles)
        if key in seen:
            continue
        seen.append(key)
        # Rebuild the matrix from the angles as OpenSCAD will read them, so the line printed is the line measured.
        rotation = _step_matrix({"rotate": angles}, "orient")
        placed = mesh.copy()
        placed.apply_transform(rotation)
        lo = placed.bounds[0]
        shift = [-float(lo[0]), -float(lo[1]), -float(lo[2])]
        placed.apply_translation(shift)
        row = {"rotate": angles, "translate": [_r(v, 2) + 0.0 for v in shift], **_orientation_score(placed, args)}
        rows.append(row)
    # A way down with no face on the bed balances on an edge or a point: it ranks after every one that rests on a face.
    rows.sort(key=lambda r: (r["contact_mm2"] <= 0, r["unsupported_mm2"], -r["contact_mm2"], r["height_mm"]))
    now = None
    printed = version / "print" / "report.json"
    if printed.is_file():
        layout = _read_json(printed) or {}
        info = layout.get("bodies", {}).get(args.body)
        if info and "error" not in info:
            now = _orientation_score(trimesh.load(version / "print" / info["file"], force="mesh", process=True), args)
    _write_json(version / f"orient-{args.body}.json", {"version": version.name, "body": args.body, "candidates": rows, "now": now})
    fmt = lambda v: ", ".join(f"{x:g}" for x in v)  # noqa: E731
    print(f"{version.name} {args.body}: {len(rows)} resting faces tried, best {min(args.top, len(rows))} first (overhang {args.overhang:g} deg, bridges up to {args.max_bridge:g} mm)")
    for index, row in enumerate(rows[: args.top], start=1):
        print(f"  {index}. rotate([{fmt(row['rotate'])}]): bed contact {row['contact_mm2']:g} mm2, unsupported {row['unsupported_mm2']:g} mm2, height {row['height_mm']:g} mm")
        # The line that lays the body down this way, as the design's own language writes it.
        print("     " + _way_down(_working_file(version), args.body, mesh, row))
    if now:
        print(f"  now (print/{args.body}): bed contact {now['contact_mm2']:g} mm2, unsupported {now['unsupported_mm2']:g} mm2, height {now['height_mm']:g} mm")
    print("  " + _way_down_note(_working_file(version)))
    return 0


# ---------------------------------------------------------------- check --stability


def _parse_loads(items: list[str], bodies: list[str]) -> list[dict]:
    loads = []
    for text in items:
        match = re.fullmatch(r"(?:([A-Za-z0-9_-]{1,40})@)?(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?):(\d+(?:\.\d+)?)", text.strip())
        if not match:
            raise Unusable(f"--load {text!r}: write x,y,z:N where the load acts, as assembled, like 0,40,120:24.5, or body@x,y,z:N to move it with a body.")
        body, x, y, z, newtons = match.groups()
        if body is not None and body not in bodies:
            raise Unusable(f"--load {text!r}: no body {body!r}; bodies are {bodies}.")
        loads.append({"body": body, "at": [float(x), float(y), float(z)], "N": float(newtons)})
    return loads


def _stability_state(meshes: dict, matrices: dict, loads: list[dict], np):
    """(margin mm, tip angle deg, centre of mass, footprint area mm2) for the bodies placed by *matrices*, gravity along -z.

    The footprint is the hull of the faces that lie flat on the lowest level: a ball, a roller on its side or a
    block on its edge touches along a point or a line, has no area, and does not stand."""
    from shapely.geometry import MultiPoint, Point

    weights, centres, placed = [], [], []
    for name, mesh in meshes.items():
        m = matrices[name]
        vertices = mesh.vertices @ m[:3, :3].T + m[:3, 3]
        placed.append((vertices, mesh.faces, mesh.face_normals @ m[:3, :3].T))
        weights.append(mesh.volume / 1000 * PLA_DENSITY_G_CM3 * 9.81 / 1000)  # newtons
        centres.append(m[:3, :3] @ mesh.center_mass + m[:3, 3])
    for load in loads:
        at = np.asarray(load["at"], dtype=float)
        if load["body"] is not None:
            m = matrices[load["body"]]
            at = m[:3, :3] @ at + m[:3, 3]
        weights.append(load["N"])
        centres.append(at)
    ground = float(min(vertices[:, 2].min() for vertices, _, _ in placed))
    feet = []
    for vertices, faces, normals in placed:
        low = vertices[:, 2] <= ground + 0.05
        flat = (normals[:, 2] < -0.999) & low[faces].all(axis=1)
        # A face lying flat within 0.05 mm, and an edge or a point exactly on the ground (a leg's edge): a round
        # side's neighbouring facets, a few hundredths higher, carry nothing.
        touching = vertices[:, 2] <= ground + 1e-3
        feet.append(vertices[np.unique(np.concatenate([faces[flat].ravel(), np.flatnonzero(touching)]))][:, :2])
    footprint = MultiPoint([tuple(p) for p in np.vstack(feet)]).convex_hull
    total = float(sum(weights))
    centre = sum(w * c for w, c in zip(weights, centres)) / total
    spot = Point(float(centre[0]), float(centre[1]))
    area = float(footprint.area) if footprint.geom_type == "Polygon" else 0.0
    edge = footprint.exterior.distance(spot) if footprint.geom_type == "Polygon" else footprint.distance(spot)
    inside = area > 1e-6 and footprint.contains(spot)
    margin = edge if inside else -edge
    height = max(float(centre[2]) - ground, 1e-6)
    return margin, math.degrees(math.atan2(margin, height)), [_r(v, 2) for v in centre], area


MIN_TIP_ANGLE_DEG = 5.0


def _stability(args, version: Path, meshes: dict) -> int:
    np, _ = _lazy_imports()
    bodies = list(meshes)
    # A reference is a real object of its own weight, not PLA: give that weight with --load ref_<name>@x,y,z:N.
    weighed = _made(meshes, version)
    unweighed = [name for name, mesh in weighed.items() if not mesh.is_volume]
    if unweighed:
        # An open mesh has no volume, so no weight: leaving it out would judge a different object.
        print(f"{_label(version)}: stability not checked: {', '.join(unweighed)} is not a closed solid, so its weight and centre of mass are unknown; fix the render first")
        return 2
    poses = _read_poses(Path(args.poses).resolve() if args.poses else None, bodies, version)
    loads = _parse_loads(args.load, bodies)
    rows = []
    for pose in poses["poses"]:
        for label, matrices in _pose_states(pose, bodies):
            margin, angle, centre, area = _stability_state(weighed, matrices, loads, np)
            rows.append({"pose": pose["name"], "state": label, "margin_mm": _r(margin, 2), "tip_angle_deg": _r(angle, 1), "centre_of_mass_mm": centre, "footprint_mm2": _r(area, 1)})
    _write_json(version / "stability.json", {"version": version.name, "loads": loads, "results": rows})
    # Under 5 degrees of tilt a nudge knocks it over: a faceted ball or roller stands on one narrow facet.
    tipped = [r for r in rows if r["margin_mm"] <= 0 or r["footprint_mm2"] <= 0 or r["tip_angle_deg"] < MIN_TIP_ANGLE_DEG]
    worst = min(rows, key=lambda r: r["margin_mm"])
    weight = sum(load["N"] for load in loads)
    print(f"{_label(version)}: stability in {len(rows)} states, solid PLA bodies" + (f" and {len(loads)} load(s), {weight:g} N" if loads else "") + ", gravity along -z")
    for row in tipped[:10]:
        if row["footprint_mm2"] <= 0:
            print(f"  TIPS at [{row['state']}]: it rests on an edge or a point, with no flat face on the bed")
        elif row["margin_mm"] > 0:
            print(f"  TIPS at [{row['state']}]: a tilt of {row['tip_angle_deg']:g} deg tips it, under {MIN_TIP_ANGLE_DEG:g}: a nudge knocks it over")
        else:
            print(f"  TIPS at [{row['state']}]: the centre of mass ({row['centre_of_mass_mm'][0]:g}, {row['centre_of_mass_mm'][1]:g}) is {abs(row['margin_mm']):g} mm outside the footprint")
    if not tipped:
        print(f"  smallest margin: {worst['margin_mm']:g} mm at [{worst['state']}]; it tips when tilted {worst['tip_angle_deg']:g} deg toward that edge")
    print("  PASS: stands in every state" if not tipped else f"  FAIL: tips in {len(tipped)} states")
    return 1 if tipped else 0


def cmd_check_all(args) -> int:
    """check, and with --stability the tipping check in the same poses; a single body skips the clash part."""
    if not args.stability:
        if args.load:
            raise Unusable("--load goes with --stability.")
        return cmd_check(args)
    version = _version_dir(Path(args.path))
    meshes = _load_meshes(version)
    code = cmd_check(args) if len(meshes) > 1 else 0
    return max(code, _stability(args, version, meshes))


# ---------------------------------------------------------------- reference bodies and shells

# A body named ref_<name> stands for a real object the part must fit (the tablet a stand holds, a screw, a plug, room
# for a finger or a cable): render, check, views, section and spec treat it as a body; print, export, guide, orient,
# testpiece and every mass, gram and time leave it out, because nobody makes it.
REF_PREFIX = "ref_"
MAX_SHELLS_SHOWN = 4
MAX_SHELLS_KEPT = 10


def _is_ref(name: str) -> bool:
    return name.startswith(REF_PREFIX)


def _made_names(names: list[str]) -> list[str]:
    """The bodies that are made, in order; every name when each one is a reference, so a render still draws something."""
    return [name for name in names if not _is_ref(name)] or names


def _made(meshes: dict, version: Path) -> dict:
    """The bodies that are made: the references left out."""
    made = {name: mesh for name, mesh in meshes.items() if not _is_ref(name)}
    if not made:
        raise Unusable(f"every body in {_label(version)} is a reference ({REF_PREFIX}...): nothing in it is made, printed or exported.")
    return made


def _volume_text(name: str, info: dict) -> str:
    """What the render summary says of a body's volume: its solid PLA mass, or that it is a reference and not made."""
    if "volume_mm3" not in info:
        return "NOT A CLOSED SOLID (volume unknown)" + (", reference, not printed" if _is_ref(name) else "")
    if _is_ref(name):
        return f"vol {info['volume_mm3']:g} mm3, reference, not printed"
    return f"vol {info['volume_mm3']:g} mm3, ~{info['solid_mass_g_pla']:g} g solid PLA"


def _shell_genus(shell) -> int | None:
    """The genus of one closed shell from its Euler characteristic V - E + F = 2 - 2g; None when the surface is not one closed manifold."""
    np, _ = _lazy_imports()
    chi = len(np.unique(shell.faces)) - len(shell.edges_unique) + len(shell.faces)
    # A pinched vertex or a surface touching itself gives an odd or negative count: no hole count is honest then.
    return None if chi > 2 or (2 - chi) % 2 else (2 - chi) // 2


def _shell_facts(mesh, shells) -> dict:
    """A body's through-holes (the genus of its closed surface, summed over its outer shells) and, when it is in
    pieces, each shell's volume and box, largest first: a negative volume is a sealed void, an open shell has none."""
    facts = {}
    if mesh.is_watertight and all(shell.is_watertight for shell in shells):
        # A void faces inward (negative volume): a ring-shaped channel sealed inside is genus 1 but no hole through.
        genus = [_shell_genus(shell) for shell in shells if shell.volume > 0]
        if None not in genus:
            facts["through_holes"] = int(sum(genus))
    if len(shells) > 1:
        listed = []
        for shell in shells:
            lo, hi = shell.bounds
            volume = float(shell.volume) if shell.is_watertight else None
            listed.append({"volume_mm3": None if volume is None else _r(volume, 1), "min_mm": [_r(v, 2) for v in lo], "max_mm": [_r(v, 2) for v in hi], "box_mm3": float((hi - lo).prod())})
        listed.sort(key=lambda s: (-abs(s["volume_mm3"]) if s["volume_mm3"] is not None else 0.0, -s["box_mm3"]))
        facts["shell_list"] = [{k: v for k, v in s.items() if k != "box_mm3"} for s in listed[:MAX_SHELLS_KEPT]]
    return facts


def _shell_lines(info: dict) -> str:
    """The render summary's lines under a body in pieces: where each shell is, largest first, so the stray one can be found."""
    listed = [s for s in info.get("shell_list") or [] if isinstance(s, dict)]
    if len(listed) < 2:
        return ""
    texts = []
    for shell in listed[:MAX_SHELLS_SHOWN]:
        volume = shell.get("volume_mm3")
        kind = "open shell" if volume is None else (f"void {-volume:g} mm3" if volume < 0 else f"{volume:g} mm3")
        texts.append(f"{kind} at {_fmt_box(shell['min_mm'], shell['max_mm'])}")
    more = int(info.get("shells", len(listed))) - len(texts)
    lines = "\n    shells, largest first: " + "; ".join(texts[:2])
    if len(texts) > 2:
        lines += "\n      " + "; ".join(texts[2:])
    return lines + (f"; and {more} more" if more > 0 else "") + _void_lines(listed)


# ---------------------------------------------------------------- spec: holes, through-holes and gaps

HOLE_TOLERANCE_MM = 0.2
PLANE = re.compile(r"\s*([xyz])\s*=\s*(-?\d+(?:\.\d+)?)\s*")


def _spec_plane(text, where: str) -> tuple[str, float]:
    match = PLANE.fullmatch(text) if isinstance(text, str) else None
    if not match:
        raise Unusable(f'{where} is one plane, like "z=3".')
    return match.group(1), float(match.group(2))


def _check_spec_extras(item: dict, where: str) -> None:
    """The keys of a hole, through-hole or gap requirement, checked before anything is measured."""
    rid = item["id"]
    for key in ("tolerance", "hole_tolerance"):
        if key in item and _spec_number(item[key], f"{rid}.{key}") < 0:
            raise Unusable(f"{where} ({rid}).{key} is 0 or more, in mm.")
    if "tolerance" in item and "size" not in item:
        raise Unusable(f'{where} ({rid}).tolerance is the allowance on "size"; holes take "hole_tolerance" ({HOLE_TOLERANCE_MM:g} mm unless given).')
    if "hole_tolerance" in item and "holes" not in item:
        raise Unusable(f'{where} ({rid}).hole_tolerance goes with "holes".')
    if "through_holes" in item:
        count = item["through_holes"]
        if isinstance(count, bool) or not isinstance(count, int) or count < 0:
            raise Unusable(f"{where} ({rid}).through_holes is a whole number, 0 or more.")
    if ("holes" in item) != ("at" in item):
        raise Unusable(f'{where} ({rid}): holes go with the plane they are cut by, "at": "z=3".')
    if "exact" in item and ("holes" not in item or not isinstance(item["exact"], bool)):
        raise Unusable(f"{where} ({rid}).exact is true or false, beside holes.")
    if "holes" in item:
        _spec_plane(item["at"], f"{where} ({rid}).at")
        holes = item["holes"]
        if not isinstance(holes, list) or not holes:
            raise Unusable(f'{where} ({rid}).holes is a list like [{{"d": 3.4, "centre": [32, 17]}}].')
        for hole in holes:
            if not isinstance(hole, dict) or set(hole) - {"d", "centre"} or "d" not in hole:
                raise Unusable(f'{where} ({rid}).holes: each hole is {{"d": 3.4}}, with "centre": [u, v] in the plane\'s two axes if its place matters.')
            if _spec_number(hole["d"], f"{rid}.holes.d") <= 0:
                raise Unusable(f"{where} ({rid}).holes.d must be more than 0.")
            if "centre" in hole and not (isinstance(hole["centre"], list) and len(hole["centre"]) == 2):
                raise Unusable(f"{where} ({rid}).holes.centre is two numbers, the plane's two axes in the order section prints them.")
            for value in hole.get("centre", []):
                _spec_number(value, f"{rid}.holes.centre")
    if "pair" in item:
        pair = item["pair"]
        if not (isinstance(pair, list) and len(pair) == 2 and all(isinstance(b, str) for b in pair) and pair[0] != pair[1]):
            raise Unusable(f'{where} ({rid}).pair is two different bodies, like ["lid", "box"].')
        gap = item.get("gap")
        if not (isinstance(gap, list) and len(gap) == 2):
            raise Unusable(f'{where} ({rid}): a pair takes its allowed gap as [least, most] in mm, like "gap": [0.2, 0.35].')
        least, most = (_spec_number(v, f"{rid}.gap") for v in gap)
        if least < 0 or most < least:
            raise Unusable(f"{where} ({rid}).gap is [least, most], 0 <= least <= most.")
        if "pose" in item and (not isinstance(item["pose"], str) or not item["pose"]):
            raise Unusable(f"{where} ({rid}).pose is the name of a pose in poses.json.")


def _spec_mesh(version: Path | None, name: str, info: dict, cache: dict):
    """A body's mesh for a requirement that needs more than report.json: loaded once per spec run."""
    if name not in cache:
        if version is None or not isinstance(info.get("file"), str):
            raise Unusable(f"{name}: no mesh to measure the holes of.")
        _, trimesh = _lazy_imports()
        path = version / info["file"]
        try:
            mesh = trimesh.load(path, force="mesh", process=True)
        except (OSError, ValueError) as exc:  # a missing file is a ValueError in trimesh
            raise Unusable(f"{path}: {name}'s mesh cannot be read ({exc}); render the model again.") from exc
        if len(getattr(mesh, "faces", [])) == 0:
            raise Unusable(f"{path}: {name}'s mesh is empty or not an STL; render the model again.")
        cache[name] = mesh
    return cache[name]


def _d_off(facts: dict, d: float) -> float:
    """How far a listed d lies from a found hole's d: for an outline with a round d, from the range between the
    circle inside it and the circle its arcs lie on (a teardrop or a D takes any pin in between). inf for a slot."""
    if facts["d"] is None:
        return math.inf
    top = facts.get("round_d") or facts["d"]
    return max(facts["d"] - d, d - top, 0.0)


def _match_holes(listed: list[dict], found: list[dict], tolerance: float) -> dict[int, int]:
    """Listed hole -> found hole, one to one and as many as can match, whatever order the list is in: the holes with a
    centre pick first, then those by size alone, each the closest that fits, and a later one may move an earlier one to
    another hole that also fits it (an augmenting path), so two listed holes never claim one found hole."""

    def off(k: int, j: int) -> float:
        centre = listed[k].get("centre")
        return math.dist(found[j]["centre"], centre) if centre else 0.0

    def size(k: int, j: int) -> float:
        return _d_off(found[j], float(listed[k]["d"]))

    def fit(k: int, j: int) -> bool:
        return size(k, j) <= tolerance + 1e-6 and off(k, j) <= tolerance + 1e-6

    fits = {k: sorted((j for j in range(len(found)) if fit(k, j)), key=lambda j: (off(k, j), size(k, j))) for k in range(len(listed))}
    owner: dict[int, int] = {}

    def claim(k: int, seen: set) -> bool:
        for j in fits[k]:
            if j not in seen:
                seen.add(j)
                if j not in owner or claim(owner[j], seen):
                    owner[j] = k
                    return True
        return False

    for k in sorted(range(len(listed)), key=lambda k: "centre" not in listed[k]):
        claim(k, set())
    return {k: j for j, k in owner.items()}


def _spec_hole_lines(item: dict, name: str, info: dict, version: Path | None, cache: dict) -> list[tuple[bool, str]]:
    """Each listed hole matched by its d, and its centre when given, to a hole the plane cuts; with exact, no other of a listed d."""
    rid = item["id"]
    axis, value = _spec_plane(item["at"], f"{rid}.at")
    plane = f"{axis}={value:g}"
    tolerance = _spec_number(item.get("hole_tolerance", HOLE_TOLERANCE_MM), f"{rid}.hole_tolerance")
    within = f"within {tolerance:g} mm"
    regions = _section_regions(_spec_mesh(version, name, info, cache), axis, value)
    if not regions:
        return [(False, f"{rid} {name} @ {plane}: the plane cuts nothing of the body, so no hole is found")]
    found = [_hole_facts(h) for p in regions for h in p.interiors]
    texts = [_facts_text(facts) for facts in found]
    listed = item["holes"]
    matched = _match_holes(listed, found, tolerance)
    owner = {j: k for k, j in matched.items()}
    out = []
    for k, hole in enumerate(listed):
        d, centre = float(hole["d"]), hole.get("centre")
        want = f"hole d{d:g}" + (f" at ({centre[0]:g}, {centre[1]:g})" if centre else "")
        if k in matched:
            out.append((True, f"{rid} {name} {want} @ {plane}: {texts[matched[k]]} ({within})"))
            continue
        near = sorted(range(len(found)), key=lambda j: (math.dist(found[j]["centre"], centre) if centre else 0.0, _d_off(found[j], d)))
        hint = "the cut has no hole" if not near else f"nearest {texts[near[0]]}" + (f", already matched to listed hole {owner[near[0]] + 1}" if near[0] in owner else "")
        out.append((False, f"{rid} {name} {want} @ {plane}: none within {tolerance:g} mm ({hint})"))
    if item.get("exact"):
        sizes = [float(hole["d"]) for hole in listed]
        extra = [texts[j] for j, facts in enumerate(found) if j not in owner and any(_d_off(facts, d) <= tolerance + 1e-6 for d in sizes)]
        out += [(False, f"{rid} {name} extra hole {text} @ {plane}: not listed (a listed d {within})") for text in extra]
        if not extra:
            out.append((True, f"{rid} {name} no other hole of a listed d @ {plane} ({within})"))
    return out


def _spec_through_holes(item: dict, name: str, info: dict, version: Path | None, cache: dict) -> tuple[bool, str]:
    rid, want = item["id"], int(item["through_holes"])
    got = info.get("through_holes")
    if got is None and "volume_mm3" in info and version is not None:
        mesh = _spec_mesh(version, name, info, cache)  # a version rendered before cadkit counted them
        got = _shell_facts(mesh, mesh.split(only_watertight=False)).get("through_holes")
    if got is None:
        return (False, f"{rid} {name} through-holes not counted: the body is not a closed solid, or its surface touches itself (want {want})")
    return (got == want, f"{rid} {name} {got} through-hole(s) (want {want})")


GAP_MARGIN_MM = 0.05


def _pair_unmeasured(name: str, info: dict) -> str | None:
    """Why no gap to this body is measured, read from report.json; None when it is a closed solid."""
    if "error" in info:
        return f"{name} did not render ({str(info['error'])[:120]})"
    if "volume_mm3" not in info:
        return f"{name} is not a closed solid, so no gap to it is measured"
    return None


def _spec_measure_gap(version: Path | None, bodies: dict, a: str, b: str, most: float, cache: dict) -> float | None:
    """The pair's smallest gap as modelled, searched to just past the range's top; None when it is farther than that."""
    first, second = (_to_manifold(n, _spec_mesh(version, n, bodies[n], cache)) for n in (a, b))
    search = most + GAP_MARGIN_MM
    gap = first.min_gap(second, search)
    return _r(gap, 3) if gap < search else None


def _spec_gap_lines(item: dict, report: dict, version: Path | None, cache: dict | None = None) -> list[tuple[bool, str]]:
    """The smallest gap of a pair against its allowed range: as modelled from report.json, or over a pose's states from
    check.json. A gap past the search that recorded it is too loose only when the search reached the range's top."""
    cache = {} if cache is None else cache
    rid, (a, b) = item["id"], item["pair"]
    least, most = (float(v) for v in item["gap"])
    want = f"want {least:g} to {most:g}"
    bodies = report.get("bodies", {})
    missing = [n for n in (a, b) if n not in bodies]
    if missing:
        return [(False, f"{rid} {a} / {b}: no body {missing[0]}; bodies are {sorted(bodies)}")]
    for name in (a, b):
        problem = _pair_unmeasured(name, bodies[name])
        if problem:
            return [(False, f"{rid} {a} / {b} gap not measured: {problem} ({want})")]
    pose, check = item.get("pose"), None
    if pose is None:
        assembled = report.get("assembled")
        states = [("as modelled", assembled.get("clashes", []), assembled.get("gaps", []))] if isinstance(assembled, dict) else []
        label = "as modelled"
    else:
        check = _read_json(version / "check.json") if version is not None else None
        if not check:
            return [(False, f"{rid} {a} / {b} at [{pose}]: no check.json in this version; run cadkit.py check with --poses first")]
        results = [r for r in check.get("results", []) if isinstance(r, dict) and r.get("pose") == pose]
        if not results:
            names = sorted({str(r.get("pose")) for r in check.get("results", []) if isinstance(r, dict)})
            return [(False, f"{rid} {a} / {b}: no pose {pose!r} in check.json; its poses are {names}")]
        states = [(r.get("state"), r.get("clashes", []), r.get("gaps", [])) for r in results]
        label = pose
    pair, clash, smallest, measured, reach = {a, b}, None, None, False, None
    for state, clashes, gaps in states:
        for c in clashes:
            if isinstance(c, dict) and set(c.get("pair", [])) == pair and (clash is None or c.get("overlap_mm3", 0) > clash[0].get("overlap_mm3", 0)):
                clash = (c, state)
        for g in gaps:
            if isinstance(g, dict) and set(g.get("pair", [])) == pair:
                measured = True
                if isinstance(g.get("search_mm"), (int, float)):
                    reach = float(g["search_mm"]) if reach is None else min(reach, float(g["search_mm"]))
                if isinstance(g.get("min_gap_mm"), (int, float)) and (smallest is None or g["min_gap_mm"] < smallest[0]):
                    smallest = (float(g["min_gap_mm"]), state)
    if clash:
        return [(False, f"{rid} {a} / {b} overlap {clash[0].get('overlap_mm3')} mm3 at [{clash[1]}] (want a gap of {least:g} to {most:g})")]
    if pose is not None and not measured:
        return [(False, f"{rid} {a} / {b} gap not measured at [{label}]: the pair is under ignore in poses.json ({want})")]
    if smallest is None and pose is None:
        # Farther than render's search (2 mm, or 4 x --clearance), or a version without the gaps: spec looks itself.
        gap = _spec_measure_gap(version, bodies, a, b, most, cache)
        if gap is None:
            return [(False, f"{rid} {a} / {b} gap over {most + GAP_MARGIN_MM:g} mm at [{label}] ({want}): too loose")]
        smallest = (gap, label)
    if smallest is None:
        if reach is None:  # a check.json written before check recorded its search
            reach = max(4 * float(check.get("clearance_mm") or 0), 2.0)
        if reach >= most:
            return [(False, f"{rid} {a} / {b} gap over {reach:g} mm at [{label}] ({want}): too loose")]
        clearance = math.ceil((most + GAP_MARGIN_MM) / 4 * 100) / 100
        poses = f" --poses {check['poses_file']}" if isinstance(check.get("poses_file"), str) else ""
        return [(False, f"{rid} {a} / {b} gap at [{label}] is past check's {reach:g} mm search, short of {most:g}: run cadkit.py check {version}{poses} --clearance {clearance:g} (it searches 4 x the clearance), then spec again ({want})")]
    gap, state = smallest
    passed = least - 1e-6 <= gap <= most + 1e-6
    verdict = "" if passed else (": too tight" if gap < least else ": too loose")
    return [(passed, f"{rid} {a} / {b} gap {gap:g} mm at [{state}] ({want}){verdict}")]


# ---------------------------------------------------------------- picture

#: The four pictures of shaded.png, iso top left: (title, elevation, azimuth), each orthographic.
SHADED_VIEWS = [
    ("iso", 28, -58),
    ("front (looking +Y): x right, z up", 0, -90),
    ("right (looking -X): y right, z up", 0, 0),
    ("top (looking -Z): x right, y up", 90, -90),
]
SHADED_TITLE_PX = 24
#: A crease sharper than this between two faces is drawn as a line; cad-preview's FEATURE_FOLD is the same angle.
EDGE_FOLD_DEG = 30.0
#: The space left around the bodies, as a share of the picture's width and height on each side.
PICTURE_MARGIN = 0.06
#: Triangles are rasterised in batches whose bounding boxes cover at most this many pixels, to bound the memory.
RASTER_BATCH_PX = 1_500_000


def _view_basis(elev: float, azim: float):
    """(right, up, eye) of a view: unit vectors in model space; eye points from the part toward the viewer."""
    np, _ = _lazy_imports()
    e, a = math.radians(elev), math.radians(azim)
    eye = np.array([math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e)])
    right = np.array([-math.sin(a), math.cos(a), 0.0])
    return right, np.cross(eye, right), eye


def _ramp(counts):
    """0..n-1 for each n in *counts*, end to end: the offsets of the items np.repeat makes."""
    np, _ = _lazy_imports()
    return np.arange(int(counts.sum())) - np.repeat(np.cumsum(counts) - counts, counts)


def _raster(bodies, elev: float, azim: float, width: int, height: int, bounds=None, colours=None):
    """The bodies drawn orthographic into a width x height picture with a depth buffer: (rgb, body ids, edges, mm per pixel).

    A body needs only ``triangles`` (n, 3, 3) in mm. Each pixel keeps the nearest triangle under its centre, so an
    inner face never shows through an outer one, whatever the order of the bodies. Lines come from the picture, not
    from the triangles: where the body or the background changes, where the surface folds by more than
    EDGE_FOLD_DEG, and where the depth jumps by more than the face's own slope explains (a boss seen from above).
    So a flat face cut into many triangles shows none. Shading is Lambert from a light fixed to the camera. The
    picture fits the bodies' projected outline, or the corners of *bounds* when given, inside PICTURE_MARGIN.
    """
    np, _ = _lazy_imports()
    turn = np.stack(_view_basis(elev, azim))
    parts = [np.asarray(body.triangles, dtype=float).reshape(-1, 3, 3) for body in bodies]
    owner = np.concatenate([np.full(len(part), index, dtype=np.int64) for index, part in enumerate(parts)] + [np.zeros(0, dtype=np.int64)])
    tris = np.concatenate([*parts, np.zeros((0, 3, 3))]) @ turn.T
    if bounds is not None:
        lo, hi = (np.asarray(corner, dtype=float) for corner in bounds)
        corners = np.array([[x, y, z] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]) @ turn.T
    else:
        corners = tris.reshape(-1, 3) if len(tris) else np.zeros((1, 3))
    low, high = corners.min(axis=0), corners.max(axis=0)
    scale = (1 - 2 * PICTURE_MARGIN) * min(width / max(high[0] - low[0], 1e-9), height / max(high[1] - low[1], 1e-9))
    middle = (low + high) / 2
    x = (tris[..., 0] - middle[0]) * scale + width / 2
    y = height / 2 - (tris[..., 1] - middle[1]) * scale
    z = tris[..., 2]
    normals = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
    normals /= np.maximum(np.linalg.norm(normals, axis=1), 1e-12)[:, None]
    normals *= np.where(normals[:, 2] < 0, -1.0, 1.0)[:, None]  # toward the viewer, whichever way the mesh winds
    # Each triangle's plane in the picture, depth = a x + b y + c in pixels; larger is nearer.
    (x0, x1, x2), (y0, y1, y2), (z0, z1, z2) = x.T, y.T, z.T
    det = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
    live = (np.abs(det) > 1e-9) & np.isfinite(x).all(axis=1) & np.isfinite(y).all(axis=1) & np.isfinite(z).all(axis=1)
    safe = np.where(live, det, 1.0)
    a = np.where(live, ((z1 - z0) * (y2 - y0) - (z2 - z0) * (y1 - y0)) / safe, 0.0)
    b = np.where(live, ((x1 - x0) * (z2 - z0) - (x2 - x0) * (z1 - z0)) / safe, 0.0)
    c = np.where(live, z0 - a * x0 - b * y0, 0.0)
    index = np.flatnonzero(live)
    top = np.clip(np.ceil(y[index].min(axis=1) - 0.5), 0, height).astype(np.int64)
    rows = np.maximum(np.clip(np.floor(y[index].max(axis=1) - 0.5), -1, height - 1).astype(np.int64) - top + 1, 0)
    cost = rows * (np.clip(np.ceil(x[index].max(axis=1)), 0, width) - np.clip(np.floor(x[index].min(axis=1)), 0, width) + 1)
    face = np.full(width * height, -1, dtype=np.int64)
    depth = np.full(width * height, -np.inf)
    # Rows, then the span of each row, so the work follows the pixels covered, not each triangle's bounding box.
    for chunk in np.split(np.arange(len(index)), np.flatnonzero(np.diff(np.cumsum(cost) // RASTER_BATCH_PX)) + 1):
        if not len(chunk) or not rows[chunk].any():
            continue
        row_tri = np.repeat(index[chunk], rows[chunk])
        row_y = np.repeat(top[chunk], rows[chunk]) + _ramp(rows[chunk])
        centre = row_y + 0.5
        lo_x, hi_x = np.full(len(row_y), np.inf), np.full(len(row_y), -np.inf)
        for i, j in ((0, 1), (1, 2), (2, 0)):
            # Each edge from its lower end to its higher one, so a shared edge cuts a row at the same x in both triangles.
            swap = y[row_tri, j] < y[row_tri, i]
            ya, yb = np.where(swap, y[row_tri, j], y[row_tri, i]), np.where(swap, y[row_tri, i], y[row_tri, j])
            xa, xb = np.where(swap, x[row_tri, j], x[row_tri, i]), np.where(swap, x[row_tri, i], x[row_tri, j])
            crosses = (ya <= centre) & (centre <= yb) & (ya < yb)
            at = xa + (centre - ya) / np.where(crosses, yb - ya, 1.0) * (xb - xa)
            lo_x, hi_x = np.where(crosses, np.minimum(lo_x, at), lo_x), np.where(crosses, np.maximum(hi_x, at), hi_x)
        first = np.clip(np.ceil(lo_x - 0.5), 0, width).astype(np.int64)
        span = np.maximum(np.clip(np.floor(hi_x - 0.5), -1, width - 1).astype(np.int64) - first + 1, 0)
        tri = np.repeat(row_tri, span)
        px, py = np.repeat(first, span) + _ramp(span), np.repeat(row_y, span)
        near = a[tri] * (px + 0.5) + b[tri] * (py + 0.5) + c[tri]
        pixel = py * width + px
        order = np.lexsort((-near, pixel))
        win = order[np.unique(pixel[order], return_index=True)[1]]
        better = near[win] > depth[pixel[win]]
        depth[pixel[win][better]] = near[win][better]
        face[pixel[win][better]] = tri[win][better]
    face, depth = face.reshape(height, width), depth.reshape(height, width)
    filled = face >= 0
    mm_per_px = 1 / scale
    if not filled.any():
        return np.ones((height, width, 3)), np.full((height, width), -1), np.zeros((height, width), dtype=bool), mm_per_px
    hit = np.maximum(face, 0)
    ids = np.where(filled, owner[hit], -1)
    n = np.where(filled[..., None], normals[hit], 0.0)
    depth = np.where(filled, depth, 0.0)
    fold = math.cos(math.radians(EDGE_FOLD_DEG))
    edges = np.zeros((height, width), dtype=bool)
    for slope, here, there in ((np.abs(a)[hit], np.s_[:, :-1], np.s_[:, 1:]), (np.abs(b)[hit], np.s_[:-1, :], np.s_[1:, :])):
        both = filled[here] & filled[there]
        allowed = 1.5 * mm_per_px + 1.5 * np.minimum(np.maximum(slope[here], slope[there]), 20 * mm_per_px)
        line = (ids[here] != ids[there]) | (both & ((n[here] * n[there]).sum(axis=-1) < fold)) | (both & (np.abs(depth[here] - depth[there]) > allowed))
        edges[here] |= line
        edges[there] |= line
    light = np.array([-0.3, 0.5, 0.6]) / math.sqrt(0.7)
    shade = 0.35 + 0.65 * np.clip(np.abs(n @ light), 0, 1)
    palette = np.array([[int(colour[i : i + 2], 16) / 255 for i in (1, 3, 5)] for colour in (colours or [PALETTE[k % len(PALETTE)] for k in range(len(parts))])])
    rgb = np.ones((height, width, 3))
    rgb[filled] = palette[ids[filled]] * shade[filled][:, None]
    rgb[edges] = 0.12
    return rgb, ids, edges, mm_per_px


def _scale_bar(ax, mm_per_px: float, width: int, height: int) -> None:
    """A bar of a round length at the picture's bottom left, in its pixels: what a length in the screen plane is in mm."""
    target = 0.2 * width * mm_per_px
    length = max((m * 10.0**e for e in range(-3, 7) for m in (1, 2, 5) if m * 10.0**e <= target), default=target)
    x0, y0 = 0.02 * width, 0.975 * height
    ax.plot([x0, x0 + length / mm_per_px], [y0, y0], color="#222222", linewidth=2, solid_capstyle="butt")
    ax.text(x0, y0 - 0.012 * height, f"{length:g} mm", fontsize=8, color="#222222", va="bottom", parse_math=False)


# ---------------------------------------------------------------- bodies side by side

#: At most this many bodies render at once, whatever the CPUs: each build holds its own memory.
MAX_RENDER_JOBS = 4
#: cgroup v2's CPU quota of this container: "<quota> <period>", or "max <period>" for none.
CGROUP_CPU_MAX = Path("/sys/fs/cgroup/cpu.max")
KILLED = "openscad exited -9"


def _jobs(text: str) -> int:
    """--jobs: how many bodies render at once."""
    value = int(text) if re.fullmatch(r"\s*\d+\s*", text) else 0
    if value < 1:
        raise argparse.ArgumentTypeError(f"{text!r}: a whole number, 1 or more")
    return value


def _cpu_budget(flags: list[str], cpu_max: Path = CGROUP_CPU_MAX) -> int:
    """How many bodies to render at once: the container's CPU quota, else the CPUs it may use, at most MAX_RENDER_JOBS.

    The quota comes first because os.cpu_count() counts the host's CPUs. Manifold renders are threaded and fast,
    so with --backend=manifold the bodies go one at a time.
    """
    if "--backend=manifold" in flags:
        return 1
    count = 0
    with contextlib.suppress(OSError, ValueError, ZeroDivisionError):
        quota, period = cpu_max.read_text().split()[:2]
        count = math.ceil(int(quota) / int(period)) if quota != "max" else 0
    if count < 1:
        try:
            count = len(os.sched_getaffinity(0))
        except (AttributeError, OSError):
            count = os.cpu_count() or 1
    return max(1, min(count, MAX_RENDER_JOBS))


# ---------------------------------------------------------------- CadQuery

#: Chord and angle tolerance of a CadQuery body's STL: finer than a 0.4 mm nozzle and than VERIFY_BOX_MM.
CQ_STL_DEFLECTION_MM = 0.01
CQ_STL_ANGLE_RAD = 0.1
#: Appended to the copy of model.py that the child runs (never to model.py): it builds the one body -D part names and
#: writes its STL and exact STEP to the two paths it is given.
CQ_FOOTER = f"""

# cadkit: write the body that part names; appended to a copy of model.py.
import sys as _cadkit_sys


def _cadkit_export(stl, step):
    import cadquery as cq

    made = build(part)
    if isinstance(made, cq.Workplane):
        shapes = [v for v in made.vals() if isinstance(v, cq.Shape)]
        made = shapes[0] if len(shapes) == 1 else (cq.Compound.makeCompound(shapes) if shapes else None)
    if not isinstance(made, cq.Shape):
        raise SystemExit(f"build({{part!r}}) returned {{type(made).__name__}}: return a cq.Workplane or a cq.Shape")
    advise = _cadkit_checked(part, made)  # from the child's first file: it warns of a shape that is not valid
    cq.exporters.export(made, stl, exportType="STL", tolerance={CQ_STL_DEFLECTION_MM}, angularTolerance={CQ_STL_ANGLE_RAD})
    cq.exporters.export(made, step, exportType="STEP")
    advise()  # which fillet or chamfer left it so: a search, so it comes after both files


_cadkit_export(*_cadkit_sys.argv[1:3])
"""


def _working_name(source_path: Path) -> str:
    """The name a version keeps its working file under: model.py (CadQuery), model.json (SolidCraft), else model.scad."""
    return WORKING.get(source_path.suffix, "model.scad")


def _working_file(version: Path) -> Path:
    """The working file a version was rendered from (see _working_name); model.scad when it holds none."""
    return next((version / name for name in WORKING.values() if (version / name).is_file()), version / "model.scad")


def _python_tree(source: str, where: str):
    import ast

    try:
        return ast.parse(source)
    except SyntaxError as exc:
        raise Unusable(f"{where} line {exc.lineno}: {exc.msg}; it must parse as Python before it renders.") from exc


def _python_bodies(source: str) -> list[str]:
    """The names in model.py's top-level BODIES = ["a", "b"] list; none when it has no such line."""
    import ast

    for node in _python_tree(source, "model.py").body:
        if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id == "BODIES" for t in node.targets):
            items = node.value.elts if isinstance(node.value, (ast.List, ast.Tuple)) else []
            if not items or not all(isinstance(i, ast.Constant) and isinstance(i.value, str) for i in items):
                raise Unusable(f'model.py line {node.lineno}: BODIES is a list of names in quotes, like BODIES = ["base", "lid"].')
            return [i.value for i in items]
    return []


def _python_value(text: str, define: str):
    """The value of a -D for a CadQuery model: a Python literal; OpenSCAD's true, false and undef read as True, False, None."""
    import ast

    text = text.strip()
    if text in ("true", "false", "undef"):
        return {"true": True, "false": False, "undef": None}[text]
    try:
        return ast.literal_eval(text)
    except (ValueError, SyntaxError, TypeError, MemoryError, RecursionError) as exc:
        raise Unusable(f"-D {define!r}: a CadQuery model takes a Python value, like -D wall=2, -D 'label=\"A\"' or -D vent=True.") from exc


def _cq_source(source: str, defines: list[str], where: str) -> str:
    """model.py with each -D name=value in place of that name's one top-level assignment, as openscad's -D sets it.

    Only the value is replaced, padded to its old line count inside parentheses, so a traceback's line numbers
    are model.py's. The last -D of a name wins, as in openscad.
    """
    import ast

    tree = _python_tree(source, where)
    assigned: dict[str, list] = {}
    packed = set()  # names set with others in one line (a, b = 1, 2), which a -D cannot replace alone
    for node in tree.body:
        if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
            assigned.setdefault(node.targets[0].id, []).append(node.value)
        elif isinstance(node, ast.Assign):
            packed.update(n.id for t in node.targets for n in ast.walk(t) if isinstance(n, ast.Name))
        elif isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) and node.value is not None:
            assigned.setdefault(node.target.id, []).append(node.value)
    values = {}
    for define in defines:
        name, _, text = define.partition("=")
        values[name.strip()] = (_python_value(text, define), define)
    lines = [line.encode() for line in source.splitlines(keepends=True)]
    edits = []
    for name, (value, define) in values.items():
        nodes = assigned.get(name, [])
        if len(nodes) != 1:
            found = "assigns it more than once" if nodes else ("sets it together with other names" if name in packed else "has no such line")
            raise Unusable(f"-D {define!r}: {where} {found}; set {name} once at the top level, as `{name} = ...` on its own line.")
        edits.append(nodes[0])
    # From the last value up, so each splice leaves the offsets of the ones above it as they were; offsets are UTF-8 bytes.
    for node, name in sorted(((n, nm) for nm, n in zip(values, edits)), key=lambda item: (item[0].lineno, item[0].col_offset), reverse=True):
        text = repr(values[name][0])
        if node.end_lineno > node.lineno:
            text = f"({text}" + "\n" * (node.end_lineno - node.lineno) + ")"
        first, last = node.lineno - 1, node.end_lineno - 1
        head, tail = lines[first][: node.col_offset], lines[last][node.end_col_offset :]
        lines[first : last + 1] = [head + text.encode() + tail]
    return b"".join(lines).decode()


def _engine(source_path: Path, defines: list[str]) -> str:
    """The program that renders *source_path*: openscad, solidcraft-cli for a model.json, this python3 for a model.py.

    A model.py is checked first: it parses, sets part and layout once at the top level, and takes every -D.
    """
    if source_path.suffix == ".json":
        return _solidcraft_engine(source_path, defines)
    if source_path.suffix != ".py":
        return _parsed(_openscad(), source_path, defines)
    import importlib.util

    _cq_source(source_path.read_text(errors="replace"), ['part="part"', 'layout="print"', *defines], source_path.name)
    if importlib.util.find_spec("cadquery") is None:
        raise Unusable(OCP_MISSING)
    return sys.executable


def _engine_flags(exe: str) -> list[str]:
    return [] if exe == sys.executable or Path(exe).name == SC_CLI else _openscad_flags(exe)


def _python_error(stderr: str, script: Path, source: str) -> str:
    """The child's last stderr line, and the deepest line of model.py its traceback names, with that line's text."""
    lines = source.splitlines()
    last = next((line.strip() for line in reversed(stderr.splitlines()) if line.strip()), "")
    hits = [int(n) for n in re.findall(rf'File "{re.escape(str(script))}", line (\d+)', stderr) if 0 < int(n) <= len(lines)]
    return f"{last} (model.py line {hits[-1]}: {lines[hits[-1] - 1].strip()[:120]})" if hits else last


def _render_set_cq(exe: str, flags: list[str], source_path: Path, folder: Path, bodies: list[str], defines: list[str], timeout: int) -> dict:
    """_render_set for a CadQuery or SolidCraft model: each body built in its own child (_child), as its STL and exact STEP."""
    import tempfile

    _lazy_imports()
    started = time.monotonic()
    source = source_path.read_text(errors="replace")
    report = {"model": str(source_path), "defines": defines, "bodies": {}, "warnings": [], "echo": []}
    for name in bodies or ["part"]:
        out, step = folder / f"{name}.stl", folder / f"{name}.step"
        with tempfile.TemporaryDirectory(prefix="cadkit-") as scratch:
            script, command = _child(exe, Path(scratch), source_path, source, name, defines, out, step, timeout)
            try:
                run = subprocess.run(command, capture_output=True, text=True, timeout=timeout, cwd=source_path.parent, shell=False)
            except subprocess.TimeoutExpired:
                report["bodies"][name] = {"error": f"build took longer than {timeout} s; render again with a higher --timeout, and fillet fewer edges at once."}
                continue
            failed = _child_error(run.stderr, script, source) if run.returncode != 0 else ""
            warned = _child_warnings(run.stderr, script, source_path, source, defines)
        report["warnings"] += [f"{name}: {line}" for line in warned]
        report["echo"] += [f"{name}: {line}" for line in run.stdout.splitlines()][:50]
        if (run.returncode != 0 and not _search_ended(run.returncode, step)) or not out.is_file():
            report["bodies"][name] = {"error": failed or f"{Path(exe).name} exited {run.returncode}", "file": out.name}
            continue
        mesh = _rendered(out)
        if len(mesh.faces) == 0:
            report["bodies"][name] = {"error": "the body is empty: build drew nothing for this part value", "file": out.name}
            continue
        report["bodies"][name] = {"file": out.name, **({"step": step.name} if step.is_file() else {}), **_measure(mesh)}
    report["seconds"] = _r(time.monotonic() - started, 1)
    return report


def _killed(error) -> bool:
    """An error that says the kernel killed the render (exit -9), from openscad or a CadQuery child."""
    return isinstance(error, str) and error.split(":")[0].endswith(" exited -9")


def _render_bodies(exe: str, flags: list[str], source_path: Path, folder: Path, bodies: list[str], defines: list[str], timeout: int, jobs: int | None = None) -> dict:
    """_render_set with the bodies side by side, *jobs* at a time (default: _cpu_budget); the report in body order.

    Each body is one _render_set call, so each is still its own openscad process with its own timeout. A body the
    kernel killed (exit -9) beside another renders again alone afterwards. Killed while it renders alone, then or
    with one job, its error says it was memory and what to do. Seconds are the wall time of the whole set.
    """
    render = _render_set_cq if source_path.suffix in WORKING else _render_set
    jobs = _cpu_budget(flags) if jobs is None else jobs
    if jobs <= 1 or len(bodies) < 2:
        return _memory_named(render(exe, flags, source_path, folder, bodies, defines, timeout))
    from concurrent.futures import ThreadPoolExecutor

    started = time.monotonic()
    jobs = min(jobs, len(bodies))
    with ThreadPoolExecutor(max_workers=jobs) as pool:
        parts = list(pool.map(lambda name: render(exe, flags, source_path, folder, [name], defines, timeout), bodies))
    for index, name in enumerate(bodies):
        if _killed(parts[index]["bodies"][name].get("error")):
            # Two bodies can run out of memory together. The pool has finished, so a second kill means this one alone does.
            parts[index] = _memory_named(render(exe, flags, source_path, folder, [name], defines, timeout))
    report = {"model": str(source_path), "defines": defines, "bodies": {}, "warnings": [], "echo": []}
    for name, part in zip(bodies, parts):
        report["bodies"][name] = part["bodies"][name]
        report["warnings"] += part["warnings"]
        report["echo"] += part["echo"]
    report["seconds"] = _r(time.monotonic() - started, 1)
    report["jobs"] = jobs
    return report


# ---------------------------------------------------------------- cycle

#: The commands cycle runs, in this order, on the version its render makes.
CYCLE_STAGES = ("render", "spec", "check", "views", "print")


def _side_file(model: Path, name: str, given: str | None) -> Path | None:
    """A file cycle hands a stage: the one given, else the one of that name beside the model when there is one."""
    if given:
        return Path(given).resolve()
    beside = model.parent / name
    return beside if beside.is_file() else None


def _stage(command: str, note: str, argv: list[str]) -> int:
    """One stage of cycle, run as its own command would be; a FAIL or ERROR line ends the stage, not the cycle.

    The header names no path, so the summary adds none of its own; stdout is flushed after each stage, so a bash
    deadline keeps the stages that finished.
    """
    print(f"-- {command}" + (f" ({note})" if note else ""), flush=True)
    try:
        args = _parser().parse_args([command, *argv])
        code = args.run(args)
    except Failed as exc:
        print(f"  FAIL: {exc}")
        code = 1
    except Unusable as exc:
        print(f"  ERROR: {exc}")
        code = 2
    except SystemExit as exc:  # argparse refused an argument; it said why on stderr
        code = exc.code if isinstance(exc.code, int) else 2
    except Exception as exc:  # a stage that broke on this model still leaves the next stages and the verdict line
        print(f"  ERROR: {command} stopped: {type(exc).__name__}: {exc}")
        code = 2
    sys.stdout.flush()
    return code


def cmd_cycle(args) -> int:
    """render the next version with its print layout, then spec, check --stability, views and print on it.

    Each stage prints its own summary under a header, and a stage that fails or cannot run does not stop the next.
    A render that made no usable version stops the cycle: there is nothing to check. spec.json and poses.json are
    read from beside the model unless given. The last line is the verdict, and the exit status the worst stage's.
    """
    model = Path(args.model).resolve()
    design = Path(args.design).resolve()
    spec = _side_file(model, "spec.json", args.spec)
    poses = _side_file(model, "poses.json", args.poses)
    waive = _side_file(model, "waivers.json", args.waive)
    before = {p.name for p in _numbered_versions(design)}
    render = [str(model), f"--design={design}", "--print-layout", f"--timeout={args.timeout}", f"--clearance={args.clearance}"]
    if args.bodies:
        render.append(f"--bodies={args.bodies}")
    if args.jobs:
        render.append(f"--jobs={args.jobs}")
    for define in args.define:
        render += ["-D", define]
    codes: dict[str, int | None] = {"render": _stage("render", "", render)}
    made = [p for p in _numbered_versions(design) if p.name not in before]
    if codes["render"] == 2 or not made:
        print("cycle: no usable version; nothing else ran")
        return 2
    version = made[-1]
    if spec is None:
        print("-- spec skipped: no spec.json beside the model")
        codes["spec"] = None
    else:
        codes["spec"] = _stage("spec", spec.name + ("" if args.spec else " beside the model"), [str(version), f"--spec={spec}"])
    check = [str(version), "--stability", f"--clearance={args.clearance}", *([f"--poses={poses}"] if poses else []), *(f"--load={load}" for load in args.load)]
    codes["check"] = _stage("check", (poses.name + ("" if args.poses else " beside the model")) if poses else "as modelled: no poses.json beside the model", check)
    codes["views"] = _stage("views", "", [str(version), *([f"--sections={args.sections}"] if args.sections else [])])
    loads = _body_loads(args.load)
    printing = [str(version / "print"), *(["--slice"] if args.slice else []), *([f"--waive={waive}"] if waive else []), *loads]
    codes["print"] = _stage("print", "the print layout" + (", sliced" if args.slice else "") + (f", {waive.name}" if waive else "") + (", the loads on bodies" if loads else ""), printing)
    for line in _ledger(design):
        print(line)
    worst = max(code for code in codes.values() if code is not None)
    print(f"cycle {version.name}: " + ", ".join(f"{name} {'skipped' if code is None else code}" for name, code in codes.items()) + f" -> exit {worst}")
    return worst


# ---------------------------------------------------------------- geometry checks: names, motions, floating, fits, stops, bores, belts

# The pose keys whose strings are names of bodies or poses, never sizes.
POSE_NAME_KEYS = {"name", "body", "bodies"}
ARITHMETIC_CALLS = {"min": min, "max": max, "abs": abs}
MAX_NAME_DEPTH = 50
# Touching, within the float precision of an STL: a lid seated on its clearance is in contact.
CONTACT_SLACK_MM = 1e-3
# A gap up to this is a modelled fit, not air: a tablet on its stand's 0.3 mm slot still rests on it.
FLOAT_GAP_MM = 0.5


def _model_lines(text: str, python: bool, where: str) -> dict:
    """The model's top-level assignments, name -> expression text: the unbraced lines of model.scad, the module level of model.py."""
    import ast

    found = {}
    # A SolidCraft design keeps its sizes as named parameters.
    if _is_solidcraft(text):
        return _solidcraft_sizes(text)
    if python:
        for node in _python_tree(text, where).body:
            target = node.targets[0] if isinstance(node, ast.Assign) and len(node.targets) == 1 else (node.target if isinstance(node, ast.AnnAssign) else None)
            if isinstance(target, ast.Name) and node.value is not None:
                found[target.id] = ast.get_source_segment(text, node.value)
        return found
    depth = 0
    for line in _strip_comments(text).splitlines():
        body = line.strip()
        if depth == 0 and body.endswith(";"):
            # A line may set several names (`w = 40; h = 30;`); one holding a string is read whole.
            for statement in body[:-1].split(";") if '"' not in body else [body[:-1]]:
                match = re.fullmatch(r"\s*([A-Za-z_]\w*)\s*=\s*(.+?)\s*", statement)
                if match:
                    found[match.group(1)] = match.group(2)
        depth += line.count("{") - line.count("}")
    return found


def _arith(text: str, names: dict, where: str, seen: tuple = ()) -> float:
    """Plain arithmetic on numbers and the model's names, as a pose value may write it: + - * / %, min, max, abs."""
    import ast

    if len(seen) > MAX_NAME_DEPTH:
        raise Unusable(f"{where}: the model's names refer to each other more than {MAX_NAME_DEPTH} deep.")
    try:
        tree = ast.parse(str(text).strip(), mode="eval")
    except SyntaxError:
        raise Unusable(f"{where}: {text!r} is not plain arithmetic on numbers and the model's top-level names; write the number.") from None
    operators = {ast.Add: lambda a, b: a + b, ast.Sub: lambda a, b: a - b, ast.Mult: lambda a, b: a * b, ast.Div: lambda a, b: a / b, ast.Mod: lambda a, b: a % b}

    def value(node) -> float:
        if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)) and not isinstance(node.value, bool):
            return float(node.value)
        if isinstance(node, ast.Name):
            if node.id in seen:
                raise Unusable(f"{where}: {node.id!r} is defined through itself.")
            if node.id not in names:
                raise Unusable(f"{where}: the model sets no top-level {node.id!r} (a pose names a size by the model's own top-level name).")
            return _arith(names[node.id], names, where, (*seen, node.id))
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
            inner = value(node.operand)
            return inner if isinstance(node.op, ast.UAdd) else -inner
        if isinstance(node, ast.BinOp) and type(node.op) in operators:
            left, right = value(node.left), value(node.right)
            if isinstance(node.op, (ast.Div, ast.Mod)) and right == 0:
                raise Unusable(f"{where}: {text!r} divides by zero.")
            return operators[type(node.op)](left, right)
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in ARITHMETIC_CALLS and node.args and not node.keywords:
            return float(ARITHMETIC_CALLS[node.func.id](*(value(arg) for arg in node.args)))
        raise Unusable(f"{where}: {text!r} is not plain arithmetic on numbers and the model's top-level names; write the number.")

    result = value(tree.body)
    if not math.isfinite(result):
        raise Unusable(f"{where}: {text!r} is not a finite number.")
    return result


def _model_names(model, where: str) -> dict:
    """The names a pose may use: the model's top-level assignments, with the version's -D values over them."""
    if model is None:
        raise Unusable(f"{where} names a model size, and this command reads no model; write the number.")
    if isinstance(model, Path):
        root = _version_root(model)
        source, defines = _working_file(root), (_read_json(root / "report.json") or {}).get("defines", [])
    else:
        source, defines = model
    if not source.is_file():
        raise Unusable(f"{where} names a model size, and {source} is missing; write the number.")
    names = _model_lines(source.read_text(errors="replace"), source.suffix == ".py", source.name)
    for define in defines:
        name, _, text = str(define).partition("=")
        names[name.strip()] = _solidcraft_plain(text) if source.suffix == ".json" else text
    return names


def _resolve_names(data, model):
    """poses.json with each size written as a model name or arithmetic on names replaced by its number."""
    names = None

    def walk(node, key: str, where: str):
        nonlocal names
        if isinstance(node, str) and key not in POSE_NAME_KEYS:
            if names is None:
                names = _model_names(model, where)
            return _arith(node, names, where)
        if isinstance(node, list):
            return [walk(item, key, f"{where}[{index}]") for index, item in enumerate(node)]
        if isinstance(node, dict):
            return {k: walk(v, k, f"{where}.{k}") for k, v in node.items()}
        return node

    if not isinstance(data, dict) or not isinstance(data.get("poses"), list):
        return data
    # ignore and free hold body names; place's keys are body names, its values the steps.
    return {k: (v if k in ("ignore", "free") else walk(v, k, k)) for k, v in data.items()}


def _poses_extras(data: dict, bodies: list[str], path: Path) -> dict:
    free = data.setdefault("free", [])
    if not isinstance(free, list) or not all(isinstance(b, str) and b in bodies for b in free):
        raise Unusable(f'{path}: free lists bodies that may float, held by a hand or a part not drawn, like ["lid"]; bodies are {bodies}.')
    return data


def _motion_table(table, where: str) -> list[tuple[float, float]]:
    pairs = isinstance(table, list) and len(table) >= 2 and all(isinstance(p, list) and len(p) == 2 for p in table)
    if not pairs or not all(isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) for p in table for v in p):
        raise Unusable(f"{where}.at is a list of [value, amount] pairs, at least two, like [[0, 0], [30, 41.2], [60, 75]].")
    points = sorted((float(a), float(b)) for a, b in table)
    if len({a for a, _ in points}) < len(points):
        raise Unusable(f"{where}.at gives one sweep value twice.")
    return points


def _sweep_bodies(sweep: dict, where: str) -> list:
    """The bodies a sweep moves: its body, its bodies, or one per motion of a coupled sweep."""
    if "motions" not in sweep:
        return sweep.get("bodies", [sweep.get("body")])
    motions = sweep["motions"]
    if not isinstance(motions, list) or not motions or not all(isinstance(m, dict) for m in motions):
        raise Unusable(f'{where}.motions is a list like [{{"body": "pinion", "axis": [0, 0, 1], "ratio": 1}}, {{"body": "wheel", "axis": [0, 0, 1], "about": [30, 0, 0], "ratio": -0.5}}].')
    extra = sorted({"body", "bodies", "axis", "direction", "about"} & set(sweep))
    if extra:
        raise Unusable(f"{where}: a sweep with motions moves its bodies only through them; move {extra} into the motions.")
    moved = []
    for index, motion in enumerate(motions):
        here = f"{where}.motions[{index}]"
        unknown = set(motion) - {"body", "axis", "about", "direction", "ratio", "at"}
        if unknown:
            raise Unusable(f"{here}: unknown key(s) {sorted(unknown)}; use body, axis with about or direction, and ratio or at.")
        if ("axis" in motion) == ("direction" in motion):
            raise Unusable(f"{here}: a motion turns about an axis (with about) or slides along a direction, one of them.")
        if ("ratio" in motion) == ("at" in motion):
            raise Unusable(f"{here}: give ratio (the motion is ratio x the sweep value) or at (a table of [value, amount] pairs), one of them.")
        ratio = motion.get("ratio", 0.0)
        if isinstance(ratio, bool) or not isinstance(ratio, (int, float)) or not math.isfinite(ratio):
            raise Unusable(f"{here}.ratio is a finite number: degrees or mm per unit of the sweep value.")
        if "at" in motion:
            _motion_table(motion["at"], here)
        if motion.get("body") in moved:
            raise Unusable(f"{here}: {motion.get('body')!r} has a motion already; give each body one.")
        moved.append(motion.get("body"))
    return moved


def _motion_amount(motion: dict, value: float, where: str) -> float:
    if "ratio" in motion:
        return float(motion["ratio"]) * value
    points = _motion_table(motion["at"], where)
    if not points[0][0] <= value <= points[-1][0]:
        raise Unusable(f"{where}.at covers {points[0][0]:g}..{points[-1][0]:g}; the sweep reaches {value:g}.")
    for (a0, b0), (a1, b1) in zip(points, points[1:]):
        if a0 <= value <= a1:
            return b0 + (b1 - b0) * (value - a0) / (a1 - a0)
    return points[-1][1]


def _sweep_moves(sweep: dict, value: float, where: str) -> dict:
    """Each moving body's matrix at one sweep value: the sweep's one move, or each motion's share of it."""
    if "motions" not in sweep:
        move = _sweep_matrix(sweep, value, where)
        return {body: move for body in (sweep.get("bodies") or [sweep["body"]])}
    moves = {}
    for index, motion in enumerate(sweep["motions"]):
        here = f"{where}.motions[{index}]"
        moves[motion["body"]] = _sweep_matrix(motion, _motion_amount(motion, value, here), here)
    return moves


def _sweep_unit(sweep: dict) -> str:
    """The unit after a state's sweep value: none for a coupled sweep, whose value drives each motion by its ratio."""
    return "" if "motions" in sweep else (" deg" if "axis" in sweep else " mm")


def _placed_points(mesh, matrix):
    np, _ = _lazy_imports()
    return np.asarray(mesh.vertices) @ matrix[:3, :3].T + matrix[:3, 3]


def _floating(meshes: dict, matrices: dict | None, pose: dict, poses: dict, clashes: list, gaps: list, clearance: float) -> list[str]:
    """The bodies of one pose state that no chain of contacts within the clearance joins to the ground: drawn in the
    air. A body the pose places or sweeps is held, and free lists bodies that may float. The ground is the lowest point
    of the bodies left where the model draws them, so a held body swung below the table does not lower it."""
    np, _ = _lazy_imports()
    low = {name: float(_placed_points(mesh, np.eye(4) if matrices is None else matrices[name])[:, 2].min()) for name, mesh in meshes.items()}
    held = set(pose.get("place", {})) | set(_sweep_bodies(pose["sweep"], "sweep") if pose.get("sweep") else []) | set(poses.get("free", []))
    ground = min((z for name, z in low.items() if name not in held), default=min(low.values()))
    links: dict[str, set] = {name: set() for name in meshes}
    reach = max(clearance, FLOAT_GAP_MM) + CONTACT_SLACK_MM
    joined = [c["pair"] for c in clashes] + [g["pair"] for g in gaps if g["min_gap_mm"] is not None and g["min_gap_mm"] <= reach] + list(poses.get("ignore", []))
    for a, b in joined:
        links[a].add(b)
        links[b].add(a)
    todo = [name for name in meshes if low[name] <= ground + reach]
    seen = set(todo)
    while todo:
        for other in links[todo.pop()] - seen:
            seen.add(other)
            todo.append(other)
    return [name for name in meshes if name not in seen and name not in held]


def _print_floating(results: list, clearance: float) -> int:
    found: dict[tuple, list] = {}
    for result in results:
        for name in result.get("floating", []):
            found.setdefault((name, result["pose"]), []).append(result["state"])
    for (name, pose), states in found.items():
        where = f"in {len(states)} states of {pose!r}, first at [{states[0]}]" if len(states) > 1 else f"at [{states[0]}]"
        print(f"  FLOATING {name} {where}: no chain of bodies within {max(clearance, FLOAT_GAP_MM):g} mm joins it to the ground; seat it, or list it in poses.json free if a hand or a part not drawn holds it")
    return len(found)


def _check_verdict(clash_count: int, floating: int) -> int:
    if not clash_count and not floating:
        print("  PASS: no overlap in any state")
        return 0
    print("  FAIL: " + ", ".join([f"{clash_count} overlaps"] * bool(clash_count) + [f"{floating} floating"] * bool(floating)))
    return 1


def _void_lines(listed: list) -> str:
    """A line under a body for each sealed void: a slicer cannot leave it empty."""
    voids = [s for s in listed if isinstance(s.get("volume_mm3"), (int, float)) and s["volume_mm3"] < 0]
    return "".join(f"\n    SEALED void of {-s['volume_mm3']:g} mm3 at {_fmt_box(s['min_mm'], s['max_mm'])}: it prints as infill; open it to the outside if it must stay empty" for s in voids[:2])


# The first layer is squashed about 0.2 mm wider than drawn: a hole that opens on the bed with the same outline at
# these two heights has no chamfer, and comes out that much smaller at its mouth.
FIRST_LAYER_MM = (0.1, 0.5)
FIRST_LAYER_MAX_D = 20.0


def _first_layer(meshes: dict, bed_z: float) -> list[str]:
    problems = []
    for name, mesh in meshes.items():
        if not mesh.is_volume or abs(float(mesh.bounds[0][2]) - bed_z) > 0.05:
            continue
        low, high = ([_hole_facts(ring) for region in _section_regions(mesh, "z", bed_z + dz) for ring in region.interiors] for dz in FIRST_LAYER_MM)
        for hole in low:
            if hole.get("d") is None or hole["d"] > FIRST_LAYER_MAX_D:
                continue
            if any(other.get("d") is not None and abs(other["d"] - hole["d"]) <= 0.02 and math.dist(other["centre"], hole["centre"]) <= 0.02 for other in high):
                at = f"({hole['centre'][0]:.1f}, {hole['centre'][1]:.1f})"
                problems.append(f"{name}: first layer: hole d{hole['d']:.2f} at {at} opens on the bed with no chamfer, so the squashed first layer closes it by about 0.2 mm; chamfer its bed edge 0.4 mm, or widen its first 0.3 mm by 0.4 mm")
    return problems


def _captive(solids: dict) -> list[str]:
    """Bodies laid out inside another's outline: they come off the bed captive, printed in place."""
    if len(solids) < 2:
        return []
    shapes = {name: _to_manifold(name, mesh) for name, mesh in solids.items()}
    found = []
    for outer, inner in itertools.permutations(shapes, 2):
        volume = shapes[inner].volume()
        if volume > 0 and (shapes[outer].hull() ^ shapes[inner]).volume() >= 0.99 * volume:
            found.append(f"{inner} lies inside {outer}'s outline on the bed: it prints in place, captive; confirm it is meant, or lay it beside")
    return found


def _print_end(out: dict, problems: list) -> None:
    for line in out.get("captive", []):
        print(f"  CAPTIVE {line}")
    print("  PASS: prints without supports on this layout" if not problems else f"  FAIL: {len(problems)} problems")


# A located change smaller than this is the float noise of two renders of the same surface.
DIFF_MIN_MM3 = 0.5
DIFF_PARTS = 2


def _body_solid(version: Path, name: str):
    _, trimesh = _lazy_imports()
    info = (_read_json(version / "report.json") or {}).get("bodies", {}).get(name, {})
    if "error" in info or "file" not in info or not (version / info["file"]).is_file():
        return None
    try:
        return _to_manifold(name, trimesh.load(version / info["file"], force="mesh", process=True))
    except Unusable:
        return None


def _located_parts(solid) -> list:
    parts = _largest_pieces(solid, DIFF_PARTS)
    # Letters that moved leave slivers, each too small to name: then the box around all of them.
    named = [part for part in parts if part[0] >= DIFF_MIN_MM3] or [(solid.volume(), solid.bounding_box())]
    return [{"mm3": _r(volume, 1), "where": _fmt_box(box[:3], box[3:])} for volume, box in named if volume >= DIFF_MIN_MM3]


def _located(changes: dict, version: Path) -> dict:
    """The changes since the version before, with where each reshaped body gained and lost material."""
    if not changes:
        return changes
    previous = version.parent / changes["previous"]
    where = {}
    for name, what in changes["bodies"].items():
        unshaped = what in ("new", "gone", "unchanged", "rendered now", "failed now", "failed in both") or (what.startswith("moved") and "vol" not in what and "reshaped" not in what)
        if unshaped or name.startswith("print/"):
            continue
        before, after = _solid_pair(previous, version, name, what)
        if before is None or after is None:
            continue
        added, removed = _located_parts(after - before), _located_parts(before - after)
        if added or removed:
            where[name] = {"added": added, "removed": removed}
    return {**changes, "where": where} if where else changes


def _print_since(changes: dict) -> None:
    print(f"  since {changes['previous']}: " + "; ".join(f"{name} {what}" for name, what in changes["bodies"].items()))
    _print_design_changes(changes)
    for name, parts in changes.get("where", {}).items():
        print(f"    {name} changed at: " + "; ".join(f"{sign}{p['mm3']:g} mm3 at {p['where']}" for sign, side in (("+", "added"), ("-", "removed")) for p in parts[side]))


def cmd_diff(args) -> int:
    version = _version_dir(Path(args.path))
    design = version.parent
    if args.against:
        previous = design / args.against
        if not (previous / "report.json").is_file():
            raise Unusable(f"{design.name} has no rendered {args.against}.")
    else:
        older = [p for p in _numbered_versions(design) if re.fullmatch(r"v\d+", version.name) and int(p.name[1:]) < int(version.name[1:])]
        if not older:
            raise Unusable(f"{version.name} is the first version: there is nothing before it to compare.")
        previous = older[-1]
    changes = _located(_render_changes(version, _load_report(version), previous), version)
    print(f"{version.name} against {previous.name}:")
    _print_since(changes)
    return 0


FIT_SEARCH_MM = 5.0
FIT_STEP_MM = 0.1
FIT_OVERLAP_MM3 = 1e-3
LOOSE_MARGIN_MM = 0.1


def _travel(moving, fixed, direction) -> float | None:
    """How far *moving* slides along *direction* before it cuts into *fixed*, to 0.005 mm; None past the search."""

    def hits(distance: float) -> bool:
        return (moving.translate([d * distance for d in direction]) ^ fixed).volume() > FIT_OVERLAP_MM3

    previous = 0.0
    for step in range(1, int(round(FIT_SEARCH_MM / FIT_STEP_MM)) + 1):
        distance = step * FIT_STEP_MM
        if hits(distance):
            low, high = previous, distance
            while high - low > 0.005:
                middle = (low + high) / 2
                low, high = (low, middle) if hits(middle) else (middle, high)
            return high
        previous = distance
    return None


def cmd_fit(args) -> int:
    version = _version_dir(Path(args.path))
    names = [n.strip() for n in args.pair.split(",")]
    meshes = _placed_meshes(version, args)
    if len(names) != 2 or any(n not in meshes for n in names) or names[0] == names[1]:
        raise Unusable(f"--pair names two bodies, the moving one first, like lid,box; bodies are {list(meshes)}.")
    moving, fixed = (_to_manifold(n, meshes[n]) for n in names)
    if (moving ^ fixed).volume() > FIT_OVERLAP_MM3:
        raise Unusable(f"{names[0]} and {names[1]} overlap where they sit; run check first.")
    limit = 2 * args.clearance + LOOSE_MARGIN_MM
    print(f"{_label(version)}: how far {names[0]} moves in {names[1]}, each way along each axis (clearance {args.clearance:g} mm per side)")
    loose = []
    for axis in args.axes:
        unit = [0.0, 0.0, 0.0]
        unit["xyz".index(axis)] = 1.0
        minus, plus = _travel(moving, fixed, [-u for u in unit]), _travel(moving, fixed, unit)
        shown = [f"-{minus:.2f}" if minus is not None else f"-free past {FIT_SEARCH_MM:g}", f"+{plus:.2f}" if plus is not None else f"+free past {FIT_SEARCH_MM:g}"]
        play = minus + plus if minus is not None and plus is not None else None
        print(f"  {axis}: {' / '.join(shown)} mm" + (f", play {play:.2f} mm" if play is not None else ""))
        if play is not None and play > limit:
            loose.append(f"{axis} play {play:.2f} mm > {limit:.2f} mm (twice the {args.clearance:g} mm clearance plus {LOOSE_MARGIN_MM:g})")
    for line in loose:
        print(f"  LOOSE {names[0]} in {names[1]}: {line}: it rattles; close the gap, or add a rib or a detent")
    if not loose:
        print(f"  PASS: no play beyond twice the clearance plus {LOOSE_MARGIN_MM:g} mm")
    return 1 if loose else 0


STOP_STEPS = 120
# The overlap that marks first contact: a corner meeting a face overlaps by the square of the angle past contact, so
# the check's 0.01 mm3 would place the stop about 0.2 degrees late.
STOP_MM3 = 1e-4


def cmd_stop(args) -> int:
    version = _version_dir(Path(args.path))
    meshes = _load_meshes(version)
    bodies = list(meshes)
    poses = _read_poses(Path(args.poses).resolve(), bodies, version)
    match = [p for p in poses["poses"] if p["name"] == args.pose]
    if not match or not match[0].get("sweep"):
        raise Unusable(f"{args.poses} has no pose {args.pose!r} with a sweep; the stop finder follows one sweep.")
    pose = match[0]
    sweep = pose["sweep"]
    where = f"pose {pose['name']!r}"
    base = {b: _place(pose.get("place", {}).get(b, []), f"{where}.place.{b}") for b in bodies}
    shapes = {name: _to_manifold(name, mesh) for name, mesh in meshes.items()}
    moving = set(_sweep_bodies(sweep, f"{where}.sweep"))
    skip = {frozenset(p) for p in poses["ignore"]}
    pairs = [(a, b) for a, b in itertools.combinations(bodies, 2) if (a in moving) != (b in moving) and frozenset((a, b)) not in skip]
    tolerance = float(poses["tolerance_mm3"])

    def contact(value: float, least: float = tolerance):
        moves = _sweep_moves(sweep, value, f"{where}.sweep")
        placed = {name: shapes[name].transform(((moves[name] @ base[name]) if name in moves else base[name])[:3, :4]) for name in bodies}
        return next(((a, b) for a, b in pairs if (placed[a] ^ placed[b]).volume() > least), None)

    start, stop = float(sweep["from"]), float(sweep["to"])
    unit = _sweep_unit(sweep)
    print(f"{_label(version)}: {pose['name']!r} swept from {start:g} to {stop:g}{unit}, looking for the first contact")
    touching = contact(start)
    if touching:
        print(f"  {touching[0]} / {touching[1]} overlap already at {start:g}{unit}: run check on this pose first")
        return 1
    # Bodies that touch at the start, as a lid on its hinge does, may overlap by float noise: then the check's tolerance.
    least = tolerance if contact(start, min(tolerance, STOP_MM3)) else min(tolerance, STOP_MM3)
    previous = start
    for step in range(1, args.steps + 1):
        value = start + (stop - start) * step / args.steps
        hit = contact(value, least)
        if hit:
            low, high = previous, value
            while abs(high - low) > 0.01:
                middle = (low + high) / 2
                low, high = (low, middle) if contact(middle, least) else (middle, high)
            print(f"  first contact at {high:.2f}{unit}: {hit[0]} / {hit[1]}; the joint stops there, {abs(high - start):.2f}{unit} from {start:g}")
            return 0
        previous = value
    print(f"  no contact from {start:g} to {stop:g}{unit}: nothing stops the joint in this range; the stop is past it, or there is none")
    return 0


# fdm.md's hardware table: size -> clearance (ISO 273 medium), model at, nut across flats (ISO 4032), nut trap across
# flats, nut height, socket head diameter and height (ISO 4762), insert hole. test_cad_modeling.py pins it to the page.
HARDWARE = {
    "M2": (2.4, 2.6, 4.0, 4.3, 1.6, 3.8, 2.0, 3.2),
    "M2.5": (2.9, 3.1, 5.0, 5.3, 2.0, 4.5, 2.5, 3.6),
    "M3": (3.4, 3.6, 5.5, 5.8, 2.4, 5.5, 3.0, 4.0),
    "M4": (4.5, 4.7, 7.0, 7.3, 3.2, 7.0, 4.0, 5.6),
    "M5": (5.5, 5.7, 8.0, 8.3, 4.7, 8.5, 5.0, 6.4),
}
BORE_MATCH_MM = 0.05
MAX_BORE_LEVELS = 40
# Shorter than this, a ring is a chamfer or a countersink's lip, not a hole hardware goes through.
BORE_MIN_LENGTH_MM = 1.0


def _slabs(values) -> list[tuple[float, float]]:
    """The slabs between the distinct heights of a body's corners: its outline is the same through each one."""
    levels = sorted({round(float(v), 2) for v in values})
    slabs = [(a, b) for a, b in zip(levels, levels[1:]) if b - a > 0.05]
    if len(slabs) > MAX_BORE_LEVELS:
        slabs = [slabs[int(i * len(slabs) / MAX_BORE_LEVELS)] for i in range(MAX_BORE_LEVELS)]
    return slabs


def _bores(mesh) -> list[dict]:
    """The round holes and hexagons of one body, each merged across the planes it runs through, per axis."""
    np, _ = _lazy_imports()
    vertices = np.asarray(mesh.vertices)
    bores: list[dict] = []
    for k, axis in enumerate("xyz"):
        for low, high in _slabs(vertices[:, k]):
            for region in _section_regions(mesh, axis, (low + high) / 2):
                for ring in region.interiors:
                    facts = _hole_facts(ring)
                    sides = facts.get("sides")
                    # Round holes, many-sided ones, and hexagons (nut traps); a square or a five-sided draft circle is neither.
                    if facts["kind"] not in ("round", "polygon") or (sides is not None and sides < 7 and sides != 6):
                        continue
                    hexagon = sides == 6
                    size = facts["flats"] if hexagon else facts["d"]
                    same = next((b for b in bores if b["axis"] == axis and b["hex"] == hexagon and abs(b["size"] - size) <= BORE_MATCH_MM and math.dist(b["centre"], facts["centre"]) <= BORE_MATCH_MM), None)
                    if same:
                        same["from"], same["to"] = min(same["from"], low), max(same["to"], high)
                    else:
                        bores.append({"axis": axis, "hex": hexagon, "size": size, "centre": facts["centre"], "from": low, "to": high})
    return bores


def _bore_text(name: str, bore: dict) -> str:
    kind = f"hexagon {bore['size']:.2f} across flats" if bore["hex"] else f"d{bore['size']:.2f}"
    return f"{name} {kind} along {bore['axis']} at ({bore['centre'][0]:.1f}, {bore['centre'][1]:.1f})"


def _bore_problems(name: str, bore: dict) -> list[str]:
    """What fdm.md's table says of a bore the size of bare hardware: a screw's nominal size, its unmodelled clearance, a bare nut."""
    found = []
    if bore["to"] - bore["from"] < BORE_MIN_LENGTH_MM:
        return found
    # An M3 insert's 4.0 hole is the bare M4 size too: a hole the table names is not called bare.
    inserts = [row[-1] for row in HARDWARE.values()]
    for size, (clear, model_at, nut, trap, *_rest, insert) in HARDWARE.items():
        nominal = float(size[1:])
        if not bore["hex"] and any(abs(bore["size"] - hole) <= BORE_MATCH_MM for hole in inserts):
            continue
        if bore["hex"]:
            if abs(bore["size"] - nut) <= BORE_MATCH_MM:
                found.append(f"{_bore_text(name, bore)} is the bare {size} nut: it will not go in; fdm.md models the trap at {trap:g} across flats")
        elif abs(bore["size"] - nominal) <= BORE_MATCH_MM:
            found.append(f"{_bore_text(name, bore)} is the bare {size} size: a screw binds; fdm.md: clearance {clear:g} (model {model_at:g}), insert {insert:g}, cut thread about {0.9 * nominal:.1f}")
        elif abs(bore["size"] - clear) <= BORE_MATCH_MM and clear != model_at:
            found.append(f"{_bore_text(name, bore)} is {size}'s clearance as drawn: it prints about {clear - 0.2:.1f}; fdm.md models it at {model_at:g}")
    return found


def cmd_bores(args) -> int:
    version = _version_dir(Path(args.path))
    meshes = _load_meshes(version)
    wanted = [b.strip() for b in args.bodies.split(",")] if args.bodies else list(meshes)
    missing = [b for b in wanted if b not in meshes]
    if missing:
        raise Unusable(f"no body {missing}; bodies are {list(meshes)}.")
    found = {name: _bores(meshes[name]) for name in wanted}
    out = {"version": _label(version), "bodies": {name: [{**b, "size": _r(b["size"], 3), "from": _r(b["from"], 2), "to": _r(b["to"], 2)} for b in bores] for name, bores in found.items()}}
    problems = [p for name, bores in found.items() for b in bores for p in _bore_problems(name, b)]
    for (a, bores_a), (b, bores_b) in itertools.combinations(found.items(), 2):
        for one in bores_a:
            for two in bores_b:
                if one["axis"] != two["axis"] or one["hex"] or two["hex"]:
                    continue
                # Two holes on one line through two bodies are there for one pin or screw, however far apart.
                off = math.dist(one["centre"], two["centre"])
                if BORE_MATCH_MM < off <= max(one["size"], two["size"]) / 2:
                    problems.append(f"{_bore_text(a, one)} and {_bore_text(b, two)} are {off:.2f} mm off one axis: a pin or a screw through both binds")
    out["problems"] = problems
    _write_json(version / "bores.json", out)
    print(f"{_label(version)}: round holes and hexagons, each followed through every plane it crosses")
    for name, bores in found.items():
        listed = ", ".join(f"{_bore_text('', b).strip()} for {b['to'] - b['from']:.1f} mm" for b in bores[:6])
        more = f", and {len(bores) - 6} more in bores.json" if len(bores) > 6 else ""
        print(f"  {name}: {len(bores)} bore(s)" + (f": {listed}{more}" if bores else ""))
    for problem in problems:
        print(f"  BORE {problem}")
    print("  PASS: no bore is bare hardware's size, and the bores across bodies line up" if not problems else f"  FAIL: {len(problems)} bore problems")
    return 1 if problems else 0


BELT_CLOSE_MM = 0.1


def _pulley(text: str) -> tuple[float, float, float]:
    try:
        x, y, d = (float(v) for v in text.split(","))
    except ValueError:
        raise Unusable(f"--pulley {text!r}: write x,y,d with d the pitch diameter in mm, like 0,0,12.73.") from None
    if not all(math.isfinite(v) for v in (x, y, d)) or d <= 0:
        raise Unusable(f"--pulley {text!r}: finite numbers and a positive pitch diameter.")
    return x, y, d


def _belt_length(pulleys: list) -> float:
    """The pitch length of a belt wrapped outside every pulley, in loop order: the straight runs and the arcs."""
    if len(pulleys) > 2 and sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pulleys, pulleys[1:] + pulleys[:1])) < 0:
        pulleys = pulleys[::-1]
    count = len(pulleys)
    runs, normals = 0.0, []
    for i in range(count):
        (xa, ya, da), (xb, yb, db) = pulleys[i], pulleys[(i + 1) % count]
        distance = math.hypot(xb - xa, yb - ya)
        if distance <= abs(da - db) / 2:
            raise Unusable(f"pulleys {i + 1} and {(i + 1) % count + 1} overlap: no straight run joins them.")
        runs += math.sqrt(distance**2 - ((da - db) / 2) ** 2)
        # The run's outward normal: the belt touches each pulley at centre + r x normal.
        normals.append(math.atan2(yb - ya, xb - xa) - math.acos((da - db) / 2 / distance))
    if count == 2:
        (xa, ya, da), (xb, yb, db) = pulleys
        tilt = math.asin((da - db) / 2 / math.hypot(xb - xa, yb - ya))
        return runs + da / 2 * (math.pi + 2 * tilt) + db / 2 * (math.pi - 2 * tilt)
    wraps = [(normals[i] - normals[i - 1]) % (2 * math.pi) for i in range(count)]
    # Wrapped outside every pulley, the belt turns once round: a pulley inside the loop bends it back and adds a turn.
    if abs(sum(wraps) - 2 * math.pi) > 1e-6:
        raise Unusable("a pulley sits inside the loop: an idler on the belt's back is not modelled; list the pulleys the belt wraps, in order round the loop.")
    return runs + sum(pulleys[i][2] / 2 * wraps[i] for i in range(count))


def cmd_belt(args) -> int:
    pulleys = [_pulley(text) for text in args.pulley]
    if len(pulleys) < 2:
        raise Unusable("a belt wraps at least two pulleys: give --pulley x,y,d for each, in order round the loop.")
    if args.pitch <= 0:
        raise Unusable("--pitch is the belt's tooth pitch (GT2: 2) or the chain's pitch, in mm.")
    length = _belt_length(pulleys)
    teeth = length / args.pitch
    step = 2 if args.even else 1
    below, above = math.floor(teeth / step) * step, math.ceil(teeth / step) * step
    closest = min((below, above), key=lambda n: abs(n - teeth))
    print(f"loop over {len(pulleys)} pulleys: {length:.2f} mm, {teeth:.2f} {'links' if args.even else 'teeth'} of {args.pitch:g} mm")
    if len(pulleys) == 2:
        (xa, ya, da), (xb, yb, db) = pulleys
        for n in sorted({below, above}):
            if n * args.pitch <= math.pi * (da + db) / 2 + abs(da - db) / 2:
                continue
            low, high = abs(da - db) / 2 + 1e-6, 10 * n * args.pitch
            for _ in range(80):
                middle = (low + high) / 2
                low, high = (middle, high) if _belt_length([(0, 0, da), (middle, 0, db)]) < n * args.pitch else (low, middle)
            print(f"  a {n * args.pitch:g} mm loop ({n}): centres {high:.2f} mm apart (now {math.hypot(xb - xa, yb - ya):.2f})")
    elif abs(closest * args.pitch - length) > BELT_CLOSE_MM:
        print(f"  {below * args.pitch:g} mm ({below}) is {length - below * args.pitch:.2f} mm shorter; {above * args.pitch:g} mm ({above}) is {above * args.pitch - length:.2f} mm longer: move a pulley or an idler to take it up")
    if abs(closest * args.pitch - length) <= BELT_CLOSE_MM:
        print(f"  PASS: the loop closes on {closest * args.pitch:g} mm ({closest}{' links, even' if args.even else ' teeth'}), within {BELT_CLOSE_MM:g} mm")
        return 0
    print(f"  FAIL: no whole {'even number of links' if args.even else 'number of teeth'} fits: {abs(closest * args.pitch - length):.2f} mm off the nearest")
    return 1


# ---------------------------------------------------------------- parts the tool writes: hardware cuts, fit coupons, robustness, the ledger

HARDWARE_KINDS = ("clearance", "tap", "insert", "nut-trap", "counterbore")
HOLE_FN = 48
# A coupon's floor under its deepest feature, and the plastic around each variant (fdm.md's fit-test coupon).
COUPON_FLOOR_MM = 1.5
COUPON_MARGIN_MM = 4.0
COUPON_MARK = "// cadkit.py coupon:"
# The bed-edge chamfer of a hole that opens on the bed: the first-layer check's fix.
BED_CHAMFER_MM = 0.4
ROBUST_MAX_PARAMS = 12
LEDGER_ATTEMPTS = 3
# Print problems a stated reason may keep: the printer copes, or a support or a drill does. The rest are physical.
JUDGEMENT_KINDS = {"overhang": "overhang steeper", "ledge": "flat ledge", "bridge": "bridge spans", "wall": "samples thinner", "first layer": ": first layer:", "slicer": "slicer says:", "layers": "across the layers"}


def _hardware_row(size: str) -> dict:
    key = size.strip().upper()
    if key not in HARDWARE:
        raise Unusable(f"--hardware {size!r}: fdm.md's table has {', '.join(HARDWARE)}.")
    clear, model_at, nut, trap, nut_h, head_d, head_h, insert = HARDWARE[key]
    return {"size": key, "nominal": float(key[1:]), "clear": clear, "model_at": model_at, "nut": nut, "trap": trap, "nut_h": nut_h, "head_d": head_d, "head_h": head_h, "insert": insert}


def _hardware_parts(row: dict, kind: str, delta: float = 0.0) -> list[dict]:
    """One hardware hole as cuts from its entry: a round hole (its d across the flats) or a hexagon (across flats), each
    with its length, None for the module's depth. *delta* widens the fit a coupon varies."""
    clearance = {"shape": "round", "size": row["model_at"] + delta, "length": None, "note": f"clearance {row['clear']:g} + 0.2"}
    if kind == "clearance":
        return [clearance]
    if kind == "tap":
        return [{"shape": "round", "size": round(0.9 * row["nominal"], 1) + delta, "length": None, "note": f"0.9 x {row['nominal']:g}, the screw cuts its thread"}]
    if kind == "insert":
        return [{"shape": "round", "size": row["insert"] + delta, "length": None, "note": "heat-set insert; make depth its length + 1"}]
    if kind == "nut-trap":
        trap = {"shape": "hex", "size": row["trap"] + delta, "length": _r(row["nut_h"] + 0.3, 2), "note": f"nut {row['nut']:g} across flats + 0.3, {row['nut_h']:g} tall + 0.3"}
        return [trap, {**clearance, "size": row["model_at"]}]
    head = {"shape": "round", "size": _r(row["head_d"] + 0.6 + delta, 3), "length": _r(row["head_h"] + 0.3, 2), "note": f"head {row['head_d']:g} + 0.6, {row['head_h']:g} tall + 0.3"}
    return [head, clearance]


def _cut_d(part: dict) -> float:
    """The d OpenSCAD draws: a polygon's corners sit on its circle, so a round hole is widened to keep its flats."""
    return part["size"] / math.cos(math.radians(30)) if part["shape"] == "hex" else part["size"] / math.cos(math.pi / HOLE_FN)


def _extent(part: dict, axis: str) -> tuple[float, float, float]:
    """How far a cut reaches below, above and to each side of its axis: a teardrop's point and a flat-topped hexagon."""
    d = _cut_d(part)
    if part["shape"] == "hex":
        return (part["size"] / 2, part["size"] / 2, d / 2) if axis == "x" else (d / 2, d / 2, d / 2)
    return (d / 2, d / 2 * math.sqrt(2), d / 2) if axis == "x" else (d / 2, d / 2, d / 2)


def _profile(part: dict, axis: str) -> str:
    d = _cut_d(part)
    if part["shape"] == "hex":
        # Along the bed a hexagon lies with a flat on top: a short bridge, where a corner would be a 60 degree roof.
        return f"{'rotate(30) ' if axis == 'x' else ''}circle(d = {d:.3f}, $fn = 6)"
    if axis == "z":
        return f"circle(d = {d:.3f}, $fn = {HOLE_FN})"
    # rotate([0, 90, 0]) turns 2D -x to +z: the teardrop's point is on top, its sides 45 degrees.
    r, s = d / 2, d / 2 / math.sqrt(2)
    return f"union() {{ circle(d = {d:.3f}, $fn = {HOLE_FN}); polygon([[{-r * math.sqrt(2):.3f}, 0], [{-s:.3f}, {s:.3f}], [{-s:.3f}, {-s:.3f}]]); }}"


def _hardware_module(name: str, parts: list[dict], axis: str, depth: float) -> str:
    lines = []
    for part in parts:
        length = "depth" if part["length"] is None else f"{part['length']:g}"
        lines.append(f"translate([0, 0, -{length}]) linear_extrude({length} + 0.01) {_profile(part, axis)};")
    if axis == "x":
        return f"module {name}(depth = {depth:g}) rotate([0, 90, 0]) {{\n" + "".join(f"  {line}\n" for line in lines) + "}"
    return f"module {name}(depth = {depth:g}) {{\n" + "".join(f"  {line}\n" for line in lines) + "}"


def _part_text(part: dict) -> str:
    size = f"hexagon {part['size']:g} across flats" if part["shape"] == "hex" else f"d{part['size']:g} (drawn {_cut_d(part):.3f} at $fn = {HOLE_FN})"
    return size + ("" if part["length"] is None else f", {part['length']:g} deep") + f": {part['note']}"


def cmd_hardware(args) -> int:
    row = _hardware_row(args.size)
    if not (math.isfinite(args.depth) and args.depth > 0):
        raise Unusable("--depth is the hole's length from its entry, in mm, more than 0.")
    name = args.name or f"{row['size'].lower().replace('.', '_')}_{args.kind.replace('-', '_')}"
    if not IDENTIFIER.match(name):
        raise Unusable(f"--name {name!r}: an OpenSCAD module name, letters, digits and _.")
    parts = _hardware_parts(row, args.kind)
    runs = "runs down -z" if args.axis == "z" else "runs along -x, round holes as teardrops point up and hexagons flat on top, so they print without support"
    print(f"// cadkit.py hardware {row['size']} --kind {args.kind} --axis {args.axis}: fdm.md's {row['size']} row")
    for part in parts:
        print(f"// {_part_text(part)}")
    print(f"// The cut enters at the origin and {runs}; subtract it there: difference() {{ body(); translate([x, y, z]) {name}(); }}")
    print(_hardware_module(name, parts, args.axis, args.depth))
    return 0


def _coupon_source(what: str, variants: list[tuple[str, list[dict]]], axis: str, through: bool, depth: float | None, peg: float | None) -> str:
    """fdm.md's fit-test coupon: the three variants side by side, 1, 2 and 3 notches beside them, in the part's orientation."""
    below = max(_extent(p, axis)[0] for _, parts in variants for p in parts)
    above = max(_extent(p, axis)[1] for _, parts in variants for p in parts)
    side = max(_extent(p, axis)[2] for _, parts in variants for p in parts)
    pitch = _r(2 * side + COUPON_MARGIN_MM, 2)
    blind = max([p["length"] for _, parts in variants for p in parts if p["length"] is not None] + ([depth] if not through and depth else [0.0]))
    thick = _r(max(3.0, peg or 0.0, blind + COUPON_FLOOR_MM), 2)
    # Upright cuts go down through a plate; cuts along the bed run through a block, at a floor's height.
    centre_z = _r(COUPON_FLOOR_MM + below, 3)
    # Along the bed the notches cut the top edge, so the block keeps a floor's plastic between them and the point.
    size = [3 * pitch, _r(2 * side + 2 * COUPON_MARGIN_MM, 2), thick] if axis == "z" else [3 * pitch, thick, _r(centre_z + above + COUPON_FLOOR_MM + 1, 2)]
    labels = ", ".join(f"{index + 1} notch{'es' * bool(index)}: {label}" for index, (label, _) in enumerate(variants))
    out = [f"{COUPON_MARK} {what}; {labels}", "// Print it in the part's orientation, material and settings; use the variant that fit.", 'part = "all";', 'layout = "assembled";']
    out.append('BODIES = ["coupon", "peg"];' if peg else 'BODIES = ["coupon"];')
    reach = f"{size[2] if axis == 'z' else size[1]:g} + 0.01" if through else f"{depth:g}"
    for index, (_, parts) in enumerate(variants):
        out.append(_hardware_module(f"variant_{index + 1}", parts, axis, 0).replace("(depth = 0)", "(depth)"))
    out.append("module coupon() difference() {")
    out.append(f"  cube([{size[0]:g}, {size[1]:g}, {size[2]:g}]);")
    for index, (_, parts) in enumerate(variants):
        x = _r(pitch / 2 + index * pitch, 3)
        if axis == "z":
            out.append(f"  translate([{x:g}, {size[1] / 2:g}, {size[2]:g}]) variant_{index + 1}({reach});")
            if through:
                d = _cut_d(parts[-1])
                out.append(f"  translate([{x:g}, {size[1] / 2:g}, -0.01]) cylinder(d1 = {d + 2 * BED_CHAMFER_MM:.3f}, d2 = {d:.3f}, h = {BED_CHAMFER_MM + 0.01:g}, $fn = {HOLE_FN});  // the first layer")
        else:
            out.append(f"  translate([{x:g}, {size[1]:g}, {centre_z:g}]) rotate([0, 0, 90]) variant_{index + 1}({reach});")
        for notch in range(index + 1):
            left = _r(x - index + 2 * notch - 0.5, 3)
            if axis == "z":
                out.append(f"  translate([{left:g}, -0.01, -0.01]) cube([1, 1.01, {size[2] + 0.02:g}]);")
            else:
                out.append(f"  translate([{left:g}, -0.01, {size[2] - 1:g}]) cube([1, {size[1] + 0.02:g}, 1.01]);")
    out.append("}")
    out.append('if (part == "coupon" || part == "all") coupon();')
    if peg:
        out.append(f'if (part == "peg" || part == "all") translate([{size[0] + 3 + peg / 2:g}, {peg / 2 + 1:g}, 0]) cylinder(d = {peg:g}, h = {size[2 if axis == "z" else 1] + 5:g}, $fn = {HOLE_FN});')
    return "\n".join(out) + "\n"


def cmd_coupon(args) -> int:
    target = Path(args.model).resolve()
    if target.suffix != ".scad":
        raise Unusable(f"{target.name}: the coupon is OpenSCAD; name it like coupon.scad.")
    if target.exists() and not target.read_text(errors="replace").startswith(COUPON_MARK):
        raise Unusable(f"{target} exists and is not a coupon cadkit wrote; name another file.")
    if (args.hardware is None) == (args.peg is None):
        raise Unusable("give --hardware M3 with --kind, or --peg D with --gap, one of them.")
    step = args.step if args.step is not None else (0.2 if args.hardware else 0.1)
    if not (math.isfinite(step) and 0 < step <= 1):
        raise Unusable("--step is the change between variants, more than 0 and at most 1 mm.")
    if args.hardware:
        row = _hardware_row(args.hardware)
        kind = args.kind
        if kind == "insert" and not (math.isfinite(args.depth) and args.depth > 0):
            raise Unusable("--depth is the insert hole's depth: the insert's length + 1 mm.")
        variants = []
        for delta in (-step, 0.0, step):
            parts = _hardware_parts(row, kind, delta)
            size = f"hexagon {parts[0]['size']:g} across flats" if parts[0]["shape"] == "hex" else f"d{parts[0]['size']:g}"
            variants.append((f"{size} ({f'{delta:+g}' if delta else 'the table'})", parts))
        what, through, peg = f"{row['size']} {kind}", kind != "insert", None
    else:
        if not (math.isfinite(args.peg) and args.peg > 0 and math.isfinite(args.gap) and args.gap >= 0):
            raise Unusable("--peg is the peg's d and --gap the gap per side, in mm: a positive d, a gap of 0 or more.")
        if args.gap - step < 0:
            raise Unusable(f"--gap {args.gap:g} less {step:g} is below 0; the tightest variant would be a press past the peg.")
        variants = []
        for delta in (-step, 0.0, step):
            gap = _r(args.gap + delta, 3)
            variants.append((f"gap {gap:g}, hole d{args.peg + 2 * gap:g}", [{"shape": "round", "size": _r(args.peg + 2 * gap, 3), "length": None, "note": f"peg d{args.peg:g} + 2 x {gap:g}"}]))
        what, through, peg = f"peg d{args.peg:g} at {args.gap:g} per side", True, args.peg
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(_coupon_source(what, variants, args.axis, through, args.depth if not through else None, peg))
    print(f"coupon: {what}, {len(variants)} variants -> {target}")
    for index, (label, _) in enumerate(variants):
        print(f"  {index + 1} notch{'es' if index else '  '} {label}")
    render = _parser().parse_args(["render", str(target), f"--design={Path(args.design).resolve()}", "--print-layout"])
    return render.run(render)


def _robust_values(text: str, percent: float) -> list[str]:
    """The two values a parameter is tried at: percent either side, a whole number by 1 or more."""
    if re.fullmatch(r"-?\d+", text):
        value = int(text)
        step = max(1, round(abs(value) * percent / 100))
        return [str(value - step), str(value + step)]
    value = float(text)
    return [f"{value * (1 - percent / 100):.4g}", f"{value * (1 + percent / 100):.4g}"]


def _numeric_params(source_path: Path) -> dict[str, str]:
    """The model's sizes: each top-level name set to a plain number, as the report's parameters line lists them."""
    lines = _model_lines(source_path.read_text(errors="replace"), source_path.suffix == ".py", source_path.name)
    return {name: text.strip() for name, text in lines.items() if re.fullmatch(r"-?\d+(\.\d+)?", text.strip()) and float(text) != 0}


def _robust_breaks(facts: dict, nominal: dict) -> list[str]:
    found = [f"{body}: render error: {error[:100]}" for body, error in facts["errors"].items()]
    found += [f"{body}: not a closed solid" for body in facts["open"]]
    found += [f"{body}: {count} shells (was {nominal['shells'][body]})" for body, count in facts["shells"].items() if body in nominal["shells"] and count != nominal["shells"][body]]
    return found + [f"CLASH {clash}" for clash in facts["clashes"][:2]]


def cmd_robust(args) -> int:
    _, trimesh = _lazy_imports()
    source_path = Path(args.model).resolve()
    if not source_path.is_file():
        raise Unusable(f"{source_path} does not exist.")
    bodies = _bodies_of(source_path.read_text(errors="replace"), args.bodies, source_path.suffix == ".py")
    params = _numeric_params(source_path)
    set_by_define = {define.partition("=")[0].strip() for define in args.define}
    if args.params:
        chosen = [name.strip() for name in args.params.split(",") if name.strip()]
        missing = [name for name in chosen if name not in params]
        if missing:
            raise Unusable(f"--params {missing}: not a top-level number in {source_path.name}; its numbers are {sorted(params)}.")
        if set_by_define & set(chosen):
            raise Unusable(f"--params {sorted(set_by_define & set(chosen))}: -D sets them already; leave one out.")
        later = []
    else:
        free = [name for name in params if name not in set_by_define]
        chosen, later = free[:ROBUST_MAX_PARAMS], free[ROBUST_MAX_PARAMS:]
    if not chosen:
        raise Unusable(f"{source_path.name} sets no top-level size to a plain number other than 0; there is nothing to vary.")
    if not (0 < args.percent <= 50):
        raise Unusable("--percent is how far either side to try each value, more than 0 and at most 50.")
    poses_path = Path(args.poses).resolve() if args.poses else None
    exe = _engine(source_path, args.define)
    flags = _engine_flags(exe)
    root = Path(args.design).resolve() / "studies" / "robust"
    _clear(root)
    root.mkdir(parents=True)
    started = time.monotonic()

    def trial(folder_name: str, defines: list[str]) -> dict:
        folder = root / re.sub(r"[^A-Za-z0-9.+-]+", "_", folder_name)
        folder.mkdir()
        report = _render_bodies(exe, flags, source_path, folder, bodies, defines, args.timeout, None)
        _write_json(folder / "report.json", report)
        errors = {n: i["error"] for n, i in report["bodies"].items() if "error" in i}
        meshes = {n: trimesh.load(folder / i["file"], force="mesh") for n, i in report["bodies"].items() if "error" not in i}
        facts = {"errors": errors, "shells": {n: i.get("shells") for n, i in report["bodies"].items() if "error" not in i}, "open": [n for n, m in meshes.items() if not m.is_volume], "clashes": []}
        if not errors and not facts["open"] and len(meshes) > 1:
            poses = _read_poses(poses_path, list(meshes), (source_path, defines))
            for pose in poses["poses"]:
                for label, matrices in _pose_states(pose, list(meshes)):
                    clashes, _ = _overlaps(meshes, matrices, poses["ignore"], float(poses["tolerance_mm3"]), args.clearance)
                    facts["clashes"] += [f"{c['pair'][0]} / {c['pair'][1]} at [{label}]" for c in clashes]
        return facts

    nominal = trial("nominal", list(args.define))
    wrong = _robust_breaks(nominal, nominal)
    if wrong:
        raise Unusable(f"the model fails as written ({'; '.join(wrong[:3])}); run cycle and fix it before trying its sizes.")
    rows, fragile = [], []
    for name in chosen:
        tried = []
        for value in _robust_values(params[name], args.percent):
            breaks = _robust_breaks(trial(f"{name}={value}", [*args.define, f"{name}={value}"]), nominal)
            tried.append({"value": value, "breaks": breaks})
            fragile += [(name, value, line) for line in breaks]
        rows.append({"param": name, "nominal": params[name], "tried": tried})
    out = {"model": str(source_path), "percent": args.percent, "poses_file": args.poses, "seconds": _r(time.monotonic() - started, 1), "params": rows, "not_tried": later}
    _write_json(root / "robust.json", out)
    renders = 1 + 2 * len(rows)
    print(f"robust: {len(rows)} sizes at -{args.percent:g}% and +{args.percent:g}% (whole numbers by 1 or more), {renders} renders in {out['seconds']} s -> {root}")
    for row in rows:
        print(f"  {row['param']} = {row['nominal']}: " + "; ".join(f"{t['value']} {'ok' if not t['breaks'] else t['breaks'][0]}" for t in row["tried"]))
    for name, value, line in fragile:
        print(f"  FRAGILE {name} = {value}: {line}")
    if later:
        print(f"  not tried: {', '.join(later)} (past {ROBUST_MAX_PARAMS}; name them with --params)")
    if fragile:
        print(f"  FAIL: {len({(n, v) for n, v, _ in fragile})} of {2 * len(rows)} values break the model: a size that close to the drawn one should not; tie the feature to the sizes it depends on")
        return 1
    print(f"  PASS: every size renders, keeps its shells and clears every pose at -{args.percent:g}% and +{args.percent:g}%")
    return 0


def _problem_key(problem: str) -> str:
    """A print problem without its measures or its box, so the same defect matches across versions."""
    return re.sub(r"(?<![A-Za-z])-?\d+(?:\.\d+)?", "#", problem).split(" at x ")[0]


def _failures(version: Path) -> dict[str, str] | None:
    """The checks a version failed, key -> its line, as the ledger counts them; None when its check did not run."""
    check = _read_json(version / "check.json")
    if check is None:
        return None
    found = {f"CLASH {c['pair'][0]} / {c['pair'][1]}": "" for r in check.get("results", []) for c in r.get("clashes", [])}
    found |= {f"FLOATING {name}": "" for r in check.get("results", []) for name in r.get("floating", [])}
    found |= {f"SPEC FAIL {item}": "" for item in (_read_json(version / "spec.json") or {}).get("failed", [])}
    printed = _read_json(version / "print" / "print.json") or {}
    found |= {f"PROBLEM {_problem_key(p)}": f"PROBLEM {p}" for p in printed.get("problems", []) if p not in printed.get("waived", {})}
    return {key: line or key for key, line in found.items()}


def _ledger(design: Path) -> list[str]:
    """The failures the newest versions share, counted back from the newest: the third in a row means another way."""
    versions = _numbered_versions(design)
    if len(versions) < LEDGER_ATTEMPTS:
        return []
    history = [_failures(version) for version in versions]
    lines = []
    for key, line in sorted((history[-1] or {}).items()):
        run = 0
        while run < len(history) and history[-1 - run] is not None and key in history[-1 - run]:
            run += 1
        if run >= LEDGER_ATTEMPTS:
            names = ", ".join(version.name for version in versions[-run:])
            lines.append(f"  ATTEMPT {run} in {names}: {line}; stop, show the line and the changes, and ask, or build that feature another way")
    return lines


def _read_waivers(path: Path | None) -> list[dict]:
    if path is None:
        return []
    data = _read_json(path)
    items = data.get("waive") if isinstance(data, dict) else None
    if not isinstance(items, list) or not all(isinstance(item, dict) for item in items):
        raise Unusable(f'{path}: write {{"waive": [{{"body": "rest", "kind": "overhang", "reason": "..."}}]}}.')
    for index, item in enumerate(items):
        where = f"{path.name} waive[{index}]"
        if item.get("kind") not in JUDGEMENT_KINDS:
            raise Unusable(f"{where}: kind is one of {', '.join(JUDGEMENT_KINDS)}; a part in mid-air, off the bed or fused to another is a physical defect, never waived.")
        if not isinstance(item.get("reason"), str) or len(item["reason"].split()) < 3:
            raise Unusable(f"{where}: give the reason the problem may stay, in a sentence the user can check.")
        if "body" in item and not isinstance(item["body"], str):
            raise Unusable(f"{where}: body is one body's name.")
    return items


def _waived(out: dict, path: Path | None) -> list[str]:
    """The print problems that count: those a waiver names print WAIVED with its reason; a waiver naming none is noted."""
    waivers = _read_waivers(path)
    left, out["waived"] = [], {}
    used = set()
    for problem in out["problems"]:
        for index, item in enumerate(waivers):
            on_body = "body" not in item or problem.startswith(f"{item['body']}:") or problem.startswith(f"{item['body']} ")
            if on_body and JUDGEMENT_KINDS[item["kind"]] in problem:
                out["waived"][problem] = item["reason"]
                used.add(index)
                print(f"  WAIVED {problem}: {item['reason']}")
                break
        else:
            left.append(problem)
    for index, item in enumerate(waivers):
        if index not in used:
            print(f"  WAIVER {item.get('body', 'any body')} {item['kind']} matches no problem: remove it from {path.name}")
    return left


def _print_verdict(out: dict, problems: list, sliced: dict, version: Path) -> int:
    if out.get("waived") or out.get("loads"):
        _write_json(version / "print.json", out)
    _print_end(out, problems)
    return 1 if problems or "error" in sliced else 0


# ---------------------------------------------------------------- parse pass, per-body slices, loads, drawings, fea

# The parse pass evaluates the file without building geometry, so a typo or a failed assert makes no version.
PARSE_TIMEOUT_S = 60
# Below this, a support the slicer adds is a tip or a seam, not a region that needs one.
SUPPORT_MIN_G = 0.05
# What print --slice asks PrusaSlicer for; the G-code's own config block says what it used.
SLICER_ASKED = {"layer_height": "0.2", "fill_density": "15%", "perimeters": "2", "nozzle_diameter": "0.4", "filament_diameter": "1.75"}
SLICER_TAIL_LINES = 2000
# A load within 45 degrees of z runs across the layers; a body 1.5 x longer than wide has a long axis that bends.
LAYER_ACROSS_COS = math.cos(math.radians(45))
ELONGATED = 1.5
TURN_SAMPLES = 200
FEA_NU = 0.35
FEA_MAX_NODES = 250_000
FEA_FRD_FIELD = 12
# gmsh's 10-node tetrahedron lists its last two edges the other way round from CalculiX's C3D10.
GMSH_TO_C3D10 = [0, 1, 2, 3, 4, 5, 6, 7, 9, 8]
REGION_TERM = re.compile(r"([xyz])\s*([<>])\s*(-?\d+(?:\.\d+)?)")


def _parsed(exe: str, source_path: Path, defines: list[str]) -> str:
    """The parse pass before a render: OpenSCAD evaluates the file to CSG, as written and laid out for print when it has
    a layout; SolidCraft rebuilds its design. A parser error, a failed assert or a -D that is no name stops here, before a
    version folder exists; warnings are left to the render, which names each. Returns *exe*."""
    import tempfile

    for define in defines:
        if not DEFINE.match(define):
            raise Unusable(f"-D {define!r}: write name=value, like -D wall=2 or -D 'label=\"A\"'.")
    layouts = [[], ['layout="print"']] if source_path.suffix != ".json" and re.search(r"\blayout\b", source_path.read_text(errors="replace")) else [[]]
    with tempfile.TemporaryDirectory(prefix="cadkit-parse-") as scratch:
        for extra in layouts:
            if source_path.suffix == ".json":
                command = [exe, "eval", str(source_path), "--json-out", str(Path(scratch) / "eval.json"), "--allow-errors", "--quiet", *_solidcraft_params(defines)]
            else:
                command = [exe, "-o", str(Path(scratch) / "parse.csg"), *(part for define in [*defines, *extra] for part in ("-D", define)), str(source_path)]
            try:
                run = subprocess.run(command, capture_output=True, text=True, timeout=PARSE_TIMEOUT_S, cwd=source_path.parent, shell=False)
            except subprocess.TimeoutExpired:
                # A file this slow to evaluate is left to the render and its own --timeout.
                return exe
            log = [line.strip() for line in (run.stdout + run.stderr).splitlines()]
            errors = _solidcraft_read(run, source_path, defines, Path(scratch) / "eval.json") if source_path.suffix == ".json" else _openscad_errors(log, run.returncode)
            if errors:
                where = ' with layout="print"' if extra else ""
                raise Unusable(f"{source_path.name} does not parse{where}, so no version was made: {'; '.join(errors[:3])}. Fix it, then render again.")
    return exe


def _same_setting(used: str, asked: str) -> bool:
    try:
        return math.isclose(float(used.split(",")[0].rstrip("%")), float(asked.rstrip("%")), abs_tol=1e-6)
    except ValueError:
        return used == asked


def _gcode_settings(gcode: Path, found: dict, supports: bool) -> str:
    """The settings the G-code says it was sliced with (PrusaSlicer writes its whole config at its end), and a slicer
    warning for each that is not what print asked for."""
    import collections

    used = {}
    with gcode.open(errors="replace") as handle:
        for line in collections.deque(handle, maxlen=SLICER_TAIL_LINES):
            match = re.match(r"; (\w+) = (.*)$", line.rstrip())
            if match:
                used[match.group(1)] = match.group(2).strip()
    if "layer_height" not in used:
        return "settings not recorded in the G-code"
    for key, asked in {**SLICER_ASKED, "support_material": "1" if supports else "0"}.items():
        if key in used and not _same_setting(used[key], asked):
            found.setdefault("warnings", []).append(f"the G-code records {key} = {used[key]}, not the {asked} print asked for")
    first = lambda key, default="?": used.get(key, default).split(",")[0]  # noqa: E731
    return (
        f"{first('nozzle_diameter')} mm nozzle, {first('layer_height')} mm layers ({first('first_layer_height')} mm first), "
        f"{first('perimeters')} perimeters, {first('top_solid_layers')} top and {first('bottom_solid_layers')} bottom layers, "
        f"{first('fill_density')} {first('fill_pattern', '')} infill, {'supports' if first('support_material') == '1' else 'no supports'}, "
        f"brim {first('brim_width', '0')} mm, as the G-code records them"
    )


def _grams(sliced: dict) -> float | None:
    try:
        return float(str(sliced["filament_g"]).split(",")[0])
    except (KeyError, ValueError):
        return None


def _slice_bodies(version: Path, meshes: dict, report: dict, bed: list[float]) -> dict:
    """print --slice: the plate as one print, then each body alone, without supports and with those the slicer adds."""
    import tempfile

    files = {name: version / report["bodies"][name]["file"] for name in meshes}
    plate = _slice(version, list(files.values()), bed)
    if _grams(plate) is None:
        return plate
    plate["bodies"] = {}
    with tempfile.TemporaryDirectory(prefix="cadkit-slice-") as scratch:
        for name, file in files.items():
            alone = plate if len(files) == 1 else _slice(Path(scratch), [file], bed)
            held = _slice(Path(scratch), [file], bed, supports=True)
            grams = (_grams(alone), _grams(held))
            if None in grams:
                plate["bodies"][name] = {"error": alone.get("error") or held.get("error") or "the G-code records no grams"}
                continue
            support = max(0.0, grams[1] - grams[0])
            plate["bodies"][name] = {"filament_g": _r(grams[0], 2), "with_supports_g": _r(grams[1], 2), "support_g": _r(support, 2)}
            if support >= SUPPORT_MIN_G:
                plate.setdefault("warnings", []).append(f"{name} takes {support:.2f} g of support when supports are allowed: it overhangs somewhere")
    return plate


def _body_loads(items: list[str]) -> list[str]:
    """cycle's loads that ride on a body (body@x,y,z:N, pressing down) as print's --load body=0,0,-N, for the layers."""
    found = []
    for text in items:
        match = re.fullmatch(r"([A-Za-z0-9_-]{1,40})@[^:]+:(\d+(?:\.\d+)?)", text.strip())
        if match and float(match.group(2)) > 0:
            found.append(f"--load={match.group(1)}=0,0,{-float(match.group(2)):g}")
    return found


def _slicer_text(sliced: dict) -> str:
    lines = [f"  slicer: {sliced.get('filament_g', '?')} g, {sliced.get('time', '?')} ({sliced['settings']})"]
    for name, body in sliced.get("bodies", {}).items():
        lines.append(f"    {name}: " + (f"ERROR {body['error']}" if "error" in body else f"{body['filament_g']} g alone, {body['support_g']} g more with supports"))
    return "\n".join(lines)


def _square_turns() -> list:
    np, _ = _lazy_imports()
    turns = []
    for order in itertools.permutations(range(3)):
        for signs in itertools.product((1, -1), repeat=3):
            turn = np.zeros((3, 3))
            for row, (column, sign) in enumerate(zip(order, signs)):
                turn[row, column] = sign
            if np.linalg.det(turn) > 0:
                turns.append(turn)
    return turns


def _print_turns(assembled, printed) -> list:
    """The rotations that carry a body as assembled onto its print-layout copy: the 24 square turns and the turns
    between their principal axes, kept when every sampled point of the turned body lies on the printed one."""
    np, trimesh = _lazy_imports()
    candidates = _square_turns()
    for signs in itertools.product((1, -1), repeat=3):
        turn = printed.principal_inertia_vectors.T @ np.diag(signs) @ assembled.principal_inertia_vectors
        if np.linalg.det(turn) > 0:
            candidates.append(turn)
    points = trimesh.sample.sample_surface(assembled, TURN_SAMPLES, seed=7)[0]
    tolerance = 0.05 + 1e-3 * float(max(assembled.extents))
    kept = []
    for turn in candidates:
        turned = assembled.vertices @ turn.T
        if abs(np.ptp(turned, axis=0) - printed.extents).max() > 2 * tolerance:
            continue
        moved = points @ turn.T + (printed.bounds[0] - turned.min(axis=0))
        _, distance, _ = trimesh.proximity.closest_point(printed, moved)
        if distance.max() <= tolerance and not any(np.allclose(turn, other, atol=1e-6) for other in kept):
            kept.append(turn)
    return kept


def _load_note(name: str, force, printed, turns: list) -> tuple[str, bool]:
    """What a load does to the layers of a body as printed, and whether that is a problem. A long body bends along its
    length, a flat one in its own plane, so each is weak when that length or plane stands up; a compact body is pulled
    across its layers by a load along z."""
    np, _ = _lazy_imports()
    shown = ",".join(f"{v:g}" for v in force)
    spans = sorted(((float(np.ptp(printed.vertices @ v)), np.asarray(v, dtype=float)) for v in printed.principal_inertia_vectors), key=lambda item: -item[0])
    unit = np.asarray(force, dtype=float) / np.linalg.norm(force)
    turned = [turn @ unit for turn in turns]
    half = "half the strength (strength.md); turn it in place(), or check it with calc --across"
    if spans[0][0] >= ELONGATED * spans[1][0]:
        if abs(spans[0][1][2]) >= LAYER_ACROSS_COS:
            return f"{name}: the load {shown} N bends or pulls a long body that stands up as printed, so it acts across the layers: {half}", True
        return f"{name}: the load {shown} N bends or pulls a long body lying along the bed, along its layers", False
    if spans[1][0] >= ELONGATED * spans[2][0]:
        normal = spans[2][1]
        if abs(normal[2]) >= LAYER_ACROSS_COS:
            return f"{name}: the load {shown} N acts on a flat body lying on the bed, in the plane of its layers", False
        if not turns:
            return f"{name}: a flat body standing on edge, and no turn carries the assembled body onto the printed one, so the load's direction as printed is unknown; check it with calc --across", False
        across = [abs(float(d @ normal)) >= LAYER_ACROSS_COS or abs(float(d[2])) >= LAYER_ACROSS_COS for d in turned]
        if all(across):
            return f"{name}: the load {shown} N bends or pulls a flat body that stands on edge as printed, so it acts across the layers: {half}", True
        if any(across):
            return f"{name}: the load {shown} N acts across the layers or along them, depending on how the body is turned, which its shape does not show; check it with calc --across", False
        return f"{name}: the load {shown} N acts in the plane of a flat body standing on edge, along its layers", False
    if not turns:
        return f"{name}: no square or principal turn carries the assembled body onto the printed one, so the load's direction as printed is unknown; check it with calc --across", False
    rising = [abs(float(d[2])) for d in turned]
    if min(rising) >= LAYER_ACROSS_COS:
        angle = math.degrees(math.asin(min(1.0, min(rising))))
        return f"{name}: the load {shown} N runs across the layers as printed ({angle:.0f} deg from them): pulling them apart takes {half}", True
    if max(rising) >= LAYER_ACROSS_COS:
        return f"{name}: the load {shown} N runs across the layers or along them, depending on how the body is turned, which its shape does not show; check it with calc --across", False
    return f"{name}: the load {shown} N runs along the layers as printed", False


def _load_arg(text: str) -> tuple[str, list[float]]:
    name, _, vector = text.partition("=")
    try:
        force = [float(v) for v in vector.split(",")]
    except ValueError:
        force = []
    if not name.strip() or len(force) != 3 or not all(math.isfinite(v) for v in force) or not any(force):
        raise argparse.ArgumentTypeError(f"{text!r}: write body=x,y,z in N, as the body sits in the assembly, like rest=0,0,-20")
    return name.strip(), force


def _loads(out: dict, args, version: Path, meshes: dict) -> dict:
    """print --load body=x,y,z: each load turned into the print layout, and a problem when it acts across the layers."""
    if not getattr(args, "load", None):
        return out
    assembled = _load_meshes(version.parent) if version.name == "print" else meshes
    out["loads"] = []
    for name, force in args.load:
        if name not in meshes or name not in assembled:
            raise Unusable(f"--load {name}: no such body made in {_label(version)}; the bodies are {', '.join(meshes)}.")
        turns = _print_turns(assembled[name], meshes[name]) if version.name == "print" else [_square_turns()[0]]
        note, across = _load_note(name, force, meshes[name], turns)
        out["loads"].append({"body": name, "force_n": force, "across_layers": across, "note": note})
        if across:
            out["problems"].append(note)
        else:
            print(f"  load {note}")
    _write_json(version / "print.json", out)
    return out


def _outline(mesh, axis: int, keep: tuple[int, int]):
    """The body's outline seen along *axis*: the union of its faces that look that way, in the two kept coordinates."""
    np, _ = _lazy_imports()
    from shapely.geometry import Polygon
    from shapely.ops import unary_union

    facing = mesh.face_normals[:, axis] > 1e-6
    triangles = [Polygon(t) for t in mesh.triangles[facing][:, :, list(keep)]]
    return unary_union([t for t in triangles if t.area > 1e-9]).buffer(1e-4).buffer(-1e-4)


def _round_holes(outline) -> list[tuple[float, float, float]]:
    """The round holes through an outline: diameter and centre of each interior ring as round as a 48-sided polygon.
    The diameter is across the corners, as OpenSCAD's d draws it."""
    from shapely.geometry import Polygon

    holes = []
    for polygon in getattr(outline, "geoms", [outline]):
        for ring in getattr(polygon, "interiors", []):
            hole = Polygon(ring)
            if hole.length > 0 and 4 * math.pi * hole.area / hole.length**2 > 0.95:
                centre = hole.centroid
                corners = max(math.hypot(u - centre.x, v - centre.y) for u, v in ring.coords)
                holes.append((2 * corners, centre.x, centre.y))
    return sorted(holes, key=lambda h: (round(h[2], 1), h[1]))


def _dimension(ax, start, end, offset, text: str, vertical: bool) -> None:
    (a, b), (c, d) = start, end
    ax.annotate("", xy=(a, b), xytext=(c, d), arrowprops={"arrowstyle": "<->", "lw": 0.6, "shrinkA": 0, "shrinkB": 0})
    middle = ((a + c) / 2, (b + d) / 2)
    ax.text(middle[0] + (offset if vertical else 0), middle[1] + (0 if vertical else offset), text, fontsize=7, ha="center", va="center", rotation=90 if vertical else 0, parse_math=False)


def _finish_body(guide, fig, name: str, mesh) -> None:
    """The body's page, then its drawing: plan, front and side outlines as assembled, each with its overall sizes and
    the round holes through the body in that view."""
    guide.finish(fig)
    fig = guide.page(f"Drawing: {name}")
    lines = ["Sizes in mm, the body as assembled, in the model's own coordinates. Each view gives its overall sizes and the round holes that go through the body in that view: diameter, and centre in the view's two coordinates."]
    views = (("plan, from above (x, y)", 2, (0, 1), [0.08, 0.47, 0.4, 0.34]), ("front, from -y (x, z)", 1, (0, 2), [0.08, 0.07, 0.4, 0.34]), ("side, from +x (y, z)", 0, (1, 2), [0.55, 0.07, 0.4, 0.34]))
    for title, axis, keep, box in views:
        ax = fig.add_axes(box)
        ax.set_aspect("equal")
        ax.axis("off")
        ax.set_title(title, fontsize=9)
        outline = _outline(mesh, axis, keep)
        if outline.is_empty:
            continue
        for polygon in getattr(outline, "geoms", [outline]):
            for ring in [polygon.exterior, *polygon.interiors]:
                xs, ys = ring.xy
                ax.plot(xs, ys, color="#222222", lw=0.8)
        u0, v0, u1, v1 = outline.bounds
        pad = 0.12 * max(u1 - u0, v1 - v0, 1.0)
        _dimension(ax, (u0, v0 - pad / 2), (u1, v0 - pad / 2), -pad / 3, f"{u1 - u0:.1f}", False)
        _dimension(ax, (u0 - pad / 2, v0), (u0 - pad / 2, v1), -pad / 3, f"{v1 - v0:.1f}", True)
        holes = _round_holes(outline)
        for index, (diameter, u, v) in enumerate(holes[:12], 1):
            ax.text(u, v, str(index), fontsize=6, ha="center", va="center", color="#B03030", parse_math=False)
        if holes:
            lines.append(f"{title.split(',')[0]}: " + "; ".join(f"{index}. Ø{d:.2f} at {u:.1f}, {v:.1f}" for index, (d, u, v) in enumerate(holes[:12], 1)) + (f"; {len(holes) - 12} more" if len(holes) > 12 else ""))
        ax.set_xlim(u0 - 1.2 * pad, u1 + 0.4 * pad)
        ax.set_ylim(v0 - 1.2 * pad, v1 + 0.4 * pad)
    guide.text(fig, lines, top=0.9, bottom=0.83 if len(lines) < 3 else 0.82, size=8.5)
    guide.finish(fig)


def _region(text: str, flag: str) -> list[tuple[int, str, float]]:
    terms = [term.strip() for term in text.split("&")]
    found = [REGION_TERM.fullmatch(term) for term in terms]
    if not all(found):
        raise Unusable(f"{flag} {text!r}: write a region of the body as x<1, or z>79.5&y<10, in mm as the model draws it.")
    return [("xyz".index(m.group(1)), m.group(2), float(m.group(3))) for m in found]


def _in_region(nodes, terms: list):
    np, _ = _lazy_imports()
    inside = np.ones(len(nodes), dtype=bool)
    for axis, op, value in terms:
        inside &= nodes[:, axis] < value if op == "<" else nodes[:, axis] > value
    return inside


def _tet_mesh(stl: Path, size: float):
    """Second-order tetrahedra filling the body: gmsh remeshes the STL's surface, then fills it."""
    np, _ = _lazy_imports()
    import gmsh

    gmsh.initialize(readConfigFiles=False)
    try:
        gmsh.option.setNumber("General.Terminal", 0)
        gmsh.merge(str(stl))
        gmsh.model.mesh.classifySurfaces(math.radians(40), True, True, math.pi)
        gmsh.model.mesh.createGeometry()
        loop = gmsh.model.geo.addSurfaceLoop([tag for _, tag in gmsh.model.getEntities(2)])
        gmsh.model.geo.addVolume([loop])
        gmsh.model.geo.synchronize()
        gmsh.option.setNumber("Mesh.MeshSizeMax", size)
        gmsh.option.setNumber("Mesh.MeshSizeMin", size / 3)
        gmsh.option.setNumber("Mesh.SecondOrderLinear", 1)
        gmsh.model.mesh.generate(3)
        gmsh.model.mesh.setOrder(2)
        tags, coords, _ = gmsh.model.mesh.getNodes()
        types, _, connectivity = gmsh.model.mesh.getElements(3)
        surface_types, _, surface = gmsh.model.mesh.getElements(2)
    except Exception as exc:  # gmsh raises a bare Exception with its own message
        raise Unusable(f"gmsh could not fill the body with tetrahedra ({str(exc)[:160]}); a body that renders closed and in one piece meshes, so render and check it first, or try another --size.") from exc
    finally:
        gmsh.finalize()
    if 11 not in list(types):
        raise Unusable("gmsh made no 10-node tetrahedra; render and check the body first.")
    index = {int(tag): i for i, tag in enumerate(tags)}
    nodes = np.asarray(coords, dtype=float).reshape(-1, 3)
    tets = np.array([index[int(t)] for t in connectivity[list(types).index(11)]]).reshape(-1, 10)[:, GMSH_TO_C3D10]
    faces = np.array([index[int(t)] for t in surface[list(surface_types).index(9)]]).reshape(-1, 6)[:, :3] if 9 in list(surface_types) else np.zeros((0, 3), dtype=int)
    # CalculiX needs each tetrahedron turned the right way; a mirrored one swaps two corners and their edges.
    a, b, c, d = (nodes[tets[:, i]] for i in range(4))
    mirrored = np.einsum("ij,ij->i", np.cross(b - a, c - a), d - a) < 0
    tets[mirrored] = tets[mirrored][:, [0, 2, 1, 3, 6, 5, 4, 7, 9, 8]]
    return nodes, tets, faces


def _numbers_block(values, per_line: int = 16) -> str:
    items = [str(int(v) + 1) for v in values]
    return "\n".join(", ".join(items[i : i + per_line]) for i in range(0, len(items), per_line))


def _ccx_input(nodes, tets, fixed, loaded, force, material: dict) -> str:
    lines = ["** cadkit.py fea: linear static, second-order tetrahedra", "*NODE"]
    lines += [f"{i + 1}, {x:.6g}, {y:.6g}, {z:.6g}" for i, (x, y, z) in enumerate(nodes)]
    lines.append("*ELEMENT, TYPE=C3D10, ELSET=EALL")
    lines += [f"{i + 1}, " + ", ".join(str(int(n) + 1) for n in tet) for i, tet in enumerate(tets)]
    lines += ["*NSET, NSET=FIXED", _numbers_block(fixed), "*BOUNDARY", "FIXED, 1, 3"]
    lines += ["*MATERIAL, NAME=PRINTED", "*ELASTIC", f"{material['E']:g}, {FEA_NU:g}", "*SOLID SECTION, ELSET=EALL, MATERIAL=PRINTED", "*STEP", "*STATIC", "*CLOAD"]
    for node in loaded:
        lines += [f"{int(node) + 1}, {axis + 1}, {value / len(loaded):.9g}" for axis, value in enumerate(force) if value]
    lines += ["*NODE FILE", "U", "*EL FILE", "S", "*END STEP", ""]
    return "\n".join(lines)


def _frd_block(path: Path, name: str, count: int, width: int):
    """One nodal result block of CalculiX's ASCII .frd: node number, then *width* values per node."""
    np, _ = _lazy_imports()
    values = np.zeros((count, width))
    inside = False
    with path.open(errors="replace") as handle:
        for line in handle:
            if line.startswith(" -4"):
                inside = line.split()[1] == name
            elif inside and line.startswith(" -1"):
                node = int(line[3:13]) - 1
                if 0 <= node < count:
                    values[node] = [float(line[13 + FEA_FRD_FIELD * i : 13 + FEA_FRD_FIELD * (i + 1)]) for i in range(width)]
            elif inside and line.startswith(" -3"):
                inside = False
    return values


def _von_mises(stress):
    np, _ = _lazy_imports()
    sxx, syy, szz, sxy, syz, szx = stress.T
    return np.sqrt(0.5 * ((sxx - syy) ** 2 + (syy - szz) ** 2 + (szz - sxx) ** 2) + 3 * (sxy**2 + syz**2 + szx**2))


def _hand_figure(text: str) -> tuple:
    """calc run on the same load: its arguments, its exit code, its lines and its stress and deflection figures."""
    import io
    import shlex

    try:
        calc = _parser().parse_args(["calc", *shlex.split(text)])
    except SystemExit as exc:
        raise Unusable(f"--calc {text!r}: give calc's own arguments for the same load, like --calc 'beam --force 5 --length 79 --rect 10,4'.") from exc
    captured = io.StringIO()
    with contextlib.redirect_stdout(captured):
        code = cmd_calc(calc)
    lines = captured.getvalue().splitlines()
    stress = re.search(r"stress = .*?= ([\d.]+) MPa", captured.getvalue())
    bend = re.search(r"deflection at the end = .*?= ([\d.]+) mm", captured.getvalue())
    return calc, code, lines, float(stress.group(1)) if stress else None, float(bend.group(1)) if bend else None


def _fea_picture(path: Path, nodes, faces, stress, title: str) -> None:
    np, _ = _lazy_imports()
    plt = _plt()
    from mpl_toolkits.mplot3d.art3d import Poly3DCollection

    fig = plt.figure(figsize=(6, 4.5), dpi=150)
    ax = fig.add_subplot(projection="3d")
    shade = stress[faces].mean(axis=1)
    top = float(shade.max()) or 1.0
    collection = Poly3DCollection(nodes[faces], facecolors=plt.cm.viridis(shade / top), edgecolors="none")
    ax.add_collection3d(collection)
    lo, hi = nodes.min(axis=0), nodes.max(axis=0)
    centre, half = (lo + hi) / 2, float((hi - lo).max()) / 2
    for setter, c in zip((ax.set_xlim, ax.set_ylim, ax.set_zlim), centre):
        setter(c - half, c + half)
    ax.view_init(28, -58)
    ax.set_title(title, fontsize=8)
    bar = fig.colorbar(plt.cm.ScalarMappable(cmap="viridis", norm=plt.Normalize(0, top)), ax=ax, shrink=0.7)
    bar.set_label("von Mises, MPa", fontsize=8)
    fig.savefig(path)
    plt.close(fig)


def cmd_fea(args) -> int:
    np, trimesh = _lazy_imports()
    version = _version_root(Path(args.path))
    report = _load_report(version)
    info = report.get("bodies", {}).get(args.body)
    if not isinstance(info, dict) or "error" in info or not (version / info.get("file", "")).is_file():
        raise Unusable(f"{args.body}: no rendered body of that name in {version.name}; the bodies are {', '.join(report.get('bodies', {}))}.")
    if not args.calc:
        raise Unusable("fea prints beside calc's hand figure: give --calc with calc's arguments for the same load, like --calc 'beam --force 5 --length 79 --rect 10,4' (strength.md).")
    fixed_terms = [_region(text, "--fix") for text in args.fix]
    loads = []
    for text in args.load:
        where, _, vector = text.rpartition(":")
        try:
            force = [float(v) for v in vector.split(",")]
        except ValueError:
            force = []
        if len(force) != 3 or not all(math.isfinite(v) for v in force) or not any(force):
            raise Unusable(f"--load {text!r}: write region:fx,fy,fz in N, like --load 'x>79:0,0,-5'.")
        loads.append((_region(where, "--load"), force))
    calc, calc_code, calc_lines, hand_stress, hand_bend = _hand_figure(args.calc)
    exe = shutil.which("ccx")
    if not exe:
        raise Unusable("CalculiX (ccx) is not installed here; fea runs in the CAD sandbox image: make sandbox-enable MODE=container IMAGE=cad.")
    mesh = trimesh.load(version / info["file"], force="mesh", process=True)
    if not mesh.is_volume:
        raise Unusable(f"{args.body} is not a closed solid; fix it (render says why) before fea.")
    size = args.size or min(max(float(min(mesh.extents)) / 3, 0.5), 5.0)
    started = time.monotonic()
    nodes, tets, faces = _tet_mesh(version / info["file"], size)
    if len(nodes) > FEA_MAX_NODES:
        raise Unusable(f"{len(nodes)} nodes at --size {size:g} is more than {FEA_MAX_NODES}; give a larger --size.")
    fixed = np.flatnonzero(np.any([_in_region(nodes, terms) for terms in fixed_terms], axis=0))
    if not len(fixed):
        raise Unusable(f"--fix {' '.join(args.fix)} holds no node of {args.body}, which spans {_fmt_box(*mesh.bounds)}.")
    folder = version / "fea" / args.body
    folder.mkdir(parents=True, exist_ok=True)
    material = MATERIALS[calc.material]
    applied = []
    for terms, force in loads:
        loaded = np.flatnonzero(_in_region(nodes, terms) & ~np.isin(np.arange(len(nodes)), fixed))
        if not len(loaded):
            raise Unusable(f"a --load region holds no free node of {args.body}, which spans {_fmt_box(*mesh.bounds)}.")
        applied.append((loaded, force))
    deck = _ccx_input(nodes, tets, fixed, applied[0][0], applied[0][1], material)
    for loaded, force in applied[1:]:
        extra = [f"{int(node) + 1}, {axis + 1}, {value / len(loaded):.9g}" for node in loaded for axis, value in enumerate(force) if value]
        deck = deck.replace("*NODE FILE", "\n".join(extra) + "\n*NODE FILE", 1)
    for stale in folder.iterdir():
        stale.unlink()
    (folder / "fea.inp").write_text(deck)
    try:
        run = subprocess.run([exe, "-i", "fea"], capture_output=True, text=True, timeout=args.timeout, cwd=folder, shell=False)
    except subprocess.TimeoutExpired as exc:
        raise Unusable(f"CalculiX took longer than {args.timeout} s; give a larger --size or a higher --timeout.") from exc
    frd = folder / "fea.frd"
    if run.returncode != 0 or not frd.is_file() or "error" in run.stdout.lower():
        tail = [line.strip() for line in (run.stdout + run.stderr).splitlines() if line.strip()][-3:]
        raise Unusable(f"CalculiX failed: {' / '.join(tail) or f'exit {run.returncode}'}.")
    moved = _frd_block(frd, "DISP", len(nodes), 3)
    stress = _von_mises(_frd_block(frd, "STRESS", len(nodes), 6))
    # Keep the input deck; CalculiX's result and log files are read now, and large.
    for scratch in folder.iterdir():
        if scratch.name != "fea.inp":
            scratch.unlink()
    # A fixed node is held rigidly, which no real clamp does: the stress on it, and one element beside it, is not the part's.
    from scipy.spatial import cKDTree

    free = cKDTree(nodes[fixed]).query(nodes, distance_upper_bound=size)[0] > size
    if not free.any():
        free[:] = True
    peak = int(np.flatnonzero(free)[np.argmax(stress[free])])
    far = int(np.argmax(np.linalg.norm(moved, axis=1)))
    seconds = time.monotonic() - started
    strength = material["tensile"] / (2 if calc.across else 1)
    target = 10.0 if calc.fatigue else (5.0 if calc.cycled else 3.0)
    factor = strength / float(stress[peak]) if stress[peak] > 0 else math.inf
    result = {
        "version": version.name,
        "body": args.body,
        "elements": int(len(tets)),
        "nodes": int(len(nodes)),
        "size_mm": _r(size, 2),
        "material": calc.material,
        "E_mpa": material["E"],
        "nu": FEA_NU,
        "fixed": {"regions": args.fix, "nodes": int(len(fixed))},
        "loads": [{"region": text, "nodes": int(len(loaded)), "force_n": force} for text, (loaded, force) in zip(args.load, applied)],
        "max_displacement_mm": _r(float(np.linalg.norm(moved[far])), 3),
        "max_displacement_at": [_r(v, 2) for v in nodes[far]],
        "max_von_mises_mpa": _r(float(stress[peak]), 2),
        "max_von_mises_at": [_r(v, 2) for v in nodes[peak]],
        "hand": {"calc": args.calc, "stress_mpa": hand_stress, "deflection_mm": hand_bend, "lines": calc_lines},
        "strength_mpa": strength,
        "safety_factor": _r(factor, 2),
        "target": target,
        "seconds": _r(seconds, 1),
    }
    if hand_stress:
        result["ratio_stress"] = _r(float(stress[peak]) / hand_stress, 2)
    if hand_bend:
        result["ratio_deflection"] = _r(float(np.linalg.norm(moved[far])) / hand_bend, 2)
    _write_json(folder / "fea.json", result)
    _fea_picture(folder / "fea.png", nodes, faces, stress, f"{args.body}: von Mises, MPa (largest {stress[peak]:.1f})")

    print(f"fea {args.body}: {len(tets)} second-order tetrahedra, {len(nodes)} nodes, element size {size:.2g} mm, {calc.material} E {material['E'] / 1000:g} GPa, nu {FEA_NU:g}, in {seconds:.1f} s -> {folder}")
    print(f"  fixed: {len(fixed)} nodes at {' or '.join(args.fix)}")
    for text, (loaded, force) in zip(args.load, applied):
        print(f"  load: {','.join(f'{v:g}' for v in force)} N spread over {len(loaded)} nodes at {text.rpartition(':')[0]}")
    print(f"  largest displacement {np.linalg.norm(moved[far]):.3f} mm at ({', '.join(f'{v:.1f}' for v in nodes[far])})")
    print(f"  largest von Mises stress {stress[peak]:.2f} MPa at ({', '.join(f'{v:.1f}' for v in nodes[peak])}), one element or more from the fixed nodes")
    print(f"  hand figure, calc {args.calc}:")
    for line in calc_lines:
        print(f"    {line.strip()}")
    if "ratio_stress" in result or "ratio_deflection" in result:
        ratios = [f"{what} {result[key]:.2f}" for what, key in (("stress", "ratio_stress"), ("deflection", "ratio_deflection")) if key in result]
        print(f"  fea / hand: {', '.join(ratios)}")
        if any(abs(result[key] - 1) > 0.3 for key in ("ratio_stress", "ratio_deflection") if key in result):
            print("  the two differ by more than 30%: the hand figure's case (a plain beam, its length, its section) is not this body; trust where fea puts the stress, and check the --fix and --load regions")
    passed = factor >= target
    print(f"  {'PASS' if passed else 'FAIL'}: fea safety factor {factor:.2f} {'>=' if passed else '<'} {target:g} ({strength:g} MPa, {'across' if calc.across else 'along'} the layers)")
    return 0 if passed else 1


# ---------------------------------------------------------------- SolidCraft (model.json) and what the languages share

#: The working files that build in a child of their own (_child), by suffix; any other is an OpenSCAD model.scad.
WORKING = {".py": "model.py", ".json": "model.json"}
SC_CLI = "solidcraft-cli"
#: A body's STL: this close to a curved face, and each flat face from its outline alone.
SC_MESH = {"chord": 0.02, "flat_faces": "compact", "curved_faces": "chord"}
#: The print layout sets the bodies side by side in rows this wide, this far apart: print's default bed is 250 mm.
SC_ROW_MM = 240
SC_APART_MM = 5
SC_UNITS = {"mm": 1, "cm": 10, "m": 1000, "in": 25.4, "deg": 1}
SC_QUANTITY = re.compile(r"((?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)\s*(mm|cm|m|in|deg)\b")
SC_RESULTS = "results.json"
SC_NOT_LAID = "no print face marked, or its face is gone"
SC_MAX_ERRORS = 6
SC_MAX_LISTED = 40
#: A triangle lower than this has no area: far below what a printer draws, above float32's rounding a metre from the origin.
FLAT_MM = 1e-3
#: Two coordinates this close are one: above the rounding of an STL (0.00006 mm at a metre), below what anyone draws.
SAME_MM = 2e-4
#: What solidcraft-cli reported for a design's text with its -D values, so one command evaluates each once.
_SC_SEEN: dict[tuple, dict] = {}


def _openscad_errors(log: list[str], code: int) -> list[str]:
    return [line.removeprefix("ERROR: ") for line in log if line.startswith("ERROR")] or ([f"openscad exited {code}"] if code != 0 else [])


def _render_error(log: list[str], code: int, out: Path) -> str:
    """Why openscad made no whole body of it, or "" when it did.

    It leaves out a shape it cannot build, such as a rotate_extrude() outline that crosses the axis or a polyhedron with
    a gap, prints an ERROR for it, draws the rest and exits 0. The rest would pass every check as the body, so an ERROR
    fails the render whatever the exit status, and the file goes, as there is none after any other failed render.
    """
    errors = [line for line in log if line.startswith("ERROR") or "top level object is empty" in line.lower()]
    if code == 0 and out.is_file():
        if not any(line.startswith("ERROR") for line in errors):
            return ""
        out.unlink()
        errors.append("OpenSCAD left that shape out")
    return "; ".join(errors) or f"openscad exited {code}"


def _memory_named(report: dict) -> dict:
    """*report* of a render that ran one body at a time: a body the kernel killed says that it was memory, and what to do."""
    for info in report["bodies"].values():
        if _killed(info.get("error")):
            draft = "lower $fn for a draft, or " if info["error"].startswith(KILLED) else ""
            info["error"] += f": killed, most likely out of memory, even rendering alone; {draft}give the sandbox more memory (DEER_FLOW_SANDBOX_MEMORY=4g)"
    return report


def _rendered(path: Path):
    """The mesh of an STL just rendered, without the triangles that enclose nothing; the file loses them too.

    OpenCASCADE writes some at the pole of a sphere patch and at the tip of a cone, OpenSCAD's Manifold backend where
    two surfaces meet on one circle. They cover no area, but a reader that joins equal points counts them as shells
    of their own or as edges of four triangles, and then a sound body is "not a closed solid". Every later command
    reads the file again, so it is written without them. A body that is nothing else keeps its file, and with it
    the message that it is no solid.
    """
    np, trimesh = _lazy_imports()
    mesh = trimesh.load(path, force="mesh", process=True)
    if len(mesh.faces):
        nothing = _encloses_nothing(np.asarray(mesh.vertices), np.asarray(mesh.faces))
        if nothing.any() and not nothing.all():
            mesh.update_faces(~nothing)
            mesh.remove_unreferenced_vertices()
            mesh.export(path)
    return mesh


def _encloses_nothing(vertices, faces):
    """Which triangles enclose nothing, as a mask: one with two corners on one point, and a flat one beside its mirror image.

    Two mirrored triangles with an area are a wall of no thickness. That is a fault of the model, so they stay and
    the body is reported as no closed solid.
    """
    np, _ = _lazy_imports()
    edges = vertices[faces] - vertices[np.roll(faces, 1, axis=1)]
    longest = np.linalg.norm(edges, axis=2).max(axis=1)
    flat = np.linalg.norm(np.cross(edges[:, 0], edges[:, 1]), axis=1) <= FLAT_MM * longest
    # Which way round the corners go: 1, -1, or 0 where two of them are one point. Equal triangles that add up to 0 cancel.
    side = np.sign(faces - np.roll(faces, 1, axis=1)).prod(axis=1)
    _, same = np.unique(np.sort(faces, axis=1), axis=0, return_inverse=True)
    same = same.ravel()  # numpy 2.0 returns it with a second axis
    return flat & (np.bincount(same, weights=side)[same] == 0)


def _moved_inside(bodies: dict, before: Path, now: Path) -> dict:
    """*bodies* of _body_changes, with the change no figure of report.json shows.

    Cut letters that move apart, or two equal holes, leave the size, the place, the volume and the centre of mass as they
    were, and a body that moved may have a hole that went elsewhere in the same edit. So a body whose figures are equal,
    or differ in the place alone, and whose file is another one is compared as a solid. The same file draws the same bytes
    again, and what another writer's rounding adds stays far below DIFF_MIN_MM3.
    """
    figures = [(_read_json(version / "report.json") or {}).get("bodies", {}) for version in (before, now)]
    for name, what in list(bodies.items()):
        moved = what.startswith("moved ") and "vol" not in what
        files = [version / f"{name}.stl" for version in (before, now)]
        if not (moved or what == "unchanged") or not all(file.is_file() for file in files) or files[0].read_bytes() == files[1].read_bytes():
            continue
        old, new = _solid_pair(before, now, name, what)
        if old is None or new is None or (new - old).volume() + (old - new).volume() < DIFF_MIN_MM3:
            continue
        if moved:
            bodies[name] = what.replace(" mm", " mm and reshaped", 1)
        else:
            measured = all("volume_mm3" in version.get(name, {}) for version in figures)
            bodies[name] = "reshaped inside the same box" + (" (volume and centre of mass as before)" if measured else "")
    return bodies


def _solid_pair(before: Path, now: Path, name: str, what: str) -> tuple:
    """A body of two versions as solids, each None when it is none; where *what* says that it moved, the older one set on the newer.

    An STL holds seven digits, so a face that moved is a few nanometres off after that. Cut from each other, the two solids
    would leave a film over the whole face, and the box of a change beside it would be the whole body. So each coordinate of
    the older one that lies within SAME_MM of one of the newer takes its value.
    """
    old, new = (_body_solid(version, name) for version in (before, now))
    if old is None or new is None or not what.startswith("moved "):
        return old, new
    np, trimesh = _lazy_imports()
    mesh = old.to_mesh()
    points, aim = (np.asarray(part.vert_properties, dtype=float)[:, :3] for part in (mesh, new.to_mesh()))
    # How far it moved comes from the files: report.json rounds it to 0.01 mm.
    points = points + (aim.min(axis=0) - points.min(axis=0))
    for axis in range(3):
        values, own = np.unique(aim[:, axis]), points[:, axis]
        above = np.searchsorted(values, own).clip(1, len(values) - 1)
        nearest = np.where(own - values[above - 1] < values[above] - own, values[above - 1], values[above])
        points[:, axis] = np.where(np.abs(nearest - own) < SAME_MM, nearest, own)
    return _to_manifold(name, trimesh.Trimesh(points, np.asarray(mesh.tri_verts), process=False)), new


def _largest_pieces(solid, most: int) -> list[tuple]:
    """Volume and box of the largest separate pieces of *solid*, at most *most* of them.

    manifold3d's decompose() copies the whole solid for every piece. A ball drawn with another $fn differs from the one
    before in 27,000 slivers, which the render was still measuring after four minutes.
    """
    np, trimesh = _lazy_imports()
    mesh = solid.to_mesh()
    corners, faces = np.asarray(mesh.vert_properties, dtype=float)[:, :3], np.asarray(mesh.tri_verts)
    if not len(faces):
        return []
    labels = trimesh.graph.connected_component_labels(faces[:, [0, 1, 1, 2]].reshape(-1, 2), node_count=len(corners))
    _, piece = np.unique(labels[faces[:, 0]], return_inverse=True)
    a, b, c = (corners[faces[:, column]] for column in range(3))
    volumes = np.bincount(piece, weights=np.einsum("ij,ij->i", a, np.cross(b, c)) / 6)
    largest = []
    for index in np.argsort(-volumes, kind="stable")[:most]:
        own = corners[faces[piece == index]].reshape(-1, 3)
        largest.append((float(volumes[index]), [float(v) for v in (*own.min(axis=0), *own.max(axis=0))]))
    return largest


def _listed_bodies(source: str, python: bool) -> list[str]:
    """The bodies the working file names: its BODIES list, or every body a SolidCraft design builds."""
    if python:
        return _python_bodies(source)
    if _is_solidcraft(source):
        return list(_solidcraft_bodies(source))
    match = BODIES_LINE.search(_strip_comments(source))
    return QUOTED.findall(match.group(1)) if match else []


def _is_solidcraft(text: str) -> bool:
    """Whether a working file's text is a SolidCraft design: JSON whose format is solidcraft/<number>."""
    return text.lstrip()[:1] == "{" and '"solidcraft/' in text[:4000]


def _solidcraft() -> str:
    exe = shutil.which("solidcraft-cli")
    if not exe:
        raise Unusable(f"{SC_CLI} is not installed here. It is in the CAD sandbox image, which rebuilds itself when the server restarts; a container started before that keeps the old one.")
    return exe


def _solidcraft_design(text: str, where: str) -> dict:
    try:
        design = json.loads(text)
    except ValueError as exc:
        raise Unusable(f"{where} is not a SolidCraft design: {exc}. Never edit it as text: change it with solidcraft-cli run <commands>.json --in {where} --save {where}.") from exc
    return design if isinstance(design, dict) else {}


def _solidcraft_sizes(text: str) -> dict[str, str]:
    """A design's own parameters, name -> plain arithmetic in mm and degrees; the ones SolidCraft numbers (d1, d2) are left out."""
    sizes = {}
    for item in _solidcraft_design(text, "model.json").get("params") or []:
        if isinstance(item, dict) and not item.get("model") and isinstance(item.get("name"), str) and isinstance(item.get("expr"), str):
            sizes[item["name"]] = _solidcraft_plain(item["expr"])
    return sizes


def _solidcraft_plain(expression: str) -> str:
    """An expression with its units worked out: "2 cm + wall" is "20 + wall"."""
    return SC_QUANTITY.sub(lambda match: f"{float(match.group(1)) * SC_UNITS[match.group(2)]:.10g}", expression)


def _solidcraft_params(defines: list[str]) -> list[str]:
    """-D name=value as solidcraft-cli takes it; layout is cadkit's own and names no parameter."""
    return [part for define in defines if define != 'layout="print"' for part in ("--param", define)]


def _solidcraft_key(text: str, defines) -> tuple:
    return (hashlib.sha256(text.encode()).hexdigest(), *_solidcraft_params(list(defines)))


def _solidcraft_said(stderr: str) -> list[str]:
    """solidcraft-cli's own error lines, its advice about its flags left out."""
    lines = [re.sub(r"^error: (?:eval: )?|, so nothing was written.*$|, so eval exits.*$", "", line.strip()) for line in stderr.splitlines() if line.strip()]
    return lines[:SC_MAX_ERRORS] + ([f"and {len(lines) - SC_MAX_ERRORS} more"] if len(lines) > SC_MAX_ERRORS else [])


def _solidcraft_read(run, source_path: Path, defines: list[str], report: Path) -> list[str]:
    """Keep what the parse pass (_parsed) reported, or return why solidcraft-cli could not open the design."""
    if run.returncode != 0 or not report.is_file():
        return _solidcraft_said(run.stderr) or [f"{SC_CLI} exited {run.returncode}"]
    _SC_SEEN[_solidcraft_key(source_path.read_text(errors="replace"), defines)] = json.loads(report.read_text())
    return []


def _solidcraft_facts(text: str) -> dict:
    """The bodies, sizes and timeline of a design as it stands; Unusable when one of its features fails."""
    import tempfile

    key = _solidcraft_key(text, [])
    if key not in _SC_SEEN:
        with tempfile.TemporaryDirectory(prefix="cadkit-solidcraft-") as scratch:
            model = Path(scratch) / "model.json"
            model.write_text(text)
            _parsed(_solidcraft(), model, [])
    facts = _SC_SEEN.get(key)
    if facts is None:
        raise Unusable(f"{SC_CLI} took longer than {PARSE_TIMEOUT_S} s to rebuild the design; remove detail (threads, cell grids) and try again.")
    failed = [f"{item.get('name')}: {item['error']}" for item in facts.get("timeline", []) if item.get("error")]
    if failed:
        more = f"; and {len(failed) - 4} more" if len(failed) > 4 else ""
        raise Unusable(f"{len(failed)} feature(s) of model.json fail, so no version was made: {'; '.join(failed[:4])}{more}. Fix the first; the others often follow from it.")
    return facts


def _solidcraft_bodies(text: str) -> dict[str, str]:
    """Each body of a design, by the name its files get: SolidCraft names a mirrored copy `Side (2)`, and files take Side-2."""
    named: dict[str, str] = {}
    for item in _solidcraft_facts(text).get("bodies", []):
        body = str(item.get("name", ""))
        name = re.sub(r"[^A-Za-z0-9_-]+", "-", body).strip("-")[:40].rstrip("-") or "body"
        if name in named:
            raise Unusable(f"the bodies {named[name]!r} and {body!r} would both be saved as {name}.stl; rename one with body.rename.")
        named[name] = body
    if not named:
        raise Unusable("the design holds no body yet.")
    return named


def _solidcraft_engine(source_path: Path, defines: list[str]) -> str:
    """solidcraft-cli, once the design rebuilds as it stands and takes every -D; a -D that breaks a feature is the render's to report."""
    text = source_path.read_text(errors="replace")
    if not _is_solidcraft(text):
        raise Unusable(f"{source_path.name} is not a SolidCraft design. Write the commands to a file of their own and build it: solidcraft-cli run <commands>.json --save {source_path}")
    _solidcraft_facts(text)
    return _parsed(_solidcraft(), source_path, defines)


def _child(exe: str, scratch: Path, source_path: Path, source: str, name: str, defines: list[str], out: Path, step: Path, timeout: int) -> tuple[Path, list[str]]:
    """The script that builds one body, written into *scratch*, and the command that runs it."""
    if source_path.suffix == ".py":
        script = scratch / source_path.name
        script.write_text(_cq_source(source, [f'part="{name}"', *defines], source_path.name) + CQ_FOOTER)
        first = scratch / f"{source_path.stem}-first.py"
        first.write_text(_cq_first(script, timeout))
        return script, [exe, "-I", str(first), str(out), str(step)]
    body = _solidcraft_bodies(source).get(name, name)
    laid = 'layout="print"' in defines
    # The print layout is a mesh: SolidCraft turns a body onto the face body.print_face marked in an STL only.
    exports = [{"path": str(out), "bodies": [body], **SC_MESH, "lay_on_print_faces": laid}, *([] if laid else [{"path": str(step), "bodies": [body]}])]
    script = scratch / "export.json"
    script.write_text(json.dumps({"commands": [{"command": "file.export", "params": params} for params in exports]}))
    return script, [exe, "run", str(script), "--in", str(source_path), "--quiet", "--results", "--json-out", str(scratch / SC_RESULTS), *_solidcraft_params(defines)]


def _child_error(stderr: str, script: Path, source: str) -> str:
    return _python_error(stderr, script, source) if script.suffix == ".py" else "; ".join(_solidcraft_said(stderr))


def _child_warnings(stderr: str, script: Path, source_path: Path, source: str, defines: list[str]) -> list[str]:
    if script.suffix == ".py":
        return [line.replace(str(script), source_path.name) for line in stderr.splitlines() if line.startswith("WARNING") or re.search(r"\w+Warning: ", line)]
    timeline = _SC_SEEN.get(_solidcraft_key(source, defines), {}).get("timeline", [])
    warned = [f"{item.get('name')}: {item['warning']}" for item in timeline if item.get("warning")]
    results = script.with_name(SC_RESULTS)
    exports = json.loads(results.read_text()) if results.is_file() else []
    # A run that failed writes an object with its error instead, which _child_error reads from stderr.
    for exported in exports if isinstance(exports, list) else []:
        warned += exported.get("warnings") or []
        # A body without a mark, and one whose marked face a later change removed, comes out as it stands in the design.
        warned += [SC_NOT_LAID] if 'layout="print"' in defines and not exported.get("print_faces") else []
    return [f"WARNING: {line}" for line in warned]


def _exact_maker(version: Path) -> str:
    return "SolidCraft" if _working_file(version).suffix == ".json" else "CadQuery"


def _defect_kind(working: Path) -> str:
    if working.suffix == ".json":
        return "SolidCraft warning(s) mean a feature changed nothing"
    return "OpenSCAD warning(s) mean the model is not what the file says (an unknown name, a file or a value it cannot use, a 2D shape in a 3D body, a value set twice)"


def _laid_out(source_path: Path, folder: Path, layout: dict) -> dict:
    """A SolidCraft print layout with its bodies set apart on the bed; the other languages' files place their own."""
    if source_path.suffix != ".json":
        return layout
    _, trimesh = _lazy_imports()
    layout["unmarked"] = [name for name in layout["bodies"] if f"{name}: WARNING: {SC_NOT_LAID}" in layout["warnings"]]
    x = y = depth = 0.0
    for info in layout["bodies"].values():
        if "error" in info:
            continue
        mesh = trimesh.load(folder / info["file"], force="mesh", process=True)
        low, size = mesh.bounds[0], mesh.extents
        if x and x + size[0] > SC_ROW_MM:
            x, y, depth = 0.0, y + depth + SC_APART_MM, 0.0
        mesh.apply_translation([x - low[0], y - low[1], -low[2]])
        mesh.export(folder / info["file"])
        info.update(_measure(mesh))
        x, depth = x + float(size[0]) + SC_APART_MM, max(depth, float(size[1]))
    return layout


def _print_rendered(report: dict, working: Path) -> None:
    """The bodies, and what a SolidCraft design is made of: its file is too long to read and may have been edited by hand."""
    _print_bodies(report)
    if working.suffix != ".json":
        return
    design = _solidcraft_design(working.read_text(errors="replace"), working.name)
    names = [str(item.get("name")) for item in design.get("features") or []]
    sizes = [f"{name} = {value}" for name, value in _solidcraft_written(design).items()]
    for label, items in (("sizes", sizes), ("features", names)):
        print(f"  {label}: {', '.join(items[:SC_MAX_LISTED]) or 'none'}" + (f" and {len(items) - SC_MAX_LISTED} more" if len(items) > SC_MAX_LISTED else ""))


def _solidcraft_written(design: dict) -> dict[str, str]:
    """A design's own parameters, name -> the expression as written, units included."""
    return {str(item.get("name")): str(item.get("expr")) for item in design.get("params") or [] if isinstance(item, dict) and not item.get("model")}


def _design_changes(before: Path, now: Path) -> dict:
    """What changed inside a SolidCraft design: a hand edit in the editor says nothing else about itself."""
    if now.suffix != ".json" or not before.is_file():
        return {}
    old, new = (_solidcraft_design(path.read_text(errors="replace"), path.name) for path in (before, now))
    sizes, was = _solidcraft_written(new), _solidcraft_written(old)
    lines = [f"{name} {was.get(name, 'new')} -> {sizes.get(name, 'gone')}" for name in dict.fromkeys([*was, *sizes]) if was.get(name) != sizes.get(name)]
    # Ids stay with a feature when it is renamed. The *_names and *_refs fields only track faces the kernel renumbers.
    kept = lambda item: {key: value for key, value in item.items() if not key.endswith(("_names", "_refs"))}  # noqa: E731
    olds, news = ({item.get("id"): item for item in design.get("features") or []} for design in (old, new))
    lines += [f"new {item.get('name')}" for key, item in news.items() if key not in olds]
    lines += [f"gone {item.get('name')}" for key, item in olds.items() if key not in news]
    lines += [f"changed {item.get('name')}" for key, item in news.items() if key in olds and kept(item) != kept(olds[key])]
    return {"design": lines}


def _print_design_changes(changes: dict) -> None:
    if changes.get("design"):
        lines = changes["design"]
        print(f"    in the design: {'; '.join(lines[:SC_MAX_LISTED])}" + (f"; and {len(lines) - SC_MAX_LISTED} more" if len(lines) > SC_MAX_LISTED else ""))


def _print_layout(layout: dict) -> None:
    _print_bodies(layout)
    if layout.get("unmarked"):
        print(f"  {SC_NOT_LAID}: {', '.join(layout['unmarked'])}: printed as it stands in the design; cadkit.py orient --body ranks the ways down and prints the command that marks one")


def _way_down(working: Path, body: str, mesh, row: dict) -> str:
    """The line that lays *body* on the bed as orient's *row* does, in the design's own language."""
    np, _ = _lazy_imports()
    fmt = lambda v: ", ".join(f"{x:g}" for x in v)  # noqa: E731
    if working.suffix == ".py":
        turns = "".join(f".rotate((0, 0, 0), {axis}, {a:g})" for a, axis in zip(row["rotate"], ("(1, 0, 0)", "(0, 1, 0)", "(0, 0, 1)")) if a)
        return f'if name == "{body}": return body{turns}.translate(({fmt(row["translate"])}))'
    if working.suffix != ".json":
        return f'else if (name == "{body}") translate([{fmt(row["translate"])}]) rotate([{fmt(row["rotate"])}]) children();'
    # The face that ends up on the bed: the body's own triangles that face down once turned, at the lowest height.
    down = _step_matrix({"rotate": row["rotate"]}, "orient")[:3, :3].T @ np.array([0.0, 0.0, -1.0])
    reach = mesh.triangles_center @ down
    flat = np.flatnonzero((mesh.face_normals @ down > 0.9999) & (reach > float((mesh.vertices @ down).max()) - 0.01))
    if not len(flat):
        return "no flat face of the body lies there, so there is none to mark: give it one, or take another way down"
    point = mesh.triangles_center[flat[int(np.argmax(mesh.area_faces[flat]))]]
    named = _solidcraft_bodies(working.read_text(errors="replace")).get(body, body)
    return json.dumps({"command": "body.print_face", "params": {"body": named, "point": [_r(v, 3) + 0.0 for v in point]}})


def _way_down_note(working: Path) -> str:
    if working.suffix == ".json":
        return "Run the command you pick on model.json with solidcraft-cli, then cycle: cadkit sets the bodies apart on the bed itself."
    return "The translate puts the body's corner at the bed origin: move x and y so each body stays 5 mm from the others, keep z, then render --print-layout and run print."


# ---------------------------------------------------------------- CadQuery: a fillet or chamfer that is too large

#: Finding the call and the size that works ends after this many seconds, or after a quarter of what --timeout leaves.
FILLET_SEARCH_S = 5.0


def _search_ended(returncode: int, step: Path) -> bool:
    """Whether the child was ended by the alarm of its own search, after it had written the body: the body is good to measure."""
    import signal

    return returncode == -signal.SIGALRM and step.is_file()


class _Fillets:
    """The fillets and chamfers a CadQuery body makes, and for one that fails the largest size that works.

    The child that builds the body runs this class: _cq_first hands it over as text. Each call is only noted, so a good
    model loses no time, and one that catches the error and tries another size is not slowed down. The search runs once
    per body, after the build has failed or made a shape that is not valid.
    """

    KEPT = 200  # the latest calls, whose solids stay in memory

    def __init__(self, script: str, seconds: float, until: float):
        import collections

        self.script, self.seconds, self.until = script, seconds, until
        self.calls = collections.deque(maxlen=self.KEPT)

    def note(self, shapes) -> None:
        """Note every fillet and chamfer made through *shapes*, the class whose two methods cq.Workplane and cq.Solid both call."""
        fillet, chamfer = shapes.fillet, shapes.chamfer
        shapes.fillet = lambda solid, radius, edgeList: self._make("fillet", fillet, solid, (radius,), edgeList)
        shapes.chamfer = lambda solid, length, length2, edgeList: self._make("chamfer", chamfer, solid, (length, length2), edgeList)

    def _make(self, kind: str, method, solid, sizes: tuple, edges):
        edges = list(edges)
        frame = sys._getframe(2)
        while frame is not None and frame.f_code.co_filename != self.script:
            frame = frame.f_back
        call = {"kind": kind, "edges": len(edges), "solid": solid, "line": frame.f_lineno if frame else None}
        call["sizes"] = [sizes[0], *(size for size in sizes[1:] if size)]  # a chamfer's second length may be left out
        call["make"] = lambda tried: method(solid, *tried, *sizes[len(tried) :], edges)
        self.calls.append(call)
        try:
            call["made"] = method(solid, *sizes, edges)
        except Exception as exc:
            exc.cadkit_call = call
            raise
        return call["made"]

    def failed(self, exc) -> str:
        """What to change when *exc*, which ended the build, came from a fillet or chamfer; "" when it did not."""
        own = exc
        while exc is not None and not hasattr(exc, "cadkit_call"):
            exc = exc.__cause__ or exc.__context__
        # Only the kernel's own errors: a TypeError says what is wrong by itself.
        if exc is None or not type(exc).__module__.startswith("OCP"):
            return ""
        call = exc.cadkit_call
        with self._limited():
            advice = self._advice(call) if call["solid"].isValid() else f"the solid was not valid before this {call['kind']}; {self._broken() or 'repair it first'}"
        # model.py caught the fillet's error and ended on another one, whose line cadkit names.
        return advice if own is exc or not advice else f"before it, on model.py line {call['line']}, {advice}"

    def checked(self, part: str, made):
        """Warn of a body that is not a valid solid, and return what to call once its files are written: it says which fillet or chamfer left it so.

        The kernel makes some of those without an error. The search comes last, because it may end this process.
        """
        if made.isValid():
            return lambda: None
        print(f"WARNING: build({part!r}) made a shape that is not a valid solid (isValid() is False)", file=sys.stderr, flush=True)
        return self._name_broken

    def _name_broken(self) -> None:
        with self._limited():
            broken = self._broken()
        if broken:
            print(f"WARNING: {broken}", file=sys.stderr)

    @contextlib.contextmanager
    def _limited(self):
        """One time limit for all that is done after the build.

        A kernel call cannot be interrupted, and one may never return. An alarm nobody handles ends the child then, and
        cadkit goes by what the child had already printed and written.
        """
        import signal

        self.seconds = max(min(self.seconds, (self.until - time.monotonic()) / 4), 0.01)
        self.stop = time.monotonic() + self.seconds
        signal.setitimer(signal.ITIMER_REAL, 2 * self.seconds)
        try:
            yield
        finally:
            signal.setitimer(signal.ITIMER_REAL, 0)

    def _broken(self) -> str:
        """The last call that made a shape that is not valid out of a solid that was."""
        for call in reversed(self.calls):
            if time.monotonic() > self.stop:
                break
            if "made" in call and not call["made"].isValid() and call["solid"].isValid():
                return f"model.py line {call['line']} made it so: {self._advice(call)}"
        return ""

    def _advice(self, call: dict) -> str:
        given = call["sizes"]
        if not all(isinstance(size, (int, float)) and math.isfinite(size) for size in given):
            return ""
        what, edges = f"a {call['kind']} of {self._text(given)} mm", "this edge" if call["edges"] == 1 else f"these {call['edges']} edges"
        if min(given) <= 0:
            return f"{what} cannot be made: the size must be above 0"
        works, finished = self._largest(call)
        if works:
            return f"{what} is too large for {edges}; {self._text(works)} mm works" + ("" if finished else f", and a larger one may: the search stopped after {self.seconds:.3g} s")
        if finished:
            return f"{what} fails on {edges} and so does every smaller one tried, down to 0.01 mm: change the edges, not the size"
        return f"{what} fails on {edges}; the search for one that works stopped after {self.seconds:.3g} s without one"

    def _text(self, sizes) -> str:
        return " x ".join(f"{size:.10g}" for size in sizes)

    def _largest(self, call: dict) -> tuple[list[float], bool]:
        """The largest size below the failed one that works, by bisection over hundredths of a millimetre, and whether the search got to its end.

        Each size it returns was made on the same edges and is a valid solid.
        """
        works, fits, fails = [], 0, math.ceil(call["sizes"][0] * 100)
        while fails - fits > 1:
            if time.monotonic() > self.stop:
                return works, False
            middle = (fits + fails) // 2
            sizes = self._scaled(call["sizes"], middle)
            if self._is_solid(call, sizes):
                works, fits = sizes, middle
            else:
                fails = middle
        return works, True

    def _scaled(self, given: list[float], hundredths: int) -> list[float]:
        """The sizes with the first at so many *hundredths* of a mm: the second length of a chamfer keeps its ratio."""
        sizes = [hundredths / 100]
        for size in given[1:]:
            scaled = size / given[0] * hundredths / 100
            # CadQuery takes a second length of 0 for one that was left out, so a very short one keeps more decimals.
            sizes.append(math.floor(scaled * 100 + 1e-9) / 100 or math.floor(scaled * 1e4) / 1e4)
        return sizes

    def _is_solid(self, call: dict, sizes: list[float]) -> bool:
        if not all(sizes):
            return False
        try:
            made = call["make"](sizes)
            return made.isValid() and made.Volume() > 0
        except Exception:
            return False


def _cq_first(script: Path, timeout: int) -> str:
    """The child's first file: it notes the fillets and chamfers, then runs *script*, the copy of model.py, as the program.

    A file of its own, so the line numbers of model.py stay as they are, and a fillet at its top level is noted too.
    """
    # The class as text, by its place in this file: inspect.getsource parses all of cadkit for it, 0.2 s for every body.
    own = Path(__file__).read_text(encoding="utf-8")
    source = own[own.index("class _Fillets:") : own.index("def _cq_first(")].strip()
    return f"""import contextlib
import math
import runpy
import sys
import time
import traceback

until = time.monotonic() + {timeout}

from cadquery.occ_impl.shapes import Mixin3D


{source}


fillets = _Fillets({str(script)!r}, {FILLET_SEARCH_S}, until)
fillets.note(Mixin3D)
try:
    runpy.run_path({str(script)!r}, {{"_cadkit_checked": fillets.checked}}, "__main__")
except Exception as exc:
    # First the error as it is: should the search end this process, cadkit still reads it here.
    traceback.print_exc()
    sys.stderr.flush()
    advice = fillets.failed(exc)
    sys.exit(f"{{traceback.format_exception_only(exc)[-1].strip()}}: {{advice}}" if advice else 1)
"""


# ---------------------------------------------------------------- face: what the user points at

#: A point this far from a face is still on it: it comes with two decimals, from a viewer's mesh up to 0.1 mm off a round face.
FACE_REACH_MM = 0.2
#: The face meant looks within this of --normal: a coarse facet of a small hole is well off the true direction, another face 90 degrees.
FACE_TURN_DEG = 60.0
#: Mesh triangles that turn less than this from their neighbour are one flat face (a circle of 360 facets turns by 0.017).
FACE_FLAT_RAD = 0.005
#: A full circle has 6 facets at least (a nut trap), each over 60 degrees. A part of a circle needs three, over 30 degrees at
#: most: coarser, it is as likely a chamfer. And it needs 30 degrees in all, or its radius is a guess.
FACE_FULL_STEP_DEG = 61.0
FACE_ARC_STEP_DEG = 31.0
FACE_ARC_DEG = 30.0
#: A full circle of so few facets is a prism: its width across the flats is what a nut or a key needs.
FACE_MAX_SIDES = 12
#: A few-sided outline is called a regular prism, with a width across its flats, only when its sides are this equal.
FACE_REGULAR = 0.95
#: How often a circle is fitted again to the facets found on it.
FACE_FITS = 8
#: Ends the text of a mesh's flat face that may be a facet of a ball, a cone or another curved face.
FACE_SMOOTH = "; it turns smoothly into its neighbours: a flat face with rounded edges, or one facet of a curved face"


#: The Designs page sends no point further out than this either, and the kernel divides by zero long past it.
FACE_MAX_MM = 1e5


def _point(text: str, flag: str) -> list[float]:
    """Three numbers of a sane size, like 20,15,2.5."""
    try:
        values = [float(part) for part in text.split(",")]
    except ValueError:
        values = []
    if len(values) != 3 or not all(abs(value) <= FACE_MAX_MM for value in values):
        raise Unusable(f"{flag} {text!r}: give three numbers x,y,z, like 20,15,2.5, none beyond {FACE_MAX_MM:g}.")
    return values


def _dot(a, b) -> float:
    return float(sum(x * y for x, y in zip(a, b)))


def _mm(value: float) -> str:
    """A length with at most two decimals: 5, 2.5, 0.07."""
    return f"{round(float(value), 2) + 0.0:.2f}".rstrip("0").rstrip(".")


def _xyz(point) -> str:
    return f"({', '.join(_mm(value) for value in point)})"


def _along(direction) -> tuple[int, bool]:
    """The axis a direction runs along most, and whether it runs along it exactly."""
    k = max(range(3), key=lambda i: abs(direction[i]))
    return k, abs(direction[k]) > 0.99999


def _looks(direction) -> str:
    """+z for a direction along an axis, else its three parts."""
    k, exact = _along(direction)
    return ("+" if direction[k] > 0 else "-") + "xyz"[k] if exact else _xyz(direction)


def _spans(points) -> str:
    low, high = points.min(axis=0), points.max(axis=0)
    return ", ".join(f"{axis} {_mm(low[i])} to {_mm(high[i])}" for i, axis in enumerate("xyz") if high[i] - low[i] >= 0.005)


def _flat_text(points, direction, area: float) -> str:
    """A flat face in words: the way it looks, its size, and where it is."""
    np, _ = _lazy_imports()
    from shapely.geometry import MultiPoint

    k, exact = _along(direction)
    if exact:
        size, where = [float(np.ptp(points[:, i])) for i in range(3) if i != k], f" at {'xyz'[k]} {_mm(points[:, k].mean())}"
    else:
        # The smallest rectangle around it, in its own plane.
        across = np.cross(direction, np.eye(3)[int(np.argmin(np.abs(direction)))])
        across /= np.linalg.norm(across)
        corners = MultiPoint(points @ np.column_stack([across, np.cross(direction, across)])).minimum_rotated_rectangle.exterior.coords
        size, where = [math.dist(corners[i], corners[i + 1]) for i in range(2)], ""
    return f"flat face looking {_looks(direction)}{where}: {' x '.join(_mm(side) for side in size)} mm, {_spans(points)}, area {area:.1f} mm2"


def _round_text(r: float, inside: bool, span: float, ends, sides: int = 0) -> str:
    """A cylinder face in words: a hole, an outside or a part of one, its size, and where its axis runs (*ends*).

    *sides* is the number of facets a mesh draws it with, and then *r* reaches to their corners, as OpenSCAD's r does.
    """
    size = f"diameter {_mm(2 * r)} mm, radius {_mm(r)}"
    if span < 359:
        what = "round inside, part of a hole or the fillet of a corner" if inside else "round outside, part of a shaft or a rounded edge"
        size += f", {span:.0f} of 360 degrees"
    elif 0 < sides <= FACE_MAX_SIDES:
        what = f"{sides}-sided {'hole' if inside else 'outside'}"
        size = f"{_mm(2 * r * math.cos(math.pi / sides))} mm across its flats, {_mm(2 * r)} across its corners"
    else:
        what = "round hole" if inside else "round outside, a shaft or boss"
    start, end = ends
    k, exact = _along([(b - a) / max(math.dist(start, end), 1e-9) for a, b in zip(start, end)])
    if not exact:
        return f"{what}: {size}, {_mm(math.dist(start, end))} mm long, its axis from {_xyz(start)} to {_xyz(end)}"
    low, high = sorted((start[k], end[k]))
    centre = ", ".join(f"{axis} {_mm(start[i])}" for i, axis in enumerate("xyz") if i != k)
    return f"{what}: {size}, {_mm(high - low)} mm long along {'xyz'[k]} from {_mm(low)} to {_mm(high)}, centre {centre}"


# ---- on the exact STEP of a CadQuery or SolidCraft body


def _step_faces(path: Path, point: list[float]) -> tuple[list[dict], float]:
    """The faces of a STEP within FACE_REACH_MM of *point*, each with its distance, the way it looks there and its text, and how far the nearest of all is."""
    shape = _read_step(path)
    if shape is None:
        raise Unusable(f"{path.name} does not read back as STEP; render again.")
    from OCP.Bnd import Bnd_Box
    from OCP.BRep import BRep_Tool
    from OCP.BRepBndLib import BRepBndLib
    from OCP.BRepBuilderAPI import BRepBuilderAPI_MakeVertex
    from OCP.BRepExtrema import BRepExtrema_DistShapeShape
    from OCP.gp import gp_Pnt
    from OCP.ShapeAnalysis import ShapeAnalysis_Surface
    from OCP.TopAbs import TopAbs_FACE
    from OCP.TopExp import TopExp_Explorer
    from OCP.TopoDS import TopoDS

    spot = gp_Pnt(*point)
    vertex = BRepBuilderAPI_MakeVertex(spot).Vertex()
    nearest = BRepExtrema_DistShapeShape(vertex, shape).Value()
    faces, found = [], []
    explorer = TopExp_Explorer(shape, TopAbs_FACE)
    while explorer.More():
        faces.append(TopoDS.Face_s(explorer.Current()))
        explorer.Next()
    for face in faces if nearest <= FACE_REACH_MM else []:
        box = Bnd_Box()
        BRepBndLib.Add_s(face, box)
        box.Enlarge(FACE_REACH_MM)
        if box.IsOut(spot):
            continue
        off = BRepExtrema_DistShapeShape(vertex, face)
        if off.Value() > FACE_REACH_MM:
            continue
        foot = off.PointOnShape2(1)
        uv = ShapeAnalysis_Surface(BRep_Tool.Surface_s(face)).ValueOfUV(foot, 1e-6)
        normal = _step_normal(face, uv.X(), uv.Y())
        found.append({"off": off.Value(), "normal": normal, "text": lambda face=face, foot=foot.Coord(), normal=normal: _step_text(face, faces, foot, normal)})
    return found, nearest


def _step_normal(face, u: float, v: float) -> list[float]:
    """The way a face looks at (u, v), out of the material."""
    from OCP.BRepGProp import BRepGProp_Face
    from OCP.gp import gp_Pnt, gp_Vec

    out = gp_Vec()
    BRepGProp_Face(face).Normal(u, v, gp_Pnt(), out)
    return [value / (out.Magnitude() or 1.0) for value in (out.X(), out.Y(), out.Z())]


def _step_text(face, faces: list, foot, normal: list[float]) -> str:
    """What one face of an exact solid is, in words; *foot* is the point of it meant, and it looks along *normal* there."""
    np, _ = _lazy_imports()
    from OCP.BRepAdaptor import BRepAdaptor_Surface
    from OCP.BRepGProp import BRepGProp
    from OCP.GeomAbs import GeomAbs_Cone, GeomAbs_Cylinder, GeomAbs_Plane, GeomAbs_Sphere, GeomAbs_Torus
    from OCP.GProp import GProp_GProps

    surface = BRepAdaptor_Surface(face)
    kind = surface.GetType()
    if kind == GeomAbs_Cylinder:
        return _step_cylinder(face, faces, foot, normal)
    props = GProp_GProps()
    BRepGProp.SurfaceProperties_s(face, props)
    points = np.asarray(_tessellate(face).vertices)
    if kind == GeomAbs_Plane:
        return _flat_text(points, normal, props.Mass())
    what, middle = "curved face, no cylinder, cone, ball or ring", None
    if kind == GeomAbs_Cone:
        cone = surface.Cone()
        ends = sorted(2 * abs(cone.RefRadius() + v * math.sin(cone.SemiAngle())) for v in (surface.FirstVParameter(), surface.LastVParameter()))
        start, axis = (np.asarray(part.Coord()) for part in (cone.Location(), cone.Axis().Direction()))
        middle = start + axis * _dot(axis, np.asarray(foot) - start)
        what = f"cone, diameter {_mm(ends[0])} to {_mm(ends[1])} mm, {_mm(abs(math.degrees(cone.SemiAngle())))} degrees to its axis, which runs along {_looks(axis)} through {_xyz(start)}"
    elif kind == GeomAbs_Sphere:
        ball = surface.Sphere()
        middle = np.asarray(ball.Location().Coord())
        what = f"ball, radius {_mm(ball.Radius())} mm, diameter {_mm(2 * ball.Radius())}, centre {_xyz(middle)}"
    elif kind == GeomAbs_Torus:
        ring = surface.Torus()
        centre, axis = (np.asarray(part.Coord()) for part in (ring.Location(), ring.Axis().Direction()))
        out = np.asarray(foot) - centre
        out -= axis * _dot(axis, out)
        middle = centre + out / max(float(np.linalg.norm(out)), 1e-9) * ring.MajorRadius()
        what = f"ring, as the fillet of a round edge: radius {_mm(ring.MinorRadius())} mm, along a circle of diameter {_mm(2 * ring.MajorRadius())} round {_xyz(centre)}"
    side = "" if middle is None else ("inside of a " if _dot(normal, middle - np.asarray(foot)) > 0 else "outside of a ")
    return f"{side}{what}; {_spans(points)}, area {props.Mass():.1f} mm2"


def _step_cylinder(face, faces: list, foot, normal: list[float]) -> str:
    """A cylinder face in words, with the other faces of the same cylinder: a hole may be drawn as two halves."""
    np, _ = _lazy_imports()
    from OCP.BRepAdaptor import BRepAdaptor_Surface
    from OCP.BRepTools import BRepTools
    from OCP.GeomAbs import GeomAbs_Cylinder

    own = BRepAdaptor_Surface(face).Cylinder()
    start, axis, x = (np.asarray(part.Coord()) for part in (own.Location(), own.Axis().Direction(), own.XAxis().Direction()))
    y = np.cross(axis, x)
    looks_in = lambda spot, normal: _dot(normal, spot - axis * _dot(spot, axis)) < 0  # noqa: E731
    inside = looks_in(np.asarray(foot) - start, normal)
    parts = []
    for other in faces:
        surface = BRepAdaptor_Surface(other)
        if surface.GetType() != GeomAbs_Cylinder or abs(surface.Cylinder().Radius() - own.Radius()) > 1e-3:
            continue
        # IsCoaxial holds only for axes that point the same way, and extrude(both=True) makes two that do not.
        if not any(surface.Cylinder().Axis().IsCoaxial(way, 1e-4, 1e-3) for way in (own.Axis(), own.Axis().Reversed())):
            continue
        u0, u1, v0, v1 = BRepTools.UVBounds_s(other)
        one, two = (np.asarray(surface.Value((u0 + u1) / 2, v).Coord()) - start for v in (v0, v1))
        # A rim inside and a shaft outside may share a radius: they are two things.
        if looks_in(one, _step_normal(other, (u0 + u1) / 2, v0)) != inside:
            continue
        turn, half = math.degrees(math.atan2(_dot(one, y), _dot(one, x))), math.degrees(u1 - u0) / 2
        parts.append((*sorted((_dot(one, axis), _dot(two, axis))), turn - half, turn + half))
        if other.IsSame(face):
            low, high = parts[-1][:2]
    # Two holes on one line are two: only the faces that meet along the axis belong together.
    for _ in parts:
        joined = [part for part in parts if part[0] <= high + 0.01 and part[1] >= low - 0.01]
        low, high = min(part[0] for part in joined), max(part[1] for part in joined)
    return _round_text(own.Radius(), inside, _covered([part[2:] for part in joined]), (start + axis * low, start + axis * high))


def _covered(arcs: list[tuple[float, float]]) -> float:
    """How many degrees of a circle these arcs cover together."""
    pieces = []
    for start, end in arcs:
        first = start % 360
        last = first + min(end - start, 360)
        pieces += [(first, min(last, 360)), (0, last - 360)]
    total = reach = 0.0
    for start, end in sorted(pieces):
        total += max(end - max(start, reach), 0)
        reach = max(reach, end)
    return total


# ---- on the mesh, when the body has no exact STEP


def _mesh_faces(mesh, point: list[float]) -> tuple[list[dict], float]:
    """_step_faces for a mesh, whose triangles in one plane make one face."""
    import types

    np, trimesh = _lazy_imports()
    spot = np.asarray(point)
    off = np.linalg.norm(trimesh.triangles.closest_point(mesh.triangles, np.tile(spot, (len(mesh.faces), 1))) - spot, axis=1)
    sides = np.linalg.norm(np.diff(mesh.triangles[:, [0, 1, 2, 0]], axis=1), axis=2)
    off[mesh.area_faces < FLAT_MM * sides.max(axis=1)] = np.inf  # a sliver: nobody points at one, and the way it looks is rounding
    nearest = float(off.min())
    if nearest > FACE_REACH_MM:
        return [], nearest
    # Plain arrays: trimesh checks its whole cache each time one of its own is asked for.
    pairs, angles = np.asarray(mesh.face_adjacency), np.asarray(mesh.face_adjacency_angles)
    edges = np.diff(np.asarray(mesh.vertices)[mesh.face_adjacency_edges], axis=1)[:, 0]
    drawn = types.SimpleNamespace(
        vertices=np.asarray(mesh.vertices), corners=np.asarray(mesh.faces), normals=np.asarray(mesh.face_normals), areas=np.asarray(mesh.area_faces),
        pairs=pairs, angles=angles, edges=edges,
        face=trimesh.graph.connected_component_labels(pairs[angles < FACE_FLAT_RAD], node_count=len(mesh.faces)),
    )  # fmt: skip
    found = []
    for label in np.unique(drawn.face[off <= FACE_REACH_MM]):
        own = np.flatnonzero(drawn.face == label)
        nearest_one = own[off[own].argmin()]
        found.append({"off": float(off[nearest_one]), "normal": drawn.normals[nearest_one].tolist(), "text": lambda own=own: _mesh_text(drawn, own)})
    return found, nearest


def _mesh_normal(drawn, rows):
    np, _ = _lazy_imports()
    normal = drawn.areas[rows] @ drawn.normals[rows]
    return normal / max(float(np.linalg.norm(normal)), 1e-12)


def _mesh_text(drawn, own) -> str:
    """What one flat face of a mesh is, in words: one of the facets of a round face, or a flat face."""
    np, _ = _lazy_imports()
    normal = _mesh_normal(drawn, own)
    if (drawn.normals[own] @ normal).min() < 0.9:
        return f"curved face, drawn with facets too fine to measure its radius; {_spans(drawn.vertices[np.unique(drawn.corners[own])])}"
    here = drawn.face[drawn.pairs] == drawn.face[own[0]]
    beside = (here[:, 0] != here[:, 1]) & (drawn.angles <= math.radians(FACE_FULL_STEP_DEG))
    others = drawn.face[np.where(here[beside, 0], drawn.pairs[beside, 1], drawn.pairs[beside, 0])]
    # The facets beside this one on its circle share its long edges; the others are chamfers at its ends.
    nearest = dict.fromkeys(others[np.argsort(-np.linalg.norm(drawn.edges[beside], axis=1), kind="stable")].tolist())
    circles = [_mesh_circle(drawn, own, normal, np.flatnonzero(drawn.face == label)) for label in itertools.islice(nearest, 8)]
    circles = [circle for circle in circles if circle]
    if circles:
        return _round_text(**max(circles, key=lambda circle: (circle["span"], circle["sides"])))
    text = _flat_text(drawn.vertices[np.unique(drawn.corners[own])], normal, float(drawn.areas[own].sum()))
    smooth = others[drawn.angles[beside] <= math.radians(FACE_ARC_STEP_DEG)]
    return text + (FACE_SMOOTH if len(np.unique(smooth)) > 1 else "")


def _mesh_circle(drawn, own, normal, other) -> dict | None:
    """The cylinder that two neighbouring facets of a mesh belong to, as _round_text takes it; None when they are on none."""
    np, _ = _lazy_imports()
    axis = np.cross(normal, _mesh_normal(drawn, other))
    bend = float(np.linalg.norm(axis))
    if bend < math.sin(FACE_FLAT_RAD):
        return None
    axis /= bend
    # Seen along the axis both facets are lines, and their three corners are on the circle.
    plane = np.column_stack([np.cross(axis, normal), normal])
    flat = drawn.vertices @ plane
    mine, theirs = (flat[np.unique(drawn.corners[part])] for part in (own, other))
    a, b = mine[mine[:, 0].argmin()], mine[mine[:, 0].argmax()]
    sides = np.array([a, b, theirs[np.linalg.norm(theirs - (a + b) / 2, axis=1).argmax()]])
    wall = facets = None
    r, inside = 0.0, False
    for _ in range(FACE_FITS):
        # Two narrow facets hardly bend, so their circle is a rough one. The facets found on it give a better one, until it stays.
        centre, fitted = _circle_through(sides)
        if not math.isfinite(fitted) or (facets and abs(fitted - r) < 1e-4):
            break
        r = fitted
        wall, facets, off, inside = _mesh_wall(drawn, own, axis, plane, flat - centre, r)
        if len(facets) < 3:
            return None
        sides = np.array([side for facet in facets for side in facet["sides"]]) + centre
    if not facets:
        return None
    steps, lengths = [facet["step"] for facet in facets], [facet["length"] for facet in facets]
    # A circle's facets are equal, but for one a cut shortened: a wide face between two narrow ones is flat with rounded edges.
    if max(steps) > 1.5 * sorted(steps)[len(steps) // 2]:
        return None
    span = sum(steps)
    if span > 359 and len(steps) <= FACE_MAX_SIDES and min(steps) < FACE_REGULAR * max(steps):
        return None  # a square with its corners cut off has all eight on one circle too
    if not (len(steps) >= 6 and span > 359 and max(steps) <= FACE_FULL_STEP_DEG):
        # The facets of a ball between two of its meridians lie on a circle too, but each has another length.
        if span < FACE_ARC_DEG or max(steps) > FACE_ARC_STEP_DEG or min(lengths) < 0.95 * max(lengths):
            return None
        # A flat face at either end is off the circle. More than those two: a slightly tapered hole, and its first few facets only seem to fit.
        if off > 2:
            return None
    along = (drawn.vertices @ axis)[np.unique(drawn.corners[wall])]
    long = float(np.ptp(along))
    ours = np.zeros(len(drawn.corners), dtype=bool)
    ours[wall] = True
    ends = (ours[drawn.pairs].sum(axis=1) == 1) & (np.abs(drawn.edges @ axis) < 0.5 * np.linalg.norm(drawn.edges, axis=1))
    bending = ends & (drawn.angles <= math.radians(FACE_ARC_STEP_DEG))
    if long < 3 * r * math.radians(max(steps)) and bending.sum() > 0.4 * ends.sum():
        return None  # a ball's own band of facets: about as short as they are wide, and it goes on curving at one end or both
    middle = plane @ centre
    return {"r": r, "inside": inside, "span": span, "ends": (middle + axis * along.min(), middle + axis * along.max()), "sides": len(steps)}


def _circle_through(points) -> tuple:
    """Centre and radius of the circle that fits these points best; an infinite radius for points on one line."""
    np, _ = _lazy_imports()
    start = points.mean(axis=0)  # near the origin the squares keep their digits
    x, y = (points - start).T
    solution, _, rank, _ = np.linalg.lstsq(np.column_stack([x, y, np.ones(len(x))]), x * x + y * y, rcond=1e-12)
    centre = solution[:2] / 2
    return centre + start, (math.sqrt(max(float(solution[2] + centre @ centre), 0.0)) if rank == 3 else math.inf)


def _mesh_wall(drawn, own, axis, plane, flat, r: float) -> tuple:
    """The triangles round *own* on the cylinder of radius *r* about *axis*, its facets, how many more it has that are off the circle, and whether they look at the axis.

    *flat* is every vertex seen along the axis, from the centre. A facet has both sides on the circle, which a flat face beside it has not.
    """
    np, trimesh = _lazy_imports()
    slack = 2e-3 + 1e-4 * r  # an STL holds seven digits, and a cut moves a corner along its facet
    middles = flat[drawn.corners].mean(axis=1)
    reach = np.linalg.norm(middles, axis=1)
    facing = np.einsum("ij,ij->i", drawn.normals @ plane, middles) / np.maximum(reach, 1e-9)
    inside = bool(facing[own].mean() < 0)
    step = math.cos(math.radians(FACE_FULL_STEP_DEG / 2))
    wall = (np.abs(drawn.normals @ axis) < 0.01) & (reach > r * step - slack) & (reach < r + slack) & ((-facing if inside else facing) > step)
    if not wall[own].all():
        return own, [], 0, inside
    pieces = trimesh.graph.connected_component_labels(drawn.pairs[wall[drawn.pairs].all(axis=1)], node_count=len(wall))
    wall = np.flatnonzero(pieces == pieces[own[0]])
    along = drawn.vertices @ axis
    cuts: dict[float, list] = {}
    for label in np.unique(drawn.face[wall]):
        rows = wall[drawn.face[wall] == label]
        look = _mesh_normal(drawn, rows) @ plane
        turn = math.degrees(math.atan2(look[1], look[0]))
        # A hole that crosses this one cuts a facet into two, which look the same way.
        turn = next((known for known in cuts if abs((known - turn + 180) % 360 - 180) < math.degrees(FACE_FLAT_RAD)), turn)
        cuts.setdefault(turn, []).append(np.unique(drawn.corners[rows]))
    facets = []
    for turn, parts in cuts.items():
        points = np.concatenate(parts)
        look = np.array([math.cos(math.radians(turn)), math.sin(math.radians(turn))])
        across = flat[points] @ [-look[1], look[0]]
        sides = flat[points[[across.argmin(), across.argmax()]]]
        if np.abs(np.linalg.norm(sides, axis=1) - r).max() <= slack:
            width = float(np.linalg.norm(sides[1] - sides[0]))
            facets.append({"sides": sides, "step": math.degrees(2 * math.asin(min(width / (2 * r), 1))), "length": float(np.ptp(along[points]))})
    return wall, facets, len(cuts) - len(facets), inside


def cmd_face(args) -> int:
    """What the face of a body at a point is, in words: the user pointed at it on the Designs page and wrote "this hole"."""
    point = _point(args.at, "--at")
    wanted = _point(args.normal, "--normal") if args.normal else None
    if wanted:
        length = math.hypot(*wanted)
        if length < 1e-6:
            raise Unusable(f"--normal {args.normal!r}: a direction has a length above 0, like 0,0,1.")
        wanted = [value / length for value in wanted]
    _, trimesh = _lazy_imports()
    version = _version_dir(Path(args.path))
    bodies = _load_report(version).get("bodies", {})
    info = bodies.get(args.body)
    if not isinstance(info, dict) or "error" in info or not (version / info.get("file", "")).is_file():
        raise Unusable(f"{args.body}: no rendered body of that name in {_label(version)}; the bodies are {', '.join(bodies)}.")
    exact = _exact_steps(version, [args.body])
    if exact:
        found, nearest = _step_faces(version / exact[0], point)
    else:
        found, nearest = _mesh_faces(trimesh.load(version / info["file"], force="mesh", process=True), point)
    if not found:
        raise Unusable(f"{_xyz(point)} is {nearest:.2f} mm from the nearest face of {args.body}, so it is not on it: give a point of {_label(version)}'s surface, in mm as the assembled model draws it.")
    found.sort(key=lambda face: face["off"])
    if wanted:
        found.sort(key=lambda face: -round(_dot(face["normal"], wanted), 2))
        if _dot(found[0]["normal"], wanted) < math.cos(math.radians(FACE_TURN_DEG)):
            raise Unusable(f"no face of {args.body} at {_xyz(point)} looks along {_looks(wanted)}; there is: {found[0]['text']()}.")
    source = f"{exact[0]}, the exact solid" if exact else f"{info['file']}, whose round faces are drawn with flat facets"
    print(f"{_label(version)} {args.body} at {_xyz(point)}: the face is {found[0]['off']:.2f} mm away; measured on {source}")
    texts = list(dict.fromkeys(face["text"]() for face in (found[:1] if wanted else found[:4])))
    print(f"  {texts[0]}")
    for text in [text for text in texts[1:] if not text.endswith(FACE_SMOOTH)][:2]:
        print(f"  within {FACE_REACH_MM:g} mm too, at the edge: {text}")
    return 0


def _parser() -> argparse.ArgumentParser:
    """cadkit's command line: main parses with it, and cycle builds each stage's arguments with it, defaults and all."""
    parser = argparse.ArgumentParser(prog="cadkit.py", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)

    render = sub.add_parser("render", help="render each body to STL in a new version folder")
    render.add_argument("model", help="model.scad, a CadQuery model.py or a SolidCraft model.json")
    render.add_argument("--design", required=True, help="the design folder; the render goes into its next v<N>")
    render.add_argument("--bodies", help="comma-separated body names (default: the BODIES list in the file, or every body of a SolidCraft design)")
    render.add_argument("-D", dest="define", action="append", default=[], help="name=value set for this render, repeatable")
    render.add_argument("--timeout", type=int, default=600, help="seconds per body")
    render.add_argument("--clearance", type=float, default=0.3, help="report gaps below this, mm")
    render.add_argument("--print-layout", action="store_true", help='also render each body with layout="print" into <version>/print')
    render.add_argument("--jobs", type=_jobs, help=f"bodies rendered at once (default: the container's CPUs, at most {MAX_RENDER_JOBS}; 1 for OpenSCAD's Manifold backend, which uses them all)")
    render.set_defaults(run=cmd_render_checked)

    cycle = sub.add_parser("cycle", help="render the next version, then spec, check --stability, views and print on it, in one report")
    cycle.add_argument("model", help="model.scad, a CadQuery model.py or a SolidCraft model.json")
    cycle.add_argument("--design", required=True, help="the design folder; the render goes into its next v<N>")
    cycle.add_argument("--bodies", help="comma-separated body names (default: the BODIES list in the file, or every body of a SolidCraft design)")
    cycle.add_argument("-D", dest="define", action="append", default=[], help="name=value set for this render, repeatable")
    cycle.add_argument("--timeout", type=int, default=600, help="seconds per body")
    cycle.add_argument("--clearance", type=float, default=0.3, help="report and flag gaps below this, mm")
    cycle.add_argument("--jobs", type=_jobs, help=f"bodies rendered at once (default: the container's CPUs, at most {MAX_RENDER_JOBS})")
    cycle.add_argument("--spec", help="requirements JSON (default: spec.json beside the model, when there is one)")
    cycle.add_argument("--poses", help="poses JSON (default: poses.json beside the model; without one, the bodies as modelled)")
    cycle.add_argument("--waive", help="waivers JSON for print (default: waivers.json beside the model, when there is one)")
    cycle.add_argument("--load", action="append", default=[], help="for the stability check: x,y,z:N, or body@x,y,z:N; repeatable")
    cycle.add_argument("--sections", help="the planes of sections.png, like z=5,y=0,x=12.5 (default: the middle of each axis)")
    cycle.add_argument("--slice", action="store_true", help="print runs PrusaSlicer for grams and time")
    cycle.set_defaults(run=cmd_cycle)

    check = sub.add_parser("check", help="overlap and clearance of the bodies in each pose and sweep")
    check.add_argument("path", help="a version folder, or a design folder for its newest version")
    check.add_argument("--poses", help="poses JSON; without it, the bodies as modelled")
    check.add_argument("--clearance", type=float, default=0.3, help="flag gaps below this, mm")
    check.add_argument("--stability", action="store_true", help="also whether the assembly tips over, in every pose state (gravity along -z)")
    check.add_argument("--load", action="append", default=[], help="with --stability: x,y,z:N, or body@x,y,z:N to move with a body; repeatable")
    check.set_defaults(run=cmd_check_all)

    views = sub.add_parser("views", help="shaded render and cross-sections as PNG")
    views.add_argument("path")
    views.add_argument("--sections", help="planes like z=5,y=0,x=12.5 (default: the middle of each axis)")
    views.add_argument("--poses")
    views.add_argument("--pose", help="draw the bodies placed as in this pose")
    views.add_argument("--at", type=float, help="the sweep value to draw the pose at")
    views.set_defaults(run=cmd_views)

    print_ = sub.add_parser("print", help="print checks on a print-layout render, optional slicer run")
    print_.add_argument("path")
    print_.add_argument("--bed", default="250x210x220", help="WxDxH mm")
    print_.add_argument("--overhang", type=float, default=45.0, help="steepest printable overhang, degrees from vertical")
    print_.add_argument("--max-overhang-area", type=float, default=25.0, help="mm2 of steeper overhang tolerated per region")
    print_.add_argument("--max-bridge", type=float, default=15.0, help="longest flat bridge, mm")
    print_.add_argument("--narrow", type=float, default=6.0, help="overhang strips this narrow and under 1.5 mm tall print anyway (small holes, short chamfers), mm")
    print_.add_argument("--min-wall", type=float, default=0.8, help="thinnest wall, mm (two 0.4 mm lines)")
    print_.add_argument("--min-gap", type=float, default=0.3, help="smallest gap between separate bodies, mm")
    print_.add_argument("--slice", action="store_true", help="run PrusaSlicer for grams and time: the plate, then each body alone without and with supports")
    print_.add_argument("--load", action="append", type=_load_arg, default=[], metavar="BODY=X,Y,Z", help="a load in N as the body sits in the assembly; says whether it acts across the layers as printed, repeatable")
    print_.add_argument("--waive", help="waivers.json: judgement calls kept with a reason (an overhang, a slicer warning); physical defects are never waived")
    print_.set_defaults(run=cmd_print)

    export = sub.add_parser("export", help="STEP (via CadQuery's kernel) and 3MF of the rendered bodies, each read back; a zip to deliver")
    export.add_argument("path")
    export.add_argument("--step", action="store_true")
    export.add_argument("--3mf", dest="threemf", action="store_true")
    export.add_argument("--zip", action="store_true", help="also pack the deliverables and a manifest into <design>-v<N>.zip")
    export.set_defaults(run=cmd_export)

    guide = sub.add_parser("guide", help="print and assembly guide as guide.pdf in the version folder")
    guide.add_argument("path")
    guide.add_argument("--title", help="the cover's title (default: the design folder's name)")
    guide.add_argument("--steps", help="assembly steps as plain text, one step per paragraph")
    guide.set_defaults(run=cmd_guide)

    study = sub.add_parser("study", help="render and check the model once per value of one parameter, outside the versions")
    study.add_argument("model", help="model.scad, a CadQuery model.py or a SolidCraft model.json")
    study.add_argument("--design", required=True, help="the design folder; the study goes into its studies/<name>/<value>/")
    study.add_argument("--param", required=True, help=f"name=v1,v2,... (at most {MAX_STUDY_VALUES} values)")
    study.add_argument("--bodies", help="comma-separated body names (default: the BODIES list in the file, or every body of a SolidCraft design)")
    study.add_argument("-D", dest="define", action="append", default=[], help="name=value held for every value, repeatable")
    study.add_argument("--poses", help="poses JSON checked for every value; without it, the bodies as modelled")
    study.add_argument("--clearance", type=float, default=0.3, help="flag gaps below this, mm")
    study.add_argument("--section", help="the section plane of compare.png, like z=5 (default: the middle of z)")
    study.add_argument("--timeout", type=int, default=600, help="seconds per body")
    study.set_defaults(run=cmd_study)

    testpiece = sub.add_parser("testpiece", help="cut the bodies with a box, to print one joint or fit first")
    testpiece.add_argument("path")
    testpiece.add_argument("--box", required=True, help="x0,y0,z0,x1,y1,z1 in mm, where the bodies sit assembled")
    testpiece.add_argument("--bodies", help="comma-separated bodies to cut (default: every body the box reaches)")
    testpiece.add_argument("--clearance", type=float, default=0.3, help="flag gaps below this, mm")
    testpiece.set_defaults(run=cmd_testpiece)

    compare = sub.add_parser("compare", help="whether two solids (.stl, .3mf, .step) are the same shape")
    compare.add_argument("a", help="the reference solid, such as the OpenSCAD body's STL")
    compare.add_argument("b", help="the solid to prove, such as a body rebuilt in CadQuery")
    compare.add_argument("--tolerance", type=float, default=1.0, help="PASS below this symmetric difference, percent of A's volume")
    compare.add_argument("--samples", type=int, default=2000, help="points sampled on each surface for the deviation")
    compare.set_defaults(run=cmd_compare)

    spec = sub.add_parser("spec", help="whether each body's measured size, shells and mass meet the numbered requirements")
    spec.add_argument("path", help="a version folder, or a design folder for its newest version")
    spec.add_argument("--spec", required=True, help='requirements JSON: {"requirements": [{"id": "R1", "body": "base", "size": [160, 120, null]}]}')
    spec.set_defaults(run=cmd_spec)

    section = sub.add_parser("section", help="area, centroid, second moment and section modulus of each body's cut, and its holes")
    section.add_argument("path")
    section.add_argument("--at", help="planes like z=5,y=0 (default: the middle of each axis)")
    section.add_argument("--bodies", help="comma-separated bodies (default: all)")
    section.set_defaults(run=cmd_section)

    calc = sub.add_parser("calc", help="the hand checks of strength.md, worked out: beam, snap, pin, flex")
    calc.add_argument("kind", choices=sorted(CALC_NEEDS))
    calc.add_argument("--material", choices=sorted(MATERIALS), default="PLA")
    calc.add_argument("--force", type=float, help="N")
    calc.add_argument("--length", type=float, help="mm: the beam's span, the snap arm's or the blade's length")
    calc.add_argument("--rect", help="beam section B,H in mm, H in the direction of the load")
    calc.add_argument("--rod", help="beam section: a round rod's diameter, mm")
    calc.add_argument("--inertia", type=float, help="beam section: I in mm4, from cadkit.py section")
    calc.add_argument("--fibre", type=float, help="with --inertia: c, the farthest fibre, mm")
    calc.add_argument("--thick", type=float, help="mm: the snap arm's or the blade's thickness, in the direction it bends")
    calc.add_argument("--width", type=float, help="mm: the snap arm's width")
    calc.add_argument("--deflect", type=float, help="mm: how far the snap arm bends, the hook's depth")
    calc.add_argument("--taper", action="store_true", help="the snap arm tapers to half its thickness at the tip")
    calc.add_argument("--lead-angle", type=float, default=30.0, help="degrees: the snap hook's lead-in")
    calc.add_argument("--friction", type=float, default=0.4, help="printed on printed, 0.3 to 0.5")
    calc.add_argument("--diameter", type=float, help="mm: the pin's diameter")
    calc.add_argument("--planes", type=int, default=1, help="1: single shear; 2: a pin held on both sides")
    calc.add_argument("--bearing", type=float, help="mm: the wall length the pin bears on")
    calc.add_argument("--steel", action="store_true", help="a steel pin: check only the printed hole's bearing")
    calc.add_argument("--bend", type=float, help="degrees the blade bends")
    calc.add_argument("--across", action="store_true", help="the load pulls the layers apart: half strength")
    calc.add_argument("--cycled", action="store_true", help="held for months, hit, cycled or warm: safety factor 5, and the repeated strain limits")
    calc.add_argument("--fatigue", action="store_true", help="over about a million cycles (a gear tooth, a vibrating mount): safety factor 10, and the repeated strain limits")
    calc.set_defaults(run=cmd_calc)

    orient = sub.add_parser("orient", help="ranked ways to lay one body on the bed, with the place() line for each")
    orient.add_argument("path")
    orient.add_argument("--body", required=True)
    orient.add_argument("--top", type=int, default=3, help="how many to show, 1 to 10")
    orient.add_argument("--overhang", type=float, default=45.0, help="steepest printable overhang, degrees from vertical")
    orient.add_argument("--max-bridge", type=float, default=15.0, help="longest flat bridge, mm")
    orient.add_argument("--narrow", type=float, default=6.0, help="overhang strips this narrow and under 1.5 mm tall print anyway, mm")
    orient.set_defaults(run=cmd_orient)

    diff = sub.add_parser("diff", help="where each body gained and lost material against an earlier version")
    diff.add_argument("path", help="a version folder, or a design folder for its newest version")
    diff.add_argument("--against", help="the earlier version, like v3 (default: the one before)")
    diff.set_defaults(run=cmd_diff)

    fit = sub.add_parser("fit", help="how far one body moves inside another each way along each axis; LOOSE past twice the clearance")
    fit.add_argument("path")
    fit.add_argument("--pair", required=True, help="the moving body, then the one that holds it, like lid,box")
    fit.add_argument("--clearance", type=float, default=0.3, help="the designed gap per side, mm")
    fit.add_argument("--axes", default="xyz", type=lambda text: "".join(dict.fromkeys(a for a in text.lower() if a in "xyz")) or "xyz", help="the axes to probe, like xy (default: xyz)")
    fit.add_argument("--poses", help="poses JSON, to probe the bodies placed as in --pose")
    fit.add_argument("--pose", help="probe the bodies placed as in this pose")
    fit.add_argument("--at", type=float, help="the sweep value of --pose")
    fit.set_defaults(run=cmd_fit)

    stop = sub.add_parser("stop", help="follow one pose's sweep until the moving bodies first touch the others")
    stop.add_argument("path")
    stop.add_argument("--poses", required=True)
    stop.add_argument("--pose", required=True, help="the pose whose sweep to follow, from its from towards its to")
    stop.add_argument("--steps", type=int, default=STOP_STEPS, choices=range(2, MAX_SWEEP_STEPS + 1), metavar=f"2..{MAX_SWEEP_STEPS}", help="steps before the first contact is narrowed to 0.01")
    stop.set_defaults(run=cmd_stop)

    bores = sub.add_parser("bores", help="round holes and hexagons through every plane, against fdm.md's hardware table and across bodies")
    bores.add_argument("path")
    bores.add_argument("--bodies", help="comma-separated bodies (default: all)")
    bores.set_defaults(run=cmd_bores)

    belt = sub.add_parser("belt", help="whether a belt or chain loop over its pulleys closes on a whole number of teeth or links")
    belt.add_argument("--pulley", action="append", default=[], required=True, help="x,y,d with d the pitch diameter, mm; one per pulley, in order round the loop")
    belt.add_argument("--pitch", type=float, default=2.0, help="tooth or link pitch, mm (GT2: 2)")
    belt.add_argument("--even", action="store_true", help="a chain: an even number of links, without an offset link")
    belt.set_defaults(run=cmd_belt)

    hardware = sub.add_parser("hardware", help="the OpenSCAD cut for a screw hole, insert, nut trap or counterbore, sized from fdm.md's table")
    hardware.add_argument("size", help="M2, M2.5, M3, M4 or M5")
    hardware.add_argument("--kind", choices=HARDWARE_KINDS, default="clearance")
    hardware.add_argument("--axis", choices=("z", "x"), default="z", help="z: upright; x: along the bed, as a teardrop")
    hardware.add_argument("--depth", type=float, default=10.0, help="the hole's length from its entry, mm (the module's default)")
    hardware.add_argument("--name", help="the module's name (default like m3_clearance)")
    hardware.set_defaults(run=cmd_hardware)

    coupon = sub.add_parser("coupon", help="write and render fdm.md's fit-test coupon: three variants with 1, 2 and 3 notches")
    coupon.add_argument("model", help="the coupon's .scad, written here, like /mnt/user-data/workspace/<design>/coupon.scad")
    coupon.add_argument("--design", required=True, help="the coupon's own design folder")
    coupon.add_argument("--hardware", help="M2 to M5, with --kind")
    coupon.add_argument("--kind", choices=HARDWARE_KINDS, default="clearance")
    coupon.add_argument("--peg", type=float, help="a printed peg's d, mm, with --gap; the peg is a second body")
    coupon.add_argument("--gap", type=float, default=0.2, help="the peg's designed gap per side, mm")
    coupon.add_argument("--step", type=float, help="between variants, mm (default 0.2 for hardware, 0.1 for a peg)")
    coupon.add_argument("--axis", choices=("z", "x"), default="z", help="the hole's axis as the part prints it")
    coupon.add_argument("--depth", type=float, default=5.0, help="an insert hole's depth: the insert's length + 1, mm")
    coupon.set_defaults(run=cmd_coupon)

    robust = sub.add_parser("robust", help="render each top-level size 10%% either side and name the ones that break a render, a shell count or a pose")
    robust.add_argument("model", help="model.scad, a CadQuery model.py or a SolidCraft model.json")
    robust.add_argument("--design", required=True, help="the design folder; the trials go into studies/robust")
    robust.add_argument("--params", help="comma-separated sizes to try (default: every top-level number, up to 12)")
    robust.add_argument("--percent", type=float, default=10.0)
    robust.add_argument("--poses", help="poses JSON, checked at every value")
    robust.add_argument("--clearance", type=float, default=0.3)
    robust.add_argument("--bodies", help="comma-separated body names (default: the BODIES list in the file, or every body of a SolidCraft design)")
    robust.add_argument("-D", dest="define", action="append", default=[], help="name=value held for every trial, repeatable")
    robust.add_argument("--timeout", type=int, default=600, help="seconds per body")
    robust.set_defaults(run=cmd_robust)

    fea = sub.add_parser("fea", help="a linear static stress field of one body (gmsh and CalculiX), printed beside calc's hand figure")
    fea.add_argument("path", help="a version folder")
    fea.add_argument("--body", required=True)
    fea.add_argument("--fix", action="append", required=True, help="a region held still, like x<1 or z<0.5&y>10, in mm as the model draws the body, repeatable")
    fea.add_argument("--load", action="append", required=True, help="region:fx,fy,fz in N spread over the region's nodes, like 'x>79:0,0,-5', repeatable")
    fea.add_argument("--calc", help="calc's arguments for the same load, like 'beam --force 5 --length 79 --rect 10,4': its material, layers and factor are fea's too")
    fea.add_argument("--size", type=float, help="element size, mm (default a third of the body's smallest size, 0.5 to 5)")
    fea.add_argument("--timeout", type=int, default=600, help="seconds for CalculiX")
    fea.set_defaults(run=cmd_fea)

    face = sub.add_parser("face", help="what the face of a body at a point is: a hole, a round outside or a flat face, and its size")
    face.add_argument("path", help="a version folder, or a design folder for its newest version")
    face.add_argument("--body", required=True)
    face.add_argument("--at", required=True, help="x,y,z of the point, mm as the assembled model draws the body")
    face.add_argument("--normal", help="x,y,z of the way the face looks, to tell two faces apart at their edge")
    face.set_defaults(run=cmd_face)
    return parser


def _signed(argv: list[str]) -> list[str]:
    """*argv* with a value such as -5,0,2 joined to the flag before it: argparse takes it for a flag of its own."""
    joined: list[str] = []
    for text in argv:
        if joined and re.fullmatch(r"--[a-z-]+", joined[-1]) and re.fullmatch(r"-[\d.]+(?:,-?[\d.]+)+", text):
            joined[-1] += f"={text}"
        else:
            joined.append(text)
    return joined


def main(argv: list[str] | None = None) -> int:
    args = _parser().parse_args(_signed(sys.argv[1:] if argv is None else argv))
    try:
        return args.run(args)
    except Failed as exc:
        print(f"FAIL: {exc}", file=sys.stderr)
        return 1
    except Unusable as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    os.environ.setdefault("MPLBACKEND", "Agg")
    sys.exit(main())
