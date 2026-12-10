r"""Hoài Phố's houses traced into bigger clusters (critic r7 #9, Dex 12-09: "some houses are way too detailed").

The Hoài Phố shophouses, stilt houses, mill station and bridge change colour every 1.4-1.6 px, while the stalls and
pavilions they stand among (Tsuji, Kumoji) hold a colour for 4-5 px, so the houses read as a finer, busier art than the
world around them. This settles their speckle into the clusters round it, the way a hand retrace would: colours drawn twice a
shade apart become one, then pass after pass each pixel takes its 3x3 window's median colour (held to the window's
lightness, so plaster and tiles don't darken) when that is close to its own, so the render noise in the tiles, the
timber and the plaster settles into flat clusters. One-pixel lines (outlines, tile rims, balusters, the signboards'
glyph strokes), anything far from the colour round it (a lantern's glint, a window's dark) and the silhouette's edge
stay as drawn. No blur: every pixel keeps one of the art's own colours.

The originals live in git history (the parts before the commit that added this tool); trace from a copy of them:

   python -I tools/art-seam/house_clusters.py --src <dir holding copies of the part folders> [--dry]
"""
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

WT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PARTS = os.path.join(WT, "public", "art", "parts")
HOUSES = [
    "hoaipho-shophouse", "hoaipho-stilt-a", "hoaipho-stilt-b", "hoaipho-station", "hoaipho-bridge",
    "hoaipho-bg-shophouse", "hoaipho-bg-stilt-a", "hoaipho-bg-stilt-b",
]
MERGE = 7.0  # CIELAB distance under which two palette colours are one colour drawn twice
LINE = 13.0  # lightness step that marks a one-pixel line (an outline, a rim, a baluster, a glyph stroke)
NEAR = 14.0  # CIELAB distance a pixel may move to settle into its cluster; past it, a pixel is drawn form (a tile
            # course's shading, a stain's edge) or a detail, and stays: at 28 the roofs' shaded halves went to mush
LAM = 1.0  # weight that keeps a cluster's lightness where it was (a plain median darkens plaster and tiles)
PASSES = 4
FOUR = ndimage.generate_binary_structure(2, 1)


def lab(rgb):
    c = np.asarray(rgb, np.float64) / 255.0
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    m = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = c @ m.T / np.array([0.95047, 1.0, 1.08883])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def fold(rgba):
    """One frame: the speckle settles into the clusters round it; outlines, lines and the silhouette stay."""
    h, w = rgba.shape[:2]
    op = rgba[..., 3] > 0
    pal, inv = np.unique(rgba[..., :3].reshape(-1, 3), axis=0, return_inverse=True)
    idx = inv.reshape(h, w).astype(np.int64)
    idx[~op] = -1
    plab = lab(pal).astype(np.float32)
    # near-duplicate colours become one: the most used of each group
    cnt = np.bincount(idx[op], minlength=len(pal))
    order = np.argsort(-cnt)
    rep = np.arange(len(pal))
    for i in order:
        if rep[i] != i:
            continue
        for j in order:
            if j != i and rep[j] == j and cnt[j] <= cnt[i] and np.linalg.norm(plab[i] - plab[j]) < MERGE:
                rep[j] = i
    idx = np.where(idx >= 0, rep[idx.clip(0)], -1)
    dist = np.linalg.norm(plab[:, None] - plab[None], axis=-1)
    lum = plab[:, 0]
    edge = op & ~ndimage.binary_erosion(op, FOUR, border_value=0)  # the silhouette's own pixels never move
    # a one-pixel line: darker (or lighter) than both its neighbours across it, along a row or a column
    # or a two-pixel band (a tile course's lit lip, a rafter): both pixels of it past both neighbours across
    L = np.where(op, lum[idx.clip(0)], np.nan)
    Lp = np.pad(L, 2, constant_values=np.nan)

    def at(dy, dx):
        return Lp[2 + dy:2 + dy + h, 2 + dx:2 + dx + w]

    def ridge(a1, a2, k):
        with np.errstate(invalid="ignore"):
            return ((a1 - L > k) & (a2 - L > k)) | ((L - a1 > k) & (L - a2 > k))

    line = np.zeros((h, w), bool)
    for ax in ((0, 1), (1, 0)):
        u = lambda n: at(ax[0] * n, ax[1] * n)
        line |= ridge(u(-1), u(1), LINE)
        # this pixel and the next (or the previous) along the axis form the band
        with np.errstate(invalid="ignore"):
            for a, b, nxt in ((u(-1), u(2), u(1)), (u(-2), u(1), u(-1))):
                band = ridge(a, b, LINE) & (np.abs(nxt - L) < LINE * 0.6) & ridge(a, b, LINE)
                line |= band & (((a - nxt > LINE) & (b - nxt > LINE)) | ((nxt - a > LINE) & (nxt - b > LINE)))
    keep = ~op | edge | line
    for _ in range(PASSES):
        # each pixel takes the 3x3 window's vector median (the colour nearest all the others), held to the
        # window's mean lightness, when that is close to its own colour
        pad = np.pad(idx, 1, constant_values=-1)
        win = np.stack([pad[1 + dy:1 + dy + h, 1 + dx:1 + dx + w] for dy in (-1, 0, 1) for dx in (-1, 0, 1)], -1)
        valid = win >= 0
        wi = np.where(valid, win, 0)
        cost = np.where(valid[..., None, :], dist[wi[..., :, None], wi[..., None, :]], 0).sum(-1)
        n = valid.sum(-1)
        mean_l = np.where(valid, lum[wi], 0).sum(-1) / np.maximum(n, 1)
        cost = cost + LAM * np.abs(lum[wi] - mean_l[..., None]) * n[..., None]
        cost = np.where(valid, cost, np.inf)
        best = np.take_along_axis(wi, cost.argmin(-1)[..., None], -1)[..., 0]
        ok = ~keep & valid.all(-1) & (dist[idx.clip(0), best] < NEAR)
        idx = np.where(ok, best, idx)
    out = rgba.copy()
    out[op, :3] = pal[idx[op]]
    return out


def mean_run(rgba):
    op = rgba[..., 3] > 0
    same = op[:, 1:] & op[:, :-1] & (rgba[:, 1:, :3] == rgba[:, :-1, :3]).all(-1)
    starts = op.sum() - same.sum()
    return op.sum() / max(1, starts)


def main():
    dry = "--dry" in sys.argv
    src_dir = sys.argv[sys.argv.index("--src") + 1]
    only = sys.argv[sys.argv.index("--only") + 1].split(",") if "--only" in sys.argv else HOUSES
    for name in only:
        man = json.load(open(os.path.join(src_dir, name, "manifest.json")))
        first = first_out = None
        for i in range(man["count"]):
            f = f"{i:02d}.webp"
            src = np.array(Image.open(os.path.join(src_dir, name, f)).convert("RGBA"))
            out = fold(src)
            if first is None:
                first, first_out = src, out
            else:
                # an animated part: away from what moves, every frame keeps frame 0's clusters, so nothing flickers
                moves = ndimage.binary_dilation((src != first).any(-1), iterations=PASSES + 2)
                out[~moves] = first_out[~moves]
            print(f"{name}/{f}: mean run {mean_run(src):.2f} -> {mean_run(out):.2f} px, "
                  f"{(out[..., :3] != src[..., :3]).any(-1).sum()} px changed")
            if not dry:
                Image.fromarray(out, "RGBA").save(os.path.join(PARTS, name, f), lossless=True, quality=100, method=6, exact=True)


if __name__ == "__main__":
    main()
