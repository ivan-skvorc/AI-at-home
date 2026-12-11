# Worked examples: a box with a lift-off lid, a knob, a rounded tray

Two bodies in the house convention, then what cadkit prints when the model is
right and when it is broken. The lid's lip drops into the opening with a
sliding gap of 0.25 mm per side. After it, a turned part (a knob) and a tray
whose edges are rounded in 2D.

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

A value that breaks an `assert()` (`-D slip=-0.3`) stops render before it
makes a version, and exits 2:

```text
ERROR: model.scad does not parse, so no version was made: Assertion '(slip > 0)' failed: "the lip needs a gap to the opening" in file model.scad, line 18. Fix it, then render again.
```

For an editable STEP of the lid, see `cadquery.md`.

## A round part: a knob

Build a round body round, never from boxes: draw its profile at x >= 0 and
`rotate_extrude()` it, and cut round features with `cylinder`. The bore is
blind, so the top stays closed, and `spec` counts that:

```openscad
// Knob for a 6 mm round shaft, v1: first draft
part = "all";
layout = "assembled";
BODIES = ["knob"];
$fn = 64;

grip_d = 30;    // [20:2:40] grip diameter
grip_h = 16;    // [10:1:24]
flutes = 12;    // [6:1:24] grooves round the grip, a count
skirt_d = 36; skirt_t = 3;  // the flange at the bottom
shaft_d = 6; fit = 0.15;    // fit: gap per side on the shaft
cap_t = 2;      // the bore stops this far under the top

bore_d = shaft_d + 2 * fit;
assert(grip_d >= 20 && grip_d <= 40, "grip_d is 20 to 40");
assert(flutes == floor(flutes) && flutes >= 6 && flutes <= 24, "flutes is a whole number, 6 to 24");
assert(skirt_d > grip_d && grip_d - bore_d >= 8, "skirt wider than the grip, walls of 4 mm round the bore");
echo(bore_d = bore_d);

module knob() difference() {
  // Profile in x >= 0, turned about z: skirt, a 45 degree step, the grip.
  rotate_extrude() polygon([[0, 0], [skirt_d / 2, 0], [skirt_d / 2, skirt_t], [grip_d / 2, skirt_t + (skirt_d - grip_d) / 2], [grip_d / 2, grip_h], [0, grip_h]]);
  for (i = [0 : flutes - 1]) rotate([0, 0, i * 360 / flutes])
    translate([grip_d / 2 + 1, 0, skirt_t + 4]) cylinder(d = 4, h = grip_h);
  translate([0, 0, -1]) cylinder(d = bore_d, h = grip_h - cap_t + 1);  // blind, from below
}

if (part == "knob" || part == "all") knob();
```

```json
{"requirements": [
  {"id": "R1", "body": "knob", "size": [36, 36, 16], "through_holes": 0},
  {"id": "R2", "body": "knob", "at": "z=8", "holes": [{"d": 6.3, "centre": [0, 0]}], "exact": true}
]}
```

```text
  knob: 36 x 36 x 16 mm, vol 11990.7 mm3, ~14.9 g solid PLA, 1868 triangles
  SPEC OK   R1 knob 0 through-hole(s) (want 0)
  SPEC OK   R2 knob hole d6.3 at (0, 0) @ z=8: d6.30 at (0.0, 0.0) (within 0.2 mm)
```

Broken: the bore through the top (`-D cap_t=-1`). It now cuts 2 mm more, so
the volume falls by pi x 6.3^2 x 2 / 4 = 62.3 mm3 before the render says so:

```text
  since v1: knob reshaped inside the same box (centre of mass z -0.04 mm), vol -62.3 mm3
  SPEC FAIL R1 knob 1 through-hole(s) (want 0)
```

## Round edges: a tray

Round the edges you see from above in 2D, before the extrude: the outline keeps
its size, the render stays fast, and the same outline moved in by the wall cuts
a pocket whose wall is even round the corners:

```openscad
// Tray with round corners, v1: first draft
part = "all";
layout = "assembled";
BODIES = ["tray"];
$fn = 48;

tray_l = 90;    // [40:5:160]
tray_w = 60;    // [30:5:120]
tray_h = 25; wall = 2; floor_t = 2;
r = 8;          // [3:1:20] outside corner radius; the inside follows at r - wall

assert(tray_l >= 40 && tray_l <= 160, "tray_l is 40 to 160");
assert(tray_w >= 30 && tray_w <= 120, "tray_w is 30 to 120");
assert(r >= 3 && r <= 20 && r > wall && 2 * r < min(tray_l, tray_w), "r is 3 to 20, more than the wall, and fits the tray");
echo(inside_r = r - wall);

// The outline with round corners: shrink with sharp corners, grow back with round ones.
// offset(delta = -inset) moves it in evenly, so the wall keeps its thickness round the corners.
module outline(inset = 0) offset(delta = -inset) offset(r = r) offset(delta = -r) square([tray_l, tray_w]);

module tray() difference() {
  linear_extrude(tray_h) outline();
  translate([0, 0, floor_t]) linear_extrude(tray_h) outline(wall);  // out through the top
}

if (part == "tray" || part == "all") tray();
```

```text
  tray: 90 x 60 x 25 mm, vol 23566.1 mm3, ~29.2 g solid PLA, 412 triangles
```

The size is the one drawn: the rounding took the corners, not the length.
