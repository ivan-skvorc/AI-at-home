# Reference for tasks/hose_adapter.json
import cadquery as cq

part = "all"
layout = "assembled"
BODIES = ["adapter"]


def build(name):
    body = cq.Workplane("XY").rect(40, 40).extrude(16)
    body = body.union(cq.Workplane("XY", origin=(0, 0, 16)).rect(40, 40).workplane(offset=12).circle(12).loft())
    body = body.union(cq.Workplane("XY", origin=(0, 0, 28)).circle(12).extrude(16))
    body = body.faces(">Z").workplane().hole(16)
    return body.faces("<Z").edges("%CIRCLE").chamfer(0.4)  # where the bore opens on the bed
