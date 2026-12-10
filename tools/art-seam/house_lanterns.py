r"""Hoài Phố's outdoor house lanterns, hung on cords and swaying (critic r7 #12: "the Hoai Pho shopfront lanterns
change 0.4% of their box while the lamp-post lanterns beside them swing"; Dex 12-09: "some are hard and not animated",
"some parts that dont make sense").

The lanterns hanging out under the shophouse's and the stilt house's eaves, against the sky, were baked still into
the house art, and most floated a few pixels under the eave with no cord. This makes each house part four frames:

- every outdoor lantern gets a cord in the art's own outline colour, up to the eave it hangs from
- frame by frame its body steps 0, +1, 0, -1 px and its tassel follows a quarter swing behind (-1, +1, +1, -1), the
  cord jogging at half height to meet it; each lantern starts at its own point in the swing
- what the lantern leaves is sky (they hang clear of the walls); nothing else in the house moves

The lanterns inside the shopfront hang still: they are indoors. Run after house_clusters.py, from copies of the
single-frame parts it wrote (in git history, the parts before the commit that added this tool):

   python -I tools/art-seam/house_lanterns.py --src <dir holding copies of the part folders> [--dry]
"""
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

WT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PARTS = os.path.join(WT, "public", "art", "parts")
FRAMES = 4
BODY = (0, 1, 0, -1)  # the body's step per frame
TASSEL = (-1, 1, 1, -1)  # the tassel's, a quarter swing behind
CORD = (25, 18, 19)  # the eaves' own outline colour
# (x0, y0, x1, y1) inclusive: a box round one lantern and its tassel that holds no wall, eave or column, and the
# lantern's place in the swing
LANTERNS = {
    "hoaipho-shophouse": [
        ((18, 240, 40, 286), 0),  # the lower eave's west end
        ((479, 240, 499, 286), 2),  # the lower eave's east end (the paper one)
        ((451, 250, 463, 288), 1),  # between the east posts
        ((451, 111, 467, 140), 3),  # off the upper floor's east corner
    ],
    "hoaipho-stilt-a": [
        ((31, 110, 54, 138), 1),  # the upper eave's west end (already corded)
        ((31, 182, 51, 221), 3),  # the lower eave's west end
    ],
}


def lantern_mask(op, box):
    """The opaque pixels in the box: the lantern, its knot and its tassel (the box holds nothing else)."""
    x0, y0, x1, y1 = box
    mask = np.zeros_like(op)
    mask[y0:y1 + 1, x0:x1 + 1] = op[y0:y1 + 1, x0:x1 + 1]
    return mask


def sway(src, specs):
    h, w = src.shape[:2]
    op = src[..., 3] > 0
    lanterns = []
    for box, phase in specs:
        mask = lantern_mask(op, box)
        ys, xs = np.nonzero(mask)
        top, bot = ys.min(), ys.max()
        widths = {y: np.count_nonzero(mask[y]) for y in range(top, bot + 1)}
        # the tassel: the narrow rows hanging under the body's widest row
        widest = max(widths, key=widths.get)
        t0 = bot + 1
        while t0 - 1 > widest and widths[t0 - 1] <= 3:
            t0 -= 1
        cx = int(round(np.nonzero(mask[top])[0].mean()))
        hook = top - 1
        while hook >= 0 and not op[hook, cx]:
            hook -= 1
        assert top - hook <= 20, f"lantern at {box}: no eave within 20 px above it"
        lanterns.append((mask, t0, cx, hook, top, phase))
        print(f"  lantern {box}: body {top}-{t0 - 1}, tassel {t0}-{bot}, cord {hook + 1}-{top - 1} at x {cx}")
    frames = []
    for f in range(FRAMES):
        out = src.copy()
        for mask, _, _, _, _, _ in lanterns:
            out[mask] = 0  # sky where it hung
        for mask, t0, cx, hook, top, phase in lanterns:
            b, t = BODY[(f + phase) % FRAMES], TASSEL[(f + phase) % FRAMES]
            ys, xs = np.nonzero(mask)
            for y, x in zip(ys, xs):
                dx = t if y >= t0 else b
                if 0 <= x + dx < w:
                    out[y, x + dx] = src[y, x]
            mid = (hook + 1 + top) // 2
            for y in range(hook + 1, top):
                x = cx if y < mid else cx + b
                if not out[y, x, 3]:
                    out[y, x, :3] = CORD
                    out[y, x, 3] = 255
        frames.append(out)
    return frames


def main():
    dry = "--dry" in sys.argv
    src_dir = sys.argv[sys.argv.index("--src") + 1]
    for name, specs in LANTERNS.items():
        man = json.load(open(os.path.join(src_dir, name, "manifest.json")))
        assert man["count"] == 1, "sway from the single still frame"
        src = np.array(Image.open(os.path.join(src_dir, name, "00.webp")).convert("RGBA"))
        print(name)
        frames = sway(src, specs)
        if dry:
            continue
        for i, fr in enumerate(frames):
            Image.fromarray(fr, "RGBA").save(os.path.join(PARTS, name, f"{i:02d}.webp"), lossless=True, quality=100, method=6, exact=True)
        with open(os.path.join(PARTS, name, "manifest.json"), "w", newline="") as fh:
            json.dump({**man, "count": FRAMES}, fh, indent=2)
            fh.write("\n")


if __name__ == "__main__":
    main()
