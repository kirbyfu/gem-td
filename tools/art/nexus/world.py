"""The place: columns of basalt, the gate, the reactor, rings of the waystones, parapet, chasm. Z up. Mask: bronze, light, gloss."""
import math, random
import numpy as np
from kit import *
from cradles import *

def column(s, x, y, r, h, seed, light=1.0, lean=(0, 0), broken=0.0):
    """One hexagonal column, hewn, with a top that broke off flat or slanted."""
    R = rot(lean[0], lean[1], (seed * 37) % 60); c = (x, y, h / 2 - 0.03)
    f = pores(hewn(drum(c, r, h / 2 + 0.03, 0.014, R, 6, taper=0.03), 0.016, 5, seed), 0.0045, seed)
    if broken:
        a = seed * 1.9; n = np.array((math.sin(a) * broken, math.cos(a) * broken, 1.0), F); n /= np.linalg.norm(n); q = np.array((x, y, h - r * broken * 0.7), F); g = f
        f = lambda P: np.maximum(g(P), (P - q) @ n + F(0.012) * noise(P, 16, seed, 2))
    s.add(f, basalt(seed, light), STONE, lo=(x - r * 1.35 - abs(lean[1]) * .012, y - r * 1.35 - abs(lean[0]) * .012, -0.04), hi=(x + r * 1.35 + abs(lean[1]) * .012, y + r * 1.35 + abs(lean[0]) * .012, h + 0.08))
    # A joint across it now and then, as basalt has.
    if h > 0.45:
        z = h * (0.45 + 0.2 * math.sin(seed)); s.add(ring((x, y, z), r * 0.99, 0.009), DEEP, STONE, cut=True, k=0.004, lo=(x - r * 1.2, y - r * 1.2, z - 0.03), hi=(x + r * 1.2, y + r * 1.2, z + 0.03))

def rock(i):
    """Seven columns that fill a square, low and all nearly as high, so that many of them read as one dark wall."""
    def f():
        rnd = random.Random(i * 7 + 3); s = Sculpt(f'rock{i}', (-0.56, -0.56, -0.02), (0.56, 0.56, 0.56), 0.0088)
        r = (0.205, 0.195, 0.21, 0.19, 0.20, 0.215, 0.195, 0.205)[i]; turn = (0, 30, 12, 45, 20, 5, 38, 25)[i]; high = (0.36, 0.30, 0.40, 0.28, 0.34, 0.31, 0.38, 0.29)[i]; peak = rnd.randrange(7)
        spots = [(0, 0)] + [(math.cos(math.radians(turn + k * 60)) * r * 1.80, math.sin(math.radians(turn + k * 60)) * r * 1.80) for k in range(6)]
        for k, (x, y) in enumerate(spots):
            x, y = x + rnd.uniform(-.015, .015), y + rnd.uniform(-.015, .015); far = max(abs(x), abs(y)); q = r * (1.02 if far < 0.33 else 0.94)
            h = high * (1.0 if k == peak else rnd.uniform(0.66, 0.90)); column(s, x, y, q, h, i * 11 + k, rnd.uniform(0.75, 1.1), (rnd.uniform(-2.5, 2.5), rnd.uniform(-2.5, 2.5)), 0.16 if k == (peak + 3) % 7 else 0)
        s.finish(448, 900, far=170)
    return f

def waydisc():
    s = Sculpt('waydisc', (-0.86, -0.86, -0.04), (0.86, 0.86, 0.12), 0.0088)
    dais(s, 48, [(0.80, 0.045, 1.3), (0.60, 0.02, 0.8)], 31, 0, 0.006); groove(s, 0.70, 0.045, 0.016, bronze=True); groove(s, 0.50, 0.065, 0.012, light=0.8); s.add(drum((0, 0, 0.055), 0.36, 0.018, 0.006, None, 48), BRONZE, METAL); s.add(drum((0, 0, 0.075), 0.32, 0.012, 0.004, None, 48), DEEP, STONE, cut=True)
    for x, y, a in around(24, 0): spoke(s, a, 0.735, 0.80 if round(a) % 90 else 0.86, 0.045, 0.008)
    s.finish(640, 1500)

def hoop(name, R0, stone):
    def f():
        s = Sculpt(name, (-R0 - .1, -R0 - .1, -.08), (R0 + .1, R0 + .1, .08), 0.0074); s.grounded = False
        full = lambda w, h: (lambda P: (lambda d: length(np.maximum(d, 0)) + np.minimum(d.max(-1), 0) - F(0.005))(np.stack([np.abs(np.sqrt(P[..., 0] ** 2 + P[..., 1] ** 2) - F(R0)) - F(w), np.abs(P[..., 2]) - F(h)], -1)))
        if stone:
            # Two pieces are missing.
            gap = lambda P: np.maximum(full(0.036, 0.040)(P), F(0.075) - np.minimum(np.abs(P[..., 1] - 0.62 * P[..., 0]), 9)) if False else full(0.036, 0.040)(P)
            s.add(pores(hewn(gap, 0.014, 9, 4), 0.003), basalt(8, 1.8), WORN)
            for x, y, a in around(8, 0): c = (x * R0, y * R0, 0); s.add(box(c, (0.046, 0.022, 0.050), 0.005, rot(0, 0, a)), BRONZE, METAL, **s.near(c, 0.09))
        else:
            s.add(full(0.013, 0.020), BRONZE, METAL); s.add(full(0.024, 0.006), (0.45, 0.31, 0.19), METAL)
            for x, y, a in around(4, 0): c = (x * R0, y * R0, 0); s.add(ball(c, 0.034), BONE, WORN, **s.near(c, 0.06))
        s.finish(384, 1100)
    return f

def claw():
    """Half of the gate: a broken rib of basalt that leans over the rift. Its inside is towards +x."""
    s = Sculpt('claw', (-0.75, -0.42, -0.02), (0.85, 0.42, 2.7), 0.0165); s.grounded = True
    P_ = [(-0.35, 0, 0), (-0.48, 0, 0.7), (-0.40, 0, 1.4), (-0.08, 0, 2.0), (0.38, 0, 2.35)]
    for i in range(4):
        a, b = np.array(P_[i]), np.array(P_[i + 1]); m = (a + b) / 2; t = math.degrees(math.atan2(b[0] - a[0], b[2] - a[2])); w = (0.30, 0.25, 0.20, 0.145)[i]
        s.add(pores(hewn(box(tuple(m), (w, w * 0.95, float(np.linalg.norm(b - a)) / 2 + 0.05), 0.03, rot(0, t, 0), taper=0.16), 0.045, 3.4, i + 4), 0.007, i), basalt(i + 2, 1.5), STONE, **s.near(m, 0.75))
        c = tuple(b); s.add(box(c, (w * 0.98, w * 0.98, 0.032), 0.01, rot(0, t + 12, 0)), BRONZE, METAL, **s.near(c, 0.5))
        s.add(limb(tuple(a + (w * .9, 0, .1)), tuple(b + (w * .8, 0, -.1)), 0.03, 0.026), DEEP, STONE, cut=True, k=0.01, **s.near(m, 0.75)); s.add(limb(tuple(a + (w * .84, 0, .1)), tuple(b + (w * .74, 0, -.1)), 0.02, 0.016), (0.9, 0.9, 0.9), LIGHT, vary=0, **s.near(m, 0.75))
    s.add(pores(hewn(drum((-0.32, 0, 0.12), 0.42, 0.14, 0.03, None, 6, taper=0.1), 0.03, 4, 3)), basalt(6, 1.0), STONE); s.finish(640, 2000)

def reactor():
    """The hearth: a bowl of basalt with ten sockets for lights, and claws that hold the heart."""
    s = Sculpt('reactor', (-1.12, -1.12, -0.02), (1.12, 1.12, 0.92), 0.0135)
    dais(s, 10, [(1.06, 0.08, 0.8), (0.95, 0.07, 1.4), (0.74, 0.06, 1.0)], 41, 18, 0.016); s.add(ball((0, 0, 0.36), (0.50, 0.50, 0.26)), DEEP, STONE, cut=True, k=0.02); groove(s, 0.62, 0.21, 0.02, bronze=True)
    for i, (x, y, a) in enumerate(around(5, 90)): spike(s, x * 0.66, y * 0.66, -14, 0.72, 0.14, 80 + i, 4, 0.10, 0.6)
    s.finish(768, 3000)

def pillar(i):
    def f():
        h = (3.6, 2.4)[i]; s = Sculpt(f'pillar{i}', (-0.75, -0.75, -0.02), (0.75, 0.75, h + 0.2), 0.02); seed = i * 9 + 90
        g = pores(hewn(drum((0, 0, h / 2), 0.46, h / 2, 0.03, rot(0, 0, 10), 8, taper=0.1), 0.05, 2.6, seed), 0.008, seed); n = np.array((0.5 - i, 0.35, 1.0), F); n /= np.linalg.norm(n); q = np.array((0, 0, h * 0.84), F)
        s.add(lambda P: np.maximum(g(P), (P - q) @ n + F(0.07) * noise(P, 4, seed, 3)), basalt(seed, 1.4), STONE); s.add(pores(hewn(drum((0, 0, 0.18), 0.64, 0.18, 0.03, None, 8), 0.04, 3, seed)), basalt(seed + 1, 1.0), STONE)
        for z in (0.55, h * 0.62): s.add(drum((0, 0, z), 0.49, 0.05, 0.012, rot(0, 0, 10), 8), BRONZE, METAL)
        s.finish(512, 1500)
    return f

def wall():
    """Two tiles of the board's edge: a worn parapet, and below it columns that hang into the chasm. The outside is -y."""
    s = Sculpt('wall', (-1.06, -0.95, -4.3), (1.06, 0.22, 0.42), 0.022); s.grounded = False; rnd = random.Random(5)
    s.add(pores(hewn(box((-0.5, -0.24, 0.02), (0.49, 0.24, 0.16), 0.03), 0.03, 3.5, 2), 0.006), basalt(1, 1.6), WORN); s.add(pores(hewn(box((0.5, -0.24, 0.0), (0.49, 0.24, 0.15), 0.03, rot(0, 0, 1)), 0.03, 3.5, 5), 0.006), basalt(2, 1.35), WORN)
    s.add(box((0, -0.24, 0.165), (1.2, 0.022, 0.03), 0.004), DEEP, STONE, cut=True, k=0.006); s.add(box((0, -0.24, 0.142), (1.2, 0.016, 0.012), 0.003), BRONZE, METAL)
    for i in range(7):
        x = -0.92 + i * 0.306; h = rnd.uniform(1.6, 3.9); y = -0.26 - rnd.uniform(0, 0.18); s.add(pores(hewn(drum((x, y, -h / 2 - 0.05), 0.20, h / 2, 0.03, rot(0, 0, rnd.uniform(0, 60)), 6), 0.03, 3, i), 0.007, i), basalt(i, rnd.uniform(0.8, 1.4)), STONE, lo=(x - .3, y - .3, -h - .2), hi=(x + .3, y + .3, 0.1))
    s.finish(768, 1500)

def corner():
    s = Sculpt('corner', (-0.9, -0.9, -4.0), (0.9, 0.9, 1.5), 0.026); s.grounded = False
    s.add(pores(hewn(drum((0, 0, -1.7), 0.62, 1.9, 0.04, None, 6), 0.05, 2.6, 4), 0.008), basalt(3, 1.0), STONE); s.add(pores(hewn(drum((0, 0, 0.18), 0.70, 0.16, 0.03, None, 6), 0.03, 3, 5), 0.006), basalt(4, 1.7), WORN); s.add(drum((0, 0, 0.36), 0.56, 0.035, 0.01, None, 6), BRONZE, METAL)
    for i, (x, y, a) in enumerate(around(3, 30)): spike(s, x * 0.40, y * 0.40, -6, 0.95, 0.17, 95 + i, 4, 0.30, 0.55)
    s.finish(640, 1500)

MODELS = {**{f'rock{i}': rock(i) for i in range(8)}, 'waydisc': waydisc, 'hoopA': hoop('hoopA', 0.66, True), 'hoopB': hoop('hoopB', 0.54, False), 'claw': claw, 'reactor': reactor, 'pillar0': pillar(0), 'pillar1': pillar(1), 'wall': wall, 'corner': corner}
