# Mechanical elements

Starting sizes for bought parts and common joints in a printed design:
bearings, magnets, pins, hinges, rails, flexures, threads, gears and
counterbores. Each number is a typical start; a coupon or a
`cadkit.py testpiece` print settles a fit that matters. Sizes are
millimetres; a hole size is a diameter.

## Metal parts in printed holes

`fdm.md` models a hole 0.2 mm over a metal part's size so it prints at that
size. A tighter fit is modelled with less over-size, a looser one with more.

| Fit | Model the hole at |
| --- | --- |
| Press: stays without glue | size + 0.1 |
| Snug: pushes in by hand, glue holds it | size + 0.2 |
| Slip: slides in, a cap or screw holds it | size + 0.3 |
| Turning: a pin that rotates in the hole | size + 0.4 |

- These are for a hole along z. A horizontal hole droops: add 0.1 more.
- A press fit in PLA can split the wall: keep 2 mm of wall around the part and
  try the fit on a coupon. PETG takes a press with less risk.
- To see the hole the model really has,
  `cadkit.py section <version path> --at z=5,y=0 [--bodies a,b]` lists each
  hole in the plane with its diameter and centre.

## Ball bearings

| Bearing | Bore d | Outside D | Width B | Shaft shoulder Ø | Housing shoulder Ø | Pocket, press | Pocket, slip |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 623 | 3 | 10 | 4 | 4.2 | 8.8 | 10.1 | 10.3 |
| 625 | 5 | 16 | 5 | 7 | 14 | 16.1 | 16.3 |
| 608 | 8 | 22 | 7 | 10 | 20 | 22.1 | 22.3 |
| 6800 | 10 | 19 | 5 | 12 | 17 | 19.1 | 19.3 |
| 6000 | 10 | 26 | 8 | 12 | 24 | 26.1 | 26.3 |

- 6800 is also sold as 61800. The shoulder sizes are the makers' abutment
  limits: the smallest shoulder that carries the inner ring, and the largest
  that carries the outer ring.
- A shoulder touches only the ring it holds. A lip under the outer ring has
  its opening at the housing shoulder Ø; a smaller opening rubs the turning
  inner ring or the seal. A spacer on the shaft has its outside at the shaft
  shoulder Ø, at most 0.1 more on a 623 and 0.5 more on the others; a larger
  one rubs the shield or seal.
- Pocket depth B + 0.2, so a cap or the next part clamps the outer ring and
  nothing presses on its seal. The pocket axis runs along z.
- Shafts: an M3, M5 or M8 bolt fits the 623, 625 and 608 bores; 6800 and 6000
  take a 10 mm rod. A printed shaft in a bore is a printed fit: model it
  0.1 under d and try it.
- The printed pocket gives way before the bearing does: the bearing stress
  F / (D × B) on the pocket stays under a third of tensile (`strength.md`).

## Magnets

- Pocket for a disc or block magnet: each size + 0.2, depth in whole layers.
  It prints at size, a snug fit: a drop of cyanoacrylate glue holds it.
  Chamfer the rim 0.3 so the magnet starts straight.
- Hidden magnet: pocket depth = magnet height + 0.2, rounded up to whole
  layers. Add a pause in the slicer at the first layer above the pocket
  (PrusaSlicer pauses before the layer you pick prints), press the magnet in,
  resume. The magnet must sit at or below the pocket top or the nozzle hits
  it. Cover it with 0.6 to 1 mm: the pull falls fast with distance.
- Poles: mark the face of each magnet that faces out before printing, and
  insert every magnet of one part the same way. Two parts attract when the
  faces that meet are opposite poles: N out on one part, S out on its mate.
  Model an arrow or a letter on each part so the user can match them.
- Standard N-grade neodymium loses strength for good above 80 C. A bed at
  100 C or more (ABS, ASA) under a hidden magnet weakens it: glue it in after
  printing, or use an SH grade.

## Steel dowel pins

ISO 8734 hardened pins come in 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16 and
20 mm, a few thousandths over size (tolerance m6). Use the fit table above:
press d + 0.1, turning d + 0.4.

- The most repeatable press is a hole modelled at d, printed small, then
  drilled or reamed to d.
- A pin in shear or bearing on a printed hole: run
  `cadkit.py calc pin --force N --diameter D [--planes 1|2] [--bearing T] [--steel] [--material M] [--cycled]`.
  The steel rarely fails; the plastic around it does: `--steel` checks only
  the bearing on the printed hole.

## Print-in-place hinge

- The leaves are separate bodies drawn in place with their gaps (`fdm.md`).
  Radial gap 0.3 to 0.5; gap between knuckle faces at least 0.4.
- Use cone pins instead of a straight pin: each knuckle ends in a 45 degree
  cone that sits in a matching conical socket of the next. With the hinge
  axis flat on the bed, every face of a 45 degree cone is at most a 45 degree
  overhang, so it prints without support.
- The tightest point decides whether it comes free. On a 45 degree cone the
  gap square to the cone face is 0.71 × the offset along the axis: an offset of
  0.57 gives 0.4. Pass the smallest gap you designed as `--clearance` to
  `check` and sweep the hinge through its range.

## Sliding dovetails and rails

- Gap 0.2 to 0.3 per side on the flanks (`fdm.md`, sliding). Faces that lie
  flat in the print get 0.1 more, because the layer over a gap sags.
- Print the rail with its length along the bed: the flanks are then smooth
  along the slide. Flanks lean 15 to 30 degrees from vertical; that is a mild
  overhang on both parts.
- Chamfer the entry 0.5 and the bed edges 0.5: elephant's foot otherwise jams
  the first millimetres. A long rail needs a stop or a detent bump.
- Check the slide as a sweep along its direction in `poses.json`.

## Flexures and living hinges

- A strip of thickness h bent through an angle theta (radians) over a length L
  has a surface strain e = h × theta / (2 L). A flexure that springs back keeps
  e under the repeated snap strain in `strength.md`: 0.8 thick, 20 degrees
  over 15 mm is 0.93 %, safe in PLA. Run
  `cadkit.py calc flex --thick H --bend DEG --length L [--material M] [--cycled]`.
- A living hinge folds far past yield (0.5 thick, 180 degrees over 3 mm is
  26 %), so only a material that yields without cracking lasts: PP best, then
  nylon, then PETG for a few hundred folds. PLA cracks within a few folds; give
  a PLA part a pin hinge or a flexure instead.
- Living hinge: 0.4 to 0.6 thick (two or three layers), 2 to 5 mm long,
  printed flat with its lines running across the fold line.

## Threads

ISO coarse pitches and basic minor diameters:

| Size | Pitch P | Minor Ø D1 | Tap drill |
| --- | --- | --- | --- |
| M3 | 0.5 | 2.46 | 2.5 |
| M4 | 0.7 | 3.24 | 3.3 |
| M5 | 0.8 | 4.13 | 4.2 |
| M6 | 1 | 4.92 | 5 |
| M8 | 1.25 | 6.65 | 6.8 |
| M10 | 1.5 | 8.38 | 8.5 |
| M12 | 1.75 | 10.11 | 10.2 |
| M16 | 2 | 13.84 | 14 |
| M20 | 2.5 | 17.29 | 17.5 |

- Profile (ISO 68-1): 60 degree flanks, H = 0.866 P, thread depth
  0.541 P. Pitch Ø d2 = d - 0.6495 P; internal minor D1 = d - 1.0825 P; a
  bolt's minor d3 = d - 1.2269 P (rounded root).
- Printed threads work from about M6 (P 1 or more). Below that, tap a hole
  modelled at the tap drill + 0.2, or use a heat-set insert (`fdm.md`).
- Clearance: grow the nut's profile outward. A radial offset c gives a gap of
  c / 2 square to each flank. Start at a radial offset of 0.3 to 0.4 for M6 to
  M12; coarse custom threads (P 3 or more, a jar lid) take 0.6 to 1, which is
  0.3 to 0.5 per flank. Print a short nut and bolt first.
- Print a thread with its axis along z.
- Draw it with BOSL2 (`bosl2.md`): its `$slop` is half the radial offset, so
  0.3 to 0.4 is a `$slop` of 0.15 to 0.2.

## Spur gears

20 degree involute teeth, module m, z teeth:

- Pitch Ø d = m z; tip Ø = m (z + 2); root Ø = m (z - 2.5); base Ø =
  d × cos 20 = 0.940 d. Centre distance a = m (z1 + z2) / 2. Tooth thickness at
  the pitch circle pi m / 2.
- Below 17 teeth (2 / sin² 20 = 17.1) the root undercuts and a modelled
  pinion meets its mate's tips. 14 is the practical floor; fewer needs profile
  shift.
- m 1.5 or more with a 0.4 nozzle (a 2.4 mm tooth at the pitch circle); m 1
  prints with care.
- Face width 8 to 12 m. Print gears flat, axis along z.
- Draw them with BOSL2's `spur_gear` (`bosl2.md`) and take the centre
  distance from its `gear_dist`: it shifts the profile below 17 teeth by
  itself, which moves the centres off m (z1 + z2) / 2.
- Backlash 0.1 to 0.2 in total: thin each flank 0.05 to 0.1, or widen the
  centre distance: widening it by w adds about 0.73 w (2 w tan 20).
- Contact ratio (teeth in mesh on average), with ra the tip and rb the base
  radius: (√(ra1² - rb1²) + √(ra2² - rb2²) - a sin 20) / (pi m cos 20). Keep it
  1.2 or more, 1.4 for a gear that carries load (Machinery's Handbook). Two 14
  tooth gears at the standard distance give 1.46; a wider centre distance and
  tips the nozzle rounds both lower it, so work it out from the a and tip Ø
  you draw.
- Tooth bending (Lewis): sigma = F_t / (b m Y), with F_t = 2 T / d at the
  pitch circle and b the face width. A tooth sees millions of cycles: use
  `strength.md`'s factor of 10, which leaves PLA about 4 MPa. Example: 0.5 N m
  on m 1.5, z 20, b 12: F_t = 33 N, sigma = 5.8 MPa, too high: widen the face
  or raise m.

| Teeth z | Lewis Y |
| --- | --- |
| 12 | 0.245 |
| 14 | 0.277 |
| 17 | 0.303 |
| 20 | 0.322 |
| 30 | 0.359 |
| 50 | 0.409 |
| 100 | 0.447 |
| rack | 0.485 |

## Counterbores that open on the bed

A counterbore or nut trap printed face down leaves the narrower hole above it
starting on a flat ring with nothing under its edge. Two ways to print it
without support:

- Sacrificial layer: close the narrow hole with one layer, 0.2 thick, at the
  top of the counterbore. The ceiling then bridges the whole counterbore. Drill
  or push the screw through that layer after printing.
- Stacked bridges: in the first layer over the counterbore leave a slot as
  wide as the narrow hole; in the second, bridge across the slot to leave a
  square of that width; the round hole starts above. Nothing to clean up.
