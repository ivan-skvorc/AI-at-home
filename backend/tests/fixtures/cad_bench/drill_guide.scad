// Reference for tasks/drill_guide.json
part = "all";
BODIES = ["guide"];
$fn = 64;
c = 0.4;  // bed chamfer of each hole
if (part == "guide" || part == "all") difference() {
  union() { cube([70, 30, 8]); translate([0, 25, 0]) cube([70, 5, 20]); }
  for (h = [[15, 4.2], [35, 6.2], [55, 8.2]]) translate([h[0], 12, 0]) {
    translate([0, 0, -1]) cylinder(d = h[1], h = 10);
    translate([0, 0, -0.01]) cylinder(d1 = h[1] + 2 * c, d2 = h[1], h = c);
  }
}
