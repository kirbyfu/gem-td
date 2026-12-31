"""The twelve slates: square plates of engraved stone that lie in the floor, each with a glowing sign.

Creatures and the route go over them, so the game presses them flat (web/src/looks/classic/slates.ts). They are modelled with full
relief all the same: the slopes give each plate its light and shade. A board shows a tile some 25 to 35 pixels wide, so
a sign is a few broad strokes. Plates combined from two others have a gold rim and studs.
"""

import math

from mathutils import Vector

from kit import GOLD, Model, hull, lathe, move, ring, turn

MAX_TRIANGLES = 700
HALF = 0.47
TOP = 0.1
SIGN = 0.105
# Half the width of a stroke, and of the dark groove round it.
STROKE = 0.045
GROOVE = 0.034
COMBINED = ("ancient", "wraith", "elder", "viper")


def slab(outline, low, high):
    return hull([Vector((x, y, z)) for x, y in outline for z in (low, high)])


def stroke(a, b, half):
    """A bar from a to b with pointed ends, so that bars that meet make a clean corner."""
    a, b = Vector((*a, 0)), Vector((*b, 0))
    along = (b - a).normalized() * half
    side = Vector((-along.y, along.x, 0))
    return [(p.x, p.y) for p in (a - along, a + side, b + side, b + along, b - side, a - side)]


def line(*points, closed=False):
    pairs = list(zip(points, points[1:])) + ([(points[-1], points[0])] if closed else [])
    return [("line", a, b) for a, b in pairs]


def arc(x, y, radius, start, end, steps):
    angles = [math.radians(start + (end - start) * i / steps) for i in range(steps + 1)]
    return [(x + radius * math.cos(a), y + radius * math.sin(a)) for a in angles]


def filled(*points):
    return [("shape", points)]


def dot(x, y, radius, sides=8):
    return filled(*[(x + p.x, y + p.y) for p in ring(sides, radius)])


# In the plane of the floor, x to the right and y away from the viewer.
SIGNS = {
    # Two jaws that close on what stands between them.
    "hold": line((-0.12, 0.27), (-0.27, 0.27), (-0.27, -0.27), (-0.12, -0.27)) + line((0.12, 0.27), (0.27, 0.27), (0.27, -0.27), (0.12, -0.27)) + dot(0, 0, 0.1),
    # Two wings, one over the other.
    "air": line((-0.27, -0.02), (0, 0.25), (0.27, -0.02)) + line((-0.27, -0.27), (0, 0.0), (0.27, -0.27)),
    # The jaws grown shut round a star.
    "ancient": line(*arc(0, 0, 0.29, 0, 315, 7), closed=True) + filled((0, 0.2), (-0.05, 0), (0, -0.2), (0.05, 0)) + filled((0.2, 0), (0, 0.05), (-0.2, 0), (0, -0.05)),
    # A vein that branches through the stone.
    "opal_vein": line((-0.28, -0.24), (-0.08, -0.06), (0.06, 0.04), (0.28, 0.1)) + line((-0.08, -0.06), (-0.14, 0.26)) + line((0.06, 0.04), (0.2, -0.24)),
    # An hourglass.
    "slow": line((-0.22, 0.27), (0.22, 0.27)) + line((-0.22, -0.27), (0.22, -0.27)) + filled((-0.2, 0.25), (0.2, 0.25), (0, 0)) + filled((-0.2, -0.25), (0.2, -0.25), (0, 0)),
    # The marks of three claws.
    "wraith": sum((filled((x + 0.1, 0.28 - y), (x + 0.02, 0.02 - y), (x - 0.12, -0.24 - y), (x - 0.05, 0.04 - y)) for x, y in ((-0.17, 0.03), (0.01, 0.0), (0.19, 0.03))), []),
    # A bolt.
    "spell": filled((0.1, 0.31), (-0.2, -0.05), (0.02, -0.03)) + filled((-0.1, -0.31), (0.2, 0.05), (-0.02, 0.03)),
    # A drop.
    "poison": filled((0, 0.31), *arc(0, -0.09, 0.2, 155, 385, 9)),
    # Four stones round a fifth.
    "elder": sum((filled((x, y + 0.11), (x - 0.11, y), (x, y - 0.11), (x + 0.11, y)) for x, y in ((0, 0.21), (-0.21, 0), (0, -0.21), (0.21, 0))), []) + dot(0, 0, 0.055, 6),
    # Two crossed blades.
    "damage": line((-0.26, -0.26), (0.26, 0.26)) + line((0.26, -0.26), (-0.26, 0.26)) + line((-0.29, -0.09), (-0.09, -0.29)) + line((0.29, -0.09), (0.09, -0.29)),
    # A target.
    "range": line(*arc(0, 0, 0.27, 0, 330, 11), closed=True) + dot(0, 0, 0.11),
    # A snake.
    "viper": line((0.27, -0.27), (-0.14, -0.27), (-0.25, -0.15), (-0.14, -0.03), (0.12, 0.0), (0.21, 0.11), (0.1, 0.22), (-0.04, 0.23)) + filled((-0.27, 0.23), (-0.04, 0.33), (0.0, 0.23), (-0.04, 0.13)),
}


def grown(points, by):
    """A convex shape that much larger on every side, about."""
    middle = sum((Vector(p) for p in points), Vector((0, 0))) / len(points)
    return [tuple(Vector(p) + (Vector(p) - middle).normalized() * by * 1.35) for p in points]


def slate(name):
    m = Model(f"slate_{name}", 1)
    combined = name in COMBINED
    # Corners cut off, so that it isn't mistaken for the square under a gem.
    cut = 0.1
    def square(half):
        c = half - cut * half / HALF
        return [(half, -c), (half, c), (c, half), (-c, half), (-half, c), (-half, -c), (-c, -half), (c, -half)]
    def band(outer, inner, low, high):
        a = [Vector((x, y, low)) for x, y in square(outer)]
        b = [Vector((x, y, high)) for x, y in square(inner)]
        return [*a, *b], [[i, (i + 1) % 8, (i + 1) % 8 + 8, i + 8] for i in range(8)]
    m.add(band(HALF, HALF - 0.04, 0.0, TOP), shade=0.85)
    if combined:
        m.add(band(HALF - 0.04, HALF - 0.075, TOP, TOP), metal=GOLD, shade=0.95)
    else:
        m.add(band(HALF - 0.04, HALF - 0.075, TOP, TOP))
    m.add(band(HALF - 0.075, HALF - 0.1, TOP, TOP - 0.035), shade=0.5)
    floor = [Vector((x, y, TOP - 0.035)) for x, y in square(HALF - 0.1)]
    m.add((floor, [list(range(8))]), shade=0.72)
    if combined:
        m.around(4, lathe([(0.05, TOP), (0.0, TOP + 0.05)], 4), turn(45), move(0.52, 0, 0), metal=GOLD)
    for i, part in enumerate(SIGNS[name]):
        # Each a hair higher than the one before, since they overlap.
        lift = i * 0.0012
        if part[0] == "line":
            wide, narrow = stroke(part[1], part[2], STROKE + GROOVE), stroke(part[1], part[2], STROKE)
        else:
            wide, narrow = grown(part[1], GROOVE), part[1]
        m.add(slab(wide, TOP - 0.06, TOP - 0.03 + lift), shade=0.22)
        m.add(slab(narrow, TOP - 0.06, TOP + 0.02 + lift), tint=1, glow=1)
    return m


def models():
    return [slate(name) for name in SIGNS]
