"""Build the separately licensed Z-Anatomy derivative. Run via headless Blender."""

from pathlib import Path
import bpy, bmesh, math, random
from mathutils import Vector
from math import sin, cos

root = Path(__file__).resolve().parents[1]
raw = root / "blender_assets/anatomy"
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
random.seed(54)
with bpy.data.libraries.load(str(raw / "Z-Anatomy/Startup.blend")) as (src, dst):
    dst.collections = ["Skeletal system", "Muscular system"]
for col in dst.collections:
    scene.collection.children.link(col)
bpy.context.view_layer.update()


def included(o):
    return (
        o.type == "MESH"
        and ("." not in o.name or o.name.endswith((".l", ".r")))
        and len(o.data.vertices) > 15
    )


parts = []
for col in dst.collections:
    for o in col.all_objects:
        if not included(o):
            continue
        m = " ".join(s.name.lower() for s in o.material_slots)
        muscle = col.name == "Muscular system"
        if not any(
            k in m
            for k in (
                ["muscle", "tendon"] if muscle else ["bone", "tooth", "cartilage"]
            )
        ):
            continue
        pos = o.matrix_world.translation
        side = pos.x
        if muscle and (
            abs(side) < 0.10 and pos.z > 1.46 or side > 0.02 and 1.04 < pos.z < 1.37
        ):
            continue
        parts.append((o, muscle))
verts = []
faces = []
colors = []
for o, muscle in parts:
    mesh = o.data
    world = o.matrix_world
    name = o.name.lower()
    arm = abs(world.translation.x) > 0.185 or any(
        k in name
        for k in ("humerus", "brachii", "ulna", "radius", "carpal", "finger", "thumb")
    )
    arm = arm and world.translation.z > 0.56
    side = 1 if world.translation.x > 0 else -1
    reps = 3 if arm else 1
    for copy in range(reps):
        base = len(verts)
        for v in mesh.vertices:
            p = world @ v.co
            x, y, z = p
            if arm:
                a = [0.94, 0.13, 1.92][copy] * side
                dz = z - 1.41
                dx = x - 0.17 * side
                x = 0.17 * side + dx * cos(a) - dz * sin(a) * 1.38
                y -= 0.16 * max(0, 1.4 - z) + 0.05 * copy
                z = 1.41 + dx * sin(a) + dz * cos(a) * 1.23 + 0.07 * copy
            # Lattice-like sag across the pelvis and pronounced asymmetry at the clavicles.
            t = min(1, max(0, (z - 0.85) / 0.77))
            x -= 0.12 * t * t
            y -= 0.145 * t * t
            z -= 0.21 * max(0, -x) * t
            if z < 0.85:
                y += 0.16 * (0.85 - z)
                x += side * 0.09 * (0.85 - z)
            grain = (
                0.52
                + 0.18 * sin(135 * x + 23 * z + 8 * sin(41 * y))
                + 0.12 * sin(77 * y - 21 * z)
                + random.uniform(-0.06, 0.06)
            )
            c = (0.205, 0.093, 0.095) if muscle else (0.36, 0.32, 0.245)
            colors.append(tuple(k * grain for k in c) + (1,))
            verts.append((x, y, z))
        for f in mesh.polygons:
            faces.append(tuple(base + i for i in f.vertices))
for col in dst.collections:
    scene.collection.children.unlink(col)
m = bpy.data.meshes.new("Flayed study")
m.from_pydata(verts, [], faces)
m.update()
hi = bpy.data.objects.new("Study master", m)
scene.collection.objects.link(hi)
color = m.color_attributes.new(name="stain", type="FLOAT_COLOR", domain="POINT")
color.data.foreach_set("color", [k for c in colors for k in c])
mat = bpy.data.materials.new("Patinated fascia")
mat.use_nodes = True
b = mat.node_tree.nodes["Principled BSDF"]
b.inputs["Roughness"].default_value = 0.42
vc = mat.node_tree.nodes.new("ShaderNodeVertexColor")
vc.layer_name = "stain"
mat.node_tree.links.new(vc.outputs["Color"], b.inputs["Base Color"])
hi.data.materials.append(mat)
for poly in m.polygons:
    poly.use_smooth = True
lo = hi.copy()
lo.data = hi.data.copy()
scene.collection.objects.link(lo)
lo.name = "Anatomical suspension"
bpy.ops.object.select_all(action="DESELECT")
lo.select_set(True)
bpy.context.view_layer.objects.active = lo
dec = lo.modifiers.new("Silhouette reduction", "DECIMATE")
dec.ratio = min(1, 65000 / len(faces))
bpy.ops.object.modifier_apply(modifier=dec.name)
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(island_margin=0.002)
bpy.ops.object.mode_set(mode="OBJECT")
lo.data.materials[0] = mat.copy()
mat = lo.data.materials[0]
img = bpy.data.images.new("Muscle and bone tangent field", 2048, 2048)
img.colorspace_settings.name = "Non-Color"
nt = mat.node_tree
t = nt.nodes.new("ShaderNodeTexImage")
t.image = img
nt.nodes.active = t
hi.select_set(True)
scene.render.engine = "CYCLES"
scene.cycles.samples = 16
try:
    p = bpy.context.preferences.addons["cycles"].preferences
    p.compute_device_type = "METAL"
    p.refresh_devices()
    for d in p.devices:
        d.use = d.type == "METAL"
    scene.cycles.device = "GPU"
except TypeError:
    pass
bpy.ops.object.bake(
    type="NORMAL",
    normal_space="TANGENT",
    use_selected_to_active=True,
    cage_extrusion=0.003,
    max_ray_distance=0.009,
    margin=4,
)
img.filepath_raw = str(raw / "anatomy-normal.png")
img.file_format = "PNG"
img.save()
normal = nt.nodes.new("ShaderNodeNormalMap")
nt.links.new(t.outputs[0], normal.inputs[1])
nt.links.new(normal.outputs[0], nt.nodes["Principled BSDF"].inputs["Normal"])
hi.select_set(False)
print(
    "ANATOMY",
    len(parts),
    "parts",
    len(faces),
    "source faces",
    sum(len(f.vertices) - 2 for f in lo.data.polygons),
    "export triangles",
    flush=True,
)
bpy.ops.export_scene.gltf(
    filepath=str(root / "public/models/suspension.glb"),
    use_selection=True,
    export_image_format="WEBP",
    export_image_quality=92,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6,
)
