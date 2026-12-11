# Loads and strength by hand

Work out every load path on paper and write the arithmetic into your answer.
These are estimates for a model that was never printed; say so.

## Material values to start from

Typical values for printed parts, along the layers. Across layers (pulling
layers apart) take half. The filament's own data sheet wins when the user
names one.

| Material | Tensile strength | Shear (about 0.6 x tensile) | Young's modulus | Softens near | Snap strain, once / repeated |
| --- | --- | --- | --- | --- | --- |
| PLA | 40-50 MPa | 25 MPa | 2.4 GPa | 55 C | 2 % / 1.2 % |
| PETG | 35-45 MPa | 22 MPa | 2.0 GPa | 75 C | 3.5 % / 2.1 % |
| ABS / ASA | 30-40 MPa | 20 MPa | 2.0 GPa | 95 C | 1.8 % / 1.1 % |

"Softens near" is the heat deflection temperature (ISO 75, 0.45 MPa) from the
makers' data sheets. A loaded part stays about 20 C below it: PLA bends in a
car or behind a sunny window; take PETG there, and ASA outdoors. Printed PLA
yields at about 3 % strain and PETG at about 5 %; a snap that flexes once may
reach about 70 % of that, one opened again and again 60 % of the once value.

Safety factors on these values:

- 3 for a steady load over days or weeks;
- 5 for a steady load held for months (plastic creeps: it keeps bending, and
  can break below its short-term strength), and where the part is hit, cycled
  thousands of times or warm;
- 10 for more than about a million cycles (a gear tooth, a vibrating mount):
  printed PLA's design fatigue limit is near 10 % of its tensile strength.

## Forces

- Weight: F = m x 9.81 N (a 2.5 kg tablet is 24.5 N).
- A stand or a leaning load: take moments about the pivot. A strut at angle a
  from the rest, carrying a moment M about the hinge at distance d, takes
  F = M / (d x sin a). Shallow struts take large forces: work out both ends of
  the range.
- Tipping: the stand is stable when the combined centre of mass stays inside
  the footprint with margin in every position. `report.json` gives each body's
  centre of mass (solid; scale by the slicer's grams when infill is low);
  combine them with the load's.
- Friction holding a position: F_hold = mu x N, mu about 0.3 for PLA on PLA.
  Do not rely on it alone for anything that drops when it slips.
- A screw drive: torque T = F x p / (2 pi x eta), with p the pitch and eta about
  0.3 for a printed screw. A fingertip gives about 0.3 N m on a 20 mm knob.

## Stresses

- Pin in shear: tau = F / (n x pi d^2 / 4), n = 1 for single shear, 2 for a pin
  held on both sides.
- Bearing on a printed hole: sigma = F / (d x t), t the wall length the pin
  bears on; keep it under about a third of tensile.
- Bending of a beam (strut, arm, clip): sigma = M x c / I. Rectangle b x h bent
  across h: I = b h^3 / 12, c = h / 2, so sigma = 6 M / (b h^2). Round rod:
  sigma = 32 M / (pi d^3).
- Cantilever deflection: delta = F L^3 / (3 E I).
- Snap-fit arm of length L, root thickness h, width b, hook depth y: the
  strain at the root is e = 1.5 y h / L^2 for a straight arm, and
  e = 0.92 y h / L^2 for an arm tapering to h / 2 at the tip, which bends
  1.6 x as far for the same strain. Keep e under the snap strain in the table
  (repeated when the user opens it often). The force to deflect it is
  P = b h^2 E e / (6 L); pushing it home over a lead face at angle a with
  friction mu takes W = P (mu + tan a) / (1 - mu tan a), 1.27 P at 30 degrees
  and mu 0.4. Pulling it off uses the same formula with the return face's
  angle: a return face at 90 degrees, or steeper than about 70 at mu 0.4,
  never releases; 35 to 45 degrees releases with a firm pull. Print the arm
  lying flat, so it bends along the layers.
- Layer direction: a load that pulls layers apart takes half the strength.
  Turn the body in the print layout so the load runs along the layers, or
  thicken it. `cadkit.py print --load` says which way a load runs as printed.

## When a factor comes out tight

Change the print before the shape when the factor is close to 3:

- 4 perimeters (about 1.6 mm of wall) before more infill: in bending and
  torsion the outer walls carry the load. Then 40 to 60 % infill and 5 top and
  bottom layers; 100 % for a gear or a cycled part.
- Lay the body so the load runs along the layers.
- PETG or ASA instead of PLA for a steady, warm or outdoor load.
- With low infill, count only the walls: take the section as a tube of the
  wall thickness.

## Doing the arithmetic with cadkit

`cadkit.py calc` does this arithmetic for one load case, with the limits of
this page:

- `cadkit.py calc beam --force N --length L (--rect B,H | --rod D) [--material PLA|PETG|ABS|ASA] [--across] [--cycled | --fatigue]`
- `cadkit.py calc snap --length L --thick H --width B --deflect Y [--taper] [--lead-angle 30] [--friction 0.4] [--material M] [--cycled | --fatigue]`
- `cadkit.py calc pin --force N --diameter D [--planes 1|2] [--bearing T] [--steel] [--material M] [--cycled]`
- `cadkit.py calc flex --thick H --bend DEG --length L [--material M] [--cycled]`

`--across` is a load that pulls layers apart. The safety factor it asks for is
3, 5 with `--cycled` and 10 with `--fatigue`, as above. `--steel` is a steel pin
in a printed hole: only the bearing on the hole is checked. For
the real cross-section of a body, `cadkit.py section <version path> --at z=5,y=0 [--bodies a,b]`
gives its area, centroid, I and section modulus Z per plane; then
sigma = M / Z.

Where no case fits the shape (a hole near the root, a fillet, a bracket),
`cadkit.py fea <design> --body B --fix 'x<1' --load 'x>79:0,0,-5' --calc '<calc arguments>'`
solves the body itself and prints its stress and deflection beside calc's
(`checks.md`). On an 80 x 10 x 4 mm PLA cantilever it comes within 4% of
`calc beam` in stress and 1% in deflection.

## What to report

For each part that carries load: the load case, the force, the stress or
strain, the limit used, and the safety factor. Name the weakest point. When a
factor is under 3, change the design (thicker, a fillet at the root, another
print orientation) and check again.
