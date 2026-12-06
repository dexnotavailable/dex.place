// Kagami's rock (art: the Kagami art loop, painter p2 from round 3): the plateau rock the lake
// lies on (the Western Pass, the west shore, the east lip), the far headland past the lake's west
// end, the fallen blocks where the lake ends against the east lip, and the spring that drains it.
// (The lake's near shore is in kagami-land.ts; the islets are in kagami-islets.ts.)

import { h } from "../../config.ts";
import type { WorldBuilder } from "../build.ts";
import { LAKE_Y } from "./common.ts";
import { bg } from "./kagami-place.ts";
import { PLANES, type Water, type WaterHold } from "../types.ts";

/** Where the lake runs out against the east lip, the fallen blocks heaped in its shallows (front plane). */
export const SCREE = { x: h(109.25), w: 140, deep: 128, h: 30 };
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
  const top = [
    h(0), h(59.2), h(5), h(59.0), h(9), h(58.6), h(14), h(58.5), h(19), h(59.0), h(25), h(59.9),
    h(31), h(60.9), h(36), h(61.6), h(40), h(62.1), h(43.6), h(62.25),
    // the shore shelves under the water, the plateau's rim just below the lake, the east lip
    h(45), h(62.75), h(48), h(62.85), h(104), h(62.85), h(107.4), h(62.7), h(109.2), h(62.4),
  ];
  // the massif's east face steps down into Shiraito's gorge in rugged karst ledges (no straight diagonal cut)
  const bottom = [
    h(110.8), h(63.6), h(110.2), h(66.2), h(108.6), h(68.4), h(109.0), h(71.4), h(106.2), h(74.8), h(103.5), h(78.5),
    h(97), h(92), h(90.4), h(106), h(83), h(120),
    h(76), h(134), h(72.4), h(160), h(70.4), h(190), h(8), h(190), h(12), h(150), h(8), h(110), h(4), h(80), h(0), h(66),
  ];
  b.piece("play", "op.rock", 0, 0, { top, bottom, cap: "grass", capH: 12, rough: 22, teeth: 0.5, veg: 0.72, shade: 0.22, fadeY: h(70.5), fadeH: h(8), water: h(62.6) - h(0), joinL: h(1), giant: h(13), forest: [h(3.2), h(7.5)] }, { z: 0 });
  // the west shore where the jetty leaves it (play-west): limestone steps going down from the
  // walk line to the water, mud and pebbles, sunk stones, a fallen trunk (in front of the rock;
  // the walk line itself is the rock's and stays exact)
  const wl = (x: number, y: number): number[] => [x - h(39), LAKE_Y - y];
  b.piece("play", "op.shore", h(39), LAKE_Y, { w: h(8.2), end: h(6.9), walk: [...wl(h(31), h(60.9)), ...wl(h(36), h(61.6)), ...wl(h(40), h(62.1)), ...wl(h(44.1), h(62.25)), ...wl(h(46), h(62.6))] }, { z: 1, seed: 7919 * 3010 });
  // past the water's west end, the far shore (P3): the massif's wooded foot shelving into the lake
  bg(b, "back", 1300, "op.headland", { w: 1100, h: 300 }, LAKE_Y, 1, 7919 * 3011);
  // where the lake runs out against the east lip (front plane, in front of the near water): fallen
  // blocks heaped in the shallows, spreading toward the camera, so the water's end never shows
  // as a ruled edge in front of the rock (pullback, jetty-6s, play-catch, play-east); P5's east
  // corner takes over below it
  // (round 5: the chain runs further toward the camera, so the cliff face under the lake's end never
  // shows as a pale wedge with a ruled side below the blocks)
  b.piece("front", "op.scree", SCREE.x, LAKE_Y, { w: SCREE.w, deep: SCREE.deep, h: SCREE.h }, { z: 0, seed: 7919 * 3020 });
  // (round 5, the critic's "teal triangle", fourth round) the east lip behind the jetty's end: a
  // stack of chunks standing in the lake where it runs out against Shiraito's wall, the wall's
  // first veil pouring down a gully in it into the falls' pool at its foot (behind the station,
  // the great pine and the road's rock), so the lake's end never shows as a flat polygon with a
  // ruled diagonal against the wall's foot
  b.piece("play", "op.pool", h(107.2), LAKE_Y, { w: h(3.35), h: 186 }, { z: -1, seed: 7919 * 3022 });
  // (round 6, the critic's P3, catch's right edge, fourth round) at the foot of Shiraito's wall where
  // it meets the lake (back plane, in front of the wall's west end and behind its falls' spray): a
  // stack of chunks standing in the water, tall against the wall and stepping down to the west, so
  // the wall's end is no column with a ruled base and the lake's end no smooth diagonal there
  bg(b, "back", 6418, "op.heap", {
    w: 180,
    plan: [
      [0.6, 1.08, 84, 0.3], [0.28, 0.64, 54, 0.4], [-0.02, 0.32, 40, 0.36],
      [0.66, 0.97, 44, 0.78], [0.4, 0.7, 30, 0.86], [0.14, 0.44, 21, 0.9], [-0.1, 0.17, 13, 0.84],
      [-0.3, -0.16, 7, 0.9],
    ],
    haze: 0.32,
  }, LAKE_Y, 2.5, 7919 * 3024);
  // Kagami's spring: the lake drains through the karst and bursts from the cliff below it
  b.piece("play", "op.spring", h(97), h(65.4), { mw: 80, mh: 50, w: 44, drop: h(11) }, { z: 1, reflect: false });
  // its flow (12 fps over four frames)
  b.sprite({ id: "kagami-spring-flow", plane: "play", kind: "op.spring", x: h(97), y: h(65.4), p: { mw: 80, mh: 50, w: 44, drop: h(11), fallOnly: true }, frames: 4, fps: 12, reflect: false });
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
    fadeY: h(34) * r3, fadeH: h(10) * r3,
  }, { z: 1, reflect: false, seed: 7919 * 3028 });
  // stepped mossy shoreline boulders & white water-lip foam right at Kagami's east shore (front plane)
  // so the lake laps naturally into stepping limestone rocks; sized below road level so Zhusha stays
  // 100% visible walking onto Gate Road, with gate-shoulder-0 wrapping its east edge cleanly
  b.sprite({
    id: "kagami-east-cove-rocks", plane: "front", kind: "frames",
    x: h(108.55), y: LAKE_Y + h(0.68),
    p: { sets: [{ level: 1.0, base: "/tesu/art/cove-rocks/" }], reach: 450 },
    frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 3029,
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
const BUTTRESS_LEVEL = 0.11;
/** The parts' anchors (manifest.json ay, art px): the base row the anchor stands on. */
const BUTTRESS_AY: Record<string, number> = {
  "kagami-buttress-a": 159.08, "kagami-buttress-b": 126.1, "kagami-buttress-c": 104.76,
  "kagami-buttress-d": 166.84, "kagami-buttress-e": 155.2, "kagami-buttress-f": 96.96, "kagami-buttress-g": 101.76,
};

function kagamiButtresses(b: WorldBuilder): void {
  const part = (id: string, art: string, x: number, topBelow: number, o: { fade?: number; foot: [number, number] }, seed: number): void => {
    b.sprite({
      id, plane: "play", kind: "frames",
      // the part's top `topBelow` px under the waterline (its anchor sits ay art px below its top)
      x, y: LAKE_Y + topBelow + BUTTRESS_AY[art]! / BUTTRESS_LEVEL,
      p: { sets: [{ level: BUTTRESS_LEVEL, base: `/tesu/art/${art}/` }], reach: 900 },
      frames: 1, fps: 1, frame: 0, reflect: false, fade: o.fade, solid: true, fadeFoot: o.foot, seed,
    });
  };
  // The tops sit 20..40 px above the cliff's moss line under the lake's lip (about 103 px under the
  // waterline at the widest frame, where the near water ends about 95 px under it), staggered, so the
  // near water hides every top edge and the rock reads as running on up under the lake.
  // depth 2 (behind, hazed a little): a twin-fluted pillar pair under the west shore, the low
  // three-lobed ledge west of mid-lake, the leaning spire mid-lake, the cleft massif west of the
  // spring (126 art px wide so it stays clear of the fall), the low ledge under the east lip
  part("kagami-buttress-w", "kagami-buttress-d", h(45), 72, { fade: 0.18, foot: [0.42, 0.8] }, 7919 * 3030);
  part("kagami-buttress-west", "kagami-buttress-f", h(66.5), 80, { fade: 0.18, foot: [0.4, 0.78] }, 7919 * 3031);
  part("kagami-buttress-mid", "kagami-buttress-e", h(78), 66, { fade: 0.18, foot: [0.44, 0.81] }, 7919 * 3032);
  part("kagami-buttress-east", "kagami-buttress-g", h(90), 76, { fade: 0.18, foot: [0.46, 0.82] }, 7919 * 3033);
  part("kagami-buttress-lip", "kagami-buttress-c", h(103.6), 82, { fade: 0.18, foot: [0.43, 0.79] }, 7919 * 3036);
  // depth 1 (nearest): the wide stepped massif shoulder, the pillar pair over the ledge
  part("kagami-buttress-shoulder", "kagami-buttress-a", h(56), 70, { foot: [0.34, 0.78] }, 7919 * 3034);
  part("kagami-buttress-ledge", "kagami-buttress-b", h(84.5), 78, { foot: [0.37, 0.77] }, 7919 * 3035);
}
