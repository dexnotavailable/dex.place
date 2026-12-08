// Kagami's jetty and the made things on it (art: the Kagami art loop, painter p2): the old jetty
// and its two landings, the lift's top station, mooring posts and the ripple rings at a few pile
// feet, broken stubs standing alone in the lake, the moored boat and its line, the deck props (a
// fisher's corner) and the great pine on the east lip whose long arm reaches back over the jetty.
// The props' ids, places, classes and materials are the world builder's (interactables): only
// their kind and look may change.
//
// The lake mirrors the plate, so the jetty's plate holds the deck as the water sees it (from
// below, dark) and its lit face is a row of sprites the water does not see: the reflection is a
// darker, broken band. Things in front of the deck's face (posts, the station, the coil, the net)
// are sprites drawn after it. Every new piece and sprite here has an explicit seed.

import { h } from "../../config.ts";
import type { WorldBuilder } from "../build.ts";
import { CATCH_X, DECK_Y, JETTY_X0, JETTY_X1, LAKE_Y, yOn } from "./common.ts";
import { PLANES } from "../types.ts";
import { jettyPlan, type JettyP } from "../../art/library/opening/jetty.ts";

/** The lift's top station (hoaipho.ts: its usable and its cables, fixed). */
const LIFT_X = JETTY_X1 - h(1.6);
/** Kagami's rock top under the jetty's ends (kagami-land.ts, frozen within 4 px), and Gate Road's rock face at the east end (gate-road.ts). */
const WEST_ROCK = [h(36), h(61.6), h(40), h(62.1), h(43.6), h(62.25), h(45), h(62.75), h(48), h(62.85), h(52), h(62.85)];
const EAST_ROCK = [h(104), h(62.85), h(107.4), h(62.7), h(109.2), h(62.4)];
const GATE_FACE = [h(108.8), h(62.8), JETTY_X1, h(62.0)];

export function kagamiJetty(b: WorldBuilder): void {
  let n = 2000;
  const seed = (): number => 7919 * n++;
  // seeds for what round 2 adds, after the earlier ones so nothing placed before is reseeded
  const fresh = (k: number): number => 7919 * (2060 + k);
  const water = LAKE_Y - DECK_Y;
  const W = JETTY_X1 - JETTY_X0;
  // the land under the ends, local to the deck's top-left corner
  const west: number[] = [];
  for (let i = 0; i < WEST_ROCK.length; i += 2) west.push(WEST_ROCK[i]! - JETTY_X0, WEST_ROCK[i + 1]! - DECK_Y);
  const east: number[] = [];
  for (let x = h(104); x <= JETTY_X1 + 0.01; x += 6) {
    let y = yOn(EAST_ROCK, x);
    if (x >= GATE_FACE[0]!) y = Math.min(y, yOn(GATE_FACE, x));
    east.push(x - JETTY_X0, y - DECK_Y);
  }
  // (round 5, the critic: "the deck is one full-width ruler") a few old spans have sagged, each
  // clear of where she stands in the key frames, the props, the posts and the station
  // (round 6: and one in the catch's and play-catch's span, the bay between the bucket and her stand,
  // catch x ~690, play-catch ~690)
  // (kagami9 round 1, the critic's W2-12) the props' contact shadows on the boards, falling right
  // (the net, the crate with its jar, the creel, the bucket, the coil: their places below)
  const shadeAt = (x: number, w: number, reach: number): [number, number] => [x - JETTY_X0 - w / 2 + 2, x - JETTY_X0 + w / 2 + reach];
  // (and the lift's top station's, under its east posts, the roof's shadow reaching a little past them)
  const shade: [number, number][] = [shadeAt(h(96.2), 38, 4), shadeAt(h(96.6), 30, 9), shadeAt(h(97.12), 14, 5), shadeAt(h(97.4), 16, 6), shadeAt(CATCH_X + h(2.6), 26, 6), [h(107.25) - JETTY_X0, h(107.75) - JETTY_X0]];
  const jp: JettyP = { w: W, water, west, east, gap: [LIFT_X - 88 - JETTY_X0, LIFT_X + 19 - JETTY_X0], sag: [[880, 1.5], [2240, 1.2], [3420, 1.6], [4660, 1.3], [5244, 1.4]], shade };

  // the great pine on the east lip (behind the jetty): rooted on the shelf against the road's
  // rock, its long arm reaching west over the station and the jetty's end.
  // Round 50 W29: split cleanly at splitU=0.46 so the rock-solid static lower trunk stays baked
  // at z:1 BEHIND op.jetty (z:2) & op.landing (z:3), while the sweeping 570px western canopy &
  // crown breathe gently in an 8f @ 4fps alpine breeze reflected live in Kagami Lake (0 ghost doubles!).
  const greatPineSeed = seed();
  b.piece("play", "peakpine", h(108.72), DECK_Y + 46, { h: 530, dir: -1, arm: [570, 0.86], bend: -0.25, armsFrom: 0.8, roots: 0, grip: 22, cast: [16, 11], part: "trunk", splitU: 0.46 }, { z: 1, seed: greatPineSeed });

  // the jetty: its plate (the piles; the deck as the lake sees it)
  const jet = b.piece("play", "op.jetty", JETTY_X0, DECK_Y, { ...jp, part: "plate" }, { z: 2 });
  const plan = jettyPlan(jp, jet.seed);
  // its landings: a stone step down to the west shore; a stone crib on the east shelf
  const feet = (x0: number, x1: number, dx: number): [number, number][] => plan.piles.filter((q) => !q.back && q.x > x0 && q.x < x1 && q.foot < water + 20).map((q) => [q.x - dx, q.hw]);
  b.piece("play", "op.landing", JETTY_X0, DECK_Y, { end: "west", ground: west, water, feet: feet(-10, 220, 0) }, { z: 3, seed: seed() });
  b.piece("play", "op.landing", JETTY_X1, DECK_Y, { end: "east", ground: east.map((v, i) => (i % 2 ? v : v - W)), water, feet: feet(W - 200, W, W), roots: [h(108.72) - JETTY_X1, 46] }, { z: 3, seed: seed() });
  // (kagami9 round 1, the critic's W2-7: the deck stopped at the rock with no landing) the rock the deck
  // runs into, on the front plane in front of its last span (west of its end only: past it is the vista's)
  b.piece("front", "op.landing", JETTY_X1, DECK_Y, { end: "join", ground: [], water }, { z: 2, reflect: false, seed: fresh(5) });
  // Round 50 W29: live swaying upper canopy & 570px cantilevered western arm of the Lift-Tower Great Pine
  // (registered BEFORE jetty-face & lift-top-station, 0px seamless trunk scarf-joint at splitU=0.46, live lake reflection!)
  b.sprite({ id: "kagami-great-pine-canopy", plane: "play", kind: "peakpine", x: h(108.72), y: DECK_Y + 46, p: { h: 530, dir: -1, arm: [570, 0.86], bend: -0.25, armsFrom: 0.8, roots: 0, grip: 22, part: "canopy", splitU: 0.46, sway: 1.05, phase: 0.6 }, frames: 8, fps: 4, reflect: true, seed: greatPineSeed });
  // its lit face, in sprites the lake does not mirror (+4px overlap eliminates 1px seams at fractional zoom)
  for (let i = 0, x = -4; x < W; i++, x += 800) {
    b.sprite({ id: `jetty-face-${i}`, plane: "play", kind: "op.jetty", x: JETTY_X0, y: DECK_Y, p: { ...jp, part: "face", from: x, to: Math.min(W, x + 804), plan: jet.seed }, frames: 1, reflect: false, seed: seed() });
  }

  // the lift's top station, built into the jetty under its prompt: narrow (106.5 to 107.58 H
  // below its roof), so she stands on the open deck east of it; its pulley turns a notch now and
  // then and its lantern (west side) flickers, each a sprite of its own
  const st = { h: 221, water, cable: [6, -h(0.2)] as [number, number] };
  // (round 6, the critic's P6: its mirror image was a crisp ladder down to a crisp roof) the lake does
  // not mirror these: the station paints its own reflection, held to the deck band's contrast and
  // dissolving before the roof
  b.sprite({ id: "lift-top-station", plane: "play", kind: "op.station", x: LIFT_X, y: DECK_Y, p: { ...st, part: "frame" }, frames: 1, reflect: false, seed: seed() });
  b.sprite({ id: "lift-top-pulley", plane: "play", kind: "op.station", x: LIFT_X, y: DECK_Y, p: { ...st, part: "pulley" }, frames: 32, fps: 10, reflect: false, seed: fresh(0) });
  b.sprite({ id: "lift-top-lantern", plane: "play", kind: "op.station", x: LIFT_X, y: DECK_Y, p: { ...st, part: "lantern" }, frames: 16, fps: 8, reflect: false, seed: fresh(1) });
  // (Round 29 G10) Breathing warm candlelight shimmer & swaying crimson-gold silk tassel dead-center on
  // Kagami's lift gantry paper lantern (ST.lx = -63, top + 6 + 18 = -131), reflected gently in Kagami Lake
  b.sprite({ id: "lift-top-lantern-glow", plane: "play", kind: "op.lanternflicker", x: LIFT_X - 63, y: DECK_Y - 131, p: { rx: 8, ry: 11, tassel: 9 }, frames: 8, fps: 5, reflect: true, seed: fresh(91) });
  // Round 56 W35: Antique-bronze eave wind-bells bolted 0px flush onto Kagami Lift-Tower upturned slate roof eaves (keeping lift-top-lantern-glow at dx=-63 100% clear!)
  b.sprite({ id: "lift-station-bell-w", plane: "play", kind: "op.eavebell", x: LIFT_X - 108, y: DECK_Y - 184, p: { phase: 0.12, dir: -1 }, frames: 8, fps: 5, reflect: false, seed: fresh(45) });
  b.sprite({ id: "lift-station-bell-e", plane: "play", kind: "op.eavebell", x: LIFT_X + 39, y: DECK_Y - 184, p: { phase: 0.62, dir: 1 }, frames: 8, fps: 5, reflect: false, seed: fresh(46) });
  // (on the front plane: drawn after the near water, as the shallows' own reflections are)
  b.sprite({ id: "lift-top-station-refl", plane: "front", kind: "op.station", x: LIFT_X, y: DECK_Y, p: { ...st, part: "refl" }, frames: 1, reflect: false, seed: fresh(4) });

  // mooring posts standing up past the deck's edge (heights, thickness and ropes their own)
  const posts: [number, number, boolean, number][] = [[h(51.4), 26, false, 6], [h(70.6), 40, true, 7.5], [h(88.1), 30, false, 6], [CATCH_X - h(4.3), 46, true, 7], [h(104.3), 54, true, 6.5]];
  posts.forEach(([x, hh, rope, hw], i) => b.sprite({ id: `jetty-post-${i}`, plane: "play", kind: "op.post", x, y: DECK_Y, p: { h: hh, down: water, rope, hw }, frames: 1, seed: seed() }));
  // (kagami9 round 1, the critic's W2-8) a clustered mooring post: two shorter, thinner piles driven in
  // against the tall one at 104.3 H and lashed to it, each its own height (seeds of their own)
  const dolphin: [number, number, number][] = [[h(104.3) - 10, 30, 4.6], [h(104.3) + 9, 19, 4]];
  dolphin.forEach(([x, hh, hw], i) => b.sprite({ id: `jetty-post-cluster-${i}`, plane: "play", kind: "op.post", x, y: DECK_Y, p: { h: hh, down: water, rope: i === 0, hw }, frames: 1, seed: fresh(6 + i) }));

  // ripple rings opening round a few of the feet in the lake (never all of them)
  const rings: [number, number, number][] = posts.filter((_, i) => i !== 0).map(([x]) => [x, 24, 3]);
  plan.piles.forEach((q, i) => {
    if (q.back || q.foot < water + 20 || q.x < 300 || Math.abs(JETTY_X0 + q.x - LIFT_X) < 90) return;
    if (((i * 2654435761) >>> 0) % 100 < 9) rings.push([JETTY_X0 + q.x + q.lean * ((q.foot - water) / Math.max(1, q.foot - q.top)), 12 + q.hw * 2, 2]);
  });
  rings.forEach(([x, rx, k], i) => b.sprite({ id: `jetty-ripple-${i}`, plane: "front", kind: "sky.ripple", x, y: LAKE_Y, p: { rx, rings: k }, frames: 8, fps: 8, reflect: false, seed: seed() }));
  // (Round 17 G1) Delicate concentric water-collar ripples around remaining front jetty piling bents
  // (explicit fresh seeds preserve bit-identical downstream seeds; >= 34px dedupe avoids double-ring clutter on twin piles)
  const placedRippleXs = rings.map(([x]) => x);
  let extraRipple = 0;
  plan.piles.forEach((q) => {
    if (q.back || q.foot < water + 18 || q.x < 260 || Math.abs(JETTY_X0 + q.x - LIFT_X) < 90) return;
    const rxPos = JETTY_X0 + q.x + q.lean * ((q.foot - water) / Math.max(1, q.foot - q.top));
    if (placedRippleXs.some((px) => Math.abs(px - rxPos) < 34)) return;
    placedRippleXs.push(rxPos);
    b.sprite({
      id: `jetty-pile-ripple-${extraRipple}`, plane: "front", kind: "sky.ripple",
      x: rxPos, y: LAKE_Y, p: { rx: Math.round(13 + q.hw * 1.9), rings: 2 },
      frames: 8, fps: 7, reflect: false, seed: fresh(20 + extraRipple++),
    });
  });

  // Round 38 W17: subtle animated waterline lap-foam meniscus hugging Kagami's jetty landings, lift station & dolphin pilings
  const jettyLaps: [string, number, number, number][] = [
    ["jetty-landing-west-lap", JETTY_X0 + 88,   74, 35],
    ["jetty-cluster-east-lap", h(104.3),        62, 36],
    ["jetty-station-lap",      LIFT_X - 16,     84, 37],
    ["jetty-landing-east-lap", JETTY_X1 - 44,   78, 38],
  ];
  for (const [id, x, w, fk] of jettyLaps) {
    b.sprite({ id, plane: "front", kind: "sky.lapfoam", x, y: LAKE_Y + 1, p: { w, amp: 2.2, cycle: 8 }, frames: 8, fps: 6, reflect: false, seed: fresh(fk) });
  }

  // reeds where the jetty's ends meet the shore
  b.sprite({ id: "jetty-reeds-west", plane: "play", kind: "op.reeds", x: JETTY_X0 + 44, y: LAKE_Y + 1, p: { w: 46, h: 30, density: 3.6, ox: 44 }, frames: 4, fps: 6, seed: seed() });
  b.sprite({ id: "jetty-reeds-east", plane: "play", kind: "op.reeds", x: JETTY_X1 - 150, y: LAKE_Y + 1, p: { w: 40, h: 36, density: 3.2, ox: 6090 }, frames: 4, fps: 6, seed: seed() });
  // Round 62 W41: Delicate concentric lake ripples hugging Kagami's west & east shoreline reed beds (explicit fresh(47..48) -> 0 reseed!)
  b.sprite({ id: "jetty-reeds-west-ripple", plane: "front", kind: "sky.ripple", x: JETTY_X0 + 44, y: LAKE_Y + 1, p: { rx: 28, rings: 2 }, frames: 8, fps: 6, reflect: false, seed: fresh(47) });
  b.sprite({ id: "jetty-reeds-east-ripple", plane: "front", kind: "sky.ripple", x: JETTY_X1 - 150, y: LAKE_Y + 1, p: { rx: 26, rings: 2 }, frames: 8, fps: 6, reflect: false, seed: fresh(48) });
  // Round 65 W44: Delicate concentric waterline ripples locked 0px dead-center onto Kagami's mid-lake wooden jetty pilings (explicit fresh(49..50) -> 0 reseed!)
  ([["jetty-mid-piling-ripple-w", h(62.0), 49], ["jetty-mid-piling-ripple-e", h(79.0), 50]] as const).forEach(([id, targetX, fk]) => {
    let bestX = targetX, bestD = Infinity;
    for (const q of plan.piles) {
      if (q.back || q.foot < water + 18) continue;
      const px = JETTY_X0 + q.x + q.lean * ((q.foot - water) / Math.max(1, q.foot - q.top));
      const dist = Math.abs(px - targetX);
      if (dist < bestD) { bestD = dist; bestX = px; }
    }
    b.sprite({ id, plane: "front", kind: "sky.ripple", x: bestX, y: LAKE_Y + 1, p: { rx: 22, rings: 2 }, frames: 8, fps: 6, reflect: false, seed: fresh(fk) });
  });

  // broken stubs of an older jetty standing alone further out in the lake (P3)
  const back = PLANES.back.rate;
  b.piece("back", "op.stub", 4480 / back, LAKE_Y, { piles: [[0, 22, 3.2, 1.5], [9, 12, 2.6, -1]], lilies: 3, spread: 16 }, { z: 0, seed: seed() });
  // (round 2: from back x 5650 to 5560, out of the torii's way and out of her calm water in the
  // catch: catch x ~390, play-catch ~485, play-walker ~1437)
  b.piece("back", "op.stub", 5560 / back, LAKE_Y, { piles: [[0, 30, 3.6, -2], [-14, 16, 3, 1], [12, 8, 2.4, 0]], lilies: 4, spread: 22 }, { z: 0, seed: seed() });
  // and one in the shallows just off the jetty by the fisher's corner, in reeds and lily pads
  b.piece("front", "op.stub", h(95.55), LAKE_Y, { piles: [[0, 48, 8, 3], [-27, 21, 5.5, -2], [22, 11, 4.5, 1]], lilies: 9, spread: 58, sedge: [84, 30], shade: 0.18 }, { z: 0, seed: seed() });
  // Round 54 W33: delicate concentric lake ripples hugging all 3 weathered broken jetty-stub clusters (explicit fresh() seeds -> 0 reseed!)
  b.sprite({ id: "stub-back-west-ripple", plane: "back", kind: "sky.ripple", x: 4484 / back, y: LAKE_Y + 1 / back, p: { rx: 24, rings: 2, flat: 0.14, cycle: 8 }, frames: 8, fps: 6, reflect: false, seed: fresh(40) });
  b.sprite({ id: "stub-back-east-ripple", plane: "back", kind: "sky.ripple", x: 5560 / back, y: LAKE_Y + 1 / back, p: { rx: 32, rings: 3, flat: 0.14, cycle: 8 }, frames: 8, fps: 6, reflect: false, seed: fresh(41) });
  b.sprite({ id: "stub-front-shallows-ripple", plane: "front", kind: "sky.ripple", x: h(95.55), y: LAKE_Y + 1, p: { rx: 46, rings: 3 }, frames: 8, fps: 6, reflect: false, seed: fresh(42) });
  b.sprite({ id: "shallows-reeds-0", plane: "front", kind: "op.reeds", x: h(95.16), y: LAKE_Y + 1, p: { w: 34, h: 42, density: 3.4, ox: 9140 }, frames: 4, fps: 6, seed: seed() });
  b.sprite({ id: "shallows-reeds-1", plane: "front", kind: "op.reeds", x: h(95.62), y: LAKE_Y + 1, p: { w: 26, h: 26, density: 3, ox: 9180 }, frames: 4, fps: 6, seed: seed() });

  // a moored boat beside the jetty (Kagami is mirror-still: the boat rests without bobbing, its
  // reflection unbroken) and its slack line up to the post at h(88)
  // (round 2: on the front plane, floating at the waterline in front of the piles rather than
  // inside them, the lake mirroring it; it lies along the widest bay near the post at 88.1 H)
  const BOAT_W = h(2.3);
  const bents = plan.bents.map((q) => JETTY_X0 + q).filter((x) => x > h(88.8) && x < h(93.4));
  let bay: [number, number] = [h(89.6), h(90.8)];
  for (let i = 1; i < bents.length; i++) if (bents[i]! - bents[i - 1]! > bay[1] - bay[0]) bay = [bents[i - 1]!, bents[i]!];
  const boatX = (bay[0] + bay[1]) / 2 - BOAT_W * 0.42;
  b.piece("front", "op.boat", boatX, LAKE_Y, { w: BOAT_W }, { z: 1, seed: fresh(2) });
  // its line, slack, from the bow post up to the mooring post at 88.1 H, plus gentle bow/stern waterline ripples
  const bowX = boatX + BOAT_W * 0.07, bowY = LAKE_Y - 21;
  b.piece("front", "op.rope", bowX, bowY, { dx: h(88.1) + 4 - bowX, dy: DECK_Y - 17 - bowY, sag: 0.12 }, { z: 2, seed: fresh(3) });
  b.sprite({ id: "boat-ripple-bow", plane: "front", kind: "sky.ripple", x: bowX + 12, y: LAKE_Y + 1, p: { rx: 18, rings: 2 }, frames: 8, fps: 6, reflect: false, seed: fresh(8) });
  b.sprite({ id: "boat-ripple-stern", plane: "front", kind: "sky.ripple", x: boatX + BOAT_W * 0.86, y: LAKE_Y + 1, p: { rx: 14, rings: 2 }, frames: 8, fps: 6, reflect: false, seed: fresh(9) });

  // the fisher's corner by the catch: a coil of rope, a heap of net, a fish basket, and the
  // builder's crate (a jar on it) and bucket
  // (round 6, the critic's P6: its reflection floated under the deck band) not mirrored: the deck's
  // own reflection stands where its image would be
  b.sprite({ id: "jetty-coil", plane: "play", kind: "op.coil", x: CATCH_X + h(2.6), y: DECK_Y, p: { r: 13, hang: 10 }, frames: 1, reflect: false, seed: seed() });
  // (round 2: grouped into one corner round the crate, so it reads at play zoom: the net heaped
  // against the crate's west side and draped over the deck's edge, the creel between the crate
  // and the bucket)
  // (kagami9 round 1: not mirrored either, as the coil: their images floated under the deck's band)
  b.sprite({ id: "jetty-net", plane: "play", kind: "op.net", x: h(96.2), y: DECK_Y, p: { w: 38, h: 13, drape: 22 }, frames: 1, reflect: false, seed: seed() });
  b.sprite({ id: "jetty-basket", plane: "play", kind: "op.basket", x: h(97.12), y: DECK_Y, p: { h: 15 }, frames: 1, reflect: false, seed: seed() });
  b.prop({ id: "jetty-barrel", kind: "op.bucket", p: { h: 20 }, x: h(97.4), y: DECK_Y, cls: "cosmetic", material: "wood" });
  b.prop({ id: "jetty-crate", kind: "op.crate", p: { w: 30, h: 26 }, x: h(96.6), y: DECK_Y, cls: "cosmetic", material: "wood" });
  b.prop({ id: "jetty-jar", kind: "op.jar", p: { h: 20, glaze: "clay" }, x: h(96.6), y: DECK_Y - 26, cls: "cosmetic", material: "clay", on: "jetty-crate", pieces: 3 });
  // (kagami9 round 1) as the coil and the net: their mirror images floated under the deck's own
  // reflection band in play-catch (x 450..600, y ~845) once the catch's near corner no longer stood
  // over them at play zoom; the deck's reflection stands where their images would be
  const quiet = new Set(["prop:jetty-barrel", "prop:jetty-crate", "prop:jetty-jar"]);
  for (const sp of b.def.sprites) if (quiet.has(sp.id)) sp.reflect = false;

  // (Round 28 G9) Welcoming Kagami east jetty guardian standing cleanly between the tall mooring post cluster
  // (104.3 H) and the lift top station (106.5 H), well clear of the opening postcard sightline (catch = 100 H),
  // casting a crisp mirror reflection in Kagami Lake.
  b.sprite({ id: "npc-m5", plane: "play", kind: "seo", x: h(105.35), y: DECK_Y, p: {}, frames: 1, flip: true, reflect: true, seed: fresh(90) });
}
