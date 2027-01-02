// Reference for tasks/corner_tray.json
part = "all";
BODIES = ["tray"];
$fn = 96;
// The L from above with all six corners rounded by 8 mm: moved in, out and back in by the radius.
module outline() offset(r = -8) offset(r = 16) offset(r = -8) { square([50, 25]); square([25, 50]); }
if (part == "tray" || part == "all") difference() {
  linear_extrude(40) outline();
  translate([0, 0, 2]) linear_extrude(40) offset(r = -2) outline();
}
