// Yuemen 月門 (GDK A.3, Terraces; the clock's 8:50): a night-market town on the top of a giant
// stone ring, す's loop, standing on two legs over the Sky Well's mouth. Layout and systems
// first, neutral stand-ins (flat values, simple silhouettes) for the region's owner to dress.
//
// - The way down from Tsuji: the bamboo flume, one way, about 40 s of swoops and drops from the
//   flume's mouth on Tsuji's street, landing with a splash on the ring's top; YUEMEN on arrival.
// - The needle stands on the ring: a door at its foot leads up its inner stair to Tsuji's
//   street (and down again), the way home until the Sky Well's lift is opened from the floor.
// - The stair down the ring's leg to the Sky Well comes with that place.

import { h } from "../../config.ts";
import { flumeLanternSpots } from "../../art/painters/palace.ts";
import type { WorldBuilder } from "../build.ts";
import { TSUJI_Y } from "./shanshui.ts";

/** The ring: its centre, outer radius and thickness (world px). */
export const RING_CX = h(355), RING_CY = h(125), RING_R = h(25), RING_W = h(6);
/** The town on its top: where the arc is walkable (slope under 1), the needle's west face beyond. */
export const YUEMEN_X0 = h(339), YUEMEN_X1 = h(367.6);
/** The ring's outer surface at x (its top half). */
export function ringTop(x: number): number {
  const dx = Math.max(-RING_R, Math.min(RING_R, x - RING_CX));
  return RING_CY - Math.sqrt(RING_R * RING_R - dx * dx);
}

/** The flume's bed, from its mouth on Tsuji's street to the ring's top (H pairs, sampled into px). */
const FLUME_H: [number, number][] = [
  [379.6, 74.6], [380.4, 76.2], [381.2, 78.4],
  [395, 79.6], [411.4, 81.0], [412.8, 81.6], [413.5, 82.6], [412.9, 83.5],
  [400, 84.9], [386.5, 86.0], [384.2, 88.4], [382.4, 91.6],
  [370, 92.6], [352, 93.7], [342.6, 94.5], [340.6, 95.3], [340.3, 96.4], [341.6, 97.5],
  [350, 97.25], [357, 97.55], [359.6, 99.1], [361, ringTop(h(361)) / 96],
];
export const FLUME_PTS = FLUME_H.flatMap(([x, y]) => [h(x), h(y)]);

export function yuemen(b: WorldBuilder): void {
  // --- the ring, its monumental carved stone moon-gate dome facade, its legs down into the Sky Well's mouth
  b.piece("play", "ring", RING_CX, RING_CY, { r: RING_R, w: RING_W }, { z: -3 });
  b.piece("play", "yuemen.dome", RING_CX, RING_CY, { r: RING_R, w: RING_W, x0: -RING_R, x1: RING_R }, { z: -2 });
  for (const [a0, a1, f0, f1] of [[h(335.4), h(341.2), h(329.6), h(337.6)], [h(368.8), h(374.6), h(372.4), h(380.4)]] as const) {
    const yb = RING_CY + Math.sqrt(Math.max(0, RING_R * RING_R - (a0 - RING_CX) ** 2)) - h(2);
    b.piece("play", "mass", 0, 0, { top: [a0, yb, a1, yb], bottom: [f1, h(232), f0, h(232)], rock: "karst", flat: true, deep: 0.62 }, { z: -4 });
  }
  // the crossbar's road above rests on a column standing on the ring (and on the needle)
  // Round 78 + Round 83 (W-HUNT-83-07): Tuck west support pillar at exact x=340.4 H (`W57` invariant) & z: -3.5
  // strictly behind both `ring` (z: -3) and `yuemen.dome` (z: -2), trimmed to w: 2.8 H and extended +3.4 H inside
  // the moon-ring masonry so ZERO razor-flat horizontal bottom scissor cut ever floats over clouds!
  b.piece("play", "pillar", h(340.4), TSUJI_Y + h(2.4), { w: h(2.8), h: ringTop(h(340.4)) + h(3.4) - TSUJI_Y - h(2.4) }, { z: -3.5 });
  const arc: number[] = [];
  for (let x = YUEMEN_X0; x < YUEMEN_X1 + h(1); x += h(1)) arc.push(Math.min(x, YUEMEN_X1), ringTop(Math.min(x, YUEMEN_X1)));
  b.walk(arc, { surface: "stone", depth: RING_W, name: "yuemen" });
  b.wall({ x: YUEMEN_X0 - h(0.05), y0: ringTop(YUEMEN_X0) - h(4), y1: ringTop(YUEMEN_X0) + h(0.1), reason: "rail", from: "right" });
  b.piece("front", "rail", 0, 0, { pts: [YUEMEN_X0 - h(0.1), ringTop(YUEMEN_X0) + 2, YUEMEN_X0 + h(0.4), ringTop(YUEMEN_X0 + h(0.4)) + 2], h: 46, every: 30 }, { z: 1 });
  b.wall({ x: YUEMEN_X1 + h(0.05), y0: ringTop(YUEMEN_X1) - h(6), y1: ringTop(YUEMEN_X1) + h(0.1), reason: "wall", from: "left" });
  // --- the night market on the stone ring: weathered stone coping along the walkable arc, folded-away
  // daytime timber stalls seated level atop curved-ring-hugging stone terraces, grounded timber lantern
  // poles with sagging lantern cables (zero floating stilts or floating mid-air lanterns!), and crates/jars
  b.piece("play", "yuemen.kerb", RING_CX, RING_CY, { x0: YUEMEN_X0 - h(1.0) - RING_CX, x1: YUEMEN_X1 + h(0.4) - RING_CX, r: RING_R }, { z: -1 });
  // Milestone Round 60 W39: Windswept mossy-stone alpine grass tufts sprouting from weathered mortar joints
  // along Yuemen's curved stone moon-gate ring coping (under: true cleanly behind Hinoe, Hayate, Black Lotus
  // & market stalls; exact ringTop(x) + local tangent slope; explicit seeds 7919 * 6330..6332 -> 0 reseed!)
  const yuemenMeadows: [number, number, number, number, number, number][] = [
    [347.40, 66, 16, 16, 2, 0.5],
    [353.10, 72, 17, 18, 2, 2.6],
    [359.65, 66, 16, 16, 2, 4.8],
  ];
  yuemenMeadows.forEach(([xH, w, hh, blades, flowers, phase], i) => {
    const mx = h(xH);
    const my = ringTop(mx);
    const slope = (ringTop(mx + 24) - ringTop(mx - 24)) / 48;
    b.sprite({
      id: `yuemen-meadow-${i}`, plane: "play", under: true, kind: "alpinegrass",
      x: mx, y: my, p: { w, h: hh, blades, slope, flowers, phase },
      frames: 8, fps: 5, reflect: false, seed: 7919 * (6330 + i),
    });
  });
  // Round 66 W45: Natural swaying alpine cliff vines draping across Yuemen's western moon-gate masonry spandrel
  // (strictly below the walk ring & clear of illuminated arched shoji windows; explicit seeds 7919 * 6338..6339 -> 0 reseed!)
  b.sprite({ id: "yuemen-spandrel-vines-w", plane: "play", kind: "swayvine", x: h(346.60), y: ringTop(h(346.60)) + h(1.45), p: { w: 74, h: 48, count: 3, phase: 0.8 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 6338 });
  b.sprite({ id: "yuemen-spandrel-vines-m", plane: "play", kind: "swayvine", x: h(348.70), y: ringTop(h(348.70)) + h(1.65), p: { w: 72, h: 46, count: 3, phase: 3.1 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 6339 });
  const stalls: [number, number, number, number][] = [
    [h(344.5), 220, 192, 0],
    [h(349.8), 240, 204, 1],
    [h(355.6), 212, 182, 2],
    [h(363.8), 224, 196, 3],
  ];
  // Round 76 (W-HUNT-76-02 #1): Replace all 4 procedural fillRect `yuemen.stall` boxes with fine-1:1 NB3 night-market stalls
  // (crimson / indigo / jade cloth awning variants w/ 24px cool-slate leveling plinths gripping Yuemen's curved moon-ring!).
  const stallBases = [
    "/art/parts/yuemen-stall-crimson/",
    "/art/parts/yuemen-stall-indigo/",
    "/art/parts/yuemen-stall-jade/",
    "/art/parts/yuemen-stall-crimson/",
  ] as const;
  for (const [si, [x, w, hh, variant]] of stalls.entries()) {
    const sy = ringTop(x);
    b.piece("play", "yuemen.stall", x, sy, { w, h: hh, rx: RING_CX - x, ry: RING_CY - sy, r: RING_R, variant, noLanterns: true }, { z: 0, minLevel: 99 });
    b.sprite({
      id: `yuemen-stall-art-${si}`, plane: "play", under: true, kind: "frames",
      x, y: sy,
      p: { sets: [{ level: 1.0, base: stallBases[si]! }], reach: 280 },
      frames: 1, fps: 1, frame: 0, flip: si % 2 === 1, reflect: false, seed: 7919 * (7760 + si),
    });
    b.sprite({ id: `yuemen-shoji-${si}`, plane: "play", kind: "yuemen.shojiglow", x, y: sy, p: { w, h: hh, rx: RING_CX - x, ry: RING_CY - sy, r: RING_R, variant, phase: (si * 0.31) % 1 }, frames: 8, fps: 4, hidden: true, reflect: false, seed: 7919 * (7710 + si) });
    // Round 63 P43 / Round 76: Hidden now that NB3 stalls own their twin glowing red silk lanterns cleanly (exact seeds kept for tests!)
    const hw = w / 2;
    const floorY = Math.min(-4, Math.min(ringTop(x - hw) - sy, ringTop(x + hw) - sy) + 4);
    const eaveY = floorY - Math.round(hh * 0.66);
    const bellY = Math.round(sy + eaveY - 11);
    const bellDx = Math.round(hw + 25);
    b.sprite({ id: `yuemen-stall-bell-${si}-w`, plane: "play", kind: "op.eavebell", x: x - bellDx, y: bellY, p: { phase: (0.11 + si * 0.23) % 1, dir: -1 }, frames: 8, fps: 5, hidden: true, reflect: false, seed: 7919 * (8030 + si * 2) });
    b.sprite({ id: `yuemen-stall-bell-${si}-e`, plane: "play", kind: "op.eavebell", x: x + bellDx, y: bellY, p: { phase: (0.57 + si * 0.23) % 1, dir: 1 }, frames: 8, fps: 5, hidden: true, reflect: false, seed: 7919 * (8031 + si * 2) });
  }
  b.sprite({ id: "yuemen-dome-glow", plane: "play", kind: "yuemen.domeglow", x: RING_CX, y: RING_CY, p: { r: RING_R }, frames: 8, fps: 4, reflect: false, seed: 7919 * 7718 });
  // live swaying timber lantern poles & tauter festive cables spanning west and east of the flume splash (361 H),
  // raised clear above the scaled stall roofs (with flanking lanterns off stall eaves) and cleanly below the flume!
  b.sprite({ id: "yuemen-string-w", plane: "play", kind: "yuemen.string", x: RING_CX, y: RING_CY, p: { poles: [h(342.4) - RING_CX, h(347.2) - RING_CX, h(352.6) - RING_CX, h(357.4) - RING_CX], r: RING_R, h: 274, heights: [306, 276, 224, 184] }, frames: 8, fps: 5, reflect: false });
  b.sprite({ id: "yuemen-string-e", plane: "play", kind: "yuemen.string", x: RING_CX, y: RING_CY, p: { poles: [h(361.9) - RING_CX, h(366.0) - RING_CX], r: RING_R, h: 274 }, frames: 8, fps: 5, reflect: false });
  // Canon fox-mask dancer Hinoe & night-hunt broker Black Lotus along the Yuemen arc (Round 25/29/30 sync #546), and
  // (Dex 12-09, the revealing cast away from the start; Hayate went to the Hall's Long Gallery) the tanuki peddler Pon
  // from the Hall and Mai, the lantern maker, from Hoai Pho: a market's peddler and its lanterns
  b.sprite({ id: "pon", plane: "play", kind: "seo", x: h(348.9), y: ringTop(h(348.9)), p: {}, frames: 1, flip: false, reflect: false, seed: 7919 * 7526 });
  b.sprite({ id: "hinoe", plane: "play", kind: "seo", x: h(351.8), y: ringTop(h(351.8)), p: {}, frames: 1, flip: false, reflect: false, seed: 7919 * 7522 });
  b.sprite({ id: "hp-mai", plane: "play", kind: "seo", x: h(354.6), y: ringTop(h(354.6)), p: {}, frames: 1, flip: true, reflect: false, seed: 7919 * 7527 });
  b.sprite({ id: "black-lotus", plane: "play", kind: "seo", x: h(358.9), y: ringTop(h(358.9)), p: {}, frames: 1, flip: true, reflect: false, seed: 7919 * 7525 });
  // folded-market crates, barrels & glazed jars seated cleanly into the stone coping beside the stalls
  // Round 84 (W-HUNT-84-06): Cross-world free propagation of R83 fine-1:1 NB3 cedar barrels, crate & celadon jars (minLevel: 99 keeps exact seed slots!)
  b.piece("play", "op.barrel", h(346.1), ringTop(h(346.1)) + 6, { h: 34 }, { z: 1, minLevel: 99 });
  b.piece("play", "crate", h(351.35), ringTop(h(351.35)) + 5, { w: 34, h: 30 }, { z: 1, minLevel: 99 });
  b.piece("play", "jar", h(356.95), ringTop(h(356.95)) + 2, { h: 28, glaze: "celadon" }, { z: 1, minLevel: 99 });
  b.piece("play", "jar", h(357.28), ringTop(h(357.28)) + 2, { h: 22, glaze: "ink" }, { z: 1, minLevel: 99 });
  b.piece("play", "op.barrel", h(362.55), ringTop(h(362.55)) + 6, { h: 32, ladle: true }, { z: 1, minLevel: 99 });
  b.sprite({ id: "yuemen-barrel-w-nb3", plane: "play", kind: "frames", x: h(346.1), y: ringTop(h(346.1)) + 9, p: { sets: [{ level: 1.0, base: "/art/parts/terrace-supply-barrel/" }], reach: 80 }, frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 8188 });
  b.sprite({ id: "yuemen-crate-nb3", plane: "play", kind: "frames", x: h(351.35), y: ringTop(h(351.35)) + 7, p: { sets: [{ level: 1.0, base: "/art/parts/terrace-supply-crate/" }], reach: 64 }, frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 8189 });
  b.sprite({ id: "yuemen-jar-w-nb3", plane: "play", kind: "frames", x: h(356.95), y: ringTop(h(356.95)) + 6, p: { sets: [{ level: 1.0, base: "/art/parts/terrace-celadon-jar/" }], reach: 64 }, frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 8190 });
  b.sprite({ id: "yuemen-jar-e-nb3", plane: "play", kind: "frames", x: h(357.32), y: ringTop(h(357.32)) + 8, p: { sets: [{ level: 1.0, base: "/art/parts/terrace-celadon-jar/" }], reach: 64 }, frames: 1, fps: 1, frame: 0, flip: true, reflect: false, seed: 7919 * 8191 });
  b.sprite({ id: "yuemen-barrel-e-nb3", plane: "play", kind: "frames", x: h(362.55), y: ringTop(h(362.55)) + 9, p: { sets: [{ level: 1.0, base: "/art/parts/terrace-supply-barrel/" }], reach: 80 }, frames: 1, fps: 1, frame: 0, flip: true, reflect: false, seed: 7919 * 8192 });
  b.usable({ id: "yuemen-market", x0: h(349), y0: ringTop(h(349.8)) - h(1.6), x1: h(350.6), y1: ringTop(h(349.8)), label: "the night market", action: { kind: "say", text: "A night market folded away for the day: awnings rolled, lantern poles bare, crates stacked under cloths. It opens at dusk." } });
  b.usable({ id: "yuemen-leg-stair", x0: YUEMEN_X0, y0: ringTop(YUEMEN_X0) - h(1.6), x1: YUEMEN_X0 + h(1.4), y1: ringTop(YUEMEN_X0), label: "the stair down the leg", action: { kind: "say", text: "A stair cut down the ring's leg toward the Sky Well, roped off. It opens later." } });
  // the needle's door: its inner stair up to Tsuji's street, and the same stair down
  b.usable({ id: "yuemen-needle", x0: YUEMEN_X1 - h(1.2), y0: ringTop(YUEMEN_X1) - h(2), x1: YUEMEN_X1, y1: ringTop(YUEMEN_X1), label: "up the needle's stair", action: { kind: "door", to: "tsuji-needle" } });
  b.usable({ id: "tsuji-needle", x0: h(371.2), y0: TSUJI_Y - h(2), x1: h(372.8), y1: TSUJI_Y, label: "down the needle's stair", action: { kind: "door", to: "yuemen-needle" } });
  b.spawn({ id: "yuemen-needle", x: YUEMEN_X1 - h(1.6), y: ringTop(YUEMEN_X1 - h(1.6)), facing: -1 });
  b.spawn({ id: "tsuji-needle", x: h(373.4), y: TSUJI_Y, facing: 1 });
  b.spawn({ id: "yuemen", x: h(353), y: ringTop(h(353)), facing: 1 });
  // (its band starts at the ring's top: the flume's last swoops pass above it, so YUEMEN comes as she lands)
  b.place({ id: "yuemen", name: "Yuemen", x0: YUEMEN_X0, x1: YUEMEN_X1, y0: h(99.4), y1: h(112), title: "big", spawn: "yuemen" });
  // the Sky Well's mouth below: mist rising through the ring, a fall into it tugged back
  b.mist({ x0: h(318), x1: h(412), y: h(176), half: h(14), rate: 1, after: "play", density: 0.9 });
  b.void({ x0: h(326), x1: h(410), y: h(114), y1: h(240) });

  // --- the weathered cedar & bound-bamboo aqueduct flume from Tsuji: braced timber trestle bents on the
  // ring approach, cliff-bolted diagonal knee-braces anchored into every karst monolith behind the chute,
  // underslung timber truss chords, carved lantern-bracket mounts, and stone splash basin at the foot
  const flumePillars: [number, number, number][] = [
    [h(338.7), h(342.1), h(77.0)],   // 340.4 H ring column (west hairpin)
    [h(367.6), h(376.4), h(31.6)],   // 372 H Needle massif
    [h(383.9), h(388.1), h(77.02)],  // 386 H Tsuji monolith (main steep chute)
    [h(397.2), h(400.8), h(77.02)],  // 399 H Tsuji monolith
    [h(414.0), h(418.0), h(76.6)],   // 416 H Kumoji-East monolith (east hairpin)
  ];
  b.piece("play", "yuemen.flume", 0, 0, { pts: FLUME_PTS, rx: RING_CX, ry: RING_CY, r: RING_R, pillars: flumePillars, noLanterns: true, noSplash: true }, { z: 3 });
  // (Dex 12-09) what holds the flume's top on Tsuji's street: an intake box on the deck, a strap to the cornice, a knee-brace
  b.piece("play", "yuemen.flumehead", FLUME_PTS[0]!, FLUME_PTS[1]!, { dx: FLUME_PTS[2]! - FLUME_PTS[0]!, dy: FLUME_PTS[3]! - FLUME_PTS[1]!, half: 13.5 }, { z: 4, seed: 7919 * 7990 });
  // Live 8-frame swaying overhead aqueduct sky-lanterns (1:1 parity w/ cedar brackets) + gushing cistern splash (Round 39 P19)
  flumeLanternSpots(FLUME_PTS, RING_CX, RING_CY, RING_R).forEach(([lx, ly, crimson], i) => {
    b.sprite({ id: `yuemen-flume-lan-${i}`, plane: "play", kind: "yuemen.flumelantern", x: lx, y: ly, p: { crimson, phase: (i * 0.27) % 1 }, frames: 8, fps: 5, reflect: false, seed: 7919 * (7850 + i) });
  });
  const flEndX = FLUME_PTS[FLUME_PTS.length - 2]!, flEndY = FLUME_PTS[FLUME_PTS.length - 1]!;
  b.sprite({ id: "yuemen-flume-splash", plane: "play", kind: "yuemen.flumesplash", x: flEndX, y: flEndY, p: { rx: RING_CX - flEndX, ry: RING_CY - flEndY, r: RING_R }, frames: 8, fps: 8, reflect: false, seed: 7919 * 7870 });
  // Live 8-frame sunlit mountain-spring water-flow shimmer gliding down Tsuji's visible upper flume mouth & drop chute (Round 52 P32)
  const fl0x = FLUME_PTS[0]!, fl0y = FLUME_PTS[1]!;
  const flUpperPts = [
    0, 0,
    FLUME_PTS[2]! - fl0x, FLUME_PTS[3]! - fl0y,
    FLUME_PTS[4]! - fl0x, FLUME_PTS[5]! - fl0y,
    Math.round(FLUME_PTS[4]! + (FLUME_PTS[6]! - FLUME_PTS[4]!) * 0.08) - fl0x,
    Math.round(FLUME_PTS[5]! + (FLUME_PTS[7]! - FLUME_PTS[5]!) * 0.08) - fl0y,
  ];
  b.sprite({ id: "yuemen-flume-flow", plane: "play", kind: "yuemen.flumeflow", x: fl0x, y: fl0y, p: { pts: flUpperPts, intake: true }, frames: 8, fps: 8, reflect: false, seed: 7919 * 7980 });
  // Round 53 P33: Live 8-frame whitewater & sunlit turquoise shimmer gliding along Yuemen's lower overhead aqueduct
  // (`341.6..357 H`) and final diagonal splash chute (`357..361 H` pouring 0px flush into `yuemen-flume-splash`!)
  const flLowX = FLUME_PTS[FLUME_PTS.length - 10]!, flLowY = FLUME_PTS[FLUME_PTS.length - 9]!;
  const flLowerPts = FLUME_PTS.slice(-10, -4).map((v, idx) => (idx % 2 === 0 ? v - flLowX : v - flLowY));
  b.sprite({ id: "yuemen-flume-flow-lower", plane: "play", kind: "yuemen.flumeflow", x: flLowX, y: flLowY, p: { pts: flLowerPts, intake: false }, frames: 8, fps: 8, reflect: false, seed: 7919 * 7981 });
  const flChX = FLUME_PTS[FLUME_PTS.length - 6]!, flChY = FLUME_PTS[FLUME_PTS.length - 5]!;
  const flChutePts = FLUME_PTS.slice(-6).map((v, idx) => (idx % 2 === 0 ? v - flChX : v - flChY));
  b.sprite({ id: "yuemen-flume-flow-chute", plane: "play", kind: "yuemen.flumeflow", x: flChX, y: flChY, p: { pts: flChutePts, intake: false, trimEnd: 4 }, frames: 8, fps: 8, reflect: false, seed: 7919 * 7982 });
  // Round 54 P34: Live 8-frame sunlit turquoise-jade whitewater shimmer along Yuemen's upper overhead aqueduct span
  // right above the `YUEMEN` banner (`366.5..343.2 H`), completing 100% of every visible aqueduct run in Tsuji & Yuemen!
  const flUpAx = Math.round(FLUME_PTS[24]! + (FLUME_PTS[26]! - FLUME_PTS[24]!) * 0.194);
  const flUpAy = Math.round(FLUME_PTS[25]! + (FLUME_PTS[27]! - FLUME_PTS[25]!) * 0.194);
  const flUpBx = FLUME_PTS[26]!, flUpBy = FLUME_PTS[27]!;
  const flUpCx = Math.round(FLUME_PTS[26]! + (FLUME_PTS[28]! - FLUME_PTS[26]!) * 0.94);
  const flUpCy = Math.round(FLUME_PTS[27]! + (FLUME_PTS[29]! - FLUME_PTS[27]!) * 0.94);
  b.sprite({
    id: "yuemen-flume-flow-upper", plane: "play", kind: "yuemen.flumeflow", x: flUpAx, y: flUpAy,
    p: { pts: [0, 0, flUpBx - flUpAx, flUpBy - flUpAy, flUpCx - flUpAx, flUpCy - flUpAy], intake: false },
    frames: 8, fps: 8, reflect: false, seed: 7919 * 7983,
  });
  b.ride({
    id: "flume", pts: FLUME_PTS, secs: 40, cars: [], hang: 0, oneWay: true, slide: { min: 2.2, gain: 7 }, splash: true,
    top: { x: RING_CX, y: ringTop(h(361)), anchor: 0.72, secs: 4 },
  });

  // --- the frames: the town held on the ring; the flume a little wide
  b.track({ id: "yuemen", x0: YUEMEN_X0 - h(4), x1: YUEMEN_X1 + h(4), y0: h(96), y1: h(114), keys: [
    { x: YUEMEN_X0, zoom: 0.8, anchor: 0.62, horizon: 0.42, lead: 0, fixX: RING_CX },
    { x: YUEMEN_X1, zoom: 0.8, anchor: 0.62, horizon: 0.42, lead: 0, fixX: RING_CX },
  ] });
  b.track({ id: "flume", x0: h(335), x1: h(416), y0: h(70), y1: h(104), when: "ride:flume", keys: [
    { x: h(335), zoom: 0.72, anchor: 0.5, horizon: 0.42, lead: 0.08 },
    { x: h(416), zoom: 0.72, anchor: 0.5, horizon: 0.42, lead: 0.08 },
  ] });
}
