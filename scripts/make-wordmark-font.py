"""Inter 4.1 -> one static woff2 for the biogl wordmark: wght 600, opsz 32, letters b i o g l,
with the cv05 l (the l with a tail) put straight into the cmap, so it shows with no feature
switched on, and kern kept.

InterVariable.ttf comes from the Inter 4.1 release of rsms/inter (Inter-4.1.zip).
Run: uvx --with fonttools --with brotli python scripts/make-wordmark-font.py InterVariable.ttf app/public/fonts/inter-biogl-600.woff2"""
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

src, out = sys.argv[1], sys.argv[2]
font = TTFont(src)
print("axes:", [(a.axisTag, a.minValue, a.defaultValue, a.maxValue) for a in font["fvar"].axes])
font = instancer.instantiateVariableFont(font, {"wght": 600, "opsz": 32})

# The cv05 substitutions (l -> its tailed form), written into the cmap.
swap: dict[str, str] = {}
gsub = font["GSUB"].table
for rec in gsub.FeatureList.FeatureRecord:
    if rec.FeatureTag == "cv05":
        for i in rec.Feature.LookupListIndex:
            for st in gsub.LookupList.Lookup[i].SubTable:
                st = getattr(st, "ExtSubTable", st)
                swap.update(getattr(st, "mapping", {}) or {})
print("cv05:", swap.get("l"))
for table in font["cmap"].tables:
    for code, glyph in list(table.cmap.items()):
        if glyph in swap:
            table.cmap[code] = swap[glyph]

opts = subset.Options()
opts.layout_features = ["kern"]
opts.flavor = "woff2"
opts.name_IDs = ["*"]
opts.notdef_outline = True
opts.hinting = False
opts.desubroutinize = True
sub = subset.Subsetter(opts)
sub.populate(text="biogl")
sub.subset(font)
print("glyphs:", font.getGlyphOrder())
font.flavor = "woff2"
font.save(out)
