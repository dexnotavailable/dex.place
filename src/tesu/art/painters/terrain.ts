// Ground masses seen in cross-section on the play plane: the massif's rock under a moss
// cap, a band's rock, a path's packed earth. One painter, any density: the facet sizes,
// strata and tufts are in level-1 px and fade out at the wide levels.

import { definePainter, type PaintCtx } from "../painter.ts";
import { P } from "../palette.ts";
import { Spans, clamp, fbm1, hash, hash1, tone, vnoise, vnoise1 } from "../raster.ts";
import { faceCached, prepFace } from "../library/opening/face.ts";

export interface MassP {
  /** Top polyline, level-1 px relative to the anchor, x increasing. */
  top: number[];
  /** Bottom: a y (flat) or a polyline (x decreasing, closing the shape). */
  bottom: number | number[];
  rock?: "karst" | "stone" | "earth";
  cap?: "moss" | "earth" | "none";
  /** Cap thickness, level-1 px (default 12). */
  capH?: number;
  /** Grass blades above the top line, 0..1 (default 0.6). */
  tufts?: number;
  /** Extra darkening of the rock body (0..1), e.g. for masses in shade. */
  shade?: number;
  /**
   * A neutral stand-in: flat value bands (a lit top, the body, a darker base), no rock
   * texture, no tufts (for places whose environment owner has not painted them yet).
   */
  flat?: boolean;
  /** Flat stand-ins: the darkest the deeper steps get (0..1, default 0.9; a tall face stays lighter). */
  deep?: number;
  /** Drape hanging cliff vines & gnarled tree roots beneath overhanging rock undersides. */
  vines?: boolean;
  /** Embed weathered hand-laid mountain stepping flagstones along [x0, x1] of the mossy top cap. */
  flags?: [number, number];
}

function topAt(top: number[], x: number): number {
  const n = top.length;
  if (x <= top[0]!) return top[1]!;
  if (x >= top[n - 2]!) return top[n - 1]!;
  let lo = 0, hi = n / 2 - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (top[m * 2]! <= x) lo = m;
    else hi = m;
  }
  const x0 = top[lo * 2]!, y0 = top[lo * 2 + 1]!, x1 = top[hi * 2]!, y1 = top[hi * 2 + 1]!;
  return y0 + ((x - x0) / Math.max(1e-6, x1 - x0)) * (y1 - y0);
}

function outline(p: MassP): number[] {
  const pts = [...p.top];
  if (typeof p.bottom === "number") {
    pts.push(p.top[p.top.length - 2]!, p.bottom, p.top[0]!, p.bottom);
  } else pts.push(...p.bottom);
  return pts;
}

/**
 * Breaks ruler-straight bottom & side cliff edges on non-flat karst masses into craggy stepped
 * natural limestone outcrops (leaving `p.top` walk line exact so boot grounding stays 0px exact).
 */
function craggyKarstOutline(p: MassP, seed: number): number[] {
  const top = p.top;
  const bot: number[] = typeof p.bottom === "number"
    ? [top[top.length - 2]!, p.bottom, top[0]!, p.bottom]
    : p.bottom;
  const out = [...top];
  // Build closed non-top chain: last top pt -> bot[0..end] -> first top pt
  const chain: number[] = [top[top.length - 2]!, top[top.length - 1]!, ...bot, top[0]!, top[1]!];
  for (let i = 0; i + 2 < chain.length; i += 2) {
    const ax = chain[i]!, ay = chain[i + 1]!, bx = chain[i + 2]!, by = chain[i + 3]!;
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 36) {
      if (i > 0) out.push(ax, ay);
      continue;
    }
    const nx = -(by - ay) / len, ny = (bx - ax) / len;
    const steps = Math.max(2, Math.min(48, Math.round(len / 26)));
    const amp = Math.min(20, len * 0.12);
    for (let s = 0; s < steps; s++) {
      if (i === 0 && s === 0) continue; // already pushed as last top pt
      const u = s / steps;
      const px = ax + (bx - ax) * u, py = ay + (by - ay) * u;
      // Taper cleanly to 0 right at top-edge corners (start of first & end of last segment)
      const endTaper = (i === 0 ? clamp(u * 4, 0, 1) : 1) * (i + 4 >= chain.length ? clamp((1 - u) * 4, 0, 1) : 1);
      const crag = ((fbm1((px * 0.011 + py * 0.013) + i * 1.7, seed + 191, 2) - 0.5) * 2
        + (vnoise1((px * 0.038 - py * 0.032), seed + 197) - 0.5) * 0.9) * amp * endTaper;
      out.push(px + nx * crag, py + ny * crag);
    }
  }
  return out;
}

const CRAGGY_CACHE = new WeakMap<MassP, Map<number, number[]>>();

function craggyKarstOutlineCached(p: MassP, seed: number): number[] {
  let bySeed = CRAGGY_CACHE.get(p);
  if (bySeed) {
    const hit = bySeed.get(seed);
    if (hit) return hit;
  }
  const res = craggyKarstOutline(p, seed);
  if (!bySeed) { bySeed = new Map(); CRAGGY_CACHE.set(p, bySeed); }
  bySeed.set(seed, res);
  return res;
}

function rowHas(r: readonly number[], x: number): boolean {
  for (let i = 0; i + 1 < r.length; i += 2) {
    if (x < r[i]!) return false;
    if (x <= r[i + 1]!) return true;
  }
  return false;
}

/**
 * Weathered river-quay / imperial-causeway ashlar stone masonry: staggered varied-height dressed
 * courses, beveled sunlit upper-left block rims, dark recessed mortar joints, subtle warm sandstone
 * & cool karst block patina variation, micro-chisel grain, and damp mossy crevice streaks.
 */
function paintAshlarStone(x: number, y: number, lx: number, ly: number, depth: number, capLimit: number, shade: number, seed: number): number {
  const gn = vnoise(lx / 4.2, ly / 3.8, seed + 29);
  const micro = vnoise(lx / 2.0, ly / 2.0, seed + 37);
  // Beveled top flagstone coping / carved step-tread nosing along capKind="none" upper lip
  if (capLimit === 0 && depth < 12) {
    const cBlk = Math.floor((lx + 11 * hash1(3, seed)) / 38);
    const cLocalX = (((lx + 11 * hash1(3, seed)) % 38) + 38) % 38;
    const cVar = (hash1(cBlk, seed + 41) - 0.5) * 0.14;
    if (cLocalX < 1.3) return P.umber[4]!;
    if (depth < 2.2) return tone(P.stone, clamp(0.14 + cVar + shade * 0.18, 0.06, 0.45), x, y, 0.12);
    if (depth > 9.8) return P.umber[4]!;
    const t = clamp(0.30 + depth * 0.022 + cVar + (0.5 - gn) * 0.14 + shade * 0.22, 0.14, 0.86);
    return tone(P.stone, t, x, y, 0.12);
  }
  // Staggered varied-height ashlar courses (4-row cycle of 20, 24, 18, 26 px = 88 px repeat)
  const cycleH = 88;
  const cy = ((ly % cycleH) + cycleH) % cycleH;
  const baseRow = Math.floor(ly / cycleH) * 4;
  let rowIdx = 0, rowY = 0, rowH = 20;
  if (cy < 20) { rowIdx = baseRow; rowY = cy; rowH = 20; }
  else if (cy < 44) { rowIdx = baseRow + 1; rowY = cy - 20; rowH = 24; }
  else if (cy < 62) { rowIdx = baseRow + 2; rowY = cy - 44; rowH = 18; }
  else { rowIdx = baseRow + 3; rowY = cy - 62; rowH = 26; }
  const stagger = (rowIdx % 2) * 24 + Math.floor(hash1(rowIdx, seed + 53) * 19);
  const bw = 42 + Math.floor(hash1(rowIdx, seed + 59) * 18);
  const bxCoord = lx + stagger;
  const colIdx = Math.floor(bxCoord / bw);
  const blx = ((bxCoord % bw) + bw) % bw;
  const bId = hash(colIdx, rowIdx, seed + 67);
  const bTone = hash(colIdx, rowIdx, seed + 71);
  // Crisp 1.3px recessed dark mortar seams with occasional damp alpine moss nestled in joints
  const hSeam = rowY < 1.4 || rowY > rowH - 1.0;
  const vSeam = blx < 1.4;
  const mossNoise = vnoise(lx / 9.5, ly / 14, seed + 79);
  if (hSeam || vSeam) {
    if (mossNoise > 0.68 && depth > 14) return P.pine[3]!;
    return P.umber[4]!;
  }
  // Creeping damp moss patches along lower/shaded block edges & under coping shadow
  const underCap = depth - capLimit;
  const mossHang = underCap >= 0 && underCap < 10 + 12 * vnoise1(lx / 14, seed + 83) && capLimit > 0;
  if ((mossHang && gn > 0.64) || (mossNoise > 0.78 && rowY < 4.5 && depth > 24)) {
    return gn > 0.55 ? P.moss[5]! : P.pine[2]!;
  }
  // Per-block beveled stone lighting: crisp sunlit upper-left rim, shadowed lower-right edge, chiselled grain
  let t = 0.28 + bTone * 0.28 + (0.5 - gn) * 0.16 + (0.5 - micro) * 0.08;
  if (rowY < 3.0 || blx < 3.0) t -= 0.14;
  else if (rowY > rowH - 3.2 || blx > bw - 2.6) t += 0.18;
  // Shadow directly under top coping or overhanging moss cap
  if (capLimit === 0 && depth < 17) t += 0.24 * (1 - (depth - 12) / 5);
  else if (capLimit > 0 && underCap < 6) t += 0.24 * (1 - underCap / 6);
  // Subtle damp darkening toward lower waterline/base
  t += Math.min(0.28, depth * 0.0014) + shade * 0.24;
  // Subtle vertical rain/water weathering streaks running down occasional blocks
  if (hash(Math.floor(lx / 5), rowIdx, seed + 89) < 0.08 && gn < 0.45) t += 0.10;
  t = clamp(t, 0.08, 0.94);
  // Unified warm-neutral weathered limestone (P.stone + subtle cool P.karst weathering; zero orange-brown P.earth checkerboard!)
  if (bId > 0.74) return tone(P.karst, clamp(t * 1.03, 0.16, 0.95), x, y, 0.12);
  return tone(P.stone, t, x, y, 0.12);
}

export const mass = definePainter<MassP>("mass", {
  bounds(p) {
    const pts = outline(p);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < pts.length; i += 2) {
      x0 = Math.min(x0, pts[i]!); x1 = Math.max(x1, pts[i]!);
      y0 = Math.min(y0, pts[i + 1]!); y1 = Math.max(y1, pts[i + 1]!);
    }
    const pad = !p.flat && (p.rock ?? "karst") === "karst" ? 28 : 2;
    const padX = p.vines ? Math.max(pad, 34) : pad;
    const padBot = p.vines ? Math.max(pad, 108) : pad;
    return [x0 - padX, y0 - Math.max(12, pad), x1 + padX, y1 + padBot];
  },
  paint(c, p) {
    const d = c.d;
    const isCraggyKarst = !p.flat && (p.rock ?? "karst") === "karst";
    const poly = isCraggyKarst ? craggyKarstOutlineCached(p, c.seed) : outline(p);
    const pts = poly.map((v, i) => (i % 2 ? c.Y(v) : c.X(v)));
    const sp = new Spans(pts, c.buf.oy - 2, c.buf.y1 + 2);
    const rock = p.rock === "stone" ? P.stone : p.rock === "earth" ? P.earth : P.karst;
    const capKind = p.cap ?? "moss";
    const cap = capKind === "earth" ? P.earth : P.moss;
    const capH = p.capH ?? 16;
    const seed = c.seed;
    const shade = p.shade ?? 0;
    const b = c.buf;
    const ink = rock[rock.length - 1]!;
    const yStart = Math.max(sp.y0, b.oy), yEnd = Math.min(sp.y1, b.y1);
    const deepMassif = shade >= 0.35;
    const sunlitBluff = shade <= 0.12 && capKind === "moss";
    const karstFaceOpts = {
      col: deepMassif ? 38 : sunlitBluff ? 22 : 26,
      bed: deepMassif ? 64 : sunlitBluff ? 36 : 44,
      veg: deepMassif ? 0.30 : 0.46,
      shade: 0.06 + shade * 0.52,
      haze: deepMassif ? 0.0 : 0.03,
    };
    const needKarstFace = !p.flat && p.rock !== "stone" && p.rock !== "earth" && yStart < yEnd;
    const lx0 = c.lx(b.ox + 0.5);
    const lxStep = c.lx(b.ox + 1.5) - lx0;
    const fc = needKarstFace ? prepFace(lx0, lxStep, b.w, karstFaceOpts, seed) : null;
    // Column-hoisted topAt(p.top, lx), local surface slope, capLimit, cl, & Math.exp(ty / 380)
    const topYCol = yStart < yEnd ? new Float64Array(b.w) : null;
    const slopeCol = needKarstFace ? new Float64Array(b.w) : null;
    const capLimitCol = !p.flat && yStart < yEnd ? new Float64Array(b.w) : null;
    const clCol = !p.flat && capKind === "moss" && yStart < yEnd ? new Float64Array(b.w) : null;
    const expTopCol = needKarstFace ? new Float64Array(b.w) : null;
    if (topYCol) {
      for (let i = 0; i < b.w; i++) {
        const lxC = lx0 + i * lxStep;
        const ty = topAt(p.top, lxC);
        topYCol[i] = ty;
        let surfSlope = 0;
        if (slopeCol) {
          surfSlope = Math.abs(topAt(p.top, lxC + 8) - topAt(p.top, lxC - 8)) / 16;
          slopeCol[i] = surfSlope;
        }
        if (expTopCol) expTopCol[i] = Math.exp(ty / 380);
        if (capLimitCol) {
          if (capKind === "none") {
            capLimitCol[i] = 0;
          } else {
            const scal = Math.abs(Math.sin(lxC / 7.5 + vnoise1(lxC / 23, seed) * 3)) * 3;
            const fl5 = Math.floor(lxC / 5);
            const tuft = hash(fl5, 11, seed) < 0.12 ? 3 + 6 * hash(fl5, 13, seed) : 0;
            let clLim = capH * (0.85 + 0.3 * vnoise1(lxC / 13, seed + 3)) + scal + tuft;
            if (capKind === "moss") {
              if (surfSlope > 0.28) {
                const steepK = clamp((surfSlope - 0.28) / 0.42, 0, 1);
                const clump = 0.62 * fbm1(lxC / 42, seed + 163, 2) + 0.38 * vnoise1(lxC / 13, seed + 167);
                const keepMoss = clamp((clump - 0.46 * steepK) / (0.34 + 0.12 * steepK), 0, 1);
                clLim = keepMoss < 0.12 ? 0 : clLim * (0.28 + 0.72 * keepMoss);
              }
              clCol![i] = vnoise1(lxC / 16, seed + 23);
            }
            capLimitCol[i] = clLim;
          }
        }
      }
    }
    for (let y = yStart; y < yEnd; y++) {
      const row = sp.row(y);
      if (!row.length) continue;
      const ly = c.ly(y + 0.5);
      const prevRow = p.flat ? null : sp.row(y - 1);
      const nextRow = p.flat ? null : sp.row(y + 1);
      for (let k = 0; k + 1 < row.length; k += 2) {
        const rk0 = row[k]!, rk1 = row[k + 1]!;
        const xa = Math.max(rk0, b.ox), xb = Math.min(rk1, b.x1 - 1);
        for (let x = xa; x <= xb; x++) {
          const ix = x - b.ox;
          const lx = lx0 + ix * lxStep;
          const ty = topYCol![ix]!;
          const depth = ly - ty;
          if (p.flat) {
            // flat value bands only: the top line, a lit band, the body, deeper steps darker
            const t = depth < 1.4 / d ? 0.1 : depth < 10 ? 0.28 : clamp(0.46 + Math.floor(depth / 140) * 0.08 + shade * 0.25, 0, p.deep ?? 0.9);
            b.set(x, y, tone(rock, t, x, y, 0));
            continue;
          }
          const topEdge = !rowHas(prevRow!, x);
          const leftIn = x > rk0 || rowHas(row, x - 1);
          const rightIn = x < rk1 || rowHas(row, x + 1);
          const belowIn = rowHas(nextRow!, x);
          const edge = !leftIn || !rightIn || !belowIn;
          const capLimit = capLimitCol![ix]!;
          if (topEdge) {
            if (capKind === "none" || capLimit <= 0) {
              b.set(x, y, isCraggyKarst ? P.karst[4]! : ink);
            } else {
              b.set(x, y, cap[cap.length - 2]!);
            }
            continue;
          }
          if (depth < capLimit) {
            const u = depth / Math.max(1, capLimit);
            const mn = vnoise(lx / 4.8, ly / 3.6, seed + 19);
            if (edge || depth > capLimit - 1.2 / d) { b.set(x, y, capKind === "moss" ? P.pine[3]! : P.earth[5]!); continue; }
            // Weathered hand-laid sanctuary stepping flagstones embedded cleanly in Shiraito's mossy village shelf
            if (p.flags && capKind === "moss" && lx >= p.flags[0] && lx <= p.flags[1] && depth < 12.5) {
              const cellW = 34;
              const fi = Math.floor((lx - p.flags[0]) / cellW);
              const fx = ((lx - p.flags[0]) % cellW + cellW) % cellW;
              const slabW = 21 + hash(fi, 3, seed + 131) * 9;
              const slabOff = (cellW - slabW) * 0.5 + (hash(fi, 5, seed + 137) - 0.5) * 4;
              const slabD = 7.5 + hash(fi, 7, seed + 139) * 3.8;
              const inX = fx - slabOff;
              if (inX >= 0 && inX <= slabW && depth <= slabD) {
                const rim = inX < 1.3 || inX > slabW - 1.3 || depth > slabD - 1.3;
                if (rim) { b.set(x, y, depth > slabD - 1.3 ? P.pine[3]! : P.karst[7]!); continue; }
                const warmFlag = hash(fi, 11, seed + 149) < 0.36;
                const ft = clamp((depth < 2.2 ? 0.14 : 0.30 + (depth / slabD) * 0.34) + (hash(fi, 13, seed + 151) - 0.5) * 0.18 + (0.5 - mn) * 0.12, 0.10, 0.86);
                b.set(x, y, tone(warmFlag ? P.earth : P.stone, ft, x, y, 0.14));
                continue;
              }
            }
            if (capKind === "moss") {
              // Round 83 (W-HUNT-83-06): Mute steep-slope alpine cliff moss (Shiraito 96 H ramp) into weathered dark pine-moss
              // so zero flat neon-lime blotches fight fine-1:1 NB3 stone lanterns & pine foliage!
              const steepRamp = (slopeCol ? slopeCol[ix]! : 0) > 0.24;
              const mt = 0.28 + u * 0.52 + (0.5 - mn) * 0.28 + (0.5 - clCol![ix]!) * 0.16 + (steepRamp ? 0.22 : 0);
              if (!steepRamp && depth < 2.0 / d && mn > 0.52) { b.set(x, y, P.moss[2]!); continue; }
              b.set(x, y, mt > 0.76 ? P.pine[3]! : mt > 0.58 ? P.pine[2]! : mt > 0.42 ? P.moss[5]! : P.moss[4]!);
            } else {
              const t = clamp(0.18 + u * 0.55 + (0.5 - mn) * 0.18, 0.1, 0.92);
              b.set(x, y, tone(cap, t, x, y, 0.14));
            }
            continue;
          }
          if (edge) {
            if (isCraggyKarst) {
              // Natural craggy cliff edge shading: sunlit bevel on upper-left rock lips, cool deep slate under overhangs
              const litSide = !leftIn && belowIn;
              b.set(x, y, litSide ? P.karst[4]! : P.karst[7]!);
            } else {
              b.set(x, y, p.rock === "stone" ? P.umber[4]! : ink);
            }
            continue;
          }
          if (p.rock === "stone") {
            b.set(x, y, paintAshlarStone(x, y, lx, ly, depth, capLimit, shade, seed));
            continue;
          }
          if (p.rock === "earth") {
            const en = vnoise(lx / 9, ly / 5, seed + 31);
            const et = clamp(0.32 + Math.min(0.45, depth * 0.0018) + (0.5 - en) * 0.2 + shade * 0.25, 0.12, 0.94);
            b.set(x, y, tone(P.earth, et, x, y, 0.14));
            continue;
          }
          // Unified stratified Zhangjiajie karst limestone geology w/ 3-plane depth contrast:
          // - Deep shadowed foreground massifs (shade >= 0.35): monumental broader slabs + darker cool-slate shadow
          // - Sunlit midground sanctuary cliffs (shade <= 0.12): crisper warm limestone highlights + shaded under-belly
          const F = faceCached(fc!, ix, lx, ly, depth, karstFaceOpts, d, expTopCol![ix]!);
          let kt = F.t;
          // Round 29 Directive 3: rich overhanging turf-lip cast occlusion shadow onto rock below (3D cliff relief!)
          const underCap = depth - capLimit;
          if (capLimit > 0 && underCap < 16) {
            const ao = 1 - underCap / 16;
            kt = Math.max(kt + ao * 0.16, 0.56 + ao * 0.28);
          } else if (underCap < 4 / d + 3) {
            kt = Math.max(kt, 0.62);
          }
          // Sunlit upper cliff face transitioning into richer shadowed cool-slate under-belly on floating village bluffs
          if (sunlitBluff) kt += clamp((depth - 190) / 340, -0.10, 0.28);
          if (deepMassif) kt = clamp(kt + 0.12, 0.24, 0.98);
          if (F.mat === "moss") b.set(x, y, tone(deepMassif ? P.pine : P.moss, clamp(kt + (deepMassif ? 0.08 : 0.12), 0.24, 0.96), x, y, 0.14));
          else if ((F.mat === "warm" || sunlitBluff) && kt < (sunlitBluff ? 0.50 : 0.42) && !deepMassif) b.set(x, y, tone(P.stone, clamp(kt * 0.92, 0.06, 0.96), x, y, 0.14));
          else b.set(x, y, tone(P.karst, clamp(kt, 0.06, 0.98), x, y, 0.14));
        }
      }
    }
    // Hanging emerald-pine cliff vines & gnarled hanging roots draping from overhanging undersides
    // (purely deterministic from `poly` segments in level-1 coords so 4-tile stitching is 0-diff exact!)
    if (p.vines && !p.flat && d >= 0.25) {
      const tileLx0 = c.lx(b.ox) - 18, tileLx1 = c.lx(b.x1) + 18;
      const tileLy0 = c.ly(b.oy) - 96, tileLy1 = c.ly(b.y1) + 12;
      for (let i = p.top.length; i + 2 < poly.length; i += 2) {
        const ax = poly[i]!, ay = poly[i + 1]!, bx = poly[i + 2]!, by = poly[i + 3]!;
        // Overhanging underside segments run right-to-left (ax > bx) with gentle horizontal cliff-belly slope
        // (excludes steep 45-deg climbing ramps so zero stray floating vines dangle off narrow right ramp teeth!)
        const dx = ax - bx, dy = by - ay;
        if (dx < 10 || Math.abs(dy) > dx * 0.52) continue;
        if (ax < tileLx0 || bx > tileLx1) continue;
        if (Math.max(ay, by) < tileLy0 || Math.min(ay, by) > tileLy1) continue;
        const count = Math.max(1, Math.round(dx / 24));
        for (let k = 0; k < count; k++) {
          const u = (k + 0.25 + 0.55 * hash(i, k * 3 + 1, seed + 211)) / count;
          const vx = ax - dx * u;
          const vy = ay + dy * u;
          if (vx < tileLx0 || vx > tileLx1) continue;
          // Only drape vines beneath horizontal/gentle cliff bluffs (exclude steep climbing ramps)
          const topSlopeV = Math.abs(topAt(p.top, vx + 16) - topAt(p.top, vx - 16)) / 32;
          if (topSlopeV > 0.22) continue;
          // Anchor check: root MUST attach solidly inside rock above (zero detached floating air-vines!)
          if (!sp.inside(Math.round(c.X(vx)), Math.round(c.Y(vy - 3)))) continue;
          const roll = hash(Math.round(vx), k + i, seed + 217);
          if (roll < 0.30) continue;
          const isRoot = roll > 0.84;
          const vLen = (isRoot ? 26 : 32) + hash(Math.round(vx), k + 7, seed + 223) * (isRoot ? 46 : 56);
          const Y0 = Math.max(b.oy, Math.floor(c.Y(vy - 4))), Y1 = Math.min(b.y1, Math.ceil(c.Y(vy + vLen)));
          if (Y0 >= Y1) continue;
          const phase = hash1(Math.round(vx) + k * 13, seed + 229) * Math.PI * 2;
          const swayAmp = 1.6 + hash1(Math.round(vx) + 5, seed + 233) * 2.8;
          for (let y = Y0; y < Y1; y++) {
            const ly = c.ly(y + 0.5);
            const prog = clamp((ly - vy) / Math.max(1, vLen), 0, 1);
            const sx = vx + Math.sin(ly * 0.085 + phase) * swayAmp * (0.35 + prog * 0.65);
            const halfT = Math.max(0.65, (isRoot ? 1.85 : 1.55) * (1 - prog * 0.68));
            // Connected leafy side sprigs along vine stems (zero isolated detached dots)
            const leafPulse = !isRoot && prog > 0.08 && prog < 0.94 && Math.sin(ly * 0.55 + phase) > 0.58 ? 1.35 : 0;
            const spanX = halfT + leafPulse;
            const X0 = Math.max(b.ox, Math.floor(c.X(sx - spanX - 1))), X1 = Math.min(b.x1, Math.ceil(c.X(sx + spanX + 1)));
            for (let x = X0; x < X1; x++) {
              const lx = c.lx(x + 0.5);
              const dist = Math.abs(lx - sx);
              if (dist > spanX) continue;
              if (isRoot) {
                b.set(x, y, dist < halfT * 0.5 && lx < sx ? P.umber[3]! : P.umber[5]!);
              } else {
                const ln = vnoise(lx * 0.3, ly * 0.3, seed + 239);
                const col = dist > halfT * 0.85
                  ? (ln > 0.55 ? P.moss[4]! : P.pine[3]!)
                  : (lx < sx ? (ln > 0.5 ? P.moss[4]! : P.pine[2]!) : P.pine[4]!);
                b.set(x, y, col);
              }
            }
          }
        }
      }
    }
    // grass blades and the odd flower above the top line (breaks naturally where steep ramps expose bare granite)
    const tufts = p.flat ? 0 : (p.tufts ?? 0.6) * (capKind === "moss" ? 1 : 0);
    if (tufts > 0 && d >= 0.25) {
      const x0 = Math.max(b.ox, Math.floor(c.X(p.top[0]!))), x1 = Math.min(b.x1, Math.ceil(c.X(p.top[p.top.length - 2]!)));
      for (let x = x0; x < x1; x++) {
        const lx = c.lx(x + 0.5);
        const sSlp = slopeCol ? slopeCol[x - b.ox]! : 0;
        if (sSlp > 0.28) {
          const steepK = clamp((sSlp - 0.28) / 0.42, 0, 1);
          const rk = 0.62 * fbm1(lx / 42, seed + 163, 2) + 0.38 * vnoise1(lx / 13, seed + 167);
          if (rk < 0.48 * steepK) continue;
        }
        const clump = vnoise1(lx / 18, seed + 61);
        if (hash(x, 1, seed + 71) > tufts * (0.25 + 0.9 * clump)) continue;
        const ty = c.Y(topAt(p.top, lx));
        const hgt = Math.max(1, Math.round((1 + hash(x, 2, seed + 73) * 4 * clump) * Math.min(1, d)));
        const col = hash(x, 3, seed + 79) < 0.5 ? P.moss[2]! : P.moss[3]!;
        for (let k = 1; k <= hgt; k++) {
          const yy = Math.floor(ty) - k;
          if (b.get(x, yy)) break;
          b.set(x, yy, k === hgt && hgt > 2 ? P.moss[1]! : col);
        }
        if (d >= 1 && hash(x, 4, seed + 83) < 0.025 * tufts) {
          const fy = Math.floor(ty) - hgt - 1;
          b.set(x, fy, hash(x, 5, seed) < 0.5 ? P.paper[0]! : P.violet[1]!);
        }
      }
    }
  },
});

/** Stone steps cut into a slope: treads every `rise` px between two points (level-1 local px). */
export interface StepsP {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Visible depth of the stone under the treads. */
  depth?: number;
}

export const steps = definePainter<StepsP>("steps", {
  bounds(p) {
    return [Math.min(p.x0, p.x1) - 2, Math.min(p.y0, p.y1) - 4, Math.max(p.x0, p.x1) + 2, Math.max(p.y0, p.y1) + (p.depth ?? 30) + 2];
  },
  paint(c: PaintCtx, p) {
    const b = c.buf;
    const n = Math.max(1, Math.round(Math.abs(p.y1 - p.y0) / 11));
    const run = (p.x1 - p.x0) / n, rise = (p.y1 - p.y0) / n;
    const depth = p.depth ?? 30;
    for (let i = 0; i < n; i++) {
      const sx0 = p.x0 + run * i, sx1 = sx0 + run;
      const sy = p.y0 + rise * (i + 1);
      const X0 = Math.round(c.X(Math.min(sx0, sx1))), X1 = Math.round(c.X(Math.max(sx0, sx1)));
      const Y0 = Math.round(c.Y(sy)), Y1 = Math.round(c.Y(sy + depth));
      for (let y = Y0; y < Y1; y++) {
        for (let x = X0; x < X1; x++) {
          const top = y === Y0, side = x === X0 || x === X1 - 1;
          const gn = vnoise(c.lx(x + 0.5) / 5, c.ly(y + 0.5) / 4, c.seed + i * 7);
          const t = top ? 0.12 : side ? 0.86 : clamp(0.32 + 0.38 * ((y - Y0) / Math.max(1, Y1 - Y0)) + (0.5 - gn) * 0.16, 0.12, 0.92);
          b.set(x, y, tone(P.stone, t, x, y, 0.14));
        }
      }
    }
  },
});

/** Still water in cross-section on the play plane (seen at the wide levels, under the lake's surface). */
export interface WaterBodyP {
  w: number;
  /** Depth to the bed, px. */
  depth: number;
}

export const waterBody = definePainter<WaterBodyP>("waterBody", {
  bounds(p) {
    return [0, 0, p.w, p.depth];
  },
  paint(c, p) {
    const b = c.buf, seed = c.seed;
    const X0 = Math.max(b.ox, Math.floor(c.X(0))), X1 = Math.min(b.x1, Math.ceil(c.X(p.w)));
    const Y0 = Math.max(b.oy, Math.floor(c.Y(0))), Y1 = Math.min(b.y1, Math.ceil(c.Y(p.depth)));
    if (X0 >= X1 || Y0 >= Y1) return;
    for (let y = Y0; y < Y1; y++) {
      const ly = c.ly(y + 0.5);
      const frac = clamp(ly / Math.max(1, p.depth), 0, 1);
      // Smooth deep jade-teal lagoon body with organic horizontal current ripples (zero Bayer stripes)
      const base = ly < 1.8 ? 0.24 : 0.42 + 0.52 * Math.pow(frac, 0.85);
      for (let x = X0; x < X1; x++) {
        const lx = c.lx(x + 0.5);
        const rip = (vnoise(lx / 32, ly / 4.2, seed + 7) - 0.5) * 0.16 + (vnoise(lx / 12, ly / 2.6, seed + 13) - 0.5) * 0.08;
        const t = clamp(base + rip * (1 - frac * 0.45), 0.16, 0.96);
        b.set(x, y, tone(P.jade, t, x, y, 0.12));
      }
    }
  },
});
