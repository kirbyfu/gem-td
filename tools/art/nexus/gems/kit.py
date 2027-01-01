"""Carves the gems of Nexus: closed pieces that overlap, each with crisp bevelled edges and smooth faces between them.

Places are as the game has them and as they are seen: x to the right, y up, z towards the eye. A tile is 1 wide.
`bake` then measures for every corner how much sky it sees, how far the window's light has come through the stone to get there,
how much stone the eye looks through there, all pieces behind it counted, and how much lies between it and the light inside.
Stones that were cut also keep their planes, so that the shader can follow light from facet to facet. `pack` writes it all in the fewest bytes.
"""
import math, random
import numpy as np
import bpy, bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

GEM, GOLD, STONE, PALE, SECOND, HOT, OPAL, SEA = range(8)
A = lambda *p: np.array(p, float)
unit = lambda v: v / max(1e-9, float(np.linalg.norm(v)))
mix = lambda a, b, t: a + (b - a) * t
def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def polar(angle, r, c=(0, 0, 0)):
    a = math.radians(angle); return A(c[0] + math.cos(a) * r, c[1] + math.sin(a) * r, c[2])
def along(keys):
    """A number that runs through some values, or a function of 0 to 1."""
    if callable(keys): return keys
    if not hasattr(keys, '__len__'): return lambda t: float(keys)
    k = [float(x) for x in keys]
    def f(t):
        x = min(max(t, 0), 1) * (len(k) - 1); i = min(int(x), len(k) - 2); u = x - i
        # Monotone enough: no swinging over between unlike values.
        p0, p1, p2, p3 = k[max(i - 1, 0)], k[i], k[i + 1], k[min(i + 2, len(k) - 1)]
        lim = lambda a, b: 0 if a * b <= 0 else 2 * a * b / (a + b)
        m1, m2 = lim(p1 - p0, p2 - p1) if i else p2 - p1, lim(p2 - p1, p3 - p2) if i + 2 < len(k) else p2 - p1
        u2, u3 = u * u, u * u * u
        return (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * p2 + (u3 - u2) * m2
    return f
def curve(points):
    """A rounded path through points, evenly paced."""
    p = [np.array(q, float) for q in points]
    if len(p) == 2: return lambda t: mix(p[0], p[1], t)
    q = [2 * p[0] - p[1], *p, 2 * p[-1] - p[-2]]; out = []
    for i in range(1, len(q) - 2):
        a, b, c, d = q[i - 1:i + 3]
        ts = [0]
        for m, n in ((a, b), (b, c), (c, d)): ts.append(ts[-1] + max(1e-4, np.linalg.norm(n - m)) ** 0.5)
        for s in range(24):
            t = mix(ts[1], ts[2], s / 24)
            L = lambda m, n, x, y: (m * (y - t) + n * (t - x)) / (y - x)
            a1, a2, a3 = L(a, b, ts[0], ts[1]), L(b, c, ts[1], ts[2]), L(c, d, ts[2], ts[3])
            b1, b2 = L(a1, a2, ts[0], ts[2]), L(a2, a3, ts[1], ts[3]); out.append(L(b1, b2, ts[1], ts[2]))
    out.append(p[-1]); out = np.array(out)
    far = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(out, axis=0), axis=1))]); far /= far[-1]
    return lambda t: np.array([np.interp(t, far, out[:, i]) for i in range(3)])

# Cross-sections, half a width and half a depth being 1: places from the right edge over the front, and which of their lines are sharp.
RIDGE = [(1, 0, 1), (0, 1, 1), (-1, 0, 1), (0, -1, 1)]
# Ground hollow on both sides of a midrib, as a feather carved of stone: the light runs along it.
HOLLOW = [(1, 0, 1), (0.62, 0.10, 0), (0.28, 0.42, 0), (0, 1, 1), (-0.28, 0.42, 0), (-0.62, 0.10, 0), (-1, 0, 1), (0, -0.7, 1)]
# Full, with a sharp rim: a petal, a leaf.
FULL = [(1, 0, 1), (0.66, 0.55, 0), (0.25, 0.9, 0), (0, 0.78, 1), (-0.25, 0.9, 0), (-0.66, 0.55, 0), (-1, 0, 1), (0, -0.6, 1)]
# Broad facets, as a stone that was cut.
CUT = [(1, 0, 1), (0.55, 0.8, 1), (-0.55, 0.8, 1), (-1, 0, 1), (-0.5, -0.7, 1), (0.5, -0.7, 1)]
ROUND = [(math.cos(i / 12 * math.tau), math.sin(i / 12 * math.tau), 0) for i in range(12)]
OCTA = [(math.cos((i + 0.5) / 8 * math.tau), math.sin((i + 0.5) / 8 * math.tau), 1) for i in range(8)]


class Gem:
    def __init__(self, seed=1, coarse=False):
        self.pieces, self.hearts, self.dice, self.coarse, self.warp = [], [], random.Random(seed), coarse, []
        self.edge = 0.06
        # How it stands: how far it leans back, before the middle of its tile and above the ground, and on which dais.
        self.form = dict(lean=-0.62, front=0.3, high=0.15); self.parts = []
    def grow(self, k):
        """All of it larger or smaller, its lights too, when it is done."""
        self.pieces = [(co * k, no, tri, mat, tone, [(x, y, z, d * k) for x, y, z, d in planes]) for co, no, tri, mat, tone, planes in self.pieces]; self.hearts = [(c * k, r * k, f) for c, r, f in self.hearts]
    def part(self, at, act, **moves):
        """What `act` makes is a model of its own that moves: `pace` turns round its y axis, `bob` up and down."""
        own = Gem(self.dice.randrange(1 << 30), self.coarse); act(own); self.parts.append((own, dict(at=[float(x) for x in at], **moves)))
    def heart(self, at, reach, power=1.0): self.hearts.append((np.array(at, float), reach, power))

    def mirror(self, act):
        """Does it twice, the second time as in a mirror."""
        act(1); self.warp.append(lambda V: V * A(-1, 1, 1)); act(-1); self.warp.pop()
    def within(self, f, act):
        """What `act` makes goes through `f`, which moves places."""
        self.warp.append(f); act(); self.warp.pop()
    def at(self, c, turn, size, act):
        R = rot(*turn) if hasattr(turn, '__len__') else rot(0, 0, turn); c = np.array(c, float)
        self.within(lambda V: V * size @ R.T + c, act)

    def piece(self, V, faces, sharp, mat=GEM, bevel=0.006, tone=0.5):
        """`sharp`: pairs of corners whose edge is bevelled, or True for all."""
        V = np.array(V, float)
        for f in reversed(self.warp): V = f(V)
        bm = bmesh.new(); ridge = bm.edges.layers.int.new('sharp'); vs = [bm.verts.new(p) for p in V]
        for f in faces:
            loop = []
            for i in f:
                if i not in loop: loop.append(i)
            if len(loop) < 3: continue
            try: bm.faces.new([vs[i] for i in loop])
            except ValueError: pass
        bm.normal_update()
        size = bm.calc_volume(signed=True)
        if size < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        if sharp is True: edges = list(bm.edges)
        else:
            want = {tuple(sorted(p)) for p in sharp}; bm.verts.index_update(); edges = [e for e in bm.edges if tuple(sorted(v.index for v in e.verts)) in want]
        edges = [e for e in edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(4)]
        for e in edges: e[ridge] = 1
        new = set()
        if bevel and edges and not self.coarse:
            r = bmesh.ops.bevel(bm, geom=edges, offset=bevel, offset_type='OFFSET', segments=1, profile=0.5, affect='EDGES', clamp_overlap=True, loop_slide=True)
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
            new = {f for f in r['faces'] if f.is_valid}
        bm.normal_update(); bm.faces.index_update(); bm.verts.index_update()
        # The planes of a cut stone, for the light inside it.
        planes = []
        if mat & 16 and mat % 16 not in (STONE, GOLD):
            for f in bm.faces:
                if f not in new and f.calc_area() > 1e-6: planes.append((*f.normal, f.normal.dot(f.verts[0].co)))
            if len(planes) < 4: planes = []
            if len(planes) > 96: raise ValueError(f'{len(planes)} facets are more than gems.ts has room for')
        # Each face has a smooth normal of its own up to the next sharp edge; the bevel between two of them runs from one to the other.
        co, no, tri, known = [], [], [], {}
        for f in bm.faces:
            ids = []
            for l in f.loops:
                v = l.vert
                if self.coarse:
                    # Round the corner as far as no sharp edge is in the way.
                    fan, todo = {f}, [f]
                    while todo:
                        g = todo.pop()
                        for e in v.link_edges:
                            if e[ridge] or g not in e.link_faces: continue
                            for h in e.link_faces:
                                if h not in fan: fan.add(h); todo.append(h)
                    fan = sorted(fan, key=lambda g: g.index)
                else: fan = [g for g in v.link_faces if g not in new] or list(v.link_faces)
                n = Vector((0, 0, 0))
                for g in fan: n += g.normal * max(1e-9, g.calc_area()) ** 0.5
                n = n.normalized() if n.length > 1e-9 else f.normal
                key = (v.index, round(n.x, 3), round(n.y, 3), round(n.z, 3))
                if key not in known: known[key] = len(co); co.append(v.co[:]); no.append(n[:])
                ids.append(known[key])
            quad = [(0, 1, 2), (0, 2, 3)]
            if len(ids) == 4 and (f.loops[1].vert.co - f.loops[3].vert.co).length < (f.loops[0].vert.co - f.loops[2].vert.co).length: quad = [(0, 1, 3), (1, 2, 3)]
            for t in quad if len(ids) == 4 else [(0, i, i + 1) for i in range(1, len(ids) - 1)]: tri.append([ids[i] for i in t])
        bm.free()
        if not tri: return
        co, no, tri = np.array(co), np.array(no), np.array(tri)
        if not self.coarse: co, no, tri = split(co, no, tri, self.edge)
        self.pieces.append((co, no, tri, mat, tone, planes))

    # ---------- shapes ----------

    def blade(self, path, wide, deep, prof=HOLLOW, n=9, face=(0, 0, 1), roll=0.0, mat=GEM, bevel=0.005, tone=None, pace=None, closed=False):
        """A shape along a path that ends in a point where `wide` is 0. `deep` is how thick it is, `face` where its front looks, `roll` degrees that it is that it is turned by."""
        c, w, h, turn = curve(path), along(wide), along(deep), along(roll)
        if self.coarse: n = max(3, n // 2)
        V, faces, sharp, k = [], [], [], len(prof)
        face = unit(np.array(face, float)); rows = []
        for i in range(n + (0 if closed else 1)):
            t = pace(i / n) if pace else i / n; p = c(t); g = unit(c(min(1, t + 0.01)) - c(max(0, t - 0.01)))
            if closed: g = unit(c((t + 0.01) % 1) - c((t - 0.01) % 1))
            s = unit(np.cross(g, face)); o = np.cross(s, g); a = math.radians(turn(t)); s, o = s * math.cos(a) + o * math.sin(a), o * math.cos(a) - s * math.sin(a)
            a, b = w(t), h(t)
            if a < 0.0025 and not closed: rows.append([len(V)] * k); V.append(p); continue
            rows.append(list(range(len(V), len(V) + k))); V += [p + s * u * a + o * v * b for u, v, _ in prof]
        for r, q in zip(rows, rows[1:] + ([rows[0]] if closed else [])):
            for j in range(k):
                l = (j + 1) % k; faces.append((r[j], r[l], q[l], q[j]))
                if prof[j][2] and r[j] != q[j]: sharp.append((r[j], q[j]))
        if not closed:
            for r in (rows[0][::-1], rows[-1]):
                if r[0] != r[1]: faces.append(tuple(r)); sharp += [(r[j], r[(j + 1) % k]) for j in range(k)]
        self.piece(V, faces, sharp, mat, bevel, self.dice.random() if tone is None else tone)

    def hull(self, points, mat=GEM, bevel=0.007, tone=None, clear=True):
        """What is between corners: a stone that was cut, or one that was carved if it isn't `clear`: that shows its own form rather than what is in it."""
        bm = bmesh.new()
        for p in points: bm.verts.new(p)
        r = bmesh.ops.convex_hull(bm, input=bm.verts)
        bmesh.ops.delete(bm, geom=list({v for v in r['geom_interior'] + r['geom_unused'] if isinstance(v, bmesh.types.BMVert)}), context='VERTS')
        bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1.5), verts=bm.verts, edges=bm.edges)
        bm.verts.index_update(); V = [v.co[:] for v in bm.verts]; faces = [tuple(v.index for v in f.verts) for f in bm.faces]; bm.free()
        self.piece(V, faces, True, mat + (16 if clear else 0), bevel, self.dice.random() if tone is None else tone)

    def spear(self, a, b, r, waist=0.4, foot=0.4, n=6, flat=1.0, roll=0.0, face=(0, 0, 1), **more):
        """A crystal that is widest at `waist` and pointed at `b`."""
        a, b = np.array(a, float), np.array(b, float); g = unit(b - a); s = unit(np.cross(g, np.array(face, float))); o = np.cross(s, g)
        ring = lambda t, q: [mix(a, b, t) + (s * math.cos((i + roll) / n * math.tau) + o * math.sin((i + roll) / n * math.tau) * flat) * q for i in range(n)]
        self.hull([*(ring(0, r * foot) if foot else [a]), *ring(waist, r), b], **more)

    def brilliant(self, c, r, way=(0, 0, 1), n=8, table=0.55, crown=0.34, pavilion=0.6, turn=0.0, squash=1.0, **more):
        """A round cut stone that looks `way`."""
        n = min(n, 5) if self.coarse else n; c, g = np.array(c, float), unit(np.array(way, float)); s = unit(np.cross(A(0, 1, 0.01), g)); o = np.cross(g, s)
        ring = lambda z, q, off=0.0: [c + g * z * r + (s * math.cos((i + off) / n * math.tau + turn) + o * squash * math.sin((i + off) / n * math.tau + turn)) * q * r for i in range(n)]
        self.hull([*ring(crown, table), *ring(crown * 0.62, 0.80, 0.5), *ring(0, 1), *ring(0, 0.985, 0.5), *ring(-pavilion * 0.55, 0.5), c - g * pavilion * r], **more)

    def cut(self, c, r, way, n=8, **more):
        """The same with a high crown in three rows of facets, for a stone that is looked at closely."""
        c, g = np.array(c, float), unit(np.array(way, float)); s = unit(np.cross(A(0, 1, 0.01), g)); o = np.cross(g, s)
        ring = lambda z, q, off=0.0: [c + g * z * r + (s * math.cos((i + off) / n * math.tau) + o * math.sin((i + off) / n * math.tau)) * q * r for i in range(n)]
        self.hull([*ring(0.60, 0.36), *ring(0.47, 0.64, 0.5), *ring(0.25, 0.87), *ring(0, 1, 0.5), *ring(-0.42, 0.72), c - g * 0.85 * r], **{'bevel': 0.004, **more})

    def rock(self, c, size, n=12, mat=STONE):
        """A rough stone with broken faces."""
        c, size = np.array(c, float), np.array(size if hasattr(size, '__len__') else [size] * 3, float); d = self.dice
        self.hull([c + unit(A(d.gauss(0, 1), d.gauss(0, 1), d.gauss(0, 1))) * size * d.uniform(0.85, 1.1) for _ in range(n)], mat=mat, bevel=0.008)
    def rubble(self, wide, size, n=5, z=0.12):
        for i in range(n):
            a = mix(-0.35, math.pi + 0.35, (i + 0.5) / n) + self.dice.uniform(-0.1, 0.1); s = size * self.dice.uniform(0.75, 1.25)
            self.rock((math.cos(a) * wide, 0.0, math.sin(a) * wide * 0.55 + z * 0.3), (s, s * 0.7, s * 0.9))

    def sheet(self, place, n=5, m=7, thick=0.008, mat=GEM, bevel=0.0035, tone=None):
        """Thin stone: `place(u, v)` is where its middle is, both running from 0 to 1. What falls together becomes one corner."""
        if self.coarse: n, m = max(2, n // 2), max(3, m // 2)
        P = np.array([[place(i / n, j / m) for i in range(n + 1)] for j in range(m + 1)], float); e = 1e-3
        N = np.zeros_like(P)
        for j in range(m + 1):
            for i in range(n + 1):
                v = max(j / m, 0.05); a = np.subtract(place(min(1, i / n + e), v), place(max(0, i / n - e), v)); b = np.subtract(place(i / n, min(1, v + e)), place(i / n, v - e)); N[j, i] = unit(np.cross(a, b))
        if N[..., 2].sum() < 0: N = -N
        V, known, ids = [], {}, {}
        for side in (1, -1):
            for j in range(m + 1):
                for i in range(n + 1):
                    p = P[j, i] + N[j, i] * side * (thick(i / n, j / m) if callable(thick) else thick) / 2; key = (side, *np.round(P[j, i], 4))
                    if key not in known: known[key] = len(V); V.append(p)
                    ids[side, j, i] = known[key]
        rim = [(0, i) for i in range(n)] + [(j, n) for j in range(m)] + [(m, i) for i in range(n, 0, -1)] + [(j, 0) for j in range(m, 0, -1)]
        faces = [(ids[1, j, i], ids[1, j, i + 1], ids[1, j + 1, i + 1], ids[1, j + 1, i]) for j in range(m) for i in range(n)] + [(ids[-1, j, i], ids[-1, j + 1, i], ids[-1, j + 1, i + 1], ids[-1, j, i + 1]) for j in range(m) for i in range(n)]
        sharp = []
        for a, b in zip(rim, rim[1:] + rim[:1]):
            q = [ids[1, *a], ids[-1, *a], ids[-1, *b], ids[1, *b]]
            if q[0] == q[3]: continue
            faces.append(tuple(q)); sharp += [(q[0], q[3]), (q[1], q[2])]
        self.piece(V, faces, sharp, mat, bevel, self.dice.random() if tone is None else tone)

    def scales(self, path, wide, deep, rows, per, long=0.1, broad=0.45, start=0.0, end=1.0, arc=170, face=(0, 0, 1), lift=0.014, mat=GEM, prof=HOLLOW):
        """Rows of them round a body along a path, each lying on the next: they point the way the path comes from."""
        c, w, h, k = curve(path), along(wide), along(deep), along(long)
        for r in range(rows):
            t = mix(end, start, r / max(1, rows - 1)); p = c(t); way = unit(c(max(0, t - 0.01)) - c(min(1, t + 0.01))); s = unit(np.cross(way, np.array(face, float))); o = np.cross(s, way); count = per[r] if hasattr(per, '__len__') else per
            for i in range(count):
                a = math.radians(((i + 0.5) / count - 0.5 + (0.25 / count if r % 2 else -0.25 / count)) * arc); out = unit(s * math.sin(a) / max(1e-3, w(t)) + o * math.cos(a) / max(1e-3, h(t))); q = p + s * math.sin(a) * w(t) + o * math.cos(a) * h(t); l = k(t)
                self.blade([q - way * l * 0.35 - out * lift, q + way * l * 0.25 + out * lift * 0.8, q + way * l * 0.8 + out * lift * 1.3], [l * broad * 0.6, l * broad, l * broad * 0.85, 0], [0.008, 0.014, 0.012, 0], prof=prof, n=6, face=out, bevel=0.0035, mat=mat)

    def rings(self, path, wide, deep, n, sides=7, face=(0, 0, 1), bulge=1.12, start=0.0, end=1.0, **more):
        """A body of stones that were cut to follow each other along a path, each with a girdle round its middle."""
        c, w, h = curve(path), along(wide), along(deep)
        for i in range(n):
            points = []
            for t, k, off in ((i / n, 0.88, 0), ((i + 0.5) / n, bulge, 0.5), ((i + 1) / n, 0.88, 0)):
                t = mix(start, end, t); p = c(t); way = unit(c(min(1, t + 0.01)) - c(max(0, t - 0.01))); s = unit(np.cross(way, np.array(face, float))); o = np.cross(s, way)
                points += [p + s * math.cos((j + off) / sides * math.tau + 0.2) * w(t) * k + o * math.sin((j + off) / sides * math.tau + 0.2) * h(t) * k for j in range(sides)]
            self.hull(points, **{'bevel': 0.004, **more})
    def fan(self, c, a0, a1, n, long, w, deep=0.4, bend=0, z=0.0, up=0.02, **more):
        """Blades that spread from a place, as in a fin or a wing: `long` and `w` along them."""
        l, q, c = along(long), along(w), np.array(c, float)
        for i in range(n):
            k = i / max(1, n - 1); a = mix(a0, a1, k); r = l(k); p = c + A(0, 0, 0.006 * (i % 2))
            self.blade([p, polar(a + bend, r * 0.5, p) + A(0, 0, up + z * 0.5), polar(a, r, p) + A(0, 0, z)], [q(k) * 0.5, q(k), 0], [q(k) * deep * 0.6, q(k) * deep, 0], **{'n': 7, 'bevel': 0.0035, **more})

    def ball(self, c, r, mat=GEM, tone=0.5, fine=None, shape=None):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=fine or (2 if self.coarse else 4), radius=1)
        V = np.array([v.co[:] for v in bm.verts]); bm.verts.index_update(); faces = [tuple(v.index for v in f.verts) for f in bm.faces]; bm.free()
        if shape: V = shape(V)
        self.piece(V * r + np.array(c, float), faces, [], mat, 0, tone)


def rot(x=0.0, y=0.0, z=0.0):
    x, y, z = map(math.radians, (x, y, z)); c, s = math.cos, math.sin
    return (np.array([[c(z), -s(z), 0], [s(z), c(z), 0], [0, 0, 1]]) @ np.array([[c(y), 0, s(y)], [0, 1, 0], [-s(y), 0, c(y)]]) @ np.array([[1, 0, 0], [0, c(x), -s(x)], [0, s(x), c(x)]]))

def split(V, N, T, most):
    """Halves long edges until none is left, the same in both faces beside one, so that no gap opens."""
    for _ in range(6):
        e = np.stack([T, np.roll(T, -1, 1)], -1); far = np.linalg.norm(V[e[..., 0]] - V[e[..., 1]], axis=-1) > most
        if not far.any(): break
        mid, out, V, N = {}, [], list(V), list(N)
        def half(i, j):
            k = (min(i, j), max(i, j))
            if k not in mid: mid[k] = len(V); V.append((V[i] + V[j]) / 2); N.append(unit(N[i] + N[j]))
            return mid[k]
        for (a, b, c), (x, y, z) in zip(T, far):
            count = int(x) + int(y) + int(z)
            if count == 0: out.append((a, b, c)); continue
            if count == 3:
                p, q, r = half(a, b), half(b, c), half(c, a); out += [(a, p, r), (p, b, q), (r, q, c), (p, q, r)]; continue
            # Turned, so that the first edge is the one that is cut, or the last the one that is not.
            while not (x and (count == 1 or y)): a, b, c, x, y, z = b, c, a, y, z, x
            p = half(a, b)
            if count == 1: out += [(a, p, c), (p, b, c)]
            else: q = half(b, c); out += [(p, b, q), (a, p, q), (a, q, c)]
        V, N, T = np.array(V), np.array(N), np.array(out)
    return V, N, T


# ---------- light ----------

# Where the window is, as the gem has it that leans back: a little more from the side and the front than the sun of the board, which it stands for.
def window(lean):
    c, s = math.cos(-lean), math.sin(-lean); x, y, z = unit(A(-0.76, 0.62, 0.13))
    return A(x, c * y - s * z, s * y + c * z)
def eye(lean):
    c, s = math.cos(-lean), math.sin(-lean); y, z = math.sin(1.1), math.cos(1.1)
    return A(0, c * y - s * z, s * y + c * z)
def sphere(n):
    i = np.arange(n) + 0.5; y = 1 - 2 * i / n; r = np.sqrt(1 - y * y); a = i * 2.39996323
    return np.stack([np.cos(a) * r, y, np.sin(a) * r], -1)

clearly = lambda M: ~np.isin(M[:, 0] % 16, (STONE, GOLD))
def bake(gem, lean=-0.62, rays=56):
    V, N, T, M, at = [], [], [], [], 0
    stones, wide = [], []
    for co, no, tri, mat, tone, planes in gem.pieces:
        if planes and len(stones) < 255: stones.append(planes); wide.append(float(np.linalg.svd(co - co.mean(0), compute_uv=False)[1] / len(co) ** 0.5 * 1.5))
        V.append(co); N.append(no); T.append(tri + at); M.append(np.tile([mat, tone, len(stones) if planes else 0], (len(co), 1))); at += len(co)
    V, N, T, M = map(np.concatenate, (V, N, T, M))
    clear = np.array([1, 6, 6, 1, 1, 0.1, 1, 1])[M[T[:, 0], 0].astype(int) % 16]
    tree = BVHTree.FromPolygons(V.tolist(), T.tolist(), all_triangles=True)
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    cast = tree.ray_cast
    def through(p, d, reach=3.0):
        """How much stone is on the way, and whether it began inside of it."""
        hits, x, far = [], p, 0.0
        for _ in range(40):
            _, _, k, s = cast(x, d, reach - far)
            if k is None: break
            far += s; f = fn[k]; hits.append((far, 1 if f[0] * d.x + f[1] * d.y + f[2] * d.z < 0 else -1, clear[k])); far += 2e-5; x = p + d * far
        depth = -sum(h[1] for h in hits); inside = depth > 0; path, last = 0.0, 0.0
        for s, way, ok in hits:
            if depth > 0: path += (s - last) * ok
            last = s; depth += way
        return path, inside
    look = eye(lean); e1 = unit(np.cross(look, A(1, 0, 0)))
    sky = sphere(rays * 2); sun = window(lean)
    s1 = unit(np.cross(sun, A(0, 1, 0))); s2 = np.cross(s1, sun)
    beams = [Vector(unit(sun + (s1 * math.cos(a) + s2 * math.sin(a)) * r)) for a, r in ((0.4, 0.03), (2.5, 0.12), (4.6, 0.12), (0.4, 0.14))]
    out = np.zeros((len(V), 4)); buried = np.zeros(len(V), bool)
    for i, (p, n) in enumerate(zip(V, N)):
        q = Vector(p + n * 7e-4); nv = Vector(n)
        ways = [through(q, b) for b in beams]; buried[i] = ways[0][1] and ways[1][1]
        if buried[i]: out[i] = (0, 1, 1, 1); continue
        light = np.mean([math.exp(-w * 7) for w, _ in ways])
        open_, all_, d = 0.0, 0.0, sky @ n
        for k in np.flatnonzero(d > 0.05):
            hit = cast(q, Vector(sky[k]), 0.5)[3]; w = d[k]; all_ += w; open_ += w * (1 if hit is None else 0.55 * (hit / 0.5) ** 1.5)
        # Along the eye's line, bent a little as it goes in, and to the sides of it, so that no seam shows.
        deep = np.mean([through(Vector(p - n * 7e-4), Vector(unit(-look - n * 0.45 + A(x, 0, 0) + e1 * y)))[0] for x, y in ((0, 0.04), (0.05, -0.03), (-0.05, -0.03))])
        far = 1.0
        if gem.hearts:
            c = min((h[0] for h in gem.hearts), key=lambda c: np.linalg.norm(c - p)); w = c - p; far = through(q, Vector(unit(w)), float(np.linalg.norm(w)))[0]
        out[i] = (open_ / all_, min(1, -math.log(max(light, 1e-3)) / 7), min(1, deep / 0.5), min(1, far / 0.5))
    # What is just under another piece goes by what is beside it, a little darker.
    done = ~buried
    for _ in range(2):
        add, count = np.zeros_like(out), np.zeros(len(V))
        for a, b in ((0, 1), (1, 2), (2, 0), (1, 0), (2, 1), (0, 2)): w = done[T[:, b]]; np.add.at(add, T[w, a], out[T[w, b]]); np.add.at(count, T[w, a], 1)
        new = ~done & (count > 0); out[new] = add[new] / count[new, None] * A(0.10, 1, 1, 1) + A(0, 0.16, 0.05, 0.1); done |= new
    keep = ~buried[T].all(1)
    T = T[keep]; used = np.full(len(V), -1); order = []
    for k in T.ravel():
        if used[k] < 0: used[k] = len(order); order.append(k)
    # Where it may sparkle: in the open, far from each other, on corners first.
    free = np.flatnonzero(done & (out[:, 0] > 0.62) & (N @ look > 0.15) & clearly(M)); glints = []
    if len(free):
        score = V[free] @ A(0, 0.4, 0) + np.linalg.norm(V[free] - V.mean(0), axis=1); k = int(score.argmax()); near = np.full(len(free), 9.0)
        for _ in range(10):
            glints.append([round(float(x), 3) for x in V[free[k]]]); near = np.minimum(near, np.linalg.norm(V[free] - V[free[k]], axis=1)); k = int((near * (0.6 + 0.4 * out[free, 0])).argmax())
    hearts = [[round(float(x), 3) for x in (*c, r, f)] for c, r, f in gem.hearts[:2]]
    return dict(said=dict(hearts=hearts), glints=glints, stones=stones, wide=wide, V=V[order], N=N[order], M=M[order], L=out[order], T=used[T])


def pack(models):
    """Every row of numbers as steps from one to the next, which gzip makes small, and corners of triangles by how long ago each was new. The names and sizes go into a JSON."""
    info, blob = {}, []
    for name, m in models.items():
        V, N, L, M, T = m['V'], m['N'], m['L'], m['M'], m['T']
        lo, hi = V.min(0), V.max(0); size = float((hi - lo).max())
        p = np.round((V - lo) / size * 8191).astype(np.int64)
        n = N / np.abs(N).sum(1, keepdims=True); o = np.where(n[:, 2:3] < 0, (1 - np.abs(n[:, [1, 0]])) * np.where(n[:, :2] < 0, -1, 1), n[:, :2])
        o = np.round(o * 255).astype(np.int64)
        b = np.round(np.clip(np.column_stack([np.sqrt(L[:, 0]), np.sqrt(L[:, 1]), np.sqrt(L[:, 2]), np.sqrt(L[:, 3]), M[:, 0] / 255, M[:, 1], M[:, 2] / 255]), 0, 1) * 255).astype(np.int64)
        # Finer steps than these can't be seen, and only cost bytes. The simple shapes are never near.
        fine, far = (4, 1) if '~' not in name else (12, 8)
        b[:, :4] = np.round(b[:, :4] / fine).clip(0, 255 // fine) * fine; b[:, 5] = b[:, 5] // 8 * 8; p, o = p // far * far, (np.round(o / far).astype(np.int64) * far).clip(-255, 255)
        row = []; cut = np.round(np.clip([q for one in m['stones'] for q in one] or np.zeros((0, 4)), -1.99, 1.99) * 16384).astype(np.int64)
        for a, half in [(p, True), (o, True), (b, False), (None, True), (cut, True)]:
            if a is None: t = T.ravel().astype(np.int64); new = np.maximum.accumulate(np.concatenate([[-1], t[:-1]])) + 1; d = new - t; row += [(d & 255).astype(np.uint8).tobytes(), (d >> 8).astype(np.uint8).tobytes()]; continue
            for c in a.T:
                d = np.diff(c, prepend=0); d = ((d + 32768) & 0xffff) - 32768; d = ((d << 1) ^ (d >> 63)) & 0xffff if half else d & 0xff
                # Low and high bytes apart.
                row += [(d & 255).astype(np.uint8).tobytes(), (d >> 8).astype(np.uint8).tobytes()] if half else [d.astype(np.uint8).tobytes()]
        if len(V) > 65535: raise ValueError(name)
        info[name] = dict(vertices=len(V), index=T.size, low=[round(float(x), 5) for x in lo], size=round(size, 5), stones=[[len(one), round(r, 2)] for one, r in zip(m['stones'], m['wide'])], **m['said']); blob.append(b''.join(row))
    return info, b''.join(blob)
