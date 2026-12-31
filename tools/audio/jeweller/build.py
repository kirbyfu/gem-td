# /// script
# requires-python = "==3.14.*"
# dependencies = ["numpy==2.5.3", "scipy==1.18.1"]
# ///
"""Mix the sounds of Jeweller from the recordings in sources/ into build/audio-jeweller, and check the encoded files.

    mise run audio:jeweller                                  # everything
    mise exec -- uv run --script tools/audio/jeweller/build.py look combine-chord-0    # WAV and spectrogram in build/audio-jeweller/look

The sounds of a group share one file, because a hundred small ones would each carry the codec's tables and cost a
request. clips.json says where in it each sound is. The sounds are described in sounds.py.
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

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

import sounds
from dsp import LOOP_MARGIN, RATE, filtered, loudness_db, mastered

BUILD = HERE.parents[2] / "build" / "audio-jeweller"
GAP = 0.05
LOUDNESS = -20
# What is nearly all lows would be driven into the ceiling by a measure that hardly hears them.
DEEP = {"bass": -25, "drum": -25, "timpani": -25, "pizz": -22}

# Group: channels, Vorbis quality, sounds, loops.
GROUPS = {"battle": (1, 4, sounds.BATTLE, sounds.LOOPS), "moments": (2, 4, sounds.MOMENTS, {}), "music": (1, 4, sounds.STRUCK, sounds.HELD)}


def make(job):
    """One mastered sound and the seconds it repeats after, if it does."""
    name, recipe, channels, looped = job
    seconds = recipe[0] if looped else None
    function, *values = recipe[1:] if looped else recipe
    x = function(np.random.default_rng(zlib.crc32(name.encode())), *values, *([seconds] if looped else []))
    if channels == 1:
        x = np.repeat(x.mean(axis=1)[:, None], 2, axis=1)
    if looped:
        margin = int(LOOP_MARGIN * RATE)
        x = x * 10 ** ((LOUDNESS - loudness_db(x)) / 20)
        x *= min(1, 10 ** (-3 / 20) / np.abs(x).max())
        x = np.concatenate([x[-margin:], x, x[:margin]])
    else:
        x = trimmed(mastered(x, DEEP.get(name.split("-")[0], LOUDNESS)))
    return name, x[:, :channels].astype("<f4"), seconds


def trimmed(x):
    """Without a tail that nobody can hear, and with an end that doesn't click."""
    loud = np.flatnonzero(np.abs(x).max(axis=1) > 10 ** (-58 / 20))
    x = x[:min(len(x), loud[-1] + RATE // 50)].copy()
    fade = min(len(x), RATE // 25)
    x[-fade:] *= np.linspace(1, 0, fade)[:, None]
    return x


def jobs(group):
    channels, _, struck, loops = GROUPS[group]
    return [(name, recipe, channels, looped) for part, looped in ((struck, False), (loops, True)) for name, recipe in part.items()]


def encode(samples, path, quality):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", str(samples.shape[1]), "-i", "-", "-c:a", "libvorbis", "-q:a", str(quality),
                    "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact", str(path)], input=samples.tobytes(), check=True)


def check(path, samples, clips):
    """Measures the decoded file, because encoding can raise peaks. Answers what is wrong with it."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    audio = np.frombuffer(raw, "<f4").reshape(-1, samples.shape[1])
    peak = 20 * np.log10(np.abs(audio).max())
    problems = [f"peak is {peak:.1f} dB"] if peak > -1 else []
    if abs(len(audio) - len(samples)) > RATE * 0.02:
        problems.append(f"it lasts {len(audio) / RATE:.3f} s, not {len(samples) / RATE:.3f} s")
    levels = []
    for name, (start, length, repeats) in clips.items():
        part = audio[round(start * RATE):round((start + length) * RATE)]
        level = loudness_db(part if part.shape[1] == 2 else np.repeat(part, 2, axis=1))
        levels.append(level)
        wanted = DEEP.get(name.split("-")[0], LOUDNESS)
        if not np.isfinite(part).all() or abs(level - wanted) > 3:
            problems.append(f"{name} has {level:.1f} dB, not {wanted}")
        if abs(part.mean()) > 0.003:
            problems.append(f"{name} is off centre by {part.mean():.4f}")
        first = np.flatnonzero(np.abs(part).max(axis=1) > 0.03 * np.abs(part).max())[0] / RATE
        if not repeats and first > 0.05 and not name.endswith(("gather", "swell")) and not name.startswith("bowed"):
            problems.append(f"{name} begins {first * 1000:.0f} ms late")
        if repeats:
            # The step from the last sample to the first against those around it.
            seam = np.abs(audio[round((start + length) * RATE) - 1] - part[0]).max()
            usual = np.quantile(np.abs(np.diff(part, axis=0)), 0.999)
            if seam > 2 * usual:
                problems.append(f"{name} jumps by {seam:.4f} where it repeats, usual is {usual:.4f}")
    print(f"{path.name}: {len(clips)} sounds, {path.stat().st_size / 1000:.0f} kB, {len(audio) / RATE:.1f} s, peak {peak:.1f} dB, loudness {min(levels):.1f} to {max(levels):.1f} dB")
    return problems


def build():
    BUILD.mkdir(parents=True, exist_ok=True)
    index, failed = {}, False
    with Pool() as pool:
        for group, (channels, quality, _, _) in GROUPS.items():
            clips, parts, at = {}, [], 0
            gap = np.zeros((int(GAP * RATE), channels), "<f4")
            for name, x, seconds in pool.map(make, jobs(group), chunksize=1):
                # Start and length in seconds, for a loop of the part that repeats, and whether it does.
                clips[name] = [round((at + (LOOP_MARGIN * RATE if seconds else 0)) / RATE, 6), seconds or round(len(x) / RATE, 6), int(seconds is not None)]
                parts += [x, gap]
                at += len(x) + len(gap)
            samples = np.concatenate(parts)
            path = BUILD / f"{group}.ogg"
            encode(samples, path, quality)
            for problem in check(path, samples, clips):
                print(f"FAILED {group}: {problem}", file=sys.stderr)
                failed = True
            index[group] = {name: clip[:2] for name, clip in clips.items()}
    if not failed:
        (BUILD / "clips.json").write_text(json.dumps(index, indent=1) + "\n")
    sys.exit(failed)


def look(names):
    out = BUILD / "look"
    out.mkdir(parents=True, exist_ok=True)
    known = {job[0]: job for group in GROUPS for job in jobs(group)}
    for name in names:
        _, x, _ = make(known[name])
        with wave.open(str(out / f"{name}.wav"), "wb") as file:
            file.setparams((x.shape[1], 2, RATE, 0, "NONE", ""))
            file.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(out / f"{name}.wav"), "-lavfi",
                        "aformat=channel_layouts=mono,showspectrumpic=s=700x360:scale=log:fscale=log:start=30:stop=16000:legend=1", str(out / f"{name}.png")], check=True)
        print(out / f"{name}.png")


if __name__ == "__main__":
    look(sys.argv[2:]) if sys.argv[1:2] == ["look"] else build()
