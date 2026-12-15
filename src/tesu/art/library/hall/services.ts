// The Hall of Works' services, laid out round the middle (round 1, Dex 10-12 / 10-14): the Prize Court
// gate (a moon gate in the back wall's middle bay with the court's daylight in it), Hanko's register desk
// right beside it on the left, the map of Tesu on its right, the main offering box with a clear coin slit,
// the sponsors' board as a ranking, the reading nook under the stair, the display screens the art hangs on
// upstairs. Each one is a silhouette that says what it is at play zoom, sized to her (charScale 0.88:
// about 94 px), standing on the walk line with a contact shadow, lit by its own lamp (lights.ts).
//
// Coordinates: level-1 local px of the play plane; the anchor is on the floor (y 0), y up is negative.

import { ctxFor, definePainter, painter, type PaintCtx } from "../../painter.ts";
import { P } from "../../palette.ts";
import { IdxBuf } from "../../raster.ts";
import { HALL_LIGHT, HALL_LIGHT_NO_GATE } from "./lights.ts";
import { bayWall, clerestories, clerestoryBoxes, gateGeo, gateHead, gateRim, gateView, headBox, scrolls } from "./gate.ts";
import { bannerBoxes, couplets } from "./bay.ts";
import { M, SCREEN, LitField, bevel, clamp, cord, cyl, face, fbm, grain, hash, lathe, mt, poly, rect, tn, vnoise, type At, type Ramp } from "./kit.ts";
import { cashCoin, cloudScroll, coinStack, crossedBlades, openBook, plumCrest, sealStamp, text, textWidth } from "./signs.ts";

const H = 96;
/** Song Longquan sage-celadon stoneware glaze & deep pine-jade brocade silk (muted museum harmony, ZERO neon cyan!). */
const SONG_CELADON: Ramp = [P.karst[3]!, P.karst[4]!, P.pine[0]!, P.pine[1]!, P.pine[2]!, P.pine[3]!, P.pine[4]!, P.umber[4]!];
const SAGE_SILK: Ramp = [P.pine[0]!, P.pine[1]!, P.pine[2]!, P.pine[3]!, P.pine[4]!, P.umber[4]!];

/** Light side for a piece (where its light comes from, -1 left .. 1 right). */
function sideOf(lf: LitField, x: number, y: number): number {
  return clamp(lf.get(x, y).dx * 1.6, -1, 1);
}

/** A clean grounded floor contact shadow (Round 71 W-HUNT-71-08: solid 2px seam, zero harsh 4x4 Bayer polka-dot skirt!). */
function contact(c: PaintCtx, x0: number, x1: number, strength = 0.7): void {
  void strength;
  rect(c, x0 - 2, -2, x1 + 2, 1, (_X, _Y, lx, ly) => {
    const edge = lx < x0 || lx > x1;
    return edge || ly < -1 ? P.umber[4]! : P.umber[5]!;
  });
}

/** A box face of some material: grain, bevelled edges lit toward the light. */
function box(c: PaintCtx, lf: LitField, side: number, x0: number, y0: number, x1: number, y1: number, ramp: Ramp, seed: number, lo = 0.15, hi = 1, bev = 3, gr = 0.1): void {
  const w = x1 - x0, h = y1 - y0;
  rect(c, x0, y0, x1, y1, (X, Y, lx, ly) => {
    const l = lf.get(lx, ly);
    const [nx, ny] = bevel((lx - x0) / w, (ly - y0) / h, bev / w, bev / h);
    return mt(ramp, face(l.k, side, nx, ny) + grain(lx, ly, seed, h > w) * gr, X, Y, lo, hi);
  });
}

/** A gold corner fitting at a box corner. */
function fitting(c: PaintCtx, lf: LitField, side: number, x: number, y: number, sx: number, sy: number, s = 6): void {
  rect(c, Math.min(x, x + sx * s), Math.min(y, y + sy * s), Math.max(x, x + sx * s), Math.max(y, y + sy * s), (X, Y, lx, ly) => {
    const dx = Math.abs(lx - x), dy = Math.abs(ly - y);
    if (dx > 2.2 && dy > 2.2) return 0;
    return mt(M.gold, face(lf.get(lx, ly).k, side, sx * 0.3, sy * -0.3) * 1.05, X, Y, 0.0, 1);
  });
}

// (round 2, W1-2: the pseudo-script glyphs are gone; every sign is real pixel characters or a wordless mark,
// signs.ts)

// ===========================================================================
// The Prize Court gate: a moon gate in the back wall's middle bay
// ===========================================================================
export interface GateP {
  /** The bay wall's ends (local x from the gate's centre, px; the gallery's posts stand on them). */
  l: number;
  r: number;
  /** The wall's height up to the gallery's soffit (px). */
  top: number;
  /** The opening's radius and its centre's height above the floor (px). */
  rad: number;
  cy: number;
  at?: At;
  /** (critic r7 #12) The bay banners' frame (hall.baybanner repaints the plate round each one, swinging). */
  bannerFrame?: number;
  /** (Round 83 W-HUNT-83-05) Skip procedural flat banners when crisp fine-1:1 NB3 `hall-bay-banner` sprites own them! */
  noBanners?: boolean;
  /** (Round 84 W-HUNT-84-04) Skip procedural side scrolls when crisp fine-1:1 NB3 `hall-moongate-scroll-w/e` own them! */
  noScrolls?: boolean;
}

export const gate = definePainter<GateP>("hall.gate", {
  bounds(p) {
    return [p.l - 4, -p.top - 4, p.r + 4, 6];
  },
  paint(c, p) {
    const lf = new LitField(HALL_LIGHT_NO_GATE, p.at, 12);
    const lfg = new LitField(HALL_LIGHT, p.at, 8);
    const R = p.rad, CY = -p.cy;
    const RING = 0.16 * H;
    const g = gateGeo(p);
    // (hall loop round 2) the bay wall, the court seen through the gate, the ring cut into the wall and
    // the scrolls either side (gate.ts)
    bayWall(c, g);
    gateView(c, g);
    gateRim(c, g, lfg);
    if (!p.noScrolls) scrolls(c, g, lf);
    // (round 3, W2-5) a pair of couplet boards high on the wall, flanking the clerestories
    couplets(c, headBox(g).cw, clerestoryBoxes(g)[0]![1], lf, p.noBanners ? -2 : (p.bannerFrame ?? -1));

    // --- over the ring: the plaque ("the Prize Court", gold strokes on red lacquer in a gold frame) under
    // a small tiled canopy on two carved corbels, so the gate reads as the hall's gate from across the room
    const ringTop = CY - R - RING;
    const py1 = ringTop - 5, py0 = py1 - 0.4 * H, pw = 0.8 * H;
    rect(c, -pw, py0, pw, py1, (X, Y, lx, ly) => {
      const l = lfg.get(lx, ly);
      const e = Math.min(pw - Math.abs(lx), ly - py0, py1 - ly);
      if (e < 2) return mt(M.gold, face(l.k, 0, 0, ly - py0 < 2 ? -0.8 : 0.4) * 0.95, X, Y, 0.05, 1);
      if (e < 4) return mt(M.lacq, face(l.k, 0) * 0.3, X, Y, 0.3, 1);
      return mt(M.verm, face(Math.max(0.5, l.k), 0) * 0.72 + grain(lx, ly, 91, false) * 0.05, X, Y, 0.2, 1);
    });
    // (round 2, W1-2) wordless: crossed blades in a gold ring (the arena) between two gold cloud scrolls
    {
      const pcy = (py0 + py1) / 2, pr = Math.min(15, (py1 - py0) / 2 - 3);
      const goldC = (X: number, Y: number): number => tn(M.gold, 0.12, X, Y, 0);
      crossedBlades(c, 0, pcy, pr, (X, Y, _lx, ly) => tn(M.gold, ly < pcy ? 0.05 : 0.3, X, Y, 0), (X, Y) => tn(M.lacq, 0.55, X, Y, 0), (X, Y) => tn(M.verm, 0.66, X, Y, 0));
      cloudScroll(c, -pw + 20, pcy, 6, 1, pw - 26 - pr, goldC);
      cloudScroll(c, pw - 20, pcy, 6, -1, pw - 26 - pr, goldC);
    }
    // (hall loop round 2) the head over the plaque: bracket sets, the beam, rafter ends, the tiled
    // canopy; the clerestories high in the bay (gate.ts)
    gateHead(c, g, lf, lfg);
    clerestories(c, g, lf);
  },
});

/** Frames in the court's loop seen through the moon gate (hall.gateview). */
export const GATE_VIEW_FRAMES = 8;
/** How far inside the opening's edge the live view stops: the last few px stay the plate's (the reveal, the shade). */
export const GATE_VIEW_INSET = 3;

export interface GateViewP extends GateP {
  /** Frame 0..7 of the court's life; -1 the still picture the plate holds. */
  frame?: number;
}

/**
 * (critic r7 #12) The court seen through the moon gate, alive: the same picture as the gate's plate, frame by frame
 * (clouds churning, banners waving, a cheer running along the stands), drawn over the plate inside the opening only,
 * never over the reveal or the ring (those stay the plate's, with its shade on them). Until it is painted the plate's
 * still picture shows: nothing ever pops.
 */
export const gateViewLife = definePainter<GateViewP>("hall.gateview", {
  bounds(p) {
    const g = gateGeo(p);
    return [-g.R, g.CY - g.R, g.R, -g.SILL + 1];
  },
  paint(c, p) {
    const g = gateGeo(p);
    const b = c.buf;
    const view = new IdxBuf(b.w, b.h, b.ox, b.oy, b.d);
    gateView(ctxFor(view, c.d, c.ax / c.d, c.ay / c.d, c.seed), g, p.frame ?? 0);
    // the rim's own pixels (the reveal reaches well inside the opening at the top) keep the plate's
    const rim = new IdxBuf(b.w, b.h, b.ox, b.oy, b.d);
    gateRim(ctxFor(rim, c.d, c.ax / c.d, c.ay / c.d, c.seed), g, new LitField(HALL_LIGHT, p.at, 8));
    const edge = g.R - GATE_VIEW_INSET;
    for (let y = 0; y < b.h; y++) {
      const ly = c.ly(b.oy + y + 0.5) - g.CY;
      for (let x = 0; x < b.w; x++) {
        const i = y * b.w + x;
        const v = view.px[i]!;
        if (!v || rim.px[i]) continue;
        if (Math.hypot(c.lx(b.ox + x + 0.5), ly) >= edge) continue;
        b.px[i] = v;
      }
    }
  },
});

/** One of the play plate's pieces as a hall.baybanner repaints it: [kind, dx, dy, params, seed, minLevel]. */
export type PlateLayer = [string, number, number, Record<string, unknown>, number, number];

export interface BayBannerP {
  /** Which of the bay's banners (0 west, 1 east), in the gate's bay (the gate's params). */
  i: number;
  gate: GateP;
  /** Every play-plate piece over the banner's box, in the plate's paint order, offset from this sprite's anchor (the
   *  gate's); the gate's own layer (dx = dy = 0, kind hall.gate) is painted with the banner's frame. */
  layers: PlateLayer[];
  frame?: number;
}

/** The box a bay banner's swing can reach (its shadow, hem tips and tassels included), local to the gate's anchor. */
export function bayBannerBox(gp: GateP, i: number): [number, number, number, number] {
  const g = gateGeo(gp);
  const [x0, top, x1, bot] = bannerBoxes(headBox(g).cw, clerestoryBoxes(g)[0]![1])[i]!;
  return [Math.floor(x0 - 10), Math.floor(top - 6), Math.ceil(x1 + 12), Math.ceil(bot + 0.2 * H + 8)];
}

/**
 * (critic r7 #12) A bay banner swinging in the hall's draught: the play plate repainted over the banner's box, frame by
 * frame, with only the banner moving (the plaster, its shade and the room's light are the plate's own pieces, painted in
 * the plate's order), drawn over the plate, so its still picture shows until a frame is painted.
 */
export const bayBanner = definePainter<BayBannerP>("hall.baybanner", {
  bounds(p) {
    return bayBannerBox(p.gate, p.i);
  },
  paint(c, p) {
    for (const [kind, dx, dy, q, seed, minLevel] of p.layers) {
      if (c.d < minLevel - 1e-6) continue;
      const params = kind === "hall.gate" && dx === 0 && dy === 0 ? { ...q, bannerFrame: p.frame ?? 0 } : q;
      painter(kind).paint(ctxFor(c.buf, c.d, c.ax / c.d + dx, c.ay / c.d + dy, seed), params);
    }
  },
});

// ===========================================================================
// Hanko's register desk: a counter at her waist, things on it, pigeonholes and a sign behind
// ===========================================================================
export interface DeskP {
  /** Width (px) and the counter top's height above the floor (px); the anchor is the left end. */
  w: number;
  top: number;
  /** Where the receptionist stands behind it (local x). */
  who: number;
  /** (round 4, W1-a) A signboard hangs over the desk (signboard.ts): the small sign on the cabinet is dropped. */
  board?: boolean;
  /** Round 71 (W-HUNT-71-08): Skip procedural 24-cubby back cabinet when replaced by 1:1 NB3 `hall-hanko-curio-cabinet` sprite. */
  cubbiesReplaced?: boolean;
  at?: At;
}

export const desk = definePainter<DeskP>("hall.desk", {
  bounds(p) {
    return [-12, -p.top - 1.75 * H, p.w + 12, 6];
  },
  paint(c, p) {
    const lf = new LitField(HALL_LIGHT, p.at, 8);
    const side = sideOf(lf, p.w / 2, -p.top);
    const W = p.w, T = p.top;

    // --- (round 5) decorative lacquered & gilded back-screen framing behind Hanko's hutch: lifts the reception desk
    // into a cohesive warm focal mass linking the counter up into the overhanging signboard beside the bright moon gate
    const cx0 = Math.max(0.22 * H, p.who - 0.85 * H), cx1 = Math.min(W - 0.12 * H, p.who + 0.9 * H), cy0 = -T - 1.12 * H, cy1 = -T - 0.06 * H;
    if (!p.cubbiesReplaced) {
    {
      const bx0 = Math.max(0.06 * H, cx0 - 0.16 * H), bx1 = Math.min(W - 0.06 * H, cx1 + 0.16 * H);
      const by0 = -T - 1.54 * H, by1 = -T;
      rect(c, bx0, by0, bx1, by1, (X, Y, lx, ly) => {
        const l = lf.get(lx, ly);
        const e = Math.min(lx - bx0, bx1 - lx, ly - by0);
        const topSpill = clamp(1 - (ly - by0) / (0.85 * H), 0, 1);
        const k = Math.max(l.k, 0.42 + topSpill * 0.24);
        if (e < 2.2) return mt(M.gold, face(k, side, 0, ly - by0 < 2.2 ? -0.8 : 0) * 0.95, X, Y, 0.05, 1);
        if (e < 6) return mt(M.wood, face(k, side, 0, -0.3) * 0.82 + grain(lx, ly, 39) * 0.08, X, Y, 0.15, 1);
        // refined carved lacquer frieze along the crown above the hutch (fine gilt inner border + central diamond emblem)
        if (ly < cy0 - 5) {
          const fw = Math.max(1, bx1 - bx0 - 12);
          const fh = Math.max(1, cy0 - 11 - by0);
          const fx = lx - (bx0 + 6), fy = ly - (by0 + 6);
          const fe = Math.min(fx, fw - fx, fy, fh - fy);
          if (fe > 2.5 && fe < 4.0) return mt(M.gold, face(k, side, 0, -0.4) * 0.78, X, Y, 0.12, 1);
          const midD = Math.abs(fx - fw / 2) + Math.abs(fy - fh / 2);
          if (Math.abs(midD - fh * 0.34) < 1.3 || Math.abs(fy - fh / 2) < 0.9 && Math.abs(fx - fw / 2) > fh * 0.42 && Math.abs(fx - fw / 2) < fw * 0.38) {
            return mt(M.gold, face(k, side, 0, -0.3) * 0.72, X, Y, 0.15, 1);
          }
          return mt(M.verm, face(k, side) * 0.44 + topSpill * 0.1, X, Y, 0.28, 1);
        }
        return mt(M.lacq, face(k, side) * 0.62 + grain(lx, ly, 37) * 0.06, X, Y, 0.1, 1);
      });
    }

    // --- the pigeonholes on the wall behind her spot: a lacquer cabinet of cells with varied handcrafted items
    box(c, lf, side, cx0, cy0, cx1, cy1, M.lacq, 3, 0.0, 1, 3, 0.05);
    const cols = Math.max(7, Math.round((cx1 - cx0) / (0.21 * H))), rows = 4;
    const cw = (cx1 - cx0 - 8) / cols, ch = (cy1 - cy0 - 8) / rows;
    // (round 5: killed the repeating 3-ball cubby stamp!) deterministic varied deck of 13 distinct cubby contents so
    // no motif repeats more than twice and adjacent cells never match
    const CUBBY_DECK = [
      0, 1, 2, 12, 3, 5, 6, 8,
      5, 9, 0, 7, 1, 12, 4, 2,
      11, 6, 10, 1, 8, 0, 12, 5,
      12, 3, 4, 11, 2, 7, 1, 6,
    ] as const;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const x0 = cx0 + 4 + i * cw + 1.5, x1 = x0 + cw - 3, y0 = cy0 + 4 + j * ch + 1.5, y1 = y0 + ch - 3;
      const item = CUBBY_DECK[(j * cols + i) % CUBBY_DECK.length]!;
      rect(c, x0, y0, x1, y1, (X, Y, lx, ly) => {
        const l = lf.get(lx, ly);
        const v = (ly - y0) / (y1 - y0), u = (lx - x0) / (x1 - x0);
        const cw2 = x1 - x0, ch2 = y1 - y0;
        if (item === 0) {
          // standing ledgers on edge: 4-5 varied cloth spines, one leaning slightly
          const bi = Math.floor(u * 5);
          const bu = u * 5 - bi;
          const bh = 0.45 + 0.4 * hash(i * 5 + bi, j, 51);
          const lean = bi === 4 ? (1 - v) * 0.35 : 0;
          if (v > 1 - bh && bu + lean > 0.08 && bu + lean < 0.86) {
            const ramp = [M.verm, P.blue, P.moss, M.wood, P.jade][Math.floor(hash(i + bi, j, 53) * 5)]!;
            const band = Math.abs(v - (1 - bh * 0.72)) < 0.06;
            return band ? mt(M.gold, 0.78, X, Y, 0.1, 1) : mt(ramp, face(l.k, side, (bu - 0.5) * 1.4, 0) * 0.78, X, Y, 0.15, 1);
          }
        } else if (item === 1) {
          // flat book stack (2-3 books with cream page edges & bookmark)
          const n = hash(i, j, 45) < 0.5 ? 3 : 2;
          let yb = y1 - 0.5;
          for (let k = 0; k < n; k++) {
            const th = 2.6 + 1.8 * hash(i * 3 + k, j, 47), inset = 1 + 1.8 * hash(i, j * 3 + k, 49);
            const ramp = [M.verm, P.blue, P.moss, M.wood, P.jade][Math.floor(hash(i + k, j, 51) * 5)]!;
            if (ly > yb - th && ly <= yb && lx > x0 + inset && lx < x1 - inset * 0.5) {
              return ly < yb - th + 1 ? mt(M.paper, 0.68, X, Y, 0.1, 0.9) : mt(ramp, face(l.k, side) * 0.74, X, Y, 0.18, 1);
            }
            yb -= th;
          }
        } else if (item === 2) {
          // crimson seal box with gold clasp and lid seam
          if (u > 0.14 && u < 0.86 && v > 0.44) {
            if (Math.abs(u - 0.5) < 0.09 && Math.abs(v - 0.64) < 0.09) return mt(M.gold, 0.94, X, Y, 0.0, 1);
            if (Math.abs(v - 0.56) < 0.045) return mt(M.lacq, 0.28, X, Y, 0.2, 1);
            return mt(M.verm, face(l.k, side, u < 0.22 ? -0.6 : u > 0.78 ? 0.6 : 0, v < 0.5 ? -0.6 : 0) * 0.68, X, Y, 0.18, 1);
          }
        } else if (item === 3) {
          // wooden tea tray with small Song celadon cup & squat bronze teapot
          if (v > 0.86 && u > 0.08 && u < 0.92) return mt(M.wood, face(l.k, side, 0, -0.7) * 0.75, X, Y, 0.15, 1);
          if (v > 0.58 && v <= 0.86 && u > 0.18 && u < 0.44) return mt(SONG_CELADON, face(l.k, side, (u - 0.31) * 4, 0) * 0.82, X, Y, 0.14, 1);
          const pd = Math.hypot((u - 0.68) * 3.8, (v - 0.72) * 4.5);
          if (pd < 0.68) return mt(M.bronze, face(l.k, side, (u - 0.68) * 3, (v - 0.72) * 3) * 0.85, X, Y, 0.1, 1);
        } else if (item === 4) {
          // single fat document scroll with hanging red tag (at most 2 cubbies total, zero 3-ball stamp)
          const rr = Math.min(cw2 * 0.27, ch2 * 0.32), sx = x0 + cw2 * 0.46, sy = y1 - rr - 0.8;
          const d = Math.hypot(lx - sx, ly - sy) / rr;
          if (d < 1) return d < 0.3 ? mt(M.wood, 0.4, X, Y, 0.2, 1) : mt(M.paper, face(l.k, side, (lx - sx) / rr, (ly - sy) / rr) * 0.9, X, Y, 0.0, 0.9);
          if (lx > sx + rr * 0.55 && lx < sx + rr * 0.55 + 2.5 && ly > sy && ly < sy + rr * 1.1) return tn(M.verm, 0.38, X, Y, 0);
        } else if (item === 5) {
          // upright filing slips & envelopes with a crimson marker tab
          if (v > 0.28 && u > 0.14 && u < 0.86 && (Math.floor(u * 7) % 2 === 0 || v > 0.54)) {
            const tag = v < 0.46 && u < 0.36;
            return tag ? tn(M.verm, 0.35, X, Y, 0) : mt(M.paper, face(l.k, side) * (0.78 + v * 0.1), X, Y, 0.05, 0.9);
          }
        } else if (item === 6) {
          // small Song celadon / bronze jar
          const ju = (u - 0.5) * cw2, jv = (1 - v) * ch2;
          const jw = jv < 1.5 ? 2 : jv < ch2 * 0.55 ? 3.8 + Math.sin((jv / (ch2 * 0.55)) * Math.PI) * 1.3 : jv < ch2 * 0.66 ? 1.8 : 0;
          if (Math.abs(ju) < jw) return mt(hash(i, j, 53) < 0.5 ? M.bronze : SONG_CELADON, face(l.k, side, ju / jw, 0) * 0.86, X, Y, 0.14, 1);
        } else if (item === 7) {
          // brass call-weight / little temple bell on a dark pad
          if (v > 0.82 && u > 0.22 && u < 0.78) return mt(M.lacq, 0.32, X, Y, 0.2, 1);
          const bu = (u - 0.5) * 2.4, bv = (v - 0.45) / 0.38;
          if (bv >= 0 && bv <= 1 && Math.abs(bu) < 0.25 + bv * 0.45) {
            return mt(M.gold, face(l.k, side, bu, -0.4) * 0.92, X, Y, 0.0, 1);
          }
        } else if (item === 8) {
          // inkstone & diagonal calligraphy brush
          if (v > 0.74 && u > 0.16 && u < 0.84) return mt(M.stone, face(l.k, side, 0, v < 0.8 ? -0.7 : 0) * 0.62, X, Y, 0.25, 1);
          if (Math.abs((v - 0.72) + (u - 0.32) * 0.75) < 0.075 && u > 0.18 && u < 0.86) {
            return u > 0.72 ? tn(M.ink, 0.1, X, Y, 0) : mt(M.wood, 0.78, X, Y, 0.1, 1);
          }
        } else if (item === 9) {
          // tiny glowing cubby candle-lamp warming the back of its own pigeonhole!
          const d = Math.hypot((u - 0.5) * 2.2, (v - 0.64) * 2.4);
          if (v > 0.52 && v < 0.9 && Math.abs(u - 0.5) < 0.18) {
            return tn(SCREEN, clamp(0.05 + Math.abs(u - 0.5) * 2.2 + Math.abs(v - 0.68) * 1.4, 0, 1), X, Y, 0.3);
          }
          if (d < 1.35) return mt(M.wood, clamp(0.85 - d * 0.48, 0.22, 0.9), X, Y, 0.15, 1);
        } else if (item === 10) {
          // curled sleeping hall kitten tucked in one cubby (warm cream/ginger curl + tiny ears)
          const ku = (u - 0.52) / 0.34, kv = (v - 0.74) / 0.22;
          const body = ku * ku + kv * kv < 1;
          const earL = Math.hypot(u - 0.28, v - 0.54) < 0.08, earR = Math.hypot(u - 0.42, v - 0.54) < 0.08;
          if (body || earL || earR) return mt(M.wood, 0.82 - (v - 0.5) * 0.45 + (u < 0.45 ? 0.08 : 0), X, Y, 0.08, 0.95);
        } else if (item === 11) {
          // indigo cloth parcel with gold tie
          if (u > 0.16 && u < 0.84 && v > 0.48) {
            if (Math.abs(u - 0.5) < 0.06 || Math.abs(v - 0.72) < 0.06) return mt(M.gold, 0.86, X, Y, 0.05, 1);
            return mt(P.blue, face(l.k, side, (u - 0.5) * 1.4, v < 0.55 ? -0.6 : 0) * 0.76, X, Y, 0.15, 1);
          }
        }
        // dark recessed back of cubby, subtle warm top-lip catch
        return v < 0.12 ? mt(M.wood, face(l.k, side, 0, 0.6) * 0.52, X, Y, 0.3, 1) : mt(M.lacq, face(l.k, side) * 0.22, X, Y, 0.2, 1);
      });
    }
    // the cabinet's cornice with warm top catch-light & gold ends
    box(c, lf, side, cx0 - 5, cy0 - 6, cx1 + 5, cy0, M.wood, 5, 0.1, 1, 2);
    rect(c, cx0 - 5, cy0 - 6, cx1 + 5, cy0 - 4.5, (X, Y, lx, ly) => mt(M.gold, face(Math.max(lf.get(lx, ly).k, 0.55), side, 0, -1) * 0.95, X, Y, 0.05, 1));
    for (const fx of [cx0 - 5, cx1 + 5]) fitting(c, lf, side, fx, cy0 - 6, fx < W / 2 ? 1 : -1, 1, 5);
    // --- the sign over the desk: a carved board on two brackets, "register" in gold glyphs
    if (!p.board) {
    const sy1 = cy0 - 0.18 * H, sy0 = sy1 - 0.3 * H, sx0 = cx0 + 0.05 * H, sx1 = cx1 - 0.05 * H;
    for (const bx of [sx0 + 8, sx1 - 8]) rect(c, bx - 2, sy1, bx + 2, cy0 - 6, (X, Y, lx, ly) => mt(M.wood, face(lf.get(lx, ly).k, side, (lx - bx) / 2, 0) * 0.7, X, Y, 0.2, 1));
    rect(c, sx0, sy0, sx1, sy1, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const e = Math.min(lx - sx0, sx1 - lx, ly - sy0, sy1 - ly);
      if (e < 2) return mt(M.gold, face(l.k, side, 0, ly - sy0 < 2 ? -0.8 : 0.3) * 0.9, X, Y, 0.05, 1);
      return mt(M.wood, face(l.k, side) * 0.55 + grain(lx, ly, 43, false) * 0.08, X, Y, 0.35, 1);
    });
    // (round 2, W1-2) wordless: the open register with a brush laid across it, and Hanko's red seal
    {
      const scy = (sy0 + sy1) / 2, mid = (sx0 + sx1) / 2;
      openBook(c, mid - 36, scy - 9, 32, (X, Y) => tn(M.paper, 0.12, X, Y, 0), (X, Y) => tn(M.gold, 0.5, X, Y, 0), (X, Y) => tn(M.ink, 0.1, X, Y, 0));
      sealStamp(c, mid + 10, scy - 8, 16, (X, Y) => tn(P.red, 0.32, X, Y, 0), (X, Y) => tn(M.paper, 0.1, X, Y, 0));
    }
    }

    // (round 3, W1-3) a small paper lantern on the cabinet's east shoulder (lights.ts SERVICE_LAMPS: the desk's
    // second key light, so the counter and the cells read lit in their own frame): a lacquer foot, a lit paper box
    // under a little dark cap, a red tassel
    // (round 4) not under the signboard: its own two lanterns hang right there and light the cabinet from above
    if (!p.board) {
      const lx = cx1 + 3, lb = cy0 - 6, lt = lb - 0.3 * H;
      box(c, lf, side, lx - 7, lb - 3, lx + 7, lb, M.lacq, 3, 0.1, 1, 1, 0);
      rect(c, lx - 6, lt, lx + 6, lb - 3, (X, Y, px, py) => {
        const u = (px - lx + 6) / 12, v = (py - lt) / (lb - 3 - lt);
        if (u < 0.13 || u > 0.87) return mt(M.lacq, 0.42, X, Y, 0.1, 1);
        if (Math.abs(v - 0.5) < 0.05) return tn(M.wood, 0.5, X, Y, 0);
        return tn(SCREEN, clamp(0.02 + Math.abs(u - 0.5) * 0.8 + Math.abs(v - 0.55) * 0.35, 0, 1), X, Y, 0.45);
      });
      poly(c, [lx - 9, lt + 1, lx, lt - 5, lx + 9, lt + 1], (X, Y, px, py) => mt(M.lacq, face(lf.get(px, py).k, side, (px - lx) / 9, -0.6) * 0.6, X, Y, 0.1, 1));
      rect(c, lx - 1, lt - 8, lx + 1, lt - 4, (X, Y) => tn(M.gold, 0.3, X, Y, 0));
      rect(c, lx + 7, lt + 6, lx + 8, lt + 14, (X, Y) => tn(P.red, 0.4, X, Y, 0));
    }
    } // end !p.cubbiesReplaced

    // --- the counter: plinth, a front lighter than the wall, the top board with a lit lip and a dark edge band
    contact(c, 0, W, 0.85);
    const TOPD = 9;
    // (round 3, W2-12) a dark kick at the foot, set back under the front: near black, its top edge catching the lamp
    rect(c, 6, -0.12 * H, W - 6, 0, (X, Y, lx, ly) => (ly < -0.12 * H + 1.5 ? mt(M.wood, face(lf.get(lx, ly).k, side, 0, -0.8) * 0.5, X, Y, 0.2, 1) : mt(M.lacq, 0.04 + grain(lx, ly, 71, false) * 0.04, X, Y, 0.55, 1)));
    rect(c, 2, -T + TOPD, W - 2, -0.12 * H, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const u = (lx - 2) / (W - 4), v = (ly + T - TOPD) / (T - TOPD - 0.12 * H);
      // three framed panels of warm timber, gold-line insets, the shadow of the top board along their head
      const pn = 3, pu = (u * pn) % 1;
      const stile = pu < 0.05 || pu > 0.95 || u < 0.02 || u > 0.98;
      const rail = v < 0.1 || v > 0.9;
      const inset = !stile && !rail && (Math.abs(pu - 0.12) < 0.012 || Math.abs(pu - 0.88) < 0.012 || Math.abs(v - 0.22) < 0.03 || Math.abs(v - 0.8) < 0.03);
      // (round 2, W1-5) the front a light honey timber, a clear step lighter than the wall and the notice board, so
      // the desk reads as the desk in its own frame; the lamp's light still moves it
      // (round 3, W2-12: it read as a UI panel) real timber: its grain running down each panel, the stiles' edges and
      // the panels' corners worn pale by hands and hips, grime darkening the lower rail where feet scuff it; the gold
      // line a thin inlay, broken where it wore
      const shade = v < 0.14 ? 0.18 : 0;
      const topWarm = (1 - v) * 0.11;
      const lk = (face(Math.max(l.k, 0.5), side) - 0.35) * 0.58 + topWarm;
      const corner = Math.min(Math.abs(pu - 0.05), Math.abs(pu - 0.95)) < 0.04 && (v < 0.2 || v > 0.8);
      const wornEdge = (stile && fbm(lx * 0.3, ly * 0.12, 61, 2) > 0.58) || (corner && fbm(lx * 0.25, ly * 0.25, 63, 2) > 0.45);
      const grime = v > 0.84 ? (v - 0.84) * 0.85 : 0;
      if (inset) return fbm(lx * 0.2, ly * 0.2, 65, 2) > 0.58 ? mt(M.wood, 0.72 + lk - shade, X, Y, 0.08, 1) : mt(M.gold, 0.6 + lk - shade, X, Y, 0.06, 1);
      if (stile || rail) return mt(M.wood, 0.65 + lk + (stile ? (pu < 0.5 ? -0.06 : 0.06) : 0) - shade - (wornEdge ? 0.14 : 0) + grime + grain(lx, ly, 67, stile) * 0.14, X, Y, 0.08, 1);
      // the field: warm honey timber figure catching the desk lamp and signboard lanterns
      const figure = grain(lx, ly, 47) * 0.24 + (vnoise(lx * 0.09, ly * 0.012, 69) - 0.5) * 0.14;
      return mt(M.wood, 0.8 + lk - shade + figure + v * 0.08 + grime * 0.55 - (corner && wornEdge ? 0.1 : 0), X, Y, 0.06, 1);
    });
    // the hall's crest on the middle panel, gold, raised (round 2: the plum blossom of the door's plaque)
    const scx = W / 2, scy = (-T + TOPD - 0.09 * H) / 2, sr = Math.min(W * 0.07, (T - TOPD) * 0.3);
    plumCrest(c, Math.round(scx), Math.round(scy), Math.max(7, Math.round(sr)),
      (X, Y, lx, ly) => mt(M.gold, face(lf.get(lx, ly).k, side, (lx - scx) / sr, (ly - scy) / sr) * 0.95, X, Y, 0.05, 1),
      (X, Y) => mt(M.wood, 0.42, X, Y, 0.1, 1),
      (X, Y) => mt(M.gold, 1.05, X, Y, 0.05, 1));
    // the top board: overhanging, a bright warm honey lip and gleaming brass trim strip along its front edge
    rect(c, -6, -T, W + 6, -T + TOPD, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const v = ly + T;
      const endCap = lx < -3 || lx > W + 3;
      if (v < 2.2) return mt(M.wood, face(Math.max(l.k, 0.68), side, 0, -1) * 1.38, X, Y, 0.0, 1);
      if (v < 4.8) return mt(M.gold, 0.72 + (face(Math.max(l.k, 0.55), side, 0, -0.4) - 0.35) * 0.62 + (v < 3.2 ? 0.14 : 0), X, Y, 0.0, 1);
      return mt(M.lacq, face(l.k, side, endCap ? (lx < 0 ? -0.7 : 0.7) : 0, 0.3) * 0.62 + grain(lx, ly, 49, false) * 0.05, X, Y, 0.0, 1);
    });
    for (const fx of [-6, W + 6]) fitting(c, lf, side, fx, -T, fx < 0 ? 1 : -1, 1, 6);

    // --- on the counter, left to right: the desk lamp, the bell, the open ledger, the brush pot, (her),
    // the ink stone, Hanko's seal and its red ink pad
    const top = -T;
    // the desk lamp: a lacquer stand, a glowing paper shade (suppressed when NB3 curio cabinet owns its own glowing brass lantern!)
    if (!p.cubbiesReplaced) {
      const lx0 = 4, lx1 = 20, sh0 = top - 0.38 * H, sh1 = top - 7;
      rect(c, 10, sh1, 14, top, (X, Y, lx, ly) => mt(M.lacq, face(lf.get(lx, ly).k, side, (lx - 12) / 2, 0) * 0.6, X, Y, 0.1, 1));
      box(c, lf, side, 6, top - 3, 18, top, M.lacq, 3, 0.1, 1, 1, 0);
      rect(c, lx0, sh0, lx1, sh1, (X, Y, lx, ly) => {
        const u = (lx - lx0) / (lx1 - lx0), v = (ly - sh0) / (sh1 - sh0);
        if (v < 0.1 || v > 0.9 || u < 0.1 || u > 0.9) return mt(M.lacq, 0.45, X, Y, 0.1, 1);
        if (Math.abs(u - 0.5) < 0.06) return tn(M.wood, 0.5, X, Y, 0);
        return tn(SCREEN, clamp(0.02 + Math.abs(u - 0.5) * 0.7 + v * 0.18, 0, 1), X, Y, 0.5);
      });
    }
    // the call bell: a brass dome with a knob, a dark foot
    {
      const bx = 28, r0 = 6;
      lathe(c, bx, top - 9, top - 1, (ly) => r0 * Math.sqrt(clamp((ly - top + 9) / 8, 0, 1)) + 0.5, (X, Y, u, _lx, ly) => mt(M.bronze, cyl(lf.get(bx, ly).k, u, side, 0.3) * 1.05, X, Y, 0.0, 1));
      rect(c, bx - 1, top - 12, bx + 1, top - 9, (X, Y) => tn(M.gold, 0.2, X, Y, 0));
      rect(c, bx - r0 - 1, top - 1, bx + r0 + 1, top, (X, Y) => tn(M.lacq, 0.6, X, Y, 0));
    }
    // the ledger, open: two pages bowed up at the spine, lines of script, a red ribbon
    {
      const lx0 = 46, lx1 = 82, mid = (lx0 + lx1) / 2;
      rect(c, lx0 - 2, top - 3, lx1 + 2, top, (X, Y, lx, ly) => mt(M.verm, face(lf.get(lx, ly).k, side) * 0.55, X, Y, 0.3, 1));
      rect(c, lx0, top - 9, lx1, top - 2, (X, Y, lx, ly) => {
        const u = (lx - lx0) / (lx1 - lx0);
        const bow = 7 - Math.abs(u - 0.5) * 6 - (Math.abs(u - 0.5) > 0.42 ? 1 : 0);
        if (ly < top - 2 - bow) return 0;
        const l = lf.get(lx, ly);
        if (Math.abs(lx - mid) < 0.8) return mt(M.paper, face(l.k, side) * 0.55, X, Y, 0.1, 1);
        const edge = ly < top - 1 - bow;
        return mt(M.paper, face(l.k, side, (u - 0.5) * 0.8, edge ? -0.9 : 0) * (edge ? 1.2 : 0.95), X, Y, 0.0, 0.8);
      });
      rect(c, mid + 3, top - 4, mid + 5, top + 5, (X, Y) => tn(M.verm, 0.35, X, Y, 0));
    }
    // the brush pot: blue-and-white porcelain, three brushes
    {
      const bx = 38;
      lathe(c, bx, top - 13, top, (ly) => 4.5 + 1.2 * Math.sin(((ly - top + 13) / 13) * Math.PI), (X, Y, u, _lx, ly) => {
        const pat = Math.sin(u * 6 + ly * 0.6) > 0.55;
        const k = cyl(lf.get(bx, ly).k, u, side);
        return pat ? tn(P.blue, clamp(0.55 - k * 0.4, 0, 1), X, Y, 0.3) : mt(M.paper, k, X, Y, 0, 0.8);
      });
      for (const [bxx, len] of [[35.5, 25], [38.5, 29], [41, 22]] as const) {
        rect(c, bxx, top - len, bxx + 1.5, top - 12, (X, Y, lx, ly) => (ly < top - len + 5 ? tn(M.ink, 0.1, X, Y, 0) : mt(M.wood, face(lf.get(lx, ly).k, side), X, Y, 0.1, 1)));
      }
    }
    // the ink stone with an ink stick lying on it, right of her
    {
      const ix0 = p.who + 0.27 * H, ix1 = ix0 + 18;
      rect(c, ix0, top - 4, ix1, top, (X, Y, lx, ly) => {
        const l = lf.get(lx, ly);
        if (ly < top - 3) return mt(M.stone, face(l.k, side, 0, -0.9) * 0.55, X, Y, 0.4, 1);
        return mt(M.lacq, face(l.k, side) * 0.35, X, Y, 0.3, 1);
      });
      rect(c, ix0 + 3, top - 7, ix1 - 6, top - 4, (X, Y, lx, ly) => mt(M.lacq, face(lf.get(lx, ly).k, side, 0, ly < top - 6 ? -0.8 : 0) * 0.7, X, Y, 0.1, 1));
      rect(c, ix1 - 8, top - 7, ix1 - 6, top - 4, (X, Y) => tn(M.gold, 0.3, X, Y, 0));
    }
    // Hanko's seal standing on its end (a lion knob), and the round red ink pad
    {
      const sx = W - 0.2 * H, px = W - 0.08 * H;
      lathe(c, px, top - 5, top, () => 6, (X, Y, u, _lx, ly) => (ly < top - 3.5 ? tn(P.red, clamp(0.35 - u * 0.2, 0, 1), X, Y, 0.3) : mt(M.lacq, cyl(lf.get(px, ly).k, u, side, 0.3), X, Y, 0.0, 1)));
      lathe(c, sx, top - 16, top, (ly) => (ly < top - 11 ? 3.6 - (top - 11 - ly) * 0.3 : 3), (X, Y, u, _lx, ly) => {
        const k = cyl(lf.get(sx, ly).k, u, side, 0.35);
        if (ly > top - 2) return tn(P.red, 0.4, X, Y, 0);
        return ly < top - 11 ? mt(M.gold, k * 1.05, X, Y, 0.0, 1) : mt(M.verm, k * 0.95, X, Y, 0.1, 1);
      });
    }
  },
});

// ===========================================================================
// The offering box: a sturdy chest with a CLEAR coin slit on its front, a coin dropping in, a lit placard,
// a candle lantern on the lid, coins and offerings at its foot (main), or on a pedestal (upstairs)
// ===========================================================================
export interface DonationP {
  /** The box's width and height (px, lid included); the anchor is its left end on the floor. */
  w: number;
  h: number;
  /** Raised on a pedestal this tall (px): upstairs, so it shows over the balustrade. */
  ped?: number;
  /** The main box: coins and offerings at its foot, the placard and the coin dropping in. */
  main?: boolean;
  /** Round 72 (W-HUNT-72-04): Suppress procedural main offering pavilion when strict 0-deg NB3 sprite owns it! */
  artReplaced?: boolean;
  at?: At;
}

/**
 * (round 2, W1-4) The main offering box as an offering chest on its own stage: a low stone plinth, the chest
 * wider than it is tall (a heavy rim, the slatted top band, the brass slit plate with its clear slit on the
 * front, a cash-coin crest, iron-dark corners), and over it a small frame of two slim posts and a tiled
 * crossbeam with a hanging sign (a gold cash coin) and its own lamp on a bracket off the west post. The
 * anchor is the chest's west end on the floor; w is the chest's width, h its top above the floor.
 */
function offeringStage(c: PaintCtx, lf: LitField, p: DonationP): void {
  const W = p.w, TOP = p.h;
  const side = sideOf(lf, W / 2, -TOP / 2);
  const v = (l: { k: number }, base: number, nx = 0, ny = 0): number => base + (face(l.k, side, nx, ny) - 0.35) * 0.6;
  const PL = Math.round(0.11 * H); // the plinth's height
  // (round 4, W1-b) the frame's posts stand behind the chest, inside its ends (they stood outside them, and the east one
  // was tangent to the bay column's base): the chest is the stage's widest line, the frame a slim gate behind it
  const px0 = 0.1 * W, px1 = 0.9 * W; // the frame's posts
  // (round 4, W1-b) taller (was 1.56 H): the bigger chest's lid needs the room under the sign and the lantern, and the
  // frame's beam and sign now stand clearly in front of the back colonnade's column base behind the chest instead of
  // touching it with the roof's ridge
  const postTop = -2.0 * H;
  // (hall loop round 2, W2-7) its own lantern's light, by what it lands on: the west post's face toward it, the
  // beam's underside, the sign's edge, the chest's rim and lid, a glint along the slit plate's top edge, the coins
  // on the plinth; falling off across the chest away from the lantern (0 .. 1)
  // (round 3, W1-3) the bracket swings inward off the west post, so the lantern hangs over the chest's west end and its
  // pool lands on the lid, the slit plate and the plinth (it hung outside the frame, lighting the post and the wall)
  const LX = px0 + 0.27 * H, LY = -0.95 * H;
  const g = (lx: number, ly: number): number => clamp(1 - Math.hypot((lx - LX) / (1.65 * H), (ly - LY) / (1.35 * H)), 0, 1);
  contact(c, -0.08 * H - 4, W + 0.08 * H + 4, 0.9);

  // --- the pavilion frame (round 5 -> R2): sturdy aged oxblood lacquered columns with crisp dark contours,
  // vertical wood grain, antique bronze collars, carved corner braces & sculpted tiled canopy
  const OFFER_VERM: Ramp = [P.red[3]!, P.red[4]!, P.red[4]!, P.red[5]!, P.umber[3]!, P.umber[4]!, P.umber[5]!];
  for (const [idx, fx] of ([px0, px1] as const).entries()) {
    box(c, lf, side, fx - 8, -PL - 7, fx + 8, -PL + 1, M.stone, 3, 0.25, 1, 2, 0.04);
    lathe(c, fx, postTop, -PL - 7, () => 5.2, (X, Y, u, lx, ly) => {
      if (Math.abs(u) > 0.86) return P.umber[5]!;
      const l = lf.get(lx, ly);
      const gl = g(lx, ly);
      const collar = (ly > -PL - 17 && ly < -PL - 12) || (ly > postTop + 6 && ly < postTop + 11);
      // face toward the chest's inner lantern gets warm highlight; outer edge drops into deep oxblood shadow (never neon!)
      const toLantern = idx === 0 ? u : -u;
      const core = clamp(cyl(l.k + 0.08, u, side, 0.08) + gl * (toLantern > 0 ? 0.34 : 0.08), 0.12, 0.92);
      if (collar) return mt(M.bronze, core * 0.92 + 0.10, X, Y, 0.08, 1, 0.12);
      const gr = grain(lx, ly, 113 + idx, true) * 0.08;
      const wear = ly > -PL - 28 ? vnoise(lx * 0.4, ly * 0.2, 113) * 0.08 : 0;
      return mt(OFFER_VERM, core * 0.84 + gr - wear, X, Y, 0.12, 1, 0.10);
    });
    // carved curved timber knee-brace cradling the crossbeam on the inner side of each post
    const dir = idx === 0 ? 1 : -1;
    poly(c, [fx + dir * 4, postTop + 4, fx + dir * 20, postTop + 4, fx + dir * 13, postTop + 11, fx + dir * 4, postTop + 20], (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const gl = g(lx, ly);
      const edge = Math.abs((lx - fx) * dir + (ly - postTop - 4) - 18) < 2.2;
      return edge ? mt(M.gold, v(l, 0.65) + gl * 0.5, X, Y, 0.1, 1) : mt(M.lacq, v(l, 0.44) + gl * 0.45, X, Y, 0.1, 1);
    });
  }
  const bm0 = postTop - 6, bm1 = postTop + 4;
  rect(c, px0 - 12, bm0, px1 + 12, bm1, (X, Y, lx, ly) => {
    const l = lf.get(lx, ly);
    const e = ly - bm0;
    const end = lx < px0 - 8 || lx > px1 + 8;
    if (e < 1.5) return mt(M.wood, v(l, 0.85, 0, -1), X, Y, 0.0, 1);
    if (end) return mt(M.gold, v(l, 0.65, lx < 0 ? -0.6 : 0.6, 0) + g(lx, ly) * 0.55, X, Y, 0.1, 1);
    return mt(M.lacq, v(l, 0.55) + grain(lx, ly, 97, false) * 0.05 + (bm1 - ly < 2.5 ? g(lx, ly) * 0.95 : 0), X, Y, 0.0, 1);
  });
  // sculpted mini-canopy roof: concave pitch, flying upturned eave tips, dark soffit catching warm lantern bounce,
  // individual staggered tiles with highlighted crowns & troughs, gold-capped ridge & lotus pearl finial
  {
    const cx = (px0 + px1) / 2;
    const halfEave = (px1 - px0) / 2 + 22;
    const rh = Math.round(0.24 * H);
    rect(c, cx - halfEave - 4, bm0 - rh - 8, cx + halfEave + 4, bm0 + 3, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const dx = Math.abs(lx - cx);
      const u = dx / halfEave; // 0 center .. 1 eave tip
      // upturned eave curve: sweeps up smoothly near tips
      const curl = u > 0.68 ? ((u - 0.68) / 0.32) ** 2 * 6.5 : 0;
      const eaveY = bm0 + 1 - curl;
      // concave roof ridge contour tapering in from eave tips toward central ridge bar
      const ridgeHalf = halfEave * 0.54;
      const ridgeY = bm0 - rh;
      const slopeY = dx <= ridgeHalf
        ? ridgeY
        : ridgeY + ((dx - ridgeHalf) / (halfEave - ridgeHalf)) ** 0.85 * (eaveY - ridgeY);
      // golden central pearl finial above the ridge
      if (Math.hypot(lx - cx, ly - (ridgeY - 4.5)) < 3.4) {
        return mt(M.gold, face(l.k + 0.15, side, (lx - cx) / 3.4, (ly - ridgeY + 4.5) / 3.4) * 1.1, X, Y, 0.0, 1);
      }
      // gilt-capped ridge roll with upturned chiwen end horns
      if (ly >= ridgeY - 2.6 && ly < ridgeY + 1.4 && dx <= ridgeHalf + 3) {
        const endHorn = dx > ridgeHalf - 3;
        if (endHorn) return mt(M.gold, face(l.k + 0.1, side, Math.sign(lx - cx) * 0.5, -0.7) * 1.05, X, Y, 0.05, 1);
        return ly < ridgeY - 0.8 ? mt(M.gold, face(l.k + 0.1, side, 0, -1) * 0.95, X, Y, 0.08, 1) : mt(M.tile, face(l.k, side, 0, 0.3) * 0.58, X, Y, 0.18, 1);
      }
      if (dx > halfEave || ly < slopeY || ly > eaveY + 2) return 0;
      // shadowed wooden eave soffit with warm lantern bounce underneath
      if (ly > eaveY) {
        const drip = (((lx - px0) % 6) + 6) % 6 < 3.5;
        return drip ? mt(M.tile, face(l.k, side, 0, 0.4) * 0.55 + g(lx, ly) * 0.35, X, Y, 0.2, 1) : mt(M.lacq, 0.25 + g(lx, ly) * 0.5, X, Y, 0.15, 1);
      }
      // individual barrel tiles: vertical ridges, deep troughs, horizontal overlap courses
      const t = clamp((eaveY - ly) / Math.max(1, eaveY - slopeY), 0, 1);
      const col = Math.floor((lx - (cx - halfEave)) / 5.5);
      const k = ((((lx - (cx - halfEave)) % 5.5) + 5.5) % 5.5) / 5.5;
      const roll = Math.sin(k * Math.PI);
      const course = (((eaveY - ly) % 6.5) + 6.5) % 6.5 < 1.1;
      const toneShift = (hash(col, Math.floor((eaveY - ly) / 6.5), 107) - 0.5) * 0.16;
      return mt(M.tile, face(l.k, side, (k - 0.5) * 1.4, -0.45) * (0.38 + 0.44 * roll) - (course ? 0.14 : 0) + toneShift - t * 0.06, X, Y, 0.12, 1);
    });
  }

  // --- the hanging sign under the beam: dark lacquer in a gold frame, a big gold cash coin on it
  {
    // (round 4, W1-b) a bigger sign for the bigger stage (was 0.5 x 0.32 H)
    const sw = 0.62 * H, sh = 0.4 * H, sx0 = W / 2 - sw / 2, sy0 = bm1 + 0.12 * H, sy1 = sy0 + sh;
    for (const kx of [sx0 + 6, sx0 + sw - 6]) cord(c, kx, bm1, kx, sy0, 0, (X, Y) => tn(M.verm, 0.45, X, Y, 0));
    rect(c, sx0, sy0, sx0 + sw, sy1, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const e = Math.min(lx - sx0, sx0 + sw - lx, ly - sy0, sy1 - ly);
      if (e < 2) return mt(M.gold, v(l, 0.62, 0, ly - sy0 < 2 ? -0.8 : 0.3) + (lx - sx0 < 2 ? g(lx, ly) * 0.8 : g(lx, ly) * 0.3), X, Y, 0.05, 1);
      return mt(M.lacq, v(l, 0.42) + grain(lx, ly, 99, false) * 0.05, X, Y, 0.0, 1);
    });
    cashCoin(c, W / 2, (sy0 + sy1) / 2, sh * 0.34, (X, Y) => tn(M.gold, 0.18, X, Y, 0), (X, Y) => tn(M.gold, 0.55, X, Y, 0), (X, Y) => tn(M.gold, 0.0, X, Y, 0));
  }

  // --- its own lamp: an iron bracket off the west post reaching in over the chest (round 3, W1-3), a small paper
  // lantern hanging from it, lit; its light lands on the chest's lid and slit plate and on the plinth
  {
    const ax = px0 + 0.27 * H, ay = -1.12 * H;
    // the iron arm: its top edge catching the lantern's light, a scroll at its end, a brace up from the post
    rect(c, px0 + 3, ay - 2, ax + 3, ay + 1.5, (X, Y, _lx, ly) => (ly < ay - 0.8 ? tn(M.bronze, 0.35, X, Y, 0) : tn(M.lacq, 0.5, X, Y, 0)));
    rect(c, ax + 2, ay - 5, ax + 5, ay - 1, (X, Y, lx, ly) => (Math.hypot(lx - ax - 3.5, ly - ay + 3) < 2.2 && Math.hypot(lx - ax - 3.5, ly - ay + 3) > 0.9 ? tn(M.bronze, 0.45, X, Y, 0) : 0));
    poly(c, [px0 + 3, ay + 1, px0 + 3, ay + 12, px0 + 14, ay + 1], (X, Y, lx, ly) => (Math.abs((lx - px0 - 3) - (ly - ay - 1)) < 1.6 || lx < px0 + 4.5 ? tn(M.lacq, 0.5, X, Y, 0) : 0));
    const lx0 = ax - 10, lx1 = ax + 10, l0 = ay + 6, l1 = ay + 0.28 * H;
    cord(c, ax, ay + 1, ax, l0, 0, (X, Y) => tn(M.lacq, 0.6, X, Y, 0));
    rect(c, lx0, l0, lx1, l1, (X, Y, lx, ly) => {
      const u = (lx - lx0) / (lx1 - lx0), vv = (ly - l0) / (l1 - l0);
      const round = Math.abs(u - 0.5) < 0.5 - Math.abs(vv - 0.5) * 0.28;
      if (!round) return 0;
      if (vv < 0.1 || vv > 0.9) return mt(M.lacq, 0.45, X, Y, 0.1, 1);
      if (Math.abs(vv - 0.5) < 0.04 || Math.abs(u - 0.5) < 0.04) return tn(P.red, 0.4, X, Y, 0);
      return tn(SCREEN, clamp(0.02 + Math.abs(u - 0.5) * 0.9 + Math.abs(vv - 0.5) * 0.4, 0, 1), X, Y, 0.45);
    });
    rect(c, ax - 1, l1, ax + 1, l1 + 6, (X, Y) => tn(P.red, 0.35, X, Y, 0));
  }

  // --- the plinth (R2): carved weathered stone blocks with crisp dark mortar joints, chipped upper bevel & warm bounce
  rect(c, -0.08 * H, -PL, W + 0.08 * H, 0, (X, Y, lx, ly) => {
    const l = lf.get(lx, ly);
    const vv = (ly + PL) / PL;
    const bx0 = -0.08 * H, bx1 = W + 0.08 * H;
    if (lx < bx0 + 1.2 || lx > bx1 - 1.2 || ly > -1.0) return P.umber[4]!;
    const nx = lx < bx0 + 3.5 ? -0.8 : lx > bx1 - 3.5 ? 0.8 : 0;
    const chip = fbm(lx * 0.35, ly * 0.35, 101, 2) > 0.72 ? 0.14 : 0;
    const joint = (Math.abs(lx - W * 0.28) < 0.9 || Math.abs(lx - W * 0.72) < 0.9) && vv > 0.22;
    const coarse = (fbm(lx * 0.18, ly * 0.22, 105, 2) - 0.5) * 0.16;
    const blkTone = lx < W * 0.28 ? -0.05 : lx > W * 0.72 ? 0.04 : 0.0;
    if (joint || Math.abs(vv - 0.24) < 0.08) return mt(M.stone, 0.26, X, Y, 0.2, 1);
    const base = vv < 0.22 ? 0.56 : 0.38;
    return mt(M.stone, v(l, base, nx, vv < 0.22 ? -0.9 : 0) + blkTone + coarse - chip - (vv > 0.82 ? 0.10 : 0) + g(lx, ly) * (vv < 0.22 ? 0.32 : 0.18), X, Y, 0.22, 1, 0.14);
  });

  // --- the chest: body, corners, crest, the slit plate, the slatted band, the heavy rim
  const b1 = -PL, rim = Math.round(0.07 * H), slats = Math.round(0.09 * H);
  const r0 = -TOP, r1 = r0 + rim, s1 = r1 + slats;
  rect(c, 0, s1, W, b1, (X, Y, lx, ly) => {
    const l = lf.get(lx, ly);
    const u = lx / W, vv = (ly - s1) / (b1 - s1);
    const [nx, ny] = bevel(u, vv, 3 / W, 3 / (b1 - s1));
    // the front's two boards with a seam, the grain running across
    const seam = Math.abs(vv - 0.55) < 0.03;
    // (round 4, W2-j: weathered timber lit by the lantern went beige, an ordered-dither field like pegboard, under a
    // salmon lip) dark lacquered timber: the lantern lays a sheen along the upper board and a step on the bevels turned
    // to it, never a wash, so the brass slit plate is the chest's brightest thing; the lacquer crazed and rubbed back to
    // the wood low on the corners
    const gl = g(lx, ly);
    const sheen = Math.abs(vv - 0.18) < 0.06 && gl > 0.25 ? 0.14 : 0;
    const rub = (u < 0.06 || u > 0.94) && vv > 0.7 && fbm(lx * 0.3, ly * 0.3, 109, 2) > 0.55;
    if (rub) return mt(M.wood, v(l, 0.4, nx, ny) + gl * 0.3, X, Y, 0.35, 1, 0.2);
    return mt(M.lacq, v(l, seam ? 0.08 : 0.28, nx, ny) + grain(lx, ly, 103, false) * 0.06 - vv * 0.05 + gl * 0.42 + sheen, X, Y, 0.0, 1, 0.2);
  });
  // bronze corner straps: an L of bronze over each corner, its studs, its lit edges toward the lantern
  const ST = Math.max(9, Math.round(0.13 * H)), SW = 3.2;
  for (const [fx, fy, sx, sy] of [[0, s1, 1, 1], [W, s1, -1, 1], [0, b1, 1, -1], [W, b1, -1, -1]] as const) {
    rect(c, Math.min(fx, fx + sx * ST), Math.min(fy, fy + sy * ST), Math.max(fx, fx + sx * ST), Math.max(fy, fy + sy * ST), (X, Y, lx, ly) => {
      const dx = Math.abs(lx - fx), dy = Math.abs(ly - fy);
      if (dx > SW && dy > SW) return 0;
      // the strap's tip cut in a small trefoil
      const along = Math.max(dx, dy);
      if (along > ST - 2 && Math.min(dx, dy) > SW - 1) return 0;
      const stud = (Math.abs(dx - ST * 0.62) < 1 && dy < SW - 1) || (Math.abs(dy - ST * 0.62) < 1 && dx < SW - 1);
      const l = lf.get(lx, ly);
      if (stud) return mt(M.bronze, v(l, 0.85, -0.5, -0.5) + g(lx, ly) * 0.6, X, Y, 0.0, 1, 0);
      const edge = (dx > SW - 1 && dy <= SW) || (dy > SW - 1 && dx <= SW);
      return mt(M.bronze, v(l, edge ? 0.5 : 0.36, sx * -0.3, sy * 0.3) + g(lx, ly) * 0.55, X, Y, 0.15, 1, 0.2);
    });
  }
  // the crest on the lower board: a gold cash coin
  cashCoin(c, W / 2, s1 + (b1 - s1) * 0.68, Math.min(7, (b1 - s1) * 0.22), (X, Y) => tn(M.gold, 0.22, X, Y, 0), (X, Y) => tn(M.gold, 0.6, X, Y, 0), (X, Y) => tn(M.gold, 0.02, X, Y, 0));
  // the slit plate: a brass plate across the upper board, its top edge catching the light, the slit black
  {
    const slW = Math.round(W * 0.5), slY = s1 + 7;
    const ex0 = W / 2 - slW / 2 - 6, ex1 = W / 2 + slW / 2 + 6, ey0 = s1 + 2, ey1 = s1 + 13;
    rect(c, ex0, ey0, ex1, ey1, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const u = (lx - ex0) / (ex1 - ex0), vv = (ly - ey0) / (ey1 - ey0);
      const rivet = Math.abs(vv - 0.5) < 0.16 && (Math.abs(u - 0.05) < 0.025 || Math.abs(u - 0.95) < 0.025);
      if (rivet) return tn(M.gold, 0.6, X, Y, 0);
      // the glint: the plate's top edge catching the lantern, hottest at its lantern end, running out across it
      if (ly < ey0 + 1) return g(lx, ly) > 0.12 + hash(Math.floor(lx), 3, 107) * 0.06 ? P.paper[0]! : mt(M.gold, v(l, 0.95, 0, -0.9) + g(lx, ly), X, Y, 0.0, 1);
      if (ly < ey0 + 2.2 && g(lx, ly) > 0.2) return tn(M.gold, 0.0, X, Y, 0);
      if (ly > ey1 - 1.2) return mt(M.gold, v(l, 0.35, 0, 0.8), X, Y, 0.0, 1);
      return mt(M.gold, v(l, 0.72, (u - 0.5) * 0.6, 0) + g(lx, ly) * 0.8, X, Y, 0.0, 1);
    });
    rect(c, W / 2 - slW / 2, slY - 1, W / 2 + slW / 2, slY, (X, Y) => tn(M.gold, 0.0, X, Y, 0));
    rect(c, W / 2 - slW / 2, slY, W / 2 + slW / 2, slY + 3, () => P.ink[0]!);
    // a coin going into the slit: its upper half still out, glinting
    const cx = W / 2 + 6, cr = 3.6;
    rect(c, cx - cr, slY - cr, cx + cr, slY, (X, Y, lx, ly) => {
      const d = Math.hypot(lx - cx, ly - slY) / cr;
      if (d > 1) return 0;
      return d > 0.75 ? tn(M.gold, 0.5, X, Y, 0) : lx < cx && ly < slY - 1.5 ? tn(M.gold, 0.0, X, Y, 0) : tn(M.gold, 0.22, X, Y, 0);
    });
  }
  // the slatted band over the plate: the top's slats seen end-on, dark gaps between them
  rect(c, 1, r1, W - 1, s1, (X, Y, lx, ly) => {
    const l = lf.get(lx, ly);
    const k = ((lx - 1) % 7 + 7) % 7;
    const gap = k > 4.5;
    if (ly > s1 - 1.2) return mt(M.lacq, v(l, 0.2), X, Y, 0.0, 1);
    if (gap) return mt(M.lacq, v(l, 0.12), X, Y, 0.0, 1);
    return mt(M.wood, v(l, k < 1 ? 0.78 : 0.6, k < 1 ? -0.5 : 0.3, 0) + g(lx, ly) * (k < 1.5 ? 1.1 : 0.7), X, Y, 0.1, 1);
  });
  // the heavy rim: overhanging, a bright top lip, gold end caps, a dark underside line
  rect(c, -4, r0, W + 4, r1, (X, Y, lx, ly) => {
    const l = lf.get(lx, ly);
    const vv = ly - r0;
    const cap = lx < 1 || lx > W - 1;
    // (its top lip a gold-lit line where the lantern is nearest, a step under the slit plate's glint)
    if (vv < 1.5) return g(lx, ly) > 0.3 ? tn(M.gold, 0.15, X, Y, 0) : mt(M.lacq, v(l, 0.62, 0, -1) + g(lx, ly) * 0.7, X, Y, 0.0, 1, 0);
    if (r1 - ly < 1.5) return mt(M.lacq, v(l, 0.18, 0, 0.8), X, Y, 0.0, 1);
    if (cap) return mt(M.bronze, v(l, 0.6, lx < 0 ? -0.6 : 0.6, 0) + g(lx, ly) * 0.4, X, Y, 0.1, 1, 0);
    // (round 4: lit red lacquer went salmon) an oxblood lacquer rim, the lantern's light a sheen along it, not a wash
    return mt(M.verm, v(l, 0.32) + grain(lx, ly, 105, false) * 0.05 + g(lx, ly) * (vv < 3.5 ? 0.55 : 0.35), X, Y, 0.4, 1, 0.2);
  });

  // --- offerings on the plinth: coins scattered and a short stack, a mandarin on a dish
  const py = -PL;
  for (const [ox, oy] of [[-5, 0], [-2, 0], [W + 2, 0], [W + 5, -1]] as const) {
    const gc = g(ox, py + oy);
    rect(c, ox - 2, py + oy - 1.5, ox + 2, py + oy, (X, Y, lx, ly) => (ly < py + oy - 0.6 && lx < ox + 1 ? (gc > 0.2 ? P.paper[0]! : tn(M.gold, 0.0, X, Y, 0)) : lx < ox ? tn(M.gold, 0.12 - gc * 0.12, X, Y, 0) : tn(M.gold, 0.42 - gc * 0.3, X, Y, 0)));
  }
  coinStack(c, W + 0.02 * H, py, 5, 3, (X, Y) => tn(M.gold, 0.25, X, Y, 0), (X, Y) => tn(M.gold, 0.6, X, Y, 0), (X, Y) => tn(M.gold, 0.0, X, Y, 0));
  rect(c, -0.075 * H, py - 2, -0.075 * H + 11, py, (X, Y) => tn(P.paper, 0.45, X, Y, 0));
  {
    const mx = -0.075 * H + 5.5, my = py - 5.5;
    rect(c, mx - 4, my - 4, mx + 4, my + 4, (X, Y, lx, ly) => {
      const d = Math.hypot((lx - mx) / 3.6, (ly - my) / 3.4);
      if (d > 1) return 0;
      if (ly < my - 2.5 && Math.abs(lx - mx) < 1) return tn(P.moss, 0.4, X, Y, 0);
      return tn(P.ember, clamp(0.62 + (lx - mx) / 3.6 * 0.15 + (ly - my) / 3.4 * 0.12, 0, 1), X, Y, 0.3);
    });
  }
}

export const donation = definePainter<DonationP>("hall.donation", {
  bounds(p) {
    if (p.main && !p.ped) return [-0.5 * H, -2.35 * H, p.w + 0.35 * H, 6];
    return [-0.3 * H, -(p.ped ?? 0) - p.h - 0.55 * H, p.w + 0.3 * H, 6];
  },
  paint(c, p) {
    if (p.artReplaced) {
      contact(c, -2, p.w + 2, 0.85);
      return;
    }
    const lf = new LitField(HALL_LIGHT, p.at, 6);
    if (p.main && !p.ped) {
      offeringStage(c, lf, p);
      return;
    }
    const W = p.w, Hb = p.h, ped = p.ped ?? 0;
    const side = sideOf(lf, W / 2, -ped - Hb / 2);
    const base = -ped;
    if (ped > 0) {
      // Sculpted stepped cool-limestone lotus plinth (ZERO Bayer!), bronze collar, fluted oxblood pillar & carved lotus capital
      contact(c, W * 0.08, W * 0.92, 0.65);
      const pcx = W / 2, baseHalf = W * 0.42;
      rect(c, pcx - baseHalf - 1, -13, pcx + baseHalf + 1, 0, (X, Y, lx, ly) => {
        const adx = Math.abs(lx - pcx);
        const l = lf.get(lx, ly);
        if (ly < -9.5) {
          const hw = W * 0.21;
          if (adx > hw) return 0;
          if (adx > hw - 0.9 || ly < -12.5) return P.umber[5]!;
          return mt(M.bronze, cyl(Math.max(l.k, 0.46), (lx - pcx) / hw, side, 0.25) * 0.96, X, Y, 0.05, 1);
        }
        const t = (ly + 9.5) / 9.5;
        const hw = t < 0.36 ? baseHalf * 0.72 : baseHalf;
        if (adx > hw) return 0;
        if (adx > hw - 1.0 || ly > -1.0) return P.umber[5]!;
        if (Math.abs(t - 0.36) < 0.08) return P.karst[7]!;
        const topLip = t < 0.14 || (t >= 0.36 && t < 0.48);
        return mt(BOARD_STONE, face(Math.max(l.k, 0.38), side, (lx - pcx) / Math.max(1, hw) * 0.6, topLip ? -0.9 : 0.1) * 0.88 - (t > 0.82 ? 0.14 : 0), X, Y, 0.18, 0.96);
      });
      // Fluted dark-oxblood & lacquer pedestal pillar with antique-bronze mid ring
      lathe(c, pcx, base + 5, -12, () => W * 0.16, (X, Y, u, _lx, ly) => {
        if (Math.abs(u) > 0.84) return P.umber[5]!;
        const k = cyl(Math.max(lf.get(pcx, ly).k, 0.42), u, side, 0.22);
        const midBand = Math.abs(ly - (base + (-12 - base) * 0.5)) < 2.2;
        if (midBand) return mt(M.bronze, k * 0.96, X, Y, 0.06, 1);
        return mt(BOARD_VERM, k * 0.84, X, Y, 0.16, 1);
      });
      // Carved curved lotus-bracket capital cradling the golden tray plate under the chest
      for (const dir of [-1, 1] as const) {
        poly(c, [pcx + dir * (W * 0.14), base + 5, pcx + dir * (W * 0.42), base + 5, pcx + dir * (W * 0.28), base + 10, pcx + dir * (W * 0.14), base + 15], (X, Y, lx, ly) => {
          const edge = Math.abs((lx - pcx) * dir + (ly - (base + 5)) - W * 0.42) < 1.5;
          return edge ? P.gold[2]! : mt(M.lacq, face(Math.max(lf.get(lx, ly).k, 0.4), side) * 0.56, X, Y, 0.14, 1);
        });
      }
      // Molded antique-gold tray collar under the chest (exact base..base+5 for hall.offeringlife!)
      rect(c, W * 0.06, base, W * 0.94, base + 5.5, (X, Y, lx, ly) => {
        const e = Math.min(lx - W * 0.06, W * 0.94 - lx, ly - base, base + 5.5 - ly);
        if (e < 0.9) return P.umber[5]!;
        return mt(M.gold, face(Math.max(lf.get(lx, ly).k, 0.48), side, 0, ly < base + 2 ? -0.9 : 0.4) * 0.96, X, Y, 0.04, 1);
      });
    } else {
      contact(c, -2, W + 2, 0.9);
    }
    // Carved dark-lacquer feet & oxblood chest body with crisp 1px dark-umber contours & antique-gold bands
    const footH = 5;
    for (const fx of [2, W - 9]) {
      rect(c, fx, base - footH, fx + 7, base, (X, Y, lx, ly) => {
        const e = Math.min(lx - fx, fx + 7 - lx, ly - (base - footH), base - ly);
        if (e < 0.85) return P.umber[5]!;
        return mt(M.lacq, face(Math.max(lf.get(lx, ly).k, 0.4), side) * 0.62, X, Y, 0.1, 1);
      });
    }
    const lidH = 0.1 * H;
    const b0 = base - Hb + lidH, b1 = base - footH;
    rect(c, 0, b0, W, b1, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const u = lx / W, v = (ly - b0) / (b1 - b0);
      const e = Math.min(lx, W - lx, ly - b0, b1 - ly);
      if (e < 0.95) return P.umber[5]!;
      const [nx, ny] = bevel(u, v, 3 / W, 3 / (b1 - b0));
      const band = Math.abs(v - 0.84) < 0.055;
      if (band) return mt(M.gold, face(Math.max(l.k, 0.48), side, nx, -0.3) * 0.96, X, Y, 0.04, 1);
      const slats = (((lx % 8) + 8) % 8) < 1.1 && v > 0.45 && v < 0.78;
      if (slats) return P.umber[5]!;
      return mt(BOARD_VERM, face(Math.max(l.k, 0.42), side, nx, ny) * 0.86 + grain(lx, ly, 51) * 0.05 - v * 0.08, X, Y, 0.12, 1);
    });
    for (const [fx, fy, sx, sy] of [[0, b0, 1, 1], [W, b0, -1, 1], [0, b1, 1, -1], [W, b1, -1, -1]] as const) fitting(c, lf, side, fx, fy, sx, sy, 6);
    // Carved overhanging lid with dark-umber contour, bronze end-caps & gilded underside bead
    rect(c, -4, base - Hb, W + 4, b0 + 1, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const v = ly - (base - Hb);
      if (lx < -3 || lx > W + 3 || v < 0.85 || ly > b0 + 0.2) return P.umber[5]!;
      if (lx < 0.5 || lx > W - 0.5) return mt(M.bronze, face(Math.max(l.k, 0.46), side, lx < 0 ? -0.6 : 0.6, -0.3) * 0.92, X, Y, 0.06, 1);
      if (v < 2.0) return mt(M.wood, face(Math.max(0.58, l.k), side, 0, -1) * 1.22, X, Y, 0.02, 1);
      if (v > lidH - 2.2) return mt(M.gold, face(Math.max(l.k, 0.46), side, 0, 0.4) * 0.88, X, Y, 0.06, 1);
      return mt(BOARD_VERM, face(Math.max(l.k, 0.40), side, 0, -0.2) * 0.68, X, Y, 0.14, 1);
    });
    // the slit: a black slot on the front just under the lid, a brass escutcheon round it, a lit lip over it
    const slW = Math.min(22, W * 0.46), slY = b0 + 5;
    const ex0 = W / 2 - slW / 2 - 5, ex1 = W / 2 + slW / 2 + 5, ey0 = slY - 4, ey1 = slY + 7;
    rect(c, ex0, ey0, ex1, ey1, (X, Y, lx, ly) => {
      const u = (lx - ex0) / (ex1 - ex0), v = (ly - ey0) / (ey1 - ey0);
      const rr = Math.hypot(Math.max(0, Math.abs(u - 0.5) - 0.4) * (ex1 - ex0), Math.max(0, Math.abs(v - 0.5) - 0.2) * (ey1 - ey0));
      if (rr > 3.2) return 0;
      const l = lf.get(lx, ly);
      const edge = rr > 2.2 || v < 0.1 || v > 0.9;
      const rivet = Math.abs(v - 0.5) < 0.18 && (Math.abs(u - 0.07) < 0.04 || Math.abs(u - 0.93) < 0.04);
      if (rivet) return tn(M.gold, 0.05, X, Y, 0);
      return mt(M.gold, face(Math.max(0.5, l.k), side, (u - 0.5) * 0.8, (v - 0.5) * 1.2) * (edge ? 0.7 : 1.0), X, Y, 0.0, 1);
    });
    rect(c, W / 2 - slW / 2, slY - 1, W / 2 + slW / 2, slY, (X, Y) => tn(M.gold, 0.0, X, Y, 0));
    rect(c, W / 2 - slW / 2, slY, W / 2 + slW / 2, slY + 3, () => P.ink[0]!);
    if (p.main) {
      // a coin going into the slit: its upper half still out, glinting
      const cx = W / 2 + 4, cr = 3.6;
      rect(c, cx - cr, slY - cr, cx + cr, slY, (X, Y, lx, ly) => {
        const d = Math.hypot(lx - cx, ly - slY) / cr;
        if (d > 1) return 0;
        return d > 0.75 ? tn(M.gold, 0.5, X, Y, 0) : lx < cx && ly < slY - 1.5 ? tn(M.gold, 0.0, X, Y, 0) : tn(M.gold, 0.22, X, Y, 0);
      });
    }
    // a lit placard standing on the lid at the left ("offerings"), a candle lantern on the right
    {
      const qx0 = 2, qx1 = qx0 + Math.max(11, W * 0.24), qy1 = base - Hb, qy0 = qy1 - 0.24 * H;
      rect(c, qx0 + 3, qy1 - 3, qx1 - 3, qy1, (X, Y) => tn(M.lacq, 0.5, X, Y, 0));
      rect(c, qx0, qy0, qx1, qy1 - 2, (X, Y, lx, ly) => {
        const l = lf.get(lx, ly);
        const e = Math.min(lx - qx0, qx1 - lx, ly - qy0, qy1 - 2 - ly);
        if (e < 1.5) return mt(M.wood, face(l.k, side) * 0.7, X, Y, 0.2, 1);
        return mt(M.paper, face(Math.max(0.6, l.k), side) * 1.05, X, Y, 0.0, 0.8);
      });
      // (round 2, W1-2) wordless: a cash coin in red ink
      cashCoin(c, (qx0 + qx1) / 2, (qy0 + qy1 - 2) / 2, Math.min((qx1 - qx0) / 2 - 2.5, 5), (X, Y) => tn(P.red, 0.4, X, Y, 0), (X, Y) => tn(P.red, 0.6, X, Y, 0));
      const lx0 = W - 12, lx1 = W - 2, l0 = qy1 - 0.19 * H, l1 = qy1 - 2;
      rect(c, lx0, l0, lx1, l1, (X, Y, lx, ly) => {
        const u = (lx - lx0) / (lx1 - lx0), v = (ly - l0) / (l1 - l0);
        if (v < 0.12 || v > 0.86 || u < 0.15 || u > 0.85) return mt(M.lacq, 0.45, X, Y, 0.1, 1);
        return tn(SCREEN, clamp(Math.abs(u - 0.5) * 0.8 + Math.abs(v - 0.55) * 0.5, 0, 1), X, Y, 0.4);
      });
      rect(c, lx0 + 1, l1, lx1 - 1, qy1, (X, Y) => tn(M.lacq, 0.55, X, Y, 0));
    }
    if (p.main && ped === 0) {
      // at its foot: coins (scattered and a little stack), a tied bundle of slips, a mandarin on a dish
      for (const [ox, oy] of [[-6, -1], [-3, 0], [W + 3, -1], [W + 6, 0], [W / 2 - 8, 1]] as const) {
        rect(c, ox - 2, oy - 1.5, ox + 2, oy, (X, Y, lx) => (lx < ox ? tn(M.gold, 0.15, X, Y, 0) : tn(M.gold, 0.45, X, Y, 0)));
      }
      for (let i = 0; i < 3; i++) rect(c, W + 1 - i * 0.5, -2 - i * 2, W + 6 - i * 0.5, -i * 2, (X, Y, lx) => (lx < W + 4 ? tn(M.gold, 0.1, X, Y, 0) : tn(M.gold, 0.35 + i * 0.05, X, Y, 0)));
      // the dish and its mandarin, left of the box
      rect(c, -15, -2, -4, 0, (X, Y) => tn(P.paper, 0.45, X, Y, 0));
      rect(c, -13, -9, -6, -2, (X, Y, lx, ly) => {
        const d = Math.hypot((lx + 9.5) / 3.6, (ly + 5.5) / 3.4);
        if (d > 1) return 0;
        if (ly < -8 && Math.abs(lx + 9.5) < 1) return tn(P.moss, 0.4, X, Y, 0);
        return tn(P.ember, clamp(0.62 + (lx + 9.5) / 3.6 * 0.15 + (ly + 5.5) / 3.4 * 0.12, 0, 1), X, Y, 0.3);
      });
    }
  },
});

// ===========================================================================
// The sponsors' board: a ranking. A header plaque under a small tiled cap, then name tablets hung in
// rank order on a dark backing: the first larger and gold, then silver, bronze and plain wood, each a
// different length like the names on it (strokes only: no real names until the first real sponsor)
// ===========================================================================
const SILVER: Ramp = [P.snow[0]!, P.cloud[2]!, P.cloud[4]!, P.stone[3]!, P.stone[5]!, P.lacquer[1]!, P.lacquer[3]!];
const BOARD_STONE: Ramp = [P.karst[1]!, P.karst[2]!, P.karst[3]!, P.karst[4]!, P.karst[5]!, P.karst[6]!, P.karst[7]!, P.umber[5]!];
const BOARD_VERM: Ramp = [P.red[2]!, P.red[3]!, P.red[4]!, P.red[5]!, P.umber[3]!, P.umber[4]!, P.umber[5]!];

export const ranking = definePainter<{ w: number; h: number; at?: At }>("hall.ranking", {
  bounds(p) {
    return [-0.35 * H, -p.h - 0.3 * H, p.w + 0.45 * H, 6];
  },
  paint(c, p) {
    const lf = new LitField(HALL_LIGHT, p.at, 8);
    const W = p.w, Ht = p.h;
    const side = sideOf(lf, W / 2, -Ht * 0.6);
    contact(c, -8, W + 8, 0.7);
    const headH = 0.36 * H;
    const bx0 = 11, bx1 = W - 11, by0 = -Ht + headH + 2, by1 = -0.3 * H;

    // 1. Stepped cool-limestone drum plinths (ZERO Bayer!), bronze collars, contoured lacquer posts & carved lower apron
    for (const [idx, fx] of ([5, W - 5] as const).entries()) {
      const baseHalf = 0.12 * H + 1;
      rect(c, fx - baseHalf - 1, -13, fx + baseHalf + 1, 0, (X, Y, lx, ly) => {
        const l = lf.get(lx, ly);
        const adx = Math.abs(lx - fx);
        // Antique-bronze post shoe collar above stone plinth
        if (ly < -9) {
          const hw = 4.6;
          if (adx > hw) return 0;
          if (adx > hw - 0.9 || ly < -12.2) return P.umber[5]!;
          return mt(M.bronze, cyl(Math.max(l.k, 0.42), (lx - fx) / hw, side, 0.25) * 0.96, X, Y, 0.06, 1);
        }
        const t = (ly + 9) / 9;
        const hw = t < 0.35 ? baseHalf * 0.76 : baseHalf;
        if (adx > hw) return 0;
        if (adx > hw - 1.0 || ly > -1.0) return P.umber[5]!;
        if (Math.abs(t - 0.35) < 0.08) return P.karst[7]!;
        const topLip = t < 0.14 || (t >= 0.35 && t < 0.48);
        const u = (lx - fx) / Math.max(1, hw);
        const strata = (fbm(lx * 0.28, ly * 0.36, 21 + idx * 7, 2) - 0.5) * 0.12;
        return mt(BOARD_STONE, face(Math.max(l.k, 0.36), side, u * 0.6, topLip ? -0.9 : 0.1) * 0.88 + strata - (t > 0.82 ? 0.14 : 0), X, Y, 0.18, 0.96);
      });
      lathe(c, fx, -Ht + headH, -12, () => 4.0, (X, Y, u, lx, ly) => {
        if (Math.abs(u) > 0.84) return P.umber[5]!;
        const l = lf.get(lx, ly);
        const k = cyl(Math.max(l.k, 0.38), u, side, 0.22);
        const ringBand = Math.abs(ly - (by1 + 3)) < 2.2 || Math.abs(ly - (-Ht + headH + 5)) < 2.0;
        if (ringBand) return mt(M.bronze, k * 0.96, X, Y, 0.06, 1);
        return mt(M.lacq, k * 0.86, X, Y, 0.05, 1);
      });
    }
    // Carved dark-lacquer lower stretcher rail & gold-lined openwork fret apron between the feet
    rect(c, 9, by1 + 6, W - 9, -8, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const isRail = ly > -13 && ly < -8.5;
      const isBrace = (lx < 22 || lx > W - 22) && ly < by1 + 14;
      const isMid = Math.abs(lx - W / 2) < 11 && ly < by1 + 13;
      if (isRail) {
        if (ly < -12.0 || ly > -9.3) return P.umber[5]!;
        return mt(M.wood, face(Math.max(l.k, 0.38), side, 0, ly < -11.0 ? -0.7 : 0.2) * 0.72, X, Y, 0.18, 1);
      }
      if (isBrace) {
        const edge = lx < 12 || lx > W - 12 || ly > by1 + 12.6;
        return edge ? mt(M.gold, face(Math.max(l.k, 0.42), side) * 0.72, X, Y, 0.1, 1) : mt(M.lacq, face(Math.max(l.k, 0.35), side) * 0.48, X, Y, 0.18, 1);
      }
      if (isMid) {
        const d = Math.hypot((lx - W / 2) / 9, (ly - (by1 + 9.5)) / 3.5);
        if (d > 1) return 0;
        return d > 0.72 ? mt(M.gold, face(Math.max(l.k, 0.45), side) * 0.78, X, Y, 0.08, 1) : mt(BOARD_VERM, face(Math.max(l.k, 0.40), side) * 0.65, X, Y, 0.2, 1);
      }
      return 0;
    });

    // 2. Dark rosewood lacquer backing with antique-gold corner key-fret (huiwen) inlay & carved oxblood-gold base rail
    rect(c, bx0, by0, bx1, by1, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const e = Math.min(lx - bx0, bx1 - lx, ly - by0, by1 - ly);
      if (e < 1.1) return P.umber[5]!;
      if (Math.abs(e - 3.0) < 0.75) return mt(M.gold, face(Math.max(l.k, 0.44), side) * 0.72, X, Y, 0.14, 1);
      // Subtle recessed gold corner key-fret notches inside the 4 corners of the backing
      const cx0 = Math.min(lx - bx0, bx1 - lx), cy0 = Math.min(ly - by0, by1 - ly);
      if (cx0 > 5 && cx0 < 12 && cy0 > 5 && cy0 < 12 && (Math.abs(cx0 - 6.5) < 0.7 || Math.abs(cy0 - 6.5) < 0.7 || (cx0 > 8.5 && Math.abs(cy0 - 9.5) < 0.7))) {
        return mt(M.gold, face(Math.max(l.k, 0.42), side) * 0.52, X, Y, 0.26, 1);
      }
      const panelGroove = Math.abs(lx - (bx0 + bx1) / 2) < 0.6 ? -0.05 : 0;
      return mt(M.lacq, face(Math.max(l.k, 0.34), side) * (e < 2.2 ? 0.56 : 0.40) + panelGroove + grain(lx, ly, 55, true) * 0.05, X, Y, 0.14, 1);
    });
    // Carved base rail with crisp gold upper bead & dark contour
    rect(c, bx0 - 4, by1, bx1 + 4, by1 + 6.5, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const e = ly - by1;
      if (e > 5.5 || lx < bx0 - 3 || lx > bx1 + 3) return P.umber[5]!;
      if (e < 1.3) return mt(M.gold, face(Math.max(l.k, 0.46), side, 0, -0.9) * 0.92, X, Y, 0.06, 1);
      return mt(M.wood, face(Math.max(l.k, 0.38), side, 0, 0.2) * 0.68 + grain(lx, ly, 57, false) * 0.06, X, Y, 0.2, 1);
    });
    for (const [fx, fy, sx, sy] of [[bx0 + 1, by0 + 1, 1, 1], [bx1 - 1, by0 + 1, -1, 1], [bx0 + 1, by1 - 1, 1, -1], [bx1 - 1, by1 - 1, -1, -1]] as const) {
      fitting(c, lf, side, fx, fy, sx, sy, 5);
    }

    // 3. Imperial oxblood-vermilion lacquer header in gilded filigree frame (exact hx0..hx1/hy0..hy1 for hall.rankinglife!)
    const hx0 = -6, hx1 = W + 6, hy0 = -Ht, hy1 = -Ht + headH;
    rect(c, hx0, hy0, hx1, hy1, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const e = Math.min(lx - hx0, hx1 - lx, ly - hy0, hy1 - ly);
      if (e < 0.8) return P.umber[5]!;
      if (e < 2.2) return mt(M.gold, face(Math.max(l.k, 0.5), side, 0, ly - hy0 < 2.2 ? -0.9 : 0.5) * 1.0, X, Y, 0.0, 1);
      if (e < 3.6) return P.umber[5]!;
      // Fine antique-gold corner pin dots inside the vermilion header panel
      const cx0 = Math.min(lx - hx0, hx1 - lx), cy0 = Math.min(ly - hy0, hy1 - ly);
      if (Math.abs(cx0 - 6.5) < 1.1 && Math.abs(cy0 - 6.5) < 1.1) return P.gold[1]!;
      return mt(BOARD_VERM, face(Math.max(l.k, 0.42), side) * 0.84 + grain(lx, ly, 59, false) * 0.05, X, Y, 0.12, 1);
    });
    // Twin hanging crimson-and-gold silk tassels suspended from the outer header corners
    for (const tx of [hx0 + 2, hx1 - 2]) {
      rect(c, tx - 1.5, hy1, tx + 1.5, hy1 + 13, (_X, _Y, lx, ly) => {
        const dy = ly - hy1;
        if (dy < 3) return Math.abs(lx - tx) < 1.3 ? P.gold[1]! : 0;
        return Math.abs(lx - tx) < 1.1 ? (dy > 9 ? P.red[5]! : P.red[3]!) : 0;
      });
    }
    {
      const ccx = W / 2, ccy = (hy0 + hy1) / 2, cr = headH * 0.36;
      cashCoin(c, ccx, ccy, cr, (X, Y) => tn(M.gold, 0.15, X, Y, 0), (X, Y) => tn(M.gold, 0.5, X, Y, 0), (X, Y) => tn(M.gold, 0.0, X, Y, 0));
      const goldC = (X: number, Y: number): number => tn(M.gold, 0.15, X, Y, 0);
      cloudScroll(c, hx0 + 14, ccy, 5, 1, ccx - cr - 6 - (hx0 + 14), goldC);
      cloudScroll(c, hx1 - 14, ccy, 5, -1, hx1 - 14 - (ccx + cr + 6), goldC);
    }
    // Carved dark-lacquer ruyi cresting board along header top with crisp dark outline & gilt profile bead
    {
      const ry1 = hy0, cxm = W / 2, half = (hx1 - hx0) / 2 + 2;
      const prof = (lx: number): number => {
        const u = (lx - cxm) / half;
        const au = Math.abs(u);
        const peak = au < 0.3 ? 0.2 * H * Math.sqrt(Math.max(0, 1 - (au / 0.3) ** 2)) + 0.05 * H : 0;
        const neck = au < 0.38 ? 0.05 * H * (1 - au / 0.38) : 0;
        const scroll = au > 0.3 ? (0.07 * H + 0.03 * H * Math.sin((au - 0.3) / 0.7 * Math.PI * 1.5)) * (1 - Math.max(0, au - 0.85) / 0.15) : 0;
        return Math.max(peak, neck, scroll);
      };
      rect(c, hx0 - 2, ry1 - 0.3 * H - 1, hx1 + 2, ry1, (X, Y, lx, ly) => {
        const top = ry1 - prof(lx);
        if (ly < top - 1) return 0;
        if (ly < top) return P.umber[5]!;
        const l = lf.get(lx, ly);
        const e = ly - top;
        if (e < 1.5) return mt(M.gold, face(Math.max(l.k, 0.48), side, 0, -0.8) * 0.96, X, Y, 0.04, 1);
        if (e < 2.6) return P.umber[5]!;
        const u = (lx - cxm) / half;
        if (Math.abs(u) < 0.26 && ly < ry1 - 0.06 * H) {
          const cl = ruyiMark(lx - cxm, ly - (ry1 - 0.15 * H), 0.075 * H);
          if (cl === 2) return mt(M.gold, face(Math.max(l.k, 0.45), side) * 0.78, X, Y, 0.12, 1);
          if (cl === 1) return mt(BOARD_VERM, face(Math.max(l.k, 0.45), side) * 0.78, X, Y, 0.14, 1);
        }
        return mt(M.lacq, face(Math.max(l.k, 0.36), side, 0, -0.2) * 0.56 + grain(lx, ly, 61, false) * 0.05, X, Y, 0.12, 1);
      });
    }

    // 4. Hanging carved metallic & oxblood-lacquer patron plaques (exact dims/positions for hall.rankinglife!)
    const tabs: [number, number, Ramp][] = [[0.8, 0.24, M.gold], [0.7, 0.17, SILVER], [0.66, 0.17, P.bronze], [0.58, 0.14, BOARD_VERM], [0.48, 0.14, BOARD_VERM], [0.53, 0.14, BOARD_VERM]];
    let ty = by0 + 9;
    tabs.forEach(([fw, fh, ramp], i) => {
      const tw = (bx1 - bx0) * fw + (i === 0 ? 10 : 0), th = fh * H;
      const tx0 = (bx0 + bx1) / 2 - tw / 2 + (i % 2 === 1 ? -2 : i > 2 ? 2 : 0), tx1 = tx0 + tw;
      const y0 = ty, y1 = ty + th;
      // Crisp 1px drop shadow directly below each plaque onto the lacquer backing
      rect(c, tx0 + 1, y1, tx1 + 1, y1 + 2, () => P.umber[5]!);
      // Gilded hanging peg & braided vermilion silk suspension cords
      rect(c, (tx0 + tx1) / 2 - 1.5, y0 - 5, (tx0 + tx1) / 2 + 1.5, y0 - 2, (X, Y) => tn(M.gold, 0.22, X, Y, 0));
      for (const kx of [tx0 + 5, tx1 - 5]) cord(c, kx, y0, (tx0 + tx1) / 2, y0 - 3.5, 0, (X, Y) => tn(M.verm, 0.38, X, Y, 0));
      const metal = i < 3;
      rect(c, tx0, y0, tx1, y1, (X, Y, lx, ly) => {
        const l = lf.get(lx, ly);
        const u = (lx - tx0) / tw, v = (ly - y0) / th;
        const e = Math.min(lx - tx0, tx1 - lx, ly - y0, y1 - ly);
        if (e < 0.75) return P.umber[5]!;
        const [nx, ny] = bevel(u, v, 2.2 / tw, 2.2 / th);
        const lip = ly - y0 < 1.6;
        // Corner brass rivets on all 6 plaques + ornate gilded inner trim on ranks 4..6
        const rivet = (Math.abs(lx - (tx0 + 2.5)) < 0.8 || Math.abs(lx - (tx1 - 2.5)) < 0.8) && (Math.abs(ly - (y0 + 2.2)) < 0.8 || Math.abs(ly - (y1 - 2.2)) < 0.8);
        if (rivet) return P.gold[0]!;
        if (!metal && (e < 1.7)) return tn(M.gold, 0.25, X, Y, 0);
        const k = face(Math.max(l.k, 0.5), side, nx, ny) * (lip ? 1.24 : 1) + (metal ? Math.sin(u * 9 + v * 3) * 0.04 : grain(lx, ly, 65 + i, false) * 0.06);
        return mt(ramp, k, X, Y, 0.0, metal ? 0.85 : 0.9);
      });
      const my = (y0 + y1) / 2;
      const bold = i < 3, nh = bold ? 9 : 7, nw = bold ? 6 : 5;
      const ink = (X: number, Y: number): number => (metal ? tn(M.lacq, 0.6, X, Y, 0) : tn(M.gold, 0.12, X, Y, 0));
      const nx0 = tx0 + (bold ? 5 : 4), ny0 = Math.round(my - nh / 2);
      text(c, nx0, ny0, String(i + 1), ink, { bold, shadow: metal ? (X, Y) => tn(ramp, 0.02, X, Y, 0) : undefined });
      const ix0 = nx0 + nw + 4, ix1 = tx1 - 4, iy0 = y0 + 3, iy1 = y1 - 3;
      rect(c, ix0, iy0, ix1, iy1, (X, Y, lx, ly) => (ly < iy0 + 1 ? P.umber[5]! : ly > iy1 - 1 ? tn(ramp, 0.0, X, Y, 0) : mt(M.lacq, face(lf.get(lx, ly).k, side) * 0.42, X, Y, 0.2, 1)));
      const tallest = Math.max(1, Math.floor((iy1 - iy0 - 2) / 2));
      const heights = [[7, 6, 7, 5, 6, 4, 5, 3], [4, 5, 3, 4, 3, 2], [4, 3, 4, 2, 3], [3, 2, 3, 2], [2, 3, 1], [2, 1, 2]][i]!;
      let sx = ix0 + 3;
      for (const hgt of heights) {
        if (sx + 6 > ix1 - 2) break;
        coinStack(c, sx, iy1 - 1, 6, Math.min(tallest, hgt), (X, Y) => tn(M.gold, 0.22, X, Y, 0), (X, Y) => tn(M.gold, 0.62, X, Y, 0), (X, Y) => tn(M.gold, 0.0, X, Y, 0));
        sx += 8;
      }
      // Subtle calligraphy flourish dashes filling the right end of each inset tablet
      if (sx + 4 < ix1 - 3) {
        const cy = Math.round((iy0 + iy1) / 2);
        rect(c, sx + 1, cy - 1, ix1 - 3, cy + 1, (_X, _Y, lx) => ((((Math.floor(lx) - Math.floor(sx)) % 4) < 2) ? P.gold[3]! : 0));
      }
      if (i === 0) {
        for (const tx of [tx0 - 1, tx1 + 1]) {
          rect(c, tx - 1, my - 1, tx + 1, my + 12, (_X, _Y, _lx, ly) => (ly < my + 1.5 ? P.gold[1]! : ly > my + 8 ? P.red[5]! : P.red[3]!));
        }
      } else if (i < 3) {
        for (const tx of [tx0 - 1, tx1 + 1]) {
          rect(c, tx - 0.8, my - 1, tx + 0.8, my + 6, (_X, _Y, _lx, ly) => (ly < my + 1 ? P.gold[2]! : P.red[4]!));
        }
      }
      ty = y1 + 6;
    });

    // 5. Footer arrow plate (give at offering pavilion -> rise here) & lacquered coin tray on base rail
    {
      const fy0 = Math.min(ty - 2, by1 - 13), fy1 = by1 - 1;
      const fx0 = bx0 + 6, fx1 = bx1 - 6;
      rect(c, fx0, fy0, fx1, fy1, (X, Y, lx, ly) => {
        const l = lf.get(lx, ly);
        const e = Math.min(lx - fx0, fx1 - lx, ly - fy0, fy1 - ly);
        if (e < 0.7) return P.umber[5]!;
        if (e < 1.8) return mt(M.gold, face(Math.max(l.k, 0.5), side, 0, ly - fy0 < 1.8 ? -0.9 : 0.4), X, Y, 0.05, 1);
        return mt(BOARD_VERM, face(Math.max(l.k, 0.45), side) * 0.85 + grain(lx, ly, 67, false) * 0.05, X, Y, 0.1, 1);
      });
      const ay = Math.round((fy0 + fy1) / 2), ax0 = fx0 + 16, ax1 = fx1 - 6;
      cashCoin(c, fx0 + 9, ay, Math.min(5, (fy1 - fy0) * 0.36), (X, Y) => tn(M.gold, 0.15, X, Y, 0), (X, Y) => tn(M.gold, 0.5, X, Y, 0), (X, Y) => tn(M.gold, 0.0, X, Y, 0));
      rect(c, ax0, ay - 1, ax1 - 6, ay + 1, (X, Y) => tn(M.gold, 0.12, X, Y, 0));
      poly(c, [ax1 - 8, ay - 5, ax1, ay, ax1 - 8, ay + 5], (X, Y, _lx, ly) => tn(M.gold, ly < ay ? 0.05 : 0.3, X, Y, 0));
      const tx0 = (bx0 + bx1) / 2 - 12, tx1 = tx0 + 24, ty1 = by1 + 1;
      rect(c, tx0, ty1 - 4, tx1, ty1, (X, Y, lx, ly) => (ly < ty1 - 3 ? mt(M.gold, face(lf.get(lx, ly).k, side, 0, -0.9) * 0.9, X, Y, 0.05, 1) : mt(M.lacq, face(lf.get(lx, ly).k, side) * 0.5, X, Y, 0.1, 1)));
      for (const cx of [tx0 + 6, tx0 + 11, tx0 + 17]) rect(c, cx - 2, ty1 - 6, cx + 2, ty1 - 4, (X, Y, lx) => tn(M.gold, lx < cx ? 0.0 : 0.35, X, Y, 0));
    }
  },
});

// ===========================================================================
// The map of Tesu, unrolled on a carved rosewood & gold scholar's scroll stand:
// antique Song shanshui cartography (ZERO Bayer dither, ZERO 4-triangle mountains!)
// showing Kagami Sea, Water Torii & Jetty, climbing Gate Road, multi-tier Ink Palace
// & Prize Court, layered Guilin karst spires, Shiraito falls & Hoai Pho crescent harbour.
// ===========================================================================
export const map = definePainter<{ w: number; at?: At }>("hall.map", {
  bounds(p) {
    return [-12, -1.35 * H, p.w + 12, 6];
  },
  paint(c, p) {
    const lf = new LitField(HALL_LIGHT, p.at, 8);
    const W = p.w;
    const side = sideOf(lf, W / 2, -0.7 * H);
    contact(c, -4, W + 4, 0.7);
    const by0 = -1.17 * H, by1 = -0.32 * H;

    // 1. Carved rosewood imperial scroll stand: stepped cool-limestone & lacquer lotus feet, contoured legs, double stretcher + cloud medallion
    for (const [idx, [lx0, splay]] of ([[12, -5], [W - 12, 5]] as const).entries()) {
      // Splayed rosewood leg with 1px dark-umber contour & antique-bronze ankle collar
      poly(c, [lx0 - 3.6, by0 + 4, lx0 + 3.6, by0 + 4, lx0 + 3.6 + splay, -5, lx0 - 3.6 + splay, -5], (X, Y, lx, ly) => {
        const cx = lx0 + splay * ((ly - (by0 + 4)) / (-5 - (by0 + 4)));
        const adx = Math.abs(lx - cx);
        if (adx > 2.8) return P.umber[5]!;
        const l = lf.get(lx, ly);
        if (ly > -12 && ly < -8) return mt(M.bronze, face(Math.max(l.k, 0.44), side, (lx - cx) / 3, 0) * 0.95, X, Y, 0.06, 1);
        return mt(M.wood, face(Math.max(l.k, 0.38), side, (lx - cx) / 3.5, 0) * 0.78 + grain(lx, ly, 69 + idx) * 0.06, X, Y, 0.18, 1);
      });
      // Stepped carved cool-limestone & dark-lacquer lotus foot pad (ZERO Bayer!)
      const fx = lx0 + splay;
      rect(c, fx - 9, -7, fx + 9, 0, (X, Y, lx, ly) => {
        const adx = Math.abs(lx - fx);
        const hw = ly < -4 ? 6.5 : 8.5;
        if (adx > hw) return 0;
        if (adx > hw - 1.0 || ly > -1.0 || ly < -6.2) return P.umber[5]!;
        const l = lf.get(lx, ly);
        if (ly < -4) return mt(M.lacq, face(Math.max(l.k, 0.4), side, (lx - fx) / hw, -0.6) * 0.68, X, Y, 0.12, 1);
        return mt(BOARD_STONE, face(Math.max(l.k, 0.38), side, (lx - fx) / hw * 0.6, ly < -2.6 ? -0.8 : 0.1) * 0.86, X, Y, 0.2, 0.95);
      });
      // Curved carved knee-bracket supporting the lower scroll frame
      const dir = idx === 0 ? 1 : -1;
      poly(c, [lx0 + dir * 2, by1, lx0 + dir * 18, by1, lx0 + dir * 10, by1 + 6, lx0 + dir * 2, by1 + 13], (X, Y, lx, ly) => {
        const l = lf.get(lx, ly);
        const edge = Math.abs((lx - lx0) * dir + (ly - by1) - 14) < 1.5;
        return edge ? mt(M.gold, face(Math.max(l.k, 0.44), side) * 0.82, X, Y, 0.08, 1) : mt(M.lacq, face(Math.max(l.k, 0.36), side) * 0.55, X, Y, 0.16, 1);
      });
    }
    // Carved double stretcher rail with central gilded cloud medallion
    const stY = -0.18 * H;
    rect(c, 13, stY - 2, W - 13, stY + 5, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      if (ly < stY - 1 || ly > stY + 4) return P.umber[5]!;
      const inGap = ly > stY + 0.5 && ly < stY + 2.5 && Math.abs(lx - W / 2) > 10;
      if (inGap) return 0;
      if (Math.abs(lx - W / 2) <= 10) {
        const d = Math.hypot((lx - W / 2) / 9.5, (ly - (stY + 1.5)) / 3.2);
        if (d < 1) return d > 0.68 ? mt(M.gold, face(Math.max(l.k, 0.46), side) * 0.88, X, Y, 0.06, 1) : mt(BOARD_VERM, face(Math.max(l.k, 0.42), side) * 0.72, X, Y, 0.16, 1);
      }
      return mt(M.wood, face(Math.max(l.k, 0.38), side, 0, ly < stY + 0.5 ? -0.7 : 0.3) * 0.74, X, Y, 0.18, 1);
    });

    // Top carved lacquer scroll crest roller + warm lantern-lit upper ridge + brass end-knobs (exact kx = -7, W+7 for hall.maplife!) + hanging crimson tassels
    rect(c, -5, by0 - 7.5, W + 5, by0, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const e = ly - (by0 - 7.5);
      if (e < 0.9 || ly > by0 - 0.8) return P.umber[5]!;
      if (e < 2.4) return tn(P.ember, clamp(0.50 + Math.abs(lx - W / 2) / (W * 0.9), 0, 1), X, Y, 0.35);
      if (e > 5.0 && e < 6.2) return mt(M.gold, face(Math.max(l.k, 0.44), side) * 0.78, X, Y, 0.1, 1);
      return mt(M.wood, face(Math.max(l.k, 0.38), side, 0, -0.2) * 0.72 + grain(lx, ly, 73, false) * 0.06, X, Y, 0.18, 1);
    });
    for (const kx of [-7, W + 7]) {
      lathe(c, kx, by0 - 9, by0 + 2, () => 3.6, (X, Y, u, _lx, ly) => mt(M.gold, cyl(lf.get(kx, ly).k, u, side), X, Y, 0.0, 1));
      // Hanging crimson-and-gold silk scroll tassel suspended from each brass roller knob (stays strictly inside bounds [-12..W+12])
      rect(c, kx - 1.5, by0 + 2, kx + 1.5, by0 + 17, (_X, _Y, lx, ly) => {
        const dy = ly - (by0 + 2);
        if (dy < 2.8) return Math.abs(lx - kx) < 1.2 ? P.gold[1]! : 0;
        if (dy < 4.5) return Math.abs(lx - kx) < 0.8 ? P.gold[2]! : 0;
        return Math.abs(lx - kx) < 1.15 ? (dy > 12 ? P.red[5]! : P.red[3]!) : 0;
      });
    }

    // 2. Carved rosewood outer frame, antique midnight-indigo damask silk brocade mount & crisp inner gold fillet (exact e in 5.2..6.4 for hall.maplife!)
    const BROCADE_SILK: Ramp = [P.dusk[2]!, P.dusk[3]!, P.dusk[4]!, P.dusk[5]!, P.umber[4]!, P.umber[5]!];
    rect(c, 0, by0, W, by1, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const e = Math.min(lx, W - lx, ly - by0, by1 - ly);
      if (e < 1.0) return P.umber[5]!;
      if (e < 3.2) return mt(M.wood, face(Math.max(l.k, 0.38), side, lx < 3.2 ? -0.6 : lx > W - 3.2 ? 0.6 : 0, ly < by0 + 3.2 ? -0.6 : 0.5) * 0.78, X, Y, 0.18, 1);
      if (e > 5.2 && e < 6.4) return mt(M.gold, face(Math.max(l.k, 0.44), side) * 0.84, X, Y, 0.10, 1);
      const brocade = ((Math.floor(lx) + Math.floor(ly)) % 4 === 0) ? 0.08 : 0;
      return tn(BROCADE_SILK, clamp(0.45 - l.k * 0.14 + brocade, 0.20, 0.92), X, Y, 0.20);
    });
    for (const [fx, fy, sx, sy] of [[1, by0 + 1, 1, 1], [W - 1, by0 + 1, -1, 1], [1, by1 - 1, 1, -1], [W - 1, by1 - 1, -1, -1]] as const) {
      fitting(c, lf, side, fx, fy, sx, sy, 5);
    }

    // 3. Antique Song Shanshui Cartography Scroll (ZERO Bayer keep() calls, layered Guilin karst spires, curling mist wisps!)
    const PARCHMENT: Ramp = [P.paper[1]!, P.paper[2]!, P.paper[3]!, P.paper[4]!, P.timber[1]!, P.umber[0]!];
    const SEA_INK: Ramp = [P.stone[4]!, P.tile[1]!, P.tile[2]!, P.tile[3]!, P.dusk[2]!, P.dusk[3]!];
    const KARST_FAR: Ramp = [P.range[2]!, P.range[3]!, P.range[4]!, P.tile[2]!, P.tile[3]!];
    const KARST_NEAR: Ramp = [P.karst[4]!, P.karst[5]!, P.karst[6]!, P.umber[2]!, P.umber[3]!, P.umber[4]!];
    const MAP_PINE: Ramp = [P.pine[1]!, P.pine[2]!, P.pine[3]!, P.pine[4]!, P.umber[3]!];
    const mx0 = 7, mx1 = W - 7, my0 = by0 + 6, my1 = by1 - 6;
    const mw = mx1 - mx0, mh = my1 - my0;
    const U = (u: number): number => mx0 + u * mw, V = (v: number): number => my0 + v * mh;

    const coast = (v: number): number => 0.225 + 0.042 * Math.sin(v * 7.2 + 0.5) + 0.022 * Math.cos(v * 15.0 + 1.1) + (v > 0.78 ? (v - 0.78) * 0.45 : 0);

    // Sculpted layered Guilin karst spire profiles (far misty range -> mid karst towers -> near craggy headland, ZERO jagged 3-triangle sawtooth!)
    const karstFarY = (u: number): number => {
      if (u < 0.56 || u > 0.99) return 1.0;
      const spires = 0.20 * Math.exp(-Math.pow((u - 0.69) / 0.048, 2))
        + 0.24 * Math.exp(-Math.pow((u - 0.79) / 0.055, 2))
        + 0.26 * Math.exp(-Math.pow((u - 0.89) / 0.052, 2))
        + 0.14 * Math.exp(-Math.pow((u - 0.96) / 0.038, 2));
      const crag = 0.016 * Math.sin(u * 120) * Math.cos(u * 47);
      return 0.42 - spires + crag;
    };
    const karstMidY = (u: number): number => {
      if (u < 0.63 || u > 0.99) return 1.0;
      const spires = 0.21 * Math.exp(-Math.pow((u - 0.74) / 0.042, 2))
        + 0.23 * Math.exp(-Math.pow((u - 0.85) / 0.046, 2))
        + 0.18 * Math.exp(-Math.pow((u - 0.94) / 0.040, 2));
      const crag = 0.014 * Math.sin(u * 145 + 1.2);
      return 0.55 - spires + crag;
    };
    const karstNearY = (u: number): number => {
      if (u < 0.71 || u > 0.99) return 1.0;
      const spires = 0.15 * Math.exp(-Math.pow((u - 0.79) / 0.040, 2))
        + 0.16 * Math.exp(-Math.pow((u - 0.90) / 0.045, 2));
      return 0.67 - spires + 0.01 * Math.sin(u * 130 + 2.4);
    };

    const cliffU0 = 0.548, cliffU1 = 0.602, FALL_U = 0.579;

    rect(c, mx0, my0, mx1, my1, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const u = (lx - mx0) / mw, v = (ly - my0) / mh;
      const lit = Math.max(0.50, l.k);
      const age = (fbm(u * 4.5, v * 3.5, 77, 3) - 0.5) * 0.22;
      const crease = (Math.abs(u - 0.34) < 0.005 || Math.abs(u - 0.67) < 0.005) ? -0.09 : 0;
      const vig = Math.max(0, Math.max(Math.abs(u - 0.5) - 0.37, Math.abs(v - 0.5) - 0.34)) * 1.8;

      // Delicate antique scroll double-hairline inner ink border
      if (lx < mx0 + 1.2 || lx > mx1 - 1.2 || ly < my0 + 1.2 || ly > my1 - 1.2) return P.umber[4]!;

      const cu = coast(v);
      // 1. Western Kagami Sea: layered woodblock indigo-slate with double shore contour & seigaiha waves
      if (u < cu) {
        const distShore = cu - u;
        if (distShore < 0.011) return P.umber[4]!;
        if (Math.abs(distShore - 0.032) < 0.005) return P.tile[2]!;
        const wRow = Math.floor(ly / 6);
        const wPhase = ((lx + (wRow & 1) * 6) % 12 + 12) % 12;
        const wArc = Math.hypot((wPhase - 6) * 0.85, ((ly % 6 + 6) % 6) - 5.5);
        const isWave = wArc > 3.6 && wArc < 4.7 && distShore > 0.042;
        const wash = clamp(0.42 + distShore * 1.1 + vig * 0.42 - (lit - 0.55) * 0.16 + age * 0.25, 0.20, 0.92);
        return isWave ? tn(SEA_INK, clamp(wash - 0.22, 0.08, 0.72), X, Y, 0.14) : tn(SEA_INK, wash, X, Y, 0.18);
      }

      // 2. Organic indented Hoai Pho Crescent Harbour Cove (replaces plain oval!)
      const hDx = (u - 0.66) / 0.105, hDy = (v - 0.79) / 0.115;
      const hAng = Math.atan2(hDy, hDx);
      const hRad = 0.90 + 0.14 * Math.sin(hAng * 2 + 0.8) - 0.10 * Math.cos(hAng * 3 - 0.4);
      const ld = Math.hypot(hDx, hDy) / hRad;
      if (ld < 1) {
        if (ld > 0.89) return P.umber[3]!;
        if (Math.abs(ld - 0.64) < 0.055) return P.tile[2]!;
        const wCurve = Math.floor(ly) % 5 === 0 && Math.abs(Math.sin(lx * 0.55 + ly * 0.4)) > 0.68;
        const lWash = clamp(0.42 + ld * 0.30 + vig * 0.32, 0.24, 0.88);
        return wCurve ? tn(SEA_INK, clamp(lWash - 0.20, 0.10, 0.72), X, Y, 0.14) : tn(SEA_INK, lWash, X, Y, 0.18);
      }

      // 3. Stratified Ink Palace Karst Cliff Bluff with crisp ink-wash vertical strata & clean curled cloud mist foot (ZERO Bayer!)
      if (v > 0.35 && v < 0.72) {
        const t = (v - 0.35) / 0.37;
        const w0 = cliffU0 - 0.026 + 0.011 * Math.sin(v * 38 + 0.7) + t * 0.024;
        const w1 = cliffU1 + 0.008 + 0.008 * Math.sin(v * 27 + 1.9) - t * 0.014;
        if (u > w0 && u < w1) {
          const mistCut = 0.82 + 0.09 * Math.sin(u * 95);
          if (t < mistCut) {
            const strata = Math.abs(Math.sin(lx * 1.45 + v * 6)) > 0.82;
            const shadeU = (u - w0) / Math.max(0.001, w1 - w0);
            if (shadeU < 0.08 || shadeU > 0.92) return P.umber[4]!;
            return tn(KARST_NEAR, clamp(0.32 + shadeU * 0.42 + (strata ? 0.16 : 0) - t * 0.16, 0.12, 0.92), X, Y, 0.22);
          }
        }
      }

      // 4. Layered Song Shanshui Guilin Karst Spire Ranges (3 distinct depth tiers wrapped in warm cream mist bands, ZERO Bayer!)
      const yNear = karstNearY(u), yMid = karstMidY(u), yFar = karstFarY(u);
      // Curling warm ivory-cream mist ribbons tucked cleanly at each karst valley foot
      const nearMist = 0.65 + 0.024 * Math.sin(u * 48 + 0.5);
      const midMist = 0.53 + 0.022 * Math.sin(u * 42 + 2.1);
      const farMist = 0.41 + 0.020 * Math.sin(u * 36 + 3.8);

      if (v >= yNear && v < nearMist) {
        const dy = v - yNear;
        if (dy < 0.022) return P.umber[5]!;
        const slope = karstNearY(u + 0.008) < yNear;
        const hatch = slope && Math.abs(Math.sin(lx * 1.7 + ly * 0.25)) > 0.76;
        if (nearMist - v < 0.024) return P.paper[1]!;
        if (nearMist - v < 0.046) return P.karst[3]!;
        return tn(KARST_NEAR, clamp(0.42 + (slope ? 0.26 : -0.06) + (hatch ? 0.16 : 0), 0.16, 0.94), X, Y, 0.20);
      }
      if (v >= yMid && v < midMist) {
        const dy = v - yMid;
        if (dy < 0.020) return P.umber[4]!;
        const slope = karstMidY(u + 0.008) < yMid;
        const hatch = slope && Math.abs(Math.sin(lx * 1.5 + ly * 0.22)) > 0.78;
        if (midMist - v < 0.024) return P.paper[1]!;
        if (midMist - v < 0.044) return P.karst[2]!;
        return tn(KARST_NEAR, clamp(0.28 + (slope ? 0.24 : -0.08) + (hatch ? 0.14 : 0), 0.10, 0.86), X, Y, 0.20);
      }
      if (v >= yFar && v < farMist) {
        const dy = v - yFar;
        if (dy < 0.018) return P.tile[3]!;
        const slope = karstFarY(u + 0.008) < yFar;
        if (farMist - v < 0.022) return P.paper[1]!;
        if (farMist - v < 0.042) return P.range[1]!;
        return tn(KARST_FAR, clamp(0.32 + (slope ? 0.28 : -0.08), 0.10, 0.86), X, Y, 0.20);
      }

      // 5. Warm aged ivory scroll parchment ground with soft muted Song sage meadow contours
      const meadow = vnoise(u * 5.0, v * 4.8, 79) > 0.64 && v > 0.60 && v < 0.90;
      if (meadow) return tn(MAP_PINE, clamp(0.44 + vig * 0.40, 0.28, 0.86), X, Y, 0.22);
      return mt(PARCHMENT, clamp(0.78 * (1 - vig * 0.48) + age + crease + (lit - 0.55) * 0.14, 0.16, 0.94), X, Y, 0.10, 0.94, 0.14);
    });

    // 4. Miniature Song Ink-Wash Landmarks: Peak Spire, Pine Groves, Vermilion Gate Road + Tiny Torii Marks, Kagami Bay, Shiraito Falls & Chùa Cầu Bridge
    {
      const nx = U(0.89), ny = V(karstFarY(0.89));
      poly(c, [nx - 2.5, ny + 3, nx - 0.8, ny - 0.12 * mh, nx + 0.8, ny - 0.12 * mh, nx + 2.5, ny + 3], (_X, _Y, lx) => (lx > nx ? P.umber[4]! : P.karst[4]!));
      rect(c, nx - 1.5, ny - 0.12 * mh - 3, nx + 1.5, ny - 0.12 * mh, (_X, _Y, lx) => (lx < nx ? P.gold[1]! : P.gold[3]!));
    }
    // Delicate Song pine clusters across the lowlands (tiny 3px stepped pine crowns)
    for (let i = 0; i < 20; i++) {
      const fu = 0.28 + hash(i, 1, 81) * 0.34, fv = 0.50 + hash(i, 2, 81) * 0.38;
      if (Math.hypot((fu - 0.66) / 0.12, (fv - 0.79) / 0.14) < 1 || fu < coast(fv) + 0.035 || (fu > cliffU0 - 0.02 && fv < 0.75)) continue;
      const x = U(fu), y = V(fv);
      rect(c, x - 1.5, y - 1, x + 1.5, y + 0.5, () => (i % 2 === 0 ? P.pine[2]! : P.pine[3]!));
      rect(c, x - 0.5, y + 0.5, x + 0.5, y + 2, () => P.umber[4]!);
    }
    // Dashed sepia mountain trails & climbing cinnabar-vermilion Gate Road with tiny torii dots
    const path = (pts: [number, number][], col: (X: number, Y: number) => number, dash: number): void => {
      let acc = 0;
      for (let i = 0; i + 1 < pts.length; i++) {
        const [u0, v0] = pts[i]!, [u1, v1] = pts[i + 1]!;
        const x0 = U(u0), y0 = V(v0), x1 = U(u1), y1 = V(v1);
        const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
        for (let k = 0; k < n; k++, acc++) {
          if (acc % (dash * 2) >= dash) continue;
          const t = k / n;
          const X = Math.round(c.X(x0 + (x1 - x0) * t)), Y = Math.round(c.Y(y0 + (y1 - y0) * t));
          const v = col(X, Y);
          if (v > 0) c.buf.set(X, Y, v);
        }
      }
    };
    path([[0.66, 0.67], [0.72, 0.61], [0.80, 0.65], [0.90, 0.55]], () => P.umber[3]!, 2);
    path([[0.26, 0.60], [0.33, 0.55], [0.38, 0.47], [0.44, 0.41], [0.49, 0.34]], () => P.red[4]!, 3);
    // Tiny crimson Gate Road torii icons marking Ryobu & Paifang along the climb
    for (const [tu, tv] of [[0.34, 0.53], [0.42, 0.42]] as const) {
      const tx = U(tu), ty = V(tv);
      rect(c, tx - 2.5, ty - 4.5, tx + 2.5, ty - 3.3, () => P.red[3]!);
      rect(c, tx - 1.8, ty - 3.3, tx - 0.8, ty, () => P.red[4]!);
      rect(c, tx + 0.8, ty - 3.3, tx + 1.8, ty, () => P.red[4]!);
    }
    // Kagami timber jetty, moored sampan, tiny crimson Water Torii & gold landmark pins (exact coords for hall.maplife!)
    rect(c, U(0.13), V(0.60) - 0.5, U(0.25), V(0.60) + 1, () => P.umber[3]!);
    for (const pu of [0.15, 0.19, 0.23]) rect(c, U(pu), V(0.60) + 1, U(pu) + 1, V(0.60) + 3, () => P.umber[4]!);
    poly(c, [U(0.13) - 1, V(0.68), U(0.18) + 1, V(0.68), U(0.17), V(0.71), U(0.14), V(0.71)], () => P.umber[4]!);
    // Tiny Kagami crimson water torii silhouette in the western bay
    {
      const tx = U(0.11), ty = V(0.55);
      rect(c, tx - 2.5, ty - 4, tx + 2.5, ty - 3, () => P.red[3]!);
      rect(c, tx - 1.5, ty - 3, tx - 0.7, ty, () => P.red[4]!);
      rect(c, tx + 0.7, ty - 3, tx + 1.5, ty, () => P.red[4]!);
    }
    // Tiny crimson arched Chùa Cầu bridge spanning Hoai Pho crescent harbour
    {
      const bx = U(0.66), by = V(0.81);
      rect(c, bx - 4.5, by - 2.5, bx + 4.5, by - 1, () => P.red[4]!);
      rect(c, bx - 3.5, by - 1, bx + 3.5, by + 0.5, () => P.gold[2]!);
    }
    for (const [pu, pv] of [[0.25, 0.58], [0.66, 0.78]] as const) {
      const gx = U(pu), gy = V(pv);
      rect(c, gx - 1.5, gy - 1.5, gx + 1.5, gy + 1.5, (_X, _Y, lx, ly) => (Math.hypot(lx - gx, ly - gy) < 1.4 ? (lx < gx ? P.gold[1]! : P.gold[3]!) : 0));
    }
    // Crisp twin-strand Shiraito waterfall plunging into painted curling ivory-cream foam cloud (ZERO Bayer keep()!)
    {
      const fx = U(FALL_U), f0 = V(0.39), f1 = V(0.70);
      rect(c, fx - 3, f0, fx + 4, f1, (_X, _Y, lx, ly) => {
        const t = (ly - f0) / (f1 - f0);
        const half = 0.8 + t * 1.4, cx = fx + Math.sin(t * 5) * 0.35;
        const d = Math.abs(lx + 0.5 - cx);
        if (d > half) return 0;
        const strand = Math.abs(Math.sin(lx * 2.5 + ly * 0.14)) > 0.55;
        return d < half * 0.55 && strand ? P.paper[0]! : P.paper[2]!;
      });
      // Painted curling ivory cloud billow at waterfall plunge foot (3 crisp overlapping domes, ZERO Bayer!)
      const mx = fx + 0.5, my = V(0.715);
      for (const [ox, oy, rx, ry] of [[-4, 1, 3.8, 2.2], [0, -0.5, 4.8, 2.8], [4.2, 1, 3.6, 2.2]] as const) {
        rect(c, mx + ox - rx, my + oy - ry, mx + ox + rx, my + oy + ry, (_X, _Y, lx, ly) => {
          const d = Math.hypot((lx - (mx + ox)) / rx, (ly - (my + oy)) / ry);
          if (d > 1) return 0;
          return d > 0.78 ? P.paper[3]! : ly < my + oy ? P.paper[0]! : P.paper[1]!;
        });
      }
    }

    // 5. Detailed 3-Tier Jade-Roofed Ink Palace & Prize Court Pagoda + Gold Diamond Seal (exact coords for hall.maplife!)
    {
      const px = U(0.51), py = V(0.33);
      // Cool karst citadel foundation terrace
      poly(c, [px - 11, py + 3, px - 7, py - 1, px + 13, py - 1, U(cliffU1) + 1, py + 2, U(cliffU1), V(0.40), px - 8, py + 7], (_X, _Y, _lx, ly) => (ly > py + 3 ? P.karst[6]! : P.karst[4]!));
      // Crimson palace colonnade & dark doorway
      rect(c, px - 7, py - 2.5, px + 9, py + 2, (_X, _Y, lx) => (Math.abs(lx - px - 1) < 1.2 ? P.umber[5]! : lx < px + 1 ? P.red[3]! : P.red[4]!));
      // Three-tiered sweeping dark-jade upturned pagoda roofs + gilded spire finial
      poly(c, [px - 10.5, py - 1, px - 7, py - 4, px + 9, py - 4, px + 12.5, py - 1], (_X, _Y, _lx, ly) => (ly < py - 2.4 ? P.jade[4]! : P.pine[4]!));
      poly(c, [px - 7.5, py - 4, px - 4.5, py - 6.8, px + 6.5, py - 6.8, px + 9.5, py - 4], (_X, _Y, _lx, ly) => (ly < py - 5.3 ? P.jade[3]! : P.pine[4]!));
      poly(c, [px - 4.5, py - 6.8, px - 2, py - 9.0, px + 4, py - 9.0, px + 6.5, py - 6.8], (_X, _Y, _lx, ly) => (ly < py - 7.8 ? P.jade[2]! : P.pine[4]!));
      rect(c, px, py - 11.2, px + 2, py - 8.8, () => P.gold[1]!);
      // Prize Court gilded ring prow right of the palace
      const cx = U(0.605), cy = V(0.37);
      rect(c, cx - 3, cy - 2, cx + 3, cy + 2, (X, Y, lx, ly) => (Math.hypot((lx - cx) / 3, (ly - cy) / 2) < 1 ? tn(M.gold, Math.hypot(lx - cx, ly - cy) < 1.5 ? 0.10 : 0.40, X, Y, 0) : 0));
      // Cinnabar-gold imperial diamond seal beacon (exact hx, hy for hall.maplife!)
      const hx = px + 1, hy = py - 15;
      rect(c, hx - 4, hy - 4, hx + 4, py - 9, (_X, _Y, lx, ly) => {
        const dx = Math.abs(lx - hx), dy = Math.abs(ly - hy);
        if (ly > hy + 3.2 && dx < 0.8) return P.gold[2]!;
        const man = dx + dy;
        if (man > 4.2) return 0;
        if (man > 3.1) return lx < hx && ly < hy ? P.gold[1]! : P.gold[3]!;
        if (man < 1.4) return P.gold[1]!;
        return lx < hx ? P.red[3]! : P.red[4]!;
      });
    }

    // 6. Antique Cinnabar-Gold "TESU" Imperial Seal Cartouche + Artist Chop + Brass Compass Rose (exact U(0.92), V(0.85) for hall.maplife!)
    {
      const tw = textWidth("TESU");
      const tx0 = U(0.03), ty0 = V(0.07), tx1 = tx0 + tw + 8, ty1 = ty0 + 13;
      rect(c, tx0, ty0, tx1, ty1, (_X, _Y, lx, ly) => {
        const e = Math.min(lx - tx0, tx1 - lx, ly - ty0, ty1 - ly);
        if (e < 1.1) return P.umber[5]!;
        if (e < 2.2) return P.red[4]!;
        if (e < 3.0) return P.gold[2]!;
        return ly < ty0 + 4.5 ? P.paper[1]! : P.paper[2]!;
      });
      text(c, tx0 + 4, ty0 + 3, "TESU", () => P.umber[5]!);
      rect(c, tx0 + 1, ty1 + 2, tx0 + 7, ty1 + 8, (_X, _Y, lx, ly) => {
        const ix = Math.floor(lx - tx0 - 1), iy = Math.floor(ly - ty1 - 2);
        if (ix === 0 || ix === 5 || iy === 0 || iy === 5) return P.red[4]!;
        return ((ix + iy) & 1) === 0 ? P.red[4]! : P.paper[2]!;
      });
      const cx = U(0.92), cyy = V(0.85), cr = 6.5;
      rect(c, cx - cr, cyy - cr, cx + cr, cyy + cr, (_X, _Y, lx, ly) => {
        const dx = lx - cx, dy = ly - cyy;
        const a = Math.atan2(dy, dx), d = Math.hypot(dx, dy) / cr;
        if (Math.abs(d - 0.85) < 0.14) return P.umber[3]!;
        const star = d < 0.28 + 0.72 * Math.pow(Math.abs(Math.cos(a * 2)), 6);
        if (!star || d > 1) return 0;
        if (d < 0.22) return P.gold[1]!;
        return dy < 0 && Math.abs(dx) < 1.3 ? P.red[3]! : P.umber[4]!;
      });
    }
  },
});

// ===========================================================================
// The reading nook: a rug, a bench with a cushion and a bolster (Seo's seat: the middle stays free), a
// side table with an open book and a cup of tea, books stacked on the floor
// ===========================================================================
export interface NookP {
  /** The bench's and the table's ends (local x from the anchor, px). */
  bench: [number, number];
  table: [number, number];
  at?: At;
}

export const nook = definePainter<NookP>("hall.nook", {
  bounds(p) {
    return [p.bench[0] - 0.4 * H, -0.95 * H, p.table[1] + 0.2 * H, 6];
  },
  paint(c, p) {
    const lf = new LitField(HALL_LIGHT, p.at, 8);
    const [b0, b1] = p.bench, [t0, t1] = p.table;
    const side = sideOf(lf, (b0 + t1) / 2, -0.4 * H);
    // the rug: heirloom deep-oxblood & midnight-indigo woven wool runner bordered in antique gold with silk fringe
    const r0 = b0 - 0.3 * H, r1 = t1 + 0.12 * H;
    rect(c, r0, -3, r1, 1, (X, Y, lx, ly) => {
      if (ly > -0.5) return (((lx % 3) + 3) % 3) < 1 ? tn(P.paper, 0.55, X, Y, 0) : 0;
      const u = (lx - r0) / Math.max(1, r1 - r0);
      const border = u < 0.08 || u > 0.92;
      if (border) return ly < -2 ? P.gold[3]! : P.dusk[3]!;
      if (ly < -2.2) return Math.floor((lx - r0) / 5) % 2 === 0 ? P.gold[4]! : P.red[5]!;
      const motif = Math.floor((lx - r0) / 9) % 4;
      if (motif === 0) return P.dusk[3]!;
      return ly < -1.1 ? P.red[4]! : P.red[5]!;
    });
    // books stacked on the floor under the side table (round 2: the lamp stands at the bench's left end now)
    {
      const sx = (t0 + t1) / 2;
      const books: [number, number, Ramp][] = [[22, 5, P.blue], [18, 4, M.verm]];
      let y = -3;
      books.forEach(([w, th, ramp], i) => {
        const x0 = sx + (i % 2) * 2 - w / 2;
        box(c, lf, side, x0, y - th, x0 + w, y, ramp, 85 + i, 0.15, 0.95, 1, 0.02);
        rect(c, x0 + 2, y - th + 1, x0 + 3, y - 1, (X, Y) => tn(M.gold, 0.3, X, Y, 0));
        y -= th;
      });
    }
    // Carved dark-rosewood & antique-gold imperial reading bench (Seo's seat: middle stays open)
    const seat = 0.42 * H;
    contact(c, b0 - 2, b1 + 2, 0.75);
    {
      const bt = -seat - 0.42 * H;
      for (const px of [b0 + 1, b1 - 5.5]) {
        rect(c, px, bt, px + 4.5, -seat, (X, Y, lx, ly) => {
          const u = (lx - px) / 4.5;
          if (u < 0.18 || u > 0.82) return P.umber[5]!;
          return mt(M.wood, face(Math.max(lf.get(lx, ly).k, 0.4), side, (u - 0.5) * 1.4, 0) * 0.8 + grain(lx, ly, 95) * 0.06, X, Y, 0.18, 1);
        });
        // Carved antique-gold lotus finial atop each back post
        rect(c, px - 0.8, bt - 5, px + 5.3, bt, (X, Y, lx, ly) => {
          const d = Math.hypot((lx - (px + 2.25)) / 2.8, (ly - (bt - 2.3)) / 2.6);
          if (d > 1) return 0;
          if (d > 0.78) return P.umber[5]!;
          return mt(M.gold, face(Math.max(lf.get(lx, ly).k, 0.48), side, (lx - px - 2.25) / 2.5, -0.6) * 0.96, X, Y, 0.04, 1);
        });
      }
      // Carved yoke top rail with recessed antique-gold key-fret line & crisp dark contour
      rect(c, b0 + 1, bt + 1, b1 - 1, bt + 7.5, (X, Y, lx, ly) => {
        const l = lf.get(lx, ly);
        const dy = ly - (bt + 1);
        if (dy < 1.0 || dy > 5.6) return P.umber[5]!;
        if (Math.abs(dy - 3.2) < 0.8 && (((lx - b0) % 10) + 10) % 10 < 6) {
          return mt(M.gold, face(Math.max(l.k, 0.44), side) * 0.82, X, Y, 0.08, 1);
        }
        return mt(M.lacq, face(Math.max(l.k, 0.4), side, 0, dy < 2.2 ? -0.8 : 0.3) * 0.66, X, Y, 0.14, 1);
      });
      // Contoured vertical rosewood backrest spindles with central bronze ring
      for (let sx = b0 + 10; sx < b1 - 8; sx += 9) {
        rect(c, sx - 0.5, bt + 7, sx + 2.8, -seat - 6, (X, Y, lx, ly) => {
          if (lx < sx + 0.1 || lx > sx + 2.2) return P.umber[5]!;
          if (Math.abs(ly - (bt + (-seat - 6 - bt) * 0.5)) < 1.6) return P.bronze[2]!;
          return mt(M.wood, face(Math.max(lf.get(lx, ly).k, 0.38), side) * 0.70, X, Y, 0.22, 1);
        });
      }
      // Carved overhanging scroll armrests with gilded end-caps
      for (const [ax, dir] of [[b0 - 2.5, 1], [b1 + 2.5, -1]] as const) {
        const ax0 = Math.min(ax, ax + dir * 9), ax1 = Math.max(ax, ax + dir * 9);
        rect(c, ax0, -seat - 0.2 * H, ax1, -seat - 0.2 * H + 3.8, (X, Y, lx, ly) => {
          if (ly < -seat - 0.2 * H + 0.8 || ly > -seat - 0.2 * H + 3.0) return P.umber[5]!;
          if (Math.abs(lx - ax) < 2.0) return mt(M.bronze, 0.88, X, Y, 0.08, 1);
          return mt(M.wood, face(Math.max(lf.get(lx, ly).k, 0.42), side, 0, -0.7) * 0.88, X, Y, 0.16, 1);
        });
        rect(c, ax - 1.2, -seat - 0.2 * H + 3.5, ax + 2.2, -seat, (X, Y, lx, ly) => {
          if (lx < ax - 0.4 || lx > ax + 1.4) return P.umber[5]!;
          return mt(M.wood, face(Math.max(lf.get(lx, ly).k, 0.38), side) * 0.72, X, Y, 0.2, 1);
        });
      }
    }
    // Carved legs w/ dark-lacquer feet, bronze ankle collars & arched cloud apron under the seat
    for (const [idx, lx0] of ([b0 + 3, b1 - 9.5] as const).entries()) {
      rect(c, lx0, -seat + 6, lx0 + 6.5, -2.5, (X, Y, lx, ly) => {
        const u = (lx - lx0) / 6.5;
        if (u < 0.14 || u > 0.86 || ly > -3.3) return P.umber[5]!;
        if (ly > -7.5 && ly < -4.2) return mt(M.bronze, face(Math.max(lf.get(lx, ly).k, 0.44), side, (u - 0.5) * 1.4, 0) * 0.94, X, Y, 0.06, 1);
        return mt(M.wood, face(Math.max(lf.get(lx, ly).k, 0.38), side, (u - 0.5) * 1.2, 0) * 0.78 + grain(lx, ly, 87 + idx, true) * 0.06, X, Y, 0.18, 1);
      });
    }
    rect(c, b0 + 3, -seat + 6, b1 - 3, -seat + 13.5, (X, Y, lx, ly) => {
      const u = (lx - (b0 + 3)) / Math.max(1, (b1 - 3) - (b0 + 3));
      const v = (ly - (-seat + 6)) / 7.5;
      const arch = 0.55 + 0.45 * Math.pow(Math.abs(u - 0.5) * 2, 2.4);
      if (v > arch) return 0;
      if (v > arch - 0.16) return P.umber[5]!;
      if (Math.abs(v - 0.24) < 0.12) return mt(M.gold, face(Math.max(lf.get(lx, ly).k, 0.44), side) * 0.82, X, Y, 0.08, 1);
      return mt(M.lacq, face(Math.max(lf.get(lx, ly).k, 0.38), side) * 0.56, X, Y, 0.16, 1);
    });
    // Molded seat rail with bronze front trim & crisp dark outline
    rect(c, b0 - 3, -seat, b1 + 3, -seat + 6, (X, Y, lx, ly) => {
      const v = ly + seat;
      if (lx < b0 - 2.1 || lx > b1 + 2.1 || v > 5.1) return P.umber[5]!;
      if (v < 1.6) return mt(M.wood, face(Math.max(lf.get(lx, ly).k, 0.48), side, 0, -1) * 1.15, X, Y, 0.06, 1);
      if (v < 2.8) return mt(M.bronze, face(Math.max(lf.get(lx, ly).k, 0.44), side) * 0.86, X, Y, 0.08, 1);
      return mt(M.lacq, face(Math.max(lf.get(lx, ly).k, 0.38), side, 0, 0.3) * 0.62, X, Y, 0.14, 1);
    });
    // Plush tufted oxblood-crimson brocade cushion with antique-gold piping
    rect(c, b0 + 1, -seat - 6.5, b1 - 1, -seat, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const u = (lx - b0) / (b1 - b0), v = (ly + seat + 6.5) / 6.5;
      if ((u < 0.03 || u > 0.97) && v < 0.28) return 0;
      if (u < 0.025 || u > 0.975 || v < 0.14) return P.umber[5]!;
      if (v > 0.82) return P.gold[2]!;
      const tuft = Math.abs(((u * 4) % 1) - 0.5) < 0.04 && v > 0.3 && v < 0.65;
      return mt(BOARD_VERM, face(Math.max(l.k, 0.42), side, 0, v < 0.32 ? -0.8 : 0.3) * (tuft ? 0.68 : 0.94), X, Y, 0.08, 1);
    });
    {
      const bx = b1 - 9, by = -seat - 6;
      rect(c, bx - 8, by - 14, bx + 8, by, (X, Y, lx, ly) => {
        const u = (lx - bx) / 8, v = (ly - by + 7) / 7;
        const d = Math.hypot(Math.max(0, Math.abs(u) - 0.55) / 0.45, v);
        if (d > 1) return 0;
        if (d > 0.85) return P.umber[5]!;
        const band = Math.abs(Math.abs(u) - 0.72) < 0.08;
        return band ? P.gold[2]! : mt(SAGE_SILK, face(Math.max(lf.get(lx, ly).k, 0.42), side, u * 0.5, v * 0.7) * 0.86, X, Y, 0.12, 1);
      });
    }
    // sculpted carved rosewood & dark-lacquer scholar tea table: molded tabletop lip, curved corner apron
    // brackets, lower book shelf, crisp open stitched ledger book w/ crimson ribbon & celadon tea service!
    const tt = 0.55 * H;
    contact(c, t0 - 2, t1 + 2, 0.75);
    // carved legs with warm-lit chamfers & dark lacquer feet
    for (const lx0 of [t0 + 2, t1 - 6.5]) {
      box(c, lf, side, lx0, -tt + 5, lx0 + 4.5, -2, M.wood, 91, 0.25, 1, 1, 0.06);
      box(c, lf, side, lx0 - 1, -3, lx0 + 5.5, 0, M.lacq, 92, 0.1, 1, 1, 0.02);
    }
    // lower shelf & carved under-table waist apron with curved corner brackets
    box(c, lf, side, t0 + 3, -0.16 * H, t1 - 3, -0.16 * H + 3.5, M.wood, 93, 0.25, 1, 1, 0.05);
    rect(c, t0 + 5.5, -tt + 4.5, t1 - 5.5, -tt + 11.5, (X, Y, lx, ly) => {
      const u = (lx - (t0 + 5.5)) / Math.max(1, (t1 - 5.5) - (t0 + 5.5));
      const v = (ly - (-tt + 4.5)) / 7;
      const arch = 0.42 + 0.58 * Math.pow(Math.abs(u - 0.5) * 2, 2.2);
      if (v > arch) return 0;
      const l = lf.get(lx, ly);
      if (v > arch - 0.16) return P.umber[5]!;
      if (Math.abs(v - 0.22) < 0.12) return mt(M.gold, face(l.k, side) * 0.75, X, Y, 0.15, 1);
      return mt(M.wood, face(l.k, side, 0, 0.2) * 0.65, X, Y, 0.25, 1);
    });
    // beveled overhanging lacquered tabletop with sunlit upper-left honey rim & fine bronze edge inlay
    rect(c, t0 - 4, -tt, t1 + 4, -tt + 5, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const v = ly + tt;
      if (v < 1.3) return mt(M.wood, face(Math.max(0.65, l.k), side, 0, -1) * 1.18, X, Y, 0.05, 1);
      if (v < 2.4) return mt(M.bronze, face(l.k, side, 0, -0.3) * 0.82, X, Y, 0.12, 1);
      if (v > 4.1) return P.umber[5]!;
      return mt(M.lacq, face(l.k, side, 0, 0.3) * 0.62, X, Y, 0.15, 1);
    });
    {
      const top = -tt;
      // 1. Crisp open stitched archive folio: dark indigo cloth boards, twin gently arched cream pages,
      //    dark spine gutter, fine horizontal ink script rows & crimson silk ribbon bookmark draping over table!
      const bx0 = t0 + 1, bx1 = t0 + 23;
      rect(c, bx0 - 1, top - 6.5, bx1 + 1, top + 6, (X, Y, lx, ly) => {
        const u = (lx - bx0) / (bx1 - bx0);
        // crimson silk ribbon bookmark hanging softly over the front tabletop edge
        if (ly >= top && ly < top + 5.5 && Math.abs(lx - (bx0 + 11.5)) < 1.0) {
          return ly > top + 4.0 ? P.red[5]! : P.red[3]!;
        }
        if (ly >= top || u < 0 || u > 1) return 0;
        // dark indigo linen cover board resting flush on the tabletop
        if (ly > top - 1.6) return Math.abs(u - 0.5) < 0.07 ? P.umber[5]! : u < 0.5 ? P.dusk[2]! : P.dusk[4]!;
        // twin sculpted facing open pages dipping gently into the central spine gutter
        const halfU = Math.abs(u - 0.5) * 2; // 0 gutter .. 1 outer page edge
        const pageH = 1.6 + Math.sin(halfU * Math.PI * 0.88) * 3.6;
        if (ly < top - 1.5 - pageH) return 0;
        if (Math.abs(u - 0.5) < 0.045) return P.umber[4]!; // crisp central book gutter
        if (u < 0.05 || u > 0.95) return P.stone[3]!; // page block edges
        const l = lf.get(lx, ly);
        // tiny sepia calligraphy lines visible on both open pages
        const row = Math.floor(top - 1.8 - ly);
        if (row % 2 === 1 && halfU > 0.22 && halfU < 0.80 && ly > top - 1.1 - pageH) return P.umber[2]!;
        const pageLit = face(Math.max(0.6, l.k), side, u < 0.5 ? -0.35 : 0.45, -0.5) * (1.02 - (1 - halfU) * 0.24);
        return mt(M.paper, pageLit, X, Y, 0.04, 0.78);
      });
      // 2. Glazed celadon ceramic teapot & matching teacup resting on a petite dark-lacquer tray
      const tx0 = t1 - 15, tx1 = t1 + 1;
      rect(c, tx0, top - 1.6, tx1, top, (_X, _Y, lx, ly) => (ly < top - 0.9 ? P.bronze[3]! : lx < tx0 + 2 || lx > tx1 - 2 ? P.umber[5]! : P.lacquer[3]!));
      // petite Song celadon ceramic teacup with warm tea surface & subtle rising steam curl
      const cx = t1 - 4.5;
      lathe(c, cx, top - 6.2, top - 1.5, (ly) => 2.5 + (top - 1.5 - ly) * 0.18, (X, Y, u, _lx, ly) => {
        if (ly < top - 5.3) return Math.abs(u) < 0.65 ? P.timber[2]! : P.karst[3]!; // warm amber tea inside celadon rim
        return mt(SONG_CELADON, cyl(Math.max(0.55, lf.get(cx, ly).k), u, side) * 0.82, X, Y, 0.18, 0.94);
      });
      // petite matching Song celadon teapot right behind/beside the cup with arched lid knob & tiny spout
      const px = t1 - 11.2;
      lathe(c, px, top - 8.2, top - 1.5, (ly) => {
        const v = (ly - (top - 8.2)) / 6.7;
        if (v < 0.18) return 1.1;
        if (v < 0.34) return 2.6;
        return 3.4 * Math.sin(clamp((v - 0.18) / 0.88, 0.1, 1) * Math.PI * 0.85) + 0.8;
      }, (X, Y, u, _lx, ly) => {
        if (ly < top - 6.8) return mt(M.gold, 0.85, X, Y, 0.08, 1);
        return mt(SONG_CELADON, cyl(Math.max(0.55, lf.get(px, ly).k), u, side) * 0.78, X, Y, 0.2, 0.96);
      });
      rect(c, px + 2.5, top - 6.5, px + 5.2, top - 4.5, (_X, _Y, lx, ly) => (Math.abs((ly - (top - 5.2)) + (lx - (px + 2.5)) * 0.6) < 0.85 ? P.pine[1]! : 0));
      for (let i = 0; i < 6; i++) {
        const sy = top - 8 - i * 1.8, sx = cx + Math.sin(i * 0.95) * 1.3;
        if (i % 2 === 0 || i < 3) rect(c, sx, sy, sx + 1, sy + 1, () => (i < 2 ? P.paper[1]! : P.stone[2]!));
      }
    }
  },
});

// ===========================================================================
// A display screen upstairs: the art of one group hangs on it (a calm dark silk ground in a lacquer
// frame, a carved top rail, feet), so each picture reads against it instead of against the far wall
// ===========================================================================
export const artScreen = definePainter<{ w: number; h: number; leaves: number; at?: At }>("hall.screen", {
  bounds(p) {
    return [-10, -p.h - 0.2 * H, p.w + 10, 6];
  },
  paint(c, p) {
    const lf = new LitField(HALL_LIGHT, p.at, 10);
    const W = p.w, Ht = p.h;
    const side = sideOf(lf, W / 2, -Ht / 2);
    contact(c, -6, W + 6, 0.6);
    const skirt = 0.2 * H;
    const lw = W / p.leaves;
    // the silk panels (round 5: refined deep antique umber-lacquer damask so artworks pop cleanly with zero red bleed,
    // and richly paneled lower wainscot with gilt dado trim & brass leaf hinges)
    const SILK: Ramp = [P.umber[0]!, P.umber[1]!, P.umber[2]!, P.umber[3]!, P.umber[4]!, P.umber[5]!];
    rect(c, 4, -Ht + 7, W - 4, -skirt, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const k = ((lx % lw) + lw) % lw;
      const dado = -skirt - Math.min(1.48 * H, Ht * 0.46);
      const midDado = dado + 0.46 * H;
      // leaf joint stiles with tiny brass hinges
      if (k < 2.2 || k > lw - 2.2) {
        const hinge = Math.abs(ly - (-Ht + 24)) < 3.5 || Math.abs(ly - (dado + 18)) < 3.5 || Math.abs(ly - (midDado + 18)) < 3.5;
        if (hinge) return mt(M.gold, face(l.k, side, 0, -0.4) * 0.85, X, Y, 0.1, 1);
        return mt(M.lacq, face(l.k, side) * 0.42, X, Y, 0.2, 1);
      }
      if (ly > dado) {
        if (ly < dado + 2.5) return mt(M.gold, face(l.k, side, 0, ly < dado + 1.2 ? -0.85 : 0.4) * 0.85, X, Y, 0.1, 1);
        // Upper carved gallery frieze band (dado..midDado) w/ recessed fretwork & inlaid antique-bronze exhibition placard!
        if (ly < midDado) {
          if (ly > midDado - 2.4) return mt(M.gold, face(l.k, side, 0, -0.5) * 0.72, X, Y, 0.15, 1);
          const cxL = lw / 2, cyF = (dado + 2.5 + midDado - 2.4) / 2;
          const px = Math.abs(k - cxL), py = Math.abs(ly - cyF);
          // miniature inlaid antique-bronze exhibition placard centered on each leaf frieze
          if (px < 13 && py < 6.2) {
            if (px > 11.4 || py > 4.8) return mt(M.bronze, face(l.k, side, 0, ly < cyF ? -0.7 : 0.4) * 0.88, X, Y, 0.10, 1);
            if (px > 7.5 && px < 10.0 && Math.abs(ly - cyF) < 1.6) return mt(M.verm, 0.65, X, Y, 0.18, 1); // tiny red seal
            if (px < 6.5 && (Math.abs(ly - (cyF - 1.5)) < 0.7 || Math.abs(ly - (cyF + 1.5)) < 0.7)) return mt(M.gold, 0.74, X, Y, 0.12, 1);
            return mt(M.lacq, 0.34, X, Y, 0.25, 1);
          }
          // subtle recessed gilded frame border & corner cloud-notches flanking the placard
          const exF = Math.min(k - 5.5, lw - 5.5 - k), eyF = Math.min(ly - dado - 5.5, midDado - 5.5 - ly);
          if (exF >= 0 && eyF >= 0 && Math.min(exF, eyF) < 1.2) return mt(M.gold, face(l.k, side) * 0.58, X, Y, 0.25, 1);
          const leafId = Math.floor(lx / lw);
          return mt(M.wood, face(l.k, side) * 0.46 + grain(lx, ly, 117 + leafId, false) * 0.08, X, Y, 0.38, 1);
        }
        // subtle brass kickplate along the foot of each lower wainscot panel
        if (ly > -skirt - 4.5) return mt(M.bronze, face(l.k, side, 0, ly < -skirt - 3 ? -0.7 : 0.3) * 0.65, X, Y, 0.2, 1);
        const fr = 5, bev = 3;
        const ex = Math.min(k - 2.2 - fr, lw - 2.2 - fr - k), ey = Math.min(ly - midDado - fr, -skirt - 4.5 - fr - ly);
        const leafId = Math.floor(lx / lw);
        const g = grain(lx, ly, 109 + leafId, false) * 0.1;
        const leafTone = (hash(leafId, 7, 111) - 0.5) * 0.08;
        if (ex < 0 || ey < 0) {
          if (ex > -1.4 && ey > -1.4) return mt(M.lacq, face(l.k, side) * 0.2, X, Y, 0.3, 1);
          return mt(M.wood, face(l.k, side) * 0.54 + g + leafTone, X, Y, 0.36, 1);
        }
        if (ex < bev || ey < bev) {
          const top = ey < bev && ey <= ex, lft = ex < bev && ex < ey && k - 2.2 - fr < lw / 2;
          const litSide = top || (lft ? side < 0 : side > 0);
          return mt(M.wood, face(l.k, side, 0, top ? -0.8 : 0.6) * (litSide ? 0.86 : 0.36) + g, X, Y, 0.25, 1);
        }
        // subtle carved inner gilt line & centered diamond boss inside each raised wainscot panel
        const cxL = lw / 2, cyL = (midDado - skirt - 4.5) / 2;
        const boss = Math.abs(k - cxL) + Math.abs(ly - cyL);
        if (Math.abs(Math.min(ex, ey) - 6) < 0.8) return mt(M.gold, face(l.k, side) * 0.52, X, Y, 0.3, 1);
        if (boss < 9 && boss > 6.5) return mt(M.wood, face(l.k, side, 0, ly < cyL ? -0.7 : 0.5) * 0.72, X, Y, 0.28, 1);
        return mt(M.wood, face(l.k, side) * 0.48 + g * 1.2 + leafTone, X, Y, 0.4, 1);
      }
      const e = Math.min(k - 2.2, lw - 2.2 - k, ly + Ht - 7, dado - ly);
      if (Math.abs(e - 4.5) < 0.7) return mt(M.gold, face(l.k, side) * 0.58, X, Y, 0.28, 1);
      const damask = Math.sin(lx * 0.22) * Math.sin(ly * 0.22) * 0.04 + vnoise(lx * 0.35, ly * 0.08, 95) * 0.05;
      return mt(SILK, face(l.k, side) * 0.46 + damask, X, Y, 0.32, 1);
    });
    // the skirt: a fret of dark timber over the floor
    rect(c, 4, -skirt, W - 4, -5, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const a = ((lx % 9) + 9) % 9;
      if (ly < -skirt + 3 || a < 2) return mt(M.lacq, face(l.k, side, 0, ly < -skirt + 1.5 ? -0.8 : 0) * 0.6, X, Y, 0.1, 1);
      return 0;
    });
    // the frame: end posts with finials and feet, the top rail with a carved crest
    for (const fx of [3, W - 3]) {
      lathe(c, fx, -Ht - 6, 0, () => 3.4, (X, Y, u, _lx, ly) => mt(M.lacq, cyl(lf.get(fx, ly).k, u, side, 0.2), X, Y, 0.0, 1));
      lathe(c, fx, -Ht - 12, -Ht - 5, () => 3.2, (X, Y, u, _lx, ly) => mt(M.gold, cyl(lf.get(fx, ly).k, u, side), X, Y, 0.0, 1));
      box(c, lf, side, fx - 0.16 * H, -6, fx + 0.16 * H, 0, M.lacq, 97, 0.05, 1, 2, 0.02);
    }
    box(c, lf, side, 0, -Ht, W, -Ht + 7, M.lacq, 99, 0.0, 1, 2, 0.04);
    rect(c, 0, -Ht, W, -Ht + 1, (X, Y, lx, ly) => mt(M.wood, face(lf.get(lx, ly).k, side, 0, -1) * 1.1, X, Y, 0.1, 1));
    const cw = Math.min(0.9 * H, W * 0.3);
    poly(c, [W / 2 - cw, -Ht, W / 2 - cw * 0.6, -Ht - 7, W / 2, -Ht - 11, W / 2 + cw * 0.6, -Ht - 7, W / 2 + cw, -Ht], (X, Y, lx, ly) => {
      const sc = Math.sin((lx - W / 2) * 0.35) * Math.cos((ly + Ht) * 0.6) > 0.45;
      return mt(sc ? M.gold : M.lacq, face(lf.get(lx, ly).k, side, 0, -0.5) * (sc ? 0.8 : 0.65), X, Y, 0.1, 1);
    });
  },
});

// ===========================================================================
// The near foot (P5): dark things between us and the walk line, cut by the frame's bottom (a bench seen
// from behind, a planter of bamboo, a big jar, a length of low rail), so the floor below the walk line is
// a framed foreground instead of an empty band. Silhouettes in the warm dark, a rim of the room's light
// along their tops; never tall enough to reach a service (their tops stay well below the walk line)
// ===========================================================================
export interface NearFootP {
  kind: "bench" | "planter" | "jar" | "rail" | "brazier" | "stanchion" | "pine";
  /** Width (plane px) for the bench and the rail; the height of the top above the anchor (plane px). */
  w: number;
  top: number;
  seed: number;
  /** (round 3) The light on its rim: the room's lamps (warm, the default) or the gate's day (cool). */
  rim?: "warm" | "cool";
  /** Skip static rising sparks on "brazier" when live `hall.brazierglow` owns them (zero ghost doubles, Round 42 P22). */
  noSparks?: boolean;
  /** (Round 83 W-HUNT-83-05) Retire procedural flat-polygon silhouette when fine-1:1 NB3 sprite replaces it. */
  artReplaced?: boolean;
}

/** The near foot's dark: warm near-black, a rim of lamplight on top edges. */
const NEAR_DARK: Ramp = [P.timber[3]!, P.umber[1]!, P.umber[2]!, P.umber[3]!, P.umber[4]!, P.umber[5]!, P.ink[0]!];
/** The same with the gate's cool day on its rim (round 3). */
const NEAR_COOL: Ramp = [P.tile[1]!, P.tile[3]!, P.dusk[2]!, P.umber[3]!, P.umber[4]!, P.umber[5]!, P.ink[0]!];
/** A candle seen through a stone lantern's paper (round 4): a dim amber going into the near dark. */
const CANDLE: Ramp = [P.ember[3]!, P.ember[4]!, P.umber[0]!, P.umber[1]!, P.umber[2]!];
/** The brazier's coals: a hot gold core down through orange to a deep red (round 3). */
const COALS: Ramp = [P.ember[1]!, P.ember[3]!, P.red[1]!, P.red[2]!, P.red[3]!, P.red[4]!, P.red[5]!];

export const nearFoot = definePainter<NearFootP>("hall.nearfoot", {
  bounds(p) {
    const half = p.kind === "bench" || p.kind === "rail" || p.kind === "stanchion" ? p.w / 2 + 12 : 1.1 * H;
    return [-half, -p.top - 0.9 * H, half, 0.9 * H];
  },
  paint(c, p) {
    if (p.artReplaced) return;
    const T = -p.top;
    // the body sinks below the frame: everything runs on down to 0.9 H under the anchor
    const B = 0.9 * H;
    // (round 3, W2-6: they read as faint outlines) the near plane holds the darkest darks: the bodies pushed down into
    // the near-black, the rim along their tops kept bright, in the gate's cool day where it faces the gate (p.rim)
    const RAMP = p.rim === "cool" ? NEAR_COOL : NEAR_DARK;
    const dark = (X: number, Y: number, t: number): number => tn(RAMP, clamp(t < 0.35 ? t : 0.35 + (t - 0.35) * 1.35, 0, 1), X, Y, 0.5);
    if (p.kind === "bench") {
      const W = p.w / 2;
      // a long bench seen from behind: its yoke rail sweeping up at both ends (rim-lit), a carved splat at
      // the middle and at each end, open bays between, the seat's edge, the legs running out of the frame
      rect(c, -W - 8, T - 12, W + 8, B, (X, Y, lx, ly) => {
        const u = Math.abs(lx) / W;
        const lift = Math.pow(Math.max(0, u - 0.8) / 0.2, 2) * 10;
        const top = T - lift + Math.sin(u * Math.PI) * 2;
        const v = ly - top;
        if (u > 1.06) return 0;
        if (v < 0) return 0;
        if (v < 8) return v < 1.5 ? dark(X, Y, 0.0 + vnoise(lx * 0.06, 1, p.seed) * 0.15) : v < 3 ? dark(X, Y, 0.3) : dark(X, Y, 0.62);
        if (u > 1) return 0;
        const vv = ly - T;
        if (vv > 58 && vv < 66) return dark(X, Y, vv < 60 ? 0.3 : 0.7);
        if (vv >= 66) return W - Math.abs(lx) < 10 || Math.abs(Math.abs(lx) - W * 0.45) < 4 ? dark(X, Y, 0.85) : 0;
        // the splats: a solid board with a carved roundel, at the middle and the ends
        const splat = Math.abs(lx) < 0.14 * W || W - Math.abs(lx) < 0.1 * W;
        if (splat) {
          const rc = Math.hypot(lx, vv - 30);
          if (Math.abs(lx) < 0.14 * W && rc < 11 && rc > 7) return dark(X, Y, 0.42);
          return dark(X, Y, 0.74 + (Math.abs(lx) < 0.14 * W && Math.abs(Math.abs(lx) - 0.13 * W) < 1 ? -0.3 : 0));
        }
        // the open bays: a thin rail at mid height
        return Math.abs(vv - 34) < 2 ? dark(X, Y, 0.7) : 0;
      });
    } else if (p.kind === "rail") {
      const W = p.w / 2;
      const n = Math.max(2, Math.round(p.w / (0.8 * H)));
      const span = p.w / n;
      rect(c, -W, T - 8, W, B, (X, Y, lx, ly) => {
        const v = ly - T;
        const k = (lx + W) % span;
        const dPost = Math.min(k, span - k);
        if (dPost < 4) return v < -4 ? (dPost < 3 ? dark(X, Y, 0.2) : 0) : dark(X, Y, v < 0 ? 0.3 : 0.82);
        if (v < 0) return 0;
        if (v < 6) return dark(X, Y, v < 1.5 ? 0.22 : 0.7);
        if (v > 34 && v < 39) return dark(X, Y, 0.75);
        const r = Math.hypot(k - span / 2, v - 20);
        if (v < 34 && r < 7 && r > 4) return dark(X, Y, 0.6);
        return v > 39 ? dark(X, Y, 0.88) : 0;
      });
    } else if (p.kind === "brazier") {
      // (round 3, W1-7) a bronze tripod brazier seen from behind: splayed legs out of the frame's foot, a deep bowl
      // with a rolled lip, embers glowing over its rim (the near plane's one warm light), a thread of smoke
      const R = 0.5 * H, lipY = T + 6, bowlB = T + 0.42 * H;
      // the legs: three splayed bars from under the bowl down out of the frame
      for (const [lx0, sp] of [[-0.6, -0.35], [0.0, 0.0], [0.6, 0.35]] as const) {
        const x0 = lx0 * R, x1 = x0 + sp * H;
        poly(c, [x0 - 4, bowlB - 6, x0 + 4, bowlB - 6, x1 + 5, B, x1 - 5, B], (X, Y, lx) => dark(X, Y, lx0 === 0 ? 0.86 : Math.abs(lx - x0) < 2 ? 0.55 : 0.75));
      }
      // the bowl: a wide hemisphere under the lip, a rim light on its upper edge (the embers light it from above)
      rect(c, -R - 4, lipY, R + 4, bowlB + 2, (X, Y, lx, ly) => {
        const v = (ly - lipY) / (bowlB - lipY);
        const half = (R + 4) * Math.sqrt(Math.max(0, 1 - v * v * 0.85));
        if (Math.abs(lx) > half) return 0;
        if (v < 0.1) return dark(X, Y, 0.0);
        const band = Math.abs(v - 0.35) < 0.05;
        return dark(X, Y, band ? 0.35 : 0.62 + v * 0.25 + Math.abs(lx) / R * 0.1);
      });
      // the embers heaped over the rim: hot cores, darker clinkers, a few sparks rising
      rect(c, -R + 4, T - 10, R - 4, lipY, (X, Y, lx, ly) => {
        const crown = lipY - (1 - (lx / (R - 4)) ** 2) * 10 + (vnoise(lx * 0.3, 1, p.seed) - 0.5) * 4;
        if (ly < crown) return 0;
        const n = fbm(lx * 0.25, ly * 0.4, p.seed + 3, 2);
        // glowing coals: deep orange-red, a few hot cores, dark clinkers; dimmer down into the bowl
        // (round 3, director: on the lantern ramp the near plane's ink turned them to beige gravel) the coals glow on
        // the red ramp, hot cores of lantern gold among them, so they still read as fire under the plane's ink
        if (n > 0.66) return tn(NEAR_DARK, 0.6, X, Y, 0);
        const hot = n < 0.36 && ly - crown < 5;
        return tn(COALS, clamp(hot ? 0.08 : 0.3 + (ly - crown) / 16 + (n - 0.5) * 0.3, 0, 1), X, Y, 0.4);
      });
      if (!p.noSparks) {
        for (let i = 0; i < 6; i++) {
          const sx = (hash(i, 1, p.seed) - 0.5) * R * 1.2, sy = T - 16 - hash(i, 2, p.seed) * 0.5 * H;
          rect(c, sx, sy, sx + 1, sy + 1, (X, Y) => tn(COALS, i < 2 ? 0.0 : 0.3, X, Y, 0));
        }
      }
    } else if (p.kind === "stanchion") {
      // (round 4, W2-m: two turned posts and a velvet rope read as a modern bank's queue line) a stone lantern seen
      // from behind in the near dark: a jewel finial, a wide cap with its corners turned up, the light box with a
      // candle's dim glow in its window, the platform, the shaft running out of the frame; a rim of the room's light
      // (or the gate's, p.rim) along every top edge and its left side. Same footprint as the rope line was.
      const R = Math.min(p.w / 2, 0.46 * H);
      const parts: [number, number, (v: number) => number][] = [
        // [v0, v1, half width at v (0..1 down the part)]
        [0, 8, (v) => 4.2 * Math.sin(Math.max(0.15, v) * Math.PI) * (v < 0.3 ? 0.75 : 1)],
        [8, 21, (v) => R * (0.28 + 0.72 * Math.pow(v, 0.6)) + (v > 0.75 ? (v - 0.75) * 10 : 0)],
        [21, 46, () => 0.21 * H],
        [46, 54, (v) => 0.3 * H - v * 3],
        [54, 1e4, () => 0.11 * H],
      ];
      rect(c, -R - 6, T, R + 6, B, (X, Y, lx, ly) => {
        const v = ly - T;
        const part = parts.findIndex(([a, b]) => v >= a && v < b);
        if (part < 0) return 0;
        const [a, b, hwf] = parts[part]!;
        const pv = (v - a) / Math.min(40, b - a);
        const hw = hwf(clamp(pv, 0, 1));
        const ax = Math.abs(lx);
        if (ax > hw) return 0;
        // the cap's upturned corners: its lower edge curls up at the tips
        if (part === 1 && ax > R * 0.8 && v > b - 2 - (ax - R * 0.8) * 0.5) return 0;
        const topEdge = v - a < 1.5 && (part !== 4);
        const leftRim = lx < -hw + 1.5;
        // the light box's window: a candle's glow seen through the paper on its far side
        if (part === 2 && ax < 0.1 * H && v > a + 6 && v < b - 7) {
          // (a candle's dim amber through the far side's paper, warmest low where the flame sits)
          const g = 1 - ax / (0.1 * H);
          return tn(CANDLE, clamp(0.85 - g * 0.45 - (v - a - 6) / 60, 0, 1), X, Y, 0.4);
        }
        if (topEdge) return dark(X, Y, 0.05 + vnoise(lx * 0.1, 3, p.seed) * 0.15);
        if (leftRim) return dark(X, Y, 0.38);
        // stone: a little mottled, darker down the shaft into the frame's foot
        return dark(X, Y, 0.66 + fbm(lx * 0.12, ly * 0.12, p.seed, 2) * 0.12 + (part === 4 ? clamp((v - 54) / 120, 0, 0.15) : 0));
      });
    } else if (p.kind === "pine") {
      // (round 3, W1-7) a potted pine seen from behind: a round glazed pot cut by the frame, a twisting trunk, three
      // cloud-shaped needle pads, their upper edges rimmed
      // (round 3, director: its pads floated as pale-topped bowls with no trunk reaching them, the same value as the
      // floor) a gnarled trunk climbs to the crown and carries each pad on its own branch; the pads are flat needle
      // clouds with tufted tops, darker than the floor, the room's light only on the tufts' tips
      const R = 0.5 * H, potT = T + 0.62 * H;
      lathe(c, 0, potT, B, (ly) => R * Math.min(1, 0.82 + Math.sqrt(Math.max(0, ly - potT) / (0.6 * H)) * 0.25), (X, Y, u, _lx, ly) => dark(X, Y, ly < potT + 2 ? 0.15 : 0.66 + Math.abs(u) * 0.15));
      const fl = hash(p.seed, 5, 1301) < 0.5 ? -1 : 1;
      const TOPH = 0.92 * H;
      const trunk = (t: number): [number, number] => [fl * Math.sin(t * 3.4 + 0.5) * 0.13 * H, potT - t * TOPH];
      const blob = (x: number, y: number, r: number, v: number, rimV: number): void => {
        rect(c, x - r - 1, y - r - 1, x + r + 1, y + r + 1, (X, Y, lx, ly) => {
          const d = Math.hypot(lx - x, ly - y);
          if (d > r) return 0;
          return dark(X, Y, lx - x < -r * 0.45 && d > r - 1.6 ? rimV : v);
        });
      };
      // the trunk: thick at the soil, thinning as it twists up, its lamp side (west) catching a thread of light
      for (let k = 0; k <= 60; k++) {
        const t = k / 60;
        const [x, y] = trunk(t);
        blob(x, y, 6 - t * 3.2, 0.86, 0.4);
      }
      const pads: [number, number, number][] = [[-0.36, 0.4, 0.4], [0.32, 0.64, 0.44], [-0.04, 0.92, 0.34]];
      for (const [px, py, pr] of pads) {
        const cx = fl * px * H, cy = potT - py * H, rw = pr * H;
        // its branch, sagging a little from the trunk out to the pad's heart
        const [bx, by] = trunk(Math.min(1, (py - 0.08) / (TOPH / H)));
        for (let k = 0; k <= 24; k++) {
          const t = k / 24;
          blob(bx + (cx - bx) * t, by + (cy + 3 - by) * t + Math.sin(t * Math.PI) * 4, 3.2 - t * 1.4, 0.86, 0.45);
        }
        // the pad: a low dome of needle tufts over a flatter, darker underside
        rect(c, cx - rw - 2, cy - rw * 0.5 - 8, cx + rw + 2, cy + rw * 0.2 + 2, (X, Y, lx, ly) => {
          const du = (lx - cx) / rw;
          if (Math.abs(du) > 1) return 0;
          const dome = Math.sqrt(1 - du * du);
          const tuft = Math.pow(0.5 + 0.5 * Math.cos((lx - cx) * 0.62 + vnoise(lx * 0.07, 5, p.seed) * 3.4 + p.seed), 3);
          const topY = cy - dome * rw * 0.34 - tuft * 5 * dome + (vnoise(lx * 0.4, 3, p.seed) - 0.5) * 3;
          const botY = cy + dome * rw * 0.13 + 2 - tuft * 2;
          if (ly < topY || ly > botY) return 0;
          const d = ly - topY;
          // the tufts' tips catch the room's light; needle strokes hang down from them; the underside in the dark
          if (d < 1.4 && tuft > 0.45) return dark(X, Y, 0.14);
          const stroke = d < 7 && (((lx * 2 + ly * 0.6) % 5) + 5) % 5 < 1.2 && tuft > 0.15;
          if (stroke) return dark(X, Y, 0.55);
          return dark(X, Y, 0.84 + (ly - cy) / Math.max(1, botY - cy) * 0.1);
        });
      }
    } else if (p.kind === "jar") {
      const R = 0.62 * H;
      lathe(c, 0, T, B, (ly) => {
        const v = ly - T;
        if (v < 7) return R * 0.45;
        if (v < 11) return R * 0.36;
        return R * Math.min(1, 0.5 + Math.sqrt((v - 11) / (R * 0.9)) * 0.5);
      }, (X, Y, u, _lx, ly) => {
        const v = ly - T;
        const rim = v < 2 || (v > 11 && v < 13 && Math.abs(u) > 0.5);
        const sheen = Math.abs(u + 0.55) < 0.06 && v > 16 && v < 60;
        return dark(X, Y, rim ? 0.2 : sheen ? 0.45 : 0.72 + Math.abs(u) * 0.15);
      });
    } else {
      // a planter: a wooden box cut by the frame's bottom, bamboo leaves fanning up out of it
      const bw = 0.55 * H, bt = T + 0.75 * H;
      rect(c, -bw, bt, bw, B, (X, Y, lx, ly) => {
        const v = ly - bt;
        if (v < 2) return dark(X, Y, 0.2);
        const slat = ((v % 13) + 13) % 13 < 1.2;
        return dark(X, Y, slat ? 0.88 : 0.7 + (Math.abs(lx) > bw - 3 ? -0.15 : 0));
      });
      for (let i = 0; i < 7; i++) {
        const a0 = -1.15 + (i / 6) * 2.3 + (hash(i, 1, p.seed) - 0.5) * 0.3;
        const len = (0.55 + hash(i, 2, p.seed) * 0.35) * 0.95 * H;
        const bx = (hash(i, 3, p.seed) - 0.5) * bw;
        // a cane, then a spray of narrow leaves at its tip
        const tx = bx + Math.sin(a0) * len, ty = bt - Math.cos(a0) * len;
        for (let k = 0; k <= 24; k++) {
          const t = k / 24;
          const x = bx + (tx - bx) * t + Math.sin(t * Math.PI) * 4 * Math.sign(a0), y = bt + (ty - bt) * t;
          const X = Math.round(c.X(x)), Y = Math.round(c.Y(y));
          c.buf.set(X, Y, NEAR_DARK[4]!);
        }
        for (let j = 0; j < 4; j++) {
          const la = a0 + (j - 1.5) * 0.5 + (hash(i, j + 5, p.seed) - 0.5) * 0.3;
          const ll = 0.24 * H + hash(i, j + 9, p.seed) * 0.1 * H;
          const pts: number[] = [];
          for (let k = 0; k <= 8; k++) {
            const t = k / 8, wdt = Math.sin(t * Math.PI) * 3.2;
            const x = tx + Math.sin(la) * ll * t, y = ty - Math.cos(la) * ll * t + t * t * 6;
            pts.push(x + Math.cos(la) * wdt, y + Math.sin(la) * wdt);
          }
          for (let k = 8; k >= 0; k--) {
            const t = k / 8, wdt = Math.sin(t * Math.PI) * 3.2;
            const x = tx + Math.sin(la) * ll * t, y = ty - Math.cos(la) * ll * t + t * t * 6;
            pts.push(x - Math.cos(la) * wdt, y - Math.sin(la) * wdt);
          }
          poly(c, pts, (X, Y, lx, ly) => {
            const up = ly < ty - Math.cos(la) * ll * 0.5;
            return tn(NEAR_DARK, up && hash(Math.floor(lx), Math.floor(ly), p.seed) > 0.55 ? 0.35 : 0.68, X, Y, 0.3);
          });
        }
      }
    }
  },
});

// ===========================================================================
// The Prize Court's ring, side-on (round 1, L14: it replaces the seal painted on the floor in perspective):
// a low stone dais set into the court's paving between the ring's ends, a kerb at each end, a carved post at
// each end with a great braided rope slung between them (paper streamers hanging off it), and a banner pole
// outside each post. The rope hangs behind the fighters; nothing here is collision.
// ===========================================================================
export interface RingP {
  /** The ring's length (px); the anchor is its west end on the court floor (the walk line). */
  w: number;
  /** How deep the court's paving band runs up behind the walk line here (px). */
  band: number;
  /** (round 3) Which banner poles stand: [west, east] (the gong tower is the west marker when it stands there). */
  poles?: [boolean, boolean];
  /** (round 8) Split plane rendering: "back" behind fighters (play), "front" in front of fighters (front), or undefined (both). */
  part?: "back" | "front";
  /** (Round 69 W-HUNT-69-02) Optional [x0, x1] Prow Stair well opening skipped by front curb so descending Zhusha never gets neck-sliced. */
  well?: [number, number];
  /** (Round 83 W-HUNT-83-04) Skip procedural corner posts when crisp fine-1:1 NB3 `court-ring-post` sprites own them! */
  noPosts?: boolean;
  /** (Round 84 W-HUNT-84-05) Skip procedural chess-pawn brazier poles when NB3 `court-ring-brazier-post` owns them! */
  noBrazierPoles?: boolean;
}

export const ring = definePainter<RingP>("court.ring", {
  bounds(p) {
    if (p.part === "front") return [-0.36 * H, -0.58 * H, p.w + 0.36 * H, 0.22 * H];
    return [-0.9 * H, -3.6 * H, p.w + 0.9 * H, 0.2 * H];
  },
  paint(c, p) {
    const W = p.w;
    const SUN = 1.0, SIDE = -0.8;
    // Chest/shoulder-height rear martial-arts ring posts & back crimson rope (cleanly framing Zhusha & Lion
    // while leaving generous open air below the Lion's mid-pounce paws so it never reads like tightrope walking!)
    const postH = 1.04 * H;
    const posts = [-0.16 * H, W + 0.16 * H];
    const [ax, bx] = posts as [number, number];
    void p.band;

    // --- FRONT LAYER (plane: "front"): foreground red-lacquered studded curb & low braided crimson
    //     guide-rope slung between the two foreground corner stone lantern newels (`dress.ts`), cleanly
    //     in front of both Zhusha's shins & the Lion Champion's legs while staying below the Lion's cape
    //     and above install-bar so combat readability stays 100% unobstructed!
    if (p.part !== "back") {
      const fy0 = 2, fy1 = Math.round(0.13 * H);
      const inWell = (lx: number): boolean => !!p.well && lx >= p.well[0] - 4 && lx <= p.well[1] + 4;
      // Crisp grounded dark-slate ambient-occlusion shadow directly beneath the foreground red ring curb (Round 30 P10)
      rect(c, ax - 0.11 * H, fy1 - 1, bx + 0.12 * H, fy1 + 2.5, (_X, _Y, lx, ly) => (inWell(lx) ? 0 : ly < fy1 + 1.2 ? P.karst[8]! : P.karst[7]!));
      rect(c, ax - 0.1 * H, fy0, bx + 0.1 * H, fy1, (X, Y, lx, ly) => {
        if (inWell(lx)) return 0;
        const v = (ly - fy0) / (fy1 - fy0);
        if (v < 0.16) return mt(M.verm, face(SUN, SIDE, 0, -0.9) * 0.86, X, Y, 0.08, 1);
        if (v > 0.84) return mt(M.lacqDay, 0.26, X, Y, 0.12, 1);
        const stud = Math.abs((((lx - ax) % (0.6 * H)) + 0.6 * H) % (0.6 * H) - 0.3 * H) < 2.2 && Math.abs(v - 0.5) < 0.22;
        if (stud) return mt(M.gold, face(SUN, SIDE, 0, (v - 0.5) * 2) * 0.92, X, Y, 0.06, 1);
        return mt(M.verm, 0.50 - v * 0.18 + (fbm(lx * 0.08, ly * 0.4, 119, 2) - 0.5) * 0.1, X, Y, 0.14, 1);
      });
      // Sleek low braided aged-oxblood silk foreground ring rope spanning the two foreground stone newels
      const rx0 = ax + 0.16 * H, rx1 = bx - 0.16 * H;
      const fry = -0.37 * H, fsag = 0.18 * H;
      const fRopeY = (x: number): number => {
        const u = clamp((x - rx0) / Math.max(1, rx1 - rx0), 0, 1);
        return fry + fsag * 4 * u * (1 - u);
      };
      rect(c, rx0, fry - 5, rx1, fry + fsag + 6, (X, Y, lx, ly) => {
        const cy = fRopeY(lx);
        const d = ly - cy;
        const thick = 3.4;
        if (Math.abs(d) > thick) return 0;
        if (Math.abs(d) > thick - 0.9) return P.umber[5]!;
        // Round 84 (W-HUNT-84-05): Crisp 3-strand diagonal braided silk cord with recessed dark umber valleys & sunlit crown sheen
        const ph = (((lx * 0.82 + d * 1.55) % 9) + 9) % 9;
        if (ph > 7.6 && Math.abs(d) < thick - 1.1) return P.umber[4]!;
        const strandCrown = ph < 2.4 && d < 0.6 ? 0.24 : ph < 4.5 ? 0.08 : ph > 6.4 ? -0.26 : -0.04;
        const goldThread = ph > 1.8 && ph < 2.6 && d < -0.5 && d > -1.8;
        if (goldThread) return P.bronze[1]!;
        const shade = d > thick - 1.5 ? -0.26 : d < -thick + 1.4 ? 0.14 : 0;
        return mt(M.verm, clamp(face(SUN, SIDE, 0, d / thick) * 0.58 + strandCrown + shade, 0.14, 0.94), X, Y, 0.10, 1, 0.12);
      });
      // Antique bronze rope-ring clasps & compact gold-and-crimson tie knots anchoring the front rope onto both front stone newels!
      for (const [kx, dir] of [[rx0, 1], [rx1, -1]] as const) {
        const ky = fry;
        rect(c, kx - 5, ky - 5, kx + 5, ky + 14, (X, Y, lx, ly) => {
          const dx = lx - kx, dy = ly - ky;
          // bronze mounting shackle collar
          if (dy >= -4.5 && dy <= 4.5 && Math.abs(dx) <= 4.5) {
            const rd = Math.hypot(dx, dy);
            if (rd < 4.2 && rd > 1.4) return dx * dir < 0 ? mt(M.gold, 0.96, X, Y, 0.0, 1) : mt(M.bronze, 0.56, X, Y, 0.05, 1);
            if (rd <= 1.4) return P.umber[5]!;
          }
          // neat gold tie-knot & short tassel hanging along inner side of the stone newel
          if (dy > 4.0 && dy < 13.5 && Math.abs(dx - dir * 3) < 2.6) {
            if (dy < 6.4) return mt(M.gold, 0.92, X, Y, 0.0, 1);
            return mt(M.verm, dy > 10.5 ? 0.52 : 0.74, X, Y, 0.10, 1);
          }
          return 0;
        });
      }
      if (p.part === "front") return;
    }

    // --- BACK LAYER (plane: "play"): warm stone kerb, end step kerbs, tall vermilion rear posts, bronze brazier & tall back rope!
    const dh = Math.round(0.26 * H);
    rect(c, -6, -dh, W + 6, 0, (X, Y, lx, ly) => {
      const v = (ly + dh) / dh; // 0 its top .. 1 the walk line
      if (v < 0.09) return mt(P.earth, face(SUN, SIDE, 0, -0.9) * 1.05, X, Y, 0.0, 1);
      if (v < 0.16) return mt(P.earth, 0.5, X, Y, 0.2, 1);
      if (v > 0.9) return mt(P.earth, 0.3, X, Y, 0.3, 1);
      const k = Math.floor((lx + 40) / (0.9 * H)), sw = 0.9 * H;
      const jx = ((lx + 40) % sw + sw) % sw + (hash(k, 1, 113) - 0.5) * 12;
      const joint = Math.abs(jx) < 1 || Math.abs(jx - sw) < 1;
      // (round 4, W2-i: a dashed gold line along the middle read as a road marking) a worn gold inlay only along the
      // kerb's top edge, the slabs' seams the only marks on its face
      if (v < 0.22 && fbm(lx * 0.04, 2, 115, 2) < 0.72) return mt(M.gold, 0.7, X, Y, 0.15, 1);
      const n = fbm(lx * 0.05, ly * 0.2, 101, 3) - 0.5;
      const chip = fbm(lx * 0.3, ly * 0.3, 117, 2) > 0.78 ? -0.12 : 0;
      return mt(P.earth, 0.74 + n * 0.12 - (joint ? 0.25 : 0) + chip - v * 0.08, X, Y, 0.0, 1, 0.4);
    });
    // the kerbs at the ends: low carved stones she steps over, lit on top, crisp solid shadow (Round 71 W-HUNT-71-01: zero 4x4 Bayer checkerboard square!)
    for (const kx of [-0.32 * H, W]) {
      const k0 = kx, k1 = kx + 0.32 * H, kt = -0.2 * H;
      rect(c, k1, -4, k1 + 0.12 * H, 0, (_X, _Y, lx) => (lx < k1 + 0.06 * H ? P.stone[5]! : P.stone[4]!));
      rect(c, k0, kt, k1, 0, (X, Y, lx, ly) => {
        const u = (lx - k0) / (k1 - k0), v = (ly - kt) / -kt;
        const [nx, ny] = bevel(u, v, 0.12, 0.15);
        const carve = Math.abs(v - 0.55) < 0.12 && u > 0.2 && u < 0.8;
        return mt(M.stone, face(SUN, SIDE, nx, ny) * (carve ? 0.75 : 0.95) + (fbm(lx * 0.3, ly * 0.3, 103, 2) - 0.5) * 0.14, X, Y, 0.0, 1);
      });
    }
    // --- the posts and low bronze court braziers at the ring ends (Round 83 W-HUNT-83-04: skip procedural posts when NB3 `court-ring-post` owns them!)
    for (const [i, px] of posts.entries()) {
      const out = i === 0 ? -1 : 1;
      if (!p.noPosts) {
      rect(c, px - 0.18 * H, -1.5, px + 0.20 * H, 2.2, (_X, _Y, lx, ly) => (Math.abs(lx - (px + 1)) > 0.15 * H && ly > 0.8 ? P.karst[7]! : P.karst[8]!));
      // Two-step carved stone drum base with dark lacquer plinth moulding
      rect(c, px - 0.16 * H, -0.27 * H, px + 0.16 * H, 0, (X, Y, lx, ly) => {
        const v = (ly + 0.27 * H) / (0.27 * H);
        const hw = v < 0.36 ? 0.12 * H : v < 0.72 ? 0.145 * H : 0.16 * H;
        const dx = Math.abs(lx - px);
        if (dx > hw) return 0;
        if (dx > hw - 1.2 || Math.abs(v - 0.36) < 0.04 || Math.abs(v - 0.72) < 0.04) return P.karst[7]!;
        const [nx, ny] = bevel((lx - px + hw) / (2 * hw), v, 0.16, 0.14);
        return mt(M.stone, face(SUN, SIDE, nx, ny) * 0.92 + (fbm(lx * 0.25, ly * 0.25, 107, 2) - 0.5) * 0.12, X, Y, 0.04, 1);
      });
      lathe(c, px, -postH, -0.27 * H, (ly) => (Math.abs(ly + postH * 0.62) < 3.5 || Math.abs(ly + 0.31 * H) < 3 ? 0.09 * H : 0.08 * H), (X, Y, u, _lx, ly) => {
        const band = Math.abs(ly + postH * 0.62) < 3.2 || Math.abs(ly + 0.31 * H) < 2.8 || ly < -postH + 4;
        if (Math.abs(u) > 0.86) return P.umber[5]!;
        return band ? mt(M.gold, cyl(SUN, u, SIDE, 0.22), X, Y, 0.02, 1) : mt(M.verm, cyl(SUN, u, SIDE, 0.26) * 0.84, X, Y, 0.08, 1);
      });
      // Carved dark-jade & gilded lotus cap crown matching NB3 Gong Tower finials
      lathe(c, px, -postH - 0.22 * H, -postH + 2, (ly) => {
        const t = (ly + postH + 0.22 * H) / (0.22 * H + 2);
        return t < 0.26 ? 1.8 + t * 10 : t < 0.65 ? 5.2 + Math.sin(((t - 0.26) / 0.39) * Math.PI) * 3.8 : 9.8;
      }, (X, Y, u, _lx, ly) => {
        const t = (ly + postH + 0.22 * H) / (0.22 * H + 2);
        if (Math.abs(u) > 0.88) return P.umber[5]!;
        return t > 0.72 ? mt(P.jade, cyl(SUN, u, SIDE, 0.2) * 0.72, X, Y, 0.1, 1) : mt(M.gold, cyl(SUN, u, SIDE, 0.32) * 1.02, X, Y, 0.02, 1);
      });
      }
      // (round 5 + Round 84 W-HUNT-84-05): Skip procedural neon-yellow chess-pawn brazier pole when NB3 `court-ring-brazier-post` owns it!
      if ((p.poles && !p.poles[i]) || p.noBrazierPoles) continue;
      const qx = px + out * 0.42 * H;
      // carved stepped stone pedestal with crisp grounded contact AO (Round 30 P10)
      rect(c, qx - 15, -1.5, qx + 17, 2.2, (_X, _Y, lx, ly) => (Math.abs(lx - (qx + 1)) > 13.5 && ly > 0.8 ? P.karst[7]! : P.karst[8]!));
      rect(c, qx - 13, -0.18 * H, qx + 13, 0, (X, Y, lx, ly) => {
        const [nx, ny] = bevel((lx - qx + 13) / 26, (ly + 0.18 * H) / (0.18 * H), 0.16, 0.22);
        return mt(M.stone, face(SUN, SIDE, nx, ny) * 0.84, X, Y, 0.05, 1);
      });
      // slender turned bronze-and-lacquer pillar carrying a quiet tripod brazier bowl
      lathe(c, qx, -0.78 * H, -0.18 * H, (ly) => {
        const t = (ly + 0.78 * H) / (0.6 * H);
        return t < 0.14 ? 7.5 : t > 0.86 ? 8.2 : 4.2 + Math.sin(t * Math.PI) * 1.1;
      }, (X, Y, u, _lx, ly) => {
        const band = Math.abs(ly + 0.7 * H) < 2.2 || Math.abs(ly + 0.24 * H) < 2;
        return band ? mt(M.gold, cyl(SUN, u, SIDE, 0.22) * 0.9, X, Y, 0.05, 1) : mt(M.bronze, cyl(SUN, u, SIDE, 0.22) * 0.76, X, Y, 0.1, 1);
      });
      // bronze bowl & sculpted lotus lid finial (total height ~1.06 H, dignified and never stealing focus)
      lathe(c, qx, -1.06 * H, -0.78 * H, (ly) => {
        const t = (ly + 1.06 * H) / (0.28 * H);
        if (t < 0.24) return 1.5 + t * 14;
        if (t < 0.46) return 5 + (t - 0.24) * 32;
        return 12 * Math.sin(clamp((t - 0.35) / 0.7, 0.15, 1) * Math.PI * 0.85);
      }, (X, Y, u, _lx, ly) => {
        const rim = Math.abs(ly + 0.92 * H) < 2;
        return rim ? mt(M.gold, cyl(SUN, u, SIDE, 0.25) * 0.95, X, Y, 0.05, 1) : mt(M.bronze, cyl(SUN, u, SIDE, 0.2) * 0.82, X, Y, 0.1, 1);
      });
    }
    // --- the great back rope: two braided crimson silk strands slung at shoulder height (-0.82..-0.96 H)
    const ry = -postH + 0.08 * H, sag = 0.14 * H;
    const ropeY = (x: number): number => ry + sag * 4 * ((x - ax) / (bx - ax)) * (1 - (x - ax) / (bx - ax));
    // (round 4, W2-i: a red and white twist read as a barber pole, the most graphic line behind the fighters) a thick
    // red silk rope: its two strands twisted, each strand's lit shoulder and its turn into the next in light and dark of
    // the one red, a sheen along its top, a dark underside; gold tassels at both posts
    rect(c, ax, ry - 8, bx, ry + sag + 8, (X, Y, lx, ly) => {
      const cy = ropeY(lx);
      const d = ly - cy;
      const thick = 5.2;
      if (Math.abs(d) > thick) return 0;
      if (Math.abs(d) > thick - 1.1) return P.umber[5]!;
      // Round 84 (W-HUNT-84-05): Rich 3-strand diagonal braided imperial silk hawser with deep twist grooves & muted antique-gold filament glint
      const ph = (((lx * 0.76 + d * 1.48) % 11) + 11) % 11;
      if (ph > 9.4 && Math.abs(d) < thick - 1.3) return P.umber[4]!;
      const strandCrown = ph < 2.8 && d < 1.0 ? 0.24 : ph < 5.4 ? 0.08 : ph > 7.8 ? -0.28 : -0.06;
      const goldGlint = ph > 2.2 && ph < 3.1 && d < -0.6 && d > -2.5;
      if (goldGlint) return P.bronze[1]!;
      const shade = d > thick - 2.0 ? -0.32 : d < -thick + 1.8 ? 0.14 : 0;
      return mt(M.verm, clamp(face(SUN, SIDE, 0, d / thick) * 0.56 + strandCrown + shade, 0.12, 0.94), X, Y, 0.12, 1, 0.14);
    });
    for (const [tx, dir] of [[ax + 0.12 * H, 1], [bx - 0.12 * H, -1]] as const) {
      const ty = ropeY(tx) + 4;
      // the knot, then the tassel's skirt falling cleanly above the foreground low rope
      rect(c, tx - 5, ty, tx + 5, ty + 0.30 * H, (X, Y, lx, ly) => {
        const t = (ly - ty) / (0.30 * H);
        const w = t < 0.16 ? 3.2 : t < 0.24 ? 2.2 : 2.4 + (t - 0.24) * 3.0;
        if (Math.abs(lx - tx) > w) return 0;
        if (t < 0.16) return mt(M.gold, face(SUN, SIDE, (lx - tx) / 4, -0.4) * 1.0, X, Y, 0.0, 1);
        if (t < 0.24) return mt(M.verm, 0.55, X, Y, 0.2, 1);
        const thread = ((Math.floor(lx * 1.3) % 2) + 2) % 2 === 0;
        return mt(M.gold, face(SUN, SIDE, (lx - tx) / 4 * dir, 0) * (thread ? 0.85 : 0.65) - t * 0.15, X, Y, 0.05, 1);
      });
    }
    const n = Math.max(3, Math.round((bx - ax) / (1.05 * H)));
    for (let k = 1; k < n; k++) {
      const sx = ax + ((bx - ax) * k) / n, sy = ropeY(sx) + 3;
      if (k % 2 === 0) {
        // a red tassel
        rect(c, sx - 1, sy, sx + 1, sy + 0.15 * H, (X, Y, _lx, ly) => tn(M.verm, ly > sy + 0.10 * H ? 0.45 : 0.3, X, Y, 0));
        continue;
      }
      // a shide: a white paper strip folded in a crisp zigzag
      for (let j = 0; j < 3; j++) {
        const zx = sx + (j % 2 === 0 ? -4 : 1), zy = sy + 2 + j * 6;
        rect(c, zx, zy, zx + 5, zy + 6, (X, Y, lx, ly) => mt(M.paper, face(SUN, SIDE, (lx - zx - 2.5) * 0.2, 0) - (ly > zy + 5 ? 0.2 : 0), X, Y, 0.0, 0.85));
      }
    }
  },
});

/** A single ruyi cloud mark (0 off, 1 on, 2 its outline) centred on (0, 0), r its lobe's radius (round 4). */
function ruyiMark(x: number, y: number, r: number): number {
  const d = Math.min(Math.hypot(x, y + r * 0.1) - r, Math.hypot(x + r * 0.95, y - r * 0.45) - r * 0.6, Math.hypot(x - r * 0.95, y - r * 0.45) - r * 0.6);
  if (d < -1.2) return Math.abs(Math.hypot(x, y + r * 0.1) - r * 0.45) < 0.7 ? 2 : 1;
  if (d < 0) return 2;
  return 0;
}
