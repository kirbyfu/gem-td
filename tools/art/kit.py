"""Building blocks for the game's models: convex stones, lathed and bent parts, and what is painted on them.

Every model is one mesh, so that the game can draw it many times with one call. What a face is made of sits in its
vertices instead of in materials (docs/ASSETS.md, "What the vertices carry").
"""

import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

TAU = 2 * math.pi
SILVER, GOLD = 0.5, 1.0


def ring(sides, radius, z=0.0, phase=0.0, squash=1.0):
    return [Vector((radius * math.cos((i + phase) * TAU / sides), squash * radius * math.sin((i + phase) * TAU / sides), z))
            for i in range(sides)]


def turn(degrees, axis="Z"):
    return Matrix.Rotation(math.radians(degrees), 4, axis)


def move(x=0.0, y=0.0, z=0.0):
    return Matrix.Translation((x, y, z))


def scale(x, y=None, z=None):
    return Matrix.Diagonal((x, x if y is None else y, x if z is None else z, 1.0))


def _polygons(bm):
    bm.verts.index_update()
    result = [v.co.copy() for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    return result


def hull(points, chips=()):
    """The convex hull of the points as clean facets, less what lies outside the planes `chips` (point, normal)."""
    bm = bmesh.new()
    verts = [bm.verts.new(p) for p in points]
    result = bmesh.ops.convex_hull(bm, input=verts)
    # dict.fromkeys and not set: set order varies between runs, and so would the exported file.
    loose = dict.fromkeys(v for v in result["geom_interior"] + result["geom_unused"] if isinstance(v, bmesh.types.BMVert))
    bmesh.ops.delete(bm, geom=list(loose), context="VERTS")
    for point, normal in chips:
        cut = bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], plane_co=point, plane_no=normal, clear_outer=True)
        edges = [e for e in cut["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
        if edges:
            bmesh.ops.contextual_create(bm, geom=edges)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1), verts=list(bm.verts), edges=list(bm.edges))
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    return _polygons(bm)


def lathe(profile, sides, phase=0.0, closed=False):
    """A profile of (radius, z), from bottom to top, turned round the vertical axis. A radius of 0 is a point.

    `closed` joins the last ring to the first, as in a hoop.
    """
    verts, rows = [], []
    for radius, z in profile:
        if radius == 0:
            rows.append([len(verts)] * sides)
            verts.append(Vector((0, 0, z)))
        else:
            rows.append(list(range(len(verts), len(verts) + sides)))
            verts += ring(sides, radius, z, phase)
    faces = []
    pairs = list(zip(rows, rows[1:])) + ([(rows[-1], rows[0])] if closed else [])
    for low, high in pairs:
        for i in range(sides):
            j = (i + 1) % sides
            face = list(dict.fromkeys([low[i], low[j], high[j], high[i]]))
            if len(face) > 2:
                faces.append(face)
    if not closed:
        if profile[0][0] > 0:
            faces.append(rows[0][::-1])
        if profile[-1][0] > 0:
            faces.append(rows[-1])
    return verts, faces


def hoop(radius, width, height, sides, corners=4):
    """A ring lying flat: `width` and `height` are of its cross-section, which has `corners` corners."""
    phase = 0.5 if corners == 4 else 0
    profile = [(radius + width / 2 * math.cos(a) * (1.414 if corners == 4 else 1), height / 2 * math.sin(a) * (1.414 if corners == 4 else 1))
               for a in ((i + phase) * TAU / corners for i in range(corners))]
    return lathe(profile, sides, closed=True)


def ball(radius, sides=10, rows=6, squash=1.0):
    profile = [(radius * math.sin(math.pi * i / rows), -radius * squash * math.cos(math.pi * i / rows)) for i in range(rows + 1)]
    profile[0] = (0, -radius * squash)
    profile[-1] = (0, radius * squash)
    return lathe(profile, sides)


def spire(radius, height, sides=6, foot=0.8, shoulder=0.68, lean=0.0):
    """A natural crystal: a prism, a little narrower at its foot, with a point that may sit off the middle."""
    return hull([*ring(sides, radius * foot), *ring(sides, radius, height * shoulder), Vector((lean * radius, 0, height))])


def limb(points, radii, sides=5):
    """A tube through the points, closed at both ends."""
    verts, rows = [], []
    for i, (point, radius) in enumerate(zip(points, radii)):
        before, after = points[max(0, i - 1)], points[min(len(points) - 1, i + 1)]
        aim = (Vector(after) - Vector(before)).to_track_quat("Z", "Y").to_matrix().to_4x4()
        rows.append(list(range(len(verts), len(verts) + sides)))
        verts += [Vector(point) + aim @ p for p in ring(sides, radius)]
    faces = [[a[i], a[(i + 1) % sides], b[(i + 1) % sides], b[i]] for a, b in zip(rows, rows[1:]) for i in range(sides)]
    return verts, [*faces, rows[0][::-1], rows[-1]]


def box(x, y, z, bevel=0.0):
    points = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                for b in ((1, 0, 0), (0, 1, 0), (0, 0, 1)) if bevel else ((0, 0, 0),):
                    points.append(Vector((sx * (x / 2 - bevel * (1 - b[0])), sy * (y / 2 - bevel * (1 - b[1])), sz * (z / 2 - bevel * (1 - b[2])))))
    return hull(points)


class Model:
    """Collects parts, then becomes one mesh."""

    def __init__(self, name, seed=1):
        self.name = name
        self.rng = random.Random(f"{name}-{seed}")
        self.verts, self.faces, self.paint = [], [], []

    def add(self, shape, *places, tint=0.0, metal=0.0, glow=0.0, shade=1.0, vary=0.0, smooth=False, uv=(0.0, 0.0)):
        """Adds a shape, moved by the product of `places`.

        `shade` and `uv` may be functions of a vertex in the shape's own space. `vary` darkens facets at random.
        """
        verts, faces = shape
        place = Matrix.Identity(4)
        for one in places:
            place = place @ one
        first = len(self.verts)
        self.verts += [place @ Vector(v) for v in verts]
        flip = place.to_3x3().determinant() < 0
        for face in faces:
            dim = 1 - vary * self.rng.random()
            corners = [(shade(verts[i]) if callable(shade) else shade, uv(verts[i]) if callable(uv) else uv) for i in face]
            loops = [(first + i, (tint, metal, glow, s * dim), at) for i, (s, at) in zip(face, corners)]
            loops = loops[::-1] if flip else loops
            self.faces.append([i for i, _, _ in loops])
            self.paint.append((smooth, loops))
        return self

    def around(self, count, shape, *places, phase=0.0, **paint):
        """The same part `count` times round the vertical axis."""
        for i in range(count):
            self.add(shape, turn((i + phase) * 360 / count), *places, **paint)
        return self

    def _shadow(self, tree, point, normal, rays, reach, ground):
        """How open the sky is above a point of the surface, 0 to 1."""
        aim = normal.to_track_quat("Z", "Y").to_matrix()
        light = 0.0
        for ray in rays:
            way = aim @ ray
            if ground and way.z < 0 and point.z < -way.z * reach:
                light += 0.35
                continue
            hit = tree.ray_cast(point, way, reach)
            light += 1.0 if hit[0] is None else 0.55 * hit[3] / reach
        return light / len(rays)

    def build(self, ground=True, reach=0.5, occlusion=1.0):
        """Makes the Blender object. Corners that see little of the sky get darker."""
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.verts, [], self.faces)
        color = mesh.color_attributes.new("paint", "FLOAT_COLOR", "CORNER")
        mesh.color_attributes.active_color = color
        mesh.color_attributes.render_color_index = 0
        layer = mesh.uv_layers.new(name="motion")
        tree = BVHTree.FromPolygons(self.verts, self.faces)
        golden = math.pi * (3 - math.sqrt(5))
        rays = [Vector((math.sqrt(u) * math.cos(i * golden), math.sqrt(u) * math.sin(i * golden), math.sqrt(1 - u)))
                for i, u in ((i, (i + 0.5) / 24) for i in range(24))]
        for polygon, (smooth, loops) in zip(mesh.polygons, self.paint):
            polygon.use_smooth = smooth
            middle = polygon.center
            for index, (vertex, (tint, metal, glow, shade), uv) in zip(polygon.loop_indices, loops):
                normal = polygon.normal
                start = Vector(self.verts[vertex]).lerp(middle, 0.12) + normal * 0.012
                open_sky = self._shadow(tree, start, normal, rays, reach, ground)
                shade *= 1 - occlusion * (1 - open_sky)
                color.data[index].color = (tint, metal, glow, max(0.0, min(1.0, shade)))
                # glTF counts v from the other end, and the exporter turns it round.
                layer.data[index].uv = (uv[0], 1 - uv[1])
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        return obj
