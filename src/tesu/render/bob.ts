// (r025c) The sky isles' weightless float. Pure, with no imports, so node tests can load it.

/** A sprite's bob: sky-px amplitudes, seconds per cycle, phase in radians. */
export interface Bob {
  ay: number;
  py: number;
  ax?: number;
  px?: number;
  ph?: number;
}

/** Shared reduced-motion speed scale (1 normal, 0.25 under prefers-reduced-motion), synced by SpriteRenderer.driftScale. */
let motionScale = 1;
export function getMotionScale(): number {
  return motionScale;
}
export function setMotionScale(scale: number): void {
  motionScale = scale;
}

const PHI_INV = 0.61803398875;

/**
 * The 3D offset [dx, dy] of a bobbing sprite at `time` (s) on a plane of scroll `rate`. The swing
 * is rounded to whole sky px before going back to 3D px, so the art stays on its own pixel grid
 * (and a root and top given the same bob move together, never opening their seam). Reduced
 * motion (`scale` < 1) floats at a quarter of the amplitude.
 *
 * (Round 68) Long-period cloud bobs (`py >= 10` or `px >= 14`) automatically blend a golden-ratio
 * second harmonic (bounded strictly within `[-a, +a]`) so cloud decks drift and billow organically
 * without touching shorter-period sky-isle lockstep bobs (`BELL`/`DRUM`).
 */
export function bobOffset(b: Bob, time: number, rate: number, scale = 1): [number, number] {
  const ph = b.ph ?? 0, k = scale < 1 ? 0.25 : 1;
  const organic = b.py >= 10 || (b.px ?? 0) >= 14;
  const wy = (2 * Math.PI * time) / b.py + ph;
  const yWave = organic ? 0.72 * Math.sin(wy) + 0.28 * Math.sin(wy * PHI_INV + ph * 1.37) : Math.sin(wy);
  const sy = b.ay ? Math.round(b.ay * k * yWave) : 0;
  let sx = 0;
  if (b.ax && b.px) {
    const wx = (2 * Math.PI * time) / b.px + ph * 0.7;
    const xWave = organic ? 0.74 * Math.sin(wx) + 0.26 * Math.sin(wx * PHI_INV + ph * 1.91) : Math.sin(wx);
    sx = Math.round(b.ax * k * xWave);
  }
  return [sx / rate, sy / rate];
}
