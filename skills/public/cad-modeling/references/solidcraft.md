# SolidCraft: a design the user can also edit by hand

A design made in SolidCraft 0.70 keeps its working file at
`/mnt/user-data/workspace/<design>/model.json`: a history of named features the
user can open and change in the Designs page's Edit tab. Every cadkit command
takes it where the loop names `model.scad`, writes each body's STL and exact
STEP, and copies `model.json` into the version.

Never write, edit or `cat` `model.json`: it is long and only SolidCraft writes
it. Write the change as a command file with `write_file`, then run it:

```bash
solidcraft-cli run /mnt/user-data/workspace/box/build.json --save /mnt/user-data/workspace/box/model.json --param-check strict --quiet
solidcraft-cli run /mnt/user-data/workspace/box/change-1.json --in /mnt/user-data/workspace/box/model.json --save /mnt/user-data/workspace/box/model.json --param-check strict --quiet
```

The first builds a new design, the second changes one. No output and exit 0
means saved. On an error nothing is saved: it names the step, so fix that step
and run the same file again. `strict` stops on a misspelled key, which is
otherwise ignored.

## The house convention

- Every size is a parameter, added first, and every field takes an expression
  of them: `"box_l - 2*(wall + slip)"`. `-D wall=2.4`, `study` and `robust` set
  them, in the parameter's own unit.
- Name every feature (`name`) and every body (`body_name`): letters, digits,
  `_` and `-`. A changed or deleted feature is found by its name.
- There is no `BODIES` list and no `part` or `layout`: cadkit renders every
  body, and for print lays each one on the face `body.print_face` marks, side
  by side. `orient` prints that command for the way down you pick. A body named
  `ref_...` is a reference, as in OpenSCAD.
- `render` lists the sizes and features, and `in the design:` says what changed
  since the version before. After a hand edit, read that line first: keep what
  the user changed.

## Worked example: the box and lid of `example.md`, with rounded corners

`build.json`:

```json
{"commands": [
  {"command": "parameters.add", "params": {"name": "box_l", "expression": "60 mm"}},
  {"command": "parameters.add", "params": {"name": "box_w", "expression": "40 mm"}},
  {"command": "parameters.add", "params": {"name": "box_h", "expression": "30 mm"}},
  {"command": "parameters.add", "params": {"name": "wall", "expression": "2 mm"}},
  {"command": "parameters.add", "params": {"name": "corner_r", "expression": "4 mm"}},
  {"command": "parameters.add", "params": {"name": "lid_t", "expression": "2 mm"}},
  {"command": "parameters.add", "params": {"name": "lip_h", "expression": "6 mm"}},
  {"command": "parameters.add", "params": {"name": "lip_wall", "expression": "1.6 mm"}},
  {"command": "parameters.add", "params": {"name": "slip", "expression": "0.25 mm"}},
  {"command": "parameters.add", "params": {"name": "seat", "expression": "0.2 mm"}},
  {"command": "solid.box", "params": {"name": "Block", "body_name": "box", "length": "box_l", "width": "box_w", "height": "box_h", "center": [0, 0, "box_h/2"]}},
  {"command": "solid.fillet", "params": {"name": "BlockCorners", "edges": [[30, 20, 15], [-30, 20, 15], [30, -20, 15], [-30, -20, 15]], "radius": "corner_r"}},
  {"command": "solid.shell", "params": {"name": "Hollow", "faces": [[0, 0, 30]], "thickness": "wall"}},
  {"command": "solid.box", "params": {"name": "Plate", "body_name": "lid", "operation": "new", "length": "box_l", "width": "box_w", "height": "lid_t", "center": [0, 0, "box_h + seat + lid_t/2"]}},
  {"command": "solid.fillet", "params": {"name": "PlateCorners", "edges": [[30, 20, 31.2], [-30, 20, 31.2], [30, -20, 31.2], [-30, -20, 31.2]], "radius": "corner_r"}},
  {"command": "solid.box", "params": {"name": "Lip", "operation": "join", "targets": ["lid"], "length": "box_l - 2*(wall + slip)", "width": "box_w - 2*(wall + slip)", "height": "lip_h", "center": [0, 0, "box_h + seat - lip_h/2"]}},
  {"command": "solid.fillet", "params": {"name": "LipCorners", "edges": [[27.75, 17.75, 27], [-27.75, 17.75, 27], [27.75, -17.75, 27], [-27.75, -17.75, 27]], "radius": "corner_r - wall - slip"}},
  {"command": "solid.box", "params": {"name": "LipInside", "operation": "cut", "targets": ["lid"], "length": "box_l - 2*(wall + slip + lip_wall)", "width": "box_w - 2*(wall + slip + lip_wall)", "height": "lip_h", "center": [0, 0, "box_h + seat - lip_h/2"]}},
  {"command": "body.print_face", "params": {"body": "box", "point": [0, 0, 0]}},
  {"command": "body.print_face", "params": {"body": "lid", "point": [0, 0, 32.2]}}
]}
```

`cycle` with `example.md`'s `poses.json` and `--clearance 0.2` exits 0:

```text
  box: 60 x 40 x 30 mm, vol 15232.8 mm3, ~18.9 g solid PLA, 7676 triangles
  lid: 60 x 40 x 8 mm, vol 6441.7 mm3, ~8 g solid PLA, 940 triangles
```

A change, `change-1.json`:

```json
{"commands": [
  {"command": "parameters.change", "params": {"name": "wall", "expression": "2.4 mm"}},
  {"command": "timeline.edit", "params": {"feature": "PlateCorners", "set": {"radius": "corner_r + 1 mm"}}},
  {"command": "solid.hole", "params": {"name": "Cable", "position": [0, -20, 15], "diameter": 5, "depth": 4}}
]}
```

`{"command": "timeline.delete", "params": {"feature": "Cable"}}` removes one.

## Shapes

All run as written; `targets` and `operation` (`new`, `join`, `cut`) say what a
shape does to which body.

```json
{"commands": [
  {"command": "parameters.add", "params": {"name": "n", "expression": "6", "unit": ""}},
  {"command": "solid.box", "params": {"name": "Base", "body_name": "base", "length": 40, "width": 40, "height": 6, "corner": [-20, -20, 0]}},
  {"command": "solid.cylinder", "params": {"name": "Boss", "diameter": 10, "height": 12, "base": [0, 0, 5], "axis": "Z", "operation": "join", "targets": ["base"]}},
  {"command": "solid.hole", "params": {"name": "Screw", "position": [15, 15, 6], "diameter": 3.4, "type": "counterbore", "cb_diameter": 6.5, "cb_depth": 3}},
  {"command": "solid.pattern.rectangular", "params": {"name": "Screws", "features": ["Screw"], "dir1": [1, 0, 0], "count1": 2, "spacing1": -30, "dir2": [0, 1, 0], "count2": 2, "spacing2": -30}},
  {"command": "solid.cylinder", "params": {"name": "Vent", "diameter": 2, "height": 20, "base": [12, 0, -1], "operation": "cut", "targets": ["base"]}},
  {"command": "solid.pattern.circular", "params": {"name": "Vents", "features": ["Vent"], "axis": "Z", "count": "n"}},
  {"command": "solid.chamfer", "params": {"name": "BedEdge", "edges": [[0, 20, 0]], "distance": 0.4}},
  {"command": "sketch.create", "params": {"name": "RibShape", "plane": "XZ", "offset": "-20"}},
  {"command": "sketch.line", "params": {"points": [[-10, 0], [10, 0], [0, -20]], "closed": true}},
  {"command": "sketch.finish", "params": {}},
  {"command": "solid.extrude", "params": {"name": "Rib", "sketch": "RibShape", "distance": 3, "operation": "new", "body_name": "rib"}},
  {"command": "solid.mirror", "params": {"name": "RibCopy", "bodies": ["rib"], "plane": "XZ"}},
  {"command": "body.rename", "params": {"body": "rib (2)", "name": "rib_b"}},
  {"command": "sketch.create", "params": {"name": "KnobShape", "plane": "XZ"}},
  {"command": "sketch.line", "params": {"points": [[0, -20], [8, -20], [6, -30], [0, -30]], "closed": true}},
  {"command": "sketch.finish", "params": {}},
  {"command": "solid.revolve", "params": {"name": "Knob", "sketch": "KnobShape", "axis": "Z", "angle": 360, "operation": "new", "body_name": "knob"}}
]}
```

## Facts that cost a run

- On plane `XZ` the sketch's y points down: height z is y = -z, and `offset`
  and `distance` run along +Y. On `YZ`, x is Y and y is Z, along +X.
- An edge or face is picked by a point on it, in plain numbers: the middle of
  an edge, never its end. A miss is refused with the distance to the nearest.
- A box or cylinder that joins must overlap the body, not only touch it.
- `solid.hole` goes through everything behind it unless it has a `depth`.
- A cut that misses builds: `render` calls it a `DEFECT` with the feature's
  name. Round the outside corners before `solid.shell`.
- `N feature(s) of model.json fail`: no version was made; the first one named
  is the cause. `no print face marked, or its face is gone: lid`: that body
  prints as it stands; mark it.
- `count` takes a parameter added with `"unit": ""`.
- `timeline.edit` sets a feature's own fields; a wrong one is answered with
  the list. A wrong size is refused with the feature that breaks.
- Another command: `solidcraft-cli commands thread` lists those whose name
  holds "thread" with their parameters, about 10 KB: filter on the full name.
