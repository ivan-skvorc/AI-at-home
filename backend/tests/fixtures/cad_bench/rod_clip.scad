// Reference for tasks/rod_clip.json
part = "all"; layout = "assembled";
BODIES = ["clip", "rod"];
$fn = 96;
module lying(d, y, l) translate([0, y, 11]) rotate([-90, 0, 0]) cylinder(d = d, h = l);
module clip() difference() {
  union() { translate([-20, 0, 0]) cube([40, 12, 4]); translate([-9, 0, 0]) cube([18, 12, 17]); }
  lying(10.6, -1, 14);
  translate([-4, -1, 11]) cube([8, 14, 10]);
  for (x = [-15, 15]) translate([x, 6, 0]) { translate([0, 0, -1]) cylinder(d = 4, h = 6); translate([0, 0, -0.01]) cylinder(d1 = 4.8, d2 = 4, h = 0.4); }
}
if (part == "clip" || part == "all") clip();
if (part == "rod" || part == "all") if (layout == "print") translate([40, 6, 0]) cylinder(d = 10, h = 60); else lying(10, -24, 60);
