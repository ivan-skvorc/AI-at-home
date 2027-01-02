# Checks: poses and answers

How to describe poses and sweeps for `cadkit.py check`, and what each line of
cadkit's answers means. `cycle` runs `render`, `spec`, `check`, `views` and
`print` in one command, so its answer holds each of theirs.

## poses.json

```json
{
  "poses": [
    {"name": "seated"},
    {"name": "strut in slot 4",
     "place": {"strut": [{"translate": [36, 0, 0]}, {"rotate": [0, -12, 0], "about": [46, 0, 6]}]}},
    {"name": "rest folds",
     "sweep": {"bodies": ["rest", "lip"], "axis": [0, 1, 0], "about": [-71, 0, 11],
               "from": 0, "to": 75, "steps": 16}},
    {"name": "lid lifts out",
     "place": {"lid": [{"rotate": [-90, 0, 0], "about": [0, 40, 20]}]},
     "sweep": {"body": "lid", "direction": [0, 0, 1], "from": 0, "to": 30, "steps": 7}}
  ],
  "ignore": [["rest", "lip"]],
  "tolerance_mm3": 0.01
}
```

- A pose places bodies from where the model draws them. `place` maps a body to
  a list of steps applied in order: `{"translate": [x, y, z]}`,
  `{"rotate": [x, y, z], "about": [px, py, pz]}` (OpenSCAD's order: X, then Y,
  then Z) or `{"axis": [ux, uy, uz], "angle": deg, "about": [...]}`. Bodies a
  pose does not name stay where they are.
- A `sweep` moves one `body` or a list of `bodies` after `place`, in steps
  from `from` to `to`, both included: about an `axis` through `about`, in
  degrees, or along a `direction`, in millimetres. Up to 360 steps; 12 to 24
  usually find a clash, and a range with a tight spot deserves its own pose.
- `ignore` lists pairs that are allowed to overlap: parts glued or pressed
  together, a pin modelled without its gap on purpose. Use it sparingly and say
  why in the report.
- Cover every slot, both ends of each swing, the sweep between them, and the
  paths of assembly: a part dropped in, lifted out, slid along its rail.
- Write a pivot, a translation or a sweep range as the model's own top-level
  name, or plain arithmetic on names (`+ - * / %`, `min`, `max`, `abs`):
  `"about": ["hinge_x", 0, "base_h + 2"]`. cadkit reads it from the version's
  `model.scad`, `model.py` or `model.json`, with its `-D` values, so a size
  change moves the pose with it. A name set by a function call, like
  `gear_dist(...)`, `is not plain arithmetic`: write the number and compare it
  with the echo lines in `report.json` after each change.
- `free` lists bodies a hand or a part not drawn holds, `["lid"]`: `check`
  calls no body in it `FLOATING`.
- A sweep with `motions` moves several bodies from one value, each by its own
  share: `{"from": 0, "to": 30, "steps": 10, "motions": [{"body": "pinion",
  "axis": [0, 0, 1], "about": [0, 0, 0], "ratio": 1}, {"body": "wheel", "axis":
  [0, 0, 1], "about": [32.2, 0, 0], "ratio": -0.4}]}`. A motion turns about an
  `axis` (degrees) or slides along a `direction` (mm) by `ratio` x the value,
  or by an `at` table of `[value, amount]` pairs, read in straight lines
  between them, for a linkage. Each body takes one motion: a lead screw turns
  at ratio 1 and its nut slides along the axis at `lead / 360`. Gears: the wheel's ratio is -teeth1 / teeth2, 8 to 12 steps
  across one tooth (`bosl2.md`).
- Prove the poses can fail: run `study` with the fit's clearance variable set
  below zero, such as `--param pin_gap=-0.3` (zero only touches and reads as
  `tight`). Its row must show clashes in the poses that use the fit; when it
  shows none, `poses.json` never moves that fit. Read the row, not the exit
  status, which counts any passing value.

## spec.json

The requirements that can be measured on the model, numbered as you numbered
them for the user:

```json
{
  "requirements": [
    {"id": "R1", "body": "base", "size": [160, 120, null], "tolerance": 0.5},
    {"id": "R2", "body": "rest", "shells": 1, "closed": true},
    {"id": "R3", "assembly": true, "max_size": [180, 140, 200], "max_mass_g": 120},
    {"id": "R4", "body": "strut", "min_size": [null, 8, null], "volume_mm3": [2000, 6000]},
    {"id": "R5", "body": "base", "through_holes": 4},
    {"id": "R6", "body": "base", "at": "z=3", "holes": [{"d": 3.4, "centre": [8, 8]}, {"d": 3.4}], "exact": true, "hole_tolerance": 0.2},
    {"id": "R7", "pair": ["strut", "base"], "pose": "strut in slot 4", "gap": [0.2, 0.35]}
  ]
}
```

- Each requirement names one `body`, or `"assembly": true` for every body
  that is made (a `ref_` body counts in no size or mass), and checks any of:
  `size` (within `tolerance`, 0.5 mm unless given, 0 or more), `min_size`,
  `max_size` (x, y, z in mm as the bodies sit assembled; `null` leaves an axis
  free), `shells`, `closed`, `volume_mm3` as [least, most], and `max_mass_g`
  (solid PLA, so above the slicer's grams).
- `through_holes`: the holes that go right through the body, counted from its
  closed surface (its genus): a blind hole adds none, two holes that cross
  count three, a sealed cavity (even a ring-shaped one) none. A missing or an
  extra one fails.
- `holes` at one plane (`at`): each hole listed is matched to its own hole the
  plane cuts, by its `d` (the file's, as `section` prints it) and, when given,
  its `centre` in the plane's two axes, within `hole_tolerance` (0.2 mm unless
  given), not the sizes' `tolerance`. A teardrop or a D takes any `d` from its
  `inscribed` d to its `round` d, centred on the round one, the file's axis.
  The order of the list does not matter. `exact` fails an unlisted hole of a
  listed `d` too. Put the plane where it cuts every hole, not through a rib
  that hides one.
- `pair` with `gap` [least, most] in mm: the smallest gap between the two, as
  modelled, or over every state of `pose` in the last `check`. A gap looser
  than `most` fails as one tighter than `least` does: a lid that rattles too.
  `check` and `render` measure gaps out to 2 mm, or 4 x `--clearance`; past
  that, `spec` measures an as-modelled gap itself up to `most`, and for a pose
  it names the `check --clearance` to run again.
- Write it from the requirements before the first render and change it only
  when the user changes a requirement.

## waivers.json

A print problem that is a judgement call may stay, with a reason the user can
check. `cycle` reads `waivers.json` beside the model (`print --waive` takes
one):

```json
{"waive": [{"body": "rest", "kind": "overhang", "reason": "the lip prints over a support the user removes"}]}
```

- `kind` is `overhang`, `ledge`, `bridge`, `wall`, `first layer`, `slicer` or
  `layers` (a load across the layers that `calc --across` shows is carried);
  `body` leaves it to one body. A part in mid-air, off the bed or fused to
  another is a physical defect and cannot be waived, nor can a clash.
- `WAIVED <problem>: <reason>` replaces its `PROBLEM` line and no longer fails
  `print`; `WAIVER ... matches no problem` is one to remove. Say each waiver in
  the report.

## Reading the answers

`cycle`

- `-- spec (spec.json beside the model)` and the like: each stage's own summary
  follows its header; the sections below read them. A stage that fails or
  cannot run (`ERROR`) does not stop the next. The last line is the verdict,
  `cycle v3: render 0, spec 1, check 0, views 0, print 1 -> exit 1`, the worst
  stage's exit; `no usable version; nothing else ran` means the render made
  none.
- `ATTEMPT 3 in v4, v5, v6: CLASH lid / box; stop, ...`: the newest three
  versions or more failed the same check (a clash, a floating body, a `SPEC
  FAIL`, a print problem of the same kind on the same body). Stop, show the
  line and the three changes, and ask, or build that feature another way.
- One `cycle` is one shell command, which the shell stops at its time limit,
  keeping the stages that finished. OpenSCAD bodies render one after another,
  each on every CPU; CadQuery bodies side by side, and one the system killed for
  memory again alone. When bodies take minutes each, run `render`, `spec`,
  `check`, `views` and `print` one by one.

`render`

- `model.scad does not parse, so no version was made: ...`: render evaluates
  the file first, as written and with `layout="print"`, and stops on a parser
  error or a failed `assert()` (exit 2). Fix the line it names.
- `CLASH as modelled: a / b overlap V mm3 at x .. y .. z ..`: the bodies
  overlap in the assembled position, inside that box.
- `NOT A CLOSED SOLID`: the mesh has holes or loose faces; see the habits in
  `openscad.md` (cut through, join with overlap, no 2D left over).
- `N separate shells`: the body is in pieces. Fine for a body that is meant to
  be a set, a defect otherwise. `shells, largest first` under it gives each
  one's volume and box (`void` for a sealed cavity): the small one is the
  stray piece to join or delete.
- `SEALED void of V mm3 at <box>: it prints as infill`: a cavity closed on
  every side. The slicer fills it; open it to the outside if it must stay
  empty.
- `reference, not printed`: a `ref_` body (`openscad.md`).
- `ERROR ... top level object is empty`: nothing is drawn for that `part`
  value; check the `if (part == ...)` line and the name in `BODIES`.
- `render took longer than ...; keep the feature`: render again with a higher
  `--timeout`; lower `$fn` only for a draft, and replace a `minkowski`
  (`openscad.md`). Dropping a fillet or a hole to get under the limit makes a
  different design.
- `ERROR: Children of rotate_extrude() ...` or `ERROR: [manifold] Input mesh is
  not closed!`: OpenSCAD left that shape out, so the body counts as failed. The
  second is a `polyhedron` with a gap.
- `exited -9: killed, most likely out of memory`, or a run that ends in `Killed`:
  lower `$fn` (24 is round enough for a screw hole), or ask for a sandbox with
  more memory. 360,000 triangles fit, 1.7 million do not.
- `since v3: base unchanged; rest 60 x 44 x 16 mm (was 60 x 40 x 16), vol +1200
  mm3`: each body against the version before (`moved z +0.7 mm` when only its
  place changed, `moved z +0.7 mm and reshaped` when a hole in it moved too;
  `reshaped inside the same box (centre of mass x -0.32 mm)` when a hole, slot
  or boss inside it moved, or `(volume and centre of mass as before)` when two
  holes or cut letters moved apart). A body you did not mean to change that
  changed, or one you changed that did not, is the next thing to read. Say the
  volume change you expect before the render: a hole of `d` through `t` removes
  about pi d^2 t / 4. `vol +0` means the cut missed; a cut that adds volume sits
  in a `union()`, outside the `difference()`.
  `rest changed at: +1200 mm3 at <box>; -40 mm3 at <box>` under it says where
  a reshaped body gained and lost material, the two largest of each over 0.5
  mm3, with a body that moved compared at its new place: a box away from the
  feature you edited is a change you did not mean.
- `the edit did not land`: `model.scad`, the `-D` values and every body are
  the last version's. Read the file again before you edit it.
- `DEFECT: N OpenSCAD warning(s)`, each listed under it once, `print/` for the
  print layout's: exit 1, because OpenSCAD went on without
  part of the model. `Ignoring unknown module`, `variable` or `function` is a
  name it skipped (a typo, a module defined after a typo'd brace, a Python
  habit; for `'textmetrics'`, a container that still has OpenSCAD 2021.01:
  render the letters as a body of their own and read its size);
  `Mixing 2D and 3D` and `Ignoring 2D child object` drop a 2D shape from the
  body; `was assigned on line N but was overwritten` lost the first value of a
  variable set twice; `undefined operation` is an expression it could not
  compute; `unexpected argument` is one the module does not take
  (`cylinder(diameter = 5)`); `but step is positive` is a range such as
  `[5 : 0]`, which is empty: to count down, write `[5 : -1 : 0]`. `Can't open`,
  `Can't find` and `couldn't be opened` are a file that is not there,
  `Unable to convert`, `Problem converting`, `could not be converted` and
  `should be a number` a value of the wrong kind, `out of bounds` and
  `Bad range parameter` an index or a range it cannot use: it drew the body
  without that shape or move.
- A failed `assert()` is an `ERROR: Assertion ... failed` line: nothing after
  it is drawn, so the body counts as failed.
- A row of features that is gone without a warning: `[0 : n - 1]` with `n = 0`
  is empty, and only a range of plain numbers is a `DEFECT`. Hold counts at 1 or
  more (`openscad.md`).

`spec`

- `SPEC OK` / `SPEC FAIL R3 rest z 90 mm (want 85 ± 0.5)`: one line per
  checked value, sizes as the bodies sit assembled. Fix the model until every
  line is OK, and copy the lines into the report's checks by numbers.
- `hole d3.4 at (8, 8) @ z=3: none within 0.2 mm (nearest ...)`: that hole is
  missing, moved or the wrong size, or `already matched to listed hole 1`:
  the list names one hole twice. `extra hole ... not listed` is one too many.
  Each hole line ends with the tolerance it used (`within 0.2 mm`).
  `1 through-hole(s) (want 0)`: a hole meant to be blind goes through. `gap
  0.5 mm at [seated] (want 0.2 to 0.35): too loose`, or `too tight`; `gap not
  measured: clip is not a closed solid` names the body to fix first, and `is
  past check's 2 mm search` gives the `check` to run again.

`check`

- `CLASH a / b in K states, worst at [pose @ value]: V mm3 at <box>`: the two
  bodies overlap in K states of that pose; the box is where, at the worst state.
  Draw that state with `views --pose` to see it.
- `tight a / b ...: gap G mm < C mm`: no overlap, but closer than the clearance
  you passed. Right for a press fit, wrong for anything meant to move.
- `smallest gap`: the tightest pair over every state. Compare it with the gap
  you designed.
- `FLOATING lid at [state]: no chain of bodies within C mm joins it to the
  ground`: no body touching it, or one that touches it, reaches the lowest
  body, the ground. Gaps up to 0.5 mm, or `--clearance` when larger, count as
  contact: a fit, not air. A body the pose places or sweeps is held, and one
  in `free`. A part drawn in the air is a defect: seat it.
- `PASS: no overlap in any state` / `FAIL: N overlaps, M floating`.
- A `ref_` body is checked like any other: a clash with it is the part not
  fitting the real object. `--stability` weighs only the bodies that are made;
  give a reference's weight as a load that moves with it,
  `--load ref_tablet@x,y,z:N`.
- With `--stability`, the bodies count as solid PLA and gravity runs along -z
  of the model as drawn. `--load 0,40,120:24.5` adds 24.5 N at that point;
  `--load rest@0,40,120:24.5` moves the point with the body `rest` in every
  pose. A line
  `TIPS at [state]: the centre of mass (x, y) is D mm outside the footprint`
  fails the check. The footprint is the faces lying flat on the bed, so a
  round bottom or a part on its edge `rests on an edge or a point` and tips,
  and so does one that tips at under 5 degrees of tilt.
  `smallest margin` is the closest the centre comes to an edge of the
  footprint, and the tilt that would tip it. Under about 10 mm, or 10
  degrees, a nudge tips it: widen the base or move the mass. `stability not
  checked` (exit 2): a body is not a closed solid, so it has no weight.

`print`

- `bridge`: a flat ceiling held at both ends; it prints clean up to about
  10 mm, sags past 20 mm (`--max-bridge`).
- `ledge`: a flat ceiling held on one side only; it falls without support.
  Give it a 45 degree chamfer underneath, or turn the body.
- `overhang`: a surface steeper than `--overhang` degrees from vertical over
  more than `--max-overhang-area` mm2.
- `thinnest wall` and `samples thinner than`: walls under `--min-wall` print as
  one weak line or not at all.
- `starts above the bed`, `no flat face on the bed`: the print layout is wrong.
- `may fuse`: two bodies printed together closer than `--min-gap`.
- `slicer:` grams and time from PrusaSlicer for the whole layout on one plate,
  with the settings the G-code records, no supports. The grams are the
  slicer's, not the solid volume's. Under it, each body sliced alone: `rest:
  3.1 g alone, 0.4 g more with supports`.
- `slicer says: rest takes 0.40 g of support when supports are allowed`: the
  slicer would hold something of that body up; find it with the overhang lines
  or `views`. `the G-code records layer_height = 0.3, not the 0.2 print asked
  for`: the slicer did not take a setting.
- `slicer says:` the slicer's own warning, such as low bed adhesion or a
  suggestion to enable supports, with the files it names. Treat it like any
  other problem.
- `references, not printed`: the `ref_` bodies, left out here as in `export`
  and `guide`; the print layout does not draw them.
- `first layer: hole d5.00 at (0.0, 0.0) opens on the bed with no chamfer`: a
  hole up to 20 mm the same at 0.1 and 0.5 mm above the bed. The squashed
  first layer closes it by about 0.2 mm: chamfer its bed edge 0.4 mm
  (`bosl2.md`'s `bed_chamfer`), or widen its first 0.3 mm by 0.4 mm.
- `CAPTIVE ball lies inside ring's outline on the bed: it prints in place,
  captive`: 99% of one body lies inside another's hull as laid out. Right
  for a print-in-place joint; otherwise lay it beside.
- `--load rest=0,0,-20` (N, as assembled; `cycle` passes each `body@x,y,z:N`
  on) turns the load into the print layout. A long body bends along its
  length and a flat one in its plane, so each is weak standing up; a compact
  one is pulled apart by a load along z. `load rest: ... along its layers` is
  fine; `PROBLEM rest: ... across the layers: half the strength` means turn it
  in `place()`, or check it with `calc --across` and waive `layers`.

`export`

- `read back as written`: each file was read again and matched its body:
  every STL its report.json; each STEP re-imported as one solid per piece of
  the body (a cavity stays inside its solid) with closed shells, its volume
  within 0.5% and its bounding box within 0.05 mm of the mesh; `bodies.3mf`
  one object per body, each with its body's volume. `export.json` holds every
  result.
- `FAIL <file>: ...`: that file does not match the body it came from, so
  `zip not written`, and an earlier zip is removed. Export again; when it
  fails again, the body itself is broken (see `render`).
- `<design>-v<N>.zip`: the print-layout STLs (or the assembled ones), the 3MF,
  the STEP files, `model.scad`, `guide.pdf`, the view images, the test pieces,
  the JSON results, and `manifest.json`: the bodies, the slicer's settings,
  grams and time, the checks, and each file with its size and sha256.
- `<body>-cq.step left out of the zip`: an editable STEP joins the zip only
  after `compare` passed it against that version's `<body>.stl`, and neither
  file changed since.

`study`

- One row per value: the `clashes` over every state of the poses, the
  `smallest gap`, and each body's volume. `render error` and `not closed` mark
  a value whose bodies failed; the lines below the table say which.
- `passes:` the values whose bodies are all closed with no clash.
  `no value passes` exits 1. The study lives in `<design>/studies/<name>/`,
  outside the versions, and the same name run again replaces it. `compare.png` is one
  column per value at one scale; `--section z=5` picks its plane.
- `assigns no <name> at the top level`: `-D` only overrides a top-level
  assignment, so every value may render the same model.
- Before delivery, run `study --param name=lo,hi` at both ends of each range
  you hand over: every row must pass, and the report gives that range.

`orient`

- One line per way to lay the body down, best first: `bed contact`, the
  `unsupported` area left after bridges and narrow strips, and the height;
  `now` is the print layout you wrote. Under each, the `place()` line to paste:
  its `translate` puts the body's corner at the origin, so move x and y to keep
  5 mm from the other bodies, render with `--print-layout` and run `print`.
  The ranking knows nothing of loads: a body whose load would then pull the
  layers apart takes the next line (`references/strength.md`).

`section`

- Per body and plane: the area, the centroid, and about each in-plane axis the
  second moment `I`, the farthest fibre `c` and `Z = I / c`, so the bending
  stress is M / Z; then the holes, each with its centre and its diameter as
  the file's `d` (`6-sided, 5.50 across flats` for a nut trap; `d7.77
  inscribed, d8.00 round, outline not round` for a teardrop, a D or any round
  outline that is not a regular polygon: the largest circle inside, the pin
  it takes, then the circle its arcs lie on, the file's `d`, at its centre),
  or a slot's sides. A load along y bends the section about x.
  `cuts nothing`: the plane misses that body; `the cut does not close`: the
  body is not a closed solid.

`testpiece`

- One line per piece: its size, volume and share of its body. The pieces keep
  their assembled position, in `v<N>/test/`; lay each flat to print it.
  `views` and `print` take `v<N>/test` like a version.
- `left out, the box misses them`: bodies the box does not reach. A body named
  in `--bodies` that the box misses, or a box that misses every body, is an
  `ERROR ... holds nothing of`. Write `--box=-5,...` when the first number is
  negative.
- `CLASH`, `tight` and `smallest gap` between the pieces read as in `check`.

`compare`

- `volume differs by` and `bounding boxes by at most`: B against A.
- `symmetric difference`: the volume inside one solid and not the other, as a
  share of A's volume. `PASS` is below `--tolerance` (1%). A round feature at
  `$fn = 48` differs from its true circle by about 0.3%.
- `largest surface deviation`: the farthest a sampled point of one surface lies
  from the other, and where. A missing hole or boss shows here even when the
  volumes are close.

`fit`

- `cadkit.py fit <design> --pair lid,box`: how far the first body slides in
  the second each way along each axis, `x: -0.30 / +0.30 mm, play 0.60 mm`,
  as modelled or placed as in `--pose` (`--at` a sweep value). `free past 5`
  on one side: nothing holds it that way within 5 mm, as for a lid lifted out.
- `LOOSE lid in box: x play 1.20 mm > 0.70 mm`: more play than twice the
  `--clearance` (0.3 unless given) plus 0.1 mm; it rattles. Exit 1.

`stop`

- `cadkit.py stop <design> --poses <file> --pose "<name>"` follows the pose's
  sweep from `from` towards `to` until a moving body first touches another:
  `first contact at 97.30 deg: rest / base; the joint stops there`, to 0.01.
  `no contact from 0 to 120 deg: nothing stops the joint in this range` means
  the stop is past the range, or there is none. `overlap already at`: run
  `check` on the pose first.

`bores`

- One line per body: its round holes and hexagons, each followed through
  every plane it crosses (`d3.40 along z at (8.0, 8.0) for 6.0 mm`), all in
  `v<N>/bores.json`. A hole drawn as a polygon of 7 or more sides counts as
  round.
- `BORE ... is the bare M3 size: a screw binds`, `... is M3's clearance as
  drawn: it prints about 3.2`, `... is the bare M3 nut: it will not go in`:
  sized from `fdm.md`'s hardware table, M2 to M5, which each line quotes.
- `BORE a ... and b ... are 0.40 mm off one axis`: two bores on one axis in
  different bodies that miss each other; a pin or a screw through both binds.
  Exit 1 on any `BORE`.

`belt`

- `cadkit.py belt --pulley x,y,d --pulley x,y,d [--pitch 2] [--even]`, the
  pulleys in order round the loop, `d` the pitch diameter. `loop over 2
  pulleys: 159.99 mm, 80.00 teeth of 2 mm` and `PASS: the loop closes on 160
  mm (80 teeth)`, within 0.1 mm. `--even` asks a chain for an even number of
  links.
- For two pulleys, the centre distance for each nearest whole loop: `a 160 mm
  loop (80): centres 60.00 mm apart`. Otherwise `move a pulley or an idler to
  take it up`. `a pulley sits inside the loop`: list only the pulleys the
  belt wraps.

`diff`

- `cadkit.py diff <design>` compares the newest version with the one before
  (`--against v3` for another): the `since` line `render` prints, with the
  `changed at` boxes.

`hardware`

- `cadkit.py hardware M3 --kind clearance|tap|insert|nut-trap|counterbore
  --axis z|x [--depth 10]` prints one OpenSCAD module, sized from `fdm.md`'s
  table, to paste and subtract: comment lines with each cut's size and where
  it comes from, then the module. The cut enters at the origin and runs down
  -z, or along -x with `--axis x`, where a round hole is a teardrop with its
  point up and a nut trap's hexagon lies flat on top, so neither needs support.
  A round hole is drawn wider by 1 / cos(180 / 48) so its flats keep the size.
- `tap` is 0.9 x the size, for a screw that cuts its thread; `insert` is the
  hole for a heat-set insert, `--depth` its length + 1; `nut-trap` and
  `counterbore` add the trap or the head bore at the entry to the clearance.

`coupon`

- `cadkit.py coupon <workspace>/coupon.scad --design <outputs>/<design>-coupon
  --hardware M3 --kind nut-trap` (or `--peg 5 --gap 0.2` for a printed fit)
  writes `fdm.md`'s fit-test coupon and renders it: three variants of the
  fit, the table value and `--step` smaller and larger (0.2 mm, 0.1 for a
  peg), with 1, 2 and 3 notches beside them, upright or along the bed
  (`--axis x`) as the part prints. A peg is a second body. It lists which
  notches mark which size; give the user that list with the coupon.
- It refuses to overwrite a file it did not write.

`robust`

- `cadkit.py robust <model> --design <design> [--poses <file>]` renders the
  model once as written, then each top-level size set to a plain number (up
  to 12, or `--params`) at 10% either side: a whole number moves by 10%, at
  least 1, so a count stays a count. A line per size: `wall = 2: 1.8 ok; 2.2
  lid: 2 shells (was 1)`.
- `FRAGILE wall = 2.2: lid: 2 shells (was 1)`: that value fails to render,
  leaves a body open, changes a body's shell count or clashes in a pose. A
  feature placed by a number rather than by the sizes it sits on breaks
  first; tie it to them. `the model fails as written`: run `cycle` first.

`fea`

- `cadkit.py fea <design> --body arm --fix 'x<1' --load 'x>79:0,0,-5' --calc
  '<calc arguments>'` fills the body with second-order tetrahedra (gmsh) and
  solves it in CalculiX: `--fix` holds every node in the region, `--load`
  spreads the force (N) over the region's nodes, both in mm as the model draws
  the body. `--calc` is required: calc's arguments for the same load, whose
  material, layers and safety factor fea uses too, and whose figure it prints.
- `largest von Mises stress`: away from the held nodes, which no real clamp
  holds that rigidly. `fea / hand: stress 0.96, deflection 0.99`; past 30% the
  shape is not calc's case: trust where fea puts the stress, and check the
  regions. `PASS` or `FAIL` is the safety factor against calc's target.
- `fea/<body>/` keeps `fea.inp` (the CalculiX deck), `fea.json` and `fea.png`,
  the stress on the surface. A linear, isotropic estimate on a solid body: the
  infill, the layers and large deflections are not in it.

`face`

- `cadkit.py face <design>/v3 --body plate --at=22.5,15,2 [--normal=1,0,0]`
  says what the user pointed at in the preview: the face of that body at that
  point, in mm as the assembled model draws it. Find the feature of that size at
  that place in the model, and change it there.
- `round hole: diameter 5 mm, radius 2.5, 6 mm long along z from 0 to 6, centre
  x 20, y 15`; `round outside` is a shaft or boss, and `part of` one, with its
  degrees, a fillet or a rounded edge. `flat face looking +z at z 6: 60 x 40 mm,
  x 0 to 60, y 0 to 40`.
- `measured on plate.step, the exact solid` for CadQuery and SolidCraft. Else on
  the STL: a diameter is the file's `d`, across the facets' corners, and a ball
  or a cone reads as a flat facet that `turns smoothly into its neighbours`:
  take its size from the model.
- `within 0.2 mm too, at the edge: ...`: the point lies between two faces. The
  way the marked surface faces tells them apart; `--normal` picks by it.
- `is 1.20 mm from the nearest face`: the point is not on that body of that
  version. Check both against the message.
