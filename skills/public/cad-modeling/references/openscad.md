# Writing the OpenSCAD

The conventions `cadkit.py` relies on, a template, and the mistakes that cost a
render. The image's OpenSCAD is 2026.12-RC2, which draws most bodies in under a
second.

## The template

```openscad
// <what it is>, v<N>: <what changed in this version>
part = "all";            // cadkit sets this per body
layout = "assembled";    // cadkit sets "print" for the print layout
BODIES = ["base", "rest", "strut"];
$fn = 48;                // 64-96 only where a large round face shows

// Sizes; a user's size carries its range [least:step:most]
base_l = 160;            // [120:10:240]
base_w = 120; base_t = 6;
slots = 4;               // [1:1:8] a count
pin_d = 5;               // steel pin through rest and strut
// Clearances (per side)
pin_gap = 0.25;          // a pin that turns
slide_gap = 0.3;         // a part that slides

// Derived sizes, written once
hole_d = pin_d + 2 * pin_gap;
assert(hole_d > pin_d, "the pin needs a gap");  // fails the render, not the print
assert(base_l >= 120 && base_l <= 240, "base_l is 120 to 240");
assert(slots == floor(slots) && slots >= 1 && slots <= 8, "slots is a whole number, 1 to 8");
echo(hole_d = hole_d);   // lands in report.json

module base()  { /* drawn where it sits in use */ }
module rest()  { /* ... */ }
module strut() { /* ... */ }

// Where each body lies on the bed when layout == "print": flat face down, at z = 0.
module place(name) {
  if (layout != "print") children();
  else if (name == "rest")  translate([0, 140, 5]) rotate([0, 90, 0]) children();
  else if (name == "strut") translate([100, 140, 2]) rotate([90, 0, 0]) children();
  else children();
}

if (part == "base"  || part == "all") place("base")  base();
if (part == "rest"  || part == "all") place("rest")  rest();
if (part == "strut" || part == "all") place("strut") strut();
```

- Body names are letters, digits, `-` and `_`. `BODIES` is one line of quoted
  names; cadkit reads it from the file.
- Draw each body where it sits in use, so the assembled render is the assembly
  and `check` poses start from there. Put a moving body in a known position
  (closed, folded, slot 1) and write that position in a comment.
- In the print layout every body lies on z = 0, apart from the others by at
  least 5 mm unless they are printed in place, and inside the bed.
- Keep the version line at the top current: it is the first thing the user
  reads in the Code tab.
- One `assert()` per relation that must hold, one `echo()` per derived size a
  pose needs. A failed assert prints `ERROR: Assertion '(hole_d > pin_d)'
  failed: "the pin needs a gap"`; at the top level it empties every body.
- A user's size carries its range, `// [least:step:most]` (the Customizer's
  form), and an `assert()` that holds it. A count is a whole number, 1 or more;
  derive it with `floor()`. With `n = 0`, `[0 : n - 1]` is empty, so the
  feature is gone and nothing warns; `n = 2.5` gives a row off centre.
- One module per thing the user names (`usb_cut()`, `mount_holes()`), so
  "move the port 3 mm" changes one variable.
- A body named `ref_<name>` stands for a real object the part must fit: the
  tablet a stand holds, a screw, a plug, room for a finger or a cable. `check`,
  `views`, `section` and `spec` take it as a body, so the fit is checked;
  `print`, `export`, `guide`, `orient`, `testpiece` and the masses leave it out.

## OpenSCAD is not Python

- A shape is made by calling a module and is never a value: `b = cube(2);`
  warns `Ignoring unknown function 'cube'` and leaves `b` undefined.
- One assignment per name per scope. The last one wins for the whole scope,
  lines above it included, with a warning `was assigned on line N but was
  overwritten`. A name set inside `if () { }` or a module stays there; the
  outer value is unchanged after it.
- No `+=`, `++`, `return`, `break` or `continue`: each is a parser error. No
  `while` or methods either: `while (c) { }` and `y = v.append(3);` parse, warn
  `Ignoring unknown module 'while'` or `Can't call function on undefined`, and
  do nothing. A function is one expression:
  `function f(x) = let(y = 2 * x) y > 3 ? y : 0;`. Build a list with
  `[for (i = [0 : n - 1]) i * pitch]`.
- A range includes its end: `[0 : 3]` is 0, 1, 2, 3.
- `cylinder` takes `r` or `d`, never both (`d` wins with a warning). `d1` is
  the bottom at z = 0, `d2` the top.
- `difference()` keeps its first child and cuts every later one; wrap a
  body of several parts in `union() { }` first.
- `mirror([1, 0, 0])` reflects through the plane x = 0 and does not move the
  part back: a cube at x 10..12 lands at -12..-10. To mirror in place,
  `translate(c) mirror(v) translate(-c)`.
- Centre n features on a pitch at `(i - (n - 1) / 2) * pitch`: 4 at 10 mm are
  at -15, -5, 5, 15.
- A `rotate_extrude()` profile sits at x >= 0. One that crosses x = 0, even by
  rounding, fails at render with `ERROR: Children of rotate_extrude() may not
  lie across the Y axis`.
- Keep reasoning out of the file: one short comment per variable or module.

## Parse before you render

A `.csg` output draws nothing. `render` runs it first and stops on an error:

```bash
openscad -o /tmp/parse.csg /mnt/user-data/workspace/<design>/model.scad 2>&1 | grep -E '^(ERROR|WARNING|DEPRECATED)' || echo clean
```

Fix every line. Only a syntax error exits 1; an unknown module, variable or
function, a wrong argument name and a failed `assert()` exit 0: read the lines,
not the exit code. Add `-D 'layout="print"'` to parse `place()`'s print
branches. It builds nothing, so a 2D shape in a 3D body or a bad
`rotate_extrude()` profile shows only in the render, where `openscad` exits 0
too: read its lines.

## Habits that keep renders clean

- **Cut through, not to the surface.** A hole through a 6 mm plate is
  `translate([x, y, -1]) cylinder(d = d, h = 8)`. A cut that ends exactly on a
  face can leave a skin of zero thickness and a body that is not closed.
- **Join with overlap.** Two parts of one body that only touch may merge or
  may stay two shells, by rounding: 0.3 and 0.1 + 0.2 differ. Overlap them by
  0.01 to 0.5 mm.
- **`center = true` is per primitive.** `cube` and `cylinder` default to a
  corner and a base at z = 0. Say which in the code when it is not obvious.
- **`rotate([x, y, z])` turns about X, then Y, then Z, about the origin.**
  Move the pivot to the origin, rotate, move back:
  `translate(p) rotate(a) translate(-p)`.
- **A clearance is a variable, applied once.** A 5 mm pin in a hole with a
  0.25 mm gap per side is a 5.5 mm hole; write `d = pin_d + 2 * pin_gap`.
- **Round edges in 2D.** `offset(r = r) offset(delta = -r)` rounds an
  outline's outer corners to r at the same size. Extruded, its vertical edges
  are round, and `offset(delta = -wall)` of it is an even wall (`example.md`,
  the tray).
- **One slow operation.** A `minkowski` of a body with round holes or a curved
  hollow can take minutes: round in 2D or with `bosl2.md`.
- **2D stays 2D.** A `square` or `circle` outside an extrude is a `DEFECT`, or
  `not a 3D object` if it is alone.
- **A design from 2026** was drawn by OpenSCAD 2021.01: parts that only touch
  joined more often, `[0 : -1]` ran backwards, `twist` was coarser, letters
  narrower, and a file loaded with `use` kept its own `$fn` (set it in
  `model.scad`). `since v<N>` shows what a new render changed.
- **Lettering.** `text()` works in the image with the DejaVu and Liberation
  fonts; name a bold one (`font = "Liberation Sans:style=Bold"`). Its `size` is
  about the capital height, and `textmetrics("A1", size = 8, font = f).size` is
  what it draws, `[width, height]`: fit the plate to it. The stroke decides
  what prints: raised strokes at least two nozzle widths, 0.8 mm; cut strokes
  at least 1 mm, since a groove prints narrower than drawn. Bold strokes are
  about 0.2 × `size`, regular 0.13 ×. Raised letters at least 5 mm tall, cut
  ones 6 mm, both 0.6 mm high or deep. Text on the face that lies on the bed is
  cut, not raised, one or two layers (0.2 to 0.4 mm) deep, and drawn through
  `mirror([1, 0, 0])` so it reads right from below.
- **Threads.** Draw them with BOSL2's `threaded_rod` and `threaded_nut`
  (`bosl2.md`) at `elements.md`'s clearance; check nut and screw as two bodies.

## What OpenSCAD cannot give you

The output is a mesh: round faces are `$fn` facets, and the STEP that
`cadkit.py export --step` writes is faceted, good for checking fit and not for
editing. Say so when you deliver a STEP.
