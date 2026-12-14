// The Hall of Works' furniture, each piece with its own silhouette (GDK A.3's readability rule),
// traced from env-hall's furniture sheet and redrawn side-on in the hall's light: the Notice Wall
// under its little roof, the Crane Desk, the Request Board, the docs shelf and the nook's lamp, the
// frames the art hangs in, the shuttered Teahouse. Every piece stands on the walk line with a
// contact shadow, worn where hands and feet touch it. (Round 1: the register desk, the offering
// boxes, the sponsors' board, the map, the nook's bench and the gate moved to services.ts.)

import { definePainter, type PaintCtx } from "../../painter.ts";
import { P } from "../../palette.ts";
import { HALL_LIGHT } from "./lights.ts";
import { M, SCREEN, LitField, bevel, clamp, cord, cyl, face, fbm, grain, hash, lathe, mt, poly, rect, tn, type At, type Ramp } from "./kit.ts";
import { amberLut, tint } from "./tint.ts";
import { hanzi, hanziSize, scrawl } from "./signs.ts";

const H = 96;

export interface FurnP {
  /** Width and height (px); the anchor is the left end on the floor (the walk line). */
  w: number;
  h: number;
  at?: At;
  /** Skip static outer hanging cedar ema tags on `hall.reqboard` so live `hall.reqboardlife` animates them with zero doubles (Round 35 P15). */
  noTags?: boolean;
  /** Skip static hero folded crane (index 1) on `hall.cranedesk` so live `hall.cranelife` breathes its wings with zero ghost doubles (Round 58 P38). */
  liveCrane?: boolean;
  /** Suppress procedural geometry when a strict 0-deg fine-1:1 NB3 sprite owns this piece (Round 74 W-HUNT-74-04). */
  artReplaced?: boolean;
}

/** Light side for a piece (where its light comes from, -1 left .. 1 right). */
function sideOf(lf: LitField, x: number, y: number): number {
  return clamp(lf.get(x, y).dx * 1.6, -1, 1);
}

/** Crisp solid 2px ground contact seam where furniture meets Hall 1F floor (Round 72 W-HUNT-72-04: zero 4x4 Bayer floor skirt!). */
function contact(c: PaintCtx, x0: number, x1: number, strength = 0.7): void {
  if (strength <= 0) return;
  rect(c, x0, -1, x1, 1, (_X, _Y, lx, ly) => {
    if (lx < x0 + 1 || lx > x1 - 1) return ly >= 0 ? P.umber[4]! : 0;
    return ly < 0 ? P.umber[4]! : P.umber[5]!;
  });
}

/** A timber box face: wood with grain, bevelled edges lit toward the light. */
function woodBox(c: PaintCtx, lf: LitField, side: number, x0: number, y0: number, x1: number, y1: number, ramp: Ramp, seed: number, lo = 0.15, hi = 1, bev = 3): void {
  const w = x1 - x0, h = y1 - y0;
  rect(c, x0, y0, x1, y1, (X, Y, lx, ly) => {
    const l = lf.get(lx, ly);
    const [nx, ny] = bevel((lx - x0) / w, (ly - y0) / h, bev / w, bev / h);
    return mt(ramp, face(l.k, side, nx, ny) + grain(lx, ly, seed, h > w) * 0.1, X, Y, lo, hi);
  });
}

/** A gold corner fitting (an L of gold with a rivet) at a box corner. */
function fitting(c: PaintCtx, lf: LitField, side: number, x: number, y: number, sx: number, sy: number, s = 7): void {
  rect(c, Math.min(x, x + sx * s), Math.min(y, y + sy * s), Math.max(x, x + sx * s), Math.max(y, y + sy * s), (X, Y, lx, ly) => {
    const dx = Math.abs(lx - x), dy = Math.abs(ly - y);
    if (dx > 2.4 && dy > 2.4) return 0;
    const l = lf.get(lx, ly);
    return mt(M.gold, face(l.k, side, sx * 0.3, sy * -0.3) * 1.05, X, Y, 0.0, 1);
  });
}

// ---------------------------------------------------------------------------
// The Notice Wall: a carved lacquer-and-cedar proclamation board on two fluted
// posts with stepped cool-limestone drum plinths, a carved cedar & bronze gable
// hood, silk-mounted proclamation scroll & decrees pinned to dark walnut backing.
// ---------------------------------------------------------------------------
const NOTICE_STONE: Ramp = [P.karst[1]!, P.karst[2]!, P.karst[3]!, P.karst[4]!, P.karst[5]!, P.karst[6]!, P.karst[7]!, P.umber[5]!];
const NOTICE_VERM: Ramp = [P.red[2]!, P.red[3]!, P.red[4]!, P.red[5]!, P.umber[3]!, P.umber[4]!, P.umber[5]!];
const NOTICE_SILK: Ramp = [P.tile[1]!, P.tile[2]!, P.tile[3]!, P.tile[4]!, P.tile[5]!, P.umber[5]!];

export const notice = definePainter<FurnP>("hall.notice", {
  bounds(p) {
    return [-0.4 * H, -p.h - 0.5 * H, p.w + 0.4 * H, 6];
  },
  paint(c, p) {
    const lf = new LitField(HALL_LIGHT, p.at, 10);
    const side = sideOf(lf, p.w / 2, -p.h / 2);
    const W = p.w, Ht = p.h;
    const postW = 0.16 * H, foot = 0.28 * H;
    contact(c, -0.08 * H, W + 0.08 * H);

    // 1. Sculpted cool-limestone stepped drum plinths (ZERO Bayer checkerboard) & fluted oxblood-rosewood posts
    const plinthTop = -foot * 0.78;
    for (const [idx, fx] of ([0.08 * W, 0.92 * W] as const).entries()) {
      const baseHalf = foot * 0.56 + 3;
      rect(c, fx - baseHalf - 1, plinthTop - 6, fx + baseHalf + 1, 0, (X, Y, lx, ly) => {
        const l = lf.get(lx, ly);
        const adx = Math.abs(lx - fx);
        // Antique-bronze post shoe collar gripping the column right above the stone drum
        if (ly < plinthTop) {
          const hw = postW * 0.5 + 1.4;
          if (adx > hw) return 0;
          if (adx > hw - 1.0 || ly < plinthTop - 4.8) return P.umber[5]!;
          const u = (lx - fx) / hw;
          return mt(M.bronze, cyl(Math.max(l.k, 0.42), u, side, 0.25) * 0.95, X, Y, 0.08, 1);
        }
        // Stepped cool-limestone drum profile: upper cap -> concave carved lotus waist -> wide base slab
        const t = (ly - plinthTop) / Math.max(1, -plinthTop); // 0 top .. 1 floor
        let hw = baseHalf;
        if (t < 0.26) hw = foot * 0.46 + 1;
        else if (t < 0.64) hw = foot * 0.39 + Math.sin(((t - 0.26) / 0.38) * Math.PI) * -2.2 + 2.5;
        else hw = baseHalf;
        if (adx > hw) return 0;
        if (adx > hw - 1.1 || ly > -1.0) return P.umber[5]!;
        const stepLine = Math.abs(t - 0.26) < 0.05 || Math.abs(t - 0.64) < 0.05;
        if (stepLine) return P.karst[7]!;
        const topLip = t < 0.09 || (t >= 0.64 && t < 0.72);
        const u = (lx - fx) / Math.max(1, hw);
        const strata = (fbm(lx * 0.28, ly * 0.38, 15 + idx * 7, 2) - 0.5) * 0.14;
        const k = face(Math.max(l.k, 0.36), side, u * 0.65, topLip ? -0.9 : 0.1) * 0.88 + strata - (t > 0.86 ? 0.14 : 0);
        return mt(NOTICE_STONE, k, X, Y, 0.18, 0.96);
      });
      // Fluted dark-oxblood & rosewood column shaft with crisp 1px dark-umber contour & upper bronze collar
      const postY0 = -Ht + 0.14 * H;
      lathe(c, fx, postY0, plinthTop - 5, () => postW * 0.5, (X, Y, u, lx, ly) => {
        if (Math.abs(u) > 0.86) return P.umber[5]!;
        const l = lf.get(lx, ly);
        const upperCollar = ly < postY0 + 18 && ly > postY0 + 13;
        const k = cyl(Math.max(l.k, 0.38), u, side, 0.12);
        if (upperCollar) return mt(M.bronze, k * 0.96, X, Y, 0.06, 1);
        const flute = Math.abs(Math.abs(u) - 0.42) < 0.08 ? -0.10 : 0;
        return mt(NOTICE_VERM, k * 0.84 + flute + grain(lx, ly, 41 + idx, true) * 0.06, X, Y, 0.16, 1);
      });
    }

    // 2. Carved lacquer-and-gold outer notice frame + dark walnut slatted backing (exact bx0..bx1/by0..by1 for hall.noticelife!)
    const bx0 = 0.03 * W, bx1 = 0.97 * W, by0 = -Ht + 0.32 * H, by1 = -0.95 * H;
    const framePad = 0.09 * H;
    rect(c, bx0, by0, bx1, by1, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const e = Math.min(lx - bx0, bx1 - lx, ly - by0, by1 - ly);
      if (e < 1.2) return P.umber[5]!;
      // Crisp antique-gold inner fillet framing the proclamation recess
      if (e >= framePad - 2.3 && e <= framePad - 1.1) {
        return mt(M.gold, face(Math.max(l.k, 0.45), side, 0, ly < by0 + framePad ? -0.8 : 0.3) * 0.92, X, Y, 0.04, 1);
      }
      if (e >= framePad - 1.1 && e < framePad) return P.umber[5]!;
      if (e < framePad) {
        const nx = lx < bx0 + framePad ? -0.55 : lx > bx1 - framePad ? 0.55 : 0;
        const ny = ly < by0 + framePad ? -0.65 : ly > by1 - framePad ? 0.55 : 0;
        const trim = e < 2.6 ? 0.16 : 0;
        return mt(M.wood, face(Math.max(l.k, 0.36), side, nx, ny) * 0.72 + trim + grain(lx, ly, 43, nx !== 0) * 0.08, X, Y, 0.22, 1);
      }
      // Dark walnut horizontal wainscot slats behind the notices (rich warm contrast)
      const relY = ly - (by0 + framePad);
      const plankSeam = ((relY % 11) + 11) % 11 < 1.1;
      const topShadow = relY < 3.0 ? -0.16 : 0;
      if (plankSeam) return P.umber[5]!;
      return mt(M.lacq, face(Math.max(l.k, 0.34), side) * 0.46 + topShadow + grain(lx, ly, 45, false) * 0.06, X, Y, 0.22, 1);
    });
    // Antique-gold corner L-fittings with rivets at all 4 corners of the notice frame
    for (const [fx, fy, sx, sy] of [[bx0 + 1, by0 + 1, 1, 1], [bx1 - 1, by0 + 1, -1, 1], [bx0 + 1, by1 - 1, 1, -1], [bx1 - 1, by1 - 1, -1, -1]] as const) {
      fitting(c, lf, side, fx, fy, sx, sy, 8);
    }

    // 3. Silk-mounted proclamation scroll (Sheet 0) & aged rice-paper decrees (Sheets 1..4 — exact coords for hall.noticelife!)
    const sheets: [number, number, number, number][] = [
      [0.06, 0.08, 0.3, 0.86], [0.39, 0.06, 0.24, 0.42], [0.66, 0.1, 0.27, 0.36], [0.41, 0.53, 0.27, 0.38], [0.71, 0.52, 0.22, 0.4],
    ];
    const iw = (bx1 - bx0) - 0.18 * H, ih = (by1 - by0) - 0.18 * H;
    sheets.forEach(([u0, v0, uw, vh], i) => {
      const sx0 = bx0 + 0.09 * H + u0 * iw, sy0 = by0 + 0.09 * H + v0 * ih;
      const sw = uw * iw, sh = vh * ih;
      const tilt = (hash(i, 1, 7) - 0.5) * 0.04;
      rect(c, sx0 - 3, sy0 - 3, sx0 + sw + 3, sy0 + sh + 4, (X, Y, lx, ly) => {
        const u = (lx - sx0) / sw, v = (ly - sy0 - (lx - sx0) * tilt) / sh;
        if (u < 0 || u > 1 || v < 0 || v > 1) {
          // Crisp solid 2px dark-umber drop shadow (ZERO Bayer keep() dots!)
          const su = (lx - sx0 - 1.5) / sw, sv = (ly - sy0 - 2.0) / sh;
          if (su > 0 && su < 1 && sv > 0 && sv < 1) return P.umber[5]!;
          // Turned brass bottom scroll roller knobs on Sheet 0 hanging proclamation scroll
          if (i === 0 && v > 0.93 && v < 0.99 && (u > -0.07 && u < 0 || u > 1 && u < 1.07)) {
            return mt(M.gold, face(lf.get(lx, ly).k, side, u < 0 ? -0.5 : 0.5, -0.4) * 0.95, X, Y, 0.05, 1);
          }
          return 0;
        }
        // Curled bottom-right corner on Sheet 2 (synced with hall.noticelife)
        if (i === 2 && u > 0.82 && v > 0.84 && u + v > 1.74) return u + v > 1.8 ? 0 : mt(M.paper, 0.45, X, Y, 0.3, 1);
        const l = lf.get(lx, ly);
        if (i === 0) {
          // Imperial silk-mounted hanging proclamation scroll: indigo brocade header/footer + Song woodcut + calligraphy + red seal
          if (v < 0.075 || v > 0.925) {
            const trimLine = Math.abs(v - 0.075) < 0.015 || Math.abs(v - 0.925) < 0.015;
            if (trimLine) return P.gold[2]!;
            const weave = ((Math.floor(lx) + Math.floor(ly)) & 3) === 0 ? 0.12 : 0;
            return mt(NOTICE_SILK, face(Math.max(l.k, 0.42), side) * 0.65 + weave, X, Y, 0.15, 0.95);
          }
          // Fine cinnabar-vermilion inner scroll frame
          const onBorder = (Math.abs(u - 0.06) < 0.025 || Math.abs(u - 0.94) < 0.025) && v > 0.095 && v < 0.905
            || (Math.abs(v - 0.095) < 0.012 || Math.abs(v - 0.905) < 0.012 || Math.abs(v - 0.405) < 0.011) && u > 0.06 && u < 0.94;
          if (onBorder) return P.red[4]!;
          // Crisp miniature Song woodblock karst landscape illustration in upper panel (replaces black Rorschach blob!)
          if (v > 0.11 && v < 0.395 && u > 0.08 && u < 0.92) {
            // Tiny cinnabar sun disc in upper-right sky
            if (Math.hypot((u - 0.76) * 1.15, (v - 0.185) * 2.4) < 0.095) return P.red[3]!;
            // Waterline horizon & gentle ink ripples at bottom of woodcut
            if (v > 0.335) {
              const wave = Math.abs(v - 0.365) < 0.008 && Math.sin(u * 26) > 0.2;
              return wave ? P.tile[3]! : P.paper[2]!;
            }
            // Layered Guilin karst silhouettes (far pale slate ridge + crisp near ink peak)
            const farPk = 0.24 - 0.065 * Math.exp(-Math.pow((u - 0.56) / 0.18, 2)) - 0.045 * Math.exp(-Math.pow((u - 0.26) / 0.14, 2));
            const nearPk = 0.275 - 0.095 * Math.exp(-Math.pow((u - 0.34) / 0.14, 2)) - 0.06 * Math.exp(-Math.pow((u - 0.72) / 0.12, 2));
            if (v >= nearPk) {
              const crest = v - nearPk < 0.018;
              return crest ? P.umber[5]! : ((Math.floor(lx) % 3 === 0) ? P.umber[4]! : P.tile[4]!);
            }
            if (v >= farPk) return P.tile[2]!;
            return mt(M.paper, face(l.k, side) * 1.04 - v * 0.06, X, Y, 0.0, 0.78);
          }
          // Square cinnabar imperial seal chop in lower-right of scroll
          if (u > 0.68 && u < 0.87 && v > 0.80 && v < 0.885) {
            const su = (u - 0.68) / 0.19, sv = (v - 0.80) / 0.085;
            if (su < 0.14 || su > 0.86 || sv < 0.14 || sv > 0.86) return P.red[4]!;
            return (((Math.floor(lx) + Math.floor(ly)) & 1) === 0) ? P.red[3]! : P.paper[1]!;
          }
          // Crisp vertical brush-calligraphy columns
          const col = Math.floor((u - 0.10) * 6.8);
          const colFrac = ((u - 0.10) * 6.8) - col;
          const colStop = 0.76 + hash(col, 3, 19) * 0.11;
          if (u > 0.10 && u < 0.90 && v > 0.43 && v < colStop && Math.abs(colFrac - 0.5) < 0.16 && hash(col, Math.floor(v * 34), 23) > 0.22) {
            return P.umber[5]!;
          }
          return mt(M.paper, face(l.k, side) * 1.02 - v * 0.07, X, Y, 0.0, 0.82);
        }
        // Aged rice-paper decrees (Sheets 1..4): subtle inner hairline border, crimson title rule, crisp calligraphy, red seal
        const edgePaper = u < 0.035 || u > 0.965 || v < 0.04 || v > 0.96;
        if (edgePaper) return mt(M.paper, face(l.k, side) * 0.72, X, Y, 0.18, 0.9);
        if (v > 0.14 && v < 0.185 && u > 0.11 && u < 0.89) return P.red[4]!;
        // Small red title stamp top-left & seal chop bottom (clear of Sheet 2/4 bottom-right fluttering curl!)
        if (u > 0.12 && u < 0.24 && v > 0.065 && v < 0.12) return P.red[3]!;
        const sealU = (i === 2 || i === 4) ? 0.22 : 0.78;
        if (Math.abs(u - sealU) < 0.085 && Math.abs(v - 0.84) < 0.055) return P.red[4]!;
        const row = Math.floor(v * 8.5);
        const rowFrac = (v * 8.5) - row;
        const lineEnd = 0.88 - hash(row, i, 31) * 0.28;
        const ink = v > 0.24 && v < 0.78 && rowFrac < 0.30 && u > 0.12 && u < lineEnd && hash(Math.floor(u * 14), row, i + 9) > 0.14;
        if (ink) return P.umber[5]!;
        return mt(M.paper, face(l.k, side) * 1.04 - v * 0.08, X, Y, 0.0, 0.8);
      });
      // Turned brass tack pin at top center with bright gold highlight dot
      const pinX = sx0 + sw / 2, pinY = sy0 + 0.5;
      rect(c, pinX - 2, pinY - 2, pinX + 2, pinY + 2, (X, Y, lx, ly) => {
        if (Math.hypot(lx - pinX, ly - pinY) > 1.8) return 0;
        return ly < pinY && lx < pinX ? P.gold[0]! : mt(M.gold, face(lf.get(lx, ly).k, side, 0, -1), X, Y, 0.05, 1);
      });
    });

    // 4. Outer curved carved lacquer & gold-edged cloud knee-braces cradling the overhanging eaves (strictly outside frame corners!)
    const ry = -Ht + 0.32 * H;
    for (const [idx, fx, dir] of ([[0, 0.08 * W, -1], [1, 0.92 * W, 1]] as const)) {
      poly(c, [fx + dir * 5, ry + 1, fx + dir * 24, ry + 1, fx + dir * 16, ry + 8, fx + dir * 5, ry + 20], (X, Y, lx, ly) => {
        const l = lf.get(lx, ly);
        const diag = Math.abs((lx - fx) * dir + (ly - ry - 1) - 22);
        if (diag < 1.6) return mt(M.gold, face(Math.max(l.k, 0.45), side, 0, 0.4) * 0.92, X, Y, 0.05, 1);
        return mt(NOTICE_VERM, face(Math.max(l.k, 0.38), side, dir * 0.3, 0.5) * 0.76 + (idx & 1) * 0.02, X, Y, 0.18, 1);
      });
    }

    // 5. Carved dark-cedar & antique-bronze upturned gable canopy hood + twin hanging crimson silk tassels
    timberHood(c, lf, side, -0.32 * H, W + 0.32 * H, ry, 0.38 * H, 77);
    // Decorative crimson-and-gold silk tassels hanging gently under the outer timber hood eaves
    for (const tx of [-0.18 * H, W + 0.18 * H]) {
      rect(c, tx - 1.5, ry + 0.1 * H, tx + 1.5, ry + 0.1 * H + 15, (_X, _Y, lx, ly) => {
        const dy = ly - (ry + 0.1 * H);
        if (dy < 3) return Math.abs(lx - tx) < 0.8 ? P.gold[2]! : 0;
        if (dy < 5.5) return Math.abs(lx - tx) < 1.4 ? P.gold[1]! : 0;
        return Math.abs(lx - tx) < 1.2 ? (dy > 11 ? P.red[5]! : P.red[3]!) : 0;
      });
    }

    // 6. Clutter at its foot: tied proclamation bundle, Song celadon paste pot with brush & two curled fallen sheets
    {
      const fx = 0.08 * W + foot / 2 + 8;
      rect(c, fx, -11, fx + 17, 0, (X, Y, lx, ly) => {
        const l = lf.get(lx, ly);
        const k = Math.floor((ly + 11) / 2.2);
        if (Math.abs(lx - fx - 9) < 0.8) return tn(P.red, 0.35, X, Y, 0);
        if (((ly + 11) % 2.2) < 0.7) return mt(M.paper, face(l.k, side) * 0.55, X, Y, 0.2, 1);
        return mt(M.paper, face(l.k, side, 0, k === 0 ? -0.8 : 0) * (0.95 - k * 0.03) + (lx - fx > 15 ? -0.1 : 0), X, Y, 0.0, 0.85);
      });
      const px = fx + 26;
      const POT_GLAZE = [P.karst[3]!, P.pine[0]!, P.pine[1]!, P.pine[2]!, P.pine[3]!, P.pine[4]!, P.umber[4]!] as const;
      const potDir = Math.sign(side) || -1;
      lathe(c, px, -10, 0, (ly) => {
        const t = (ly + 10) / 10;
        return t < 0.18 ? 3.8 : 4.2 + Math.sin(clamp((t - 0.12) / 0.88, 0, 1) * Math.PI) * 1.6;
      }, (X, Y, u, _lx, ly) => {
        const t = (ly + 10) / 10;
        const uLit = u * potDir;
        const round = clamp(0.46 + uLit * 0.44 + (0.45 - t) * 0.24, 0.06, 0.94);
        if (t < 0.15 || t > 0.88) return mt(M.bronze, clamp(round * 0.82, 0.14, 0.92), X, Y, 0.16, 0.96, 0.08);
        const spec = Math.exp(-Math.pow((uLit - 0.45) / 0.22, 2) - Math.pow((t - 0.38) / 0.22, 2)) * 0.28;
        return mt(POT_GLAZE, clamp(round * 0.72 + spec, 0.08, 0.92), X, Y, 0.22, 0.98, 0.08);
      });
      rect(c, px + 1, -17, px + 2, -8, (X, Y, lx, ly) => mt(M.wood, face(lf.get(lx, ly).k, side), X, Y, 0.1, 1));
      for (const [ox, w2, curl] of [[0.46, 16, 1], [0.58, 13, -1]] as const) {
        const x0 = W * ox;
        rect(c, x0, -4, x0 + w2, 0, (X, Y, lx, ly) => {
          const u = (lx - x0) / w2;
          const top = -1.5 - (curl > 0 ? Math.max(0, u - 0.7) * 9 : Math.max(0, 0.3 - u) * 9);
          if (ly < top) return 0;
          const l = lf.get(lx, ly);
          const ink = ly > top + 0.8 && ((Math.floor(lx) % 3) === 0) && u > 0.15 && u < 0.85;
          return ink ? tn(M.ink, 0.35, X, Y, 0.3) : mt(M.paper, face(l.k, side, 0, ly < top + 1 ? -0.7 : 0) * 0.9, X, Y, 0.05, 0.9);
        });
      }
    }
  },
});

/**
 * A carved dark-cedar & antique-bronze gable hood over the Notice Wall: overlapping cedar shingle courses,
 * gentle upturned outer eaves with bronze end-caps, carved oxblood-and-gold fascia frieze, and a gilded ridge beam.
 */
export function timberHood(c: PaintCtx, lf: LitField, side: number, x0: number, x1: number, eave: number, rh: number, seed: number): void {
  const cx = (x0 + x1) / 2, span = (x1 - x0) / 2;
  const FAS = 0.11 * H;
  rect(c, x0 - 6, eave - rh - 8, x1 + 6, eave + FAS + 4, (X, Y, lx, ly) => {
    const l = lf.get(lx, ly);
    const d = Math.abs(lx - cx);
    const ax = d / Math.max(1, span);
    const lift = rh * 0.14 * Math.pow(Math.max(0, ax - 0.62) / 0.38, 2.0);
    const eaveY = eave - lift;
    // Crisp dark contact shadow thrown beneath the fascia onto the board
    if (ly >= eaveY + FAS) return d < span - 4 && ly < eaveY + FAS + 3 ? P.umber[5]! : 0;
    // Carved lacquer & bronze fascia frieze with recessed gold bead
    if (ly >= eaveY) {
      if (d > span + 1) return 0;
      const e = ly - eaveY;
      const endCap = span - d < 4;
      if (e < 1.2 || e > FAS - 1.2 || span + 1 - d < 1.1) return P.umber[5]!;
      if (endCap) return mt(M.bronze, face(Math.max(l.k, 0.45), side, Math.sign(lx - cx) * 0.5, -0.3) * 0.92, X, Y, 0.06, 1);
      if (e < 2.6) return mt(M.gold, face(Math.max(l.k, 0.45), side, 0, -0.8) * 0.95, X, Y, 0.05, 1);
      if (Math.abs(e - FAS * 0.55) < 0.9 && (((lx - x0) % 12) + 12) % 12 < 6) {
        return mt(M.bronze, face(Math.max(l.k, 0.42), side) * 0.78, X, Y, 0.1, 1);
      }
      return mt(NOTICE_VERM, face(Math.max(l.k, 0.36), side) * 0.68 + grain(lx, ly, seed, false) * 0.06, X, Y, 0.18, 1);
    }
    const t = (eaveY - ly) / Math.max(1, eaveY - (eave - rh));
    const hw = span * (1 - 0.20 * t) + (t < 0.18 ? Math.pow((0.18 - t) / 0.18, 1.6) * 5.5 : 0);
    // Sculpted bronze-capped ridge beam with carved upturned scroll finials
    if (ly < eave - rh) {
      const rv = (eave - rh) - ly;
      const rw = span * 0.80 + 2;
      const finial = d > rw - 9 && d < rw + 3 && rv < 7.5 - Math.abs(d - (rw - 2)) * 0.45;
      if (finial) {
        if (rv > 6.2 || d > rw + 1.8) return P.umber[5]!;
        return mt(M.bronze, face(Math.max(l.k, 0.48), side, Math.sign(lx - cx) * 0.4, -0.7) * 0.98, X, Y, 0.04, 1);
      }
      if (rv > 5.0 || d > rw) return 0;
      if (rv > 4.0 || d > rw - 1.1) return P.umber[5]!;
      if (rv > 2.8) return mt(M.gold, face(Math.max(l.k, 0.46), side, 0, -0.9) * 0.95, X, Y, 0.04, 1);
      return mt(M.wood, face(Math.max(l.k, 0.38), side, 0, -0.2) * 0.62, X, Y, 0.18, 1);
    }
    if (d > hw) return 0;
    if (hw - d < 1.2) return P.umber[5]!;
    if (hw - d < 3.4) return mt(M.bronze, face(Math.max(l.k, 0.42), side, Math.sign(lx - cx) * 0.5, -0.5) * 0.86, X, Y, 0.10, 1);
    // Overlapping fine-1:1 carved cedar shingle courses with crisp vertical seams & lit lower lips
    const CH = 0.10 * H;
    const k = Math.floor((eaveY - ly) / CH), cv = ((eaveY - ly) % CH) / CH;
    const bw = 0.24 * H;
    const bi = Math.floor((lx - x0 + (k % 2) * bw * 0.5) / bw);
    const bu = (((lx - x0 + (k % 2) * bw * 0.5) % bw) + bw) % bw / bw;
    const newer = hash(bi, k, seed) > 0.86 ? 0.10 : hash(bi, k, seed) < 0.10 ? -0.10 : 0;
    if (bu < 0.05) return P.umber[5]!;
    if (cv < 0.16) return mt(M.wood, face(Math.max(l.k, 0.40), side, 0, -0.8) * 0.92 + newer, X, Y, 0.12, 1);
    if (cv > 0.85) return P.umber[5]!;
    return mt(M.wood, face(Math.max(l.k, 0.36), side, (lx - cx) / span * 0.25, -0.3) * 0.60 + newer + grain(lx, ly, seed + bi, false) * 0.08 - t * 0.06, X, Y, 0.22, 1);
  });
}

/**
 * A small tiled roof seen side-on: rows of round tiles, a ridge, ends turned up.
 * Pass `jade = true` for exterior Prize Court roofs unified with Foxiang Ge's glazed emerald-jade
 * barrel tiles, upturned sweeping eaves, sculpted chiwen ridge horns, and painted pine/teal soffit.
 */
export function tileRoof(c: PaintCtx, lf: LitField, side: number, x0: number, x1: number, eave: number, rh: number, seed: number, jade = false): void {
  const cx = (x0 + x1) / 2, span = (x1 - x0) / 2;
  if (jade) {
    const ridgeH = Math.max(5, Math.round(rh * 0.15));
    const ridgeHalf = span * 0.65;
    const soffitH = Math.max(6, Math.round(rh * 0.16));
    const liftAt = (ax: number): number => rh * 0.25 * Math.pow(Math.max(0, ax - 0.54) / 0.46, 2.2);
    const halfAt = (u: number): number => span * (1 - 0.35 * Math.pow(clamp(u, 0, 1), 0.72));
    rect(c, x0 - 14, eave - rh - ridgeH * 2.5 - 4, x1 + 14, eave + soffitH + 3, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const dx = lx - cx, adx = Math.abs(dx);
      const ax = adx / Math.max(1, span);
      const lift = liftAt(Math.min(1.12, ax));
      const eaveY = eave - lift;
      const ridgeY = eave - rh;
      // 1. Sculpted multi-tiered glazed-jade ridge beam + carved lotus relief + curling chiwen dragon-tail finials
      if (ly < ridgeY) {
        const dy = ridgeY - ly;
        const hornRange = adx > ridgeHalf - 10 && adx < ridgeHalf + 9;
        if (hornRange && dy < ridgeH * 2.45) {
          const hv = dy / (ridgeH * 2.45);
          const curveX = ridgeHalf + 1.8 * Math.sin(hv * Math.PI * 1.15) - 4.8 * hv * hv;
          const thick = 3.5 - 1.5 * hv;
          const hd = Math.abs(adx - curveX);
          if (hd < thick + 0.9) {
            if (hd >= thick - 0.2) return P.pine[5]!;
            const litEdge = (dx < 0 ? adx > curveX : adx < curveX) || hv > 0.78;
            if (hv > 0.80) return mt(M.bronze, face(l.k, side, dx < 0 ? -0.5 : 0.5, -0.7) * 0.96, X, Y, 0.04, 1);
            return tn(P.jade, clamp((litEdge ? 0.22 : 0.62) + (dx > 0 ? 0.16 : -0.06) + hv * 0.10, 0.12, 0.96), X, Y, 0.24);
          }
        }
        if (adx > ridgeHalf + 2.5 || dy > ridgeH + 1) return 0;
        const rv = dy / ridgeH;
        if (rv > 0.96 || adx > ridgeHalf + 1.1) return P.pine[5]!;
        if (rv > 0.74) return tn(P.jade, clamp(0.16 + (dx > 0 ? 0.18 : 0), 0.10, 0.90), X, Y, 0.22);
        if (rv < 0.20) return P.pine[5]!;
        // carved horizontal lotus-scroll relief & antique-bronze ridge bosses matching palace-wing-e
        const boss = Math.abs(((lx - x0) % 10 + 10) % 10 - 5) < 1.6 && rv > 0.36 && rv < 0.66;
        if (boss) return mt(M.bronze, face(l.k, side, 0, -0.4) * 0.88, X, Y, 0.08, 1);
        return tn(P.jade, clamp(0.46 + (rv < 0.42 ? 0.14 : -0.06) + clamp(dx / Math.max(1, ridgeHalf), -1, 1) * 0.18, 0.16, 0.96), X, Y, 0.24);
      }
      // 2. Concave glazed emerald-jade imperial bamboo-tile slope (Foxiang Ge 1:1 contrast & tile rhythm)
      if (ly <= eaveY + 1.5) {
        const u = clamp((eaveY - ly) / Math.max(1, eaveY - ridgeY), 0, 1);
        let hw = halfAt(u);
        if (u < 0.28) hw += Math.pow((0.28 - u) / 0.28, 1.8) * Math.min(11, rh * 0.24);
        if (adx > hw) return 0;
        const edge = hw - adx;
        if (edge < 1.3) return P.pine[5]!;
        if (edge < 4.5 && ly <= eaveY) {
          // Sweeping jade corner hip ridge with crisp sunlit celadon outer cheek & dark inner shadow
          if (u < 0.13 && edge < 2.8) return mt(M.bronze, face(l.k, side, dx < 0 ? -0.6 : 0.6, -0.5) * 0.92, X, Y, 0.06, 1);
          if (edge > 3.4) return P.pine[5]!;
          return tn(P.jade, clamp((dx < 0 ? 0.18 : 0.56) + (edge > 2.3 ? 0.16 : -0.04) + u * 0.12, 0.10, 0.96), X, Y, 0.24);
        }
        // Scalloped circular glazed-jade wadang drip-tile end caps along the curved lower eave
        const pitch = 7;
        const k = ((((lx - x0) % pitch) + pitch) % pitch) / pitch;
        if (eaveY - ly < 5.0) {
          const f = k - 0.5; // -0.5 .. 0.5 across each barrel tile
          const rimDrop = 1.4 * Math.sqrt(Math.max(0, 1 - 4 * f * f));
          const capY = eaveY + rimDrop - ly;
          if (capY < 0) return 0;
          if (capY < 1.1 || Math.abs(f) > 0.42) return P.pine[5]!;
          const capLit = 0.24 + (f + 0.5) * 0.44 + clamp(dx / Math.max(1, span), -1, 1) * 0.14;
          return tn(P.jade, clamp(capLit, 0.12, 0.95), X, Y, 0.24);
        }
        // Bold 3D cylindrical emerald-jade barrel tiles + crisp dark pine troughs + overlapping horizontal courses
        const colI = Math.floor((lx - x0) / pitch);
        const courseH = 9.0;
        const courseI = Math.floor((u * rh) / courseH);
        const cf = (((u * rh) % courseH) + courseH) % courseH;
        // Deep dark pine mortar groove separating every vertical cylindrical tile column
        if (k > 0.80 || k < 0.06) return P.pine[5]!;
        // Subtle 1px dark step shadow at each horizontal tile overlap
        if (cf < 1.35) return k < 0.45 ? P.jade[7]! : P.pine[5]!;
        const rib = k < 0.28 ? -0.32 : k < 0.54 ? -0.06 : 0.22;
        const lipCatch = cf > courseH - 1.3 ? -0.10 : 0;
        const tileVar = (hash(colI, courseI, seed) - 0.5) * 0.18;
        const concave = Math.exp(-Math.pow((u - 0.58) / 0.42, 2)) * -0.14;
        const sun = clamp(dx / Math.max(1, span), -1, 1) * 0.18;
        const underRidge = u > 0.88 ? (u - 0.88) / 0.12 * 0.18 : 0;
        const shade = 0.54 + rib + lipCatch + tileVar + concave + sun + underRidge + (1 - u) * 0.08 - (l.k - 0.85) * 0.22;
        if (shade > 0.86) return tn(P.pine, clamp(0.45 + (shade - 0.86) * 2.8, 0.30, 1), X, Y, 0.24);
        return tn(P.jade, clamp(shade, 0.10, 0.98), X, Y, 0.24);
      }
      // 3. Deep emerald-pine shadowed soffit & painted teal/gold imperial rafter ends tucked beneath the eave
      const ey = ly - (eaveY + 1.5);
      if (ey > soffitH || adx > span - 1) return 0;
      if (ey > soffitH - 1.2 || ey < 1.2) return P.pine[5]!;
      const raf = (((lx - x0) % 8.5) + 8.5) % 8.5;
      if (ey > 1.6 && ey < soffitH - 1.6 && raf < 4.2) {
        if (raf > 1.3 && raf < 2.9 && ey > soffitH * 0.34 && ey < soffitH * 0.72) {
          return mt(M.gold, face(l.k, side) * 0.72, X, Y, 0.14, 1);
        }
        return tn(P.jade, clamp(0.58 + (raf > 2.8 ? 0.18 : 0) + (dx > 0 ? 0.12 : 0), 0.35, 0.96), X, Y, 0.24);
      }
      return P.pine[5]!;
    });
    return;
  }
  // the slope curves in toward the ridge; the eave tips curl up
  const half = (ly: number): number => {
    const t = (eave - ly) / rh; // 0 at the eave .. 1 at the ridge
    return span * (1 - 0.32 * Math.pow(t, 0.7));
  };
  rect(c, x0 - 8, eave - rh - 8, x1 + 8, eave + 6, (X, Y, lx, ly) => {
    const l = lf.get(lx, ly);
    const t = (eave - ly) / rh;
    const d = Math.abs(lx - cx);
    if (t > 1.0 && t < 1.18 && d < half(eave - rh) + 2) {
      // sculpted antique-bronze & slate-tile ridge roll (replaces flat bright yellow bar on the gallery teahouse)
      if (t > 1.13) return mt(M.bronze, face(l.k, side, 0, -0.9) * 0.86, X, Y, 0.12, 1);
      if (t < 1.03) return P.umber[5]!;
      return mt(M.tile, face(l.k, side, 0, 0.25) * 0.66, X, Y, 0.18, 1);
    }
    if (t < 0) {
      // the eave's edge: a dark fascia with round tile ends
      if (t > -0.12 && d < span + 2) {
        const k = (((lx - x0) % 9) + 9) % 9;
        return k < 6 ? mt(M.tile, face(l.k, side, 0, 0.3) * 0.75, X, Y, 0.2, 1) : mt(M.dark, 0.5, X, Y, 0.3, 1);
      }
      return 0;
    }
    if (t > 1) return 0;
    let hw = half(ly);
    // upturned ends: a curl near the eave
    if (t < 0.25) hw += (0.25 - t) * 0.35 * rh;
    if (d > hw) return 0;
    // tile courses: vertical rolls, darker gaps, catching the light on their rounded tops
    const k = ((((lx - x0) % 8) + 8) % 8) / 8;
    const roll = Math.sin(k * Math.PI);
    const course = (((t * rh) % 7) + 7) % 7 < 1.2;
    return mt(M.tile, face(l.k, side, (k - 0.5) * 1.4, -0.4) * (0.42 + 0.35 * roll) - (course ? 0.12 : 0) + (hash(Math.floor((lx - x0) / 8), Math.floor(t * rh / 7), seed) > 0.85 ? -0.1 : 0), X, Y, 0.1, 1);
  });
}

// ---------------------------------------------------------------------------
// The Crane Desk: fine-1:1 carved rosewood & oxblood-lacquer scholar's origami
// writing desk with bronze fittings, cushioned brocade stool, inkstone & cranes.
// ---------------------------------------------------------------------------
export const craneDesk = definePainter<FurnP>("hall.cranedesk", {
  bounds(p) {
    return [-0.5 * H, -p.h - 0.45 * H, p.w + 10, 6];
  },
  paint(c, p) {
    const lf = new LitField(HALL_LIGHT, p.at, 8);
    const side = sideOf(lf, p.w / 2, -p.h / 2);
    const W = p.w, Ht = p.h;
    contact(c, 0, W, 0.7);

    // 1. Carved dark-rosewood cushioned scholar stool (front-left of desk) with bronze leg collars & brocade cushion
    const sx0 = -0.42 * H, sx1 = 0.18 * H, sTop = -0.46 * H;
    contact(c, sx0 - 1, sx1 + 1, 0.5);
    for (const [idx, lx0] of ([sx0 + 2, sx1 - 7.5] as const).entries()) {
      rect(c, lx0, sTop + 4, lx0 + 5.5, 0, (X, Y, lx, ly) => {
        const u = (lx - lx0) / 5.5;
        if (u < 0.16 || u > 0.84 || ly > -1.0) return P.umber[5]!;
        const l = lf.get(lx, ly);
        if (ly > -6 && ly < -2) return mt(M.bronze, face(Math.max(l.k, 0.44), side, (u - 0.5) * 1.4, 0) * 0.96, X, Y, 0.06, 1);
        return mt(M.wood, face(Math.max(l.k, 0.38), side, (u - 0.5) * 1.2, 0) * 0.78 + grain(lx, ly, 3 + idx, true) * 0.06, X, Y, 0.18, 1);
      });
    }
    rect(c, sx0 + 6, -0.18 * H, sx1 - 6, -0.18 * H + 3.5, (X, Y, lx, ly) => {
      if (ly < -0.18 * H + 0.8 || ly > -0.18 * H + 2.7) return P.umber[5]!;
      return mt(M.wood, face(Math.max(lf.get(lx, ly).k, 0.36), side, 0, -0.4) * 0.72, X, Y, 0.2, 1);
    });
    rect(c, sx0, sTop, sx1, sTop + 6, (X, Y, lx, ly) => {
      const e = Math.min(lx - sx0, sx1 - lx, ly - sTop, sTop + 6 - ly);
      if (e < 0.9) return P.umber[5]!;
      if (Math.abs(ly - (sTop + 3.5)) < 0.8) return mt(M.gold, face(Math.max(lf.get(lx, ly).k, 0.44), side) * 0.82, X, Y, 0.08, 1);
      return mt(M.lacq, face(Math.max(lf.get(lx, ly).k, 0.38), side, 0, ly < sTop + 2 ? -0.7 : 0.3) * 0.68, X, Y, 0.14, 1);
    });
    rect(c, sx0 + 1, sTop - 7.5, sx1 - 1, sTop, (X, Y, lx, ly) => {
      const u = (lx - (sx0 + 1)) / (sx1 - sx0 - 2), v = (ly - (sTop - 7.5)) / 7.5;
      if ((u < 0.04 || u > 0.96) && v < 0.28) return 0;
      if (u < 0.03 || u > 0.97 || v < 0.12) return P.umber[5]!;
      if (v > 0.82) return P.gold[2]!;
      const tuft = Math.abs(((u * 3) % 1) - 0.5) < 0.05 && v > 0.32 && v < 0.68;
      const l = lf.get(lx, ly);
      return mt(NOTICE_VERM, face(Math.max(l.k, 0.42), side, 0, v < 0.35 ? -0.8 : 0.25) * (tuft ? 0.65 : 0.94), X, Y, 0.10, 1);
    });

    // 2. Carved rosewood & dark-lacquer scholar desk: contoured legs w/ bronze feet, curved knee-braces, ornate central drawer & gilded top
    const top = -Ht;
    for (const [idx, lx0] of ([4, W - 12.5] as const).entries()) {
      rect(c, lx0, top + 7, lx0 + 8.5, 0, (X, Y, lx, ly) => {
        const u = (lx - lx0) / 8.5;
        if (u < 0.12 || u > 0.88 || ly > -1.0) return P.umber[5]!;
        const l = lf.get(lx, ly);
        if (ly > -7.5 && ly < -1.5) return mt(M.bronze, face(Math.max(l.k, 0.44), side, (u - 0.5) * 1.4, 0) * 0.94, X, Y, 0.06, 1);
        if (ly > top + 20 && ly < top + 23.5) return mt(M.bronze, face(Math.max(l.k, 0.42), side, (u - 0.5) * 1.2, 0) * 0.88, X, Y, 0.08, 1);
        const flute = Math.abs(u - 0.5) < 0.12 ? -0.10 : 0;
        return mt(M.wood, face(Math.max(l.k, 0.38), side, (u - 0.5) * 1.2, 0) * 0.78 + flute + grain(lx, ly, 7 + idx, true) * 0.08, X, Y, 0.18, 1);
      });
      const dir = idx === 0 ? 1 : -1;
      const bx = idx === 0 ? lx0 + 8 : lx0;
      poly(c, [bx, top + 21, bx + dir * 16, top + 21, bx + dir * 9, top + 27, bx, top + 34], (X, Y, lx, ly) => {
        const edge = Math.abs((lx - bx) * dir + (ly - (top + 21)) - 15) < 1.5;
        return edge ? mt(M.gold, face(Math.max(lf.get(lx, ly).k, 0.42), side) * 0.82, X, Y, 0.08, 1) : mt(M.lacq, face(Math.max(lf.get(lx, ly).k, 0.36), side) * 0.54, X, Y, 0.16, 1);
      });
    }
    rect(c, 2, top + 6, W - 2, top + 22, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const e = Math.min(lx - 2, W - 2 - lx, ly - (top + 6), top + 22 - ly);
      if (e < 1.0) return P.umber[5]!;
      if (ly > top + 19.8) return mt(M.gold, face(Math.max(l.k, 0.42), side, 0, 0.5) * 0.78, X, Y, 0.10, 1);
      for (const [px0, px1] of [[13, W * 0.27], [W * 0.73, W - 13]] as const) {
        if (lx >= px0 && lx <= px1 && ly >= top + 9.5 && ly <= top + 18.5) {
          const pe = Math.min(lx - px0, px1 - lx, ly - (top + 9.5), top + 18.5 - ly);
          if (pe < 1.1) return mt(M.gold, face(Math.max(l.k, 0.42), side) * 0.68, X, Y, 0.14, 1);
          return mt(M.lacq, face(Math.max(l.k, 0.36), side) * 0.48, X, Y, 0.18, 1);
        }
      }
      return mt(M.wood, face(Math.max(l.k, 0.38), side, 0, ly < top + 9 ? -0.5 : 0.2) * 0.72 + grain(lx, ly, 9, false) * 0.07, X, Y, 0.2, 1);
    });
    rect(c, W * 0.29, top + 8.5, W * 0.71, top + 19.5, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const e = Math.min(lx - W * 0.29, W * 0.71 - lx, ly - (top + 8.5), top + 19.5 - ly);
      if (e < 1.0) return P.umber[5]!;
      if (e < 2.0) return mt(M.gold, face(Math.max(l.k, 0.46), side, 0, ly < top + 11 ? -0.8 : 0.4) * 0.88, X, Y, 0.06, 1);
      return mt(NOTICE_VERM, face(Math.max(l.k, 0.40), side, 0, 0) * 0.72 + grain(lx, ly, 13, false) * 0.05, X, Y, 0.16, 1);
    });
    rect(c, W / 2 - 5, top + 12, W / 2 + 5, top + 16, (_X, _Y, lx, ly) => {
      const dx = Math.abs(lx - W / 2), dy = Math.abs(ly - (top + 14));
      if (dx > 4.2 || (dx > 2.5 && dy > 1.0)) return 0;
      return dy < 0.7 && dx < 2.2 ? P.gold[0]! : P.bronze[1]!;
    });
    rect(c, -4, top, W + 4, top + 7, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const v = ly - top;
      if (lx < -3 || lx > W + 3 || v > 6.1) return P.umber[5]!;
      if (v < 1.6) return mt(M.wood, face(Math.max(l.k, 0.56), side, 0, -1) * 1.18, X, Y, 0.02, 1);
      if (v < 3.0) return mt(M.bronze, face(Math.max(l.k, 0.46), side, 0, -0.3) * 0.86, X, Y, 0.08, 1);
      return mt(M.lacq, face(Math.max(l.k, 0.38), side, 0, 0.4) * 0.60 + grain(lx, ly, 11, false) * 0.06, X, Y, 0.12, 1);
    });
    for (const [fx, sx] of [[-4, 1], [W + 4, -1]] as const) fitting(c, lf, side, fx, top, sx, 1, 6);

    // 3. Warm golden candlelight pool cast onto the east folding workspace by the scholar's table lamp
    const lampX = W * 0.77;
    rect(c, W * 0.52, top, W + 3, top + 3.5, (X, Y, lx, ly) => {
      const g = clamp(1 - Math.abs(lx - lampX) / (W * 0.34), 0, 1);
      if (g < 0.18 || ly > top + 2.2) return 0;
      return mt(M.wood, clamp(0.74 + g * 0.36 - (ly - top) * 0.14, 0.25, 1), X, Y, 0.02, 0.92, 0.14);
    });
    rect(c, W * 0.35, top - 4.5, W * 0.45, top, (X, Y, lx, ly) => {
      const e = Math.min(lx - W * 0.35, W * 0.45 - lx, ly - (top - 4.5));
      if (e < 0.9) return P.umber[5]!;
      return mt(M.lacq, face(Math.max(lf.get(lx, ly).k, 0.42), side, 0, ly < top - 3 ? -0.8 : 0.2) * 0.72, X, Y, 0.1, 1);
    });
    lathe(c, W * 0.48, top - 13, top, () => 3.4, (X, Y, u, _lx, ly) => {
      if (Math.abs(u) > 0.85) return P.umber[5]!;
      if (ly < top - 11.2 || ly > top - 1.8) return mt(M.bronze, cyl(0.7, u, side, 0.2), X, Y, 0.08, 1);
      return mt(M.lacq, cyl(Math.max(lf.get(W * 0.48, ly).k, 0.4), u, side, 0.25), X, Y, 0.0, 1);
    });
    rect(c, W * 0.48 - 0.5, top - 25, W * 0.48 + 1, top - 13, (X, Y, lx, ly) => (ly < top - 21 ? tn(M.ink, 0.1, X, Y, 0) : mt(M.wood, face(lf.get(lx, ly).k, side), X, Y, 0.1, 1)));
    rect(c, W * 0.54, top - 2.2, W * 0.98, top, (X, Y, lx, ly) => {
      const g = clamp(1 - Math.abs(lx - lampX) / (W * 0.32), 0, 1);
      const sheetEdge = Math.abs(lx - W * 0.87) < 0.7;
      if (sheetEdge) return P.umber[3]!;
      return mt(M.paper, clamp(face(lf.get(lx, ly).k, side, 0, -1) * 0.82 + g * 0.38, 0.2, 1.05), X, Y, 0.0, 0.74);
    });
    {
      const lxC = lampX;
      lathe(c, lxC, top - 6.5, top, (ly) => (ly > top - 2.4 ? 5.2 : ly > top - 4.2 ? 3.4 : 1.7), (X, Y, u, _lx, ly) => {
        return mt(M.bronze, clamp(cyl(0.85, u, -0.4, 0.22) + (ly < top - 4 ? 0.12 : 0), 0.12, 1), X, Y, 0.06, 0.96, 0.12);
      });
      rect(c, lxC - 6.2, top - 21.5, lxC + 6.2, top - 6.2, (X, Y, lx, ly) => {
        const u = (lx - lxC) / 5.6;
        const v = (ly - (top - 21.5)) / 15.3;
        if (v < 0.14) {
          const cw = 0.25 + v * 4.2;
          if (Math.abs(u) > cw) return 0;
          return mt(M.bronze, clamp(0.82 - u * 0.35 - v * 0.6, 0.15, 0.98), X, Y, 0.05, 0.95, 0.12);
        }
        const half = 0.76 + Math.sin(clamp((v - 0.14) / 0.86, 0, 1) * Math.PI) * 0.24;
        if (Math.abs(u) > half) return 0;
        if (v < 0.22 || v > 0.91) return Math.abs(u) > half - 0.16 ? P.umber[5]! : mt(M.lacq, 0.52 - u * 0.18, X, Y, 0.1, 0.95, 0.12);
        if (Math.abs(u) > half - 0.15 || Math.abs(Math.abs(u) - 0.34) < 0.08) return P.umber[4]!;
        const dCore = Math.hypot(u * 0.95, (v - 0.60) * 1.35);
        return tn(SCREEN, clamp(0.02 + dCore * 0.56, 0.0, 0.84), X, Y, 0.22);
      });
    }
    const cranes: [number, number, boolean][] = [[0.11, 0, true], [0.25, 0, false], [0.60, 0, false]];
    cranes.forEach(([u, , red], i) => {
      if (p.liveCrane && i === 1) return;
      crane(c, lf, side, W * u, top - 2, 1 + (i === 1 ? 0.15 : 0), red, i === 2);
    });
  },
});

/** A folded paper crane, side-on: crisp faceted origami silhouette with dark fold creases & sunlit wing tips. */
export function crane(c: PaintCtx, lf: LitField, side: number, x: number, y: number, s: number, red: boolean, flip: boolean): void {
  const f = flip ? -1 : 1;
  const pts = [
    x - 9 * s * f, y - 6 * s, // tail tip
    x - 3 * s * f, y - 2 * s,
    x - 5 * s * f, y - 13 * s, // back wing tip
    x + 0 * s * f, y - 3 * s,
    x + 4 * s * f, y - 11 * s, // front wing tip
    x + 3 * s * f, y - 2 * s,
    x + 10 * s * f, y - 9 * s, // neck and head
    x + 8 * s * f, y - 1 * s,
    x - 2 * s * f, y,
  ];
  poly(c, pts, (X, Y, lx, ly) => {
    const l = lf.get(lx, ly);
    const rx = (lx - x) * f, ry = y - ly;
    const isCrease = Math.abs(rx) < 0.9 || (ry > 3.5 * s && Math.abs(rx - 2.2 * s) < 0.85) || ry < 1.0;
    const v = clamp(ry / (13 * s), 0, 1);
    const backWing = rx < 0 && ry > 3 * s;
    const lit = clamp(face(Math.max(l.k, 0.45), side, backWing ? -0.35 : 0.25, -v) * (isCrease ? 0.62 : backWing ? 0.84 : 1.06), 0.12, 1.05);
    return red ? mt(M.verm, clamp(lit * 1.08, 0.2, 1.05), X, Y, 0.04, 0.94) : mt(M.paper, lit, X, Y, 0.0, 0.78);
  });
}

// ---------------------------------------------------------------------------
// The Request Board (2F Long Gallery): carved oxblood-lacquer & gold ema board
// on stepped cool-limestone drum plinths (ZERO Bayer!) with bronze hooks & scroll slip.
// ---------------------------------------------------------------------------
export const reqBoard = definePainter<FurnP>("hall.reqboard", {
  bounds(p) {
    return [-10, -p.h - 14, p.w + 10, 6];
  },
  paint(c, p) {
    const lf = new LitField(HALL_LIGHT, p.at, 10);
    const side = sideOf(lf, p.w / 2, -p.h / 2);
    const W = p.w, Ht = p.h;
    contact(c, -2, W + 2, 0.6);

    // 1. Sculpted stepped cool-limestone drum plinths (ZERO Bayer!), bronze post shoes & fluted oxblood posts
    const plinthTop = -0.22 * H;
    for (const [idx, fx] of ([0.1 * W, 0.9 * W] as const).entries()) {
      const baseHalf = 0.16 * H;
      rect(c, fx - baseHalf - 1, plinthTop - 5, fx + baseHalf + 1, 0, (X, Y, lx, ly) => {
        const l = lf.get(lx, ly);
        const adx = Math.abs(lx - fx);
        if (ly < plinthTop) {
          const hw = 0.085 * H;
          if (adx > hw) return 0;
          if (adx > hw - 1.0 || ly < plinthTop - 4.2) return P.umber[5]!;
          return mt(M.bronze, cyl(Math.max(l.k, 0.44), (lx - fx) / hw, side, 0.22) * 0.96, X, Y, 0.06, 1);
        }
        const t = (ly - plinthTop) / Math.max(1, -plinthTop);
        const hw = t < 0.34 ? baseHalf * 0.76 : t < 0.62 ? baseHalf * 0.70 : baseHalf;
        if (adx > hw) return 0;
        if (adx > hw - 1.1 || ly > -1.0) return P.umber[5]!;
        if (Math.abs(t - 0.34) < 0.07 || Math.abs(t - 0.62) < 0.06) return P.karst[7]!;
        const topLip = t < 0.12 || (t >= 0.62 && t < 0.72);
        const u = (lx - fx) / Math.max(1, hw);
        const strata = (fbm(lx * 0.28, ly * 0.36, 37 + idx * 7, 2) - 0.5) * 0.12;
        return mt(NOTICE_STONE, face(Math.max(l.k, 0.36), side, u * 0.65, topLip ? -0.9 : 0.1) * 0.88 + strata - (t > 0.84 ? 0.14 : 0), X, Y, 0.18, 0.96);
      });
      lathe(c, fx, -Ht * 0.62, plinthTop - 4, () => 0.07 * H, (X, Y, u, lx, ly) => {
        if (Math.abs(u) > 0.84) return P.umber[5]!;
        return mt(NOTICE_VERM, cyl(Math.max(lf.get(lx, ly).k, 0.38), u, side, 0.14) * 0.84 + grain(lx, ly, 5 + idx, true) * 0.06, X, Y, 0.16, 1);
      });
    }

    // 2. Carved dark-lacquer outer frame with antique-gold inner fillet, 4 corner L-fittings & dark walnut slats
    const by0 = -Ht, by1 = -Ht * 0.36;
    rect(c, 0, by0, W, by1, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const e = Math.min(lx, W - lx, ly - by0, by1 - ly);
      if (e < 1.1) return P.umber[5]!;
      if (e >= 4.4 && e <= 5.6) return mt(M.gold, face(Math.max(l.k, 0.44), side) * 0.88, X, Y, 0.06, 1);
      if (e < 6.0) return mt(M.lacq, face(Math.max(l.k, 0.38), side, lx < 6 ? -0.5 : lx > W - 6 ? 0.5 : 0, ly < by0 + 6 ? -0.6 : 0.4) * 0.64 + grain(lx, ly, 7, false) * 0.06, X, Y, 0.14, 1);
      const k = ((lx - 6) % 13 + 13) % 13;
      if (k < 1.3) return P.umber[5]!;
      const topSh = ly < by0 + 9.5 ? -0.14 : 0;
      return mt(M.wood, face(Math.max(l.k, 0.42), side, k < 3 ? -0.35 : k > 11 ? 0.35 : 0) * 0.68 + topSh + grain(lx, ly, 9) * 0.08, X, Y, 0.22, 1);
    });
    for (const [fx, fy, sx, sy] of [[1, by0 + 1, 1, 1], [W - 1, by0 + 1, -1, 1], [1, by1 - 1, 1, -1], [W - 1, by1 - 1, -1, -1]] as const) {
      fitting(c, lf, side, fx, fy, sx, sy, 6);
    }

    // 3. Sculpted upturned-eave dark-lacquer & antique-bronze crown rail + twin crimson silk tassels
    rect(c, -9, by0 - 11, W + 9, by0, (X, Y, lx, ly) => {
      const cx = W / 2, adx = Math.abs(lx - cx), span = W / 2 + 7;
      const lift = adx > span - 8 ? Math.pow((adx - (span - 8)) / 8, 1.8) * 3.2 : 0;
      const topY = by0 - 8.5 - lift;
      const botY = by0 - lift * 0.45;
      if (ly < topY - 1 || ly > botY || adx > span + 1) return 0;
      if (ly < topY || ly > botY - 1.0 || adx > span) return P.umber[5]!;
      const l = lf.get(lx, ly);
      if (adx > span - 3.8 || ly < topY + 1.5) return mt(M.bronze, face(Math.max(l.k, 0.46), side, Math.sign(lx - cx) * 0.4, -0.7) * 0.96, X, Y, 0.04, 1);
      if (ly > botY - 2.6) return mt(M.gold, face(Math.max(l.k, 0.44), side) * 0.86, X, Y, 0.08, 1);
      return mt(M.lacq, face(Math.max(l.k, 0.38), side, 0, -0.2) * 0.58, X, Y, 0.14, 1);
    });
    for (const tx of [-5, W + 5]) {
      rect(c, tx - 1.5, by0, tx + 1.5, by0 + 12, (_X, _Y, lx, ly) => {
        const dy = ly - by0;
        if (dy < 2.8) return Math.abs(lx - tx) < 1.3 ? P.gold[1]! : 0;
        return Math.abs(lx - tx) < 1.1 ? (dy > 8.5 ? P.red[5]! : P.red[3]!) : 0;
      });
    }

    // 4. Forged antique-bronze rosette hooks (exact coords for hall.reqboardlife!)
    const n = 5;
    for (let i = 0; i < n; i++) {
      const hx = 12 + i * ((W - 24) / (n - 1)), hy = by0 + 16;
      rect(c, hx - 2.5, hy - 2.5, hx + 2.5, hy + 2.5, (X, Y, lx, ly) => {
        const d = Math.hypot(lx - hx, ly - hy);
        if (d > 2.4) return 0;
        return d < 1.1 ? P.umber[5]! : mt(M.bronze, face(Math.max(lf.get(lx, ly).k, 0.45), side, (lx - hx) / 2.4, (ly - hy) / 2.4) * 0.96, X, Y, 0.05, 1);
      });
      rect(c, hx - 1, hy + 1.5, hx + 2.2, hy + 6.5, (X, Y, lx, ly) => {
        if (ly < hy + 4.8 && lx > hx + 1) return 0;
        return mt(M.gold, face(Math.max(lf.get(lx, ly).k, 0.45), side, 0, ly > hy + 4.8 ? 0.4 : -0.4) * 0.88, X, Y, 0.06, 1);
      });
      if (!p.noTags && (i === 0 || i === n - 1)) {
        const tw = 11, th = 15, ty0 = hy + 9;
        rect(c, hx - 0.6, hy + 5, hx + 0.6, ty0 + 1, (X, Y) => tn(M.verm, 0.42, X, Y, 0));
        rect(c, hx - tw / 2, ty0, hx + tw / 2 + 1.5, ty0 + th + 1.5, (X, Y, lx, ly) => {
          const u = (lx - (hx - tw / 2)) / tw, v = (ly - ty0) / th;
          if (u > 1 || v > 1) return P.umber[5]!;
          if (v < 0.22 && Math.abs(u - 0.5) > 0.26 + v * 1.1) return 0;
          const e = Math.min(u, 1 - u, 1 - v);
          if (e < 0.11) return P.umber[5]!;
          const l = lf.get(lx, ly);
          return mt(M.wood, face(Math.max(l.k, 0.45), side, (u - 0.5) * 0.5, 0) * 0.95 + grain(lx, ly, 31 + i) * 0.08, X, Y, 0.12, 0.92);
        });
      }
    }

    // 5. Crisp silk-bordered parchment notice slip on center hook (ZERO Bayer shadow!) with crimson rule & seal chop
    const sx = W / 2, sy0 = by0 + 22, sw = 0.34 * H, sh = 0.62 * H;
    rect(c, sx - sw / 2, sy0, sx + sw / 2 + 2, sy0 + sh + 2, (X, Y, lx, ly) => {
      const u = (lx - sx + sw / 2) / sw, v = (ly - sy0) / sh;
      if (u > 1 || v > 1) return u < 1.07 && v < 1.04 ? P.umber[5]! : 0;
      const l = lf.get(lx, ly);
      const edge = Math.min(u, 1 - u, v, 1 - v);
      if (v < 0.06 || v > 0.94) return P.red[4]!;
      if (edge < 0.04) return P.umber[4]!;
      const curlSh = v > 0.85 ? -0.14 * ((v - 0.85) / 0.15) : 0;
      return mt(M.paper, face(Math.max(l.k, 0.45), side, (u - 0.5) * 0.5, 0) + curlSh, X, Y, 0, 0.82);
    });
    scrawl(c, sx - sw / 2 + 5, sy0 + 7, sx + sw / 2 - 4, sy0 + sh - 10, 41, (X, Y) => tn(M.ink, 0.24, X, Y, 0));
    rect(c, sx - sw / 2 + 4, sy0 + sh - 10, sx - sw / 2 + 9, sy0 + sh - 5, (_X, _Y, lx, ly) => {
      const ix = Math.floor(lx - (sx - sw / 2 + 4)), iy = Math.floor(ly - (sy0 + sh - 10));
      return (ix === 0 || ix === 4 || iy === 0 || iy === 4 || ((ix + iy) & 1) === 0) ? P.red[4]! : P.paper[1]!;
    });
  },
});

// ---------------------------------------------------------------------------
// The docs shelf: tall shelves of books (one prominent row per product), scroll boxes,
// rolled scrolls, two drawers at the foot; and the nook's floor lamp
// ---------------------------------------------------------------------------
export const shelf = definePainter<FurnP>("hall.shelf", {
  bounds(p) {
    return [-10, -p.h - 20, p.w + 10, 6];
  },
  paint(c, p) {
    if (p.artReplaced) {
      contact(c, -2, p.w + 2, 0.75);
      return;
    }
    const lf = new LitField(HALL_LIGHT, p.at, 10);
    const side = sideOf(lf, p.w / 2, -p.h / 2);
    const W = p.w, Ht = p.h;
    contact(c, -4, W + 4, 0.8);
    // the carcass: sides, a crown with a carved crest, a plinth
    woodBox(c, lf, side, 0, -Ht, W, 0, M.wood, 13, 0.35, 1, 4);
    poly(c, [-6, -Ht, W + 6, -Ht, W - 10, -Ht - 12, W / 2 + 10, -Ht - 18, W / 2 - 10, -Ht - 18, 10, -Ht - 12], (X, Y, lx, ly) => mt(M.wood, face(lf.get(lx, ly).k, side, 0, -0.5) * 0.9, X, Y, 0.3, 1));
    rect(c, W / 2 - 6, -Ht - 15, W / 2 + 6, -Ht - 4, (X, Y, lx, ly) => (Math.hypot(lx - W / 2, ly + Ht + 9.5) < 5.5 ? mt(M.gold, face(lf.get(lx, ly).k, side), X, Y, 0.1, 1) : 0));
    const inner0 = 7, inner1 = W - 7;
    const shelves = 4;
    const drawerTop = -0.62 * H;
    const sh = (Ht - 10 + drawerTop) / shelves;
    const spines: Ramp[] = [M.verm, P.blue, P.moss, M.paper, M.lacq, P.jade];
    for (let s = 0; s < shelves; s++) {
      const y0 = -Ht + 8 + s * sh, y1 = y0 + sh;
      // the back of the shelf in shadow
      rect(c, inner0, y0, inner1, y1 - 4, (X, Y, lx, ly) => mt(M.lacq, face(lf.get(lx, ly).k, side) * 0.25, X, Y, 0.3, 1));
      // the shelf board's lit front edge
      rect(c, inner0 - 2, y1 - 4, inner1 + 2, y1, (X, Y, lx, ly) => mt(M.wood, face(lf.get(lx, ly).k, side, 0, ly < y1 - 3 ? -1 : 0.4), X, Y, 0.15, 1));
      // what stands on it
      let x = inner0 + 2;
      let k = 0;
      while (x < inner1 - 4) {
        const r = hash(s, k, 31);
        if (s === 2 && k > 2 && k < 7) {
          // rolled scrolls lying stacked
          const rr = 3.4;
          for (let j = 0; j < 3; j++) {
            const cy = y1 - 4 - rr - j * rr * 1.8, cx2 = x + rr + (j % 2) * rr;
            rect(c, cx2 - rr - 6, cy - rr, cx2 + rr, cy + rr, (X, Y, lx, ly) => {
              const d = Math.hypot(lx - cx2, ly - cy) / rr;
              if (lx < cx2 && Math.abs(ly - cy) < rr * 0.95) return mt(M.paper, face(lf.get(lx, ly).k, side, 0, (ly - cy) / rr) * 0.75, X, Y, 0.1, 1);
              if (d > 1) return 0;
              return d < 0.4 ? mt(M.wood, 0.3, X, Y, 0.3, 1) : mt(M.paper, face(lf.get(lx, ly).k, side, (lx - cx2) / rr, (ly - cy) / rr) * 0.9, X, Y, 0.1, 1);
            });
          }
          x += rr * 4;
          k = 7;
          continue;
        }
        if (r < 0.12) {
          // a lacquer document box, gold clasp
          const bw = 18, bh = sh * 0.38;
          woodBox(c, lf, side, x, y1 - 4 - bh, x + bw, y1 - 4, M.lacq, 3 + k, 0.1, 1, 2);
          rect(c, x + bw / 2 - 2, y1 - 4 - bh * 0.6, x + bw / 2 + 2, y1 - 4 - bh * 0.4, (X, Y) => tn(M.gold, 0.25, X, Y, 0));
          x += bw + 2;
        } else {
          // a book: a cloth spine, gold bands, a title slip; leaning a little sometimes
          const bw = 5 + Math.floor(hash(k, s, 33) * 5);
          const bh = sh * (0.62 + 0.3 * hash(k, s, 35));
          const ramp = spines[Math.floor(hash(s * 7, k, 37) * spines.length)]!;
          rect(c, x, y1 - 4 - bh, x + bw - 1, y1 - 4, (X, Y, lx, ly) => {
            const u = (lx - x) / (bw - 1), v = (ly - (y1 - 4 - bh)) / bh;
            const l = lf.get(lx, ly);
            if (v < 0.07 || v > 0.93 || Math.abs(v - 0.2) < 0.03) return mt(M.gold, face(l.k, side, (u - 0.5), 0) * 0.85, X, Y, 0.2, 1);
            if (Math.abs(u - 0.5) < 0.3 && v > 0.3 && v < 0.5) return mt(M.paper, face(l.k, side) * 0.7, X, Y, 0.1, 1);
            return mt(ramp, cyl(l.k, (u - 0.5) * 1.6, side) * 0.85, X, Y, 0.2, 1);
          });
          x += bw;
        }
        k++;
      }
    }
    // two drawers with brass pulls at the foot
    for (let i = 0; i < 2; i++) {
      const a = inner0 + i * (inner1 - inner0) / 2 + 1, b = a + (inner1 - inner0) / 2 - 2;
      woodBox(c, lf, side, a, drawerTop + 2, b, -6, M.wood, 51 + i, 0.25, 1, 2);
      rect(c, (a + b) / 2 - 4, (drawerTop - 4) / 2 - 1, (a + b) / 2 + 4, (drawerTop - 4) / 2 + 2, (X, Y, lx, ly) => mt(M.gold, face(lf.get(lx, ly).k, side, 0, -0.5), X, Y, 0.05, 1));
    }
    for (const [fx, fy, sx, sy] of [[0, -Ht, 1, 1], [W, -Ht, -1, 1], [0, 0, 1, -1], [W, 0, -1, -1]] as const) fitting(c, lf, side, fx, fy, sx, sy, 7);
  },
});

/** The nook's standing floor lantern: sculpted cool-limestone & bronze lotus base, fluted rosewood shaft, pagoda cap & tassels. */
export const lamp = definePainter<FurnP>("hall.lamp", {
  bounds(p) {
    return [-p.w * 1.8, -p.h - 12, p.w * 1.8, 6];
  },
  paint(c, p) {
    const lf = new LitField(HALL_LIGHT, p.at, 8);
    const W = p.w, Ht = p.h;
    const side = sideOf(lf, 0, -Ht / 2);
    contact(c, -W * 0.55, W * 0.55, 0.6);
    const baseHalf = W * 0.48 + 1;
    rect(c, -baseHalf - 1, -11, baseHalf + 1, 0, (X, Y, lx, ly) => {
      const adx = Math.abs(lx);
      const l = lf.get(lx, ly);
      if (ly < -7.5) {
        const hw = 4.2;
        if (adx > hw) return 0;
        if (adx > hw - 0.9 || ly < -10.5) return P.umber[5]!;
        return mt(M.bronze, cyl(Math.max(l.k, 0.46), lx / hw, side, 0.25) * 0.96, X, Y, 0.05, 1);
      }
      const hw = ly < -4.2 ? baseHalf * 0.74 : baseHalf;
      if (adx > hw) return 0;
      if (adx > hw - 1.0 || ly > -1.0) return P.umber[5]!;
      if (ly < -4.2) return mt(M.lacq, face(Math.max(l.k, 0.42), side, lx / hw * 0.6, -0.5) * 0.68, X, Y, 0.12, 1);
      return mt(NOTICE_STONE, face(Math.max(l.k, 0.38), side, lx / hw * 0.6, ly < -2.8 ? -0.8 : 0.1) * 0.88, X, Y, 0.18, 0.96);
    });
    const s0 = -Ht, s1 = -Ht + W * 1.5;
    lathe(c, 0, s1, -10, () => 2.8, (X, Y, u, _lx, ly) => {
      if (Math.abs(u) > 0.82) return P.umber[5]!;
      const k = cyl(Math.max(lf.get(0, ly).k, 0.4), u, side, 0.22);
      const band = Math.abs(ly - (s1 + 5)) < 2.2 || Math.abs(ly - (s1 + (0 - s1) * 0.5)) < 2.0;
      if (band) return mt(M.bronze, k * 0.96, X, Y, 0.06, 1);
      return mt(M.lacq, k * 0.84, X, Y, 0.08, 1);
    });
    for (const dir of [-1, 1] as const) {
      poly(c, [dir * 2.5, s1, dir * (W * 0.44), s1, dir * (W * 0.28), s1 + 5, dir * 2.5, s1 + 10], (X, Y, lx, ly) => {
        const edge = Math.abs(lx * dir + (ly - s1) - W * 0.44) < 1.5;
        return edge ? P.gold[2]! : mt(M.lacq, face(Math.max(lf.get(lx, ly).k, 0.4), side) * 0.56, X, Y, 0.14, 1);
      });
    }
    rect(c, -W / 2, s0, W / 2, s1, (X, Y, lx, ly) => {
      const u = lx / W + 0.5, v = (ly - s0) / (s1 - s0);
      if (u < 0.04 || u > 0.96 || v < 0.04 || v > 0.96) return P.umber[5]!;
      if (u < 0.1 || u > 0.9 || v < 0.08 || v > 0.92) {
        const corner = (u < 0.16 || u > 0.84) && (v < 0.14 || v > 0.86);
        return corner ? P.gold[2]! : mt(M.lacq, 0.48, X, Y, 0.1, 1);
      }
      const lat = Math.abs(u - 0.5) < 0.05 || Math.abs(v - 0.5) < 0.04 || (Math.abs(Math.abs(u - 0.5) - 0.22) < 0.04 && Math.abs(v - 0.5) < 0.22);
      if (lat) return tn(M.wood, 0.52, X, Y, 0);
      return tn(SCREEN, clamp(0.05 + Math.hypot(u - 0.5, v - 0.55) * 0.9, 0, 1), X, Y, 0.45);
    });
    rect(c, -W / 2 - 4, s0 - 9, W / 2 + 4, s0, (X, Y, lx, ly) => {
      const adx = Math.abs(lx), half = W / 2 + 3.5;
      const dy = s0 - ly;
      if (dy > 5.5) {
        const d = Math.hypot(lx / 2.6, (dy - 7.0) / 2.0);
        if (d > 1) return 0;
        return d > 0.72 ? P.umber[5]! : P.gold[1]!;
      }
      const capW = half * (1 - 0.36 * (dy / 5.5)) + (dy < 1.8 ? (1.8 - dy) * 0.8 : 0);
      if (adx > capW) return 0;
      if (adx > capW - 1.1 || dy > 4.6) return P.umber[5]!;
      if (adx > capW - 2.6 || dy < 1.3) return mt(M.bronze, 0.88, X, Y, 0.06, 1);
      return mt(M.lacq, 0.55 - dy * 0.04, X, Y, 0.1, 1);
    });
    for (const tx of [-W / 2 - 1.5, W / 2 + 1.5]) {
      rect(c, tx - 1, s0, tx + 1, s0 + 7, (_X, _Y, _lx, ly) => (ly < s0 + 2 ? P.gold[1]! : P.red[3]!));
    }
  },
});

// ---------------------------------------------------------------------------
// Frames for the art: lacquer and gold mouldings round the picture (a sprite in the middle),
// hung on a cord from a nail (on a wall) or from a display stand's rail (upstairs)
// ---------------------------------------------------------------------------
export interface FrameP {
  /** The picture's size (px): the frame's inner opening. Anchor: the picture's bottom centre. */
  w: number;
  h: number;
  /** "wall": a nail and a cord; "stand": a display stand on the floor `floor` px below. */
  mount: "wall" | "stand";
  floor?: number;
  at?: At;
}

export const frame = definePainter<FrameP>("hall.frame", {
  bounds(p) {
    const m = 12;
    // (hall loop round 1) a wall-hung frame's lamp pool reaches 0.7 H round it
    const wall = p.mount === "stand" ? 0 : 0.75 * H;
    const below = p.mount === "stand" ? (p.floor ?? 0) + 6 : m + 0.65 * H;
    return [-p.w / 2 - m - Math.max(14, wall), -p.h - m - Math.max(0.55 * H, 0.65 * H), p.w / 2 + m + Math.max(14, wall), below];
  },
  paint(c, p) {
    const lf = new LitField(HALL_LIGHT, p.at, 8);
    const side = sideOf(lf, 0, -p.h / 2);
    const m = 10;
    const x0 = -p.w / 2 - m, x1 = p.w / 2 + m, y0 = -p.h - m, y1 = m;
    if (p.mount === "stand") {
      // the display stand: two lacquer posts on feet, a top rail with gold knobs, a low brace
      const fl = p.floor ?? 0;
      const sx0 = x0 - 9, sx1 = x1 + 9;
      contact(c, sx0 - 10, sx1 + 10, 0.55);
      for (const fx of [sx0, sx1]) {
        lathe(c, fx, y0 - 0.32 * H, fl - 5, () => 3.4, (X, Y, u, _lx, ly) => mt(M.lacq, cyl(lf.get(fx, ly).k, u, side, 0.18), X, Y, 0.0, 1));
        woodBox(c, lf, side, fx - 0.2 * H, fl - 6, fx + 0.2 * H, fl, M.lacq, 3, 0.05, 1, 2);
        rect(c, fx - 3, fl - 8, fx + 3, fl - 5, (X, Y) => tn(M.gold, 0.3, X, Y, 0));
      }
      woodBox(c, lf, side, sx0 - 5, y0 - 0.32 * H - 5, sx1 + 5, y0 - 0.32 * H + 2, M.lacq, 5, 0.05, 1, 2);
      for (const kx of [sx0 - 7, sx1 + 7]) lathe(c, kx, y0 - 0.32 * H - 8, y0 - 0.32 * H + 4, () => 3.5, (X, Y, u, _lx, ly) => mt(M.gold, cyl(lf.get(kx, ly).k, u, side), X, Y, 0.05, 1));
      woodBox(c, lf, side, sx0, fl - 0.42 * H, sx1, fl - 0.42 * H + 4, M.lacq, 7, 0.05, 1, 1);
      // two cords from the rail to the frame's top corners (a little splay)
      cord(c, sx0 + 6, y0 - 0.32 * H + 2, x0 + 8, y0 + 2, 0, P.red[4]!);
      cord(c, sx1 - 6, y0 - 0.32 * H + 2, x1 - 8, y0 + 2, 0, P.red[4]!);
      // tassels hanging off the frame's bottom corners
      for (const tx of [x0 + 3, x1 - 3]) rect(c, tx - 1, y1, tx + 1, y1 + 14, (X, Y, _lx, ly) => (ly > y1 + 8 ? tn(M.verm, 0.45, X, Y, 0) : tn(M.verm, 0.3, X, Y, 0)));
    } else {
      // (round 5: killed olive/khaki stains under frames & red bleed beside frames) the brass picture lamp
      // casts a tight, warm amber pool purely from the hood down the upper wall around the frame (stopping cleanly
      // above the frame's bottom edge so lower dado wood is never tinted olive), with a crisp drop shadow underneath
      // Round 75 (W-HUNT-75-02): Sleek warm-umber 2px drop shadow (replaces cold navy `lut("night", 2)` block on 2F GALLERY_SCREENS)
      const amb1 = amberLut(1);
      const hy0 = y0 - 0.2 * H + 4, hw0 = Math.min(0.32 * H, p.w * 0.22);
      const reach = Math.max(12, y1 - hy0 - 6);
      tint(c, x0 - 0.34 * H, hy0, x1 + 0.34 * H, y1 - 4, (_X, _Y, lx, ly) => {
        const down = (ly - hy0) / reach;
        if (down < 0 || down > 1) return null;
        const half = hw0 + (ly - hy0) * 0.42;
        const u = Math.abs(lx) / half;
        if (u >= 1) return null;
        const q = (1 - u * u) * (1 - down) ** 1.45;
        return q > 0.22 ? amb1 : null;
      });
      rect(c, x0 + 2, y0 + 2, x1 + 2.5, y1 + 2.8, (_X, _Y, lx, ly) => (lx > x1 || ly > y1 ? P.umber[5]! : 0));
      // a nail and a cord
      cord(c, x0 + 10, y0 + 2, 0, y0 - 0.28 * H, 0, P.red[4]!);
      cord(c, x1 - 10, y0 + 2, 0, y0 - 0.28 * H, 0, P.red[4]!);
      rect(c, -2, y0 - 0.28 * H - 3, 2, y0 - 0.28 * H + 1, (X, Y) => tn(M.gold, 0.3, X, Y, 0));
    }
    // the moulding: dark lacquer, a gold bead inside and out; (hall loop round 1) with depth: the
    // picture lamp above lights its top member and the inner lip of its bottom member, the top
    // member's inner lip stays dark (its shadow falls across the picture's top rows, made with it)
    rect(c, x0, y0, x1, y1, (X, Y, lx, ly) => {
      if (lx > -p.w / 2 && lx < p.w / 2 && ly > -p.h && ly < 0) return 0;
      const l = lf.get(lx, ly);
      const e = Math.min(lx - x0, x1 - lx, ly - y0, y1 - ly);
      const nx = lx - x0 < m ? -0.7 : x1 - lx < m ? 0.7 : 0;
      const ny = ly - y0 < m ? -0.7 : y1 - ly < m ? 0.7 : 0;
      const lamp = ly - y0 < m ? 0.16 : ly > -p.h && y1 - ly < m ? 0.06 : 0;
      if (e < 1.5) return mt(M.lacq, face(l.k, side, nx, ny) * 0.5 + lamp * 0.5, X, Y, 0.1, 1);
      if (e > m - 2.5) {
        // the inner bead: dark under the top member, lit along the bottom lip
        const lip = ly > -2.5 ? 0.32 : ly < -p.h + 2.5 ? -0.3 : 0;
        return mt(M.gold, face(l.k, side, nx, ny) * 0.9 + lip, X, Y, 0.05, 1);
      }
      if (e < 3.5) return mt(M.gold, face(l.k, side, nx, ny) * 1.0 + lamp, X, Y, 0.05, 1);
      return mt(M.lacq, face(l.k, side, nx * 0.6, ny * 0.6) * 0.75 + lamp, X, Y, 0.0, 1);
    });
    // the picture lamp: a small brass hood on a curved arm over the frame's top, its mouth glowing
    const hw = Math.min(0.32 * H, p.w * 0.22), hy = y0 - 0.2 * H;
    rect(c, -1, hy, 1, y0, (X, Y) => tn(M.bronze, 0.55, X, Y, 0));
    rect(c, -1, hy - 2, 5, hy, (X, Y) => tn(M.bronze, 0.45, X, Y, 0));
    rect(c, -hw, hy - 1, hw, hy + 4, (X, Y, lx, ly) => {
      const u = lx / hw;
      if (Math.abs(u) > 1 - (hy + 4 - ly) * 0.04) return 0;
      if (ly > hy + 2.6) return tn(P.ember, 0.0, X, Y, 0);
      return mt(M.bronze, face(lf.get(lx, ly).k, side, u * 0.6, -0.8) * (ly < hy + 0.6 ? 1.1 : 0.8), X, Y, 0.0, 1);
    });
  },
});

// ---------------------------------------------------------------------------
// The Teahouse, upstairs: a shopfront shuttered for now (it opens with the forums), its
// noren rolled up and tied, a blank signboard, two unlit lanterns, a small tiled eave
// ---------------------------------------------------------------------------
export const teahouse = definePainter<FurnP>("hall.teahouse", {
  bounds(p) {
    return [-0.5 * H, -p.h - 0.9 * H, p.w + 0.5 * H, 6];
  },
  paint(c, p) {
    if (p.artReplaced) {
      contact(c, -0.15 * H, p.w + 0.15 * H, 0.6);
      return;
    }
    const lf = new LitField(HALL_LIGHT, p.at, 10);
    const side = sideOf(lf, p.w / 2, -p.h / 2);
    const W = p.w, Ht = p.h;
    contact(c, -0.2 * H, W + 0.2 * H, 0.6);
    // the posts and the lintel of the shopfront
    for (const fx of [-0.12 * H, W - 0.04 * H]) woodBox(c, lf, side, fx, -Ht, fx + 0.16 * H, 0, M.wood, 3, 0.3, 1, 2);
    woodBox(c, lf, side, -0.25 * H, -Ht - 0.22 * H, W + 0.25 * H, -Ht, M.wood, 5, 0.25, 1, 3);
    // the shutters: carved framed wood storm shutters latched with a riveted iron bar & bronze center hasp
    rect(c, 0.04 * H, -Ht, W - 0.04 * H, 0, (X, Y, lx, ly) => {
      const l = lf.get(lx, ly);
      const pw = 0.24 * H;
      const k = (((lx - 0.04 * H) % pw) + pw) % pw;
      const seam = k < 1.4;
      const v = (ly + Ht) / Ht;
      // forged iron cross-bar with brass end rivets & central padlock hasp
      if (Math.abs(v - 0.52) < 0.032) {
        if (Math.abs(lx - W * 0.5) < 4.5) return mt(M.bronze, face(l.k, side, (lx - W * 0.5) / 5, -0.4) * 0.92, X, Y, 0.12, 1);
        const rivet = Math.abs(k - pw * 0.5) < 1.2 && Math.abs(v - 0.52) < 0.012;
        if (rivet) return mt(M.bronze, 0.82, X, Y, 0.10, 1);
        return mt(M.lacq, face(l.k, side, 0, v < 0.51 ? -0.6 : 0.6) * 0.55, X, Y, 0.2, 1);
      }
      // recessed shutter mullion bevels above & below the cross-bar
      const panelEdge = (v > 0.24 && v < 0.46 || v > 0.58 && v < 0.86) && (Math.abs(k - 4) < 1.0 || Math.abs(k - (pw - 4)) < 1.0);
      const rail = Math.abs(v - 0.24) < 0.012 || Math.abs(v - 0.46) < 0.012 || Math.abs(v - 0.58) < 0.012 || Math.abs(v - 0.86) < 0.012;
      const norenSh = v < 0.23 ? -0.14 : 0;
      const recess = panelEdge || rail ? -0.12 : 0;
      return mt(M.wood, face(l.k, side, k < 3 ? -0.4 : 0) * (seam ? 0.42 : 0.80) + grain(lx, ly, 7) * 0.11 + recess + norenSh - (v > 0.9 ? 0.1 : 0), X, Y, 0.28, 1);
    });
    // the notice pasted on the shutters (closed for now), torn at a corner with subtle shadow edge
    const nx0 = W * 0.36, nx1 = W * 0.64, ny0 = -Ht * 0.85, ny1 = -Ht * 0.59;
    rect(c, nx0, ny0, nx1 + 2, ny1 + 2, (X, Y, lx, ly) => {
      const u = (lx - nx0) / (nx1 - nx0), v = (ly - ny0) / (ny1 - ny0);
      if (u > 0.85 && v > 0.8 && u + v > 1.7) return 0;
      if (u > 1 || v > 1) return P.umber[5]!;
      return mt(M.paper, face(lf.get(lx, ly).k, side, (u - 0.5) * 0.4, 0) * (v < 0.06 || u < 0.04 ? 0.88 : 1.0), X, Y, 0, 0.82);
    });
    {
      const [gw, gh] = hanziSize(2);
      const gx = Math.round(nx1 - gw - 4), gy = Math.round(ny0 + ((ny1 - ny0) - gh) / 2);
      hanzi(c, gx, gy, "休", 2, (X, Y) => tn(M.ink, 0.14, X, Y, 0));
      scrawl(c, nx0 + 3, ny0 + 5, gx - 3, ny1 - 6, 23, (X, Y) => tn(M.ink, 0.35, X, Y, 0));
    }
    // rolled deep-indigo linen noren tucked under the lintel with turned cedar end-caps & braided burgundy-gold tie cords
    // (replaces the bright flat baby-blue cylinder & neon-red stripes!)
    const NOREN_ROLL: Ramp = [P.blue[3]!, P.dusk[1]!, P.dusk[2]!, P.dusk[3]!, P.dusk[4]!, P.dusk[5]!, P.ink[1]!];
    rect(c, -2, -Ht + 2, W + 2, -Ht + 0.19 * H, (X, Y, lx, ly) => {
      const hR = 0.19 * H - 2;
      const v = (ly + Ht - 2) / hR;
      // turned dark timber roller rod end-caps peeking past the rolled cloth
      if (lx < 1 || lx > W - 1) {
        if (v < 0.25 || v > 0.75) return 0;
        return mt(M.wood, face(lf.get(lx, ly).k, side, lx < 1 ? -0.6 : 0.6, (v - 0.5) * 1.5) * 0.82, X, Y, 0.2, 1);
      }
      // soft cloth roll folds & rounded underside shadow
      const pleat = Math.sin(lx * 0.45 + v * 1.4) * 0.08 + (Math.round(lx) % 3 === 0 ? -0.03 : 0);
      const wrapCrease = Math.abs(v - 0.62) < 0.06 ? -0.14 : 0;
      const cylLit = face(lf.get(lx, ly).k, side, 0, (v - 0.35) * 1.8) * 0.78 + pleat + wrapCrease;
      if (v > 0.90) return P.ink[1]!;
      return mt(NOREN_ROLL, clamp(cylLit, 0.12, 0.94), X, Y, 0.08, 1, 0.12);
    });
    for (const tx of [W * 0.2, W * 0.8]) {
      // deep oxblood tie straps with antique-gold knot & compact hanging cord ends
      rect(c, tx - 1.8, -Ht + 1, tx + 1.8, -Ht + 0.25 * H, (X, Y, lx, ly) => {
        const dy = ly - (-Ht + 0.19 * H);
        if (dy > 0 && Math.abs(lx - tx) > 1.0) return 0;
        if (Math.abs(dy + 1.5) < 1.5) return mt(M.gold, 0.86, X, Y, 0.05, 1);
        return mt(M.verm, lx < tx ? 0.62 : 0.38, X, Y, 0.18, 1);
      });
    }
    // the signboard over it (blank lacquer with a gold rim: no name until it opens)
    woodBox(c, lf, side, W * 0.18, -Ht - 0.62 * H, W * 0.82, -Ht - 0.26 * H, M.lacq, 9, 0.05, 1, 3);
    rect(c, W * 0.18 + 3, -Ht - 0.62 * H + 3, W * 0.82 - 3, -Ht - 0.26 * H - 3, (X, Y, lx, ly) => {
      const e = Math.min(lx - W * 0.18 - 3, W * 0.82 - 3 - lx, ly + Ht + 0.62 * H - 3, -Ht - 0.26 * H - 3 - ly);
      return e < 1.5 ? mt(M.gold, face(lf.get(lx, ly).k, side) * 0.85, X, Y, 0.15, 1) : 0;
    });
    // a short tiled eave
    tileRoof(c, lf, side, -0.4 * H, W + 0.4 * H, -Ht - 0.22 * H, 0.42 * H, 91);
    // two unlit ribbed paper lanterns with dark lacquer caps & short crimson silk tassels
    for (const lxp of [-0.18 * H, W + 0.18 * H]) {
      const lyTop = -Ht + 0.05 * H, lyBot = -Ht + 0.38 * H;
      cord(c, lxp, -Ht - 0.2 * H, lxp, lyTop, 0, P.umber[4]!);
      lathe(c, lxp, lyTop, lyBot, (ly) => {
        const t = (ly - lyTop) / (lyBot - lyTop);
        if (t < 0.14 || t > 0.86) return 4.5;
        return 0.115 * H * Math.sin(((t - 0.10) / 0.80) * Math.PI) + 2.2;
      }, (X, Y, u, _lx, ly) => {
        const t = (ly - lyTop) / (lyBot - lyTop);
        if (t < 0.14 || t > 0.86) return mt(M.lacq, cyl(lf.get(lxp, ly).k, u, side) * 0.65, X, Y, 0.1, 1);
        const rib = Math.abs((((t * 6) % 1) + 1) % 1 - 0.5) < 0.08 ? -0.14 : 0;
        return mt(M.verm, cyl(lf.get(lxp, ly).k, u, side) * 0.52 + rib, X, Y, 0.25, 1);
      });
      rect(c, lxp - 0.8, lyBot, lxp + 0.8, lyBot + 9, (X, Y, _lx, ly) => (ly < lyBot + 2 ? mt(M.gold, 0.72, X, Y, 0.1, 1) : mt(M.verm, 0.45, X, Y, 0.25, 1)));
    }
  },
});

export { fbm };
