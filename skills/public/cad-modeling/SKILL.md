---
name: cad-modeling
description: Use this skill when the user asks for a physical part, mechanism or 3D model as a file (a stand, bracket, enclosure, hinge, clip, adapter or knob to print; "make me an STL of…", "I need a STEP of…"), or to change one made earlier. Runs a loop in the conversation's container that picks the mechanism, writes multi-body OpenSCAD, renders each body, checks clashes through every pose and swing by numbers, looks at sections and a shaded render, checks print and strength, fixes, re-renders and delivers. Needs a shell with openscad (the CAD sandbox image); not for images, diagrams or 2D drawings.
---

# CAD Modeling

## Overview

You design the part as parametric OpenSCAD and prove it on the model before
anyone prints it. `scripts/cadkit.py` does the mechanical work and the
arithmetic inside the container: it renders, measures, checks every pose,
draws, slices, works out loads and exports. You decide what to build, read
every result, and fix what failed. Every version runs the same loop until every check passes or a check
shows the idea cannot work:

1. requirements, and the concept you pick;
2. write the OpenSCAD;
3. render each body and compare it with the requirements;
4. check by numbers: clashes and gaps in every pose and swing;
5. check by eye: sections and a shaded render;
6. check print and strength;
7. fix what failed and go back to 3;
8. deliver, with every figure marked as a model check.

## Prerequisites

Run once, before anything else:

```bash
openscad --version && python3 /mnt/skills/public/cad-modeling/scripts/cadkit.py --help
```

If there is no `bash` tool, or either command fails, this server has no CAD
container. Say that CAD needs per-thread container mode
(`make sandbox-enable MODE=container` and a Gateway restart; the CAD image
builds itself on that start and, until it is done, this container has no
OpenSCAD; see the CAD design guide), and stop. Never describe a
part as rendered or checked without the tool's output, never invent a
measurement, and never ask the user to enable host bash.

Use the image's own `python3`. A virtual environment without
`--system-site-packages` hides the libraries the image provides.

## Step 1: Requirements and the concept

Number the requirements where the user sees them: sizes, loads (a 2.5 kg
tablet), what moves and how far, what it must fit. When it fits a real product,
take its sizes from one `web_search` and `web_fetch`, and put the source in a
comment beside the variable; list every other size as an assumption. Write the
measurable ones to `/mnt/user-data/workspace/<design>/spec.json`
(`references/checks.md`). Draw a real object it must fit as a `ref_` body, so
the fit is checked; mark real strength as not checked.

For anything that moves or carries a load, settle the concept by numbers before
any code: the force on each link, the travel, whether it tips. When two or three
mechanisms differ in a way the user would care about, build the one the numbers
favour and end the turn with the others, one line each with the number that
separates them. Do not wait for answers before the first version: choose what is
missing, list it as assumptions, and ask at most three questions, only about
what decides the shape, after the draft; never ask for printer facts.

## Step 2: Write the model

Write OpenSCAD unless the brief names CadQuery or SolidCraft or, with no brief,
the user does. A design keeps its language; for another, the user starts a new
one. The loop is the same: for CadQuery read `references/cadquery.md`, for
SolidCraft `references/solidcraft.md`, instead of `openscad.md` and
`example.md`, and use `model.py` or `model.json` wherever this page says
`model.scad`. Read `references/openscad.md` and `references/example.md` before
the first file; `references/fdm.md` for a part to print, `references/elements.md` for
bearings, magnets, threads, gears, hinges and slides, `references/bosl2.md` to
draw gears, threads and rounded edges. In short:

- Millimetres, Z up. Every dimension and clearance is a named variable at the
  top. Each body is its own module, drawn where it sits in use.
- Declare the bodies and draw one per `part` value, so each renders alone:

  ```openscad
  part = "all";      // cadkit sets this per body
  layout = "assembled";  // "print" lays each body flat on the bed
  BODIES = ["base", "rest", "strut"];
  if (part == "base" || part == "all") place("base") base();
  ```

- Keep the working file at `/mnt/user-data/workspace/<design>/model.scad` and
  edit it in place; every render copies it into its version folder.
- Include only BOSL2 (`references/bosl2.md`); `use` or `import` only files
  you wrote in this conversation.
- For a screw hole, insert, nut trap or counterbore, paste the module
  `cadkit.py hardware M3 --kind nut-trap --axis z` prints (`x` along the bed).

## Step 3: Render and check

```bash
python3 /mnt/skills/public/cad-modeling/scripts/cadkit.py cycle /mnt/user-data/workspace/<design>/model.scad --design /mnt/user-data/outputs/<design>
```

`cycle` renders the next version with its print layout, then runs `spec`,
`check --stability`, `views` and `print` on it, with the `spec.json` and
`poses.json` beside the model, and prints each one's summary and a last
`cycle v<N>:` line. `--design` is the design folder, never a `v<N>`. Every
command starts in `/mnt/user-data/workspace`, so a relative path lands there:
write each path in full, as every command here does.

Each render makes the next version folder, `/mnt/user-data/outputs/<design>/v<N>/`,
with one STL per body, `assembly.glb` for the preview, `report.json`, the
`.scad` it was made from and `v<N>/print/`. Every body must render, be a closed
solid and be one shell unless you meant otherwise. `since v<N>` says what
changed; `the edit did not land` means read the file again. Exit 0 is clean, 1
means a check failed, 2 means the command could not run. Exit 2 made no usable
version, or left a check unrun: fix its ERROR line and run again; never report a
version, check or file that no command printed. A `SPEC FAIL` line is a
requirement the model misses: fix the model, not the spec.

## Step 4: Check by numbers

Write `poses.json` next to the model before the first `cycle`, with every way
the bodies sit and move: each slot or detent, both ends and a sweep of every
swing, and the paths for putting the parts together and taking them apart
(`references/checks.md`).

Every `CLASH` is a defect until you can name why it is not (listed under
`ignore`). Read `tight` gaps against the fit you intended, `TIPS` as a stand
that falls over and `FLOATING` as a part drawn in the air; add the user's load
to `cycle` with `--load` (`body@x,y,z:N` also checks the layers that carry
it). When one size decides between a clash and a fit, try several in one run:
`cadkit.py study /mnt/user-data/workspace/<design>/model.scad --design
/mnt/user-data/outputs/<design> --param r=8,10,12 --poses
/mnt/user-data/workspace/<design>/poses.json`, then set the value it picks.
Play in a lid or socket: `cadkit.py fit /mnt/user-data/outputs/<design> --pair
lid,box`. A joint's end: `cadkit.py stop /mnt/user-data/outputs/<design> --poses
/mnt/user-data/workspace/<design>/poses.json --pose "<name>"`. Screw and pin
holes: `cadkit.py bores /mnt/user-data/outputs/<design>`. A belt loop:
`cadkit.py belt --pulley 0,0,12.73 --pulley 60,0,12.73`. What a change moved:
`cadkit.py diff /mnt/user-data/outputs/<design>`.

## Step 5: Check by eye

Open `views/shaded.png` and `views/sections.png` with `view_image` and look: a
feature on the wrong face, a floating part, a thin neck, a hole that does not
go through. Write down what you saw; older pictures leave the conversation.
Put sections through every joint, pin and slot with `--sections z=5,y=0,x=12`
on `cycle`; `cadkit.py views /mnt/user-data/outputs/<design> --poses
/mnt/user-data/workspace/<design>/poses.json --pose "<name>"` draws one pose.
Then read the cuts as numbers, which stay in the conversation:
`cadkit.py section /mnt/user-data/outputs/<design> --at z=5,y=0` (each cut's
area, holes and centres). Without `view_image`, they are all you can see.

## Step 6: Print and strength

Fix every `PROBLEM`, or keep a judgement call in `waivers.json` beside the
model with its reason (`references/checks.md`). `--slice` on `cycle` adds
the slicer's warnings, grams, time and each body's support: use it on the
version you deliver. For a body that prints badly, `cadkit.py orient
/mnt/user-data/outputs/<design> --body <body>` ranks the ways down and prints
the `place()` line for each. For a joint that matters,
`cadkit.py testpiece /mnt/user-data/outputs/<design> --box x0,y0,z0,x1,y1,z1`
cuts it out for a short print first; a fit to real hardware gets a coupon:
`cadkit.py coupon /mnt/user-data/workspace/<design>/coupon.scad --design
/mnt/user-data/outputs/<design>-coupon --hardware M3 --kind clearance`. For
each part that carries load, work the force, stress and safety factor with
`cadkit.py calc beam --force 24.5 --length 40 --rect 10,4` (and `snap`, `pin`,
`flex`), as `references/strength.md` says. Where no `calc` case fits the shape,
`cadkit.py fea /mnt/user-data/outputs/<design> --body <body> --fix 'x<1' --load
'x>79:0,0,-5' --calc '<calc arguments>'` solves it beside calc's figure.

## Step 7: Fix and run the cycle again

Say the cause in one sentence and the volume change you expect, change that,
and run `cycle` again. Keep a log: version, what changed, which check
drove it. Keep every size in the top block, so a fix is one edit. Fix the
geometry, never the check: add no `ignore` pair and loosen no flag unless a
requirement sets the value, and say so. On an `ATTEMPT 3` line, stop, show the
line and the three changes, and ask. A real print the user reports outranks
every model check: change the clearance it names and say so.

## Step 8: Deliver

First, `cadkit.py robust /mnt/user-data/workspace/<design>/model.scad --design
/mnt/user-data/outputs/<design>` tries each size 10% either side: tie each
`FRAGILE` feature to the sizes it sits on. Write the assembly steps to
`steps.md` beside the model, one step per paragraph.

```bash
python3 /mnt/skills/public/cad-modeling/scripts/cadkit.py guide /mnt/user-data/outputs/<design> --steps /mnt/user-data/workspace/<design>/steps.md
python3 /mnt/skills/public/cad-modeling/scripts/cadkit.py export /mnt/user-data/outputs/<design> --step --3mf --zip
```

`export` reads every file back; a `FAIL` line is a file that does not match its
body, so fix it first. A CadQuery or SolidCraft STEP is exact already. For an
OpenSCAD body the user will edit, rebuild it in CadQuery
(`references/cadquery.md`), save it as `v<N>/<body>-cq.step`, and prove it
with `cadkit.py compare /mnt/user-data/outputs/<design>/v<N>/<body>.stl
/mnt/user-data/outputs/<design>/v<N>/<body>-cq.step`; only a `PASS` joins the
zip.

Present with `present_files`: the zip, `guide.pdf`, the print-layout STLs or
the 3MF, the STEP, `model.scad` and the two view images. Then report:

- **Build**: the bodies, the version, what each version changed and why; a
  dropped or shrunk feature is a different design, so say so.
- **Checks by numbers**: each requirement against its `spec` line, poses and
  sweeps checked, clashes found and fixed, the smallest gap.
- **Checks by eye**: what the images and `section` showed, or that you could not
  look.
- **Print and strength**: grams and time, overhangs, loads and safety factors.
- **Parameters**: the five to eight variables the user may change, with the
  range `study` passed.
- **Limit**: every figure is a check on the model, not on a print. Ask for the
  print's result; it decides the next clearance.
