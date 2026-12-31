"""Gem cuts as lists of facet planes. A stone is what lies inside all of them, so the page can trace light through it exactly.

Local space: the girdle lies in z = 0 with a half width of about 0.5, the table looks along +z. A plane is (nx, ny, nz, d),
and inside is n . p <= d. Pure Python: Blender imports this for the settings, build.py writes it to cuts.json.
"""
import math
import random

TAU = math.tau


def norm(v):
    l = math.sqrt(sum(c * c for c in v))
    return tuple(c / l for c in v)


def sub(a, b): return tuple(x - y for x, y in zip(a, b))
def dot(a, b): return sum(x * y for x, y in zip(a, b))
def cross(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def through(a, b, c):
    """The plane through three points, looking away from the middle of the stone."""
    n = norm(cross(sub(b, a), sub(c, a)))
    d = dot(n, a)
    if d < 0:
        n, d = tuple(-x for x in n), -d
    return (*n, d)


# ---- Outlines: radius by angle -------------------------------------------------------------------------------------
def round_(a): return 0.5
def cushion(a):
    p = 3.0
    return 0.47 / (abs(math.cos(a)) ** p + abs(math.sin(a)) ** p) ** (1 / p)
def oval(a):
    x, y = 0.55, 0.43
    return x * y / math.hypot(y * math.cos(a), x * math.sin(a))
def marquise(a):
    # Two arcs that meet in points at the front and the back (y).
    long, wide = 0.66, 0.34
    r = (long * long + wide * wide) / (2 * wide)
    off = r - wide
    c, s = abs(math.cos(a)), math.sin(a)
    # |p + (off, 0)| = r
    return -off * c + math.sqrt(off * off * c * c - off * off + r * r)
def pear(a):
    # Round at the back, a point at the front (-y).
    c, s = math.cos(a), math.sin(a)
    if s >= -0.02:
        x, y = 0.44, 0.43
        return x * y / math.hypot(y * c, x * s)
    long, wide = 0.68, 0.44
    r = (long * long + wide * wide) / (2 * wide)
    off = r - wide
    return -off * abs(c) + math.sqrt(off * off * c * c - off * off + r * r)
def trillion(a):
    # A triangle with bulging sides, a corner at the front.
    p = 5
    return 0.36 / sum(max(0, math.cos(a - math.pi / 2 - i * TAU / 3)) ** p for i in range(3)) ** (1 / p)


def point(shape, a, k=1.0, z=0.0):
    r = shape(a) * k
    return (r * math.cos(a), r * math.sin(a), z)


def tangent(shape, a, e=0.02):
    p, q = point(shape, a - e), point(shape, a + e)
    return norm(sub(q, p))


G = 0.018  # half the girdle's thickness


def girdle(shape, count=24):
    planes = []
    for i in range(count):
        a = i * TAU / count
        t = tangent(shape, a)
        n = (t[1], -t[0], 0.0)
        planes.append((*n, dot(n, point(shape, a))))
    return planes


def brilliant(shape, n=8, table=0.56, crown=0.155, depth=0.44, halves=True, star=0.775, low=0.24, phase=0.0, sides=24):
    planes = [(0, 0, 1, crown + G)] + girdle(shape, sides)
    top = crown + G
    main = [i * TAU / n + phase for i in range(n)]
    def bezel(a):
        p, q = point(shape, a, 1, G), point(shape, a, table, top)
        t = tangent(shape, a)
        return through(p, q, (p[0] + t[0], p[1] + t[1], G))
    def pavilion(a):
        p = point(shape, a, 1, -G)
        t = tangent(shape, a)
        return through(p, (0, 0, -depth), (p[0] + t[0], p[1] + t[1], -G))
    crowns, pavs = [bezel(a) for a in main], [pavilion(a) for a in main]
    height = lambda pl, p: (pl[3] - pl[0] * p[0] - pl[1] * p[1]) / pl[2]
    planes += crowns + pavs
    if halves:
        for i, a in enumerate(main):
            j = (i + 1) % n
            b, m = a + TAU / n, a + TAU / n / 2
            s = point(shape, m, star)
            s = (s[0], s[1], min(height(crowns[i], s), height(crowns[j], s)))
            l = point(shape, m, low)
            l = (l[0], l[1], max(height(pavs[i], l), height(pavs[j], l)))
            planes.append(through(point(shape, a, table, top), point(shape, b, table, top), s))
            for e in (a, b):
                planes.append(through(s, point(shape, e, 1, G), point(shape, m, 1, G)))
                planes.append(through(l, point(shape, e, 1, -G), point(shape, m, 1, -G)))
    return planes


def steps(sides, crown, pavilion):
    """`sides`: (angle, offset). The profiles are (inset, height) from the girdle on."""
    planes = [(0, 0, 1, crown[-1][1]), (0, 0, -1, -pavilion[-1][1])]
    for a, r in sides:
        c, s = math.cos(a), math.sin(a)
        planes.append((c, s, 0, r))
        for profile in (crown, pavilion):
            for (i0, z0), (i1, z1) in zip(profile, profile[1:]):
                up = z1 > z0
                run, rise = i1 - i0, abs(z1 - z0)
                n = norm((rise * c, rise * s, run if up else -run))
                planes.append((*n, dot(n, ((r - i0) * c, (r - i0) * s, z0))))
    return planes


def octagon(x, y, corner):
    return [(0, x), (TAU / 2, x), (TAU / 4, y), (TAU * 3 / 4, y)] + [(TAU / 8 + i * TAU / 4, corner) for i in range(4)]


def princess(full=True):
    r, t, depth = 0.45, 0.17, 0.56
    planes = [(0, 0, 1, t)]
    for i in range(4):
        a = i * TAU / 4
        turn = lambda x, y, z: (x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a), z)
        planes.append((math.cos(a), math.sin(a), 0, r))
        # Crown: a kite at each corner and two facets on each side.
        planes.append(through(turn(r, r, G), turn(0.27, 0.27 - 0.02, t), turn(0.27 - 0.02, 0.27, t)) if full else through(turn(r, r, G), turn(0.3, 0.26, t), turn(0.26, 0.3, t)))
        planes.append(through(turn(r, r, G), turn(r, -r, G), turn(0.29, 0, t)))
        if full:
            planes.append(through(turn(r, r, G), turn(0.37, 0, 0.115), turn(0.3, 0, t)))
            planes.append(through(turn(r, -r, G), turn(0.37, 0, 0.115), turn(0.3, 0, t)))
        # Pavilion: chevrons that run from the corners to the middle of each side.
        m = [(r, -G), (0.3, -0.27), (0.17, -0.44), (0.0, -depth)] if full else [(r, -G), (0.2, -0.38), (0.0, -depth)]
        for (x0, z0), (x1, z1) in zip(m, m[1:]):
            for side in (1, -1):
                planes.append(through(turn(r, side * r, -G), turn(x0 - 1e-4, 0, z0) if x0 < r else turn(r, 0, -G), turn(x1, 0, z1)))
    return planes


def square(a):
    return min(0.45 / max(abs(math.cos(a)), 1e-6), 0.45 / max(abs(math.sin(a)), 1e-6))


def octa(x, y, corner):
    def shape(a):
        best = 9
        for b, r in octagon(x, y, corner):
            c = math.cos(a - b)
            if c > 1e-6:
                best = min(best, r / c)
        return best
    return shape


def shard(seed):
    """A broken crystal: a six-sided prism with a slanted point, bits struck off."""
    rng = random.Random(seed)
    planes = []
    lean = 0.5
    for i in range(6):
        a = (i + rng.uniform(-0.16, 0.16)) * TAU / 6
        planes.append((*norm((math.cos(a), math.sin(a) * 1.0, rng.uniform(-0.12, 0.12))), rng.uniform(0.2, 0.3)))
        n = norm((math.cos(a), math.sin(a), rng.uniform(0.55, 1.1)))
        planes.append((*n, rng.uniform(0.3, 0.42)))
    planes.append((*norm((0.35, -0.2, -1)), 0.32))
    planes.append((*norm((-0.5, 0.35, -0.8)), 0.33))
    for _ in range(4):
        n = norm((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0.2, 0.7)))
        planes.append((*n, rng.uniform(0.33, 0.4)))
    return planes


def spire(seed=1):
    """A whole crystal: a six-sided prism with a point, lying along z."""
    rng = random.Random(seed)
    planes = [(0, 0, -1, 0.5)]
    for i in range(6):
        a = i * TAU / 6
        planes.append((math.cos(a), math.sin(a), 0.0, 0.19))
        n = norm((math.cos(a), math.sin(a), 0.62))
        planes.append((*n, rng.uniform(0.32, 0.36)))
    return planes


def hexstep():
    return [(i * TAU / 6, 0.44) for i in range(6)]


def lifted(outline_, n=48):
    return [point(outline_, i * TAU / n)[:2] for i in range(n)]


EMERALD = octagon(0.38, 0.52, 0.51)
ASSCHER = octagon(0.45, 0.45, 0.50)
CROWN3 = [(0, G), (0.055, 0.075), (0.115, 0.125), (0.18, 0.158)]
PAV3 = [(0, -G), (0.1, -0.19), (0.21, -0.335), (0.36, -0.445)]
CROWN1 = [(0, G), (0.15, 0.14)]
PAV1 = [(0, -G), (0.33, -0.42)]

CUTS = {
    'marquise': (marquise, brilliant(marquise, phase=0, table=0.5, depth=0.36)),
    'pear': (pear, brilliant(pear, phase=TAU / 4, table=0.54, depth=0.4)),
    'round': (round_, brilliant(round_)),
    'emerald': (octa(0.38, 0.52, 0.51), steps(EMERALD, CROWN3, PAV3)),
    'cushion': (cushion, brilliant(cushion, phase=TAU / 16 * 0, table=0.55, depth=0.42)),
    'asscher': (octa(0.45, 0.45, 0.5), steps(ASSCHER, [(0, G), (0.05, 0.085), (0.11, 0.145), (0.19, 0.185)], [(0, -G), (0.1, -0.2), (0.22, -0.36), (0.40, -0.475)])),
    'princess': (square, princess()),
    'marquise1': (marquise, brilliant(marquise, halves=False, table=0.55, depth=0.34)),
    'pear1': (pear, brilliant(pear, halves=False, phase=TAU / 4, table=0.55, depth=0.38)),
    'round1': (round_, brilliant(round_, halves=False, table=0.6, sides=16)),
    'emerald1': (octa(0.38, 0.52, 0.51), steps(EMERALD, CROWN1, PAV1)),
    'cushion1': (cushion, brilliant(cushion, halves=False, table=0.58)),
    'asscher1': (octa(0.45, 0.45, 0.5), steps(ASSCHER, CROWN1, PAV1)),
    'princess1': (square, princess(False)),
    'oval': (oval, brilliant(oval, depth=0.4, table=0.55)),
    'trillion': (trillion, brilliant(trillion, n=6, phase=TAU / 12, table=0.5, depth=0.36)),
    'hexagon': (lambda a: 0.44 / math.cos((a + TAU / 12) % (TAU / 6) - TAU / 12), steps(hexstep(), CROWN3, PAV3)),
    'shard': (round_, shard(4)),
    'shard2': (round_, shard(11)),
    'spire': (round_, spire()),
}
# Not cut in facets: an ellipsoid (half axes), flat below `z`.
DOMES = {
    'cabochon': (oval, (0.55, 0.43, 0.34), -0.05),
    'dome': (round_, (0.5, 0.5, 0.4), -0.05),
    'pebble': (oval, (0.52, 0.4, 0.36), -9),
}
