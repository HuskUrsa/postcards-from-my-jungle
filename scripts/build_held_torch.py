"""Keep the upright flashlight and its lens, align its beam along glTF -Z."""

import bpy
from pathlib import Path
from mathutils import Matrix

root = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(root / "blender_assets/sketchfab/torch.glb"))
bpy.ops.object.select_all(action="DESELECT")
for o in bpy.context.scene.objects:
    if o.type != "MESH" or not o.name.startswith(("Object1456", "Object1459")):
        continue
    transform = o.matrix_world.copy()
    o.data = o.data.copy()
    o.data.transform(transform)
    o.parent = None
    o.matrix_world = Matrix.Identity(4)
    for v in o.data.vertices:
        x, y, z = v.co
        v.co = ((x - 0.065) * 0.56, (0.52 - z) * 0.56, (y - 0.049) * 0.56)
    o.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=str(root / "public/models/held-torch.glb"),
    use_selection=True,
    export_image_format="WEBP",
    export_image_quality=85,
    export_draco_mesh_compression_enable=True,
)
