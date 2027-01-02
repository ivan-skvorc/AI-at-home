// Reference for tasks/pen_block.json
part = "all";
BODIES = ["block"];
$fn = 96;
r = 8;  // the upright edges and the edges round the top
if (part == "block" || part == "all") difference() {
  hull() for (x = [r, 60 - r], y = [r, 40 - r]) translate([x, y, 0]) {
    cylinder(r = r, h = 30 - r);
    translate([0, 0, 30 - r]) sphere(r);
  }
  for (x = [16, 30, 44]) translate([x, 20, 6]) cylinder(d = 12, h = 30);
}
