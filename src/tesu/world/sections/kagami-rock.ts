// Kagami's rock (art: the Kagami art loop, painter p2 from round 3): the plateau rock the lake
// lies on (the Western Pass, the west shore, the east lip), the far headland past the lake's west
// end, the fallen blocks where the lake ends against the east lip, and the spring that drains it.
// (The lake's near shore is in kagami-land.ts; the islets are in kagami-islets.ts.)

import { h } from "../../config.ts";
import type { WorldBuilder } from "../build.ts";
import { LAKE_Y, yOn } from "./common.ts";
import { bg } from "./kagami-place.ts";
import { PLANES, type Water, type WaterHold } from "../types.ts";

/** Where the lake runs out against the east lip, the fallen blocks heaped in its shallows (front plane, kept strictly west of dry sloping Gate Road kerb!). */
export const SCREE = { x: h(108.05), w: 92, deep: 128, h: 28 };
/** The P5 limestone at the lake's east end (kagami-land.ts NEAR_MASSES, the low block at 9186): near art px of its west side. */
const EAST_P5_WEST = h(38) * PLANES.near.rate + 9186;

/**
 * (round 7, the water lane; Dex: "the sudden water cutoff between the wood part at the start and the
 * path") The land holding the lake's east end in front of the play plane, so the near water runs on
 * under it and never ends in a ruled line of its own: from the play waterline down to the P5
 * limestone's top, inside the scree's talus (front plane, the jetty's last piles standing in the
 * shallows before it); below that, inside the P5 limestone's low block (its west side lapped by the
 * lake). Visual only: the lake's extent, its void and every walk are untouched.
 */
export const LAKE_HOLD: WaterHold[] = [
  { rate: 1, x: SCREE.x + SCREE.w * 0.8, top: 0, shelf: 150 },
  { rate: PLANES.near.rate, x: (EAST_P5_WEST + 14) / PLANES.near.rate, top: 40 / PLANES.near.rate, shelf: 34 },
];
/** (round 7) The shore's look where the land holds the lake (Water.shore). */
export const LAKE_SHORE: Water["shore"] = [1, 1, 0.45, 0];

/** The plateau rock and its spring (seed block 1). */
export function kagamiRock(b: WorldBuilder): void {
  // --- the ground: the pass, the west shore, the plateau the lake lies on, the east lip
  // (art: env-opening). The lake rests on the plateau: under its surface the rock's top sits
  // just below the waterline, so the wide frames show the plateau's cliff below the near shore
  // (never a cross-section of water). The east face drops into Shiraito's valley mist.
  // (The top's points from h(0) to h(43.6) are the walk line of kagami.ts: keep them exact.)
  // Round 70 (W-HUNT-70-03 #1): Extend plateau rock west to h(-10) so walking toward 2.2 H never exposes a white void triangle!
  const top = [
    h(-10), h(59.4), h(-4), h(59.3),
    h(0), h(59.2), h(5), h(59.0), h(9), h(58.6), h(14), h(58.5), h(19), h(59.0), h(25), h(59.9),
    h(31), h(60.9), h(36), h(61.6), h(40), h(62.1), h(43.6), h(62.25),
    // the shore shelves under the water, the plateau's rim just below the lake, the east lip
    h(45), h(62.75), h(48), h(62.85), h(104), h(62.85), h(107.4), h(62.7), h(109.2), h(62.4),
  ];
  // the massif's east face steps down into Shiraito's gorge in rugged karst ledges (extends cleanly
  // across Gate Road Span 1's left pier so op.arch's rectangular foot never peeks through mist in r2_01)
  const bottom = [
    h(110.8), h(63.6), h(110.3), h(66.4), h(109.8), h(69.2), h(110.3), h(72.0), h(110.1), h(75.6), h(108.4), h(78.2), h(105.2), h(81.0),
    h(97), h(92), h(90.4), h(106), h(83), h(120),
    h(76), h(134), h(72.4), h(160), h(70.4), h(190), h(-10), h(190), h(-10), h(150), h(-10), h(110), h(-10), h(80), h(-10), h(68),
  ];
  // Round 81/82/84 (W-HUNT-84-01): Align plateau op.rock valley-mist fadeY/fadeH (65.8 H / 4.8 H) ABOVE
  // the 7 karst buttresses' white mist feet so zero straight dark shadow edge peeks beneath rightmost buttress at 0.25x!
  b.piece("play", "op.rock", 0, 0, { top, bottom, cap: "grass", capH: 12, rough: 22, teeth: 0.5, veg: 0.72, shade: 0.22, fadeY: h(65.8), fadeH: h(4.8), water: h(62.6) - h(0), joinL: h(1), joinR: h(0.8), giant: h(13), forest: [h(3.2), h(7.5)] }, { z: 0 });
  // the west shore where the jetty leaves it (play-west): limestone steps going down from the
  // walk line to the water, mud and pebbles, sunk stones, a fallen trunk (in front of the rock;
  // the walk line itself is the rock's and stays exact)
  const wl = (x: number, y: number): number[] => [x - h(39), LAKE_Y - y];
  b.piece("play", "op.shore", h(39), LAKE_Y, { w: h(8.2), end: h(6.9), noBush: true, noFrontRocks: true, noLedge: true, walk: [...wl(h(31), h(60.9)), ...wl(h(36), h(61.6)), ...wl(h(40), h(62.1)), ...wl(h(44.1), h(62.25)), ...wl(h(46), h(62.6))] }, { z: 1, seed: 7919 * 3010 });
  // Round 80 (W-HUNT-80-04): Replace procedural 3-shade flat-green op.shore blob bush at West Shore spawn with fine-1:1 NB3 coastal pine-and-fern thicket!
  b.sprite({
    id: "west-shore-thicket-art", plane: "play", kind: "frames",
    x: h(40.15), y: h(62.12),
    p: { sets: [{ level: 1.0, base: "/art/parts/west-shore-thicket/" }], reach: 260 },
    frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 3048,
  });
  // Round 82 (W-HUNT-82-02): Replace boxy procedural op.shore water boulders & 4x4 white Bayer dots beneath
  // West Shore thicket with fine-1:1 NB3 mossy cool-slate Guilin water rocks (reflect: true -> live mirror reflection!).
  b.sprite({
    id: "west-shore-water-rocks-art", plane: "play", kind: "frames",
    x: h(40.70), y: LAKE_Y + 6,
    p: { sets: [{ level: 1.0, base: "/art/parts/west-shore-water-rocks/" }], reach: 380 },
    frames: 1, fps: 1, frame: 0, reflect: true, seed: 7919 * 3049,
  });
  // Round 84 (W-HUNT-84-03): Mount crisp fine-1:1 NB3 stepping limestone edge rocks bridging West Shore bank
  // down into the lake beneath the jetty's first piles (retires residual op.shore dark cubes & flat pale ramp!).
  b.sprite({
    id: "west-shore-edge-rocks-art", plane: "play", kind: "frames",
    x: h(43.25), y: LAKE_Y + 6,
    p: { sets: [{ level: 1.0, base: "/art/parts/west-shore-edge-rocks/" }], reach: 320 },
    frames: 1, fps: 1, frame: 0, reflect: true, seed: 7919 * 3082,
  });
  // Round 70 (W-HUNT-70-02 #1): Replace 900px procedural broccoli `op.headland` with 1:1 NB3 `wpass-forested-headland`
  // (natural tapering wooded ridge on both sides, 0 90-deg left cut, crisp live lake reflection!)
  const r3W = PLANES.back.rate;
  b.sprite({
    id: "wpass-forested-headland-art", plane: "back", kind: "frames",
    x: 1780 / r3W, y: LAKE_Y + 1 / r3W,
    p: { sets: [{ level: 1.0, base: "/art/parts/wpass-forested-headland/" }], reach: 860 },
    frames: 1, fps: 1, frame: 0, reflect: true, seed: 7919 * 3011,
  });
  // Round 46 W25: Delicate translucent sky-jade waterline meniscus & capillary trough hugging Western Pass's
  // far-west wooded headland shelf (back plane, 0 chalk-white blobs, explicit seeds -> 0 downstream reseed!)
  b.sprite({ id: "wpass-headland-wet-w", plane: "back", kind: "lagoonwetbase", x: 1640 / r3W, y: LAKE_Y + 1 / r3W, p: { w: 220, kind: "stilt", phase: 0.4 }, frames: 8, fps: 5, reflect: false, seed: 7919 * 3040 });
  b.sprite({ id: "wpass-headland-wet-e", plane: "back", kind: "lagoonwetbase", x: 2120 / r3W, y: LAKE_Y + 1 / r3W, p: { w: 220, kind: "stilt", phase: 2.3 }, frames: 8, fps: 5, reflect: false, seed: 7919 * 3041 });
  // Round 46 W25: Chiseled mossy karst cliff corbels (`cliffcorbel`, 0 P.ink, 0 waterline cyan) & swaying
  // alpine cliff vines enriching Western Pass's cliff face (24..39 H, strictly below walk ridge -> 0 boot clip!)
  b.sprite({ id: "wpass-cliff-corbel-w", plane: "play", kind: "cliffcorbel", x: h(25.2), y: h(61.85), p: { w: 138, h: 42 }, frames: 1, fps: 1, reflect: false, seed: 7919 * 3042 });
  b.sprite({ id: "wpass-cliff-corbel-m", plane: "play", kind: "cliffcorbel", x: h(31.6), y: h(62.85), p: { w: 146, h: 44 }, frames: 1, fps: 1, reflect: false, seed: 7919 * 3043 });
  b.sprite({ id: "wpass-cliff-corbel-e", plane: "play", kind: "cliffcorbel", x: h(37.4), y: h(63.45), p: { w: 132, h: 40 }, frames: 1, fps: 1, reflect: false, seed: 7919 * 3044 });
  b.sprite({ id: "wpass-cliff-vines-w",  plane: "play", kind: "swayvine",    x: h(24.6), y: h(61.55), p: { w: 78, h: 46, count: 3, phase: 0.6 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 3045 });
  b.sprite({ id: "wpass-cliff-vines-m",  plane: "play", kind: "swayvine",    x: h(31.2), y: h(62.55), p: { w: 84, h: 48, count: 4, phase: 2.2 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 3046 });
  b.sprite({ id: "wpass-cliff-vines-e",  plane: "play", kind: "swayvine",    x: h(37.0), y: h(63.15), p: { w: 74, h: 42, count: 3, phase: 4.0 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 3047 });
  // Round 67 W46: Natural swaying alpine vines clinging to Western Pass's rocky cliff brow below the meadow lip (14..32 H, strictly below walk surface -> 0px walk/grass obstruction; explicit seeds 7919 * 3060..3061!)
  b.sprite({ id: "wpass-brow-vines-w",   plane: "play", kind: "swayvine",    x: h(16.8), y: yOn(top, h(16.8)) + h(1.75), p: { w: 76, h: 46, count: 3, phase: 1.2 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 3060 });
  b.sprite({ id: "wpass-brow-vines-e",   plane: "play", kind: "swayvine",    x: h(21.4), y: yOn(top, h(21.4)) + h(1.85), p: { w: 80, h: 48, count: 3, phase: 3.5 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 3061 });
  // Round 57 W36: Living Western Pass alpine meadow grass & delicate mountain wildflowers (7 organic
  // staggered tufts across 4..38 H, plane: "play", under: true so roots tuck seamlessly behind op.rock's
  // emerald-sage turf cap while Zhusha's boots always step cleanly in front; explicit seeds 7919 * 3050..3056!)
  const wpassMeadows: [number, number, number, number, number, number][] = [
    [5.4,  70, 18, 18, 2, 0.0],
    [10.6, 86, 21, 22, 3, 0.9],
    [15.6, 80, 20, 20, 2, 1.8],
    [20.8, 90, 21, 23, 3, 2.7],
    [26.2, 84, 19, 21, 2, 3.6],
    [31.8, 78, 19, 19, 2, 4.5],
    [36.8, 68, 17, 17, 1, 5.4],
  ];
  wpassMeadows.forEach(([xH, w, hh, blades, flowers, phase], i) => {
    const mx = h(xH);
    const my = yOn(top, mx);
    const slope = (yOn(top, mx + 24) - yOn(top, mx - 24)) / 48;
    b.sprite({
      id: `wpass-meadow-${i}`, plane: "play", under: true, kind: "alpinegrass",
      x: mx, y: my, p: { w, h: hh, blades, slope, flowers, phase },
      frames: 8, fps: 5, reflect: false, seed: 7919 * (3050 + i),
    });
  });
  // Round 58 W37: Carry swaying alpine meadow grass cleanly onto Kagami's west shore descent (38.6..42.4 H,
  // strictly clear of Kagami jetty at 44 H & op.shore step drop; explicit seeds 7919 * 3057..3058 -> 0 reseed!)
  const wpassShoreMeadows: [number, number, number, number, number, number][] = [
    [39.4, 72, 17, 18, 2, 1.4],
    [41.9, 64, 15, 16, 1, 3.9],
  ];
  wpassShoreMeadows.forEach(([xH, w, hh, blades, flowers, phase], i) => {
    const mx = h(xH);
    const my = yOn(top, mx);
    const slope = (yOn(top, mx + 24) - yOn(top, mx - 24)) / 48;
    b.sprite({
      id: `wpass-shore-meadow-${i}`, plane: "play", under: true, kind: "alpinegrass",
      x: mx, y: my, p: { w, h: hh, blades, slope, flowers, phase },
      frames: 8, fps: 5, reflect: false, seed: 7919 * (3057 + i),
    });
  });
  // Round 70/72 (Dex #1004 Bottom-Seam & Fine-Pixel Parity): `under: true` + `+14px` turf tuck seats
  // `wpass-hero-crag-pine` cleanly BEHIND op.rock's living emerald grass cap (0px flat scissor seam!)
  b.sprite({
    id: "wpass-hero-crag-pine", plane: "play", under: true, kind: "frames",
    x: h(14.3), y: yOn(top, h(14.3)) + 14,
    p: { sets: [{ level: 1.0, base: "/art/parts/wpass-hero-crag-pine/" }], reach: 420 },
    frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 3075,
  });
  // Round 70 (Dex #957 2.5D Layer Depth Doctrine): Delicate ankle-height foreground grass & wildflower blades
  // (`plane: "front"`, h <= 14px) brushing lightly across the very bottom of Zhusha's boots so she feels grounded in the meadow!
  const fgGrass: [number, number, number, number, number, number][] = [
    [11.4, 58, 13, 12, 2, 0.4],
    [16.8, 52, 12, 10, 1, 1.9],
    [24.4, 60, 14, 12, 2, 3.3],
    [34.2, 54, 13, 11, 1, 4.7],
    [40.8, 48, 12, 10, 1, 5.8],
  ];
  fgGrass.forEach(([xH, w, hh, blades, flowers, phase], i) => {
    const mx = h(xH);
    const my = yOn(top, mx) + 2;
    const slope = (yOn(top, mx + 24) - yOn(top, mx - 24)) / 48;
    b.sprite({
      id: `wpass-fg-grass-${i}`, plane: "front", kind: "alpinegrass",
      x: mx, y: my, p: { w, h: hh, blades, slope, flowers, phase },
      frames: 8, fps: 5, reflect: false, seed: 7919 * (3070 + i),
    });
  });
  // where the lake runs out against the east lip (front plane, in front of the near water): fallen
  // blocks heaped in the shallows, spreading toward the camera, so the water's end never shows
  // as a ruled edge in front of the rock (pullback, jetty-6s, play-catch, play-east); P5's east
  // corner takes over below it
  // (round 5: the chain runs further toward the camera, so the cliff face under the lake's end never
  // shows as a pale wedge with a ruled side below the blocks)
  b.piece("front", "op.scree", SCREE.x, LAKE_Y, { w: SCREE.w, deep: SCREE.deep, h: SCREE.h }, { z: 0, seed: 7919 * 3020 });
  // Round 80/85 (W-HUNT-85-01): Keep the mossy lower scree boulders active down to `minLevel: 0.35` (0.5x vista!)
  // so East Cove `01k` (`zoom=0.5`) masks `uHold[0]` organically instead of exposing a right-angled blue water rectangle!
  b.piece("front", "op.scree", SCREE.x + 6, LAKE_Y + 124, { w: 108, deep: 172, h: 32 }, { z: 0.1, minLevel: 0.35, seed: 7919 * 3082 });
  // (round 5 + Round 1, Dex bug_01; Round 68: trimmed to h(3.95) so pool water never peeks as a 2px white sliver on Gate Road's dry cliff face!)
  b.piece("play", "op.pool", h(107.0), LAKE_Y, { w: h(3.95), h: 196 }, { z: -1, seed: 7919 * 3022 });
  // (round 6 + Round 1 + Round 70 Pass 2 W-HUNT-70-04 #2) at the foot of Shiraito's wall where it meets the lake:
  // grounded mossy karst shoreline talus & wide foaming splash plumes covering the 110 H Cove Waterfall foot cleanly (zero grey rock arch punching through the waterfall!)
  bg(b, "back", 6418, "op.heap", {
    w: 248,
    plan: [
      [0.6, 1.02, 74, 0.3], [0.28, 0.64, 56, 0.4], [-0.02, 0.32, 42, 0.36],
      [0.66, 0.96, 44, 0.78], [0.4, 0.7, 32, 0.86], [0.14, 0.44, 22, 0.9], [-0.1, 0.17, 14, 0.84],
      [-0.3, -0.16, 8, 0.9], [0.92, 1.18, 18, 0.76], [1.10, 1.32, 12, 0.82],
    ],
    spray: [[0.84, 22, 46]],
    haze: 0.24,
  }, LAKE_Y, 2.5, 7919 * 3024);
  // Kagami's spring: the lake drains through the karst and bursts from the cliff below it
  b.piece("play", "op.spring", h(97), h(65.4), { mw: 80, mh: 50, w: 44, drop: h(11) }, { z: 1, reflect: false });
  // its flow (12 fps over four frames) + Round 85/86 (W-HUNT-86-01): mossy NB3 cascade lip rock + wider mist plume
  // so at 0.25x wide zoom (01g) the spring bursts organically out of mossy karst rock instead of a bare white drop!
  b.sprite({ id: "kagami-spring-flow", plane: "play", kind: "op.spring", x: h(97), y: h(65.4), p: { mw: 80, mh: 50, w: 44, drop: h(11), fallOnly: true }, frames: 4, fps: 12, reflect: false });
  b.sprite({ id: "kagami-spring-lip-rock", plane: "play", kind: "frames", x: h(97.0), y: h(65.58), p: { sets: [{ level: 1.0, base: "/art/parts/eastcove-cascade-lip/" }], reach: 220 }, frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 3086 });
  b.sprite({ id: "kagami-spring-crest-spray", plane: "play", kind: "cascadespray", x: h(97), y: h(65.9), p: { w: 94, h: 72, phase: 1.4, haze: false }, frames: 6, fps: 8, reflect: false, seed: 7919 * 3085 });
  kagamiButtresses(b);
  // recessed background karst flank bridging Kagami's east cliff into Shiraito's wall (back plane,
  // behind op.wall at z 2 and strictly below LAKE_Y so lake views and reflections stay untouched;
  // matches op.wall's rock grain and depth so op.wall has no vertical knife-cut on its left edge,
  // while its west side stays tucked behind Kagami's sloping cliff and liftcable)
  const r3 = PLANES.back.rate;
  b.piece("back", "op.rock", h(103), LAKE_Y, {
    top: [0, 8, h(4.5) * r3, 8, h(9.5) * r3, 6],
    bottom: [h(9.5) * r3, h(42) * r3, h(5) * r3, h(42) * r3, h(2.5) * r3, h(23) * r3, 0, h(13) * r3],
    cap: "bare", rough: 10, teeth: 0.2, col: 14, bed: 58, veg: 0.35, shade: 0.06, haze: 0.48,
    fadeY: h(14) * r3, fadeH: h(10) * r3,
  }, { z: 1, reflect: false, seed: 7919 * 3028 });
  // stepped mossy shoreline boulders & ferns right at Kagami's east shore (front plane, side-view
  // cool-slate matching op.rock; zero baked water or vertical edge cuts; stays below road level so
  // Zhusha stays 100% visible walking onto Gate Road)
  // Round 69 (W-HUNT-69-03 #1) + Round 78 (#1130 item 3) + Round 79 (W-HUNT-79-04B): Seat `kagami-east-cove-rocks`
  // cleanly at `y: LAKE_Y` (lifts green mossy turf shelves out of the water) strictly WEST over cove water (`107.85 H`, `under: true`)!
  b.sprite({
    id: "kagami-east-cove-rocks", plane: "play", under: true, kind: "frames",
    x: h(107.85), y: LAKE_Y,
    p: { sets: [{ level: 1.0, base: "/art/parts/rock-cove-east/" }], reach: 450 },
    frames: 1, fps: 1, frame: 0, reflect: true, seed: 7919 * 3029,
  });
  // Round 55 W34 + Round 78 (#1130 item 3): delicate translucent waterline meniscus strictly over east-cove water (0 dashes over dry Gate Road!)
  b.sprite({
    id: "kagami-east-cove-lap", plane: "front", kind: "sky.lapfoam",
    x: h(107.90), y: LAKE_Y + 1,
    p: { w: 72, amp: 2.0, cycle: 8 },
    frames: 8, fps: 5, reflect: false, seed: 7919 * 3048,
  });
  // Round 63 W42: delicate translucent waterline meniscus softly hugging Kagami's submerged west-shore limestone steps (0 chalk ovals, explicit seed 7919 * 3059 -> 0 reseed!)
  b.sprite({
    id: "kagami-west-shore-lap", plane: "front", kind: "sky.lapfoam",
    x: h(43.45), y: LAKE_Y + 1,
    p: { w: 108, amp: 1.9, cycle: 8 },
    frames: 8, fps: 5, reflect: false, seed: 7919 * 3059,
  });
  // (Round 1 + Round 2, Dex bug_01) terraced mossy waterfall boulders & hanging roots on the back plane
  // tucked neatly on the west flank of Shiraito's first cascade veil — frames the foaming waterfall
  // cascade behind the east pine and stone rope posts without overlapping the cascade's upper lip
  // Round 73 (W-HUNT-73-02d): Retire floating rock-pine-ledge sticker (clipped flat across green ferns at LAKE_Y behind east pine!)
  b.sprite({
    id: "kagami-pine-ledge", plane: "back", kind: "frames",
    x: h(110.22), y: LAKE_Y + 8 / r3,
    p: { sets: [{ level: 1.0, base: "/art/parts/rock-pine-ledge/" }], reach: 500 },
    frames: 1, fps: 1, frame: 0, hidden: true, reflect: true, seed: 7919 * 3037,
  });
}

/**
 * (loop r017, D01: "the flat grey cliff slab") Stacked karst buttresses standing out of the
 * plateau's cliff below the lake, so the wide frames read massifs at two depths instead of one
 * ruled slab. Rendered parts (public/tesu/art/kagami-buttress-*) on the play plane, drawn over the
 * plateau's plate and under the near water, so the lake, its near edge and its reflections can
 * never be covered (the near water is drawn after the play plane). Their tops sit at uneven depths
 * below the waterline, their x gaps vary, and each foot thickens into the valley's vapour in flat
 * steps (`solid` + `fadeFoot`, no ordered dither) at its own height. Depth 2 (drawn first, behind)
 * takes a quarter haze so the value steps read front to back. Kept clear of the spring's fall
 * (h(96)..h(98.5)). Each part's art is drawn at 0.11 of the play plane's density: the cliff is seen
 * only from the wide frames (about 0.12x), where that draws it about 1:1 (a touch magnified, plain
 * texel path); any coarser and the renderer's palette-keeping reduction beats into a dot moire,
 * any finer and a native-density part would be a speck.
 *
 * (loop r021, Dex steer #1 / D04: "stone and rock mismatch textures... pillars... clearly of different
 * material") One stone under Kagami: every placement has its own art and none is mirrored (no
 * outline repeats), all seven share the cliff's cool slate-limestone value (the four new parts d..g
 * are eroded, fluted karst with ragged tops; a..c were pulled down to the same material value
 * through the same `rock` palette lock), and each part's top is tucked up under the lake's near lip
 * so it grows out of the wall instead of standing in front of it as a slab with a ruled top (the
 * near water, drawn after the play plane, covers whatever reaches past the lip). The depth-2 parts
 * keep their quarter haze; the depth-1 parts stay unhazed and darkest; no two feet share a falloff.
 */
// Round 77 (W-HUNT-77-02): Fine-1:1 2x-res NB3 cool-slate karst buttresses at 0.25 level -> true 1:1 screen texels at 0.25x vista zoom!
const BUTTRESS_LEVEL = 0.25;
/** The parts' anchors (manifest.json ay, art px): the base row the anchor stands on (2x art px / 0.25 == identical world footprint). */
const BUTTRESS_AY: Record<string, number> = {
  "rock-buttress-a": 349.44, "rock-buttress-b": 341.76, "rock-buttress-c": 257.28,
  "rock-buttress-d": 320.64, "rock-buttress-e": 299.52, "rock-buttress-f": 186.24, "rock-buttress-g": 201.6,
};

function kagamiButtresses(b: WorldBuilder): void {
  const part = (id: string, art: string, x: number, topBelow: number, o: { fade?: number; foot: [number, number] }, seed: number): void => {
    b.sprite({
      id, plane: "play", kind: "frames",
      // the part's top `topBelow` px under the waterline (its anchor sits ay art px below its top)
      x, y: LAKE_Y + topBelow + BUTTRESS_AY[art]! / BUTTRESS_LEVEL,
      p: { sets: [{ level: BUTTRESS_LEVEL, base: `/art/parts/${art}/` }], reach: 900 },
      frames: 1, fps: 1, frame: 0, reflect: false, fade: o.fade, solid: false, fadeFoot: o.foot, seed,
    });
  };
  // The tops sit tucked up under the lake's near lip & rim, staggered so the lake and rim hide every
  // top edge and every buttress grows organically out of op.rock into the valley mist with zero flat bar.
  // depth 2 (behind, lightly hazed): organically staggered crowns & aligned valley-mist fadeFoot (Round 81 W-HUNT-81-02)
  part("kagami-buttress-w", "rock-buttress-d", h(45), 64, { fade: 0.16, foot: [0.50, 0.94] }, 7919 * 3030);
  part("kagami-buttress-west", "rock-buttress-f", h(66.5), 88, { fade: 0.16, foot: [0.48, 0.92] }, 7919 * 3031);
  part("kagami-buttress-mid", "rock-buttress-e", h(78), 58, { fade: 0.16, foot: [0.52, 0.95] }, 7919 * 3032);
  part("kagami-buttress-east", "rock-buttress-g", h(90), 82, { fade: 0.16, foot: [0.54, 0.94] }, 7919 * 3033);
  part("kagami-buttress-lip", "rock-buttress-c", h(103.6), 72, { fade: 0.14, foot: [0.42, 0.88] }, 7919 * 3036);
  // depth 1 (nearest): wide fluted massif shoulder, tall narrow angled spire (aligned valley-mist fadeFoot!)
  part("kagami-buttress-shoulder", "rock-buttress-a", h(56), 66, { foot: [0.46, 0.94] }, 7919 * 3034);
  part("kagami-buttress-ledge", "rock-buttress-b", h(84.5), 76, { foot: [0.48, 0.94] }, 7919 * 3035);
}
