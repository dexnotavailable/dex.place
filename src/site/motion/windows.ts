// Windows into the world (Dex 10-18 / 10-19): each section's window looks into Tesu's upgraded
// modular pixel-art world — the Walker wading through mist and sunlit anime clouds, the Foxiang Ge
// jade-and-crimson palace citadel, the mountain gorge stone-arch viaduct and Storr crags, Kagami's
// azure mirror lake and mossy cove, the cliff pine at dusk, and the palace entrance pavilion in
// morning mist.
//
// Performance: landmarks use pre-baked, Tesu-palette-locked lossless WebP pixel-art assets
// (7-28 KB each, cached once across all bands, zero mid-scroll Web Worker raster storms), sky
// backdrops paint once per window as one smooth gradient for the sky and one for the lake, faintly
// dithered (a 2 x H strip repeated across: no 400k-px CPU ImageData loops), and first paints defer
// cleanly until scroll settles when data-moving is active.

import { LOOK } from "./looks.ts";
import type { Look } from "./look-mode.ts";
import { painterWorker, type PainterEntry } from "./painters.ts";
import type { CloudDone, CloudJob } from "./paint-core.ts";

export type SceneId = "sky" | "palace" | "isles" | "lake" | "pine" | "door";

type Rgb = [number, number, number];

export interface ScenePiece {
  kind: string;
  p: Record<string, unknown>;
  /** The piece's height as a share of the window's (its density is chosen to fit). */
  fit: number;
  /** Where its anchor sits, shares of the window (x across, y down). */
  x: number;
  y: number;
  /** Optional pre-baked pixel-art WebP asset URL (bypasses slow procedural worker rasterization). */
  img?: string;
  /** Horizontal flip for modular symmetry. */
  flip?: boolean;
  /** Vertical anchor share inside the image (0 = top, 1 = bottom; defaults to 1). */
  ay?: number;
  /** Slow sway across (art px) and its speed; a bob up and down (art px); a crossing (art px / s, wraps). */
  sway?: number;
  speed?: number;
  bob?: number;
  cross?: number;
  seed?: number;
  /** How far it sinks into the sky's haze (0..1: far things paler). */
  haze?: number;
  /** How near it is, 0 (the sky) .. 1 (the nearest): how much it moves under a look with depth (default by kind). */
  z?: number;
}

export interface Scene {
  /** The worker whose painters draw any procedural pieces (e.g. birds, cliff pine). */
  entry: PainterEntry;
  /** Sky colours, top to bottom (one smooth gradient through them, faintly dithered: no flat stripes). */
  sky: Rgb[];
  pieces: ScenePiece[];
  /** A lake from this height down (share of the window), its colours top to bottom. */
  water?: { y: number; tones: Rgb[] };
  /** A band of mist (mistMask: flat tones tinted from the sky's last key, an opaque body, wisps torn off its top; no
   *  dither) from this height, this deep (shares), drawn before piece `before`. With no lake it runs on to the window's
   *  foot; over a lake it keeps its depth and frays at its foot. `dens` (0..1, 0.75 if not given) sizes its shred zone. */
  mist?: { y: number; h: number; before: number; dens?: number };
  /** The Walker (the world's own wade cycle, public/tesu/walker/wade-280), wading in the mist & water: height share (he is
   *  drawn at the nearest whole-number scale to it), where his feet stand, haze (depth only: the sprite keeps its own
   *  values, solid to his feet; the mist's opaque body hides his shins). */
  walker?: { fit: number; x: number; y: number; haze: number; before: number };
  /** The same place framed for a wide window (wider than WIDE : 1, across the page): its own pieces (and mist). */
  wide?: Pick<Scene, "pieces"> & Partial<Pick<Scene, "mist" | "water" | "walker">>;
  /** The pieces of it in front of the paper on the home page (.band__fore): shares of the fore box, no sky. Atmosphere
   *  only (clouds, birds), and never in a place with buildings: the fore draws over the whole band, so anything here
   *  sits in front of the place's own landmarks (r006: a cloud hid the pagoda's roof tiers, a pine floated in the sky). */
  fore?: ScenePiece[];
}

/** A window this much wider than tall shows its place's wide framing (the windows across the page). */
export const WIDE = 1.8;

// Vibrant summer anime skies harmonized with Tesu's upgraded world atmosphere
const NOON: Rgb[] = [[24, 98, 196], [56, 146, 226], [108, 184, 238], [174, 218, 246], [220, 242, 252]];
const HIGH: Rgb[] = [[20, 84, 184], [46, 132, 216], [96, 174, 234], [164, 214, 246], [218, 242, 252]];
const DAWN: Rgb[] = [[40, 112, 198], [92, 160, 224], [166, 208, 240], [232, 236, 236], [250, 240, 222]];
const DUSK: Rgb[] = [[52, 62, 120], [118, 96, 156], [212, 132, 148], [246, 176, 132], [254, 214, 160]];
const AFTER: Rgb[] = [[30, 102, 188], [76, 152, 220], [142, 196, 236], [206, 232, 246], [242, 240, 228]];
const MIST: Rgb[] = [[124, 166, 198], [162, 196, 220], [198, 220, 236], [224, 236, 244], [240, 246, 250]];
const AZURE_LAKE: Rgb[] = [[206, 238, 248], [144, 208, 232], [86, 168, 208], [52, 128, 176], [30, 92, 144]];
const MIST_LAKE: Rgb[] = [[218, 240, 248], [172, 218, 236], [122, 186, 216], [78, 148, 188], [46, 110, 156]];

const ART = {
  cloudMain: "/tesu/art/cloud-main/00.webp",
  cloudEast: "/tesu/art/cloud-east/00.webp",
  storr: "/tesu/art/storr-crags/00.webp",
  keep: "/tesu/art/palace-keep/00.webp",
  wing: "/tesu/art/palace-wing/00.webp",
  terrace: "/tesu/art/palace-terrace/00.webp",
  arch: "/tesu/art/arch-span/00.webp",
  pillar: "/tesu/art/rock-pillar/00.webp",
  shoulder: "/tesu/art/rock-shoulder/00.webp",
  cove: "/tesu/art/cove-rocks/00.webp",
} as const;

/** The places (art px are the world's; every landmark uses Tesu's upgraded modular pixel art). */
export const SCENES: Readonly<Record<SceneId, Scene>> = {
  // 1. The Walker wading knee-deep in Kagami's misty azure lake beneath colossal sunlit anime clouds (never floating!)
  sky: {
    fore: [{ kind: "op.cloud", p: {}, img: ART.cloudEast, fit: 0.72, x: 0.56, y: 1.06, sway: 4, speed: 0.035, seed: 71 }],
    entry: "sky",
    sky: HIGH,
    water: { y: 0.76, tones: MIST_LAKE },
    // the mist covers his shins and the water, not his thighs or hips (r002: he reads solid, grounded)
    mist: { y: 0.72, h: 0.13, before: 3, dens: 0.52 },
    walker: { fit: 0.54, x: 0.52, y: 0.84, haze: 0.34, before: 3 },
    pieces: [
      { kind: "op.cloud", p: {}, img: ART.cloudMain, fit: 0.64, x: 0.32, y: 0.73, sway: 4, speed: 0.03, seed: 5, haze: 0.08 },
      { kind: "op.cloud", p: {}, img: ART.cloudEast, fit: 0.46, x: 0.80, y: 0.74, sway: 5, speed: 0.035, seed: 7, haze: 0.12 },
      { kind: "op.farkarst", p: {}, img: ART.storr, fit: 0.30, x: 0.14, y: 0.78, haze: 0.45, seed: 3 },
      { kind: "op.islet", p: {}, img: ART.cove, fit: 0.24, x: 0.86, y: 0.86, ay: 0.84, haze: 0.15, seed: 4 },
      { kind: "op.birds", p: { n: 4, w: 120, h: 40, kind: "egret", size: 5 }, fit: 0.09, x: 0.34, y: 0.36, cross: 5, seed: 9 },
    ],
  },
  // 2. The upgraded Summer Palace Foxiang Ge citadel: glazed jade roofs, crimson colonnades, carved white marble terrace
  palace: {
    entry: "palace",
    sky: DAWN,
    mist: { y: 0.86, h: 0.14, before: 2, dens: 0.58 },
    pieces: [
      { kind: "op.cloud", p: {}, img: ART.cloudEast, fit: 0.44, x: 0.72, y: 0.54, sway: 4, speed: 0.03, seed: 11, haze: 0.1 },
      { kind: "op.farkarst", p: {}, img: ART.storr, fit: 0.28, x: 0.16, y: 0.82, haze: 0.45, seed: 12 },
      { kind: "op.rock", p: {}, img: ART.terrace, fit: 0.30, x: 0.28, y: 0.79, ay: 0.19, seed: 13 },
      { kind: "op.rock", p: {}, img: ART.terrace, fit: 0.30, x: 0.72, y: 0.79, ay: 0.19, flip: true, seed: 14 },
      { kind: "op.palace", p: {}, img: ART.keep, fit: 0.52, x: 0.50, y: 0.77, ay: 1.0, seed: 15 },
      { kind: "op.tower", p: {}, img: ART.wing, fit: 0.28, x: 0.20, y: 0.79, ay: 1.0, seed: 16 },
      { kind: "op.tower", p: {}, img: ART.wing, fit: 0.28, x: 0.80, y: 0.79, ay: 1.0, flip: true, seed: 17 },
    ],
    wide: {
      mist: { y: 0.86, h: 0.14, before: 2, dens: 0.58 },
      pieces: [
        { kind: "op.cloud", p: {}, img: ART.cloudMain, fit: 0.48, x: 0.20, y: 0.54, sway: 4, speed: 0.03, seed: 10, haze: 0.1 },
        { kind: "op.cloud", p: {}, img: ART.cloudEast, fit: 0.44, x: 0.82, y: 0.54, sway: 4, speed: 0.035, seed: 11, haze: 0.1 },
        { kind: "op.rock", p: {}, img: ART.terrace, fit: 0.30, x: 0.32, y: 0.79, ay: 0.19, seed: 13 },
        { kind: "op.rock", p: {}, img: ART.terrace, fit: 0.30, x: 0.68, y: 0.79, ay: 0.19, flip: true, seed: 14 },
        { kind: "op.palace", p: {}, img: ART.keep, fit: 0.52, x: 0.50, y: 0.77, ay: 1.0, seed: 15 },
        { kind: "op.tower", p: {}, img: ART.wing, fit: 0.28, x: 0.22, y: 0.79, ay: 1.0, seed: 16 },
        { kind: "op.tower", p: {}, img: ART.wing, fit: 0.28, x: 0.78, y: 0.79, ay: 1.0, flip: true, seed: 17 },
      ],
    },
  },
  // 3. Mountain gorge & stone-arch viaduct beneath Storr spires and towering summer thunderheads (replaces old floating island)
  isles: {
    fore: [{ kind: "op.cloud", p: {}, img: ART.cloudMain, fit: 0.68, x: 0.50, y: 1.08, sway: 4, speed: 0.035, seed: 73 }],
    entry: "sky",
    sky: NOON,
    mist: { y: 0.78, h: 0.22, before: 4, dens: 0.76 },
    pieces: [
      { kind: "op.cloud", p: {}, img: ART.cloudMain, fit: 0.56, x: 0.66, y: 0.58, sway: 4, speed: 0.03, seed: 17, haze: 0.06 },
      { kind: "op.isle", p: {}, img: ART.storr, fit: 0.62, x: 0.50, y: 0.88, ay: 1.0, haze: 0.16, seed: 19 },
      { kind: "op.rock", p: {}, img: ART.arch, fit: 0.38, x: 0.50, y: 0.68, ay: 0.04, seed: 23 },
      { kind: "op.rock", p: {}, img: ART.shoulder, fit: 0.42, x: 0.16, y: 0.96, ay: 0.75, seed: 29 },
      { kind: "op.rock", p: {}, img: ART.pillar, fit: 0.50, x: 0.84, y: 0.96, ay: 0.78, flip: true, seed: 30 },
      { kind: "op.birds", p: { n: 3, w: 90, h: 30, kind: "egret", size: 5 }, fit: 0.08, x: 0.45, y: 0.30, cross: 4, seed: 31 },
    ],
  },
  // 4. Kagami's shimmering azure lake, Storr spire ridges, and stepped mossy shoreline cove
  lake: {
    fore: [{ kind: "op.birds", p: { n: 2, w: 90, h: 30, kind: "egret", size: 5 }, fit: 0.42, x: 0.5, y: 0.7, bob: 1, speed: 0.4, seed: 79 }],
    entry: "kagami",
    sky: AFTER,
    water: { y: 0.64, tones: AZURE_LAKE },
    mist: { y: 0.60, h: 0.08, before: 3, dens: 0.45 },
    pieces: [
      { kind: "op.cloud", p: {}, img: ART.cloudMain, fit: 0.46, x: 0.28, y: 0.56, sway: 5, speed: 0.03, seed: 37, haze: 0.08 },
      { kind: "op.cloud", p: {}, img: ART.cloudEast, fit: 0.34, x: 0.82, y: 0.58, sway: 4, speed: 0.035, seed: 39, haze: 0.1 },
      { kind: "op.farkarst", p: {}, img: ART.storr, fit: 0.42, x: 0.38, y: 0.66, haze: 0.24, seed: 40 },
      { kind: "op.islet", p: {}, img: ART.cove, fit: 0.34, x: 0.76, y: 0.72, ay: 0.84, seed: 42 },
      { kind: "op.birds", p: { n: 3, w: 90, h: 30, kind: "egret", size: 5 }, fit: 0.08, x: 0.4, y: 0.32, cross: 4, seed: 43 },
    ],
    wide: {
      water: { y: 0.65, tones: AZURE_LAKE },
      mist: { y: 0.61, h: 0.08, before: 3, dens: 0.45 },
      pieces: [
        { kind: "op.cloud", p: {}, img: ART.cloudMain, fit: 0.48, x: 0.22, y: 0.56, sway: 5, speed: 0.03, seed: 37, haze: 0.08 },
        { kind: "op.cloud", p: {}, img: ART.cloudEast, fit: 0.40, x: 0.78, y: 0.56, sway: 4, speed: 0.035, seed: 39, haze: 0.1 },
        { kind: "op.farkarst", p: {}, img: ART.storr, fit: 0.40, x: 0.34, y: 0.67, haze: 0.24, seed: 40 },
        { kind: "op.islet", p: {}, img: ART.cove, fit: 0.34, x: 0.76, y: 0.73, ay: 0.84, seed: 42 },
        { kind: "op.birds", p: { n: 3, w: 90, h: 30, kind: "egret", size: 5 }, fit: 0.08, x: 0.44, y: 0.32, cross: 4, seed: 43 },
      ],
    },
  },
  // 5. Stratified mossy cliff crags and leaning mountain pine over valley mist at dusk
  pine: {
    entry: "kagami",
    sky: DUSK,
    mist: { y: 0.76, h: 0.16, before: 3, dens: 0.68 },
    pieces: [
      { kind: "op.cloud", p: {}, img: ART.cloudEast, fit: 0.42, x: 0.72, y: 0.58, sway: 4, speed: 0.035, seed: 47, haze: 0.32 },
      { kind: "op.rock", p: {}, img: ART.pillar, fit: 0.52, x: 0.76, y: 0.98, ay: 0.75, haze: 0.18, seed: 51 },
      { kind: "op.rock", p: {}, img: ART.shoulder, fit: 0.44, x: 0.28, y: 1.0, ay: 0.75, seed: 52 },
      { kind: "op.pine", p: { h: 260, dir: 1 }, fit: 0.74, x: 0.16, y: 1.02, seed: 53 },
    ],
  },
  // 6. Foxiang Ge entrance pavilion & carved white marble balustrade in cool morning mist
  door: {
    entry: "palace",
    sky: MIST,
    mist: { y: 0.82, h: 0.16, before: 2, dens: 0.42 },
    pieces: [
      { kind: "op.cloud", p: {}, img: ART.cloudMain, fit: 0.44, x: 0.50, y: 0.50, sway: 4, speed: 0.025, seed: 61, haze: 0.42 },
      { kind: "op.rock", p: {}, img: ART.terrace, fit: 0.36, x: 0.28, y: 0.84, ay: 0.19, seed: 62 },
      { kind: "op.rock", p: {}, img: ART.terrace, fit: 0.36, x: 0.72, y: 0.84, ay: 0.19, flip: true, seed: 64 },
      { kind: "op.doors", p: {}, img: ART.wing, fit: 0.58, x: 0.50, y: 0.84, ay: 1.0, seed: 63 },
    ],
    wide: {
      mist: { y: 0.82, h: 0.18, before: 2, dens: 0.45 },
      pieces: [
        { kind: "op.cloud", p: {}, img: ART.cloudMain, fit: 0.42, x: 0.30, y: 0.50, sway: 4, speed: 0.025, seed: 61, haze: 0.42 },
        { kind: "op.cloud", p: {}, img: ART.cloudEast, fit: 0.38, x: 0.76, y: 0.52, sway: 4, speed: 0.025, seed: 62, haze: 0.42 },
        { kind: "op.rock", p: {}, img: ART.terrace, fit: 0.36, x: 0.50, y: 0.84, ay: 0.19, seed: 63 },
        { kind: "op.doors", p: {}, img: ART.wing, fit: 0.58, x: 0.50, y: 0.84, ay: 1.0, seed: 64 },
      ],
    },
  },
};

/** A ramp of `n` steps through the key colours. */
function ramp(keys: Rgb[], n: number): Rgb[] {
  const out: Rgb[] = [];
  for (let i = 0; i < n; i++) {
    const u = (i / (n - 1)) * (keys.length - 1);
    const a = keys[Math.floor(u)]!, b = keys[Math.min(keys.length - 1, Math.floor(u) + 1)]!, f = u - Math.floor(u);
    out.push([Math.round(a[0] + (b[0] - a[0]) * f), Math.round(a[1] + (b[1] - a[1]) * f), Math.round(a[2] + (b[2] - a[2]) * f)]);
  }
  return out;
}

/** The colour `u` (0..1, clamped) of the way down a smooth curve through the key colours (Catmull-Rom: no corner where
 *  one key meets the next, so no Mach line in the sky), as floats into `out`. */
function smoothAt(keys: Rgb[], u: number, out: number[]): void {
  const n = keys.length;
  if (n === 1) { out[0] = keys[0]![0]; out[1] = keys[0]![1]; out[2] = keys[0]![2]; return; }
  const v = Math.min(1, Math.max(0, u)) * (n - 1);
  const i = Math.min(n - 2, Math.floor(v)), t = v - i, t2 = t * t, t3 = t2 * t;
  const p0 = keys[Math.max(0, i - 1)]!, p1 = keys[i]!, p2 = keys[i + 1]!, p3 = keys[Math.min(n - 1, i + 2)]!;
  for (let c = 0; c < 3; c++) {
    out[c] = 0.5 * (2 * p1[c]! + (p2[c]! - p0[c]!) * t + (2 * p0[c]! - 5 * p1[c]! + 4 * p2[c]! - p3[c]!) * t2 + (3 * p1[c]! - p0[c]! - 3 * p2[c]! + p3[c]!) * t3);
  }
}

/** The sky's ordered dither: a 2 x 2 Bayer cell, spread this many 8-bit levels (faint: under one level either way). */
const SKY_DITHER = 1.5;
const BAYER2 = [0, 2, 3, 1];

/**
 * The window's backdrop as one column (pure; checks read it): RGBA for a strip 2 art px wide and H + 2M tall (M rows of
 * margin above and below, for a look that shifts the back), repeated across the window. One smooth gradient through the
 * sky's colours down to the lake (or the bottom), one through the lake's below it; a faint 2 x 2 ordered dither on top
 * breaks the leftover 8-bit steps, so no stripe shows and the sky keeps the art's pixel grain.
 */
export function backdropColumn(sky: Rgb[], water: Scene["water"], H: number, M: number): Uint8ClampedArray {
  const HH = H + M * 2;
  const out = new Uint8ClampedArray(2 * HH * 4);
  const lakeTop = water ? Math.round(water.y * H) : H;
  const c = [0, 0, 0];
  for (let y = 0; y < HH; y++) {
    const r = y - M;
    if (water && r >= lakeTop) smoothAt(water.tones, (r - lakeTop + 0.5) / Math.max(1, H - lakeTop), c);
    else smoothAt(sky, (r + 0.5) / Math.max(1, lakeTop), c);
    for (let x = 0; x < 2; x++) {
      const d = ((BAYER2[(y & 1) * 2 + x]! + 0.5) / 4 - 0.5) * SKY_DITHER;
      const i = (y * 2 + x) * 4;
      // (a clamped byte array rounds to the nearest level as it stores)
      out[i] = c[0]! + d; out[i + 1] = c[1]! + d; out[i + 2] = c[2]! + d; out[i + 3] = 255;
    }
  }
  return out;
}

const hash = (a: number, b: number, s = 0): number => {
  let h = Math.imul(a * 374761393 + b * 668265263 + s * 2246822519, 3266489917) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};

/** The mist's three tones' alpha, thinnest to the body (the body is opaque: rock bases sink into it, never into a void). */
const MIST_ALPHA = [0, 150, 210, 255] as const;
/** How far each tone is blended from the sky's last key toward the mist's white (scene-tinted: peach at dusk, blue at noon). */
const MIST_MIX = [0, 0.4, 0.55, 0.7] as const;
const MIST_WHITE: Rgb = [246, 250, 252];
/** The mist's drift, art px a second (whole px a step: the plan repaints only when the offset moves). */
const MIST_DRIFT = 5;
/** Rows a band with no lake runs on past the window's foot (room for a look's lift: never a gap under it). */
const MIST_FOOT = 16;

export interface MistOpts {
  /** The band's configured depth, rows (the shred zone and the tone bands are sized from it, not from a band run on to
   *  the frame). Defaults to all the rows. */
  depth?: number;
  /** 0..1: how tall the shred zone (billows and wisps) is (0.75 if not given); the body is opaque whatever it is. */
  dens?: number;
  /** Fray its foot too (a band over water keeps its height, the lake shows below); otherwise solid to the last row. */
  fray?: boolean;
}

/** The mist's tones as packed little-endian RGBA (index 0 clear), from the sky's last key. Pure. */
export function mistTones(sky: Rgb[]): number[] {
  const k = sky[sky.length - 1]!;
  return MIST_ALPHA.map((a, t) => {
    if (!t) return 0;
    const f = MIST_MIX[t]!;
    const [r, g, b] = [0, 1, 2].map((c) => Math.round(k[c]! + (MIST_WHITE[c]! - k[c]!) * f)) as Rgb;
    return ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
  });
}

/**
 * The mist band at the art's own pixel size (pure; checks read it): a tone 0..3 (0 clear) for every art px, W across and
 * `rows` down, periodic across W (it drifts and wraps with no seam). Top to bottom: billow puffs whose contour is worked
 * out per column and wanders a px or two (ragged at 1 px, never snapped to cells); above them, in the shred zone, short
 * 1-2 px wisps of the thinnest tone torn off the bank and floating 1-3 clear rows over it; below, the body as three flat
 * tone bands (1, 2, then 3 = opaque) whose edges wander along x, so no ruled line. No dither anywhere. With `fray` its
 * foot mirrors the top: the bands thin out to a ragged edge with a row or two of wisps under it.
 */
export function mistMask(W: number, rows: number, seed: number, opts: MistOpts = {}): Uint8Array {
  const out = new Uint8Array(Math.max(0, W * rows));
  if (W <= 0 || rows <= 0) return out;
  const depth = Math.max(1, Math.min(rows, Math.round(opts.depth ?? rows)));
  const dens = Math.min(1, Math.max(0, opts.dens ?? 0.75));
  const fray = !!opts.fray;
  // the shred zone (billows rise into it, wisps float in it): ~35% of the band at dens 0.75
  const zone = Math.max(2, Math.round(depth * (0.2 + 0.2 * dens)));
  const cap = Math.max(1, Math.round(zone * 0.6));
  const t1 = Math.max(1, Math.round(depth * 0.06)), t2 = Math.max(1, Math.round(depth * 0.1));
  const foot = fray ? Math.min(6, Math.floor(depth * 0.2)) : 0;
  const wrap = (x: number): number => ((x % W) + W) % W;
  // value noise periodic across W (a whole number of cells about `p` px each), 0..1
  const pnoise = (x: number, p: number, s: number): number => {
    const n = Math.max(1, Math.round(W / p)), q = W / n;
    const u = wrap(x) / q, i = Math.floor(u), f = u - i, e = (1 - Math.cos(f * Math.PI)) / 2;
    return hash(i % n, s, 41) * (1 - e) + hash((i + 1) % n, s, 41) * e;
  };
  const wob = (x: number, p: number, s: number, amp: number): number => Math.round((pnoise(x, p, s) - 0.5) * 2 * amp);
  // billows: round puffs ~40 px apart (jittered), radius 12-28, each its own height, swelling and sinking along the band
  const np = Math.max(1, Math.round(W / 40)), sp = W / np, swell = Math.max(1, Math.round(W / 232));
  const puffs: [number, number, number][] = [];
  for (let k = 0; k < np; k++) {
    const r = 12 + hash(k, seed, 53) * 16;
    const c = k * sp + (hash(k, seed, 59) - 0.5) * sp * 0.7;
    const h = r * (0.3 + 0.7 * hash(k, seed, 61)) * (0.55 + 0.45 * (0.5 + 0.5 * Math.sin((c / W) * Math.PI * 2 * swell)));
    puffs.push([c, r, Math.min(cap, h)]);
  }
  const top = new Int16Array(W), b1 = new Int16Array(W), b2 = new Int16Array(W), bot = new Int16Array(W);
  for (let x = 0; x < W; x++) {
    let lift = 0;
    for (const [c, r, h] of puffs) {
      let dx = x + 0.5 - c;
      dx -= Math.round(dx / W) * W;
      const d = dx / r;
      if (d > -1 && d < 1) lift = Math.max(lift, h * Math.sqrt(1 - d * d));
    }
    top[x] = Math.max(0, Math.min(rows - 1, zone - Math.round(lift) + wob(x, 7, seed + 3, 2)));
    const e1 = zone + t1 + wob(x, 52, seed + 11, 2.4) + wob(x, 13, seed + 12, 1);
    b1[x] = Math.max(top[x]! + 1, e1);
    b2[x] = Math.max(b1[x]! + 1, zone + t1 + t2 + wob(x, 52, seed + 23, 2.4) + wob(x, 13, seed + 24, 1));
    bot[x] = fray ? Math.min(rows - 1, rows - 1 - foot + wob(x, 9, seed + 31, 2)) : rows;
  }
  // the bank, a column at a time: flat bands, a 1-2 px rim of thinner tones along its billowed top (and up from a frayed
  // foot): tone 1 to B1, 2 to B2, 3 to F2, then 2 to F1 and 1 to the foot
  for (let x = 0; x < W; x++) {
    const tp = top[x]!, end = Math.min(rows - 1, bot[x]!) + 1;
    const f1 = fray ? end - 2 : end, f2 = fray ? end - 4 : end;
    const B1 = Math.min(f2, Math.max(b1[x]!, tp + 2)), B2 = Math.min(f2, Math.max(b2[x]!, tp + 5));
    let y = tp, i = tp * W + x;
    for (; y < B1; y++, i += W) out[i] = 1;
    for (; y < B2; y++, i += W) out[i] = 2;
    for (; y < f2; y++, i += W) out[i] = 3;
    for (; y < f1; y++, i += W) out[i] = 2;
    for (; y < end; y++, i += W) out[i] = 1;
  }
  // wisps: runs of the thinnest tone 6-30 px long, 1-2 px tall (a 2 px one's top row shorter: a streak, not a brick),
  // in a few lanes, kept only where 1-3 clear rows part them from the bank below (above) them
  const wisps = (lane: number, ly: number, under: boolean, s: number): void => {
    let x = Math.floor(hash(lane, seed, s) * 24);
    for (let n = 0; x < W; n++) {
      const hh = (q: number): number => hash(lane * 977 + n, seed + q, s);
      x += 10 + Math.floor(hh(1) * 36);
      const len = 6 + Math.floor(hh(2) * 25);
      const ht = !under && hh(3) < 0.4 ? 2 : 1;
      const clear = 1 + Math.floor(hh(4) * 3);
      const y = ly + (under ? 0 : Math.floor(hh(5) * 3) - 1);
      const a = 1 + Math.floor(hh(6) * 3), b = 1 + Math.floor(hh(7) * 3);
      for (let r = 0; r < ht; r++) {
        const yy = y + r;
        if (yy < 0 || yy >= rows) continue;
        const short = ht === 2 && r === 0;
        for (let xi = x + (short ? a : 0), xe = x + len - (short ? b : 0); xi < xe; xi++) {
          const X = wrap(xi);
          const ok = under ? y - clear > bot[X]! : y + ht - 1 + clear < top[X]!;
          if (ok && !out[yy * W + X]) out[yy * W + X] = 1;
        }
      }
      x += len;
    }
  };
  const lanes = Math.min(2 + (hash(seed, 1, 67) < 0.5 ? 1 : 0), Math.floor(zone / 7));
  for (let j = 0; j < lanes; j++) wisps(j, 1 + Math.round(((zone - 4) * (j + 0.3 + 0.4 * hash(j, seed, 71))) / lanes), false, 73);
  if (fray && foot >= 3) {
    wisps(7, rows - 1, true, 79);
    if (foot >= 6) wisps(8, rows - 3, true, 83);
  }
  return out;
}

/** The wade cycle (public/tesu/walker/wade-280/manifest.json): frames, their rate, where his feet are across a frame. */
const WADE = { dir: "/tesu/walker/wade-280/", n: 48, fps: 2.4, ax: 146 } as const;
const wadeUrl = (i: number): string => `${WADE.dir}${String(i).padStart(2, "0")}.webp`;

/**
 * The Walker's scale for a window W x H art px (pure): the nearest whole number to his height share (2x, 3x...), or below
 * 1x a whole divisor (1/2, 1/3...: each of his art px averaged from a square of the frame's), so every one of his pixels
 * is the same size; stepped down until he fits across the window.
 */
export function walkerScale(fit: number, W: number, H: number, w: number, h: number): number {
  const t = (fit * H) / Math.max(1, h);
  let s = t >= Math.SQRT1_2 ? Math.max(1, Math.round(t)) : 1 / Math.max(2, Math.round(1 / Math.max(t, 1e-3)));
  while (w * s > W && s > 1 / 8) s = s > 1 ? s - 1 : 1 / (Math.round(1 / s) + 1);
  return s;
}

/**
 * The window's edge: a hole torn in the white paper by hand (Dex 10-19: "patches of the world punched into a white
 * page"; not a stamped speckle frame). Pure (checks read it): RGBA bytes, white with alpha 255 or nothing.
 */
export function holeMask(W: number, H: number, seed: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(W * H * 4);
  const sh = tearShape(W, H, seed);
  const { fringe } = sh;
  const far = sh.inset + sh.amp * 2 + fringe + 4;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (sh.dist(x, y) > far) continue;
      const { d, edge, along } = sh.at(x, y);
      let white = d < edge;
      let alpha = 255;
      if (!white && d < edge + fringe + 3) {
        const out1 = d - edge;
        const clump = hash(Math.floor(along / 14), seed, 31);
        const hair = hash(along, seed, 23) < 0.06 + 0.3 * clump ? 1 + Math.floor(hash(along, seed, 29) * (fringe + 1)) : 0;
        white = out1 < hair || hash(x, y, seed + 13) < 0.05 * Math.max(0, 1 - out1 / (fringe + 1));
        if (!white && out1 < 3) { white = true; alpha = out1 < 1 ? 110 : out1 < 2 ? 56 : 24; }
      }
      if (!white) continue;
      const i = (y * W + x) * 4;
      out[i] = 255; out[i + 1] = 255; out[i + 2] = 255; out[i + 3] = alpha;
    }
  }
  return out;
}

function tearShape(W: number, H: number, seed: number) {
  const s = Math.min(W, H);
  const r = (i: number): number => hash(seed * 31 + i, seed * 17 + 3, 11);
  const inset = Math.max(2, Math.round(s * 0.03));
  const amp = Math.max(1.5, s * 0.034);
  const fringe = Math.max(2, Math.round(s * 0.014));
  const waves = [[2, 0.5], [3, 0.36], [5, 0.24], [8, 0.15], [13, 0.09], [21, 0.06]] as const;
  const ph = waves.map((_, i) => r(i) * Math.PI * 2);
  const norm = waves.reduce((m, [, a]) => m + a, 0);
  const rad = [0, 1, 2, 3].map((i) => s * (0.05 + 0.1 * r(10 + i)));
  const cx = W / 2, cy = H / 2;
  const per = 2 * (W + H);
  const dist = (x: number, y: number): number => {
    const dx = Math.min(x + 0.5, W - x - 0.5), dy = Math.min(y + 0.5, H - y - 0.5);
    const rq = rad[(x < cx ? 0 : 1) + (y < cy ? 0 : 2)]!;
    return dx < rq && dy < rq ? rq - Math.hypot(rq - dx, rq - dy) : Math.min(dx, dy);
  };
  const edgeAtAngle = (th: number): number => {
    let n = 0;
    for (let i = 0; i < waves.length; i++) n += waves[i]![1] * Math.sin(waves[i]![0] * th + ph[i]!);
    const along = Math.floor(((th + Math.PI) / (Math.PI * 2)) * per);
    return inset + amp * (1 + n / norm) + (hash(along >> 1, seed, 5) < 0.3 ? 1 : 0);
  };
  return {
    inset, amp, fringe, dist, edgeAtAngle,
    at(x: number, y: number): { d: number; edge: number; along: number } {
      const th = Math.atan2((y + 0.5 - cy) / H, (x + 0.5 - cx) / W);
      const along = Math.floor(((th + Math.PI) / (Math.PI * 2)) * per);
      return { d: dist(x, y), edge: edgeAtAngle(th), along };
    },
  };
}

/** The tear's signed distance at every pixel, in quarter art px. Pure. */
export function tearField(W: number, H: number, seed: number): Int16Array {
  const out = new Int16Array(W * H);
  const sh = tearShape(W, H, seed);
  const N = 4096, cx = W / 2, cy = H / 2;
  const edgeBy = new Float32Array(N);
  for (let k = 0; k < N; k++) edgeBy[k] = sh.edgeAtAngle(((k + 0.5) / N) * Math.PI * 2 - Math.PI);
  for (let y = 0; y < H; y++) {
    const fy = (y + 0.5 - cy) / H;
    for (let x = 0; x < W; x++) {
      const th = Math.atan2(fy, (x + 0.5 - cx) / W);
      const e = edgeBy[Math.min(N - 1, ((th + Math.PI) / (Math.PI * 2)) * N | 0)]!;
      out[y * W + x] = Math.max(-32000, Math.min(32000, Math.round((sh.dist(x, y) - e) * 4)));
    }
  }
  return out;
}

interface Art { img: HTMLCanvasElement; ax: number; ay: number }

/** The place as a window of W x H art px shows it: its wide framing in a window across the page. Pure. */
export function framed(base: Scene, W: number, H: number): Scene {
  if (!base.wide || W / Math.max(1, H) <= WIDE) return base;
  const { wide } = base;
  return { ...base, pieces: wide.pieces, mist: wide.mist, water: wide.water ?? base.water, walker: wide.walker };
}

/** Which side of the screen the world is open on behind a home band: "r" for a band whose paper docks left. */
export type OpenSide = "l" | "r";
/** The stretch of the screen (shares across) a band's landmarks are placed in, by its open side. */
export const OPEN: Readonly<Record<OpenSide, readonly [number, number]>> = { r: [0.54, 1], l: [0, 0.46] };
/** Atmosphere (clouds, birds) runs across the whole screen, under the paper too; everything else is a landmark. */
const atmosphere = (pc: ScenePiece): boolean => pc.kind === "op.cloud" || pc.kind === "op.birds";

/**
 * A place framed for a home band's whole screen (DESIGN-1019 2.3): on a landscape screen its wide framing (if it has
 * one) with every landmark and the Walker moved into the open side; on a portrait one (phones) as it is, centred. Pure.
 */
export function sideFramed(base: Scene, W: number, H: number, open: OpenSide): Scene {
  if (W <= H) return base;
  const w: Scene = base.wide
    ? { ...base, pieces: base.wide.pieces, mist: base.wide.mist ?? base.mist, water: base.wide.water ?? base.water, walker: base.wide.walker ?? base.walker }
    : base;
  const [a, b] = OPEN[open];
  const at = (x: number): number => a + x * (b - a);
  return {
    ...w,
    pieces: w.pieces.map((pc) => (atmosphere(pc) ? pc : { ...pc, x: at(pc.x) })),
    ...(w.walker ? { walker: { ...w.walker, x: at(w.walker.x) } } : {}),
  };
}

/** The scene's pieces in front of the paper, as a scene of their own (no sky, mist, lake or Walker). Null: none. */
export function foreOf(base: Scene): Scene | null {
  if (!base.fore?.length) return null;
  return { entry: base.entry, sky: base.sky, pieces: base.fore };
}

/** Two side framings of one place that put every piece in the same spot (nothing to paint again). */
const sameFraming = (a: Scene, b: Scene): boolean =>
  a.pieces.length === b.pieces.length &&
  a.pieces.every((pc, i) => pc.kind === b.pieces[i]!.kind && pc.x === b.pieces[i]!.x && pc.y === b.pieces[i]!.y && pc.fit === b.pieces[i]!.fit && pc.img === b.pieces[i]!.img) &&
  a.walker?.x === b.walker?.x;

export interface WinState {
  W: number;
  H: number;
  index: number;
  top: number;
  bottom: number;
  bandTop: number;
  bandBottom: number;
  vh: number;
  arrived: number;
}

export interface WindowMotion {
  fps: number;
  scrollLinked?: boolean;
  offset?(s: WinState, pc: ScenePiece, i: number, now: number): readonly [number, number];
  backOffset?(s: WinState, now: number): readonly [number, number];
  cover?(s: WinState, field: () => Int16Array, out: Uint8ClampedArray, now: number): boolean;
  coverKey?(s: WinState, now: number): number;
}

interface Win {
  el: HTMLElement;
  band: HTMLElement;
  index: number;
  cv: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  base: Scene;
  scene: Scene;
  W: number;
  H: number;
  k: number;
  paintedH: number;
  side: OpenSide | null;
  edgeless: boolean;
  fore: boolean;
  watch: HTMLElement;
  back: HTMLCanvasElement | null;
  edge: HTMLCanvasElement | null;
  mist: HTMLCanvasElement | null;
  field: Int16Array | null;
  over: { img: ImageData; cv: HTMLCanvasElement } | null;
  covering: boolean;
  plan: number[] | null;
  art: (Art | null)[];
  /** The Walker, one reusable canvas (his frame at his scale, solid); which frame is in it; the scale. */
  walker: HTMLCanvasElement | null;
  walkerFrame: number;
  walkerS: number;
  /** The wade cycle, once loaded and decoded on idle (null: frame 00 only, and always with reduced motion). */
  walkerFrames: HTMLImageElement[] | null;
  visible: boolean;
  seen: boolean;
  gen: number;
  dirty: boolean;
  st: WinState;
}

// Shared asset image cache (each tiny 7-28 KB WebP decoded once across the entire site!)
const imgCache = new Map<string, Promise<HTMLImageElement | null>>();
function loadImg(src: string): Promise<HTMLImageElement | null> {
  let p = imgCache.get(src);
  if (!p) {
    p = new Promise((res) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => res(img);
      img.onerror = () => res(null);
      img.src = src;
    });
    imgCache.set(src, p);
  }
  return p;
}

const loadWalker = (): Promise<HTMLImageElement | null> => loadImg(wadeUrl(0));

// The whole wade cycle (48 x ~13 KB), fetched and decoded once for every window, only when asked (on idle, after the
// hero's first paint) and never with reduced motion. Null: not loaded (yet), or a frame failed: he holds frame 00.
let wadeFrames: HTMLImageElement[] | null = null;
let wadeLoad: Promise<HTMLImageElement[] | null> | null = null;
const loadWade = (): Promise<HTMLImageElement[] | null> =>
  (wadeLoad ??= Promise.all(Array.from({ length: WADE.n }, (_, i) => loadImg(wadeUrl(i)))).then(async (imgs) => {
    if (imgs.some((im) => !im)) return null;
    const ok = imgs as HTMLImageElement[];
    await Promise.all(ok.map((im) => im.decode().catch(() => undefined)));
    return (wadeFrames = ok);
  }));

let scratch: CanvasRenderingContext2D | null = null;
/** A frame shrunk by a whole divisor n: each pixel the average of an n x n square, solid where most of it is (one pixel
 *  size, no half-clear fringe). Only small windows (phones, page windows) take this path. */
function boxDown(img: HTMLImageElement, n: number, w: number, h: number): ImageData {
  const sw = img.naturalWidth, sh = img.naturalHeight;
  scratch ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const out = new ImageData(w, h);
  if (!scratch) return out;
  const sc = scratch.canvas;
  if (sc.width !== sw || sc.height !== sh) { sc.width = sw; sc.height = sh; } else scratch.clearRect(0, 0, sw, sh);
  scratch.drawImage(img, 0, 0);
  const src = scratch.getImageData(0, 0, sw, sh).data, o = out.data;
  // the grid runs up from his feet (the frame's bottom), so the waterline row is a whole row
  const oy = sh - h * n;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let a = 0, r = 0, g = 0, b = 0;
      for (let j = 0; j < n; j++) {
        const sy = oy + y * n + j;
        if (sy < 0 || sy >= sh) continue;
        for (let k = 0; k < n; k++) {
          const sx = x * n + k;
          if (sx >= sw) continue;
          const i = (sy * sw + sx) * 4, al = src[i + 3]!;
          a += al; r += src[i]! * al; g += src[i + 1]! * al; b += src[i + 2]! * al;
        }
      }
      if (a * 2 < n * n * 255) continue;
      const i = (y * w + x) * 4;
      o[i] = Math.round(r / a); o[i + 1] = Math.round(g / a); o[i + 2] = Math.round(b / a); o[i + 3] = 255;
    }
  }
  return out;
}

/** Put frame `img` into the Walker's one canvas at scale s (whole numbers: nearest neighbour; divisors: boxDown), solid. */
function bakeWalker(c: HTMLCanvasElement, img: HTMLImageElement, s: number): void {
  const g = c.getContext("2d", { willReadFrequently: s < 1 });
  if (!g) return;
  const { width: w, height: h } = c;
  g.globalCompositeOperation = "source-over";
  g.clearRect(0, 0, w, h);
  g.imageSmoothingEnabled = false;
  if (s >= 1) g.drawImage(img, 0, 0, w, h);
  else g.putImageData(boxDown(img, Math.round(1 / s), w, h), 0, 0);
  // (no fade on his legs: r008, an airbrushed gradient on a pixel sprite; the mist's opaque body hides his shins)
}

/** Render a pre-baked WebP pixel-art asset cleanly at integer pixel dimensions with optional flip and sky haze. */
function rasterImgArt(img: HTMLImageElement, targetH: number, ayShare: number, flip: boolean, haze: number, skyRgb: Rgb): Art {
  const h = Math.max(8, targetH);
  const w = Math.max(8, Math.round((img.naturalWidth * h) / Math.max(1, img.naturalHeight)));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  if (flip) {
    g.translate(w, 0);
    g.scale(-1, 1);
  }
  g.drawImage(img, 0, 0, w, h);
  if (haze > 0.01) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = `rgba(${skyRgb[0]},${skyRgb[1]},${skyRgb[2]},${(haze * 0.72).toFixed(3)})`;
    g.fillRect(0, 0, w, h);
  }
  return { img: c, ax: Math.round(w / 2), ay: Math.round(h * ayShare) };
}

/** The windows as they were before the looks: a frame every 160 ms of life, nothing else. */
const STILL: WindowMotion = { fps: 6.25 };
const ARRIVE = 0.3;

export function initWindows(reduced: MediaQueryList, motion: WindowMotion = LOOK[document.documentElement.dataset.motion as Look] ?? STILL): void {
  const els = [...document.querySelectorAll<HTMLElement>("[data-window]")];
  if (!els.length) return;
  const animated = !reduced.matches;
  // Home page scenes are fixed to the screen: calm gentle life, never fighting scroll
  if (els.some((el) => el.dataset.watch === "band")) motion = { fps: matchMedia("(max-width: 699px)").matches ? 4 : 6 };
  const wins: Win[] = [];
  let nextId = 1000;
  const pending = new Map<number, [Win, number, number]>();
  const listening = new Set<PainterEntry>();
  const listen = (e: PainterEntry): Worker => {
    const w = painterWorker(e);
    if (listening.has(e)) return w;
    listening.add(e);
    w.addEventListener("message", (ev: MessageEvent<CloudDone>) => {
      const job = pending.get(ev.data.id);
      if (!job) return;
      pending.delete(ev.data.id);
      const [win, i, gen] = job;
      if (gen !== win.gen) return;
      const d = ev.data;
      const img = document.createElement("canvas");
      img.width = d.w;
      img.height = d.h;
      img.getContext("2d")!.putImageData(new ImageData(d.rgba as Uint8ClampedArray<ArrayBuffer>, d.w, d.h), 0, 0);
      win.art[i] = { img, ax: d.ax, ay: d.ay };
      win.dirty = true;
      kick();
    });
    return w;
  };

  // Pre-warm our tiny (~130 KB total) modular pixel-art WebPs on idle so scrolling hits warm cache with 0 lag
  const warmAssets = (): void => {
    for (const src of Object.values(ART)) void loadImg(src);
    void loadWalker();
  };
  if (typeof requestIdleCallback === "function") requestIdleCallback(warmAssets, { timeout: 1500 });
  else setTimeout(warmAssets, 400);

  // The wade cycle: asked for once, after a Walker's first paint, on idle and never mid-scroll (a scroll in progress
  // puts it off), so it costs the first scroll nothing; with reduced motion it is never fetched.
  let wadeAsked = false;
  const idle = (fn: () => void, timeout: number): void => {
    if (typeof requestIdleCallback === "function") requestIdleCallback(fn, { timeout });
    else setTimeout(fn, Math.min(timeout, 1200));
  };
  const askWade = (): void => {
    if (wadeAsked || !animated) return;
    wadeAsked = true;
    // quiet: no scroll for QUIET ms (our own watch: the choreography's [data-moving] starts later than the windows do)
    const QUIET = 900;
    let lastScroll = performance.now();
    const onScroll = (): void => { lastScroll = performance.now(); };
    window.addEventListener("scroll", onScroll, { passive: true });
    const go = (): void => {
      const wait = lastScroll + QUIET - performance.now();
      if (wait > 0 || document.documentElement.hasAttribute("data-moving")) { setTimeout(() => idle(go, 2500), Math.max(300, wait)); return; }
      window.removeEventListener("scroll", onScroll);
      void loadWade().then((frames) => {
        if (!frames) return;
        for (const win of wins) if (win.base.walker) win.walkerFrames = frames;
      });
    };
    setTimeout(() => idle(go, 2500), QUIET);
  };

  const measure = (win: Win): { W: number; H: number; k: number; dpr: number } | null => {
    const dpr = window.devicePixelRatio || 1;
    const r = win.el.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    const k = Math.max(1, Math.round(2 * dpr));
    return { W: Math.ceil((r.width * dpr) / k), H: Math.ceil((r.height * dpr) / k), k, dpr };
  };
  const apply = (win: Win, m: { W: number; H: number; k: number; dpr: number }): void => {
    const scene = win.fore ? win.scene : win.side ? sideFramed(win.base, m.W, m.H, win.side) : framed(win.base, m.W, m.H);
    if (scene !== win.scene && !(win.side && sameFraming(scene, win.scene))) {
      win.scene = scene;
      win.paintedH = 0;
      win.back = win.mist = null;
      win.walker = null;
      win.walkerFrame = -1;
    }
    if (m.W !== win.W || m.H !== win.H || m.k !== win.k) {
      win.W = win.st.W = m.W;
      win.H = win.st.H = m.H;
      win.k = m.k;
      win.cv.width = m.W;
      win.cv.height = m.H;
      win.cv.style.width = `${(m.W * m.k) / m.dpr}px`;
      win.cv.style.height = `${(m.H * m.k) / m.dpr}px`;
      win.back = win.edge = win.mist = null;
      win.field = null;
      win.over = null;
      win.dirty = true;
    }
    if (win.seen && (!win.paintedH || Math.abs(win.H - win.paintedH) / win.paintedH > 0.08)) paint(win);
  };
  const paint = (win: Win): void => {
    win.paintedH = win.H;
    const gen = ++win.gen;
    win.art = win.scene.pieces.map(() => null);
    const hazeRgb = ramp(win.scene.sky, 5)[3]!;
    let worker: Worker | null = null;
    win.scene.pieces.forEach((pc, i) => {
      const fitH = Math.max(8, Math.round(pc.fit * win.H));
      if (pc.img) {
        void loadImg(pc.img).then((img) => {
          if (!img || gen !== win.gen) return;
          win.art[i] = rasterImgArt(img, fitH, pc.ay ?? 1, !!pc.flip, pc.haze ?? 0, hazeRgb);
          win.dirty = true;
          kick();
        });
        return;
      }
      worker ??= listen(win.scene.entry);
      const id = nextId++;
      pending.set(id, [win, i, gen]);
      const job: CloudJob = { id, kind: pc.kind, p: pc.p, seed: pc.seed ?? 7 + i, fitH };
      worker.postMessage(job);
    });
    if (win.scene.walker) {
      const wk = win.scene.walker;
      const { W, H } = win;
      void loadWalker().then((img) => {
        if (!img || H !== win.paintedH || gen !== win.gen) return;
        // one pixel size: a whole-number scale (or divisor), his feet placed from the manifest's anchor
        const s = walkerScale(wk.fit, W, H, img.naturalWidth, img.naturalHeight);
        const c = document.createElement("canvas");
        c.width = s >= 1 ? img.naturalWidth * s : Math.ceil(img.naturalWidth * s);
        c.height = s >= 1 ? img.naturalHeight * s : Math.ceil(img.naturalHeight * s);
        bakeWalker(c, img, s);
        win.walker = c;
        win.walkerS = s;
        win.walkerFrame = 0;
        win.dirty = true;
        kick();
        if (wadeFrames) win.walkerFrames = wadeFrames;
        else askWade();
      });
    }
  };
  const layoutAll = (): void => {
    const ms = wins.map(measure);
    wins.forEach((win, i) => { const m = ms[i]; if (m) apply(win, m); });
  };

  // --- Smooth sky & lake backdrop: one 2 x HH column (backdropColumn, ~1k px) repeated across the window as a pattern,
  // painted once per window and cached (no stripes, no 400k-px CPU loop)
  const BACK_M = 12;
  const backdrop = (win: Win): HTMLCanvasElement => {
    if (win.back) return win.back;
    const { W, H, scene } = win;
    const HH = H + BACK_M * 2;
    const strip = document.createElement("canvas");
    strip.width = 2;
    strip.height = HH;
    strip.getContext("2d")!.putImageData(new ImageData(backdropColumn(scene.sky, scene.water, H, BACK_M) as Uint8ClampedArray<ArrayBuffer>, 2, HH), 0, 0);
    const c = document.createElement("canvas");
    c.width = W;
    c.height = HH;
    const g = c.getContext("2d")!;
    g.imageSmoothingEnabled = false;
    const pat = g.createPattern(strip, "repeat-x");
    if (pat) { g.fillStyle = pat; g.fillRect(0, 0, W, HH); }
    else for (let x = 0; x < W; x += 2) g.drawImage(strip, x, 0);
    win.back = c;
    return c;
  };
  const edge = (win: Win): HTMLCanvasElement => {
    if (win.edge) return win.edge;
    const { W, H } = win;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    c.getContext("2d")!.putImageData(new ImageData(holeMask(W, H, win.index + 1) as Uint8ClampedArray<ArrayBuffer>, W, H), 0, 0);
    win.edge = c;
    return c;
  };
  const mistBand = (win: Win): HTMLCanvasElement | null => {
    const m = win.scene.mist;
    if (!m) return null;
    if (win.mist) return win.mist;
    const { W, H, scene } = win;
    const y0 = Math.round(m.y * H);
    const depth = Math.max(1, Math.round((m.y + m.h) * H) - y0);
    // Pixel mist at the art's own pixel size (mistMask): flat scene-tinted tones, an opaque body, wisps torn off its top.
    // A band over a lake keeps its height and frays at its foot (the water shows below); any other runs on to the frame's
    // foot, so every rock base drawn before it sinks into solid mist. Built once per window (one pass, straight into a
    // Uint32Array) and cached; one period W wide, so it drifts and wraps with no seam.
    const fray = !!scene.water;
    const rows = fray ? depth : Math.max(depth, H - y0 + MIST_FOOT);
    const mask = mistMask(W, rows, y0, { depth, dens: m.dens, fray });
    const tone = mistTones(scene.sky);
    const img = new ImageData(W, rows);
    const px = new Uint32Array(img.data.buffer);
    for (let i = 0; i < mask.length; i++) {
      const t = mask[i]!;
      if (t) px[i] = tone[t]!;
    }
    const c = document.createElement("canvas");
    c.width = W;
    c.height = rows;
    c.getContext("2d")!.putImageData(img, 0, 0);
    win.mist = c;
    return c;
  };

  const draw = (win: Win, t: number, now: number): void => {
    const { ctx, W, H, scene, st } = win;
    if (!W || !H) return;
    const tt = animated ? t : 0;
    const bo = animated && motion.backOffset ? motion.backOffset(st, now) : null;
    const plan: number[] = [bo ? bo[0] : 0, bo ? bo[1] : 0, scene.water ? Math.floor(tt * 2) : 0];
    const at: ([number, number] | null)[] = [];
    let mist: [number, number] | null = null;
    let walker: [number, number, number] | null = null;
    scene.pieces.forEach((pc, i) => {
      const off = animated && motion.offset ? motion.offset(st, pc, i, now) : null;
      if (scene.mist && i === scene.mist.before) {
        // a whole-px drift, wrapped on the band's period (W): it moves 6 art px in 1.2 s, then repaints only on a step
        mist = [-(Math.floor(tt * MIST_DRIFT) % W), Math.round(scene.mist.y * H) + (off ? off[1] : 0)];
        plan.push(mist[0], mist[1]);
      }
      if (scene.walker && i === scene.walker.before && win.walker) {
        const wk = scene.walker;
        const wo = animated && motion.offset ? motion.offset(st, { kind: "walker", p: {}, fit: wk.fit, x: wk.x, y: wk.y, haze: wk.haze }, -1, now) : null;
        // his wade frame (2.4 fps): in the plan, so the window repaints only when it changes (~every 417 ms)
        const fi = animated && win.walkerFrames ? Math.floor(tt * WADE.fps) % WADE.n : 0;
        // placed by his feet (the manifest's anchor), not his frame's middle, so the frames never drift sideways
        walker = [
          Math.round(wk.x * W - Math.round(WADE.ax * win.walkerS) + (animated ? Math.sin(tt * 0.02) * 3 : 0)) + (wo ? wo[0] : 0),
          Math.round(wk.y * H - win.walker.height) + (wo ? wo[1] : 0),
          fi,
        ];
        plan.push(walker[0], walker[1], fi);
      }
      const art = win.art[i];
      if (!art) { at.push(null); plan.push(-1e9); return; }
      let x = pc.x * W + (pc.sway ? Math.sin(tt * (pc.speed ?? 0.05) * 6.28 + i) * pc.sway : 0);
      const y = pc.y * H + (pc.bob ? Math.round(Math.sin(tt * (pc.speed ?? 0.5) * 6.28 + i * 1.7) * pc.bob) : 0);
      if (pc.cross) {
        const span = W + art.img.width;
        x = ((((pc.x * W + tt * pc.cross) % span) + span) % span) - art.img.width / 2;
      }
      const p: [number, number] = [Math.round(x) - art.ax + (off ? off[0] : 0), Math.round(y) - art.ay + (off ? off[1] : 0)];
      at.push(p);
      plan.push(p[0], p[1]);
    });
    const covering = animated && !!motion.cover && win.covering;
    if (covering) plan.push(motion.coverKey ? motion.coverKey(st, now) : now);
    if (!win.dirty && win.plan && win.plan.length === plan.length && win.plan.every((v, i) => v === plan[i])) return;
    win.dirty = false;
    win.plan = plan;

    ctx.imageSmoothingEnabled = false;
    if (win.fore) ctx.clearRect(0, 0, W, H);
    else ctx.drawImage(backdrop(win), bo ? bo[0] : 0, -BACK_M + (bo ? bo[1] : 0));
    scene.pieces.forEach((pc, i) => {
      // Draw Walker BEFORE mist band so mist rolls naturally across his wading legs & feet
      if (walker && scene.walker && i === scene.walker.before && win.walker) {
        const fr = walker[2] !== win.walkerFrame ? win.walkerFrames?.[walker[2]] : undefined;
        if (fr) { bakeWalker(win.walker, fr, win.walkerS); win.walkerFrame = walker[2]; }
        ctx.drawImage(win.walker, walker[0], walker[1]);
      }
      if (mist && scene.mist && i === scene.mist.before) {
        const band = mistBand(win);
        if (band) {
          ctx.drawImage(band, mist[0], mist[1]);
          if (mist[0] < 0) ctx.drawImage(band, mist[0] + band.width, mist[1]);
        }
      }
      const art = win.art[i], p = at[i];
      if (!art || !p) return;
      if (pc.haze && !pc.img) {
        ctx.save();
        ctx.globalAlpha = 1 - pc.haze * 0.5;
      }
      ctx.drawImage(art.img, p[0], p[1]);
      if (pc.haze && !pc.img) ctx.restore();
    });
    if (scene.water) ripples(win, tt, bo ? bo[1] : 0);
    if (!win.edgeless) ctx.drawImage(edge(win), 0, 0);
    if (covering) {
      if (!win.over) {
        const c = document.createElement("canvas");
        c.width = W;
        c.height = H;
        win.over = { img: new ImageData(W, H), cv: c };
      }
      const o = win.over;
      o.img.data.fill(0);
      win.covering = motion.cover!(st, () => (win.field ??= tearField(W, H, win.index + 1)), o.img.data, now);
      o.cv.getContext("2d")!.putImageData(o.img, 0, 0);
      ctx.drawImage(o.cv, 0, 0);
      if (!win.covering) { win.field = null; win.over = null; win.plan = null; }
    }
  };

  // Broad painterly sunlit shimmer ribbons (fast: ~24 rects instead of hundreds per frame)
  const ripples = (win: Win, t: number, dy: number): void => {
    const { ctx, W, H, scene } = win;
    // (under the mist's opaque body, not on it: the ripples start where the band ends)
    const m = scene.mist;
    const top = Math.max(Math.round(scene.water!.y * H), m ? Math.round((m.y + m.h) * H) : 0) + dy;
    const span = Math.max(1, H - top);
    const frame = Math.floor(t * 2);
    for (let k = 0; k < 22; k++) {
      const f = (k + 0.5) / 22;
      const y = top + Math.round(f * f * span);
      const len = Math.round(W * (0.04 + 0.08 * hash(k * 11, frame % 16)));
      const x = Math.round(hash(k * 7 + (frame >> 1), y - dy) * (W - len));
      ctx.fillStyle = k % 3 === 0 ? "rgba(244,251,255,0.62)" : "rgba(182,228,244,0.36)";
      ctx.fillRect(x, y, len, 1);
    }
  };

  els.forEach((el, index) => {
    const place = SCENES[el.dataset.window as SceneId] ?? SCENES.sky;
    const fore = el.hasAttribute("data-fore");
    const scene = fore ? foreOf(place) : place;
    if (!scene) return;
    const side = el.dataset.side === "l" || el.dataset.side === "r" ? (el.dataset.side as OpenSide) : null;
    const watch = el.dataset.watch === "band" ? (el.closest<HTMLElement>(".band") ?? el) : el;
    const cv = document.createElement("canvas");
    el.prepend(cv);
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const band = el.parentElement ?? el;
    const st: WinState = { W: 0, H: 0, index, top: 0, bottom: 0, bandTop: 0, bandBottom: 0, vh: innerHeight, arrived: -1 };
    wins.push({
      el, band, index, cv, ctx, base: scene, scene, W: 0, H: 0, k: 0, paintedH: 0, side, edgeless: fore || el.dataset.edge === "none", fore, watch,
      back: null, edge: null, mist: null,
      field: null, over: null, covering: !!motion.cover && animated && !fore, plan: null, art: [],
      walker: null, walkerFrame: -1, walkerS: 1, walkerFrames: null, visible: false, seen: false,
      gen: 0, dirty: true, st,
    });
  });

  const t0 = performance.now();
  let timer = 0;
  let raf = 0;
  let scrollUntil = 0;
  const needsBoxes = !!(motion.offset || motion.backOffset || motion.cover);
  const readBoxes = (live: Win[]): void => {
    const vh = window.innerHeight;
    for (const win of live) {
      const r = win.el.getBoundingClientRect(), b = win.band.getBoundingClientRect();
      const s = win.st;
      s.top = r.top; s.bottom = r.bottom; s.bandTop = b.top; s.bandBottom = b.bottom; s.vh = vh;
      if (s.arrived < 0 && r.height > 0 && (Math.min(r.bottom, vh) - Math.max(r.top, 0)) / r.height >= ARRIVE) s.arrived = performance.now();
    }
  };
  const drawLive = (onlyDirty = false): Win[] => {
    const live = wins.filter((w) => w.visible);
    if (!live.length) return live;
    const now = performance.now();
    const t = (now - t0) / 1000;
    if (needsBoxes) readBoxes(live);
    for (const win of live) {
      if (!animated && !win.dirty) continue;
      if (onlyDirty && win.plan !== null && !win.dirty) continue;
      draw(win, t, now);
    }
    return live;
  };
  const busy = (live: Win[]): boolean => animated && (performance.now() < scrollUntil || live.some((w) => w.covering && w.seen));
  const frame = (): void => {
    raf = 0;
    const moving = !motion.scrollLinked && !motion.cover && document.documentElement.hasAttribute("data-moving");
    const live = drawLive(moving);
    if (!live.length) return;
    if (busy(live)) raf = requestAnimationFrame(frame);
    else life();
  };
  const life = (): void => {
    if (timer || raf) return;
    if (!animated) return;
    timer = window.setTimeout(() => {
      timer = 0;
      const onlyDirty = !motion.scrollLinked && !motion.cover && document.documentElement.hasAttribute("data-moving");
      const live = drawLive(onlyDirty);
      if (!live.length) return;
      if (busy(live)) raf = requestAnimationFrame(frame);
      else life();
    }, 1000 / motion.fps);
  };
  const kick = (): void => {
    if (raf) return;
    clearTimeout(timer);
    timer = 0;
    raf = requestAnimationFrame(frame);
  };
  if (animated && (motion.scrollLinked || motion.cover)) {
    window.addEventListener("scroll", () => {
      if (!motion.scrollLinked && !wins.some((w) => w.visible && w.covering)) return;
      scrollUntil = performance.now() + 120;
      if (!raf) kick();
    }, { passive: true });
  }

  // Paint a band once it comes within 60% of the viewport so images are ready before arriving,
  // avoiding synchronous CPU churn mid-scroll.
  const near = typeof IntersectionObserver === "function"
    ? new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        for (const win of wins) {
          if (win.watch !== e.target || win.seen) continue;
          win.seen = true;
          const m = measure(win);
          if (m) apply(win, m);
        }
      }
    }, { rootMargin: "60% 0px" })
    : null;
  const onScreen = typeof IntersectionObserver === "function"
    ? new IntersectionObserver((entries) => {
      for (const e of entries) {
        for (const win of wins) {
          if (win.watch !== e.target) continue;
          win.visible = e.isIntersecting;
          if (win.visible) { win.dirty = true; kick(); }
        }
      }
    })
    : null;
  for (const win of wins) {
    if (near && onScreen) { near.observe(win.watch); onScreen.observe(win.watch); }
    else { win.seen = win.visible = true; win.covering = false; }
  }
  if (!near) { layoutAll(); kick(); }

  let resizeT = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeT);
    resizeT = window.setTimeout(() => { layoutAll(); kick(); }, 150);
  });
}
