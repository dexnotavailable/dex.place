r"""The cast's light cut-out halos, traced over (Dex 12-09: "some have this weird white edge").

The cast sprites (public/assets/cast/<who>/<slot>/f*.png, 1-bit alpha) were cut out of lighter backgrounds, and some
kept a band of that background round the silhouette, one to three pixels thick: a lavender band round the scholar,
pale specks down the jetty guardian's coat, a light fringe along Master Tie. Against the world's darker grounds it
reads as a glow, the cut-out showing.

Depth is a pixel's 4-step distance from the transparent outside (1 = the silhouette's edge). A halo band starts at
the outside and is at most three pixels thick: a light pixel (over HALO_L) at depth 1, or at depth 2..3 beside a band
pixel one step out, whose inward walk (the darkest deeper neighbour each step) reaches a pixel darker by HALO_DL
before depth 4. A light region that goes deeper (a hand, a face, a white sleeve, a white robe all through) never ends
that soon, so it is the figure's own and left as it is.

A band pixel at the edge becomes the figure's outline (the colour where its band ends, darkened by OUTLINE); one
further in takes that colour itself, so the body comes back out to its outline.

   python -I tools/art-seam/cast_halo.py [--dry] [who ...]
"""
import glob
import os
import sys
from collections import deque

import numpy as np
from PIL import Image

WT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CAST = os.path.join(WT, "public", "assets", "cast")
HALO_DL = 46.0
HALO_L = 120.0
OUTLINE = 0.62
BAND = 3
STEPS = ((1, 0), (-1, 0), (0, 1), (0, -1))


def lum(rgb):
    return 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]


def depths(op):
    h, w = op.shape
    d = np.zeros((h, w), np.int32)
    q = deque()
    for y, x in zip(*np.nonzero(op)):
        for dy, dx in STEPS:
            yy, xx = y + dy, x + dx
            if yy < 0 or xx < 0 or yy >= h or xx >= w or not op[yy, xx]:
                d[y, x] = 1
                q.append((y, x))
                break
    while q:
        y, x = q.popleft()
        for dy, dx in STEPS:
            yy, xx = y + dy, x + dx
            if 0 <= yy < h and 0 <= xx < w and op[yy, xx] and d[yy, xx] == 0:
                d[yy, xx] = d[y, x] + 1
                q.append((yy, xx))
    return d


def clean(im):
    a = np.array(im.convert("RGBA")).astype(np.float32)
    h, w = a.shape[:2]
    op = a[..., 3] > 127
    d = depths(op)
    L = lum(a[..., :3])
    out = a.copy()
    band = np.zeros((h, w), bool)
    changed = 0
    for depth in range(1, BAND + 1):
        for y, x in zip(*np.nonzero(d == depth)):
            if L[y, x] < HALO_L:
                continue
            # a band starts at the outside: deeper pixels join only beside a band pixel one step out
            if depth > 1 and not any(0 <= y + dy < h and 0 <= x + dx < w and band[y + dy, x + dx] and d[y + dy, x + dx] == depth - 1 for dy, dx in STEPS):
                continue
            # walk inward (the darkest deeper neighbour each step); the band must end before depth BAND + 1
            cy, cx, end = y, x, None
            while end is None and d[cy, cx] <= BAND:
                nxt = None
                for dy, dx in STEPS:
                    yy, xx = cy + dy, cx + dx
                    if 0 <= yy < h and 0 <= xx < w and d[yy, xx] == d[cy, cx] + 1 and (nxt is None or L[yy, xx] < L[nxt]):
                        nxt = (yy, xx)
                if nxt is None:
                    break
                cy, cx = nxt
                if L[cy, cx] <= L[y, x] - HALO_DL:
                    end = (cy, cx)
            if end is None:
                continue
            band[y, x] = True
            body = a[end[0], end[1], :3]
            out[y, x, :3] = body * OUTLINE if depth == 1 else body
            changed += 1
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGBA"), changed


def main():
    args = [v for v in sys.argv[1:] if not v.startswith("--")]
    dry = "--dry" in sys.argv
    whos = args or sorted(os.listdir(CAST))
    total = 0
    for who in whos:
        n = 0
        for f in sorted(glob.glob(os.path.join(CAST, who, "*", "*.png"))):
            im = Image.open(f)
            fixed, c = clean(im)
            n += c
            if c and not dry:
                fixed.save(f, optimize=True)
        print(f"{who}: {n} halo px traced over")
        total += n
    print("total", total)


if __name__ == "__main__":
    main()
