"""Building blocks for the sounds of all looks: mixing, filters, low blows, rooms and levels.

Sounds are float arrays of (samples, 2). Everything random takes a seeded generator.
"""

import numpy as np
from scipy import signal

RATE = 48_000


def clock(seconds):
    return np.arange(int(round(seconds * RATE))) / RATE


def silence(seconds):
    return np.zeros((int(round(seconds * RATE)), 2))


def both(mono):
    return np.repeat(mono[:, None], 2, axis=1)


def add(target, sound, at=0.0, gain=1.0, pan=0.0):
    """Mixes `sound` into `target` from `at` seconds; what sticks out at the end is cut."""
    start = int(at * RATE)
    count = min(len(sound), len(target) - start)
    if count <= 0:
        return target
    if sound.ndim == 1:
        sound = both(sound)
    sides = np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)]) * np.sqrt(2)
    target[start:start + count] += sound[:count] * gain * sides
    return target


def filtered(x, kind, corner, order=2):
    return signal.sosfilt(signal.butter(order, corner, kind, fs=RATE, output="sos"), x, axis=0)


def rise(t, attack):
    """0 to 1 without a corner at either end."""
    return np.sin(np.clip(t / attack, 0, 1) * np.pi / 2) ** 2


def ending(t):
    """Lets what still rings die away at the end; cut off, it would click."""
    return rise(t[-1] - t, t[-1] * 0.2)


def glide(seconds, start, end, fall, decay, attack=0.002):
    """A sine that falls (or climbs) from `start` to `end` Hz with time constant `fall`. The phase stays smooth."""
    t = clock(seconds)
    phase = 2 * np.pi * np.cumsum(end + (start - end) * np.exp(-t / fall)) / RATE
    return np.sin(phase) * np.exp(-t / decay) * rise(t, attack) * ending(t)


def thump(seconds, start, end, fall=0.035, decay=0.13):
    """A low blow. Its octave and twelfth carry it on speakers that have no bass."""
    return (glide(seconds, start, end, fall, decay) + 0.45 * glide(seconds, start * 2, end * 2, fall, decay * 0.7)
            + 0.22 * glide(seconds, start * 3, end * 3, fall, decay * 0.5))


def room(rng, x, seconds=1.2, wet=0.25, dark=4200):
    """Adds a hall whose highs die first. The result is longer by `seconds`."""
    t = clock(seconds)
    tail = rng.standard_normal((len(t), 2))
    bright = filtered(tail, "lowpass", dark) * np.exp(-t / (seconds / 7))[:, None]
    low = filtered(tail, "lowpass", dark / 4) * np.exp(-t / (seconds / 4.5))[:, None]
    tail = filtered(bright + low, "highpass", 180) * rise(t, 0.012)[:, None]
    tail /= np.sqrt((tail ** 2).sum(axis=0))
    long = np.concatenate([x, np.zeros((len(t), 2))])
    return long + wet * signal.fftconvolve(long, tail, axes=0)[:len(long)]


# Seconds kept on both sides of a loop, so that the codec has the same surroundings at both ends.
LOOP_MARGIN = 0.06


def loudness_db(x):
    """The loudest 100 ms, without the lows that small speakers leave out."""
    heard = filtered(x, "highpass", 200)
    window = min(RATE // 10, len(heard))
    energy = np.convolve((heard ** 2).mean(axis=1), np.ones(window) / (RATE // 10), "valid")
    return 10 * np.log10(max(energy.max(), 1e-12))


PEAK = 10 ** (-3 / 20)


def mastered(x, target=-20.0, fade=0.03):
    """Brings a sound to a loudness, so that the game's gains compare, and rounds off peaks above -3 dB."""
    x = filtered(x, "highpass", 28)
    x = x * 10 ** ((target - loudness_db(x)) / 20)
    over = np.abs(x) > PEAK * 0.6
    knee = PEAK * 0.6
    x = np.where(over, np.sign(x) * (knee + (PEAK - knee) * np.tanh((np.abs(x) - knee) / (PEAK - knee))), x)
    count = int(fade * RATE)
    x[-count:] *= np.linspace(1, 0, count)[:, None] ** 2
    return x
