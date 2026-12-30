# /// script
# requires-python = "==3.14.*"
# dependencies = ["numpy==2.5.3", "scipy==1.18.1"]
# ///
"""Synthesise the game's sounds into build/audio and check the encoded files.

    mise run audio:build                       # everything
    mise run audio:look combine-chord pad-62   # spectrograms of these, as build/audio/look/*.png, with WAVs

The sounds of a group share one file, because a hundred small ones would each carry the codec's tables and cost a
request. clips.json says where in it each sound is. Sounds are functions in effects.py and instruments.py.
"""

import sys

sys.dont_write_bytecode = True

import json
import subprocess
import wave
import zlib
from multiprocessing import Pool
from pathlib import Path

import numpy as np

import effects
import instruments
from dsp import LOOP, LOOP_MARGIN, RATE, loudness_db, mastered

BUILD = Path(__file__).resolve().parents[2] / "build" / "audio"
MAX_PEAK_DB = -1.0
GAP = 0.05  # seconds of silence between sounds
# Every sound is made this loud, so that the gains in web/src compare. The lows count for little in that measure, so
# instruments that are nearly all lows would be driven into the ceiling by it.
LOUDNESS = -20
DEEP = {"bass": -27, "kick": -27}

# Group: channels, Vorbis quality, sounds, loops.
GROUPS = {
    "battle": (1, 4, effects.BATTLE, effects.LOOPS),
    "moments": (2, 4, effects.MOMENTS, {}),
    "music": (2, 4, instruments.STRUCK, instruments.HELD),
}


def make(job):
    """One mastered sound. Its seed is its name, so a new sound leaves the others as they are."""
    name, (function, *values), channels, looped = job
    x = function(np.random.default_rng(zlib.crc32(name.encode())), *values)
    if channels == 1:
        x = np.repeat(x.mean(axis=1)[:, None], 2, axis=1)
    if not looped:
        x = trimmed(mastered(x, DEEP.get(name.split("-")[0], LOUDNESS)))
    else:
        margin = int(LOOP_MARGIN * RATE)
        x = x * 10 ** ((LOUDNESS - loudness_db(x)) / 20)
        x *= min(1, 10 ** (-3 / 20) / np.abs(x).max())
        x = np.concatenate([x[-margin:], x, x[:margin]])
    return name, x[:, :channels].astype("<f4")


def trimmed(x):
    """Without a tail that nobody can hear, and with an end that doesn't click."""
    loud = np.flatnonzero(np.abs(x).max(axis=1) > 10 ** (-62 / 20))
    x = x[:min(len(x), loud[-1] + RATE // 50)].copy()
    fade = min(len(x), RATE // 50)
    x[-fade:] *= np.linspace(1, 0, fade)[:, None]
    return x


def jobs(group):
    channels, _, sounds, loops = GROUPS[group]
    return [(name, recipe, channels, looped) for part, looped in ((sounds, False), (loops, True)) for name, recipe in part.items()]


def encode(samples, path, quality):
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", str(samples.shape[1]), "-i", "-",
         "-c:a", "libvorbis", "-q:a", str(quality), "-map_metadata", "-1", "-fflags", "+bitexact",
         "-flags:a", "+bitexact", str(path)],
        input=samples.tobytes(), check=True)


def check(path, samples, clips):
    """Measures the decoded file, because encoding can raise peaks. Answers what is wrong with it."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    audio = np.frombuffer(raw, "<f4").reshape(-1, samples.shape[1])
    peak = 20 * np.log10(np.abs(audio).max())
    print(f"{path.name}: {len(clips)} sounds, {path.stat().st_size / 1000:.0f} kB, {len(audio) / RATE:.1f} s, peak {peak:.2f} dB")
    problems = [f"peak is above {MAX_PEAK_DB} dB"] if peak > MAX_PEAK_DB else []
    if abs(len(audio) - len(samples)) > RATE * 0.02:
        problems.append(f"it lasts {len(audio) / RATE:.3f} s, not {len(samples) / RATE:.3f} s")
    for name, (start, length, *_) in clips.items():
        part = audio[round(start * RATE):round((start + length) * RATE)]
        level = 20 * np.log10(np.sqrt(np.mean(part ** 2)) + 1e-9)
        if not np.isfinite(part).all() or level < -50:
            problems.append(f"{name} is silent ({level:.1f} dB)")
        if abs(part.mean()) > 0.003:
            problems.append(f"{name} is off centre by {part.mean():.4f}")
    return problems


def build():
    BUILD.mkdir(parents=True, exist_ok=True)
    index, failed = {}, False
    with Pool() as pool:
        for group, (channels, quality, _, _) in GROUPS.items():
            clips, parts, at = {}, [], 0
            gap = np.zeros((int(GAP * RATE), channels), "<f4")
            for (name, x), (_, _, _, looped) in zip(pool.map(make, jobs(group)), jobs(group)):
                # Start and length in seconds. For a loop, of the part that repeats.
                clips[name] = [round((at + (LOOP_MARGIN * RATE if looped else 0)) / RATE, 6), LOOP if looped else round(len(x) / RATE, 6)]
                parts += [x, gap]
                at += len(x) + len(gap)
            samples = np.concatenate(parts)
            path = BUILD / f"{group}.ogg"
            encode(samples, path, quality)
            for problem in check(path, samples, clips):
                print(f"FAILED {group}: {problem}", file=sys.stderr)
                failed = True
            index[group] = clips
    # Last, so that a failed build leaves mise's outputs older than the scripts.
    if not failed:
        (BUILD / "clips.json").write_text(json.dumps(index, indent=1) + "\n")
    sys.exit(failed)


def look(names):
    """Spectrogram and WAV of each sound."""
    out = BUILD / "look"
    out.mkdir(parents=True, exist_ok=True)
    known = {job[0]: job for group in GROUPS for job in jobs(group)}
    for name in names:
        _, x = make(known[name])
        with wave.open(str(out / f"{name}.wav"), "wb") as file:
            file.setparams((x.shape[1], 2, RATE, 0, "NONE", ""))
            file.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(out / f"{name}.wav"), "-lavfi",
                        "aformat=channel_layouts=mono,showspectrumpic=s=700x360:scale=log:fscale=log:start=30:stop=16000:legend=1",
                        str(out / f"{name}.png")], check=True)
        print(out / f"{name}.png")


if __name__ == "__main__":
    look(sys.argv[2:]) if sys.argv[1:2] == ["look"] else build()
