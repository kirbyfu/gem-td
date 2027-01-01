"""Diamond is arms: an arrowhead, a dagger, the sword in the stone, a shield over crossed blades, a winged helm, and the winged sword."""
from kit import *

def steel(g, a, b, wide, thick, tip=0.16, heel=1.0, face=(0, 0, 1), waist=0.96, **more):
    """A blade ground from one stone: two edges, a flat down the middle of each side, and a point."""
    a, b, face = A(*a), A(*b), A(*face); w = unit(b - a); s = unit(np.cross(w, face)); o = np.cross(s, w); long = np.linalg.norm(b - a); points = [b]
    for t, k in ((0, heel), (1 - tip * 1.9, waist), (1 - tip, waist * 0.84)):
        p = a + w * long * t; points += [p + s * wide * k, p - s * wide * k, p + s * wide * 0.36 * k + o * thick * k, p - s * wide * 0.36 * k + o * thick * k, p + s * wide * 0.36 * k - o * thick * k, p - s * wide * 0.36 * k - o * thick * k]
    g.hull(points, **more)
def quill(g, path, wide, thick, **more):
    """A feather cut from one stone, with facets on both sides of its ridge."""
    c = curve(path); points = [c(0), c(1)]; n = A(0, 0, 1)
    for t, k in ((0.10, 0.55), (0.34, 0.92), (0.60, 1.0), (0.82, 0.66)):
        p = c(t); w = unit(c(t + 0.02) - c(t - 0.02)); s = unit(np.cross(w, n)); points += [p + s * wide * k, p - s * wide * k, p + n * thick * k + s * wide * 0.12, p - n * thick * k * 0.5]
    g.hull(points, **{'bevel': 0.004, **more})
def grip(g, a, b, r, n=9):
    """Wound with gold wire."""
    a, b = A(*a), A(*b); g.blade([a, mix(a, b, 0.5), b], [r * 0.85, r * 1.1, r * 0.85], [r * 0.8, r, r * 0.8], prof=OCTA, n=6, mat=STONE, bevel=0.003)
    for i in range(n): p = mix(a, b, (i + 0.5) / n); g.blade([p + A(math.cos(k / 10 * math.tau) * r * 1.16, 0.006 * math.sin(k / 10 * math.tau), math.sin(k / 10 * math.tau) * r * 1.1) for k in range(11)], 0.0065, 0.0065, prof=RIDGE, n=12, mat=GOLD, closed=True, face=(0, 1, 0), bevel=0)

def winged(g):
    g.form.update(front=0.34, high=0.20); g.at((0, 0.03, 0), 0, 1.0, lambda: sword(g)); g.heart((0, 0.47, 0.06), 0.18, 0.6); g.grow(0.93)
def sword(g):
    c = A(0, 0.47, 0)
    # Each side of the blade is a row of stones that meet in chevrons, every other one ground at another angle; down the middle runs a row of cut ones.
    wide = lambda y: 0.140 - 0.034 * y
    for s in (1, -1):
        for i in range(7):
            y, y2 = 0.0 + i * 0.105, 0.0 + (i + 1) * 0.105; t = 1 if i % 2 else -1; points = []
            for h in (y, y2): w = wide(h); points += [(0, h + 0.05, 0.046), (0, h + 0.05, -0.036), (w, h - 0.03, 0.0), (w * 0.55, h + 0.006, 0.036 + 0.005 * t * (1 if h == y else -1)), (w * 0.55, h + 0.006, -0.028)]
            g.hull([c + A(s * p[0], p[1], p[2]) for p in points], bevel=0.0028)
        w = wide(0.735); g.hull([c + A(s * x, h, z) for x, h, z in ((0, 0.785, 0.046), (0, 0.785, -0.036), (w, 0.705, 0), (w * 0.55, 0.741, 0.038), (w * 0.55, 0.741, -0.028), (w * 0.93, 0.76, 0), (0, 0.84, 0.040), (0, 0.91, 0))], bevel=0.0028)
    for i in range(6): y = 0.155 + i * 0.105; r = 0.030 - i * 0.0022; g.hull([c + A(0, y + r * 1.9, 0.050), c + A(0, y - r * 1.9, 0.050), c + A(r, y, 0.050), c + A(-r, y, 0.050), c + A(r * 0.4, y + r * 0.5, 0.076), c + A(-r * 0.4, y + r * 0.5, 0.076), c + A(r * 0.4, y - r * 0.5, 0.076), c + A(-r * 0.4, y - r * 0.5, 0.076), c + A(0, y, 0.03)], mat=PALE, bevel=0.0025)
    # The hilt.
    grip(g, c + A(0, -0.08, 0), c + A(0, -0.33, 0), 0.032); g.cut(c + A(0, -0.385, 0.01), 0.062, (0, 0.15, 1), n=7); g.ball(c + A(0, -0.345, 0), 0.036, GOLD, fine=2)
    for s in (1, -1):
        g.blade([c + A(s * 0.03, -0.03, 0.02), c + A(s * 0.13, -0.055, 0.03), c + A(s * 0.215, -0.02, 0.035), c + A(s * 0.25, 0.045, 0.03)], [0.034, 0.030, 0.026, 0], [0.034, 0.03, 0.024, 0], prof=CUT, n=10, mat=GOLD, bevel=0.005)
        g.brilliant(c + A(s * 0.14, -0.05, 0.065), 0.026, (0, 0.2, 1), n=6, bevel=0.002)
    g.blade([c + A(math.cos(k / 16 * math.tau) * 0.108, math.sin(k / 16 * math.tau) * 0.108, 0.035) for k in range(17)], 0.016, 0.02, prof=CUT, n=24, mat=GOLD, closed=True, bevel=0.003)
    g.cut(c + A(0, 0, 0.05), 0.105, (0, 0.2, 1))
    # Wings of cut feathers in three rows, which rise on both sides of the blade.
    arm = curve([(0.08, 0.47, -0.02), (0.20, 0.57, -0.02), (0.31, 0.70, -0.02), (0.36, 0.83, -0.02)])
    def wing(s):
        def row(n, t0, t1, a0, a1, long, wide, z, bend):
            l, w = along(long), along(wide)
            for i in range(n):
                k = i / (n - 1); p = arm(mix(t0, t1, k)) + A(0, 0, z + 0.008 * (i % 2)); a = mix(a0, a1, k ** 0.85)
                quill(g, [p, polar(a - bend, l(k) * 0.5, p) + A(0, 0, 0.025), polar(a, l(k), p) + A(0, 0, 0.0)], w(k), 0.018)
        row(11, 1.0, 0.06, 84, -46, [0.38, 0.44, 0.43, 0.40, 0.37, 0.34, 0.30], [0.054, 0.062, 0.062, 0.058], -0.05, 13)
        row(9, 0.95, 0.08, 76, -38, [0.24, 0.28, 0.27, 0.24, 0.20], [0.040, 0.046, 0.046, 0.040], 0.0, 12)
        row(7, 0.9, 0.1, 68, -28, [0.13, 0.155, 0.15, 0.12], [0.030, 0.034, 0.034, 0.03], 0.045, 10)
        # Along its arm a row of cut stones in gold.
        g.blade([arm(k / 6) + A(-0.012, 0.004, 0.045) for k in range(7)], [0.016, 0.022, 0.018, 0.014, 0], [0.022, 0.026, 0.022, 0.016, 0], prof=CUT, n=10, mat=GOLD, bevel=0.003)
        for i in range(8): g.brilliant(arm(0.08 + i * 0.118) + A(0, 0, 0.072), 0.031 - 0.0016 * i, (0.1, 0.2, 1), n=6, turn=0.4 * i, bevel=0.002)
    g.mirror(wing)


def arrow(g):
    g.form.update(front=0.13, high=0.13)
    g.rubble(0.165, 0.06, 5)
    def half(s): # Struck in broad flakes, with barbs and a stem.
        g.hull([(0, 0.44, 0), (0, 0.33, 0.045), (0.062, 0.28, 0), (0.0, 0.24, 0.052), (0.0, 0.3, -0.03), (0, 0.24, -0.03), (0.03, 0.29, 0.03)], bevel=0.003); g.hull([(0, 0.245, 0.052), (0.066, 0.275, 0), (0.125, 0.11, 0.0), (0.07, 0.14, 0.032), (0, 0.13, 0.05), (0, 0.13, -0.03), (0, 0.24, -0.03), (0.06, 0.20, 0.038)], bevel=0.003)
    g.mirror(half); g.hull([(s * x, y, z) for s in (1, -1) for x, y, z in ((0.036, 0.15, 0.03), (0.030, 0.06, 0.03), (0.050, -0.01, 0.02), (0.036, 0.15, -0.02), (0.05, -0.01, -0.02))], bevel=0.004); g.heart((0, 0.18, 0.0), 0.12, 0.45)

def blade_(g, c, down, w, rows, long=1.0):
    """The blade of the winged sword, smaller, from `c` on: `down` is -1 when it points at the ground."""
    c = A(*c)
    for s in (1, -1):
        for i in range(rows):
            y, y2 = i / rows, (i + 1) / rows; points = []
            for h in (y, y2): k = w * (1 - 0.22 * h); last = h == 1; points += [(0, h + 0.03, 0.44 * w), (0, h + 0.03, -0.34 * w), (k, h - 0.03, 0), (k * 0.55, h, 0.36 * w * (1.15 if (h == y) == (i % 2 == 0) else 0.85)), (k * 0.55, h, -0.26 * w)]
            g.hull([c + A(s * p[0], down * p[1] * long, p[2]) for p in points], bevel=0.0025)
        k = w * 0.78; g.hull([c + A(s * x, down * (long + h), z) for x, h, z in ((0, 0.03 * long, 0.44 * w), (0, 0.03 * long, -0.34 * w), (k, -0.03 * long, 0), (k * 0.55, 0, 0.36 * w), (k * 0.55, 0, -0.26 * w), (0, k * 1.0, 0.36 * w), (0, k * 2.1, 0))], bevel=0.0025)

def dagger(g):
    g.form.update(front=0.18, high=0.14); g.at((0.015, 0.0, 0), (0, 0, -14), 1, lambda: stuck(g)); g.rubble(0.16, 0.055, 5); g.heart((0.06, 0.38, 0.04), 0.13, 0.5); g.grow(1.06)
def stuck(g):
    c = A(0, 0.385, 0.02); blade_(g, c, -1, 0.100, 4, 0.25); grip(g, c + A(0, 0.04, 0), c + A(0, 0.17, 0), 0.024, 6); g.cut(c + A(0, 0.215, 0.005), 0.046, (0, 0.2, 1), n=6)
    for s in (1, -1): g.blade([c + A(0, 0.02, 0), c + A(s * 0.085, 0.015, 0.0), c + A(s * 0.145, -0.03, 0.0), c + A(s * 0.17, -0.085, 0.0)], [0.028, 0.026, 0.020, 0], [0.03, 0.026, 0.02, 0], prof=CUT, n=8, mat=GOLD, bevel=0.004); quill(g, [c + A(s * 0.04, 0.03, 0.0), c + A(s * 0.13, 0.055, 0.01), c + A(s * 0.205, 0.045, 0.0)], 0.030, 0.02)
    g.cut(c + A(0, 0.015, 0.03), 0.042, (0, 0.2, 1), n=7)

def stone_(g):
    g.form.update(front=0.24, high=0.14); c = A(0, 0.66, 0)
    blade_(g, c, -1, 0.086, 5, 0.46); grip(g, c + A(0, 0.04, 0), c + A(0, 0.215, 0), 0.028, 7); g.cut(c + A(0, 0.265, 0.005), 0.054, (0, 0.2, 1), n=7); g.cut(c + A(0, 0.01, 0.035), 0.058, (0, 0.2, 1), n=8)
    for s in (1, -1): g.blade([c + A(0, 0.01, 0), c + A(s * 0.12, 0.012, 0.005), c + A(s * 0.215, 0.03, 0.01)], [0.030, 0.026, 0.030], [0.032, 0.026, 0.026], prof=CUT, n=7, mat=GOLD, bevel=0.005); g.brilliant(c + A(s * 0.235, 0.034, 0.012), 0.044, (s * 0.2, 0.2, 1), n=6, bevel=0.003)
    # The stone that holds it, with crystals where it was split.
    g.rock((-0.13, 0.08, 0.0), (0.21, 0.15, 0.17), 15); g.rock((0.16, 0.06, 0.02), (0.19, 0.12, 0.16), 14); g.rock((0.02, 0.02, 0.14), (0.20, 0.08, 0.10), 12)
    for x, z, l, t, r in ((-0.06, 0.13, 0.17, 22, 0.036), (0.07, 0.14, 0.15, -24, 0.034), (-0.17, 0.13, 0.12, 38, 0.030), (0.18, 0.13, 0.12, -40, 0.030), (0.0, 0.17, 0.10, 4, 0.028), (-0.26, 0.06, 0.11, 55, 0.026), (0.28, 0.06, 0.10, -55, 0.026)): a = math.radians(90 + t); g.spear((x, 0.06, z), (x + math.cos(a) * l, 0.06 + math.sin(a) * l * 1.15, z + 0.06), r, 0.5, 0.8, n=6, roll=x * 9, bevel=0.003)
    g.heart((0, 0.20, 0.07), 0.2, 0.7)
    g.grow(0.88)

def shield(g):
    g.form.update(front=0.28, high=0.15, base='base2'); g.at((0, 0.02, 0), 0, 1.0, lambda: arms(g)); g.heart((0, 0.56, 0.10), 0.22, 0.6); g.grow(1.04)
def arms(g):
    for s in (1, -1): # Two swords cross behind it.
        def one():
            c = A(0, -0.40, -0.07); blade_(g, c, 1, 0.070, 7, 0.90); grip(g, c - A(0, 0.03, 0), c - A(0, 0.13, 0), 0.022, 5); g.cut(c - A(0, 0.165, 0), 0.036, (0, 0.2, 1), n=6)
            g.blade([c + A(-0.11, 0.015, 0), c, c + A(0.11, 0.015, 0)], [0.02, 0.022, 0.02], 0.024, prof=CUT, n=6, mat=GOLD, bevel=0.004)
        g.at((0, 0.50, 0), (0, 0, s * 42), 1, one)
    c = A(0, 0.53, 0.06); rim = [(0, 0.30), (0.135, 0.315), (0.255, 0.275), (0.265, 0.11), (0.22, -0.07), (0.125, -0.22), (0, -0.32)]
    z = lambda x, y: 0.085 - 0.62 * x * x - 0.25 * y * y
    # Its field is cut in rays that go out from the middle, each of two stones.
    path = curve([(x, y, 0) for x, y in rim])
    def half(s):
        for i in range(7):
            p, q = [path(t) * A(0.94, 0.94, 1) for t in (i / 7, (i + 1) / 7)]; o = A(0, 0.05, 0); e = lambda w, k: c + A(*(mix(o, w, k))[:2], z(*mix(o, w, k)[:2]))
            for k0, k1, up in ((0.30, 0.66, 0.018), (0.67, 1.0, 0.022)):
                pts = [e(p, k0), e(q, k0), e(p, k1), e(q, k1)]; g.hull(pts + [x - A(0, 0, 0.05) for x in pts] + [e((p + q) / 2, mix(k0, k1, 0.62)) + A(0, 0, up), e((p + q) / 2, k0) + A(0, 0, up * 0.3)], bevel=0.0028)
        g.blade([c + A(x, y, z(x, y) - 0.005) for x, y in rim], 0.024, 0.036, prof=CUT, n=22, mat=GOLD, bevel=0.005)
        for x, y in rim[1:6]: g.brilliant(c + A(x, y, z(x, y) + 0.030), 0.021, (0, 0.1, 1), n=6, bevel=0.002)
    g.mirror(half); g.cut(c + A(0, 0.05, 0.10), 0.115, (0, 0.2, 1)); g.blade([c + A(math.cos(k / 16 * math.tau) * 0.120, 0.05 + math.sin(k / 16 * math.tau) * 0.120, 0.095) for k in range(17)], 0.014, 0.02, prof=CUT, n=24, mat=GOLD, closed=True, bevel=0.003)

def helm(g):
    g.form.update(front=0.30, high=0.17); g.at((0, 0.02, 0), 0, 1.0, lambda: casque(g)); g.heart((0, 0.62, 0.12), 0.26, 0.9); g.grow(0.82)
def casque(g):
    c = A(0, 0.50, 0.0); g.ball(c + A(0, 0.0, 0), 0.23, STONE, fine=3, shape=lambda V: V * A(0.9, 1.35, 0.85))
    dome = lambda a, y, k=1.0: c + A(math.sin(a) * 0.262 * k * math.sqrt(max(0, 1 - ((y - 0.06) / 0.40) ** 2 if y > 0.06 else 1)), y, math.cos(a) * 0.235 * k * math.sqrt(max(0, 1 - ((y - 0.06) / 0.40) ** 2 if y > 0.06 else 1)))
    # Plates from the brow to the crown, each of one stone.
    for i in range(8):
        a, b = (i / 8) * math.tau, ((i + 1) / 8) * math.tau; m = (a + b) / 2
        for y, y2 in ((0.10, 0.26), (0.26, 0.44)): g.hull([dome(a, y), dome(b, y), dome(a, y2), dome(b, y2), dome(m, (y + y2) / 2 - 0.01, 1.10), dome(a, y, 0.8), dome(b, y, 0.8), dome(m, y2, 0.7)], bevel=0.004)
    g.blade([dome(k / 20 * math.tau, 0.085, 1.07) for k in range(21)], 0.030, 0.022, prof=CUT, n=30, mat=GOLD, closed=True, face=(0, 1, 0), bevel=0.005)
    for i in range(-2, 3): g.brilliant(dome(i * 0.42, 0.085, 1.12), 0.032 if i else 0.050, (math.sin(i * 0.42), 0.1, math.cos(i * 0.42)), n=7, bevel=0.003)
    def side(s): # Cheek pieces that leave the eyes and a slit for the breath.
        g.hull([c + A(*p) for p in ((0.030, -0.035, 0.265), (0.030, -0.27, 0.285), (0.085, -0.33, 0.25), (0.13, -0.075, 0.245), (0.10, -0.16, 0.285), (0.04, -0.25, 0.22), (0.12, -0.10, 0.20))], bevel=0.004); g.hull([c + A(*p) for p in ((0.135, -0.065, 0.245), (0.235, 0.06, 0.14), (0.262, 0.05, 0.02), (0.235, -0.27, 0.03), (0.15, -0.34, 0.17), (0.090, -0.33, 0.25), (0.20, -0.12, 0.20), (0.2, -0.1, 0.05), (0.19, 0.05, 0.19))], bevel=0.004)
        g.hull([c + A(*p) for p in ((0.262, 0.06, 0.02), (0.235, -0.27, 0.03), (0.24, 0.06, -0.10), (0.20, -0.30, -0.10), (0.27, -0.10, -0.03), (0.15, -0.1, 0))], bevel=0.004)
        g.blade([c + A(0.045, 0.040, 0.258), c + A(0.12, 0.030, 0.240), c + A(0.20, 0.060, 0.175)], [0.0, 0.020, 0], [0, 0.02, 0], mat=HOT, prof=FULL, n=6, bevel=0)
        g.cut(c + A(0.262, 0.045, 0.085), 0.062, (0.5, 0.2, 1), n=7); 
    g.mirror(side); g.spear(c + A(0, 0.11, 0.262), c + A(0, -0.15, 0.315), 0.034, 0.3, 0.7, n=6, flat=0.7, bevel=0.004)
    # The crest stands across the crown like a fan.
    o = c + A(0, 0.33, 0.02)
    for r0, r1, n, w, zz in ((0.10, 0.60, 19, 0.050, -0.05), (0.10, 0.47, 16, 0.046, -0.005), (0.08, 0.33, 13, 0.040, 0.035)):
        for i in range(n): a = mix(186, -6, i / (n - 1)); l = r1 * (0.88 + 0.12 * math.sin(math.radians(a))); quill(g, [o + polar(a, r0) + A(0, 0, zz), o + polar(a, l * 0.6) + A(0, 0, zz + 0.02), o + polar(a, l) + A(0, 0, zz)], w, 0.02)
    g.blade([o + polar(a, 0.145) + A(0, 0, 0.055) for a in range(180, -1, -15)], 0.018, 0.022, prof=CUT, n=18, mat=GOLD, bevel=0.003)
    for i in range(7): g.brilliant(o + polar(mix(165, 15, i / 6), 0.145) + A(0, 0, 0.085), 0.022, (0, 0.2, 1), n=6, bevel=0.002)

MODELS = {'2-0': arrow, '2-1': dagger, '2-2': stone_, '2-3': shield, '2-4': helm, '2-5': winged}
