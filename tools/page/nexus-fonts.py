# /// script
# requires-python = "==3.14.*"
# dependencies = ["fonttools==4.60.1", "brotli==1.1.0"]
# ///
"""Cuts the fonts of the look Nexus down to the letters that the page uses, into web/src/looks/nexus/fonts.

    mise exec -- uv run tools/page/nexus-fonts.py

The results are committed with their licences, so this runs only when a letter is missing or a font has a new version.
Neither has a reserved name; the new ones only keep them apart from fonts that a visitor has installed.
"""

import hashlib
import io
import sys
import urllib.request
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

OUT = Path(__file__).resolve().parents[2] / "web/src/looks/nexus/fonts"
FROM = "https://raw.githubusercontent.com/google/fonts/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/"
LATIN = [*range(0x20, 0x7F), *range(0xA0, 0x100)]
SIGNS = [ord(c) for c in "–—‘’“”…·×−→←↑↓★✓∞½¼¾≈≤≥•"]
FONTS = [
    # Result, source, checksum, family, features.
    ("capitals", "aboreto/Aboreto-Regular.ttf", "fc702d535857fa2bda802647b9d55f82a07502d4acdfd95b47279b3bf479eaa1", "Nexus Capitals", ["kern"]),
    ("sans-400", "barlowsemicondensed/BarlowSemiCondensed-Regular.ttf", "e8c7242f612b13d026e18a94b63b0fd079e91a3faf009d1b6981dbb5f16d1153", "Nexus Sans", ["kern", "tnum", "lnum"]),
    ("sans-500", "barlowsemicondensed/BarlowSemiCondensed-Medium.ttf", "4998b693a190b76f2b11315844345a8546c1e2e6a320905507a9eed04edf8b48", "Nexus Sans", ["kern", "tnum", "lnum"]),
    ("sans-600", "barlowsemicondensed/BarlowSemiCondensed-SemiBold.ttf", "bd299f4bc5b44d30be8d42e9bad3a5df7d66af1cd55d0ed72a8b8916360a1424", "Nexus Sans", ["kern", "tnum", "lnum"]),
]
LICENCES = [("OFL-capitals.txt", "aboreto/OFL.txt"), ("OFL-sans.txt", "barlowsemicondensed/OFL.txt")]


def fetch(path):
    return urllib.request.urlopen(FROM + path, timeout=60).read()


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, path, checksum, family, features in FONTS:
        data = fetch(path)
        if hashlib.sha256(data).hexdigest() != checksum:
            sys.exit(f"{path} is not the file it was: {hashlib.sha256(data).hexdigest()}")
        font = TTFont(io.BytesIO(data))
        options = subset.Options(layout_features=features, hinting=False, notdef_outline=True, name_IDs=[0, 1, 2, 3, 4, 5, 6, 13, 14], flavor="woff2")
        cut = subset.Subsetter(options)
        cut.populate(unicodes=LATIN + SIGNS)
        cut.subset(font)
        style = font["name"].getDebugName(2) or "Regular"
        for record in font["name"].names:
            new = {1: family, 3: f"{family} {style}, cut for Gem TD", 4: f"{family} {style}", 6: f"{family} {style}".replace(" ", "")}.get(record.nameID)
            if new:
                record.string = new
        font.flavor = "woff2"
        font.save(OUT / f"{name}.woff2")
        print(f"{name}.woff2: {(OUT / f'{name}.woff2').stat().st_size / 1000:.0f} kB")
    for name, path in LICENCES:
        (OUT / name).write_bytes(fetch(path))


main()
