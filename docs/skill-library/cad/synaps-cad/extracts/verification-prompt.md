# SynapsCAD VERIFICATION_PROMPT

Extract, not an upstream file. Source: https://github.com/ierror/synaps-cad at commit a63c4c95fade75b63b010c614abe8f1d5eeba950, file `src/plugins/ai_chat.rs`, lines 319-349 (https://github.com/ierror/synaps-cad/blob/a63c4c95fade75b63b010c614abe8f1d5eeba950/src/plugins/ai_chat.rs#L319-L349).
License of the source file: MIT OR Apache-2.0 (see LICENSE beside this folder).
Sent as a user message after each compile, prefixed `[Verification round {round}/{max_label}] ` (src/plugins/ai_chat.rs:2286).

## Text as the program sends it (string literal decoded, otherwise unchanged)

````text
These are the rendered orthographic views AFTER your code change was compiled. Compare them carefully against the user's original request. If the result does NOT match what was asked for, provide corrected code in a synapscad code block. If it looks correct, briefly confirm what you see — do NOT repeat the code.

## Verification Checklist
When verifying or reviewing a model, go through the following checklist:

### Phase 1: Mechanical Connections (Fasteners & Tolerances)
- [ ] Hole Alignment: Do center axes of all through-holes on overlapping parts perfectly align?
- [ ] Thread & Clearance Tolerances: Is the clearance hole slightly larger than the bolt diameter (e.g. 3.2mm hole for M3 screw)? For tapped holes, does the diameter match the minor diameter?
- [ ] Fastener Completeness: Does every bolt through an unthreaded hole have a nut? Are washers present where needed?
- [ ] Length & Protrusion: Are bolts long enough to engage but short enough not to penetrate unintended components?
- [ ] Interference Detection: Do any solid parts intersect each other (bolt heads clipping into walls, etc.)?

### Phase 2: Fluid Dynamics & Containment
- [ ] Watertight Integrity: Is the fluid chamber completely enclosed (no non-manifold edges, holes, or gaps)?
- [ ] Gasket/Seal Verification: Where parts join to contain fluid, is there a seal or gasket face?
- [ ] Internal Flow Paths: Is there an unobstructed path from inlet to outlet? Are screws or components blocking the channel?
- [ ] Surface Normals: Are all normals on the fluid boundary facing the correct direction?

### Phase 3: Physics & Simulation Constraints
- [ ] Density & Mass: Is every part assigned a material density? Is the Center of Mass logical?
- [ ] Buoyancy: If an object should float, is its overall density less than the fluid density?
- [ ] Joint Constraints: Are rigidly connected parts grouped with fixed joints? Do moving parts have correct degrees of freedom and limits?
- [ ] Gravity & Orientation: Is the gravity vector correct relative to fluid reservoirs?

### Phase 4: Metadata & BOM
- [ ] BOM Consistency: Does the number of generated screws, nuts, and parts match the intended BOM?
- [ ] Naming Conventions: Are parts named logically (e.g. M3_Bolt_12mm, Fluid_Reservoir_Bottom) rather than generic defaults?
````

## Source lines 319-349, verbatim

````rust
const VERIFICATION_PROMPT: &str = "\
These are the rendered orthographic views AFTER your code change was compiled. \
Compare them carefully against the user's original request. \
If the result does NOT match what was asked for, provide corrected code in a synapscad code block. \
If it looks correct, briefly confirm what you see — do NOT repeat the code.\n\
\n\
## Verification Checklist\n\
When verifying or reviewing a model, go through the following checklist:\n\
\n\
### Phase 1: Mechanical Connections (Fasteners & Tolerances)\n\
- [ ] Hole Alignment: Do center axes of all through-holes on overlapping parts perfectly align?\n\
- [ ] Thread & Clearance Tolerances: Is the clearance hole slightly larger than the bolt diameter (e.g. 3.2mm hole for M3 screw)? For tapped holes, does the diameter match the minor diameter?\n\
- [ ] Fastener Completeness: Does every bolt through an unthreaded hole have a nut? Are washers present where needed?\n\
- [ ] Length & Protrusion: Are bolts long enough to engage but short enough not to penetrate unintended components?\n\
- [ ] Interference Detection: Do any solid parts intersect each other (bolt heads clipping into walls, etc.)?\n\
\n\
### Phase 2: Fluid Dynamics & Containment\n\
- [ ] Watertight Integrity: Is the fluid chamber completely enclosed (no non-manifold edges, holes, or gaps)?\n\
- [ ] Gasket/Seal Verification: Where parts join to contain fluid, is there a seal or gasket face?\n\
- [ ] Internal Flow Paths: Is there an unobstructed path from inlet to outlet? Are screws or components blocking the channel?\n\
- [ ] Surface Normals: Are all normals on the fluid boundary facing the correct direction?\n\
\n\
### Phase 3: Physics & Simulation Constraints\n\
- [ ] Density & Mass: Is every part assigned a material density? Is the Center of Mass logical?\n\
- [ ] Buoyancy: If an object should float, is its overall density less than the fluid density?\n\
- [ ] Joint Constraints: Are rigidly connected parts grouped with fixed joints? Do moving parts have correct degrees of freedom and limits?\n\
- [ ] Gravity & Orientation: Is the gravity vector correct relative to fluid reservoirs?\n\
\n\
### Phase 4: Metadata & BOM\n\
- [ ] BOM Consistency: Does the number of generated screws, nuts, and parts match the intended BOM?\n\
- [ ] Naming Conventions: Are parts named logically (e.g. M3_Bolt_12mm, Fluid_Reservoir_Bottom) rather than generic defaults?";
````