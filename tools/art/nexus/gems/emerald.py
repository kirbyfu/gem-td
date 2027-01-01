"""Emerald grows: a bud, the first leaves, clover, a lotus, a fir, and the great tree."""
from kit import *

# Two round halves with a groove between them, and a keel below.
LEAF = [(1, 0, 1), (0.72, 0.5, 0), (0.36, 0.72, 0), (0.05, 0.3, 0), (0, 0.16, 1), (-0.05, 0.3, 0), (-0.36, 0.72, 0), (-0.72, 0.5, 0), (-1, 0, 1), (0, -0.75, 1)]
def leaf(g, path, w, face=(0, 0.3, 1), deep=0.42, n=9, **more): g.blade(path, [w * 0.12, w * 0.72, w, w * 0.9, w * 0.52, 0], [w * 0.15, w * deep, w * deep, w * deep * 0.8, w * deep * 0.45, 0], prof=more.pop('prof', LEAF), n=n, face=face, **more)
def stem(g, path, r, mat=GEM, n=9): g.blade(path, r, r, prof=ROUND, n=n, mat=mat, bevel=0)

def bud(g):
    g.form.update(front=0.13, high=0.12)
    leaf(g, [(-0.02, -0.02, 0), (-0.085, 0.15, 0.02), (-0.02, 0.40, 0.0)], 0.085, (0.5, 0.2, 1), 0.8); leaf(g, [(0.0, -0.02, 0.0), (0.07, 0.14, -0.01), (0.06, 0.33, -0.02)], 0.075, (-0.6, 0.2, 1), 0.7)
    leaf(g, [(0.05, -0.01, 0.05), (0.13, 0.08, 0.08), (0.215, 0.17, 0.08)], 0.052, (-0.3, 0.9, 0.8), 0.6); g.rubble(0.16, 0.07, 5); g.heart((0, 0.08, 0), 0.14, 0.8)

def sprout(g):
    g.form.update(front=0.18, high=0.13)
    stem(g, [(0, -0.02, 0), (0.02, 0.12, 0.01), (0, 0.27, 0)], [0.035, 0.026, 0.028])
    leaf(g, [(0, 0.24, 0), (-0.14, 0.40, 0.05), (-0.29, 0.45, 0.06), (-0.43, 0.41, 0.06)], 0.115, (0.1, 0.8, 1)); leaf(g, [(0, 0.24, 0), (0.09, 0.45, 0.03), (0.21, 0.59, 0.04), (0.36, 0.66, 0.02)], 0.125, (-0.35, 0.5, 1))
    leaf(g, [(0, 0.26, 0.0), (-0.015, 0.35, 0.03), (0.0, 0.45, 0.02)], 0.032, n=6)
    leaf(g, [(0.01, 0.03, 0.02), (0.09, 0.06, 0.09), (0.19, 0.04, 0.13)], 0.05, (0, 1, 0.6), n=7); leaf(g, [(-0.01, 0.03, 0.02), (-0.08, 0.05, 0.10), (-0.16, 0.03, 0.15)], 0.045, (0, 1, 0.6), n=7)
    g.rubble(0.14, 0.055, 4); g.heart((0, 0.26, 0.02), 0.15, 0.8)

def clover(g):
    g.form.update(front=0.24, high=0.13)
    c = A(0, 0.525, 0.02); stem(g, [(0.07, -0.02, -0.02), (0.10, 0.2, -0.03), (0.03, 0.42, -0.01), (0, 0.54, 0)], [0.042, 0.03, 0.028, 0.03])
    # Each leaf is a heart: two lobes that meet in a crease, with a notch between their round ends.
    rim = [(0.0, 0.012), (0.095, 0.13), (0.180, 0.235), (0.204, 0.315), (0.182, 0.385), (0.125, 0.415), (0.060, 0.392), (0.0, 0.305)]
    rim = [(x * 1.22, y * 0.97) for x, y in rim]
    def lobe(_):
        at = lambda k, x, y, z: (mix(0.105, x, k), mix(0.265, y, k), z + 0.10 * mix(0.105, x, k))
        g.hull([at(1, x, y, 0.012) for x, y in rim] + [at(0.60, x, y, 0.058) for x, y in rim] + [at(0.5, x, y, -0.03) for x, y in rim[::2]], bevel=0.004)
    for a in (90, 210, 330): g.at(c, a - 90, 1, lambda: g.mirror(lobe))
    for p, w in (([(0.07, 0.02, 0.0), (0.2, 0.13, 0.08), (0.33, 0.12, 0.13), (0.43, 0.04, 0.15)], 0.07), ([(0.06, 0.02, 0.0), (-0.1, 0.12, 0.1), (-0.24, 0.12, 0.15), (-0.35, 0.03, 0.17)], 0.07)): leaf(g, p, w, (0, 1, 0.7))
    g.heart(c, 0.2, 0.9); g.grow(0.93)

def lotus(g):
    g.form.update(front=0.28, high=0.15, base='base2')
    c = A(0, 0.10, 0)
    def ring(n, off, long, up, w, squash=0.72, full=360, turn=0):
        for i in range(n):
            a = math.radians(turn + (i + off) * full / n); d = A(math.cos(a), 0, math.sin(a) * squash); d_ = unit(d); k = max(0, -math.sin(a)); l = long * (1 + 0.10 * k); e = math.radians(up + 14 * k)
            at = lambda r, h: c + d * r * l * math.cos(e) + A(0, h * l * math.sin(e), 0)
            g.blade([at(0.10, 0.0), at(0.52, 0.20), at(0.86, 0.58), at(0.98, 1.0)], [w * 0.35, w * 0.92, w, w * 0.72, 0], [0.03, 0.045, 0.04, 0.026, 0], prof=LEAF, n=10, face=-d_ + A(0, 0.9 if up < 50 else 0.5, 0.25))
    ring(8, 0.0, 0.60, 24, 0.155); ring(8, 0.5, 0.70, 47, 0.155); ring(7, 0.25, 0.76, 64, 0.14, 0.6); ring(5, 0.3, 0.64, 76, 0.11, 0.5)
    g.brilliant(c + A(0, 0.24, 0.06), 0.085, (0, 0.75, 1), n=8, mat=HOT, bevel=0.005)
    for i in range(10): a = i * 36; g.ball(c + A(math.cos(math.radians(a)) * 0.115, 0.20 + 0.03 * math.sin(math.radians(a)), 0.07 + math.sin(math.radians(a)) * 0.09), 0.016, GOLD, fine=1)
    g.heart(c + A(0, 0.16, 0.02), 0.24, 1); g.grow(0.935)

def fir(g): g.at((0, 0, 0), 0, 0.94, lambda: pine(g)); g.form.update(front=0.30, high=0.17); g.heart((0, 0.46, 0.05), 0.31, 0.8)
def pine(g):
    """Storeys of ridged blades that hang outward, each storey shading the one below."""
    stem(g, [(0, -0.03, 0), (0, 0.45, -0.02), (0, 1.0, -0.02)], [0.085, 0.05, 0.02], GOLD)
    for s, (y, wide, n, drop) in enumerate([(0.37, 0.64, 15, 0.27), (0.56, 0.53, 13, 0.26), (0.74, 0.42, 11, 0.25), (0.91, 0.30, 9, 0.22), (1.05, 0.19, 7, 0.19)]):
        g.hull([A(math.cos(k / 9 * math.tau) * wide * 0.42, y - drop * 0.75, math.sin(k / 9 * math.tau) * wide * 0.34 - 0.03) for k in range(9)] + [(0, y, -0.03)], bevel=0)
        for layer, (reach, lift, width) in enumerate([(1.0, 0.0, 1.0), (0.72, 0.035, 0.92)]):
            for i in range(n):
                a = (i + s * 0.37 + layer * 0.5 + g.dice.uniform(-0.1, 0.1)) / n * math.tau + 1.25; r = wide * reach * g.dice.uniform(0.92, 1.05); d = A(math.cos(a), 0, math.sin(a) * 0.82); w = wide * math.sin(math.pi / n) * width; o = A(0, y + lift, -0.02)
                # Down along the storey, and the tip lifted a little.
                g.blade([o + d * 0.03, o + d * r * 0.38 - A(0, drop * 0.38 * reach, 0), o + d * r * 0.74 - A(0, drop * 0.82 * reach, 0), o + d * r - A(0, drop * 0.92 * reach, 0)], [w * 0.35, w * 0.9, w * 0.95, 0], [0.02, 0.045, 0.045, 0], prof=RIDGE, n=7, face=d * 0.5 + A(0, 1, 0), bevel=0.005)
    g.spear((0, 0.95, -0.02), (0, 1.29, -0.02), 0.07, 0.25, 0.8, n=6)

def tree(g):
    g.at((0, 0, 0), 0, 0.90, lambda: oak(g)); g.heart((0, 0.82, -0.06), 0.65, 1.0); g.heart((0, 0.50, 0.14), 0.23, 0.7)
    g.form.update(front=0.34, high=0.19)
def oak(g):
    # The trunk: strands that wind about each other, and part above into boughs and below into roots.
    ends = [(-0.44, 0.74, 0.02), (0.45, 0.76, 0.0), (-0.18, 0.95, -0.06), (0.2, 0.98, -0.07), (0.0, 0.82, 0.10)]; roots = [(-0.37, -0.03, 0.10), (0.38, -0.03, 0.08), (-0.20, -0.04, 0.27), (0.21, -0.04, 0.26), (0.02, -0.04, 0.31)]
    for i, (e, r) in enumerate(zip(ends, roots)):
        a = i / 5 * math.tau; t = lambda y, k, q: (math.cos(a + k) * q, y, math.sin(a + k) * q)
        stem(g, [r, (r[0] * 0.55, 0.05, r[2] * 0.6), t(0.16, 0.3, 0.075), t(0.33, 1.3, 0.055), t(0.48, 2.2, 0.065), (e[0] * 0.5, 0.63, e[2] * 0.6), e], [0.008, 0.045, 0.062, 0.05, 0.048, 0.038, 0.016], GOLD, 18)
    def cloud(c, r, n):
        n = int(n * 1.5)
        """Leaves like shingles on a dome."""
        c = A(*c); g.ball(c - A(0, 0.03, 0), r * 0.60, fine=2, shape=lambda V: V * A(1.1, 0.78, 0.9))
        for i, d in enumerate(sphere(n)):
            if d[1] < -0.55 or d[2] < -0.55: continue
            out = unit(d * A(1, 1.15, 1)); p = c + d * A(1.12, 0.80, 0.92) * r * 0.72; down = unit(A(out[0] * 0.9, -1.0 + out[1] * 0.35, out[2] * 0.7) - out * np.dot(A(out[0] * 0.9, -1.0 + out[1] * 0.35, out[2] * 0.7), out))
            if out[1] > 0.9: down = unit(A(g.dice.uniform(-1, 1), 0, 0.6))
            l = r * g.dice.uniform(0.66, 0.88); w = l * 0.29
            # Cut, not carved: with a ridge, and facets that fall away from it to a thin edge.
            s = unit(np.cross(down, out)); at = lambda t, k, h: p + down * l * t + s * k * w + out * h
            g.hull([at(-0.42, 0, 0), *(at(t, k * q, h) for t, k, h in ((-0.10, 0.85, 0.022), (0.22, 1.0, 0.028), (0.50, 0.66, 0.018)) for q in (1, -1)), at(-0.12, 0, 0.046), at(0.25, 0, 0.056), at(0.12, 0, 0.012), at(0.80, 0, -0.004)], bevel=0.003)
    for c, r, n in [((0, 1.16, -0.16), 0.23, 30), ((-0.24, 1.08, -0.12), 0.21, 28), ((0.25, 1.10, -0.13), 0.21, 28), ((-0.44, 0.89, -0.05), 0.19, 26), ((0.45, 0.91, -0.06), 0.19, 26), ((0.01, 0.97, 0.03), 0.22, 30), ((-0.24, 0.86, 0.08), 0.175, 24), ((0.25, 0.87, 0.08), 0.175, 24), ((-0.53, 0.72, 0.03), 0.12, 20), ((0.54, 0.73, 0.02), 0.12, 20), ((0.01, 0.77, 0.16), 0.13, 20)]: cloud(c, r, n)

MODELS = {'3-0': bud, '3-1': sprout, '3-2': clover, '3-3': lotus, '3-4': fir, '3-5': tree}
