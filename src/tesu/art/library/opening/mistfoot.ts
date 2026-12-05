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
