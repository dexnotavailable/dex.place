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

  // Round 69 (W-HUNT-69-10) + Round 78 Pass 3: Standard `plane: "play"` draws gnarled bonsai trunk in front of cliff rock while staying 100% BEHIND Zhusha & `jetty-face-*`!
  const greatPineSeed = seed();
  b.sprite({
    id: "kagami-great-east-pine", plane: "play", kind: "frames",
    x: h(108.72), y: DECK_Y + 42,
    p: { sets: [{ level: 1.0, base: "/art/parts/kagami-great-east-pine/" }], reach: 460 },
    frames: 1, fps: 1, frame: 0, reflect: true, seed: greatPineSeed,
  });

  // the jetty: its plate (the piles; the deck as the lake sees it)
  const jet = b.piece("play", "op.jetty", JETTY_X0, DECK_Y, { ...jp, part: "plate" }, { z: 2 });
  const plan = jettyPlan(jp, jet.seed);
  // its landings: a stone step down to the west shore; a stone crib on the east shelf
  const feet = (x0: number, x1: number, dx: number): [number, number][] => plan.piles.filter((q) => !q.back && q.x > x0 && q.x < x1 && q.foot < water + 20).map((q) => [q.x - dx, q.hw]);
  b.piece("play", "op.landing", JETTY_X0, DECK_Y, { end: "west", ground: west, water, feet: feet(-10, 220, 0) }, { z: 3, seed: seed() });
  b.piece("play", "op.landing", JETTY_X1, DECK_Y, { end: "east", ground: east.map((v, i) => (i % 2 ? v : v - W)), water, feet: feet(W - 200, W, W), roots: [h(108.72) - JETTY_X1, 46] }, { z: 3, seed: seed() });
  // Round 78 (#1130 item 2): Retire `plane: "front"` mossy grey rock slab (`minLevel: 99`, exact seed fresh(5) preserved)
  // that sliced vertically across wooden jetty planks & Zhusha's heels (`end: "east"` on `plane: "play", z: 3` closes the landing cleanly behind Zhusha!).
  b.piece("front", "op.landing", JETTY_X1, DECK_Y, { end: "join", ground: [], water }, { z: 2, minLevel: 99, reflect: false, seed: fresh(5) });
  // (Round 69 W-HUNT-69-10: old procedural `kagami-great-pine-canopy` replaced above by 1:1 NB3 `kagami-great-east-pine`)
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
  // Round 71 (W-HUNT-71-03a): Replace ruler-straight procedural beige `op.station` with 1:1 NB3 open-bay timber
  // `kagami-lift-tower` (`reflect: true` casts live rippled Kagami Lake reflection, keeping spinning pulley, glowing
  // lantern & upturned slate eave wind-bells bolted flush!).
  b.sprite({
    id: "lift-top-station", plane: "play", kind: "frames",
    x: LIFT_X - 33, y: DECK_Y,
    p: { sets: [{ level: 1.0, base: "/art/parts/kagami-lift-tower/" }], reach: 340 },
    frames: 1, fps: 1, frame: 0, reflect: true, seed: seed(),
  });
  b.sprite({ id: "lift-top-pulley", plane: "play", kind: "op.station", x: LIFT_X, y: DECK_Y, p: { ...st, part: "pulley" }, frames: 32, fps: 10, reflect: false, seed: fresh(0) });
  // Round 72 (W-HUNT-72-05): Shift lift-top-lantern & glow +13px east so lantern hangs dead-center inside NB3 left timber bay!
  b.sprite({ id: "lift-top-lantern", plane: "play", kind: "op.station", x: LIFT_X + 13, y: DECK_Y, p: { ...st, part: "lantern" }, frames: 16, fps: 8, reflect: false, seed: fresh(1) });
  // (Round 29 G10) Breathing warm candlelight shimmer & swaying crimson-gold silk tassel dead-center on
  // Kagami's lift gantry paper lantern (ST.lx = -63 + 13 = -50, top + 6 + 18 = -131), reflected gently in Kagami Lake
  b.sprite({ id: "lift-top-lantern-glow", plane: "play", kind: "op.lanternflicker", x: LIFT_X - 50, y: DECK_Y - 131, p: { rx: 8, ry: 11, tassel: 9 }, frames: 8, fps: 5, reflect: true, seed: fresh(91) });
  // Round 56 W35 + Round 71: Antique-bronze eave wind-bells bolted 0px flush onto NB3 Kagami Lift-Tower upturned slate eaves!
  b.sprite({ id: "lift-station-bell-w", plane: "play", kind: "op.eavebell", x: LIFT_X - 118, y: DECK_Y - 154, p: { phase: 0.12, dir: -1 }, frames: 8, fps: 5, reflect: false, seed: fresh(45) });
  b.sprite({ id: "lift-station-bell-e", plane: "play", kind: "op.eavebell", x: LIFT_X + 52, y: DECK_Y - 154, p: { phase: 0.62, dir: 1 }, frames: 8, fps: 5, reflect: false, seed: fresh(46) });
  // Hidden since NB3 `lift-top-station` uses live `reflect: true` across Kagami Mirror Lake (keeps exact seed slot!)
  b.sprite({ id: "lift-top-station-refl", plane: "front", kind: "op.station", x: LIFT_X, y: DECK_Y, p: { ...st, part: "refl" }, frames: 1, hidden: true, reflect: false, seed: fresh(4) });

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
  // Round 72 (W-HUNT-72-03 / Dex #987): Replace 3/4-angled hollow-canopy procedural `op.boat` with strict 0-deg
  // flat side-profile NB3 `river-sampan-flat` (`reflect: true`, zero 3/4 interior or dark tunnel!)
  const boatCenterX = Math.round(boatX + BOAT_W * 0.5);
  b.sprite({
    id: "kagami-moored-sampan", plane: "front", kind: "frames",
    x: boatCenterX, y: LAKE_Y,
    p: { sets: [{ level: 1.0, base: "/art/parts/river-sampan-flat/" }], reach: 260 },
    frames: 1, fps: 1, frame: 0, reflect: true, seed: fresh(2),
  });
  // its line, slack, from the bow post up to the mooring post at 88.1 H, plus gentle bow/stern waterline ripples
  const bowX = boatCenterX - 106, bowY = LAKE_Y - 30;
  // Round 69 (W-HUNT-69-03 #2): Tie mooring rope below deck surface (`DECK_Y + 4`) so it never slices Zhusha's shins!
  b.piece("front", "op.rope", bowX, bowY, { dx: h(88.1) + 4 - bowX, dy: DECK_Y + 4 - bowY, sag: 0.12 }, { z: 2, seed: fresh(3) });
  b.sprite({ id: "boat-ripple-bow", plane: "front", kind: "sky.ripple", x: bowX + 18, y: LAKE_Y + 1, p: { rx: 18, rings: 2 }, frames: 8, fps: 6, reflect: false, seed: fresh(8) });
  b.sprite({ id: "boat-ripple-stern", plane: "front", kind: "sky.ripple", x: boatCenterX + 86, y: LAKE_Y + 1, p: { rx: 14, rings: 2 }, frames: 8, fps: 6, reflect: false, seed: fresh(9) });

  // the fisher's corner by the catch: a coil of rope, a heap of net, a fish basket, and the
  // builder's crate (a jar on it) and bucket
  // (round 6, the critic's P6: its reflection floated under the deck band) not mirrored: the deck's
  // own reflection stands where its image would be
  // Round 85 (W-HUNT-85-03): Upgrade ALL 4 remaining Catch Jetty Fisher's Corner procedural props (`op.coil`, `op.net`,
  // `op.basket`, `op.bucket`) to crisp fine-1:1 NB3 sprites while keeping exact IDs, seeds, `reflect: false`, and
  // breakable `prop:jetty-barrel` / `prop:jetty-crate` / `prop:jetty-jar` physics intact!
  b.sprite({ id: "jetty-coil", plane: "play", kind: "frames", x: CATCH_X + h(2.6), y: DECK_Y, p: { sets: [{ level: 1.0, base: "/art/parts/jetty-rope-coil/" }], reach: 80 }, frames: 1, fps: 1, frame: 0, reflect: false, seed: seed() });
  b.sprite({ id: "jetty-net", plane: "play", kind: "frames", x: h(96.15), y: DECK_Y, p: { sets: [{ level: 1.0, base: "/art/parts/jetty-fishing-net/" }], reach: 100 }, frames: 1, fps: 1, frame: 0, reflect: false, seed: seed() });
  b.sprite({ id: "jetty-basket", plane: "play", kind: "frames", x: h(97.12), y: DECK_Y, p: { sets: [{ level: 1.0, base: "/art/parts/jetty-creel-basket/" }], reach: 64 }, frames: 1, fps: 1, frame: 0, reflect: false, seed: seed() });
  b.prop({ id: "jetty-barrel", kind: "op.bucket", p: { h: 20 }, x: h(97.48), y: DECK_Y, cls: "cosmetic", material: "wood" });
  b.prop({ id: "jetty-crate", kind: "op.crate", p: { w: 30, h: 26 }, x: h(96.6), y: DECK_Y, cls: "cosmetic", material: "wood" });
  b.prop({ id: "jetty-jar", kind: "op.jar", p: { h: 20, glaze: "clay" }, x: h(96.6) + 2, y: DECK_Y - 34, cls: "cosmetic", material: "clay", on: "jetty-crate", pieces: 3 });
  // Round 84/85 (W-HUNT-85-03): Upgrade jetty bucket, crate & jar prop sprites to crisp fine-1:1 NB3 art!
  for (const [pid, base, reach] of [
    ["jetty-barrel", "/art/parts/jetty-cedar-bucket/", 64],
    ["jetty-crate", "/art/parts/terrace-supply-crate/", 64],
    ["jetty-jar", "/art/parts/terrace-celadon-jar/", 64],
  ] as const) {
    const sp = b.def.sprites.find((s) => s.id === `prop:${pid}`);
    if (sp) {
      sp.kind = "frames";
      sp.p = { sets: [{ level: 1.0, base }], reach };
    }
  }
  // (kagami9 round 1) as the coil and the net: their mirror images floated under the deck's own
  // reflection band in play-catch (x 450..600, y ~845) once the catch's near corner no longer stood
  // over them at play zoom; the deck's reflection stands where their images would be
  const quiet = new Set(["prop:jetty-barrel", "prop:jetty-crate", "prop:jetty-jar"]);
  for (const sp of b.def.sprites) if (quiet.has(sp.id)) sp.reflect = false;

  // (Round 69 Dex Directive #944: solitary opening on Kagami Lake — removed `npc-m5` from Kagami East Jetty!)
}
