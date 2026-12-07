// 1:1 pixel-art sharpening & art-direction pass for q_wave / q_wave_p1 / q_fire spirit-fire frames
// (runs off the main thread in fx/cut-worker.ts before fxCells slicing): replaces the raw gas-sim's
// flat electric royal-blue wall with Tesu's imperial sumi-indigo ink + glacier-jade cyan + vermilion/gold
// calligraphy palette (matching J Sword & E Ofuda), carves sweeping calligraphic negative-space channels
// through the heavy trailing body so world architecture reads through the wave, strips the soft pale outer
// halo, preserves thin flying spark needles & stone debris, and sculpts organic floor-contact scallops.

import type { FxLayer } from "./contract.ts";

/** True for Q's vertical spirit-fire wave effects (sharpened in cut-worker & drawn behind Zhusha). */
export const isQWaveId = (id: string): boolean => id === "q_wave" || id === "q_wave_p1";

/** Mode string passed to cut-worker / cutHere for runtime 1:1 pixel-art FX cleanup. */
export type FxSharpenMode = "q_wave" | "q_fire" | "e_muzzle";

export function fxSharpenSpec(id: string, pivotY: number): { mode: FxSharpenMode; pivotY: number } | undefined {
  if (isQWaveId(id)) return { mode: "q_wave", pivotY };
  if (id === "q_fire") return { mode: "q_fire", pivotY };
  if (id === "e_muzzle") return { mode: "e_muzzle", pivotY };
  return undefined;
}

export function applyFxSharpen(rgba: Uint8ClampedArray, w: number, h: number, spec: { mode: FxSharpenMode; pivotY: number }): void {
  if (spec.mode === "q_wave") sharpenQWave(rgba, w, h, spec.pivotY);
  else if (spec.mode === "q_fire") sharpenQFire(rgba, w, h);
  else cleanEMuzzle(rgba, w, h, spec.pivotY);
}

/**
 * Layer routing for an effect's draw pass before ground clamping.
 * Computing `baseLayer` and `canDemote` in one place guarantees an effect routed behind Zhusha
 * (such as `q_wave` / `q_wave_p1`, whose fx.json declares `layer: "front"` and `ground.mode: "follow"`)
 * is never skipped on BOTH the `"back"` and `"front"` passes.
 */
export function fxDrawPassInfo(
  id: string,
  declaredLayer: FxLayer,
  ownGround: boolean,
  ground?: { mode: "follow" | "anchor"; x: number },
): { baseLayer: FxLayer; canDemote: boolean } {
  const baseLayer: FxLayer = !ownGround && isQWaveId(id) ? "back" : declaredLayer;
  const canDemote = !ownGround && baseLayer === "front" && ground?.mode === "anchor" && ground.x !== 0;
  return { baseLayer, canDemote };
}

// Tesu imperial indigo-ink + glacier-jade cyan + incandescent ivory-cyan ramp (harmonizes with J Sword & E Ofuda; zero electric #263AE2 cobalt)
const PAL: readonly [number, number, number][] = [
  [22, 32, 58],    // 0: deep imperial indigo-ink outline
  [26, 66, 108],   // 1: shadowed twilight-teal ink wash
  [28, 124, 158],  // 2: rich imperial jade-cerulean brush body
  [62, 198, 214],  // 3: luminous glacier-jade spirit flame (matches J Sword & E Ofuda)
  [174, 246, 246], // 4: hot celadon-ice crest ridge
  [248, 254, 250], // 5: incandescent ivory-cyan heart
];
const VERM_DEEP: readonly [number, number, number] = [148, 28, 52];
const VERM_BRIGHT: readonly [number, number, number] = [210, 44, 68];
const GOLD_SPARK: readonly [number, number, number] = [248, 202, 88];

function hash2(ix: number, iy: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h & 0xffff) / 65536;
}

function vnoise(x: number, y: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy;
}

/** Sharpens a decoded q_wave / q_wave_p1 frame RGBA buffer in-place (strict binary {0, 255} alpha). */
export function sharpenQWave(rgba: Uint8ClampedArray, w: number, h: number, pivotY: number): void {
  // 1. Find tight opaque bounding box (fast skip over mostly-transparent 1792x1118 canvas)
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (rgba[(row + x) * 4 + 3]! > 127) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < x0 || y1 < y0) return;
  x0 = Math.max(0, x0 - 1);
  y0 = Math.max(0, y0 - 1);
  x1 = Math.min(w - 1, x1 + 1);
  y1 = Math.min(h - 1, y1 + 1);
  const sw = x1 - x0 + 1, sh = y1 - y0 + 1, n = sw * sh;

  // 2. Build opaque mask, blue-flame mask, and O(n) 2-pass Manhattan distance-from-outside (0..13 px)
  const blue = new Uint8Array(n);
  const dist = new Uint8Array(n);
  for (let sy = 0; sy < sh; sy++) {
    const wy = y0 + sy, row = sy * sw;
    for (let sx = 0; sx < sw; sx++) {
      const i = row + sx;
      const o = (wy * w + x0 + sx) * 4;
      if (rgba[o + 3]! > 127) {
        dist[i] = 13;
        const r = rgba[o]!, g = rgba[o + 1]!, b = rgba[o + 2]!;
        if (b > r + 16 || (b >= 220 && g >= 200)) blue[i] = 1;
      }
    }
  }
  // Forward pass (top-left -> bottom-right)
  for (let sy = 0; sy < sh; sy++) {
    const row = sy * sw;
    for (let sx = 0; sx < sw; sx++) {
      const i = row + sx;
      let d = dist[i]!;
      if (!d) continue;
      if (sy === 0 || sx === 0) { dist[i] = 1; continue; }
      const u = dist[i - sw]! + 1, l = dist[i - 1]! + 1;
      if (u < d) d = u;
      if (l < d) d = l;
      dist[i] = d;
    }
  }
  // Backward pass (bottom-right -> top-left)
  for (let sy = sh - 1; sy >= 0; sy--) {
    const row = sy * sw;
    for (let sx = sw - 1; sx >= 0; sx--) {
      const i = row + sx;
      let d = dist[i]!;
      if (!d) continue;
      if (sy === sh - 1 || sx === sw - 1) { dist[i] = 1; continue; }
      const dn = dist[i + sw]! + 1, rt = dist[i + 1]! + 1;
      if (dn < d) d = dn;
      if (rt < d) d = rt;
      dist[i] = d;
    }
  }

  // 3. Separate detached thin flying spark needles from main flame body via O(n) 2-pass distance to (dist >= 3)
  const bdist = new Uint8Array(n);
  for (let i = 0; i < n; i++) bdist[i] = dist[i]! >= 3 ? 0 : 9;
  for (let sy = 0; sy < sh; sy++) {
    const row = sy * sw;
    for (let sx = 0; sx < sw; sx++) {
      const i = row + sx;
      let d = bdist[i]!;
      if (!d) continue;
      if (sy > 0 && bdist[i - sw]! + 1 < d) d = bdist[i - sw]! + 1;
      if (sx > 0 && bdist[i - 1]! + 1 < d) d = bdist[i - 1]! + 1;
      bdist[i] = d;
    }
  }
  for (let sy = sh - 1; sy >= 0; sy--) {
    const row = sy * sw;
    for (let sx = sw - 1; sx >= 0; sx--) {
      const i = row + sx;
      let d = bdist[i]!;
      if (!d) continue;
      if (sy + 1 < sh && bdist[i + sw]! + 1 < d) d = bdist[i + sw]! + 1;
      if (sx + 1 < sw && bdist[i + 1]! + 1 < d) d = bdist[i + 1]! + 1;
      bdist[i] = d;
    }
  }

  // 3b. Measure smoothed per-row leading (rightmost) flame front so we sculpt a cohesive crescent
  // blade-wave with long, wind-swept horizontal calligraphy flame tails (zero scattered soot islands).
  const rawRight = new Int16Array(sh).fill(-1);
  let bodyMinY = sh, bodyMaxY = -1;
  for (let sy = 0; sy < sh; sy++) {
    const row = sy * sw;
    for (let sx = sw - 1; sx >= 0; sx--) {
      const i = row + sx;
      if (blue[i] && bdist[i]! <= 7) {
        rawRight[sy] = sx;
        if (sy < bodyMinY) bodyMinY = sy;
        if (sy > bodyMaxY) bodyMaxY = sy;
        break;
      }
    }
  }
  const smoothRight = new Float32Array(sh);
  for (let sy = 0; sy < sh; sy++) {
    let sum = 0, cnt = 0;
    for (let dy = -8; dy <= 8; dy++) {
      const ry = sy + dy;
      if (ry >= 0 && ry < sh && rawRight[ry]! >= 0) {
        sum += rawRight[ry]!;
        cnt++;
      }
    }
    smoothRight[sy] = cnt > 0 ? Math.max(rawRight[sy]!, sum / cnt) : rawRight[sy]!;
  }
  const bodyH = Math.max(1, bodyMaxY - bodyMinY);

  // 4. Crisp 1:1 swept-crescent calligraphy spirit-fire pass; preserve warm debris & flying spark needles
  // FEEL.draw.dip = 4: on a flat floor (e.g. Kagami jetty), FxGround clips at floorRow = pivotY - 4.
  const floorRow = pivotY - 4;
  const kept = new Uint8Array(n);
  const heatBuf = new Float32Array(n);
  const edgeMask = new Uint8Array(n);
  for (let sy = 0; sy < sh; sy++) {
    const gy = y0 + sy;
    const aboveFloor = floorRow - gy;
    const row = sy * sw;
    const hFrac = Math.max(0, Math.min(1, (bodyMaxY - sy) / bodyH));
    const leadX = smoothRight[sy]!;
    // Swept horizontal flame-tail reach per row: deeper anchored surge near ground, sleek curving blade crest above,
    // modulated by smooth horizontal calligraphy waves so every trailing ribbon stays cleanly attached to the wave!
    const tailWaveMacro = vnoise(gy * 0.017 + 1.9, pivotY * 0.004 + 3.1);
    const tailWaveMid = vnoise(gy * 0.048 + 7.3, 12.7);
    const tailWaveFine = vnoise(gy * 0.115 + 19.1, 5.4);
    const baseReach = 136 - hFrac * 42; // ~136px commanding crescent depth at base, sweeping to ~94px at crest
    const tongueReach = baseReach + (tailWaveMacro - 0.35) * 128 + (tailWaveMid - 0.45) * 56 + (tailWaveFine - 0.5) * 22;
    for (let sx = 0; sx < sw; sx++) {
      const i = row + sx;
      if (!blue[i]) continue;
      const gx = x0 + sx;
      const o = (gy * w + gx) * 4;
      if (bdist[i]! > 7) {
        // Real detached flying spark needles shoot ahead of / above the leading crest; dithered
        // blue-shadow specks far behind the wave inside the dust wake are cleared cleanly.
        if (leadX < 0 || sx >= leadX - 48 || sy < bodyMinY + 65) {
          rgba[o] = 186;
          rgba[o + 1] = 252;
          rgba[o + 2] = 255;
          rgba[o + 3] = 255;
        } else {
          rgba[o + 3] = 0;
        }
        continue;
      }
      const d = dist[i]!;
      const lum = (0.28 * rgba[o]! + 0.56 * rgba[o + 1]! + 0.16 * rgba[o + 2]!) / 255;
      const turb = vnoise(gx * 0.052 + gy * 0.014, gy * 0.046 - gx * 0.008) * 0.65
        + vnoise(gx * 0.15 + 11.3, gy * 0.11 + 5.7) * 0.35 - 0.5;
      const leadDist = leadX >= 0 ? Math.max(0, leadX - sx) : 0;

      // Soft outer white/cyan fluid-sim halo hugging the leading silhouette
      const haloReach = gy < floorRow - 90 ? 11 : 7;
      const outerHalo = d <= haloReach && lum > 0.50 && (gy < floorRow - 40 || d <= 4);

      // Trim outermost soft halo fringe & sculpt jagged pixel flame teeth along the silhouette
      if (outerHalo && d <= 3 && turb < 0.12) { rgba[o + 3] = 0; continue; }
      if (d === 1 && turb < 0.0) { rgba[o + 3] = 0; continue; }

      // Organic flame-root scallops & crevices right above floorRow (breaks FxGround's flat plank clip!)
      let notchH = 0;
      let tongue = 0;
      if (aboveFloor < 34) {
        const macro = vnoise(gx * 0.016 + 2.3, pivotY * 0.011);
        const mid = vnoise(gx * 0.046 + 9.7, gy * 0.028 + 1.4);
        const fine = vnoise(gx * 0.13 + 17.5, gy * 0.065);
        tongue = macro * 0.45 + mid * 0.37 + fine * 0.18;
        const depth = lum > 0.72 ? 22 : 30;
        notchH = Math.max(0, (tongue - 0.36) * depth);
        if (aboveFloor < -1 || aboveFloor < notchH) {
          if (aboveFloor >= 0 && aboveFloor <= 10 && tongue < 0.84) {
            const bx = Math.floor(gx * 0.5), by = Math.floor(gy * 0.5);
            const eh = hash2(bx + 71, by + 19);
            if (eh > 0.958) {
              if (eh > 0.986) { rgba[o] = GOLD_SPARK[0]; rgba[o + 1] = GOLD_SPARK[1]; rgba[o + 2] = GOLD_SPARK[2]; }
              else if (eh > 0.972) { rgba[o] = VERM_BRIGHT[0]; rgba[o + 1] = VERM_BRIGHT[1]; rgba[o + 2] = VERM_BRIGHT[2]; }
              else { rgba[o] = 148; rgba[o + 1] = 246; rgba[o + 2] = 248; }
              rgba[o + 3] = 255;
              continue;
            }
          }
          rgba[o + 3] = 0;
          continue;
        }
      }

      // Swept-back horizontal flame-ribbon envelope: keeps the slashing crescent bold & continuous while
      // feathering the heavy rear potato into sharp, wind-streaked horizontal spirit-fire tongues + clean open sky!
      const flowStreak = vnoise(gx * 0.010 + gy * 0.006 + 4.7, gy * 0.056 - gx * 0.011 + 8.3);
      const localReach = Math.max(66, tongueReach + (flowStreak - 0.48) * 72 + (lum > 0.54 ? 22 : 0));
      // Add clean carved wind-slits between trailing flame tongues so the wake feels fast & razor-cut, not chunky
      const slitBand = vnoise(gx * 0.012 + gy * 0.008 + 21.4, gy * 0.072 - gx * 0.014 + 3.8);
      const inTrailingTail = leadDist > localReach * 0.60;
      const carvedSlit = inTrailingTail && leadDist > 72 && lum < 0.56 && slitBand < (leadDist / localReach - 0.46) * 0.64;
      if (leadDist > localReach || carvedSlit) {
        // Crisp trailing talisman embers (2x2 gold & vermilion sparks) streaming cleanly off the wind-torn flame tips
        if (leadDist > localReach && leadDist < localReach + 48 && tailWaveMacro > 0.42) {
          const bx = Math.floor(gx * 0.5), by = Math.floor(gy * 0.5);
          const sh2 = hash2(bx + 131, by + 53);
          if (sh2 > 0.992) {
            const col = sh2 > 0.996 ? GOLD_SPARK : VERM_BRIGHT;
            rgba[o] = col[0]; rgba[o + 1] = col[1]; rgba[o + 2] = col[2]; rgba[o + 3] = 255;
            continue;
          }
        }
        rgba[o + 3] = 0;
        continue;
      }

      // Smooth normalized position along the swept crescent (0 = leading slashing front, 1 = trailing flame tip)
      const tailFrac = Math.max(0, Math.min(1, leadDist / Math.max(1, localReach)));

      // Sculpted Tesu glacier-jade & imperial indigo-ink gradient (bright blazing front -> rich jade body -> deep indigo-teal tips)
      let heat = Math.max(0, Math.min(1, (lum - 0.14) / 0.78));
      // Blend fluid luminance with sleek crescent-front energy so even mid-blue zones glow luminous jade near the front
      const frontGlow = Math.pow(1 - tailFrac, 1.35) * 0.72 + (flowStreak - 0.5) * 0.28;
      heat = Math.max(0.08, Math.min(1, heat * 0.52 + frontGlow * 0.58 + turb * 0.18));
      if (lum > 0.76 && leadDist < 95) heat = Math.max(heat, 0.84 + turb * 0.16);
      if (outerHalo) {
        const cap = Math.max(0.22, Math.min(0.68, 0.48 + turb * 0.28));
        if (heat > cap) heat = cap;
      }
      // Lift the blinding-white heart organically off the flat wood edge into luminous jade flame roots
      if (aboveFloor >= -1 && aboveFloor < 34) {
        const coreLift = 10 + tongue * 20 + turb * 6;
        if (aboveFloor < coreLift && heat > 0.56) {
          const k = 1 - Math.max(0, aboveFloor) / Math.max(1, coreLift);
          const target = Math.max(0.46, 0.64 - tongue * 0.24 + turb * 0.12);
          heat = heat + (target - heat) * Math.min(1, k * 1.15);
        } else if (aboveFloor <= 6 && notchH < 1.0 && heat < 0.48) {
          heat = Math.min(0.54, heat + (1 - Math.max(0, aboveFloor) / 6) * 0.16);
        }
        if (notchH > 1.5 && aboveFloor - notchH < 2.6 && heat > 0.58) {
          heat = 0.58;
        }
      }
      // Crisp 1-2 px deep imperial indigo-ink contour on outer silhouette
      if (d <= 2 && !outerHalo && aboveFloor > 8 && heat > 0.16) heat = 0.16;

      const idx = Math.max(0, Math.min(PAL.length - 1, Math.floor(Math.max(0, Math.min(0.999, heat)) * PAL.length)));
      let [nr, ng, nb] = PAL[idx]!;

      // Subtle organic crimson-cinnabar talisman flicks curving along the trailing spirit-fire ridges
      // (delicate calligraphy threads matching E Ofuda & Zhusha's scarf, zero chunky geometric yellow stripes)
      const curveY = gy * 0.068 - gx * 0.011 + (flowStreak - 0.5) * 3.4;
      const ribbonBand = vnoise(gx * 0.012 + gy * 0.008 + 9.2, curveY + 17.5);
      const vermStreak = tailFrac > 0.36 && tailFrac < 0.88 && ribbonBand > 0.845 && heat > 0.14 && heat < 0.52;
      if (vermStreak) {
        const bright = ribbonBand > 0.885 && turb > -0.05;
        const vc = bright ? VERM_BRIGHT : VERM_DEEP;
        nr = vc[0]; ng = vc[1]; nb = vc[2];
      }

      // Sparse 2px warm gold & vermilion ember flecks along rising flame ridges & plank-scorch base
      const baseEmber = aboveFloor >= 0 && aboveFloor <= 12 && hash2(Math.floor(gx * 0.5) + 19, Math.floor(gy * 0.5) + 37) > 0.972;
      const ridgeEmber = d >= 3 && d <= 8 && turb > 0.22 && hash2(Math.floor(gx * 0.5), Math.floor(gy * 0.35)) > 0.985;
      if (baseEmber || ridgeEmber) {
        if (baseEmber && (gx & 2)) { nr = VERM_BRIGHT[0]; ng = VERM_BRIGHT[1]; nb = VERM_BRIGHT[2]; }
        else { nr = GOLD_SPARK[0]; ng = GOLD_SPARK[1]; nb = GOLD_SPARK[2]; }
      }
      rgba[o] = nr;
      rgba[o + 1] = ng;
      rgba[o + 2] = nb;
      rgba[o + 3] = 255;
      kept[i] = 1;
      heatBuf[i] = heat;
      edgeMask[i] = tailFrac > 0.25 ? 1 : 0;
    }
  }

  // 5. Crisp 1-pass cleanup & 1px deep imperial indigo-ink outline on carved trailing flame tails
  for (let sy = 1; sy < sh - 1; sy++) {
    const gy = y0 + sy, row = sy * sw;
    for (let sx = 1; sx < sw - 1; sx++) {
      const i = row + sx;
      if (!kept[i] || !edgeMask[i]) continue;
      const o = (gy * w + x0 + sx) * 4;
      const nb = kept[i - 1]! + kept[i + 1]! + kept[i - sw]! + kept[i + sw]!;
      if (nb <= 1) {
        rgba[o + 3] = 0;
      } else if (nb < 4 && heatBuf[i]! < 0.58) {
        rgba[o] = PAL[0]![0];
        rgba[o + 1] = PAL[0]![1];
        rgba[o + 2] = PAL[0]![2];
      }
    }
  }
}

/** Harmonizes q_fire lingering ground flames onto Tesu's sumi-indigo / glacier-jade / vermilion-gold palette. */
export function sharpenQFire(rgba: Uint8ClampedArray, w: number, h: number): void {
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const o = (row + x) * 4;
      if (rgba[o + 3]! <= 127) { rgba[o + 3] = 0; continue; }
      rgba[o + 3] = 255;
      const r = rgba[o]!, g = rgba[o + 1]!, b = rgba[o + 2]!;
      if (b > r + 16 || (b >= 220 && g >= 200)) {
        const lum = (0.28 * r + 0.56 * g + 0.16 * b) / 255;
        const heat = Math.max(0, Math.min(0.999, (lum - 0.14) / 0.78));
        const idx = Math.max(0, Math.min(PAL.length - 1, Math.floor(heat * PAL.length)));
        const c = PAL[idx]!;
        rgba[o] = c[0];
        rgba[o + 1] = c[1];
        rgba[o + 2] = c[2];
      }
    }
  }
}

/**
 * Cleans the hard frame-edge top/bottom crop and fuzzy right-fringe dust on Zhusha's `e_tap` discharge
 * curtain frames (f007..f015) directly inside an RGBA image buffer (either a single frame or an atlas
 * sub-rect `(rx, ry, rw, rh)` with pivot offset `(ox, oy)`). Strictly touches cool blue/cyan/white
 * discharge pixels at `lx >= 20`, leaving Zhusha's body, blade, boots, and floor shadows untouched.
 */
export function cleanETapDischarge(
  rgba: Uint8ClampedArray,
  bufW: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  ox: number,
  oy: number,
  frameIdx: number,
): void {
  if (frameIdx < 7 || frameIdx > 15 || rw <= 0 || rh <= 0) return;

  const isDischarge = (r: number, g: number, b: number, lx: number): boolean => {
    if (lx < 20) return false;
    // Never touch warm red/skin/gold clothing/ofuda or near-black ink boots/floor shadows
    if (r > b + 12) return false;
    const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
    if (maxC < 44) return false;
    // Bright cyan/white core or vivid blue/cyan plasma
    if ((b > r + 12 && b > 68) || (r > 175 && g > 215 && b > 235)) return true;
    // Low-saturation muddy teal/grey smudge residue past her hand/boot (lx >= 48)
    if (lx >= 48 && b >= r - 2 && maxC - minC < 52 && maxC < 175) return true;
    return false;
  };

  // 1. Measure per-row discharge wall span & brightest spine column so top/bottom tapers hug the arc's own curve!
  const rowMin = new Int16Array(rh).fill(9999);
  const rowMax = new Int16Array(rh).fill(-9999);
  const rowCore = new Float32Array(rh).fill(NaN);
  let validMid = 0;
  let midCoreSum = 0;
  let midWidthSum = 0;
  for (let sy = 0; sy < rh; sy++) {
    const ly = oy + sy;
    const row = (ry + sy) * bufW + rx;
    let wSum = 0, xwSum = 0;
    for (let sx = 0; sx < rw; sx++) {
      const lx = ox + sx;
      if (lx < 42) continue;
      const o = (row + sx) * 4;
      if (rgba[o + 3]! < 128) continue;
      const r = rgba[o]!, g = rgba[o + 1]!, b = rgba[o + 2]!;
      if ((b > r + 16 && b > 95) || (r > 180 && g > 220 && b > 238)) {
        if (lx < rowMin[sy]!) rowMin[sy] = lx;
        if (lx > rowMax[sy]!) rowMax[sy] = lx;
        const lum = (0.28 * r + 0.56 * g + 0.16 * b) / 255;
        const wt = lum * lum * lum;
        wSum += wt;
        xwSum += lx * wt;
      }
    }
    if (wSum > 0 && rowMax[sy]! > rowMin[sy]! + 4) {
      rowCore[sy] = xwSum / wSum;
      if (ly >= -104 && ly <= -44) {
        validMid++;
        midCoreSum += rowCore[sy]!;
        midWidthSum += rowMax[sy]! - rowMin[sy]!;
      }
    }
  }
  const hasWall = validMid >= 8;
  const fallbackCore = validMid > 0 ? midCoreSum / validMid : 92;
  const baseHalfW = validMid > 0 ? Math.max(14, (midWidthSum / validMid) * 0.52) : 24;

  // 2. Sculpt curved pointed crescent tips along the discharge wall's own spine at top (ly < -98)
  //    and bottom (ly > -38), and strip muddy low-saturation grey smudge dust on the right fringe.
  for (let sy = 0; sy < rh; sy++) {
    const ly = oy + sy;
    const row = (ry + sy) * bufW + rx;
    const spine = Number.isNaN(rowCore[sy]!) ? fallbackCore : rowCore[sy]!;
    for (let sx = 0; sx < rw; sx++) {
      const lx = ox + sx;
      const o = (row + sx) * 4;
      const a = rgba[o + 3]!;
      if (a === 0) continue;
      const r = rgba[o]!, g = rgba[o + 1]!, b = rgba[o + 2]!;
      const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
      const lum = (0.28 * r + 0.56 * g + 0.16 * b) / 255;

      // Strip muddy grey/teal haze dots strictly past Zhusha's hand/boot (lx >= 44, or above her head ly < -105)
      if ((lx >= 50 || (lx >= 26 && ly < -105)) && maxC > 24 && maxC < 178 && sat < 0.36) {
        rgba[o + 3] = 0;
        continue;
      }
      if (!isDischarge(r, g, b, lx)) continue;

      // Strip semi-transparent fuzzy fringe
      if (a < 180) {
        rgba[o + 3] = 0;
        continue;
      }
      // On dissipation frames f013..f015, dissolve the boxy flat-topped residual grey-blue column cleanly
      if (frameIdx >= 13 && lx >= 44 && lum < 0.52) {
        const keep = vnoise(lx * 0.16 + frameIdx * 3.1, ly * 0.14) > (frameIdx === 13 ? 0.56 : 0.72);
        if (!keep) { rgba[o + 3] = 0; continue; }
      }

      const nz = vnoise(lx * 0.17 + frameIdx * 2.3, ly * 0.13 + 1.7) - 0.5;

      // Upper curved crescent taper (ly from -96 up to -150): hugs the wall's own bright spine to a sleek point
      if (hasWall && lx >= 28 && ly < -96) {
        const u = Math.min(1, (-96 - ly) / 54);
        // Curve gently back-left along the sonic dome arc as it narrows to a razor point at u = 1
        const arcCenter = spine - u * u * 10;
        const half = baseHalfW * Math.pow(Math.max(0, 1 - u * 1.04), 0.72) + nz * 4.5 * (1 - u * 0.5);
        const distFromArc = Math.abs(lx - arcCenter);
        if (distFromArc > half || u > 0.94 + nz * 0.10) {
          rgba[o + 3] = 0;
          continue;
        }
        // Crisp cyan/azure pixel rim along the sculpted crescent tip
        if (half - distFromArc < 2.2 || u > 0.76) {
          const hot = distFromArc < half * 0.45 && u < 0.86;
          rgba[o] = hot ? 168 : 48;
          rgba[o + 1] = hot ? 252 : 210;
          rgba[o + 2] = 255;
        }
      }

      // Lower curved crescent taper above plank line (ly from -36 down to -6, strictly past Zhusha's front boot lx >= 46)
      if (hasWall && lx >= 46 && ly > -36) {
        const v = Math.min(1, (ly - -36) / 30);
        const arcCenter = spine - v * v * 8;
        const half = baseHalfW * Math.pow(Math.max(0, 1 - v * 1.05), 0.76) + nz * 4.5 * (1 - v * 0.5);
        const distFromArc = Math.abs(lx - arcCenter);
        const floorCut = -6.0 - Math.max(0, (nz + 0.3) * 5.0);
        if (distFromArc > half || ly > floorCut) {
          rgba[o + 3] = 0;
          continue;
        }
        if (half - distFromArc < 2.2 || v > 0.74) {
          const hot = distFromArc < half * 0.45 && v < 0.84;
          rgba[o] = hot ? 168 : 48;
          rgba[o + 1] = hot ? 252 : 210;
          rgba[o + 2] = 255;
        }
      }

      // Enforce strict binary alpha on cleaned discharge curtain pixels
      rgba[o + 3] = 255;
    }
  }
}

/**
 * Trims the below-floor shockwave tail on `e_muzzle` cleanly above `floorRow = pivotY - 4` so the curved
 * sonic crescent tapers organically into sharp tips instead of getting sliced flat by FxGround's clip line.
 */
export function cleanEMuzzle(rgba: Uint8ClampedArray, w: number, h: number, pivotY: number): void {
  const floorRow = pivotY - 4;
  // Smoothly taper off the lowest 10 px approaching floorRow and strip anything below floorRow
  for (let y = Math.max(0, floorRow - 10); y < h; y++) {
    const row = y * w;
    const v = (y - (floorRow - 10)) / 10; // 0 at floorRow-10 -> 1 at floorRow
    for (let x = 0; x < w; x++) {
      const o = (row + x) * 4;
      if (rgba[o + 3]! === 0) continue;
      if (y >= floorRow) {
        rgba[o + 3] = 0;
        continue;
      }
      // Thin the arc tail symmetrically toward its brightest center pixel as it approaches floorRow
      const nz = vnoise(x * 0.18 + 3.1, y * 0.16);
      if (v > 0.55 && nz < (v - 0.55) * 1.65) {
        rgba[o + 3] = 0;
      } else {
        rgba[o + 3] = 255;
      }
    }
  }
}

/**
 * Cleans the legacy flat-cropped horizontal pale-blue laser stump baked into Zhusha's `skill_q` frames
 * (f004..f007) directly inside an RGBA image buffer (single frame or packed atlas sub-rect). Sculpted into
 * a razor-sharp tapering glacier-jade spirit-blade thrust pointing smoothly into the Q crescent wave,
 * leaving Zhusha's body, crimson sweep, hat, and boots pixel-identical.
 */
export function cleanSkillQBeam(
  rgba: Uint8ClampedArray,
  bufW: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  ox: number,
  oy: number,
  frameIdx: number,
): void {
  if (frameIdx < 4 || frameIdx > 7 || rw <= 0 || rh <= 0) return;

  const isBeamPixel = (r: number, g: number, b: number, lx: number, ly: number): boolean => {
    if (lx < 16 || ly < -114 || ly > -44) return false;
    // Never touch Zhusha's crimson sweep, warm skin, gold ofuda, or dark ink outlines/sleeves
    if (r > b + 6) return false;
    const maxC = Math.max(r, g, b);
    if (maxC < 44) return false;
    // Cool pale-blue fog box, vivid cyan beam, or incandescent cyan-white core
    return b > r + 14 || (r > 175 && g > 215 && b > 235);
  };

  // 1. Locate beam horizontal extent and glowing core spine y per column across the upper beam band
  let maxBeamX = -9999;
  const colCore = new Float32Array(rw).fill(NaN);
  const colHalf = new Float32Array(rw).fill(0);
  let sumX = 0, sumY = 0, sumXX = 0, sumXY = 0, lineN = 0;
  for (let sx = 0; sx < rw; sx++) {
    const lx = ox + sx;
    if (lx < 16) continue;
    let wSum = 0, ywSum = 0, minY = 9999, maxY = -9999;
    for (let sy = 0; sy < rh; sy++) {
      const ly = oy + sy;
      if (ly < -114 || ly > -44) continue;
      const o = ((ry + sy) * bufW + rx + sx) * 4;
      if (rgba[o + 3]! < 128) continue;
      const r = rgba[o]!, g = rgba[o + 1]!, b = rgba[o + 2]!;
      if (!isBeamPixel(r, g, b, lx, ly)) continue;
      if (lx > maxBeamX) maxBeamX = lx;
      if (ly < minY) minY = ly;
      if (ly > maxY) maxY = ly;
      const hot = g > 205 && b > 228 ? 16 : g > 175 && b > 215 ? 4 : 0;
      if (hot > 0) {
        wSum += hot;
        ywSum += ly * hot;
      }
    }
    if (maxY >= minY) colHalf[sx] = (maxY - minY) * 0.5;
    if (wSum > 0) {
      const cy = ywSum / wSum;
      colCore[sx] = cy;
      if (lx >= 24 && lx <= 112) {
        sumX += lx; sumY += cy; sumXX += lx * lx; sumXY += lx * cy; lineN++;
      }
    }
  }
  if (maxBeamX < 28 || lineN < 4) return;
  // Fit a clean straight blade-thrust axis y = slope * lx + intercept (zero jitter/kinks along the sword!)
  const denom = lineN * sumXX - sumX * sumX;
  const slope = Math.abs(denom) > 1e-3 ? Math.max(-0.18, Math.min(0.18, (lineN * sumXY - sumX * sumY) / denom)) : 0;
  const intercept = (sumY - slope * sumX) / lineN;

  // 2. Strip blunt rectangular pale-blue fog box on f006..f007 into a razor-straight tapering glacier-jade
  //    sword thrust, and smoothly taper f004..f005's flat-cropped right tip with zero vertical seam!
  const isStump = frameIdx >= 6;
  const startX = isStump ? 22 : Math.max(48, maxBeamX - 54);
  const span = Math.max(20, maxBeamX - startX);
  // Measure actual half-height right at startX for f004..f005 so the taper joins seamlessly with 0px step
  let startHalf = 18;
  if (!isStump) {
    let hSum = 0, hCnt = 0;
    for (let sx = 0; sx < rw; sx++) {
      const lx = ox + sx;
      if (lx >= startX - 6 && lx <= startX + 2 && colHalf[sx]! > 0) { hSum += colHalf[sx]!; hCnt++; }
    }
    if (hCnt > 0) startHalf = Math.max(12, Math.min(28, hSum / hCnt));
  }
  for (let sx = 0; sx < rw; sx++) {
    const lx = ox + sx;
    if (lx < startX) continue;
    const u = Math.max(0, Math.min(1, (lx - startX) / span));
    const coreY = slope * lx + intercept;
    // f006..f007: razor-sleek spirit-blade lance (±5px near grip -> sharp 0.5px tip, matching f008's blade!)
    // f004..f005: starts at the beam's exact measured half-height and tapers smoothly to a sharp point
    const baseHalf = isStump
      ? 5.0 * Math.pow(Math.max(0, 1 - u * 0.98), 0.72)
      : startHalf * Math.pow(Math.max(0, 1 - u * 1.02), 0.68);
    for (let sy = 0; sy < rh; sy++) {
      const ly = oy + sy;
      if (ly < -114 || ly > -44) continue;
      const o = ((ry + sy) * bufW + rx + sx) * 4;
      if (rgba[o + 3]! === 0) continue;
      const r = rgba[o]!, g = rgba[o + 1]!, b = rgba[o + 2]!;
      if (!isBeamPixel(r, g, b, lx, ly)) continue;

      const distY = Math.abs(ly - coreY);
      const nz = vnoise(lx * 0.14 + frameIdx * 2.7, ly * 0.18 + 4.3) - 0.5;
      const half = Math.max(0, baseHalf + nz * (isStump ? 0.9 : 2.6) * (1 - u * 0.7));
      if (distY > half || u > 0.98 + nz * 0.04) {
        rgba[o + 3] = 0;
        continue;
      }

      if (isStump) {
        // Crisp 1:1 glacier-jade & ivory-cyan sword lance matching J Sword, E Ofuda & Q crescent wave
        const coreFrac = half > 0.5 ? 1 - distY / half : 1;
        const lum = (0.28 * r + 0.56 * g + 0.16 * b) / 255;
        const heat = Math.max(0, Math.min(0.999, coreFrac * 0.65 + lum * 0.45 - u * 0.15));
        const c = heat > 0.80 ? PAL[5]! : heat > 0.56 ? PAL[4]! : heat > 0.30 ? PAL[3]! : PAL[2]!;
        rgba[o] = c[0];
        rgba[o + 1] = c[1];
        rgba[o + 2] = c[2];
        rgba[o + 3] = 255;
      } else {
        // f004..f005: keep exact seamless source colors with crisp glacier-jade rim along the sculpted point
        if (half - distY < 2.2) {
          rgba[o] = PAL[3]![0];
          rgba[o + 1] = PAL[3]![1];
          rgba[o + 2] = PAL[3]![2];
        }
        rgba[o + 3] = 255;
      }
    }
  }

  // 3. On f006..f007, place a crisp 1:1 glacier-jade & imperial indigo-ink brush-flick droplet trail
  //    shooting off the sculpted blade tip toward the Q crescent wave (bridges hand-to-wave flow seamlessly).
  if (isStump) {
    const droplets: readonly [number, number, number, number, readonly [number, number, number]][] = [
      [maxBeamX - 24, -7, 4, 1, PAL[3]!],
      [maxBeamX - 15, 6, 3, 1, PAL[0]!],
      [maxBeamX - 8, -4, 3, 2, PAL[4]!],
      [maxBeamX - 2, 3, 2, 1, PAL[3]!],
    ];
    for (const [dlx, ddy, dw, dh, col] of droplets) {
      const cy = Math.round(slope * dlx + intercept) + ddy;
      for (let py = 0; py < dh; py++) {
        for (let px = 0; px < dw; px++) {
          const sx = dlx + px - ox;
          const sy = cy + py - oy;
          if (sx < 0 || sx >= rw || sy < 0 || sy >= rh) continue;
          const o = ((ry + sy) * bufW + rx + sx) * 4;
          if (rgba[o + 3]! > 127) continue;
          rgba[o] = col[0];
          rgba[o + 1] = col[1];
          rgba[o + 2] = col[2];
          rgba[o + 3] = 255;
        }
      }
    }
  }
}
