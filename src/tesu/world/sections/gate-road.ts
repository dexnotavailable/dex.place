// Gate Road (GDK A.3): a short ridge road from Kagami's shore to the hall's forecourt.
// Two framed gates 4 H apart (a ryōbu torii, a paifang), the viewing terrace, Pilgrims' Leap,
// then three gates tied by lantern ropes (torii-1021: thinned from three and six, Dex: "make the
// tori gates more sparse"). Terrain grammar: a band, a thin natural ridge with open air beneath,
// carried on three karst pillars that stand on Shiraito's terraces far below.
//
// This section lays the road, its rock and its pillars; the gates, rails and the terrace
// furniture are their own pieces (art/painters/gates.ts) placed by the opening.

import { h } from "../../config.ts";
import type { WorldBuilder } from "../build.ts";
import { threadGroups, type WallP } from "../../art/library/opening/wall.ts";
import { gateFeet, type GateP } from "../../art/library/opening/gates.ts";
import { DIAGONAL, GATE_XS, HALL_DOOR_X, JETTY_X1, LEAP_X, TERRACE_X0, TERRACE_X1, TUNNEL_GATE_XS, TUNNEL_XS, sampleCurve, yOn } from "./common.ts";
import { seedAt, seedNow } from "./kagami-place.ts";

/** The road surface, world px, from the jetty's end to the hall door. */
export const ROAD = [
  JETTY_X1, h(62.0), h(110.6), h(61.9), h(112.6), h(61.4), GATE_XS[0]!, h(60.85), h(117), h(60.45), GATE_XS[1]!, h(60.1),
  h(121), h(59.8), GATE_XS[2]!, h(59.5), TERRACE_X0, h(59.3), TERRACE_X1, h(59.3),
  LEAP_X + h(0.6), h(59.3),
  TUNNEL_XS[0]!, h(59.15), TUNNEL_XS[1]!, h(58.85), TUNNEL_XS[2]!, h(58.55), TUNNEL_XS[3]!, h(58.25), TUNNEL_XS[4]!, h(57.95), TUNNEL_XS[5]!, h(57.65),
  h(143.4), h(57.3), HALL_DOOR_X + h(0.4), h(57.2),
];

/** The road's three stone-arch spans (op.arch, z -2), west to east. */
export const ARCH_DEFS = [
  // Span 1: Kagami east cliff (109.6 H) -> Pillar 1 (120.0 H)
  { x0: h(110.2), x1: h(118.2), padL: h(2.8), padR: h(2.6), crownY: h(62.4), springY: h(66.1), botY: h(74.5), ring: 54, soffit: 13, seed: 7919 * 6101 },
  // Span 2: Pillar 1 (120.0 H) -> Pillar 2 (136.0 H)
  { x0: h(121.6), x1: h(134.2), padL: h(2.6), padR: h(2.6), crownY: h(60.95), springY: h(66.8), botY: h(76.5), ring: 64, soffit: 15, seed: 7919 * 6102 },
  // Span 3: Pillar 2 (136.0 H) -> Ink Palace west cliff abutment (144.3..148.4 H), completing its
  // full curved eastern stone arch & weathered ashlar springer cleanly into the sloped palace massif!
  { x0: h(137.4), x1: h(144.6), padL: h(2.6), padR: h(3.2), crownY: h(59.35), springY: h(64.0), botY: h(75.5), ring: 58, soffit: 15, seed: 7919 * 6103 },
] as const;

/** How far a pillar's rock stands off an arch ring's extrados (px): the ring's own blocks reach up to 10 past `ring`. */
export const RING_GAP = 8;

/**
 * The world x of a span's ring extrados at height y, on its east end (side 1) or west end (side -1), padded by the
 * reach of its blocks; null above the ring. (critic r6 #6) A pillar beside the span keeps its rock off the ring
 * there, so the ring shows whole down to its springing instead of being sliced by the pillar's straight flank.
 */
export function ringExtrados(a: (typeof ARCH_DEFS)[number], y: number, side: 1 | -1): number | null {
  const cx = (a.x0 + a.x1) / 2, rx = (a.x1 - a.x0) / 2, ry = a.springY - a.crownY;
  const R = 1 + (a.ring + 10) / ((rx + ry) / 2);
  const ey = Math.min(0, (y - a.springY) / ry);
  return R * R - ey * ey <= 0 ? null : cx + side * rx * Math.sqrt(R * R - ey * ey);
}

/** The world y of a span's ring extrados (the top of its blocks, padded as ringExtrados pads them) over x; null off it. */
export function ringTop(a: (typeof ARCH_DEFS)[number], x: number): number | null {
  const cx = (a.x0 + a.x1) / 2, rx = (a.x1 - a.x0) / 2, ry = a.springY - a.crownY;
  const R = 1 + (a.ring + 10) / ((rx + ry) / 2);
  const u = (x - cx) / (rx * R);
  return Math.abs(u) >= 1 ? null : a.springY - ry * R * Math.sqrt(1 - u * u);
}

/** Shiraito's diagonal (て's long stroke down and left), sampled from the map. */
export const DIAG = sampleCurve(DIAGONAL, 48);

export function gateRoad(b: WorldBuilder): void {
  const leap0 = LEAP_X - h(0.6), leap1 = LEAP_X + h(0.6);
  const roadA: number[] = [], roadC: number[] = [];
  for (let i = 0; i < ROAD.length; i += 2) {
    const x = ROAD[i]!, y = ROAD[i + 1]!;
    if (x < leap0) roadA.push(x, y);
    if (x > leap1) roadC.push(x, y);
  }
  roadA.push(leap0, h(59.3));
  roadC.unshift(leap1, h(59.3));
  const yL = h(59.3);
  // collision: two solid stretches of road, and Pilgrims' Leap as a plank you can drop through
  b.walk(roadA, { surface: "stone", depth: h(2.6), name: "gate-road" });
  b.walk([leap0, yL, leap1, yL], { surface: "wood", oneWay: true, name: "pilgrims-leap" });
  b.walk(roadC, { surface: "stone", depth: h(2.6), name: "gate-tunnel" });

  // the ridge's rock under the road (art: env-opening): a natural rocky roadbed lip draping smoothly
  // over the stone-arch viaducts (op.arch at z -2), thickening into craggy rock haunches where it
  // meets the three massive karst pillars and the gorge cliffs
  const PILLARS = [h(120), h(136), h(151.5)];
  const under = (x: number): number => {
    let dp = Infinity;
    for (const px of [...PILLARS, JETTY_X1 - h(1.5)]) dp = Math.min(dp, Math.abs(x - px));
    const arch = Math.max(0, dp - h(1.8));
    return h(0.88) + h(2.5) * Math.exp(-arch / h(1.7)) + h(0.22) * Math.sin(x / h(2.1));
  };
  const band = (pts: number[], x0: number, x1: number): void => {
    const top: number[] = [];
    for (let i = 0; i < pts.length; i += 2) top.push(pts[i]!, pts[i + 1]!);
    const bottom: number[] = [];
    // (critic r7 #2: "the second pillar still eats the arch to its right") the haunch thickening over each pillar
    // stops short of the rings beside it: over a span its foot stays above the ring's extrados (the crag drapes
    // down to the ring, never across it), so the ring shows whole from crown to springing on every leg
    for (let x = x1; x >= x0; x -= h(0.6)) {
      let y = yOn(pts, x) + under(x);
      for (const a of ARCH_DEFS) {
        const t = ringTop(a, x);
        if (t !== null) y = Math.min(y, Math.max(yOn(pts, x) + h(0.5), t - RING_GAP));
      }
      bottom.push(x, y);
    }
    bottom.push(x0, yOn(pts, x0) + h(0.8));
    // Round 78 (#1130 item 4 / Pass 3): Keep `{ z: 0 }` (arch-seam.test.mjs invariant) + `joinL: h(0.8)` & start roadA at JETTY_X1 + h(0.05) so brown cap never pokes under wooden jetty!
    const isWestJoin = x0 < leap0;
    b.piece("play", "op.rock", 0, 0, { top, bottom, cap: "path", capH: 9, rough: 11, teeth: 0.45, veg: 0.65, fadeY: h(70), fadeH: h(8), ...(isWestJoin ? { joinL: h(0.8) } : {}) }, { z: 0 });
  };
  band(roadA, JETTY_X1 + h(0.05), leap0);
  band(roadC, leap1, HALL_DOOR_X + h(0.4));
  // the leap's plank (its prayer-flag pole comes with the terrace furniture)
  b.piece("play", "op.plank", leap0 - h(0.3), yL, { w: leap1 - leap0 + h(0.6) }, { z: 2 });
  // Pilgrims' Leap: a bamboo pole lashed at the plank's end, prayer flags strung back to the rail
  b.sprite({ id: "leap-flags", plane: "play", kind: "op.flags", x: leap1 + h(0.15), y: yL, p: { h: 150, dx: -h(1.7), dy: 92, n: 8 }, frames: 4, fps: 6 });

  // three asymmetrical sculpted karst monolith pillars carrying the stone-arch viaducts (z -1, in
  // front of op.arch at z -2 so every arch springer anchors cleanly inside solid craggy rock)
  ([[h(117.7), h(122.3), 1], [h(133.6), h(138.4), 2], [h(148.6), h(153.8), 3]] as const).forEach(([x0, x1, k]) => {
    const topY = yOn(ROAD, (x0 + x1) / 2) + h(1.1);
    const footY = yOn(DIAG, (x0 + x1) / 2) + h(1.4);
    const cx = (x0 + x1) / 2, half = (x1 - x0) / 2;
    const lean = (k % 2 ? 1 : -1) * h(0.38);
    const n = 20;
    const widthAt = (u: number, side: number): number => {
      // broad flaring capital at u < 0.22 gripping the arch springers, organic stepped karst ledges below
      const capital = 0.28 * Math.exp(-((u / 0.16) ** 2));
      const w = 1 + capital - 0.18 * Math.exp(-(((u - 0.38) / 0.15) ** 2)) + 0.18 * Math.exp(-(((u - 0.65 - 0.06 * side) / 0.13) ** 2)) + 0.38 * Math.max(0, u - 0.78) / 0.22;
      return half * w * (1 + 0.09 * Math.sin(u * 15 + k * 2.4 + side * 1.9) + 0.06 * Math.sin(u * 37 + k * 1.3));
    };
    const shoulder = (u: number): number => (k === 1 ? -1 : k === 2 ? 1 : -1) * h(0.85) * Math.max(0, 1 - Math.abs(u - (k === 1 ? 0.44 : 0.52)) / 0.24);
    const at = (u: number): [number, number, number] => {
      const y = topY + h(0.9) + (footY - topY - h(0.9)) * u;
      const c = cx + lean * Math.sin(u * Math.PI * 0.9);
      return [c + widthAt(u, 1) + Math.max(0, shoulder(u)), c - widthAt(u, -1) + Math.min(0, shoulder(u)), y];
    };
    const top = [x0 - h(1.4), topY, x0 + half * 0.55, topY - h(0.3), x1 - half * 0.55, topY - h(0.25), x1 + h(1.4), topY];
    // (critic r6 #6: "a ruler-straight vertical edge" cut the arch rings) the spans either side spring from this
    // pillar: above a span's springing its flank stands off the ring's extrados, so the ring shows whole, and under
    // the ring's foot (the span's own masonry pier going on down) the rock flares back out to its full width
    const spanL = k === 1 ? ARCH_DEFS[0] : k === 2 ? ARCH_DEFS[1] : null;
    const spanR = k === 1 ? ARCH_DEFS[1] : k === 2 ? ARCH_DEFS[2] : null;
    const y0 = topY + h(0.9), uOf = (y: number): number => (y - y0) / (footY - y0);
    const side = (pick: 0 | 1, span: (typeof ARCH_DEFS)[number] | null): number[] => {
      // one flank, top to bottom, as [x, y] pairs
      const out: number[] = [];
      if (!span) { for (let i = 0; i <= n; i++) { const q = at(i / n); out.push(q[pick], q[2]); } return out; }
      const foot = span.springY + h(1.7);
      for (let y = y0; y < foot; y += 6) {
        const x = at(uOf(y))[pick], e = ringExtrados(span, y, pick === 0 ? -1 : 1)!;
        const off = pick === 0 ? Math.min(x, e - RING_GAP) : Math.max(x, e + RING_GAP);
        // the flare: off the ring down to the springing, then easing out to the pillar's own flank
        const t = Math.min(1, Math.max(0, (y - span.springY) / (foot - span.springY)));
        out.push(off + (x - off) * t * t, y);
      }
      for (let i = 0; i <= n; i++) { const q = at(i / n); if (q[2] >= foot) out.push(q[pick], q[2]); }
      return out;
    };
    const outlineBottom: number[] = [x1 + h(0.9), topY + h(0.6), ...side(0, spanR)];
    const left = side(1, spanL);
    for (let i = left.length - 2; i >= 0; i -= 2) outlineBottom.push(left[i]!, left[i + 1]!);
    outlineBottom.push(x0 - h(0.9), topY + h(0.6));
    b.piece("play", "op.rock", 0, 0, { top, bottom: outlineBottom, cap: "bare", rough: 20, teeth: 0.35, veg: 0.62, shade: 0.24, fadeY: h(72), fadeH: h(9) }, { z: -1 });
  });

  // Shiraito's diagonal, laid rough for now (a band on a background cliff): the ground the
  // leap and the hall's back gallery drop you onto. Its art comes with Shiraito.
  const d0 = h(98), d1 = h(170);
  // (exactly from d0 to d1, so it meets Shiraito's village at its foot and the Prow Stair at its top)
  const diag: number[] = [d0, yOn(DIAG, d0)];
  for (let i = 0; i < DIAG.length; i += 2) if (DIAG[i]! > d0 + 4 && DIAG[i]! < d1 - 4) diag.push(DIAG[i]!, DIAG[i + 1]!);
  diag.push(d1, yOn(DIAG, d1));
  b.walk(diag, { surface: "earth", depth: h(4), name: "shiraito" });
  // (its rock ledges and plank walks are Shiraito's: sections/shiraito.ts)
  // its top end meets the Prow Stair, its foot Shiraito's village (sections/shiraito.ts)
  // (below the diagonal is Hoài Phố: sections/hoaipho.ts)

  // behind the band: Shiraito's great wall below the road's lip, a hundred thread falls
  // pouring down it into the valley's mist (P3; art: env-opening)
  const r3 = 0.62;
  const wallP: WallP = {
    w: h(90) * r3, h: h(90) * r3, falls: 1.7, fadeY: h(80) * r3, fadeH: h(10) * r3,
    // (east of the hall its top sinks away under the prow, out of the court's frames; it reaches
    // down to Shiraito's terraces, the valley's mist lying across it in the opening's frames)
    // Round 79 (W-HUNT-79-04D): Raise west lip start (`h(0.45) * r3`) so Shiraito's western cascade crest emerges
    // from a mossy cliff rim instead of a sharp mid-air horizontal cut!
    lip: [0, h(0.45) * r3, h(10) * r3, h(0.4) * r3, h(30) * r3, -h(0.4) * r3, h(50) * r3, 0, h(62) * r3, h(6) * r3, h(75) * r3, h(30) * r3, h(90) * r3, h(60) * r3],
    // (loop r028, Dex bug_01) the west veil lands in Kagami's surface
    land: [0, h(1.25) * r3, Math.round(h(3) * r3) + 1],
  };
  const wall = b.piece("back", "op.wall", h(110.5), h(59.6), wallP as unknown as Record<string, unknown>, { z: 2 });
  // the threads flow (12 fps over four frames): one sprite per small group of them
  // (animated over the upper part, where the frames look; lower down the plate's threads go on)
  threadGroups(wallP, wall.seed, 120).forEach(([from, to], i) => {
    b.sprite({ id: `shiraito-flow-${i}`, plane: "back", kind: "op.falls", x: h(110.5), y: h(59.6), p: { ...wallP, wallSeed: wall.seed, from, to, flowH: Math.round(h(16) * r3) }, frames: 4, fps: 12 });
  });
  // Round 79/84 Pass 3 (W-HUNT-84-03): Seat hazed (`fade: 0.26`) NB3 mossy cool-slate cascade lip solidly
  // ON op.wall's western cliff brow (`x = h(111.18), y = h(60.22)`, zero left overhang, matching back-plane haze!)
  // and retire bright-white `shiraito-west-lip-mist` blob (hidden:true keeps exact seed slot!).
  b.sprite({
    id: "eastcove-cascade-lip-art", plane: "back", kind: "frames",
    x: h(111.18), y: h(60.22), fade: 0.26,
    p: { sets: [{ level: 1.0, base: "/art/parts/eastcove-cascade-lip/" }], reach: 200 },
    frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 3592,
  });
  b.sprite({
    id: "shiraito-west-lip-mist", plane: "back", kind: "sky.fallsmist",
    x: h(111.15), y: h(59.6) + h(0.65), p: { w: 74, h: 28 },
    frames: 6, fps: 7, hidden: true, reflect: false, seed: 7919 * 3590,
  });

  // mist fills Shiraito's valley below the road: one bank over the wall's foot, one over the
  // feet of the road's pillars, the palace massif and the plateau's cliff (masses dissolve cleanly)
  b.mist({ x0: h(96), x1: h(200), y: h(73), half: h(6.5), rate: 0.66, after: "back", density: 0.92 });
  b.mist({ x0: h(40), x1: h(200), y: h(79), half: h(8.5), rate: 1, after: "play", density: 0.9 });
  // Round 85 (W-HUNT-85-01): Extend luminous Unkai valley mist floor cleanly beneath Kagami 0.25x vista (y=86.5 H,
  // strictly above Shiraito village 126 H!) so 01g's bottom 55px dissolves organically instead of clipping cliffwall!
  b.mist({ x0: h(30), x1: h(122), y: h(86.5), half: h(10.5), rate: 1, after: "play", density: 0.94 });

  // --- the gates (torii-1021, Dex 10-21: "make the tori gates more sparse"; common.ts ROAD_GATE_XS):
  // two framed gates, then three tied by lantern ropes. Seen side-on (they stand across the road):
  // the near pillar on the front plane, in front of her (round 7; `key` keeps the two pieces'
  // weathering the same); the ryōbu torii at the road's threshold braced fore and aft by legs, the
  // paifang after it braced by raking struts; the tunnel's three plain and a little lower
  // (the fence leaves room for every foot the gates stand on: their pillars, legs and struts)
  const feet: [number, number][] = [];
  // (torii-1021) every gate keeps the seeds it had among the nine that stood here before, and the
  // counter goes on from where the nine left it, so the thinning reseeds nothing built after them
  // (the palace's lit bays, the court, the rocks)
  const NINE = [...GATE_XS, ...TUNNEL_XS], seed0 = seedNow(b);
  const gateAt = (x: number, p0: GateP): void => {
    seedAt(b, seed0 + 2 * NINE.indexOf(x));
    const y = yOn(ROAD, x);
    // (round 7, the integration) the road's slope under its outer feet (a ryōbu's legs, a paifang's
    // struts), so they stand on the climbing road instead of on the level of the gate's middle;
    // (torii-1021) and under the pillars' own stones (a plain torii's plinths), which floated over the
    // road on the downhill side and hung over its edge on the uphill side
    const reach = Math.max(1, ...gateFeet(p0).map(([dx, hw]) => (dx ? Math.abs(dx) : hw)));
    // Round 73 Pass 3 (Dex #1030 override): Restore classic 2.5D walk-through `op.gate` portals (true play+front
    // twin-pillar depth, slender crimson/jade silhouette, slope-hugging stone plinths, live swaying bells & lanterns!)
    const p: GateP = { ...p0, ground: [(y - yOn(ROAD, x - reach)) / reach, (yOn(ROAD, x + reach) - y) / reach] };
    b.piece("play", "op.gate", x, y + 2, { ...p, key: x }, { z: 6 });
    b.piece("front", "op.gate", x, y + 2, { ...p, key: x, part: "front" }, { z: 1 });
    for (const [dx, hw] of gateFeet(p)) feet.push([x + dx, hw]);
  };
  gateAt(GATE_XS[0]!, { kind: "torii", span: h(2.6), h: h(2.9), legs: true });
  b.sprite({
    id: "gate-art-ryobu", plane: "front", kind: "frames",
    x: GATE_XS[0]!, y: yOn(ROAD, GATE_XS[0]!) + 5,
    p: { sets: [{ level: 1.0, base: "/art/parts/gateroad-ryobu-torii/" }], reach: 420 },
    frames: 1, fps: 1, frame: 0, hidden: true, reflect: false, seed: 7919 * 6150,
  });
  b.sprite({ id: "gate-life-ryobu", plane: "front", kind: "op.gatelife", x: GATE_XS[0]!, y: yOn(ROAD, GATE_XS[0]!) + 2, p: { kind: "torii", span: h(2.6), h: h(2.9), legs: true, key: GATE_XS[0]!, phase: 0.05 }, frames: 8, fps: 6, reflect: false, seed: 7919 * 7840 });
  gateAt(GATE_XS[1]!, { kind: "paifang", span: h(2.8), h: h(3.1) });
  b.sprite({
    id: "gate-art-paifang", plane: "front", kind: "frames",
    x: GATE_XS[1]!, y: yOn(ROAD, GATE_XS[1]!) + 5,
    p: { sets: [{ level: 1.0, base: "/art/parts/gateroad-paifang/" }], reach: 460 },
    frames: 1, fps: 1, frame: 0, hidden: true, reflect: false, seed: 7919 * 6151,
  });
  b.sprite({ id: "gate-life-paifang", plane: "front", kind: "op.gatelife", x: GATE_XS[1]!, y: yOn(ROAD, GATE_XS[1]!) + 2, p: { kind: "paifang", span: h(2.8), h: h(3.1), key: GATE_XS[1]!, phase: 0.38 }, frames: 8, fps: 6, reflect: false, seed: 7919 * 7841 });
  b.sprite({ id: "gate-paifang-bell-w", plane: "front", kind: "op.eavebell", x: GATE_XS[1]! - 69, y: yOn(ROAD, GATE_XS[1]!) + 2 - 280, p: { phase: 0.16, dir: -1 }, frames: 8, fps: 5, reflect: false, seed: 7919 * 6135 });
  b.sprite({ id: "gate-paifang-bell-e", plane: "front", kind: "op.eavebell", x: GATE_XS[1]! + 68, y: yOn(ROAD, GATE_XS[1]!) + 2 - 280, p: { phase: 0.64, dir: 1 }, frames: 8, fps: 5, reflect: false, seed: 7919 * 6136 });
  // Round 70/72 (Dex #1004 Bottom-Seam Parity): `under: true` seats both NB3 cliffside pines cleanly BEHIND
  // op.rock's stone road lip & solid cliffcorbels so ZERO flat bottom seam pastes on top of the road/cliff!
  b.sprite({
    id: "gate-pine-west", plane: "play", under: true, kind: "frames",
    x: h(111.50), y: yOn(ROAD, h(111.50)) + 24,
    p: { sets: [{ level: 1.0, base: "/art/parts/gateroad-cliff-pine/" }], reach: 380 },
    frames: 1, fps: 1, frame: 0, flip: false, reflect: false, seed: 7919 * 6128,
  });
  b.sprite({
    id: "gate-pine-terrace", plane: "play", under: true, kind: "frames",
    x: h(131.65), y: yOn(ROAD, h(131.65)) + 20,
    p: { sets: [{ level: 1.0, base: "/art/parts/gateroad-cliff-pine/" }], reach: 380 },
    frames: 1, fps: 1, frame: 0, flip: true, reflect: false, seed: 7919 * 6129,
  });
  // (the tunnel's gates tied into one way through by live 8-frame swaying paper lantern garlands & live pillar lanterns!)
  TUNNEL_GATE_XS.forEach((x, i) => {
    const next = TUNNEL_GATE_XS[i + 1];
    const garlandVec = next !== undefined ? ([next - x, yOn(ROAD, next) - yOn(ROAD, x)] as [number, number]) : undefined;
    gateAt(x, { kind: "torii", span: h(2.1), h: h(3.12), pw: 26, noLantern: true, ...(garlandVec ? { garland: garlandVec, noGarland: true } : {}) });
    b.sprite({
      id: `gate-art-tunnel-${i}`, plane: "front", kind: "frames",
      x, y: yOn(ROAD, x) + 5,
      p: { sets: [{ level: 1.0, base: "/art/parts/gateroad-tunnel-torii/" }], reach: 400 },
      frames: 1, fps: 1, frame: 0, hidden: true, reflect: false, seed: 7919 * (6152 + i),
    });
    b.sprite({ id: `gate-life-tunnel-${i}`, plane: "front", kind: "op.gatelife", x, y: yOn(ROAD, x) + 2, p: { kind: "torii", span: h(2.1), h: h(3.12), pw: 26, hasGarland: Boolean(garlandVec), key: x, phase: (i * 0.31) % 1 }, frames: 8, fps: 6, reflect: false, seed: 7919 * (7842 + i) });
    if (garlandVec) {
      b.sprite({ id: `gate-garland-${i}`, plane: "play", kind: "op.gategarland", x, y: yOn(ROAD, x) + 2, p: { h: h(3.12), pw: 26, to: garlandVec }, frames: 8, fps: 6, reflect: false, seed: 7919 * (7640 + i) });
    }
  });
  seedAt(b, seed0 + 2 * NINE.length);

  // the road's fence in front of her (round 7: rough stone posts and a straw rope), everywhere
  // except at Pilgrims' Leap
  const railPts = (x0: number, x1: number): number[] => {
    const out: number[] = [];
    for (let x = x0; x <= x1; x += h(0.5)) out.push(x, yOn(ROAD, x) + 3);
    return out;
  };
  // Round 68 + Round 69 (W-HUNT-69-01): Move gorge-side stone fence (`op.rail`) to `play` (z: 2, behind Zhusha,
  // Terrace bench z: 3 & barrels) so 50 stone posts never block her boots/torso; start west cleanly at h(112.4)
  // east of gate-pine-west and stop east at h(141.3) west of Watchtower's lit arched doorway!
  const railBreaks: [number, number][] = [...feet, [h(142.2), 26]];
  b.piece("play", "op.rail", 0, 0, { pts: railPts(h(112.4), leap0 - h(0.2)), h: 50, every: 56, breaks: railBreaks }, { z: 2 });
  b.piece("play", "op.rail", 0, 0, { pts: railPts(leap1 + h(0.2), h(141.3)), h: 50, every: 56, breaks: railBreaks }, { z: 2 });
  // the viewing terrace (art: env-opening): a paved platform on a cut-stone face built out
  // over the rock; great cliff pines lean out over the valley from the road's lip (one before
  // the gates, one between the terrace and the tunnel); bamboo at the forecourt
  b.piece("play", "op.terrace", TERRACE_X0 - h(0.5), h(59.3), { w: TERRACE_X1 - TERRACE_X0 + h(1), depth: h(1.3) }, { z: 1 });
  // Round 51 W30 + Round 68: Ground both Gate Road cliffside pines onto solid weathered limestone cliff corbels
  // & mossy root-cradling karst boulders (0px floating roots, 0px bridge-rail clash; exact seedAt parity preserved!)
  // Round 51 W30 + Round 68 + Round 71 (W-HUNT-71-02): `solid: true` strips the 4x4 black Bayer checkerboard root skirt!
  // Round 74 (W-HUNT-74-05 #2): Both NB3 cliffside pines are mounted `under: true` deeply tucked into `op.rock`'s
  // real bedrock — retire polygonal `cliffcorbel` stickers via `minLevel: 99` (keeps exact seeds & buttress.test.mjs W47/W50 green!)
  const gatePineSeed0 = seedNow(b);
  b.piece("play", "cliffcorbel", h(111.50), yOn(ROAD, h(111.50)) + 28, { w: 122, h: 38, solid: true }, { z: 1.5, minLevel: 99, seed: 7919 * 6130 });
  b.piece("play", "cliffcorbel", h(131.65), yOn(ROAD, h(131.65)) + 24, { w: 104, h: 32, solid: true }, { z: 1.5, minLevel: 99, seed: 7919 * 6131 });
  seedAt(b, gatePineSeed0 + 2);
  // Round 78 (#1130 item 1): Retire pale beige play-dough op.heap blobs (`minLevel: 99`, exact seed 7919 * 3061 preserved)
  // that washed over Zhusha's boots, Great East Pine roots & Gate Road paving at 110.7 H!
  b.piece("play", "op.heap", h(110.7), yOn(ROAD, h(111.05)) + 5, {
    w: 70, plan: [[0, 0.3, 13, 0.35], [0.22, 0.6, 22, 0.55], [0.52, 0.84, 10, 0.8], [0.76, 1.04, 17, 0.45]], haze: 0.15,
  }, { z: 0.5, minLevel: 99, seed: 7919 * 3061 });
  // (forecourt-bamboo moved to sections/palace.ts right after palace-terrace-seam so its grounded
  // mossy roots rest cleanly on the flagstone ledge while tucked behind palace-wing-w's eaves)
  // Round 81 (W-HUNT-81-05): Retire procedural `op.bench` via minLevel:99 & mount fine-1:1 NB3 `terrace-stone-bench`!
  b.piece("play", "op.bench", TERRACE_X0 + h(0.6), h(59.3), { w: h(1.5) }, { z: 3, minLevel: 99 });
  b.sprite({
    id: "gateroad-terrace-bench-nb3", plane: "play", kind: "frames",
    x: Math.round(TERRACE_X0 + h(0.6) + h(0.75)), y: h(59.3),
    p: { sets: [{ level: 1.0, base: "/art/parts/terrace-stone-bench/" }], reach: 180 },
    frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 8144,
  });
  // (the barrels break: cosmetic, back when she has gone; a crate with a jar on it, the support rule's example)
  // Round 83 (W-HUNT-83-03): Upgrade intact prop sprites to crisp fine-1:1 NB3 art while keeping breakable Props
  // hitboxes, shatter chunks, flash-white & support-rule gravity 100% intact!
  b.prop({ id: "terrace-barrel-1", kind: "op.barrel", p: { h: 40, ladle: true }, x: TERRACE_X1 - h(1.6), y: h(59.3), cls: "cosmetic", material: "wood", pieces: 5 });
  b.prop({ id: "terrace-barrel-2", kind: "op.barrel", p: { h: 36 }, x: TERRACE_X1 - h(1.1), y: h(59.3), cls: "cosmetic", material: "wood", pieces: 5 });
  // Round 72/73 (W-HUNT-72-05 / W-HUNT-73-02c): Weathered timber `op.crate` with cool-stone contact shadow (`stone: true`, zero brown plank smudge!)
  b.prop({ id: "terrace-crate", kind: "op.crate", p: { w: 40, h: 34, stone: true }, x: TERRACE_X1 - h(0.5), y: h(59.3), cls: "cosmetic", material: "wood", pieces: 5 });
  b.prop({ id: "terrace-jar", kind: "jar", p: { h: 26, glaze: "celadon" }, x: TERRACE_X1 - h(0.5), y: h(59.3) - 34, cls: "cosmetic", material: "clay", on: "terrace-crate" });
  for (const [pid, base, reach, flip] of [
    ["terrace-barrel-1", "/art/parts/terrace-supply-barrel/", 80, false],
    ["terrace-barrel-2", "/art/parts/terrace-supply-barrel/", 80, true],
    ["terrace-crate", "/art/parts/terrace-supply-crate/", 64, false],
    ["terrace-jar", "/art/parts/terrace-celadon-jar/", 64, false],
  ] as const) {
    const sp = b.def.sprites.find((s) => s.id === `prop:${pid}`);
    if (sp) {
      sp.kind = "frames";
      sp.p = { sets: [{ level: 1.0, base }], reach };
      if (flip) sp.flip = true;
    }
  }

  // Three integrated plate-baked stone-arch viaducts (op.arch at z -2, behind the z -1 karst
  // pillars and z 0 road/cliff rock so every arch springer anchors seamlessly into solid bedrock
  // with zero floating feet, zero sticker cut-outs, and exact conformity to the climbing ROAD slope)
  const roadSlice = (x0: number, x1: number): number[] => {
    const out: number[] = [];
    for (let x = x0; x <= x1; x += h(1.0)) out.push(x, yOn(ROAD, x) + h(0.35));
    if (out[out.length - 2] !== x1) out.push(x1, yOn(ROAD, x1) + h(0.35));
    return out;
  };
  for (const a of ARCH_DEFS) {
    b.piece("play", "op.arch", 0, 0, {
      x0: a.x0, x1: a.x1, padL: a.padL, padR: a.padR,
      top: roadSlice(a.x0 - a.padL, a.x1 + a.padR),
      crownY: a.crownY, springY: a.springY, botY: a.botY,
      ring: a.ring, soffit: a.soffit, veg: 0.58, fadeY: h(71), fadeH: h(9),
    }, { z: -2, reflect: false, seed: a.seed });
  }
  // Round 40 W19: live parallax-locked cascade spray mist plumes + draped mossy arch-soffit vines where
  // Gate Road Span 2's stone viaduct culvert releases op.wall Veils 2 & 3 (explicit seeds -> 0 reseed!)
  b.sprite({ id: "gate-arch-spray-w", plane: "back", kind: "cascadespray", x: h(122.95), y: h(63.6), p: { w: 46, h: 96, phase: 0.7, haze: true }, frames: 6, fps: 8, reflect: false, seed: 7919 * 6120 });
  b.sprite({ id: "gate-arch-spray-e", plane: "back", kind: "cascadespray", x: h(129.58), y: h(63.0), p: { w: 38, h: 88, phase: 2.9, haze: true }, frames: 6, fps: 8, reflect: false, seed: 7919 * 6121 });
  b.sprite({ id: "gate-span2-vines-w", plane: "play", kind: "swayvine", x: h(125.6), y: h(61.35), p: { w: 68, h: 38, count: 3, phase: 0.5 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 6122 });
  b.sprite({ id: "gate-span2-vines-e", plane: "play", kind: "swayvine", x: h(129.8), y: h(61.22), p: { w: 64, h: 36, count: 3, phase: 2.3 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 6123 });
  // Round 45 W24: Gate Road western masonry climb (Span 1 arch, 110.2..118.2 H) hanging arch-soffit moss vines,
  // chiseled karst abutment corbel rockwork & gentle rising Kagami East Cove mist (explicit seeds -> 0 reseed!)
  b.sprite({ id: "gate-span1-vines-w", plane: "play", kind: "swayvine", x: h(112.65), y: h(62.58), p: { w: 62, h: 38, count: 3, phase: 1.1 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 6124 });
  b.sprite({ id: "gate-span1-vines-e", plane: "play", kind: "swayvine", x: h(115.75), y: h(62.58), p: { w: 62, h: 40, count: 3, phase: 3.4 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 6125 });
  b.sprite({ id: "gate-span1-cove-mist", plane: "back", kind: "cascadespray", x: h(113.8), y: h(64.4), p: { w: 62, h: 96, phase: 1.8, haze: true, deckMist: true }, frames: 6, fps: 6, reflect: false, seed: 7919 * 6126 });
  b.sprite({ id: "gate-span1-corbel-w", plane: "play", kind: "cliffcorbel", x: h(109.75), y: h(63.55), p: { w: 112, h: 36 }, frames: 1, fps: 1, reflect: false, seed: 7919 * 6127 });
  // Round 55 W34: swaying alpine hanging vines draping naturally from Gate Road Span 1 crown & Span 2 stone spandrel shoulders (0px walk/lantern obstruction!)
  b.sprite({ id: "gate-span1-crown-vines", plane: "play", kind: "swayvine", x: h(114.2), y: h(62.25), p: { w: 66, h: 36, count: 3, phase: 2.0 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 6132 });
  b.sprite({ id: "gate-span2-spandrel-vines-w", plane: "play", kind: "swayvine", x: h(123.35), y: h(62.20), p: { w: 68, h: 42, count: 3, phase: 0.9 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 6133 });
  b.sprite({ id: "gate-span2-spandrel-vines-e", plane: "play", kind: "swayvine", x: h(132.25), y: h(62.05), p: { w: 68, h: 40, count: 3, phase: 3.7 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 6134 });
  // Round 56 W35: swaying alpine hanging vines draping cleanly beneath Gate Road Span 3's curved stone arch soffit approaching the Watchtower (0px road/Watchtower obstruction!)
  b.sprite({ id: "gate-span3-vines-w", plane: "play", kind: "swayvine", x: h(140.05), y: h(59.46), p: { w: 66, h: 46, count: 3, phase: 0.7 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 6137 });
  b.sprite({ id: "gate-span3-vines-e", plane: "play", kind: "swayvine", x: h(142.55), y: h(59.72), p: { w: 66, h: 46, count: 3, phase: 2.9 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 6138 });
  // Round 64 W43: Natural swaying alpine cliff vines draping from Gate Road Span 1 & Span 2 karst monolith pillar haunches (strictly below walk deck, 0 P.ink, explicit seeds 7919 * 6144..6146 -> 0 reseed!)
  b.sprite({ id: "gate-pillar1-vines-w", plane: "play", kind: "swayvine", x: h(119.10), y: h(63.45), p: { w: 72, h: 46, count: 3, phase: 0.9 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 6144 });
  b.sprite({ id: "gate-pillar1-vines-e", plane: "play", kind: "swayvine", x: h(121.10), y: h(64.25), p: { w: 68, h: 44, count: 3, phase: 2.8 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 6145 });
  b.sprite({ id: "gate-pillar2-vines",   plane: "play", kind: "swayvine", x: h(136.10), y: h(62.25), p: { w: 78, h: 48, count: 3, phase: 4.5 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 6146 });
  // Round 67 W46: Swaying alpine cliff vines draping from Gate Road's viewing terrace underside & Span 3 eastern karst buttress (strictly below walk deck -> 0px walk/pine/gate obstruction; explicit seeds 7919 * 6147..6148!)
  b.sprite({ id: "gate-terrace-under-vines",  plane: "play", kind: "swayvine", x: h(126.40), y: h(60.65), p: { w: 82, h: 46, count: 3, phase: 1.5 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 6147 });
  b.sprite({ id: "gate-span3-buttress-vines", plane: "play", kind: "swayvine", x: h(144.45), y: h(61.10), p: { w: 70, h: 46, count: 3, phase: 3.9 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 6148 });
  // Round 58 W37: Swaying alpine meadow grass along Gate Road's green climbing cliff verge (5 organic
  // staggered tufts between gates, strictly clear of Pilgrims' Leap chasm, viewing terrace masonry &
  // scarlet gate posts; plane: "play", under: true behind Zhusha & op.rail, explicit seeds 7919 * 6139..6143!)
  const gateRoadMeadows: [number, number, number, number, number, number][] = [
    [113.0, 68, 17, 17, 2, 0.4],
    [117.0, 74, 18, 19, 2, 1.7],
    [121.6, 78, 18, 20, 3, 3.1],
    [132.8, 76, 17, 19, 2, 4.5],
    [137.6, 72, 17, 18, 2, 5.7],
  ];
  gateRoadMeadows.forEach(([xH, w, hh, blades, flowers, phase], i) => {
    const mx = h(xH);
    const my = yOn(ROAD, mx);
    const slope = (yOn(ROAD, mx + 24) - yOn(ROAD, mx - 24)) / 48;
    b.sprite({
      id: `gate-road-meadow-${i}`, plane: "play", under: true, kind: "alpinegrass",
      x: mx, y: my, p: { w, h: hh, blades, slope, flowers, phase },
      frames: 8, fps: 5, reflect: false, seed: 7919 * (6139 + i),
    });
  });

  b.spawn({ id: "gate-road", x: GATE_XS[0]! - h(1.5), y: yOn(ROAD, GATE_XS[0]! - h(1.5)), facing: 1 });
  b.spawn({ id: "terrace", x: (TERRACE_X0 + TERRACE_X1) / 2, y: h(59.3), facing: 1 });
  b.spawn({ id: "hall-door", x: HALL_DOOR_X - h(1.2), y: yOn(ROAD, HALL_DOOR_X - h(1.2)), facing: 1 });
  b.spawn({ id: "shiraito-top", x: h(150), y: yOn(DIAG, h(150)), facing: -1 });
  // (no "place" title banner on Gate Road: it is the opening corridor under the TESU title shot,
  // so omitting title avoids a bottom-left "GATE ROAD" clash over the cliff; Ink Palace still
  // announces arrival at the forecourt and gate-road remains a named place for placeAt / spawns)
  b.place({ id: "gate-road", name: "Gate Road", x0: JETTY_X1, x1: HALL_DOOR_X, spawn: "gate-road" });
}
