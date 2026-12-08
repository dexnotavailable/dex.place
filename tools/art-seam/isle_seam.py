r"""The sky isles' two rock layers, joined (Dex 12-09: "the floating island with the pagoda ontop has this mismatched 2
rock layers").

Each isle is two pieces of art drawn one over the other (world/sections/kagami-backdrop.ts, the website's windows): the
craggy limestone root, and the tower top on its mound of mossy rubble, whose foot lands a few rows into the root. The
mound ended in a straight line across the pale limestone, and the root's corners stuck out past it, flat and bare.

This traces the mound's own rubble on down into the root's top rows, the full width of the root, so the cap of the isle is
one piece: its lower edge ragged (a value noise), moss hanging off it here and there, the darkest rubble on the underside
and a one-pixel shadow cast onto the lit limestone right under it. The tops are not changed; the roots' rock below the cap
is not changed.

   python -I tools/art-seam/isle_seam.py <originals dir: skyisle-root-bell/00.webp, ... as at 7443cf1c>
"""
import json, math, os, sys
import numpy as np
from PIL import Image

WT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if len(sys.argv) < 2:
    sys.exit(__doc__)
ORIG = sys.argv[1]  # the untouched roots (git show 7443cf1c:public/tesu/art/skyisle-root-*/00.webp)
ART = os.path.join(WT, "public/tesu/art")
OV = 4  # rows of the root under the top's foot (kagami-backdrop.ts ISLE_OV)

# the mound's moss, dark to light, and its darkest rubble (from the tops)
MOSS = [(0x18, 0x36, 0x2a), (0x23, 0x4a, 0x38), (0x31, 0x5f, 0x45), (0x47, 0x77, 0x54)]
UNDER = (0x23, 0x28, 0x3a)
SHADOW = (0x3a, 0x3b, 0x58)  # the root's own shadow navy


def load(name):
    return np.array(Image.open(os.path.join(ORIG, name, "00.webp")).convert("RGBA"))


def manifest(name):
    return json.load(open(os.path.join(ART, name, "manifest.json"), encoding="utf-8"))


def vnoise(n, period, seed):
    rng = np.random.default_rng(seed)
    knots = rng.random(n // period + 3)
    out = np.zeros(n)
    for x in range(n):
        u = x / period
        i = int(u)
        t = u - i
        t = t * t * (3 - 2 * t)
        out[x] = knots[i] * (1 - t) + knots[i + 1] * t
    return out


def join(top_name, root_name, flip, seed):
    top, root = load(top_name), load(root_name)
    mt, mr = manifest(top_name), manifest(root_name)
    if flip:
        root = root[:, ::-1].copy()
    Ht, Wt = top.shape[:2]
    Hr, Wr = root.shape[:2]
    axt, axr = mt["ax"], (Wr - mr["ax"] if flip else mr["ax"])
    ta = top[:, :, 3] > 0
    ra = root[:, :, 3] > 0
    # the top's pixel over root (xr, y), for y < OV
    def top_at(xr, y):
        xt, yt = xr - axr + axt, Ht - OV + y
        if 0 <= xt < Wt and 0 <= yt < Ht and ta[yt, xt]:
            return top[yt, xt]
        return None
    # the rubble's texture to trace: the top's lowest rows, each row's own span
    spans = {}
    for yt in range(Ht - 8, Ht):
        xs = np.nonzero(ta[yt])[0]
        if len(xs):
            spans[yt] = (xs[0], xs[-1])
    def rubble(xr, depth):
        # depth 0 = the top's last row; deeper rows reflect back up through its last six rows
        k = depth % 12
        yt = Ht - 1 - (k if k < 6 else 11 - k)
        x0, x1 = spans[yt]
        xt = xr - axr + axt
        # columns past the mound's ends take its end texture, folded back in (no stretched stripe)
        if xt < x0:
            xt = x0 + min(x1 - x0, (x0 - xt) % 7)
        elif xt > x1:
            xt = x1 - min(x1 - x0, (xt - x1) % 7)
        px = top[yt, xt]
        if px[3] == 0:
            return None
        return px
    # a ragged lower edge: two octaves, up to five rows deep
    edge = 0.65 * vnoise(Wr, 7, seed) + 0.35 * vnoise(Wr, 3, seed + 1)
    rng = np.random.default_rng(seed + 7)
    out = root.copy()
    for xr in range(Wr):
        col = np.nonzero(ra[:, xr])[0]
        if not len(col):
            continue
        y0 = col[0]
        bottom = OV + 1 + int(round(edge[xr] * 5))  # the cap's lower edge, rows of the root
        drip = 0
        if rng.random() < 0.16:
            drip = int(rng.integers(2, 6))
        for y in range(y0, min(Hr, bottom + drip + 2)):
            if not ra[y, xr]:
                continue
            if y < OV and top_at(xr, y) is not None:
                continue  # under the top: never seen
            if y < bottom:
                px = rubble(xr, max(0, y - OV) if y >= OV else 0)
                if px is None:
                    continue
                c = px[:3]
                # the rubble's underside, darkest where the edge hangs lowest (an overhang), else its own dark
                if y == bottom - 1 and not drip:
                    lower = edge[xr] >= max(edge[max(0, xr - 1)], edge[min(Wr - 1, xr + 1)])
                    c = UNDER if lower else (0x43, 0x50, 0x4f)
                out[y, xr, :3] = c
            elif y < bottom + drip:
                d = y - bottom
                out[y, xr, :3] = MOSS[max(0, 3 - d - (1 if d == drip - 1 else 0))] if d < drip - 1 else MOSS[0]
            else:
                # the cap's shadow on the lit limestone just below it, only under its lowest reaches (a broken line,
                # never a rule drawn across the rock)
                r, g, b = (int(v) for v in root[y, xr, :3])
                hang = edge[xr] > 0.55 or drip
                if hang and r + g + b > 3 * 120:
                    out[y, xr, :3] = SHADOW
                break
    if flip:
        out = out[:, ::-1].copy()
    Image.fromarray(out).save(os.path.join(ART, root_name, "00.webp"), lossless=True)
    print(f"{root_name}: cap traced from {top_name}")


if __name__ == "__main__":
    join("skyisle-bell-top", "skyisle-root-bell", False, 340)
    join("skyisle-drum-top", "skyisle-root-drum", True, 341)
