"""Shared helpers for the headless Blender art scripts. Conventions are in docs/ASSETS.md."""

import json
import shutil
import struct
import subprocess
import sys
from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[2]
BUILD = ROOT / "build" / "art"


def script_args():
    """Arguments after `--` on the Blender command line."""
    return sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "NONE"


def material(name, color):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    return mat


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


def export_glb(name):
    """Export the scene to build/art/<name>.glb via gltfpack."""
    raw, out = BUILD / "raw" / f"{name}.glb", BUILD / f"{name}.glb"
    raw.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(raw), export_format="GLB", export_yup=True, export_apply=True,
        export_animations=False, export_vertex_color="ACTIVE",
    )
    packer = shutil.which("gltfpack")
    if not packer:
        raise RuntimeError("gltfpack is not on PATH; run this through `mise run`")
    # -kn/-km keep the node and material names the game looks up. -noq keeps vertices in real
    # units on the named nodes; quantised meshes need a scale per node, which gets in the way
    # of instancing and saves only a few KB on models this small. -kv keeps texture coordinates that no
    # material uses: they carry motion.
    subprocess.run([packer, "-i", str(raw), "-o", str(out), "-kn", "-km", "-kv", "-noq"], check=True)
    stats = glb_stats(out)
    print(f"{out}: raw {raw.stat().st_size} bytes, packed {json.dumps(stats)}")
    return out
