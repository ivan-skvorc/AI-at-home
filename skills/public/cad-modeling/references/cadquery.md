# CadQuery: an editable STEP of one body

`export --step` writes the mesh as a faceted STEP. When the user will edit a
body in a CAD program, rebuild that body in CadQuery 2.7.0 from the same named
sizes, where `model.scad` draws it. Run the script with `python3`, save the STEP
as `v<N>/<body>-cq.step`, and prove it with `compare`.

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
- A fillet larger than its edge or face allows fails with `StdFail_NotDone:
  BRep_API: command not done`, or returns a solid that is not valid. Keep the
  radius under half the thinnest wall it touches, and print `isValid()`.
- Holes: `faces(">Z").workplane().pushPoints([(x, y)]).hole(d)` goes through
  the solid, `hole(d, depth)` stops at a depth, `circle(r).cutThruAll()` cuts
  any outline through. A face's `workplane()` keeps the global origin, not the
  face's centre: on a `>Z` face, give each hole its global x and y.
- Booleans follow the OpenSCAD tree: `union`, `cut` for `difference`,
  `intersect`. Faces that touch fuse into one solid; a union of parts apart
  is a compound of several solids.

## Template: the lid of `example.md`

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
