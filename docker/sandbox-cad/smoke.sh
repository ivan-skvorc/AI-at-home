#!/usr/bin/env bash
# Smoke test of the CAD sandbox image (FORK.md §58).
#
# Runs the cad-modeling skill's cadkit.py through its whole loop (render, check,
# views, print --slice, export --step --3mf, testpiece, guide, export --zip,
# study, compare, cycle, which runs render to print in one command, the
# geometry checks fit, stop, bores, belt and diff, face, and the generated parts
# hardware, coupon and robust, fea, a load on print, render's parse refusal,
# the defect it makes of a misspelt argument, the error it makes of a shape
# OpenSCAD left out, the closed solid it makes of a chamfered hole, and print on a
# threaded bolt within the memory limit) on a small two-body model, export on
# bodies made of several shells, and the skill's worked example
# (references/example.md and its rounded tray, with the
# CadQuery lid of references/cadquery.md), the BOSL2 gear pair of
# references/bosl2.md, cadquery.md's CadQuery design and solidcraft.md's
# SolidCraft design, through cycle and export, as the pages write them, inside the
# image, the way the agent runs it in a per-thread container: the repo's
# skills mounted read-only at /mnt/skills, a scratch directory at
# /mnt/user-data, the shell as uid 1000 without capabilities, and the default
# sandbox memory and CPU caps (two CPUs: render takes two CadQuery bodies at a
# time from the cgroup quota, and OpenSCAD's one by one). It fails on any exit
# status the step does not expect, and on a missing output file.
#
# Usage: docker/sandbox-cad/smoke.sh [IMAGE] [REPO_ROOT]
#   IMAGE      default deerflow-sandbox-cad:local (make sandbox-cad-image)
#   REPO_ROOT  default the checkout this script lives in
#
# --entrypoint bypasses the image's run.sh, so the AIO services (browser, VNC,
# Jupyter) do not start and the run needs no published port. --network none
# shows the loop needs nothing from the network once the image is built.
set -euo pipefail

image="${1:-deerflow-sandbox-cad:local}"
repo_root="${2:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
skills="$repo_root/skills"
cadkit=/mnt/skills/public/cad-modeling/scripts/cadkit.py

if [[ ! -f "$skills/public/cad-modeling/scripts/cadkit.py" ]]; then
  echo "ERROR: $skills/public/cad-modeling/scripts/cadkit.py not found; pass the repository root as the second argument." >&2
  exit 2
fi
if ! docker image inspect "$image" >/dev/null 2>&1; then
  echo "ERROR: image $image not found; build it with make sandbox-cad-image." >&2
  exit 2
fi

work="$(mktemp -d)"
# The thread directories are world-writable in the real sandbox
# (Paths.ensure_thread_dirs), because the container's shell is not the host user.
chmod 0777 "$work"
mkdir -m 0777 "$work/workspace" "$work/outputs"

cleanup() {
  # Files written by uid 1000 may not be removable by the host user (a CI
  # runner is uid 1001), so a container of the same uid removes them first.
  docker run --rm --network none --user 1000:1000 --entrypoint bash \
    -v "$work:/mnt/user-data" "$image" -c 'rm -rf /mnt/user-data/outputs/* /mnt/user-data/workspace/*' >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

# A plate with a through hole and a headed pin that sits in it with 0.5 mm of
# radial and vertical clearance. The print layout lays the pin head-down beside
# the plate, so both bodies print flat without supports.
cat > "$work/workspace/model.scad" <<'SCAD'
// Smoke pin and plate, v1: first draft
part = "all";
layout = "assembled";
BODIES = ["plate", "pin"];
$fn = 48;

plate_l = 40; plate_w = 30; plate_t = 5;
pin_d = 6; head_d = 10; head_t = 2;
gap = 0.5;  // radial and vertical clearance of the pin

module plate() difference() {
  cube([plate_l, plate_w, plate_t]);
  translate([20, 15, -1]) cylinder(d = pin_d + 2 * gap, h = plate_t + 2);
  // A 0.4 mm chamfer on the hole's bed edge, so the squashed first layer does not close it.
  translate([20, 15, -0.01]) cylinder(d1 = pin_d + 2 * gap + 0.8, d2 = pin_d + 2 * gap, h = 0.41);
}

// Seated: the head floats `gap` above the plate.
module pin() translate([20, 15, gap]) {
  cylinder(d = pin_d, h = plate_t);
  translate([0, 0, plate_t]) cylinder(d = head_d, h = head_t);
}

module place(name) {
  if (layout != "print") children();
  else if (name == "pin") translate([40, 30, plate_t + head_t + gap]) rotate([180, 0, 0]) children();
  else children();
}

if (part == "plate" || part == "all") place("plate") plate();
if (part == "pin"   || part == "all") place("pin")   pin();
SCAD

# "lifted out" slides the pin up and clear; "pushed through" drives the head
# into the plate on purpose, so check must find a clash and exit 1.
cat > "$work/workspace/poses.json" <<'JSON'
{
  "poses": [
    {"name": "seated"},
    {"name": "lifted out", "sweep": {"body": "pin", "direction": [0, 0, 1], "from": 0, "to": 12, "steps": 5}}
  ],
  "ignore": [],
  "tolerance_mm3": 0.01
}
JSON
cat > "$work/workspace/clash.json" <<'JSON'
{"poses": [{"name": "pushed through", "place": {"pin": [{"translate": [0, 0, -2]}]}}], "ignore": [], "tolerance_mm3": 0.01}
JSON
# Bodies whose STEP is more than one shell: two loose cubes, and a cube held in
# a closed cavity, which must stay a solid of its own rather than a second void.
cat > "$work/workspace/pieces.scad" <<'SCAD'
part = "all";
BODIES = ["pair", "captive"];
if (part == "pair" || part == "all") { cube(5); translate([10, 0, 0]) cube(5); }
if (part == "captive" || part == "all") translate([20, 0, 0]) { difference() { cube(12); translate([2, 2, 2]) cube(8); } translate([4, 4, 4]) cube(4); }
SCAD
# A CadQuery body with every edge filleted: where three fillets meet, its mesh has triangles with two corners on one point.
cat > "$work/workspace/rounded.py" <<'PY'
import cadquery as cq

part = "all"
layout = "assembled"
BODIES = ["case"]


def build(name):
    return cq.Workplane("XY").box(30, 20, 10).edges().fillet(2)
PY
# A model whose assert fails: render's parse pass refuses it before a version folder exists (roadmap item 78).
cat > "$work/workspace/broken.scad" <<'SCAD'
part = "all";
BODIES = ["block"];
slip = -0.2;
assert(slip > 0, "the lip needs a gap to the opening");
cube(10);
SCAD
# A misspelt argument, which OpenSCAD ignores with a warning and exit 0: render calls it a defect.
cat > "$work/workspace/typo.scad" <<'SCAD'
part = "all";
BODIES = ["peg"];
cylinder(diameter = 5, h = 8);
SCAD
# A profile that crosses the axis beside a shape that does not: OpenSCAD leaves the revolve out and exits 0, and render
# calls the body an error.
cat > "$work/workspace/lost.scad" <<'SCAD'
part = "all";
BODIES = ["knob"];
cube([30, 30, 3]);
translate([15, 15, 3]) rotate_extrude($fn = 48) translate([-1, 0]) square([6, 10]);
SCAD
# A hole cut in 2D and its chamfer cut in 3D: OpenSCAD's STL has triangles that enclose nothing where they meet, and
# is no closed solid until render takes them out.
cat > "$work/workspace/chamfer.scad" <<'SCAD'
part = "all";
BODIES = ["plate"];
difference() {
  linear_extrude(7) difference() { square([45, 38]); translate([17.5, 11.75]) circle(d = 5.3, $fn = 24); }
  translate([17.5, 11.75, -0.01]) cylinder(d1 = 6.1, d2 = 5.3, h = 0.41, $fn = 24);
}
SCAD
# A threaded bolt: print's wall check must fit the memory limit, which it does only while trimesh casts its rays with
# embreex. Its thread is an overhang and its crests are thin, so print exits 1, and 137 when the kernel stops it.
cat > "$work/workspace/bolt.scad" <<'SCAD'
include <BOSL2/std.scad>
include <BOSL2/threading.scad>
part = "all";
BODIES = ["bolt"];
cylinder(d = 15, h = 5.3, $fn = 6);
up(5) threaded_rod(d = 8, l = 60, pitch = 1.25, anchor = BOT, $fn = 64);
SCAD
cat > "$work/workspace/steps.md" <<'STEPS'
1. Lay the plate flat.

2. Drop the pin through the hole, head up. It should turn freely.
STEPS
chmod 0666 "$work"/workspace/*

failures=0

# run_step <expected exit> <label> <cadkit arguments...>
run_step() {
  local expected="$1" label="$2"
  shift 2
  local status=0
  echo "== $label (expect exit $expected)"
  docker run --rm --network none \
    --user 1000:1000 --cap-drop=ALL --security-opt no-new-privileges \
    --memory 2g --cpus 2 --pids-limit 512 \
    -e HOME=/tmp -e MPLBACKEND=Agg \
    -v "$skills:/mnt/skills:ro" -v "$work:/mnt/user-data" \
    -w /mnt/user-data/workspace \
    --entrypoint python3 "$image" "$cadkit" "$@" || status=$?
  if [[ "$status" != "$expected" ]]; then
    echo "FAIL: $label exited $status, expected $expected" >&2
    failures=$((failures + 1))
  fi
}

design=/mnt/user-data/outputs/design
run_step 0 "render" render model.scad --design "$design" --print-layout
run_step 0 "check poses" check "$design" --poses poses.json --clearance 0.3
run_step 1 "check a pose that clashes" check "$design" --poses clash.json
run_step 0 "views" views "$design" --sections z=2.5,x=20
# Slices the plate, then each body alone and with supports; the plate lies flat, so a load pressing it down passes.
run_step 0 "print --slice with a load on the plate" print "$design" --slice --load plate=0,0,-20
run_step 0 "export --step --3mf" export "$design" --step --3mf
# The pin and the plate around its hole, to print the fit first.
run_step 0 "testpiece" testpiece "$design" --box 12,7,0,28,23,8
run_step 0 "guide" guide "$design" --steps steps.md
# Reads every STL, STEP and the 3MF back, then packs them with the guide and the test pieces.
run_step 0 "export --zip" export "$design" --zip
run_step 0 "study two values" study model.scad --design "$design" --param gap=0.5,0.4 --poses poses.json
run_step 0 "compare an STL with its STEP" compare "$design/v1/pin.stl" "$design/v1/pin.step"
run_step 1 "compare two different bodies" compare "$design/v1/pin.stl" "$design/v1/plate.step"
run_step 2 "render a missing file" render missing.scad --design "$design"
run_step 2 "render a model whose assert fails" render broken.scad --design "$design"
run_step 1 "render a misspelt argument" render typo.scad --design /mnt/user-data/outputs/typo
run_step 2 "render a body that lost a shape" render lost.scad --design /mnt/user-data/outputs/lost
run_step 0 "render a hole chamfered in 3D" render chamfer.scad --design /mnt/user-data/outputs/chamfer
run_step 0 "render a bolt" render bolt.scad --design /mnt/user-data/outputs/bolt
run_step 1 "print a bolt within the memory limit" print /mnt/user-data/outputs/bolt
run_step 0 "render bodies in pieces" render pieces.scad --design /mnt/user-data/outputs/pieces
run_step 0 "export bodies in pieces" export /mnt/user-data/outputs/pieces --step --3mf --zip
run_step 0 "render a body rounded on every edge" render rounded.py --design /mnt/user-data/outputs/rounded
run_step 0 "export the rounded body" export /mnt/user-data/outputs/rounded --step --3mf
# One command for render, spec, check --stability, views and print, with poses.json beside the model.
run_step 0 "cycle" cycle model.scad --design /mnt/user-data/outputs/cycle
# The checks that need more geometry (roadmap item 76): the pin's play in its hole, the stop of its lift, the
# plate's bores, a belt loop, and a pin drawn in the air; diff runs on the worked example's two versions below.
run_step 0 "fit the pin in its hole" fit "$design" --pair pin,plate --clearance 0.5
run_step 0 "stop: nothing stops the lift" stop "$design" --poses poses.json --pose "lifted out"
run_step 0 "bores" bores "$design"
run_step 0 "belt" belt --pulley 0,0,12.73 --pulley 60,0,12.73
run_step 0 "render a pin drawn in the air" render model.scad --design /mnt/user-data/outputs/floating -D gap=3
run_step 1 "check finds the pin floating" check /mnt/user-data/outputs/floating
# The parts cadkit writes (roadmap item 77): a nut trap along the bed, its fit coupon, and the model's sizes at +-10%.
run_step 0 "hardware: an M3 nut trap along the bed" hardware M3 --kind nut-trap --axis x
run_step 0 "coupon: three M3 nut traps" coupon coupon.scad --design /mnt/user-data/outputs/coupon --hardware M3 --kind nut-trap
run_step 0 "print the coupon" print /mnt/user-data/outputs/coupon
run_step 0 "robust: gap and plate_t at +-10%" robust model.scad --design "$design" --params gap,plate_t --poses poses.json --clearance 0.3
# Strength where no calc case fits (roadmap item 78): the plate held at one end and pressed at the other, solved by
# gmsh and CalculiX beside calc's beam figure.
run_step 0 "fea: the plate as a cantilever" fea "$design" --body plate --fix 'x<1' --load 'x>39:0,0,-5' --calc 'beam --force 5 --length 39 --rect 30,5'

# The worked example, taken from the pages the agent reads: the model and poses
# of example.md, cadquery.md's lid, which writes box/v1/lid-cq.step itself,
# example.md's tray, whose edges are rounded in 2D, bosl2.md's gear pair,
# which includes the BOSL2 library installed in the image, cadquery.md's
# box and lid as a CadQuery design, with example.md's poses, and solidcraft.md's
# command files, which solidcraft-cli builds and changes.
pages=/mnt/skills/public/cad-modeling/references
box=/mnt/user-data/workspace/box
tray=/mnt/user-data/workspace/tray
gears=/mnt/user-data/workspace/gears
cqbox=/mnt/user-data/workspace/cqbox
scbox=/mnt/user-data/workspace/scbox
if ! docker run --rm --network none --user 1000:1000 -v "$skills:/mnt/skills:ro" -v "$work:/mnt/user-data" \
  --entrypoint python3 "$image" -c '
import pathlib, re, sys
pages, box, tray, gears, cqbox, scbox = (pathlib.Path(arg) for arg in sys.argv[1:7])
box.mkdir()
tray.mkdir()
gears.mkdir()
cqbox.mkdir()
scbox.mkdir()
def block(page, language, index=0):
    return re.findall(rf"```{language}\n(.*?)```", (pages / page).read_text(), flags=re.DOTALL)[index]
(box / "model.scad").write_text(block("example.md", "openscad"))
(box / "poses.json").write_text(block("example.md", "json"))
(box / "lid_cq.py").write_text(block("cadquery.md", "python", 1))
(tray / "model.scad").write_text(block("example.md", "openscad", 2))
(gears / "model.scad").write_text(block("bosl2.md", "openscad", 1))
(gears / "poses.json").write_text(block("bosl2.md", "json"))
(cqbox / "model.py").write_text(block("cadquery.md", "python"))
(cqbox / "poses.json").write_text(block("example.md", "json"))
(scbox / "build.json").write_text(block("solidcraft.md", "json"))
(scbox / "change-1.json").write_text(block("solidcraft.md", "json", 1))
(scbox / "poses.json").write_text(block("example.md", "json"))
' "$pages" "$box" "$tray" "$gears" "$cqbox" "$scbox"; then
  echo "FAIL: the worked example's blocks could not be read from $pages" >&2
  failures=$((failures + 1))
fi
run_step 0 "render the worked example" render "$box/model.scad" --design /mnt/user-data/outputs/box --print-layout
run_step 0 "check the worked example's poses" check /mnt/user-data/outputs/box --poses "$box/poses.json" --clearance 0.2
echo "== rebuild the worked example's lid in CadQuery (expect exit 0)"
if ! docker run --rm --network none --user 1000:1000 --cap-drop=ALL --security-opt no-new-privileges \
  --memory 2g --pids-limit 512 -e HOME=/tmp -v "$work:/mnt/user-data" --entrypoint python3 "$image" "$box/lid_cq.py"; then
  echo "FAIL: cadquery.md's template did not run" >&2
  failures=$((failures + 1))
fi
run_step 0 "compare the CadQuery lid with its render" compare /mnt/user-data/outputs/box/v1/lid.stl /mnt/user-data/outputs/box/v1/lid-cq.step
# example.md's first broken way: the lid drawn 0.5 mm into the rim clashes.
run_step 1 "render the worked example with the lid in the rim" render "$box/model.scad" --design /mnt/user-data/outputs/box -D seat=-0.5
run_step 0 "diff the worked example's two versions" diff /mnt/user-data/outputs/box
run_step 0 "render the rounded tray" render "$tray/model.scad" --design /mnt/user-data/outputs/tray
# bosl2.md's gear pair: BOSL2 from the image's library folder, its poses beside it, the backlash as the clearance.
run_step 0 "cycle the BOSL2 gear pair" cycle "$gears/model.scad" --design /mnt/user-data/outputs/gears --clearance 0.1
# cadquery.md's design: each body built in a child python3, its STL and exact STEP; export keeps that STEP.
run_step 0 "cycle the CadQuery box and lid" cycle "$cqbox/model.py" --design /mnt/user-data/outputs/cqbox --clearance 0.2
run_step 0 "export the CadQuery design's exact STEP" export /mnt/user-data/outputs/cqbox --step --zip
# What the user marks in the preview (roadmap item 83): a rounded corner of the box, read from that STEP.
run_step 0 "face: a rounded corner of the CadQuery box" face /mnt/user-data/outputs/cqbox --body box --at=28.83,18.83,15
# solidcraft.md's design: solidcraft-cli builds and changes model.json, cadkit renders each version from it.
# run_solidcraft <label> <solidcraft-cli arguments...>
run_solidcraft() {
  local label="$1"
  shift
  echo "== $label (expect exit 0)"
  if ! docker run --rm --network none --user 1000:1000 --cap-drop=ALL --security-opt no-new-privileges \
    --memory 2g --cpus 2 --pids-limit 512 -e HOME=/tmp -v "$work:/mnt/user-data" --entrypoint solidcraft-cli "$image" "$@"; then
    echo "FAIL: $label" >&2
    failures=$((failures + 1))
  fi
}
run_solidcraft "build the SolidCraft box and lid" run "$scbox/build.json" --save "$scbox/model.json" --param-check strict --quiet
run_step 0 "cycle the SolidCraft box and lid" cycle "$scbox/model.json" --design /mnt/user-data/outputs/scbox --clearance 0.2
run_solidcraft "change the SolidCraft design" run "$scbox/change-1.json" --in "$scbox/model.json" --save "$scbox/model.json" --param-check strict --quiet
run_step 0 "cycle the changed SolidCraft design" cycle "$scbox/model.json" --design /mnt/user-data/outputs/scbox --clearance 0.2
run_step 0 "export the SolidCraft design's exact STEP" export /mnt/user-data/outputs/scbox --step --zip

version="$work/outputs/design/v1"
for file in model.scad plate.stl pin.stl assembly.glb report.json check.json \
  views/shaded.png views/sections.png plate.step pin.step bodies.3mf \
  print/plate.stl print/pin.stl print/report.json print/print.json print/print.gcode bores.json \
  test/plate.stl test/pin.stl test/test.json test/report.json guide.pdf export.json \
  design-v1.zip pin.compare.json plate.compare.json \
  ../studies/gap/0.5/plate.stl ../studies/gap/0.4/pin.stl ../studies/gap/study.json ../studies/gap/compare.png \
  ../studies/robust/robust.json ../studies/robust/plate_t_4/plate.stl \
  ../../coupon/v1/coupon.stl ../../coupon/v1/print/print.json fea/plate/fea.json fea/plate/fea.png fea/plate/fea.inp \
  ../../pieces/v1/pair.step ../../pieces/v1/captive.step ../../pieces/v1/pieces-v1.zip \
  ../../rounded/v1/case.step ../../rounded/v1/bodies.3mf \
  ../../cycle/v1/check.json ../../cycle/v1/stability.json ../../cycle/v1/views/shaded.png ../../cycle/v1/print/print.json \
  ../../box/v1/lid.stl ../../box/v1/print/lid.stl ../../box/v1/check.json ../../box/v1/lid-cq.compare.json ../../box/v2/report.json \
  ../../tray/v1/tray.stl ../../gears/v1/pinion.stl ../../gears/v1/wheel.stl ../../gears/v1/check.json \
  ../../cqbox/v1/model.py ../../cqbox/v1/box.step ../../cqbox/v1/lid.step ../../cqbox/v1/print/lid.stl \
  ../../cqbox/v1/check.json ../../cqbox/v1/cqbox-v1.zip \
  ../../scbox/v1/model.json ../../scbox/v2/box.step ../../scbox/v2/lid.step ../../scbox/v2/print/lid.stl \
  ../../scbox/v2/check.json ../../scbox/v2/scbox-v2.zip; do
  if [[ ! -s "$version/$file" ]]; then
    echo "FAIL: v1/$file is missing or empty" >&2
    failures=$((failures + 1))
  fi
done
# A study and a failed render make no version folder.
if [[ "$(ls "$work/outputs/design" | tr '\n' ' ')" != "studies v1 " ]]; then
  echo "FAIL: the design folder holds $(ls "$work/outputs/design" | tr '\n' ' '), not just studies and v1" >&2
  failures=$((failures + 1))
fi
# The zip holds the delivery, named relative to the version folder, and its manifest.
if ! docker run --rm --network none --user 1000:1000 -v "$work:/mnt/user-data:ro" --entrypoint python3 "$image" -c '
import json, sys, zipfile
archive = zipfile.ZipFile("/mnt/user-data/outputs/design/v1/design-v1.zip")
names = set(archive.namelist())
missing = {"print/plate.stl", "print/pin.stl", "plate.step", "bodies.3mf", "model.scad", "guide.pdf", "test/pin.stl", "manifest.json"} - names
manifest = json.loads(archive.read("manifest.json"))
assert not missing, f"missing {sorted(missing)}"
assert {item["path"] for item in manifest["files"]} | {"manifest.json"} == names, "the manifest does not list the zip"
assert manifest["checks"]["export"]["mismatches"] == 0 and manifest["print"]["filament_g"], manifest["checks"]
'; then
  echo "FAIL: design-v1.zip does not hold the delivery" >&2
  failures=$((failures + 1))
fi

if [[ "$failures" -gt 0 ]]; then
  echo "CAD image smoke test: $failures failure(s) on $image" >&2
  exit 1
fi
echo "CAD image smoke test passed on $image"
