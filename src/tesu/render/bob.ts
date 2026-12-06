// (r025c) The sky isles' weightless float. Pure, with no imports, so node tests can load it.

/** A sprite's bob: sky-px amplitudes, seconds per cycle, phase in radians. */
export interface Bob {
  ay: number;
  py: number;
  ax?: number;
  px?: number;
  ph?: number;
}

/**
 * The 3D offset [dx, dy] of a bobbing sprite at `time` (s) on a plane of scroll `rate`. The swing
 * is rounded to whole sky px before going back to 3D px, so the art stays on its own pixel grid
 * (and a root and top given the same bob move together, never opening their seam). Reduced
 * motion (`scale` < 1) floats at a quarter of the amplitude.
 */
export function bobOffset(b: Bob, time: number, rate: number, scale = 1): [number, number] {
  const ph = b.ph ?? 0, k = scale < 1 ? 0.25 : 1;
  const sy = Math.round(b.ay * k * Math.sin((2 * Math.PI * time) / b.py + ph));
  const sx = b.ax && b.px ? Math.round(b.ax * k * Math.sin((2 * Math.PI * time) / b.px + ph * 0.7)) : 0;
  return [sx / rate, sy / rate];
}
