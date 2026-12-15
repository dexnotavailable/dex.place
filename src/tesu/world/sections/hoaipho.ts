// Hoài Phố 懷浦 (GDK A.3; Lowlands, shore): a Hội An-inspired lantern harbour on a still
// limestone lagoon at the bottom of て, under the palace prow.
//
// The ways in and out, as the map's loop has them:
// - down from Shiraito's village: the mill race pours off the village's west lip into the gap
//   by the massif's face, and stepping off after it is a cloud drop onto the West Shore;
// - the Prow Leap: off the Prize Court's tip, a long fall into the splash pool at the harbour's
//   east end (cloud drops speed up, so it takes seconds);
// - the waterwheel lift at the West Shore, up the massif's face to Kagami beside the catch: it
//   opens from below (the first ride up opens it for good), and from above it says so;
// - the Silk Line's lower station at the east end: the ropeway up to Kumoji (sections/shanshui.ts).
//
// The harbour street runs along the near shore: the mossy carved-stone West Shore embankment,
// a weathered timber boardwalk (op.jetty) lined with native 1:1 pixel-art river stilt houses
// (Mai's lantern shophouse, the mirror-polisher's open timber pavilion), the iconic curved-roof
// covered bridge (Chùa Cầu), carved timber lantern standards with celadon lotus planters,
// moored bamboo-canopy river sampans, floating lotus pads, the carved 5-step stone splash pool,
// and the East Quay Silk Line terminal station.

import { h } from "../../config.ts";
import { jettyPlan, type JettyP } from "../../art/library/opening/jetty.ts";
import type { WorldBuilder } from "../build.ts";
import { PLANES, type PlaneId } from "../types.ts";
import { DECK_Y, JETTY_X1 } from "./common.ts";
import { seedAt, seedNow } from "./kagami-place.ts";

/** The street's level, the still water's surface, the pool's floor (world px). */
export const QUAY_Y = h(196);
export const HARBOUR_Y = h(197.2);
const POOL_Y = QUAY_Y + h(1.7);
/** The harbour's ends: the massif's foot in the west, the Silk Line's station in the east. */
export const HARBOUR_X0 = h(70.6);
export const HARBOUR_X1 = h(205);
/** The splash pool, where the Prow Leap lands. */
const POOL_X0 = h(190.6), POOL_X1 = h(197.6);
/** The waterwheel lift's two stations. */
const LIFT_LOW_X = h(75.2);
const LIFT_TOP_X = JETTY_X1 - h(1.6);

/** Deterministic explicit seeds for Hoài Phố dressing so downstream sections (Shanshui/Tsuji/Yuemen) never reseed. */
const hpSeed = (n: number): number => 7919 * (7100 + n);

/** Places a native level-1.0 modular pixel-art WebP part from /art/parts/. */
function hpArt(
  b: WorldBuilder,
  id: string,
  plane: PlaneId,
  part: string,
  x: number,
  y: number,
  opts: { reach?: number; flip?: boolean; reflect?: boolean; under?: boolean; hidden?: boolean; fade?: number; frames?: number; fps?: number; bob?: { ay: number; py: number; ph?: number }; seed: number },
): void {
  const frames = opts.frames ?? 1;
  b.sprite({
    id,
    plane,
    kind: "frames",
    x,
    y,
    p: { sets: [{ level: 1.0, base: `/art/parts/${part}/` }], reach: opts.reach ?? 560 },
    frames,
    fps: opts.fps ?? (frames > 1 ? 8 : 1),
    ...(frames === 1 ? { frame: 0 } : {}),
    flip: opts.flip ?? false,
    reflect: opts.reflect ?? true,
    ...(opts.under ? { under: true } : {}),
    ...(opts.hidden ? { hidden: true } : {}),
    ...(opts.fade !== undefined ? { fade: opts.fade } : {}),
    ...(opts.bob ? { bob: opts.bob } : {}),
    seed: opts.seed,
  });
}

export function hoaipho(b: WorldBuilder): void {
  const seedStart = seedNow(b);
  let sn = 1;
  const nextSeed = (): number => hpSeed(sn++);
  const water = HARBOUR_Y - QUAY_Y;

  // --- the ground: the West Shore at the massif's foot, the street, the pool, the east quay
  // (each end of the street runs right up to its wall, and the walls reach down past the lake
  // bed: she is stopped at the edge with her feet still on the quay, and never slips past)
  b.walk([HARBOUR_X0 - h(0.1), QUAY_Y, h(189.1), QUAY_Y], { surface: "wood", depth: h(1), name: "hoai-pho" });
  b.walk([h(189.1), QUAY_Y, POOL_X0 + h(0.3), POOL_Y], { surface: "stone", stair: true, name: "pool-steps-west" });
  b.walk([POOL_X0, POOL_Y, POOL_X1, POOL_Y], { surface: "water", depth: h(1), name: "splash-pool" });
  b.walk([POOL_X1 - h(0.3), POOL_Y, h(199.1), QUAY_Y], { surface: "stone", stair: true, name: "pool-steps-east" });
  b.walk([h(199.1), QUAY_Y, HARBOUR_X1 + h(0.1), QUAY_Y], { surface: "wood", depth: h(1), name: "east-quay" });
  b.wall({ x: HARBOUR_X0 - h(0.1), y0: QUAY_Y - h(6), y1: HARBOUR_Y + h(3), reason: "cliff", from: "right" });
  b.wall({ x: HARBOUR_X1 + h(0.1), y0: QUAY_Y - h(6), y1: HARBOUR_Y + h(3), reason: "wall", from: "left" });
  // below the street and the pool is the lake: a fall into it is tugged back to the quay
  b.void({ x0: h(60), x1: h(212), y: HARBOUR_Y + h(1.8), y1: h(240) });

  // --- underlying West Shore stone mass tucked strictly behind our 1:1 native stone quay wall sprites
  // (provides solid bedrock backing without any pale Voronoi face or lime-green cap poking through)
  b.piece("play", "mass", 0, 0, {
    top: [h(58), QUAY_Y + 6, h(99.2), QUAY_Y + 6],
    bottom: [h(99.2), HARBOUR_Y + h(0.6), h(90), HARBOUR_Y + h(1.6), h(70), HARBOUR_Y + h(2.6), h(58), HARBOUR_Y + h(3.2)],
    rock: "stone", cap: "none", flat: false, shade: 0.14,
  }, { z: 0, seed: nextSeed() });

  // --- the pool's stone basin (submerged floor + tucked backing behind our 1:1 carved 5-step stone staircases)
  const stepPts = (x0: number, y0: number, x1: number, y1: number, n = 5): number[] => {
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = i / n, c = (i + 1) / n;
      const xa = x0 + (x1 - x0) * a + 2, xc = x0 + (x1 - x0) * c - 2;
      const y = y0 + (y1 - y0) * ((i + 0.5) / n) + 5;
      out.push(xa, y, xc, y);
    }
    return out;
  };
  b.piece("play", "mass", 0, 0, {
    top: [
      h(189.1), QUAY_Y + 5,
      ...stepPts(h(189.1), QUAY_Y, POOL_X0 + h(0.3), POOL_Y),
      POOL_X0 + h(0.3), POOL_Y - 1, POOL_X1 - h(0.3), POOL_Y - 1,
      ...stepPts(POOL_X1 - h(0.3), POOL_Y, h(199.1), QUAY_Y),
      h(199.1), QUAY_Y + 5,
    ],
    bottom: [h(199.1), POOL_Y + h(1.2), h(189.1), POOL_Y + h(1.2)],
    rock: "stone", cap: "none", flat: false, shade: 0.12,
  }, { z: 1, seed: nextSeed() });

  // --- deep lagoon bed & water body (pushed well past portrait-mobile zoom ~0.63 bottom edge so
  // no pale sky gap or tan earth strip ever peeks out below the water reflection on 390x844 phones)
  // Round 69 (W-HUNT-69-05 #3): Extend lagoon bed & waterBody across 70..208 H (eliminating the 100 H vertical water seam!)
  b.piece("play", "mass", 0, 0, {
    top: [h(70), HARBOUR_Y + h(6.8), HARBOUR_X1 + h(4), HARBOUR_Y + h(6.8)],
    bottom: [HARBOUR_X1 + h(4), HARBOUR_Y + h(12), h(70), HARBOUR_Y + h(12)],
    rock: "earth", flat: true,
  }, { z: -1, seed: nextSeed() });
  b.piece("play", "waterBody", h(70), HARBOUR_Y, { w: HARBOUR_X1 - h(70) + h(3), depth: h(6.8) }, { z: 0, reflect: false, seed: nextSeed() });
  b.water({ y: HARBOUR_Y, x0: h(70), x1: h(206), fx0: h(-40), fx1: h(320), near: 10.0, far: 0.06, kind: "lake" });

  // --- weathered braced timber piers (op.jetty plate + lit plank face sprites, sag: [] for exact 0px foot grounding)
  // Split cleanly at Chùa Cầu's west & east solid stone abutments (155.53..156.44 H & 161.55..162.46 H) so
  // ZERO wooden pilings, diagonal braces, or pile-ripples ever clip through the bridge's open water arches!
  const bridgeWestX = h(156.05);
  const bridgeEastX = h(161.95);
  const westW = bridgeWestX - h(100);
  const midEastW = h(189.1) - bridgeEastX;
  // Round 74 (W-HUNT-74-02): Extend East Quay boardwalk +18px into the 205.0 H East Cliff face (seals 8px water air-gap!)
  const eastW = HARBOUR_X1 + 18 - h(199.1);
  // Round 76 (W-HUNT-76-05A): Omit brown `mainWestBank` dirt wedge at h(100) deck level now that fine-1:1 solid ashlar
  // `hoaipho-quay-corner` forms the 100 H stone quay abutment cleanly under Zhusha's boots!
  const westJp: JettyP = { w: westW, water, every: 114, sag: [], shade: [] };
  const midEastJp: JettyP = { w: midEastW, water, every: 114, sag: [], shade: [] };
  const eastJp: JettyP = { w: eastW, water, every: 108, sag: [], shade: [] };
  const westJet = b.piece("play", "op.jetty", h(100), QUAY_Y, { ...westJp, part: "plate" }, { z: 2, seed: nextSeed() });
  const midEastJet = b.piece("play", "op.jetty", bridgeEastX, QUAY_Y, { ...midEastJp, part: "plate" }, { z: 2, seed: nextSeed() });
  const eastJet = b.piece("play", "op.jetty", h(199.1), QUAY_Y, { ...eastJp, part: "plate" }, { z: 2, seed: nextSeed() });
  const westPlan = jettyPlan(westJp, westJet.seed);
  const midEastPlan = jettyPlan(midEastJp, midEastJet.seed);
  const eastPlan = jettyPlan(eastJp, eastJet.seed);

  // --- 1:1 native weathered sandstone/granite West Shore quay wall (pilaster-aligned 141px seamless bays + corner
  // return at 100 H) & carved 5-step stone pool staircases (exact 0px fit to pool-steps-west/east)
  const cornerLeftX = h(100) - 199;
  const firstWallX = cornerLeftX - 169;
  for (let i = 0, wx = firstWallX; wx >= h(66); i++, wx -= 141) {
    hpArt(b, `hp-quay-wall-${i}`, "play", "hoaipho-quay-wall", wx, QUAY_Y, { reach: 240, flip: false, reflect: true, seed: nextSeed() });
  }
  hpArt(b, "hp-quay-corner", "play", "hoaipho-quay-corner", h(100), QUAY_Y, { reach: 260, flip: false, reflect: true, seed: nextSeed() });
  hpArt(b, "hp-pool-steps-w", "play", "hoaipho-pool-steps", h(189.1), QUAY_Y, { reach: 260, flip: false, reflect: true, seed: nextSeed() });
  hpArt(b, "hp-pool-steps-e", "play", "hoaipho-pool-steps", h(199.1), QUAY_Y, { reach: 260, flip: true, reflect: true, seed: nextSeed() });

  // --- play-plane Hội An riverfront architecture (drawn behind op.jetty's sunlit boardwalk face so Zhusha walks
  // cleanly on the planks in front of every shop, stilt house, and station, while buildings cast warm reflections)
  // West Shore solid stone quay buildings (75..100 H): Waterwheel Lift Station + Merchant Shophouses (ground-seated,
  // zero wooden stilts hanging over solid stone quay walls!)
  // Round 73 Pass 2: Quay-seated 6-frame strict-0-deg NB3 `hoaipho-station-quay` on West Shore solid stone quay
  // (zero wooden stilt pilings or waterwheel pasted across dry grey masonry blocks; East Silk Station at 201.35 H keeps full open-water stilts!)
  hpArt(b, "hp-lift-station", "play", "hoaipho-station-quay", h(78.2), QUAY_Y, { reach: 440, flip: true, reflect: true, frames: 6, fps: 8, seed: nextSeed() });
  // Round 73 (W-HUNT-73-03): Legacy 3/4-aligned station overlays & bells kept hidden:true now that strict 0-deg NB3 `hoaipho-station` owns all 6 animated frames!
  b.sprite({ id: "hp-lift-station-life", plane: "play", kind: "hp.stationlife", x: h(78.2), y: QUAY_Y, p: { phase: 0.18 }, frames: 8, fps: 5, flip: true, hidden: true, reflect: true, seed: hpSeed(490) });
  b.sprite({ id: "hp-lift-station-bell-w", plane: "play", kind: "op.eavebell", x: h(78.2) - 159, y: QUAY_Y - 226, p: { phase: 0.16, dir: -1 }, frames: 8, fps: 5, hidden: true, reflect: true, seed: hpSeed(540) });
  b.sprite({ id: "hp-lift-station-bell-e", plane: "play", kind: "op.eavebell", x: h(78.2) + 192, y: QUAY_Y - 131, p: { phase: 0.64, dir: 1 },  frames: 8, fps: 5, hidden: true, reflect: true, seed: hpSeed(541) });
  hpArt(b, "hp-west-shop-2",  "play", "hoaipho-shophouse", h(85.0),  QUAY_Y, { reach: 560, flip: true,  reflect: true, frames: 4, fps: 2, seed: nextSeed() });
  b.sprite({ id: "hp-west-shop-2-life", plane: "play", kind: "hp.shophouselife", x: h(85.0), y: QUAY_Y, p: { phase: 0.14 }, frames: 8, fps: 5, flip: true, hidden: true, reflect: true, seed: hpSeed(360) });
  hpArt(b, "hp-west-shop",    "play", "hoaipho-shophouse", h(91.0),  QUAY_Y, { reach: 560, flip: false, reflect: true, frames: 4, fps: 2, seed: nextSeed() });
  b.sprite({ id: "hp-west-shop-life",   plane: "play", kind: "hp.shophouselife", x: h(91.0), y: QUAY_Y, p: { phase: 0.48 }, frames: 8, fps: 5, flip: false, hidden: true, reflect: true, seed: hpSeed(361) });

  // Harbour stilt street (100..189.1 H): strict 0-deg NB3 stilt houses, Mai's Lantern Shop (116.5 H), Mirror-Polisher's Stall (128.5 H)
  hpArt(b, "hp-stilt-103",    "play", "hoaipho-stilt-a",   h(103.6), QUAY_Y, { reach: 480, flip: false, reflect: true, frames: 4, fps: 2, seed: nextSeed() });
  b.sprite({ id: "hp-stilt-103-life",   plane: "play", kind: "hp.stiltalife",    x: h(103.6), y: QUAY_Y, p: { phase: 0.08 }, frames: 8, fps: 5, flip: false, hidden: true, reflect: true, seed: hpSeed(510) });
  hpArt(b, "hp-stilt-110",    "play", "hoaipho-stilt-a",   h(110.6), QUAY_Y, { reach: 480, flip: true,  reflect: true, frames: 4, fps: 2, seed: nextSeed() });
  b.sprite({ id: "hp-stilt-110-life",   plane: "play", kind: "hp.stiltalife",    x: h(110.6), y: QUAY_Y, p: { phase: 0.42 }, frames: 8, fps: 5, flip: true,  hidden: true, reflect: true, seed: hpSeed(511) });
  hpArt(b, "hp-mai-shop",     "play", "hoaipho-shophouse", h(116.5), QUAY_Y, { reach: 560, flip: false, reflect: true, frames: 4, fps: 2, seed: nextSeed() });
  b.sprite({ id: "hp-mai-shop-life",    plane: "play", kind: "hp.shophouselife", x: h(116.5), y: QUAY_Y, p: { phase: 0.00 }, frames: 8, fps: 5, flip: false, hidden: true, reflect: true, seed: hpSeed(362) });
  hpArt(b, "hp-mirror-stall", "play", "hoaipho-stilt-b",   h(128.5), QUAY_Y, { reach: 560, flip: false, reflect: true, seed: nextSeed() });
  b.sprite({ id: "hp-mirror-stall-life", plane: "play", kind: "hp.mirrorlife",   x: h(128.5), y: QUAY_Y, p: { phase: 0.00 }, frames: 8, fps: 5, flip: false, hidden: true, reflect: true, seed: hpSeed(363) });
  hpArt(b, "hp-stilt-136",    "play", "hoaipho-stilt-a",   h(136.5), QUAY_Y, { reach: 480, flip: false, reflect: true, frames: 4, fps: 2, seed: nextSeed() });
  b.sprite({ id: "hp-stilt-136-life",   plane: "play", kind: "hp.stiltalife",    x: h(136.5), y: QUAY_Y, p: { phase: 0.24 }, frames: 8, fps: 5, flip: false, hidden: true, reflect: true, seed: hpSeed(512) });
  hpArt(b, "hp-shop-143",     "play", "hoaipho-shophouse", h(143.2), QUAY_Y, { reach: 560, flip: true,  reflect: true, frames: 4, fps: 2, seed: nextSeed() });
  b.sprite({ id: "hp-shop-143-life",    plane: "play", kind: "hp.shophouselife", x: h(143.2), y: QUAY_Y, p: { phase: 0.32 }, frames: 8, fps: 5, flip: true, hidden: true, reflect: true, seed: hpSeed(364) });
  hpArt(b, "hp-stilt-149",    "play", "hoaipho-stilt-a",   h(150.2), QUAY_Y, { reach: 480, flip: true,  reflect: true, frames: 4, fps: 2, seed: nextSeed() });
  b.sprite({ id: "hp-stilt-149-life",   plane: "play", kind: "hp.stiltalife",    x: h(150.2), y: QUAY_Y, p: { phase: 0.62 }, frames: 8, fps: 5, flip: true,  hidden: true, reflect: true, seed: hpSeed(513) });
  hpArt(b, "hp-stilt-168",    "play", "hoaipho-stilt-b",   h(168.5), QUAY_Y, { reach: 560, flip: true,  reflect: true, seed: nextSeed() });
  b.sprite({ id: "hp-stilt-168-life",   plane: "play", kind: "hp.mirrorlife",    x: h(168.5), y: QUAY_Y, p: { phase: 0.56 }, frames: 8, fps: 5, flip: true,  hidden: true, reflect: true, seed: hpSeed(365) });
  hpArt(b, "hp-stilt-175",    "play", "hoaipho-stilt-a",   h(175.4), QUAY_Y, { reach: 480, flip: false, reflect: true, frames: 4, fps: 2, seed: nextSeed() });
  b.sprite({ id: "hp-stilt-175-life",   plane: "play", kind: "hp.stiltalife",    x: h(175.4), y: QUAY_Y, p: { phase: 0.16 }, frames: 8, fps: 5, flip: false, hidden: true, reflect: true, seed: hpSeed(514) });
  hpArt(b, "hp-shop-181",     "play", "hoaipho-shophouse", h(181.2), QUAY_Y, { reach: 560, flip: false, reflect: true, frames: 4, fps: 2, seed: nextSeed() });
  b.sprite({ id: "hp-shop-181-life",    plane: "play", kind: "hp.shophouselife", x: h(181.2), y: QUAY_Y, p: { phase: 0.68 }, frames: 8, fps: 5, flip: false, hidden: true, reflect: true, seed: hpSeed(366) });
  hpArt(b, "hp-stilt-186",    "play", "hoaipho-stilt-a",   h(186.5), QUAY_Y, { reach: 480, flip: true,  reflect: true, frames: 4, fps: 2, seed: nextSeed() });
  b.sprite({ id: "hp-stilt-186-life",   plane: "play", kind: "hp.stiltalife",    x: h(186.5), y: QUAY_Y, p: { phase: 0.78 }, frames: 8, fps: 5, flip: true,  hidden: true, reflect: true, seed: hpSeed(515) });

  // East Quay Silk Line terminal station (199.29..203.41 H — flush on east-quay, clear of both pool steps & silk-car at 204.1 H)
  hpArt(b, "hp-silk-station", "play", "hoaipho-station",   h(201.35), QUAY_Y, { reach: 440, flip: false, reflect: true, frames: 6, fps: 8, seed: nextSeed() });
  b.sprite({ id: "hp-silk-station-life", plane: "play", kind: "hp.stationlife", x: h(201.35), y: QUAY_Y, p: { phase: 0.62 }, frames: 8, fps: 5, flip: false, hidden: true, reflect: true, seed: hpSeed(491) });
  b.sprite({ id: "hp-silk-station-bell-w", plane: "play", kind: "op.eavebell", x: h(201.35) - 192, y: QUAY_Y - 131, p: { phase: 0.32, dir: -1 }, frames: 8, fps: 5, hidden: true, reflect: true, seed: hpSeed(542) });
  b.sprite({ id: "hp-silk-station-bell-e", plane: "play", kind: "op.eavebell", x: h(201.35) + 159, y: QUAY_Y - 226, p: { phase: 0.80, dir: 1 },  frames: 8, fps: 5, hidden: true, reflect: true, seed: hpSeed(543) });

  // --- sunlit op.jetty boardwalk plank faces (drawn over building plinths/veranda edges; +4px strip overlap
  // prevents 1px sub-pixel seams at fractional zoom; reflected so the lagoon mirror bridges pilings 0px flush)
  for (let i = 0, x = -4; x < westW; i++, x += 800) {
    b.sprite({
      id: `hp-jetty-face-w-${i}`, plane: "play", kind: "op.jetty", x: h(100), y: QUAY_Y,
      p: { ...westJp, part: "face", from: x, to: Math.min(westW, x + 804), plan: westJet.seed },
      frames: 1, reflect: true, seed: nextSeed(),
    });
  }
  for (let i = 0, x = -4; x < midEastW; i++, x += 800) {
    b.sprite({
      id: `hp-jetty-face-e-${i}`, plane: "play", kind: "op.jetty", x: bridgeEastX, y: QUAY_Y,
      p: { ...midEastJp, part: "face", from: x, to: Math.min(midEastW, x + 804), plan: midEastJet.seed },
      frames: 1, reflect: true, seed: nextSeed(),
    });
  }
  b.sprite({
    id: "hp-east-jetty-face", plane: "play", kind: "op.jetty", x: h(199.1), y: QUAY_Y,
    p: { ...eastJp, part: "face", from: -4, to: eastW, plan: eastJet.seed },
    frames: 1, reflect: true, seed: nextSeed(),
  });

  // --- iconic curved-roof Chùa Cầu covered bridge centerpiece (155.1..162.9 H, stone piers plunging cleanly into HARBOUR_Y)
  hpArt(b, "hp-covered-bridge", "play", "hoaipho-bridge", h(159.0), QUAY_Y, { reach: 800, flip: false, reflect: true, seed: nextSeed() });
  // Round 43 P23 / Round 74: Hidden now that dedicated fine-1:1 NB3 Chùa Cầu (`hoaipho-bridge`) owns all lanterns cleanly (exact ID/seed kept for hall.test.mjs P23!)
  b.sprite({ id: "hp-covered-bridge-life", plane: "play", kind: "hp.bridgelife", x: h(159.0), y: QUAY_Y, p: { phase: 0.18 }, frames: 8, fps: 5, hidden: true, reflect: true, seed: hpSeed(460) });

  // --- carved timber Hội An lantern standards & celadon lotus planters along quay, street, bridge & pool approach
  const lanternPosts: [number, boolean][] = [
    [h(81.6), false],
    [h(93.8), false],
    [h(98.9), true],
    [h(107.1), false],
    [h(113.5), false],
    [h(119.6), true],
    [h(124.2), false],
    [h(132.8), true],
    [h(140.0), false],
    [h(146.6), true],
    [h(153.8), false],
    [h(164.2), true],
    [h(172.4), false],
    [h(178.9), true],
    [h(188.3), false],
  ];
  lanternPosts.forEach(([x, flip], i) => {
    hpArt(b, `hp-lantern-${i}`, "play", "hoaipho-lantern-post", x, QUAY_Y, { reach: 160, flip, reflect: true, frames: 4, fps: 3.2 + (i % 3) * 0.4, seed: nextSeed() });
  });

  // --- weathered mooring posts, shore reeds & grounded harbour deck props (reflect: false on small deck props)
  const mooringPosts: [number, number, boolean, number][] = [
    [h(100.3), 38, true, 7],
    [h(112.4), 34, true, 6.5],
    [h(122.2), 42, true, 7],
    [h(134.8), 32, false, 6],
    [h(147.6), 36, true, 6.5],
    [h(170.6), 40, true, 7],
    [h(184.4), 30, false, 6],
    [h(199.45), 32, true, 6.5],
    [h(203.25), 36, true, 6.5],
  ];
  mooringPosts.forEach(([x, hh, rope, hw], i) => {
    b.sprite({ id: `hp-post-${i}`, plane: "play", kind: "op.post", x, y: QUAY_Y, p: { h: hh, down: water, rope, hw }, frames: 1, seed: nextSeed() });
  });

  // reeds where West Shore stone quay meets water and tucked under pier bays
  b.sprite({ id: "hp-reeds-west", plane: "play", kind: "op.reeds", x: h(100.4), y: HARBOUR_Y + 1, p: { w: 48, h: 34, density: 3.5, ox: 120 }, frames: 4, fps: 6, seed: nextSeed() });
  b.sprite({ id: "hp-reeds-mid",  plane: "play", kind: "op.reeds", x: h(146.2), y: HARBOUR_Y + 1, p: { w: 42, h: 30, density: 3.0, ox: 460 }, frames: 4, fps: 6, seed: nextSeed() });
  b.sprite({ id: "hp-reeds-east", plane: "play", kind: "op.reeds", x: h(188.6), y: HARBOUR_Y + 1, p: { w: 36, h: 28, density: 3.0, ox: 820 }, frames: 4, fps: 6, seed: nextSeed() });

  // --- 1:1 native pixel-art cliff-lift passenger cage parked at LIFT_LOW_X (draws over liftcable's bottom anchor,
  // driven by hp-lift-station's waterwheel right beside it — no redundant primitive stick millwheel!)
  hpArt(b, "hp-lift-cage", "play", "hoaipho-lift-cage", LIFT_LOW_X, QUAY_Y, { reach: 180, flip: false, reflect: true, seed: nextSeed() });
  // Round 45 P25 / Round 77 (W-HUNT-77-05A): Hidden now that fine-1:1 NB3 `hoaipho-lift-cage` carries warm backlit shoji & twin crimson lanterns (retires circular yellow searchlight orb!)
  b.sprite({ id: "hp-lift-cage-life", plane: "play", kind: "hp.liftcagelife", x: LIFT_LOW_X, y: QUAY_Y, p: { phase: 0.44 }, frames: 8, fps: 5, hidden: true, reflect: true, seed: hpSeed(492) });

  // --- 1:1 native Hội An wharf cargo clusters (timber crates, glazed celadon/terracotta jars, silk basket & hemp rope)
  // and subtle weathered rope coils, replacing flat procedural basket/jar stand-ins beside the lotus planters
  const cargoSpots: [number, boolean][] = [
    [h(92.9),  false],
    [h(106.2), true],
    [h(120.6), false],
    [h(133.4), true],
    [h(173.4), false],
    [h(187.2), true],
    [h(202.9), false],
  ];
  cargoSpots.forEach(([x, flip], i) => {
    hpArt(b, `hp-cargo-${i}`, "play", "hoaipho-cargo", x, QUAY_Y, { reach: 120, flip, reflect: false, seed: nextSeed() });
  });
  b.sprite({ id: "hp-coil-0", plane: "play", kind: "op.coil", x: h(99.6),  y: QUAY_Y, p: { r: 12, hang: 9 }, frames: 1, reflect: false, seed: nextSeed() });
  b.sprite({ id: "hp-coil-1", plane: "play", kind: "op.coil", x: h(121.8), y: QUAY_Y, p: { r: 13, hang: 10 }, frames: 1, reflect: false, seed: nextSeed() });
  b.sprite({ id: "hp-coil-3", plane: "play", kind: "op.coil", x: h(199.7), y: QUAY_Y, p: { r: 12, hang: 9 }, frames: 1, reflect: false, seed: nextSeed() });

  // --- moored wooden bamboo-canopy sampans floating in front of the pier pilings (Round 72 W-HUNT-72-03:
  // strict 0-deg flat side-profile `river-sampan-flat`, zero 3/4 hull interior or hollow dark canopy tunnel!)
  const sampans: [number, boolean, number | null][] = [
    [h(101.9), false, h(100.3)],
    [h(123.6), true,  h(122.2)],
    [h(146.4), false, h(147.6)],
    [h(172.0), true,  h(170.6)],
  ];
  sampans.forEach(([sx, flip, postX], i) => {
    hpArt(b, `hp-sampan-${i}`, "front", "river-sampan-flat", sx, HARBOUR_Y, {
      reach: 260,
      flip,
      reflect: true,
      bob: { ay: 1.5, py: 3.4 + i * 0.55, ph: i * 1.57 },
      seed: nextSeed(),
    });
    if (postX !== null) {
      // Tie the mooring line to the hull tip nearest the post so the rope never slices across the bamboo canopy
      const nearEnd = postX > sx ? 1 : -1;
      const bowX = sx + nearEnd * 105, bowY = HARBOUR_Y - 30;
      // Round 69 (W-HUNT-69-03 #2): Tie mooring rope below quay deck level (`QUAY_Y + 4`) so it never slices Zhusha's ankles!
      b.piece("front", "op.rope", bowX, bowY, { dx: postX - bowX, dy: QUAY_Y + 4 - bowY, sag: 0.14 }, { z: 2, seed: nextSeed() });
    }
    b.sprite({ id: `hp-sampan-ripple-${i}`, plane: "front", kind: "sky.ripple", x: sx, y: HARBOUR_Y + 3, p: { rx: 32, rings: 3 }, frames: 8, fps: 7, reflect: false, seed: nextSeed() });
    // Round 42 W21: Delicate translucent sky-jade waterline meniscus hugging each moored sampan hull (explicit seeds!)
    b.sprite({ id: `hp-sampan-lap-${i}`, plane: "front", kind: "sky.lapfoam", x: sx, y: HARBOUR_Y + 1, p: { w: 156, amp: 2.0 }, frames: 8, fps: 5, reflect: false, seed: hpSeed(370 + i) });
  });

  // gentle lantern-glinted ripple rings around select pier pilings (clear of Chùa Cầu's stone piers)
  const addPileRipples = (baseX: number, plan: ReturnType<typeof jettyPlan>, prefix: string, minLocalX: number, maxLocalX: number): void => {
    plan.piles.forEach((q, i) => {
      if (q.back || q.foot < water + 18 || q.x < minLocalX || q.x > maxLocalX) return;
      if (((i * 2654435761) >>> 0) % 100 < 14) {
        const rx = baseX + q.x + q.lean * ((q.foot - water) / Math.max(1, q.foot - q.top));
        b.sprite({ id: `${prefix}-${i}`, plane: "front", kind: "sky.ripple", x: rx, y: HARBOUR_Y, p: { rx: 14 + q.hw * 2, rings: 2 }, frames: 8, fps: 7, reflect: false, seed: nextSeed() });
      }
    });
  };
  addPileRipples(h(100), westPlan, "hp-pile-ripple-w", 240, westW - 80);
  addPileRipples(bridgeEastX, midEastPlan, "hp-pile-ripple-e", 80, midEastW - 40);

  // Round 42 W21: Delicate translucent sky-jade waterline meniscus collars (`sky.lapfoam`, 0 chalk-white blobs!)
  // hugging Hoài Phố's front timber pier pilings, West Shore stone quay corner & Chùa Cầu bridge abutments
  // (explicit hpSeed(376+) -> zero seed shift anywhere in Hoài Phố or downstream sections!)
  b.sprite({ id: "hp-quay-lap-corner", plane: "front", kind: "sky.lapfoam", x: h(100.18), y: HARBOUR_Y, p: { w: 56, amp: 1.9 }, frames: 8, fps: 5, reflect: false, seed: hpSeed(376) });
  b.sprite({ id: "hp-bridge-lap-w",    plane: "front", kind: "sky.lapfoam", x: h(156.00), y: HARBOUR_Y, p: { w: 62, amp: 2.0 }, frames: 8, fps: 5, reflect: false, seed: hpSeed(377) });
  b.sprite({ id: "hp-bridge-lap-e",    plane: "front", kind: "sky.lapfoam", x: h(162.00), y: HARBOUR_Y, p: { w: 62, amp: 2.0 }, frames: 8, fps: 5, reflect: false, seed: hpSeed(378) });
  // Round 56 P36: Translucent sky-jade waterline meniscus collars hugging where both carved 5-step stone pool staircases enter the splash pool!
  b.sprite({ id: "hp-pool-steps-lap-w", plane: "front", kind: "sky.lapfoam", x: h(189.1) + 74, y: HARBOUR_Y, p: { w: 96, amp: 1.9 }, frames: 8, fps: 5, reflect: false, seed: hpSeed(530) });
  b.sprite({ id: "hp-pool-steps-lap-e", plane: "front", kind: "sky.lapfoam", x: h(199.1) - 74, y: HARBOUR_Y, p: { w: 96, amp: 1.9 }, frames: 8, fps: 5, reflect: false, seed: hpSeed(531) });
  // Round 74 (W-HUNT-74-02): Keep submerged ford flagstones flanking the shallow step margins (190.4..192.2 H &
  // 196.2..197.6 H) cleanly OUTSIDE the central 192.8..195.6 H wading zone so Zhusha's reflection is NEVER sliced!
  const fordSlabs: [number, number, number, boolean][] = [
    [190.5, 22, 0, false],
    [191.5, 32, 1, true],
    [192.3, 24, 2, false],
    [196.3, 30, 0, true],
    [197.4, 22, 1, false],
  ];
  fordSlabs.forEach(([fxH, dy, fIdx, fFlip], fi) => {
    b.sprite({
      id: `hp-ford-slab-${fi}`, plane: "front", kind: "frames",
      x: h(fxH), y: HARBOUR_Y + dy,
      p: { sets: [{ level: 1.0, base: "/art/parts/hoaipho-ford-slab/" }], reach: 160 },
      frames: 3, fps: 1, frame: fIdx, flip: fFlip, reflect: false, seed: hpSeed(545 + fi),
    });
  });
  const fordCaustics: [number, number, number, number][] = [
    [191.3, 22, 92,  22],
    [192.7, 34, 108, 26],
    [194.1, 26, 118, 28],
    [195.5, 36, 102, 24],
    [196.9, 24, 94,  22],
  ];
  fordCaustics.forEach(([fxH, dy, cw, ch], fi) => {
    b.sprite({
      id: `hp-ford-caustic-${fi}`, plane: "front", kind: "sky.caustics",
      x: h(fxH), y: HARBOUR_Y + dy,
      p: { w: cw, h: ch, cycle: 8 },
      frames: 8, fps: 6, reflect: false, seed: hpSeed(552 + fi),
    });
  });
  // Round 64 W43: Delicate translucent waterline meniscuses hugging Chùa Cầu's central lagoon stone piers (159 H) & Hoài Phố's west shore stone quay foot (84.2 H; 0 chalk ovals, explicit hpSeed(535..536) -> 0 reseed!)
  b.sprite({ id: "hp-bridge-lap-center", plane: "front", kind: "sky.lapfoam", x: h(159.0), y: HARBOUR_Y + 1, p: { w: 124, amp: 1.9, cycle: 8 }, frames: 8, fps: 5, reflect: false, seed: hpSeed(535) });
  b.sprite({ id: "hp-west-quay-lap",     plane: "front", kind: "sky.lapfoam", x: h(84.2),  y: HARBOUR_Y + 1, p: { w: 136, amp: 1.8, cycle: 8 }, frames: 8, fps: 5, reflect: false, seed: hpSeed(536) });
  // Round 61 W40: Swaying shoreline reeds hugging Hoài Phố's quiet mossy quay waterline corners
  // (100.4 H west quay corner, 188.4 H west of pool steps, 202.8 H east quay corner; splash pool 189.1..199.1 H 100% clear!)
  const quayReeds: [number, number, number, number, number][] = [
    [100.4, 42, 34, 3.2, 9640],
    [188.4, 38, 32, 3.0, 18086],
    [202.8, 44, 36, 3.2, 19468],
  ];
  quayReeds.forEach(([xH, w, hh, density, ox], i) => {
    b.sprite({
      id: `hp-quay-reeds-${i}`, plane: "front", kind: "op.reeds",
      x: h(xH), y: HARBOUR_Y + 1,
      p: { w, h: hh, density, ox, loop: 8, refl: 0.25 },
      frames: 8, fps: 5, reflect: false, seed: hpSeed(532 + i),
    });
  });
  // Round 44 W23: Wet stone tide darkening & translucent sky-jade waterline meniscus along Hoài Phố's West Shore stone quay (74..98 H)
  const westQuayLaps: [number, number, number][] = [
    [75.4, 180, 0.3],
    [80.2, 196, 1.4],
    [84.8, 190, 2.5],
    [89.4, 196, 3.6],
    [94.0, 186, 4.7],
    [97.8, 152, 5.5],
  ];
  westQuayLaps.forEach(([xH, w, phase], i) => {
    b.sprite({
      id: `hp-west-quay-wet-${i}`, plane: "front", kind: "lagoonwetbase",
      x: h(xH), y: HARBOUR_Y, p: { w, kind: "quay", phase },
      frames: 8, fps: 5, reflect: false, seed: hpSeed(482 + i),
    });
  });
  let pileLapSeed = 380;
  const addPileLapFoam = (baseX: number, plan: ReturnType<typeof jettyPlan>, prefix: string, minLocalX: number, maxLocalX: number): void => {
    plan.piles.forEach((q, i) => {
      if (q.back || q.foot < water + 18 || q.x < minLocalX || q.x > maxLocalX) return;
      const rx = baseX + q.x + q.lean * ((q.foot - water) / Math.max(1, q.foot - q.top));
      b.sprite({
        id: `${prefix}-${i}`, plane: "front", kind: "sky.lapfoam", x: rx, y: HARBOUR_Y,
        p: { w: Math.round(q.hw * 2 + 18), amp: 1.8 }, frames: 8, fps: 5, reflect: false, seed: hpSeed(pileLapSeed++),
      });
    });
  };
  addPileLapFoam(h(100), westPlan, "hp-pile-lap-w", 72, westW - 56);
  addPileLapFoam(bridgeEastX, midEastPlan, "hp-pile-lap-e", 56, midEastW - 40);
  addPileLapFoam(h(199.1), eastPlan, "hp-pile-lap-q", 32, eastW - 32);

  // --- @water's floating lotus & lily pads across quiet foreground bays (strictly in open lagoon water > 100 H,
  // never on the West Shore stone quay, and keeping the 189.1..199.1 H splash-pool landing zone 100% open)
  const lotusSpots: [number, number, boolean][] = [
    [h(101.0), HARBOUR_Y + 48, false],
    [h(105.6), HARBOUR_Y + 38, true],
    [h(114.8), HARBOUR_Y + 52, false],
    [h(127.6), HARBOUR_Y + 42, true],
    [h(139.2), HARBOUR_Y + 48, false],
    [h(154.6), HARBOUR_Y + 40, true],
    [h(166.4), HARBOUR_Y + 50, false],
    [h(180.5), HARBOUR_Y + 44, true],
    [h(186.8), HARBOUR_Y + 54, false],
    [h(200.6), HARBOUR_Y + 48, true],
  ];
  lotusSpots.forEach(([x, y, flip], i) => {
    // Gentle concentric water ripples expanding beneath each floating lotus cluster (Round 33 G14, explicit deterministic seeds)
    b.sprite({
      id: `hp-lotus-ripple-${i}`, plane: "front", kind: "sky.ripple", x, y: y + 4,
      p: { rx: 28 + (i % 3) * 6, rings: 2 }, frames: 8, fps: 5 + (i % 3), reflect: false, seed: hpSeed(320 + i),
    });
    hpArt(b, `hp-lotus-${i}`, "front", "water-hoaipho-lotus", x, y, { reach: 240, flip, reflect: false, seed: nextSeed() });
  });
  // Quiet open-bay koi-ring water ripples shimmering between moored sampans and lotus bays (strictly outside splash pool)
  const koiRipples: [number, number, number][] = [
    [h(103.5), HARBOUR_Y + 26, 22],
    [h(118.2), HARBOUR_Y + 34, 24],
    [h(134.0), HARBOUR_Y + 28, 22],
    [h(150.5), HARBOUR_Y + 32, 26],
    [h(176.0), HARBOUR_Y + 30, 22],
  ];
  koiRipples.forEach(([x, y, rx], i) => {
    b.sprite({
      id: `hp-koi-ripple-${i}`, plane: "front", kind: "sky.ripple", x, y,
      p: { rx, rings: 3 }, frames: 8, fps: 6, reflect: false, seed: hpSeed(340 + i),
    });
  });

  // --- @water's mossy foreground stone lagoon banks on P5 ("near", rate 1.35, seated flush into the bottom
  // frame edge without blocking Zhusha, the HOÀI PHỐ bottom-left title at x=96H, or the splash pool)
  const nr = PLANES.near.rate;
  const nearY = HARBOUR_Y + 78 / nr;
  const nearBanks: [string, number][] = [
    // Round 69 (W-HUNT-69-05 #2): Shift west bank clear of the 81.58 H waterfall spill reflection!
    ["water-hoaipho-bank-w", h(78.4)],
    ["water-hoaipho-bank-e", h(104.8)],
    ["water-hoaipho-bank-w", h(114.5)],
    ["water-hoaipho-bank-e", h(135.2)],
    ["water-hoaipho-bank-w", h(149.2)],
    ["water-hoaipho-bank-e", h(169.8)],
    ["water-hoaipho-bank-w", h(181.2)],
    ["water-hoaipho-bank-e", h(205.8)],
  ];
  nearBanks.forEach(([part, x], i) => {
    // Round 73 (W-HUNT-73-01): Retire floating flat-bottomed near-plane boulders across Hoài Phố's lagoon
    // via `hidden: true` while preserving exact sprite IDs, 4-frame metadata & deterministic seed draws!
    hpArt(b, `hp-near-bank-${i}`, "near", part, x, nearY, { reach: 400, flip: false, reflect: false, hidden: true, frames: 4, fps: 5, seed: nextSeed() });
  });

  // --- across the lagoon (P3 "back", rate 0.62): perspective-true 0.62x native 1:1 Hội An riverfront village,
  // spaced cleanly into OPEN lagoon bays between play-plane buildings (zero eclipsed back-plane houses casting
  // double-stacked ghost reflections underneath foreground pier houses!), plus lush wooded far shore (w: 14500)
  // and misty Guilin karst peaks (P2)
  const backVillage: [number, string, boolean][] = [
    // Round 78 (W-HUNT-78-05B): Shift hp-bg-house-0 east into open harbour bay (81.0 -> 88.2 H) so it never piggybacks over hp-lift-station's roof!
    [h(88.2),  "hoaipho-bg-shophouse", true],
    [h(95.6),  "hoaipho-bg-shophouse", true],
    [h(101.8), "hoaipho-bg-stilt-a",   true],
    [h(122.4), "hoaipho-bg-shophouse", true],
    // Round 82 (W-HUNT-82-07): Shift hp-bg-house-4 into open lagoon bay (132.4 -> 139.6 H) between hp-stilt-136 & hp-shop-143 so ZERO 15px ghost house overlaps behind hp-stilt-136 at 140 H!
    [h(139.6), "hoaipho-bg-stilt-a",   false],
    [h(147.2), "hoaipho-bg-shophouse", false],
    // Round 75 (W-HUNT-75-03): Shift hp-bg-house-6 into open lagoon bay between Chùa Cầu (162.9 H) & hp-stilt-168 (168.5 H) -> 0 eclipsed roof sliver!
    [h(164.6), "hoaipho-bg-stilt-a",   true],
    [h(178.4), "hoaipho-bg-stilt-b",   false],
    // Round 78 (W-HUNT-78-05B): Shift hp-bg-house-8 west clear of Splash Pool (190.4 -> 184.2 H) so no giant upside-down building reflects across wading ford slabs!
    [h(184.2), "hoaipho-bg-stilt-a",   false],
    // Round 69 (W-HUNT-69-05 #1): Shift east-most back shophouse clear of Splash Pool (190.6..197.6 H) so it never reflects through wading water!
    [h(201.4), "hoaipho-bg-shophouse", false],
  ];
  let bgShopIdx = 0;
  let bgStiltIdx = 0;
  backVillage.forEach(([x, part, flip], i) => {
    // Cool atmospheric aerial recession (fade: 0.28) separates far-shore lagoon stilt houses behind
    // crisp high-contrast foreground quay buildings, lanterns & anime locals (Round 29 Directive 3; Round 86 +4px waterline seat!)
    hpArt(b, `hp-bg-house-${i}`, "back", part, x, HARBOUR_Y + 4, { reach: 420, flip, reflect: true, fade: 0.28, seed: nextSeed() });
    // Round 55-56 (P35-P36): 100% living distant lagoon village — every distant shophouse & stilt house breathes softly in the twilight lagoon!
    if (part === "hoaipho-bg-shophouse") {
      b.sprite({
        id: `hp-bg-shop-life-${i}`, plane: "back", kind: "hp.bgshoplife",
        x, y: HARBOUR_Y, p: { phase: (bgShopIdx * 0.23) % 1 },
        frames: 8, fps: 4, flip, hidden: true, fade: 0.28, reflect: true, seed: hpSeed(520 + bgShopIdx),
      });
      bgShopIdx++;
    } else if (part === "hoaipho-bg-stilt-a" || part === "hoaipho-bg-stilt-b") {
      b.sprite({
        id: `hp-bg-stilt-life-${i}`, plane: "back", kind: "hp.bgstiltlife",
        x, y: HARBOUR_Y, p: { kind: part === "hoaipho-bg-stilt-b" ? "b" : "a", phase: (bgStiltIdx * 0.21 + 0.11) % 1 },
        frames: 8, fps: 4, flip, hidden: true, fade: 0.28, reflect: true, seed: hpSeed(525 + bgStiltIdx),
      });
      bgStiltIdx++;
    }
    // Round 44 W23: Subtle damp stilt darkening & broken translucent sky-jade meniscus hugging each recessed lagoon stilt base
    const stiltW = part.includes("shophouse") ? 186 : 164;
    b.sprite({
      id: `hp-bg-wetbase-${i}`, plane: "back", kind: "lagoonwetbase",
      x, y: HARBOUR_Y, p: { w: stiltW, kind: "stilt", phase: i * 0.72 },
      frames: 8, fps: 5, fade: 0.28, reflect: false, seed: hpSeed(470 + i),
    });
  });
  // Round 78 + Round 80 (W-HUNT-80-06): Keep west-to-east back shore `plain` intact for W1a/R3 invariants (`w: 22000`)
  // while layering continuous 4K->1:1 Shinkai wooded Guilin lagoon spits (`hoaipho-lagoon-spit-4k`, 720x128) cleanly
  // IN FRONT of the distant Splash Pool horizon (`174..216 H`) so zero blocky procedural `plain` teeth show!
  b.piece("back", "plain", h(40), HARBOUR_Y, { w: 22000, foot: 400, ramp: "pine", amp: 6, fadeEnd: 600 }, { z: 0, seed: nextSeed() });
  for (const [si, sxH, flip] of [
    [0, 174.0, false],
    [1, 185.5, true],
    [2, 197.0, false],
    [3, 208.5, true],
  ] as const) {
    hpArt(b, `hp-lagoon-spit-${si}`, "back", "hoaipho-lagoon-spit-4k", h(sxH), HARBOUR_Y + 3, {
      reach: 780, flip, reflect: true, fade: 0.22, seed: hpSeed(560 + si),
    });
  }
  b.piece("mid", "plain", h(20), HARBOUR_Y, { w: 7000, foot: 400, ramp: "range", amp: 18 }, { z: 0, seed: nextSeed() });
  b.piece("far", "plain", h(-400), HARBOUR_Y, { w: 9000, foot: 900, ramp: "range", amp: 4 }, { z: 0, seed: nextSeed() });
  // (back-plane harbour mist now lives in mirrored HOAIPHO_FOG in kagami-backdrop.ts — no unmirrored y=74% cut!)

  // --- interactive harbour shops (framed dead-center by hp-mai-shop & hp-mirror-stall)
  b.usable({ id: "mai-shop", x0: h(115.5), y0: QUAY_Y - h(1.6), x1: h(117.5), y1: QUAY_Y, label: "Mai's lantern shop", action: { kind: "say", text: "Mai's lantern shop: paper, paste and a dozen half-made lanterns. \"Back soon,\" says the sign." } });
  b.usable({ id: "mirror-stall", x0: h(127.8), y0: QUAY_Y - h(1.3), x1: h(129.2), y1: QUAY_Y, label: "the mirror-polisher's stall", action: { kind: "say", text: "A stall of polished bronze mirrors. Its sign is painted back to front." } });

  // --- Canon Hoài Phố harbour cast bustling along the quay & boardwalk (cast.json + NpcDraw)
  b.sprite({ id: "town-m2", plane: "play", kind: "seo", x: h(95.0), y: QUAY_Y, p: {}, frames: 1, flip: false, reflect: true, seed: nextSeed() });
  // (Dex 12-09, the revealing cast away from the start) Mai and Sen moved out to Yuemen and Kumoji (yuemen.ts,
  // shanshui.ts); their seed draws stay so nothing after them reseeds
  nextSeed();
  b.sprite({ id: "npc-m3", plane: "play", kind: "seo", x: h(121.3), y: QUAY_Y, p: {}, frames: 1, flip: false, reflect: true, seed: nextSeed() });
  b.sprite({ id: "mirror-polisher", plane: "play", kind: "seo", x: h(126.4), y: QUAY_Y, p: {}, frames: 1, flip: true, reflect: true, seed: nextSeed() });
  nextSeed();
  b.sprite({ id: "town-m3", plane: "play", kind: "seo", x: h(152.4), y: QUAY_Y, p: {}, frames: 1, flip: true, reflect: true, seed: nextSeed() });

  // --- the waterwheel lift: braided twin cables down the massif's face feeding straight into hp-lift-cage's top pulley
  // shackle (driven by hp-lift-station's waterwheel right beside it; plumb vertical lower drop from 141 H -> QUAY_Y for
  // zero stair-step jog; minLevel keeps cable hidden in wide TESU vistas)
  // The two bends down the massif's east face (shiraito.ts: about 87.0 H at 112 H, 79.2 H at 127.5 H) hang off the rock
  // on timber booms rooted firmly inside the massif (Round 70 Pass 2: exact liftboom.test.mjs rx < face && bx - rx < 200!).
  // Round 74 (W-HUNT-74-01): Shift booms[2] from h(78.35) -> h(79.48) (< 79.55 H massif face -> liftboom.test.mjs PASS!)
  // so the lower timber lift gallows mounts 0px flush to the dark cliff edge instead of pasting over 115px of rock!
  b.piece("play", "liftcable", 0, 0, { pts: [LIFT_TOP_X, DECK_Y - h(0.2), h(104.4), h(84), h(88.2), h(112), h(80.2), h(127.5), LIFT_LOW_X, h(141), LIFT_LOW_X, QUAY_Y - 10], booms: [0, h(86.3), h(79.48), 0] }, { z: 2, minLevel: 0.45, seed: nextSeed() });
  // Round 81 (W-HUNT-81-06): Mount rugged fine-1:1 NB3 weathered cedar & riveted iron pulley crane-brackets cleanly
  // over both massif-face liftcable booms (80.2 H / 127.5 H & 88.2 H / 112 H) while keeping liftcable intact for tests!
  b.sprite({
    id: "shiraito-lift-pulley-low", plane: "play", kind: "frames",
    x: h(80.2), y: h(127.5),
    p: { sets: [{ level: 1.0, base: "/art/parts/shiraito-lift-pulley/" }], reach: 180 },
    frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 8149,
  });
  b.sprite({
    id: "shiraito-lift-pulley-mid", plane: "play", kind: "frames",
    x: h(88.2), y: h(112),
    p: { sets: [{ level: 1.0, base: "/art/parts/shiraito-lift-pulley/" }], reach: 180 },
    frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 8150,
  });
  b.usable({
    id: "lift-low", x0: LIFT_LOW_X - h(0.8), y0: QUAY_Y - h(1.8), x1: LIFT_LOW_X + h(0.8), y1: QUAY_Y, label: "the waterwheel lift",
    action: { kind: "door", to: "lift-top", opens: "lift:waterwheel" },
  });
  b.usable({
    id: "lift-top", x0: LIFT_TOP_X - h(0.6), y0: DECK_Y - h(1.8), x1: LIFT_TOP_X + h(0.6), y1: DECK_Y, label: "the waterwheel lift",
    action: { kind: "door", to: "lift-low", needs: "lift:waterwheel", closed: "The lift's cage is chained at the bottom of the cliff. It opens from the harbour." },
  });

  // --- the Silk Line's lower station usable (car docks at 204.1 H: sections/shanshui.ts)
  b.usable({ id: "silk-line", x0: h(203.3), y0: QUAY_Y - h(2), x1: h(205), y1: QUAY_Y, label: "the Silk Line", action: { kind: "ride", ride: "silk-line", dir: 1 } });

  b.spawn({ id: "hoai-pho", x: h(96), y: QUAY_Y, facing: 1 });
  b.spawn({ id: "lift-low", x: LIFT_LOW_X + h(0.9), y: QUAY_Y, facing: 1 });
  b.spawn({ id: "lift-top", x: LIFT_TOP_X - h(0.9), y: DECK_Y, facing: 1 });
  b.place({ id: "hoai-pho", name: "Hoài Phố", x0: HARBOUR_X0, x1: HARBOUR_X1, y0: h(175), y1: h(215), title: "place", spawn: "hoai-pho" });

  // --- the frame: play zoom throughout, its edges kept inside the harbour's ends
  // (west, the frame keeps a few H of the massif's face in view: the harbour's end is its foot)
  b.track({ id: "hoai-pho", x0: h(60), x1: h(215), y0: h(175), y1: h(215), bounds: [HARBOUR_X0 - h(4), HARBOUR_X1 + h(1.5)], keys: [
    { x: HARBOUR_X0, zoom: 1, anchor: 0.64, horizon: 0.4, lead: 0.06 },
    { x: HARBOUR_X1, zoom: 1, anchor: 0.64, horizon: 0.4, lead: 0.06 },
  ] });

  // Preserve original auto-seed advance (+39) so Shanshui, Tsuji & Yuemen keep bit-identical procedural seeds
  seedAt(b, seedStart + 39);
}
