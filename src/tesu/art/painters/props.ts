// Things that break (GDK 5.6, Appendix G): crates, jars, a lantern post and its paper
// lantern, drawn as sprite painters so they can be hit, fall and come apart; and "chunk",
// which paints any prop and keeps only one of its broken pieces, so the debris is the prop's
// own pixels. The pieces are irregular cells (jittered nearest-site regions) laid over the
// prop's bounds, the same for a given seed at every density.

import { definePainter, painter, type PaintCtx } from "../painter.ts";
import { P } from "../palette.ts";
import { clamp, hash, tone } from "../raster.ts";

function fill(c: PaintCtx, x0: number, y0: number, x1: number, y1: number, col: (x: number, y: number, u: number, v: number) => number): void {
  const X0 = Math.round(c.X(x0)), X1 = Math.round(c.X(x1)), Y0 = Math.round(c.Y(y0)), Y1 = Math.round(c.Y(y1));
  for (let y = Math.max(Y0, c.buf.oy); y < Math.min(Y1, c.buf.y1); y++) {
    for (let x = Math.max(X0, c.buf.ox); x < Math.min(X1, c.buf.x1); x++) {
      const v = col(x, y, (x - X0 + 0.5) / Math.max(1, X1 - X0), (y - Y0 + 0.5) / Math.max(1, Y1 - Y0));
      if (v) c.buf.set(x, y, v);
    }
  }
}

// --- a crate -------------------------------------------------------------------------------

export interface CrateP {
  /** Width and height, px; anchor at the bottom centre. */
  w?: number;
  h?: number;
}

/** A weathered timber crate with beveled corner boards, plank grain, and wrought-iron corner nails. */
export const crate = definePainter<CrateP>("crate", {
  bounds(p) {
    const w = p.w ?? 40, h = p.h ?? 36;
    return [-w / 2 - 1, -h - 1, w / 2 + 1, 1];
  },
  paint(c, p) {
    const w = p.w ?? 40, h = p.h ?? 36;
    fill(c, -w / 2, -h, w / 2, 0, (x, y, u, v) => {
      if (u < 0.04 || u > 0.96 || v < 0.05 || v > 0.95) return P.umber[5]!;
      const grain = ((hash(Math.floor(x / 3), Math.floor(y / 2), c.seed) - 0.5) * 0.14);
      // iron corner brackets
      if ((u < 0.13 || u > 0.87) && (v < 0.15 || v > 0.85)) return tone(P.lacquer, u < 0.5 ? 0.42 : 0.72, x, y, 0.25);
      // outer frame stiles and rails
      if (u < 0.15 || u > 0.85 || v < 0.16 || v > 0.84) {
        const lit = v < 0.16 ? 0.22 : u < 0.15 ? 0.30 : u > 0.85 ? 0.62 : 0.54;
        return tone(P.timber, Math.min(0.95, Math.max(0.12, lit + grain)), x, y, 0.26);
      }
      // diagonal cross brace
      const d1 = Math.abs((u - 0.15) / 0.7 - (v - 0.16) / 0.68);
      if (d1 < 0.085) return tone(P.timber, Math.min(0.95, Math.max(0.15, (d1 > 0.065 ? 0.72 : 0.36) + grain)), x, y, 0.26);
      // recessed horizontal planks with dark gaps & upper catch-light
      const pv = ((v - 0.16) / 0.68) * 3;
      const frac = pv - Math.floor(pv);
      if (frac < 0.08) return P.umber[5]!;
      const plankShift = (hash(Math.floor(pv), 7, c.seed) - 0.5) * 0.12;
      return tone(P.timber, Math.min(0.95, Math.max(0.24, 0.54 + u * 0.18 + plankShift + grain + (v < 0.22 ? 0.14 : 0))), x, y, 0.26);
    });
  },
});

// --- a jar ----------------------------------------------------------------------------------

export interface JarP {
  h?: number;
  /** Glaze: "celadon" (jade), "ink" (lacquer) or "clay". */
  glaze?: string;
}

/**
 * Hand-thrown Song/Ming Longquan celadon-jade, oil-spot Tenmoku lacquer & kiln-fired stoneware jars:
 * unglazed terracotta foot-ring, sculptural high-shouldered baluster profile with antique-bronze collar,
 * incised wave-band shoulder frieze, silky multi-step cylindrical glaze bloom (ZERO neon cyan blobs!),
 * pleated unbleached cloth cover & braided crimson silk tie cord.
 */
export const jar = definePainter<JarP>("jar", {
  bounds(p) {
    const h = p.h ?? 34;
    return [-h * 0.44 - 2, -h - 3, h * 0.44 + 2, 1];
  },
  paint(c, p) {
    const h = p.h ?? 34;
    const isInk = p.glaze === "ink";
    const isClay = p.glaze === "clay";
    // Authentic Song-dynasty Longquan sage-celadon ("celadon"), oil-spot Tenmoku mahogany-bronze ("ink"), stoneware ("clay")
    const ramp = isInk
      ? [P.bronze[3]!, P.umber[1]!, P.umber[2]!, P.umber[3]!, P.lacquer[3]!, P.lacquer[4]!]
      : isClay
        ? [P.earth[0]!, P.earth[1]!, P.earth[2]!, P.earth[3]!, P.earth[4]!, P.umber[3]!, P.umber[4]!]
        : [P.jade[2]!, P.jade[3]!, P.jade[4]!, P.jade[5]!, P.jade[6]!, P.pine[4]!, P.pine[5]!];
    const shEdge = isInk ? P.lacquer[4]! : isClay ? P.umber[5]! : P.pine[5]!;
    const r = h * 0.38;
    fill(c, -r - 1, -h - 1, r + 1, 1, (x, y) => {
      const ly = c.ly(y + 0.5), lx = c.lx(x + 0.5);
      const t = -ly / h; // 0 at foot .. 1 at top
      if (t < 0 || t > 1.02) return 0;
      const clothCap = t > 0.85;
      const footRing = t < 0.11;
      // graceful Song baluster amphora silhouette: narrow unglazed foot-ring, swelling high shoulder, slender collared neck
      const half = clothCap
        ? r * (0.40 + Math.sin(((1.02 - t) / 0.17) * Math.PI) * 0.07)
        : t > 0.74
          ? r * (0.31 + ((0.85 - t) / 0.11) * 0.24)
          : footRing
            ? r * (0.48 + (t / 0.11) * 0.10)
            : r * (0.52 + 0.48 * Math.pow(Math.sin(Math.min(1, (t + 0.04) / 0.82) * Math.PI), 0.58));
      const adx = Math.abs(lx);
      if (adx > half) return 0;
      const u = lx / Math.max(1, half); // -1 west (sunlit) .. +1 east (shaded)
      if (t < 0.045) return P.umber[5]!;
      if (adx > half - 1.15 && u > 0.06) return shEdge;
      if (adx > half - 1.15 && u < -0.10 && !clothCap && !footRing) return isInk ? P.umber[2]! : isClay ? P.earth[1]! : P.jade[4]!;
      // pleated unbleached linen cloth lid tied over jar mouth
      if (clothCap) {
        if (t > 0.96 && u > 0.18) return P.umber[4]!;
        const pleat = Math.sin(u * 8.5) * 0.09;
        const ct = clamp(0.18 + (u + 1) * 0.24 + (t < 0.90 ? 0.20 : 0) + pleat, 0.06, 0.86);
        return tone(P.paper, ct, x, y, 0.12);
      }
      // braided crimson silk tie cord & carved antique-bronze shoulder collar
      if (t > 0.80 && t <= 0.85) {
        return u < -0.15 ? P.red[3]! : u < 0.45 ? P.red[4]! : P.red[5]!;
      }
      if (t > 0.74 && t <= 0.80) {
        return tone(P.bronze, clamp(0.24 + (u + 1) * 0.34, 0.14, 0.88), x, y, 0.12);
      }
      // unglazed raw stoneware foot ring + subtle bronze trim ring
      if (footRing) {
        if (t > 0.09) return P.umber[4]!;
        return tone(P.earth, clamp(0.44 + u * 0.28 + (0.11 - t) * 1.8, 0.24, 0.92), x, y, 0.12);
      }
      // subtle incised Song double-ring shoulder collar & wave-band frieze (t in 0.56..0.68)
      const inBand = t > 0.57 && t < 0.68;
      const bandRim = Math.abs(t - 0.575) < 0.016 || Math.abs(t - 0.675) < 0.016;
      const waveIncise = inBand && Math.sin(u * 10 + t * 22) > 0.72;
      const frieze = bandRim ? 0.14 : waveIncise ? 0.08 : 0;
      // silky continuous 5-step cylindrical glaze shading (deep Longquan sage-celadon or warm oil-spot Tenmoku!)
      const underNeckSh = t > 0.68 ? (t - 0.68) * 1.8 : 0;
      const rib = Math.sin(t * 26) > 0.74 ? 0.04 : 0;
      const uLit = Math.exp(-Math.pow((u + 0.40) / 0.56, 2)) * 0.46 + (0.5 - u * 0.45) * 0.34;
      const spec = !isClay ? Math.exp(-Math.pow((u + 0.44) / 0.24, 2) - Math.pow((t - 0.56) / 0.16, 2)) : 0;
      const bounce = u > 0.44 && t > 0.14 && t < 0.44 ? -0.09 : 0;
      const shade = clamp(0.88 - uLit * 0.60 - spec * 0.32 + underNeckSh + rib + frieze + bounce + (1 - t) * 0.12, 0.04, 0.96);
      return tone(ramp, shade, x, y, 0.10);
    });
  },
});

// --- a lantern post and a paper lantern -------------------------------------------------------

export interface PostP {
  /** Height of the post, px; its arm reaches `arm` px to the right at the top. */
  h: number;
  arm?: number;
}

/** A weathered timber lantern post on a carved stone plinth, with curved knee brace, bronze collars & iron hook. */
export const lanternpost = definePainter<PostP>("lanternpost", {
  bounds(p) {
    return [-16, -p.h - 16, (p.arm ?? 40) + 14, 2];
  },
  paint(c, p) {
    // Round 74 (W-HUNT-74-06): Carved vermilion-lacquer & bronze imperial temple lantern standard on tiered cool-slate drum plinth!
    const arm = p.arm ?? 40;
    // 1. Two-tier chamfered cool-granite octagonal drum plinth with mossy base & bronze collar socket
    fill(c, -14, -20, 14, 0, (x, y, u, v) => {
      const tier = v < 0.45 ? 0 : 1;
      const pad = tier === 0 ? 0.16 : 0.0;
      if (u < pad || u > 1 - pad) return 0;
      const tu = (u - pad) / Math.max(0.1, 1 - 2 * pad);
      if (tu < 0.08 || tu > 0.92 || v > 0.92 || Math.abs(v - 0.45) < 0.06) return P.karst[8]!;
      if (v < 0.12 || (v > 0.48 && v < 0.56)) return tu < 0.55 ? P.karst[1]! : P.karst[3]!;
      if (v > 0.74 && hash(Math.floor(x / 2), Math.floor(y / 2), c.seed + 5) > 0.64) return P.pine[3]!;
      const grain = (hash(Math.floor(x / 3), Math.floor(y / 3), c.seed + 3) - 0.5) * 0.14;
      return tone(P.karst, Math.min(0.88, Math.max(0.22, (tu < 0.34 ? 0.34 : tu < 0.70 ? 0.52 : 0.72) + grain)), x, y, 0);
    });
    // 2. Sculpted crimson-lacquered shaft with forged bronze base/mid/head collar bands & subtle gold bead trim
    fill(c, -6.5, -p.h - 4, 6.5, -19, (x, y, u, v) => {
      if (u < 0.12 || u > 0.88) return P.umber[5]!;
      const ly = c.ly(y + 0.5);
      const isCollar = Math.abs(ly + 25) < 3.0 || Math.abs(ly + p.h * 0.5) < 2.6 || Math.abs(ly + p.h - 10) < 3.0;
      if (isCollar) {
        if (Math.abs(ly + 25) > 2.2 || Math.abs(ly + p.h - 10) > 2.2) return P.gold[1]!;
        return tone(P.bronze, u < 0.38 ? 0.22 : u < 0.72 ? 0.50 : 0.78, x, y, 0);
      }
      const grain = (hash(Math.floor(x / 2), Math.floor(y / 6), c.seed + 9) - 0.5) * 0.12;
      const eaveShade = v < 0.08 ? 0.16 : 0;
      // Round 83 (W-HUNT-83-04): Aged dark oxblood-lacquer timber matching NB3 `court-lantern-post` (used for break shards!).
      return tone(P.red, Math.min(0.98, Math.max(0.42, (u < 0.36 ? 0.46 : u < 0.70 ? 0.64 : 0.84) + grain + eaveShade)), x, y, 0);
    });
    // 3. Upturned jade-tile & gold-lotus finial cap atop the lantern post
    fill(c, -11, -p.h - 14, 11, -p.h - 3, (x, y, u, v) => {
      const arch = Math.abs(u - 0.5) * 2;
      if (v < 0.30 && arch > 0.28) return 0;
      if (v < 0.55 && arch > 0.65) return 0;
      if (v < 0.30) return P.gold[arch < 0.12 ? 0 : 2]!;
      if (v > 0.84 || arch > 0.90) return P.umber[5]!;
      return tone(P.jade, v < 0.58 ? 0.30 + arch * 0.24 : 0.56 + arch * 0.20, x, y, 0);
    });
    // 4. Carved curved bronze-inlaid cloud-scroll knee brace supporting the horizontal arm
    const bLen = Math.min(24, arm * 0.58);
    fill(c, 5.5, -p.h, 5.5 + bLen, -p.h + bLen, (x, y, u, v) => {
      const curve = u * u + v * v;
      if (curve < 0.48 || curve > 0.88) return 0;
      if (curve < 0.55 || curve > 0.81) return P.umber[5]!;
      return tone(P.bronze, curve < 0.68 ? 0.32 : 0.62, x, y, 0);
    });
    // 5. Carved crimson-and-bronze horizontal crane arm with upturned scroll tip & wrought-iron hanging ring
    fill(c, -5, -p.h - 6.5, arm + 8, -p.h + 0.5, (x, y, u, v) => {
      if (u > 0.92 && v > 0.55) return 0;
      if (v < 0.14 || v > 0.86 || u > 0.95) return P.umber[5]!;
      if (u > 0.82) return tone(P.gold, v < 0.45 ? 0.24 : 0.58, x, y, 0);
      const grain = (hash(Math.floor(x / 5), Math.floor(y / 2), c.seed + 11) - 0.5) * 0.10;
      return tone(P.red, Math.min(0.96, Math.max(0.42, (v < 0.34 ? 0.46 : v < 0.70 ? 0.64 : 0.82) + grain)), x, y, 0);
    });
    fill(c, arm - 1.5, -p.h, arm + 1.5, -p.h + 9, (_x, _y, u) => (u < 0.5 ? P.gold[2]! : P.ink[0]!));
  },
});

export interface PaperLanternP {
  /** Radius, px; anchor at the hook the cord hangs from. */
  r?: number;
}

/** A sculpted imperial crimson paper lantern on a cord: glowing ember core, shaded bamboo ribs, bronze/lacquer caps & tassel. */
export const paperlantern = definePainter<PaperLanternP>("paperlantern", {
  bounds(p) {
    const r = p.r ?? 14;
    return [-r - 3, -1, r + 3, r * 2.8 + 18];
  },
  paint(c, p) {
    const r = p.r ?? 14;
    const cy = 8 + r * 1.15;
    const rx = r, ry = r * 1.12;
    // iron cord + bronze suspension ring
    fill(c, -1, 0, 1, 8, () => P.ink[0]!);
    fill(c, -r * 0.54, 6, r * 0.54, 10, (x, y, u, v) => {
      if (v < 0.22 || v > 0.82 || u < 0.08 || u > 0.92) return P.umber[5]!;
      return v < 0.55 ? tone(P.bronze, u < 0.4 ? 0.22 : 0.58, x, y, 0.22) : tone(P.lacquer, 0.58, x, y, 0.22);
    });
    // ribbed imperial lantern globe: crisp dark outline, curved bamboo meridian ribs, warm ember core, deep oxblood shadow
    fill(c, -rx - 1, cy - ry - 1, rx + 1, cy + ry + 1, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const du = lx / rx, dv = (ly - cy) / ry;
      const d2 = du * du + dv * dv;
      if (d2 > 1.0) return 0;
      const edge = Math.sqrt(d2);
      if (edge > 0.90) return P.umber[5]!;
      // dark lacquer top & bottom cap rings seated onto the globe
      if (Math.abs(dv) > 0.82) return dv < 0 ? (du < 0.2 ? P.bronze[2]! : P.lacquer[3]!) : P.lacquer[3]!;
      // curved vertical bamboo ribs + horizontal hoop lines
      const ribU = du / Math.max(0.25, Math.sqrt(1 - dv * dv));
      const vRib = Math.abs(Math.abs(ribU) - 0.38) < 0.07 || Math.abs(Math.abs(ribU) - 0.74) < 0.06;
      const hRib = Math.abs((((dv + 1) * 3.5) % 1) - 0.5) < 0.06;
      const core = Math.hypot((du + 0.16) * 1.15, dv * 1.05);
      if (vRib) return core < 0.45 ? P.red[4]! : P.umber[4]!;
      // warm glowing candle core fading through aged crimson to deep oxblood on the shaded east rim
      if (core < 0.34) return tone(P.ember, Math.min(0.95, core * 2.1 + (hRib ? 0.18 : 0)), x, y, 0.24);
      const t = Math.min(1, Math.max(0.35, 0.42 + (du + 0.25) * 0.36 + Math.abs(dv) * 0.22 + (hRib ? 0.12 : 0)));
      if (t > 0.94) return tone(P.umber, 0.62, x, y, 0.22);
      return tone(P.red, t, x, y, 0.24);
    });
    // bottom dark lacquer collar + bronze bead + braided crimson tassel
    fill(c, -r * 0.48, cy + ry * 0.86, r * 0.48, cy + ry * 1.06, (x, y, u, v) => {
      if (u < 0.1 || u > 0.9 || v > 0.8) return P.umber[5]!;
      return v < 0.45 ? tone(P.lacquer, 0.55, x, y, 0.22) : tone(P.bronze, u < 0.45 ? 0.26 : 0.62, x, y, 0.22);
    });
    fill(c, -2.5, cy + ry * 1.06, 2.5, cy + ry * 1.06 + 11, (x, y, u, v) => {
      if (v < 0.22) return P.bronze[2]!;
      if (Math.abs(u - 0.5) > 0.22 + v * 0.28) return 0;
      return tone(P.red, u < 0.45 ? 0.68 : 0.92, x, y, 0.22);
    });
  },
});

// --- broken pieces --------------------------------------------------------------------------

export interface ChunkP {
  /** The prop's painter and params. */
  of: string;
  op: Record<string, unknown>;
  /** Which piece, of how many, cut with which seed. */
  i: number;
  n: number;
  cut: number;
}

/** The piece (0..n-1) a level-1 point of a prop's bounds belongs to: jittered nearest site. */
export function pieceOf(lx: number, ly: number, b: [number, number, number, number], n: number, cut: number): number {
  const [x0, y0, x1, y1] = b;
  const w = x1 - x0, h = y1 - y0;
  let best = 0, bd = Infinity;
  // sites spread along the longer side (a post breaks into stacked lengths, a beam into
  // spans), scattered across the shorter one
  const tall = h >= w;
  for (let i = 0; i < n; i++) {
    const along = (i + 0.5 + 0.35 * hash(i, 1, cut)) / n, across = 0.5 + 0.4 * hash(i, 2, cut);
    const sx = x0 + w * (tall ? across : along), sy = y0 + h * (tall ? along : across);
    // a little noise in the distance makes the break lines ragged
    const d = Math.hypot(lx - sx, ly - sy) + 3 * hash(Math.floor(lx / 3), Math.floor(ly / 3), cut + i);
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

/** One broken piece of a prop: the prop painted whole, everything but the piece cleared. */
export const chunk = definePainter<ChunkP>("chunk", {
  bounds(p) {
    return painter(p.of).bounds(p.op);
  },
  paint(c, p) {
    const pt = painter(p.of);
    pt.paint(c, p.op);
    const b = pt.bounds(p.op);
    const buf = c.buf;
    for (let y = 0; y < buf.h; y++) {
      for (let x = 0; x < buf.w; x++) {
        const k = y * buf.w + x;
        if (!buf.px[k]) continue;
        const lx = c.lx(buf.ox + x + 0.5), ly = c.ly(buf.oy + y + 0.5);
        if (pieceOf(lx, ly, b, p.n, p.cut) !== p.i) buf.px[k] = 0;
      }
    }
  },
});
