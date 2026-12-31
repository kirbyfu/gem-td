"""What each sound of Nexus is made of: recordings of stone, ice, electricity, thunder, bowed metal and low instruments, cut, tuned and layered.

Most are three layers: a dry start (a crack, a blow of stone), a body with weight, and a tail that is metal, ice or current. A sound is a
function of a seeded generator and its values in the tables at the end. Tuned layers are given as MIDI numbers of E minor, those of effects of
the pentatonic E G A B D. The room is added by the game; only the biggest moments bring a hall of their own.
"""

import json
import subprocess
from functools import cache
from pathlib import Path

import numpy as np
from scipy import signal

from dsp import RATE, add, clock, filtered, loudness_db, room, silence, thump

HERE = Path(__file__).resolve().parent
SOURCES = json.loads((HERE / "sources.json").read_text())
SCALE = (0, 3, 5, 7, 10)


def step(n):
    """MIDI number of a step of the pentatonic; 0 is the E above middle C. The same as `pitch` in the game's audio-effects.ts."""
    return 64 + SCALE[n % 5] + 12 * (n // 5)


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


def swelled(x, seconds, power=2):
    return x * np.minimum(1, np.arange(len(x)) / RATE / seconds) ** power


def falling(x, seconds, over):
    """Goes to nothing by `seconds`, over the last `over` of them."""
    return x * np.clip((seconds - np.arange(len(x)) / RATE) / over, 0, 1) ** 1.3


def tuned(kind, note, **values):
    """The recording of an instrument that is nearest to a note, tuned to it."""
    names = [name for name in SOURCES if name.rsplit("-", 1)[0] == kind and "midi" in SOURCES[name]]
    return take(min(names, key=lambda name: abs(SOURCES[name]["midi"] - note)), note, **values)


def bowed(note, **values): return tuned("vibe", note, **values)
def chime(note, **values): return tuned("chime", note, **values)
def cello(note, **values): return tuned("cello", note, **values)
def low(note, **values): return tuned("low", note, **values)
def brass(note, **values): return tuned("brass", note, **values)


def crystal(note, db=0.0, decay=0.3):
    """A long crystal: a chime with a hard bright edge an octave above it."""
    x, edge = chime(note, db=db, decay=decay), take("crystal", note + 12, db=db - 9, decay=decay * 0.5)
    x[:len(edge)] += edge[:len(x)]
    return x


def weight(start, end, db=0.0, decay=0.16, fall=0.04):
    """A blow under the others, from the first to the second Hz. Its overtones carry it where there is no bass."""
    return thump(decay * 6, start, end, fall, decay) * 0.5 * 10 ** (db / 20)


def shaken(x, rate, depth=0.8):
    return x * (1 - depth * (0.5 + 0.5 * np.cos(2 * np.pi * rate * np.arange(len(x)) / RATE)))


# ---------- Attacks and hits: short, dry, each gem in its own material ----------

def fire(rng, kind, turn):
    return [
        # Amethyst: bowed metal, drawn and let go.
        lambda: layers(0.5, bowed(step((8, 9, 7)[turn]), start=0.5, length=0.34, attack=0.03, decay=0.12), take("gscrape-2", rate=1.5 + 0.1 * turn, start=0.03, decay=0.05, db=-7)),
        # Aquamarine: a drop of something heavier than water, very short.
        lambda: layers(0.34, take("acid", rate=(1.9, 2.2, 1.7)[turn], start=(0.52, 0.2, 0.85)[turn], length=0.16, attack=0.004, decay=0.06), take("crystal", step((13, 14, 12)[turn]), db=-12, decay=0.05)),
        # Diamond: a hard edge on steel.
        lambda: layers(0.36, take("glasshit", rate=1.25 + 0.12 * turn, decay=0.04, low=1500), take("crystal", step((15, 16, 14)[turn]), decay=0.07, db=-2), take("brakeham", rate=1.6, decay=0.03, db=-7)),
        # Emerald: thick and corroding.
        lambda: layers(0.45, take("acid", rate=(1.0, 1.1, 0.92)[turn], start=(0.3, 0.6, 0.05)[turn], length=0.4, attack=0.01, decay=0.16, low=350, high=2600), take("rub-2", rate=1.8, start=0.4 + 0.2 * turn, length=0.3, attack=0.02, decay=0.1, db=-6)),
        # Opal: a hollow shimmer.
        lambda: layers(0.5, shaken(take("bowdrone", step((5, 6, 4)[turn]), start=1 + 0.8 * turn, length=0.42, attack=0.02, decay=0.14), 17 + 3 * turn), shaken(bowed(step((10, 11, 9)[turn]), start=1, length=0.4, attack=0.02, decay=0.12, db=-6), 23)),
        # Ruby: a lump of fire thrown.
        lambda: layers(0.5, take("impact", rate=(0.95, 1.05, 0.87)[turn], decay=0.09), take("fire", rate=1.25, start=0.02 + 0.03 * turn, attack=0.004, decay=0.11, db=-2), weight(150, 70, -5, 0.07)),
        # Sapphire: ice that cracks twice, and rings.
        lambda: layers(0.5, take("icebreak", rate=(0.8, 0.9, 0.74)[turn], decay=0.05, high=3600), (take(f"crack-{turn}", rate=0.8, decay=0.04, high=3200, db=-3), 0.075, 0), chime(step((6, 7, 8)[turn]), decay=0.13, db=0)),
        # Topaz: a spark jumps.
        lambda: layers(0.36, take(f"sizzle-{(3, 4, 0)[turn]}", rate=(1.15, 1.3, 1.05)[turn], decay=0.04, db=-5), take("arc", 52 + turn * 2, start=0.02, length=0.24, decay=0.1, db=2), take("zap", rate=1.1 + 0.12 * turn, decay=0.05, db=-6)),
    ][kind]()


def cast(rng, special, turn):
    """Specials keep the material of their voice, with more weight and something of their own."""
    up = turn
    return [
        # Malachite: venom spat to all sides.
        lambda: layers(0.6, take("acid", rate=1.0 + 0.15 * up, start=0.15 + 0.5 * up, length=0.45, decay=0.14, high=3500), take("rub-2", rate=1.4, start=0.4, length=0.3, attack=0.02, decay=0.1, db=-5), take("crack-3", rate=1.3, decay=0.04, db=-6)),
        # Silver: a blade over ice.
        lambda: layers(0.6, take("plate", rate=1.2 + 0.1 * up, decay=0.1, db=-2), take("crack-4", rate=1.1, decay=0.05), chime(step(10 + up), decay=0.12, db=-6)),
        # Star Ruby: a furnace door.
        lambda: layers(0.7, take("fire", rate=0.95, start=0.02 * up, attack=0.004, decay=0.17), take("brake-1", rate=0.75, decay=0.08, db=-4), weight(120, 52, -3, 0.1)),
        # Jade: a stone dropped in deep water.
        lambda: layers(0.6, take("acid", rate=0.6, start=0.5 + 0.3 * up, length=0.4, attack=0.006, decay=0.1, high=1800), take("stone-2", rate=0.8, decay=0.08, db=-3), bowed(step(3 + up), start=1, length=0.4, attack=0.02, decay=0.12, db=-8)),
        # Red Crystal: a crystal that is bowed until it sings.
        lambda: layers(0.65, bowed(step(10 + up), start=0.7, length=0.5, attack=0.025, decay=0.15), take("shards", rate=1.5, start=0.65, decay=0.05, db=-9), (take("crystal", step(13 + up), decay=0.08, db=-8), 0.05, 0)),
        # Blood Stone: rock and embers.
        lambda: layers(0.75, take("crash", rate=1.1 + 0.1 * up, decay=0.13), take("fire", rate=0.8, attack=0.004, decay=0.14, db=-4), weight(110, 46, -2, 0.12)),
        # Black Opal: a low hollow note that wavers.
        lambda: layers(0.75, shaken(take("bowdrone", step(1 + up), start=1.2, length=0.65, attack=0.03, decay=0.2), 11), shaken(cello(step(-4 + up), start=1, length=0.6, attack=0.02, decay=0.18, db=-4), 11), take("hand-1", rate=1.2, db=-5)),
        # Dark Emerald: a mass that lands.
        lambda: layers(0.7, take("impact", rate=0.75, decay=0.13), take("acid", rate=0.55, start=0.2 + 0.4 * up, length=0.5, attack=0.01, decay=0.12, db=-4, high=1700), take("grind", rate=1.2, start=0.5 + up, length=0.4, attack=0.01, decay=0.09, db=-5)),
        # Gold: thin rich metal.
        lambda: layers(0.65, take("brake-2", step(10 + up), decay=0.14), bowed(step(8 + up), start=0.8, length=0.4, attack=0.01, decay=0.12, db=-5), take("anvil-1", rate=0.7, decay=0.05, db=-9)),
        # Pink Diamond: a single exact cut.
        lambda: layers(0.55, take("glasshit", rate=0.95, decay=0.06, low=900), take("anvil-2", rate=0.8 + 0.08 * up, decay=0.09, db=-4), take("crack-5", rate=1.3, decay=0.04, db=-3), weight(160, 80, -8, 0.06)),
        # Uranium: a coil under load.
        lambda: layers(0.65, take("arc", 40 + 3 * up, start=0.02, length=0.45, decay=0.14, db=-1), take("arcbed", rate=0.8, start=0.5 + up, length=0.4, attack=0.01, decay=0.12, db=-3), take("acid", rate=0.8, start=0.6, length=0.3, decay=0.09, db=-8)),
        # Yellow Sapphire: a sheet of ice gives way.
        lambda: layers(0.75, take("icebreak", rate=0.95 + 0.1 * up, decay=0.13), chime(step(7 + up), decay=0.16, db=-5), (take("icebreak", rate=1.3, decay=0.05, db=-7), 0.09, 0.2)),
        # Tourmaline: a drop that carries a charge.
        lambda: layers(0.55, take("acid", rate=1.4, start=0.5 + 0.2 * up, length=0.22, attack=0.004, decay=0.08), (take("zap", rate=1.3, decay=0.06, db=-5), 0.05, 0.2), (take("sizzle-4", rate=1.3, decay=0.05, db=-7), 0.05, -0.2)),
        # Stone of God: far thunder and a bell in the rock.
        lambda: layers(1.2, take("strike", rate=1.3, decay=0.2, db=-3), crystal(step(5 + up), decay=0.35), bowed(step(0), start=0.8, length=0.9, attack=0.02, decay=0.3, db=-5), weight(95, 41, 0, 0.18)),
    ][special]()


def hit(rng, kind, turn):
    """Drier and lower than the attacks, so that the two are told apart."""
    up = turn * 0.12
    return [
        lambda: layers(0.3, take("brake-1", rate=0.75 + up, decay=0.05), take("stone-0", rate=1.2 + up, decay=0.03, db=-4)),
        lambda: layers(0.3, take("acid", rate=1.2 + up, start=0.52, length=0.14, attack=0.003, decay=0.04), take("hand-0", rate=1.6, decay=0.05, db=-6)),
        lambda: layers(0.3, take("glasshit", rate=0.9 + up, decay=0.035, low=700), take("stone-3", rate=1.4 + up, decay=0.03, db=-3)),
        lambda: layers(0.35, take("acid", rate=0.6 + up, start=0.8, length=0.25, attack=0.004, decay=0.07, high=1600), take("stone-4", rate=0.9, decay=0.04, db=-6)),
        lambda: layers(0.35, shaken(take("bowdrone", step(1 + turn), start=2, length=0.25, attack=0.004, decay=0.07), 26), take("hand-2", rate=1.5, decay=0.05, db=-6)),
        lambda: layers(0.55, take("impact", rate=0.7 + up), take("fire", rate=0.8, attack=0.003, decay=0.13, db=-3), weight(130, 48, -2, 0.1)),
        lambda: layers(0.3, take("icebreak", rate=0.85 + up, decay=0.04, high=2800), (take("crack-4", rate=0.7 + up, decay=0.03, high=2600, db=-4), 0.055, 0), chime(step(5 + turn), decay=0.05, db=-6)),
        lambda: layers(0.3, take("arc", 47 + 3 * turn, start=0.02, length=0.13, decay=0.06, db=1), take("sizzle-2", rate=0.85 + up, decay=0.03, db=-6)),
    ][kind]()


# ---------- Critical hits, kills and what else comes in crowds ----------

def crit(rng, size, turn):
    if size == 0:  # Something thin breaks: a snap and a small ring.
        return layers(0.4, take(f"crack-{(0, 1, 4, 5)[turn]}", rate=1.25, decay=0.03, db=-4, low=2600), take("glasshit", rate=1.4 + turn * 0.08, decay=0.03, db=-4, low=2600), crystal(step((8, 9, 10, 11)[turn]), decay=0.1, db=1))
    if size == 1:  # A crack through stone.
        note = step((7, 9, 8)[turn])
        return layers(0.85, take("strike", rate=1.7, decay=0.06, db=-7, low=300), take("crack-5", rate=0.85, decay=0.07, db=-1, low=2000), weight(140, 52, 0, 0.11), take("brick", rate=0.9 + 0.1 * turn, decay=0.1, db=-6, low=2000), crystal(note, decay=0.26, db=3))
    # Lightning into rock, which rings on.
    return layers(2.1, take("strike", rate=1.15 + 0.1 * turn, decay=0.3), take("crash", rate=0.85, decay=0.3, db=-4), take("crack-5", rate=0.65, decay=0.12, db=-2), weight(120, 38, 3, 0.24), take("sizzle-0", rate=0.8, decay=0.12, db=-7),
                  (crystal(step(5), db=-3, decay=0.55), 0.01, -0.25), (crystal(step(8 if turn else 9), db=-5, decay=0.5), 0.03, 0.25), (bowed(step(0), start=0.8, length=1.8, attack=0.01, decay=0.6, db=-6), 0.02, 0))


def crit_kill(rng):
    return layers(0.8, take("drum-0", rate=0.8, decay=0.2), take("crash", rate=0.75, decay=0.12, db=-3), weight(100, 38, 2, 0.18))


def streak(rng, n):
    """A kill's note: a crystal in a hollow, which climbs with the streak."""
    return layers(1.0, crystal(step(n), decay=0.3), bowed(step(n), start=1, length=0.6, attack=0.01, decay=0.2, db=-8))


def shatter(rng, turn):
    """A shell of stone and glass breaks and falls apart."""
    return layers(0.7, take("crash", rate=(1.25, 1.4, 1.12)[turn], decay=0.13), take("shards", rate=1.2 + 0.1 * turn, start=(0.28, 0.6, 0.5)[turn], attack=0.003, decay=0.09, db=-6), take("impact", rate=1.1 + 0.1 * turn, decay=0.07, db=-4),
                  (take(f"stone-{turn}", rate=1.3, db=-10), 0.15 + 0.03 * turn, 0.3), (take(f"stone-{turn + 2}", rate=1.6, db=-13), 0.25, -0.3))


def stun(rng, turn):
    """A clamp of metal shuts, and what it holds trembles."""
    return layers(0.65, take("brake-2", rate=0.62 + 0.05 * turn, decay=0.09), take("stone-3", rate=0.75), shaken(bowed(step(9 + turn), start=1, length=0.5, attack=0.01, decay=0.16, db=-4), 19, 0.95))


def storm(rng, turn):
    """Lightning: it strikes at once, crackles on and leaves a far roll."""
    return layers(1.3, take("strike", rate=1.25 + 0.12 * turn, decay=0.16, low=150), take("sparks", rate=1.0, start=0.2 + turn, length=0.4, decay=0.1, db=-7), take("arc", 45, start=0.02, length=0.3, decay=0.1, db=-5), (take(f"sizzle-{turn + 1}", decay=0.12, db=-5), 0.08, 0.3), take("thunder", rate=1.2, start=0.1, decay=0.4, db=-8))


def burn(rng, turn):
    return layers(1.1, take("fire", rate=0.7 + 0.08 * turn, attack=0.004, decay=0.3), take("impact", rate=0.6, decay=0.2, db=-3), take("rumble", rate=1.3, start=0.4, length=0.7, attack=0.02, decay=0.25, db=-10), weight(100, 36, 0, 0.2))


def gold(rng, turn):
    return layers(0.9, take("brake-2", step(9), decay=0.13, db=-3), (take("crystal", step(12), decay=0.18, db=-3), 0.03, -0.2), (take("crystal", step(13 + turn), decay=0.25, db=-3), 0.1, 0.2), (take("anvil-1", rate=0.8, decay=0.08, db=-12), 0.0, 0))


def swarm(rng, seconds):
    """Many tiny impacts far off, for those that have no room of their own. Repeats without a seam, as what sticks out at the end goes on at the start."""
    out = np.zeros(int(seconds * RATE))
    kinds = [take(name, rate=rate, decay=0.04, low=700) for name in ("crack-0", "crack-3", "stone-1", "stone-4", "glasshit", "brick", "sizzle-3", "zap") for rate in (1.1, 1.4, 1.8)]
    for _ in range(420):
        sound = kinds[rng.integers(len(kinds))][:RATE // 4] * rng.uniform(0.2, 1)
        at = rng.integers(len(out))
        np.add.at(out, (at + np.arange(len(sound))) % len(out), sound)
    return np.stack([out, out], axis=1)


# ---------- Building ----------

def seat(rng, turn):
    """A block of basalt comes to rest in its socket."""
    return layers(0.7, take(f"stone-{(1, 3, 0)[turn]}", rate=0.62, db=0), take("impact", rate=0.8 + 0.06 * turn, decay=0.12, db=-1), weight(110, 45, 1, 0.11), (take("move", rate=0.9, db=-9), 0.05, 0), (take(f"stone-{turn + 2}", rate=0.9, db=-9), 0.12, 0))


def ring(rng, kind, high):
    """The gem wakes, once. Recorded on D5 and A5, and shifted by the game."""
    note = step(7 if high else 4)
    return [
        lambda: layers(1.9, bowed(note, start=0.4, length=1.7, attack=0.05, decay=0.6), take("gscrape-2", rate=1.2, start=0.05, attack=0.01, decay=0.12, db=-12)),
        lambda: layers(1.6, take("acid", rate=1.3, start=0.5, length=0.3, attack=0.01, decay=0.1, db=-2), (crystal(note + 12, decay=0.3, db=-4), 0.05, 0), chime(note, decay=0.4, db=-2)),
        lambda: layers(1.7, take("glasshit", rate=1.1, decay=0.05, db=-3), take("crystal", note + 12, decay=0.45), take("crystal", note + 24, decay=0.2, db=-8), chime(note, decay=0.4, db=-5)),
        lambda: layers(1.7, take("acid", rate=0.7, start=0.2, length=0.6, attack=0.02, decay=0.18, db=-5, high=2000), bowed(note - 12, start=0.7, length=1.5, attack=0.04, decay=0.5), chime(note, decay=0.3, db=-6)),
        lambda: layers(1.9, shaken(bowed(note, start=0.6, length=1.7, attack=0.04, decay=0.6), 7), shaken(bowed(note + 7, start=1, length=1.6, attack=0.08, decay=0.6, db=-7), 9), take("bowdrone", note - 12, start=1, length=1.4, attack=0.06, decay=0.4, db=-7)),
        lambda: layers(1.8, take("fire", rate=1, attack=0.01, decay=0.2, db=-5), chime(note - 12, decay=0.5), brass(note - 24, start=0.3, length=1.4, attack=0.03, decay=0.4, db=-5)),
        lambda: layers(1.7, take("icebreak", rate=1.1, decay=0.1, db=-3), crystal(note, decay=0.45), chime(note + 7, decay=0.25, db=-9)),
        lambda: layers(1.7, take("arc", 43, start=0.02, length=0.4, decay=0.14, db=-5, low=1800), take("sizzle-3", rate=1.1, decay=0.08, db=-5), take("brake-1", note + 12, decay=0.25, db=-2), shaken(chime(note, decay=0.4), 14, 0.7), (take("sizzle-2", rate=1.4, decay=0.05, db=-11), 0.16, 0.3)),
    ][kind]()


def rocks(rng, count):
    """Gems that weren't kept go back to stone."""
    parts = [(take("grind", rate=0.9, start=0.4, length=0.5, attack=0.03, decay=0.2, db=-5), 0, 0), (weight(90, 40, 0, 0.12), 0.02, 0)]
    for i in range(count):
        parts += [(take("crash", rate=rng.uniform(0.75, 0.95), decay=0.15, db=-1), i * 0.07 + rng.uniform(0, 0.02), rng.uniform(-0.5, 0.5)), (take(f"stone-{i}", rate=rng.uniform(0.6, 0.8), db=-3), i * 0.07 + 0.03, 0)]
    return layers(1.0 + 0.07 * count, *parts)


def crumble(rng, turn):
    return layers(1.1, take("crash", rate=(0.95, 1.1, 0.8)[turn], decay=0.3), take("grind", rate=1.1, start=0.3 + turn * 0.9, length=0.8, attack=0.02, decay=0.25, db=-4), take("crack-5", rate=0.7, decay=0.07, db=-7),
                  (take(f"stone-{turn}", rate=1.2, db=-8), 0.24, 0.3), (take(f"stone-{turn + 1}", rate=1.5, db=-12), 0.4, -0.3))


def keep(rng):
    """The one that stays is locked in, and the hall answers with a fifth."""
    return layers(2.6, take("stone-2", rate=0.55, db=-1), take("impact", rate=0.65, decay=0.15, db=-1), weight(98, 41, 3, 0.2), (bowed(76, start=0.4, length=2.2, attack=0.04, decay=0.8), 0.03, -0.25), (bowed(83, start=0.4, length=2.2, attack=0.05, decay=0.8, db=-3), 0.08, 0.25),
                  (chime(88, decay=0.5, db=-7), 0.08, 0), cello(52, start=0.8, length=2, attack=0.02, decay=0.6, db=-3))


def downgrade(rng):
    return layers(1.8, take("grind", rate=1.0, start=0.8, length=0.6, attack=0.02, decay=0.18, db=-6), take("stone-3", rate=0.7, db=-3), chime(83, decay=0.35), (chime(79, decay=0.35), 0.13, 0), (chime(76, decay=0.6), 0.27, 0), (bowed(64, start=0.8, length=1.3, attack=0.03, decay=0.5, db=-4), 0.27, 0))


# Seconds to the flash, as `flash` in the look's framing.ts.
GATHER, SPECIAL_GATHER = 0.3, 0.6


def hushed(x, flash):
    """Breathes in just before the flash, so that the chord falls into silence."""
    t = np.arange(len(x)) / RATE
    return x * (np.clip((flash - 0.03 - t) / 0.06, 0, 1) ** 1.5)[:, None]


def combine_gather(rng):
    """Drawn together: stone slides and metal is bowed towards the flash. Silent when it comes."""
    return hushed(layers(0.42, swelled(bowed(76, start=0.8, length=0.29, db=-1), 0.26), (swelled(bowed(83, start=0.8, length=0.29, db=-3), 0.28), 0, 0.4), swelled(take("grind", rate=1.3, start=0.5, length=0.3, db=-3), 0.22, 1),
                          (take("sizzle-1", rate=1.2, decay=0.05, db=-8), 0.04, -0.5), (take("sizzle-3", rate=1.4, decay=0.05, db=-6), 0.14, 0.5), (take("sizzle-4", rate=1.6, decay=0.04, db=-5), 0.21, 0)), GATHER)


def combine_chord(rng, high):
    """Two become one: a blow in the rock, then E minor with a ninth, bowed, with crystals above."""
    top = [(crystal(95 if high else 90, decay=0.5, db=-7), 0.07, 0.35), (chime(98 if high else 95, decay=0.4, db=-10), 0.13, -0.35)]
    if high:
        top += [(take("cymbow-2", rate=0.95, start=1.5, length=2, attack=0.2, decay=0.8, db=-14), 0.05, 0.4), (cello(40, start=1, length=3, attack=0.02, decay=1, db=-2), 0, 0)]
    return layers(3.4, take("impact", rate=0.6, decay=0.2, db=0), take("strike", rate=1.4, decay=0.1, db=-5, low=250), weight(110, 41, 5, 0.3), take("bass-1", decay=0.5, db=-4), (bowed(64, start=0.5, length=3, attack=0.01, decay=1), 0, 0), (bowed(71, start=0.5, length=3, attack=0.015, decay=1, db=-1), 0.01, -0.3),
                  (bowed(78, start=0.5, length=3, attack=0.02, decay=1, db=-4), 0.03, 0.3), (chime(76, decay=0.9, db=-1), 0.0, -0.15), (chime(83, decay=0.8, db=-4), 0.03, 0.15), *top)


def special_gather(rng):
    """The whole engine is charged: a current that climbs, metal bowed higher and higher."""
    out = layers(0.8, swelled(take("arcbed", rate=1.0, start=0.3, length=0.58, db=-6), 0.55, 1.5), swelled(take("rumble", rate=1.4, start=0.5, length=0.58, db=-6), 0.5))
    for i in range(6):
        add(out, bowed(step(i), start=0.8, length=0.3, attack=0.06, decay=0.2, db=-9 + 1.3 * i), 0.085 * i, 1, (i / 5 - 0.5) * 1.2)
    for i in range(9):
        add(out, take(f"sizzle-{i % 5}", rate=1 + 0.07 * i, decay=0.04, db=-13 + i), 0.56 * (1 - (1 - i / 9) ** 1.5), 1, rng.uniform(-0.8, 0.8))
    return hushed(out, SPECIAL_GATHER)


def special_chord(rng):
    """A gong the size of a gate, thunder, and the chord over all registers."""
    out = layers(5.5, take("strike", rate=0.95, decay=0.35, db=0), take("impact", rate=0.5, decay=0.25, db=-1), weight(105, 36, 7, 0.45), take("gong-1", rate=0.93, decay=1.6, db=-7), take("boom", rate=1.1, decay=0.9, db=-11))
    for note, at, pan, db in ((52, 0, 0, -3), (59, 0.01, -0.4, -3), (64, 0, 0.3, -1), (71, 0.03, -0.3, -2), (76, 0.02, 0, 0), (79, 0.05, 0.45, -2), (83, 0.08, -0.45, -3), (90, 0.1, 0.2, -8)):
        add(out, bowed(note, start=0.45, length=5, attack=0.02, decay=1.5, db=db), at, 1, pan)
    for i, note in enumerate((88, 95, 91, 100)):
        add(out, crystal(note, decay=0.7, db=-7 - i), 0.08 + 0.13 * i, 1, (-0.5, 0.5, -0.2, 0.3)[i])
    return room(rng, out, 2.4, 0.24, 4200)


def divine_chord(rng):
    """The Stone of God: the ground gives, then silence but for one note; five crystals; then strings, brass and metal open over eight seconds."""
    out = silence(10.5)
    add(out, take("strike", rate=0.8, decay=0.6, db=8))
    add(out, take("impact", rate=0.5, decay=0.3, db=3))
    add(out, take("boom", rate=0.95, decay=1.8, db=-9))
    add(out, weight(110, 33, 5, 0.7, 0.09))
    add(out, take("gong-2", rate=0.94, decay=3, db=-1))
    # The blow has the whole chord in it, so that it is as great where there are no lows.
    for note, pan, db in ((52, 0, 2), (59, -0.4, 3), (64, 0.4, 4), (71, -0.2, 4), (76, 0.2, 4)):
        add(out, bowed(note, start=0.5, length=3.2, attack=0.015, decay=0.8, db=db), 0.01, 1, pan)
    for note, pan in ((76, -0.3), (83, 0.3), (88, 0)):
        add(out, crystal(note, decay=0.8, db=3), 0, 1, pan)
    add(out, bowed(76, start=0.4, length=6.4, attack=0.02, decay=3, db=-2), 0.02)
    for i, note in enumerate((83, 88, 90, 95, 100)):
        add(out, crystal(note, decay=1.1, db=-3), 0.5 + 0.23 * i, 1, (-0.7, 0.7, -0.35, 0.35, 0)[i])
    held = [(low, 28, 0, -5), (cello, 40, 0, -6), (cello, 47, -0.4, -7), (cello, 52, 0.3, -7), (cello, 59, -0.3, -7), (cello, 67, 0.4, -7), (cello, 71, -0.2, -7), (brass, 40, 0.2, -8), (brass, 47, -0.2, -9), (brass, 52, 0, -8), (brass, 55, 0.3, -10)]
    for play, note, pan, db in held:
        x = play(note, db=db)
        length = len(x) / RATE
        add(out, falling(swelled(x, 1.9, 1.7), length, 2.4), 0.7, 1, pan)
    for note, at, pan in ((64, 1.6, -0.5), (71, 1.75, 0.5), (79, 1.9, -0.3), (83, 2.05, 0.3), (90, 2.2, 0)):
        add(out, falling(bowed(note, start=0.2, length=6.4, attack=0.5, db=-6), 6.4, 3), at, 1, pan)
    add(out, take("drum-4", rate=0.7, db=-3), 1.72)
    add(out, take("drum-0", rate=0.7, db=0), 2.2)
    add(out, take("bass-0", db=-1), 2.2)
    add(out, take("cymbow-2", start=0.4, length=4.5, attack=0.8, decay=2, db=-13), 1.4, 1, 0.5)
    return room(rng, out, 2.8, 0.3, 4600)


def upgrade(rng):
    """A second blow into the same stone, and it answers higher."""
    notes = [(bowed(note, start=0.5, length=1.9, attack=0.015, decay=0.6, db=-1), 0.1 * i, (i - 1.5) * 0.3) for i, note in enumerate((64, 71, 76, 79))]
    return layers(2.8, take("impact", rate=0.7, decay=0.12, db=-1), weight(105, 45, 1, 0.16), take("sizzle-0", rate=1.1, decay=0.1, db=-7), *notes, (crystal(83, decay=0.6, db=-3), 0.36, 0), (crystal(90, decay=0.5, db=-8), 0.44, 0.35))


def chances(rng):
    """Something large behind the wall turns by one place, and four crystals light."""
    parts = [(crystal(note, decay=0.55, db=-1 - i), 0.16 + 0.09 * i, (i - 1.5) * 0.35) for i, note in enumerate((76, 81, 83, 88))]
    return layers(2.4, take("grind", rate=0.8, start=0.4, length=0.7, attack=0.03, decay=0.22, db=-5), (take("stone-3", rate=0.55, db=-2), 0.14, 0), (weight(95, 42, 0, 0.14), 0.14, 0), *parts, (bowed(64, start=0.8, length=1.8, attack=0.05, decay=0.6, db=-5), 0.16, 0))


def slate(rng):
    """A slab is pushed over stone into its place."""
    return layers(1.5, take("rub-1", 40, start=0.3, length=0.35, attack=0.06, db=-5), take("grind", rate=1.2, start=1, length=0.24, attack=0.05, db=-3), (take("impact", rate=0.62, decay=0.15), 0.19, 0), (weight(100, 40, 2, 0.15), 0.19, 0), (chime(71, decay=0.45, db=-3), 0.21, 0), (chime(76, decay=0.4, db=-7), 0.27, 0))


# ---------- The run ----------

def wave(rng):
    """The gate opens: a bar is drawn, and a low horn over two blows."""
    out = layers(3.4, take("rub-1", 40, start=0.2, length=0.6, attack=0.1, decay=0.5, db=-7), take("grind", rate=0.7, start=0.3, length=0.55, attack=0.08, db=-6), (take("drum-1", rate=0.8, db=-1), 0.5, 0), (take("brake-1", rate=0.5, decay=0.3, db=-7), 0.5, 0), (weight(90, 41, 2, 0.2), 0.5, 0), (take("drum-0", rate=0.75, db=-1), 0.92, 0), (weight(90, 41, 3, 0.25), 0.92, 0))
    for note, at, pan in ((40, 0.5, 0), (47, 0.5, -0.3), (52, 0.92, 0.3)):
        add(out, falling(brass(note, length=2.2, attack=0.06, db=-4), 2.2, 1.5), at, 1, pan)
    add(out, bowed(71, start=0.5, length=2, attack=0.04, decay=0.8, db=-5), 0.92)
    return out


def boss(rng):
    """The hall shakes: a gong, brass on E and F sharp, and something being dragged."""
    out = layers(5.2, take("gong-2", rate=0.8, decay=2, db=-1), take("strike", rate=0.7, decay=0.4, db=-3), weight(100, 33, 7, 0.5), take("boom", rate=0.9, decay=1.2, db=-8), (take("rub-3", 28, length=3, attack=0.3, decay=1.5, db=-6), 0.4, 0), (take("grind", rate=0.5, start=0.2, length=2.4, attack=0.3, decay=0.9, db=-10), 0.5, 0.3))
    for note, at, pan in ((40, 0.02, -0.2), (47, 0.02, 0.2), (52, 0.02, 0), (54, 0.72, 0.3)):
        add(out, falling(brass(note, length=3.4 - at, attack=0.1, db=-5), 3.4 - at, 1.8), at, 1, pan)
    add(out, take("drum-0", rate=0.65, db=0), 0.72)
    add(out, weight(90, 33, 5, 0.35), 0.72)
    return room(rng, out, 2.0, 0.22, 3400)


def finale(rng):
    """Three blows, each with more behind it."""
    out = layers(6.6, take("cresc", start=2.4, length=1.6, attack=0.2, db=-9), take("cymcresc", start=1.9, length=2.4, attack=0.3, decay=2, db=-15, low=800))
    for i, (at, rate) in enumerate(((0, 0.8), (0.55, 0.75), (1.1, 0.65))):
        add(out, take(f"drum-{(1, 0, 4)[i]}", rate=rate, db=-2 + i), at, 1)
        add(out, weight(95, 36, 2 + 2 * i, 0.3), at)
    add(out, take("strike", rate=0.8, decay=0.5, db=-1), 1.1)
    add(out, take("gong-2", rate=0.94, decay=2.4, db=-7), 1.1)
    for play, note, at, pan, db in ((brass, 40, 0, 0, -5), (brass, 47, 0.55, -0.3, -5), (brass, 52, 1.1, 0.3, -4), (brass, 55, 1.1, -0.2, -5), (cello, 40, 1.1, 0, -5), (cello, 59, 1.1, 0.4, -5), (cello, 64, 1.1, -0.4, -5), (cello, 71, 1.1, 0.2, -6)):
        x = play(note, length=5.2 - at, attack=0.08, db=db)
        add(out, falling(x, len(x) / RATE, 2.2), at, 1, pan)
    for i, note in enumerate((76, 83, 88)):
        add(out, bowed(note, start=0.4, length=4, attack=0.03, decay=1.6, db=-5 - i), 1.12 + 0.05 * i, 1, (i - 1) * 0.5)
    return room(rng, out, 2.2, 0.24, 4000)


def wave_end(rng):
    """The hall comes to rest: three bowed notes down to the open fifth."""
    return layers(3.2, take("gscrape-1", rate=0.8, attack=0.03, decay=0.3, db=-14), (bowed(79, start=0.5, length=2, attack=0.04, decay=0.7, db=-3), 0, 0.3), (bowed(74, start=0.5, length=2, attack=0.04, decay=0.7, db=-2), 0.2, -0.3), (bowed(71, start=0.5, length=2.4, attack=0.04, decay=0.9, db=0), 0.42, 0), (cello(52, start=0.8, length=2.4, attack=0.1, decay=0.8, db=-3), 0.42, 0), (crystal(88, decay=0.6, db=-6), 0.62, 0.15))


def level(rng):
    return layers(1.0, crystal(83, decay=0.25), (crystal(88, decay=0.35, db=-1), 0.09, 0))


def leak(rng):
    """Glass goes under a heavy foot, over F against E."""
    return layers(2.4, take("shards", rate=0.8, start=0.6, decay=0.3, db=-2), take("impact", rate=0.5, decay=0.25), weight(105, 36, 5, 0.35), take("strike", rate=0.8, decay=0.15, db=-5), (brass(52, length=1.6, decay=0.5, db=-1), 0.02, -0.2), (brass(53, length=1.6, decay=0.5, db=-1), 0.02, 0.2), (bowed(77, start=0.6, length=1.6, attack=0.01, decay=0.5, db=-6), 0.02, 0))


def boss_death(rng):
    """A thing as large as a house comes down: it cracks, falls, rolls out, and leaves the gong."""
    parts = [(take("strike", rate=0.7, decay=0.5, db=0), 0, 0), (take("crash", rate=0.55, decay=0.6, db=0), 0.03, 0), (weight(110, 32, 8, 0.6), 0, 0), (take("shards", rate=0.7, start=0.2, decay=0.5, db=-5), 0.05, 0), (take("boom", rate=1, decay=1.4, db=-7), 0.1, 0), (take("gong-1", rate=0.8, decay=1.6, db=-7), 0.05, 0)]
    for i in range(10):
        parts.append((take(("crash", "stone-3", "brick", "crash", "stone-1")[i % 5], rate=rng.uniform(0.6, 1.0), decay=0.2, db=-5 - 1.1 * i), 0.2 + 0.14 * i + rng.uniform(0, 0.08), rng.uniform(-0.8, 0.8)))
    for i, note in enumerate((64, 71, 76, 83)):
        parts.append((bowed(note, start=0.4, length=3, attack=0.05, decay=1, db=-5), 0.8 + 0.13 * i, (i - 1.5) * 0.3))
    return room(rng, layers(4.6, *parts), 1.8, 0.2, 3800)


def scored(rng):
    """The end of a run: C over D to an open E, wide, with bells."""
    out = silence(8)
    chords = [(0.0, 1.7, ((low, 36), (cello, 52), (cello, 55), (cello, 64))), (1.5, 1.7, ((low, 38), (cello, 54), (cello, 57), (cello, 66))), (3.0, 4.8, ((low, 28), (cello, 40), (cello, 52), (cello, 59), (cello, 67), (cello, 71), (brass, 40), (brass, 47), (brass, 52)))]
    for at, length, notes in chords:
        for i, (play, note) in enumerate(notes):
            x = play(note, length=length, attack=0.2, db=-7 if play is not brass else -10)
            add(out, falling(x, len(x) / RATE, min(2.4, length / 2)), at, 1, ((i % 4) - 1.5) * 0.35)
    for at, note, db in ((0, 72, -4), (0.4, 76, -5), (0.8, 79, -5), (1.5, 74, -4), (1.9, 78, -5), (2.3, 81, -5), (3.0, 76, -1), (3.05, 83, -3), (3.3, 88, -4), (3.6, 90, -7)):
        add(out, bowed(note, start=0.5, length=3.6, attack=0.02, decay=1.2, db=db), at, 1, ((note % 5) - 2) * 0.2)
    for i, note in enumerate((88, 95, 100, 95, 91, 88)):
        add(out, crystal(note, decay=0.8, db=-9 - 0.6 * i), 3.3 + 0.32 * i, 1, (-1) ** i * 0.5)
    add(out, take("drum-0", rate=0.7, db=-2), 3.0)
    add(out, weight(95, 41, 4, 0.5), 3.0)
    add(out, take("gong-1", rate=0.94, decay=2, db=-11), 3.0)
    return room(rng, out, 2.4, 0.28, 4600)


def lost(rng):
    """The engine runs down: a current that sinks, five notes that fall, and the gate shuts."""
    out = silence(7.2)
    t = clock(3.4)
    hum = sum(np.sin(2 * np.pi * h * np.cumsum(41 + 41 * np.exp(-t / 0.9)) / RATE) / h ** 0.7 for h in range(1, 7)) * np.exp(-t / 1.3) * np.minimum(1, t / 0.05)
    add(out, hum, 0, 0.09)
    for play, note, pan in ((low, 28, 0), (cello, 40, 0), (cello, 47, -0.4), (cello, 55, 0.4), (cello, 64, 0)):
        x = play(note, length=6, attack=0.8, db=-9)
        add(out, falling(x, len(x) / RATE, 3.2), 0.2, 1, pan)
    at, gap = 0.0, 0.34
    for note in (83, 79, 78, 76, 71):
        add(out, bowed(note, start=0.5, length=2.6, attack=0.03, decay=0.8, db=-3), at, 1, 0.1)
        at, gap = at + gap, gap * 1.25
    add(out, take("impact", rate=0.45, decay=0.4, db=-2), at)
    add(out, weight(90, 33, 4, 0.5), at)
    add(out, bowed(64, start=0.5, length=3.5, attack=0.03, decay=1.4, db=-3), at)
    add(out, take("crash", rate=0.6, decay=0.5, db=-10), at)
    return room(rng, out, 2.2, 0.26, 3400)


# ---------- The page ----------

def hover(rng): return layers(0.12, take("stone-2", rate=2.2, decay=0.02, low=900))
def click(rng): return layers(0.22, take("stone-3", rate=1.2, decay=0.04), take("crack-3", rate=1.5, decay=0.02, db=-9), weight(170, 90, -8, 0.03))
def refuse(rng): return layers(0.55, take("stone-0", rate=0.55), take("brake-1", rate=0.45, decay=0.07, db=-3), (take("stone-0", rate=0.5), 0.12, 0), (take("brake-1", rate=0.42, decay=0.09, db=-3), 0.12, 0), weight(120, 80, -4, 0.06), (weight(110, 70, -4, 0.07), 0.12, 0))


BATTLE = {
    **{f"fire-{kind}-{turn}": (fire, kind, turn) for kind in range(8) for turn in range(3)},
    **{f"cast-{special}-{turn}": (cast, special, turn) for special in range(14) for turn in range(2)},
    **{f"hit-{kind}-{turn}": (hit, kind, turn) for kind in range(8) for turn in range(2)},
    **{f"crit-{size}-{turn}": (crit, size, turn) for size, turns in enumerate((4, 3, 2)) for turn in range(turns)},
    "crit-kill": (crit_kill,),
    **{f"streak-{n}": (streak, n) for n in (3, 5, 7, 9, 11, 13, 15)},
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

def struck(rng, name, note=None, decay=None):
    x = take(name, note, decay=decay)
    return np.stack([x, x], axis=1)


def bell(rng, note):
    """A crystal of the music: a chime with an edge, and metal bowed very softly behind it."""
    x = layers(3.4, crystal(note, decay=0.9), swelled(bowed(note, start=0.5, length=3.2, decay=1.1, db=-13), 0.3))
    return x


def bow(rng, name, note):
    """A bar of metal that is bowed and left to ring."""
    x = take(name, note, attack=0.12)
    return np.stack([x, x], axis=1)


def held(rng, name, note, seconds):
    """The steady part of a bowed or blown note as a loop: its end is laid over its start, so that the two melt."""
    x = take(name, note) if note else take(name)
    if name.startswith("low"):
        # The fifth overtone of a low string is its major third, which would turn E minor into E major.
        for overtone in (5, 10):
            x = signal.filtfilt(*signal.iirnotch(440 * 2 ** ((note - 69) / 12) * overtone, 12, RATE), x)
    count = int(seconds * RATE)
    lap = min(len(x) - count, int(1.5 * RATE))
    # Evens out a slow swell, which would come back with every round.
    window = RATE // 2
    level = np.sqrt(np.maximum(signal.fftconvolve(np.pad(x ** 2, window, mode="reflect"), np.hanning(2 * window) / window, "same")[window:-window], 0)) + 1e-5
    x = x / level * level.mean()
    out = x[:count].copy()
    fade = np.linspace(0, np.pi / 2, lap)
    out[:lap] = out[:lap] * np.sin(fade) + x[count:count + lap] * np.cos(fade)
    return np.stack([out, out], axis=1)


STRUCK = {
    **{f"bell-{n}": (bell, n) for n in (72, 76, 80, 84, 88, 92, 96)},
    **{f"bow-{n}": (bow, f"vibe-{n}", n) for n in (57, 64, 67, 74, 81, 88)},
    **{f"drum-{i}": (struck, f"drum-{i}") for i in range(4)},
    **{f"hand-{i}": (struck, f"hand-{i}") for i in range(4)},
    **{f"deep-{i}": (struck, f"bass-{i}") for i in range(2)},
    "timp-41": (struck, "timp", 41), "gong": (struck, "gong-1", None, 2.5), "plate-0": (struck, "brake-1", 71, 0.35), "plate-1": (struck, "brake-2", 76, 0.35), "stone-0": (struck, "stone-1"), "stone-1": (struck, "stone-4"),
    "swell": (struck, "cymcresc"), "scrape-0": (struck, "cymbow-1"), "scrape-1": (struck, "gscrape-1"),
}
# Loops. The seconds after which they repeat come first.
HELD = {
    **{f"low-{n}": (5.0, held, f"low-{n}", n) for n in (28, 33, 38)},
    **{f"cello-{n}": (5.0, held, f"cello-{n}", n) for n in (40, 47, 50, 57, 60, 64, 67)}, "cello-43": (3.9, held, "cello-43", 43), "cello-71": (3.1, held, "cello-71", 71),
    **{f"trem-{n}": (3.3, held, f"trem-{n}", n) for n in (40, 50, 57, 64)},
    **{f"brass-{n}": (3.9, held, f"brass-{n}", n) for n in (41, 46, 53)},
    "room": (7.4, held, "bowlow", None),
}
LOOPS = {"swarm": (4.0, swarm)}
