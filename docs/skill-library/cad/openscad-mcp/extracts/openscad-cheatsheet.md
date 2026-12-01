# openscad-mcp OpenSCAD cheatsheet ("things that are commonly got wrong")

Extract, not an upstream file. Source: https://github.com/RobertCoop/openscad-mcp at commit bde0b238c29c45408fef6f54aae7a1a14d5b64ee, file `src/openscad_mcp/reference.py`, lines 1390-1418 (https://github.com/RobertCoop/openscad-mcp/blob/bde0b238c29c45408fef6f54aae7a1a14d5b64ee/src/openscad_mcp/reference.py#L1390-L1418).
License of the source file: MIT (see LICENSE beside this folder).
Returned by `cheatsheet()` (src/openscad_mcp/reference.py:1505-1507), served through the `reference` tool's cheatsheet topic.

## Text as the program sends it (string literal decoded, otherwise unchanged)

````text
OpenSCAD reminders (things that are commonly got wrong):
- Variables are compile-time. The LAST assignment in a scope wins for the whole scope. You
  cannot accumulate in a for loop; use a list comprehension, recursion, or let().
- for() instantiates children per value and UNIONS them. Use intersection_for() to intersect.
- difference() keeps child 1 and subtracts all later children. Order matters.
- center: cube/square/cylinder default center=false (positive octant / on Z=0); sphere is
  always centred. center=true centres on the origin.
- Transforms (translate/rotate/mirror/scale) apply innermost-first: translate() rotate()
  cube() rotates, then translates. rotate() is in degrees, applied X then Y then Z.
  mirror(v) reflects across the plane through the origin normal to v; it does not translate.
- hull() = convex hull, the cheap rounded-slot trick. minkowski() rounds but is very slow.
- linear_extrude(height, center, convexity, twist, slices, scale) and
  rotate_extrude(angle, convexity); the rotate_extrude child must lie in X>=0.
- offset(r=) rounds corners, offset(delta=) keeps them sharp, offset(delta=, chamfer=true)
  chamfers. 2D only.
- projection() flattens the silhouette; projection(cut=true) sections at Z=0.
- Modifiers: % background (excluded), # highlight (kept), ! render only this subtree,
  * disable. Remove % and # before export.
- assert(cond, "msg") enforces design constraints; echo() reports computed values.
- let(a=1) binds for one child. List comprehensions: [for (i=[0:5]) i*2], with if/let.
  each flattens a nested list.
- is_undef(x) tests an unset variable; also is_num, is_string, is_list, is_bool.
- $fn overrides $fa (min angle, default 12) and $fs (min size, default 2). Prefer setting it
  per object: cylinder(r=5, $fn=64).
- import("f.stl", convexity=10): without adequate convexity, preview shows holes.
- text() needs a font installed; a missing font falls back silently and changes size.
- 2D and 3D cannot be mixed in a boolean. Extrude first, or use projection().

````

## Source lines 1390-1418, verbatim

````python
_CHEATSHEET_TEXT = """\
OpenSCAD reminders (things that are commonly got wrong):
- Variables are compile-time. The LAST assignment in a scope wins for the whole scope. You
  cannot accumulate in a for loop; use a list comprehension, recursion, or let().
- for() instantiates children per value and UNIONS them. Use intersection_for() to intersect.
- difference() keeps child 1 and subtracts all later children. Order matters.
- center: cube/square/cylinder default center=false (positive octant / on Z=0); sphere is
  always centred. center=true centres on the origin.
- Transforms (translate/rotate/mirror/scale) apply innermost-first: translate() rotate()
  cube() rotates, then translates. rotate() is in degrees, applied X then Y then Z.
  mirror(v) reflects across the plane through the origin normal to v; it does not translate.
- hull() = convex hull, the cheap rounded-slot trick. minkowski() rounds but is very slow.
- linear_extrude(height, center, convexity, twist, slices, scale) and
  rotate_extrude(angle, convexity); the rotate_extrude child must lie in X>=0.
- offset(r=) rounds corners, offset(delta=) keeps them sharp, offset(delta=, chamfer=true)
  chamfers. 2D only.
- projection() flattens the silhouette; projection(cut=true) sections at Z=0.
- Modifiers: % background (excluded), # highlight (kept), ! render only this subtree,
  * disable. Remove % and # before export.
- assert(cond, "msg") enforces design constraints; echo() reports computed values.
- let(a=1) binds for one child. List comprehensions: [for (i=[0:5]) i*2], with if/let.
  each flattens a nested list.
- is_undef(x) tests an unset variable; also is_num, is_string, is_list, is_bool.
- $fn overrides $fa (min angle, default 12) and $fs (min size, default 2). Prefer setting it
  per object: cylinder(r=5, $fn=64).
- import("f.stl", convexity=10): without adequate convexity, preview shows holes.
- text() needs a font installed; a missing font falls back silently and changes size.
- 2D and 3D cannot be mixed in a boolean. Extrude first, or use projection().
"""
````