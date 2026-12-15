// Distance: far snow ranges (P1), karst towers (P2), pine ridges (P3) and cloud banks (P0).
// Painted at full contrast; the plane shader fades them toward the band's haze, so each
// farther plane is paler with the same ramps.

import { definePainter } from "../painter.ts";
import { P } from "../palette.ts";
import { bayer4, clamp, fbm, fbm1, hash, hash1, rng, tone, vnoise, vnoise1 } from "../raster.ts";
import { faceCached, prepFace } from "../library/opening/face.ts";

// ---------------------------------------------------------------------------
// Far ranges: a ridge line of peaks, lit flanks facing the morning sun (upper left),
// shadowed flanks, gullies, and snow above a ragged line.
// ---------------------------------------------------------------------------
export interface RangeP {
  /** Width, level-1 px; the anchor is the left end of the base line. */
  w: number;
  /** Tallest peak, px above the base. */
  h: number;
  /** Peaks across the width. */
  peaks?: number;
  /** Snow line as a share of the tallest peak (1 = none). */
  snow?: number;
  /** Ramp: "range" (blue-grey, far) or "karst" (pale, nearer). */
  ramp?: "range" | "karst";
}

interface Peak { cx: number; hw: number; h: number }

function peaksOf(p: RangeP, seed: number): Peak[] {
  const r = rng(seed);
  const n = p.peaks ?? Math.max(2, Math.round(p.w / 260));
  const out: Peak[] = [];
  for (let i = 0; i < n; i++) {
    const cx = ((i + 0.2 + 0.6 * r()) / n) * p.w;
    const hh = p.h * (0.45 + 0.55 * r()) * (i === Math.floor(n / 2) ? 1 : 0.85);
    out.push({ cx, hw: hh * (1.3 + r() * 0.9), h: hh });
  }
  return out;
}

export const range = definePainter<RangeP>("range", {
  bounds(p) {
    return [-p.h * 2, -p.h - 4, p.w + p.h * 2, 2];
  },
  paint(c, p) {
    const b = c.buf, d = c.d;
    const body = p.ramp === "karst" ? P.karst : P.range;
    const snowFrac = p.snow ?? 0.62;
    // peaks back to front: the tallest first, lower (nearer) ones overlap them
    const peaks = peaksOf(p, c.seed).sort((a, q) => q.h - a.h);
    peaks.forEach((pk, i) => {
      const seed = c.seed + i * 131;
      const heightAt = (lx: number): number => {
        const t = 1 - Math.abs(lx - pk.cx) / pk.hw;
        if (t <= 0) return 0;
        return pk.h * Math.pow(t, 1.2) * (0.94 + 0.12 * fbm1(lx / 31, seed, 3));
      };
      const xa = Math.max(b.ox, Math.floor(c.X(pk.cx - pk.hw))), xb = Math.min(b.x1, Math.ceil(c.X(pk.cx + pk.hw)));
      for (let x = xa; x < xb; x++) {
        const lx = c.lx(x + 0.5);
        const hh = heightAt(lx);
        if (hh <= 0) continue;
        const topY = Math.ceil(c.Y(-hh));
        const baseY = Math.floor(c.Y(0));
        for (let y = Math.max(topY, b.oy); y < Math.min(baseY, b.y1); y++) {
          const above = -c.ly(y + 0.5);
          const down = pk.h - above;
          const spine = pk.cx + down * 0.42 + (vnoise1(above / 17, seed) - 0.5) * 18;
          const lit = lx < spine;
          let gully = false;
          if (d >= 0.25) {
            const rib = pk.cx - down * 0.55 + (vnoise1(above / 13, seed + 7) - 0.5) * 12;
            if (Math.abs(lx - rib) < 0.8 / d && down > pk.h * 0.12) gully = true;
            const gl = pk.cx + down * 1.05 + (vnoise1(above / 11, seed + 9) - 0.5) * 16;
            if (!lit && Math.abs(lx - gl) < 0.7 / d && down > pk.h * 0.2) gully = true;
          }
          const snowLine = pk.h * snowFrac - (vnoise1(lx / 9, seed + 3) - 0.5) * p.h * 0.1 - Math.abs(Math.sin(lx / 11 + seed)) * p.h * 0.07;
          const outline = y === topY;
          if (above > snowLine && snowFrac < 1) {
            let t = lit ? 0.02 : 0.42;
            if (gully) t += 0.25;
            if (outline) t = lit ? 0.12 : 0.5;
            b.set(x, y, tone(P.snow, clamp(t, 0, 1), x, y, 0.3));
            continue;
          }
          let t = lit ? 0.28 : 0.62;
          if (gully) t += 0.15;
          const foot = p.h * 0.16;
          if (above < foot) t -= 0.3 * (1 - above / foot);
          if (outline) t = lit ? 0.45 : 0.75;
          b.set(x, y, tone(body, clamp(t, 0, 1), x, y, 0.5));
        }
      }
    });
  },
});

// ---------------------------------------------------------------------------
// Karst towers (Guilin, Zhangjiajie): steep rounded columns with green crowns and ledges.
// ---------------------------------------------------------------------------
export interface TowersP {
  /** Towers: [x (centre), width, height] in level-1 px from the anchor; base at y 0. */
  t: [number, number, number][];
  /** Green on the crowns and ledges, 0..1. */
  green?: number;
}

export const towers = definePainter<TowersP>("towers", {
  bounds(p) {
    let x0 = Infinity, x1 = -Infinity, y0 = 0;
    for (const [x, w, h] of p.t) {
      x0 = Math.min(x0, x - w); x1 = Math.max(x1, x + w); y0 = Math.min(y0, -h);
    }
    return [x0 - 4, y0 - 24, x1 + 4, 4];
  },
  paint(c, p) {
    const b = c.buf, d = c.d;
    const green = p.green ?? 0.7;
    const order = p.t.map((t, i) => ({ t, i })).sort((a, q) => q.t[2] - a.t[2]);
    for (const { t: [cx0, w, h], i } of order) {
      const seed = c.seed + i * 977;
      const half = w / 2;
      const lean = (hash(i, 1, seed) - 0.5) * 0.3;
      // left and right edges wander on their own; the crown is lumpy
      const centre = (above: number): number => cx0 + lean * above * 0.25 + (vnoise1(above / 47, seed + 2) - 0.5) * half * 0.25;
      const edgeL = (above: number): number => {
        const u = above / h;
        const crown = u > 0.74 ? Math.sqrt(Math.max(0, 1 - ((u - 0.74) / 0.26) ** 2)) : 1;
        return half * crown * (0.9 + 0.22 * vnoise1(above / 19, seed + 3)) * (u < 0.05 ? 1 + (0.05 - u) * 3 : 1);
      };
      const edgeR = (above: number): number => {
        const u = above / h;
        const crown = u > 0.7 ? Math.sqrt(Math.max(0, 1 - ((u - 0.7) / 0.3) ** 2)) : 1;
        return half * crown * (0.88 + 0.22 * vnoise1(above / 17, seed + 5)) * (u < 0.05 ? 1 + (0.05 - u) * 3 : 1);
      };
      const yTop = Math.floor(c.Y(-h)), yBase = Math.ceil(c.Y(0));
      for (let y = Math.max(yTop, b.oy); y < Math.min(yBase, b.y1); y++) {
        const above = -c.ly(y + 0.5);
        if (above > h || above < 0) continue;
        const m = centre(above), hl = edgeL(above), hr = edgeR(above);
        if (hl + hr <= 0) continue;
        const xa = Math.max(b.ox, Math.ceil(c.X(m - hl) - 0.5)), xb = Math.min(b.x1 - 1, Math.floor(c.X(m + hr) - 0.5));
        const up = above + 1.5 / d;
        const mU = centre(up), lU = edgeL(up), rU = edgeR(up);
        for (let x = xa; x <= xb; x++) {
          const lx = c.lx(x + 0.5);
          const u = lx < m ? (lx - m) / hl : (lx - m) / hr; // -1 .. 1 across
          const edge = x === xa || x === xb;
          const topEdge = up > h || lx < mU - lU || lx > mU + rU;
          // vegetation drapes down from the crown and from ledges
          const drape = vnoise(lx / 7, above / 26, seed + 9) + (above / h) * 0.55 - 0.15;
          const ledge = vnoise(lx / 16, above / 7, seed + 11);
          const veg = green > 0 && (drape > 1.02 - 0.45 * green || ledge > 1 - 0.14 * green);
          if (veg) {
            let t = topEdge ? 0.25 : u < -0.2 ? 0.42 : u < 0.45 ? 0.6 : 0.78;
            if (edge) t = 0.92;
            b.set(x, y, tone(P.moss, clamp(t + (hash(x >> 1, y >> 1, seed) - 0.5) * 0.14, 0, 1), x, y, 0.45));
            continue;
          }
          let t = 0.12 + 0.62 * clamp((u + 1) / 2, 0, 1) ** 1.3;
          const stria = vnoise(lx / 2.4, above / 38, seed + 3);
          if (d >= 0.25 && stria > 0.7) t += 0.12;
          if (above < h * 0.07) t += 0.1;
          if (edge) t = u < 0 ? 0.5 : 0.9;
          b.set(x, y, tone(P.karst, clamp(t, 0, 1), x, y, 0.5));
        }
      }
    }
  },
});

// ---------------------------------------------------------------------------
// A forested ridge: a rolling hill line with pines standing on it (P3, P2).
// ---------------------------------------------------------------------------
export interface RidgeP {
  w: number;
  /** Hill height range, level-1 px. */
  h: number;
  /** Pines per 100 px. */
  pines?: number;
  /** Pine height, level-1 px. */
  pineH?: number;
  /** "pine" (dark green) or "moss" (bright meadow). */
  kind?: "pine" | "moss";
}

function pineSilhouette(dx: number, above: number, h: number, seed: number): boolean {
  // tiers of drooping boughs: width shrinks toward the top, notched every tier
  if (above < 0 || above > h) return false;
  const u = above / h;
  const tiers = 5;
  const k = (u * tiers) % 1;
  const base = (1 - u) * h * 0.34 + 1;
  const half = base * (0.55 + 0.45 * (1 - k)) * (0.85 + 0.3 * hash1(Math.floor(u * tiers), seed));
  if (Math.abs(dx) < 1.2 && above < h * 0.18) return true; // trunk
  return Math.abs(dx) <= half;
}

export const ridgeline = definePainter<RidgeP>("ridgeline", {
  bounds(p) {
    return [-4, -p.h - (p.pineH ?? 40) - 4, p.w + 4, 4];
  },
  paint(c, p) {
    const b = c.buf, d = c.d;
    const seed = c.seed;
    const kind = p.kind ?? "pine";
    const taper = (lx: number): number => Math.min(1, lx / (p.w * 0.12), (p.w - lx) / (p.w * 0.12));
    const hillAt = (lx: number): number => p.h * (0.35 + 0.65 * fbm1(lx / 160, seed, 3)) * Math.max(0, taper(lx));
    const x0 = Math.max(b.ox, Math.floor(c.X(0))), x1 = Math.min(b.x1, Math.ceil(c.X(p.w)));
    // the hill body
    for (let x = x0; x < x1; x++) {
      const lx = c.lx(x + 0.5);
      const hh = hillAt(lx);
      const top = Math.ceil(c.Y(-hh));
      for (let y = Math.max(top, b.oy); y < Math.min(Math.ceil(c.Y(0)), b.y1); y++) {
        const above = -c.ly(y + 0.5);
        let t = 0.35 + 0.35 * (1 - above / Math.max(1, hh)) + (vnoise(lx / 9, above / 6, seed + 3) - 0.5) * 0.25;
        if (y === top) t = 0.15;
        b.set(x, y, tone(kind === "pine" ? P.pine : P.moss, clamp(t, 0, 1), x, y, 0.5));
      }
    }
    // pines along it
    const per = p.pines ?? 3;
    const ph = p.pineH ?? 40;
    if (kind === "pine" && per > 0 && d >= 0.125) {
      const r = rng(seed + 101);
      const n = Math.round((p.w / 100) * per);
      for (let i = 0; i < n; i++) {
        const tx = r() * p.w;
        const th = ph * (0.55 + 0.6 * r()) * Math.max(0, Math.min(1, taper(tx) * 1.5 - 0.2));
        if (th < 6) continue;
        const tSeed = Math.floor(r() * 1e6);
        const baseY = -hillAt(tx) + 2;
        const X0 = Math.floor(c.X(tx - th * 0.4)), X1 = Math.ceil(c.X(tx + th * 0.4));
        const Y0 = Math.floor(c.Y(baseY - th)), Y1 = Math.ceil(c.Y(baseY));
        if (!b.touches(X0, Y0, X1, Y1)) continue;
        for (let y = Y0; y < Y1; y++) {
          for (let x = X0; x < X1; x++) {
            const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
            const dx = lx - tx, above = baseY - ly;
            if (!pineSilhouette(dx, above, th, tSeed)) continue;
            const lit = dx < -th * 0.06;
            const t = lit ? 0.25 + 0.2 * hash(x, y, tSeed) : 0.62 + 0.25 * hash(x, y, tSeed);
            b.set(x, y, tone(P.pine, clamp(t, 0, 1), x, y, 0.4));
          }
        }
      }
    }
  },
});

// ---------------------------------------------------------------------------
// Cloud banks: flat bottoms, heaped tops, lit from above.
// ---------------------------------------------------------------------------
export interface CloudP {
  w: number;
  h: number;
}

export const cloud = definePainter<CloudP>("cloud", {
  bounds(p) {
    return [-p.h, -p.h * 1.1, p.w + p.h, 2];
  },
  paint(c, p) {
    const b = c.buf;
    const r = rng(c.seed);
    const puffs: [number, number, number][] = [];
    const n = Math.max(3, Math.round(p.w / (p.h * 0.7)));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const bulge = Math.sin(t * Math.PI);
      const rad = p.h * (0.35 + 0.5 * bulge * (0.6 + 0.6 * r()));
      puffs.push([t * p.w, -rad * 0.55, rad]);
    }
    const X0 = Math.floor(c.X(-p.h)), X1 = Math.ceil(c.X(p.w + p.h));
    const Y0 = Math.floor(c.Y(-p.h * 1.1)), Y1 = Math.ceil(c.Y(0));
    for (let y = Math.max(Y0, b.oy); y < Math.min(Y1, b.y1); y++) {
      for (let x = Math.max(X0, b.ox); x < Math.min(X1, b.x1); x++) {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        let inside = 0, lit = 0;
        for (const [px, py, pr] of puffs) {
          const dx = lx - px, dy = ly - py;
          const q = (dx * dx + dy * dy) / (pr * pr);
          if (q < 1) {
            inside = 1;
            // lit from above: the top of each puff is brighter
            lit = Math.max(lit, (-dy / pr) * 0.5 + 0.5 - q * 0.25);
          }
        }
        if (!inside || ly > 0) continue;
        const bottom = ly > -p.h * 0.12;
        const t = bottom ? 0.75 : 0.6 - lit * 0.6;
        b.set(x, y, tone(P.cloud, clamp(t, 0, 1), x, y, 0.5));
      }
    }
  },
});

// ---------------------------------------------------------------------------
// A great cliff wall strung with thin falls (Shiraito's backdrop): pale wet karst with
// vertical runnels, moss on the ledges, white threads pouring from the lip.
// ---------------------------------------------------------------------------
export interface CliffWallP {
  /** Width and height, level-1 px; the anchor is the left end of the lip. */
  w: number;
  h: number;
  /** Lip heights: [x, y] offsets along the top (x from 0 to w, y px; negative is higher). */
  lip?: number[];
  /** Falls per 100 px of lip. */
  falls?: number;
  /** Animated periodic 4-frame waterfall flow overlay only (compact sprite over static cliffwall). */
  flowOnly?: boolean;
  /** Seed of the underlying cliffwall piece so animated water ribbons match exact cascade paths. */
  wallSeed?: number;
  /** Sub-window bounds in cliffwall-local px when flowOnly is true. */
  x0?: number;
  x1?: number;
  y0?: number;
  y1?: number;
  /**
   * (critic r6 #5) The window's top / bottom edge meets another flow band's (a band over the falls' tops, painted only
   * when it is in a frame): no fade there, so the two join without a line.
   */
  joinTop?: boolean;
  joinBottom?: boolean;
  /** Optional diagonal shear line [x0, y0, x1, y1] (cliffwall-local px) where cascades erupt in crisp billowing spray plumes. */
  sprayLine?: [number, number, number, number];
  /** Optional [x0, x1] exclusion bands (cliffwall-local px) leaving bare misty rock behind foreground features (e.g. millwheel spill-off). */
  skipX?: [number, number][];
  /** Optional [x0, x1, y0, y1] recessed wet-slate grotto alcove (cliffwall-local px) carving deep 3D shadow behind Shiraito plaza/Mizuha. */
  alcove?: [number, number, number, number];
  frame?: number;
}

function lipAt(p: CliffWallP, x: number): number {
  const l = p.lip;
  if (!l || l.length < 4) return 0;
  if (x <= l[0]!) return l[1]!;
  for (let i = 2; i < l.length; i += 2) {
    if (l[i]! >= x) {
      const t = (x - l[i - 2]!) / Math.max(1e-6, l[i]! - l[i - 2]!);
      return l[i - 1]! + (l[i + 1]! - l[i - 1]!) * t;
    }
  }
  return l[l.length - 1]!;
}

interface FallDesc {
  x: number;
  w: number;
  startY: number;   // fraction of p.h where trickle emerges (0 = lip, >0 = rock cleft)
  endY: number;     // fraction of p.h where fall dissolves into mist
  tierY: number;    // upper rocky ledge shelf breaking fall into a misty plunge tier
  tierY2: number;   // secondary lower rock shelf creating multi-tier cascade silhouette
  strands: number;
  fseed: number;
}

const FALLS_CACHE = new Map<string, FallDesc[]>();

function fallsOf(p: CliffWallP, seed: number): FallDesc[] {
  const per = p.falls ?? 1.4;
  const skipKey = p.skipX ? p.skipX.map((s) => `${s[0]}:${s[1]}`).join(",") : "";
  const key = `${seed}|${p.w}|${p.h}|${per}|${skipKey}`;
  const hit = FALLS_CACHE.get(key);
  if (hit) return hit;
  // Organic clustered Shanshui waterfalls (broad primary misty curtains + paired narrow mossy
  // trickles + wide bare craggy cliff walls between groups — NEVER uniform barcode stripes!)
  const r = rng(seed + 5);
  const falls: FallDesc[] = [];
  const skipX = p.skipX;
  const isSkipped = (fx: number): boolean =>
    skipX !== undefined && skipX.some(([a, q]) => fx >= a && fx <= q);
  // Wide natural spacing (260..520 px between major waterfall clusters)
  const stepBase = Math.max(240, 320 / Math.max(0.4, per));
  for (let cx = 95; cx < p.w - 95; ) {
    cx += stepBase * (0.62 + 0.92 * r());
    if (cx >= p.w - 70) break;
    const majorW = 24 + Math.floor(r() * 24);
    const tierY = 0.28 + 0.34 * r();
    const endY = 0.88 + 0.14 * r();
    const fseed = Math.floor(r() * 1e5);
    const tierY2 = Math.min(0.76, tierY + 0.18 + 0.14 * hash1(fseed, 71));
    if (!isSkipped(cx)) {
      falls.push({
        x: cx, w: majorW, startY: 0, endY, tierY, tierY2,
        strands: majorW > 34 ? 4 : 3, fseed,
      });
    }
    // 1-2 delicate flanking silver trickles emerging from mossy rock clefts near the main veil
    const nSide = r() < 0.65 ? 1 : 2;
    for (let k = 0; k < nSide; k++) {
      const side = k === 0 ? (r() < 0.5 ? -1 : 1) : -1;
      const off = side * (majorW * 0.9 + 26 + r() * 58);
      if (cx + off < 24 || cx + off > p.w - 24) continue;
      const sw = 3.5 + r() * 5.5;
      const sStart = r() < 0.45 ? 0 : 0.12 + 0.30 * r();
      const sEnd = 0.58 + 0.36 * r();
      const sTier = 0.45 + 0.3 * r();
      const sSeed = Math.floor(r() * 1e5);
      if (!isSkipped(cx + off)) {
        falls.push({
          x: cx + off, w: sw, startY: sStart, endY: sEnd, tierY: sTier,
          tierY2: Math.min(0.82, sTier + 0.20), strands: 1, fseed: sSeed,
        });
      }
    }
  }
  if (FALLS_CACHE.size > 64) FALLS_CACHE.clear();
  FALLS_CACHE.set(key, falls);
  return falls;
}

/** Bit-exact scanline-cached 2D vnoise sampler (caches cell corners across horizontal pixels). */
interface RowNoise {
  yi: number;
  fy: number;
  xi: number;
  a: number;
  ba: number;
  ca: number;
  abcd: number;
}
function makeRowNoise(): RowNoise {
  return { yi: -2147483648, fy: 0, xi: -2147483648, a: 0, ba: 0, ca: 0, abcd: 0 };
}
function setRowNoiseY(rn: RowNoise, ny: number): void {
  const yi = Math.floor(ny);
  const t = ny - yi;
  rn.yi = yi;
  rn.fy = t * t * (3 - 2 * t);
  rn.xi = -2147483648;
}
function sampleRowNoise(rn: RowNoise, nx: number, seed: number): number {
  const xi = Math.floor(nx);
  if (xi !== rn.xi) {
    rn.xi = xi;
    const yi = rn.yi;
    const a = hash(xi, yi, seed);
    const b = hash(xi + 1, yi, seed);
    const c = hash(xi, yi + 1, seed);
    const d = hash(xi + 1, yi + 1, seed);
    rn.a = a; rn.ba = b - a; rn.ca = c - a; rn.abcd = a - b - c + d;
  }
  const u = nx - xi;
  const fx = u * u * (3 - 2 * u);
  return rn.a + rn.ba * fx + rn.ca * rn.fy + rn.abcd * fx * rn.fy;
}

/** Seed offset of a flow loop's second crossfaded field (critic r7 #10). */
const FLOW_B = 5003;

export const cliffwall = definePainter<CliffWallP>("cliffwall", {
  bounds(p) {
    if (p.flowOnly) return [(p.x0 ?? 0) - 2, (p.y0 ?? 0) - 2, (p.x1 ?? p.w) + 2, (p.y1 ?? p.h) + 2];
    let mn = 0;
    for (let i = 1; i < (p.lip?.length ?? 0); i += 2) mn = Math.min(mn, p.lip![i]!);
    return [-2, mn - 10, p.w + 2, p.h + 2];
  },
  paint(c, p) {
    const b = c.buf, d = c.d, seed = p.wallSeed ?? c.seed;
    const falls = fallsOf(p, seed);
    // (critic r7 #10: "the falls only flip between two dash patterns in place ... nothing travels downward") the two
    // crossfaded fields of the loop are different noise (FLOW_B): with one field for both, frame 2 (A scrolled half a
    // loop) was frame 0 (B scrolled half a loop) and frame 3 was frame 1, a two-frame flicker; now each field runs
    // down a quarter loop a frame, fading in behind the other and out before it wraps
    // Compact periodic 4-frame animated waterfall flow overlay (paints ONLY moving downward water
    // ribbons & breathing tier-shelf mist puffs across [x0..x1, y0..y1] — 0 loop-wrap pop!)
    if (p.flowOnly) {
      const fx0 = p.x0 ?? 0, fx1 = p.x1 ?? p.w, fy0 = p.y0 ?? 0, fy1 = p.y1 ?? p.h;
      const fIdx = (p.frame ?? 0) & 3;
      const pfA = fIdx / 4, pfB = ((fIdx + 2) & 3) / 4;
      const wA = 0.5 - 0.5 * Math.cos(pfA * Math.PI * 2);
      const wB = 1 - wA;
      const hasA = wA > 1e-9, hasB = wB > 1e-9;
      const ang = pfA * Math.PI * 2;
      const sinAng28 = Math.sin(ang) * 2.8;
      const cosAng18 = Math.cos(ang) * 0.18;
      const sLine = p.sprayLine;
      const localFalls = falls.filter((f) => f.x + f.w * 2.8 + 84 >= fx0 && f.x - f.w * 2.8 - 84 <= fx1);
      const X0 = Math.max(b.ox, Math.floor(c.X(fx0))), X1 = Math.min(b.x1, Math.ceil(c.X(fx1)));
      const Y0 = Math.max(b.oy, Math.floor(c.Y(fy0))), Y1 = Math.min(b.y1, Math.ceil(c.Y(fy1)));
      if (X0 >= X1 || Y0 >= Y1 || !localFalls.length) return;
      const nCols = X1 - X0;
      const lx0 = c.lx(X0 + 0.5), lxStep = c.lx(X0 + 1.5) - lx0;
      const topCol = new Float64Array(nCols);
      const capHCol = new Float64Array(nCols);
      const xEdgeCol = new Float64Array(nCols);
      for (let i = 0; i < nCols; i++) {
        const lx = lx0 + i * lxStep;
        topCol[i] = lipAt(p, lx) + (vnoise1(lx / 13, seed) - 0.5) * 6;
        capHCol[i] = 8 + 6 * vnoise1(lx / 8, seed + 9);
        xEdgeCol[i] = clamp((lx - fx0) / 14, 0, 1) * clamp((fx1 - lx) / 14, 0, 1);
      }
      const invPh = 1 / Math.max(1, p.h);
      const rnFA0 = makeRowNoise(), rnFA1 = makeRowNoise(), rnFB0 = makeRowNoise(), rnFB1 = makeRowNoise();
      const rnWA0 = makeRowNoise(), rnWA1 = makeRowNoise(), rnWB0 = makeRowNoise(), rnWB1 = makeRowNoise();
      // Iterate falls back-to-front so earlier falls overwrite later falls — 100% bit-exact same
      // precedence as first-match break, while skipping ~85% of empty columns & zero-weight crossfade terms!
      for (let fi = localFalls.length - 1; fi >= 0; fi--) {
        const f = localFalls[fi]!;
        const maxReach = f.w * 1.45 + 34;
        const hasShear = !!(sLine && f.w >= 14 && f.x >= sLine[0] - 40 && f.x <= sLine[2] + 40);
        const sy = hasShear ? sLine![1] + clamp((f.x - sLine![0]) / Math.max(1, sLine![2] - sLine![0]), 0, 1) * (sLine![3] - sLine![1]) : 0;
        const plumeR = f.w * 0.88 + 18;
        const fallReach = Math.max(maxReach, hasShear ? plumeR + 40 : 0);
        const fX0 = Math.max(X0, Math.floor(c.X(f.x - fallReach)));
        const fX1 = Math.min(X1, Math.ceil(c.X(f.x + fallReach)));
        if (fX0 >= fX1) continue;
        const startPx = f.startY * p.h;
        const endPx = f.endY * p.h;
        const invEndPx = 1 / Math.max(1, endPx);
        const tierPx = f.tierY * p.h;
        const tierPx2 = f.tierY2 * p.h;
        const tierShift = (hash1(f.fseed, 73) - 0.5) * 9;
        const fx03 = f.x * 0.03;
        const isBroad = f.w > 18;
        for (let y = Y0; y < Y1; y++) {
          const ly = c.ly(y + 0.5);
          const yEdge = (p.joinTop ? 1 : clamp((ly - fy0) / 22, 0, 1)) * (p.joinBottom ? 1 : clamp((fy1 - ly) / 22, 0, 1));
          if (yEdge <= 0) continue;
          const dyS = hasShear ? sy - ly : 0;
          const inShearBand = hasShear && dyS > -72 && dyS < 96;
          if (hasA) {
            const fyA = (ly - pfA * 60) / 24;
            setRowNoiseY(rnFA0, fyA); setRowNoiseY(rnFA1, fyA * 2.03);
            if (inShearBand) { const wyA = (ly + pfA * 30) / 11; setRowNoiseY(rnWA0, wyA); setRowNoiseY(rnWA1, wyA * 2.03); }
          }
          if (hasB) {
            const fyB = (ly - pfB * 60) / 24;
            setRowNoiseY(rnFB0, fyB); setRowNoiseY(rnFB1, fyB * 2.03);
            if (inShearBand) { const wyB = (ly + pfB * 30) / 11; setRowNoiseY(rnWB0, wyB); setRowNoiseY(rnWB1, wyB * 2.03); }
          }
          for (let x = fX0; x < fX1; x++) {
            const ix = x - X0;
            const xEdge = xEdgeCol[ix]!;
            if (xEdge <= 0) continue;
            const lx = lx0 + ix * lxStep;
            const top = topCol[ix]!;
            const below = ly - top;
            if (below < capHCol[ix]!) continue;
            const vFrac = clamp(below * invPh, 0, 1);
            let shearSpray = 0;
            if (inShearBand) {
              const dropS = below > startPx ? below - startPx : 0;
              const swayS = Math.sin(dropS / 74 + fx03) * Math.min(5.5, dropS / 55) + (vnoise1(dropS / 95, f.fseed) - 0.5) * 7;
              const rxS = lx - (f.x + swayS);
              if (Math.abs(rxS) < plumeR + 26) {
                const bxS = (lx - dyS * 0.16) / 14;
                const billowS = (hasA ? wA * fbm(bxS, (ly + pfA * 42) / 16, f.fseed + 31, 3) : 0)
                  + (hasB ? wB * fbm(bxS, (ly + pfB * 42) / 16, f.fseed + 31 + FLOW_B, 3) : 0);
                const wxS = lx / 20 + cosAng18;
                const wispS = (hasA ? wA * ((sampleRowNoise(rnWA0, wxS, f.fseed + 37) * 0.5 + sampleRowNoise(rnWA1, wxS * 2.03, f.fseed + 138) * 0.25) / 0.75) : 0)
                  + (hasB ? wB * ((sampleRowNoise(rnWB0, wxS, f.fseed + 37 + FLOW_B) * 0.5 + sampleRowNoise(rnWB1, wxS * 2.03, f.fseed + 138 + FLOW_B) * 0.25) / 0.75) : 0);
                const widthTap = plumeR * (0.65 + 0.45 * clamp(1 - Math.abs(dyS) / 96, 0, 1)) * (0.72 + 0.42 * billowS);
                const core = Math.max(0, 1 - Math.hypot((rxS - sinAng28) / Math.max(10, widthTap), (dyS - 14) / (86 * (0.72 + 0.40 * billowS))));
                const trail = Math.max(0, 1 - Math.hypot((rxS - dyS * 0.24 - 10) / (plumeR * 0.72), (dyS - 36) / (64 * (0.70 + 0.42 * wispS))));
                shearSpray = Math.max(core * (0.50 + 0.74 * billowS), trail * 0.84 * (0.48 + 0.72 * wispS)) * xEdge * yEdge;
              }
            }
            if (Math.abs(lx - f.x) > maxReach) {
              if (shearSpray < 0.38) continue;
              b.set(x, y, shearSpray > 0.72 ? P.cloud[0]! : shearSpray > 0.56 ? P.cloud[1]! : shearSpray > 0.44 ? P.cloud[2]! : P.jade[1]!);
              continue;
            }
            if (below < startPx - 4) continue;
            const dropY = below - startPx;
            const sway = Math.sin(dropY / 68 + fx03) * Math.min(8.5, dropY / 48)
              + (vnoise1(dropY / 88, f.fseed) - 0.5) * 11
              + (below > tierPx ? tierShift : 0);
            const dyT1 = below - tierPx, dyT2 = below - tierPx2;
            const a1 = dyT1 > -10 && dyT1 < 26 ? Math.exp(-Math.pow((dyT1 - 2) / (dyT1 < 0 ? 6.5 : 15), 2)) : 0;
            const a2 = isBroad && dyT2 > -10 && dyT2 < 26 ? Math.exp(-Math.pow((dyT2 - 2) / (dyT2 < 0 ? 6.5 : 15), 2)) : 0;
            const nearTier = isBroad ? Math.max(a1, 0.90 * a2) : 0.45 * a1;
            const half = (f.w * 0.48 + dropY * 0.010 + nearTier * f.w * 0.28) * (0.80 + 0.36 * vnoise1(dropY / 42, f.fseed + 3));
            const rx = lx - (f.x + sway);
            const su = rx / Math.max(1.8, half);
            const u = Math.abs(su);
            if (u > 1.50) {
              if (shearSpray < 0.38) continue;
              b.set(x, y, shearSpray > 0.72 ? P.cloud[0]! : shearSpray > 0.56 ? P.cloud[1]! : shearSpray > 0.44 ? P.cloud[2]! : P.jade[1]!);
              continue;
            }
            const fray = clamp((below * invEndPx - 0.56) / 0.44, 0, 1);
            let strand = 0;
            if (f.strands > 1) {
              for (let s = 0; s < f.strands; s++) {
                const sFrac = -0.66 + (1.32 * s) / (f.strands - 1);
                const scx = sFrac * half + Math.sin(dropY / (34 + s * 9) + f.fseed + s * 2.1) * (3.2 + nearTier * 5);
                const shw = Math.max(2.0, (half / f.strands) * (0.82 + 0.44 * vnoise1(dropY / 28 + s * 4, f.fseed + 11)));
                const du = Math.abs(rx - scx) / shw;
                if (du < 1.12) strand = Math.max(strand, Math.pow(Math.max(0, 1 - du / 1.12), 0.78));
              }
            } else if (u < 1.05) {
              strand = Math.pow(Math.max(0, 1 - u / 1.05), 0.72);
            }
            if (strand === 0 && nearTier === 0) {
              if (shearSpray < 0.38) continue;
              b.set(x, y, shearSpray > 0.72 ? P.cloud[0]! : shearSpray > 0.56 ? P.cloud[1]! : shearSpray > 0.44 ? P.cloud[2]! : P.jade[1]!);
              continue;
            }
            const mistK = clamp((vFrac - 0.53) / 0.16, 0, 1);
            const needTierNoise = nearTier > 0;
            let flow = 0;
            if (strand > 0 || mistK > 0.48) {
              const fxN = lx / 2.2;
              flow = (hasA ? wA * ((sampleRowNoise(rnFA0, fxN, f.fseed + 7) * 0.5 + sampleRowNoise(rnFA1, fxN * 2.03, f.fseed + 108) * 0.25) / 0.75) : 0)
                + (hasB ? wB * ((sampleRowNoise(rnFB0, fxN, f.fseed + 7 + FLOW_B) * 0.5 + sampleRowNoise(rnFB1, fxN * 2.03, f.fseed + 108 + FLOW_B) * 0.25) / 0.75) : 0);
            }
            const billow = (needTierNoise || mistK > 0.48)
              ? (hasA ? wA * fbm(lx / 6.2, (ly + pfA * 20) / 6.5, f.fseed + 8, 2) : 0) + (hasB ? wB * fbm(lx / 6.2, (ly + pfB * 20) / 6.5, f.fseed + 8 + FLOW_B, 2) : 0)
              : 0;
            const fineWisp = needTierNoise
              ? (hasA ? wA * vnoise(lx / 3.2, (ly - pfA * 18) / 3.8, f.fseed + 14) : 0) + (hasB ? wB * vnoise(lx / 3.2, (ly - pfB * 18) / 3.8, f.fseed + 14 + FLOW_B) : 0)
              : 0;
            const wispMask = needTierNoise ? clamp((billow * 0.65 + fineWisp * 0.35 - 0.34) / 0.44, 0, 1) : 0;
            const tierMist = needTierNoise && u <= 1.48 ? nearTier * Math.max(0, 1 - u / 1.42) * wispMask * 0.88 : 0;
            const startFade = f.startY > 0 ? clamp(dropY / 7, 0, 1) : 1;
            const streamCov = Math.max(strand * (0.50 + 0.56 * flow), tierMist) * startFade * (1 - fray * 0.76) * xEdge * yEdge;
            const cov = Math.max(streamCov, shearSpray);
            if (cov < 0.38) continue;
            let col: number;
            if (shearSpray >= streamCov && shearSpray > 0.36) {
              col = shearSpray > 0.72 ? P.cloud[0]! : shearSpray > 0.56 ? P.cloud[1]! : shearSpray > 0.44 ? P.cloud[2]! : P.jade[1]!;
            } else if (mistK > 0.48 && flow + billow * 0.4 > 0.76) {
              col = mistK > 0.72 ? P.cloud[2]! : P.cloud[1]!;
            } else if (tierMist > strand * 0.68 && nearTier > 0.25) {
              col = (cov > 0.76 && fineWisp > 0.68 && u < 0.72) ? P.cloud[1]! : cov > 0.54 ? P.jade[1]! : P.jade[2]!;
            } else if (cov < 0.50) {
              col = su > 0.14 ? P.range[1]! : P.cloud[3]!;
            } else if (su > 0.34 && flow < 0.60) {
              col = flow < 0.40 ? P.range[1]! : P.cloud[3]!;
            } else {
              // Round 78 (W-HUNT-78-06C): Atmospheric fine-1:1 Shinkai mist-silk strands receding behind NB3 cottages (zero chunky 3x3 neon-cyan blocks!)
              col = (flow > 0.74 && su < -0.10 && mistK < 0.48)
                ? P.cloud[0]!
                : flow > 0.54 ? P.cloud[1]!
                : flow > 0.42 ? P.cloud[2]!
                : flow > 0.30 ? P.cloud[3]! : P.jade[1]!;
              const ck = Math.floor(rx / 1.2) + 4096;
              if (hash1(ck, f.fseed + 91) >= 0.3) {
                const len = 2 + Math.floor(hash1(ck, f.fseed + 92) * 3);
                const t = (((dropY - fIdx * 8 + hash1(ck, f.fseed + 93) * 32) % 32) + 32) % 32;
                if (t < len) col = col === P.cloud[0] ? P.cloud[2]! : col === P.cloud[1] || col === P.cloud[2] ? P.cloud[0]! : P.cloud[1]!;
              }
            }
            b.set(x, y, col);
          }
        }
      }
      return;
    }
    // Monumental distant canyon scale (broader sculpted strata + volumetric depth mist recession so the
    // back waterfall wall reads as real 3D karst geology while cleanly receding behind Shiraito's village bluff!)
    const faceOpts = { col: 28, bed: 86, veg: 0.68, shade: 0.08, haze: 0.26 };
    const X0 = Math.max(b.ox, Math.floor(c.X(0))), X1 = Math.min(b.x1, Math.ceil(c.X(p.w)));
    if (X0 >= X1) return;
    const nCols = X1 - X0;
    const lx0 = c.lx(X0 + 0.5), lxStep = c.lx(X0 + 1.5) - lx0;
    const tileLxMin = Math.min(lx0, lx0 + (nCols - 1) * lxStep);
    const tileLxMax = Math.max(lx0, lx0 + (nCols - 1) * lxStep);
    // Filter waterfalls to ONLY those overlapping this tile's x span (usually 0-2 instead of all 15+!)
    const tileFalls = falls.filter((f) => {
      const maxReach = f.w * 1.9 + 52;
      return f.x + maxReach >= tileLxMin && f.x - maxReach <= tileLxMax;
    });
    // Precompute column-only lip top, capH, canyon macro shadow, exp(top/380), and active fall bitmask!
    const topCol = new Float64Array(nCols);
    const capHCol = new Float64Array(nCols);
    const canyonCol = new Float64Array(nCols);
    const expTopCol = new Float64Array(nCols);
    const ytCol = new Int32Array(nCols);
    const colFallMask = new Uint32Array(nCols);
    let minYt = b.y1;
    for (let i = 0; i < nCols; i++) {
      const lx = lx0 + i * lxStep;
      const top = lipAt(p, lx) + (vnoise1(lx / 13, seed) - 0.5) * 6;
      topCol[i] = top;
      capHCol[i] = 8 + 6 * vnoise1(lx / 8, seed + 9);
      canyonCol[i] = (fbm1(lx / 210, seed + 173, 3) - 0.5) * 0.28;
      expTopCol[i] = Math.exp(top / 380);
      const yt = Math.ceil(c.Y(top));
      ytCol[i] = yt;
      if (yt < minYt) minYt = yt;
      let mask = 0;
      for (let fi = 0; fi < tileFalls.length && fi < 32; fi++) {
        const f = tileFalls[fi]!;
        if (Math.abs(lx - f.x) <= f.w * 1.9 + 52) mask |= (1 << fi);
      }
      colFallMask[i] = mask;
    }
    const Y0 = Math.max(minYt, b.oy), Yb = Math.min(b.y1, Math.ceil(c.Y(p.h)));
    if (Y0 >= Yb) return;
    const fc = prepFace(lx0, lxStep, nCols, faceOpts, seed);
    const invPh = 1 / Math.max(1, p.h);
    // Bit-exact scanline-cached 2D noise states for mist fbm, face grain, and shelf moss
    const rnM1a = makeRowNoise(), rnM1b = makeRowNoise(), rnM2a = makeRowNoise(), rnM2b = makeRowNoise();
    const rnGrain = makeRowNoise(), rnMoss = makeRowNoise();
    // Row-major scanline order unlocks L1 cache locality + horizontal scanline slab caching in faceCached()!
    for (let y = Y0; y < Yb; y++) {
      const ly = c.ly(y + 0.5);
      setRowNoiseY(rnM1a, ly / 24);
      setRowNoiseY(rnM1b, (ly / 24) * 2.03);
      setRowNoiseY(rnM2a, ly / 12);
      setRowNoiseY(rnM2b, (ly / 12) * 2.03);
      setRowNoiseY(rnGrain, ly / 7);
      setRowNoiseY(rnMoss, ly / 30);
      for (let x = X0; x < X1; x++) {
        const ix = x - X0;
        if (y < ytCol[ix]!) continue;
        const lx = lx0 + ix * lxStep;
        const top = topCol[ix]!;
        const below = ly - top;
        const vFrac = clamp(below * invPh, 0, 1);
        const capH = capHCol[ix]!;
        // Atmospheric hazed alpine moss lip harmonized with op.wall's distant cliff top
        if (below < capH) {
          const u = below / Math.max(1, capH);
          const ramp = u > 0.65 ? P.range : P.moss;
          const t = below < 1.8 ? 0.34 : u < 0.65 ? 0.52 + u * 0.16 : 0.38 + (u - 0.65) * 0.32;
          b.set(x, y, tone(ramp, clamp(t, 0, 1), x, y, 0.16));
          continue;
        }
        const mistK = clamp((vFrac - 0.53) / 0.15, 0, 1);
        // Check multi-tier organic braided waterfalls, sculpted wet rock deflection shelves & billowing gorge spray
        let waterCol = 0;
        let ledgeCol = 0;   // sculpted wet dark-slate protruding rock ledge right under each waterfall deflection!
        let wetChute = 0;   // 0..1 deep glistening wet rock groove behind & flanking each cascade
        let gorgeSpray = 0; // billowing misty plunge spray hovering behind Shiraito cottages
        const fMask = colFallMask[ix]!;
        if (fMask !== 0) for (let fi = 0; fi < tileFalls.length; fi++) {
          if ((fMask & (1 << fi)) === 0) continue;
          const f = tileFalls[fi]!;
          const startPx = f.startY * p.h;
          // (critic r7 #10: "the two thin needle falls still begin as points in the middle of a blank wall") a trickle
          // that starts below the lip springs from a cleft: a crack wandering down the rock and opening into a dark
          // mouth where the water comes out, its sunward edge lit
          if (f.startY > 0 && f.strands === 1 && !ledgeCol) {
            const cd = below - startPx;
            if (cd >= -46 && cd < 2) {
              const k = clamp((cd + 46) / 46, 0, 1);
              const cu = lx - f.x - (vnoise1(0, f.fseed) - 0.5) * 11 - (vnoise1(cd / 8, f.fseed + 5) - 0.5) * 6 * (1 - k);
              const ch = 1.6 + (f.w * 0.5 + 1.6) * Math.pow(k, 2.4);
              if (Math.abs(cu) < ch) ledgeCol = Math.abs(cu) > ch - 1.2 && k > 0.6 ? P.karst[7]! : P.karst[8]!;
              else if (cu < 0 && cu > -ch - 1.6) ledgeCol = P.karst[3]!;
            }
          }
          if (below < startPx - 4) continue;
          const dropY = below - startPx;
          const endPx = f.endY * p.h;
          const tierPx = f.tierY * p.h;
          const tierPx2 = f.tierY2 * p.h;
          const sway = Math.sin(dropY / 68 + f.x * 0.03) * Math.min(8.5, dropY / 48)
            + (vnoise1(dropY / 88, f.fseed) - 0.5) * 11
            + (below > tierPx ? (hash1(f.fseed, 73) - 0.5) * 9 : 0);
          const dyT1 = below - tierPx, dyT2 = below - tierPx2;
          const isBroad = f.w > 18;
          // Sculpted protruding wet dark-slate karst rock shelf jutting beneath each major waterfall deflection
          if (isBroad) {
            const shelfDy = Math.abs(dyT1) < Math.abs(dyT2) ? dyT1 : dyT2;
            const shelfIdx = Math.abs(dyT1) < Math.abs(dyT2) ? 0 : 1;
            if (shelfDy > -10 && shelfDy < 34) {
              const stepDir = (hash1(f.fseed, 73) - 0.5) >= 0 ? -1 : 1;
              const shelfCx = f.x + sway + stepDir * f.w * 0.22;
              const shelfHW = f.w * 1.25 + 24;
              const lsx = (lx - shelfCx) / shelfHW;
              if (Math.abs(lsx) < 1.15) {
                const cragTop = -4.5 + 5.0 * vnoise1(lx / 9.5, f.fseed + 83 + shelfIdx * 11) + lsx * lsx * 8.5;
                const cragBot = 17.5 + 7.5 * vnoise1(lx / 12, f.fseed + 89 + shelfIdx * 11) - lsx * lsx * 11.0;
                const underSh = cragBot + 7.5 + 4.0 * vnoise1(lx / 8, f.fseed + 97);
                if (shelfDy >= cragTop && shelfDy <= cragBot) {
                  const sFrac = (shelfDy - cragTop) / Math.max(1, cragBot - cragTop);
                  const rockN = vnoise(lx / 5.5, ly / 4.5, f.fseed + 101);
                  if (sFrac < 0.24 && Math.abs(lsx) > 0.56 && rockN > 0.40) {
                    ledgeCol = rockN > 0.64 ? P.pine[2]! : P.pine[3]!;
                  } else if (sFrac < 0.26 && lsx < 0.35) {
                    ledgeCol = rockN > 0.48 ? P.karst[4]! : P.karst[5]!;
                  } else if (sFrac > 0.68) {
                    ledgeCol = rockN > 0.54 ? P.karst[7]! : P.karst[8]!;
                  } else {
                    ledgeCol = rockN > 0.60 ? P.karst[5]! : rockN > 0.32 ? P.karst[6]! : P.karst[7]!;
                  }
                } else if (shelfDy > cragBot && shelfDy <= underSh && Math.abs(lsx) < 0.96) {
                  ledgeCol = P.karst[8]!;
                }
              }
            }
          }
          const a1 = dyT1 > -10 && dyT1 < 26 ? Math.exp(-Math.pow((dyT1 - 2) / (dyT1 < 0 ? 6.5 : 15), 2)) : 0;
          const a2 = isBroad && dyT2 > -10 && dyT2 < 26 ? Math.exp(-Math.pow((dyT2 - 2) / (dyT2 < 0 ? 6.5 : 15), 2)) : 0;
          const nearTier = isBroad ? Math.max(a1, 0.90 * a2) : 0.45 * a1;
          const half = (f.w * 0.48 + dropY * 0.010 + nearTier * f.w * 0.28) * (0.80 + 0.36 * vnoise1(dropY / 42, f.fseed + 3));
          const rx = lx - (f.x + sway);
          const su = rx / Math.max(1.8, half);
          const u = Math.abs(su);
          const fray = clamp((below / Math.max(1, endPx) - 0.56) / 0.44, 0, 1);
          // Billowing misty plunge-spray clouds pooling beneath Shiraito Village's rock shelf (vFrac 0.48..0.86)
          // (Skip when mistK >= 1.0 since totalMist = max(mistK, gorgeSpray * 0.92) is already 1.0!)
          if (isBroad && mistK < 1.0 && vFrac > 0.46 && vFrac < 0.90 && u < 3.4) {
            const spBand = Math.exp(-Math.pow((vFrac - 0.60) / 0.11, 2));
            if (spBand * 1.25 > mistK || (mistK <= 0.02 && spBand * 1.35 > 0.12)) {
              const spN = fbm(lx / 28, ly / 16, f.fseed + 19, 2);
              gorgeSpray = Math.max(gorgeSpray, spBand * Math.max(0, 1 - u / (2.8 + 0.6 * spN)) * (0.55 + 0.80 * spN));
            }
          }
          if (u > 1.80) continue;
          if (u <= 1.68 && fray < 0.58) {
            const chuteK = clamp(1 - Math.max(0, u - 0.78) / 0.90, 0, 1);
            wetChute = Math.max(wetChute, chuteK * (isBroad ? 1.0 : 0.68));
          }
          if (u > 1.50) continue;
          let strand = 0;
          if (f.strands > 1) {
            for (let s = 0; s < f.strands; s++) {
              const sFrac = -0.66 + (1.32 * s) / (f.strands - 1);
              const scx = sFrac * half + Math.sin(dropY / (34 + s * 9) + f.fseed + s * 2.1) * (3.2 + nearTier * 5);
              const shw = Math.max(2.0, (half / f.strands) * (0.82 + 0.44 * vnoise1(dropY / 28 + s * 4, f.fseed + 11)));
              const du = Math.abs(rx - scx) / shw;
              if (du < 1.12) strand = Math.max(strand, Math.pow(Math.max(0, 1 - du / 1.12), 0.78));
            }
          } else if (u < 1.05) {
            strand = Math.pow(Math.max(0, 1 - u / 1.05), 0.72);
          }
          if (strand === 0 && nearTier === 0) continue;
          const flow = strand > 0 ? fbm(lx / 2.2, ly / 24, f.fseed + 7, 2) : 0;
          let tierMist = 0, fineWisp = 0;
          if (nearTier > 0) {
            const billow = fbm(lx / 6.2, ly / 6.5, f.fseed + 8, 2);
            fineWisp = vnoise(lx / 3.2, ly / 3.8, f.fseed + 14);
            const wispMask = clamp((billow * 0.65 + fineWisp * 0.35 - 0.34) / 0.44, 0, 1);
            tierMist = nearTier * Math.max(0, 1 - u / 1.42) * wispMask * 0.88;
          }
          const startFade = f.startY > 0 ? clamp(dropY / 7, 0, 1) : 1;
          const cov = Math.max(strand * (0.50 + 0.52 * flow), tierMist) * startFade * (1 - fray * 0.76);
          if (cov < 0.38) continue;
          if (tierMist > strand * 0.68 && nearTier > 0.25) {
            waterCol = (cov > 0.76 && fineWisp > 0.68 && u < 0.72) ? P.cloud[1]! : cov > 0.54 ? P.cloud[2]! : P.cloud[3]!;
          } else if (cov < 0.50) {
            waterCol = su > 0.14 ? P.range[1]! : P.cloud[3]!;
          } else if (su > 0.34 && flow < 0.60) {
            waterCol = flow < 0.40 ? P.range[1]! : P.cloud[3]!;
          } else {
            waterCol = (flow > 0.74 && su < -0.10 && vFrac < 0.62)
              ? P.cloud[0]!
              : flow > 0.54 ? P.cloud[1]!
              : flow > 0.42 ? P.cloud[2]!
              : flow > 0.30 ? P.cloud[3]! : P.jade[1]!;
          }
          break;
        }
        // Soft billowing rising canyon mist pooling directly beneath Shiraito Village's rock bluff (vFrac 0.53..0.72)
        // + misty gorge spray plumes hovering behind Shiraito cottages (bit-exact scanline-cached 2-octave fbm!)
        const totalMist = clamp(Math.max(mistK, gorgeSpray * 0.92), 0, 1);
        let mn = 0;
        if (mistK > 0.02 || gorgeSpray > 0.12) {
          const nx1 = lx / 62, nx2 = lx / 24;
          const f1 = (sampleRowNoise(rnM1a, nx1, seed + 313) * 0.5 + sampleRowNoise(rnM1b, nx1 * 2.03, seed + 414) * 0.25) / 0.75;
          const f2 = (sampleRowNoise(rnM2a, nx2, seed + 317) * 0.5 + sampleRowNoise(rnM2b, nx2 * 2.03, seed + 418) * 0.25) / 0.75;
          mn = 0.65 * f1 + 0.35 * f2;
        }
        if (waterCol) {
          if (totalMist > 0.34 && totalMist * 0.92 + mn * 0.48 > 0.72) {
            b.set(x, y, mn > 0.56 ? P.cloud[1]! : P.cloud[2]!);
          } else b.set(x, y, waterCol);
          continue;
        }
        if (ledgeCol && totalMist < 0.55) {
          b.set(x, y, ledgeCol);
          continue;
        }
        // Early-exit pure cloud-mist pixels BEFORE faceCached() & grain noise (100% bit-exact!)
        if (totalMist > 0.04 && totalMist * 1.06 + (mn - 0.34) * 0.64 > 0.62) {
          b.set(x, y, mn > 0.62 ? P.cloud[1]! : mn > 0.38 ? P.cloud[2]! : P.cloud[3]!);
          continue;
        }
        // Volumetric cool blue-slate canyon wall: deeper wet chasm shadow contrast (Round 30 W9) so sunlit foreground
        // Shiraito cottages, waterwheel & Mizuha pop boldly forward off the recessed gorge rock behind them!
        const F = faceCached(fc, ix, lx, ly, below, faceOpts, d, expTopCol[ix]!);
        const depthHaze = clamp((vFrac - 0.36) / 0.42, 0, 1);
        let t = F.t * 0.90 + 0.11 + canyonCol[ix]! * 1.32 + (sampleRowNoise(rnGrain, lx / 7, seed + 201) - 0.5) * 0.05;
        if (below < capH + 10) t = Math.max(t, 0.68 - (below - capH) * 0.02);
        const wetK = wetChute > 0.02
          ? clamp(wetChute * 0.94 + (F.t - 0.48) * 0.42 + (vnoise(lx / 14, ly / 18, seed + 221) - 0.5) * 0.38, 0, 1)
          : 0;
        if (wetK > 0.15) t += wetK * 0.22;
        const airMist = Math.max(totalMist, depthHaze * 0.36);
        if (airMist > 0.04) {
          t = t * (1 - airMist * 0.64) + 0.06 * airMist;
        }
        // Round 78 (W-HUNT-78-06C): Zero 4x4 Bayer black checkerboard cleft fringes beside Shiraito waterfalls!
        // Keep distant recessed wet clefts smooth cool blue-slate (P.karst[5..7], dither=0, never crushing to black P.karst[8]).
        if (wetK > 0.70 && totalMist < 0.52) {
          b.set(x, y, tone(P.karst, clamp(t + 0.08, 0.44, 0.80), x, y, 0));
          continue;
        }
        const shelfMoss = F.mat === "moss" || (F.t < 0.44 && sampleRowNoise(rnMoss, lx / 40, seed + 241) > 0.74);
        // Round 36 W15 + Round 37 W16: craggy horizontally-stratified wet-limestone karst cliff overhang & recessed
        // grotto behind Shiraito Village central plaza (asymmetric dipping fractured rock shelves, jagged deep overhang
        // crevices, draped alpine moss/fern tendrils & unified P.karst[5..8] wet slate — zero dome, zero boxy stack, zero P.ink!)
        const alc = p.alcove;
        if (alc && totalMist < 0.55 && lx >= alc[0] - 34 && lx <= alc[1] + 34 && ly >= alc[2] - 30 && ly <= alc[3] + 10) {
          const cxA = (alc[0] + alc[1]) * 0.5;
          const hwA = Math.max(16, (alc[1] - alc[0]) * 0.5);
          const uA = (lx - cxA) / hwA;
          const xFrac = clamp((lx - alc[0]) / Math.max(1, alc[1] - alc[0]), 0, 1);
          // Asymmetric dipping stratified karst shelves: high fractured west crag stepping diagonally down toward east cleft
          const bench = xFrac < 0.34 ? -12 : xFrac < 0.68 ? 4 : 20;
          const dip = xFrac * 18;
          const edgeDrop = Math.max(0, Math.abs(uA) - 0.78) * 44;
          const fracCrag = (vnoise1(lx / 14, seed + 251) - 0.5) * 14 + (vnoise1(lx / 5.0, seed + 255) - 0.5) * 6;
          const browY = alc[2] + bench + dip + edgeDrop + fracCrag;
          // Natural irregular flared cleft walls following dipping rock fractures (zero boxy brick-stack edges!)
          const depthFrac = clamp((ly - alc[2]) / Math.max(1, alc[3] - alc[2]), 0, 1);
          const wobL = (vnoise1(ly / 19, seed + 259) - 0.5) * 0.34 + (vnoise1(ly / 7.5, seed + 253) - 0.5) * 0.14;
          const wobR = (vnoise1(ly / 17, seed + 261) - 0.5) * 0.34 + (vnoise1(ly / 7.5, seed + 254) - 0.5) * 0.14;
          const leftLim = -0.84 - depthFrac * 0.22 + wobL;
          const rightLim = 0.82 + depthFrac * 0.22 + wobR;
          const insideX = uA > leftLim && uA < rightLim;
          const edgeDist = Math.min(uA - leftLim, rightLim - uA);
          // 1. Fractured overhanging mossy karst rock shelf brow
          if (uA > leftLim - 0.08 && uA < rightLim + 0.08 && ly >= browY - 14 && ly < browY + 4) {
            const bFrac = (ly - (browY - 14)) / 18;
            const bm = vnoise(lx / 5.2, ly / 4.0, seed + 257);
            if (bFrac < 0.46 && bm > 0.32) {
              b.set(x, y, bFrac < 0.20 && bm > 0.56 ? P.moss[5]! : bm > 0.50 ? P.pine[2]! : P.pine[3]!);
              continue;
            }
            if (bFrac > 0.76) {
              b.set(x, y, P.karst[8]!);
              continue;
            }
            b.set(x, y, bm > 0.54 ? P.karst[5]! : bm > 0.28 ? P.karst[6]! : P.karst[7]!);
            continue;
          }
          // 2. Draped alpine moss & fern tendrils hanging unevenly off the jagged karst overhang lip
          if (insideX && ly >= browY + 3 && ly < browY + 32) {
            const tCol = Math.floor(lx / 10);
            const hasTendril = hash1(tCol, seed + 271) > 0.48;
            if (hasTendril) {
              const tLen = 8 + hash1(tCol, seed + 273) * 20;
              const tOff = (hash1(tCol, seed + 275) - 0.5) * 4.5;
              const swayT = Math.sin((ly - browY) * 0.28 + tCol * 1.7) * 1.4;
              const dxT = Math.abs(lx - (tCol * 10 + 5.0 + tOff + swayT));
              const dyT = ly - (browY + 3);
              const tw = Math.max(0.7, 2.2 * (1 - dyT / Math.max(4, tLen)));
              if (dyT < tLen && dxT < tw) {
                b.set(x, y, dyT < 5 && dxT < 1.1 ? P.moss[5]! : dxT < tw * 0.55 ? P.pine[2]! : P.pine[3]!);
                continue;
              }
            }
          }
          // 3. Recessed dipping-strata wet-slate grotto interior with deep bedding crevices & overhanging lip shadow
          if (insideX && ly >= browY) {
            const dyB = ly - browY;
            const edgeK = clamp(edgeDist / 0.30, 0, 1);
            const lipAO = Math.exp(-dyB / 16) * 0.28;
            const botFade = clamp((alc[3] - ly) / 28, 0, 1);
            const alcK = edgeK * edgeK * (3 - 2 * edgeK) * (0.62 + 0.38 * botFade);
            if (alcK > 0.08) {
              // Subtle dipping limestone bedding cracks matching Shiraito cliff geology
              const dipY = ly - (lx - alc[0]) * 0.14 + (vnoise1(lx / 15, seed + 265) - 0.5) * 8;
              const inBedding = ((dipY % 26) + 26) % 26;
              const crevice = inBedding < 2.2 ? 0.14 : inBedding < 4.5 ? -0.05 : 0;
              const strata = (vnoise(lx / 13, dipY / 6.5, seed + 263) - 0.5) * 0.18
                + (vnoise(lx / 5.5, ly / 16, seed + 269) - 0.5) * 0.10;
              const kt = clamp(0.46 + F.t * 0.34 + alcK * 0.20 + lipAO + crevice + strata, 0.50, 0.95);
              b.set(x, y, tone(P.karst, kt, x, y, 0.12));
              continue;
            }
          }
        }
        if (shelfMoss && totalMist < 0.45 && wetK < 0.50) {
          const mt = clamp(0.46 + t * 0.38, 0.34, 0.88);
          b.set(x, y, mt < 0.54 ? P.moss[5]! : tone(P.pine, clamp(mt - 0.18, 0.22, 0.78), x, y, 0));
        } else {
          b.set(x, y, tone(P.range, clamp(t * 0.94 + 0.02, 0.06, 0.96), x, y, 0));
        }
      }
    }
  },
});

// ---------------------------------------------------------------------------
// The ground of a background plane: whatever lies at that depth below the horizon (a
// far plain, a meadow, forest) from its line down past the frame's foot, so the land
// never shows a gap where there is no water. The lake covers it where the lake is.
// ---------------------------------------------------------------------------
export interface PlainP {
  w: number;
  /** Depth of the fill below the anchor line, px. */
  foot: number;
  /** Ramp: "range" (hazy far plain), "moss" (meadow), "pine" (forest). */
  ramp?: "range" | "moss" | "pine" | "karst";
  /** Undulation of the top line, px. */
  amp?: number;
  /** Dissolves into the haze over this many px at its east end (default 0: a plain cut). */
  fadeEnd?: number;
  /** Dissolves organically into cloud-mist over this many px at its bottom edge (default 0: solid to foot). */
  fadeSouth?: number;
}

export const plain = definePainter<PlainP>("plain", {
  bounds(p) {
    const amp = p.amp ?? 6;
    const topPad = p.ramp === "range" && amp >= 12 ? Math.max(150, amp * 8) : p.ramp === "pine" && amp >= 5 ? 68 : amp + 4;
    return [-2, -topPad, p.w + 2, p.foot + 2];
  },
  paint(c, p) {
    const b = c.buf, seed = c.seed;
    const ramp = p.ramp === "moss" ? P.moss : p.ramp === "pine" ? P.pine : p.ramp === "karst" ? P.karst : P.range;
    const amp = p.amp ?? 6;
    const X0 = Math.max(b.ox, Math.floor(c.X(0))), X1 = Math.min(b.x1, Math.ceil(c.X(p.w)));
    if (X0 >= X1) return;

    // 1. Misty Guilin / Ha Long limestone karst mountain horizon (Hoai Pho mid plane: ramp="range", amp >= 12)
    // Multi-tiered rounded karst sugarloaves, compound limestone domes & wooded foothills with soft draped foliage
    // and wandering cove mist — ZERO 45-degree straight-sided triangle pyramids or flat horizontal grey bands!
    if (p.ramp === "range" && amp >= 12) {
      const Yb = Math.min(b.y1, Math.ceil(c.Y(p.foot)));
      // Compound Guilin karst cluster profile: clusters of 2-3 steep rounded bell/dome limestone towers
      // with organic shoulder crags & connecting saddles (never linear geometric triangle cones!)
      const karstLayer = (lx: number, cell: number, sOff: number, maxH: number, towerPow: number): { h: number; spineX: number; pkH: number } => {
        const ci = Math.floor(lx / cell);
        let bestH = 0, bestSpine = lx, bestPkH = maxH * 0.5;
        for (let k = ci - 2; k <= ci + 2; k++) {
          if (hash1(k, seed + sOff + 3) < 0.14) continue;
          const baseCx = (k + 0.18 + 0.64 * hash1(k, seed + sOff)) * cell;
          const mainH = maxH * (0.44 + 0.56 * hash1(k, seed + sOff + 31));
          const mainW = cell * (0.18 + 0.16 * hash1(k, seed + sOff + 17));
          // 1 main limestone sugarloaf + 2 asymmetric flanking shoulder domes/turrets per cluster
          const subCount = hash1(k, seed + sOff + 7) > 0.35 ? 3 : 2;
          for (let j = 0; j < subCount; j++) {
            const jOff = j === 0 ? 0 : (j === 1 ? -1 : 1) * mainW * (0.68 + 0.42 * hash1(k * 7 + j, seed + sOff + 19));
            const cx = baseCx + jOff;
            const hw = mainW * (j === 0 ? 1.0 : 0.62 + 0.28 * hash1(k * 7 + j, seed + sOff + 23));
            const pkH = mainH * (j === 0 ? 1.0 : 0.54 + 0.32 * hash1(k * 7 + j, seed + sOff + 29));
            const dx = (lx - cx) / hw;
            if (Math.abs(dx) >= 1.08) continue;
            // Rounded steep-flanked Guilin karst dome (superellipse bell curve — broad rounded crown, steep flanks,
            // flared talus skirt at the foot — NEVER a sharp 45-degree triangular point!)
            const lean = (hash1(k * 11 + j, seed + sOff + 43) - 0.5) * 0.34;
            const u = clamp(Math.abs(dx - lean * (1 - Math.abs(dx) * 0.7)), 0, 1.08);
            const bell = u < 1 ? Math.pow(1 - Math.pow(u, towerPow), 0.58) : 0;
            const skirt = Math.exp(-u * u * 2.8) * 0.22;
            // Craggy weathered limestone shoulder ledges & scalloped summit silhouette
            const crag = 0.86 + 0.22 * fbm1(lx / 22 + k * 2.3 + j * 4.1, seed + sOff + 59, 3)
              + 0.08 * vnoise1(lx / 9 + j * 5.7, seed + sOff + 61);
            const hh = pkH * clamp(bell * 0.92 + skirt, 0, 1.04) * crag;
            if (hh > bestH) {
              bestH = hh;
              bestSpine = cx + lean * hw * 0.35;
              bestPkH = pkH;
            }
          }
        }
        // Organic wooded headland foothills that open into tranquil mirror-water lagoon bays between
        // karst clusters (never ruling an unbroken shelf across open bays!)
        const bay = clamp((fbm1(lx / 240, seed + sOff + 73, 2) - 0.36) / 0.34, 0, 1);
        const footH = bay > 0.02 ? (6 + 19 * fbm1(lx / 95, seed + sOff + 71, 3)) * bay * bay : 0;
        if (footH > bestH) return { h: footH, spineX: lx + 12, pkH: Math.max(20, footH) };
        return { h: bestH, spineX: bestSpine, pkH: bestPkH };
      };
      for (let x = X0; x < X1; x++) {
        const lx = c.lx(x + 0.5);
        // Three overlapping depth tiers: far misty peaks, mid sculpted karst towers, near wooded limestone hillocks
        const farR = karstLayer(lx + 155, 360, 101, 134, 2.25);
        const midR = karstLayer(lx + 42, 270, 211, 104, 2.35);
        const nearR = karstLayer(lx - 68, 195, 317, 56, 2.05);
        const topY = -Math.max(farR.h, midR.h, nearR.h);
        const Yt = Math.max(b.oy, Math.floor(c.Y(topY)));
        // Localized mountain-cove mist pockets (kept strictly tucked under tall karst clusters —
        // zero flat pale-cyan stripe across open bays; HOAIPHO_FOG carries the true mirrored air mist!)
        const peakPresence = clamp((Math.max(farR.h, midR.h, nearR.h) - 18) / 48, 0, 1);
        const mistPool = peakPresence * Math.max(0, 10 * (fbm1(lx / 118, seed + 307, 2) - 0.34) + 5 * vnoise1(lx / 46, seed + 309));
        for (let y = Yt; y < Yb; y++) {
          const ly = c.ly(y + 0.5);
          if (p.fadeEnd && lx > p.w - p.fadeEnd && bayer4(x, y) >= (p.w - lx) / p.fadeEnd) continue;
          if (ly >= 0) {
            // Soft deep blue-slate bay water base below the horizon waterline
            const dt = 0.42 + 0.34 * clamp(ly / Math.max(1, p.foot), 0, 1) + (vnoise(lx / 24, ly / 10, seed + 5) - 0.5) * 0.1;
            b.set(x, y, tone(P.range, clamp(dt, 0.24, 0.86), x, y, 0.14));
            continue;
          }
          const elev = -ly;
          const inNear = elev <= nearR.h;
          const inMid = elev <= midR.h;
          const inFar = elev <= farR.h;
          if (!inNear && !inMid && !inFar) continue;
          // Soft patchy bay mist wisps drifting gently around coves (never a flat horizontal band!)
          const mistN = mistPool > 1 && elev < mistPool * 1.85 ? fbm(lx / 38, ly / 14, seed + 311, 2) : 0;
          const mistWisp = mistPool > 1 ? clamp(1 - elev / Math.max(4, mistPool * (0.75 + 0.65 * mistN)), 0, 1) * (0.48 + 0.52 * mistN) : 0;

          if (inNear) {
            // Nearer misty blue-slate Guilin foothills & tree-tufted headland ridges (harmonized with
            // Hoai Pho's atmospheric blue-slate depth — never harsh dark grey blobs or neon mint stripes!)
            const belowTop = nearR.h - elev;
            const warp = (fbm(lx / 18, ly / 22, seed + 341, 2) - 0.5) * 26;
            const litSide = clamp((lx + warp - nearR.spineX) / 48, -1, 1);
            const foliage = fbm(lx / 10, ly / 8, seed + 351, 2);
            const flute = (fbm(lx / 10, ly / 24, seed + 353, 2) - 0.5) * 0.22;
            const baseLift = clamp(1 - elev / (22 + 12 * vnoise1(lx / 58, seed + 359)), 0, 1) * 0.14;
            let t = 0.44 + litSide * 0.16 + flute + (0.5 - foliage) * 0.14 - baseLift;
            if (belowTop < 2.2 && litSide < 0.2) t -= 0.10;
            t = t * (1 - mistWisp * 0.62) + 0.08 * mistWisp;
            if (mistWisp > 0.72) { b.set(x, y, P.cloud[2]!); continue; }
            b.set(x, y, tone(P.range, clamp(t, 0.18, 0.72), x, y, 0.14));
          } else if (inMid) {
            // Mid-distance sculpted Guilin karst massifs: wandering ridge spurs, vertical limestone flutes,
            // misty blue-slate shadow gullies & soft horizon lift (ZERO flat 45-deg cones or mint outlines!)
            const belowTop = midR.h - elev;
            const ridgeWobble = (fbm1(ly / 18 + lx / 160, seed + 241, 3) - 0.5) * 34;
            const relX = (lx + ridgeWobble - midR.spineX) / 44;
            const flute = (fbm(lx / 10, ly / 28, seed + 251, 3) - 0.5) * 0.26;
            const strata = (fbm(lx / 26, ly / 10, seed + 257, 2) - 0.5) * 0.14;
            const gully = fbm(lx / 15, ly / 19, seed + 263, 2);
            // Sunlit misty blue-grey west limestone face vs cool blue-slate shaded east gullies
            const shade = clamp(0.36 + Math.tanh(relX * 1.15) * 0.16 + flute + strata + (gully < 0.34 ? 0.08 : 0), 0.24, 0.72);
            const baseLift = clamp(1 - elev / (26 + 14 * vnoise1(lx / 64, seed + 269)), 0, 1) * 0.10;
            let t = shade - baseLift - (belowTop < 2.2 && relX < 0.2 ? 0.05 : 0);
            t = t * (1 - mistWisp * 0.45) + 0.24 * mistWisp;
            b.set(x, y, tone(P.range, clamp(t, 0.24, 0.68), x, y, 0.14));
          } else {
            // Far misty atmospheric blue-slate Guilin peaks receding gently into sunlit horizon clouds
            // (Round 38 W17: strictly P.range[1..2] soft blue-slate t ~ 0.30..0.50 — NEVER chalk-white dome cutouts!)
            const belowTop = farR.h - elev;
            const ridgeWobble = (fbm1(ly / 22 + lx / 200, seed + 141, 2) - 0.5) * 38;
            const relX = (lx + ridgeWobble - farR.spineX) / 56;
            const flute = (fbm(lx / 13, ly / 28, seed + 157, 2) - 0.5) * 0.14;
            const tex = (fbm(lx / 16, ly / 24, seed + 151, 2) - 0.5) * 0.14;
            const baseLift = clamp(1 - elev / (24 + 12 * vnoise1(lx / 62, seed + 163)), 0, 1) * 0.08;
            let t = 0.39 + Math.tanh(relX * 0.95) * 0.09 + tex + flute - baseLift - (belowTop < 2.0 ? 0.03 : 0);
            t = t * (1 - mistWisp * 0.38) + 0.28 * mistWisp;
            b.set(x, y, tone(P.range, clamp(t, 0.28, 0.54), x, y, 0.12));
          }
        }
      }
      return;
    }

    // 2. Organic wooded lagoon islets, willow/cypress spits & reed shoals (Hoai Pho back plane: ramp="pine", amp >= 5)
    // Leaves wide tranquil open-water mirror bays between wooded headlands so reflected Guilin peaks read
    // clearly — ZERO ruler-straight row of uniform green dome bumps!
    if (p.ramp === "pine" && amp >= 5) {
      const Yb = Math.min(b.y1, Math.ceil(c.Y(p.foot)));
      const fadeW = p.fadeEnd ?? 140;
      for (let x = X0; x < X1; x++) {
        const lx = c.lx(x + 0.5);
        const eastTaper = fadeW > 0 && lx > p.w - fadeW ? clamp((p.w - lx) / fadeW, 0, 1) : 1;
        // Broad organic islet/spit distribution (~42% open mirror lagoon bays, varied headland widths)
        const isleN = fbm1(lx / 270, seed + 17, 2) * 0.64 + vnoise1(lx / 110, seed + 19) * 0.36;
        const landRaw = clamp((isleN - 0.45) / 0.25, 0, 1);
        const landK = landRaw * landRaw * (3 - 2 * landRaw) * eastTaper;
        // Delicate detached shoreline reed-shoal wisps occasionally breaking open water bays
        const reedPatch = landK <= 0.04 && fbm1(lx / 48, seed + 25, 2) > 0.66
          ? clamp((fbm1(lx / 48, seed + 25, 2) - 0.66) / 0.16, 0, 1) * eastTaper : 0;
        if (landK <= 0.03 && reedPatch <= 0.04) continue;

        let crownH = 0;
        let crownDx = 0;
        let isSpire = false;
        let isReed = false;
        if (landK > 0.03) {
          // Tapered mossy spit base + asymmetric multi-scale trees (tall narrow cypress spires + broad willows)
          const bankBase = (1.5 + 4.5 * fbm1(lx / 36, seed + 23, 2)) * landK;
          crownH = bankBase;
          const ci = Math.floor(lx / 46);
          for (let k = ci - 2; k <= ci + 2; k++) {
            const hKeep = hash1(k, seed + 29);
            if (hKeep < 0.26) continue;
            const cx = (k + 0.14 + 0.72 * hash1(k, seed + 31)) * 46;
            const tall = hash1(k, seed + 33) > 0.60;
            const rx = tall ? (11 + 10 * hash1(k, seed + 37)) : (16 + 22 * hash1(k, seed + 37));
            const dx = (lx - cx) / rx;
            if (Math.abs(dx) >= 1) continue;
            // Organic multi-tuft willow domes & rounded irregular riverside cypress/pine clusters (zero geometric cones!)
            const dome = Math.pow(1 - dx * dx, tall ? 0.85 : 0.52);
            const tier = tall ? (0.80 + 0.34 * Math.cos(dx * 5.2 + k) * (1 - Math.abs(dx)) + 0.24 * fbm1(lx / 4.8 + k * 3.1, seed + 43, 2)) : (0.82 + 0.30 * fbm1(lx / 6.2 + k * 2.7, seed + 43, 2));
            const peakH = tall
              ? (20 + 24 * hash1(k, seed + 41)) * Math.pow(landK, 0.68)
              : (10 + 20 * hash1(k, seed + 41)) * Math.pow(landK, 0.75);
            const ch = peakH * dome * tier;
            if (ch > crownH) { crownH = ch; crownDx = dx; isSpire = tall; }
          }
          // Low feathery shoreline reeds tapering off the islet tips
          if (landK < 0.38) {
            const rh = (4 + 7 * hash1(Math.floor(lx / 2.6), seed + 51)) * clamp(landK / 0.30, 0, 1) * (vnoise1(lx / 7.5, seed + 52) > 0.35 ? 1 : 0.3);
            if (rh > crownH) { crownH = rh; isReed = true; }
          }
        } else {
          // Sparse reed tuft rising quietly out of an open bay shoal
          const blade = hash1(Math.floor(lx / 2.2), seed + 55);
          if (blade < 0.34) continue;
          crownH = (3 + 8 * blade) * reedPatch;
          isReed = true;
        }
        if (crownH < 1.2) continue;
        // Gently undulating water-edge contact line (never a razor-flat horizontal dark bar!)
        const wlY = 1.5 - 2.6 * landK * vnoise1(lx / 16, seed + 53);
        const Yt = Math.max(b.oy, Math.floor(c.Y(-crownH)));
        const yBot = isReed && landK <= 0.03 ? Math.min(Yb, Math.ceil(c.Y(2))) : Yb;
        for (let y = Yt; y < yBot; y++) {
          const ly = c.ly(y + 0.5);
          if (ly < -crownH) continue;
          if (eastTaper < 1 && ly >= 0 && bayer4(x, y) >= eastTaper) continue;
          if (ly >= 2) {
            // Underwater bank body strictly beneath actual wooded headlands (zero Bayer vertical bars!)
            if (landK < 0.16) continue;
            const dt = 0.52 + 0.34 * clamp(ly / Math.max(1, p.foot), 0, 1) + (vnoise(lx / 12, ly / 6, seed + 47) - 0.5) * 0.14;
            b.set(x, y, tone(P.pine, clamp(dt, 0.34, 0.96), x, y, 0.14));
            continue;
          }
          if (isReed) {
            const rn = vnoise(lx / 2.2, ly / 4.0, seed + 63);
            if (ly < -crownH * 0.65 && rn < 0.42) continue;
            b.set(x, y, ly > -1.5 ? P.pine[3]! : rn > 0.62 ? P.moss[4]! : P.pine[1]!);
            continue;
          }
          // Soft mossy earth/stone water edge tapering gently into the lagoon
          if (ly > wlY - 1.4 && landK > 0.25) {
            const rn = vnoise(lx / 6.5, ly / 3.5, seed + 59);
            b.set(x, y, rn > 0.66 ? P.karst[6]! : rn > 0.34 ? P.pine[3]! : P.pine[4]!);
            continue;
          }
          // Layered painterly willow & alpine cypress canopy shading (airy rim breakups + sunlit upper-left tips)
          const depth = ly - (-crownH);
          const dFrac = clamp(depth / Math.max(4, crownH), 0, 1);
          const fn = vnoise(lx / (isSpire ? 2.8 : 4.0), ly / 3.4, seed + 61);
          if (depth < 2.6 && fn < 0.24) continue;
          const sh = dFrac * 0.64 + crownDx * 0.26 + (0.5 - fn) * 0.36 + (isSpire ? 0.08 : 0);
          if (depth < 2.8 && crownDx < 0.25 && fn > 0.48) { b.set(x, y, isSpire ? P.pine[0]! : P.moss[4]!); continue; }
          b.set(x, y, sh < 0.22 ? P.pine[0]! : sh < 0.46 ? P.pine[1]! : sh < 0.72 ? P.pine[2]! : P.pine[3]!);
        }
      }
      return;
    }

    // 3. Default flat/gently undulating ground plain (Kagami backdrop & far plain)
    const southFade = p.fadeSouth ?? 0;
    for (let x = X0; x < X1; x++) {
      const lx = c.lx(x + 0.5);
      const top = -amp * fbm1(lx / 70, c.seed, 3);
      const Yt = Math.ceil(c.Y(top)), Yb = Math.min(b.y1, Math.ceil(c.Y(p.foot)));
      for (let y = Math.max(Yt, b.oy); y < Yb; y++) {
        const ly = c.ly(y + 0.5);
        const below = ly - top;
        // Organic billowing cloud-sea underside feathering (eliminates hard horizontal bottom shelf during Silk Line climbs!)
        let southCloud = 0;
        if (southFade > 0 && ly > p.foot - southFade) {
          const ry = p.foot - ly;
          const n0 = fbm(lx / 64, ly / 26, c.seed + 41, 3);
          const n1 = vnoise(lx / 18, ly / 12, c.seed + 43);
          const k = clamp((ry + (n0 - 0.48) * southFade * 0.95 + (n1 - 0.5) * southFade * 0.24) / southFade, 0, 1);
          if (k < 0.44 + (vnoise1(lx / 150, c.seed + 47) - 0.5) * 0.08) continue;
          southCloud = clamp(1 - (k - 0.44) / 0.42, 0, 1);
        }
        // nearer rows (further down the frame) are a little darker and more textured
        let t = 0.3 + 0.35 * clamp(below / Math.max(1, p.foot), 0, 1) + (vnoise(lx / 11, ly / 5, c.seed + 3) - 0.5) * 0.18;
        if (y === Yt && p.ramp !== "range") t = 0.15;
        // (its east end thins out pixel by pixel into the haze)
        if (p.fadeEnd && lx > p.w - p.fadeEnd && bayer4(x, y) >= (p.w - lx) / p.fadeEnd) continue;
        if (southCloud > 0.45) {
          b.set(x, y, southCloud > 0.78 ? P.cloud[1]! : P.cloud[2]!);
          continue;
        }
        if (southCloud > 0.02) t = t * (1 - southCloud * 0.72) + 0.08 * southCloud;
        b.set(x, y, tone(ramp, clamp(t, 0, 1), x, y, 0.5));
      }
    }
  },
});

// ---------------------------------------------------------------------------
// The sky isles, Bell and Drum: floating rock isles each carrying a tower, backdrop only.
// ---------------------------------------------------------------------------
export interface IsleP {
  /** Width of the isle's top, px; the anchor is the middle of its top. */
  w: number;
  /** Depth of the rock below, px. */
  h: number;
  tower: "bell" | "drum";
}

export const isle = definePainter<IsleP>("isle", {
  bounds(p) {
    return [-p.w / 2 - 6, -p.w * 0.9, p.w / 2 + 6, p.h + 4];
  },
  paint(c, p) {
    const b = c.buf, seed = c.seed;
    const half = p.w / 2;
    // the rock: a ragged inverted cone, lit on the left, a moss top
    for (let lx = -half; lx <= half; lx += 1 / c.d) {
      const u = lx / half;
      const depth = p.h * Math.pow(1 - Math.abs(u), 0.7) * (0.75 + 0.35 * vnoise1(lx / 7, seed)) + 4;
      const X = Math.round(c.X(lx));
      const Y0 = Math.round(c.Y(-2 - 3 * vnoise1(lx / 5, seed + 1))), Y1 = Math.round(c.Y(depth));
      for (let y = Y0; y < Y1; y++) {
        const ly = c.ly(y + 0.5);
        if (ly < 5) { b.set(X, y, tone(P.moss, ly < 1.5 ? 0.15 : 0.45, X, y, 0.3)); continue; }
        let t = 0.25 + 0.45 * clamp((u + 1) / 2, 0, 1) + 0.15 * (ly / p.h) + (vnoise(lx / 4, ly / 9, seed + 3) - 0.5) * 0.2;
        if (y === Y1 - 1) t = 0.9;
        b.set(X, y, tone(P.karst, clamp(t, 0, 1), X, y, 0.4));
      }
    }
    // the tower: a tall timber pagoda (the bell) or a squat drum tower
    const tiers = p.tower === "bell" ? 3 : 2;
    const tw = p.w * (p.tower === "bell" ? 0.28 : 0.38);
    let y = 0;
    for (let i = 0; i < tiers; i++) {
      const sw = tw * (1 - i * 0.18);
      const sh = p.w * (p.tower === "bell" ? 0.17 : 0.2);
      // wall
      for (let ly = y - sh; ly < y; ly += 1 / c.d) {
        for (let lx = -sw / 2; lx <= sw / 2; lx += 1 / c.d) {
          const X = Math.round(c.X(lx)), Y = Math.round(c.Y(ly));
          const u = (lx + sw / 2) / sw;
          b.set(X, Y, u < 0.12 || u > 0.88 ? P.red[3]! : tone(P.lacquer, 0.4 + 0.3 * u, X, Y, 0.3));
        }
      }
      // roof
      const rh = sh * 0.55;
      for (let ly = y - sh - rh; ly < y - sh + 2; ly += 1 / c.d) {
        const v = (y - sh - ly) / rh;
        const rw = sw * (1.5 - 0.9 * v) + (v < 0.2 ? (0.2 - v) * sw * 1.2 : 0);
        for (let lx = -rw / 2; lx <= rw / 2; lx += 1 / c.d) {
          const X = Math.round(c.X(lx)), Y = Math.round(c.Y(ly));
          b.set(X, Y, v > 0.9 ? P.gold[2]! : tone(P.tile, 0.3 + 0.4 * (1 - v), X, Y, 0.3));
        }
      }
      y -= sh + rh * 0.7;
    }
  },
});

// ---------------------------------------------------------------------------
// Hoài Phố wet stone quay & recessed back-lagoon stilt waterline base (Round 44 W23):
// subtle damp capillary darkening band + delicate broken translucent sky-jade waterline meniscus
// shimmer hugging lagoon stilt bases and West Shore stone quay (0 P.ink, 0 chalk-white blobs!).
// ---------------------------------------------------------------------------
export interface LagoonWetBaseP {
  /** Horizontal waterline contact span, px (level-1 of its plane). */
  w: number;
  /** "stilt" for recessed P3 back-lagoon stilt houses; "quay" for P4 West Shore stone quay wall. */
  kind: "stilt" | "quay";
  /** Phase offset in radians so adjacent bays breathe naturally out of sync. */
  phase?: number;
  /** 0..7 seamless 8-frame waterline meniscus shimmer cycle. */
  frame?: number;
}

export const lagoonwetbase = definePainter<LagoonWetBaseP>("lagoonwetbase", {
  bounds(p) {
    const hw = Math.max(12, p.w * 0.5);
    return [-hw - 8, -12, hw + 8, 8];
  },
  paint(c, p) {
    const b = c.buf;
    const hw = Math.max(12, p.w * 0.5);
    const f = ((p.frame ?? 0) % 8 + 8) % 8;
    const ph = p.phase ?? 0;
    const ang = (f / 8) * Math.PI * 2 + ph;
    const isQuay = p.kind === "quay";
    const wetH = isQuay ? 8 : 7;
    const X0 = Math.max(b.ox, Math.floor(c.X(-hw - 4))), X1 = Math.min(b.x1, Math.ceil(c.X(hw + 4)));
    const Y0 = Math.max(b.oy, Math.floor(c.Y(-wetH - 2))), Y1 = Math.min(b.y1, Math.ceil(c.Y(6)));

    // 1. Subtle damp stone capillary tide-darkening band strictly on solid West Shore stone quay (`kind: "quay"`)
    //    (stilt houses have open lagoon water between stilts, so they get clean waterline meniscus & capillary trough only!)
    if (isQuay) {
      for (let y = Y0; y < Y1; y++) {
        const ly = c.ly(y + 0.5);
        if (ly < -wetH || ly > -0.2) continue;
        const upFrac = -ly / wetH;
        const dampEnv = Math.pow(Math.max(0, 1 - upFrac), 1.35);
        for (let x = X0; x < X1; x++) {
          const lx = c.lx(x + 0.5);
          const u = Math.abs(lx) / Math.max(1, hw);
          if (u > 1.0) continue;
          const xEnv = clamp(1 - Math.pow(u, 2.6), 0, 1);
          const wallVar = 0.72 + 0.28 * vnoise1(lx / 14, c.seed + 7);
          const n = vnoise(lx / 7.5, ly / 4.2, c.seed + 13);
          const cov = dampEnv * xEnv * wallVar * (0.45 + 0.75 * n);
          if (cov < 0.22) continue;
          if (bayer4(x, y) >= Math.min(0.56, cov * 0.82)) continue;
          if (upFrac > 0.35 && n > 0.68) {
            b.set(x, y, P.pine[3]!); // subtle mossy waterline tide speckle on stone quay
          } else {
            b.set(x, y, upFrac < 0.45 ? P.karst[7]! : P.karst[6]!);
          }
        }
      }
    }

    // 2. Delicate broken translucent sky-jade waterline meniscus shimmer along y = 0..+3.5 (0 chalk-white blobs!)
    for (let x = X0; x < X1; x++) {
      const lx = c.lx(x + 0.5);
      const u = Math.abs(lx) / Math.max(1, hw);
      if (u > 1.04) continue;
      const env = clamp(1 - Math.pow(u / 1.04, 2.2), 0, 1);
      const wave = Math.sin(ang + lx * (isQuay ? 0.085 : 0.11) + hash1(Math.floor(lx / 16), c.seed + 23) * 2.4);
      const surge = (wave * 0.5 + 0.5) * env;
      const n = vnoise(lx / 7.0 + Math.cos(ang) * 0.5, 1.5 + Math.sin(ang) * 0.4, c.seed + 29);
      if (surge * n > 0.26) {
        const py = Math.round(c.Y(0.3 + (1 - surge) * 1.1));
        if (py >= Y0 && py < Y1) {
          const col = isQuay
            ? (surge > 0.72 && n > 0.58 ? P.cloud[1]! : n > 0.48 ? P.jade[0]! : P.jade[2]!)
            : (surge > 0.70 && n > 0.56 ? P.jade[0]! : n > 0.46 ? P.jade[1]! : P.jade[2]!);
          b.set(x, py, col);
          // For recessed lagoon stilt bases, add a whisper-thin dark capillary water trough directly above the bright glint
          if (!isQuay && surge > 0.52 && py - 1 >= Y0 && ((x + f) & 1) === 0) {
            b.set(x, py - 1, P.karst[6]!);
          }
        }
      }
      // Faint outer capillary lap ripple (y = +2..+4, dithered -> airy water shimmer)
      const outer = Math.sin(ang - 1.8 + lx * 0.075);
      if (outer > 0.16 && env > 0.20 && n > 0.46 && ((x + f) & 1) === 0) {
        const oy = Math.round(c.Y(1.8 + (outer - 0.16) * 1.9));
        if (oy >= Y0 && oy < Y1) {
          b.set(x, oy, isQuay && outer > 0.64 && n > 0.60 ? P.jade[0]! : P.jade[2]!);
        }
      }
    }
  },
});

// ---------------------------------------------------------------------------
// Dry mossy karst cliff-corbel rockwork (Round 44 W23): terraced weathered limestone outcrops
// with ragged dipping undercut roots & mossy upper ledges that blend seamlessly into cliff faces
// (ZERO flat horizontal bottom edge, ZERO waterline cyan pixels, ZERO P.ink!).
// ---------------------------------------------------------------------------
export interface CliffCorbelP {
  /** Horizontal span of the terraced cliff-corbel crag cluster, px. */
  w: number;
  /** Peak vertical rise above anchor y = 0, px. */
  h?: number;
  /** Crisp shadowed karst underside silhouette instead of Bayer stipple (for corbels projecting over open sky). */
  solid?: boolean;
}

export const cliffcorbel = definePainter<CliffCorbelP>("cliffcorbel", {
  bounds(p) {
    const hw = Math.max(24, p.w * 0.5);
    const hh = Math.max(24, p.h ?? 46);
    return [-hw - 8, -hh - 10, hw + 8, Math.round(hh * 0.75) + 10];
  },
  paint(c, p) {
    const b = c.buf;
    const hw = Math.max(24, p.w * 0.5);
    const hh = Math.max(24, p.h ?? 46);
    const botMax = Math.round(hh * 0.65);
    const X0 = Math.max(b.ox, Math.floor(c.X(-hw - 4))), X1 = Math.min(b.x1, Math.ceil(c.X(hw + 4)));
    const Y0 = Math.max(b.oy, Math.floor(c.Y(-hh - 6))), Y1 = Math.min(b.y1, Math.ceil(c.Y(botMax + 6)));
    // 3 overlapping asymmetric limestone crag shoulders tapering naturally into the cliff face below
    // (uses exact prepFace/faceCached engine matching op.rock pixel-for-pixel -> 0 smooth pillow contrast!)
    const lobes: [number, number, number][] = [
      [-hw * 0.46, hh * 0.88, hw * 0.44],
      [hw * 0.04,  hh * 0.74, hw * 0.42],
      [hw * 0.48,  hh * 0.58, hw * 0.40],
    ];
    const nCols = Math.max(1, X1 - X0);
    const lx0 = c.lx(X0 + 0.5), lxStep = c.lx(X0 + 1.5) - lx0;
    const faceOpts = { bed: 28, col: 44, veg: 0.55, shade: 0.26, haze: 0 };
    const fc = prepFace(lx0 + c.seed * 0.13, lxStep, nCols, faceOpts, c.seed + 37);
    for (let x = X0; x < X1; x++) {
      const ix = x - X0;
      const lx = c.lx(x + 0.5);
      let topRise = 0;
      for (const [cx, lh, lhw] of lobes) {
        const u = Math.abs(lx - cx) / Math.max(8, lhw);
        if (u < 1.0) {
          const shoulder = Math.pow(1 - u * u, 0.72) * lh;
          if (shoulder > topRise) topRise = shoulder;
        }
      }
      if (topRise < 3) continue;
      const topY = -topRise + (vnoise1(lx / 7.5, c.seed + 5) - 0.5) * 11;
      // Ragged stepped undercut root tapering naturally downward into the cliff rock (0 flat bottom!)
      const uAll = Math.abs(lx) / Math.max(1, hw);
      const botDrop = Math.max(4, (1 - uAll * uAll) * botMax * (0.55 + 0.45 * vnoise1(lx / 10, c.seed + 11)));
      const yA = Math.max(Y0, Math.floor(c.Y(topY)));
      const yB = Math.min(Y1, Math.ceil(c.Y(botDrop)));
      const mossD = 4 + 6 * vnoise1(lx / 5.8, c.seed + 17);
      const expTop = Math.exp(topY / 380);
      for (let y = yA; y < yB; y++) {
        const ly = c.ly(y + 0.5);
        if (ly < topY || ly > botDrop) continue;
        const dTop = ly - topY;
        const dBot = botDrop - ly;
        // Feather bottom undercut root seamlessly into cliff rock via Bayer & dipping strata noise
        // (when p.solid is true, keep a crisp shadowed karst crag overhang against open sky — 0 stray dots!)
        if (!p.solid && dBot < 14) {
          const fade = dBot / 14;
          const fn = vnoise(lx / 5.5, ly / 5.5, c.seed + 23);
          if (bayer4(x, y) >= fade * (0.55 + 0.65 * fn)) continue;
        }
        if (p.solid && dBot < 3.5) {
          b.set(x, y, P.karst[8]!);
          continue;
        }
        // Clinging alpine moss cap along the upper terraced crag shoulders
        if (dTop < mossD) {
          const mn = vnoise(lx / 3.8, ly / 3.6, c.seed + 29);
          if (dTop < 2.0 && lx < hw * 0.25 && mn > 0.35) {
            b.set(x, y, P.moss[3]!);
          } else if (dTop > mossD - 2.0) {
            b.set(x, y, P.pine[3]!);
          } else {
            b.set(x, y, mn > 0.50 ? P.moss[4]! : P.moss[5]!);
          }
          continue;
        }
        // Chiseled stratified cool-slate karst rock matching op.rock's exact bedding fractures (unified P.karst, 0 P.ink!)
        const F = faceCached(fc, ix, lx + c.seed * 0.13, ly, dTop, faceOpts, c.d, expTop);
        const lit = clamp(F.t + ((lx + hw) / (2 * hw) - 0.35) * 0.24 + (dTop / Math.max(12, botDrop - topY)) * 0.18, 0.14, 0.96);
        b.set(x, y, F.mat === "moss" ? tone(P.moss, clamp(lit + 0.12, 0.24, 0.94), x, y, 0.16) : tone(P.karst, lit, x, y, 0.14));
      }
    }
  },
});

// ---------------------------------------------------------------------------
// Distant Kagami mid-plane sea-stack wet-limestone tide rims & feathered lake mist skirts
// (Round 47 W26): strictly ly <= 0 so Kagami's mirror shader reflects both the damp dark
// wet-limestone waterline rim and silky drifting mist curls cleanly into the glassy lake
// with ZERO reflection clip, ZERO P.ink, and ZERO pixels painted in open water gaps!
// ---------------------------------------------------------------------------
export interface SeaStackBaseP {
  /** Individual sea-stack horizontal waterline footprints [x0, x1] in local plane px. */
  spans: [number, number][];
  /** Peak low mist skirt height above y = 0, px (default 24). */
  mistH?: number;
  /** Phase offset in radians. */
  phase?: number;
  /** 0..5 seamless 6-frame mist skirt & waterline meniscus cycle. */
  frame?: number;
}

export const seastackbase = definePainter<SeaStackBaseP>("seastackbase", {
  bounds(p) {
    let x0 = Infinity, x1 = -Infinity;
    for (const [a, q] of p.spans) { if (a < x0) x0 = a; if (q > x1) x1 = q; }
    const mh = Math.max(14, p.mistH ?? 24);
    return [x0 - 28, -mh - 10, x1 + 28, 2];
  },
  paint(c, p) {
    const b = c.buf;
    const f = ((p.frame ?? 0) % 6 + 6) % 6;
    const pfA = f / 6, pfB = ((f + 3) % 6) / 6;
    const wA = 0.5 - 0.5 * Math.cos((f / 6) * Math.PI * 2);
    const ang = (f / 6) * Math.PI * 2 + (p.phase ?? 0);
    const mh = Math.max(14, p.mistH ?? 24);
    let minX = Infinity, maxX = -Infinity;
    for (const [a, q] of p.spans) { if (a < minX) minX = a; if (q > maxX) maxX = q; }
    const X0 = Math.max(b.ox, Math.floor(c.X(minX - 24))), X1 = Math.min(b.x1, Math.ceil(c.X(maxX + 24)));
    const Y0 = Math.max(b.oy, Math.floor(c.Y(-mh - 6))), Y1 = Math.min(b.y1, Math.ceil(c.Y(0)));

    // 1. Damp wet-limestone waterline tide rim strictly over each sea-stack rock footprint (ly = -13..0, 0 P.ink!)
    const tideH = 12;
    for (const [sx0, sx1] of p.spans) {
      const sw = Math.max(8, sx1 - sx0);
      const cx = (sx0 + sx1) * 0.5;
      const hw = sw * 0.5;
      const tx0 = Math.max(X0, Math.floor(c.X(sx0))), tx1 = Math.min(X1, Math.ceil(c.X(sx1)));
      const ty0 = Math.max(Y0, Math.floor(c.Y(-tideH - 2))), ty1 = Y1;
      for (let y = ty0; y < ty1; y++) {
        const ly = c.ly(y + 0.5);
        if (ly > 0 || ly < -tideH) continue;
        const up = -ly;
        const upFrac = up / tideH;
        for (let x = tx0; x < tx1; x++) {
          const lx = c.lx(x + 0.5);
          if (lx < sx0 || lx > sx1) continue;
          const u = Math.abs(lx - cx) / Math.max(1, hw);
          const edgeEnv = clamp(1 - Math.pow(u, 3.2), 0, 1);
          const waveTop = 0.72 + 0.34 * vnoise1(lx / 9.0, c.seed + 11);
          const localFrac = upFrac / waveTop;
          if (localFrac >= 1.0) continue;
          const dampCov = Math.pow(1 - localFrac, 1.3) * edgeEnv;
          const rn = vnoise(lx / 5.5, ly / 4.0, c.seed + 17);
          // Delicate broken sky-jade meniscus & dark capillary water contact right on the bottom 2px (ly = -2..0)
          if (up <= 1.8) {
            const menWave = Math.sin(ang + lx * 0.14 + hash1(Math.floor(lx / 10), c.seed + 23) * 2.5);
            if (up <= 0.95 && menWave > 0.12 && rn > 0.38) {
              b.set(x, y, menWave > 0.68 && rn > 0.56 ? P.cloud[1]! : P.jade[0]!);
              continue;
            }
            if (edgeEnv > 0.25 && bayer4(x, y) < 0.72) {
              b.set(x, y, P.karst[7]!);
              continue;
            }
          }
          if (bayer4(x, y) < Math.min(0.68, dampCov * (0.62 + 0.58 * rn))) {
            const col = localFrac > 0.52 && rn > 0.68
              ? P.pine[3]!
              : localFrac < 0.38 ? P.karst[7]! : P.karst[6]!;
            b.set(x, y, col);
          }
        }
      }
    }

    // 2. Soft feathered low lake-surface mist skirt curling organically around sea-stack shoulders (strictly ly <= 0!)
    for (let y = Y0; y < Y1; y++) {
      const ly = c.ly(y + 0.5);
      if (ly > -0.5 || ly < -mh) continue;
      const up = -ly;
      const ny = up / mh;
      const yEnv = Math.pow(Math.max(0, 1 - ny), 1.45) * clamp(up / 2.4, 0.35, 1.0);
      if (yEnv < 0.08) continue;
      for (let x = X0; x < X1; x++) {
        const lx = c.lx(x + 0.5);
        // Strongest softly hugging the outer flanks & bays around each sea-stack foot
        let xEnv = 0;
        for (const [sx0, sx1] of p.spans) {
          const cx = (sx0 + sx1) * 0.5;
          const spanHw = (sx1 - sx0) * 0.5 + 22;
          const u = Math.abs(lx - cx) / Math.max(12, spanHw);
          if (u < 1.0) {
            const e = Math.pow(1 - u * u, 1.25);
            if (e > xEnv) xEnv = e;
          }
        }
        if (xEnv < 0.08) continue;
        const nA = fbm((lx - pfA * 14) / 18, (ly + pfA * 8) / 8.5, c.seed + 31, 2);
        const nB = fbm((lx - pfB * 14) / 18, (ly + pfB * 8) / 8.5, c.seed + 31, 2);
        const billow = wA * nA + (1 - wA) * nB;
        const dens = yEnv * xEnv * Math.max(0, billow * 1.28 - 0.36);
        if (dens <= 0.04) continue;
        // Delicate translucent ordered Bayer feathering (peaking ~44% opacity -> never solid white chalk ovals!)
        if (bayer4(x, y) >= Math.min(0.46, dens * 0.94)) continue;
        b.set(x, y, dens > 0.32 ? P.cloud[1]! : dens > 0.18 ? P.cloud[2]! : P.jade[0]!);
      }
    }
  },
});
