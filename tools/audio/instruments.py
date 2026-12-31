"""The instruments the game's own composer (web/src/looks/classic/audio-composer.ts) plays: a few notes each, shifted to the
rest. Struck ones carry their room with them. Held ones are loops that the game fades in and out.
"""

import numpy as np

from dsp import (LOOP, RATE, add, both, clock, ending, filtered, loop, midi, noise, rise, room, struck,
                 sweep, thump, warm)


def slow(rate, depth, offset=0.0):
    """A swell for a loop. `rate` in Hz has to be a multiple of 1 / LOOP."""
    return lambda t, side: 1 - depth * (0.5 + 0.5 * np.sin(2 * np.pi * (rate * t + offset + side * 0.23)))


def harmonics(count):
    """Octaves, fifths and ninths only. The fifth harmonic is a major third, which clashes with minor chords, and the
    seventh, eleventh and thirteenth fall outside the key on most roots."""
    return [k for k in range(1, count + 1) if all(k % prime for prime in (5, 7, 11, 13))]


def pad(rng, number):
    """Warm and hollow: three slightly different strings, few harmonics."""
    base = midi(number)
    voices = [(base * k * shift, level / k ** 1.7) for shift, level in ((1, 1), (1.0025, 0.7), (0.9975, 0.7))
              for k in harmonics(10)]
    air = filtered(noise(rng, LOOP, base * 1.8, base * 4.5), "lowpass", 4000)
    out = loop(voices, rng, slow(0.25, 0.25))
    # The air is noise, so its ends are blended to loop.
    blend = int(0.5 * RATE)
    ramp = np.linspace(0, 1, blend)[:, None]
    air[:blend] = air[:blend] * np.sqrt(ramp) + air[-blend:] * np.sqrt(1 - ramp)
    air[-blend:] *= np.sqrt(1 - ramp)
    return out + 0.05 * air


def choir(rng, number):
    """An open "ah" without a singer: harmonics under the shape of a mouth, each with a slow life of its own."""
    base = midi(number)
    t = np.arange(int(LOOP * RATE)) / RATE
    out = np.zeros((len(t), 2))
    for k in harmonics(27):
        frequency = base * k
        if frequency > 6000:
            break
        mouth = sum(level * np.exp(-0.5 * ((frequency - centre) / width) ** 2)
                    for centre, width, level in ((640, 170, 1), (1080, 190, 0.6), (2600, 350, 0.2), (300, 200, 0.5)))
        for side in (0, 1):
            for shift, rate in ((0.9985, 4.75), (1.0015, 5.25)):
                fitted = round(frequency * shift * LOOP) / LOOP
                bend = 0.0035 * frequency / rate
                out[:, side] += (mouth + 0.01) / k ** 0.3 * np.sin(
                    2 * np.pi * fitted * t + bend * np.sin(2 * np.pi * rate * t + side) + rng.uniform(0, 6))
    return out


def growl(rng, number):
    """A low bowed drone for bosses, that leans in twice a loop."""
    base = midi(number)
    voices = [(base * k * shift, 1 / k ** 1.15) for shift in (0.997, 1.003) for k in harmonics(18)]
    return warm(filtered(loop(voices, rng, slow(0.5, 0.6)), "lowpass", 1100, 1), 1.4)


def shiver(rng, number):
    """High whispering strings, a semitone apart, for when few lives are left. The one held discord."""
    voices = [(midi(number) * k, 1 / k ** 1.5) for k in (1, 2, 3)] + [(midi(number + 1) * k, 0.6 / k ** 1.5) for k in (1, 2, 3)]
    return loop(voices, rng, lambda t, side: (0.55 + 0.45 * np.sin(2 * np.pi * (9 * t + side * 0.25)))
                * (0.6 + 0.4 * np.sin(2 * np.pi * 0.25 * t)))


def bass(rng, number):
    """Round and soft: a low pluck with enough second and third harmonic for small speakers."""
    out = struck(rng, 2.6, midi(number), ((1, 1, 1.0), (2, 0.55, 0.7), (3, 0.28, 0.4), (4, 0.12, 0.25), (5, 0.06, 0.15)), 0.012, 0.0004)
    return room(rng, out, 0.5, 0.08, 1500)


def celeste(rng, number):
    """The melody: glass struck with felt."""
    base = midi(number)
    decay = 1.15 * (440 / base) ** 0.4
    out = struck(rng, 2.6, base, ((1, 1, decay), (2, 0.18, decay * 0.7), (2.756, 0.12, decay * 0.3), (4, 0.07, decay * 0.25),
                                  (5.404, 0.05, 0.07)), 0.003, 0.0003)
    return room(rng, out, 1.8, 0.42, 3600)


def mallet(rng, number):
    """The pulse of a wave: wood and felt, short."""
    base = midi(number)
    out = struck(rng, 0.9, base, ((1, 1, 0.26), (4, 0.24, 0.09), (9.6, 0.06, 0.02), (0.5, 0.15, 0.2)), 0.002)
    out += noise(rng, 0.9, 500, 2500) * (np.exp(-clock(0.9) / 0.006) * 0.12)[:, None]
    return room(rng, out, 0.8, 0.2, 3000)


def string(rng, number):
    """A plucked string (Karplus and Strong), for the running figures of a strong wave."""
    base = midi(number)
    count = int(1.5 * RATE)
    out = np.zeros((count, 2))
    for side, shift in enumerate((0.999, 1.001)):
        period = RATE / (base * shift) - 0.5
        whole = int(period)
        part = period - whole
        line = filtered(rng.standard_normal(whole + 2), "lowpass", 5200)
        y = np.zeros(count + whole + 2)
        # Plucked at a fifth of its length, which silences the fifth harmonic.
        y[:whole + 2] = line - np.roll(line, round(period / 5))
        # A period at a time: each is made only from the one before.
        damping = 0.5 ** (1 / (base * 0.28))
        for start in range(whole + 2, len(y), whole):
            at = np.arange(start, min(start + whole, len(y)))
            older, old = y[at - whole - 1], y[at - whole]
            y[at] = damping * ((1 - part) * old + part * older) * 0.5 + damping * 0.5 * (
                (1 - part) * older + part * y[np.maximum(at - whole - 2, 0)])
        out[:, side] = y[:count]
    out = filtered(out, "highpass", base * 0.7) * (rise(clock(1.5), 0.001) * ending(clock(1.5)))[:, None]
    return room(rng, out, 1.0, 0.25, 3600)


def kick(rng):
    return room(rng, both(thump(0.5, 110, 46, 0.03, 0.12)), 0.4, 0.08, 1500)


def drum(rng):
    """A big skin drum in a hall, tuned like a kettledrum: root, fifth and octave of the key."""
    out = both(thump(1.4, 132, 58, 0.06, 0.3))
    out += struck(rng, 1.4, midi(38), ((1, 0.4, 0.25), (1.5, 0.35, 0.16), (2, 0.3, 0.12), (3, 0.22, 0.08)))
    out += noise(rng, 1.4, 250, 1800) * (np.exp(-clock(1.4) / 0.014) * 0.6)[:, None]
    return room(rng, warm(out, 1.4), 1.4, 0.3, 2000)


def shaker(rng):
    t = clock(0.16)
    return noise(rng, 0.16, 4200, 11000) * (rise(t, 0.02) * np.exp(-np.maximum(t - 0.02, 0) / 0.028))[:, None]


def pebble(rng):
    """Two stones tapped together: the game's own hi-hat."""
    base = rng.uniform(1250, 1500)
    out = struck(rng, 0.2, base, ((1, 1, 0.018), (1.62, 0.6, 0.012), (2.4, 0.4, 0.008)), 0.0006)
    return room(rng, out, 0.4, 0.15, 3500)


def tick(rng):
    """A clock made of glass."""
    return room(rng, struck(rng, 0.2, midi(93), ((1, 1, 0.03), (2.756, 0.4, 0.015)), 0.0008), 0.5, 0.2)


def swell(rng):
    """Air that rises over a bar and leads into the next one."""
    seconds = 3.2
    t = clock(seconds)
    out = sweep(rng, seconds, 700, 6500, 1.8) * (rise(t, 3.0) ** 2 * rise(seconds - t, 0.12))[:, None]
    return room(rng, out, 0.8, 0.2)


HELD = {
    **{f"pad-{n}": (pad, n) for n in (50, 56, 62, 68)},
    **{f"choir-{n}": (choir, n) for n in (57, 63, 69)},
    **{f"growl-{n}": (growl, n) for n in (38, 45)},
    "shiver-81": (shiver, 81),
}
STRUCK = {
    **{f"bass-{n}": (bass, n) for n in (31, 38, 45)},
    **{f"celeste-{n}": (celeste, n) for n in (65, 71, 77, 83)},
    **{f"mallet-{n}": (mallet, n) for n in (52, 58, 64, 70)},
    **{f"string-{n}": (string, n) for n in (62, 68, 74, 80)},
    **{f"{make.__name__}-{v}": (make,) for make in (drum, shaker, pebble) for v in range(2)},
    **{make.__name__: (make,) for make in (kick, tick, swell)},
}
