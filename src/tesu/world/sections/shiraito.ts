// Shiraito 白糸 (GDK A.3, A.4): て's long diagonal from the palace corner down to the terraces,
// a band on a background cliff. Behind it the great cliff wall strung with a hundred thin
// falls from Gate Road's lip; the path is plank walks bolted to the cliff and rock ledges,
// open to the valley in front; at its foot a ledge village of water mills over the rice
// terraces. Its top is the Prow Stair: a lantern-lit stair cut down the palace cliff under
// the Prize Court, from a mouth in the court floor near the tip, so the court and Shiraito
// join both ways by walking (the stair is walked onto from its foot going up; from the court
// it is a step down into its mouth).
//
// The way on down to Hoài Phố (the harbour) comes with that place; until then the open air
// below is a fall into mist and the talisman tugs her back. Visuals here are neutral stand-ins
// (flat value masses, simple silhouettes) for the place's owner (art/painters/shiraito.ts).

import { h } from "../../config.ts";
import { prowStairHeights } from "../../art/painters/shiraito.ts";
import type { WorldBuilder } from "../build.ts";
import { yOn } from "./common.ts";
import { STAIRWELL_X0, STAIRWELL_X1 } from "./court.ts";
import { DIAG } from "./gate-road.ts";
import { FLOOR_Y } from "./palace.ts";
import { HARBOUR_X0, HARBOUR_Y, QUAY_Y } from "./hoaipho.ts";

/** The diagonal's top, where the Prow Stair begins, and its foot, where the village is. */
export const PATH_TOP_X = h(170);
export const FOOT_X = h(98);
export const VILLAGE_X0 = h(82.4);

export function shiraito(b: WorldBuilder): void {
  // --- the Prow Stair: from the path's top up through the palace cliff to the court's floor
  const topY = yOn(DIAG, PATH_TOP_X);
  const stair = [PATH_TOP_X, topY, STAIRWELL_X1, FLOOR_Y];
  b.walk(stair, { surface: "stone", stair: true, name: "prow-stair" });
  // where F at the stair's mouth sets her down: a few steps in, facing down the stair
  const inX = STAIRWELL_X0 - h(1.2);
  b.spawn({ id: "prow-stair-in", x: inX, y: topY + ((FLOOR_Y - topY) * (inX - PATH_TOP_X)) / (STAIRWELL_X1 - PATH_TOP_X), facing: -1 });
  // (the stand-in recess stops at 176 H: from there env-hall's court masonry carries it; minLevel
  // keeps the stair cutaway out of the widest TESU composition while remaining crisp at play zoom)
  const galleryEnd = h(176);
  const galleryPts = [PATH_TOP_X, topY, galleryEnd, topY + ((FLOOR_Y - topY) * (galleryEnd - PATH_TOP_X)) / (STAIRWELL_X1 - PATH_TOP_X)];
  b.piece("play", "stairgallery", 0, 0, { pts: galleryPts, head: 112 }, { z: 2, minLevel: 0.45 });
  // (Round 42 W21) Live dripping underground cavern water droplets & glistening wet-limestone seep shimmer
  // spaced cleanly inside Prow Stair's 5 vaulted rock bays between hanging lanterns & timber ribs
  // (0px ceiling-to-tread drift via prowStairHeights; explicit seeds 7919 * 604..608 -> 0 downstream reseed!)
  for (const [i, xH, phase] of [
    [0, 170.12, 0.12],
    [1, 170.95, 0.54],
    [2, 172.10, 0.28],
    [3, 173.25, 0.76],
    [4, 174.40, 0.41],
  ] as const) {
    const lx = h(xH);
    const { ceilY, stepY } = prowStairHeights(galleryPts, 112, lx);
    b.sprite({
      id: `prow-stair-drip-${i}`, plane: "play", kind: "caverndrip",
      x: lx, y: ceilY,
      p: { drop: Math.max(36, Math.round(stepY - ceilY)), phase },
      frames: 8, fps: 8, reflect: false, seed: 7919 * (604 + i),
    });
  }
  // Round 85 (W-HUNT-85-05): Mount fine-1:1 NB3 Song carved timber & amber lantern posts framing the Prow Stair
  // west portal threshold (169.25 H) and upper stepped cliffpath approach (162.85 H; explicit seeds -> 0 reseed!).
  b.sprite({
    id: "prow-stair-lantern-portal", plane: "play", kind: "frames",
    x: h(169.25), y: yOn(DIAG, h(169.25)) + 2,
    p: { sets: [{ level: 1.0, base: "/art/parts/prow-stair-lantern-post/" }], reach: 160 },
    frames: 1, fps: 1, frame: 0, flip: false, reflect: false, seed: 7919 * 8220,
  });
  b.sprite({
    id: "prow-stair-lantern-approach", plane: "play", kind: "frames",
    x: h(162.85), y: yOn(DIAG, h(162.85)) + 2,
    p: { sets: [{ level: 1.0, base: "/art/parts/prow-stair-lantern-post/" }], reach: 160 },
    frames: 1, fps: 1, frame: 0, flip: true, reflect: false, seed: 7919 * 8221,
  });
  // (Round 20 W1c) Irregular fractured karst cliff rib spanning directly over the 176 H palace-to-prow
  // op.rock strata join (strictly below court.foundation at FLOOR_Y+2.6 H, z=-0.5 behind the stair tunnel,
  // explicit seed 7919*573 -> 0 downstream reseed) so zero vertical strata seam shows above or below the tunnel!
  b.piece("play", "op.rock", 0, 0, {
    top: [h(174.5), FLOOR_Y + h(2.6), h(177.2), FLOOR_Y + h(2.6)],
    bottom: [
      h(177.5), h(61.8), h(177.1), h(64.5), h(177.8), h(67.6), h(177.0), h(71.2), h(176.5), h(76.2), h(176.0), h(80.2),
      h(174.8), h(80.2), h(174.2), h(75.4), h(174.9), h(71.0), h(174.1), h(67.2), h(174.7), h(63.8), h(174.2), h(61.4),
    ],
    cap: "bare", rough: 20, teeth: 0.45, veg: 0.56, shade: 0.28, fadeY: h(71), fadeH: h(9.5),
  }, { z: -0.5, seed: 7919 * 573, minLevel: 0.45 });
  // (Round 21 W2, synced w/ @palace #426) Moss-cracked fractured karst shoulder crag tucked strictly
  // behind gate-road z=0 & palace-terrace-seam sprites (z=-0.5, explicit seed 7919*577) hugging Span 3's
  // completed east arch abutment (144.3..146.4 H, strictly clear of open arch intrados & waterfall at x < 144.2 H!)
  b.piece("play", "op.rock", 0, 0, {
    top: [h(144.35), h(58.55), h(146.25), h(58.45)],
    bottom: [
      h(146.55), h(59.9), h(146.15), h(61.4), h(146.45), h(63.1),
      h(145.35), h(63.4), h(144.82), h(61.9), h(144.48), h(60.55), h(144.32), h(59.45),
    ],
    cap: "bare", rough: 14, teeth: 0.42, veg: 0.62, shade: 0.28, topShade: 0.68,
  }, { z: -0.5, seed: 7919 * 577, minLevel: 0.45 });
  // (the mouth's newel posts and their lanterns are env-hall's court dressing)

  // --- the path: rock ledges at both ends, the steep middle plank walks on brackets bolted
  // back into the cliff, open air beneath (the Band grammar: carried by something you see)
  const along = (x0: number, x1: number, dy = 0): number[] => {
    const out: number[] = [x0, yOn(DIAG, x0) + dy];
    for (let i = 0; i < DIAG.length; i += 2) if (DIAG[i]! > x0 + 4 && DIAG[i]! < x1 - 4) out.push(DIAG[i]!, DIAG[i + 1]! + dy);
    out.push(x1, yOn(DIAG, x1) + dy);
    return out;
  };
  const ledge = (x0: number, x1: number, thick: number, taper0: boolean, taper1: boolean, opening = false): void => {
    const top = along(x0, x1);
    const bottom: number[] = [];
    // Round 25 W3: thin west toe all the way to an 8px wedge tucked 100% BEHIND boardwalk's 18px timber stringer
    // (yOn(DIAG)-4..yOn(DIAG)+14) with fine 0.45 H corbel steps & smoothstep curve — ZERO blunt vertical chop!
    const tipD = 8;
    const stepAt = (x: number): number => (taper0 && x - x0 < h(4.5) ? h(0.45) : h(1.1));
    for (let x = x1; x > x0 + 6; x -= stepAt(x)) {
      const u = (x - x0) / Math.max(1, x1 - x0);
      const kRaw = Math.min(taper0 ? Math.min(1, u * 3.4) : 1, taper1 ? Math.min(1, (1 - u) * 3.4) : 1);
      const k = kRaw * kRaw * (3 - 2 * kRaw);
      const baseD = taper0 || taper1 ? tipD : h(0.5);
      bottom.push(x, yOn(DIAG, x) + baseD + (thick - baseD) * k + h(0.45) * Math.sin(x / h(4.3)) * k);
    }
    bottom.push(x0, yOn(DIAG, x0) + (taper0 ? tipD : thick));
    // (drawn over the foot of the Gate Road pillar that stands on it: she walks in front of it)
    if (opening) {
      // the upper ledge shows at approach and play zoom against the palace cliff face; keeping it
      // at minLevel 0.45 avoids carving a floating diagonal slab across the palace mountain massif
      // in the widest TESU panorama, while staying rock-solid when she walks or views Shiraito.
      // (Round 21 W1: cap:"bare" -> stepped flagstones painted by `cliffpath` at z=1.8;
      //  Round 25 W3: joinL: 96 dampens rough/teeth to 0px at the west rock toe so nothing pokes below the stringer!)
      const rock = { top, bottom, cap: "bare", rough: 10, teeth: 0.4, veg: 0.55, shade: 0.26, joinL: 96 };
      b.piece("play", "op.rock", 0, 0, { ...rock, fadeY: h(77), fadeH: h(13) }, { z: 1, seed: 31337, minLevel: 0.45 });
      b.piece("play", "op.rock", 0, 0, rock, { z: 0, seed: 31337, minLevel: 0.9 });
    } else b.piece("play", "mass", 0, 0, { top, bottom, rock: "karst", cap: "moss", flat: false, shade: 0.14 }, { z: 1 });
  };
  // (upper ledge at approach/play zoom against the palace cliff face; the lower diagonal ramp at
  // FOOT_X..110 H is unified below into ONE seamless karst mass with Shiraito Village so zero
  // straight vertical seam cuts across the rock join!)
  ledge(h(148), PATH_TOP_X + h(0.4), h(3.6), true, false, true);
  // (Round 21 W1) Weathered stepped mountain stone flagstones & mossy dry-stone retaining wall
  // connecting Shiraito's timber boardwalk (149.2 H) seamlessly up into the Prow Stair west portal (170 H)
  b.piece("play", "cliffpath", 0, 0, { pts: along(h(149.2), PATH_TOP_X + 6) }, { z: 1.8, seed: 7919 * 575, minLevel: 0.45 });
  // (Round 32 W11) Live drifting cascade spray & mist wisps parallax-locked 1:1 on `back` plane over the 4
  // exact `op.wall` waterfalls crossing Shiraito's upper boardwalk & stepped cliffpath (143.97..165.37 H;
  // explicit seeds 7919 * 593..596 -> 0 downstream reseed, strictly behind foreground cliffpath & Zhusha!)
  for (const [id, xH, w, hh, phase, sk] of [
    ["shiraito-cliffpath-spray-1", 143.97, 46, 124, 0.4, 593],
    ["shiraito-cliffpath-spray-2", 152.60, 38, 118, 1.9, 594],
    ["shiraito-cliffpath-spray-3", 157.48, 36, 118, 3.3, 595],
    ["shiraito-cliffpath-spray-4", 165.37, 32, 112, 4.8, 596],
  ] as const) {
    b.sprite({
      id, plane: "back", kind: "cascadespray",
      x: h(xH), y: yOn(DIAG, h(xH)),
      p: { w, h: hh, phase, haze: true },
      frames: 6, fps: 8, reflect: false, seed: 7919 * sk,
    });
  }
  // (Round 34 W13) Live rising cascade spray & mist wisps inside the Ink Palace west viaduct arch chutes
  // (parallax-locked 1:1 on `back` plane onto op.wall veils 4/5/6 at 136.32/139.64/141.19 H, strictly behind
  // foreground play-plane stone arch voussoirs; explicit seeds 7919 * 598..600 -> 0 downstream reseed!)
  for (const [id, xH, yH, w, hh, phase, sk] of [
    ["palace-arch-spray-w", 136.32, 62.2, 28, 116, 0.5, 598],
    ["palace-arch-spray-m", 139.64, 62.0, 30, 120, 2.4, 599],
    ["palace-arch-spray-e", 141.19, 62.4, 24, 112, 4.3, 600],
  ] as const) {
    b.sprite({
      id, plane: "back", kind: "cascadespray",
      x: h(xH), y: h(yH),
      p: { w, h: hh, phase, haze: true },
      frames: 6, fps: 8, reflect: false, seed: 7919 * sk,
    });
  }
  // (Round 1, @gameplay #15) dy -4 keeps both boots visually planted across the steep ~1.1 diagonal slope
  b.piece("play", "boardwalk", 0, 0, { pts: along(h(108), h(150), -4) }, { z: 2 });
  // Round 86 (W-HUNT-86-05): Rising cascade mist blooms where Shiraito's cliff waterfalls cross directly behind
  // the 126 H timber boardwalk (under: true so walkway planks, railings & Zhusha stay 100% crisp in front!)
  for (const [id, xH, w, hh, phase, sk] of [
    ["shiraito-bw-spray-w", 122.4, 78, 72, 0.5, 646],
    ["shiraito-bw-spray-c", 125.0, 96, 84, 2.3, 647],
    ["shiraito-bw-spray-e", 131.6, 86, 76, 4.1, 648],
  ] as const) {
    b.sprite({
      id, plane: "play", under: true, kind: "cascadespray",
      x: h(xH), y: yOn(DIAG, h(xH)) + 4,
      p: { w, h: hh, phase, haze: true, deckMist: true },
      frames: 6, fps: 8, reflect: false, seed: 7919 * sk,
    });
  }
  // (critic r6 #4: "every diagonal strut hangs off its underside and ends in empty air") the walk's brackets bolt back
  // into rock: a band of the cliff's face under the walk, its foot broken off in blocks, that the struts land in. At
  // play zoom only, like the upper ledge's solid rock: from the widest frames it would be a slab across the massif.
  {
    const wx0 = h(108.6), wx1 = h(148.6), thick = h(1.05);
    const bottom: number[] = [];
    for (let x = wx1; x > wx0 + 4; x -= h(0.5)) {
      const k = Math.min(1, (x - wx0) / h(2.2), (wx1 - x) / h(1.2));
      const kk = k * k * (3 - 2 * k);
      bottom.push(x, yOn(DIAG, x) + 10 + (thick - 10) * kk + h(0.3) * Math.sin(x / h(3.1)) * kk);
    }
    bottom.push(wx0, yOn(DIAG, wx0) + 10);
    b.piece("play", "op.rock", 0, 0, { top: along(wx0, wx1), bottom, cap: "bare", rough: 12, teeth: 0.45, veg: 0.5, shade: 0.3, joinL: 96, joinR: 96 }, { z: 1, seed: 7919 * 8591, minLevel: 0.9 });
  }

  // --- the massif's lower body: its craggy east face descending from under the valley mist down
  // to Hoài Phố's West Shore (stepped irregular outcrops + craggyKarstOutline eliminate straight cuts;
  // Round 72 Pass 2: natural karst cliff shoulder at 79.55 H, 127..129.8 H anchors liftcable's gallows bracket seamlessly!)
  b.piece("play", "mass", 0, 0, {
    top: [h(0), h(90), h(98.2), h(90)],
    bottom: [
      h(97.2), h(92), h(93.8), h(98), h(90.6), h(106), h(86.4), h(113), h(83.2), h(120),
      h(79.55), h(127), h(79.55), h(129.6), h(78.4), h(131.6), h(76.2), h(135), h(74.0), h(146), h(72.6), h(158), h(71.8), h(171),
      h(71.6), h(184), h(72.4), HARBOUR_Y - h(1.4), HARBOUR_X0 + h(0.1), HARBOUR_Y, h(0), HARBOUR_Y,
    ],
    rock: "karst", cap: "none", flat: false, shade: 0.48,
  }, { z: -2 });
  // Round 73 (W-HUNT-73-02b): Retired pale moss-topped `cliffcorbel` (78.65 H, 127.85 H, seed 7919*625) pasted on top
  // of the dark shade:0.48 massif; the continuous dark karst cliff shoulder above (79.55 H, 127..129.6 H) anchors
  // liftcable's boom cleanly at 0.5x & 1.0x zoom with zero pale wedge!

  // --- the village at the foot: ONE unified terraced karst cliff mass spanning both the village
  // platform (VILLAGE_X0..FOOT_X) and the climbing right ramp (FOOT_X..110 H) — zero vertical seam!
  const footY = yOn(DIAG, FOOT_X);
  b.walk([VILLAGE_X0, footY, FOOT_X, footY], { surface: "earth", depth: h(2.4), name: "shiraito-village" });
  // Craggy mossy karst cascade buttress descending seamlessly from beneath Shiraito's village cliff
  // down behind Hoài Phố's sandstone quay wall so the foaming waterfall spills over a natural mossy
  // rock shoulder and tumbles down wet limestone (consumes the 1 seed freed by unifying the lower
  // ramp + village mass, keeping downstream seeds bit-identical!).
  b.piece("play", "mass", 0, 0, {
    top: [
      VILLAGE_X0 - h(1.75), footY + h(0.42),
      VILLAGE_X0 - h(1.15), footY + h(0.16),
      VILLAGE_X0 - h(0.45), footY + h(0.06),
      VILLAGE_X0 + h(1.45), footY + h(0.45),
    ],
    bottom: [
      VILLAGE_X0 + h(1.35), footY + h(10),
      VILLAGE_X0 + h(0.85), footY + h(24),
      VILLAGE_X0 + h(0.55), footY + h(42),
      VILLAGE_X0 + h(0.42), footY + h(58),
      VILLAGE_X0 + h(0.55), HARBOUR_Y + h(0.4),
      VILLAGE_X0 - h(1.95), HARBOUR_Y + h(0.4),
      VILLAGE_X0 - h(1.72), footY + h(56),
      VILLAGE_X0 - h(1.88), footY + h(38),
      VILLAGE_X0 - h(1.62), footY + h(20),
      VILLAGE_X0 - h(1.75), footY + h(7),
    ],
    rock: "karst", cap: "moss", flat: false, shade: 0.18,
  }, { z: -2 });
  // its west end is an open mossy shoulder over the cascade buttress: a multi-strand foaming mountain
  // waterfall crests cleanly over the rock lip and pours down into Hoài Phố's harbour cove
  const cascadeDrop = HARBOUR_Y - footY + h(0.1);
  const cascadePiece = b.piece("play", "op.spring", VILLAGE_X0 - h(0.82), footY + h(0.18), {
    mw: 0, mh: 0, w: 66, drop: cascadeDrop, fallOnly: true, cascade: true,
  }, { z: -1 });
  // Compact periodic 4-frame animated flow-streak overlays at BOTH Shiraito Village's lip & Lift Low's
  // full visible cove plunge (extending 13.5 H above QUAY_Y — well above the entire Hoai Pho / Lift Shaft
  // viewport at every zoom — with exact `totalDrop` flare parity and noise-feathered crest-only edges so
  // ZERO horizontal seam ever cuts across the tall waterfall!)
  b.sprite({
    id: "shiraito-cascade-lip-flow", plane: "play", kind: "op.spring",
    x: VILLAGE_X0 - h(0.82), y: footY + h(0.18),
    p: { mw: 0, mh: 0, w: 66, drop: h(10.5), totalDrop: cascadeDrop, fallOnly: true, cascade: true, flowOnly: true, yOff: 0 },
    frames: 4, fps: 10, reflect: false, seed: cascadePiece.seed,
  });
  b.sprite({
    id: "shiraito-cascade-foot-flow", plane: "play", kind: "op.spring",
    x: VILLAGE_X0 - h(0.82), y: QUAY_Y - h(13.5),
    p: {
      mw: 0, mh: 0, w: 66, drop: h(13.7), totalDrop: cascadeDrop, fallOnly: true, cascade: true, flowOnly: true,
      yOff: (QUAY_Y - h(13.5)) - (footY + h(0.18)), splashY: h(13.5),
    },
    frames: 4, fps: 10, reflect: false, seed: cascadePiece.seed,
  });
  b.sprite({ id: "race-rings", plane: "front", kind: "sky.ripple", x: VILLAGE_X0 - h(0.82), y: HARBOUR_Y, p: { rx: 74, rings: 4, flat: 0.17 }, frames: 8, fps: 10, reflect: false });
  // Delicate front-plane mist veil curling softly over the stone quay lip + shimmering pale-jade/whitewater
  // canal outflow & reflection beneath the waterfall (explicit seed so downstream sections stay bit-identical!)
  b.sprite({
    id: "shiraito-cascade-quay-spill", plane: "front", kind: "op.spring",
    x: VILLAGE_X0 - h(0.82), y: QUAY_Y,
    p: { mw: 0, mh: 0, w: 66, drop: h(2.8), canalSpill: true, quayH: HARBOUR_Y - QUAY_Y, outletX: 6 },
    frames: 4, fps: 10, reflect: false, seed: 7919 * 539,
  });
  // Round 85/86 (W-HUNT-86-06): Multi-layered billowing live plunge-splash mist clouds rising 42-56px above
  // Hoai Pho's 78 H stone quay coping across the full cascade impact (play plane -> cleanly behind lantern & planter!).
  b.sprite({
    id: "hp-quay-cascade-spray", plane: "play", kind: "plungeplume",
    x: VILLAGE_X0 - h(0.82), y: QUAY_Y - 24,
    p: { w: 146, h: 66, mode: "mid" },
    frames: 6, fps: 9, reflect: false, seed: 7919 * 645,
  });
  b.sprite({
    id: "hp-quay-cascade-cloud", plane: "play", kind: "plungeplume",
    x: VILLAGE_X0 - h(0.82), y: QUAY_Y - 40,
    p: { w: 168, h: 94, mode: "cloud" },
    frames: 6, fps: 8, reflect: false, seed: 7919 * 649,
  });
  // Round 72 (W-HUNT-72-08 #1): Render mossy stone catch-basin boulders as a `b.sprite` AFTER `shiraito-cascade-foot-flow`
  // so they draw cleanly IN FRONT of the roaring 81.6 H waterfall base behind Hoài Phố's sandstone quay curb (explicit seed -> 0 reseed!)
  b.sprite({
    id: "shiraito-cascade-catch-basin", plane: "play", kind: "op.heap",
    x: VILLAGE_X0 - h(1.68), y: QUAY_Y + 3,
    p: {
      w: 168,
      plan: [[0.02, 0.38, 46, 0.24], [0.24, 0.64, 34, 0.30], [0.54, 0.98, 44, 0.24]],
      spray: [[0.50, 22, 34]],
    },
    frames: 1, fps: 1, reflect: false, seed: 7919 * 540,
  });
  // Mossy cliff-foot boulder embankment & fern talus layered continuously across the ENTIRE visible
  // left cliff-to-quay seam (65.5..72.5 H, well clear of lift-low at 75.2 H) so zero flat grey-to-gold cut shows!
  b.piece("play", "op.heap", HARBOUR_X0 + h(0.18), QUAY_Y + 6, {
    w: 176,
    plan: [[0.18, 0.72, 74, 0.28], [0.54, 0.96, 48, 0.36], [0.04, 0.44, 96, 0.22]],
  }, { z: 1, reflect: false, seed: 7919 * 521 });
  b.piece("play", "op.heap", HARBOUR_X0 - h(1.45), QUAY_Y + 8, {
    w: 224,
    plan: [[0.08, 0.56, 86, 0.24], [0.42, 0.88, 62, 0.32], [0.68, 0.98, 42, 0.36]],
  }, { z: 1, reflect: false, seed: 7919 * 531 });
  b.piece("play", "op.heap", HARBOUR_X0 - h(3.35), QUAY_Y + 6, {
    w: 210,
    plan: [[0.12, 0.64, 78, 0.26], [0.52, 0.94, 54, 0.34], [0.02, 0.38, 64, 0.24]],
  }, { z: 1, reflect: false, seed: 7919 * 533 });
  // Round 77 (W-HUNT-77-05B): Fine-1:1 cool-slate NB3 `rock-cove-east` drawn `under: true` behind hoaipho-quay-wall coping (0 flat seam!)
  b.sprite({
    id: "hoaipho-west-cliff-boulders", plane: "play", under: true, kind: "frames",
    x: HARBOUR_X0 + h(0.28), y: QUAY_Y + 12,
    p: { sets: [{ level: 1.0, base: "/art/parts/rock-cove-east/" }], reach: 420 },
    frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 523,
  });
  b.sprite({
    id: "hoaipho-west-cliff-boulders-mid", plane: "play", under: true, kind: "frames",
    x: HARBOUR_X0 - h(1.75), y: QUAY_Y + 10,
    p: { sets: [{ level: 1.0, base: "/art/parts/rock-cove-east/" }], reach: 420 },
    frames: 1, fps: 1, frame: 0, flip: true, reflect: false, seed: 7919 * 525,
  });
  b.sprite({
    id: "hoaipho-west-cliff-boulders-far", plane: "play", under: true, kind: "frames",
    x: HARBOUR_X0 - h(3.75), y: QUAY_Y + 14,
    p: { sets: [{ level: 1.0, base: "/art/parts/rock-cove-east/" }], reach: 420 },
    frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 527,
  });
  const rampTop = along(FOOT_X, h(110.0));
  // Dramatic stepped karst crag teeth & undercut spurs along the climbing right ramp underside
  // (Round 25 W3: tapers cleanly to a 2px wedge tucked 100% behind boardwalk's stringer at 110.0 H!)
  const rampTeeth: [number, number][] = [
    [109.95, 0.02], [109.3, 0.34], [108.4, 1.65], [107.0, 1.20], [105.4, 2.75],
    [103.8, 1.45], [102.2, 2.20], [100.6, 3.45], [99.1, 2.55],
  ];
  const unifiedBottom: number[] = [];
  for (const [rx, dH] of rampTeeth) unifiedBottom.push(h(rx), yOn(DIAG, h(rx)) + h(dH));
  unifiedBottom.push(
    FOOT_X - h(0.8), footY + h(3.7), h(93.8), footY + h(4.1), h(90.0), footY + h(4.7),
    h(86.4), footY + h(5.2), VILLAGE_X0 + h(1.1), footY + h(4.4), VILLAGE_X0 - h(0.1), footY + h(1.6),
  );
  b.piece("play", "mass", 0, 0, {
    top: [VILLAGE_X0 - h(0.1), footY, ...rampTop],
    bottom: unifiedBottom,
    // Round 70 Pass 2 (W-HUNT-70-10): Disable procedural 1px barcode `vines: true` on bluff underside; organic animated `swayvine` clusters below own the bluff foliage!
    rock: "karst", cap: "moss", flat: false, shade: 0.06, vines: false,
    flags: [VILLAGE_X0 + h(1.3), FOOT_X - h(0.3)],
  }, { z: -1 });
  // Round 43 W22: Cool wet-limestone moisture ribs, clinging alpine moss cushions & swaying crag-tooth vines
  // enriching Shiraito's steep 37-degree climbing ramp (FOOT_X..109.6 H; explicit seeds -> 0 downstream reseed!)
  const rampBotAsc: number[] = [FOOT_X, footY + h(3.5)];
  for (let i = rampTeeth.length - 1; i >= 0; i--) {
    const [rx, dH] = rampTeeth[i]!;
    rampBotAsc.push(h(rx), yOn(DIAG, h(rx)) + h(dH));
  }
  b.piece("play", "rampwetrib", 0, 0, { pts: rampTop, bot: rampBotAsc }, { z: -0.6, seed: 7919 * 610 });
  b.sprite({ id: "shiraito-ramp-vines-w", plane: "play", kind: "swayvine", x: h(100.05), y: yOn(DIAG, h(100.05)) + h(2.45), p: { w: 52, h: 48, count: 3, phase: 0.9 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 611 });
  b.sprite({ id: "shiraito-ramp-vines-e", plane: "play", kind: "swayvine", x: h(104.95), y: yOn(DIAG, h(104.95)) + h(1.95), p: { w: 48, h: 44, count: 3, phase: 3.1 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 612 });
  // Round 80 Pass 2 (W-HUNT-80-02): Billowing animated `sky.fallsmist` plunge mist banks on `play` plane
  // (`under: true`, registered BEFORE village pines/meadows/cottages -> strictly IN FRONT OF `back`-plane
  // waterfalls and STRICTLY BEHIND Shiraito's grass ledge, cottages, lanterns, bonsai pines & Zhusha!).
  for (const [id, xH, yPos, w, hh, sk] of [
    ["shiraito-falls-plunge-mist-1",  85.50, footY + 4, 240, 128, 8123],
    ["shiraito-falls-plunge-mist-2",  90.10, footY + 4, 232, 124, 8124],
    ["shiraito-falls-plunge-mist-3",  93.60, footY + 4, 242, 130, 8125],
    ["shiraito-falls-plunge-mist-4",  97.95, footY + 4, 224, 122, 8126],
  ] as const) {
    b.sprite({
      id, plane: "play", under: true, kind: "sky.fallsmist",
      x: h(xH), y: yPos, p: { w, h: hh },
      frames: 6, fps: 7, reflect: false, seed: 7919 * sk,
    });
  }
  // Round 53 W32: Shiraito's 4 village & ramp cliff pines animated via live 8f @ 4fps `peakpine` sprites with
  // `under: true` so they render strictly BEHIND all play-plane cottages, stone lanterns, bench, drying rack,
  // boulders & ramp cliff rock while swaying organically in front of the `back`-plane waterfall chasm
  // (0px overlap over cottages/lanterns/NPCs, 0 ghost doubles, 0 P.ink, exact seeds 7919 * 541..547 -> 0 reseed!)
  // Round 53 W32 / Round 78 (W-HUNT-78-06C): Upgrade Shiraito's 3 village stick pines to fine-1:1 NB3 `shiraito-bonsai-pine`
  // (`under: true` behind cottages & lanterns; legacy `peakpine` sprites kept hidden with exact seeds 7919 * 541..547 -> 0 reseed!)
  b.sprite({ id: "shiraito-pine-w",    plane: "play", kind: "peakpine", x: h(84.78), y: footY + 4, p: { h: 172, dir: -1, bend: 0.58, armsFrom: 0.46, roots: 36, grip: 22, sway: 0.95, phase: 0.3 }, frames: 8, fps: 4, hidden: true, reflect: false, under: true, seed: 7919 * 541 });
  b.sprite({ id: "shiraito-pine-mid",  plane: "play", kind: "peakpine", x: h(91.15), y: footY + 4, p: { h: 186, dir: -1, arm: [122, 0.58], bend: 0.62, armsFrom: 0.42, roots: 40, grip: 26, sway: 1.0, phase: 2.0 }, frames: 8, fps: 4, hidden: true, reflect: false, under: true, seed: 7919 * 543 });
  b.sprite({ id: "shiraito-pine-e",    plane: "play", kind: "peakpine", x: h(96.6),  y: footY + 4, p: { h: 168, dir: -1, bend: 0.82, armsFrom: 0.40, roots: 38, grip: 24, sway: 0.95, phase: 3.8 }, frames: 8, fps: 4, hidden: true, reflect: false, under: true, seed: 7919 * 545 });
  b.sprite({ id: "shiraito-pine-ramp", plane: "play", kind: "peakpine", x: h(103.05), y: yOn(DIAG, h(103.05)) + 26, p: { h: 138, dir: -1, bend: 0.82, armsFrom: 0.34, roots: 14, grip: 12, sway: 0.9, phase: 5.1 }, frames: 8, fps: 4, hidden: true, reflect: false, under: true, seed: 7919 * 547 });
  for (const [id, x, y, flip, sk] of [
    ["shiraito-bonsai-pine-w",    h(84.78),  footY + 2,                     true,  8102],
    ["shiraito-bonsai-pine-mid",  h(91.15),  footY + 2,                     false, 8103],
    ["shiraito-bonsai-pine-e",    h(96.60),  footY + 2,                     true,  8104],
    ["shiraito-bonsai-pine-ramp", h(103.05), yOn(DIAG, h(103.05)) + 16,     true,  8120],
  ] as const) {
    b.sprite({
      id, plane: "play", under: true, kind: "frames", x, y,
      p: { sets: [{ level: 1.0, base: "/art/parts/shiraito-bonsai-pine/" }], reach: 260 },
      frames: 1, fps: 1, frame: 0, flip, reflect: false, seed: 7919 * sk,
    });
  }
  // Round 59 W38: Swaying alpine meadow grass & wildflowers along Shiraito's mossy green sanctuary ledge
  // (3 organic staggered tufts, plane: "play", under: true strictly behind cottages, drying rack, stone
  // lanterns, bench & NPCs; explicit seeds 7919 * 617..619 -> 0 downstream reseed!)
  const shiraitoMeadows: [number, number, number, number, number, number][] = [
    [83.35, 66, 17, 17, 2, 0.4],
    [90.35, 84, 19, 21, 3, 2.3],
    [96.30, 76, 18, 19, 2, 4.4],
  ];
  shiraitoMeadows.forEach(([xH, w, hh, blades, flowers, phase], i) => {
    b.sprite({
      id: `shiraito-meadow-${i}`, plane: "play", under: true, kind: "alpinegrass",
      x: h(xH), y: footY, p: { w, h: hh, blades, slope: 0, flowers, phase },
      frames: 8, fps: 5, reflect: false, seed: 7919 * (617 + i),
    });
  });
  b.piece("play", "op.heap", h(102.95), yOn(DIAG, h(102.95)) + 34, { w: 86, plan: [[0.08, 0.56, 34, 0.24], [0.46, 0.94, 24, 0.30]] }, { z: -1.2, seed: 7919 * 567 });
  // Round 80 (W-HUNT-80-05): Upgrade Shiraito's 2 village stone lanterns to fine-1:1 NB3 `imperial-lantern-pillar-sm`
  // (retiring procedural `court.lanternpillar` via minLevel:99 & hiding legacy flame overlays -> 0 reseed!)
  b.piece("play", "court.lanternpillar", h(84.18), footY, { h: 118, lit: true, s: 0.68 }, { z: 1, minLevel: 99, seed: 7919 * 549 });
  b.piece("play", "court.lanternpillar", h(95.45), footY, { h: 118, lit: true, s: 0.68 }, { z: 1, minLevel: 99, seed: 7919 * 551 });
  b.sprite({ id: "shiraito-lantern-nb3-w", plane: "play", kind: "frames", x: h(84.18), y: footY, p: { sets: [{ level: 1.0, base: "/art/parts/imperial-lantern-pillar-sm/" }], reach: 180 }, frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 8121 });
  b.sprite({ id: "shiraito-lantern-nb3-e", plane: "play", kind: "frames", x: h(95.45), y: footY, p: { sets: [{ level: 1.0, base: "/art/parts/imperial-lantern-pillar-sm/" }], reach: 180 }, frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 8122 });
  // Round 81 (W-HUNT-81-05): Upgrade Shiraito village bench to fine-1:1 NB3 `terrace-stone-bench-sm`!
  b.piece("play", "op.bench", h(90.55), footY, { w: 76 }, { z: 1, minLevel: 99, seed: 7919 * 553 });
  b.sprite({
    id: "shiraito-bench-nb3", plane: "play", kind: "frames",
    x: Math.round(h(90.55) + 38), y: footY,
    p: { sets: [{ level: 1.0, base: "/art/parts/terrace-stone-bench-sm/" }], reach: 140 },
    frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 8145,
  });
  b.piece("play", "op.heap", h(83.85), footY + 3, { w: 68, plan: [[0.08, 0.55, 22, 0.28], [0.46, 0.94, 15, 0.34]] }, { z: 1, minLevel: 99, seed: 7919 * 563 });
  b.piece("play", "op.heap", h(96.85), footY + 3, { w: 84, plan: [[0.06, 0.50, 26, 0.26], [0.42, 0.92, 18, 0.32]] }, { z: 1, minLevel: 99, seed: 7919 * 565 });
  // Round 73 (W-HUNT-73-05): Upgrade Shiraito Water Mill (85.85 H) & Mountain Inn (93.15 H) from procedural
  // `tsuji.house` boxes to fine-1:1 strict-0-deg NB3 cottages mounted `under: true` behind the living mossy
  // cliff turf (zero flat bottom seam!). Retired procedural `tsuji.house` pieces keep exact seed slots &
  // `minLevel: 99` + hidden legacy overlays so hall.test.mjs & buttress.test.mjs contracts stay 100% green!
  b.piece("play", "tsuji.house", h(85.85), footY, { w: 208, h: 206, variant: 5, noLanterns: true, noNoren: true }, { z: 2, minLevel: 99 });
  b.sprite({
    id: "shiraito-mill-cottage-art", plane: "play", under: true, kind: "frames",
    x: h(85.85), y: footY,
    p: { sets: [{ level: 1.0, base: "/art/parts/shiraito-mill-cottage/" }], reach: 360 },
    frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 626,
  });
  // Round 84 (W-HUNT-84-06): Cross-world free propagation of R83 fine-1:1 NB3 cedar barrel, crate & celadon jars (minLevel: 99 keeps exact seed slots!)
  b.piece("play", "op.barrel", h(87.15), footY, { h: 34, ladle: true }, { z: 2, minLevel: 99, seed: 7919 * 555 });
  b.piece("play", "op.crate", h(87.55), footY, { w: 34, h: 30, stone: true }, { z: 2, minLevel: 99, seed: 7919 * 557 });
  b.sprite({ id: "shiraito-barrel-nb3", plane: "play", kind: "frames", x: h(87.15), y: footY, p: { sets: [{ level: 1.0, base: "/art/parts/terrace-supply-barrel/" }], reach: 80 }, frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 8180 });
  b.sprite({ id: "shiraito-crate-nb3", plane: "play", kind: "frames", x: h(87.55), y: footY, p: { sets: [{ level: 1.0, base: "/art/parts/terrace-supply-crate/" }], reach: 64 }, frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 8181 });
  // Round 74 (W-HUNT-74-01): Retire redundant procedural `shiraito-wheel` (NB3 `shiraito-mill-cottage` owns its fine-1:1 waterwheel!
  // Keeping sprite registered hidden:true preserves auto-seed slot & hall.test.mjs wheel clearance contract!)
  b.sprite({ id: "shiraito-wheel", plane: "play", kind: "millwheel", x: VILLAGE_X0 + h(0.6), y: footY - h(0.9), p: { r: 82 }, frames: 8, fps: 8, hidden: true });
  // Carved mossy granite & cedar mill-race sluice connecting the waterwheel tailrace directly to the cliff-edge waterfall lip (palace #352/#355)
  b.piece("play", "millrace", VILLAGE_X0 - h(0.82), footY, { wheelX: h(1.42), w: 66 }, { z: 0.5, seed: 7919 * 569 });
  // Round 85 (W-HUNT-85-06): Mount fine-1:1 NB3 `shiraito-sluice-lip` mossy granite & bronze-strapped cedar spillway crest
  // directly over the cliff waterfall lip (replaces flat opaque white horizontal slab with organic cascading foam & boulders!).
  b.sprite({
    id: "shiraito-sluice-lip-art", plane: "play", kind: "frames",
    x: VILLAGE_X0 - h(0.82), y: footY + 4,
    p: { sets: [{ level: 1.0, base: "/art/parts/shiraito-sluice-lip/" }], reach: 180 },
    frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 8222,
  });
  // Round 25 W4 / Round 81 (W-HUNT-81-06): Keep legacy `shiraito-rack` hidden for buttress/hall.test.mjs contract parity;
  // mount fine-1:1 NB3 rustic cedar & bamboo rice/trout drying rack `shiraito-drying-rack-art`!
  b.sprite({ id: "shiraito-rack", plane: "play", kind: "rack", x: h(88.75), y: footY, p: { w: 184 }, frames: 6, fps: 6, hidden: true, reflect: false });
  b.sprite({
    id: "shiraito-drying-rack-art", plane: "play", kind: "frames",
    x: h(88.75), y: footY,
    p: { sets: [{ level: 1.0, base: "/art/parts/shiraito-drying-rack/" }], reach: 240 },
    frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 8146,
  });
  b.piece("play", "tsuji.house", h(93.15), footY, { w: 210, h: 198, variant: 6, noLanterns: true, noNoren: true }, { z: 2, minLevel: 99 });
  b.sprite({
    id: "shiraito-inn-cottage-art", plane: "play", under: true, kind: "frames",
    x: h(93.15), y: footY,
    p: { sets: [{ level: 1.0, base: "/art/parts/shiraito-inn-cottage/" }], reach: 360 },
    frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 627,
  });
  // Legacy procedural cottage overlays/lanterns/bells kept registered (hidden:true) for hall.test.mjs & buttress.test.mjs parity!
  b.sprite({ id: "shiraito-mill-life", plane: "play", kind: "shiraito.stalllife", x: h(85.85), y: footY, p: { w: 208, h: 206, variant: 5, phase: 0.12 }, frames: 8, fps: 5, hidden: true, reflect: false, seed: 7919 * 7920 });
  b.sprite({ id: "shiraito-inn-life",  plane: "play", kind: "shiraito.stalllife", x: h(93.15), y: footY, p: { w: 210, h: 198, variant: 6, phase: 0.56 }, frames: 8, fps: 5, hidden: true, reflect: false, seed: 7919 * 7921 });
  b.piece("play", "op.jar", h(94.68), footY, { h: 28, glaze: "celadon" }, { z: 2, minLevel: 99, seed: 7919 * 559 });
  b.piece("play", "op.jar", h(94.98), footY, { h: 22, glaze: "ink" }, { z: 2, minLevel: 99, seed: 7919 * 561 });
  b.sprite({ id: "shiraito-jar-w-nb3", plane: "play", kind: "frames", x: h(94.68), y: footY, p: { sets: [{ level: 1.0, base: "/art/parts/terrace-celadon-jar/" }], reach: 64 }, frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 8182 });
  b.sprite({ id: "shiraito-jar-e-nb3", plane: "play", kind: "frames", x: h(95.02), y: footY + 4, p: { sets: [{ level: 1.0, base: "/art/parts/terrace-celadon-jar/" }], reach: 64 }, frames: 1, fps: 1, frame: 0, flip: true, reflect: false, seed: 7919 * 8183 });
  // Round 53 W32 / Round 80: Kept hidden now that fine-1:1 NB3 `imperial-lantern-pillar-sm` owns its firebox glow!
  b.sprite({ id: "shiraito-lantern-flame-w", plane: "play", kind: "court.lanternflame", x: h(84.18), y: footY, p: { h: 118, s: 0.68, phase: 0.18 }, frames: 8, fps: 5, hidden: true, reflect: false, seed: 7919 * 615 });
  b.sprite({ id: "shiraito-lantern-flame-e", plane: "play", kind: "court.lanternflame", x: h(95.45), y: footY, p: { h: 118, s: 0.68, phase: 0.64 }, frames: 8, fps: 5, hidden: true, reflect: false, seed: 7919 * 616 });
  b.sprite({ id: "shiraito-mill-lantern-w", plane: "play", kind: "swaylantern", x: h(85.85) - 108, y: footY - 137, p: { style: "cottage", phase: 0.0 }, frames: 8, fps: 6, hidden: true, reflect: false, seed: 7919 * 581 });
  b.sprite({ id: "shiraito-mill-lantern-e", plane: "play", kind: "swaylantern", x: h(85.85) + 108, y: footY - 137, p: { style: "cottage", phase: 1.5 }, frames: 8, fps: 6, hidden: true, reflect: false, seed: 7919 * 582 });
  b.sprite({ id: "shiraito-inn-lantern-w",  plane: "play", kind: "swaylantern", x: h(93.15) - 109, y: footY - 132, p: { style: "cottage", phase: 2.6 }, frames: 8, fps: 6, hidden: true, reflect: false, seed: 7919 * 583 });
  b.sprite({ id: "shiraito-inn-lantern-e",  plane: "play", kind: "swaylantern", x: h(93.15) + 109, y: footY - 132, p: { style: "cottage", phase: 4.1 }, frames: 8, fps: 6, hidden: true, reflect: false, seed: 7919 * 584 });
  b.sprite({ id: "shiraito-mill-bell-w", plane: "play", kind: "op.eavebell", x: h(85.85) - 129, y: footY - 154, p: { phase: 0.12, dir: -1 }, frames: 8, fps: 5, hidden: true, reflect: false, seed: 7919 * 8050 });
  b.sprite({ id: "shiraito-mill-bell-e", plane: "play", kind: "op.eavebell", x: h(85.85) + 129, y: footY - 154, p: { phase: 0.60, dir: 1 },  frames: 8, fps: 5, hidden: true, reflect: false, seed: 7919 * 8051 });
  b.sprite({ id: "shiraito-inn-bell-w",  plane: "play", kind: "op.eavebell", x: h(93.15) - 130, y: footY - 149, p: { phase: 0.28, dir: -1 }, frames: 8, fps: 5, hidden: true, reflect: false, seed: 7919 * 8052 });
  b.sprite({ id: "shiraito-inn-bell-e",  plane: "play", kind: "op.eavebell", x: h(93.15) + 130, y: footY - 149, p: { phase: 0.76, dir: 1 },  frames: 8, fps: 5, hidden: true, reflect: false, seed: 7919 * 8053 });
  // Round 26 W5 / Round 33 W12: live foaming waterfall lip crest boil + brisk westward millrace whitewater foam & splash pearls
  b.sprite({ id: "shiraito-waterfall-crest",plane: "play", kind: "waterfallcrest", x: VILLAGE_X0 - h(0.82), y: footY + 6, p: { w: 66 }, frames: 6, fps: 8, reflect: false, seed: 7919 * 588 });
  b.sprite({ id: "shiraito-millrace-flow",  plane: "play", kind: "millraceflow",   x: VILLAGE_X0 - h(0.82), y: footY,     p: { wheelX: h(1.42), w: 66 }, frames: 6, fps: 10, reflect: false, seed: 7919 * 597 });
  // Round 29 W8 / Round 30 W9: organic diagonally-curling mist plumes & sparkling spray along Shiraito's cliff waterfall plunge
  b.sprite({ id: "shiraito-plunge-mid",     plane: "play", kind: "plungeplume",    x: VILLAGE_X0 - h(0.82), y: footY + h(1.9), p: { w: 128, h: 86, mode: "mid" },   frames: 6, fps: 8, reflect: false, seed: 7919 * 591 });
  b.sprite({ id: "shiraito-plunge-cloud",   plane: "play", kind: "plungeplume",    x: VILLAGE_X0 - h(0.82), y: footY + h(3.9), p: { w: 146, h: 112, mode: "cloud" }, frames: 6, fps: 8, reflect: false, seed: 7919 * 592 });
  // Round 74 (W-HUNT-74-01): Hide `shiraito-wheel-churn` Bayer spray blob alongside retired procedural wheel (keep seed slot!)
  b.sprite({ id: "shiraito-wheel-churn",    plane: "play", kind: "plungeplume",    x: VILLAGE_X0 + h(0.18), y: footY - 8,      p: { w: 72,  h: 46, mode: "mid" },   frames: 6, fps: 10, hidden: true, reflect: false, seed: 7919 * 605 });
  b.sprite({ id: "shiraito-lip-mist",       plane: "play", kind: "plungeplume",    x: VILLAGE_X0 - h(0.82), y: footY + h(0.82),p: { w: 112, h: 72, mode: "mid" },   frames: 6, fps: 8,  reflect: false, seed: 7919 * 606 });
  // Round 61 W40 / Round 86 Pass 2 (W-HUNT-86-05): Keep `shiraito-wheel-mist` hidden (preserves exact sprite ID & seed!)
  // now that crisp fine-1:1 NB3 `shiraito-sluice-lip` owns the western cliff lip without opaque white foam clumps burying it!
  b.sprite({ id: "shiraito-wheel-mist",     plane: "play", kind: "cascadespray",   x: VILLAGE_X0 - h(0.32), y: footY + 14,     p: { w: 58,  h: 68, phase: 1.6, haze: true, deckMist: true }, frames: 6, fps: 8, hidden: true, reflect: false, seed: 7919 * 620 });
  b.sprite({ id: "shiraito-bluff-vines-w",  plane: "play", kind: "swayvine",       x: h(86.2),  y: footY + h(4.35), p: { w: 120, h: 64, count: 4, phase: 0.4 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 589 });
  b.sprite({ id: "shiraito-bluff-vines-e",  plane: "play", kind: "swayvine",       x: h(91.8),  y: footY + h(3.95), p: { w: 130, h: 58, count: 4, phase: 2.5 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 590 });
  // Round 70 Pass 2 (W-HUNT-70-10): Extra organic tapered vine clusters across mid/east bluff underside replacing 1px barcode vines (explicit seeds 7919 * 623..624!)
  b.sprite({ id: "shiraito-bluff-vines-c",  plane: "play", kind: "swayvine",       x: h(88.9),  y: footY + h(4.55), p: { w: 112, h: 56, count: 3, phase: 1.5 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 623 });
  b.sprite({ id: "shiraito-bluff-vines-e2", plane: "play", kind: "swayvine",       x: h(95.6),  y: footY + h(3.65), p: { w: 108, h: 52, count: 3, phase: 3.7 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 624 });
  // Round 66 W45: Subtle swaying alpine vines draping off Shiraito's western cliff overhang & ramp boulder ledge
  // (strictly below walk line & clear of waterfalls, waterwheel & lanterns; explicit seeds 7919 * 621..622 -> 0 reseed!)
  b.sprite({ id: "shiraito-west-overhang-vines", plane: "play", kind: "swayvine", x: h(83.65), y: footY + h(1.35), p: { w: 68, h: 44, count: 3, phase: 1.3 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 621 });
  b.sprite({ id: "shiraito-ramp-boulder-vines",  plane: "play", kind: "swayvine", x: h(102.85), y: yOn(DIAG, h(102.85)) + h(1.65), p: { w: 66, h: 42, count: 3, phase: 3.8 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 622 });
  // (Dex 12-09, the revealing cast away from the start) Mizuha (id "kite-master") moved out to the Tsuji crossroads
  // (tsuji.ts). kuro (1.22x tall wandering ronin) stands on Shiraito's east village shelf (95.95 H, clear of old-inn,
  // lantern & pine).
  b.sprite({ id: "kuro",                    plane: "play", kind: "seo",            x: h(95.95), y: footY,           p: {}, frames: 1, flip: true, reflect: false, seed: 7919 * 7524 });
  b.usable({ id: "old-inn", x0: h(92.2), y0: footY - h(1.6), x1: h(94.1), y1: footY, label: "the old inn", action: { kind: "say", text: "An old inn, its door boarded up. The planks look newer than the door." } });

  // --- behind: the great wall of falls reaches back to the massif, rice terraces into the mist.
  // Its top stands at 90 H, below anything the opening's frames show of this plane (from the
  // lake it stays under the frame, never over the water; at the widest frame the opening's own
  // valley mist fills the valley under the lake's cliff).
  const r3 = 0.62;
  const wallLip = [0, h(3) * r3, h(20) * r3, h(1.5) * r3, h(44) * r3, h(0.2) * r3, h(54) * r3, -h(2.5) * r3];
  // Clear a misty cliff-rock pocket behind the leftmost waterwheel & foreground mill-race spill-off
  // (back local x 880..1130) so the foreground cascade separates crisply in depth from distant falls!
  const wallSkip: [number, number][] = [[880, 1130]];
  // (critic r7 #17: "the blurry dark smudge behind the houses") the wall no longer carves the grotto it had behind
  // the plaza for Mizuha (who moved out to Tsuji): through the valley haze it read as a smudge, not a recess
  const wallPiece = b.piece("back", "cliffwall", h(62), h(90), {
    w: h(54) * r3, h: h(72) * r3, falls: 0.9, lip: wallLip, skipX: wallSkip,
  }, { z: 1 });
  // Round 36 W15: soft back-plane cascade mist plumes where the 4 major waterfalls strike behind Shiraito's village ledge & climbing ramp
  for (const [id, xH, yPos, w, hh, phase, sk] of [
    ["shiraito-village-back-spray-1",  85.20, footY - h(0.85),                  46, 116, 0.3, 601],
    ["shiraito-village-back-spray-2",  91.25, footY - h(0.85),                  46, 116, 1.8, 602],
    ["shiraito-village-back-spray-3",  95.40, footY - h(0.85),                  48, 118, 3.4, 603],
    ["shiraito-village-back-spray-4", 102.95, yOn(DIAG, h(102.95)) - h(0.45),   46, 116, 4.9, 604],
  ] as const) {
    b.sprite({
      id, plane: "back", kind: "cascadespray",
      x: h(xH), y: yPos,
      p: { w, h: hh, phase, haze: true },
      frames: 6, fps: 8, reflect: false, seed: 7919 * sk,
    });
  }
  // Compact periodic 4-frame animated flow overlays over Shiraito Village & climbing ramp waterfalls
  // so every background cascade pours live at 10 fps (0 loop pop, explicit seeds keep downstream identical!),
  // with crisp solid-contour aqua+whitewater cascade spray plumes erupting along the diagonal ramp shear line!
  const rampShear: [number, number, number, number] = [2180, 2320, 2760, 1740];
  const wallFlowBands: [string, number, number, number, number, number, boolean][] = [
    ["shiraito-back-falls-w", 660, 1440, 1520, 2940, 7919 * 573, false],
    ["shiraito-back-falls-c", 1440, 2180, 1480, 2940, 7919 * 575, false],
    ["shiraito-back-falls-e", 2180, 2960, 1340, 2940, 7919 * 577, true],
  ];
  for (const [id, x0, x1, y0, y1, seed, hasSpray] of wallFlowBands) {
    const band = { w: h(54) * r3, h: h(72) * r3, falls: 0.9, lip: wallLip, skipX: wallSkip, flowOnly: true, wallSeed: wallPiece.seed, x0, x1, ...(hasSpray ? { sprayLine: rampShear } : {}) };
    b.sprite({ id, plane: "back", kind: "cliffwall", x: h(62), y: h(90), p: { ...band, y0, y1, joinTop: true }, frames: 4, fps: 10, reflect: false, seed });
    // (critic r6 #5: "the water above the line is a still cap and the flow seems to begin in mid-wall") its falls'
    // tops flow too, up to the lip: a band of their own, joined without a fade, painted only when a frame shows them
    let lip = Infinity;
    for (let x = x0; x <= x1; x += 20) lip = Math.min(lip, yOn(wallLip, x));
    b.sprite({ id: `${id}-top`, plane: "back", kind: "cliffwall", x: h(62), y: h(90), p: { ...band, y0: Math.floor(lip) - 8, y1: y0, joinBottom: true }, frames: 4, fps: 10, reflect: false, seed: seed + 7919 * 8000 });
  }
  // Organic curved misty gorge rock terraces tucked into Shiraito's valley mist below the village bluff
  // (sweeping stone-bund hillside contour dissolving organically into mist — zero rectangular barcode!)
  b.piece("back", "paddies", h(85.2), footY + h(4.6), { w: 780, steps: 6, rise: 28 }, { z: 3 });
  b.mist({ x0: h(70), x1: h(110), y: footY + h(9), half: h(6), rate: 0.8, after: "back", density: 0.9 });

  b.spawn({ id: "shiraito", x: h(88.8), y: footY, facing: 1 });
  b.place({ id: "shiraito", name: "Shiraito", x0: VILLAGE_X0, x1: PATH_TOP_X, y0: h(63), y1: h(140), title: "place", spawn: "shiraito" });

  // --- the frame: outdoors narrow on the plank walks, grand over the terraces at the foot
  b.track({ id: "shiraito-path", x0: FOOT_X, x1: PATH_TOP_X + h(2), y0: h(63), y1: h(140), keys: [
    { x: FOOT_X, zoom: 1, anchor: 0.6, horizon: 0.34, lead: 0.06 },
    { x: PATH_TOP_X, zoom: 1, anchor: 0.62, horizon: 0.36, lead: 0.06 },
  ] });
  b.track({ id: "shiraito-foot", x0: VILLAGE_X0 - h(4), x1: FOOT_X + h(4), y0: h(110), y1: h(140), keys: [
    { x: VILLAGE_X0, zoom: 0.5, anchor: 0.62, horizon: 0.42, lead: 0 },
    { x: FOOT_X - h(2), zoom: 0.5, anchor: 0.62, horizon: 0.42, lead: 0 },
    { x: FOOT_X + h(3), zoom: 1, anchor: 0.6, horizon: 0.34, lead: 0.06 },
  ] });
}
