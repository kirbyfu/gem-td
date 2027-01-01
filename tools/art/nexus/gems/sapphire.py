"""Sapphire is ice: a sliver, a star of snow, a flake, a crown of frost, the star of the north, and a comet."""
from kit import *

def star(g, c, tips, notch, deep, back=None, bevel=0.007, **more):
    """Cut from one stone: tips by angle and length, a ridge along each, notches between them that are so far from the middle."""
    c = A(*c)
    for i, (a, long) in enumerate(tips):
        half = lambda b: a + ((b - a + 540) % 360 - 180) / 2
        l, r = half(tips[i - 1][0]), half(tips[(i + 1) % len(tips)][0])
        g.hull([polar(a, long, c), polar(l, notch, c), polar(r, notch, c), c + A(0, 0, deep), c - A(0, 0, back or deep)], bevel=bevel, **more)
evenly = lambda n, turn, *long: [(turn + i * 360 / n, long[i % len(long)]) for i in range(n)]

def sliver(g):
    g.form.update(front=0.13, high=0.12)
    g.spear((-0.05, -0.04, 0), (0.05, 0.44, 0.01), 0.088, 0.45, 0.6, n=6, roll=0.25); g.spear((0.07, -0.03, 0.06), (0.19, 0.19, 0.08), 0.05, 0.45, 0.6, n=5, roll=0.3); g.spear((-0.10, -0.03, 0.06), (-0.19, 0.13, 0.09), 0.038, 0.45, 0.6, n=5)
    g.rubble(0.17, 0.06, 5); g.heart((-0.01, 0.1, 0), 0.14, 0.7)

def snow(g):
    g.form.update(front=0.18, high=0.13)
    star(g, (0, 0.345, 0), evenly(6, 30, 0.37), 0.135, 0.115); star(g, (0, 0.345, -0.015), evenly(6, 0, 0.215), 0.12, 0.07)
    g.brilliant((0, 0.345, 0.095), 0.055, (0, 0.1, 1), n=6, turn=math.pi / 6, bevel=0.004); g.heart((0, 0.345, 0.05), 0.15, 0.9)

def flake(g):
    g.form.update(front=0.24, high=0.13)
    c = A(0, 0.47, 0)
    for i in range(6):
        a = i * 60 + 30; way = polar(a, 1)
        g.blade([c, c + way * 0.25, c + way * 0.38, c + way * 0.50], [0.028, 0.028, 0.044, 0], [0.046, 0.046, 0.04, 0], prof=RIDGE, n=6)
        for far, long, w in ((0.19, 0.185, 0.030), (0.325, 0.15, 0.027)):
            for s in (-1, 1):
                p = c + way * far; u = polar(a + s * 54, 1)
                g.spear(p - u * 0.012, p + u * long, w, 0.3, 0.85, n=6, roll=0.5, bevel=0.0045)
        # A plate between the arms.
        b = polar(a + 30, 1); g.spear(c + b * 0.06, c + b * 0.20, 0.05, 0.5, 0.6, n=4, flat=0.5, bevel=0.005)
    g.brilliant(c + A(0, 0, 0.03), 0.105, (0, 0.1, 1), n=6, turn=math.pi / 6, bevel=0.006)
    g.heart(c, 0.2, 0.9)

def crown(g):
    g.at((0, 0, 0), 0, 0.89, lambda: frost(g)); g.heart((0, 0.17, 0), 0.22, 0.9)
    g.form.update(front=0.28, high=0.15, base='base2')
def frost(g):
    n = 14
    for i in range(n):
        a = (i + 0.5) / n * math.tau; x, z = math.cos(a), math.sin(a); big = i % 2 == 0
        tall = (0.50 if big else 0.34) + max(0, -z) * 0.38
        g.spear((x * 0.35, 0.0, z * 0.24), (x * 0.52, tall, z * 0.33), 0.078 if big else 0.058, 0.42, 0.75, n=6, roll=g.dice.random(), bevel=0.006)
        if z > -0.2: g.spear((x * 0.385, 0.0, z * 0.285), (x * 0.60, tall * 0.48, z * 0.42), 0.042, 0.42, 0.7, n=5, roll=g.dice.random(), bevel=0.005)
    # A band of cut stones, and the largest of all in the middle.
    g.blade([(math.cos(i / 24 * math.tau) * 0.435, 0.05, math.sin(i / 24 * math.tau) * 0.325) for i in range(25)], 0.022, 0.034, prof=CUT, n=40, mat=GOLD, closed=True, face=(0, 1, 0), bevel=0.004)
    for i in range(5):
        a = math.radians(mix(28, 152, i / 4)); x, z = math.cos(a), math.sin(a); g.brilliant((x * 0.465, 0.055, z * 0.355), 0.055 if i != 2 else 0.07, (x, 0.5, z), n=6, mat=PALE, squash=1.1, bevel=0.004)
    g.spear((0, 0.02, 0), (0.01, 0.92, -0.03), 0.17, 0.42, 0.7, n=7, roll=0.25, bevel=0.009); g.spear((-0.10, 0.02, 0.07), (-0.17, 0.60, 0.07), 0.085, 0.42, 0.7, n=6, roll=0.3); g.spear((0.11, 0.02, 0.07), (0.18, 0.52, 0.08), 0.08, 0.42, 0.7, n=6, roll=0.1)

def north(g):
    g.form.update(front=0.30, high=0.17)
    c = A(0, 0.63, 0)
    star(g, c - A(0, 0, 0.06), evenly(8, 22.5, 0.56), 0.33, 0.19, 0.08)
    star(g, c, [(0, 0.64), (45, 0.49), (90, 0.79), (135, 0.49), (180, 0.64), (225, 0.49), (270, 0.68), (315, 0.49)], 0.215, 0.33, 0.12)
    g.brilliant(c + A(0, 0, 0.29), 0.115, (0, 0.1, 1), n=8, mat=PALE, bevel=0.006)
    for i in range(16): g.ball(polar(i * 22.5 + 11.25, 0.155, c) + A(0, 0, 0.20), 0.0125, GOLD, fine=1)
    g.heart(c + A(0, 0, 0.1), 0.26, 1)

def comet(g):
    g.form.update(front=0.38, high=0.20)
    c = A(-0.10, 0.36, 0.12)
    # Blades of ice that stream up from it and sway to one side, long ones behind and short ones in front.
    for k, (x, top, bend, w, z) in enumerate([(0.02, 1.50, 0.0, 0.10, -0.08), (-0.13, 1.33, -0.03, 0.085, -0.06), (0.15, 1.40, 0.03, 0.085, -0.07), (-0.26, 1.14, -0.05, 0.08, -0.03), (0.28, 1.22, 0.05, 0.08, -0.04), (-0.38, 0.92, -0.07, 0.065, 0.02), (0.40, 0.98, 0.06, 0.07, 0.01),
                                              (-0.05, 1.12, 0.01, 0.06, 0.03), (0.09, 1.04, 0.02, 0.055, 0.05), (-0.19, 0.90, -0.03, 0.055, 0.05), (0.22, 0.86, 0.03, 0.055, 0.06)]):
        g.blade([c + A(x * 0.3, 0.02, z * 0.4 - 0.05), c + A(x * 0.95 - 0.06, top * 0.27, z), c + A(x * 1.05 + 0.05, top * 0.52, z), c + A(x * 1.2 + 0.17 + bend, top * 0.76, z - 0.02)], [w * 0.7, w, w * 0.86, w * 0.5, 0], [w * 0.5, w * 0.75, w * 0.6, w * 0.3, 0], prof=HOLLOW if k % 2 else RIDGE, n=13, roll=[18, -16, 22] if k % 2 else [-14, 12, -10])
    for x, y, s in ((-0.34, 0.78, 0.05), (0.40, 0.70, 0.055), (-0.12, 1.12, 0.04), (0.40, 1.16, 0.045), (-0.42, 0.56, 0.035)): g.spear((x, y - s, 0.06), (x + s * 0.5, y + s * 1.7, 0.05), s * 0.62, 0.4, 0, n=5, roll=0.3, bevel=0.004)
    # Its head bristles.
    i = 0
    for d in sphere(54):
        if d[2] < -0.45 or d[2] > 0.62: continue
        i += 1; l = 0.385 if i % 3 == 0 else 0.29
        g.spear(c + d * 0.08, c + d * l * A(1, 1, 0.8), 0.07 if i % 3 == 0 else 0.062, 0.34, 0.9, n=5, roll=g.dice.random(), bevel=0.005)
    g.cut(c + A(0, 0.03, 0.15), 0.19, (0, 0.5, 1))
    g.heart(c + A(0, 0.02, 0.07), 0.24, 1.3)

MODELS = {'6-0': sliver, '6-1': snow, '6-2': flake, '6-3': crown, '6-4': north, '6-5': comet}
