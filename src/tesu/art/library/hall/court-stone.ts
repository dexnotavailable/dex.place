// The Prize Court's stonework, side-on (the hall loop, round 2, W2-10 / W2-11).
//
// - The podium (court.floor's band): round 1 drew the arena's floor as a pale top receding to the
//   stands with diagonal shadows across it, a 3D top in a side-on game. The arena's floor is now a
//   line (the walk line, seen edge-on) and the band behind it is the podium the stands are built on,
//   seen face-on: big cool blocks in the morning haze, a coping with a lit top, pilasters rising past
//   it, an arched way in under the stands, a base course at its foot. What stands on the walk line
//   throws its shadow onto this face, right and a little down (court-light.ts).
// - The foundation under the walk line (court.foundation): chunks, never a tile (Dex's terrain note):
//   courses of very different heights, big quoins at the ends and at the stair's mouth, patched and
//   re-set blocks, drains with uneven stains under them and moss where their water runs, the cliff's
//   rock rising into the lowest courses; the frieze broken into weathered panels of different lengths.
//
// Daylight from the upper left (COURT_LIGHT): lit faces up and left, shadows down and right.

import type { PaintCtx } from "../../painter.ts";
import { P } from "../../palette.ts";
import { M, clamp, face, fbm, hash, mt, rect, tn, vnoise, type Ramp } from "./kit.ts";

const H = 96;
const SIDE = -1;

/** The podium's weathered morning-air stone: cool karst & warm weathered limestone harmonizing with the Ink Palace terrace while staying calm behind Bao & the crimson bout rope. */
const HAZE_STONE: Ramp = [P.karst[1]!, P.karst[2]!, P.karst[3]!, P.karst[4]!, P.karst[5]!, P.karst[6]!, P.karst[7]!];
const WARM_HAZE: Ramp = [P.stone[0]!, P.stone[1]!, P.stone[2]!, P.stone[3]!, P.stone[4]!, P.karst[6]!, P.karst[7]!];

/** A row of jittered joints: which block a point lies in, and how far into it. */
export function blockAt(lx: number, bw: number, off: number, seed: number, jit = 0.5): { j: number; inX: number; w: number } {
  const jj = (j: number): number => (hash(j, 3, seed) - 0.5) * bw * jit;
  let j = Math.floor((lx - off) / bw);
  if (lx < off + j * bw + jj(j)) j--;
  else if (lx >= off + (j + 1) * bw + jj(j + 1)) j++;
  const a = off + j * bw + jj(j), b = off + (j + 1) * bw + jj(j + 1);
  return { j, inX: lx - a, w: b - a };
}

export interface PodiumP {
  w: number;
  /** The band's height above the walk line (px): the podium's coping sits there. */
  below: number;
}

/** Where the podium's pilasters stand (local x), irregularly spaced, and which carry a lantern. */
export function podiumPilasters(w: number): { x: number; lamp: boolean }[] {
  // the corner piers at both ends (no straight cut-off where the podium stops), and between them
  // pilasters at an uneven pitch
  const out: { x: number; lamp: boolean }[] = [{ x: 0.12 * H, lamp: false }];
  for (let x = 1.1 * H, i = 0; x < w - 1.0 * H; i++) {
    out.push({ x, lamp: hash(i, 5, 211) < 0.45 });
    x += (2.2 + 1.9 * hash(i, 1, 211)) * H;
  }
  out.push({ x: w - 0.12 * H, lamp: true });
  return out;
}

export function paintPodium(c: PaintCtx, p: PodiumP): void {
  const B = p.below;
  const COPE = 8, BASE = Math.round(0.17 * H);
  const pils = podiumPilasters(p.w);
  const PW = 0.2 * H;
  // the arched way in under the stands: one, toward the court's east, off the ring
  const archX = p.w * 0.83, archW = 0.42 * H, archH = Math.min(B - COPE - 6, 0.82 * H);
  // courses: the face between the coping and the base course in rows of different heights
  const rows: [number, number][] = [];
  {
    const top = -B + COPE, bot = -BASE;
    let y = top;
    for (let k = 0; y < bot - 6; k++) {
      const hh = Math.round((0.2 + 0.2 * hash(k, 1, 223)) * H);
      rows.push([y, Math.min(bot, y + hh)]);
      y += hh;
    }
    if (rows.length && rows[rows.length - 1]![1] < bot) rows[rows.length - 1]![1] = bot;
  }
  const inArch = (lx: number, ly: number): boolean => {
    const dx = Math.abs(lx - archX);
    if (dx > archW) return false;
    const spring = -archH + archW;
    return ly > spring || Math.hypot(dx, ly - spring) < archW;
  };
  rect(c, 0, -B, p.w, 0, (X, Y, lx, ly) => {
    // the light along the face is never even: a slow swell, stronger toward the sun's side
    const along = 0.06 * (vnoise(lx / (3.1 * H), 2, 227) - 0.5);
    // --- the coping: weathered ashlar coping slabs with beveled bullnose & rhythmic carved corbel dentils
    if (ly < -B + COPE) {
      const v = ly + B;
      const cBlk = blockAt(lx, 0.95 * H, 19, 228, 0.45);
      const cTone = (hash(cBlk.j, 4, 228) - 0.5) * 0.10;
      if (v < 1.6) return mt(WARM_HAZE, 1.04 + cTone * 0.5, X, Y, 0.0, 1);
      if (cBlk.inX < 1.3) return mt(HAZE_STONE, 0.36, X, Y, 0.1, 1, 0.12);
      if (v < 4.5) return mt(HAZE_STONE, face(0.95, SIDE, cBlk.inX < 2.8 ? -0.6 : 0, -0.5) * 0.88 + cTone + along, X, Y, 0.0, 1, 0.12);
      return mt(HAZE_STONE, face(0.95, SIDE, 0, 0.6) * 0.78 + cTone + along - (fbm(lx * 0.1, 1, 229, 2) > 0.68 ? 0.06 : 0), X, Y, 0.0, 1, 0.12);
    }
    const dent = (((lx + 200) % 24) + 24) % 24;
    const isDentil = ly < -B + COPE + 4.2 && dent < 11;
    const under = ly < -B + COPE + (isDentil ? 5.2 : 2.6) + 1.8 * vnoise(lx * 0.08, 3, 231);
    // --- the arched way in: a dark passage under the stands, a lit voussoir rim, a red curtain half drawn
    if (inArch(lx, ly)) {
      const dx = lx - archX, spring = -archH + archW;
      const r = ly < spring ? Math.hypot(dx, ly - spring) : Math.abs(dx);
      if (r > archW - 5.5) {
        const angV = ly < spring ? Math.atan2(dx, -(ly - spring)) : (dx > 0 ? 1.6 : -1.6);
        const vj = ly < spring ? Math.abs(((angV * 6) % 1 + 1) % 1) < 0.09 : ((ly % 14) + 14) % 14 < 1.3;
        if (vj || r > archW - 1.2) return mt(HAZE_STONE, 0.30, X, Y, 0.1, 1, 0.12);
        const lit = dx > 0 ? 0.64 : 0.42;
        return mt(WARM_HAZE, lit + along, X, Y, 0.1, 1, 0.20);
      }
      const curtain = dx < -archW * 0.15 && ly < spring + archW * 0.5 + Math.sin(dx * 0.4) * 2;
      if (curtain) {
        const fold = Math.sin(dx * 0.55) > 0.3 ? 0.08 : 0;
        return mt(M.verm, 0.55 + fold - (ly - (spring - archW)) / (archH * 3), X, Y, 0.15, 1, 0.3);
      }
      const depth = clamp((ly - (spring - archW)) / archH, 0, 1);
      return tn(P.tile, clamp(0.62 + (1 - depth) * 0.2 - (ly > -6 ? 0.12 : 0), 0, 1), X, Y, 0.3);
    }
    // --- the pilasters: sculpted weathered stone shafts with necking capital, recessed panel & crisp cast shadow
    for (const pl of pils) {
      const dx = lx - pl.x;
      if (dx > -PW / 2 && dx < PW / 2) {
        if (ly > -BASE) break; // the base course runs on under it
        if (Math.abs(dx) > PW / 2 - 1.1) return mt(HAZE_STONE, dx < 0 ? 0.88 : 0.34, X, Y, 0.1, 1, 0.12);
        // carved pilaster capital necking band right below the coping
        if (ly < -B + COPE + 10) {
          if (ly > -B + COPE + 8.4) return mt(HAZE_STONE, 0.34, X, Y, 0.1, 1, 0.12);
          return mt(WARM_HAZE, face(0.95, SIDE, dx < -PW / 2 + 3 ? -0.7 : 0.3, -0.2) * 0.84 + along, X, Y, 0.0, 1, 0.12);
        }
        const edge = dx < -PW / 2 + 2.6 ? -0.8 : dx > PW / 2 - 2.6 ? 0.8 : 0;
        const panel = Math.abs(dx) < PW / 2 - 5.5 && ly > -B + COPE + 15 && ly < -BASE - 9;
        const pr = panel && (Math.abs(Math.abs(dx) - (PW / 2 - 5.5)) < 1.2 || Math.abs(ly + BASE + 9) < 1.2 || Math.abs(ly + B - COPE - 15) < 1.2);
        const pJoint = Math.abs((((ly + B) % 28) + 28) % 28) < 1.2;
        if (pJoint) return mt(HAZE_STONE, 0.38 + along, X, Y, 0.1, 1, 0.12);
        return mt(WARM_HAZE, face(0.95, SIDE, edge, 0) * (pr ? 0.66 : 0.80) + along, X, Y, 0.0, 1, 0.12);
      }
      if (dx >= PW / 2 && dx < PW / 2 + 6 && ly < -BASE && !under) return mt(HAZE_STONE, 0.44 + along, X, Y, 0.1, 1, 0.12);
    }
    if (isDentil && ly < -B + COPE + 3.6) {
      if (dent < 1.3 || dent > 9.7 || ly > -B + COPE + 2.4) return mt(HAZE_STONE, 0.34 + along, X, Y, 0.1, 1, 0.12);
      return mt(WARM_HAZE, (dent < 5 ? 0.78 : 0.56) + along, X, Y, 0.0, 1, 0.12);
    }
    if (under) return mt(HAZE_STONE, 0.42 + along, X, Y, 0.1, 1, 0.12);
    // --- the base course: a projecting weathered stone plinth with crisp joints, damp foot & grounded crevice moss
    if (ly > -BASE) {
      const v = ly + BASE;
      if (v < 2) return mt(WARM_HAZE, 0.90, X, Y, 0.0, 1, 0.10);
      if (ly > -2.5) return mt(HAZE_STONE, 0.28, X, Y, 0.2, 1, 0.10);
      const blk = blockAt(lx, 1.15 * H, 37, 233, 0.6);
      if (blk.inX < 1.4) return hash(blk.j, 9, 234) > 0.62 ? tn(P.pine, 0.46, X, Y, 0.20) : mt(HAZE_STONE, 0.34, X, Y, 0.1, 1, 0.10);
      const damp = clamp((v - BASE * 0.48) / (BASE * 0.52), 0, 1) * (0.08 + 0.10 * fbm(lx * 0.06, 2, 235, 2));
      if (ly > -7.5 && fbm(lx * 0.10, ly * 0.22, 237, 2) > 0.62) return tn(P.pine, clamp(0.34 + (ly + 7.5) * 0.04, 0.24, 0.72), X, Y, 0.20);
      const bTone = (hash(blk.j, 2, 236) - 0.5) * 0.16;
      const rampB = hash(blk.j, 5, 236) > 0.48 ? WARM_HAZE : HAZE_STONE;
      return mt(rampB, face(0.95, SIDE, blk.inX < 3 ? -0.7 : 0, 0) * 0.64 + bTone - damp + along, X, Y, 0.0, 1, 0.12);
    }
    // --- the face: richly weathered coursed ashlar blocks (warm limestone + cool karst stratification),
    //     crisp recessed joints, subtle carved imperial relief trim, rainwater streaks & crevice moss!
    let ri = 0;
    while (ri + 1 < rows.length && ly >= rows[ri]![1]) ri++;
    const [r0, r1] = rows[ri]!;
    const tall = r1 - r0 > 0.32 * H;
    const blk = blockAt(lx, (tall ? 1.05 : 0.72) * H + 0.28 * H * hash(ri, 2, 239), (ri % 2) * 0.43 * H, 241 + ri * 13, 0.7);
    const inY = ly - r0;
    // crisp recessed dark mortar seams + occasional damp pine moss tucked into vertical joints
    if (blk.inX < 1.4 || inY < 1.4) {
      if (hash(blk.j, ri, 242) > 0.76 && ly > -B * 0.55) return tn(P.pine, 0.50, X, Y, 0.20);
      return mt(HAZE_STONE, 0.34 + along, X, Y, 0.1, 1, 0.10);
    }
    // subtle weathered stone hairline crack across occasional blocks
    if (hash(blk.j, ri, 244) > 0.85 && Math.abs(blk.inX - blk.w * 0.54 - Math.sin(inY * 0.32) * 2.4) < 0.85) {
      return mt(HAZE_STONE, 0.36 + along, X, Y, 0.1, 1, 0.10);
    }
    // quiet recessed imperial wall-frieze groove running along the upper ashlar band (-B + COPE + 12 .. -B + COPE + 34)
    const bandTop = -B + COPE + 12, bandBot = -B + COPE + 34;
    let relief = 0;
    if (ly >= bandTop && ly <= bandBot) {
      if (Math.abs(ly - bandTop) < 1.2 || Math.abs(ly - bandBot) < 1.2) relief = -0.14;
      else if (Math.abs(ly - (bandTop + 1.8)) < 1.1) relief = 0.09;
      else {
        // subtle carved stone key-fret / diamond relief every 44 px along the frieze strip
        const fp = 44;
        const fx = Math.abs((((lx + 200) % fp) + fp) % fp - fp * 0.5);
        const fy = Math.abs(ly - (bandTop + bandBot) * 0.5);
        const dia = fx + fy;
        if (Math.abs(dia - 8.5) < 1.2) relief = -0.10;
        else if (Math.abs(dia - 9.8) < 1.0) relief = 0.07;
      }
    }
    // whole-block warm limestone vs cool karst stratification (harmonizes with palace terrace & court foundation!)
    const useWarm = vnoise(blk.j * 0.44, ri * 0.56, 251) > 0.50;
    const ramp = useWarm ? WARM_HAZE : HAZE_STONE;
    const toneShift = (hash(blk.j, ri, 243) - 0.5) * 0.20 + (hash(ri, 7, 253) - 0.5) * 0.08;
    const edge = inY < 2.6 ? 0.11 : blk.inX < 2.6 ? 0.08 : blk.w - blk.inX < 2.2 ? -0.09 : r1 - ly < 2.2 ? -0.08 : 0;
    // uneven rainwater weathering streaks descending from coping joints + fine limestone grain
    const sv = vnoise(lx * 0.11, 5, 245);
    const streak = sv > 0.66 && ly + B < (0.38 + 0.58 * vnoise(lx * 0.035, 6, 247)) * B ? -0.10 : 0;
    const grain = (hash(Math.floor(lx / 3), Math.floor(ly / 3), 249) - 0.5) * 0.08;
    const pit = fbm(lx * 0.26, ly * 0.26, 249, 2) > 0.72 ? -0.08 : 0;
    const lowDamp = clamp((ly + B) / B, 0, 1) * -0.06;
    return mt(ramp, 0.68 + toneShift + edge + relief + streak + grain + pit + lowDamp + along, X, Y, 0.0, 1, 0.12);
  });
  // the pilasters' caps over the coping: a square cap and, on some, a small stone lantern
  for (const pl of pils) {
    const top = -B - 0.1 * H;
    rect(c, pl.x - PW / 2 - 3, top, pl.x + PW / 2 + 3, -B + 2, (X, Y, lx, ly) => {
      const dx = lx - pl.x;
      if (ly < top + 2) return mt(HAZE_STONE, 1.05, X, Y, 0.0, 1);
      return mt(HAZE_STONE, face(0.95, SIDE, dx < -PW / 2 ? -0.8 : dx > PW / 2 ? 0.8 : 0, ly > -B ? 0.7 : 0) * 0.95, X, Y, 0.0, 1, 0.3);
    });
    if (!pl.lamp) continue;
    const lt = top - 0.34 * H;
    rect(c, pl.x - 0.11 * H, lt, pl.x + 0.11 * H, top, (X, Y, lx, ly) => {
      const u = (lx - pl.x) / (0.11 * H), v = (ly - lt) / (0.34 * H);
      if (v < 0.22) {
        // a little pyramid roof
        return Math.abs(u) < 0.45 + v * 2.6 ? mt(HAZE_STONE, face(0.95, SIDE, u, -0.6) * 0.9, X, Y, 0.0, 1, 0.3) : 0;
      }
      if (v > 0.82) return Math.abs(u) < 0.7 ? mt(HAZE_STONE, face(0.95, SIDE, u, 0) * 0.92, X, Y, 0.0, 1, 0.3) : 0;
      if (Math.abs(u) > 0.78) return 0;
      // the light box: a paper window between two stone posts
      if (Math.abs(u) < 0.45 && v > 0.32 && v < 0.74) return tn(P.paper, 0.2 + Math.abs(u) * 0.5, X, Y, 0.3);
      return mt(HAZE_STONE, face(0.95, SIDE, u, 0) * 0.86, X, Y, 0.0, 1, 0.3);
    });
  }
}
