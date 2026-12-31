// Reference for tasks/d_shaft_knob.json
part = "all"; layout = "assembled";
BODIES = ["knob", "shaft"];
$fn = 96;
module d_shape(r, flat) intersection() { circle(r); translate([-r, -r]) square([r + flat, 2 * r]); }
module knob() difference() {
  cylinder(d = 18, h = 16);
  translate([0, 0, -1]) linear_extrude(14) d_shape(4.2, 2.7);
  for (i = [0 : 3]) translate([0, 0, -1]) linear_extrude(1.1 + i * 0.1) offset(delta = 0.4 - i * 0.1) d_shape(4.2, 2.7);  // bed chamfer, in steps
}
module shaft() translate([0, 0, -17.2]) linear_extrude(30) d_shape(4, 2.5);
if (part == "knob" || part == "all") knob();
if (part == "shaft" || part == "all") if (layout == "print") translate([30, 0, 17.2]) shaft(); else shaft();
