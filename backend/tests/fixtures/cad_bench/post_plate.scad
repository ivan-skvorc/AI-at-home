// Reference for tasks/post_plate.json
part = "all";
BODIES = ["post"];
$fn = 96;
// The post with its foot, turned round its axis: the fillet is a 6 mm arc from the plate to the post.
module post() rotate_extrude() difference() {
  union() { square([8, 25]); square([14, 11]); }
  translate([14, 11]) circle(6);
  translate([8, 11]) square([10, 20]);
}
if (part == "post" || part == "all") difference() {
  union() { translate([-20, -20, 0]) cube([40, 40, 5]); post(); }
  translate([0, 0, -1]) cylinder(d = 6, h = 27);
  translate([0, 0, -0.01]) cylinder(d1 = 6.8, d2 = 6, h = 0.4);  // bed chamfer
}
