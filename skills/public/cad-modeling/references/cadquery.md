# CadQuery: a CadQuery design, and an editable STEP

A design made in CadQuery 2.7.0 keeps its working file at
`/mnt/user-data/workspace/<design>/model.py`, and every cadkit command takes it
where the loop names `model.scad`. `render`, `cycle` and `study` build each body
in its own `python3`, write its STL and its exact STEP, and copy `model.py` into
the version. No other library: take gears and threads from `elements.md`.

## The file cadkit reads

- `part`, `layout` and `BODIES` at the top level, and every size a top-level
  name on its own line: `-D wall=2.4` replaces that line's value, as OpenSCAD's
  `-D` does. `slip, seat = 0.25, 0.2` takes no `-D`.
- One `build(name)` returns each body (a `cq.Workplane` or a shape) where it
  sits in use, and laid flat on the bed when `layout == "print"`. cadkit calls
  it: write no export, `show_object` or `__main__` block.
- An error names the line: `ERROR ... (model.py line 22: ...)`. `print()` lines
  go to `echo` in `report.json`. `orient` prints the `return body.rotate(...)`
  line for the print branch.
- `export --step` keeps the exact STEP the render wrote: faces, holes and
  fillets open as features.

## Worked example: the box and lid of `example.md`, with rounded corners

```python
import cadquery as cq

part = "all"  # cadkit sets this per body
layout = "assembled"  # "print" lays each body flat on the bed
BODIES = ["box", "lid"]

box_l = 60
box_w = 40
box_h = 30
wall = 2
corner_r = 4  # outside corners, rounded in B-rep
lid_t = 2
lip_h = 6
lip_wall = 1.6
slip = 0.25  # gap per side, lip in the opening
seat = 0.2  # lid drawn this far above the rim; in use it rests on it


def box():
    block = cq.Workplane("XY").box(box_l, box_w, box_h, centered=(True, True, False))
    return block.edges("|Z").fillet(corner_r).faces(">Z").shell(-wall)


def lid():
    plate = cq.Workplane("XY").box(box_l, box_w, lid_t, centered=(True, True, False)).edges("|Z").fillet(corner_r)
    lip_l, lip_w = box_l - 2 * (wall + slip), box_w - 2 * (wall + slip)
    lip = cq.Workplane("XY").box(lip_l, lip_w, lip_h, centered=(True, True, False))
    lip = lip.edges("|Z").fillet(corner_r - wall - slip).faces(">Z or <Z").shell(-lip_wall)
    return plate.union(lip.translate((0, 0, -lip_h)))


def build(name):
    if name == "box":
        return box()
    if name == "lid":
        if layout == "print":  # turned over beside the box, plate down
            return lid().rotate((0, 0, 0), (1, 0, 0), 180).translate((0, box_w + 10, lid_t))
        return lid().translate((0, 0, box_h + seat))
    raise ValueError(f"no body {name!r}")
```

With `example.md`'s `poses.json` beside it:

```bash
python3 /mnt/skills/public/cad-modeling/scripts/cadkit.py cycle /mnt/user-data/workspace/box/model.py --design /mnt/user-data/outputs/box --clearance 0.2
```

```text
  box: 60 x 40 x 30 mm, vol 15235.6 mm3, ~18.9 g solid PLA, 1052 triangles
  lid: 60 x 40 x 8 mm, vol 6442.6 mm3, ~8 g solid PLA, 1580 triangles
  smallest gap: 0.2 mm, box / lid at [seated]
  PASS: no overlap in any state
  PASS: prints without supports on this layout
```

## Facts that cost a run

- Fluent: each call returns a new `cq.Workplane`.
- `box(length, width, height)` and `cylinder(height, radius)` are centred on
  the origin in all three axes. OpenSCAD's `cube` sits on its corner and its
  `cylinder` on its base: pass `centered=False` to a box and
  `centered=(True, True, False)` to a cylinder.
- `cylinder` takes the height, then a radius; `circle` takes a radius; `hole`
  a diameter.
- `rect(x, y)` is centred. A second `rect` or `circle` inside the first makes
  the extrude a ring: a closed outline inside another is a hole.
- Workplane `"XZ"` has its normal along -Y, so `extrude(3)` there spans y -3
  to 0. `"YZ"` faces +X.
- `rotate((0, 0, 0), (1, 0, 0), 90)` turns 90 degrees about the axis through
  two points, as OpenSCAD's `rotate([90, 0, 0])` does.
- `polyline(points)` is open: call `close()` before `extrude()`, or it fails
  with `ValueError: No pending wires present`.
- A fillet or chamfer that is too large fails, and the error names a size that
  works on those edges: `a fillet of 6 mm is too large for these 4 edges; 4.99
  mm works`. That is the limit, where nothing stays flat between two roundings:
  take less, under half the thinnest wall it touches. When the kernel returns a
  broken solid without an error, a `WARNING` says the same. `change the edges,
  not the size`: an edge whose two faces already meet smoothly, beside an
  earlier fillet, cannot be rounded.
- Holes: `faces(">Z").workplane().pushPoints([(x, y)]).hole(d)` goes through
  the solid, `hole(d, depth)` stops at a depth, `circle(r).cutThruAll()` cuts
  any outline through. A face's `workplane()` keeps the global origin, not the
  face's centre: on a `>Z` face, give each hole its global x and y.
- Booleans follow the OpenSCAD tree: `union`, `cut` for `difference`,
  `intersect`. Faces that touch fuse into one solid; a union of parts apart
  is a compound of several solids.

## An editable STEP of an OpenSCAD body

`export --step` writes an OpenSCAD design's mesh as a faceted STEP. When the
user will edit a body in a CAD program, rebuild that body in CadQuery from the
same named sizes, where `model.scad` draws it. Run the script with `python3`,
save the STEP as `v<N>/<body>-cq.step`, and prove it with `compare`.

```python
import os

import cadquery as cq

OUT = "/mnt/user-data/outputs/box/v1/lid-cq.step"
# Copied from model.scad; change both together.
box_l, box_w, box_h, wall = 60, 40, 30, 2
lid_t, lip_h, lip_wall = 2, 6, 1.6
slip, seat = 0.25, 0.2
lip_l, lip_w = box_l - 2 * (wall + slip), box_w - 2 * (wall + slip)

plate = cq.Workplane("XY").box(box_l, box_w, lid_t, centered=False)
lip = (cq.Workplane("XY").rect(lip_l, lip_w).rect(lip_l - 2 * lip_wall, lip_w - 2 * lip_wall)
       .extrude(lip_h).translate((box_l / 2, box_w / 2, -lip_h)))
lid = plate.union(lip).translate((0, 0, box_h + seat))  # where model.scad seats it

solid, bb = lid.val(), lid.val().BoundingBox()
print("valid", solid.isValid(), "solids", len(lid.solids().vals()), "volume", round(solid.Volume(), 1))
print("bbox", [round(v, 2) for v in (bb.xmin, bb.ymin, bb.zmin, bb.xmax, bb.ymax, bb.zmax)])
cq.exporters.export(lid, OUT)
assert os.path.isfile(OUT), "export into a missing folder writes nothing, silently"
# valid True solids 1 volume 6485.8
# bbox [0.0, 0.0, 24.2, 60.0, 40.0, 32.2]
```

Check `valid True`, one solid per piece, and the volume and size from
the render.

```bash
python3 /mnt/skills/public/cad-modeling/scripts/cadkit.py compare /mnt/user-data/outputs/box/v1/lid.stl /mnt/user-data/outputs/box/v1/lid-cq.step
```

```text
  PASS: symmetric difference 0.00% < 1% of A
```

A `FAIL` names the volume and the farthest point that differ: a feature in one
file only, or a body built elsewhere.
