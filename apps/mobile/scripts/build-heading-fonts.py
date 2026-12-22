"""Builds the app's heading fonts, assets/fonts/FlumpHeading-*.ttf, from Plus Jakarta Sans.

Plus Jakarta Sans has a narrow space, and the headings' tight tracking narrows it further, so
"Your details" reads as "Yourdetails". Web widens it with `word-spacing: 0.12em`
(packages/tokens/src/typography.ts, HEADING_WORD_SPACING). React Native has no word spacing, so the
app's copy carries the same 0.12em in the space itself. The Open Font License allows a changed copy;
it has its own family name, so it is never taken for the original.

Usage (needs `pip install fonttools`):
  npm pack @expo-google-fonts/plus-jakarta-sans@0.4.2   # unpack it in an empty folder
  python -I scripts/build-heading-fonts.py <unpacked>/package assets/fonts
"""

import sys
from pathlib import Path

from fontTools.ttLib import TTFont

FAMILY = "Flump Heading"
WORD_SPACING_EM = 0.12
WEIGHTS = {"SemiBold": ("600SemiBold", 600), "Bold": ("700Bold", 700)}


def build(source: Path, out: Path) -> None:
    for style, (folder, weight) in WEIGHTS.items():
        font = TTFont(source / folder / f"PlusJakartaSans_{folder}.ttf", recalcTimestamp=False)
        extra = round(font["head"].unitsPerEm * WORD_SPACING_EM)
        for code in (0x20, 0xA0):
            glyph = font.getBestCmap()[code]
            advance, left = font["hmtx"][glyph]
            font["hmtx"][glyph] = (advance + extra, left)
        font["OS/2"].usWeightClass = weight
        names = font["name"]
        postscript = f"FlumpHeading-{style}"
        for name_id in (3, 4, 6, 16, 17, 21, 22, 25):
            names.removeNames(nameID=name_id)
        values = {
            1: FAMILY if style == "Bold" else f"{FAMILY} {style}",
            2: "Bold" if style == "Bold" else "Regular",
            3: f"{postscript};from Plus Jakarta Sans",
            4: f"{FAMILY} {style}",
            6: postscript,
            16: FAMILY,
            17: style,
        }
        for name_id, value in values.items():
            names.setName(value, name_id, 3, 1, 0x409)
            names.setName(value, name_id, 1, 0, 0)
        font.save(out / f"{postscript}.ttf")


if __name__ == "__main__":
    build(Path(sys.argv[1]), Path(sys.argv[2]))
