"""Renders every model of a finished GLB on one sheet, to look them over.

    mise run art:sheet build/art/gems.glb
"""

import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True  # Blender ignores PYTHONDONTWRITEBYTECODE
sys.path.insert(0, str(Path(__file__).resolve().parent))
import common  # noqa: E402

for path in map(Path, common.script_args()):
    common.reset_scene()
    bpy.ops.import_scene.gltf(filepath=str(path))
    scene = bpy.context.scene
    objects = [o for o in scene.objects if o.type == "MESH" and max(o.dimensions) < 12]
    for other in [o for o in scene.objects if o not in objects]:
        bpy.data.objects.remove(other)
    widest = max(max(o.dimensions) for o in objects) * 1.08
    columns = 12 if len(objects) == 48 else math.ceil(math.sqrt(len(objects) * 1.6))
    rows = math.ceil(len(objects) / columns)
    for i, obj in enumerate(objects):
        obj.location = ((i % columns - (columns - 1) / 2) * widest, -(i // columns - (rows - 1) / 2) * widest, 0)
    material = bpy.data.materials.new("sheet")
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    paint = nodes.new("ShaderNodeVertexColor")
    paint.layer_name = objects[0].data.color_attributes[0].name
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    links.new(paint.outputs["Alpha"], bsdf.inputs["Base Color"])
    for obj in objects:
        obj.data.materials.clear()
        obj.data.materials.append(material)
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = columns * widest
    # The game's own angle.
    camera.location = Vector((0, -math.cos(1.1), math.sin(1.1))) * 60
    camera.rotation_euler = (-camera.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(camera)
    scene.camera = camera
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 4
    sun.rotation_euler = (0.5, -0.6, 0)
    scene.collection.objects.link(sun)
    world = bpy.data.worlds.new("world")
    world.use_nodes = True
    next(n for n in world.node_tree.nodes if n.type == "BACKGROUND").inputs["Color"].default_value = (0.25, 0.28, 0.35, 1)
    scene.world = world
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = False
    scene.render.resolution_x, scene.render.resolution_y = 1600, max(400, int(1600 * rows / columns * 0.95))
    scene.render.filepath = str(path.with_suffix(".png").resolve())
    bpy.ops.render.render(write_still=True)
