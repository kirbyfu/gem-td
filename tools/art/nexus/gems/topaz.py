"""Topaz is the sun: a spark, the sun as it rises, at noon, in an hourglass, held by the scarab, and as a lion."""
from kit import *

def ray(g, c, a, r0, r1, w, deep, z=0.0, **more):
    """A straight one, cut from one stone."""
    c, u, s = A(*c), polar(a, 1), polar(a + 90, 1); m = mix(r0, r1, 0.34); q = A(0, 0, 1)
    g.hull([c + u * r0 + s * w * 0.6, c + u * r0 - s * w * 0.6, c + u * m + s * w, c + u * m - s * w, c + u * m + q * deep, c + u * r0 + q * deep * 0.7, c + u * m - q * deep * 0.6, c + u * r1 + q * z], **{'bevel': 0.005, **more})

def face(g):
    """In planes, as a mask is cut: a long broad nose, heavy brows, a square muzzle."""
    cut = lambda points, **more: g.hull(points, clear=False, **{'mat': SECOND, **more})
    g.ball((0, 0.01, 0.03), 0.20, fine=2, shape=lambda V: V * A(0.92, 1.1, 0.7))
    both = lambda *points: [(s * x, y, z) for s in (1, -1) for x, y, z in points]
    cut(both((0.03, 0.250, 0.13), (0.110, 0.210, 0.13), (0.140, 0.120, 0.15), (0.040, 0.100, 0.245), (0.030, 0.190, 0.205), (0.06, 0.1, 0.08)), bevel=0.007)
    # The nose widens downwards.
    cut(both((0.030, 0.135, 0.245), (0.034, 0.02, 0.305), (0.050, -0.058, 0.335), (0.060, 0.10, 0.19), (0.078, -0.045, 0.27), (0.05, -0.07, 0.22), (0.05, 0.1, 0.12)), bevel=0.006)
    cut([(0, -0.112, 0.350), *both((0.058, -0.052, 0.335), (0.040, -0.040, 0.352), (0.036, -0.080, 0.362), (0.02, -0.08, 0.28))], mat=STONE, bevel=0.005)
    def side(s):
        # The brow comes down to the nose and hides half of the eye.
        cut([(0.026, 0.108, 0.282), (0.040, 0.068, 0.272), (0.110, 0.098, 0.245), (0.172, 0.150, 0.170), (0.155, 0.185, 0.165), (0.070, 0.160, 0.245), (0.10, 0.11, 0.14), (0.16, 0.13, 0.11), (0.04, 0.10, 0.17)], bevel=0.005)
        g.blade([(0.050, 0.030, 0.235), (0.095, 0.060, 0.240), (0.155, 0.090, 0.195)], [0.006, 0.030, 0], [0.01, 0.026, 0], prof=FULL, n=8, face=(0.3, 0.1, 1), mat=HOT, bevel=0.002); g.spear((0.094, 0.030, 0.263), (0.096, 0.090, 0.262), 0.010, 0.5, 0.2, n=4, mat=STONE, bevel=0)
        # Cheek bones, drawn in below.
        cut([(0.070, 0.026, 0.235), (0.160, 0.062, 0.175), (0.196, 0.030, 0.125), (0.172, -0.070, 0.130), (0.110, -0.075, 0.215), (0.086, -0.03, 0.255), (0.12, 0.0, 0.08), (0.1, -0.1, 0.08)], bevel=0.006)
        # The pads of its muzzle, broad and full, over a mouth that turns down.
        cut([(0.005, -0.108, 0.335), (0.034, -0.078, 0.342), (0.088, -0.062, 0.300), (0.138, -0.098, 0.235), (0.136, -0.150, 0.222), (0.100, -0.178, 0.255), (0.042, -0.168, 0.312), (0.005, -0.150, 0.328), (0.03, -0.1, 0.18), (0.10, -0.14, 0.14)], bevel=0.008)
        for i in range(3): g.ball((0.058 + 0.022 * i, -0.106 - 0.010 * (i % 2), 0.326 - 0.018 * i), 0.006, STONE, fine=1)
        g.at((0.185, 0.235, 0.07), (0, 0, -36), 0.95, lambda: (g.blade([(0, -0.07, 0), (0, 0.0, 0.015), (0, 0.06, 0.01), (0, 0.10, 0.0)], [0.045, 0.066, 0.052, 0], [0.03, 0.03, 0.02, 0], prof=HOLLOW, n=8), g.blade([(0, -0.05, 0.03), (0, 0.0, 0.036), (0, 0.065, 0.018)], [0.02, 0.030, 0], [0.01, 0.012, 0], prof=RIDGE, n=5, mat=STONE, bevel=0.002)))
    g.mirror(side)
    cut(both((0.075, -0.175, 0.235), (0.035, -0.172, 0.27), (0.05, -0.18, 0.15)) + [(0, -0.19, 0.26)], mat=STONE, bevel=0.003)
    cut(both((0.060, -0.190, 0.262), (0.036, -0.235, 0.262), (0.078, -0.20, 0.205), (0.045, -0.245, 0.17), (0.03, -0.184, 0.288)), bevel=0.006)

def lion(g):
    g.form.update(front=0.34, high=0.20); g.at((0, 0.72, 0), 0, 0.96, lambda: king(g)); g.heart((0, 1.005, 0.17), 0.18, 0.7); g.heart((0, 0.64, 0.05), 0.4, 1.0); g.grow(1.04)
def king(g):
    # Behind it the sun's rays, and over them the mane in three rows that flicker like flames.
    O = (0, 0, -0.06)
    for i in range(20): ray(g, O, i * 18 + 9, 0.25, 0.655 if i % 2 == 0 else 0.56, 0.048, 0.04)
    def lock(a, r0, r1, w, z, bend, deep=0.5):
        c = A(0, -0.01, z); g.blade([polar(a, r0, c), polar(a + bend, mix(r0, r1, 0.38), c) + A(0, 0, 0.045), polar(a + bend * 0.2, mix(r0, r1, 0.72), c) + A(0, 0, 0.03), polar(a - bend * 0.9, r1, c)], [w * 0.6, w, w * 0.9, w * 0.5, 0], [w * 0.4, w * deep, w * deep, w * 0.25, 0], n=10, roll=8)
    for i in range(22): a = 90 + (i + 0.5) * 360 / 22; s = 1 if i < 11 else -1; low = max(0, -math.sin(math.radians(a))); lock(a, 0.24, 0.50 + 0.05 * (i % 2) + 0.06 * low, 0.068, -0.02, 9 * s)
    for i in range(19): a = 90 + (i + 0.0) * 360 / 19; s = 1 if i < 9.5 else -1; low = max(0, -math.sin(math.radians(a))); lock(a, 0.21, 0.385 + 0.03 * (i % 2) + 0.08 * low, 0.060, 0.045, 10 * s)
    for i in range(16): a = 90 + (i + 0.5) * 360 / 16; s = 1 if i < 8 else -1; low = max(0, -math.sin(math.radians(a))); lock(a, 0.18, 0.285 + 0.02 * (i % 2) + 0.09 * low, 0.050, 0.10, 10 * s)
    g.at((0, 0.0, 0.05), 0, 1.16, lambda: face(g))
    # Beard.
    for x, l, z in ((0, 0.20, 0.22), (0.055, 0.17, 0.19), (-0.055, 0.17, 0.19), (0.10, 0.15, 0.16), (-0.10, 0.15, 0.16)): g.blade([(x * 0.8, -0.25, z), (x * 1.1, -0.25 - l * 0.45, z + 0.025), (x * 0.9, -0.25 - l, z - 0.01)], [0.026, 0.036, 0], [0.02, 0.022, 0], n=7)
    # The mane falls over its breast to the ground.
    for n, y0, l, wd, z, spread in ((7, -0.30, 0.42, 0.092, 0.02, 0.31), (6, -0.28, 0.33, 0.082, 0.085, 0.22), (3, -0.25, 0.25, 0.070, 0.15, 0.10)):
        for i in range(n): x = mix(-1, 1, i / (n - 1)); k = 1 - 0.38 * abs(x); g.blade([(x * spread, y0 + 0.04, z), (x * spread * 1.16, y0 - l * k * 0.42, z + 0.05), (x * spread * 0.98, y0 - l * k * 0.78, z + 0.045), (x * spread * 0.66, y0 - l * k, z + 0.01)], [wd * 0.6, wd, wd * 0.8, 0], [wd * 0.3, wd * 0.36, wd * 0.28, 0], n=7)
    # The sun stands on its brow.
    g.cut((0, 0.305, 0.20), 0.062, (0, 0.35, 1))
    for i in range(7): a = 90 + (i - 3) * 27; g.spear(polar(a, 0.075, (0, 0.305, 0.195)), polar(a, 0.15 - 0.012 * abs(i - 3), (0, 0.305, 0.175)), 0.018, 0.35, 0.7, n=4, bevel=0.003)


def spark(g):
    g.form.update(front=0.13, high=0.13); c = A(0, 0.235, 0.02); g.rubble(0.165, 0.06, 5); g.rock((0, 0.02, 0), (0.10, 0.06, 0.08), 10)
    for i, (a, l) in enumerate(((90, 0.235), (48, 0.13), (8, 0.19), (-35, 0.12), (-90, 0.17), (215, 0.13), (176, 0.185), (132, 0.14))): ray(g, c, a, 0.0, l, 0.036, 0.04, 0.0, bevel=0.004)
    g.cut(c + A(0, 0, 0.02), 0.062, (0, 0.2, 1), n=7); g.heart(c, 0.13, 1.0)

def dawn(g):
    """Half a sun over the edge of the world."""
    g.form.update(front=0.18, high=0.14); c = A(0, 0.115, 0.0)
    for i in range(9): a = i * 22.5; ray(g, c, a, 0.20, 0.455 if i % 2 == 0 else 0.35, 0.042 if i % 2 == 0 else 0.030, 0.034, 0.0)
    points = [(math.cos(a) * r, math.sin(a) * r, z) for r, z, n, off in ((0.185, 0.0, 12, 0), (0.165, 0.045, 12, 0.5), (0.105, 0.085, 6, 0), (0.05, 0.10, 4, 0.5), (0.17, -0.03, 8, 0)) for a in [(j + off) / n * math.pi for j in range(n + 1)] if math.sin(a) >= -0.01]
    g.hull([c + A(*p) for p in points], bevel=0.005)
    g.blade([c + A(-0.38, -0.03, 0.02), c + A(0, -0.03, 0.07), c + A(0.38, -0.03, 0.02)], [0, 0.030, 0], [0, 0.04, 0], prof=CUT, n=10, mat=GOLD, bevel=0.005)
    for y, z, w in ((-0.075, 0.09, 0.28), (-0.115, 0.12, 0.17)): g.blade([c + A(-w, y, z - 0.03), c + A(0, y, z + 0.02), c + A(w, y, z - 0.03)], [0, 0.022, 0], [0, 0.03, 0], prof=RIDGE, n=8, bevel=0.004)
    g.heart(c + A(0, 0.06, 0.02), 0.18, 1.2)

def noon(g):
    g.form.update(front=0.24, high=0.14); c = A(0, 0.50, 0)
    # Straight rays and ones that waver, in turn.
    for i in range(16):
        a = i * 22.5 + 90
        if i % 2 == 0: ray(g, c, a, 0.19, 0.50 if i % 4 == 0 else 0.45, 0.052, 0.045)
        else:
            u, v = polar(a, 1), polar(a + 90, 1); g.blade([c + u * 0.17, c + u * 0.25 + v * 0.020, c + u * 0.33 - v * 0.022, c + u * 0.43 + v * 0.016], [0.034, 0.036, 0.024, 0], [0.03, 0.03, 0.02, 0], n=12, bevel=0.004)
    g.blade([c + polar(k * 15, 0.208) + A(0, 0, 0.045) for k in range(25)], 0.018, 0.026, prof=CUT, n=32, mat=GOLD, closed=True, bevel=0.004)
    g.cut(c + A(0, 0, 0.02), 0.195, (0, 0.12, 1), n=9); 
    for i in range(12): g.brilliant(c + polar(i * 30 + 15, 0.208) + A(0, 0, 0.075), 0.018, (0, 0.1, 1), n=6, mat=PALE, bevel=0.002)
    g.heart(c + A(0, 0, 0.05), 0.24, 1.3)

def hourglass(g):
    g.form.update(front=0.28, high=0.15, base='base2'); c = A(0, 0.53, 0.0)
    for s in (1, -1):
        rows = [(0.018, 0.045, 6, 0), (0.10, 0.125, 9, 0.5), (0.20, 0.215, 9, 0), (0.30, 0.225, 9, 0.5), (0.365, 0.175, 9, 0)]
        g.hull([c + A(math.cos((i + off) / n * math.tau + 0.2) * r, s * y, math.sin((i + off) / n * math.tau + 0.2) * r) for y, r, n, off in rows for i in range(n)], bevel=0.006)
        # Plates of gold with a wreath of stones, and the rays of half a sun on each.
        o = c + A(0, s * 0.405, 0); g.hull([o + A(math.cos(i / 10 * math.tau) * r, s * y, math.sin(i / 10 * math.tau) * r) for r, y in ((0.30, -0.018), (0.325, 0.004), (0.30, 0.03)) for i in range(10)], mat=GOLD, bevel=0.006)
        for i in range(7): a = math.radians(mix(12, 168, i / 6)); g.brilliant(o + A(math.cos(a) * 0.318, 0, math.sin(a) * 0.318), 0.034 if i != 3 else 0.046, (math.cos(a), 0.25, math.sin(a)), n=6, bevel=0.002)
        if s > 0:
            for i in range(9): a = mix(178, 2, i / 8); ray(g, o + A(0, 0.03, 0), a, 0.05, [0.33, 0.17, 0.215, 0.18, 0.245, 0.18, 0.215, 0.17, 0.33][i], 0.030, 0.03, bevel=0.003)
            g.cut(o + A(0, 0.055, 0.03), 0.075, (0, 0.2, 1), n=8)
        else:
            for i in range(9): a = mix(182, 358, i / 8); ray(g, o + A(0, 0.0, 0.10), a, 0.10, [0.34, 0.24, 0.17, 0.15, 0.14, 0.15, 0.17, 0.24, 0.34][i], 0.030, 0.03, bevel=0.003)
    for a in (28, 152, 212, 328): # Pillars.
        x, z = math.cos(math.radians(a)) * 0.285, math.sin(math.radians(a)) * 0.285; g.blade([c + A(x, -0.39, z), c + A(x, -0.2, z), c + A(x, 0, z), c + A(x, 0.2, z), c + A(x, 0.39, z)], [0.034, 0.022, 0.034, 0.022, 0.034], [0.034, 0.022, 0.034, 0.022, 0.034], prof=OCTA, n=12, mat=GOLD, bevel=0.003); g.brilliant(c + A(x * 1.08, 0, z * 1.08), 0.030, (x, 0.1, z), n=6, bevel=0.002)
    # The sand, which is light.
    g.hull([c + A(math.cos(i / 9 * math.tau) * r, y, math.sin(i / 9 * math.tau) * r) for r, y in ((0.165, -0.35), (0.185, -0.29)) for i in range(9)] + [c + A(0, -0.17, 0)], mat=HOT, clear=False, bevel=0); g.spear(c + A(0, 0.03, 0), c + A(0, -0.22, 0), 0.010, 0.5, 1, n=5, mat=HOT, bevel=0)
    g.heart(c + A(0, -0.24, 0.05), 0.22, 1.5); g.heart(c + A(0, 0.2, 0), 0.24, 1.0)
    g.grow(0.85)

def scarab(g):
    g.form.update(front=0.30, high=0.17); g.at((0, 0.0, 0), 0, 1.0, lambda: beetle(g)); g.heart((0, 1.075, 0.06), 0.2, 1.5); g.heart((0, 0.42, 0.12), 0.25, 0.8); g.grow(0.90)
def beetle(g):
    c = A(0, 0.40, 0.03); solid = lambda points, **more: g.hull(points, clear=False, **{'mat': SECOND, **more})
    g.ball(c + A(0, 0, -0.02), 0.20, fine=3, shape=lambda V: V * A(0.95, 1.35, 0.55))
    def side(s):
        # Its wing case: three long facets round a dome, with grooves of gold between them.
        egg = lambda a, t: c + A(math.sin(a) * 0.205 * math.sin(t) ** 0.8, 0.10 - math.cos(math.pi - t) * -0.0 + 0.0 + mix(0.055, -0.36, t / math.pi), 0.02 + math.cos(a) * 0.125 * math.sin(t) ** 0.7)
        for k in range(3):
            a, b = math.radians(4 + k * 29), math.radians(4 + (k + 1) * 29 - 2); ts = [0.35, 0.9, 1.6, 2.3, 2.85]
            g.hull([egg(q, t) for q in (a, b) for t in ts] + [egg((a + b) / 2, t) * 1.0 + A(0, 0, 0.007) for t in ts[1:4]] + [egg(q, t) * A(0.7, 1, 1) - A(0, 0, 0.05) for q in (a, b) for t in (0.6, 2.5)], clear=k == 1, mat=GEM if k == 1 else SECOND, bevel=0.005)
        # Legs with saws.
        for path, r in (([(0.13, 0.60, 0.04), (0.27, 0.70, 0.05), (0.265, 0.86, 0.06), (0.165, 0.97, 0.07)], 0.030), ([(0.17, 0.42, 0.03), (0.33, 0.44, 0.06), (0.37, 0.30, 0.08), (0.42, 0.17, 0.08)], 0.026), ([(0.15, 0.26, 0.03), (0.27, 0.20, 0.07), (0.25, 0.07, 0.11), (0.31, -0.04, 0.13)], 0.028)):
            g.blade(path, [r, r * 1.1, r * 0.8, r * 0.3], [r, r, r * 0.8, r * 0.3], prof=CUT, n=12, bevel=0.004); q = curve(path)
            for t in (0.5, 0.64, 0.78): p = q(t); way = unit(q(t + 0.02) - q(t - 0.02)); o = A(way[1], -way[0], 0); g.spear(p + o * r * 0.5, p + o * (r + 0.035) + way * 0.02, 0.012, 0.2, 0.9, n=4, bevel=0)
        # A wing in three rows, which rises beside the sun.
        arm = curve([(0.12, 0.54, -0.04), (0.28, 0.58, -0.05), (0.42, 0.68, -0.05), (0.50, 0.82, -0.05)])
        for n, a0, a1, long, wd, z in ((11, 84, -62, [0.36, 0.38, 0.33, 0.27, 0.25, 0.27, 0.28], [0.040, 0.050, 0.050, 0.044], -0.04), (9, 78, -56, [0.22, 0.24, 0.20, 0.17, 0.17], [0.034, 0.042, 0.040], 0.005)):
            for i in range(n): k = i / (n - 1); p = arm(1 - k * 0.94) + A(0, 0, z + 0.006 * (i % 2)); a = mix(a0, a1, k); l = along(long)(k); w = along(wd)(k); g.blade([p, polar(a - 8, l * 0.55, p) + A(0, 0, 0.03), polar(a, l * 0.88, p) + A(0, 0, 0.01), polar(a, l, p)], [w * 0.55, w * 0.95, w * 0.9, 0], [0.012, 0.022, 0.018, 0], n=7)
        g.blade([arm(k / 6) + A(0, 0, 0.035) for k in range(7)], [0.030, 0.034, 0.028, 0.02, 0], [0.03, 0.032, 0.026, 0.018, 0], prof=CUT, n=10, mat=GOLD, bevel=0.005)
        for i in range(5): g.brilliant(arm(0.15 + i * 0.17) + A(0, 0, 0.072), 0.026 - 0.002 * i, (0, 0.2, 1), n=6, mat=PALE, bevel=0.002)
    g.mirror(side)
    # Breast plate and head, whose edge is a little sun of its own.
    solid([c + A(s * x, y, z) for s in (1, -1) for x, y, z in ((0.03, 0.155, 0.165), (0.17, 0.135, 0.07), (0.175, 0.20, 0.05), (0.13, 0.27, 0.05), (0.03, 0.285, 0.12), (0.10, 0.20, 0.145), (0.14, 0.18, -0.04))], bevel=0.007); g.cut(c + A(0, 0.215, 0.14), 0.060, (0, 0.2, 1), n=7)
    solid([c + A(s * x, y, z) for s in (1, -1) for x, y, z in ((0.10, 0.285, 0.06), (0.115, 0.335, 0.05), (0.06, 0.40, 0.05), (0.03, 0.32, 0.12), (0.08, 0.3, -0.02))], bevel=0.006)
    for i in range(5): g.spear(c + polar(90 + (i - 2) * 26, 0.05, (0, 0.335, 0.05)), c + polar(90 + (i - 2) * 26, 0.125, (0, 0.335, 0.055)), 0.022, 0.4, 0.8, n=4, bevel=0.003)
    for s in (1, -1): g.ball(c + A(s * 0.085, 0.325, 0.085), 0.022, HOT, fine=2)
    for i in range(6): y = 0.10 - 0.085 * i; g.ball(c + A(0, y, 0.15 - 0.05 * ((y + 0.13) / 0.25) ** 2), 0.0115, GOLD, fine=1)
    # The sun.
    o = A(0, 1.075, 0.03); g.cut(o, 0.155, (0, 0.15, 1), n=9); g.blade([o + polar(k * 18, 0.168) + A(0, 0, 0.015) for k in range(21)], 0.016, 0.026, prof=CUT, n=28, mat=GOLD, closed=True, bevel=0.004)
    for i in range(14): ray(g, o, i * 360 / 14 + 90, 0.17, 0.255 if i % 2 == 0 else 0.225, 0.026, 0.022, bevel=0.003)

MODELS = {'7-0': spark, '7-1': dawn, '7-2': noon, '7-3': hourglass, '7-4': scarab, '7-5': lion}
