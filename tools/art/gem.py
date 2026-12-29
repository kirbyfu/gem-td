"""A faceted crystal in a small stone socket.

    mise run art:gem -- --cut 5 --color '#7f6bff' --name gem_test
"""

import argparse
import math
import random
import sys
from pathlib import Path

import bmesh
from mathutils import Matrix, Vector

sys.dont_write_bytecode = True  # Blender ignores PYTHONDONTWRITEBYTECODE
sys.path.insert(0, str(Path(__file__).resolve().parent))
import common  # noqa: E402

CUTS = ("rough", "cut", "polished", "brilliant", "radiant")
MAX_TRIANGLES = 600


def ring(sides, radius, z, phase=0.0):
    step = 2 * math.pi / sides
    return [Vector((radius * math.cos((i + phase) * step), radius * math.sin((i + phase) * step), z))
            for i in range(sides)]


def hull(bm, points):
    """Add the convex hull of the points, with coplanar triangles merged into clean facets."""
    verts = [bm.verts.new(p) for p in points]
    result = bmesh.ops.convex_hull(bm, input=verts)
    # dict.fromkeys and not set: set order varies between runs, and so would the exported file.
    unused = dict.fromkeys(v for v in result["geom_interior"] + result["geom_unused"]
                           if isinstance(v, bmesh.types.BMVert))
    bmesh.ops.delete(bm, geom=list(unused), context="VERTS")
    verts = [v for v in verts if v.is_valid]
    edges = list(dict.fromkeys(e for v in verts for e in v.link_edges))
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1), verts=verts, edges=edges)


def crystal_points(cut, rng):
    """Rings from tail to tip. Neighbouring rings are offset half a step, which makes kite facets.

    Higher cuts have more sides, a taller crown and less irregularity.
    """
    sides = 4 + cut
    height = 0.95 + 0.09 * cut
    width = 0.25 + 0.012 * cut
    jitter = 0.035 * (5 - cut) / 4
    points = [Vector((0, 0, 0))]
    points += ring(sides, width * 0.72, height * 0.14)
    points += ring(sides, width, height * 0.36, 0.5)
    points += ring(sides, width * 0.80, height * 0.64)
    points += ring(sides, width * 0.30, height * 0.88, 0.5)
    points.append(Vector((0, 0, height)))
    for p in points[1:]:
        p += Vector(rng.uniform(-jitter, jitter) for _ in range(3))
    return points


def paint_facets(bm, rng):
    """One brightness per facet, so the cut reads even without environment reflections."""
    layer = bm.loops.layers.color.new("facet")
    top = max(v.co.z for v in bm.verts)
    # Shade in order of position, so the colours do not depend on how the hull was built.
    for face in sorted(bm.faces, key=lambda f: tuple(round(c, 5) for c in f.calc_center_median())):
        shade = min(1.0, rng.uniform(0.15, 0.7) + 0.35 * face.calc_center_median().z / top)
        for loop in face.loops:
            loop[layer] = (shade, shade, shade, 1.0)


def build(cut, color, seed=7):
    rng = random.Random(seed)
    rgb = common.hex_rgb(color)
    glow = tuple(0.93 * c + 0.07 for c in rgb)

    stone = common.material("stone", (0.075, 0.085, 0.095), roughness=0.72)
    crystal = common.material(
        "crystal", rgb, roughness=0.06, transmission=0.7, ior=1.6,
        emission=rgb, emission_strength=0.02 * cut, vertex_color="facet")
    core = common.material("core", rgb, emission=glow, emission_strength=1.5 + 0.9 * cut)

    # Socket: a chipped seven-sided block with three claws holding the crystal.
    bm = bmesh.new()
    base = ring(7, 0.40, 0.0) + ring(7, 0.41, 0.09) + ring(7, 0.31, 0.17)
    for p in base:
        p.x += rng.uniform(-0.018, 0.018)
        p.y += rng.uniform(-0.018, 0.018)
        if p.z > 0:
            p.z += rng.uniform(-0.014, 0.014)
    hull(bm, base)
    for i in range(3):
        turn = Matrix.Rotation(math.radians(120 * i + 5), 4, "Z")
        tip = 0.40 + rng.uniform(-0.05, 0.04)
        claw = [Vector((x, y, 0.10)) for x in (0.20, 0.36) for y in (-0.085, 0.085)]
        claw += [Vector((x, y, 0.27)) for x in (0.22, 0.34) for y in (-0.055, 0.055)]
        claw += [Vector((0.235, -0.02, tip)), Vector((0.27, 0.025, tip - 0.03))]
        hull(bm, [turn @ p for p in claw])
    common.add_object("socket", bm, stone)

    lean = Matrix.Translation((0, 0, 0.06)) @ Matrix.Rotation(math.radians(5), 4, "Y")
    points = crystal_points(cut, rng)
    bm = bmesh.new()
    hull(bm, [lean @ p for p in points])
    # Small side shards, one more for each cut, in the gaps between the claws.
    for i in range(cut - 1):
        angle = math.radians((-68, 65, 185, -38)[i] + rng.uniform(-6, 6))
        tilt = Matrix.Rotation(angle, 4, "Z") @ Matrix.Translation((0.25, 0, 0.12)) @ \
            Matrix.Rotation(math.radians(rng.uniform(24, 34)), 4, "Y")
        length = rng.uniform(0.34, 0.5)
        shard = ring(5, 0.055, 0) + ring(5, 0.08, length * 0.6) + [Vector((0, 0, length))]
        hull(bm, [tilt @ p for p in shard])
    paint_facets(bm, rng)
    common.add_object("crystal", bm, crystal)

    bm = bmesh.new()
    middle = Vector((0, 0, max(p.z for p in points) * 0.48))
    hull(bm, [lean @ (middle + Vector(((p.x - middle.x) * 0.22, (p.y - middle.y) * 0.22, (p.z - middle.z) * 0.5))) for p in points])
    common.add_object("core", bm, core)


def main():
    parser = argparse.ArgumentParser(prog="gem.py")
    parser.add_argument("--cut", type=int, choices=range(1, 6), default=3,
                        help="1 to 5: " + ", ".join(CUTS))
    parser.add_argument("--color", default="#1fb58f", help="sRGB hex, default malachite green")
    parser.add_argument("--name", default="gem", help="output file name without extension")
    args = parser.parse_args(common.script_args())
    common.reset_scene()
    build(args.cut, args.color)
    common.export_glb(args.name, MAX_TRIANGLES)


if __name__ == "__main__":
    main()
