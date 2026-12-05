"""DexGothic Prop: DotGothic16 with proportional Latin spacing.

DotGothic16 (Fontworks, SIL OFL 1.1) gives every Latin glyph the same 500-unit advance, so a thin `l` or `I`
sits in a cell wide enough for an `m` with wide air either side, and words read as split ("Gal lery"). The font
has no Latin `palt`, and letter-spacing cannot fix it. This script re-spaces the glyphs and keeps every pixel of
the drawing:

- the font's pixel `u` is read from the outlines (the most common nonzero |dx| between consecutive on-curve
  points across A-Z and a-z), and the em's dot grid from it (unitsPerEm / round(unitsPerEm / u));
- letters and punctuation (every cmap glyph in U+0021-007E and U+00A0-024F except the digits) are translated so
  xMin = u (one pixel of left bearing), and advance = xMax' + u (one pixel of right bearing), snapped to the
  em's dot grid so every pen position lands on a whole font pixel (at 16 px and 32 px, a whole screen pixel);
  shapes and y are untouched, translations are whole units;
- digits keep their 500 advance and position, so amounts and ticks still line up in columns;
- the space (U+0020, U+00A0) becomes 4 font pixels wide;
- the `liga` feature (fi, fl squeezed into one 500 cell, a monospace device) is dropped, so f, i and l space
  like every other letter;
- the family is renamed "DexGothic Prop" (name IDs 1, 3, 4, 6, 16). OFL 1.1 allows modified versions and
  DotGothic16 has no Reserved Font Name; the rename is still the clean move.

Inputs: the fontsource latin and latin-ext files in node_modules/@fontsource/dotgothic16/files/.
Outputs: public/fonts/dexgothic-prop/DexGothicProp-latin.woff2, -latin-ext.woff2 and OFL-DotGothic16.txt.
Idempotent: it always reads the fontsource originals and writes byte-identical output (no timestamp change).

Run from anywhere: python -I tools/fonts/dotgothic_prop.py
"""

from __future__ import annotations

import shutil
import sys
from collections import Counter
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.ttLib.woff2 import WOFF2FlavorData

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "node_modules" / "@fontsource" / "dotgothic16" / "files"
OUT = ROOT / "public" / "fonts" / "dexgothic-prop"
LICENSE = ROOT / "public" / "fonts" / "OFL-DotGothic16.txt"
SUBSETS = {"latin": "DexGothicProp-latin.woff2", "latin-ext": "DexGothicProp-latin-ext.woff2"}

FAMILY = "DexGothic Prop"
PS_NAME = "DexGothicProp-Regular"
DIGITS = set(range(0x30, 0x3A))
SPACES = {0x20, 0xA0}
SPACE_DOTS = 4
RSB_DOTS = 1  # right bearing in font pixels (see the module notes)
REPORT = ["l", "I", "i", "m", "W", "a", "0", " "]


def in_scope(cp: int) -> bool:
    return (0x21 <= cp <= 0x7E or 0xA0 <= cp <= 0x24F) and cp not in DIGITS and cp not in SPACES


def pixel_unit(font: TTFont) -> int:
    """The most common nonzero |dx| between consecutive on-curve points across A-Z and a-z."""
    glyf, cmap = font["glyf"], font.getBestCmap()
    counts: Counter[int] = Counter()
    for cp in list(range(0x41, 0x5B)) + list(range(0x61, 0x7B)):
        coords, ends, flags = glyf[cmap[cp]].getCoordinates(glyf)
        start = 0
        for end in ends:
            on = [coords[i] for i in range(start, end + 1) if flags[i] & 1]
            start = end + 1
            for a, b in zip(on, on[1:] + on[:1]):
                if a[0] != b[0]:
                    counts[abs(b[0] - a[0])] += 1
    return counts.most_common(1)[0][0]


def respace(font: TTFont, u: int, grid: float, rsb_dots: int = RSB_DOTS) -> dict[str, tuple[int, int]]:
    """Moves and re-advances the in-scope glyphs; returns {glyph: (old advance, new advance)}."""
    glyf, hmtx, cmap = font["glyf"], font["hmtx"], font.getBestCmap()
    shift: dict[str, int] = {}
    advance: dict[str, int] = {}
    for cp, name in sorted(cmap.items()):
        if name in shift or name in advance:
            continue
        if cp in SPACES:
            advance[name] = round(SPACE_DOTS * grid)
        elif in_scope(cp):
            g = glyf[name]
            g.recalcBounds(glyf)
            if not hasattr(g, "xMin") or g.numberOfContours == 0:
                continue  # an empty in-scope glyph (soft hyphen etc.): left as it is
            dx = u - g.xMin
            shift[name] = dx
            advance[name] = round(round((g.xMax + dx + rsb_dots * u) / grid) * grid)

    # Simple glyphs move their own points; composites keep their drawing by offsetting each component by
    # (own shift - the component glyph's shift), so a moved base never drags an unmoved composite along.
    for name, dx in shift.items():
        g = glyf[name]
        if not g.isComposite() and dx:
            coords = g.coordinates
            for i in range(len(coords)):
                x, y = coords[i]
                coords[i] = (x + dx, y)
    for name in font.getGlyphOrder():
        g = glyf[name]
        if g.isComposite():
            own = shift.get(name, 0)
            for comp in g.components:
                comp.x += own - shift.get(comp.glyphName, 0)

    changed: dict[str, tuple[int, int]] = {}
    for name in font.getGlyphOrder():
        g = glyf[name]
        g.recalcBounds(glyf)
        old_adv, _ = hmtx[name]
        new_adv = advance.get(name, old_adv)
        lsb = g.xMin if hasattr(g, "xMin") and g.numberOfContours != 0 else 0
        hmtx[name] = (new_adv, lsb)
        if new_adv != old_adv:
            changed[name] = (old_adv, new_adv)
    return changed


def drop_liga(font: TTFont) -> None:
    if "GSUB" not in font:
        return
    table = font["GSUB"].table
    keep = [i for i, rec in enumerate(table.FeatureList.FeatureRecord) if rec.FeatureTag != "liga"]
    remap = {old: new for new, old in enumerate(keep)}
    table.FeatureList.FeatureRecord = [table.FeatureList.FeatureRecord[i] for i in keep]
    table.FeatureList.FeatureCount = len(keep)
    for script in table.ScriptList.ScriptRecord:
        systems = [script.Script.DefaultLangSys] + [r.LangSys for r in script.Script.LangSysRecord]
        for ls in systems:
            if ls is None:
                continue
            ls.FeatureIndex = [remap[i] for i in ls.FeatureIndex if i in remap]
            ls.FeatureCount = len(ls.FeatureIndex)
            if ls.ReqFeatureIndex != 0xFFFF:
                ls.ReqFeatureIndex = remap.get(ls.ReqFeatureIndex, 0xFFFF)


def rename(font: TTFont) -> None:
    name = font["name"]
    values = {1: FAMILY, 3: f"1.100;DEX;{PS_NAME}", 4: f"{FAMILY} Regular", 6: PS_NAME, 16: FAMILY}
    slots = {(r.platformID, r.platEncID, r.langID) for r in name.names if r.nameID == 1}
    name.names = [r for r in name.names if r.nameID not in values]
    for platform, enc, lang in sorted(slots):
        for nid, text in values.items():
            name.setName(text, nid, platform, enc, lang)


def build(subset: str, out_name: str, report: bool) -> tuple[int, float]:
    src = SRC / f"dotgothic16-{subset}-400-normal.woff2"
    font = TTFont(src, recalcTimestamp=False)
    before = TTFont(src, recalcTimestamp=False)
    upem = font["head"].unitsPerEm
    u = pixel_unit(font) if subset == "latin" else pixel_unit(TTFont(SRC / "dotgothic16-latin-400-normal.woff2"))
    grid = upem / round(upem / u)
    changed = respace(font, u, grid)
    drop_liga(font)
    rename(font)
    font["OS/2"].recalcAvgCharWidth(font)
    font.flavor = "woff2"
    font.flavorData = WOFF2FlavorData()
    OUT.mkdir(parents=True, exist_ok=True)
    font.save(OUT / out_name)

    if report:
        print(f"unitsPerEm {upem}; derived pixel u = {u} units (mode of |dx| between on-curve points, A-Z a-z)")
        print(f"dot grid = {upem} / round({upem}/{u}) = {grid} units (1 screen px at 16 px, 2 at 32 px)")
        print(f"space: {SPACE_DOTS} dots = {round(SPACE_DOTS * grid)} units (4u would be {4 * u})")
        cmap_b, cmap_a = before.getBestCmap(), font.getBestCmap()
        print(f"{'char':>6} {'adv before':>10} {'adv after':>10} {'ink before':>12} {'ink after':>12}")
        for ch in REPORT:
            gb, ga = cmap_b[ord(ch)], cmap_a[ord(ch)]
            ab, aa = before["hmtx"][gb][0], font["hmtx"][ga][0]
            ib = before["glyf"][gb]
            ia = font["glyf"][ga]
            ink_b = f"{ib.xMin}-{ib.xMax}" if hasattr(ib, "xMin") and ib.numberOfContours else "-"
            ink_a = f"{ia.xMin}-{ia.xMax}" if hasattr(ia, "xMin") and ia.numberOfContours else "-"
            label = "space" if ch == " " else ch
            print(f"{label:>6} {ab:>10} {aa:>10} {ink_b:>12} {ink_a:>12}")
    print(f"{subset}: {len(changed)} advances changed -> {(OUT / out_name).relative_to(ROOT).as_posix()}")
    return u, grid


def main() -> int:
    for i, (subset, out_name) in enumerate(SUBSETS.items()):
        build(subset, out_name, report=i == 0)
    shutil.copyfile(LICENSE, OUT / LICENSE.name)
    print(f"licence -> {(OUT / LICENSE.name).relative_to(ROOT).as_posix()}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
