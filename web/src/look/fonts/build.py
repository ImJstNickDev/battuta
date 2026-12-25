"""Cuts the typeface of the prototype down to what it uses.

Run from this folder, with the original file of google/fonts in SOURCE:

    uv run --with fonttools==4.69.1 --with brotli==1.2.0 build.py SOURCE

The source comes from https://github.com/google/fonts at commit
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
CHARACTERS = LETTERS + ITALIAN + WESTERN + FIGURES + MARKS
FEATURES = ["kern", "mark", "tnum"]



def cut(source: Path) -> None:
    # The date stays that of the source, so the same input gives the same file.
    font = TTFont(source / "AtkinsonNext.ttf", recalcTimestamp=False)
    # Subsetting expects a (possibly empty) entry for every glyph.
    for glyph in font.getGlyphOrder():
        font["gvar"].variations.setdefault(glyph, [])
    options = Options(
        layout_features=FEATURES, hinting=False, notdef_outline=True, name_IDs=[0, 1, 2, 3, 4, 5, 6, 13, 14]
    )
    subsetter = Subsetter(options)
    subsetter.populate(text=CHARACTERS)
    subsetter.subset(font)
    font = instantiateVariableFont(font, {"wght": (300, 800)})
    font.flavor = "woff2"
    target = Path(__file__).parent / "atkinson-next.woff2"
    font.save(target)
    print(f"{target.name}: {target.stat().st_size / 1000:.1f} KB, {len(CHARACTERS)} characters")


cut(Path(sys.argv[1]))
