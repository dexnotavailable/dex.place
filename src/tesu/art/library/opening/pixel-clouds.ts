// The fall's clouds, hand-pixelled (round 019b, the judge's D01-D03): the same brush as the world's cumulus
// (public/tesu/art/cloud-main, cloud-east; kagami-backdrop.ts), so the opening falls through the TESU world's own cloud
// family from T=0, not the 3D-rendered library (cloud-library.ts, which the site's sky still uses). Six pieces of art
// (a tower, a heap, a far bank, a deck, low stratus, high cirrus), each processed to the cloud palette at every level
// in its own run from the raw (never a processed sprite resampled). Same shape as the library's entries: level-1 size
// and anchor (the base's middle, at the share of the box the replaced library cloud had, so each base lands where it
// did). One sun, upper left: never flip one.
//
// Levels: the fall's camera never goes under zoom 1, and from zoom 1.9 the far, mid and back planes draw on 2 px art
// cells, so the far and mid pieces carry a half-density set (one art px per cell there) and the back plane's level 1
// (g / 2 ~ 0.93); the streaks a quarter set too. Their placements ask for the nearest set (`p.native`, sprites.ts).
// (No large far heap: r019b's depth check, D03, took each a row smaller.)
// The stratus and cirrus are flat colour steps only, no dither (a dithered thin band reads as scanlines), and no
// column of theirs changes between cloud and sky within 3 art px (a hand patch after processing: the short gaps
// filled, the short slivers dropped), so on the 2 px cells no streak shows more than one flip in 6 rows.

import type { CloudEntry } from "./cloud-library.ts";

const single = (id: string): CloudEntry["sets"] => [{ level: 1, base: `/art/parts/${id}/` }];
const ladder = (id: string, ...levels: number[]): CloudEntry["sets"] =>
  levels.map((l) => ({ level: l, base: `/art/parts/${id}/l${String(Math.round(l * 100)).padStart(3, "0")}/` }));

export const PIXEL_CLOUDS = {
  "px-tower-l": { what: "great tower", w: 896, h: 1200, ax: 367.36, ay: 1182.0, sets: ladder("sky-fall-tower-l", 1, 0.5) },
  "px-tower-m": { what: "tower", w: 667, h: 865, ax: 293.48, ay: 826.07, sets: ladder("sky-fall-tower-m", 1, 0.5) },
  "px-tower-s": { what: "drop tower", w: 358, h: 463, ax: 157.52, ay: 451.43, sets: ladder("sky-fall-tower-s", 1, 0.5) },
  "px-heap": { what: "heap", w: 927, h: 421, ax: 417.15, ay: 393.64, sets: single("sky-fall-heap") },
  "px-puff-l": { what: "puff", w: 405, h: 205, ax: 170.1, ay: 193.72, sets: single("sky-fall-puff-l") },
  "px-puff-m": { what: "puff", w: 300, h: 151, ax: 135.0, ay: 145.72, sets: single("sky-fall-puff-m") },
  "px-puff-s": { what: "small puff", w: 199, h: 100, ax: 93.53, ay: 96.5, sets: single("sky-fall-puff-s") },
  "px-far-m": { what: "far heap", w: 419, h: 144, ax: 188.55, ay: 134.64, sets: ladder("sky-fall-far-m", 1, 0.5) },
  "px-far-s": { what: "far heap", w: 294, h: 108, ax: 129.36, ay: 102.06, sets: ladder("sky-fall-far-s", 1, 0.5) },
  "px-far-w": { what: "far rolling crest", w: 324, h: 109, ax: 162.0, ay: 98.1, sets: ladder("sky-fall-far-w", 1, 0.5) },
  "px-st-l": { what: "low stratus, far", w: 470, h: 125, ax: 211.5, ay: 115.0, sets: ladder("sky-fall-stratus-l", 1, 0.5, 0.25) },
  "px-st-m": { what: "low stratus", w: 423, h: 99, ax: 190.35, ay: 91.08, sets: ladder("sky-fall-stratus-m", 1, 0.5, 0.25) },
  "px-st-w": { what: "slender windswept stratus ribbon", w: 385, h: 51, ax: 200.2, ay: 45.9, sets: ladder("sky-fall-stratus-w", 1, 0.5, 0.25) },
  "px-ci-l": { what: "faint far cirrus", w: 469, h: 185, ax: 178.22, ay: 162.8, sets: ladder("sky-fall-cirrus-l", 1, 0.5, 0.25) },
  "px-ci-s": { what: "high cirrus", w: 363, h: 130, ax: 152.46, ay: 114.4, sets: ladder("sky-fall-cirrus-s", 1, 0.5, 0.25) },
  "px-ci-w": { what: "brushed zenith cirrus veil", w: 343, h: 129, ax: 164.64, ay: 109.65, sets: ladder("sky-fall-cirrus-w", 1, 0.5, 0.25) },
  "px-ci-f": { what: "undulating S-curved feather cirrus", w: 376, h: 107, ax: 180.48, ay: 90.95, sets: ladder("sky-fall-cirrus-f", 1, 0.5, 0.25) },
  "px-deck-l": { what: "deck chunk, long", w: 1093, h: 450, ax: 513.71, ay: 360.0, sets: single("sky-fall-deck-l") },
  "px-deck-m": { what: "deck chunk (the gust's hero crown east of the paper)", w: 1058, h: 522, ax: 476.1, ay: 417.6, sets: single("sky-fall-deck-m") },
  "px-deck-s": { what: "deck chunk (hanging low west of the paper)", w: 726, h: 298, ax: 319.44, ay: 244.36, sets: single("sky-fall-deck-s") },
} as const satisfies Record<string, CloudEntry>;
