"""Aquamarine is the sea: a drop, a scallop, a fish, a nautilus, a sea horse, and the kraken."""
from kit import *

def roll(path, c, r, a0, turns, n=10, end=0.16, z=0.0):
    """A path that goes on round a place, closer and closer; `turns` in degrees, either way."""
    c = A(*c); return [*path, *[polar(a0 + turns * i / n, mix(r, r * end, (i / n) ** 0.8), c) + A(0, 0, z * i / n) for i in range(n + 1)]]

# Ridged on its back, flat below where the suckers are.
ARM = [(1, -0.1, 1), (0.86, 0.5, 0), (0.45, 0.86, 1), (0, 0.98, 0), (-0.45, 0.86, 1), (-0.86, 0.5, 0), (-1, -0.1, 1), (-0.5, -0.75, 0), (0.5, -0.75, 0)]
def arm(g, path, r, side=1, n=34, cups=13, face=(0, 0, 1)):
    wide = [r, r * 0.95, r * 0.80, r * 0.66, r * 0.52, r * 0.38, r * 0.24, r * 0.1, 0]
    g.blade(path, wide, wide, prof=ARM, n=n, face=face, bevel=0.004); c, w = curve(path), along(wide)
    # Suckers along the inside of its bend, smaller and smaller.
    t = 0.16
    for i in range(cups):
        q = w(t); p = c(t); way = unit(c(t + 0.01) - c(t - 0.01)); s = unit(np.cross(way, A(*face))) * side; f = np.cross(s, way) * side; out = unit(s * 0.9 + A(*face) * 0.55)
        if q > 0.011: g.brilliant(p + out * q * 0.90, q * 0.50, out, n=7, mat=PALE, crown=0.3, table=0.5, bevel=0.0025)
        t += 0.066 * (1 - i / cups * 0.45)
        if t > 0.9: break

def kraken(g):
    g.form.update(front=0.36, high=0.19); g.at((0, 0.03, 0), 0, 0.97, lambda: beast(g)); g.heart((0, 0.93, 0.0), 0.28, 1.5); g.heart((0, 0.50, 0.17), 0.2, 0.7)
def beast(g):
    # Its mantle is one great cut stone.
    c = A(0, 0.96, -0.05); points = []
    for k, (y, r, n, off) in enumerate([(-0.25, 0.15, 7, 0), (-0.14, 0.225, 9, 0.5), (0.0, 0.285, 9, 0), (0.14, 0.275, 9, 0.5), (0.27, 0.20, 9, 0), (0.365, 0.10, 6, 0.5)]):
        points += [c + A(math.cos((i + off) / n * math.tau + 0.3) * r, y, math.sin((i + off) / n * math.tau + 0.3) * r * 0.86) for i in range(n)]
    g.hull([*points, c + A(0, 0.40, 0)], bevel=0.009)
    # Ridges that run over it from the brow, as ribs of a helmet.
    for x, l in ((0.0, 1.0), (0.13, 0.9), (-0.13, 0.9), (0.235, 0.72), (-0.235, 0.72)):
        z = lambda y: math.sqrt(max(0.0, 1 - (x / 0.30) ** 2 - ((y - 0.02) / 0.42) ** 2)) * 0.245 - 0.045
        g.blade([c + A(x * 0.75, -0.25, 0.20), c + A(x, -0.10, z(-0.10) + 0.05), c + A(x * 1.0, 0.08, z(0.08) + 0.05), c + A(x * 0.85, 0.30 * l, z(0.30 * l) + 0.05)], [0.022, 0.034, 0.024, 0], [0.03, 0.035, 0.022, 0], prof=RIDGE, n=9, bevel=0.004)
    # The face: a brow over two eyes, and the body that the arms come from.
    g.ball((0, 0.60, 0.03), 0.19, shape=lambda V: V * A(1.0, 0.85, 0.85), fine=3)
    def side(s):
        g.blade([(0.01, 0.685, 0.235), (0.09, 0.735, 0.235), (0.185, 0.765, 0.16), (0.26, 0.83, 0.07)], [0.02, 0.05, 0.045, 0], [0.02, 0.045, 0.04, 0], prof=RIDGE, n=9, face=(0.2, 0.7, 1), bevel=0.005)
        g.ball((0.115, 0.645, 0.15), 0.075, fine=3); g.brilliant((0.122, 0.652, 0.212), 0.050, (0.28, 0.1, 1), n=8, mat=HOT, squash=0.8, bevel=0.003); g.spear((0.126, 0.617, 0.243), (0.126, 0.69, 0.243), 0.010, 0.5, 0.2, n=4, mat=STONE, bevel=0)
        g.blade([(0.03, 0.575, 0.22), (0.11, 0.565, 0.23), (0.19, 0.61, 0.16)], [0.0, 0.026, 0], [0, 0.022, 0], prof=RIDGE, n=6, bevel=0.003)
        # Gills that stand off like fins.
        for i, (a, l) in enumerate(((42, 0.20), (18, 0.21), (-6, 0.18))): p = A(0.16, 0.70 - i * 0.045, 0.02); g.blade([p, polar(a + 12, l * 0.5, p) + A(0, 0, 0.02), polar(a, l, p)], [0.016, 0.040, 0], [0.012, 0.014, 0], prof=HOLLOW, n=7, bevel=0.003)
    g.mirror(side)
    for x, y, z, l in ((0, 0.57, 0.225, 0.12), (0.05, 0.56, 0.22, 0.10), (-0.05, 0.56, 0.22, 0.10), (0.095, 0.55, 0.20, 0.09), (-0.095, 0.55, 0.20, 0.09)): g.blade([(x * 0.7, y + 0.06, z - 0.03), (x, y, z + 0.015), (x * 1.3, y - l, z)], [0.02, 0.026, 0], [0.015, 0.018, 0], prof=RIDGE, n=6, bevel=0.003)
    for s, k in ((1, 0), (-1, 1)):
        m = lambda pts: [(s * x, y, z) for x, y, z in pts]
        mir = lambda path: [A(s, 1, 1) * np.array(p, float) for p in path]
        # Two rise high, two reach aside, two lie before it, and two curl in front.
        arm(g, mir(roll([(0.10, 0.52, 0.0), (0.27, 0.42, -0.02), (0.43, 0.55, -0.03), (0.44, 0.78, -0.02)], (0.535, 0.995 + 0.05 * k, -0.01), 0.105, 205, -395, end=0.12, z=0.05)), 0.070, side=s, n=40, cups=15)
        arm(g, mir(roll([(0.10, 0.48, 0.06), (0.28, 0.29, 0.07), (0.46, 0.25, 0.07)], (0.505, 0.455 - 0.02 * k, 0.07), 0.115, -60, 385, end=0.14, z=0.05)), 0.066, side=-s, n=38, cups=14)
        arm(g, mir(roll([(0.08, 0.45, 0.12), (0.20, 0.20, 0.20), (0.33, 0.03, 0.27)], (0.475, 0.085, 0.30), 0.10, 220, 400, end=0.14, z=0.04)), 0.062, side=-s, n=36, cups=13)
        arm(g, mir(roll([(0.04, 0.44, 0.16), (0.085, 0.20, 0.29), (0.10, 0.045 - 0.02 * k, 0.38)], (0.205, -0.01 + 0.02 * k, 0.43), 0.088, 175, 375, end=0.14, z=0.03)), 0.054, side=-s, n=34, cups=12)


def tear(g, c, r, tall, turn=0, **more):
    """A drop cut in facets: round below, drawn out above."""
    c, q = A(*c), tall / r; points = []
    for k, (y, w, n, off) in enumerate([(-0.90, 0.36, 5, 0), (-0.62, 0.76, 8, 0.5), (-0.15, 1.0, 8, 0), (0.40, 0.86, 8, 0.5), (q * 0.48, 0.48, 6, 0)]): points += [c + A(math.cos((i + off) / n * math.tau + turn) * w * r, y * r, math.sin((i + off) / n * math.tau + turn) * w * r * 0.9) for i in range(n)]
    g.hull([*points, c + A(0, -r, 0), c + A(r * 0.12, tall, 0)], **more)
def splash(g, c, r, n, tall, squash=0.6, w=0.026, back_=True):
    """A crown of water that stands up round a place, with drops over it."""
    for i in range(n):
        a = (i + 0.5) / n * math.tau; x, z = math.cos(a), math.sin(a)
        if z < -0.3 and not back_: continue
        h = tall * (1.0 if i % 2 else 0.68) * (1 + 0.35 * max(0, -z)); p = A(*c) + A(x * r, 0, z * r * squash)
        g.blade([p, p + A(x * r * 0.16, h * 0.55, z * r * 0.10), p + A(x * r * 0.52, h, z * r * 0.34)], [w * 1.3, w, 0], [w, w * 0.6, 0], n=7, face=(x, 0.3, z + 0.3), bevel=0.003)
        if i % 2: g.ball(p + A(x * r * 0.60, h * 1.16, z * r * 0.4), w * 0.42, PALE, fine=2)

def drop(g):
    g.form.update(front=0.13, high=0.13)
    tear(g, (0, 0.17, 0.02), 0.105, 0.27, 0.3, bevel=0.005); splash(g, (0, 0.03, 0.03), 0.10, 9, 0.10, w=0.022); g.rubble(0.17, 0.055, 5)
    g.heart((0, 0.16, 0.02), 0.13, 1.0)

def scallop(g):
    g.form.update(front=0.18, high=0.14)
    o = A(0, 0.09, 0.0); n = 11
    for i in range(n):
        a = mix(172, 8, i / (n - 1)); k = math.sin(math.radians(a)); l = mix(0.30, 0.47, k ** 0.7); w = l * 0.155
        g.blade([o + A((i - 5) * 0.008, 0, 0), polar(a, l * 0.45, o) + A(0, 0, 0.085 - 0.01 * (i % 2)), polar(a, l * 0.85, o) + A(0, 0, 0.055), polar(a, l, o) + A(0, 0, 0.005)], [w * 0.16, w * 0.60, w * 1.0, w * 0.5], [0.014, 0.034, 0.030, 0.014], prof=RIDGE, n=8, bevel=0.005)
    for s in (1, -1): g.hull([o + A(s * x, y, z) for x, y, z in ((0.01, 0.05, 0.05), (0.15, 0.015, 0.02), (0.13, -0.045, 0.02), (0.01, -0.06, 0.05), (0.05, 0, -0.03), (0.05, -0.005, 0.07))], bevel=0.005)
    g.ball(o + A(0, 0.115, 0.145), 0.075, PALE, fine=4)
    # The lower shell, in which the pearl lies.
    for i in range(7): a = math.radians(mix(200, 340, i / 6)); x, z = math.cos(a), -math.sin(a); g.blade([o + A(x * 0.03, -0.03, 0.05), o + A(x * 0.16, -0.055, 0.05 + z * 0.13), o + A(x * 0.27, -0.005, 0.05 + z * 0.21)], [0.012, 0.040, 0.030], [0.01, 0.022, 0.012], prof=RIDGE, n=6, face=(0, 1, 0.4), bevel=0.004)
    g.heart(o + A(0, 0.12, 0.10), 0.19, 1.0)
    g.grow(0.86)

def fish(g):
    """It leaps, one stone from lip to tail, and its veils follow."""
    g.form.update(front=0.24, high=0.14); a = 118; u, v = polar(a, 1), polar(a - 90, 1); c = A(0.0, 0.52, 0.02); at = lambda x, y, z=0.0: c + u * x + v * (y - 0.9 * x * x) + A(0, 0, z)
    points = []
    for x, r, n, off in ((0.30, 0.035, 5, 0), (0.235, 0.095, 7, 0.5), (0.12, 0.145, 8, 0), (-0.02, 0.150, 8, 0.5), (-0.15, 0.105, 7, 0), (-0.27, 0.042, 5, 0.5)): points += [at(x, r * math.cos((k + off) / n * math.tau), r * 0.72 * math.sin((k + off) / n * math.tau)) for k in range(n)]
    g.hull(points, bevel=0.005)
    # Gill, eye, lips, and scales that lie along its side.
    g.blade([at(0.16, 0.10, 0.085), at(0.125, 0.03, 0.118), at(0.135, -0.05, 0.108), at(0.175, -0.10, 0.065)], [0, 0.020, 0.018, 0], [0, 0.02, 0.018, 0], prof=RIDGE, n=8, bevel=0.003)
    g.brilliant(at(0.215, 0.035, 0.078), 0.030, (-0.2, 0.25, 1), n=8, mat=PALE, bevel=0.002); g.ball(at(0.217, 0.035, 0.098), 0.0135, STONE, fine=2)
    for i, (x, y, z) in enumerate([(0.06, 0.06, 0.105), (0.065, -0.01, 0.120), (0.06, -0.08, 0.098), (0.0, 0.10, 0.088), (-0.01, 0.03, 0.116), (-0.01, -0.045, 0.114), (-0.06, 0.07, 0.096), (-0.07, -0.005, 0.105), (-0.065, -0.075, 0.088), (-0.125, 0.035, 0.088), (-0.13, -0.035, 0.084), (-0.19, 0.0, 0.066)]): l = 0.085 - 0.002 * i; g.blade([at(x + l * 0.3, y, z - 0.006), at(x - l * 0.2, y, z + 0.012), at(x - l * 0.75, y, z + 0.008)], [l * 0.35, l * 0.46, 0], [0.008, 0.012, 0], n=5, face=(0, 0, 1), bevel=0.003)
    t = at(-0.27, 0); g.fan(t, 300, 205, 7, [0.20, 0.31, 0.33, 0.27], 0.046, 0.22, 12, up=0.03); g.fan(t, 308, 372, 6, [0.24, 0.32, 0.33, 0.24], 0.046, 0.22, -12, up=0.03)
    g.fan(at(-0.02, 0.13, -0.01), 62, -28, 8, [0.17, 0.25, 0.27, 0.25, 0.20, 0.15], 0.040, 0.22, 14); g.fan(at(0.09, -0.10, 0.075), 238, 182, 6, [0.20, 0.25, 0.24, 0.18], 0.036, 0.22, -14, 0.06); g.fan(at(-0.14, -0.09, 0.02), 246, 205, 4, [0.13, 0.16, 0.13], 0.030, 0.22, -14, 0.02)
    splash(g, (0.13, 0.02, 0.05), 0.22, 11, 0.16, w=0.038); g.heart(at(0.03, 0, 0.0), 0.2, 1.1)

def nautilus(g):
    g.form.update(front=0.28, high=0.15, base='base2'); o = A(0.085, 0.58, -0.02); n = 30
    at = lambda i: (200 - 600 * (i / n) ** 0.95, 0.40 * math.exp(-2.05 * (i / n) ** 1.05))
    # Chambers that grow along the spiral, every third one of pale stone.
    for i in range(n):
        points = []
        for j, k in ((i, 1.0), (i + 0.5, 1.07), (i + 1, 1.0)):
            a, r = at(j); q = r * 0.52 * k; u = polar(a, 1); p = o + u * r * 0.86 + A(0, 0, i / n * 0.10)
            points += [p + u * q * x + A(0, 0, 1) * q * z * 0.95 for x, z in ((1, 0), (0.72, 0.62), (0.15, 0.95), (-0.5, 0.78), (-0.9, 0.1), (0.5, -0.7), (-0.4, -0.7))]
        g.hull(points, bevel=0.005, mat=PALE if i % 3 == 1 and i < 22 else GEM)
    a, r = at(0); m = o + polar(a, r * 0.86)
    # The hood lies over its eye, and arms hang from under it.
    for k, (dx, w) in enumerate(((0.10, 0.075), (0.0, 0.085), (-0.10, 0.075))): g.blade([m + A(dx, 0.09, 0.10 - abs(dx) * 0.5), m + A(dx * 1.1, -0.03, 0.175 - abs(dx) * 0.6), m + A(dx * 1.2, -0.14, 0.13 - abs(dx) * 0.5)], [w * 0.7, w, 0], [0.03, 0.045, 0], prof=FULL, n=8, bevel=0.005)
    g.ball(m + A(0, -0.03, 0.04), 0.12, fine=3); g.brilliant(m + A(0.085, -0.085, 0.145), 0.046, (0.1, 0.0, 1), n=8, mat=HOT, bevel=0.002); g.ball(m + A(0.087, -0.085, 0.172), 0.016, STONE, fine=2)
    for i, (x, l, s) in enumerate(((-0.155, 0.20, 1), (-0.10, 0.29, 1), (-0.045, 0.34, 1), (0.015, 0.33, -1), (0.075, 0.30, -1), (0.135, 0.24, -1))):
        p = m + A(x * 0.7, -0.07, 0.06); q = m + A(x * 1.25, -0.10 - l * 0.72, 0.13 + 0.02 * (i % 2)); k = l * 0.20; arm(g, roll([p, mix(p, q, 0.5) + A(-0.015 * s, 0, 0.02)], q + A(-k * s, 0, 0), k, 0 if s > 0 else 180, -350 * s, 9), 0.036, side=-s, n=20, cups=8)
    g.heart(o + A(0.02, 0.0, 0.10), 0.26, 1.1)
    g.grow(0.9)

def seahorse(g):
    g.form.update(front=0.30, high=0.17); g.at((0.02, 0.0, 0), 0, 1.0, lambda: hippocamp(g)); g.heart((-0.02, 0.60, 0.10), 0.26, 1.2); g.heart((-0.03, 1.1, 0.08), 0.15, 0.5); g.grow(0.96)
def hippocamp(g):
    spine = roll([(0.03, 1.10, 0.03), (0.155, 0.98, 0.0), (0.11, 0.80, 0.02), (-0.045, 0.62, 0.05), (-0.045, 0.42, 0.06), (0.10, 0.27, 0.05)], (0.06, 0.145, 0.06), 0.115, 75, -470, 14, 0.18, 0.06)
    wide, deep = [0.062, 0.074, 0.105, 0.165, 0.145, 0.088, 0.070, 0.056, 0.044, 0.032, 0.02, 0.010], [0.06, 0.07, 0.095, 0.13, 0.12, 0.08, 0.065, 0.052, 0.042, 0.03, 0.02, 0.01]
    g.rings(spine, wide, deep, 30, 7, bulge=1.10)
    # Knobs on every other ring, on its back and its breast.
    c, w = curve(spine), along(wide)
    for i in range(2, 28, 2):
        t = (i + 0.5) / 30; p = c(t); way = unit(c(t + 0.01) - c(t - 0.01)); s = A(-way[1], way[0], 0)
        for k in (1, -1): r = w(t); g.spear(p + s * k * r * 0.9, p + s * k * (r * 1.12 + 0.05 * min(1, r / 0.08)) - way * 0.012, r * 0.18 + 0.006, 0.3, 0.9, n=5, bevel=0.003)
    # Head, its long snout down, and the coronet.
    h = A(-0.02, 1.13, 0.05); solid = lambda points, **more: g.hull([h + A(*p) for p in points], clear=False, **more)
    solid([(x, y, s * z) for s in (1, -1) for x, y, z in ((0.10, -0.03, 0.04), (0.105, 0.03, 0.04), (0.07, 0.085, 0.045), (0.01, 0.11, 0.045), (-0.055, 0.095, 0.045), (-0.10, 0.045, 0.045), (-0.115, -0.015, 0.042), (-0.075, -0.07, 0.045), (-0.01, -0.095, 0.045), (0.06, -0.075, 0.042), (0.055, 0.02, 0.085), (0.0, 0.065, 0.082), (-0.06, 0.02, 0.078), (-0.02, -0.045, 0.085))], bevel=0.005)
    # A snout like a pipe, and a cheek before the gill.
    g.blade([h + A(-0.07, 0.005, 0), h + A(-0.15, -0.030, 0), h + A(-0.215, -0.062, 0), h + A(-0.265, -0.092, 0)], [0.052, 0.033, 0.030, 0.044], [0.048, 0.032, 0.030, 0.042], prof=OCTA, n=8, bevel=0.003); g.blade([h + A(0.045, 0.06, 0.07), h + A(0.02, -0.03, 0.095), h + A(0.05, -0.10, 0.06)], [0, 0.030, 0], [0, 0.022, 0], prof=RIDGE, n=6, bevel=0.003)
    g.blade([h + A(-0.10, 0.045, 0.055), h + A(-0.03, 0.082, 0.085), h + A(0.05, 0.075, 0.075)], [0, 0.020, 0], [0, 0.02, 0], prof=RIDGE, n=6, bevel=0.003)
    g.brilliant(h + A(-0.022, 0.030, 0.082), 0.036, (-0.15, 0.1, 1), n=8, mat=HOT, bevel=0.002); g.ball(h + A(-0.026, 0.031, 0.1), 0.013, STONE, fine=2)
    g.fan(h + A(0.01, 0.075, 0), 142, 22, 7, [0.10, 0.17, 0.20, 0.19, 0.15, 0.10], 0.026, 0.5, 10); g.fan(h + A(0.075, -0.015, 0.045), 30, -42, 4, [0.10, 0.12, 0.10], 0.022, 0.35, 10)
    # The great fin on its back, and a small one on its breast.
    b = A(0.045, 0.66, 0.0)
    g.fan(b, 62, -52, 13, [0.30, 0.40, 0.445, 0.45, 0.42, 0.35, 0.26], 0.042, 0.28, 12, up=0.04); g.fan(b + A(0.02, 0, 0.035), 52, -42, 9, [0.20, 0.27, 0.29, 0.27, 0.20], 0.034, 0.3, 12, up=0.03); g.fan((-0.14, 0.60, 0.07), 158, 212, 6, [0.19, 0.24, 0.25, 0.20], 0.032, 0.28, -12, up=0.02)
    # Waves roll about its tail.
    for path, r in ((roll([(0.42, 0.0, 0.10), (0.10, -0.01, 0.24), (-0.22, 0.02, 0.24), (-0.43, 0.09, 0.16)], (-0.36, 0.20, 0.12), 0.095, 185, -330, 9), 0.055), (roll([(-0.30, -0.01, 0.30), (0.02, -0.03, 0.34), (0.28, 0.0, 0.28), (0.45, 0.06, 0.18)], (0.385, 0.155, 0.15), 0.085, -10, 330, 9), 0.05)): g.blade(path, [0, r, r * 1.1, r * 0.9, r * 0.5, 0], [0, r * 0.6, r * 0.7, r * 0.5, r * 0.3, 0], n=30)

MODELS = {'1-0': drop, '1-1': scallop, '1-2': fish, '1-3': nautilus, '1-4': seahorse, '1-5': kraken}
