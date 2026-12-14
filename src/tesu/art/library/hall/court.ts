// The Prize Court on the prow (GDK 5.1, A.3), in the morning: the paved arena with the great
// inked seal lying on it, its masonry foundation (a gold-figured frieze, pilasters, courses
// stepping down onto the karst), the gatehouse porch built against the hall's east wall, the
// Prize Board under its release banner, Bao's gong tower with the great bronze gong (a sprite
// that swings when struck), stone lantern pillars, the Prow Stair's mouth framed by newel
// posts, and at the tip a bench and a stone rail where the land falls away.
//
// Daylight from the upper left (COURT_LIGHT): lit faces up and left, shadows down and right.

import { definePainter, type PaintCtx } from "../../painter.ts";
import { bayer4 } from "../../raster.ts";
import { P } from "../../palette.ts";
import { paintPodium } from "./court-stone.ts";
import { paintFoundation } from "./court-found.ts";
import { COURT_LIGHT } from "./lights.ts";
import { tileRoof } from "./furniture.ts";
import { cloudScroll, plumCrest, rosette, text, textWidth, trophy } from "./signs.ts";
import { M, LitField, bevel, clamp, colBase, cyl, face, fbm, grain, hash, keep, lathe, mt, rect, tn, vnoise, type Ramp } from "./kit.ts";

const H = 96;
const SIDE = -1; // the sun is up and to the left

const lacq = M.lacqDay;
/** Aged outdoor imperial crimson lacquer matched to Foxiang Ge / palace-wing-e (rich oxblood body, dark umber shadow, zero neon tomato-red!). */
const VERM_DAY: Ramp = [P.red[3]!, P.red[3]!, P.red[4]!, P.red[4]!, P.red[5]!, P.red[5]!, P.umber[4]!];
const day = (k = 0.92): number => k;

function woodBox(c: PaintCtx, x0: number, y0: number, x1: number, y1: number, ramp: Ramp, seed: number, lo = 0.1, hi = 1, bev = 3, k = 0.92): void {
  const w = x1 - x0, h = y1 - y0;
  rect(c, x0, y0, x1, y1, (X, Y, lx, ly) => {
    const e = Math.min(lx - x0, x1 - lx, ly - y0, y1 - ly);
    if (e < 1.1) return P.umber[5]!;
    const [nx, ny] = bevel((lx - x0) / w, (ly - y0) / h, bev / w, bev / h);
    return mt(ramp, face(k, SIDE, nx, ny) + grain(lx, ly, seed, h > w) * 0.08, X, Y, lo, hi, 0.10);
  });
}

function fitting(c: PaintCtx, x: number, y: number, sx: number, sy: number, s = 7): void {
  rect(c, Math.min(x, x + sx * s), Math.min(y, y + sy * s), Math.max(x, x + sx * s), Math.max(y, y + sy * s), (X, Y, lx, ly) => {
    const dx = Math.abs(lx - x), dy = Math.abs(ly - y);
    if (dx > 2.4 && dy > 2.4) return 0;
    return mt(M.gold, face(day(), SIDE, sx * 0.3, -sy * 0.3) * 1.05, X, Y, 0.0, 1);
  });
}

// ---------------------------------------------------------------------------
// The arena's floor surface (P3): paving receding from the stands to the play line, the great
// seal lying on it (an ink ring, a square seal, its script left in the stone)
// ---------------------------------------------------------------------------
export interface CourtFloorP {
  w: number;
  /** Plane px per H; how far down it runs. */
  u: number;
  below: number;
  /** The seal's centre (local px) and its radius (px across). */
  seal: [number, number];
}

export const courtFloor = definePainter<CourtFloorP>("court.floor", {
  bounds(p) {
    return [0, -p.below - 0.6 * H, p.w, 2];
  },
  paint(c, p) {
    // (hall loop round 2, W2-10: round 1's receding paving with diagonal shadows was a 3D top) the
    // floor is the walk line seen edge-on; the band behind it is the stands' podium, face-on (court-stone.ts)
    paintPodium(c, { w: p.w, below: p.below });
  },
});

// ---------------------------------------------------------------------------
// The foundation (play): the floor's coping (the walk line), a frieze of gold cartouches on
// grey stone, pilasters, courses stepping down; its foot follows the rock it is built on
// ---------------------------------------------------------------------------
export interface FoundationP {
  w: number;
  /** Depth of the masonry below the floor line (px) at each end and in the middle. */
  depth: number;
  /** The stairwell's mouth (local x range) where the coping breaks and the walls return. */
  well?: [number, number];
  /** Pilasters (local x). */
  pilasters: number[];
  /** (hall loop round 1) Where the frieze breaks for its one carved panel (local x; default 0.36 of w). */
  centre?: number;
  /** (round 5) When true, paints only the western palace-to-court seam transition over op.palace's terrace edge. */
  seamOnly?: boolean;
}

export const foundation = definePainter<FoundationP>("court.foundation", {
  bounds(p) {
    if (p.seamOnly) return [-0.75 * H, -4, 0.72 * H, p.depth + 0.8 * H];
    return [-0.85 * H, -4, p.w + 6, p.depth + 0.8 * H];
  },
  paint(c, p) {
    // (hall loop round 2, W2-11: round 1's was a uniform ashlar tile under a stamped frieze) chunks, never a
    // tile (court-found.ts)
    paintFoundation(c, p);
  },
});

// ---------------------------------------------------------------------------
// The gatehouse porch: vermilion posts on stone bases, a lacquer lintel, the doors ajar with
// the hall's warm light between them, its own small tiled roof against the hall's wall
// ---------------------------------------------------------------------------
export interface GateP {
  /** Width of the porch and the height of its doors (px); the anchor is its west end on the floor. */
  w: number;
  h: number;
  /** Round 70 (W-HUNT-70-06): Skip procedural gatehouse paint when replaced by 1:1 NB3 `court-gatehouse-doors` sprite. */
  artReplaced?: boolean;
}

export const gatehouse = definePainter<GateP>("court.gatehouse", {
  bounds(p) {
    return [-0.55 * p.w - 18, -p.h - 1.68 * H, 1.55 * p.w + 18, 4];
  },
  paint(c, p) {
    if (p.artReplaced) return;
    const W = p.w, D = p.h;
    const lf = new LitField(COURT_LIGHT, undefined, 16);
    void lf;
    // the wall the doors sit in: weathered dark lacquer panels behind
    woodBox(c, 0, -D - 0.64 * H, W, 0, lacq, 3, 0.22, 1, 2);
    // (round 5 -> R19 Foxiang-Ge 1:1 weathered lacquer/timber parity with palace-wing-e directly to its west!)
    const d0 = 0.2 * W, d1 = 0.8 * W, dW = d1 - d0, dcx = (d0 + d1) / 2, leafW = dW / 2;
    const stile = Math.max(4, leafW * 0.1), rail = Math.max(5, D * 0.06);
    const lock0 = D * 0.58, lock1 = lock0 + rail * 0.9, low1 = D - rail * 1.5;
    const cols = 4, rows = 5;
    rect(c, d0, -D, d1, 0, (X, Y, lx, ly) => {
      const y = ly + D, v = y / D;
      const li = Math.abs(lx - dcx), lu = leafW - li;
      const sideS = lx < dcx ? -1 : 1;
      // ajar center gap: warm hall glow receding into shadowed interior depth
      if (li < 4.2) {
        const edgeDark = li > 2.8;
        if (edgeDark) return tn(M.ink, 0.0, X, Y, 0);
        const depthFade = Math.abs(li / 2.8) * 0.45 + (1 - v) * 0.35;
        return tn(M.glow, clamp(0.32 + depthFade, 0, 1), X, Y, 0.35);
      }
      // deep two-step morning cast shadow from the heavy bracketed lintel overhead
      const lintel = y < D * 0.07 ? -0.38 : y < D * 0.16 + Math.sin(lx * 0.28) * 0.8 ? -0.20 : 0;
      const baseDust = y > D - 16 ? -(1 - (D - y) / 16) * 0.10 : 0;
      // shadowed jamb rebate thickness
      if (lu < 3.5) return lu > 2.2 ? mt(VERM_DAY, face(0.9, SIDE) * 0.72 + lintel + baseDust, X, Y, 0.15, 1) : mt(VERM_DAY, 0.20 + lintel, X, Y, 0.25, 1);
      // door frame: proud stiles and top / lock / bottom rails with crisp vertical/horizontal wood grain & arris bevels
      const inStile = lu < 3.5 + stile || li < 4.2 + stile * 0.8;
      const inRail = y < rail || (y > lock0 && y < lock1) || y > low1;
      if (inStile || inRail) {
        const ein = Math.min(Math.abs(lu - 3.5 - stile), Math.abs(li - 4.2 - stile * 0.8), Math.abs(y - rail), Math.abs(y - lock0), Math.abs(y - lock1), Math.abs(y - low1));
        const arris = ein < 1.2 ? 0.12 : ein < 2.2 ? -0.05 : 0;
        const turn = sideS < 0 ? 0.05 : -0.07;
        const gr = grain(lx, ly, 23, !inRail) * 0.10 + (vnoise(lx * 0.22, ly * 0.08, 25) - 0.5) * 0.06;
        return mt(VERM_DAY, face(0.92, SIDE) * 0.78 + turn + arris + lintel + baseDust + gr, X, Y, 0.06, 1);
      }
      // subtle hand-push wear near center seam
      const handZone = Math.max(0, 1 - Math.abs(y - D * 0.56) / (D * 0.13)) * Math.max(0, 1 - li / (leafW * 0.44));
      if (handZone > 0 && fbm(lx * 0.14, ly * 0.14, 37, 2) < handZone * 0.7 - 0.1) return mt(M.wood, face(0.9, SIDE) * 0.58 + lintel, X, Y, 0.25, 1);
      const px0 = sideS < 0 ? d0 + 3.5 + stile : dcx + 4.2 + stile * 0.8;
      const px1 = sideS < 0 ? dcx - 4.2 - stile * 0.8 : d1 - 3.5 - stile;
      // vertical plank joinery seams across door panel boards (matching palace-wing-e carved timber doors)
      const pMod = (((lx - px0) % 13) + 13) % 13;
      const plankSeam = pMod < 1.1 ? -0.14 : pMod < 2.1 ? 0.06 : 0;
      const plankShift = (hash(Math.floor((lx - px0) / 13), sideS < 0 ? 1 : 2, 31) - 0.5) * 0.08;
      // lower raised double-beveled timber coffer panel
      if (y > lock1 && y < low1) {
        const e = Math.min(lx - px0, px1 - lx, y - lock1, low1 - y);
        const topLeft = Math.min(lx - px0, y - lock1) < Math.min(px1 - lx, low1 - y);
        if (e < 1.3) return P.umber[5]!;
        if (e < 4.2) {
          return mt(VERM_DAY, face(0.92, SIDE) * (topLeft ? 0.98 : 0.42) + lintel + baseDust, X, Y, 0.06, 1);
        }
        if (e > 6.5 && e < 8.0) {
          return mt(VERM_DAY, face(0.92, SIDE) * (topLeft ? 0.48 : 0.88) + lintel + baseDust, X, Y, 0.08, 1);
        }
        return mt(VERM_DAY, face(0.92, SIDE) * 0.72 + lintel + baseDust + plankSeam * 0.6 + plankShift + grain(lx, ly, 29, true) * 0.09 + (y > low1 - 6 ? -0.08 : 0), X, Y, 0.08, 1);
      }
      // upper studded field: sculpted 3D domed antique-bronze studs with specular pinpoint & cast drop shadows
      const fw = Math.max(8, px1 - px0), fh = Math.max(8, lock0 - rail);
      const fu = (lx - px0) / fw, fv = (y - rail) / fh;
      const gi = Math.round(fu * cols - 0.5), gj = Math.round(fv * rows - 0.5);
      const sx = px0 + ((gi + 0.5) / cols) * fw, sy = rail + ((gj + 0.5) / rows) * fh;
      const ddx = lx - sx, ddy = y - sy, sr2 = 2.6;
      if (gi >= 0 && gi < cols && gj >= 0 && gj < rows) {
        const sd = Math.hypot(ddx, ddy);
        if (sd < sr2) {
          if (ddx < -0.3 && ddy < -0.3 && sd < 1.2) return P.gold[0]!;
          if (sd > sr2 - 0.7 && ddx + ddy > 0.4) return P.umber[5]!;
          const lit = -(ddx + ddy) / (sr2 * 1.4);
          return mt(M.bronze, face(0.95, SIDE) * (0.64 + lit * 0.48) + lintel * 0.45, X, Y, 0.06, 1);
        }
        if (Math.hypot(ddx - 1.4, ddy - 1.6) < sr2 && ddx > -0.4 && ddy > -0.4) return mt(VERM_DAY, face(0.9, SIDE) * 0.30 + lintel, X, Y, 0.18, 1);
      }
      // sculpted antique-bronze taotie lion-head knockers with dark recessed relief contour & ring cast shadow
      const rx = dcx + sideS * leafW * 0.26, ry = D * 0.49;
      const rd = Math.hypot(lx - rx, y - ry);
      const rdSh = Math.hypot(lx - (rx + 1.5), y - (ry + 1.8));
      if (rd < 9.8 && rd > 6.2 && y > ry - 1) {
        if (rd > 9.0 || rd < 6.9) return P.umber[5]!;
        return mt(M.bronze, face(0.95, SIDE, (lx - rx) / 9.5, 0.25) * 0.98 + (lx < rx - 2 ? 0.14 : 0), X, Y, 0.04, 1);
      }
      const bd = Math.hypot(lx - rx, y - ry + 4);
      if (bd < 7.4) {
        if (bd > 6.3) return P.umber[5]!;
        if (Math.hypot(lx - (rx - 2), y - (ry - 6)) < 1.8) return P.gold[0]!;
        return mt(M.bronze, face(0.95, SIDE, (lx - rx) / 7, (y - ry + 4) / 7) * 0.88, X, Y, 0.08, 1);
      }
      if ((rdSh < 9.6 && rdSh > 6.4 && y > ry + 1) || Math.hypot(lx - (rx + 1.5), y - (ry - 2.2)) < 7.2) {
        return P.umber[5]!;
      }
      return mt(VERM_DAY, face(0.92, SIDE, sideS < 0 ? -0.15 : 0.35, 0) * 0.72 + lintel + plankSeam + plankShift + grain(lx, ly, 5, true) * 0.09, X, Y, 0.08, 1);
    });
    // weathered chiseled multi-block limestone threshold step at the door foot + crisp ground-contact AO (Round 30 P10)
    rect(c, d0 - 9, -1, d1 + 11, 2.5, (_X, _Y, lx, ly) => {
      const edge = lx < d0 - 6 || lx > d1 + 7;
      return edge && ly > 1.0 ? P.karst[7]! : P.karst[8]!;
    });
    rect(c, d0 - 6, -10, d1 + 6, 0, (X, Y, lx, ly) => {
      if (lx < d0 - 4.8 || lx > d1 + 4.8 || ly < -9.0) return P.karst[7]!;
      const joint = Math.abs(lx - dcx) < 1.0 || Math.abs(lx - (d0 + dW * 0.24)) < 0.9 || Math.abs(lx - (d1 - dW * 0.24)) < 0.9;
      if (joint && ly > -8) return P.karst[6]!;
      const rough = (fbm(lx * 0.28, ly * 0.28, 47, 2) - 0.5) * 0.16;
      return mt(M.stone, face(0.95, SIDE, 0, ly < -7 ? -0.9 : 0.3) * (ly < -7 ? 1.12 : 0.84) + rough, X, Y, 0.08, 1);
    });
    // posts on stone bases: Foxiang-Ge aged imperial crimson columns with crisp vertical timber grain, teal/gold capital collar & weathered plinths
    for (const px of [0.1 * W, 0.9 * W]) {
      colBase(c, px, 0.13 * H, 0.42 * H, 0.95, SIDE, 7);
      // weather the stone column base with crisp mortar shadow & subtle dark moss matching palace terrace stonework
      rect(c, px - 0.18 * H, -0.42 * H, px + 0.18 * H, 0, (X, Y, lx, ly) => {
        if (!c.buf.get(X, Y)) return 0;
        if (Math.abs(lx - px) > 0.155 * H && ly > -0.14 * H) return P.karst[7]!;
        if (ly > -7 && fbm(lx * 0.24, ly * 0.24, 17, 2) > 0.64) return tn(P.pine, 0.42, X, Y, 0.24);
        if (fbm(lx * 0.32, ly * 0.32, 19, 2) > 0.76) return mt(M.stone, 0.36, X, Y, 0.16, 1);
        return 0;
      });
      lathe(c, px, -D - 0.50 * H, -0.42 * H, () => 0.13 * H, (X, Y, u, lx, ly) => {
        if (Math.abs(u) > 0.88) return P.umber[5]!;
        const band = (-ly > D + 0.22 * H && -ly < D + 0.30 * H) || (-ly > 1.0 * H && -ly < 1.15 * H);
        if (band) return mt(M.bronze, cyl(0.95, u, SIDE) * 0.94, X, Y, 0.06, 1, 0.12);
        // subtle painted emerald-jade imperial capital trim right above the upper bronze collar
        if (-ly >= D + 0.30 * H && -ly < D + 0.40 * H) {
          return tn(P.jade, clamp(0.44 + (u + 0.4) * 0.28, 0.18, 0.94), X, Y, 0.24);
        }
        const streak = grain(lx, ly, 27, true) * 0.14 + (vnoise(u * 10 + px * 0.05, ly * 0.03, 27) - 0.5) * 0.10;
        const lintelSh = -ly > D + 0.05 * H ? -0.26 : -ly > D - 0.12 * H ? -0.10 : 0;
        return mt(VERM_DAY, cyl(0.92, u, SIDE, 0.10) * 0.88 + streak + lintelSh, X, Y, 0.05, 1, 0.10);
      });
    }
    // painted Foxiang-Ge emerald-teal & antique-gold dougong eave bracket frieze under the jade roof (-D-0.65H .. -D-0.50H)
    rect(c, -0.14 * W, -D - 0.65 * H, 1.14 * W, -D - 0.50 * H, (X, Y, lx, ly) => {
      const u = (lx + 0.14 * W) / (1.28 * W);
      const v = (ly + D + 0.65 * H) / (0.15 * H);
      const eastS = u * 0.18;
      if (v < 0.16) return P.pine[5]!;
      if (v > 0.86) return v > 0.93 ? mt(M.gold, 0.82 - eastS, X, Y, 0.08, 1) : P.umber[5]!;
      const k = (((lx + 0.14 * W) % 16) + 16) % 16 / 16;
      if (k < 0.60) {
        if (v < 0.46) return tn(P.jade, clamp((k < 0.18 ? 0.30 : k < 0.44 ? 0.54 : 0.78) + eastS, 0.14, 0.96), X, Y, 0.24);
        if (v < 0.72 && k > 0.10 && k < 0.50) {
          if (k > 0.22 && k < 0.38 && v > 0.48 && v < 0.66) return mt(M.gold, 0.88 - eastS, X, Y, 0.06, 1);
          return tn(P.jade, clamp(0.50 + eastS, 0.18, 0.95), X, Y, 0.24);
        }
        return P.pine[5]!;
      }
      if (v > 0.32 && v < 0.74) {
        if (k > 0.70 && k < 0.88 && Math.abs(v - 0.53) < 0.12) return mt(M.gold, 0.82 - eastS, X, Y, 0.08, 1);
        return mt(VERM_DAY, 0.52 - eastS, X, Y, 0.16, 1);
      }
      return P.jade[7]!;
    });
    // weathered dark-lacquer lintel architrave with horizontal timber grain, gilt fillets & bronze end-caps
    rect(c, -0.10 * W, -D - 0.50 * H, 1.10 * W, -D - 0.24 * H, (X, Y, lx, ly) => {
      const u = (lx + 0.10 * W) / (1.20 * W), v = (ly + D + 0.50 * H) / (0.26 * H);
      if (u < 0.015 || u > 0.985 || v < 0.04 || v > 0.96) return P.umber[5]!;
      // antique-bronze projecting beam end-caps
      if (u < 0.055 || u > 0.945) {
        const rivet = Math.abs(v - 0.5) < 0.14 && (Math.abs(u - 0.035) < 0.01 || Math.abs(u - 0.965) < 0.01);
        if (rivet) return P.gold[0]!;
        return mt(M.bronze, face(0.94, SIDE, u < 0.5 ? -0.5 : 0.5, v < 0.2 ? -0.6 : 0.2) * 0.92, X, Y, 0.08, 1);
      }
      if (v > 0.10 && v < 0.18) return mt(M.gold, 0.78 - u * 0.18, X, Y, 0.08, 1);
      if (v > 0.84 && v < 0.92) return mt(M.bronze, 0.68 - u * 0.18, X, Y, 0.10, 1);
      const topSh = v < 0.26 ? -0.16 : 0;
      const gr = grain(lx, ly, 9, false) * 0.12 + (vnoise(lx * 0.12, ly * 0.25, 11) - 0.5) * 0.06;
      return mt(lacq, face(0.92, SIDE, 0, v < 0.3 ? -0.3 : 0.2) * 0.76 + topSh + gr, X, Y, 0.06, 1, 0.10);
    });
    // recessed imperial transom plaque with carved bronze molding & subtle wood grain
    rect(c, 0.28 * W, -D - 0.47 * H, 0.72 * W, -D - 0.27 * H, (X, Y, lx, ly) => {
      const u = (lx - 0.28 * W) / (0.44 * W), v = (ly + D + 0.47 * H) / (0.20 * H);
      if (u < 0.025 || u > 0.975 || v < 0.06 || v > 0.94) return P.umber[5]!;
      if (u < 0.055 || u > 0.945 || v < 0.14 || v > 0.86) return mt(M.bronze, face(0.92, SIDE, u < 0.5 ? -0.4 : 0.4, v < 0.5 ? -0.6 : 0.4) * 0.96, X, Y, 0.06, 1);
      return mt(lacq, 0.36 + grain(lx, ly, 13, false) * 0.08 - (v < 0.25 ? 0.10 : 0), X, Y, 0.08, 1);
    });
    // (round 2, W1-2: no pseudo-script) the plaque's mark: the hall's plum-blossom crest between two cloud scrolls
    {
      const pcx = Math.round(0.5 * W), pcy = Math.round(-D - 0.37 * H), r = Math.max(5, Math.round(0.20 * H * 0.74 / 2 - 1));
      plumCrest(c, pcx, pcy, r, (X, Y) => mt(M.gold, 0.92, X, Y, 0.05, 1), (X, Y) => mt(lacq, 0.25, X, Y, 0.1, 1), (X, Y) => mt(M.gold, 1.1, X, Y, 0.05, 1));
      const tail = Math.max(4, 0.22 * W - r - 12);
      cloudScroll(c, Math.round(0.28 * W + 8), pcy - 1, 3, 1, tail, (X, Y) => mt(M.gold, 0.85, X, Y, 0.05, 1));
      cloudScroll(c, Math.round(0.72 * W - 8), pcy - 1, 3, -1, tail, (X, Y) => mt(M.gold, 0.85, X, Y, 0.05, 1));
    }
    tileRoof(c, new LitField(COURT_LIGHT, undefined, 16), SIDE, -0.45 * W, 1.45 * W, -D - 0.64 * H, 0.75 * H, 3, true);
  },
});

export interface GatehouseLanternsP {
  /** Matches `court.gatehouse` width & door height (px); anchor at gatehouse west foot. */
  w: number;
  h: number;
  frame?: number;
}

/**
 * Live 8-frame Prize Court Gatehouse atmosphere (Round 33 P13 + Round 49 P29):
 * - Twin sculpted crimson-and-bronze eave lanterns swaying from projecting lintel beam ends with breathing amber cores & crimson silk tassels
 * - Subtle breathing golden Hall-of-Works glow pulsing along the ajar center door seam
 * - Twin delicate swaying antique-bronze corner eave wind-bells (fūrin) with fluttering gold-bordered vermilion silk tanzaku slips bolted 0px flush onto BOTH upturned emerald-jade roof corner horns (Round 49 P29)
 * - Subtle gliding antique-gold specular shimmer sweeping across the carved lintel plum-blossom crest, flanking cloud scrolls & sculpted taotie lion-head bronze door-knockers (100% pixel-exact 1:1 lock, 0 ghost doubles!)
 */
export const gatehouseLanterns = definePainter<GatehouseLanternsP>("court.gatehouselanterns", {
  bounds(p) {
    return [-0.45 * p.w - 22, -p.h - 0.96 * H, 1.45 * p.w + 22, -8];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const ph = (f / 8) * Math.PI * 2;
    const W = p.w, D = p.h;
    const beamBot = -D - 0.25 * H;

    // 1. Twin sculpted imperial bronze-and-crimson eave lanterns hanging from projecting lintel beam ends
    ([-0.04 * W, 1.04 * W] as const).forEach((ax, i) => {
      const sway = Math.sin(ph + i * 1.4) * 2.4;
      const pulse = 0.5 + 0.5 * Math.sin(ph * 2 + i * 1.8) + 0.16 * Math.cos(ph - i * 0.9);
      const lTop = beamBot + 14;
      const lBot = lTop + 21;
      const cx = ax + sway * 0.75;

      // Pivoting dark-lacquer suspension rod from projecting beam underside
      rect(c, Math.min(ax, cx) - 2, beamBot - 1, Math.max(ax, cx) + 2, lTop + 1, (_X, _Y, lx, ly) => {
        const t = clamp((ly - beamBot) / 14, 0, 1);
        return Math.abs(lx - (ax + (cx - ax) * t)) < 0.9 ? P.umber[5]! : 0;
      });
      // Sculpted antique-bronze crown & base collars
      rect(c, cx - 6, lTop - 2, cx + 6, lTop + 2, (X, Y, lx) => {
        const dx = lx - cx;
        if (Math.abs(dx) > 5.0) return 0;
        if (Math.abs(dx) > 4.0) return P.umber[5]!;
        return tn(M.bronze, dx < 0 ? 0.22 : 0.62, X, Y, 0.08);
      });
      rect(c, cx - 5, lBot - 1, cx + 5, lBot + 2.5, (X, Y, lx) => {
        const dx = lx - cx;
        if (Math.abs(dx) > 4.2) return 0;
        if (Math.abs(dx) > 3.2) return P.umber[5]!;
        return tn(M.bronze, dx < 0 ? 0.28 : 0.65, X, Y, 0.08);
      });
      // Ribbed crimson-lacquer & breathing amber-candle lantern belly (15x21 px)
      rect(c, cx - 8.5, lTop + 1, cx + 8.5, lBot, (X, Y, lx, ly) => {
        const u = (lx - cx) / 7.5, v = (ly - (lTop + 1)) / (lBot - lTop - 1) * 2 - 1;
        const d2 = u * u * 1.05 + v * v * 0.92;
        if (d2 > 1) return 0;
        if (d2 > 0.80) return P.umber[5]!;
        const rib = u / Math.max(0.25, Math.sqrt(Math.max(0.01, 1 - v * v * 0.9)));
        if (Math.abs(Math.abs(rib) - 0.45) < 0.095) return tn(VERM_DAY, 0.42, X, Y, 0);
        const core = Math.hypot((u + 0.1) * 1.15, v * 1.05);
        if (core < 0.38 + pulse * 0.14) return tn(M.glow, clamp(core * 1.45 - pulse * 0.16, 0, 0.88), X, Y, 0.22);
        return tn(VERM_DAY, clamp(0.36 + (u + 0.2) * 0.32 + Math.abs(v) * 0.22 - pulse * 0.08, 0.24, 0.92), X, Y, 0.22);
      });
      // Fluttering gold-collared crimson silk tassel
      rect(c, cx - 6, lBot + 2, cx + 6, lBot + 14, (X, Y, lx, ly) => {
        const vv = clamp((ly - (lBot + 2)) / 11, 0, 1);
        const tx = cx + sway * 1.25 * vv;
        const dx = lx - tx;
        if (vv < 0.20) return Math.abs(dx) < 1.5 ? P.gold[0]! : 0;
        if (Math.abs(dx) > 1.1 + vv * 0.95) return 0;
        return tn(VERM_DAY, dx < 0 ? 0.32 : 0.64, X, Y, 0.12);
      });
    });

    // 2. Subtle breathing golden Hall-of-Works glow pulsing softly inside the ajar center door seam
    const dcx = 0.5 * W;
    const doorPulse = 0.5 + 0.5 * Math.sin(ph + 0.6);
    rect(c, dcx - 2.6, -D + 16, dcx + 2.6, -12, (X, Y, lx, ly) => {
      const li = Math.abs(lx - dcx);
      if (li > 2.4) return 0;
      const v = clamp((ly + D) / D, 0, 1);
      const toneV = clamp(0.18 + (li / 2.4) * 0.42 + (1 - v) * 0.28 - doorPulse * 0.22, 0.02, 0.92);
      return tn(M.glow, toneV, X, Y, 0.30);
    });

    // 3. Twin delicate swaying antique-bronze corner eave wind-bells (fūrin) + fluttering gold-bordered
    //    vermilion silk tanzaku slips bolted 0px flush onto BOTH upturned emerald-jade roof corner horns (Round 49 P29)
    {
      const rh = 0.75 * H;
      const eave = -D - 0.64 * H;
      const span = 0.95 * W;
      const hornOut = Math.min(11, rh * 0.24) - 4.5;
      const adx = span + hornOut;
      const axN = Math.min(1.12, adx / Math.max(1, span));
      const tipLift = rh * 0.25 * Math.pow(Math.max(0, axN - 0.54) / 0.46, 2.2);
      const hookY = eave - tipLift + 0.5;

      for (const side of [-1, 1] as const) {
        const hx = dcx + side * adx;
        const bPh = ph + (side < 0 ? 0.4 : 1.85);
        const bellSway = Math.sin(bPh) * 1.9 + 0.45;
        const slipFlutter = Math.sin(bPh - 0.65) * 2.4 + Math.cos(bPh * 2) * 0.6;
        const bellTop = hookY + 5;
        const bellBot = bellTop + 8;
        const bcx = hx + bellSway * 0.65;

        // Forged antique-bronze eye bolt seated 0px flush into upturned eave soffit + fine hanging wire
        rect(c, Math.min(hx, bcx) - 2, hookY - 2, Math.max(hx, bcx) + 2, bellTop + 1, (_X, _Y, lx, ly) => {
          if (ly <= hookY + 1.2) {
            const ed = Math.hypot(lx - hx, ly - hookY);
            if (ed < 1.8) return ed < 1.0 ? P.gold[0]! : P.umber[5]!;
            return 0;
          }
          const t = clamp((ly - hookY) / 5, 0, 1);
          const wx = hx + (bcx - hx) * t;
          return Math.abs(lx - wx) < 0.85 ? P.umber[5]! : 0;
        });

        // Flared sculpted antique-bronze lotus wind-bell dome + sunlit swinging specular glint + clapper bead
        rect(c, bcx - 5.5, bellTop - 1, bcx + 5.5, bellBot + 3, (X, Y, lx, ly) => {
          const v = (ly - bellTop) / (bellBot - bellTop);
          if (v < 0) return Math.abs(lx - bcx) < 1.3 ? P.umber[5]! : 0;
          if (v <= 1.0) {
            const halfW = 1.6 + Math.pow(v, 0.72) * 2.4 + (v > 0.75 ? (v - 0.75) * 3.0 : 0);
            const dx = lx - (bcx + bellSway * 0.22 * v);
            const ad = Math.abs(dx);
            if (ad > halfW + 0.7) return 0;
            if (ad > halfW - 0.55 || v > 0.88) return P.umber[5]!;
            // Crisp sunlit left specular ridge that shifts softly as the bell swings
            const specX = -halfW * 0.42 + bellSway * 0.14;
            if (Math.abs(dx - specX) < 0.95 && v > 0.14 && v < 0.82) return P.gold[0]!;
            const u = dx / Math.max(1, halfW);
            const shade = clamp(0.24 + (u + 0.35) * 0.46 + (v > 0.65 ? 0.14 : 0), 0.10, 0.86);
            return tn(M.bronze, shade, X, Y, 0.12);
          }
          // Tiny hanging bronze clapper bead & silk cord right below hollow bell mouth (0px air gap into tanzaku!)
          const cy = bellBot + 1.3;
          const cxBead = bcx + bellSway * 0.45;
          const cd = Math.hypot(lx - cxBead, ly - cy);
          if (cd < 1.35) return cd < 0.75 ? P.gold[0]! : P.umber[5]!;
          if (ly >= bellBot && Math.abs(lx - cxBead) < 0.75) return P.umber[5]!;
          return 0;
        });

        // Fluttering narrow vertical gold-bordered vermilion silk tanzaku slip catching the morning breeze
        const slipTop = bellBot + 2.0;
        const slipH = 12.5;
        rect(c, bcx - 7, slipTop, bcx + 9, slipTop + slipH + 1, (X, Y, lx, ly) => {
          const vv = clamp((ly - slipTop) / slipH, 0, 1);
          const sx = bcx + bellSway * 0.45 + (1.1 + slipFlutter * 0.75) * Math.pow(vv, 1.25);
          const dx = lx - sx;
          // Swallowtail V-notch at the very bottom of the silk slip
          if (vv > 0.84 && Math.abs(dx) < (vv - 0.84) * 9.0) return 0;
          if (Math.abs(dx) > 1.85) return 0;
          if (vv < 0.10 || Math.abs(dx) > 1.25) return P.gold[0]!;
          return tn(VERM_DAY, clamp(0.28 + (dx > 0 ? 0.28 : 0) + vv * 0.18, 0.16, 0.82), X, Y, 0.12);
        });
      }
    }

    // 4. Subtle gliding antique-gold specular shimmer sweeping 1:1 across the Gatehouse's carved lintel
    //    plum-blossom crest & flanking golden cloud scrolls (0px bleed onto dark-lacquer plaque!)
    {
      const pcx = Math.round(0.5 * W);
      const pcy = Math.round(-D - 0.37 * H);
      const r = Math.max(5, Math.round(0.20 * H * 0.74 / 2 - 1));
      const tail = Math.max(4, 0.22 * W - r - 12);
      const sweepX = 0.24 * W + ((f + 0.5) / 8) * (0.52 * W);
      const glintCol = (X: number, Y: number, lx: number, ly: number): number => {
        const dist = Math.abs((lx - sweepX) + (ly - pcy) * 0.55);
        if (dist > 8.5) return 0;
        if (dist < 2.6) return P.paper[0]!;
        if (dist < 5.4) return P.gold[0]!;
        return bayer4(X, Y) < 0.5 ? P.gold[0]! : 0;
      };
      const none = (): number => 0;
      plumCrest(c, pcx, pcy, r, glintCol, none, glintCol);
      cloudScroll(c, Math.round(0.28 * W + 8), pcy - 1, 3, 1, tail, glintCol);
      cloudScroll(c, Math.round(0.72 * W - 8), pcy - 1, 3, -1, tail, glintCol);
    }

    // 5. Subtle sunlit bronze specular catchlight on BOTH sculpted taotie lion-head door-knockers (0 ghost doubles!)
    {
      const d0 = 0.21 * W, d1 = 0.79 * W, leafW = (d1 - d0) / 2;
      const ry = D * 0.49;
      for (const sideS of [-1, 1] as const) {
        const rx = dcx + sideS * leafW * 0.26;
        const kWave = 0.5 + 0.5 * Math.sin(ph - (sideS < 0 ? 0.35 : 1.15));
        if (kWave < 0.42) continue;
        const ky = ry - D;
        rect(c, rx - 10, ky - 11, rx + 10, ky + 10, (X, Y, lx, ly) => {
          const y = ly + D;
          // Sunlit upper-left boss specular catchlight (strictly inside static taotie medallion)
          const bossD = Math.hypot(lx - (rx - 2), y - (ry - 6));
          if (bossD < 2.15) {
            if (bossD < 1.25 && kWave > 0.76) return P.paper[0]!;
            return P.gold[0]!;
          }
          // Upper-left sunlit bronze ring rim catchlight (strictly inside static ring body rd in [7.0..8.8])
          const rd = Math.hypot(lx - rx, y - ry);
          if (rd > 7.05 && rd < 8.75 && y > ry - 0.8 && y < ry + 6.5 && lx < rx - 1.5) {
            if (kWave > 0.80 && Math.abs(y - (ry + 2.2)) < 2.2) return P.paper[0]!;
            return bayer4(X, Y) < (kWave - 0.35) * 1.4 ? P.gold[0]! : 0;
          }
          return 0;
        });
      }
    }
  },
});

// ---------------------------------------------------------------------------
// The Prize Board: a black-lacquer board on legs, a small roof, one gold-framed plaque per
// product with its champion's emblem; over it on two poles the newest release's banner
// ---------------------------------------------------------------------------
export interface BoardP {
  plaques: string[];
  /** Skip static eave lanterns so live swaying `court.boardlanterns` sprite replaces them cleanly (Round 26 P6). */
  noLanterns?: boolean;
  /** Skip procedural body when replaced by 1:1 NB3 pixel-art `court-prize-board-art` sprite (Round 69). */
  artReplaced?: boolean;
}

/**
 * Hand-crafted 13x13 imperial seal calligraphy bitmap for 雪 (Snow / Yuki):
 * crisp 雨 canopy with four separated raindrops above three-bar ヨ, designed for
 * strict 1:1 native pixel rendering inside the YUKI Prize Board crimson seal.
 */
const YUKI_SNOW_GLYPH: readonly string[] = [
  "..#########..",
  "......#......",
  ".###########.",
  ".#....#....#.",
  ".#.##.#.##.#.",
  "......#......",
  "...##.#.##...",
  ".............",
  "..#########..",
  "..........#..",
  "...########..",
  "..........#..",
  "..#########..",
];

function inSnowGlyph(gx: number, gy: number): boolean {
  if (gy < 0 || gy >= YUKI_SNOW_GLYPH.length || gx < 0 || gx >= 13) return false;
  return YUKI_SNOW_GLYPH[gy]![gx] === "#";
}

/**
 * Six-fold crystalline snow-flower mandala geometry in unit medallion coords (u, v).
 * Returns: 0 = empty, 1 = sunlit crystal bevel facet, 2 = shaded antique-gold facet,
 * 3 = frost-ivory specular core / tip, 4 = recessed shadow rim.
 */
function snowFlowerPixel(u: number, v: number): number {
  const rN = Math.hypot(u, v);
  if (rN < 0.34 || rN > 0.89) return 0;
  // Primary 6 axes oriented vertically (-90°, +90°) and ±30°, ±150° (classic imperial Sekka crest)
  const sector = Math.PI / 3;
  const a0 = Math.atan2(v, u) + Math.PI / 2;
  const modA = ((a0 % sector) + sector) % sector;
  const signedDa = modA <= sector / 2 ? modA : modA - sector;
  const da = Math.abs(signedDa);
  const along = rN * Math.cos(da);
  const perp = rN * Math.sin(da);

  // 1. Primary tapered hexagonal crystalline ray with sculpted upper-left/lower-right ridge bevel
  if (along >= 0.38 && along <= 0.86) {
    const wSpine = along < 0.72
      ? 0.068 - (along - 0.40) * 0.042
      : Math.max(0, (0.86 - along) * 0.42);
    if (perp <= wSpine) {
      // Gleaming frost-ivory tip diamond & ridge catchlight on upper-left facing facets
      if (along > 0.74 && perp < wSpine * 0.55) return 3;
      const sunSide = (u + v) < 0.25 ? signedDa <= 0 : signedDa < -0.015;
      if (perp < 0.022 && along < 0.78) return 3;
      return sunSide ? 1 : 2;
    }
    // Bifurcated 60° crystalline chevron barb pair branching at along = 0.54
    const bAlong = (along - 0.54) * 0.5 + perp * 0.8660254;
    const bPerp = Math.abs(-(along - 0.54) * 0.8660254 + perp * 0.5);
    if (bAlong >= 0.015 && bAlong <= 0.24) {
      const bw = 0.046 * (1 - bAlong / 0.28);
      if (bPerp <= bw) {
        if (bAlong > 0.16 && bPerp < bw * 0.5) return 3;
        return (u + v) < 0.3 ? 1 : 2;
      }
    }
  }

  // 2. Subordinate gilded rhombic crystal buds halfway between primary spokes (30° offset)
  const subDa = Math.abs(modA - Math.PI / 6);
  const subAlong = rN * Math.cos(subDa);
  const subPerp = rN * Math.sin(subDa);
  const bud = Math.abs(subAlong - 0.59) * 0.56 + subPerp;
  if (bud < 0.072) {
    if (bud < 0.026) return 3;
    return (u + v) < 0.2 ? 1 : 2;
  }
  // Tiny gilded pearl stud punctuating the outer filigree ring along each subordinate axis
  if (Math.hypot(subAlong - 0.80, subPerp) < 0.036) return (u + v) < 0.2 ? 3 : 1;

  return 0;
}

/**
 * Each product's mark as an heirloom imperial cloisonne enamel seal: a sculpted double-grooved antique-gold
 * bezel lit from the upper left with a glint on its shoulder, a rich glossy cloisonne lacquer field, and the
 * raised imperial crest. dexClient: guardian lion's head on crimson lacquer; YUKI: imperial midnight-indigo
 * lacquer with a radiating six-fold antique-gold & frost-ivory crystalline snow-flower mandala framing a
 * chamfered cinnabar-vermilion imperial seal bearing the gilded 雪 calligraphy mark at 1:1 native pixel parity.
 */
function emblem(c: PaintCtx, id: string, cx: number, cy: number, s: number): void {
  const R = 15 * s, RIM = Math.max(3.5, 0.18 * R);
  const lion = id === "dexclient";
  // Imperial dark midnight-indigo cloisonne lacquer matching the Prize Board & Herald Bao (ZERO bright sky-blue!)
  const FIELD: Ramp = lion ? M.verm : [P.dusk[1]!, P.dusk[2]!, P.dusk[3]!, P.dusk[4]!, P.dusk[5]!, P.ink[0]!];
  rect(c, cx - R - 2, cy - R - 2, cx + R + 2, cy + R + 2, (X, Y, lx, ly) => {
    const dx = lx - cx, dy = ly - cy, d = Math.hypot(dx, dy);
    if (d > R + 1.2) return 0;
    const nx = dx / R, ny = dy / R;
    // Soft carved recession shadow ringing the outer antique-gold bezel onto the cream silk parchment
    if (d > R) return nx + ny > 0.1 ? P.umber[5]! : P.stone[4]!;
    if (d > R - RIM) {
      // Sculpted double-grooved heirloom antique-gold cloisonne bezel with sunlit upper-left catchlight
      const t = (d - (R - RIM)) / RIM; // 0 inner lip .. 1 outer edge
      if (t > 0.88) return nx + ny > 0 ? P.umber[5]! : P.bronze[4]!;
      if (t < 0.18 || Math.abs(t - 0.56) < 0.09) return mt(M.bronze, 0.38, X, Y, 0.08, 1);
      const roll = (t - 0.52) * 1.7;
      const lit = face(0.98, SIDE, nx * roll, ny * roll) * 1.02;
      if (Math.abs(Math.atan2(ny, nx) + 2.32) < 0.20 && t > 0.25 && t < 0.78) return P.paper[0]!;
      return mt(M.gold, lit, X, Y, 0.04, 1, 0.14);
    }
    const f = R - RIM;
    const u = dx / f, v = dy / f;
    const rN = Math.hypot(u, v);
    // Fine concentric antique-gold filigree inner wire & curved lacquer glaze dome sheen
    if (Math.abs(rN - 0.91) < 0.032) return mt(M.gold, 0.68 - (u + v) * 0.22, X, Y, 0.04, 1);
    const sheen = Math.abs(Math.hypot(u + 0.16, v + 0.16) - 0.80) < 0.05 && u + v < -0.58;
    const field = (): number => {
      if (sheen) return lion ? mt(M.verm, 0.95, X, Y, 0.0, 1) : P.dusk[0]!;
      return mt(FIELD, 0.70 - (u + v) * 0.18 - rN * 0.20, X, Y, lion ? 0.14 : 0.06, 1, 0.16);
    };
    if (lion) {
      const st = lionThread(u / 0.66, (v + 0.02) / 0.6, lx, ly, 0.9, X, Y);
      return st || field();
    }

    // --- YUKI Imperial Gilded-Lacquer & Crimson-Seal Snow Crest (雪) ---
    // 1. Central chamfered octagonal cinnabar-vermilion imperial seal framed in sculpted antique gold
    //    Sized tightly around the 1:1 native 13x13 雪 bitmap so the glyph has generous crimson lacquer breathing room
    const sealInner = s >= 1.9 ? 8.8 / f : 0.36;
    const sealGold = sealInner + 2.0 / f;
    const sealRim = sealGold + 1.0 / f;
    const au = Math.abs(u), av = Math.abs(v), diag = au + av;
    if (au <= sealRim && av <= sealRim && diag <= sealRim * 1.56) {
      // Recessed dark lacquer drop-rim separating the crimson seal from the radiating golden snow-crystal spokes
      if (au > sealGold || av > sealGold || diag > sealGold * 1.56) {
        return (u + v) > -0.05 ? P.ink[0]! : P.umber[5]!;
      }
      // Sculpted antique-gold seal border beveled to upper-left morning sun
      if (au > sealInner || av > sealInner || diag > sealInner * 1.56) {
        const edgeLit = (u + v) < 0 ? 1.02 : 0.56;
        return mt(M.gold, edgeLit - (u + v) * 0.25, X, Y, 0.02, 1, 0.10);
      }
      // Strict 1:1 native pixel-art 雪 calligraphy carved in gleaming gold-ivory with 1px dark crimson bevel shadow
      const gx = s >= 1.9 ? Math.round(dx) + 6 : Math.round((u / sealInner) * 6.4) + 6;
      const gy = s >= 1.9 ? Math.round(dy) + 6 : Math.round((v / sealInner) * 6.4) + 6;
      if (inSnowGlyph(gx, gy)) {
        const hi = gx + gy < 11;
        return hi ? P.paper[0]! : P.gold[0]!;
      }
      if (inSnowGlyph(gx - 1, gy - 1)) return P.umber[5]!;
      // Rich imperial cinnabar-vermilion seal lacquer body matching the Prize Board header & YUKI nameplate
      const sealShade = 0.78 - (u + v) * 0.26 - Math.hypot(u, v) * 0.22;
      return mt(M.verm, clamp(sealShade, 0.26, 0.96), X, Y, 0.06, 1, 0.14);
    }

    // 2. Six-fold sculpted antique-gold & frost-ivory crystalline snow-flower mandala on midnight-indigo lacquer
    const fl = snowFlowerPixel(u, v);
    if (fl === 3) return (u + v) < 0.35 ? P.paper[0]! : P.gold[0]!;
    if (fl === 1) return mt(M.gold, clamp(0.96 - (u + v) * 0.18, 0.50, 1.06), X, Y, 0.02, 1, 0.10);
    if (fl === 2) return mt(M.gold, clamp(0.64 - (u + v) * 0.16, 0.30, 0.86), X, Y, 0.04, 1, 0.12);

    // Subtle 1px recessed cast shadow down-right of the raised gold crystal rays on the indigo lacquer
    const shOff = 1.1 / f;
    if (snowFlowerPixel(u - shOff, v - shOff) > 0) return P.ink[0]!;

    return field();
  });
}

/**
 * (hall loop round 2, W2-13: round 1's dot-eyed, grid-toothed mask read as a cartoon) the guardian lion's
 * head, embroidered on the release banner (and raised on the dexClient seal) in the gacha idiom: a mane
 * of snail-shell curls in two rings with a curled beard under the chin, a heavy carved brow, fierce
 * slanted eyes with gold irises, a broad nose with flared nostrils, curled cheeks, an open mouth with
 * fangs, a tongue; a small bronze jewel on the brow. Gold satin on red lacquer, every part in thread
 * (stitch grooves along its own direction), lit by the cloth's fold under it. (u, v) is the cloth point
 * in the face's unit circle; 0 where the head isn't.
 */
function lionThread(u: number, v: number, lx: number, ly: number, lit: number, X: number, Y: number): number {
  const r = Math.hypot(u, v);
  const groove = (dir: number): number => ((((lx * dir + ly) % 3) + 3) % 3 < 1 ? -0.07 : 0);
  const gold = (k: number): number => mt(M.gold, lit * k, X, Y, 0.12, 1);
  const red = (k: number): number => mt(M.verm, lit * k, X, Y, 0.2, 1);
  // a snail-shell curl at (cu, cv), radius cr: gold coils, its spiral groove red lacquer, lit up and left
  const curl = (cu: number, cv: number, cr: number): number => {
    const du = u - cu, dv = v - cv, d = Math.hypot(du, dv) / cr;
    if (d > 1) return 0;
    const sp = (((Math.atan2(dv, du) / (Math.PI * 2) + d * 1.9) % 1) + 1) % 1;
    if (sp < 0.27 && d > 0.15) return red(0.5 - d * 0.1);
    return gold(0.95 - (du + dv) / cr * 0.18 - d * 0.12);
  };
  // --- the face (drawn over the mane's inner ring)
  if (r < 0.9 && v > -0.95) {
    // the jewel on the brow
    const jr = Math.hypot(u, v + 0.6);
    if (jr < 0.11) return mt(M.bronze, lit * (jr < 0.04 ? 1.15 : u + v + 0.6 < 0 ? 1.0 : 0.65), X, Y, 0.0, 1);
    if (jr < 0.15) return gold(0.55);
    // the brow: two heavy ridges arching over the eyes, lit along their tops, a shadow under them
    const au = Math.abs(u);
    if (au > 0.06 && au < 0.74) {
      const vb = -0.27 - 0.11 * Math.sin(Math.PI * Math.min(1, (au - 0.06) / 0.68));
      const dv = v - vb;
      if (dv > -0.07 && dv < 0.06) return gold(dv < -0.03 ? 1.08 : 0.82 + groove(1.4) * 0.5);
      if (dv >= 0.06 && dv < 0.1) return red(0.42);
    }
    // (round 3, W2-11: dot eyes) the eyes: big almonds, fierce (outer corners up), a heavy ink upper lid that
    // sweeps out past the corner, a gold iris filling most of the eye, a slit pupil, a glint; the white only at
    // the inner corner
    for (const sgn of [-1, 1]) {
      const du = u - sgn * 0.34, dv = v + 0.1 + du * 0.45 * sgn;
      const e = (du / 0.24) ** 2 + (dv / 0.11) ** 2;
      const lid = dv < -0.04 && dv > -0.16 && Math.abs(du + sgn * 0.03) < 0.27 && e < 2.1 && e > 0.55;
      if (lid) return tn(M.ink, 0.0, X, Y, 0);
      if (e < 1) {
        if (e > 0.7 && dv > 0) return tn(M.ink, 0.3, X, Y, 0);
        if (Math.abs(du) < 0.022 && Math.abs(dv) < 0.075) return tn(M.ink, 0.0, X, Y, 0);
        if (Math.hypot(du + 0.05 * sgn, dv + 0.035) < 0.025) return mt(M.paper, 1.1, X, Y, 0.0, 1);
        if (Math.abs(du) < 0.16) return mt(M.gold, 1.0 - Math.abs(du) * 1.5 - (dv < -0.02 ? 0.2 : 0), X, Y, 0.0, 1);
        return du * sgn < 0 ? mt(M.paper, lit * 0.85, X, Y, 0.1, 1) : mt(M.gold, 0.6, X, Y, 0.1, 1);
      }
    }
    // the cheeks: a curl on each side
    for (const sgn of [-1, 1]) {
      const k = curl(sgn * 0.6, 0.18, 0.2);
      if (k) return k;
    }
    // the mouth: open, an ink lip line round it, fangs down from the top and up from the bottom, a tongue
    if (v > 0.33 && v < 0.82) {
      const t = (v - 0.33) / 0.49;
      const half = 0.46 * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2 * 0.55));
      if (au < half) {
        if (au > half - 0.045 || t < 0.06 || t > 0.95) return tn(M.ink, 0.3, X, Y, 0);
        // the fangs: two long ones from the top, two short from the bottom
        if (Math.abs(au - 0.27) < 0.055 * (1 - (t - 0.06) / 0.45) && t < 0.5) return mt(M.paper, lit * (u < 0 ? 1.05 : 0.85), X, Y, 0.0, 1);
        if (Math.abs(au - 0.17) < 0.045 * (1 - (0.95 - t) / 0.32) && t > 0.62) return mt(M.paper, lit * 0.9, X, Y, 0.0, 1);
        // (round 3, W2-11: a grid of teeth) the upper gum dark under the lip, two small incisors between the fangs
        if (t < 0.16) return au < 0.11 && t > 0.06 ? mt(M.paper, lit * 0.8, X, Y, 0.1, 1) : red(0.12);
        // the tongue and the dark of the mouth
        if (Math.hypot(u / 0.24, (t - 0.78) / 0.16) < 1) return mt(P.red, lit * 0.8, X, Y, 0.0, 1);
        return red(0.18);
      }
    }
    // the nose: a broad bulb, its bridge lit on the left, flared nostrils
    const nb = Math.hypot(u / 0.21, (v - 0.13) / 0.13);
    for (const sgn of [-1, 1]) if (Math.hypot(u - sgn * 0.1, v - 0.19) < 0.045) return tn(M.ink, 0.4, X, Y, 0);
    if (nb < 1) return gold((u < -0.05 ? 1.05 : 0.82) - (v > 0.19 ? 0.12 : 0) + groove(-0.5));
    if (au < 0.07 && v > -0.3 && v < 0.05) return gold((u < 0 ? 1.0 : 0.78) + groove(-0.4));
    // the face: gold satin, its stitches running diagonally, a little noise in the thread
    return gold(0.78 - (u + v) * 0.08 + groove(0.8) + (vnoise(lx * 0.4, ly * 0.4, 13) - 0.5) * 0.05);
  }
  // --- the mane: two rings of curls round the face, a curled beard under the chin
  const ang = Math.atan2(v, u);
  if (v < 0.75) {
    for (const [ring, n, cr, off] of [[1.0, 13, 0.21, 0], [1.26, 15, 0.18, 0.5]] as const) {
      const k = Math.round(((ang / (Math.PI * 2)) * n) - off);
      for (const kk of [k - 1, k, k + 1]) {
        const a = ((kk + off) / n) * Math.PI * 2;
        const cv = Math.sin(a) * ring;
        if (cv > 0.75) continue;
        const cc = curl(Math.cos(a) * ring, cv, cr);
        if (cc) return cc;
      }
    }
  }
  for (let i = 0; i < 5; i++) {
    const bu = (i - 2) * 0.22, bv = 0.95 + (i % 2) * 0.16 + Math.abs(i - 2) * -0.05;
    const cc = curl(bu, bv, 0.17);
    if (cc) return cc;
  }
  // the dark lacquer between the curls, so the mane reads as one mass
  if (r < 1.2 && v < 0.85) return red(0.3);
  if (Math.abs(u) < 0.55 && v > 0.8 && v < 1.08) return red(0.3);
  return 0;
}

/**
 * YUKI's embroidered crest for the overhead royal-indigo silk release banner: six-fold gilded
 * crystalline snow-flower mandala surrounding a crimson-lacquer imperial seal bearing 雪,
 * satin-stitched directly inside the folded silk pass so it catches the morning light with the cloth folds.
 */
function yukiThread(u: number, v: number, lx: number, ly: number, lit: number, X: number, Y: number): number {
  const r = Math.hypot(u, v);
  const groove = (dir: number): number => ((((lx * dir + ly) % 3) + 3) % 3 < 1 ? -0.06 : 0);
  // Double gold satin embroidery ring framing YUKI's imperial snow crest
  if (Math.abs(r - 1.06) < 0.068) return mt(M.gold, lit * 0.96 + groove(0.8), X, Y, 0.06, 1);
  if (Math.abs(r - 0.94) < 0.026) return mt(M.gold, lit * 0.72, X, Y, 0.12, 1);
  // Central octagonal crimson-satin imperial seal with embroidered gold border & crisp 1:1 雪 mark
  const au = Math.abs(u), av = Math.abs(v), diag = au + av;
  if (au <= 0.45 && av <= 0.45 && diag <= 0.70) {
    if (au > 0.38 || av > 0.38 || diag > 0.60) {
      return mt(M.gold, lit * 1.02 + groove(1.0), X, Y, 0.04, 1);
    }
    // 1:1 pixel sampling calibrated to CREST_S * 15 (~22px radius -> 0.38 ~ 8.3px half-size around 13x13 雪)
    const gx = Math.round(u * 21.6) + 6;
    const gy = Math.round(v * 21.6) + 6;
    if (inSnowGlyph(gx, gy)) return mt(M.gold, lit * 1.15, X, Y, 0.0, 1);
    if (inSnowGlyph(gx - 1, gy - 1)) return mt(M.verm, lit * 0.42, X, Y, 0.12, 1);
    return mt(M.verm, lit * 0.84 + groove(-0.6), X, Y, 0.08, 1);
  }
  // Six-fold golden & frost-ivory crystalline snow-flower rays embroidered on the silk
  const fl = snowFlowerPixel(u / 0.98, v / 0.98);
  if (fl === 3) return mt(P.snow, clamp(lit * 1.12, 0.3, 1.1), X, Y, 0.0, 1);
  if (fl === 1) return mt(M.gold, lit * 1.02 + groove(0.9), X, Y, 0.04, 1);
  if (fl === 2) return mt(M.gold, lit * 0.76 + groove(-0.7), X, Y, 0.08, 1);
  return 0;
}

/** The prize cards' paper where it turns from the sun (round 3): a cool grey cream. */
const CARD_COOL: Ramp = [P.cloud[2]!, P.stone[1]!, P.stone[2]!, P.stone[3]!];

/** The release banner's silk: royal midnight indigo for YUKI, or antique lacquer red. */
const SILK: Ramp = [P.red[2]!, P.red[3]!, P.red[4]!, P.red[5]!, P.umber[1]!, P.umber[2]!, P.umber[3]!];
const YUKI_SILK: Ramp = [P.blue[2]!, P.blue[3]!, P.blue[4]!, P.dusk[2]!, P.dusk[3]!, P.dusk[4]!, P.dusk[5]!];

export const board = definePainter<BoardP>("court.board", {
  bounds() {
    return [-1.75 * H, -4.4 * H, 1.75 * H, 4];
  },
  paint(c, p) {
    if (p.artReplaced) return;
    const plaques = p.plaques.length ? p.plaques : ["yuki"];
    const isYuki = plaques[0] === "yuki";
    const bw = 2.4 * H, bh = 1.62 * H, by1 = -0.62 * H, by0 = by1 - bh;
    const hh = 0.36 * H, hx0 = -bw / 2 - 0.12 * H, hx1 = bw / 2 + 0.12 * H, hy0 = by0 - hh, hy1 = by0 + 3;
    // the banner's poles (behind) with vertical timber grain & antique-bronze collar rings, crossbar with bronze end-caps, and folded silk banner
    const poleTop = -4.12 * H;
    for (const px of [-0.98 * H, 0.92 * H]) {
      lathe(c, px, poleTop, by0 + 12, () => 4.2, (X, Y, u, lx, ly) => {
        if (Math.abs(u) > 0.84) return P.umber[5]!;
        const collar = Math.abs(ly - (poleTop + 0.18 * H)) < 2.2 || Math.abs(ly - (hy0 - 0.55 * H)) < 2.2;
        if (collar) return mt(M.bronze, cyl(0.95, u, SIDE) * 0.96, X, Y, 0.04, 1, 0.10);
        return mt(lacq, cyl(0.95, u, SIDE, 0.2) + grain(lx, ly, 49, true) * 0.10, X, Y, 0.04, 1, 0.12);
      });
      lathe(c, px, poleTop - 0.15 * H, poleTop + 0.05 * H, (ly) => {
        const t = (ly - (poleTop - 0.15 * H)) / (0.20 * H);
        return t < 0.35 ? 2.6 + t * 9 : 6.0 - Math.abs(t - 0.58) * 3.2;
      }, (X, Y, u) => (Math.abs(u) > 0.84 ? P.umber[5]! : mt(M.bronze, cyl(0.95, u, SIDE) * 1.04, X, Y, 0.0, 1, 0.12)));
    }
    woodBox(c, -1.07 * H, poleTop + 0.05 * H, 1.07 * H, poleTop + 0.15 * H, lacq, 2, 0.05, 1, 2);
    for (const cxEnd of [-1.07 * H, 1.01 * H]) {
      rect(c, cxEnd, poleTop + 0.05 * H, cxEnd + 0.06 * H, poleTop + 0.15 * H, (X, Y, _lx, ly) => mt(M.bronze, face(0.94, SIDE, cxEnd < 0 ? -0.5 : 0.5, ly < poleTop + 0.09 * H ? -0.7 : 0.3) * 0.95, X, Y, 0.04, 1));
    }
    const bx0 = -0.76 * H, bx1 = 0.76 * H, ty0 = poleTop + 0.15 * H, ty1 = hy0 - 0.5 * H;
    const bwid = bx1 - bx0, drop = ty1 - ty0;
    const CREST_S = 3.15 * (drop / (1.9 * H)), CREST_CY = ty0 + drop * 0.46;
    const wind = (v: number): number => 4 * v ** 1.5 + 1.0 * Math.sin(v * 5);
    const foldAt = (u: number, v: number): [number, number] => {
      const A = 2.0 + 1.4 * Math.sin(v * 2.4);
      const ph = u * Math.PI * 2 * 2.6 + Math.sin(u * 7.1) * 0.9 + v * 0.8;
      return [A * Math.sin(ph), A * Math.cos(ph) * (Math.PI * 2 * 2.6) / bwid];
    };
    const bannerSilk = isYuki ? YUKI_SILK : SILK;
    // Skip static YUKI tapestry cloth when live breeze-rippling `court.boardlanterns` owns it (zero ghost doubles, Round 44 P24)
    if (!(p.noLanterns && isYuki)) {
      rect(c, bx0 - 4, ty0, bx1 + 12, ty1 + 0.3 * H, (X, Y, lx, ly) => {
        const v = (ly - ty0) / drop;
        if (v < 0 || v > 1.16) return 0;
        const ex = lx - wind(v);
        const u0 = (ex - bx0) / bwid;
        const [hgt, slope] = foldAt(u0, v);
        const u = (ex + hgt * 0.35 * (Math.abs(u0 - 0.5) > 0.42 ? 1 : 0) - bx0) / bwid;
        if (u < 0 || u > 1) return 0;
        if (v > 1.0) {
          if (p.noLanterns) return 0; // animated live silk fringe drawn by court.boardlanterns (Round 29 P9)
          const th = Math.floor(ex / 2.2);
          const len = 0.07 + 0.08 * hash(th, 3, 17);
          if (v - 1.0 > len || ((ex % 2.2) + 2.2) % 2.2 > 1.3) return 0;
          return mt(M.gold, 0.62 - (v - 1) * 2.5 - slope * 0.6, X, Y, 0.15, 1);
        }
        const barSh = v < 0.09 ? -0.18 * (1 - v / 0.09) : 0;
        const lit = face(0.95, SIDE) * (0.82 - u * 0.16) - slope * 0.72 + barSh;
        const weave = ((X + Y) % 3 === 0 ? -0.04 : 0) + (vnoise(lx * 0.35, ly * 0.18, 53) - 0.5) * 0.06;
        if (u < 0.05 || u > 0.95 || v < 0.03 || (v > 0.9 && v < 0.97)) return mt(M.gold, lit * 0.9 + weave, X, Y, 0.15, 1);
        if (v >= 0.97) return mt(M.verm, lit * 0.6, X, Y, 0.35, 1);
        if (u < 0.08 || u > 0.92 || (v > 0.86 && v <= 0.9)) return mt(M.gold, lit * 0.55, X, Y, 0.25, 1);
        const cx = (ex - 0) / (CREST_S * 15), cy = (ly - CREST_CY) / (CREST_S * (isYuki ? 15 : 13));
        if (isYuki) {
          const st = yukiThread(cx, cy, lx, ly, lit, X, Y);
          if (st) return st;
        } else if (plaques[0] === "dexclient") {
          const st = lionThread(cx, cy, lx, ly, lit, X, Y);
          if (st) return st;
        }
        const ang = Math.atan2(v - 0.42, (u - 0.5) * 1.1);
        const ray = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 18) % 2 === 0;
        return mt(bannerSilk, lit * (ray ? 0.84 : 0.78) + weave, X, Y, 0.0, 1);
      });
    }
    if (!isYuki && plaques[0] !== "dexclient") emblem(c, plaques[0]!, 0, CREST_CY, CREST_S);
    // the board's legs with bronze shoe collars, carved knee-braced stretcher, & weathered two-step limestone plinths
    for (const lx0 of [-1.1 * H, 1.0 * H]) {
      const pcx = lx0 + 0.055 * H;
      // Grounded dark-slate ambient-occlusion contact shadow anchoring each Prize Board stone plinth (Round 30 P10)
      rect(c, pcx - 13, -1.5, pcx + 15, 2.4, (_X, _Y, lx, ly) => (Math.abs(lx - (pcx + 1)) > 11.5 && ly > 1.0 ? P.karst[7]! : P.karst[8]!));
      woodBox(c, lx0, by0 + 0.2 * H, lx0 + 0.11 * H, -12, lacq, 3, 0.08, 1, 2);
      // antique-bronze ferrule collar clasping the leg above its stone plinth shoe
      rect(c, lx0 - 1, -17, lx0 + 0.11 * H + 1, -12, (X, Y, lx, ly) => {
        if (ly < -16 || lx < lx0 || lx > lx0 + 0.11 * H) return P.umber[5]!;
        return mt(M.bronze, face(0.94, SIDE, (lx - pcx) / 6, -0.3) * 0.92, X, Y, 0.06, 1);
      });
      // carved stepped weathered stone plinth block grounding each board leg into the court paving
      rect(c, pcx - 11, -15, pcx + 11, 0, (X, Y, lx, ly) => {
        const dx = Math.abs(lx - pcx);
        const topCourse = ly < -9;
        const hw = topCourse ? 8.2 : 10.6;
        if (dx > hw) return 0;
        if (dx > hw - 1.2 || ly < -13.8 || Math.abs(ly + 9) < 0.9) return P.karst[7]!;
        if (ly > -4.5 && fbm(lx * 0.28, ly * 0.28, 41, 2) > 0.60) return tn(P.pine, 0.42, X, Y, 0.22);
        const rough = (fbm(lx * 0.25, ly * 0.25, 43, 2) - 0.5) * 0.18;
        const ny = (topCourse && ly < -11.5) || (!topCourse && ly < -6.5) ? -0.82 : 0;
        return mt(M.stone, face(0.95, SIDE, lx < pcx - hw * 0.55 ? -0.7 : lx > pcx + hw * 0.55 ? 0.7 : 0, ny) * 0.88 + rough, X, Y, 0.08, 1, 0.12);
      });
    }
    // lower cross-stretcher with horizontal grain, top antique-bronze fillet & carved corner knee-braces
    woodBox(c, -1.04 * H, -0.32 * H, 1.04 * H, -0.24 * H, lacq, 11, 0.10, 1, 2);
    rect(c, -1.00 * H, -0.32 * H + 1, 1.00 * H, -0.32 * H + 2.5, (X, Y, lx) => mt(M.bronze, 0.86 - (lx + H) / (2.2 * H) * 0.22, X, Y, 0.08, 1));
    for (const sgn of [-1, 1] as const) {
      const kx = sgn < 0 ? -0.99 * H : 1.00 * H;
      rect(c, sgn < 0 ? kx : kx - 14, -0.24 * H, sgn < 0 ? kx + 14 : kx, -0.10 * H, (X, Y, lx, ly) => {
        const dx = Math.abs(lx - kx), dy = ly + 0.24 * H;
        if (dx + dy > 14) return 0;
        if (Math.hypot(dx - 11, dy - 11) < 5.5) return 0;
        return dx + dy > 12.2 ? mt(M.bronze, 0.78, X, Y, 0.10, 1) : mt(lacq, 0.56 + grain(lx, ly, 55, false) * 0.10, X, Y, 0.10, 1);
      });
    }
    // sculpted mitered dark-lacquer outer cabinet frame + subtle carved plank & silk-brocade side wings (zero flat slate!)
    rect(c, -bw / 2, by0, bw / 2, by1, (X, Y, lx, ly) => {
      const eL = lx + bw / 2, eR = bw / 2 - lx, eT = ly - by0, eB = by1 - ly;
      const e = Math.min(eL, eR, eT, eB);
      if (e < 1.2) return P.umber[5]!;
      const topSh = eT < 11 ? -0.32 * (1 - eT / 11) : 0;
      // 7px sculpted mitered outer timber molding frame with directional grain & sunlit upper-left bevel
      if (e < 7.2) {
        const horiz = Math.min(eT, eB) < Math.min(eL, eR);
        const [nx, ny] = bevel((lx + bw / 2) / bw, (ly - by0) / bh, 7 / bw, 7 / bh);
        const ridge = Math.abs(e - 4.0) < 1.0 ? 0.12 : e > 6.2 ? -0.18 : 0;
        return mt(lacq, face(0.94, SIDE, nx, ny) * 0.88 + ridge + topSh + grain(lx, ly, 5, !horiz) * 0.13, X, Y, 0.04, 1, 0.10);
      }
      // inner gilt bead framing the recessed dark-lacquer board field
      if (e < 9.2) {
        const gLit = (eL < 9.2 || eT < 9.2) ? 0.96 : 0.72;
        return mt(M.gold, face(0.95, SIDE) * gLit + topSh * 0.6, X, Y, 0.04, 1);
      }
      if (e < 10.6) return P.umber[5]!;
      // recessed dark rosewood/lacquer planked board backing with subtle carved vertical plank seams & aged lacquer patina
      const pMod = (((lx + bw / 2) % 18) + 18) % 18;
      const seam = pMod < 1.1 ? -0.11 : pMod < 2.0 ? 0.05 : 0;
      const plankShift = (hash(Math.floor((lx + bw / 2) / 18), 7, 61) - 0.5) * 0.08;
      const patina = (fbm(lx * 0.14, ly * 0.10, 65, 2) - 0.5) * 0.09;
      const recSh = (eL < 14 || eT < 13) ? -0.12 : 0;
      return mt(lacq, face(0.92, SIDE) * 0.60 + topSh + recSh + seam + plankShift + patina + grain(lx, ly, 63, true) * 0.11, X, Y, 0.06, 1, 0.10);
    });
    // forged antique-bronze riveted L-brackets at all four cabinet corners
    for (const [fx, fy, sx, sy] of [[-bw / 2, by0 + 2, 1, 1], [bw / 2, by0 + 2, -1, 1], [-bw / 2, by1, 1, -1], [bw / 2, by1, -1, -1]] as const) fitting(c, fx, fy, sx, sy, 9);
    // when displaying a single flagship release (YUKI), flank the central showcase plaque with gilt cloud-scroll filigree
    if (plaques.length === 1) {
      const goldF = (X: number, Y: number): number => tn(M.gold, 0.2, X, Y, 0);
      for (const sgn of [-1, 1] as const) {
        const fx = sgn * bw * 0.425;
        cloudScroll(c, fx, by0 + bh * 0.34, 6, (sgn > 0 ? -1 : 1) as 1 | -1, 12, goldF);
        cloudScroll(c, fx, by0 + bh * 0.66, 6, (sgn > 0 ? -1 : 1) as 1 | -1, 12, goldF);
      }
    }
    // the prize card(s): large lit card per product, cream silk-paper in a double gold frame, cloisonné emblem,
    // award rosette, and crisp gold pixel letters on a red-lacquer nameplate
    plaques.forEach((id, i) => {
      const n = plaques.length;
      const single = n === 1;
      const cx = -bw / 2 + ((i + 0.5) / n) * bw;
      const pw = single ? bw * 0.68 : (bw / n) * 0.86, ph = bh * (single ? 0.86 : 0.84);
      const py0 = by0 + (bh - ph) / 2 + 3;
      const plateY0 = single ? 0.72 : 0.78, plateY1 = single ? 0.93 : 0.94;
      rect(c, cx - pw / 2, py0, cx + pw / 2, py0 + ph, (X, Y, lx, ly) => {
        const u = (lx - cx + pw / 2) / pw, v = (ly - py0) / ph;
        const e = Math.min(u, 1 - u) * pw;
        const f = Math.min(v, 1 - v) * ph;
        const d = Math.min(e, f);
        if (d < 2) return mt(M.gold, face(0.95, SIDE, u < 0.5 ? -0.5 : 0.5, v < 0.5 ? -0.5 : 0.5), X, Y, 0.0, 1);
        if (d < 3.2) return mt(lacq, 0.5, X, Y, 0.1, 1);
        if (d < 5.2) return mt(M.gold, 0.74, X, Y, 0.1, 1);
        // subtle gilded corner notches on the showcase card
        if (single && e < 13 && f < 13 && Math.abs(e - 10) < 1.2) return mt(M.gold, 0.78, X, Y, 0.08, 1);
        // the red-lacquer nameplate
        if (v > plateY0 && v < plateY1 && Math.abs(u - 0.5) < (single ? 0.38 : 0.42)) {
          const hwN = single ? 0.38 : 0.42;
          const pe = Math.min((hwN - Math.abs(u - 0.5)) * pw, Math.min(v - plateY0, plateY1 - v) * ph);
          if (pe < 1.8) return mt(M.gold, 0.88, X, Y, 0.05, 1);
          return mt(M.verm, face(0.95, SIDE) * 0.62, X, Y, 0.2, 1);
        }
        const cyE = single ? 0.4 : 0.44;
        const r = Math.hypot((u - 0.5) * pw, (v - cyE) * ph) / (0.5 * pw);
        const rays = Math.floor(((Math.atan2(v - cyE, u - 0.5) + Math.PI) / (Math.PI * 2)) * 16) % 2 === 0 && r > 0.52 ? 0.05 : 0;
        const shadowT = f < 5 + 4 + (u < 0.2 ? 2 : 0), shadowL = e < 5 + 3;
        const shade = shadowT || shadowL ? 0.22 : 0;
        const weave = ((X % 2 === 0) && (Y % 3 === 0) ? 0.035 : 0) + (Y % 5 === 0 ? 0.02 : 0) + (vnoise(lx * 0.18, ly * 0.18, 67) - 0.5) * 0.06;
        const cool = clamp((u + v - 1) * 0.6, 0, 0.5);
        if (cool > 0.12 && !shade && bayer4(X, Y) < cool * 0.7) return mt(CARD_COOL, 0.92 - r * 0.25 - rays - shade - weave * 0.6, X, Y, 0.06, 1);
        return mt(M.paper, 0.92 - r * 0.22 - rays - shade - weave, X, Y, 0.06, 0.85);
      });
      emblem(c, id, cx, py0 + ph * (single ? 0.4 : 0.45), single ? 2.15 : 1.75);
      // flanking antique-gold & cinnabar diamond filigree pips on the showcase parchment
      if (single && id === "yuki") {
        for (const sgn of [-1, 1]) {
          const sx = cx + sgn * pw * 0.34, sy = py0 + ph * 0.4;
          rect(c, sx - 6, sy - 6, sx + 6, sy + 6, (_X, _Y, lx, ly) => {
            const dx = lx - sx, dy = ly - sy, ax = Math.abs(dx), ay = Math.abs(dy), man = ax + ay;
            if (man < 1.8) return P.red[3]!;
            if (man < 3.4) return dx + dy < 0 ? P.gold[1]! : P.gold[3]!;
            if (man < 4.5) return dx + dy > 0 ? P.bronze[4]! : P.gold[2]!;
            if ((ax < 0.85 && ay < 6.0) || (ay < 0.85 && ax < 6.0)) return P.gold[3]!;
            return 0;
          });
        }
      }
      // the product name in crisp gold pixel letters on the nameplate ("YUKI" at 2x scale on the showcase card!)
      const name = id === "yuki" ? "YUKI" : id.toUpperCase();
      const sc = single ? 2 : 1;
      const tw = textWidth(name, false, sc);
      const th = 7 * sc;
      const plateMidY = py0 + ph * ((plateY0 + plateY1) / 2);
      text(c, cx - tw / 2, plateMidY - th / 2, name, (X, Y) => tn(M.gold, 0.06, X, Y, 0), { shadow: (X, Y) => tn(M.verm, 0.88, X, Y, 0), scale: sc });
      // the award rosette pinned over the card's head
      rosette(c, cx, py0 + 4, single ? 9 : 8, (X, Y) => tn(M.verm, 0.3, X, Y, 0), (X, Y) => tn(M.gold, 0.1, X, Y, 0), (X, Y) => tn(M.verm, 0.6, X, Y, 0));
    });
    // the header across the board's head: weathered imperial crimson lacquer with deep eave cast shadow, horizontal wood grain,
    // double sculpted gold molding, bronze corner studs, a gold prize cup between two cloud scrolls, and lit end lanterns
    rect(c, hx0, hy0, hx1, hy1, (X, Y, lx, ly) => {
      const eL = lx - hx0, eR = hx1 - lx, eT = ly - hy0, eB = hy1 - ly;
      const e = Math.min(eL, eR, eT, eB);
      if (e < 1.1) return P.umber[5]!;
      if (e < 2.6) return mt(M.gold, face(0.95, SIDE, eL < 2.6 ? -0.5 : eR < 2.6 ? 0.5 : 0, eT < 2.6 ? -0.9 : 0.5), X, Y, 0.0, 1);
      if (e < 4.2) return mt(lacq, 0.36, X, Y, 0.1, 1);
      // forged antique-bronze corner rosette studs
      if ((eL < 9 || eR < 9) && (eT < 9 || eB < 9)) {
        const sx = eL < 9 ? hx0 + 6.2 : hx1 - 6.2;
        const sy = eT < 9 ? hy0 + 6.2 : hy1 - 6.2;
        const sd = Math.hypot(lx - sx, ly - sy);
        if (sd < 2.1) return sd < 1.0 ? P.gold[0]! : mt(M.bronze, 0.86, X, Y, 0.06, 1);
      }
      const eaveSh = eT < 9 ? -0.26 * (1 - eT / 9) : 0;
      const eastShade = ((lx - hx0) / (hx1 - hx0)) * -0.10;
      const gr = grain(lx, ly, 59, false) * 0.12 + (vnoise(lx * 0.16, ly * 0.28, 71) - 0.5) * 0.07;
      return mt(VERM_DAY, face(0.95, SIDE) * 0.84 + eaveSh + eastShade + gr, X, Y, 0.06, 1);
    });
    {
      const ccy = (hy0 + hy1) / 2;
      trophy(c, 0, ccy + 10, 10, (X, Y) => tn(M.gold, 0.2, X, Y, 0), (X, Y) => tn(M.gold, 0.55, X, Y, 0), (X, Y) => tn(M.gold, 0.0, X, Y, 0));
      const goldC = (X: number, Y: number): number => tn(M.gold, 0.12, X, Y, 0);
      cloudScroll(c, hx0 + 18, ccy, 6, 1, -16 - (hx0 + 18) - 4, goldC);
      cloudScroll(c, hx1 - 18, ccy, 6, -1, hx1 - 18 - 16 - 4, goldC);
      if (!p.noLanterns) for (const lx0 of [hx0 + 2, hx1 - 2]) {
        const l0 = hy1 + 2, l1 = l0 + 0.26 * H;
        rect(c, lx0 - 0.5, hy1 - 2, lx0 + 0.5, l0, (X, Y) => tn(lacq, 0.5, X, Y, 0));
        rect(c, lx0 - 7, l0, lx0 + 7, l1, (X, Y, lx, ly) => {
          const u = (lx - lx0 + 7) / 14, v = (ly - l0) / (l1 - l0);
          if (Math.abs(u - 0.5) > 0.5 - Math.abs(v - 0.5) * 0.3) return 0;
          if (v < 0.1 || v > 0.9) return mt(lacq, 0.45, X, Y, 0.1, 1);
          if (Math.abs(v - 0.5) < 0.05) return tn(M.verm, 0.35, X, Y, 0);
          return tn(M.glow, clamp(0.02 + Math.abs(u - 0.5) * 0.8 + Math.abs(v - 0.5) * 0.4, 0, 1), X, Y, 0.45);
        });
      }
    }
    tileRoof(c, new LitField(COURT_LIGHT, undefined, 16), SIDE, hx0 - 0.25 * H, hx1 + 0.25 * H, hy0, 0.42 * H, 7, true);
  },
});

/**
 * Live 8-frame Prize Board micro-life (Round 26 P6 + Round 29 P9): swaying eave lanterns with
 * warm candle shimmer & crimson tassels, fluttering golden silk fringe along the YUKI banner hem,
 * and a subtle sunlit golden glint sweeping across the Prize Cup & award rosette!
 */
export const boardLanterns = definePainter<{ frame?: number }>("court.boardlanterns", {
  bounds() {
    return [-1.55 * H, -4.15 * H, 1.55 * H, -1.65 * H];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const ph = (f / 8) * Math.PI * 2;
    const bw = 2.4 * H, bh = 1.62 * H, by1 = -0.62 * H, by0 = by1 - bh;
    const hh = 0.36 * H, hx0 = -bw / 2 - 0.12 * H, hx1 = bw / 2 + 0.12 * H, hy0 = by0 - hh, hy1 = by0 + 3;
    const l0 = hy1 + 2, l1 = l0 + 0.26 * H;

    // 1. Live 8-frame mountain-breeze rippling royal-indigo & gold YUKI crest tapestry + fluttering gold silk fringe
    //    (replaces static YUKI tapestry cloth cleanly when `court.board` sets `noLanterns: true` -> ZERO ghost doubles! Round 44 P24)
    const poleTop = -4.12 * H;
    const bx0 = -0.76 * H, bx1 = 0.76 * H, ty0 = poleTop + 0.15 * H, ty1 = hy0 - 0.5 * H;
    const bwid = bx1 - bx0, drop = ty1 - ty0;
    const CREST_S = 3.15 * (drop / (1.9 * H)), CREST_CY = ty0 + drop * 0.46;
    const windLive = (v: number): number => 3.8 * v ** 1.5 + Math.sin(v * 4.6 - ph) * (2.6 * v * v) + Math.cos(ph + v * 2.2) * (0.9 * v);
    const foldLive = (u: number, v: number): [number, number] => {
      const A = 2.0 + 1.45 * Math.sin(v * 2.6 - ph);
      const fph = u * Math.PI * 2 * 2.6 + Math.sin(u * 7.1 - ph * 0.5) * 0.85 + v * 0.9 - ph;
      return [A * Math.sin(fph), A * Math.cos(fph) * (Math.PI * 2 * 2.6) / bwid];
    };
    rect(c, bx0 - 8, ty0, bx1 + 16, ty1 + 0.19 * H, (X, Y, lx, ly) => {
      const v = (ly - ty0) / drop;
      if (v < 0 || v > 1.16) return 0;
      const vc = Math.min(1.0, v);
      const breeze = v > 1.0 ? Math.sin(ph - (lx - bx0) * 0.055) * (2.4 * (v - 1.0) / 0.16) : 0;
      const ex = lx - windLive(vc) - breeze;
      const u0 = (ex - bx0) / bwid;
      const [hgt, slope] = foldLive(u0, vc);
      const u = (ex + hgt * 0.35 * (Math.abs(u0 - 0.5) > 0.42 ? 1 : 0) - bx0) / bwid;
      if (u < 0 || u > 1) return 0;
      if (v > 1.0) {
        const th = Math.floor(ex / 2.2);
        const len = 0.07 + 0.08 * hash(th, 3, 17);
        if (v - 1.0 > len || ((ex % 2.2) + 2.2) % 2.2 > 1.3) return 0;
        const sheen = Math.sin(ph + th * 0.45) * 0.14;
        return mt(M.gold, clamp(0.72 - (v - 1.0) * 2.4 - slope * 0.5 + sheen, 0.2, 1.05), X, Y, 0.12, 1);
      }
      const barSh = v < 0.09 ? -0.18 * (1 - v / 0.09) : 0;
      const lit = face(0.95, SIDE) * (0.82 - u * 0.16) - slope * 0.72 + barSh;
      const weave = ((X + Y) % 3 === 0 ? -0.04 : 0) + (vnoise(lx * 0.35, ly * 0.18, 53) - 0.5) * 0.06;
      if (u < 0.05 || u > 0.95 || v < 0.03 || (v > 0.9 && v < 0.97)) return mt(M.gold, lit * 0.9 + weave, X, Y, 0.15, 1);
      if (v >= 0.97) return mt(M.verm, lit * 0.6, X, Y, 0.35, 1);
      if (u < 0.08 || u > 0.92 || (v > 0.86 && v <= 0.9)) return mt(M.gold, lit * 0.55, X, Y, 0.25, 1);
      const cx = ex / (CREST_S * 15), cy = (ly - CREST_CY) / (CREST_S * 15);
      const st = yukiThread(cx, cy, lx, ly, lit, X, Y);
      if (st) return st;
      const ang = Math.atan2(v - 0.42, (u - 0.5) * 1.1);
      const ray = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 18) % 2 === 0;
      return mt(YUKI_SILK, lit * (ray ? 0.84 : 0.78) + weave, X, Y, 0.0, 1);
    });

    // 2. Subtle sunlit golden glint sweeping across the header Prize Trophy Cup (ccy = (hy0 + hy1) / 2)
    const ccy = (hy0 + hy1) / 2;
    const glintX = -6 + (f / 7) * 12;
    const glintY = ccy - 1 + Math.sin(ph) * 2;
    if (f <= 5) {
      c.buf.set(Math.round(c.X(glintX)), Math.round(c.Y(glintY)), P.paper[0]!);
      if (f >= 1 && f <= 4) {
        c.buf.set(Math.round(c.X(glintX - 1)), Math.round(c.Y(glintY)), P.gold[0]!);
        c.buf.set(Math.round(c.X(glintX + 1)), Math.round(c.Y(glintY)), P.gold[0]!);
        c.buf.set(Math.round(c.X(glintX)), Math.round(c.Y(glintY - 1)), P.gold[0]!);
        c.buf.set(Math.round(c.X(glintX)), Math.round(c.Y(glintY + 1)), P.gold[0]!);
      }
    }

    // 3. Swaying Prize Board eave lanterns with warm candle flicker & fluttering crimson silk tassels
    ([hx0 + 2, hx1 - 2] as const).forEach((anchorX, i) => {
      const sway = Math.sin(ph + i * 1.45) * 2.6;
      const flick = 0.08 * Math.cos(ph * 2 + i * 2.1);
      const lx0 = anchorX + sway;
      rect(c, Math.min(anchorX, lx0) - 1, hy1 - 2, Math.max(anchorX, lx0) + 1, l0, (X, Y, lx, ly) => {
        const t = clamp((ly - (hy1 - 2)) / Math.max(1, l0 - (hy1 - 2)), 0, 1);
        return Math.abs(lx - (anchorX + sway * t)) < 0.75 ? tn(lacq, 0.5, X, Y, 0) : 0;
      });
      rect(c, lx0 - 7, l0, lx0 + 7, l1, (X, Y, lx, ly) => {
        const u = (lx - lx0 + 7) / 14, v = (ly - l0) / (l1 - l0);
        if (Math.abs(u - 0.5) > 0.5 - Math.abs(v - 0.5) * 0.3) return 0;
        if (v < 0.1 || v > 0.9) return mt(lacq, 0.45, X, Y, 0.1, 1);
        if (Math.abs(v - 0.5) < 0.05) return tn(M.verm, 0.35, X, Y, 0);
        return tn(M.glow, clamp(0.02 + Math.abs(u - 0.5) * 0.8 + Math.abs(v - 0.5) * 0.4 - flick, 0, 1), X, Y, 0.45);
      });
      // Fluttering crimson silk tassel beneath each Prize Board lantern
      rect(c, lx0 - 5, l1, lx0 + 5, l1 + 11, (X, Y, lx, ly) => {
        const vv = clamp((ly - l1) / 11, 0, 1);
        const tx = lx0 + sway * 1.2 * vv;
        const dx = lx - tx;
        if (vv < 0.20) return Math.abs(dx) < 1.4 ? tn(M.gold, 0.3, X, Y, 0) : 0;
        if (Math.abs(dx) > 1.1 + vv * 0.9) return 0;
        return tn(M.verm, dx < 0 ? 0.35 : 0.62, X, Y, 0.1);
      });
    });
  },
});

// ---------------------------------------------------------------------------
// The gong tower: two great posts on stone bases, cross beams with gold medallions, the
// tower going up out of the frame (storey roofs on the way); the gong hangs low between the
// posts (its own sprite)
// ---------------------------------------------------------------------------
export interface TowerP {
  /** The tower's body height (px); with `crown` a roof and a finial stand on it (about 0.9 H more). */
  h: number;
  crown?: boolean;
  /** Storey height (H): a gold band and a balcony roof every storey above the gong's frame (3.6 by default). */
  storey?: number;
  /** Half the span between the posts (px) and the gong's centre above the floor. */
  half: number;
  gongY: number;
  /** Skip static hanging mallet so live swaying `court.gonglife` replaces it with zero ghost doubles (Round 29 P9). */
  noMallet?: boolean;
  /** Skip procedural body when replaced by 1:1 NB3 pixel-art `court-gong-tower-art` sprite (Round 69). */
  artReplaced?: boolean;
}

/** Lacquered timber by day (round 5): warm sunlit highlight on west edge, cool core shadow, subtle court-floor bounce on east rim. */
const POST: Ramp = [P.timber[1]!, P.timber[2]!, P.lacquer[0]!, P.lacquer[1]!, P.lacquer[2]!, P.lacquer[3]!, P.umber[3]!, P.lacquer[4]!];
/** The sky seen through the tower's far lattice (round 3). */
const FAR_SKY: Ramp = [P.cloud[2]!, P.range[2]!, P.range[3]!, P.range[4]!, P.range[5]!, P.tile[3]!];

export const gongTower = definePainter<TowerP>("court.gongtower", {
  bounds(p) {
    return [-p.half - 0.9 * H, -p.h - (p.crown ? 1.0 * H : 0), p.half + 0.9 * H, 4];
  },
  paint(c, p) {
    if (p.artReplaced) return;
    const lf = new LitField(COURT_LIGHT, undefined, 16);
    const r = 0.17 * H;
    const S = p.storey ?? 3.6;
    // the upper storeys (round 5): stronger directional warm morning light, deep slanted eave cast shadows,
    // interior cross-beams & back-wall shadow muntins behind the vermilion diamond lattice for true 3D depth
    const tw = p.half * 0.62;
    rect(c, -tw, -p.h, tw, -p.gongY - 1.32 * H - 0.26 * H, (X, Y, lx, ly) => {
      const hgt = -ly / H;
      const u = (lx + tw) / (2 * tw);
      // stronger directional morning gradient across the tower facade: warm sunlit left -> deep cool right
      const k = 1.04 - u * 0.44;
      const storey = ((hgt - 3.2) % S + S) % S;
      if (storey < 0.12) return mt(M.bronze, face(k, SIDE, 0, storey < 0.04 ? -0.8 : 0.2) * 0.92, X, Y, 0.08, 1, 0.12);
      // deep slanted cast shadow thrown down from each storey balcony eave (reaches lower on the east/right side)
      const eaveCut = 0.24 + u * 0.22;
      const under = storey < eaveCut ? -0.36 : storey < eaveCut + 0.16 && bayer4(X, Y) < (eaveCut + 0.16 - storey) / 0.16 ? -0.32 : 0;
      const pu = (u * 3) % 1, pv = ((hgt - 3.2) % 1.2 + 1.2) % 1.2 / 1.2;
      const frame = pu < 0.09 || pu > 0.91 || pv < 0.08;
      if (frame) {
        const nx = pu < 0.045 ? -0.8 : pu > 0.955 ? 0.8 : 0;
        // warm golden sunlit edge on left jambs of each recessed bay
        if (pu > 0.065 && pu < 0.09 && under === 0 && u < 0.72) return mt(M.wood, face(k, SIDE, -0.7, -0.3) * 0.92, X, Y, 0.08, 1);
        return mt(lacq, face(k, SIDE, nx, pv < 0.04 ? -0.7 : 0) * 0.9 + under * 0.55, X, Y, 0.0, 1);
      }
      const recess = pu < 0.17 || pv < 0.18;
      const a = (((lx * 0.9 + ly) % 9) + 9) % 9, b = (((lx * 0.9 - ly) % 9) + 9) % 9;
      const bar = a < 1.7 || b < 1.7;
      if (bar) {
        const litFace = a < 0.85 || b > 0.85;
        const sun = recess ? 0.42 : litFace ? 0.98 : 0.48;
        return mt(VERM_DAY, face(k, SIDE) * sun + under, X, Y, 0.08, 1, 0.12);
      }
      // interior architectural depth seen through the front lattice: dark central ladder/post + recessed far muntins
      const inLadder = Math.abs(u - 0.5) < 0.12 && (Math.abs(Math.abs(u - 0.5) - 0.095) < 0.025 || (((ly % 11) + 11) % 11) < 2);
      if (inLadder) return mt(lacq, 0.16, X, Y, 0.2, 1);
      const farBar = ((((lx * 0.9 + ly + 4.5) % 9) + 9) % 9) < 1.3 || ((((lx * 0.9 - ly + 4.5) % 9) + 9) % 9) < 1.3;
      const band = 1 - Math.abs(pv - 0.46) / 0.28;
      if (!recess && under === 0 && band > 0.12) {
        if (farBar) return mt(lacq, 0.26, X, Y, 0.18, 1);
        return tn(FAR_SKY, clamp(0.32 + (1 - band) * 0.35 + u * 0.28, 0, 1), X, Y, 0.38);
      }
      return mt(lacq, face(k, SIDE) * (recess ? 0.06 : 0.16) + under * 0.35, X, Y, 0.1, 1);
    });
    // the tower's own corner posts above the gong's frame — painted BEFORE the storey balcony & crown eaves
    // so the sweeping emerald-jade tiled roofs cleanly overhang and cap the timber structure!
    const frameTop = -p.gongY - 1.32 * H - 0.5 * H;
    const beams = [-p.gongY - 1.32 * H, -0.95 * H];
    const postLit = (X: number, Y: number, u: number, lx: number, ly: number, rr: number): number => {
      if (Math.abs(u) > 0.87) return P.umber[5]!;
      const hgt = -ly / H;
      // warm sunlit west rim + crisp cylindrical core + warm stone-floor bounce on east edge low down
      let n = cyl(1.04, u, SIDE, 0.32) * 1.04;
      if (u < -0.55) n += 0.12;
      const bounce = u > 0.58 ? clamp(1 - hgt / 4.2, 0.15, 1) * 0.12 : 0;
      const storey = ((hgt - 3.2) % S + S) % S;
      const eaveDrop = 0.28 + (rr > 0 ? 0.12 : 0);
      if (hgt > 3.2 + S - 0.2 && storey < eaveDrop + 0.14) n -= storey < eaveDrop ? 0.34 : bayer4(X, Y) < (eaveDrop + 0.14 - storey) / 0.14 ? 0.3 : 0;
      for (const by of beams) {
        const dy = ly - by;
        if (dy > 0 && dy < 0.40 * H) n -= dy < 0.13 * H ? 0.44 : bayer4(X, Y) < (0.40 * H - dy) / (0.27 * H) ? 0.28 : 0;
      }
      const streak = vnoise(lx * 0.45 + rr, ly * 0.015, 87) > 0.65 ? -0.09 : 0;
      const grime = hgt < 1.8 ? -(1.8 - hgt) * 0.1 : 0;
      return mt(POST, n * 0.94 + bounce + streak + grime, X, Y, 0.04, 1, 0.12);
    };
    for (const px of [-tw, tw]) {
      lathe(c, px, -p.h + 4, frameTop + 4, () => r * 0.7, (X, Y, u, lx, ly) => {
        if (Math.abs(u) > 0.87) return P.umber[5]!;
        const hgt = -ly / H;
        const band = ((hgt - 3.2) % S + S) % S < 0.16;
        return band ? mt(M.bronze, cyl(0.95, u, SIDE) * 0.92, X, Y, 0.06, 1, 0.12) : postLit(X, Y, u, lx, ly, px);
      });
    }
    for (let s = 3.2 + S; s * H < p.h - 0.5 * H; s += S) {
      tileRoof(c, lf, SIDE, -tw - 0.55 * H, tw + 0.55 * H, -s * H, 0.55 * H, Math.floor(s), true);
    }
    if (p.crown) {
      tileRoof(c, lf, SIDE, -tw - 0.6 * H, tw + 0.6 * H, -p.h + 0.06 * H, 0.52 * H, 11, true);
      const fy0 = -p.h + 0.06 * H - 0.52 * H - 0.5 * H, fy1 = -p.h + 0.06 * H - 0.52 * H - 0.08 * H;
      lathe(c, 0, fy0, fy1, (ly) => {
        const t = (ly - fy0) / (fy1 - fy0);
        return t < 0.25 ? 1.6 + t * 6 : t < 0.55 ? 3.2 + Math.sin((t - 0.25) / 0.3 * Math.PI) * 2.6 : t < 0.8 ? 2.4 : 2.4 + (t - 0.8) * 14;
      }, (X, Y, u) => (Math.abs(u) > 0.84 ? P.umber[5]! : mt(M.bronze, cyl(0.98, u, SIDE, 0.25) * 1.05, X, Y, 0.0, 1, 0.12)));
    }
    // the great posts of the gong's frame, a bronze finial on each, weathered carved stone bases
    for (const px of [-p.half, p.half]) {
      // Grounded dark-slate ambient-occlusion contact shadow anchoring both monumental Gong Tower stone plinths (Round 30 P10)
      rect(c, px - r * 1.65, -1.5, px + r * 1.80, 2.5, (_X, _Y, lx, ly) => (Math.abs(lx - (px + 1.5)) > r * 1.48 && ly > 1.0 ? P.karst[7]! : P.karst[8]!));
      lathe(c, px, frameTop - 0.32 * H, frameTop, (ly) => {
        const ft = (ly - (frameTop - 0.32 * H)) / (0.32 * H);
        return r * (ft > 0.82 ? 0.92 : 0.36 + 0.56 * Math.sin(ft * Math.PI));
      }, (X, Y, u, _lx, ly) => {
        if (Math.abs(u) > 0.86) return P.umber[5]!;
        const ft = (ly - (frameTop - 0.32 * H)) / (0.32 * H);
        if (ft > 0.80 && ft < 0.86) return P.umber[5]!;
        return mt(M.bronze, cyl(0.92, u, SIDE, 0.18) * 0.94, X, Y, 0.08, 1, 0.12);
      });
      colBase(c, px, r, 0.5 * H, 0.95, SIDE, 3);
      // crisp stone contours, wear, cracks & dark pine moss matching palace terrace stonework
      rect(c, px - r * 1.5, -0.5 * H, px + r * 1.5, 0, (X, Y, lx, ly) => {
        if (!c.buf.get(X, Y)) return 0;
        if (Math.abs(lx - px) > r * 1.32 && ly > -0.17 * H) return P.karst[7]!;
        if (ly > -8 && fbm(lx * 0.22, ly * 0.25, 93, 2) > 0.62) return tn(P.pine, 0.44, X, Y, 0.24);
        if (fbm(lx * 0.35, ly * 0.35, 97, 2) > 0.77) return mt(M.stone, 0.36, X, Y, 0.18, 1);
        return 0;
      });
      lathe(c, px, frameTop, -0.5 * H, () => r, (X, Y, u, lx, ly) => {
        if (Math.abs(u) > 0.88) return P.umber[5]!;
        const hgt = -ly / H;
        const band = (hgt > 1.0 && hgt < 1.18) || (((hgt - 3.2) % S + S) % S < 0.16 && hgt > 3);
        return band ? mt(M.bronze, cyl(0.95, u, SIDE) * 0.94, X, Y, 0.04, 1, 0.12) : postLit(X, Y, u, lx, ly, px);
      });
    }
    // the gong's beam and lower brace: carved gilt cloud-scroll reliefs flanking central bronze medallions
    for (const [bi, [by, dep]] of ([[-p.gongY - 1.32 * H, 0.26 * H], [-0.95 * H, 0.14 * H]] as const).entries()) {
      woodBox(c, -p.half - 0.3 * H, by - dep, p.half + 0.3 * H, by, lacq, 7, 0.04, 1, 3);
      // warm antique-bronze fillet along beam's upper edge and carved relief cloud scrolls along its span
      rect(c, -p.half - 0.28 * H, by - dep + 1, p.half + 0.28 * H, by - dep + 2.8, (X, Y, lx) => mt(M.bronze, 0.96 - (lx + p.half) / (2.6 * p.half) * 0.22, X, Y, 0.05, 1, 0.12));
      if (bi === 0) {
        const cyB = by - dep * 0.5;
        const goldR = (X: number, Y: number, lx: number): number => mt(M.gold, 0.92 - (lx + p.half) / (2.6 * p.half) * 0.24, X, Y, 0.06, 1);
        cloudScroll(c, Math.round(-p.half * 0.62), Math.round(cyB), 5, 1, Math.round(p.half * 0.34), goldR);
        cloudScroll(c, Math.round(p.half * 0.62), Math.round(cyB), 5, -1, Math.round(p.half * 0.34), goldR);
      }
      rect(c, -0.17 * H, by - dep - 4, 0.17 * H, by + 4, (X, Y, lx, ly) => {
        const dd = Math.hypot(lx, (ly - by + dep / 2) * 1.2);
        if (dd >= 0.17 * H) return 0;
        if (dd > 0.15 * H) return P.umber[5]!;
        return mt(M.bronze, face(0.96, SIDE, lx / (0.17 * H), (ly - by + dep / 2) / (0.17 * H)) * 1.04, X, Y, 0.0, 1, 0.12);
      });
      for (const ex of [-p.half - 0.3 * H, p.half + 0.3 * H]) fitting(c, ex, by - dep, ex < 0 ? 1 : -1, 1, 8);
    }
    // the striker's rest: a padded gong mallet hung cleanly from the upper crossbeam beside the left post
    if (!p.noMallet) {
      const mx = -p.half + r + 14;
      const mTop = -p.gongY - 1.32 * H, mHandleY0 = mTop + 18, mHeadY = -p.gongY + 0.08 * H;
      // twisted oxblood hanging cord anchored directly into the underside of the upper beam
      rect(c, mx - 1.2, mTop, mx + 1.2, mHandleY0, (X, Y, lx) => (Math.abs(lx - mx) > 0.6 ? P.umber[5]! : tn(VERM_DAY, 0.35, X, Y, 0)));
      // lacquered timber mallet shaft
      rect(c, mx - 2.4, mHandleY0, mx + 2.4, mHeadY - 8, (X, Y, lx) => {
        const dx = lx - mx;
        if (Math.abs(dx) > 1.8) return P.umber[5]!;
        return mt(M.wood, dx < 0 ? 0.72 : 0.42, X, Y, 0.12, 1, 0.10);
      });
      // bound padded cloth striker head (cream linen with oxblood binding cord)
      rect(c, mx - 7.5, mHeadY - 11, mx + 7.5, mHeadY + 7, (X, Y, lx, ly) => {
        const d = Math.hypot((lx - mx) / 6.8, (ly - (mHeadY - 2)) / 8.2);
        if (d > 1) return 0;
        if (d > 0.84) return P.umber[5]!;
        if (Math.abs(ly - (mHeadY - 7)) < 1.5) return tn(VERM_DAY, 0.35, X, Y, 0);
        return mt(M.paper, 0.92 - ((lx - mx) / 14 + (ly - mHeadY) / 22) * 0.45, X, Y, 0.06, 0.85, 0.12);
      });
    }
  },
});

/**
 * Live 8-frame Prize Court Gong Tower micro-life (Round 29 P9 + Round 32 P12): softly swaying padded
 * gong mallet on its twisted oxblood cord, twin crimson-and-gold victory tassels rippling off the beam
 * end-caps, and subtle breathing warm temple-lantern glow peeking through the upper crimson diamond
 * lattice chambers (strictly preserving every diagonal vermilion bar, lacquer mullion & interior ladder!).
 */
export const gongLife = definePainter<{ half: number; gongY: number; h?: number; storey?: number; frame?: number }>("court.gonglife", {
  bounds(p) {
    const topY = p.h ? -p.h + 4 : -p.gongY - 1.34 * H;
    return [-p.half - 0.38 * H, Math.min(topY, -p.gongY - 1.34 * H), p.half + 0.38 * H, -p.gongY + 0.78 * H];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const ph = (f / 8) * Math.PI * 2;
    const r = 0.17 * H;
    const mTop = -p.gongY - 1.32 * H;

    // 1. Subtle warm breathing hearthlight deep behind the Gong Tower's upper crimson diamond-lattice chambers (Round 32 P12)
    if (p.h && p.h > 4.2 * H) {
      const S = p.storey ?? 1.55;
      const tw = p.half * 0.62;
      const postInset = r * 0.78;
      // Exposed lattice chamber vertical bands strictly clearing the bronze bands, mid balcony roof & crown eave
      const chambers: [number, number, number][] = [
        [3.36, Math.min(4.60, 3.2 + S - 0.14), 0],
        [Math.max(5.36, 3.2 + S + 0.62), Math.min(p.h / H - 0.16, 6.12), 1],
      ];
      for (const [h0, h1, ci] of chambers) {
        if (h1 - h0 < 0.35) continue;
        const pulse = 0.5 + 0.5 * Math.sin(ph + ci * 1.45) + 0.15 * Math.cos(ph * 2 - ci * 0.8);
        const hMid = (h0 + h1) * 0.5;
        const hSpan = (h1 - h0) * 0.52;
        rect(c, -tw + postInset, -h1 * H, tw - postInset, -h0 * H, (X, Y, lx, ly) => {
          const hgt = -ly / H;
          const u = (lx + tw) / (2 * tw);
          const storey = ((hgt - 3.2) % S + S) % S;
          if (storey < 0.14) return 0; // preserve bronze storey bands
          // Preserve deep slanted balcony eave shadow directly beneath each roof
          const eaveCut = 0.24 + u * 0.22;
          if (storey < eaveCut) return 0;
          const pu = (u * 3) % 1, pv = ((hgt - 3.2) % 1.2 + 1.2) % 1.2 / 1.2;
          // Preserve every lacquer bay mullion/transom frame
          if (pu < 0.10 || pu > 0.90 || pv < 0.09) return 0;
          // Preserve every diagonal crimson diamond lattice bar (exact formula from court.gongtower!)
          const a = (((lx * 0.9 + ly) % 9) + 9) % 9, b = (((lx * 0.9 - ly) % 9) + 9) % 9;
          if (a < 1.85 || b < 1.85) return 0;
          // Preserve the dark interior central ladder silhouette & recessed far muntin shadows
          const inLadder = Math.abs(u - 0.5) < 0.12 && (Math.abs(Math.abs(u - 0.5) - 0.095) < 0.025 || (((ly % 11) + 11) % 11) < 2);
          if (inLadder) return 0;
          const farBar = ((((lx * 0.9 + ly + 4.5) % 9) + 9) % 9) < 1.35 || ((((lx * 0.9 - ly + 4.5) % 9) + 9) % 9) < 1.35;
          if (farBar) return 0;
          // Warm interior temple-lamp glow behind recessed crimson diamond panes (smooth backlit amber, zero sparkly dots!)
          const dx = Math.abs(u - 0.5) / 0.46;
          const dy = Math.abs(hgt - hMid) / hSpan;
          const box = clamp(1 - Math.max(dx * 0.82, dy * 0.88), 0, 1);
          const warm = clamp(box * (0.72 + pulse * 0.34), 0, 1);
          if (warm < 0.22) return 0;
          if (warm < 0.36 && bayer4(X, Y) > (warm - 0.22) / 0.14) return 0;
          if (warm > 0.80) return P.ember[1]!;
          if (warm > 0.60) return P.ember[2]!;
          if (warm > 0.40) return P.ember[3]!;
          return P.ember[4]!;
        });
      }
    }

    // 2. Gently swaying padded gong mallet anchored to upper beam underside beside the west post
    const mx0 = -p.half + r + 14;
    const mHandleY0 = mTop + 18, mHeadY = -p.gongY + 0.08 * H;
    const totalLen = Math.max(1, mHeadY - mTop);
    const tipSway = Math.sin(ph) * 3.4;
    const xAt = (ly: number): number => mx0 + tipSway * clamp((ly - mTop) / totalLen, 0, 1);

    rect(c, mx0 - 5, mTop, mx0 + 5, mHandleY0, (X, Y, lx, ly) => {
      const dx = Math.abs(lx - xAt(ly));
      if (dx > 1.2) return 0;
      return dx > 0.6 ? P.umber[5]! : tn(VERM_DAY, 0.35, X, Y, 0);
    });
    rect(c, mx0 - 6, mHandleY0, mx0 + 6, mHeadY - 8, (X, Y, lx, ly) => {
      const dx = lx - xAt(ly);
      if (Math.abs(dx) > 2.4) return 0;
      if (Math.abs(dx) > 1.8) return P.umber[5]!;
      return mt(M.wood, dx < 0 ? 0.72 : 0.42, X, Y, 0.12, 1, 0.10);
    });
    const hx = xAt(mHeadY - 2);
    rect(c, hx - 7.5, mHeadY - 11, hx + 7.5, mHeadY + 7, (X, Y, lx, ly) => {
      const d = Math.hypot((lx - hx) / 6.8, (ly - (mHeadY - 2)) / 8.2);
      if (d > 1) return 0;
      if (d > 0.84) return P.umber[5]!;
      if (Math.abs(ly - (mHeadY - 7)) < 1.5) return tn(VERM_DAY, 0.35, X, Y, 0);
      return mt(M.paper, 0.92 - ((lx - hx) / 14 + (ly - mHeadY) / 22) * 0.45, X, Y, 0.06, 0.85, 0.12);
    });

    // 2. Twin crimson-and-gold silk victory tassels hanging from the gong beam's projecting end-caps
    for (const [ti, ax] of ([-p.half - 0.24 * H, p.half + 0.24 * H] as const).entries()) {
      const tLen = 28;
      const tPh = ph + ti * 1.4;
      rect(c, ax - 8, mTop, ax + 10, mTop + tLen + 2, (X, Y, lx, ly) => {
        const vv = clamp((ly - mTop) / tLen, 0, 1);
        const tx = ax + Math.sin(tPh - vv * 2.8) * (3.2 * vv) + vv * 2.0;
        const dx = lx - tx;
        if (vv < 0.20) return Math.abs(dx) < 1.1 ? P.umber[4]! : 0;
        if (vv < 0.36) return Math.abs(dx) < 2.2 ? (dx < 0 ? P.gold[0]! : P.bronze[2]!) : 0;
        const w = 1.6 + (vv - 0.36) * 2.4;
        if (Math.abs(dx) > w) return 0;
        if (Math.abs(dx) > w - 0.75) return P.umber[5]!;
        return tn(VERM_DAY, dx < 0 ? 0.34 : 0.64, X, Y, 0.15);
      });
    }

    // 3. Giant bronze gong sunlit metallic sheen glide & swaying red suspension-cord shimmer (Round 44 P24)
    const gr = Math.round(0.72 * H);
    const gcy = -p.gongY;
    // Gliding sunlit specular arc along the gong's sunward upper-left rolled bronze rim + central raised boss luster
    const rimAng = -2.18 + Math.sin(ph) * 0.46;
    const bossPulse = 0.5 + 0.5 * Math.cos(ph - 0.6);
    rect(c, -gr - 2, gcy - gr - 2, gr + 2, gcy + gr + 2, (X, Y, lx, ly) => {
      const dx = lx, dy = ly - gcy;
      const d = Math.hypot(dx, dy) / gr;
      if (d > 0.995) return 0;
      // Upper-left rolled bronze rim sunlit glint arc (d in 0.925..0.99)
      if (d >= 0.925 && d <= 0.99) {
        const a = Math.atan2(dy, dx);
        const da = Math.abs(a - rimAng);
        if (da < 0.28) {
          const k = 1 - da / 0.28;
          if (k > 0.62 && d > 0.945) return P.paper[0]!;
          return k > 0.30 ? P.gold[0]! : P.gold[1]!;
        }
      }
      // Subtle gliding diagonal specular highlight across the raised central bronze boss (d < 0.19)
      if (d < 0.19) {
        const nx = dx / (gr * 0.19), ny = dy / (gr * 0.19);
        const glintPos = -0.38 + Math.sin(ph) * 0.28;
        const distG = Math.hypot(nx - glintPos, ny + 0.42);
        if (distG < 0.48 && bossPulse > 0.28) {
          return distG < 0.22 && bossPulse > 0.64 ? P.paper[0]! : P.gold[0]!;
        }
      }
      // Faint metallic shimmer sweeping across the middle hammered bronze ring (d ~ 0.62) on the sunward arc
      if (Math.abs(d - 0.62) < 0.022 && dx < 0 && dy < 0) {
        const a = Math.atan2(dy, dx);
        if (Math.abs(a - (rimAng + 0.12)) < 0.22 && ((X + Y) & 1) === 0) return P.gold[0]!;
      }
      return 0;
    });
    // Twin small fluttering crimson-and-gold cord tie-knots & sunlit silk shimmer where both gong cords meet the upper beam
    for (const [ci, side] of ([-1, 1] as const).entries()) {
      const ax = side * gr * 0.55;
      const cPh = ph + ci * 1.3;
      const cordBot = gcy - gr * 0.85;
      // Gliding sunlit silk highlight bead traveling gently along each crimson suspension cord
      const beadT = ((f / 8) + ci * 0.45) % 1;
      const bx = ax * (1 - 0.1 * beadT);
      const by = mTop + (cordBot - mTop) * beadT;
      c.buf.set(Math.round(c.X(bx)), Math.round(c.Y(by)), P.red[0]!);
      c.buf.set(Math.round(c.X(bx)), Math.round(c.Y(by + 1)), P.gold[1]!);
      // Small crimson-and-gold cord knot & fluttering ribbon tail tucked neatly at the upper beam tie point
      const tailLen = 13;
      rect(c, ax - 5, mTop, ax + 6, mTop + tailLen + 2, (X, Y, lx, ly) => {
        const vv = clamp((ly - mTop) / tailLen, 0, 1);
        const tx = ax + side * 2.4 + Math.sin(cPh - vv * 3.0) * (2.2 * vv);
        const dx = lx - tx;
        if (vv < 0.24) return Math.abs(lx - ax) < 2.2 ? (ly < mTop + 2 ? P.gold[0]! : P.red[1]!) : 0;
        const hw = 1.25 * (1 - vv * 0.35);
        if (Math.abs(dx) > hw) return 0;
        return tn(VERM_DAY, dx < 0 ? 0.28 : 0.60, X, Y, 0.12);
      });
    }
  },
});

// ---------------------------------------------------------------------------
// The gong (a sprite): a great bronze disc with a raised boss and rings, hung by two red
// cords; struck, it swings back and settles, its face flaring (frames: 0 at rest, 1-11 the
// strike and its decay)
// ---------------------------------------------------------------------------
export interface GongP {
  r: number;
  /** The cords' length above the disc (px); the anchor is the beam's underside at the middle. */
  cord: number;
  frame?: number;
}

// (GONG_FRAMES and gongFrame live in gong.ts, so the court's game code reads them without the hall's painters)
import { GONG_FRAMES } from "./gong.ts";
export { GONG_FRAMES, gongFrame } from "./gong.ts";

export const gong = definePainter<GongP>("court.gong", {
  bounds(p) {
    return [-p.r - 14, -2, p.r + 14, p.cord + p.r * 2 + 12];
  },
  paint(c, p) {
    const f = p.frame ?? 0;
    // the swing: struck from the left, it swings away and back, decaying; the face flares
    const t = f === 0 ? 0 : (f - 1) / (GONG_FRAMES - 1);
    const decay = f === 0 ? 0 : Math.exp(-t * 3.2);
    const swing = f === 0 ? 0 : Math.sin(t * Math.PI * 4.5) * 7 * decay;
    const flare = f === 0 ? 0 : Math.max(0, 1 - t * 2.4);
    const cx = Math.round(swing), cy = p.cord + p.r;
    for (const ax of [-p.r * 0.55, p.r * 0.55]) {
      const n = Math.ceil(Math.hypot(cx + ax * 0.9 - ax, cy - p.r * 0.85) * c.d);
      for (let i = 0; i <= n; i++) {
        const tt = i / n;
        const X = Math.round(c.X(ax + (cx + ax * 0.9 - ax) * tt)), Y = Math.round(c.Y((cy - p.r * 0.85) * tt));
        c.buf.set(X, Y, tt < 0.5 ? P.red[3]! : P.red[2]!);
        c.buf.set(X + 1, Y, P.red[4]!);
      }
    }
    rect(c, cx - p.r - 2, cy - p.r - 2, cx + p.r + 2, cy + p.r + 2, (X, Y, lx, ly) => {
      const dx = lx - cx, dy = ly - cy;
      const d = Math.hypot(dx, dy) / p.r;
      if (d > 1) return 0;
      const nx = dx / p.r, ny = dy / p.r;
      // the rim: a thick rolled edge; rings hammered into the face; the boss in the middle
      if (d > 0.92) {
        // (hall loop round 1) the rolled rim: a hot rim light where it faces the sun, its far side dark
        const sunward = -(nx * 0.62 + ny * 0.78);
        if (sunward > 0.55 && d > 0.95) return mt(M.bronze, 1.15, X, Y, 0.0, 1);
        return mt(M.bronze, face(0.95, SIDE, nx * 0.9, ny * 0.9) * (sunward < -0.3 ? 0.5 : 0.75), X, Y, 0.0, 1);
      }
      if (d > 0.86) return mt(M.bronze, face(0.95, SIDE, -nx * 0.6, -ny * 0.6) * 0.6, X, Y, 0.1, 1);
      const ring = Math.abs(d - 0.62) < 0.025 || Math.abs(d - 0.42) < 0.02;
      if (d < 0.2) return mt(M.bronze, face(0.95, SIDE, nx * 2.5, ny * 2.5) * 1.05 + flare * 0.3, X, Y, 0.0, 1);
      // the face: a broad sheen from the upper left, hammer marks, patina in the low rings
      const sheen = clamp(1 - Math.hypot(nx + 0.35, ny + 0.4) * 1.3, 0, 1);
      const hammer = hash(Math.floor(lx / 3), Math.floor(ly / 3), 5) > 0.82 ? -0.06 : 0;
      const patina = d > 0.7 && fbm(lx * 0.15, ly * 0.15, 9, 2) > 0.64;
      if (patina) return tn(P.jade, 0.55, X, Y, 0.3);
      return mt(M.bronze, 0.42 + sheen * 0.55 + hammer + flare * 0.35 - (ring ? 0.18 : 0), X, Y, 0.0, 1);
    });
    // a ring of ink characters round the face (abstract strokes)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const rx = cx + Math.cos(a) * p.r * 0.75, ry = cy + Math.sin(a) * p.r * 0.75;
      rect(c, rx - 3, ry - 3, rx + 3, ry + 3, (X, Y, lx, ly) => (Math.abs(lx - rx) < 0.8 || Math.abs(ly - ry) < 0.8 ? tn(M.bronze, 0.85, X, Y, 0) : 0));
    }
  },
});

// ---------------------------------------------------------------------------
// A stone lantern pillar: a shaft on a lotus base, a lantern house with lit paper, a roof cap
// ---------------------------------------------------------------------------
export interface LPillarP {
  h: number;
  lit?: boolean;
  /** Scale of the shaft and lantern house (near pillars are bigger). */
  s?: number;
}

export const lanternPillar = definePainter<LPillarP>("court.lanternpillar", {
  bounds(p) {
    const k = p.s ?? 1;
    return [-0.58 * H * k - 14, -p.h - 1.04 * H * k - 8, 0.58 * H * k + 14, 4];
  },
  paint(c, p) {
    const k = p.s ?? 1;
    const r = 0.125 * H * k;
    const baseH = 0.36 * H * k;
    // 1. Multi-tiered carved hexagonal weathered granite base plinth with alpine moss & crisp bevels
    rect(c, -r * 1.9, -baseH, r * 1.9, 1, (X, Y, lx, ly) => {
      const v = -ly / Math.max(1, baseH); // 0 bottom .. 1 top
      const tier = v < 0.38 ? 0 : v < 0.72 ? 1 : 2;
      const hw = tier === 0 ? r * 1.85 : tier === 1 ? r * 1.50 : r * 1.24;
      const ax = Math.abs(lx);
      if (ax > hw) return 0;
      const inT = tier === 0 ? v / 0.38 : tier === 1 ? (v - 0.38) / 0.34 : (v - 0.72) / 0.28;
      if (ax > hw - 1.4 || v < 0.06 || inT > 0.90) return P.karst[7]!;
      if (inT > 0.72) return lx < 0 ? P.stone[0]! : P.stone[2]!;
      if (v < 0.34 && fbm(lx * 0.26, ly * 0.26, 211, 2) > 0.56) return tn(P.pine, 0.34 + v * 0.4, X, Y, 0.22);
      const rough = (fbm(lx * 0.24, ly * 0.24, 213, 2) - 0.5) * 0.16;
      const u = lx / Math.max(1, hw);
      return mt(M.stone, clamp(0.76 - u * 0.26 + rough - (1 - v) * 0.10, 0.18, 0.94), X, Y, 0.10, 1, 0.12);
    });
    // 2. Round 73 (W-HUNT-73-08): Sculpted octagonal fluted granite shaft with bronze mid-ring collar,
    // crisp 3-facet architectural shading, recessed vertical flutes & weathered mineral grain
    const shaftBot = -baseH;
    const shaftTop = -p.h;
    const shaftLen = Math.max(16, shaftBot - shaftTop);
    rect(c, -r * 1.45, shaftTop, r * 1.45, shaftBot + 1, (X, Y, lx, ly) => {
      const t = (shaftBot - ly) / shaftLen; // 0 bottom .. 1 top
      const midRing = Math.abs(t - 0.54) < 0.058;
      const topCollar = t > 0.88;
      const neckFlare = topCollar ? (t - 0.88) * 2.4 : 0;
      const hw = r * (1.06 - t * 0.14 + (midRing ? 0.22 : 0) + neckFlare);
      const ax = Math.abs(lx);
      if (ax > hw) return 0;
      const u = lx / Math.max(1, hw);
      if (ax > hw - 1.35) return u > 0 ? P.karst[8]! : P.karst[6]!;
      if (midRing) {
        const ringT = (t - (0.54 - 0.058)) / 0.116;
        if (ringT < 0.14 || ringT > 0.86) return P.karst[8]!;
        if (ringT > 0.36 && ringT < 0.64) {
          // Aged bronze-jade band inlaid in the mid-collar
          return mt(M.bronze, clamp(0.84 - u * 0.34, 0.22, 0.96), X, Y, 0.08, 1);
        }
        return mt(M.stone, clamp(0.86 - u * 0.30 + (ringT > 0.64 ? 0.12 : -0.10), 0.20, 0.98), X, Y, 0.08, 1, 0.10);
      }
      if (t < 0.16 && fbm(lx * 0.28, ly * 0.24, 215, 2) > 0.56) return tn(P.pine, 0.42 + t * 0.6, X, Y, 0.20);
      const chisel = (fbm(lx * 0.32, ly * 0.16, 217, 2) - 0.5) * 0.18;
      const finePit = (fbm(lx * 0.72, ly * 0.72, 219, 2) - 0.5) * 0.10;
      // Octagonal 3-facet architectural shading (crisp sunlit west bevel, neutral center face, deep shaded east bevel)
      const facet = u < -0.44 ? 0.16 : u > 0.44 ? -0.22 : -u * 0.10;
      const fluteSeam = Math.abs(Math.abs(u) - 0.44) < 0.075 && t > 0.08 && t < 0.86;
      const joint = Math.abs(t - 0.28) < 0.016 || Math.abs(t - 0.78) < 0.016 || Math.abs(t - 0.88) < 0.016;
      if (joint) return P.karst[7]!;
      if (fluteSeam) return u > 0 ? P.karst[7]! : P.stone[3]!;
      return mt(M.stone, clamp(0.74 + facet + chisel + finePit - (topCollar ? 0.08 : 0), 0.16, 0.96), X, Y, 0.08, 1, 0.10);
    });
    // 3. Carved flared lotus-petal stone platform (chudai) cradling the fire-box
    const hy1 = -p.h, hy0 = hy1 - 0.48 * H * k, hw = 0.25 * H * k;
    const platH = Math.round(10 * k);
    rect(c, -hw - 8 * k, hy1 - platH, hw + 8 * k, hy1 + 3, (X, Y, lx, ly) => {
      const vt = (ly - (hy1 - platH)) / Math.max(1, platH + 2); // 0 top .. 1 bottom
      const pw = (hw + 7 * k) * (1 - Math.pow(vt, 1.3) * 0.32);
      const ax = Math.abs(lx);
      if (ax > pw) return 0;
      if (ax > pw - 1.3 || vt > 0.88 || vt < 0.10) return P.karst[7]!;
      if (vt < 0.28) return lx < 0 ? P.stone[0]! : P.stone[2]!;
      const petal = Math.abs(Math.sin((lx / Math.max(1, pw)) * Math.PI * 3)) < 0.22 && vt > 0.34 && vt < 0.80;
      if (petal) return P.karst[6]!;
      return mt(M.stone, clamp(0.74 - (lx / Math.max(1, pw)) * 0.24 - vt * 0.16, 0.18, 0.94), X, Y, 0.08, 1, 0.12);
    });
    // 4. Sculpted stone-framed fire-box (hibukuro) with delicate lattice mullions & glowing multi-step ember core
    rect(c, -hw, hy0, hw, hy1 - platH + 1, (X, Y, lx, ly) => {
      const u = (lx + hw) / Math.max(1, 2 * hw), v = (ly - hy0) / Math.max(1, (hy1 - platH) - hy0);
      const isCorner = u < 0.16 || u > 0.84;
      const isMidPost = Math.abs(u - 0.5) < 0.055;
      const isTransom = v < 0.11 || v > 0.89 || Math.abs(v - 0.50) < 0.055;
      if (isCorner || isMidPost || isTransom) {
        if (u < 0.05 || u > 0.95 || v < 0.05) return P.karst[7]!;
        return mt(M.stone, clamp(0.72 - (u - 0.5) * 0.44 + (v < 0.14 ? -0.14 : 0), 0.20, 0.90), X, Y, 0.12, 1, 0.10);
      }
      // delicate inner wooden lattice muntins dividing the glowing oiled-paper window panes
      const paneU = u < 0.5 ? (u - 0.16) / 0.285 : (u - 0.555) / 0.285;
      if (Math.abs(paneU - 0.5) < 0.07) return P.umber[4]!;
      if (p.lit) {
        const core = Math.hypot((u - 0.5) * 1.5, (v - 0.52) * 1.4);
        return tn(M.glow, clamp(0.06 + core * 0.72, 0.04, 0.88), X, Y, 0.18);
      }
      return tn(M.paper, clamp(0.20 + Math.abs(u - 0.5) * 0.35 + v * 0.16, 0.10, 0.76), X, Y, 0.20);
    });
    // 5. Round 77 (W-HUNT-77-03): Fine-1:1 sculpted concave glazed emerald-jade pagoda cap (kasa) with scalloped
    //    wadang eave drip-tile caps, deep pine mortar troughs, bronze-tipped hip ridges & golden lotus finial!
    const roofH = Math.round(0.32 * H * k);
    const eaveHW = hw + 0.22 * H * k;
    const ridgeHW = hw * 0.32;
    const rTop = hy0 - roofH;
    const colSpan = Math.max(4.4, 5.6 * k);
    const courseH = Math.max(5.2, 6.8 * k);
    rect(c, -eaveHW - 6, rTop - Math.round(14 * k), eaveHW + 6, hy0 + 5, (X, Y, lx, ly) => {
      const ax = Math.abs(lx);
      // sculpted antique-gold lotus bud (hoju) crowning spire w/ stepped bronze collar
      const finH = Math.round(13 * k);
      if (ly < rTop + 1 && ly >= rTop - finH && ax < 6 * k) {
        const ft = (rTop - ly) / Math.max(1, finH);
        const fr = (ft < 0.24 ? 4.6 : ft < 0.68 ? 3.8 * Math.sin(((ft - 0.24) / 0.44) * Math.PI) + 1.4 : (1 - ft) * 4.4) * k;
        if (ax <= fr) {
          if (ax > fr - 1.1 || ft > 0.94) return P.umber[5]!;
          if (ft < 0.22) return lx < 0 ? P.bronze[1]! : P.bronze[3]!;
          return tn(P.gold, clamp(0.14 + (lx / Math.max(1, fr)) * 0.38, 0.05, 0.84), X, Y, 0.14);
        }
      }
      if (ax > eaveHW + 3.5) return 0;
      const u = clamp((ax - ridgeHW) / Math.max(1, eaveHW - ridgeHW), 0, 1);
      const tipLift = ax > ridgeHW ? Math.pow(u, 2.1) * 7.5 * k : 0;
      const slopeTop = ax <= ridgeHW ? rTop : rTop + Math.pow(u, 0.84) * (roofH - 4 * k) - tipLift * 0.45;
      const eaveBot = hy0 + 2 - tipLift;
      if (ly < slopeTop || ly > eaveBot + 1.8) return 0;
      // Ornate carved antique-bronze & dark-jade ridge crown + sweeping upturned corner hip ridges
      if (ly < slopeTop + 3.2 * Math.max(0.85, k) && ax <= ridgeHW + 2.5) {
        if (ly < slopeTop + 1.2) return P.umber[5]!;
        return ly < slopeTop + 2.2 ? (lx < 0 ? P.gold[1]! : P.bronze[2]!) : P.pine[5]!;
      }
      if (ax > ridgeHW && ly < slopeTop + 2.6 * Math.max(0.85, k)) {
        if (ly < slopeTop + 1.05 || ax > eaveHW + 2.0) return P.pine[5]!;
        if (u > 0.78) return ly < slopeTop + 1.9 ? P.gold[1]! : P.bronze[2]!;
        return tn(P.jade, lx < 0 ? 0.24 : 0.48, X, Y, 0.14);
      }
      if (ax > eaveHW + 1.6) return ly <= eaveBot ? P.pine[5]! : 0;
      // Scalloped circular glazed-jade wadang drip-tile end caps along the curved lower eave
      const vDepth = clamp((ly - rTop) / Math.max(1, roofH), 0, 1);
      const fanX = lx * (1.0 - vDepth * 0.14);
      const colI = Math.floor((fanX + 300) / colSpan);
      const colPos = ((((fanX + 300) % colSpan) + colSpan) % colSpan) / colSpan;
      if (eaveBot - ly < 4.4 * Math.max(0.85, k)) {
        const f = colPos - 0.5;
        const rimDrop = 1.4 * Math.sqrt(Math.max(0, 1 - 4 * f * f));
        const capY = eaveBot + rimDrop - ly;
        if (capY < 0) return 0;
        if (capY < 1.1 || Math.abs(f) > 0.42) return P.pine[5]!;
        const capLit = clamp(0.24 + (f + 0.5) * 0.48 + clamp(lx / Math.max(1, eaveHW), -1, 1) * 0.16, 0.12, 0.92);
        return tn(P.jade, capLit, X, Y, 0.14);
      }
      if (ly > eaveBot) return 0;
      // 3D cylindrical glazed emerald-jade barrel tiles w/ deep pine troughs, course overlap & organic tile variation
      const courseI = Math.floor((ly - rTop) / courseH);
      const cf = (((ly - rTop) % courseH) + courseH) % courseH;
      if (colPos < 0.14 || colPos > 0.86) return P.pine[5]!;
      if (cf < 1.2) return colPos < 0.46 ? P.jade[7]! : P.pine[5]!;
      const rib = colPos < 0.34 ? -0.24 : colPos < 0.58 ? -0.04 : 0.22;
      const lipCatch = cf > courseH - 1.2 ? -0.08 : 0;
      const tileVar = (hash(colI, courseI, 241) - 0.5) * 0.18;
      const concave = Math.exp(-Math.pow((vDepth - 0.62) / 0.34, 2)) * -0.14;
      const underRidge = vDepth < 0.24 ? (0.24 - vDepth) * 0.85 : 0;
      const sun = clamp(lx / Math.max(1, eaveHW), -1, 1) * 0.18;
      const shade = clamp(0.48 + rib + lipCatch + tileVar + concave + underRidge + sun + (1 - vDepth) * 0.06, 0.12, 0.96);
      if (shade > 0.80) return tn(P.pine, clamp(0.40 + (shade - 0.80) * 2.6, 0.24, 0.96), X, Y, 0.16);
      return tn(P.jade, shade, X, Y, 0.16);
    });
  },
});

export interface LanternFlameP {
  /** Matches `court.lanternpillar` shaft height `h` & scale `s`; anchor at stone pillar foot. */
  h: number;
  s?: number;
  phase?: number;
  frame?: number;
}

/**
 * Live 8-frame breathing amber candle flame & interior warmth strictly locked 1:1 to `court.lanternpillar`'s
 * carved stone firebox (`hibukuro`) window panes (Round 51 P31):
 * - Pulsing warm oiled-paper & dancing ivory-gold candle heart preserving every stone corner post, center mullion,
 *   horizontal transom, and wooden lattice muntin 100% untouched (0 ghost doubles, 0 muddy wash!)
 * - Subtle breathing golden-amber candlelight catchlight along the carved lotus-platform stone sill lip
 * - Three tiny warm rising embers drifting softly inside the illuminated paper panes
 */
export const lanternFlame = definePainter<LanternFlameP>("court.lanternflame", {
  bounds(p) {
    const k = p.s ?? 1;
    const hy1 = -p.h, hy0 = hy1 - 0.48 * H * k, hw = 0.25 * H * k;
    const platH = Math.round(10 * k);
    return [-hw - 2, hy0 - 2, hw + 2, hy1 - platH + 4];
  },
  paint(c, p) {
    const k = p.s ?? 1;
    const hy1 = -p.h, hy0 = hy1 - 0.48 * H * k, hw = 0.25 * H * k;
    const platH = Math.round(10 * k);
    const boxBot = hy1 - platH;
    const boxH = Math.max(1, boxBot - hy0);
    const f = (p.frame ?? 0) % 8;
    const ph = ((f / 8) + (p.phase ?? 0)) * Math.PI * 2;
    const flick = clamp(0.5 + 0.36 * Math.sin(ph) + 0.16 * Math.cos(ph * 2 + 0.9), 0, 1);
    const flameU = 0.5 + Math.sin(ph + 0.45) * 0.055;
    const flameV = 0.57 - flick * 0.075;

    const isFrame = (u: number, v: number): boolean => {
      if (u < 0.16 || u > 0.84) return true;
      if (Math.abs(u - 0.5) < 0.055) return true;
      if (v < 0.11 || v > 0.89 || Math.abs(v - 0.50) < 0.055) return true;
      const paneU = u < 0.5 ? (u - 0.16) / 0.285 : (u - 0.555) / 0.285;
      return Math.abs(paneU - 0.5) < 0.07;
    };

    // 1. Breathing warm oiled-paper & dancing ivory-amber candle heart inside the 4 carved firebox panes
    rect(c, -hw, hy0, hw, boxBot + 1, (X, Y, lx, ly) => {
      const u = (lx + hw) / Math.max(1, 2 * hw);
      const v = (ly - hy0) / boxH;
      if (isFrame(u, v)) return 0;
      const core = Math.hypot((u - flameU) * 1.48, (v - flameV) * 1.38);
      if (core < 0.23 + flick * 0.11) return P.paper[0]!;
      const toneV = clamp(0.05 + core * (0.78 - flick * 0.20), 0.02, 0.88);
      return tn(M.glow, toneV, X, Y, 0.22);
    });

    // 2. Subtle breathing warm candlelight catchlight along the carved stone sill lip directly below the panes
    rect(c, -hw * 0.72, boxBot - 1.2, hw * 0.72, boxBot + 2.2, (X, Y, lx, ly) => {
      const u = (lx + hw) / Math.max(1, 2 * hw);
      if (u < 0.16 || u > 0.84 || Math.abs(u - 0.5) < 0.055) return 0;
      const dy = ly - boxBot;
      const falloff = clamp(1 - Math.abs(u - 0.5) * 2.1, 0, 1) * clamp(1 - Math.abs(dy - 0.4) / 1.9, 0, 1);
      const str = falloff * (0.42 + flick * 0.56);
      if (str < 0.24) return 0;
      if (str > 0.74) return P.gold[0]!;
      return bayer4(X, Y) < str ? (dy < 0.6 ? P.gold[1]! : P.ember[2]!) : 0;
    });

    // 3. Three delicate rising warm golden motes drifting softly inside the illuminated firebox window
    for (let i = 0; i < 3; i++) {
      const t = ((f / 8) + (p.phase ?? 0) + i * 0.33) % 1;
      const u = clamp(0.5 + (i - 1) * 0.19 + Math.sin(ph + i * 2.1 + t * 3.8) * 0.045, 0.19, 0.81);
      const v = clamp(0.84 - t * 0.66, 0.14, 0.86);
      if (isFrame(u, v)) continue;
      if (t > 0.88 && ((f + i) & 1) === 0) continue;
      const lx = -hw + u * 2 * hw;
      const ly = hy0 + v * boxH;
      c.buf.set(Math.round(c.X(lx)), Math.round(c.Y(ly)), t < 0.35 ? P.paper[0]! : P.gold[0]!);
    }
  },
});

// ---------------------------------------------------------------------------
// The newel posts at the Prow Stair's mouth: square stone posts with a small lantern each
// ---------------------------------------------------------------------------
export const newel = definePainter<{ h: number }>("court.newel", {
  bounds(p) {
    return [-0.3 * H, -p.h - 0.6 * H, 0.3 * H, 4];
  },
  paint(c, p) {
    const w = 0.16 * H;
    rect(c, -w, -p.h, w, 0, (X, Y, lx, ly) => {
      const u = (lx + w) / (2 * w), v = -ly / p.h;
      if (u < 0.07 || u > 0.93) return P.karst[7]!;
      const [nx] = bevel(u, 0.5, 0.16, 0.1);
      const cap = v > 0.88;
      const joint = Math.abs(v - 0.45) < 0.025 || Math.abs(v - 0.88) < 0.025;
      if (joint) return P.karst[6]!;
      if (v < 0.22 && fbm(lx * 0.25, ly * 0.25, 13, 2) > 0.62) return tn(P.pine, 0.44, X, Y, 0.24);
      const rough = (fbm(lx * 0.24, ly * 0.2, 5, 2) - 0.5) * 0.18;
      return mt(M.stone, face(0.95, SIDE, nx, cap && v > 0.96 ? -0.8 : 0) * (cap ? 1.02 : 0.86) + rough, X, Y, 0.08, 1, 0.14);
    });
    rect(c, -w - 4, -p.h - 4, w + 4, -p.h + 2, (X, Y, lx, ly) => {
      if (Math.abs(lx) > w + 2.8 || ly > -p.h + 0.8) return P.karst[7]!;
      return mt(M.stone, face(0.95, SIDE, lx < -w ? -0.6 : lx > w ? 0.6 : 0, ly < -p.h - 2 ? -0.9 : 0.4), X, Y, 0.06, 1, 0.12);
    });
    // sculpted timber-framed lantern on the cap with warm glowing core
    const ly0 = -p.h - 0.42 * H;
    rect(c, -0.11 * H, ly0, 0.11 * H, -p.h - 4, (X, Y, lx, ly) => {
      const u = (lx + 0.11 * H) / (0.22 * H), v = (ly - ly0) / (0.42 * H - 4);
      if (u < 0.14 || u > 0.86 || Math.abs(u - 0.5) < 0.06) return mt(M.wood, u < 0.5 ? 0.42 : 0.65, X, Y, 0.2, 1);
      const core = Math.hypot((u - 0.48) * 1.4, (v - 0.55) * 1.1);
      return tn(M.glow, clamp(0.18 + core * 0.62, 0.12, 0.86), X, Y, 0.28);
    });
    rect(c, -0.16 * H, ly0 - 5, 0.16 * H, ly0, (X, Y, lx, ly) => {
      const ax = Math.abs(lx) / (0.16 * H);
      if (ly < ly0 - 3.5 && ax > 0.68) return 0;
      if (ax > 0.90 || ly > ly0 - 1.2) return P.pine[5]!;
      return tn(P.jade, clamp(0.56 + (lx > 0 ? 0.18 : -0.06), 0.28, 0.94), X, Y, 0.24);
    });
  },
});

// ---------------------------------------------------------------------------
// The tip: a weathered carved stone balustrade rail (front plane) and stone bench
// ---------------------------------------------------------------------------
export const tipRail = definePainter<{ w: number; h: number }>("court.rail", {
  bounds(p) {
    return [-0.2 * H, -p.h - 14, p.w + 0.2 * H, 6];
  },
  paint(c, p) {
    const postW = 0.13 * H;
    const n = Math.max(2, Math.round(p.w / (0.9 * H)));
    const step = p.w / n;
    // lower stone rail with crisp dark underside & weathered grain
    rect(c, 0, -p.h * 0.62, p.w, -p.h * 0.5, (X, Y, lx, ly) => {
      if (ly > -p.h * 0.5 - 1.2) return P.karst[7]!;
      const rough = (fbm(lx * 0.22, ly * 0.25, 19, 2) - 0.5) * 0.16;
      return mt(M.stone, face(0.95, SIDE, 0, ly < -p.h * 0.59 ? -0.8 : 0.35) * 0.86 + rough, X, Y, 0.1, 1, 0.14);
    });
    // upper coping rail with chamfered sunlit top, dark shadow lip & stone block joints
    rect(c, 0, -p.h - 4, p.w, -p.h + 7, (X, Y, lx, ly) => {
      if (ly > -p.h + 5.6) return P.karst[7]!;
      const joint = (((lx + 37) % 44) + 44) % 44 < 1.2;
      if (joint) return P.karst[6]!;
      const rough = (fbm(lx * 0.2, ly * 0.2, 23, 2) - 0.5) * 0.16;
      return mt(M.stone, face(0.95, SIDE, 0, ly < -p.h - 1.2 ? -0.9 : 0.45) * 0.90 + rough, X, Y, 0.06, 1, 0.14);
    });
    // carved square stone posts with lotus-bud finials, dark contours & subtle pine moss at feet
    for (let i = 0; i <= n; i++) {
      const px = i * step;
      rect(c, px - postW / 2, -p.h - 11, px + postW / 2, 0, (X, Y, lx, ly) => {
        const u = (lx - px + postW / 2) / postW;
        const cap = ly < -p.h - 4;
        if (cap && Math.abs(u - 0.5) > 0.36 + (ly - (-p.h - 11)) / 14) return 0;
        if (u < 0.08 || u > 0.92 || (cap && ly < -p.h - 9.8)) return P.karst[7]!;
        if (Math.abs(ly + p.h + 4) < 1.2) return P.karst[6]!;
        if (ly > -12 && fbm(lx * 0.25, ly * 0.25, 29 + i, 2) > 0.58) return tn(P.pine, 0.42 + u * 0.22, X, Y, 0.24);
        const rough = (fbm(lx * 0.26, ly * 0.22, 2 + i, 2) - 0.5) * 0.18;
        const chip = fbm(lx * 0.35, ly * 0.3, 11 + i, 2) > 0.76 ? -0.14 : 0;
        return mt(M.stone, face(0.95, SIDE, u < 0.26 ? -0.75 : u > 0.74 ? 0.75 : 0, cap ? -0.8 : 0) * 0.88 + rough + chip, X, Y, 0.08, 1, 0.14);
      });
    }
    // restrained weathered dark-pine moss in crevices (never bright lime confetti!)
    rect(c, 0, -p.h - 8, p.w, 0, (X, Y, lx, ly) => (fbm(lx * 0.16, ly * 0.16, 8, 3) > 0.73 && keep(X, Y, 0.45) && c.buf.get(X, Y) ? tn(P.pine, 0.46, X, Y, 0.26) : 0));
  },
});

export const bench = definePainter<{ w: number }>("court.bench", {
  bounds(p) {
    return [-8, -0.6 * H, p.w + 8, 4];
  },
  paint(c, p) {
    // Round 73 (W-HUNT-73-08): Carved imperial granite garden bench — bullnose slab seat, recessed scroll-apron
    // rail, flared cloud-carved stone pedestal supports with stepped plinths & weathered mineral grain!
    const topY = -0.47 * H;
    const seatBot = -0.37 * H;
    const seatH = seatBot - topY;
    // 1. Chamfered carved bullnose granite seat slab with crisp sunlit bevel & recessed front molding groove
    rect(c, -6, topY, p.w + 6, seatBot + 1, (X, Y, lx, ly) => {
      const v = (ly - topY) / Math.max(1, seatH); // 0 top .. 1 bottom
      const endCut = v < 0.22 || v > 0.80 ? 1.5 : 0;
      if (lx < -5 + endCut || lx > p.w + 5 - endCut) return 0;
      if (lx < -3.6 + endCut || lx > p.w + 3.6 - endCut || v > 0.88) return P.karst[8]!;
      if (v < 0.16) return lx > p.w * 0.75 ? P.stone[1]! : P.stone[0]!;
      // Carved recessed bead molding line running along the bench edge
      if (Math.abs(v - 0.58) < 0.11 && lx > 0 && lx < p.w) return P.karst[7]!;
      const rough = (fbm(lx * 0.28, ly * 0.28, 31, 2) - 0.5) * 0.18;
      const joint = Math.abs(lx - p.w * 0.5) < 0.9 && v > 0.16;
      if (joint) return P.karst[6]!;
      return mt(M.stone, clamp(0.84 - v * 0.26 - (lx > p.w * 0.7 ? 0.12 : 0) + rough, 0.22, 0.96), X, Y, 0.06, 1, 0.10);
    });
    // 2. Carved apron rail tucked directly under the seat slab between the two stone pedestals
    rect(c, 16, seatBot, p.w - 16, seatBot + 7, (X, Y, lx, ly) => {
      const v = (ly - seatBot) / 7;
      if (v > 0.84) return P.karst[8]!;
      if (v < 0.26) return P.karst[7]!; // crisp cast shadow under slab overhang
      const notch = Math.abs(Math.sin(((lx - 16) / Math.max(1, p.w - 32)) * Math.PI * 3)) < 0.18 && v > 0.45;
      if (notch) return P.karst[7]!;
      const rough = (fbm(lx * 0.26, ly * 0.3, 33, 2) - 0.5) * 0.14;
      return mt(M.stone, clamp(0.62 - v * 0.14 + rough, 0.20, 0.86), X, Y, 0.08, 1, 0.10);
    });
    // 3. Paired carved flared stone pedestal supports with stepped plinth feet & recessed panel moldings
    for (const cx of [12, p.w - 12]) {
      rect(c, cx - 12, seatBot, cx + 12, 1, (X, Y, lx, ly) => {
        const v = (ly - seatBot) / Math.max(1, -seatBot); // 0 top .. 1 floor
        // Tapered hourglass scroll profile: wider capital under slab, slender carved waist, stepped plinth foot
        const hw = v < 0.16 ? 10.5 : v > 0.78 ? 11.5 : 8.2 + Math.cos((v - 0.47) * Math.PI) * 1.2;
        const dx = lx - cx;
        const ax = Math.abs(dx);
        if (ax > hw) return 0;
        if (ax > hw - 1.35 || v > 0.94) return P.karst[8]!;
        if (v < 0.10) return P.karst[7]!; // deep shadow tucked beneath overhanging seat slab
        if (Math.abs(v - 0.78) < 0.05) return P.stone[1]!; // lit top bevel of base plinth
        // Recessed carved vertical relief panel on pedestal face
        const inPanel = v > 0.24 && v < 0.70 && ax < 4.4;
        const panelBorder = v > 0.22 && v < 0.72 && Math.abs(ax - 4.4) < 1.1;
        if (panelBorder) return dx < 0 ? P.karst[7]! : P.stone[1]!;
        if (v > 0.82 && fbm(lx * 0.3, ly * 0.3, 39, 2) > 0.62) return tn(P.pine, 0.44, X, Y, 0.20);
        const rough = (fbm(lx * 0.28, ly * 0.28, 37, 2) - 0.5) * 0.16;
        const u = dx / Math.max(1, hw);
        const shade = (inPanel ? -0.12 : 0) - u * 0.24 - (v > 0.78 ? 0.08 : 0);
        return mt(M.stone, clamp(0.76 + shade + rough, 0.18, 0.94), X, Y, 0.06, 1, 0.10);
      });
    }
    // Crisp 1px cool-slate contact shadow tucked flush under both pedestal plinths
    rect(c, 0, -1, p.w, 1.5, (_X, _Y, lx) => (lx < 26 || lx > p.w - 26 ? P.karst[8]! : 0));
  },
});

export { cyl };

// ---------------------------------------------------------------------------
// A festival banner on its pole (a sprite): long red silk on a crossbar, a gold-ringed
// emblem, a fringe; the wind from the west lifts it in a wave that travels down its length
// (8 frames at 5 fps), never frozen
// ---------------------------------------------------------------------------
export interface BannerP {
  /** Pole height (px; the anchor is its foot), banner width and drop (px). */
  h: number;
  w: number;
  drop: number;
  phase?: number;
  /** (hall loop round 1) How hard the wind takes this one (1 = as before) and its pattern (0 ring, 1 stripe, 2 band). */
  gust?: number;
  style?: number;
  frame?: number;
}

export const banner = definePainter<BannerP>("court.banner", {
  bounds(p) {
    const g = p.gust ?? 1;
    return [-p.w - 14, -p.h - 14, p.w + 20 + 8 * g, 16];
  },
  paint(c, p) {
    const f = ((p.frame ?? 0) + Math.round((p.phase ?? 0) * 8)) % 8;
    const ph = (f / 8) * Math.PI * 2;
    const g = p.gust ?? 1, style = p.style ?? 0;
    // the pole and its finial (dark aged lacquer + weathered bronze lotus cap matching Gong Tower & Bao;
    // Round 68: pole extends cleanly to ly = +14 flush with court.tiers' bottom podium plinth + bronze/stone socket!)
    lathe(c, 0, -p.h, 13, () => 2.8, (X, Y, u) => (Math.abs(u) > 0.78 ? P.umber[5]! : mt(lacq, cyl(0.90, u, SIDE, 0.22), X, Y, 0.08, 1)));
    rect(c, -6, 8, 6, 14, (X, Y, lx, ly) => {
      if (Math.abs(lx) > 5.2 || ly > 13.0) return P.karst[7]!;
      if (ly < 9.5) return mt(M.bronze, face(0.92, SIDE, lx / 6, -0.5) * 0.86, X, Y, 0.08, 1);
      return mt(M.stone, face(0.90, SIDE, lx / 6, 0.25) * 0.78, X, Y, 0.10, 1, 0.12);
    });
    lathe(c, 0, -p.h - 12, -p.h, (ly) => 4 * Math.sin(((ly + p.h + 12) / 12) * Math.PI), (X, Y, u) => (Math.abs(u) > 0.82 ? P.umber[5]! : mt(M.bronze, cyl(0.94, u, SIDE), X, Y, 0.06, 1)));
    const bar = -p.h + 4;
    rect(c, -p.w / 2 - 6, bar - 3, p.w / 2 + 6, bar + 1, (X, Y, _lx, ly) => (ly >= bar ? P.umber[5]! : mt(lacq, ly < bar - 2 ? 0.85 : 0.55, X, Y, 0.12, 1)));
    // the silk: each row shifted by the travelling wave, more toward the free end and more in a
    // gust; shaded by the wave's slope (the folds facing the sun lit, the others in shade), the
    // far half of the cloth a little darker, a twill in it (Round 68: harmonized to Foxiang-Ge aged oxblood VERM_DAY!)
    rect(c, -p.w / 2 - 10, bar, p.w / 2 + 14 + 8 * g, bar + p.drop + 12, (X, Y, lx, ly) => {
      const t = (ly - bar) / p.drop;
      if (t < 0 || t > 1.1) return 0;
      const amp = (1.5 + t * 5.6) * g;
      const off = Math.sin(t * 5.2 - ph) * amp + t * t * 3.5 * (g - 0.8);
      const slope = Math.cos(t * 5 - ph) * Math.min(1.4, g);
      const u = (lx - off + p.w / 2) / p.w;
      if (u < 0 || u > 1) return 0;
      const shade = -slope * 0.16 - u * 0.14 + ((X + Y) % 3 === 0 ? -0.04 : 0);
      if (t > 1) {
        // the fringe: threads of uneven length
        const th = Math.floor(lx / 2);
        return (((lx % 2) + 2) % 2) < 1.2 && t - 1 < 0.04 + 0.06 * hash(th, 2, style + 5) ? mt(M.bronze, 0.85 + shade, X, Y, 0.14, 1) : 0;
      }
      if (u < 0.04 || u > 0.96) return P.umber[5]!;
      if (u < 0.10 || u > 0.90) return mt(M.bronze, face(0.94, SIDE) * 0.92 + shade, X, Y, 0.08, 1);
      const ex = (u - 0.5) * p.w, ey = (t - 0.32) * p.drop;
      if (style === 0) {
        const d = Math.hypot(ex, ey);
        if (d < p.w * 0.3 && d > p.w * 0.24) return mt(M.gold, 0.88 + shade, X, Y, 0.08, 1);
        if (d < p.w * 0.16 && Math.sin(Math.atan2(ey, ex) * 5) > -0.2) return mt(M.gold, 0.82 + shade, X, Y, 0.12, 1);
      } else if (style === 1) {
        // a dark stripe down the middle with a chain of gold lozenges on a thread (round 2, W1-2: a pattern,
        // no pseudo-script)
        if (Math.abs(u - 0.5) < 0.16) {
          const gy = ((t * 7) % 1 + 1) % 1, du = Math.abs(u - 0.5) * p.w, dv = Math.abs(gy - 0.5) * p.drop / 7;
          if (t > 0.12 && t < 0.86) {
            const loz = du / (0.1 * p.w) + dv / (0.36 * p.drop / 7);
            if (loz < 1) return mt(M.gold, (loz > 0.62 ? 0.7 : 0.92) + shade, X, Y, 0.08, 1);
            if (du < 0.6) return mt(M.gold, 0.72 + shade, X, Y, 0.08, 1);
          }
          return mt(lacq, 0.48 + shade, X, Y, 0.1, 1);
        }
      } else if (t < 0.18 && t > 0.1) {
        return mt(M.gold, 0.84 + shade, X, Y, 0.08, 1);
      }
      return mt(VERM_DAY, 0.84 + shade, X, Y, 0.08, 1);
    });
  },
});

// ---------------------------------------------------------------------------
// A cliff pine on the near plane (P5), growing out of the rock below the prow: a gnarled trunk
// leaning out, its crown of flat cloud pads topping just below the court's floor line (so it
// frames the bottom corners without ever covering her)
// ---------------------------------------------------------------------------
export interface NearPineP {
  /** Height of the crown's top above the anchor (px) and the lean (-1 left .. 1 right). */
  h: number;
  lean: number;
  seed?: number;
}

export const nearPine = definePainter<NearPineP>("court.nearpine", {
  bounds(p) {
    return [-p.h * 0.95, -p.h - 24, p.h * 0.95, 76];
  },
  paint(c, p) {
    const sd = p.seed ?? 1;
    const BARK: Ramp = [P.timber[2]!, P.timber[4]!, P.umber[2]!, P.umber[3]!, P.umber[4]!, P.umber[5]!];
    const NEEDLE_LIT: Ramp = [P.moss[1]!, P.moss[2]!, P.pine[0]!, P.pine[1]!];
    const NEEDLE_BODY: Ramp = [P.pine[1]!, P.pine[2]!, P.pine[3]!, P.pine[4]!, P.pine[5]!, P.ink[1]!];
    // (round 5: rebuilt flat green slab ellipses into a graceful gnarled cliff pine with twisted furrowed bark,
    // articulated boughs reaching every foliage crown, and organic multi-lobed tufted needle clusters with rim highlights)
    const trunkAt = (t: number): [number, number] => [
      p.lean * p.h * 0.42 * Math.sin(t * Math.PI * 0.72) + Math.sin(t * 6.2 + sd) * 14 * t + Math.cos(t * 3.1 + sd) * 5,
      -p.h * 0.8 * t,
    ];
    const strokeLimb = (x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, sag: number, kSeed: number): void => {
      const steps = Math.max(12, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 3));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const cx = x0 + (x1 - x0) * t + Math.sin(t * Math.PI * 2 + kSeed) * 2.5 * t;
        const cy = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag;
        const rad = r0 + (r1 - r0) * t;
        rect(c, cx - rad - 1, cy - rad - 1, cx + rad + 1, cy + rad + 1, (X, Y, lx, ly) => {
          const dx = (lx - cx) / Math.max(1, rad), dy = (ly - cy) / Math.max(1, rad);
          if (dx * dx + dy * dy > 1) return 0;
          const sunRim = dx * -0.75 + dy * -0.65;
          const plate = fbm(lx * 0.24, ly * 0.16, sd + kSeed, 2) > 0.62 ? -0.14 : 0;
          const fissure = Math.sin(ly * 0.45 + lx * 0.25 + fbm(lx * 0.1, ly * 0.1, sd + 3, 2) * 3) > 0.72 ? -0.16 : 0;
          return mt(BARK, 0.56 + sunRim * 0.36 + plate + fissure, X, Y, 0.1, 1);
        });
      }
    };
    // 0. Sculpted jagged mossy karst cliff-fissure rock pocket grounding the pine root collar (ZERO floating blunt sausage trunk tip!)
    const [rx0, ry0] = trunkAt(0);
    const ROCK_RAMP: Ramp = [P.karst[3]!, P.karst[4]!, P.karst[5]!, P.karst[6]!, P.karst[7]!, P.karst[8]!];
    const rockChunks: [number, number, number, number][] = [
      [rx0 - 38, ry0 - 6, 32, 26],
      [rx0 + 28, ry0 + 2, 34, 28],
      [rx0 - 6, ry0 + 20, 44, 30],
    ];
    for (const [ci, [cx, cy, rw, rh]] of rockChunks.entries()) {
      rect(c, cx - rw - 6, cy - rh - 6, cx + rw + 6, cy + rh + 6, (X, Y, lx, ly) => {
        const dx = (lx - cx) / rw, dy = (ly - cy) / rh;
        const wob = (fbm(lx * 0.14, ly * 0.14, sd + ci * 17, 2) - 0.5) * 0.48;
        const d = Math.hypot(dx, dy) + wob;
        if (d > 1) return 0;
        if (d > 0.88 && dy > 0) return P.karst[8]!;
        // lush dark-pine & moss cushions draped across the upper rock ledge rim
        if (dy < -0.35 && fbm(lx * 0.22, ly * 0.22, sd + ci * 13 + 7, 2) > 0.44) {
          return tn(P.pine, clamp(0.22 + (dy + 0.9) * 0.65, 0.12, 0.86), X, Y, 0.24);
        }
        const strata = Math.sin(ly * 0.34 + fbm(lx * 0.08, ly * 0.08, sd + 29, 2) * 2.2) > 0.68 ? 0.16 : 0;
        const sh = clamp(0.46 + dx * 0.24 + dy * 0.26 + strata, 0.16, 0.96);
        return tn(ROCK_RAMP, sh, X, Y, 0.26);
      });
    }
    // Deep shadowed cliff crevice directly around the root flare
    rect(c, rx0 - 24, ry0 - 12, rx0 + 24, ry0 + 24, (X, Y, lx, ly) => {
      const d = Math.hypot((lx - rx0) / 21, (ly - (ry0 + 5)) / 14);
      if (d > 1) return 0;
      return tn(P.ink, clamp(0.32 + d * 0.36, 0.20, 0.80), X, Y, 0.20);
    });
    // 4 gnarled surface roots flaring organically from the trunk base over & into the rocky cliff fissure!
    const rootTips: [number, number, number, number][] = [
      [rx0 - 38, ry0 + 18, 9.5, 1.8],
      [rx0 - 20, ry0 + 42, 10.5, 2.0],
      [rx0 + 16, ry0 + 46, 10.0, 2.0],
      [rx0 + 40, ry0 + 24, 9.0, 1.8],
    ];
    for (const [ri, [ex, ey, r0, r1]] of rootTips.entries()) {
      strokeLimb(rx0, ry0 - 4, ex, ey, r0, r1, 6, 110 + ri * 11);
    }
    // main gnarled trunk built in smooth segments with exposed elbow twists (flared collar at base -> smooth taper)
    const N = 22;
    for (let i = 0; i < N; i++) {
      const t0 = i / N, t1 = (i + 1) / N;
      const [ax, ay] = trunkAt(t0), [bx, by] = trunkAt(t1);
      const flare0 = t0 < 0.14 ? (1 - t0 / 0.14) * 4.5 : 0;
      const flare1 = t1 < 0.14 ? (1 - t1 / 0.14) * 4.5 : 0;
      strokeLimb(ax, ay, bx, by, 16 * (1 - t0 * 0.66) + flare0, 16 * (1 - t1 * 0.66) + flare1, 0, i + 1);
    }
    // Foreground moss & small cliff-lip rock tucking over the lowest root tips for seamless rock integration
    rect(c, rx0 - 34, ry0 + 20, rx0 + 36, ry0 + 54, (X, Y, lx, ly) => {
      const dx = (lx - rx0) / 34, dy = (ly - (ry0 + 36)) / 14;
      const d = Math.hypot(dx, dy) + (fbm(lx * 0.18, ly * 0.18, sd + 47, 2) - 0.5) * 0.45;
      if (d > 0.92 || dy < -0.45) return 0;
      if (dy < 0.05 && fbm(lx * 0.25, ly * 0.25, sd + 53, 2) > 0.42) return tn(P.pine, clamp(0.28 + dx * 0.22, 0.14, 0.84), X, Y, 0.24);
      return tn(ROCK_RAMP, clamp(0.56 + dx * 0.22 + dy * 0.20, 0.24, 0.94), X, Y, 0.26);
    });
    // layered needle cluster painter: scalloped multi-lobe fans with sunlit upper needle strokes and deep shadow bellies
    const paintCluster = (cx: number, cy: number, rw: number, rh: number, cSeed: number): void => {
      // 3 overlapping scalloped sub-lobes per bough crown so silhouette feels organic, never a flat ellipse
      const subLobes: [number, number, number, number][] = [
        [-rw * 0.42, rh * 0.1, rw * 0.56, rh * 0.78],
        [rw * 0.42, rh * 0.12, rw * 0.54, rh * 0.75],
        [0, -rh * 0.14, rw * 0.68, rh * 0.9],
      ];
      // dark under-clusters first, sunlit crown tufts on top
      for (const [ox, oy, lxR, lyR] of subLobes) {
        const px = cx + ox, py = cy + oy;
        rect(c, px - lxR - 6, py - lyR - 10, px + lxR + 6, py + lyR * 0.55 + 4, (X, Y, lx, ly) => {
          const du = (lx - px) / lxR;
          if (Math.abs(du) > 1.02) return 0;
          const dome = Math.sqrt(Math.max(0, 1 - du * du));
          // radiating tufted pine-needle fans along the crown silhouette
          const fan = Math.pow(0.5 + 0.5 * Math.cos((lx - px) * 0.42 + vnoise(lx * 0.08, 3, cSeed) * 3.8 + cSeed), 2.2);
          const jagged = (vnoise(lx * 0.55, ly * 0.15, cSeed + 7) - 0.5) * 4.5;
          const topY = py - dome * lyR - fan * 9 * dome + jagged;
          const botY = py + dome * lyR * 0.36 + 3 - fan * 2.5 + (vnoise(lx * 0.2, 9, cSeed) - 0.5) * 3;
          if (ly < topY || ly > botY) return 0;
          const depth = (ly - topY) / Math.max(1, botY - topY);
          const leftSun = clamp(0.5 - du * 0.45, 0, 1);
          // fine diagonal radiating pine-needle strokes
          const ang = Math.atan2(ly - (py + lyR * 0.2), lx - px);
          const needle = (((ang * 24 + fbm(lx * 0.16, ly * 0.16, cSeed + 11, 2) * 2.5) % 1) + 1) % 1;
          const tip = depth < 0.28 + leftSun * 0.12;
          if (tip && (fan > 0.32 || needle < 0.38)) {
            const hl = clamp(0.15 + depth * 1.4 - leftSun * 0.25 + (needle > 0.6 ? 0.18 : 0), 0, 1);
            return tn(NEEDLE_LIT, hl, X, Y, 0.25);
          }
          const belly = depth > 0.68 ? 0.25 : 0;
          const stroke = needle < 0.28 ? -0.1 : needle > 0.78 ? 0.12 : 0;
          const shade = clamp(0.18 + depth * 0.62 - leftSun * 0.18 + belly + stroke, 0, 1);
          return tn(NEEDLE_BODY, shade, X, Y, 0.28);
        });
      }
    };
    // primary sweeping boughs branching from the trunk, each carrying its own tufted foliage crown
    const branches: [number, number, number, number, number][] = [
      [0.44, -1, 56, 46, 22],
      [0.54, 1, 64, 52, 24],
      [0.64, -1, 52, 48, 22],
      [0.74, 1, 58, 50, 23],
      [0.86, -1, 40, 44, 21],
    ];
    for (const [bi, [t, dir, reach, rw, rh]] of branches.entries()) {
      const [bx, by] = trunkAt(t);
      const jitter = (hash(bi, 1, sd) - 0.5) * 18;
      const ex = bx + dir * (reach + jitter) + p.lean * 22;
      const ey = by - 10 - hash(bi, 2, sd) * 16;
      strokeLimb(bx, by, ex, ey + 6, 6.2 - t * 2.4, 2.2, 7, 30 + bi * 7);
      // secondary twig fork carrying a smaller companion tuft
      const fx = bx + (ex - bx) * 0.58, fy = by + (ey - by) * 0.58 - 6;
      strokeLimb(fx, fy + 4, fx + dir * 24, fy - 12, 3.0, 1.4, 3, 60 + bi * 5);
      paintCluster(ex, ey, rw + hash(bi, 3, sd) * 16, rh + hash(bi, 4, sd) * 6, sd * 13 + bi * 19 + 5);
      paintCluster(fx + dir * 24, fy - 14, rw * 0.66, rh * 0.72, sd * 17 + bi * 23 + 11);
    }
    // crowning apex tuft atop the trunk
    const [tx, ty] = trunkAt(1);
    strokeLimb(tx, ty + 8, tx + p.lean * 14, ty - 14, 4.8, 1.8, -3, 99);
    paintCluster(tx + p.lean * 14, ty - 18, 58, 28, sd * 31 + 7);
  },
});
