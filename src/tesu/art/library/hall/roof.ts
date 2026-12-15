// The roof over the play plane (the hall loop, round 2, W2-1: the round-1 roof was a flat lid of four
// colours). Seen from the floor through the incense air, the timber frame of the roof:
//
// - the great tie beam along the front, the lanterns' beam: the nearest, darkest, sharpest thing up here,
//   its painted panels each their own (long and short cartouches, a hung tablet, one flaked bare, iron
//   straps at the joints);
// - over it, at every bay, a transverse frame (the stacked beams of a tailiang roof): a bracket set on
//   the tie beam, then beam ends and the short struts between them stepping up to the ridge;
// - the purlins running along the hall on those frames, closer together the higher they go (the roof
//   pitching away from us up to the ridge), the rafters between them, the boards behind: each purlin
//   further off than the last, so each a step further into the air's haze (lighter, cooler, flatter);
// - lanterns on long cords from the lower purlins and two silk banners, in the haze;
// - the skylight high in it: only its small lattice against the sky; the day falls from it through the
//   roof space as a shaft of lit air over the timbers (round 4: the framed well read as a lit box).
//
// The frame's top edge in the entrance shot cuts through this structure (no flat band), and the light
// on it is the well's day on the faces turned to it plus the lanterns' warmth on the undersides near them.

import { definePainter } from "../../painter.ts";
import { P } from "../../palette.ts";
import { bayer4 } from "../../raster.ts";
import { M, LitField, SCREEN, clamp, face, grain, hash, mt, rect, tn, vnoise, type At, type Ramp } from "./kit.ts";
import { HALL_LIGHT } from "./lights.ts";
import { lut, tint } from "./tint.ts";

const H = 96;

export interface RoofP {
  w: number;
  /** The tie beam's underside above the floor and its depth (px). */
  beam: number;
  depth: number;
  /** The skylight: local x range. */
  sky: [number, number];
  /** How far up it is painted (px above the floor). */
  top: number;
  at?: At;
}

/** Purlins: [height above the floor in H, thickness in H, depth into the haze 0 near .. 1 far]. */
const PURLINS: [number, number, number][] = [
  [17.15, 0.3, 0.12], [18.15, 0.27, 0.3], [19.0, 0.24, 0.46], [19.72, 0.21, 0.6], [20.35, 0.19, 0.72], [20.9, 0.17, 0.82], [21.4, 0.15, 0.9], [21.85, 0.14, 0.96],
];
/** The ridge (H above the floor). */
const RIDGE = 22.3;
/** The bay of the transverse frames (H), lined up with the tie beam's joints. */
export const BAY = 4.6;

/** Timber in the haze: near (dark, warm, full contrast) to far (the cool air's mid violet). */
const NEAR: Ramp = [P.umber[1]!, P.umber[2]!, P.umber[3]!, P.umber[4]!, P.umber[5]!];
// (round 3, W2-7: the roof was the lightest large plane in hall-wide, L 44.5 against the bay's 35: the haze lifted the
// far timber to a mid violet) the far roof sinks into the dark instead, the shell the darkest thing in the room; only
// the well's day and the roof lanterns light it
const MID: Ramp = [P.mauve[2]!, P.mauve[3]!, P.mauve[4]!, P.dusk[5]!, P.dusk[6]!];
const FAR: Ramp = [P.dusk[3]!, P.dusk[4]!, P.dusk[5]!, P.dusk[5]!, P.dusk[6]!];

/** How much darker the roof is where the current pixel lies (set per pixel by the roof's pass). */
let dk = 0;

/** A step of timber at haze h (0 near .. 1 far) and value v (0 lit .. 1 dark). */
function wood(h: number, v0: number, X: number, Y: number): number {
  const v = v0 + dk;
  const r = h < 0.3 ? NEAR : h < 0.66 ? MID : FAR;
  // the far air also flattens: the value range shrinks toward its middle
  const vv = h < 0.66 ? v : 0.25 + v * 0.55;
  const pos = clamp(vv, 0, 1) * (r.length - 1);
  let i = Math.floor(pos);
  if (pos - i > 0.5 + (bayer4(X, Y) - 0.5) * 0.25) i++;
  return r[clamp(i, 0, r.length - 1)]!;
}

export const roof = definePainter<RoofP>("hall.roof", {
  bounds(p) {
    return [0, -p.top, p.w, -p.beam + 4];
  },
  paint(c, p) {
    const lfBeam = new LitField({ ...HALL_LIGHT, lights: HALL_LIGHT.lights.filter((l) => l.kind !== "shaft") }, p.at, 16);
    const b0 = -p.beam - p.depth, b1 = -p.beam;
    const [sx0, sx1] = p.sky;
    const sw = sx1 - sx0, scx = (sx0 + sx1) / 2;
    const wellTop = -19.5 * H, wellMouth = b0 - 0.08 * H;
    // how much of the well's day a point gets: faces near the well, falling off along the roof
    const dayAt = (lx: number, ly: number): number => {
      const dx = Math.abs(lx - scx) - sw / 2;
      const up = clamp((ly - wellTop) / (wellMouth - wellTop), 0, 1);
      return clamp(1 - Math.max(0, dx) / (2.6 * H), 0, 1) ** 2 * (0.45 + 0.55 * up);
    };
    const purlinAt = (hgt: number): [number, number, number] | undefined => PURLINS.find(([ph, th]) => hgt >= ph - th / 2 && hgt < ph + th / 2);
    // (round 2, second pass) the lanterns hung in the roof light the timber round them: the purlins' undersides
    // and the rafters near each warm a step or two, falling off across the roof (so the dark up here is lit
    // structure in places, not a field)
    const lants: [number, number, number, number][] = []; // [x, hook y, cord, k]
    for (const [o, k] of [[0.14, 2], [0.22, 1], [0.4, 3], [0.55, 2], [0.63, 1], [0.81, 3], [0.9, 2]] as const) {
      const lx = o * p.w + (hash(k, Math.round(o * 100), 5107) - 0.5) * H;
      if (lx > sx0 - 1.5 * H && lx < sx1 + 1.5 * H) continue;
      const hook = -PURLINS[k]![0] * H + PURLINS[k]![1] * H / 2;
      // never down in front of the tie beam (the nearest thing up here): the lantern stays in the roof over it
      const room = (b0 - 0.75 * H) - hook - 2 * (13 - 2 * Math.min(2, k)) - 6;
      lants.push([lx, hook, Math.max(8, Math.min((0.9 + hash(k, Math.round(o * 100) + 5, 5109) * 1.1) * H, room - hash(k, Math.round(o * 100), 5111) * 0.5 * H)), Math.min(2, k)]);
    }
    const glowAt = (lx: number, ly: number): number => {
      let g = 0;
      for (const [x, hook, cordL] of lants) {
        const cy = hook + cordL;
        const d = Math.hypot((lx - x) / (1.7 * H), (ly - cy) / (ly < cy ? 1.5 : 0.9) / H);
        if (d < 1) g = Math.max(g, (1 - d) ** 1.3);
      }
      return g;
    };
    rect(c, 0, -p.top, p.w, b1, (X, Y, lx, ly) => {
      const hgt = -ly / H;
      // --- the tie beam
      // (round 4, W2-e: lit by the shaft's own light field the beam under the skylight came out a ragged dark patch of
      // half-lit carving; the shaft's light lands only on the beam's top edge, hall-light.ts)
      if (ly >= b0) return tieBeam(X, Y, lx, (ly - b0) / p.depth, lfBeam.get(lx, ly).k, p.depth);
      // (round 3, W2-7) the roof grades darker away from the well and up toward the ridge: the shell ends darkest at
      // its top corners
      const fromWell = clamp((Math.abs(lx - scx) - 2.5 * H) / (9 * H), 0, 1);
      dk = fromWell * 0.22 + clamp((hgt - 18) / 4.5, 0, 1) * 0.12;
      // --- the skylight: only its small grid, high in the roof (round 4, W2-e: the framed well read as a lit box); the
      // roof's own timbers run on round it and under it, and the shaft of day falling from it is laid over them (below)
      {
        const v = well(lx, ly, sx0, sx1, wellTop, wellMouth);
        if (v) return v;
      }
      // --- the transverse frames at every bay: a bracket set on the tie beam, then beam ends and
      // struts stepping up to the ridge, each narrower than the one under it
      const bx = ((lx % (BAY * H)) + BAY * H) % (BAY * H);
      const fx = bx < BAY * H / 2 ? bx : bx - BAY * H; // from the frame's centre
      const haze = clamp((hgt - 16.4) / (RIDGE - 16.4), 0, 1);
      const frameBay = Math.abs(fx) < BAY * H * 0.25 ? Math.round(lx / (BAY * H)) : Math.floor(lx / (BAY * H));
      const fr = frame(X, Y, fx, hgt, haze, dayAt(lx, ly), frameBay);
      if (fr) return fr;
      // --- purlins: a lit underside lip, the body, a dark top where the rafters sit on it
      const pr = purlinAt(hgt);
      if (pr) {
        const [ph, th, hz] = pr;
        const t = (ph + th / 2 - hgt) / th; // 0 at its underside .. 1 at its top
        const day = dayAt(lx, ly);
        const lip = t < 0.22;
        const gl = glowAt(lx, ly);
        const v = (lip ? 0.15 - day * 0.15 - gl * 0.2 : t > 0.8 ? 0.95 : 0.55 - day * 0.3 - gl * 0.4 + grain(lx, ly, 5101, false) * 0.15);
        // a joint and an iron strap here and there along it
        const jx = ((lx + ph * 177) % (3.3 * H) + 3.3 * H) % (3.3 * H);
        if (jx < 2 && hz < 0.6) return wood(hz, 1, X, Y);
        return wood(hz, v, X, Y);
      }
      // --- between purlins: rafters running up the pitch (foreshortened), the boards behind them
      let below = 16.4, above = RIDGE;
      for (const [ph, th] of PURLINS) {
        if (ph + th / 2 <= hgt) below = Math.max(below, ph + th / 2);
        if (ph - th / 2 > hgt && ph - th / 2 < above) above = ph - th / 2;
      }
      const hz = clamp((hgt - 16.4) / (RIDGE - 16.4), 0, 1) * 0.95 + 0.03;
      const span = Math.max(0.01, above - below);
      const u = (hgt - below) / span; // 0 just over the purlin below .. 1 under the one above
      const gi = PURLINS.findIndex(([ph]) => ph > hgt);
      const tier = gi < 0 ? PURLINS.length : gi;
      // (round 5: break up the regular slat repeat) vary rafter pitch, phase, width, and board tone per bay AND tier,
      // with heavier principal rafters every few spans and darker grading toward the ridge and corners
      const rb = Math.floor(lx / (BAY * H));
      const pitch = Math.round(0.32 * H * (1 - tier * 0.025) * (0.8 + 0.42 * hash(rb, tier + 11, 5151)));
      const phase = hash(rb, tier * 5 + 3, 5153) * pitch;
      const ri = Math.floor((lx + phase) / pitch);
      const rx = (((lx + phase) % pitch) + pitch) % pitch;
      const principal = ((ri + rb + tier) % 4 + 4) % 4 === 0;
      const rWidth = pitch * ((principal ? 0.44 : 0.31) + 0.08 * hash(rb, ri + 7, 5151));
      const rafter = rx < rWidth;
      const boardTone = (hash(ri, tier * 13 + rb, 5159) - 0.5) * 0.14;
      dk += (hash(rb, 3, 5151) - 0.5) * 0.09 + clamp((hgt - 17.0) / 4.6, 0, 1) * 0.13;
      const day = dayAt(lx, ly);
      const gl = glowAt(lx, ly);
      if (hgt > RIDGE) return wood(1, 0.58 + vnoise(lx * 0.01, 3, 5103) * 0.15, X, Y);
      if (rafter) {
        // the rafter's underside: lit along its lower end and left arris, warmed by nearby roof lanterns
        const bevel = rx < 1.5 ? -0.14 : rx > rWidth - 1.5 ? 0.16 : 0;
        const v = 0.44 - day * 0.28 - gl * 0.48 + (u < 0.24 ? 0.22 : 0) + bevel + (principal ? -0.05 : 0) + boardTone * 0.4;
        return wood(Math.min(1, hz + 0.04 - gl * 0.3), v, X, Y);
      }
      // the boards: recessed behind the rafters, varied plank-to-plank so the roof feels handcrafted
      return wood(Math.min(1, hz + 0.1 - gl * 0.25), 0.9 - day * 0.24 - gl * 0.34 - hz * 0.26 - (u > 0.8 ? 0 : 0.05) + boardTone, X, Y);
    });
    dk = 0;
    wellShaft(c, sx0, sx1, wellTop, wellMouth, b0);
    // --- lanterns on long cords from the lower purlins and two silk banners, each in its own haze
    for (const [lx, hook, cordL, k] of lants) roofLantern(c, lx, hook, cordL, k);
    for (const [o, k] of [[0.31, 0], [0.72, 1]] as const) roofBanner(c, o * p.w, -PURLINS[k]![0] * H + PURLINS[k]![1] * H / 2, (1.9 - k * 0.3) * H, k);
  },
});

/** The tie beam: cohesive palace caihua & carved timber plaques with gold beads and iron straps at the joints. */
function tieBeam(X: number, Y: number, lx: number, v: number, k: number, depth: number): number {
  if (v > 0.88) return mt(M.gold, face(k, 0, 0, 0.9) * 0.75, X, Y, 0.3, 1, 0);
  if (v < 0.07) return mt(M.gold, face(k, 0, 0, -0.9) * 0.45, X, Y, 0.35, 1, 0);
  const bay = Math.floor(lx / (BAY * H));
  const kk = (((lx % (BAY * H)) + BAY * H) % (BAY * H)) / (BAY * H);
  const ek = Math.min(kk, 1 - kk) * BAY * H;
  // the joint over each frame: an iron strap with rivets
  if (ek < 0.12 * H) {
    const rivet = Math.abs(v - 0.3) < 0.08 || Math.abs(v - 0.7) < 0.08;
    return rivet && ek > 0.05 * H && ek < 0.08 * H ? P.lacquer[0]! : ek < 0.03 * H ? P.ink[0]! : P.lacquer[3]!;
  }
  // the beam's painted ends over each frame: deep red lacquer band with gilt dividing line
  if (ek < 0.4 * H) {
    if (Math.abs(ek - 0.3 * H) < 0.03 * H) return mt(M.gold, 0.3 + face(k, 0) * 0.4, X, Y, 0.3, 1, 0);
    return mt(M.verm, 0.42 + face(k, 0) * 0.3, X, Y, 0.2, 1, 0);
  }
  // (round 5: killed the UI "record button" red-circle cartouches and unified the patchy brown-vs-teal bay alternation)
  // Every bay shares the same deep jade-lacquer caihua ground with a continuous gilded cloud scroll; every 4th bay
  // carries a full-height carved lacquered timber plaque (recessed oxblood-ebony ground, beveled carved gilt molding,
  // carved lotus-cloud medallion — zero red dot in an outline box)
  const w = 0.5 - Math.abs(kk - 0.5); // 0 at the ends .. 0.5 in the middle
  const bu = (kk - 0.5) * BAY * H, bv = (v - 0.5) * depth; // px from the panel's middle
  const plaqueBay = ((bay % 4) + 4) % 4 === 3;
  if (plaqueBay) {
    const pw = 0.26 * BAY * H, ph = 0.34 * depth;
    const ax = Math.abs(bu), ay = Math.abs(bv);
    const e = Math.min(pw - ax, ph - ay);
    if (e > 0) {
      // beveled carved timber & gilt frame: lit upper lip, shadowed bottom undercut, corner notch accents
      const corner = ax > pw - 8 && ay > ph - 7;
      if (e < 1.6) return bv < 0 ? mt(M.gold, 0.38 + face(k, 0, 0, -0.7) * 0.45, X, Y, 0.2, 1, 0) : mt(M.lacq, 0.16, X, Y, 0.35, 1, 0);
      if (e < 3.4 || (corner && e < 5.2)) return mt(M.wood, 0.38 + face(k, 0, 0, bv < 0 ? -0.4 : 0.4) * 0.38, X, Y, 0.3, 1, 0);
      if (e < 4.8) return mt(M.lacq, 0.2, X, Y, 0.35, 1, 0);
      // carved gilded lotus-cloud relief filling the plaque (warm timber + gold, no red record-button dot!)
      const mr = Math.hypot(bu * 0.72, bv);
      const ang = Math.atan2(bv, bu * 0.72);
      const R = 0.24 * depth;
      const lotus = mr < R * (0.76 + 0.24 * Math.cos(ang * 8));
      const innerBead = Math.abs(mr - R * 0.38) < 1.3;
      const sideScroll = ax > R * 1.15 && cloudRun(bu + bay * 31, bv, 0.22 * depth, bay + 23);
      if (innerBead) return mt(M.gold, 0.38 + face(k, 0, 0, -0.5) * 0.45, X, Y, 0.2, 1, 0);
      if (lotus && mr > R * 0.22) {
        const upLit = bv < 0 ? 0.12 : -0.06;
        return mt(M.gold, 0.28 + face(k, 0, Math.cos(ang) * 0.3, Math.sin(ang) * 0.3) * 0.42 + upLit, X, Y, 0.25, 1, 0);
      }
      if (mr <= R * 0.22) return mt(M.wood, 0.44 + face(k, 0, 0, -0.4) * 0.35, X, Y, 0.25, 1, 0);
      if (sideScroll === 2) return mt(M.gold, 0.34 + face(k, 0, 0, -0.3) * 0.38, X, Y, 0.25, 1, 0);
      if (sideScroll === 1) return mt(M.wood, 0.34 + face(k, 0, 0, -0.2) * 0.32, X, Y, 0.3, 1, 0);
      return mt(M.lacq, 0.26 + face(k, 0) * 0.22 + grain(lx, v * depth, 5129 + bay, false) * 0.05, X, Y, 0.2, 1, 0);
    }
  }
  // Round 82 (W-HUNT-82-05): Cohesive imperial dark-lacquer & carved antique-gold cloud scroll frieze across
  // every 3F tieBeam bay (kills flat MS-Paint cyan P.jade clouds so 3F matches the carved gilded lotus plaques!).
  const e = Math.min((w - 0.095) * BAY * H, (0.31 - Math.abs(v - 0.5)) * depth);
  if (e > 0) {
    if (e < 1.6) return bv < 0 ? mt(M.gold, 0.3 + face(k, 0) * 0.45, X, Y, 0.25, 1, 0) : mt(M.lacq, 0.2, X, Y, 0.3, 1, 0);
    const cl = cloudRun(bu + bay * 79, bv, 0.27 * depth, bay + 17);
    const up = cloudRun(bu + bay * 79, bv + 1.4, 0.27 * depth, bay + 17);
    if (cl === 2) return up ? mt(M.gold, 0.32 + face(k, 0, 0, -0.4) * 0.48, X, Y, 0.25, 1, 0) : mt(M.lacq, 0.22, X, Y, 0.3, 1, 0);
    if (cl === 1) {
      const shade = 0.32 + face(k, 0, 0, bv > 0 ? 0.25 : -0.35) * 0.36 + ((bay % 2) === 0 ? 0.04 : -0.02);
      return mt(M.wood, clamp(shade, 0.16, 0.84), X, Y, 0.25, 1, 0);
    }
    return mt(M.lacq, 0.24 + face(k, 0) * 0.18 + (bv < -0.18 * depth ? -0.05 : 0), X, Y, 0.22, 1, 0);
  }
  return mt(M.lacq, face(k, 0) * 0.42 + grain(lx, v * depth, 5121, false) * 0.06, X, Y, 0.15, 1, 0);
}

/**
 * A run of ruyi clouds along a band (round 3): x along the band, y across it (px from its middle), r the band's half
 * height. Each cloud a big lobe with two smaller ones under it and a curling tail, every one a little different;
 * 0 off a cloud, 1 on it, 2 its outline.
 */
export function ruyi(x: number, y: number, r: number, seed: number): number {
  const per = r * 3.4;
  const i = Math.floor(x / per + 0.5);
  const cx = i * per + (hash(i, 1, seed) - 0.5) * r * 0.5, flip = hash(i, 2, seed) < 0.5 ? -1 : 1;
  const dx = (x - cx) * flip, dy = y - (hash(i, 3, seed) - 0.5) * r * 0.3;
  const R = r * (0.52 + 0.1 * hash(i, 4, seed));
  const lobes: [number, number, number][] = [[0, -0.15 * R, R], [-0.95 * R, 0.4 * R, 0.62 * R], [0.95 * R, 0.4 * R, 0.62 * R]];
  let d = Infinity;
  for (const [ax, ay, ar] of lobes) d = Math.min(d, Math.hypot(dx - ax, dy - ay) - ar);
  // the tail: a band curling off to one side
  const tx = dx - 1.5 * R, ty = dy - 0.15 * R;
  if (tx > 0 && tx < 1.6 * R) d = Math.min(d, Math.abs(ty + Math.sin(tx / R * 2.2) * 0.3 * R) - 0.18 * R);
  // the curl cut into the big lobe
  const cr = Math.hypot(dx, dy + 0.15 * R);
  const curl = Math.abs(cr - 0.5 * R) < 0.9 && Math.atan2(dy + 0.15 * R, dx) > -1.2;
  if (d < -1.2) return curl ? 2 : 1;
  if (d < 0.2) return 2;
  return 0;
}

/**
 * A continuous run of ruyi clouds (round 4, W2-g: a cloud stamped every ~125 px read as a stamp): clouds of different
 * sizes at uneven spacing, one in four left out, a tendril wandering along the band between them; 0 off, 1 on a cloud
 * or the tendril, 2 an outline.
 */
export function cloudRun(x: number, y: number, r: number, seed: number): number {
  const per = r * 3.4;
  const i0 = Math.floor(x / per);
  let best = 0;
  for (let i = i0 - 1; i <= i0 + 1; i++) {
    if (hash(i, 9, seed) < 0.25) continue;
    const sc = 0.72 + 0.6 * hash(i, 11, seed);
    const cx = (i + 0.5) * per + (hash(i, 13, seed) - 0.5) * r * 1.2;
    const v = ruyi(cx + (x - cx) / sc, y / sc, r, seed + i * 3);
    if (v === 1) return 1;
    if (v === 2) best = 2;
  }
  if (best) return best;
  // the tendril: a thin line wandering along the band's middle
  const ty = Math.sin(x / (r * 1.7) + hash(Math.floor(x / (per * 2)), 15, seed) * 6) * r * 0.35;
  return Math.abs(y - ty) < 0.75 ? 2 : 0;
}

/**
 * A transverse frame seen from the front: on the tie beam a bracket set (gold and teal blocks and arms),
 * then square beam ends with short struts between them stepping up to the ridge. fx is from the frame's
 * centre; returns 0 off the frame.
 */
function frame(X: number, Y: number, fx: number, hgt: number, haze: number, day: number, bay: number): number {
  let a = Math.abs(fx) / H;
  // (round 3, W2-7: one bracket set every bay, the same) a heavy set on every other frame, a lighter one on the rest,
  // and a small set half way between frames
  const big = ((bay % 2) + 2) % 2 === 0;
  const mid = a > BAY / 2 - 0.5;
  // the bracket set on the tie beam (16.4 .. 17.04 H): BOTH main and mid-bay dougong corbels rise solidly all
  // the way into the 17.15 H first purlin's underside (17.00 H) via a top timber bolster cap — ZERO floating T-blocks!
  if (hgt < 17.04) {
    const t = (hgt - 16.4) / 0.64; // 0 at the beam .. 1 flush under the first purlin
    if (mid) a = BAY / 2 - a;
    const sc = mid ? 0.62 : big ? 1.12 : 0.84;
    // top timber bolster cap (t > 0.82) tying every bracket directly into the purlin underside
    if (t > 0.82) {
      const capHw = 0.72 * sc;
      if (a > capHw) return 0;
      const capEdge = a > capHw - 0.06 || t > 0.94;
      return wood(haze, (capEdge ? 0.72 : 0.44) - day * 0.24, X, Y);
    }
    const tier = Math.min(2, Math.floor((t / 0.82) * 3));
    const hw = [0.20, 0.44, 0.68][tier]! * sc;
    if (a > hw) return 0;
    const tv = (t / 0.82) * 3 - tier;
    // solid load-bearing stepped corbel core (no thin disconnected floating bars!)
    const coreHw = tier === 0 ? 0.16 * sc : [0.16, 0.28, 0.46][tier]! * sc;
    const block = a < coreHw || tv > 0.46;
    if (!block) return 0;
    if (tv > 0.88 || tv < 0.08) return wood(haze, 0.92, X, Y);
    const end = a > hw - 0.07;
    // Round 84 (W-HUNT-84-04): Cohesive dark antique-lacquer, patinated bronze & subtle gilt-lip dougong
    // brackets harmonizing with the dark 3F carved frieze (kills bright flat cyan P.jade & bright ochre slabs!)
    const paint = Math.floor(hash(bay, mid ? 7 : 5, 5141) * 3);
    if (end) return tv < 0.52 ? mt(M.gold, 0.20 + day * 0.18, X, Y, 0.48, 1, 0) : wood(haze, 0.74 - day * 0.16, X, Y);
    if (paint === 2) return wood(haze, (tv < 0.52 ? 0.48 : 0.66) - day * 0.18, X, Y);
    if (paint === 1) return mt(M.lacq, clamp(0.24 + day * 0.16 + (tv < 0.55 ? 0.06 : -0.04), 0.12, 0.54), X, Y, 0.45, 1, 0);
    return wood(haze, clamp(0.54 - day * 0.18 + (tv < 0.55 ? -0.06 : 0.08) + (a < coreHw ? 0.06 : 0), 0.26, 0.88), X, Y);
  }
  // subtle vertical stub-post tying mid-bay brackets up from the first purlin into the second purlin (17.04..18.15 H)
  if (mid) {
    a = BAY / 2 - a;
    if (hgt < 18.15 && a < 0.085) return wood(Math.min(1, haze + 0.02), (fx < 0 ? 0.46 : 0.68) - day * 0.22, X, Y);
    return 0;
  }
  // (round 4, W2-g) every third frame carries a pair of carved pendants (hanging-flower posts) let down from its first
  // beam's ends either side of the bracket set: a short square post, a gilt collar, a lotus bud turned in red lacquer
  if (((bay % 3) + 3) % 3 === 0 && hgt > 16.5 && hgt < 17.32) {
    const px = Math.abs(a - 0.95);
    const t = (17.32 - hgt) / 0.82; // 0 at the beam .. 1 at the bud's tip
    const hw2 = t < 0.62 ? 0.055 : t < 0.7 ? 0.075 : 0.085 * Math.sin(Math.min(1, (1 - t) / 0.3) * Math.PI * 0.5) + 0.01;
    if (px < hw2) {
      const lit = fx < 0 ? -(a - 0.95) : a - 0.95; // toward the well's side
      if (t >= 0.62 && t < 0.7) return mt(M.gold, 0.3 + day * 0.35 + (lit < 0 ? 0.15 : 0), X, Y, 0.3, 1, 0);
      if (t >= 0.7) return mt(M.verm, 0.25 + day * 0.3 + (px < hw2 * 0.4 ? 0.12 : 0), X, Y, 0.45, 1, 0);
      return wood(haze, (px > hw2 - 0.02 ? 0.75 : 0.45) - day * 0.25, X, Y);
    }
  }
  // (round 5: chamfered structural timber raking braces with slight per-bay angle variation, lit upper-left arris & shadow edge)
  if (hash(bay, 3, 5131) < 0.52 && hgt > 17.05 && hgt < RIDGE - 0.35) {
    const t = (hgt - 17.05) / (RIDGE - 0.35 - 17.05);
    const startX = 1.62 + hash(bay, 9, 5131) * 0.28;
    const bxp = startX - t * (startX - 0.22);
    const d = a - bxp;
    const hwB = 0.088;
    if (Math.abs(d) < hwB) {
      const litEdge = d < -hwB * 0.45 ? -0.14 : d > hwB * 0.45 ? 0.18 : 0;
      return wood(Math.min(1, haze + 0.02), (fx < 0 ? 0.42 : 0.66) - day * 0.26 + litEdge, X, Y);
    }
  }
  // above: beam ends (wide, flat) and struts (narrow) alternating, narrowing toward the ridge
  if (hgt > RIDGE + 0.2) return 0;
  const up = (hgt - 17.0) / (RIDGE - 17.0);
  const levels = 5;
  const lvl = Math.floor(up * levels), lv = up * levels - lvl;
  const beamEnd = lv > 0.55;
  const hw = beamEnd ? 0.36 - lvl * 0.04 : 0.11 - lvl * 0.008;
  if (a > hw) return 0;
  const edge = a > hw - 0.035;
  if (beamEnd) {
    // a squared beam end, its painted face (a teal ring on the near ones) lit by the well's day
    return wood(Math.min(1, haze + 0.04), (edge ? 0.75 : 0.4) - day * 0.25 + (lv > 0.93 ? 0.3 : 0) + (hash(bay, lvl, 5123) - 0.5) * 0.1, X, Y);
  }
  // the strut: a camel-hump block, lit on its left where the well's day reaches it
  return wood(Math.min(1, haze + 0.04), (fx < 0 ? 0.45 : 0.7) - day * 0.2, X, Y);
}

/** The skylight's grid (round 4, W2-e): its lattice in silhouette against the paper's glow in a dark rebate, the top
 *  fifth of the old well's opening; 0 elsewhere (the roof's timbers run on round it). */
function well(lx: number, ly: number, sx0: number, sx1: number, top: number, mouth: number): number {
  const gy1 = top + 0.2 * (mouth - top);
  if (lx < sx0 - 3 || lx > sx1 + 3 || ly < top - 3 || ly > gy1 + 3) return 0;
  // the rebate: the opening's dark edge, a px or two
  if (lx < sx0 || lx > sx1 || ly < top || ly > gy1) return P.umber[5]!;
  const s2 = 0.28 * H;
  const a = (((lx - sx0) % s2) + s2) % s2, b = ((((-ly) % s2) + s2) % s2);
  if (a < 2.5 || b < 2.5) return P.umber[3]!;
  const up = (ly - top) / (gy1 - top);
  return up < 0.5 ? P.paper[2]! : P.paper[3]!;
}

/** The skylight's shaft through the roof space (round 4, W2-e): the day falling from the grid to the tie beam, widening
 *  a little as it falls and dimming, two fainter rays beside its core; a step or two of lit air over the timbers, its
 *  sides dithered over a long run, no edge of its own. */
function wellShaft(c: Parameters<typeof roof.paint>[0], sx0: number, sx1: number, top: number, mouth: number, beamTop: number): void {
  const gy1 = top + 0.2 * (mouth - top) + 3;
  const scx = (sx0 + sx1) / 2, sw = sx1 - sx0;
  const air1 = lut("air", 1), air2 = lut("air", 2);
  tint(c, scx - sw * 1.3, gy1, scx + sw * 1.3, beamTop, (X, Y, lx, ly) => {
    const t = clamp((ly - gy1) / (beamTop - gy1), 0, 1);
    const half = (sw / 2) * (1 + 0.55 * t);
    const d = Math.abs(lx - scx) / half;
    let v = clamp(1.25 - d * d * 1.25, 0, 1) * (0.95 - 0.5 * t);
    for (const [ru, rw] of [[-0.75, 0.12], [0.68, 0.1]] as const) v = Math.max(v, 0.5 * Math.max(0, 1 - Math.abs((lx - scx) / half - ru) / rw) * (1 - t));
    v += (bayer4(X, Y) - 0.5) * 0.3;
    return v > 0.68 ? air2 : v > 0.3 ? air1 : null;
  });
}

/** A lantern hung up in the roof's haze on a long cord, with warm glow catching the cord's foot and cap underside; k sets its haze. */
function roofLantern(c: Parameters<typeof roof.paint>[0], x: number, hook: number, cord: number, k: number): void {
  const r = 13 - 2 * k, cy = hook + cord + r;
  rect(c, x - 0.5, hook, x + 0.5, cy - r, (_X, _Y, _lx, ly) => {
    const aboveCap = (cy - r) - ly;
    if (aboveCap < 4) return k < 2 ? P.ember[3]! : P.umber[1]!;
    if (aboveCap < 10) return k < 2 ? P.umber[2]! : P.umber[4]!;
    return k < 2 ? P.umber[5]! : P.dusk[5]!;
  });
  rect(c, x - r - 1, cy - r - 2, x + r + 1, cy + r + 4, (X, Y, lx, ly) => {
    const dx = (lx - x) / r, dy = (ly - cy) / r;
    if (ly < cy - r) return Math.abs(lx - x) < r * 0.55 ? (ly > cy - r - 1.2 ? P.ember[4]! : P.umber[4]!) : 0;
    if (ly > cy + r) return Math.abs(lx - x) < 1 && ly < cy + r + 4 ? P.red[4]! : 0;
    const d = dx * dx + dy * dy * 1.1;
    if (d > 1) return 0;
    const glow = 1 - d;
    return tn(k < 2 ? SCREEN : [P.ember[2]!, P.ember[3]!, P.ember[4]!, P.mauve[0]!, P.mauve[1]!], clamp(0.95 - glow * 0.95 + dx * 0.1, 0, 1), X, Y, 0.3);
  });
}

/** A long silk banner hung from a purlin, falling in two folds, its hem fringed; dimmer the higher. */
function roofBanner(c: Parameters<typeof roof.paint>[0], x: number, hook: number, len: number, k: number): void {
  const w = 0.42 * H;
  rect(c, x - w / 2 - 2, hook, x + w / 2 + 2, hook + 3, (_X, _Y) => P.umber[4]!);
  rect(c, x - w / 2, hook + 3, x + w / 2 + 3, hook + len, (X, Y, lx, ly) => {
    const v = (ly - hook - 3) / (len - 3);
    const sway = Math.sin(v * 2.2) * 2.5 * v;
    const u = (lx - x - sway) / (w / 2);
    if (Math.abs(u) > 1) return 0;
    if (v > 0.96 && Math.abs(u) > 0.5) return 0;
    if (v > 0.93) return (Math.floor(lx) & 1) ? P.gold[4]! : 0;
    const fold = Math.sin(u * 3.1 + 0.6) * 0.5 + 0.5;
    const border = Math.abs(u) > 0.82;
    // (round 4, director: the red one sat on red 4 / 5 and the umbers, a black slab with a gold edge hanging in front
    // of the tie beam; a step up so it reads as old red silk in the roof's dark, as the bay's banner does)
    const ramp = k ? [P.blue[3]!, P.blue[4]!, P.dusk[3]!, P.dusk[4]!] : [P.red[3]!, P.red[4]!, P.red[5]!, P.umber[3]!];
    if (border) return k ? P.dusk[2]! : P.gold[4]!;
    const t = clamp(0.2 + (1 - fold) * 0.5 + v * 0.25, 0, 1);
    return ramp[clamp(Math.round(t * (ramp.length - 1) + (bayer4(X, Y) - 0.5) * 0.4), 0, ramp.length - 1)]!;
  });
}
