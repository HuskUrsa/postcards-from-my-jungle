"""Run from repo root: Blender -b --python scripts/build_ward_blender.py. Units: metres."""

import bpy, bmesh, math, random, json, subprocess, sys
from pathlib import Path
from mathutils import Vector, Matrix
from math import sin, cos, pi

root = Path(__file__).resolve().parents[1]
raw = root / "blender_assets"
out = root / "public"
ph = raw / "polyhaven"
random.seed(54)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 256
scene.cycles.max_bounces = 6
scene.cycles.diffuse_bounces = 4
try:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.refresh_devices()
    for d in prefs.devices:
        d.use = d.type == "METAL"
    scene.cycles.device = "GPU"
except TypeError:
    pass
world = bpy.data.worlds.new("Subterranean bounce")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.16, 0.13, 0.11, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 0.07


def mat(name, col, rough=0.6, metal=0, glow=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    for k, v in [
        ("Base Color", (*col, 1)),
        ("Roughness", rough),
        ("Metallic", metal),
        ("Emission Color", (*col, 1)),
        ("Emission Strength", glow),
    ]:
        b.inputs[k].default_value = v
    return m


surfaces = {}
for name, rough in [
    ("plaster_stone_wall_02", 0.68),
    ("medieval_blocks_03", 0.62),
    ("cobblestone_floor_08", 0.36),
    ("rusty_metal_03", 0.57),
]:
    m = mat(name, (0.4, 0.4, 0.4), rough)
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(str(ph / name / "Diffuse.jpg"))
    uv = nt.nodes.new("ShaderNodeUVMap")
    uv.uv_map = "UVMap"
    nt.links.new(uv.outputs[0], tex.inputs[0])
    nt.links.new(tex.outputs[0], b.inputs["Base Color"])
    surfaces[name] = m
    mul = nt.nodes.new("ShaderNodeMixRGB")
    mul.blend_type = "MULTIPLY"
    mul.inputs[0].default_value = 1
    mul.inputs[2].default_value = (0.29, 0.34, 0.31, 1)
    nt.links.new(tex.outputs[0], mul.inputs[1])
    nt.links.new(mul.outputs[0], b.inputs["Base Color"])
    n = nt.nodes.new("ShaderNodeTexImage")
    n.image = bpy.data.images.load(str(ph / name / "nor_gl.jpg"))
    n.image.colorspace_settings.name = "Non-Color"
    nt.links.new(uv.outputs[0], n.inputs[0])
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nm.inputs[0].default_value = 0.43
    nt.links.new(n.outputs[0], nm.inputs[1])
    nt.links.new(nm.outputs[0], b.inputs["Normal"])
wall, brick, floor, rust = surfaces.values()
iron = mat("Oiled wire", (0.043, 0.032, 0.028), 0.31, 0.72)
gold = mat("Sooted gilt", (0.19, 0.105, 0.035), 0.34, 0.70)
bone = mat("Ash and tallow", (0.28, 0.19, 0.125), 0.49, 0.14)
sinew = mat("Ligament", (0.114, 0.040, 0.039), 0.32, 0.23)
wax = mat("Spent wax", (0.50, 0.38, 0.21), 0.5)
fire = mat("Wick", (1, 0.39, 0.085), 0.45, 0, 10)
phosphor = mat("Phosphor", (0.32, 0.78, 0.44), 0.32, 0, 3)
batches = {}
colliders = []


def poly(group, m, verts, faces, uv=None):
    key = (group, m)
    v, f, t = batches.setdefault(key, ([], [], []))
    start = len(v)
    v.extend(verts)
    for face in faces:
        f.append(tuple(start + i for i in face))
        pts = [Vector(verts[i]) for i in face]
        if uv:
            t.append(uv)
        else:
            n = (pts[1] - pts[0]).cross(pts[2] - pts[0])
            a = max(range(3), key=lambda j: abs(n[j]))
            axes = [j for j in range(3) if j != a]
            t.append([(p[axes[0]] * 0.74, p[axes[1]] * 0.74) for p in pts])


def box(g, m, center, size):
    x, y, z = center
    a, b, c = [k / 2 for k in size]
    vs = [
        (x + i * a, y + j * b, z + k * c)
        for i, j, k in [
            (-1, -1, -1),
            (1, -1, -1),
            (1, 1, -1),
            (-1, 1, -1),
            (-1, -1, 1),
            (1, -1, 1),
            (1, 1, 1),
            (-1, 1, 1),
        ]
    ]
    poly(
        g,
        m,
        vs,
        [
            (3, 2, 1, 0),
            (4, 5, 6, 7),
            (0, 1, 5, 4),
            (1, 2, 6, 5),
            (2, 3, 7, 6),
            (3, 0, 4, 7),
        ],
    )


def tube(g, m, points, r, n=8):
    pts = list(map(Vector, points))
    vs = []
    fs = []
    guide = Vector((0, 0, 1))
    for j, p in enumerate(pts):
        d = (pts[min(j + 1, len(pts) - 1)] - pts[max(0, j - 1)]).normalized()
        if j == 0 and abs(d.z) > 0.85:
            guide = Vector((0, 1, 0))
        u = d.cross(guide).normalized()
        guide = u.cross(d).normalized()
        rad = r[j] if isinstance(r, list) else r
        for i in range(n):
            vs.append(
                tuple(p + rad * (u * cos(2 * pi * i / n) + guide * sin(2 * pi * i / n)))
            )
        if j:
            for i in range(n):
                a = (j - 1) * n + i
                b = (j - 1) * n + (i + 1) % n
                fs.append((a, a + n, b + n, b))
    fs.extend([tuple(range(n)), tuple(reversed(range(len(vs) - n, len(vs))))])
    poly(g, m, vs, fs)


def ring(g, m, x, y, z, r, axis, th):
    pts = []
    for i in range(49):
        a = 2 * pi * i / 48
        pts.append(
            (
                x + r * cos(a),
                y + (r * sin(a) if axis == "z" else 0),
                z + (r * sin(a) if axis == "y" else 0),
            )
        )
    tube(g, m, pts, th)


def light(name, p, energy, color, r):
    data = bpy.data.lights.new(name, "POINT")
    data.energy = energy
    data.color = color
    data.shadow_soft_size = r
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = p


# Inner barrel continuous with its piers. UV0 runs along the curvature.
for g, w, y1, y2, spring, rise in [
    ("ward", 5, -8, 7, 2.4, 2.35),
    ("passage", 1.78, 7, 18, 1.9, 1.05),
]:
    if g == "ward":
        carved = json.loads(
            subprocess.check_output(
                [
                    str(root / ".venv/bin/python"),
                    str(root / "scripts/carve_numogram.py"),
                ],
                cwd=root,
            )
        )
        for kind, z, material in [
            ("stone", 0, floor),
            ("wells", -0.033, iron),
            ("grooves", -0.008, iron),
            ("arrows", -0.006, gold),
        ]:
            for pts in carved[kind]:
                if (pts[1][0] - pts[0][0]) * (pts[2][1] - pts[0][1]) < (
                    pts[2][0] - pts[0][0]
                ) * (pts[1][1] - pts[0][1]):
                    pts = pts[::-1]
                poly(
                    g if kind == "stone" else "Incisions",
                    material,
                    [(x, y, z) for x, y in pts],
                    [(0, 1, 2)],
                )
    else:
        poly(
            g, floor, [(-w, y1, 0), (w, y1, 0), (w, y2, 0), (-w, y2, 0)], [(0, 1, 2, 3)]
        )
    for s in [-1, 1]:
        box(
            g, wall, (s * (w + 0.10), (y1 + y2) / 2, spring / 2), (0.2, y2 - y1, spring)
        )
    for i in range(28):
        a = pi * i / 28
        b = pi * (i + 1) / 28
        poly(
            g,
            brick,
            [
                (w * cos(a), y1, spring + rise * sin(a)),
                (w * cos(a), y2, spring + rise * sin(a)),
                (w * cos(b), y2, spring + rise * sin(b)),
                (w * cos(b), y1, spring + rise * sin(b)),
            ],
            [(3, 2, 1, 0)],
            [(a * w, y1), (a * w, y2), (b * w, y2), (b * w, y1)],
        )
    for y in [-6, -1, 4, 6.9] if g == "ward" else [8, 10.9, 14.1, 17.8]:
        for s in [-1, 1]:
            box("ribs", brick, (s * (w - 0.16), y, spring / 2), (0.36, 0.55, spring))
            for z, h, dx in [
                (0.16, 0.32, 0.57),
                (0.36, 0.11, 0.51),
                (spring - 0.13, 0.21, 0.57),
                (spring + 0.02, 0.08, 0.63),
            ]:
                box("ribs", gold, (s * (w - 0.18), y, z), (dx, 0.62, h))
        for i in range(25):
            a = pi * i / 25 + 0.003
            b = pi * (i + 1) / 25 - 0.003
            verts = [
                ((w - d) * cos(t), y + back, spring + (rise - d) * sin(t))
                for back in [-0.23, 0.23]
                for d, t in [(0, a), (0, b), (0.25, b), (0.25, a)]
            ]
            poly(
                "ribs",
                brick,
                verts,
                [(0, 1, 2, 3), (7, 6, 5, 4), (1, 5, 6, 2), (3, 7, 4, 0), (2, 6, 7, 3)],
            )
        for offset in [-0.29, 0.29]:
            tube(
                "fillets",
                gold,
                [
                    (
                        (w - 0.19) * cos(pi * i / 48),
                        y + offset,
                        spring + (rise - 0.19) * sin(pi * i / 48),
                    )
                    for i in range(49)
                ],
                0.035,
            )
    for x in [-w + 0.23, -w + 0.46, w - 0.16]:
        h = spring - 0.24 + random.uniform(-0.17, 0.15)
        tube("conduit", rust, [(x, y1, h), (x, y2, h)], 0.058)
        for j in range(int(y2 - y1)):
            tube("collars", iron, [(x, y1 + j, h), (x, y1 + j + 0.08, h)], 0.073)
box("ward", wall, (0, -8.1, 2.25), (10, 0.2, 4.5))
box("passage", wall, (0, 18.1, 1.5), (3.6, 0.2, 3))
for x in [-3.39, 3.39]:
    box("ward", wall, (x, 7.1, 2.25), (3.22, 0.2, 4.5))
box("ward", wall, (0, 7.1, 3.82), (3.6, 0.2, 1.8))
# Wire lattice: two continuous runs torn free near the inspection pocket.
for x, y, w, h in [
    (-2.9, 0.4, 3.6, 2.5),
    (2.61, 2.5, 2.85, 2.6),
    (-4.2, 4.6, 2.3, 2.1),
]:
    for side in [0, w]:
        tube(
            "fence",
            rust,
            [
                (x + side * 0.43, y + side * 0.90, 0),
                (x + side * 0.43, y + side * 0.90, h + 0.08),
            ],
            0.035,
        )
    for sign in [-1, 1]:
        for k in range(-35, 55):
            pts = []
            for j in range(37):
                u = w * j / 36
                z = k * 0.24 + sign * u * 1.42
                if 0.06 < z < h and not (u < 0.65 and z > h - 0.48):
                    pts.append(
                        (
                            x
                            + 0.43 * u
                            + 0.082 * sin(pi * u / w) * sin(2 * z)
                            + 0.008 * sign,
                            y + 0.9 * u,
                            z,
                        )
                    )
            if len(pts) > 1:
                tube("fence", iron, pts, 0.008, 4)
# Spinal column, bifurcating ribs, doubled arms, braces, prayer wires.
for x, y, h, lean in [
    (-0.55, 2.8, 2.8, -0.13),
    (3.57, 4.95, 2.15, 0.21),
    (-1.06, 13.6, 1.83, -0.23),
]:
    for k in range(9):
        az = k * 0.78
        tap = (x + 0.62 * cos(az), y + 0.26 * sin(az), h * (0.58 + 0.043 * k))
        tube(
            "suspension",
            iron,
            [
                tap,
                (tap[0] + 0.23 * cos(az), y - 0.13, h + 0.3),
                (x + 1.4 * cos(az), y + 0.45, 3.82),
            ],
            0.013,
        )
    for k in range(6):
        tube(
            "ligatures",
            sinew,
            [
                (
                    x + (0.15 + 0.026 * k) * cos(i * 0.12),
                    y - 0.13 + 0.19 * sin(i * 0.12),
                    h * 0.32 + 0.011 * i + 0.045 * k,
                )
                for i in range(87)
            ],
            0.016,
        )
    ring("aureole", gold, x, y + 0.19, h * 0.93, 0.50, "y", 0.020)


# Dead leaves, floor junctions, numbered stencil follows the master transform.
def stencil():
    js = "import {ZONE_3D,GATES,CURRENTS,SYZYGIES} from './app_src/data/ciphers.js';console.log(JSON.stringify({ZONE_3D,GATES,CURRENTS,SYZYGIES}))"
    return json.loads(
        subprocess.check_output(["node", "--input-type=module", "-e", js], cwd=root)
    )


net = stencil()


def well(n):
    v = net["ZONE_3D"][str(n)]
    return (v[0] * 0.39, -v[2] * 0.39, 0.016)


for n in range(10):
    p = well(n)
    ring("brass sockets", gold, *p, 0.16, "z", 0.026)
    tube("ash wells", iron, [(p[0], p[1], -0.042), (p[0], p[1], -0.029)], 0.14, 20)
    bpy.ops.object.text_add(location=(p[0] - 0.06, p[1] - 0.07, 0.031))
    ob = bpy.context.object
    ob.data.body = str(n)
    ob.data.size = 0.22
    ob.data.materials.append(wax)
    bpy.ops.object.convert(target="MESH")
for i in range(270):
    x = random.uniform(-4.9, 4.9)
    y = random.uniform(-7.8, 6.8)
    a = random.random() * 6.28
    s = random.uniform(0.045, 0.12)
    poly(
        "leaf litter",
        rust,
        [
            (
                x + u * cos(a) * s - v * sin(a) * s,
                y + u * sin(a) * s + v * cos(a) * s,
                0.012 + z * s,
            )
            for u, v, z in [
                (-1, 0, 0.1),
                (-0.1, 0.4, 0),
                (0.9, 0, 0.35),
                (0.2, -0.33, 0),
                (0, 0, 0.14),
            ]
        ],
        [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)],
    )


def practical(x, y, h):
    tube(
        "candelabra",
        iron,
        [(x, y, 0), (x, y, 0.15), (x, y, h - 0.22)],
        [0.18, 0.071, 0.036],
    )
    for j, dx in enumerate([-0.25, 0, 0.25]):
        z = h - (0.12 if dx else 0)
        tube(
            "candelabra",
            gold,
            [(x, y, h - 0.34), (x + dx * 0.9, y, h - 0.27), (x + dx, y, z - 0.14)],
            0.022,
        )
        tube(
            "wax",
            wax,
            [(x + dx, y, z - 0.16), (x + dx, y, z - 0.04), (x + dx, y, z)],
            [0.035, 0.032, 0.029],
            14,
        )
        for k in range(7):
            a = k * 0.89
            drip = random.uniform(0.041, 0.125)
            wx = x + dx + 0.028 * cos(a)
            wy = y + 0.028 * sin(a)
            tube(
                "Wax runs",
                wax,
                [
                    (wx, wy, z - 0.004),
                    (wx + 0.004 * cos(a), wy, z - drip * 0.68),
                    (wx, wy, z - drip),
                ],
                [0.006, 0.004, 0.007],
                6,
            )
        tube(
            "flames",
            fire,
            [
                (x + dx, y, z),
                (x + dx, y, z + 0.017),
                (x + dx + 0.002, y, z + 0.031),
                (x + dx + 0.009, y, z + 0.055),
            ],
            [0.003, 0.009, 0.006, 0.0004],
            9,
        )
    light("Candle 1850K", (x, y - 0.04, h + 0.10), 17, (1, 0.32, 0.08), 0.09)


for p in [
    (-2, 1.8, 1.15),
    (1.4, 3.5, 1.38),
    (-3.5, -3.5, 0.94),
    (2.4, -2.4, 0.88),
    (0.9, 10.9, 1.31),
    (-1.3, 16, 0.92),
]:
    practical(*p)
for x, y, z in [
    (4.66, 0.1, 2.1),
    (-4.67, 4.6, 2.25),
    (1.55, 12, 2.0),
    (-4.65, -5, 2.15),
]:
    light("Caged tungsten 2350K", (x * 0.93, y - 0.13, z), 114, (1, 0.47, 0.17), 0.21)
    tube("bulbs", fire, [(x, y, z - 0.09), (x, y, z + 0.09)], 0.047)
light("Green CRT spill", (0.67, 10.75, 0.53), 42, (0.30, 1, 0.57), 0.36)
for x, y in [(4.78, -2.5), (-4.76, 2.9), (-1.67, 11.4)]:
    for j in range(3):
        box("breaker bank", rust, (x, y + j * 0.38, 1.54), (0.19, 0.34, 0.53))
        tube(
            "breaker conduit",
            iron,
            [
                (x, y + j * 0.38, 1.4),
                (x, y + j * 0.38, 0.45),
                (x, y + j * 0.38 + 0.18, 0.35),
                (x, y + 2, 0.35),
            ],
            0.019,
        )


# Ensure imported meshes use the scan's UV and PBR textures. Reuse source data across instances.
def import_scan(name, placements):
    file = raw / "skull.glb" if name == "skull" else ph / name / "source.gltf"
    before = set(scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(file))
    meshes = [o for o in set(scene.objects) - before if o.type == "MESH"]
    if name == "skull":
        meshes = [o for o in meshes if max(o.dimensions) > 0]
    for ob in meshes:
        ob.data.transform(ob.matrix_world)
        ob.parent = None
        ob.matrix_world = Matrix.Identity(4)
    if not meshes:
        return
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    ob = bpy.context.object
    ob.name = name
    pts = [v.co for v in ob.data.vertices]
    lo = Vector([min(p[i] for p in pts) for i in range(3)])
    hi = Vector([max(p[i] for p in pts) for i in range(3)])
    center = (hi + lo) * 0.5
    center.z = lo.z
    for v in ob.data.vertices:
        v.co = (v.co - center) / max(0.001, hi.z - lo.z)
        if name in ("gothic_statue", "marble_bust_01"):
            t = v.co.z
            v.co.x += 0.17 * t * t + 0.043 * sin(7 * t)
            v.co.y -= 0.13 * t * t
            v.co.x *= 1 - 0.23 * t
    if name == "skull":
        ob.data.materials.clear()
        ob.data.materials.append(bone)
    for i, (x, y, z, h, angle) in enumerate(placements):
        obj = ob if i == 0 else ob.copy()
        if i:
            scene.collection.objects.link(obj)
        obj.location = (x, y, z)
        obj.scale = (h, h, h)
        obj.rotation_euler = (0, 0, angle)


import_scan(
    "gothic_statue", [(-3.46, 2.68, 0, 2.57, 0.33), (3.54, 5.31, 0, 2.78, -0.54)]
)
import_scan("marble_bust_01", [(-4.04, 5.21, 0.82, 0.91, -0.42)])
import_scan("bull_head", [(0.08, 2.83, 2.91, 0.56, 0.14)])
import_scan("wheelchair_01", [(-0.49, 9.58, 0, 1.22, -0.75)])
import_scan("television_02", [(3.72, -4.1, 0.03, 0.53, -1.22)])
import_scan(
    "ornate_mirror_01", [(-3.58, 6.82, 0.67, 2.64, 0), (3.42, 6.8, 0.5, 2.9, 0)]
)
import_scan(
    "industrial_caged_sconce",
    [
        (4.68, 0.1, 1.85, 0.53, -pi / 2),
        (-4.68, 4.6, 2, 0.53, pi / 2),
        (1.55, 12, 1.75, 0.49, -pi / 2),
    ],
)


# Suspended scaled anatomies, site scan fragments and confined practical lights.
def install_scan(name, placements, source=None):
    before = set(scene.objects)
    bpy.ops.import_scene.gltf(
        filepath=str(source or raw / "built_scans" / (name + ".glb"))
    )
    objs = [o for o in set(scene.objects) - before if o.type == "MESH"]
    for o in objs:
        o.name = name
        for i, (x, y, z, h, a) in enumerate(placements):
            ob = o if not i else o.copy()
            if i:
                scene.collection.objects.link(ob)
            ob.location = (x, y, z)
            ob.scale = (h, h, h)
            ob.rotation_euler.z = a
            if name == "body":
                ob["separate_anatomy"] = True
            if name in ["dungeon_cage", "horned_infernal_duke"]:
                for mat_slot in ob.material_slots:
                    bs = mat_slot.material.node_tree.nodes.get("Principled BSDF")
                    if bs:
                        bs.inputs["Metallic"].default_value = 0.46
                        bs.inputs["Roughness"].default_value = 0.43


install_scan(
    "crypt masonry", [(0, 0, -0.03, 1, 0)], raw / "built_scans/st_pancras_crypt.glb"
)
install_scan("skull", [(-3.49, 2.44, 0.59, 0.25, 0.18)])
install_scan(
    "dry_quiver_leaf", [(-1.75, 0.49, 0.014, 0.093, 0.3), (1.35, 4, 0.014, 0.11, 1.1)]
)
install_scan(
    "male_ecorche", [(-2.2, 0.93, 0.23, 2.34, -0.54), (-1.04, 13.64, 0, 1.93, -0.25)]
)
install_scan(
    "electrical_boxes", [(-4.0, 1.72, 0.31, 1.42, 0), (1.54, 9.18, 0.39, 1.34, pi)]
)
install_scan(
    "medieval_candelabra",
    [
        (-2.42, 1.91, 0, 1.62, 0.25),
        (1.95, 4, 0, 1.9, 1.03),
        (-1.2, 14.2, 0, 1.53, 0.65),
    ],
)
install_scan("hospital_bed", [(3.41, 1.64, 0.015, 1.34, 0.13)])
install_scan("horned_infernal_duke", [(3.5, 4.97, 0.15, 2.86, -0.55)])
install_scan("old_gate", [(-3.65, 6.62, 0, 3.1, 0), (4.17, -2.64, 0, 2.84, -pi / 2)])
install_scan(
    "ornament",
    [
        (-3.73, 6.37, 2.59, 0.78, 0),
        (3.31, 6.46, 2.63, 0.78, 0),
        (-3.93, -2.6, 1.93, 0.77, pi / 2),
    ],
)
install_scan(
    "dungeon_cage", [(-2.06, 1.46, 0.39, 2.48, 0.16), (2.62, 4.9, 1.03, 1.79, -0.35)]
)
install_scan("trinitron", [(0.74, 11.4, 0.06, 0.76, -0.16)])
install_scan("body", [(-0.38, 2.84, 0.31, 1.56, -0.27)], out / "models/suspension.glb")
# These conductors hang across the volumetric near cheek, above the player's path.
for k in range(4):
    tube(
        "Torn mesh ties",
        iron,
        [
            (-3.12, 0.36 + k * 0.04, 3.19),
            (-2.22, -0.72, 2.23 + k * 0.08),
            (-1.94, -1.13, 1.53 + k * 0.052),
            (-1.77, -1.39, 0.99 + k * 0.05),
        ],
        0.011 if k else 0.018,
        6,
    )
for j in range(9):
    x = -4 + j * 1.0
    y = -1.07 + 0.37 * j
    tube(
        "Roof feeds",
        rust,
        [
            (-4.67, y, 2.28),
            (x - 0.35, y + 0.28, 3.19),
            (x + 0.22, y + 1.01, 3.73),
            (3.8, y + 1.81, 2.63),
        ],
        0.024 + (j % 3) * 0.012,
    )
for j in range(13):
    y = -6.3 + j * 0.8
    tube("Water mains", rust, [(-4.1, y, 2.28), (-4.1, y + 0.69, 2.28)], 0.109)
    tube("Flange", iron, [(-4.1, y + 0.67, 2.28), (-4.1, y + 0.76, 2.28)], 0.149)
    for k in range(6):
        a = k * pi / 3
        tube(
            "Flange nuts",
            gold,
            [
                (-4.1 + 0.127 * cos(a), y + 0.65, 2.28 + 0.127 * sin(a)),
                (-4.1 + 0.127 * cos(a), y + 0.78, 2.28 + 0.127 * sin(a)),
            ],
            0.013,
            6,
        )
# Curved CRT phosphor insert, recessed in its riveted steel shroud.
crt = mat("PVM phosphor", (0.075, 0.38, 0.215), 0.28, 0.1, 2.3)
for j in range(12):
    for k in range(8):

        def screen(i, l):
            u = i / 12 - 0.5
            v = l / 8 - 0.5
            return (
                0.74 + u * 0.75,
                10.983 - 0.044 * (1 - 4 * u * u) * (1 - 4 * v * v),
                0.49 + v * 0.54,
            )

        poly(
            "PVM glass",
            crt,
            [screen(j, k), screen(j + 1, k), screen(j + 1, k + 1), screen(j, k + 1)],
            [(0, 1, 2, 3)],
        )
for j in range(17):
    box("PVM vents", iron, (0.4 + j * 0.043, 10.963, 0.166), (0.022, 0.014, 0.039))
for (g, m), (vs, fs, uvs) in batches.items():
    mesh = bpy.data.meshes.new(g)
    mesh.from_pydata(vs, [], fs)
    mesh.update()
    obj = bpy.data.objects.new(g, mesh)
    scene.collection.objects.link(obj)
    mesh.materials.append(m)
    uv = mesh.uv_layers.new(name="UVMap")
    for face, coords in zip(mesh.polygons, uvs):
        for idx, co in zip(face.loop_indices, coords):
            uv.data[idx].uv = co
# Weld recessed floor tessellation before UV packing.
for o in scene.objects:
    if o.type == "MESH" and o.name.split(".")[0] == "ward":
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.000001)
        bm.to_mesh(o.data)
        bm.free()
# Single continuous atlas per room. Isolate receiver materials so bake targets cannot cross.
receivers = []
for g in ("ward", "passage"):
    obs = [o for o in scene.objects if o.type == "MESH" and o.name.split(".")[0] == g]
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.join()
    obj = bpy.context.object
    obj.name = "Atlas_" + g
    for slot in obj.material_slots:
        slot.material = slot.material.copy()
    uv = obj.data.uv_layers.new(name="UV1")
    obj.data.uv_layers.active = uv
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(island_margin=0.017)
    bpy.ops.object.mode_set(mode="OBJECT")
    receivers.append(obj)


def select(ob):
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def export():
    bpy.ops.object.select_all(action="DESELECT")
    for o in scene.objects:
        if o.type == "MESH" and not o.get("separate_anatomy"):
            o.select_set(True)
    # Surface maps loaded separately as WebP. Preserve mesh UV sets in the GLB.
    for m in bpy.data.materials:
        if m.name.split(".")[0] in surfaces:
            nt = m.node_tree
            for node in list(nt.nodes):
                if node.type == "TEX_IMAGE":
                    nt.nodes.remove(node)
    bpy.ops.export_scene.gltf(
        filepath=str(out / "models/ward.glb"),
        use_selection=True,
        export_texcoords=True,
        export_image_format="WEBP",
        export_image_quality=85,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_yup=True,
        export_extras=True,
    )


for o in scene.objects:
    if o.type == "MESH" and o.data.uv_layers:
        o.data.uv_layers.active_index = 0
bpy.ops.wm.save_as_mainfile(filepath=str(raw / "ward.blend"))
for ob in receivers:
    select(ob)
    ob.data.uv_layers.active_index = 1
    img = bpy.data.images.new(ob.name, 2048, 2048, float_buffer=True, alpha=False)
    for slot in ob.material_slots:
        nt = slot.material.node_tree
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = img
        nt.nodes.active = t
    print("BAKE", ob.name, flush=True)
    bpy.ops.object.bake(
        type="DIFFUSE", pass_filter={"INDIRECT"}, margin=16, uv_layer="UV1"
    )
    img.filepath_raw = str(out / "textures" / f"{ob.name}.exr")
    img.file_format = "OPEN_EXR"
    scene.render.image_settings.file_format = "OPEN_EXR"
    scene.render.image_settings.color_depth = "16"
    img.save_render(img.filepath_raw, scene=scene)
    ob.data.uv_layers.active_index = 0
# Matched camera plate for lighting review.
cam_data = bpy.data.cameras.new("inspection")
camera = bpy.data.objects.new("inspection", cam_data)
scene.collection.objects.link(camera)
camera.location = (0.92, -4.46, 1.52)
camera.rotation_euler = (
    (Vector((-0.84, 2.4, 1.34)) - camera.location).to_track_quat("-Z", "Y").to_euler()
)
cam_data.lens = 19.4856
scene.camera = camera
light("Held torch 4100K", (1.35, -5.35, 1.5), 34, (1, 0.83, 0.69), 0.18)
scene.cycles.samples = 48
scene.render.resolution_x = 960
scene.render.resolution_y = 600
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.filepath = str(raw / "cycles-ward.png")
bpy.ops.render.render(write_still=True)
print(
    "WARD_TRIANGLES",
    sum(
        len(o.data.loop_triangles) or sum(len(f.vertices) - 2 for f in o.data.polygons)
        for o in scene.objects
        if o.type == "MESH"
    ),
    flush=True,
)
export()
