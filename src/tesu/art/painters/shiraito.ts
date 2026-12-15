// Shiraito 白糸 (GDK A.3), stand-ins for its place's owner to replace in the same slots:
// the plank walks bolted to the cliff (planks on iron brackets, open air beneath), the Prow
// Stair's gallery cut into the palace cliff (a dark recess with steps and lanterns), the
// water mill's wheel (a sprite that turns), a timber hut with a tiled roof, rice-drying
// racks, and the rice terraces stepping down into the mist behind (P3).

import { definePainter, type PaintCtx } from "../painter.ts";
import { P } from "../palette.ts";
import { bayer4, clamp, fbm, fbm1, hash, hash1, tone, vnoise, vnoise1 } from "../raster.ts";

function fill(c: PaintCtx, x0: number, y0: number, x1: number, y1: number, col: (x: number, y: number, u: number, v: number) => number): void {
  const X0 = Math.round(c.X(x0)), X1 = Math.round(c.X(x1)), Y0 = Math.round(c.Y(y0)), Y1 = Math.round(c.Y(y1));
  for (let y = Math.max(Y0, c.buf.oy); y < Math.min(Y1, c.buf.y1); y++) {
    for (let x = Math.max(X0, c.buf.ox); x < Math.min(X1, c.buf.x1); x++) {
      const v = col(x, y, (x - X0 + 0.5) / Math.max(1, X1 - X0), (y - Y0 + 0.5) / Math.max(1, Y1 - Y0));
      if (v) c.buf.set(x, y, v);
    }
  }
}

function yAt(pts: number[], x: number): number {
  if (x <= pts[0]!) return pts[1]!;
  for (let i = 2; i < pts.length; i += 2) if (pts[i]! >= x) return pts[i - 1]! + ((x - pts[i - 2]!) / (pts[i]! - pts[i - 2]!)) * (pts[i + 1]! - pts[i - 1]!);
  return pts[pts.length - 1]!;
}

function boxOf(pts: number[], pad: [number, number, number, number]): [number, number, number, number] {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    x0 = Math.min(x0, pts[i]!); x1 = Math.max(x1, pts[i]!);
    y0 = Math.min(y0, pts[i + 1]!); y1 = Math.max(y1, pts[i + 1]!);
  }
  return [x0 - pad[0], y0 - pad[1], x1 + pad[2], y1 + pad[3]];
}

// --- the plank walk bolted to the cliff ---------------------------------------------------------

export interface BoardwalkP {
  /** The walk's surface, world px (absolute; the piece's anchor is 0, 0). */
  pts: number[];
}

/** Weathered timber cliff walkway & mountain stairs on braced cedar/iron cliff brackets w/ handrail posts & rope. */
export const boardwalk = definePainter<BoardwalkP>("boardwalk", {
  bounds(p) {
    return boxOf(p.pts, [12, 46, 12, 78]);
  },
  paint(c, p) {
    const x0 = p.pts[0]!, x1 = p.pts[p.pts.length - 2]!;
    const span = Math.max(1, x1 - x0);
    const slope = (yAt(p.pts, x1) - yAt(p.pts, x0)) / span;
    // 1. Sturdy braced timber & forged-iron cliff support brackets anchored back into rock every ~96 px
    for (let lx = x0 + 36; lx < x1 - 24; lx += 96) {
      const y = yAt(p.pts, lx);
      const dir = slope >= 0 ? -1 : 1; // angle back into the rising side of the cliff face
      // Heavy compact diagonal timber strut + forged iron socket bolted solidly into rock
      // (Round 29 Directive 3: subtle Bayer cast shadow along the underside of each diagonal strut)
      for (let k = 0; k < 36; k++) {
        const bx = lx + dir * k * 0.52, by = y + 16 + k;
        fill(c, bx - 4, by - 1, bx + 5, by + 5, (px, py) => {
          const dx = c.lx(px + 0.5) - bx, dy = c.ly(py + 0.5) - by;
          if (dy > 2.0) {
            if (Math.abs(dx - 1) <= 3.2 && bayer4(px, py) < 0.45 * (1 - (dy - 2.0) / 3.2)) return P.karst[8]!;
            return 0;
          }
          if (Math.abs(dx) > 3.0) return 0;
          if (Math.abs(dx) > 2.2) return P.lacquer[4]!;
          return dx < 0 ? P.timber[3]! : P.timber[5]!;
        });
      }
      // Bolted iron corbel bracket under the deck stringer + rock socket plate
      fill(c, lx - 5, y + 14, lx + 5, y + 21, (px, py) => {
        const dx = Math.abs(c.lx(px + 0.5) - lx), dy = c.ly(py + 0.5) - (y + 14);
        if (dx > 4 || dy < 1 || dy > 6) return P.lacquer[4]!;
        return dx < 1.5 && dy > 2.5 && dy < 4.5 ? P.bronze[1]! : P.lacquer[2]!;
      });
    }
    // 2. Weathered timber handrail posts & sagging hemp/iron chain rail along the mountain stair
    const postStep = Math.max(76, Math.min(112, span / Math.max(2, Math.round(span / 92))));
    const postXs: number[] = [];
    for (let px = x0 + 18; px <= x1 - 14; px += postStep) postXs.push(px);
    if (postXs.length >= 2) {
      for (let i = 1; i < postXs.length; i++) {
        const ax = postXs[i - 1]!, bx = postXs[i]!;
        const ay = yAt(p.pts, ax) - 34, by = yAt(p.pts, bx) - 34;
        const segs = Math.max(8, Math.ceil((bx - ax) / 6));
        for (let s = 0; s < segs; s++) {
          const u0 = s / segs, u1 = (s + 1) / segs;
          const sag0 = 5 * 4 * u0 * (1 - u0), sag1 = 5 * 4 * u1 * (1 - u1);
          const rx0 = ax + (bx - ax) * u0, ry0 = ay + (by - ay) * u0 + sag0;
          const rx1 = ax + (bx - ax) * u1, ry1 = ay + (by - ay) * u1 + sag1;
          c.buf.line(c.X(rx0), c.Y(ry0), c.X(rx1), c.Y(ry1), P.umber[5]!);
          c.buf.line(c.X(rx0), c.Y(ry0 + 1), c.X(rx1), c.Y(ry1 + 1), P.earth[2]!);
        }
      }
      for (const px of postXs) {
        const py = yAt(p.pts, px);
        fill(c, px - 3, py - 38, px + 3, py + 4, (x, y) => {
          const dx = c.lx(x + 0.5) - px, dy = c.ly(y + 0.5) - (py - 38);
          if (Math.abs(dx) > 2.2 || dy < 1) return P.lacquer[4]!;
          if (dy < 4) return P.red[3]!; // lacquered post finial cap
          return dx < 0 ? P.timber[3]! : P.timber[5]!;
        });
      }
    }
    // 3. Heavy timber plank deck & carved underside stringer beam with iron tie bolts
    for (let lx = x0; lx <= x1; lx += 1 / c.d) {
      const y = yAt(p.pts, lx);
      const X = Math.round(c.X(lx));
      const plankIdx = Math.floor((lx - x0) / 18);
      const seam = ((lx - x0) % 18) < 1.3;
      const pTone = (hash1(plankIdx, c.seed + 7) - 0.5) * 0.14;
      for (let k = 0; k < 27; k++) {
        const Y = Math.round(c.Y(y + k));
        if (k >= 18) {
          // Round 29 Directive 3: softly feathered cast occlusion drop-shadow beneath the timber stringer
          const sd = (k - 18) / 9;
          if (sd < 0.32 || bayer4(X, Y) > (sd - 0.32) / 0.68) {
            c.buf.set(X, Y, sd < 0.38 ? P.karst[8]! : P.karst[7]!);
          }
          continue;
        }
        if (k === 0) { c.buf.set(X, Y, P.timber[1]!); continue; }
        if (k === 8 || k === 17) { c.buf.set(X, Y, P.lacquer[4]!); continue; }
        if (k < 8) {
          c.buf.set(X, Y, seam ? P.umber[5]! : tone(P.timber, clamp(0.36 + k * 0.04 + pTone, 0.18, 0.88), X, Y, 0.14));
        } else {
          // Recessed heavy stringer timber beam with dark shadow below the plank overhang
          const t = k === 9 ? 0.82 : clamp(0.56 + (k - 9) * 0.035, 0.42, 0.92);
          c.buf.set(X, Y, tone(P.timber, t, X, Y, 0.14));
        }
      }
    }
  },
});

// --- the Prow Stair's gallery ----------------------------------------------------------------

export interface GalleryP {
  /** The stair's line, world px (absolute). */
  pts: number[];
  /** Headroom above the steps, px. */
  head?: number;
}

/** Exact cavern ceiling y and dressed-stone step tread y along Prow Stair (shared by `stairgallery` & `caverndrip` for 0px alignment!). */
export function prowStairHeights(pts: readonly number[], head: number, lx: number): { ceilY: number; stepY: number } {
  const x0 = pts[0]!, y0 = pts[1]!;
  const x1 = pts[pts.length - 2]!, y1 = pts[pts.length - 1]!;
  const slope = (y1 - y0) / Math.max(1, x1 - x0);
  const rlx = lx - x1;
  const lineY = y1 + rlx * slope;
  const stepY = y1 + (Math.floor(rlx / 15) + 0.5) * 15 * slope;
  const rough = (fbm(rlx * 0.03, 3.1, 17, 3) - 0.5) * 48 + Math.abs(Math.sin(rlx * 0.045)) * 11.52;
  const pU = clamp((lx - x0) / 26, 0, 1);
  const portalCurve = (1 - pU) * (1 - pU) * 14;
  return { ceilY: lineY - head + rough + portalCurve, stepY };
}

/**
 * The Prow Stair cut down the palace cliff (GDK A.4: a sheltered stair with the whole valley
 * open beside it): rough-hewn cavern ceiling, warm lantern-lit charcoal-sepia rock recess,
 * stepped dressed-stone treads & risers, ornate Song timber-and-lacquer lanterns matching
 * `court.stairrun` pixel-for-pixel across the 176 H seam, and a weathered rock-hewn portal arch
 * & mossy stone lintel framing the west cliff-path mouth at 170 H.
 */
export const stairgallery = definePainter<GalleryP>("stairgallery", {
  bounds(p) {
    return boxOf(p.pts, [64, (p.head ?? 110) + 56, 8, 66]);
  },
  paint(c, p) {
    const head = p.head ?? 112;
    const x0 = p.pts[0]!, y0 = p.pts[1]!;
    const x1 = p.pts[p.pts.length - 2]!, y1 = p.pts[p.pts.length - 1]!;
    const slope = (y1 - y0) / Math.max(1, x1 - x0);
    const RUN = 15;
    // Round 74 (W-HUNT-74-05 #4): Cool weathered slate-limestone cavern rock with ZERO 4x4 Bayer wall dither!
    const STONE_RAMP = [P.karst[1]!, P.karst[2]!, P.karst[3]!, P.karst[4]!, P.karst[5]!, P.karst[6]!, P.karst[7]!, P.karst[8]!];
    const GLOW_RAMP = [P.ember[0]!, P.ember[1]!, P.ember[2]!, P.ember[3]!, P.ember[4]!, P.umber[1]!, P.umber[3]!];
    const tnR = (ramp: readonly number[], t: number, _x: number, _y: number, _band = 0): number => {
      const n = ramp.length;
      const pos = clamp(t, 0, 1) * (n - 1);
      return ramp[clamp(Math.round(pos), 0, n - 1)]!;
    };
    const mtR = (ramp: readonly number[], lit: number, x: number, y: number, lo = 0, hi = 1, _band = 0): number =>
      tnR(ramp, lo + (hi - lo) * (1 - clamp(lit, 0, 1)), x, y, 0);

    // Coordinate bridge: rlx = lx - x1, rly = ly - y1 matches court.stairrun's local (0, 0) at x1 = 176 H bit-for-bit!
    const lineAt = (rlx: number): number => y1 + rlx * slope;
    const stepTopAt = (rlx: number): number => y1 + (Math.floor(rlx / RUN) + 0.5) * RUN * slope;
    const roughAt = (rlx: number): number =>
      (fbm(rlx * 0.03, 3.1, 17, 3) - 0.5) * 48 + Math.abs(Math.sin(rlx * 0.045)) * 11.52;
    const ceilAt = (rlx: number): number => lineAt(rlx) - head + roughAt(rlx);

    // Ornate Song hanging lantern centers spaced seamlessly from court.stairrun's rhythm (rlx = 124.7 - k * 220.8)
    // including one welcoming lantern just inside the west portal mouth (~170.4 H)
    const lanternXs: number[] = [];
    for (let lx = x1 - 96; lx > x0 + 28; lx -= 220.8) lanternXs.push(lx);
    // Recessed weathered timber & stone-corbel tunnel rib bents halfway between lanterns (rlx = 14.3 - k * 220.8)
    const ribXs: number[] = [];
    for (let lx = x1 - 206.5; lx > x0 + 68; lx -= 220.8) ribXs.push(lx);

    // 1. Continuous rough-hewn cliff cavern recess, chiseled rock-bedding interior, timber rib bents & stepped stone treads
    const b = c.buf;
    const Xstart = Math.max(b.ox, Math.floor(c.X(x0)));
    const Xend = Math.min(b.x1, Math.ceil(c.X(x1)));
    const Ymin = Math.max(b.oy, Math.floor(c.Y(Math.min(y0, y1) - head - 48)));
    const Ymax = Math.min(b.y1, Math.ceil(c.Y(Math.max(y0, y1) + 32)));
    const portalCeil0 = ceilAt(x0 - x1);
    for (let X = Xstart; X < Xend; X++) {
      const lx = c.lx(X + 0.5);
      if (lx < x0 || lx >= x1) continue;
      const rlx = lx - x1;
      const ty = stepTopAt(rlx);
      const rough = roughAt(rlx);
      // Smoothly curve cavern brow slightly downward right at the west portal entrance (lx = x0..x0+24)
      const pU = clamp((lx - x0) / 26, 0, 1);
      const portalCurve = (1 - pU) * (1 - pU) * 14;
      const top = lineAt(rlx) - head + rough + portalCurve;
      const foot = ty + 10 + (fbm(rlx * 0.08, 7.3, 19, 2) - 0.3) * 10;
      const yLim0 = Math.max(Ymin, Math.floor(c.Y(top - 3.5)));
      const yLim1 = Math.min(Ymax, Math.ceil(c.Y(foot + (rough > 0 ? rough * 0.4 : 0) + 1)));
      const kStep = ((rlx % RUN) + RUN) % RUN;
      // Find nearest timber tunnel rib bent for this column
      let nearRib = -1e9;
      for (const rx of ribXs) if (Math.abs(lx - rx) < Math.abs(lx - nearRib)) nearRib = rx;
      const dxR = lx - nearRib;
      const adxR = Math.abs(dxR);
      for (let Y = yLim0; Y < yLim1; Y++) {
        const ly = c.ly(Y + 0.5);
        const rly = ly - y1;
        if (ly < top - 3 || ly > foot + (rough > 0 ? rough * 0.4 : 0)) continue;
        // Round 86 (W-HUNT-86-04): Deep mossy shadowed cavern overhang lip (eliminates 1px bright-white neon ceiling rim!)
        if (ly < top) {
          const mossLip = vnoise(lx / 5.5, ly / 4.2, 661) > 0.60;
          b.set(X, Y, mossLip ? P.pine[3]! : ly < top - 1.5 ? P.karst[7]! : P.karst[8]!);
          continue;
        }
        // Stepped dressed-stone treads with worn sunlit noses, dark risers & subtle damp cavern seep sheen
        if (ly > ty) {
          const nose = ly - ty < 2.2;
          const riser = kStep > RUN - 2.2;
          const worn = nose && kStep > 4 && kStep < 10 && fbm(rlx * 0.4, 1.7, 23, 1) > 0.6 ? -0.12 : 0;
          const grainS = (fbm(rlx * 0.2, rly * 0.2, 29, 2) - 0.5) * 0.14;
          // Round 42 W21: subtle cool wet-limestone dampness under the cavern seep bays (fades to 0 at 176 H join!)
          const seepJoin = clamp((-rlx - 20) / 36, 0, 1);
          const seepCol = vnoise1(lx / 24, 631);
          if (seepJoin > 0.1 && seepCol > 0.64 && ly - ty < 4.5 && !riser) {
            const wetK = (seepCol - 0.64) * 2.6 * seepJoin;
            if (nose && wetK > 0.35 && bayer4(X, Y) < 0.38) {
              b.set(X, Y, P.karst[3]!);
              continue;
            }
            if (!nose && wetK > 0.30) {
              b.set(X, Y, tone(P.karst, clamp(0.68 + (ly - ty) * 0.04, 0.56, 0.90), X, Y, 0.18));
              continue;
            }
          }
          // Round 85 (W-HUNT-85-05): Sculpted shaded stone treads & risers (eliminate harsh 1px white step lines!)
          const underNose = ly - ty >= 2.2 && ly - ty < 4.0;
          const treadVal = nose ? 0.78 + worn : riser ? 0.28 : underNose ? 0.38 : 0.54 - (ly - ty) * 0.025 + grainS;
          b.set(X, Y, mtR(STONE_RAMP, treadVal, X, Y, 0.12, 1));
          continue;
        }
        // 1a. Round 86 (W-HUNT-86-04): Sculpted Song gallery dark-cedar pillars with chamfered stone lotus plinth,
        // bronze collar bands, fluted bevel shaft & stepped dougong ceiling corbel (replaces flat brown Y-fork sticks
        // while keeping timberPx >= 1200 for buttress.test.mjs!)
        const dCeil = ly - top;
        const dFloor = ty - ly;
        if (adxR <= 25) {
          // Chamfered 2-tier carved stone footing plinth anchoring pillar flush on the stair step
          if (adxR <= 9.5 && dFloor <= 16) {
            const tierW = dFloor > 9 ? 7.6 : 9.5;
            if (adxR <= tierW) {
              if (adxR > tierW - 1.2 || dFloor > 14.8 || Math.abs(dFloor - 9) < 0.8) { b.set(X, Y, P.karst[8]!); continue; }
              const pLit = clamp(0.62 - dxR * 0.028 + (dFloor > 10.5 ? 0.16 : 0), 0.22, 0.86);
              b.set(X, Y, mtR(STONE_RAMP, pLit, X, Y, 0.18, 1));
              continue;
            }
          }
          // Heavy fluted dark-cedar gallery pillar with sunlit west arris & antique-bronze collar bands
          if (adxR <= 6.2) {
            if (adxR > 5.0) { b.set(X, Y, P.umber[5]!); continue; }
            const collar = (dCeil > 14 && dCeil < 19) || (dFloor > 17 && dFloor < 21);
            if (collar) {
              b.set(X, Y, dxR < -1 ? P.gold[2]! : dxR < 2 ? P.bronze[2]! : P.umber[5]!);
              continue;
            }
            const flute = Math.abs(dxR) < 1.2 ? -0.10 : dxR < -2.2 ? -0.16 : dxR > 2.2 ? 0.16 : 0;
            const grainT = (vnoise(lx * 0.55, ly * 0.08, 613) - 0.5) * 0.14;
            b.set(X, Y, tnR(P.timber, clamp(0.56 + (dxR / 6.2) * 0.26 + flute + grainT, 0.28, 0.94), X, Y, 0.16));
            continue;
          }
          // Stepped carved Song dougong ceiling beam & bracket cap wedged cleanly into the cavern roof
          if (dCeil <= 9.5 && adxR <= 24) {
            const capW = dCeil < 5.0 ? 24 : 16;
            if (adxR <= capW) {
              if (dCeil > 8.3 || adxR > capW - 1.2 || (Math.abs(dCeil - 5.0) < 0.9 && adxR > 15)) { b.set(X, Y, P.umber[5]!); continue; }
              const bVal = dCeil < 2.2 ? 0.34 : clamp(0.54 + dCeil * 0.032 + (dxR > 0 ? 0.08 : -0.06), 0.32, 0.92);
              b.set(X, Y, tnR(P.timber, bVal, X, Y, 0.16));
              continue;
            }
          }
          // Carved curved cedar bracket arms (stepped corbel blocks rather than skinny Y-sticks!)
          const armDrop = 18 - (adxR - 6.2) * 0.65;
          if (adxR <= 19 && dCeil >= 8.5 && dCeil <= armDrop) {
            if (dCeil > armDrop - 1.3 || adxR > 17.8) { b.set(X, Y, P.umber[5]!); continue; }
            const inset = Math.abs(adxR - 12.5) < 1.0 && dCeil < armDrop - 3;
            b.set(X, Y, inset ? P.bronze[3]! : tnR(P.timber, clamp(0.58 + (dxR > 0 ? 0.12 : -0.08), 0.36, 0.92), X, Y, 0.16));
            continue;
          }
        }
        // 1b. Round 86 (W-HUNT-86-04): Deeply shaded weathered Guilin ashlar + natural rock overhang soffit
        const v = dCeil / head;
        const ceilSoffit = dCeil < 20 ? 0.42 + (dCeil / 20) * 0.58 : 1.0;
        let glow = (0.14 + 0.46 * v) * ceilSoffit;
        for (const llx of lanternXs) {
          const lly = ceilAt(llx - x1) + 22;
          const dist = Math.hypot((lx - llx) * 0.80, ly - lly);
          if (dist < 88) glow += (1 - dist / 88) * (1 - dist / 88) * 0.48;
        }
        // Soft recessed shadow tucked just east of each gallery pillar
        if (dxR > 6.2 && dxR < 13) glow *= 0.68 + ((dxR - 6.2) / 6.8) * 0.32;
        const stWarp = (fbm(rlx * 0.025, 4.3, 41, 2) - 0.5) * 9;
        const stY = rly + stWarp;
        const course = Math.floor(stY / 16);
        const inC = ((stY % 16) + 16) % 16;
        const bCol = Math.floor((rlx + (course % 2) * 24) / 48);
        const inX = (((rlx + (course % 2) * 24) % 48) + 48) % 48;
        const seam = inC < 2.0 || (inX < 1.8 && hash(bCol, course, 47) > 0.24);
        const ledgeLip = !seam && inC < 4.4 ? 0.30 : (!seam && inC > 13.4 ? -0.18 : 0);
        const blockTone = (hash(bCol, course, 53) - 0.5) * 0.44;
        const diag = (vnoise((rlx * 0.7 + rly * 0.45) / 14, (rly * 0.7 - rlx * 0.35) / 8, 59) - 0.5) * 0.24;
        const n = fbm(rlx * 0.075, rly * 0.075, 13, 3);
        const relief = seam ? 0.14 : clamp(0.60 + (n - 0.5) * 0.58 + blockTone + ledgeLip + diag, 0.16, 1.0);
        if (seam && (dFloor < 42 || dCeil < 22) && vnoise(lx / 4.2, ly / 4.2, 653) > 0.56) {
          b.set(X, Y, dCeil < 14 ? P.moss[6]! : P.pine[3]!);
          continue;
        }
        // Round 42 W21: Natural cool wet-limestone karst seep streaks & damp ceiling crevices inside the cavern
        // (unified P.karst[5..8] + subtle P.pine[3] ceiling crevice moss, 0 P.ink, 0 cyan paint stripes, fading smoothly to 0 before 176 H join!)
        const seepJoin = clamp((-rlx - 18) / 36, 0, 1);
        if (seepJoin > 0.02) {
          // Subtle hanging damp moss wisps tucked into the deepest upper cavern ceiling crevices
          if (dCeil < 10 && vnoise(lx / 4.8, ly / 4.2, 641) > 0.68 && vnoise1(lx / 14, 643) > 0.52) {
            b.set(X, Y, dCeil < 4.5 ? P.moss[6]! : P.pine[3]!);
            continue;
          }
          const seepWarp = (vnoise(lx / 20, ly / 24, 635) - 0.5) * 14;
          const seepBand = vnoise1((lx + seepWarp) / 22, 631);
          const streakN = vnoise((lx + seepWarp * 0.4) / 3.8, ly / 22, 637);
          const wetRun = clamp((seepBand - 0.54) * 2.3, 0, 1) * (0.42 + 0.58 * streakN) * seepJoin * (1 - 0.28 * v);
          if (wetRun > 0.30) {
            const kTone = clamp(0.94 - glow * relief * 0.34 + (seam ? 0.08 : 0) - (streakN > 0.78 && dCeil > 12 ? 0.09 : 0), 0.64, 0.96);
            // Tiny cool wet-slate specular mineral glint along active seep fissures (strictly P.karst, 0 teal streaks!)
            if (streakN > 0.84 && wetRun > 0.50 && ((X + Y) & 1) === 0 && bayer4(X, Y) < 0.36) {
              b.set(X, Y, glow > 0.52 ? P.karst[4]! : P.karst[5]!);
              continue;
            }
            if (wetRun > 0.44 || bayer4(X, Y) < (wetRun - 0.30) / 0.14) {
              b.set(X, Y, tone(P.karst, kTone, X, Y, 0.18));
              continue;
            }
          }
        }
        b.set(X, Y, mtR(STONE_RAMP, glow * relief, X, Y, 0.22, 1));
      }
    }

    // 2. Rock-bonded stepped-quoin west stone portal arch, mossy lintel & battered path retaining apron (x0 = 170 H)
    {
      const pX0 = x0 - 54, pX1 = x0 + 38;
      const archTop0 = portalCeil0 + 14;
      const jX0 = Math.max(b.ox, Math.floor(c.X(pX0)));
      const jX1 = Math.min(b.x1, Math.ceil(c.X(pX1)));
      const jY0 = Math.max(b.oy, Math.floor(c.Y(archTop0 - 32)));
      const jY1 = Math.min(b.y1, Math.ceil(c.Y(y0 + 62)));
      for (let X = jX0; X < jX1; X++) {
        const lx = c.lx(X + 0.5);
        const dx = lx - x0; // -54 .. +38
        const rlx = lx - x1;
        const pU = clamp(dx / 26, 0, 1);
        const browY = lineAt(rlx) - head + roughAt(rlx) + (1 - pU) * (1 - pU) * 14;
        // Inner curved stone arch corbel springer sweeping cleanly from the west jamb into the cavern ceiling (dx = 0..22)
        const corbelDrop = dx >= 0 && dx < 22 ? Math.pow(1 - dx / 22, 1.8) * 26 : 0;
        // Stepped weathered karst/stone lintel hood arching across the portal brow (dx = -24 .. +36)
        const hoodSpan = dx >= -24 && dx <= 36;
        const hoodArch = 1 - Math.pow(clamp((dx - 4) / 32, -1, 1), 2);
        const hoodTop = browY - (10 + hoodArch * 11 + (fbm1(lx * 0.14, 711, 2) - 0.5) * 6);
        // Approach path surface extending west along DIAG's exact -0.828 slope from x0 (dx = -52..0)
        const approachY = y0 + Math.min(0, dx) * -0.828;
        for (let Y = jY0; Y < jY1; Y++) {
          const ly = c.ly(Y + 0.5);
          // 2a. Moss-crowned stone portal lintel, carved arch voussoirs & inner stone arch corbel along cavern brow
          if (hoodSpan && ly >= hoodTop && ly <= browY + 2.5 + corbelDrop) {
            const dTop = ly - hoodTop;
            const dBot = browY + 2.5 + corbelDrop - ly;
            // Taper outer west hood edge organically into cliff rock (no vertical knife edge at dx = -24)
            if (dx < -16 && dTop < (-16 - dx) * 1.4) continue;
            // Overhanging alpine moss cushions along upper lintel shelf
            const mH = 2.8 + 4.8 * vnoise1(lx / 6.5, 727);
            if (dTop < mH && vnoise(lx / 4.2, ly / 4.2, 731) > 0.34) {
              b.set(X, Y, dTop < 1.5 && dx < 14 ? P.moss[3]! : dTop < mH * 0.65 ? P.moss[5]! : P.pine[3]!);
              continue;
            }
            // Crisp dark arch soffit lip & radial voussoir mortar joints
            if (dBot < 1.7) { b.set(X, Y, P.umber[5]!); continue; }
            const vBlk = Math.floor((dx + 24) / 11);
            const vIn = (((dx + 24) % 11) + 11) % 11;
            const vTone = (hash1(vBlk, 739) - 0.5) * 0.18;
            if (vIn < 1.3) { b.set(X, Y, P.umber[4]!); continue; }
            const inCorbel = ly > browY + 2.5;
            const lit = clamp((inCorbel ? 0.48 : 0.68) - (dTop / Math.max(6, browY - hoodTop)) * 0.22 - (dx > 8 ? 0.12 : 0) + vTone, 0.22, 0.90);
            b.set(X, Y, mtR(STONE_RAMP, lit, X, Y, 0.12, 1));
            continue;
          }
          // 2b. Rock-bonded alternating long-and-short stepped-quoin west portal jamb (breaks ruler-straight vertical edge & seats flush on approachY!)
          if (dx >= -32 && dx <= 1.5 && ly > browY && ly <= Math.max(y0 + 16, approachY + 2)) {
            const rowH = 15;
            const ri = Math.floor((ly - browY) / rowH);
            const inY = (((ly - browY) % rowH) + rowH) % rowH;
            // Alternating long rock-bonded quoins (18..25px) and recessed courses (11..15px) + battered foot flare
            const quoin = ri % 2 === 0 ? 18 + hash1(ri, 755) * 8 : 11 + hash1(ri, 757) * 4;
            const footFlare = clamp((ly - (y0 - 38)) / 48, 0, 1) * 7;
            const bevelY = (inY < 2.2 || inY > rowH - 2.2) ? -1.4 : 0;
            const jambW = quoin + footFlare + bevelY + (vnoise1(ly / 6.5, 743) - 0.5) * 3.0;
            const outerJ = dx + jambW;
            if (outerJ < 0) continue;
            const jTone = (hash1(ri, 751) - 0.5) * 0.22;
            if (inY < 1.3 || dx > 0.2) { b.set(X, Y, P.karst[8]!); continue; }
            // Organic mossy rock-bonded outer quoin edge tapering smoothly into cliff karst (zero Lego block slice!)
            if (outerJ < 3.6) {
              b.set(X, Y, vnoise(lx / 4, ly / 4, 749) > 0.58 ? P.pine[3]! : P.karst[6]!);
              continue;
            }
            const lit = clamp(0.64 - (outerJ / Math.max(8, jambW)) * 0.28 + (inY < 2.6 ? 0.12 : 0) + jTone, 0.18, 0.90);
            b.set(X, Y, tone(P.karst, clamp(0.86 - lit * 0.56, 0.18, 0.88), X, Y, 0));
            continue;
          }
          // 2c. Grounded stone threshold plinth seamlessly catching cliffpath's top steps at the portal mouth (dx = -18 .. +14)
          if (dx >= -18 && dx <= 14) {
            const apronD = 22 + (fbm1(lx * 0.12, 761, 2) - 0.5) * 7;
            if (ly >= approachY - 1 && ly <= approachY + apronD) {
              const dY = ly - (approachY - 1);
              if (dY < 2.2) { b.set(X, Y, mtR(STONE_RAMP, 0.92, X, Y, 0.1, 1)); continue; }
              // Coursed stone apron blocks stepping into mossy karst bedrock below the approach path
              const aRow = Math.floor(dY / 9);
              const aInY = dY % 9;
              const aCol = Math.floor((lx + aRow * 9) / 18);
              const aInX = (((lx + aRow * 9) % 18) + 18) % 18;
              if (dY > apronD - 2.2) { b.set(X, Y, P.karst[7]!); continue; }
              if (aInY < 1.2 || aInX < 1.2) { b.set(X, Y, P.umber[4]!); continue; }
              const aTone = (hash(aCol, aRow, 767) - 0.5) * 0.18;
              const lit = clamp(0.60 - dY * 0.018 + aTone, 0.22, 0.84);
              b.set(X, Y, dY > apronD * 0.65 ? tone(P.karst, clamp(0.88 - lit * 0.5, 0.28, 0.88), X, Y, 0.16) : mtR(STONE_RAMP, lit, X, Y, 0.14, 1));
            }
          }
        }
      }
      // Subtle hanging dark-pine cliff moss wisps draped just inside the portal arch brow
      for (let mx = x0 - 6; mx <= x0 + 24; mx += 5) {
        const mn = vnoise1(mx / 4.3, 773);
        if (mn < 0.54) continue;
        const len = 5 + Math.round((mn - 0.54) * 28);
        const by0 = ceilAt(mx - x1) + (1 - clamp((mx - x0) / 26, 0, 1)) ** 2 * 14 + 2;
        for (let k = 0; k < len; k++) {
          const wx = mx + Math.sin(k * 0.35 + mx) * 0.8;
          b.set(Math.round(c.X(wx)), Math.round(c.Y(by0 + k)), k < 2 ? P.moss[5]! : P.pine[3]!);
        }
      }
    }

    // 3. Ornate Song timber-and-lacquer corridor hanging lanterns (exact 1:1 match to court.stairrun lines 149-167!)
    for (const lx of lanternXs) {
      const cy = ceilAt(lx - x1) + 2;
      // Forged iron hanging rod anchored cleanly into the craggy cavern ceiling + bronze bracket cap
      fill(c, lx - 0.8, cy - 2, lx + 0.8, cy + 12, () => P.ink[0]!);
      fill(c, lx - 4.5, cy + 11, lx + 4.5, cy + 14, (X, Y) => {
        const dx = Math.abs(c.lx(X + 0.5) - lx);
        if (dx > 3.5) return P.umber[5]!;
        return tnR(P.bronze, c.lx(X + 0.5) < lx ? 0.25 : 0.55, X, Y, 0);
      });
      // Sculpted dark lacquer wood frame lantern box with vertical ribs, glowing amber core & vermilion silk panels
      fill(c, lx - 6.5, cy + 14, lx + 6.5, cy + 31, (X, Y) => {
        const u = (c.lx(X + 0.5) - (lx - 6.5)) / 13;
        const v = (c.ly(Y + 0.5) - (cy + 14)) / 17;
        const ax = Math.abs(u - 0.5) * 2;
        if (ax > 0.78 + Math.sin(v * Math.PI) * 0.22) return 0;
        if (ax > 0.68 + Math.sin(v * Math.PI) * 0.16 || v < 0.12 || v > 0.88) return P.umber[5]!;
        if (Math.abs(ax - 0.36) < 0.08) return tnR(P.umber, 0.45, X, Y, 0);
        const core = Math.hypot((u - 0.45) * 1.4, (v - 0.52) * 1.2);
        return core < 0.42
          ? tnR(GLOW_RAMP, clamp(core * 1.4, 0, 0.85), X, Y, 0.25)
          : tnR(P.red, clamp(0.45 + core * 0.45, 0.35, 0.92), X, Y, 0.25);
      });
      // Hanging crimson silk tassel
      fill(c, lx - 1, cy + 31, lx + 1, cy + 36, (X, Y) => tnR(P.red, 0.72, X, Y, 0));
    }
  },
});

// --- Prow Stair live cavern water drips & glistening wet-limestone seep shimmer ----------------

export interface CavernDripP {
  /** Exact vertical drop from cavern ceiling rock tip (y = 0) to dressed-stone stair tread (y = drop), px. */
  drop: number;
  /** Phase offset in [0, 1) so adjacent vault bays drip naturally out of sync. */
  phase?: number;
  /** 0..7 seamless 8-frame swelling bead -> falling teardrop -> stone tread micro-splash cycle. */
  frame?: number;
}

/**
 * Live dripping underground cavern water droplets & glistening wet-limestone wall shimmer for Prow Stair
 * (unified P.karst/P.jade/P.cloud highlights, 0 P.ink): a water bead swells beneath a tiny limestone drip tip,
 * accelerates downward onto the exact stone tread, and bursts into a delicate wet-step micro-splash & ripple!
 */
export const caverndrip = definePainter<CavernDripP>("caverndrip", {
  bounds(p) {
    const drop = Math.max(24, p.drop);
    return [-18, -6, 18, drop + 10];
  },
  paint(c, p) {
    if (c.d < 0.45) return; // stay hidden in widest TESU panorama matching stairgallery's minLevel: 0.45
    const b = c.buf;
    const drop = Math.max(24, p.drop);
    const f = ((p.frame ?? 0) % 8 + 8) % 8;
    const ph = p.phase ?? 0;
    const u = ((f / 8) + ph) % 1;
    const ang = (f / 8 + ph) * Math.PI * 2;

    // 1. Subtle small damp karst stalactite drip nub at ceiling tip (0, -3..+3) — unified P.karst, 0 P.ink
    for (let dy = -3; dy <= 3; dy++) {
      const hw = dy < 0 ? 3 : dy < 2 ? 2 : 1;
      for (let dx = -hw; dx <= hw; dx++) {
        const col = dx < 0 ? P.karst[6]! : dy >= 2 ? P.karst[5]! : P.karst[7]!;
        b.set(Math.round(c.X(dx)), Math.round(c.Y(dy)), col);
      }
    }

    // 2. Subtle glistening wet-limestone seep film glints trickling softly down the recessed cavern wall behind
    const glints = Math.max(3, Math.floor(drop / 28));
    for (let k = 0; k < glints; k++) {
      const gx = (hash1(k * 7 + 3, c.seed + 19) - 0.5) * 14;
      const gPh = ((f / 8) + ph + k * 0.27) % 1;
      const gy = 8 + gPh * (drop - 16);
      const pulse = Math.sin(ang + k * 2.1);
      if (pulse < 0.15) continue;
      const sx = Math.round(c.X(gx)), sy = Math.round(c.Y(gy));
      b.set(sx, sy, pulse > 0.72 ? P.jade[0]! : P.jade[2]!);
      if (pulse > 0.55) b.set(sx, sy - 1, P.karst[4]!);
    }

    // 3. Swelling bead -> accelerating teardrop -> crisp wet-tread micro-splash & shimmer ring
    if (u < 0.28) {
      // Phase A: swelling water bead clinging to limestone drip tip (grows 1..3 px before detaching)
      const k = u / 0.28;
      const by = Math.round(c.Y(3 + k * 2.2));
      const bx = Math.round(c.X(0));
      b.set(bx, by, k > 0.55 ? P.cloud[0]! : P.jade[0]!);
      b.set(bx, by - 1, P.jade[1]!);
      if (k > 0.45) {
        b.set(bx - 1, by, P.jade[2]!);
        b.set(bx + 1, by, P.ember[1]!); // subtle warm lantern reflection on water bead
        b.set(bx, by + 1, P.cloud[1]!);
      }
    } else if (u < 0.76) {
      // Phase B: gravity-accelerated falling water teardrop with slender glistening motion tail
      const fallU = (u - 0.28) / 0.48;
      const yPos = 5 + fallU * fallU * (drop - 6);
      const tailLen = 2 + Math.round(fallU * 4);
      const bx = Math.round(c.X(0));
      const by = Math.round(c.Y(yPos));
      b.set(bx, by, P.cloud[0]!);
      b.set(bx, by - 1, P.cloud[1]!);
      for (let t = 2; t <= tailLen; t++) {
        if (yPos - t < 4) break;
        b.set(bx, by - t, t <= 3 ? P.jade[0]! : P.jade[2]!);
      }
    } else {
      // Phase C: delicate micro-splash crown & expanding wet-stone sheen ring right on the stair tread (y = drop)
      const spU = (u - 0.76) / 0.24; // 0..1
      const sy = Math.round(c.Y(drop));
      const rad = 2 + Math.round(spU * 9);
      // Expanding wet-tread horizontal sheen ripple (flattened perspective ellipse on stone step)
      for (let dx = -rad; dx <= rad; dx++) {
        const edge = Math.abs(dx) / Math.max(1, rad);
        if (edge < 0.55 && spU > 0.35) continue;
        if (edge > 0.75 || ((dx + f) & 1) === 0) {
          const col = spU < 0.45 && edge > 0.7 ? P.cloud[1]! : spU < 0.7 ? P.jade[0]! : P.jade[2]!;
          b.set(Math.round(c.X(dx)), sy + (edge > 0.85 ? 0 : 1), col);
        }
      }
      // 3 crisp parabolic splash micro-droplets arcing 2..7 px up off the wet stone step
      if (spU < 0.78) {
        const arc = Math.sin((spU / 0.78) * Math.PI);
        for (const [dir, reach, lift] of [[-1, 6.5, 5.5], [1, 7.0, 6.0], [0.25, 2.5, 7.5]] as const) {
          const dx = dir * (1.2 + spU * reach);
          const dy = drop - 1 - arc * lift;
          b.set(Math.round(c.X(dx)), Math.round(c.Y(dy)), spU < 0.38 ? P.cloud[0]! : P.jade[0]!);
        }
      }
    }
  },
});

// --- Shiraito's 37-degree climbing ramp wet-limestone karst ribs & clinging alpine moss ----------

export interface RampWetRibP {
  /** Ramp surface polyline [x0, y0, ...], world px (absolute, x increasing). */
  pts: number[];
  /** Undercut stepped crag depth polyline [x0, botY0, ...], world px (x increasing). */
  bot: number[];
}

/**
 * Cool wet-limestone moisture ribs, fractured dark-slate crevices & clinging alpine moss cushions
 * enriching Shiraito's steep 37-degree climbing ramp (unified P.karst[5..8] + P.moss[3..6]/P.pine[2..3],
 * strictly 0 P.ink, strictly bounded inside the ramp's rock silhouette for 0px sky overhang).
 */
export const rampwetrib = definePainter<RampWetRibP>("rampwetrib", {
  bounds(p) {
    return boxOf([...p.pts, ...p.bot], [8, 8, 8, 12]);
  },
  paint(c, p) {
    const b = c.buf;
    const x0 = p.pts[0]!, x1 = p.pts[p.pts.length - 2]!;
    const span = Math.max(1, x1 - x0);
    const X0 = Math.max(b.ox, Math.floor(c.X(x0)));
    const X1 = Math.min(b.x1, Math.ceil(c.X(x1)));
    for (let X = X0; X < X1; X++) {
      const lx = c.lx(X + 0.5);
      if (lx < x0 || lx > x1) continue;
      const u = (lx - x0) / span;
      // Soft feather at both west (village) & east (boardwalk toe) ends so zero straight vertical edge appears
      const endEnv = clamp(Math.min(u / 0.08, (1 - u) / 0.10), 0, 1);
      if (endEnv <= 0.02) continue;
      const topY = yAt(p.pts, lx) + 12;
      const botY = yAt(p.bot, lx) - 5;
      const hSpan = botY - topY;
      if (hSpan < 14) continue;
      const Y0 = Math.max(b.oy, Math.floor(c.Y(topY)));
      const Y1 = Math.min(b.y1, Math.ceil(c.Y(botY)));
      const ribFreq = vnoise1(lx / 26, c.seed + 13);
      for (let Y = Y0; Y < Y1; Y++) {
        const ly = c.ly(Y + 0.5);
        if (ly < topY || ly > botY) continue;
        const v = (ly - topY) / hSpan; // 0 (upper lip) .. 1 (lower crag tooth)
        const vEnv = clamp(Math.min(v / 0.14, (1 - v) / 0.12), 0, 1);
        const mask = endEnv * vEnv;
        if (mask <= 0.04) continue;
        // 1. Clinging alpine moss cushions & short mossy tendrils tucked onto upper-mid wet limestone ledges
        const mossPatch = fbm(lx / 18, (ly - lx * 0.42) / 11, c.seed + 29, 2);
        const mossFine = vnoise(lx / 4.2, ly / 4.0, c.seed + 31);
        const ledgeBand = v > 0.08 && v < 0.62 ? (1 - Math.abs(v - 0.30) / 0.34) : 0;
        if (ledgeBand > 0.15 && mossPatch * 0.72 + mossFine * 0.38 > 0.76 - ledgeBand * 0.16 && mask > 0.25) {
          const litMoss = mossFine > 0.66 && v < 0.36;
          const col = litMoss ? P.moss[3]! : mossPatch > 0.66 ? P.moss[4]! : mossFine < 0.34 ? P.pine[3]! : P.moss[5]!;
          b.set(X, Y, col);
          continue;
        }
        // 2. Sculpted cool wet-limestone moisture ribs & dipping karst fracture crevices (P.karst[4..8], 0 P.ink!)
        const ribN = fbm((lx - ly * 0.22) / 15, (ly + lx * 0.34) / 22, c.seed + 17, 2);
        const crackN = vnoise(lx / 5.5, (ly + lx * 0.38) / 7.5, c.seed + 23);
        const wetWeight = clamp((ribFreq * 0.45 + ribN * 0.72 - 0.46) * 2.1, 0, 1) * mask * (0.45 + 0.55 * v);
        if (wetWeight <= 0.18) continue;
        if (wetWeight < 0.38 && bayer4(X, Y) >= (wetWeight - 0.18) / 0.20) continue;
        // Delicate wet-slate specular catchlight on sunlit upper-left rib crests
        if (crackN > 0.84 && v < 0.52 && ((X + Y) & 1) === 0) {
          b.set(X, Y, P.karst[4]!);
          continue;
        }
        const kt = clamp(0.60 + v * 0.24 + (crackN < 0.28 ? 0.14 : 0) + (0.5 - ribN) * 0.22, 0.52, 0.96);
        b.set(X, Y, tone(P.karst, kt, X, Y, 0.18));
      }
    }
  },
});

// --- Shiraito's upper stepped stone cliff path (149..170 H -> Prow Stair portal) ----------------

export interface CliffPathP {
  /** Path surface polyline, world px (absolute, x increasing). */
  pts: number[];
}

/**
 * Weathered mountain flagstone steps & mossy dry-stone retaining wall descending from the Prow Stair
 * rock-hewn portal (170 H) down to Shiraito's timber cliff boardwalk (150 H): stepped dressed-stone
 * treads & risers following DIAG exact, staggered rough-hewn stone retaining courses w/ alpine moss
 * tufts, and a grounded cliff cast-shadow band replacing the legacy thin pale concrete ribbon.
 */
export const cliffpath = definePainter<CliffPathP>("cliffpath", {
  bounds(p) {
    return boxOf(p.pts, [16, 22, 16, 92]);
  },
  paint(c, p) {
    const x0 = p.pts[0]!, x1 = p.pts[p.pts.length - 2]!;
    const RUN = 14;
    const STONE_RAMP = [...P.stone, P.umber[4]!];
    const tnR = (ramp: readonly number[], t: number, x: number, y: number, band = 0.45): number => {
      const n = ramp.length;
      const pos = clamp(t, 0, 1) * (n - 1);
      let i = Math.floor(pos);
      const f = pos - i;
      const lo = 0.5 - band * 0.5;
      const k = (f - lo) / Math.max(1e-6, band);
      if (k >= 1 || (k > 0 && bayer4(x, y) < k)) i++;
      return ramp[clamp(i, 0, n - 1)]!;
    };
    const mtR = (ramp: readonly number[], lit: number, x: number, y: number, lo = 0, hi = 1, band = 0.45): number =>
      tnR(ramp, lo + (hi - lo) * (1 - clamp(lit, 0, 1)), x, y, band);

    const b = c.buf;
    const Xstart = Math.max(b.ox, Math.floor(c.X(x0 - 2)));
    const Xend = Math.min(b.x1, Math.ceil(c.X(x1 + 2)));
    for (let X = Xstart; X < Xend; X++) {
      const lx = c.lx(X + 0.5);
      if (lx < x0 || lx > x1) continue;
      const lineY = yAt(p.pts, lx);
      // Phase-lock steps to east end x1 so top step seats seamlessly into stairgallery's threshold!
      const rlx = lx - x1;
      const stepCenter = clamp(x1 + (Math.floor(rlx / RUN) + 0.5) * RUN, x0, x1);
      const ty = clamp(yAt(p.pts, stepCenter), lineY - 6.0, lineY + 4.0);
      const kStep = ((rlx % RUN) + RUN) % RUN;
      const taperLRaw = clamp((lx - x0) / 108, 0, 1);
      const taperL = taperLRaw * taperLRaw * (3 - 2 * taperLRaw);
      const taperR = clamp((x1 - lx) / 14, 0, 1);
      // Round 83 (W-HUNT-83-06): Deepened 4-5 course mossy dry-stone retaining masonry & buttress piers (~52..76px deep)
      // anchoring Shiraito's stepped 158 H cliffpath solidly into the palace rock massif with zero floating steps!
      const pierSwell = Math.pow(0.5 + 0.5 * Math.cos((lx - x1 + 58) / 38), 2.5) * 24;
      const fullWallD = 50 + pierSwell + (fbm1(lx * 0.042, 811, 3) - 0.38) * 22 + (vnoise1(lx / 9.5, 817) - 0.5) * 6;
      const wallD = 8 + (fullWallD - 8) * taperL;
      const shadD = (12 + 6 * vnoise1(lx / 14, 823)) * taperL * (0.55 + 0.45 * taperR);
      const yLim0 = Math.max(b.oy, Math.floor(c.Y(ty - 7)));
      const yLim1 = Math.min(b.y1, Math.ceil(c.Y(ty + wallD + shadD + 2)));
      for (let Y = yLim0; Y < yLim1; Y++) {
        const ly = c.ly(Y + 0.5);
        const dy = ly - ty;
        // 1. Subtle alpine moss tufts sprouting occasionally along recessed step shoulders
        if (dy < 0) {
          const mossChance = vnoise1(lx / 23, 829);
          if (mossChance > 0.70 && kStep < 5.0 && dy > -(mossChance - 0.70) * 16) {
            b.set(X, Y, dy < -1.5 ? P.moss[3]! : P.moss[5]!);
          }
          continue;
        }
        // 2. Stepped weathered mountain flagstone tread & shadowed stone riser (dy = 0..8.5)
        if (dy <= 8.5) {
          const nose = dy < 2.3;
          const riser = kStep > RUN - 2.3;
          const worn = nose && kStep > 3 && kStep < 10 && fbm(lx * 0.35, 1.9, 839, 1) > 0.58 ? -0.10 : 0;
          const grainS = (fbm(lx * 0.22, ly * 0.22, 853, 2) - 0.5) * 0.14;
          const underLip = dy > 7.2 && !riser;
          if (underLip) { b.set(X, Y, P.umber[5]!); continue; }
          b.set(X, Y, mtR(STONE_RAMP, nose ? 0.90 + worn : riser ? 0.34 : 0.56 - dy * 0.026 + grainS, X, Y, 0.12, 1));
          continue;
        }
        // 3. Staggered 3-4 course rough-hewn dry-stone retaining wall + draped alpine moss pockets (dy = 8.5 .. wallD)
        if (dy <= wallD) {
          const wy = dy - 8.5;
          const rowH = 11.5;
          const ri = Math.floor(wy / rowH);
          const inY = wy - ri * rowH;
          const blkW = 22 + (ri % 2) * 8;
          const shift = (ri % 2) * 12 + hash1(ri, 857) * 7;
          const bi = Math.floor((lx + shift) / blkW);
          const inX = (((lx + shift) % blkW) + blkW) % blkW;
          // Recessed dark mortar joints + creeping dark-pine moss tucked into lower crevices
          const mN = vnoise(lx / 8.5, ly / 7.5, 863);
          if (dy > wallD - 2.2) {
            b.set(X, Y, mN > 0.56 ? P.pine[3]! : P.karst[8]!);
            continue;
          }
          if (inY < 1.3 || inX < 1.3) {
            b.set(X, Y, mN > 0.60 ? P.pine[3]! : P.umber[5]!);
            continue;
          }
          if ((wy < 5.0 || (ri >= 1 && inY < 3.4)) && mN > 0.70) {
            b.set(X, Y, mN > 0.82 ? P.moss[4]! : P.pine[2]!);
            continue;
          }
          const bTone = (hash(bi, ri, 877) - 0.5) * 0.24;
          const bev = inY < 2.6 || inX < 2.6 ? 0.12 : (inY > rowH - 2.2 ? -0.12 : 0);
          const lit = clamp(0.56 - (wy / Math.max(10, wallD)) * 0.26 + bTone + bev, 0.16, 0.86);
          // Upper courses warm dressed stone transitioning organically into weathered cool-slate karst lower blocks
          const useKarst = ri >= 2 || (ri === 1 && hash(bi, ri, 881) > 0.48) || dy > wallD * 0.62;
          b.set(X, Y, useKarst ? tone(P.karst, clamp(0.92 - lit * 0.56, 0.26, 0.92), X, Y, 0.16) : mtR(STONE_RAMP, lit, X, Y, 0.14, 1));
          continue;
        }
        // 4. Softly feathered cast-shadow crease grounding the dry-stone retaining wall in 3D against the palace cliff
        const sd = (dy - wallD) / Math.max(1, shadD);
        if (sd <= 1) {
          const dither = bayer4(X, Y);
          if (sd < 0.45 || dither > (sd - 0.45) / 0.55) {
            b.set(X, Y, sd < 0.35 ? P.karst[8]! : P.karst[7]!);
          }
        }
      }
    }
  },
});

// --- the water mill's wheel (a sprite) ----------------------------------------------------------

export interface WheelP {
  /** Radius, px; anchor at the hub. */
  r: number;
  /** 0..7: the wheel's turn. */
  frame?: number;
}

/**
 * A 1:1 native pixel-art weathered-cedar overshot mountain waterwheel (8 seamless period-exact frames):
 * double-shrouded 24-bucket rim w/ riveted iron bands, 8 chamfered braced spokes, dressed-stone & mossy
 * cedar foreground axle pier grounded solidly onto footY, and live cascading water ribbons pouring off
 * every descending west-side bucket into a churning foaming tailrace splash boil!
 */
export const millwheel = definePainter<WheelP>("millwheel", {
  bounds(p) {
    return [-p.r - 30, -p.r - 18, p.r + 26, p.r + 24];
  },
  paint(c, p) {
    const r = p.r, f = (p.frame ?? 0) & 7;
    const spokes = 8;
    const buckets = 24;
    const stepA = (Math.PI * 2) / spokes;
    const stepB = (Math.PI * 2) / buckets;
    // Counter-clockwise rotation (top moves west -> west buckets descend toward Shiraito's waterfall lip!)
    const a0 = -(f / 8) * stepA;
    const baseY = r + 7;
    const angP = (f / 8) * Math.PI * 2;
    const pfA = f / 8, pfB = ((f + 4) & 7) / 8;
    const wA = 0.5 - 0.5 * Math.cos(angP);

    // 1. Rear weathered-cedar A-frame back trestle & stone foot pads (static behind the turning wheel)
    fill(c, -r * 0.58, -8, r * 0.58, baseY + 3, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      if (ly > baseY - 12 && ly <= baseY + 2) {
        const legSpan = r * 0.44;
        if (Math.abs(Math.abs(lx) - legSpan) < 12) {
          const dx = Math.abs(Math.abs(lx) - legSpan);
          if (dx > 10.6 || ly < baseY - 10.6 || ly > baseY + 0.8) return P.karst[7]!;
          if (ly < baseY - 8.4 && vnoise(lx / 4, ly / 4, c.seed + 19) > 0.48) return P.moss[4]!;
          return tone(P.stone, clamp(0.32 + ((ly - (baseY - 12)) / 14) * 0.34 + (lx > 0 ? 0.12 : -0.06), 0.14, 0.90), x, y, 0.14);
        }
      }
      if (ly >= -6 && ly <= baseY - 10) {
        const prog = clamp(ly / Math.max(1, baseY - 10), 0, 1);
        const legX = 6 + prog * (r * 0.44 - 6);
        const dl = Math.abs(Math.abs(lx) - legX);
        if (dl < 5.0) {
          if (dl > 3.7) return P.umber[5]!;
          return lx < (lx > 0 ? legX : -legX) ? P.timber[4]! : P.timber[6]!;
        }
        const tieY = baseY * 0.54;
        if (Math.abs(ly - tieY) < 4.0 && Math.abs(lx) < legX + 2) {
          if (Math.abs(ly - tieY) > 2.8) return P.umber[5]!;
          return ly < tieY ? P.timber[4]! : P.timber[6]!;
        }
      }
      return 0;
    });

    // 2. Rotating 24-bucket double-shrouded weathered-cedar wheel w/ riveted wrought-iron straps & mossy wet rim
    fill(c, -r - 14, -r - 14, r + 14, r + 14, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const d = Math.hypot(lx, ly);
      const a = Math.atan2(ly, lx) - a0;
      const sectorS = ((a / stepA) % 1 + 1) % 1;
      const distSpoke = Math.min(sectorS, 1 - sectorS) * d * stepA;
      const sectorB = ((a / stepB) % 1 + 1) % 1;
      const distBucket = Math.min(sectorB, 1 - sectorB) * d * stepB;
      const lit = (lx * -0.42 + ly * -0.58) / Math.max(1, r); // sunlit upper-left
      const gn = vnoise(lx / 3.8, ly / 3.8, c.seed + 7);
      const wetWest = lx < 6 && ly > -r * 0.65;
      // Heavy riveted iron & bronze octagonal hub collar
      if (d <= 15.5) {
        if (d > 14.0) return P.lacquer[4]!;
        if (d < 5.2) return lit > 0 ? P.bronze[1]! : P.bronze[3]!;
        if (Math.abs(d - 10.2) < 1.3 && distSpoke < 2.4) return P.bronze[1]!;
        return lit > 0 ? P.lacquer[1]! : P.lacquer[3]!;
      }
      // Double-shrouded outer cedar bucket rim (r - 18 .. r + 1) w/ 24 shaded wet timber box buckets!
      if (d >= r - 18.5 && d <= r + 1.2) {
        const isOuterBand = d >= r - 4.2;
        const isInnerBand = d <= r - 14.5;
        if (d > r + 0.1 || d < r - 17.5) return P.lacquer[4]!;
        // Forged-iron structural tire straps & rivets at every spoke junction
        if ((isOuterBand || isInnerBand) && distSpoke < 3.6) {
          return Math.abs(distSpoke) < 1.2 ? P.bronze[2]! : (lit > 0 ? P.lacquer[1]! : P.lacquer[3]!);
        }
        if (isOuterBand || isInnerBand) {
          if (wetWest && gn > 0.56) return P.pine[3]!;
          const t = clamp(0.42 - lit * 0.24 + (gn - 0.5) * 0.22 + (wetWest ? 0.10 : 0), 0.18, 0.92);
          return tone(P.timber, t, x, y, 0.14);
        }
        // Inside the 24 recessed wooden bucket bays (r - 14.5 .. r - 4.2): sloped wooden bucket boards + sloshing jade water!
        if (distBucket < 2.2) {
          if (distBucket > 1.3) return P.umber[5]!;
          return lit > -0.1 ? P.timber[2]! : P.timber[4]!;
        }
        // Filled glistening turquoise-jade water riding inside the descending west buckets!
        if (lx < -r * 0.25 && ly > -r * 0.58 && ly < r * 0.72 && sectorB > 0.22 && sectorB < 0.72) {
          return sectorB < 0.42 ? P.cloud[1]! : P.jade[0]!;
        }
        // Deep shaded damp cedar bucket cavity
        if (ly > r * 0.25 && gn > 0.64) return P.pine[4]!;
        return tone(P.umber, clamp(0.62 - lit * 0.18 + (sectorB - 0.5) * 0.25, 0.32, 0.94), x, y, 0.14);
      }
      // Inner bracing ring (r * 0.50) w/ timber mortise joints
      if (d >= r * 0.50 - 4.8 && d <= r * 0.50 + 0.6) {
        if (d > r * 0.50 - 0.6 || d < r * 0.50 - 3.8) return P.lacquer[4]!;
        if (distSpoke < 3.4) return lit > 0 ? P.lacquer[1]! : P.lacquer[3]!;
        return tone(P.timber, clamp(0.48 - lit * 0.22, 0.22, 0.90), x, y, 0.14);
      }
      // Protruding chamfered outer wooden paddle lips (24 lips!) w/ wet whitewater foam glints
      if (d > r + 1.2 && d < r + 8.6 && distBucket < 2.6) {
        if (d > r + 7.4 || distBucket > 1.8) return P.lacquer[4]!;
        if (wetWest && d > r + 4.4) return gn > 0.46 ? P.cloud[1]! : P.jade[0]!;
        return lit > 0 ? P.timber[2]! : P.timber[4]!;
      }
      // 8 heavy chamfered radial spokes from hub to bucket shroud
      if (d > 15.5 && d < r - 18.5 && distSpoke < 4.2) {
        if (distSpoke > 3.1) return P.umber[5]!;
        return lit > 0 ? P.timber[3]! : P.timber[5]!;
      }
      return 0;
    });

    // 3. Static foreground tapered dressed-stone central axle pier (matching Hoai Pho's rock-solid masonry pier!)
    fill(c, -22, -6, 22, baseY + 3, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      // Forged-iron & bronze axle bearing saddle seated atop the stone pier (-5..+11)
      if (ly <= 11 && Math.abs(lx) < 12) {
        const dH = Math.hypot(lx, ly);
        if (dH <= 9.6) {
          if (dH > 8.2) return P.lacquer[4]!;
          if (dH < 3.6) return lx < 0 ? P.bronze[0]! : P.bronze[2]!;
          return lx < 0 ? P.lacquer[1]! : P.lacquer[3]!;
        }
      }
      if (ly < 8 || ly > baseY + 2) return 0;
      const prog = clamp((ly - 8) / Math.max(1, baseY - 6), 0, 1);
      const hw = 10.5 + prog * 9.5;
      if (Math.abs(lx) > hw) return 0;
      if (Math.abs(lx) > hw - 1.4 || ly < 9.4 || ly > baseY + 0.8) return P.karst[7]!;
      // Coursed weathered mountain stonework w/ mossy crevice seams & sunlit left bevel
      const rowH = 12;
      const ri = Math.floor((ly - 8) / rowH);
      const inY = (ly - 8) % rowH;
      const bw = 18;
      const inX = (((lx + 60 + (ri % 2) * 9) % bw) + bw) % bw;
      if (inY < 1.3 || inX < 1.3) return hash(ri, Math.floor(lx / 8), c.seed + 29) > 0.64 ? P.pine[3]! : P.karst[7]!;
      if (ly > baseY - 12 && vnoise(lx / 4, ly / 4, c.seed + 31) > 0.56) return P.moss[5]!;
      const litP = lx < -hw * 0.45 ? -0.10 : lx > hw * 0.45 ? 0.14 : 0;
      const bt = (hash(ri, Math.floor((lx + 60) / bw), c.seed + 37) - 0.5) * 0.16;
      return tone(P.stone, clamp(0.38 + prog * 0.18 + litP + bt, 0.14, 0.90), x, y, 0.14);
    });

    // 4. Live cascading water ribbons pouring off every descending west-side bucket + churning tailrace splash boil!
    for (let bi = 0; bi < buckets; bi++) {
      const ba = ((a0 + bi * stepB) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      // Descending west arc (screen coords: 10:30 o'clock = 1.24*PI -> 9 o'clock = PI -> 7:00 o'clock = 0.58*PI)
      if (ba < 0.58 * Math.PI || ba > 1.26 * Math.PI) continue;
      const bx = Math.cos(ba) * (r + 3.5);
      const by = Math.sin(ba) * (r + 3.5);
      const spillK = Math.sin(((ba - 0.58 * Math.PI) / (0.68 * Math.PI)) * Math.PI); // strongest around 8..9:30 o'clock
      const dropLen = Math.min(baseY + 3 - by, 18 + spillK * 52);
      if (dropLen < 4) continue;
      const X0 = Math.max(c.buf.ox, Math.floor(c.X(bx - 6))), X1 = Math.min(c.buf.x1, Math.ceil(c.X(bx + 5)));
      const Y0 = Math.max(c.buf.oy, Math.floor(c.Y(by))), Y1 = Math.min(c.buf.y1, Math.ceil(c.Y(by + dropLen)));
      for (let y = Y0; y < Y1; y++) {
        const ly = c.ly(y + 0.5);
        const dv = (ly - by) / Math.max(1, dropLen);
        const cxW = bx - dv * 5.2 + Math.sin(ly * 0.25 + bi + angP) * 1.2;
        const hwW = (1.8 + spillK * 2.1) * (1 - dv * 0.30);
        for (let x = X0; x < X1; x++) {
          const lx = c.lx(x + 0.5);
          const du = Math.abs(lx - cxW) / Math.max(0.8, hwW);
          if (du > 1.0) continue;
          const shimmer = wA * vnoise(lx / 2.4, (ly - pfA * 28) / 7, c.seed + 53)
            + (1 - wA) * vnoise(lx / 2.4, (ly - pfB * 28) / 7, c.seed + 53);
          if (dv > 0.74 && shimmer < 0.34) continue;
          c.buf.set(x, y, du < 0.48 && shimmer > 0.38 ? P.cloud[0]! : shimmer > 0.44 ? P.cloud[1]! : P.jade[0]!);
        }
      }
    }
    // Churning foaming tailrace splash boil tucked cleanly onto the mossy village shelf (period-8 seamless, zero overhang!)
    fill(c, -r * 1.06, baseY - 26, -r * 0.02, baseY + 6, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const u = (lx - (-r * 0.54)) / (r * 0.48);
      if (Math.abs(u) > 1.0) return 0;
      const slopeFoot = baseY + 2 + clamp((-lx - r * 0.62) / 28, 0, 1) * 4;
      const above = slopeFoot - ly;
      const boilN = wA * vnoise(lx / 7.5, (ly + pfA * 20) / 5.5, c.seed + 71)
        + (1 - wA) * vnoise(lx / 7.5, (ly + pfB * 20) / 5.5, c.seed + 71);
      const surge = 1 + 0.18 * Math.sin(angP + u * 3.2);
      const maxH = (1 - u * u) * (15 + 11 * boilN) * surge;
      if (above < 0 || above > maxH) return 0;
      const v = above / Math.max(1, maxH);
      return v > 0.58 ? P.cloud[0]! : v > 0.28 ? P.cloud[1]! : P.jade[0]!;
    });
    // Crisp arcing 1:1 pixel splash droplets & spray streaks kicking off the wet west wheel foot & upper paddles (exact period-8 loop!)
    for (let k = 0; k < 22; k++) {
      const ph = ((k * 3 + f) & 7) / 8;
      const dx = -r * 0.44 - ph * (r * 0.78) - (k % 3) * 4.5;
      const dy = baseY - 5 - Math.sin(ph * Math.PI) * (16 + (k % 5) * 5.5);
      const sx = Math.round(c.X(dx)), sy = Math.round(c.Y(dy));
      const col = ph < 0.45 ? P.cloud[0]! : ph < 0.75 ? P.cloud[1]! : P.jade[0]!;
      c.buf.set(sx, sy, col);
      if (k % 2 === 0 && ph > 0.12 && ph < 0.88) c.buf.set(sx - 1, sy + (ph > 0.5 ? 1 : 0), P.jade[0]!);
    }
    // Sunlit rim-shedding droplets flinging off cresting paddles (10:30..12:30 o'clock)
    for (let k = 0; k < 6; k++) {
      const ph = ((k * 5 + f) & 7) / 8;
      const aDrop = 1.18 * Math.PI + (k % 3) * 0.14;
      const dx = Math.cos(aDrop) * (r + 8) - ph * 14;
      const dy = Math.sin(aDrop) * (r + 8) - Math.sin(ph * Math.PI) * 8 + ph * ph * 14;
      c.buf.set(Math.round(c.X(dx)), Math.round(c.Y(dy)), ph < 0.5 ? P.cloud[0]! : P.cloud[1]!);
    }
  },
});

// --- a weathered mountain timber pavilion ------------------------------------------------------

export interface HutP {
  w: number;
  h: number;
}

/** A weathered-timber & curved glazed-tile mountain pavilion w/ glowing shoji lattice windows & eave lantern. */
export const hut = definePainter<HutP>("hut", {
  bounds(p) {
    return [-p.w / 2 - 28, -p.h - 54, p.w / 2 + 28, 4];
  },
  paint(c, p) {
    const hw = p.w / 2;
    const sillY = -16;
    const eaveY = -p.h;
    const roofH = Math.min(48, Math.max(36, Math.round(p.h * 0.28)));
    // 1. Stilt foundation posts, diagonal cross-bracing & carved stone base plinths
    const nPosts = p.w >= 190 ? 4 : 3;
    const postXs: number[] = [];
    for (let i = 0; i < nPosts; i++) postXs.push(-hw + 10 + ((p.w - 20) * i) / (nPosts - 1));
    for (const px of postXs) {
      fill(c, px - 4, sillY, px + 4, 1, (x, y) => {
        const rx = c.lx(x + 0.5) - px, ly = c.ly(y + 0.5);
        if (Math.abs(rx) > 3.2) return P.lacquer[4]!;
        if (ly > -6) return rx < 0 ? P.stone[4]! : P.stone[6]!;
        return rx < 0 ? P.timber[4]! : P.timber[6]!;
      });
    }
    // Cross-beam beneath the timber floor sill
    fill(c, -hw - 2, sillY - 4, hw + 2, sillY + 4, (_x, y) => {
      const ly = c.ly(y + 0.5) - sillY;
      if (ly < -3 || ly > 3) return P.lacquer[4]!;
      return ly < 0 ? P.timber[4]! : P.umber[4]!;
    });

    // 2. Main weathered timber facade, recessed wainscot, stone plaster upper bay & glowing lattice window
    const waistY = sillY - Math.round((p.h - 16) * 0.36);
    fill(c, -hw, eaveY, hw, sillY - 3, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      if (Math.abs(lx) > hw - 1.2) return P.lacquer[4]!;
      // Dark corner timber columns & central structural post
      if (Math.abs(lx) > hw - 8 || Math.abs(lx + hw * 0.14) < 3.2) {
        const edge = Math.abs(Math.abs(lx) - (hw - 8)) < 1.0 || Math.abs(Math.abs(lx + hw * 0.14) - 3.2) < 0.9;
        if (edge) return P.umber[5]!;
        return lx < 0 ? P.timber[3]! : P.timber[5]!;
      }
      // Deep shadow directly beneath the overhanging eaves
      if (ly < eaveY + 8) return P.umber[4]!;
      // Glowing warm lantern-lit shoji lattice window bay (right side) + secondary timber window (left side)
      const inMainWin = lx > hw * 0.04 && lx < hw - 14 && ly > eaveY + 18 && ly < waistY - 4;
      const inLeftWin = lx > -hw + 16 && lx < -hw * 0.24 && ly > eaveY + 22 && ly < waistY - 8;
      if (inMainWin || inLeftWin) {
        const wx0 = inMainWin ? hw * 0.04 : -hw + 16;
        const wx1 = inMainWin ? hw - 14 : -hw * 0.24;
        const wy0 = inMainWin ? eaveY + 18 : eaveY + 22;
        const wy1 = inMainWin ? waistY - 4 : waistY - 8;
        if (lx < wx0 + 2.2 || lx > wx1 - 2.2 || ly < wy0 + 2.2 || ly > wy1 - 2.2) return P.umber[4]!;
        const mX = (((lx - wx0) % 12) + 12) % 12;
        const mY = (((ly - wy0) % 12) + 12) % 12;
        if (mX < 1.6 || mY < 1.6) return P.timber[5]!;
        const cx = (wx0 + wx1) * 0.5, cy = (wy0 + wy1) * 0.58;
        const dist = Math.hypot((lx - cx) / Math.max(8, (wx1 - wx0) * 0.6), (ly - cy) / Math.max(8, (wy1 - wy0) * 0.65));
        const glow = clamp(dist + (vnoise(lx / 4, ly / 4, c.seed + 19) - 0.5) * 0.15, 0, 1);
        return glow < 0.28 ? P.ember[0]! : glow < 0.52 ? P.ember[1]! : glow < 0.76 ? P.ember[2]! : P.ember[3]!;
      }
      // Carved waist molding rail
      if (Math.abs(ly - waistY) < 3.2) {
        if (ly < waistY - 2 || ly > waistY + 2) return P.umber[5]!;
        return ly < waistY ? P.timber[2]! : P.timber[4]!;
      }
      // Lower weathered walnut vertical planking vs upper warm aged lime-plaster / timber siding
      const gn = vnoise(lx / 3.2, ly / 8.5, c.seed + 11);
      if (ly >= waistY) {
        const seam = (((lx + hw) % 11) + 11) % 11 < 1.1;
        if (seam) return P.umber[5]!;
        const t = clamp(0.56 + (lx + hw) / p.w * 0.22 + (gn - 0.5) * 0.22, 0.35, 0.92);
        return tone(P.timber, t, x, y, 0.14);
      }
      // Upper weathered warm plaster & aged timber beam trim
      const plaster = clamp(0.45 + (lx + hw) / p.w * 0.22 + (gn - 0.5) * 0.18 + (ly < eaveY + 14 ? 0.18 : 0), 0.22, 0.88);
      return tone(P.paper, plaster, x, y, 0.14);
    });

    // 3. Sweeping upturned curved glazed-jade/slate Chinese tiled roof w/ ridge finials
    const eaveW = hw + 24;
    fill(c, -eaveW, eaveY - roofH - 8, eaveW, eaveY + 8, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const ax = Math.abs(lx);
      const u = clamp(ax / eaveW, 0, 1);
      const flip = Math.pow(Math.max(0, u - 0.68) / 0.32, 2.0);
      const ridgeHalf = Math.max(12, hw * 0.52);
      const topCurve = ax <= ridgeHalf
        ? eaveY - roofH
        : eaveY - roofH + Math.pow((ax - ridgeHalf) / Math.max(1, eaveW - ridgeHalf), 1.15) * (roofH + 2) - flip * 7.5;
      const botCurve = eaveY + 4.5 - flip * 6.0;
      if (ly < topCurve || ly > botCurve) return 0;
      if (ly < topCurve + 1.5 || ax > eaveW - 1.5) return P.lacquer[4]!;
      // Ridge spine w/ antique bronze finials at both ridge ends
      if (ly < topCurve + 4.2 && ax <= ridgeHalf + 6) {
        if (ax > ridgeHalf - 3) return P.bronze[1]!;
        return lx < 0 ? P.jade[2]! : P.jade[4]!;
      }
      // Dark upturned eave soffit trim + bronze tip accent
      if (ly > botCurve - 2.6) return ax > hw + 10 ? P.bronze[2]! : P.lacquer[4]!;
      // Continuous sunlit-west to shaded-east glazed emerald-jade roof tile courses (zero mid-ridge color split)
      const rib = (((lx + eaveW) % 7) + 7) % 7;
      const dFrac = (ly - topCurve) / Math.max(1, botCurve - topCurve);
      const lit = (lx / Math.max(1, eaveW)) * 0.24 + dFrac * 0.26;
      if (rib < 1.5) return lit < 0.14 ? P.jade[3]! : P.jade[4]!;
      if (rib > 5.4) return P.jade[7]!;
      if (dFrac > 0.76) return P.pine[3]!;
      return lit < 0.04 ? P.jade[4]! : lit < 0.24 ? P.jade[5]! : P.jade[6]!;
    });

    // 4. Small warm glowing red paper lantern hung under the left eave
    const lnx = -hw + 12, lny = eaveY + 12;
    fill(c, lnx - 6, lny - 4, lnx + 6, lny + 14, (x, y) => {
      const dx = c.lx(x + 0.5) - lnx, dy = c.ly(y + 0.5) - (lny + 4);
      if (dy < -4 && Math.abs(dx) < 1) return P.lacquer[4]!;
      if (Math.abs(dy + 4) < 1.2 && Math.abs(dx) < 3) return P.bronze[2]!;
      if (Math.abs(dy - 5) < 1.2 && Math.abs(dx) < 3) return P.bronze[2]!;
      if (dy > 5 && dy < 9.5 && Math.abs(dx) < 1.2) return P.red[3]!;
      const d = (dx * dx) / 22 + (dy * dy) / 22;
      if (d > 1) return 0;
      if (d > 0.78) return P.red[4]!;
      return dx < -0.5 ? P.ember[1]! : P.red[2]!;
    });
  },
});

// --- rice & mountain-fish drying racks (animated in canyon breeze) ------------------------------

export interface RackP {
  w: number;
  /** 0..5 seamless canyon-breeze sway loop. */
  frame?: number;
}

/** A lashed cedar mountain drying rack hung with swaying golden rice sheaves & silver-slate dried river fish. */
export const rack = definePainter<RackP>("rack", {
  bounds(p) {
    return [-12, -74, p.w + 14, 4];
  },
  paint(c, p) {
    const f = ((p.frame ?? 0) % 6 + 6) % 6;
    const phase = (f / 6) * Math.PI * 2;
    // Static sturdy stone footings, cedar uprights & horizontal cross-pole
    for (let x = 0; x <= p.w; x += 46) {
      fill(c, x - 6, -6, x + 6, 1, (px, py) => {
        const dx = Math.abs(c.lx(px + 0.5) - x), dy = c.ly(py + 0.5) + 6;
        if (dx > 5.0 || dy < 0.8 || dy > 6.2) return P.karst[7]!;
        return dy < 2.4 ? P.stone[1]! : P.stone[3]!;
      });
      fill(c, x - 3, -68, x + 3, -5, (px) => {
        const dx = c.lx(px + 0.5) - x;
        if (Math.abs(dx) > 2.2) return P.umber[5]!;
        return dx < 0 ? P.timber[3]! : P.timber[5]!;
      });
    }
    fill(c, -2, -62, p.w + 2, -56, (_px, py) => {
      const dy = c.ly(py + 0.5) - (-62);
      return dy < 1.4 ? P.timber[2]! : dy > 4.6 ? P.umber[5]! : P.timber[4]!;
    });
    // Live swaying hanging bundles: golden rice sheaves on west/center bays, silver mountain trout on east bay!
    for (let x = 6; x < p.w - 6; x += 10) {
      const isFish = x >= p.w * 0.68 && (Math.floor((x - 6) / 10) % 2 === 0);
      const len = isFish ? 26 + 4 * hash1(x, c.seed + 13) : 25 + 7 * hash1(x, c.seed + 9);
      const sx = x + 4;
      const gust = Math.sin(phase - x * 0.052) * 5.2 + Math.sin(phase * 2 - x * 0.085) * 1.2;
      const padL = Math.min(0, gust) - 7;
      const padR = Math.max(0, gust) + 7;
      if (isFish) {
        // Hanging dried mountain trout: hemp cord, tapered silver-slate body & forked tail swinging in breeze
        fill(c, sx + padL, -59, sx + padR, -57 + len + 4, (xx, yy) => {
          const ly = c.ly(yy + 0.5), dy = ly - (-57);
          const dv = clamp(dy / Math.max(1, len), 0, 1);
          const cx = sx + gust * Math.pow(dv, 1.32);
          const dx = c.lx(xx + 0.5) - cx;
          if (dy < 4) return Math.abs(dx) < 0.9 ? P.umber[4]! : 0; // hemp cord loop
          const fu = (dy - 4) / Math.max(1, len - 4);
          if (fu < 0 || fu > 1.05) return 0;
          // Forked tail fin at bottom (fu > 0.78)
          if (fu > 0.78) {
            const tf = (fu - 0.78) / 0.27;
            const outerW = 1.6 + tf * 2.8;
            const notchW = tf * 1.4;
            if (Math.abs(dx) > outerW || Math.abs(dx) < notchW) return 0;
            return Math.abs(dx) > outerW - 0.9 ? P.karst[7]! : P.karst[5]!;
          }
          // Tapered spindle fish body
          const bw = 3.5 * Math.sin(Math.pow(fu, 0.78) * Math.PI) + 0.5;
          if (Math.abs(dx) > bw) return 0;
          if (Math.abs(dx) > bw - 0.95) return P.karst[7]!;
          if (fu > 0.14 && fu < 0.22 && Math.abs(dx + 1.0) < 0.9) return P.ink[0]!; // eye
          return dx < -0.4 ? P.cloud[1]! : dx < 1.1 ? P.stone[2]! : P.karst[4]!;
        });
      } else {
        // Golden rice sheaf bound with crimson/hemp tie band swaying smoothly from its top knot
        fill(c, sx + padL, -59, sx + padR, -57 + len + 3, (xx, yy) => {
          const ly = c.ly(yy + 0.5), dy = ly - (-57);
          const dv = clamp(dy / Math.max(1, len), 0, 1);
          const cx = sx + gust * Math.pow(dv, 1.38);
          const dx = c.lx(xx + 0.5) - cx;
          const flare = 3.1 + dv * 1.6;
          if (dy < -1 || dy > len || Math.abs(dx) > flare) return 0;
          if (dy > 3 && dy < 6) return (Math.floor(x / 10) % 3 === 0) ? P.red[4]! : P.umber[4]!; // crimson/hemp tie cord
          const stalk = (((dx * 1.7 + dy * 0.12) % 2.4) + 2.4) % 2.4;
          if (dy > len - 4 && hash(Math.floor(dx * 2 + x), Math.floor(dy), 17) < 0.35) return 0;
          if (stalk < 0.85) return dx < 0 ? P.gold[0]! : P.gold[2]!;
          return dx < 0 ? P.gold[2]! : P.earth[3]!;
        });
      }
    }
    // 3 tiny golden chaff specks drifting downwind across the rack on a seamless 6-frame path
    for (let k = 0; k < 3; k++) {
      const ph = ((f + k * 2) % 6) / 6;
      const cx = p.w * (0.18 + k * 0.30) + ph * 22;
      const cy = -32 + Math.sin(phase + k * 2.1) * 4 - ph * 3;
      c.buf.set(Math.round(c.X(cx)), Math.round(c.Y(cy)), k === 0 ? P.gold[0]! : P.gold[1]!);
    }
  },
});

// --- live swaying eave lanterns (Shiraito cottages + Kumoji station & gantry) -------------------

export interface SwayLanternP {
  /** "cottage" (Shiraito 208x206/210x198), "station" (Kumoji 284x244), or "gantry" (Kumoji signal). */
  style?: "cottage" | "station" | "gantry";
  /** Phase offset in radians so paired lanterns swing naturally out of sync. */
  phase?: number;
  /** 0..7 seamless 8-frame pendulum loop. */
  frame?: number;
}

/** A warm ribbed vermilion-and-amber hanging lantern swinging gently in mountain breeze w/ lagging crimson tassel. */
export const swaylantern = definePainter<SwayLanternP>("swaylantern", {
  bounds() {
    return [-18, -4, 18, 44];
  },
  paint(c, p) {
    const f = ((p.frame ?? 0) % 8 + 8) % 8;
    const style = p.style ?? "cottage";
    const ph = p.phase ?? 0;
    const ang = (f / 8) * Math.PI * 2 + ph;
    const amp = style === "gantry" ? 0.28 : style === "station" ? 0.22 : 0.24;
    const theta = Math.sin(ang) * amp;
    const cordLen = style === "gantry" ? 4 : style === "station" ? 7 : 6;
    const rx = style === "gantry" ? 4.8 : style === "station" ? 6.6 : 5.6;
    const ry = style === "gantry" ? 8.2 : style === "station" ? 8.4 : 7.2;
    const sinT = Math.sin(theta), cosT = Math.cos(theta);
    const cyBody = cordLen + ry;
    const bx = sinT * cyBody, by = cosT * cyBody;
    const pulse = 0.36 + 0.12 * (0.5 + 0.5 * Math.sin(ang * 2 + 0.6)); // warm living candle breath

    // 1. Pivoting forged-iron hanging cord from eave hook (0, 0) to top lacquer cap
    const topX = sinT * (cordLen + 1), topY = cosT * (cordLen + 1);
    c.buf.line(c.X(0), c.Y(-1), c.X(topX), c.Y(topY), P.ink[0]!);

    // 2. Rotated ribbed crimson paper/silk lantern body w/ breathing warm amber candle core
    fill(c, bx - rx - 3, by - ry - 3, bx + rx + 3, by + ry + 3, (x, y) => {
      const lx = c.lx(x + 0.5) - bx, ly = c.ly(y + 0.5) - by;
      const ux = (lx * cosT - ly * sinT) / rx;
      const uy = (lx * sinT + ly * cosT) / ry;
      const d2 = ux * ux + uy * uy;
      if (d2 > 1.0) return 0;
      if (d2 > 0.78) return P.umber[5]!;
      if (Math.abs(uy) > 0.74) return P.lacquer[3]!; // top & bottom dark lacquer collars
      const core = Math.hypot((ux + 0.14) * 1.08, uy);
      if (core < pulse) return tone(P.ember, clamp(core / Math.max(0.1, pulse) * 0.84, 0.04, 0.88), x, y, 0.20);
      // Subtle horizontal bamboo ribs
      const rib = Math.abs((((uy + 1) * 3.5) % 1) - 0.5) > 0.43;
      if (rib) return P.red[4]!;
      return tone(P.red, clamp(0.40 + (ux + 0.25) * 0.34 + Math.abs(uy) * 0.20, 0.30, 0.92), x, y, 0.20);
    });

    // 3. Lagging crimson silk tassel swinging gracefully beneath the lower cap
    const botX = sinT * (cordLen + ry * 2 - 0.5), botY = cosT * (cordLen + ry * 2 - 0.5);
    const tTheta = theta * 1.38 + Math.cos(ang) * 0.16;
    const tLen = style === "station" ? 8 : 6.5;
    for (let k = 0; k <= tLen; k++) {
      const u = k / tLen;
      const tx = botX + Math.sin(tTheta) * k;
      const ty = botY + Math.cos(tTheta) * k;
      const sx = Math.round(c.X(tx)), sy = Math.round(c.Y(ty));
      c.buf.set(sx, sy, u < 0.25 ? P.gold[2]! : u < 0.75 ? P.red[3]! : P.red[4]!);
      if (u > 0.3) c.buf.set(sx + (tTheta >= 0 ? -1 : 1), sy, P.red[4]!);
    }
  },
});

// --- live alpine pine-bough breeze foliage & drifting mountain needles --------------------------

export interface BreezePineP {
  w: number;
  h: number;
  dir?: -1 | 1;
  phase?: number;
  /** 0..5 seamless 6-frame mountain-breeze loop. */
  frame?: number;
}

/** Delicate windborne pine needles & sunlit mountain-breeze motes drifting off pine boughs (zero floating blobs!). */
export const breezepine = definePainter<BreezePineP>("breezepine", {
  bounds(p) {
    return [-p.w / 2 - 14, -p.h / 2 - 10, p.w / 2 + 14, p.h / 2 + 16];
  },
  paint(c, p) {
    const f = ((p.frame ?? 0) % 6 + 6) % 6;
    const dir = p.dir ?? -1;
    const ph = p.phase ?? 0;
    const ang = (f / 6) * Math.PI * 2 + ph;
    // 7 crisp 2-3px detached pine needles fluttering gracefully along curved mountain-breeze streams
    for (let k = 0; k < 7; k++) {
      const phN = ((f + k * 1.7) % 6) / 6;
      const baseX = (hash1(k * 11 + 3, c.seed + 13) - 0.5) * p.w * 0.72;
      const baseY = (hash1(k * 17 + 5, c.seed + 19) - 0.5) * p.h * 0.68;
      const nx = baseX + dir * (phN - 0.35) * 32;
      const ny = baseY + Math.sin(ang + k * 1.9 + phN * Math.PI * 2) * 3.8 + phN * 7.5;
      const sx = Math.round(c.X(nx)), sy = Math.round(c.Y(ny));
      const tilt = Math.sin(ang + k * 2.3) > 0 ? 1 : 0;
      const colA = k % 3 === 0 ? P.moss[3]! : k % 3 === 1 ? P.pine[1]! : P.pine[2]!;
      const colB = k % 2 === 0 ? P.moss[4]! : P.pine[3]!;
      c.buf.set(sx, sy, colA);
      c.buf.set(sx + dir, sy + tilt, colB);
      if (k % 2 === 0) c.buf.set(sx + dir * 2, sy + tilt, P.pine[2]!);
    }
    // 3 subtle sunlit mountain-air pollen glints drifting gently through the pine boughs
    for (let k = 0; k < 3; k++) {
      const phM = ((f + k * 2 + 1) % 6) / 6;
      const mx = (k - 1) * (p.w * 0.28) + dir * (phM - 0.4) * 26;
      const my = (hash1(k * 23, c.seed + 41) - 0.5) * p.h * 0.52 + Math.cos(ang + k * 2.4) * 3.0;
      c.buf.set(Math.round(c.X(mx)), Math.round(c.Y(my)), k === 0 ? P.paper[0]! : P.moss[3]!);
    }
  },
});

// --- live waterfall lip crest boil & mist puffs (Shiraito cliff edge) ---------------------------

export interface WaterfallCrestP {
  /** Width of the plunging waterfall lip, px. */
  w: number;
  /** 0..5 seamless 6-frame crest surge & mist puff loop. */
  frame?: number;
}

/** Foaming whitewater waterfall crest curving cleanly over a cliff lip w/ cascading ribbons, mist puffs & spray droplets. */
export const waterfallcrest = definePainter<WaterfallCrestP>("waterfallcrest", {
  bounds(p) {
    return [-p.w * 0.78 - 18, -28, p.w * 0.78 + 18, 42];
  },
  paint(c, p) {
    const f = ((p.frame ?? 0) % 6 + 6) % 6;
    const ang = (f / 6) * Math.PI * 2;
    const hw = p.w * 0.5;
    // 1. Round 86 (W-HUNT-86-05): Delicate animated jade-and-whitewater cascading strands strictly INSIDE
    // the carved throat of NB3 `shiraito-sluice-lip` (|u| < 0.72, ly = +4..+36 — NEVER paints an opaque white
    // horizontal blob over the mossy granite boulders & bronze-strapped cedar rim, while keeping diff >= 150px!)
    fill(c, -hw * 0.78, 3, hw * 0.78, 38, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const u = lx / Math.max(1, hw * 0.74);
      if (Math.abs(u) > 1.0) return 0;
      const edgeFade = clamp(1 - Math.max(0, Math.abs(u) - 0.62) / 0.38, 0, 1);
      const topY = 4.0 + Math.abs(u) * 2.5 + Math.sin(lx * 0.28 - ang) * 1.4;
      const botY = (24 + 10 * (1 - u * u)) * edgeFade + Math.sin(lx * 0.34 + ang) * 4.5 * edgeFade;
      if (ly < topY || ly > botY) return 0;
      const v = (ly - topY) / Math.max(1, botY - topY);
      const strand = Math.sin(lx * 0.45 + Math.sin(ang + lx * 0.08) * 1.4) * 0.5 + 0.5;
      const n = vnoise(lx / 3.6, (ly - f * 4.2) / 5.4, c.seed + 17);
      if (strand * 0.45 + n * 0.55 < 0.48 + v * 0.16) return 0;
      if (v > 0.65 && ((x + y) & 1) === 1) return 0;
      if (v < 0.26 && n > 0.56) return P.cloud[0]!;
      if (v > 0.58) return n > 0.52 ? P.jade[0]! : P.jade[1]!;
      return n > 0.50 ? P.cloud[1]! : P.jade[0]!;
    });
    // 2. Round 86 Pass 2 (W-HUNT-86-05): Soft turquoise-mist veil tucked BELOW the carved NB3 `shiraito-sluice-lip`
    // cedar rim (ly = 16..38, |u| <= 0.72) so 100% of the mossy granite & bronze-strapped cedar spillway reads unobstructed!
    fill(c, -hw * 0.76, 15, hw * 0.76, 40, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const u = Math.abs(lx) / Math.max(1, hw * 0.74);
      if (u > 1.0) return 0;
      const ny = (ly - 27) / 13;
      const env = Math.max(0, 1 - Math.hypot(u * 0.9, ny));
      if (env < 0.20) return 0;
      const n = fbm((lx + Math.sin(ang) * 4) / 6.5, (ly - f * 2.4) / 6.0, c.seed + 43, 3);
      const cov = env * (0.38 + 0.72 * n);
      if (cov < 0.54) return 0;
      return cov > 0.74 ? P.cloud[1]! : P.jade[0]!;
    });
    // 3. 18 crisp sparkling arcing splash pearls lifting & trailing off the turbulent western mill-drop crest
    for (let k = 0; k < 18; k++) {
      const ph = ((f + k * 1.25) % 6) / 6;
      const sx = ((hash1(k * 7, c.seed + 31) - 0.5) * 2.05) * hw - ph * (13 + (k % 3) * 4);
      const sy = -2 - ph * 14 - Math.sin(ph * Math.PI) * (6 + (k % 4) * 2.5);
      const rx = Math.round(c.X(sx)), ry = Math.round(c.Y(sy));
      c.buf.set(rx, ry, ph < 0.48 ? P.cloud[0]! : ph < 0.80 ? P.cloud[1]! : P.jade[0]!);
      if (k % 2 === 0 && ph < 0.78) c.buf.set(rx - 1, ry + 1, P.jade[0]!);
    }
  },
});

// --- live Shiraito millrace sluice whitewater foam & splash pearls ------------------------------

export interface MillRaceFlowP {
  /** Local x of the waterwheel hub relative to the waterfall lip (matches `millrace.wheelX`). */
  wheelX: number;
  /** Spillway throat width, px (default 66). */
  w?: number;
  /** 0..5 seamless 6-frame westward rushing foam & arcing pearl loop. */
  frame?: number;
}

/** Brisk foaming whitewater curls & arcing splash pearls racing westward along Shiraito's millrace sluice into the cliff plunge. */
export const millraceflow = definePainter<MillRaceFlowP>("millraceflow", {
  bounds(p) {
    const hw = (p.w ?? 66) * 0.5;
    return [-hw - 22, -26, p.wheelX + 46, 30];
  },
  paint(c, p) {
    const f = ((p.frame ?? 0) % 6 + 6) % 6;
    const pfA = f / 6, pfB = ((f + 3) % 6) / 6;
    const wA = 0.5 - 0.5 * Math.cos((f / 6) * Math.PI * 2);
    const ang = (f / 6) * Math.PI * 2;
    const wx = p.wheelX;
    const hw = (p.w ?? 66) * 0.5;
    // Exact 1:1 elevation parity with `millrace` catch-basin & sloping cedar sluice bed
    const bedAt = (lx: number): number => {
      if (lx >= wx - 42) return 1;
      const u = clamp((wx - 42 - lx) / Math.max(1, wx - 42 + 16), 0, 1);
      return 1 + Math.pow(u, 1.15) * 13.5;
    };

    // 1. Round 86 (W-HUNT-86-05): Westward-rushing foaming whitewater ribbons strictly inside the wooden sluice trough
    // east of NB3 `shiraito-sluice-lip` (lx >= hw * 0.62) so zero flat white foam stripes paint over the carved NB3 lip!
    fill(c, hw * 0.62, -8, wx + 32, 22, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const bed = bedAt(lx);
      const dy = ly - bed;
      const inBasin = lx >= wx - 46 && lx <= wx + 28;
      const topLim = inBasin ? -4.2 : -3.4;
      const botLim = inBasin ? 3.8 : 3.2;
      if (dy < topLim || dy > botLim) return 0;
      // Seamless 2-phase westward-racing foam streaks (scrolls left toward cliff plunge!)
      const nA = fbm((lx + pfA * 44) / 10, dy / 3.4, c.seed + 17, 2);
      const nB = fbm((lx + pfB * 44) / 10, dy / 3.4, c.seed + 17, 2);
      const foam = wA * nA + (1 - wA) * nB;
      // Extra turbulent boil directly under the descending west buckets & right at the cliff spillway throat
      const wheelBoil = Math.exp(-Math.pow((lx - (wx - 14)) / 24, 2)) * 0.22;
      const lipCurl = Math.exp(-Math.pow((lx + 4) / 22, 2)) * 0.26;
      const v = foam + wheelBoil + lipCurl;
      if (dy < -1.8 && v < 0.62) return 0;
      if (v > 0.72) return P.cloud[0]!;
      if (v > 0.58 && ((x + y) & 1) === 0) return P.cloud[1]!;
      if (v > 0.48 && ((x + y) & 1) === 0) return P.jade[0]!;
      return 0;
    });

    // 2. 14 sparkling whitewater splash pearls arcing westward down the chute & leaping over the cliff lip
    for (let k = 0; k < 14; k++) {
      const ph = ((f + k * 1.45) % 6) / 6;
      const startX = k < 6 ? wx - 28 + hash1(k * 7, c.seed + 29) * 44 : -4 + hash1(k * 11, c.seed + 31) * (wx - 22);
      const px = startX - ph * (24 + (k % 3) * 10);
      const py = bedAt(px) - 2 - Math.sin(ph * Math.PI) * (7 + (k % 4) * 3.5) + Math.sin(ang + k) * 0.8;
      const rx = Math.round(c.X(px)), ry = Math.round(c.Y(py));
      c.buf.set(rx, ry, ph < 0.45 ? P.cloud[0]! : ph < 0.78 ? P.cloud[1]! : P.jade[0]!);
      if (k % 3 === 0 && ph > 0.15 && ph < 0.85) c.buf.set(rx + 1, ry, P.jade[0]!);
    }
  },
});

// --- live billowing waterfall plunge mist plumes (Shiraito Village cliff cascade) --------------

export interface PlungePlumeP {
  /** Horizontal plume spread, px. */
  w: number;
  /** Vertical mist billow height, px. */
  h: number;
  /** "mid" (side spray veil beside wet cliff buttress) or "cloud" (billowing lower mist plunge bloom). */
  mode?: "mid" | "cloud";
  /** 0..5 seamless 6-frame surging mist billow loop. */
  frame?: number;
}

/** Billowing multi-lobe whitewater & pale-jade waterfall plunge mist plumes w/ sparkling upward spray droplets. */
export const plungeplume = definePainter<PlungePlumeP>("plungeplume", {
  bounds(p) {
    return [-p.w * 0.64 - 18, -p.h * 0.62 - 14, p.w * 0.64 + 18, p.h * 0.58 + 14];
  },
  paint(c, p) {
    const f = ((p.frame ?? 0) % 6 + 6) % 6;
    const isCloud = (p.mode ?? "cloud") === "cloud";
    const pfA = f / 6, pfB = ((f + 3) % 6) / 6;
    const wA = 0.5 - 0.5 * Math.cos((f / 6) * Math.PI * 2);
    const ang = (f / 6) * Math.PI * 2;
    const hw = p.w * 0.5, hh = p.h * 0.5;

    // 1. Asymmetric diagonally-curling mist-plume wisps billowing organically off both flanks of Shiraito's 66px cascade
    //    (vertically staggered diagonal curl — ZERO flat horizontal bar at 0.5x Shiraito zoom, Bayer-translucent!)
    const lobes: [number, number, number, number][] = isCloud
      ? [[-0.56, -0.26, 0.42, 0.36], [-0.28, 0.08, 0.44, 0.40], [0.46, 0.24, 0.44, 0.38], [0.24, -0.18, 0.38, 0.36]]
      : [[-0.50, -0.22, 0.40, 0.38], [0.48, 0.22, 0.38, 0.40], [-0.30, 0.26, 0.34, 0.34], [0.30, -0.24, 0.32, 0.32]];
    fill(c, -hw - 12, -hh - 8, hw + 12, hh + 8, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const nx = lx / Math.max(12, hw), ny = ly / Math.max(8, hh);
      let env = 0;
      for (const [cx, cy, rx, ry] of lobes) {
        // Soft horizontal shear + slight upward drift for curling spray clouds
        const dx = (nx - cx) / rx;
        const dy = (ny - cy - Math.abs(nx) * 0.10) / ry;
        const d = Math.hypot(dx, dy);
        if (d < 1.0) env = Math.max(env, (1 - d * d) * (1 - d * 0.25));
      }
      if (env < 0.06) return 0;
      // Outward + upward billowing noise (scrolls gently outward from waterfall centerline & upward!)
      const dir = lx < 0 ? -1 : 1;
      const nA = fbm((lx - dir * pfA * 18) / 14, (ly + pfA * 22) / 9, c.seed + 19, 2);
      const nB = fbm((lx - dir * pfB * 18) / 14, (ly + pfB * 22) / 9, c.seed + 19, 2);
      const billow = wA * nA + (1 - wA) * nB;
      // Round 83 (W-HUNT-83-06): Fine wispy feathery spray mist beside Shiraito's cliff cascade (eliminates cartoon
      // round white puff clouds beside the NB3 pulley while preserving lively waterwheel churn & airborne spray!)
      const centerAtten = isCloud ? (0.62 + 0.36 * Math.min(1, Math.abs(nx) * 1.45)) : (0.48 + 0.50 * Math.min(1, Math.abs(nx) * 1.65));
      const cov = env * centerAtten * (0.28 + 0.96 * billow);
      const fine = vnoise((lx - dir * pfA * 10) / 2.6, (ly + pfA * 12) / 2.6, c.seed + 61);
      const v = cov + (fine - 0.5) * 0.26;
      if (v < 0.50) return 0;
      if (v > 0.80) return P.cloud[0]!;
      if (v > 0.64) return P.cloud[1]!;
      return bayer4(x, y) > 0.28 ? P.cloud[2]! : 0;
    });

    // 2. Sparkling parabolic mist & spray droplets kicking cleanly outward into the canyon air
    const count = isCloud ? 22 : 16;
    for (let k = 0; k < count; k++) {
      const side = (k % 2 === 0) ? -1 : 1;
      const ph = ((f + k * 1.35) % 6) / 6;
      const dx = side * (hw * (0.44 + 0.46 * hash1(k * 7, c.seed + 37)) + ph * 22);
      const dy = (hash1(k * 11, c.seed + 41) - 0.40) * hh * 0.85 - Math.sin(ph * Math.PI) * (12 + (k % 4) * 4) + Math.sin(ang + k) * 1.5;
      const rx = Math.round(c.X(dx)), ry = Math.round(c.Y(dy));
      c.buf.set(rx, ry, ph < 0.42 ? P.cloud[0]! : ph < 0.76 ? P.cloud[1]! : P.jade[0]!);
    }
  },
});

// --- live swaying hanging cliff vines (Shiraito bluff & Kumoji west arch) -----------------------

export interface SwayVineP {
  /** Horizontal cluster width, px. */
  w: number;
  /** Maximum vine drop length, px. */
  h: number;
  /** Number of hanging vine tendrils (default 4). */
  count?: number;
  /** Phase offset in radians. */
  phase?: number;
  /** 0..5 seamless 6-frame canyon-updraft vine sway loop. */
  frame?: number;
}

/** Graceful leafy emerald-pine cliff vines undulating softly in canyon updrafts beneath rock overhangs. */
export const swayvine = definePainter<SwayVineP>("swayvine", {
  bounds(p) {
    return [-p.w / 2 - 14, -4, p.w / 2 + 14, p.h + 10];
  },
  paint(c, p) {
    const f = ((p.frame ?? 0) % 6 + 6) % 6;
    const ph = p.phase ?? 0;
    const ang = (f / 6) * Math.PI * 2 + ph;
    const n = Math.max(2, p.count ?? 4);
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? i / (n - 1) - 0.5 : 0;
      const vx = u * p.w + (hash1(i * 11, c.seed + 7) - 0.5) * 10;
      const vLen = p.h * (0.58 + 0.42 * hash1(i * 13 + 3, c.seed + 19));
      const vPh = ph + i * 1.35;
      for (let y = 0; y <= vLen; y++) {
        const prog = y / Math.max(1, vLen);
        const sway = Math.sin(ang + vPh - prog * 2.4) * (1.2 + prog * 5.2) + Math.sin(prog * 5.0 + i) * 1.1;
        const sx = Math.round(c.X(vx + sway));
        const sy = Math.round(c.Y(y));
        c.buf.set(sx, sy, prog < 0.28 ? P.pine[3]! : prog < 0.72 ? P.pine[2]! : P.moss[4]!);
        // Connected leafy sprigs alternating along the swaying tendril
        if (y > 4 && y < vLen - 3 && (y % 7 === (i * 2) % 7)) {
          const side = ((y + i) % 2 === 0) ? 1 : -1;
          c.buf.set(sx + side, sy, P.moss[4]!);
          c.buf.set(sx + side, sy + 1, P.pine[2]!);
        }
      }
    }
  },
});

// --- the rice terraces behind (P3) --------------------------------------------------------------

export interface PaddiesP {
  /** Width and how many terraces step down; anchor at the top terrace's left end. */
  w: number;
  steps: number;
  /** Rise of each terrace, px. */
  rise?: number;
}

/** Organic curved Yuanyang/Shanshui misty gorge rock terraces stepping into valley mist (zero box edges). */
export const paddies = definePainter<PaddiesP>("paddies", {
  bounds(p) {
    return [-28, -28, p.w + 28, p.steps * (p.rise ?? 34) + 64];
  },
  paint(c, p) {
    const rise = p.rise ?? 34;
    const b = c.buf, seed = c.seed;
    const totalH = p.steps * rise;
    for (let i = 0; i < p.steps; i++) {
      const v = i / Math.max(1, p.steps - 1);
      const y0 = i * rise;
      // Sweeping organic amphitheater mountain shoulder: narrower tucked behind village cliff,
      // fanning asymmetrically down into the misty gorge so zero two terraces align vertically!
      const smoothV = v * v * (3 - 2 * v);
      const cx = p.w * (0.48 + 0.06 * Math.sin(i * 1.15 + seed * 0.1)) + (hash1(i + 3, seed + 17) - 0.5) * 44;
      const halfW = p.w * (0.28 + 0.21 * smoothV) * (0.86 + 0.24 * hash1(i + 11, seed + 19));
      const xMin = cx - halfW - 14;
      const xMax = cx + halfW + 14;
      const X0 = Math.max(b.ox, Math.floor(c.X(xMin))), X1 = Math.min(b.x1, Math.ceil(c.X(xMax)));
      const Y0 = Math.max(b.oy, Math.floor(c.Y(y0 - 24))), Y1 = Math.min(b.y1, Math.ceil(c.Y(y0 + rise + 28)));
      if (X0 >= X1 || Y0 >= Y1) continue;
      // Soft valley-mist veil thickening progressively toward the lower terraces
      const baseFog = clamp((v - 0.42) / 0.58, 0, 1);
      for (let x = X0; x < X1; x++) {
        const lx = c.lx(x + 0.5);
        const u = (lx - cx) / Math.max(1, halfW);
        const au = Math.abs(u);
        const edgeJitter = (vnoise1(lx / 28 + i * 4.3, seed + 23) - 0.5) * 0.16;
        if (au > 1.0 + edgeJitter) continue;
        // Curved valley bowl: center dips softly while left & right flanks sweep upward into gorge rock
        const bowl = Math.cos(clamp(u, -1, 1) * Math.PI * 0.5) * (12 + i * 2.2);
        const curve = (fbm1(lx / 120 + i * 2.3, seed + 31, 2) - 0.5) * 11;
        const rimY = y0 + bowl + curve;
        // Water crescent narrows gracefully toward the mossy karst rock flanks (zero uniform horizontal stripe!)
        const flankTaper = clamp(1 - au * au * 1.08, 0, 1);
        const waterH = flankTaper * (4.2 + 2.8 * vnoise1(lx / 42 + i * 3, seed + 37));
        const edgeMist = clamp((au - (0.68 + edgeJitter * 0.5)) / 0.34, 0, 1);
        for (let y = Y0; y < Y1; y++) {
          const ly = c.ly(y + 0.5);
          const dy = ly - rimY;
          const wallH = rise + 10 + 7 * vnoise1(lx / 36 + i * 5, seed + 53);
          if (dy < 0 || dy > wallH) continue;
          // Organic bottom & lateral valley mist dissolution (ZERO rectangular box edges, ZERO grey halo tails!)
          const mistN = vnoise(lx / 22, ly / 12, seed + 59);
          const botFade = clamp((ly - totalH * 0.56) / Math.max(1, totalH * 0.44), 0, 1);
          const edgeCut = clamp(edgeMist * 1.15 + botFade * 0.92 + (mistN - 0.5) * 0.42, 0, 1);
          if (edgeCut > 0.68) continue;
          const fog = clamp(Math.max(edgeMist * 0.85, baseFog * 0.65 + botFade * 0.60) + (mistN - 0.5) * 0.26, 0, 1);
          // Subtle mist-muted flooded jade-celadon water crescent (harmonized with back-plane cliffwall)
          if (dy < waterH) {
            const shoot = dy > 1.6 && ((Math.floor(lx / 6 + i * 2) + Math.floor(dy / 2)) % 3 === 0) && vnoise(lx / 5, ly / 3, seed + 41) > 0.62;
            if (shoot) { b.set(x, y, fog > 0.38 ? P.range[3]! : P.pine[3]!); continue; }
            const glint = vnoise(lx / 26, ly / 3.5, seed + 43);
            if (fog > 0.36) b.set(x, y, glint > 0.56 ? P.range[1]! : P.range[2]!);
            else b.set(x, y, dy < 1.2 ? P.range[1]! : glint > 0.58 ? P.jade[1]! : P.range[2]!);
            continue;
          }
          // Mossy limestone stone-retaining bund wall (carved gorge rock + weathered moss, NOT flat lime!)
          const bd = dy - waterH;
          const mn = vnoise(lx / 7, ly / 4.5, seed + 47 + i);
          const stoneM = vnoise(lx / 11 + i * 3, ly / 6, seed + 61);
          const isMossCap = bd < 3.4 + 2.4 * mn;
          const isRockWall = bd >= 4.2 && (stoneM > 0.36 || au > 0.55);
          if (fog > 0.42) {
            const rt = clamp(0.36 + (bd / Math.max(1, wallH)) * 0.32 + (0.5 - mn) * 0.16, 0.24, 0.78);
            b.set(x, y, tone(P.range, rt, x, y, 0.12));
          } else if (isMossCap) {
            b.set(x, y, mn > 0.56 ? P.moss[4]! : mn > 0.30 ? P.moss[5]! : P.pine[3]!);
          } else if (isRockWall) {
            // Weathered stacked karst retaining stones matching cliffwall's cool grey-slate geology
            const course = Math.floor(bd / 6.5);
            const inC = bd % 6.5;
            const joint = inC < 1.1 || (((lx + course * 9) % 16) + 16) % 16 < 1.1;
            const kt = clamp(0.42 + (bd / Math.max(1, wallH)) * 0.34 + (joint ? 0.16 : (0.5 - stoneM) * 0.22), 0.24, 0.88);
            b.set(x, y, tone(P.karst, kt, x, y, 0.12));
          } else {
            const mt = clamp(0.48 + (bd / Math.max(1, wallH)) * 0.38 + (0.5 - mn) * 0.20, 0.30, 0.94);
            b.set(x, y, mt > 0.72 ? P.pine[3]! : tone(P.moss, mt, x, y, 0.12));
          }
        }
      }
    }
  },
});
