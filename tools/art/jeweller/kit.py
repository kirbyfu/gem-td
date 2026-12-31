"""Hard-surface building blocks. Parts go through real Blender modifiers (bevel, subdivision), then all of a model becomes one
buffer in which each vertex knows its material, the moving part it belongs to and how much sky it sees."""
import math
import struct

import bmesh
import bpy
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

TAU = math.tau
# 1 for models seen close up, less for those drawn when a tile is only a few dozen pixels wide: fewer sides, no bevels, no beads.
DETAIL = 1.0
# What is left of the faces of a simple model's bigger parts. Creatures come by the hundred.
SHARE = 1.0
def fine(n, least): return n if DETAIL >= 1 else max(least, round(n * DETAIL))
def coarse(): return DETAIL < 1
def few(rows, most):
    """Fewer cross-sections, with the first and the last kept."""
    if not coarse() or len(rows) <= most:
        return rows
    return [rows[round(i * (len(rows) - 1) / (most - 1))] for i in range(most)]


BRASS, GOLD, SILVER, STEEL, ENAMEL, JET, COPPER, IVORY, QUARTZ, ROCK, BLUED, JEWEL, ROSE, GLASS = range(14)
# How a part moves.
STILL, SPIN, SWING, LIFT, KNEE, FLAP, WAG, TURN = range(8)


def move(x=0.0, y=0.0, z=0.0): return Matrix.Translation((x, y, z))
def turn(deg, axis='Z'): return Matrix.Rotation(math.radians(deg), 4, axis)
def scale(x, y=None, z=None): return Matrix.Diagonal((x, x if y is None else y, x if z is None else z, 1))


def ring(n, r, z=0.0, phase=0.0):
    return [Vector((r * math.cos((i + phase) * TAU / n), r * math.sin((i + phase) * TAU / n), z)) for i in range(n)]


def ring_points(n, r): return [(r * math.cos(i * TAU / n), r * math.sin(i * TAU / n)) for i in range(n)]


def bridge(rows, closed=True, caps=True):
    verts, idx = [], []
    for row in rows:
        idx.append(list(range(len(verts), len(verts) + len(row))))
        verts += row
    n = len(rows[0])
    faces = []
    for a, b in zip(idx, idx[1:]):
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            faces.append([a[i], a[j], b[j], b[i]])
    if caps and closed:
        faces += [idx[0][::-1], idx[-1]]
    return verts, faces


def lathe(profile, n=48, phase=0.0):
    """(radius, z) from bottom to top. A radius of 0 closes it."""
    n = fine(n, 6)
    p = [(max(r, 1e-4), z) for r, z in profile]
    return bridge([ring(n, r, z, phase) for r, z in p])


def prism(outline, z0, z1):
    return bridge([[Vector((x, y, z0)) for x, y in outline], [Vector((x, y, z1)) for x, y in outline]])


def box(x, y, z): return prism([(-x / 2, -y / 2), (x / 2, -y / 2), (x / 2, y / 2), (-x / 2, y / 2)], -z / 2, z / 2)


def frames(points, closed=False):
    out, normal = [], None
    n = len(points)
    for i, p in enumerate(points):
        a = points[(i - 1) % n] if closed or i > 0 else p
        b = points[(i + 1) % n] if closed or i < n - 1 else p
        t = (Vector(b) - Vector(a)).normalized()
        if normal is None:
            normal = t.orthogonal().normalized() if abs(t.z) > 0.9 else t.cross(Vector((0, 0, 1))).normalized()
        normal = (normal - t * normal.dot(t)).normalized()
        out.append((Vector(p), normal, t.cross(normal)))
    return out


def tube(points, radii, sides=8, closed=False, flat=1.0):
    """`flat` squeezes the cross-section along the second axis."""
    if not hasattr(radii, '__len__'):
        radii = [radii] * len(points)
    if coarse():
        sides = 3 if max(radii) < 0.02 else 4
        both = list(zip(points, radii))
        both = both[::max(1, len(both) // 20)] if closed else few(both, 4)
        points, radii = [p for p, _ in both], [r for _, r in both]
    rows = [[p + u * (r * math.cos(a)) + v * (r * flat * math.sin(a)) for a in (i * TAU / sides for i in range(sides))]
            for (p, u, v), r in zip(frames([Vector(q) for q in points], closed), radii)]
    if closed:
        verts, faces = bridge(rows + [rows[0]], caps=False)
        n = sides * len(rows)
        return verts[:n], [[i % n for i in f] for f in faces]
    return bridge(rows)


def curve(points, n=8):
    """Smooth through the points (Catmull-Rom)."""
    p = [Vector(q) for q in points]
    p = [p[0] * 2 - p[1], *p, p[-1] * 2 - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        for k in range(n):
            t = k / n
            a, b, c, d = p[i - 1:i + 3]
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return [*out, p[-2]]


def ball(r=1.0, n=14, m=9, squash=1.0):
    m = fine(m, 3)
    return lathe([(r * math.sin(math.pi * i / m), -r * squash * math.cos(math.pi * i / m)) for i in range(m + 1)], n)


def sweep(outline, section, scale_=1.0, z=0.0):
    """A cross-section of (outwards, up) led round an outline of (x, y) points."""
    if coarse():
        outline = outline[::max(1, len(outline) // 16)]
    n = len(outline)
    rows = []
    for i, (x, y) in enumerate(outline):
        a, b = outline[i - 1], outline[(i + 1) % n]
        t = Vector((b[0] - a[0], b[1] - a[1]))
        o = Vector((t.y, -t.x)).normalized()
        rows.append([Vector((x * scale_ + o.x * u, y * scale_ + o.y * u, z + v)) for u, v in section])
    verts, faces = bridge(rows + [rows[0]], caps=False)
    m = n * len(section)
    return verts[:m], [[i % m for i in f][::-1] for f in faces]


def gear(teeth, r, thick, hole=0.25, depth=0.12, spokes=0):
    """A wheel with teeth, bored, with cut-outs between its spokes."""
    if coarse():
        return [sweep(ring_points(12, r * 0.85), [(-r * 0.2, -thick / 2), (0.1 * r, -thick / 2), (0.1 * r, thick / 2), (-r * 0.2, thick / 2)])]
    pts = []
    for i in range(teeth):
        for f, k in ((0.0, 1 - depth), (0.22, 1 - depth), (0.36, 1.0), (0.64, 1.0), (0.78, 1 - depth)):
            a = (i + f) * TAU / teeth
            pts.append((r * k * math.cos(a), r * k * math.sin(a)))
    n = len(pts)
    inner = [(r * hole * math.cos(i * TAU / n), r * hole * math.sin(i * TAU / n)) for i in range(n)]
    rim = r * (1 - depth) * 0.8
    if spokes:
        inner = [(rim * math.cos(i * TAU / n), rim * math.sin(i * TAU / n)) for i in range(n)]
    rows = [[Vector((x, y, z)) for x, y in loop] for loop, z in ((inner, -thick / 2), (pts, -thick / 2), (pts, thick / 2), (inner, thick / 2))]
    verts, faces = bridge(rows + [rows[0]], caps=False)
    m = 4 * n
    shape = verts[:m], [[i % m for i in f] for f in faces]
    if not spokes:
        return [shape]
    out = [shape, lathe([(r * hole, -thick * 0.7), (r * hole, thick * 0.7), (1e-4, thick * 0.7)], 20)]
    for i in range(spokes):
        a = i * TAU / spokes
        long = rim * 1.04
        v, f = box(long, r * 0.12, thick * 0.8)
        out.append(([Matrix.Rotation(a, 3, 'Z') @ (p + Vector((long / 2, 0, 0))) for p in v], f))
    return out


def shell(a, b, c, u0, u1, v0, v1, thick=0.03, nu=14, nv=14, power=1.0):
    """A patch of an ellipsoid with a thickness: u runs round the long axis (0 is up), v from back (0) to front (180) along -y."""
    def at(u, v, k):
        u, v = math.radians(u), math.radians(v)
        s = math.sin(v) ** power
        return Vector((a * k * s * math.sin(u), b * k * math.cos(v), c * k * s * math.cos(u)))
    nu, nv = fine(nu, 4), fine(nv, 5)
    k = 1 - thick / min(a, c)
    outer = [[at(u0 + (u1 - u0) * i / nu, v0 + (v1 - v0) * j / nv, 1) for i in range(nu + 1)] for j in range(nv + 1)]
    inner = [[at(u0 + (u1 - u0) * i / nu, v0 + (v1 - v0) * j / nv, k) for i in range(nu + 1)] for j in range(nv + 1)]
    w = nu + 1
    verts = [p for row in outer for p in row] + [p for row in inner for p in row]
    m = w * (nv + 1)
    faces = []
    for j in range(nv):
        for i in range(nu):
            q = [j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i]
            faces += [q, [m + x for x in q[::-1]]]
    edge = [*range(w), *(j * w + nu for j in range(1, nv + 1)), *(nv * w + i for i in range(nu - 1, -1, -1)), *(j * w for j in range(nv - 1, 0, -1))]
    for x, y in zip(edge, edge[1:] + edge[:1]):
        faces.append([y, x, m + x, m + y])
    return (verts, faces), at


class Model:
    def __init__(self, name, ground=True, reach=0.45):
        self.name, self.ground, self.reach = name, ground, reach
        self.tris, self.norms, self.mats, self.of = [], [], [], []
        self.parts = [dict(type=STILL, pivot=(0, 0, 0), axis=(0, 0, 1), phase=0, amp=0, parent=0)]
        self.stones = []

    def part(self, type, pivot, axis=(0, 0, 1), phase=0.0, amp=1.0, parent=0):
        self.parts.append(dict(type=type, pivot=tuple(pivot), axis=tuple(Vector(axis).normalized()), phase=phase, amp=amp, parent=parent))
        return len(self.parts) - 1

    def add(self, shape, mat, *places, bevel=0.0, segs=2, smooth=38, sub=0, part=0, displace=None, decimate=1.0):
        if coarse():
            bevel = 0
        if isinstance(shape, list):
            for one in shape:
                self.add(one, mat, *places, bevel=bevel, segs=segs, smooth=smooth, sub=sub, part=part)
            return self
        place = Matrix.Identity(4)
        for p in places:
            place = place @ p
        verts, faces = shape
        if coarse() and max((v - verts[0]).length for v in verts) * place.to_scale().x < 0.034:
            return self
        bm = bmesh.new()
        bv = [bm.verts.new(v) for v in verts]
        for f in faces:
            try:
                bm.faces.new([bv[i] for i in f])
            except ValueError:
                pass
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if place.determinant() < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.transform(place)
        mesh = bpy.data.meshes.new('part')
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new('part', mesh)
        bpy.context.scene.collection.objects.link(obj)
        if bevel:
            m = obj.modifiers.new('bevel', 'BEVEL')
            m.width, m.segments, m.limit_method, m.angle_limit = bevel, segs, 'ANGLE', math.radians(28)
            m.use_clamp_overlap = True
        if sub:
            m = obj.modifiers.new('sub', 'SUBSURF')
            m.levels = m.render_levels = sub
        if coarse() and len(faces) > 20:
            decimate *= SHARE
        if decimate < 1:
            m = obj.modifiers.new('dec', 'DECIMATE')
            m.ratio = decimate
        done = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        if displace:
            for v in done.vertices:
                v.co = displace(v.co.copy())
        done.polygons.foreach_set('use_smooth', [True] * len(done.polygons))
        if smooth < 180:
            done.set_sharp_from_angle(angle=math.radians(smooth))
        done.calc_loop_triangles()
        normals = done.corner_normals
        for t in done.loop_triangles:
            self.tris.append([done.vertices[i].co.copy() for i in t.vertices])
            self.norms.append([normals[i].vector.copy() for i in t.loops])
            self.mats.append(mat)
            self.of.append(part)
        bpy.data.objects.remove(obj)
        bpy.data.meshes.remove(mesh)
        bpy.data.meshes.remove(done)
        return self

    def around(self, n, shape, mat, *places, phase=0.0, **kw):
        if coarse() and n > 20:
            return self
        for i in range(n):
            self.add(shape, mat, turn((i + phase) * 360 / n), *places, **kw)
        return self

    def pack(self):
        """Unique vertices, with the open sky above each."""
        flat = [v for t in self.tris for v in t]
        tree = BVHTree.FromPolygons(flat, [(i, i + 1, i + 2) for i in range(0, len(flat), 3)])
        golden = math.pi * (3 - math.sqrt(5))
        rays = [Vector((math.sqrt(u) * math.cos(i * golden), math.sqrt(u) * math.sin(i * golden), math.sqrt(1 - u))) for i, u in ((i, (i + 0.5) / 28) for i in range(28))]
        low = min(v.z for v in flat) if flat else 0
        known, verts, index = {}, [], []
        for t, ns, mat, part in zip(self.tris, self.norms, self.mats, self.of):
            for v, n in zip(t, ns):
                key = (round(v.x, 4), round(v.y, 4), round(v.z, 4), round(n.x, 1), round(n.y, 1), round(n.z, 1), mat, part)
                if key not in known:
                    known[key] = len(verts)
                    verts.append((v, n, mat, part))
                index.append(known[key])
        size = max(max(abs(c) for c in v[0]) for v in verts)
        blob = bytearray()
        for v, n, mat, part in verts:
            aim = n.to_track_quat('Z', 'Y').to_matrix()
            start, light = v + n * 0.004, 0.0
            for ray in rays:
                way = aim @ ray
                if self.ground and way.z < 0 and (v.z - low) < -way.z * self.reach:
                    light += 0.4 * min(1, (v.z - low) / (-way.z * self.reach) + 0.2)
                    continue
                hit = tree.ray_cast(start, way, self.reach)
                light += 1 if hit[0] is None else 0.8 * (hit[3] / self.reach) ** 0.7
            q = lambda c: max(-32767, min(32767, round(c / size * 32767)))
            m = lambda c: max(-127, min(127, round(c * 127)))
            # Y up from here on.
            blob += struct.pack('<hhhBBbbbB', q(v.x), q(v.z), q(-v.y), mat, part, m(n.x), m(n.z), m(-n.y), round(255 * min(1, light / len(rays))))
        up = lambda p: [round(p[0], 4), round(p[2], 4), round(-p[1], 4)]
        info = dict(name=self.name, size=size, verts=len(verts), tris=len(index) // 3,
                    parts=[dict(p, pivot=up(p['pivot']), axis=up(p['axis'])) for p in self.parts], stones=self.stones)
        return info, bytes(blob), struct.pack(f'<{len(index)}I', *index)
