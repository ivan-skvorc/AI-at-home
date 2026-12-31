// Reference for tasks/swivel_ring.json: printed in place, so the print layout is the assembly
part = "all";
BODIES = ["hub", "ring"];
$fn = 96;
// Half of the hub's outline at x >= 0, moved out by g and lengthened by e at both ends.
module profile(g, e) polygon([[0, -e], [10 + g, -e], [10 + g, 2], [13 + g, 6], [10 + g, 10], [10 + g, 12 + e], [0, 12 + e]]);
if (part == "hub" || part == "all") rotate_extrude() profile(0, 0);
if (part == "ring" || part == "all") difference() { cylinder(d = 44, h = 12); rotate_extrude() profile(0.4, 1); }
