// Reference for tasks/jar_and_cap.json
part = "all"; layout = "assembled";
BODIES = ["jar", "cap"];
$fn = 96;
module jar() difference() { cylinder(d = 50, h = 40); translate([0, 0, 2.5]) cylinder(d = 45, h = 40); }
module cap() translate([0, 0, 40.2]) {
  cylinder(d = 50, h = 3);
  translate([0, 0, -6]) difference() { cylinder(d = 44.5, h = 6.5); translate([0, 0, -1]) cylinder(d = 40.5, h = 7); }
}
if (part == "jar" || part == "all") jar();
if (part == "cap" || part == "all") if (layout == "print") translate([60, 0, 43.2]) rotate([180, 0, 0]) cap(); else cap();
