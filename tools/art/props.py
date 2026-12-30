"""What stands on and round the board: rocks, sockets, waystones, the portal, the lamp, the frame, and the cave."""

import math

from mathutils import Vector

from kit import GOLD, SILVER, TAU, Model, ball, box, hoop, hull, lathe, limb, move, ring, scale, spire, turn

MAX_TRIANGLES = {"frame": 2500, "lamp": 1200, "portal": 1200, "cliff_0": 700, "cliff_1": 700, "socket_special_1": 1000, "socket_special_2": 1000}
COLUMNS, ROWS = 40, 32
STONE = dict(shade=0.8, vary=0.22)


def boulder(rng, x, y, z, points=16, flat=0.7):
    """A stone with a worn top."""
    made = []
    for i in range(points):
        a, h = TAU * (i * 0.382 + rng.uniform(-0.05, 0.05)), (i + 0.5) / points
        out = math.sqrt(max(0.0, 1 - (h * 1.15 - 0.2) ** 2)) * rng.uniform(0.86, 1.06)
        made.append(Vector((math.cos(a) * out * x, math.sin(a) * out * y, min(h, flat + rng.uniform(0, 0.08)) * z / flat)))
    return hull(made)


def rock(index):
    """Fills one tile. Neighbours touch, so that a row of them reads as a wall."""
    m = Model(f"rock_{index}", 4)
    rng = m.rng
    parts = ([(0, 0, 0.5, 0.47, 0.5)], [(-0.13, 0.05, 0.36, 0.44, 0.52), (0.24, -0.08, 0.25, 0.36, 0.34)],
             [(0.02, 0.14, 0.47, 0.33, 0.48), (-0.12, -0.24, 0.34, 0.24, 0.31), (0.3, -0.24, 0.18, 0.2, 0.22)],
             [(0.1, 0, 0.38, 0.47, 0.44), (-0.28, 0.16, 0.21, 0.3, 0.36), (-0.3, -0.24, 0.18, 0.2, 0.2)])[index]
    for x, y, wide, long, tall in parts:
        m.add(boulder(rng, wide, long, tall, 18 if len(parts) == 1 else 14), move(x, y, 0), **STONE)
    return m


def chunk():
    m = Model("chunk", 2)
    return m.add(hull([Vector(m.rng.uniform(-1, 1) for _ in range(3)).normalized() * m.rng.uniform(0.7, 1) for _ in range(9)]), shade=0.9, vary=0.3)


def socket():
    m = Model("socket")
    # A square foot, as the tile it blocks, a little within its rim.
    m.add(lathe([(0.55, 0), (0.55, 0.05), (0.5, 0.08), (0, 0.08)], 4, 0.5), shade=0.75, vary=0.1)
    m.add(lathe([(0.32, 0.08), (0.27, 0.15), (0.2, 0.16), (0.16, 0.12), (0, 0.12)], 8, 0.5), shade=0.75, vary=0.1)
    m.around(4, limb([(0.34, 0, 0.06), (0.36, 0, 0.15), (0.27, 0, 0.24)], [0.045, 0.036, 0.018], 4), phase=0.5, metal=SILVER, shade=0.8)
    # Light from the stone gathers in the cup.
    m.add(lathe([(0.17, 0.13), (0, 0.14)], 8, 0.5), tint=1, glow=0.7)
    return m


def special_socket(step):
    m = Model(f"socket_special_{step}")
    m.add(lathe([(0.57, 0), (0.57, 0.06), (0.5, 0.1), (0, 0.1)], 4, 0.5), shade=0.6, vary=0.1)
    m.add(lathe([(0.36, 0.1), (0.29, 0.17), (0.2, 0.18), (0.16, 0.14), (0, 0.14)], 12, 0.5), shade=0.6, vary=0.1)
    # A square frame of gold on it.
    m.add(hoop(0.56, 0.05, 0.04, 4), turn(45), move(0, 0, 0.07), metal=GOLD)
    m.add(lathe([(0.18, 0.15), (0, 0.16)], 12, 0.5), tint=1, glow=1.0)
    m.around(4, limb([(0.4, 0, 0.08), (0.41, 0, 0.18), (0.3, 0, 0.28)], [0.05, 0.04, 0.018], 4), phase=0.5, metal=GOLD)
    if step > 0:
        m.around(8, hull([Vector((0, 0.05, 0)), Vector((0, -0.05, 0)), Vector((0.07, 0, 0)), Vector((-0.03, 0, 0.0)), Vector((0.05, 0, 0.16))]), move(0.46, 0, 0.1), metal=GOLD)
        m.add(hoop(0.41, 0.03, 0.03, 24), move(0, 0, 0.145), tint=1, glow=0.9)
    if step > 1:
        m.around(4, lathe([(0.075, 0), (0.05, 0.05), (0.045, 0.34), (0.075, 0.38), (0.0, 0.42)], 6), move(0.5, 0, 0.06), phase=0.0, metal=GOLD)
        m.around(4, hull([Vector((0, 0, 1.6)), Vector((0, 0, -1)), *ring(4, 0.8)]), move(0.5, 0, 0.53), scale(0.075), tint=1, glow=0.8)
    return m


def waystone():
    """A T whose stem ends in a point, from the middle of its bar along +x: 16 cells. Creatures walk over it."""
    m = Model("waystone")

    def outline(grow, z):
        flat = [(-0.42, -1.42), (0.42, -1.42), (0.42, -0.42), (0.95, -0.42), (1.45, 0), (0.95, 0.42), (0.42, 0.42), (0.42, 1.42), (-0.42, 1.42)]
        # Moves each side inwards by `grow`: all of them are square to an axis but the two of the point.
        return [Vector((x - grow * (1 if x > 0 else -1) * (1.3 if x > 1 else 1), y - grow * (0 if y == 0 else 1 if y > 0 else -1), z)) for x, y in flat]

    def band(low, high):
        n = len(low)
        return [*low, *high], [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]

    def plate(points):
        return points, [[0, 1, 2, 6, 7, 8], [2, 3, 4, 5, 6]]
    m.add(band(outline(0, 0), outline(0, 0.05)), shade=0.55)
    m.add(band(outline(0, 0.05), outline(0.05, 0.08)), metal=GOLD)
    m.add(band(outline(0.05, 0.08), outline(0.08, 0.055)), metal=GOLD, shade=0.6)
    m.add(plate(outline(0.08, 0.055)), shade=0.9)
    # Chevrons down the stem show the way.
    for x in (0.62, 0.9):
        chevron = [Vector((x, -0.2, 0.066)), Vector((x + 0.09, -0.2, 0.066)), Vector((x + 0.25, 0, 0.066)), Vector((x + 0.09, 0.2, 0.066)), Vector((x, 0.2, 0.066)), Vector((x + 0.16, 0, 0.066))]
        m.add((chevron, [[0, 1, 2, 5], [5, 2, 3, 4]]), tint=1, glow=1.0)
    for y in (-1.0, 1.0):
        m.add(hull([*ring(4, 0.13, 0.05), *ring(4, 0.08, 0.075)]), move(0, y, 0), tint=1, glow=0.8)
    # The seat of the number.
    m.add(lathe([(0.4, 0.05), (0.4, 0.085), (0.36, 0.1), (0.33, 0.085), (0, 0.085)], 28), metal=GOLD, shade=lambda v: 0.25 if v.xy.length < 0.345 else 1.0)
    return m


def portal():
    """A ring of leaning stones round a hole. The game fills the hole with light."""
    m = Model("portal", 3)
    m.add(hoop(1.12, 0.24, 0.14, 28), move(0, 0, 0.05), shade=0.6, vary=0.2)
    m.add(hoop(0.97, 0.05, 0.08, 28), move(0, 0, 0.1), tint=1, glow=0.8)
    for i in range(7):
        if i == 0:
            continue  # The way out, along +x.
        tall = 0.62 + 0.3 * m.rng.random()
        stone = hull([Vector((x * 0.13, y * 0.2, 0)) for x in (-1, 1) for y in (-1, 1)] + [Vector((x * 0.09, y * 0.13, tall)) for x in (-1, 1) for y in (-1, 1)] + [Vector((-0.12, 0, tall * 1.25))])
        m.add(stone, turn(360 * i / 7), move(1.16, 0, 0), turn(-13, "Y"), **STONE)
        m.add(box(0.03, 0.09, tall * 0.55), turn(360 * i / 7), move(1.16, 0, 0), turn(-13, "Y"), move(-0.125, 0, tall * 0.52), tint=1, glow=1.0)
    return m


def lamp():
    """The light at the end of the route: a brazier that holds the lives. The game adds the flame."""
    m = Model("lamp")
    m.add(lathe([(0.86, 0), (0.86, 0.1), (0.76, 0.16), (0.68, 0.16), (0.64, 0.28), (0.4, 0.34), (0.3, 0.42), (0.27, 0.78), (0.38, 0.88), (0.38, 0.94), (0, 0.94)], 10, 0.5), shade=0.75, vary=0.1)
    m.add(hoop(0.78, 0.05, 0.06, 30), move(0, 0, 0.15), metal=GOLD)
    m.add(hoop(0.39, 0.06, 0.08, 20), move(0, 0, 0.92), metal=GOLD)
    m.add(hoop(0.3, 0.05, 0.06, 20), move(0, 0, 0.6), metal=GOLD)
    m.around(5, limb([(0.36, 0, 0.92), (0.56, 0, 1.16), (0.52, 0, 1.5), (0.26, 0, 1.78)], [0.045, 0.045, 0.036, 0.014], 5), metal=GOLD)
    m.around(5, hull([Vector((0, 0, 1.4)), Vector((0, 0, -1)), *ring(5, 0.8)]), move(0.72, 0, 0.24), scale(0.08), phase=0.5, tint=1, glow=0.7)
    return m


def frame():
    """The rim of the board, with brass at its edge and a pillar at each corner."""
    m = Model("frame", 5)
    x, y = COLUMNS / 2, ROWS / 2

    def border(inner, outer, low, high):
        """A slope all the way round, from `inner` at height `low` to `outer` at height `high`."""
        a = [Vector((sx * (x + inner), sy * (y + inner), low)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        b = [Vector((sx * (x + outer), sy * (y + outer), high)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        return [*a, *b], [[i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4] for i in range(4)]
    m.add(border(0, 0.0, 0.16, 0.0), shade=0.5)
    m.add(border(0.12, 0, 0.2, 0.16), metal=GOLD, shade=0.55)
    m.add(border(0.78, 0.12, 0.2, 0.2), shade=0.5)
    m.add(border(0.9, 0.78, 0.12, 0.2), metal=GOLD, shade=0.5)
    m.add(border(0.9, 0.9, -1.0, 0.12), shade=0.42)
    m.add(border(1.5, 0.9, -1.5, -1.0), shade=0.35)
    m.add(border(0.9, 1.5, -5.0, -1.5), shade=0.22)
    for sx in (-1, 1):
        for sy in (-1, 1):
            place = move(sx * (x + 0.45), sy * (y + 0.45), 0)
            m.add(lathe([(0.72, -1.2), (0.72, 0.22), (0.6, 0.34), (0.44, 0.38), (0.4, 0.74), (0.52, 0.86), (0.0, 0.92)], 8, 0.5), place, shade=0.6, vary=0.08)
            m.add(hoop(0.46, 0.06, 0.07, 16), place, move(0, 0, 0.42), metal=GOLD)
            m.add(hull([Vector((0, 0, 1.5)), Vector((0, 0, -0.6)), *ring(6, 0.8, 0.2)]), place, move(0, 0, 1.12), scale(0.34), tint=1, glow=0.7)
    # Studs along the rim, one every four tiles.
    stud = hull([*ring(4, 0.17, 0.2), *ring(4, 0.1, 0.27)])
    for i in range(1, 10):
        for side in (-1, 1):
            m.add(stud, move(-x + 4 * i, side * (y + 0.45), 0), metal=GOLD)
    for i in range(1, 8):
        for side in (-1, 1):
            m.add(stud, move(side * (x + 0.45), -y + 4 * i, 0), metal=GOLD)
    return m


def outcrop(index):
    """A cluster of crystals growing from rock, for the cave round the board."""
    m = Model(f"outcrop_{index}", 6)
    rng = m.rng
    m.add(boulder(rng, 1.1, 0.95, 0.7, 20), **STONE)
    for i in range((6, 9, 5)[index]):
        angle, out = 360 * (i * 0.382), 0.75 * math.sqrt(i / 9)
        tall = rng.uniform(0.9, 1.5) * (1.7 - out) * (1.2 if index == 2 else 1)
        m.add(spire(0.1 + 0.13 * rng.random(), tall, 6, lean=rng.uniform(-0.4, 0.4)), turn(angle), move(out, 0, 0.3), turn(rng.uniform(5, 15) + 32 * out, "Y"),
              tint=1, glow=0.12, vary=0.45, shade=lambda v, tall=tall: 0.35 + 0.65 * max(0.0, v.z / tall))
    return m


def cliff(index):
    """Broken rock for the cave floor."""
    m = Model(f"cliff_{index}", 8)
    rng = m.rng
    for i in range(6):
        angle, out = 360 * i * 0.382, 1.5 * math.sqrt(i / 6)
        m.add(boulder(rng, rng.uniform(0.7, 1.3), rng.uniform(0.7, 1.2), rng.uniform(0.8, 2.1) * (1.4 - out * 0.45), 16, 0.85), turn(angle), move(out, 0, 0), **STONE)
    return m


def models():
    return [*(rock(i) for i in range(4)), chunk(), socket(), *(special_socket(i) for i in range(3)), waystone(), portal(), lamp(), frame(),
            *(outcrop(i) for i in range(3)), cliff(0), cliff(1)]
