// Neutral stand-ins for Shanshui (no environment owner yet): the Silk Line's cable and cars,
// and stone pillars in flat values (a lit top, a lit west edge, the body, a shaded east edge;
// the silhouette stepped, never textured), to be replaced in the same slots.

import { definePainter, type PaintCtx } from "../painter.ts";
import { P } from "../palette.ts";
import { IdxBuf, clamp, fbm, fbm1, flatStep, hash, hash1, rng, tone, vnoise, vnoise1 } from "../raster.ts";
import { faceCached, prepFace } from "../library/opening/face.ts";
import { needlePad } from "../library/opening/flora.ts";

function rect(c: PaintCtx, x0: number, y0: number, x1: number, y1: number, col: number | ((x: number, y: number) => number)): void {
  const X0 = Math.round(c.X(x0)), X1 = Math.round(c.X(x1)), Y0 = Math.round(c.Y(y0)), Y1 = Math.round(c.Y(y1));
  for (let y = Math.max(Y0, c.buf.oy); y < Math.min(Y1, c.buf.y1); y++) {
    for (let x = Math.max(X0, c.buf.ox); x < Math.min(X1, c.buf.x1); x++) {
      const v = typeof col === "number" ? col : col(x, y);
      if (v) c.buf.set(x, y, v);
    }
  }
}

// --- a stone pillar ----------------------------------------------------------------------------

export interface PillarP {
  /** Width and height, px; anchor at the top, centre. */
  w: number;
  h: number;
  /** A flat green band on its crown (the pillars of the forest carry trees; Kumoji's do not). */
  crown?: boolean;
  /** Atmospheric distance haze (0..1) softening distant pillar waterfalls into misty silver-aqua instead of stark #ffffff. */
  haze?: number;
  /** Flared karst spur seat for narrow viaduct arch piers: tucks cleanly inside the pier shaft (<=48px) at ly=0 then flares rapidly into wide mossy rock shoulders below the arch sill so 0px blocks open vaulted arches! */
  spur?: boolean;
  /** Sculpt exposed rock shoulders outside the central ±62px masonry pier footing into stepped mossy karst slopes (no flat tabletop under open Zhaozhou arches). */
  shoulder?: boolean | "east";
  /** Omit static summit pines on crown:true so an animated crownPinesOnly sprite can sway cleanly (0 ghost doubles!). */
  noCrownPines?: boolean;
  /** Paint ONLY the animated 8-frame alpine-swaying summit pines atop a crown:true karst peak (compact crown-only bounds!). */
  crownPinesOnly?: boolean;
  /** 0..7 seamless 8-frame alpine wind sway cycle for crownPinesOnly. */
  frame?: number;
  /** Breeze phase offset in radians for crownPinesOnly. */
  phase?: number;
  /**
   * Depths [ly0, ly1) over which the waterfall is left out of the plate for its flow layer (a flowOnly sprite with the
   * same params and seed, drawn under the plate), which paints it there, moving.
   */
  fallCut?: [number, number];
  /** Paint ONLY the waterfall across fallCut, frame `frame` of FALL_FRAMES (its foam running down), within [fx0, fx1]. */
  flowOnly?: boolean;
  fx0?: number;
  fx1?: number;
}

function wfHash(x: number, y: number, sd: number): number {
  let hh = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(sd | 0, 0x9e3779b1);
  hh = Math.imul(hh ^ (hh >>> 15), 0x85ebca6b);
  hh = Math.imul(hh ^ (hh >>> 13), 0xc2b2ae35);
  hh ^= hh >>> 16;
  return (hh >>> 0) / 4294967296;
}
function wfVnoise1(x: number, sd: number): number {
  const xi = Math.floor(x), f = x - xi, sf = f * f * (3 - 2 * f);
  const a = wfHash(xi, 0x5bd1e995, sd), b0 = wfHash(xi + 1, 0x5bd1e995, sd);
  return a + (b0 - a) * sf;
}
/** The waterfall's two-octave noise at one pixel: the same values the pillar's scanline cache (wfRowFbm2) gives. */
function wfFbm2(lx: number, invX: number, yv: number, sd0: number, sd1: number): number {
  const y0i = Math.floor(yv), g0 = yv - y0i, fy0 = g0 * g0 * (3 - 2 * g0);
  const yv1 = yv * 2.03, y1i = Math.floor(yv1), g1 = yv1 - y1i, fy1 = g1 * g1 * (3 - 2 * g1);
  const x0 = lx * invX, xi0 = Math.floor(x0), f0 = x0 - xi0, sf0 = f0 * f0 * (3 - 2 * f0);
  const a = wfHash(xi0, y0i, sd0), c0 = wfHash(xi0, y0i + 1, sd0);
  const b0 = wfHash(xi0 + 1, y0i, sd0), d0 = wfHash(xi0 + 1, y0i + 1, sd0);
  const v0a = a + (c0 - a) * fy0, v0b = b0 + (d0 - b0) * fy0;
  const x1 = x0 * 2.03, xi1 = Math.floor(x1), f1 = x1 - xi1, sf1 = f1 * f1 * (3 - 2 * f1);
  const a1 = wfHash(xi1, y1i, sd1), c1 = wfHash(xi1, y1i + 1, sd1);
  const b1 = wfHash(xi1 + 1, y1i, sd1), d1 = wfHash(xi1 + 1, y1i + 1, sd1);
  const v1a = a1 + (c1 - a1) * fy1, v1b = b1 + (d1 - b1) * fy1;
  return ((v0a + (v0b - v0a) * sf0) * 0.5 + (v1a + (v1b - v1a) * sf1) * 0.25) / 0.75;
}

/**
 * A pillar's shape, shared by its paint and its waterfall's flow layer: the flanks at each depth, the crown's
 * silhouette, and where its waterfall runs (whether it has one, its line across the face, its width and length).
 */
function pillarShape(p: PillarP, seed: number) {
  const hw = Math.max(6, p.w / 2);
  const crown = !!p.crown;
  const spur = !!p.spur;
  const shoulderOpt = p.shoulder;
  const monumental = p.w >= 260;
  const block = monumental ? clamp(p.w * 0.22, 92, 165) : Math.max(46, p.w * 1.15);
  const leanAmp = monumental ? Math.min(12, hw * 0.03) * (hash1(3, seed) - 0.5) * 2 : Math.min(hw * 0.22, 16) * (hash1(3, seed) - 0.5) * 2;
  const smooth = (t: number): number => {
    const q = clamp(t, 0, 1);
    return q * q * (3 - 2 * q);
  };
  // Continuous stepped karst flank profile: eroded ledges, jutting cliff shoulders & organic
  // crags. Monumental architectural spires (Peak Needle / East Pavilion, w >= 260) keep inward
  // indent <= 22px (0px at top ly < 16) so walkways & cliff struts stay 100% buried in solid rock
  // while jutting outward in dramatic stepped mossy karst outcrops!
  const flanksAt = (ly: number): [number, number] => {
    const v = clamp(ly / Math.max(1, p.h), 0, 1);
    if (monumental) {
      const topLock = crown ? smooth(ly / 28) : smooth((ly - 14) / 36);
      const stepM = (side: number): number => {
        const yS = ly + side * block * 0.41;
        const k = Math.floor(yS / block);
        const f = (yS - k * block) / block;
        const a0 = hash(k, side + 1, seed);
        const a1 = hash(k + 1, side + 1, seed);
        const tr = smooth((f - 0.78) / 0.22);
        const shelf = a0 + (a1 - a0) * tr; // 0..1
        // Outward-biased jutting limestone strata shoulders (-16px .. +68px) + multi-octave crags
        const crag = (fbm1(ly / 54 + side * 5.7, seed + 13, 3) - 0.42) * 34
          + (vnoise1(ly / 19 + side * 11.3, seed + 15) - 0.5) * 14;
        const delta = clamp(((shelf - 0.22) * 76 + crag) * topLock, -20, Math.min(78, hw * 0.21));
        return hw + delta;
      };
      return [-stepM(0), stepM(1)];
    }
    if (spur) {
      // Flared Zhangjiajie karst spur catching a viaduct arch pier: starts tucked cleanly inside ±46px
      // at the arch sill (0px peeking into open vaulted arches!) and flares rapidly across ly=4..34
      // into rugged mossy karst shoulders clasping BOTH battered plinths & 3D recessed inner vault walls!
      const flare = smooth((ly - 4) / 30);
      const topHW = Math.min(46, hw * 0.56);
      const center = leanAmp * 0.65 * Math.sin(v * Math.PI * 1.1) * flare;
      const stepS = (side: number): number => {
        const yS = ly + side * block * 0.37;
        const k = Math.floor(yS / block);
        const f = (yS - k * block) / block;
        const a0 = (hash(k, side + 1, seed) - 0.36) * 0.28;
        const a1 = (hash(k + 1, side + 1, seed) - 0.36) * 0.28;
        const tr = smooth((f - 0.80) / 0.20);
        const shelf = a0 + (a1 - a0) * tr;
        const crag = (vnoise1(ly / 15 + side * 7.3, seed + 13) - 0.5) * Math.min(9, hw * 0.16) * flare;
        const bodyHW = hw * (1.02 + 0.14 * v + shelf) + crag;
        return topHW + (bodyHW - topHW) * flare;
      };
      return [center - stepS(0), center + stepS(1)];
    }
    const center = leanAmp * Math.sin(v * Math.PI * 1.15) + (fbm1(ly / Math.max(90, p.w * 2.2), seed + 7, 2) - 0.5) * Math.min(18, hw * 0.28);
    const stepAt = (side: number): number => {
      const yS = ly + side * block * 0.37;
      const k = Math.floor(yS / block);
      const f = (yS - k * block) / block;
      const a0 = (hash(k, side + 1, seed) - 0.48) * 0.34;
      const a1 = (hash(k + 1, side + 1, seed) - 0.48) * 0.34;
      // Steep rocky transition across the last 18% of each stratum block (chipped ledges, not square steps)
      const tr = smooth((f - 0.82) / 0.18);
      const shelf = a0 + (a1 - a0) * tr;
      // Subtle crown taper & lower buttress flare
      const taper = crown ? (0.86 + 0.14 * smooth(ly / Math.max(24, hw * 1.4))) * (1 + 0.12 * v * v) : (1 + 0.08 * v);
      const crag = (vnoise1(ly / 15 + side * 7.3, seed + 13) - 0.5) * Math.min(7, hw * 0.16);
      return hw * taper * (1 + shelf) + crag;
    };
    return [center - stepAt(0), center + stepAt(1)];
  };
  // Sculpted asymmetric Zhangjiajie karst summit crag when crown=true (jagged off-center limestone
  // peak + offset stepped rock shoulder + sloped flank drop-offs — zero flat horizontal tabletop!);
  // flush cut bearing top when crown=false. Hoisted once per column into topYCol[] (0 inner-loop cost!).
  const peakOff = (hash1(5, seed) - 0.5) * 0.72;
  const shOff = peakOff > 0 ? -0.46 - 0.24 * hash1(6, seed) : 0.46 + 0.24 * hash1(6, seed);
  const peakAmp = Math.min(44, hw * 0.64);
  const shAmp = Math.min(24, hw * 0.36);
  const topAt = (lx: number): number => {
    if (shoulderOpt) {
      // Organic stepped mossy limestone cliff shoulders sloping down outside the masonry pier seat
      // ("east" starts at lx > 130 so 266.0 H keeps solid rock airtight beneath both the station abutment
      // AND the recessed 3D barrel-vault inner pier wall at 267.09..267.24 H!)
      const shStart = shoulderOpt === "east" ? 130 : 62;
      const onSide = shoulderOpt === "east" ? lx > shStart : Math.abs(lx) > shStart;
      if (!onSide) return 0;
      const ax = Math.abs(lx);
      const uo = clamp((ax - shStart) / Math.max(36, hw - shStart), 0, 1);
      const slope = Math.pow(uo, 1.2) * Math.min(36, hw * 0.14);
      const step = Math.floor(uo * 3.2) * 3.5;
      const crag = (fbm1(lx / 22, seed + 19, 3) - 0.35) * 14 * smooth(uo / 0.25)
        + (vnoise1(lx / 6.5, seed + 23) - 0.5) * 4.5 * smooth(uo / 0.2);
      return Math.max(0, slope + step + crag);
    }
    if (!crown) return 0;
    const u = clamp(lx / Math.max(1, hw * 1.15), -1.1, 1.1);
    const edgeDrop = Math.pow(Math.abs(u), 1.65) * Math.min(44, hw * 0.54);
    const spire = Math.exp(-(((u - peakOff) / 0.40) ** 2)) * peakAmp;
    const shoulder = Math.exp(-(((u - shOff) / 0.34) ** 2)) * shAmp;
    const crag = (fbm1(lx / Math.max(9, hw * 0.38), seed + 19, 3) - 0.5) * Math.min(24, hw * 0.36)
      + (vnoise1(lx / 5.5, seed + 23) - 0.5) * 5.0;
    return edgeDrop - spire - shoulder + crag;
  };
  // Waterfall cascades: flow continuously from mossy crown down into the lower sea of mist
  // (never quitting mid-cliff on dry bare rock during Silk Line climbs!)
  const hasFall = crown && p.w >= 54 && hash1(9, seed + 41) < 0.48;
  const fallU = monumental
    ? (hash1(10, seed + 41) < 0.5 ? -0.34 : 0.36) + (hash1(12, seed + 41) - 0.5) * 0.12
    : (hash1(10, seed + 41) - 0.5) * 0.65;
  const fallW = monumental ? clamp(p.w * 0.055, 22, 36) : clamp(p.w * 0.055, 2.4, 5.4);
  const fallLen = p.h * 1.04;
  return { hw, crown, spur, shoulderOpt, monumental, block, leanAmp, smooth, flanksAt, peakOff, shOff, peakAmp, shAmp, topAt, hasFall, fallU, fallW, fallLen };
}

/** The waterfall flow layer's loop: FALL_FRAMES frames, its foam dashes running FALL_PERIOD px down per loop. */
export const FALL_FRAMES = 8;
const FALL_PERIOD_BROAD = 48;
const FALL_PERIOD_THREAD = 32;

type PillarShape = ReturnType<typeof pillarShape>;

/**
 * One pixel of a pillar's waterfall as the plate paints it (0 where there is no water): the same strands, ribbon,
 * mist and colours, reckoned per pixel instead of through the paint's scanline caches. `flow` (px) runs foam dashes
 * down the water's own colours; 0 is the still waterfall.
 */
function fallPixel(S: PillarShape, seed: number, ph: number, haze: number, lx: number, ly: number, flow: number | null): number {
  const { hasFall, flanksAt, topAt, crown, shoulderOpt, monumental, fallU, fallW, fallLen, smooth } = S;
  if (!hasFall || ly < 0) return 0;
  const [fl, fr] = flanksAt(Math.max(0, ly));
  if (lx < fl || lx > fr) return 0;
  const depth = ly - (crown || shoulderOpt ? topAt(lx) : 0);
  if (depth <= 4 || depth >= fallLen) return 0;
  const span = Math.max(2, fr - fl);
  const lowerBloom = smooth((ly / Math.max(1, ph) - 0.74) / 0.24);
  const fcx = (fl + fr) * 0.5 + fallU * span * 0.46 + Math.sin(depth / 58 + seed) * (monumental ? 5.0 : 2.2) + (wfVnoise1(depth / 46, seed + 43) - 0.5) * (monumental ? 8.0 : 3.5);
  const fx = lx - fcx;
  // foam dashes: 2 px (1 px on a thread) columns along the water's own line, each its own phase and dash length
  // (0 none, 1 its body, 2 its leading pixel, a shade stronger)
  const dash = (): number => {
    if (flow === null) return 0;
    const per = monumental ? FALL_PERIOD_BROAD : FALL_PERIOD_THREAD;
    const ck = Math.floor(fx / (monumental ? 2 : 1)) + 4096;
    if (hash1(ck, seed + 73) < 0.2) return 0;
    const len = 3 + Math.floor(hash1(ck, seed + 72) * (monumental ? 6 : 4)); // (r8 #4) thread dashes 3-6 px: they read far off
    const t = (((depth - flow + hash1(ck, seed + 71) * per) % per) + per) % per;
    return t < len - 1 ? 1 : t < len ? 2 : 0;
  };
  const lit = (col: number): number => {
    const k = dash();
    if (!k) return col;
    if (col === P.cloud[0] || col === P.cloud[1]) return k === 2 ? P.jade[1]! : P.jade[0]!;
    if (col === P.cloud[3]) return P.cloud[1]!;
    if (col === P.jade[2]) return P.jade[0]!;
    return P.cloud[0]!;
  };
  if (monumental) {
    const tierCycle = ((depth + 140) % 360) / 360;
    const nearTier = Math.exp(-Math.pow((tierCycle - 0.5) / 0.11, 2));
    const fhw = fallW * (0.85 + 0.42 * smooth(depth / fallLen) + 0.35 * nearTier + 0.85 * lowerBloom);
    const fu = Math.abs(fx) / Math.max(4, fhw);
    if (fu >= 1.45) return 0;
    let stVal = 0;
    if (fu < 1.25) {
      const ampS = 3 + 4 * nearTier, baseS = fhw / 3.4, d28 = depth / 28;
      for (let s = 0; s < 4; s++) {
        const scx = (-0.58 + (1.16 * s) / 3) * fhw + Math.sin(depth / (40 + s * 9) + seed + s * 2.3) * ampS;
        const shw = Math.max(2.6, baseS * (0.8 + 0.45 * wfVnoise1(d28 + s * 3, seed + 44)));
        const du = Math.abs(fx - scx) / shw;
        if (du < 1.15) stVal = Math.max(stVal, Math.pow(Math.max(0, 1 - du / 1.15), 0.72));
      }
    }
    const fn = wfFbm2(lx, 1 / 3.6, ly / 24, seed + 45, seed + 146);
    const spray = wfFbm2(lx, 1 / 9.0, ly / 11, seed + 46, seed + 147);
    const tierMist = Math.max(nearTier, lowerBloom * 1.05) * Math.max(0, 1 - fu / 1.42) * (0.54 + 0.66 * spray);
    const cov = Math.max(stVal * (0.55 + 0.48 * fn) * (1 - lowerBloom * 0.40), tierMist);
    if (cov <= 0.36) return 0;
    if (tierMist > stVal * 0.72 && (nearTier > 0.24 || lowerBloom > 0.20)) return cov > 0.66 && haze < 0.22 ? P.cloud[0]! : cov > 0.50 ? P.cloud[1]! : P.cloud[2]!;
    if (cov < 0.48) return fx > 0 ? P.jade[2]! : P.cloud[2]!;
    if (haze >= 0.22) return lit(fn > 0.56 ? P.cloud[1]! : fn > 0.36 ? P.cloud[2]! : P.jade[0]!);
    return lit(fn > 0.62 ? P.cloud[0]! : fn > 0.42 ? P.cloud[1]! : P.jade[0]!);
  }
  const tierCycle = ((depth + 110) % 280) / 280;
  const nearTier = Math.exp(-Math.pow((tierCycle - 0.5) / 0.10, 2));
  const fhw = fallW * (0.82 + 0.38 * smooth(depth / fallLen) + 0.62 * nearTier + 1.55 * lowerBloom) * (0.86 + 0.28 * vnoise1(depth / 18, seed + 44));
  const fu = Math.abs(fx) / Math.max(1.0, fhw);
  if (fu >= 1.42) return 0;
  const fn = wfFbm2(lx, 1 / 2.6, ly / 18, seed + 45, seed + 146);
  const spray = wfFbm2(lx, 1 / 7.5, ly / 9.5, seed + 46, seed + 147);
  const puff = Math.max(nearTier * (0.82 + haze * 0.25), lowerBloom * 1.10) * Math.max(0, 1 - fu / 1.38) * (0.52 + 0.68 * spray);
  const ribbon = fu < 1.0 ? (0.64 + 0.36 * fn) * (1 - fu * fu * 0.80) * (1 - lowerBloom * 0.42) : 0;
  const cov = Math.max(ribbon, puff);
  if (cov <= 0.38) return 0;
  if (puff > ribbon * 0.74 && (nearTier > 0.24 || lowerBloom > 0.18)) {
    return haze >= 0.22 ? (cov > 0.58 ? P.cloud[2]! : P.cloud[3]!) : (cov > 0.66 ? P.cloud[0]! : cov > 0.50 ? P.cloud[1]! : P.cloud[2]!);
  }
  if (haze >= 0.45) return cov < 0.54 ? P.cloud[3]! : lit(fn > 0.54 ? P.cloud[2]! : P.jade[1]!);
  if (haze >= 0.20) return cov < 0.52 ? P.cloud[3]! : lit(fn > 0.58 ? P.cloud[1]! : fn > 0.38 ? P.cloud[2]! : P.jade[1]!);
  return cov < 0.50 ? (fx > 0 ? P.jade[2]! : P.cloud[2]!) : lit(fn > 0.60 ? P.cloud[0]! : fn > 0.42 ? P.cloud[1]! : P.jade[0]!);
}

/** The waterfall across fallCut, frame `frame`: its flow layer, drawn under the plate that leaves it out there. */
function paintFallFlow(c: PaintCtx, p: PillarP, S: PillarShape): void {
  const b = c.buf;
  const [ly0, ly1] = p.fallCut ?? [0, 0];
  const per = S.monumental ? FALL_PERIOD_BROAD : FALL_PERIOD_THREAD;
  const flow = (((p.frame ?? 0) % FALL_FRAMES) * per) / FALL_FRAMES;
  const haze = clamp(p.haze ?? 0, 0, 1);
  const X0 = Math.max(b.ox, Math.floor(c.X(p.fx0 ?? -p.w * 0.5))), X1 = Math.min(b.x1, Math.ceil(c.X(p.fx1 ?? p.w * 0.5)));
  const Y0 = Math.max(b.oy, Math.floor(c.Y(ly0))), Y1 = Math.min(b.y1, Math.ceil(c.Y(ly1)));
  for (let y = Y0; y < Y1; y++) {
    const ly = c.ly(y + 0.5);
    if (ly < ly0 || ly >= ly1) continue;
    for (let x = X0; x < X1; x++) {
      const col = fallPixel(S, c.seed, p.h, haze, c.lx(x + 0.5), ly, flow);
      if (col) b.set(x, y, col);
    }
  }
}

/** Whether a pillar (with its piece's seed) carries a waterfall, so needs a flow layer to run. */
export function pillarHasFall(p: PillarP, seed: number): boolean {
  return pillarShape(p, seed).hasFall;
}

/**
 * The span [fx0, fx1] (local px) a pillar's waterfall covers across depths [ly0, ly1), for its flow layer's bounds;
 * null when the pillar has no waterfall there. `seed` is the pillar piece's.
 */
export function pillarFallSpan(p: PillarP, seed: number, ly0: number, ly1: number): [number, number] | null {
  const S = pillarShape(p, seed);
  if (!S.hasFall) return null;
  const haze = clamp(p.haze ?? 0, 0, 1);
  const reach = S.monumental ? S.fallW * 3.6 + 40 : S.fallW * 4.6 + 12;
  let x0 = Infinity, x1 = -Infinity;
  for (let ly = Math.max(0, ly0); ly < ly1; ly += 1) {
    const [fl, fr] = S.flanksAt(ly);
    const cx = (fl + fr) * 0.5 + S.fallU * Math.max(2, fr - fl) * 0.46;
    for (let lx = Math.floor(Math.max(fl, cx - reach)); lx <= Math.ceil(Math.min(fr, cx + reach)); lx++) {
      if (!fallPixel(S, seed, p.h, haze, lx + 0.5, ly + 0.5, null)) continue;
      if (lx < x0) x0 = lx;
      if (lx + 1 > x1) x1 = lx + 1;
    }
  }
  return x0 < x1 ? [x0 - 2, x1 + 2] : null;
}

/**
 * Sculpted Zhangjiajie / Shanshui limestone karst monolith: craggy stratified rock face (face() +
 * rock-tex.ts), vertical karst flutes, sunlit upper-left bevels, cool-slate crevices, overhanging
 * alpine moss, windswept cliff-top mountain pines (when `crown` is true), delicate thread cascades
 * on broad spires, and mist-softened bases — zero flat grey rectangles or flat green soup-bowls.
 */
export const pillar = definePainter<PillarP>("pillar", {
  bounds(p) {
    const padX = p.w >= 260 ? Math.max(48, Math.ceil(p.w * 0.28)) : Math.max(28, Math.ceil(p.w * 0.48));
    const padTop = p.crown ? Math.max(78, Math.round(Math.min(200, p.w * 0.88))) : 8;
    if (p.crownPinesOnly) {
      return [-p.w * 0.5 - padX, -padTop, p.w * 0.5 + padX, 56];
    }
    if (p.flowOnly) return [p.fx0 ?? -p.w * 0.5, p.fallCut?.[0] ?? 0, p.fx1 ?? p.w * 0.5, p.fallCut?.[1] ?? p.h];
    return [-p.w * 0.5 - padX, -padTop, p.w * 0.5 + padX, p.h + 4];
  },
  paint(c, p) {
    const b = c.buf, d = c.d, seed = c.seed;
    const S = pillarShape(p, seed);
    if (p.flowOnly) { paintFallFlow(c, p, S); return; }
    const { hw, crown, spur, shoulderOpt, monumental, smooth, flanksAt, peakOff, shOff, topAt, hasFall, fallU, fallW, fallLen } = S;

    const padX = monumental ? Math.max(48, Math.ceil(p.w * 0.28)) : Math.max(28, Math.ceil(p.w * 0.48));
    const padTop = crown ? Math.max(78, Math.round(Math.min(200, p.w * 0.88))) : 8;
    const X0 = Math.max(b.ox, Math.floor(c.X(-hw - padX))), X1 = Math.min(b.x1, Math.ceil(c.X(hw + padX)));
    const Y0 = Math.max(b.oy, Math.floor(c.Y(-padTop))), Y1 = Math.min(b.y1, Math.ceil(c.Y(p.crownPinesOnly ? 56 : p.h + 2)));
    if (X0 >= X1 || Y0 >= Y1) return;

    const pHaze = clamp(p.haze ?? 0, 0, 1);
    // the fall's cleft reaches a little below the moss cushion's deepest edge (its cap and the tufts hanging off it)
    const cleftD = 5 + Math.min(11, hw * 0.16) + 9;
    // 1. Paint sculpted karst monolith body, moss cap, ledges, cascade, and mist-softened foot (skipped when crownPinesOnly!)
    if (!p.crownPinesOnly) {
    const faceOpts = {
      col: monumental ? 28 : Math.max(10, Math.round(p.w * 0.16)),
      bed: monumental ? 56 : Math.max(32, Math.round(p.w * 0.44)),
      veg: crown ? 0.66 : 0.36,
      shade: crown ? 0.06 : 0.12,
      haze: Math.max(crown ? 0.12 : 0.04, pHaze * 0.78),
    };
    const seedOff = hash1(17, seed) * 2400;
    const nCols = X1 - X0;
    const lx0 = c.lx(X0 + 0.5);
    const lxStep = c.lx(X0 + 1.5) - lx0;
    // Column-hoisted top silhouette + Math.exp(ty / 380) + face() lx-only noise (bit-identical, zero GC allocs!)
    const topYCol = new Float64Array(nCols);
    const expTopCol = new Float64Array(nCols);
    if (crown || shoulderOpt) {
      for (let i = 0; i < nCols; i++) {
        const ty = topAt(lx0 + i * lxStep);
        topYCol[i] = ty;
        expTopCol[i] = Math.exp(ty / 380);
      }
    } else {
      expTopCol.fill(1);
    }
    const fc = prepFace(lx0 + seedOff, lxStep, nCols, faceOpts, seed);
    const invFluteDen = 1 / Math.max(7, hw * 0.26);
    const fluteSeed = seed * 0.01;
    const fS0 = seed + 51, fS1 = seed + 152;
    const fallHaze = pHaze;
    // Round 41 W20: East Pavilion's lone play-plane crown pillar (w = 633.6 px, haze = 0) gets a natural
    // recessed wet-limestone rock shadow cleft behind white-haired Kite Master (kite-master-pav at lx=-211, ly=1632)
    // so the pale figure reads cleanly against cool damp karst slate (0 P.ink, 0.0 ms runtime cost).
    const isEastPav = crown && pHaze < 0.05 && p.w >= 560 && p.w <= 700;
    const rightRim = Math.max(1.4, 1.1 / Math.max(d, 0.25));
    const pxBuf = b.px;
    const bufW = b.w, bufOx = b.ox, bufOy = b.oy;
    const karstRamp = P.karst, karstMax = karstRamp.length - 1;
    const rangeRamp = P.range, rangeMax = rangeRamp.length - 1;
    const mossRamp = P.moss, mossMax = mossRamp.length - 1;
    const stoneRamp = P.stone, stoneMax = stoneRamp.length - 1;
    const B4_T = [
      0.5 / 16, 8.5 / 16, 2.5 / 16, 10.5 / 16,
      12.5 / 16, 4.5 / 16, 14.5 / 16, 6.5 / 16,
      3.5 / 16, 11.5 / 16, 1.5 / 16, 9.5 / 16,
      15.5 / 16, 7.5 / 16, 13.5 / 16, 5.5 / 16,
    ];
    // Local 2D fbm scanline cache for monumental waterfall (fn + spray: eliminates 16 cross-module hashes/px!)
    const wfRowFbm2 = (
      lx: number, invX: number, y0i: number, fy0: number, y1i: number, fy1: number, sd0: number, sd1: number,
      st: { x0i: number; v0a: number; v0b: number; x1i: number; v1a: number; v1b: number },
    ): number => {
      const x0 = lx * invX, xi0 = Math.floor(x0), f0 = x0 - xi0, sf0 = f0 * f0 * (3 - 2 * f0);
      if (xi0 !== st.x0i) {
        st.x0i = xi0;
        const a = wfHash(xi0, y0i, sd0), c0 = wfHash(xi0, y0i + 1, sd0);
        const b0 = wfHash(xi0 + 1, y0i, sd0), d0 = wfHash(xi0 + 1, y0i + 1, sd0);
        st.v0a = a + (c0 - a) * fy0; st.v0b = b0 + (d0 - b0) * fy0;
      }
      const x1 = x0 * 2.03, xi1 = Math.floor(x1), f1 = x1 - xi1, sf1 = f1 * f1 * (3 - 2 * f1);
      if (xi1 !== st.x1i) {
        st.x1i = xi1;
        const a = wfHash(xi1, y1i, sd1), c1 = wfHash(xi1, y1i + 1, sd1);
        const b1 = wfHash(xi1 + 1, y1i, sd1), d1 = wfHash(xi1 + 1, y1i + 1, sd1);
        st.v1a = a + (c1 - a) * fy1; st.v1b = b1 + (d1 - b1) * fy1;
      }
      return ((st.v0a + (st.v0b - st.v0a) * sf0) * 0.5 + (st.v1a + (st.v1b - st.v1a) * sf1) * 0.25) / 0.75;
    };
    const wfFnSt = { x0i: -0x7fffffff, v0a: 0, v0b: 0, x1i: -0x7fffffff, v1a: 0, v1b: 0 };
    const wfSpSt = { x0i: -0x7fffffff, v0a: 0, v0b: 0, x1i: -0x7fffffff, v1a: 0, v1b: 0 };
    // Scanline 1D-noise cell caches for fluteN & fluteSlope (xi stays constant for 40..80 consecutive pixels!)
    let fn0Xi = -0x7fffffff, fn0A = 0, fn0B = 0;
    let fn1Xi = -0x7fffffff, fn1A = 0, fn1B = 0;
    let fs0Xi = -0x7fffffff, fs0A = 0, fs0B = 0;
    let fs1Xi = -0x7fffffff, fs1A = 0, fs1B = 0;

    // 1. Paint sculpted karst monolith body, moss cap, ledges, cascade, and mist-softened foot
    for (let y = Y0; y < Y1; y++) {
      const ly = c.ly(y + 0.5);
      if (ly < -padTop * 0.6 || ly > p.h) continue;
      const [fl, fr] = flanksAt(Math.max(0, ly));
      const [flA, frA] = flanksAt(Math.max(0, ly - 5));
      const span = Math.max(2, fr - fl);
      const invSpan = 1 / span;
      const mistStart = crown ? Math.max(0.42, 0.76 - pHaze * 0.36) : 0.76;
      const mistK = crown ? smooth((ly / Math.max(1, p.h) - mistStart) / Math.max(0.05, 1 - mistStart)) : 0;
      const lowerBloom = hasFall ? smooth((ly / Math.max(1, p.h) - 0.74) / 0.24) : 0;
      const xStart = Math.max(X0, Math.floor(c.X(fl)));
      const xEnd = Math.min(X1, Math.ceil(c.X(fr)));
      if (xStart >= xEnd) continue;
      const rowOff = (y - bufOy) * bufW - bufOx;
      const nearTop = ly < 64;
      // the waterfall's flow layer paints it across fallCut (under the plate), so the plate leaves it out there
      const fallOut = !!p.fallCut && ly >= p.fallCut[0] && ly < p.fallCut[1];
      // Fast horizontal reject bound for waterfall column on this scanline (exact cascade math inside!)
      const midFlFr = (fl + fr) * 0.5;
      const fallApproxCx = midFlFr + fallU * span * 0.46;
      const fallReject = hasFall ? (monumental ? fallW * (2.52 + 0.85 * lowerBloom) * 1.46 + 10 : fallW * (2.35 + 1.55 * lowerBloom) * 1.44 + 6) : 0;
      let wfFnY0i = 0, wfFnFy0 = 0, wfFnY1i = 0, wfFnFy1 = 0;
      let wfSpY0i = 0, wfSpFy0 = 0, wfSpY1i = 0, wfSpFy1 = 0;
      if (hasFall) {
        const yFn0 = ly / (monumental ? 24 : 18); wfFnY0i = Math.floor(yFn0); const f0 = yFn0 - wfFnY0i; wfFnFy0 = f0 * f0 * (3 - 2 * f0);
        const yFn1 = yFn0 * 2.03; wfFnY1i = Math.floor(yFn1); const f1 = yFn1 - wfFnY1i; wfFnFy1 = f1 * f1 * (3 - 2 * f1);
        const ySp0 = ly / (monumental ? 11 : 9.5); wfSpY0i = Math.floor(ySp0); const g0 = ySp0 - wfSpY0i; wfSpFy0 = g0 * g0 * (3 - 2 * g0);
        const ySp1 = ySp0 * 2.03; wfSpY1i = Math.floor(ySp1); const g1 = ySp1 - wfSpY1i; wfSpFy1 = g1 * g1 * (3 - 2 * g1);
        wfFnSt.x0i = -0x7fffffff; wfFnSt.x1i = -0x7fffffff;
        wfSpSt.x0i = -0x7fffffff; wfSpSt.x1i = -0x7fffffff;
      }
      const b4Row = (y & 3) << 2;
      for (let x = xStart; x < xEnd; x++) {
        const ix = x - X0;
        const lx = lx0 + ix * lxStep;
        if (lx < fl || lx > fr) continue;
        const ty = topYCol[ix]!;
        const depth = ly - ty;
        if (depth < 0) continue;
        const u = (lx - fl) * invSpan;
        // (critic r7 #17, "the Kumoji pillar fall starting from a plant-covered top") a crown's fall springs from a
        // cleft cut down through the moss cushion: no moss over it, its walls dark wet rock, its left lip lit, the water
        // leaving from its foot (0 none, 1 its wall, 2 its lip)
        let cleft = 0;
        if (hasFall && crown && depth < cleftD) {
          const ccx = midFlFr + fallU * span * 0.46 + Math.sin(depth / 58 + seed) * (monumental ? 5.0 : 2.2) + (wfVnoise1(depth / 46, seed + 43) - 0.5) * (monumental ? 8.0 : 3.5);
          const chw = (monumental ? fallW * 1.1 : fallW * 1.3 + 2) * (1 + 0.4 * (1 - depth / cleftD)) + (wfVnoise1(depth / 4, seed + 47) - 0.5) * 1.6;
          const cdx = lx - ccx;
          if (Math.abs(cdx) < chw) cleft = cdx < 1.3 - chw ? 2 : 1;
        }
        // Overhanging alpine moss cushion on crown monoliths; cut weathered coping stone on structural piers
        if (nearTop) {
          const onShoulder = !!shoulderOpt && (shoulderOpt === "east" ? lx > 130 : Math.abs(lx) > 62);
          if (crown || onShoulder) {
            const capBase = crown ? (5 + Math.min(11, hw * 0.16)) : 5.5;
            // Round 45 W24: On recessed P3 back-plane spires (pHaze 0.20..0.41), break boxy flat moss caps with
            // exposed jagged summit crag gaps, organic hanging moss tendrils & cool atmospheric alpine pine-slate tones!
            const p3Spire = crown && pHaze >= 0.20 && pHaze < 0.42;
            const tendrilV = p3Spire ? vnoise1(lx / 3.8, seed + 32) : 0;
            const tendrilDrop = tendrilV > 0.64 ? (tendrilV - 0.64) * 34 : 0;
            const capH = capBase * (0.55 + 0.75 * vnoise1(lx / 11, seed + 29)) + (vnoise1(lx / 3.5, seed + 31) > 0.68 ? 3.2 : 0) + tendrilDrop;
            const cragBreak = p3Spire && depth > 3.2 && vnoise1(lx / 13, seed + 30) > 0.72 && tendrilDrop <= 0;
            if (depth < capH && !cragBreak && !cleft) {
              const mu = depth / Math.max(1, capH);
              const mn = vnoise(lx / 4.2, ly / 3.8, seed + 33);
              if (pHaze >= 0.42) {
                // Far mid-plane volumetric mist-veiled crown (soft blue-slate aerial recession)
                const mt = mu * 0.50 + u * 0.34 + (0.5 - mn) * 0.22;
                if (depth > capH - 1.3) { pxBuf[rowOff + x] = P.range[5]!; continue; }
                pxBuf[rowOff + x] = mt > 0.66 ? P.range[5]! : mt > 0.42 ? P.range[4]! : mt > 0.22 ? P.range[3]! : P.range[2]!;
                continue;
              }
              if (p3Spire) {
                // Cool misty alpine pine-slate recession on recessed back-plane Pillar Hop & Kumoji spires
                if (depth > capH - 1.3) { pxBuf[rowOff + x] = P.pine[3]!; continue; }
                const mt = mu * 0.52 + u * 0.36 + (0.5 - mn) * 0.26;
                if (depth < 1.8 && u < 0.55 && mn > 0.48) { pxBuf[rowOff + x] = P.pine[0]!; continue; }
                pxBuf[rowOff + x] = mt > 0.68 ? P.pine[3]! : mt > 0.46 ? P.pine[2]! : mt > 0.26 ? P.pine[1]! : P.moss[5]!;
                continue;
              }
              if (depth > capH - 1.3) { pxBuf[rowOff + x] = P.pine[3]!; continue; }
              if (depth < 1.6 && u < 0.62) {
                pxBuf[rowOff + x] = mn > 0.42 ? P.moss[2]! : P.moss[3]!;
                continue;
              }
              const mt = mu * 0.55 + u * 0.36 + (0.5 - mn) * 0.25;
              pxBuf[rowOff + x] = mt > 0.70 ? P.pine[2]! : mt > 0.48 ? P.moss[6]! : mt > 0.28 ? P.moss[5]! : P.moss[4]!;
              continue;
            }
          } else if (!shoulderOpt && !spur && depth < 14) {
            // Round 27 W6: Pillar Hop narrow karst spires (w <= 260) get worn mountain stepping-stone
            // paving w/ ragged overhanging alpine moss shoulders & jagged shadowed corbel underside (breaking
            // flat grey ruler bars while keeping ly=0 walk line 100% solid!); wider structural piers keep dressed capital.
            const isHopPillar = p.w <= 260;
            if (isHopPillar) {
              const mossEdge = 0.14 + (vnoise1(ly * 0.35 + (u < 0.5 ? 1 : 9), seed + 35) - 0.5) * 0.08 - (depth / 14) * 0.05;
              const mossDrop = 5.5 + 5.5 * vnoise1(lx / 4.8, seed + 37);
              const edgeMoss = (u < mossEdge || u > 1 - mossEdge) && depth < mossDrop;
              if (edgeMoss) {
                pxBuf[rowOff + x] = depth < 1.8 && u < 0.5 ? P.moss[3]! : depth > mossDrop - 1.8 ? P.pine[3]! : P.moss[5]!;
                continue;
              }
              const slabBot = 6.8 + (vnoise1(lx / 9.0, seed + 42) - 0.5) * 1.8;
              if (depth < slabBot) {
                const jt = Math.abs(((lx + seedOff) % 26) - 13) < 1.2;
                const wear = (vnoise1(lx / 8.5, seed + 39) - 0.5) * 0.16;
                const ct = depth < 1.6 ? 0.14 + wear : depth > slabBot - 1.3 ? 0.80 : (jt ? 0.82 : 0.26 + u * 0.32 + wear);
                pxBuf[rowOff + x] = tone(P.stone, clamp(ct, 0.08, 0.94), x, y, 0.14);
                continue;
              }
              // Irregular organic corbel shadow & creeping moss pockets directly under the hop-stone slab
              const corbelBot = slabBot + 3.2 + 3.4 * vnoise1(lx / 6.5, seed + 43);
              if (depth < corbelBot) {
                const mn = vnoise(lx / 4.5, ly / 3.8, seed + 41);
                if (mn > 0.56) { pxBuf[rowOff + x] = P.pine[3]!; continue; }
                pxBuf[rowOff + x] = tone(P.karst, clamp(0.80 + u * 0.14, 0.68, 0.96), x, y, 0.14);
                continue;
              }
            } else if (depth < 14 && p.w >= 700) {
              // Round 29 W8: Monumental summit needle stone deck (The Peak, w=845px): ragged tapered mossy karst
              // shoulders at the outer corners (diagonally stepped via depth+noise, zero vertical box cut!) +
              // organic shadowed stone underside while keeping ly=0 walk line 100% solid!
              const edgeSpan = 0.044 + (vnoise1(ly * 0.42 + (u < 0.5 ? 1 : 11), seed + 35) - 0.5) * 0.022 - (depth / 14) * 0.024;
              const mossDrop = 4.2 + 7.2 * vnoise1(lx / 4.4, seed + 37);
              const cornerMoss = (u < edgeSpan || u > 1 - edgeSpan) && depth < mossDrop;
              if (cornerMoss) {
                const mn = vnoise(lx / 3.8, ly / 3.2, seed + 39);
                pxBuf[rowOff + x] = depth < 1.8 && u < 0.5 ? (mn > 0.45 ? P.moss[2]! : P.moss[3]!) : depth > mossDrop - 1.8 ? P.pine[3]! : (mn > 0.48 ? P.moss[4]! : P.moss[5]!);
                continue;
              }
              const slabBot = 6.2 + (vnoise1(lx / 10.0, seed + 42) - 0.5) * 1.8;
              if (depth < slabBot) {
                const jt = Math.abs(((lx + seedOff) % 24) - 12) < 1.1;
                const wear = (vnoise1(lx / 8.0, seed + 44) - 0.5) * 0.14;
                const ct = depth < 1.5 ? 0.14 + wear : depth > slabBot - 1.2 ? 0.78 : (jt ? 0.80 : 0.26 + u * 0.34 + wear);
                pxBuf[rowOff + x] = tone(P.stone, clamp(ct, 0.08, 0.94), x, y, 0.14);
                continue;
              }
              if (depth < slabBot + 2.8 + 2.4 * vnoise1(lx / 7.0, seed + 43)) {
                const mn = vnoise(lx / 4.8, ly / 3.8, seed + 41);
                pxBuf[rowOff + x] = mn > 0.62 ? P.pine[3]! : tone(P.karst, clamp(0.76 + u * 0.14, 0.64, 0.92), x, y, 0.14);
                continue;
              }
            } else if (depth < 7) {
              // Carved weathered stone bearing capital on wider structural piers
              const jt = Math.abs(((lx + seedOff) % 24) - 12) < 1.1;
              const ct = depth < 1.5 ? 0.14 : depth > 5.6 ? 0.78 : (jt ? 0.80 : 0.26 + u * 0.34);
              pxBuf[rowOff + x] = tone(P.stone, clamp(ct, 0, 1), x, y, 0.14);
              continue;
            }
          }
        }
        // Multi-tier braided cascade on monumental spires or delicate mossy-shelf cascade on narrow monoliths
        // (runs all the way into the lower Shanshui mist sea with billowing ledge spray & atmospheric haze softening!)
        if (hasFall && depth > 4 && depth < fallLen && Math.abs(lx - fallApproxCx) < fallReject) {
          const fcx = midFlFr + fallU * span * 0.46 + Math.sin(depth / 58 + seed) * (monumental ? 5.0 : 2.2) + (wfVnoise1(depth / 46, seed + 43) - 0.5) * (monumental ? 8.0 : 3.5);
          if (monumental) {
            // Tiered mossy rock break shelves every ~360 px splitting the broad cascade into spray veils
            const tierCycle = ((depth + 140) % 360) / 360;
            const nearTier = Math.exp(-Math.pow((tierCycle - 0.5) / 0.11, 2));
            const fhw = fallW * (0.85 + 0.42 * smooth(depth / fallLen) + 0.35 * nearTier + 0.85 * lowerBloom);
            const rx = lx - fcx;
            const fu = Math.abs(rx) / Math.max(4, fhw);
            if (fu < 1.45) {
              // 4 braided lacy water strands + turbulent plunge-shelf & lower-chasm mist spray clouds
              let stVal = 0;
              if (fu < 1.25) {
                const ampS = 3 + 4 * nearTier, baseS = fhw / 3.4, d28 = depth / 28;
                for (let s = 0; s < 4; s++) {
                  const scx = (-0.58 + (1.16 * s) / 3) * fhw + Math.sin(depth / (40 + s * 9) + seed + s * 2.3) * ampS;
                  const shw = Math.max(2.6, baseS * (0.8 + 0.45 * wfVnoise1(d28 + s * 3, seed + 44)));
                  const du = Math.abs(rx - scx) / shw;
                  if (du < 1.15) stVal = Math.max(stVal, Math.pow(Math.max(0, 1 - du / 1.15), 0.72));
                }
              }
              const fn = wfRowFbm2(lx, 1 / 3.6, wfFnY0i, wfFnFy0, wfFnY1i, wfFnFy1, seed + 45, seed + 146, wfFnSt);
              const spray = wfRowFbm2(lx, 1 / 9.0, wfSpY0i, wfSpFy0, wfSpY1i, wfSpFy1, seed + 46, seed + 147, wfSpSt);
              const tierMist = Math.max(nearTier, lowerBloom * 1.05) * Math.max(0, 1 - fu / 1.42) * (0.54 + 0.66 * spray);
              const cov = Math.max(stVal * (0.55 + 0.48 * fn) * (1 - lowerBloom * 0.40), tierMist);
              if (cov > 0.36) {
                let col: number;
                if (tierMist > stVal * 0.72 && (nearTier > 0.24 || lowerBloom > 0.20)) col = cov > 0.66 && fallHaze < 0.22 ? P.cloud[0]! : cov > 0.50 ? P.cloud[1]! : P.cloud[2]!;
                else if (cov < 0.48) col = rx > 0 ? P.jade[2]! : P.cloud[2]!;
                else if (fallHaze >= 0.22) col = fn > 0.56 ? P.cloud[1]! : fn > 0.36 ? P.cloud[2]! : P.jade[0]!;
                else col = fn > 0.62 ? P.cloud[0]! : fn > 0.42 ? P.cloud[1]! : P.jade[0]!;
                if (!fallOut) pxBuf[rowOff + x] = col;
                continue;
              }
            }
          } else {
            // Delicate mountain cascade ribbon w/ rocky-shelf mist puffs every ~280px & atmospheric distance softening
            const tierCycle = ((depth + 110) % 280) / 280;
            const nearTier = Math.exp(-Math.pow((tierCycle - 0.5) / 0.10, 2));
            const fhw = fallW * (0.82 + 0.38 * smooth(depth / fallLen) + 0.62 * nearTier + 1.55 * lowerBloom) * (0.86 + 0.28 * vnoise1(depth / 18, seed + 44));
            const fu = Math.abs(lx - fcx) / Math.max(1.0, fhw);
            if (fu < 1.42) {
              const fn = wfRowFbm2(lx, 1 / 2.6, wfFnY0i, wfFnFy0, wfFnY1i, wfFnFy1, seed + 45, seed + 146, wfFnSt);
              const spray = wfRowFbm2(lx, 1 / 7.5, wfSpY0i, wfSpFy0, wfSpY1i, wfSpFy1, seed + 46, seed + 147, wfSpSt);
              const puff = Math.max(nearTier * (0.82 + fallHaze * 0.25), lowerBloom * 1.10) * Math.max(0, 1 - fu / 1.38) * (0.52 + 0.68 * spray);
              const ribbon = fu < 1.0 ? (0.64 + 0.36 * fn) * (1 - fu * fu * 0.80) * (1 - lowerBloom * 0.42) : 0;
              const cov = Math.max(ribbon, puff);
              if (cov > 0.38) {
                let col: number;
                if (puff > ribbon * 0.74 && (nearTier > 0.24 || lowerBloom > 0.18)) {
                  col = fallHaze >= 0.22 ? (cov > 0.58 ? P.cloud[2]! : P.cloud[3]!) : (cov > 0.66 ? P.cloud[0]! : cov > 0.50 ? P.cloud[1]! : P.cloud[2]!);
                } else if (fallHaze >= 0.45) {
                  // Far mid-plane fogged waterfall: delicate gossamer silver-mist thread (never harsh #ffffff!)
                  col = cov < 0.54 ? P.cloud[3]! : fn > 0.54 ? P.cloud[2]! : P.jade[1]!;
                } else if (fallHaze >= 0.20) {
                  // Back-plane atmospherically hazed waterfall: soft mist-veiled silver-aqua (harmonizes with fogged pillars!)
                  col = cov < 0.52 ? P.cloud[3]! : fn > 0.58 ? P.cloud[1]! : fn > 0.38 ? P.cloud[2]! : P.jade[1]!;
                } else {
                  col = cov < 0.50 ? (lx > fcx ? P.jade[2]! : P.cloud[2]!) : fn > 0.60 ? P.cloud[0]! : fn > 0.42 ? P.cloud[1]! : P.jade[0]!;
                }
                if (!fallOut) pxBuf[rowOff + x] = col;
                continue;
              }
            }
          }
        }
        // Unified stratified karst rock face + vertical flutes + directional 3D monolith form shading
        const F = faceCached(fc, ix, lx + seedOff, ly, depth, faceOpts, d, expTopCol[ix]!);
        let t = F.t;
        // Vertical karst flutes (tall carved limestone ribs catching morning light from upper-left;
        // exact 2-octave fbm1 using scanline-cached cell endpoints -> 40-80x fewer hash1 calls!)
        const fu0 = (lx - fl) * invFluteDen + fluteSeed;
        const fi0 = Math.floor(fu0), ff0 = fu0 - fi0, fsf0 = ff0 * ff0 * (3 - 2 * ff0);
        if (fi0 !== fn0Xi) { fn0Xi = fi0; fn0A = wfHash(fi0, 0x5bd1e995, fS0); fn0B = wfHash(fi0 + 1, 0x5bd1e995, fS0); }
        const fu1 = fu0 * 2.03, fi1 = Math.floor(fu1), ff1 = fu1 - fi1, fsf1 = ff1 * ff1 * (3 - 2 * ff1);
        if (fi1 !== fn1Xi) { fn1Xi = fi1; fn1A = wfHash(fi1, 0x5bd1e995, fS1); fn1B = wfHash(fi1 + 1, 0x5bd1e995, fS1); }
        const fluteN = ((fn0A + (fn0B - fn0A) * fsf0) * 0.5 + (fn1A + (fn1B - fn1A) * fsf1) * 0.25) / 0.75;

        const su0 = (lx - fl + 2.2) * invFluteDen + fluteSeed;
        const si0 = Math.floor(su0), sf0 = su0 - si0, ssf0 = sf0 * sf0 * (3 - 2 * sf0);
        if (si0 !== fs0Xi) { fs0Xi = si0; fs0A = wfHash(si0, 0x5bd1e995, fS0); fs0B = wfHash(si0 + 1, 0x5bd1e995, fS0); }
        const su1 = su0 * 2.03, si1 = Math.floor(su1), sf1 = su1 - si1, ssf1 = sf1 * sf1 * (3 - 2 * sf1);
        if (si1 !== fs1Xi) { fs1Xi = si1; fs1A = wfHash(si1, 0x5bd1e995, fS1); fs1B = wfHash(si1 + 1, 0x5bd1e995, fS1); }
        const fluteSlope = (((fs0A + (fs0B - fs0A) * ssf0) * 0.5 + (fs1A + (fs1B - fs1A) * ssf1) * 0.25) / 0.75) - fluteN;
        t -= fluteSlope * 0.65;
        if (fluteN < 0.26) t += 0.16;
        // Directional cylindrical-crag lighting: bold sunlit west rim bevel (extra crisp on foreground play & Pillar Hop spires!),
        // deep cool-slate east shadow separating foreground rock planes from recessed abyss monoliths behind them!
        const nearBoost = pHaze < 0.15 ? (p.w <= 260 && !crown ? 1.28 : 1.22) : 1 - pHaze * 0.38;
        if (u < 0.08) t -= 0.24 * nearBoost;
        else if (u < 0.22) t -= 0.13 * nearBoost * (1 - (u - 0.08) / 0.14);
        else if (u > 0.54) t += 0.30 * nearBoost * Math.pow((u - 0.54) / 0.46, 1.14);
        // Round 29/30/31 Directive 3: deep cast occlusion shadow beneath stone decks, Kumoji viaduct arch piers (`spur`),
        // Kumoji rampart pier plinths (`shoulderOpt` central ±78px seat), East Pavilion bridge abutments, and moss crowns!
        const aoDepth = spur ? 36 : (shoulderOpt || monumental) ? 34 : crown ? 18 : 26;
        if (depth < aoDepth) {
          const aoK = 1 - depth / aoDepth;
          const aoStr = spur ? 0.30 : (shoulderOpt || monumental) ? 0.26 : crown ? 0.18 : (pHaze < 0.15 ? 0.25 : 0.14);
          t += aoStr * aoK * aoK;
        }
        if (shoulderOpt && depth < 18 && Math.abs(lx) <= 78) {
          t += 0.22 * (1 - depth / 18) * (1 - Math.abs(lx) / 86);
        }
        // Round 33 W12: Kumoji west cantilevered viaduct abutment (`shoulder: "east"`): crisp sunlit upper-left rock
        // bevel contrasting against a deep cool-slate overhang crease directly under the curved stone arch!
        if (shoulderOpt === "east" && pHaze < 0.15) {
          if (u < 0.09 && depth < 160) t -= 0.10 * (1 - depth / 160);
          if (lx < 130 && depth < 24) t += 0.16 * (1 - depth / 24);
        }
        // Round 35 W14: crisp sunlit upper-left rock-flute rim bevel on Pillar Hop narrow stepping spires
        if (!crown && !spur && p.w <= 260 && pHaze < 0.15 && u < 0.085 && depth < 140) {
          t -= 0.08 * (1 - depth / 140);
        }
        const leftShelf = lx - flA < 6 && fl < flA - 1.5;
        const rightShelf = frA - lx < 6 && fr > frA + 1.5;
        if (leftShelf || rightShelf) {
          if (monumental && depth > 24 && vnoise(lx / 5, ly / 5, seed + 55) > 0.38) {
            pxBuf[rowOff + x] = lx < midFlFr ? P.moss[4]! : P.pine[2]!;
            continue;
          }
          t -= 0.14;
        }
        if (fr - lx < rightRim || (u > 0.92 && flA > fl + 1)) t = Math.max(t + 0.18 * (1 - pHaze * 0.5), 0.84 - pHaze * 0.32);
        // Volumetric lower-base & distance aerial-perspective value compression so recessed mid/back monoliths sit softly behind play
        if (pHaze >= 0.20) {
          t = t * (1 - pHaze * 0.42) + 0.08 * pHaze;
        }
        let mistN = 0.5;
        if (mistK > 0.02) {
          mistN = fbm(lx / 26, ly / 18, seed + 57, 2);
          if (mistK * (0.92 + pHaze * 0.20) + (mistN - 0.45) * 0.55 > 0.86) { pxBuf[rowOff + x] = mistN > 0.55 ? P.cloud[1]! : P.cloud[2]!; continue; }
          t = t * (1 - mistK * (0.52 + pHaze * 0.24)) + 0.12 * mistK;
        }
        // Round 41 W20: Asymmetric fractured wet-limestone shadow cleft behind East Pavilion 1F Kite Master
        // (lx ~ -211, ly ~ 1500..1632): dipping karst overhang brow w/ damp moss wisps & sculpted P.karst[5..8] strata
        let inWetNiche = false;
        if (isEastPav && ly >= 1464 && ly <= 1656 && lx >= -288 && lx <= -132) {
          const strataSkew = (ly - 1560) * 0.14;
          const browY = 1494 + (lx + 211) * 0.24 + (wfVnoise1(lx / 10, seed + 71) - 0.5) * 18;
          const leftJamb = -256 - strataSkew + (wfVnoise1(ly / 12, seed + 73) - 0.5) * 22 + Math.sin(ly * 0.06) * 7;
          const rightJamb = -162 - strataSkew * 0.6 + (wfVnoise1(ly / 11, seed + 75) - 0.5) * 22;
          const dyBrow = ly - browY;
          // Damp mossy fractured overhang brow lip & delicate hanging fern/moss tendrils framing the cleft top
          const tendrilN = wfVnoise1(lx / 3.4, seed + 79);
          const tendrilDrop = tendrilN > 0.56 ? (tendrilN - 0.56) * 32 : 0;
          if (lx >= leftJamb - 4 && lx <= rightJamb + 4 && dyBrow >= -7.0 && dyBrow <= 2.0 + tendrilDrop) {
            const mn = vnoise(lx / 3.6, ly / 3.4, seed + 81);
            if (dyBrow <= 1.0 && mn > 0.36) {
              pxBuf[rowOff + x] = dyBrow < -3.6 ? P.moss[5]! : dyBrow > -0.6 ? P.pine[3]! : P.moss[6]!;
              continue;
            }
            if (dyBrow > 1.0 && mn > 0.46 && Math.abs(((lx * 0.65) % 3) - 1.5) < 0.85) {
              pxBuf[rowOff + x] = dyBrow > 6 ? P.pine[3]! : P.moss[6]!;
              continue;
            }
          }
          if (dyBrow >= -2 && ly <= 1652 && lx >= leftJamb - 16 && lx <= rightJamb + 16) {
            // Strata-broken edge feathering so the cleft follows natural limestone block faces (0 blurry airbrush!)
            const edgeJit = (F.t - 0.48) * 14;
            const inL = clamp((lx - (leftJamb - 12) + edgeJit) / 14, 0, 1);
            const inR = clamp(((rightJamb + 12) - lx - edgeJit) / 14, 0, 1);
            const inT = clamp((dyBrow + 2) / 10, 0, 1);
            const inB = clamp((1652 - ly) / 18, 0, 1);
            const nicheMask = smooth(Math.min(inL, inR)) * smooth(inT) * smooth(inB);
            if (nicheMask > 0.02) {
              const browDeep = Math.exp(-Math.max(0, dyBrow) / 36);
              const seepN = vnoise(lx / 3.5, ly / 16, seed + 77);
              // Preserve crisp carved limestone strata & cracks inside the recessed wet slate (P.karst[5..8], 0 flat blob!)
              const targetT = clamp(0.56 + (F.t - 0.42) * 0.72 + 0.14 * browDeep + (seepN - 0.45) * 0.10, 0.48, 0.93);
              t = t + (targetT - t) * nicheMask;
              if (nicheMask > 0.32) inWetNiche = true;
            }
          }
        }
        if (cleft) t = cleft === 2 ? Math.max(0.1, t - 0.22) : Math.max(t + 0.3, 0.84 - pHaze * 0.22);
        // Inlined exact tone(..., 0.14) ramp mapping (zero function-call overhead!)
        const b4 = B4_T[b4Row | (x & 3)]!;
        // Organic billowy mist-noise transition on P3 lower trunks (zero hard horizontal ramp-switch seam!)
        const useRange = pHaze >= 0.42 || (pHaze >= 0.20 && mistK > 0.08 && mistK + (mistN - 0.5) * 0.58 > 0.44);
        if (F.mat === "moss" && !cleft && mistK < 0.4 && u < 0.88 && !useRange) {
          const tv = t + 0.12;
          const pos = (tv < 0.22 ? 0.22 : tv > 0.95 ? 0.95 : tv) * mossMax;
          let ri = pos | 0;
          const k = (pos - ri - 0.43) / 0.14;
          if (k >= 1 || (k > 0 && b4 < k)) ri++;
          pxBuf[rowOff + x] = mossRamp[ri > mossMax ? mossMax : ri]!;
        } else if (F.mat === "warm" && t < 0.38 && mistK < 0.3 && u < 0.65 && pHaze < 0.20 && !inWetNiche) {
          const tv = t * 0.92;
          const pos = (tv < 0 ? 0 : tv > 1 ? 1 : tv) * stoneMax;
          let ri = pos | 0;
          const k = (pos - ri - 0.43) / 0.14;
          if (k >= 1 || (k > 0 && b4 < k)) ri++;
          pxBuf[rowOff + x] = stoneRamp[ri > stoneMax ? stoneMax : ri]!;
        } else if (useRange) {
          const tv = pHaze >= 0.42 ? t * 0.84 + 0.04 : t * 0.92 + 0.04;
          const pos = (tv < 0.04 ? 0.04 : tv > 0.90 ? 0.90 : tv) * rangeMax;
          let ri = pos | 0;
          const k = (pos - ri - 0.43) / 0.14;
          if (k >= 1 || (k > 0 && b4 < k)) ri++;
          pxBuf[rowOff + x] = rangeRamp[ri > rangeMax ? rangeMax : ri]!;
        } else {
          const pos = (t < 0.05 ? 0.05 : t > 0.96 ? 0.96 : t) * karstMax;
          let ri = pos | 0;
          const k = (pos - ri - 0.43) / 0.14;
          if (k >= 1 || (k > 0 && b4 < k)) ri++;
          pxBuf[rowOff + x] = karstRamp[ri > karstMax ? karstMax : ri]!;
        }
      }
    }
    }

    // 2. Painterly windswept Zhangjiajie cliff flora crowning forest monoliths:
    //    varied clinging alpine juniper mounds + 1-2 gnarled asymmetric wind-bent mountain pines
    //    gripping jagged summit crags (NEVER a row of identical straight-stick lollipop umbrellas!)
    if (!crown || c.ly(Y0) > 64) return;
    const paintTuft = (pcx: number, pcy: number, prx: number, pry: number, sBase: number): void => {
      const xa = Math.max(b.ox, Math.floor(c.X(pcx - prx - 3))), xb = Math.min(b.x1, Math.ceil(c.X(pcx + prx + 3)));
      const ya = Math.max(b.oy, Math.floor(c.Y(pcy - pry - 3))), yb = Math.min(b.y1, Math.ceil(c.Y(pcy + pry + 2)));
      for (let yy = ya; yy < yb; yy++) {
        const ly = c.ly(yy + 0.5);
        const dy = (ly - pcy) / Math.max(1.2, pry);
        for (let xx = xa; xx < xb; xx++) {
          const lx = c.lx(xx + 0.5);
          const dx = (lx - pcx) / Math.max(2.0, prx);
          const tuftTop = 0.52 + 0.64 * fbm1(lx / 4.4 + sBase * 0.37, seed + sBase, 2) + 0.28 * vnoise1(lx / 2.1 + sBase, seed + sBase + 3);
          const tuftBot = 0.22 + 0.38 * vnoise1(lx / 3.6 + sBase * 0.71, seed + sBase + 5);
          const env = Math.pow(Math.max(0, 1 - dx * dx), 0.68);
          const yLim = dy < 0 ? env * tuftTop : env * tuftBot;
          if (Math.abs(dy) > yLim) continue;
          const pn = vnoise(lx / 2.3, ly / 2.0, seed + sBase + 9);
          // Airy jagged needle-cluster rim breakups so boughs read organically lacy
          if (Math.abs(dy) > yLim * 0.76 && pn < 0.34) continue;
          const shade = dy * 0.62 + dx * 0.28 + (0.5 - pn) * 0.42;
          let col: number;
          if (pHaze >= 0.42) {
            col = shade < -0.26 ? P.range[3]! : shade < 0.02 ? P.range[4]! : shade < 0.26 ? P.range[5]! : P.range[6]!;
          } else if (pHaze >= 0.20) {
            col = shade < -0.30 ? P.pine[0]! : shade < -0.05 ? P.pine[1]! : shade < 0.20 ? P.pine[2]! : P.pine[3]!;
          } else {
            col = shade < -0.34 ? P.moss[3]! : shade < -0.10 ? P.pine[0]! : shade < 0.14 ? P.pine[1]! : shade < 0.36 ? P.pine[2]! : P.pine[3]!;
          }
          b.set(xx, yy, col);
        }
      }
    };
    // 2a. Clinging alpine juniper cushions & mossy crag scrub tucked irregularly along summit crevices
    if (!p.crownPinesOnly) {
      const nScrub = p.w >= 120 ? 4 : p.w >= 64 ? 3 : 2;
      for (let i = 0; i < nScrub; i++) {
        const sf = -0.74 + (1.48 * (i + 0.25 + 0.5 * hash1(51 + i, seed))) / nScrub;
        const sx = sf * hw;
        const sy = topAt(sx) + 2;
        const srx = clamp((6 + 11 * hash1(55 + i, seed)) * clamp(p.w / 95, 0.55, 1.35), 4.5, hw * 0.44);
        const sry = Math.max(2.6, srx * (0.36 + 0.22 * hash1(59 + i, seed)));
        paintTuft(sx, sy - sry * 0.35, srx, sry, 140 + i * 17);
      }
    }
    if (p.noCrownPines) return;
    // 2b. 1-2 gnarled wind-bent Zhangjiajie cliff pines leaning organically from asymmetric crag perches
    //     (when crownPinesOnly is true, gently sways in an 8f @ 4fps alpine summit breeze w/ 0px root shift!)
    const swayOn = !!p.crownPinesOnly;
    const angP = swayOn ? ((((p.frame ?? 0) % 8) + 8) % 8) / 8 * Math.PI * 2 + (p.phase ?? 0) : 0;
    const gustP = (lag: number): number => (swayOn ? Math.sin(angP - lag) + 0.22 * Math.sin(2 * (angP - lag) + 0.65) : 0);
    const nTrees = p.w >= 120 ? 2 : 1;
    const windDir = hash1(60, seed) < 0.5 ? -1 : 1;
    for (let i = 0; i < nTrees; i++) {
      // Hero tree perches near peakOff or opposite shoulder, NEVER evenly spaced in a row
      const anchorU = i === 0
        ? clamp(peakOff * 0.75 + (hash1(61, seed) - 0.5) * 0.32, -0.58, 0.58)
        : clamp(shOff * 0.82 + (hash1(62, seed) - 0.5) * 0.28, -0.66, 0.66);
      const tx0 = anchorU * hw;
      const baseY = topAt(tx0) + 4;
      const isHero = i === 0;
      const th = clamp(
        (isHero ? 19 + 22 * hash1(71 + i, seed) : 11 + 14 * hash1(71 + i, seed)) * clamp(p.w / 92, 0.56, 1.32),
        10, padTop - 16,
      );
      const leanDir = i === 0 ? windDir : (anchorU < 0 ? -1 : 1);
      const lean = leanDir * th * (0.42 + 0.48 * hash1(81 + i, seed));
      // Twisted S-curve bonsai/cliff-pine trunk rising out of the rock cleft (0px displacement at u <= 0.22!)
      const steps = Math.max(7, Math.ceil(th * 0.8));
      const trunkPt = (u: number): [number, number] => {
        const flex = swayOn ? Math.pow(smooth((u - 0.22) / 0.78), 1.55) : 0;
        const wdx = leanDir * gustP(i * 0.9 + u * 0.45) * 2.8 * flex;
        const wdy = gustP(i * 0.9 + u * 0.45 + 0.4) * 0.75 * flex;
        return [
          tx0 + lean * Math.pow(u, 1.25) + Math.sin(u * Math.PI * 1.65 + i * 2.1) * (2.2 + th * 0.06) + wdx,
          baseY - th * Math.pow(u, 0.92) + wdy,
        ];
      };
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const [px, py] = trunkPt(u);
        const rw = (1 - u * 0.68) * clamp(p.w / 62, 0.95, 2.3);
        const xa = Math.max(b.ox, Math.floor(c.X(px - rw))), xb = Math.min(b.x1, Math.ceil(c.X(px + rw)));
        const ya = Math.max(b.oy, Math.floor(c.Y(py - 0.9))), yb = Math.min(b.y1, Math.ceil(c.Y(py + 0.9)));
        for (let yy = ya; yy < yb; yy++) for (let xx = xa; xx < xb; xx++) {
          b.set(xx, yy, pHaze >= 0.42 ? P.range[5]! : c.lx(xx + 0.5) < px ? P.timber[4]! : P.timber[5]!);
        }
      }
      // Asymmetric reaching side limb + irregular multi-cluster needle boughs (breaks umbrella symmetry!)
      const boughs: [number, number, number, number][] = isHero
        ? [
            [0.52, leanDir * (0.48 + 0.25 * hash1(85, seed)), 1.05, 0.34],
            [0.74, -leanDir * (0.28 + 0.22 * hash1(86, seed)), 0.78, 0.36],
            [0.94, leanDir * (0.22 + 0.20 * hash1(87, seed)), 0.88, 0.38],
            [1.00, -leanDir * 0.10, 0.62, 0.42],
          ]
        : [
            [0.62, leanDir * 0.42, 0.92, 0.36],
            [0.96, -leanDir * 0.14, 0.76, 0.40],
          ];
      boughs.forEach(([bu, reachK, wScale, hRatio], k) => {
        const [bx0, by0] = trunkPt(bu);
        const reach = reachK * Math.min(hw * 0.58, th * 0.72);
        const bGx = swayOn ? leanDir * gustP(i * 0.9 + bu * 0.65 + k * 0.4) * (2.2 + Math.abs(reach) * 0.055) : 0;
        const bGy = swayOn ? gustP(i * 0.9 + bu * 0.65 + k * 0.4 + 0.5) * (1.1 + Math.abs(reach) * 0.03) : 0;
        const pcx = bx0 + reach + bGx;
        const pcy = by0 - (k === boughs.length - 1 ? 2.5 : -1.2 * Math.abs(reachK)) + bGy;
        // Visible woody branch limb reaching from trunk to cantilevered bough
        const bSteps = Math.max(3, Math.ceil(Math.abs(reach) * 0.55));
        for (let s = 0; s <= bSteps; s++) {
          const u = s / bSteps;
          const lx = bx0 + (pcx - bx0) * u;
          const ly = by0 + (pcy - by0) * u + Math.sin(u * Math.PI) * 1.4;
          b.set(Math.floor(c.X(lx)), Math.floor(c.Y(ly)), pHaze >= 0.42 ? P.range[5]! : P.timber[5]!);
        }
        const prx = Math.min(hw * 0.56, (6.5 + 10.5 * wScale) * clamp(p.w / 88, 0.62, 1.32));
        const pry = Math.max(2.4, prx * hRatio);
        paintTuft(pcx, pcy, prx, pry, 91 + i * 29 + k * 13);
      });
    }
  },
});

// --- the ropeway's cable -----------------------------------------------------------------------

export interface CableP {
  /** The cable's path, world px (absolute; anchor 0, 0). */
  pts: number[];
}

/** The Silk Line's cable: one dark line, doubled for weight. */
export const ropecable = definePainter<CableP>("ropecable", {
  bounds(p) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < p.pts.length; i += 2) {
      x0 = Math.min(x0, p.pts[i]!); x1 = Math.max(x1, p.pts[i]!);
      y0 = Math.min(y0, p.pts[i + 1]!); y1 = Math.max(y1, p.pts[i + 1]!);
    }
    return [x0 - 8, y0 - 8, x1 + 8, y1 + 8];
  },
  paint(c, p) {
    const pts = p.pts;
    // Shaded steel-wire aerial cable: sunlit upper-left metallic bevel + shadowed iron core behind the cabin
    for (let i = 2; i < pts.length; i += 2) {
      c.buf.line(c.X(pts[i - 2]!), c.Y(pts[i - 1]!), c.X(pts[i]!), c.Y(pts[i + 1]!), P.karst[6]!);
      c.buf.line(c.X(pts[i - 2]!), c.Y(pts[i - 1]!) + 1, c.X(pts[i]!), c.Y(pts[i + 1]!) + 1, P.lacquer[2]!);
    }
  },
});

export interface MoorPostP {
  /** "stone" (weathered carved granite spire bollard) or "timber" (forged-iron & cedar launch-deck cleat). */
  style?: "stone" | "timber";
}

/** Weathered carved stone or timber-and-iron cable mooring bollard seated flush onto spire crowns & launch decks. */
export const moorpost = definePainter<MoorPostP>("moorpost", {
  bounds() {
    return [-9, -22, 9, 6];
  },
  paint(c, p) {
    if (p.style === "timber") {
      // 1. Forged-iron bolted deck flange clamping squarely onto the wooden launch-deck nose (y = -2..+3)
      rect(c, -6, -2, 6, 3, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        if (Math.abs(lx) > 5.4) return 0;
        if (ly > 1.4 || Math.abs(lx) > 4.4) return P.lacquer[4]!;
        if (Math.abs(Math.abs(lx) - 3.6) < 0.8 && Math.abs(ly) < 0.9) return P.bronze[2]!;
        return ly < -0.4 ? P.karst[5]! : P.lacquer[2]!;
      });
      // 2. Stout chamfered dark-cedar timber mooring post w/ sunlit left grain & forged-iron cap plate
      rect(c, -4, -17, 4, -1, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const hw = ly < -14.5 ? 2.9 : 3.4;
        if (Math.abs(lx) > hw) return 0;
        if (ly < -14.8) return Math.abs(lx) > hw - 0.9 ? P.lacquer[4]! : lx < 0 ? P.karst[5]! : P.lacquer[2]!;
        if (Math.abs(lx) > hw - 0.9) return P.umber[5]!;
        return lx < -0.6 ? P.timber[2]! : lx < 1.1 ? P.timber[4]! : P.timber[6]!;
      });
      // 3. Riveted forged-iron collar band & antique bronze mooring eye-ring centered dead-on (0, -12)!
      rect(c, -5, -14, 5, -10, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        if (Math.abs(lx) > 4.2 || Math.abs(ly + 12) > 1.6) return 0;
        if (Math.abs(lx) < 1.4 && Math.abs(ly + 12) < 1.1) return P.bronze[1]!;
        return lx < 0 ? P.lacquer[2]! : P.lacquer[4]!;
      });
      return;
    }
    // 1. Grounded cast contact shadow pooling directly around the bollard foot (y = -1..+3)
    rect(c, -8, -1, 8, 3, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const d = Math.hypot(lx / 7.5, (ly - 0.8) / 2.2);
      if (d > 1.0) return 0;
      return d < 0.65 || ((x + y) & 1) === 0 ? P.karst[8]! : P.karst[7]!;
    });
    // 2. Tapered dressed granite bollard shaft w/ sunlit left bevel, cool shadowed right flank & chamfered cap
    rect(c, -5, -17, 5, 1, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const hw = ly < -14 ? 3.2 : ly > -4 ? 4.4 : 3.6;
      if (Math.abs(lx) > hw) return 0;
      if (Math.abs(lx) > hw - 1.1 || ly < -16.2) return P.karst[7]!;
      if (ly < -13.5) return lx < 0 ? P.stone[1]! : P.stone[3]!;
      if (ly > -3.5 && lx > 1.0) return P.pine[3]!;
      return lx < -0.6 ? P.stone[2]! : lx < 1.2 ? P.stone[4]! : P.karst[6]!;
    });
    // 3. Forged-iron collar band & antique bronze mooring eye-ring centered dead-on (0, -12) for ropecable tie-in!
    rect(c, -5, -14, 5, -10, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      if (Math.abs(lx) > 4.2 || Math.abs(ly + 12) > 1.6) return 0;
      if (Math.abs(lx) < 1.4 && Math.abs(ly + 12) < 1.1) return P.bronze[1]!;
      return lx < 0 ? P.lacquer[2]! : P.lacquer[4]!;
    });
  },
});

// --- a ropeway car -----------------------------------------------------------------------------

export interface CarP {
  /** "front": the waist-high front panel and the corner posts, drawn in front of her. */
  part?: "front";
  w?: number;
  /** The cabin's height and the hanger's length, px. Anchor at the grip on the cable. */
  h?: number;
  hanger?: number;
  /** 0..7 seamless 8-frame breathing warm cabin lantern shimmer & swaying silk charm loop. */
  frame?: number;
}

export const CAR = { w: 104, h: 132, hanger: 58 };

/** An ornate weathered-timber & curved glazed-jade Silk Line sky gondola hanging from a brass pulley yoke. */
export const ropecar = definePainter<CarP>("ropecar", {
  bounds(p) {
    const w = p.w ?? CAR.w, h = p.h ?? CAR.h, hg = p.hanger ?? CAR.hanger;
    return [-w / 2 - 18, -22, w / 2 + 18, hg + h + 20];
  },
  paint(c, p) {
    const w = p.w ?? CAR.w, h = p.h ?? CAR.h, hg = p.hanger ?? CAR.hanger;
    const hw = w / 2, top = hg, floor = hg + h;
    const waistY = floor - h * 0.42;
    const innerW = w - 14;
    const f = ((p.frame ?? 0) % 8 + 8) % 8;
    const ang = (f / 8) * Math.PI * 2;
    const pulse = 0.5 + 0.5 * Math.sin(ang);
    const flick = Math.sin(ang * 2 + 0.7) * 0.04;
    if (p.part === "front") {
      // Ornate weathered-walnut coffered waist balustrade w/ oxblood molding, dark iron straps & brass studs
      rect(c, -hw, waistY, hw, floor - 8, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const relY = ly - waistY;
        const bodyH = floor - 8 - waistY;
        // Top shadow under armrest & dark iron lower trim
        if (relY < 2.2) return P.umber[4]!;
        if (relY > bodyH - 2.2) return P.lacquer[3]!;
        // Oxblood-lacquer carved waist band with inset brass bead studs
        if (relY >= 3.2 && relY <= 8.2) {
          if (relY < 4.2 || relY > 7.2) return P.umber[4]!;
          const stud = Math.abs((((lx + hw) % 16) + 16) % 16 - 8) < 1.2 && Math.abs(relY - 5.7) < 1.2;
          if (stud) return P.bronze[1]!;
          return lx < 0 ? P.red[4]! : P.red[5]!;
        }
        if (relY > 8.2 && relY <= 10.2) return lx < 0 ? P.bronze[2]! : P.bronze[3]!;
        // Three recessed carved walnut coffer panels with chamfered bevels & aged wood grain
        const cofferW = innerW / 3;
        const cx = ((lx + innerW / 2) % cofferW + cofferW) % cofferW;
        const inInner = Math.abs(lx) < innerW / 2;
        const inPanelY = relY > 13 && relY < bodyH - 5;
        const inPanelX = inInner && cx > 3.2 && cx < cofferW - 3.2;
        const grain = vnoise(lx / 2.2, ly / 8, c.seed + 3);
        if (inPanelX && inPanelY) {
          if (relY < 15.2 || cx < 5.0) return P.umber[4]!;
          if (relY > bodyH - 7.0 || cx > cofferW - 5.0) return P.timber[3]!;
          // Carved central brass lozenge medallion in each coffer panel
          const mdx = Math.abs(cx - cofferW / 2), mdy = Math.abs(relY - (13 + bodyH - 5) / 2);
          if (mdx + mdy < 4.5) return mdx + mdy < 2.0 ? P.bronze[1]! : P.bronze[3]!;
          return grain > 0.56 ? P.timber[4]! : P.umber[1]!;
        }
        // Raised walnut stiles & plank joints
        const seam = Math.abs(cx - 1.0) < 0.9;
        if (seam) return P.umber[5]!;
        const shade = (lx + hw) / w * 0.35 + (grain - 0.5) * 0.28;
        return shade < 0.25 ? P.timber[3]! : shade < 0.52 ? P.timber[4]! : P.timber[5]!;
      });
      // Chamfered dark-walnut armrest sill rail with sunlit west bevel, warm interior lantern catchlight & ink bottom contour
      rect(c, -hw - 3, waistY - 5, hw + 3, waistY, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5) - (waistY - 5);
        if (Math.abs(lx) > hw + 1.6 || ly < 1.0 || ly > 4.2) return P.lacquer[4]!;
        if (ly < 2.2) {
          const sillGlow = Math.abs(lx) < 28 ? (1 - Math.abs(lx) / 28) * (0.45 + 0.55 * pulse) : 0;
          if (sillGlow > 0.62) return P.ember[1]!;
          if (sillGlow > 0.36) return P.bronze[1]!;
          return lx < 4 ? P.timber[2]! : P.timber[3]!;
        }
        return P.timber[5]!;
      });
      // Heavy iron-bound bottom keel sill with wrought-iron corner brackets & brass rivets
      rect(c, -hw - 2, floor - 8, hw + 2, floor + 1, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5) - (floor - 8);
        if (ly > 7.6 || ly < 0.9 || Math.abs(lx) > hw + 0.8) return P.lacquer[4]!;
        // Hammered dark-iron corner straps + brass bolt heads
        if (Math.abs(lx) > hw - 12 && ly >= 1.4 && ly <= 6.8) {
          const rivet = (Math.abs(Math.abs(lx) - (hw - 4)) < 1.2 || Math.abs(Math.abs(lx) - (hw - 9)) < 1.2) && Math.abs(ly - 4.1) < 1.2;
          if (rivet) return P.bronze[0]!;
          return ly < 3.2 ? P.lacquer[1]! : P.lacquer[3]!;
        }
        return ly < 2.6 ? P.timber[4]! : ly < 5.6 ? P.timber[5]! : P.umber[4]!;
      });
      // Chamfered dark-timber corner posts with iron brackets, brass studs & curved eave corbels
      for (const side of [-1, 1] as const) {
        const sx = side < 0 ? -hw : hw - 7;
        rect(c, sx - 1, top + 10, sx + 8, floor, (x, y) => {
          const lx = c.lx(x + 0.5), rx = lx - sx, ly = c.ly(y + 0.5);
          if (rx < 0 || rx > 7) return 0;
          if (rx < 1.1 || rx > 5.9) return P.lacquer[4]!;
          // Dark iron collar straps at top, waist, and base with brass rivets
          if (Math.abs(ly - (top + 15)) < 2.2 || Math.abs(ly - waistY) < 2.4 || Math.abs(ly - (floor - 11)) < 2.2) {
            return rx > 2.2 && rx < 4.8 && Math.abs((ly % 1)) < 1 ? P.bronze[1]! : P.lacquer[2]!;
          }
          return rx < 2.6 ? P.timber[3]! : rx < 4.6 ? P.timber[4]! : P.timber[6]!;
        });
        // Carved wooden eave knee-bracket (corbel) tucking inward beneath the glazed jade roof
        rect(c, side < 0 ? -hw + 7 : hw - 16, top + 12, side < 0 ? -hw + 16 : hw - 7, top + 24, (x, y) => {
          const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
          const dx = side < 0 ? lx - (-hw + 7) : (hw - 7) - lx;
          const dy = ly - (top + 12);
          if (dx + dy * 0.85 > 10.5) return 0;
          if (dx + dy * 0.85 > 8.8 || dy < 1.3) return P.lacquer[4]!;
          return dy < 4.5 ? P.timber[4]! : P.umber[2]!;
        });
      }
      // Carved upper wooden openwork frieze rail under the eaves
      rect(c, -hw + 7, top + 11, hw - 7, top + 21, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5) - (top + 11);
        if (ly < 2.2 || ly > 8.2) return P.umber[4]!;
        if (ly < 3.4) return P.timber[4]!;
        const bar = Math.abs((((lx + hw) % 12) + 12) % 12 - 6);
        if (bar < 1.6) return P.timber[4]!;
        if (Math.abs(ly - 5.6) < 1.2 && bar < 4.2) return P.timber[5]!;
        return 0;
      });
      // Round 41 W20: Tiny swaying cinnabar-red & gold silk luck charm dangling beneath the iron keel sill
      const swayK = Math.sin(ang + 0.45);
      rect(c, -10, floor + 1, 10, floor + 19, (x, y) => {
        const lx = c.lx(x + 0.5), dy = c.ly(y + 0.5) - (floor + 1);
        if (dy < 0 || dy > 16.8) return 0;
        const v = dy / 16.8;
        const cx = swayK * 3.8 * v * v + Math.sin(ang * 2 - dy * 0.25) * 0.45 * v;
        const dx = lx - cx;
        // Braided brass-cord loop & antique-bronze luck knot bead
        if (dy < 3.4) return Math.abs(dx) < 1.0 ? P.bronze[1]! : 0;
        if (dy < 6.4) {
          const r = Math.hypot(dx, dy - 4.9);
          if (r > 2.2) return 0;
          return r > 1.5 ? P.lacquer[4]! : dx < 0 ? P.gold[0]! : P.bronze[2]!;
        }
        // Gold silk binding collar + softly swaying forked crimson luck tassel
        if (dy < 8.0) return Math.abs(dx) < 1.7 ? (dx < 0 ? P.gold[0]! : P.gold[2]!) : 0;
        const tw = 1.6 + (dy - 8.0) * 0.16;
        if (Math.abs(dx) > tw) return 0;
        if (dy > 14.0 && Math.abs(dx) < 0.65) return 0;
        return dx < -0.25 ? P.red[1]! : dx < 0.85 ? P.red[2]! : P.red[4]!;
      });
      return;
    }

    // 1. Steep-incline (-58.5 deg) dual-sheave brass pulley carriage + side-offset wrought-iron gooseneck C-arm!
    // Matches SILK_CABLE's exact -49.2..-67.6 deg catenary climb so BOTH grooved brass pulley wheels ride flush
    // on the cable from Hoai Pho to Kumoji's overhead bullwheel while the curved gooseneck clears the cable cleanly.
    const cT = 0.5225, sT = -0.8526; // unit cable tangent along -58.5 deg (up-right)
    const cN = -0.8526, sN = -0.5225; // unit normal (up-left of cable so wheel bottom grooves ride directly on cable)
    rect(c, -18, -20, 14, 18, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      // Local coordinates in cable-aligned carriage frame: u along cable, v perpendicular (positive = up-left)
      const u = lx * cT + ly * sT;
      const v = lx * cN + ly * sN;
      // Dual spoked antique-brass grooved pulley sheaves centered at u = +-9.5, v = +3.9 (grooves seat dead-on v = 0 cable!)
      for (const wu of [-9.5, 9.5]) {
        const d = Math.hypot(u - wu, v - 3.9);
        if (d < 4.9) {
          if (d > 3.8) return P.lacquer[4]!;
          if (d < 1.5) return P.gold[1]!;
          if (d < 2.6) return P.bronze[3]!;
          return v > 3.9 ? P.bronze[0]! : P.bronze[2]!;
        }
      }
      // Tilted riveted wrought-iron carriage bogie beam spanning both pulley hubs + safety keeper straps cupping under cable
      const inBeam = Math.abs(u) <= 11.2 && v >= 0.4 && v <= 6.2;
      const inKeeper = Math.abs(Math.abs(u) - 4.8) <= 2.1 && v >= -2.4 && v <= 1.2;
      if (inBeam || inKeeper) {
        if (inBeam && (Math.abs(u) > 10.1 || v < 1.4 || v > 5.2)) return P.lacquer[4]!;
        if (inKeeper && (v < -1.4 || Math.abs(Math.abs(u) - 4.8) > 1.2)) return P.lacquer[4]!;
        // Central brass pivot trunnion pin at (u = 0, v = 3.2) where the gooseneck C-arm articulates
        if (Math.hypot(u, v - 3.2) < 1.8) return P.gold[1]!;
        return v > 3.2 ? P.lacquer[0]! : P.lacquer[2]!;
      }
      return 0;
    });
    // Sculpted side-offset wrought-iron gooseneck C-arm hanger: exits east from the tilted carriage pivot, arches
    // cleanly clear of the steep diagonal cable (peak right offset +13px at mid-height), and sweeps smoothly into
    // the ornate brass roof-crest collar & curved pagoda saddle braces — visually suspending the cabin IN FRONT of the cable!
    rect(c, -16, -2, 20, top + 2, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      // Smooth cubic-style gooseneck centerline cx(ly) from pivot (-2.0, -0.5) -> east bow (+12.5, 22) -> roof crest (0, top)
      const hFrac = clamp((ly + 0.5) / Math.max(1, top + 0.5), 0, 1);
      const bow = Math.sin(hFrac * Math.PI);
      const cx = -2.0 * (1 - hFrac) + bow * 13.8;
      const dx = lx - cx;
      const ax = Math.abs(dx);
      const stemHalf = ly < 8 ? 3.5 : ly > top - 14 ? 4.2 : 2.9;
      // Curved wrought-iron pagoda yoke braces flaring symmetrically out into the jade roof crest (ly > top - 24)
      if (ly > top - 24 && ly <= top + 1) {
        const bu = clamp((ly - (top - 24)) / 21, 0, 1);
        const braceSpan = 2.6 + bu * bu * 12.6;
        const bx = Math.abs(lx - cx * (1 - bu));
        if (Math.abs(bx - braceSpan) < 1.7) {
          return Math.abs(bx - braceSpan) > 1.0 ? P.lacquer[4]! : (lx < cx ? P.lacquer[0]! : P.lacquer[2]!);
        }
      }
      // Subtle forged-iron diagonal gusset strut bracing the gooseneck elbow back into the upper carriage
      if (ly >= 2 && ly <= 22) {
        const gu = (ly - 2) / 20;
        const gx = -1.5 + gu * 9.5;
        if (Math.abs(lx - gx) < 1.4 && lx < cx - 1.5) {
          return Math.abs(lx - gx) > 0.8 ? P.lacquer[4]! : P.lacquer[1]!;
        }
      }
      if (ax > stemHalf) return 0;
      if (ax > stemHalf - 1.0) return P.lacquer[4]!;
      // Decorative antiqued-brass articulation bands at roof collar & gooseneck elbow
      if ((ly > top - 13 && ly < top - 8) || (ly > 20 && ly < 24)) return dx < 0 ? P.bronze[0]! : P.bronze[2]!;
      return dx < -0.4 ? P.lacquer[0]! : dx < 1.2 ? P.lacquer[2]! : P.lacquer[3]!;
    });

    // 2. Sweeping curved glazed emerald-jade Chinese pagoda roof w/ brass ridge finial & upturned eaves
    const eaveW = hw + 16;
    rect(c, -eaveW, top - 14, eaveW, top + 15, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const ax = Math.abs(lx);
      // Central antique-brass pagoda roof finial
      if (ax < 3.6 && ly >= top - 14 && ly < top - 7) {
        if (ax > 2.6) return P.lacquer[4]!;
        return lx < 0 ? P.gold[1]! : P.bronze[2]!;
      }
      // Graceful concave upturned Chinese temple eave silhouette
      const u = clamp(ax / eaveW, 0, 1);
      const flip = Math.pow(Math.max(0, u - 0.62) / 0.38, 2.1);
      const slopeTop = top - 8 + u * 16.5 - flip * 7.2;
      const slopeBot = top + 11.5 - flip * 5.8;
      if (ly < slopeTop || ly > slopeBot) return 0;
      // Crisp 1px dark contour border along top ridge & outer tips
      if (ly < slopeTop + 1.3 || ax > eaveW - 1.4) return P.lacquer[4]!;
      // Carved glazed-jade & brass ridge crest spine
      if (ly < slopeTop + 3.6) return ax > hw + 6 ? P.bronze[1]! : (lx < 0 ? P.jade[2]! : P.jade[4]!);
      // Deep shadowed eave soffit lip + gilt/bronze upturned corner ornament
      if (ly > slopeBot - 2.6) {
        if (ax > hw + 5) return ly > slopeBot - 1.3 ? P.lacquer[4]! : P.bronze[1]!;
        return P.lacquer[4]!;
      }
      // Vertical ribbed glazed emerald-jade tile courses matching Hoi An & Tsuji roofs
      const rib = (((lx + eaveW) % 6.5) + 6.5) % 6.5;
      const dFrac = (ly - slopeTop) / Math.max(1, slopeBot - slopeTop);
      const lit = (lx < 0 ? -0.18 : 0.22) + dFrac * 0.26;
      if (rib < 1.4) return lit < 0.08 ? P.jade[3]! : P.jade[4]!;
      if (rib > 5.0) return P.jade[7]!;
      if (dFrac > 0.72) return P.pine[3]!;
      return lit < 0.02 ? P.jade[4]! : lit < 0.24 ? P.jade[5]! : P.jade[6]!;
    });

    // 3. Pair of small crimson silk tassels hanging & gently swaying beneath the upturned jade roof tips
    for (const side of [-1, 1] as const) {
      const tx = side * (eaveW - 4.5);
      const ty0 = top + 6.5;
      const tSway = Math.sin(ang + side * 0.55) * 1.9;
      rect(c, tx - 5, ty0, tx + 5, ty0 + 14, (x, y) => {
        const ly = c.ly(y + 0.5) - ty0;
        const sv = clamp((ly - 1.5) / 12.5, 0, 1);
        const lx = c.lx(x + 0.5) - (tx + tSway * sv * sv);
        if (ly < 2.2) return Math.abs(lx) < 1.1 ? P.bronze[1]! : 0;
        if (ly < 4.8) return Math.abs(lx) < 2.1 ? (lx < 0 ? P.gold[1]! : P.bronze[2]!) : 0;
        const tw = 1.6 + (ly - 4.8) * 0.14;
        if (Math.abs(lx) > tw) return 0;
        if (ly > 12.2 && Math.abs(lx) < 0.6) return 0; // delicate forked silk fringe tip
        return lx < -0.2 ? P.red[2]! : lx < 0.9 ? P.red[3]! : P.red[4]!;
      });
    }

    // 4. Cabin back wall, glowing warm breathing lantern-lit wooden lattice windows & shadowed timber interior
    rect(c, -hw, top + 11, hw, floor, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      if (Math.abs(lx) > hw - 1.1) return P.lacquer[4]!;
      // Deep eave cast shadow band at cabin ceiling
      if (ly < top + 16.5) return P.umber[4]!;
      const winTop = top + 20, winBot = waistY + 2;
      if (ly >= winTop && ly <= winBot && Math.abs(lx) < hw - 6) {
        const winW = w - 12;
        const bayW = winW / 4;
        const bx = (((lx + winW / 2) % bayW) + bayW) % bayW;
        const wy = (ly - winTop) / Math.max(1, winBot - winTop);
        // Dark carved walnut window mullions + fine horizontal lattice muntins + upper transom
        const vMullion = bx < 1.8 || bx > bayW - 1.8;
        const hTransom = Math.abs(ly - (winTop + 12)) < 1.5 || Math.abs(ly - (winTop + 28)) < 1.1 || Math.abs(ly - (winTop + 42)) < 1.1;
        // Fine central sub-muntin inside each bay for authentic Hoi An / Chinese latticework
        const subVert = Math.abs(bx - bayW / 2) < 1.0 && ly > winTop + 12;
        const sill = ly > winBot - 3.2;
        if (sill) return P.umber[3]!;
        if (vMullion || hTransom || subVert) return lx < 0 ? P.timber[4]! : P.umber[3]!;
        // Round 41 W20: Suspended octagonal warm amber interior ceiling lantern (hanging cleanly in upper middle bay!)
        const lanY = ly - (winTop + 19.5);
        const lanSway = Math.sin(ang - 0.3) * 0.9;
        const ldx = lx - lanSway;
        if (ly >= winTop && ly < winTop + 13.5 && Math.abs(lx - lanSway * 0.4) < 1.0) return P.lacquer[3]!;
        if (Math.abs(ldx) <= 7.8 && lanY >= -7.8 && lanY <= 11.2) {
          if (lanY < -5.8 || (lanY > 6.2 && lanY <= 7.8)) {
            if (Math.abs(ldx) < 4.6) return Math.abs(ldx) > 3.6 ? P.lacquer[4]! : P.bronze[2]!;
          } else if (lanY >= -5.8 && lanY <= 6.2) {
            const lRad = Math.hypot(ldx / 6.8, lanY / 6.0);
            if (lRad < 1.0) {
              if (lRad > 0.84) return P.bronze[3]!;
              if (Math.abs(ldx) < 1.0 && lRad > 0.45) return P.bronze[2]!;
              const core = lRad - pulse * 0.22 - flick;
              return core < 0.24 ? P.gold[0]! : core < 0.56 ? P.ember[0]! : P.ember[1]!;
            }
          } else if (lanY > 7.8 && lanY <= 11.2 && Math.abs(ldx - Math.sin(ang) * 0.6) < 1.3) {
            return P.red[2]!;
          }
        }
        // Warm cozy breathing golden-amber interior lantern glow across all 4 lattice bays (0 harsh white!)
        const distC = Math.hypot((lx / (winW * 0.58)), (wy - 0.50) * 1.12);
        const gn = (vnoise(lx / 4, ly / 4, c.seed + 13) - 0.5) * 0.14;
        const breathe = (pulse - 0.5) * 0.22 + flick;
        const glow = clamp(distC + gn - breathe + (wy < 0.18 ? 0.26 : 0), 0, 1);
        return glow < 0.16 && pulse > 0.45 ? P.gold[0]! : glow < 0.34 ? P.ember[0]! : glow < 0.56 ? P.ember[1]! : glow < 0.78 ? P.ember[2]! : P.ember[3]!;
      }
      // Shaded weathered interior walnut planks below the window bay
      const seam = Math.abs((((lx + hw) % 13) + 13) % 13 - 6.5) < 0.9;
      if (seam) return P.umber[5]!;
      const gn = vnoise(lx / 2.6, ly / 9, c.seed + 9);
      return gn > 0.55 ? P.timber[4]! : P.umber[2]!;
    });
    rect(c, -hw, floor - 8, hw, floor, P.umber[4]!);
  },
});

// --- a paper charm -----------------------------------------------------------------------------

export interface CharmP {
  /** 0, 1: hanging, swaying a little; 2: lit (just used, re-arming). */
  frame?: number;
}

/** A talisman paper charm on a knotted cord: wind-whipped aged ofuda slip w/ vermilion calligraphy, fluttering crimson streamer & gold glow when lit. */
export const charm = definePainter<CharmP>("charm", {
  bounds() {
    return [-20, -2, 22, 60];
  },
  paint(c, p) {
    const f = p.frame ?? 0;
    const lit = f === 2;
    const sway = f === 1 ? 3.6 : lit ? 1.2 : -2.2;
    // Braided cord + bronze clip bead tilting with the mountain updraft
    c.buf.line(c.X(0), c.Y(0), c.X(sway), c.Y(15), P.umber[4]!);
    rect(c, -3 + sway, 13, 3 + sway, 17, (x) => (c.lx(x + 0.5) < sway ? P.bronze[1]! : P.bronze[3]!));
    // Wind-whipped talisman paper slip with sweeping S-curve wave & crisp calligraphic cinnabar seal
    rect(c, -13 + sway, 16, 15 + sway, 49, (x, y) => {
      const lx = c.lx(x + 0.5) - sway, ly = c.ly(y + 0.5);
      const dy = ly - 16;
      const dv = clamp(dy / 32, 0, 1);
      const wave = f === 1
        ? Math.sin(dy * 0.19 + 0.6) * 2.4 + dv * dv * 4.2
        : lit
          ? Math.sin(dy * 0.22) * 1.0
          : Math.sin(dy * 0.16) * -1.6 - dv * dv * 2.2;
      const rx = lx - wave;
      if (Math.abs(rx) > 6.8 || ly < 16 || ly > 47.5) return 0;
      if (Math.abs(rx) > 5.7 || ly < 17.2 || ly > 46.2) return lit ? P.gold[2]! : P.umber[4]!;
      if (ly < 19.5) return lit ? P.gold[0]! : P.red[3]!;
      const ink = (Math.abs(rx) < 1.4 && ly > 22 && ly < 42)
        || (Math.abs(ly - 25.5) < 1.3 && Math.abs(rx) < 4.2)
        || (Math.abs(ly - 32.5) < 1.2 && Math.abs(rx) < 3.4)
        || (Math.abs(ly - 39.0) < 1.2 && Math.abs(rx) < 2.8);
      if (ink) return lit ? P.gold[2]! : P.red[3]!;
      if (lit) return ly < 32 ? P.ember[0]! : P.gold[0]!;
      return rx < 0 ? P.paper[0]! : P.paper[2]!;
    });
    // Fluttering twin crimson silk streamer tails streaming downwind off the charm's bottom hem
    const tailBaseX = sway + (f === 1 ? 4.2 : lit ? 0.5 : -2.2);
    for (let k = 0; k < 10; k++) {
      const u = k / 9;
      const tx = tailBaseX + (f === 1 ? u * 5.8 + Math.sin(u * 4.5) * 1.6 : lit ? Math.sin(u * 4) * 1.2 : -u * 3.8 - Math.sin(u * 4.2) * 1.2);
      const ty = 47.5 + k;
      const sx = Math.round(c.X(tx)), sy = Math.round(c.Y(ty));
      c.buf.set(sx, sy, lit ? P.gold[1]! : u < 0.5 ? P.red[2]! : P.red[4]!);
      if (k < 6) c.buf.set(sx + 1, sy, lit ? P.ember[0]! : P.red[3]!);
    }
    if (lit) {
      for (const [dx, dy] of [[-12, 28], [12, 22], [-10, 14], [11, 42], [-11, 40]] as const) {
        rect(c, dx + sway, dy, dx + sway + 2, dy + 2, P.ember[0]!);
      }
    }
  },
});

// --- live spinning Kumoji cableway bullwheel & lower fairlead hoist pulley ---------------------

export interface BullwheelP {
  /** "main" (R=16 overhead Silk Line terminal sheave) or "hoist" (R=6.2 lower Kumo-bashi fairlead pulley). */
  size?: "main" | "hoist";
  /** 0..7 seamless 8-frame rotation loop. */
  frame?: number;
}

/** Forged-iron & antique-bronze spoked cableway sheave turning smoothly with traveling cable-groove glints. */
export const bullwheel = definePainter<BullwheelP>("bullwheel", {
  bounds(p) {
    const r = p.size === "hoist" ? 8 : 19;
    return [-r, -r, r, r];
  },
  paint(c, p) {
    const f = ((p.frame ?? 0) % 8 + 8) % 8;
    if (p.size === "hoist") {
      const R = 6.2;
      const a0 = (f / 8) * (Math.PI / 2);
      rect(c, -8, -8, 8, 8, (x, y) => {
        const dx = c.lx(x + 0.5), dy = c.ly(y + 0.5);
        const r = Math.hypot(dx, dy);
        if (r > R) return 0;
        if (r > R - 1.2) return P.lacquer[4]!;
        if (r > R - 2.6) {
          const ang = Math.atan2(dy, dx) - a0;
          const glint = Math.cos(ang * 4) > 0.72 && dx + dy < 0;
          return glint ? P.gold[0]! : dx + dy < 0 ? P.bronze[1]! : P.bronze[3]!;
        }
        if (r < 1.8) return P.gold[1]!;
        const ang = Math.atan2(dy, dx) - a0;
        const sp = Math.abs((((ang / (Math.PI / 2)) % 1) + 1) % 1 - 0.5);
        if (sp > 0.5 - 1.05 / Math.max(2.2, r)) return dx + dy < 0 ? P.lacquer[0]! : P.lacquer[2]!;
        return 0;
      });
      return;
    }
    // Overhead Silk Line terminal bullwheel (exact R=16 parity w/ tsuji.causeway gantry bracket!)
    const R = 16;
    const a0 = -(f / 8) * (Math.PI / 4); // 8-spoke seamless turn
    rect(c, -R - 2, -R - 2, R + 2, R + 2, (x, y) => {
      const dx = c.lx(x + 0.5), dy = c.ly(y + 0.5);
      const r = Math.hypot(dx, dy);
      if (r > R) return 0;
      const lit = (-0.65 * dx - 0.76 * dy) / Math.max(1, r);
      const ang = Math.atan2(dy, dx) - a0;
      // Outer grooved iron tire w/ animated traveling cable-strand glint lugs!
      if (r > R - 3.0) {
        if (r > R - 1.0) return P.lacquer[4]!;
        if (r > R - 2.0) {
          const lug = Math.cos(ang * 8) > 0.68;
          if (lug && lit > -0.15) return P.gold[1]!;
          return lit > 0.15 ? P.lacquer[0]! : P.lacquer[3]!;
        }
        return P.umber[5]!;
      }
      // Antique-bronze inner flange w/ rotating brass rivet studs
      if (r > R - 5.2) {
        const bolt = Math.cos(ang * 8) > 0.86;
        if (bolt) return P.gold[0]!;
        return lit > 0.1 ? P.bronze[1]! : P.bronze[3]!;
      }
      // Central gold & bronze axle hub
      if (r < 4.2) {
        if (r < 1.8) return P.gold[1]!;
        return r > 3.2 ? P.lacquer[4]! : lit > 0 ? P.bronze[1]! : P.bronze[3]!;
      }
      // 8 rotating heavy chamfered timber-and-iron spokes
      const sp = Math.abs((((ang / (Math.PI / 4)) % 1) + 1) % 1 - 0.5);
      if (sp > 0.5 - 1.55 / Math.max(3, r)) {
        return lit > 0.05 ? P.timber[2]! : P.timber[5]!;
      }
      return 0;
    });
  },
});

// --- live wind-whipped cable talisman tags & prayer streamers (Kumoji terminal cables) ----------

export interface CableTagP {
  style?: "cinnabar" | "gold";
  phase?: number;
  /** 0..5 seamless 6-frame high-altitude mountain-wind flutter loop. */
  frame?: number;
}

/** Wind-whipped paper ofuda talisman & fluttering crimson/gold silk streamer lashed to Kumoji's mountain cables. */
export const cabletag = definePainter<CableTagP>("cabletag", {
  bounds() {
    return [-14, -4, 34, 42];
  },
  paint(c, p) {
    const f = ((p.frame ?? 0) % 6 + 6) % 6;
    const style = p.style ?? "cinnabar";
    const ph = p.phase ?? 0;
    const ang = (f / 6) * Math.PI * 2 + ph;
    // Knotted hemp cable lashing collar at (0, 0)
    rect(c, -2, -2, 3, 3, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      return Math.hypot(lx, ly) < 2.2 ? (ly < 0 ? P.earth[2]! : P.umber[5]!) : 0;
    });
    // Wind-whipped ofuda paper slip streaming briskly east-southeast in the high chasm updraft
    const len = 26;
    const tipBlow = 10 + Math.sin(ang) * 4.8;
    rect(c, -8, 1, 24, 32, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      if (ly < 2 || ly > 2 + len) return 0;
      const v = (ly - 2) / len;
      const cx = tipBlow * Math.pow(v, 1.25) + Math.sin(ang - v * 4.4) * (1.2 + v * 2.6);
      const dx = lx - cx;
      const hw = 4.2 - v * 0.5;
      if (Math.abs(dx) > hw) return 0;
      if (Math.abs(dx) > hw - 1.0 || ly < 3.2 || ly > 1 + len) return P.umber[4]!;
      if (ly < 5.6) return style === "gold" ? P.gold[1]! : P.red[3]!;
      // Crisp calligraphy seal down center
      const glyph = (Math.abs(dx) < 1.0 && v > 0.22 && v < 0.82)
        || (Math.abs(v - 0.36) < 0.06 && Math.abs(dx) < 2.4)
        || (Math.abs(v - 0.62) < 0.06 && Math.abs(dx) < 2.0);
      if (glyph) return style === "gold" ? P.red[4]! : P.red[3]!;
      return style === "gold" ? (dx < 0 ? P.gold[0]! : P.gold[2]!) : (dx < 0 ? P.paper[0]! : P.paper[2]!);
    });
    // Trailing silk streamer whipping rapidly from the lower corner
    const baseX = tipBlow + Math.sin(ang - 4.4) * 3.8;
    const baseY = 2 + len;
    for (let k = 0; k < 12; k++) {
      const u = k / 11;
      const rx = baseX + u * (9.5 + Math.sin(ang + 0.5) * 3.2);
      const ry = baseY + u * 6.5 + Math.sin(ang - 4.4 - u * 5.2) * (1.8 + u * 2.0);
      const sx = Math.round(c.X(rx)), sy = Math.round(c.Y(ry));
      const col = style === "gold" ? (u < 0.5 ? P.gold[1]! : P.ember[1]!) : (u < 0.5 ? P.red[2]! : P.red[4]!);
      c.buf.set(sx, sy, col);
      if (k < 8) c.buf.set(sx, sy + 1, style === "gold" ? P.gold[2]! : P.red[3]!);
    }
  },
});

// --- live East Pavilion vertical cascade spray, mist puffs & rushing foam streaks ---------------

export interface CascadeSprayP {
  /** Width of the plunging waterfall column, px. */
  w: number;
  /** Vertical span of this cascade spray beat, px. */
  h: number;
  /** Phase offset in radians so stacked decks ripple organically out of sync. */
  phase?: number;
  /** Soften crest highlights slightly for recessed back-plane cascades (`op.wall`, P3 pillars). */
  haze?: boolean;
  /** Round 41 W20: Airy horizontal billowing deck-pass mist puffs curling around timber balconies. */
  deckMist?: boolean;
  /** 0..5 seamless 6-frame plunging water & mist puff loop. */
  frame?: number;
}

/** The cascade spray's flat steps (critic r6 #11): deck-pass wisps by density, edge puffs by cover, streaks by flow. */
const DECK_MIST_STEPS = [0.17, 0.26, 0.38] as const;
const SPRAY_PUFF_STEPS = [0.6, 0.67, 0.76] as const;
const SPRAY_STREAK_STEPS = [0.575, 0.62] as const;

/** Airy animated downward-rushing whitewater foam streaks, edge mist puffs & sunlit parabolic spray droplets. */
export const cascadespray = definePainter<CascadeSprayP>("cascadespray", {
  bounds(p) {
    return [-p.w * 0.5 - (p.deckMist ? 44 : 38), -p.h * 0.5 - 16, p.w * 0.5 + (p.deckMist ? 44 : 38), p.h * 0.5 + 18];
  },
  paint(c, p) {
    const f = ((p.frame ?? 0) % 6 + 6) % 6;
    const ph = p.phase ?? 0;
    const ang = (f / 6) * Math.PI * 2 + ph;
    const pfA = f / 6, pfB = ((f + 3) % 6) / 6;
    const wA = 0.5 - 0.5 * Math.cos((f / 6) * Math.PI * 2);
    const hw = p.w * 0.5, hh = p.h * 0.5;

    // Round 41 W20: Delicate wind-swept waterfall mist wisps curling asymmetrically where East Pavilion's cascade
    // passes behind 1F, 2F & 3F timber gallery decks (4x4 Bayer ordered translucency -> silky mist, 0 cotton balls!).
    if (p.deckMist) {
      rect(c, -hw - 40, -hh - 10, hw + 40, hh + 10, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        // Asymmetric mountain-breeze shear: east plume trails slightly farther & higher than west plume
        const spanX = lx >= 0 ? hw + 36 : hw + 22;
        const u = Math.abs(lx) / Math.max(12, spanX);
        const vOff = lx >= 0 ? -0.14 + u * 0.24 : 0.14 - u * 0.16;
        const v = (ly / Math.max(10, hh)) - vOff;
        if (u > 1.0 || Math.abs(v) > 1.0) return 0;
        const env = Math.pow(Math.max(0, 1 - u * u), 1.35) * Math.pow(Math.max(0, 1 - v * v), 1.25);
        if (env < 0.10) return 0;
        const dirX = lx >= 0 ? -1 : 1;
        const driftA = dirX * pfA * 28;
        const driftB = dirX * pfB * 28;
        const pn = wA * fbm((lx + driftA) / 15, (ly - pfA * 9) / 7.2, c.seed + 37, 2)
          + (1 - wA) * fbm((lx + driftB) / 15, (ly - pfB * 9) / 7.2, c.seed + 37, 2);
        const wisp = wA * fbm((lx + driftA * 0.6) / 7.5, (ly - pfA * 14) / 5.5, c.seed + 41, 2)
          + (1 - wA) * fbm((lx + driftB * 0.6) / 7.5, (ly - pfB * 14) / 5.5, c.seed + 41, 2);
        const dens = env * Math.max(0, pn * 1.18 + wisp * 0.38 - 0.52);
        if (dens <= 0.03) return 0;
        // (critic r6 #11: "a regular 1 px checkerboard clipped into rectangles") the wisps in flat steps, solid
        // clusters their billows shape, one cell of dither only where two steps meet (it was a 4x4 lace over all of it)
        const st = flatStep(dens, x, y, DECK_MIST_STEPS);
        if (st === 0) return 0;
        if (st === 3) return P.cloud[0]!;
        if (st === 2) return P.cloud[1]!;
        return wisp > 0.52 ? P.cloud[2]! : P.jade[0]!;
      });
      // 12 fine sunlit spray droplets flicking outward along the deck-pass mist rim
      for (let k = 0; k < 12; k++) {
        const side = (k % 2 === 0) ? -1 : 1;
        const phD = ((f + k * 1.7) % 6) / 6;
        const dx = side * (hw * (0.28 + 0.44 * hash1(k * 9 + 1, c.seed + 53)) + phD * (24 + (k % 3) * 7));
        const dy = (hash1(k * 5 + 2, c.seed + 59) - 0.5) * hh * 0.85 - Math.sin(phD * Math.PI) * 8 + phD * 6;
        c.buf.set(Math.round(c.X(dx)), Math.round(c.Y(dy)), phD < 0.42 ? P.cloud[0]! : P.jade[0]!);
      }
      return;
    }

    // 1. Airy periodic downward-rushing whitewater shimmer streaks & feathery mist wisps along cascade edges
    //    (sparse translucent shimmer — preserves cedar beams, stairs & carved rock behind!)
    rect(c, -hw - 26, -hh - 6, hw + 26, hh + 6, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const u = Math.abs(lx) / Math.max(8, hw);
      const v = ly / Math.max(8, hh); // -1..+1
      const vEnv = Math.max(0, 1 - v * v);
      if (vEnv < 0.08) return 0;
      // Inner falling whitewater foam streaks (2-phase downward scroll, zero loop pop)
      if (u < 0.96) {
        const flow = wA * fbm(lx / 4.2, (ly - pfA * 48) / 14, c.seed + 13, 2)
          + (1 - wA) * fbm(lx / 4.2, (ly - pfB * 48) / 14, c.seed + 13, 2);
        const streak = flow * (1 - u * u * 0.55) * vEnv;
        // (critic r6 #11) flat steps, one cell of dither on their seams (the lower step was a 1 px checker)
        const ss = flatStep(streak, x, y, SPRAY_STREAK_STEPS);
        if (ss === 2) return p.haze ? P.cloud[1]! : P.cloud[0]!;
        if (ss === 1) return u > 0.45 ? P.jade[0]! : (p.haze ? P.cloud[2]! : P.cloud[1]!);
      }
      // Asymmetric airy aqua-silver edge mist wisps peeling outward near rock/deck breaks (never symmetric cotton balls!)
      if (u >= 0.48 && u < 1.80) {
        const vOff = lx >= 0 ? -0.22 : 0.18;
        const vShift = v - vOff;
        if (Math.abs(vShift) < 0.64) {
          const puffEnv = Math.max(0, 1 - Math.abs(vShift) / 0.64) * Math.max(0, 1 - Math.abs(u - 1.02) / 0.78);
          const driftX = (lx >= 0 ? -1 : 1) * pfA * 22;
          const driftXB = (lx >= 0 ? -1 : 1) * pfB * 22;
          const pn = wA * fbm((lx + driftX) / 9.5, (ly - pfA * 18) / 7.5, c.seed + 29, 2)
            + (1 - wA) * fbm((lx + driftXB) / 9.5, (ly - pfB * 18) / 7.5, c.seed + 29, 2);
          const cov = puffEnv * (0.36 + 0.88 * pn);
          const sp = flatStep(cov, x, y, SPRAY_PUFF_STEPS);
          if (sp === 3) return p.haze ? P.cloud[1]! : P.cloud[0]!;
          if (sp === 2) return p.haze ? P.cloud[2]! : P.cloud[1]!;
          if (sp === 1) return P.jade[0]!;
        }
      }
      return 0;
    });

    // 2. 18 crisp sunlit parabolic spray droplets kicking outward left & right into the pavilion air
    for (let k = 0; k < 18; k++) {
      const side = (k % 2 === 0) ? -1 : 1;
      const phD = ((f + k * 1.45) % 6) / 6;
      const startY = (hash1(k * 7 + 3, c.seed + 43) - 0.5) * hh * 1.15;
      const dx = side * (hw * (0.62 + 0.30 * hash1(k * 11, c.seed + 47)) + phD * (18 + (k % 4) * 6));
      const dy = startY - Math.sin(phD * Math.PI) * (9 + (k % 3) * 4) + phD * phD * 18 + Math.sin(ang + k) * 1.2;
      const sx = Math.round(c.X(dx)), sy = Math.round(c.Y(dy));
      const col = phD < 0.42 ? P.cloud[0]! : phD < 0.74 ? P.cloud[1]! : P.jade[0]!;
      c.buf.set(sx, sy, col);
      if (k % 3 === 0 && phD > 0.15 && phD < 0.80) c.buf.set(sx - side, sy + 1, P.jade[0]!);
    }
  },
});

// --- the Kumo-bashi rope bridge ----------------------------------------------------------------

export interface BridgeP {
  /** "deck": a stretch of the dropped bridge along pts (world px relative to the anchor); "rolled": the deck lashed up at the Kumoji end. */
  part: "deck" | "rolled";
  pts?: number[];
  /** Rolled: how far east (px) its rope runs to the lashing post, and how high there. */
  tie?: [number, number];
}

/** Weathered cedar slats lashed across twin hemp foot ropes w/ braided hand ropes & hanging verticals. */
export const ropebridge = definePainter<BridgeP>("ropebridge", {
  bounds(p) {
    if (p.part === "rolled") return [-64, Math.min(-12, (p.tie?.[1] ?? 0) - 8), Math.max(18, (p.tie?.[0] ?? 0) + 8), 156];
    const pts = p.pts ?? [0, 0];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < pts.length; i += 2) {
      x0 = Math.min(x0, pts[i]!); x1 = Math.max(x1, pts[i]!);
      y0 = Math.min(y0, pts[i + 1]!); y1 = Math.max(y1, pts[i + 1]!);
    }
    return [x0 - 6, y0 - 62, x1 + 6, y1 + 18];
  },
  paint(c, p) {
    if (p.part === "rolled") {
      // Heavy braided hemp tie-back rope routed from @palace's overhead hoist clevis (-16, 18)
      // across the bolted iron cornice shackle (3, -4) to the lashing bollard
      if (p.tie) {
        c.buf.line(c.X(-16), c.Y(17), c.X(3), c.Y(-4), P.umber[5]!);
        c.buf.line(c.X(-15), c.Y(17), c.X(4), c.Y(-3), P.earth[2]!);
        c.buf.line(c.X(3), c.Y(-4), c.X(p.tie[0]), c.Y(p.tie[1]), P.umber[5]!);
        c.buf.line(c.X(3), c.Y(-3), c.X(p.tie[0]), c.Y(p.tie[1] + 1), P.earth[2]!);
      }
      // Bolted wrought-iron cornice shackle cleat + bronze bolt seated solidly onto the stone edge
      rect(c, -6, -7, 10, 7, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        if (lx >= -3 && lx <= 8 && ly >= -5 && ly <= 5) {
          if (lx < -1.8 || lx > 6.8 || ly < -3.8 || ly > 3.8) return P.lacquer[4]!;
          if (Math.hypot(lx - 4, ly) < 1.8) return P.bronze[1]!; // bronze bolt head
          return ly < 0 ? P.lacquer[1]! : P.lacquer[3]!;
        }
        return 0;
      });
      // Twin taut braided hemp suspension slings hanging directly from the hoist shackle clevis (-16, 18)
      for (const [x0, y0, x1, y1] of [[-17, 18, -28, 30], [-15, 18, -4, 30]] as const) {
        c.buf.line(c.X(x0), c.Y(y0), c.X(x1), c.Y(y1), P.umber[5]!);
        c.buf.line(c.X(x0 + 1), c.Y(y0), c.X(x1 + 1), c.Y(y1), P.earth[2]!);
      }
      // Coiled cedar-slat Kumo-bashi bridge bundle nestled squarely inside @palace's cradle (-16, 40, r=18x19)
      const rcx = -16, rcy = 40, rx = 17, ry = 18;
      rect(c, rcx - rx - 3, rcy - ry - 3, rcx + rx + 3, rcy + ry + 14, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        // Short hanging frayed hemp rope tail below the cinch knot
        if (ly > rcy + ry - 2 && ly < rcy + ry + 11 && Math.abs(lx - (rcx - 3 + Math.sin(ly * 0.45) * 1.4)) < 2.2) {
          return lx < rcx - 3 ? P.earth[2]! : P.umber[5]!;
        }
        const dx = (lx - rcx) / rx, dy = (ly - rcy) / ry;
        const r2 = dx * dx + dy * dy;
        if (r2 > 1.0) return 0;
        const rad = Math.sqrt(r2);
        // Outer plank silhouette bevel (faceted timber slats around rim instead of a flat smooth circle)
        const ang = Math.atan2(dy, dx);
        const facet = Math.cos(((ang * 10) % (Math.PI * 2))) * 0.04;
        if (rad > 0.96 + facet) return 0;
        if (rad > 0.86 + facet) return P.lacquer[4]!;
        // Twin forged-iron & braided-hemp cinch straps + bronze buckle binding the rolled bridge
        const strap = Math.abs(dy + dx * 0.28);
        if (strap < 0.24) {
          if (Math.abs(dx) < 0.22 && strap < 0.18) {
            return Math.abs(dx) > 0.14 || strap > 0.12 ? P.umber[5]! : P.bronze[1]!; // bronze cinch clasp
          }
          if (strap > 0.18) return P.umber[5]!;
          const tw = Math.floor((lx + ly) / 3) % 2;
          return dx > 0.2 ? (tw ? P.earth[3]! : P.earth[4]!) : (tw ? P.earth[1]! : P.earth[2]!);
        }
        // Concentric coiled cedar bridge slats seen end-on w/ deep shadow crevices between turns
        const spiral = ((rad * 4.2 + ang / (Math.PI * 2)) % 1 + 1) % 1;
        if (spiral < 0.18 || rad < 0.20) return P.umber[5]!;
        const lit = dx * 0.42 + dy * 0.58;
        return lit < -0.22 ? P.timber[2]! : lit < 0.14 ? P.timber[3]! : lit < 0.46 ? P.timber[4]! : P.timber[5]!;
      });
      return;
    }
    const pts = p.pts ?? [];
    for (let i = 2; i < pts.length; i += 2) {
      const ax = pts[i - 2]!, ay = pts[i - 1]!, bx = pts[i]!, by = pts[i + 1]!;
      const len = Math.hypot(bx - ax, by - ay);
      // Twin foot-ropes & weathered timber deck slats with bevelled top highlights
      c.buf.line(c.X(ax), c.Y(ay + 6), c.X(bx), c.Y(by + 6), P.umber[5]!);
      c.buf.line(c.X(ax), c.Y(ay + 5), c.X(bx), c.Y(by + 5), P.earth[3]!);
      for (let s = 0; s < len; s += 9) {
        const u = s / len, x = ax + (bx - ax) * u, y = ay + (by - ay) * u;
        const idx = Math.floor(s / 9);
        const hV = hash1(idx, c.seed + i * 7);
        rect(c, x - 3.5, y - 1.5, x + 3.5, y + 5.5, (_px, py) => {
          const dy = c.ly(py + 0.5) - y;
          if (dy < -0.3) return hV > 0.5 ? P.timber[2]! : P.timber[3]!;
          if (dy > 4.0) return P.umber[5]!;
          return hV > 0.6 ? P.timber[3]! : P.timber[4]!;
        });
      }
      // Braided double handrail rope + vertical rope hangers every 56 px
      c.buf.line(c.X(ax), c.Y(ay - 49), c.X(bx), c.Y(by - 49), P.umber[5]!);
      c.buf.line(c.X(ax), c.Y(ay - 48), c.X(bx), c.Y(by - 48), P.earth[2]!);
      c.buf.line(c.X(ax), c.Y(ay - 24), c.X(bx), c.Y(by - 24), P.umber[4]!);
      for (let s = 0; s < len; s += 56) {
        const u = s / len, x = ax + (bx - ax) * u, y = ay + (by - ay) * u;
        c.buf.line(c.X(x), c.Y(y - 48), c.X(x), c.Y(y + 1), P.umber[5]!);
        c.buf.line(c.X(x + 1), c.Y(y - 48), c.X(x + 1), c.Y(y + 1), P.earth[3]!);
      }
    }
  },
});

// --- the lashing post that holds the rolled bridge ---------------------------------------------

export interface LashingP {
  h?: number;
}

/** A heavy weathered-timber bollard bound in braided hemp rope turns w/ iron cap & base collar. */
export const lashing = definePainter<LashingP>("lashing", {
  bounds(p) {
    const h = p.h ?? 54;
    return [-16, -h - 6, 16, 2];
  },
  paint(c, p) {
    const h = p.h ?? 54;
    // Weathered timber bollard post w/ ink silhouette & iron base shoe
    rect(c, -9, -h, 9, 1, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      if (Math.abs(lx) > 7.8) return P.lacquer[4]!;
      if (ly > -7) return lx < 0 ? P.lacquer[1]! : P.lacquer[3]!;
      const gn = vnoise(lx / 2.2, ly / 7, c.seed + 5);
      return lx < -2 ? (gn > 0.5 ? P.timber[2]! : P.timber[3]!) : lx < 3 ? P.timber[4]! : P.timber[6]!;
    });
    // Bevelled iron/bronze bollard cap
    rect(c, -11, -h - 5, 11, -h + 1, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5) - (-h - 5);
      if (Math.abs(lx) > 9.8 || ly < 1 || ly > 5) return P.lacquer[4]!;
      return ly < 2.6 ? (lx < 0 ? P.bronze[1]! : P.bronze[2]!) : P.lacquer[2]!;
    });
    // Braided diagonal turns of coiled hemp rope round the middle
    for (let ry = -h + 10; ry < -12; ry += 6) {
      rect(c, -12, ry, 12, ry + 5, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5) - ry;
        if (Math.abs(lx) > 10.6 || ly < 0.8 || ly > 4.2) return P.umber[5]!;
        const twist = Math.floor((lx + ly * 1.4 + 24) / 3.5) % 2;
        if (lx > 4) return twist ? P.earth[3]! : P.earth[4]!;
        return twist ? P.earth[1]! : P.earth[2]!;
      });
    }
  },
});

// --- the bamboo flume -------------------------------------------------------------------------

export interface FlumeP {
  /** Its bed, world px (absolute; anchor 0, 0), from the mouth down. */
  pts: number[];
}

/** A split-bamboo flume: a green trough with a bright water line, on posts every few H. */
export const flume = definePainter<FlumeP>("flume", {
  bounds(p) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < p.pts.length; i += 2) {
      x0 = Math.min(x0, p.pts[i]!); x1 = Math.max(x1, p.pts[i]!);
      y0 = Math.min(y0, p.pts[i + 1]!); y1 = Math.max(y1, p.pts[i + 1]!);
    }
    return [x0 - 12, y0 - 12, x1 + 12, y1 + 300];
  },
  paint(c, p) {
    const pts = p.pts;
    for (let i = 2; i < pts.length; i += 2) {
      const ax = pts[i - 2]!, ay = pts[i - 1]!, bx = pts[i]!, by = pts[i + 1]!;
      for (const [off, col] of [[2, P.cloud[1]!], [4, P.bamboo[2]!], [6, P.bamboo[2]!], [8, P.bamboo[3]!], [10, P.bamboo[4]!]] as const) {
        c.buf.line(c.X(ax), c.Y(ay + off), c.X(bx), c.Y(by + off), col);
      }
      // posts down from the trough every 6 H or so
      const len = Math.hypot(bx - ax, by - ay);
      for (let s = 0; s < len; s += 576) {
        const u = s / len, x = ax + (bx - ax) * u, y = ay + (by - ay) * u;
        c.buf.line(c.X(x), c.Y(y + 10), c.X(x), c.Y(y + 290), P.bamboo[4]!);
      }
    }
  },
});

// --- Yuemen's ring ----------------------------------------------------------------------------

export interface RingP {
  /** Outer radius and the band's thickness, px; anchor at its centre. */
  r: number;
  w: number;
}

/** A great stone ring in flat values: lit along its top left, shaded toward its lower right. */
export const ring = definePainter<RingP>("ring", {
  bounds(p) {
    return [-p.r - 2, -p.r - 2, p.r + 2, p.r + 2];
  },
  paint(c, p) {
    const r0 = p.r - p.w, r1 = p.r;
    rect(c, -r1, -r1, r1, r1, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const d = Math.hypot(lx, ly);
      if (d < r0 || d > r1) return 0;
      // the outer and inner rims a step lighter and darker, the light from the upper left
      if (d > r1 - 3) return P.karst[2]!;
      if (d < r0 + 3) return P.karst[6]!;
      const a = (lx + ly) / Math.max(1, d);
      return a < -0.4 ? P.karst[3]! : a > 0.5 ? P.karst[5]! : P.karst[4]!;
    });
  },
});

// --- a kite for the Kite Line ------------------------------------------------------------------

export interface KiteP {
  /** 0..7 seamless 8-frame high-altitude summit gale hover & ribbon-tail flutter cycle. */
  frame?: number;
}

/** A ceremonial silk mountain kite w/ bowed bamboo spars, vermilion & ivory gilt panels, flexing wingtips, taut bridle cords & billowing double crimson-gold silk tail streamers (0 P.ink). */
export const kite = definePainter<KiteP>("kite", {
  bounds() {
    return [-78, -230, 102, 8];
  },
  paint(c, p) {
    const f = ((p.frame ?? 0) % 8 + 8) % 8;
    const ang = (f / 8) * Math.PI * 2;
    const bobX = Math.sin(ang) * 2.2;
    const bobY = Math.cos(ang) * 3.0;
    const flutter = Math.sin(ang + 0.55);
    const cy = -150 + bobY, cx0 = bobX, hw = 56, hh = 66;

    // 1. Ceremonial diamond kite body with flexing bowed wingtip membranes & shimmering sun medallion
    rect(c, cx0 - hw - 4, cy - hh - 6, cx0 + hw + 4, cy + hh + 6, (x, y) => {
      const lx = c.lx(x + 0.5) - cx0;
      const u = lx / hw;
      // Progressive alpine-gale flex near wingtips (0px at central bamboo spine, subtle billow at tips!)
      const tipFlex = flutter * 3.2 * u * u + Math.sin(ang - Math.abs(u) * 1.4) * 1.1 * Math.abs(u);
      const ly = c.ly(y + 0.5) - cy - tipFlex;
      const k = Math.abs(lx) / hw + Math.abs(ly) / hh;
      if (k > 1) return 0;
      if (k > 0.94) return P.lacquer[4]!;
      if (k > 0.86) return (Math.sin(ang + lx * 0.08 - ly * 0.06) > 0.55 ? P.gold[0]! : P.gold[2]!);
      // Bowed bamboo cross-spar & central spine
      const bowY = -10 + u * u * 12;
      if (Math.abs(lx) < 2.1 || Math.abs(ly - bowY) < 2.0) return lx < 0 ? P.timber[3]! : P.timber[5]!;
      // Central gilded sun medallion w/ breathing summit-sun sheen
      const md = Math.hypot(lx, ly + 8);
      if (md < 12) {
        const sunSweep = (lx - Math.sin(ang) * 3.5) + (ly + 8);
        if (md < 6.5) return sunSweep < 1.5 ? P.gold[0]! : P.gold[1]!;
        return sunSweep < -1.0 ? P.gold[1]! : P.gold[2]!;
      }
      // Subtle silk membrane wind-ripple shading across vermilion & ivory panels
      const ripple = Math.sin(ang * 1.0 - Math.abs(u) * 3.2 + ly * 0.05) > 0.45;
      if (lx < 0) return ly < bowY ? (ripple ? P.red[1]! : P.red[2]!) : (ripple ? P.red[2]! : P.red[3]!);
      return ly < bowY ? (ripple ? P.paper[0]! : P.paper[1]!) : (ripple ? P.paper[1]! : P.paper[2]!);
    });

    // 2. Taut converging hemp bridle cords locked 0px solid to tether anchor (0, 0) on the Kite Line
    c.buf.line(c.X(0), c.Y(0), c.X(cx0 - 22), c.Y(cy - 6 + flutter * 0.5), P.umber[4]!);
    c.buf.line(c.X(0), c.Y(0), c.X(cx0 + 22), c.Y(cy - 6 + flutter * 0.5), P.umber[4]!);
    // Wingtip fluttering vermilion-gold corner tassels
    for (const side of [-1, 1]) {
      const wx = cx0 + side * hw;
      const wy = cy + flutter * 3.2 + Math.sin(ang - 1.4) * 1.1;
      for (let k = 0; k < 4; k++) {
        const t = (k + 1) / 4;
        const tx = wx + side * (2 + k * 2.6) + Math.sin(ang - t * 2.4 + side) * 2.0;
        const ty = wy + k * 3.2 + Math.cos(ang - t * 2.0) * 1.4;
        rect(c, tx - 1.5, ty - 1.5, tx + 1.5, ty + 1.5, () => (k === 0 ? P.gold[1]! : k % 2 ? P.red[2]! : P.red[3]!));
      }
    }

    // 3. Flowing double crimson-and-gold silk tail streamers rippling in a traveling alpine wind wave!
    const tailBaseX = cx0, tailBaseY = cy + hh;
    const drawTail = (lenX: number, lenY: number, phaseOff: number, amp: number, bows: number, main: boolean): void => {
      const segs = 14;
      let px0 = tailBaseX, py0 = tailBaseY;
      for (let s = 1; s <= segs; s++) {
        const t = s / segs;
        const env = Math.pow(t, 0.85);
        const wave = Math.sin(ang - t * 4.4 + phaseOff) * amp * env;
        const lift = Math.cos(ang - t * 3.8 + phaseOff) * (amp * 0.42) * env;
        const px1 = tailBaseX + lenX * t + wave * 0.45;
        const py1 = tailBaseY + lenY * t + wave + lift;
        c.buf.line(c.X(px0), c.Y(py0), c.X(px1), c.Y(py1), main ? P.umber[4]! : P.gold[2]!);
        if (main) c.buf.line(c.X(px0), c.Y(py0 + 1), c.X(px1), c.Y(py1 + 1), P.red[3]!);
        px0 = px1; py0 = py1;
      }
      for (let i = 0; i < bows; i++) {
        const t = (i + 1) / (bows + 0.5);
        const env = Math.pow(t, 0.85);
        const wave = Math.sin(ang - t * 4.4 + phaseOff) * amp * env;
        const lift = Math.cos(ang - t * 3.8 + phaseOff) * (amp * 0.42) * env;
        const bx = tailBaseX + lenX * t + wave * 0.45;
        const by = tailBaseY + lenY * t + wave + lift;
        const bw = main ? 5.2 : 3.6;
        const bh = main ? 2.6 : 2.0;
        const tilt = Math.cos(ang - t * 4.4 + phaseOff) * 1.4;
        rect(c, bx - bw, by - bh - 1, bx + bw, by + bh + 1, (rx, ry) => {
          const lx = c.lx(rx + 0.5) - bx;
          const ly = c.ly(ry + 0.5) - by - (lx / bw) * tilt;
          if (Math.abs(ly) > bh) return 0;
          if (Math.abs(lx) < 1.5) return P.gold[0]!;
          return (i + (main ? 0 : 1)) % 2 ? P.red[2]! : P.red[3]!;
        });
      }
    };
    drawTail(74, 72, 0.0, 9.5, 5, true);
    drawTail(70, 44, 1.55, 8.5, 3, false);
  },
});

// --- The Peak wind-sculpted summit cliff pine (Round 49 W28) -----------------------------------
// Reuses op.pine's exact Huangshan bark palette, gnarled knotted limb taper, dead splintered stubs,
// mossy clawing roots & exported needlePad() tufts, while breathing gently in an 8-frame high-altitude
// alpine breeze (roots 100% locked solid onto mossy karst crags; upper trunk, cantilevered boughs &
// needle pads flex organically with progressive tip phase lag; 0 P.ink, 0 rubbery stretch!).

export interface PeakPineP {
  /** Height of the tree, px; anchor at the root flare on the mossy karst crag. */
  h: number;
  /** Lean: -1 left, 1 right (default 1). */
  dir?: number;
  /** Long cantilevered cliff-edge bough: [length px, share of trunk height]. */
  arm?: [number, number];
  /** Trunk lean multiplier (default 1). */
  bend?: number;
  /** Share of trunk height where upper boughs begin. */
  armsFrom?: number;
  /** Root spread along rock, px. */
  roots?: number;
  /** Root downward claw depth into karst cracks, px. */
  grip?: number;
  /** Breeze sway multiplier (default 1). */
  sway?: number;
  /** Breeze phase offset in radians (default 0). */
  phase?: number;
  /** 0..7 seamless 8-frame alpine wind sway cycle. */
  frame?: number;
  /** Optional split mode: "trunk" paints rock-solid static lower trunk (behind foreground landings), "canopy" paints live swaying upper trunk + boughs + arm from splitU upward, "full" (default) paints whole tree. */
  part?: "full" | "trunk" | "canopy";
  /** Trunk height share where "trunk" ends and "canopy" begins (default 0.46 when split). */
  splitU?: number;
  /** Optional cast shadow on rock already painted behind the tree: [dx, dy] px. */
  cast?: [number, number];
}

const PEAK_BARK = [P.earth[3]!, P.timber[4]!, P.timber[5]!, P.umber[3]!, P.timber[6]!];

const PEAK_SHADE_OF = ((): Map<number, number> => {
  const m = new Map<number, number>();
  for (const [ramp, k] of [[P.karst, 2], [P.moss, 2], [P.earth, 1], [P.stone, 2], [P.pine, 1]] as const) {
    ramp.forEach((v, i) => m.set(v, ramp[Math.min(ramp.length - 1, i + k)]!));
  }
  return m;
})();

function ppSmooth01(a: number, b: number, v: number): number {
  const t = clamp((v - a) / Math.max(1e-6, b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function ppAlong(pts: [number, number][], t: number): [number, number] {
  const f = clamp(t, 0, 1) * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(f));
  const k = f - i;
  const [ax, ay] = pts[i]!, [bx, by] = pts[i + 1]!;
  return [ax + (bx - ax) * k, ay + (by - ay) * k];
}

// (Dex 12-09, the pines' limbs read as lumber: "parts like these") a limb is a curve through its points (Catmull-Rom:
// it bends where they kink instead of breaking at an angle like boards butted together), lit on its upper side like
// the trunk (it was lit underneath, which reads as a plank seen from below), its tone bands wandering along it and
// its bark broken into short plates along its own length (not blocks on the world's grid), tapering to a point at the
// tip (not a square cut), and, given `inside` (how far into the trunk a point lies: 0 at its bark's edge, 1 at its
// centre), growing out of the trunk on a flared base instead of lying across it: the limb's bark runs over the trunk's
// lit rim to a ragged line part way in, where the trunk's own bark takes over (no straight seam either way).
function ppLimb(
  c: PaintCtx, pts: [number, number][], w0: number, w1: number, seed: number,
  root = false, taper = 1.4, knots: number[] = [], inside?: (x: number, y: number) => number,
): void {
  const b = c.buf, d = c.d;
  const n = pts.length;
  if (n < 2) return;
  const pt = (i: number): [number, number] => pts[Math.max(0, Math.min(n - 1, i))]!;
  const samples: { x: number; y: number; nx: number; ny: number; s: number; u: number }[] = [];
  let L = 0;
  for (let k = 0; k + 1 < n; k++) {
    const [x0, y0] = pt(k - 1), [x1, y1] = pt(k), [x2, y2] = pt(k + 1), [x3, y3] = pt(k + 2);
    const len = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(2, Math.ceil(len * d * 2));
    for (let st = k === 0 ? 0 : 1; st <= steps; st++) {
      const t = st / steps, t2 = t * t, t3 = t2 * t;
      const x = 0.5 * (2 * x1 + (x2 - x0) * t + (2 * x0 - 5 * x1 + 4 * x2 - x3) * t2 + (3 * x1 - x0 - 3 * x2 + x3) * t3);
      const y = 0.5 * (2 * y1 + (y2 - y0) * t + (2 * y0 - 5 * y1 + 4 * y2 - y3) * t2 + (3 * y1 - y0 - 3 * y2 + y3) * t3);
      let dx = 0.5 * ((x2 - x0) + 2 * (2 * x0 - 5 * x1 + 4 * x2 - x3) * t + 3 * (3 * x1 - x0 - 3 * x2 + x3) * t2);
      let dy = 0.5 * ((y2 - y0) + 2 * (2 * y0 - 5 * y1 + 4 * y2 - y3) * t + 3 * (3 * y1 - y0 - 3 * y2 + y3) * t2);
      const dl = Math.hypot(dx, dy);
      if (dl < 1e-6) { dx = x2 - x1; dy = y2 - y1; }
      const m = Math.max(1e-6, Math.hypot(dx, dy));
      const prev = samples[samples.length - 1];
      if (prev) L += Math.hypot(x - prev.x, y - prev.y);
      samples.push({ x, y, nx: -dy / m, ny: dx / m, s: L, u: (k + t) / (n - 1) });
    }
  }
  // where the limb's centre leaves the trunk: its base flares out from there
  let s0 = 0;
  if (inside) for (const q of samples) { if (inside(q.x, q.y) <= 0) { s0 = q.s; break; } }
  const merge = (X: number, Y: number): number => 0.22 + 0.3 * vnoise(X / 2.2, Y / 3, seed + 5);
  const tipLen = Math.min(L * 0.3, Math.max(4, w1 * 2.6));
  for (const q of samples) {
    const { x: px, y: py, nx, ny, s, u } = q;
    let w = Math.max(1 / d, w0 + (w1 - w0) * Math.pow(u, taper));
    for (const kn of knots) w *= 1 + 0.42 * Math.exp(-Math.pow((u - kn) * 26, 2));
    if (inside) w *= 1 + 0.45 * Math.exp(-Math.max(0, s - s0) / Math.max(1, w0 * 0.5));
    if (!root) w = Math.max(1 / d, w * (0.2 + 0.8 * ppSmooth01(0, tipLen, L - s)));
    const wob = (vnoise1(s / 6, seed + 3) - 0.5) * 0.36;
    for (let o = -w / 2; o <= w / 2; o += 0.5 / d) {
      const X = px + nx * o, Y = py + ny * o;
      const qq = o / Math.max(0.5, w / 2);
      // (critic r6 #9: "the arm butts into the trunk at a hard seam with no collar") along its centre the limb's grain
      // runs on deep into the trunk, at its edges only past the rim: the line where the trunk's bark takes over is a
      // rounded, ragged collar round the limb's end, not a straight cut down the trunk
      if (inside && inside(X, Y) > merge(X, Y) + 0.4 * (1 - qq * qq)) continue;
      // the normal points up the screen when ny < 0: that side is the limb's top, lit like the trunk's sunward side
      const up = ny < 0 ? qq : -qq;
      const uw = up + wob;
      let i = uw > 0.5 ? 0 : uw > -0.1 ? 1 : uw > -0.6 ? 2 : 3;
      if (w * d > 2.5 && up < -0.84) i = 4;
      if (root && up > 0.2 && vnoise(X / 2.5, Y / 2, seed + 7) > 0.58) {
        b.set(Math.round(c.X(X)), Math.round(c.Y(Y)), P.moss[up > 0.6 ? 3 : 5]!);
        continue;
      }
      if (d >= 0.5 && w * d > 3) {
        const pl = vnoise(s / 3.2, o / 1.5, seed + 8);
        if (pl > 0.68) i = Math.min(4, i + 1);
        else if (pl < 0.17 && up > -0.3 && i < 4) {
          b.set(Math.round(c.X(X)), Math.round(c.Y(Y)), P.timber[up > 0.4 ? 2 : 3]!);
          continue;
        }
      }
      if (root) i = Math.min(4, i + 1);
      b.set(Math.round(c.X(X)), Math.round(c.Y(Y)), PEAK_BARK[i]!);
    }
  }
}

export const peakpine = definePainter<PeakPineP>("peakpine", {
  bounds(p) {
    const dir = p.dir ?? 1;
    const bend = p.bend ?? 1;
    const grip = p.grip ?? p.h * 0.18;
    const part = p.part ?? "full";
    const splitU = p.splitU ?? 0.46;
    if (part === "trunk") {
      const trunkSpan = Math.abs(p.h * bend * 0.50) + p.h * 0.14 + (p.roots ?? p.h * 0.18) + 28;
      return [-trunkSpan, -Math.ceil(p.h * 0.72 * (splitU + 0.05)) - 12, trunkSpan, Math.max(p.h * 0.12 + 10, grip + 16)];
    }
    const y1 = part === "canopy" ? -Math.floor(p.h * 0.72 * splitU) + 14 : Math.max(p.h * 0.16 + 10, grip + 16);
    if (p.arm) {
      const trunkLean = Math.abs(p.h * bend * 0.48);
      const fwd = trunkLean + p.arm[0] + p.h * 0.24 + 28;
      const back = trunkLean + p.h * 0.30 + 24;
      const y0 = -p.h * 0.98 - 24;
      return [dir >= 0 ? -back : -fwd, y0, dir >= 0 ? fwd : back, y1];
    }
    const fwd = p.h * 1.18 + 24;
    const back = p.h * 0.65 + 20;
    return [dir >= 0 ? -back : -fwd, -p.h * 1.18, dir >= 0 ? fwd : back, y1];
  },
  paint(c, p) {
    if (p.cast) {
      const b0 = c.buf, d0 = c.d;
      const ox = Math.round(p.cast[0] * d0), oy = Math.round(p.cast[1] * d0);
      const m = new IdxBuf(b0.w, b0.h, b0.ox - ox, b0.oy - oy, d0);
      peakpine.paint({ ...c, buf: m }, { ...p, cast: undefined });
      for (let i = 0; i < m.px.length; i++) {
        if (!m.px[i]) continue;
        const dk = PEAK_SHADE_OF.get(b0.px[i]!);
        if (dk !== undefined) b0.px[i] = dk;
      }
    }
    const b = c.buf, d = c.d, seed = c.seed;
    const H = p.h, dir = p.dir ?? 1;
    const bend = p.bend ?? 1;
    const great = !!p.arm;
    const part = p.part ?? "full";
    const splitU = p.splitU ?? 0.46;
    const flexStart = part === "full" ? 0.22 : splitU;
    const f = ((p.frame ?? 0) % 8 + 8) % 8;
    const ang0 = (f / 8) * Math.PI * 2 + (p.phase ?? 0);
    const amp = part === "trunk" ? 0 : (p.sway ?? 1);
    // Calm alpine breeze with gentle harmonic gust (0px displacement at trunk roots & splitU seam!)
    const gust = (phaseLag: number): number =>
      (Math.sin(ang0 - phaseLag) + 0.22 * Math.sin(2 * (ang0 - phaseLag) + 0.65)) * amp;
    const r = rng(seed);

    // 1. Trunk centerline: rock-solid roots (u <= flexStart), subtle firm wind-flex in upper trunk
    const pts: [number, number][] = [];
    if (great) {
      for (let k = 0; k <= 16; k++) {
        const u = k / 16;
        const flex = Math.pow(ppSmooth01(flexStart, 1.0, u), 1.65);
        const wdx = dir * gust(u * 0.45) * 2.4 * flex;
        const wdy = gust(u * 0.45 + 0.35) * 0.65 * flex;
        pts.push([
          dir * H * bend * (0.35 * Math.sin(u * 2.2) + 0.12 * u) + (vnoise1(u * 5, seed) - 0.5) * H * 0.08 + wdx,
          -H * 0.72 * u + wdy,
        ]);
      }
    } else {
      let x = 0;
      pts.push([0, 0]);
      for (let k = 1; k <= 16; k++) {
        const u = k / 16;
        const th = (0.08 + 0.86 * ppSmooth01(0.14, 0.86, u)) * bend;
        x += dir * Math.tan(th) * (H * 0.72 / 16);
        const flex = Math.pow(ppSmooth01(flexStart, 1.0, u), 1.65);
        const wdx = dir * gust(u * 0.42) * 2.8 * flex;
        const wdy = gust(u * 0.42 + 0.3) * 0.6 * flex;
        pts.push([x + (vnoise1(u * 5, seed) - 0.5) * H * 0.06 * u + wdx, -H * 0.72 * u + wdy]);
      }
    }
    // (Dex 12-09: "its skinny as fuck") a trunk with the girth of an old cliff pine: half as thick again, and it keeps
    // more of it up to the crown (was 0.072 / 0.085 of the height at the root, losing 70% of it by the top)
    const tw = (u: number): number => Math.max(1.5 / d, H * (great ? 0.112 : 0.118) * (1 - u * 0.6));
    const at = (u: number): [number, number] => ppAlong(pts, u);
    const spread = p.roots ?? H * 0.18, grip = p.grip ?? H * 0.16;
    const w0 = tw(0);
    // the trunk's half-width at a height (its bark's wobble; it narrows into the crown instead of ending as a post), and
    // how deep a point lies inside it, for the limbs that grow out of it (ppLimb)
    // (critic r7 #6: "the trunk above the joint steps down to a thin stick") over the great pine's arm the leader goes on
    // with most of its girth, narrowing only near the crown pad, instead of halving from just under the fork
    const halfAt = (ly: number, u: number): number =>
      tw(u) / 2 * (1 + 0.1 * (vnoise1(ly / 9, seed + 7) - 0.5)) * (great ? 1 - 0.3 * ppSmooth01(0.9, 1, u) : 1 - 0.5 * ppSmooth01(0.82, 1, u));
    // the fork: on the arm's side the trunk swells out under the arm (a concave fillet the arm's underside runs into)
    // and, less, over it, so the bark flows round the crotch instead of meeting the arm at a right angle
    const auF = p.arm ? p.arm[1] : 2;
    const forkExt = (u: number): number => {
      if (!great) return 0;
      const F = tw(auF);
      const under = F * 0.62 * Math.pow(ppSmooth01(auF - 0.15, auF - 0.035, u), 1.6) * (1 - ppSmooth01(auF, auF + 0.035, u));
      const over = F * 0.3 * (1 - ppSmooth01(auF + 0.035, auF + 0.1, u)) * ppSmooth01(auF, auF + 0.035, u);
      return Math.max(under, over);
    };
    const inTrunk = (x: number, y: number): number => {
      if (y < -H * 0.72 - 4 || y > 4) return -1;
      const u = clamp(-y / (H * 0.72), 0, 1);
      const dx = x - at(u)[0];
      const half = Math.max(0.5, halfAt(y, u) + (dx * dir > 0 ? forkExt(u) : 0));
      return 1 - Math.abs(dx) / half;
    };

    // 2. Gnarled trunk painted row-by-row with sun-lit timber bark plates & mossy root collar
    {
      const yTopLocal = part === "trunk" ? -H * 0.72 * (splitU + 0.02) : -H * 0.72 - 4;
      const yBotLocal = part === "canopy" ? -H * 0.72 * splitU + 2 : 5;
      const Y0 = Math.round(c.Y(yTopLocal)), Y1 = Math.round(c.Y(yBotLocal));
      for (let y = Math.max(Y0, b.oy); y < Math.min(Y1, b.y1); y++) {
        const ly = c.ly(y + 0.5);
        const u = clamp(-ly / (H * 0.72), 0, 1);
        const [mx] = at(u);
        let half = halfAt(ly, u);
        // (critic r7 #6: "no flare at the rope rail") the root flare rises a fifth of the trunk, so it shows over a rail
        // or a ledge's lip in front of the foot (was the bottom 9%, hidden behind them)
        if (u < 0.2) half *= 1 + 0.86 * Math.pow(1 - u / 0.2, 2.1);
        const ext = forkExt(u);
        const X0 = Math.round(c.X(mx - half - (dir < 0 ? ext : 0))), X1 = Math.round(c.X(mx + half + (dir > 0 ? ext : 0)));
        for (let x = Math.max(X0, b.ox); x < Math.min(X1, b.x1); x++) {
          const q = ((x + 0.5 - X0) / Math.max(1, X1 - X0)) * 2 - 1;
          let i = q < -0.55 ? 0 : q < 0.15 ? 1 : q < 0.65 ? 2 : 3;
          if (ly > 0.5 + 3.5 * vnoise1(c.lx(x + 0.5) / 3.2, seed + 11)) continue;
          if (d >= 0.5) {
            const pl = vnoise(c.lx(x + 0.5) / 2.2, ly / 7, seed + 8);
            if (pl > 0.66) i = Math.min(4, i + 1);
            else if (pl < 0.2 && q < 0.4) { b.set(x, y, P.timber[q < -0.3 ? 2 : 3]!); continue; }
          }
          if (X1 - x === 1) i = 4;
          if (u < 0.14 && q < -0.05 && vnoise(c.lx(x) / 2.2, ly / 2.5, seed + 9) > 0.54) {
            b.set(x, y, P.moss[q < -0.5 ? 3 : 5]!);
            continue;
          }
          b.set(x, y, PEAK_BARK[i]!);
        }
      }
    }

    // 3. Rock-locked gnarled roots gripping directly over mossy karst rock (always advances RNG identically!)
    {
      const nr = 5;
      for (let i = 0; i < nr; i++) {
        const side = i % 2 ? -1 : 1;
        const sx = side * w0 * (0.16 + 0.28 * r());
        const len = spread * (0.48 + 0.56 * r());
        const deep = grip * (0.52 + 0.50 * r());
        const rp: [number, number][] = [];
        const claw = i < 3;
        for (let k = 0; k <= 8; k++) {
          const t = k / 8;
          const x = sx + side * len * (1 - Math.pow(1 - t, 1.45)) * (claw ? 1 : 0.62 + 0.26 * hash1(i, seed + 4));
          const arch = -Math.sin(t * Math.PI) * w0 * (0.07 + 0.08 * hash1(i, seed + 5));
          const y = -w0 * 0.06 + arch + (claw ? deep * 0.72 * Math.pow(t, 2.3) : t * 2.4) + (vnoise1(t * 4 + i, seed + 3) - 0.5) * 1.2;
          rp.push([x, y]);
        }
        const rw = w0 * (0.27 + 0.1 * r());
        if (spread > 0 && part !== "canopy") {
          ppLimb(c, rp, rw, claw ? 1.8 : 2.8, seed + 40 + i, true);
          const [ex, ey] = rp[rp.length - 1]!;
          for (let k = 0; k < 5; k += 0.5 / d) {
            b.set(Math.round(c.X(ex + side * k * 0.25)), Math.round(c.Y(ey + k * 0.65)), P.karst[8]!);
          }
        }
      }
      if (spread > 0 && part !== "canopy") {
        // (critic r7 #6/#14: the root mound read as a plank laid under the tree) a smaller mound, its underside broken
        // where the roots go down into the rock instead of one smooth lens edge
        const mw = w0 * 1.25;
        for (let x = Math.round(c.X(-mw)); x < Math.round(c.X(mw)); x++) {
          const lx = c.lx(x + 0.5), u = lx / mw;
          const top = -w0 * 0.34 * Math.pow(Math.max(0, 1 - u * u), 1.4) - 1.8 * vnoise1(lx / 2.2, seed + 5);
          const bot = (4 + 2.5 * (1 - u * u)) * Math.pow(Math.max(0, 1 - u * u), 0.35) + 3 * (vnoise1(lx / 3.1, seed + 12) - 0.5);
          for (let y = Math.round(c.Y(top)); y < Math.round(c.Y(bot)); y++) {
            const ly = c.ly(y + 0.5);
            const v = (ly - top) / 6;
            if (v < 0.56 && vnoise(lx / 2.2, ly / 2.0, seed + 6) > 0.38) {
              b.set(x, y, tone(P.moss, clamp(0.32 + v * 0.65 + (u > 0 ? 0.16 : 0), 0, 1), x, y, 0.32));
              continue;
            }
            b.set(x, y, tone(P.earth, clamp(0.58 + v * 0.32, 0, 1), x, y, 0.32));
          }
        }
      }
    }
    if (part === "trunk") return;

    // 4. Swaying upper boughs & cantilevered eastern cliff-edge arm carrying live needlePad() masses
    interface PPMass { x: number; y: number; r: number; s: number; dark: number; stem: [number, number]; bounce: number; under: boolean }
    const masses: PPMass[] = [];
    const sizeK = [0.55, 1.35, 0.8, 1.6, 0.6, 1.1, 0.9, 1.45, 0.5, 1.2];
    let si = Math.floor(r() * sizeK.length);
    const nextSize = (): number => sizeK[(si++) % sizeK.length]! * (0.9 + 0.2 * r());
    const ps = great ? 0.42 : 1;
    const arms = great ? 3 + Math.floor(r() * 2) : 4 + Math.floor(r() * 2);
    const from = p.armsFrom ?? (great ? 0.38 : 0.66);

    for (let i = 0; i < arms; i++) {
      // (critic r7 #15: "straight, parallel, evenly spaced rods like ladder rungs") a lone pine's boughs leave the
      // trunk at uneven heights and angles: each sags a little out of the trunk, then lifts its tip by its own
      // amount, from nearly level to well up (new draws by hash, so the seed's other draws are where they were)
      const u0 = from + (1 - from) * (i / Math.max(1, arms - 1));
      const u = great ? u0 : clamp(u0 + (hash1(i, seed + 64) - 0.5) * 0.1 * (1 - from), from, 1);
      const [ax, ay] = at(u);
      const side = i === arms - 1 || (!great && u < 0.8) ? dir : i % 2 ? -dir : dir;
      const len = H * (0.25 + 0.3 * r()) * (1 - 0.45 * u) * (side === dir ? 1.25 : 0.8) * (great ? 0.45 : 1);
      const rise = len * (0.08 + 0.16 * r()) * (great ? 1 : -0.6 + 3 * hash1(i, seed + 66));
      const kink = 0.35 + 0.3 * r();
      const midR = r();
      const sag = great ? 0 : len * (0.03 + 0.1 * hash1(i, seed + 65));
      // Progressive alpine wind flex along each upper bough (mid-kink moves ~40%, outer tip ~100%)
      const gTip = gust(u * 0.65 + i * 0.42);
      const gLift = gust(u * 0.65 + i * 0.42 + 0.55);
      const tipDx = dir * gTip * (2.6 + len * 0.032);
      const tipDy = gLift * (1.2 + len * 0.020);
      const ap: [number, number][] = [
        [ax, ay],
        [ax + side * len * kink + tipDx * 0.38, ay - rise * (0.2 + 0.5 * midR) + sag + tipDy * 0.35],
        [ax + side * len + tipDx, ay - rise + tipDy],
      ];
      // (Dex 12-09) a bough just under or over the great arm, on its side, ran alongside it like a second plank: left
      // out (its pads' draws kept, so the rest of the tree is unchanged)
      if (great && side === dir && Math.abs(u - p.arm![1]) < 0.1) {
        nextSize();
        if (len > H * 0.16 * 0.5) nextSize();
        continue;
      }
      // (Dex 12-09: "branches cut a little abruptly") boughs taper into the pad they carry instead of thinning to a hair
      ppLimb(c, ap, Math.max(2.2, tw(u) * 0.46), 2.2, seed + 60 + i, false, 0.9, [0.45], inTrunk);
      const [ex, ey] = ap[2]!;
      const pr = H * 0.13 * ps * nextSize();
      const padFlutterX = dir * gust(u * 0.8 + i * 0.55 + 0.3) * 1.1;
      const padFlutterY = gust(u * 0.8 + i * 0.55 + 1.1) * 0.7;
      masses.push({
        x: ex + side * pr * 0.22 + padFlutterX,
        y: ey - pr * 0.2 + padFlutterY,
        r: pr, s: seed + 200 + i * 17, dark: great ? 0.12 : 0,
        stem: [ex - side * pr * 0.35, ey + 0.5], bounce: great ? 0.5 : 0.25, under: false,
      });
      if (len > H * 0.16 * (great ? 0.5 : 1)) {
        const [mx2, my2] = ppAlong(ap, 0.55);
        const pr2 = H * 0.09 * ps * nextSize();
        masses.push({
          x: mx2 + side * pr2 * 0.2 + padFlutterX * 0.55,
          y: my2 - pr2 * 0.5 - 1 + padFlutterY * 0.55,
          r: pr2, s: seed + 260 + i * 17, dark: great ? 0.12 : 0,
          stem: [mx2, my2], bounce: great ? 0.5 : 0.25, under: false,
        });
      }
    }

    // 5. Iconic long cantilevered cliff-edge arm overhanging the abyss (progressive gust wave!)
    if (p.arm) {
      const [len, au] = p.arm;
      const [ax, ay] = at(au);
      const ap: [number, number][] = [[ax, ay]];
      let x = ax, y = ay;
      const segs = 7;
      for (let k = 1; k <= segs; k++) {
        const t = k / segs;
        const slope = -0.16 + 0.4 * t * t + (t > 0.3 && t < 0.45 ? 0.2 : 0)
          + (k % 2 ? 1 : -1) * (0.11 + 0.13 * hash1(k, seed + 15))
          + (hash1(k, seed + 13) - 0.5) * 0.1;
        const dx = (len / segs) * (0.8 + 0.4 * hash1(k, seed + 14));
        x += dir * dx;
        y += dx * slope;
        const bendW = Math.pow(t, 1.45);
        const armGx = dir * gust(0.35 + t * 1.15) * 3.8 * bendW;
        const armGy = gust(0.85 + t * 1.15) * 3.2 * bendW;
        ap.push([x + armGx, y + armGy]);
      }
      // (Dex 12-09: "branches cut a little abruptly") the arm's splintered dead stubs read as branches sawn off: each is
      // a living twig now, tapering to a small tuft of needles (the same draws from the seed, so nothing else moves)
      const twig = (sx: number, sy: number, ang: number, tl: number, w: number, tuft: number, k: number, under: boolean): void => {
        const ex = sx + Math.cos(ang) * tl, ey = sy + Math.sin(ang) * tl;
        ppLimb(c, [[sx, sy], [(sx + ex) / 2 + dir * 1.2, (sy + ey) / 2], [ex, ey]], w, 1.8, seed + 70 + k, false, 0.85);
        masses.push({ x: ex + dir * tuft * 0.2, y: ey - tuft * (under ? 0.05 : 0.35), r: tuft, s: seed + 380 + k * 13, dark: under ? 0.22 : 0.12, stem: [ex, ey], bounce: 0.9, under });
      };
      for (const t of [0.22 + 0.1 * r(), 0.52 + 0.1 * r()]) {
        const [sx, sy] = ppAlong(ap, t);
        twig(sx, sy - 1, -Math.PI / 2 + dir * (0.25 + 0.4 * r()), 10 + r() * 10, 3.4, H * 0.045 * ps, Math.round(t * 100), false);
      }
      {
        const [sx, sy] = ppAlong(ap, 0.12 + 0.05 * hash1(1, seed + 78));
        twig(sx, sy + 1, Math.PI / 2 - dir * (0.5 + 0.3 * hash1(2, seed + 78)), 10 + hash1(3, seed + 78) * 6, 4.2, H * 0.04 * ps, 7, true);
      }
      {
        const [fx, fy] = ppAlong(ap, 0.5 + 0.06 * r());
        const fl = len * (0.2 + 0.06 * r());
        const fgx = dir * gust(1.05) * 2.2, fgy = gust(1.55) * 1.8;
        const fp: [number, number][] = [
          [fx, fy],
          [fx + dir * fl * 0.45 + fgx * 0.4, fy - fl * 0.32 + fgy * 0.4],
          [fx + dir * fl + fgx, fy - fl * 0.42 + fgy],
        ];
        ppLimb(c, fp, tw(au) * 0.42, 1.6, seed + 85, false, 0.9, [0.5]);
        const [qx, qy] = fp[2]!;
        const pr = H * 0.13 * ps * nextSize();
        masses.push({ x: qx + dir * pr * 0.22, y: qy - pr * 0.22, r: pr, s: seed + 350, dark: 0.12, stem: [qx, qy + 0.5], bounce: 0.8, under: false });
        const [mx, my] = ppAlong(fp, 0.5);
        const pr2 = H * 0.09 * ps * nextSize();
        masses.push({ x: mx - dir * pr2 * 0.2, y: my - pr2 * 0.55, r: pr2, s: seed + 360, dark: 0.12, stem: [mx, my], bounce: 0.8, under: false });
      }
      const shoots: [number, boolean, number][] = [
        [0.18, false, 0.9], [0.33, false, 1], [0.46, true, 0.8], [0.6, false, 1.05],
        [0.7, true, 1.15], [0.79, false, 1.2], [0.86, true, 1.35], [0.95, false, 1],
      ];
      const unders: PPMass[] = [];
      shoots.forEach(([t0, down, big], k) => {
        const [sx, sy] = ppAlong(ap, t0 + (r() - 0.5) * 0.04);
        const sl = H * (down ? 0.03 + 0.045 * t0 : 0.025 + 0.03 * r());
        const ang = (down ? 0.45 + 0.3 * r() : -(0.5 + 0.7 * r())) + gust(0.6 + t0 * 1.2 + k * 0.3) * 0.09;
        const tx = sx + dir * Math.cos(ang) * sl, ty = sy + Math.sin(ang) * sl;
        ppLimb(c, [[sx, sy], [(sx + tx) / 2 + dir * 1, (sy + ty) / 2 - (down ? 0 : 1.5)], [tx, ty]], Math.max(2.4, 4.6 * (1 - t0 * 0.45)), 1.8, seed + 90 + k, false, 0.8);
        {
          const fx = (sx + tx) / 2 + dir * 1, fy = (sy + ty) / 2 - (down ? 0 : 1.5);
          const fa = ang + (k % 2 ? 0.55 : -0.5);
          ppLimb(c, [[fx, fy], [fx + dir * Math.cos(fa) * sl * 0.55, fy + Math.sin(fa) * sl * 0.55]], 1.3, 1, seed + 120 + k, false, 0.8);
        }
        const pr = H * (down ? 0.085 : 0.1 + 0.04 * t0) * ps * nextSize() * big;
        (down ? unders : masses).push({
          x: tx + dir * pr * 0.25, y: ty - pr * (down ? 0.05 : 0.4),
          r: pr, s: seed + 300 + k * 23, dark: down ? 0.22 : 0.12,
          stem: [tx, ty + 0.5], bounce: 1, under: down,
        });
      });
      for (const m of unders) needlePad(c, m.x, m.y, m.r * 2.7, m.r * 0.85, m.s, m.dark, { stem: m.stem, bounce: m.bounce });
      // (the trunk's new girth carries into the arm: no more of it than the trunk has there, and a tip that ends in its pad)
      ppLimb(c, ap, tw(au) * 1.02, 4.2, seed + 80, false, 0.95, [0.18, 0.41, 0.66], inTrunk);
      const [tx, ty] = ap[segs]!;
      const prT = H * 0.14 * ps * nextSize();
      masses.push({ x: tx + dir * prT * 0.3, y: ty - prT * 0.22, r: prT, s: seed + 400, dark: 0.12, stem: [tx, ty], bounce: 1, under: false });
    }

    const [tx, ty] = pts[16]!;
    const prTop = H * 0.15 * ps * nextSize();
    const topGx = dir * gust(0.75) * 1.4, topGy = gust(1.25) * 0.8;
    masses.push({
      x: tx + dir * prTop * 0.2 + topGx, y: ty - prTop * 0.3 + topGy,
      r: prTop, s: seed + 500, dark: great ? 0.12 : 0, stem: [tx, ty + 1], bounce: 0.3, under: false,
    });
    masses.sort((a, q) => q.y - a.y);
    for (const m of masses) {
      const wk = 2.6 + hash1(m.s, seed + 22) * 0.9;
      needlePad(c, m.x, m.y, m.r * wk, m.r * (0.82 + 0.25 * hash1(m.s, seed + 23)), m.s, m.dark, { stem: m.stem, bounce: m.bounce });
    }
  },
});

// --- Prize Court East Launch cliff-clinging foreground pine (Round 50 W29) ---------------------
// Matches court.nearpine's exact dramatic foreground cliff-fissure rock pocket, gnarled surface
// roots, twisted furrowed bark trunk, articulated sweeping boughs & 3-lobe scalloped pine needle
// crowns (0 P.ink!), while breathing gently in an 8-frame high-altitude gorge breeze (0px-locked
// roots & lower trunk; progressive canopy bough flex staying strictly below Prize Court floor!).

export interface NearPineSwayP {
  /** Height of crown top above anchor (px) and lean (-1 left .. 1 right). */
  h: number;
  lean: number;
  /** Deterministic silhouette seed matching court.nearpine. */
  seed?: number;
  /** Breeze phase offset in radians. */
  phase?: number;
  /** 0..7 seamless 8-frame gorge-breeze sway cycle. */
  frame?: number;
}

export const nearpinesway = definePainter<NearPineSwayP>("nearpinesway", {
  bounds(p) {
    const fwd = p.h * 0.66 + 16;
    const back = p.h * 0.24 + 16;
    return [p.lean < 0 ? -fwd : -back, -p.h * 0.98 - 16, p.lean < 0 ? back : fwd, 68];
  },
  paint(c, p) {
    // Match court.nearpine's play-zoom near-plane framing (minLevel 0.9 -> never clutters wide panorama!)
    if (c.d < 0.85) return;
    const sd = p.seed ?? 7;
    const f = ((p.frame ?? 0) % 8 + 8) % 8;
    const ang0 = (f / 8) * Math.PI * 2 + (p.phase ?? 0);
    const gust = (lag: number): number => Math.sin(ang0 - lag) + 0.22 * Math.sin(2 * (ang0 - lag) + 0.6);
    const BARK = [P.timber[2]!, P.timber[4]!, P.umber[2]!, P.umber[3]!, P.umber[4]!, P.umber[5]!];
    const NEEDLE_LIT = [P.moss[1]!, P.moss[2]!, P.pine[0]!, P.pine[1]!];
    const NEEDLE_BODY = [P.pine[1]!, P.pine[2]!, P.pine[3]!, P.pine[4]!, P.pine[5]!, P.karst[8]!];
    const ROCK_RAMP = [P.karst[3]!, P.karst[4]!, P.karst[5]!, P.karst[6]!, P.karst[7]!, P.karst[8]!];

    const trunkAt = (t: number): [number, number] => {
      const flex = Math.pow(ppSmooth01(0.26, 1.0, t), 1.6);
      const wx = gust(t * 0.45) * 4.2 * flex;
      const wy = gust(t * 0.45 + 0.5) * 1.1 * flex;
      // (critic r7 #14: "a straight log of constant width propped on the cliff") it leaves its crack at a low angle and
      // bends upright through its lower half, instead of one straight lean from the foot
      return [
        p.lean * p.h * 0.36 * (1 - Math.pow(1 - t, 3.4)) + Math.sin(t * 6.2 + sd) * 14 * t + Math.cos(t * 3.1 + sd) * 5 + wx,
        -p.h * 0.8 * (t - 0.3 * t * (1 - t)) + wy,
      ];
    };

    const strokeLimb = (x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, sag: number, kSeed: number): void => {
      const steps = Math.max(12, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 3));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const cx = x0 + (x1 - x0) * t + Math.sin(t * Math.PI * 2 + kSeed) * 2.5 * t;
        const cy = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag;
        const rad = r0 + (r1 - r0) * t;
        rect(c, cx - rad - 1, cy - rad - 1, cx + rad + 1, cy + rad + 1, (X, Y) => {
          const lx = c.lx(X + 0.5), ly = c.ly(Y + 0.5);
          const dx = (lx - cx) / Math.max(1, rad), dy = (ly - cy) / Math.max(1, rad);
          if (dx * dx + dy * dy > 1) return 0;
          const sunRim = dx * -0.75 + dy * -0.65;
          const plate = fbm(lx * 0.24, ly * 0.16, sd + kSeed, 2) > 0.62 ? -0.14 : 0;
          const fissure = Math.sin(ly * 0.45 + lx * 0.25 + fbm(lx * 0.1, ly * 0.1, sd + 3, 2) * 3) > 0.72 ? -0.16 : 0;
          return tone(BARK, clamp(0.56 + sunRim * 0.36 + plate + fissure, 0, 1), X, Y, 0.22);
        });
      }
    };

    // 0. (critic r7 #14: "standing on a flat grey oval pad") the foot goes into a crack in a ledge of the cliff's own
    // stone, not onto a disc: a broken slab with a lit top face, a darker front face in strata and a ragged underside,
    // split where the trunk goes in; the trunk is painted first and the slab over its foot, the roots over the lip
    const [rx0, ry0] = trunkAt(0);
    const LW = 54;
    const ledgeTop = (lx: number): number => ry0 - 7 + (lx - rx0) * 0.1 + Math.round((vnoise1(lx / 9, sd + 71) - 0.5) * 5);
    const ledgeBot = (lx: number): number => {
      const u = Math.min(1, Math.abs(lx - rx0 - 6) / LW);
      return ry0 + 10 + 44 * Math.pow(1 - u, 1.2) + Math.round((vnoise1(lx / 6, sd + 73) - 0.5) * 10);
    };
    const fissureX = (ly: number): number => rx0 + 3 + (ly - ry0) * 0.18 + (vnoise1(ly / 7, sd + 77) - 0.5) * 6;

    // 1. Main gnarled trunk built in smooth segments (rock-locked below t=0.26, gentle wind-flex above!)
    const N = 22;
    for (let i = 0; i < N; i++) {
      const t0 = i / N, t1 = (i + 1) / N;
      const [ax, ay] = trunkAt(t0), [bx, by] = trunkAt(t1);
      // (and it tapers: a little flare at the crack, then narrowing all the way to the crown)
      const rAt = (t: number): number => 17 * (1 - t * 0.74) + (t < 0.12 ? Math.pow(1 - t / 0.12, 2) * 3 : 0);
      strokeLimb(ax, ay, bx, by, rAt(t0), rAt(t1), 0, i + 1);
    }
    rect(c, rx0 - LW - 4, ry0 - 16, rx0 + LW + 4, ry0 + 62, (X, Y) => {
      const lx = c.lx(X + 0.5), ly = c.ly(Y + 0.5);
      const edge = LW - 4 * Math.abs(vnoise1(ly / 3, sd + 75) - 0.5) - Math.max(0, ly - ry0 - 14) * 0.4;
      if (Math.abs(lx - rx0 - 6) > edge) return 0;
      const top = ledgeTop(lx), bot = ledgeBot(lx);
      if (ly < top || ly > bot) return 0;
      const d = ly - top;
      // the split the trunk goes into: dark along the top face either side of the foot, then a thin fissure down
      if (d < 4 && Math.abs(lx - rx0 + 2) < 22) return d < 2 ? P.karst[8]! : P.karst[7]!;
      if (Math.abs(lx - fissureX(ly)) < (ly < ry0 + 18 ? 1.6 : 0.9)) return P.karst[8]!;
      if (ly > bot - 2) return P.karst[8]!;
      if (d < 5) return tone(P.karst, 0.5 + 0.06 * ((lx - rx0) / LW) + (d > 3 ? 0.1 : 0), X, Y, 0.3);
      // moss where the top face turns down
      if (d < 9 && fbm(lx * 0.2, ly * 0.3, sd + 53, 2) > 0.56) return tone(P.pine, clamp(0.3 + d * 0.05, 0.14, 0.84), X, Y, 0.24);
      const strata = Math.sin(ly * 0.62 + fbm(lx * 0.07, ly * 0.05, sd + 29, 2) * 3.2) > 0.74 ? -0.14 : 0;
      const under = (ly - top) / Math.max(1, bot - top);
      return tone(ROCK_RAMP, clamp(0.34 + under * 0.46 + ((lx - rx0) / LW) * 0.1 + strata, 0.12, 0.94), X, Y, 0.26);
    });
    const rootTips: [number, number, number, number][] = [
      [rx0 - 40, ry0 + 4, 4.5, 1.2],
      [rx0 - 12, ry0 + 34, 4.8, 1.2],
      [rx0 + 30, ry0 + 18, 4.2, 1.1],
    ];
    for (const [ri, [ex, ey, r0, r1]] of rootTips.entries()) {
      strokeLimb(rx0 + (ex - rx0) * 0.1, ry0 - 6, ex, ey, r0, r1, 4, 110 + ri * 11);
    }

    // 2. Scalloped multi-lobe tufted needle crown painter (0 P.ink!)
    const paintCluster = (cx: number, cy: number, rw: number, rh: number, cSeed: number): void => {
      const subLobes: [number, number, number, number][] = [
        [-rw * 0.42, rh * 0.1, rw * 0.56, rh * 0.78],
        [rw * 0.42, rh * 0.12, rw * 0.54, rh * 0.75],
        [0, -rh * 0.14, rw * 0.68, rh * 0.9],
      ];
      for (const [ox, oy, lxR, lyR] of subLobes) {
        const px = cx + ox, py = cy + oy;
        rect(c, px - lxR - 6, py - lyR - 10, px + lxR + 6, py + lyR * 0.55 + 4, (X, Y) => {
          const lx = c.lx(X + 0.5), ly = c.ly(Y + 0.5);
          const du = (lx - px) / lxR;
          if (Math.abs(du) > 1.02) return 0;
          const dome = Math.sqrt(Math.max(0, 1 - du * du));
          const fan = Math.pow(0.5 + 0.5 * Math.cos((lx - px) * 0.42 + vnoise(lx * 0.08, 3, cSeed) * 3.8 + cSeed), 2.2);
          const jagged = (vnoise(lx * 0.55, ly * 0.15, cSeed + 7) - 0.5) * 4.5;
          const topY = py - dome * lyR - fan * 9 * dome + jagged;
          const botY = py + dome * lyR * 0.36 + 3 - fan * 2.5 + (vnoise(lx * 0.2, 9, cSeed) - 0.5) * 3;
          if (ly < topY || ly > botY) return 0;
          const depth = (ly - topY) / Math.max(1, botY - topY);
          const leftSun = clamp(0.5 - du * 0.45, 0, 1);
          const ang = Math.atan2(ly - (py + lyR * 0.2), lx - px);
          const needle = (((ang * 24 + fbm(lx * 0.16, ly * 0.16, cSeed + 11, 2) * 2.5) % 1) + 1) % 1;
          const tip = depth < 0.28 + leftSun * 0.12;
          if (tip && (fan > 0.32 || needle < 0.38)) {
            const hl = clamp(0.15 + depth * 1.4 - leftSun * 0.25 + (needle > 0.6 ? 0.18 : 0), 0, 1);
            return tone(NEEDLE_LIT, hl, X, Y, 0.25);
          }
          const belly = depth > 0.68 ? 0.25 : 0;
          const stroke = needle < 0.28 ? -0.1 : needle > 0.78 ? 0.12 : 0;
          const shade = clamp(0.18 + depth * 0.62 - leftSun * 0.18 + belly + stroke, 0, 1);
          return tone(NEEDLE_BODY, shade, X, Y, 0.28);
        });
      }
    };

    // 3. Sweeping boughs & crowning apex tuft flexing organically in the gorge wind (staggered phase lag!)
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
      const gX = gust(0.45 + t * 0.9 + bi * 0.35) * (3.6 + t * 2.4);
      const gY = gust(0.95 + t * 0.9 + bi * 0.35) * (1.8 + t * 1.1);
      const ex = bx + dir * (reach + jitter) + p.lean * 22 + gX;
      const ey = by - 10 - hash(bi, 2, sd) * 16 + gY;
      strokeLimb(bx, by, ex, ey + 6, 6.2 - t * 2.4, 2.2, 7, 30 + bi * 7);
      const fx = bx + (ex - bx) * 0.58, fy = by + (ey - by) * 0.58 - 6;
      const sgX = gust(0.8 + t * 1.0 + bi * 0.45) * 2.2;
      const sgY = gust(1.3 + t * 1.0 + bi * 0.45) * 1.2;
      strokeLimb(fx, fy + 4, fx + dir * 24 + sgX, fy - 12 + sgY, 3.0, 1.4, 3, 60 + bi * 5);
      paintCluster(ex, ey, rw + hash(bi, 3, sd) * 16, rh + hash(bi, 4, sd) * 6, sd * 13 + bi * 19 + 5);
      paintCluster(fx + dir * 24 + sgX, fy - 14 + sgY, rw * 0.66, rh * 0.72, sd * 17 + bi * 23 + 11);
    }
    const [tx, ty] = trunkAt(1);
    const topGx = gust(1.1) * 3.8, topGy = gust(1.6) * 1.6;
    strokeLimb(tx, ty + 8, tx + p.lean * 14 + topGx, ty - 14 + topGy, 4.8, 1.8, -3, 99);
    paintCluster(tx + p.lean * 14 + topGx, ty - 18 + topGy, 58, 28, sd * 31 + 7);
  },
});

export interface AlpineGrassP {
  /** Horizontal span of the alpine meadow tuft cluster, px (default 76). */
  w?: number;
  /** Peak blade height above ground spline, px (default 20). */
  h?: number;
  /** Number of grass blades across the cluster (default 20). */
  blades?: number;
  /** Local ridge slope dy/dx so roots follow the exact hillside curve (default 0). */
  slope?: number;
  /** Number of delicate 1-2px ivory/buttercup alpine wildflower stems (default 2). */
  flowers?: number;
  /** Breeze wave phase offset (radians, 0..2π). */
  phase?: number;
  frame?: number;
}

/**
 * Round 57 W36: Breeze-swaying alpine meadow grass & delicate highland wildflowers (`alpinegrass`,
 * 8f @ 5fps, 0 P.ink). Placed on Western Pass's sunlit hilltop brow (`plane: "play", under: true`)
 * so roots tuck seamlessly behind `op.rock`'s emerald-sage grass cap while slender sunlit blades
 * and tiny ivory/buttercup alpine blossoms ripple in a rolling mountain wind wave!
 */
export const alpineGrass = definePainter<AlpineGrassP>("alpinegrass", {
  bounds(p) {
    const hw = Math.ceil((p.w ?? 76) * 0.5);
    const hh = Math.ceil(p.h ?? 20);
    const slopeDrop = Math.ceil(Math.abs(p.slope ?? 0) * hw) + 4;
    return [-hw - 12, -hh - slopeDrop - 8, hw + 12, slopeDrop + 10];
  },
  paint(c, p) {
    const d = c.d, sd = c.seed;
    const w = p.w ?? 76, hw = w * 0.5;
    const hh = p.h ?? 20;
    const nBlades = Math.max(8, Math.round(p.blades ?? 20));
    const slope = p.slope ?? 0;
    const nFlowers = Math.max(0, Math.round(p.flowers ?? 2));
    const f = ((p.frame ?? 0) % 8 + 8) % 8;
    const ph = (f / 8) * Math.PI * 2 + (p.phase ?? 0);

    const put = (lx: number, ly: number, col: number): void => {
      c.buf.set(Math.round(c.X(lx)), Math.round(c.Y(ly)), col);
    };

    // 1. Layered breeze-swaying emerald-sage grass blades (back-to-front tone hierarchy, 0 P.ink!)
    for (let i = 0; i < nBlades; i++) {
      const u = ((i + 0.5) / nBlades) * 2 - 1; // -1..+1
      const jitterX = (hash(i, 1, sd) - 0.5) * (w / nBlades) * 0.85;
      const bx = clamp(u * hw + jitterX, -hw, hw);
      const env = Math.sqrt(Math.max(0.08, 1 - (bx / (hw + 2)) ** 2));
      const len = hh * (0.48 + 0.56 * env) * (0.76 + 0.36 * hash(i, 2, sd));
      const by = bx * slope + 4.5 + (hash(i, 3, sd) - 0.5) * 1.5;

      // Rolling mountain wind gust wave across the ridge (east-drifting alpine breeze)
      const wave = Math.sin(ph - bx * 0.032 + hash(i, 4, sd) * 0.9);
      const gust = 0.65 + 0.55 * wave + 0.16 * Math.sin(ph * 2 - bx * 0.05 + i * 0.7);
      const restLean = (hash(i, 5, sd) - 0.38) * 5.2;
      const bendX = restLean + gust * (3.4 + len * 0.16);
      const droopY = Math.abs(bendX) * 0.14;

      const lit = hash(i, 6, sd) < 0.44 || bx < -hw * 0.18;
      const deep = hash(i, 7, sd) < 0.30;
      const steps = Math.max(8, Math.ceil(len * Math.max(d, 0.5) * 1.6));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const t2 = t * t;
        const lx = bx + bendX * t2;
        const ly = by - len * t + droopY * t2;
        let col: number;
        if (t < 0.28) col = deep ? P.pine[3]! : P.pine[2]!;
        else if (t < 0.64) col = deep ? P.pine[1]! : lit ? P.moss[4]! : P.moss[5]!;
        else if (t < 0.86) col = deep ? P.moss[5]! : lit ? P.moss[3]! : P.moss[4]!;
        else col = lit ? (hash(i, 8, sd) < 0.45 ? P.moss[1]! : P.moss[2]!) : P.moss[3]!;
        put(lx, ly, col);
        // Subtle 2px thick stalk near the base, tapering cleanly to a 1px whisper tip
        if (t < 0.42) put(lx + (bendX >= 0 ? -0.9 : 0.9), ly + 0.4, deep ? P.pine[3]! : P.moss[6]!);
      }
    }

    // 2. Delicate nodding alpine wildflowers (1-2px ivory & warm buttercup blossoms, 0 P.ink!)
    for (let k = 0; k < nFlowers; k++) {
      const fu = nFlowers === 1 ? 0.08 : ((k + 0.5) / nFlowers) * 1.32 - 0.66;
      const fx = fu * hw + (hash(k, 21, sd) - 0.5) * 10;
      const fEnv = Math.sqrt(Math.max(0.25, 1 - (fx / (hw + 2)) ** 2));
      const flen = hh * (0.74 + 0.30 * fEnv) * (0.90 + 0.18 * hash(k, 22, sd));
      const fy = fx * slope + 4.0;
      const fWave = Math.sin(ph - fx * 0.032 + 0.4 + k * 1.3);
      const fBend = (hash(k, 23, sd) - 0.35) * 4.5 + (0.75 + 0.62 * fWave) * (4.2 + flen * 0.18);
      const fDroop = Math.abs(fBend) * 0.16;

      // Slender sunlit green wildflower stem
      const steps = Math.max(8, Math.ceil(flen * Math.max(d, 0.5) * 1.6));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const t2 = t * t;
        put(fx + fBend * t2, fy - flen * t + fDroop * t2, t < 0.35 ? P.pine[2]! : P.moss[4]!);
      }

      // Tiny 2-3px ivory edelweiss or buttercup gold blossom nodding at the stem tip
      const tx = fx + fBend;
      const ty = fy - flen + fDroop;
      const buttercup = ((k + Math.floor(hash(k, 24, sd) * 2)) & 1) === 1;
      if (buttercup) {
        put(tx, ty, P.gold[0]!);
        put(tx - 1, ty, P.gold[1]!);
        put(tx + 1, ty + 0.4, P.gold[2]!);
        put(tx, ty - 1, P.gold[1]!);
      } else {
        put(tx, ty, P.gold[2]!);
        put(tx - 1, ty, P.paper[0]!);
        put(tx + 1, ty, P.paper[1]!);
        put(tx, ty - 1, P.paper[0]!);
        put(tx, ty + 1, P.paper[2]!);
      }
    }
  },
});
