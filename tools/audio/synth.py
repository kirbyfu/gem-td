# /// script
# requires-python = "==3.14.*"
# dependencies = ["numpy==2.5.3", "scipy==1.18.1"]
# ///
"""Synthesise the game's sounds into build/audio, then check the encoded files.

    mise run audio:build
"""

import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy import signal

RATE = 48_000
BUILD = Path(__file__).resolve().parents[2] / "build" / "audio"
# Vorbis overshoots a little, so master below the limit that is checked after decoding.
MASTER_PEAK = 10 ** (-3 / 20)
MAX_PEAK_DB = -1.0


def clock(seconds):
    return np.arange(int(seconds * RATE)) / RATE


def band_noise(rng, count, low, high):
    sos = signal.butter(2, (low, high), "bandpass", fs=RATE, output="sos")
    noise = signal.sosfilt(sos, rng.standard_normal(count))
    return noise / np.abs(noise).max()


def place():
    """Setting a gem in its socket: low thud, grit of stone, then a crystalline shimmer."""
    rng = np.random.default_rng(7)
    seconds = 1.4
    t = clock(seconds)

    # Thud: a sine falling from 150 to 52 Hz. Integrating the frequency keeps the phase smooth.
    frequency = 52 + 98 * np.exp(-t / 0.035)
    thud = np.sin(2 * np.pi * np.cumsum(frequency) / RATE) * np.exp(-t / 0.13)
    # A quieter octave keeps the thud audible on laptop speakers.
    thud += 0.35 * np.sin(4 * np.pi * np.cumsum(frequency) / RATE) * np.exp(-t / 0.08)
    grit = band_noise(rng, len(t), 350, 2600) * np.exp(-t / 0.022)

    # Shimmer: inharmonic partials like a struck glass bar. Each is a slightly detuned stereo
    # pair, higher ones start later and die sooner.
    shimmer = np.zeros((len(t), 2))
    base = 1174.7  # D6
    for i, ratio in enumerate((1.0, 1.5, 2.0, 2.76, 4.07, 5.4, 7.1)):
        start = 0.03 + 0.022 * i
        local = np.maximum(t - start, 0)
        envelope = (1 - np.exp(-local / 0.004)) * np.exp(-local / (0.42 / (1 + 0.35 * i)))
        for channel, detune in enumerate((0.9985, 1.0015)):
            phase = rng.uniform(0, 2 * np.pi)
            tone = np.sin(2 * np.pi * base * ratio * detune * local + phase)
            shimmer[:, channel] += tone * envelope / (1 + 0.55 * i)
    shimmer /= np.abs(shimmer).max()

    mix = (thud + 0.4 * grit)[:, None] + 0.38 * shimmer
    fade = np.minimum(1, (seconds - t) / 0.08)
    attack = np.minimum(1, t / 0.002)
    return mix * (fade * attack)[:, None]


def encode(samples, path):
    samples = samples / np.abs(samples).max() * MASTER_PEAK
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "-",
         "-c:a", "libvorbis", "-q:a", "5", "-map_metadata", "-1", "-fflags", "+bitexact",
         "-flags:a", "+bitexact", str(path)],
        input=samples.astype("<f4").tobytes(), check=True)


def check(path, expected_seconds):
    """Measure the decoded file, because encoding can raise peaks. Float output keeps overshoot."""
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-"],
        capture_output=True, check=True).stdout
    audio = np.frombuffer(raw, "<f4").reshape(-1, 2)
    seconds = len(audio) / RATE
    peak = np.abs(audio).max()
    peak_db = 20 * np.log10(peak)
    rms_db = 20 * np.log10(np.sqrt(np.mean(audio ** 2)))
    clipped = int(np.count_nonzero(np.abs(audio) >= 1.0))
    print(f"{path}: {path.stat().st_size} bytes, {seconds:.3f} s, peak {peak_db:.2f} dBFS, "
          f"rms {rms_db:.2f} dBFS, {clipped} clipped samples, DC {audio.mean():+.5f}, "
          f"last sample {np.abs(audio[-1]).max():.5f}")
    problems = []
    if clipped or peak_db > MAX_PEAK_DB:
        problems.append(f"peak is above {MAX_PEAK_DB} dBFS")
    if abs(seconds - expected_seconds) > 0.02:
        problems.append(f"expected {expected_seconds:.3f} s")
    return problems


SOUNDS = {"place": place}


def main():
    BUILD.mkdir(parents=True, exist_ok=True)
    failed = False
    for name, make in SOUNDS.items():
        samples, path = make(), BUILD / f"{name}.ogg"
        encode(samples, path)
        for problem in check(path, len(samples) / RATE):
            print(f"FAILED {name}: {problem}", file=sys.stderr)
            failed = True
    sys.exit(failed)


if __name__ == "__main__":
    main()
