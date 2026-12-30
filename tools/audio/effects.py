"""The sound effects. One function per sound; each takes a seeded generator and answers (samples, 2).

BATTLE is played by the hundred: short, dry, and mixed down to one channel, which the game places left or right.
MOMENTS are the player's own actions and big events: wide, with a room round them.
"""

import numpy as np

from dsp import (RATE, add, both, clock, filtered, glide, glitter, midi, noise, note, rise, room, silence,
                 stones, struck, sweep, thump, warm)

# What each gem is made of, as (ratio, level, decay): the same table rings when it is placed and when it shoots.
MATERIAL = (
    # Amethyst: a deep glass bowl.
    ((0.5, 0.5, 0.7), (1, 1, 0.55), (1.5, 0.3, 0.4), (2, 0.4, 0.3), (3.01, 0.2, 0.2), (4.2, 0.1, 0.12)),
    # Aquamarine: water in a thin glass.
    ((1, 1, 0.3), (2, 0.25, 0.2), (3, 0.3, 0.12), (4.02, 0.08, 0.1)),
    # Diamond: a hard bar, pure and high.
    ((1, 0.8, 0.6), (2.756, 0.5, 0.35), (5.404, 0.35, 0.2), (8.93, 0.18, 0.09)),
    # Emerald: hollow, nearly wood.
    ((1, 1, 0.22), (3.98, 0.4, 0.09), (9.2, 0.14, 0.03), (0.5, 0.3, 0.2)),
    # Opal: pairs that beat against each other.
    ((1, 0.8, 0.6), (1.007, 0.8, 0.6), (2, 0.3, 0.45), (2.012, 0.3, 0.45), (3, 0.16, 0.3), (3.02, 0.16, 0.3)),
    # Ruby: an ember, all low harmonics.
    ((0.5, 0.7, 0.4), (1, 1, 0.4), (2, 0.5, 0.25), (3, 0.3, 0.15), (4, 0.16, 0.1)),
    # Sapphire: ice.
    ((1, 0.7, 0.4), (2, 0.45, 0.45), (4, 0.4, 0.35), (6.02, 0.25, 0.2), (8, 0.16, 0.14)),
    # Topaz: a bright little gong.
    ((1, 0.9, 0.4), (2, 0.5, 0.3), (2.99, 0.5, 0.25), (5.01, 0.35, 0.16), (7, 0.2, 0.1)),
)
AMETHYST, AQUAMARINE, DIAMOND, EMERALD, OPAL, RUBY, SAPPHIRE, TOPAZ = range(8)


def scaled(modes, decay=1.0, bright=1.0):
    return tuple((ratio, level * bright ** max(0, np.log2(ratio)), d * decay) for ratio, level, d in modes)


# ---------- Placing gems ----------

def ring(rng, gem, high):
    """What a gem adds when it is set down; the game shifts it to the note of its quality."""
    base = note(9 if high else 7)
    seconds = 1.7
    out = struck(rng, seconds, base, scaled(MATERIAL[gem], 1.0, 1.25 if high else 0.9))
    t = clock(seconds)
    if gem == AQUAMARINE:
        add(out, glide(0.4, base * 0.45, base, 0.02, 0.09), 0, 0.8)
    elif gem == EMERALD:
        out += struck(rng, seconds, base, ((1, 0.35, 0.6), (2, 0.15, 0.4)), attack=0.02)
    elif gem == OPAL:
        out *= (1 - 0.35 * np.sin(2 * np.pi * 5.5 * t) ** 2)[:, None] * rise(t, 0.012)[:, None]
    elif gem == RUBY:
        out = warm(out, 2.2)
        out += noise(rng, seconds, 900, 4200) * (np.exp(-t / 0.12) * 0.16)[:, None]
    elif gem == SAPPHIRE:
        out += glitter(rng, seconds, 14, 14, 21, 0.18) * 0.22
    elif gem == TOPAZ:
        for i, at in enumerate((0.045, 0.09)):
            add(out, struck(rng, 1.2, base * (1.5, 2)[i], scaled(MATERIAL[gem], 0.7)), at, 0.45)
    if high:
        out += glitter(rng, seconds, 10, 13, 20, 0.25) * 0.2
    return room(rng, out, 1.0, 0.22)


def thud(rng):
    """Stone socket: weight, then grit."""
    out = both(thump(0.7, rng.uniform(150, 168), 52))
    t = clock(0.7)
    out += noise(rng, 0.7, 300, 2400) * (np.exp(-t / 0.02) * 0.55)[:, None]
    out += stones(rng, 0.7, 9, 500, 2200, 0.05) * 0.22
    return room(rng, out, 0.5, 0.12, 2500)


# ---------- The draft and the towers ----------

def chord(rng, steps, gap, seconds, gem=DIAMOND, decay=1.0, bright=1.0):
    """Struck glass, one note after the other, spread from left to right."""
    out = silence(seconds)
    for i, step in enumerate(steps):
        glass = struck(rng, seconds, note(step), scaled(MATERIAL[gem], decay, bright))
        add(out, glass, i * gap, 0.92 ** i, (i / max(1, len(steps) - 1) - 0.5) * 0.9)
    return out


def under(rng, step, seconds, attack=0.03):
    """A warm low fifth that carries a chord."""
    t = clock(seconds)
    out = silence(seconds)
    for ratio, level in ((1, 1), (1.5, 0.5), (2, 0.5), (3, 0.2)):
        out += struck(rng, seconds, note(step) * ratio, ((1, level, seconds / 4),), attack)
    return out * rise(seconds - t, 0.2)[:, None]


def keep(rng):
    out = chord(rng, (5, 7, 9), 0.055, 1.6, OPAL) * 0.7
    add(out, under(rng, 0, 1.4), 0, 0.6)
    add(out, thump(0.4, 120, 58), 0, 0.5)
    return room(rng, out, 1.2, 0.28)


def gather(rng, seconds, count):
    """Gems drawn together: glass that climbs and closes in from both sides, then a gap of silence."""
    out = silence(seconds)
    for i in range(count):
        share = (i / count) ** 0.75
        ping = struck(rng, 0.12, note(5 + int(share * 10)), ((1, 1, 0.03), (2.76, 0.3, 0.015)), 0.004)
        add(out, ping, share * seconds * 0.8, 0.3 + 0.7 * share, (1 - share) * (-1) ** i)
    t = clock(seconds)
    out += sweep(rng, seconds, 500, 6000) * ((t / seconds) ** 2 * 0.8)[:, None]
    # Cut short, so that the hush before the chord is one.
    return out * rise(seconds * 0.9 - t, 0.025)[:, None]


def combine_gather(rng):
    return gather(rng, 0.24, 9)


def special_gather(rng):
    out = gather(rng, 0.4, 16)
    add(out, glide(0.4, 60, 190, 0.25, 9, 0.2) * rise(0.36 - clock(0.4), 0.05), 0, 0.5)
    return out


def combine_chord(rng):
    out = chord(rng, (5, 7, 8, 10, 12), 0.028, 2.0, DIAMOND, 1.2)
    add(out, chord(rng, (5, 7), 0.0, 1.6, AMETHYST), 0, 0.7)
    add(out, under(rng, 0, 1.8), 0, 0.8)
    add(out, thump(0.6, 170, 55), 0, 1.0)
    out += glitter(rng, 2.0, 22, 12, 20, 0.35) * 0.22
    return room(rng, out, 1.6, 0.32)


def special_chord(rng):
    seconds = 3.2
    out = chord(rng, (5, 6, 8, 10, 12, 15), 0.022, seconds, DIAMOND, 1.9)
    add(out, chord(rng, (0, 3, 5, 8), 0.0, seconds, AMETHYST, 2.2), 0, 1.0)
    add(out, under(rng, -5, seconds, 0.02), 0, 1.4)
    add(out, thump(1.2, 180, 36.7, 0.06, 0.4), 0, 2.2)
    out += glitter(rng, seconds, 60, 11, 21, 0.7, 0.14) * 0.3
    t = clock(seconds)
    out += sweep(rng, seconds, 7000, 900) * (np.exp(-t / 0.35) * 0.3)[:, None]
    return room(rng, out, 2.4, 0.4)


def divine_chord(rng):
    """The Stone of God. One step above the Great combine's F: a great bell on D, five gems that answer it one by one,
    each of its own matter, and a choir of horns that opens over them."""
    seconds = 2.35
    out = silence(seconds)
    add(out, thump(1.4, 190, 36.7, 0.07, 0.42), 0, 2.4)
    add(out, struck(rng, seconds, note(-5), ((1, 1, 0.9), (2, 0.8, 0.7), (3, 0.5, 0.5), (4, 0.3, 0.35), (6.02, 0.15, 0.2)), 0.002), 0, 1.3)
    add(out, chord(rng, (3, 5, 8, 10), 0.0, seconds, AMETHYST, 1.6), 0, 0.7)
    for i, (gem, step) in enumerate(((AMETHYST, 8), (EMERALD, 10), (RUBY, 11), (SAPPHIRE, 13), (TOPAZ, 15))):
        add(out, struck(rng, 1.4, note(step), scaled(MATERIAL[gem], 1.8)), 0.12 + i * 0.085, 0.75 + 0.06 * i, (i - 2) * 0.35)
    for step, pan in ((0, -0.4), (3, 0.4), (5, 0)):
        add(out, horn(rng, 1.8, note(step), 0.5, 1.4), 0.4, 0.42, pan)
    add(out, chord(rng, (10, 13, 15, 18), 0.018, 1.7, DIAMOND, 1.8), 0.56, 0.7)
    out += glitter(rng, seconds, 70, 12, 22, 0.7, 0.14) * 0.28
    # The hall is short, to keep it under three seconds with the gathering before it.
    return room(rng, out * rise(seconds - clock(seconds), 0.9)[:, None], 0.3, 0.3)


def downgrade(rng):
    out = chord(rng, (8, 7, 5), 0.09, 1.1, EMERALD, 1.6)
    out += stones(rng, 1.1, 10, 700, 2600, 0.15) * 0.16
    return room(rng, out, 0.8, 0.2)


def upgrade(rng):
    """A tap of the hammer, then light that climbs."""
    out = silence(1.9)
    add(out, struck(rng, 0.5, note(12), ((1, 0.6, 0.05), (1.72, 0.5, 0.04), (3.1, 0.4, 0.02))), 0, 0.8)
    add(out, thump(0.4, 200, 73), 0, 0.8)
    add(out, chord(rng, (5, 8, 10, 13, 15), 0.05, 1.8, TOPAZ, 1.1), 0.07, 0.6)
    add(out, under(rng, 0, 1.4), 0.07, 0.5)
    out += glitter(rng, 1.9, 24, 13, 21, 0.45) * 0.2
    return room(rng, out, 1.4, 0.3)


def chances(rng):
    """Four quick glasses, each a little brighter, as when dice settle well."""
    out = silence(1.2)
    for i, step in enumerate((8, 10, 11, 13)):
        add(out, struck(rng, 0.8, note(step), scaled(MATERIAL[SAPPHIRE], 0.6, 1 + i * 0.1)), i * 0.065, 0.7 + i * 0.1, i * 0.3 - 0.45)
    return room(rng, out, 1.0, 0.25)


def gold(rng):
    out = silence(0.6)
    for i, step in enumerate((13, 15)):
        coin = struck(rng, 0.5, note(step), ((1, 0.8, 0.12), (1.34, 0.25, 0.05), (2.76, 0.5, 0.08), (4.1, 0.25, 0.05)))
        add(out, coin, i * 0.07 + rng.uniform(0, 0.01), 0.8 + 0.2 * i)
    return room(rng, out, 0.5, 0.15)


def level(rng):
    return room(rng, chord(rng, (10, 13), 0.07, 0.8, OPAL, 0.7), 0.8, 0.3)


# ---------- Rocks ----------

def rocks(rng, count):
    """Gems turning to stone: a dry crackle that runs through them, and weight as each settles."""
    out = silence(0.55 + count * 0.055)
    for i in range(count):
        at, pan = i * 0.055, rng.uniform(-0.6, 0.6)
        add(out, thump(0.3, 135 - i * 8, 62 - i * 3, 0.02, 0.06), at, 0.55, pan)
        add(out, stones(rng, 0.4, 14, 320, 2000, 0.07), at, 0.5, pan)
    return room(rng, out, 0.5, 0.12, 2400)


def crumble(rng):
    out = stones(rng, 0.8, 42, 240, 1900, 0.11)
    add(out, thump(0.3, 110, 60, 0.03, 0.07), 0, 0.7)
    t = clock(0.8)
    out += noise(rng, 0.8, 200, 1300) * (np.exp(-t / 0.11) * 0.3)[:, None]
    return room(rng, out, 0.45, 0.1, 2400)


# ---------- Attacks ----------
# Each gem has a noise and a note of its own. Variants lie on neighbouring notes of the scale.

def fire(rng, gem, variant):
    step = (0, 1, -1)[variant]
    if gem == AMETHYST:  # a long shot: glass bowl and a breath going away
        out = struck(rng, 0.34, note(5 + step), scaled(MATERIAL[gem], 0.17), 0.004)
        out += sweep(rng, 0.34, 3600, 700) * (np.exp(-clock(0.34) / 0.07) * 0.5)[:, None]
    elif gem == AQUAMARINE:  # a drop
        out = both(glide(0.12, note(8 + step) * 0.6, note(10 + step), 0.018, 0.022))
        add(out, glide(0.07, note(12 + step), note(14 + step), 0.01, 0.01), 0.022, 0.4)
    elif gem == DIAMOND:  # a chisel
        out = struck(rng, 0.2, note(15 + step), scaled(MATERIAL[gem], 0.09), 0.0006)
        add(out, struck(rng, 0.1, note(5 + step), ((1, 1, 0.012), (2.2, 0.6, 0.007))), 0, 0.9)
    elif gem == EMERALD:  # a hollow pip, then a hiss
        out = struck(rng, 0.22, note(4 + step), scaled(MATERIAL[gem], 0.2), 0.001)
        out += noise(rng, 0.22, 2200, 5200) * (rise(clock(0.22), 0.03) * np.exp(-clock(0.22) / 0.04) * 0.25)[:, None]
    elif gem == OPAL:  # a soft swell
        out = struck(rng, 0.36, note(8 + step), scaled(MATERIAL[gem], 0.15), 0.05)
    elif gem == RUBY:  # a flame leaping
        out = both(glide(0.26, 260, note(-4 + step), 0.03, 0.06)) * 0.8
        out += sweep(rng, 0.26, 700, 2300) * (rise(clock(0.26), 0.02) * np.exp(-clock(0.26) / 0.05) * 0.9)[:, None]
        out = warm(out, 1.8)
    elif gem == SAPPHIRE:  # frost
        out = struck(rng, 0.26, note(12 + step), scaled(MATERIAL[gem], 0.12), 0.002)
        out += sweep(rng, 0.26, 3000, 8500) * (np.exp(-clock(0.26) / 0.035) * 0.35)[:, None]
    else:  # sparks to several creatures
        out = silence(0.2)
        for i in range(3):
            add(out, struck(rng, 0.08, note(10 + step + i * 2), scaled(MATERIAL[gem], 0.045), 0.0006), i * 0.021, 0.8)
        out += noise(rng, 0.2, 3500, 9000) * (np.exp(-clock(0.2) / 0.018) * 0.3)[:, None]
    return out


def hit(rng, gem, variant):
    if gem == AMETHYST:
        out = struck(rng, 0.2, note(3 + variant), ((1, 1, 0.03), (2.3, 0.5, 0.02), (4.1, 0.3, 0.01)))
        out += noise(rng, 0.2, 800, 3000) * (np.exp(-clock(0.2) / 0.012) * 0.6)[:, None]
    elif gem == AQUAMARINE:
        out = silence(0.1)
        for _ in range(3):
            pitch = rng.uniform(900, 1900)
            add(out, glide(0.06, pitch * 0.7, pitch, 0.01, 0.01), rng.uniform(0, 0.02), rng.uniform(0.4, 1))
        out += noise(rng, 0.1, 1500, 5000) * (np.exp(-clock(0.1) / 0.01) * 0.3)[:, None]
    elif gem == DIAMOND:
        out = struck(rng, 0.09, note(13 + variant), ((1, 0.6, 0.01), (1.7, 0.5, 0.008), (2.9, 0.4, 0.006)), 0.0005)
        out += noise(rng, 0.09, 2500, 9000) * (np.exp(-clock(0.09) / 0.005))[:, None]
    elif gem == EMERALD:
        t = clock(0.2)
        out = noise(rng, 0.2, 1100, 3600) * (np.exp(-t / 0.045) * (0.6 + 0.4 * np.sin(2 * np.pi * 47 * t)))[:, None]
        add(out, glide(0.1, 420, 210, 0.02, 0.02), 0, 0.7)
    elif gem == OPAL:
        out = struck(rng, 0.24, note(10 + variant), scaled(MATERIAL[gem], 0.1), 0.006)
    elif gem == RUBY:  # also every burst
        t = clock(0.36)
        out = both(thump(0.36, 170 + 20 * variant, 58, 0.03, 0.08)) * 0.9
        out += noise(rng, 0.36, 180, 1500) * (np.exp(-t / 0.06))[:, None]
        out += stones(rng, 0.36, 8, 600, 2400, 0.08) * 0.2
        out = warm(out, 1.6)
    elif gem == SAPPHIRE:
        out = silence(0.16)
        for _ in range(5):
            add(out, struck(rng, 0.08, rng.uniform(2400, 6500), ((1, 1, 0.008), (1.6, 0.5, 0.005)), 0.0005), rng.exponential(0.012), rng.uniform(0.3, 1))
    else:
        t = clock(0.1)
        out = noise(rng, 0.1, 2800, 8000) * (np.exp(-t / 0.012) * (rng.uniform(size=len(t)) > 0.4))[:, None]
        add(out, struck(rng, 0.08, note(11 + variant), ((1, 1, 0.012), (3, 0.4, 0.008))), 0, 0.7)
    return out


def cast(rng, special, variant):
    """The attack of a special, in the order of CONTENT.md's recipes in the simulation. Weightier than a gem's."""
    step = (0, 1)[variant]
    t = clock(0.42)
    if special == 0:  # Malachite: a quick rattle of hollow pips
        out = silence(0.24)
        for i in range(4):
            add(out, struck(rng, 0.12, note(5 + step + i), scaled(MATERIAL[EMERALD], 0.12)), i * 0.024, 0.9 - 0.1 * i)
    elif special == 1:  # Silver: a blade
        out = struck(rng, 0.42, note(11 + step), ((1, 0.6, 0.08), (1.41, 0.3, 0.06), (2.1, 0.5, 0.07), (3.4, 0.3, 0.04)), 0.004)
        out += sweep(rng, 0.42, 2500, 9000) * (rise(t, 0.03) * np.exp(-t / 0.05) * 0.6)[:, None]
    elif special == 2:  # Star Ruby: a fire that never stops, one lick of it
        out = sweep(rng, 0.42, 380, 760) * (rise(t, 0.14) * rise(0.42 - t, 0.22))[:, None]
        out += noise(rng, 0.42, 1500, 5000) * ((rng.uniform(size=len(t)) > 0.9985) * 1.0)[:, None] * 0.8
    elif special == 3:  # Jade: two wet drops on wood
        out = silence(0.26)
        for i in range(2):
            add(out, glide(0.12, note(6 + step + i) * 0.6, note(7 + step + i), 0.015, 0.03), i * 0.04, 0.8)
            add(out, struck(rng, 0.12, note(5 + step + i), scaled(MATERIAL[EMERALD], 0.12)), i * 0.04, 0.6)
    elif special == 4:  # Red Crystal: a high singing dart
        out = struck(rng, 0.42, note(10 + step), ((1, 1, 0.09), (1.5, 0.6, 0.08), (2, 0.4, 0.06)), 0.01)
        out += sweep(rng, 0.42, 1500, 6000) * (np.exp(-t / 0.05) * 0.5)[:, None]
    elif special == 5:  # Blood Stone: a heavy heartbeat of fire
        out = both(thump(0.42, 200, 62, 0.03, 0.09))
        out += sweep(rng, 0.42, 1300, 300) * (np.exp(-t / 0.06) * 0.9)[:, None]
        out = warm(out, 2.2)
    elif special == 6:  # Black Opal: a dark bell that swells
        out = struck(rng, 0.42, note(1 + step), ((1, 1, 0.12), (1.006, 1, 0.12), (2, 0.4, 0.1), (3.01, 0.3, 0.07)), 0.03)
        out += struck(rng, 0.42, note(11 + step), ((1, 0.25, 0.06),), 0.06)
    elif special == 7:  # Dark Emerald: a club
        out = struck(rng, 0.42, note(0 + step), ((1, 1, 0.07), (2.8, 0.6, 0.03), (5.1, 0.3, 0.015)))
        out += noise(rng, 0.42, 400, 2200) * (np.exp(-t / 0.018) * 0.8)[:, None]
    elif special == 8:  # Gold: a rich low bell with a coin in it
        out = struck(rng, 0.42, note(3 + step), ((1, 1, 0.12), (2, 0.6, 0.1), (3, 0.5, 0.08), (4.2, 0.35, 0.05)))
        out += struck(rng, 0.42, note(13 + step), ((1, 0.35, 0.05), (2.76, 0.2, 0.03)))
    elif special == 9:  # Pink Diamond: a chisel with a ring behind it
        out = struck(rng, 0.42, note(12 + step), scaled(MATERIAL[DIAMOND], 0.18), 0.0008)
        out += struck(rng, 0.42, note(5 + step), ((1, 0.9, 0.02), (2.2, 0.5, 0.012)), 0.0008)
    elif special == 10:  # Uranium: a low buzz that breathes
        buzz = sum(np.sin(2 * np.pi * note(-5 + step) * k * t + k) / k for k in (2, 3, 4, 5, 6, 8))
        out = both(buzz * rise(t, 0.08) * rise(0.42 - t, 0.25) * (0.6 + 0.4 * np.sin(2 * np.pi * 24 * t)))
    elif special == 11:  # Yellow Sapphire: a small sun
        out = struck(rng, 0.42, note(8 + step), scaled(MATERIAL[TOPAZ], 0.25), 0.008)
        out += both(glide(0.42, 300, note(-2), 0.04, 0.07)) * 0.8
    elif special == 13:  # Stone of God: a high bell and its low octave, with light going away
        out = struck(rng, 0.42, note(10 + step), ((1, 1, 0.12), (2, 0.5, 0.1), (3, 0.35, 0.07), (5.404, 0.12, 0.03)), 0.0015)
        out += struck(rng, 0.42, note(0 + step), ((1, 0.9, 0.1), (2, 0.4, 0.07)), 0.003)
        out += sweep(rng, 0.42, 7000, 2500) * (np.exp(-t / 0.05) * 0.3)[:, None]
    else:  # Tourmaline: water with lightning in it
        out = both(glide(0.42, note(5 + step), note(12 + step), 0.05, 0.05))
        out += noise(rng, 0.42, 3000, 9000) * (np.exp(-t / 0.05) * (rng.uniform(size=len(t)) > 0.8))[:, None] * 0.6
    return out


# ---------- What hits do ----------

# Glass that rings in the key: octaves, a fifth, and only a trace of the bar's own overtone.
GLASS = ((1, 1, 1.0), (2, 0.42, 0.7), (3, 0.24, 0.45), (4, 0.16, 0.35), (5.404, 0.05, 0.12))
# The notes of each size, low to high, by variant. Only D, A and G, which sit on any chord of the music.
CRIT_NOTES = (
    ((13,), (15,), (12,), (13,)),
    ((10, 13), (8, 12), (10, 15)),
    ((5, 8, 10, 15), (5, 8, 13, 15)),
)


def crit(rng, size, variant):
    """A critical hit: a crack with weight behind it, then glass that rings. Longer, lower and richer by size."""
    seconds = (0.42, 0.62, 1.25)[size]
    t = clock(seconds)
    out = silence(seconds)
    # The crack: a click that is over in a few milliseconds, and a second one behind it from the middle size on.
    for i in range(size + 1):
        crack = noise(rng, 0.09, 1500 - 350 * size, 7500) * np.exp(-clock(0.09) / (0.005 + 0.003 * size))[:, None]
        add(out, crack, i * 0.017, (1.25, 0.85, 0.7)[i])
    # Its weight: a short knock that speaks on small speakers too, and for the great one a drop underneath.
    add(out, struck(rng, 0.2, note((3, 1, 0)[size]), ((1, 1, 0.022 + 0.012 * size), (2.1, 0.5, 0.014), (3.3, 0.25, 0.008)), 0.0006), 0, (0.5, 0.95, 1.3)[size])
    add(out, thump(min(seconds, 0.5), 260 - 40 * size, 95 - 22 * size, 0.018 + 0.006 * size, 0.04 + 0.035 * size), 0, (0.7, 1.2, 1.9)[size])
    # The ring, a little after the crack so that the two don't mask each other.
    for i, step in enumerate(CRIT_NOTES[size][variant]):
        long = (0.085, 0.13, 0.26)[size]
        ring = struck(rng, seconds - 0.012, note(step), tuple((ratio, level, decay * long) for ratio, level, decay in GLASS), 0.0015)
        add(out, ring, 0.006 + i * 0.006, (0.75, 0.45, 0.36)[size] * 0.92 ** i)
    if size > 0:
        out += glitter(rng, seconds, 5 + 9 * size, 13, 21, 0.07 + 0.12 * size, 0.05) * (0.1 + 0.05 * size)
    return warm(out * rise(seconds - t, seconds * 0.3)[:, None], 1.5)


def crit_kill(rng):
    """Under a critical hit that kills: a low D that drops away."""
    out = both(thump(0.7, 150, 73.4, 0.03, 0.16))
    out += struck(rng, 0.7, note(0), ((1, 0.7, 0.16), (2, 0.3, 0.1), (3, 0.12, 0.06)), 0.004) * 0.7
    return warm(out, 1.8)


def stun(rng):
    t = clock(0.45)
    wobble = np.sin(2 * np.pi * note(6) * t + 2.2 * np.sin(2 * np.pi * 11 * t)) * np.exp(-t / 0.12)
    out = both(wobble) * 0.7
    add(out, struck(rng, 0.3, note(2), ((1, 1, 0.05), (2.8, 0.4, 0.02))), 0, 0.9)
    return out


def storm(rng):
    """A whirl of water with a crack at the front."""
    t = clock(0.9)
    out = sweep(rng, 0.9, 600, 2600) * (rise(t, 0.12) * rise(0.9 - t, 0.5) * (0.65 + 0.35 * np.sin(2 * np.pi * 9 * t)))[:, None]
    out += noise(rng, 0.9, 1500, 7000) * (np.exp(-t / 0.02) * 0.9)[:, None]
    out += glitter(rng, 0.9, 12, 9, 15, 0.3, 0.05) * 0.25
    return out


def burn(rng):
    t = clock(0.9)
    out = sweep(rng, 0.9, 250, 900, 2.0) * (rise(t, 0.05) * np.exp(-t / 0.3))[:, None]
    for _ in range(26):
        out = add(out, noise(rng, 0.02, 1200, 5000) * np.exp(-clock(0.02) / 0.003)[:, None], rng.uniform(0.02, 0.8), rng.uniform(0.2, 0.8))
    add(out, thump(0.3, 150, 60, 0.04, 0.09), 0, 0.8)
    return out


def shatter(rng):
    """A creature breaking: the body of a kill, under the note of the streak."""
    out = both(thump(0.4, 210, 80, 0.02, 0.05)) * 0.7
    out += stones(rng, 0.4, 14, 700, 3200, 0.05) * 0.6
    out += noise(rng, 0.4, 900, 4000) * (np.exp(-clock(0.4) / 0.018) * 0.5)[:, None]
    return out


def streak(rng, step):
    return struck(rng, 0.9, note(step), ((1, 1, 0.16), (2, 0.25, 0.12), (2.756, 0.3, 0.07), (5.4, 0.12, 0.03)), 0.001)


def swarm(rng):
    """A bed of tiny impacts for when there are too many to play one by one. Loops: it ends as it begins."""
    seconds = 4.0
    out = silence(seconds)
    for _ in range(900):
        gem = int(rng.integers(0, 3))
        at = rng.uniform(0, seconds)
        if gem == 0:
            grain = struck(rng, 0.09, note(int(rng.integers(8, 18))), ((1, 1, 0.012), (2.76, 0.3, 0.007)), 0.001)
        elif gem == 1:
            grain = noise(rng, 0.05, 900, 5200) * np.exp(-clock(0.05) / 0.008)[:, None]
        else:
            grain = struck(rng, 0.09, note(int(rng.integers(0, 8))), ((1, 1, 0.018), (2.8, 0.4, 0.008)), 0.001)
        start = int(at * RATE)
        where = (start + np.arange(len(grain))) % len(out)
        out[where] += grain * rng.uniform(0.2, 1)
    return out


# ---------- Waves ----------

def horn(rng, seconds, frequency, attack=0.12, bright=1.0):
    """A soft low horn: harmonics that open as it gets louder."""
    t = clock(seconds)
    swell = rise(t, attack) * rise(seconds - t, seconds * 0.55)
    out = silence(seconds)
    for side, shift in enumerate((0.9985, 1.0015)):
        for k in range(1, 13):
            # The fifth harmonic is a major third, which would brighten the key's minor chords into a clash.
            if k % 5 == 0:
                continue
            openness = swell ** (1 + 0.28 * k / bright)
            out[:, side] += np.sin(2 * np.pi * frequency * k * shift * t + rng.uniform(0, 6)) * openness / k ** 1.25
    return out


def wave(rng):
    out = silence(2.2)
    add(out, horn(rng, 1.7, note(-5)), 0, 0.9, -0.2)
    add(out, horn(rng, 1.5, note(-2), 0.16), 0.09, 0.8, 0.25)
    add(out, thump(1.0, 130, 36.7, 0.05, 0.28), 0, 2.2)
    out += stones(rng, 2.2, 10, 200, 700, 0.1) * 0.3
    return room(rng, out, 1.6, 0.35, 2600)


def wave_end(rng):
    out = chord(rng, (6, 8, 9, 11), 0.085, 1.9, AMETHYST, 1.2)
    add(out, under(rng, 1, 1.9, 0.1), 0, 0.7)
    return room(rng, out, 1.6, 0.35)


def boss(rng):
    """Something very heavy sets foot on the board: three steps in the ground and a call."""
    seconds = 3.4
    out = silence(seconds)
    for i, at in enumerate((0, 0.42, 0.84)):
        add(out, thump(1.2, 120, 34, 0.05, 0.3), at, 2.6 + i * 0.7)
        add(out, stones(rng, 0.8, 22, 180, 900, 0.14), at, 0.5 + 0.15 * i)
    for step, pan in ((-10, 0), (-5, -0.3), (-2, 0.3)):
        add(out, horn(rng, 2.4, note(step), 0.22, 1.5), 0.84, 1.0, pan)
    add(out, horn(rng, 2.0, midi(58), 0.5, 1.2), 1.1, 0.35)
    return room(rng, warm(out, 1.7), 2.2, 0.35, 2200)


def boss_death(rng):
    seconds = 3.6
    out = silence(seconds)
    add(out, thump(2.0, 170, 30, 0.09, 0.55), 0, 3.2)
    add(out, stones(rng, 2.4, 130, 170, 1600, 0.45), 0.02, 1.0)
    t = clock(seconds)
    out += sweep(rng, seconds, 2600, 160, 2.2) * (np.exp(-t / 0.5) * 1.0)[:, None]
    # The weight goes, and light comes out.
    add(out, chord(rng, (5, 8, 10, 12, 15), 0.05, 2.8, DIAMOND, 2.0), 0.35, 0.5)
    add(out, under(rng, -5, 2.8, 0.2), 0.35, 0.9)
    out += glitter(rng, seconds, 70, 10, 20, 0.9, 0.12) * 0.25
    return room(rng, out, 2.2, 0.35)


def finale(rng):
    seconds = 4.4
    out = silence(seconds)
    for i, (step, pan) in enumerate(((-10, 0), (-7, -0.4), (-5, 0.4), (-3, -0.2), (0, 0.2))):
        add(out, horn(rng, 3.4 - i * 0.2, note(step), 0.35, 1.7), i * 0.2, 1.0, pan)
        add(out, thump(1.2, 130, 36.7, 0.05, 0.32), i * 0.2, 1.4 + i * 0.3)
    add(out, chord(rng, (5, 8, 10, 13), 0.04, 3.0, DIAMOND, 2.0), 1.0, 0.5)
    t = clock(seconds)
    out += sweep(rng, seconds, 300, 5000) * (rise(t, 1.0) * np.exp(-np.maximum(t - 1.0, 0) / 0.5) * 0.35)[:, None]
    return room(rng, warm(out, 1.5), 2.4, 0.35, 3200)


def leak(rng):
    """Glass cracks, and two notes a semitone apart fall. The only sound in the game that is out of tune with itself."""
    seconds = 1.1
    t = clock(seconds)
    out = silence(seconds)
    add(out, struck(rng, 0.5, 2330, ((1, 1, 0.05), (1.47, 0.8, 0.04), (2.09, 0.7, 0.03), (2.56, 0.5, 0.02)), 0.0005), 0, 0.7)
    out += noise(rng, seconds, 1500, 8000) * (np.exp(-t / 0.02) * 0.8)[:, None]
    for start, level in ((midi(69), 1.0), (midi(70), 1.0), (midi(57), 0.7)):
        tone = glide(seconds, start, start * 0.63, 0.35, 0.3, 0.004)
        add(out, np.tanh(tone * 2.5), 0.015, 0.55 * level)
    add(out, thump(0.9, 160, 41, 0.08, 0.25), 0, 1.8)
    return room(rng, out, 0.8, 0.2, 3000)


def scored(rng):
    """The end of a won run, on F, the key's bright side."""
    seconds = 4.6
    out = silence(seconds)
    for i, step in enumerate((1, 3, 6, 8, 9, 11, 13, 16)):
        add(out, struck(rng, 3.2, note(step), scaled(MATERIAL[DIAMOND if i % 2 else AMETHYST], 2.0)), i * 0.12, 0.9, (i % 3 - 1) * 0.5)
    for step in (-9, -4, -2, 1):
        add(out, horn(rng, 3.2, note(step), 0.4, 1.0), 0.9, 0.55, step * 0.05)
    add(out, thump(1.2, 150, 43.65, 0.05, 0.35), 0.96, 2.0)
    out += glitter(rng, seconds, 60, 11, 21, 1.4, 0.14) * 0.22
    return room(rng, out, 2.4, 0.4)


def lost(rng):
    """Falls by steps to the low D and stays there."""
    seconds = 4.2
    out = silence(seconds)
    for i, step in enumerate((5, 4, 2, 1, 0)):
        add(out, struck(rng, 2.4, note(step), scaled(MATERIAL[AMETHYST], 1.6, 0.8), 0.006), i * 0.3, 0.9 - i * 0.05, 0.3 - i * 0.15)
    add(out, horn(rng, 2.8, note(-10), 0.5, 0.8), 1.2, 1.1)
    add(out, thump(1.4, 90, 36.7, 0.06, 0.4), 1.2, 1.6)
    out += stones(rng, seconds, 30, 200, 900, 0.9) * 0.25
    return room(rng, out, 2.4, 0.4, 2600)


# ---------- The page itself ----------

def hover(rng):
    return struck(rng, 0.09, note(13), ((1, 1, 0.012), (2.76, 0.2, 0.006)), 0.003)


def click(rng):
    out = struck(rng, 0.16, note(8), ((1, 1, 0.022), (2.76, 0.35, 0.012), (5.4, 0.15, 0.006)), 0.0008)
    add(out, struck(rng, 0.1, note(0), ((1, 1, 0.012), (2.1, 0.4, 0.007))), 0, 0.8)
    return room(rng, out, 0.2, 0.08)


def refuse(rng):
    """Two muffled knocks, the second lower. No ring at all, which nothing else that answers the player lacks."""
    out = silence(0.42)
    for at, step, gain in ((0, 1, 0.85), (0.105, -1, 1)):
        add(out, struck(rng, 0.3, note(step), ((1, 1, 0.045), (2, 0.4, 0.03), (3.1, 0.22, 0.012)), 0.003), at, gain)
    return room(rng, filtered(out, "lowpass", 1700), 0.2, 0.08, 1500)


# ---------- The lists ----------

GEMS = range(8)
BATTLE = {
    **{f"fire-{gem}-{v}": (fire, gem, v) for gem in GEMS for v in range(3)},
    **{f"cast-{special}-{v}": (cast, special, v) for special in range(14) for v in range(2)},
    **{f"hit-{gem}-{v}": (hit, gem, v) for gem in GEMS for v in range(2)},
    **{f"{make.__name__}-{v}": (make,) for make in (stun, storm, burn) for v in range(2)},
    **{f"crit-{size}-{v}": (crit, size, v) for size in range(3) for v in range(len(CRIT_NOTES[size]))},
    "crit-kill": (crit_kill,),
    **{f"shatter-{v}": (shatter,) for v in range(3)},
    # Three octaves; the game shifts these to the notes between.
    **{f"streak-{step}": (streak, step) for step in (7, 12, 17)},
}
LOOPS = {"swarm": (swarm,)}
MOMENTS = {
    **{f"thud-{v}": (thud,) for v in range(3)},
    **{f"ring-{gem}-{high}": (ring, gem, high) for gem in GEMS for high in range(2)},
    **{f"rocks-{count}": (rocks, count) for count in (1, 3, 4)},
    **{f"crumble-{v}": (crumble,) for v in range(3)},
    **{f"gold-{v}": (gold,) for v in range(2)},
    **{make.__name__.replace("_", "-"): (make,) for make in (
        hover, click, refuse, keep, combine_gather, combine_chord, special_gather, special_chord, divine_chord, downgrade, upgrade,
        chances, level, wave, wave_end, boss, boss_death, finale, leak, scored, lost)},
}
