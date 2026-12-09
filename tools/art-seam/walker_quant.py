r"""The Walker's smooth wade set, traced into its locked colours (critic r6 #2: "not native pixel art").

public/tesu/walker/wade-280-smooth/ is the 192-frame, 9.6 fps render of the Walker; straight out of the renderer each
frame holds some fifteen thousand colours, smooth gradients that read as a painting pasted into the pixel sky.
wade-280/ is the same walk at 48 frames, already in the Walker's locked colours (the 45 its recolour settled on).
This maps every opaque pixel of the smooth set to the nearest of those colours (CIELAB distance, no dithering), so
the walk keeps its 192 frames and gains the pixel set's flat colour clusters; then a lone pixel whose eight
neighbours all differ from it takes the colour most of them share (render noise, never a drawn detail: a rope or a
bell is wider than one pixel), and the silhouette's edge pixels step one tone darker along their own ramp, the
outline the rest of the sky's sprites carry.

   python -I tools/art-seam/walker_quant.py [--dry]
"""
import glob
import os
import sys

import numpy as np
from PIL import Image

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


def trace(rgba, pal, plab, dark):
    h, w = rgba.shape[:2]
    op = rgba[..., 3] > 127
    idx = np.full((h, w), -1, np.int32)
    px = lab(rgba[op][:, :3])
    d = ((px[:, None, :] - plab[None, :, :]) ** 2).sum(-1)
    idx[op] = d.argmin(1)
    # lone pixels: all eight neighbours another colour -> the colour most of them share
    pad = np.pad(idx, 1, constant_values=-1)
    nb = np.stack([pad[1 + dy:1 + dy + h, 1 + dx:1 + dx + w] for dy in (-1, 0, 1) for dx in (-1, 0, 1) if dy or dx], -1)
    lone = op & ~(nb == idx[..., None]).any(-1)
    for y, x in zip(*np.nonzero(lone)):
        v = nb[y, x][nb[y, x] >= 0]
        if len(v) >= 5:
            vals, cnt = np.unique(v, return_counts=True)
            idx[y, x] = vals[cnt.argmax()]
    # the outline: an opaque pixel with a transparent 4-neighbour steps one tone darker
    o4 = np.pad(op, 1, constant_values=False)
    edge = op & ~(o4[:-2, 1:-1] & o4[2:, 1:-1] & o4[1:-1, :-2] & o4[1:-1, 2:])
    idx[edge] = dark[idx[edge]]
    out = np.zeros_like(rgba)
    out[op, :3] = pal[idx[op]]
    out[op, 3] = 255
    return out


def main():
    dry = "--dry" in sys.argv
    pal = palette()
    plab = lab(pal)
    dark = darker(pal, plab)
    man = os.path.join(SMOOTH, "manifest.json")
    import json
    m = json.load(open(man))
    fw, fh, cols = m["w"], m["h"], m["sheet"]["cols"]
    for name in m["sheet"]["files"]:
        f = os.path.join(SMOOTH, name)
        sheet = np.array(Image.open(f).convert("RGBA"))
        out = np.zeros_like(sheet)
        rows = sheet.shape[0] // fh
        for r in range(rows):
            for c in range(cols):
                cell = sheet[r * fh:(r + 1) * fh, c * fw:(c + 1) * fw]
                if cell[..., 3].max() == 0:
                    continue
                out[r * fh:(r + 1) * fh, c * fw:(c + 1) * fw] = trace(cell, pal, plab, dark)
        n = len(np.unique(out[out[..., 3] > 0][:, :3], axis=0))
        print(f"{name}: {n} colours")
        if not dry:
            Image.fromarray(out, "RGBA").save(f, lossless=True, quality=100, method=6, exact=True)


if __name__ == "__main__":
    main()
