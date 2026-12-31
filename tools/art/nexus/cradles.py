"""What holds the crystals: feet and daises on the ground, and the parts that hover round a crystal and close on it.
Z up, the front is -y. Mask: bronze, light, gloss."""
import math, random
import numpy as np
from kit import *

ROCK = (0.105, 0.105, 0.112); PALE = (0.20, 0.195, 0.19); BONE = (0.42, 0.37, 0.30); BRONZE = (0.62, 0.42, 0.24); DEEP = (0.03, 0.03, 0.034)
METAL = (1, 0, 0.75); STONE = (0, 0, 0.25); WORN = (0, 0, 0.55); LIGHT = (0, 1, 0)

def basalt(seed=0, light=1.0):
    """Charcoal with paler worn faces, pores, and ash in the hollows."""
    a, b = np.array(ROCK, F) * F(light), np.array(PALE, F) * F(light)
    def f(V):
        w = smooth(-0.1, 0.75, noise(V, 3.1, seed + 3, 3) + 0.35 * noise(V, 19, seed + 4, 2))[:, None]
        pore = smooth(0.62, 0.8, noise(V, 55, seed + 5, 1))[:, None]
        return (a * (1 - w) + b * w) * (1 - 0.6 * pore)
    return f

def around(n, turn=0.0):
    return [(math.cos(math.radians(turn) + i * 2 * math.pi / n), math.sin(math.radians(turn) + i * 2 * math.pi / n), math.degrees(i * 2 * math.pi / n) + turn) for i in range(n)]

def pores(f, amp=0.004, seed=0):
    return rough(f, amp, 42, seed, 2)

def dais(s, sides, layers, seed=0, turn=0.0, chip=0.012):
    """Drums on each other: (radius, height, colour or None). Answers where the top is."""
    z = 0
    for i, (r, h, light) in enumerate(layers):
        s.add(pores(hewn(drum((0, 0, z + h / 2), r, h / 2, min(0.016, h * 0.4), rot(0, 0, i * 1.3), sides, turn=turn), chip, 6, seed + i), 0.004, seed + i), basalt(seed + i, light), STONE, lo=(-r * 1.25, -r * 1.25, z - 0.04), hi=(r * 1.25, r * 1.25, z + h + 0.04))
        z += h
    return z

def groove(s, r, z, w=0.012, light=0.0, bronze=False):
    """A ring cut into the top, with bronze or light on its floor."""
    s.add(ring((0, 0, z), r, w), DEEP, STONE, cut=True, k=0.004, lo=(-r - .06, -r - .06, z - .06), hi=(r + .06, r + .06, z + .06))
    if bronze or light: s.add(ring((0, 0, z - w * 0.62), r, w * 0.72, None, 0.5), BRONZE if bronze else (0.8, 0.8, 0.8), METAL if bronze else (0, light, 0), vary=0.02, lo=(-r - .06, -r - .06, z - .06), hi=(r + .06, r + .06, z + .06))

def spoke(s, a, r0, r1, z, w=0.010, light=0.0):
    c, d = math.cos(math.radians(a)), math.sin(math.radians(a)); mid = ((r0 + r1) / 2 * c, (r0 + r1) / 2 * d, z)
    s.add(limb((r0 * c, r0 * d, z), (r1 * c, r1 * d, z), w, w), DEEP, STONE, cut=True, k=0.004, **s.near(mid, (r1 - r0) / 2 + 0.05))
    if light: s.add(limb((r0 * c, r0 * d, z - w * .7), (r1 * c, r1 * d, z - w * .7), w * .6, w * .6), (0.8, 0.8, 0.8), (0, light, 0), vary=0, **s.near(mid, (r1 - r0) / 2 + 0.05))

def rubble(s, r, count, seed, size=(0.03, 0.07)):
    rnd = random.Random(seed)
    for i in range(count):
        a = rnd.uniform(0, 2 * math.pi); q = rnd.uniform(*size); rr = r * rnd.uniform(0.9, 1.08); c = (math.cos(a) * rr, math.sin(a) * rr, q * 0.3)
        s.add(hewn(box(c, (q, q * rnd.uniform(0.6, 1), q * 0.7), 0.012, rot(rnd.uniform(-30, 30), rnd.uniform(-30, 30), rnd.uniform(0, 90))), 0.012, 10, seed + i), basalt(seed + i, rnd.uniform(0.8, 1.5)), STONE, **s.near(c, q * 1.9 + 0.03))

def spike(s, x, y, lean, h, r, seed, sides=5, z=0.0, bronze=0.0):
    """A claw of basalt that leans outwards, with a cap of bronze if wanted."""
    d = np.array((x, y, 0.0)); d /= max(1e-6, np.linalg.norm(d)); a = math.degrees(math.atan2(d[1], d[0]))
    R = rot(0, lean, 0); R = rot(0, 0, a) @ R; c = np.array((x, y, z)) + np.array((0, 0, 1)) @ R.T * h * 0.45
    s.add(pores(hewn(drum(tuple(c), r, h * 0.55, 0.012, R, sides, taper=0.62), 0.014, 8, seed), 0.003, seed), basalt(seed, 1.15), STONE, k=0.01, **s.near(c, h * 0.75 + r))
    if bronze:
        p = np.array((x, y, z)) + np.array((0, 0, 1)) @ R.T * h * bronze
        s.add(drum(tuple(p), r * (1.08 - 0.62 * bronze * 0.9), 0.016, 0.005, R, sides), BRONZE, METAL, **s.near(p, r * 1.6))

def crack(s, points, w=0.010):
    for a, b in zip(points, points[1:]):
        a, b = np.array(a, float), np.array(b, float)
        s.add(limb(a, b, w, w * 0.7), DEEP, STONE, cut=True, k=0.006, **s.near((a + b) / 2, float(np.linalg.norm(b - a)) / 2 + 0.05))

# ---------- on the ground ----------

def base0():
    s = Sculpt('base0', (-0.46, -0.46, -0.02), (0.46, 0.46, 0.34), 0.006)
    s.add(pores(hewn(drum((0, 0, 0.07), 0.30, 0.09, 0.02, rot(3, -5, 10), 6, taper=0.2), 0.05, 4.4, 3)), basalt(1), STONE)
    crack(s, [(0.02, -0.33, 0.0), (0.05, -0.27, 0.12), (0.0, -0.16, 0.17), (0.07, 0.0, 0.17), (0.02, 0.2, 0.16)], 0.016)
    crack(s, [(0.30, 0.05, 0.02), (0.2, 0.02, 0.15), (0.06, 0.0, 0.17)], 0.013)
    rubble(s, 0.37, 8, 4)
    s.finish(384, 900)

def base1():
    s = Sculpt('base1', (-0.48, -0.48, -0.02), (0.48, 0.48, 0.38), 0.006)
    z = dais(s, 6, [(0.38, 0.07, 0.9), (0.31, 0.07, 1.4)], 2, 8, 0.028)
    groove(s, 0.235, z, 0.014, bronze=True)
    # Split like what stands on it.
    s.add(hewn(box((0.03, 0, 0.12), (0.034, 0.5, 0.10), 0.004, rot(0, 0, 9)), 0.02, 9, 17), DEEP, STONE, cut=True, k=0.006)
    crack(s, [(-0.36, -0.1, 0.03), (-0.26, -0.12, 0.14), (-0.13, -0.05, 0.14)], 0.014); rubble(s, 0.42, 5, 9, (0.025, 0.05))
    s.finish(384, 1100)

def base2():
    s = Sculpt('base2', (-0.52, -0.52, -0.02), (0.52, 0.52, 0.3), 0.0062)
    z = dais(s, 8, [(0.45, 0.06, 0.8), (0.385, 0.055, 1.25), (0.27, 0.035, 1.7)], 5, 22.5, 0.014)
    groove(s, 0.325, 0.115, 0.013, bronze=True); groove(s, 0.19, z, 0.013, light=0.9)
    for x, y, a in around(4, 45): spoke(s, a, 0.21, 0.36, 0.118, 0.008, 0.6)
    crack(s, [(0.42, 0.1, 0.02), (0.34, 0.14, 0.11), (0.25, 0.1, 0.13)], 0.009)
    s.finish(448, 1300)

def base3():
    s = Sculpt('base3', (-0.54, -0.54, -0.02), (0.54, 0.54, 0.34), 0.0062)
    z = dais(s, 8, [(0.49, 0.06, 0.8), (0.42, 0.06, 1.3), (0.30, 0.04, 1.8)], 8, 22.5, 0.012)
    groove(s, 0.36, 0.12, 0.015, bronze=True); groove(s, 0.21, z, 0.015, light=1.0)
    for i, (x, y, a) in enumerate(around(4, 45)):
        c = (x * 0.37, y * 0.37, 0.145)
        # A seat for each of the four.
        s.add(pores(hewn(drum(c, 0.135, 0.055, 0.012, rot(0, 0, a), 6), 0.01, 7, 30 + i), 0.003, 30 + i), basalt(30 + i, 1.5), STONE, **s.near(c, 0.2))
        s.add(ring((c[0], c[1], 0.17), 0.132, 0.012), BRONZE, METAL, **s.near(c, 0.2))
    s.finish(512, 1700)

def base4():
    s = Sculpt('base4', (-0.56, -0.56, -0.02), (0.56, 0.56, 0.40), 0.0064)
    z = dais(s, 6, [(0.53, 0.06, 0.8), (0.455, 0.07, 1.35), (0.36, 0.035, 0.9), (0.27, 0.04, 1.9)], 12, 0, 0.012)
    groove(s, 0.405, 0.13, 0.014, bronze=True); groove(s, 0.315, 0.165, 0.012, light=0.7); groove(s, 0.18, z, 0.016, light=1.0)
    for i, (x, y, a) in enumerate(around(6, 0)):
        spoke(s, a + 30, 0.20, 0.44, 0.134, 0.008, 0.7); spike(s, x * 0.47, y * 0.47, 14, 0.12, 0.066, 40 + i, 4, 0.05, 0.5)
    s.finish(512, 2100)

def base5():
    s = Sculpt('base5', (-0.66, -0.66, -0.02), (0.66, 0.66, 0.40), 0.0074)
    z = dais(s, 8, [(0.62, 0.06, 0.8), (0.55, 0.06, 1.2), (0.45, 0.05, 1.7), (0.31, 0.05, 1.1)], 16, 22.5, 0.012)
    groove(s, 0.50, 0.12, 0.013, bronze=True); groove(s, 0.38, 0.17, 0.016, light=0.9); groove(s, 0.22, z, 0.018, light=1.0); groove(s, 0.265, z, 0.010, bronze=True)
    for i, (x, y, a) in enumerate(around(8, 22.5)):
        spoke(s, a, 0.40, 0.53, 0.122, 0.009, 0.8)
        c = (x * 0.585, y * 0.585, 0.07); s.add(box(c, (0.05, 0.05, 0.05), 0.01, rot(0, 0, a), taper=0.3), BRONZE, METAL, **s.near(c, 0.11))
    s.finish(576, 2300)

def baseS():
    s = Sculpt('baseS', (-0.62, -0.62, -0.02), (0.62, 0.62, 0.44), 0.007)
    z = dais(s, 12, [(0.56, 0.06, 0.8), (0.49, 0.05, 1.5), (0.36, 0.05, 0.8), (0.28, 0.03, 1.6)], 22, 15, 0.008)
    groove(s, 0.425, 0.11, 0.022, bronze=True); groove(s, 0.20, z, 0.018, light=1.0)
    for i, (x, y, a) in enumerate(around(12, 0)):
        c = (x * 0.425, y * 0.425, 0.115); s.add(ball(c, (0.02, 0.02, 0.013)), (0.9, 0.9, 0.9), LIGHT, vary=0, **s.near(c, 0.04))
    for i, (x, y, a) in enumerate(around(3, 90)):
        # Horns of bronze that rise from below.
        p = [(x * .53, y * .53, .04), (x * .60, y * .60, .14), (x * .55, y * .55, .27), (x * .46, y * .46, .34)]
        s.add(tube(p, [.055, .05, .034, .010], 0.03), BRONZE, METAL, k=0.006, **s.near((x * .53, y * .53, .18), 0.26))
    s.finish(576, 2300)

def baseG():
    s = Sculpt('baseG', (-0.95, -0.95, -0.02), (0.95, 0.95, 0.5), 0.0102)
    z = dais(s, 12, [(0.88, 0.07, 0.7), (0.80, 0.06, 1.3), (0.66, 0.05, 1.9), (0.50, 0.06, 1.0), (0.36, 0.04, 2.0)], 27, 15, 0.012)
    groove(s, 0.73, 0.13, 0.022, bronze=True); groove(s, 0.58, 0.18, 0.02, light=0.9); groove(s, 0.43, 0.24, 0.018, bronze=True); groove(s, 0.24, z, 0.026, light=1.0)
    for i, (x, y, a) in enumerate(around(12, 0)): spoke(s, a, 0.52, 0.78, 0.132 if i % 2 else 0.182, 0.011, 0.9)
    for i, (x, y, a) in enumerate(around(6, 30)): spike(s, x * 0.80, y * 0.80, -4, 0.36, 0.085, 60 + i, 4, 0.06, 0.62)
    s.finish(768, 3400)

# ---------- in the air ----------

def arc(outer, deg, half, R0, square=True):
    """A segment of a ring that lies flat, its middle towards -y."""
    a = math.radians(deg / 2)
    def f(P):
        x, y, z = P[..., 0], -P[..., 1], P[..., 2]
        r = np.sqrt(x * x + y * y); t = np.arctan2(x, y)
        d = np.stack([np.abs(r - F(R0)) - F(outer), np.abs(z) - F(half), (np.abs(t) - F(a)) * r], -1)
        return length(np.maximum(d, 0)) + np.minimum(d.max(-1), 0) - F(0.006)
    return f

def arcA():
    """Heavy basalt with a lip of bronze towards the crystal, and light in a cut."""
    s = Sculpt('arcA', (-0.42, -0.56, -0.11), (0.42, -0.12, 0.11), 0.005); s.grounded = False
    s.add(pores(hewn(arc(0.050, 88, 0.056, 0.40), 0.014, 8, 5), 0.003), basalt(3, 1.5), WORN)
    s.add(arc(0.014, 84, 0.030, 0.336), BRONZE, METAL, k=0.003)
    s.add(arc(0.012, 60, 0.03, 0.40), DEEP, STONE, cut=True, k=0.004, lo=(-.42, -.56, .035), hi=(.42, -.12, .11))
    s.add(arc(0.010, 58, 0.008, 0.40), DEEP, STONE)
    s.add(lambda P, f=arc(0.007, 56, 0.004, 0.40): f(P - np.array((0, 0, 0.040), F)), (0.9, 0.9, 0.9), LIGHT, vary=0)
    for a in (-38, 38):
        c = (math.sin(math.radians(a)) * .40, -math.cos(math.radians(a)) * .40, 0); s.add(box(c, (0.018, 0.062, 0.068), 0.006, rot(0, 0, a)), BRONZE, METAL, **s.near(c, 0.11))
    s.finish(320, 620)

def arcB():
    """Thin bronze with teeth, like part of an instrument."""
    s = Sculpt('arcB', (-0.5, -0.6, -0.06), (0.5, -0.1, 0.06), 0.0052); s.grounded = False
    s.add(arc(0.018, 104, 0.014, 0.46), BRONZE, METAL)
    s.add(arc(0.006, 104, 0.024, 0.482), (0.42, 0.30, 0.19), METAL)
    for i in range(9):
        a = math.radians(-44 + i * 11); c = (math.sin(a) * .435, -math.cos(a) * .435, 0); s.add(box(c, (0.007, 0.018 if i % 2 else 0.032, 0.010), 0.003, rot(0, 0, math.degrees(a))), BONE, WORN, **s.near(c, 0.05))
    for a in (-52, 52):
        c = (math.sin(math.radians(a)) * .46, -math.cos(math.radians(a)) * .46, 0); s.add(hewn(ball(c, 0.036), 0.012, 14, 3), basalt(4, 2.0), STONE, **s.near(c, 0.07))
    s.finish(256, 520)

def plate():
    """A flat splinter of basalt with a rim of bronze, upright, its face to -y."""
    s = Sculpt('plate', (-0.17, -0.08, -0.27), (0.17, 0.08, 0.30), 0.0046); s.grounded = False
    o = [(-0.055, -0.22), (0.05, -0.24), (0.115, 0.02), (0.03, 0.26), (-0.10, 0.08)]
    s.add(pores(hewn(slab(o, (0, 0, 0), 0.030, 0.008), 0.012, 9, 2), 0.003), basalt(6, 1.6), WORN)
    s.add(both(slab([(x * 1.09, z * 1.06) for x, z in o], (0, 0, 0), 0.013, 0.004), lambda P: -slab([(x * .9, z * .93) for x, z in o], (0, 0, 0), 0.05, 0.004)(P)), BRONZE, METAL, k=0.003)
    s.add(limb((-0.01, -0.03, -0.13), (0.005, -0.03, 0.13), 0.009, 0.006), DEEP, STONE, cut=True, k=0.003); s.add(limb((-0.01, -0.021, -0.12), (0.005, -0.021, 0.12), 0.006, 0.004), (0.9, 0.9, 0.9), LIGHT, vary=0)
    s.finish(256, 420)

def obelisk():
    """Stands on its foot, its inner face to -y, and bends inwards at the top."""
    s = Sculpt('obelisk', (-0.13, -0.16, -0.02), (0.13, 0.14, 0.78), 0.0058); s.grounded = False
    s.add(pores(hewn(box((0, 0, 0.33), (0.074, 0.062, 0.35), 0.012, None, taper=0.5), 0.012, 7, 7), 0.003), basalt(9, 1.55), WORN)
    s.add(box((0, -0.012, 0.70), (0.036, 0.04, 0.05), 0.006, rot(16), taper=0.9), BRONZE, METAL, k=0.004)
    for z, w in ((0.05, 0.082), (0.60, 0.046)): s.add(box((0, 0, z), (w, w * 0.88, 0.016), 0.005), BRONZE, METAL, **s.near((0, 0, z), 0.13))
    s.add(box((0, -0.07, 0.32), (0.013, 0.03, 0.22), 0.004), DEEP, STONE, cut=True, k=0.003); s.add(box((0, -0.040, 0.32), (0.009, 0.006, 0.205), 0.002), (0.9, 0.9, 0.9), LIGHT, vary=0)
    s.finish(320, 640)

MODELS = dict(base0=base0, base1=base1, base2=base2, base3=base3, base4=base4, base5=base5, baseS=baseS, baseG=baseG, arcA=arcA, arcB=arcB, plate=plate, obelisk=obelisk)
