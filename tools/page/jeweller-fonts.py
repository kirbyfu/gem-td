# /// script
# requires-python = "==3.14.*"
# dependencies = ["fonttools==4.60.1", "brotli==1.1.0"]
# ///
"""Cuts the fonts of the look Jeweller down to the letters that the page uses, into web/src/looks/jeweller/fonts.

    mise exec -- uv run tools/page/jeweller-fonts.py

The results are committed with their licences, so this runs only when a letter is missing or a font has a new version.
Adobe keeps the name "Source" for its own files (Reserved Font Name), so ours, which is changed, has another.
"""

import hashlib
import io
import sys
import urllib.request
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

OUT = Path(__file__).resolve().parents[2] / "web/src/looks/jeweller/fonts"
FROM = "https://raw.githubusercontent.com/google/fonts/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/"
LATIN = [*range(0x20, 0x7F), *range(0xA0, 0x100)]
SIGNS = [ord(c) for c in "–—‘’“”…·×−→←↑↓★✓∞½¼¾≈≤≥•"]
FONTS = [
    # Result, source, checksum, family, features, weights.
    ("cormorant", "cormorantgaramond/CormorantGaramond%5Bwght%5D.ttf", "b20b7d9626dd956b2c5e558692ad328b1f19e3275e2782db4fa07670d83f35e0", "Jeweller Serif", ["kern", "liga"], (500, 700)),
    ("cormorant-italic", "cormorantgaramond/CormorantGaramond-Italic%5Bwght%5D.ttf", "0f48ea6abb2084537854f7174c470991a463b13036309e3b50a81511611c530d", "Jeweller Serif", ["kern", "liga"], (500, 600)),
    ("cormorant-sc", "cormorantsc/CormorantSC-SemiBold.ttf", "648cd1c932871e4e8e1d147b593315409e8ea82282f88e9397e2cceae83d065b", "Jeweller Capitals", ["kern"], None),
    ("sans", "sourcesans3/SourceSans3%5Bwght%5D.ttf", "042fe2cc0b933e328410d7acbd0aa6a1873dca5aef81875f4bc214b08825c7b9", "Jeweller Sans", ["kern", "tnum", "lnum", "liga"], (400, 700)),
]
LICENCES = [("OFL-cormorant.txt", "cormorantgaramond/OFL.txt"), ("OFL-sans.txt", "sourcesans3/OFL.txt")]


def fetch(path):
    return urllib.request.urlopen(FROM + path, timeout=60).read()


def upright(font):
    """Makes figures as tall as capitals the ones that the font starts with. Its own 1 looks like an I, and a `font` in CSS forgets the choice."""
    lookups = font["GSUB"].table
    for record in lookups.FeatureList.FeatureRecord:
        if record.FeatureTag == "lnum":
            break
    swaps = {}
    for i in record.Feature.LookupListIndex:
        for table in lookups.LookupList.Lookup[i].SubTable:
            swaps |= getattr(getattr(table, "ExtSubTable", table), "mapping", {})
    for table in font["cmap"].tables:
        for digit in range(0x30, 0x3A):
            if digit in table.cmap:
                table.cmap[digit] = swaps.get(table.cmap[digit], table.cmap[digit])


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, path, checksum, family, features, weights in FONTS:
        data = fetch(path)
        if hashlib.sha256(data).hexdigest() != checksum:
            sys.exit(f"{path} is not the file it was: {hashlib.sha256(data).hexdigest()}")
        font = TTFont(io.BytesIO(data))
        if weights:
            instancer.instantiateVariableFont(font, {"wght": weights}, inplace=True)
            # The subsetter doesn't take what the instancer leaves behind, only a file.
            whole = io.BytesIO()
            font.save(whole)
            font = TTFont(io.BytesIO(whole.getvalue()))
        if family != "Jeweller Sans":
            upright(font)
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
