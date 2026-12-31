"""Sculpting with distance fields in numpy, meshed by OpenVDB, baked by Cycles.

A Sculpt is a list of parts (a distance function, a colour, a mask). `finish` meshes it finely, makes a low copy with UVs
and bakes the fine one onto it: colour, occlusion and curvature, masks, normals in object space. The raw maps go
to build/art/nexus/parts/<name>.npz; pack.py paints them and lays them into atlases. Each has a simple copy too, on the same maps,
for when it is small on the screen.
"""
import math, os, sys
sys.dont_write_bytecode = True
import bpy, bmesh
import numpy as np
import openvdb

OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../build/art/nexus/parts'))
os.makedirs(OUT, exist_ok=True)
F = np.float32

# ---------- noise ----------

def _hash(x, y, z, seed):
    h = (x.astype(np.uint32) * np.uint32(374761393)) ^ (y.astype(np.uint32) * np.uint32(668265263)) ^ (z.astype(np.uint32) * np.uint32(2147483647 - 5)) ^ np.uint32((seed * 144269 + 77) & 0xffffffff)
    h = (h ^ (h >> np.uint32(13))) * np.uint32(1274126177)
    h = (h ^ (h >> np.uint32(16))) * np.uint32(2246822519)
    return ((h ^ (h >> np.uint32(13))) & np.uint32(0xffffff)).astype(F) / F(0xffffff)

def noise(P, freq=1.0, seed=0, octaves=1):
    """Smooth value noise, -1 to 1."""
    total, amp, norm = 0, 1.0, 0.0
    for o in range(octaves):
        q = P * F(freq * 2 ** o) + F(17.3 * o)
        i = np.floor(q).astype(np.int32)
        f = q - i
        f = f * f * f * (f * (f * 6 - 15) + 10)
        x, y, z = i[..., 0], i[..., 1], i[..., 2]
        fx, fy, fz = f[..., 0], f[..., 1], f[..., 2]
        h = lambda a, b, c: _hash(x + a, y + b, z + c, seed + o)
        a = h(0, 0, 0) * (1 - fx) + h(1, 0, 0) * fx
        b = h(0, 1, 0) * (1 - fx) + h(1, 1, 0) * fx
        c = h(0, 0, 1) * (1 - fx) + h(1, 0, 1) * fx
        d = h(0, 1, 1) * (1 - fx) + h(1, 1, 1) * fx
        total = total + amp * (((a * (1 - fy) + b * fy) * (1 - fz) + (c * (1 - fy) + d * fy) * fz) * 2 - 1)
        norm += amp
        amp *= 0.5
    return total / F(norm)

def voronoi(P, freq=1.0, seed=0, jitter=0.9):
    """Distance to the nearest and second nearest point, and a random number of the nearest."""
    q = P * F(freq)
    i = np.floor(q).astype(np.int32)
    f1 = np.full(q.shape[:-1], 9, F); f2 = f1.copy(); who = np.zeros(q.shape[:-1], F)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                x, y, z = i[..., 0] + a, i[..., 1] + b, i[..., 2] + c
                px = x + 0.5 + jitter * (_hash(x, y, z, seed) - 0.5)
                py = y + 0.5 + jitter * (_hash(x, y, z, seed + 1) - 0.5)
                pz = z + 0.5 + jitter * (_hash(x, y, z, seed + 2) - 0.5)
                d = np.sqrt((q[..., 0] - px) ** 2 + (q[..., 1] - py) ** 2 + (q[..., 2] - pz) ** 2)
                near = d < f1
                f2 = np.where(near, f1, np.minimum(f2, d))
                who = np.where(near, _hash(x, y, z, seed + 3), who)
                f1 = np.where(near, d, f1)
    return f1, f2, who

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

# ---------- shapes: functions of points that answer distances ----------

def rot(x=0.0, y=0.0, z=0.0):
    """Degrees; the matrix that turns the shape."""
    x, y, z = map(math.radians, (x, y, z))
    X = np.array([[1, 0, 0], [0, math.cos(x), -math.sin(x)], [0, math.sin(x), math.cos(x)]])
    Y = np.array([[math.cos(y), 0, math.sin(y)], [0, 1, 0], [-math.sin(y), 0, math.cos(y)]])
    Z = np.array([[math.cos(z), -math.sin(z), 0], [math.sin(z), math.cos(z), 0], [0, 0, 1]])
    return (Z @ Y @ X).astype(F)

def at(c, R=None):
    c = np.array(c, F)
    if R is None: return lambda P: P - c
    return lambda P: (P - c) @ R      # the inverse of a rotation is its transpose

length = lambda v: np.sqrt((v * v).sum(-1))

def box(c, half, r=0.03, R=None, taper=0.0, bulge=0.0):
    """Rounded box. `taper` narrows the top by that share."""
    to, h = at(c, R), np.array(half, F)
    def f(P):
        q = to(P)
        if taper or bulge:
            t = np.clip(q[..., 2] / h[2], -1, 1)
            s = 1 - taper * (t * 0.5 + 0.5) + bulge * (1 - t * t)
            q = np.stack([q[..., 0] / s, q[..., 1] / s, q[..., 2]], -1)
        d = np.abs(q) - (h - F(r))
        return length(np.maximum(d, 0)) + np.minimum(d.max(-1), 0) - F(r)
    return f

def ball(c, radii, R=None):
    to, r = at(c, R), np.array(radii if hasattr(radii, '__len__') else (radii,) * 3, F)
    def f(P):
        q = to(P)
        k0 = length(q / r); k1 = length(q / (r * r))
        return np.where(k1 > 1e-6, k0 * (k0 - 1) / np.maximum(k1, 1e-6), -r.min())
    return f

def limb(a, b, ra, rb):
    a, b = np.array(a, F), np.array(b, F)
    ab = b - a; ll = float((ab * ab).sum()) or 1e-9
    def f(P):
        t = np.clip(((P - a) @ ab) / F(ll), 0, 1)
        return length(P - a - t[..., None] * ab) - (F(ra) + (F(rb) - F(ra)) * t)
    return f

def tube(points, radii, k=0.02):
    """A bent limb through points; `radii` one for each."""
    fs = [limb(points[i], points[i + 1], radii[i], radii[i + 1]) for i in range(len(points) - 1)]
    def f(P):
        d = fs[0](P)
        for g in fs[1:]: d = smin(d, g(P), k)
        return d
    return f

def curve(fn, n=10):
    return [fn(i / (n - 1)) for i in range(n)]

def ring(c, R0, r, R=None, squash=1.0):
    to = at(c, R)
    def f(P):
        q = to(P)
        a = np.sqrt(q[..., 0] ** 2 + q[..., 1] ** 2) - F(R0)
        return np.sqrt(a * a + (q[..., 2] / F(squash)) ** 2) - F(r)
    return f

def drum(c, radius, half, r=0.03, R=None, sides=0, taper=0.0, turn=0.0):
    """Cylinder, or prism with `sides`, with rounded edges."""
    to = at(c, R)
    def f(P):
        q = to(P)
        rad = np.sqrt(q[..., 0] ** 2 + q[..., 1] ** 2)
        if sides:
            a = np.arctan2(q[..., 1], q[..., 0]) + F(math.radians(turn))
            s = F(2 * math.pi / sides)
            a = np.abs(np.mod(a + s / 2, s) - s / 2)
            rad = rad * np.cos(a)
        if taper: rad = rad / (1 - taper * (np.clip(q[..., 2] / F(half), -1, 1) * 0.5 + 0.5))
        d = np.stack([rad - F(radius - r), np.abs(q[..., 2]) - F(half - r)], -1)
        return length(np.maximum(d, 0)) + np.minimum(d.max(-1), 0) - F(r)
    return f

def slab(outline, c, half, r=0.02, R=None):
    """An outline (list of 2D points, counterclockwise) in the xz plane, `half` thick along y."""
    to, pts = at(c, R), np.array(outline, F)
    def f(P):
        q = to(P)
        x, z = q[..., 0], q[..., 2]
        d = np.full(x.shape, 1e9, F); s = np.ones(x.shape, F)
        n = len(pts)
        for i in range(n):
            a, b = pts[i], pts[i - 1]
            e = b - a; wx, wz = x - a[0], z - a[1]
            t = np.clip((wx * e[0] + wz * e[1]) / (e @ e), 0, 1)
            d = np.minimum(d, (wx - e[0] * t) ** 2 + (wz - e[1] * t) ** 2)
            c1, c2, c3 = z >= a[1], z < b[1], e[0] * wz > e[1] * wx
            s = np.where((c1 & c2 & c3) | (~c1 & ~c2 & ~c3), -s, s)
        dd = np.stack([s * np.sqrt(d) + F(r), np.abs(q[..., 1]) - F(half - r)], -1)
        return length(np.maximum(dd, 0)) + np.minimum(dd.max(-1), 0) - F(r)
    return f

def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / F(k), 0, 1)
    return b * (1 - h) + a * h - F(k) * h * (1 - h)

def hollow(f, g):
    return lambda P: np.maximum(f(P), -g(P))
def both(f, g):
    return lambda P: np.maximum(f(P), g(P))

def rough(f, amp=0.012, freq=6, seed=0, octaves=2):
    """Lumps, near the surface only."""
    def g(P):
        d = f(P)
        near = np.abs(d) < amp * 3 + 0.03
        d = d.copy(); d[near] += F(amp) * noise(P[near], freq, seed, octaves)
        return d
    return g

def hewn(f, amp=0.02, freq=5, seed=0):
    """Broad flat chips, as struck with a chisel."""
    def g(P):
        d = f(P)
        near = np.abs(d) < amp * 3 + 0.03
        d = d.copy()
        f1, f2, who = voronoi(P[near] + F(0.08) * noise(P[near], freq * 1.5, seed + 5)[..., None], freq, seed)
        d[near] += F(amp) * (who * 1.1 - 0.35) * smooth(0.02, 0.3, f2 - f1) + F(amp * 0.25) * noise(P[near], freq * 3, seed + 9)
        return d
    return g

# ---------- the sculpture ----------

class Part:
    def __init__(s, f, lo, hi, color, mask, k, cut, rig, vary): s.f, s.lo, s.hi, s.color, s.mask, s.k, s.cut, s.rig, s.vary = f, np.array(lo, F), np.array(hi, F), color, mask, k, cut, rig, vary

class Sculpt:
    def __init__(self, name, lo, hi, voxel=0.007):
        self.name, self.voxel = name, voxel
        self.lo, self.hi = np.array(lo, F), np.array(hi, F)
        self.parts = []
        self.grounded = True

    def add(self, f, color=(0.5, 0.5, 0.5), mask=(0, 0, 0), k=0.0, cut=False, rig=None, vary=0.06, lo=None, hi=None):
        """`mask`: how much of the copy's colour it takes, glow, gloss. `k` melts it into what is there. `rig` names a joint."""
        self.parts.append(Part(f, self.lo if lo is None else lo, self.hi if hi is None else hi, color, mask, k, cut, rig, vary))
        return self

    def near(self, c, r):
        c = np.array(c, F); return dict(lo=np.maximum(c - F(r), self.lo), hi=np.minimum(c + F(r), self.hi))

    def field(self):
        n = np.ceil((self.hi - self.lo) / self.voxel).astype(int) + 1
        D = np.full(n, 0.4, F)
        axes = [self.lo[i] + np.arange(n[i], dtype=F) * F(self.voxel) for i in range(3)]
        for p in self.parts:
            a = np.maximum(np.floor((p.lo - self.lo) / self.voxel).astype(int), 0); b = np.minimum(np.ceil((p.hi - self.lo) / self.voxel).astype(int) + 1, n)
            s = tuple(slice(a[i], b[i]) for i in range(3))
            if any(b <= a): continue
            P = np.stack(np.meshgrid(*[axes[i][s[i]] for i in range(3)], indexing='ij'), -1)
            d = p.f(P).astype(F)
            if p.cut:
                # A groove: smooth maximum with the inverse.
                D[s] = -smin(-D[s], d, p.k)
            else: D[s] = smin(D[s], d, p.k)
        # Nothing open at the walls.
        D[0], D[-1], D[:, 0], D[:, -1], D[:, :, 0], D[:, :, -1] = (0.4,) * 6
        return D

    def paint(self, V):
        """Colour, mask and rig of points on the surface."""
        n = len(V)
        color = np.zeros((n, 3), F); mask = np.zeros((n, 3), F); weight = np.zeros(n, F)
        near = np.full(n, 9, F); ds = []
        for p in self.parts:
            inside = ((V >= p.lo - 0.02) & (V <= p.hi + 0.02)).all(-1)
            d = np.full(n, 9, F)
            if inside.any(): d[inside] = np.abs(p.f(V[inside])) if p.cut else p.f(V[inside])
            ds.append(d)
            near = np.minimum(near, np.where(p.cut, d + 0.002, d))
        for i, (p, d) in enumerate(zip(self.parts, ds)):
            if p.cut and p.color is None: continue
            w = np.exp(-np.maximum(d - near, 0) / F(max(0.003, p.k * 0.22))) + F(1e-6)
            c = p.color(V) if callable(p.color) else np.broadcast_to(np.array(p.color, F), (n, 3))
            if p.vary: c = c * (1 + F(p.vary) * noise(V, 7, i * 13 + 1, 2))[:, None]
            m = p.mask(V) if callable(p.mask) else np.array(p.mask, F)
            color += w[:, None] * c; mask += w[:, None] * m; weight += w
        return color / weight[:, None], mask / weight[:, None], ds

    def finish(self, size=512, tris=2000, joints=None, pull=0.05, plane=None, samples=32, sharp=78, far=None):
        """`plane`: bakes onto a flat rectangle (x0, y0, x1, y1) from above in place of a low copy."""
        if far is None: far = max(90, tris // 5)
        D = self.field()
        V, T = mesh_of(D, self.lo, self.voxel)
        color, mask, _ = self.paint(V)
        broad = sample(blur(D, max(2, round(0.03 / self.voxel))), self.lo, self.voxel, V)
        fine = sample(blur(D, max(1, round(0.011 / self.voxel))), self.lo, self.voxel, V)
        # Over 0 on edges, under it in hollows.
        curve = np.stack([np.clip(0.5 + fine * 60, 0, 1), np.clip(0.5 + broad * 22, 0, 1)], -1)
        clear()
        high = add_mesh('high', V, T)
        attribute(high, 'Col', color); attribute(high, 'Mask', mask); attribute(high, 'Curve', np.concatenate([curve, np.zeros((len(V), 1), F)], -1))
        if plane:
            x0, y0, x1, y1 = plane
            low = add_mesh('low', np.array([[x0, y0, self.hi[2]], [x1, y0, self.hi[2]], [x1, y1, self.hi[2]], [x0, y1, self.hi[2]]], F), np.array([[0, 1, 2], [0, 2, 3]]))
            layer = low.data.uv_layers.new(name='UV')
            for loop, uv in zip(layer.data, [(0, 0), (1, 0), (1, 1), (0, 0), (1, 1), (0, 1)]): loop.uv = uv
            pull = 0.001; reach = float(self.hi[2] - self.lo[2]) + 0.1
        else:
            low = high.copy(); low.data = high.data.copy(); low.name = 'low'; bpy.context.collection.objects.link(low)
            only(low)
            m = low.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, tris / len(T))
            bpy.ops.object.modifier_apply(modifier='d')
            bpy.ops.object.shade_smooth()
            # What rests on the ground is never seen.
            bm = bmesh.new(); bm.from_mesh(low.data); floor = float(V[:, 2].min()) + self.voxel * 2.5
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if self.grounded and f.normal.z < -0.6 and f.calc_center_median().z < floor], context='FACES')
            bm.to_mesh(low.data); bm.free()
            bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.uv.smart_project(angle_limit=math.radians(sharp), island_margin=0.012, area_weight=0.3)
            bpy.ops.object.mode_set(mode='OBJECT')
            reach = pull * 2.2
        maps = bake(high, low, size, pull, reach, samples, 0 if plane else 6)
        def arrays():
            me = low.data
            me.calc_loop_triangles()
            nl = len(me.loops)
            co = np.empty(len(me.vertices) * 3, F); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
            vi = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', vi)
            uv = np.empty(nl * 2, F); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
            tl = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', tl)
            rig = self.rigging(co, joints) if joints else np.zeros((len(co), 6), F)
            full = np.concatenate([co[vi], uv, rig[vi]], -1)
            keep, inverse = np.unique(np.round(full, 5), axis=0, return_inverse=True)
            return keep.astype(F), inverse.reshape(-1)[tl].astype(np.uint32)
        maps['vertices'], maps['index'] = arrays()
        count = len(maps['index']) // 3
        if far and not plane:
            only(low)
            m = low.modifiers.new('far', 'DECIMATE'); m.ratio = min(1, far / count)
            bpy.ops.object.modifier_apply(modifier='far')
            maps['far_vertices'], maps['far_index'] = arrays()
        np.savez(os.path.join(OUT, self.name + '.npz'), **maps)
        print(f'MADE {self.name}: fine {len(T)}, low {count}, far {len(maps["far_index"]) // 3 if "far_index" in maps else 0} triangles, map {size}', flush=True)

    def rigging(self, V, joints):
        """Pivot xyz, sort, phase, weight. `joints`: name -> (pivot, sort, phase, how soft)."""
        _, _, ds = self.paint(V)
        body = np.full(len(V), 9, F); by = {}
        for p, d in zip(self.parts, ds):
            if p.cut: continue
            if p.rig is None: body = np.minimum(body, d)
            else: by[p.rig] = np.minimum(by.get(p.rig, 9), d)
        out = np.zeros((len(V), 6), F); best = np.full(len(V), 9, F)
        for name, d in by.items():
            pivot, sort, phase, soft = joints[name]
            w = smooth(-soft, soft, body - d)
            # Whichever is nearest: where legs stand close together several are nearer than the body.
            take = d < best
            out[take, :3] = pivot; out[take, 3] = sort; out[take, 4] = phase; out[take, 5] = w[take]; best = np.minimum(best, d)
        return out

# ---------- from field to mesh ----------

def mesh_of(D, lo, voxel):
    g = openvdb.FloatGrid(0.4); g.copyFromArray(D)
    P, T, Q = g.convertToPolygons(isovalue=0.0, adaptivity=0.0)
    T = np.concatenate([T, Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]) if len(T) else np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]])
    P = (P * voxel + lo).astype(F)
    # Outwards: the volume has to be positive.
    if np.einsum('ij,ij->', P[T[:, 0]].astype(np.float64), np.cross(P[T[:, 1]], P[T[:, 2]]).astype(np.float64)) < 0: T = T[:, ::-1]
    return P, T.astype(np.int32)

def blur(D, r):
    for axis in range(3):
        for _ in range(2):
            pad = [(0, 0)] * 3; pad[axis] = (r + 1, r)
            c = np.cumsum(np.pad(D, pad, 'edge'), axis, dtype=np.float64)
            n = D.shape[axis]
            hi = np.take(c, range(2 * r + 1, 2 * r + 1 + n), axis); lo = np.take(c, range(0, n), axis)
            D = ((hi - lo) / (2 * r + 1)).astype(F)
    return D

def sample(D, lo, voxel, V):
    q = (V - lo) / F(voxel); i = np.clip(np.floor(q).astype(int), 0, np.array(D.shape) - 2); f = q - i
    x, y, z = i.T; a, b, c = f.T; out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                out = out + D[x + dx, y + dy, z + dz] * (a if dx else 1 - a) * (b if dy else 1 - b) * (c if dz else 1 - c)
    return out.astype(F)

def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def only(o):
    for x in bpy.context.view_layer.objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o

def add_mesh(name, V, T):
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(V)); me.vertices.foreach_set('co', V.ravel())
    me.loops.add(len(T) * 3); me.loops.foreach_set('vertex_index', T.ravel().astype(np.int32))
    me.polygons.add(len(T)); me.polygons.foreach_set('loop_start', np.arange(0, len(T) * 3, 3, dtype=np.int32))
    me.polygons.foreach_set('use_smooth', np.ones(len(T), bool))
    me.update(calc_edges=True); me.validate()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    return o

def attribute(o, name, values):
    a = o.data.attributes.new(name, 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', values.astype(F).ravel())

def bake(high, low, size, pull, reach, samples, margin=6):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.use_denoising = False
    s.world = bpy.data.worlds.new('w'); s.view_settings.view_transform = 'Raw'
    m = bpy.data.materials.new('high'); m.use_nodes = True
    t = m.node_tree; t.nodes.clear()
    out = t.nodes.new('ShaderNodeOutputMaterial'); em = t.nodes.new('ShaderNodeEmission'); t.links.new(em.outputs[0], out.inputs[0])
    attr = {}
    for n in ('Col', 'Mask', 'Curve'):
        a = t.nodes.new('ShaderNodeAttribute'); a.attribute_name = n; attr[n] = a
    ao = t.nodes.new('ShaderNodeAmbientOcclusion'); ao.samples = 8; ao.inputs['Distance'].default_value = 0.35
    sep = t.nodes.new('ShaderNodeSeparateXYZ'); t.links.new(attr['Curve'].outputs['Vector'], sep.inputs[0])
    com = t.nodes.new('ShaderNodeCombineXYZ'); t.links.new(ao.outputs['AO'], com.inputs[0]); t.links.new(sep.outputs[0], com.inputs[1]); t.links.new(sep.outputs[1], com.inputs[2])
    high.data.materials.clear(); high.data.materials.append(m)
    lm = bpy.data.materials.new('low'); lm.use_nodes = True
    img = bpy.data.images.new('bake', size, size, float_buffer=True, alpha=True); img.colorspace_settings.name = 'Non-Color'
    tex = lm.node_tree.nodes.new('ShaderNodeTexImage'); tex.image = img; lm.node_tree.nodes.active = tex
    low.data.materials.clear(); low.data.materials.append(lm)
    only(low); high.select_set(True); bpy.context.view_layer.objects.active = low
    b = s.render.bake; b.use_selected_to_active = True; b.cage_extrusion = pull; b.max_ray_distance = reach; b.margin = margin; b.margin_type = 'EXTEND'
    b.normal_space = 'OBJECT'; b.normal_r, b.normal_g, b.normal_b = 'POS_X', 'POS_Z', 'NEG_Y'      # to y up
    def run(kind, count):
        s.cycles.samples = count
        bpy.ops.object.bake(type=kind, use_clear=True)
        px = np.empty(size * size * 4, F); img.pixels.foreach_get(px)
        return px.reshape(size, size, 4)
    result = {}
    for name, socket, count in (('color', attr['Col'].outputs['Color'], 4), ('mask', attr['Mask'].outputs['Color'], 4), ('shade', com.outputs[0], samples)):
        t.links.new(socket, em.inputs[0]); result[name] = run('EMIT', count).astype(np.float16)
    result['normal'] = run('NORMAL', 4).astype(np.float16)
    return result
