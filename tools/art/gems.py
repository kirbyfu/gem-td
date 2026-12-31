"""The eight gems in their six tiers. The origin is the middle of the stone, since it hovers over its socket.

Colour tells the type and shape tells the tier: all types share six outlines, one for each tier, that differ in corners,
proportions and size. The camera looks down steeply, so an outline lies in the plane that faces it. Types differ only
in their facets, inside the outline. No tier has metal: hoops, stars, suns and rings belong to specials.
"""

import math

from mathutils import Vector

from kit import Model, hull, move, ring, turn

NAMES = ("amethyst", "aquamarine", "diamond", "emerald", "opal", "ruby", "sapphire", "topaz")
QUALITIES = ("chipped", "flawed", "normal", "flawless", "perfect", "great")
CLARITY = (0.0, 0.0, 0.5, 0.75, 0.95, 1.0)
# How much facets differ in brightness. The larger tiers have many, whose glitter would break up the outline.
VARY = (0.4, 0.35, 0.4, 0.35, 0.2, 0.2)
MAX_TRIANGLES = 600
# Turns a stone towards the camera, which looks down at 63 degrees.
FACING = turn(27, "X")
# Clarity of what hovers by itself: above 1 the game lets it bob (web/src/looks/classic/materials.ts).
LOOSE = 2.0

# The facets above the girdle, by type: how wide each ring is of the outline, and how high of the crown.
FACETS = {
    "amethyst": ((0.66, 0.6), (0.26, 1.0)),
    "aquamarine": ((0.5, 1.0),),
    "diamond": ((0.78, 0.6), (0.46, 1.0)),
    "emerald": ((0.86, 0.5), (0.7, 0.85), (0.56, 1.0)),
    "opal": ((0.92, 0.45), (0.74, 0.8), (0.42, 1.0)),
    "ruby": ((0.42, 1.0),),
    "sapphire": ((0.34, 1.0),),
    "topaz": ((0.6, 1.0),),
}


def stone(type_, outline, crown, depth, chips=(), narrow=False):
    """A convex outline with this type's facets on it, and a belly under it.

    A narrow part of a larger stone has fewer: slivers thinner than a pixel cost time and only glitter.
    """
    above = ((0.36, crown),) if narrow else ((1.0, 0.02), *((wide, high * crown) for wide, high in FACETS[type_]))
    middle = sum((Vector((x, y, 0)) for x, y in outline), Vector()) / len(outline)
    points = []
    for wide, z in ((0.5, -depth), (1.0, -0.03), *above):
        points += [middle.lerp(Vector((x, y, 0)), wide) + Vector((0, 0, z)) for x, y in outline]
    return hull(points, chips)


def rough(outline, crown, depth, chips=()):
    """A piece that nobody cut: one bare top that leans, whatever the type."""
    middle = sum((Vector((x, y, 0)) for x, y in outline), Vector()) / len(outline)
    points = [Vector((x, y, -0.02)) for x, y in outline]
    points += [middle.lerp(Vector((x, y, 0)), 0.5) + Vector((0, 0, z)) for x, y in outline for z in (-depth, crown * (0.8 + x))]
    return hull(points, chips)


def mirrored(outline):
    return [(-x, y) for x, y in outline]


# ---------- The tiers. Each answers the shapes it is made of, with their places and how they are painted. ----------

def chipped(type_):
    """A small broken shard: a lopsided triangle."""
    chip = Vector((-0.12, 0.05, 0.1)), Vector((-0.6, 0.3, 0.75)).normalized()
    return [(stone(type_, [(-0.25, -0.13), (0.2, -0.22), (0.13, 0.27)], 0.17, 0.12, [chip]), (), {})]


def flawed(type_):
    """A poor lump: rough, cloudy, its halves slipped along a dark split."""
    dull = dict(shade=0.62, vary=0.55)
    left = [(-0.33, -0.02), (-0.25, -0.2), (-0.03, -0.24), (0.03, -0.05), (-0.03, 0.2), (-0.17, 0.27), (-0.31, 0.15)]
    # Slipped down along the split.
    right = [(0.06, -0.31), (0.23, -0.28), (0.33, -0.11), (0.28, 0.07), (0.05, 0.11), (0.11, -0.08)]
    chip = Vector((-0.16, 0.0, 0.12)), Vector((-0.5, -0.3, 0.8)).normalized()
    split = hull([Vector((x, y, z)) for x, y in ((-0.05, -0.2), (0.08, -0.24), (0.12, 0.06), (-0.05, 0.14)) for z in (-0.1, 0.03)])
    return [(rough(left, 0.2, 0.12, [chip]), (), dull), (rough(right, 0.13, 0.12), (turn(9, "Y"),), dull), (split, (), dict(shade=0.12, vary=0.0))]


def normal(type_):
    """The classic round stone."""
    return [(stone(type_, [(p.x, p.y) for p in ring(12, 0.37, 0, 0.5)], 0.25, 0.28), (), {})]


def flawless(type_):
    """Four wings that widen outwards."""
    wing = stone(type_, [(0.0, 0.07), (0.0, -0.07), (0.43, -0.24), (0.51, 0), (0.43, 0.24)], 0.17, 0.12, narrow=True)
    heart = stone(type_, [(p.x, p.y) for p in ring(8, 0.17, 0, 0.5)], 0.32, 0.2)
    return [(heart, (), dict(glow=0.35)), *((wing, (turn(90 * i + 45), turn(-8, "Y")), {}) for i in range(4))]


def perfect(type_):
    """The great brilliant that everyone draws for a gem: a wide flat top and a deep point, between two blades."""
    crown = stone(type_, [(-0.33, 0.4), (0.33, 0.4), (0.53, 0.13), (-0.53, 0.13)], 0.3, 0.16)
    # Three long facets that meet in the point.
    ridge = [(0.0, -0.58, 0.05), (-0.2, 0.17, 0.24), (0.2, 0.17, 0.24), (-0.52, 0.15, 0.0), (0.52, 0.15, 0.0), (0, 0.1, -0.2), (0, -0.4, -0.1)]
    blade = [(0.64, 0.08), (0.7, -0.02), (0.2, -0.66), (0.14, -0.6), (0.56, -0.02)]
    return [(crown, (), dict(glow=0.2)), (hull([Vector(p) for p in ridge]), (), {}),
            *((stone(type_, side, 0.14, 0.08, narrow=True), (), dict(glow=0.4)) for side in (blade, mirrored(blade)))]


def great(type_):
    """A crown of five points, with loose shards round it. The largest in every way."""
    band = [(-0.46, -0.5), (0.46, -0.5), (0.54, -0.04), (-0.54, -0.04)]
    middle = [(-0.21, -0.06), (0.21, -0.06), (0.17, 0.2), (0, 0.74), (-0.17, 0.2)]
    inner = [(0.18, -0.06), (0.46, -0.06), (0.48, 0.14), (0.38, 0.54), (0.21, 0.14)]
    outer = [(0.42, -0.06), (0.54, -0.1), (0.66, 0.06), (0.71, 0.38), (0.47, 0.06)]
    # The highest come first: what they hide is then never shaded.
    parts = [(hull([*ring(8, 0.12), Vector((0, 0, 0.09))]), (move(0, -0.28, 0.29),), dict(glow=0.8)),
             (stone(type_, middle, 0.52, 0.1, narrow=True), (), {})]
    for one, high in ((inner, 0.4), (outer, 0.27)):
        parts += [(stone(type_, side, high, 0.1, narrow=True), (), {}) for side in (one, mirrored(one))]
    parts.append((stone(type_, band, 0.3, 0.18), (), {}))
    shard = hull([Vector(p) for p in ((0, 0.15, 0), (0, -0.15, 0), (0.08, 0, 0), (-0.08, 0, 0), (0, 0, 0.09), (0, 0, -0.09))])
    for x, y, angle in ((0.7, -0.2, -30), (-0.7, -0.2, 30), (0.34, -0.68, 25), (-0.34, -0.68, -25), (0, -0.72, 0)):
        parts.append((shard, (move(x, y, 0.06), turn(angle)), dict(glow=0.5, uv=(LOOSE, 0))))
    return parts


TIERS = (chipped, flawed, normal, flawless, perfect, great)


def gem(type_, tier):
    name = NAMES[type_]
    model = Model(f"{name}_{QUALITIES[tier]}")

    def bands(v):
        # Amethyst grows in layers.
        return 0.8 + 0.2 * math.cos(v.z * 40)
    for shape, places, paint in TIERS[tier](name):
        # The play of colour of opals is the shader's.
        look = dict(tint=1.0, vary=0.12 if name == "opal" else VARY[tier], uv=(CLARITY[tier], float(name == "opal")))
        if name == "amethyst":
            look["shade"] = bands
        model.add(shape, FACING, *places, **{**look, **paint})
    return model


def models():
    return [gem(type_, tier) for type_ in range(len(NAMES)) for tier in range(len(QUALITIES))]
