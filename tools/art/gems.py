"""The eight gems in their six qualities. The origin is the middle of the stone, since it hovers over its socket.

Each type has a cut of its own, meant to be told apart from above by its outline alone. Quality shows in the size, the
number of facets, chips, and in how clear the stone is.
"""

import math

from mathutils import Vector

from kit import GOLD, SILVER, TAU, Model, hoop, hull, lathe, limb, move, ring, scale, spire, turn

NAMES = ("amethyst", "aquamarine", "diamond", "emerald", "opal", "ruby", "sapphire", "topaz")
QUALITIES = ("chipped", "flawed", "normal", "flawless", "perfect", "great")
#                 chipped flawed normal flawless perfect great
RADIUS = (0.31, 0.36, 0.41, 0.455, 0.50, 0.54)
CLARITY = (0.0, 0.25, 0.5, 0.75, 0.95, 1.0)
MAX_TRIANGLES = 600


# ---------- Outlines: the distance of the girdle from the middle, by angle ----------

def round_(_):
    return 1.0


def cushion(a):
    """A square with soft corners and sides."""
    return (abs(math.cos(a)) ** 5 + abs(math.sin(a)) ** 5) ** (-1 / 5) * 0.84


def pear(a):
    """A drop that points along -y, towards the viewer."""
    d = abs((a + math.pi / 2 + math.pi) % TAU - math.pi)
    # Straight sides that touch the round end, meeting in a point.
    return 0.76 if d > 0.96 else 0.76 / math.cos(0.96 - d)


def trillion(a):
    """A triangle with bowed sides."""
    a = (a + math.pi / 2) % (TAU / 3) - TAU / 6
    return 0.66 / (0.85 * math.cos(a) + 0.15)


def lozenge(a):
    """Long and pointed at both ends."""
    return 1.0 / (abs(math.sin(a)) / 1.28 + abs(math.cos(a)) / 0.74) ** 0.95 * 1.0


def cut(outline, sides, crown, table, star, belly, depth, phase=0.0):
    """Points of a cut stone: a flat table, a ring of star facets, the girdle, the belly and the point below."""
    def at(turned, size, z):
        return [Vector((p.x * outline(math.atan2(p.y, p.x)) * size, p.y * outline(math.atan2(p.y, p.x)) * size, z))
                for p in ring(sides, 1.0, 0, phase + turned)]
    points = at(0.0, table, crown)
    if star:
        points += at(0.5, (table + 1) / 2 + 0.06, crown * 0.62)
    points += at(0.0, 1.0, 0.05) + at(0.0, 1.0, -0.03)
    if belly:
        points += at(0.5, 0.62, -depth * 0.5)
    return [*points, Vector((0, 0, -depth))]


def step_cut(width, length, crown, depth, steps):
    """An emerald cut: a rectangle without corners, in steps."""
    points = []
    for i in range(steps + 1):
        share = i / steps
        size, z = 1 - 0.42 * share ** 1.25, 0.05 + (crown - 0.05) * share
        points += corners(width * size, length * size, z)
    points += corners(width, length, -0.05)
    points += corners(width * 0.66, length * 0.7, -depth * 0.55) + corners(width * 0.2, length * 0.4, -depth)
    return points


def corners(x, y, z, off=0.3):
    c = off * x
    return [Vector((sx * a, sy * b, z)) for sx in (-1, 1) for sy in (-1, 1) for a, b in ((x - c, y), (x, y - c))]


def chips_for(quality, rng, size):
    """Planes that break pieces off a poor stone."""
    chips = []
    for i in range((4, 1, 0, 0, 0, 0)[quality]):
        angle = TAU * (i + rng.uniform(0.1, 0.6)) / 4
        normal = Vector((math.cos(angle), math.sin(angle), rng.uniform(0.35, 0.9))).normalized()
        chips.append((normal * size * rng.uniform(0.62, 0.74), normal))
    return chips


def tilted(*angles):
    """Stones lean towards the viewer (-y), to show their table."""
    return [turn(angle, axis) for angle, axis in zip(angles, "XYZ")]


# What each type is made of, by quality. Each answers its shapes with their places.

def amethyst(q, rng):
    """A cluster of natural points, more of them in a better stone."""
    count = (2, 3, 4, 5, 6, 7)[q]
    shapes = [(spire(0.44, 1.75, 6, lean=0.0 if q > 1 else 0.5), [move(0, 0, -0.8)])]
    for i in range(count):
        angle = 360 * (i + 0.25 + rng.uniform(-0.12, 0.12)) / count
        shapes.append((spire(rng.uniform(0.22, 0.31), rng.uniform(0.95, 1.3), 6 if q > 1 else 5), [turn(angle), move(0.3, 0, -0.72), turn(rng.uniform(30, 44), "Y")]))
    return shapes


def aquamarine(q, _):
    return [(cut(pear, (8, 8, 12, 12, 16, 16)[q], 0.42, 0.52, q > 1, q > 2, 0.72), tilted(26))]


def diamond(q, _):
    return [(cut(round_, (6, 8, 8, 8, 10, 12)[q], 0.4, 0.55, q > 0, q > 1, 0.95), tilted(22))]


def emerald(q, _):
    return [(step_cut(0.72, 0.98, 0.42, 0.55, (1, 1, 2, 2, 3, 3)[q]), [turn(24, "X"), turn(90)])]


def ruby(q, _):
    return [(cut(cushion, (8, 8, 12, 12, 16, 16)[q], 0.42, 0.56, q > 0, q > 1, 0.75, 0.5 if q < 2 else 0), [turn(24, "X"), turn(45)])]


def sapphire(q, _):
    return [(cut(lozenge, (8, 8, 8, 12, 12, 12)[q], 0.48, 0.42, q > 0, q > 1, 0.7), tilted(26))]


def topaz(q, _):
    return [(cut(trillion, (6, 6, 12, 12, 12, 12)[q], 0.42, 0.5, q > 1, q > 1, 0.7, (0.5, 0.5, 1, 1, 1, 1)[q]), tilted(24))]


CUTS = {"amethyst": amethyst, "aquamarine": aquamarine, "diamond": diamond, "emerald": emerald, "ruby": ruby, "sapphire": sapphire, "topaz": topaz}


def gem(type_, q):
    model = Model(f"{NAMES[type_]}_{QUALITIES[q]}")
    name, size, rng = NAMES[type_], RADIUS[q], model.rng
    clear = CLARITY[q]
    look = dict(tint=1.0, vary=0.5 if q < 2 else 0.35)
    if name == "opal":
        # The play of colour is the shader's.
        dome = cabochon((9, 10, 12, 14, 16, 16)[q], 3 if q < 2 else 6)
        if q < 2:
            dome = hull(dome[0], [(p, n) for p, n in chips_for(q, rng, 0.92)])
        model.add(dome, turn(16, "X"), scale(size * 1.02, size * 0.9, size), smooth=q > 1, uv=(clear, 1.0), **{**look, "vary": 0.0 if q > 1 else 0.3})
    else:
        for points, places in CUTS[name](q, rng):
            if isinstance(points, tuple):
                shape = hull(points[0], chips_for(q, rng, 1.0)) if q < 2 else points
            else:
                shape = hull(points, chips_for(q, rng, 1.0))
            model.add(shape, scale(size), *places, uv=(clear, 0.0), **look)
    if q == 0:
        # What has come off it lies about.
        for i in range(3):
            angle = rng.uniform(0, 360)
            model.add(hull([Vector(rng.uniform(-1, 1) for _ in range(3)) for _ in range(6)]), turn(angle), move(0.36, 0, -0.27), scale(0.055), uv=(0, 0), **look)
    if q == 4:
        model.around(4, claw(size), phase=0.5, metal=SILVER)
    if q == 5:
        # The only quality that can't be drawn wears a gold crown with stones of its own.
        model.add(hoop(size + 0.075, 0.05, 0.07, 20), move(0, 0, -0.12), metal=GOLD)
        model.around(4, claw(size + 0.02), phase=0.5, metal=GOLD)
        for i in range(4):
            model.add(hull([Vector((0, 0, 1.5)), Vector((0, 0, -1.2)), *ring(4, 0.8)]), turn(90 * i), move(size + 0.09, 0, 0.0), scale(0.085), tint=1.0, glow=0.5, uv=(1, 0))
    return model


def claw(size):
    return limb([(size * 0.45, 0, -0.34), (size * 0.98, 0, -0.14), (size * 1.06, 0, 0.05), (size * 0.9, 0, 0.13)], [0.035, 0.03, 0.026, 0.014], 4)


def cabochon(sides, rows):
    """A dome without facets."""
    profile = [(0.0, -0.36), (0.72, -0.34), (1.0, -0.12)]
    profile += [(math.cos(a), 0.78 * math.sin(a)) for a in (math.pi / 2 * i / rows for i in range(rows))] + [(0.0, 0.78)]
    return lathe(profile, sides)


def models():
    return [gem(type_, quality) for type_ in range(len(NAMES)) for quality in range(len(QUALITIES))]
