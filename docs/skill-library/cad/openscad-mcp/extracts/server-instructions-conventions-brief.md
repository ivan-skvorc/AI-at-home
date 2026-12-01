# openscad-mcp MCP server instructions (conventions brief)

Extract, not an upstream file. Source: https://github.com/RobertCoop/openscad-mcp at commit bde0b238c29c45408fef6f54aae7a1a14d5b64ee, file `src/openscad_mcp/reference.py`, lines 1370-1388 (https://github.com/RobertCoop/openscad-mcp/blob/bde0b238c29c45408fef6f54aae7a1a14d5b64ee/src/openscad_mcp/reference.py#L1370-L1388).
License of the source file: MIT (see LICENSE beside this folder).
Sent to every MCP client as the server `instructions=` string: src/openscad_mcp/server.py:60-71 returns `conventions_brief()` (src/openscad_mcp/reference.py:1496-1502), which returns this constant.

## Text as the program sends it (string literal decoded, otherwise unchanged)

````text
Modelling conventions (OpenSCAD, this server):
- Units are millimetres. Z is up, right-handed, XY is the build plate.
- Put the part origin at a meaningful datum, normally bottom-centre (centred in X and Y, base at Z=0), and state the datum in a comment.
- One module per physical part, with a `part` parameter or separate named modules, so any one part or the whole assembly can be rendered.
- Overlap coplanar boundaries in union/difference by an epsilon of 0.01 mm; extend cutting solids past both faces. Never inset: exact coincidence gives non-manifold geometry.
- Declare every key dimension as a commented top-level variable. No magic numbers in geometry.
- Make clearance an explicit named variable, e.g. `clearance = 0.15; // per side`. If BOSL2 is available, set `$slop` once instead and let its modules apply it (BOSL2 applies $slop per side; its default is 0).
- $fn moderately: 24 while iterating, 64+ for final renders and export.
- Prefer `include <BOSL2/std.scad>` when BOSL2 is installed.
- echo() the assumptions and derived sizes; assert() the constraints that must hold.
- Check results with the measurement tool, not by judging the rendered picture.

````

## Source lines 1370-1388, verbatim

````python
_CONVENTIONS_BRIEF = """\
Modelling conventions (OpenSCAD, this server):
- Units are millimetres. Z is up, right-handed, XY is the build plate.
- Put the part origin at a meaningful datum, normally bottom-centre (centred in X and Y, \
base at Z=0), and state the datum in a comment.
- One module per physical part, with a `part` parameter or separate named modules, so any \
one part or the whole assembly can be rendered.
- Overlap coplanar boundaries in union/difference by an epsilon of 0.01 mm; extend cutting \
solids past both faces. Never inset: exact coincidence gives non-manifold geometry.
- Declare every key dimension as a commented top-level variable. No magic numbers in \
geometry.
- Make clearance an explicit named variable, e.g. `clearance = 0.15; // per side`. If BOSL2 \
is available, set `$slop` once instead and let its modules apply it (BOSL2 applies $slop per \
side; its default is 0).
- $fn moderately: 24 while iterating, 64+ for final renders and export.
- Prefer `include <BOSL2/std.scad>` when BOSL2 is installed.
- echo() the assumptions and derived sizes; assert() the constraints that must hold.
- Check results with the measurement tool, not by judging the rendered picture.
"""
````