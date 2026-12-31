// Reference for tasks/funnel.json
part = "all";
BODIES = ["funnel"];
$fn = 96;
// The profile of the wall, with a 0.4 mm chamfer where the spout's bore opens on the bed.
if (part == "funnel" || part == "all") rotate_extrude()
  polygon([[6.4, 0], [8, 0], [8, 25], [40, 60], [40, 65], [38, 65], [38, 60], [6, 25], [6, 0.4]]);
