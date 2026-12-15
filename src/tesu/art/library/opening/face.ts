// The karst face model shared by the opening's rock (rock.ts, wall.ts): what a point on a cliff
// face looks like, side-on, in the morning light.
//
// (art loop round 3, after Dex's own sketch of how terrain is built) A cliff is a STACK OF CHUNKS,
// never one flat columnar texture. Bedded karst limestone breaks along its vertical joints and its
// bedding planes into blocks, so the face is:
//
// - Columns between the joints, of very different widths (a joint now and then missing, so a few
//   broad blocks stand between narrow ones), each joint hand-wobbly and leaning a little its own way.
// - Inside each column, breaks at its own irregular heights (never lined up with the next column's),
//   each tilting and wobbling: so the blocks step up and down across the face like the sketch, every
//   one a different size.
// - Each block stands forward or sits back by its own amount, grouped first into a few big masses
//   (a slow field across the face, the giant buttresses where given) and then block by block.
//   Forward blocks are lit and lighter, recessed ones darker and cooler. Where one block stands in
//   front of its neighbour it casts a shadow on it (down and to the right: the sun is up and left);
//   where a block steps forward of the one above, its top is a ledge carrying a cap of green (the only
//   green on the face); where the one above overhangs, a shadow lies under it. Every block is a rounded
//   form (a lit left flank, its right side turning into shade, corners chipped, never square).
// - Grooves and dark stains only where water runs: down from a green ledge or from the lip.
// - Near levels add the grain (a crack, a fine bedding line); far levels keep only the blocks.
// - Giant masses (optional) group the blocks into big buttresses and gullies for the wide frames.

import type { PaintCtx } from "../../painter.ts";
import { P, paletteRGBA } from "../../palette.ts";
import { clamp, fbm, fbm1, hash, hash1, tone, vnoise, vnoise1 } from "../../raster.ts";
import { ROCK_TEX_H, ROCK_TEX_W, rockTexData } from "./rock-tex.ts";

// Precomputed 256-entry LUT mapping Tesu palette indices from rock-tex.ts -> { tone, material }
// so plate baking stays blazing fast with zero per-pixel palette scans.
const MAT_ROCK = 0;
const MAT_MOSS = 1;
const MAT_WARM = 2;
const ROCK_LUT_T = new Float32Array(256);
const ROCK_LUT_M = new Uint8Array(256);
(() => {
  const rgba = paletteRGBA();
  const mossTone = new Map<number, number>();
  P.moss.forEach((id, i) => mossTone.set(id, (i / Math.max(1, P.moss.length - 1)) * 0.78));
  P.bamboo.forEach((id, i) => mossTone.set(id, (i / Math.max(1, P.bamboo.length - 1)) * 0.68));
  P.pine.forEach((id, i) => mossTone.set(id, 0.52 + (i / Math.max(1, P.pine.length - 1)) * 0.44));
  const warmSet = new Set<number>([...P.stone, ...P.paper, ...P.earth, ...P.timber]);
  for (let i = 1; i < 256; i++) {
    const mt = mossTone.get(i);
    if (mt !== undefined) {
      ROCK_LUT_M[i] = MAT_MOSS;
      ROCK_LUT_T[i] = mt;
      continue;
    }
    const r = rgba[i * 4]! / 255, g = rgba[i * 4 + 1]! / 255, b = rgba[i * 4 + 2]! / 255;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    ROCK_LUT_T[i] = clamp(1 - (lum - 0.1) / 0.84, 0.02, 0.98);
    ROCK_LUT_M[i] = warmSet.has(i) && lum > 0.48 ? MAT_WARM : MAT_ROCK;
  }
})();

let rockTexBuf: Uint8Array | null = null;
function rockTexAt(tx: number, ty: number): number {
  const buf = rockTexBuf ?? (rockTexBuf = rockTexData());
  const x = ((tx % ROCK_TEX_W) + ROCK_TEX_W) % ROCK_TEX_W;
  const y = ((ty % ROCK_TEX_H) + ROCK_TEX_H) % ROCK_TEX_H;
  return buf[y * ROCK_TEX_W + x]!;
}

/** Samples rock-tex.ts per irregular geological slab with randomized offset, mirror, and scale (zero tiling repeat). */
function sampleSlabGrain(lx: number, sy: number, row: number, sid: number, seed: number, d: number): { t: number; mat: number } {
  const u0 = hash(row, sid, seed + 330) * ROCK_TEX_W;
  const v0 = hash(row, sid, seed + 331) * ROCK_TEX_H;
  const fx = hash(row, sid, seed + 332) < 0.5 ? 1 : -1;
  const fy = hash(row, sid, seed + 333) < 0.5 ? 1 : -1;
  const sc = 0.85 + 0.35 * hash(row, sid, seed + 334);
  const wx = u0 + fx * lx * sc + (vnoise1(sy / 72 + row * 1.9, seed + 335) - 0.5) * 14;
  const wy = v0 + fy * sy * sc + (vnoise1(lx / 84 + sid * 2.3, seed + 336) - 0.5) * 10;
  const ix = Math.floor(wx), iy = Math.floor(wy);
  const idx = rockTexAt(ix, iy);
  const t0 = ROCK_LUT_T[idx]!, m0 = ROCK_LUT_M[idx]!;
  if (d >= 0.35) return { t: t0, mat: m0 };
  const i1 = rockTexAt(ix + 1, iy), i2 = rockTexAt(ix, iy + 1);
  const t = t0 * 0.5 + ROCK_LUT_T[i1]! * 0.25 + ROCK_LUT_T[i2]! * 0.25;
  const mat = m0 === MAT_WARM && t < 0.42 ? MAT_WARM : MAT_ROCK;
  return { t, mat };
}

/**
 * Column-hoisted & scanline-cached state for bit-identical fast face() evaluation over a tile rect.
 * Hoists lx-only noise (foldY, macroZ X-fbm, per-column bedLine cache) and horizontal scanline
 * slab constants (row/col/sid hashes) across consecutive pixels with ZERO per-pixel allocations.
 */
export interface FaceCache {
  n: number;
  bedH: number;
  slabW: number;
  veg: number;
  shade: number;
  haze: number;
  topShade: number;
  giant: number;
  seed: number;
  foldY: Float64Array;
  macroX: Float64Array;
  // Per-column bedLine cache: (lastRow -> yt, yb)
  colRow: Int32Array;
  colYt: Float64Array;
  colYb: Float64Array;
  // Scanline 2D-noise cell caches (broad oct0/oct1, stain, grit: xi stays constant for 14..340px!)
  b0Yi: number; b0Fy: number; b0Xi: number; b0Va: number; b0Vb: number;
  b1Yi: number; b1Fy: number; b1Xi: number; b1Va: number; b1Vb: number;
  stYi: number; stFy: number; stXi: number; stVa: number; stVb: number;
  grYi: number; grFy: number; grXi: number; grVa: number; grVb: number;
  // Scanline 1D-noise cell caches (macroY, slab wx/wy jitter: xi stays constant for 60..170px!)
  mXi: number; mA: number; mB: number;
  wxXi: number; wxA: number; wxB: number;
  wyXi: number; wyA: number; wyB: number;
  // Scanline cached Math.exp(-ly / 380) so depthDark avoids per-pixel Math.exp()!
  expNegLy380: number;
  tex: Uint8Array;
  // Scanline row/slab cache (invalidated when ly, row, col, or sid changes)
  sLy: number;
  sRow: number;
  sRw: number;
  sRPhase: number;
  sCol: number;
  sXl: number;
  sXr: number;
  sHasLeftCrack: boolean;
  sSid: number;
  // Slab-constant hashes for (sSidRow, sSidVal)
  sSlabRow: number;
  sSlabSid: number;
  sZHash: number;
  sShelfStep: number;
  sOv: number;
  sLip: number;
  sU0: number;
  sV0: number;
  sFx: number;
  sFy: number;
  sSc: number;
}

// Local zero-overhead copy of raster.ts's exact 32-bit integer hash so V8 TurboFan inlines
// every hash site inside faceCached() without cross-module call overhead (100% bit-identical).
function fhash(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function fhash1(x: number, seed: number): number {
  return fhash(x, 0x5bd1e995, seed);
}
function fvnoise1(x: number, seed: number): number {
  const xi = Math.floor(x), f = x - xi, sf = f * f * (3 - 2 * f);
  const a = fhash1(xi, seed), b = fhash1(xi + 1, seed);
  return a + (b - a) * sf;
}

const FACE_OUT: FaceOut = { t: 0, mat: "rock" };

// Reusable per-column typed-array pool (zero heap allocations per tile in workers!)
let poolN = 0;
let poolFoldY = new Float64Array(0);
let poolMacroX = new Float64Array(0);
let poolColRow = new Int32Array(0);
let poolColYt = new Float64Array(0);
let poolColYb = new Float64Array(0);

/** Precomputes lx-only face() fields for `n` columns (lx = lx0 + i * step) for bit-identical fast painting. */
export function prepFace(lx0: number, step: number, n: number, o: FaceOpts, seed: number): FaceCache {
  if (n > poolN) {
    poolN = Math.max(n, 264);
    poolFoldY = new Float64Array(poolN);
    poolMacroX = new Float64Array(poolN);
    poolColRow = new Int32Array(poolN);
    poolColYt = new Float64Array(poolN);
    poolColYb = new Float64Array(poolN);
  }
  const foldY = poolFoldY;
  const macroX = poolMacroX;
  const colRow = poolColRow;
  colRow.fill(-0x7fffffff, 0, n);
  const colYt = poolColYt;
  const colYb = poolColYb;
  const giant = o.giant ?? 0;
  for (let i = 0; i < n; i++) {
    const lx = lx0 + i * step;
    foldY[i] = (fbm1(lx / 520, seed + 301, 2) - 0.5) * 78 + (fvnoise1(lx / 155, seed + 302) - 0.5) * 22;
    if (!giant) macroX[i] = fbm1(lx / 560 + 3.1, seed + 90, 3) * 0.75;
  }
  return {
    n,
    bedH: Math.max(48, (o.bed ?? 76) * 0.96),
    slabW: Math.max(104, (o.col ?? 22) * 6.8),
    veg: o.veg ?? 0.6,
    shade: o.shade ?? 0,
    haze: o.haze ?? 0,
    topShade: o.topShade ?? 0,
    giant,
    seed,
    foldY,
    macroX,
    colRow,
    colYt,
    colYb,
    b0Yi: -0x7fffffff, b0Fy: 0, b0Xi: -0x7fffffff, b0Va: 0, b0Vb: 0,
    b1Yi: -0x7fffffff, b1Fy: 0, b1Xi: -0x7fffffff, b1Va: 0, b1Vb: 0,
    stYi: -0x7fffffff, stFy: 0, stXi: -0x7fffffff, stVa: 0, stVb: 0,
    grYi: -0x7fffffff, grFy: 0, grXi: -0x7fffffff, grVa: 0, grVb: 0,
    mXi: -0x7fffffff, mA: 0, mB: 0,
    wxXi: -0x7fffffff, wxA: 0, wxB: 0,
    wyXi: -0x7fffffff, wyA: 0, wyB: 0,
    expNegLy380: 1,
    tex: rockTexBuf ?? (rockTexBuf = rockTexData()),
    sLy: NaN,
    sRow: -0x7fffffff,
    sRw: 0,
    sRPhase: 0,
    sCol: -0x7fffffff,
    sXl: 0,
    sXr: 0,
    sHasLeftCrack: false,
    sSid: 0,
    sSlabRow: -0x7fffffff,
    sSlabSid: -0x7fffffff,
    sZHash: 0,
    sShelfStep: 0,
    sOv: 0,
    sLip: 0,
    sU0: 0,
    sV0: 0,
    sFx: 1,
    sFy: 1,
    sSc: 1,
  };
}

/** Bit-identical fast face() using column-hoisted & scanline-cached state (returns shared FACE_OUT). */
export function faceCached(fc: FaceCache, ix: number, lx: number, ly: number, depth: number, o: FaceOpts, d: number, expTop380 = 0): FaceOut {
  const seed = fc.seed;
  const bedH = fc.bedH;
  const sy = ly + fc.foldY[ix]!;
  let row: number, yt: number, yb: number;
  if (fc.colRow[ix] !== -0x7fffffff && sy >= fc.colYt[ix]! && sy < fc.colYb[ix]!) {
    row = fc.colRow[ix]!;
    yt = fc.colYt[ix]!;
    yb = fc.colYb[ix]!;
  } else {
    row = Math.floor(sy / bedH);
    yt = (row + (fhash1(row, seed + 310) - 0.5) * 0.48) * bedH + (fvnoise1(lx / 46 + row * 3.7, seed + 311) - 0.5) * 11;
    yb = (row + 1 + (fhash1(row + 1, seed + 310) - 0.5) * 0.48) * bedH + (fvnoise1(lx / 46 + (row + 1) * 3.7, seed + 311) - 0.5) * 11;
    if (sy < yt) {
      yb = yt; row--;
      yt = (row + (fhash1(row, seed + 310) - 0.5) * 0.48) * bedH + (fvnoise1(lx / 46 + row * 3.7, seed + 311) - 0.5) * 11;
    } else if (sy >= yb) {
      yt = yb; row++;
      yb = (row + 1 + (fhash1(row + 1, seed + 310) - 0.5) * 0.48) * bedH + (fvnoise1(lx / 46 + (row + 1) * 3.7, seed + 311) - 0.5) * 11;
    }
    fc.colRow[ix] = row;
    fc.colYt[ix] = yt;
    fc.colYb[ix] = yb;
  }
  const dyTop = sy - yt;
  const dyBot = yb - sy;

  if (row !== fc.sRow || ly !== fc.sLy) {
    if (row !== fc.sRow) {
      fc.sRow = row;
      fc.sRw = fc.slabW * (0.72 + 0.68 * fhash1(row, seed + 314));
      fc.sRPhase = fhash1(row, seed + 315) * fc.sRw * 4.7;
    }
    if (ly !== fc.sLy) {
      fc.sLy = ly;
      fc.expNegLy380 = Math.exp(-ly / 380);
      // Refresh scanline y-coordinates for broad (2-oct fbm), stain, and grit (constant across entire row!)
      const by0 = ly / 230, by0i = Math.floor(by0), bf0 = by0 - by0i;
      fc.b0Yi = by0i; fc.b0Fy = bf0 * bf0 * (3 - 2 * bf0); fc.b0Xi = -0x7fffffff;
      const by1 = by0 * 2.03, by1i = Math.floor(by1), bf1 = by1 - by1i;
      fc.b1Yi = by1i; fc.b1Fy = bf1 * bf1 * (3 - 2 * bf1); fc.b1Xi = -0x7fffffff;
      const sty = ly / 190, styi = Math.floor(sty), stf = sty - styi;
      fc.stYi = styi; fc.stFy = stf * stf * (3 - 2 * stf); fc.stXi = -0x7fffffff;
      const gry = ly / 10, gryi = Math.floor(gry), grf = gry - gryi;
      fc.grYi = gryi; fc.grFy = grf * grf * (3 - 2 * grf); fc.grXi = -0x7fffffff;
    }
    fc.sCol = -0x7fffffff;
  }
  const rw = fc.sRw;
  const sx = lx + fc.sRPhase;
  let xl: number, xr: number, hasLeftCrack: boolean, sid: number;
  if (fc.sCol !== -0x7fffffff && sx >= fc.sXl && sx < fc.sXr) {
    xl = fc.sXl; xr = fc.sXr; hasLeftCrack = fc.sHasLeftCrack; sid = fc.sSid;
  } else {
    let col = Math.floor(sx / rw);
    const ly32 = ly / 32 + row * 5.3;
    // Round 84 (W-HUNT-84-07): Wider irregular slab spacing + sparser natural fractures kills ~260px periodic joint rhythm at 158 H!
    xl = (col + (fhash(row, col, seed + 316) - 0.5) * 0.68) * rw + (fvnoise1(ly32 + col * 2.9, seed + 317) - 0.5) * 20;
    xr = (col + 1 + (fhash(row, col + 1, seed + 316) - 0.5) * 0.68) * rw + (fvnoise1(ly32 + (col + 1) * 2.9, seed + 317) - 0.5) * 20;
    if (sx < xl) {
      xr = xl; col--;
      xl = (col + (fhash(row, col, seed + 316) - 0.5) * 0.68) * rw + (fvnoise1(ly32 + col * 2.9, seed + 317) - 0.5) * 20;
    } else if (sx >= xr) {
      xl = xr; col++;
      xr = (col + 1 + (fhash(row, col + 1, seed + 316) - 0.5) * 0.68) * rw + (fvnoise1(ly32 + (col + 1) * 2.9, seed + 317) - 0.5) * 20;
    }
    hasLeftCrack = fhash(row, col, seed + 318) > 0.54;
    sid = col;
    if (!hasLeftCrack) {
      sid--;
      if (fhash(row, sid, seed + 318) <= 0.54) sid--;
    }
    fc.sCol = col; fc.sXl = xl; fc.sXr = xr; fc.sHasLeftCrack = hasLeftCrack; fc.sSid = sid;
  }

  if (row !== fc.sSlabRow || sid !== fc.sSlabSid) {
    fc.sSlabRow = row;
    fc.sSlabSid = sid;
    fc.sZHash = (fhash(row, sid, seed + 321) - 0.5) * 0.34;
    fc.sShelfStep = fhash(row, sid, seed + 322) - 0.46;
    fc.sOv = 7.5 + 5.5 * fhash(row, sid, seed + 323);
    fc.sLip = 8 + 5 * fhash(row, sid, seed + 324);
    fc.sU0 = fhash(row, sid, seed + 330) * ROCK_TEX_W;
    fc.sV0 = fhash(row, sid, seed + 331) * ROCK_TEX_H;
    fc.sFx = fhash(row, sid, seed + 332) < 0.5 ? 1 : -1;
    fc.sFy = fhash(row, sid, seed + 333) < 0.5 ? 1 : -1;
    fc.sSc = 0.85 + 0.35 * fhash(row, sid, seed + 334);
  }

  let mz: number;
  if (fc.giant) {
    mz = macroZ(lx, ly, o, seed);
  } else {
    const mx = lx / 170 + ly / 400, mxi = Math.floor(mx), mf = mx - mxi, msf = mf * mf * (3 - 2 * mf);
    if (mxi !== fc.mXi) {
      fc.mXi = mxi;
      fc.mA = fhash1(mxi, seed + 96);
      fc.mB = fhash1(mxi + 1, seed + 96);
    }
    mz = fc.macroX[ix]! + (fc.mA + (fc.mB - fc.mA) * msf) * 0.25;
  }
  // Exact 2-octave fbm(lx / 340, ly / 230, seed + 320, 2) using scanline-cached vertical edge pairs
  const bx0 = lx / 340, bx0i = Math.floor(bx0), bfx0 = bx0 - bx0i, sfx0 = bfx0 * bfx0 * (3 - 2 * bfx0);
  if (bx0i !== fc.b0Xi) {
    fc.b0Xi = bx0i;
    const s0 = seed + 320, yi = fc.b0Yi, fy = fc.b0Fy;
    const a = fhash(bx0i, yi, s0), c = fhash(bx0i, yi + 1, s0);
    const b = fhash(bx0i + 1, yi, s0), dd = fhash(bx0i + 1, yi + 1, s0);
    fc.b0Va = a + (c - a) * fy;
    fc.b0Vb = b + (dd - b) * fy;
  }
  const v0Broad = fc.b0Va + (fc.b0Vb - fc.b0Va) * sfx0;
  const bx1 = bx0 * 2.03, bx1i = Math.floor(bx1), bfx1 = bx1 - bx1i, sfx1 = bfx1 * bfx1 * (3 - 2 * bfx1);
  if (bx1i !== fc.b1Xi) {
    fc.b1Xi = bx1i;
    const s1 = seed + 421, yi = fc.b1Yi, fy = fc.b1Fy;
    const a = fhash(bx1i, yi, s1), c = fhash(bx1i, yi + 1, s1);
    const b = fhash(bx1i + 1, yi, s1), dd = fhash(bx1i + 1, yi + 1, s1);
    fc.b1Va = a + (c - a) * fy;
    fc.b1Vb = b + (dd - b) * fy;
  }
  const v1Broad = fc.b1Va + (fc.b1Vb - fc.b1Va) * sfx1;
  const broad = (v0Broad * 0.5 + v1Broad * 0.25) / 0.75;
  const zSlab = clamp(0.5 + (mz - 0.5) * 0.92 + (broad - 0.5) * 0.44 + fc.sZHash, 0, 1);

  const wxx = sy / 72 + row * 1.9, wxxi = Math.floor(wxx), wxf = wxx - wxxi, wxsf = wxf * wxf * (3 - 2 * wxf);
  if (wxxi !== fc.wxXi) {
    fc.wxXi = wxxi;
    fc.wxA = fhash1(wxxi, seed + 335);
    fc.wxB = fhash1(wxxi + 1, seed + 335);
  }
  const wyx = lx / 84 + sid * 2.3, wyxi = Math.floor(wyx), wyf = wyx - wyxi, wysf = wyf * wyf * (3 - 2 * wyf);
  if (wyxi !== fc.wyXi) {
    fc.wyXi = wyxi;
    fc.wyA = fhash1(wyxi, seed + 336);
    fc.wyB = fhash1(wyxi + 1, seed + 336);
  }
  const wx = fc.sU0 + fc.sFx * lx * fc.sSc + (fc.wxA + (fc.wxB - fc.wxA) * wxsf - 0.5) * 14;
  const wy = fc.sV0 + fc.sFy * sy * fc.sSc + (fc.wyA + (fc.wyB - fc.wyA) * wysf - 0.5) * 10;
  const ixT = Math.floor(wx), iyT = Math.floor(wy);
  const buf = fc.tex;
  const tx0 = ixT & 255; // ROCK_TEX_W === 256
  const ty0 = ((iyT % ROCK_TEX_H) + ROCK_TEX_H) % ROCK_TEX_H;
  const idx0 = buf[(ty0 << 8) | tx0]!;
  let texT = ROCK_LUT_T[idx0]!;
  let texM = ROCK_LUT_M[idx0]!;
  if (d < 0.35) {
    const tx1 = (tx0 + 1) & 255;
    const ty1 = ty0 + 1 < ROCK_TEX_H ? ty0 + 1 : 0;
    texT = texT * 0.5 + ROCK_LUT_T[buf[(ty0 << 8) | tx1]!]! * 0.25 + ROCK_LUT_T[buf[(ty1 << 8) | tx0]!]! * 0.25;
    texM = texM === MAT_WARM && texT < 0.42 ? MAT_WARM : MAT_ROCK;
  }

  const depthDark = 0.14 * (1 - (expTop380 > 0 ? fc.expNegLy380 * expTop380 : Math.exp(-depth / 380)));
  const topLipShadow = fc.topShade > 0 ? fc.topShade * 0.38 * Math.exp(-depth / 210) : 0;

  let t = 0.75 - 0.58 * zSlab + (texT - 0.50) * 0.60 + depthDark + fc.shade * 0.30 + topLipShadow;
  let mat: FaceMat = texM === MAT_WARM && zSlab > 0.54 && t < 0.38 ? "warm" : "rock";

  const px = 1 / Math.max(d, 0.25);
  if (dyTop < Math.max(1.8, px * 1.1)) {
    t += 0.31;
    mat = "rock";
  } else if (fc.sShelfStep <= 0.08) {
    if (dyTop < fc.sOv) t += 0.27 * (1 - dyTop / fc.sOv);
  } else {
    if (dyTop < fc.sLip) {
      t -= 0.24 * (1 - dyTop / fc.sLip);
      if (fc.veg > 0.08) {
        const patch = fvnoise1(lx / 54 + row * 3.3, seed + 341);
        const clump = fvnoise1(lx / 18 + row * 11.7, seed + 342);
        const score = patch * 0.56 + clump * 0.44;
        const thr = 0.72 - fc.veg * 0.28;
        if (score > thr) {
          const pocket = clamp((score - thr) / 0.16, 0, 1);
          const topJit = 1.4 + (fvnoise1(lx / 6.5 + row * 4.1, seed + 343) - 0.35) * 3.4;
          const mossReach = topJit + (2.5 + 6.5 * fc.veg) * (0.45 + 0.75 * fvnoise1(lx / 22 + row * 7.1, seed + 340)) * pocket;
          if (dyTop >= topJit && dyTop < mossReach) {
            const rel = (dyTop - topJit) / Math.max(1, mossReach - topJit);
            const edgeShadow = dyTop > mossReach - 1.6 ? 0.16 : 0;
            const mt = clamp(0.46 + rel * 0.34 + edgeShadow + (0.5 - mz) * 0.18 + fc.shade * 0.26 + topLipShadow * 0.6, 0.30, 0.96);
            if (fc.haze > 0.05) {
              FACE_OUT.t = clamp(mt * (1 - fc.haze * 0.35) + 0.44 * fc.haze, fc.haze > 0.2 ? 0.64 : 0.32, 0.92);
              FACE_OUT.mat = fc.haze > 0.38 && patch < 0.62 ? "rock" : "moss";
            } else {
              FACE_OUT.t = mt;
              FACE_OUT.mat = "moss";
            }
            return FACE_OUT;
          }
        }
      }
    }
  }

  if (hasLeftCrack) {
    const dxL = sx - xl;
    if (dxL < Math.max(1.7, px * 0.95)) t += 0.29;
    else if (dxL < 6.5) t -= 0.15 * (1 - dxL / 6.5);
  }
  if (dyBot < 4.5) t += 0.13 * (1 - dyBot / 4.5);

  const stx = lx / 16, stxi = Math.floor(stx), stfx = stx - stxi, stsf = stfx * stfx * (3 - 2 * stfx);
  if (stxi !== fc.stXi) {
    fc.stXi = stxi;
    const ss = seed + 345, yi = fc.stYi, fy = fc.stFy;
    const a = fhash(stxi, yi, ss), c = fhash(stxi, yi + 1, ss);
    const b = fhash(stxi + 1, yi, ss), dd = fhash(stxi + 1, yi + 1, ss);
    fc.stVa = a + (c - a) * fy;
    fc.stVb = b + (dd - b) * fy;
  }
  const stain = fc.stVa + (fc.stVb - fc.stVa) * stsf;
  if (stain > 0.72) t += (stain - 0.72) * 0.38;

  const grx = lx / 14, grxi = Math.floor(grx), grfx = grx - grxi, grsf = grfx * grfx * (3 - 2 * grfx);
  if (grxi !== fc.grXi) {
    fc.grXi = grxi;
    const gs = seed + 347, yi = fc.grYi, fy = fc.grFy;
    const a = fhash(grxi, yi, gs), c = fhash(grxi, yi + 1, gs);
    const b = fhash(grxi + 1, yi, gs), dd = fhash(grxi + 1, yi + 1, gs);
    fc.grVa = a + (c - a) * fy;
    fc.grVb = b + (dd - b) * fy;
  }
  t += (fc.grVa + (fc.grVb - fc.grVa) * grsf - 0.5) * 0.07;

  if (fc.haze > 0) {
    t = t * (1 - fc.haze * 0.56) + 0.24 * fc.haze;
    if (fc.haze > 0.3) mat = "rock";
  }

  FACE_OUT.t = clamp(t, 0.04, 0.96);
  FACE_OUT.mat = mat;
  return FACE_OUT;
}

export interface FaceOpts {
  /** Base width of a joint cell, px (columns are runs of 1 to 4 cells). */
  col?: number;
  /** Base height of a block, px. */
  bed?: number;
  /** Giant masses this wide (on average), px; 0 or unset for none. */
  giant?: number;
  /** Moss on ledges, 0..1. */
  veg?: number;
  /** Extra shade over the whole face, 0..1. */
  shade?: number;
  /** Atmospheric gorge haze (0..1): softens contrast on recessed background cliffs so foreground bridges pop. */
  haze?: number;
  /** Extra overhang shadow just below the cliff top (0..1, decays over ~320 px), for palace/terrace lips. */
  topShade?: number;
}

export type FaceMat = "rock" | "moss" | "warm";

export interface FaceOut {
  /** Tone, 0 lit .. 1 dark. */
  t: number;
  mat: FaceMat;
}

/**
 * Detail by level, nested: a mark shows at a level only if its importance clears the level's
 * threshold, so a far level's structure is a coarser subset of the near one's (the pull-back never
 * pops; the small breaks just drop away). The blocks themselves are the same at every level.
 */
export const thrOf = (d: number): number => (d >= 0.5 ? 0 : d >= 0.25 ? 0.5 : 0.78);

/** A block of the face: its column (joint index and x span at this depth), its break span and how far forward it stands. */
export interface Chunk {
  /** Column (its left joint's index) and break index. */
  L: number;
  k: number;
  xl: number;
  xr: number;
  yt: number;
  yb: number;
  /** 0 recessed .. 1 standing forward. */
  z: number;
  /** The column's nominal width (its joints' places, without their wander). */
  w: number;
  /** Its nominal middle (its tilt and how far forward it stands never swim row by row). */
  xc: number;
}

const cellW = (o: FaceOpts): number => (o.col ?? 22) * 3;

/** The joint i's place (no wander). */
const jointBase = (i: number, cw: number, seed: number): number => (i + 0.5 + (hash1(i, seed + 146) - 0.5) * 0.56) * cw;
/** The joint i's x at depth ly: its place and a hand-wobbly wander (never crossing its neighbours). */
function jointX(i: number, ly: number, cw: number, seed: number): number {
  return jointBase(i, cw, seed) + (vnoise1(ly / 52 + i * 3.1, seed + 159) - 0.5) * cw * 0.16 + (vnoise1(ly / 9 + i * 1.7, seed + 160) - 0.5) * 1.6;
}
/** Does joint i exist (some are missing, so columns are 1 to 4 cells wide)? */
const hasJoint = (i: number, seed: number): boolean => hash1(i, seed + 149) > 0.36;

/** The existing joints round lx at depth ly: [index, x] in order. */
function jointsNear(lx: number, ly: number, cw: number, seed: number): [number, number][] {
  const i0 = Math.floor(lx / cw);
  const out: [number, number][] = [];
  for (let i = i0 - 7; i <= i0 + 8; i++) if (hasJoint(i, seed)) out.push([i, jointX(i, ly, cw, seed)]);
  return out;
}

/** How far forward the blocks stand here, slowly over the face (a few big masses of light and shade). */
function macroZ(x: number, y: number, o: FaceOpts, seed: number): number {
  let m = fbm1(x / 560 + 3.1, seed + 90, 3) * 0.75 + vnoise1(x / 170 + y / 400, seed + 96) * 0.25;
  if (o.giant) {
    // a giant buttress stands forward as a whole (critic r7 #8: the gully darkened at its left edge read as a
    // translucent arch-shaped shadow cast by nothing across the Western Pass cliff, so there is none: the step in
    // tone between buttresses carries the structure)
    const g = o.giant, cw = g * 0.45;
    const gx = x + (fbm1(y / 520, seed + 91, 3) - 0.5) * g * 0.5;
    const i0 = Math.floor(gx / cw);
    let xl = -Infinity, L = 0;
    for (let i = i0 - 7; i <= i0; i++) {
      if (hash1(i, seed + 93) <= 0.5) continue;
      const e = (i + 0.5 + (hash1(i, seed + 92) - 0.5) * 0.8) * cw;
      if (e <= gx && e > xl) { xl = e; L = i; }
    }
    if (isFinite(xl)) {
      m = m * 0.6 + 0.4 * (0.35 + 0.5 * hash1(L, seed + 95));
    }
  }
  return m;
}

/** The chunk of column [L, xl, xr] (nominal width w) holding depth ly (its own breaks: irregular, tilted, wobbly, some missing). */
function chunkIn(L: number, w: number, xl: number, xr: number, lx: number, ly: number, o: FaceOpts, seed: number, xcIn?: number): Chunk {
  const bed = o.bed ?? 78;
  // a block is roughly as tall as its column is wide, within the bedding's own range
  // (round 4, the critic: "an even grid of rectangles") block heights vary far more, column to column
  const bc = clamp(w * (0.32 + 1.05 * hash1(L, seed + 170)), bed * 0.42, bed * 2.1);
  const y0 = hash1(L, seed + 171) * bc;
  // (the block's nominal middle, so its tilt and how far forward it stands never swim row by row)
  const xc = xcIn ?? jointBase(L, cellW(o), seed) + w / 2;
  const tilt = (hash1(L, seed + 172) - 0.5) * 0.12;
  const brk = (k: number): number => y0 + (k + (hash(L, k, seed + 173) - 0.5) * 0.55) * bc + tilt * (lx - xc) + (vnoise1(lx / 14 + k * 2.9, seed + 174) - 0.5) * 2.6 + (vnoise1(lx / 4 + k * 1.3, seed + 175) - 0.5) * 0.9;
  const has = (k: number): boolean => hash(L, k, seed + 176) > 0.18;
  let k = Math.floor((ly - y0) / bc);
  while (brk(k) > ly) k--;
  while (brk(k + 1) <= ly) k++;
  let a = k;
  while (!has(a) && a > k - 6) a--;
  let b = k + 1;
  while (!has(b) && b < k + 7) b++;
  const yt = brk(a), yb = brk(b);
  // (round 4: the face first grouped into a few big masses of light and shade, then block by
  // block; a strong per-block term read as a checkerboard of light and dark tiles)
  const z = clamp(0.5 + (macroZ(xc, (yt + yb) / 2, o, seed) - 0.5) * 1.9 + (hash(L, a, seed + 177) - 0.5) * 0.6, 0, 1);
  return { L, k: a, xl, xr, yt, yb, z, w, xc };
}

/** The chunk at a level-1 point, and its neighbours to the left and right at the same depth. */
export function chunkAt(lx: number, ly: number, o: FaceOpts, seed: number): { c: Chunk; left: Chunk; right: Chunk } {
  const cw = cellW(o);
  const J = jointsNear(lx, ly, cw, seed).sort((a, q) => a[1] - q[1]);
  let j = -1;
  for (let n = 0; n < J.length; n++) if (J[n]![1] <= lx) j = n;
  const at = (n: number, x: number): Chunk => {
    if (n < 0) return chunkIn(J[0]![0] - 1, cw * 2, J[0]![1] - cw * 2, J[0]![1], x, ly, o, seed);
    if (n >= J.length - 1) { const [i, xj] = J[J.length - 1]!; return chunkIn(i, cw * 2, xj, xj + cw * 2, x, ly, o, seed); }
    return chunkIn(J[n]![0], Math.max(4, jointBase(J[n + 1]![0], cw, seed) - jointBase(J[n]![0], cw, seed)), J[n]![1], J[n + 1]![1], x, ly, o, seed);
  };
  const c = at(j, lx);
  return { c, left: at(j - 1, c.xl - 0.5), right: at(j + 1, c.xr + 0.5) };
}

/**
 * What the face shows at a level-1 point; depth is px below the mass's top line.
 * Sculpted from non-repeating irregular horizontal karst strata slabs (wide, gently folded beds
 * with staggered short fissures, never vertical barcode stripes) modulated by per-slab randomized
 * rock-tex micro-grain (random UV offset, flipX/Y, scale -> zero periodic tiling), macro mountain
 * buttress/gully relief, overhang shadows, ledge-hugging moss, and optional atmospheric gorge haze.
 */
export function face(lx: number, ly: number, depth: number, o: FaceOpts, seed: number, d: number): FaceOut {
  const veg = o.veg ?? 0.6;
  const shade = o.shade ?? 0;
  const haze = o.haze ?? 0;
  const topShade = o.topShade ?? 0;

  // 1. Irregular folded horizontal strata rows (zero uniform grid)
  const bedH = Math.max(48, (o.bed ?? 76) * 0.96);
  const slabW = Math.max(104, (o.col ?? 22) * 6.8);
  const foldY = (fbm1(lx / 520, seed + 301, 2) - 0.5) * 78 + (vnoise1(lx / 155, seed + 302) - 0.5) * 22;
  const sy = ly + foldY;
  const bedLine = (r: number): number =>
    (r + (hash1(r, seed + 310) - 0.5) * 0.48) * bedH +
    (vnoise1(lx / 46 + r * 3.7, seed + 311) - 0.5) * 11;
  let row = Math.floor(sy / bedH);
  let yt = bedLine(row), yb = bedLine(row + 1);
  if (sy < yt) { yb = yt; row--; yt = bedLine(row); }
  else if (sy >= yb) { yt = yb; row++; yb = bedLine(row + 1); }
  const dyTop = sy - yt;
  const dyBot = yb - sy;

  // 2. Staggered horizontal rock slabs inside this stratum (some cracks merged into broad ledges)
  const rw = slabW * (0.72 + 0.68 * hash1(row, seed + 314));
  const rPhase = hash1(row, seed + 315) * rw * 4.7;
  const sx = lx + rPhase;
  const crackAt = (c: number): number =>
    (c + (hash(row, c, seed + 316) - 0.5) * 0.68) * rw +
    (vnoise1(ly / 32 + c * 2.9 + row * 5.3, seed + 317) - 0.5) * 20;
  let col = Math.floor(sx / rw);
  let xl = crackAt(col), xr = crackAt(col + 1);
  if (sx < xl) { xr = xl; col--; xl = crackAt(col); }
  else if (sx >= xr) { xl = xr; col++; xr = crackAt(col + 1); }
  const hasLeftCrack = hash(row, col, seed + 318) > 0.54;
  let sid = col;
  if (!hasLeftCrack) {
    sid--;
    if (hash(row, sid, seed + 318) <= 0.54) sid--;
  }

  // 3. Macro mountain buttresses + per-slab relief + per-slab randomized micro-grain (zero tiling!)
  const mz = macroZ(lx, ly, o, seed);
  const broad = fbm(lx / 340, ly / 230, seed + 320, 2);
  const zSlab = clamp(0.5 + (mz - 0.5) * 0.92 + (broad - 0.5) * 0.44 + (hash(row, sid, seed + 321) - 0.5) * 0.34, 0, 1);
  const tex = sampleSlabGrain(lx, sy, row, sid, seed, d);
  const depthDark = 0.14 * (1 - Math.exp(-depth / 380));
  const topLipShadow = topShade > 0 ? topShade * 0.38 * Math.exp(-depth / 210) : 0;

  let t = 0.75 - 0.58 * zSlab + (tex.t - 0.50) * 0.60 + depthDark + shade * 0.30 + topLipShadow;
  let mat: FaceMat = tex.mat === MAT_WARM && zSlab > 0.54 && t < 0.38 ? "warm" : "rock";

  // 4. Crisp bedding seams, overhang shadows, outward sunlit shelves & natural ledge-hugging moss
  const px = 1 / Math.max(d, 0.25);
  const shelfStep = hash(row, sid, seed + 322) - 0.46;
  if (dyTop < Math.max(1.8, px * 1.1)) {
    // recessed horizontal bedding crevice
    t += 0.31;
    mat = "rock";
  } else if (shelfStep <= 0.08) {
    // protruding bed above casts an overhang shadow on this slab's upper band
    const ov = 7.5 + 5.5 * hash(row, sid, seed + 323);
    if (dyTop < ov) t += 0.27 * (1 - dyTop / ov);
  } else {
    // this slab steps outward: catches upper-left key light and grows natural shelf moss
    const lip = 8 + 5 * hash(row, sid, seed + 324);
    if (dyTop < lip) {
      t -= 0.24 * (1 - dyTop / lip);
      if (veg > 0.08) {
        const patch = vnoise1(lx / 54 + row * 3.3, seed + 341);
        const clump = vnoise1(lx / 18 + row * 11.7, seed + 342);
        const score = patch * 0.56 + clump * 0.44;
        const thr = 0.72 - veg * 0.28;
        if (score > thr) {
          const pocket = clamp((score - thr) / 0.16, 0, 1);
          const topJit = 1.4 + (vnoise1(lx / 6.5 + row * 4.1, seed + 343) - 0.35) * 3.4;
          const mossReach = topJit + (2.5 + 6.5 * veg) * (0.45 + 0.75 * vnoise1(lx / 22 + row * 7.1, seed + 340)) * pocket;
          if (dyTop >= topJit && dyTop < mossReach) {
            const rel = (dyTop - topJit) / Math.max(1, mossReach - topJit);
            const edgeShadow = dyTop > mossReach - 1.6 ? 0.16 : 0;
            const mt = clamp(0.46 + rel * 0.34 + edgeShadow + (0.5 - mz) * 0.18 + shade * 0.26 + topLipShadow * 0.6, 0.30, 0.96);
            if (haze > 0.05) {
              return { t: clamp(mt * (1 - haze * 0.35) + 0.44 * haze, haze > 0.2 ? 0.64 : 0.32, 0.92), mat: haze > 0.38 && patch < 0.62 ? "rock" : "moss" };
            }
            return { t: mt, mat: "moss" };
          }
        }
      }
    }
  }

  // 5. Staggered short vertical rock fissures (terminating cleanly at bedding seams)
  if (hasLeftCrack) {
    const dxL = sx - xl;
    if (dxL < Math.max(1.7, px * 0.95)) t += 0.29;
    else if (dxL < 6.5) t -= 0.15 * (1 - dxL / 6.5);
  }
  if (dyBot < 4.5) t += 0.13 * (1 - dyBot / 4.5);

  // 6. Sparse organic vertical water-seepage darkening
  const stain = vnoise(lx / 16, ly / 190, seed + 345);
  if (stain > 0.72) t += (stain - 0.72) * 0.38;

  // 7. Subtle micro-grit so wide flats never look synthetic
  t += (vnoise(lx / 14, ly / 10, seed + 347) - 0.5) * 0.07;

  // 8. Atmospheric gorge haze (compresses far cliffs smoothly into cool mist so foreground arches pop)
  if (haze > 0) {
    t = t * (1 - haze * 0.56) + 0.24 * haze;
    if (haze > 0.3) mat = "rock";
  }

  return { t: clamp(t, 0.04, 0.96), mat };
}

/**
 * (round 7) One block of the face rendered at a level-1 point, given how far forward its neighbours
 * stand (left, right, the block over it, the block under it). face() finds the block and its
 * neighbours on the face; the road's big crags (kerb.ts) are blocks of their own, rising from the
 * face past the walk line, rendered by this same model so they carry the face's own texture, strata,
 * colour and light.
 */
export function shadeBlock(C: Chunk, zL: number, zR: number, zA: number, zB: number, lx: number, ly: number, depth: number, o: FaceOpts, seed: number, d: number): FaceOut {
  const px = 1 / Math.max(d, 0.125);
  const thr = thrOf(d);
  const Lc = { z: zL }, Rc = { z: zR }, above = { z: zA }, below = { z: zB };
  const w = Math.max(1, C.xr - C.xl), S = Math.max(1, C.yb - C.yt);
  const xIn = lx - C.xl, xR = C.xr - lx, s = ly - C.yt, sb = C.yb - ly;
  const z = C.z;
  const id = C.L * 131 + C.k * 7;
  // the big picture: forward chunks lighter, recessed darker; light falls off down the face
  let t = 0.8 - 0.52 * z + 0.14 * (1 - Math.exp(-depth / 320)) + (o.shade ?? 0) * 0.3;
  let mat: FaceMat = "rock";
  // its own rounded form: a lit left flank, the body, the right side turning into shade
  const u = xIn / w;
  const litW = Math.max(px * 1.5, Math.min(10, w * (0.06 + 0.1 * z)));
  if (xIn < litW) t -= 0.14 + 0.1 * z;
  else t += 0.17 * Math.pow(clamp((u - 0.45) / 0.55, 0, 1), 1.3);
  // the top of a block rounds over into the light; its foot turns under into its own shade
  if (s < Math.min(6, S * 0.2)) t -= 0.06;
  if (sb < Math.min(5, S * 0.18)) t += 0.07;
  // --- where it meets its neighbours
  // left: a forward neighbour casts its shadow on it (wider lower down, its edge wobbling); or this
  // block stands forward and its left edge catches the sun; or a joint between equals
  const dzL = Lc.z - z;
  if (dzL > 0.1) {
    const cast = 1.5 + dzL * 26 + s * 0.05 + (vnoise1(ly / 6, seed + 181 + C.L) - 0.5) * 2.2;
    if (xIn < cast) return { t: Math.max(t + 0.28 + 0.12 * Math.min(1, dzL * 2.5), 0.78), mat };
  } else if (dzL < -0.1) {
    if (xIn < px * 1.6) t -= 0.22;
  } else if (xIn < px * 0.95 && (d >= 0.5 || hash1(C.L, seed + 182) > thr) && vnoise1(ly / 11 + C.L, seed + 183) > 0.3) {
    t += 0.3;
  }
  // above: the block over it overhangs (a shadow under it), or this block steps forward of it (a
  // ledge: its top lit and carrying green), or the bedding plane between equals
  const dzA = above.z - z;
  if (dzA > 0.1) {
    const sh = 2 + dzA * 24 + (vnoise1(lx / 7, seed + 184 + C.k) - 0.5) * 2;
    if (s < sh) return { t: Math.max(t + 0.3 + 0.1 * Math.min(1, dzA * 2.5), 0.8), mat };
  } else if (dzA < -0.1) {
    const veg = o.veg ?? 0.6;
    const cap = (1.5 + 4.5 * vnoise1(lx / 13 + C.k, seed + 185) * veg) * Math.min(1, -dzA * 4) + (hash1(Math.floor(lx / 3), seed + 186 + C.k) < 0.12 * veg ? 2.5 : 0);
    if (s < cap && w > 6) return { t: 0.2 + (s / Math.max(1, cap)) * 0.45, mat: "moss" };
    if (s < cap + px * 1.4) t += 0.2;
    else if (s < cap + px * 2.6) t -= 0.1;
  } else if (s < px * 0.95 && (d >= 0.5 || hash1(id, seed + 187) > thr) && vnoise1(lx / 13 + C.k, seed + 188) > 0.35) {
    t += 0.24;
  }
  // below: this block overhangs a recessed one (its underside in shade)
  if (below.z < z - 0.1 && sb < 2 + (z - below.z) * 6) t += 0.22;
  // right: a recessed neighbour (the form turns away) or a forward one (a dark slot under its edge)
  if (Rc.z < z - 0.1 && xR < 2.5) t += 0.12;
  else if (Rc.z > z + 0.1 && xR < px * 1.2) t += 0.26;
  // chipped corners: every block's corners turn away into shadow (no square blocks)
  const rc = Math.min(7, w * 0.22, S * 0.22);
  const cornerX = Math.min(xIn, xR), cornerY = Math.min(s, sb);
  if (cornerX < rc && cornerY < rc) {
    const q = (rc - cornerX) / rc, v = (rc - cornerY) / rc;
    if (q * q + v * v > 1) return { t: Math.max(t + 0.3, 0.76), mat };
  }
  // (round 6, the critic's P4: "a big blank pale wall with a flat beige band" under the road) a big
  // block is no single plate: it is broken along a joint and a bedding plane of its own into parts
  // that stand a little forward or back, each part's own light, a lit edge where a part stands
  // forward of its neighbour, a shadow where it sits back, a ledge where a lower part steps out
  if (z > 0.62 && ((w > 120 && S > 70) || (S > 130 && w > 50))) {
    const jx = w * (0.34 + 0.32 * hash1(id, seed + 211)) + (vnoise1(ly / 9, seed + 212 + C.L) - 0.5) * 3;
    const jy = S * (0.32 + 0.36 * hash1(id, seed + 213)) + (vnoise1(lx / 11, seed + 214 + C.k) - 0.5) * 3 + (xIn - jx) * (hash1(id, seed + 219) - 0.5) * 0.08;
    const qx = xIn > jx ? 1 : 0, qy = s > jy ? 1 : 0;
    const sub = (a: number, q: number): number => (hash(id * 4 + a, q, seed + 215) - 0.5) * 0.8 + (a === 1 ? 0.12 : -0.08) * (hash1(id, seed + 218) < 0.5 ? 1 : -1);
    const dz = sub(qx, qy);
    t -= dz * 0.42;
    // the joint between left and right parts: the right part sitting back takes the left's shadow
    const dzLR = sub(1, qy) - sub(0, qy);
    const ex = xIn - jx;
    if (ex >= 0 && ex < px * 1.1) t = Math.max(t + 0.26, 0.74);
    else if (dzLR < -0.08 && ex > 0 && ex < 2.5 + -dzLR * 18 + (vnoise1(ly / 6, seed + 216) - 0.5) * 2 + s * 0.03) t = Math.max(t + 0.26, 0.74);
    else if (dzLR > 0.08 && ex > 0 && ex < px * 2.2) t -= 0.16;
    // the bedding plane between upper and lower parts
    const dzUD = sub(qx, 1) - sub(qx, 0);
    const ey = s - jy;
    if (ey >= 0 && ey < px * 1.1) t = Math.max(t + 0.24, 0.72);
    else if (dzUD > 0.08 && ey > 0 && ey < px * 2.4) t -= 0.2;
    else if (dzUD < -0.08 && ey > 0 && ey < 2.5 + -dzUD * 16) t = Math.max(t + 0.24, 0.72);
    // the odd crack down a part, where water runs from the joint above it
    const cx2 = (qx ? jx + (w - jx) * 0.5 : jx * 0.45) + (vnoise1(ly / 8, seed + 217 + qx) - 0.5) * 3;
    if (d >= 0.5 && hash1(id * 3 + qx, seed + 220) < 0.6 && Math.abs(xIn - cx2) < px * 0.6 && (qy ? ey : s) < S * 0.4) t += 0.22;
  }
  // stratified karst micro-relief randomized per chunk (zero tiling repeat)
  const tex = sampleSlabGrain(lx, ly, C.k, C.L, seed, d);
  t += (tex.t - 0.52) * 0.34;
  // warm light on the sunlit upper part of a block standing forward
  if ((z > 0.7 || tex.mat === MAT_WARM) && t < 0.36 && s < Math.min(S * 0.55, 18)) mat = "warm";
  // --- water's marks: grooves and stains only where it runs down from a green ledge or the lip
  const wet = dzA < -0.1 || depth < S + 4;
  if (wet && d >= 0.5) {
    const ng = 1 + Math.floor(hash1(id, seed + 190) * 3);
    for (let g = 0; g < ng; g++) {
      if (hash1(id + g * 17, seed + 191) < 0.35) continue;
      const gx = C.xl + w * (0.18 + 0.64 * hash1(id + g * 17, seed + 192)) + (vnoise1(ly / 9 + g, seed + 193) - 0.5) * 1.6;
      const gl = S * (0.3 + 0.6 * hash1(id + g * 17, seed + 194));
      if (s > gl) continue;
      const dxg = lx - gx;
      // a groove: a dark cut with the light catching its left lip, thinning toward its end
      const gw = 0.6 + 0.9 * (1 - s / gl);
      if (dxg > -gw - px && dxg < -gw) t -= 0.12;
      else if (Math.abs(dxg) < gw) t += 0.24;
    }
    // a dark stain under the green, wandering down and thinning out
    if (dzA < -0.1) {
      const sx = C.xl + w * (0.2 + 0.6 * hash1(id, seed + 195)) + (vnoise1(s / 10, seed + 196) - 0.5) * 3;
      const sl = S * (0.25 + 0.5 * hash1(id, seed + 197));
      if (s < sl && Math.abs(lx - sx) < (2 + 4 * hash1(id, seed + 198)) * (1 - s / sl)) t += 0.1;
    }
  }
  // near only: a crack down a big block, a fine bedding line in it
  if (d >= 1 && w > 30 && S > 30) {
    const cx = C.xl + w * (0.3 + 0.4 * hash1(id, seed + 199)) + (vnoise1(ly / 7, seed + 200) - 0.5) * 3;
    if (hash1(id, seed + 201) < 0.4 && Math.abs(lx - cx) < 0.5 && s > S * 0.25 && s < S * (0.5 + 0.5 * hash1(id, seed + 202))) t += 0.26;
    const by = C.yt + S * (0.35 + 0.4 * hash1(id, seed + 203)) + (vnoise1(lx / 17, seed + 204) - 0.5) * 3;
    if (hash1(id, seed + 205) < 0.5 && Math.abs(ly - by) < 0.5 && u > 0.15 && u < 0.85) t += 0.08;
  }
  return { t, mat };
}

/**
 * The next exposed ledge (the top of a block that steps forward of the block over it) below
 * level-1 y at x, as local y, or null: where soil collects and plants grow.
 */
export function nextLedge(lx: number, ly: number, o: FaceOpts, seed: number): { y: number; ov: number } | null {
  let y = ly;
  for (let n = 0; n < 6; n++) {
    const { c } = chunkAt(lx, y, o, seed);
    const below = chunkIn(c.L, c.w, c.xl, c.xr, lx, c.yb + 0.5, o, seed, c.xc);
    if (below.z < c.z - 0.1 || below.xr - below.xl < 8) { y = c.yb + 0.5; continue; }
    if (c.z < below.z - 0.1) return { y: c.yb, ov: c.z - below.z };
    y = c.yb + 0.5;
  }
  return null;
}

// ---------------------------------------------------------------------------
// One limestone chunk on its own (round 3): the west shore's blocks, the fallen blocks of the
// scree, the jetty's east landing. The same logic as the face, for a single block standing in
// mud or water: a hand-wobbly outline (noise at three scales, corners chipped, sides battered a
// little), lit along its top rim and left flank, its right side turning into shade, a crack or
// two where water runs down from its top, a cap of moss on its top ledge, and where it stands in
// the lake a dark wet band and a bright line at the water. Whole level-1 px at every density.

export interface LimeChunk {
  /** Its sides at its foot and its top's height, local px (y down: a top above the water is negative). */
  x0: number;
  x1: number;
  top: number;
  /** Where its foot goes (local y; past the waterline it is under water and the lake covers it). */
  foot: number;
  /** Its own top line instead of a straight one (local y at x), e.g. a walk line it carries. */
  topAt?: (x: number) => number;
  /** The top's tilt (px down per px to the right). */
  tilt?: number;
  /** 0 standing back (darker, cooler) .. 1 standing forward (lit, lighter). */
  z: number;
  /** Moss on its top ledge, px (0: bare). */
  cap?: number;
  /** The waterline (local y) where it stands in the lake. */
  water?: number;
  /** Extra shade, 0..0.4 (in a nearer thing's shadow, or turned away). */
  shade?: number;
  /** (round 4) How round its corners are (default 1; less is a fresher, blockier break). */
  round?: number;
  /** (round 5) How far it stands back in the haze, 0..1 (default 0): paler, its darks lifted. */
  haze?: number;
  /**
   * (round 6, the critic's "scree pillows") A slab broken along its bedding: a flat top (no dome,
   * only a little wobble), and one or two bedding planes across its face.
   */
  flat?: boolean;
  seed: number;
}

const wob = (v: number, seed: number): number => (vnoise1(v / 15, seed + 3) - 0.5) * 4.4 + (vnoise1(v / 5.5, seed) - 0.5) * 2.2 + (vnoise1(v / 2, seed + 1) - 0.5) * 0.9;

/** The chunk's top (local y) at x, with its chipped, rounded corners; Infinity outside its span. */
export function chunkTop(k: LimeChunk, x: number): number {
  if (x < k.x0 - 3 || x > k.x1 + 3) return Infinity;
  const w = k.x1 - k.x0;
  // (a free block's top is a little domed and lumpy at three scales; a carried walk line is kept)
  const q = (x - k.x0) / Math.max(1, w) * 2 - 1;
  let base = k.topAt ? k.topAt(x) + Math.min(0, wob(x, k.seed + 3)) * 0.25 : k.flat ? k.top + (k.tilt ?? 0) * (x - k.x0) + wob(x, k.seed + 3) * 0.3 : k.top + (k.tilt ?? 0) * (x - k.x0) + wob(x, k.seed + 3) - (1 - q * q) * Math.min(4, w * 0.05);
  // a block broken along a joint: one part of its top stands higher, a short slant between
  if (!k.topAt && w > 14 && hash1(30, k.seed) > 0.35) {
    const nu = 0.28 + 0.44 * hash1(31, k.seed), drop = Math.min(7, (k.foot - k.top) * 0.3) * (0.5 + 0.5 * hash1(32, k.seed));
    const f = clamp(((x - k.x0) / w - nu) * w / 2.5 + 0.5, 0, 1);
    base += (hash1(33, k.seed) < 0.5 ? f : 1 - f) * drop;
  }
  const rc = Math.min(10, w * 0.22, Math.max(1, k.foot - k.top) * 0.4) * (k.round ?? 1);
  const e = Math.min(x - k.x0, k.x1 - x);
  return e < rc ? base + (rc - Math.sqrt(Math.max(0, rc * rc - (rc - e) * (rc - e)))) * 1.2 : base;
}

/**
 * Its foot (local y) at x. Standing in the lake it is the waterline's business; out of the water
 * it wobbles, part of it hangs lower where it broke along a joint, and its corners round off (never
 * a ruled bottom).
 */
export function chunkFoot(k: LimeChunk, x: number): number {
  if (k.water !== undefined) return k.foot;
  const w = k.x1 - k.x0;
  let f = k.foot + wob(x * 1.2, k.seed + 40) * 0.8;
  if (w > 20) {
    const nu = 0.3 + 0.4 * hash1(41, k.seed), st = 3 + 6 * hash1(42, k.seed);
    f += (x - k.x0) / w > nu ? (hash1(43, k.seed) < 0.5 ? st : -st) : 0;
  }
  const e = Math.min(x - k.x0, k.x1 - x), rc = Math.min(6, w * 0.15);
  if (e < rc) f -= rc - Math.sqrt(Math.max(0, rc * rc - (rc - e) * (rc - e)));
  return Math.max(k.top + 4, f);
}

/** Its left and right sides at local y (battered inward toward the crest with fractured karst steps). */
export function chunkSides(k: LimeChunk, y: number): [number, number] {
  const H = Math.max(1, k.foot - k.top);
  const up = clamp((k.foot - y) / H, 0, 1);
  // (Round 73 W-HUNT-73-04) Taper upper shoulders inward & step flanks along bedding joints so chunks
  // read as fractured karst outcrops instead of vertical-walled 8-bit rectangles (strictly inside bounds!)
  const w = Math.max(1, k.x1 - k.x0);
  const bat = Math.min(7, w * 0.13);
  const stepL = (hash1(Math.floor((y + 40) / 7), k.seed + 71) - 0.5) * Math.min(2.4, w * 0.08);
  const stepR = (hash1(Math.floor((y + 40) / 7), k.seed + 73) - 0.5) * Math.min(2.4, w * 0.08);
  return [
    k.x0 + bat * Math.pow(up, 1.15) + wob(y, k.seed + 7) * 1.1 + stepL,
    k.x1 - bat * 0.78 * Math.pow(up, 1.15) + wob(y, k.seed + 11) * 1.1 + stepR,
  ];
}

/** Is local (x, y) inside the chunk? */
export function inChunk(k: LimeChunk, x: number, y: number): boolean {
  if (y > chunkFoot(k, x)) return false;
  const [a, b] = chunkSides(k, y);
  return x >= a && x <= b && y >= chunkTop(k, x);
}

/** Paints a chunk; `casters` are nearer chunks whose shadow falls on it (down and to the right). */
export function limeChunk(c: PaintCtx, k: LimeChunk, casters: LimeChunk[] = []): void {
  const b = c.buf;
  const X0 = Math.max(b.ox, Math.floor(c.X(k.x0 - 5))), X1 = Math.min(b.x1, Math.ceil(c.X(k.x1 + 5)));
  const ty = k.topAt ? Math.min(k.topAt(k.x0), k.topAt((k.x0 + k.x1) / 2), k.topAt(k.x1)) - 8 : Math.min(k.top, k.top + (k.tilt ?? 0) * (k.x1 - k.x0)) - 4;
  const Y0 = Math.max(b.oy, Math.floor(c.Y(ty))), Y1 = Math.min(b.y1, Math.ceil(c.Y(k.foot + 11)));
  if (X0 >= X1 || Y0 >= Y1) return;
  const w = Math.max(1, k.x1 - k.x0);
  const cap = k.cap ?? 0;
  const s0 = k.seed;
  // cracks where water runs down from its top: one or two, wobbling, each its own length
  const nCr = w > 18 ? 1 + (hash1(1, s0) < 0.55 ? 1 : 0) : 0;
  // a bedding split across a tall block, part of the way (a slab: always one, a second lower down)
  const bedY = k.flat || hash1(2, s0) < 0.6 ? 0.35 + 0.3 * hash1(3, s0) : -1;
  const bedY2 = k.flat ? 0.7 + 0.15 * hash1(5, s0) : -1;
  for (let y = Y0; y < Y1; y++) {
    const ly = LYc(c, y);
    const [sa, sb] = chunkSides(k, ly);
    for (let x = X0; x < X1; x++) {
      const lx = LXc(c, x);
      if (lx < sa || lx > sb) continue;
      const T = chunkTop(k, lx), F = chunkFoot(k, lx);
      if (ly < T || ly > F) continue;
      const s = ly - T, H = Math.max(1, (k.water ?? k.foot) - T);
      const u = (lx - sa) / Math.max(1, sb - sa);
      // under the water: dark and wet (the lake covers most of it)
      if (k.water !== undefined && ly > k.water + 0.5) { b.set(x, y, P.karst[8]!); continue; }
      // (round 4: the bright line where it meets the water broken into runs, a quiet step, never a
      // ruled cyan line under every block)
      // (round 5: quieter still, runs of it only, a step darker: long cyan dashes read as ruled lines)
      // (round 6: rarer still; a slab's waterline dashes read as a ruled cyan line)
      if (k.water !== undefined && ly > k.water - 0.5) { b.set(x, y, u > 0.08 && u < 0.92 && vnoise1(lx / 3.2, s0 + 19) > (k.flat ? 0.8 : 0.62) ? (u < 0.5 ? P.jade[3]! : P.jade[5]!) : P.karst[8]!); continue; }
      // the moss on its top ledge: lush multi-toned draping alpine cushion matching rock-cove-east & rock-pine-ledge
      const hz = k.haze ?? 0;
      const hem = cap > 0 ? cap * (0.62 + 0.78 * vnoise1(lx / 5.5, s0 + 13)) + (vnoise1(lx / 2.1, s0 + 14) > 0.66 ? 2.4 : 0) : 0;
      if (s < hem) {
        const mn = vnoise(lx / 3.2, ly / 3.2, s0 + 31);
        if (s > hem - 0.85 && mn < 0.55) { b.set(x, y, hz > 0.12 ? P.pine[2]! : P.pine[3]!); continue; }
        if (s < 1.15) {
          b.set(x, y, hz > 0.12 ? (u < 0.55 ? P.moss[3]! : P.moss[4]!) : (u < 0.5 && mn > 0.38 ? P.moss[2]! : P.moss[3]!));
          continue;
        }
        const mDepth = (s / Math.max(1, hem)) * 0.55 + u * 0.35 + (0.5 - mn) * 0.32 + hz * 0.22;
        b.set(x, y, mDepth > 0.72 ? P.pine[2]! : mDepth > 0.52 ? P.moss[6]! : mDepth > 0.34 ? P.moss[5]! : P.moss[4]!);
        continue;
      }
      // (Round 73+74 W-HUNT-74-05 #3) Unified 1:1 stratified cool-limestone grain matching op.rock & wpass-hero-crag-pine
      // (higher strata & cleavage contrast keeps East Cove scree/heap columns crisply striated instead of flat #3c4545 slabs!)
      const strata = face(lx * 1.08 + s0 * 1.3, ly * 1.08, Math.max(0, s), { col: 15, bed: 26, veg: 0.28, shade: 0.03 }, s0, c.d);
      const tex = sampleSlabGrain(lx * 1.25, ly * 1.25, s0 & 31, (s0 >> 5) & 31, s0, c.d);
      const diagStrata = (vnoise((lx * 0.86 + ly * 0.52) / 13, (ly * 0.86 - lx * 0.38) / 6.5, s0 + 29) - 0.48) * 0.34;
      // (the sun stands beyond the lake: a face toward us is in its own shade, its top and its
      // upper-left rim catch the light)
      let t = 0.58 - 0.30 * k.z + (k.shade ?? 0) + (strata.t - 0.48) * 0.62 + (tex.t - 0.50) * 0.20 + diagStrata;
      // Soft natural right/bottom stone turn instead of stamped 1px black box outline
      if (sb - lx < 1.35 || (k.water === undefined && F - ly < 1.15)) t += 0.22;
      // deep crevice shadow tucked beneath the draping moss overhang, then sunlit stone bevel below
      if (cap > 0 && s < hem + 1.8) t = Math.max(t + 0.24, 0.78);
      else if (s < hem + (cap > 0 ? 3.4 : 2.0)) t -= 0.34;
      // its sunlit left bevel (crisp warm-lit upper-left corner rim on foreground boulders z >= 0.45) & deep cool-slate right shade
      const fgRim = k.z >= 0.45 ? 1.28 : 1.0;
      if (u < 0.095) t -= 0.24 * fgRim + (k.z >= 0.45 && s < H * 0.48 ? 0.06 : 0);
      else if (u < 0.22) t -= 0.09 * fgRim;
      else t += 0.30 * Math.pow(clamp((u - 0.46) / 0.54, 0, 1), 1.15);
      // darker toward its foot; Round 38 W17: layered weathered wet-limestone capillary & tide-mark algae zone (0 P.ink!)
      t += 0.18 * clamp((s - H * 0.42) / (H * 0.58), 0, 1);
      if (k.water !== undefined) {
        const wetH = k.flat ? 2.0 + 3.0 * vnoise1(lx / 6, s0 + 15) : 3.6 + 4.4 * vnoise1(lx / 6, s0 + 15);
        const aboveW = k.water - ly;
        if (aboveW < wetH) {
          if (aboveW > wetH - 1.6 && vnoise1(lx / 2.6, s0 + 16) > 0.40) { b.set(x, y, P.pine[3]!); continue; }
          t = Math.max(t + 0.34, aboveW < wetH * 0.55 ? 0.90 : 0.82);
        } else if (aboveW < wetH + 3.8) {
          t += 0.16 * (1 - (aboveW - wetH) / 3.8);
        }
      }
      // a fracture down the block: chiseled diagonal cleft turning the right facet into deeper shade
      if (w > 18) {
        const fu = 0.36 + 0.34 * hash1(34, s0) + (s / Math.max(1, H)) * (hash1(35, s0) - 0.5) * 0.3;
        if (Math.abs(u - fu) < 0.65 / Math.max(1, sb - sa)) t = Math.max(t + 0.34, 0.86);
        else if (u > fu) t += 0.13;
      }
      // organic moss pockets tucked into upper stone crevices & moisture cracks (matches rock-cove-east!)
      if (cap > 0 && s > hem + 2.5 && s < H * 0.68 && u > 0.12 && u < 0.88) {
        const mp = vnoise(lx / 6.5, ly / 4.8, s0 + 33);
        if (mp > 0.78 && tex.t > 0.54) {
          b.set(x, y, u > 0.55 || mp < 0.83 ? P.pine[2]! : P.moss[5]!);
          continue;
        }
      }
      // the stone's own surface: water-seepage stains running down from top moss, weathered pits
      if (vnoise(lx / 3.4 + s0 * 0.01, ly / 22, s0 + 17) > 0.64) t += 0.12;
      if (vnoise(lx / 2.2, ly / 2.2, s0 + 18) > 0.78 && s > hem + 2) t += 0.20;
      // cracks: a dark chiseled line with crisp sunlight catching its left lip
      for (let i = 0; i < nCr; i++) {
        const cx = k.x0 + w * (0.22 + 0.56 * hash1(10 + i, s0)) + wob(ly * 1.3, s0 + 20 + i) * 0.8;
        const cl = H * (0.3 + 0.6 * hash1(12 + i, s0));
        if (s > hem && s < cl) {
          if (Math.abs(lx - cx) < 0.65) t = Math.max(t + 0.38, 0.88);
          else if (lx - cx > -1.8 && lx - cx < -0.5) t -= 0.14;
        }
      }
      if (bedY > 0 && H > (k.flat ? 9 : 14)) {
        const by = T + H * bedY + wob(lx * 0.8, s0 + 25) * (k.flat ? 0.3 : 0.6);
        if (Math.abs(ly - by) < 0.65 && u > (k.flat ? 0.03 : 0.08 + 0.3 * hash1(4, s0)) && u < 0.95) {
          if (cap > 0 && vnoise1(lx / 4.2, s0 + 37) > 0.62) { b.set(x, y, P.pine[2]!); continue; }
          t = Math.max(t + 0.34, 0.84);
        }
        else if (ly - by > 0.5 && ly - by < 1.8 && u < 0.9) t -= 0.10;
      }
      if (bedY2 > 0 && H > 16) {
        const by = T + H * bedY2 + wob(lx * 0.7, s0 + 26) * 0.3;
        if (Math.abs(ly - by) < 0.65 && u > 0.12 + 0.3 * hash1(6, s0) && u < 0.97) t = Math.max(t + 0.30, 0.82);
        else if (ly - by > 0.5 && ly - by < 1.6 && u < 0.9) t -= 0.08;
      }
      // Round 30 W9: layered 2-step cast occlusion shadow from nearer foreground chunks (crisp core + soft penumbra)
      for (const q of casters) {
        if (inChunk(q, lx, ly)) continue;
        if (inChunk(q, lx - 4, ly - 3)) { t = Math.max(t + 0.34, 0.86); break; }
        if (inChunk(q, lx - 8, ly - 5)) { t = Math.min(0.94, t + 0.16); break; }
      }
      b.set(x, y, tone(P.karst, clamp((0.12 + t * 0.86) * (1 - hz * 0.52), 0, 1), x, y, 0));
    }
  }
}

// (round 7, density) every art px its own sample at every level: in the catch's 2x close band the
// shore's, scree's and heap's chunks show on the same 1 px as the jetty (not on 2 px cells beside it)
function LXc(c: PaintCtx, x: number): number {
  return c.lx(x + 0.5);
}
function LYc(c: PaintCtx, y: number): number {
  return c.ly(y + 0.5);
}
