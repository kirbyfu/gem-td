"""Shared helpers for the headless Blender art scripts. Conventions are in docs/ASSETS.md."""

import json
import math
import os
import shutil
import struct
import subprocess
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
BUILD = ROOT / "build" / "art"


def script_args():
    """Arguments after `--` on the Blender command line."""
    return sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "NONE"


def hex_rgb(value):
    """'#rrggbb' (sRGB) to a linear RGB tuple, which is what Blender and glTF store."""
    value = value.lstrip("#")
    if len(value) != 6:
        raise ValueError(f"expected a #rrggbb colour, got {value!r}")
    srgb = [int(value[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb)


def material(name, color, *, roughness=0.5, metallic=0.0, transmission=0.0, ior=1.45,
             emission=None, emission_strength=0.0, vertex_color=None):
    """A Principled material restricted to inputs the glTF exporter understands.

    vertex_color names a colour attribute that multiplies the base colour (glTF COLOR_0).
    """
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    values = {
        "Base Color": (*color, 1.0),
        "Roughness": roughness,
        "Metallic": metallic,
        "Transmission Weight": transmission,
        "IOR": ior,
        "Emission Color": (*(emission or (0, 0, 0)), 1.0),
        "Emission Strength": emission_strength,
    }
    for key, value in values.items():
        bsdf.inputs[key].default_value = value
    if vertex_color:
        attr = nodes.new("ShaderNodeVertexColor")
        attr.layer_name = vertex_color
        mix = nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        a, b = [s for s in mix.inputs if s.type == "RGBA"]
        a.default_value = (*color, 1.0)
        links.new(attr.outputs["Color"], b)
        links.new(next(s for s in mix.outputs if s.type == "RGBA"), bsdf.inputs["Base Color"])
    return mat


def add_object(name, bm, mat):
    """Turn a bmesh into a flat-shaded object, and free the bmesh."""
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def glb_stats(path):
    """Size, triangles and node names read back from the file itself."""
    data = Path(path).read_bytes()
    length = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20 + length])
    triangles = 0
    for node in doc["nodes"]:
        if "mesh" in node:
            for prim in doc["meshes"][node["mesh"]]["primitives"]:
                accessor = prim.get("indices", prim["attributes"]["POSITION"])
                triangles += doc["accessors"][accessor]["count"] // 3
    return {
        "bytes": len(data),
        "triangles": triangles,
        "nodes": [n["name"] for n in doc["nodes"] if "name" in n],
        "materials": [m.get("name") for m in doc.get("materials", [])],
        "extensions": doc.get("extensionsUsed", []),
    }


def export_glb(name, max_triangles):
    """Export the scene to build/art/<name>.glb via gltfpack, and enforce the triangle budget."""
    raw, out = BUILD / "raw" / f"{name}.glb", BUILD / f"{name}.glb"
    raw.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(raw), export_format="GLB", export_yup=True, export_apply=True,
        export_animations=False, export_vertex_color="MATERIAL",
    )
    packer = shutil.which("gltfpack")
    if not packer:
        raise RuntimeError("gltfpack is not on PATH; run this through `mise run`")
    # -kn/-km keep the node and material names the game looks up. -noq keeps vertices in real
    # units on the named nodes; quantised meshes need a scale per node, which gets in the way
    # of instancing and saves only a few KB on models this small.
    subprocess.run([packer, "-i", str(raw), "-o", str(out), "-kn", "-km", "-noq"], check=True)
    stats = glb_stats(out)
    print(f"{out}: raw {raw.stat().st_size} bytes, packed {json.dumps(stats)}")
    if stats["triangles"] > max_triangles:
        raise RuntimeError(f"{name}: {stats['triangles']} triangles, budget is {max_triangles}")
    return out


def _area_light(name, location, target, size, power, color):
    light = bpy.data.lights.new(name, "AREA")
    light.size, light.energy, light.color = size, power, color
    obj = bpy.data.objects.new(name, light)
    obj.location = location
    obj.rotation_euler = (Vector(target) - Vector(location)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(obj)


def render_preview(glb, png, *, size=768, samples=128):
    """Render a finished GLB, not the source scene, so the picture shows what ships.

    The camera, lights and ground never change, so previews can be compared between runs.
    The framing fits one grid cell and a model up to about 1.7 units tall.
    """
    reset_scene()
    bpy.ops.import_scene.gltf(filepath=str(glb))
    scene = bpy.context.scene

    ground = bpy.data.meshes.new("preview_ground")
    ground.from_pydata([(-20, -20, 0), (20, -20, 0), (20, 20, 0), (-20, 20, 0)], [], [(0, 1, 2, 3)])
    ground.materials.append(material("preview_ground", (0.012, 0.016, 0.022), roughness=0.55))
    scene.collection.objects.link(bpy.data.objects.new("preview_ground", ground))

    camera = bpy.data.cameras.new("preview_camera")
    camera.lens = 70
    cam = bpy.data.objects.new("preview_camera", camera)
    target = Vector((0, 0, 0.62))
    yaw, pitch, distance = math.radians(-55), math.radians(28), 4.6
    cam.location = target + distance * Vector((
        math.cos(yaw) * math.cos(pitch), math.sin(yaw) * math.cos(pitch), math.sin(pitch)))
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam)
    scene.camera = cam

    _area_light("key", (-1.0, -3.4, 3.8), target, 1.2, 190, (1.0, 0.86, 0.68))
    _area_light("rim", (-3.4, 1.6, 2.2), target, 1.2, 170, (0.45, 0.7, 1.0))
    _area_light("fill", (4.0, -0.5, 1.6), target, 2.5, 40, (0.6, 0.75, 1.0))
    world = bpy.data.worlds.new("preview_world")
    world.use_nodes = True
    background = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    background.inputs["Color"].default_value = (0.02, 0.03, 0.045, 1)
    scene.world = world

    # Cycles on the CPU needs no display or GPU driver, so it works from any shell.
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.seed = 0
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = "AgX"
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.image_settings.file_format = "PNG"
    # Leave two cores for whoever is using the machine.
    scene.render.threads_mode = "FIXED"
    scene.render.threads = max(1, (os.cpu_count() or 4) - 2)
    scene.render.filepath = str(Path(png).resolve())
    bpy.ops.render.render(write_still=True)
    print(f"preview: {scene.render.filepath}")
