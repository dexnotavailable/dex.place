// The mist foot: where a rock mass (op.rock, op.arch) sinks into the valley mist. Two parts, shared
// by every painter with a `fadeY`: the holes clump into ragged, wind-torn shreds (never a fixed dither
// checker, which reads as a screen door), and the rock that is left steps paler and cooler in bands as
// it goes deeper (the layering rule: farther sits paler, cooler, lower in contrast).

import { P, hexOf, rgb } from "../../palette.ts";
import { clamp, vnoise, vnoise1 } from "../../raster.ts";

/** True where the mist has eaten the rock at this fog (0..1): horizontally stretched, clustered
 *  shreds about 6-20 px wide and 2-6 px tall, never single pixels. Level-1 local coords. */
export function mistCut(fog: number, lx: number, ly: number, seed: number): boolean {
  const n = 0.62 * vnoise(lx / 11, ly / 4, seed + 207) + 0.38 * vnoise(lx / 29, ly / 9, seed + 208);
  return clamp((n - 0.25) / 0.5, 0, 1) < fog * 1.25 - 0.25;
}

/** Which haze band a fog value falls in (0 = clear rock). The edges wobble along x, so a band
 *  boundary never runs along a straight row, and tear into the same stretched wisps as the holes,
 *  so no boundary reads as a clean contour. */
export function mistBand(fog: number, lx: number, ly: number, seed: number): 0 | 1 | 2 | 3 {
  const f = fog + 0.12 * (vnoise1(lx / 37, seed + 209) - 0.5) + 0.14 * (vnoise(lx / 17, ly / 5, seed + 210) - 0.5);
  return f < 0.08 ? 0 : f < 0.34 ? 1 : f < 0.6 ? 2 : 3;
}

const lum = (i: number): number => {
  const [r, g, b] = rgb(hexOf(i));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const nearest = (ramp: readonly number[], L: number): number =>
  ramp.reduce((best, v) => (Math.abs(lum(v) - L) < Math.abs(lum(best) - L) ? v : best), ramp[0]!);

/**
 * (loop r017, D08) Vapour, not static: the mist foot of a rock mass as three hard-stepped value
 * bands with no per-pixel dither anywhere. Band 1 (fog < 0.33): the rock a quarter paler; band 2
 * (< 0.66): the rock mixed 55% toward the mist (#f2f7f2); band 3: the mist has the pixel (the
 * mass ends, what lies behind shows). The bands' contour wanders on a slow wave along x, so the
 * foot ends in a soft irregular line, never a straight or sawtooth one. 0 = clear rock.
 */
export function vapourBand(fogAt: (lx: number, ly: number) => number, lx: number, ly: number, fadeH: number, seed: number): 0 | 1 | 2 | 3 {
  // Bounded macro wave + multi-scale horizontally stretched Shanshui mist-bank billows so tall
  // cliffs (e.g. Shiraito Chasm pillars, fadeH = 864px) dissolve into layered horizontal cloud
  // ribbons with ragged wispy edges instead of a giant smooth 1D sine/spline arch.
  const amp = Math.min(fadeH * 0.14, 42);
  const macro = (vnoise1(lx / 140, seed + 311) - 0.5) * amp;
  const scale = Math.min(fadeH, 320);
  const billowY = (
    (vnoise(lx / 78, ly / 16, seed + 312) - 0.5) * 0.22
    + (vnoise(lx / 46, ly / 18, seed + 313) - 0.5) * 0.24
    + (vnoise(lx / 20, ly / 7, seed + 317) - 0.5) * 0.16
    + (vnoise(lx / 10, ly / 4, seed + 319) - 0.5) * 0.08
  ) * scale;
  const f = fogAt(lx, ly + macro + billowY);
  return f <= 0 ? 0 : f < 0.38 ? 1 : f < 0.68 ? 2 : 3;
}

/** (loop r017) Band 2 of `vapourBand`: each rock colour mixed 55% toward the mist #f2f7f2 with its
 *  own contrast halved first (so the face's gullies and buttresses never print through the vapour
 *  as teeth), as the nearest of the haze's own cool whites and greys (cloud, range). */
export const VAPOUR_MIX: Map<number, number> = (() => {
  const out = new Map<number, number>();
  const mist = rgb("#f2f7f2");
  const pool = [...P.cloud, ...P.range];
  const cols = pool.map((v) => [v, rgb(hexOf(v))] as const);
  const mid = rgb(hexOf(P.karst[Math.floor(P.karst.length / 2)]!));
  for (const ramp of [P.karst, P.stone, P.moss, P.earth, P.pine]) {
    for (const v of ramp) {
      const src = rgb(hexOf(v));
      const [r, g, b] = [0, 1, 2].map((i) => (src[i]! + mid[i]!) * 0.5) as [number, number, number];
      const m = [r + (mist[0] - r) * 0.55, g + (mist[1] - g) * 0.55, b + (mist[2] - b) * 0.55];
      let best = pool[0]!, bd = Infinity;
      for (const [i, c] of cols) {
        const d = (c[0] - m[0]!) ** 2 + (c[1] - m[1]!) ** 2 + (c[2] - m[2]!) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
      out.set(v, best);
    }
  }
  return out;
})();

/** Band 1..3 recolours (index MIST_STEP[band - 1]) for every rock material, toward the haze:
 *  1: the same ramp two steps paler (greens go to the far-range blue-grey at that value; the dark
 *  crack accents only lift to range[5], so cracks fade rather than vanish); 2: range[1..3];
 *  3: cloud[2..4]. The step within a band keeps the source's place in its ramp. */
export const MIST_STEP: Map<number, number>[] = (() => {
  const b1 = new Map<number, number>(), b2 = new Map<number, number>(), b3 = new Map<number, number>();
  for (const ramp of [P.karst, P.stone, P.moss, P.earth, P.pine]) {
    const green = ramp === P.moss || ramp === P.pine;
    ramp.forEach((v, i) => {
      const rel = i / (ramp.length - 1);
      const paler = ramp[Math.max(0, i - 2)]!;
      b1.set(v, ramp === P.karst && i >= 7 ? P.range[5]! : green ? nearest(P.range, lum(paler)) : paler);
      b2.set(v, P.range[1 + Math.round(rel * 2)]!);
      b3.set(v, P.cloud[2 + Math.round(rel * 2)]!);
    });
  }
  return [b1, b2, b3];
})();
