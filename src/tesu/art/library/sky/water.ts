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
    const f = ((p.frame ?? 0) % cycle) / cycle;
    const flat = p.flat ?? 0.16;
    for (let i = 0; i < n; i++) {
      const ph = (f + i / n) % 1;
      // rings start just outside the post and open; thin and faint by the time they are wide
      const rx = p.rx * (0.18 + 0.82 * ph);
      const ry = Math.max(1 / d, rx * flat);
      const keep = 1 - ph * ph;
      const steps = Math.max(24, Math.ceil(rx * d * 6));
      let lastX = NaN, lastY = NaN;
      for (let k = 0; k < steps; k++) {
        const a = (k / steps) * Math.PI * 2;
        const X = Math.round(c.X(Math.cos(a) * rx)), Y = Math.round(c.Y(Math.sin(a) * ry));
        if (X === lastX && Y === lastY) continue;
        lastX = X; lastY = Y;
        // gaps: a ring is never a perfect line on real water
        const seg = Math.floor((a / (Math.PI * 2)) * 13);
        const hSeg = hash(seg, i, c.seed);
        if (hSeg < 0.18) continue;
        if (bayer4(X, Y) > keep) continue;
        const far = Math.sin(a) < 0;
        const col = far
          ? (ph < 0.42 ? P.jade[6]! : P.jade[5]!)
          : (ph < 0.38 && hSeg > 0.80 ? P.ember[1]! : ph < 0.52 ? P.cloud[0]! : P.jade[0]!);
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
      const driftX = Math.cos(ang + ph * 0.7) * 2.2;
      const halfLen = 1 + Math.round(pulse * (2.5 + hash(i, 41, c.seed) * 3.5));
      const cx = Math.round(c.X(rx + driftX));
      const cy = Math.round(c.Y(ry));
      for (let dx = -halfLen; dx <= halfLen; dx++) {
        const edge = Math.abs(dx) / Math.max(1, halfLen);
        const col = edge < 0.35 && pulse > 0.65
          ? (i % 4 === 0 ? P.ember[0]! : P.cloud[0]!)
          : edge < 0.7 ? P.cloud[1]! : P.jade[0]!;
        b.set(cx + dx, cy, col);
      }
      // Subtle 3px sunlit diamond cross-sparkle on peak gleam
      if (pulse > 0.76 && (i % 3 === 0)) {
        b.set(cx, cy - 1, P.cloud[0]!);
        b.set(cx, cy + 1, P.cloud[1]!);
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
    // Asymmetric multi-lobe rising mist dome hugging the waterfall foot (wider at waterline, billowing up & out)
    const lobes: [number, number, number, number][] = [
      [-0.46, 0.24, 0.52, 0.34],
      [-0.08, 0.44, 0.48, 0.50],
      [0.34, 0.30, 0.50, 0.38],
      [0.12, 0.16, 0.64, 0.24],
    ];
    for (let y = Y0; y < Y1; y++) {
      const ly = c.ly(y + 0.5);
      if (ly > 0) continue; // strictly above waterline so Kagami lake reflections stay 100% seam-free!
      const up = -ly;
      const ny = up / H;
      for (let x = X0; x < X1; x++) {
        const lx = c.lx(x + 0.5);
        const nx = lx / hw;
        let env = 0;
        for (const [cx, cy, rx, ry] of lobes) {
          const dx = (nx - cx) / rx;
          const dy = (ny - cy) / ry;
          const d = Math.hypot(dx, dy);
          if (d < 1.0) env = Math.max(env, (1 - d * d) * (1 - d * 0.22));
        }
        if (env < 0.06) continue;
        // Seamless 2-phase upward & gently outward billowing mist noise
        const dir = lx < 0 ? -1 : 1;
        const nA = fbm((lx - dir * pfA * 10) / 14, (ly + pfA * 18) / 9, c.seed + 23, 2);
        const nB = fbm((lx - dir * pfB * 10) / 14, (ly + pfB * 18) / 9, c.seed + 23, 2);
        const billow = wA * nA + (1 - wA) * nB;
        // Soft waterline feather over the bottom 2px so mist melts cleanly into Kagami mirror surface
        const baseFeather = clamp(up / 2.2, 0.35, 1.0);
        const cov = env * baseFeather * (0.36 + 0.92 * billow);
        // (critic r6 #11: "a regular 1 px checkerboard clipped into rectangles") the plume in flat steps, solid
        // clusters the billows shape (their edges wander with them), and only a narrow seam where two steps meet
        // dithers: never a screen door over the whole plume
        const st = flatStep(cov, x, y, MIST_STEPS);
        if (st === 0) continue;
        if (st === 3) b.set(x, y, ny > 0.28 ? P.cloud[0]! : P.cloud[1]!);
        else if (st === 2) b.set(x, y, P.cloud[1]!);
        else b.set(x, y, ny < 0.2 ? P.jade[0]! : P.cloud[2]!);
      }
    }
    // Delicate rising sunlit spray droplets kicking upward off the waterfall plunge
    const count = Math.max(8, Math.min(16, Math.round(p.w / 8)));
    for (let k = 0; k < count; k++) {
      const side = (k % 2 === 0) ? -1 : 1;
      const ph = ((f + k * 1.35) % 6) / 6;
      const dx = side * (hw * (0.14 + 0.56 * hash1(k * 7, c.seed + 41)) + ph * 10);
      const dy = -(2 + (0.25 + 0.72 * hash1(k * 11, c.seed + 47)) * H * 0.78 * Math.sin(ph * Math.PI) + Math.sin(ang + k) * 1.2);
      if (dy >= 0) continue;
      b.set(Math.round(c.X(dx)), Math.round(c.Y(dy)), ph < 0.45 ? P.cloud[0]! : ph < 0.78 ? P.cloud[1]! : P.jade[0]!);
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
    // 1. Broken breathing horizontal meniscus ribbon right along y = 0..+2 (quietly pulsing outward & receding)
    for (let x = X0; x < X1; x++) {
      const lx = c.lx(x + 0.5);
      const u = Math.abs(lx) / Math.max(1, hw);
      if (u > 1.06) continue;
      const env = clamp(1 - Math.pow(u / 1.06, 2.2), 0, 1);
      const lapPhase = Math.sin(ang + lx * 0.095 + hash1(Math.floor(lx / 14), c.seed + 7) * 2.2);
      const surge = (lapPhase * 0.5 + 0.5) * env;
      // Quiet dark capillary trough right at ly = -0.5, bright broken meniscus glint just below it at ly = 0.5..2.5
      const n = vnoise(lx / 6.5 + Math.cos(ang) * 0.6, 1.3 + Math.sin(ang) * 0.4, c.seed + 19);
      if (surge * n > 0.24) {
        const py = Math.round(c.Y(0.4 + (1 - surge) * 1.1));
        if (py >= Y0 && py < Y1) {
          const lit = lx < hw * 0.15;
          const col = surge > 0.68 && n > 0.56 ? (lit ? P.cloud[0]! : P.cloud[1]!) : n > 0.48 ? P.jade[0]! : P.jade[2]!;
          b.set(x, py, col);
        }
      }
      // Subtle secondary outer lap ripple drifting outward at ly = +2..+4.5 (broken by Bayer & noise -> never a solid bar!)
      const outerPhase = Math.sin(ang - 1.9 + lx * 0.07);
      if (outerPhase > 0.12 && env > 0.18 && n > 0.44 && ((x + f) & 1) === 0) {
        const oy = Math.round(c.Y(1.8 + (outerPhase - 0.12) * amp));
        if (oy >= Y0 && oy < Y1) {
          b.set(x, oy, outerPhase > 0.62 && n > 0.62 ? P.cloud[1]! : P.jade[1]!);
        }
      }
    }
    // 2. Delicate bobbing waterline foam flecks hugging rocky shoulders
    const flecks = Math.max(4, Math.min(10, Math.round(p.w / 14)));
    for (let k = 0; k < flecks; k++) {
      const ph = ((f + k * 1.6) % cycle) / cycle;
      const fx = (hash1(k * 13, c.seed + 31) * 2 - 1) * hw * 0.88 + Math.sin(ang + k * 1.7) * 1.8;
      const fy = 0.6 + Math.sin(ph * Math.PI) * amp * 0.9;
      if (Math.sin(ph * Math.PI) < 0.25) continue;
      b.set(Math.round(c.X(fx)), Math.round(c.Y(fy)), ph < 0.5 ? P.cloud[1]! : P.jade[0]!);
    }
  },
});
