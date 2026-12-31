// Reference for tasks/vent_grille.json
part = "all";
BODIES = ["grille"];
$fn = 48;
c = 0.4;  // bed chamfer of the screw holes
if (part == "grille" || part == "all") difference() {
  cube([100, 60, 3]);
  for (x = [18 : 8 : 82]) hull() for (y = [10, 50]) translate([x, y, -1]) cylinder(d = 4, h = 5);
  for (x = [6, 94], y = [6, 54]) translate([x, y, 0]) {
    translate([0, 0, -1]) cylinder(d = 3.5, h = 5);
    translate([0, 0, -0.01]) cylinder(d1 = 3.5 + 2 * c, d2 = 3.5, h = c);
  }
}
