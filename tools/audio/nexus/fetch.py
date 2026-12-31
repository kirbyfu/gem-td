# /// script
# requires-python = "==3.14.*"
# dependencies = []
# ///
"""Cut the recordings that the sound of Nexus is made of out of their originals, into sources/*.ogg, which are kept in the repository.

    mise exec -- uv run --script tools/audio/nexus/fetch.py [name ...]    # default: those that are missing

Only for adding or recutting one: the game's build never needs the network. sources.json says for each recording where it comes
from, its checksum, which part of it is used, and its measured pitch as a MIDI number if it has one. All are CC0, see docs/CREDITS.md.
"""

import hashlib
import json
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
SOURCES = json.loads((HERE / "sources.json").read_text())


def fetch(name):
    source = SOURCES[name]
    request = urllib.request.Request(source["url"], headers={"User-Agent": "Mozilla/5.0"})
    data = urllib.request.urlopen(request, timeout=60).read()
    if hashlib.sha256(data).hexdigest() != source["sha256"]:
        raise SystemExit(f"{name}: the file behind {source['url']} is not the one that was checked")
    with tempfile.NamedTemporaryFile() as file:
        file.write(data)
        file.flush()
        cut = ["-ss", str(source["start"]), "-t", str(source["length"]), "-i", file.name, "-ac", "1", "-ar", "48000"]
        measured = subprocess.run(["ffmpeg", "-hide_banner", *cut, "-af", "highpass=f=25,volumedetect", "-f", "null", "-"], capture_output=True, text=True, check=True).stderr
        peak = float(measured.split("max_volume:")[1].split()[0])
        subprocess.run(["ffmpeg", "-v", "error", "-y", *cut, "-af", f"highpass=f=25,volume={-2 - peak}dB", "-c:a", "libvorbis", "-q:a", "6",
                        "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact", str(HERE / "sources" / f"{name}.ogg")], check=True)
    print(name)


if __name__ == "__main__":
    for name in sys.argv[1:] or [name for name in SOURCES if not (HERE / "sources" / f"{name}.ogg").exists()]:
        fetch(name)
