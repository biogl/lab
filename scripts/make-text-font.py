"""Inter 4 (variable, opsz 14..32, wght 100..900) -> a site font: one woff2, Latin only,
wght 400..700, opsz kept. Two cuts come out of it:
- the text font, with the plain l;
- with --cv05, the titles font: the cv05 l (the l with a tail) put straight into the cmap, so it
  shows even where a browser turns features off (letter-spacing in Chrome).

Run: uvx --with fonttools --with brotli python scripts/make-text-font.py Inter-opsz-wght.ttf app/public/fonts/inter-biogl-text.woff2
     uvx --with fonttools --with brotli python scripts/make-text-font.py Inter-opsz-wght.ttf app/public/fonts/inter-biogl-titles.woff2 --cv05"""
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

src, out = sys.argv[1], sys.argv[2]
bake_cv05 = "--cv05" in sys.argv[3:]
font = TTFont(src, lazy=False)
print("axes:", [(a.axisTag, a.minValue, a.defaultValue, a.maxValue) for a in font["fvar"].axes])


def cv05_map(font: TTFont) -> dict[str, str]:
    """The single substitutions of the cv05 feature: l -> l.cv05 and friends."""
    gsub = font["GSUB"].table
    found: dict[str, str] = {}
    for rec in gsub.FeatureList.FeatureRecord:
        if rec.FeatureTag != "cv05":
            continue
        for i in rec.Feature.LookupListIndex:
            lookup = gsub.LookupList.Lookup[i]
            for st in lookup.SubTable:
                st = getattr(st, "ExtSubTable", st)
                found.update(getattr(st, "mapping", {}) or {})
    return found


swap = cv05_map(font) if bake_cv05 else {}
print("cv05:", swap)
for table in font["cmap"].tables:
    for code, glyph in list(table.cmap.items()):
        if glyph in swap:
            table.cmap[code] = swap[glyph]

TEXT_RANGES = [
    (0x0020, 0x007E),  # Basic Latin
    (0x00A0, 0x00FF),  # Latin-1
    (0x2010, 0x2027),  # dashes, quotes, bullet, ellipsis
    (0x2030, 0x203A),
    (0x20AC, 0x20AC),  # euro
    (0x2190, 0x2193),  # arrows
    (0x2212, 0x2212),  # minus
    (0x2318, 0x2318),  # command key
    (0x21E7, 0x21E7),  # shift key
]

opts = subset.Options()
opts.layout_features = ["kern", "liga", "calt", "tnum", "case", "ccmp", "locl", "mark", "mkmk"]
opts.flavor = "woff2"
opts.name_IDs = ["*"]
opts.notdef_outline = True
opts.hinting = False
opts.desubroutinize = True
sub = subset.Subsetter(opts)
sub.populate(unicodes=[c for a, b in TEXT_RANGES for c in range(a, b + 1)])
sub.subset(font)
font = instancer.instantiateVariableFont(font, {"wght": (400, 700)})
font.flavor = "woff2"
font.save(out)
print("glyphs:", len(font.getGlyphOrder()))
