r"""A cast sprite's baked floor shadow, lifted out (critic r6 #16: "a grey sole slab wider than the boots").

Some cast frames kept the source render's floor under the feet: a neutral grey shadow slab and a pale lit patch of
floor between the boots, wider than the boots and a pixel or two under them. In the world the sprite stands on a
plank or a stone, so the slab reads as a plate the figure hovers on. In the bottom FLOOR_ROWS rows of each frame
this clears every pixel that is a neutral grey (spread <= 16, max >= 28) or a pale low-chroma floor tone (max >= 90,
spread <= 50), then any speck of up to SPECK px left there unattached to the figure, and reports the soles' row.

   python -I tools/art-seam/cast_floor.py [--dry] who [who ...]
"""
import glob
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

WT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CAST = os.path.join(WT, "public", "assets", "cast")
FLOOR_ROWS = 14
SPECK = 4


def lift(a):
    a = a.astype(np.int32)
    h = a.shape[0]
    op = a[..., 3] > 127
    mx, mn = a[..., :3].max(-1), a[..., :3].min(-1)
    low = np.zeros_like(op)
    low[h - FLOOR_ROWS:] = True
    floor = op & low & ((((mx - mn) <= 16) & (mx >= 28)) | ((mx >= 90) & ((mx - mn) <= 50)))
    a[floor, 3] = 0
    op = a[..., 3] > 127
    lab, n = ndimage.label(op, structure=np.ones((3, 3)))
    if n > 1:
        sizes = ndimage.sum(op, lab, range(1, n + 1))
        for i, s in enumerate(sizes):
            if s <= SPECK:
                ys, _ = np.nonzero(lab == i + 1)
                if ys.min() >= h - FLOOR_ROWS:
                    a[lab == i + 1, 3] = 0
    op = a[..., 3] > 127
    return a.astype(np.uint8), int(floor.sum()), int(np.nonzero(op.any(1))[0].max())


def main():
    dry = "--dry" in sys.argv
    for who in [v for v in sys.argv[1:] if not v.startswith("--")]:
        for f in sorted(glob.glob(os.path.join(CAST, who, "*", "*.png"))):
            a, n, sole = lift(np.array(Image.open(f).convert("RGBA")))
            print(f"{os.path.relpath(f, CAST)}: {n} floor px lifted, soles on row {sole}")
            if n and not dry:
                Image.fromarray(a, "RGBA").save(f, optimize=True)


if __name__ == "__main__":
    main()
