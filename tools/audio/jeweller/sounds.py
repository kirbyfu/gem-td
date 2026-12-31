"""What each sound of Jeweller is made of: recordings of glass, small metal, stone, wood and instruments, cut, tuned and layered.

Most are three layers: a hard start (a latch, a click, stone on wood), a body that rings, and a tail. A sound is a function of
a seeded generator and its values in the tables at the end. Tuned layers are given as MIDI numbers of D major, those of effects of the
pentatonic D E F# A B. The room is added by the game; only the biggest moments bring a hall of their own.
"""

import json
import subprocess
from functools import cache
from pathlib import Path

import numpy as np
from scipy import signal

from dsp import RATE, add, clock, filtered, loudness_db, room, silence

HERE = Path(__file__).resolve().parent
SOURCES = json.loads((HERE / "sources.json").read_text())
SCALE = (0, 2, 4, 7, 9)


def step(n):
    """MIDI number of a step of the pentatonic; 0 is the D above middle C. The same as `pitch` in the game's effects.ts."""
    return 62 + SCALE[n % 5] + 12 * (n // 5)


@cache
def recording(name):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(HERE / "sources" / f"{name}.ogg"), "-ac", "1", "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, "<f4").astype(float)


def faster(x, rate):
    """Played faster, and so higher, without the highs that would fold back."""
    if abs(rate - 1) < 1e-4:
        return x
    padded = np.concatenate([x, np.zeros(RATE // 10)])
    return signal.resample(padded, int(len(padded) / rate))[:int(len(x) / rate)]


def take(name, to=None, db=0.0, rate=1.0, start=0.0, length=None, attack=0.0, decay=None, low=None, high=None):
    """A layer, brought to one loudness before `db`. `to` tunes it to a MIDI number; `decay` is the time to a third."""
    x = recording(name)
    if to is not None:
        rate = 2 ** ((to - SOURCES[name]["midi"]) / 12)
    x = faster(x, rate)[int(start * RATE):]
    if length is not None:
        x = x[:int(length * RATE)]
    x = x.copy()
    if low is not None:
        x = filtered(x, "highpass", low)
    if high is not None:
        x = filtered(x, "lowpass", high)
    t = np.arange(len(x)) / RATE
    if decay is not None:
        x *= np.exp(-t / decay)
    if attack > 0:
        x *= np.minimum(1, t / attack) ** 1.5
    elif start > 0:
        x[:96] *= np.linspace(0, 1, 96)
    end = min(len(x), RATE // 100)
    x[-end:] *= np.linspace(1, 0, end)
    # By loudness, except that a click may not be driven far beyond what rings.
    level = 10 ** ((-20 - loudness_db(np.stack([x, x], axis=1))) / 20)
    return x * min(level, 1.2 / np.abs(x).max()) * 10 ** (db / 20)


def layers(seconds, *parts):
    """Each part is a sound, or (sound, at seconds, pan)."""
    out = silence(seconds)
    for part in parts:
        sound, at, pan = part if isinstance(part, tuple) else (part, 0, 0)
        add(out, sound, at, 1, pan)
    return out


def swelled(x, seconds):
    t = np.arange(len(x)) / RATE
    return x * np.minimum(1, t / seconds) ** 2


# ---------- Attacks: each gem type is another material ----------

def fire(rng, kind, turn):
    """Short and soft: they are heard a thousand times. Amethyst a crystal bell, Aquamarine a drop, Diamond a hard click under the
    highest ping, Emerald a breath from a bottle, Opal a rubbed glass, Ruby a spring and hot metal, Sapphire thin ice, Topaz a ring."""
    high = (step(12), step(13), step(14))[turn]
    return [
        lambda: layers(0.5, take("crystal", high, decay=0.13), (take("swish", rate=0.8, db=-7), 0.0, 0), take("tick", rate=1.4, db=-9)),
        lambda: layers(0.36, take(f"drop-{turn + 1}", rate=(1.5, 1.3, 1.15)[turn]), (take("ping", high + 2, db=-15, decay=0.06), 0.03, 0)),
        lambda: layers(0.4, take("clack", rate=1.7, db=-3, decay=0.05), take("ping", step((15, 16, 14)[turn]), db=-4, decay=0.08), take("tick", rate=2, db=-7)),
        lambda: layers(0.45, take("hiss", rate=1.5, start=0.1 + turn * 0.2, length=0.3, attack=0.03, decay=0.08, high=3200, db=-1), take("drop-2", rate=(0.62, 0.7, 0.56)[turn], db=-3),
                       take("glass-low", (step(3), step(4), step(2))[turn], db=-8, decay=0.12)),
        lambda: layers(0.45, take("rub", step((6, 7, 8)[turn]), start=0.3 + 0.4 * turn, length=0.36, attack=0.035, decay=0.1), take("ping", step(11 + turn), db=-15, decay=0.1)),
        lambda: layers(0.45, take("plonk", rate=(0.85, 0.95, 0.76)[turn], decay=0.12), take("sizzle", rate=1.3, start=0.05 * turn, decay=0.1, db=-6), take("ratchet", rate=1.6, decay=0.04, db=-12)),
        lambda: layers(0.4, take("ice-1", rate=(1.6, 1.8, 1.45)[turn], decay=0.09), take("ping", step((9, 10, 11)[turn]), db=-5, decay=0.09), take("swish", rate=1.4, db=-9)),
        lambda: layers(0.5, take("glock-84", step((8, 9, 7)[turn]), decay=0.12), take("coins", rate=1.3, db=-8, decay=0.05), take("case-4", rate=1.3, db=-5)),
    ][kind]()


def cast(rng, special, turn):
    """Specials keep the material of their voice, with more weight and something of their own."""
    up = turn * 1
    return [
        # Malachite: a handful of beads thrown all round.
        lambda: layers(0.6, take("beads", rate=1.3, start=0.4 + turn, length=0.35, decay=0.12, db=-3), take("chime-66", step(3 + up), decay=0.16, db=-3), take("hiss", rate=1.4, length=0.3, attack=0.02, decay=0.08, high=3600, db=-6)),
        # Silver: struck silver.
        lambda: layers(0.6, take("ice-2", rate=1.3, decay=0.1, db=-4), take("glock-91", step(11 + up), decay=0.16), take("anvil", rate=1.5, decay=0.06, db=-7)),
        # Star Ruby: a small furnace.
        lambda: layers(0.6, take("quench", rate=0.85, start=0.05 * turn, decay=0.16), take("plonk", rate=0.6, decay=0.12, db=-3), take("sizzle", rate=1.1, decay=0.14, db=-6)),
        # Jade: a deep drop.
        lambda: layers(0.6, take(f"drop-{3 - turn}", rate=0.75), take("chime-74", step(4 + up), decay=0.13, db=-5), (take("drop-1", rate=1.7, db=-9), 0.09, 0)),
        # Red Crystal: two crystals, upwards.
        lambda: layers(0.6, take("crystal", step(10 + up), decay=0.1), (take("crystal", step(13 + up), decay=0.13, db=-2), 0.055, 0), take("swish", rate=0.7, db=-6)),
        # Blood Stone: a heavy blow with sparks.
        lambda: layers(0.65, take("frame-muted", rate=0.8), take("quench", rate=0.75, start=0.04 * turn, decay=0.14, db=-2), take("shatter-1", rate=0.9, decay=0.08, db=-8)),
        # Black Opal: a low glass.
        lambda: layers(0.6, take("rub", step(3 + up), start=0.5, length=0.5, attack=0.03, decay=0.16), take("bowl", step(5 + up), decay=0.16, db=-5)),
        # Dark Emerald: a dull heavy bottle.
        lambda: layers(0.6, take("glass-low", step(1 + up), decay=0.16), take("frame-muted", rate=1.1, db=-3), take("hiss", rate=1.1, length=0.3, attack=0.02, decay=0.1, high=2600, db=-6)),
        # Gold: coins and a rich little bell.
        lambda: layers(0.6, take("coin", rate=1.05 + 0.1 * turn, decay=0.09, db=-3), take("glock-79", step(7 + up), decay=0.18)),
        # Pink Diamond: the hardest click.
        lambda: layers(0.55, take("glass-hard", rate=1.35, decay=0.07, db=-2), take("ping", step(15 + up), decay=0.1, db=-3), take("clack", rate=1.4, decay=0.05, db=-6)),
        # Uranium: something winds down in a brass case.
        lambda: layers(0.6, take("ratchet", rate=0.8, start=0.1 * turn, decay=0.12, db=-2), take("sizzle", rate=0.8, decay=0.15, db=-5), take("bell", step(16 + up), decay=0.1, db=-10)),
        # Yellow Sapphire: ice and a clear chime.
        lambda: layers(0.6, take("ice-1", rate=1.1, decay=0.11, db=-2), take("chime-86", step(8 + up), decay=0.16, db=-1), take("triangle-short", rate=1.1, decay=0.07, db=-9)),
        # Tourmaline: a drop that splits.
        lambda: layers(0.55, take("drop-1", rate=1.1), (take("clink", rate=1.2, decay=0.1, db=-5), 0.05, 0.2), (take("ping", step(11 + up), decay=0.09, db=-6), 0.05, 0)),
        # Stone of God: a bell, far off, and stone under it.
        lambda: layers(1.0, take("tubular-74", step(5), decay=0.28), take("bassdrum", rate=1.1, decay=0.2, db=-3), take("glass-hard", decay=0.06, db=-6), take("ping", step(13 + up), decay=0.2, db=-8)),
    ][special]()


def hit(rng, kind, turn):
    """Drier and lower than the attacks, so that the two are told apart."""
    up = turn * 0.12
    return [
        lambda: layers(0.3, take("glass-low", rate=1.7 + up, decay=0.05), take("metal-1", rate=1.5 + up, decay=0.05, db=-4)),
        lambda: layers(0.3, take("drop-3", rate=0.85 + up, decay=0.09), take("metal-1", rate=2, decay=0.03, db=-10)),
        lambda: layers(0.3, take("glass-hard", rate=1.4 + up, decay=0.045), take("metal-2", rate=1.7, decay=0.04, db=-7)),
        lambda: layers(0.35, take("quench", rate=0.9 + up, start=0.05, attack=0.004, decay=0.07, high=4200), take("case-2", rate=1.2, db=-5)),
        lambda: layers(0.3, take("glass-dull", rate=1.6 + up, decay=0.06), take("case-5", rate=1.7, db=-8)),
        lambda: layers(0.45, take("frame-muted", rate=0.75 + up), take("quench", rate=0.8, decay=0.1, db=-4), take("ice-2", rate=0.8 + up, decay=0.06, db=-8)),
        lambda: layers(0.3, take("ice-2", rate=1.5 + up, decay=0.05), take("ice-1", rate=1.2, decay=0.05, db=-3), take("metal-1", rate=1.4, decay=0.03, db=-9)),
        lambda: layers(0.3, take("coins", rate=1.4 + up, decay=0.06), take("case-3", rate=1.4, db=-3)),
    ][kind]()


# ---------- Critical hits, kills and what else comes in crowds ----------

def crit(rng, size, turn):
    if size == 0:  # A stone cuts: a snap and a small ping.
        return layers(0.4, take("glass-hard", rate=1.5 + turn * 0.08, decay=0.05, low=900), take("clack", rate=1.3, decay=0.05, db=-6, low=900), take("ping", step((11, 12, 13, 14)[turn]), decay=0.1, db=-4))
    if size == 1:  # A crack with weight.
        note = step((8, 10, 9)[turn])
        return layers(0.8, take("glass-hard", rate=1.05, decay=0.08, low=700), take("bassdrum", rate=1.3, decay=0.12, db=-3), take("metal-2", rate=0.9 + turn * 0.1, decay=0.1, db=-10, low=2000),
                      take("crystal", note, decay=0.2, db=-2), take("glock-91", note + 12, decay=0.15, db=-9))
    # A blow that splits a stone and rings on.
    return layers(1.9, take("glass-hard", rate=0.8, decay=0.1), take("bassdrum", rate=1.05, decay=0.22, db=0), take("shatter-2", rate=1.05 + turn * 0.12, decay=0.3, db=-5), take("clack", rate=0.7, db=-4),
                  (take("crystal", step(5), db=-3, decay=0.5), 0.01, -0.2), (take("crystal", step(8 if turn else 9), db=-4, decay=0.5), 0.02, 0.2), (take("bowl", step(0), db=-5, decay=0.6), 0, 0), (take("glock-96", step(15), db=-9, decay=0.35), 0.03, 0))


def crit_kill(rng):
    return layers(0.6, take("bassdrum", rate=0.95, decay=0.14), take("frame", rate=0.7, decay=0.1, db=-4), take("case-1", rate=0.7, db=-4))


def streak(rng, n):
    """A kill's note: a music box with a glockenspiel in it, which climbs with the streak."""
    note = step(n)
    box = min((74, 79, 81, 84, 86, 93, 95, 98, 100, 102), key=lambda one: abs(one - note))
    bar = min((79, 84, 91, 96, 103), key=lambda one: abs(one - note))
    return layers(0.9, take(f"box-{box}", note, decay=0.35), take(f"glock-{bar}", note, decay=0.22, db=-6))


def shatter(rng, turn):
    """A clockwork falls apart: a plate, a wheel that runs out, loose parts."""
    return layers(0.75, take("metal-2", rate=(1.05, 1.2, 0.92)[turn], decay=0.2), take("ratchet", rate=1.5, start=0.2 * turn, decay=0.09, db=-6), take("shatter-1", rate=1.3, decay=0.07, db=-8),
                  (take("coins", rate=0.95 + turn * 0.12, db=-5), 0.1 + 0.02 * turn, 0), (take("metal-1", rate=1.3 + 0.15 * turn, db=-9, decay=0.2), 0.22, 0))


def stun(rng, turn):
    """A latch falls, and a glass trembles."""
    bell = [(take("glass-high", step(9 + turn), db=-6 - 3 * i, decay=0.06), 0.02 + i * 0.045, 0) for i in range(5)]
    return layers(0.6, take("latch", rate=0.9), take("case-3", rate=0.9, db=-1), *bell)


def storm(rng, turn):
    """Lightning: a spring runs off and glass answers all the way up."""
    notes = [(take("crystal", step(7 + i * 2 + turn), db=-6, decay=0.09), 0.03 * i, (i - 2) * 0.2) for i in range(5)]
    return layers(0.9, take("winding", rate=2.2, start=0.3 + 0.4 * turn, length=0.4, decay=0.15, db=-3), take("ice-2", rate=1.05, decay=0.13), take("triangle", rate=1.02, decay=0.2, db=-9), *notes)


def burn(rng, turn):
    return layers(0.95, take("quench", rate=0.65, start=0.05 * turn, decay=0.24), take("bassdrum-soft", rate=1.0, decay=0.2, db=-2), take("sizzle", rate=0.9, decay=0.3, db=-5))


def gold(rng, turn):
    return layers(0.9, take("coin", rate=1.0 + 0.12 * turn, decay=0.3), (take("coins", rate=1.15), 0.05, 0), (take("glock-91", step(12), decay=0.2, db=-5), 0.02, 0), (take("glock-91", step(13), decay=0.25, db=-5), 0.09, 0))


def swarm(rng, seconds):
    """Many tiny impacts far off, for those that have no room of their own. Repeats without a seam, as what sticks out at the end goes on at the start."""
    out = np.zeros(int(seconds * RATE))
    kinds = [take(name, rate=rate, decay=0.04, low=900) for name in ("drop-3", "ice-1", "coins", "glass-hard", "metal-1", "clack", "tick") for rate in (1.3, 1.6, 2.0)]
    for _ in range(420):
        sound = kinds[rng.integers(len(kinds))][:RATE // 4] * rng.uniform(0.2, 1)
        at = rng.integers(len(out))
        np.add.at(out, (at + np.arange(len(sound))) % len(out), sound)
    return np.stack([out, out], axis=1)


# ---------- Building ----------

def seat(rng, turn):
    """A mount is set down on the board."""
    return layers(0.45, take(f"stone-wood-{turn + 1}", rate=0.9, db=-1), take(f"case-{turn + 1}", rate=0.85), take("piece", rate=0.8, db=-5), (take("ratchet", rate=1.3, decay=0.03, db=-13), 0.07, 0))


def ring(rng, kind, high):
    """The stone that was set, struck once. Recorded on D5+A or an octave and more above, and shifted by the game."""
    note = step(9 if high else 7)
    name = lambda options: min(options, key=lambda one: abs(SOURCES[one]["midi"] - note))
    bars, chimes = name(["glock-79", "glock-84", "glock-91"]), name(["chime-74", "chime-76", "chime-81", "chime-86"])
    return [
        lambda: layers(1.5, take("crystal", note, decay=0.45), take(chimes, note, decay=0.5, db=-8)),
        lambda: layers(1.5, take("drop-2", rate=1.1, db=-2), (take("glass-high", note, decay=0.4), 0.03, 0), (take("drop-1", rate=1.6, db=-8), 0.16, 0.3)),
        lambda: layers(1.5, take("ping", note + 12, decay=0.35), take("ping", note, decay=0.4, db=-4), take("clack", rate=1.6, decay=0.04, db=-5)),
        lambda: layers(1.5, take("glass-low", note - 12, decay=0.35), take(chimes, note, decay=0.4, db=-5), take("hiss", rate=1.3, length=0.3, attack=0.02, decay=0.1, high=3400, db=-9)),
        lambda: layers(1.7, take("rub", note, length=1.4, attack=0.06, decay=0.5), take("crystal", note + 12, decay=0.3, db=-12)),
        lambda: layers(1.6, take("bowl", note, decay=0.45), take("tubular-86", note, decay=0.4, db=-7), take("sizzle", rate=1.2, decay=0.12, db=-9)),
        lambda: layers(1.5, take("ice-1", rate=1.5, decay=0.08, db=-4), take(chimes, note, decay=0.45), take("ping", note + 7, decay=0.2, db=-10)),
        lambda: layers(1.5, take(bars, note, decay=0.5), take("coins", rate=1.2, decay=0.06, db=-8)),
    ][kind]()


def rocks(rng, count):
    parts = [(take("push", rate=1.2, decay=0.25, db=-6), 0, 0)]
    for i in range(count):
        parts += [(take(("rock-1", "rock-2")[i % 2], rate=rng.uniform(0.85, 1.15), decay=0.18), i * 0.07 + rng.uniform(0, 0.02), rng.uniform(-0.5, 0.5)),
                  (take(f"stone-wood-{i % 3 + 1}", rate=rng.uniform(0.7, 0.9), db=-2), i * 0.07, 0)]
    return layers(0.8 + 0.07 * count, *parts)


def crumble(rng, turn):
    return layers(1.0, take(("rock-1", "rock-2", "rock-1")[turn], rate=(1.1, 1.05, 0.85)[turn], decay=0.25), take("rocks", rate=1.2, start=0.4 + turn * 0.9, length=0.8, attack=0.01, decay=0.3, db=-3),
                  (take("pebble", rate=0.9 + 0.1 * turn, db=-7), 0.2, 0.3), (take("pebble", rate=1.2, db=-11), 0.36, -0.3))


def keep(rng):
    """The mount locks, and the stone answers with a fifth."""
    return layers(1.8, take("latch", rate=0.8, db=-2), take("case-2", rate=0.8, db=0), (take("chime-74", 74, decay=0.6), 0.03, -0.15), (take("chime-81", 81, decay=0.6, db=-2), 0.09, 0.15), take("harp-62", 62, decay=0.6, db=-2), (take("glock-91", 86, decay=0.3, db=-10), 0.09, 0))


def downgrade(rng):
    return layers(1.4, take("ratchet", rate=0.7, decay=0.15, db=-6), take("latch", rate=0.8, db=-3), take("chime-81", 81, decay=0.35), (take("chime-76", 78, decay=0.35), 0.11, 0), (take("chime-74", 74, decay=0.5), 0.22, 0))


# Seconds to the flash, as `flash` in the look's framing.ts.
GATHER, SPECIAL_GATHER = 0.3, 0.6


def hushed(x, flash):
    """Breathes in just before the flash, so that the chord falls into silence."""
    t = np.arange(len(x)) / RATE
    return x * (np.clip((flash - 0.03 - t) / 0.06, 0, 1) ** 1.5)[:, None]


def combine_gather(rng):
    """Drawn together: a small spring is wound and glasses rise. Silent when the flash comes."""
    parts = [(swelled(take("rub", 74, start=0.4, length=0.28, db=-2), 0.26), 0, 0), take("wind", rate=1.5, length=0.27, attack=0.1, db=-5)]
    for at, n, pan in ((0.0, 5, -0.6), (0.1, 6, 0.6), (0.18, 7, -0.3), (0.24, 8, 0.3)):
        parts.append((take("ping", step(n), decay=0.08, db=-5), at, pan))
    return hushed(layers(0.42, *parts), GATHER)


def combine_chord(rng, high):
    """The stone falls into its mount: wood and latch, a low bowl, then D major, a little spread."""
    top = [(take("glock-91", 90 if high else 86, decay=0.5, db=-6), 0.07, 0.3), (take("glock-96", 98 if high else 93, decay=0.4, db=-9), 0.12, -0.3)]
    if high:
        top += [(take("marktree", start=0.5, length=1.6, attack=0.1, decay=0.7, db=-12), 0.05, 0.4), (take("chime-86", 86, decay=0.7, db=-5), 0.05, 0)]
    return layers(2.6, take("case-1", rate=0.75, db=0), take("clack", rate=0.8, db=-5), take("bassdrum-soft", rate=1.1, decay=0.2, db=-3), take("bowl", 62, decay=0.8, db=-3), take("harp-62", 62, decay=0.9, db=-1), (take("harp-69", 69, decay=0.9, db=-2), 0.02, 0.15),
                  (take("chime-74", 74, decay=0.9, db=-1), 0.01, -0.3), (take("chime-76", 78, decay=0.9, db=-2), 0.03, 0.3), (take("crystal", 81, decay=0.6, db=-3), 0.05, -0.1), *top)


def special_gather(rng):
    """A harp runs up, faster and faster, over a spring being wound."""
    parts = [(swelled(take("rub", 74, start=0.3, length=0.58, db=-3), 0.55), 0, 0), take("winding", rate=1.5, start=0.2, length=0.56, attack=0.25, db=-9)]
    harps = [59, 62, 65, 69, 72, 76, 79, 83, 86]
    for i in range(11):
        note = step(i - 1)
        string = min(harps, key=lambda one: abs(one - note))
        parts.append((take(f"harp-{string}", note, decay=0.2, db=-7 + 0.45 * i), 0.58 * (1 - (1 - i / 11) ** 1.35), (i / 10 - 0.5) * 0.9))
    return hushed(layers(0.8, *parts), SPECIAL_GATHER)


def special_chord(rng):
    """A tower bell, small, with the whole chord above it and a shower of bars."""
    chord = [("harp-52", 50, 0, 0), ("harp-62", 62, 0.015, -0.3), ("harp-69", 69, 0.03, 0.3), ("chime-74", 74, 0.0, -0.4), ("chime-76", 78, 0.03, 0.4), ("chime-81", 81, 0.06, -0.2), ("chime-86", 86, 0.09, 0.2)]
    out = layers(4.4, take("case-1", rate=0.7, db=-1), take("bassdrum", rate=1.0, decay=0.25, db=-2), take("tubular-74", 74, decay=1.3, db=0), (take("crystal", 90, decay=0.6, db=-6), 0.08, 0.2),
                 *[(take(name, note, decay=1.3, db=-3), at, pan) for name, note, at, pan in chord], (take("marktree", start=0.3, length=3.0, attack=0.2, decay=1.0, db=-12), 0.1, 0.5), (take("glock-96", 98, decay=0.6, db=-9), 0.16, -0.3))
    return room(rng, out, 1.6, 0.2, 5000)


def divine_chord(rng):
    """The Stone of God: a gong and a great bell; its five gems one by one, each in its own voice; strings and horns that open; a music box over it."""
    out = silence(8.5)
    add(out, take("bassdrum", rate=0.85, decay=0.5, db=1))
    add(out, take("case-1", rate=0.6, db=-1))
    add(out, take("gong-soft", rate=1.03, decay=3, db=-5), 0)
    add(out, take("tubular-74", 62, decay=2.4, db=1), 0)
    add(out, take("tubular-86", 74, decay=2, db=-3), 0.01, 1, 0.2)
    for i, (name, note) in enumerate((("chime-74", 74), ("glass-high", 78), ("crystal", 81), ("glock-84", 86), ("ping", 90))):
        add(out, take(name, note, decay=0.9, db=-3), 0.45 + 0.2 * i, 1, (-0.6, 0.6, -0.3, 0.3, 0)[i])
    held = [("strings-50", 50, 0), ("strings-55", 57, -0.4), ("strings-62", 62, 0.3), ("strings-66", 66, -0.3), ("strings-69", 69, 0.5), ("strings-76", 74, -0.5), ("strings-76", 78, 0.4), ("horn-50", 50, -0.1), ("horn-57", 57, 0.15), ("horn-60", 62, 0)]
    for name, note, pan in held:
        x = take(name, note, length=5.4, db=-8)
        t = np.arange(len(x)) / RATE
        add(out, x * np.clip(t / 1.5, 0, 1) ** 1.5 * np.clip((5.4 - t) / 2.4, 0, 1) ** 1.3, 0.35, 1, pan)
    for i, note in enumerate((86, 90, 93, 98, 93, 98, 102)):
        box = min((86, 93, 95, 98, 102), key=lambda one: abs(one - note))
        add(out, take(f"box-{box}", note, db=-7, decay=0.6), 1.65 + 0.17 * i, 1, 0.3)
    add(out, take("marktree", start=0.2, length=4, attack=0.4, decay=1.6, db=-10), 1.3, 1, -0.4)
    return room(rng, out, 2.2, 0.3, 5000)


def upgrade(rng):
    parts = [(take(f"harp-{string}", note, decay=0.5, db=-1), 0.07 * i, (i - 1.5) * 0.25) for i, (string, note) in enumerate(((62, 62), (65, 66), (69, 69), (72, 74)))]
    return layers(2.2, take("latch", rate=0.8, db=-3), take("case-3", rate=0.9, db=-2), *parts, (take("chime-81", 81, decay=0.6, db=-3), 0.28, 0), (take("glock-91", 90, decay=0.45, db=-6), 0.35, 0.3))


def chances(rng):
    """Four glasses, touched one after the other, and a bracelet of stones."""
    parts = [(take("glass-high", note, decay=0.5, db=-1 - i), 0.08 * i, (i - 1.5) * 0.3) for i, note in enumerate((81, 86, 88, 90))]
    return layers(1.8, *parts, (take("bracelet", rate=1.2, start=0.1, length=0.9, decay=0.3, db=-9), 0, 0))


def slate(rng):
    """A slab is pushed into its place."""
    return layers(1.3, take("push", rate=1.3, decay=0.3, db=-2), (take("stone-wood-3", rate=0.6), 0.16, 0), (take("bassdrum-soft", rate=1.2, decay=0.15, db=-3), 0.16, 0), (take("chime-66", 69, decay=0.4, db=-3), 0.18, 0), (take("chime-74", 74, decay=0.4, db=-6), 0.24, 0))


# ---------- The run ----------

def wave(rng):
    """The works are wound and let go; two strokes of a clock."""
    return layers(2.4, take("latch", rate=1.2, db=-8), take("wind", rate=1.1, attack=0.02, length=0.6, db=-4), (take("ratchet", rate=0.9, decay=0.2, db=-9), 0.35, 0), (take("latch", rate=0.7, db=-1), 0.52, 0), (take("bassdrum-soft", rate=0.9, decay=0.3, db=-4), 0.52, 0),
                  (take("chime-66", 66, decay=0.7), 0.53, -0.2), (take("chime-74", 71, decay=0.8), 0.72, 0.2), (take("harp-48", 47, decay=0.8, db=-3), 0.53, 0))


def boss(rng):
    """A gong and low horns in B minor."""
    out = layers(4.2, take("gong", rate=0.94, decay=1.6), take("bassdrum", rate=0.8, decay=0.4, db=1), take("anvil", rate=0.6, decay=0.2, db=-8), take("winding", rate=0.7, start=0.2, length=1.8, attack=0.1, decay=0.8, db=-12))
    for name, note, pan in (("horn-50", 47, -0.2), ("horn-53", 54, 0.2), ("strings-43", 47, 0), ("strings-59", 59, 0.3)):
        x = take(name, note, length=2.9, attack=0.12, db=-6)
        add(out, x * np.clip((2.9 - np.arange(len(x)) / RATE) / 1.6, 0, 1), 0.02, 1, pan)
    add(out, take("bassdrum", rate=0.8, decay=0.4, db=-2), 0.55)
    return room(rng, out, 1.6, 0.2, 3800)


def finale(rng):
    out = layers(5.4, take("cymbal", attack=0.05, length=3.2, decay=2.5, db=-13, low=1500), take("bassdrum", rate=0.85, decay=0.5), (take("timpani", 38, decay=0.7, db=-2), 0, 0), (take("timpani", 45, decay=0.5, db=-5), 0.3, 0), (take("timpani", 38, decay=0.8, db=-1), 0.6, 0),
                 (take("tubular-74", 74, decay=1.5, db=-2), 0.6, 0.2), (take("gong", decay=2, db=-13), 0.6, 0))
    for name, note, at, pan in (("horn-50", 50, 0.0, -0.2), ("horn-57", 57, 0.3, 0.2), ("horn-60", 62, 0.6, 0), ("strings-50", 50, 0.6, 0.2), ("strings-62", 62, 0.6, -0.4), ("strings-66", 66, 0.6, 0.4), ("strings-69", 69, 0.6, 0)):
        x = take(name, note, length=4.2 - at, attack=0.1, db=-6)
        add(out, x * np.clip((4.2 - at - np.arange(len(x)) / RATE) / 2, 0, 1), at, 1, pan)
    return room(rng, out, 1.8, 0.22, 4500)


def wave_end(rng):
    """The works come to rest: a small cadence."""
    return layers(2.6, take("latch", rate=0.8, db=-6), take("harp-69", 69, decay=0.7), (take("harp-72", 74, decay=0.7), 0.13, 0.2), (take("harp-79", 78, decay=0.8), 0.26, -0.2), (take("harp-48", 50, decay=0.9, db=-3), 0.26, 0), (take("box-86", 86, decay=0.6, db=-4), 0.39, 0.1))


def level(rng):
    return layers(0.9, take("box-86", 86, decay=0.3), (take("box-93", 93, decay=0.4, db=-1), 0.08, 0))


def leak(rng):
    """A glass breaks on the floor over a low, sour bowl: A sharp against B."""
    return layers(2.0, take("shatter-2", rate=0.8, decay=0.3, db=-3), take("bassdrum", rate=0.9, decay=0.25), take("bowl", 58, decay=0.6, db=-1), take("bowl", 59, decay=0.6, db=-1), take("horn-53", 46, length=0.9, decay=0.3, db=-3))


def boss_death(rng):
    """A big clockwork comes down: plates, wheels, a spring, and the gong it leaves behind."""
    parts = [(take("metal-2", rate=0.7, decay=0.3), 0, 0), (take("bassdrum", rate=0.8, decay=0.4, db=2), 0, 0), (take("shatter-2", rate=0.75, decay=0.4, db=-2), 0.02, 0), (take("gong", decay=1.4, db=-3), 0.02, 0), (take("winding", rate=1.7, start=0.5, length=0.9, decay=0.4, db=-7), 0.12, 0)]
    for i in range(9):
        at = 0.12 + 0.13 * i + rng.uniform(0, 0.07)
        parts.append((take(("coins", "metal-1", "ratchet", "coin")[i % 4], rate=rng.uniform(0.7, 1.1), decay=0.25, db=-6 - i), at, rng.uniform(-0.8, 0.8)))
    for i, note in enumerate((74, 78, 81, 86)):
        parts.append((take("harp-76", note, decay=0.8, db=-6), 0.7 + 0.1 * i, 0.2))
    return room(rng, layers(3.4, *parts), 1.3, 0.18, 4500)


def scored(rng):
    """The end of a run: a full cadence, G over A to D, with the bell."""
    out = silence(6.4)
    chords = [(0.0, 1.25, (("strings-43", 43), ("strings-59", 59), ("strings-62", 62), ("strings-69", 66))), (1.1, 1.25, (("strings-43", 45), ("strings-62", 62), ("strings-62", 64), ("strings-69", 69))), (2.2, 3.8, (("strings-50", 50), ("strings-55", 57), ("strings-62", 62), ("strings-66", 66), ("strings-76", 74)))]
    for at, length, notes in chords:
        for i, (name, note) in enumerate(notes):
            x = take(name, note, length=length, attack=0.15, db=-7)
            add(out, x * np.clip((length - np.arange(len(x)) / RATE) / min(1.6, length / 2), 0, 1), at, 1, (i - 1.5) * 0.35)
    for at, name, note in ((0, "harp-55", 55), (0.18, "harp-59", 59), (0.36, "harp-65", 66), (0.55, "harp-72", 74), (1.1, "harp-45", 45), (1.28, "harp-62", 62), (1.46, "harp-69", 69), (1.65, "harp-76", 76), (2.2, "harp-52", 50), (2.26, "harp-62", 62), (2.32, "harp-65", 66), (2.38, "harp-69", 69), (2.44, "harp-72", 74), (2.5, "harp-79", 78), (2.56, "harp-83", 81), (2.62, "harp-86", 86)):
        add(out, take(name, note, decay=0.9, db=-3), at, 1, 0.1)
    add(out, take("tubular-74", 74, decay=1.6, db=-4), 2.2, 1, -0.2)
    add(out, take("bassdrum-soft", decay=0.4, db=-2), 2.2)
    add(out, take("marktree", start=0.2, length=3, attack=0.2, decay=1.2, db=-13), 2.4, 1, 0.4)
    for i, note in enumerate((90, 93, 98)):
        add(out, take("glock-96", note, decay=0.6, db=-8), 2.75 + 0.13 * i, 1, 0.3)
    return room(rng, out, 1.8, 0.24, 5000)


def lost(rng):
    """The works run down: a harp that falls, slower and slower, to B minor."""
    out = silence(6.2)
    for name, note, pan in (("strings-43", 47, 0), ("strings-55", 54, -0.4), ("strings-59", 59, 0.4), ("strings-62", 62, 0)):
        x = take(name, note, length=5.2, attack=0.6, db=-9)
        add(out, x * np.clip((5.2 - np.arange(len(x)) / RATE) / 2.8, 0, 1), 0.2, 1, pan)
    at, gap = 0.0, 0.17
    for name, note in (("harp-83", 83), ("harp-79", 78), ("harp-76", 76), ("harp-72", 74), ("harp-72", 71), ("harp-65", 66), ("harp-62", 62), ("harp-59", 59)):
        add(out, take(name, note, decay=0.8, db=-3), at, 1, 0.1)
        add(out, take("tick", rate=0.8, db=-14), at)
        at, gap = at + gap, gap * 1.22
    add(out, take("bowl", 59, decay=1.4, db=-4), at)
    add(out, take("harp-48", 47, decay=1.2, db=-3), at)
    return room(rng, out, 1.6, 0.24, 3600)


# ---------- The page ----------

def hover(rng): return layers(0.12, take("tick", rate=2.0, decay=0.025))
def click(rng): return layers(0.2, take("latch", rate=1.1, decay=0.04), take("piece", rate=1.3, db=-3))
def refuse(rng): return layers(0.5, take("case-2", rate=0.7), (take("case-5", rate=0.62), 0.11, 0), take("glass-dull", rate=0.6, decay=0.05, db=-5), (take("glass-dull", rate=0.55, decay=0.05, db=-5), 0.11, 0))


BATTLE = {
    **{f"fire-{kind}-{turn}": (fire, kind, turn) for kind in range(8) for turn in range(3)},
    **{f"cast-{special}-{turn}": (cast, special, turn) for special in range(14) for turn in range(2)},
    **{f"hit-{kind}-{turn}": (hit, kind, turn) for kind in range(8) for turn in range(2)},
    **{f"crit-{size}-{turn}": (crit, size, turn) for size, turns in enumerate((4, 3, 2)) for turn in range(turns)},
    "crit-kill": (crit_kill,),
    **{f"streak-{n}": (streak, n) for n in (5, 7, 9, 11, 13, 15, 17)},
    **{f"shatter-{turn}": (shatter, turn) for turn in range(3)},
    **{f"{name}-{turn}": (function, turn) for name, function in (("stun", stun), ("storm", storm), ("burn", burn), ("gold", gold)) for turn in range(2)},
}
MOMENTS = {
    "hover": (hover,), "click": (click,), "refuse": (refuse,),
    **{f"seat-{turn}": (seat, turn) for turn in range(3)},
    **{f"ring-{kind}-{high}": (ring, kind, high) for kind in range(8) for high in range(2)},
    "rocks-1": (rocks, 1), "rocks-3": (rocks, 3), "rocks-4": (rocks, 4),
    **{f"crumble-{turn}": (crumble, turn) for turn in range(3)},
    "keep": (keep,), "downgrade": (downgrade,), "upgrade": (upgrade,), "chances": (chances,), "slate": (slate,), "level": (level,),
    "combine-gather": (combine_gather,), "combine-chord-0": (combine_chord, 0), "combine-chord-1": (combine_chord, 1),
    "special-gather": (special_gather,), "special-chord": (special_chord,), "divine-chord": (divine_chord,),
    "wave": (wave,), "wave-end": (wave_end,), "boss": (boss,), "boss-death": (boss_death,), "finale": (finale,), "leak": (leak,), "scored": (scored,), "lost": (lost,),
}


# ---------- Instruments, one recording for each note ----------

def struck(rng, name, note, decay=None):
    x = take(name, note, decay=decay)
    return np.stack([x, x], axis=1)


def held(rng, name, note, seconds):
    """The steady part of a bowed or blown note as a loop: its end is laid over its start, so that the two melt."""
    x = take(name, note) if note else take(name)
    count = int(seconds * RATE)
    lap = min(len(x) - count, int(1.4 * RATE))
    # Evens out a slow swell, which would come back with every round.
    window = RATE // 2
    level = np.sqrt(np.maximum(signal.fftconvolve(np.pad(x ** 2, window, mode="reflect"), np.hanning(2 * window) / window, "same")[window:-window], 0)) + 1e-5
    x = x / level * level.mean()
    out = x[:count].copy()
    fade = np.linspace(0, np.pi / 2, lap)
    out[:lap] = out[:lap] * np.sin(fade) + x[count:count + lap] * np.cos(fade)
    return np.stack([out, out], axis=1)


STRUCK = {
    **{f"harp-{n}": (struck, f"harp-{n}", n) for n in (45, 48, 52, 55, 59, 62, 65, 69, 72, 76, 79, 83, 86)},
    **{f"box-{n}": (struck, f"box-{n}", n) for n in (74, 79, 81, 84, 86, 93, 95, 98, 102)},
    **{f"chime-{n}": (struck, f"chime-{n}", n) for n in (62, 66, 74, 81, 86)},
    **{f"glock-{n}": (struck, f"glock-{n}", n) for n in (79, 84, 91, 96)},
    **{f"pizz-{n}": (struck, f"pizz-{n}", n) for n in (43, 47, 53, 57, 60)},
    **{f"bass-{n}": (struck, f"bass-{n}", n) for n in (38, 45)},
    **{f"bowed-{n}": (struck, f"bowed-{n}", n) for n in (64, 74, 81)},
    "timpani-41": (struck, "timpani", 41), "drum-0": (struck, "bassdrum-soft", None), "drum-1": (struck, "frame", None, 0.4), "drum-2": (struck, "frame-2", None, 0.4),
    "wood-0": (struck, "wood-1", None), "wood-1": (struck, "wood-2", None), "shaker-0": (struck, "shaker-1", None), "shaker-1": (struck, "shaker-2", None),
    "triangle": (struck, "triangle", None), "swell": (struck, "cymbal", None),
}
# Loops. The seconds after which they repeat come first.
HELD = {
    **{f"strings-{n}": (4.6, held, f"strings-{n}", n) for n in (43, 50, 55, 59, 62, 66, 69, 76)},
    **{f"horn-{n}": (4.6, held, f"horn-{n}", n) for n in (50, 57, 60)},
    **{f"glass-{n}": (5.0, held, f"glass-{n}", n) for n in (75, 78, 86)},
    "room": (12.0, held, "room", None),
}
LOOPS = {"swarm": (4.0, swarm)}
