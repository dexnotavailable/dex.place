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

const set = (id: string, ...levels: number[]): CloudEntry["sets"] =>
  levels.map((l) => ({ level: l, base: `/tesu/art/fall-px/${id}/l${String(Math.round(l * 100)).padStart(3, "0")}/` }));

export const PIXEL_CLOUDS = {
  "px-tower-l": { what: "great tower", w: 978, h: 1214, ax: 399.08, ay: 1198.99, sets: set("px-tower-l", 1, 0.5) },
  "px-tower-m": { what: "tower", w: 789, h: 979, ax: 323.66, ay: 931, sets: set("px-tower-m", 1, 0.5) },
  "px-tower-s": { what: "drop tower", w: 419, h: 520, ax: 176.26, ay: 508, sets: set("px-tower-s", 1, 0.5) },
  "px-heap": { what: "heap", w: 976, h: 551, ax: 434.37, ay: 515, sets: set("px-heap", 1) },
  "px-puff-l": { what: "puff", w: 418, h: 236, ax: 167.05, ay: 223, sets: set("px-puff-l", 1) },
  "px-puff-m": { what: "puff", w: 315, h: 178, ax: 147.6, ay: 173, sets: set("px-puff-m", 1) },
  "px-puff-s": { what: "small puff", w: 207, h: 117, ax: 98.48, ay: 114, sets: set("px-puff-s", 1) },
  "px-far-m": { what: "far heap", w: 415, h: 176, ax: 186.58, ay: 164, sets: set("px-far-m", 1, 0.5) },
  "px-far-s": { what: "far heap", w: 292, h: 124, ax: 126.81, ay: 117, sets: set("px-far-s", 1, 0.5) },
  "px-st-l": { what: "low stratus, far", w: 922, h: 52, ax: 282, ay: 53, sets: set("px-st-l", 1, 0.5, 0.25) },
  "px-st-m": { what: "low stratus", w: 586, h: 40, ax: 227, ay: 55.71, sets: set("px-st-m", 1, 0.5, 0.25) },
  "px-ci-l": { what: "faint far cirrus", w: 578, h: 55, ax: 108.68, ay: 55, sets: set("px-ci-l", 1, 0.5, 0.25) },
  "px-ci-s": { what: "high cirrus", w: 432, h: 50, ax: 104, ay: 76.67, sets: set("px-ci-s", 1, 0.5, 0.25) },
  "px-deck-l": { what: "deck chunk, long", w: 1294, h: 549, ax: 608.24, ay: 428, sets: set("px-deck-l", 1) },
  "px-deck-m": { what: "deck chunk (the gust's hero crown east of the paper)", w: 1346, h: 571, ax: 592.36, ay: 450, sets: set("px-deck-m", 1) },
  "px-deck-s": { what: "deck chunk (hanging low west of the paper)", w: 849, h: 360, ax: 352, ay: 289.79, sets: set("px-deck-s", 1) },
} as const satisfies Record<string, CloudEntry>;
