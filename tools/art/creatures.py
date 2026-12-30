"""The eight looks of creatures: shelled things with plates in their armour colour. They stand on the ground and face
-y here, which is +z in the game.

The texture coordinates say how the game moves a part (docs/ASSETS.md): the first is where in the step it is, 0 to 1,
the second how far it swings. Above 0 it is a leg, which swings and lifts; below 0 a wing, which beats.
"""

import math

from mathutils import Vector

from kit import GOLD, TAU, Model, ball, hoop, hull, lathe, limb, move, ring, scale, turn

NAMES = ("walker", "runner", "heavy", "small", "flier", "great_flier", "boss", "finale")
MAX_TRIANGLES = {"boss": 3000, "finale": 5000}
FLESH = dict(tint=0.0, shade=0.5)
PLATE = dict(tint=1.0, shade=1.0, vary=0.16)
EYE = dict(tint=0.0, glow=1.0)


def shell(width, length, height, segments, rows=3, z=0.0):
    """A domed back in overlapping plates, from front to tail."""
    plates = []
    for i in range(segments):
        a, b = i / segments, (i + 1.18) / segments
        points = []
        for share, lift in ((a, 0.055), (min(1.0, b), 0.0)):
            y = -length / 2 + share * length
            girth = math.sin(math.pi * (0.16 + 0.72 * share)) ** 0.7
            for j in range(rows * 2 + 1):
                angle = math.pi * j / (rows * 2)
                points.append(Vector((math.cos(angle) * width / 2 * girth * (1 + lift), y, z + math.sin(angle) * height * girth * (1 + lift))))
        points += [Vector((0, -length / 2 + a * length + 0.02, z)), Vector((0, -length / 2 + min(1.0, b) * length - 0.02, z))]
        plates.append(hull(points))
    return plates


def leg(m, hip, knee, foot, radii, phase, swing, **paint):
    """A leg whose parts swing more the lower they are."""
    top = hip[2]

    def motion(v):
        return phase, swing * min(1.0, max(0.0, (top - v[2]) / max(0.01, top - foot[2])))
    m.add(limb([hip, knee, foot], radii, 4), uv=motion, **{**FLESH, **paint})


def legs(m, pairs, wide, long, hip, reach, thick, swing, **paint):
    for i in range(pairs):
        y = (i / max(1, pairs - 1) - 0.5) * long if pairs > 1 else 0
        for side in (-1, 1):
            phase = (0.5 * (i % 2) + (0.25 if side > 0 else 0.75)) % 1
            leg(m, (side * wide * 0.5, y, hip), (side * (wide * 0.5 + reach * 0.75), y * 1.15, hip * 1.15), (side * (wide * 0.5 + reach), y * 1.35, 0.0),
                [thick, thick * 0.8, thick * 0.45], phase, swing, **paint)


def eyes(m, x, y, z, size):
    for side in (-1, 1):
        m.add(ball(size, 6, 4), move(side * x, y, z), **EYE)


def walker(m):
    """A beetle."""
    m.add(ball(0.24, 8, 5, 0.6), move(0, 0.02, 0.24), scale(1, 1.35, 1), **FLESH)
    for plate in shell(0.62, 0.72, 0.3, 3, z=0.2):
        m.add(plate, move(0, 0.05, 0), **PLATE)
    m.add(hull([Vector((x * 0.15, y, z)) for x in (-1, 1) for y, z in ((-0.3, 0.16), (-0.3, 0.34), (-0.5, 0.2), (-0.47, 0.29))]), tint=0.35, shade=0.8)
    eyes(m, 0.1, -0.47, 0.28, 0.05)
    for side in (-1, 1):
        m.add(limb([(side * 0.08, -0.46, 0.2), (side * 0.15, -0.6, 0.22), (side * 0.04, -0.68, 0.2)], [0.035, 0.03, 0.01], 4), **FLESH)
    legs(m, 3, 0.4, 0.42, 0.22, 0.2, 0.045, 0.13)


def runner(m):
    """A lean hound with a crest."""
    m.add(hull([Vector((0, -0.42, 0.42)), Vector((0, 0.42, 0.36)), *(Vector((x, y, z)) for x in (-0.17, 0.17) for y, z in ((-0.22, 0.32), (0.2, 0.32), (0, 0.42)))]), **FLESH)
    for i in range(4):
        fin = hull([Vector((0.2, 0, 0)), Vector((-0.2, 0, 0)), Vector((0, 0.05, 0.13)), Vector((0, 0.26, 0.06)), Vector((0.09, 0.16, 0)), Vector((-0.09, 0.16, 0))])
        m.add(fin, move(0, -0.26 + 0.17 * i, 0.4), scale(1.3 - 0.13 * i), **PLATE)
    m.add(hull([Vector((0, -0.8, 0.4)), Vector((0, -0.42, 0.58)), *(Vector((x, y, z)) for x in (-0.15, 0.15) for y, z in ((-0.42, 0.4), (-0.5, 0.5)))]), **PLATE)
    eyes(m, 0.075, -0.58, 0.49, 0.035)
    m.add(limb([(0, 0.38, 0.38), (0, 0.6, 0.46), (0, 0.8, 0.42)], [0.05, 0.03, 0.005], 4), uv=lambda v: (0.1, 0.0), **PLATE)
    for y, phase in ((-0.26, 0.0), (0.26, 0.45)):
        for side in (-1, 1):
            leg(m, (side * 0.14, y, 0.36), (side * 0.25, y + 0.1, 0.22), (side * 0.24, y - 0.02, 0), [0.07, 0.045, 0.025], phase + (0.12 if side > 0 else 0), 0.26)


def heavy(m):
    """A walking fortress: thick plates on four columns."""
    m.add(hull([Vector((x * 0.3, y * 0.36, z)) for x in (-1, 1) for y in (-1, 1) for z in (0.16, 0.4)]), **FLESH)
    for plate in shell(0.86, 0.92, 0.46, 4, z=0.24):
        m.add(plate, move(0, 0.03, 0), **PLATE)
    for i in range(3):
        for side in (-1, 1):
            m.add(hull([*ring(4, 0.075), Vector((0, 0, 0.2))]), move(side * 0.17, -0.2 + 0.25 * i, 0.62), turn(side * 20, "Y"), tint=0.2, shade=0.95)
    m.add(hull([Vector((x * 0.19, y, z)) for x in (-1, 1) for y, z in ((-0.4, 0.18), (-0.4, 0.44), (-0.64, 0.2), (-0.6, 0.36))]), tint=0.5, shade=0.9)
    eyes(m, 0.12, -0.62, 0.34, 0.045)
    for y, phase in ((-0.26, 0.0), (0.28, 0.5)):
        for side in (-1, 1):
            leg(m, (side * 0.32, y, 0.3), (side * 0.4, y, 0.16), (side * 0.4, y, 0), [0.12, 0.1, 0.115], (phase + (0.5 if side > 0 else 0)) % 1, 0.1)


def small(m):
    """A mite: a round shell on quick legs."""
    m.add(ball(0.2, 8, 4, 0.6), move(0, 0, 0.17), **FLESH)
    for plate in shell(0.46, 0.46, 0.25, 2, rows=2, z=0.13):
        m.add(plate, **PLATE)
    eyes(m, 0.07, -0.24, 0.18, 0.04)
    legs(m, 2, 0.26, 0.2, 0.15, 0.14, 0.035, 0.1)


def wing(m, side, root, tips, thick, beat, phase=0.0, **paint):
    """A flat wing through `tips`, which beats more towards its end."""
    span = max(abs(x) for x, _, _ in tips)
    points = [Vector((side * x, y, z + dz)) for x, y, z in [*root, *tips] for dz in (thick * (1 - 0.8 * x / span), 0)]
    m.add(hull(points), uv=lambda v: (phase, -beat * (max(0.0, abs(v[0]) - 0.08) / span) ** 1.4), **{**PLATE, **paint})


def flier(m):
    """A manta."""
    m.add(hull([Vector((0, -0.46, 0)), Vector((0, 0.36, 0.03)), *(Vector((x, y, z)) for x in (-0.14, 0.14) for y, z in ((-0.16, 0.0), (0.1, 0.0))), Vector((0, -0.12, 0.13)), Vector((0, -0.1, -0.09))]), **FLESH)
    m.add(hull([Vector((0, -0.4, 0.05)), Vector((0, 0.26, 0.08)), Vector((0.09, -0.08, 0.08)), Vector((-0.09, -0.08, 0.08)), Vector((0, -0.08, 0.18))]), **PLATE)
    for side in (-1, 1):
        wing(m, side, [(0.06, -0.24, 0.0), (0.06, 0.2, 0.0)], [(0.46, -0.06, 0.02), (0.74, 0.22, 0.02), (0.4, 0.16, 0.0)], 0.06, 0.34)
    eyes(m, 0.07, -0.33, 0.06, 0.04)
    m.add(limb([(0, 0.3, 0.02), (0, 0.52, 0.03), (0, 0.76, 0.02)], [0.035, 0.022, 0.004], 4), **FLESH)


def great_flier(m):
    """A dragonfly the size of a cart: four wings and a jointed tail."""
    m.add(ball(0.2, 8, 6), scale(0.95, 1.5, 0.85), **FLESH)
    for i in range(5):
        size = 0.17 - 0.024 * i
        m.add(hull([*ring(6, size), Vector((0, 0, size * 1.1)), Vector((0, 0, -size * 0.6))]), move(0, 0.28 + 0.19 * i, 0.02), scale(0.9, 1.15, 0.9), **(PLATE if i % 2 == 0 else FLESH))
    m.add(hull([Vector((0, 1.32, 0.04)), Vector((0.09, 1.08, 0.02)), Vector((-0.09, 1.08, 0.02)), Vector((0, 1.08, 0.12))]), **PLATE)
    m.add(hull([Vector((0, -0.26, 0.24)), Vector((0, 0.18, 0.2)), *(Vector((x, y, 0.08)) for x in (-0.17, 0.17) for y in (-0.24, 0.16))]), **PLATE)
    m.add(ball(0.13, 8, 5), move(0, -0.38, 0.02), tint=0.4, shade=0.8)
    eyes(m, 0.1, -0.43, 0.05, 0.06)
    for side in (-1, 1):
        wing(m, side, [(0.08, -0.2, 0.06), (0.08, 0.0, 0.06)], [(0.55, -0.42, 0.08), (1.05, -0.3, 0.08), (0.95, -0.08, 0.07), (0.5, -0.02, 0.06)], 0.05, 0.42)
        wing(m, side, [(0.08, 0.04, 0.04), (0.08, 0.2, 0.04)], [(0.5, 0.06, 0.05), (0.88, 0.26, 0.05), (0.72, 0.46, 0.04), (0.4, 0.34, 0.04)], 0.045, 0.36, 0.35)


def boss(m):
    """A colossus: a horned scarab under a crown of spikes."""
    m.add(ball(0.5, 10, 6, 0.6), move(0, 0.1, 0.55), scale(1, 1.3, 1), **FLESH)
    for plate in shell(1.42, 1.5, 0.78, 5, rows=4, z=0.42):
        m.add(plate, move(0, 0.16, 0), **PLATE)
    for i in range(5):
        share = i / 4
        tall = 0.34 + 0.24 * math.sin(math.pi * (0.25 + 0.6 * share))
        m.add(hull([*ring(4, 0.1), Vector((0, 0.12, tall))]), move(0, -0.42 + 0.3 * i, 1.1 + 0.12 * math.sin(math.pi * share)), tint=0.15, shade=1.0)
        for side in (-1, 1):
            m.add(hull([*ring(4, 0.09), Vector((0, 0.06, tall * 0.85))]), move(side * 0.42, -0.36 + 0.28 * i, 0.98 + 0.08 * math.sin(math.pi * share)), turn(side * 34, "Y"), tint=0.15, shade=0.9)
    m.add(hull([Vector((x * w, y, z)) for x in (-1, 1) for w, y, z in ((0.34, -0.5, 0.4), (0.34, -0.5, 0.86), (0.22, -0.98, 0.46), (0.2, -0.92, 0.74))]), tint=0.75, shade=0.95)
    for side in (-1, 1):
        m.add(limb([(side * 0.22, -0.86, 0.72), (side * 0.46, -1.08, 0.92), (side * 0.4, -1.3, 1.16), (side * 0.22, -1.42, 1.24)], [0.1, 0.085, 0.055, 0.01], 5), tint=0.1, shade=1.0)
        m.add(limb([(side * 0.14, -0.94, 0.46), (side * 0.24, -1.16, 0.42), (side * 0.06, -1.3, 0.4)], [0.07, 0.055, 0.01], 4), **FLESH)
        for i in range(2):
            m.add(ball(0.06 - 0.012 * i, 6, 4), move(side * (0.13 + 0.09 * i), -0.94 + 0.08 * i, 0.66 + 0.03 * i), **EYE)
    legs(m, 3, 0.95, 1.0, 0.55, 0.42, 0.12, 0.24)


def finale(m):
    """The Endless One: a masked heart of light in turning rings, borne on a skirt of blades."""
    m.add(ball(0.42, 14, 10), move(0, 0, 1.15), tint=0.0, glow=1.0, smooth=True)
    for i in range(3):
        m.around(8, hull([Vector((0.3, 0.13, 0.4)), Vector((0.3, -0.13, 0.4)), Vector((0.42, 0, 0.45)), Vector((0.24, 0, 0.42)), Vector((0.34, 0, -0.55)), Vector((0.38, 0.07, -0.2)), Vector((0.38, -0.07, -0.2))]),
                 move(0.12 * (2 - i), 0, 0.72 + 0.26 * i), turn(-26 + 12 * i, "Y"), scale(1.0 - 0.1 * i), phase=0.5 * i, tint=1.0 if i != 1 else 0.35, shade=1.0, vary=0.2)
    # Shell of the heart, open in front, where the light shows.
    for i in range(5):
        angle = 90 + 50 * (i - 2)
        petal = hull([Vector((0.44, 0.2, -0.3)), Vector((0.44, -0.2, -0.3)), Vector((0.5, 0.24, 0.1)), Vector((0.5, -0.24, 0.1)), Vector((0.32, 0, 0.62)), Vector((0.42, 0, 0.0))])
        m.add(petal, move(0, 0, 1.15), turn(angle), **PLATE)
    # Mask, horns and crown.
    m.add(hull([Vector((x * w, y, z)) for x in (-1, 1) for w, y, z in ((0.2, -0.46, 1.72), (0.24, -0.5, 1.5), (0.05, -0.62, 1.12), (0.02, -0.68, 1.45), (0.16, -0.3, 1.6))]), metal=GOLD)
    eyes(m, 0.1, -0.62, 1.5, 0.055)
    for side in (-1, 1):
        m.add(limb([(side * 0.18, -0.4, 1.7), (side * 0.5, -0.3, 1.9), (side * 0.62, -0.16, 2.25), (side * 0.44, -0.1, 2.55)], [0.09, 0.08, 0.05, 0.008], 5), metal=GOLD)
        m.add(limb([(side * 0.14, -0.34, 1.75), (side * 0.26, -0.2, 2.0), (side * 0.22, -0.12, 2.3)], [0.06, 0.045, 0.006], 5), metal=GOLD)
    for radius, thick, x, y, phase in ((1.12, 0.1, 14, 0, 0.0), (0.95, 0.07, -26, 24, 0.5)):
        # A swing above 1 tells the game to turn the part round the middle instead.
        spin = dict(uv=lambda v, phase=phase: (phase, 2.0))
        m.add(hoop(radius, thick, thick * 0.8, 40), move(0, 0, 1.15), turn(x, "X"), turn(y, "Y"), metal=GOLD, **spin)
        for i in range(8):
            m.add(hull([*ring(4, 0.075), Vector((0, 0, 0.2)), Vector((0, 0, -0.2))]), move(0, 0, 1.15), turn(x, "X"), turn(y, "Y"), turn(45 * i), move(radius, 0, 0), tint=1.0, glow=0.35, **spin)


def models():
    made = []
    for name in NAMES:
        model = Model(name)
        globals()[name](model)
        made.append(model)
    return made
