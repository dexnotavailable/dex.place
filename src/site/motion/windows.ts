// Windows into the world (Dex 10-18 / 10-19): each section's window looks into Tesu's upgraded
// modular pixel-art world — the Walker wading through mist and sunlit anime clouds, the Foxiang Ge
// jade-and-crimson palace citadel, the mountain gorge stone-arch viaduct and Storr crags, Kagami's
// azure mirror lake and mossy cove, the cliff pine at dusk, and the palace entrance pavilion in
// morning mist.
//
// Performance: landmarks use pre-baked, Tesu-palette-locked lossless WebP pixel-art assets
// (7-28 KB each, cached once across all bands, zero mid-scroll Web Worker raster storms), sky
// backdrops paint once per window as one smooth gradient for the sky and one for the lake, faintly
// dithered (a 2 x H strip repeated across: no 400k-px CPU ImageData loops). The art warms from the first second
// and a band is painted as it comes within a screen and a half, moving or not (Dex 12-09: no pop-in after a
// scroll stops); only bands far from the screen wait for a still page.

import { LOOK } from "./looks.ts";
import type { Look } from "./look-mode.ts";
import { painterWorker, type PainterEntry } from "./painters.ts";
import type { CloudDone, CloudJob } from "./paint-core.ts";
import { isScrolling, whenScrollIdle } from "./quiet.ts";

export type SceneId = "sky" | "palace" | "isles" | "lake" | "pine" | "door";

type Rgb = [number, number, number];

export interface DepthShadowSpec { dx?: number; dy?: number; alpha?: number }

export interface ScenePiece {
  kind: string;
  p: Record<string, unknown>;
  /** The piece's height as a share of the window's (its density is chosen to fit). */
  fit: number;
  /** Where its anchor sits, shares of the window (x across, y down). */
  x: number;
  y: number;
  /** Optional art-pixel offset from `(x, y)` (scaled cleanly with the piece's runtime scale so multi-piece masonry & flanking cliffs lock flush across every viewport). */
  dx?: number;
  dy?: number;
  /** Optional pre-baked pixel-art WebP asset URL (bypasses slow procedural worker rasterization). */
  img?: string;
  /** Unified native pixel scale on the art canvas (e.g. 1, 0.5, 0.25) so adjacent pieces share one pixel grid. */
  scale?: number;
  /** Mirror-reflect this piece softly into the scene's lake water (when `water` is present). */
  reflect?: boolean;
  /** Clip the bottom of this piece flush at the lake waterline (waterY + 2) so banks & crags seat cleanly on water. */
  clipWater?: boolean;
  /** Optional window-height share below which this piece is clipped (e.g. seating marble palace podiums inside mistbanks with zero V-teeth). */
  clipY?: number;
  /** Horizontal flip for modular symmetry. */
  flip?: boolean;
  /** Horizontal anchor share inside the image (0 = left, 0.5 = center, 1 = right; defaults to 0.5). */
  ax?: number;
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
  /** Bake a crisp 1x atmospheric silhouette shadow behind this foreground piece to separate overlapping depth planes. */
  depthShadow?: boolean | DepthShadowSpec;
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
   *  foot; over a lake it keeps its depth and frays at its foot. `dens` (0..1, 0.75 if not given) sizes its shred zone;
   *  optional `alpha` (0..1) and `tint` soften shoreline mist over dark gorge crags without flattening its pixel wisps. */
  mist?: { y: number; h: number; before: number; dens?: number; alpha?: number; tint?: Rgb };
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
const NOON: Rgb[] = [[58, 138, 214], [90, 168, 232], [134, 196, 242], [182, 222, 248], [220, 242, 252]];
const HIGH: Rgb[] = [[20, 84, 184], [46, 132, 216], [96, 174, 234], [164, 214, 246], [218, 242, 252]];
const DAWN: Rgb[] = [[40, 112, 198], [92, 160, 224], [166, 208, 240], [232, 236, 236], [250, 240, 222]];
const DUSK: Rgb[] = [[52, 62, 120], [118, 96, 156], [212, 132, 148], [246, 176, 132], [254, 214, 160]];
const AFTER: Rgb[] = [[30, 102, 188], [76, 152, 220], [142, 196, 236], [206, 232, 246], [242, 240, 228]];
const MIST: Rgb[] = [[124, 166, 198], [162, 196, 220], [198, 220, 236], [224, 236, 244], [240, 246, 250]];
const AZURE_LAKE: Rgb[] = [[206, 238, 248], [144, 208, 232], [86, 168, 208], [52, 128, 176], [30, 92, 144]];
const GORGE_LAKE: Rgb[] = [[160, 218, 236], [122, 192, 220], [84, 162, 200], [52, 128, 174], [28, 92, 146]];
const MIST_LAKE: Rgb[] = [[218, 240, 248], [172, 218, 236], [122, 186, 216], [78, 148, 188], [46, 110, 156]];

const ART = {
  cloudMain: "/art/site/sky-cumulus-hero-fine/00.webp",
  cloudEast: "/art/site/sky-cumulus-east-fine/00.webp",
  cloudWest: "/art/site/sky-cumulus-west-fine/00.webp",
  cirrusEast: "/art/parts/sky-cirrus-east/00.webp",
  cirrusWest: "/art/parts/sky-cirrus-west/00.webp",
  storrWest: "/art/parts/rock-storr-west/00.webp",
  storrEast: "/art/parts/rock-storr-east/00.webp",
  keep: "/tesu/art/palace-keep/00.webp",
  wing: "/tesu/art/palace-wing/00.webp",
  wingWest: "/tesu/art/palace-wing-west/00.webp",
  terraceW: "/tesu/art/palace-terrace-w/00.webp",
  terraceM: "/tesu/art/palace-terrace-m/00.webp",
  terraceE: "/tesu/art/palace-terrace-e/00.webp",
  doorPavilion: "/art/site/palace-door-pavilion-fine/00.webp",
  arch: "/art/site/rock-gorge-bridge/00.webp",
  pillar: "/art/site/rock-gorge-pillar/00.webp",
  shoulder: "/art/site/rock-gorge-shoulder/00.webp",
  pineLedge: "/art/parts/rock-pine-ledge/00.webp",
  bellTop: "/tesu/art/skyisle-bell-top/00.webp",
  bellRoot: "/tesu/art/skyisle-root-bell/00.webp",
  drumTop: "/tesu/art/skyisle-drum-top/00.webp",
  drumRoot: "/tesu/art/skyisle-root-drum/00.webp",
  buttressC: "/art/parts/rock-buttress-c/00.webp",
  buttressD: "/art/parts/rock-buttress-d/00.webp",
  walkerMist: "/art/site/mist-cloudbank-fine/00.webp",
  duskPine: "/art/site/dusk-pine-crag/00.webp",
  lotus: "/art/site/water-lotus-flat/00.webp",
  karstFar: "/art/parts/bg-karst-far-range/00.webp",
  karstPeak: "/art/parts/bg-karst-massif-peak/00.webp",
  karstSpires: "/art/parts/bg-karst-spires-a/00.webp",
} as const;

/** The places (unified native pixel scale per scene: zero mixels, zero knife-edge cutoffs, distinct compositions). */
export const SCENES: Readonly<Record<SceneId, Scene>> = {
  // 1. The Giant Walker wading knee-deep through layered Shinkai billowing clouds beneath cirrus & Bell Sky Palace
  sky: {
    fore: [{ kind: "op.cloud", p: {}, img: ART.cloudEast, scale: 1, fit: 0.44, x: 0.56, y: 1.06, sway: 10, speed: 0.05, seed: 71 }],
    entry: "sky",
    sky: HIGH,
    water: { y: 0.77, tones: MIST_LAKE },
    mist: { y: 0.74, h: 0.14, before: 5, dens: 0.50 },
    walker: { fit: 0.46, x: 0.42, y: 0.85, haze: 0.22, before: 5 },
    pieces: [
      { kind: "op.cloud", p: {}, img: ART.cirrusEast, scale: 0.5, fit: 0.22, x: 0.64, y: 0.35, sway: 16, speed: 0.04, seed: 1, haze: 0.26 },
      { kind: "op.cloud", p: {}, img: ART.cloudMain, scale: 1, fit: 0.58, x: 0.24, y: 0.79, sway: 14, speed: 0.07, seed: 5, haze: 0.08, reflect: true },
      { kind: "op.cloud", p: {}, img: ART.cloudEast, scale: 1, fit: 0.44, x: 0.84, y: 0.79, sway: 16, speed: 0.06, seed: 7, haze: 0.18, reflect: true },
      // Bell Sky Palace cleanly framed in upper-right open sky (clears #projects strip border & Walker nose on 390..2560)
      { kind: "op.isle", p: {}, img: ART.bellRoot, scale: 1, fit: 0.20, x: 0.82, y: 0.36, ay: 0.06, z: 0.25, bob: 2, speed: 0.22, haze: 0.20, seed: 2 },
      { kind: "op.islet", p: {}, img: ART.bellTop, scale: 1, fit: 0.11, x: 0.82, y: 0.36, ay: 0.78, z: 0.25, bob: 2, speed: 0.22, haze: 0.20, seed: 2 },
      // Triple staggered NB3 pixel-snapped billowing mist cloudbanks locked 1:1 by win.walkerS dx across 390/1080/1440/4K
      // (solid twin cumulus domes cover front & hind legs across all 48 wade-280 frames + sway with zero cirrus holes or hoof chops)
      { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.24, x: 0.42, dx: 128, y: 0.808, ay: 0.85, sway: 6, speed: 0.045, seed: 12, haze: 0.05 },
      { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.24, x: 0.42, dx: 42, y: 0.808, ay: 0.85, sway: 7, speed: 0.041, seed: 14, haze: 0.07 },
      { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.24, x: 0.42, dx: -80, y: 0.812, ay: 0.85, flip: true, sway: 8, speed: 0.038, seed: 13, haze: 0.08 },
      { kind: "op.birds", p: { n: 4, w: 120, h: 40, kind: "egret", size: 5 }, fit: 0.09, x: 0.34, y: 0.26, cross: 10, seed: 9 },
    ],
  },
  // 2. Full Imperial Foxiang Ge Citadel at dawn: unified 0.16x scale, dx-locked seamless terraces seated in foreground billowing dawn mist
  palace: {
    entry: "palace",
    sky: DAWN,
    mist: { y: 0.785, h: 0.16, before: 6, dens: 0.36 },
    pieces: [
      { kind: "op.cloud", p: {}, img: ART.cirrusWest, scale: 0.5, fit: 0.20, x: 0.36, y: 0.37, sway: 14, speed: 0.04, seed: 8, haze: 0.26 },
      { kind: "op.cloud", p: {}, img: ART.cloudWest, scale: 1, fit: 0.40, x: 0.22, y: 0.60, sway: 14, speed: 0.06, seed: 10, haze: 0.18 },
      { kind: "op.cloud", p: {}, img: ART.cloudEast, scale: 1, fit: 0.38, x: 0.80, y: 0.58, sway: 12, speed: 0.07, seed: 11, haze: 0.20 },
      { kind: "op.rock", p: {}, img: ART.terraceW, scale: 0.16, fit: 0.14, x: 0.50, dx: -156, y: 0.82, ay: 0.14, clipY: 0.858, haze: 0.08, seed: 13 },
      { kind: "op.rock", p: {}, img: ART.terraceM, scale: 0.16, fit: 0.14, x: 0.50, dx: 0, y: 0.82, ay: 0.14, clipY: 0.858, seed: 14 },
      { kind: "op.rock", p: {}, img: ART.terraceE, scale: 0.16, fit: 0.14, x: 0.50, dx: 156, y: 0.82, ay: 0.14, clipY: 0.858, haze: 0.08, seed: 18 },
      { kind: "op.tower", p: {}, img: ART.wingWest, scale: 0.16, fit: 0.22, x: 0.50, dx: -138, y: 0.82, ay: 1.0, haze: 0.16, seed: 16 },
      { kind: "op.tower", p: {}, img: ART.wing, scale: 0.16, fit: 0.22, x: 0.50, dx: 138, y: 0.82, ay: 1.0, flip: true, haze: 0.16, seed: 17 },
      { kind: "op.palace", p: {}, img: ART.keep, scale: 0.16, fit: 0.54, x: 0.50, dx: 0, y: 0.82, ay: 1.0, depthShadow: { dx: 3, dy: 2, alpha: 0.30 }, seed: 15 },
      // Five staggered overlapping foreground dawn mistbank domes over opaque mist (keeps ST60 y=0.945 lock while terrace clipY=0.858 hides outer corner stubs!)
      { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.22, x: 0.14, y: 0.945, ay: 0.72, sway: 7, speed: 0.032, seed: 20, haze: 0.60 },
      { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.22, x: 0.32, y: 0.955, ay: 0.72, sway: 8, speed: 0.035, seed: 21, haze: 0.58 },
      { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.22, x: 0.50, y: 0.955, ay: 0.72, sway: 7, speed: 0.038, seed: 23, haze: 0.56 },
      { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.22, x: 0.68, y: 0.955, ay: 0.72, flip: true, sway: 8, speed: 0.04, seed: 22, haze: 0.60 },
      { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.22, x: 0.86, y: 0.945, ay: 0.74, flip: true, sway: 7, speed: 0.036, seed: 24, haze: 0.62 },
    ],
    wide: {
      mist: { y: 0.785, h: 0.16, before: 10, dens: 0.36 },
      pieces: [
        { kind: "op.cloud", p: {}, img: ART.cirrusWest, scale: 0.5, fit: 0.20, x: 0.34, y: 0.37, sway: 14, speed: 0.04, seed: 8, haze: 0.26 },
        { kind: "op.cloud", p: {}, img: ART.cloudWest, scale: 1, fit: 0.40, x: 0.18, y: 0.58, sway: 14, speed: 0.06, seed: 10, haze: 0.18 },
        { kind: "op.cloud", p: {}, img: ART.cloudEast, scale: 1, fit: 0.38, x: 0.80, y: 0.58, sway: 12, speed: 0.07, seed: 11, haze: 0.20 },
        { kind: "op.rock", p: {}, img: ART.terraceW, scale: 0.16, fit: 0.14, x: 0.46, dx: -468, y: 0.82, ay: 0.14, clipY: 0.875, haze: 0.08, seed: 9 },
        { kind: "op.rock", p: {}, img: ART.terraceW, scale: 0.16, fit: 0.14, x: 0.46, dx: -312, y: 0.82, ay: 0.14, clipY: 0.875, haze: 0.08, seed: 12 },
        { kind: "op.rock", p: {}, img: ART.terraceW, scale: 0.16, fit: 0.14, x: 0.46, dx: -156, y: 0.82, ay: 0.14, clipY: 0.875, haze: 0.08, seed: 13 },
        { kind: "op.rock", p: {}, img: ART.terraceM, scale: 0.16, fit: 0.14, x: 0.46, dx: 0, y: 0.82, ay: 0.14, clipY: 0.875, seed: 14 },
        { kind: "op.rock", p: {}, img: ART.terraceE, scale: 0.16, fit: 0.14, x: 0.46, dx: 156, y: 0.82, ay: 0.14, clipY: 0.875, haze: 0.08, seed: 18 },
        { kind: "op.rock", p: {}, img: ART.terraceE, scale: 0.16, fit: 0.14, x: 0.46, dx: 312, y: 0.82, ay: 0.14, clipY: 0.875, haze: 0.08, seed: 19 },
        { kind: "op.rock", p: {}, img: ART.terraceE, scale: 0.16, fit: 0.14, x: 0.46, dx: 468, y: 0.82, ay: 0.14, clipY: 0.875, haze: 0.08, seed: 20 },
        { kind: "op.tower", p: {}, img: ART.wingWest, scale: 0.16, fit: 0.22, x: 0.46, dx: -138, y: 0.82, ay: 1.0, haze: 0.16, seed: 16 },
        { kind: "op.tower", p: {}, img: ART.wing, scale: 0.16, fit: 0.22, x: 0.46, dx: 138, y: 0.82, ay: 1.0, flip: true, haze: 0.16, seed: 17 },
        { kind: "op.palace", p: {}, img: ART.keep, scale: 0.16, fit: 0.54, x: 0.46, dx: 0, y: 0.82, ay: 1.0, depthShadow: { dx: 3, dy: 2, alpha: 0.30 }, seed: 15 },
        { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.22, x: 0.08, y: 0.96, ay: 0.72, sway: 7, speed: 0.032, seed: 20, haze: 0.60 },
        { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.22, x: 0.30, y: 0.955, ay: 0.72, sway: 8, speed: 0.035, seed: 21, haze: 0.58 },
        { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.22, x: 0.52, y: 0.955, ay: 0.72, sway: 7, speed: 0.038, seed: 23, haze: 0.56 },
        { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.22, x: 0.74, y: 0.955, ay: 0.72, flip: true, sway: 8, speed: 0.04, seed: 22, haze: 0.60 },
        { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.22, x: 0.92, y: 0.96, ay: 0.74, flip: true, sway: 7, speed: 0.036, seed: 24, haze: 0.62 },
      ],
    },
  },
  // 3. Mountain gorge & stone-arch viaduct over a turquoise-azure alpine lake crowned by high floating Bell & Drum Sky Palaces (clear open sky above bridge)
  isles: {
    fore: [{ kind: "op.birds", p: { n: 2, w: 90, h: 30, kind: "egret", size: 5 }, fit: 0.42, x: 0.5, y: 0.55, bob: 2, speed: 0.35, seed: 73 }],
    entry: "sky",
    sky: NOON,
    water: { y: 0.80, tones: GORGE_LAKE },
    mist: { y: 0.75, h: 0.06, before: 4, dens: 0.24, alpha: 0.48, tint: [142, 206, 232] },
    pieces: [
      { kind: "op.cloud", p: {}, img: ART.cirrusEast, scale: 0.5, fit: 0.20, x: 0.72, y: 0.14, sway: 14, speed: 0.04, seed: 16, haze: 0.22 },
      { kind: "op.cloud", p: {}, img: ART.cloudMain, scale: 1, fit: 0.46, x: 0.26, y: 0.46, sway: 14, speed: 0.06, seed: 17, haze: 0.10, reflect: true },
      { kind: "op.cloud", p: {}, img: ART.cloudEast, scale: 1, fit: 0.38, x: 0.88, y: 0.56, sway: 12, speed: 0.055, seed: 15, haze: 0.16, reflect: true },
      // Unified NB3 Guilin limestone range framed strictly inside the stone viaduct arch (87px tall at 0.5x: zero parapet poke on 390..2560)
      { kind: "op.farkarst", p: {}, img: ART.karstFar, scale: 0.5, fit: 0.30, x: 0.50, y: 0.81, ay: 1.0, haze: 0.34, reflect: true, clipWater: true, seed: 19 },
      // Scaled 0.5x & elevated in clear upper sky clear of bridge parapets & right rock spire on 390..2560
      { kind: "op.isle", p: {}, img: ART.drumRoot, flip: true, scale: 0.5, fit: 0.14, x: 0.24, y: 0.24, ay: 0.06, z: 0.22, bob: 2, speed: 0.19, haze: 0.24, seed: 25 },
      { kind: "op.islet", p: {}, img: ART.drumTop, scale: 0.5, fit: 0.11, x: 0.24, y: 0.24, ay: 0.84, z: 0.22, bob: 2, speed: 0.19, haze: 0.24, seed: 25 },
      { kind: "op.isle", p: {}, img: ART.bellRoot, scale: 0.5, fit: 0.18, x: 0.64, y: 0.21, ay: 0.06, z: 0.28, bob: 2, speed: 0.23, haze: 0.12, depthShadow: { dx: 2, dy: 2, alpha: 0.18 }, seed: 26 },
      { kind: "op.islet", p: {}, img: ART.bellTop, scale: 0.5, fit: 0.10, x: 0.64, y: 0.21, ay: 0.78, z: 0.28, bob: 2, speed: 0.23, haze: 0.12, depthShadow: { dx: 2, dy: 1, alpha: 0.14 }, seed: 26 },
      { kind: "op.rock", p: {}, img: ART.shoulder, scale: 1, fit: 0.38, x: 0.50, dx: -236, y: 0.805, ay: 0.82, haze: 0.15, reflect: true, clipWater: true, seed: 29 },
      { kind: "op.rock", p: {}, img: ART.pillar, scale: 1, fit: 0.48, x: 0.50, dx: 192, y: 0.805, ay: 0.74, flip: true, haze: 0.15, reflect: true, clipWater: true, seed: 30 },
      { kind: "op.rock", p: {}, img: ART.arch, scale: 1, fit: 0.32, x: 0.50, y: 0.805, ay: 1.0, reflect: true, clipWater: true, depthShadow: { dx: 2, dy: 3, alpha: 0.34 }, seed: 23 },
      { kind: "op.birds", p: { n: 3, w: 90, h: 30, kind: "egret", size: 5 }, fit: 0.08, x: 0.48, y: 0.18, cross: 9, seed: 31 },
    ],
    wide: {
      water: { y: 0.80, tones: GORGE_LAKE },
      mist: { y: 0.75, h: 0.06, before: 5, dens: 0.24, alpha: 0.48, tint: [142, 206, 232] },
      pieces: [
        // Sweeping upper Shinkai cirrus, floating Bell Sky Palace (y=0.34 clears #gallery strip hem!) & sunlit cumulus banks
        { kind: "op.cloud", p: {}, img: ART.cirrusWest, scale: 0.5, fit: 0.22, x: 0.89, y: 0.29, sway: 12, speed: 0.035, seed: 14, haze: 0.24 },
        { kind: "op.cloud", p: {}, img: ART.cirrusEast, scale: 0.5, fit: 0.20, x: 0.77, y: 0.43, sway: 14, speed: 0.04, seed: 16, haze: 0.22 },
        { kind: "op.cloud", p: {}, img: ART.cloudEast, scale: 1, fit: 0.40, x: 0.91, y: 0.63, sway: 13, speed: 0.055, seed: 15, haze: 0.16, reflect: true },
        { kind: "op.cloud", p: {}, img: ART.cloudMain, scale: 1, fit: 0.46, x: 0.74, y: 0.71, sway: 14, speed: 0.06, seed: 17, haze: 0.10, reflect: true },
        { kind: "op.farkarst", p: {}, img: ART.karstFar, scale: 0.5, fit: 0.30, x: 0.54, y: 0.81, ay: 1.0, haze: 0.34, reflect: true, clipWater: true, seed: 19 },
        { kind: "op.isle", p: {}, img: ART.bellRoot, scale: 0.5, fit: 0.18, x: 0.84, y: 0.34, ay: 0.06, z: 0.28, bob: 2, speed: 0.23, haze: 0.12, depthShadow: { dx: 2, dy: 2, alpha: 0.18 }, seed: 26 },
        { kind: "op.islet", p: {}, img: ART.bellTop, scale: 0.5, fit: 0.10, x: 0.84, y: 0.34, ay: 0.78, z: 0.28, bob: 2, speed: 0.23, haze: 0.12, depthShadow: { dx: 2, dy: 1, alpha: 0.14 }, seed: 26 },
        { kind: "op.rock", p: {}, img: ART.shoulder, scale: 1, fit: 0.38, x: 0.54, dx: -236, y: 0.805, ay: 0.82, haze: 0.15, reflect: true, clipWater: true, seed: 29 },
        { kind: "op.rock", p: {}, img: ART.pillar, scale: 1, fit: 0.48, x: 0.54, dx: 172, y: 0.805, ay: 0.74, flip: true, haze: 0.15, reflect: true, clipWater: true, seed: 30 },
        { kind: "op.rock", p: {}, img: ART.arch, scale: 1, fit: 0.32, x: 0.54, y: 0.805, ay: 1.0, reflect: true, clipWater: true, depthShadow: { dx: 2, dy: 3, alpha: 0.34 }, seed: 23 },
        { kind: "op.birds", p: { n: 3, w: 90, h: 30, kind: "egret", size: 5 }, fit: 0.08, x: 0.80, y: 0.34, cross: 9, seed: 31 },
      ],
    },
  },
  // 4. Kagami's afternoon mirror lake with monolithic Bell & Drum Sky Palaces soaring clear of horizon mist + floating shoreline lotus
  lake: {
    fore: [{ kind: "op.birds", p: { n: 2, w: 90, h: 30, kind: "egret", size: 5 }, fit: 0.42, x: 0.5, y: 0.7, bob: 2, speed: 0.4, seed: 79 }],
    entry: "kagami",
    sky: AFTER,
    water: { y: 0.66, tones: AZURE_LAKE },
    mist: { y: 0.62, h: 0.08, before: 9, dens: 0.36, alpha: 0.52, tint: [196, 228, 244] },
    pieces: [
      { kind: "op.cloud", p: {}, img: ART.cirrusWest, scale: 0.5, fit: 0.20, x: 0.46, y: 0.24, sway: 14, speed: 0.04, seed: 36, haze: 0.24 },
      { kind: "op.cloud", p: {}, img: ART.cloudMain, scale: 1, fit: 0.48, x: 0.26, y: 0.62, sway: 14, speed: 0.06, seed: 37, haze: 0.12, reflect: true },
      { kind: "op.cloud", p: {}, img: ART.cloudEast, scale: 1, fit: 0.38, x: 0.80, y: 0.62, sway: 12, speed: 0.07, seed: 39, haze: 0.18, reflect: true },
      // Distant NB3 Guilin limestone ranges framing the outer shore horizon clear of both floating Sky Palaces
      { kind: "op.farkarst", p: {}, img: ART.karstFar, scale: 0.5, fit: 0.24, x: 0.15, y: 0.67, ay: 0.96, haze: 0.46, reflect: true, clipWater: true, seed: 41 },
      { kind: "op.farkarst", p: {}, img: ART.karstSpires, scale: 0.5, fit: 0.26, x: 0.89, y: 0.68, ay: 0.96, haze: 0.48, reflect: true, clipWater: true, seed: 42 },
      { kind: "op.isle", p: {}, img: ART.bellRoot, scale: 1, fit: 0.21, x: 0.34, y: 0.285, ay: 0.06, z: 0.25, bob: 2, speed: 0.24, haze: 0.04, depthShadow: { dx: 2, dy: 2, alpha: 0.20 }, seed: 40 },
      { kind: "op.islet", p: {}, img: ART.bellTop, scale: 1, fit: 0.11, x: 0.34, y: 0.285, ay: 0.78, z: 0.25, bob: 2, speed: 0.24, haze: 0.04, depthShadow: { dx: 2, dy: 1, alpha: 0.14 }, seed: 40 },
      { kind: "op.isle", p: {}, img: ART.drumRoot, flip: true, scale: 1, fit: 0.15, x: 0.68, y: 0.29, ay: 0.06, z: 0.25, bob: 2, speed: 0.20, haze: 0.31, seed: 44 },
      { kind: "op.islet", p: {}, img: ART.drumTop, scale: 1, fit: 0.13, x: 0.68, y: 0.29, ay: 0.84, z: 0.25, bob: 2, speed: 0.20, haze: 0.31, seed: 44 },
      { kind: "op.rock", p: {}, img: ART.lotus, scale: 1, fit: 0.10, x: 0.62, y: 0.84, ay: 0.94, haze: 0.04, reflect: true, seed: 45 },
      { kind: "op.birds", p: { n: 3, w: 90, h: 30, kind: "egret", size: 5 }, fit: 0.08, x: 0.44, y: 0.26, cross: 9, seed: 43 },
    ],
    wide: {
      water: { y: 0.66, tones: AZURE_LAKE },
      mist: { y: 0.62, h: 0.08, before: 9, dens: 0.36, alpha: 0.52, tint: [196, 228, 244] },
      pieces: [
        { kind: "op.cloud", p: {}, img: ART.cirrusWest, scale: 0.5, fit: 0.20, x: 0.52, y: 0.34, sway: 14, speed: 0.04, seed: 36, haze: 0.24 },
        { kind: "op.cloud", p: {}, img: ART.cloudMain, scale: 1, fit: 0.48, x: 0.22, y: 0.62, sway: 14, speed: 0.06, seed: 37, haze: 0.12, reflect: true },
        { kind: "op.cloud", p: {}, img: ART.cloudEast, scale: 1, fit: 0.38, x: 0.80, y: 0.62, sway: 12, speed: 0.07, seed: 39, haze: 0.18, reflect: true },
        { kind: "op.farkarst", p: {}, img: ART.karstFar, scale: 0.5, fit: 0.24, x: 0.14, y: 0.67, ay: 0.96, haze: 0.46, reflect: true, clipWater: true, seed: 41 },
        { kind: "op.farkarst", p: {}, img: ART.karstSpires, scale: 0.5, fit: 0.26, x: 0.90, y: 0.68, ay: 0.96, haze: 0.48, reflect: true, clipWater: true, seed: 42 },
        { kind: "op.isle", p: {}, img: ART.bellRoot, scale: 1, fit: 0.21, x: 0.36, y: 0.315, ay: 0.06, z: 0.25, bob: 2, speed: 0.24, haze: 0.04, depthShadow: { dx: 2, dy: 2, alpha: 0.20 }, seed: 40 },
        { kind: "op.islet", p: {}, img: ART.bellTop, scale: 1, fit: 0.11, x: 0.36, y: 0.315, ay: 0.78, z: 0.25, bob: 2, speed: 0.24, haze: 0.04, depthShadow: { dx: 2, dy: 1, alpha: 0.14 }, seed: 40 },
        { kind: "op.isle", p: {}, img: ART.drumRoot, flip: true, scale: 1, fit: 0.15, x: 0.68, y: 0.31, ay: 0.06, z: 0.25, bob: 2, speed: 0.20, haze: 0.31, seed: 44 },
        { kind: "op.islet", p: {}, img: ART.drumTop, scale: 1, fit: 0.13, x: 0.68, y: 0.31, ay: 0.84, z: 0.25, bob: 2, speed: 0.20, haze: 0.31, seed: 44 },
        { kind: "op.rock", p: {}, img: ART.lotus, scale: 1, fit: 0.10, x: 0.52, y: 0.84, ay: 0.94, haze: 0.04, reflect: true, seed: 45 },
        { kind: "op.birds", p: { n: 3, w: 90, h: 30, kind: "egret", size: 5 }, fit: 0.08, x: 0.56, y: 0.28, cross: 9, seed: 43 },
      ],
    },
  },
  // 5. Dramatic golden twilight cliff overlook: unified NB3 pixel-snapped gnarled pine gripping mossy limestone crag seated in billowing dusk valley mist
  pine: {
    entry: "kagami",
    sky: DUSK,
    mist: { y: 0.835, h: 0.10, before: 5, dens: 0.26 },
    pieces: [
      { kind: "op.cloud", p: {}, img: ART.cirrusEast, scale: 0.5, fit: 0.22, x: 0.52, y: 0.36, sway: 12, speed: 0.04, seed: 45, haze: 0.60 },
      { kind: "op.cloud", p: {}, img: ART.cloudWest, scale: 1, fit: 0.42, x: 0.30, y: 0.74, sway: 12, speed: 0.06, seed: 46, haze: 0.52 },
      { kind: "op.cloud", p: {}, img: ART.cloudEast, scale: 1, fit: 0.38, x: 0.80, y: 0.68, sway: 14, speed: 0.05, seed: 47, haze: 0.56 },
      { kind: "op.farkarst", p: {}, img: ART.karstSpires, scale: 0.5, fit: 0.34, x: 0.74, y: 0.88, ay: 1.0, clipY: 0.868, haze: 0.58, seed: 49 },
      { kind: "op.pine", p: {}, img: ART.duskPine, scale: 1, fit: 0.68, x: 0, ax: 0, y: 0.99, ay: 0.95, clipY: 0.885, depthShadow: { dx: 2, dy: 2, alpha: 0.26 }, seed: 53 },
      { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.24, x: 0.08, y: 0.91, ay: 0.74, flip: true, sway: 6, speed: 0.032, seed: 58, haze: 0.72 },
      { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.24, x: 0.30, y: 0.92, ay: 0.74, sway: 7, speed: 0.036, seed: 56, haze: 0.72 },
      { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.24, x: 0.52, y: 0.91, ay: 0.74, sway: 7, speed: 0.039, seed: 59, haze: 0.70 },
      { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.24, x: 0.74, y: 0.92, ay: 0.74, flip: true, sway: 8, speed: 0.042, seed: 57, haze: 0.68 },
      { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.24, x: 0.92, y: 0.92, ay: 0.74, flip: true, sway: 7, speed: 0.038, seed: 60, haze: 0.70 },
      { kind: "op.birds", p: { n: 3, w: 90, h: 30, kind: "egret", size: 5 }, fit: 0.08, x: 0.52, y: 0.28, cross: 8, seed: 55 },
    ],
  },
  // 6. Symmetrical standalone Foxiang Ge Entrance Pavilion seated directly in cool morning mist (zero vestigial terrace behind colonnade)
  door: {
    entry: "palace",
    sky: MIST,
    mist: { y: 0.798, h: 0.10, before: 1, dens: 0.24 },
    pieces: [
      { kind: "op.cloud", p: {}, img: ART.cloudMain, scale: 1, fit: 0.44, x: 0.50, y: 0.50, sway: 10, speed: 0.04, seed: 61, haze: 0.50 },
      { kind: "op.doors", p: {}, img: ART.doorPavilion, scale: 1, fit: 0.58, x: 0.50, dx: 0, y: 0.84, ay: 1.0, depthShadow: { dx: 2, dy: 2, alpha: 0.28 }, seed: 63 },
      // Five staggered overlapping foreground morning mistbank domes (lowered for 132px fine cloudbank so 1F red colonnade & lower green eaves stay crisp above clouds)
      { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.22, x: 0.16, y: 0.95, ay: 0.74, sway: 6, speed: 0.032, seed: 70, haze: 0.55 },
      { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.22, x: 0.34, y: 0.955, ay: 0.74, sway: 7, speed: 0.034, seed: 71, haze: 0.54 },
      { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.22, x: 0.50, y: 0.95, ay: 0.74, sway: 6, speed: 0.038, seed: 72, haze: 0.52 },
      { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.22, x: 0.66, y: 0.955, ay: 0.74, flip: true, sway: 7, speed: 0.04, seed: 73, haze: 0.54 },
      { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.22, x: 0.84, y: 0.95, ay: 0.74, flip: true, sway: 6, speed: 0.036, seed: 74, haze: 0.56 },
    ],
    wide: {
      mist: { y: 0.798, h: 0.10, before: 2, dens: 0.24 },
      pieces: [
        { kind: "op.cloud", p: {}, img: ART.cloudMain, scale: 1, fit: 0.42, x: 0.30, y: 0.50, sway: 10, speed: 0.04, seed: 61, haze: 0.50 },
        { kind: "op.cloud", p: {}, img: ART.cloudEast, scale: 1, fit: 0.38, x: 0.76, y: 0.52, sway: 10, speed: 0.04, seed: 62, haze: 0.50 },
        { kind: "op.doors", p: {}, img: ART.doorPavilion, scale: 1, fit: 0.58, x: 0.50, dx: 0, y: 0.84, ay: 1.0, depthShadow: { dx: 2, dy: 2, alpha: 0.28 }, seed: 64 },
        { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.22, x: 0.16, y: 0.95, ay: 0.74, sway: 6, speed: 0.032, seed: 70, haze: 0.55 },
        { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.22, x: 0.34, y: 0.955, ay: 0.74, sway: 7, speed: 0.034, seed: 71, haze: 0.54 },
        { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.22, x: 0.50, y: 0.95, ay: 0.74, sway: 6, speed: 0.038, seed: 72, haze: 0.52 },
        { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.22, x: 0.66, y: 0.955, ay: 0.74, flip: true, sway: 7, speed: 0.04, seed: 73, haze: 0.54 },
        { kind: "op.mistbank", p: {}, img: ART.walkerMist, scale: 1, fit: 0.22, x: 0.84, y: 0.95, ay: 0.74, flip: true, sway: 6, speed: 0.036, seed: 74, haze: 0.56 },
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
const MIST_DRIFT = 6;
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
  const lifts = new Float32Array(W);
  for (const [c, r, h] of puffs) {
    const x0 = Math.floor(c - r), x1 = Math.ceil(c + r);
    for (let xi = x0; xi <= x1; xi++) {
      const X = wrap(xi);
      const d = (xi + 0.5 - c) / r;
      if (d > -1 && d < 1) {
        const l = h * Math.sqrt(1 - d * d);
        if (l > lifts[X]!) lifts[X] = l;
      }
    }
  }
  const top = new Int16Array(W), b1 = new Int16Array(W), b2 = new Int16Array(W), bot = new Int16Array(W);
  for (let x = 0; x < W; x++) {
    top[x] = Math.max(0, Math.min(rows - 1, zone - Math.round(lifts[x]!) + wob(x, 7, seed + 3, 2)));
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

/** The wade cycle (public/tesu/walker/wade-280/manifest.json): smooth 8 fps stately stride across 48 frames. */
const WADE = { dir: "/tesu/walker/wade-280/", n: 48, fps: 8, ax: 146 } as const;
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

interface Art {
  img: HTMLCanvasElement;
  shadow?: HTMLCanvasElement;
  shDx?: number;
  shDy?: number;
  ax: number;
  ay: number;
  contactRow?: number;
  contactSpans?: [number, number][];
}

/** The place as a window of W x H art px shows it: its wide framing in a window across the page (isles keeps centered base on subpages). Pure. */
export function framed(base: Scene, W: number, H: number): Scene {
  if (!base.wide || base === SCENES.isles || W / Math.max(1, H) <= WIDE) return base;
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
  a.pieces.every((pc, i) => pc.kind === b.pieces[i]!.kind && pc.x === b.pieces[i]!.x && pc.y === b.pieces[i]!.y && pc.dx === b.pieces[i]!.dx && pc.dy === b.pieces[i]!.dy && pc.fit === b.pieces[i]!.fit && pc.img === b.pieces[i]!.img) &&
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
  refl: HTMLCanvasElement | null;
  field: Int16Array | null;
  over: { img: ImageData; cv: HTMLCanvasElement } | null;
  covering: boolean;
  plan: number[] | null;
  art: (Art | null)[];
  /** The Walker, cached per-frame canvases at his exact integer scale (zero per-frame boxDown CPU churn!). */
  walker: HTMLCanvasElement | null;
  walkerBaked: (HTMLCanvasElement | null)[];
  walkerFrame: number;
  walkerS: number;
  /** The wade cycle frames as they progressively decode (sparse array of length WADE.n; never waits for all 48). */
  walkerFrames: (HTMLImageElement | null)[] | null;
  visible: boolean;
  seen: boolean;
  gen: number;
  dirty: boolean;
  st: WinState;
}

// Shared asset image cache: decodes every WebP off the main thread via img.decode() before resolving so
// drawImage() never triggers synchronous main-thread WebP decode stalls during scroll.
const imgCache = new Map<string, Promise<HTMLImageElement | null>>();
const imgReady = new Set<string>();
const imgResolved = new Map<string, HTMLImageElement>();
function loadImg(src: string): Promise<HTMLImageElement | null> {
  let p = imgCache.get(src);
  if (!p) {
    p = new Promise((res) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        const done = (): void => { imgReady.add(src); imgResolved.set(src, img); res(img); };
        if (typeof img.decode === "function") img.decode().then(done, done);
        else done();
      };
      img.onerror = () => res(null);
      img.src = src;
    });
    imgCache.set(src, p);
  }
  return p;
}

const loadWalker = (): Promise<HTMLImageElement | null> => loadImg(wadeUrl(0));

const HERO_SKY_URLS: readonly string[] = [
  wadeUrl(0),
  ART.cirrusEast,
  ART.cloudMain,
  ART.cloudEast,
  ART.bellRoot,
  ART.bellTop,
  ART.walkerMist,
];
let heroWarmPromise: Promise<unknown> | null = null;
/** Off-thread prefetch + async decode of the 7 small WebPs (~78 KB total) for the top #projects sky window so
 *  arriving at #projects paints the Great Walker, Bell Sky Palace & clouds immediately with zero mid-scroll fetches. */
export function prewarmHeroSky(): void {
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
  if (heroWarmPromise) return;
  heroWarmPromise = Promise.all(HERO_SKY_URLS.map((u) => loadImg(u)));
}

// Progressive wade cycle loader: keeps initial paint at 1 frame (00.webp, 0 decode burst), then gently backfills
// remaining frames 1-at-a-time strictly on idle (never mid-scroll!) so scrolling never stalls on 16 WebP decodes.
const wadeFrames: (HTMLImageElement | null)[] = Array.from({ length: WADE.n }, () => null);
let wadeStarted = false;
function startWade(onBatch: () => void, isWanted: () => boolean): void {
  if (wadeStarted) return;
  wadeStarted = true;
  const order: number[] = [];
  for (let k = 1; k < 16; k++) order.push(k * 3);
  for (let i = 1; i < WADE.n; i++) if (i % 3 !== 0) order.push(i);
  let cursor = 0;
  let loadedSinceNotify = 0;
  const step = (): void => {
    if (cursor >= order.length) return;
    if (document.documentElement.hasAttribute("data-moving") || isScrolling(350)) {
      void whenScrollIdle(350).then(step);
      return;
    }
    if (!isWanted()) {
      setTimeout(step, 500);
      return;
    }
    const idx = order[cursor++]!;
    void loadImg(wadeUrl(idx)).then(async (im) => {
      if (im) {
        wadeFrames[idx] = im;
        loadedSinceNotify++;
        if (loadedSinceNotify >= 4 || cursor === 15 || cursor >= order.length) {
          loadedSinceNotify = 0;
          onBatch();
        }
      }
      if (cursor < order.length) {
        if (typeof requestIdleCallback === "function") requestIdleCallback(step, { timeout: 1500 });
        else setTimeout(step, 80);
      }
    });
  };
  // Frame 00.webp is already painted at first paint (<200 ms); wait for a calm reading window before trickling
  // remaining wade frames so initial browsing & cold-scroll sweeps stay 0-request / 0-decode.
  setTimeout(() => {
    void whenScrollIdle(350).then(() => {
      if (typeof requestIdleCallback === "function") requestIdleCallback(step, { timeout: 1500 });
      else setTimeout(step, 80);
    });
  }, 5500);
}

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

// Shared cache of crisp rasterized WebP art canvases so resizes & multiple bands never re-allocate or re-bake
const artCache = new Map<string, Art>();

/** Runtime multiplier applied to a piece's fixedScale (and its pixel-locked dx/dy offsets) at window height hNow. */
function pieceScaleMul(fixedScale: number | undefined, hNow: number): number {
  if (fixedScale === undefined) return 1;
  return hNow < 110 ? 0.30 : hNow < 220 ? 0.5 : fixedScale < 0.4 && hNow > 600 ? hNow / 540 : 1;
}

/** Scene-harmonized deep atmospheric shadow tint (cool indigo for daylight/dawn/mist, rich plum for dusk). */
function shadowRgbOf(sky: Rgb[]): Rgb {
  const z = sky[0]!;
  return [Math.round(z[0] * 0.42), Math.round(z[1] * 0.40), Math.round(z[2] * 0.48)];
}

/** Resolve per-piece 3D silhouette shadow offset & opacity (tighter 2px defaults keep eaves/needles crisp). */
function shadowSpecOf(ds?: boolean | DepthShadowSpec): { dx: number; dy: number; alpha: number } | null {
  if (!ds) return null;
  if (ds === true) return { dx: 2, dy: 2, alpha: 0.28 };
  return { dx: ds.dx ?? 2, dy: ds.dy ?? 2, alpha: ds.alpha ?? 0.28 };
}

/** Pre-bake a crisp 1x atmospheric silhouette shadow canvas once per piece (0 per-frame shadowBlur or alloc cost!). */
function bakeShadow(src: HTMLCanvasElement, rgb: Rgb, alpha = 0.28): HTMLCanvasElement {
  const s = document.createElement("canvas");
  s.width = src.width;
  s.height = src.height;
  const g = s.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha.toFixed(2)})`;
  g.fillRect(0, 0, s.width, s.height);
  return s;
}

/** Render a pre-baked WebP pixel-art asset at clean unified pixel scale (exact integer / clean fraction) with
 *  hard-alpha downsampling (zero fuzzy fringes, zero non-integer nearest-neighbour mixels) and sky haze. */
function rasterImgArt(
  img: HTMLImageElement,
  targetH: number,
  ayShare: number,
  flip: boolean,
  haze: number,
  skyRgb: Rgb,
  fixedScale?: number,
  winH?: number,
  shadowRgb?: Rgb,
  shadowSpec?: { dx: number; dy: number; alpha: number } | null,
  axShare = 0.5,
): Art {
  const nw = Math.max(1, img.naturalWidth), nh = Math.max(1, img.naturalHeight);
  let s: number;
  if (fixedScale !== undefined) {
    // Hold exact unified pixel scale on standard desktop & Retina mobile windows (H 220..600); step down cleanly
    // on tiny dh__win headers, and scale micro-downscaled 2K facades (<0.4x) up proportionally on 2560x1440+
    // ultrawide canvases so multi-piece palace terraces overlap flush with zero sky gaps.
    const hNow = winH ?? 540;
    s = fixedScale * pieceScaleMul(fixedScale, hNow);
  } else {
    const raw = targetH / nh;
    s = raw >= 0.75 ? Math.max(1, Math.round(raw)) : 1 / Math.max(2, Math.round(1 / Math.max(raw, 0.125)));
  }
  const h = Math.max(8, Math.round(nh * s));
  const w = Math.max(8, Math.round(nw * s));
  const hk = `${Math.round(haze * 100)}:${skyRgb[0]},${skyRgb[1]},${skyRgb[2]}`;
  const sk = shadowRgb && shadowSpec
    ? `|sh:${shadowRgb[0]},${shadowRgb[1]},${shadowRgb[2]}:${Math.round(shadowSpec.alpha * 100)}:${shadowSpec.dx},${shadowSpec.dy}`
    : "";
  const cacheKey = `${img.src}|${w}x${h}|${flip ? 1 : 0}|${axShare.toFixed(2)}|${ayShare.toFixed(2)}|${hk}${sk}`;
  const hit = artCache.get(cacheKey);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  if (flip) {
    g.translate(w, 0);
    g.scale(-1, 1);
  }
  if ((s < 0.45 || (s <= 0.5 && nw <= 520)) && (w < nw || h < nh)) {
    // Pure GPU 2-step area downsample + 3x alpha stamp for 0.16x/0.25x 2K palace facades AND 0.5x fine 1:1 sprites
    // (drumTop, karstFar, karstSpires <=520w): crisp silhouette with zero CPU getImageData stalls & zero 1px speckle.
    const tmp = document.createElement("canvas");
    tmp.width = w;
    tmp.height = h;
    const tg = tmp.getContext("2d")!;
    tg.imageSmoothingEnabled = true;
    tg.imageSmoothingQuality = "high";
    tg.drawImage(img, 0, 0, w, h);
    g.imageSmoothingEnabled = false;
    g.drawImage(tmp, 0, 0);
    g.drawImage(tmp, 0, 0);
    g.drawImage(tmp, 0, 0);
  } else {
    // Pure nearest-neighbor pixel sampling for 0.5x clouds & 1x native pixel art: zero bilinear mud.
    g.imageSmoothingEnabled = false;
    g.drawImage(img, 0, 0, w, h);
  }
  if (haze > 0.01) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = `rgba(${skyRgb[0]},${skyRgb[1]},${skyRgb[2]},${(haze * 0.72).toFixed(3)})`;
    g.fillRect(0, 0, w, h);
  }
  const art: Art = {
    img: c,
    ...(shadowRgb && shadowSpec
      ? { shadow: bakeShadow(c, shadowRgb, shadowSpec.alpha), shDx: shadowSpec.dx, shDy: shadowSpec.dy }
      : {}),
    ax: Math.round(w * axShare),
    ay: ayShare > 0 && ayShare <= 0.05 ? Math.max(2, Math.round(h * ayShare)) : Math.round(h * ayShare),
  };
  artCache.set(cacheKey, art);
  return art;
}

/** Crisp 1:1 curved-wing crane/egret pixel templates (soaring V-arc, wide M-glide, sweeping downstroke).
 *  '.' = transparent, 'w' = sunlit ivory plumage, 's' = soft sky-shadow underwing, 't' = charcoal wingtip. */
const CRANE_NEAR: readonly (readonly string[])[] = [
  [
    "t..........t.",
    ".w........w..",
    "..ww....ww...",
    "...wswwsw....",
    "....sswws....",
    "......ss.....",
  ],
  [
    "..www.....www..",
    "twwsww...wwswwt",
    ".s..wswwwsw..s.",
    ".....sswws.....",
    ".......ss......",
  ],
  [
    "....wwwww....",
    "..wwswwwsww..",
    ".ws..sss..sw.",
    "t...........t",
  ],
];
const CRANE_FAR: readonly (readonly string[])[] = [
  [
    "t.......t",
    ".ww...ww.",
    "..wswws..",
    "....ss...",
  ],
  [
    ".ww...ww.",
    "twsw.wswt",
    "..sswss..",
    "....s....",
  ],
];

/** Render crisp 1:1 curved-wing crane/egret flocks directly on canvas (replaces boxy 5px procedural op.birds
 *  and eliminates painterWorker startup across all 31 website routes). */
function rasterBirdsArt(pc: ScenePiece, sky: readonly Rgb[]): Art {
  const n = Math.max(1, Math.min(6, Number(pc.p.n) || 3));
  const w = Math.max(48, Math.round(Number(pc.p.w) || 96));
  const h = Math.max(24, Math.round(Number(pc.p.h) || 32));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  const seed = pc.seed ?? 7;
  const horizon = sky[sky.length - 1] ?? [206, 232, 248];
  const warmSky = horizon[0] > horizon[2] + 12;
  const haze = Math.max(0, Math.min(0.6, pc.haze ?? 0));
  const mixTone = (base: readonly [number, number, number]): string => {
    const r = Math.round(base[0] + (horizon[0] - base[0]) * haze);
    const gr = Math.round(base[1] + (horizon[1] - base[1]) * haze);
    const b = Math.round(base[2] + (horizon[2] - base[2]) * haze);
    return `rgb(${r},${gr},${b})`;
  };
  const colW = mixTone(warmSky ? [255, 246, 236] : [252, 253, 255]);
  const colS = mixTone(warmSky ? [214, 176, 168] : [164, 194, 220]);
  const colT = mixTone(warmSky ? [96, 68, 78] : [60, 78, 104]);
  const slotW = Math.max(16, Math.floor((w - 16) / n));
  for (let j = 0; j < n; j++) {
    const far = n >= 3 && j % 2 === 1;
    const bank = far ? CRANE_FAR : CRANE_NEAR;
    const rows = bank[Math.floor(hash(j, seed, 11) * bank.length) % bank.length]!;
    const bw = rows[0]!.length;
    const bh = rows.length;
    const bx = Math.max(0, Math.min(w - bw, Math.round(j * slotW + hash(j, seed, 23) * Math.max(2, slotW - bw))));
    // Gentle echelon diagonal arc across the flock box
    const arcY = Math.round(((j / Math.max(1, n - 1)) - 0.5) * (h * 0.45) + (hash(j, seed, 37) - 0.5) * 6);
    const by = Math.max(0, Math.min(h - bh, Math.round((h - bh) / 2 + arcY)));
    for (let y = 0; y < bh; y++) {
      const row = rows[y]!;
      for (let x = 0; x < bw; x++) {
        const ch = row[x]!;
        if (ch === ".") continue;
        g.fillStyle = ch === "w" ? colW : ch === "s" ? colS : colT;
        g.fillRect(bx + x, by + y, 1, 1);
      }
    }
  }
  return { img: c, ax: Math.round(w / 2), ay: Math.round(h / 2) };
}

/** The windows as they were before the looks: a frame every 160 ms of life, nothing else. */
const STILL: WindowMotion = { fps: 6.25 };
const ARRIVE = 0.3;

/** Calmly pre-mount hidden <canvas> elements + warm D3D11 2D canvas GPU backing at y=0 (zero landmark decodes, zero
 *  workers) so cold first-context 1080p wheel tick-1 never hits a 280ms GPU canvas-allocation LoAF. */
export function premountWindowBackdrops(): void {
  if (document.documentElement.hasAttribute("data-moving") || isScrolling(260)) return;
  const els = document.querySelectorAll<HTMLElement>("[data-window]");
  if (!els.length) return;
  const dpr = window.devicePixelRatio || 1;
  let warmed = false;
  for (const el of els) {
    if (el.querySelector(":scope > canvas")) continue;
    const cv = document.createElement("canvas");
    if (el.dataset.watch === "band") cv.style.visibility = "hidden";
    el.prepend(cv);
    const ctx = cv.getContext("2d");
    if (!warmed && ctx && el.dataset.window === "sky" && !el.hasAttribute("data-fore")) {
      warmed = true;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        const k = Math.max(1, Math.round(2 * dpr));
        cv.width = Math.ceil((r.width * dpr) / k);
        cv.height = Math.ceil((r.height * dpr) / k);
        cv.style.width = `${(cv.width * k) / dpr}px`;
        cv.style.height = `${(cv.height * k) / dpr}px`;
        ctx.fillStyle = "rgb(96,174,234)";
        ctx.fillRect(0, 0, cv.width, cv.height);
      }
    }
  }
}

export function initWindows(reduced: MediaQueryList, motion: WindowMotion = LOOK[document.documentElement.dataset.motion as Look] ?? STILL): void {
  const els = [...document.querySelectorAll<HTMLElement>("[data-window]")];
  if (!els.length) return;
  const animated = !reduced.matches;
  const isHomeBand = els.some((el) => el.dataset.watch === "band");
  // Home page scenes are fixed to the screen: lively smooth 14 fps life at rest, zero redraws while scrolling
  if (isHomeBand) motion = { fps: matchMedia("(max-width: 699px)").matches ? 6 : 14 };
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
      const commit = (): void => {
        if (gen !== win.gen) return;
        const img = document.createElement("canvas");
        img.width = d.w;
        img.height = d.h;
        img.getContext("2d")!.putImageData(new ImageData(d.rgba as Uint8ClampedArray<ArrayBuffer>, d.w, d.h), 0, 0);
        const pc = win.scene.pieces[i];
        const spec = shadowSpecOf(pc?.depthShadow);
        win.art[i] = {
          img,
          ...(spec ? { shadow: bakeShadow(img, shadowRgbOf(win.scene.sky), spec.alpha), shDx: spec.dx, shDy: spec.dy } : {}),
          ax: d.ax,
          ay: d.ay,
        };
        win.dirty = true;
        if (win.visible) kick();
        else schedulePreDraw(win);
      };
      if (document.documentElement.hasAttribute("data-moving") || isScrolling(260)) {
        rasterQueue.push({ win, run: commit });
        scheduleRaster();
      } else {
        commit();
      }
    });
    return w;
  };

  // Pre-warm ONLY modular pixel-art WebPs actually used by windows on this page, 1-at-a-time across idle slices
  // (eliminates ~18 unused WebP fetches on single-scene subpages like /blog/<post>/ and keeps scroll 0-spike).
  const pageScenes = els.map((el) => SCENES[el.dataset.window as SceneId] ?? SCENES.sky);
  const pageUrls = new Set<string>();
  for (const sc of pageScenes) {
    for (const pc of sc.pieces) if (pc.img) pageUrls.add(pc.img);
    if (sc.wide) for (const pc of sc.wide.pieces) if (pc.img) pageUrls.add(pc.img);
    if (sc.fore) for (const pc of sc.fore) if (pc.img) pageUrls.add(pc.img);
  }
  const skyFirst: readonly string[] = [
    ART.cloudMain, ART.cloudEast, ART.cirrusEast, ART.bellRoot, ART.bellTop, ART.walkerMist,
    ART.keep, ART.wing, ART.wingWest, ART.terraceW, ART.terraceM, ART.terraceE,
  ];
  const artUrls = [
    ...skyFirst.filter((u) => pageUrls.has(u)),
    ...[...pageUrls].filter((u) => !skyFirst.includes(u)),
  ];
  // Warm modular pixel-art WebPs before scroll begins, pausing cleanly while wheel-scrolling (prevents 1920px LoAF hitch!)
  let warmIdx = 0;
  const warmNext = (): void => {
    if (warmIdx >= artUrls.length) return;
    if (document.documentElement.hasAttribute("data-moving") || isScrolling(420)) {
      void whenScrollIdle(420).then(warmNext);
      return;
    }
    const batch = artUrls.slice(warmIdx, warmIdx + 4);
    warmIdx += batch.length;
    void Promise.all(batch.map((src) => loadImg(src))).then(() => {
      schedulePrewarm();
      if (warmIdx < artUrls.length) setTimeout(warmNext, 0);
    });
  };
  if (pageScenes.some((sc) => !!sc.walker) && (imgResolved.has(wadeUrl(0)) || (!document.documentElement.hasAttribute("data-moving") && !isScrolling(260)))) {
    void loadWalker();
  }
  const startWarmArt = (): void => {
    if (document.documentElement.hasAttribute("data-moving") || isScrolling(260)) {
      void whenScrollIdle(360).then(startWarmArt);
      return;
    }
    if (pageScenes.some((sc) => !!sc.walker)) void loadWalker();
    setTimeout(warmNext, 0);
  };
  if (heroWarmPromise) void heroWarmPromise.then(startWarmArt);
  else startWarmArt();

  // Progressive Walker wade loader: begins strictly on idle while Walker band is visible (0 fetches while scrolling!)
  const askWade = (): void => {
    if (!animated) return;
    startWade(() => {
      const movingNow = document.documentElement.hasAttribute("data-moving") || isScrolling(260);
      for (const win of wins) {
        if (!win.base.walker) continue;
        win.walkerFrames = wadeFrames;
        if (win.visible && !movingNow) { win.dirty = true; kick(); }
      }
    }, () => wins.some((w) => !!w.base.walker && w.visible));
  };

  const measure = (win: Win): { W: number; H: number; k: number; dpr: number } | null => {
    const dpr = window.devicePixelRatio || 1;
    const r = win.el.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    // On compact Retina/HiDPI subpage windows (.pband__win, .dh__win), use k = round(dpr) (1 art px = 1 CSS px =
    // 2x2 device px) instead of 4x4 device px so mobile torn edges & pixel art match desktop crispness with zero 4x mixels.
    const compactHiDpi = !win.side && dpr >= 1.5 && r.width < 600;
    const k = Math.max(1, Math.round((compactHiDpi ? 1 : 2) * dpr));
    return { W: Math.ceil((r.width * dpr) / k), H: Math.ceil((r.height * dpr) / k), k, dpr };
  };
  const apply = (win: Win, m: { W: number; H: number; k: number; dpr: number }): void => {
    const scene = win.fore ? win.scene : win.side ? sideFramed(win.base, m.W, m.H, win.side) : framed(win.base, m.W, m.H);
    if (scene !== win.scene && !(win.side && sameFraming(scene, win.scene))) {
      win.scene = scene;
      win.paintedH = 0;
      win.back = win.mist = win.refl = null;
      win.walker = null;
      win.walkerBaked = [];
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
      win.back = win.edge = win.mist = win.refl = null;
      win.field = null;
      win.over = null;
      win.dirty = true;
    }
    if (win.seen && (!win.paintedH || Math.abs(win.H - win.paintedH) / win.paintedH > 0.08)) paint(win);
  };
  // Budgeted raster queue: guarantees <=4ms per frame slice when many decoded WebPs land simultaneously,
  // prioritizing currently visible windows (so Projects Walker & Downloads Foxiang Ge always paint immediately!)
  const rasterQueue: { win: Win; run: () => void }[] = [];
  let rasterScheduled = false;
  const drainRaster = (): void => {
    rasterScheduled = false;
    if (document.documentElement.hasAttribute("data-moving") || isScrolling(260)) {
      // During active wheel motion, finish only already-visible windows (1 piece per rAF) and pause off-screen 2K bakes until scroll settles
      const pick = rasterQueue.findIndex((item) => item.win.visible);
      if (pick >= 0) {
        rasterQueue.splice(pick, 1)[0]!.run();
        if (rasterQueue.length) scheduleRaster();
      } else void whenScrollIdle(260).then(scheduleRaster);
      return;
    }
    const startMs = performance.now();
    while (rasterQueue.length) {
      // Pull visible window work first
      let pick = rasterQueue.findIndex((item) => item.win.visible);
      if (pick < 0) pick = 0;
      const item = rasterQueue.splice(pick, 1)[0]!;
      item.run();
      if (performance.now() - startMs >= 4) break;
    }
    if (rasterQueue.length) scheduleRaster();
  };
  const scheduleRaster = (): void => {
    if (rasterScheduled || !rasterQueue.length) return;
    rasterScheduled = true;
    requestAnimationFrame(drainRaster);
  };

  const paint = (win: Win): void => {
    win.paintedH = win.H;
    const gen = ++win.gen;
    win.art = win.scene.pieces.map(() => null);
    const hazeRgb = ramp(win.scene.sky, 5)[3]!;
    const shRgb = shadowRgbOf(win.scene.sky);
    // Only synchronously rasterize when stationary; during active scroll frames, stagger pieces through the
    // 1-item/rAF rasterQueue so coldWheel1080 never stalls a frame > 12ms.
    const syncReady = win.visible && bandImgsReady(win) && !document.documentElement.hasAttribute("data-moving") && !isScrolling(220);
    const wkScale = win.scene.walker ? walkerScale(win.scene.walker.fit, win.W, win.H, 280, 280) : 1;
    let worker: Worker | null = null;
    win.scene.pieces.forEach((pc, i) => {
      const rawFitH = Math.max(8, Math.round(pc.fit * win.H));
      // Keep cliff pine scaled harmoniously on 2560x1440 ultrawides
      const fitH = pc.kind === "op.pine" ? Math.min(rawFitH, 360) : rawFitH;
      if (pc.img) {
        const pieceSpec = shadowSpecOf(pc.depthShadow);
        const pieceSh = pieceSpec ? shRgb : undefined;
        // On mobile portrait (390x844, wkScale <= 0.5), compact .dh__win headers (H <= 240), or narrow .dh__win--tall (W < 320),
        // step 1x sky-isles, mistbanks & duskPine down to 0.5x cleanly so roofs/boughs never clip or collide.
        const compactIsle = win.H <= 240 && (pc.kind === "op.isle" || pc.kind === "op.islet") && (pc.scale ?? 1) >= 1;
        const narrowPine = (win.W < 320 || win.H <= 210) && pc.kind === "op.pine" && (pc.scale ?? 1) >= 1;
        const effScale = (win.scene.walker && wkScale <= 0.5 && (pc.kind === "op.mistbank" || pc.kind === "op.isle" || pc.kind === "op.islet")) || compactIsle || narrowPine
          ? (pc.scale ?? 1) * 0.5
          : pc.scale;
        const cached = syncReady ? imgResolved.get(pc.img) : undefined;
        if (cached) {
          win.art[i] = rasterImgArt(cached, fitH, pc.ay ?? 1, !!pc.flip, pc.haze ?? 0, hazeRgb, effScale, win.H, pieceSh, pieceSpec, pc.ax ?? 0.5);
          win.dirty = true;
          return;
        }
        void loadImg(pc.img).then((img) => {
          if (!img || gen !== win.gen) return;
          const run = (): void => {
            if (gen !== win.gen) return;
            win.art[i] = rasterImgArt(img, fitH, pc.ay ?? 1, !!pc.flip, pc.haze ?? 0, hazeRgb, effScale, win.H, pieceSh, pieceSpec, pc.ax ?? 0.5);
            win.dirty = true;
            if (win.visible) kick();
            else schedulePreDraw(win);
          };
          const movingNow = document.documentElement.hasAttribute("data-moving") || isScrolling(220);
          if (win.visible && !movingNow && !rasterScheduled && !rasterQueue.length) {
            run();
          } else {
            rasterQueue.push({ win, run });
            scheduleRaster();
          }
        });
        return;
      }
      if (pc.kind === "op.birds") {
        win.art[i] = rasterBirdsArt(pc, win.scene.sky);
        win.dirty = true;
        return;
      }
      const procGap = 300;
      const sendProcedural = (): void => {
        if (gen !== win.gen) return;
        // Never spawn a fresh painterWorker() or post procedural jobs mid-scroll: wait for scroll idle (0 wheel LoAF stalls)
        if (document.documentElement.hasAttribute("data-moving") || isScrolling(Math.max(260, procGap))) {
          void whenScrollIdle(procGap).then(sendProcedural);
          return;
        }
        worker ??= listen(win.scene.entry);
        const id = nextId++;
        pending.set(id, [win, i, gen]);
        const job: CloudJob = { id, kind: pc.kind, p: pc.p, seed: pc.seed ?? 7 + i, fitH };
        worker.postMessage(job);
      };
      // Never spawn a fresh Web Worker mid-scroll; also defer decorative birds behind an idle slice so first paint stays light
      if (pc.kind === "op.birds") {
        const go = (): void => {
          if (typeof requestIdleCallback === "function") requestIdleCallback(sendProcedural, { timeout: 220 });
          else setTimeout(sendProcedural, 60);
        };
        void whenScrollIdle(procGap).then(go);
      } else {
        sendProcedural();
      }
    });
    if (win.scene.walker) {
      const wk = win.scene.walker;
      const { W, H } = win;
      const applyWalker = (img: HTMLImageElement): void => {
        // one pixel size: a whole-number scale (or divisor), his feet placed from the manifest's anchor.
        // Cap desktop Walker to 1:1 native pixel density (H <= 780) so 2560x1440 never upscales to 2x mixels beside 1:1 clouds/bellTop.
        const rawS = walkerScale(wk.fit, W, H, img.naturalWidth, img.naturalHeight);
        const s = H <= 780 && rawS > 1 ? 1 : rawS;
        const c = document.createElement("canvas");
        c.width = s >= 1 ? img.naturalWidth * s : Math.ceil(img.naturalWidth * s);
        c.height = s >= 1 ? img.naturalHeight * s : Math.ceil(img.naturalHeight * s);
        bakeWalker(c, img, s);
        win.walker = c;
        win.walkerBaked = Array.from({ length: WADE.n }, () => null);
        win.walkerBaked[0] = c;
        win.walkerS = s;
        win.walkerFrame = 0;
        win.walkerFrames = wadeFrames;
        win.dirty = true;
        askWade();
      };
      const wkCached = syncReady ? imgResolved.get(wadeUrl(0)) : undefined;
      if (wkCached) {
        applyWalker(wkCached);
      } else {
        void loadWalker().then((img) => {
          if (!img || H !== win.paintedH || gen !== win.gen) return;
          applyWalker(img);
          kick();
        });
      }
    }
    if (syncReady && win.W > 0 && win.H > 0) {
      const now = performance.now();
      draw(win, (now - t0) / 1000, now);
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
    const tone = mistTones(m.tint ? [m.tint] : scene.sky);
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
    const lifeTick = !win.fore && animated ? Math.floor(tt * 6) : 0;
    const plan: number[] = [bo ? bo[0] : 0, bo ? bo[1] : 0, lifeTick];
    const at: ([number, number] | null)[] = [];
    let mist: [number, number] | null = null;
    let walker: [number, number, number] | null = null;
    scene.pieces.forEach((pc, i) => {
      const off = animated && motion.offset ? motion.offset(st, pc, i, now) : null;
      if (scene.mist && i === scene.mist.before) {
        // a whole-px drift, wrapped on the band's period (W): repaints smoothly on every whole-px step
        mist = [-(Math.floor(tt * MIST_DRIFT) % W), Math.round(scene.mist.y * H) + (off ? off[1] : 0)];
        plan.push(mist[0], mist[1]);
      }
      if (scene.walker && i === scene.walker.before && win.walker) {
        const wk = scene.walker;
        const wo = animated && motion.offset ? motion.offset(st, { kind: "walker", p: {}, fit: wk.fit, x: wk.x, y: wk.y, haze: wk.haze }, -1, now) : null;
        // Smooth 8 fps wade stride: if an intermediate frame is still backfilling, pick the nearest loaded frame
        let fi = 0;
        if (animated && win.walkerFrames) {
          const want = Math.floor(tt * WADE.fps) % WADE.n;
          if (win.walkerFrames[want]) fi = want;
          else {
            const snapped = Math.floor(want / 3) * 3;
            fi = win.walkerFrames[snapped] ? snapped : 0;
          }
        }
        // placed by his feet (the manifest's anchor), gentle breath-stride bob
        walker = [
          Math.round(wk.x * W - Math.round(WADE.ax * win.walkerS) + (animated ? Math.sin(tt * 0.25) * 3 : 0)) + (wo ? wo[0] : 0),
          Math.round(wk.y * H - win.walker.height) + (wo ? wo[1] : 0),
          fi,
        ];
        plan.push(walker[0], walker[1], fi);
      }
      const art = win.art[i];
      if (!art) { at.push(null); plan.push(-1e9); return; }
      const mul = pc.dx || pc.dy
        ? (pc.kind === "op.mistbank" && scene.walker ? (win.walkerS || 1) : pieceScaleMul(pc.scale ?? 1, H))
        : 1;
      const compactPalaceTerrace = !win.fore && H < 240 && !!pc.dx && !!pc.img?.includes("palace-terrace-");
      const effDx = pc.dx ? (compactPalaceTerrace ? pc.dx * 0.78 : pc.dx) : 0;
      const baseX = !win.fore && W < 240 && !scene.walker && pc.x >= 0.65 && (pc.kind === "op.isle" || pc.kind === "op.islet")
        ? 0.60
        : pc.x;
      const phase = pc.seed ?? i;
      let x = baseX * W + (effDx ? effDx * mul : 0) + (pc.sway ? Math.sin(tt * (pc.speed ?? 0.05) * 6.28 + phase) * pc.sway : 0);
      const compactSkyMist = !win.fore && !!scene.walker && H < 240 && W > 260 && pc.kind === "op.mistbank";
      const compactIsleY = !win.fore && H <= 240 && (pc.kind === "op.isle" || pc.kind === "op.islet") && (pc.scale ?? 1) >= 1
        ? Math.min(Math.max(pc.y, 0.28), 0.31)
        : !win.fore && (W < 320 || H <= 210) && pc.kind === "op.pine"
          ? 0.85
          : compactSkyMist
            ? 0.778
            : pc.y;
      const y = compactIsleY * H + (pc.dy ? pc.dy * mul : 0) + (pc.bob ? Math.round(Math.sin(tt * (pc.speed ?? 0.5) * 6.28 + phase * 1.7) * pc.bob) : 0);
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
    const waterY = scene.water ? Math.round(scene.water.y * H) + (bo ? bo[1] : 0) : -1;
    // Rippling mirror-lake reflections of clouds, arch bridge & sky palaces (skip on unseen <0.3ms scroll backdrop!)
    if (win.seen && !win.fore && waterY > 0 && waterY < H) {
      const reflH = H - waterY;
      if (!win.refl || win.refl.width !== W || win.refl.height !== reflH) {
        const rc = document.createElement("canvas");
        rc.width = W;
        rc.height = reflH;
        win.refl = rc;
      }
      const rc = win.refl;
      const rctx = rc.getContext("2d")!;
      rctx.clearRect(0, 0, W, reflH);
      rctx.imageSmoothingEnabled = false;
      rctx.save();
      rctx.scale(1, -0.75);
      rctx.translate(0, -waterY);
      scene.pieces.forEach((pc, i) => {
        if (!pc.reflect || (!pc.clipWater && scene.water && pc.y > scene.water.y + 0.02)) return;
        const art = win.art[i], p = at[i];
        if (art && p) rctx.drawImage(art.img, p[0], p[1]);
      });
      rctx.restore();
      const strips = Math.min(20, Math.max(8, Math.round(reflH / 4)));
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, waterY, W, reflH);
      ctx.clip();
      ctx.globalAlpha = 0.27;
      for (let s = 0; s < strips; s++) {
        const sy = Math.floor((s * reflH) / strips);
        const sh = Math.max(1, Math.floor(((s + 1) * reflH) / strips) - sy);
        const depth = (s + 0.5) / strips;
        const wave = animated ? Math.round(Math.sin(tt * 3.1 + s * 0.72) * (0.8 + depth * 2.4)) : 0;
        ctx.drawImage(rc, 0, sy, W, sh, wave, waterY + sy, W, sh);
      }
      ctx.restore();
    }
    scene.pieces.forEach((pc, i) => {
      // Draw Walker BEFORE mist band, clipped inside the opaque mist heart so his legs dissolve smoothly into the mist
      // with zero severed black ankle stubs below the white mist bar, plus a soft lake reflection underneath.
      if (walker && scene.walker && i === scene.walker.before && win.walker) {
        const fi = walker[2];
        let baked = win.walkerBaked[fi];
        if (!baked) {
          const fr = win.walkerFrames?.[fi];
          if (fr) {
            baked = document.createElement("canvas");
            baked.width = win.walker.width;
            baked.height = win.walker.height;
            bakeWalker(baked, fr, win.walkerS);
            win.walkerBaked[fi] = baked;
          } else {
            baked = win.walker;
          }
        }
        // Clip lower hooves strictly inside the raised billowing mistbank domes using Math.min (0.74 on 0.5x mobile so no 2px ankle dot peeks out)
        const cutFrac = win.walkerS <= 0.5 ? 0.74 : 0.78;
        const mistCutY = mist && scene.mist
          ? Math.min(walker[1] + Math.round(win.walker.height * cutFrac), mist[1] + Math.round(scene.mist.h * H * 0.82))
          : walker[1] + Math.round(win.walker.height * cutFrac);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, W, mistCutY);
        ctx.clip();
        ctx.drawImage(baked, walker[0], walker[1]);
        ctx.restore();
      }
      if (win.seen && mist && scene.mist && i === scene.mist.before) {
        const band = mistBand(win);
        if (band) {
          const ma = scene.mist.alpha;
          if (ma !== undefined) { ctx.save(); ctx.globalAlpha = ma; }
          ctx.drawImage(band, mist[0], mist[1]);
          if (mist[0] < 0) ctx.drawImage(band, mist[0] + band.width, mist[1]);
          if (ma !== undefined) ctx.restore();
        }
      }
      const art = win.art[i], p = at[i];
      if (!art || !p) return;
      // Foreground water floaters (e.g. lotus: !clipWater & y > water.y + 0.02) draw AFTER ripples() with their own local waterline reflection
      if (!win.fore && !pc.clipWater && scene.water && pc.y > scene.water.y + 0.02) return;
      const clipW = !!pc.clipWater && !win.fore && waterY > 0;
      const clipTopY = pc.clipY !== undefined && !win.fore ? Math.round(pc.clipY * H) : -1;
      const hazeAlpha = !!pc.haze && !pc.img;
      if (clipW || clipTopY >= 0 || hazeAlpha) {
        ctx.save();
        if (clipW || clipTopY >= 0) {
          const maxClipY = clipW && clipTopY >= 0 ? Math.min(waterY + 2, clipTopY) : clipW ? waterY + 2 : clipTopY;
          ctx.beginPath();
          ctx.rect(0, 0, W, maxClipY);
          ctx.clip();
        }
        if (hazeAlpha) ctx.globalAlpha = 1 - pc.haze! * 0.5;
      }
      if (art.shadow) ctx.drawImage(art.shadow, p[0] + (art.shDx ?? 2), p[1] + (art.shDy ?? 2));
      ctx.drawImage(art.img, p[0], p[1]);
      if (clipW || clipTopY >= 0 || hazeAlpha) ctx.restore();
    });
    if (!win.fore && waterY > 0) {
      // Restrict shoreline meniscus foam & dark wet contact line strictly to foreground opaque clipWater rock spans (skip distant hazed mountains)
      scene.pieces.forEach((pc, i) => {
        if (!pc.clipWater || (pc.haze ?? 0) >= 0.25) return;
        const art = win.art[i], p = at[i];
        if (!art || !p) return;
        const row = waterY - p[1];
        if (row < 0 || row >= art.img.height) return;
        if (art.contactRow !== row || !art.contactSpans) {
          const spans: [number, number][] = [];
          const g = art.img.getContext("2d", { willReadFrequently: true });
          if (g) {
            const d = g.getImageData(0, row, art.img.width, 1).data;
            let start = -1;
            for (let x = 0; x <= art.img.width; x++) {
              const hit = x < art.img.width && d[x * 4 + 3]! >= 180;
              if (hit && start < 0) start = x;
              else if (!hit && start >= 0) {
                if (x - start >= 3) spans.push([start, x]);
                start = -1;
              }
            }
          }
          art.contactRow = row;
          art.contactSpans = spans;
        }
        const seed = pc.seed ?? i;
        for (const [s0, s1] of art.contactSpans) {
          const sx = p[0] + s0;
          const sw = s1 - s0;
          // Liquid shoreline water-entry collar matching TESU WATER_FS: darkened organic wet-rock tidemark above
          // waterY + broken translucent water-lap ripple glints (zero ruled 1px edge-to-edge white cut!)
          ctx.fillStyle = "rgba(18,44,76,0.34)";
          ctx.fillRect(sx, waterY - 1, sw, 1);
          ctx.fillStyle = "rgba(16,46,82,0.40)";
          ctx.fillRect(sx, waterY, sw, 1);
          ctx.fillStyle = "rgba(24,78,124,0.28)";
          ctx.fillRect(sx, waterY + 1, sw, 1);
          // Organic 1px-stepped upper damp rock shoulder (waterY - 2)
          ctx.fillStyle = "rgba(20,44,72,0.20)";
          for (let rx = 0; rx < sw; rx += 5) {
            if (hash(rx + s0, seed, 5) > 0.32) {
              ctx.fillRect(sx + rx, waterY - 2, Math.min(4, sw - rx), 1);
            }
          }
          // Broken water-lap shoreline glints with subtle gentle horizontal drift
          const lapDrift = animated ? Math.round(Math.sin(tt * 1.6 + seed) * 1) : 0;
          let gx = 0;
          while (gx < sw) {
            const dash = 3 + Math.floor(hash(gx + s0, seed, 13) * 5);
            const gap = 4 + Math.floor(hash(gx + s0, seed, 29) * 6);
            const dx0 = sx + gx + lapDrift;
            const dw = Math.min(dash, sx + sw - dx0);
            if (dw >= 2 && dx0 >= sx - 1) {
              ctx.fillStyle = "rgba(228,249,255,0.46)";
              ctx.fillRect(dx0, waterY, dw, 1);
              if (dw >= 3) {
                ctx.fillStyle = "rgba(182,230,246,0.28)";
                ctx.fillRect(dx0 + 1, waterY + 1, dw - 1, 1);
              }
            }
            gx += dash + gap;
          }
        }
      });
      // Round 80 (S-HUNT-80-02): Soft atmospheric shoreline water-lap collar for distant hazed karsts (0.25 <= haze <= 0.55)
      scene.pieces.forEach((pc, i) => {
        const hz = pc.haze ?? 0;
        if (!pc.clipWater || hz < 0.25 || hz > 0.55) return;
        const art = win.art[i], p = at[i];
        if (!art || !p) return;
        const row = waterY - p[1];
        if (row < 0 || row >= art.img.height) return;
        if (art.contactRow !== row || !art.contactSpans) {
          const spans: [number, number][] = [];
          const g = art.img.getContext("2d", { willReadFrequently: true });
          if (g) {
            const d = g.getImageData(0, row, art.img.width, 1).data;
            let start = -1;
            for (let x = 0; x <= art.img.width; x++) {
              const hit = x < art.img.width && d[x * 4 + 3]! >= 180;
              if (hit && start < 0) start = x;
              else if (!hit && start >= 0) {
                if (x - start >= 3) spans.push([start, x]);
                start = -1;
              }
            }
          }
          art.contactRow = row;
          art.contactSpans = spans;
        }
        for (const [s0, s1] of art.contactSpans) {
          const sx = p[0] + s0, sw = s1 - s0;
          ctx.fillStyle = "rgba(136,178,204,0.28)";
          ctx.fillRect(sx, waterY - 1, sw, 2);
          ctx.fillStyle = "rgba(182,218,236,0.22)";
          ctx.fillRect(sx + 2, waterY + 1, Math.max(0, sw - 4), 1);
        }
      });
    }
    if (scene.water) ripples(win, tt, bo ? bo[1] : 0);
    // Foreground water floaters (e.g. lotus) render AFTER ripples() so white water glints never stripe across opaque leaves,
    // with each floater mirroring cleanly around its own local waterline (p[1] + art.ay) instead of the far horizon waterY.
    if (!win.fore && scene.water && waterY > 0) {
      scene.pieces.forEach((pc, i) => {
        if (pc.clipWater || pc.y <= scene.water!.y + 0.02) return;
        const art = win.art[i], p = at[i];
        if (!art || !p) return;
        if (pc.reflect) {
          const localY = p[1] + art.ay;
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, localY, W, Math.max(0, H - localY));
          ctx.clip();
          ctx.globalAlpha = 0.28;
          ctx.translate(0, localY);
          ctx.scale(1, -0.60);
          ctx.translate(0, -localY);
          ctx.drawImage(art.img, p[0], p[1]);
          ctx.restore();
        }
        if (art.shadow) ctx.drawImage(art.shadow, p[0] + (art.shDx ?? 2), p[1] + (art.shDy ?? 2));
        ctx.drawImage(art.img, p[0], p[1]);
        // On compact wide mobile SCENES.sky headers (H < 240, W > 260, e.g. /projects/, /projects/dexcode/, /404.html),
        // tile flanking walkerMist domes edge-to-edge across 0..W right in the post-ripples pass where op.mistbank draws.
        if (!!scene.walker && H < 240 && W > 260 && pc.kind === "op.mistbank") {
          const step = Math.max(48, Math.round(art.img.width * 0.62));
          if ((pc.dx ?? 0) < 0) {
            for (let fx = p[0] - step; fx + art.img.width > 0; fx -= step) ctx.drawImage(art.img, fx, p[1]);
          } else if ((pc.dx ?? 0) > 80) {
            for (let fx = p[0] + step; fx < W; fx += step) ctx.drawImage(art.img, fx, p[1]);
          }
        }
      });
      // Round 80 (S-HUNT-80-02): Soft atmospheric shoreline water-lap collar for distant hazed karsts (0.25 <= haze <= 0.55)
      scene.pieces.forEach((pc, i) => {
        const hz = pc.haze ?? 0;
        if (!pc.clipWater || hz < 0.25 || hz > 0.55) return;
        const art = win.art[i], p = at[i];
        if (!art || !p) return;
        const row = waterY - p[1];
        if (row < 0 || row >= art.img.height) return;
        if (art.contactRow !== row || !art.contactSpans) {
          const spans: [number, number][] = [];
          const g = art.img.getContext("2d", { willReadFrequently: true });
          if (g) {
            const d = g.getImageData(0, row, art.img.width, 1).data;
            let start = -1;
            for (let x = 0; x <= art.img.width; x++) {
              const hit = x < art.img.width && d[x * 4 + 3]! >= 180;
              if (hit && start < 0) start = x;
              else if (!hit && start >= 0) {
                if (x - start >= 3) spans.push([start, x]);
                start = -1;
              }
            }
          }
          art.contactRow = row;
          art.contactSpans = spans;
        }
        for (const [s0, s1] of art.contactSpans) {
          const sx = p[0] + s0, sw = s1 - s0;
          ctx.fillStyle = "rgba(136,178,204,0.28)";
          ctx.fillRect(sx, waterY - 1, sw, 2);
          ctx.fillStyle = "rgba(182,218,236,0.22)";
          ctx.fillRect(sx + 2, waterY + 1, Math.max(0, sw - 4), 1);
        }
      });
    }
    if (!win.fore) ambientLife(win, tt);
    if (win.seen && !win.edgeless) ctx.drawImage(edge(win), 0, 0);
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

  // Broad painterly sunlit shimmer ribbons + crisp twinkling water glints (~34 fillRects, zero allocations)
  const ripples = (win: Win, t: number, dy: number): void => {
    const { ctx, W, H, scene } = win;
    // (under the mist's opaque body, not on it: the ripples start where the band ends)
    const m = scene.mist;
    const top = Math.max(Math.round(scene.water!.y * H), m ? Math.round((m.y + m.h) * H) : 0) + dy;
    const span = Math.max(1, H - top);
    const frame = Math.floor(t * 6);
    for (let k = 0; k < 24; k++) {
      const f = (k + 0.5) / 24;
      const y = top + Math.round(f * f * span);
      const len = Math.round(W * (0.03 + 0.07 * hash(k * 11, frame % 24)));
      const drift = Math.round((t * (4 + (k % 3) * 2)) % Math.max(1, W));
      const base = Math.round(hash(k * 7 + (frame >> 2), y - dy) * Math.max(1, W - len));
      const x = (base + drift) % Math.max(1, W - len + 1);
      ctx.fillStyle = k % 3 === 0 ? "rgba(244,251,255,0.66)" : "rgba(182,228,244,0.38)";
      ctx.fillRect(x, y, len, 1);
    }
    // Crisp sunlit sparkle glints across the mirror water surface
    for (let g = 0; g < 10; g++) {
      const phase = Math.sin(t * (2.6 + (g % 4) * 0.55) + g * 1.9);
      if (phase < 0.25) continue;
      const f = 0.14 + 0.78 * hash(g, 97, win.index);
      const y = top + Math.round(f * f * span);
      const x = Math.round(((hash(g, 53, win.index) * W) + t * (2 + (g % 3))) % Math.max(1, W - 3));
      const bright = phase > 0.72;
      ctx.fillStyle = bright ? "rgba(255,255,255,0.88)" : "rgba(220,248,255,0.58)";
      ctx.fillRect(x, y, bright ? 3 : 2, 1);
      if (bright && y > top + 1) ctx.fillRect(x + 1, y - 1, 1, 1);
    }
  };

  // Subtle living atmosphere per place: dawn blossom petals (palace), amber twilight fireflies (pine),
  // morning mist petals (door), and sunlit alpine/sky motes (isles, sky, lake). Deterministic, crisp 1-2 art px.
  const ambientLife = (win: Win, t: number): void => {
    const { ctx, W, H, base } = win;
    const isPalace = base === SCENES.palace;
    const isPine = base === SCENES.pine;
    const isDoor = base === SCENES.door;
    const count = W < 220 ? 9 : 16;
    const yCap = base.water ? Math.round(base.water.y * H) : H;
    for (let k = 0; k < count; k++) {
      const sx = hash(k, 17, win.index);
      const sy = hash(k, 41, win.index);
      const sp = 0.7 + hash(k, 73, win.index) * 0.8;
      let x: number, y: number;
      if (isPalace || isDoor) {
        // Gentle drifting blossom petals & sunrise dust across the eaves
        const vx = (isPalace ? 7.5 : 5.5) * sp;
        const vy = (isPalace ? 4.2 : 3.2) * sp;
        x = ((sx * W + t * vx + Math.sin(t * 2.1 + k * 1.4) * 5) % W + W) % W;
        y = ((sy * H + t * vy) % H + H) % H;
        const petal = k % 3 !== 0;
        ctx.fillStyle = petal
          ? (isPalace ? "rgba(255,232,236,0.86)" : "rgba(255,238,242,0.84)")
          : "rgba(255,248,218,0.72)";
        const rx = Math.round(x), ry = Math.round(y);
        ctx.fillRect(rx, ry, petal ? 2 : 1, 1);
        if (petal && ((Math.floor(t * 4) + k) & 1) === 0) ctx.fillRect(rx + 1, ry + 1, 1, 1);
      } else if (isPine) {
        // Warm amber-gold twilight fireflies rising lazily above the dusk cliffs & mist
        const pulse = 0.5 + 0.5 * Math.sin(t * (2.2 + (k % 3) * 0.6) + k * 1.7);
        if (pulse < 0.22) continue;
        x = ((sx * W + Math.sin(t * 0.9 * sp + k * 2.1) * 9 + t * 2.4 * sp) % W + W) % W;
        const bandH = Math.max(24, Math.round(H * 0.65));
        y = H - (((sy * bandH + t * 3.6 * sp) % bandH + bandH) % bandH);
        const rx = Math.round(x), ry = Math.round(y);
        ctx.fillStyle = pulse > 0.7 ? "rgba(255,242,174,0.92)" : "rgba(255,204,126,0.68)";
        ctx.fillRect(rx, ry, pulse > 0.78 ? 2 : 1, 1);
        if (pulse > 0.85) {
          ctx.fillStyle = "rgba(255,222,148,0.34)";
          ctx.fillRect(rx, ry - 1, 1, 1);
          ctx.fillRect(rx, ry + 1, 1, 1);
        }
      } else {
        // Sunlit gorge / sky air-motes floating calmly across open air above the lake
        const vx = 5.2 * sp;
        const vy = 1.6 * sp;
        x = ((sx * W + t * vx + Math.sin(t * 1.4 + k) * 4) % W + W) % W;
        y = ((sy * yCap + t * vy) % Math.max(16, yCap) + yCap) % Math.max(16, yCap);
        const glint = 0.5 + 0.5 * Math.sin(t * 2.5 + k * 2.3);
        ctx.fillStyle = glint > 0.65 ? "rgba(255,253,238,0.84)" : "rgba(226,248,255,0.58)";
        ctx.fillRect(Math.round(x), Math.round(y), glint > 0.8 ? 2 : 1, 1);
      }
    }
  };

  els.forEach((el, index) => {
    const place = SCENES[el.dataset.window as SceneId] ?? SCENES.sky;
    const fore = el.hasAttribute("data-fore");
    const scene = fore ? foreOf(place) : place;
    if (!scene) return;
    const side = el.dataset.side === "l" || el.dataset.side === "r" ? (el.dataset.side as OpenSide) : null;
    const watch = el.dataset.watch === "band" ? (el.closest<HTMLElement>(".band") ?? el) : el;
    const cv = el.querySelector<HTMLCanvasElement>(":scope > canvas") ?? document.createElement("canvas");
    if (!cv.parentElement) el.prepend(cv);
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const band = el.parentElement ?? el;
    const st: WinState = { W: 0, H: 0, index, top: 0, bottom: 0, bandTop: 0, bandBottom: 0, vh: innerHeight, arrived: -1 };
    wins.push({
      el, band, index, cv, ctx, base: scene, scene, W: 0, H: 0, k: 0, paintedH: 0, side, edgeless: fore || el.dataset.edge === "none", fore, watch,
      back: null, edge: null, mist: null, refl: null,
      field: null, over: null, covering: !!motion.cover && animated && !fore, plan: null, art: [],
      walker: null, walkerBaked: [], walkerFrame: -1, walkerS: 1, walkerFrames: null, visible: false, seen: false,
      gen: 0, dirty: true, st,
    });
    // Hide fixed scene canvases while offscreen so Chromium never composites 5 full-viewport layers simultaneously!
    if (el.dataset.watch === "band") cv.style.visibility = "hidden";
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
    if (document.hidden) return;
    const moving = !motion.scrollLinked && !motion.cover && document.documentElement.hasAttribute("data-moving");
    // While actively scrolling, never paint/upload already-drawn canvases (keeps scroll 120-180 FPS with 0 spikes!)
    const live = wins.filter((w) => w.visible);
    if (!live.length) return;
    if (moving) {
      // Never run periodic animation ticks or full-paint unseen bands mid-scroll: unseen windows keep their <0.3ms
      // sky/lake backdrop until scheduleVisibleWake() fires once wheeling pauses (0 blank canvases, 0 Tick-1 LoAF!).
      const needPaint = live.filter((w) => w.plan === null || (w.seen && w.dirty));
      if (needPaint.length) {
        const now = performance.now(), t = (now - t0) / 1000;
        draw(needPaint[0]!, t, now);
        if (needPaint.length > 1) {
          raf = requestAnimationFrame(frame);
          return;
        }
      }
      life();
      return;
    }
    drawLive(false);
    if (busy(live)) raf = requestAnimationFrame(frame);
    else life();
  };
  const life = (): void => {
    if (timer || raf || document.hidden) return;
    if (!animated) return;
    timer = window.setTimeout(() => {
      timer = 0;
      if (document.hidden) return;
      const moving = !motion.scrollLinked && !motion.cover && document.documentElement.hasAttribute("data-moving");
      const live = wins.filter((w) => w.visible);
      if (!live.length) return;
      if (moving) { life(); return; }
      drawLive(false);
      if (busy(live)) raf = requestAnimationFrame(frame);
      else life();
    }, 1000 / motion.fps);
  };
  const kick = (): void => {
    if (raf || document.hidden) return;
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
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      clearTimeout(timer);
      timer = 0;
    } else {
      if (wins.some((w) => w.visible)) kick();
      if (preDrawQueue.size) scheduleFlush();
    }
  });

  // Staggered idle pre-painting: prepare offscreen bands one-per-idle-slice (never mid-scroll!) so scrolling into
  // Downloads -> Gallery -> Donate -> Docs displays pre-rendered GPU canvases with 0 ms CPU spikes.
  const preDrawQueue = new Set<Win>();
  let preDrawPending = false;
  const flushPreDraw = (): void => {
    preDrawPending = false;
    if (document.hidden) return;
    const moving = document.documentElement.hasAttribute("data-moving") || isScrolling(450);
    // Never synchronously draw offscreen 1328x1440 band canvases mid-wheel (visible bands already get <0.3ms
    // backdrop via deferUnseenVisible and stagger-wake cleanly once stationary).
    if (moving) {
      void whenScrollIdle(450).then(scheduleFlush);
      return;
    }
    const next = preDrawQueue.values().next().value as Win | undefined;
    if (!next) return;
    preDrawQueue.delete(next);
    if (!next.visible && next.dirty && next.W > 0 && next.H > 0) {
      const now = performance.now();
      draw(next, (now - t0) / 1000, now);
    }
    if (preDrawQueue.size) scheduleFlush();
  };
  const scheduleFlush = (): void => {
    if (preDrawPending || !preDrawQueue.size) return;
    preDrawPending = true;
    if (typeof requestIdleCallback === "function") requestIdleCallback(flushPreDraw, { timeout: 900 });
    else setTimeout(flushPreDraw, 50);
  };
  const schedulePreDraw = (win: Win): void => {
    preDrawQueue.add(win);
    scheduleFlush();
  };
  const prewarmBand = (win: Win): void => {
    if (!win.seen) {
      win.seen = true;
      const m = measure(win);
      if (m) apply(win, m);
    }
    if (win.plan === null && win.W > 0 && win.H > 0) {
      const now = performance.now();
      draw(win, (now - t0) / 1000, now);
    }
  };
  const bandImgsReady = (win: Win): boolean =>
    win.scene.pieces.every((pc) => !pc.img || imgResolved.has(pc.img))
    && (!win.scene.walker || imgResolved.has(wadeUrl(0)));
  let prewarmScheduled = false;
  const prewarmNext = (): void => {
    prewarmScheduled = false;
    const moving = document.documentElement.hasAttribute("data-moving") || isScrolling(450);
    // (pop-in) the nearest unpainted band first; while the page moves, still the one within two screens (it is about to
    // show), the rest once it is still
    const vh = window.innerHeight;
    const gap = (w: Win): number => { const r = w.watch.getBoundingClientRect(); return r.top > vh ? r.top - vh : r.bottom < 0 ? -r.bottom : 0; };
    const ready = wins.filter((w) => (!w.seen || w.plan === null) && bandImgsReady(w)).sort((a, b) => gap(a) - gap(b));
    const next = ready[0];
    if (!next) return;
    if (moving) {
      void whenScrollIdle(450).then(schedulePrewarm);
      return;
    }
    prewarmBand(next);
    if (wins.some((w) => (!w.seen || w.plan === null) && bandImgsReady(w))) schedulePrewarm();
  };
  const schedulePrewarm = (): void => {
    if (prewarmScheduled) return;
    prewarmScheduled = true;
    if (typeof requestIdleCallback === "function") requestIdleCallback(prewarmNext, { timeout: 1200 });
    else setTimeout(prewarmNext, 120);
  };
  schedulePrewarm();

  let wakeTimer = 0;
  let wakeRaf = 0;
  let wakeLastY = window.scrollY;
  let wakeStillSince = performance.now();
  let wakeCalmFrames = 0;
  let wakeLastRaf = 0;
  const WAKE_STILL_MS = 130;
  const WAKE_CALM_FRAMES = 3;
  const WAKE_MAX_FRAME_MS = 80;
  const noteWakeScroll = (): void => {
    const y = window.scrollY;
    if (y !== wakeLastY) {
      wakeLastY = y;
      wakeStillSince = performance.now();
      wakeCalmFrames = 0;
      wakeLastRaf = 0;
    }
  };
  window.addEventListener("scroll", noteWakeScroll, { passive: true });
  const flushVisibleStaggered = (): void => {
    const todo = wins.filter((w) => w.visible && !w.seen);
    if (!todo.length) return;
    const step = (): void => {
      const w = todo.shift();
      if (!w) return;
      if (w.visible && !w.seen) {
        w.seen = true;
        const m = measure(w);
        if (m) apply(w, m);
        if (w.plan === null || w.dirty) { w.dirty = true; kick(); }
      }
      if (todo.length) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  // Require BOTH >=130ms unchanged scrollY AND >=3 consecutive non-stalled (<=80ms) rAF frames so a single
  // mid-wheel stall never false-triggers a 2K palace-* decode burst while stationary jumps still wake in ~150ms.
  const scheduleVisibleWake = (): void => {
    if (wakeTimer || wakeRaf) return;
    noteWakeScroll();
    const tick = (): void => {
      wakeRaf = 0;
      if (!wins.some((w) => w.visible && !w.seen)) {
        wakeCalmFrames = 0;
        wakeLastRaf = 0;
        return;
      }
      const now = performance.now();
      const dt = wakeLastRaf > 0 ? now - wakeLastRaf : 16;
      wakeLastRaf = now;
      const y = window.scrollY;
      if (y !== wakeLastY) {
        wakeLastY = y;
        wakeStillSince = now;
        wakeCalmFrames = 0;
      } else if (dt > WAKE_MAX_FRAME_MS) {
        wakeCalmFrames = 0;
      } else {
        wakeCalmFrames++;
      }
      if (now - wakeStillSince >= WAKE_STILL_MS && wakeCalmFrames >= WAKE_CALM_FRAMES) {
        wakeCalmFrames = 0;
        wakeLastRaf = 0;
        flushVisibleStaggered();
        return;
      }
      wakeRaf = requestAnimationFrame(tick);
    };
    const left = WAKE_STILL_MS - (performance.now() - wakeStillSince);
    if (left > 32) {
      wakeTimer = window.setTimeout(() => {
        wakeTimer = 0;
        if (!wins.some((w) => w.visible && !w.seen)) return;
        noteWakeScroll();
        wakeLastRaf = performance.now();
        wakeRaf = requestAnimationFrame(tick);
      }, Math.min(left, 90));
    } else {
      wakeLastRaf = performance.now();
      wakeRaf = requestAnimationFrame(tick);
    }
  };
  const deferUnseenVisible = (win: Win): void => {
    if (win.seen) return;
    if (win.W === 0) {
      // Paint instant lightweight sky/lake backdrop (<0.3ms, zero network or 2K downscale) while flying past
      const m = measure(win);
      if (m) {
        apply(win, m);
        if (win.plan === null) {
          const now = performance.now();
          draw(win, (now - t0) / 1000, now);
        }
      }
    }
    // If #projects hero sky assets are already in-flight from prewarmHeroSky() (e.g. direct /#projects arrival),
    // paint as soon as scrollY is stationary (0 mid-scroll LoAF bursts, 0 dead-end drop when moving).
    if (heroWarmPromise && (win.base === SCENES.sky || (win.fore && win.base.entry === "sky"))) {
      void heroWarmPromise.then(() => {
        if (!win.visible || win.seen || !bandImgsReady(win)) return;
        noteWakeScroll();
        if (document.documentElement.hasAttribute("data-moving") || performance.now() - wakeStillSince < WAKE_STILL_MS) {
          scheduleVisibleWake();
          return;
        }
        win.seen = true;
        const m = measure(win);
        if (m) apply(win, m);
        if (win.plan === null || win.dirty) { win.dirty = true; kick(); }
      });
    }
    // Stationary-scrollY wake (>=130ms unchanged scrollY, matching initJetty): immune to background /tesu/ warming
    // or GSAP data-moving stalls while never firing during 85ms-step active wheel bursts.
    scheduleVisibleWake();
  };
  const pendingNear = new Set<Win>();
  let nearFlush = false;
  const scheduleNearFlush = (): void => {
    if (nearFlush) return;
    nearFlush = true;
    void whenScrollIdle(220).then(() => {
      nearFlush = false;
      const todo = [...pendingNear];
      pendingNear.clear();
      const step = (): void => {
        const w = todo.shift();
        if (!w) return;
        if (!w.seen) {
          w.seen = true;
          const m = measure(w);
          if (m) apply(w, m);
        }
        if (todo.length) requestAnimationFrame(step);
      };
      if (todo.length) requestAnimationFrame(step);
    });
  };
  const near = typeof IntersectionObserver === "function"
    ? new IntersectionObserver((entries) => {
      // Defer below-the-fold near (150%) apply/paint while actively wheel-scrolling so coldWheel1080 stays <12ms p95;
      // idle arrivals still pre-paint 1.5 screens ahead with zero pop-in.
      const moving = document.documentElement.hasAttribute("data-moving") || isScrolling(260);
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        for (const win of wins) {
          if (win.watch !== e.target || win.seen) continue;
          if (moving) {
            pendingNear.add(win);
            scheduleNearFlush();
            continue;
          }
          win.seen = true;
          const m = measure(win);
          if (m) apply(win, m);
        }
      }
    }, { rootMargin: "150% 0px" })
    : null;
  const onScreen = typeof IntersectionObserver === "function"
    ? new IntersectionObserver((entries) => {
      const moving = document.documentElement.hasAttribute("data-moving") || isScrolling(220);
      for (const e of entries) {
        for (const win of wins) {
          if (win.watch !== e.target) continue;
          win.visible = e.isIntersecting;
          if (win.el.dataset.watch === "band") {
            if (win.visible) {
              win.cv.style.visibility = "";
            } else if (moving) {
              void whenScrollIdle(260).then(() => { if (!win.visible) win.cv.style.visibility = "hidden"; });
            } else {
              win.cv.style.visibility = "hidden";
            }
          }
          if (win.visible) {
            if (!win.seen) {
              if (moving) {
                deferUnseenVisible(win);
              } else {
                win.seen = true;
                const m = measure(win);
                if (m) apply(win, m);
              }
            }
            if (rasterQueue.some((q) => q.win.visible) || (rasterQueue.length && !moving)) scheduleRaster();
            if (!moving && (win.plan === null || (win.dirty && bandImgsReady(win)))) { win.dirty = true; kick(); }
            else life();
          }
        }
      }
    })
    : null;
  for (const win of wins) {
    if (near && onScreen) { near.observe(win.watch); onScreen.observe(win.watch); }
    else { win.seen = win.visible = true; win.cv.style.visibility = ""; win.covering = false; }
  }
  if (!near) {
    layoutAll();
    kick();
  } else {
    // Paint any already-in-viewport window synchronously on idle startup (0 IO frame delay!), or defer behind
    // <0.3ms backdrop when mounting mid-scroll so active wheel bursts never hit a >12ms LoAF.
    const vh = window.innerHeight;
    const movingStart = document.documentElement.hasAttribute("data-moving") || isScrolling(220);
    for (const win of wins) {
      const r = win.watch.getBoundingClientRect();
      if (r.bottom <= 0 || r.top >= vh) continue;
      win.visible = true;
      if (win.el.dataset.watch === "band") win.cv.style.visibility = "";
      if (!heroWarmPromise && (win.base === SCENES.sky || (win.fore && win.base.entry === "sky"))) prewarmHeroSky();
      if (win.seen) continue;
      if (!movingStart && (bandImgsReady(win) || !isHomeBand)) {
        win.seen = true;
        const m = measure(win);
        if (m) apply(win, m);
      } else {
        deferUnseenVisible(win);
      }
    }
  }

  let resizeT = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeT);
    resizeT = window.setTimeout(() => { layoutAll(); kick(); }, 150);
  });
}
