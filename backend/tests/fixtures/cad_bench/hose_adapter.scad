// Reference for tasks/hose_adapter.json
part = "all";
BODIES = ["adapter"];
$fn = 96;
if (part == "adapter" || part == "all") difference() {
  union() {
    translate([-20, -20, 0]) cube([40, 40, 16]);
    hull() {
      translate([-20, -20, 16]) cube([40, 40, 0.001]);
      translate([0, 0, 28]) cylinder(d = 24, h = 0.001);
    }
    cylinder(d = 24, h = 44);
  }
  translate([0, 0, -1]) cylinder(d = 16, h = 46);
  translate([0, 0, -0.01]) cylinder(d1 = 16.8, d2 = 16, h = 0.4);  // bed chamfer
}
