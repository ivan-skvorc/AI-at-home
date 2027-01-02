# Sources for the CAD skill's reference numbers

Where the numbers in `skills/public/cad-modeling/references/` come from, gathered on
2026-12-05 for FORK.md §61. **S** is a standard or a maker's data sheet value, **R** a
rule of thumb, **M** measured or computed in this repository. The session's network
blocked most page fetches, so the S and R values were checked against search-result
summaries of the pages named, not by reading the documents. The last section lists what
no source confirmed.

## Research behind the changes

- CADSmith (arXiv 2603.26512; https://github.com/jabarkle/CADSmith): a written spec and a
  deterministic check before the judge. Basis for `spec`.
- Text-to-CAD Evaluation with CADTests (https://arxiv.org/abs/2605.07807): executable,
  judge-free tests per prompt, usable as feedback while generating.
- AgentsCAD (arXiv 2607.02448): without orientation tools the model invented rotation
  angles. Basis for `orient`.
- Son et al., Self-Improving CAD Generation Agents with FEA as Feedback (arXiv 2605.17448),
  and BaratiLab's mechanical-engineering-skills
  (https://github.com/BaratiLab/mechanical-engineering-skills): the controller does the
  measuring and the arithmetic; the agent decides. Basis for `calc` and `section`.
- FunCAD-Harness, Can It Actually Work? (arXiv 2610.26861): plausible assemblies fail their
  function. Basis for `check --stability` and the poses rules.
- The earlier collection and report: [skill-library/cad/report.md](skill-library/cad/report.md).

## strength.md

- Prusament PLA: yield strain 2.9 %, heat deflection 55 C at 0.45 MPa, printed modulus
  2.3 to 2.4 GPa (S, https://www.matterhackers.com/r/xFvGl8).
- Prusament PETG: yield strain 5.1 %; the V0 grade's heat deflection 74 C (S,
  https://cdn.shopify.com/s/files/1/1745/6181/files/PETG_TechSheet_ENG.pdf,
  https://cdn.shopify.com/s/files/1/1745/6181/files/prusament-petg-v0-technical-data-sheet.pdf).
  PolyLite PETG 78 C, ABS 99.6 C, ASA 102.6 C (S); the page keeps 95 C for ABS and ASA.
- A snap that flexes once at 70 % of the yield strain (R,
  https://www.machinedesign.com/fasteners/fundamentals-annular-snap-fit-joints); repeated
  use at 60 % of that, and Lustran ABS 1.8 % (S, Bayer snap-fit guide,
  https://www.scribd.com/doc/282474439/Plastic-Snap-Fit-Design-book).
- Snap formulas e = 1.5 y h / L^2, P = b h^2 E e / (6 L), W = P (mu + tan a) / (1 - mu tan a)
  (S, https://www.fictiv.com/articles/how-to-design-snap-fit-components); the tapered
  arm's 0.92 from the Bayer guide, confirmed by integration (M).
- Fatigue design limit near 10 % of tensile at 2 million cycles for printed PLA (S, Ezeh
  and Susmel,
  https://eprints.whiterose.ac.uk/146276/1/3D-printed%20PLA_plain%20Fatigue_IJFatigue.pdf).
- More perimeters before more infill (R,
  https://3dprinting.com/how-to/how-to-get-stronger-fdm-3d-prints/).

## elements.md

- Bearings 623, 625, 608, 6800/61800 and 6000, with abutment diameters (S, NSK, NTN and
  SKF data sheets: https://www.oss.nsk.com/623mc5-apn.html,
  https://www.oss.nsk.com/625mc5-apn.html, https://www.oss.nsk.com/6800-dgbb-sr.html,
  https://www.oss.nsk.com/6000-dgbb-sr.html,
  https://docs.rs-online.com/f36d/A700000008774709.pdf,
  https://www.tme.eu/Document/703b688bef0abb349cdb73a3d1d074d7/W%206000-2RS1%20SKF.pdf).
  The pocket offsets build on fdm.md's fits (R).
- Magnets: N grades to 80 C, SH to 150 C (S,
  https://kjmagnetics.com/blog/temperature-and-neodymium-magnets); pause before the layer
  (S, https://printago.io/guides/how-to-add-magnet-holes-to-a-3d-print); pocket +0.2 (R,
  https://makerworld.com/en/community/post/968465).
- Dowel pins: ISO 8734, 1 to 20 mm, m6 (S,
  https://standards.iteh.ai/catalog/standards/iso/63b23e14-2faf-4202-b387-3db6074db25a/iso-8734-1997);
  print small and ream (R,
  https://makezine.com/article/digital-fabrication/3d-printing-workshop/tips-3d-printing-press-fit-parts/).
- Print-in-place hinge cones at 45 degrees (R,
  https://github.com/BelfrySCAD/BOSL2/wiki/hinges.scad); the cone gap factor sin 45 (M).
- Dovetails 0.2 to 0.3 per side (R,
  https://qidi3d.com/blogs/news/how-to-3d-print-interlocking-parts-and-assemblies).
- Living hinges: PP, then nylon, then PETG; 0.4 to 0.6 mm (R,
  https://www.hubs.com/knowledge-base/how-design-living-hinges-3d-printing/,
  https://markforged.com/blog/mmf-living-hinges-3d-printed-part); strain h theta / (2 L)
  from beam theory.
- Threads: ISO 261 pitches and ISO 68-1 profile (S,
  https://en.wikipedia.org/wiki/ISO_metric_screw_thread,
  https://cdn.standards.iteh.ai/samples/3707/43667a380e834371825604fbc6d63336/ISO-68-1-1998.pdf);
  printed from about M6 (R,
  https://all3dp.com/2/3d-printing-threads-and-screws-all-you-need-to-know/).
- Gears: d = m z, tip m (z + 2), root m (z - 2.5) (S,
  https://help.autodesk.com/cloudhelp/2025/ENU/Inventor-Help/files/GUID-AC237C37-5150-4A61-9A11-C6E3DF4DE38D.htm);
  17 teeth without undercut (S, https://www.tec-science.com/?p=6265); module 1.5 or more
  for a 0.4 nozzle (R,
  https://www.sovol3d.com/blogs/news/3d-printing-gears-that-actually-work-backlash-orientation-and-material-tips).
  Lewis Y at 12 teeth 0.245 (S,
  https://gearpy.readthedocs.io/en/latest/mechanical_objects/SpurGear/lewis_factor.html).
- Counterbores on the bed, sacrificial bridges (R,
  https://hackaday.com/2017/10/17/sacrificial-bridge-avoids-3d-printed-supports).

## fdm.md and openscad.md

- Polygon compensation d / cos(180 / $fn) (S,
  https://app.openscad.org/documentation/manual/undersized_circular_objects.html).
- Lettering: strokes at least two nozzle widths and cut strokes 0.5 mm (R,
  https://3dprintcalcs.pages.dev/design/text-emboss-calculator/,
  https://www.sovol3d.com/blogs/news/3d-printing-text-and-logos-how-to-emboss-engrave-and-print-clean-details);
  Liberation Sans stroke widths measured in OpenSCAD 2026.12-RC2 (M).
- Every OpenSCAD language fact, warning and exit code on `openscad.md`, and every CadQuery
  fact on `cadquery.md`, was run on OpenSCAD 2026.12-RC2 and CadQuery 2.7.0 (M).
- The worked example's output in `example.md` is real cadkit output (M).

## Not confirmed by any source

Lewis Y at 14 teeth and for the rack (Shigley's table, from memory); a numeric creep limit
(the factor 5 for months and the 20 C heat margin are R); the living hinge length; the
dovetail flank angle and its +0.1 allowance in z; the magnet cover thickness; the 6 mm
height for cut letters; the 70 % snap rule beyond one trade article.
