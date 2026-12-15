// The Hall of Works' back wall (near-back plane, P3): the far side of the great room, a
// two-storey colonnade of vermilion columns on carved stone bases, its bays alternating
// glowing lattice screens, moon gates into the deeper hall (P2 shows through them), archive
// shelves of scrolls and long brush banners; the back balcony along its middle (where the
// hall's crowd leans on the rail), lattice windows above it, the painted lintel and its gold
// bracket sets, and the dark roof structure going up out of the frame. Below the floor line:
// the polished timber floor receding toward us, the lit bays and columns doubled in it.
//
// Everything is lit by the hall's light (lights.ts): lantern pools warm the wall, the doors'
// daylight and the skylight shaft reach in from the play plane's side.

import { definePainter, type PaintCtx } from "../../painter.ts";
import { iceBar, iceRay } from "./bay.ts";
import { cloudRun } from "./roof.ts";
import { P } from "../../palette.ts";
import { HALL_LIGHT } from "./lights.ts";
import { upperWall } from "./upper.ts";
import { M, LitField, clamp, colBase, colLight, cyl, fbm, grain, hash, lathe, lum, mt, rect, tn, vnoise, type At } from "./kit.ts";

/** A bay of the back wall between two columns, in local plane px. */
export interface Bay {
  x0: number;
  x1: number;
  /** Lower storey: lattice screens, a moon gate, archive shelves or a banner. */
  low: "lattice" | "moon" | "archive" | "banner";
  /** Upper storey: lattice windows, an opening into the roof space, or a hanging scroll. */
  high: "window" | "open" | "scroll";
  seed: number;
}

export interface BackWallP {
  /** Width in plane px (the anchor is the west end, on the floor line). */
  w: number;
  /** Plane px per H (96 x the plane's rate). */
  u: number;
  /** Height above the floor line and depth below it, plane px. */
  top: number;
  below: number;
  bays: Bay[];
  /** Column centres (local plane px). */
  cols: number[];
  at?: At;
  /** Skip static 3F hanging silk banners so live swaying `hall.upperbanner` sprites own them with zero doubles (Round 37 P17). */
  noBanners?: boolean;
}

// heights in H above the floor (multiplied by p.u). The back balcony sits well clear of the
// Long Gallery's line in every framing (at the entrance shot's eye level the two would
// otherwise coincide on screen).
const PLINTH = 0.42;
const DOOR_TOP = 4.9;
const FRIEZE_TOP = 5.45;
const LOW_TOP = 8.1;
const BAL_FLOOR = 8.6;
const BAL_RAIL = 9.3;
const HIGH_TOP = 13.2;
const LINTEL = 14.2;

export const backwall = definePainter<BackWallP>("hall.backwall", {
  bounds(p) {
    return [0, -p.top, p.w, p.below];
  },
  paint(c, p) {
    const U = p.u;
    const lf = new LitField(HALL_LIGHT, p.at, 14, 0.78);
    const seed = c.seed;

    // 1. the wall itself: dark lacquer boarding, warm where a lantern reaches it
    rect(c, 0, -p.top, p.w, 0, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const board = Math.abs(((lx % 26) + 26) % 26 - 13) > 12.2 ? 0.12 : 0;
      const g = grain(lx, ly, seed) * 0.12;
      return mt(M.lacq, lum(l) * 0.85 - board + g, X, Y, 0.15, 1);
    });

    // 2. the lower storey's bays
    for (const b of p.bays) lowBay(c, p, b, lf);
    // 3. the plinth: a stone skirting with a lit top edge, worn and dusty
    rect(c, 0, -PLINTH * U, p.w, 0, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const top = ly < -PLINTH * U + 2 / c.d;
      const joint = ((lx % 64) + 64) % 64 < 1.2 / c.d;
      const w = fbm(lx * 0.08, ly * 0.2, seed + 3, 3);
      if (joint) return mt(M.stone, lum(l) * 0.4, X, Y, 0.45, 1);
      return mt(M.stone, lum(l, 0, top ? -0.8 : 0) * (top ? 1.25 : 0.8) + (w - 0.5) * 0.25, X, Y, 0.25, 1);
    });

    // 4. the back balcony: its fascia, floor edge and rail
    balcony(c, p, lf);
    // 5. the upper storey
    for (const b of p.bays) highBay(c, p, b, lf);
    // 6. the lintel, painted teal and gold, and the gold bracket sets on it
    lintel(c, p, lf);
    // 7. the upper storey over the lintel: bracket sets, the cornice, the lofts, the roof going up into the dark
    upperWall(c, p, lf);
    // 8. columns over everything
    for (const cx of p.cols) column(c, p, cx, lf);
    // 9. the polished floor receding toward us, the wall doubled in it
    floor(c, p, lf);
  },
});

// ---------------------------------------------------------------------------
// The lower storey
// ---------------------------------------------------------------------------
function lowBay(c: PaintCtx, p: BackWallP, b: Bay, lf: LitField): void {
  const U = p.u;
  const x0 = b.x0 + 0.42 * U, x1 = b.x1 - 0.42 * U;
  const y0 = -DOOR_TOP * U, y1 = -PLINTH * U;
  clerestory(c, p, b, lf);
  carvedBand(c, b.x0 + 0.3 * U, -FRIEZE_TOP * U, b.x1 - 0.3 * U, -DOOR_TOP * U, lf, b.seed + 11);
  if (b.low === "lattice") {
    // four tall screen doors, paper glowing with the corridor's light behind them
    const n = 4;
    const dw = (x1 - x0) / n;
    const pat = Math.floor(hash(b.seed, 1) * 3);
    for (let i = 0; i < n; i++) {
      const a = x0 + i * dw, z = a + dw;
      screenDoor(c, p, a, y0 + 0.25 * U, z, y1, pat, b.seed + i * 13, lf, 0.42 + 0.18 * Math.sin(i * 1.7 + b.seed));
    }
    // a transom over the doors: a carved band
    carvedBand(c, x0, y0, x1, y0 + 0.25 * U, lf, b.seed);
  } else if (b.low === "moon") {
    // a round moon gate cut through a panelled wall; the deeper hall shows through it
    const cx = (b.x0 + b.x1) / 2, r = Math.min((x1 - x0) * 0.46, 2.0 * U);
    const cy = y1 - r - 0.05 * U;
    // the panelled wall around the gate
    rect(c, x0, y0, x1, y1, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const d = Math.hypot(lx - cx, ly - cy);
      if (d < r + 0.32 * U) return 0;
      const pu = ((lx - x0) % (0.9 * U) + 0.9 * U) % (0.9 * U), pv = ((ly - y0) % (1.1 * U) + 1.1 * U) % (1.1 * U);
      const frame = pu < 0.08 * U || pv < 0.08 * U;
      return mt(M.lacq, lum(l) * (frame ? 0.65 : 0.9) + grain(lx, ly, b.seed) * 0.1, X, Y, 0.1, 1);
    });
    // the carved surround: a gold ring of cloud scrolls, lit on the side toward the light
    rect(c, cx - r - 0.35 * U, cy - r - 0.35 * U, cx + r + 0.35 * U, Math.min(y1, cy + r + 0.35 * U), (X, Y, lx, ly) => {
      const dx = lx - cx, dy = ly - cy;
      const d = Math.hypot(dx, dy);
      if (d < r || d > r + 0.32 * U) return 0;
      const l = lf.get(lx, ly);
      const k = (d - r) / (0.32 * U);
      const ang = Math.atan2(dy, dx);
      const scroll = Math.sin(ang * 22 + k * 5.5) > 0.35 ? 0.25 : 0;
      const nx = (dx / d) * (k < 0.5 ? -1 : 1) * 0.7, ny = (dy / d) * (k < 0.5 ? -1 : 1) * 0.7;
      if (k < 0.12 || k > 0.88) return mt(M.lacq, lum(l) * 0.5, X, Y, 0.3, 1);
      return mt(M.gold, lum(l, nx, ny) * 0.95 - scroll, X, Y, 0.15, 1);
    });
    // the threshold step inside the gate
    rect(c, cx - r * 0.75, y1 - 0.14 * U, cx + r * 0.75, y1, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      return mt(M.stone, lum(l) * (ly < y1 - 0.12 * U ? 1.2 : 0.75), X, Y, 0.2, 1);
    });
    // the opening itself is left empty: the deeper hall (P2) shows through
    rect(c, cx - r, cy - r, cx + r, y1 - 0.14 * U, (X, _Y, lx, ly) => {
      if (Math.hypot(lx - cx, ly - cy) < r - 0.5 / c.d) c.buf.clear(X, _Y);
      return 0;
    });
  } else if (b.low === "archive") {
    // Round 86 (W-HUNT-86-03): Richly varied Song rosewood archive cabinet — upright leaning woodblock codices,
    // horizontal stitched ledger stacks, varied-size silk-tied scroll tubes (ZERO robotic 'ooo' grid!), brass-clasp
    // lacquer document chests, celadon brush jars, and quiet shadowed cubby alcoves!
    rect(c, x0, y0, x1, y1, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const cw = 0.72 * U, ch = 0.68 * U;
      const ci = Math.floor((lx - x0) / cw), cj = Math.floor((ly - y0) / ch);
      const u = (lx - x0) - ci * cw, v = (ly - y0) - cj * ch;
      const shelfH = 0.12 * U, stileW = 0.095 * U;
      const shelf = v > ch - shelfH, side = u < stileW;
      const gr = grain(lx, ly, 81 + ci, false) * 0.08;
      if (shelf) {
        const topLip = v < ch - shelfH + 0.035 * U;
        const botRim = v > ch - 0.025 * U;
        return mt(M.wood, lum(l, 0, topLip ? -0.7 : botRim ? 0.5 : -0.15) * (topLip ? 0.94 : botRim ? 0.40 : 0.70) + gr, X, Y, 0.22, 1);
      }
      if (side) {
        const edgeHi = u < 0.032 * U;
        return mt(M.wood, lum(l, edgeHi ? -0.5 : 0.5, 0) * (edgeHi ? 0.74 : 0.42) + gr, X, Y, 0.26, 1);
      }
      const topCast = v < 0.11 * U ? 0.44 + (v / (0.11 * U)) * 0.56 : 1;
      const leftCast = u < stileW + 0.07 * U ? 0.64 + ((u - stileW) / (0.07 * U)) * 0.36 : 1;
      const ao = topCast * leftCast;
      const what = hash(ci * 3 + cj * 7, cj * 5 + ci, 77 + Math.floor(b.seed));
      const inner = clamp(0.86 - Math.abs(v / (ch - shelfH) - 0.56) * 0.62, 0.36, 1) * ao;
      const uIn = u - stileW;
      const spanW = cw - stileW;
      const vBot = (ch - shelfH) - v;
      if (uIn < 0.03 * U || uIn > spanW - 0.03 * U || vBot < 0) {
        return mt(M.lacq, lum(l) * 0.12 * ao, X, Y, 0.5, 1);
      }
      if (what < 0.34) {
        // Upright thread-bound Song codex volumes of varied heights, colors & gilt spine labels (with 1 leaning end book!)
        const bw = 0.095 * U;
        const bi = Math.floor(uIn / bw);
        const bu = uIn - bi * bw;
        const nBooks = 3 + Math.floor(hash(ci, cj, 103) * 3);
        if (bi >= nBooks) return mt(M.lacq, lum(l) * 0.13 * ao, X, Y, 0.48, 1);
        const bh = (0.32 + 0.16 * hash(bi, ci * 13 + cj, 107)) * U;
        if (vBot > bh) return mt(M.lacq, lum(l) * 0.14 * ao, X, Y, 0.48, 1);
        if (bu < 1.1 / c.d || vBot > bh - 1.2 / c.d) return mt(M.lacq, lum(l) * 0.18 * ao, X, Y, 0.45, 1);
        const colPick = hash(bi * 11, ci + cj * 17, 113);
        const spineLabel = vBot > bh * 0.62 && vBot < bh * 0.84 && bu > bw * 0.25 && bu < bw * 0.75;
        if (spineLabel) return mt(M.paper, lum(l) * 0.72 * inner, X, Y, 0.3, 1);
        const bMat = colPick < 0.35 ? M.verm : colPick < 0.68 ? M.wood : M.lacq;
        return mt(bMat, lum(l, (bu / bw - 0.5) * 0.7, 0) * (colPick < 0.35 ? 0.72 : 0.82) * inner + 0.05, X, Y, 0.28, 1);
      }
      if (what < 0.62) {
        // Horizontal stacked folio bundles + ivory tie bands (varied stack count & horizontal stagger!)
        const nF = 2 + Math.floor(hash(ci, cj, 127) * 3);
        const fh = 0.105 * U;
        const fi = Math.floor(vBot / fh);
        if (fi >= nF) return mt(M.lacq, lum(l) * 0.13 * ao, X, Y, 0.48, 1);
        const padL = (0.04 + 0.06 * hash(fi, ci, 131)) * U;
        const padR = (0.04 + 0.08 * hash(fi, cj, 137)) * U;
        if (uIn < padL || uIn > spanW - padR) return mt(M.lacq, lum(l) * 0.13 * ao, X, Y, 0.48, 1);
        const fv = vBot - fi * fh;
        if (fv < 1.2 / c.d) return mt(M.lacq, lum(l) * 0.16 * ao, X, Y, 0.45, 1);
        const ribbon = Math.abs(uIn - spanW * 0.5) < 0.032 * U;
        if (ribbon) return mt(fi % 2 === 0 ? M.gold : M.verm, lum(l) * 0.88 * inner, X, Y, 0.2, 1);
        const fMat = fi % 3 === 0 ? M.paper : fi % 3 === 1 ? M.wood : M.verm;
        return mt(fMat, lum(l, 0, fv > fh * 0.7 ? -0.5 : 0.2) * (fMat === M.paper ? 0.64 : 0.74) * inner + 0.05, X, Y, 0.32, 1);
      }
      if (what < 0.86) {
        // Lacquered imperial ledger box with beveled lid & warm brass clasp (optional small celadon jar on top!)
        const bh = 0.25 * U;
        if (vBot <= bh && uIn >= 0.05 * U && uIn <= spanW - 0.05 * U) {
          if (vBot < 1.2 / c.d) return mt(M.lacq, lum(l) * 0.14, X, Y, 0.55, 1);
          const cxBox = spanW * 0.5;
          if (Math.abs(uIn - cxBox) < 0.055 * U && Math.abs(vBot - bh * 0.56) < 0.045 * U) {
            return mt(M.gold, lum(l) * 1.02 * ao, X, Y, 0.1, 1);
          }
          const lidSeam = Math.abs(vBot - bh * 0.72) < 1.1 / c.d;
          const lidHi = vBot > bh * 0.84 ? 0.14 : 0;
          const mat = hash(ci, cj, 149) < 0.45 ? M.verm : M.lacq;
          return mt(mat, lum(l, 0, lidHi ? -0.5 : 0) * (lidSeam ? 0.36 : 0.80) * inner + lidHi + 0.04, X, Y, 0.3, 1);
        }
        // Optional small celadon vase/brush pot resting asymmetrically on top of the box
        if (hash(ci, cj, 151) > 0.45 && vBot > bh && vBot < bh + 0.19 * U) {
          const jx = uIn - spanW * (0.35 + 0.3 * hash(ci, cj, 157));
          const jv = (vBot - bh) / (0.19 * U);
          const jr = (0.065 + 0.035 * Math.sin(jv * Math.PI)) * U;
          if (Math.abs(jx) < jr) {
            return mt(M.stone, lum(l, jx / jr * 0.6, -0.2) * 0.78 * inner + 0.08, X, Y, 0.24, 1);
          }
        }
        return mt(M.lacq, lum(l) * 0.12 * ao, X, Y, 0.5, 1);
      }
      // Varied asymmetrical rolled silk scrolls (1-2 larger horizontal scroll cases, never tiny 'ooo' grid!)
      const sH = 0.11 * U;
      const sRow = Math.floor(vBot / sH);
      if (sRow <= 1 && uIn > 0.08 * U && uIn < spanW - 0.12 * U) {
        const sv = (vBot - sRow * sH) / sH;
        const endCap = uIn < 0.13 * U || uIn > spanW - 0.17 * U;
        if (endCap) return mt(M.gold, lum(l, 0, (sv - 0.5) * 0.8) * 0.82 * inner, X, Y, 0.22, 1);
        const shade = lum(l, 0, (sv - 0.5) * 1.1) * inner;
        return mt(sRow === 0 ? M.paper : M.wood, shade * 0.66 + 0.06, X, Y, 0.34, 1);
      }
      return mt(M.lacq, lum(l) * 0.11 * ao, X, Y, 0.5, 1);
    });
    // solid shaded rolling rosewood library ladder with brass rail pins
    const lx0 = x0 + (x1 - x0) * (0.25 + 0.5 * hash(b.seed, 4));
    for (const s of [0, 0.44 * U]) {
      rect(c, lx0 + s, y0 + 0.28 * U, lx0 + s + 0.085 * U, y1, (X, Y, lx, ly) => {
        const edge = (lx - (lx0 + s)) / (0.085 * U);
        const rim = edge < 0.25 ? 0.14 : edge > 0.78 ? -0.22 : 0;
        return mt(M.wood, lum(lf.get(lx, ly), -0.5, 0) * 0.84 + rim, X, Y, 0.14, 1);
      });
    }
    for (let ly = y0 + 0.58 * U; ly < y1 - 0.2 * U; ly += 0.44 * U) {
      rect(c, lx0, ly, lx0 + 0.525 * U, ly + 0.06 * U, (X, Y, lx, ly2) => {
        const tR = (ly2 - ly) / (0.06 * U);
        return mt(M.wood, lum(lf.get(lx, ly2), 0, tR < 0.4 ? -0.7 : 0.3) * (tR < 0.4 ? 0.92 : 0.54), X, Y, 0.14, 1);
      });
    }
  } else {
    // a long brush banner on dark panelling
    const cx = (b.x0 + b.x1) / 2, bw = 0.95 * U;
    const by0 = y0 + 0.35 * U, by1 = y1 - 0.55 * U;
    banner(c, cx - bw / 2, by0, cx + bw / 2, by1, lf, b.seed);
    // two small shelves with a censer and a vase either side
    for (const s of [-1, 1]) {
      const sx = cx + s * (bw / 2 + 0.75 * U);
      rect(c, sx - 0.4 * U, y1 - 1.3 * U, sx + 0.4 * U, y1 - 1.22 * U, (X, Y, lx, ly) => mt(M.wood, lum(lf.get(lx, ly), 0, -0.8), X, Y, 0.1, 1));
      lathe(c, sx, y1 - 1.75 * U, y1 - 1.3 * U, (ly) => {
        const t = (ly - (y1 - 1.75 * U)) / (0.45 * U);
        return (s < 0 ? 0.12 + 0.12 * Math.sin(t * Math.PI) : 0.07 + 0.11 * Math.sin(Math.min(1, t * 1.2) * Math.PI * 0.9)) * U;
      }, (X, Y, uu, lx, ly) => mt(s < 0 ? M.bronze : M.paper, lum(lf.get(lx, ly), uu * 0.8, 0), X, Y, 0.15, 1));
    }
  }
}

/** Paper lit from behind for the shoji/ice-ray screens (Round 80 W-HUNT-80-06): serene warm cream-parchment to deep umber, zero jarring neon-orange ember blobs. */
const PAPER_LIT = [P.paper[2]!, P.paper[3]!, P.paper[4]!, P.timber[2]!, P.timber[3]!, P.umber[0]!, P.umber[1]!, P.umber[2]!];

/** One screen door: a frame, a lattice over glowing paper, a kick panel below. */
function screenDoor(c: PaintCtx, p: BackWallP, x0: number, y0: number, x1: number, y1: number, pat: number, seed: number, lf: LitField, glowK: number): void {
  const U = p.u;
  const fr = 0.075 * U;
  const kick = y1 - 0.85 * U;
  rect(c, x0, y0, x1, y1, (X, Y, lx, ly) => {
    const l = lf.get(lx, ly);
    const edge = lx < x0 + fr || lx > x1 - fr || ly < y0 + fr || Math.abs(ly - kick) < fr * 0.6;
    if (edge) return mt(M.wood, lum(l, lx < x0 + fr ? -0.5 : lx > x1 - fr ? 0.5 : 0, ly < y0 + fr ? -0.6 : 0) * 0.85, X, Y, 0.25, 1);
    if (ly > kick) {
      // the kick panel: lacquer with a gold-line inset
      const inset = Math.min(lx - x0 - fr, x1 - fr - lx, ly - kick - fr, y1 - ly) ;
      if (inset > 0.1 * U && inset < 0.13 * U) return mt(M.gold, lum(l) * 0.8, X, Y, 0.3, 1);
      return mt(M.lacq, lum(l) * 0.75, X, Y, 0.1, 1);
    }
    const u = (lx - x0 - fr) / (x1 - x0 - 2 * fr), v = (ly - y0 - fr) / (kick - y0 - fr);
    const pu = (lx - x0 - fr), pv = (ly - y0 - fr);
    const bar = lattice(pat, pu, pv, U, seed, (x1 - x0 - 2 * fr), (kick - y0 - fr));
    if (bar) {
      // crisp dark timber mullions against the warm parchment; lit top arris, deep body and lower shadow edge
      return bar === 1 ? mt(M.wood, 0.42 + lum(l) * 0.36, X, Y, 0.45, 1, 0) : mt(M.wood, lum(l) * (bar === 3 ? 0.1 : 0.28), X, Y, 0.52, 1);
    }
    // Round 80 (W-HUNT-80-06): calm warm-amber backlit washi paper with subtle slender bamboo reed shadows
    // (kills the giant flat-orange egg & cartoon corridor blob silhouettes behind Hall 1F Crane Desk!).
    const bloom = Math.exp(-(((u - 0.5) / 0.62) ** 2 + ((v - 0.54) / 0.66) ** 2));
    let g = glowK * (0.28 + 0.54 * bloom) - (vnoise(lx * 0.05, ly * 0.05, seed) > 0.82 ? 0.08 : 0);
    // Subtle vertical bamboo stalk silhouettes behind translucent paper
    const stalk1 = Math.abs(u - (0.24 + 0.14 * hash(seed, 11, 97)) - (1 - v) * 0.06) < 0.024;
    const stalk2 = Math.abs(u - (0.68 + 0.12 * hash(seed, 12, 97)) + (1 - v) * 0.05) < 0.020;
    if (stalk1 || stalk2) g -= 0.16;
    return tn(PAPER_LIT, clamp(1.02 - g * 0.92, 0.12, 1), X, Y, 0.25);
  });
}

/** Lattice patterns: 0 a stepped fret, 1 ice-ray, 2 a diamond grid. 0 off a bar; on one, 1 its lit top edge, 2 its
 *  body, 3 its dark lower edge (only the ice-ray shades its bars; the others are all body). */
function lattice(pat: number, x: number, y: number, U: number, seed: number, w: number, h: number): number {
  const bw = 0.036 * U;
  if (pat === 0) {
    const s = 0.28 * U;
    const gx = ((x % s) + s) % s, gy = ((y % s) + s) % s;
    const cx = Math.floor(x / s), cy = Math.floor(y / s);
    if (gx < bw || gy < bw) return 2;
    // a little stepped inner square in alternate cells
    if ((cx + cy) % 2 === 0) {
      const ix = Math.abs(gx - s / 2), iy = Math.abs(gy - s / 2);
      return Math.abs(Math.max(ix, iy) - s * 0.24) < bw * 0.52 ? 2 : 0;
    }
    return 0;
  }
  if (pat === 1) {
    // (round 5: crisp, spacious traditional timber mullions at 1x — wider bars + generous pane area so zero crazed-glass splinters)
    const hw = Math.max(1.65, bw * 0.72);
    const bd = Math.max(3, hw * 1.9);
    if (x < bd || y < bd || x > w - bd || y > h - bd) return 2;
    const segs = iceRay(Math.max(12, w - 2 * bd), Math.max(12, h - 2 * bd), seed, Math.max(460, 0.14 * U * U));
    return iceBar(segs, x - bd, y - bd, hw);
  }
  const s = 0.32 * U;
  const a = ((x + y) % s + s) % s, b2 = ((x - y) % s + s) % s;
  return a < bw * 0.9 || b2 < bw * 0.9 ? 2 : 0;
}

/** A carved band (transoms, friezes): gold scrolls on lacquer. */
function carvedBand(c: PaintCtx, x0: number, y0: number, x1: number, y1: number, lf: LitField, seed: number): void {
  rect(c, x0, y0, x1, y1, (X, Y, lx, ly) => {
    const l = lf.get(lx, ly);
    const v = (ly - y0) / Math.max(1, y1 - y0);
    if (v < 0.12 || v > 0.88) return mt(M.wood, lum(l, 0, v < 0.12 ? -0.7 : 0.7) * 0.8, X, Y, 0.2, 1);
    const s = Math.sin(lx * 0.21 + Math.sin(lx * 0.05 + seed) * 2) * Math.cos((v - 0.5) * 5);
    return s > 0.35 ? mt(M.gold, lum(l, 0, (0.5 - v) * 0.8) * 0.9, X, Y, 0.15, 1) : mt(M.lacq, lum(l) * 0.5, X, Y, 0.2, 1);
  });
}

/** A long hanging scroll: a rod, a silk mount, an ink painting of bamboo (no lettering), a red seal, tassels. */
function banner(c: PaintCtx, x0: number, y0: number, x1: number, y1: number, lf: LitField, seed: number): void {
  const w = x1 - x0;
  // the rod and its knobs
  rect(c, x0 - w * 0.12, y0 - w * 0.08, x1 + w * 0.12, y0, (X, Y, lx, ly) => mt(M.wood, lum(lf.get(lx, ly), 0, -0.6), X, Y, 0.15, 1));
  // (hall loop round 2: the "big characters" were T-and-cross strokes, fake writing) the painting: two or three
  // bamboo stalks rising from the foot, ink darkest on the near one, each jointed at its nodes, with sprays of
  // narrow leaves hanging off them; a red seal low in a corner
  const stalks: [number, number, number][] = [];
  const n = 2 + (hash(seed, 31) < 0.5 ? 1 : 0);
  for (let k = 0; k < n; k++) stalks.push([0.28 + 0.44 * (k / Math.max(1, n - 1)) + (hash(seed, 33 + k) - 0.5) * 0.08, 0.15 + 0.35 * hash(seed, 37 + k), k === 0 ? 0.08 : 0.32 + 0.2 * k]);
  rect(c, x0, y0, x1, y1, (X, Y, lx, ly) => {
    const l = lf.get(lx, ly);
    const u = (lx - x0) / w, v = (ly - y0) / (y1 - y0);
    if (u < 0.1 || u > 0.9 || v < 0.06 || v > 0.94) return mt(M.verm, lum(l) * 0.7, X, Y, 0.35, 1);
    const pu = (u - 0.1) / 0.8, pv = (v - 0.06) / 0.88; // on the paper, 0..1
    for (const [sx, top, ink] of stalks) {
      if (pv < top) continue;
      const lean = (pv - 1) * (sx - 0.5) * 0.18;
      const x = sx + lean;
      const sw = 0.045 + (1 - pv) * 0.012;
      const node = Math.abs(((pv - top) * 9) % 1 - 0.5) > 0.46;
      if (Math.abs(pu - x) < sw && !(node && Math.abs(pu - x) < sw * 0.45)) return tn(M.ink, clamp(ink + (node ? -0.1 : 0) + (pu < x ? 0.1 : 0), 0, 1), X, Y, 0.3);
      // leaves: narrow blades drooping off the upper nodes, two or three to a spray
      for (let j = 0; j < 3; j++) {
        const ny = top + 0.08 + j * 0.13 + hash(seed, 41 + j) * 0.04;
        if (pv < ny - 0.02 || pv > ny + 0.2) continue;
        const dir = (j + Math.round(sx * 7)) % 2 === 0 ? 1 : -1;
        for (let b = 0; b < 3; b++) {
          const ang = 0.35 + b * 0.32;
          const t = (pv - ny) / Math.sin(ang) / 0.2;
          if (t < 0 || t > 1) continue;
          const bx = x + dir * t * 0.2 * Math.cos(ang) * 2.2;
          const bw = 0.03 * Math.sin(t * Math.PI);
          if (Math.abs(pu - bx) < bw) return tn(M.ink, clamp(ink + 0.12 + t * 0.2, 0, 1), X, Y, 0.3);
        }
      }
    }
    if (pv > 0.86 && pv < 0.93 && Math.abs(pu - 0.8) < 0.07) return mt(M.verm, lum(l) * 0.9, X, Y, 0.3, 1);
    return mt(M.paper, lum(l) * 0.95 - v * 0.08, X, Y, 0.15, 1);
  });
  // tassels from the bottom corners
  for (const tx of [x0 + w * 0.1, x1 - w * 0.1]) {
    rect(c, tx - 1, y1, tx + 1, y1 + w * 0.5, (X, Y, lx, ly) => mt(M.verm, lum(lf.get(lx, ly)) * 0.8, X, Y, 0.3, 1));
  }
}

/** The clerestory over the lower storey: glowing windows, dark carved panels or an opening. */
function clerestory(c: PaintCtx, p: BackWallP, b: Bay, lf: LitField): void {
  const U = p.u;
  const x0 = b.x0 + 0.45 * U, x1 = b.x1 - 0.45 * U;
  const y0 = -LOW_TOP * U + 0.25 * U, y1 = -FRIEZE_TOP * U - 0.2 * U;
  const kind = Math.floor(hash(b.seed, 21) * 3);
  if (kind === 0) {
    const n = 5;
    const dw = (x1 - x0) / n;
    for (let i = 0; i < n; i++) screenDoor(c, p, x0 + i * dw, y0, x0 + (i + 1) * dw, y1 + 0.85 * U, 2, b.seed + 70 + i, lf, 0.3);
  } else if (kind === 1) {
    // dark lacquer panels carved with a gold cloud-and-crane relief
    rect(c, x0, y0, x1, y1, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const u = (lx - x0) / (x1 - x0), v = (ly - y0) / (y1 - y0);
      const pn = Math.floor(u * 3), pu = u * 3 - pn;
      if (pu < 0.04 || pu > 0.96 || v < 0.05 || v > 0.95) return mt(M.wood, lum(l) * 0.6, X, Y, 0.3, 1);
      // carved cloud scrolls: thin interlocking curls, gold leaf in the grooves
      const gx = lx * 0.32, gy = ly * 0.32;
      const f = Math.sin(gx + Math.sin(gy * 0.8 + pn) * 2.2) * Math.sin(gy + Math.sin(gx * 0.7) * 1.8);
      if (Math.abs(f) < 0.08) return mt(M.gold, lum(l, 0, -0.3) * 0.5, X, Y, 0.4, 1);
      return mt(M.lacq, lum(l) * 0.55 + (f > 0 ? 0.05 : -0.03), X, Y, 0.2, 1);
    });
  } else {
    // a pierced opening (the deeper hall's upper air shows through), a carved frame round it
    rect(c, x0, y0, x1, y1, (X, Y, lx, ly) => {
      const u = (lx - x0) / (x1 - x0), v = (ly - y0) / (y1 - y0);
      const l = lf.get(lx, ly);
      if (u < 0.05 || u > 0.95 || v < 0.08 || v > 0.92) return mt(M.gold, lum(l, u < 0.5 ? -0.5 : 0.5, v < 0.5 ? -0.5 : 0.5) * 0.7, X, Y, 0.25, 1);
      const s2 = 0.55 * U;
      const a = (((lx - x0) % s2) + s2) % s2;
      if (a < 0.05 * U) return mt(M.wood, lum(l) * 0.5, X, Y, 0.3, 1);
      c.buf.clear(X, Y);
      return 0;
    });
  }
}

// ---------------------------------------------------------------------------
// The back balcony and the upper storey
// ---------------------------------------------------------------------------
function balcony(c: PaintCtx, p: BackWallP, lf: LitField): void {
  const U = p.u;
  const fy0 = -BAL_FLOOR * U, fy1 = -LOW_TOP * U - 0.12 * U;
  // the fascia beam: lacquer, gold medallions at intervals, a lit lip
  rect(c, 0, fy0, p.w, fy1 + 0.12 * U, (X, Y, lx, ly) => {
    const l = lf.get(lx, ly);
    const v = (ly - fy0) / (fy1 + 0.12 * U - fy0);
    if (v < 0.14) return mt(M.wood, lum(l, 0, -0.9) * 1.05, X, Y, 0.1, 1);
    const m = ((lx % (1.4 * U)) + 1.4 * U) % (1.4 * U) - 0.7 * U;
    const d = Math.hypot(m * 0.8, (v - 0.55) * (fy1 - fy0));
    if (d < 0.17 * U) return mt(M.gold, lum(l, m / (0.2 * U), 0) * 0.95 - (d > 0.12 * U ? 0.2 : 0), X, Y, 0.1, 1);
    return mt(M.lacq, lum(l) * 0.7 - (v > 0.85 ? 0.2 : 0), X, Y, 0.1, 1);
  });
  // Round 86 (W-HUNT-86-03): Warm antique dark-rosewood & burnished-lacquer Song balustrade rail
  // (replaces harsh flat 1px crimson M.verm mullions showing through 2F gallery arches in 04d-04f!)
  const ry0 = -BAL_RAIL * U;
  const post = 1.05 * U;
  rect(c, 0, ry0, p.w, fy0, (X, Y, lx, ly) => {
    const l = lf.get(lx, ly);
    const v = (ly - ry0) / (fy0 - ry0);
    const k = ((lx % post) + post) % post;
    if (k < 0.11 * U) return mt(M.wood, lum(l, k < 0.055 * U ? -0.5 : 0.5, 0) * 0.78, X, Y, 0.24, 1);
    if (v < 0.14) return mt(M.wood, lum(l, 0, -0.7) * 0.84, X, Y, 0.22, 1);
    if (v > 0.32 && v < 0.42) return mt(M.lacq, lum(l) * 0.72, X, Y, 0.28, 1);
    if (v > 0.86) return mt(M.lacq, lum(l) * 0.62, X, Y, 0.32, 1);
    if (v > 0.42 && v < 0.86) {
      const s = 0.22 * U;
      const a = (((lx + ly) % s) + s) % s, b = (((lx - ly) % s) + s) % s;
      if (a < 0.036 * U || b < 0.036 * U) return mt(M.wood, lum(l) * 0.56, X, Y, 0.38, 1);
    }
    return 0;
  });
}

function highBay(c: PaintCtx, p: BackWallP, b: Bay, lf: LitField): void {
  const U = p.u;
  const x0 = b.x0 + 0.5 * U, x1 = b.x1 - 0.5 * U;
  const y0 = -HIGH_TOP * U, y1 = -BAL_RAIL * U - 0.2 * U;
  if (b.high === "window") {
    const n = 3;
    const dw = (x1 - x0) / n;
    const pat = (Math.floor(hash(b.seed, 9) * 3) + 1) % 3;
    for (let i = 0; i < n; i++) screenDoor(c, p, x0 + i * dw, y0 + 0.8 * U, x0 + (i + 1) * dw, y1 + 0.4 * U, pat, b.seed + 50 + i, lf, 0.4);
    carvedBand(c, x0, y0 + 0.4 * U, x1, y0 + 0.8 * U, lf, b.seed + 2);
  } else if (b.high === "open") {
    // an opening into the roof space over the deeper hall (P2 shows through), a carved arch head
    const ax0 = x0 + 0.2 * U, ax1 = x1 - 0.2 * U;
    const top = y0 + 0.9 * U;
    rect(c, ax0, top - 0.5 * U, ax1, y1 + 0.3 * U, (X, Y, lx, ly) => {
      const u = (lx - ax0) / (ax1 - ax0);
      const arch = top - 0.5 * U * Math.sin(u * Math.PI);
      if (ly < arch) return 0;
      const l = lf.get(lx, ly);
      if (ly < arch + 0.16 * U || u < 0.03 || u > 0.97) return mt(M.gold, lum(l, (u - 0.5) * 1.2, -0.5) * 0.8, X, Y, 0.2, 1);
      c.buf.clear(X, Y);
      return 0;
    });
  } else {
    // Round 85 (W-HUNT-85-04): Layered Song Shanshui misty silk ink-wash scroll (replaces jagged 2-tone maroon triangles!)
    const cx = (x0 + x1) / 2, sw = 1.48 * U;
    const sy0 = y0 + 0.48 * U, sy1 = y1 + 0.22 * U;
    rect(c, cx - sw / 2 - 0.14 * U, sy0 - 0.1 * U, cx + sw / 2 + 0.14 * U, sy0, (X, Y, lx, ly) => mt(M.wood, lum(lf.get(lx, ly), 0, -0.6) * 0.9, X, Y, 0.15, 1));
    rect(c, cx - sw / 2 - 0.14 * U, sy1, cx + sw / 2 + 0.14 * U, sy1 + 0.09 * U, (X, Y, lx, ly) => mt(M.wood, lum(lf.get(lx, ly), 0, 0.4) * 0.72, X, Y, 0.2, 1));
    rect(c, cx - sw / 2, sy0, cx + sw / 2, sy1, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const u = (lx - cx + sw / 2) / sw, v = (ly - sy0) / (sy1 - sy0);
      // Brocade silk border + fine gold inner mount line
      if (u < 0.07 || u > 0.93 || v < 0.09 || v > 0.93) return mt(M.lacq, lum(l) * 0.72 + 0.06, X, Y, 0.08, 0.85);
      if (u < 0.09 || u > 0.91 || v < 0.11 || v > 0.91) return mt(M.gold, lum(l) * 0.65, X, Y, 0.15, 1);
      // Small vermilion scholar's chop seal in the upper-right sky
      if (u > 0.77 && u < 0.85 && v > 0.17 && v < 0.25) return mt(M.verm, lum(l) * 0.82, X, Y, 0.15, 1);
      const su = (u - 0.09) / 0.82;
      // 3 smooth receding Shanshui peaks dissolving downward into luminous silk mist bands
      const farPeak = 0.44 - 0.15 * Math.sin(su * Math.PI) - 0.09 * fbm(su * 2.4, 0.6, b.seed + 5, 2);
      const midPeak = 0.61 - 0.14 * Math.sin((su + 0.22) * Math.PI * 1.15) - 0.10 * fbm(su * 2.8, 1.4, b.seed, 2);
      const nearCrag = 0.80 - 0.10 * Math.cos(su * Math.PI * 1.4) - 0.07 * fbm(su * 3.4, 2.3, b.seed + 11, 2);
      const silkTex = (vnoise(lx * 0.18, ly * 0.18, 97) - 0.5) * 0.04;
      if (v > nearCrag) {
        const d = clamp((v - nearCrag) / 0.14, 0, 1);
        return mt(M.paper, lum(l) * (0.36 + 0.16 * d) + silkTex, X, Y, 0.28, 1);
      }
      if (v > midPeak) {
        const mistFade = clamp((v - midPeak) / 0.22, 0, 1);
        return mt(M.paper, lum(l) * (0.50 + 0.34 * mistFade) + silkTex, X, Y, 0.2, 1);
      }
      if (v > farPeak) {
        const mistFade = clamp((v - farPeak) / 0.18, 0, 1);
        return mt(M.paper, lum(l) * (0.68 + 0.24 * mistFade) + silkTex, X, Y, 0.14, 1);
      }
      return mt(M.paper, lum(l) * (0.94 - v * 0.08) + silkTex, X, Y, 0.08, 1);
    });
  }
}

// ---------------------------------------------------------------------------
// The lintel, its bracket sets, the roof
// ---------------------------------------------------------------------------
function lintel(c: PaintCtx, p: BackWallP, lf: LitField): void {
  const U = p.u;
  const y0 = -LINTEL * U, y1 = -HIGH_TOP * U;
  rect(c, 0, y0, p.w, y1, (X, Y, lx, ly) => {
    const l = lf.get(lx, ly);
    const v = (ly - y0) / (y1 - y0);
    if (v < 0.1 || v > 0.9) return mt(M.gold, lum(l, 0, v < 0.1 ? -0.8 : 0.8) * 0.7, X, Y, 0.2, 1);
    // caihua: teal panels with gold cartouches, red ends near the columns
    const k = ((lx % (4.25 * U)) + 4.25 * U) % (4.25 * U) / (4.25 * U);
    if (k < 0.16 || k > 0.84) {
      // xuanzi whorls at the beam's ends: rings of teal and gold round a red eye
      const ek = k < 0.5 ? k : 1 - k;
      const cxw = 0.08, d = Math.hypot((ek - cxw) * 4.25 * U, (v - 0.5) * (y1 - y0));
      const ring = Math.floor(d / (0.11 * U));
      if (d < 0.07 * U) return mt(M.verm, lum(l) * 0.5, X, Y, 0.35, 1);
      if (ring % 2 === 0 && d < 0.5 * U) return mt(M.gold, lum(l) * 0.45, X, Y, 0.4, 1);
      // Round 82 (W-HUNT-82-05): Replace bright flat cyan P.jade 3F lintel fills with refined dark lacquer & wood
      return mt(M.lacq, lum(l) * 0.55 + 0.08, X, Y, 0.25, 1);
    }
    // (hall loop round 1) each bay's panel its own: a long cartouche, a pair of small ones, a
    // painted cloud band, or a banner hung over it; the paint flaked off in places
    const bi = Math.floor(lx / (4.25 * U));
    const style = hash(bi, 3, 81);
    if (style > 0.82 && Math.abs(k - 0.5) < 0.2) {
      // a banner hung from the lintel's top over the panel, dark silk with a gold hem
      const u = (k - 0.3) / 0.4;
      if (v > 0.84) return Math.abs(((u * 7) % 1) - 0.5) < 0.25 ? mt(M.gold, lum(l) * 0.6, X, Y, 0.3, 1) : 0;
      return mt(M.verm, lum(l) * (0.42 - Math.abs(Math.sin(u * 9)) * 0.08), X, Y, 0.3, 1);
    }
    const cw = style < 0.4 ? 0.17 : 0.07;
    const cc = style < 0.4 ? 0.5 : Math.abs(k - 0.39) < Math.abs(k - 0.61) ? 0.39 : 0.61;
    const cart = style < 0.62 && Math.abs(k - cc) < cw && Math.abs(v - 0.5) < 0.32;
    if (cart) {
      const e = Math.min(cw - Math.abs(k - cc), (0.32 - Math.abs(v - 0.5)) * 0.4);
      if (e < 0.02) return mt(M.gold, lum(l) * 0.85, X, Y, 0.15, 1);
      // (round 4, W2-g: plain black fields read as empty boxes along the band) the long cartouche carries a run of
      // clouds in gold line on the lacquer; each short one a gilt plum medallion
      const bx = (k - cc) * 4.25 * U, by = (v - 0.5) * (y1 - y0);
      if (style < 0.4) {
        const cl = cloudRun(bx + 997, by, 0.2 * (y1 - y0), bi + 37);
        if (cl === 2) return mt(M.gold, lum(l) * 0.78 + 0.12, X, Y, 0.2, 1);
        if (cl === 1) return mt(M.wood, lum(l) * 0.54 + 0.08, X, Y, 0.25, 1);
      } else {
        const d = Math.hypot(bx, by), a = Math.atan2(by, bx);
        const R = 0.22 * (y1 - y0);
        if (Math.abs(d - R) < 0.8 || (d < R * 0.75 && Math.cos(a * 5) > 0.35 && d > R * 0.2) || d < R * 0.15) return mt(M.gold, lum(l) * 0.85 + 0.15, X, Y, 0.15, 1);
      }
      return mt(M.lacq, lum(l) * 0.5, X, Y, 0.2, 1);
    }
    // (round 3, W2-7: a sine line, and flaked patches that read as camouflage blotches once the dusk lay over them) a
    // run of ruyi clouds painted along the panel in gold line and a lighter teal; the paint worn only along the beam's
    // lower edge, where hands and brooms never reach but the damp does
    // (round 4, W2-g: still one cloud every ~125 px, a stamp) a continuous run: clouds of different sizes at uneven
    // spacing, a tendril between them, across the panel from whorl to whorl
    if (style >= 0.62 && k > 0.17 && k < 0.83) {
      const cl = cloudRun(lx, (v - 0.5) * (y1 - y0), 0.27 * (y1 - y0), bi + 31);
      if (cl === 2) return mt(M.gold, lum(l) * 0.55, X, Y, 0.3, 1);
      if (cl === 1) return mt(M.wood, lum(l) * 0.48 + 0.06, X, Y, 0.28, 1);
    }
    const worn = v > 0.78 && fbm(lx * 0.08, ly * 0.3, 83, 2) > 0.62;
    return mt(M.lacq, lum(l) * 0.48 + 0.06 - (worn ? 0.06 : 0), X, Y, 0.25, 1);
  });
}

function column(c: PaintCtx, p: BackWallP, cx: number, lf: LitField): void {
  const U = p.u;
  const r = 0.36 * U;
  const baseTop = -0.95 * U;
  // one light for the whole column (its mean over the height), so its bands run straight
  const { k: ck, side } = colLight(lf, cx, -LINTEL * U, 0);
  colBase(c, cx, r, -baseTop, ck, side, 41);
  // the shaft: vermilion lacquer, gold bands at each storey line, worn at the foot
  lathe(c, cx, -LINTEL * U, baseTop, () => r, (X, Y, u, lx, ly) => {
    const hgt = -ly / U;
    const band = (hgt > 13.6 && hgt < 14.2) || (hgt > 1.0 && hgt < 1.22) || (hgt > 8.72 && hgt < 8.9) || (hgt > 4.94 && hgt < 5.06);
    const n = cyl(ck, u, side, 0.12) - (hgt / 14) * 0.08;
    if (band) return mt(M.gold, n * 0.9, X, Y, 0.2, 1);
    const worn = hgt < 1.6 ? vnoise(lx * 0.4, ly * 0.15, 23) * 0.1 : 0;
    return mt(M.verm, n * 0.78 - worn, X, Y, 0.25, 1);
  });
}

// ---------------------------------------------------------------------------
// The floor below the line: polished timber receding toward us, the wall reflected in it
// ---------------------------------------------------------------------------
function floor(c: PaintCtx, p: BackWallP, lf: LitField): void {
  const U = p.u;
  rect(c, 0, 0, p.w, p.below, (X, Y, lx, ly) => {
    const l = lf.get(lx, Math.min(ly, 1.5 * U) * 0.3);
    // seams: planks run along the wall, so their seams are rows that open out as they near us
    const depth = ly / U;
    const row = Math.floor(Math.sqrt(Math.max(0, depth) * 6));
    const rowTop = (row * row) / 6;
    const seam = depth - rowTop < 0.04 + 0.02 * row && row > 0;
    // reflections: the columns and the glowing bays, smeared down and fading
    let refl = 0;
    for (const cx of p.cols) {
      const d = Math.abs(lx - cx);
      if (d < 0.36 * U) refl = Math.max(refl, 0.25 * (1 - depth / 3));
    }
    const streak = vnoise(lx * 0.2, ly * 0.02, 7) * 0.12;
    const lit = lum(l) * 0.55 + refl + streak - (seam ? 0.18 : 0) - depth * 0.04;
    return mt(M.wood, lit, X, Y, 0.35, 1);
  });
}
