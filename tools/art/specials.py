"""The thirteen specials with their upgrades and the Stone of God: 32 towers. Origin as in gems.py.

Each has a silhouette that no other tower has, and every upgrade adds parts, not only size.
"""

import math

from mathutils import Vector

from gems import FACING
from kit import GOLD, SILVER, TAU, Model, ball, box, hoop, hull, lathe, limb, move, ring, scale, spire, turn

MAX_TRIANGLES = 1500
CLEAR = dict(tint=1.0, uv=(0.95, 0.0), vary=0.3)
BRIGHT = dict(tint=1.0, uv=(1.0, 0.0), glow=0.45, vary=0.25)


def cut(sides, crown, table, star, belly, depth):
    """Points of a round cut stone: a flat table, a ring of star facets, the girdle, the belly and the point below."""
    points = [*ring(sides, table, crown), *ring(sides, 1.0, 0.05), *ring(sides, 1.0, -0.03), Vector((0, 0, -depth))]
    if star:
        points += ring(sides, (table + 1) / 2 + 0.06, crown * 0.62, 0.5)
    if belly:
        points += ring(sides, 0.62, -depth * 0.5, 0.5)
    return points


def gemlet(sides=6, up=1.0, down=1.0):
    return hull([Vector((0, 0, up)), Vector((0, 0, -down)), *ring(sides, 0.8, 0.0)])


def malachite(m, step):
    """A clover of banded nodules: three, four, then six round a tall one."""
    count = (3, 4, 6)[step]

    def bands(v):
        return 0.45 + 0.55 * (0.5 + 0.5 * math.cos(v.z * 17))
    size, out = (0.27, 0.25, 0.23)[step], (0.27, 0.32, 0.37)[step]
    for i in range(count):
        m.add(ball(size, 10, 8), turn(360 * i / count + 30), move(out, 0, -0.1), turn(28, "Y"), tint=1, uv=(0.3, 0), shade=bands, smooth=True)
    m.add(ball(size * 1.12, 10, 10, 1.25 + 0.25 * step), move(0, 0, 0.14 + 0.05 * step), tint=1, uv=(0.3, 0), glow=0.1 * step, shade=bands, smooth=True)
    if step > 0:
        m.add(hoop(out + 0.1, 0.05, 0.05, 24), move(0, 0, -0.1), metal=GOLD)
    if step > 1:
        m.around(6, gemlet(4), move(out + 0.12, 0, 0.0), scale(0.075, None, 0.13), phase=0.5, **BRIGHT)


def silver(m, step):
    """A star of blades round a pale stone: four, then eight, then upright swords."""
    blade = hull([Vector((0.1, 0.1, 0)), Vector((0.1, -0.1, 0)), Vector((0.62, 0, 0)), Vector((0.16, 0, 0.09)), Vector((0.16, 0, -0.09))])
    m.around(4, blade, metal=SILVER, shade=1.0)
    m.add(hull(cut(8, 0.4, 0.5, True, False, 0.6)), move(0, 0, 0.06), scale(0.23), **BRIGHT)
    if step > 0:
        m.around(4, blade, scale(0.78), move(0, 0, 0.01), phase=0.5, metal=SILVER, shade=0.75)
        m.add(hoop(0.3, 0.05, 0.07, 24), metal=SILVER)
    if step > 1:
        sword = hull([Vector((0.05, 0, -0.3)), Vector((-0.05, 0, -0.3)), Vector((0.07, 0, 0.3)), Vector((-0.07, 0, 0.3)), Vector((0, 0.025, 0)), Vector((0, -0.025, 0)), Vector((0, 0, 0.5))])
        m.around(4, sword, move(0.42, 0, 0.12), turn(-14, "Y"), turn(90), phase=0.5, metal=SILVER)
        m.around(4, gemlet(4), move(0.62, 0, 0), scale(0.07), **BRIGHT)


def star_ruby(m, step):
    """A burning star of flame-shaped points."""
    points = (6, 8, 10)[step]
    ray = hull([Vector((0.12, 0.13, 0)), Vector((0.12, -0.13, 0)), Vector((0.14, 0, 0.13)), Vector((0.14, 0, -0.1)), Vector((0.56, 0, 0.05))])
    m.around(points, ray, turn(-8, "Y"), **CLEAR)
    if step > 0:
        m.around(points // 2, ray, move(0, 0, 0.12), turn(-38, "Y"), scale(0.8), phase=0.25, **BRIGHT)
    if step > 1:
        m.around(5, ray, move(0, 0, 0.16), turn(-64, "Y"), scale(0.85), phase=0.4, **BRIGHT)
        m.add(hoop(0.4, 0.04, 0.05, 28), move(0, 0, -0.06), metal=GOLD)
    m.add(ball(0.2, 8, 6), move(0, 0, 0.06), tint=1, glow=0.9, uv=(1, 0))


def jade(m, step):
    """A smooth ring round a bead, then rings within rings."""
    def loop(radius, thick):
        return hoop(radius, thick, thick, (28, 24, 20)[step], 8 if thick > 0.1 else 6)
    stone = dict(tint=1, uv=(0.35, 0.12), smooth=True)
    m.add(loop(0.4, 0.17), turn(20, "X"), **stone)
    m.add(ball(0.15 + 0.02 * step, 12, 8), glow=0.35 + 0.2 * step, **stone)
    if step > 0:
        m.add(loop(0.52, 0.035), turn(20, "X"), metal=GOLD, smooth=True)
        m.add(loop(0.27, 0.07), turn(-55, "X"), turn(20, "Y"), **stone)
    if step > 1:
        m.add(loop(0.55, 0.06), turn(75, "X"), turn(35, "Y"), glow=0.2, **stone)
        m.around(4, gemlet(6), turn(0), move(0.52, 0, 0), scale(0.08), phase=0.5, metal=GOLD)


def red_crystal(m, step):
    """Spires that reach for the sky."""
    m.add(spire(0.2, 1.35 + 0.12 * step, 6, foot=0.7), move(0, 0, -0.42), **CLEAR)
    m.around(4 + step, spire(0.12, 0.85 + 0.1 * step, 5, foot=0.6), move(0.17, 0, -0.4), turn(24, "Y"), phase=0.2, **CLEAR)
    if step > 0:
        m.around(5, spire(0.075, 0.6, 5, foot=0.5), move(0.28, 0, -0.38), turn(48, "Y"), phase=0.6, **BRIGHT)
        m.add(hoop(0.26, 0.05, 0.06, 20), move(0, 0, 0.12), metal=GOLD)
    if step > 1:
        m.add(hoop(0.4, 0.035, 0.05, 24), move(0, 0, 0.42), metal=GOLD)
        m.around(6, gemlet(4, 1.5, 1.5), move(0.4, 0, 0.42), scale(0.07), **BRIGHT)


def blood_stone(m, step):
    """A heavy stone full of thorns, bound in gold when it is ancient."""
    m.add(hull([p * 0.36 for p in _sphere(26)]), **CLEAR)
    thorns = 11 if step == 0 else 18
    for p in _sphere(thorns):
        if p.z < -0.45:
            continue
        aim = p.to_track_quat("Z", "Y").to_matrix().to_4x4()
        long = 0.3 if step == 0 else 0.36
        m.add(hull([*ring(4, 0.085, 0), Vector((0, 0, long))]), aim, move(0, 0, 0.29), **CLEAR)
    if step > 0:
        m.add(hoop(0.4, 0.05, 0.09, 20), turn(28, "X"), metal=GOLD)
        m.add(hoop(0.4, 0.05, 0.09, 20), turn(-32, "X"), turn(20, "Y"), metal=GOLD)
        m.add(ball(0.17, 8, 6), move(0, 0, 0.27), tint=1, glow=1.0, uv=(1, 0))


def _sphere(count):
    """Points spread evenly over a ball."""
    golden = math.pi * (3 - math.sqrt(5))
    return [Vector((math.sqrt(1 - z * z) * math.cos(i * golden), math.sqrt(1 - z * z) * math.sin(i * golden), z))
            for i, z in ((i, 1 - 2 * (i + 0.5) / count) for i in range(count))]


def black_opal(m, step):
    """A dark world with a ring round it, then two and moons."""
    m.add(ball(0.31 + 0.02 * step, 18, 10), tint=1, uv=(0.9, 1.0), smooth=True)
    flat = lathe([(0.4, -0.012), (0.56, -0.012), (0.56, 0.012), (0.4, 0.012)], 36, closed=True)
    m.add(flat, turn(20, "X"), turn(14, "Y"), tint=1, uv=(1, 1), glow=0.35)
    m.add(hoop(0.58, 0.03, 0.05, 36), turn(20, "X"), turn(14, "Y"), metal=GOLD)
    if step > 0:
        m.add(hoop(0.47, 0.04, 0.05, 32), turn(82, "X"), turn(30, "Y"), metal=GOLD)
        for angle in (20, 140, 260):
            m.add(ball(0.085, 10, 6), turn(20, "X"), turn(14, "Y"), turn(angle), move(0.58, 0, 0.0), tint=1, uv=(1, 1), glow=0.6, smooth=True)


def dark_emerald(m, step):
    """An hourglass of two pyramids in a frame."""
    half = hull([*(p + Vector((0, 0, 0.46)) for p in ring(4, 0.44)), *(p + Vector((0, 0, 0.4)) for p in ring(4, 0.5)), *ring(4, 0.05, 0.0)])
    m.add(half, move(0, 0, 0.02), turn(45), **CLEAR)
    m.add(half, turn(180, "X"), move(0, 0, 0.0), turn(45), scale(0.95, None, 0.8), **CLEAR)
    m.add(ball(0.09, 8, 6), tint=1, glow=1.0, uv=(1, 0))
    m.around(4, limb([(0.36, 0, -0.36), (0.3, 0, 0), (0.36, 0, 0.4)], [0.035, 0.028, 0.035], 4), phase=0.5, metal=GOLD if step else SILVER)
    if step > 0:
        m.add(hoop(0.5, 0.045, 0.06, 4), turn(45), move(0, 0, 0.47), turn(45), metal=GOLD)
        m.around(4, gemlet(4, 1.8), move(0.5, 0, 0.5), scale(0.08), phase=0.5, **BRIGHT)
        m.add(gemlet(4, 1.6), move(0, 0, 0.62), scale(0.15), **BRIGHT)


def gold(m, step):
    """A stepped pyramid, with obelisks and an eye of light when it is Egyptian."""
    for i, (wide, z) in enumerate(((0.9, -0.24), (0.68, -0.09), (0.46, 0.06))):
        m.add(box(wide, wide, 0.15, 0.02), move(0, 0, z), metal=GOLD, shade=1 - 0.06 * i)
    m.add(hull([*ring(4, 0.24, 0.13, 0.5), Vector((0, 0, 0.42))]), metal=0 if step else GOLD, tint=step, glow=step * 0.7, uv=(1, 0))
    if step == 0:
        m.around(4, gemlet(4), move(0.36, 0, -0.08), scale(0.07), tint=1, glow=0.4, uv=(1, 0))
    else:
        spike = hull([*ring(4, 0.085, 0, 0.5), *ring(4, 0.06, 0.5, 0.5), Vector((0, 0, 0.62))])
        m.around(4, spike, move(0.56, 0, -0.3), phase=0.5, metal=GOLD)
        m.around(4, gemlet(4, 1.4), move(0.56, 0, 0.4), scale(0.06), phase=0.5, **BRIGHT)
        m.add(hoop(0.3, 0.03, 0.04, 28), move(0, 0, 0.3), metal=GOLD)


def pink_diamond(m, step):
    """A very large heart."""
    size = 0.5 + 0.05 * step
    tilt = [turn(30, "X"), scale(size)]
    for side in (-1, 1):
        # Half a heart is convex; two of them make one.
        outline = [(0, -1.05), (0, 0.62), (0.28, 0.9), (0.62, 0.95), (0.93, 0.72), (1.03, 0.34), (0.86, -0.12), (0.45, -0.62)]
        points = []
        for share, z in ((1.0, 0.04), (1.0, -0.06), (0.82, 0.24), (0.56, 0.4), (0.62, -0.38), (0.15, -0.72)):
            points += [Vector((side * x * share, (y - 0.05) * share + 0.02, z)) for x, y in outline]
        m.add(hull(points), *tilt, **CLEAR)
    if step > 0:
        m.add(hoop(0.52, 0.04, 0.05, 32), move(0, 0, -0.26), metal=GOLD)
        m.around(6, gemlet(5, 1.6), move(0.56, 0, -0.2), scale(0.085), phase=0.25, **BRIGHT)
        m.around(3, limb([(0.5, 0, -0.26), (0.6, 0, 0.0), (0.5, 0, 0.2)], [0.03, 0.03, 0.012], 4), phase=0.25, metal=GOLD)


def uranium(m, step):
    """Glowing rods in a cage."""
    rods = (3, 6)[step]
    out = (0.2, 0.29)[step]
    m.around(rods, lathe([(0.075, -0.32), (0.09, -0.28), (0.09, 0.34), (0.05, 0.42)], 8), move(out, 0, 0), tint=1, glow=0.9, uv=(1, 0))
    for z in (-0.2, 0.22):
        m.add(hoop(out + 0.13, 0.05, 0.06, 6 if step == 0 else 12), move(0, 0, z), metal=SILVER)
    if step > 0:
        m.add(lathe([(0.1, -0.3), (0.12, 0.45), (0.0, 0.62)], 8), tint=1, glow=1.0, uv=(1, 0))
        m.add(hoop(0.5, 0.035, 0.05, 24), turn(24, "X"), metal=GOLD)
        m.add(hoop(0.5, 0.035, 0.05, 24), turn(-24, "X"), metal=GOLD)


def yellow_sapphire(m, step):
    """A sun."""
    m.add(hull(cut(12, 0.34, 0.5, True, False, 0.5)), turn(14, "X"), scale(0.33), **BRIGHT)
    rays = 8 if step == 0 else 12
    ray = hull([Vector((0.3, 0.07, 0)), Vector((0.3, -0.07, 0)), Vector((0.3, 0, 0.06)), Vector((0.3, 0, -0.06)), Vector((0.58, 0, 0))])
    m.around(rays, ray, turn(0), metal=GOLD)
    m.add(hoop(0.34, 0.06, 0.08, 24), metal=GOLD)
    if step > 0:
        m.around(6, ray, move(0, 0, 0.1), turn(-30, "Y"), scale(0.95), phase=0.25, **BRIGHT)
        m.add(hoop(0.48, 0.03, 0.04, 32), metal=GOLD)
        m.around(6, gemlet(4), move(0.62, 0, 0), scale(0.055), phase=0.25, **BRIGHT)


def tourmaline(m, step):
    """A fan of slanting prisms, darker at the foot."""
    fan = 3 if step == 0 else 5
    for i in range(fan):
        lean = (i - (fan - 1) / 2) * (36 if step == 0 else 27)
        tall = 1.2 - abs(lean) * 0.006

        def fade(v, tall=tall):
            return 0.35 + 0.65 * min(1.0, max(0.0, v.z / tall * 1.3))
        m.add(spire(0.145, tall, 6, foot=0.75), move(0, 0, -0.45), turn(lean, "Y"), tint=1, uv=(1, 0.18), glow=0.1 + 0.15 * step, shade=fade, vary=0.25)
    m.add(hoop(0.2, 0.06, 0.08, 12), move(0, 0, -0.3), metal=GOLD if step else SILVER)
    if step > 0:
        m.add(hoop(0.55, 0.03, 0.04, 36), turn(18, "X"), move(0, 0, 0.08), metal=GOLD)
        m.around(5, gemlet(5, 1.5), turn(0), move(0.55, 0, 0.05), scale(0.075), phase=0.3, **BRIGHT)


# What the game does with a jewel: a clarity above 2 lets it travel round the halo in a colour of its own, that of gem
# type 8 * v (web/src/looks/classic/materials.ts).
JEWEL = 3.0
# Its radius.
HALO = 0.63
JEWELS = (0, 3, 5, 6, 7)


def stone_of_god():
    """A tall white-gold monolith before a halo, on which five jewels travel: a bar through a circle, which nothing else is.

    It lies in the plane that faces the camera, as the outlines of the gems do. The jewels turn round that plane's normal.
    """
    m = Model("stone_of_god")
    outline = [(-0.2, -0.76), (0.2, -0.76), (0.36, -0.46), (0.28, 0.39), (0.0, 0.81), (-0.28, 0.39), (-0.36, -0.46)]
    points = [Vector((x, y, 0.02)) for x, y in outline] + [Vector((x * 0.5, y * 0.8, -0.18)) for x, y in outline]
    # A ridge in front. The point stays short of the middle of the next tile, or it would hide the gem there.
    points += [Vector(p) for p in ((0, -0.5, 0.36), (0, 0.33, 0.36), (-0.2, -0.1, 0.24), (0.2, -0.1, 0.24), (0, 0.56, 0.24))]

    def dawn(v):
        # Amber at the foot, light at the point.
        return 0.5 + 0.5 * min(1.0, max(0.0, (v.y + 0.6) / 1.2))
    m.add(hull(points), FACING, tint=1, uv=(1, 0), glow=0.12, shade=dawn, vary=0.4)
    # Its heart, and a collar and a crownpiece that hold it.
    m.add(hull([*ring(4, 1.0, 0, 0, 1.9), Vector((0, 0, 0.6)), Vector((0, 0, -0.3))]), FACING, move(0, 0.0, 0.34), scale(0.1), tint=1, glow=1.0, uv=(1, 0))
    m.add(box(0.78, 0.1, 0.46, 0.02), FACING, move(0, -0.42, 0.16), metal=GOLD)
    m.add(box(0.62, 0.07, 0.44, 0.02), FACING, move(0, 0.33, 0.16), metal=GOLD)
    # Splinters at its foot, from which it rises.
    for side in (-1, 1):
        for lean, tall, wide in ((30, 0.56, 0.1), (58, 0.42, 0.08)):
            m.add(spire(wide, tall, 5, foot=0.7), FACING, move(side * 0.2, -0.62, 0.02), turn(-side * lean), turn(-90, "X"), tint=1, uv=(0.9, 0), glow=0.3, vary=0.3)
    m.add(hoop(HALO, 0.085, 0.08, 44), FACING, metal=GOLD)
    m.add(hoop(HALO - 0.105, 0.03, 0.04, 40), FACING, tint=1, glow=0.9, uv=(1, 0))
    jewel = hull(cut(6, 0.35, 0.6, False, False, 0.7))
    for i, type_ in enumerate(JEWELS):
        # The gap is at the top, where the point of the stone is.
        m.add(jewel, FACING, turn(126 + 72 * i), move(HALO, 0, 0.15), scale(0.14), tint=1, glow=0.55, vary=0.25, uv=(JEWEL, type_ / 8))
    return m


SPECIALS = [("malachite", malachite, 3), ("silver", silver, 3), ("star_ruby", star_ruby, 3), ("jade", jade, 3),
            ("red_crystal", red_crystal, 3), ("blood_stone", blood_stone, 2), ("black_opal", black_opal, 2),
            ("dark_emerald", dark_emerald, 2), ("gold", gold, 2), ("pink_diamond", pink_diamond, 2), ("uranium", uranium, 2),
            ("yellow_sapphire", yellow_sapphire, 2), ("tourmaline", tourmaline, 2)]


def models():
    made = []
    for name, make, steps in SPECIALS:
        for step in range(steps):
            model = Model(f"{name}_{step}")
            make(model, step)
            made.append(model)
    return [*made, stone_of_god()]
