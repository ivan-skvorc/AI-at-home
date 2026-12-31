// Reference for tasks/cable_comb.json
part = "all";
BODIES = ["comb"];
$fn = 64;
if (part == "comb" || part == "all") difference() {
  cube([80, 20, 8]);
  for (x = [12 : 14 : 68]) translate([x, 11, -1]) { cylinder(d = 6, h = 10); translate([-3, 0, 0]) cube([6, 10, 10]); }
}
