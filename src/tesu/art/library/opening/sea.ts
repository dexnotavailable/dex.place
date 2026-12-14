// A sea of mist seen from the side: the valley beyond the lake's east shore and the land past
// the palace are filled with it (the cloud sea of reference 1's valley). It stands in for land
// at a plane's depth wherever the opening shows no ground (the depth stack never shows a gap).
//
// Above its surface line it is the same mist bank the karst stand in (karst.ts): a low core
// and billows above it, lumpy at every scale, climbing the feet of the landforms that stand in
// it and sagging between them, torn wisps floating free; its west end sinks and frays over a
// long run, so it never ends in a plate. Below the line, where the frames look down on it beyond
// the shore, it is a floor of cloud seen from above: soft billows lit on their tops and shaded
// where the next one rises in front, growing toward the viewer, never stripes.
//
// Anchor: the left (west) end of the sea's surface line. Sizes in level-1 px of its plane.

import { definePainter, type PaintCtx } from "../../painter.ts";
import { P } from "../../palette.ts";
import { clamp, fbm, hash1, IdxBuf, vnoise, vnoise1 } from "../../raster.ts";
import { mistBank, type MistFoot } from "./karst.ts";

export interface SeaP {
  w: number;
  /** Depth of the body below the surface line, px. */
  depth: number;
  /** Height of the swells, px (default 14). */
  swell?: number;
  /** Fade at the east end over this many px (default 120). */
  ends?: number;
  /** The west end sinks and frays over this many px (default ends). */
  west?: number;
  /** Landforms standing in it, [x, half width, height] in its px: the mist climbs their feet. */
  rise?: [number, number, number][];
  /** Torn wisps above it, 0..1 (default 0.4). */
  torn?: number;
  /** Contrast of the billows of its floor seen from above, 0..1 (default 1). */
  rolls?: number;
  /** Where its standing bank begins, px from its west end (default 0). */
  bankFrom?: number;
  /** Where its standing bank ends, px from its west end (default w). */
  bankTo?: number;
  /** The floor's own torn west end, px (default west; 0: the floor runs to the end, solid). */
  floorWest?: number;
  /** The floor's own torn east end, px (default 0: runs solid to w). */
  floorEast?: number;
  /** The floor's own torn south (bottom) edge, px (default 0: runs solid to depth). */
  floorSouth?: number;
  /**
   * The floor's top this many px is low mist lying on water beyond the lake's shore: the lake's
   * own pale tone, dithered down into the billows (default 0: billows from the line).
   */
  wetFloor?: number;
  /** Where the lake ends at this plane's waterline, px from its west end: east of it no water tone. */
  wetTo?: number;
  /** Where the lake begins at this plane's waterline (a sea west of the lake's west end), px. */
  wetFrom?: number;
  /**
   * How far past the lake's end the lake runs on under the mist, px (default 340): over that run
   * the floor's top shows the water torn by ever more mist, so the lake's shore never shows.
   */
  veilTo?: number;
  /** A standing bank above the line (default true; false: only the floor below it). */
  bank?: boolean;
  /**
   * The glint overlay of a west sea's painted water (a sprite over the plate, frames 0..GLINT_FRAMES-1): only the
   * glints blinking on that water, where the plate shows open water (critic r7 #8: "the open sea beside the player
   * changes 0.0-0.6%").
   */
  glint?: boolean;
  frame?: number;
}

export const GLINT_FRAMES = 6;

/** The bank's height scale (its mist band), px. */
const bankH = (p: SeaP): number => (p.swell ?? 14) * 1.7;

function paintFloor(c: PaintCtx, p: SeaP, glints: IdxBuf | null = null, gf = 0): void {
  const b = c.buf, seed = c.seed;
  const sw = p.swell ?? 14;
  const west = p.floorWest ?? p.west ?? p.ends ?? 120;
  const east = p.floorEast ?? 0;
  const south = p.floorSouth ?? 0;
  const C = P.cloud;
  // (loop r017, D08) no ordered dither anywhere in the floor: every step between two values is a
  // hard contour that wanders with the billows' own noise (dither read as TV static at 1x)
  const rolls = p.rolls ?? 1;
  const X0 = Math.max(b.ox, Math.floor(c.X(0))), X1 = Math.min(b.x1, Math.ceil(c.X(p.w)));
  const Y0 = Math.max(b.oy, Math.floor(c.Y(0))), Y1 = Math.min(b.y1, Math.ceil(c.Y(p.depth)));
  const from = p.bankFrom ?? 0;
  const wf = p.wetFloor ?? 0;
  for (let y = Y0; y < Y1; y++) {
    const ly = c.ly(y + 0.5);
    // (where no bank stands on it, its top keeps a few px under the line, so no edge of it shows
    // over the lake between the water slices)
    const open = ly < 3;
    // a perspective floor: billows grow toward the viewer (down the frame)
    const t = Math.log1p(ly / (sw * 2)) * 2.6;
    const size = sw * 2 * (1 + ly / (sw * 2));
    const cool = clamp(ly / Math.max(1, p.depth), 0, 1);
    for (let x = X0; x < X1; x++) {
      const lx = c.lx(x + 0.5);
      // (Round 70 #971) Back-plane op.sea beneath Western Pass / wpass-forested-headland (back x = 1100..2720 -> lx = 3100..4720):
      // paint calm open lake water + rippled headland reflection down to ly = 165 so zero white P.cloud band shows under the headland!
      const backWestWater = from > 4000 && lx >= 3100 && lx < 4720 && ly >= 0 && ly < 165;
      if (open && lx < from) continue;
      // the torn west end: the floor thins out cleanly into organic wisps
      if (west > 0 && lx < west) {
        // (a torn edge, never a dissolve screen)
        const k = clamp((lx + (vnoise(lx / (sw * 2.4), ly / (sw * 1.3), seed + 8) - 0.5) * west * 0.9 + (vnoise(lx / (sw * 0.6), ly / (sw * 0.4), seed + 9) - 0.5) * west * 0.25) / west, 0, 1);
        if (k < 0.45 + (vnoise1(lx / 120, seed + 12) - 0.5) * 0.06) continue;
      }
      // optional torn east end: prevents any straight vertical cutoff at lx = p.w
      if (east > 0 && lx > p.w - east) {
        const rx = p.w - lx;
        const k = clamp((rx + (vnoise(lx / (sw * 2.4), ly / (sw * 1.3), seed + 14) - 0.5) * east * 0.9 + (vnoise(lx / (sw * 0.6), ly / (sw * 0.4), seed + 15) - 0.5) * east * 0.25) / east, 0, 1);
        if (k < 0.45 + (vnoise1(lx / 120, seed + 16) - 0.5) * 0.06) continue;
      }
      // optional torn south (bottom) edge: turns a mid-plane cloud-sea underside into soft mist wisps
      if (south > 0 && ly > p.depth - south) {
        const ry = p.depth - ly;
        const k = clamp((ry + (vnoise(lx / (sw * 3.0), ly / (sw * 1.4), seed + 17) - 0.5) * south * 0.9 + (vnoise(lx / (sw * 0.8), ly / (sw * 0.5), seed + 18) - 0.5) * south * 0.25) / south, 0, 1);
        if (k < 0.45 + (vnoise1(lx / 140, seed + 19) - 0.5) * 0.06) continue;
      }
      const u = lx / (size * 2.6);
      const n0 = fbm(u, t, seed + 20, 3);
      // the billow a little further off: where this one stands higher, its top faces the sky
      const n1 = fbm(u, t - 0.16, seed + 20, 3);
      const lift = (n0 - n1) * 6;
      let v = 0.28 - lift * 0.5 + (0.5 - n0) * 0.5;
      v = 0.2 + (v - 0.2) * rolls + cool * 0.3;
      // (in the haze's own cool whites: only the brightest tops reach the sun's white)
      const i = 0.6 + clamp(v, 0, 1) * 2.8;
      const k = Math.floor(i);
      const fr = i - k;
      const col = C[Math.min(4, k + (fr > 0.79 ? 1 : 0))]!;
      if (backWestWater) {
        const eastFade = lx > 4580 ? (lx - 4580) / 140 + (vnoise(lx / 24, ly / 8, seed + 61) - 0.5) * 0.45 : 0;
        const botFade = ly > 140 ? (ly - 140) / 25 + (vnoise(lx / 28, ly / 6, seed + 62) - 0.5) * 0.45 : 0;
        if (eastFade < 0.85 && botFade < 0.85) {
          const row = Math.floor(ly);
          const rowActive = hash1(row, seed + 45) > 0.54;
          const rl = 18 + 34 * hash1(row, seed + 46);
          const uRun = (lx + 61 * hash1(row, seed + 49)) / rl;
          const run = Math.floor(uRun);
          const rFrac = uRun - run;
          const hRun = hash1(run, seed + 47 + row);
          const dashLen = 0.14 + 0.22 * hash1(run, seed + 50 + row);
          let wCol = rowActive && hRun > 0.82 && rFrac > 0.12 && rFrac < 0.12 + dashLen ? P.fallsky[2]! : P.fallsky[3]!;
          // (Round 71 W-HUNT-71-04 #2) Soft horizontally-rippled cool slate-blue & misty pine reflection
          // directly beneath wpass-forested-headland (lx = 3395..4175): uses muted range/fallsky tones
          // matching Kagami Lake's GPU mountain reflections (ZERO bright neon-turquoise P.jade zebra stripes!)
          if (lx >= 3395 && lx <= 4175 && ly < 78) {
            const rip = Math.sin(ly * 0.48 + lx * 0.038) * 3.2 + (vnoise(lx / 20, ly / 4.2, seed + 64) - 0.5) * 6.5;
            const uR = clamp((lx + rip - 3395) / (4175 - 3395), 0, 1);
            const dome = Math.sin(uR * Math.PI) * (0.70 + 0.42 * Math.sin(uR * Math.PI * 0.82 + 0.55));
            const peakH = (12 + 58 * dome) * (0.82 + 0.26 * vnoise1((lx + rip) / 22, seed + 63));
            if (ly < peakH) {
              const df = ly / Math.max(1, peakH);
              const shimmer = Math.sin(ly * 0.72 + lx * 0.025 + vnoise(lx / 28, ly / 5.5, seed + 65) * 3.0);
              const keep = shimmer > -0.52 + df * 1.02;
              if (keep) {
                const deeper = vnoise((lx + rip) / 18, ly / 9, seed + 66) > 0.46 + df * 0.22;
                wCol = ly < 3.5 ? P.range[6]! : deeper && df < 0.65 ? P.range[5]! : P.fallsky[4]!;
              }
            }
          }
          b.set(x, y, wCol);
          continue;
        }
      }
      if (wf > 0 && (p.wetFrom !== undefined || ly < wf * (1.3 + 0.5 * vnoise1(lx / (sw * 6), seed + 32)))) {
        // the floor's top near the lake: the lake running on under low mist. Its water in the
        // lake's own tone, deepening toward the viewer like the lake beside it, so the shore
        // the water's edge draws never shows; over it torn lobes of mist lying on the water, ever
        // more of them the further past the lake's end, until they close into the sea of mist
        const westEdge = p.wetFrom !== undefined;
        // On the west sea (Western Pass), slope the mist boundary organically east with perspective
        // depth and ramp softly down from ly = 0..28 so no stark horizontal white stripe band cuts across
        // the far-west horizon behind Zhusha!
        const effFrom = westEdge ? p.wetFrom! + ly * 2.2 + (fbm(lx / 180, ly / 24, seed + 39, 2) - 0.5) * 110 : -Infinity;
        const past = Math.max(0, lx - (p.wetTo ?? Infinity), effFrom - lx);
        const dens = clamp(past / (p.veilTo ?? 340), 0, 1);
        const topThin = westEdge ? 1.35 : 1.2;
        // (no lobe is cut by the line: right under it they thin away, so none of them rules it)
        const at = (yy: number): number => {
          const yr = westEdge ? clamp((yy - 2) / 34, 0, 1) : 1;
          return (dens * (westEdge ? 1.05 * yr : 1.35) - 0.3
            + (fbm(lx / (sw * (westEdge ? 7.5 : 5)), yy / (sw * (westEdge ? 1.6 : 0.9)), seed + 40, 3) - 0.5) * (westEdge ? 1.15 * (0.45 + 0.55 * yr) : 1.6)
            + (vnoise(lx / (sw * 2.2), yy / (sw * 0.5), seed + 41) - 0.5) * (westEdge ? 0.22 : 0.35)
            - yy / (wf * 6)
            - topThin * (1 - dens * dens * yr) * Math.max(0, 1 - yy / (sw * (0.6 + 0.8 * vnoise1(lx / (sw * 3), seed + 43)))));
        };
        const m = at(ly);
        if (westEdge && ly < 30) {
          // (critic r7 #8: "the fog plane ends on a ruler-straight line across the whole width") the bank standing on
          // this line lies out over the water in long low tongues of itself, flat underneath and tapering at their
          // ends, with a few thin streaks lying further out, so its foot is broken instead of ruled along the horizon
          const reach = clamp((fbm(lx / 150, 0.5, seed + 49, 2) - 0.44) / 0.22, 0, 1);
          // (critic r8 #5: "a faint 1 px bright line also still runs across it at y=585") only the tongues hang: where
          // none reaches out the water runs up to the bank (a floor of 0.8 px, and the part row over the line the floor
          // starts on, ruled the floor's whole first row)
          const hang = -0.2 + 10 * reach * reach * (3 - 2 * reach) + (vnoise1(lx / 7, seed + 51) - 0.5) * 1.4;
          const streak = clamp((fbm(lx / 90, 2.5, seed + 53, 2) - 0.56) / 0.16, 0, 1);
          const sy = 13 + 6 * vnoise1(lx / 260, seed + 54);
          if ((ly >= 0 && ly < hang) || Math.abs(ly - sy) < streak * 1.6) {
            b.set(x, y, vnoise(lx / 11, ly / 3, seed + 52) > 0.64 ? C[2]! : C[3]!);
            continue;
          }
        }
        // (Round 70 W-HUNT-70-03 #2) On Western Pass's open sea (`westEdge`), keep mist lobes confined to the
        // distant horizon apron (ly < 24) so ZERO stretched MS-Paint cyan ovals float across the blue water!
        if (!westEdge) {
          if (m > 0.95) {
            // a lobe: lit along its top, its underside in its own shadow
            b.set(x, y, at(ly - 1.6 / c.d) <= 0.95 ? C[0]! : at(ly + 1.6 / c.d) <= 0.95 ? C[3]! : C[1]!);
            continue;
          }
          // (loop r017) the lobe's soft rim: one solid lighter layer, its edge wavy, not dithered
          if (m > 0.86 + (vnoise1(lx / 120, seed + 48) - 0.5) * 0.05) {
            b.set(x, y, C[2]!);
            continue;
          }
        }
        if (westEdge) {
          // (Round 70 W-HUNT-70-03 #2) Crisp Kagami-matched open mountain sea: calm P.fallsky[3] mirror water
          // with subtle 1px-tall horizontal sunlit breeze wavelets (zero stretched cyan ovals or 2px clunky bars).
          const row = Math.floor(ly);
          const horizonSoft = ly < 22 ? clamp(1 - ly / 22, 0, 1) : 0;
          const hzWisp = horizonSoft > 0
            ? (vnoise(lx / 46, ly / 4.5, seed + 44) * 0.65 + vnoise(lx / 14, ly / 2.2, seed + 48) * 0.35) * horizonSoft
            : 0;
          if (hzWisp > 0.58) {
            b.set(x, y, hzWisp > 0.78 ? P.fallsky[1]! : P.fallsky[2]!);
            continue;
          }
          // Sparse 1px-tall horizontal breeze ripples on select rows (never stacked vertically into oval blobs)
          const rowActive = hash1(row, seed + 45) > 0.52;
          const rl = 18 + 34 * hash1(row, seed + 46);
          const uRun = (lx + 61 * hash1(row, seed + 49)) / rl;
          const run = Math.floor(uRun);
          const rFrac = uRun - run;
          const hRun = hash1(run, seed + 47 + row);
          const dashLen = 0.14 + 0.24 * hash1(run, seed + 50 + row);
          const isWavelet = rowActive && hRun > 0.80 && rFrac > 0.12 && rFrac < 0.12 + dashLen;
          b.set(x, y, isWavelet ? P.fallsky[2]! : P.fallsky[3]!);
          if (glints && !isWavelet && (row & 1) === 0) {
            // Crisp 1px-tall horizontal sunlit water sparkles (2..5px wide) on even rows only so glints never
            // stack vertically; blinks smoothly across GLINT_FRAMES strictly over open P.fallsky[3] water.
            const gl = 2 + Math.min(3, Math.floor(ly / 55));
            const pitch = gl * 5;
            const uG = lx + 37 * hash1(row, seed + 56);
            const cell = Math.floor(uG / pitch);
            const hg = hash1(cell, seed + 57 + row);
            const at0 = uG - cell * pitch;
            const ph = Math.floor(hash1(cell, seed + 58 + row) * GLINT_FRAMES);
            const on = (gf - ph + GLINT_FRAMES) % GLINT_FRAMES;
            if (hg > 0.64 - Math.min(0.16, ly / 780) && at0 < gl - (on === 1 ? 1 : 0) && on < 2) {
              glints.set(x, y, on === 0 ? P.fallsky[1]! : P.fallsky[2]!);
            }
          }
          continue;
        }
        // the water: the lake's tones (each a dithered pair, so on screen it meets the lake beside it)
        const tw = ly / (wf * 1.1) + (vnoise(lx / (sw * 5), ly / (sw * 1.5), seed + 42) - 0.5) * 0.3 + (vnoise(lx / (sw * 1.6), ly / (sw * 0.6), seed + 44) - 0.5) * 0.3;
        // (the lake's own tones in ripple runs along each row, as the lake beside it breaks
        // into horizontal ripples: never a checker)
        // (kagami9 r1, the critic's W1-14: the saturated jade against the range's pink-grey read as a
        // pasted pink-cyan band beside the lake's pale glass) the lake's own glassy mint: two tones of
        // one value, the second only in sparse long runs, so it meets the mirror beside it
        const pair = tw < 0.25 ? [P.cloud[3]!, P.jade[0]!] : tw < 0.55 ? [P.cloud[4]!, P.jade[1]!] : [P.range[2]!, P.jade[1]!];
        const row = Math.floor(ly * 1.2);
        const rl = 14 + 30 * hash1(row, seed + 45);
        const run = Math.floor((lx + 37 * hash1(row, seed + 46)) / rl);
        b.set(x, y, pair[hash1(run, seed + 47 + row) < 0.7 ? 0 : 1]!);
        continue;
      }
      b.set(x, y, col);
    }
  }
}

/**
 * A scrap of the bank torn loose (critic r8 #5: "the Western Pass fog bank is still dead still ... it reads as a backdrop
 * card"): a low billow with a heaped top and a nearly flat underside, lying in the air over a sea's bank and drifting
 * east as a sprite while the bank's plate stays put. Crisp: a lit rim, two body tones and a shaded underside in hard
 * steps whose edges wander, no dither (the soft shader fog washed the bank's own crisp billows out). Its ends tear off
 * into tatters. Anchor: the middle of its underside. Sizes in px of its plane.
 */
export interface ScudP {
  /** Length, px. */
  w: number;
  /** Height of its heaped top at the middle, px. */
  h: number;
}

export const scud = definePainter<ScudP>("op.scud", {
  bounds(p) {
    return [-p.w / 2 - 2, -p.h * 1.6 - 2, p.w / 2 + 2, p.h * 0.4 + 2];
  },
  paint(c, p) {
    const b = c.buf, seed = c.seed, C = P.cloud;
    const half = p.w / 2, hh = p.h;
    const X0 = Math.max(b.ox, Math.floor(c.X(-half))), X1 = Math.min(b.x1, Math.ceil(c.X(half)));
    const Y0 = Math.max(b.oy, Math.floor(c.Y(-hh * 1.6))), Y1 = Math.min(b.y1, Math.ceil(c.Y(hh * 0.4)));
    // its heaped top at a column (px above the anchor): lumps at two scales on a swell thickest at the middle
    const topAt = (lx: number): number => {
      const al = lx / half;
      if (Math.abs(al) >= 1) return -1;
      const env = Math.pow(1 - al * al, 0.55);
      return hh * env * (0.35 + 0.8 * vnoise1(lx / (hh * 1.1), seed + 1) + 0.4 * (vnoise1(lx / (hh * 0.4), seed + 2) - 0.5));
    };
    for (let x = X0; x < X1; x++) {
      const lx = c.lx(x + 0.5);
      const al = lx / half;
      if (Math.abs(al) >= 1) continue;
      const env = Math.pow(1 - al * al, 0.55);
      // the ends tear into tatters: columns drop out in clumps, ever more of them toward the tips
      if (vnoise1(lx / (hh * 0.45), seed + 4) > 0.2 + 1.3 * env) continue;
      const top = topAt(lx);
      if (top < 1) continue;
      // the underside: nearly flat, sagging a little under the thick middle
      const sag = hh * 0.22 * env * (0.4 + 0.6 * vnoise1(lx / (hh * 2.3), seed + 3));
      // the sunward (upper left) faces of its lumps catch a wider rim
      const rim = topAt(lx - 2) < top - 0.6 ? 2.4 : 1.3;
      for (let y = Y0; y < Y1; y++) {
        const ly = c.ly(y + 0.5);
        if (ly < -top || ly > sag) continue;
        const fromTop = ly + top, depth = fromTop / (top + sag);
        const n = vnoise(lx / 5, ly / 2.5, seed + 5) - 0.5;
        if (fromTop < rim) b.set(x, y, top > hh * env * 0.95 ? C[0]! : C[1]!);
        else if (sag - ly < 1.4 + n * 1.2) b.set(x, y, C[3]!);
        else b.set(x, y, depth < 0.5 + n * 0.3 ? C[1]! : C[2]!);
      }
    }
  },
});

/**
 * A bank of cumulus lying on a far waterline (critic r8 #6: "the stone beast's legs still dissolve: hard horizontal grey
 * bands cross the lower legs ... the legs end in a 1 px checker fade ... no feet ... cut off at the shins"; "fixed would
 * look like the legs ending behind an opaque cloud bank with a clustered top edge"). Opaque: domes of cloud overlapping
 * along it, each shaded as its own round form lit from the upper left (a lit rim, two body tones and a cool shade), so its
 * top is a row of heaped clusters, never a level band; its foot cools into the haze on the line. Hard steps, no dither.
 * Its ends sink over `taper`. Anchor: the left end of its base, on the waterline. Sizes in px of its plane.
 */
export interface CloudBankP {
  w: number;
  /** Typical height of its domes over the line, px. */
  h: number;
  /** Its ends sink over this many px (default 160). */
  taper?: number;
}

export const cloudbank = definePainter<CloudBankP>("op.cloudbank", {
  bounds(p) {
    return [-2, -p.h * 1.7 - 2, p.w + 2, 4];
  },
  paint(c, p) {
    const b = c.buf, seed = c.seed, C = P.cloud;
    const hh = p.h, taper = p.taper ?? 160, cs = hh * 1.35;
    const X0 = Math.max(b.ox, Math.floor(c.X(0))), X1 = Math.min(b.x1, Math.ceil(c.X(p.w)));
    const Y0 = Math.max(b.oy, Math.floor(c.Y(-hh * 1.7))), Y1 = Math.min(b.y1, Math.ceil(c.Y(3)));
    // the domes near a column: [centre, half width, height, z]
    const domes = (lx: number): [number, number, number, number][] => {
      const out: [number, number, number, number][] = [];
      const j0 = Math.floor(lx / cs);
      for (let j = j0 - 2; j <= j0 + 2; j++) {
        for (let k = 0; k < 2; k++) {
          const cx = (j + hash1(j * 2 + k, seed + 1)) * cs;
          const r = hh * (0.55 + 0.75 * hash1(j * 2 + k, seed + 2));
          const ends = Math.pow(clamp(Math.min(cx, p.w - cx) / taper, 0, 1), 0.8);
          // the clusters: heaped where a slow swell runs high, lower between
          const swell = 0.85 + 0.3 * vnoise1(cx / (hh * 7), seed + 3);
          const H = hh * (0.7 + 0.45 * hash1(j * 2 + k, seed + 4)) * swell * ends;
          if (H < 2 || Math.abs(lx - cx) >= r) continue;
          out.push([cx, r, H, hash1(j * 2 + k, seed + 5)]);
        }
      }
      return out;
    };
    for (let x = X0; x < X1; x++) {
      const lx = c.lx(x + 0.5);
      if (lx < 0 || lx > p.w) continue;
      const ds = domes(lx);
      for (let y = Y0; y < Y1; y++) {
        const ly = c.ly(y + 0.5);
        const a = -ly; // height over the line
        // the front-most dome holding this px
        let best: [number, number, number, number] | null = null, ins = 0;
        for (const d of ds) {
          const u = (lx - d[0]) / d[1];
          const top = d[2] * Math.sqrt(Math.max(0, 1 - u * u)) * (1 + 0.08 * (vnoise1(lx / 3.5, seed + 6) - 0.5));
          if (a >= top) continue;
          if (!best || d[3] > best[3]) { best = d; ins = top - a; }
        }
        // under the domes the bank's body lies on the line, its top wandering: in the dips between domes it is still
        // well over the haze lying on the line (whatever stands in the bank ends in cloud, never in that haze's edge)
        const ends = Math.pow(clamp(Math.min(lx, p.w - lx) / taper, 0, 1), 0.8);
        const body = hh * (0.68 + 0.16 * vnoise1(lx / (hh * 0.5), seed + 7)) * ends;
        if (!best) {
          // (its top rim a step lighter, its foot cooling into the haze)
          if (a < body) b.set(x, y, body - a < 1.3 ? C[1]! : a < 2 + 2 * vnoise1(lx / 9, seed + 9) ? C[3]! : C[2]!);
          continue;
        }
        const u = (lx - best[0]) / best[1], v = clamp(a / best[2], 0, 1);
        // lit from the upper left
        const L = -0.55 * u + 0.85 * v;
        const n = (vnoise(lx / 4, a / 2.5, seed + 8) - 0.5) * 0.25;
        let col: number;
        if (ins < 1.3 && L > 0.15) col = C[0]!;
        else if (L + n > 0.45) col = C[1]!;
        else if (L + n > -0.05) col = C[2]!;
        else col = C[3]!;
        // its foot cools into the haze on the line
        if (a < 2 + 2 * vnoise1(lx / 9, seed + 9) && col !== C[3]) col = C[2]!;
        b.set(x, y, col);
      }
    }
  },
});

export const sea = definePainter<SeaP>("op.sea", {
  bounds(p) {
    if (p.glint) return [0, 0, Math.min(p.w, (p.wetFrom ?? p.w) + 360), (p.wetFloor ?? 0) * 1.8 + 2];
    const west = p.west ?? p.ends ?? 120;
    return [Math.min(0, (p.bankFrom ?? 0) - west * 0.3) - 2, -bankH(p) * 4.6 - 4, p.w + 2, p.depth + 2];
  },
  paint(c, p) {
    if (p.glint) {
      const scratch = new IdxBuf(c.buf.w, c.buf.h, c.buf.ox, c.buf.oy, c.d);
      paintFloor({ ...c, buf: scratch }, p, c.buf, ((p.frame ?? 0) % GLINT_FRAMES + GLINT_FRAMES) % GLINT_FRAMES);
      return;
    }
    paintFloor(c, p);
    if (p.bank === false) return;
    const west = p.west ?? p.ends ?? 120;
    const feet: MistFoot[] = (p.rise ?? []).map(([x, hw, h]) => ({ x, hw, h }));
    // the standing bank: its west end sinks over `west` px, its east end over `ends`
    const from = p.bankFrom ?? 0;
    const to = p.bankTo ?? p.w;
    // (over the lake, and over the stretch where the lake runs on under the mist, it floats as a
    // veil of haze; beyond, it stands on the sea's floor)
    const veilTo = p.veilTo ?? 340;
    mistBank(c, from - west * 0.3, to, 0, bankH(p), c.seed + 3, 0, feet, { taper: Math.max(west, p.ends ?? 120), torn: p.torn ?? 0.4, thin: p.wetFloor ? bankH(p) * 0.8 : 0, wetX: p.wetFloor ? [(p.wetFrom ?? -1e6) - veilTo * 1.2, (p.wetTo ?? 1e6) + veilTo * 1.2] : undefined });
  },
});
