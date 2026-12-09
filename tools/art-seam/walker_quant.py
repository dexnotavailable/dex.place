r"""The Walker's smooth wade set, traced into its locked colours (critic r6 #2: "not native pixel art").

public/tesu/walker/wade-280-smooth/ is the 192-frame, 9.6 fps render of the Walker; straight out of the renderer each
frame holds some fifteen thousand colours, smooth gradients that read as a painting pasted into the pixel sky.
wade-280/ is the same walk at 48 frames, already in the Walker's locked colours (the 45 its recolour settled on).
This maps every opaque pixel of the smooth set to the nearest of those colours (CIELAB distance, no dithering), so
the walk keeps its 192 frames and gains the pixel set's flat colour clusters; then a lone pixel whose eight
neighbours all differ from it takes the colour most of them share (render noise, never a drawn detail: a rope or a
bell is wider than one pixel), and the silhouette's edge pixels step one tone darker along their own ramp, the
outline the rest of the sky's sprites carry.

(critic r7 #1: "one flat grey fills 35-48% of the body ... no visible outline") The render lights the stone body
almost flat (half its pixels within 6 levels), so mapped to the locked colours it collapsed onto one grey. The stone
(low-chroma) pixels now take their tone from the form: a height field from the silhouette (its distance to the
edge, smoothed) lit from the upper left, darker down toward the belly, with the render's own small variations
(cracks, crevices) kept on top, laid onto the locked grey ramp in flat steps. The outline is the ramp's dark slate
(about 100 levels below the fill) on the stone and two tones darker on everything else.

The smooth render itself lives in git history (the sheets before commit f7b50034); trace from a copy of it:

   python -I tools/art-seam/walker_quant.py --src <dir with the smooth sheet-N.webp> [--dry]
"""
import glob
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

WT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SMOOTH = os.path.join(WT, "public", "tesu", "walker", "wade-280-smooth")
LOCKED = os.path.join(WT, "public", "tesu", "walker", "wade-280")


def lab(rgb):
    c = rgb.astype(np.float64) / 255.0
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    m = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = c @ m.T / np.array([0.95047, 1.0, 1.08883])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def palette():
    cols = set()
    for f in sorted(glob.glob(os.path.join(LOCKED, "*.webp"))):
        a = np.array(Image.open(f).convert("RGBA"))
        for c in np.unique(a[a[..., 3] > 127][:, :3], axis=0):
            cols.add(tuple(int(v) for v in c))
    return np.array(sorted(cols), np.uint8)


def darker(pal, plab):
    """Each colour's next darker tone on its own ramp: the nearest colour in hue and chroma that is 8-30 L darker."""
    out = np.arange(len(pal))
    for i in range(len(pal)):
        L, a, b = plab[i]
        best, bd = i, 1e9
        for j in range(len(pal)):
            dL = L - plab[j][0]
            if dL < 8 or dL > 30:
                continue
            d = (plab[j][1] - a) ** 2 + (plab[j][2] - b) ** 2 + 0.15 * (dL - 16) ** 2
            if d < bd:
                best, bd = j, d
        out[i] = best
    return out


LIGHT = np.array([-0.55, -0.75, 0.62])  # toward the upper left (image y down) and out of the picture
LIGHT = LIGHT / np.linalg.norm(LIGHT)


def stone_ramp(pal):
    """The locked colours' grey ramp (chroma <= 16), lightest first, with each one's luminance."""
    lum = pal.astype(np.float64) @ np.array([0.299, 0.587, 0.114])
    ch = pal.max(1).astype(int) - pal.min(1).astype(int)
    ids = [i for i in np.argsort(-lum) if ch[i] <= 16 and 50 < lum[i] < 230]
    return np.array(ids), lum[ids]


def form_tone(rgba, op, stone):
    """Each stone pixel's luminance from its form: lit from the upper left, darker toward the belly, cracks kept."""
    rgb = rgba[..., :3].astype(np.float64)
    L = rgb @ np.array([0.299, 0.587, 0.114])
    d = ndimage.distance_transform_edt(op)
    hgt = ndimage.gaussian_filter(np.sqrt(np.minimum(d, 22.0)), 2.2)
    gy, gx = np.gradient(hgt)
    n = np.stack([-gx * 2.4, -gy * 2.4, np.ones_like(gx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    lam = n @ LIGHT
    ys = np.nonzero(op.any(1))[0]
    top, bot = (ys.min(), ys.max()) if len(ys) else (0, 1)
    yrel = (np.arange(rgba.shape[0])[:, None] - top) / max(1, bot - top)
    detail = L - ndimage.gaussian_filter(L, 2.0)
    base = np.median(L[stone]) if stone.any() else 176.0
    return base + 18.0 + 120.0 * (lam - 0.72) - 30.0 * (yrel - 0.35) + 1.6 * detail


def trace(rgba, pal, plab, dark, ramp):
    h, w = rgba.shape[:2]
    op = rgba[..., 3] > 127
    idx = np.full((h, w), -1, np.int32)
    px = lab(rgba[op][:, :3])
    d = ((px[:, None, :] - plab[None, :, :]) ** 2).sum(-1)
    idx[op] = d.argmin(1)
    # the stone body: low-chroma pixels mapped onto a light grey take their tone from the form, in flat steps
    rids, rlum = ramp
    rgbf = rgba[..., :3].astype(np.float64)
    Lsrc = rgbf @ np.array([0.299, 0.587, 0.114])
    stone = op & ((rgbf.max(-1) - rgbf.min(-1)) < 22) & (Lsrc > 110)
    if stone.any():
        tone = form_tone(rgba, op, stone)
        light = rids[rlum >= 120]
        llum = rlum[rlum >= 120]
        idx[stone] = light[np.abs(tone[stone][:, None] - llum[None, :]).argmin(1)]
    # lone pixels: all eight neighbours another colour -> the colour most of them share
    pad = np.pad(idx, 1, constant_values=-1)
    nb = np.stack([pad[1 + dy:1 + dy + h, 1 + dx:1 + dx + w] for dy in (-1, 0, 1) for dx in (-1, 0, 1) if dy or dx], -1)
    lone = op & ~(nb == idx[..., None]).any(-1)
    for y, x in zip(*np.nonzero(lone)):
        v = nb[y, x][nb[y, x] >= 0]
        if len(v) >= 5:
            vals, cnt = np.unique(v, return_counts=True)
            idx[y, x] = vals[cnt.argmax()]
    # the outline: an opaque pixel with a transparent 4-neighbour: the ramp's dark slate on the stone (about 100
    # levels below the fill), two tones darker on the ropes, tassels and pine
    o4 = np.pad(op, 1, constant_values=False)
    edge = op & ~(o4[:-2, 1:-1] & o4[2:, 1:-1] & o4[1:-1, :-2] & o4[1:-1, 2:])
    slate = rids[np.abs(rlum - 76).argmin()]
    idx[edge & stone] = slate
    other = edge & ~stone
    idx[other] = dark[dark[idx[other]]]
    out = np.zeros_like(rgba)
    out[op, :3] = pal[idx[op]]
    out[op, 3] = 255
    return out


def main():
    dry = "--dry" in sys.argv
    src = sys.argv[sys.argv.index("--src") + 1] if "--src" in sys.argv else SMOOTH
    pal = palette()
    plab = lab(pal)
    dark = darker(pal, plab)
    ramp = stone_ramp(pal)
    man = os.path.join(SMOOTH, "manifest.json")
    import json
    m = json.load(open(man))
    fw, fh, cols = m["w"], m["h"], m["sheet"]["cols"]
    for name in m["sheet"]["files"]:
        f = os.path.join(SMOOTH, name)
        sheet = np.array(Image.open(os.path.join(src, name)).convert("RGBA"))
        out = np.zeros_like(sheet)
        rows = sheet.shape[0] // fh
        for r in range(rows):
            for c in range(cols):
                cell = sheet[r * fh:(r + 1) * fh, c * fw:(c + 1) * fw]
                if cell[..., 3].max() == 0:
                    continue
                out[r * fh:(r + 1) * fh, c * fw:(c + 1) * fw] = trace(cell, pal, plab, dark, ramp)
        n = len(np.unique(out[out[..., 3] > 0][:, :3], axis=0))
        print(f"{name}: {n} colours")
        if not dry:
            Image.fromarray(out, "RGBA").save(f, lossless=True, quality=100, method=6, exact=True)


if __name__ == "__main__":
    main()
