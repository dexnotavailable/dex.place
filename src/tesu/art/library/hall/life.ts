// The hall's life overhead (the hall loop, round 1; Dex 10-12 "a little more chaotic than usual but
// still absolutely readable"): strings of folded paper cranes hung from the Long Gallery's underside,
// and cloth streamers let down from its beam at different lengths, all high over the walk line and
// the services (their lowest points stay well above her head and every service's top), so the
// room is busy where the eye rests and quiet where she walks.

import { definePainter } from "../../painter.ts";
import { P } from "../../palette.ts";
import { HALL_LIGHT } from "./lights.ts";
import { M, LitField, clamp, cord, face, hash, mt, poly, rect, tn, vnoise, type At, type Ramp } from "./kit.ts";

export interface LifeP {
  /** Width (px) of the stretch; the anchor is its west end at the gallery's underside. */
  w: number;
  /** What hangs: [local x, "cranes" | "streamer", length (px), seed]. */
  hang: [number, "cranes" | "streamer", number, number][];
  at?: At;
  /** Animation frame (0..7) for live swaying paper cranes & billowing silk streamers (Round 25 P4). */
  frame?: number;
}

// Round 84 (W-HUNT-84-04): Refined antique Song gallery silk ramps (deep oxblood, muted indigo-dusk,
// burnished antique gold, deep pine-celadon, warm parchment silk) harmonizing with NB3 `hall-bay-banner`!
const SILK_INDIGO: Ramp = [P.blue[3]!, P.blue[4]!, P.dusk[2]!, P.dusk[4]!, P.dusk[6]!];
const SILK_GOLD: Ramp = [P.gold[2]!, P.bronze[1]!, P.bronze[2]!, P.bronze[3]!, P.umber[4]!];
const SILK_JADE: Ramp = [P.pine[2]!, P.pine[3]!, P.pine[4]!, P.dusk[4]!, P.dusk[6]!];
const SILK_IVORY: Ramp = [P.paper[2]!, P.paper[3]!, P.earth[2]!, P.umber[2]!, P.umber[4]!];
const CLOTH: Ramp[] = [M.verm, SILK_INDIGO, SILK_GOLD, SILK_JADE, SILK_IVORY];

export const life = definePainter<LifeP>("hall.life", {
  bounds(p) {
    let low = 0;
    for (const h of p.hang) low = Math.max(low, h[2]);
    return [-34, -4, p.w + 34, low + 26];
  },
  paint(c, p) {
    const lf = new LitField(HALL_LIGHT, p.at, 14);
    const f = (p.frame ?? 0) % 8;
    const phase = (f / 8) * Math.PI * 2;
    for (const [x, kind, len, sd] of p.hang) {
      if (kind === "cranes") {
        // a string of cranes swaying gently in room drafts, each folded bird turning softly
        const n = Math.max(4, Math.round(len / 13));
        const endSway = Math.sin(phase + sd * 0.7) * 3.8;
        cord(c, x, 0, x + 2 + endSway, len, 0, P.umber[2]!);
        for (let i = 0; i < n; i++) {
          const frac = i / n;
          const y = 8 + (i * (len - 8)) / n;
          const tw = Math.sin(sd * 3 + i * 1.7 + phase);
          const cx = x + 1 + frac * (2 + endSway) + Math.sin(phase + i * 0.9 + sd) * 1.1;
          const col: Ramp = hash(i, 1, sd) > 0.7 ? M.verm : hash(i, 2, sd) > 0.6 ? P.blue : M.paper;
          const k = clamp(lf.get(cx, y).k, 0.3, 1.1);
          const wing = 4 + Math.abs(tw) * 2.4;
          poly(c, [cx - 5, y + 1, cx + 5, y - 1, cx + 7, y - 4, cx + 3, y + 1, cx - 1, y + 3], (X, Y) => mt(col, face(k, -1) * 0.95, X, Y, 0.0, 0.85));
          poly(c, [cx - 2, y, cx + 2, y, cx + tw * 2.2, y - wing], (X, Y) => mt(col, face(k, -1, 0, -0.6) * 1.05, X, Y, 0.0, 0.85));
        }
        // small swaying tassel at the bottom
        rect(c, x + 1 + endSway, len, x + 3 + endSway, len + 6, (X, Y) => tn(M.verm, 0.4, X, Y, 0));
      } else {
        // a streamer: a long narrow strip of silk rippling & curling smoothly in the hall drafts
        const col = CLOTH[Math.floor(hash(sd, 1, 7) * CLOTH.length)]!;
        const w = 8 + Math.round(hash(sd, 2, 7) * 7);
        rect(c, x - w - 12, 0, x + w + 14, len + 8, (X, Y, lx, ly) => {
          const t = ly / len;
          if (t > 1.05) return 0;
          const sway = Math.sin(t * 4.2 - phase + sd) * 5.2 * t + t * t * (3.5 + Math.sin(phase + sd) * 2.2);
          const u = (lx - x - sway) / w;
          const twist = Math.cos(t * 2.6 - phase * 0.5 + sd * 2);
          const hw = 0.6 + 0.4 * Math.abs(twist);
          if (Math.abs(u) > hw) return 0;
          if (t > 0.94 && Math.abs(u) < (t - 0.94) * 8 * hw) return 0;
          const k = clamp(lf.get(lx, ly).k, 0.25, 1.05);
          // Crisp 1px dark silk contour & antique-gold brocade trim band replacing flat bright ribbons
          if (Math.abs(u) > hw - 0.11 || (t > 0.91 && t <= 0.95 && Math.abs(u) < hw * 0.7)) return P.umber[5]!;
          const border = Math.abs(u) > hw - 0.22;
          if (border) return mt(SILK_GOLD, face(k, -1, u * 0.4, 0) * 0.68, X, Y, 0.12, 0.88);
          const back = twist < 0 ? 0.26 : 0;
          const pleat = Math.sin(u * 4.5 + t * 2.2) * 0.08;
          const band = Math.abs(((t * 4) % 1) - 0.5) < 0.045;
          if (band && col !== SILK_GOLD) return mt(SILK_GOLD, face(k, -1, u * 0.4, 0) * 0.72 - back * 0.5, X, Y, 0.10, 0.88);
          return mt(col, clamp(face(k, -1, u * 0.5, 0) * (0.76 - back) + pleat + vnoise(lx * 0.3, ly * 0.1, sd) * 0.05, 0.16, 0.88), X, Y, 0.08, 0.88);
        });
        rect(c, x - w - 1, -2, x + w + 1, 3, (X, Y) => tn(SILK_GOLD, 0.52, X, Y, 0));
      }
    }
  },
});

const H = 96;

export interface GateTasselsP {
  /** Matches `hall.gate` moon-gate radius & center height above floor (px). */
  rad: number;
  cy: number;
  frame?: number;
}

/**
 * Live 8-frame Hall of Works 1F Moon Gate vertical-scroll silk tassels & gilded plaque shimmer (Round 35 P15):
 * suspends 4 gently swaying gold-collared crimson silk tassels from the 4 gold end-knobs of both flanking
 * Plum Blossom & Ink Bamboo scrolls (zero ghost doubles!), plus a soft golden breeze glint across the
 * crossed-blades Moon Gate plaque overhead!
 */
export const gateTassels = definePainter<GateTasselsP>("hall.gatetassels", {
  bounds(p) {
    const RING = 0.16 * H;
    const sx = p.rad + RING + 0.55 * H + 0.19 * H + 14;
    const topY = -p.cy - p.rad - RING - 0.5 * H;
    return [-sx, topY, sx, -0.78 * H];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const ph = (f / 8) * Math.PI * 2;
    const RING = 0.16 * H;
    const scrollX = p.rad + RING + 0.55 * H;
    const halfW = 0.19 * H;
    const rodY = -1.15 * H + 4; // directly beneath scroll bottom roller gold end-knobs

    // 1. Four swaying gold-collared crimson silk tassels hanging from both Moon Gate scrolls' gold knobs
    const anchors = [
      -scrollX - halfW - 1.5,
      -scrollX + halfW + 1.5,
      scrollX - halfW - 1.5,
      scrollX + halfW + 1.5,
    ];
    anchors.forEach((ax, i) => {
      const tPh = ph + i * 1.15;
      const len = 21;
      rect(c, ax - 7, rodY - 1, ax + 7, rodY + len + 2, (X, Y, lx, ly) => {
        const vv = clamp((ly - rodY) / len, 0, 1);
        const sway = Math.sin(tPh - vv * 2.2) * (2.6 * vv) + (i < 2 ? -0.8 : 0.8) * vv;
        const dx = lx - (ax + sway);
        if (vv < 0.16) return Math.abs(dx) < 0.9 ? P.umber[4]! : 0;
        if (vv < 0.32) return Math.abs(dx) < 1.9 ? (dx < 0 ? P.gold[0]! : P.bronze[2]!) : 0;
        const w = 1.2 + (vv - 0.32) * 1.6;
        if (Math.abs(dx) > w) return 0;
        if (Math.abs(dx) > w - 0.55) return P.umber[5]!;
        return tn(M.verm, dx < 0 ? 0.34 : 0.66, X, Y, 0.12);
      });
    });

    // 2. Subtle gliding golden specular glint across the Moon Gate crossed-blades plaque molding
    const py1 = -p.cy - p.rad - RING - 5;
    const py0 = py1 - 0.4 * H;
    const pw = 0.8 * H;
    const gx = Math.sin(ph) * (pw * 0.68);
    const pulse = 0.5 + 0.5 * Math.cos(ph * 2);
    if (pulse > 0.32) {
      const X = Math.round(c.X(gx)), Y = Math.round(c.Y(py0 + 1));
      c.buf.set(X, Y, P.gold[0]!);
      c.buf.set(X - 1, Y, P.gold[1]!);
      c.buf.set(X + 1, Y, P.gold[1]!);
      if (pulse > 0.62) {
        c.buf.set(X, Y - 1, P.paper[0]!);
        c.buf.set(X, Y + 1, P.gold[1]!);
      }
    }

    // 3. Subtle breathing jade-and-gold catchlight shimmer on Moon Gate's twin overhead canopy bracket sets (Round 48 P28)
    for (const [bi, sx] of ([-1, 1] as const).entries()) {
      const bp = 0.5 + 0.5 * Math.sin(ph + bi * Math.PI + 0.4);
      if (bp < 0.45) continue;
      const bx = sx * (pw + 0.04 * H);
      const by = py0 - 5;
      const X = Math.round(c.X(bx)), Y = Math.round(c.Y(by));
      c.buf.set(X, Y, bp > 0.78 ? P.gold[0]! : P.jade[1]!);
      c.buf.set(X - sx, Y, P.gold[1]!);
      if (bp > 0.72) c.buf.set(X, Y - 1, P.paper[0]!);
    }
  },
});

export interface ReqBoardLifeP {
  /** Matches `hall.reqboard` width & height (px); anchor at board west foot on 2F gallery floor. */
  w: number;
  h: number;
  frame?: number;
}

/**
 * Live 8-frame Hall of Works 2F Request Board micro-life (Round 35 P15): gently swaying outer cedar
 * ema request tags on crimson cords (replacing static tags with zero ghost doubles!) + twin crimson-gold
 * silk cap tassels fluttering softly from the dark-lacquer header beam ends!
 */
export const reqBoardLife = definePainter<ReqBoardLifeP>("hall.reqboardlife", {
  bounds(p) {
    return [-18, -p.h - 10, p.w + 18, -p.h * 0.32];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const ph = (f / 8) * Math.PI * 2;
    const W = p.w, Ht = p.h;
    const by0 = -Ht;

    // 1. Gently swaying weathered cedar ema request tags hanging from outer pegs 0 & 4
    for (const [ti, hx] of ([12, W - 12] as const).entries()) {
      const hy = by0 + 16;
      const sway = Math.sin(ph + ti * 1.6) * 2.2;
      const tw = 11, th = 15, ty0 = hy + 9;
      // Pivoting crimson hanging cord
      rect(c, Math.min(hx, hx + sway * 0.5) - 2, hy + 5, Math.max(hx, hx + sway * 0.5) + 2, ty0 + 1, (X, Y, lx, ly) => {
        const t = clamp((ly - (hy + 5)) / Math.max(1, ty0 - (hy + 5)), 0, 1);
        return Math.abs(lx - (hx + sway * 0.45 * t)) < 0.75 ? tn(M.verm, 0.42, X, Y, 0) : 0;
      });
      // Swaying pentagonal weathered cedar ema plaque
      rect(c, hx - tw / 2 - 4, ty0, hx + tw / 2 + 4, ty0 + th + 2, (X, Y, lx, ly) => {
        const v = (ly - ty0) / th;
        if (v < 0 || v > 1) return 0;
        const cx = hx + sway * (0.45 + 0.55 * v);
        const u = (lx - (cx - tw / 2)) / tw;
        if (u < 0 || u > 1) return 0;
        if (v < 0.22 && Math.abs(u - 0.5) > 0.26 + v * 1.1) return 0;
        const e = Math.min(u, 1 - u, 1 - v);
        if (e < 0.11) return P.umber[4]!;
        return mt(M.wood, 0.72 + (u < 0.45 ? 0.10 : -0.06) + vnoise(lx * 0.4, ly * 0.2, 31 + ti) * 0.08, X, Y, 0.12, 0.92);
      });
    }

    // 2. Twin delicate crimson-and-gold silk tassels swaying off the carved cap rail ends
    for (const [ti, ax] of ([-6, W + 6] as const).entries()) {
      const tPh = ph + ti * 1.35 + 0.7;
      const len = 18;
      rect(c, ax - 6, by0, ax + 6, by0 + len + 2, (X, Y, lx, ly) => {
        const vv = clamp((ly - by0) / len, 0, 1);
        const tx = ax + Math.sin(tPh - vv * 2.4) * (2.4 * vv);
        const dx = lx - tx;
        if (vv < 0.18) return Math.abs(dx) < 0.85 ? P.umber[4]! : 0;
        if (vv < 0.34) return Math.abs(dx) < 1.6 ? (dx < 0 ? P.gold[0]! : P.bronze[2]!) : 0;
        const w = 1.05 + (vv - 0.34) * 1.3;
        if (Math.abs(dx) > w) return 0;
        return tn(M.verm, dx < 0 ? 0.34 : 0.64, X, Y, 0.12);
      });
    }
  },
});
