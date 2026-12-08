r"""m1_4's finisher effect, redone (Dex 12-09: "theres an arc meanwhile shes thrusting downwards? ... turn it into a radial
thingy ... although it has depth dont turn it into a circle since the ground is flat").

1. strip: her m1_4 drawings lose the tall blue crescent (the trail px, = public/assets/fx/m1_4_trail at 27c8667a) and the
   floor splash line under it; stray specks of the old effect go too. Her body and blade are kept.
2. burst: a radial shock lying ON the floor where the blade bites: spikes radiating in every direction across the ground
   plane, seen side-on, so the whole burst is a wide, shallow ellipse (never a circle facing the camera). Its far half
   (behind the blade) is fx m1_4_burst (layer back); the near half is not drawn, it would sit behind the floor's front
   edge, the way her feet do.
   A few short shards kick up at the bite on the first drawings.

   python -I tools/fx-burst/m1_4_radial.py <originals dir with m1_4/ and m1_4_trail/ as at 27c8667a>
"""
import json, math, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

WT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ORIG = sys.argv[1] if len(sys.argv) > 1 else "D:/Dex/Temp/claude-dexplace-loop/orig"
ZH = os.path.join(WT, "public/assets/zhusha/m1_4")
FX = os.path.join(WT, "public/assets/fx")

# the old trail's own blues, dark -> light (so the new effect stays in her family)
PAL = [(0x00, 0x18, 0x4d), (0x00, 0x38, 0x7c), (0x05, 0x5c, 0xa5), (0x12, 0x6e, 0xfa), (0x2e, 0x98, 0xff),
       (0x31, 0xca, 0xf8), (0x45, 0xed, 0xff), (0x8a, 0xfd, 0xff), (0xb7, 0xf7, 0xff), (0xfd, 0xfd, 0xff)]
RED = [(0xa5, 0x16, 0x28), (0xe0, 0x2f, 0x3c), (0xfe, 0x58, 0x5b)]


# --- 1. strip -------------------------------------------------------------------------------------------------------
def strip():
    meta = json.load(open(os.path.join(ORIG, "m1_4", "anim.json"), encoding="utf-8"))
    py = meta["pivot"][1]
    n = len(meta["frames"])
    for i in range(n):
        f = f"f{i:03d}.png"
        live = np.array(Image.open(os.path.join(ORIG, "m1_4", f)).convert("RGBA"))
        tp = os.path.join(ORIG, "m1_4_trail", f)
        if os.path.exists(tp):
            tr = np.array(Image.open(tp).convert("RGBA"))[:, :, 3] > 0
            live[tr] = 0
        a = live[:, :, 3] > 0
        rgb = live[:, :, :3].astype(int)
        blue = (rgb[:, :, 2] > rgb[:, :, 0] + 30) & (rgb[:, :, 2] > 120)
        # the floor splash: blue px on the bottom rows, away from the blade's own column
        band = np.zeros_like(a)
        band[py - 6:, :] = True
        above = blue[py - 14:py - 6, :].any(0)
        col = ndimage.binary_dilation(above, iterations=3)
        splash = band & blue & ~col[None, :]
        live[splash] = 0
        # specks of the old effect: small blue islands not joined to her
        a = live[:, :, 3] > 0
        lab, k = ndimage.label(a, structure=np.ones((3, 3)))
        if k:
            sizes = ndimage.sum(a, lab, range(1, k + 1))
            main = int(np.argmax(sizes)) + 1
            for j in range(1, k + 1):
                if j == main:
                    continue
                m = lab == j
                if sizes[j - 1] < 40 and (blue[m].mean() > 0.3):
                    live[m] = 0
        Image.fromarray(live).save(os.path.join(ZH, f))
    print(f"strip: {n} drawings")


# --- 2. burst -------------------------------------------------------------------------------------------------------
W, HGT = 300, 110
PX, PY = 150, 74          # pivot: the bite, on the floor line
SQ = 0.2                  # how flat the floor reads (ground depth -> screen rows)

# per drawing: (ticks, ring radius, ring width, spike inner, spike outer, spike width, shards height, fade)
FR = [
    (2, 10, 3, 2, 26, 7.0, 30, 0),
    (2, 22, 4, 6, 58, 8.0, 38, 0),
    (2, 38, 4, 14, 92, 7.5, 26, 0),
    (3, 56, 4, 30, 116, 7.5, 12, 0),
    (3, 74, 4, 52, 130, 6.2, 0, 1),
    (3, 90, 3, 74, 138, 5.0, 0, 1),
    (4, 104, 3, 96, 142, 3.6, 0, 2),
    (4, 114, 2, 112, 146, 2.6, 0, 3),
    (5, 122, 2, 124, 148, 1.6, 0, 4),
    (6, 128, 1, 0, 0, 0, 0, 5),
]
N_SPK = 18


def ramp(c, fade):
    """core value 0..1 -> palette index, shifted darker as it fades"""
    i = int(round(c * (len(PAL) - 1))) - fade
    return PAL[max(3, min(len(PAL) - 1, i))]


def burst():
    rng = np.random.default_rng(1409)
    # spike directions on the ground (0 = forward), a touch denser forward; fixed for every drawing
    base = np.linspace(0, 2 * math.pi, N_SPK, endpoint=False) + 0.08
    ang = base + rng.uniform(-0.09, 0.09, N_SPK)
    lenk = rng.uniform(0.78, 1.0, N_SPK)
    lenk += 0.12 * np.cos(ang)            # forward spikes run a bit longer
    widk = rng.uniform(0.8, 1.15, N_SPK)
    ys, xs = np.mgrid[0:HGT, 0:W]
    u = (xs - PX).astype(float) + 0.5
    v = ((ys - PY).astype(float) + 0.5) / SQ    # ground depth (+ toward us)
    r = np.hypot(u, v)
    phi = np.arctan2(v, u)
    out_back, out_front = [], []
    for fi, (ticks, R, rw, r0, r1, sw, shard, fade) in enumerate(FR):
        img = np.zeros((HGT, W, 4), np.uint8)
        core = np.zeros((HGT, W))
        # the shock ring on the floor: a thin band at R, brightest on its inner edge, broken into dashes as it thins
        if rw:
            d = np.abs(r - R)
            ring = np.clip(1 - d / (rw * 2.2), 0, 1)
            if fi >= 5:
                dash = (np.sin(phi * (9 + fi) + fi) > -0.15)
                ring *= dash
            core = np.maximum(core, ring * (0.95 - 0.08 * fi))
        # spikes along the ground, thick at their inner end, sharp at their outer
        if r1 > r0:
            for k in range(N_SPK):
                a0 = ang[k]
                rr1 = r0 + (r1 - r0) * lenk[k]
                t = (r - r0) / max(1.0, rr1 - r0)
                dphi = np.angle(np.exp(1j * (phi - a0)))
                arc = np.abs(dphi) * np.maximum(r, 1)
                halfw = sw * widk[k] * np.clip(1 - t, 0, 1) ** 0.75 + 0.35
                m = (t >= 0) & (t <= 1) & (arc < halfw) & (np.abs(dphi) < 1.2)
                c = np.where(m, (1 - arc / halfw) * (1.0 - 0.35 * t), 0)
                core = np.maximum(core, c)
        # the flash at the bite on the first drawings
        if fi <= 2:
            fl = np.clip(1 - np.hypot(u / (14 + 8 * fi), (v * SQ) / (3 + fi)), 0, 1)
            core = np.maximum(core, fl * (1.0 - 0.2 * fi))
        lit = core > 0.12
        for yy, xx in zip(*np.nonzero(lit)):
            img[yy, xx, :3] = ramp(core[yy, xx], fade)
            img[yy, xx, 3] = 255
        # a dark rim one px round the lit shape (the old trail's navy edge), on the far half only so the near half stays light
        rim = ndimage.binary_dilation(lit, structure=np.ones((3, 3))) & ~lit
        rim &= (ys < PY + 1)
        if fade == 0:
            img[rim, :3] = PAL[2]
            img[rim, 3] = 255
        # shards kicked up at the bite (screen-up, a little fanned), far half
        if shard:
            for k, (dx, lean, hk) in enumerate([(-5, -0.5, 0.65), (2, 0.15, 1.0), (7, 0.55, 0.7)]):
                h = int(shard * hk)
                for s in range(h):
                    tt = s / max(1, h)
                    x = int(round(PX + dx + lean * s))
                    y = PY - 2 - s
                    w = 3 if tt < 0.3 else 2 if tt < 0.7 else 1
                    colr = PAL[9] if tt > 0.6 else PAL[7] if tt > 0.25 else PAL[5]
                    for ww in range(w):
                        if 0 <= y < HGT and 0 <= x + ww < W:
                            img[y, x + ww, :3] = colr
                            img[y, x + ww, 3] = 255
        # a few of her red embers in the ring's wake
        if 2 <= fi <= 6:
            for k in range(5):
                a0 = ang[(k * 4 + fi) % N_SPK]
                rr = R * (0.55 + 0.1 * k)
                x = int(PX + math.cos(a0) * rr)
                y = int(PY + math.sin(a0) * rr * SQ) - (fi % 2)
                if 0 <= y < HGT and 0 <= x < W:
                    img[y, x, :3] = RED[min(2, k % 3)]
                    img[y, x, 3] = 255
        back = img.copy()
        back[PY + 1:, :, 3] = 0
        front = img.copy()
        front[:PY + 1, :, 3] = 0
        out_back.append((back, ticks, fade))
        out_front.append((front, ticks, fade))
    import shutil
    shutil.rmtree(os.path.join(FX, "m1_4_burst_front"), ignore_errors=True)
    for fid, frames, layer, with_ in (("m1_4_burst", out_back, "back", []),):
        d = os.path.join(FX, fid)
        os.makedirs(d, exist_ok=True)
        for f in os.listdir(d):
            os.remove(os.path.join(d, f))
        meta = []
        for i, (im, ticks, fade) in enumerate(frames):
            Image.fromarray(im).save(os.path.join(d, f"f{i:03d}.png"))
            fr = {"file": f"f{i:03d}.png", "ticks": ticks}
            if fade >= 2:
                fr["opacity"] = {2: 0.9, 3: 0.75, 4: 0.55, 5: 0.4}[fade]
            meta.append(fr)
        json.dump({
            "id": fid, "stage": "pixel", "px": 1, "pivot": [PX, PY], "layer": layer, "attach": "world", "reflect": True,
            "loop": False, "with": with_, "frames": meta,
            "notes": "m1_4's finisher (Dex 12-09: radial, flat on the floor, not an arc and not a circle): spikes radiating "
                     "across the ground plane from where the blade bites, seen side-on as a wide shallow ellipse; "
                     + "Only its far half is drawn: the near half would sit behind the floor's front edge, as her feet do (feel.json draw)."
                     + " Built by tools/fx-burst/m1_4_radial.py.",
        }, open(os.path.join(d, "fx.json"), "w", encoding="utf-8"), indent=1)
    print(f"burst: {len(FR)} drawings")


if __name__ == "__main__":
    what = sys.argv[2] if len(sys.argv) > 2 else "all"
    if what in ("all", "strip"):
        strip()
    if what in ("all", "burst"):
        burst()
