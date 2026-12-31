"""Beasts of chitin and bone. Z up, they look towards -y. Mask: how much of the wave's colour the shell takes, light from inside, gloss.
Joints: 1 leg (its phase; sweeps round its hip and lifts), 2 wing (phase is the side, bends by its weight), 3 head, 4 tail, 5 feeler or claw."""
import math, random
import numpy as np
from kit import *

SHELL = (0.40, 0.38, 0.37); DARK = (0.085, 0.078, 0.082); BONE = (0.62, 0.54, 0.43); FLESH = (0.12, 0.07, 0.075)
LIGHT = (1.0, 1.0, 1.0); GLOW = (0.2, 1, 0.6); HARD = (0, 0, 0.55); TINT = (0.75, 0, 0.7)

def chitin(seed=0, light=1.0, ribs=0.0, c=(0, 0, 0)):
    """Shell that is paler on its worn ridges and stained in its hollows."""
    a, b = np.array(DARK, F), np.array(SHELL, F) * F(light); c = np.array(c, F)
    def f(V):
        w = smooth(-0.55, 0.65, noise(V, 6, seed, 3) + 0.4 * noise(V * np.array([1, 0.3, 1], F), 28, seed + 1, 2))[:, None]
        return a * (1 - w) * F(1.6) + b * w
    return f

def bone(seed=0):
    b, d = np.array(BONE, F), np.array((0.25, 0.18, 0.13), F)
    def f(V):
        w = smooth(-0.5, 0.35, noise(V, 9, seed, 3))[:, None]; return d * (1 - w) + b * w
    return f

def carve(f, amp=0.006, freq=26, seed=0, stretch=(1, 0.35, 1), ripple=0.0, c=(0, 0, 0)):
    """Sculpted surface: fine wrinkles drawn out along the body, pits, and rings of growth round `c`."""
    q, c = np.array(stretch, F), np.array(c, F)
    def g(P):
        d = f(P); near = np.abs(d) < 0.04; d = d.copy(); p = P[near]
        e = F(amp) * (noise(p * q, freq, seed, 3) + 0.5 * smooth(0.45, 0.75, noise(p, freq * 1.3, seed + 7)))
        if ripple: e = e + F(ripple) * np.sin(length(p - c) * 105 + 2.5 * noise(p, 7, seed + 3))
        d[near] += e; return d
    return g

def tergite(s, y, z, w, l, h, tilt, seed, spines=True, spine=0.10, light=1.0, mask=TINT):
    """One plate of the back: an arched shield whose rear edge stands over the next one."""
    R = rot(tilt); c = (0, y, z)
    lens = ball(c, (w, l, h), R); under = ball((0, y - l * 0.10, z - h * 0.30), (w * 0.99, l * 1.05, h * 0.93), R)
    s.add(carve(hollow(lens, under), 0.006, 24, seed, ripple=0.0022, c=(0, y - l, z)), chitin(seed, light), mask, k=0.004, lo=(-w * 1.15, y - l * 1.3, 0.02), hi=(w * 1.15, y + l * 1.3, z + h * 1.4))
    # A thick rim behind.
    n = 9; rim = []
    for i in range(n):
        a = math.radians(-68 + 136 * i / (n - 1)); p = np.array((math.sin(a) * w * 0.985, l * 0.62 * math.cos(a) ** 0.6, h * 0.76 * math.cos(a))) ; rim.append(tuple(p @ R.T + np.array(c)))
    s.add(tube(rim, [0.012 + 0.010 * math.sin(math.pi * i / (n - 1)) for i in range(n)], 0.01), bone(seed), HARD, k=0.012)
    if spines:
        for x in (-1, 1):
            p = np.array((x * w * 0.93, y + l * 0.35, z - h * 0.10)); q = p + np.array((x * spine, spine * 0.75, -0.01))
            s.add(tube([tuple(p), tuple((p + q) / 2 + np.array((0, -0.01, 0.018))), tuple(q)], [0.032, 0.021, 0.004]), bone(seed + 1), HARD, k=0.02, **s.near((p + q) / 2, spine + 0.05))

def sac(s, c, r, rig=None, seed=0):
    """An organ that glows, in a ring of shell."""
    r3 = r if hasattr(r, '__len__') else (r, r, r); m = max(r3)
    s.add(ball(c, tuple(np.array(r3) * 1.22)), FLESH, (0, 0.1, 0.5), rig=rig, k=0.012, **s.near(c, m * 1.7))
    s.add(ball((c[0], c[1], c[2] + r3[2] * 0.34), r3), LIGHT, GLOW, rig=rig, vary=0, **s.near(c, m * 1.7))

def leg(s, name, hip, knee, foot, r, seed=0, tip=0.35, light=1.0):
    """Thigh, shin and a spike of bone; a plate over the thigh."""
    h, k, f = (np.array(v, float) for v in (hip, knee, foot)); mid = (h + f) / 2; reach = float(max(np.linalg.norm(h - f), np.linalg.norm(k - mid) * 2)) * 0.62 + r * 2; at_ = s.near((h + k + f) / 3, reach)
    s.add(tube([tuple(h), tuple(h * .45 + k * .55 + np.array((0, 0, r * .5))), tuple(k)], [r * 1.15, r * 1.35, r * 0.85], r * .6), chitin(seed, 0.8 * light), (0.45, 0, 0.6), rig=name, k=0.014, **at_)
    a = k * (1 - tip) + f * tip
    s.add(tube([tuple(k), tuple(k * .6 + a * .4 + (k - h) * 0.10), tuple(a)], [r * 0.80, r * 0.95, r * 0.55], r * .4), chitin(seed + 1, 0.7 * light), (0.3, 0, 0.6), rig=name, k=0.008, **at_)
    s.add(limb(tuple(a), tuple(f), r * 0.52, r * 0.08), bone(seed), HARD, rig=name, k=0.006, **at_)
    s.add(ball(tuple(k), r * 0.92), bone(seed + 2), HARD, rig=name, k=0.012, **s.near(k, r * 2))
    q = k + (k - (h + f) / 2) * 0.32; s.add(limb(tuple(k), tuple(q), r * 0.42, r * 0.06), bone(seed), HARD, rig=name, k=0.01, **s.near(k, r * 4))

def horn(s, pts, r0, r1, rig='head', seed=0):
    n = len(pts); lo = np.min(pts, 0) - r0 * 1.8; hi = np.max(pts, 0) + r0 * 1.8
    f = tube(pts, [r0 + (r1 - r0) * i / (n - 1) for i in range(n)], r0 * 0.5); a = np.array(pts[0], F)
    s.add(lambda P: f(P) + F(r0 * 0.07) * np.sin(length(P - a) * F(5.5 / r0)), bone(seed), HARD, k=0.014, rig=rig, lo=np.maximum(lo, s.lo), hi=np.minimum(hi, s.hi))

def eyes(s, spots, rig='head'):
    for x, y, z, r in spots:
        for q in (-1, 1):
            c = (q * x, y, z); s.add(ball(c, r * 1.35), DARK, (0, 0, 0.8), rig=rig, k=0.01, **s.near(c, r * 2.4)); s.add(ball((q * x * 1.06, y - r * 0.4, z + r * 0.62), r), LIGHT, GLOW, rig=rig, vary=0, **s.near(c, r * 2.4))

def six(at_, order=((0.0, 0.5), (0.5, 0.0), (0.0, 0.5), (0.5, 0.0))):
    """Joints for pairs of legs: name -> hip; the pairs step in turn."""
    out = {}
    for i, (x, y, z) in enumerate(at_):
        out[f'l{i}'] = ((-x, y, z), 1, order[i][0], 0.03); out[f'r{i}'] = ((x, y, z), 1, order[i][1], 0.03)
    return out

def legs(s, sets, r, seed=0, tip=0.35, light=1.0):
    for i, (h, k, f) in enumerate(sets):
        for q, n in ((-1, 'l'), (1, 'r')): leg(s, f'{n}{i}', (q * h[0], h[1], h[2]), (q * k[0], k[1], k[2]), (q * f[0], f[1], f[2]), r, seed + i, tip, light)

# ---------- the beasts ----------

def walker():
    """Low and many-plated, light between its plates."""
    s = Sculpt('walker', (-0.56, -0.70, -0.01), (0.56, 0.68, 0.56), 0.0066)
    s.add(ball((0, 0.02, 0.21), (0.225, 0.44, 0.145)), LIGHT, (0.2, 0.75, 0.4), vary=0.3)
    s.add(ball((0, 0.02, 0.13), (0.21, 0.42, 0.10)), FLESH, (0, 0, 0.4), k=0.03)
    for i in range(6):
        t = i / 5; tergite(s, -0.23 + i * 0.128, 0.225 + 0.045 * math.sin(math.pi * (0.25 + t * 0.7)), (0.25, 0.30, 0.315, 0.29, 0.235, 0.165)[i], 0.108, 0.155 - 0.045 * t, 10, i * 5, True, 0.075 + 0.02 * i, 1.05 if i % 2 else 0.9)
    # A crest of knobs along the middle.
    for i in range(5):
        c = (0, -0.18 + i * 0.128, 0.405 - 0.018 * abs(i - 2)); s.add(limb(c, (0, c[1] + 0.055, c[2] + 0.05), 0.024, 0.005), bone(i), HARD, k=0.018, **s.near(c, 0.1))
    s.add(carve(ball((0, -0.40, 0.22), (0.20, 0.17, 0.115), rot(-10)), 0.006, 26, 3, ripple=0.002, c=(0, -0.2, 0.3)), chitin(4, 1.1), TINT, rig='head', k=0.01)
    s.add(tube([(-0.19, -0.42, 0.24), (-0.10, -0.545, 0.265), (0, -0.575, 0.275), (0.10, -0.545, 0.265), (0.19, -0.42, 0.24)], [0.022, 0.028, 0.03, 0.028, 0.022], 0.01), bone(2), HARD, rig='head', k=0.014)
    eyes(s, [(0.085, -0.50, 0.31, 0.026), (0.135, -0.44, 0.30, 0.018)])
    for q in (-1, 1):
        horn(s, [(q * 0.10, -0.53, 0.18), (q * 0.15, -0.62, 0.17), (q * 0.10, -0.68, 0.15), (q * 0.04, -0.69, 0.14)], 0.032, 0.006, 'e' + str(q), 3)
        horn(s, [(q * 0.05, 0.50, 0.21), (q * 0.09, 0.58, 0.22), (q * 0.11, 0.66, 0.20)], 0.022, 0.005, 'tail', 4)
    legs(s, [((0.19, -0.22, 0.17), (0.37, -0.31, 0.27), (0.47, -0.37, 0.0)), ((0.21, 0.02, 0.17), (0.41, 0.02, 0.28), (0.53, 0.03, 0.0)), ((0.19, 0.24, 0.17), (0.37, 0.34, 0.27), (0.47, 0.43, 0.0))], 0.031, 10)
    s.finish(576, 2700, {**six([(0.17, -0.22, 0.17), (0.19, 0.02, 0.17), (0.17, 0.24, 0.17)]), 'head': ((0, -0.27, 0.22), 3, 0, 0.04), 'e-1': ((-0.1, -0.52, 0.18), 5, -1, 0.02), 'e1': ((0.1, -0.52, 0.18), 5, 1, 0.02), 'tail': ((0, 0.46, 0.2), 4, 0, 0.03)}, pull=0.028)

def runner():
    """A lean hunter: long legs, folded sickles in front, a tail with a sting of light."""
    s = Sculpt('runner', (-0.60, -0.78, -0.01), (0.60, 0.70, 0.80), 0.0074)
    s.add(ball((0, 0.05, 0.36), (0.12, 0.34, 0.10), rot(-6)), LIGHT, (0.2, 0.7, 0.4), vary=0.3)
    s.add(ball((0, 0.03, 0.31), (0.115, 0.33, 0.095), rot(-6)), FLESH, (0, 0, 0.4), k=0.03)
    for i in range(5): tergite(s, -0.17 + i * 0.118, 0.395 + 0.03 * math.sin(i * 0.9), (0.165, 0.185, 0.17, 0.14, 0.105)[i], 0.098, 0.105 - 0.008 * i, 14, i * 3 + 1, True, 0.055 + 0.01 * i, 1.0)
    s.add(tube([(0, -0.16, 0.38), (0, -0.30, 0.43), (0, -0.40, 0.44)], [0.10, 0.08, 0.085], 0.03), chitin(3, 0.7), (0.4, 0, 0.5), k=0.03)
    s.add(carve(ball((0, -0.47, 0.455), (0.125, 0.175, 0.085), rot(12)), 0.005, 28, 5, ripple=0.0018, c=(0, -.3, .5)), chitin(5, 1.15), TINT, rig='head', k=0.012)
    for q in (-1, 1):
        horn(s, [(q * 0.08, -0.40, 0.52), (q * 0.15, -0.28, 0.58), (q * 0.17, -0.14, 0.63)], 0.034, 0.005, 'head', 1)
        horn(s, [(q * 0.05, -0.60, 0.42), (q * 0.08, -0.70, 0.40), (q * 0.03, -0.76, 0.38)], 0.022, 0.004, 'head', 2)
        # Sickles.
        s.add(tube([(q * 0.12, -0.18, 0.34), (q * 0.27, -0.30, 0.45), (q * 0.25, -0.46, 0.33)], [0.036, 0.042, 0.03], 0.02), chitin(6, 0.9), (0.5, 0, 0.6), rig='e' + str(q), k=0.01)
        horn(s, [(q * 0.25, -0.44, 0.35), (q * 0.27, -0.60, 0.33), (q * 0.20, -0.72, 0.25), (q * 0.12, -0.76, 0.16)], 0.036, 0.005, 'e' + str(q), 3)
    eyes(s, [(0.075, -0.55, 0.51, 0.027), (0.10, -0.48, 0.53, 0.016)])
    legs(s, [((0.12, -0.08, 0.34), (0.36, -0.16, 0.50), (0.50, -0.24, 0.0)), ((0.12, 0.10, 0.34), (0.40, 0.14, 0.52), (0.56, 0.16, 0.0)), ((0.10, 0.26, 0.33), (0.31, 0.40, 0.48), (0.42, 0.56, 0.0))], 0.029, 20)
    t = [(0, 0.34, 0.38), (0, 0.47, 0.44), (0, 0.55, 0.55), (0, 0.53, 0.67)]
    for i in range(3):
        a, b = np.array(t[i]), np.array(t[i + 1]); s.add(carve(limb(tuple(a), tuple(b), 0.062 - 0.012 * i, 0.044 - 0.008 * i), 0.004, 28, i), chitin(i + 8, 1.0), TINT, rig='tail', k=0.004, **s.near((a + b) / 2, 0.17))
        s.add(ball(tuple(b), 0.043 - 0.006 * i), bone(i), HARD, rig='tail', k=0.004, **s.near(b, 0.09))
    sac(s, (0, 0.48, 0.70), (0.052, 0.062, 0.052), 'tail'); horn(s, [(0, 0.44, 0.72), (0, 0.36, 0.74), (0, 0.29, 0.70)], 0.024, 0.004, 'tail', 4)
    s.finish(576, 2800, {**six([(0.10, -0.08, 0.34), (0.10, 0.10, 0.34), (0.09, 0.26, 0.33)]), 'head': ((0, -0.32, 0.43), 3, 0, 0.05), 'e-1': ((-0.12, -0.18, 0.34), 5, -1, 0.03), 'e1': ((0.12, -0.18, 0.34), 5, 1, 0.03), 'tail': ((0, 0.36, 0.38), 4, 0, 0.04)}, pull=0.03)

def heavy():
    """A walking bunker: a split dome with vents that glow, a ram for a head."""
    s = Sculpt('heavy', (-0.76, -0.90, -0.01), (0.76, 0.74, 0.88), 0.0092)
    s.add(ball((0, 0.08, 0.34), (0.40, 0.50, 0.25)), LIGHT, (0.2, 0.75, 0.4), vary=0.3)
    s.add(ball((0, 0.05, 0.24), (0.38, 0.48, 0.17)), FLESH, (0, 0, 0.4), k=0.04)
    for i in range(5):
        t = i / 4; tergite(s, -0.27 + i * 0.185, 0.36 + 0.075 * math.sin(math.pi * (0.2 + t * 0.7)), (0.41, 0.49, 0.51, 0.45, 0.32)[i], 0.155, 0.275 - 0.06 * abs(t - 0.4), 9, i * 7 + 2, True, 0.13, 0.95 if i % 2 else 1.1)
    for i, (y, z, h) in enumerate(((-0.16, 0.66, 0.13), (0.02, 0.73, 0.17), (0.205, 0.72, 0.15), (0.38, 0.62, 0.11))):
        s.add(tube([(0, y, z - 0.03), (0, y + 0.05, z + h * 0.5), (0, y + 0.13, z + h * 0.8)], [0.055, 0.036, 0.006]), bone(i), HARD, k=0.03, **s.near((0, y + 0.05, z + 0.05), 0.24))
    # Vents along both sides.
    for i, (x, y, z) in enumerate(((0.25, -0.13, 0.585), (0.285, 0.06, 0.625), (0.265, 0.245, 0.585))):
        for q in (-1, 1): sac(s, (q * x, y, z), (0.052, 0.062, 0.042))
    s.add(carve(ball((0, -0.52, 0.36), (0.30, 0.24, 0.20), rot(-8)), 0.008, 18, 6, ripple=0.003, c=(0, -.2, .5)), chitin(9, 1.0), TINT, rig='head', k=0.02)
    # The ram.
    s.add(tube([(-0.36, -0.50, 0.37), (-0.24, -0.70, 0.40), (0, -0.78, 0.43), (0.24, -0.70, 0.40), (0.36, -0.50, 0.37)], [0.05, 0.075, 0.09, 0.075, 0.05], 0.02), bone(5), HARD, rig='head', k=0.03)
    for q in (-1, 1):
        horn(s, [(q * 0.30, -0.56, 0.40), (q * 0.48, -0.62, 0.46), (q * 0.54, -0.78, 0.50), (q * 0.48, -0.88, 0.55)], 0.075, 0.008, 'head', 6 + q)
        horn(s, [(q * 0.12, -0.74, 0.29), (q * 0.17, -0.84, 0.25), (q * 0.10, -0.88, 0.20)], 0.04, 0.008, 'head', 8 + q)
    horn(s, [(0, -0.72, 0.50), (0, -0.80, 0.60), (0, -0.82, 0.71)], 0.055, 0.007, 'head', 3)
    eyes(s, [(0.15, -0.64, 0.51, 0.036), (0.225, -0.56, 0.50, 0.026)])
    legs(s, [((0.32, -0.26, 0.28), (0.56, -0.40, 0.42), (0.66, -0.47, 0.0)), ((0.36, 0.05, 0.28), (0.62, 0.05, 0.43), (0.73, 0.06, 0.0)), ((0.31, 0.34, 0.28), (0.54, 0.48, 0.41), (0.64, 0.58, 0.0))], 0.062, 30, 0.45)
    s.finish(768, 3600, {**six([(0.30, -0.26, 0.28), (0.34, 0.05, 0.28), (0.29, 0.34, 0.28)]), 'head': ((0, -0.34, 0.34), 3, 0, 0.06)}, pull=0.04)

def mite():
    """All sac: a drop of light on small legs."""
    s = Sculpt('mite', (-0.40, -0.44, -0.01), (0.40, 0.42, 0.46), 0.0052)
    s.add(ball((0, 0.10, 0.22), (0.185, 0.225, 0.155)), LIGHT, (0.3, 0.8, 0.9), vary=0.35)
    for i in range(3):
        a = 0.06 + i * 0.12; s.add(both(carve(ball((0, 0.10, 0.225), (0.20, 0.24, 0.17)), 0.004, 30, i), lambda P, y=a: np.abs(P[..., 1] - F(y) + F(0.4) * np.abs(P[..., 0]) * F(0.35)) - F(0.036)), chitin(i, 1.0), TINT, k=0.004)
    s.add(limb((0, -0.05, 0.375), (0, 0.30, 0.32), 0.020, 0.012), bone(2), HARD, k=0.015)
    s.add(carve(ball((0, -0.16, 0.19), (0.13, 0.12, 0.09)), 0.004, 30, 4), chitin(6, 1.1), TINT, rig='head', k=0.01)
    eyes(s, [(0.06, -0.235, 0.245, 0.024)])
    for q in (-1, 1): horn(s, [(q * 0.06, -0.25, 0.17), (q * 0.10, -0.33, 0.17), (q * 0.05, -0.41, 0.15)], 0.024, 0.004, 'head', 3)
    legs(s, [((0.11, -0.12, 0.15), (0.23, -0.20, 0.23), (0.31, -0.27, 0.0)), ((0.14, 0.0, 0.15), (0.29, -0.01, 0.25), (0.38, -0.02, 0.0)), ((0.14, 0.12, 0.15), (0.28, 0.17, 0.24), (0.36, 0.22, 0.0))], 0.020, 40)
    s.finish(448, 2000, {**six([(0.10, -0.12, 0.15), (0.12, 0.0, 0.15), (0.12, 0.12, 0.15)]), 'head': ((0, -0.07, 0.19), 3, 0, 0.03)}, pull=0.022)

def sheet(outline, z, thick, side, tilt=0.0, curve=0.0):
    """A thin membrane in the xy plane, `outline` for the right side, that rises outwards."""
    pts = [(x * side, y) for x, y in outline]
    if side < 0: pts = pts[::-1]
    f = slab(pts, (0, 0, 0), thick, thick * 0.8)
    def g(P):
        q = P.copy(); a = np.abs(P[..., 0]); q[..., 2] = P[..., 1]; q[..., 1] = P[..., 2] - F(z) - F(tilt) * a + F(curve) * a * a
        return f(q)
    return g

def membrane(veins=8.0, seed=0, light=0.5):
    """Dark skin through which veins glow."""
    def mask(V):
        x, y = np.abs(V[:, 0]), V[:, 1]; a = np.arctan2(y + 0.05, x); r = np.sqrt(x * x + y * y)
        v = smooth(0.72, 0.97, np.abs(np.sin(a * veins + 0.5 * noise(V, 5, seed, 2)))) * smooth(1.1, 0.25, r); net = smooth(0.09, 0.0, np.abs(noise(V, 13, seed + 2, 1))) * 0.35
        g = np.clip(v + net, 0, 1) * light; return np.stack([np.full_like(g, 0.85), g, np.full_like(g, 0.6)], -1)
    def color(V):
        m = mask(V)[:, 1:2]; return np.array((0.17, 0.155, 0.16), F) * (1 + 0.5 * noise(V, 12, seed, 3))[:, None] + m * 0.8
    return color, mask

def glider():
    """A wasp: four blades for wings and a belly full of light."""
    s = Sculpt('glider', (-0.86, -0.50, -0.30), (0.86, 0.72, 0.36), 0.0082); s.grounded = False
    s.add(carve(ball((0, -0.08, 0.02), (0.135, 0.175, 0.125)), 0.006, 26, 2, ripple=0.002, c=(0, -.3, .1)), chitin(1, 1.1), TINT, k=0.01)
    horn(s, [(0, -0.12, 0.13), (0, -0.04, 0.20), (0, 0.06, 0.23)], 0.036, 0.005, None, 2)
    s.add(limb((0, 0.05, 0.0), (0, 0.15, -0.01), 0.055, 0.045), DARK, HARD, k=0.02)
    s.add(tube([(0, 0.16, -0.01), (0, 0.32, -0.02), (0, 0.50, -0.07), (0, 0.60, -0.13)], [0.075, 0.118, 0.075, 0.03], 0.03), LIGHT, (0.3, 0.8, 0.8), rig='tail', vary=0.3)
    for i in range(5):
        y = 0.19 + i * 0.088; r = (0.105, 0.135, 0.128, 0.102, 0.068)[i]; z = -0.01 - 0.10 * max(0, (y - 0.3) / 0.3) ** 1.5
        s.add(carve(both(ball((0, y, z), (r, 0.09, r * 0.97)), lambda P, y=y: np.abs(P[..., 1] - F(y)) - F(0.029)), 0.004, 30, i), chitin(i + 3, 1.0), TINT, rig='tail', k=0.003)
    horn(s, [(0, 0.58, -0.12), (0, 0.65, -0.18), (0, 0.69, -0.26)], 0.026, 0.003, 'tail', 1)
    s.add(carve(ball((0, -0.28, 0.03), (0.105, 0.105, 0.085)), 0.004, 30, 6), chitin(7, 0.9), TINT, rig='head', k=0.012); eyes(s, [(0.075, -0.32, 0.07, 0.040)])
    up = [(0.05, -0.12), (0.30, -0.27), (0.62, -0.32), (0.83, -0.24), (0.74, -0.14), (0.50, -0.06), (0.22, 0.0), (0.06, -0.02)]; dn = [(0.05, 0.0), (0.24, 0.05), (0.50, 0.16), (0.64, 0.31), (0.50, 0.31), (0.26, 0.20), (0.07, 0.07)]
    for q in (-1, 1):
        c, m = membrane(9, 3, 0.65)
        s.add(sheet(dn, 0.02, 0.013, q, 0.06), c, m, rig='w' + str(q)); s.add(sheet(up, 0.05, 0.014, q, 0.16), c, m, rig='w' + str(q))
        s.add(tube([(q * 0.05, -0.12, 0.06), (q * 0.30, -0.27, 0.10), (q * 0.62, -0.32, 0.15), (q * 0.83, -0.24, 0.18)], [0.03, 0.024, 0.017, 0.006]), bone(4), HARD, rig='w' + str(q), k=0.004)
        s.add(tube([(q * 0.05, 0.0, 0.02), (q * 0.24, 0.045, 0.035), (q * 0.63, 0.30, 0.06)], [0.022, 0.016, 0.005]), bone(4), HARD, rig='w' + str(q), k=0.004)
        horn(s, [(q * 0.05, -0.36, 0.0), (q * 0.09, -0.44, -0.01), (q * 0.03, -0.49, -0.03)], 0.022, 0.004, 'head', 5)
        for y in (-0.14, -0.02): s.add(tube([(q * 0.08, y, -0.06), (q * 0.20, y + 0.03, -0.13), (q * 0.17, y + 0.12, -0.23)], [0.018, 0.015, 0.004]), chitin(5, 0.7), HARD, k=0.006)
    s.finish(640, 3000, {'w-1': ((-0.05, -0.05, 0.03), 2, -1, 0.02), 'w1': ((0.05, -0.05, 0.03), 2, 1, 0.02), 'head': ((0, -0.2, 0.02), 3, 0, 0.03), 'tail': ((0, 0.12, 0), 4, 0, 0.04)}, pull=0.022)

def great():
    """A manta of the deep, with a spine of bone and lights along its wings."""
    s = Sculpt('great', (-1.10, -0.74, -0.24), (1.10, 1.06, 0.38), 0.0112); s.grounded = False
    w = [(0.0, -0.46), (0.22, -0.44), (0.52, -0.25), (0.84, 0.05), (1.06, 0.36), (0.80, 0.24), (0.56, 0.30), (0.34, 0.27), (0.20, 0.44), (0.0, 0.50)]
    for q in (-1, 1):
        def wing(P, q=q, f=sheet(w, 0.0, 0.02, q, 0.05, 0.02)):
            # Thicker towards the body.
            return f(P) - F(0.075) * smooth(0.55, 0.0, np.abs(P[..., 0])) * smooth(0.52, 0.2, np.abs(P[..., 1]))
        c, m = membrane(7, 9, 0.35); s.add(carve(wing, 0.005, 20, 4 + q, (1, 1, 1)), c, m, rig='w' + str(q), k=0.02)
        s.add(tube([(q * 0.10, -0.44, 0.02), (q * 0.40, -0.33, 0.04), (q * 0.70, -0.08, 0.05), (q * 1.05, 0.34, 0.03)], [0.045, 0.04, 0.03, 0.008], 0.02), bone(6), HARD, rig='w' + str(q), k=0.02)
        for i, (x, y, r) in enumerate(((0.30, -0.12, 0.052), (0.47, -0.02, 0.044), (0.63, 0.10, 0.036), (0.78, 0.20, 0.028), (0.26, 0.10, 0.04))): sac(s, (q * x, y, 0.075 - 0.05 * x), (r, r * 1.25, r * 0.6), 'w' + str(q))
        horn(s, [(q * 0.13, -0.44, 0.0), (q * 0.21, -0.60, -0.02), (q * 0.15, -0.71, -0.04)], 0.05, 0.008, 'head', 7)
        for i in range(3): horn(s, [(q * (0.40 + 0.2 * i), 0.27 - 0.02 * i, 0.03), (q * (0.43 + 0.21 * i), 0.36, 0.03), (q * (0.45 + 0.21 * i), 0.44, 0.02)], 0.022, 0.004, 'w' + str(q), i)
    s.add(carve(ball((0, -0.05, 0.05), (0.19, 0.44, 0.13)), 0.007, 20, 3, ripple=0.002, c=(0, -.4, .1)), chitin(8, 1.0), TINT, k=0.03)
    for i in range(6): tergite(s, -0.30 + i * 0.135, 0.10 - 0.008 * i, 0.155 - 0.014 * abs(i - 1.5), 0.10, 0.10, 12, i + 30, False, 0, 1.1); horn(s, [(0, -0.28 + i * 0.135, 0.19 - 0.008 * i), (0, -0.21 + i * 0.135, 0.255 - 0.01 * i), (0, -0.13 + i * 0.135, 0.275 - 0.012 * i)], 0.028, 0.004, None, i)
    s.add(ball((0, -0.45, 0.02), (0.17, 0.10, 0.075)), chitin(9, 0.8), TINT, rig='head', k=0.04); eyes(s, [(0.125, -0.47, 0.075, 0.032)])
    s.add(tube([(0, 0.42, 0.04), (0.02, 0.62, 0.03), (-0.02, 0.82, 0.05), (0.02, 1.02, 0.08)], [0.062, 0.036, 0.022, 0.006], 0.03), chitin(4, 0.9), TINT, rig='tail', k=0.04)
    for i in range(4): c = (0, 0.55 + i * 0.11, 0.055); s.add(ball(c, (0.018, 0.024, 0.018)), LIGHT, GLOW, rig='tail', vary=0, **s.near(c, 0.05))
    s.finish(768, 3600, {'w-1': ((-0.10, 0, 0.0), 2, -1, 0.05), 'w1': ((0.10, 0, 0.0), 2, 1, 0.05), 'head': ((0, -0.36, 0.03), 3, 0, 0.05), 'tail': ((0, 0.40, 0.03), 4, 0, 0.06)}, pull=0.03)

def colossus():
    """A hill that walks: tower-high plates, a furnace between them."""
    s = Sculpt('colossus', (-1.36, -1.55, -0.01), (1.36, 1.35, 1.72), 0.0175)
    s.add(ball((0, 0.12, 0.68), (0.66, 0.90, 0.46)), LIGHT, (0.2, 0.8, 0.4), vary=0.3); s.add(ball((0, 0.10, 0.50), (0.66, 0.88, 0.34)), FLESH, (0, 0, 0.4), k=0.06)
    for i in range(6):
        t = i / 5; tergite(s, -0.50 + i * 0.27, 0.72 + 0.17 * math.sin(math.pi * (0.2 + t * 0.7)), (0.68, 0.82, 0.88, 0.84, 0.70, 0.48)[i], 0.225, 0.47 - 0.08 * abs(t - 0.4), 9, i * 9 + 5, True, 0.25, 0.95 if i % 2 else 1.1)
    for i, (y, z, h) in enumerate(((-0.38, 1.20, 0.26), (-0.12, 1.33, 0.36), (0.15, 1.36, 0.36), (0.42, 1.29, 0.30), (0.68, 1.12, 0.22))):
        s.add(tube([(0, y, z - 0.06), (0, y + 0.08, z + h * 0.5), (0, y + 0.24, z + h * 0.85)], [0.11, 0.07, 0.01]), bone(i), HARD, k=0.06, **s.near((0, y + 0.1, z + 0.1), 0.5))
        for q in (-1, 1):
            if i < 4: s.add(tube([(q * 0.42, y + 0.02, z - 0.16), (q * 0.52, y + 0.09, z + 0.06), (q * 0.55, y + 0.20, z + 0.15)], [0.08, 0.05, 0.01]), bone(i + 9), HARD, k=0.05, **s.near((q * 0.5, y + 0.1, z), 0.36)); sac(s, (q * 0.62, y + 0.05, z - 0.33), (0.075, 0.095, 0.065))
    s.add(carve(ball((0, -0.92, 0.70), (0.50, 0.38, 0.32), rot(-8)), 0.014, 10, 6, ripple=0.005, c=(0, -.4, .9)), chitin(9, 1.0), TINT, rig='head', k=0.04)
    s.add(tube([(-0.58, -0.86, 0.72), (-0.38, -1.18, 0.76), (0, -1.30, 0.82), (0.38, -1.18, 0.76), (0.58, -0.86, 0.72)], [0.08, 0.12, 0.145, 0.12, 0.08], 0.03), bone(5), HARD, rig='head', k=0.05)
    for q in (-1, 1):
        horn(s, [(q * 0.50, -0.94, 0.80), (q * 0.82, -1.02, 0.94), (q * 0.94, -1.28, 0.98), (q * 0.80, -1.50, 1.04)], 0.13, 0.015, 'head', 6 + q)
        horn(s, [(q * 0.26, -0.98, 1.0), (q * 0.38, -0.86, 1.25), (q * 0.36, -0.68, 1.42)], 0.10, 0.012, 'head', 4 + q); horn(s, [(q * 0.20, -1.24, 0.56), (q * 0.28, -1.42, 0.50), (q * 0.16, -1.50, 0.42)], 0.07, 0.012, 'head', 8 + q)
    eyes(s, [(0.24, -1.12, 0.94, 0.056), (0.37, -1.0, 0.93, 0.042), (0.13, -1.2, 0.95, 0.036)])
    legs(s, [((0.56, -0.48, 0.55), (1.00, -0.72, 0.84), (1.18, -0.84, 0.0)), ((0.62, 0.08, 0.55), (1.10, 0.08, 0.88), (1.31, 0.10, 0.0)), ((0.54, 0.60, 0.55), (0.96, 0.86, 0.82), (1.14, 1.05, 0.0))], 0.115, 50, 0.45)
    s.finish(1024, 5600, {**six([(0.52, -0.48, 0.55), (0.58, 0.08, 0.55), (0.50, 0.60, 0.55)]), 'head': ((0, -0.62, 0.66), 3, 0, 0.12)}, pull=0.075)

def endless():
    """What cannot die: a burning heart in a cage of ribs, carried high on eight thin legs, under a broken crown of bone as wide as itself."""
    s = Sculpt('endless', (-1.78, -1.72, -0.01), (1.78, 2.00, 2.50), 0.0205)
    heart = (0, 0.05, 1.02)
    s.add(ball(heart, (0.44, 0.50, 0.42)), LIGHT, GLOW, vary=0.25)
    # The cage: ribs from the spine down round the heart.
    s.add(tube([(0, -0.62, 1.16), (0, -0.25, 1.54), (0, 0.22, 1.60), (0, 0.66, 1.34), (0, 1.02, 0.98)], [0.10, 0.145, 0.155, 0.125, 0.05], 0.05), chitin(3, 0.9), TINT, k=0.03)
    for i in range(6):
        y = -0.46 + i * 0.21; w = (0.44, 0.55, 0.60, 0.58, 0.50, 0.36)[i]; top = (1.36, 1.54, 1.62, 1.58, 1.44, 1.22)[i]
        for q in (-1, 1): s.add(tube([(q * 0.05, y, top), (q * w * 0.80, y + 0.03, top - 0.16), (q * w, y + 0.05, 1.02), (q * w * 0.66, y + 0.02, 0.62), (q * 0.12, y - 0.02, 0.50)], [0.065, 0.062, 0.052, 0.042, 0.02], 0.03), bone(i), HARD, k=0.02, lo=(min(0, q * 0.8), y - 0.2, 0.4), hi=(max(0, q * 0.8), y + 0.25, 1.8))
    s.add(carve(ball((0, 0.05, 0.56), (0.42, 0.62, 0.16)), 0.012, 12, 5), chitin(5, 0.8), TINT, k=0.05)
    # The crown: a ring of bone behind and over it, broken into five, with rays outwards. It leans back, so that it is seen as a circle.
    R = rot(-24); c = np.array((0, 0.24, 1.66)); on = lambda a, r, up=0.0: tuple(np.array((math.sin(a) * r, math.cos(a) * r, up)) @ R.T + c)
    for k in range(5):
        mid = math.radians(k * 72); span = math.radians(27)
        s.add(tube([on(mid + t * span, 1.02) for t in (-1, -0.5, 0, 0.5, 1)], [0.045, 0.085, 0.10, 0.085, 0.045], 0.03), bone(k + 20), HARD, k=0.012)
        s.add(tube([on(mid + t * span * 0.8, 1.02, 0.088) for t in (-1, -0.5, 0, 0.5, 1)], [0.018, 0.026, 0.028, 0.026, 0.018], 0.01), LIGHT, GLOW, vary=0)
        for t, long in ((-0.72, 1.32), (0, 1.62), (0.72, 1.32)):
            p, e = on(mid + t * span, 1.05), on(mid + t * span * 1.04, long, 0.10); m = tuple((np.array(p) + np.array(e)) / 2 + np.array((0, 0, 0.03))); s.add(tube([p, m, e], [0.075, 0.048, 0.008], 0.02), bone(k * 3 + 30), HARD, k=0.03, **s.near(m, 0.5))
        s.add(tube([on(mid, 0.96), on(mid, 0.55, -0.10), (0.22 * math.sin(mid), 0.12 + 0.3 * math.cos(mid), 1.52)], [0.05, 0.036, 0.05], 0.03), chitin(k, 0.8), TINT, k=0.03)
    # A mask with one tall eye, and four horns that sweep back.
    s.add(carve(ball((0, -0.86, 1.10), (0.25, 0.20, 0.42), rot(-24)), 0.010, 12, 6, ripple=0.004, c=(0, -.6, 1.5)), bone(9), HARD, rig='head', k=0.03)
    s.add(ball((0, -1.045, 1.17), (0.055, 0.07, 0.24), rot(-24)), LIGHT, GLOW, rig='head', vary=0)
    for q in (-1, 1):
        horn(s, [(q * 0.20, -0.84, 1.28), (q * 0.46, -0.92, 1.46), (q * 0.66, -0.76, 1.66), (q * 0.70, -0.50, 1.82)], 0.10, 0.012, 'head', 6 + q)
        horn(s, [(q * 0.18, -0.96, 0.92), (q * 0.36, -1.16, 0.84), (q * 0.34, -1.40, 0.72), (q * 0.18, -1.54, 0.62)], 0.075, 0.010, 'head', 4 + q)
        s.add(ball((q * 0.16, -1.0, 1.0), 0.04), LIGHT, GLOW, rig='head', vary=0, **s.near((q * 0.16, -1.0, 1.0), 0.1))
    legs(s, [((0.34, -0.46, 0.72), (0.98, -0.88, 1.30), (1.24, -1.30, 0.0)), ((0.42, -0.10, 0.70), (1.24, -0.26, 1.38), (1.62, -0.46, 0.0)), ((0.42, 0.28, 0.70), (1.22, 0.44, 1.34), (1.60, 0.62, 0.0)), ((0.32, 0.60, 0.72), (0.92, 1.02, 1.22), (1.18, 1.44, 0.0))], 0.085, 60, 0.42, 0.9)
    s.finish(1024, 18000, {**six([(0.32, -0.46, 0.72), (0.40, -0.10, 0.70), (0.40, 0.28, 0.70), (0.30, 0.60, 0.72)]), 'head': ((0, -0.62, 1.12), 3, 0, 0.10)}, pull=0.08, far=5000)

def chip(name, seed, w, l):
    """A piece of shell that flies off."""
    s = Sculpt(name, (-0.2, -0.2, -0.1), (0.2, 0.2, 0.12), 0.0046); s.grounded = False; rnd = random.Random(seed)
    f = hollow(ball((0, 0, -0.10), (0.24, 0.26, 0.15)), ball((0, 0, -0.125), (0.24, 0.26, 0.15)))
    o = [(math.cos(a) * w * rnd.uniform(0.7, 1.15), math.sin(a) * l * rnd.uniform(0.7, 1.15)) for a in np.arange(0, 6.2, 6.283 / 6)]; g = slab(o, (0, 0, 0), 0.3, 0.004)
    s.add(carve(both(f, lambda P: g(P[..., [0, 2, 1]])), 0.004, 28, seed), chitin(seed, 1.2), (0.75, 0, 0.6)); s.finish(160, 160)

MODELS = dict(walker=walker, runner=runner, heavy=heavy, mite=mite, glider=glider, great=great, colossus=colossus, endless=endless,
              chip0=lambda: chip('chip0', 1, 0.12, 0.08), chip1=lambda: chip('chip1', 2, 0.09, 0.10), chip2=lambda: chip('chip2', 5, 0.14, 0.06))
