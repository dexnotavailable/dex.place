r"""Hoài Phố's foreground lagoon banks, seated in the water (critic r7 #16: "no waterline, foam or reflection").

water-hoaipho-bank-w / -e are hand-pixelled rocks on the near plane, in front of the lagoon. They ended in a flat
cut, so the water and the houses' reflections ran on beneath them and they floated. This traces a waterline into
each one, in the art's own colours plus a few dark lagoon tones:

- one flat water row four pixels above the art's lowest row; base pixels that stop short of it run down to it in
  the art's dark shadow green, and everything below it is the reflection
- a wet band 3-6 px tall above it, each rock and moss pixel one tone darker on its own ramp
- a broken ripple line on the water row in slate blues (never a pale outline: "some have this weird white edge")
- a short reflection under it: the rock above mirrored, darkened into the lagoon tones, broken into dashes that thin
  out with depth so the water shows through, with a slow wobble
- four frames: the ripple line and the reflection's dashes drift, a few glints slide (5 fps in the world)

The original single frames live in git history (the parts before the commit that added this tool); trace from a
copy of those two part folders:

   python -I tools/art-seam/bank_waterline.py --src <dir holding the original water-hoaipho-bank-w/ and -e/> [--dry]
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image

WT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PARTS = os.path.join(WT, "public", "art", "parts")
FRAMES = 4
PAD = 8  # the ripple line runs a little past each end of the rock
R = 34  # reflection rows
SHADOW = (0x10, 0x26, 0x1F)  # the art's own darkest green, its outline and shadow colour
RIPPLE = [(0x3E, 0x56, 0x64), (0x62, 0x79, 0x8A), (0x76, 0x8E, 0x9D)]  # slate blues (the last two are the art's)
REFL_GREY = [(0x12, 0x1E, 0x26), (0x1C, 0x2C, 0x36), (0x2A, 0x3E, 0x4A), (0x3E, 0x56, 0x64)]
REFL_GREEN = [(0x10, 0x26, 0x1F), (0x18, 0x36, 0x2A), (0x23, 0x4A, 0x38)]


def h1(*a):
    """A deterministic hash of integers to [0, 1)."""
    x = 0x9E3779B9
    for v in a:
        x = (x ^ (int(v) & 0xFFFFFFFF)) * 0x85EBCA6B & 0xFFFFFFFF
        x ^= x >> 13
        x = x * 0xC2B2AE35 & 0xFFFFFFFF
        x ^= x >> 16
    return x / 4294967296.0


def vnoise(t, seed):
    i = math.floor(t)
    f = t - i
    f = f * f * (3 - 2 * f)
    return h1(i, seed) * (1 - f) + h1(i + 1, seed) * f


def luma(c):
    return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]


def lab(rgb):
    c = np.asarray(rgb, np.float64) / 255.0
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    m = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = c @ m.T / np.array([0.95047, 1.0, 1.08883])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def darker_map(pal):
    """Each colour's next darker tone on its own ramp: the nearest colour in hue and chroma 6-30 L darker."""
    pl = lab(np.array(pal))
    out = {}
    for i, c in enumerate(pal):
        L, a, b = pl[i]
        best, bd = c, 1e9
        for j, d in enumerate(pal):
            dL = L - pl[j][0]
            if dL < 6 or dL > 30:
                continue
            dist = (pl[j][1] - a) ** 2 + (pl[j][2] - b) ** 2 + 0.15 * (dL - 14) ** 2
            if dist < bd:
                best, bd = d, dist
        out[c] = best
    return out


def refl_colour(c):
    """A rock or moss colour as seen mirrored in the dark lagoon: darker, on a green or a slate ramp."""
    green = c[1] > c[0] + 12 and c[1] > c[2] + 6
    ramp = REFL_GREEN if green else REFL_GREY
    want = luma(c) * 0.55
    return min(ramp, key=lambda r: abs(luma(r) - want))


def trace(src, seed):
    h0, w0 = src.shape[:2]
    op0 = src[..., 3] > 0
    bottoms = [np.nonzero(op0[:, x])[0].max() if op0[:, x].any() else -1 for x in range(w0)]
    W = max(bottoms) - 4  # the water row
    pal = sorted({tuple(int(v) for v in p) for p in src[op0][:, :3]})
    dark = darker_map(pal)
    w, h = w0 + 2 * PAD, W + 1 + R + 1

    # the rock above the water, seated on it and wet at its foot (the same for every frame)
    rock = np.zeros((W, w, 4), np.uint8)
    rock[:, PAD:PAD + w0] = src[:W]
    for x in range(w0):
        col = op0[:W, x]
        if not col.any():
            continue
        yb = np.nonzero(col)[0].max()
        if yb >= W - 9:  # a base pixel that stops short of the water runs down to it (not a stalk or a leaf tip)
            rock[yb + 1:W, PAD + x, :3] = SHADOW
            rock[yb + 1:W, PAD + x, 3] = 255
        top = W - 3 - int(vnoise(x / 7.0, seed + 3) * 4)
        for y in range(top, W):
            if rock[y, PAD + x, 3]:
                c = tuple(int(v) for v in rock[y, PAD + x, :3])
                rock[y, PAD + x, :3] = dark.get(c, c)
    # a chink up to 4 px wide between two stones of the foot fills with the same shadow (not a hole to the water)
    for y in range(W - 12, W):
        row = rock[y, :, 3] > 0
        x = 0
        while x < w:
            if row[x]:
                x += 1
                continue
            e = x
            while e < w and not row[e]:
                e += 1
            if 0 < x and e < w and e - x <= 4:
                rock[y, x:e, :3] = SHADOW
                rock[y, x:e, 3] = 255
            x = e
    seated = rock[W - 1, :, 3] > 0
    xs = np.nonzero(seated)[0]
    x_lo, x_hi = int(xs.min()), int(xs.max())

    frames = []
    for f in range(FRAMES):
        out = np.zeros((h, w, 4), np.uint8)
        out[:W] = rock
        ph = f * math.pi / 2

        def put(x, y, c):
            if 0 <= x < w and 0 <= y < h:
                out[y, x, :3] = c
                out[y, x, 3] = 255

        # the reflection: row W+k mirrors rock row W-k, darkened and smeared along the row (the water's ripples
        # blur it sideways), in long dashes that thin out with depth so the water shows through
        for k in range(1, R + 1):
            sy = W - k
            if sy < 0:
                break
            p = 1.0 if k <= 4 else 1.0 - ((k - 4) / (R - 4)) ** 1.2 * 0.9
            if k > R * 0.55 and h1(k, f, seed + 2) < 0.28:
                continue  # a calm band: the water shows straight through
            wob = round(math.sin(k * 0.7 + ph + seed % 7) * min(1.5, k / 9.0))
            drift = (f * 3) * (1 if k % 2 else -1)
            x, on, n = -40 + drift, True, 0
            mask = np.zeros(w, bool)
            while x < w + 40:
                if on:
                    run = 6 + int(h1(k, n, seed) * (10 + 26 * p))
                    lo, hi = max(0, x), min(w, x + run)
                    if hi > lo:
                        mask[lo:hi] = True
                else:
                    run = 0 if k <= 4 else 1 + int(h1(k, n, seed + 1) * (1 + 7 * (1 - p)))
                x += run
                on = not on
                n += 1
            row = rock[sy]
            for x in range(w):
                sx = x - wob
                if not mask[x] or not (0 <= sx < w) or not row[sx, 3]:
                    continue
                win = [tuple(int(v) for v in row[j, :3]) for j in range(max(0, sx - 2), min(w, sx + 3)) if row[j, 3]]
                avg = tuple(sum(c[i] for c in win) / len(win) for i in range(3))
                put(x, W + k, refl_colour(avg))

        # the ripple line on the water row: broken slate dashes along the foot, thinning past each end
        x, n = x_lo - 5 + (f % 2), 0
        while x <= x_hi + 5:
            inside = x_lo <= x <= x_hi
            run = (3 + int(h1(n, f, seed + 5) * 9)) if inside else 1 + int(h1(n, f, seed + 6) * 2)
            gap = 1 + int(h1(n, f, seed + 7) * (2 if inside else 4))
            tone = h1(n, f, seed + 8)
            for i in range(run):
                xx = x + i
                if xx > x_hi + 5:
                    break
                c = RIPPLE[2] if tone < 0.12 and 0 < i < run - 1 else RIPPLE[1] if tone < 0.45 else RIPPLE[0]
                put(xx, W, c)
            # a fainter echo one row down, under the middle of the longer dashes
            if run >= 6:
                for i in range(2, run - 2):
                    put(x + i + (1 if f >= 2 else -1), W + 1, RIPPLE[0])
            x += run + gap
            n += 1

        # a few glints sliding across the reflection
        for g in range(int((x_hi - x_lo) / 40) + 2):
            gy = W + 5 + int(h1(g, seed + 9) * (R - 8))
            gx = x_lo + int(h1(g, seed + 10) * (x_hi - x_lo)) + (f * 2 if g % 2 else -f * 2)
            for i in range(2 + int(h1(g, seed + 11) * 3)):
                if out[gy, min(w - 1, max(0, gx + i)), 3]:
                    put(gx + i, gy, RIPPLE[0])
        frames.append(out)
    return frames, W


def main():
    dry = "--dry" in sys.argv
    src_dir = sys.argv[sys.argv.index("--src") + 1]
    for side, seed in (("w", 11), ("e", 23)):
        name = f"water-hoaipho-bank-{side}"
        man = json.load(open(os.path.join(src_dir, name, "manifest.json")))
        assert man["count"] == 1, "trace from the original single frame"
        src = np.array(Image.open(os.path.join(src_dir, name, "00.webp")).convert("RGBA"))
        frames, W = trace(src, seed)
        h, w = frames[0].shape[:2]
        out_man = {"count": FRAMES, "w": w, "h": h, "ax": round(man["ax"] + PAD, 2), "ay": man["ay"]}
        n = len({tuple(c) for fr in frames for c in fr[fr[..., 3] > 0][:, :3]})
        print(f"{name}: water row {W}, {w}x{h}, {n} colours, {out_man}")
        if dry:
            continue
        part = os.path.join(PARTS, name)
        for i, fr in enumerate(frames):
            Image.fromarray(fr, "RGBA").save(os.path.join(part, f"{i:02d}.webp"), lossless=True, quality=100, method=6, exact=True)
        with open(os.path.join(part, "manifest.json"), "w") as fh:
            json.dump(out_man, fh, indent=1)
            fh.write("\n")


if __name__ == "__main__":
    main()
