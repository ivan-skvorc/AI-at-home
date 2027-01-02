# Reference for tasks/post_plate.json
import cadquery as cq

part = "all"
layout = "assembled"
BODIES = ["post"]


def build(name):
    body = cq.Workplane("XY").rect(40, 40).extrude(5).faces(">Z").workplane().circle(8).extrude(20)
    # The one edge where the post stands on the plate.
    body = body.edges(cq.NearestToPointSelector((8, 0, 5))).fillet(6)
    body = body.faces(">Z").workplane().hole(6)
    return body.faces("<Z").edges("%CIRCLE").chamfer(0.4)  # where the bore opens on the bed
