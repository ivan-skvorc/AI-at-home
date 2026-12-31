// Reference for tasks/gusset_bracket.json
part = "all"; layout = "assembled";
BODIES = ["bracket"];
$fn = 48;
c = 0.4;  // bed chamfer of the base's holes
module bracket() difference() {
  union() {
    cube([50, 30, 5]);
    cube([5, 30, 40]);
    translate([5, 17.5, 5]) rotate([90, 0, 0]) linear_extrude(5) polygon([[-1, -1], [20, -1], [20, 0], [0, 20], [-1, 20]]);
  }
  for (y = [7, 23]) {
    translate([38, y, -1]) cylinder(d = 5, h = 7);
    translate([38, y, -0.01]) cylinder(d1 = 5 + 2 * c, d2 = 5, h = c);
    translate([-1, y, 30]) rotate([0, 90, 0]) cylinder(d = 5, h = 7);
  }
}
if (part == "bracket" || part == "all") bracket();
