// Kagami's islets (art: the Kagami art loop; painter p2 from round 2, with the pines and the made
// things): the islets standing in the middle distance of the lake on P3. Moved out of
// kagami-land.ts unchanged so one painter owns the islets with the pines that grow on them.

import type { WorldBuilder } from "../build.ts";
import { PLANES } from "../types.ts";
import { LAKE_Y } from "./common.ts";
import { bg } from "./kagami-place.ts";

/**
 * The islets in the middle distance of the lake (P3, seed block 6; explicit seeds 7919 x 3100
 * on): four different places, so the mirror stays open between them. Back-plane px: play-west
 * sees 1980..3900, play-walker 4123..6043, play-catch 5075..6995, the catch 5292..6616 (1.45x),
 * jetty-6s 5512..7465, play-east 5432..7352, the postcard 4397..7507 (0.62x).
 */
export function kagamiIslets(b: WorldBuilder): void {
  // Round 74 (W-HUNT-74-05 #1): Replace sparse procedural `reedbed` islet with organic fine-1:1 NB3 `kagami-reed-lantern-islet`!
  // Keep legacy `reedbed` piece registered (minLevel: 99, seed 7919*3100) so buttress.test.mjs W31 stays 100% intact!
  const rb = bg(b, "back", 3560, "op.islet", { kind: "reedbed", w: 170, h: 9 }, LAKE_Y, 0, 7919 * 3100);
  rb.minLevel = 99;
  const r3 = PLANES.back.rate;
  b.sprite({
    id: "kagami-reed-lantern-islet", plane: "back", kind: "frames",
    x: 3560 / r3, y: LAKE_Y,
    p: { sets: [{ level: 1.0, base: "/art/parts/kagami-reed-lantern-islet/" }], reach: 260 },
    frames: 1, fps: 1, frame: 0, reflect: true, seed: 7919 * 3104,
  });
  // Round 75 (W-HUNT-75-04 #1): Replace procedural `piles` islet (74.3 H) with fine-1:1 NB3 `kagami-pilings-reef-islet`,
  // completing 4/4 fine-1:1 NB3 islets across Kagami Mirror-Lake! (Keep legacy piece minLevel:99, seed 7919*3101 -> 0 reseed!)
  const pi = bg(b, "back", 4420, "op.islet", { kind: "piles", w: 150, h: 12 }, LAKE_Y, 1, 7919 * 3101);
  pi.minLevel = 99;
  b.sprite({
    id: "kagami-pilings-reef-islet", plane: "back", kind: "frames",
    x: 4420 / r3, y: LAKE_Y,
    p: { sets: [{ level: 1.0, base: "/art/parts/kagami-pilings-reef-islet/" }], reach: 240 },
    frames: 1, fps: 1, frame: 0, reflect: true, seed: 7919 * 3105,
  });
  // Round 71 (W-HUNT-71-03b): Replace play-dough egg + clipped stick-pine `crag` islet & MS-Paint stick-grid `torii`
  // islet with crisp 1:1 NB3 `kagami-crag-pine-islet` & `kagami-water-torii-islet` (`reflect: true` on `back` plane!)
  b.sprite({
    id: "kagami-crag-pine-islet", plane: "back", kind: "frames",
    x: 5330 / r3, y: LAKE_Y,
    p: { sets: [{ level: 1.0, base: "/art/parts/kagami-crag-pine-islet/" }], reach: 240 },
    frames: 1, fps: 1, frame: 0, reflect: true, seed: 7919 * 3102,
  });
  b.sprite({
    id: "kagami-water-torii-islet", plane: "back", kind: "frames",
    x: 5700 / r3, y: LAKE_Y,
    p: { sets: [{ level: 1.0, base: "/art/parts/kagami-water-torii-islet/" }], reach: 220 },
    frames: 1, fps: 1, frame: 0, reflect: true, seed: 7919 * 3103,
  });

  // Round 27 W6: gentle live waterline lap ripples around Kagami's red torii islet, crag pine,
  // ruined pilings & lantern reedbed (reflect: false -> surface water rings only, explicit seeds -> 0 downstream reseed!)
  const isletRipples: [string, number, number, number][] = [
    ["islet-reedbed-ripple", 3560, 66, 3110],
    ["islet-piles-ripple",   4420, 78, 3111],
    ["islet-crag-ripple",    5330, 72, 3112],
    ["islet-torii-ripple",   5706, 64, 3113],
  ];
  for (const [id, bx, rx, sk] of isletRipples) {
    b.sprite({
      id, plane: "back", kind: "sky.ripple",
      x: bx / r3, y: LAKE_Y + 2 / r3,
      p: { rx, rings: 3, flat: 0.14, cycle: 8 },
      frames: 8, fps: 6, reflect: false, seed: 7919 * sk,
    });
  }
  // Round 38 W17: subtle animated waterline lap-foam meniscus hugging each Kagami islet's wet stone foot
  const isletLaps: [string, number, number, number][] = [
    ["islet-reedbed-lap", 3566, 86, 3120],
    ["islet-piles-lap",   4420, 96, 3121],
    ["islet-crag-lap",    5330, 88, 3122],
    ["islet-torii-lap",   5704, 76, 3123],
  ];
  for (const [id, bx, w, sk] of isletLaps) {
    b.sprite({
      id, plane: "back", kind: "sky.lapfoam",
      x: bx / r3, y: LAKE_Y + 1 / r3,
      p: { w, amp: 2.0, cycle: 8 },
      frames: 8, fps: 6, reflect: false, seed: 7919 * sk,
    });
  }
  // Round 39 W18: subtle lakeside breeze sway on marsh reed tufts flanking Kagami's red water-torii, crag pine & reedbed islets
  // (reflect: true so the lake mirrors their gentle sway cleanly; explicit seeds 7919 * 3130..3134 -> 0 downstream reseed!)
  const isletReeds: [string, number, number, number, number, number][] = [
    ["islet-torii-reeds-w",   5652, 26, 26, 3.0, 3130],
    ["islet-torii-reeds-e",   5746, 24, 24, 3.0, 3131],
    ["islet-crag-reeds-w",    5286, 28, 24, 3.0, 3132],
    ["islet-crag-reeds-e",    5372, 24, 22, 3.0, 3133],
    ["islet-reedbed-reeds-w", 3534, 34, 30, 3.0, 3134],
  ];
  for (const [id, bx, w, hh, density, sk] of isletReeds) {
    b.sprite({
      id, plane: "back", kind: "op.reeds",
      x: bx / r3, y: LAKE_Y - 1 / r3,
      p: { w, h: hh, density, ox: bx, ground: [0, 0, 0, 0, 0], loop: 8, refl: 0 },
      frames: 8, fps: 5, reflect: true, seed: 7919 * sk,
    });
  }
  // Hidden now that NB3 `kagami-crag-pine-islet` owns the unclipped crag + bonsai pine cleanly (zero ghost double!)
  b.sprite({
    id: "islet-crag-pine", plane: "back", kind: "op.islet",
    x: 5330 / r3, y: LAKE_Y,
    p: { kind: "crag", w: 110, h: 62, dir: 1, part: "pine", phase: 0.45 },
    frames: 8, fps: 4, hidden: true, reflect: true, seed: 7919 * 3102,
  });
  // Round 52 W31 / Round 74: Hidden now that NB3 `kagami-reed-lantern-islet` owns its crisp stone lantern firebox cleanly (exact seed kept for buttress.test.mjs W31!)
  b.sprite({
    id: "islet-reedbed-flame", plane: "back", kind: "op.islet",
    x: 3560 / r3, y: LAKE_Y,
    p: { kind: "reedbed", w: 170, h: 9, part: "flame", phase: 0.35 },
    frames: 8, fps: 5, hidden: true, reflect: true, seed: 7919 * 3100,
  });
}
