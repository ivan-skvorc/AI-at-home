<!-- RAG-passport: file=references/validation.md | skill=scad-modeler | applies_to=[validation, gates, connectivity, bbox, holes, collisions, motion, bores, subfeature-overlap, printability] | version=2026-09-11 | source=split from SKILL.md section 7 (progressive disclosure, RAG T3) -->
# Validation cycle — full reference

Moved out of `SKILL.md` §7 on 2026-09-11 (progressive disclosure: the run order and
what each gate catches stays in SKILL.md; the reasoning history, exact declaration
fields, tolerances and edge cases live here). **Nothing was removed** — this is the
verbatim former §7 body.

Read this when: a gate fails and you need the cause; you are declaring `joints.json` /
`bores.json` fields (`expected_bounds`, `forbidden_regions`, `derivation`,
`multi_region_ok`, `joint_type`); you need tolerance derivations or exit-code
semantics; or you are deciding whether a check is wired into `validate_scad.sh` or
manual.

## Contents

| Gate | Wired into `validate_scad.sh --all`? |
|---|---|
| `env_gate.py` (Python modules, OpenSCAD, included libraries and their `libs.lock` versions; `env=FAIL` → exit 5, nothing else runs) | yes, always first |
| `hooks/scad_stop_gate.py` (Claude Code Stop hook, when registered in settings -- the installer warns if it is not: a session that edited a `.scad` cannot end until `build/.validation_state.json` holds that file's current sha256; README → Stop gate) | no, runs when the session ends |
| Analytic pre-flight (`assert()` in params.scad) | yes |
| `check_assumptions.py` (calculations.md Criticality) | yes, opt-in by file |
| `check_service_envelope.py` | yes, opt-in by file (no file = SKIP, not PASS) |
| `check_connectivity.py` | yes, always; an enclosed cavity is FAIL unless `// EXPECTED_CAVITIES: N` matches (P23) |
| `check_dimensions.py` (EXPECTED_BBOX) | yes; the declaration is required (`declarations`, P15), or `// NO_BBOX: <why>` |
| `check_features.py` (EXPECTED_HOLE) | yes, opt-in by declaration |
| `check_topology.py` (EXPECTED_THROUGH_HOLES) | yes; the declaration is required (`declarations`, P15), or `// NO_THROUGH_HOLES_CHECK: <why>` |
| `acceptance.py check` (`acceptance`, P5) | yes, when acceptance.json exists: FAIL if unapproved, changed after approval, or a part declares other numbers |
| `check_joint_graph.py` (`joints`, P4) | yes, 2+ printable parts: FAIL when a part is in no joints.json contact and no attachments.json entry (`part`/`to`) and has no `// NO_JOINT: <reason>` |
| `check_joint_graph.py --geometry` (`contact_geometry`, P26) | yes, after the positioned render when joints.json or attachments.json exists: every contact pair and attachment `part` → `to` must name real parts exactly and their positioned meshes must be within 1 mm (a declaration alone let a shelf 110 mm above its base pass) |
| `bore_candidates.py` (P3) | no, a generator: every subtracted cylinder from the CSG tree as a bores.json entry, for you to prune |
| `check_sensitivity.py` (`sensitivity`, P13) | yes, opt-in by `// SENSITIVE_TO: param`: re-renders with param x1.5, FAIL when bbox and volume do not change (a hard-coded number) |
| `check_proportions.py` (`proportions`, P6) | yes, opt-in by `// PROPORTION: z/x = 2.6 +- 0.05` (terms x, y, z, `w_x@F`, `w_y@F`): FAIL when a ratio is outside its tolerance or a line is unreadable |
| `check_silhouette.py` (`silhouette`, P6) | yes, opt-in by `// SILHOUETTE: front ref.png >= 0.85`: IoU of the projected outline vs a cut-out reference, each normalised to its own bbox; needs Pillow |
| `declarations` (in validate_scad.sh) | yes, every printable part: FAIL when it declares neither the size nor the through-holes (or their NO_ form with a reason) |
| `check_scad_lint.py` (computed defaults, rounded standards) | yes, always |
| `check_assembly_sequence.py` (`assembly_sequence`, P35) | yes, after the positioned render (2+ parts): greedy disassembly, each part must slide out along some straight line (±X/Y/Z, then 20 diagonals and 30 sphere directions) past the remaining parts; contact within 0.05 mm is not a collision. FAIL names trapped parts; `assembly.json` `{"inserted_before": [{"part","reason"}], "flex": [...]}` skips and names exceptions (a name matching no STL = usage error); no positioned STLs or every part excepted = SKIP. Parts overlapping as built (press fit, snap) block each other unless `"press_fit": [{"pair","direction","reason"}]` lets them separate along ±direction; a removal that needs an undeclared overlap = exit 2 `NOT VERIFIED`. Step = half the 2nd-percentile wall thickness (min 0.1 mm), so thin walls are not jumped; time budget out = exit 2. Straight translation only |
| `check_fits.py` (`fits`, P32/P36) | yes, after the positioned render: `joints.json` contacts with a `"fit"` are measured (see "Fits" below); no fit declared and no undeclared near-contact, or no positioned STLs = SKIP. Undeclared near-contact only WARNs (exit 0), `--strict` FAILs |
| `check_collisions.py` | yes, whenever `assembly.scad` exists (declaration optional — was gated on `joints.json`, a chicken-and-egg) |
| `motion_sweep.py` | yes, when motion declared |
| `check_limits.py` (`limits`, P25) | yes, always: SKIP without `limits.lock`; FAIL when any gate limit was loosened or removed, or a new `NO_*` opt-out appeared — see § Protected limits |
| `check_behavior.py` (`behavior`, P23) | yes; required (FAIL when absent) for `assembly.scad` with 2+ printed parts, and every printed part must be a body (P26): HOLDS / MOVES / STANDS over a pose grid, parts AND vitamins — see § Assembly behaviour |
| `check_bore_reachability.py` | yes, opt-in by bores.json |
| `check_attachment.py` | yes, opt-in by attachments.json |
| `check_subfeature_overlap.py` | yes, opt-in via `// SUBFEATURES: a, b, c` (2+ names) — renders each solo through the part file's guarded `SUBFEATURE` switch, per part |
| `check_printability.py` | **no** — manual, standalone |
| `check_fea.py` (`fea`, P51) | yes, when fea.json exists: linear static FEA with a 3-level convergence gate; no FEA venv = SKIP, not converged / DOF cap = INCONCLUSIVE |
| `check_dynamics.py` (`dynamics`, P59) | yes, when dynamics.json exists: mass properties, actuator sizing, modal f1 (FEA venv); modal not converged / DOF cap / no venv next to other checks = INCONCLUSIVE, modal alone without the venv = SKIP |
| `check_step.py` (`step`, P50) | yes, for every `parts/<name>.py` build123d part: the STEP re-imports with >= 1 solid and its B-rep volume matches the STL volume within area x 0.01 mm; no `.py` part = SKIP, no STEP venv = INCONCLUSIVE (the part is not built) |
| `check_intake.py` (`intake`) | yes, when `design_manifest.json` exists (S-4, 2026-11-01); `requirements.json` alone stays SKIP (GenKit generator input, another schema) |

**`check_subfeature_overlap.py` was written and tested but never fed.** It needs the
sub-features exported SOLO, before `union()`, and nothing in the workflow produced such
exports — so it reported SKIP in every project (0 of 11 declared the input) while
this file listed it as "manual". The template and `validate_scad.sh` now produce them: add
`// SUBFEATURES: a, b, c` to a part file, give each name its own module and a guarded
`SUBFEATURE` dispatch, and the check runs per part. Run it PER PART, never across
parts — sub-features live in their part's local coordinates, so comparing two
different parts' sub-features reports meaningless overlap (measured: 196779 mm³
between `base.stl` and `frame_module.stl` that way).
| `check_dependencies.py` | **no** — on-demand analysis (`--change`), not a gate |
| `check_drawing.py` (P57) | optional gate `drawing`, only when `drawing.json` exists (`--all`); otherwise on demand: writes the manufacturing drawing / BOM and gates it against the mesh (see § Manufacturing drawings) |

**Every `--all` run writes `build/.validation_state.json`** — when it ran, the verdict, the five
coverage counts, and a SHA-256 per source file. Two things depend on it: a validated
project and a never-validated one were previously indistinguishable by inspection, and a
digest per source is what separates "this was validated" from "this was validated before
someone edited params.scad". The run also names its own next command in the last line of
output, because that instruction lived 600 lines into SKILL.md and was skipped.
Regression: `tests/fixtures/run_leaves_trace/`.

**Every row above emits a `CHECK_RESULT` line on every run**, including the ones that
do not run. The status vocabulary is **five-valued, not a boolean**, following
SARIF's `result.kind` (pass / fail / notApplicable, plus `open` for "could not
determine"), TTCN-3's five-value `verdicttype` (`inconc` and `none` are
verdicts, not annotations) and pytest's exit 6 for "no tests collected":

| Status | Meaning |
|---|---|
| `PASS` / `FAIL` | ran; the answer is known |
| `SKIP` | does not apply to this project — the reason names the missing declaration or file |
| `INCONCLUSIVE` | **ran and could not determine an answer**: assembly.scad's MODE switch broken, fewer than 2 positioned parts, STLs unreadable |
| `ADVISORY` | ran and reports, but is not a gate |

An `INCONCLUSIVE` must never be read as success and must never be collapsed into
either `SKIP` or `FAIL` — the next action differs: fix the checker or its inputs,
not the model. `check_rules.py` reports it as its own `[INCONC]` verdict and keeps the
run non-green. Before 2026-09-12 all three non-passing cases printed as one `SKIP`,
and `check_printability.py` — which RUNS and flagged 4 of 4 real parts — carried that
label, which is a false statement about the tool.
`check_dimensions.py` report surfaced **3 previously invisible bbox failures**
(`nas_post`, `post`, `side_panel` in `server_rack_modular_v4`) that had been
firing silently on every run.
| load / strength | `check_strength.py` (`strength`, P24): declared heat-set insert holes, `loads.json` beam cases (bending + shear), `screw_pullout`, `press_fit`, `shaft` (hollow, torsion + bending), `spring` (compression), `snap` (cantilever strain + mating force), `column` (Euler/Johnson buckling), `thermal` (HDT); no FEA, fatigue |
| tolerance stack-up | `check_stackup.py` (`stackup`, P45): `stackup.json` chains, worst case and RSS gap against `min_gap_mm` / `max_gap_mm`; sizes declared, not measured |
| metal fatigue / bolts / welds | `check_metal_strength.py` (`metal`, P53-P55): `metal_loads.json` `fatigue`, `bolted_joint`, `weld` cases, analytic (Shigley ch. 6, 8, 9); no S-N for steel, Miner, embedment, weld fatigue or HAZ |
| part relations | `check_relations.py` (`relations`, P49b): `relations.json` coaxial / coplanar / parallel / perpendicular / symmetric between positioned parts; ambiguous feature selection is a usage error |
| linear static FEA | `check_fea.py` (`fea`, P51): `fea.json` cases on `build/<part>.stl`, gmsh + scikit-fem P2 in the optional FEA venv, >= 3 mesh levels must agree within 5 %; linear elastic only, no contact or buckling |
| dynamics | `check_dynamics.py` (`dynamics`, P59): `dynamics.json` mass / centre of mass / inertia per body and assembly, rotary and linear actuator sizing vs the motor datasheet, modal f1 vs a minimum in the FEA venv; rigid bodies, no damping, transient or nonlinear |
| metal DFM | `check_metal_dfm.py` (`dfm`, P52): `dfm.json` per part `cnc` (inside corner radius vs tool radius, pocket depth vs tool reach, hole depth / d, on the part mesh) or `sheet` (min bend radius, hole-to-bend 4t, hole d >= t, min flange 4t, hole-to-edge, bend relief, K-factor flat length, DXF flat pattern), CNC undercut vs declared `setups`, `weld` torch access; no weld joint types |
| manufacturing drawing / BOM | `check_drawing.py` (P57; gate `drawing` with drawing.json): 3 orthographic views (ISO first angle, `--third-angle`) with hidden (dashed) and inner edges, sections with hatch, cutting-plane arrows and wall runs, overall size + declared holes dimensioned (optional ordinate), per-dimension tolerances (± or ISO 286) linked to the P45 stack-up, title block, declared ISO 1101 frames only with leaders, DXF + SVG, no overlapping text; every stated dimension re-measured on the STL; `--bom` qty / mass / fasteners / purchased parts; declared feature dimensions, detail views, datum triangles, ASME variant (P57d) |

---

```bash
bash scripts/validate_scad.sh --all
```

This renders every `.scad` file it finds under `parts/` plus `assembly.scad`,
checks the OpenSCAD install, and fails loudly on an empty STL — see the script for
exact flags (`--hardwarnings`, `--check-parameters=true`,
`--check-parameter-ranges=true` are all confirmed-real flags on the installed
OpenSCAD build, verified via `--help`).

**Before any part is rendered, it runs an analytic pre-flight gate** (added
2026-08-21): every `assert()` in `params.scad` gets evaluated at near-zero
cost (no real geometry, just a trivial placeholder solid so OpenSCAD doesn't
treat a definitions-only file as an empty-object failure). This exists
because the single most expensive class of defect found across every
project this skill has been used on was **purely algebraic** — two circular
features' outer radii summing to more than their actual center distance
(`r1 + r2 > center_distance`) — something one `assert()` line catches for
free, instead of requiring a full render, mesh export, collision analysis,
and human interpretation to discover after the fact (a real case took 12
validation rounds). **Write an `assert()` in `params.scad` for every
geometric relationship you can bound in closed form** (two circles: sum of
radii vs. center distance; two boxes: interval separation on at least one
axis; coaxial parts: axial clearance) **before writing the geometry that
depends on it** — this is not optional bookkeeping, it is the cheapest check
in the entire chain and it runs first.

Before any of that, it also runs two **project-level** gates (once, not per
part), both opt-in by file existence: `check_assumptions.py` fails if
`calculations.md` has any `Criticality: Critical` row in its decisions log
(§0.5/`references/planning.md`) still unresolved, and
`check_service_envelope.py` fails if a `service_envelope.md` exists with a
blank field. These target "unverified initial assumptions" and "service-load
mismatch" specifically — research (2026-08-19) found these to be the two
most evidence-backed root causes of real mechanical failures, and nothing
else in this chain checks either one, since every other check validates
geometry *against* the calculation table, not whether the table's own inputs
were right.

It also runs a **connectivity check** on every part, by default, with no
declaration needed: a single printed part must render as one connected
solid. A fix to one collision can silently break contact between two OTHER
features that used to touch — a leg widened to clear a gear teeth can lose
contact with the disc it was supposed to hold up, while the overall bounding
box and every other check still passes clean (`INCIDENTS.json`, 2026-08-19).
`scripts/check_connectivity.py` catches this via `trimesh`'s connected-body
count; declare `// EXPECTED_BODIES: N` only for the rare part that's
genuinely meant to be more than one disconnected solid in one STL.

**Read the valid-solid split, not just the body count.** `check_connectivity.py`
reports how many components are actually printable solids, because "N bodies" is
not the same finding as "N solids". Two real cases: a knurled knob whose pattern
never merged reports **3122** components of which only **48** have volume; four
rack panels report **5** components of which **1** is a solid and the other four
are zero-volume `4.6×1.7×4.6` shells left behind by a magnet-pocket
`difference()`. In both the raw count alone is misleading — the first looks
like a 2-body part if you ask the wrong property, and the second looks like a
genuinely split part when it is a boolean artifact. **Fix the boolean rather than
declaring `EXPECTED_BODIES`** when the extras are degenerate shells
(`INCIDENTS.json`, 2026-09-12).

### `// PREVIEW_FILE` — for a file that is not a printable part

A file under `parts/` that renders several variants **side by side** for a human
to compare is not one printed part: its bounding box is the box of the whole
arrangement and its "bodies" are the loose variants. Running the geometry checks
on it anyway produces a standing false FAIL on every run — and a check that cries
wolf every run is how a real FAIL gets trained into background noise.

```openscad
// PREVIEW_FILE: renders the 2U and the 1U post 12mm apart for comparison
```

With that line, `validate_scad.sh` skips connectivity, `EXPECTED_BBOX` and
`EXPECTED_HOLE` for that file and counts it in the run's
`INFO: N file(s) declared PREVIEW_FILE` line. The **render still runs** — a
preview that stops compiling is still an error. Measured on
`server_rack_modular_v4`: 16 FAIL lines → 13, and v8: 5 → 3, with every
remaining FAIL a real one (`INCIDENTS.json`, 2026-09-12).

Do **not** use it to silence a genuine multi-part file. If a file renders two
*different* printable parts (e.g. `nas_bay.scad` renders `nas_floor()` and
`nas_deck()`), that is a structural question — split the file or declare
`EXPECTED_BODIES` — not a preview.

It also runs a **bounding-box check** on any part that declares one, catching
the failure mode visual inspection alone misses: a part that renders and
*looks* right but is subtly the wrong size. Declare it in the part file, next
to the part's own dimension variables:

```openscad
// EXPECTED_BBOX: [40, 20, 15]
// EXPECTED_BBOX_TOL: 0.01     // optional: tightening-only (mm or [tx, ty, tz])
```

`validate_scad.sh` greps for that comment and, if present, runs
`scripts/check_dimensions.py --stl <rendered.stl> --scad <part.scad>`. The
tolerance is **derived from the model's own facet resolution**, not fixed: per
axis it is `max(tessellation bound, 0.005mm)`, with `$fn`/`$fa`/`$fs` read from
the part file and one level of its `include`s. Because the derived bound assumes
the worst case that the entire axis extent is one faceted circle (at `$fn=64` a
180mm part gets ~0.22mm of slack), parts whose outer extents are planar or
axis-aligned circles with `$fn % 4 == 0` can declare `// EXPECTED_BBOX_TOL: 0.01`
(genkit's `emit_part.py` writes this automatically); the effective tolerance is
`max(min(declared, derived), 0.005mm)` so a declaration can only tighten the
gate, never loosen it. The former flat
`max(0.3mm, 1%)` was not a tessellation tolerance at all — at `$fa=2, $fs=0.3`
the real mesh error is ~0.003mm at Ø20 and ~0.030mm at Ø200, so it was 10–65×
too loose and would pass a part that was genuinely the wrong size. Pass
`--abs-tol/--rel-tol` to opt back into a flat tolerance for a part whose
declared bbox is deliberately a rounded nominal. No `EXPECTED_BBOX` = skipped.

**OpenSCAD startup crash (2026-11-29).** OpenSCAD 2026.10.11 on macOS sometimes segfaults ~0.1 s after
launch (a race between `setlocale` and Qt's sandbox check thread; crash reports in
`~/Library/Logs/DiagnosticReports/OpenSCAD-*.ips`). `validate_scad.sh` puts `scripts/bin` first in PATH, so every
render goes through `scripts/bin/openscad`, which reruns a run that died of a signal within 1 s (3 runs at most)
and prints `openscad shim: ... run N of 3` to stderr. A normal error or a later crash is returned unchanged.

**Volume and mass (P42, 2026-11-29).** The way CAD courses check a part drawn from a print (CSWA asks for
its mass): one number that a wrong hole, a missing pocket or a wrong wall changes even when the bbox is
right. Write the formula from the drawing's own numbers:

```openscad
// EXPECTED_VOLUME: 40*30*10 - cyl(3, 10) - 20*10*4   // mm3
// EXPECTED_MASS: 14.88 @ 1.24                         // g at g/cm3 (solid; infill not modelled)
// EXPECTED_MASS_TOL: 1%                               // only for an answer from another CAD kernel (CSWA: 1%)
```

Without `EXPECTED_MASS_TOL` the mass tolerance is half the last declared decimal; the percent is locked by
`check_limits.py` like `EXPECTED_VOLUME_TOL` (P37).

Allowed: numbers, `+ - * / ^ ( )`, `PI`, `sqrt`, `sin/cos/tan` (degrees), and `circle(r[, n])`,
`cyl(r, h[, n])`, `cone(r1, r2, h[, n])`, `sphere(r[, n])`. These four are the exact volume of OpenSCAD's
own facets: circle = inscribed n-gon `n/2 r² sin(2π/n)`, cone = frustum `h/3 (A1 + A2 + √(A1 A2))` with n of
the larger radius, sphere = `(n+1)//2` rings at polar angles `π(i+½)/rings`, summed as frustums. n defaults
to the fragments for r under the file's `$fn/$fa/$fs`; pass it when the primitive sets its own `$fn`.
Measured on OpenSCAD 2026.10 meshes: equal to 1e-16 (odd n and `$fa/$fs` included), so the tolerance is
float noise, `max(1e-5 V, 0.001 mm3)`. `PI` is an ideal circle the mesh never has: it needs
`// EXPECTED_VOLUME_TOL: <p>%` (locked in `limits.lock`, a new or bigger one is loosened). A mass with k
decimals gets ±0.5·10⁻ᵏ g. The formula is parsed from a whitelist (ast), never run as code; an unknown
name is a FAIL. `validate_scad.sh` runs it from `check_dimensions.py` with or without `EXPECTED_BBOX`.

A `minkowski() { ...; sphere(...); }` fillet adds its own term on top of that
bound: `2*r*(1-cos(pi/n))` at the **sphere's** radius and facet count, from
`scad_tessellation.minkowski_sphere_deficit()`. The radius resolves when it is
`r = `, `d = ` or positional, written as `+ - * /` and parentheses over number
literals and top-level scalars of the part or a file it `include`s (one level;
those scalars can be computed from each other the same way). The facet count
comes from the sphere's own `$fn`/`$fa`/`$fs`. The file's global values fill in
only when the `minkowski()` is top-level code. Anything else is **skipped, not
guessed**: function calls, module parameters or names rebound in the enclosing
module, `use`d files, `cylinder()`/`circle()`, a sphere inside a child module.
A skipped sphere adds 0, so the part keeps the tight tolerance.

**A bounding box is nearly blind to the error that actually breaks fits.**
OpenSCAD puts a polygon vertex at angle 0 (verified in upstream
`primitives.cc`), so the bbox touches the ideal radius on any axis where a
vertex lands — it sees the envelope, not the inscribed-polygon *across-flats*
deficit that makes a bore too tight. Green bbox check ≠ the bearing will seat.

For round fit-critical features, declare them and let them be measured:

```openscad
// EXPECTED_HOLE: [0, 0, 5, "Z", 8.0]   // axis point, axis, target across-flats Ø
```

`validate_scad.sh` then runs `scripts/check_features.py`, which slices the mesh
perpendicular to that axis and measures the shortest distance across the bore —
the dimension a shaft actually binds on. Default tolerance 0.05mm. It also
reports across-corners, and when a hole is short flat-to-flat while correct
across corners it names the cause: inscribed-polygon undersizing rather than a
wrong parameter.

How much this matters is entirely a function of facet resolution, which is why
it's worth checking: a Ø8 hole is undersized by 0.006mm at `$fa=2, $fs=0.3` —
negligible — but by **0.233mm at OpenSCAD's defaults**, which is a failed fit
that nothing else in this chain notices. Fix it with `true_hole_d()` from
`openscad-cad/references/patterns.scad` (Pattern 0) or by setting `$fa`/`$fs`
finer. See `references/tolerances.md` for which error layer is corrected where —
this is the CAD layer only, and the printer's own hole bias sits on top of it.

For assemblies of 3+ parts, also run interference/clearance checking:

```bash
python3 scripts/check_collisions.py --min-clearance 0.3 \
    --expected-contacts joints.json build/*.stl
```

It distinguishes three verdicts rather than one boolean, because "do they
overlap?" is the wrong question for a printed assembly:

- **Unintended interference** — overlap with nothing declaring it. Fail. If
  the overlap/gap is very shallow (within `--touch-tolerance`, default
  0.05mm) it's reported instead as **candidate intentional touch** — still
  a fail, but with a ready-to-paste `joints.json` stub, since this shape
  is often a benign design touch (a clamshell split line) that was
  correctly reasoned about but never formalized as a declaration
  (`INCIDENTS.json`, 2026-08-18/2026-08-22). A gap just past that, up to
  `--near-miss-tolerance` (default 0.2mm), is a non-fatal **near miss**
  note instead — that band is more often a real design sensitivity than a
  benign touch, so it's surfaced, not auto-suggested. Both are checked
  unconditionally, not only when `--min-clearance` is passed.
- **Insufficient clearance** — no overlap, but a gap below `--min-clearance`.
  Two parts 0.02mm apart pass a pure overlap test and fuse in the print, so
  without a threshold the check is close to meaningless. Default is 0 (overlap
  only); set it to something the process can actually resolve.
- **Intentional contact** — press fits, snap fits and threads are *supposed* to
  overlap. Declare them in `templates/joints.json` and they are range-checked
  by penetration depth (mm, matching the units `expected_interference_mm` is
  written in) instead of flagged; an undeclared overlap still fails, and a
  declared press fit whose parts don't touch fails too.
  (A part wholly inside the other, e.g. a 0.5 mm plate sunk in a block, reports the
  smallest axis translation that moves it out of the container's bounding box, not its
  own thickness; partial overlaps are unchanged. P28, 2026-11-27.) A pair within range
  is ALSO required to touch in exactly one contiguous region by default — a
  max-over-all-contact-points depth can't tell a legitimate contact zone from
  that same zone plus a separate, unrelated structural collision hiding
  behind the same declared range; confirmed live, not hypothetical: a
  declared gear-mesh contact's overlap split into 7 disjoint regions, one
  entirely outside the meshing feature's own extent (`INCIDENTS.json`,
  2026-08-19). Add `"multi_region_ok": true` on the contact entry only for a
  joint that genuinely touches in several places on purpose (a splined
  shaft, say) — but that only bounds the *count* of regions, not *where*
  they are. For a stronger "contact witness" authorizing only the specific
  location the declaration's own derivation describes, add
  `"expected_bounds"` (added 2026-08-21): an assembly-space bounding box
  every detected region must fall inside, regardless of `multi_region_ok`
  or how many regions there are — a region outside it fails as
  `UNAUTHORIZED CONTACT REGION` even for an otherwise-in-range pair. The
  negative complement is `"forbidden_regions"` (also added 2026-08-21): a
  list of assembly-space boxes a contact must *never* touch, for when the
  legitimate zone is awkward to bound tightly but a specific nearby feature
  must stay untouched regardless of the legitimate zone's shape — checked
  first, failing as `CONTACT IN FORBIDDEN REGION`. `expected_bounds` and
  `forbidden_regions` are independent and combinable. Also since 2026-08-21:
  **`"derivation"` is required whenever `expected_interference_mm` is
  declared** — a non-empty, human-written trace back to the source
  parameters/formula the range came from. A hand-typed range with no stated
  origin is exactly how a wrong declaration goes unnoticed (confirmed in
  this skill's own example project: an initial range was copied from an
  unrelated test fixture rather than derived from the actual gear
  geometry).

Exit codes: `0` pass, `2` degraded (a mesh wasn't watertight, or a declared
interference couldn't be measured — treat as *not checked*, not as pass), `3`
fail, `4` usage error. The non-watertight case previously printed a warning and
carried on while claiming otherwise in its own docstring; FCL results on a
non-watertight mesh aren't trustworthy, so it now changes the verdict. Use
`--strict` to make it a hard fail.

This is **one static pose**. For anything that moves, sweep it:

```bash
python3 scripts/motion_sweep.py --joints joints.json build/*.stl
```

Add a `motion` block to the same `joints.json` (see `templates/joints.json`):
each driver gets an axis, an origin, and a `ratio` — its motion per unit of the
sweep parameter. **Meshing external gears turn opposite ways, so one ratio is
negative**; getting that sign wrong produces a sweep that proves nothing.
Checked automatically since 2026-09-04: for a declared `gear_mesh` contact
whose both parts are also drivers in the same motion block, `motion_sweep.py`
refuses to sweep at all unless the ratios have opposite, nonzero signs —
opt out a genuine same-direction (internal/planetary) mesh with
`"joint_type": "internal_gear_mesh"`.

Gear face overlap (audit A1, 2026-11-28): for a parallel `gear_mesh` with `module`, the tooth-tip zones
(radius within one module of the tip) must overlap along the axis by the narrower face width, or by
`"min_face_overlap_mm"` for a deliberate partial mesh. Centre distance alone passed gears stacked axially.

End stops (P28, 2026-11-28): `"stops": {"ends": ["low", "high"], "within_deg": 5}` in a motion block says
the parts themselves stop the motion. Past each named end of `range_deg` the sweep continues (same step)
up to `within_deg`; the parts must touch (<= 0.05 mm) or interfere there, else FAIL "nothing stops ...".
The real stop angle is printed. Without `stops` nothing beyond the range is checked (a servo-limited
range is software, not a stop). Limit: stops are sampled at the motion's step.
`check_behavior.py` has the same idea for its pose grid: `"stops": [{"pose": {"A": 45}, "why": ".."}]` renders
that pose (on top of the dof pose) and FAILs `moves` "nothing stops the motion at A=45" unless two bodies that
are not a joint pair are within 0.05 mm; the meeting pair is printed.

Gear axes (P29/P32): a `gear_mesh` contact with `"module"` (plus optional `"pressure_angle"`,
`"profile_shift"`, `"helical"`) has its parallel-axis distance checked against BOSL2 `gear_dist()`.
For non-parallel axes declare `"kind"`: `"bevel"` (optional `"shaft_angle"`, default 90) FAILs unless the
two axes intersect (<= 0.05 mm) at that angle (+-0.1 deg); `"worm"` (`"module"`, `"worm_diam"` = worm pitch
diameter, optional `"worm"` = worm part name, default first of `pair`; the worm driver's `teeth` = its starts)
FAILs unless the axes are 90 deg +-0.1 and their common normal equals BOSL2 `worm_dist()` +-0.05 mm.
Without `"kind"`, non-parallel axes stay `NOT CHECKED`. Bevel pitch-cone apex (P32 rest): add
`"bevel_ref": {"<part>": "bevel_gear(teeth=.., mate_teeth=.., mod=.., ...)", ...}`, each part's own BOSL2 call with
every gear parameter it was made with (no `anchor`/`orient`). The check renders each call at `anchor="apex"`,
registers the part's tooth-tip line (the convex hull of its axial/radial profile, matched by length) against that
render and FAILs when the two apexes are more than 0.1 mm apart, naming how far each sits along its own axis from
the axes' intersection. Identical parameters fit to 1e-5 mm; a tip line that does not match the reference (other
parameters) is `NOT CHECKED`, as is a pair without `bevel_ref`. Limits: BOSL2 `bevel_gear` only; a feature that
reaches past the tooth tips changes the hull. Fixture `p32_bevel_apex_fail`.

Give `teeth` on every revolute driver and the sweep collapses to one tooth
pitch — 18° instead of 360° for a 20-tooth gear, a 20× saving — applied only
when every driver agrees on the period, which happens exactly when the gears
really mesh. Declared contacts stay exempt: a press fit is meant to touch.

A coarse pass is followed by fine re-sampling around the tightest position,
because that is where a clash narrower than the step hides. In testing this
mattered: on a swinging arm the worst clearance was not at the obvious 0° but
at 354.5°, where the arm's *corner* passes nearer than its flat end, and only
the refinement pass found it.

**This is sampling, not proof.** A clash narrower than the step and far from the
global minimum can still be missed. Lower `--step-deg` before concluding a
design is clear, and never widen `min_clearance_mm` to make a failure go away.

**None of the above proves a bore is actually reachable from outside the
part.** `body_count==1`/`is_watertight==True` both report clean for a
bearing/shaft bore that is a fully enclosed internal cavity — a sealed
tunnel with no path to any exterior surface — because an enclosed void is
still one connected, perfectly valid watertight shell.
`check_features.py` also reports clean, since it correctly measures the
bore's diameter wherever it's told to probe, regardless of whether that
location can be reached from outside. This is a real, confirmed failure
mode, not a hypothetical: a gearbox frame with three bearing towers built
as a cylinder with a bore drilled perpendicular through its own center
axis passed every check above while every one of those three bores was
sealed behind ~8mm of solid, un-bored material — the part was completely
unassemblable and nothing in this chain said so (`INCIDENTS.json`,
2026-08-19, "bearing bores never reached the tower's true exterior
surface").

For any bore/pocket meant to receive a bearing, shaft, or fastener
**from outside the part after printing**, verify the path is actually
open — a point-containment scan along the bore's own axis, from well
outside the part to the seat position, checking that every sampled point
is NOT inside the solid. `scripts/check_bore_reachability.py` does this:
declare each bore's axis segment (a far-outside start point, the real
seat position as `end`) in a project-root `bores.json`, and
`validate_scad.sh --all` picks it up automatically once that file
exists, checking every rendered part STL. Manually:

```bash
python3 scripts/check_bore_reachability.py --bores bores.json build/*.stl
```

The axis is ray-cast (no sampling gap), and the bore's full width is checked too: a ring of rays at
`diameter`/2 when the entry declares `diameter` (`bore_candidates.py` writes it), otherwise at the width
inferred from the hole wall at the seat (radial rays, across-flats; NOTE printed). So a ledge cutting into
the wall with the centreline still clear FAILs. An entry without `diameter` and with no closed hole wall
near its seat (an open slot) FAILs as `UNDECLARED`. Limit: an obstruction at the seat itself shrinks the
inferred width; declare `diameter` when the size matters. Fixtures: `bore_reachability_skin_fail`,
`bore_reachability_wall_fail`.

A wall centered exactly on a perpendicular tower's own axis is the
specific geometry that hides this: reaching the tower's true (curved)
exterior takes the tower's *full radius*, not a small fixed buffer, and a
bore that stops short leaves an enclosed cavity that every check above
calls clean. Do this for every bearing/shaft entry point declared in
§4.5, not just the ones that look tight in a render.

**Also not checked by anything above: overlap BETWEEN sub-features
inside the same single part.** `check_collisions.py` only ever compares
separately-exported STLs against each other — by the time two named
sub-modules (a tower, a wall, a boss) are `union()`-ed together and
exported as one part, they no longer exist as distinguishable objects, so
an overlap between them, however large, cannot be flagged: `union()` of
two overlapping solids is still one valid, watertight, single-body shell.
Confirmed: a bearing tower overlapped an unrelated motor-mounting cradle
in the same part by 419mm³, invisible through several rounds of "all
green" validation because both were part of one part's `union()`
(`INCIDENTS.json`, 2026-08-19).

For any part assembled from more than one named sub-module (a tower next
to a wall, a boss next to a cradle, ribs near a boss), export each
sub-module as its own solo STL (same local coordinate system, pre-union)
and check every pair with `scripts/check_subfeature_overlap.py`:

```bash
python3 scripts/check_subfeature_overlap.py sub_features/*.stl
```

Skip a pair only when the overlap is an intentional fusion (e.g. a boss
meant to blend into the tower it mounts on) — declare that explicitly with
`--exempt fusions.json`, the same way `joints.json` declares intentional
contact between separate parts in `check_collisions.py`, rather than
silently excluding it. This needs a mesh boolean engine (`pip install
manifold3d`) to measure overlap volume; without one it reports degraded,
not passed. Not wired into `validate_scad.sh` — solo sub-feature export is
an extra step the part file's author adds deliberately, the same way
assembly-positioned exports are a prerequisite for `check_collisions.py`,
not something the normal per-part render produces on its own.

Load and strength: only what `check_strength.py` (P24) is given, see § Static strength;
anything not declared there is still unchecked. FDM printability specifically — minimum wall thickness,
unsupported overhang — now has a standalone check (added 2026-08-22,
after independent research confirmed real precedent for both as
pre-slicing, mesh-based checks: face-normal-vs-build-axis for overhang,
ray-cast local thickness for walls):

```bash
python3 scripts/check_printability.py --stl build/part.stl
```

**Horizontal holes (P47, 2026-11-29):** a round bore lying in the bed plane FAILs the overhang rule (its roof is
steeper than 45°); when the overhang regions curve round one horizontal axis the FAIL says so and suggests a 45°
teardrop or diamond top (hull of the circle and a point r·√2 above its centre), which passes. Fixture
`printability_horizontal_hole`. Measured with Bambu Studio 02.09 (X1C, 0.20 Standard, PLA Basic, tree support
30°): Ø4 0 s, Ø8 54 s, Ø12 78 s of support, teardrop Ø12 0 s, so our 45° rule is stricter than the slicer on
small holes (Ø4 FAILs here, prints there). The threshold is not relaxed without a primary source.

**Trapped volumes, in-place gaps, thick sections (P38 rest, 2026-11-30):** run on a watertight STL.
- A sealed internal cavity (a shell with negative signed volume) WARNs `TRAPPED VOLUME` under the default
  `--process fdm` (it prints closed; support inside can never come out) and FAILs under `--process sla|sls`: one drain /
  escape hole of >= 3.5 mm per hollow section (Hubs SLA https://www.hubs.com/knowledge-base/how-design-parts-sla-3d-printing/,
  Hubs SLS https://www.hubs.com/knowledge-base/how-design-parts-sls-3d-printing/). Only fully sealed cavities: a cavity
  opened by a hole smaller than 3.5 mm passes (not checked).
- Several bodies in one STL (print-in-place): the smallest gap between two of them FAILs `IN-PLACE GAP` under
  `--inplace-gap` (default fdm 0.5, sla 0.5, sls 0.6 mm: JLC3DP https://jlc3dp.com/blog/print-in-place-hinge; Hubs SLA
  "0.5mm clearance between moving parts"; Hubs SLS gives 0.3 for hinges, we keep the larger 0.6). Bodies that overlap read 0.
  Sampled distance (vertices + 4000 surface points per body), exact on flat faces, an upper bound on curved ones.
- `--max-thick MM` (no default, no guide gives a number) FAILs `THICK SECTION` when the largest inscribed ball
  (slices rasterised, Euclidean distance transform, voxel = max_thick/20) is wider; a large thin plate stays thin.
Fixtures `printability_trapped_volume_fail`, `printability_inplace_gap_fail`, `printability_thick_section_fail`.

**Slicer as a second opinion (P48, `slicer_oracle.py`, optional, not a gate):** slices each STL with Bambu
Studio's CLI (system profiles flattened along `inherits`, support on) and compares the support it prints with the
overhang verdict: AGREE, MISSED (slicer supports what we passed: exit 3, a possible false PASS) or STRICTER (we
FAIL what the slicer prints unsupported: note only). `SLICER_BIN` / `SLICER_PROFILES` override the app paths; no
slicer = SKIP. Fixture `slicer_oracle_stub` (stub slicer, so it runs in CI).

```bash
python3 scripts/slicer_oracle.py build/part.stl [--machine NAME --process NAME --filament NAME]
```

P38 rules (2026-11-27; thresholds and their source URLs are code comments in the script; ideas from
text-to-cad, MIT, re-written, no code copied): build volume along `--build-axis` (with `--bed X Y Z` an
oversize part FAILs and says when a 90° turn fits; without it the default 256³ is unverified, so only
`WARN: BUILD VOLUME`); overhang reported per region (area, centre), regions under 1 mm² ignored, 1° facet
tolerance; a flat ceiling is a bridge only when carried edges on both opposite sides cover ≥ 80 % of its
length: span ≤ 5 mm passes, longer is `BRIDGE SPAN` FAIL (coarse extent, `shortcut:` comment in
`_bridge_span`); anything else stays an overhang under the 45° rule (5° "flat" only classifies, it never
turns a PASS into a FAIL); and one `WARN: BED CONTACT` line for sharp (≤ 100°) plate-face corners on
footprints with a side ≥ 50 mm — a warning only, exit code unchanged. The 100°, 50 mm, 80 %, 1 mm², 5° and
1° values are our own/text-to-cad's, marked unverified.

Layer support (audit A2, 2026-11-28): when the face check finds no overhang region, the part is sliced
every `--layer` mm and support is propagated upward as a slicer prints: a layer is held where it lies
within layer·tan(overhang) of the held layer below, or where it is carried on two opposite sides by held
material within 5 mm (a bridge; 8 directions sampled). Anything else is `UNSUPPORTED LAYER` (FAIL). This
catches undersides made of facets too small for the face check (egg-crate pockets, 60° ridges under a
short cantilever) and ledges held by a lip that itself hangs in air.

P38 rest (2026-11-27, three lines that never change the exit code): `WARN: KNIFE EDGE` for convex edges whose
interior dihedral is under 45° (per mesh edge, location and length listed; a concave groove is not a knife);
`INFO: STAIR STEPPING` for up-facing slopes between 0.5° and 20° from horizontal, with step width
layer/tan(angle) and cusp layer·cos(angle) at `--layer` (default 0.2 mm); `INFO: SUPPORT VOLUME` = projected
area × drop under the flagged overhang regions, to the plate or the first surface below (centroid columns, a
coarse estimate). The 45°, 20°, 0.5° and 0.2 mm values are our own/text-to-cad's, unverified.

Not wired into `validate_scad.sh --all` — new and not yet battle-tested
at scale, and its wall-thickness measurement has a confirmed, documented
edge case (a thin-wall reading near a sharp edge on a solid, tapered
feature — e.g. a flat cap's rim meeting a steeply sloped side — can be a
measurement artifact of that specific edge geometry rather than a real
thin wall; confirmed reliable on genuine shell/enclosure geometry, where
it measured a real 2mm wall exactly). Minimum FEATURE size (as opposed to
wall thickness) is deliberately NOT checked — the same research found no
real precedent for a pre-slicing algorithm for that specific case; most
real tools defer it to the slicer itself.

This needs `trimesh`, `python-fcl` (trimesh's `CollisionManager` doesn't do
collision detection itself — it wraps FCL), and `scipy` (trimesh's own mesh
checks need it). All three confirmed necessary by actually running the script —
`pip install trimesh python-fcl scipy` (macOS Homebrew Python needs a venv for
this: `python3 -m venv .venv && source .venv/bin/activate` first, or it'll refuse
with an externally-managed-environment error). Both STL inputs must be watertight
and already expressed in the shared assembly coordinate system (i.e. exported from
`assembly.scad` with each part positioned via `at()`, not from an unpositioned part
file) or the check is meaningless.

Then render a preview and actually look at it, same as always:
```bash
openscad --backend=Manifold --render -o build/preview.png --imgsize=1200,900 --autocenter --viewall assembly.scad
```

Fix any failure at the source (wrong parameter, wrong layout position) — do not
loosen an `assert()` or a collision threshold to make a failure go away.

**After any geometry fix, re-run the whole cycle, not just the check you were
fixing.** A fix for one failure can silently break something else that was
previously fine and that nothing was watching — that's exactly how the
connectivity bug above happened: a leg radius was widened until
`check_collisions.py` said OK, and the session stopped there instead of
re-running `validate_scad.sh --all`, which would have caught the new
disconnection immediately. Stopping at the first green result for the thing
you were looking at is not the same as the part being right.

## Scale: large assemblies (P58, added 2026-11-29)

`check_collisions.py` used to measure the exact distance of every undeclared, non-overlapping pair,
rebuilding both meshes' BVHs each time: O(N^2) BVH builds, 95% of the run at 50 parts (cProfile).
It now skips a pair whose bounding boxes are farther apart than the widest band any verdict looks at,
max(`--touch-tolerance`, `--near-miss-tolerance`, `--min-clearance`): the mesh distance is never smaller
than the box distance, so the skipped pair could not have printed a line. The output gains one line,
`pairs: K of M clear pairs distance-tested exactly`. Same verdict lines and exit code as before on
the planted and clean synthetic assemblies (fixture `scale_broadphase`).

Synthetic assembly (`tests/tools/synth_assembly.py`, boxes and cylinders on a 30 mm grid), median of
3 runs on a shared machine:

| parts | faces/part | before | after | exact distance pairs before → after |
|---|---|---|---|---|
| 20 | ~1k-3k | 0.80 s | 0.38 s | 190 → 0 |
| 50 | ~1k-3k | 3.46 s | 0.50 s | 1225 → 0 |
| 200 | ~1k-3k | 45.5 s | 1.30 s | 19900 → 0 |
| 20 | ~4k-12k | 2.87 s | 1.39 s | 190 → 0 |
| 50 | ~4k-12k | 14.1 s | 2.35 s | 1225 → 0 |
| 200 | ~4k-12k | 312 s | 6.98 s | 19900 → 0 |

After the change the run is linear (STL load and one BVH per part). `check_fits.py` already had a
bounding-box cull (2.96 s at 200 detailed parts) and `check_assembly_sequence.py` takes 13.5 s at 200
parts. The full `validate_scad.sh --all` is linear in OpenSCAD renders: 30.8 / 48.0 / 98.8 s at
10 / 20 / 50 one-cube parts, about 1.7 s per part, so a 200-part machine of real parts is dominated by
rendering each part, not by the pairwise checks. A dense assembly (every part within 0.2 mm of many
others' boxes) culls less; the counter shows how much.

**Render cache (P58, 2026-11-30).** `validate_scad.sh` skips an OpenSCAD render (each part, `assembly.stl`,
each positioned part, each sub-feature) when `scripts/render_key.py` finds its inputs unchanged: sha256 of
the `.scad` bytes, every file it `include`s / `use`s recursively (resolved next to the file, then
`OPENSCADPATH` and the default library dirs), the openscad arguments including every `-D`, and
`openscad --version`; the STL's own sha256 must match too. The key sits in `build/.cache/<name>.stl`
(`build/positioned/.cache/...` for positioned parts) with the render log, which a reused render replays.
No key, so always rendered: an include that cannot be resolved, a file that calls `import()` or
`surface()`. `SCAD_NO_CACHE=1` renders everything. The run prints `render: K of N renders reused from
cache`. Every positioned render goes through `assembly.scad`, whose closure holds every part, so editing
one part re-renders all positioned parts (and that part). Synthetic one-body parts
(`synth_assembly.py --scad`), one run each on a shared machine:

| parts | main (no cache) | cold cache | warm, nothing changed | one part edited |
|---|---|---|---|---|
| 50 | 91 s | 103 s | 70 s (101/101 reused) | 90 s (49/101) |
| 200 | 430 s | 459 s | 249 s (401/401 reused) | 361 s (199/401) |

The warm run was then mostly the per-part checkers (connectivity, dimensions, topology: ~0.33 s each, most
of it importing trimesh): 50 of 65 s warm at 50 parts, 250 of 305 s at 200.

**Verdict cache (P58, 2026-11-30).** `validate_scad.sh` runs the per-part checkers (connectivity, dimensions,
features, topology) through `scripts/verdict_cache.py`, which replays a checker's saved stdout and exit
code when nothing it reads changed. Key = sha256 of the STL's bytes, the `.scad` and its `include`/`use`
closure (`render_key.key`: every declaration, and included files such as a `params.scad` whose `$fn`
check_dimensions reads), every `scripts/*.py` (the checker and the helpers it imports), the checker's name
and arguments, and the interpreter (`sys.executable`, `SCAD_PYTHON`, trimesh / numpy / scipy / networkx /
shapely / manifold3d / rtree versions). Stored in `build/.cache/verdicts/<stl>.<checker>`; a replay prints
`VERDICT CACHED: <checker> on <stl>` before the saved output, and the run prints `checks: K of N per-part
verdicts reused from cache`. Never stored, so always rerun: a run that wrote to stderr or exited other than
0/1 (errors, crashes), a `.scad` with no render key (unresolvable include, `import()`/`surface()`).
`SCAD_NO_CACHE=1` reruns everything. Fixture `verdict_cache`, one mutant per key part.

Option chosen over a batch mode (all parts' checks in one process): the cache is ~100 lines around the
existing calls and takes a warm check from ~0.33 s to ~0.05 s; a batch mode would also speed up cold runs
but means restructuring the per-part loop that interleaves renders and checks. Same synthetic projects,
one run each, shared machine, profiling wrapper on every Python call:

| parts | before: cold / warm / one edited / SCAD_NO_CACHE | after: cold / warm / one edited / SCAD_NO_CACHE |
|---|---|---|
| 50 | 83 / 50 / 67 / 75 s | 94 / 19 / 35 / 87 s (150/150, 147/150 verdicts reused) |
| 200 | 601 (under other load) / 305 / 309 / 341 s | 347 / 59 / 131 / 308 s (600/600, 597/600 reused) |

The `CHECK_RESULT` / FAIL / PASS / WARN lines are identical across all runs of a size (before and after,
every phase); the full warm log differs from the no-cache log only in the cache lines. Cost: a miss pays
the key and one extra Python start (~0.05 s per check, about +10 s cold at 50 parts). The edited run at
200 parts is dominated by re-rendering the 200 positioned parts through `assembly.scad` (render cache
limit above), not by checks.

## Exit codes: one contract for every checker (2026-11-30)

Every `check_*.py`, `acceptance.py` and `motion_sweep.py` exits with one of these, and nothing else:

| Exit | Meaning | `validate_scad.sh` reports |
|---|---|---|
| 0 | PASS (a WARN line is still 0; nothing declared and not required is 0 too) | PASS (or SKIP when the checker printed `SKIP`) |
| 2 | not checked: nothing declared, degraded mesh, no positioned STLs, render failed | SKIP or INCONCLUSIVE by context (R-25 turns `check_strength` 2 into FAIL) |
| 3 | FAIL: the design is wrong | FAIL |
| 4 | usage / declaration error: missing file, bad JSON, unknown value, missing venv | FAIL (the gate did not get a valid question) |
| 5 | inconclusive: ran, could not decide (`check_fea`, `check_dynamics`: not converged) | INCONCLUSIVE |
| **1** | **never on purpose**: Python's own code for an uncaught exception (traceback) | `CRASH: <checker> raised an exception` at once; the run ends `ERROR: checker crash`, exit 6 |

So exit 1 always means a bug in the checker, never a verdict on the design. The crashed check's own
`CHECK_RESULT` line still reads FAIL (so nothing passes and `check_rules.py` sees no PASS), but the run
verdict is `ERROR`, the receipt says `"verdict":"ERROR"`, and the last line is not the design-FAIL line.
Known exception: argparse exits 2 for a missing or unknown flag (stdlib); `validate_scad.sh` passes fixed
flags, so only hand-written calls see it. `env_gate.py` is a gate, not a checker: 0 or 5 (environment).
The verdict cache (`verdict_cache.py`) stores only exit 0 and 3 runs, never a crash.

`tests/fixtures/exit_code_contract` pins this: a static scan (no `EXIT_*` constant, `sys.exit` /
`SystemExit` literal or `main()` return outside {0, 2, 3, 4, 5}), PASS / FAIL / usage runs of the checkers
that changed, and a `validate_scad.sh` run with an injected crash (exit 6) next to a real FAIL (exit 1).
Semantic mutants `exitcode_*` put a FAIL code back to 1 and must be KILLED.

**Audit before unification** (integ-wave5 `aabdafb`; codes from `EXIT_*` constants, `sys.exit` and `main()` returns):

| Checker | PASS | not checked | FAIL | usage | other | Changed |
|---|---|---|---|---|---|---|
| `check_assumptions`, `check_connectivity`, `check_dimensions`, `check_features`, `check_plan`, `check_service_envelope` | 0 | – | **1** | 4 | – | FAIL 1 → 3 |
| `check_fasteners` | 0 | 2 | 3 | 4 (unknown insert/material); **2** (bad JSON, missing `start`, bad `position_tol` or `nut_h`, bad `-D` key, missing venv) | – | bad input 2 → 4 |
| `check_dependencies` | 0 | – | – | 4; **2** (`--change` variable not found) | – | 2 → 4 |
| `check_collisions`, `check_subfeature_overlap`, `check_printability`, `check_assembly_sequence`, `motion_sweep` | 0 | 2 (degraded) | 3 | 4 | – | – |
| `check_intake` | 0 | 2 (no manifest) | 3 | 4 | – | – |
| `check_strength`, `check_stackup`, `check_metal_strength`, `check_metal_dfm`, `check_relations`, `check_limits`, `check_step`, `acceptance` | 0 | 2 (none declared) | 3 | 4 | – | – |
| `check_fea`, `check_dynamics` | 0 | 2 | 3 | 4 | 5 inconclusive | – |
| `check_attachment`, `check_bore_reachability`, `check_rules`, `check_fits`, `check_behavior`, `check_joint_graph`, `check_drawing`, `check_proportions`, `check_sensitivity`, `check_silhouette`, `check_scad_lint`, `check_topology`, `check_margin_provenance`, `check_param_context` | 0 | – (exit 0, SKIP line where it applies) | 3 | 4 | – | – |
| every checker on an uncaught exception | | | | | 1 (Python) | was indistinguishable from FAIL in the six above |

`validate_scad.sh` keeps its per-checker mapping: 2 legitimately means SKIP in one place and INCONCLUSIVE
or FAIL in another, so one table cannot replace it. Its `CHECK_RESULT` lines for 0 / 2 / 3 / 4 / 5 did not change.

Script against old codes? A script that tested `-eq 1` for a FAIL of the six checkers above must test
`-eq 3` (or `-ne 0`); `check_fasteners` / `check_dependencies` bad input is now 4, not 2.

---

## Assembly behaviour (`check_behavior.py`, P23, added 2026-11-18)

Every declaration file says what SHOULD touch. INC-2026-11-18-01: a double-wishbone axle passed
every gate while its arms floated, because the rod ends that join arm and upright (purchased)
were never modelled. `behavior.json` (copy `templates/behavior.json`) lists every **body**: one or
more `-D` render sets of `assembly.scad` (parts via `MODE="part"`, vitamins via your own vitamin
mode), `static` for bodies the motion does not move, and `mass_g` or `density` (g/cm³; default 1.0
with a NOTE). The pose grid (`poses`, every combination passed as `-D`) replaces a project-made
sweep script for linkages `motion_sweep.py` cannot express (four-bars, steering plus bump).

| Gate | FAIL when |
|---|---|
| HOLDS | a body is in no joint; a joint gap exceeds its `max_gap` at any pose; `max_gap` > 1.0 mm (fixed cap: model the bridging part); the joint graph splits, or a group does not reach a `ground` body |
| MOVES | two non-joint bodies intersect > 0.01 mm³ at any pose; two joint bodies intersect more than the joint's `max_overlap_mm3` (default 0.01) at any pose; a `clearance.pairs` entry (or `default`) is undercut |
| STANDS (only with `ground`) | a ground body's lowest point is off `ground.z` by more than `tol`; the mass centre's XY leaves the convex hull of the ground-contact points (prints the margin) |

Joint pairs may touch, not interpenetrate (audit A14: two jointed bodies overlapping 500 mm³ after the
motion passed). A modelled-solid press fit, pin in its bore or screw in its insert declares
`"max_overlap_mm3": V` with a non-empty `"derivation"` (as `joints.json` does for interference; without
it exit 4); `check_limits.py` locks V (bigger = looser, implicit 0.01). Renders are cached in
`build/behavior/` under `render_key.py`'s key (every included file incl. OPENSCADPATH / library dirs,
OpenSCAD version; audit A10); `SCAD_NO_CACHE=1`, an unresolvable include or `import()` render fresh. Exit 0 / 3 / 4 (usage: bad JSON, unknown
body). Not physics: no forces, friction or strength.

### Kinematics (P24, 2026-11-18)

HOLDS only says a joint gap is small. A body held by one ball joint "holds" and still spins
(INC-2026-11-18-07 research). Give each joint `type` (`fixed` 6 constraint rows, `ball` 3,
`revolute` / `slider` 5, needs `axis`) and `at` (assembly coords), and declare
`"dof": {"count": N, "why": [...], "idle": [{"body", "why"}], "at": {<pose var>: value}}`.
At the `dof.at` pose (default: first) the check builds the constraint Jacobian and prints
`DOF: computed N, declared M + k idle`. More = FAIL naming each body that can still move with the
others held; fewer = FAIL "mechanism locked". `at` must lie within `max_gap` of one body and 5 mm
of the other (a ball centre sits inside the ball). A typed joint on a multi-piece body is FAIL
(split it). `angle` {`echo`: VAR, `max_deg`, `source`} reads `ECHO: VAR = v` from an OpenSCAD run
at every pose; |v| over the limit = FAIL with the pose; no `source` or VAR not printed = exit 4.
The angle is also measured from the parts (P28, 2026-11-28): Kabsch rotation of each body between
the `dof` pose and the pose, from the rendered vertices. Revolute joint: the relative turn; `angle.axis`
[x,y,z]: how far that direction, fixed in both bodies at the dof pose, parts (a tilt, free spin
excluded). That is a lower bound on the true angle (minus |echo| at the dof pose), so an echo that
understates it by > 1 deg FAILs and a true echo never does. `echo` is optional for a revolute joint
or with `axis` (the dof pose then counts as 0 deg); a body that changes shape between poses cannot
be measured (FAIL without an echo). Limit: the reference is the dof pose, not a declared neutral.
No `type` anywhere = `KINEMATICS SKIP` (old files keep passing).

## Static strength (`check_strength.py`, gate `strength`, P24, added 2026-11-18)

INC-2026-11-18-07: 16 insert holes were cut at the knurl OD and too shallow; every gate passed.
**Inserts:** a `fasteners.json` entry with `"insert": "M3"` (sizes in `references/inserts.json`,
CNC Kitchen datasheet), `"insert_in": "<part>"`, `"insert_from"`: distance along the axis to the
insert's top face. Measured on `build/positioned`: hole Ø within [D3 − 0.05, D3 + 0.35], blind depth
≥ L + 1 (or through), material all round at D3/2 + W.
**Loads:** `loads.json` (copy `templates/loads.json`). The part is sectioned every 1 mm between
`support` and `at`; σ = |M|·c/I + |F·n|/A against `references/materials.json` (mean − 1σ of the
TDS), Z strength when the stress runs within 30° of `print_up`; safety default 2. A station with
no section = load path broken. Exit 0 / 2 (nothing declared: SKIP) / 3 / 4. `validate_scad.sh`
turns exit 2 into FAIL when a part mentions inserts and `fasteners.json` declares none (R-25).
**Wave 2 formulas (AC-E1..E3).** Beam cases also check transverse shear τ = 1.5·V/A at every station
(Zhuravskii τ = VQ/(Ib); rectangle only, other sections approximate). `loads.json` cases with
`"type"` need no mesh. `shaft` (`od_mm`, `id_mm` 0 = solid, `torque_Nmm`, `moment_Nmm`): τ = 16·T·D/(π(D⁴ − d⁴)),
σ = 32·M·D/(π(D⁴ − d⁴)), von Mises √(σ² + 3τ²) against Z strength when the axis is within 30° of `print_up` (bending
runs across the layers), else X-Y; τ against the shear allowance. `spring` (`wire_d_mm`, `mean_d_mm`, `active_coils`,
`total_coils`, `free/installed/working_length_mm`, `G_mpa`, `max_shear_mpa`, `min_force_N`): k = G·d⁴/(8·D³·na), solid
length nt·d (closed and ground ends; reaching it = coil bind FAIL), F = k·(L0 − L), τ = K·8·F·D/(π·d³) with Wahl
K = (4C − 1)/(4C − 4) + 0.615/C (Shigley ch. 10); no buckling or fatigue. `screw_pullout` (`thread_d_mm`, `pitch_mm`, `engagement_mm`, `force_N` number):
internal-thread stripping area A = π·n·Le·D·[1/(2n) + 0.57735·(D − En)] with En = D − 0.649519·p, n = 1/p (≈ 0.875·π·D·Le), τ = F/A; Fed-STD-H28 form, verified on Engineers Edge [thread_bolt_stress](https://www.engineersedge.com/thread_strength/thread_bolt_stress.htm); basic dimensions overestimate the area against tolerance limits; `press_fit`
(`shaft_d_mm` solid, `hub_od_mm`, `interference_mm` diametral, `hub_E_mpa`, `hub_nu`, `shaft_E_mpa`,
`shaft_nu`, `axis`): Lamé hoop at the bore p(D²+d²)/(D²−d²) (Wikipedia *Cylinder stress*), against X-Y
strength when `axis` is within 30° of `print_up`, else Z. Shear allowance = `shear_mpa`/safety from a
datasheet (FAIL); without it 0.6·min(X-Y, Z)/safety ◇ (WARN only). `shear_mpa`, `interference_mm` and a
scalar `force_N` are protected limits. Not modelled: creep / stress relaxation.
`snap` (P43; `length_mm` L, `thickness_mm` h, `width_mm` b, `deflection_mm` y, `E_mpa`, `max_strain`, `lead_angle_deg` +
`friction`, `max_mate_force_N`, `beam_axis`): Bayer MaterialScience *Snap-Fit Joints for Plastics*, constant rectangular
arm: ε = 1.5·y·h/L², deflection force P = b·h²·E·ε/(6L), mating force W = P·(μ + tanα)/(1 − μ·tanα). `max_strain`
from a datasheet FAILs, without it WARN (printed, not judged). An arm within 30° of `print_up` bends across the layers:
allowed strain × z/xy strength (ours, derived). `column` (P44; `part`, `from`, `to`, `force_N`, `K`, `E_mpa`): the mesh
is cut every 1 mm between the ends (one piece, as for beams); the weakest station (smallest principal I_min, with its A)
decides. λ = K·L/√(I/A), λc = √(2π²E/σy) (σy = Z strength when the axis is within 30° of `print_up`, else X-Y); Euler
π²·E·I/(K·L)² for λ ≥ λc, else Johnson A·(σy − σy²·λ²/(4π²E)) (Shigley ch. 4). Solid section assumed (infill
lowers I; printed). Fixture `strength_snap_column`.
`thermal` (P46; `material`, `env_temp_c`, `margin_c` default 0): FAIL when env_temp_c > hdt_c − margin_c, with hdt_c the
heat deflection temperature at 0.45 MPa (ISO 75) from the datasheet in `materials.json` (Bambu TDS V2.0: PLA Basic
57 °C, PETG Basic 69 °C, read 2026-11-29); a material without hdt_c is NOT CHECKED (WARN). HDT is a short-term
test: a part loaded harder or for long creeps below it, so choose margin_c. Fixture `strength_thermal`.

**Screw engagement and contact planes (`check_fasteners.py`, wave 2 H):** per screw, engagement = `length - bite_from`.
`"into_material": "aluminium"` FAILs below 2 d (Tameson thread-engagement chart, 2.0-2.5 d); default `plastic` only WARNs
below 1.5 d (◇ unverified: the chart says plastic needs more than metals, gives no figure). A screw with `"insert": "M3"`
FAILs when it reaches less than the insert's `L` (inserts.json) into it. A blind pilot shallower than the screw FAILs
"screw bottoms out". P20b `covers host hole` now tests every flat contact plane (>= 1 mm2), not only the largest.

**Positional tolerance and 2P (`check_fasteners.py`, wave 3 P40/P41, Bethune *Engineering Design and Graphics with
SolidWorks 2016*):** optional `"position_tol": T` FAILs a clearance hole under F + T for a through-bolt (H - T = F, §8-43)
or F + 2T for a screw `into` a part or an insert (H - 2T = F, §8-46); the latter needs `thread_from`. A through-bolt
checks 0..`thread_from` (the stack thickness, when a nut or washer is a part) or the whole length. A blind hole in `into`
ending less than 2 pitches past the tip WARNs (§6-13: tapped depth >= engaged length + 2P). Optional `"nut_at"` (shank
distance of the nut's bearing face) with `"nut_h"` (nut height, required with it) FAILs a bolt sticking out less than 2
pitches past the nut: `length - nut_at - nut_h < 2P` (§6-11; Engineers Edge "two full threads should protrude above the face
of the nut", https://www.engineersedge.com/hardware/minimum_threads_protruding_beyond_nut_13155.htm; NAVEDTRA 14014 ch. 5
"at least two full threads", https://navyaviation.tpub.com/14014/css/Correct-And-Incorrect-Grip-Lengths-102.htm). Codes vary
(RCSC: flush; ARP1515: 1.5P), so 2P is the common rule, not the only one. Fixture `fasteners_nut_protrusion_fail`.

---

## Tolerance stack-up (`check_stackup.py`, gate `stackup`, P45, added 2026-11-29)

`stackup.json` `{"chains": [{"name", "links": [{"name", "nominal_mm", "sign": ±1, one of "tol_mm" | "dev_mm": [lo, hi] |
"iso": "H7"}], "min_gap_mm" (0), "max_gap_mm", "method": "worst" | "rss"}]}`. Gap = Σ sign·size; each link counts at its
mid size (nominal + (lo + hi)/2) with half band t = (hi − lo)/2. Worst case mid ∓ Σt, RSS mid ∓ √Σt² (ASME Y14.5 / Drake,
*Dimensioning and Tolerancing Handbook*). `worst` FAILs when the worst-case gap leaves [min, max]; `rss` FAILs on the RSS
gap and WARNs when only the worst case leaves it. ISO classes come from the `check_fits.py` table (H7/g6 at 20 mm gives
0.007 .. 0.041, the ISO clearance range). Printed links take the tolerance measured on today's coupon
(`printer_profile.json`), never a guessed default. Sizes are declared, not measured on the mesh. No stackup.json = SKIP.
Fixture `stackup_chain` (incl. the `validate_scad.sh --all` wiring).

## Metal fatigue, bolted joints, welds (`check_metal_strength.py`, gate `metal`, P53-P55, added 2026-11-29)

Analytic, no mesh. `metal_loads.json` `{"cases": [{"type": "fatigue" | "bolted_joint" | "weld", "name", ...}]}`; fields
and formulas with their Shigley (10th ed.) equation numbers are in the script docstring. Every material value (Sut, Sy,
E, Sf, bolt Se) comes from the case (the user's datasheet); a missing one is a usage error (exit 4), never a default.
- **fatigue** (ch. 6): Se = ka kb kc kd ke Se', Se' = 0.5 Sut (≤ 1400 MPa, else 700) for steel; aluminium has no
  endurance limit, so it needs `cycles` and the datasheet `Sf_mpa` at those cycles. ka = a Sut^b (Table 6-2), kb from
  d (Eq. 6-20; give the equivalent diameter for a non-rotating or non-round section), kc by load type, ke by
  reliability. Kf = 1 + q (Kt − 1): Kt and q are read by the user off Peterson / Shigley charts. Goodman, Gerber,
  ASME-elliptic and first-cycle yield are all printed; the chosen `criterion` and yield FAIL below `safety`.
- **bolted_joint** (ch. 8, VDI 2230 quantities): At from d and pitch, kb from the threaded/unthreaded grip, km by the
  30° frustum (one member material), C = kb/(kb + km), Fi = 0.75 Fp (reusable) / 0.90 Fp (permanent); separation n0,
  load factor nL, proof np (< 1 FAIL), Goodman fatigue nf with preload (Eq. 8-38). Property classes 8.8 / 9.8 / 10.9 /
  12.9 give Sp and Sut only inside their tabulated size range; the bolt Se must be given (Table 8-17 or the maker).
- **weld** (ch. 9): throat 0.707 h (fillet) or h (butt); weld lines as a line group: primary shear F/A, secondary
  torsional shear T r / J, out-of-plane force with its bending part, added as vectors on the throat at the line ends;
  allowable `allow_mpa` or 0.30 FEXX from the electrode name (AWS D1.1).

**Not modelled:** finite-life S-N for steel and Miner damage, notch-root yielding, multi-material or gasketed joints,
embedment / preload loss and tightening scatter, thread stripping (that is `check_fasteners.py`), weld base metal and
HAZ, weld fatigue, the AWS directional strength increase. No metal_loads.json = SKIP. Fixture `metal_fatigue_bolt_weld`.

## Metal DFM (`check_metal_dfm.py`, gate `dfm`, P52, added 2026-11-29)

`dfm.json` `{"parts": {"<name>": {"process": "cnc" | "sheet" | "weld", ...}}}`.

**CNC** (mesh `build/<name>.stl`, cut from +Z or `"tool_axis"`): `tool_radius_mm` and `tool_length_mm` are required
(your tool). The part is sliced at the middle of every gap between distinct vertex heights (exact for 2.5D parts); the
void reachable from the top is that level's void intersected with every level above. Circular voids (vertices within 2 %
of the radius) are holes, depth = entry height minus the deepest level; other enclosed voids are pockets, depth = top
minus the deepest level. Rules: (1) inside vertical corners: the reachable void minus holes is opened by a disc of the
tool radius; material deeper than 0.02 mm (tessellation noise) the disc cannot sweep = FAIL (a sharp 90° corner leaves
R(√2 - 1), a corner of radius r < R leaves (R - r)(√2 - 1); a slot narrower than 2R fails the same way); (2) pocket depth
> tool reach = FAIL; (3) hole depth > `max_hole_depth_ratio` x d = FAIL, default 4; (4) undercut (P52b, only when
`"setups": [[x, y, z], ...]` is declared, the directions the tool comes from): a face is seen from d when normal · d >= 0
and a ray from its centre along d leaves the part; faces seen from no setup = FAIL; faces on the stock bounding box are
stock and not checked. Prints `setups needed k of n`, the smallest subset of the declared setups that sees every seen
face. One ray per face centre: no tool diameter, no holder, a large face half in shadow can pass.

**Sheet** (declared, no mesh): `thickness_mm`, `material`, `min_bend_radius_mm` (required), `k_factor` (required,
0 < K <= 0.5), `width_mm`, `flats_mm` (straight lengths between bend tangent lines), `bends` [`radius_mm` inside,
`angle_deg`], `holes` [`x_mm` along the flat, `y_mm`, `diameter_mm`], `hole_to_bend_t` (default 4). Flat length
L = Σ flats + Σ (π·A/180)(r + K·t), printed. FAIL: a bend radius below the minimum; a hole edge closer than 4t to a bend
zone edge (tangent line) in the flat; a hole diameter below t. Writes `build/dfm/<name>_flat.dxf` (DXF R12, mm: layer
OUTLINE = blank rectangle and hole circles, layer BEND = bend centre lines) for laser / waterjet.
P52b: FAIL also for a flat shorter than 4t (minimum flange); a hole edge closer to the blank edge than 1.574 mm
(t <= 0.914 mm) or 3.175 mm (thicker); a bend with `length_mm` < `width_mm` (it ends inside the blank) without a
`relief` `{width_mm, depth_mm}`, or with a relief narrower than t/2 or shallower than t + r + 0.5 mm from the bend
line. Holes need `y_mm`. The DXF stays the blank rectangle (no relief slots or partial-flange notches drawn).

**Weld** (P52b, meshes `build/<part>.stl`): `parts` (every part that can be in the way), `point` (weld root),
`torch_dir` (from the weld towards the torch), `torch_diameter_mm`, `torch_length_mm`, `standoff_mm` (nozzle tip to the
weld), all required (your torch; no public standard number). 33 rays parallel to the torch axis start at the nozzle tip
(axis, 16 at D/2, 16 at D/4); material within `torch_length_mm` = FAIL `torch blocked` with the nearest hit. An
obstacle thinner than the ray spacing can slip between rays.

**Sources (read 2026-11-29):** hole depth 4 x d: Protolabs Network (Hubs), *How to design parts for CNC machining*
(hubs.com/knowledge-base/how-design-parts-cnc-machining) -- "Recommended: 4 times nominal diameter", typical 10, feasible
40; the same guide: end mills have a limited cutting length, typically 3-4 x diameter (so reach is the user's tool), and
inside vertical radius 1/3 x cavity depth or larger (not enforced; corner >= tool radius is geometry). Hole-to-bend 4t
and hole d >= t: Protolabs, *Sheet Metal Fabrication Design Guidelines* -- features "typically within 4x material
thickness of the bend" deform; holes "a minimum of material thickness in diameter". K <= 0.5: Protolabs, *The Basics of
Bend Radii in Sheet Metal* -- air bend 0.33, bottom bend 0.42, never above 0.5. Minimum bend radius and K per material
and thickness: no single readable primary table (they vary with temper, tooling and shop; search 2026-11-29 found
conflicting rules of thumb), so both are required values from your fabricator's bend chart.
P52b (read 2026-11-30): minimum flange and hole-to-edge, the same Protolabs guide
(protolabs.com/services/sheet-metal-fabrication/design-guidelines) -- "Minimum flange length on sheet metal parts must
be at least 4 times the material thickness"; holes 0.062 in (1.574 mm) from the material edge for material 0.036 in
(0.914 mm) or thinner, at least 0.125 in (3.175 mm) for thicker. Neither states the reference: the checker uses the flat
between tangent lines and hole edge to blank edge (the shortest readings, so it errs strict). Bend relief: SendCutSend,
*Guide to Designing Bend Reliefs* (sendcutsend.com/blog/guide-to-designing-bend-reliefs) -- width at least material
thickness / 2; depth at least thickness + bend radius + 0.02 in (0.5 mm) measured from the bend line.

**Not modelled:** weld joint types (fillet size, groove preparation) and distortion, side features cut with T-slot or
lollipop cutters, tool holder collision, the 1/3-depth corner and 4 x width cavity recommendations, threads, springback,
corner relief where two flanges meet, holes that cross a bend, a hole-to-bend check against the 3D mesh (sheet parts
are declared). More than 200 distinct heights are sampled at 200 even levels. No dfm.json = SKIP. Fixture `metal_dfm`
(incl. the `validate_scad.sh --all` wiring).

## Manufacturing drawings and BOM (`check_drawing.py`, P57, added 2026-11-30)

On demand, and gate `drawing` in `validate_scad.sh --all` only when `drawing.json` exists (`check_drawing.py --all`:
each part in `parts` -- a drawing already in `build/drawings/` is re-checked, a missing one is made; no drawing.json
= no `CHECK_RESULT drawing` line at all). `python3 scripts/check_drawing.py --part <name>` reads `build/<name>.stl`
and `parts/<name>.scad`, writes `build/drawings/<name>.dxf` (ezdxf R2000, `$INSUNITS` mm) and `.svg` (sized in mm):

- Three views from the mesh silhouette (projected triangles unioned with shapely): front X-Z, top X-Y, side Y-Z.
  ISO first angle by default (top view below the front, the view from the left to its right); `--third-angle` or
  drawing.json `"projection": "third"` puts the top view above and the view from the right to its right (ISO 5456-2).
- Edges inside the outline: sharp mesh edges (dihedral > 20°) and contour edges (one neighbour face toward the viewer,
  the other not: a cylinder's limb). Each is cut into 0.5 mm pieces; a piece is hidden when a projected triangle
  covers its midpoint more than 0.01 mm nearer the viewer (the triangle's own edges count: a point behind a face's
  diagonal is hidden). Hidden = dashed (DXF layer `HIDDEN_<view>`, linetype DASHED; SVG dash), visible inner edges
  `EDGES_<view>`; visible wins where both, or the outline, fall on the same place. A blind hole is dashed in the
  views across its axis and a solid circle (its rim) in the view along it.
- Sections (drawing.json `parts.<name>.section` `{"name": "A", "axis": "X"|"Y"|"Z", "at": <mm>}`, or `"sections"`:
  a list of them, one letter each): the cut face from `trimesh` `mesh.section`, its loops combined even-odd (a closed
  cavity stays open), drawn in a row right of the side view as `SECTION A-A`, `SECTION B-B` ... with 45° hatch
  (layer `HATCH_<n>`, 2 mm), and in the view where the plane is edge-on the cutting-plane chain line (`CUT_<n>`),
  its letter at both ends and two arrows (`ARROW_<n>`) in the section view's viewing direction (the section uses the
  geometry of the front / top / side view, so a Y cut looks along +Y, a Z cut along -Z, an X cut along +X in first
  angle and -X in third). Dimensioned: the material runs along each cut face's horizontal mid-line (`A_W1`, `A_W2`
  ... left to right) and vertical mid-line (`A_T1` ... bottom up) -- wall thicknesses, re-measured by the gate like
  every other number. Plane outside the part, unknown axis, a name that is not one capital letter, two sections with
  one letter = exit 4. Not drawn: edges behind the plane. Arrow convention (arrows show the viewing direction) is
  the common practice; ISO 128-40 / -44 themselves not seen (unverified).
- Dimensions: the measured bounding box, and every `// EXPECTED_HOLE` (check_features.py) as Ø d plus the centre's
  distance from the datum corner (bounding-box minimum), in the view along the hole axis. DXF layer `DIM_<key>`, SVG
  `data-dim="<key>"`; keys `X Y Z`, `H<i>_D`, `H<i>_X|Y|Z`. `"hole_dims": "ordinate"` (per part; default one row
  per hole coordinate) puts each view axis's hole coordinates on one shared row: a `0` at the datum edge (layer
  `ORD`), one extension line and text per distinct coordinate; holes sharing it share the text, whose key lists them
  (`DIM_H2_X+H3_X`, `data-dim="H2_X+H3_X"`). No jogged extension lines: coordinates under ~3 mm apart overlap.
- Declared feature dimensions (P57d, drawing.json `parts.<name>.features`, e.g. `"STEP": {"axis": "Z", "from":
  [20, 20, 10], "to": [44, 20, 15]}`; name = capitals / digits, `_D` suffix prints Ø, never an automatic key): the
  drawing states the declared `|to - from|` along the axis (front view for X / Z, top view for Y); the gate measures
  the mesh surface nearest each end on the line through it parallel to the axis (read on a Y = const cut, X = const
  for a Y feature) -- step heights, slot widths, boss diameters. A model that moved off its declaration FAILs.
- Detail views (P57d, `parts.<name>.details` `[{"letter": "C", "view": "front" | "top" | "side", "center": [h, v],
  "radius": r, "scale": 4}]`, centre in the parent view's model axes): circle + letter on the parent view (layer
  `DETAIL_C`), the parent's outline / edges / hole circles inside it enlarged about its centre in a row after the
  sections (hidden ones on `HIDDEN_DETAIL_C`), label `DETAIL C (4:1)` (`DIM_SCALE_C`, `data-dim="SCALE_C"`), and
  every linear dimension of the parent view with both ends inside the circle repeated as `C_<key>` (true size). The
  gate compares the label with the declared scale and re-measures each `C_<key>` like its parent. A letter used by a
  section, radius / scale <= 0, unknown view = exit 4. Hole Ø labels are not repeated in a detail.
- Tolerances per dimension (drawing.json `parts.<name>.tolerances`, keyed by the dimension keys above):
  `[lower, upper]` mm or an ISO 286 class (`"H7"`, deviations from `check_fits.py`'s table at the stated size).
  Printed after the value, upper deviation first: `60.00 +0.100/-0.100`, `Ø8.00 H7 +0.015/+0.000` (that order is
  the common practice; ISO 129-1 itself not seen, unverified). An unknown key, lower > upper, an unknown class or a
  size outside the table = exit 4. **P45 link:** a `stackup.json` link with `"drawing": "<part>.<key>"` must carry
  exactly the drawing's deviations for that key (its `tol_mm` / `dev_mm` / `iso` band); a different or missing
  drawing tolerance FAILs with a Hint naming chain and link; a key the drawing does not state = exit 4. Only the
  tolerance is linked, not the nominal.
- Title block: part, material (drawing.json, else "not declared"), scale 1:1, units mm, projection label and symbol,
  general tolerance (`"general_tolerance"`, default ISO 2768-m). Symbol checked 2026-11-30 against ISO 128:1982
  figures 3 (first angle) and 5 (third angle), preview at
  https://cdn.standards.iteh.ai/samples/3938/b6c245249f37414faf1f04020dc1318a/ISO-128-1982.pdf p. 2: the truncated
  cone has its small end on the LEFT in both; its two-circle end view sits right of it (first angle) or left of it
  (third). The earlier symbol drew the cone the other way round (fixed). ISO 5456-2:1996 (which replaced that clause;
  confirmed 2025) shows the symbol in its figure 4, which is not in the free preview
  (https://cdn.standards.iteh.ai/samples/11502/cef8abb25a204691907a077adf420d24/ISO-5456-2-1996.pdf); its text
  (view from the left placed on the right, from above placed underneath) matches the layout used here.
- Layout: dimension rows sorted shortest-first per view side, the gap between views widened to `6 x rows + 12` mm
  (at least 25); each hole's Ø / name label goes to the first diagonal spot, stepping outward, whose text box hits no
  other text. Text boxes are estimated at 0.6 x height per character.
- Datum feature symbols (P57d): every declared datum gets a filled triangle (DXF SOLID, SVG filled polygon, layer
  `DATUM_<letter>`) with its base on the feature (a face's edge-on line in the front view, the top view for ±Y; a hole's
  rim), pointing away from the material, and a leader to its framed letter on the first spot free of text. The shape
  follows the common ISO 5459 / ASME Y14.5 datum feature symbol; neither standard read (unverified).
- GD&T only as declared in drawing.json `parts.<name>.datums` / `gdt` (example in the script docstring), drawn as text
  frames that name their feature, each with a leader and arrow to it (layer `LEADER_<n>`, n = order in `gdt`): a face's
  edge-on line in the front view (the top view for ±Y), a hole's rim in its axis view. ISO 1101 rules enforced (exit 4): form tolerances take no datum, orientation and
  runout need one, flatness on a face, circularity / cylindricity on a hole, tol > 0, datums declared.
- ASME variant (P57d, drawing.json `"standard": "ASME"`): third angle unless `"projection": "first"`, title block
  line `DIMENSIONING ASME Y14.5-2018`, no ISO 5456-2 label, general tolerance "not declared" unless given. Units stay
  mm; the frames, datum symbols and symbol glyphs are the same as the ISO ones (ASME Y14.5 not read; unverified that
  nothing else differs). Any other `standard` = exit 4.

**The gate.** After writing (or with `--check-only` on the files on disk), every dimension text is read back from the
DXF and the SVG and compared with a fresh measurement: bounding box, hole across-flats (`measure_hole`) and the hole
contour's centroid. A stated value off by more than `--tol` (0.05 mm), a missing or an unknown dimension, or a
printed tolerance that is missing, not declared or not the declared one = FAIL (exit 3) with a Hint. So a drawing edited by hand, a drawing made before the part changed, and a hole cut away from its
declaration (the drawing states the declared position, the mesh disagrees) all fail.

**BOM.** `--bom` writes `build/drawings/bom.csv` (item, qty, material, volume_mm3, mass_g_each, notes): qty per part file
= LAYOUT entries in layout.scad using it (a name without its own `parts/<name>.scad` needs drawing.json
`"instances": {"peg_l": "peg"}`, else exit 4); mass = STL volume x `density_g_cm3` (else the density of the part's
`EXPECTED_MASS`, else empty -- never guessed); fasteners.json screws grouped by `spec` / d / length. Purchased parts
(P57d): every fasteners.json `"purchased"` body (qty 1) and every drawing.json `"purchased": {"bearing":
{"designation": "608-2Z", "qty": 2, "mass_g": 12}}` entry (it overrides a body of the same name) is a row with its
designation (else the name), qty and the declared mass or blank -- never volume x density; qty not an integer >= 1,
a negative mass or a non-string designation = exit 4.

**Not done:** edges behind the cutting plane, automatic dimensions beyond the bounding box, declared holes, declared
features and section mid-line runs (a wall face exactly on a mid-line makes that run ambiguous), jogged ordinate
extension lines, the stack-up nominal (only its tolerance is linked), ASME-specific symbols and decimal inch,
multi-sheet layout, text that overlaps lines (only text-on-text is avoided; a datum leader may cross a dimension line).
Hidden-line cost is pieces x triangles (fine for a few thousand faces, slow on a 100k-face mesh). Fixtures
`drawing_bom`, `drawing_views`, `drawing_tol_sections`, `drawing_details`.

## Linear static FEA (`check_fea.py`, gate `fea`, P51, added 2026-11-30)

For a shape the closed-form checks cannot describe. Optional: `bash scripts/setup_env.sh --fea` makes
`~/.local/share/scad-modeler/venv-fea` (gmsh 4.15.2, scikit-fem 12.0.2, pyamg 5.4.1; ~200 MB). Without it the gate is
`SKIP fea: ... run setup_env.sh --fea` (nothing checked, never PASS). gmsh is GPL-2.0+: it runs only in that venv, in its
own process (`fea_mesh.py`); the MIT checkers never import it.

`fea.json` `{"cases": [...]}`, mm / N / MPa: `part` (`build/<part>.stl`), `E_mpa`, `nu`, `yield_mpa` (or `material`
from `references/materials.json`: min(X-Y, Z)), `safety`, `h_mm` (>= 3 mesh sizes, coarse to fine), optional `refine`
{`center`, `radius`, `h_mm` per level}, `fixed` [{selector, `dof`: "xyz"}], `loads` [{selector, `force_N`: total force,
spread evenly over the selected faces}], optional `max_disp_mm`, `singular_mm` (default 2 x the first h), `max_dofs`
(default 400000). Selector: `{"plane": "x", "at": 0}` or `{"box": [[x0, y0, z0], [x1, y1, z1]]}` (tol 0.01 mm).

Each level: gmsh tetrahedra from the STL, scikit-fem P2 elasticity, CG + AMG. The peak von Mises is taken outside
`singular_mm` of every fixed or loaded region. **Convergence gate:** the peak and max |u| must change < 5 % on both of
the last two level pairs, else `WARN NOT CONVERGED` (CHECK_RESULT `fea=INCONCLUSIVE`, exit 5): a fixed edge or sharp
corner is a singularity whose peak grows without limit (spike: 61 -> 71 -> 88 -> 113 MPa). A level with more than
`max_dofs` DOFs is meshed but not solved: `WARN NOT CHECKED: DOF cap` (759k DOFs used 8.6 GB). Converged: FAIL when
yield / peak < `safety` (the Hint names where the peak is) or max |u| > `max_disp_mm`.

Measured (fixture `fea_accuracy`): cantilever 100x10x10 max |u| +0.33 % vs PL^3/3EI, peak 10 mm from the clamp +0.24 %
vs Mc/I; plate with hole d/W 0.25, Kt +1.8 % vs the finite-width formula (spike: +2.1..3.9 %); about 50 s for 4 cases.
Verdict logic without the venv: fixture `fea_gates` (stub solver).

**Not modelled:** linear elastic and small displacement only; no contact, buckling, plasticity, creep, fatigue or
anisotropy (printed parts are weaker across layers: keep `check_strength.py` for that); the mesh comes from the faceted
STL (a low-`$fn` corner is singular too); plane/box selectors only; gmsh meshes differ by 0.1-1 % between runs.

## Dynamics (`check_dynamics.py`, gate `dynamics`, P59, added 2026-11-30)

Runs when `dynamics.json` exists. Units: geometry mm, mass kg, J kg m2, torque N m, force N, alpha rad/s2, a m/s2, f Hz.

- `bodies` [{`part`, `density_kg_m3`}]: `part` is `build/positioned/<part>.stl` (assembly coordinates) or a path ending
  in `.stl`. trimesh gives mass, centre of mass and the inertia tensor about the centre of mass (closed mesh required,
  else exit 4); printed per body and for the assembly. Density is required (no default). A printed part with infill
  weighs less than its solid mesh: the result is the solid upper bound.
- `axes`, `rotary`: `point_mm`, `dir`, `parts`, `alpha_rad_s2` (output), `load_torque_Nm` (gravity / process torque,
  declared), optional `friction_Nm`, `extra_inertia_kgm2`, `motor_torque_Nm` and `motor_inertia_kgm2` (rotor; both from
  the motor datasheet, required), optional `gear_ratio` i (motor turns per output turn) with `gear_efficiency` eta
  (required with i), `safety`. J = sum (d.I_cm.d + m r_perp^2) + extra (parallel-axis theorem);
  T_motor = (J_motor + J / (i^2 eta)) alpha i + (load + friction) / (i eta). `linear`: `accel_m_s2`, `load_N`, optional
  `friction_N`, `extra_mass_kg`, `motor_force_N`, `safety`; F = m a + load + friction. FAIL when motor / required <
  safety; the Hint gives the torque or force that would pass.
- `modal` [{`name`, `part` (`build/<part>.stl`), `E_mpa`, `nu`, `density_kg_m3`, `h_mm` (>= 3 levels), `fixed`
  (check_fea selectors), `min_freq_hz`, optional `refine`, `max_dofs` (default 150000)}]: K phi = w^2 M phi with
  scikit-fem P2 tetrahedra on the gmsh mesh (`fea_solve.py` in the FEA venv, gmsh in its own process), scipy `eigsh`
  shift-invert at 0, lowest 3 modes. f1 must change < 5 % on both of the last two level pairs, else `WARN NOT
  CONVERGED`; a level over `max_dofs` is `WARN NOT CHECKED: DOF cap` (the shift-invert LU measured 3.9 GB at 120k DOFs,
  6.2 GB at 229k). Converged: FAIL when f1 < `min_freq_hz`. No FEA venv: `SKIP modal` (exit 2 when modal is all that is
  declared, else INCONCLUSIVE: never PASS with an unchecked case).

Measured: cylinder r 10 h 40 ($fn 360) J vs 1/2 m r^2 -0.010 %, the same 50 mm off the axis -0.005 % vs the
parallel-axis value, box about its end +0.000 % (fixture `dynamics_gates`, which also checks the torque, the reflected
inertia, the linear force, FAILs and usage errors, modal verdicts through a stub solver and the validate wiring);
steel cantilever 200 x 10 x 10 f1 209.01 Hz vs Euler-Bernoulli 208.88 Hz, +0.06 % (fixture `dynamics_modal_accuracy`,
~10 s; SKIP without the venv).

**Not modelled:** rigid bodies only (no flexible multibody, no coupling of structure and drive), no damping, no
transient or time history (peak values only), no nonlinear effects (friction curves, backlash, large deflection), no
gravity torque computed from the centre of mass, no motor torque-speed curve or duty cycle / RMS torque, no lead screw,
belt or rack conversion (declare the force at the carriage), modal on one part with fixed DOFs (no assemblies, no
prestress, no added mass of attached parts).

## STEP output: build123d parts (`check_step.py`, gate `step`, P50, added 2026-11-30)

OpenSCAD cannot write STEP, and converting its mesh to STEP gives an empty file (spike 2026-11-29: `import_stl` ->
`export_step` wrote 0 faces with no error). A part that must leave as STEP (CNC shop, other CAD) is therefore written in
build123d as `parts/<name>.py` instead of `parts/<name>.scad`. Optional: `bash scripts/setup_env.sh --step` makes
`~/.local/share/scad-modeler/venv-step` (build123d 0.13.0, Apache-2.0, on OpenCASCADE; ~575 MB measured).

**Contract.** The script is plain build123d that leaves the finished solid in a top-level `result` (a Part, Solid,
Compound or the `BuildPart` context). It must not export files itself. Declarations are the `.scad` ones written as
Python comments, read by the same checkers: `# EXPECTED_BBOX: [60, 40, 5]`, `# EXPECTED_THROUGH_HOLES: 4`,
`# EXPECTED_HOLE: ...`, `# NO_JOINT: <why>` (`SENSITIVE_TO` is a FAIL: it re-renders through OpenSCAD).

```python
# EXPECTED_BBOX: [60, 40, 5]
# EXPECTED_THROUGH_HOLES: 4
from build123d import BuildPart, Box, GridLocations, Hole, Align
with BuildPart() as p:
    Box(60, 40, 5, align=(Align.CENTER, Align.CENTER, Align.MIN))
    with GridLocations(50, 30, 2, 2):
        Hole(2.75)
result = p
```

`validate_scad.sh` runs it with the STEP venv's Python in its own process (`step_part.py build`) and gets
`build/<name>.stl` (STL linear deflection 0.01 mm, fed to every existing checker unchanged) and `build/<name>.step`. Not
render-cached: it rebuilds every run. Then `check_step.py` re-imports the STEP (`step_part.py inspect`) and FAILs when it
has 0 solids or 0 faces, or when |V_brep - V_stl| > area_brep x 0.01 mm (each facet lies within the deflection of the
surface, so the meshed volume cannot differ by more) -- a stale STL or two different objects exported. **Assembly:**
placement stays in `layout.scad`; `assembly.scad` brings the part in as `import("build/<name>.stl")` in its
`part_by_name()`, so collisions, contacts, fits and motion see both kernels' parts (an `import()` file is never
render-cached).

**Without the venv:** the `.py` part prints `SKIP: parts/<name>.py is a build123d part and there is no STEP venv -- run
setup_env.sh --step`, its old STL/STEP are deleted, `assembly.scad` is not rendered, and `render`, `connectivity`,
`step` and a `collisions` pass become INCONCLUSIVE (never PASS on a part that was not built).

Fixtures: `step_gates` (verdicts with a stub venv), `step_parts` (real build123d: mixed project, collisions on both
parts, the 0-face STEP; its venv subcases SKIP without the venv).

**Not done:** OpenSCAD mesh -> STEP (rejected: empty or triangulated STEP); STEP for organic parts; build123d twins of
`patterns.scad` helpers (only when a part needs them); `check_sensitivity.py` on `.py` parts; the bbox tolerance of a
`.py` part is still derived from OpenSCAD's default `$fa`/`$fs` (looser than its 0.01 mm deflection).

## Part relations (`check_relations.py`, gate `relations`, P49b, added 2026-11-29)

`relations.json` `{"relations": [{"type", "parts": [A, B], ...}]}` on `build/positioned/<name>.stl` (CIT-CAD design-intent
gap, `docs/research/2026-11-29-p49-cit-cad-gap.md`). `coplanar` needs `"normals": [nA, nB]` and FAILs when the faces are
more than `angle_deg` (0.5) apart or one face's centroid is more than `tol_mm` (0.05) off the other's plane (a lid 0.3 mm
proud). `parallel` / `perpendicular` compare face normals within `angle_deg`; without `normals` each part's largest flat
face is used. `coaxial` needs the nominal `"axis"`; each part's cylindrical face is found around it and its real axis
fitted from the face normals, so a tilted bore is measured; FAIL on `angle_deg` or `offset_mm` (0.05). `symmetric` needs
`"plane": {"point", "normal"}`: B must match A mirrored, 1000 surface samples each way within `tol_mm` (a translated copy
with the same bbox and volume FAILs). Selection: a face by normal = the flat face within 15° lying furthest along it; a
cylinder = a ring of side faces whose >= 12 vertices lie on one circle; several cylinders need `"near": [x,y,z]`. A
selection that is missing or ties (a cube's largest face, two bores) exits 4, never a guess. No relations.json = SKIP.
Fixture `relations_declared` (incl. the `validate_scad.sh --all` wiring).

## Fits and untoleranced contacts (`check_fits.py`, gate `fits`, P32/P36, added 2026-11-27)

Declare a fit on a `joints.json` contact (`peg` and `hole` are positioned part names):

    {"pair": ["pin", "plate"], "fit": {"peg": "pin", "hole": "plate", "clearance_mm": 0.2}}
    {"pair": ["shaft", "hub"], "fit": {"peg": "shaft", "hole": "hub", "iso286": "H7/g6", "nominal_mm": 10}}

- The peg and hole diameters are measured on `build/positioned/*.stl` on the plane through the contact (the peg
  surface point closest to the hole part; override with `"at": [x,y,z]` and `"axis": [x,y,z]`, default axis = the
  peg's longest bounding-box axis): 24 rays from the section centre, median first hit. Round pegs and holes only.
- `clearance_mm`: FAIL when hole minus peg is outside clearance +- 0.05 mm (`--tol`, provisional).
- `iso286`: classes H7 H8 (hole) and g6 h6 k6 p6 (peg), nominal over 3 up to 50 mm (ISO 286-2 limits, table in the
  script with its source: RoyMech ISO 286-2 hole/shaft tolerance tables, checked 2026-11-27); also H9 H11 | c11 d9 f7
  n6 s6 u6 up to 30 mm (u6 to 18), read from the Bethune 2016 appendix tables (ANSI B4.2). FAIL when the hole or
  the peg is outside its limits by more than 0.01 mm (`--meas-tol`, mesh noise). Other classes or sizes = usage error (exit 4).
- `seat_depth_mm` (optional, P32 2026-11-28): FAIL when the bore of the measured hole Ø (+-0.1 mm) runs shorter than
  this along the axis around `at`: a bearing or bushing not seated its full width (a shoulder or a smaller hole ends
  the seat). Measured in 0.1 mm steps, accepted down to the value - 0.15 mm.
- Reusable geometry: `mate(d, h, clearance, removing)` in `openscad-cad/references/patterns.scad` (Pattern 6) builds
  the peg and its cutter from one module and one `params.scad` clearance variable.
- P36: two parts whose surfaces are within 0.3 mm (`--near`) over at least 1 mm2 (`--min-area`) that no `joints.json`
  contact or fit names print `WARN: untoleranced contact ...` with the pair and location; `--strict` makes it FAIL.
  Both numbers are unverified defaults, which is why the default is a warning. Declare the pair (a `touch` contact,
  a fit, an `expected_interference_mm`) or open the gap.
- Exit codes: 0 ok / SKIP / WARN, 3 fail, 4 usage (unknown part name, unsupported class, malformed fit).

## Protected limits (`check_limits.py`, gate `limits`, P25, added 2026-11-18)

The gates read their limits from files the agent writes, so one edited number turns a FAIL into a
PASS. `check_limits.py check` lists every limit and which way is looser:
- `behavior.json`: `max_gap`, `max_overlap_mm3`, `angle.max_deg`, `ground.tol` (bigger = looser); `clearance` (smaller);
- `loads.json`: `safety`, `|force_N|` (smaller = looser);
- `joints.json`: interference range (wider), `min_clearance_mm` (smaller);
- `attachments.json`: `min_material_mm` (smaller);
- part files: `EXPECTED_BBOX_TOL` and `EXPECTED_VOLUME_TOL` (bigger), and `NO_*` / `MARGIN_EXCLUDES_OK` / `PREVIEW_FILE` (presence).

Show the list to the user. After their yes, run `check_limits.py approve --quote "<their words>"`;
the stop hook blocks a lock (however it was written) whose quote is not one whole message, or one whole line of one, that the user typed (at least 8 characters; injected context does not count). After that, a loosened or removed limit or a
new opt-out is `limits=FAIL`, and a tightened one passes with a NOTE. A limit whose source or `why`
says estimate / ◇ / PATIKRINTI prints `OPEN QUESTION`: ask or measure, then re-approve.

**Receipt.** `validate_scad.sh --all` writes `build/.validation_state.json` with the sha256 of every
`.scad` source, every root `*.json` declaration (`declarations`) and the skill version (`skill`). The
stop hook blocks the session end when a touched project's declaration changed after that run. Only an
`--all` receipt defines a project (a single-file run in a scratch dir does not); an `--all` receipt
from before P25 has no `declarations`, so the hook then flags only the root `*.json` the session wrote.
Since 2026-11-29 (P28) every receipt carries an HMAC-SHA256 signature made with a per-machine key
(`$SCAD_RECEIPT_KEY`, else `~/.config/scad-modeler/receipt.key`, created 0600 on the first run;
`scripts/receipt_sign.py`). The stop hook blocks when a touched project's receipt is unsigned, signed with
another key or changed after signing (a receipt made by a script, or one from before P28: re-run
`validate_scad.sh`), and when the session read the key or ran `receipt_sign` by hand. Limit: the key is a
file of the same user, so this raises the bar, it is not a security boundary; a script file that imports
the signer is not seen.

**Tests of the tests (P25).** `tests/mutants.tsv`: each checker's fixture must fail when the checker
is silenced (exit 0) and when it rejects everything (exit 1, positive witness, column 3).
`tests/semantic_mutants.tsv`: plausible logic errors (wall check dropped, depth L instead of L + 1,
no Z strength, angle / DOF slack, head room ignored, limit direction lost) must each be KILLED by an
assertion; CRASH, BASELINE_RED, NOT_APPLICABLE and SURVIVED do not count
(`tests/tools/semantic_mutants.py`). `metamorphic_checks`: moving and turning a whole assembly
(meshes and declared coordinates) must not change any verdict or measurement; it found the hole
diameter flipping 4.60 / 4.65 with orientation (INC-2026-11-18-10).

**Every FAIL says what to change (P39).** A FAIL block (a stdout line starting with `FAIL` plus the indented
lines under it) of any `check_*.py` or `motion_sweep.py` carries `Hint: <what to change>`: which parameter, file or
JSON declaration to edit. The fixture `fail_hints` runs the FAIL-producing fixtures behind shims
(`tests/tools/hint_audit.py`) and fails on a hint-less block, so a new FAIL message without a hint breaks the suite.

---

## Attachment points (`check_attachment.py`, added 2026-09-11)

Every other check in this chain asks whether a part is **correct** — one solid,
the right size, free of collisions, bores that reach. None of them asks the
previous question: **does this part have anything on it to attach with at all?**

Confirmed failure, not hypothetical: a side panel shipped as a bare
3 × 229.7 × 200 mm rectangle with zero attachment features. It passed
connectivity (one solid), dimensions (exactly the declared size) and collision
(a separate finding) while being physically impossible to fasten to anything.
The author had removed the bosses earlier "to make the assembly fit" and never
restored them, and nothing noticed — because connectivity checks whether a part
is one body, never whether that body carries attachment features
(`INCIDENTS.json` 2026-09-11, "side panels: (a) no fastening at all, (b) collided
with the posts"; server_rack_modular_v4 v8).

Declare each fastener's point in a project-root `attachments.json`:

```json
[
  {"name": "side_panel_to_post_front",
   "part": "side_panel",
   "at": [4.5, 20, 15],
   "feature": "m3_boss",
   "min_material_mm": 6.0}
]
```

`at` is in the part's **own local coordinates** (the system the part file is
modelled in and its STL exported from) — this checks the part, not the
assembly. `part` is matched case-insensitively as a substring against each
input STL's basename, the same convention `check_collisions.py` and
`check_bore_reachability.py` use.

`min_material_mm` is optional. With it, a ring of points at half that radius
around `at` is also sampled, which separates a real boss from a sliver that
happens to cross one point. Fewer than half the ring solid reports "likely a
sliver" — advisory wording, because it is not certain.

The feature must be at the point, not just somewhere on the part: a part that fills its own
bounding box FAILs as a bare block, and when everything within `tol_mm` (optional, default
max(5, `min_material_mm`)) of `at` is one plain axis-aligned block (a panel face while the boss sits
elsewhere) it FAILs too. A boss wall, a hole or a step within `tol_mm` passes. Raise `tol_mm` for a
feature wider than that. Limit: a plain slab rotated off the axes reads as a feature.

`validate_scad.sh --all` picks the check up automatically once the file exists,
the same convention `bores.json` uses. A declared point with no material fails
closed: a fastener cannot go through air. Getting the point wrong (declaring it
in assembly coordinates, say) produces a failure, not a false pass — the safe
direction.

Requires `trimesh`, `numpy`, `rtree` (`pip install trimesh numpy rtree`).
Regression fixtures: `tests/fixtures/attachment_missing_fail` (real incident
shape) and `attachment_present_pass` — a true A/B pair on the same declared
point; `attachment_bare_fail` (bare block) and `attachment_elsewhere_fail` (boss elsewhere,
point on the plain panel).

## Log verbosity

`validate_scad.sh` drops OpenSCAD's cache and mesh statistics (`Geometries in cache`, `Genus:`, ...) from its log; no check reads them. `SCAD_VERBOSE=1 bash scripts/validate_scad.sh ...` prints the full OpenSCAD output.

## Migrating an older project

Projects written before 2026-11-01 have no `EXPECTED_BBOX` / `EXPECTED_THROUGH_HOLES`, so
`declarations=FAIL` on the first run. There is deliberately no script that writes them from
the current STL: that would declare whatever the part is now, including its bugs, and the
size and hole checks would then prove nothing. Per part:

1. Take the intended numbers from the source of truth (plan, `params.scad`, drawing, the
   user's spec) — not from the render.
2. Write `// EXPECTED_BBOX: [x, y, z]` and `// EXPECTED_THROUGH_HOLES: N` from them.
3. Run `bash scripts/validate_scad.sh parts/<part>.scad`. A `dimensions` or `topology` FAIL
   now is a real disagreement between intent and geometry: fix one of them, never the
   declaration alone to match the mesh.
4. A part where a number does not apply (organic shape, shared library file) gets
   `// NO_BBOX: <why>` or `// NO_THROUGH_HOLES_CHECK: <why>` instead.

`python3 scripts/stl_extent.py build/<part>.stl` shows the measured extent for step 3's
comparison.

## Geometry, not declaration (P26, 2026-11-19, Fable audit)

An independent audit found that "joined" and "retained" were proven by a declaration plus a point
inside the part's own mesh: a shelf 110 mm above its base passed every gate (rc 0). Since P26:

- `contact_geometry` measures every declared joint on the positioned meshes (cap 1 mm); names match
  exactly (a label "s" used to match every part, in collisions and motion sweep too).
- `behavior.json` is required for an assembly of 2+ printed parts and must list every printed part.
- A part that renders nothing FAILs unless it declares `// LIBRARY_FILE: <reason>`; a lone file runs
  connectivity; an unreadable declaration (`EXPECTED_BBOX: [L, W, H]`) FAILs instead of "skipping".
- Fasteners must seat the head on material and pass through a part; strength cuts one section piece
  (the one on the support-load line) from 0.2 mm inside each end. An interface screw whose head clamps
  a part from another module sets `"seat_external": "<reason>"`: that waives the head seat only, the
  shank must still pass through material. A screw that clamps a purchased body (a servo tab) lists that
  body in `fasteners.json` `"purchased": {"servo": {"MODE": "vit", "VIT": "servo"}}`: the check renders
  it from assembly.scad with those `-D` values into `build/purchased/` (never `build/positioned/`, so
  collisions do not see it) and treats it as material, `into` included (P26c).
- P27 (Fable calculation audit, 2026-11-19), what the numbers now mean:
  - strength: bending is unsymmetric (full second-moment tensor), so an oblique load adds both
    components; an insert's blind depth is bisected to 0.01 mm, not rounded up.
  - motion: `range_deg` [0, -90] is swept as [-90, 0]; `step_deg` <= 0 is bad input; a declared contact
    keeps the motion's `min_clearance_mm` unless it states its own (P27b); `teeth` is honoured only if
    every vertex of the part maps onto it after one pitch.
  - fasteners: `instances` add to build/positioned; a screw without `start` and an open mesh (an edge with
    an odd number of faces; 4-face edges from touching solids are fine) are bad input; thread material
    must start at the tap drill (d - P)/2 + 0.04 d, P from ISO coarse or the fastener's `pitch`; a covered
    host hole is found by clustering the uncovered contact face (density by area); renders re-make when an
    imported file changes.
  - limits.lock (schema 2): implicit defaults (clearance default, ground tol, interference [0, 0]), motion
    step and range, each motion's whole driver set, every contact (a new one is a new opt-out) and the
    force direction are locked; a new clearance pair, contact range or contact clearance is compared with
    the default it overrides. An older lock prints an OPEN QUESTION until the user re-approves.
  - behavior: imported files are part of the render cache key; an angle echo printed twice (mirrored copy)
    is judged by its worst value.
  - features: a hole is a contour enclosed by an odd number of others (a solid pin is not a hole).
  - dimensions: the tessellation bound excuses only a shorter extent; a longer one gets the 0.005 mm floor,
    or the circumscribed overshoot when the file uses `offset(delta=)` (its mitred corners stick out).
- Every `LAYOUT` row gets its own positioned STL, including instances that reuse a part file (mirror
  copies such as `upper_arm_l`); before, the whole left side of an axle never reached collisions,
  contact_geometry, fasteners or the motion sweep. Name those copies in `joints.json` contacts,
  `static` or a driver group like any other part. Every part name in every declaration is exact
  (motion sweep, strength `insert_in`/`part`, fasteners `into`/`mounts`, bores): `upright` never means `upright_l`.
- The receipt keeps its `--all` record across single-part runs; a receipt written by hand blocks the
  session; locks are checked by file (however written) against whole user messages.
- `limits.lock` also pins `EXPECTED_BODIES`, `LIBRARY_FILE`, bare `PREVIEW_FILE`, loads `reach` and
  (any change) `material`, `print_up`, `support`, `at`, `part`, and `motion[].min_clearance_mm`;
  deleting the lock after it existed FAILs. The marker regexes live in `scripts/markers.py`.
- It also pins top-level `$fn`/`$fa`/`$fs` in part and project `.scad` files (P28, 2026-11-28): a smaller `$fn`
  or larger `$fa`/`$fs` (coarser facets shrink holes, pins and overlaps) is loosened; one added after approval is
  compared with OpenSCAD's defaults (`$fn` 0, `$fa` 12, `$fs` 2). Module-local (indented) assignments are not read.

