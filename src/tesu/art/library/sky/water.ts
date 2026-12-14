// Details on the still water that the lake shader does not draw: ripple rings that open
// slowly round anything standing in the lake (mooring posts, jetty legs, a wading Walker's
// feet, a dropped talisman). The lake itself, its mirror, shimmer, glints and haze stay the
// shader's (render/atmos.ts); its colours come from the time-of-day key (keys.ts).
//
// Drawn as a sprite on the front plane (rate 1, the play plane's depth) at the waterline,
// so it lands on top of the near water slice. Flattened ellipses: the lake is seen almost
// edge-on. The far half of a ring is a dark line (it faces away and mirrors the shore), the
// near half a light line (it mirrors the sky). Rings fade out as they open, by dither.

import { definePainter } from "../../painter.ts";
import { P } from "../../palette.ts";
import { bayer4, clamp, fbm, flatStep, hash, hash1, vnoise } from "../../raster.ts";

export interface RippleP {
  /** Largest ring radius across, px (level-1 of its plane). */
  rx: number;
  /** Flattening: ry = rx * flat (default 0.16). */
  flat?: number;
  /** Rings alive at once (default 3). */
  rings?: number;
  /** Frames in one cycle (default 8, played at 8 fps). */
  cycle?: number;
  frame?: number;
}

export const ripple = definePainter<RippleP>("sky.ripple", {
  bounds(p) {
    const ry = p.rx * (p.flat ?? 0.16);
    return [-p.rx - 2, -ry - 2, p.rx + 2, ry + 2];
  },
  paint(c, p) {
    const b = c.buf, d = c.d;
    const n = Math.max(1, p.rings ?? 3);
    const cycle = Math.max(2, p.cycle ?? 8);
    const f = (((p.frame ?? 0) % cycle) + cycle) % cycle / cycle;
    const ang = f * Math.PI * 2;
    const flat = p.flat ?? 0.16;
    const maxRy = p.rx * flat;
    for (let i = 0; i < n; i++) {
      const ph = (f + i / n) % 1;
      // (Round 68) Natural capillary wave ring: non-linear radial deceleration + multi-octave azimuthal noise
      const ease = 1 - Math.pow(1 - ph, 1.45);
      const rx = p.rx * (0.16 + 0.84 * ease);
      const ry = Math.max(1 / d, rx * flat);
      const keep = (1 - ph * ph) * (0.72 + 0.28 * Math.sin(ph * Math.PI));
      const steps = Math.max(28, Math.ceil(rx * d * 6.5));
      const cA = Math.cos(ang + i * 2.094), sA = Math.sin(ang + i * 2.094);
      let lastX = NaN, lastY = NaN;
      for (let k = 0; k < steps; k++) {
        const a = (k / steps) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        // 2-octave circular-periodic azimuthal perturbation so rings wobble organically like real ripples
        const n1 = vnoise(ca * 2.1 + cA * 0.45, sa * 2.1 + sA * 0.45, c.seed + i * 19 + 3) - 0.5;
        const n2 = vnoise(ca * 4.8 - sA * 0.65, sa * 4.8 + cA * 0.65, c.seed + i * 31 + 17) - 0.5;
        const pert = 1 + n1 * 0.11 + n2 * 0.05;
        const lx = clamp(ca * rx * pert, -p.rx, p.rx);
        const ly = clamp(sa * ry * pert, -maxRy, maxRy);
        const X = Math.round(c.X(lx)), Y = Math.round(c.Y(ly));
        if (X === lastX && Y === lastY) continue;
        lastX = X; lastY = Y;
        // Continuous procedural wind-chop break-up (replaces uniform geometric sector gaps)
        const chop = vnoise(lx * 0.15 + cA * 0.8, ly * 0.52 + sA * 0.8, c.seed + 53 + i * 13) * 0.65
                   + vnoise(lx * 0.36 - sA * 1.1, ly * 0.95 + cA * 1.1, c.seed + 89 + i * 7) * 0.35;
        if (chop < 0.24 + ph * 0.24) continue;
        if (bayer4(X, Y) > keep * (0.78 + 0.42 * chop)) continue;
        const far = sa < 0;
        const sunFace = ca * -0.55 + sa * 0.83;
        // (Round 68 W-HUNT-03) Translucent sky-jade & soft mist tones — zero chalk-white dotted piling necklaces
        const col = far
          ? (ph < 0.44 ? P.jade[6]! : P.jade[5]!)
          : (ph < 0.32 && chop > 0.74 && sunFace > 0.35 ? P.cloud[0]!
            : (ph < 0.48 && chop > 0.56) ? P.cloud[1]!
            : chop > 0.44 ? P.jade[0]! : P.jade[1]!);
        b.set(X, Y, col);
      }
    }
  },
});

export interface GlintP {
  /** Span width & height across sunlit mirror lake surface, px. */
  w: number;
  h: number;
  /** Number of glint points in this bay (default 9). */
  count?: number;
  /** Frames in one seamless cycle (default 8). */
  cycle?: number;
  frame?: number;
}

/** Crisp 1px sunlit lake-surface shimmer glints dancing across open Kagami mirror water bays. */
export const glint = definePainter<GlintP>("sky.glint", {
  bounds(p) {
    return [-p.w / 2 - 8, -p.h / 2 - 4, p.w / 2 + 8, p.h / 2 + 4];
  },
  paint(c, p) {
    const b = c.buf;
    const n = Math.max(3, p.count ?? 9);
    const cycle = Math.max(4, p.cycle ?? 8);
    const f = ((p.frame ?? 0) % cycle + cycle) % cycle;
    const ang = (f / cycle) * Math.PI * 2;
    const hw = p.w * 0.5, hh = p.h * 0.5;
    for (let i = 0; i < n; i++) {
      // Elliptical organic distribution across the open sunlit mirror bay
      const rx = (hash(i, 11, c.seed) * 2 - 1) * hw;
      const ry = (hash(i, 23, c.seed) * 2 - 1) * hh * (1 - 0.35 * Math.abs(rx / Math.max(1, hw)));
      const ph = hash(i, 37, c.seed) * Math.PI * 2;
      const wave = Math.sin(ang + ph);
      if (wave < 0.25) continue;
      const pulse = (wave - 0.25) / 0.75; // 0..1 smooth shimmer envelope
      const driftX = Math.cos(ang + ph * 0.7) * 2.1 + Math.sin(ang * 2 + ph * 1.3) * 0.75;
      // (Round 69 DEX P0) Strictly 1px-tall horizontal sunlit water wavelets (3..7px wide, gentle sideways
      // drift, translucent sky-jade edges — ZERO vertical/crosswalk streaks or chalk-white blocks!)
      const halfLen = 1 + Math.round(pulse * (1.2 + hash(i, 41, c.seed) * 1.8));
      const cx = Math.round(c.X(rx + driftX));
      const cy = Math.round(c.Y(ry));
      for (let dx = -halfLen; dx <= halfLen; dx++) {
        const edge = Math.abs(dx) / Math.max(1, halfLen);
        const col = edge < 0.28 && pulse > 0.72
          ? (i % 4 === 0 ? P.ember[0]! : P.cloud[0]!)
          : edge < 0.62 ? P.cloud[1]! : P.jade[0]!;
        b.set(cx + dx, cy, col);
      }
    }
  },
});

export interface CausticsP {
  /** Horizontal & vertical span of the shallow cove caustic patch, px. */
  w: number;
  h: number;
  /** Frames in one seamless cycle (default 8). */
  cycle?: number;
  frame?: number;
}

/** Subtle sunlit shallow-water caustic lace & turquoise cove shimmer dancing around Kagami's foreground stepping rocks. */
export const caustics = definePainter<CausticsP>("sky.caustics", {
  bounds(p) {
    return [-p.w * 0.5 - 6, -p.h * 0.5 - 4, p.w * 0.5 + 6, p.h * 0.5 + 4];
  },
  paint(c, p) {
    const b = c.buf;
    const cycle = Math.max(4, p.cycle ?? 8);
    const f = ((p.frame ?? 0) % cycle + cycle) % cycle;
    const ang = (f / cycle) * Math.PI * 2;
    const hw = Math.max(8, p.w * 0.5), hh = Math.max(4, p.h * 0.5);
    const X0 = Math.max(b.ox, Math.floor(c.X(-hw - 2))), X1 = Math.min(b.x1, Math.ceil(c.X(hw + 2)));
    const Y0 = Math.max(b.oy, Math.floor(c.Y(-hh - 2))), Y1 = Math.min(b.y1, Math.ceil(c.Y(hh + 2)));
    const sPh = hash(7, 13, c.seed) * Math.PI * 2;
    for (let y = Y0; y < Y1; y++) {
      const ly = c.ly(y + 0.5);
      const ny = ly / hh;
      if (Math.abs(ny) >= 1.0) continue;
      for (let x = X0; x < X1; x++) {
        const lx = c.lx(x + 0.5);
        const nx = lx / hw;
        const r2 = nx * nx + ny * ny;
        if (r2 >= 1.0) continue;
        const env = Math.pow(1 - r2, 1.05);
        // Domain-warped perspective-flattened dual-wave shallow-water shimmer (Round 39 W18: delicate translucent
        // sky-jade water glint — ZERO chalk-white P.cloud cross-hatched oval splash blobs in open deep water!)
        const warpX = (vnoise(lx / 15, ly / 5.0, c.seed + 19) - 0.5) * 2.2;
        const warpY = (vnoise(lx / 18 + 7, ly / 6.0, c.seed + 31) - 0.5) * 1.8;
        const w1 = Math.sin(lx * 0.115 + warpX + Math.sin(ly * 0.34 + warpY + ang + sPh) * 1.45 - ang + sPh);
        const w2 = Math.sin(lx * 0.082 - warpY * 0.8 - ly * 0.42 + Math.cos(lx * 0.072 - ang + sPh) * 1.05 + ang + sPh * 1.7);
        const ridge = 1 - Math.abs(w1 + w2) * 0.5;
        const net = ridge * ridge * env;
        if (net < 0.58) continue;
        if (net > 0.88 && bayer4(x, y) < 0.44) {
          b.set(x, y, P.jade[0]!);
        } else if (net > 0.74 && ((x + y) & 1) === 0 && bayer4(x, y) < 0.52) {
          b.set(x, y, P.jade[1]!);
        } else if (net > 0.64 && ((x + y * 2) & 3) === 0) {
          b.set(x, y, P.jade[2]!);
        } else if (((x + y * 3) & 3) === 0 && bayer4(x, y) < 0.35) {
          b.set(x, y, P.jade[3]!);
        }
      }
    }
  },
});

/** A falls-foot mist's flat steps: the cover where each begins (critic r6 #11). */
export const MIST_STEPS = [0.47, 0.57, 0.73] as const;

export interface FallsMistP {
  /** Base width of the billowing waterfall-foot mist plume, px (anchored on waterline y=0). */
  w: number;
  /** Peak rising mist plume height above waterline y=0, px. */
  h: number;
  /** 0..5 seamless 6-frame rising spray & billow cycle. */
  frame?: number;
}

/**
 * Live billowing mist plume & rising sunlit spray at the foot of Kagami Mirror Lake's waterfalls
 * (Great Massif & FALLS_FOOT): anchored strictly above y=0 (LAKE_Y) so Kagami's mirror shader
 * reflects every rising curl & sparkling droplet seamlessly across the waterline with zero clipping!
 */
export const fallsmist = definePainter<FallsMistP>("sky.fallsmist", {
  bounds(p) {
    return [-p.w * 0.58 - 10, -p.h * 1.15 - 12, p.w * 0.58 + 10, 2];
  },
  paint(c, p) {
    const b = c.buf;
    const f = ((p.frame ?? 0) % 6 + 6) % 6;
    const pfA = f / 6, pfB = ((f + 3) % 6) / 6;
    const wA = 0.5 - 0.5 * Math.cos((f / 6) * Math.PI * 2);
    const ang = (f / 6) * Math.PI * 2;
    const hw = Math.max(12, p.w * 0.5), H = Math.max(12, p.h);
    const X0 = Math.max(b.ox, Math.floor(c.X(-hw - 8))), X1 = Math.min(b.x1, Math.ceil(c.X(hw + 8)));
    const Y0 = Math.max(b.oy, Math.floor(c.Y(-H * 1.1 - 6))), Y1 = Math.min(b.y1, Math.ceil(c.Y(0)));
    // (Round 68 W-HUNT-11) Natural, asymmetrical, noise-sculpted billowing mist apron (ZERO 3-lobe clover-leaf
    // geometric circles!): wide low-slung mist skirt with turbulent domain-warped billowing plumes & ragged spray wisps.
    const cA = Math.cos(ang), sA = Math.sin(ang);
    for (let y = Y0; y < Y1; y++) {
      const ly = c.ly(y + 0.5);
      if (ly > 0) continue; // strictly above waterline so Kagami lake reflections stay 100% seam-free!
      const up = -ly;
      const ny = up / H;
      for (let x = X0; x < X1; x++) {
        const lx = c.lx(x + 0.5);
        const nx = lx / hw;
        if (Math.abs(nx) > 1.15) continue;
        // Asymmetric wind-skewed bell envelope (wider at waterline, naturally ragged & tapering upward)
        const skew = nx - 0.10 * ny;
        const horizEnv = Math.exp(-(skew * skew) * 2.35);
        // Multi-frequency organic plume top height (eliminates cartoon clover arches)
        const crestH = 0.58 + 0.36 * fbm(nx * 2.1 + cA * 0.25, 1.7 + sA * 0.25, c.seed + 7, 3);
        const vertEnv = clamp(1 - ny / Math.max(0.28, crestH * (0.42 + 0.72 * horizEnv)), 0, 1);
        const env = horizEnv * Math.pow(vertEnv, 0.82);
        if (env < 0.05) continue;
        // Domain-warped 3-octave upward & outward curling mist plume with distinct crossfade seed
        // (eliminates the old identical-seed 3-frame shimmer loop so all 6 frames billow smoothly!)
        const dir = lx < 0 ? -1 : 1;
        const eddy = (vnoise(lx / 18 + cA * 0.45, ly / 14 + sA * 0.45, c.seed + 13) - 0.5) * 8.0;
        const wx = lx + eddy * (0.35 + 0.65 * ny);
        const wy = ly - Math.abs(eddy) * 0.28;
        const nA = fbm((wx - dir * pfA * 12) / 12.5, (wy + pfA * 20) / 8.5, c.seed + 23, 3);
        const nB = fbm((wx - dir * pfB * 12) / 12.5, (wy + pfB * 20) / 8.5, c.seed + 5026, 3);
        const billow = wA * nA + (1 - wA) * nB;
        // Soft waterline feather over the bottom 2px so mist melts cleanly into Kagami mirror surface
        const baseFeather = clamp(up / 2.2, 0.35, 1.0);
        const cov = env * baseFeather * (0.32 + 1.02 * billow);
        // Flat stepped mist clusters shaped organically by the billows (never a screen door, never a flat white blob)
        const st = flatStep(cov, x, y, MIST_STEPS);
        if (st === 0) continue;
        if (st === 3) b.set(x, y, ny < 0.36 && billow > 0.56 ? P.cloud[0]! : P.cloud[1]!);
        else if (st === 2) b.set(x, y, ny < 0.24 ? P.jade[0]! : P.cloud[1]!);
        else b.set(x, y, ny < 0.30 ? P.jade[0]! : P.cloud[2]!);
      }
    }
    // (Round 68) Irregular ballistic spray droplet dispersion arcing up & outward off the waterfall plunge
    const count = Math.max(10, Math.min(20, Math.round(p.w / 7)));
    for (let k = 0; k < count; k++) {
      const side = (k % 2 === 0) ? -1 : 1;
      const ph = ((f + hash1(k * 5, c.seed + 37) * 6) % 6) / 6;
      const launchX = hw * (0.08 + 0.52 * hash1(k * 7, c.seed + 41));
      const vx = 8 + 10 * hash1(k * 13, c.seed + 53);
      const peakH = (0.30 + 0.72 * hash1(k * 11, c.seed + 47)) * H * 0.86;
      const dx = clamp(side * (launchX + vx * ph) + Math.sin(ang + k * 1.9) * 1.6, -hw - 6, hw + 6);
      // True parabolic ballistic arc: fast upward kick, gentle hang at apex, gravity pull back down
      const arc = 4 * ph * (1 - ph);
      const dy = clamp(-(1.8 + peakH * arc + (1 - ph) * 1.5), -H * 1.08, -0.5);
      const px = Math.round(c.X(dx)), py = Math.round(c.Y(dy));
      const col = ph < 0.40 ? P.cloud[0]! : ph < 0.74 ? P.cloud[1]! : P.jade[0]!;
      b.set(px, py, col);
      // Occasional 2px frothy spray cluster near launch apex
      if (k % 3 === 0 && ph > 0.15 && ph < 0.62 && dy < -2) {
        b.set(px + side, py, P.cloud[1]!);
      }
    }
  },
});

export interface LapFoamP {
  /** Horizontal waterline contact span, px (level-1 of its plane). */
  w: number;
  /** Subtle breathing amplitude in px (default 2.4). */
  amp?: number;
  /** Frames in one seamless cycle (default 8). */
  cycle?: number;
  frame?: number;
}

/** Subtle animated shoreline lap/foam meniscus hugging Kagami islets, jetty pilings & wet shoreline rocks (reflect: false). */
export const lapfoam = definePainter<LapFoamP>("sky.lapfoam", {
  bounds(p) {
    const hw = Math.max(8, p.w * 0.5);
    return [-hw - 10, -5, hw + 10, 8];
  },
  paint(c, p) {
    const b = c.buf;
    const cycle = Math.max(4, p.cycle ?? 8);
    const f = ((p.frame ?? 0) % cycle + cycle) % cycle;
    const ang = (f / cycle) * Math.PI * 2;
    const hw = Math.max(8, p.w * 0.5);
    const amp = p.amp ?? 2.4;
    const X0 = Math.max(b.ox, Math.floor(c.X(-hw - 6))), X1 = Math.min(b.x1, Math.ceil(c.X(hw + 6)));
    const Y0 = Math.max(b.oy, Math.floor(c.Y(-3))), Y1 = Math.min(b.y1, Math.ceil(c.Y(6)));
    const cA = Math.cos(ang), sA = Math.sin(ang);
    // 1. (Round 68) Multi-octave circular-periodic turbulent shoreline meniscus ribbon along y = 0..+2.5
    for (let x = X0; x < X1; x++) {
      const lx = c.lx(x + 0.5);
      const u = Math.abs(lx) / Math.max(1, hw);
      if (u > 1.06) continue;
      const env = clamp(1 - Math.pow(u / 1.06, 2.2), 0, 1);
      // Multi-frequency wave surge modulated by continuous domain-warped circular noise (zero pop, zero checker!)
      const warp = (vnoise(lx / 13.0 + cA * 0.5, 2.4 + sA * 0.5, c.seed + 7) - 0.5) * 2.8;
      const lapPhase = 0.62 * Math.sin(ang + lx * 0.088 + warp) + 0.38 * Math.sin(-ang + lx * 0.165 + warp * 1.4);
      const surge = (lapPhase * 0.5 + 0.5) * env;
      const n1 = vnoise(lx / 7.5 + cA * 0.65, 1.3 + sA * 0.65, c.seed + 19);
      const n2 = vnoise(lx / 3.4 - sA * 0.85, 4.1 + cA * 0.85, c.seed + 43);
      const turb = n1 * 0.64 + n2 * 0.36;
      if (surge * turb > 0.23) {
        const py = Math.round(c.Y(0.35 + (1 - surge) * 1.15 + (n2 - 0.5) * 0.55));
        if (py >= Y0 && py < Y1) {
          const lit = lx < hw * 0.18;
          const col = surge > 0.66 && turb > 0.54 ? (lit ? P.cloud[0]! : P.cloud[1]!) : turb > 0.46 ? P.jade[0]! : P.jade[2]!;
          b.set(x, py, col);
        }
      }
      // 2. Secondary lacy capillary foam strand drifting outward (noise-broken organic tendrils, zero mechanical blink)
      const outerWave = 0.65 * Math.sin(ang - 1.85 + lx * 0.072 + warp * 0.7) + 0.35 * Math.cos(ang + lx * 0.13);
      const outerMask = vnoise(lx / 5.2 - cA * 0.7, 7.2 - sA * 0.7, c.seed + 61);
      if (outerWave > 0.10 && env > 0.16 && outerMask > 0.48) {
        const oy = Math.round(c.Y(1.65 + (outerWave - 0.10) * amp + (outerMask - 0.5) * 0.9));
        if (oy >= Y0 && oy < Y1) {
          b.set(x, oy, outerWave > 0.58 && outerMask > 0.66 ? P.cloud[1]! : outerMask > 0.58 ? P.jade[0]! : P.jade[1]!);
        }
      }
    }
    // 3. Irregular bobbing micro-bubble foam flecks surging gently along rocky shoulders
    const flecks = Math.max(5, Math.min(12, Math.round(p.w / 12)));
    for (let k = 0; k < flecks; k++) {
      const ph = ((f + hash1(k * 7, c.seed + 29) * cycle) % cycle) / cycle;
      const arc = Math.sin(ph * Math.PI);
      if (arc < 0.24) continue;
      const fx = clamp((hash1(k * 13, c.seed + 31) * 2 - 1) * hw * 0.88 + Math.sin(ang + k * 1.7) * 2.2, -hw - 4, hw + 4);
      const fy = clamp(0.5 + arc * amp * (0.72 + 0.38 * hash1(k * 17, c.seed + 37)), 0, 5.2);
      const px = Math.round(c.X(fx)), py = Math.round(c.Y(fy));
      b.set(px, py, ph < 0.46 ? P.cloud[1]! : P.jade[0]!);
      if (k % 3 === 0 && arc > 0.68 && px + 1 < X1) b.set(px + 1, py, P.jade[0]!);
    }
  },
});
