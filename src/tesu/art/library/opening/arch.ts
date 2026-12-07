// Mountain stone-arch viaducts for Gate Road (op.arch): rough-hewn weathered limestone/karst
// masonry arches painted directly onto the play plate at z -2 (behind the z -1 karst pillars and
// z 0 road/cliff rock), so every arch springer dives deep inside solid cliff rock with zero
// floating feet, zero sticker cut-outs, and exact top-edge conformity to the climbing Gate Road.
// Shares rock-tex.ts mineral grain and unified karst/aged-sandstone value ramps with Gate Road
// cliffs and the Ink Palace terrace (never flat smooth beige blocks).

import { definePainter } from "../../painter.ts";
import { P, paletteRGBA } from "../../palette.ts";
import { clamp, fbm1, hash, hash1, tone, vnoise, vnoise1 } from "../../raster.ts";
import { yAt } from "./kit.ts";
import { MIST_STEP, mistBand, mistCut } from "./mistfoot.ts";
import { ROCK_TEX_H, ROCK_TEX_W, rockTexData } from "./rock-tex.ts";

// Fast luminance LUT over rock-tex.ts so every arch voussoir and spandrel stone inherits crisp
// natural limestone pitting, micro-fractures, and chisel grain matching op.rock and palace-terrace.
const GRAIN_LUT = new Float32Array(256);
(() => {
  const rgba = paletteRGBA();
  for (let i = 1; i < 256; i++) {
    const lum = (0.299 * rgba[i * 4]! + 0.587 * rgba[i * 4 + 1]! + 0.114 * rgba[i * 4 + 2]!) / 255;
    GRAIN_LUT[i] = clamp(1 - (lum - 0.12) / 0.78, 0, 1);
  }
})();

function sampleStoneGrain(lx: number, ly: number, idA: number, idB: number, seed: number): number {
  const u0 = hash(idA, idB, seed + 401) * ROCK_TEX_W;
  const v0 = hash(idA, idB, seed + 402) * ROCK_TEX_H;
  const fx = hash(idA, idB, seed + 403) < 0.5 ? 1 : -1;
  const fy = hash(idA, idB, seed + 404) < 0.5 ? 1 : -1;
  const tx = ((Math.floor(u0 + fx * lx * 0.92) % ROCK_TEX_W) + ROCK_TEX_W) % ROCK_TEX_W;
  const ty = ((Math.floor(v0 + fy * ly * 0.92) % ROCK_TEX_H) + ROCK_TEX_H) % ROCK_TEX_H;
  return GRAIN_LUT[rockTexData()[ty * ROCK_TEX_W + tx]!]! - 0.5;
}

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
    const soffit = (p.soffit ?? 14) + 5;
    const veg = p.veg ?? 0.6;
    const fadeY = p.fadeY, fadeH = p.fadeH ?? 90;
    const avgR = (rx + ry) * 0.5;
    // Rough-hewn architectural voussoirs (~24 px wide, odd count so a proud keystone sits at crown)
    const nV = Math.max(21, (Math.round((p.x1 - p.x0) / 24) | 1));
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
    const E = P.earth;
    const M = P.moss;
    const PN = P.pine;

    const fyAt = (lx: number): number => fadeY !== undefined
      ? fadeY + (vnoise1(lx / 220, seed + 205) - 0.5) * fadeH * 0.42 + (vnoise1(lx / 61, seed + 206) - 0.5) * fadeH * 0.16
      : Infinity;
    const fogAt = (fy: number, ly: number): number => (ly > fy ? clamp((ly - fy) / fadeH, 0, 1) : 0);

    const colOf = (x: number): { lx: number; topY: number; inSpan: boolean; openY: number } | null => {
      const lx = c.lx(x + 0.5);
      if (lx < leftX || lx > rightX) return null;
      if (clamp((lx - leftX) / 28, 0, 1) <= 0 || clamp((rightX - lx) / 28, 0, 1) <= 0) return null;
      const u = (lx - cx) / rx;
      const inSpan = Math.abs(u) < 1;
      return { lx, topY: yAt(p.top, lx), inSpan, openY: inSpan ? p.springY - ry * Math.sqrt(Math.max(0, 1 - u * u)) : p.botY + 100 };
    };

    for (let x = X0; x < X1; x++) {
      const col = colOf(x);
      if (!col) continue;
      const { lx, topY, inSpan, openY } = col;

      // Deep ambient occlusion & cast shadow from flanking craggy karst abutments (stronger on east
      // shoulder where Span 3 keys into the dark Ink Palace mountain massif)
      const abutDistL = Math.max(0, lx - (p.x0 - 24));
      const abutDistR = Math.max(0, (p.x1 + 24) - lx);
      const abutShadow =
        0.30 * Math.exp(-abutDistL / 115) +
        0.32 * Math.exp(-abutDistR / 118);

      // Vertical weathered rainwater seepage streaks running down from the road kerb across
      // spandrel masonry AND voussoir stones (unifies the whole bridge face!)
      const dripA = vnoise1(lx / 11, seed + 51);
      const dripB = vnoise1(lx / 29, seed + 53);
      const dripStr = (dripA > 0.60 ? (dripA - 0.60) * 0.55 : 0) + (dripB > 0.68 ? (dripB - 0.68) * 0.35 : 0);

      // Jagged hanging moss/fern curtains tucked directly beneath the overhanging road kerb
      const hangDepth = 16 + 34 * Math.pow(vnoise1(lx / 19, seed + 82), 1.6) + 10 * vnoise1(lx / 7, seed + 83);
      const fy = fyAt(lx);

      const colY0 = Math.max(Y0, Math.floor(c.Y(topY)));
      const colY1 = Math.min(Y1, Math.ceil(c.Y(Math.min(p.botY, inSpan ? openY + 1 : p.botY))));
      for (let y = colY0; y < colY1; y++) {
        const ly = c.ly(y + 0.5);
        if (ly < topY || ly > p.botY) continue;
        if (inSpan && ly > openY) continue;

        const fog = fogAt(fy, ly);
        if (fog > 0 && mistCut(fog, lx, ly, seed)) continue;

        const depth = ly - topY;
        const ex = (lx - cx) / rx;
        const ey = (ly - p.springY) / ry;
        const aboveSpring = ly <= p.springY;
        const rad = aboveSpring ? Math.hypot(ex, ey) : Math.abs(ex);
        const rPx = (rad - 1) * avgR;

        // Road lip cast overhang shadow (deepens top masonry into the cliff's shadow)
        const roadShadow = depth < 34 ? 0.32 * Math.pow(1 - depth / 34, 1.25) : 0;

        // 1. Deep recessed barrel-vault underside soffit rim with dark masonry ribs & subtle sky bounce
        const effSoffit = soffit + (aboveSpring ? (vnoise1(lx / 18, seed + 62) - 0.5) * 2.4 : -5);
        if (rPx >= 0 && rPx < effSoffit) {
          const su = rPx / Math.max(1, effSoffit);
          const ang = Math.atan2(-ey, ex);
          const ribU = ((ang / Math.PI) * nV) % 1;
          const onRibJoint = Math.min(ribU, 1 - ribU) < 0.08;
          const bounce = ex > 0.22 && su < 0.42 ? -0.10 * (ex - 0.22) : 0;
          const grain = sampleStoneGrain(lx, ly, 91, Math.floor(rPx / 6), seed) * 0.14;
          let st = 0.94 - su * 0.16 + bounce + grain + (onRibJoint ? 0.14 : 0);
          // Darkest recessed lip right where arch ring projects over the barrel vault
          if (su > 0.78) st = Math.max(st, 0.92);
          if (fog > 0) st *= 1 - fog * 0.7;
          if (st > 0.95 && fog <= 0.1) {
            b.set(x, y, P.ink[1]!);
          } else {
            b.set(x, y, tone(K, clamp(st, 0.28, 0.99), x, y, 0.14));
          }
          continue;
        }

        // 2. Rough-hewn radial stone voussoir arch ring (weathered limestone/karst, ZERO smooth plastic!)
        let inRing = false;
        let t = 0.60;
        let mat: "karst" | "stone" | "earth" | "moss" | "pine" = "karst";

        if (aboveSpring && rPx >= effSoffit - 1 && rPx < ring + 18) {
          const ang = Math.atan2(-ey, ex); // 0 (right) .. PI (left)
          // Subtle hand-wobbly radial mortar joints
          const angWobble = (vnoise(lx / 11, ly / 11, seed + 15) - 0.5) * (0.045 / Math.max(1, nV / 21));
          const vf = ((ang + angWobble) / Math.PI) * nV;
          const vi = clamp(Math.floor(vf), 0, nV - 1);
          const vLocal = vf - vi;
          const isKeystone = vi === ((nV - 1) >> 1);
          // Irregular interlocked extrados teeth (some blocks reach further into spandrel like real masonry)
          const blockStep = isKeystone ? 11 : ((hash1(vi, seed + 16) - 0.48) * 14);
          const chipEdge = (vnoise1(ang * 26 + vi, seed + 17) - 0.5) * 4.2;
          const outerR = ring + blockStep + chipEdge;

          if (rPx < outerR) {
            inRing = true;
            const vTone = hash1(vi, seed + 11);
            const vWarm = hash1(vi, seed + 12);
            const rNorm = clamp((rPx - effSoffit) / Math.max(1, outerR - effSoffit), 0, 1);
            const grain = sampleStoneGrain(lx, ly, vi + 7, 13, seed);
            // Sunlight from upper-left: crown & left extrados catch modest light, east springer cools down
            const sun = -0.10 * Math.cos(ang - 0.88);
            // Unified weathered value range (0.50..0.82) harmonizing with karst piers & aged palace stone!
            t = 0.58 + (vTone - 0.5) * 0.22 + sun + abutShadow + roadShadow * 0.55 + dripStr * 0.42 + grain * 0.22;

            // Occasional split two-course voussoir seam on taller blocks
            const hasMidSplit = !isKeystone && vTone > 0.62 && Math.abs(rNorm - 0.54 - (vnoise1(lx / 14, seed + 19) - 0.5) * 0.08) < 0.045;

            // Crisp dark radial mortar joints & chipped stone arris bevels
            const vArc = Math.PI * (avgR + rPx) / nV;
            const jointPx = Math.min(vLocal, 1 - vLocal) * vArc;
            const isJoint = jointPx < Math.max(1.7, px * 0.95) || hasMidSplit;
            const isExtrados = outerR - rPx < Math.max(2.2, px * 1.15);
            const isIntradosLip = rPx - effSoffit < Math.max(2.0, px * 1.0);

            if (isJoint || isExtrados) {
              t = Math.max(t + 0.30, 0.86);
            } else if (isIntradosLip) {
              // Dark weathered underside edge of the voussoir overhanging the shadowed soffit
              t += 0.18;
            } else {
              // Directional chiseled bevels inside each block
              if (vLocal < 0.14 && ang > 0.25) t -= 0.10;
              if (vLocal > 0.86) t += 0.10;
              if (outerR - rPx < 6.5 && ang > 0.32 && ang < Math.PI - 0.32) t -= 0.08;
              // Occasional diagonal weathering fissure across a voussoir face
              if (d >= 0.5) {
                const cr = Math.abs(vnoise(lx / 7, ly / 6, seed + 37 + vi) - 0.5);
                if (cr < 0.022 && vTone < 0.45) t += 0.24;
              }
            }

            // Material selection: blend weathered karst + aged sandstone blocks, cooling cleanly into
            // shadowed karst near the flanking cliff abutments so rock-to-masonry joints harmonize 1:1
            if (isJoint || isExtrados || abutShadow > 0.16) {
              mat = "karst";
            } else if (vWarm > 0.86 && t < 0.60) {
              mat = "earth"; // subtle weathered sandstone vein echo of Ink Palace ashlar
              t = clamp(t + 0.14, 0.46, 0.92);
            } else if (vWarm > 0.38 && t < 0.68) {
              mat = "stone";
              t = clamp(t + 0.08, 0.38, 0.92);
            } else {
              mat = "karst";
            }

            // Creeping dark moss nestled in the extrados groove & damp radial mortar crevices
            if (veg > 0.1) {
              const mN = vnoise(lx / 13, ly / 11, seed + 71);
              const inGroove = outerR - rPx < 7.5 && mN > 0.68 - veg * 0.24;
              const inSeam = jointPx < 4.0 && mN > 0.74 - veg * 0.22;
              if (inGroove || inSeam) {
                const sunlitRim = outerR - rPx < 3.5 && ang > 0.5 && ang < Math.PI - 0.4 && mN > 0.62;
                mat = sunlitRim ? "moss" : (mN > 0.68 ? "moss" : "pine");
                t = clamp(0.46 + (1 - rNorm) * 0.24 + abutShadow * 0.5 + (sunlitRim ? -0.14 : 0.12), 0.26, 0.92);
              }
            }
          }
        }

        // 3. Weathered rough-hewn horizontal ashlar spandrel masonry (matching palace-terrace & gorge rock)
        if (!inRing) {
          const courseH = 17;
          const wobbleY = (fbm1(lx / 180, seed + 21, 2) - 0.5) * 4.5 + (vnoise1(lx / 26, seed + 27) - 0.5) * 1.4;
          const cy = ly + wobbleY;
          const row = Math.floor(cy / courseH);
          const ryIn = cy - row * courseH;
          const blockW = 36 + 24 * hash1(row, seed + 22);
          const rowOff = hash1(row, seed + 23) * blockW * 3.7;
          const bx = lx + rowOff + (vnoise1(ly / 12 + row, seed + 28) - 0.5) * 1.6;
          const colIdx = Math.floor(bx / blockW);
          const bxIn = bx - colIdx * blockW;
          const bVar = hash(row, colIdx, seed + 24);
          const bWarm = hash(row, colIdx, seed + 25);
          const grain = sampleStoneGrain(lx, ly, row, colIdx, seed);

          // Rugged stepped cornice band directly beneath the Gate Road cliff overhang
          const inCornice = depth >= 10 && depth < 25;

          t = 0.58 + (bVar - 0.5) * 0.22 + roadShadow + abutShadow + dripStr * (0.45 + 0.55 * clamp(depth / 160, 0, 1)) + grain * 0.24;
          if (inCornice) {
            t -= 0.06;
            if (depth > 21) t += 0.24; // deep cast crease beneath cornice projection
          }

          // Deep irregular mortar joints + chipped corners + directional block bevels
          const hJoint = Math.min(ryIn, courseH - ryIn);
          const vJoint = Math.min(bxIn, blockW - bxIn);
          const chippedCorner = hJoint < 3.6 && vJoint < 3.6 && bVar > 0.35;
          const isMortar = hJoint < Math.max(1.6, px * 0.88) || vJoint < Math.max(1.6, px * 0.88) || chippedCorner;

          if (isMortar) {
            t = Math.max(t + 0.30, 0.86);
          } else {
            if (ryIn < 3.5) t -= 0.09; // sunlit top arris
            if (courseH - ryIn < 3.2) t += 0.11; // shaded block underside
            if (bxIn < 3.4) t -= 0.06; // lit west edge
            if (blockW - bxIn < 3.0) t += 0.08; // shaded east edge
            // Occasional weathered crack splitting a spandrel block
            if (d >= 0.5 && bVar < 0.28) {
              const cxCrack = blockW * (0.35 + 0.3 * hash(row, colIdx, seed + 33));
              if (Math.abs(bxIn - cxCrack + (vnoise1(ly / 5, seed + 34) - 0.5) * 3) < 0.9) t += 0.26;
            }
          }

          // Stepped ashlar keying & shadowed joint modulation along the flanking abutment transitions
          const keyStep = (hash1(row, seed + 69) - 0.5) * 28;
          const nearAbutR = lx > p.x1 - 36 + keyStep;
          const nearAbutL = lx < p.x0 + 36 + keyStep;
          const abutKeyShade = nearAbutR ? clamp((lx - (p.x1 - 36 + keyStep)) / 56, 0, 1) * 0.14
            : nearAbutL ? clamp(((p.x0 + 36 + keyStep) - lx) / 56, 0, 1) * 0.12 : 0;
          t += abutKeyShade;

          if (isMortar || nearAbutR || nearAbutL || abutShadow > 0.16) {
            mat = "karst";
          } else if (bWarm > 0.78 && t < 0.60) {
            mat = "earth";
            t = clamp(t + 0.12, 0.42, 0.92);
          } else if (bWarm > 0.40 && t < 0.66) {
            mat = "stone";
            t = clamp(t + 0.06, 0.36, 0.92);
          } else {
            mat = "karst";
          }

          // Organic creeping dark moss & hanging cliff tendrils from road overhang and horizontal seams
          if (veg > 0.1) {
            const mNoise = vnoise(lx / 14, ly / 12, seed + 81);
            const mFine = vnoise(lx / 5, ly / 5, seed + 84);
            const lipHang = depth < hangDepth && (mNoise * 0.72 + mFine * 0.28) > 0.62 - veg * 0.22;
            const seamMoss = ryIn < 4.5 && mNoise > 0.72 - veg * 0.24 && depth < 220;
            if (lipHang || seamMoss) {
              const topLit = (lipHang && depth < 10) || (seamMoss && ryIn < 2.2);
              mat = topLit && mFine > 0.45 ? "moss" : "pine";
              t = clamp(0.42 + (depth / Math.max(12, hangDepth)) * 0.24 + roadShadow * 0.45 + abutShadow * 0.45 + (topLit ? -0.14 : 0.12), 0.22, 0.94);
            }
          }
        }

        // Depth darkening down into the shadowed gorge
        t += 0.12 * (1 - Math.exp(-depth / 320));
        if (fog > 0) t *= 1 - fog * 0.7;

        if (mat === "pine") {
          b.set(x, y, tone(PN, clamp(t, 0.18, 0.96), x, y, 0.14));
        } else if (mat === "moss") {
          b.set(x, y, tone(M, clamp(t, 0.32, 0.94), x, y, 0.14));
        } else if (mat === "earth") {
          b.set(x, y, tone(E, clamp(t, 0.34, 0.94), x, y, 0.14));
        } else if (mat === "stone") {
          b.set(x, y, tone(S, clamp(t, 0.28, 0.94), x, y, 0.14));
        } else if (t > 0.95 && fog <= 0.1) {
          b.set(x, y, P.ink[1]!);
        } else {
          b.set(x, y, tone(K, clamp(t, 0.16, 0.98), x, y, 0.14));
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
