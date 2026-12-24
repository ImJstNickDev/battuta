"""Cuts the typefaces of the prototypes down to what they use.

Run from this folder, with the original files of google/fonts in SOURCE:

    uv run --with fonttools==4.69.1 --with brotli==1.2.0 build.py SOURCE

The sources come from https://github.com/google/fonts at commit
ba5b6e57f9ba58c967fbe54dafb5eaa12fcc77c9.
"""

import sys
from pathlib import Path

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

LETTERS = "abcdefghijklmnopqrstuvwxyz" "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
ITALIAN = "àèéìòùÀÈÉÌÒÙ"
WESTERN = "áâãäåæçêëíîïñóôõöøœßúûüýÿÁÂÃÄÅÆÇÊËÍÎÏÑÓÔÕÖØŒÚÛÜÝŸ"
FIGURES = "0123456789"
MARKS = " !\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~£§°€«»‘’“”–—…·\u00a0\u202f"
READING = LETTERS + ITALIAN + WESTERN + FIGURES + MARKS
TYPED = LETTERS + ITALIAN + FIGURES + " !\"'(),-.:;?"

# name: (file, axes to keep, characters, OpenType features)
FONTS = {
    "asap": ("Asap.ttf", {"wdth": 100, "wght": (400, 700)}, READING, ["kern", "mark", "tnum"]),
    "inconsolata-wide": ("Inconsolata.ttf", {"wdth": (50, 200), "wght": (200, 900)}, TYPED, []),
    "anybody": ("Anybody.ttf", {"wdth": (50, 150), "wght": (200, 900)}, LETTERS[:26] + "àèéìòù", []),
    "atkinson-next": ("AtkinsonNext.ttf", {"wght": (300, 800)}, READING, ["kern", "mark", "tnum"]),
}


def cut(name: str, source: Path) -> None:
    file, axes, characters, features = FONTS[name]
    font = TTFont(source / file)
    # Subsetting expects a (possibly empty) entry for every glyph.
    for glyph in font.getGlyphOrder():
        font["gvar"].variations.setdefault(glyph, [])
    options = Options(
        layout_features=features, hinting=False, notdef_outline=True, name_IDs=[0, 1, 2, 3, 4, 5, 6, 13, 14]
    )
    subsetter = Subsetter(options)
    subsetter.populate(text=characters)
    subsetter.subset(font)
    font = instantiateVariableFont(font, axes)
    if name == "inconsolata-wide":
        # Without this table the width setting is proportional to the advance:
        # a letter that takes `n` em of the line needs `font-stretch: n * 200%`.
        font["avar"].segments["wdth"] = {-1.0: -1.0, 0.0: 0.0, 1.0: 1.0}
    font.flavor = "woff2"
    target = Path(__file__).parent / f"{name}.woff2"
    font.save(target)
    print(f"{target.name}: {target.stat().st_size / 1000:.1f} KB, {len(characters)} characters")


for font_name in FONTS:
    cut(font_name, Path(sys.argv[1]))
