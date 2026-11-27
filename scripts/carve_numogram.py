"""Carve the master X/Z graph into three floor heights. Emits triangle soup for Blender."""

import json, subprocess, math
from shapely.geometry import Point, LineString, Polygon, box
from shapely.ops import unary_union
from shapely import constrained_delaunay_triangles

d = json.loads(
    subprocess.check_output(
        [
            "node",
            "--input-type=module",
            "-e",
            "import {ZONE_3D,GATES,CURRENTS,SYZYGIES} from './app_src/data/ciphers.js';console.log(JSON.stringify({ZONE_3D,GATES,CURRENTS,SYZYGIES}))",
        ]
    )
)


def p(z):
    v = d["ZONE_3D"][str(z)]
    return (v[0] * 0.39, -v[2] * 0.39)


marks = []
wells = []
arrows = []


def groove(a, b, bend=0, arrow=False):
    if a == b:
        marks.append(Point(a[0] + 0.18, a[1]).buffer(0.18).boundary.buffer(0.012))
        return
    m = ((a[0] + b[0]) / 2 + bend, (a[1] + b[1]) / 2)
    ln = LineString([a, m, b])
    marks.append(ln.buffer(0.015))
    if arrow:
        q = ln.interpolate(0.74, normalized=True)
        t = ln.interpolate(0.75, normalized=True)
        a = math.atan2(t.y - q.y, t.x - q.x)
        tri = [
            (q.x + 0.105 * math.cos(a + r), q.y + 0.105 * math.sin(a + r))
            for r in [0, 2.45, -2.45]
        ]
        marks.append(Polygon(tri))
        arrows.append(tri)


for z in range(10):
    wells.append(Point(p(z)).buffer(0.15, quad_segs=16))
for a, b in d["SYZYGIES"]:
    groove(p(a), p(b))
for g in d["GATES"]:
    groove(p(g["from"]), p(g["to"]), 0.21)
for c in d["CURRENTS"]:
    a, b = map(p, c["from"])
    groove(tuple((a[i] + b[i]) / 2 for i in range(2)), p(c["to"]), -0.14, True)
marks.append(Point(0, -0.6).buffer(4.48, quad_segs=64).boundary.buffer(0.028))
slab = box(-5, -8, 5, 7)
w = unary_union(wells)
ch = unary_union(marks).intersection(slab).difference(w)
result = {}
for name, shape in [
    ("stone", slab.difference(unary_union([w, ch]))),
    ("grooves", ch),
    ("wells", w),
]:
    result[name] = [
        [list(c) for c in t.exterior.coords[:3]]
        for t in constrained_delaunay_triangles(shape).geoms
    ]
result["arrows"] = arrows
print(json.dumps(result))
