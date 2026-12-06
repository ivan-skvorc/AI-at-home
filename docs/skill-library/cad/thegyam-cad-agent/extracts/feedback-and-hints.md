# cad-agent tool, feedback and checker hints

Extract, not an upstream file. Source: https://github.com/TheGyam/cad-agent at commit 48c768feeb40ebc7ffc8921f2e3f571553a9f709, files `agent/llm.py` lines 17-32 (https://github.com/TheGyam/cad-agent/blob/48c768feeb40ebc7ffc8921f2e3f571553a9f709/agent/llm.py#L17-L32), `agent/loop.py` lines 141-156 (https://github.com/TheGyam/cad-agent/blob/48c768feeb40ebc7ffc8921f2e3f571553a9f709/agent/loop.py#L141-L156) and `agent/checker.py` lines 95-105 and 267-275 (https://github.com/TheGyam/cad-agent/blob/48c768feeb40ebc7ffc8921f2e3f571553a9f709/agent/checker.py#L95-L105, https://github.com/TheGyam/cad-agent/blob/48c768feeb40ebc7ffc8921f2e3f571553a9f709/agent/checker.py#L267-L275).
License of the source files: MIT (see LICENSE beside this folder).
The tool definition is sent in every condition. The tool result is `feedback(violations, hints=guided)`; in the guided conditions (D, E, F) each violation's `hint` is shown and, when an attempt after the first fails, the `history()` block is appended (agent/loop.py:209-212). These texts are built from measured values at run time, so they are shown here as templates; `{...}` marks a value the program fills in.

## Text as the program sends it (templates decoded, otherwise unchanged)

### Tool `run_and_check` (agent/llm.py:17-32)

````text
name: run_and_check
description: Run a complete CadQuery script that assigns the finished part to a variable named `result`, then measure the part against the spec. Returns PASS, or every violation found, with measured and expected values.
parameter code (string, required): The complete Python script.
````

### Tool result (agent/loop.py:141-149)

````text
PASS
````

or

````text
FAIL
- {category}: {message}
  hint: {hint}        (guided conditions only, when the violation has one)
...one line pair per violation...
Fix every violation and call run_and_check again with the complete script.
````

### Earlier attempts, appended in the guided conditions after a failed retry (agent/loop.py:152-156)

````text
Earlier attempts on this part:
- attempt {n}: {categories, comma-separated, or "pass"}
...one line per earlier attempt...
If the same failure repeats, build that feature a different way.
````

### Hint when the part is several solids (agent/checker.py:95-105)

Attached to `invalid_solid: expected exactly one solid, found {N}` (agent/checker.py:69). It lists up to six solids, largest first, each with its bounding box measured from the minimum corner of all of them:

````text
the separate solids are: {volume} mm3 from ({x0}, {y0}, {z0}) to ({x1}, {y1}, {z1}); ... . Join features with .union(); a boss or rib must overlap the body to join it.
````

### Hint on the first hole violation (agent/checker.py:267-275)

````text
round holes found in the part: {d} mm along {axis} at ({x}, {y}), {depth} mm deep; ...   (up to 12 holes)
the part has no round holes                                                 (when none was found)
````

and, when a hole is off position and every found hole lies along X, Y or Z, this sentence is added:

````text
. Holes a little off usually come from a workplane centred on the face; build the part from the origin with centered=False and use .workplane(origin=(0, 0, 0)), so spec positions are plain coordinates
````

## Source lines, verbatim

### agent/llm.py:17-32

````python
RUN_AND_CHECK = {
    "type": "function",
    "function": {
        "name": "run_and_check",
        "description": (
            "Run a complete CadQuery script that assigns the finished part to a variable named "
            "`result`, then measure the part against the spec. Returns PASS, or every violation "
            "found, with measured and expected values."
        ),
        "parameters": {
            "type": "object",
            "properties": {"code": {"type": "string", "description": "The complete Python script."}},
            "required": ["code"],
        },
    },
}
````

### agent/loop.py:141-156

````python
def feedback(violations: list[dict], hints: bool = False) -> str:
    if not violations:
        return "PASS"
    lines = []
    for v in violations:
        lines.append(f"- {v['category']}: {v['message']}")
        if hints and v.get("hint"):
            lines.append(f"  hint: {v['hint']}")
    return "FAIL\n" + "\n".join(lines) + "\n" + RETRY


def history(attempts: list[dict]) -> str:
    """One line per earlier attempt, so the model sees a mistake it keeps repeating."""
    lines = [f"- attempt {a['attempt']}: " + (", ".join(a["categories"]) or "pass") for a in attempts]
    return ("Earlier attempts on this part:\n" + "\n".join(lines) +
            "\nIf the same failure repeats, build that feature a different way.")
````

### agent/checker.py:95-105

````python
def _solids_hint(solids: list) -> str | None:
    if not solids:
        return None
    lo = cq.Compound.makeCompound(solids).BoundingBox()
    parts = []
    for s in sorted(solids, key=lambda s: -s.Volume())[:6]:
        bb = s.BoundingBox()
        parts.append(f"{s.Volume():,.0f} mm3 from {_fmt((bb.xmin - lo.xmin, bb.ymin - lo.ymin, bb.zmin - lo.zmin))} "
                     f"to {_fmt((bb.xmax - lo.xmin, bb.ymax - lo.ymin, bb.zmax - lo.zmin))}")
    return ("the separate solids are: " + "; ".join(parts) +
            ". Join features with .union(); a boss or rib must overlap the body to join it.")
````

### agent/checker.py:267-275

````python
    if out:
        listed = "; ".join(f"{f['d']:.2f} mm along {f['axis'].upper()} at {_fmt(f['at'])}, {f['depth']:.1f} mm deep"
                           for f in found[:12])
        out[0]["hint"] = f"round holes found in the part: {listed}" if found else "the part has no round holes"
        if any(v["category"] == "hole_position" for v in out) and all(
                f["axis"] != "other" for f in found):
            out[0]["hint"] += (". Holes a little off usually come from a workplane centred on the face; "
                               "build the part from the origin with centered=False and use .workplane(origin=(0, 0, 0)), "
                               "so spec positions are plain coordinates")
````
