// The Prize Court's foundation under the walk line (court.foundation; the hall loop, round 2, W2-11).
//
// Round 1's was a uniform ashlar tile with even drips under a frieze of stamped cartouches. Now it is
// chunks, never a tile (Dex's terrain note): courses of very different heights, big quoins at both
// ends and at the stair's mouth, a ragged patch of re-set blocks in a newer stone, a few cracked
// blocks, stone spouts under the frieze with uneven stains running down from them and moss in the
// joints where their water goes, and the cliff's rock rising into the lowest courses as blocky chunks
// with moss on their flat tops. The frieze is broken into panels of different lengths (pilasters
// dropped here and there): gold cloud bands, cartouches, carved stone waves with the lacquer long
// gone, a panel whose lacquer has faded and flaked, a plain later repair; the sunburst at the middle.
//
// Daylight from the upper left (COURT_LIGHT): lit faces up and left, shadows down and right.

import type { PaintCtx } from "../../painter.ts";
import { P } from "../../palette.ts";
import { M, clamp, face, fbm, hash, mt, rect, tn, vnoise } from "./kit.ts";
import { crossedBlades } from "./signs.ts";
import { blockAt } from "./court-stone.ts";
import { face as karstFace } from "../opening/face.ts";

const H = 96;
const SIDE = -1;
/** Cool weathered slate-limestone matching harmonized `palace-terrace-e` & `op.rock` (Round 74 W-HUNT-74-03, zero warm-khaki cut at 176 H!). */
const COOL_STONE = [P.karst[0]!, P.karst[1]!, P.karst[2]!, P.karst[3]!, P.karst[4]!, P.karst[5]!, P.karst[6]!, P.karst[7]!, P.karst[8]!];
/** Stone darkened and greened by the damp out of the rock (round 3). */
const GREEN_STONE = [P.karst[2]!, P.karst[3]!, P.karst[4]!, P.karst[5]!, P.karst[6]!, P.karst[7]!, P.pine[4]!];

export interface FoundationArgs {
  w: number;
  depth: number;
  well?: [number, number];
  pilasters: number[];
  centre?: number;
  seamOnly?: boolean;
}

type PanelKind = "scroll" | "cartouche" | "lost" | "repair" | "relief" | "sun";
interface Panel { x0: number; x1: number; kind: PanelKind; seed: number }

/** The frieze's panels between the pilasters that are kept (some dropped, so the lengths differ). */
function friezePanels(p: FoundationArgs, centre: number): { panels: Panel[]; pils: number[] } {
  const pils = p.pilasters.filter((x, i) => {
    if (p.well && (Math.abs(x - p.well[0]) < 1.6 * H || Math.abs(x - p.well[1]) < 1.6 * H)) return true;
    if (Math.abs(x - centre) < 2.2 * H) return false;
    // (round 3, W2-10: fewer, longer panels) most pilasters dropped
    return hash(i, 1, 301) > 0.66;
  });
  const cuts = [0, ...pils, ...(p.well ? [p.well[0], p.well[1]] : []), p.w].sort((a, b) => a - b);
  const panels: Panel[] = [];
  const KINDS: PanelKind[] = ["scroll", "cartouche", "lost", "relief", "cartouche", "repair", "scroll", "relief"];
  const SUN = 1.55 * H;
  for (let i = 0; i + 1 < cuts.length; i++) {
    const x0 = cuts[i]!, x1 = cuts[i + 1]!;
    if (p.well && x0 >= p.well[0] - 1 && x1 <= p.well[1] + 1) continue;
    const kind = (k: number): PanelKind => KINDS[Math.floor(hash(i, k, 303) * KINDS.length)]!;
    if (centre > x0 && centre < x1) {
      // the sunburst's panel stands alone; what is left either side of it is its own panel
      if (centre - SUN - x0 > 0.8 * H) panels.push({ x0, x1: centre - SUN, kind: kind(5), seed: i + 50 });
      panels.push({ x0: Math.max(x0, centre - SUN), x1: Math.min(x1, centre + SUN), kind: "sun", seed: i });
      if (x1 - centre - SUN > 0.8 * H) panels.push({ x0: centre + SUN, x1, kind: kind(7), seed: i + 70 });
      continue;
    }
    panels.push({ x0, x1, kind: kind(2), seed: i });
  }
  return { panels, pils };
}

/** Where the drains come out under the frieze (local x): a few, unevenly spaced. */
function drains(p: FoundationArgs): number[] {
  const out: number[] = [];
  for (let x = 1.7 * H, i = 0; x < p.w - H; i++) {
    if (!(p.well && x > p.well[0] - 0.6 * H && x < p.well[1] + 0.6 * H)) out.push(x);
    x += (3.4 + 3.2 * hash(i, 1, 307)) * H;
  }
  return out;
}

/**
 * (round 5: distinct stone relief panels so the frieze never reads as one stamped cloud across the whole prow)
 * 0 sunk field, 1 raised face, 2 sunlit upper-left bevel, 3 dark undercut.
 */
function carvedCloud(x: number, y: number, r: number, seed: number): number {
  const at = (xx: number, yy: number): boolean => {
    const per = r * 3.6;
    const i = Math.floor(xx / per + 0.5);
    if (hash(i, 7, seed) < 0.18) {
      // wandering stone scroll tendril in open stretches
      const ty = Math.sin(xx / (r * 1.4) + hash(i, 8, seed) * 5) * r * 0.34;
      return Math.abs(yy - ty) < 0.16 * r;
    }
    const cx = i * per + (hash(i, 1, seed) - 0.5) * r * 0.75, flip = hash(i, 2, seed) < 0.5 ? -1 : 1;
    const dx = (xx - cx) * flip, dy = yy - (hash(i, 3, seed) - 0.5) * r * 0.35;
    const R = r * (0.46 + 0.16 * hash(i, 4, seed));
    if (Math.hypot(dx, dy + 0.15 * R) < R || Math.hypot(dx + 0.95 * R, dy - 0.4 * R) < 0.62 * R || Math.hypot(dx - 0.95 * R, dy - 0.4 * R) < 0.62 * R) {
      const cr = Math.hypot(dx, dy + 0.15 * R);
      return !(Math.abs(cr - 0.5 * R) < 0.9 && Math.atan2(dy + 0.15 * R, dx) > -1.2);
    }
    const tx = dx - 1.45 * R, ty = dy - 0.2 * R;
    return tx > 0 && tx < 1.75 * R && Math.abs(ty + Math.sin(tx / R * 2.2) * 0.3 * R) < 0.17 * R;
  };
  if (!at(x, y)) return at(x - 1.2, y - 1.6) ? 3 : 0;
  return at(x + 1.2, y + 1.6) ? 1 : 2;
}

/** Carved traditional seigaiha overlapping wave-crest scales (upper arches only, no bubble rings). */
function carvedWaves(x: number, y: number, r: number): number {
  const at = (xx: number, yy: number): boolean => {
    const per = r * 2.1;
    // two overlapping staggered rows of half-moon wave crests (front row clips back row cleanly)
    const testRow = (ox: number, cy: number): boolean => {
      const i = Math.floor((xx - ox) / per);
      const u = (xx - ox) - (i + 0.5) * per;
      if (yy > cy) return false;
      const d = Math.hypot(u, yy - cy);
      if (d > per * 0.52) return false;
      return Math.abs(d - per * 0.46) < 1.35 || Math.abs(d - per * 0.27) < 1.25;
    };
    const inFront = (() => {
      const i = Math.floor(xx / per);
      const u = xx - (i + 0.5) * per;
      return yy <= r * 0.72 && Math.hypot(u, yy - r * 0.72) <= per * 0.5;
    })();
    if (inFront) return testRow(0, r * 0.72);
    return testRow(per * 0.5, r * 0.16);
  };
  if (!at(x, y)) return at(x - 1.1, y - 1.4) ? 3 : 0;
  return at(x + 1.1, y + 1.4) ? 1 : 2;
}

/** Stepped geometric stone fretwork cartouche relief for "cartouche" frieze panels. */
function carvedFret(u: number, pw: number, vy: number, r: number): number {
  const at = (xx: number, yy: number): boolean => {
    const e = Math.min(xx - 4, pw - 4 - xx, r * 0.78 - Math.abs(yy));
    if (e > 0 && e < 2.2) return true;
    const per = r * 1.9;
    const cx = Math.floor(xx / per) * per + per * 0.5;
    const ax = Math.abs(xx - cx), ay = Math.abs(yy);
    const dia = ax + ay;
    return (Math.abs(dia - r * 0.48) < 1.5) || (Math.abs(ay) < 1.3 && ax > r * 0.52);
  };
  if (!at(u, vy)) return at(u - 1.1, vy - 1.4) ? 3 : 0;
  return at(u + 1.1, vy + 1.4) ? 1 : 2;
}

export function paintFoundation(c: PaintCtx, p: FoundationArgs): void {
  const COPE = 14, FRIEZE = 0.62 * H, F1 = COPE + FRIEZE;
  if (p.seamOnly) {
    paintSeamBridge(c, p, COPE, FRIEZE, F1);
    return;
  }
  const centre = p.centre ?? p.w * 0.36;
  const lacq = M.lacqDay;
  const { panels, pils } = friezePanels(p, centre);
  const spouts = drains(p);
  const PILW = 0.32 * H;
  // the foot: the masonry follows the natural karst crest smoothly (no abrupt rectangular step jumps!)
  const foot = (lx: number): number =>
    p.depth
    - 0.40 * H * vnoise(lx / (1.3 * H), 0, 17)
    - 0.16 * H * (0.5 + 0.5 * Math.sin(lx / (0.85 * H) + 1.1))
    + 0.08 * H * (vnoise(lx / (0.3 * H), 4, 21) - 0.5);
  // Organic fractured karst cliff ridges rising gently into the lowest masonry footing (NO flat-topped boxes!)
  const rockTop = (lx: number): number => {
    const swell = Math.max(0, fbm(lx * 0.011, 2.3, 313, 3) - 0.44) * 1.45 * H;
    const crag = (fbm(lx * 0.048, 5.1, 315, 2) - 0.5) * 18;
    return foot(lx) - swell + crag;
  };
  // the courses below the frieze: very different heights (thin bands, tall rows, a deep base course)
  const baseTop = p.depth - 0.78 * H;
  const rows: [number, number][] = [];
  const HEIGHTS = [0.2, 0.42, 0.24, 0.17, 0.36, 0.28, 0.46, 0.2];
  for (let y = F1, k = 0; y < baseTop - 0.15 * H; k++) {
    const hh = Math.round((HEIGHTS[k % HEIGHTS.length]! + 0.06 * hash(k, 1, 23)) * H);
    rows.push([y, Math.min(baseTop, y + hh)]);
    y += hh;
  }
  if (rows.length && rows[rows.length - 1]![1] < baseTop) rows[rows.length - 1]![1] = baseTop;
  rows.push([baseTop, p.depth + 0.8 * H]);
  // the corners where the quoins are laid: both ends and the stair's mouth
  const corners: [number, number][] = [[0, 1], [p.w, -1]];
  if (p.well) corners.push([p.well[0], -1], [p.well[1], 1]);
  // a patch of re-set blocks in a newer stone, ragged
  const patchAt = (lx: number, ly: number): boolean => fbm(lx * 0.006, ly * 0.012, 317, 2) > 0.66;
  // moss clumps hanging off a ledge
  const clump = (lx: number, ledge: number, every: number, seed: number): number => {
    const k = Math.floor(lx / every);
    if (hash(k, 1, seed) < 0.45) return 0;
    const cx = (k + 0.2 + 0.6 * hash(k, 2, seed)) * every, rw = 7 + 16 * hash(k, 3, seed);
    const u = (lx - cx) / rw;
    if (Math.abs(u) > 1) return 0;
    return (1 - u * u) * (4 + 7 * hash(k, 4, seed)) * (0.7 + 0.6 * vnoise(lx * 0.3, ledge, seed));
  };
  // how wet a wall point is under the spouts (0 dry .. 1 soaked): narrow, wandering, each its own length
  const wet = (lx: number, ly: number): number => {
    let best = 0;
    for (const [i, sx] of spouts.entries()) {
      const len = (1.2 + 1.3 * hash(i, 3, 319)) * H;
      const t = (ly - F1 - 0.14 * H) / len;
      if (t < 0 || t > 1) continue;
      const wob = (vnoise(ly * 0.05, i, 321) - 0.5) * 10 + t * (hash(i, 4, 319) - 0.5) * 16;
      const half = 3 + 5 * t + 3 * vnoise(ly * 0.1, i + 7, 323);
      const d = Math.abs(lx - sx - wob) / half;
      if (d < 1) best = Math.max(best, (1 - d) * (1 - t * 0.6));
    }
    return best;
  };
  // (round 5: blend the hard vertical rock-to-frieze seam at lx = 0) paint west to -0.78 H with stepped toothed
  // masonry quoins interlocking into the palace cliff, overlapping karst boulders, hanging moss/vines, and a
  // soft palace-corner overhang shadow so the masonry emerges organically from the cliff rock
  rect(c, -0.78 * H, -2, p.w, p.depth + 0.8 * H, (X, Y, lx, ly) => {
    if (p.well && lx > p.well[0] && lx < p.well[1] && ly < COPE + 2) return 0;
    // --- western seam transition (lx < 0): stepped weathered masonry return + overhanging cliff karst boulders + ivy
    if (lx < 0) {
      const fW = foot(0);
      if (ly > fW + 14) return 0;
      // coping cornice returns gently 0.36 H into the palace terrace foot
      if (ly < COPE) {
        const endC = -0.36 * H + (vnoise(ly * 0.25, 3, 371) - 0.5) * 4;
        if (lx < endC) return 0;
        const westBevel = lx < endC + 3 ? -0.18 : 0;
        return mt(COOL_STONE, face(0.95, SIDE, westBevel ? -0.7 : 0, ly < 4 ? -0.7 : 0.4) - 0.14 + westBevel, X, Y, 0.08, 1, 0);
      }
      // overhanging ivy draping across the masonry corner right at the palace-terrace transition
      if (lx > -0.45 * H && ly < F1 + 0.65 * H) {
        const dropW = 0.5 * H + 0.5 * H * vnoise(lx * 0.22, 9, 377);
        const strandW = Math.sin(lx * 0.38 + Math.sin(ly * 0.09) * 1.4) > 0.22;
        if (ly - COPE < dropW && strandW && fbm(lx * 0.25, ly * 0.2, 379, 2) > 0.43) {
          return tn(P.pine, clamp(0.24 + (ly - COPE) / Math.max(12, dropW) * 0.54, 0.14, 0.94), X, Y, 0.24);
        }
      }
      // stepped frieze abutment meeting the palace terrace cleanly
      if (ly < F1) {
        const stepOut = ly < COPE + FRIEZE * 0.48 ? -0.34 * H : -0.46 * H;
        const wob = (vnoise(ly * 0.18, 7, 373) - 0.5) * 3;
        if (lx < stepOut + wob) return 0;
        const joint = Math.abs(ly - (COPE + FRIEZE * 0.48)) < 1.5;
        const shade = -0.18 - (lx < stepOut + wob + 4 ? 0.12 : 0);
        return mt(COOL_STONE, (joint ? 0.36 : 0.64) + shade + (fbm(lx * 0.15, ly * 0.15, 375, 2) - 0.5) * 0.1, X, Y, 0.15, 1, 0);
      }
      // cliff karst outcrop climbing up the western edge to bridge solidly into the palace cliff (fractured karstFace, zero flat grey wall!)
      let riW = 0;
      while (riW + 1 < rows.length && ly >= rows[riW]![1]) riW++;
      const [wr0, wr1] = rows[riW]!;
      const tooth = (riW % 2 === 0 ? 0.46 : 0.28) * H + (hash(riW, 3, 381) - 0.5) * 8;
      const cliffRise = F1 + 0.22 * H + (vnoise(lx * 0.05, 2, 383) - 0.5) * 18;
      const cliffBot = fW - 4 - Math.max(0, -lx) * 0.4 + (fbm(lx * 0.06, 4.1, 386, 2) - 0.5) * 16;
      if (ly > cliffRise && ly < cliffBot && lx > -0.68 * H + (vnoise(ly * 0.08, 5, 385) - 0.5) * 14) {
        const d = ly - cliffRise;
        if (d < 5 && fbm(lx * 0.28, ly * 0.28, 387, 2) > 0.32) return tn(P.pine, clamp(0.22 + d * 0.11, 0.14, 0.92), X, Y, 0.24);
        const fo = karstFace(lx, ly, d, { bed: 64, col: 20, veg: 0.34, shade: 0.12 }, 389, c.d);
        if (fo.mat === "moss") return tn(P.pine, clamp(0.26 + fo.t * 0.58, 0.16, 0.94), X, Y, 0.20);
        return tn(fo.mat === "warm" && fo.t < 0.44 ? P.stone : P.karst, clamp(fo.t, 0.12, 0.94), X, Y, 0.16);
      }
      if (lx < -tooth || ly > F1 + 0.72 * H) return 0;
      const inYW = ly - wr0;
      const westEdge = lx < -tooth + 2.5;
      if (inYW < 1.6 || westEdge) return mt(COOL_STONE, 0.34, X, Y, 0.2, 1, 0);
      const qTone = (hash(riW, 9, 391) - 0.5) * 0.24 - 0.14;
      const bevW = inYW < 3 ? 0.09 : wr1 - ly < 3 ? -0.08 : 0;
      return mt(COOL_STONE, 0.68 + qTone + bevW + (fbm(lx * 0.14, ly * 0.14, 393, 2) - 0.5) * 0.1, X, Y, 0.12, 1, 0);
    }
    const f = foot(lx);
    if (ly > f) {
      // Where masonry footing grips the karst cliff: weathered stone rubble & muted pine moss feathering softly into rock
      const under = ly - f;
      const pile = 4 + 12 * vnoise(lx * 0.055, 2, 19) + 5 * vnoise(lx * 0.22, 5, 29);
      if (under > pile) return 0;
      const stone = fbm(lx * 0.20, ly * 0.26, 41, 2);
      if (stone > 0.52) return tn(P.karst, clamp(0.42 + (under / pile) * 0.36, 0.28, 0.90), X, Y, 0.22);
      if (stone < 0.38 && under < pile * 0.72) return tn(P.pine, clamp(0.32 + (under / pile) * 0.48, 0.22, 0.92), X, Y, 0.24);
      return tn(P.karst, clamp(0.60 + (under / pile) * 0.28, 0.44, 0.94), X, Y, 0.24);
    }
    // hanging ivy/vine tendrils draping across the palace-to-court seam (lx in 0..0.45 H)
    if (lx < 0.45 * H && ly >= COPE - 2 && ly < F1 + 0.55 * H) {
      const dropLen = (0.35 + 0.65 * Math.max(0, 1 - lx / (0.45 * H))) * (0.65 * H + 0.45 * H * vnoise(lx * 0.18, 4, 397));
      const strand = Math.sin(lx * 0.42 + Math.sin(ly * 0.08) * 1.4) > 0.28;
      if (ly - COPE < dropLen && strand && fbm(lx * 0.26, ly * 0.2, 399, 2) > 0.42) {
        return tn(P.pine, clamp(0.22 + (ly - COPE) / Math.max(12, dropLen) * 0.56, 0.14, 0.94), X, Y, 0.24);
      }
    }
    // Round 80 + Round 82 + Round 83 (W-HUNT-83-04): Deeper, wider weathered cool-slate & mossy transition across
    // the western 3.6 H join + lower global stone albedo so dark mossy NB3 `palace-terrace-e` blends seamlessly into `court.foundation`!
    const westShadow = lx < 3.6 * H ? -0.34 * Math.pow(1 - lx / (3.6 * H), 1.25) - 0.14 : -0.14;
    // Round 69 (W-HUNT-69-09): Subtle weathered stone-joint lichen tucked tightly along coping seam (zero green pizza-triangle wedges!)
    if (ly >= COPE - 1 && ly < COPE + 3 && vnoise(lx * 0.14, 1, 51) > 0.72 && hash(X, Y, 8) > 0.45) {
      return tn(P.pine, 0.48 + (ly - COPE + 1) * 0.10, X, Y, 0.24);
    }
    if (ly < COPE) {
      // the coping: a lit top, a rounded nose, worn smooth along the front, chipped here and there
      if (ly < 2) return mt(COOL_STONE, 1.02 + westShadow * 0.5, X, Y, 0.0, 1, 0);
      const chip = fbm(lx * 0.12, 1, 61, 2) > 0.72 && ly > 9 ? -0.16 : 0;
      return mt(COOL_STONE, face(0.95, SIDE, 0, ly < 6 ? -0.6 : 0.5) - (vnoise(lx * 0.2, 1, 3) > 0.7 ? 0.08 : 0) + chip + westShadow * 0.6, X, Y, 0.0, 1, 0);
    }
    const along = 0.82 + 0.28 * vnoise(lx / (2.6 * H), 9, 77);
    // --- the frieze (Round 74 W-HUNT-74-03: cool weathered slate-limestone + crisp solid overhang shadow, ZERO 4x4 Bayer strip!)
    if (ly < F1) {
      const v = (ly - COPE) / FRIEZE;
      const overhang = ly < COPE + 5 ? -0.34 : ly < COPE + 7 ? -0.16 : 0;
      const drip = vnoise(lx * 0.15, 11, 325) > 0.72 && v < 0.2 + 0.7 * vnoise(lx * 0.04, 12, 327) ? -0.09 : 0;
      if (v < 0.08 || v > 0.92) return mt(COOL_STONE, face(0.9, SIDE, 0, v < 0.08 ? -0.6 : 0.6) * 0.85 * along + overhang + westShadow, X, Y, 0.1, 1, 0);
      // the pilasters' heads: a plain block with a carved lotus boss, worn
      const pc = pils.find((x) => Math.abs(lx - x) < PILW);
      if (pc !== undefined) {
        const e = Math.abs(lx - pc);
        if (e > PILW - 2) return mt(COOL_STONE, (lx < pc ? 0.95 : 0.42) + westShadow, X, Y, 0.1, 1, 0);
        const d = Math.hypot(lx - pc, (v - 0.5) * FRIEZE);
        const petal = d < 0.11 * H && Math.sin(Math.atan2((v - 0.5) * FRIEZE, lx - pc) * 6 + hash(Math.round(pc), 1, 3) * 3) > 0.1;
        const worn = fbm(lx * 0.2, ly * 0.2, 13, 2) > 0.62;
        if (petal && !worn) return mt(COOL_STONE, face(0.92, SIDE, (lx - pc) / (0.12 * H), (v - 0.5) * 2) * 0.95 * along + westShadow, X, Y, 0.0, 1, 0);
        return mt(COOL_STONE, 0.66 * along + overhang + drip + westShadow, X, Y, 0.1, 1, 0);
      }
      const pn = panels.find((q) => lx >= q.x0 && lx < q.x1);
      if (!pn) return mt(COOL_STONE, 0.62 * along + overhang + westShadow, X, Y, 0.1, 1, 0);
      const pw = pn.x1 - pn.x0, u = lx - pn.x0;
      const vy = (v - 0.5) * FRIEZE;
      const inner = Math.min(u - (pils.includes(pn.x0) ? PILW : 6), pw - u - (pils.includes(pn.x1) ? PILW : 6), FRIEZE * 0.4 - Math.abs(vy));
      if (inner < 0) return mt(COOL_STONE, 0.62 * along + overhang + drip + westShadow, X, Y, 0.1, 1, 0);
      if (pn.kind === "repair") {
        if (inner < 1.5) return mt(COOL_STONE, 0.48 + westShadow, X, Y, 0.1, 1, 0);
        return mt(COOL_STONE, 0.9 + (fbm(lx * 0.1, ly * 0.1, 329, 2) - 0.5) * 0.07 + overhang + westShadow, X, Y, 0.0, 1, 0);
      }
      if (inner < 2) return mt(COOL_STONE, 0.46 * along + westShadow, X, Y, 0.1, 1, 0);
      const sun = pn.kind === "sun";
      if (sun && Math.hypot(lx - centre, vy) < 0.27 * H) return mt(COOL_STONE, 0.5 * along + overhang, X, Y, 0.05, 1, 0);
      // distinct carved relief per panel kind (clouds, sea-waves, stepped key-fret, weathered cracked stone)
      let k = 0;
      if (sun) k = carvedCloud(Math.abs(lx - centre) - 0.3 * H, vy, FRIEZE * 0.36, 351);
      else if (pn.kind === "relief") k = carvedWaves(u + hash(pn.seed, 3, 337) * 28, vy, FRIEZE * 0.36);
      else if (pn.kind === "cartouche") k = carvedFret(u, pw, vy, FRIEZE * 0.38);
      else if (pn.kind === "lost") {
        // weathered panel: half its carved clouds flaked away, vertical fissure through the stone
        const fissure = Math.abs(u - pw * 0.44 - Math.sin(vy * 0.25) * 2.5) < 1.1;
        if (fissure) return mt(COOL_STONE, 0.28 * along + overhang + westShadow, X, Y, 0.1, 1, 0);
        k = fbm(lx * 0.05, ly * 0.07, 349 + pn.seed, 2) > 0.52 ? 0 : carvedCloud(u + 19, vy, FRIEZE * 0.34, 361 + pn.seed);
      } else {
        k = carvedCloud(u + hash(pn.seed, 6, 335) * 0.6 * H, vy, FRIEZE * 0.34, 361 + pn.seed);
      }
      const worn = fbm(lx * 0.3, ly * 0.3, 331, 2) > 0.74 ? -0.09 : 0;
      if (k === 2) return mt(COOL_STONE, 0.98 * along + overhang + drip + worn + westShadow, X, Y, 0.05, 1, 0);
      if (k === 1) return mt(COOL_STONE, 0.74 * along + overhang + drip + worn + westShadow, X, Y, 0.05, 1, 0);
      if (k === 3) return mt(COOL_STONE, 0.34 * along + overhang + westShadow, X, Y, 0.05, 1, 0);
      return mt(COOL_STONE, 0.54 * along + overhang + drip + worn + westShadow, X, Y, 0.05, 1, 0);
    }
    // --- the spouts: a stone dragon's head under the frieze, its mouth dark, lit on top
    for (const sx of spouts) {
      const dx = lx - sx, dy = ly - F1;
      if (dy >= 0 && dy < 0.2 * H && Math.abs(dx) < 0.13 * H - dy * 0.25) {
        if (dy > 0.13 * H && Math.abs(dx) < 3) return tn(P.ink, 0.5, X, Y, 0);
        return mt(COOL_STONE, face(0.95, SIDE, dx / (0.13 * H), dy < 3 ? -0.7 : 0.3) * 0.9, X, Y, 0.0, 1, 0);
      }
    }
    const w = wet(lx, ly);
    // --- the wall: courses of different heights, blocks of different lengths, quoins at the corners
    let ri = 0;
    while (ri + 1 < rows.length && ly >= rows[ri]![1]) ri++;
    const [r0, r1] = rows[ri]!;
    const base = r0 >= baseTop;
    const inY = ly - r0;
    // Organic craggy karst limestone rising smoothly into the lowest sandstone footing (matching opening/face.ts!)
    const rt = rockTop(lx);
    if (ly > rt) {
      const d = ly - rt;
      const slope = Math.abs(rockTop(lx + 3) - rockTop(lx - 3)) / 6;
      const mossDepth = clamp(1 - slope * 0.7, 0, 1) * (1.8 + 4.8 * fbm(lx * 0.10, 4.1, 339, 2));
      if (d < mossDepth && fbm(lx * 0.18, ly * 0.18, 340, 2) > 0.38) {
        return tn(P.pine, clamp(0.22 + (d / Math.max(2, mossDepth)) * 0.56, 0.14, 0.92), X, Y, 0.22);
      }
      const fo = karstFace(lx, ly, d, { bed: 64, col: 20, veg: 0.34, shade: 0.06 }, 341, c.d);
      if (fo.mat === "moss") return tn(P.pine, clamp(0.26 + fo.t * 0.58, 0.16, 0.94), X, Y, 0.20);
      const bevelHi = d < 3.5 ? -0.12 * (1 - d / 3.5) : 0;
      const ramp = fo.mat === "warm" && fo.t < 0.44 ? P.stone : P.karst;
      return tn(ramp, clamp(fo.t + bevelHi, 0.10, 0.94), X, Y, 0.16);
    }
    // quoins: big dressed blocks at the corners, long and short by turns
    let quoin: { inX: number; w: number } | null = null;
    if (!base) for (const [cx, dir] of corners) {
      const qw = (ri % 2 ? 0.42 : 0.82) * H;
      const e = (lx - cx) * dir;
      if (e >= 0 && e < qw) { quoin = { inX: dir > 0 ? e : qw - e, w: qw }; break; }
    }
    const pc = !base ? pils.find((x) => Math.abs(lx - x) < PILW + 6) : undefined;
    if (pc !== undefined && !quoin) {
      const e = lx - pc;
      if (Math.abs(Math.abs(e) - PILW) < 1.5) return mt(COOL_STONE, e < 0 ? 0.95 : 0.4, X, Y, 0.2, 1, 0);
      if (e > PILW && e < PILW + 5) return mt(COOL_STONE, 0.48, X, Y, 0.2, 1, 0);
    }
    const patch = !base && !quoin && patchAt(lx, ly);
    const bw = base ? 1.3 * H : patch ? 0.34 * H : (r1 - r0 > 0.33 * H ? 0.9 : 0.58) * H + 0.3 * H * hash(ri, 2, 23);
    const blk = quoin ? { j: 9000 + ri, inX: quoin.inX, w: quoin.w } : blockAt(lx, bw, (ri % 2) * bw * 0.5 + (patch ? 11 : 0), 31 + ri * 7 + (patch ? 3 : 0), 0.6);
    // the patch is laid in thinner courses
    const subY = patch ? inY % (0.17 * H) : inY;
    // skip the vertical mortar line right at lx = 0 so western toothed quoins bridge continuously across x = 0
    const seamBreak = lx < 2 && quoin !== null;
    if ((!seamBreak && blk.inX < (quoin ? 2 : 1.5)) || subY < 1.5 || (base && blk.inX < 2.5)) {
      if (w > 0.25) return tn(P.pine, 0.46, X, Y, 0.16);
      return mt(COOL_STONE, 0.28 - (base ? 0.06 : 0) - w * 0.12 + westShadow * 0.5, X, Y, 0.14, 1, 0);
    }
    // bolder course-to-course and block-to-block tonal steps with stronger sunlit top bevel & crevice contrast
    const courseShift = (hash(ri, 7, 13) - 0.5) * 0.14;
    const tone = (hash(blk.j, ri, 11) - 0.5) * 0.38 + courseShift + (patch ? 0.08 : 0) + (quoin ? 0.08 : 0);
    const bev = quoin ? 4 : Math.max(2, Math.min(4, (Math.min(r1, f) - r0) * 0.12));
    const edge = subY < bev ? 0.17 : (!seamBreak && blk.inX < bev) ? 0.10 : blk.w - blk.inX < bev ? -0.12 : r1 - ly < bev ? -0.11 : 0;
    const rough = base ? (fbm(lx * 0.09, ly * 0.12, 47, 3) - 0.5) * 0.32 : (fbm(lx * 0.15, ly * 0.15, 43, 2) - 0.5) * 0.12;
    const chipped = (base ? fbm(lx * 0.3, ly * 0.3, 53, 2) > 0.74 : fbm(lx * 0.3, ly * 0.3, 343, 2) > 0.78) ? -0.18 : 0;
    if (hash(blk.j, ri, 345) > 0.85 && Math.abs(blk.inX - blk.w * 0.5 - Math.sin(inY * 0.3) * 3 - inY * 0.3) < 0.85) return mt(COOL_STONE, 0.22, X, Y, 0.14, 1, 0);
    const ledgeShade = ly < F1 + 5 + 3 * hash(blk.j, 5, 3) ? -0.22 : 0;
    const damp = Math.max(0, 1 - (f - ly) / (0.65 * H)) * (0.14 + 0.14 * fbm(lx * 0.05, ly * 0.08, 59, 2));
    if (base && inY < 9) {
      const mm = clump(lx, 3, 1.4 * H, 71);
      if (mm > 0 && inY < mm * 0.7) return tn(P.pine, 0.26 + (inY / (mm * 0.7)) * 0.46, X, Y, 0.18);
    }
    if (w > 0.5 && fbm(lx * 0.2, ly * 0.2, 347, 2) > 0.42) return tn(P.pine, 0.44 + (1 - w) * 0.36, X, Y, 0.18);
    if (damp > 0.14 && fbm(lx * 0.14, ly * 0.14, 67, 2) > 0.58) return tn(P.pine, 0.48 + damp, X, Y, 0.18);
    const wetBand = ly - F1 < 0.22 * H + 0.08 * H * vnoise(lx * 0.05, 3, 357) && vnoise(lx * 0.12, ly * 0.02, 359) > 0.3 ? 0.18 : 0;
    const low = clamp((ly - (baseTop - 0.95 * H)) / (0.95 * H), 0, 1);
    const v0 = 0.59 + tone + edge + rough + chipped + ledgeShade + westShadow - w * 0.36 - damp - wetBand - ((ly - F1) / H) * 0.03;
    if (low > 0.15 && fbm(lx * 0.06, ly * 0.09, 361, 3) < low * 0.84) return mt(GREEN_STONE, v0 - low * 0.14, X, Y, 0.05, 1, 0.08);
    return mt(COOL_STONE, v0, X, Y, 0.05, 1, 0.08);
  });
  // (round 3, W2-10) the court's crest at the frieze's middle: crossed blades in a gold ring on the old lacquer
  {
    const cy = COPE + FRIEZE / 2, r = Math.round(0.23 * H);
    rect(c, centre - r - 2, cy - r - 2, centre + r + 2, cy + r + 2, (X, Y, lx, ly) => {
      const d = Math.hypot(lx - centre, ly - cy);
      if (d > r + 1) return 0;
      if (d > r - 2.5) return mt(M.gold, face(0.95, SIDE, (lx - centre) / r, (ly - cy) / r) * 0.95, X, Y, 0.0, 1);
      if (d > r - 4) return mt(lacq, 0.2, X, Y, 0.2, 1);
      return mt(lacq, face(0.9, SIDE) * 0.4, X, Y, 0.15, 1);
    });
    crossedBlades(c, centre, cy, r - 6, (X, Y, _lx, ly) => tn(M.gold, ly < cy ? 0.05 : 0.35, X, Y, 0), (X, Y) => tn(lacq, 0.6, X, Y, 0), (X, Y) => tn(lacq, 0.55, X, Y, 0));
  }
}

/**
 * Drawn on the front plane (rate 1, strictly ly >= 2 below walk line!) directly across the Ink Palace ->
 * Prize Court retaining wall junction (palace-terrace-e meets court.foundation at 176.00 H = lx +0.10 H):
 * - Unified weathered limestone ashlar & staggered corner pilaster in shared P.stone / M.stone / GREEN_STONE
 *   (ZERO jarring orange-brown P.earth LEGO blocks, matching palace-terrace-e's fine stonework on the west
 *   and stepping smoothly into Prize Court's carved frieze cornice & ashlar courses on the east!)
 * - Sculpted fractured karstFace rock crags tapering organically into the cliff below (ZERO blunt flat-bottomed
 *   grey concrete column cutting off in mid-air!)
 * - Lush dark-pine cliff foliage continuing palace-terrace-e's mossy overhang seamlessly into Prize Court!
 */
function paintSeamBridge(c: PaintCtx, p: FoundationArgs, COPE: number, _FRIEZE: number, F1: number): void {
  const seamX = 0.10 * H; // exact world junction (176.00 H) where palace-terrace-e meets court.foundation
  // Shared cool weathered slate-limestone unifying palace-terrace-e and court.foundation seamlessly across 176.0 H!
  const PALACE_STONE = COOL_STONE;
  // 9 refined coursed ashlar / staggered corner-bonding rows bridging palace-terrace-e's fine courses into court.foundation
  // [y0, y1, westEdge, eastEdge, courseH]
  const qRows: [number, number, number, number][] = [
    [COPE, COPE + 18, -0.34 * H, 0.24 * H],
    [COPE + 18, COPE + 37, -0.20 * H, 0.32 * H],
    [COPE + 37, F1 + 2, -0.38 * H, 0.28 * H],
    [F1 + 2, F1 + 22, -0.24 * H, 0.34 * H],
    [F1 + 22, F1 + 44, -0.36 * H, 0.26 * H],
    [F1 + 44, F1 + 66, -0.22 * H, 0.32 * H],
    [F1 + 66, F1 + 88, -0.32 * H, 0.24 * H],
    [F1 + 88, F1 + 110, -0.18 * H, 0.28 * H],
  ];

  // 1. Unified weathered limestone coping & finely coursed stepped masonry corner-bond (strictly ly >= 2!)
  rect(c, -0.52 * H, 2, 0.46 * H, F1 + 124, (X, Y, lx, ly) => {
    // continuous beveled limestone coping slab tying Ink Palace terrace top flush into Prize Court coping
    if (ly < COPE) {
      if (lx < -0.34 * H || lx > 0.36 * H) return 0;
      const e = Math.min(lx + 0.34 * H, 0.36 * H - lx);
      const j = Math.abs(lx - (seamX - 0.14 * H)) < 0.9 || Math.abs(lx - (seamX + 0.12 * H)) < 0.9;
      if (e < 1.3 || j) return mt(COOL_STONE, 0.38, X, Y, 0.15, 1, 0);
      if (ly < 3.5) return mt(PALACE_STONE, 0.96, X, Y, 0.0, 1, 0);
      const chip = fbm(lx * 0.16, ly * 0.20, 411, 2) > 0.72 ? -0.12 : 0;
      return mt(PALACE_STONE, face(0.95, SIDE, 0, ly < 6 ? -0.6 : 0.45) - 0.04 + chip, X, Y, 0.06, 1, 0);
    }
    // subtle horizontal carved stone string-course band at ly = F1 aligning cleanly with Prize Court's frieze bottom
    if (ly >= F1 - 3 && ly < F1 + 5 && lx >= -0.02 * H && lx <= 0.34 * H) {
      const inB = ly - (F1 - 3);
      if (inB < 1.3 || inB > 6.6 || lx < -0.01 * H || lx > 0.32 * H) return P.karst[7]!;
      const lit = inB < 3.2 ? 0.14 : -0.10;
      const rough = (fbm(lx * 0.18, ly * 0.18, 415, 2) - 0.5) * 0.10;
      return mt(COOL_STONE, clamp(0.70 + lit + rough, 0.24, 0.96), X, Y, 0.08, 1, 0);
    }
    // finely coursed weathered ashlar & staggered corner-bonding stones transitioning smoothly from Palace -> Court
    for (let i = 0; i < qRows.length; i++) {
      const [y0, y1, x0, x1] = qRows[i]!;
      if (ly < y0 || ly >= y1) continue;
      // soft cast shadow eastward onto Prize Court wall edge from stepped corner pilaster
      if (lx >= x1 && lx < x1 + 4 && ly > y0 + 2) {
        return mt(COOL_STONE, 0.44, X, Y, 0.2, 1, 0);
      }
      if (lx < x0 || lx > x1) break;
      // subdivide each course into 2-3 Palace-proportioned weathered blocks (never one huge smooth slab!)
      const bw = 24 + (i % 2) * 8;
      const ox = (i % 2) * 11;
      const bi = Math.floor((lx - x0 + ox) / bw);
      const inX = (((lx - x0 + ox) % bw) + bw) % bw;
      const inL = lx - x0, inR = x1 - lx, inT = ly - y0, inB = y1 - ly;
      const isMortar = inT < 1.3 || inL < 1.3 || inR < 1.3 || inX < 1.25;
      const damp = clamp((ly - (F1 + 36)) / 78, 0, 1);
      if (isMortar) {
        if (damp > 0.35 && fbm(lx * 0.22, ly * 0.22, 417 + i, 2) > 0.52) return tn(P.pine, 0.40 + damp * 0.24, X, Y, 0.14);
        return P.karst[8]!;
      }
      // gentle horizontal weather transition: sunlit cool slate west -> slightly cooler damp slate east/low
      const eastT = clamp((lx - x0) / Math.max(1, x1 - x0), 0, 1);
      const bev = inT < 2.6 ? 0.11 : inL < 2.4 || inX < 2.4 ? 0.07 : inR < 2.4 ? -0.10 : inB < 2.2 ? -0.08 : 0;
      const bTone = (hash(i * 7 + bi, 5, 419) - 0.5) * 0.26;
      const rough = (fbm(lx * 0.18, ly * 0.18, 421 + i, 2) - 0.5) * 0.16;
      const chip = fbm(lx * 0.34, ly * 0.34, 423 + i, 2) > 0.74 ? -0.16 : 0;
      const v0 = 0.68 + bTone + bev + rough + chip - damp * 0.18 - eastT * 0.04;
      if (damp > 0.28 && fbm(lx * 0.08, ly * 0.10, 427 + i, 2) < damp * 0.78) {
        return mt(GREEN_STONE, v0 - 0.04, X, Y, 0.08, 1, 0.08);
      }
      return mt(COOL_STONE, v0, X, Y, 0.08, 1, 0.08);
    }
    return 0;
  });

  // 2. Sculpted fractured karstFace cliff crags seating the retaining wall seamlessly into the mountain massif
  //    (tapered organic rock spurs fading naturally into dark cliff fractures — ZERO blunt flat-bottomed concrete slab!)
  const crags: [number, number, number, number, number, number][] = [
    // [x0, x1, topL, topR, botY, seed]
    [-0.50 * H, 0.14 * H, F1 + 0.56 * H, F1 + 0.76 * H, F1 + 1.56 * H, 431],
    [-0.14 * H, 0.42 * H, F1 + 0.80 * H, F1 + 0.94 * H, F1 + 1.68 * H, 433],
    [-0.38 * H, 0.30 * H, F1 + 1.06 * H, F1 + 1.20 * H, F1 + 2.02 * H, 437],
  ];
  const cragL = (k: number, y: number): number => {
    const [x0, , tL, tR, bot, sd] = crags[k]!;
    const t = clamp((y - Math.min(tL, tR)) / Math.max(16, bot - Math.min(tL, tR)), 0, 1);
    const taper = t > 0.55 ? (t - 0.55) * 28 : -t * 7;
    return x0 + taper + (fbm(y * 0.05, k * 3.1, sd + 1, 2) - 0.5) * 14;
  };
  const cragR = (k: number, y: number): number => {
    const [, x1, tL, tR, bot, sd] = crags[k]!;
    const t = clamp((y - Math.min(tL, tR)) / Math.max(16, bot - Math.min(tL, tR)), 0, 1);
    const taper = t > 0.55 ? (t - 0.55) * 30 : -t * 7;
    return x1 - taper + (fbm(y * 0.05, k * 4.3, sd + 3, 2) - 0.5) * 14;
  };
  const cragT = (k: number, x: number): number => {
    const [x0, x1, tL, tR, , sd] = crags[k]!;
    const u = clamp((x - x0) / Math.max(1, x1 - x0), 0, 1);
    return tL + (tR - tL) * u - Math.sin(u * Math.PI) * 10 + (fbm(x * 0.06, k * 2.3, sd + 5, 3) - 0.5) * 16;
  };
  const cragB = (k: number, x: number): number => {
    const [x0, x1, , , bot, sd] = crags[k]!;
    const u = clamp((x - x0) / Math.max(1, x1 - x0), 0, 1);
    return bot - Math.pow(Math.abs(u - 0.5) * 2, 1.4) * 26 + (fbm(x * 0.055, k * 3.7, sd + 7, 3) - 0.5) * 24;
  };
  rect(c, -0.62 * H, F1 + 0.36 * H, 0.54 * H, p.depth + 0.25 * H, (X, Y, lx, ly) => {
    let k = -1;
    for (let i = crags.length - 1; i >= 0; i--) {
      if (ly >= cragT(i, lx) && ly <= cragB(i, lx) && lx >= cragL(i, ly) && lx <= cragR(i, ly)) { k = i; break; }
    }
    if (k < 0) return 0;
    const l = cragL(k, ly), r = cragR(k, ly), t = cragT(k, lx), b = cragB(k, lx);
    const u = (lx - l) / Math.max(1, r - l), d = ly - t;
    const sd = crags[k]![5];
    const mossDepth = 3.0 + 7.0 * fbm(lx * 0.11, k * 4.7, sd + 9, 2);
    if (d < mossDepth && fbm(lx * 0.18, ly * 0.18 + k, sd + 11, 2) > 0.34) {
      return d < 2.2 && u < 0.55
        ? tn(P.moss, clamp(0.46 + u * 0.30, 0.38, 0.88), X, Y, 0.22)
        : tn(P.pine, clamp(0.18 + (d / Math.max(2, mossDepth)) * 0.62, 0.12, 0.94), X, Y, 0.22);
    }
    const fo = karstFace(lx + k * 61, ly + k * 29, d, { bed: 64, col: 20, veg: 0.34, shade: 0.12 + (2 - k) * 0.04 }, sd + 17, c.d);
    if (fo.mat === "moss") return tn(P.pine, clamp(0.24 + fo.t * 0.62, 0.14, 0.94), X, Y, 0.20);
    let val = fo.t;
    if (d < 4.5 && u < 0.72) val -= 0.12 * (1 - d / 4.5);
    if (u < 0.14) val -= 0.14 * (1 - u / 0.14);
    else if (u > 0.78) val += 0.18 * ((u - 0.78) / 0.22);
    // darken lower fracture lip organically so crags melt directly into the dark karst massif beneath
    if (b - ly < 11) val += (1 - (b - ly) / 11) * 0.20;
    if (r - lx < 1.2) val = Math.max(val + 0.18, 0.80);
    return tn(fo.mat === "warm" && val < 0.44 ? P.stone : P.karst, clamp(val, 0.10, 0.94), X, Y, 0.16);
  });

  // 3. Lush dark-pine cliff foliage & ivy draping organically across the coping shoulder AND lower crag shelf
  //    (matching palace-terrace-e's exact deep pine greenery so the terrace vegetation flows seamlessly!)
  rect(c, seamX - 0.54 * H, COPE - 2, seamX + 0.42 * H, F1 + 1.38 * H, (X, Y, lx, ly) => {
    const dx = Math.abs(lx - seamX) / (0.44 * H);
    const yIn = ly - (COPE - 2);
    // upper coping ivy cascade
    let hit = false;
    let depth = 0;
    if (dx <= 1) {
      const drop = (1 - dx * 0.68) * (0.58 * H + 0.48 * H * vnoise(lx * 0.15, 7, 449));
      if (yIn >= 0 && yIn <= drop) {
        const lipCap = yIn < 8 + 6 * vnoise(lx * 0.25, 2, 451) && fbm(lx * 0.3, ly * 0.3, 453, 2) > 0.34;
        const tendril = Math.sin((lx - seamX) * 0.34 + Math.sin(ly * 0.08) * 1.6) > 0.34 && fbm(lx * 0.24, ly * 0.18, 457, 2) > 0.42;
        if (lipCap || tendril) { hit = true; depth = yIn / Math.max(12, drop); }
      }
    }
    // lower cliff-ledge pine scrub bridging palace-terrace-e's mossy rock overhang across seamX
    if (!hit && ly > F1 + 0.36 * H && ly < F1 + 1.18 * H && lx < seamX + 0.28 * H) {
      const shelfY = F1 + 0.56 * H + (lx - (seamX - 0.44 * H)) * 0.28 + (vnoise(lx * 0.12, 3, 463) - 0.5) * 14;
      const distS = Math.abs(ly - shelfY);
      const bushH = 14 + 14 * fbm(lx * 0.14, 5.1, 465, 2) * clamp(1 - (lx - (seamX - 0.44 * H)) / (0.76 * H), 0.15, 1);
      if (distS < bushH && fbm(lx * 0.26, ly * 0.26, 467, 2) > 0.40) {
        hit = true;
        depth = clamp((ly - (shelfY - bushH)) / Math.max(8, bushH * 2), 0, 1);
      }
    }
    if (!hit) return 0;
    const leafCluster = fbm(lx * 0.45, ly * 0.45, 461, 2);
    if (leafCluster < 0.34 || depth > 0.86) return P.pine[5]!;
    const sun = lx < seamX + 4 && depth < 0.45 ? -0.14 : 0.14;
    return leafCluster > 0.66 && depth < 0.42
      ? tn(P.moss, clamp(0.48 + depth * 0.34 + sun, 0.38, 0.90), X, Y, 0.22)
      : tn(P.pine, clamp(0.22 + depth * 0.54 + sun, 0.12, 0.94), X, Y, 0.24);
  });
}
