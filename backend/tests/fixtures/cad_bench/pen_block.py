# Reference for tasks/pen_block.json
import cadquery as cq

part = "all"
layout = "assembled"
BODIES = ["block"]

r = 8  # the upright edges and the edges round the top


def build(name):
    block = cq.Workplane("XY").box(60, 40, 30, centered=False)
    block = block.edges("|Z or >Z").fillet(r)
    return block.faces(">Z").workplane(origin=(0, 0)).pushPoints([(16, 20), (30, 20), (44, 20)]).hole(12, 24)
