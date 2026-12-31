// Reference for tasks/flanged_spacer.json
part = "all";
BODIES = ["spacer"];
$fn = 96;
c = 0.4;  // bed chamfer of each hole
module bore(d, h) { translate([0, 0, -1]) cylinder(d = d, h = h + 2); translate([0, 0, -0.01]) cylinder(d1 = d + 2 * c, d2 = d, h = c); }
if (part == "spacer" || part == "all") difference() {
  union() { cylinder(d = 40, h = 4); cylinder(d = 24, h = 22); }
  bore(12, 22);
  for (a = [0 : 90 : 270]) rotate(a) translate([16, 0, 0]) bore(4.5, 4);
}
