# BOSL2: gears, threads and rounded edges

The CAD image installs BOSL2 v2.0.791 (BSD-2-Clause) in OpenSCAD's library
folder. It is the only library you may include: everything else in `model.scad`
is code you wrote. Include it in `model.scad` itself: with `use`, or only in a
helper file that `model.scad` loads with `use`, even a `cube()` stops at
`Assertion '(is_list($tags_shown) ...' failed`.

```openscad
include <BOSL2/std.scad>
include <BOSL2/gears.scad>      // spur_gear, gear_dist, rack, worm, bevel_gear
include <BOSL2/threading.scad>  // threaded_rod, threaded_nut
```

- Keep the skill's convention: `part`, `layout`, `BODIES` and `place()`, one
  module per body. BOSL2 draws inside those modules.
- BOSL2 centres a shape on the origin; `anchor=BOT` puts its bottom on z = 0.
- Pass every argument by name, as below: BOSL2 still renames positional
  arguments between versions. A bad value stops the render with an
  `ERROR: Assertion` line; a misspelt name prints `unexpected argument`,
  another defect.

## A gear pair

A 12-tooth pinion driving a 30-tooth wheel, each its own body:

```openscad
// Gear pair, v1: BOSL2 spur gears at their centre distance
include <BOSL2/std.scad>
include <BOSL2/gears.scad>
part = "all";
layout = "assembled";
BODIES = ["pinion", "wheel"];

mod = 1.5;        // module, mm
teeth1 = 12;      // pinion
teeth2 = 30;      // wheel
thick = 8;        // face width
backlash = 0.1;   // gap to each flank, mm
shaft1 = 5;
shaft2 = 8;
dist = gear_dist(mod=mod, teeth1=teeth1, teeth2=teeth2, backlash=backlash);

// Both lie flat as drawn; the print layout only moves the wheel clear.
module place(name) {
  if (name == "pinion") children();
  else right(layout == "print" ? dist + 5 : dist) children();
}
// A 0.4 mm chamfer on the bore's bed edge: the squashed first layer would close it.
module bed_chamfer(d) down(0.01) cyl(d1=d+0.8, d2=d, h=0.41, anchor=BOT, $fn=48);
module pinion() difference() {
  spur_gear(mod=mod, teeth=teeth1, thickness=thick, shaft_diam=shaft1, gear_spin=-90, anchor=BOT);
  bed_chamfer(shaft1);
}
module wheel() difference() {
  spur_gear(mod=mod, teeth=teeth2, thickness=thick, shaft_diam=shaft2, gear_spin=90-180/teeth2, anchor=BOT);
  bed_chamfer(shaft2);
}

if (part == "pinion" || part == "all") place("pinion") pinion();
if (part == "wheel" || part == "all") place("wheel") wheel();
```

- Take the centre distance from `gear_dist`, never m (z1 + z2) / 2: BOSL2
  shifts the profile of a gear under about 17 teeth by itself, which moves the
  centres apart. Here `dist` is 32.2011; the formula gives 31.5, and the teeth
  would clash.
- `gear_spin=-90` on one gear and `90-180/teeth2` on the other set each tooth
  in the other's gap along +x.
- `backlash` in `gear_dist` spaces the pair: each flank clears its mate by
  about that much. Do not also pass it to `spur_gear`, which thins the teeth
  for the same play. This pair measured 0.106 to 0.108 mm in every state of the sweep below.
- Check the mesh with one coupled sweep across one tooth (360 / teeth1
  degrees) in 8 to 12 steps: the pinion turns by the sweep value and the wheel
  by -teeth1 / teeth2 of it about its own centre. Pass `--clearance` the
  backlash, so the gap you meant is not flagged as tight:

```json
{"poses": [{"name": "mesh", "sweep": {"from": 0, "to": 30, "steps": 10, "motions": [
  {"body": "pinion", "axis": [0, 0, 1], "about": [0, 0, 0], "ratio": 1},
  {"body": "wheel", "axis": [0, 0, 1], "about": [32.2011, 0, 0], "ratio": -0.4}]}}]}
```

- `helical=` and `herringbone=true` on `spur_gear` (and the same `helical` in
  `gear_dist`), `internal=true` for a ring gear, `rack()`, `worm()` and
  `bevel_gear()` follow the same rules. Module, tooth count, face width and
  tooth strength are in `elements.md`.

## A nut on its bolt

```openscad
include <BOSL2/std.scad>
include <BOSL2/threading.scad>
part = "all";
layout = "assembled";
BODIES = ["bolt", "nut"];
$fn = 48;
d = 10;           // M10
pitch = 1.5;
slop = 0.15;      // gap to each flank, mm
nut_turn = 180;   // the angle at which the threads mesh at this height

module place(name) {
  if (name == "bolt") children();
  else if (layout == "print") right(20) children();
  else up(6) zrot(nut_turn) children();
}
module bolt() threaded_rod(d=d, l=20, pitch=pitch, anchor=BOT);
module nut() threaded_nut(nutwidth=17, id=d, h=8, pitch=pitch, $slop=slop, anchor=BOT);

if (part == "bolt" || part == "all") place("bolt") bolt();
if (part == "nut" || part == "all") place("nut") nut();
```

- `$slop` opens the internal thread by 4 × `$slop` across the diameter, a gap
  of about `$slop` to each flank: 0.15 measured 0.149 mm, 0.1 measured
  0.099 mm, and 0 clashed. `elements.md`'s radial offset of 0.3 to 0.4 for M6
  to M12 is a `$slop` of 0.15 to 0.2.
- A nut fits its bolt at one angle for each height. With `nut_turn = 0` this
  nut clashed by 23.6 mm3; turned 150 to 210 degrees it cleared. Find the
  angle with `nut_turn = 0` and a sweep of the nut about z, then set
  `nut_turn` to the middle of the states that clear:
  `{"name": "seat", "sweep": {"body": "nut", "axis": [0, 0, 1], "about": [0, 0, 0], "from": 0, "to": 330, "steps": 12}}`.
- An ISO thread's lower flanks lie 30 degrees from the bed, so `print`
  lists them as overhangs and the crests as thin walls. Along z they print:
  say that is why those problems stay. For a printed bolt in a printed nut,
  `trapezoidal_threaded_rod` and `trapezoidal_threaded_nut` with
  `thread_angle=90` have 45 degree flanks, and `print` lists no flank
  overhang. `bevel1=false` on a nut drops the chamfer that overhangs the bed.
- `threaded_rod(..., internal=true)` cut out of a body makes a threaded
  hole; add `teardrop=true` when its axis lies along the bed. Print a thread
  with its axis along z; below M6, tap or use an insert (`elements.md`).

## Rounded edges

```openscad
cuboid([40, 30, 10], rounding=3, edges="Z", anchor=BOT);         // the four upright edges
cuboid([40, 30, 10], rounding=2, except=BOT, anchor=BOT, $fn=24); // all but the bed edges
cyl(d=20, h=10, rounding2=2, chamfer1=0.5, anchor=BOT, $fn=48);  // round top, chamfered foot
```

- `rounding=` rounds and `chamfer=` bevels; `edges=` or `except=` picks the
  edges (`"Z"`, `TOP`, `BOT`, or a list). A rounded edge on the bed face
  overhangs: leave it square or chamfer it (`fdm.md`).
- These render in under a second, where a `minkowski` can take minutes. The STL
  is still a mesh; a true fillet and an editable STEP need CadQuery
  (`cadquery.md`).
