"""Builds every model of the look Jeweller to build/art/jeweller: `mise run art:jeweller`, or a few of the groups at the end of
this file with `-- settings creatures`. For each group a .json that lists its models and a gzipped .pack with their vertices, and
cuts.json with the facet planes of the stones. A model whose name ends in ~ is the simple one for when it is small."""
import gzip
import json
import math
import os
import random
import shutil
import struct
import sys
import time

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(__file__))
import bpy  # noqa: E402
from mathutils import Matrix, Vector, noise  # noqa: E402
import cuts  # noqa: E402
import kit  # noqa: E402
from kit import *  # noqa: E402,F403

OUT = os.path.join(os.path.dirname(__file__), '..', '..', '..', 'build', 'art', 'jeweller')
only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)

models = {}
def model(name, **kw):
    if kit.coarse():
        name += '~'
    m = Model(name, **kw)
    models[name] = m
    return m


# ---- Settings -----------------------------------------------------------------------------------------------------
SIZE = [0.54, 0.60, 0.66, 0.74, 0.84, 0.90]
SEAT = [0.30, 0.33, 0.37, 0.42, 0.47, 0.54]
TYPES = ['marquise', 'pear', 'round', 'emerald', 'cabochon', 'cushion', 'asscher', 'princess']
# Where claws hold each outline, in degrees; pairs of claws stand at corners.
CLAWS = {
    'marquise': [90, 270, 35, 145, 215, 325], 'pear': [270, 20, 160, 65, 115, 215, 325], 'round': [45, 135, 225, 315, 0, 90, 180, 270],
    'emerald': [54, 126, 234, 306], 'cabochon': [], 'cushion': [45, 135, 225, 315], 'asscher': [45, 135, 225, 315], 'princess': [45, 135, 225, 315],
    'oval': [40, 140, 220, 320, 90, 270], 'trillion': [30, 150, 270], 'hexagon': [30, 90, 150, 210, 270, 330],
}


def shape_of(cut):
    return cuts.CUTS[cut][0] if cut in cuts.CUTS else cuts.DOMES[cut][0]


def outline(cut, n=64):
    s = shape_of(cut)
    return [cuts.point(s, (i + 0.5) * TAU / n)[:2] for i in range(n)]


def grow(line, by):
    """Moved outwards by a distance."""
    out = []
    for i, (x, y) in enumerate(line):
        a, b = line[i - 1], line[(i + 1) % len(line)]
        t = Vector((b[0] - a[0], b[1] - a[1])).normalized()
        out.append((x + t.y * by, y - t.x * by))
    return out


def even(line, count):
    """Points at equal steps along a closed line."""
    pts = [Vector(p) for p in line]
    seg = [(pts[(i + 1) % len(pts)] - pts[i]).length for i in range(len(pts))]
    total, out = sum(seg), []
    i, gone = 0, 0.0
    for k in range(count):
        want = total * k / count
        while gone + seg[i] < want:
            gone += seg[i]
            i += 1
        out.append(tuple(pts[i].lerp(pts[(i + 1) % len(pts)], (want - gone) / seg[i])))
    return out


def plate(m, metal, trim=None, size=0.94, corner=0.13):
    """The square socket under each tower, let into the board."""
    h, c = size / 2, corner
    line = [(h - c, -h), (h, -h + c), (h, h - c), (h - c, h), (-h + c, h), (-h, h - c), (-h, -h + c), (-h + c, -h)]
    m.add(prism(line, 0, 0.045), metal, bevel=0.012)
    # A field of enamel in the colour of the gem: what tells its type from far away.
    m.add(prism([(x * 0.88, y * 0.88) for x, y in line], 0.04, 0.0475), ENAMEL)
    if trim is not None:
        inner = [(x * 0.9, y * 0.9) for x, y in line]
        m.add(tube([(x, y, 0.046) for x, y in inner], 0.008, 6, closed=True), trim)
    for sx in (-1, 1):
        for sy in (-1, 1):
            at = move(sx * (h - 0.095), sy * (h - 0.095), 0.045)
            m.add(lathe([(0.034, 0), (0.034, 0.008), (0.026, 0.016), (0, 0.018)], 14), BLUED, at)
            m.add(box(0.05, 0.009, 0.006), JET, at, turn(35 * sx + 20 * sy), move(z=0.017))


def base(tier):
    m = model(f'base{tier}')
    seat = SEAT[tier]
    if tier == 0:
        plate(m, STEEL)
        m.add(lathe([(0.25, 0.04), (0.25, 0.07), (0.2, 0.09), (0.09, 0.1), (0.07, 0.13), (0, 0.13)], 32), STEEL, bevel=0.006)
        return
    if tier == 1:
        plate(m, STEEL, COPPER)
        m.add(lathe([(0.29, 0.04), (0.3, 0.06), (0.28, 0.08), (0.22, 0.085), (0.2, 0.11), (0.1, 0.12), (0.09, 0.15), (0, 0.15)], 40), COPPER, bevel=0.005)
        return
    metal, trim = {2: (STEEL, SILVER), 3: (STEEL, SILVER), 4: (STEEL, GOLD), 5: (JET, GOLD)}[tier]
    plate(m, metal, trim)
    r = {2: 0.30, 3: 0.34, 4: 0.37, 5: 0.40}[tier]
    # A turned foot with a knurled rim.
    m.add(lathe([(r, 0.04), (r + 0.01, 0.055), (r, 0.07), (r - 0.03, 0.08), (r - 0.05, 0.1), (r - 0.09, 0.105), (0.11, 0.115), (0.08, 0.15), (0.075, seat - 0.2), (0.1, seat - 0.17), (0, seat - 0.17)], 56), trim)
    knurl = 40 if tier < 4 else 56
    m.around(knurl, box(0.012, 0.014, 0.022), trim, move(x=r + 0.004, z=0.055))
    if tier >= 3:
        # A ring gear that turns under the stone, driven by a pinion.
        spin = m.part(SPIN, (0, 0, 0), amp=0.35)
        m.add(gear(28 if tier == 3 else 36, r - 0.05, 0.022, 0.4, 0.1, spokes=5), BRASS if tier == 3 else GOLD, move(z=0.125), bevel=0.003, segs=1, part=spin)
        small = m.part(SPIN, (r + 0.0, 0.0, 0), amp=-1.4)
        for x, y in ((r, 0),):
            m.add(gear(9, 0.085, 0.03, 0.3, 0.2), BRASS, move(x, y, 0.125), bevel=0.003, segs=1, part=small)
            m.add(lathe([(0.018, 0.05), (0.018, 0.15), (0, 0.155)], 10), JEWEL, move(x, y))
    if tier >= 4:
        for i in range(4):
            a = 45 + i * 90
            m.add(ball(0.045, 14, 8), trim, turn(a), move(x=0.55, z=0.07))
            m.add(tube(curve([(0.53, 0, 0.07), (0.45, 0, 0.12), (0.36, 0, 0.1)]), 0.016, 7), trim, turn(a))
    if tier >= 3:
        # The fork that carries the stone turns towards the target.
        yoke = m.part(TURN, (0, 0, 0))
        w = SIZE[tier] * 0.5 + (0.1 if tier < 5 else 0.12)
        arm = curve([(0.05, 0, seat - 0.2), (w * 0.6, 0, seat - 0.21), (w * 0.95, 0, seat - 0.12), (w, 0, seat)], 6)
        for s in (0, 180):
            m.add(tube(arm, [0.034 - 0.014 * i / len(arm) for i in range(len(arm))], 8, flat=0.7), trim, turn(s), part=yoke)
            m.add(lathe([(0.032, -0.025), (0.036, 0), (0.032, 0.025), (0.018, 0.034), (0, 0.036)], 14), trim, turn(s), move(w, 0, seat), turn(90, 'Y'), part=yoke)


def claw(m, x, y, out, metal, size, thick=0.026, low=-0.3, reach=0.13):
    """From the lower ring up past the girdle and over the edge of the crown."""
    o = Vector((out[0], out[1])).normalized()
    p = lambda k, u, z: (x * k + o.x * u, y * k + o.y * u, z)
    line = curve([p(0.52, 0, low * size), p(0.86, 0.008, low * size * 0.45), p(1, thick * 0.55, -0.01), p(1, thick * 0.35, 0.055 * size), p(1, -reach * size * 0.55, 0.115 * size)], 5)
    radii = [thick * (0.75 + 0.25 * min(1, i / 8)) for i in range(len(line))]
    m.add(tube(line, radii, 6), metal)
    m.add(ball(thick * 1.12, 8, 6), metal, Matrix.Translation(line[-1]))


def holder(name, cut, tier, size, metals, halo=0, claws=True):
    """What grips the stone. Its middle is the middle of the stone."""
    m = model(name, ground=False, reach=0.3)
    metal, trim = metals
    line = [(x * size, y * size) for x, y in outline(cut)]
    dome = cut in cuts.DOMES
    thick = [0.02, 0.02, 0.022, 0.024, 0.026, 0.026][tier]
    # Lower ring and stem.
    m.add(sweep([(x * 0.5, y * 0.5) for x, y in line], [(-0.018, -0.02), (0.018, -0.02), (0.018, 0.02), (-0.018, 0.02)], z=-0.3 * size), metal, bevel=0.006)
    m.add(lathe([(0.045, -0.36 * size), (0.03, -0.3 * size - 0.02), (0.05, -0.3 * size + 0.01), (0, -0.3 * size + 0.01)], 16), metal)
    m.around(4, box(0.55 * size * 0.5, 0.022, 0.02), metal, turn(45), move(x=0.13 * size, z=-0.3 * size))
    if dome:
        rim = grow(line, 0.004)
        wall = [(0.0, -0.12 * size), (0.03, -0.12 * size), (0.03, 0.02), (0.012, 0.055 * size + 0.012), (-0.018, 0.05 * size + 0.012), (-0.004, 0.0)]
        m.add(sweep(rim, wall), metal, bevel=0.003, segs=1, smooth=50)
        for i in range(8):
            x, y = line[i * 8]
            m.add(tube([(x * 0.5, y * 0.5, -0.3 * size), (x * 0.9, y * 0.9, -0.2 * size), (x * 1.02, y * 1.02, -0.09 * size)], 0.016, 6), metal)
    else:
        # The gallery: an open rail below the girdle.
        m.add(tube([(x * 0.93, y * 0.93, -0.1 * size) for x, y in line], 0.014, 6, closed=True), metal)
        if claws:
            for a in CLAWS[cut][:4 if tier == 2 and cut != 'marquise' else None]:
                x, y, _ = cuts.point(shape_of(cut), math.radians(a), size)
                t = cuts.tangent(shape_of(cut), math.radians(a))
                out = (x, y) if cut in ('marquise', 'pear', 'princess') else (t[1], -t[0])
                claw(m, x, y, out, metal, size, thick)
    if tier >= 3:
        # A collar with a string of beads (milgrain) at its edge.
        gap, wide = 0.03, [0, 0, 0, 0.045, 0.062, 0.05][tier]
        rim = grow(line, gap)
        z = -0.055 * size
        m.add(sweep(rim, [(0, -0.018), (wide, -0.018), (wide, 0.008), (wide * 0.7, 0.018), (wide * 0.25, 0.018), (0, 0.006)], z=z), trim, bevel=0.003, segs=1, smooth=45)
        edge = grow(line, gap + wide)
        length = sum(math.dist(edge[i - 1], edge[i]) for i in range(len(edge)))
        for x, y in even(edge, int(length / 0.042)):
            m.add(ball(0.0155, 5, 4), trim, move(x, y, z + 0.008))
        if tier >= 4:
            # Engraved: a second rail and a leaf between each two claws.
            m.add(tube([(x, y, z + 0.02) for x, y in grow(line, gap + wide * 0.5)], 0.007, 5, closed=True), metal)
        for s in (-1, 1):
            x = max(p[0] for p in line) + gap + wide
            end = SIZE[tier] * 0.5 + (0.1 if tier < 5 else 0.12)
            m.add(tube([(s * (x - 0.01), 0, z), (s * end, 0, 0)], 0.017, 8), trim)
    if tier == 4:
        for x, y in even(grow(line, 0.13), 12):
            m.add(ball(0.024, 9, 6), metal, move(x, y, -0.05 * size))
            m.add(tube([(x * 0.86, y * 0.86, -0.08 * size), (x, y, -0.05 * size)], 0.012, 6), metal)
    if halo:
        path = even(grow(line, 0.135), halo)
        for i, (x, y) in enumerate(path):
            o = Vector((x, y)).normalized()
            tilt = 0.28
            m.stones.append(dict(at=[round(x, 4), 0.0, round(-y, 4)], size=0.125, tilt=[round(o.x * tilt, 3), round(-o.y * tilt, 3)]))
            m.add(lathe([(0.04, -0.06), (0.066, -0.02), (0.072, 0.008), (0.06, 0.012), (0.055, -0.01)], 16), trim, move(x, y, -0.005))
        m.add(sweep(grow(line, 0.085), [(-0.012, -0.055), (0.1, -0.055), (0.1, -0.035), (-0.012, -0.035)]), metal, bevel=0.004)
        for i, (x, y) in enumerate(even(grow(line, 0.2), halo * 2)):
            o = Vector((x, y)).normalized()
            long = 0.1 if i % 2 else 0.05
            a = math.degrees(math.atan2(o.y, o.x))
            m.add(tube(curve([(0, 0, -0.05), (long * 0.5, 0, -0.03), (long, 0, 0.02)], 4), [0.02, 0.02, 0.018, 0.016, 0.014, 0.012, 0.01, 0.009, 0.008], 6), trim, move(x, y), turn(a))
            m.add(ball(0.02 if i % 2 else 0.013, 9, 6), trim, move(x + o.x * long, y + o.y * long), move(z=0.025 if i % 2 else -0.0), )
    return m


def settings():
    for t in range(6):
        base(t)
    # Rough: three claws of black iron.
    m = model('holder0', ground=False)
    m.add(lathe([(0.05, -0.16), (0.09, -0.12), (0.06, -0.1), (0, -0.1)], 20), STEEL)
    for i in range(3):
        a = 30 + i * 120
        line = curve([(0.04, 0, -0.12), (0.13, 0, -0.12), (0.175, 0, -0.04), (0.15, 0, 0.04), (0.105, 0, 0.06)], 5)
        m.add(tube(line, [0.024 - 0.012 * k / len(line) for k in range(len(line))], 7, flat=0.7), STEEL, scale(1.3), turn(a))
        m.add(lathe([(0.016, 0), (0.016, 0.03), (0, 0.034)], 8), BLUED, scale(1.3), turn(a), move(x=0.15, z=-0.12), turn(90, 'Y'))
    # Tumbled: a rubbed-over cup.
    m = model('holder1', ground=False)
    line = [(x * 0.6, y * 0.6) for x, y in outline('pebble')]
    m.add(sweep(line, [(-0.012, -0.1), (0.018, -0.1), (0.024, -0.02), (0.006, 0.026), (-0.012, 0.022), (-0.002, -0.02)]), COPPER, bevel=0.003, segs=1, smooth=50)
    m.add(lathe([(0.05, -0.17), (0.12, -0.11), (0.17, -0.095), (0, -0.09)], 28), COPPER)
    for i in range(4):
        x, y, _ = cuts.point(cuts.oval, math.radians(45 + 90 * i), 0.574)
        m.add(tube(curve([(x * 1.06, y * 1.1, -0.06), (x * 1.08, y * 1.14, 0.02), (x * 0.86, y * 0.88, 0.085)], 5), 0.018, 7), COPPER)
        m.add(ball(0.02, 8, 6), COPPER, move(x * 0.86, y * 0.88, 0.085))
    for t, cut in enumerate(TYPES):
        warm = t in (3, 5, 7)
        holder(f'holder2-{t}', cut, 2, SIZE[2], (SILVER, SILVER))
        holder(f'holder3-{t}', cut, 3, SIZE[3], (SILVER, SILVER if not warm else BRASS))
        holder(f'holder4-{t}', cut, 4, SIZE[4], (GOLD, GOLD))
        holder(f'holder5-{t}', cut, 5, SIZE[5] * 0.86, (GOLD, GOLD), halo=12)


# ---- Specials: a mount of its own for each family -----------------------------------------------------------------
def special_base():
    m = model('baseS')
    plate(m, JET, ROSE)
    m.add(lathe([(0.44, 0.04), (0.45, 0.06), (0.43, 0.08), (0.36, 0.09), (0.34, 0.12), (0.2, 0.13), (0.12, 0.16), (0.1, 0.3), (0.14, 0.33), (0, 0.33)], 64), ROSE)
    spin = m.part(SPIN, (0, 0, 0), amp=0.25)
    m.add(gear(44, 0.40, 0.02, 0.4, 0.07, spokes=6), GOLD, move(z=0.14), bevel=0.003, segs=1, part=spin)
    for i in range(4):
        a = 45 + 90 * i
        m.add(tube(curve([(0.62, 0, 0.06), (0.6, 0, 0.16), (0.48, 0, 0.2), (0.4, 0, 0.12), (0.45, 0, 0.09)]), [0.02 + 0.012 * math.sin(k / 32 * math.pi) for k in range(33)], 8), ROSE, turn(a))
        m.add(ball(0.05, 14, 9), GOLD, turn(a), move(0.62, 0, 0.06))
    m = model('baseG', reach=0.6)
    plate(m, JET, GOLD, 1.0)
    m.add(lathe([(0.47, 0.04), (0.48, 0.07), (0.45, 0.1), (0.4, 0.11), (0.38, 0.16), (0.22, 0.18), (0.12, 0.25), (0.09, 0.42), (0.15, 0.46), (0.08, 0.5), (0, 0.5)], 72), GOLD)
    for i in range(12):
        m.add(ball(0.03, 10, 7), GOLD, turn(i * 30), move(0.43, 0, 0.11))
    spin = m.part(SPIN, (0, 0, 0), amp=0.3)
    m.add(gear(48, 0.36, 0.02, 0.3, 0.07, spokes=8), ROSE, move(z=0.2), bevel=0.003, segs=1, part=spin)


def ranks():
    """What an upgraded special has round its foot: stones at the corners, then a gold rail with a stone on each side as well."""
    for rank in (1, 2):
        m = model(f'rank{rank}')
        spots = [(s * 0.41, t * 0.41) for s in (-1, 1) for t in (-1, 1)]
        if rank == 2:
            spots += [(0.52, 0), (-0.52, 0), (0, 0.52), (0, -0.52)]
            loop = [(0.41, 0.41), (0, 0.52), (-0.41, 0.41), (-0.52, 0), (-0.41, -0.41), (0, -0.52), (0.41, -0.41), (0.52, 0)]
            m.add(tube([(x, y, 0.1) for x, y in loop], 0.02, 8, closed=True), GOLD)
        for x, y in spots:
            m.add(lathe([(0.05, 0.03), (0.06, 0.06), (0.05, 0.1), (0.085, 0.15), (0.092, 0.175), (0.078, 0.18), (0.07, 0.15)], 16), GOLD, move(x, y))
            m.stones.append(dict(at=[x, 0.172, -y], size=0.155 if rank == 2 else 0.17, tilt=[0, 0]))


def rays(m, count, r0, r1, wide, metal, z=-0.04, alt=0.7, part=0):
    """A glory: blades that stand out from the middle."""
    for i in range(count):
        long = r1 if i % 2 == 0 else r0 + (r1 - r0) * alt
        w = wide if i % 2 == 0 else wide * 0.7
        blade = [Vector(p) for p in ((r0, -w, z), (r0, w, z), (long, 0, z + 0.02), (r0, 0, z + 0.045))]
        m.add((blade, [[0, 1, 2], [0, 3, 1], [1, 3, 2], [2, 3, 0]]), metal, turn(i * 360 / count), bevel=0.004, segs=1, smooth=20, part=part)


def specials():
    special_base()
    ranks()
    # Malachite, Jade, Black Opal, Blood Stone: a domed stone in a scalloped bezel.
    for name, cut, metal, trim in (('dome', 'dome', GOLD, GOLD), ('jade', 'dome', SILVER, GOLD), ('noir', 'cabochon', SILVER, SILVER), ('blood', 'cabochon', STEEL, GOLD)):
        m = holder(f'S-{name}', cut, 3, 0.8, (metal, trim))
        line = [(x * 0.8, y * 0.8) for x, y in outline(cut)]
        count = 16
        for i, (x, y) in enumerate(even(grow(line, 0.12), count)):
            a = math.degrees(math.atan2(y, x))
            if name == 'noir':
                m.stones.append(dict(at=[round(x, 4), -0.01, round(-y, 4)], size=0.11, tilt=[0, 0]))
                m.add(lathe([(0.04, -0.07), (0.058, -0.03), (0.063, 0.0), (0.05, 0.0)], 14), metal, move(x, y, -0.01))
            elif name == 'jade':
                m.add(tube(curve([(0, -0.03, 0), (0.06, -0.035, 0.0), (0.085, 0, 0.01), (0.06, 0.035, 0.0), (0, 0.03, 0)], 4), 0.011, 6), trim, move(x, y, -0.04), turn(a))
            else:
                m.add(ball(0.045, 12, 8, 0.6), trim, move(x, y, -0.05))
                m.add(ball(0.02, 9, 6), metal, move(x * 1.13, y * 1.13, -0.04))
        m.add(sweep(grow(line, 0.075), [(0, -0.075), (0.075, -0.075), (0.075, -0.055), (0, -0.055)]), metal, bevel=0.003, segs=1)
    # Star stones: the dome before a star of blades.
    m = holder('S-star', 'dome', 3, 0.72, (GOLD, GOLD))
    rays(m, 12, 0.43, 0.68, 0.075, GOLD)
    # Silver: a cage of polished arms round a white stone.
    m = holder('S-silver', 'round', 3, 0.62, (SILVER, SILVER))
    rays(m, 16, 0.38, 0.6, 0.05, SILVER, alt=0.8)
    for i in range(8):
        m.add(ball(0.028, 10, 7), SILVER, turn(i * 45), move(0.62, 0, -0.02))
    # Red Crystal: whole crystals in a cup.
    m = model('S-spires', ground=False)
    m.add(lathe([(0.06, -0.24), (0.1, -0.2), (0.24, -0.12), (0.34, 0.0), (0.36, 0.02), (0.33, 0.03), (0.22, -0.08), (0, -0.12)], 48), ROSE)
    for i in range(10):
        m.add(tube(curve([(0.33, 0, 0.0), (0.42, 0, 0.0), (0.45, 0, 0.09), (0.4, 0, 0.13)], 4), [0.02, 0.02, 0.019, 0.018, 0.017, 0.016, 0.015, 0.013, 0.012, 0.01, 0.01, 0.009, 0.008], 6), GOLD, turn(i * 36))
    # Cut stones in a ring of small ones.
    for name, cut, size, metal, count in (('heart', 'cushion', 0.8, ROSE, 14), ('sun', 'oval', 0.82, GOLD, 14), ('para', 'trillion', 0.86, SILVER, 12), ('step', 'emerald', 0.84, STEEL, 14)):
        holder(f'S-{name}', cut, 5, size, (metal, metal if metal != STEEL else GOLD), halo=count)
    # Gold: a stepped pyramid of metal with an eye of glass.
    m = model('S-gold', ground=False, reach=0.4)
    for i in range(4):
        h = 0.42 - i * 0.09
        m.add(prism([(h, -h), (h, h), (-h, h), (-h, -h)], -0.14 + i * 0.07, -0.07 + i * 0.07), GOLD, bevel=0.012)
        for s in range(4):
            for k in range(-2 + i // 2, 3 - i // 2):
                m.add(ball(0.013, 7, 5), GOLD, turn(s * 90), move(h + 0.0, k * h * 0.36, -0.1 + i * 0.07))
    rays(m, 4, 0.5, 0.62, 0.05, GOLD, z=-0.12)
    # Uranium: a hexagonal cell held by arms of steel.
    m = model('S-core', ground=False)
    for z in (-0.16, 0.16):
        m.add(sweep([cuts.point(cuts.CUTS['hexagon'][0], i * TAU / 48, 0.86)[:2] for i in range(48)], [(-0.02, -0.02), (0.03, -0.02), (0.03, 0.02), (-0.02, 0.02)], z=z), STEEL, bevel=0.006)
    for i in range(6):
        m.add(tube([(0.44, 0, -0.17), (0.46, 0, 0), (0.44, 0, 0.17)], 0.022, 8), BRASS, turn(30 + i * 60))
        m.add(ball(0.035, 10, 7), BRASS, turn(30 + i * 60), move(0.44, 0, 0.19))
    m.add(gear(24, 0.3, 0.02, 0.4, 0.1), BRASS, move(z=-0.2), bevel=0.003, segs=1)
    # Stone of God: a monstrance of gold rays with two haloes of stones.
    m = holder('S-god', 'round', 5, 0.86, (GOLD, GOLD), halo=16)
    rays(m, 32, 0.7, 1.08, 0.05, GOLD, z=-0.09, alt=0.66)
    # A second glory of rose gold turns behind the first.
    spin = m.part(SPIN, (0, 0, 0), amp=-0.16)
    rays(m, 24, 0.5, 1.2, 0.075, ROSE, z=-0.15, alt=0.8, part=spin)
    # A gem of each of the eight types stands at the end of a ray.
    for i in range(8):
        a = math.radians(i * 45 + 22.5)
        x, y = 1.0 * math.cos(a), 1.0 * math.sin(a)
        m.stones.append(dict(at=[round(x, 4), 0.03, round(-y, 4)], size=0.23, tilt=[round(math.cos(a) * 0.3, 3), round(-math.sin(a) * 0.3, 3)], tint=i))
        m.add(lathe([(0.05, -0.1), (0.1, -0.05), (0.128, 0.03), (0.11, 0.035), (0.1, 0.0)], 18), GOLD, move(x, y, 0.0))
    for i in range(16):
        m.add(ball(0.022, 9, 6), GOLD, turn(i * 22.5), move(1.08, 0, -0.065))


# ---- Creatures ----------------------------------------------------------------------------------------------------
def leg(m, side, hip, knee, ankle, toe, phase, thick, metal=STEEL):
    """Thigh, shin and foot on three joints. The whole leg swings, the thigh lifts, the shin stretches."""
    f = lambda p: Vector((p[0] * side, p[1], p[2]))
    h, k, a, t = f(hip), f(knee), f(ankle), f(toe)
    out = (k - h).normalized()
    flat = Vector((out.y, -out.x, 0)).normalized()
    swing = m.part(SWING, h, (0, 0, 1), phase, 0.34 * side)
    lift = m.part(LIFT, h, flat, phase, 0.3, swing)
    shin = m.part(KNEE, k, flat, phase, 0.3, lift)
    m.add(ball(thick * 1.5, 12, 8), BRASS, Matrix.Translation(h), part=swing)
    mid = h.lerp(k, 0.5) + Vector((0, 0, thick * 0.5))
    m.add(tube(curve([h, mid, k], 4), [thick * v for v in (0.7, 1.05, 1.25, 1.3, 1.2, 1.05, 0.9, 0.8, 0.75)], 8), metal, part=lift)
    axle = Matrix.Translation(k) @ flat.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    m.add(lathe([(thick * 0.95, -thick * 0.95), (thick * 1.1, -thick * 0.7), (thick * 1.1, thick * 0.7), (thick * 0.95, thick * 0.95), (0, thick)], 14), BRASS, axle, part=lift)
    m.add(tube([k, k.lerp(a, 0.3), a], [thick * 0.6, thick * 0.85, thick * 0.5], 8), metal, part=shin)
    for i in range(3):
        p = k.lerp(a, 0.35 + 0.2 * i)
        m.add(tube([p, p + Vector((side * thick * 0.9, 0, -thick * 1.2))], [thick * 0.25, thick * 0.03], 5), metal, part=shin)
    m.add(ball(thick * 0.62, 10, 7), BRASS, Matrix.Translation(a), part=shin)
    m.add(tube(curve([a, a.lerp(t, 0.5) + Vector((0, 0, thick * 0.3)), t], 3), [thick * v for v in (0.42, 0.4, 0.38, 0.33, 0.3, 0.26, 0.2)], 6), metal, part=shin)


def rail(m, at, mat, r, us, vs, k=1.0, part=0, sides=6, place=Matrix.Identity(4)):
    """A wire laid on the surface of a shell."""
    m.add(tube([at(u, v, k) for u, v in zip(us, vs)], r, sides), mat, place, part=part)


def lin(a, b, n): return [a + (b - a) * i / (n - 1) for i in range(n)]


def beetle(name, long, wide, high, legs, horn=None, plates=1.0, wires=3, thick=0.032, key=False, head=1.0, reach=1.0):
    """Clockwork beetle facing -y: enamel wing cases with brass wires between the cells, collar, head, six legs."""
    m = model(name, reach=0.35)
    y0 = long * 0.19                      # the middle of the wing cases
    zc = high * 0.62
    body = move(0, y0, zc)
    a, b, c = wide * 0.5, long * 0.40, high * 0.52
    # Chassis and belly.
    m.add(ball(1, 28, 14), STEEL, move(0, y0 * 0.6, zc - high * 0.05), scale(a * 0.9, long * 0.4, high * 0.33))
    for i in range(5):
        y = y0 - b * 0.7 + i * b * 0.36
        m.add(tube([(math.cos(t) * a * 0.97 * math.sqrt(max(0.1, 1 - ((y - y0) / b * 0.92) ** 2)), y, zc - high * 0.02 + math.sin(t) * high * 0.33) for t in lin(math.pi, TAU, 14)], 0.014, 6), BRASS)
    # Wing cases.
    for s in (-1, 1):
        lo, hi = (2.5, 100) if s > 0 else (-100, -2.5)
        shape, at = shell(a, b, c, lo, hi, 14, 138, 0.028, 16, 18, 0.8)
        m.add(shape, ENAMEL, body, bevel=0.006, segs=2, smooth=50)
        lo, hi = 3.5, 98
        vs = lin(15, 137, 26)
        for u, r in ((lo, 0.014), (hi, 0.016)):
            rail(m, at, BRASS, r, [u * s] * 26, vs, 1.005, place=body)
        rail(m, at, BRASS, 0.017, [x * s for x in lin(lo, hi, 18)], [137.5] * 18, 1.005, place=body)
        rail(m, at, BRASS, 0.014, [x * s for x in lin(lo, hi, 18)], [15] * 18, 1.005, place=body)
        for i in range(wires):
            u = lo + (hi - lo) * (i + 1) / (wires + 1)
            rail(m, at, BRASS, 0.0065, [u * s] * 22, lin(22, 131, 22), 1.004, place=body, sides=5)
        # Rivets along the front edge.
        for i in range(4):
            m.add(ball(0.014, 8, 6), GOLD, body, Matrix.Translation(at(s * (14 + i * 23), 131, 1.0)))
    # Collar: brass, with a shield of enamel.
    front = move(0, y0 - b * 0.93, zc - high * 0.04)
    ca, cb, cc = a * 0.8, long * 0.2, c * 0.78
    shape, at = shell(ca, cb, cc, -104, 104, 22, 152, 0.026, 28, 12, 0.62)
    m.add(shape, BRASS, front, bevel=0.006, smooth=50)
    shape, _ = shell(ca * 1.035, cb * 1.02, cc * 1.05, -46, 46, 40, 138, 0.02, 16, 10, 0.62)
    m.add(shape, ENAMEL, front, bevel=0.005, smooth=50)
    for v, r in ((23, 0.018), (151, 0.015)):
        rail(m, at, GOLD, r, lin(-103, 103, 36), [v] * 36, 1.01, place=front)
    for s in (-1, 1):
        rail(m, at, GOLD, 0.009, [47 * s] * 14, lin(39, 139, 14), 1.045, place=front, sides=6)
        for i in range(3):
            m.add(ball(0.012, 8, 6), GOLD, front, Matrix.Translation(at(s * 72, 55 + i * 28, 1.0)))
    for v in (39, 139):
        rail(m, at, GOLD, 0.009, lin(-47, 47, 16), [v] * 16, 1.045, place=front, sides=6)
    # Head, eyes, feelers, jaws.
    hy, hr = y0 - b * 0.93 - long * 0.2, wide * 0.2 * head
    m.add(ball(1, 22, 12), BRASS, move(0, hy, zc - high * 0.1), scale(hr * 1.15, hr, hr * 0.8))
    m.add(tube(curve([(-hr * 1.05, hy + 0.01, zc), (0, hy - hr * 0.1, zc + hr * 0.62), (hr * 1.05, hy + 0.01, zc)], 6), 0.012, 6), GOLD)
    for s in (-1, 1):
        m.add(ball(hr * 0.36, 14, 9), JEWEL, move(s * hr * 0.92, hy - hr * 0.3, zc + hr * 0.18))
        m.add(lathe([(hr * 0.4, -0.01), (hr * 0.42, 0.012), (hr * 0.34, 0.02)], 14), BRASS, move(s * hr * 0.86, hy - hr * 0.26, zc + hr * 0.15), turn(s * 65, 'Y'))
        wag = m.part(WAG, (s * hr * 0.6, hy - hr * 0.5, zc), (0, 0, 1), 0.25 * s, 0.16 * s)
        feel = curve([(s * hr * 0.55, hy - hr * 0.6, zc), (s * hr * 1.5, hy - hr * 1.7, zc + hr * 0.7), (s * hr * 2.6, hy - hr * 1.9, zc + hr * 0.5)], 5)
        m.add(tube(feel, [0.011 - 0.006 * i / len(feel) for i in range(len(feel))], 5), BRASS, part=wag)
        m.add(ball(0.02, 8, 6), GOLD, Matrix.Translation(feel[-1]), part=wag)
        jaw = m.part(WAG, (s * hr * 0.4, hy - hr * 0.7, zc - hr * 0.4), (0, 0, 1), 0.0, 0.22 * s)
        big = 1.6 if horn == 'stag' else 0.8
        tip = curve([(s * hr * 0.35, hy - hr * 0.6, zc - hr * 0.35), (s * hr * (0.6 + big * 0.5), hy - hr * (0.9 + big * 0.5), zc - hr * 0.35 + 0.03 * big), (s * hr * (0.3 + big * 0.2), hy - hr * (1 + big), zc - hr * 0.3 + 0.05 * big)], 6)
        m.add(tube(tip, [hr * 0.2 * (1 - 0.8 * i / len(tip)) for i in range(len(tip))], 8), STEEL if horn != 'stag' else BRASS, part=jaw)
        if horn == 'stag':
            p = tip[7]
            m.add(tube([p, p + Vector((-s * hr * 0.35, -hr * 0.25, 0.01))], [hr * 0.1, hr * 0.02], 6), BRASS, part=jaw)
    if horn == 'rhino':
        big = curve([(0, hy - hr * 0.4, zc + hr * 0.3), (0, hy - hr * 1.5, zc + hr * 0.7), (0, hy - hr * 2.0, zc + hr * 1.7), (0, hy - hr * 1.7, zc + hr * 2.6)], 6)
        m.add(tube(big, [hr * 0.36 * (1 - 0.78 * i / len(big)) for i in range(len(big))], 10), BRASS)
        for i in (4, 8, 12):
            m.add(ball(hr * 0.36 * (1 - 0.78 * i / len(big)) * 1.18, 12, 6, 0.4), GOLD, Matrix.Translation(big[i]), (big[i + 1] - big[i]).to_track_quat('Z', 'Y').to_matrix().to_4x4())
        cy = y0 - b * 0.98
        horn2 = curve([(0, cy + 0.02, zc + c * 0.78), (0, cy - long * 0.1, zc + c * 1.35), (0, cy - long * 0.22, zc + c * 1.42)], 5)
        m.add(tube(horn2, [0.05 * (1 - 0.8 * i / len(horn2)) for i in range(len(horn2))], 8), BRASS)
    # A window in the collar with a wheel behind it, or a key in the back.
    if key:
        spin = m.part(SPIN, (0, y0 + b * 0.1, 0), (0, 0, 1), amp=1.3)
        kz = zc + c
        m.add(lathe([(0.05, kz - 0.03), (0.055, kz + 0.01), (0.03, kz + 0.02), (0.022, kz + 0.1), (0, kz + 0.1)], 16), GOLD, move(0, y0 + b * 0.1), part=spin)
        for s in (-1, 1):
            m.add(tube([(s * (0.065 + 0.05 * math.cos(t)), 0, 0.05 * math.sin(t)) for t in lin(0, TAU, 17)[:-1]], 0.014, 6, closed=True), GOLD, move(0, y0 + b * 0.1, kz + 0.12), part=spin)
    else:
        spin = m.part(SPIN, (0, y0 - b * 0.93, 0), (0, 0, 1), amp=2.0)
        top = zc - high * 0.04 + cc * 1.05
        m.add(lathe([(0.075 * wide / 0.6, top - 0.03), (0.085 * wide / 0.6, top + 0.004), (0.07 * wide / 0.6, top + 0.012), (0.066 * wide / 0.6, top), (0, top - 0.004)], 24), BRASS, move(0, y0 - b * 0.93))
        m.add(gear(11, 0.058 * wide / 0.6, 0.012, 0.25, 0.2), GOLD, move(0, y0 - b * 0.93, top + 0.008), part=spin, bevel=0.002, segs=1)
    for i, (y, spread, fwd, phase) in enumerate(legs):
        for s in (-1, 1):
            hip = (a * 0.78, y, zc - high * 0.16)
            knee = (a * 0.78 + spread * 0.62, y + fwd * 0.5, zc + high * 0.2)
            ankle = (a * 0.78 + spread * 1.08, y + fwd * 0.95, thick * 1.2)
            toe = (a * 0.78 + spread * 1.36, y + fwd * 1.35, thick * 0.3)
            leg(m, s, hip, knee, ankle, toe, phase + (0.5 if s > 0 else 0), thick)
    return m


def moth():
    m = model('moth', ground=False, reach=0.3)
    # Body: thorax of enamel, tail of brass rings.
    shape, at = shell(0.105, 0.17, 0.1, -180, 180, 8, 172, 0.02, 28, 14, 0.8)
    m.add(ball(1, 22, 14), JET, scale(0.098, 0.165, 0.092))
    for s in (-1, 1):
        sh, at = shell(0.108, 0.17, 0.104, 6 if s > 0 else -80, 80 if s > 0 else -6, 25, 155, 0.02, 10, 12, 0.8)
        m.add(sh, ENAMEL, bevel=0.004)
        for u in (6, 80):
            rail(m, at, BRASS, 0.008, [u * s] * 16, lin(25, 155, 16), 1.01)
    n = 8
    for i in range(n):
        r = 0.088 * (1 - i / n * 0.62)
        m.add(lathe([(r * 0.7, 0), (r, 0.014), (r, 0.032), (r * 0.72, 0.048)], 20), BRASS if i % 2 else ENAMEL, move(0, 0.13 + i * 0.047, -0.012 * i * 0.6), turn(-90, 'X'))
    m.add(ball(0.03, 10, 7), GOLD, move(0, 0.13 + n * 0.047, -0.035))
    m.add(ball(0.07, 18, 11), BRASS, move(0, -0.2, 0.0))
    for s in (-1, 1):
        m.add(ball(0.04, 14, 9), JEWEL, move(s * 0.055, -0.225, 0.012))
        wag = m.part(WAG, (s * 0.03, -0.25, 0.03), (0, 0, 1), 0.2 * s, 0.14 * s)
        stem = curve([(s * 0.025, -0.255, 0.03), (s * 0.1, -0.37, 0.07), (s * 0.21, -0.43, 0.06)], 5)
        m.add(tube(stem, 0.007, 5), BRASS, part=wag)
        for i in range(1, 11):
            p, l = stem[i], 0.055 * math.sin(i / 11 * math.pi) + 0.012
            for w in (-1, 1):
                m.add(tube([p, p + Vector((s * 0.4 * l + w * l * 0.75, -0.3 * l - w * s * l * 0.4, 0))], [0.0045, 0.002], 4), GOLD, part=wag)
        # Wings: a pane of enamel in a frame of wire, with veins and an eye.
        for fore, pts, root, amp in (
            (True, [(0.08, -0.1), (0.3, -0.36), (0.62, -0.5), (0.84, -0.47), (0.86, -0.36), (0.72, -0.16), (0.56, 0.02), (0.36, 0.06), (0.1, 0.03)], (0.08, -0.05), 0.62),
            (False, [(0.08, 0.0), (0.32, 0.04), (0.55, 0.05), (0.65, 0.18), (0.6, 0.36), (0.46, 0.5), (0.34, 0.45), (0.2, 0.28), (0.08, 0.1)], (0.08, 0.04), 0.5)):
            part = m.part(FLAP, (s * root[0], root[1], 0.03), (0, 1, 0), 0.0 if fore else -0.09, amp * s)
            z = 0.045 if fore else 0.02
            loop = curve([(x, y, 0) for x, y in [*pts, pts[0]]], 5)[:-1]
            bulge = lambda p: z + 0.05 * math.sin(min(1, p[0] / 0.8) * math.pi) * 0.7
            line = [(p.x * s, p.y) for p in loop]
            mid = Vector((sum(p[0] for p in line) / len(line), sum(p[1] for p in line) / len(line)))
            rows = [[Vector((mid.x + (x - mid.x) * k, mid.y + (y - mid.y) * k, 0)) for x, y in line] for k in (0.02, 0.35, 0.7, 1.0)]
            for row in rows:
                for p in row:
                    p.z = bulge((abs(p.x), p.y))
            top = [[p + Vector((0, 0, 0.006)) for p in row] for row in rows]
            low = [[p - Vector((0, 0, 0.006)) for p in row] for row in rows]
            m.add(bridge([*low, *top[::-1]]), ENAMEL if fore else ENAMEL, part=part, smooth=60)
            m.add(tube([(x, y, bulge((abs(x), y))) for x, y in line], 0.0135, 7, closed=True), BRASS, part=part)
            for end in (pts[2], pts[3], pts[5], pts[6]) if fore else (pts[2], pts[4], pts[5], pts[6]):
                v = [Vector((s * (root[0] + (end[0] - root[0]) * t), root[1] + (end[1] - root[1]) * t + 0.03 * math.sin(t * math.pi), 0)) for t in lin(0, 0.97, 9)]
                for p in v:
                    p.z = bulge((abs(p.x), p.y)) + 0.007
                m.add(tube(v, [0.011 - 0.006 * i / 8 for i in range(9)], 5), BRASS, part=part)
            e = (0.62, -0.28) if fore else (0.44, 0.26)
            r = 0.075 if fore else 0.065
            at_ = move(s * e[0], e[1], bulge(e) + 0.006)
            m.add(lathe([(r, 0), (r, 0.008), (r * 0.82, 0.014), (r * 0.8, 0.006), (0, 0.006)], 24), GOLD, at_, part=part)
            m.add(lathe([(r * 0.78, 0.0), (r * 0.6, 0.02), (r * 0.3, 0.03), (0, 0.033)], 20), IVORY, at_, part=part)
            m.add(lathe([(r * 0.36, 0.02), (r * 0.25, 0.036), (0, 0.042)], 14), JEWEL, at_, part=part)
    for i, y in enumerate((-0.08, 0.0, 0.08)):
        for s in (-1, 1):
            m.add(tube(curve([(s * 0.06, y, -0.06), (s * 0.16, y - 0.02, -0.1), (s * 0.14, y + 0.05, -0.19)], 4), 0.009, 5), STEEL)


def dragonfly():
    m = model('dragonfly', ground=False, reach=0.3)
    m.add(ball(1, 22, 14), BRASS, move(0, -0.1), scale(0.12, 0.19, 0.12))
    for s in (-1, 1):
        sh, at = shell(0.13, 0.2, 0.13, 8 if s > 0 else -85, 85 if s > 0 else -8, 22, 158, 0.02, 10, 14, 0.8)
        m.add(sh, ENAMEL, move(0, -0.1), bevel=0.004)
        for u in (8, 85):
            rail(m, at, GOLD, 0.008, [u * s] * 16, lin(22, 158, 16), 1.01, place=move(0, -0.1))
    n = 11
    for i in range(n):
        r = 0.062 * (1 - i / n * 0.3) * (1.25 if i in (n - 2, n - 3) else 1)
        m.add(lathe([(r * 0.72, 0), (r, 0.012), (r, 0.052), (r * 0.72, 0.066)], 18), ENAMEL if i % 2 else BRASS, move(0, 0.06 + i * 0.065, 0.02 * math.sin(i * 0.4)), turn(-90, 'X'))
    m.add(ball(0.085, 18, 12), BRASS, move(0, -0.33, 0.0))
    for s in (-1, 1):
        m.add(ball(0.078, 18, 12), JEWEL, move(s * 0.062, -0.365, 0.022))
        for j, (y, ang, long, ph) in enumerate(((-0.16, 14, 0.95, 0.0), (-0.02, -12, 0.88, 0.25))):
            part = m.part(FLAP, (s * 0.08, y, 0.09), (0, 1, 0), ph, 0.4 * s)
            pts = [(0.0, -0.02), (0.25, -0.06), (0.6, -0.085), (0.92, -0.06), (1.0, 0.0), (0.9, 0.075), (0.6, 0.11), (0.25, 0.085), (0.0, 0.03)]
            place = move(s * 0.08, y, 0.09) @ turn(-s * ang) @ scale(s * long, 1.5, 1)
            loop = curve([(x, yy, 0) for x, yy in [*pts, pts[0]]], 4)[:-1]
            m.add(prism([(p.x, p.y) for p in loop], -0.004, 0.004), GLASS, place, part=part)
            m.add(tube(loop, 0.0085, 6, closed=True), BRASS, place, part=part)
            for f in (0.35, 0.62):
                m.add(tube([(0.0, 0.0, 0.004), (0.5, (f - 0.5) * 0.18, 0.006), (0.95, (f - 0.5) * 0.08, 0.004)], [0.009, 0.006, 0.004], 5), BRASS, place, part=part)
            for k in range(7):
                x = 0.2 + k * 0.1
                m.add(tube([(x, -0.06, 0.004), (x + 0.03, 0.085, 0.004)], 0.0035, 4), BRASS, place, part=part)
            m.add(box(0.1, 0.03, 0.014), ENAMEL, place, move(0.86, -0.045, 0), part=part, bevel=0.004)
    for y in (-0.2, -0.12, -0.04):
        for s in (-1, 1):
            m.add(tube(curve([(s * 0.07, y, -0.07), (s * 0.18, y - 0.04, -0.13), (s * 0.13, y - 0.08, -0.22)], 4), 0.009, 5), STEEL)


def back(long, wide, high):
    """The wing cases of a beetle that big: the middle, and a point on them by the angle from the top and from the back."""
    y0, zc = long * 0.19, high * 0.62
    _, at = shell(wide * 0.5, long * 0.40, high * 0.52, -90, 90, 14, 138, 0.028, 16, 18, 0.8)
    return y0, zc, lambda u, v, k=1.0: at(u, v, k) + Vector((0, y0, zc))


def colossus(m):
    """A siege engine: gold hoops with spikes over the back, great stones between them, and a wheel at each flank."""
    y0, zc, at = back(1.9, 1.35, 0.95)
    for v in (38, 68, 98, 128):
        m.add(tube([at(u, v, 1.02) for u in lin(-98, 98, 28)], 0.032, 8, flat=0.8), GOLD)
        for u in (-74, -46, 46, 74):
            foot, tip = at(u, v, 1.02), at(u, v, 1.34)
            m.add(tube([foot, foot.lerp(tip, 0.25), tip], [0.058, 0.045, 0.004], 8), BRASS)
            m.add(ball(0.06, 12, 7, 0.6), GOLD, Matrix.Translation(foot))
    for v, size in ((53, 0.34), (83, 0.42), (113, 0.34)):
        p = at(0, v, 1.02)
        n = (at(0, v, 1.1) - p).normalized()
        cup = Matrix.Translation(p) @ n.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        r = size / 2
        m.add(lathe([(r * 0.7, -0.03), (r * 1.25, 0.0), (r * 1.28, 0.05), (r * 1.08, 0.075), (r * 0.95, 0.05)], 32), GOLD, cup)
        for i in range(12):
            m.add(ball(0.022, 8, 5), BRASS, cup, turn(i * 30), move(x=r * 1.2, z=0.06))
        s = p + n * 0.07
        m.stones.append(dict(at=[0, round(s.z, 4), round(-s.y, 4)], size=size, tilt=[0, round(n.y * 0.9, 3)]))
    for s in (-1, 1):
        hub = (s * 0.72, y0, zc + 0.02)
        wheel = m.part(SPIN, hub, (1, 0, 0), amp=1.1 * s)
        m.add(gear(20, 0.27, 0.06, 0.3, 0.14, spokes=6), BRASS, move(*hub), turn(90, 'Y'), bevel=0.005, segs=1, part=wheel)
        m.add(lathe([(0.09, -0.05), (0.09, 0.05), (0.05, 0.08), (0, 0.085)], 20), GOLD, move(*hub), turn(90 * s, 'Y'), part=wheel)


def endless(m):
    """The last one carries the heavens: an armillary sphere whose rings never stop, with a star of diamond in its middle."""
    y0, zc, at = back(2.1, 1.3, 1.0)
    mid = Vector((0, y0 + 0.02, zc + 0.52 + 0.56))
    for i in range(4):
        a = math.radians(45 + 90 * i)
        foot = at(math.degrees(math.atan2(math.cos(a), 1.2)), 90 - math.sin(a) * 34, 1.0)
        m.add(tube(curve([foot, foot.lerp(mid, 0.35) + Vector((math.cos(a) * 0.22, math.sin(a) * 0.22, 0)), mid + Vector((math.cos(a) * 0.5, math.sin(a) * 0.5, -0.16))], 6), 0.032, 8), GOLD)
        m.add(ball(0.055, 12, 8), GOLD, Matrix.Translation(foot))
    hoop = lambda r, n=56: [(r * math.cos(t), r * math.sin(t), 0) for t in lin(0, TAU, n + 1)[:-1]]
    here = Matrix.Translation(mid)
    m.add(tube(hoop(0.53), 0.035, 8, closed=True, flat=0.6), GOLD, here, move(z=-0.16))
    for i, (r, thick, metal, axis, amp, tilt) in enumerate(((0.5, 0.03, GOLD, (1, 0, 0.25), 0.8, 90), (0.41, 0.026, ROSE, (0.3, 1, 0), -1.1, 60), (0.32, 0.022, SILVER, (0, 0.5, 1), 1.6, 75))):
        part = m.part(SPIN, mid, axis, amp=amp)
        m.add(tube(hoop(r), thick, 8, closed=True, flat=0.55), metal, here, turn(tilt, 'X'), part=part)
        for k in range(12):
            m.add(ball(thick * (1.5 if k % 3 == 0 else 1.05), 9, 6), JEWEL if k % 3 == 0 else metal, here, turn(tilt, 'X'), turn(k * 30), move(x=r), part=part)
    m.stones.append(dict(at=[0, round(mid.z, 4), round(-mid.y, 4)], size=0.4, tilt=[0.0, 0.0]))
    # Pearls down each side.
    for s in (-1, 1):
        for i in range(7):
            m.add(ball(0.045, 14, 9), IVORY, Matrix.Translation(at(s * 88, 30 + i * 17, 1.03)))
            m.add(ball(0.055, 12, 7, 0.4), GOLD, Matrix.Translation(at(s * 88, 30 + i * 17, 0.995)))


def creatures():
    tripod = lambda y0, step, spread, fwd: [(y0 - step, spread * 0.86, -fwd, 0.0), (y0, spread, 0.02, 0.5), (y0 + step, spread * 0.96, fwd, 0.0)]
    beetle('walker', 0.74, 0.50, 0.34, tripod(-0.02, 0.14, 0.2, 0.15), wires=2, thick=0.024)
    beetle('runner', 0.80, 0.34, 0.27, tripod(-0.04, 0.15, 0.3, 0.2), wires=1, thick=0.02, head=1.35)
    beetle('heavy', 1.0, 0.74, 0.52, tripod(-0.02, 0.2, 0.25, 0.19), horn='rhino', wires=3, thick=0.037, key=True)
    beetle('mite', 0.46, 0.40, 0.30, tripod(0.0, 0.09, 0.13, 0.09), wires=1, thick=0.017)
    # The great ones come alone, and are always shown in full.
    if not kit.coarse():
        colossus(beetle('colossus', 1.9, 1.35, 0.95, tripod(-0.04, 0.38, 0.45, 0.34), horn='rhino', wires=4, thick=0.07))
        endless(beetle('endless', 2.1, 1.3, 1.0, tripod(-0.04, 0.4, 0.5, 0.36), horn='stag', wires=7, thick=0.066))
    moth()
    dragonfly()


# ---- Rocks --------------------------------------------------------------------------------------------------------
def rocks():
    import bmesh
    for k in range(8):
        rng = random.Random(100 + k)
        m = model(f'rock{k}', reach=0.35)
        # Low lumps, now and then with a chip or two beside them: they fill a square without drawing the eye.
        parts = [
            [(0, 0, 0.42, 0.30)], [(-0.12, 0.05, 0.31, 0.27), (0.22, -0.13, 0.2, 0.17), (0.13, 0.27, 0.15, 0.12)], [(0.05, 0.06, 0.36, 0.25), (-0.27, -0.24, 0.15, 0.12)], [(0.02, -0.03, 0.40, 0.20)],
            [(-0.2, -0.1, 0.24, 0.2), (0.16, 0.13, 0.28, 0.24), (0.2, -0.26, 0.14, 0.11)], [(0.0, 0.12, 0.33, 0.30), (0.05, -0.27, 0.19, 0.13)], [(0, 0, 0.38, 0.34)], [(-0.18, 0.18, 0.22, 0.19), (0.2, 0.14, 0.21, 0.16), (0.0, -0.2, 0.25, 0.2)],
        ][k]
        for j, (x, y, r, h) in enumerate(parts):
            bm = bmesh.new()
            bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1)
            planes = []
            for i in range(17):
                n = Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0.35, 0.8))).normalized()
                planes.append((n, rng.uniform(0.66, 0.93)))
            seed = Vector((rng.uniform(-50, 50), rng.uniform(-50, 50), rng.uniform(-50, 50)))
            for v in bm.verts:
                p = v.co.normalized()
                # Fracture planes, softly joined, then two sizes of roughness.
                d = min([1.0] + [q / max(0.05, p.dot(n)) for n, q in planes if p.dot(n) > 0.05])
                d *= 1 + 0.085 * noise.fractal(p * 2.2 + seed, 1.0, 2.0, 4) + 0.03 * abs(noise.noise(p * 7 + seed))
                strata = noise.noise(Vector((p.x * 1.3, p.y * 1.3, p.z * 9)) + seed)
                d *= 1 + 0.022 * strata
                q = p * d
                v.co = Vector((x + q.x * r * 1.08, y + q.y * r * 1.08, max(-0.02, h * 0.42 + q.z * h * 0.62)))
            verts = [v.co.copy() for v in bm.verts]
            faces = [[v.index for v in f.verts] for f in bm.faces]
            bm.free()
            m.add((verts, faces), ROCK, decimate=(0.11 if j == 0 else 0.06) * (0.35 if kit.coarse() else 1), smooth=40)
        if k == 6 and not kit.coarse():
            # A pocket of quartz.
            for i in range(15):
                a, q = rng.uniform(0, TAU), rng.uniform(0, 0.13)
                size = rng.uniform(0.022, 0.05) * (1.35 - q * 4)
                long = size * rng.uniform(2.2, 3.6)
                cx, cy = -0.1, -0.12
                tip = Matrix.Translation((cx + q * math.cos(a), cy + q * math.sin(a), 0.22)) @ Matrix.Rotation(q * 5, 4, Vector((-math.sin(a), math.cos(a), 0)))
                pts = [ring(6, size * 0.9, 0), ring(6, size, long * 0.68), ring(6, 0.002, long)]
                m.add(bridge(pts), QUARTZ, tip, turn(rng.uniform(0, 60)), smooth=10)


# ---- Loose parts, stops and furniture -----------------------------------------------------------------------------
def pieces():
    m = model('bit-gear', ground=False); m.add(gear(12, 0.09, 0.02, 0.25, 0.18, spokes=4), BRASS, bevel=0.003, segs=1)
    m = model('bit-cog', ground=False); m.add(gear(9, 0.06, 0.03, 0.35, 0.24), GOLD, bevel=0.003, segs=1)
    m = model('bit-plate', ground=False)
    shape, at = shell(0.17, 0.2, 0.12, -50, 50, 40, 140, 0.02, 10, 10)
    m.add(shape, ENAMEL, move(z=-0.09), bevel=0.004)
    rail(m, at, BRASS, 0.01, lin(-50, 50, 12), [40] * 12, 1.01, place=move(z=-0.09))
    rail(m, at, BRASS, 0.01, [50] * 12, lin(40, 140, 12), 1.01, place=move(z=-0.09))
    rail(m, at, BRASS, 0.01, [-50] * 12, lin(40, 140, 12), 1.01, place=move(z=-0.09))
    m = model('bit-leg', ground=False)
    m.add(tube([(0, 0, 0), (0.09, 0, 0.05), (0.2, 0, -0.02)], [0.016, 0.02, 0.008], 7), STEEL); m.add(ball(0.024, 10, 7), BRASS)
    m = model('bit-spring', ground=False)
    m.add(tube([(0.035 * math.cos(t), 0.035 * math.sin(t), t * 0.006 - 0.07) for t in lin(0, TAU * 4, 44)], 0.007, 5), BLUED)
    m = model('bit-screw', ground=False)
    m.add(lathe([(0.012, -0.06), (0.012, 0), (0.03, 0.0), (0.03, 0.012), (0.02, 0.02), (0, 0.02)], 12), BLUED)
    m = model('bead', ground=False); m.add(ball(1, 16, 10), GOLD)

    # A waystone: a brass T let into the stone, on just the four tiles that it blocks, with a boss for its number and an arrow on the
    # stem (towards -y). Slates may lie on it, so the plate is hardly higher than the floor.
    m = model('stop', reach=0.3)
    def tee(d): return [(-1.5 + d, -0.5 + d), (-0.5 + d, -0.5 + d), (-0.5 + d, -1.5 + d), (0.5 - d, -1.5 + d), (0.5 - d, -0.5 + d), (1.5 - d, -0.5 + d), (1.5 - d, 0.5 - d), (-1.5 + d, 0.5 - d)]
    m.add(prism(tee(0.005), -0.03, 0.006), JET)
    m.add(prism(tee(0.03), -0.03, 0.009), BRASS, bevel=0.004)
    m.add(prism(tee(0.15), -0.03, 0.012), COPPER, bevel=0.004)
    m.add(tube([(x, y, 0.009) for x, y in tee(0.15)], 0.009, 5, closed=True), JET)
    m.add(tube([(x, y, 0.009) for x, y in tee(0.20)], 0.006, 5, closed=True), BRASS)
    m.add(lathe([(0.40, 0.005), (0.40, 0.022), (0.38, 0.030), (0.34, 0.066), (0.29, 0.066), (0.28, 0.05), (0, 0.05)], 56), BRASS)
    m.around(48, box(0.03, 0.008, 0.006), GOLD, move(x=0.315, z=0.067))
    for s in (-1, 1):
        m.add(lathe([(0.055, 0.005), (0.055, 0.012), (0.04, 0.016), (0, 0.016)], 16), BLUED, move(s * 1.22, 0))
        m.add(box(0.085, 0.014, 0.004), JET, move(s * 1.22, 0, 0.016), turn(40 * s))
        for k in range(3):
            m.add(prism([(-0.05, 0), (0, -0.07), (0.05, 0), (0, 0.07)], 0.005, 0.016), BRASS, move(s * (0.55 + k * 0.2), 0))
    m.add(prism([(-0.27, -0.72), (0, -1.26), (0.27, -0.72), (0, -0.86)], 0.005, 0.018), GOLD, bevel=0.004, segs=1)

    # The start: a well with an iris of steel leaves.
    m = model('hatch', reach=0.5)
    m.add(lathe([(1.02, 0.0), (1.05, 0.04), (1.0, 0.09), (0.93, 0.1), (0.86, 0.09), (0.84, 0.05), (0.84, 0.0)], 96), BRASS)
    m.add(lathe([(0.86, 0.012), (0, 0.012)], 64), JET)
    m.around(60, box(0.06, 0.018, 0.01), GOLD, move(x=0.965, z=0.1))
    for i in range(12):
        m.add(lathe([(0.035, 0.09), (0.035, 0.11), (0.02, 0.118), (0, 0.118)], 12), BLUED, turn(i * 30), move(0.89, 0))
    for i in range(12):
        p = m.part(WAG, tuple(turn(i * 30) @ Vector((0.8, 0, 0))), (0, 0, 1), 0.0, 0.5)
        leaf = [(0.0, -0.06), (0.05, 0.12), (-0.18, 0.3), (-0.5, 0.36), (-0.62, 0.3), (-0.36, 0.1)]
        m.add(prism([(x + 0.8, y) for x, y in leaf], 0.02 + 0.004 * (i % 3), 0.032 + 0.004 * (i % 3)), STEEL, turn(i * 30), bevel=0.004, segs=1, part=p)
        m.add(ball(0.03, 10, 6, 0.5), BRASS, turn(i * 30), move(0.8, 0, 0.045), part=p)

    # The end: an open watch.
    m = model('watch', reach=0.5)
    m.add(lathe([(0.9, 0.0), (1.0, 0.03), (1.03, 0.09), (1.0, 0.15), (0.94, 0.18), (0.88, 0.17), (0.86, 0.13), (0.86, 0.11), (0, 0.11)], 96), GOLD)
    m.add(lathe([(0.85, 0.105), (0.85, 0.125), (0, 0.125)], 72), IVORY)
    for i in range(60):
        big = i % 5 == 0
        m.add(box(0.1 if big else 0.045, 0.022 if big else 0.009, 0.004), JET, turn(i * 6), move(x=0.74 if big else 0.77, z=0.127))
    m.add(lathe([(0.24, 0.12), (0.24, 0.128), (0, 0.128)], 40), GOLD, move(0, 0.4)); m.add(lathe([(0.215, 0.12), (0.215, 0.131), (0, 0.131)], 40), IVORY, move(0, 0.4))
    for part, long, w, z in ((m.part(SPIN, (0, 0, 0), amp=-0.02), 0.44, 0.05, 0.14), (m.part(SPIN, (0, 0, 0), amp=-0.24), 0.68, 0.034, 0.15)):
        m.add(prism([(-w * 0.4, -0.1), (w * 0.4, -0.1), (w * 0.9, long * 0.6), (0, long), (-w * 0.9, long * 0.6)], z, z + 0.01), BLUED, part=part, bevel=0.003, segs=1)
    tick = m.part(SPIN, (0, 0.4, 0), amp=-1.4)
    m.add(prism([(-0.008, 0.34), (0.008, 0.34), (0.004, 0.57), (-0.004, 0.57)], 0.135, 0.14), JEWEL, part=tick)
    m.add(lathe([(0.05, 0.13), (0.05, 0.165), (0, 0.17)], 16), GOLD)
    m.add(lathe([(0.1, 1.02), (0.1, 1.12), (0.06, 1.14), (0.14, 1.16), (0.15, 1.3), (0.1, 1.34), (0, 1.34)], 24), GOLD, move(0, 0, 0.09), turn(-90, 'X'))
    m.add(tube([(0.2 * math.cos(t), 1.36 + 0.2 * math.sin(t), 0.08) for t in lin(0, TAU, 33)[:-1]], 0.028, 9, closed=True), GOLD)
    # The board's frame: a length of moulding (along x, one long) and a corner.
    m = model('frame', reach=0.3)
    sec = [(0, 0), (0, 0.1), (0.06, 0.14), (0.14, 0.14), (0.17, 0.11), (0.24, 0.11), (0.27, 0.16), (0.5, 0.16), (0.56, 0.1), (0.56, -0.9), (0, -0.9)]
    # No ends, so that the lengths join without a seam.
    round_ = [tuple(v) for i in range(1, len(sec) - 2) for v in (Vector(sec[i]).lerp(Vector(sec[i - 1]), 0.16), Vector(sec[i]).lerp(Vector(sec[i]), 0) * 0.86 + (Vector(sec[i - 1]) + Vector(sec[i + 1])) * 0.07, Vector(sec[i]).lerp(Vector(sec[i + 1]), 0.16))]
    sec = [sec[0], *round_, sec[-2]]
    n = len(sec)
    m.add(([Vector((x, -y, z)) for x in (0, 1) for y, z in sec], [[i, i + 1, n + i + 1, n + i] for i in range(n - 1)]), JET, smooth=60)
    m.add(tube([(0, -0.205, 0.112), (1, -0.205, 0.112)], 0.02, 8), BRASS)
    m.add(tube([(0, -0.03, 0.105), (1, -0.03, 0.105)], 0.014, 8), BRASS)
    m = model('corner', reach=0.3)
    m.add(prism([(-0.62, 0.35), (-0.62, -0.62), (0.35, -0.62), (0.35, 0.1), (0.1, 0.35)], -0.9, 0.2), BRASS, bevel=0.03, segs=3)
    m.add(lathe([(0.24, 0.2), (0.24, 0.225), (0.2, 0.245), (0.13, 0.25), (0.1, 0.22), (0, 0.22)], 40), GOLD, move(-0.16, -0.16))
    m.add(ball(0.1, 20, 12), JEWEL, move(-0.16, -0.16, 0.225))


def tools():
    """What lies about on the bench."""
    m = model('tweezers', reach=0.6)
    for s in (-1, 1):
        m.add(tube(curve([(0, 0, 0.12), (s * 0.28, 2.2, 0.16), (s * 0.2, 4.4, 0.14), (s * 0.03, 6.2, 0.1)], 8), [0.2 - 0.17 * (i / 24) ** 1.6 for i in range(25)], 8, flat=0.35), SILVER)
    m = model('driver', reach=0.6)
    m.add(lathe([(0.12, 0), (0.12, 2.6), (0.2, 2.65), (0.26, 2.75), (0.26, 4.6), (0.2, 4.7), (0.12, 4.75), (0.24, 4.85), (0.24, 5.05), (0.1, 5.15), (0, 5.15)], 28), BRASS, move(z=0.28), turn(-90, 'X'))
    m.add(lathe([(0.06, -1.4), (0.08, -1.0), (0.08, 0), (0, 0)], 14), BLUED, move(z=0.28), turn(-90, 'X'))
    m = model('dish', reach=1.0)
    m.add(lathe([(0.9, 0), (1.3, 0.05), (1.9, 0.35), (2.0, 0.42), (1.95, 0.46), (1.8, 0.4), (1.2, 0.14), (0, 0.1)], 72), SILVER)
    m = model('loupe', reach=1.0)
    m.add(lathe([(1.0, 0), (1.15, 0.05), (1.2, 0.5), (0.95, 0.9), (0.9, 1.3), (1.0, 1.4), (0.96, 1.5), (0.8, 1.48), (0.78, 1.2), (0.8, 0.3), (0, 0.3)], 72), JET)
    m.add(lathe([(1.21, 0.2), (1.24, 0.25), (1.21, 0.3)], 72), BRASS)
    m.add(lathe([(0.8, 1.1), (0.5, 1.22), (0, 1.28)], 48), GLASS)
    m = model('weight', reach=0.6)
    m.add(lathe([(0.48, 0), (0.5, 0.04), (0.5, 0.8), (0.46, 0.86), (0.2, 0.9), (0.14, 1.0), (0.2, 1.12), (0.2, 1.2), (0.1, 1.28), (0, 1.28)], 48), BRASS)


groups = dict(settings=settings, specials=specials, creatures=creatures, rocks=rocks, pieces=pieces, tools=tools)
os.makedirs(OUT, exist_ok=True)
for name, make in groups.items():
    if only and name not in only:
        continue
    models.clear()
    start = time.time()
    for detail in (1, 0.34) if name not in ('tools',) else (1,):
        kit.DETAIL = detail
        kit.SHARE = 0.3 if name == 'creatures' else 1.0
        make()
    kit.DETAIL = 1
    infos, blob = [], bytearray()
    for m in models.values():
        if not m.tris:
            continue
        info, verts, index = m.pack()
        info['at'] = len(blob)
        blob += verts
        info['index'] = len(blob)
        blob += index if info['verts'] > 65535 else struct.pack(f"<{info['tris'] * 3}H", *struct.unpack(f"<{info['tris'] * 3}I", index))
        blob += b'\0' * (-len(blob) % 4)
        infos.append(info)
    packed = gzip.compress(bytes(blob), 9, mtime=0)
    with open(f'{OUT}/{name}.pack', 'wb') as f:
        f.write(packed)
    with open(f'{OUT}/{name}.json', 'w') as f:
        json.dump(infos, f, separators=(',', ':'))
    print(name, len(infos), 'models', len(blob) // 1024, 'kB, packed', len(packed) // 1024, 'kB', round(time.time() - start), 's')
    print('  ', {i['name']: i['tris'] for i in infos})
planes = {k: [[round(c, 5) for c in p] for p in v[1]] for k, v in cuts.CUTS.items()}
with open(f'{OUT}/cuts.json', 'w') as f:
    json.dump(dict(planes=planes, domes={k: [*v[1], v[2]] for k, v in cuts.DOMES.items()}, size=SIZE, seat=SEAT), f, separators=(',', ':'))
# The pictures and scanned tools are used as they are.
for name in os.listdir(f'{os.path.dirname(os.path.abspath(__file__))}/sources'):
    shutil.copy(f'{os.path.dirname(os.path.abspath(__file__))}/sources/{name}', OUT)
