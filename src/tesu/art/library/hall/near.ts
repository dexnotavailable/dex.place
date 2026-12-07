// The planes either side of the play plane: the near front (P5) with the hall's great near
// columns and the scale props at the frame's foot (a tea cart, a broom, a potted pine, scroll
// crates), and the back floor's clutter on P3 (benches, big jars, a tea table, an umbrella
// stand, potted plants, stacked crates) among which the hall's crowd stands. Readability (GDK
// A.3): nothing here is usable, P5 never sits on a service when she stands at it, the clutter
// stays low and behind.

import { definePainter } from "../../painter.ts";
import { P } from "../../palette.ts";
import { HALL_LIGHT } from "./lights.ts";
import { M, LitField, bevel, clamp, colBase, colLight, cyl, face, fbm, grain, hash, keep, lathe, mt, poly, rect, tn, type At } from "./kit.ts";

const H = 96;

// ---------------------------------------------------------------------------
// A near column (P5): huge, from below the frame to above it, a lit rim toward the light
// ---------------------------------------------------------------------------
export interface NearColP {
  /** Radius and how far up it is painted (px of the near plane). */
  r: number;
  h: number;
  at?: At;
}

export const nearCol = definePainter<NearColP>("hall.nearcol", {
  bounds(p) {
    return [-p.r * 1.5, -p.h, p.r * 1.5, 0.6 * H];
  },
  paint(c, p) {
    const lf = new LitField(HALL_LIGHT, p.at, 16);
    const { k, side } = colLight(lf, 0, -6 * H, 0);
    colBase(c, 0, p.r, 0.8 * H, k * 0.8, side, 23);
    lathe(c, 0, -p.h, -0.8 * H, () => p.r, (X, Y, u, lx, ly) => {
      const hgt = -ly / H;
      const band = (hgt > 1.0 && hgt < 1.28) || (hgt > 7.1 && hgt < 7.3);
      // a near column in shadow: dark lacquer red, the edge toward the light catching it hard
      // (a two-pixel rim), a faint bounce on the far edge, the core darkest
      const us = u * side;
      const rim = us > 0.86 ? 0.55 : us > 0.74 ? 0.25 : 0;
      const bounce = us < -0.9 ? 0.12 : 0;
      const body = 0.18 + 0.22 * Math.max(0, us + 0.3);
      const n = (body + rim + bounce) * Math.min(1.2, 0.6 + k);
      if (band) return mt(M.gold, n * 1.1, X, Y, 0.2, 1);
      return mt(M.verm, n - grain(lx, ly, 5) * 0.04, X, Y, 0.3, 1);
    });
  },
});

// ---------------------------------------------------------------------------
// Near props at the frame's foot (P5): drawn large, mostly cropped by the bottom edge
// ---------------------------------------------------------------------------
export interface NearPropP {
  kind: "teacart" | "broom" | "pine" | "crates" | "jar";
  s: number;
  at?: At;
}

export const nearProp = definePainter<NearPropP>("hall.nearprop", {
  bounds(p) {
    const s = p.s;
    return [-0.9 * H * s, -2.4 * H * s, 0.9 * H * s, 4];
  },
  paint(c, p) {
    const lf = new LitField(HALL_LIGHT, p.at, 12);
    const s = p.s;
    const side = clamp(lf.get(0, -H).dx * 1.6, -1, 1);
    const L = (lx: number, ly: number): number => lf.get(lx, ly).k;
    if (p.kind === "teacart") {
      // a lacquered tea cart: two shelves, spoked wheels, a teapot and cups on top
      const w = 0.75 * H * s, top = -0.82 * H * s;
      for (const wx of [-w * 0.75, w * 0.75]) {
        const wr = 0.2 * H * s;
        rect(c, wx - wr, -2 * wr, wx + wr, 0, (X, Y, lx, ly) => {
          const d = Math.hypot(lx - wx, ly + wr) / wr;
          if (d > 1) return 0;
          const spoke = d < 0.85 && Math.abs(Math.sin(Math.atan2(ly + wr, lx - wx) * 4)) < 0.15;
          return d > 0.82 || d < 0.18 || spoke ? mt(M.wood, face(L(lx, ly), side, (lx - wx) / wr, (ly + wr) / wr), X, Y, 0.25, 1) : 0;
        });
      }
      for (const sy of [top, top * 0.45]) rect(c, -w, sy, w, sy + 4 * s, (X, Y, lx, ly) => mt(M.lacq, face(L(lx, ly), side, 0, -0.6), X, Y, 0.1, 1));
      for (const px of [-w + 3, w - 7]) rect(c, px, top, px + 4 * s, -0.2 * H * s, (X, Y, lx, ly) => mt(M.lacq, face(L(lx, ly), side, -0.3, 0), X, Y, 0.1, 1));
      lathe(c, -0.15 * H * s, top - 0.32 * H * s, top, (ly) => {
        const t = (ly - top + 0.32 * H * s) / (0.32 * H * s);
        return 0.17 * H * s * Math.sin(Math.min(1, 0.25 + t) * Math.PI * 0.9);
      }, (X, Y, u, lx, ly) => (Math.sin(u * 5 + ly * 0.3) > 0.7 ? tn(P.blue, 0.5, X, Y, 0.3) : mt(M.paper, cyl(L(lx, ly), u, side), X, Y, 0.0, 0.8)));
      for (const cx of [0.15, 0.3]) lathe(c, cx * H * s, top - 0.13 * H * s, top, () => 0.055 * H * s, (X, Y, u, lx, ly) => mt(M.paper, cyl(L(lx, ly), u, side), X, Y, 0.0, 0.8));
    } else if (p.kind === "broom") {
      // a bamboo broom leaning, its head of twigs splayed on the floor
      const len = 1.9 * H * s;
      rect(c, -0.5 * H * s, -len, 0.5 * H * s, 0, (X, Y, lx, ly) => {
        const t = -ly / len;
        const axis = 0.28 * H * s * t;
        if (t > 0.2) return Math.abs(lx - axis) < 2 * s ? mt(M.wood, face(L(lx, ly), side, (lx - axis) / 2, 0), X, Y, 0.1, 1) : 0;
        const spread = (0.08 + (0.2 - t) * 1.2) * H * s;
        const twig = Math.abs(Math.sin((lx - axis) * 0.9 + t * 3)) < 0.5;
        return Math.abs(lx - axis) < spread && twig ? mt(M.wood, face(L(lx, ly), side) * 1.1, X, Y, 0.0, 0.7) : 0;
      });
      rect(c, -3 * s + 0.05 * H * s, -0.24 * H * s, 3 * s + 0.07 * H * s, -0.2 * H * s, (X, Y) => tn(M.verm, 0.4, X, Y, 0));
    } else if (p.kind === "pine") {
      // a potted pine: a muted Song Longquan celadon glazed pot, a twisting trunk, cloud-shaped needle pads
      const PINE_POT = [P.karst[4]!, P.pine[2]!, P.pine[3]!, P.pine[4]!, P.pine[5]!, P.umber[4]!] as const;
      lathe(c, 0, -0.5 * H * s, 0, (ly) => (0.28 + 0.06 * Math.sin(((ly + 0.5 * H * s) / (0.5 * H * s)) * Math.PI)) * H * s, (X, Y, u, lx, ly) => mt(PINE_POT, cyl(L(lx, ly), u, side, 0.2) * 0.84, X, Y, 0.26, 1));
      rect(c, -0.32 * H * s, -0.52 * H * s, 0.32 * H * s, -0.46 * H * s, (X, Y, lx, ly) => mt(M.lacq, face(L(lx, ly), side, 0, -0.7), X, Y, 0.2, 1));
      for (let i = 0; i < 40; i++) {
        const t = i / 40;
        const tx = Math.sin(t * 5) * 0.15 * H * s, ty = -0.5 * H * s - t * 1.5 * H * s;
        rect(c, tx - 3 * s * (1 - t * 0.5), ty - 2, tx + 3 * s * (1 - t * 0.5), ty + 2, (X, Y, lx, ly) => mt(M.wood, face(L(lx, ly), side, (lx - tx) / 4, 0) * 0.8, X, Y, 0.3, 1));
      }
      for (const [px, py, pr] of [[-0.35, 1.35, 0.32], [0.3, 1.6, 0.36], [-0.05, 2.0, 0.3], [0.38, 1.05, 0.22]] as const) {
        const cx = px * H * s, cy = -py * H * s, rr = pr * H * s;
        rect(c, cx - rr, cy - rr * 0.6, cx + rr, cy + rr * 0.45, (X, Y, lx, ly) => {
          const q = Math.hypot((lx - cx) / rr, (ly - cy) / (rr * 0.55)) + (fbm(lx * 0.15, ly * 0.15, 9, 3) - 0.5) * 0.5;
          if (q > 1) return 0;
          const top = (ly - cy) / (rr * 0.55);
          return mt(P.pine, face(L(lx, ly), side, (lx - cx) / rr * 0.5, top * 0.8) * 0.9, X, Y, 0.2, 1);
        });
      }
    } else if (p.kind === "crates") {
      // scroll crates stacked: slatted boxes with rope handles and ends of rolled scrolls
      const bw = 0.62 * H * s, bh = 0.42 * H * s;
      const stack: [number, number][] = [[-bw * 0.6, 0], [bw * 0.45, 0], [-bw * 0.05, -bh]];
      for (const [bx, by] of stack) {
        rect(c, bx - bw / 2, by - bh, bx + bw / 2, by, (X, Y, lx, ly) => {
          const u = (lx - bx + bw / 2) / bw, v = (ly - by + bh) / bh;
          const [nx, ny] = bevel(u, v, 0.06, 0.08);
          const slat = ((v * 3) % 1) < 0.08;
          return mt(M.wood, face(L(lx, ly), side, nx, ny) * (slat ? 0.6 : 0.9) + grain(lx, ly, 3, false) * 0.1, X, Y, 0.25, 1);
        });
      }
    } else {
      // a big glazed storage jar with a cloth tied over its mouth
      lathe(c, 0, -1.1 * H * s, 0, (ly) => {
        const t = (ly + 1.1 * H * s) / (1.1 * H * s);
        return (t < 0.1 ? 0.2 : 0.22 + 0.24 * Math.sin(Math.min(1, (t - 0.05) * 1.1) * Math.PI)) * H * s;
      }, (X, Y, u, lx, ly) => {
        const t = (ly + 1.1 * H * s) / (1.1 * H * s);
        if (t < 0.12) return mt(M.paper, cyl(L(lx, ly), u, side) * 0.8, X, Y, 0.2, 1);
        return mt(M.lacq, cyl(L(lx, ly), u, side, 0.3), X, Y, 0.0, 1);
      });
    }
  },
});

// ---------------------------------------------------------------------------
// The back floor's clutter (P3): low furniture along the back wall, the crowd's ground
// ---------------------------------------------------------------------------
export interface ClutterP {
  kind: "bench" | "jars" | "teatable" | "umbrellas" | "plant" | "crates" | "brazier";
  /** Plane px per H. */
  u: number;
  at?: At;
}

export const clutter = definePainter<ClutterP>("hall.clutter", {
  bounds(p) {
    return [-1.4 * p.u, -2.2 * p.u, 1.4 * p.u, 4];
  },
  paint(c, p) {
    const lf = new LitField(HALL_LIGHT, p.at, 10, 0.85);
    const U = p.u;
    const side = clamp(lf.get(0, -U).dx * 1.6, -1, 1);
    const L = (lx: number, ly: number): number => lf.get(lx, ly).k;
    const shadow = (w: number): void => rect(c, -w, -2, w, 1, (X, Y) => (keep(X, Y, 0.6) ? P.umber[5]! : 0));
    if (p.kind === "bench") {
      shadow(1.2 * U);
      rect(c, -1.15 * U, -0.48 * U, 1.15 * U, -0.4 * U, (X, Y, lx, ly) => mt(M.wood, face(L(lx, ly), side, 0, ly < -0.46 * U ? -1 : 0.3), X, Y, 0.2, 1));
      for (const lx0 of [-1.0 * U, 0.88 * U]) rect(c, lx0, -0.4 * U, lx0 + 0.12 * U, 0, (X, Y, lx, ly) => mt(M.wood, face(L(lx, ly), side, -0.3, 0) * 0.8, X, Y, 0.3, 1));
      rect(c, -0.95 * U, -0.16 * U, 0.95 * U, -0.12 * U, (X, Y, lx, ly) => mt(M.wood, face(L(lx, ly), side) * 0.7, X, Y, 0.3, 1));
    } else if (p.kind === "jars") {
      shadow(1.05 * U);
      // 3 distinct sculpted antique Song/Ming storage vessels (Tenmoku cloth-capped tea urn, Longquan celadon-jade
      // baluster jar w/ bronze lip & incised frieze, and squat warm stoneware apothecary jar — zero flat 2-tone blobs!)
      const CELADON = [P.karst[4]!, P.karst[5]!, P.pine[2]!, P.pine[3]!, P.pine[4]!, P.pine[5]!, P.umber[4]!] as const;
      const STONEWARE = [P.timber[1]!, P.timber[2]!, P.timber[3]!, P.timber[4]!, P.timber[5]!, P.timber[6]!, P.umber[5]!] as const;
      const vessels: readonly [number, number, number, "tenmoku" | "celadon" | "stoneware"][] = [
        [-0.50, 1.00, 0.36, "tenmoku"],
        [0.24, 0.78, 0.31, "celadon"],
        [0.76, 0.54, 0.23, "stoneware"],
      ];
      const litDir = side || -0.75;
      for (const [jx, jh, jr, style] of vessels) {
        const cx = jx * U, Hpx = jh * U;
        lathe(c, cx, -Hpx, 0, (ly) => {
          const t = clamp((ly + Hpx) / Hpx, 0, 1);
          if (style === "tenmoku") {
            const prof =
              t < 0.06 ? 0.52 - t * 1.4 :
              t < 0.17 ? 0.44 + ((t - 0.06) / 0.11) * 0.14 :
              t > 0.91 ? 0.62 + (t - 0.91) * 0.8 :
              0.56 + Math.sin(clamp((t - 0.14) / 0.80, 0, 1) * Math.PI) * 0.44;
            return jr * prof * U;
          }
          if (style === "celadon") {
            // Graceful Song baluster silhouette: flared rim -> pinched concave neck -> full rounded shoulder -> tapered foot
            const prof =
              t < 0.07 ? 0.46 - t * 1.6 :
              t < 0.21 ? 0.35 + Math.pow((t - 0.07) / 0.14, 1.5) * 0.20 :
              t > 0.90 ? 0.54 + (t - 0.90) * 0.9 :
              0.52 + Math.sin(clamp((t - 0.17) / 0.77, 0, 1) * Math.PI) * 0.48;
            return jr * prof * U;
          }
          // Squat stoneware apothecary jar with turned wooden lid knob
          const prof =
            t < 0.10 ? 0.28 + t * 1.6 :
            t < 0.18 ? 0.46 :
            t > 0.90 ? 0.58 :
            0.54 + Math.sin(clamp((t - 0.15) / 0.78, 0, 1) * Math.PI) * 0.46;
          return jr * prof * U;
        }, (X, Y, u, lx, ly) => {
          const t = clamp((ly + Hpx) / Hpx, 0, 1);
          // Smooth cylindrical ceramic curve lighting so every vessel reads with 4-5 sculptural steps even in dim corners
          const uLit = u * litDir; // +1 toward light .. -1 shadow side
          const round = clamp(0.46 + uLit * 0.44 + (0.45 - t) * 0.24, 0, 1);
          const lBoost = clamp(L(lx, ly) * 0.45, 0, 0.25);
          const cVal = clamp(round * (0.78 + lBoost), 0.04, 0.96);
          const farEdge = uLit < -0.84;
          if (style === "tenmoku") {
            // Folded aged-parchment cloth cap over mouth tied with a crimson silk cord at the recessed neck
            if (t < 0.125) {
              const fold = Math.sin(u * 10) * 0.09;
              return mt(M.paper, clamp(cVal * 0.72 + fold, 0.12, 0.88), X, Y, 0.22, 0.94, 0.10);
            }
            if (t < 0.165) return mt(M.verm, clamp(cVal * 0.82, 0.16, 0.92), X, Y, 0.16, 0.94, 0.08);
            if (farEdge) return P.umber[5]!;
            if (t > 0.91) return mt(STONEWARE, clamp(cVal * 0.68, 0.14, 0.88), X, Y, 0.28, 0.98, 0.10);
            // Warm glossy Tenmoku mahogany-lacquer glaze transitioning smoothly from lit brown shoulder to deep black-lacquer shadow
            const spec = Math.exp(-Math.pow((uLit - 0.48) / 0.16, 2) - Math.pow((t - 0.34) / 0.14, 2)) * 0.26;
            const rib = Math.abs(t - 0.34) < 0.022 || Math.abs(t - 0.60) < 0.022 ? -0.10 : 0;
            const tenmoku = clamp(cVal * 0.72 + spec + rib, 0.04, 0.92);
            return tenmoku > 0.62
              ? mt(STONEWARE, clamp(tenmoku * 0.76, 0.24, 0.82), X, Y, 0.34, 0.94, 0.10)
              : mt(M.lacq, clamp(tenmoku * 0.88, 0.06, 0.84), X, Y, 0.16, 1, 0.12);
          }
          if (style === "celadon") {
            // Antique bronze mouth lip, gilt neck collar ring & unglazed stoneware foot ring
            if (farEdge) return P.umber[5]!;
            if (t < 0.065 || t > 0.91) return mt(M.bronze, clamp(cVal * 0.84 + (t < 0.065 ? 0.12 : -0.10), 0.14, 0.94), X, Y, 0.14, 0.96, 0.08);
            if (Math.abs(t - 0.205) < 0.026) return mt(M.bronze, clamp(cVal * 0.78, 0.16, 0.90), X, Y, 0.18, 0.96, 0.08);
            // Smooth continuous celadon-jade kiln glaze: soft glowing shoulder bloom -> jade belly -> deep pine shadow
            const spec = Math.exp(-Math.pow((uLit - 0.46) / 0.16, 2) - Math.pow((t - 0.36) / 0.16, 2)) * 0.34;
            const band = t > 0.48 && t < 0.59 && ((Math.floor((u + 1) * 5.5) + Math.floor(t * 24)) & 1) === 0 ? -0.11 : 0;
            const neckSh = t > 0.07 && t < 0.19 ? -0.12 : 0;
            const glaze = clamp(cVal * 0.76 + spec + band + neckSh, 0.06, 0.94);
            return mt(CELADON, glaze, X, Y, 0.20, 0.98, 0.08);
          }
          // Squat stoneware apothecary jar with smooth warm ochre-timber cylindrical glaze
          if (farEdge) return P.umber[5]!;
          if (t < 0.14) return mt(M.wood, clamp(cVal * 0.80, 0.16, 0.90), X, Y, 0.18, 0.94, 0.08);
          if (t > 0.90) return mt(M.lacq, clamp(cVal * 0.56, 0.10, 0.84), X, Y, 0.26, 1, 0.08);
          const spec = Math.exp(-Math.pow((uLit - 0.46) / 0.18, 2) - Math.pow((t - 0.36) / 0.16, 2)) * 0.28;
          const ring = Math.abs(t - 0.42) < 0.028 ? -0.12 : 0;
          return mt(STONEWARE, clamp(cVal * 0.74 + spec + ring, 0.08, 0.92), X, Y, 0.20, 0.96, 0.08);
        });
      }
    } else if (p.kind === "teatable") {
      shadow(1.3 * U);
      rect(c, -0.7 * U, -0.62 * U, 0.7 * U, -0.54 * U, (X, Y, lx, ly) => mt(M.lacq, face(L(lx, ly), side, 0, -0.7), X, Y, 0.1, 1));
      for (const lx0 of [-0.62 * U, 0.54 * U]) rect(c, lx0, -0.54 * U, lx0 + 0.08 * U, 0, (X, Y, lx, ly) => mt(M.lacq, face(L(lx, ly), side), X, Y, 0.1, 1));
      lathe(c, -0.2 * U, -0.9 * U, -0.62 * U, (ly) => 0.14 * U * Math.sin(Math.min(1, (ly + 0.95 * U) / (0.33 * U)) * Math.PI * 0.9), (X, Y, u, lx, ly) => mt(M.paper, cyl(L(lx, ly), u, side), X, Y, 0.1, 0.9));
      for (const cx of [0.15, 0.35]) lathe(c, cx * U, -0.72 * U, -0.62 * U, () => 0.05 * U, (X, Y, u, lx, ly) => mt(M.paper, cyl(L(lx, ly), u, side), X, Y, 0.1, 0.9));
      for (const sx of [-1.15, 1.05]) {
        rect(c, sx * U - 0.18 * U, -0.36 * U, sx * U + 0.18 * U, -0.3 * U, (X, Y, lx, ly) => mt(M.verm, face(L(lx, ly), side, 0, -0.6), X, Y, 0.2, 1));
        rect(c, sx * U - 0.12 * U, -0.3 * U, sx * U + 0.12 * U, 0, (X, Y, lx, ly) => mt(M.lacq, face(L(lx, ly), side), X, Y, 0.2, 1));
      }
    } else if (p.kind === "umbrellas") {
      shadow(0.5 * U);
      const CELADON = [P.karst[4]!, P.karst[5]!, P.pine[2]!, P.pine[3]!, P.pine[4]!, P.pine[5]!, P.umber[4]!] as const;
      lathe(c, 0, -0.75 * U, 0, () => 0.3 * U, (X, Y, u, lx, ly) => {
        const t = (ly + 0.75 * U) / (0.75 * U);
        if (t < 0.08 || t > 0.92) return mt(M.bronze, cyl(L(lx, ly) + 0.12, u, side, 0.2) * 0.78, X, Y, 0.18, 1);
        return mt(CELADON, cyl(L(lx, ly) + 0.12, u, side, 0.2) * 0.78, X, Y, 0.22, 1, 0.12);
      });
      for (const [ux, uh, col] of [[-0.12, 1.8, 0], [0.05, 1.6, 1], [0.18, 1.7, 2]] as const) {
        const ramp = col === 0 ? M.verm : col === 1 ? M.paper : P.moss;
        rect(c, ux * U - 0.06 * U, -uh * U, ux * U + 0.06 * U, -0.6 * U, (X, Y, lx, ly) => {
          const t = (ly + uh * U) / ((uh - 0.6) * U);
          const w = 0.06 * U * (0.4 + 0.6 * Math.min(1, t * 1.5));
          return Math.abs(lx - ux * U) < w ? mt(ramp, face(L(lx, ly), side, (lx - ux * U) / w, 0) * 0.85, X, Y, 0.25, 1) : 0;
        });
      }
    } else if (p.kind === "plant") {
      // Candlelit indoor bronze-rimmed stone planter with deep shadowed imperial jade-pine fronds (ZERO flat bright kelly green!)
      shadow(0.6 * U);
      const CANDLE_PINE = [P.pine[0]!, P.pine[1]!, P.pine[2]!, P.pine[3]!, P.pine[4]!, P.pine[5]!, P.umber[4]!] as const;
      lathe(c, 0, -0.55 * U, 0, (ly) => (0.32 - 0.06 * ((ly + 0.55 * U) / (0.55 * U))) * U, (X, Y, u, lx, ly) => {
        const t = (ly + 0.55 * U) / (0.55 * U);
        if (t < 0.12) return mt(M.bronze, cyl(L(lx, ly), u, side, 0.2) * 0.72, X, Y, 0.22, 1);
        return mt(M.stone, cyl(L(lx, ly), u, side, 0.15) * 0.84, X, Y, 0.32, 1);
      });
      // back shadowed inner fronds first, then graceful arching front fronds with soft lantern tip catchlight
      for (let i = 0; i < 11; i++) {
        const back = i < 5;
        const spread = back ? (i - 2) * 0.42 : (i - 7.5) * 0.32;
        const a = -Math.PI / 2 + spread;
        const len = (back ? 0.85 + 0.28 * hash(i, 2, 7) : 0.96 + 0.34 * hash(i, 1, 3)) * U;
        const droop = back ? 0.28 : 0.44;
        for (let t = 0.06; t < 1; t += 0.035) {
          const lx = Math.cos(a) * len * t + Math.sin(t * 2.6 + i) * 2.2 * Math.sign(spread || 1);
          const ly = -0.54 * U + Math.sin(a) * len * t * (1 - droop * t);
          const w = (back ? 0.055 : 0.065) * U * Math.sin(t * Math.PI);
          const coreDark = t < 0.32 ? -0.26 : 0;
          const tipLift = !back && t > 0.62 && t < 0.90 ? 0.16 : 0;
          const depthSh = back ? -0.24 : 0;
          rect(c, lx - w, ly - 1.2, lx + w, ly + 1.2, (X, Y, px, py) => {
            const isSpine = Math.abs(px - lx) < 0.8 && t < 0.72;
            if (isSpine) return P.pine[5]!;
            const litVal = clamp(face(L(px, py), side, (px - lx) / Math.max(1, w) * 0.4, py < ly ? -0.5 : 0.3) * 0.54 + 0.16 + coreDark + tipLift + depthSh, 0.08, 0.78);
            return mt(CANDLE_PINE, litVal, X, Y, 0.28, 1, 0.14);
          });
        }
      }
    } else if (p.kind === "crates") {
      shadow(1.0 * U);
      for (const [bx, by, bw, bh] of [[-0.45, 0, 0.8, 0.55], [0.45, 0, 0.7, 0.45], [-0.2, -0.55, 0.65, 0.4]] as const) {
        rect(c, (bx - bw / 2) * U, (by - bh) * U, (bx + bw / 2) * U, by * U, (X, Y, lx, ly) => {
          const u = (lx - (bx - bw / 2) * U) / (bw * U), v = (ly - (by - bh) * U) / (bh * U);
          const [nx, ny] = bevel(u, v, 0.05, 0.08);
          return mt(M.wood, face(L(lx, ly), side, nx, ny) * 0.85 + grain(lx, ly, 7, false) * 0.08, X, Y, 0.3, 1);
        });
      }
    } else {
      // a bronze brazier on three legs, embers glowing in it
      shadow(0.6 * U);
      for (const lx0 of [-0.42, 0, 0.38]) rect(c, lx0 * U, -0.4 * U, lx0 * U + 0.06 * U, 0, (X, Y, lx, ly) => mt(M.bronze, face(L(lx, ly), side), X, Y, 0.3, 1));
      lathe(c, 0, -0.75 * U, -0.38 * U, (ly) => 0.5 * U * Math.sin(Math.min(1, (ly + 0.8 * U) / (0.42 * U)) * Math.PI * 0.55 + 0.6), (X, Y, u, lx, ly) => mt(M.bronze, cyl(L(lx, ly), u, side, 0.25), X, Y, 0.15, 1));
      rect(c, -0.4 * U, -0.82 * U, 0.4 * U, -0.74 * U, (X, Y, lx) => (hash(Math.floor(lx), Y, 5) > 0.4 ? tn(M.glow, 0.1 + hash(X, Y, 7) * 0.4, X, Y, 0) : tn(M.dark, 0.6, X, Y, 0)));
    }
  },
});

export { poly };
