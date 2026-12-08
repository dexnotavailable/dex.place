// Living animated sky elements (Round 25 S2): far crane flocks, soaring mountain swallows,
// drifting cherry/gold wind petals, and subtle diagonal sun-shaft / sunlit mist-wisp shimmer.
// Strict TESU P-palette indexed pixel art, crisp Bayer-4 dither where feathered (zero smooth
// alpha, zero outline ink), deterministic, bounded, and bit-exact seamless across plate tiles.

import { definePainter, type PaintCtx } from "../../painter.ts";
import { P } from "../../palette.ts";
import { bayer4, clamp, fbm1, hash1 } from "../../raster.ts";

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
  /** "rays" (sun-shaft motes), "wisps" (swept cirrus-silk), "halo" (solar radiance), "collar" (floating sky-island mist wrap), or "seaveil" (billowing low alpine valley mist-sea bank). */
  kind: "rays" | "wisps" | "halo" | "collar" | "seaveil";
  /** Optional colour mood for "rays": "warm" (sunlit gold/peach, default) or "cool" (canyon waterfall mist-ivory). */
  tone?: "warm" | "cool";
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
    const cPeriwinkle = P.fallcu[4]!;
    const cAir = P.range[0]!;

    if (p.kind === "rays") {
      // Ethereal Makoto Shinkai morning sun-shaft air shimmer (warm gold/peach default) or cool-ivory
      // canyon waterfall mist-glint updraft (`tone: "cool"`, zero scratch lines, zero halftone dot bands!)
      const isCool = p.tone === "cool";
      const cMistBright = P.cloud[1]!;
      const moteCount = 34;
      for (let mi = 0; mi < moteCount; mi++) {
        const stream = mi % 3;
        const streamX = (stream - 1) * (p.w * 0.28);
        const u = (((f / SKY_LIFE_FRAMES) + hash1(mi, c.seed + 263)) % 1);
        const jitterX = (hash1(mi, c.seed + 269) - 0.5) * 34;
        // Cool waterfall mist-glint motes drift gently upward; sunlit rays drift diagonally down-east
        const my = isCool ? hh * 0.76 - u * (p.h * 1.48) : -hh * 0.80 + u * (p.h * 1.52);
        const mx = isCool
          ? streamX + jitterX + Math.sin(u * Math.PI * 2 + mi * 1.3) * 6.4
          : streamX + jitterX + (my + hh) * 0.36 + Math.sin(u * Math.PI * 2 + mi * 1.3) * 5.2;
        if (mx < -hw + 2 || mx > hw - 2 || my < -hh + 2 || my > hh - 2) continue;
        const twinkle = Math.sin(phase + mi * 1.25);
        if (twinkle < -0.35) continue;
        const warm = mi % 3 !== 2;
        const coreCol = isCool
          ? (twinkle > 0.28 ? cWhite : warm ? cMistBright : cAir)
          : (twinkle > 0.28 ? (warm ? cGold : cCream) : (warm ? cCream : cWhite));
        const rimCol = isCool ? (warm ? cMistBright : cMist) : (warm ? cPeach : cCream);
        pxPlot(c, mx, my, coreCol);
        if (twinkle > 0.48) {
          // Soft 5-pixel sunlit / mist-glint diamond sparkle at peak shimmer
          pxPlot(c, mx - 1, my, rimCol);
          pxPlot(c, mx + 1, my, rimCol);
          pxPlot(c, mx, my - 1, isCool ? cWhite : cCream);
          pxPlot(c, mx, my + 1, isCool ? cMist : (warm ? cPeach : cWhite));
        } else if (twinkle > -0.02) {
          // Delicate 2px drift glint
          pxPlot(c, mx + 1, my + (isCool ? -0.6 : 0.6), rimCol);
        }
      }
      return;
    }

    if (p.kind === "halo") {
      // Round 33 S10: Delicate Makoto Shinkai golden-hour sunlit cloud-shoulder radiance veil.
      // Paints ONE organic warm ivory-peach sunlit mist veil gently sweeping south-east from the
      // morning sun with a luminous solid sunlit core, smooth 1-2px Bayer-4 mist feathering (never
      // a hollow checkerboard strip!), and 14 twinkling golden-ivory morning air glints. Strictly 8f periodic!
      const cosP = Math.cos(phase);
      const sinP = Math.sin(phase);
      const halfSpan = hw * 0.78;
      for (let y = Ya; y < Yb; y++) {
        const ly = c.ly(y + 0.5);
        for (let x = Xa; x < Xb; x++) {
          const lx = c.lx(x + 0.5);
          const nx = (lx + hw * 0.06) / halfSpan;
          if (nx <= -1 || nx >= 1) continue;
          const sway = Math.sin(nx * 2.0 - phase) * 2.2 + (fbm1(lx * 0.04 + cosP * 0.38, c.seed + 409, 3) - 0.5) * 4.6;
          const spineY = -hh * 0.06 + nx * (hh * 0.34) + sway;
          const dy = ly - spineY;
          // Fuller sunlit head toward upper-left (sunward), tapering gently into a warm mist tail down-right
          const dHead = nx + 0.28;
          const headSwell = 0.50 + 0.72 * Math.exp(-(dHead * dHead) * 3.2);
          const env = Math.pow(Math.max(0, 1 - nx * nx), 1.15) * headSwell;
          const puff = 0.66 + 0.50 * fbm1(lx * 0.058 - sinP * 0.48, c.seed + 433, 2);
          const localTh = 3.6 * env * puff;
          if (localTh < 0.4 || Math.abs(dy) > localTh * 1.42) continue;
          const core = clamp(1 - Math.abs(dy) / (localTh * 1.44), 0, 1);
          const endTaper = clamp(Math.min((nx + 1) * 1.45, (1 - nx) * 1.45), 0, 1);
          const breath = 0.84 + 0.16 * Math.sin(phase + nx * 2.4);
          const dens = Math.pow(core, 1.18) * Math.pow(endTaper, 1.15) * breath;
          if (dens <= 0.14) continue;
          if (dens < 0.78 && bayer4(x, y) > dens * 1.18) continue;
          // Pure warm Makoto Shinkai morning sunlight ramp (cream -> warm peach -> ivory -> soft mist)
          let col: number;
          if (dy < 0 && dens > 0.52) col = cCream;
          else if (dens > 0.56) col = cPeach;
          else if (dens > 0.34) col = cWhite;
          else col = cAir;
          b.set(x, y, col);
        }
      }
      // Subtle twinkling sunlit air glints drifting gently along the warm morning radiance
      for (let gi = 0; gi < 14; gi++) {
        const u = (((f / SKY_LIFE_FRAMES) + hash1(gi, c.seed + 461)) % 1);
        const gx = -hw * 0.76 + u * (p.w * 1.44);
        const gy = (hash1(gi, c.seed + 467) - 0.5) * (p.h * 0.72) + (u - 0.5) * (p.h * 0.28);
        if (gx < -hw + 2 || gx > hw - 2 || gy < -hh + 2 || gy > hh - 2) continue;
        const tw = Math.sin(phase + gi * 1.45);
        if (tw < 0.12) continue;
        pxPlot(c, gx, gy, tw > 0.55 ? cGold : cCream);
        if (tw > 0.66) {
          pxPlot(c, gx - 1, gy, cPeach);
          pxPlot(c, gx + 1, gy, cPeach);
          pxPlot(c, gx, gy - 1, cCream);
          pxPlot(c, gx, gy + 1, cWhite);
        }
      }
      return;
    }

    if (p.kind === "collar") {
      // Round 36 S13: Studio Ghibli / Makoto Shinkai floating sky-island sunlit cloud-collar mist wrap.
      // Cradles the lower trailing karst roots of Bell & Drum Sky Palaces in a lush U-hammock cloud belt
      // with billowing sunlit cream-peach upper puffs, luminous ivory core, cool periwinkle-mist lower
      // veil, and soft Bayer-4 atmospheric feathering drifting eastward across all 8 frames (strictly
      // periodic, zero hard edges, zero dark ink!).
      const cosP = Math.cos(phase);
      const sinP = Math.sin(phase);
      const strands: readonly [number, number, number, number, number, number][] = [
        // [by, cx0, halfSpan, bowlAmp, th, phOff]
        [-hh * 0.06, -hw * 0.02, hw * 0.86, hh * 0.42, Math.max(4.4, hh * 0.42), 0.0],
        [ hh * 0.22,  hw * 0.06, hw * 0.72, hh * 0.28, Math.max(3.4, hh * 0.34), 2.3],
      ];
      for (let y = Ya; y < Yb; y++) {
        const ly = c.ly(y + 0.5);
        for (let x = Xa; x < Xb; x++) {
          const lx = c.lx(x + 0.5);
          for (let bi = 0; bi < strands.length; bi++) {
            const [by, cx0, halfSpan, bowlAmp, th, phOff] = strands[bi]!;
            const nx = (lx - cx0) / halfSpan;
            if (nx <= -1 || nx >= 1) continue;
            // Gentle U-shaped cradle: dips softly across the rocky root waist & sweeps upward at both flanks
            const bowl = (1 - nx * nx) * bowlAmp - bowlAmp * 0.42;
            const breeze = Math.sin(nx * 2.5 - phase + phOff) * 1.6;
            const curl = (fbm1(lx * 0.056 - cosP * 0.52 + bi * 2.3, c.seed + 503 + bi * 29, 3) - 0.5) * 3.6;
            const spineY = by + bowl + breeze + curl;
            const dy = ly - spineY;

            // Fuller billowing puffs across the central root waist, tapering softly into feathery wisps at flanks
            const env = Math.pow(Math.max(0, 1 - nx * nx), 0.85);
            const lobe = 0.68 + 0.50 * fbm1(lx * 0.082 - sinP * 0.60 + bi * 4.1, c.seed + 541 + bi * 17, 2);
            const localTh = th * env * lobe;
            if (localTh < 0.4 || Math.abs(dy) > localTh * 1.48) continue;

            const core = clamp(1 - Math.abs(dy) / (localTh * 1.42), 0, 1);
            const endTaper = clamp(Math.min((nx + 1) * 2.2, (1 - nx) * 2.2), 0, 1);
            const breath = 0.86 + 0.14 * Math.sin(phase + nx * 2.8 + phOff);
            const dens = Math.pow(core, 0.96) * endTaper * breath;
            if (dens <= 0.14) continue;
            if (dens < 0.72 && bayer4(x, y) > dens * 1.24) continue;

            // 5-tone sunlit Shinkai cloud-collar lighting: sunlit cream-peach top crest, luminous ivory body,
            // cool periwinkle/mist shadow belly dissolving into sky air
            let col: number;
            if (dy < -localTh * 0.18 && dens > 0.42) {
              col = nx < 0.25 && dens > 0.60 ? cCream : cPeach;
            } else if (dens > 0.58) {
              col = cWhite;
            } else if (dens > 0.36) {
              col = dy > localTh * 0.15 ? cPeriwinkle : cMist;
            } else {
              col = cAir;
            }
            b.set(x, y, col);
            break;
          }
        }
      }
      return;
    }

    if (p.kind === "seaveil") {
      // Round 49 S26: Makoto Shinkai / Ghibli billowing alpine valley mist-sea bank.
      // Sculpts organic overlapping sunlit cumulus-mist pillows drifting gently eastward across 8 periodic
      // frames, with solid crisp pixel-art cloud puffs and a delicate 1-2px Bayer-4 mist fringe (zero flat
      // ruler bars, zero noisy checkerboard skirts, zero ink!) wrapping distant valley horizons & the Giant
      // Walker's wading hooves in layered alpine atmosphere.
      const cosP = Math.cos(phase);
      const sinP = Math.sin(phase);
      const cMistBright = P.cloud[1]!;
      // 7 organically staggered rounded cloud-mist puffs spanning the bank (asymmetric, sunlit upper-left)
      const puffs: readonly [number, number, number, number, number][] = [
        // [cxFrac, cyFrac, rxFrac, ryFrac, phOff]
        [-0.58,  0.14, 0.30, 0.46, 0.0],
        [-0.30, -0.08, 0.34, 0.66, 1.1],
        [-0.04, -0.14, 0.36, 0.74, 2.2],
        [ 0.22, -0.02, 0.34, 0.64, 3.3],
        [ 0.48,  0.10, 0.30, 0.50, 4.4],
        [-0.14,  0.16, 0.48, 0.48, 1.7],
        [ 0.16,  0.20, 0.44, 0.44, 3.9],
      ];
      for (let y = Ya; y < Yb; y++) {
        const ly = c.ly(y + 0.5);
        for (let x = Xa; x < Xb; x++) {
          const lx = c.lx(x + 0.5);
          const nxAll = lx / hw;
          if (nxAll <= -1 || nxAll >= 1) continue;
          // Evaluate union of rounded organic cloud-mist domes (periodic eastward breeze breath)
          let best = 0;
          let topLight = 0;
          let lowerShade = 0;
          for (let pi = 0; pi < puffs.length; pi++) {
            const [cxF, cyF, rxF, ryF, phOff] = puffs[pi]!;
            const driftX = Math.sin(phase + phOff) * 3.2;
            const driftY = Math.cos(phase + phOff) * 0.9;
            const cx = cxF * hw + driftX;
            const cy = cyF * hh + driftY;
            const rx = rxF * hw;
            const ry = ryF * hh;
            const dx = (lx - cx) / rx;
            const dy = (ly - cy) / ry;
            const d2 = dx * dx + dy * dy;
            if (d2 >= 1.35) continue;
            // Subtle organic fbm rim sculpting (keeps billowing pixel-art puff silhouettes!)
            const edgeNoise = (fbm1(lx * 0.055 - cosP * 0.42 + pi * 2.7, c.seed + 601 + pi * 17, 2) - 0.5) * 0.34;
            const val = 1.0 - Math.sqrt(d2) + edgeNoise;
            if (val > best) {
              best = val;
              // Upper-left sun direction (dx < 0, dy < 0) illuminates crest; lower foot cools into horizon air
              topLight = clamp(-dy * 0.85 - dx * 0.28, -1, 1);
              lowerShade = clamp(dy, 0, 1);
            }
          }
          if (best <= 0.04) continue;
          // Soft horizontal end-taper & gentle lower mist dissolution into pale horizon air
          const endTaper = clamp(Math.min((nxAll + 1) * 2.8, (1 - nxAll) * 2.8), 0, 1);
          const footFade = ly > hh * 0.46 ? clamp(1 - (ly - hh * 0.46) / (hh * 0.54), 0, 1) : 1;
          const breath = 0.92 + 0.08 * Math.sin(phase + nxAll * 2.4 + sinP * 0.5);
          const dens = best * endTaper * footFade * breath;
          if (dens <= 0.06) continue;
          // Crisp pixel-art sunlit top crests + delicate Bayer-4 mist feathering along lower foot & trailing flanks
          const ditherBand = ly < 0 ? 0.20 : 0.34;
          if (dens < ditherBand && bayer4(x, y) > dens / ditherBand) continue;

          // 5-tone Shinkai valley cloud-mist lighting: sunlit cream-peach upper-left domes, ivory crests,
          // pale mist body, and cool blue-air feathered lower skirt dissolving seamlessly into horizon mist
          let col: number;
          if (topLight > 0.44 && dens > 0.32) {
            col = topLight > 0.62 && dens > 0.44 ? cCream : cPeach;
          } else if (topLight > 0.14 && dens > 0.34) {
            col = cWhite;
          } else if (lowerShade < 0.28 && dens > 0.26) {
            col = cMistBright;
          } else if (lowerShade < 0.56 && dens > 0.18) {
            col = cMist;
          } else {
            col = cAir;
          }
          b.set(x, y, col);
        }
      }
      return;
    }

    // "wisps" (Round 32 S9): organic wind-swept Makoto Shinkai cirrus-silk wisp cluster — one fuller
    // sunlit head-puff trailing east-upward into an upturned curled tail, accompanied by a smaller
    // airy leeward wisp tendril, with Bayer-4 mist feathering (zero parallel bars, zero oval loops,
    // zero comb-tooth row skips!). Strictly periodic across all 8 frames!
    const plumes: readonly [number, number, number, number, number, number, number, number][] = [
      // [by, cx0, halfSpan, slope, th, headBias, phOff, seedOff]
      [hh * 0.10, -hw * 0.04, hw * 0.82, -hh * 0.50, 3.8, -0.32, 0.0, 311],
      [-hh * 0.30, hw * 0.22, hw * 0.44, -hh * 0.22, 2.0, -0.18, 2.5, 353],
    ];
    const cosP = Math.cos(phase);
    const sinP = Math.sin(phase);
    for (let y = Ya; y < Yb; y++) {
      const ly = c.ly(y + 0.5);
      for (let x = Xa; x < Xb; x++) {
        const lx = c.lx(x + 0.5);
        for (let bi = 0; bi < plumes.length; bi++) {
          const [by, cx0, halfSpan, slope, th, headBias, phOff, sOff] = plumes[bi]!;
          const nx = (lx - cx0) / halfSpan;
          if (nx <= -1 || nx >= 1) continue;
          // Natural windward-swept S-curve with organic fbm curl + delicate upturned cirrus tail
          const windCurl = Math.sin(nx * 2.2 - phase + phOff) * 2.4 + Math.cos(nx * 1.4 + phOff) * 1.6;
          const tailLift = nx > 0.18 ? -Math.pow((nx - 0.18) / 0.82, 1.9) * (hh * 0.28) : 0;
          const orgWobble = (fbm1(lx * 0.042 + cosP * 0.45, c.seed + sOff, 3) - 0.5) * 5.0;
          const spineY = by + nx * slope + windCurl + tailLift + orgWobble;
          const dy = ly - spineY;

          // Asymmetric Shinkai cirrus profile: fuller sunlit cumulus-wisp head at headBias, tapering
          // gently into a long, airy wind-drawn silk tail (never symmetric!)
          const dHead = nx - headBias;
          const headSwell = 0.52 + 0.68 * Math.exp(-(dHead * dHead) * 3.6);
          const env = Math.pow(Math.max(0, 1 - nx * nx), 1.05) * headSwell;
          const puff = 0.62 + 0.56 * fbm1(lx * 0.062 - sinP * 0.55 + bi * 3.1, c.seed + sOff + 17, 2);
          const localTh = th * env * puff;
          if (localTh < 0.35 || Math.abs(dy) > localTh * 1.45) continue;

          // Smooth density field feathered organically via Bayer-4 ordered dither (zero comb teeth!)
          const core = clamp(1 - Math.abs(dy) / (localTh * 1.38), 0, 1);
          const endTaper = clamp(Math.min((nx + 1) * 2.2, (1 - nx) * 1.7), 0, 1);
          const wispyBreak = 0.78 + 0.22 * Math.sin(lx * 0.15 - phase + bi * 2.4);
          const dens = Math.pow(core, 1.08) * endTaper * wispyBreak;
          if (dens <= 0.13) continue;
          if (dens < 0.76 && bayer4(x, y) > dens * 1.18) continue;

          // 4-tone Shinkai cirrus-silk lighting: warm cream-peach sunward upper ridge, ivory core,
          // cool periwinkle/mist lower belly & feathered atmospheric veil
          let col: number;
          if (dy < -localTh * 0.16 && dens > 0.42) {
            col = dens > 0.60 ? cCream : cPeach;
          } else if (dens > 0.62) {
            col = cWhite;
          } else if (dens > 0.38) {
            col = dy > localTh * 0.18 ? cPeriwinkle : cMist;
          } else {
            col = cAir;
          }
          b.set(x, y, col);
          break;
        }
      }
    }
  },
});

// ---------------------------------------------------------------------------
// 4. sky.isleglow — Floating Sky-Island (Bell & Drum) warm temple hearthlight & eave-lantern glints
// ---------------------------------------------------------------------------
export interface IsleGlowP {
  /** Which floating sky palace ("bell" or "drum"), anchored 1:1 to isle-bell / isle-drum (0px seam). */
  variant: "bell" | "drum";
  /** 8-frame breathing / swaying cycle (0..7). */
  frame?: number;
}

export const isleGlow = definePainter<IsleGlowP>("sky.isleglow", {
  bounds(p) {
    return p.variant === "bell" ? [-24, -58, 24, -15] : [-34, -75, 34, -22];
  },
  paint(c, p) {
    const f = (((p.frame ?? 0) % SKY_LIFE_FRAMES) + SKY_LIFE_FRAMES) % SKY_LIFE_FRAMES;
    const phase = (f / SKY_LIFE_FRAMES) * Math.PI * 2;
    const cHot = P.ember[0]!;     // #fff4d6 luminous warm candlelight peak
    const cWarm = P.ember[1]!;    // #ffe0a3 bright sanctuary amber
    const cAmber = P.ember[2]!;   // #f8bd6c mid temple amber
    const cDeep = P.ember[3]!;    // #e08c46 deep hearth amber
    const cGold0 = P.gold[0]!;    // #fff7c6 bright sunlit gold glint
    const cGold1 = P.gold[1]!;    // #ffe27c antique gold
    const cRed1 = P.red[1]!;      // #ff7a55 warm crimson-orange lantern glow
    const cRed3 = P.red[3]!;      // #ca3220 crimson lacquer eave-lantern cap

    const plotCell = (lx: number, ly: number, col: number): void => {
      const xa = Math.max(c.buf.ox, Math.floor(c.X(lx)));
      const xb = Math.min(c.buf.x1, Math.ceil(c.X(lx + 1)));
      const ya = Math.max(c.buf.oy, Math.floor(c.Y(ly)));
      const yb = Math.min(c.buf.y1, Math.ceil(c.Y(ly + 1)));
      for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) c.buf.set(x, y, col);
    };

    const paintBay = (x0: number, x1: number, y0: number, y1: number, phOff: number): void => {
      const br = 0.5 + 0.5 * Math.sin(phase + phOff);
      // Only paint interior amber cells on the warmer half-cycles so windows gently breathe over baked pixels
      const core = br > 0.72 ? cHot : br > 0.44 ? cWarm : cAmber;
      const rim = br > 0.62 ? cWarm : br > 0.30 ? cAmber : cDeep;
      const midY = Math.floor((y0 + y1) / 2);
      for (let ly = y0; ly <= y1; ly++) {
        for (let lx = x0; lx <= x1; lx++) {
          const isCenter = ly === midY || (ly === midY + 1 && x1 - x0 >= 1);
          if (br < 0.22 && !isCenter) continue;
          plotCell(lx, ly, isCenter ? core : rim);
        }
      }
    };

    const paintEaveLantern = (ex: number, ey: number, phOff: number): void => {
      const sway = Math.sin(phase + phOff);
      const dx = sway > 0.42 ? 1 : sway < -0.42 ? -1 : 0;
      const pulse = 0.5 + 0.5 * Math.sin(phase * 2 + phOff);
      plotCell(ex, ey, cRed3);
      plotCell(ex + dx, ey + 1, pulse > 0.55 ? cGold0 : cWarm);
      plotCell(ex + dx, ey + 2, pulse > 0.45 ? cRed1 : cRed3);
    };

    if (p.variant === "bell") {
      // 1F sanctuary amber lattice bays (preserving vertical dark timber mullions at lx = -3, 0, +3 pixel-exact!)
      paintBay(-5, -4, -22, -20, 0.0);
      paintBay(-2, -1, -22, -20, 0.75);
      paintBay(1, 2, -22, -20, 1.5);
      paintBay(4, 5, -22, -20, 2.25);
      paintBay(9, 10, -21, -20, 3.0);
      // 2F open belfry hanging bronze bell sunlit metallic catchlight
      const bellGlint = Math.sin(phase + 0.4);
      if (bellGlint > -0.15) {
        plotCell(0, -37, bellGlint > 0.45 ? cGold0 : cGold1);
        if (bellGlint > 0.35) plotCell(0, -36, cGold1);
      }
      // Golden spire finial sunlit micro-glint
      if (f === 2 || f === 3) {
        plotCell(0, -55, f === 3 ? cGold0 : cGold1);
        if (f === 3) plotCell(-1, -55, cWarm);
      }
      // 4 delicate swaying upturned-eave micro-lanterns (2F & 1F jade roof eave tips)
      paintEaveLantern(-17, -43, 0.2);
      paintEaveLantern(17, -43, 1.8);
      paintEaveLantern(-21, -28, 3.4);
      paintEaveLantern(21, -28, 5.0);
    } else {
      // Drum Palace 1F sanctuary lattice bays (preserving mullions at lx = -15, -9, -5, -1, +4, +8, +14 pixel-exact!)
      paintBay(-17, -16, -30, -27, 0.3);
      paintBay(-14, -13, -30, -27, 1.0);
      paintBay(-8, -7, -30, -27, 1.7);
      paintBay(-4, -3, -30, -27, 2.4);
      paintBay(1, 2, -30, -27, 3.1);
      paintBay(5, 6, -30, -27, 3.8);
      paintBay(12, 13, -30, -27, 4.5);
      paintBay(15, 16, -30, -27, 5.2);
      // 2F flanking sanctuary lattice windows
      paintBay(-16, -15, -51, -48, 0.9);
      paintBay(13, 14, -51, -48, 3.6);
      // 2F central imperial crimson drum gilded tack-rim catchlights
      const drumW = Math.sin(phase + 1.1);
      const drumE = Math.sin(phase + 4.2);
      if (drumW > 0.0) plotCell(-6, -50, drumW > 0.55 ? cGold0 : cGold1);
      if (drumE > 0.0) plotCell(5, -50, drumE > 0.55 ? cGold0 : cGold1);
      // Golden spire finial sunlit micro-glint (staggered out of phase with Bell Palace!)
      if (f === 5 || f === 6) {
        plotCell(0, -72, f === 6 ? cGold0 : cGold1);
        if (f === 6) plotCell(-1, -72, cWarm);
      }
      // 4 delicate swaying upturned-eave micro-lanterns (2F & 1F jade roof eave horns)
      paintEaveLantern(-31, -60, 0.6);
      paintEaveLantern(30, -60, 2.3);
      paintEaveLantern(-32, -38, 3.9);
      paintEaveLantern(31, -38, 5.4);
    }
  },
});
