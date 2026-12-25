"""Cuts the typefaces down to what the app uses.

Run from this folder, with the folder `ofl` of google/fonts in SOURCE:

    uv run --with fonttools==4.69.1 --with brotli==1.2.0 build.py SOURCE

The sources come from https://github.com/google/fonts at commit
ba5b6e57f9ba58c967fbe54dafb5eaa12fcc77c9.

Those in `shop/` are for the text to type. They were chosen on the page of a lesson, each among
three or more: l, I and 1 had to look different, and so did O and 0. All of them are as tall as the
first one and stand on the same line, so that a lesson looks the same whichever is worn.
"""

import shutil
import sys
from dataclasses import dataclass, field
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

LETTERS = "abcdefghijklmnopqrstuvwxyz" "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
ITALIAN = "àèéìòùÀÈÉÌÒÙ"
WESTERN = "áâãäåæçêëíîïñóôõöøœßúûüýÿÁÂÃÄÅÆÇÊËÍÎÏÑÓÔÕÖØŒÚÛÜÝŸ"
FIGURES = "0123456789"
MARKS = " !¡\"#$%&'()*+,-./:;<=>?¿@[\\]^_`{|}~£§°ªº€«»‘’‚“”„–—…·\u00a0\u202f"
CHARACTERS = LETTERS + ITALIAN + WESTERN + FIGURES + MARKS
# The letters of the other languages with a Latin alphabet, as far as each source has them. Those of
# the first typeface are in a file of their own, for whoever meets one of them.
MORE = "".join(map(chr, [*range(0x100, 0x180), *range(0x218, 0x21C), *range(0x1E80, 0x1E86), 0x1E9E]))
MORE = "".join(letter for letter in MORE if letter not in CHARACTERS)

HERE = Path(__file__).parent
# Of the first typeface, in ems: the lines of a lesson are made for these.
X_HEIGHT, ASCENT, DESCENT = 0.496, 0.984, 0.316
# In a book a space is thinner than this. Here it is typed too: it has to be seen.
SPACE = 0.28


@dataclass
class Face:
    source: str
    # Where to stop on each axis, if the source is variable.
    axes: dict[str, float] = field(default_factory=dict)
    # The glyph of a zero that is not an O, or nothing: then the full stop goes inside it.
    zero: str = ""
    x_height: float = X_HEIGHT


# Those with long tails are a little smaller, and stay clear of the line below.
FACES = {
    "round": Face("fredoka/Fredoka[wdth,wght].ttf", {"wght": 500, "wdth": 100}),
    "book": Face("literata/Literata[opsz,wght].ttf", {"wght": 460, "opsz": 24}),
    # Its zero has a mark already.
    "code": Face("jetbrainsmono/JetBrainsMono[wght].ttf", {"wght": 500}, zero="zero"),
    "newspaper": Face("besley/Besley[wght].ttf", {"wght": 600}),
    "school": Face("playwriteitmoderna/PlaywriteITModerna[wght].ttf", {"wght": 400}, x_height=0.47),
    "poster": Face("asapcondensed/AsapCondensed-Bold.ttf", zero="zero.zero", x_height=0.59),
    "pixel": Face("vt323/VT323-Regular.ttf", zero="zero.zero", x_height=0.52),
    "calligraphy": Face("charm/Charm-Bold.ttf", x_height=0.46),
}


def save(font: TTFont, target: Path) -> None:
    font.flavor = "woff2"
    font.save(target)
    print(f"{target.name}: {target.stat().st_size / 1000:.1f} KB, {len(font.getBestCmap())} characters")


def subset(font: TTFont, features: list[str], names: list[int], text: str) -> None:
    options = Options(
        layout_features=features, hinting=False, notdef_outline=True, name_IDs=names
    )
    subsetter = Subsetter(options)
    subsetter.populate(text=text)
    subsetter.subset(font)


def cut_first(source: Path, text: str, name: str) -> None:
    # The date stays that of the source, so the same input gives the same file.
    font = TTFont(source, recalcTimestamp=False)
    # Subsetting expects a (possibly empty) entry for every glyph.
    for glyph in font.getGlyphOrder():
        font["gvar"].variations.setdefault(glyph, [])
    subset(font, ["kern", "mark", "tnum"], [0, 1, 2, 3, 4, 5, 6, 13, 14], text)
    save(instantiateVariableFont(font, {"wght": (300, 800)}), HERE / f"{name}.woff2")


def box(font: TTFont, glyph: str) -> tuple[float, float, float, float]:
    glyphs = font.getGlyphSet()
    pen = BoundsPen(glyphs)
    glyphs[glyph].draw(pen)
    return pen.bounds


def mark_zero(font: TTFont, zero: str, stop: str) -> None:
    """Puts the full stop of the typeface in the middle of its zero."""
    around, dot = box(font, zero), box(font, stop)
    move = [(around[i] + around[i + 2] - dot[i] - dot[i + 2]) / 2 for i in (0, 1)]
    glyphs = font.getGlyphSet()
    pen = TTGlyphPen(glyphs)
    glyphs[zero].draw(pen)
    glyphs[stop].draw(TransformPen(pen, (1, 0, 0, 1, *move)))
    font["glyf"][zero] = pen.glyph()


def cut_worn(name: str, face: Face, source: Path) -> None:
    font = TTFont(source / face.source, recalcTimestamp=False)
    if face.axes:
        font = instantiateVariableFont(font, face.axes)
    letters = font.getBestCmap()
    if not face.zero:
        mark_zero(font, letters[ord("0")], letters[ord(".")])
    for table in font["cmap"].tables:
        if table.isUnicode():
            table.cmap[ord("0")] = face.zero or letters[ord("0")]
            # The narrow space of French is missing in most of them.
            table.cmap.setdefault(0x202F, letters[ord(" ")])
    missing = [one for one in CHARACTERS if ord(one) not in font.getBestCmap()]
    if missing:
        raise SystemExit(f"{name} has no {' '.join(missing)}")
    subset(font, ["kern"], [0, 1, 2, 4, 6, 13, 14], CHARACTERS + MORE)
    # Some licences keep the name of the typeface for the original.
    for record in font["name"].names:
        if record.nameID in (1, 4, 6):
            record.string = f"Battuta-{name}"

    # A smaller em makes the letters larger, without touching one of them.
    em = round(box(font, letters[ord("x")])[3] / face.x_height)
    font["head"].unitsPerEm = em
    for space in {letters[ord(" ")], letters[0xA0]}:
        width, side = font["hmtx"][space]
        font["hmtx"][space] = (max(width, round(SPACE * em)), side)
    across, windows = font["hhea"], font["OS/2"]
    across.ascent = windows.sTypoAscender = windows.usWinAscent = round(ASCENT * em)
    windows.usWinDescent = round(DESCENT * em)
    across.descent = windows.sTypoDescender = -windows.usWinDescent
    across.lineGap = windows.sTypoLineGap = 0

    save(font, HERE / "shop" / f"{name}.woff2")
    shutil.copy(source / face.source.split("/")[0] / "OFL.txt", HERE / "shop" / f"{name}-OFL.txt")


SOURCE = Path(sys.argv[1])
FIRST = SOURCE / "atkinsonhyperlegiblenext/AtkinsonHyperlegibleNext[wght].ttf"
cut_first(FIRST, CHARACTERS, "atkinson-next")
cut_first(FIRST, MORE, "more/atkinson-next-more")
for name, face in FACES.items():
    cut_worn(name, face, SOURCE)
