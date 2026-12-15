// Directional tile prefetch & GPU upload budgeting for continuous scrolling, steep falls,
// ropeway climbs, and warp/door arrivals (pure math so Node unit tests lock every branch).

import type { PlaneId } from "../world/types.ts";

export interface PrefetchMotion {
  moveLeft: boolean;
  moveRight: boolean;
  moveUp: boolean;
  moveDown: boolean;
  /** Steep free-fall / cloud drop (vy > 12 px/tick or active cloudDrop). */
  fastDown: boolean;
  /** Any high-speed movement warranting boosted per-frame tile uploads. */
  fastMove: boolean;
}

export interface TileSpan {
  tx0: number;
  tx1: number;
  ty0: number;
  ty1: number;
}

/**
 * Resolves effective prefetch movement flags from active ride velocity, player body velocity
 * (including cloud-drop acceleration), and camera chase velocity (px/tick).
 */
export function prefetchMotion(
  rideDir: readonly [number, number],
  bodyVx: number,
  bodyVy: number,
  grounded: boolean,
  cloudDrop: boolean,
  cloudSpeed: number,
  camVx = 0,
  camVy = 0,
): PrefetchMotion {
  const pvy = grounded ? 0 : bodyVy + (cloudDrop ? cloudSpeed : 0);
  const pick = (a: number, b: number, c: number): number => {
    let best = a;
    if (Math.abs(b) > Math.abs(best)) best = b;
    if (Math.abs(c) > Math.abs(best)) best = c;
    return best;
  };
  const vx = pick(rideDir[0], bodyVx, camVx);
  const vy = pick(rideDir[1], pvy, camVy);
  const moveLeft = vx < -4;
  const moveRight = vx > 4;
  const moveUp = vy < -4;
  const moveDown = vy > 4 || cloudDrop;
  const fastDown = vy > 12 || cloudDrop;
  return {
    moveLeft,
    moveRight,
    moveUp,
    moveDown,
    fastDown,
    fastMove: moveLeft || moveRight || moveUp || moveDown,
  };
}

/**
 * Plane priority base for on-screen and prefetch tile jobs (lower is painted sooner).
 * `play` and `back`/`front` interleave closely so solid midground cliff walls (e.g. Shiraito)
 * never wait behind outer corner tiles before appearing.
 */
export function planePriority(id: PlaneId): number {
  // Round 80 + Round 84 (W-HUNT-84-02): Keep `play` (0), `back`/`front` (0.5), and horizon `mid`/`far` (0.65)
  // strictly ahead of foreground `near` (1.25) so fast spawn/teleport warps (`46.8 H @ 350ms`) finish every
  // left-edge `tx=-3` horizon/midground tile before `near` competes for worker slots!
  return id === "play" ? 0 : id === "back" || id === "front" ? 0.5 : id === "mid" || id === "far" ? 0.65 : 1.25;
}

/**
 * Computes `[tx, ty, priority]` prefetch requests around the visible tile span.
 * - Downward falls (`vy > 4`) prefetch 2 rows ahead (`ty1+1`, `ty1+2`), matching Silk Line climbs,
 *   and 3 rows ahead (`ty1+3`) during steep cloud drops (`vy > 12 || cloudDrop`).
 * - Horizontal runs/dashes (`|vx| > 4`) prefetch 2 columns ahead in the travel direction.
 */
export function prefetchRequests(
  span: TileSpan,
  planePri: number,
  m: PrefetchMotion,
): [number, number, number][] {
  const { tx0, tx1, ty0, ty1 } = span;
  const out: [number, number, number][] = [];
  for (let tx = tx0 - 1; tx <= tx1 + 1; tx++) {
    out.push([tx, ty0 - 1, planePri + (m.moveUp ? 4 : 20)]);
    out.push([tx, ty1 + 1, planePri + (m.moveDown ? 4 : 20)]);
    if (m.moveUp) out.push([tx, ty0 - 2, planePri + 7]);
    if (m.moveDown) out.push([tx, ty1 + 2, planePri + 7]);
    if (m.fastDown) out.push([tx, ty1 + 3, planePri + 10]);
  }
  if (m.moveRight && m.moveUp) {
    out.push([tx1 + 2, ty0 - 1, planePri + 6], [tx1 + 2, ty0 - 2, planePri + 9]);
  }
  if (m.moveLeft && m.moveUp) {
    out.push([tx0 - 2, ty0 - 1, planePri + 6], [tx0 - 2, ty0 - 2, planePri + 9]);
  }
  if (m.moveRight && m.moveDown) {
    out.push([tx1 + 2, ty1 + 1, planePri + 6], [tx1 + 2, ty1 + 2, planePri + 9]);
  }
  if (m.moveLeft && m.moveDown) {
    out.push([tx0 - 2, ty1 + 1, planePri + 6], [tx0 - 2, ty1 + 2, planePri + 9]);
  }
  for (let ty = ty0; ty <= ty1; ty++) {
    out.push([tx0 - 1, ty, planePri + (m.moveLeft ? 6 : 20)]);
    out.push([tx1 + 1, ty, planePri + (m.moveRight ? 6 : 20)]);
    if (m.moveLeft) out.push([tx0 - 2, ty, planePri + 10]);
    if (m.moveRight) out.push([tx1 + 2, ty, planePri + 10]);
  }
  return out;
}

/** Maximum R8 plate tile GPU uploads drained per frame (64 KB each, ~0.04 ms/upload). */
export function tileUploadCap(loading: boolean, inCut: boolean, riding: boolean, fastMove: boolean): number {
  if (loading || inCut) return 24;
  if (riding || fastMove) return 12;
  return 4;
}
