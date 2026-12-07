// The hall's people, rendered as crisp 1:1 native pixel-art sprites at Zhusha's exact scale
// (BODY_H ~ 84.5 px, Appendix F's looks):
// - Hanko behind her register desk (waist-up anchored flush at y = 0 on the counter top: cream &
//   oxblood haori with tasuki sleeves, round spectacles, dark hair bun with jade pin, giant crimson
//   personal seal on a gold lanyard, stamping arm animated across frames 0..3)
// - Archivist Seo in the reading nook (tall slender scholar ~92 px tall anchored at his feet: wide
//   black horsehair gat, cool slate-indigo scholar's robe & cream cross-collar, round spectacles,
//   leather-bound tome tucked under one arm & open ledger in hand across frames 0..2)
// - The hall cat asleep on the nook floor (preserved intact).

import { definePainter, type PaintCtx } from "../painter.ts";
import { P } from "../palette.ts";
import { clamp, tone } from "../raster.ts";

function pxFill(c: PaintCtx, x0: number, y0: number, x1: number, y1: number, col: (lx: number, ly: number, x: number, y: number) => number): void {
  const X0 = Math.floor(c.X(x0)), X1 = Math.ceil(c.X(x1)), Y0 = Math.floor(c.Y(y0)), Y1 = Math.ceil(c.Y(y1));
  for (let y = Math.max(Y0, c.buf.oy); y < Math.min(Y1, c.buf.y1); y++) {
    for (let x = Math.max(X0, c.buf.ox); x < Math.min(X1, c.buf.x1); x++) {
      const k = col(c.lx(x + 0.5), c.ly(y + 0.5), x, y);
      if (k) c.buf.set(x, y, k);
    }
  }
}

export interface FolkP {
  frame?: number;
}

/**
 * Hanko behind the register counter (anchor: y = 0 flush on the desk top, waist-up ~52 px tall
 * so her head aligns naturally with Zhusha & standing hall patrons).
 * Painterly Hall-candlelit 1:1 craft matching hall.extra patrons & Zhusha (warm selective
 * material-tinted contours, soft lantern rim highlights, draped kimono folds, heirloom bronze-rimmed
 * hanko seal medallion on braided cord, jade hairpin & delicate gold spectacles).
 * Frames: 0 idle, 1 blink, 2 stamp raised, 3 stamp pressed down on ledger.
 */
export const hanko = definePainter<FolkP>("hanko", {
  bounds() {
    return [-24, -60, 26, 2];
  },
  paint(c, p) {
    const f = p.frame ?? 0;
    const bob = f === 1 ? 0.8 : f === 3 ? 1.2 : 0;
    const ink = P.ink[0]!;
    const clothSh = P.umber[3]!;
    const hairSh = P.lacquer[4]!;
    const set = (lx: number, ly: number, v: number): void => {
      const X = Math.round(c.X(lx)), Y = Math.round(c.Y(ly));
      if (X >= c.buf.ox && X < c.buf.x1 && Y >= c.buf.oy && Y < c.buf.y1) c.buf.set(X, Y, v);
    };

    // 1. Sculpted back hair mass catching soft candlelit rim on left edge
    pxFill(c, -13, -46 + bob, 13, -24 + bob, (lx, ly, x, y) => {
      const d = Math.hypot(lx / 10.4, (ly - (-35 + bob)) / 10.4);
      if (d > 1) return 0;
      if (d > 0.86) return lx < -2 ? P.umber[3]! : hairSh;
      return tone(P.lacquer, clamp(0.64 + lx / 28, 0.40, 0.92), x, y, 0.16);
    });

    // 2. Warm candlelit cream clerk haori with draped kimono sleeve folds, oxblood cross-collar & crimson tasuki tie
    pxFill(c, -17, -28 + bob, 17, 1, (lx, ly, x, y) => {
      const t = clamp((ly - (-28 + bob)) / (28 - bob), 0, 1); // 0 shoulders .. 1 desk edge
      if (ly > 0) return 0;
      const hw = t < 0.24 ? 7.6 + (t / 0.24) * 6.8 : 14.4 + Math.sin(t * Math.PI * 0.72) * 1.4;
      const adx = Math.abs(lx);
      if (adx > hw) return 0;
      // warm lantern rim on left shoulder/sleeve (matching hall.extra!) and warm sepia shadow ONLY on right/shaded edges
      if (lx < -hw + 1.15) return P.paper[0]!;
      if (lx > hw - 1.15) return clothSh;
      if (ly < -26.8 + bob) return lx < 0 ? P.paper[1]! : P.paper[3]!;
      // dark oxblood inner collar & warm ivory under-collar V at chest
      const vDepth = ly - (-27 + bob);
      const vHalf = Math.max(1.4, 5.8 - vDepth * 0.46);
      if (vDepth >= 0 && vDepth < 11.5 && adx < vHalf + 1.4) {
        if (adx < vHalf - 1.1) return P.paper[0]!; // crisp ivory inner collar peek
        if (adx > vHalf + 0.2) return P.red[5]!;
        return tone(P.red, clamp(0.42 + lx / 16, 0.26, 0.88), x, y, 0.16);
      }
      // woven crimson tasuki sleeve-tie cord crossing diagonally + shoulder tuck highlight
      const tasD = Math.abs(lx * 0.64 - (ly + 16.5 - bob) * 0.54);
      if (tasD < 1.35) return tasD > 0.9 ? P.red[5]! : tone(P.red, clamp(0.38 + lx / 24, 0.24, 0.80), x, y, 0.16);
      // braided antique-gold lanyard cords suspending her heirloom hanko seal
      if (vDepth > 6.5 && vDepth < 15.5 && Math.abs(adx - 3.0) < 0.8) return lx < 0 ? P.gold[1]! : P.bronze[2]!;
      // soft sculpted cloth folds & warm counter-lamp shading (left candlelit -> right warm linen shadow)
      const sleeveFold = Math.exp(-Math.pow((adx - hw * 0.65) / 1.5, 2)) * (t > 0.25 ? 0.24 : 0);
      const waistFold = Math.exp(-Math.pow((lx + 2.5) / 2.2, 2)) * (t > 0.60 ? 0.14 : 0);
      const shade = clamp(0.22 + (lx / hw) * 0.28 + t * 0.20 + sleeveFold + waistFold, 0.06, 0.84);
      return tone(P.paper, shade, x, y, 0.14);
    });

    // 3. Heirloom carved bronze-and-cinnabar personal hanko seal medallion (warm bronze bevel, NO black box!)
    pxFill(c, -5.0, -14.5 + bob, 5.0, -4.5 + bob, (lx, ly, x, y) => {
      const u = (lx + 5.0) / 10, v = (ly - (-14.5 + bob)) / 10;
      // soft rounded square seal corners
      if ((u < 0.10 || u > 0.90) && (v < 0.10 || v > 0.90)) return 0;
      if (u > 0.88 || v > 0.88) return P.umber[4]!;
      if (u < 0.20 || u > 0.80 || v < 0.20 || v > 0.80) {
        return tone(P.bronze, clamp(0.18 + u * 0.34 + v * 0.28, 0.08, 0.84), x, y, 0.14);
      }
      // carved cinnabar lacquer seal stamp face with tiny gilt kanji glyph lines
      if ((Math.abs(u - 0.5) < 0.08 && v > 0.30 && v < 0.72) || (Math.abs(v - 0.48) < 0.08 && u > 0.30 && u < 0.70)) return P.gold[1]!;
      return tone(P.red, clamp(0.42 + u * 0.22 + v * 0.20, 0.30, 0.88), x, y, 0.14);
    });

    // 4. Draped stamping sleeve & carved wooden hanko stamp (0-1 poised, 2 raised, 3 stamping ledger!)
    const handX = f === 2 ? 15.5 : f === 3 ? 16.5 : 14.5;
    const handY = (f === 2 ? -28 : f === 3 ? -7 : -14) + bob;
    pxFill(c, 8.5, Math.min(-24 + bob, handY - 3), handX + 4, Math.max(-5, handY + 5), (lx, ly, x, y) => {
      const dx = handX - 11.2, dy = handY - (-22 + bob);
      const len2 = Math.max(1, dx * dx + dy * dy);
      const proj = clamp(((lx - 11.2) * dx + (ly - (-22 + bob)) * dy) / len2, 0, 1);
      const px = 11.2 + dx * proj, py = -22 + bob + dy * proj;
      const dist = Math.hypot(lx - px, (ly - py) / (ly > py ? 1.25 : 0.95));
      if (dist > 3.5) return 0;
      if (dist > 2.6 && (ly > py || lx > px)) return clothSh;
      return tone(P.paper, clamp(0.20 + (lx - px) * 0.12 + (ly - py) * 0.08 + proj * 0.16, 0.08, 0.82), x, y, 0.14);
    });
    // wooden hanko stamp held in her warm fingers (glistening red cinnabar ink foot!)
    pxFill(c, handX - 2.3, handY - 5.8, handX + 2.3, handY + 2.8, (lx, ly) => {
      const ax = lx - handX;
      if (Math.abs(ax) > 2.0 || ly < handY - 5.2 || ly > handY + 2.2) return 0;
      if (ax > 1.2 || ly > handY + 1.4) return P.umber[4]!;
      if (ly > handY + 0.2) return ax < 0 ? P.red[2]! : P.red[4]!;
      if (Math.abs(ly - (handY - 1.2)) < 0.8) return P.skin[1]!; // fingertips gripping the stamp
      return ax < -0.5 ? P.timber[1]! : ax < 0.4 ? P.timber[2]! : P.timber[4]!;
    });

    // 5. Warm-shaded neck, expressive face, rounded topknot bun with crimson tie & carved jade hairpin, delicate gold spectacles
    pxFill(c, -3.2, -31 + bob, 3.2, -25 + bob, (lx) => (lx > 2.2 ? P.skin[3]! : lx < 0 ? P.skin[1]! : P.skin[2]!));
    // rounded high hair bun & crimson cord tie
    pxFill(c, -2, -55.5 + bob, 11, -44 + bob, (lx, ly, x, y) => {
      const d = Math.hypot((lx - 4) / 5.2, (ly - (-49.6 + bob)) / 4.8);
      if (d > 1) return 0;
      if (ly > -46.2 + bob && Math.abs(lx - 4) < 3.6) return P.red[3]!; // crimson silk bun tie
      if (d > 0.82 && lx > 4) return hairSh;
      const hi = Math.hypot(lx - 2.2, ly - (-51.8 + bob)) < 1.8 ? -0.18 : 0;
      return tone(P.lacquer, clamp(0.58 + (lx - 4) / 14 + hi, 0.34, 0.90), x, y, 0.14);
    });
    // carved jade & gold hairpin piercing the bun
    set(9, -53 + bob, P.jade[0]!); set(8, -52 + bob, P.jade[1]!); set(7, -51 + bob, P.jade[2]!); set(1, -47 + bob, P.gold[1]!);
    // painterly sculpted head & warm face (NO black wireframe circle!)
    const hy = -39 + bob;
    pxFill(c, -11, hy - 10, 11, hy + 10, (lx, ly, x, y) => {
      const jaw = ly > hy + 2 ? (ly - (hy + 2)) * 0.22 : 0;
      const d = Math.hypot(lx / Math.max(5.5, 9.2 - jaw), (ly - hy) / 9.3);
      if (d > 1) return 0;
      // sculpted dark bangs & layered side locks framing her cheeks
      const bangLine = hy - 3.6 + Math.sin(lx * 0.72) * 1.1;
      if (ly < bangLine || (lx < -5.6 && ly < hy + 4.8) || (lx > 6.0 && ly < hy + 3.6)) {
        if (d > 0.88) return lx < -2 ? P.umber[3]! : hairSh;
        const sheen = Math.abs(ly - (hy - 6.0)) < 1.3 && lx < 3.5 ? -0.22 : 0;
        return tone(P.lacquer, clamp(0.62 + lx / 24 + sheen, 0.32, 0.92), x, y, 0.14);
      }
      if (d > 0.86 && (ly > hy + 3.5 || lx > 4.5)) return P.skin[3]!; // warm terracotta jaw shadow ONLY
      const bangSh = ly < bangLine + 1.5 ? 0.14 : 0;
      const blush = Math.hypot(lx - 4.2, ly - (hy + 2.5)) < 1.6 || Math.hypot(lx + 3.8, ly - (hy + 2.5)) < 1.6;
      if (blush) return P.skin[2]!;
      return tone(P.skin, clamp(0.14 + lx / 24 + (ly - hy) / 36 + bangSh, 0.02, 0.54), x, y, 0.14);
    });
    // delicate thin antique-gold spectacles & warm eyes (frame 1: happy curved blink)
    const ey = hy + 0.5;
    for (const ex of [-3, 3]) {
      set(ex - 2, ey, P.bronze[1]!); set(ex + 2, ey, P.bronze[2]!);
      set(ex, ey - 2, P.bronze[2]!); set(ex, ey + 2, P.bronze[2]!);
      if (f === 1) {
        set(ex - 1, ey, P.umber[5]!); set(ex, ey - 0.5, P.umber[5]!); set(ex + 1, ey, P.umber[5]!);
      } else {
        set(ex, ey - 0.5, ink); set(ex, ey + 0.5, ink);
      }
    }
    set(0, ey, P.bronze[2]!);
    set(-1, hy + 4.5, P.skin[2]!); set(0, hy + 4.8, P.red[4]!); set(1, hy + 4.5, P.skin[2]!);
  },
});

/**
 * Archivist Seo in the reading nook (anchor: y = 0 at his feet, ~91 px tall matching Zhusha
 * & Hall patrons): painterly Hall-lit scholar in a layered slate-indigo robe with soft candlelit
 * rim highlight & vertical drapery folds, slightly curved open parchment ledger, crimson-and-gold
 * archive tome, warm scholarly portrait with delicate spectacles, and woven translucent black
 * horsehair gat with amber bead chin-cord (ZERO stiff black cartoon wireframe outlines!).
 */
export const seo = definePainter<FolkP>("seo", {
  bounds() {
    return [-26, -98, 26, 2];
  },
  paint(c, p) {
    const f = p.frame ?? 0;
    const ink = P.ink[0]!;
    const robeSh = P.dusk[5]!;
    const set = (lx: number, ly: number, v: number): void => {
      const X = Math.round(c.X(lx)), Y = Math.round(c.Y(ly));
      if (X >= c.buf.ox && X < c.buf.x1 && Y >= c.buf.oy && Y < c.buf.y1) c.buf.set(X, Y, v);
    };

    // 1. Soft floor contact shadow & dark cloth scholar shoes
    pxFill(c, -13, -1, 13, 2, (lx) => (Math.abs(lx) < 10 ? P.umber[5]! : Math.abs(lx) < 12 ? P.umber[4]! : 0));
    for (const sx of [-5.2, 5.2]) {
      pxFill(c, sx - 4.2, -5, sx + 4.2, 0, (lx, ly) => {
        if (Math.abs(lx - sx) > 3.6 && ly < -1) return 0;
        if (lx > sx + 2.8 || ly > -0.8) return P.lacquer[4]!;
        return lx < sx ? P.lacquer[2]! : P.lacquer[3]!;
      });
    }

    // 2. Tall layered slate-indigo scholar's robe with soft Hall-candlelight left rim & sculpted drapery folds (-65..-3)
    const ROBE = [P.blue[1]!, P.blue[2]!, P.blue[3]!, P.dusk[2]!, P.dusk[3]!, P.dusk[4]!, P.dusk[5]!];
    pxFill(c, -16, -65, 16, -3, (lx, ly, x, y) => {
      const t = clamp((ly - (-65)) / 62, 0, 1); // 0 shoulders .. 1 hem
      const waist = Math.exp(-Math.pow((t - 0.36) / 0.14, 2)) * 1.1;
      const hw = t < 0.14 ? 6.8 + (t / 0.14) * 5.2 : 12.0 - waist + (t - 0.14) * 3.1;
      const adx = Math.abs(lx);
      if (adx > hw) return 0;
      // soft candlelit rim along left outer robe edge (matching Hall lantern & hall.extra!), shaded dusk ONLY on right/hem
      if (lx < -hw + 1.1) return t < 0.55 ? P.blue[1]! : P.blue[2]!;
      if (lx > hw - 1.15 || ly > -4.0) return robeSh;
      // subtle cream silk under-robe hem peeking at very bottom
      if (t > 0.945 && Math.abs(lx) < hw - 2.2) return lx < 0 ? P.paper[2]! : P.paper[3]!;
      // sculpted cream silk cross-collar lapel at upper chest
      if (t < 0.22 && Math.abs(lx - (2.0 - t * 14.5)) < 1.65) {
        return lx < 0 ? P.paper[0]! : P.paper[2]!;
      }
      // dark lacquer waist sash with carved bronze toggle & hanging jade scholar's pendant
      if (Math.abs(t - 0.36) < 0.044) {
        if (Math.abs(lx - 4.0) < 1.6) return P.bronze[2]!;
        return tone(P.lacquer, clamp(0.44 + lx / 22, 0.26, 0.90), x, y, 0.14);
      }
      if (t > 0.39 && t < 0.62 && Math.abs(lx - 4.0) < 1.05) {
        return t > 0.56 ? (lx < 4 ? P.jade[0]! : P.jade[2]!) : P.bronze[2]!;
      }
      // sculpted vertical cloth fold shadows draping down the tall indigo skirt
      const f1 = Math.exp(-Math.pow((lx + 4.8 + (t - 0.4) * 1.6) / 1.6, 2)) * (t > 0.40 ? 0.26 : 0);
      const f2 = Math.exp(-Math.pow((lx - 0.6) / 1.5, 2)) * (t > 0.44 ? 0.20 : 0);
      const f3 = Math.exp(-Math.pow((lx - 5.2 - (t - 0.4) * 1.4) / 1.5, 2)) * (t > 0.40 ? 0.22 : 0);
      const sleeveCrease = Math.exp(-Math.pow((adx - hw * 0.70) / 1.3, 2)) * (t > 0.16 && t < 0.54 ? 0.22 : 0);
      const sashSh = t > 0.40 && t < 0.45 ? 0.16 : 0;
      const lit = clamp(0.28 + (lx / hw) * 0.28 + t * 0.16 + f1 + f2 + f3 + sleeveCrease + sashSh, 0.06, 0.94);
      return tone(ROBE, lit, x, y, 0.14);
    });

    // 3. Crimson-and-gold leather-bound archive tome tucked under his right arm (selective umber edge, NO black box!)
    pxFill(c, 7.2, -50, 16.8, -34, (lx, ly, x, y) => {
      const u = (lx - 7.2) / 9.6, v = (ly + 50) / 16;
      if (u > 0.90 || v > 0.92) return P.umber[5]!;
      if (u < 0.08 || v < 0.06) return P.umber[4]!;
      if (u < 0.25) return tone(P.bronze, clamp(0.18 + v * 0.40, 0.08, 0.76), x, y, 0.14);
      if (v < 0.17 || v > 0.83) return u < 0.55 ? P.paper[1]! : P.paper[3]!; // page block edges
      // subtle gold corner clasp & spine bands
      if (Math.abs(v - 0.34) < 0.05 || Math.abs(v - 0.66) < 0.05) return P.bronze[2]!;
      return tone(P.red, clamp(0.44 + u * 0.34 + v * 0.12, 0.28, 0.92), x, y, 0.14);
    });

    // 4. Gently curved open archive ledger held in his left hand (warm sepia binding, NO harsh black box!)
    const pgLift = f === 2 ? -2.5 : 0;
    pxFill(c, -20.5, -49.5 + pgLift, -5.0, -35.5 + pgLift, (lx, ly, x, y) => {
      const u = (lx + 20.5) / 15.5;
      // gentle open-book double-arch curve across the two facing pages!
      const pageArch = Math.sin(Math.abs(u - 0.5) * 2 * Math.PI) * 1.4;
      const topY = -48.5 + pgLift - pageArch;
      const botY = -37.2 + pgLift - pageArch * 0.7;
      if (ly < topY || ly > botY + 1.4) return 0;
      // dark cedar leather book cover peeking neatly underneath the open pages
      if (ly > botY) return u < 0.5 ? P.timber[4]! : P.umber[5]!;
      const v = clamp((ly - topY) / Math.max(1, botY - topY), 0, 1);
      if (u < 0.06) return P.umber[3]!;
      if (u > 0.94) return P.umber[4]!;
      if (Math.abs(u - 0.5) < 0.055) return P.umber[3]!; // central book gutter shadow
      // fine vertical ink script columns on the open archive parchment
      if (v > 0.18 && v < 0.82 && Math.floor(v * 8) % 2 === 0 && Math.abs(u - 0.5) > 0.13 && u > 0.14 && u < 0.86) return P.umber[2]!;
      const gutterSh = Math.exp(-Math.pow((u - 0.5) / 0.14, 2)) * 0.34;
      return tone(P.paper, clamp(0.10 + gutterSh + u * 0.14 + v * 0.14, 0.04, 0.74), x, y, 0.14);
    });
    // warm scholar fingers cradling the book spine
    pxFill(c, -12, -39 + pgLift, -7.2, -34.5 + pgLift, (lx, ly) => {
      if (Math.abs(lx + 9.6) > 2.1 || ly > -35 + pgLift) return 0;
      return ly > -36.2 + pgLift ? P.skin[3]! : P.skin[1]!;
    });

    // 5. Painterly Scholar Portrait & Translucent Woven Horsehair Gat Hat (ZERO thick black perimeter!)
    const hy = -73;
    pxFill(c, -2.8, -67, 2.8, -62, (lx) => (lx > 1.8 ? P.skin[3]! : lx < 0 ? P.skin[1]! : P.skin[2]!));
    pxFill(c, -8.2, hy - 8, 8.2, hy + 8, (lx, ly, x, y) => {
      const jaw = ly > hy + 2 ? (ly - (hy + 2)) * 0.25 : 0;
      const d = Math.hypot(lx / Math.max(4.6, 6.8 - jaw), (ly - hy) / 7.5);
      if (d > 1) return 0;
      if (ly < hy - 3.4 || lx < -4.5) return tone(P.lacquer, clamp(0.68 + lx / 24, 0.42, 0.90), x, y, 0.14);
      if (d > 0.84 && (ly > hy + 2.5 || lx > 3.5)) return P.skin[3]!;
      const brimSh = ly < hy - 1.5 ? 0.16 : 0; // soft gat brim cast shadow across brow!
      return tone(P.skin, clamp(0.14 + lx / 22 + (ly - hy) / 36 + brimSh, 0.02, 0.56), x, y, 0.14);
    });
    // delicate bronze spectacles & calm scholar eyes (frame 1 blink)
    set(-3, hy + 1, P.bronze[1]!); set(-1, hy + 1, P.bronze[2]!);
    set(0, hy, P.bronze[2]!);
    set(1, hy + 1, P.bronze[1]!); set(3, hy + 1, P.bronze[2]!);
    if (f === 1) {
      set(-2, hy, P.umber[5]!); set(2, hy, P.umber[5]!);
    } else {
      set(-2, hy - 1, ink); set(-2, hy, ink);
      set(2, hy - 1, ink); set(2, hy, ink);
    }
    set(-1, hy + 4, P.skin[2]!); set(0, hy + 4, P.umber[3]!); set(1, hy + 4, P.skin[2]!);
    set(0, hy + 6, P.lacquer[3]!); // subtle neat scholar goatee tip
    // gleaming golden-amber bead gat chin-string (katin) curving gracefully under his jaw
    set(-7, -75, P.gold[2]!); set(-6, -73, P.gold[1]!); set(-5, -70, P.bronze[1]!); set(-3, -67, P.gold[2]!);
    set(7, -75, P.bronze[2]!); set(6, -73, P.bronze[1]!); set(5, -70, P.gold[2]!); set(3, -67, P.bronze[2]!);
    set(0, -66, P.gold[1]!); // amber toggle bead centered at collar
    // sculpted woven horsehair gat crown (-92..-79) with softly beveled crown dome, warm lattice weave & gold band
    pxFill(c, -8.0, -92.5, 8.0, -79, (lx, ly, x, y) => {
      const u = (lx + 8.0) / 16, v = (ly + 92.5) / 13.5;
      const dome = v < 0.18 ? Math.pow((0.18 - v) / 0.18, 2) * 0.14 : 0;
      const taper = 0.12 * (1 - v) + dome;
      if (u < taper || u > 1 - taper) return 0;
      // woven golden-bronze hatband cord encircling the crown's foot just above the brim
      if (v > 0.84) return u < 0.45 ? P.gold[2]! : u < 0.72 ? P.bronze[2]! : P.bronze[4]!;
      // warm lantern-lit upper-left bevel along the woven horsehair crown
      if (u < taper + 0.11 || v < 0.10) return u < 0.55 ? P.timber[3]! : P.dusk[2]!;
      if (u > 1 - taper - 0.10) return P.lacquer[4]!;
      // translucent fine diagonal bamboo/horsehair mesh weave catching soft warm candlelight
      const diag = (((Math.floor(lx) + Math.floor(ly)) % 3) + 3) % 3;
      const cross = (((Math.floor(lx) - Math.floor(ly)) % 3) + 3) % 3;
      if (u < 0.58 && (diag === 0 || cross === 0) && v > 0.16 && v < 0.80) return P.umber[2]!;
      const weave = ((Math.floor(lx) + Math.floor(ly)) & 1) === 0 ? -0.10 : 0.06;
      return tone(P.lacquer, clamp(0.42 + u * 0.42 + weave, 0.22, 0.94), x, y, 0.12);
    });
    // wide gracefully swept translucent horsehair gat brim (-80.5..-76.2) with warm rim catchlight & fine weave ribs
    pxFill(c, -21.5, -80.5, 21.5, -76.0, (lx, ly, x, y) => {
      const u = (lx + 21.5) / 43;
      const droop = Math.pow(Math.abs(u - 0.5) * 2, 1.85) * 1.7;
      const v = (ly - (-80.3 + droop)) / 3.5;
      if (v < 0 || v > 1) return 0;
      // tapered tips at far left/right brim edges so silhouette sweeps gracefully instead of blunt box corners
      if ((u < 0.04 || u > 0.96) && (v < 0.28 || v > 0.78)) return 0;
      if (v < 0.28) return u < 0.48 ? P.timber[3]! : u < 0.75 ? P.dusk[1]! : P.lacquer[2]!;
      if (v > 0.78) return P.lacquer[4]!;
      const rib = Math.floor(Math.abs(lx) / 4) % 2 === 0 ? -0.08 : 0.04;
      return tone(P.lacquer, clamp(0.38 + u * 0.42 + rib, 0.20, 0.92), x, y, 0.12);
    });
  },
});

/** The hall cat, asleep (anchor: the bench or floor under it). Frames: breathing in, out.
 *  (hall loop round 3, W2-12: a beige loaf with no ears or tail) a ginger tabby curled up side-on: its back lit
 *  from the room's lamps, stripes across it, its head down on its paws with both ears up, an eye shut, its tail
 *  wrapped round the front with a darker tip, its belly and the floor under it in shadow. */
export const cat = definePainter<FolkP>("cat", {
  bounds() {
    return [-24, -26, 28, 2];
  },
  paint(c, p) {
    const f = p.frame ?? 0;
    const rise = f === 1 ? 1 : 0;
    const set = (x: number, y: number, v: number): void => c.buf.set(Math.round(c.X(x)), Math.round(c.Y(y)), v);
    const FUR = P.timber;
    // the shadow under it
    for (let x = -17; x <= 19; x++) set(x, 0, P.umber[4]!);
    // the body: a curl, lit along the top and the left, stripes over the back
    const by = -8 - rise * 0.5, brx = 16, bry = 8 + rise * 0.5;
    const X0 = Math.floor(c.X(-brx - 1)), X1 = Math.ceil(c.X(brx + 1)), Y0 = Math.floor(c.Y(by - bry - 1)), Y1 = Math.ceil(c.Y(0));
    for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const u = lx / brx, v = (ly - by) / bry;
      const d = u * u + v * v;
      if (d > 1 || ly > -0.5) continue;
      const edge = d > 0.8;
      const stripe = v < 0.25 && Math.sin(lx * 0.75 + v * 1.5) > 0.55;
      let t = 0.22 + (v + 1) * 0.28 - (u < -0.3 && v < 0 ? 0.08 : 0) + (stripe ? 0.28 : 0);
      if (v < -0.7) t -= 0.12;
      if (edge && v > 0.1) t = 0.95;
      c.buf.set(x, y, edge && v > -0.2 ? P.umber[3]! : tone(FUR, clamp(t, 0, 1), x, y, 0.3));
    }
    // the head down on its front paws: a round head, both ears up, an eye shut, a pink nose
    const hx = 13, hy = -9 - rise * 0.5, hr = 6.5;
    const HX0 = Math.floor(c.X(hx - hr - 1)), HX1 = Math.ceil(c.X(hx + hr + 1)), HY0 = Math.floor(c.Y(hy - hr - 6)), HY1 = Math.ceil(c.Y(hy + hr));
    for (let y = HY0; y < HY1; y++) for (let x = HX0; x < HX1; x++) {
      const lx = c.lx(x + 0.5) - hx, ly = c.ly(y + 0.5) - hy;
      const head = Math.hypot(lx, ly * 1.1) < hr;
      // the ears: two triangles on the crown, the near one a little larger
      let ear = 0;
      for (const [ex, eh, ew] of [[-3, 5.5, 2.6], [3.2, 6.2, 2.8]] as const) {
        const t = (-hr * 0.55 - ly) / eh; // 0 at the ear's foot .. 1 at its tip
        if (t > 0 && t < 1 && Math.abs(lx - ex - t * 0.6) < ew * (1 - t)) ear = Math.abs(lx - ex - t * 0.6) < ew * (1 - t) * 0.45 && t < 0.6 ? 2 : 1;
      }
      if (!head && !ear) continue;
      if (ear === 2) { c.buf.set(x, y, P.skin[3]!); continue; }
      if (ear === 1) { c.buf.set(x, y, tone(FUR, lx < 0 ? 0.25 : 0.45, x, y, 0.3)); continue; }
      const rim = Math.hypot(lx, ly * 1.1) > hr - 1;
      const stripe = ly < -2 && Math.abs(lx + Math.sin(ly) * 0.5) < 0.6 && ly > -hr + 1;
      const t = 0.2 + (ly + hr) / (2 * hr) * 0.35 + (lx > 2 ? 0.08 : 0) + (stripe ? 0.3 : 0);
      c.buf.set(x, y, rim && ly > 0 ? P.umber[3]! : tone(FUR, clamp(t, 0, 1), x, y, 0.3));
    }
    // the shut eye (a short dark curve), the muzzle's pale fur, the nose
    set(hx + 1.5, hy - 0.5, P.umber[4]!); set(hx + 2.5, hy, P.umber[4]!); set(hx + 3.5, hy - 0.5, P.umber[4]!);
    set(hx + 4.5, hy + 2, P.paper[2]!); set(hx + 5.5, hy + 2, P.paper[2]!); set(hx + 5.5, hy + 1, P.skin[2]!);
    // the front paws, pale, tucked under the chin
    for (let x = 6; x <= 12; x++) set(x, -1, x > 10 ? P.paper[2]! : tone(FUR, 0.3, Math.round(c.X(x)), Math.round(c.Y(-1)), 0.3));
    // the tail: from the rump round the bottom of the curl to the front, two px thick, ringed, its tip darker
    for (let t = 0; t <= 1; t += 0.02) {
      const tx = -16.5 + t * 25, ty = -3.2 + Math.sin(t * Math.PI * 0.85) * 2.3 - (t > 0.85 ? (t - 0.85) * 8 : 0);
      const tip = t > 0.82;
      const ring = Math.floor(t * 9) % 2 === 1;
      set(tx, ty - 1, tip ? FUR[3]! : FUR[1]!);
      set(tx, ty, tip ? FUR[4]! : ring ? FUR[3]! : FUR[2]!);
      set(tx, ty + 1, P.umber[3]!);
    }
  },
});
