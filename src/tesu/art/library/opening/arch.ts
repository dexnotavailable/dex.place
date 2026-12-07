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

      // Gentle localized ambient occlusion from flanking craggy karst abutments (Round 34 P14:
      // never blackens the lower pier into dark charcoal brick!)
      const abutDistL = Math.max(0, lx - (p.x0 - 24));
      const abutDistR = Math.max(0, (p.x1 + 24) - lx);
      const abutShadow =
        0.11 * Math.exp(-abutDistL / 105) +
        0.12 * Math.exp(-abutDistR / 108);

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

        // 1. Deep recessed barrel-vault underside soffit rim above springY; below springY tapers cleanly
        //    into a narrow chipped weathered-limestone pier corner bevel (zero straight black stripe!) (Round 34 P14)
        const belowSpring = Math.max(0, ly - p.springY);
        const pierEdgeWobble = belowSpring > 0 ? (vnoise1(ly / 15, seed + 63) - 0.5) * 3.0 + (fbm1(ly / 44, seed + 64, 2) - 0.5) * 3.5 : 0;
        const effSoffit = aboveSpring
          ? soffit + (vnoise1(lx / 18, seed + 62) - 0.5) * 2.4
          : Math.max(3.5, soffit * Math.exp(-belowSpring / 55) + 3.2 + pierEdgeWobble * 0.45);
        if (rPx >= 0 && rPx < effSoffit) {
          if (!aboveSpring && rPx < Math.max(0, pierEdgeWobble)) continue;
          const su = rPx / Math.max(1, effSoffit);
          const ang = Math.atan2(-ey, ex);
          const ribU = ((ang / Math.PI) * nV) % 1;
          const onRibJoint = aboveSpring && Math.min(ribU, 1 - ribU) < 0.08;
          const bounce = ex > 0.22 && su < 0.42 ? -0.10 * (ex - 0.22) : 0;
          const grain = sampleStoneGrain(lx, ly, 91, Math.floor(rPx / 6), seed) * 0.14;
          let st = aboveSpring
            ? 0.94 - su * 0.16 + bounce + grain + (onRibJoint ? 0.14 : 0)
            : 0.72 - su * 0.16 + grain;
          if (aboveSpring && su > 0.78) st = Math.max(st, 0.92);
          if (fog > 0) st *= 1 - fog * 0.7;
          if (aboveSpring && st > 0.95 && fog <= 0.1) {
            b.set(x, y, P.ink[1]!);
          } else {
            b.set(x, y, tone(K, clamp(st, 0.28, aboveSpring ? 0.99 : 0.80), x, y, 0.14));
          }
          continue;
        }

        // 2. Rough-hewn radial stone voussoir arch ring (weathered limestone/karst, ZERO smooth plastic!)
        let inRing = false;
        let t = 0.60;
        let mat: "karst" | "stone" | "moss" | "pine" = "karst";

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
            // Sunlight from upper-left: crown & left extrados catch crisp light, east springer cools naturally
            const sun = -0.11 * Math.cos(ang - 0.88);
            // Round 28 P8: Harmonized cool-limestone value range (0.30..0.64) matching Gate Road op.rock & op.terrace!
            t = 0.41 + (vTone - 0.5) * 0.20 + sun + abutShadow * 0.52 + roadShadow * 0.36 + dripStr * 0.28 + grain * 0.20;

            // Occasional split two-course voussoir seam on taller blocks
            const hasMidSplit = !isKeystone && vTone > 0.62 && Math.abs(rNorm - 0.54 - (vnoise1(lx / 14, seed + 19) - 0.5) * 0.08) < 0.045;

            // Weathered radial mortar joints & chipped stone arris bevels (crisp slate-karst joints, never heavy ink-black outlines)
            const vArc = Math.PI * (avgR + rPx) / nV;
            const jointPx = Math.min(vLocal, 1 - vLocal) * vArc;
            const isJoint = jointPx < Math.max(1.5, px * 0.88) || hasMidSplit;
            const isExtrados = outerR - rPx < Math.max(1.9, px * 1.0);
            const isIntradosLip = rPx - effSoffit < Math.max(1.8, px * 0.95);

            if (isJoint || isExtrados) {
              t = Math.max(t + 0.26, 0.78);
            } else if (isIntradosLip) {
              // Shaded underside edge of the voussoir overhanging the recessed barrel vault soffit
              t += 0.16;
            } else {
              // Directional chiseled bevels inside each block (crisp sunlit top/left vs cool shadow right)
              if (vLocal < 0.15 && ang > 0.25) t -= 0.13;
              if (vLocal > 0.85) t += 0.11;
              if (outerR - rPx < 6.5 && ang > 0.32 && ang < Math.PI - 0.32) t -= 0.10;
              // Occasional diagonal weathering fissure across a voussoir face
              if (d >= 0.5) {
                const cr = Math.abs(vnoise(lx / 7, ly / 6, seed + 37 + vi) - 0.5);
                if (cr < 0.020 && vTone < 0.42) t += 0.22;
              }
            }

            // Round 28 P8: Cool karst limestone dominant (~66%) matching Gate Road cliff & road kerb,
            // with pale sunlit dressed P.stone accents (~34%, strictly sunlit t < 0.56 -> zero murky brown blocks!)
            if (isJoint || isExtrados || abutShadow > 0.14) {
              mat = "karst";
            } else if (vWarm > 0.66 && t < 0.56) {
              mat = "stone";
              t = clamp(t - 0.02, 0.18, 0.72);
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

        // 3. Weathered rough-hewn horizontal ashlar spandrel & karst-blended pier masonry (Round 34 P14:
        //    unified cool weathered P.karst/P.stone limestone matching Gate Road & Ink Palace cliff massif!)
        if (!inRing) {
          // Organic stepped outer abutment feather so exposed pier edges never form a razor-straight vertical cut
          const outerEdgeWobble = (fbm1(ly / 34, seed + 91, 2) - 0.5) * 18 + (vnoise1(ly / 11, seed + 92) - 0.5) * 6;
          if (lx < leftX + 10 + outerEdgeWobble || lx > rightX - 10 + outerEdgeWobble) continue;

          // Progressive transition below arch springY from dressed bridge ashlar into monumental cyclopean limestone courses
          const rockBlend = clamp(belowSpring / 140, 0, 1);

          const courseH = aboveSpring ? 17 : 26;
          const wobbleY = (fbm1(lx / 180, seed + 21, 2) - 0.5) * (4.5 + rockBlend * 6.0) + (vnoise1(lx / 26, seed + 27) - 0.5) * (1.4 + rockBlend * 2.4);
          const cy = ly + wobbleY;
          const row = Math.floor(cy / courseH);
          const ryIn = cy - row * courseH;
          const blockW = (aboveSpring ? (36 + 24 * hash1(row, seed + 22)) : (56 + 34 * hash1(row, seed + 22)));
          const rowOff = hash1(row, seed + 23) * blockW * 3.7;
          const bx = lx + rowOff + (vnoise1(ly / 12 + row, seed + 28) - 0.5) * (1.6 + rockBlend * 3.0);
          const colIdx = Math.floor(bx / blockW);
          const bxIn = bx - colIdx * blockW;
          const bVar = hash(row, colIdx, seed + 24);
          const bWarm = hash(row, colIdx, seed + 25);
          const grain = sampleStoneGrain(lx, ly, row, colIdx, seed);

          // Rugged stepped cornice band directly beneath the Gate Road cliff overhang + carved springline impost ledge
          const inCornice = depth >= 10 && depth < 25;
          const inImpost = Math.abs(ly - (p.springY + 3)) < 7.5 && (lx < p.x0 + 4 || lx > p.x1 - 4);

          // Harmonized sunlit-to-cool limestone luminance (0.32..0.64) matching op.rock massif (ZERO dark charcoal brick!)
          const strataBand = rockBlend * (fbm1((ly + lx * 0.12) / 38, seed + 96, 2) - 0.5) * 0.22;
          t = 0.40 + (bVar - 0.5) * 0.18 + roadShadow * 0.42 + abutShadow * 0.45 + dripStr * (0.18 + 0.18 * clamp(depth / 220, 0, 1)) + grain * 0.20 + strataBand;
          if (inCornice) {
            t -= 0.06;
            if (depth > 21) t += 0.16; // crisp cast crease beneath cornice projection
          }
          if (inImpost) {
            const impV = (ly - (p.springY - 4.5)) / 15;
            if (impV < 0.26) t -= 0.11; // sunlit springer impost top bevel
            else if (impV > 0.78) t += 0.14; // recessed impost drip shadow
          }

          // Irregular weathered slate mortar joints + chipped corners + directional block bevels;
          // vertical brick joints dissolve organically into cliff strata on the lower pier!
          const hJoint = Math.min(ryIn, courseH - ryIn);
          const vJoint = Math.min(bxIn, blockW - bxIn);
          const showVJoint = rockBlend < 0.35 || hash(row, colIdx, seed + 97) > rockBlend * 0.72;
          const chippedCorner = showVJoint && hJoint < 3.2 && vJoint < 3.2 && bVar > 0.44;
          const isMortar = hJoint < Math.max(1.4, px * 0.82) || (showVJoint && vJoint < Math.max(1.4, px * 0.82)) || chippedCorner;

          if (isMortar) {
            t = clamp(t + 0.16, 0.44, 0.72);
          } else {
            if (ryIn < 3.5) t -= 0.11; // crisp sunlit top arris
            if (courseH - ryIn < 3.2) t += 0.09; // shaded block underside
            if (showVJoint && bxIn < 3.4) t -= 0.08; // lit west edge
            if (showVJoint && blockW - bxIn < 3.0) t += 0.08; // shaded east edge
            // Occasional weathered crack splitting a spandrel/pier block
            if (d >= 0.5 && bVar < 0.26) {
              const cxCrack = blockW * (0.35 + 0.3 * hash(row, colIdx, seed + 33));
              if (Math.abs(bxIn - cxCrack + (vnoise1(ly / 5, seed + 34) - 0.5) * 3) < 0.85) t += 0.18;
            }
          }

          // Subtle stepped ashlar keying along the flanking abutment transitions (never darkens into charcoal!)
          const keyStep = (hash1(row, seed + 69) - 0.5) * 28;
          const nearAbutR = lx > p.x1 - 36 + keyStep;
          const nearAbutL = lx < p.x0 + 36 + keyStep;
          const abutKeyShade = nearAbutR ? clamp((lx - (p.x1 - 36 + keyStep)) / 56, 0, 1) * 0.05
            : nearAbutL ? clamp(((p.x0 + 36 + keyStep) - lx) / 56, 0, 1) * 0.04 : 0;
          t += abutKeyShade;

          if (isMortar || abutShadow > 0.16) {
            mat = "karst";
          } else if (bWarm > 0.65 && t < 0.56) {
            mat = "stone";
            t = clamp(t - 0.02, 0.18, 0.68);
          } else {
            mat = "karst";
          }

          // Organic creeping dark moss & hanging cliff tendrils from road overhang & sparse clustered bedrock crevices
          if (veg > 0.1) {
            const mNoise = vnoise(lx / 14, ly / 12, seed + 81);
            const mFine = vnoise(lx / 5, ly / 5, seed + 84);
            const mCluster = vnoise(lx / 46, ly / 38, seed + 85);
            const lipHang = depth < hangDepth && (mNoise * 0.72 + mFine * 0.28) > 0.62 - veg * 0.22;
            const seamMoss = aboveSpring
              ? (ryIn < 4.5 && mNoise > 0.73 - veg * 0.22 && depth < 240)
              : (ryIn < 3.6 && mCluster > 0.66 && mNoise > 0.58);
            if (lipHang || seamMoss) {
              const topLit = (lipHang && depth < 10) || (seamMoss && ryIn < 2.2);
              mat = topLit && mFine > 0.45 ? "moss" : "pine";
              t = clamp(0.42 + (depth / Math.max(12, hangDepth)) * 0.20 + roadShadow * 0.35 + abutShadow * 0.35 + (topLit ? -0.14 : 0.12), 0.22, 0.88);
            }
          }
        }

        // Subtle depth darkening down into the shadowed gorge (strictly capped below dark charcoal!)
        t += 0.06 * (1 - Math.exp(-depth / 380));
        if (fog > 0) t *= 1 - fog * 0.7;

        if (mat === "pine") {
          b.set(x, y, tone(PN, clamp(t, 0.18, 0.92), x, y, 0.14));
        } else if (mat === "moss") {
          b.set(x, y, tone(M, clamp(t, 0.32, 0.90), x, y, 0.14));
        } else if (mat === "stone") {
          b.set(x, y, tone(S, clamp(t, 0.16, 0.82), x, y, 0.14));
        } else {
          b.set(x, y, tone(K, clamp(t, 0.14, 0.82), x, y, 0.14));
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
