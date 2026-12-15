// How every plane lands on the frame for a camera state.
//
// The camera is a real camera in side view. Its zoom z is the play plane's scale. Below 1
// it dollies back: a plane with scroll rate r (its scale at play zoom) then shows at
//   s = 1 / (1/z + 1/r - 1)
// so the play plane shrinks to z while far ranges barely move: the pull-back of the
// opening. Above 1 it is a lens zoom about her feet (the close band). Each plane's art is
// authored at its own density (1 art px = 1 frame px at play zoom); at another zoom it is
// drawn at g = s / r of that, from the nearest authored level at or above g.
//
// Vertically the camera has a horizon (eye level) and puts her feet on an anchor row.
// A point at 3D (x, y) on a plane of scale s lands on frame row (y - eyeY) * s + horizon.

import { ZOOMS } from "../config.ts";

export interface CamState {
  /** World x at the frame's centre column, world y on the anchor row (her feet when framed). */
  cx: number;
  cy: number;
  /** Play plane scale. */
  zoom: number;
  /** Feet row and horizon row, shares of the frame height. */
  anchor: number;
  horizon: number;
  /** Frame size in px. */
  W: number;
  H: number;
}

/**
 * A plane's scale on the frame at camera zoom z. The camera dollies (moves along its axis):
 * the play plane scales by z, a plane at scroll rate r by 1 / (1/z + 1/r - 1), so far planes
 * barely change while she fills or leaves the frame. Planes in front of her (r > 1) use a
 * lens zoom above play zoom instead (a dolly would pass through them).
 */
export function planeScale(rate: number, z: number): number {
  if (z > 1 && rate > 1) return rate * z;
  return 1 / (1 / z + 1 / rate - 1);
}

/** Art scale of a plane at zoom z relative to its play-zoom density. */
export function planeArtScale(rate: number, z: number): number {
  return planeScale(rate, z) / rate;
}

/** Cached planeLevels(rate) for default ZOOMS (eliminates per-plane array/sort allocations in SpriteRenderer.draw). */
const LEVELS_BY_RATE = new Map<number, number[]>();

/** The densities a plane's art exists at, one per authored camera zoom (descending). */
export function planeLevels(rate: number, zooms: readonly number[] = ZOOMS): number[] {
  if (zooms === ZOOMS) {
    const cached = LEVELS_BY_RATE.get(rate);
    if (cached) return cached;
  }
  const out: number[] = [];
  for (const z of zooms) {
    const g = Math.round(planeArtScale(rate, z) * 4096) / 4096;
    if (!out.some((v) => Math.abs(v - g) < 1e-4)) out.push(g);
  }
  out.sort((a, b) => b - a);
  if (zooms === ZOOMS) LEVELS_BY_RATE.set(rate, out);
  return out;
}

/** Smallest level at or above g (the next level up), or the highest when g is beyond them all. */
export function levelFor(levels: readonly number[], g: number): number {
  let pick = levels[0]!;
  for (const l of levels) if (l >= g - 1e-4) pick = l;
  return pick;
}

export interface PlaneXf {
  /** Plane scale (frame px per 3D px). */
  s: number;
  /** Art scale relative to play-zoom density. */
  g: number;
  /** Frame px = art px (level 1) * g + off; offsets are whole px when g is a whole number. */
  offX: number;
  offY: number;
}

/** Eye-level world y for a camera state (the row of the horizon in 3D). */
export function eyeY(c: CamState): number {
  return c.cy - ((c.anchor - c.horizon) * c.H) / c.zoom;
}

/** Zero-allocation plane transform write into `out` (hot render loop helper). */
export function planeXfInto(c: CamState, rate: number, out: PlaneXf): PlaneXf {
  const s = planeScale(rate, c.zoom);
  const eye = eyeY(c);
  const hz = c.horizon * c.H;
  let offX = c.W / 2 - c.cx * s;
  let offY = hz - eye * s;
  if (c.zoom > 1 && rate > 1) {
    // near planes take a lens zoom about her feet, matching the play plane there
    const fx = c.W / 2, fy = c.anchor * c.H;
    const s1 = rate;
    const e1 = c.cy - (c.anchor - c.horizon) * c.H;
    offX = fx + (c.W / 2 - c.cx * s1 - fx) * c.zoom;
    offY = fy + (hz - e1 * s1 - fy) * c.zoom;
  }
  out.s = s;
  out.g = s / rate;
  // Whole-pixel offsets on play/front/near planes (rate >= 1) keep play-plane pan & screenCam integer-locked.
  // On background planes (rate < 1: sky, far, mid, back), keep exact unrounded offX/offY so `-eye * s` and
  // `+def.y * s` cancel exactly during smooth zoom/horizon easing (Round 85 Dex fix: eliminates ±1..2px
  // vertical up-and-down jitter on distant karsts, mountains, clouds & water reflection mirror axes!).
  out.offX = rate >= 1 ? Math.round(offX) : offX;
  out.offY = rate >= 1 ? Math.round(offY) : offY;
  return out;
}

/**
 * The transform of a plane with scroll rate r. Plane art px (level 1) are r * 3D px, so a
 * 3D point (x, y) is art px (r x, r y) and lands on (r x * g + offX, r y * g + offY).
 */
export function planeXf(c: CamState, rate: number): PlaneXf {
  return planeXfInto(c, rate, { s: 0, g: 0, offX: 0, offY: 0 });
}

/** Frame point of a 3D point on a plane. */
export function project(c: CamState, rate: number, x: number, y: number): [number, number] {
  const t = planeXf(c, rate);
  return [x * rate * t.g + t.offX, y * rate * t.g + t.offY];
}

/** 3D point on a plane under a frame point. */
export function unproject(c: CamState, rate: number, fx: number, fy: number): [number, number] {
  const t = planeXf(c, rate);
  return [(fx - t.offX) / (rate * t.g), (fy - t.offY) / (rate * t.g)];
}

/** Shared scratch buffer for zero-allocation `rowOf()` lookups on the hot render loop. */
const ROW_XF: PlaneXf = { s: 1, g: 1, offX: 0, offY: 0 };

/** Frame row of a level surface at world y seen on a plane (the plane's waterline). */
export function rowOf(c: CamState, rate: number, y: number): number {
  const t = planeXfInto(c, rate, ROW_XF);
  return y * rate * t.g + t.offY;
}
