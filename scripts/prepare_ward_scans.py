"""Extract and deform the seven licensed scans; bake each source against its reduced mesh."""

import bpy, bmesh, math, numpy as np
from pathlib import Path
from mathutils import Vector, Matrix

root = Path(__file__).resolve().parents[1]
raw = root / "blender_assets"
src = raw / "sketchfab"
out = raw / "built_scans"
out.mkdir(exist_ok=True)


def prepare(name, budget, size):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 8
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.refresh_devices()
    for d in prefs.devices:
        d.use = d.type == "METAL"
    scene.cycles.device = "GPU"
    source = src / (name + ".glb")
    if name == "skull":
        source = raw / "skull.glb"
    if name == "dry_quiver_leaf":
        source = raw / "polyhaven/dry_quiver_leaf/source.gltf"
    bpy.ops.import_scene.gltf(filepath=str(source))
    obs = [o for o in scene.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs:
        world = o.matrix_world.copy()
        if o.data.users > 1:
            o.data = o.data.copy()
        o.data.transform(world)
        o.parent = None
        o.matrix_world = Matrix.Identity(4)
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.join()
    hi = obs[0]
    hi.name = name + "_master"
    if name == "st_pancras_crypt":
        bm = bmesh.new()
        bm.from_mesh(hi.data)
        kill = [
            v
            for v in bm.verts
            if not (
                -7.8 < v.co.x < 7.0
                and -8.21 < v.co.y < -3.55
                and v.co.z > 1.34
                and (v.co.y < -7.60 or v.co.y > -4.46)
            )
        ]
        bmesh.ops.delete(bm, geom=kill, context="VERTS")
        for v in bm.verts:
            x, y, z = v.co
            v.co = ((y + 5.98) * 2.03, -x, (z - 1.1) * 1.09)
        bm.to_mesh(hi.data)
        bm.free()
    else:
        points = np.empty(3 * len(hi.data.vertices), np.float32)
        hi.data.vertices.foreach_get("co", points)
        p = points.reshape(-1, 3)
        lo = p.min(0)
        hh = p.max(0)
        center = (lo + hh) * 0.5
        center[2] = lo[2]
        p = (p - center) / (hh[2] - lo[2])
        x, y, z = p.T.copy()
        if name == "male_ecorche":
            k = np.clip((z - 0.47) * 2.1, 0, 1)
            p[:, 0] = x * np.cos(0.42 * k) - y * np.sin(0.42 * k) - 0.12 * k * k
            p[:, 1] = x * np.sin(0.42 * k) + y * np.cos(0.42 * k) - 0.12 * k * k
            p[:, 2] -= 0.22 * np.maximum(-x, 0) * k
            p[:, 0] += np.sign(x) * np.maximum(np.abs(x) - 0.115, 0) * 1.1
        if name == "horned_infernal_duke":
            p[:, 0] = x * (1 + 0.35 * z) + 0.08 * z * z
            p[:, 1] = y - 0.14 * z * z
        if name == "christusfigur":
            p[:, 1] = y + 0.11 * np.sin(4 * z)
            p[:, 0] = x * (0.93 + 0.38 * z)
        hi.data.vertices.foreach_set("co", np.ascontiguousarray(p).ravel())
    if name == "male_ecorche":
        arm = bpy.data.armatures.new("Bound ecorche")
        rig = bpy.data.objects.new("Pelvis and thorax", arm)
        scene.collection.objects.link(rig)
        bpy.context.view_layer.objects.active = rig
        bpy.ops.object.mode_set(mode="EDIT")
        pelvis = arm.edit_bones.new("Pelvis")
        pelvis.head = (0, 0, 0.33)
        pelvis.tail = (0, 0, 0.5)
        torso = arm.edit_bones.new("Thorax")
        torso.head = pelvis.tail
        torso.tail = (0, 0, 0.87)
        torso.parent = pelvis
        bpy.ops.object.mode_set(mode="OBJECT")
        height = p[:, 2]
        weights = (np.clip((height - 0.44) / 0.24, 0, 1) * 24).astype(int)
        top = hi.vertex_groups.new(name="Thorax")
        base = hi.vertex_groups.new(name="Pelvis")
        for step in range(25):
            ids = np.flatnonzero(weights == step).tolist()
            if ids:
                top.add(ids, step / 24, "REPLACE")
                base.add(ids, 1 - step / 24, "REPLACE")
        bone = rig.pose.bones["Thorax"]
        bone.rotation_mode = "XYZ"
        bone.rotation_euler = (0.20, 0.29, -0.14)
        bpy.context.view_layer.objects.active = hi
        mod = hi.modifiers.new("Slumped thorax", "ARMATURE")
        mod.object = rig
        bpy.ops.object.modifier_apply(modifier=mod.name)
        data = bpy.data.lattices.new("Pressure grid")
        data.points_u = 4
        data.points_v = 4
        data.points_w = 6
        cage = bpy.data.objects.new("Cable pressure", data)
        scene.collection.objects.link(cage)
        cage.location = (0, 0, 0.5)
        cage.scale = (0.67, 0.38, 1.12)
        for point in data.points:
            x, y, z = point.co_deform
            weight = max(0, z + 0.1) * max(0, -x + 0.1)
            point.co_deform.z -= 0.24 * weight
            point.co_deform.y -= 0.29 * weight
        mod = hi.modifiers.new("Wire load", "LATTICE")
        mod.object = cage
        bpy.ops.object.modifier_apply(modifier=mod.name)
        mod = hi.modifiers.new("Pressure smoothing", "CORRECTIVE_SMOOTH")
        mod.factor = 0.25
        mod.iterations = 3
        bpy.ops.object.modifier_apply(modifier=mod.name)
    # Preserve source colour through emission bake even on unlit scan materials.
    for m in set(hi.data.materials):
        if not m:
            continue
        nt = m.node_tree
        if not nt:
            continue
        bs = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
        em = nt.nodes.new("ShaderNodeEmission")
        em.inputs[0].default_value = (0.23, 0.18, 0.14, 1)
        if bs:
            base = bs.inputs["Base Color"]
            if base.links:
                nt.links.new(base.links[0].from_socket, em.inputs[0])
            else:
                em.inputs[0].default_value = base.default_value
        else:
            it = next((n for n in nt.nodes if n.type == "TEX_IMAGE"), None)
            if it:
                nt.links.new(it.outputs[0], em.inputs[0])
        nt.links.new(
            em.outputs[0],
            next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL").inputs["Surface"],
        )
    lo = hi.copy()
    lo.data = hi.data.copy()
    scene.collection.objects.link(lo)
    lo.name = name
    bpy.ops.object.select_all(action="DESELECT")
    lo.select_set(True)
    bpy.context.view_layer.objects.active = lo
    tris = sum(len(f.vertices) - 2 for f in lo.data.polygons)
    if tris > budget:
        d = lo.modifiers.new("Silhouette", "DECIMATE")
        d.ratio = budget / tris
        bpy.ops.object.modifier_apply(modifier=d.name)
    lo.data.materials.clear()
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    lo.data.materials.append(m)
    for f in lo.data.polygons:
        f.material_index = 0
        f.use_smooth = True
    while lo.data.uv_layers:
        lo.data.uv_layers.remove(lo.data.uv_layers[0])
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(island_margin=0.002)
    bpy.ops.object.mode_set(mode="OBJECT")
    hi.select_set(True)
    nt = m.node_tree
    bs = nt.nodes["Principled BSDF"]
    for kind in ["EMIT", "NORMAL"]:
        img = bpy.data.images.new(name + "_" + kind, size, size)
        img.colorspace_settings.name = "Non-Color" if kind == "NORMAL" else "sRGB"
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = img
        nt.nodes.active = t
        length = 0.045 if name == "st_pancras_crypt" else 0.006
        bpy.ops.object.bake(
            type=kind,
            use_selected_to_active=True,
            cage_extrusion=length,
            max_ray_distance=length * 2,
            margin=8,
        )
        img.filepath_raw = str(out / (name + "_" + kind + ".png"))
        img.file_format = "PNG"
        img.save()
        if kind == "EMIT":
            nt.links.new(t.outputs[0], bs.inputs["Base Color"])
        else:
            n = nt.nodes.new("ShaderNodeNormalMap")
            nt.links.new(t.outputs[0], n.inputs[1])
            nt.links.new(n.outputs[0], bs.inputs["Normal"])
    hi.select_set(False)
    bpy.ops.export_scene.gltf(
        filepath=str(out / (name + ".glb")),
        use_selection=True,
        export_image_format="WEBP",
        export_image_quality=88,
    )
    print(
        "REDUCED",
        name,
        tris,
        sum(len(f.vertices) - 2 for f in lo.data.polygons),
        flush=True,
    )


for args in [
    ("st_pancras_crypt", 38000, 2048),
    ("male_ecorche", 32000, 2048),
    ("electrical_boxes", 8000, 1024),
    ("medieval_candelabra", 9000, 1024),
    ("hospital_bed", 12000, 1024),
    ("horned_infernal_duke", 32000, 1024),
    ("old_gate", 22000, 2048),
    ("ornament", 9000, 1024),
    ("dungeon_cage", 8600, 1024),
    ("trinitron", 3000, 1024),
    ("skull", 9500, 1024),
    ("dry_quiver_leaf", 4200, 512),
]:
    if not (out / (args[0] + ".glb")).exists():
        prepare(*args)
