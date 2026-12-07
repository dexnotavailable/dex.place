// Living animated sky elements (Round 25 S2): far crane flocks, soaring mountain swallows,
// drifting cherry/gold wind petals, and subtle diagonal sun-shaft / sunlit mist-wisp shimmer.
// Strict TESU P-palette indexed pixel art, crisp Bayer-4 dither where feathered (zero smooth
// alpha, zero outline ink), deterministic, bounded, and bit-exact seamless across plate tiles.

import { definePainter, type PaintCtx } from "../../painter.ts";
import { P } from "../../palette.ts";
import { clamp, hash1 } from "../../raster.ts";

export const SKY_LIFE_FRAMES = 8;

// ---------------------------------------------------------------------------
// 1. sky.flock — High-altitude far crane echelons & soaring mountain swallows
// ---------------------------------------------------------------------------
export interface FlockP {
  /** "crane" (slender outstretched neck/legs, sunlit white wings with dark primaries) or "swallow" (swept indigo-slate wings & forked tail). */
  variant: "crane" | "swallow";
  /** Bird count in the formation (3..7). */
  n: number;
  /** Formation span in level-1 plane px (centered around anchor [0, 0]). */
  w: number;
  h: number;
  /** Nominal body length in level-1 px (default 8 for crane, 6 for swallow). */
  size?: number;
  /** Flight direction (+1 east, -1 west, default +1). */
  dir?: 1 | -1;
  /** 8-frame wingbeat cycle (0..7). */
  frame?: number;
}

/** Smooth 8-frame wing lift (-1 high upstroke .. +1 deep downstroke) for dignified cranes. */
const CRANE_WING = [-0.72, -0.18, 0.78, 0.62, 0.14, -0.34, -0.78, -0.92];
/** Vertical body counter-bob per crane wingbeat phase (level-1 px). */
const CRANE_BOB = [-0.5, -1.1, -0.4, 0.6, 1.1, 0.8, 0.2, -0.2];

/** Agile 8-frame swept wing angle for banking mountain swallows (-1 high swept V .. +1 sharp flick). */
const SWALLOW_WING = [-0.88, -0.35, 0.12, 0.68, 0.45, -0.15, -0.62, -0.95];
/** Subtle undulating darting motion per swallow phase. */
const SWALLOW_BOB = [-1.4, -0.6, 0.7, 1.4, 0.9, -0.2, -1.1, -1.5];

function pxPlot(c: PaintCtx, lx: number, ly: number, col: number): void {
  const x = Math.floor(c.X(lx));
  const y = Math.floor(c.Y(ly));
  if (x >= c.buf.ox && x < c.buf.x1 && y >= c.buf.oy && y < c.buf.y1) c.buf.set(x, y, col);
}

function paintCrane(c: PaintCtx, cx: number, cy: number, s: number, dir: number, lift: number, glide: boolean): void {
  const step = 0.5 / Math.max(0.5, c.d);
  const lit = P.cumulus[0]!;
  const body = P.cloud[0]!;
  const mid = P.cloud[3]!;
  const shade = P.range[5]!;
  const tip = P.tile[4]!;
  const crown = P.red[2]!;

  const effLift = glide ? -0.18 : lift;
  const wingLen = s * 1.45;
  const wingYScale = Math.abs(effLift) < 0.22 ? 0.28 : effLift;

  // Far wing (slightly recessed behind body, cooler shade + dark primary tips)
  for (let k = step; k <= wingLen * 0.92; k += step) {
    const u = k / (wingLen * 0.92);
    const sweep = -dir * (u * u * s * 0.48 + u * s * 0.14);
    const wy = cy - 0.7 + k * wingYScale * 0.78 - (effLift < 0 ? u * 0.6 : 0);
    const chord = Math.max(step, s * 0.34 * (1 - u * 0.72));
    for (let q = 0; q <= chord; q += step) {
      const col = u > 0.66 ? tip : q < chord * 0.4 ? mid : shade;
      pxPlot(c, cx + dir * 0.6 + sweep - dir * q, wy, col);
    }
  }

  // Slender outstretched body in profile (sunlit dorsal ridge, cool belly)
  for (let k = -s * 0.42; k <= s * 0.42; k += step) {
    const t = 1 - (k / (s * 0.42)) ** 2;
    pxPlot(c, cx + dir * k, cy - 0.35, lit);
    if (t > 0.25) pxPlot(c, cx + dir * k, cy + 0.35, body);
    if (t > 0.55) pxPlot(c, cx + dir * k, cy + 0.95, shade);
  }

  // Outstretched crane neck + tiny head & vermilion crown glint + fine bill
  for (let k = s * 0.42; k <= s * 0.92; k += step) {
    const u = (k - s * 0.42) / (s * 0.5);
    pxPlot(c, cx + dir * k, cy - 0.4 - u * 0.55, u > 0.72 ? lit : body);
  }
  if (s >= 7 && c.d >= 0.7) pxPlot(c, cx + dir * (s * 0.88), cy - 1.25, crown);
  pxPlot(c, cx + dir * (s * 1.06), cy - 0.85, tip);
  pxPlot(c, cx + dir * (s * 1.18), cy - 0.8, tip);

  // Trailing slender crane legs straight behind tail
  for (let k = s * 0.44; k <= s * 1.05; k += step) {
    pxPlot(c, cx - dir * k, cy + 0.35 + ((k - s * 0.44) / s) * 0.35, tip);
  }

  // Near wing (bright sunlit upper leading edge, luminous white middle, crisp black-slate primary tips)
  for (let k = step; k <= wingLen; k += step) {
    const u = k / wingLen;
    const arch = Math.sin(u * Math.PI) * 0.65 * (effLift <= 0 ? -1 : 1);
    const sweep = -dir * (u * u * s * 0.42);
    const wy = cy - 0.25 + k * wingYScale * 0.95 + arch;
    const chord = Math.max(step, s * 0.46 * (1 - u * 0.68));
    for (let q = 0; q <= chord; q += step) {
      let col: number;
      if (u > 0.65) col = q > chord * 0.28 ? tip : shade;
      else if (q > chord - step * 1.6) col = P.tile[3]!;
      else if (q < chord * 0.34) col = lit;
      else if (q < chord * 0.72) col = body;
      else col = mid;
      pxPlot(c, cx + sweep - dir * q + dir * s * 0.08, wy, col);
    }
  }
}

function paintSwallow(c: PaintCtx, cx: number, cy: number, s: number, dir: number, lift: number): void {
  const step = 0.5 / Math.max(0.5, c.d);
  const dark = P.tile[4]!;
  const slate = P.tile[2]!;
  const cobalt = P.blue[3]!;
  const glint = P.cumulus[0]!;
  const cream = P.cloud[1]!;

  // Sleek tapered dart body (dark cobalt back, warm cream throat/belly glint)
  for (let k = -s * 0.42; k <= s * 0.48; k += step) {
    const u = (k + s * 0.42) / (s * 0.9);
    pxPlot(c, cx + dir * k, cy - 0.3, u > 0.62 ? cobalt : dark);
    if (u > 0.25 && u < 0.85) pxPlot(c, cx + dir * k, cy + 0.4, u > 0.55 ? glint : cream);
  }

  // Signature forked swallow tail (crisp swept V-fork)
  for (let k = s * 0.4; k <= s * 1.08; k += step) {
    const u = (k - s * 0.4) / (s * 0.68);
    pxPlot(c, cx - dir * k, cy - 0.2 - u * 1.25, dark);
    pxPlot(c, cx - dir * k, cy + 0.25 + u * 1.05, slate);
  }

  // Swept crescent wings (wider agile arc, sharp tapering tips)
  const wingLen = s * 1.62;
  for (const [isNear, offX, yMul] of [[false, 0.55, 0.72], [true, 0, 1.0]] as const) {
    for (let k = step; k <= wingLen * (isNear ? 1 : 0.84); k += step) {
      const u = k / (wingLen * (isNear ? 1 : 0.84));
      const sweep = -dir * (u * s * 0.58 + u * u * s * 0.44);
      const wy = cy - 0.15 + k * lift * 0.92 * yMul - Math.sin(u * Math.PI) * 0.55;
      const chord = Math.max(step, s * 0.36 * (1 - u * 0.8));
      for (let q = 0; q <= chord; q += step) {
        const col = isNear
          ? (q < chord * 0.35 && u < 0.52 ? glint : u > 0.58 ? dark : slate)
          : (u > 0.48 ? dark : cobalt);
        pxPlot(c, cx + dir * offX + sweep - dir * q, wy, col);
      }
    }
  }
}

export const flock = definePainter<FlockP>("sky.flock", {
  bounds(p) {
    const s = p.size ?? (p.variant === "crane" ? 8 : 6);
    const padX = Math.ceil(s * 2.2) + 4;
    const padY = Math.ceil(s * 2.2) + 5;
    return [-p.w / 2 - padX, -p.h / 2 - padY, p.w / 2 + padX, p.h / 2 + padY];
  },
  paint(c, p) {
    const n = Math.max(1, Math.min(9, p.n));
    const s0 = p.size ?? (p.variant === "crane" ? 8 : 6);
    const dir = p.dir ?? 1;
    const f = (((p.frame ?? 0) % SKY_LIFE_FRAMES) + SKY_LIFE_FRAMES) % SKY_LIFE_FRAMES;

    // Arrange in a natural echelon / sweeping V-arc so the flock reads immediately at sky distance
    for (let i = 0; i < n; i++) {
      const rank = i === 0 ? 0 : Math.ceil(i / 2);
      const wingSide = i === 0 ? 0 : i % 2 === 1 ? -1 : 1;
      const maxRank = Math.max(1, Math.ceil((n - 1) / 2));
      const frac = rank / maxRank;

      const jitterX = (hash1(i, c.seed + 11) - 0.5) * (p.w * 0.14);
      const jitterY = (hash1(i, c.seed + 23) - 0.5) * (p.h * 0.18);
      const bx = dir * (p.w * 0.42 - frac * p.w * 0.84) + jitterX;
      const by = wingSide * frac * (p.h * 0.36) + (hash1(i, c.seed + 37) - 0.5) * (p.h * 0.16) + jitterY;
      const si = s0 * (0.86 + 0.24 * hash1(i, c.seed + 41)) * (1 - frac * 0.12);

      const ph = Math.floor(hash1(i, c.seed + 53) * SKY_LIFE_FRAMES);
      const k = (f + ph) % SKY_LIFE_FRAMES;
      // Subtle forward surge inside the box during the cycle so stationary/slow flocks feel fluidly airborne
      const surge = Math.sin(((f + i * 1.3) / SKY_LIFE_FRAMES) * Math.PI * 2) * 1.2 * dir;

      if (p.variant === "crane") {
        const glide = hash1(i, c.seed + 67) < 0.32 && (k === 5 || k === 6);
        paintCrane(c, bx + surge, by + CRANE_BOB[k]!, si, dir, CRANE_WING[k]!, glide);
      } else {
        paintSwallow(c, bx + surge, by + SWALLOW_BOB[k]!, si, dir, SWALLOW_WING[k]!);
      }
    }
  },
});

// ---------------------------------------------------------------------------
// 2. sky.petals — High-altitude drifting cherry blossom & sunlit gold wind petals
// ---------------------------------------------------------------------------
export interface PetalsP {
  /** Breeze corridor span in level-1 plane px (centered on anchor [0, 0]). */
  w: number;
  h: number;
  /** Number of wind-borne petals (5..14). */
  n: number;
  /** Palette mood: "cherry" (sakura pink), "gold" (sunlit gold/cream), or "mixed". */
  palette?: "cherry" | "gold" | "mixed";
  /** Breeze direction (+1 drifting east-down, -1 drifting west-down; default +1). */
  dir?: 1 | -1;
  /** 8-frame periodic loop (0..7). */
  frame?: number;
}

function paintPetal(c: PaintCtx, cx: number, cy: number, tilt: number, big: boolean, lit: number, mid: number, tip: number): void {
  const step = 0.5 / Math.max(0.5, c.d);
  // 4-pose tumbling silhouette (diagonal teardrop -> flat crescent -> vertical curl -> reverse glint)
  const poses: readonly [number, number][] = [
    [1.0, 0.42],
    [0.85, -0.55],
    [0.35, 0.92],
    [-0.78, 0.55],
  ];
  const [vx, vy] = poses[tilt & 3]!;
  const nx = -vy, ny = vx;
  const len = big ? 2.1 : 1.55;
  for (let t = -len; t <= len; t += step) {
    const u = (t + len) / (2 * len);
    const col = u < 0.38 ? lit : u < 0.78 ? mid : tip;
    pxPlot(c, cx + vx * t, cy + vy * t, col);
    // Slight curved thickness in the middle of the petal
    if (u > 0.22 && u < 0.76) {
      pxPlot(c, cx + vx * t + nx * 0.7, cy + vy * t + ny * 0.7, u < 0.5 ? lit : mid);
    }
  }
}

export const petals = definePainter<PetalsP>("sky.petals", {
  bounds(p) {
    return [-p.w / 2 - 5, -p.h / 2 - 5, p.w / 2 + 5, p.h / 2 + 5];
  },
  paint(c, p) {
    const n = Math.max(1, Math.min(18, p.n));
    const mode = p.palette ?? "mixed";
    const dir = p.dir ?? 1;
    const f = (((p.frame ?? 0) % SKY_LIFE_FRAMES) + SKY_LIFE_FRAMES) % SKY_LIFE_FRAMES;
    const tLoop = f / SKY_LIFE_FRAMES;

    for (let i = 0; i < n; i++) {
      const phX = hash1(i, c.seed + 101);
      const baseY = (hash1(i, c.seed + 107) - 0.5) * (p.h * 0.74);
      const ampY = (0.08 + 0.10 * hash1(i, c.seed + 113)) * p.h;
      const phW = hash1(i, c.seed + 127) * Math.PI * 2;
      // Continuous periodic breeze progression across the 8-frame loop (each petal wraps smoothly)
      const u = (phX + tLoop) % 1;
      const x = dir * ((u - 0.5) * (p.w - 8));
      const wave = Math.sin(u * Math.PI * 2 + phW) * ampY;
      const gentleFall = (u - 0.5) * (p.h * 0.24);
      const y = clamp(baseY + wave + gentleFall, -p.h / 2 + 2, p.h / 2 - 2);

      const isGold = mode === "gold" || (mode === "mixed" && i % 3 === 1);
      const big = hash1(i, c.seed + 137) > 0.45;
      const tilt = (f + Math.floor(hash1(i, c.seed + 149) * 4)) & 3;

      if (isGold) {
        paintPetal(c, x, y, tilt, big, P.gold[0]!, P.gold[1]!, P.gold[3]!);
      } else {
        paintPetal(c, x, y, tilt, big, P.blossom[0]!, P.blossom[2]!, P.blossom[4]!);
      }
    }
  },
});

// ---------------------------------------------------------------------------
// 3. sky.shimmer — Subtle animated diagonal sun-shaft shimmer & drifting sunlit air wisps
// ---------------------------------------------------------------------------
export interface ShimmerP {
  /** Span in level-1 plane px (centered on anchor [0, 0]). */
  w: number;
  h: number;
  /** "rays" (diagonal morning sun-shaft shimmer motes & air filaments) or "wisps" (horizontal silk-thin sunlit mist wisps). */
  kind: "rays" | "wisps";
  /** 8-frame breathing / drifting cycle (0..7). */
  frame?: number;
}

export const shimmer = definePainter<ShimmerP>("sky.shimmer", {
  bounds(p) {
    return [-p.w / 2 - 2, -p.h / 2 - 2, p.w / 2 + 2, p.h / 2 + 2];
  },
  paint(c, p) {
    const b = c.buf;
    const hw = p.w / 2, hh = p.h / 2;
    const Xa = Math.max(b.ox, Math.floor(c.X(-hw)));
    const Xb = Math.min(b.x1, Math.ceil(c.X(hw)));
    const Ya = Math.max(b.oy, Math.floor(c.Y(-hh)));
    const Yb = Math.min(b.y1, Math.ceil(c.Y(hh)));
    if (Xa >= Xb || Ya >= Yb) return;

    const f = (((p.frame ?? 0) % SKY_LIFE_FRAMES) + SKY_LIFE_FRAMES) % SKY_LIFE_FRAMES;
    const phase = (f / SKY_LIFE_FRAMES) * Math.PI * 2;
    const cCream = P.cumulus[0]!;
    const cPeach = P.cumulus[1]!;
    const cWhite = P.cloud[0]!;
    const cGold = P.gold[0]!;
    const cMist = P.cloud[2]!;

    if (p.kind === "rays") {
      // Ethereal Makoto Shinkai morning sun-shaft air shimmer: drifting golden & ivory light motes
      // sparkling softly along 3 diagonal morning sun currents (zero scratch-like 1px lines!)
      const moteCount = 28;
      for (let mi = 0; mi < moteCount; mi++) {
        const stream = mi % 3;
        const streamX = (stream - 1) * (p.w * 0.28);
        const u = (((f / SKY_LIFE_FRAMES) + hash1(mi, c.seed + 263)) % 1);
        const jitterX = (hash1(mi, c.seed + 269) - 0.5) * 32;
        const my = -hh * 0.80 + u * (p.h * 1.52);
        const mx = streamX + jitterX + (my + hh) * 0.36 + Math.sin(u * Math.PI * 2 + mi * 1.3) * 5.0;
        if (mx < -hw + 2 || mx > hw - 2 || my < -hh + 2 || my > hh - 2) continue;
        const twinkle = Math.sin(phase + mi * 1.25);
        if (twinkle < -0.38) continue;
        const warm = mi % 2 === 0;
        const coreCol = twinkle > 0.28 ? (warm ? cGold : cCream) : cWhite;
        pxPlot(c, mx, my, coreCol);
        if (twinkle > 0.45) {
          // Soft 5-pixel sunlit diamond sparkle at peak shimmer
          pxPlot(c, mx - 1, my, warm ? cPeach : cCream);
          pxPlot(c, mx + 1, my, warm ? cPeach : cCream);
          pxPlot(c, mx, my - 1, cWhite);
          pxPlot(c, mx, my + 1, cWhite);
        } else if (twinkle > -0.05) {
          // Delicate 2px sunlit drift glint
          pxPlot(c, mx + 1, my + 0.6, warm ? cPeach : cCream);
        }
      }
      return;
    }

    // "wisps": 3 organic, asymmetrical hand-pixelled Shinkai cirrus/mist ribbons with crisp solid
    // sunlit cores tapering cleanly into fine horizontal wind-torn hair-streaks (zero checkerboard grid!)
    const ribbons: readonly [number, number, number, number, number][] = [
      [-hh * 0.46, -hw * 0.10, hw * 0.76, 2.5, 0.0],
      [hh * 0.04,   hw * 0.06, hw * 0.88, 3.1, 2.2],
      [hh * 0.50,  -hw * 0.04, hw * 0.68, 2.2, 4.4],
    ];
    for (let y = Ya; y < Yb; y++) {
      const ly = c.ly(y + 0.5);
      for (let x = Xa; x < Xb; x++) {
        const lx = c.lx(x + 0.5);
        for (let bi = 0; bi < ribbons.length; bi++) {
          const [by, cx0, halfSpan, th, bph] = ribbons[bi]!;
          const nx = (lx - cx0) / halfSpan;
          if (Math.abs(nx) >= 1) continue;
          // Asymmetric tapered wind-stream curve
          const arch = Math.sin(nx * 3.6 - phase + bph) * 2.2 + Math.cos(nx * 1.9 + bph) * 1.1;
          const dy = ly - (by + arch);
          const env = Math.pow(Math.max(0, 1 - nx * nx), 0.85);
          const localTh = th * env * (0.82 + 0.18 * Math.sin(nx * 6.5 - phase + bph));
          if (Math.abs(dy) > localTh) continue;
          const core = 1 - Math.abs(dy) / Math.max(0.4, localTh);
          const endFrac = Math.min(nx + 1, 1 - nx); // 0 at tips .. 1 at middle
          // Tips shred cleanly into fine horizontal 1px wind filaments (alternate rows + sliding dash)
          if (endFrac < 0.36) {
            if (((y + bi + (f & 1)) & 1) === 1) continue;
            const dash = Math.sin(lx * 0.35 - phase * 1.5 + bi * 2.1);
            if (dash < 0.35 - endFrac * 1.4) continue;
          } else if (core < 0.32 && ((x - f + y) & 1) === 1) {
            continue;
          }
          const col = dy < -localTh * 0.18
            ? (core > 0.45 ? cCream : cPeach)
            : core > 0.42
              ? cWhite
              : cMist;
          b.set(x, y, col);
          break;
        }
      }
    }
  },
});
