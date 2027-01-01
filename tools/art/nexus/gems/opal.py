"""Opal is the moon: its first sliver, with a star, full over a wave, old and new in one, in a halo, and as it draws the tides."""
from kit import *
from sapphire import star

LUNE = [(1, 0, 1), (0.8, 0.42, 0), (0.45, 0.74, 0), (0, 0.9, 0), (-0.45, 0.78, 0), (-0.8, 0.46, 0), (-1, 0, 1), (-0.5, -0.5, 0), (0.5, -0.5, 0)]
def crescent(g, c, r, a0, a1, w, deep=0.62, mat=OPAL):
    c = A(*c); g.blade([polar(mix(a0, a1, i / 12), r, c) for i in range(13)], [0, w * 0.45, w * 0.82, w, w * 0.82, w * 0.45, 0], [0, w * deep * 0.5, w * deep * 0.85, w * deep, w * deep * 0.85, w * deep * 0.5, 0], prof=LUNE, n=26, mat=mat, bevel=0.006, pace=lambda t: 0.5 - 0.5 * math.cos(t * math.pi) * (0.75 + 0.25 * math.cos(t * math.pi) ** 2))

def moon(g, c, r, seed=3, mat=OPAL):
    """With its craters."""
    import random
    d = random.Random(seed); pits = []
    while len(pits) < 15:
        p = unit(A(d.gauss(0, 1), d.gauss(0, 1), d.gauss(0.5, 1)))
        if p[2] < -0.2: continue
        q = d.choice([0.34, 0.24, 0.17, 0.13, 0.10])
        if all(math.acos(max(-1, min(1, float(p @ o)))) > (q + s) * 1.05 for o, s in pits): pits.append((p, q))
    def shape(V):
        h = np.zeros(len(V))
        for p, q in pits:
            x = np.arccos(np.clip(V @ p, -1, 1)) / q; h += np.where(x < 1, (x * x - 1) * 0.34 * q + 0.07 * q, 0.07 * q * np.exp(-((x - 1) / 0.16) ** 2 * 1.0)) * (x < 1.6)
        return V * (1 + h * 0.9)[:, None]
    g.ball(c, r, mat, fine=3 if g.coarse else 5, shape=shape)

def wave(g, paths, mat=SEA, flat=0.5, foam=True):
    """Strands of water beside each other, each ending in a curl."""
    for path, w in paths:
        g.blade(path, [0, w * 0.9, w, w * 0.9, w * 0.6, 0], [0, w * flat, w * flat, w * flat * 0.8, w * 0.25, 0], n=34, mat=mat, roll=[0, 8, -6, 0])

def curl(x, y, r, turn, side=1, z=0.0, tail=()):
    """A path that comes from `tail` and rolls up round a place."""
    return [*tail, *[(x + side * math.cos(math.radians(a)) * r * k, y + math.sin(math.radians(a)) * r * k, z) for a, k in ((180, 1.0), (125, 1.0), (70, 0.96), (15, 0.88), (-40, 0.74), (-85, 0.58))[:turn]]]

def first(g):
    g.form.update(front=0.13, high=0.13)
    crescent(g, (0.045, 0.245, 0.02), 0.17, 55, 300, 0.05); g.rubble(0.15, 0.065, 5); g.heart((-0.1, 0.22, 0.02), 0.12, 0.4)

def star_(g):
    g.form.update(front=0.18, high=0.14)
    crescent(g, (0.06, 0.355, 0), 0.25, 48, 302, 0.098)
    c = A(0.145, 0.37, 0.03)
    star(g, c, [(i * 45, 0.14 if i % 2 == 0 else 0.075) for i in range(8)], 0.04, 0.035, mat=PALE, bevel=0.002)
    g.heart(c, 0.1, 0.7); g.heart((-0.15, 0.3, 0), 0.15, 0.3)

def risen(g):
    g.at((0, 0, 0), 0, 0.87, lambda: dusk(g))
    g.form.update(front=0.24, high=0.14); g.heart((0.03, 0.43, 0.05), 0.22, 0.45)
def dusk(g):
    moon(g, (0.03, 0.56, -0.07), 0.30)
    wave(g, [(curl(-0.27, 0.27, 0.13, 6, z=0.10, tail=[(0.30, 0.02, 0.10), (-0.10, 0.04, 0.12), (-0.36, 0.11, 0.11)]), 0.075), ([(0.36, 0.0, 0.16), (0.0, 0.0, 0.2), (-0.30, 0.03, 0.18), (-0.45, 0.16, 0.13), (-0.46, 0.31, 0.10)], 0.07),
             ([(-0.25, 0.02, 0.17), (0.10, 0.08, 0.17), (0.31, 0.17, 0.14), (0.40, 0.33, 0.10)], 0.075), ([(-0.2, 0.0, 0.25), (0.1, 0.0, 0.26), (0.33, 0.05, 0.22), (0.47, 0.19, 0.16)], 0.06)])

def arms(g):
    g.form.update(front=0.28, high=0.16, base='base2')
    crescent(g, (0.03, 0.57, 0), 0.43, 62, 326, 0.18, 0.7); moon(g, (0.135, 0.60, 0.03), 0.215, 5)
    for a, r, s in ((40, 0.44, 0.045), (14, 0.48, 0.03), (-10, 0.45, 0.04)):
        c = polar(a, r, (0.06, 0.58, 0.03))
        star(g, c, [(i * 90, s * 1.7) for i in range(4)], s * 0.45, s * 0.5, mat=PALE, bevel=0.0015)
    g.heart((0.12, 0.6, 0.0), 0.25, 0.5)

def halo(g):
    g.form.update(front=0.30, high=0.17)
    c = A(0, 0.66, 0); moon(g, c + A(0, 0, 0.02), 0.345, 8)
    g.blade([polar(i * 15, 0.485, c - A(0, 0, 0.03)) for i in range(25)], 0.030, 0.034, prof=CUT, n=48, mat=GOLD, closed=True, bevel=0.005)
    for i in range(24): a = i * 15 + 7.5; g.spear(polar(a, 0.50, c - A(0, 0, 0.03)), polar(a, 0.60 if i % 2 else 0.565, c - A(0, 0, 0.03)), 0.030, 0.35, 0.8, n=4, flat=0.8, mat=OPAL, bevel=0.004)
    for i in range(4):
        a = i * 90; g.spear(polar(a, 0.445, c), polar(a, 0.645 if i != 1 else 0.74, c), 0.075, 0.3, 0.5, n=4, flat=0.8, mat=OPAL, bevel=0.007); g.brilliant(polar(a, 0.485, c) + A(0, 0, 0.045), 0.045, n=6, mat=PALE, bevel=0.003)
    for i in range(4): g.ball(polar(i * 90 + 45, 0.485, c) + A(0, 0, 0.0), 0.05, OPAL, fine=3)
    g.heart(c, 0.34, 0.5)

def tides(g):
    g.form.update(front=0.36, high=0.20)
    moon(g, (0.05, 0.86, -0.08), 0.37, 3)
    # The great wave stands up on one side and breaks over; a lower swell runs up on the other.
    for i, (x, y, r, z, w) in enumerate([(-0.34, 0.56, 0.24, 0.10, 0.10), (-0.33, 0.50, 0.19, 0.155, 0.075), (-0.37, 0.42, 0.13, 0.20, 0.06)]):
        wave(g, [(curl(x, y, r, 5 if i < 2 else 6, z=z, tail=[(0.50, 0.02 - i * 0.01, z + 0.04), (0.05, 0.01, z + 0.10), (-0.38, 0.06 - i * 0.01, z + 0.07), (x - r * 0.97, y * 0.62, z + 0.03)]), w)])
    # Foam: small curls that roll on from its crest, and drops before them.
    for x, y, a, l, q in ((-0.24, 0.795, 40, 0.17, 0.030), (-0.35, 0.80, 75, 0.15, 0.028), (-0.46, 0.74, 108, 0.14, 0.026), (-0.135, 0.72, 2, 0.15, 0.028)):
        p = A(x, y, 0.12); g.blade([p, polar(a, l * 0.5, p), polar(a - 22, l * 0.92, p), polar(a - 52, l * 1.0, p), polar(a - 66, l * 0.78, p)], [q * 0.8, q, q * 0.8, q * 0.5, 0], [q * 0.6, q * 0.6, q * 0.5, q * 0.3, 0], n=12, mat=SEA, bevel=0.004)
    for x, y, r in ((-0.02, 0.60, 0.026), (-0.05, 0.50, 0.018), (0.035, 0.53, 0.014), (-0.18, 0.99, 0.02), (-0.33, 1.02, 0.015)): g.ball((x, y, 0.16), r, OPAL, fine=2)
    wave(g, [([(-0.35, 0.02, 0.22), (0.05, 0.05, 0.25), (0.36, 0.13, 0.20), (0.49, 0.30, 0.13), (0.53, 0.50, 0.07)], 0.10), ([(-0.3, 0.0, 0.33), (0.05, -0.01, 0.35), (0.35, 0.03, 0.30), (0.50, 0.15, 0.22), (0.56, 0.31, 0.14)], 0.075), ([(-0.48, 0.0, 0.30), (-0.2, -0.04, 0.40), (0.12, -0.05, 0.42), (0.38, -0.01, 0.37), (0.52, 0.09, 0.29)], 0.06)])
    # Its phases over it.
    for i, a in enumerate((18, 45, 72, 99, 126, 153)):
        r = [0.036, 0.046, 0.055, 0.055, 0.046, 0.036][i]; p = polar(a, 0.485, (0.05, 0.86, -0.08))
        def own(h, r=r, i=i):
            if i in (2, 3): h.ball((0, 0, 0), r, OPAL, fine=3)
            else: crescent(h, (0, 0, 0), r * 0.62, *((130, -130) if a < 90 else (50, 310)), r * (0.55 if i in (1, 4) else 0.4), 0.8)
            h.heart((0, 0, 0), 0.06, 0.6)
        g.part(p, own, bob=0.012)
    g.heart((0.05, 0.84, 0.05), 0.32, 0.5)

MODELS = {'4-0': first, '4-1': star_, '4-2': risen, '4-3': arms, '4-4': halo, '4-5': tides}
