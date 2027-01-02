# Reference for tasks/corner_tray.json
import cadquery as cq

part = "all"
layout = "assembled"
BODIES = ["tray"]


def build(name):
    block = cq.Workplane("XY").polyline([(0, 0), (50, 0), (50, 25), (25, 25), (25, 50), (0, 50)]).close().extrude(40)
    return block.edges("|Z").fillet(8).faces(">Z").shell(-2)
