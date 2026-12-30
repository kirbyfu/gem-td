"""Building blocks for the sounds: struck modes, noise, stone, rooms, seamless loops and levels.

Sounds are float arrays of (samples, 2). Everything random takes a seeded generator.
"""

import numpy as np
from scipy import signal

RATE = 48_000
# The key of the whole game: D minor, and within it the pentatonic D F G A C, which sits on every chord the
# music plays. Only sounds that are meant to hurt use the B flat.
SCALE = (0, 3, 5, 7, 10)
D4 = 293.6648


def note(step):
    """Hz of a step of the pentatonic; 0 is D4, 5 is D5."""
    return D4 * 2 ** ((SCALE[step % 5] + 12 * (step // 5)) / 12)


def midi(number):
    return 440 * 2 ** ((number - 69) / 12)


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


def noise(rng, seconds, low, high, stereo=True):
    """Band noise with a peak of 1."""
    count = int(round(seconds * RATE))
    x = filtered(rng.standard_normal((count, 2 if stereo else 1)), "bandpass", (low, high))
    return (x if stereo else both(x[:, 0])) / np.abs(x).max()


def sweep(rng, seconds, start, end, width=1.4):
    """Noise through a band that glides from `start` to `end` Hz: overlapping windows, each filtered on its own."""
    size, hop = 2048, 512
    count = int(round(seconds * RATE))
    window = np.hanning(size)
    out = np.zeros((count + size, 2))
    frequencies = np.fft.rfftfreq(size, 1 / RATE)
    for at in range(0, count, hop):
        centre = start * (end / start) ** (at / count)
        shape = np.exp(-0.5 * (np.log2(np.maximum(frequencies, 1) / centre) / (width / 2)) ** 2)
        for side in (0, 1):
            grain = np.fft.irfft(np.fft.rfft(rng.standard_normal(size) * window) * shape, size)
            out[at:at + size, side] += grain * window / np.sqrt(centre)
    out = out[:count]
    return out / np.abs(out).max()


def rise(t, attack):
    """0 to 1 without a corner at either end."""
    return np.sin(np.clip(t / attack, 0, 1) * np.pi / 2) ** 2


def ending(t):
    """Lets what still rings die away at the end; cut off, it would click."""
    return rise(t[-1] - t, t[-1] * 0.2)


def struck(rng, seconds, base, modes, attack=0.0015, detune=0.0006):
    """A struck solid: `modes` are (ratio, level, decay in seconds). Left and right are slightly apart, but not so
    much that they cancel when a phone adds them up. The modes start nearly together, which gives the blow."""
    t = clock(seconds)
    out = np.zeros((len(t), 2))
    for ratio, level, decay in modes:
        frequency = base * ratio
        if frequency > 17_000:
            continue
        phase = rng.uniform(-0.4, 0.4)
        for side, shift in enumerate((1 - detune, 1 + detune)):
            out[:, side] += level * np.sin(2 * np.pi * frequency * shift * t + phase + side * 0.4) * np.exp(-t / decay)
    return out * (rise(t, attack) * ending(t))[:, None]


def glide(seconds, start, end, fall, decay, attack=0.002):
    """A sine that falls (or climbs) from `start` to `end` Hz with time constant `fall`. The phase stays smooth."""
    t = clock(seconds)
    phase = 2 * np.pi * np.cumsum(end + (start - end) * np.exp(-t / fall)) / RATE
    return np.sin(phase) * np.exp(-t / decay) * rise(t, attack) * ending(t)


def thump(seconds, start, end, fall=0.035, decay=0.13):
    """A low blow. Its octave and twelfth carry it on speakers that have no bass."""
    return (glide(seconds, start, end, fall, decay) + 0.45 * glide(seconds, start * 2, end * 2, fall, decay * 0.7)
            + 0.22 * glide(seconds, start * 3, end * 3, fall, decay * 0.5))


def stones(rng, seconds, count, low=260, high=1900, spread=0.12):
    """Pebbles falling: many small knocks, dense at first and getting sparser and quieter."""
    out = silence(seconds)
    for _ in range(count):
        at = min(rng.exponential(spread), seconds - 0.06)
        size = rng.uniform(0, 1)
        base = low * (high / low) ** (1 - size)
        length = 0.02 + 0.05 * size
        t = clock(0.09)
        knock = sum(np.sin(2 * np.pi * base * ratio * t + rng.uniform(0, 6)) * np.exp(-t / (length * decay))
                    for ratio, decay in ((1, 0.4), (1.83, 0.25), (2.71, 0.16)))
        knock += rng.standard_normal(len(t)) * np.exp(-t / 0.004) * 0.8
        add(out, knock * rise(t, 0.0006) * ending(t), at, (0.25 + 0.75 * size) * np.exp(-at / (spread * 2.2)), rng.uniform(-0.6, 0.6))
    return filtered(out, "lowpass", 5200)


def glitter(rng, seconds, count, low=10, high=19, spread=None, decay=0.09):
    """Tiny glass pings on notes of the key, spread over the time or, with `spread`, dying away."""
    out = silence(seconds)
    for _ in range(count):
        at = rng.uniform(0, seconds * 0.8) if spread is None else min(rng.exponential(spread), seconds * 0.9)
        ping = struck(rng, min(decay * 6, seconds), note(int(rng.integers(low, high))), ((1, 1, decay), (2.76, 0.25, decay * 0.4)))
        add(out, ping, at, rng.uniform(0.25, 1), rng.uniform(-0.9, 0.9))
    return out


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


def warm(x, drive=1.5):
    """Rounds off peaks, which adds quiet lower harmonics."""
    x = x / np.abs(x).max()
    return np.tanh(x * drive) / np.tanh(drive)


LOOP = 4.0  # seconds
# Kept on both sides of a loop, so that the codec has the same surroundings at both ends.
LOOP_MARGIN = 0.06


def loop(partials, rng, motion=None):
    """A sound that repeats without a seam, because every frequency in it fits the loop a whole number of times.
    `partials` are (Hz, level). `motion(t, side)` may bend the level; its rates have to fit the loop too."""
    t = np.arange(int(LOOP * RATE)) / RATE
    out = np.zeros((len(t), 2))
    for frequency, level in partials:
        for side in (0, 1):
            fitted = round(frequency * (1 + (side - 0.5) * 0.0008) * LOOP) / LOOP
            out[:, side] += level * np.sin(2 * np.pi * fitted * t + rng.uniform(0, 2 * np.pi))
    if motion is not None:
        out *= np.stack([motion(t, side) for side in (0, 1)], axis=1)
    return out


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
