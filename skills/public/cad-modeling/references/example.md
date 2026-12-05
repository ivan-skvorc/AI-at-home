# Worked example: a box with a lift-off lid

Two bodies in the house convention, then what cadkit prints when the model is
right and when it is broken. The lid's lip drops into the opening with a
sliding gap of 0.25 mm per side.

```openscad
// Box with a lift-off lid, v1: first draft
part = "all";
layout = "assembled";
BODIES = ["box", "lid"];
$fn = 48;

box_l = 60; box_w = 40; box_h = 30;    // outside of the box
wall = 2; floor_t = 2;
lid_t = 2; lip_h = 6; lip_wall = 1.6;  // the lip drops into the opening
slip = 0.25;  // gap per side, lip in the opening
seat = 0.2;   // lid drawn this far above the rim; in use it rests on it
join = 0.2;   // the lip reaches this far into the lid plate

in_l = box_l - 2 * wall; in_w = box_w - 2 * wall;
lip_l = in_l - 2 * slip; lip_w = in_w - 2 * slip;
lid_z = box_h + seat;                 // underside of the lid plate
floor_gap = lid_z - lip_h - floor_t;  // lip bottom to box floor
assert(slip > 0, "the lip needs a gap to the opening");
assert(floor_gap > 1, "the lip reaches the floor");
assert(min(wall, lip_wall, lid_t) >= 0.8, "a wall under 0.8 mm");
echo(inside = [in_l, in_w, box_h - floor_t], lip = [lip_l, lip_w], floor_gap = floor_gap);

module box() difference() {
  cube([box_l, box_w, box_h]);
  translate([wall, wall, floor_t]) cube([in_l, in_w, box_h]);  // out through the top
}

module lid() translate([0, 0, lid_z]) {  // seated
  cube([box_l, box_w, lid_t]);
  translate([wall + slip, wall + slip, -lip_h]) difference() {
    cube([lip_l, lip_w, lip_h + join]);
    translate([lip_wall, lip_wall, -1]) cube([lip_l - 2 * lip_wall, lip_w - 2 * lip_wall, lip_h + 2]);
  }
}

module place(name) {  // print: the lid turns over beside the box, plate down
  if (layout != "print") children();
  else if (name == "lid") translate([2 * box_l + 10, 0, lid_z + lid_t]) rotate([0, 180, 0]) children();
  else children();
}

if (part == "box" || part == "all") place("box") box();
if (part == "lid" || part == "all") place("lid") lid();
```

`echo()` values land in `report.json` under `echo`. A failed `assert()` stops
the render with its message. Save the poses as `poses.json`; the lift runs past
the 6 mm lip:

```json
{"poses": [
  {"name": "seated"},
  {"name": "lid lifts out", "sweep": {"body": "lid", "direction": [0, 0, 1], "from": 0, "to": 10, "steps": 11}}
], "ignore": [], "tolerance_mm3": 0.01}
```

```bash
python3 /mnt/skills/public/cad-modeling/scripts/cadkit.py render /mnt/user-data/workspace/box/model.scad --design /mnt/user-data/outputs/box --print-layout
python3 /mnt/skills/public/cad-modeling/scripts/cadkit.py check /mnt/user-data/outputs/box --poses /mnt/user-data/workspace/box/poses.json --clearance 0.2
python3 /mnt/skills/public/cad-modeling/scripts/cadkit.py print /mnt/user-data/outputs/box --slice
```

Right, all three exit 0 (lines picked from each answer):

```text
v1: 2/2 bodies rendered in 0.1 s -> /mnt/user-data/outputs/box/v1
  box: 60 x 40 x 30 mm, vol 15552 mm3, ~19.3 g solid PLA, 28 triangles
  lid: 60 x 40 x 8 mm, vol 6485.8 mm3, ~8 g solid PLA, 44 triangles
  smallest gap: 0.2 mm, box / lid at [seated]
  PASS: no overlap in any state
  PASS: prints without supports on this layout
```

One shell per body, no `CLASH`, and the smallest gap is the `seat` drawn.
`--clearance` is the smallest designed gap, so a tighter one shows as `tight`.
The `slicer:` line said about 25 g and 2 h.

Broken: the lid drawn into the rim (`-D seat=-0.5`). Render exits 1, check
fails the seated pose and the first lift state:

```text
  CLASH as modelled: box / lid overlap 192.0 mm3 at x 0.0..60.0 y 0.0..40.0 z 29.5..30.0
  CLASH box / lid at [seated]: 192.0 mm3 at x 0.0..60.0 y 0.0..40.0 z 29.5..30.0
  FAIL: 2 overlaps
```

Broken: the lip 0.1 mm short of the plate (`-D join=-0.1`). Render exits 0, so
read the shells. `-D join=0` meets the plate exactly and merges, but
`-D join=0 -D lip_h=6.3` misses it by rounding and gives 2 shells: overlap.

```text
  lid: 60 x 40 x 8 mm, vol 6457.7 mm3, ~8 g solid PLA, 2 separate shells, 44 triangles
```

A value that breaks an `assert()` (`-D slip=-0.3`) exits 2:

```text
  box: ERROR ERROR: Assertion '(slip > 0)' failed: "the lip needs a gap to the opening" in file model.scad, line 18; Current top level object is empty.
```

For an editable STEP of the lid, see `cadquery.md`.
