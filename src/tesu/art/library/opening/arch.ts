// Mountain stone-arch viaducts for Gate Road (op.arch): weathered limestone masonry arches painted
// directly onto the play plate at z -2 (behind the z -1 karst pillars and z 0 road/cliff rock), so
// every arch springer dives deep inside solid cliff rock with zero floating feet, zero sticker
// cut-outs, and exact top-edge conformity to the climbing Gate Road slope.

import { definePainter } from "../../painter.ts";
import { P } from "../../palette.ts";
import { clamp, fbm1, hash, hash1, tone, vnoise, vnoise1 } from "../../raster.ts";
import { yAt } from "./kit.ts";
import { MIST_STEP, mistBand, mistCut } from "./mistfoot.ts";

export interface ArchP {
  /** Clear arch opening horizontal span [x0, x1] in local px (x0 < x1). */
  x0: number;
  x1: number;
  /** How far masonry extends left of x0 and right of x1 deep into flanking rock abutments, px. */
  padL?: number;
  padR?: number;
  /** Top polyline [x, y, ...] in local px following the road deck above. */
  top: number[];
  /** Local y of the arch opening's highest point (intrados crown). */
  crownY: number;
  /** Local y where the arch curve springs from the rock abutments (> crownY). */
  springY: number;
  /** Lowest local y of the masonry piers buried inside the abutments. */
  botY: number;
  /** Thickness of the radial stone voussoir arch ring, px (default 62). */
  ring?: number;
  /** Thickness of the dark shaded inner arch soffit rim, px (default 14). */
  soffit?: number;
  /** Valley mist fade start y and span, matching op.rock. */
  fadeY?: number;
  fadeH?: number;
  /** Moss intensity along mortar joints and extrados, 0..1 (default 0.6). */
  veg?: number;
}

export const arch = definePainter<ArchP>("op.arch", {
  bounds(p) {
    const padL = p.padL ?? 220;
    const padR = p.padR ?? 220;
    let minTop = Infinity;
    for (let i = 1; i < p.top.length; i += 2) minTop = Math.min(minTop, p.top[i]!);
    return [p.x0 - padL - 4, minTop - 6, p.x1 + padR + 4, p.botY + 6];
  },
  paint(c, p) {
    const b = c.buf, d = c.d, seed = c.seed;
    const padL = p.padL ?? 220;
    const padR = p.padR ?? 220;
    const leftX = p.x0 - padL;
    const rightX = p.x1 + padR;
    const cx = (p.x0 + p.x1) * 0.5;
    const rx = Math.max(16, (p.x1 - p.x0) * 0.5);
    const ry = Math.max(16, p.springY - p.crownY);
    const ring = p.ring ?? 62;
    const soffit = p.soffit ?? 14;
    const veg = p.veg ?? 0.6;
    const fadeY = p.fadeY, fadeH = p.fadeH ?? 90;
    const avgR = (rx + ry) * 0.5;
    // Odd voussoir count so a central keystone sits cleanly at the crown
    const nV = Math.max(15, (Math.round((p.x1 - p.x0) / 40) | 1));
    const px = 1 / Math.max(d, 0.25);

    let minTop = Infinity;
    for (let i = 1; i < p.top.length; i += 2) minTop = Math.min(minTop, p.top[i]!);

    const X0 = Math.max(b.ox, Math.floor(c.X(leftX)));
    const X1 = Math.min(b.x1, Math.ceil(c.X(rightX)));
    const Y0 = Math.max(b.oy, Math.floor(c.Y(minTop - 2)));
    const Y1 = Math.min(b.y1, Math.ceil(c.Y(p.botY + 2)));
    if (X0 >= X1 || Y0 >= Y1) return;

    const K = P.karst;
    const S = P.stone;
    const M = P.moss;

    // the mist line's rolling wave per column, and the fog below it (0 above the line)
    const fyAt = (lx: number): number => fadeY !== undefined
      ? fadeY + (vnoise1(lx / 220, seed + 205) - 0.5) * fadeH * 0.42 + (vnoise1(lx / 61, seed + 206) - 0.5) * fadeH * 0.16
      : Infinity;
    const fogAt = (fy: number, ly: number): number => (ly > fy ? clamp((ly - fy) / fadeH, 0, 1) : 0);
    // One column of the arch (null where nothing is painted): its road line and, inside the clear
    // span, the elliptical opening (open air beneath the intrados between x0 and x1). Shared by the
    // main pass and the mist pass so both walk the same pixels.
    const colOf = (x: number): { lx: number; topY: number; inSpan: boolean; openY: number } | null => {
      const lx = c.lx(x + 0.5);
      if (lx < leftX || lx > rightX) return null;
      // Softly irregular vertical edge on the outer pier tails (buried inside z -1 rock)
      if (clamp((lx - leftX) / 28, 0, 1) <= 0 || clamp((rightX - lx) / 28, 0, 1) <= 0) return null;
      const u = (lx - cx) / rx;
      const inSpan = Math.abs(u) < 1;
      return { lx, topY: yAt(p.top, lx), inSpan, openY: inSpan ? p.springY - ry * Math.sqrt(Math.max(0, 1 - u * u)) : p.botY + 100 };
    };

    for (let x = X0; x < X1; x++) {
      const col = colOf(x);
      if (!col) continue;
      const { lx, topY, inSpan, openY } = col;

      // Cast shadow from flanking karst cliff abutments wrapping the arch ends
      const abutDistL = Math.max(0, lx - (p.x0 - 20));
      const abutDistR = Math.max(0, (p.x1 + 20) - lx);
      const abutShadow =
        0.24 * Math.exp(-abutDistL / 105) +
        0.18 * Math.exp(-abutDistR / 95);

      // Vertical water seepage streak along the masonry face
      const drip = vnoise1(lx / 14, seed + 51);
      const dripStr = drip > 0.66 ? (drip - 0.66) * 0.55 : 0;

      // Mist threshold per column matching op.rock's rolling horizon wave
      const fy = fyAt(lx);

      const colY0 = Math.max(Y0, Math.floor(c.Y(topY)));
      const colY1 = Math.min(Y1, Math.ceil(c.Y(Math.min(p.botY, inSpan ? openY + 1 : p.botY))));
      for (let y = colY0; y < colY1; y++) {
        const ly = c.ly(y + 0.5);
        if (ly < topY || ly > p.botY) continue;
        if (inSpan && ly > openY) continue;

        // the mist eats the pier feet in torn shreds (mistfoot.ts)
        const fog = fogAt(fy, ly);
        if (fog > 0 && mistCut(fog, lx, ly, seed)) continue;

        const depth = ly - topY;
        // Normalized distance from the arch intrados curve
        const ex = (lx - cx) / rx;
        const ey = (ly - p.springY) / ry;
        const aboveSpring = ly <= p.springY;
        const rad = aboveSpring ? Math.hypot(ex, ey) : Math.abs(ex);
        const rPx = (rad - 1) * avgR;

        // 1. Deep recessed arch underside soffit rim (gives bold architectural silhouette over mist)
        if (rPx >= 0 && rPx < soffit + (aboveSpring ? 0 : -4)) {
          const su = rPx / Math.max(1, soffit);
          // Slight cool morning bounce light on the right springer intrados; deep charcoal under left/crown
          const bounce = ex > 0.25 && su < 0.45 ? -0.10 * (ex - 0.25) : 0;
          let st = 0.88 - su * 0.16 + bounce + (vnoise(lx / 8, ly / 8, seed + 61) - 0.5) * 0.08;
          if (fog > 0) st *= 1 - fog * 0.7;
          b.set(x, y, tone(K, clamp(st, 0.2, 0.98), x, y, 0.12));
          continue;
        }

        // 2. Radial stone voussoir arch ring (with proud central keystone & interlocked extrados)
        let inRing = false;
        let t = 0.52;
        let useWarm = false;
        let isMoss = false;

        if (aboveSpring && rPx >= soffit - 1 && rPx < ring + 14) {
          const ang = Math.atan2(-ey, ex); // 0 (right) .. PI (left)
          const vf = (ang / Math.PI) * nV;
          const vi = clamp(Math.floor(vf), 0, nV - 1);
          const vLocal = vf - vi;
          const isKeystone = vi === ((nV - 1) >> 1);
          // Alternating slightly taller/shorter voussoirs interlock naturally into the spandrel courses
          const outerR = ring + (isKeystone ? 11 : (vi & 1 ? 5 : -3)) + (vnoise1(ang * 12, seed + 17) - 0.5) * 4;
          if (rPx < outerR) {
            inRing = true;
            const vTone = hash1(vi, seed + 11);
            const rNorm = (rPx - soffit) / Math.max(1, outerR - soffit);
            // Sunlit from upper-left: left/upper extrados catches light, right/lower turns cooler
            const sun = -0.11 * Math.cos(ang - 0.85);
            t = 0.42 + (vTone - 0.5) * 0.24 + sun + abutShadow + dripStr * 0.5;
            // Crisp radial mortar joints between wedge blocks
            const jointPx = Math.min(vLocal, 1 - vLocal) * (Math.PI * avgR / nV);
            if (jointPx < Math.max(1.8, px * 0.95)) t += 0.28;
            else if (vLocal < 0.14) t -= 0.07; // sunlit bevel next to mortar
            // Extrados top bevel / recess line where ring meets spandrel
            if (outerR - rPx < Math.max(2.2, px * 1.1)) t += 0.22;
            else if (outerR - rPx < 7 && ang > 0.35 && ang < Math.PI - 0.35) t -= 0.09;
            // Subtle warm weathered limestone on sunlit voussoirs (blends with Foxiang Ge stone & karst)
            useWarm = vTone > 0.38 && t < 0.50;
            // Occasional moss clinging along the upper extrados groove
            if (veg > 0.1 && outerR - rPx < 9 && vnoise(lx / 18, ly / 16, seed + 71) > 0.72 - veg * 0.28) {
              isMoss = true;
              t = clamp(0.36 + rNorm * 0.26 + abutShadow * 0.6, 0.16, 0.86);
            }
          }
        }

        // 3. Weathered horizontal ashlar spandrel masonry (and buried abutment stonework)
        if (!inRing) {
          const courseH = 21;
          const wobbleY = (fbm1(lx / 240, seed + 21, 2) - 0.5) * 5;
          const cy = ly + wobbleY;
          const row = Math.floor(cy / courseH);
          const ryIn = cy - row * courseH;
          const blockW = 54 + 26 * hash1(row, seed + 22);
          const rowOff = hash1(row, seed + 23) * blockW * 3.7;
          const bx = lx + rowOff;
          const col = Math.floor(bx / blockW);
          const bxIn = bx - col * blockW;
          const bVar = hash(row, col, seed + 24);
          const bWarm = hash(row, col, seed + 25);

          // Cast shadow directly beneath the overhanging Gate Road kerb lip
          const roadShadow = depth < 24 ? 0.28 * (1 - depth / 24) : 0;
          // Dressed cornice / stringcourse molding 14..32 px below road deck
          const inCornice = depth >= 14 && depth < 32;

          t = 0.48 + (bVar - 0.5) * 0.22 + roadShadow + abutShadow + dripStr * (0.4 + 0.6 * clamp(depth / 180, 0, 1));
          if (inCornice) {
            t -= 0.09;
            if (depth > 28) t += 0.22; // shadow under cornice projection
          }

          // Horizontal bed mortar & staggered vertical joints
          const hJoint = Math.min(ryIn, courseH - ryIn);
          const vJoint = Math.min(bxIn, blockW - bxIn);
          if (hJoint < Math.max(1.6, px * 0.85) || vJoint < Math.max(1.6, px * 0.85)) {
            t += 0.26;
          } else {
            if (ryIn < 4.2) t -= 0.08; // sunlit top edge of course
            if (courseH - ryIn < 3.5) t += 0.08; // shaded underside of course
            if (bxIn < 4.0) t -= 0.05; // sunlit left edge of stone
          }

          // Micro weathered stone grain (chipped blocks, slight pitting)
          t += (vnoise(lx / 9, ly / 7, seed + 31) - 0.5) * 0.10;
          useWarm = bWarm > 0.44 && t < 0.52;

          // Creeping moss nestled in horizontal mortar ledges & hanging down from the road lip
          if (veg > 0.1) {
            const mNoise = vnoise(lx / 22, ly / 18, seed + 81);
            const lipHang = depth < 28 + 38 * vnoise1(lx / 32, seed + 82) && mNoise > 0.66 - veg * 0.26;
            const seamMoss = ryIn < 5.5 && mNoise > 0.72 - veg * 0.28 && depth < 240;
            if (lipHang || seamMoss) {
              isMoss = true;
              t = clamp(0.36 + (ryIn / courseH) * 0.25 + roadShadow * 0.6 + abutShadow * 0.5, 0.16, 0.88);
            }
          }
        }

        // Depth darkening down the gorge piers
        t += 0.10 * (1 - Math.exp(-depth / 360));
        if (fog > 0) t *= 1 - fog * 0.7;

        if (isMoss) {
          b.set(x, y, tone(M, clamp(t, 0.14, 0.92), x, y, 0.12));
        } else if (useWarm && t < 0.50) {
          b.set(x, y, tone(S, clamp(t * 0.92, 0.1, 0.92), x, y, 0.12));
        } else {
          b.set(x, y, tone(K, clamp(t, 0.08, 0.96), x, y, 0.12));
        }
      }
    }

    // The mist foot, layered: what is left of the piers below the mist line steps paler and cooler
    // band by band (only the arch's own pixels: the shreds the mist ate show what lies behind)
    if (fadeY === undefined) return;
    for (let x = X0; x < X1; x++) {
      const col = colOf(x);
      if (!col) continue;
      const fy = fyAt(col.lx);
      const colY0 = Math.max(Y0, Math.floor(c.Y(Math.max(col.topY, fy))));
      const colY1 = Math.min(Y1, Math.ceil(c.Y(Math.min(p.botY, col.inSpan ? col.openY + 1 : p.botY))));
      for (let y = colY0; y < colY1; y++) {
        const ly = c.ly(y + 0.5);
        if (ly < col.topY || ly > p.botY || (col.inSpan && ly > col.openY)) continue;
        const fog = fogAt(fy, ly);
        if (fog <= 0 || mistCut(fog, col.lx, ly, seed)) continue;
        const band = mistBand(fog, col.lx, ly, seed);
        const v = b.get(x, y);
        if (band > 0 && v !== 0) b.set(x, y, MIST_STEP[band - 1]!.get(v) ?? v);
      }
    }
  },
});
