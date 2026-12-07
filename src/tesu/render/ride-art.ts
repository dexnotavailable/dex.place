// Crisp 1:1 pixel-art ride effects (Round 14 G3):
// - Animated white-jade rushing water ribbon flowing inside the Yuemen bamboo/cedar flume trough
//   (`wy - 2 .. wy + 2`, synced 0px flush with @palace's upgraded `yuemen.flume` U-trough!).
// - Lively heel bow-wave foam, churning whitewater wake, and ballistic pixel spray droplets
//   trailing behind Zhusha's boots as she surfs the flume chute.

import type { RGB } from "../../lab/engine/renderer.ts";
import type { WorldRenderer } from "../../world/render/renderer.ts";
import { rgb } from "../art/palette.ts";
import { planeXf, type CamState } from "./view.ts";

// Exact Tesu P.jade / P.cloud palette steps for 1:1 visual harmony with world water & foam
const FOAM_BRIGHT: RGB = rgb("#ffffff"); // P.cloud[0]
const FOAM_LIGHT: RGB = rgb("#dbf2eb");  // P.jade[0]
const JADE_PALE: RGB = rgb("#b0e2d4");   // P.jade[1]
const JADE_MID: RGB = rgb("#83ccbf");    // P.jade[2]
const JADE_DEEP: RGB = rgb("#5ab2a7");   // P.jade[3]

const hash01 = (n: number): number => {
  let x = (n | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
};

/**
 * Draws the animated 1:1 pixel-art rushing white-jade water ribbon inside the visible portion of
 * the flume trough (`pts`: world-space polyline `FLUME_PTS`), sitting cleanly at `wy - 2 .. wy + 2`
 * behind Zhusha's boots.
 */
export function drawFlumeRibbon(
  r: WorldRenderer,
  cam: CamState,
  pts: readonly number[],
  time: number,
  reduced: boolean,
): void {
  if (pts.length < 4) return;
  const xf = planeXf(cam, 1);
  const pad = 48 / Math.max(0.25, xf.s);
  const vx0 = -xf.offX / xf.s - pad;
  const vx1 = (cam.W - xf.offX) / xf.s + pad;
  const vy0 = -xf.offY / xf.s - pad;
  const vy1 = (cam.H - xf.offY) / xf.s + pad;

  const rate = reduced ? 0.25 : 1;
  let accum = 0;

  for (let i = 2; i < pts.length; i += 2) {
    const ax = pts[i - 2]!, ay = pts[i - 1]!, bx = pts[i]!, by = pts[i + 1]!;
    const dx = bx - ax, dy = by - ay;
    const len = Math.hypot(dx, dy);
    if (len < 1) continue;
    const segStart = accum;
    accum += len;

    const minX = Math.min(ax, bx), maxX = Math.max(ax, bx);
    const minY = Math.min(ay, by), maxY = Math.max(ay, by);
    if (maxX < vx0 || minX > vx1 || maxY < vy0 || minY > vy1) continue;

    // Trim final segment cleanly at the receiving stone cistern mouth (matching yuemen.flume lxEnd - 2)
    const isLast = i === pts.length - 2;
    const slope = Math.max(0, dy) / Math.max(1, Math.abs(dx));
    const steep = slope > 0.35;
    const flowSpeed = (steep ? 340 : 210) * rate;
    const step = steep ? 3 : 4;
    const steps = Math.max(2, Math.ceil(len / step));
    // Normal-compensated vertical ribbon thickness so steep chutes keep solid rushing water volume
    const thick = steep ? 4 : 3;

    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const wx = ax + dx * t;
      const wy = ay + dy * t;
      if (isLast && wx > bx - 2) continue;
      if (wx < vx0 || wx > vx1 || wy < vy0 || wy > vy1) continue;

      const dist = segStart + len * t;
      const flow = dist - time * flowSpeed;
      const cell = Math.floor(flow / 6);
      const bandPhase = (((flow % 26) + 26) % 26) / 26;

      // 1. Continuous solid 1:1 turquoise-jade water body seated flush on the inner cedar trough floor (wy - 2 .. wy + 2)
      const bodyCol = bandPhase < 0.38 ? JADE_PALE : bandPhase < 0.74 ? JADE_MID : JADE_DEEP;
      r.rect(wx - 2, wy - 2, step + 1, thick, bodyCol, 1, 1, false);

      // 2. Racing sunlit foam crest streaks shimmering along the top lip of the stream
      const crestPhase = (((flow * 1.35 + (steep ? 7 : 0)) % 34) + 34) % 34;
      if (crestPhase < (steep ? 13 : 8)) {
        const bright = crestPhase < (steep ? 6 : 3);
        r.rect(wx - 1, wy - 2, step, bright ? 2 : 1, bright ? FOAM_BRIGHT : FOAM_LIGHT, 1, 1, false);
      }

      // 3. Subtle whitewater turbulence flecks where a steep drop begins or elbows sharply
      if (steep && k % 3 === 0) {
        const h = hash01(cell * 31 + i * 17);
        if (h > 0.64) {
          const lift = 2 + Math.floor(h * 5);
          r.rect(wx, wy - lift, 2, 1, h > 0.84 ? FOAM_BRIGHT : FOAM_LIGHT, 1, 1, false);
        }
      }
    }

    // Extra splash plume at steep bend elbows (where a flatter run pitches into a steep drop)
    if (i >= 4 && steep) {
      const pax = pts[i - 4]!, pay = pts[i - 3]!;
      const prevSlope = Math.max(0, ay - pay) / Math.max(1, Math.abs(ax - pax));
      if (prevSlope < 0.25 && ax >= vx0 && ax <= vx1 && ay >= vy0 && ay <= vy1) {
        for (let s = 0; s < 5; s++) {
          const ph = ((time * (reduced ? 0.6 : 2.4) + s * 0.21) % 1);
          if (ph > 0.88) continue;
          const dirX = Math.sign(ax - pax) || -1;
          const sx = ax + dirX * (2 + ph * 16);
          const sy = ay - 3 - Math.sin(ph * Math.PI) * (7 + (s % 3) * 3) + ph * 5;
          r.rect(sx, sy, ph < 0.5 ? 2 : 1, ph < 0.5 ? 2 : 1, s % 2 === 0 ? FOAM_BRIGHT : FOAM_LIGHT, 1, 1, false);
        }
      }
    }
  }
}

/**
 * Draws Zhusha's flume heel bow-wave foam, churning white-jade wake ribbon, and arcing pixel
 * spray droplets trailing behind her boots (called in `actorsPass("front")` during Flume rides).
 */
export function drawFlumeWake(
  r: WorldRenderer,
  x: number,
  y: number,
  vx: number,
  vy: number,
  slope: number,
  time: number,
  reduced: boolean,
): void {
  const spd = Math.hypot(vx, vy);
  // Unit vector pointing BACKWARD along the chute behind Zhusha's heels
  const bx = spd > 0.05 ? -vx / spd : -1;
  const by = spd > 0.05 ? -vy / spd : -Math.min(0.8, Math.max(0, slope));
  const steep = slope > 0.32;
  const animT = time * (reduced ? 0.25 : 1);

  // 1. Crisp solid 1:1 bow-wave foam collar hugging Zhusha's boots right at y (anchors feet visually into rushing water!)
  const leadX = -bx;
  const collarW = steep ? 26 : 20;
  r.rect(x - collarW * 0.5 + leadX * 3, y - 1, collarW, 3, JADE_PALE, 1, 1, false);
  r.rect(x - collarW * 0.38 + leadX * 5, y - 3, collarW * 0.72, 2, FOAM_LIGHT, 1, 1, false);
  r.rect(x + leadX * 7 - 3, y - 4, 6, 2, FOAM_BRIGHT, 1, 1, false);

  // 2. Churning white-jade wake ribbon trailing 5..46 px behind her heels along the trough bed
  const tailLen = steep ? 46 : 32;
  for (let d = 5; d <= tailLen; d += 4) {
    const u = d / tailLen;
    const wave = Math.sin(d * 0.45 - animT * 18) * 1.4;
    const wx = x + bx * d;
    const wy = y + by * d - 2 + wave * (1 - u * 0.5);
    const sz = u < 0.38 ? 4 : u < 0.72 ? 3 : 2;
    const col = u < 0.28 ? FOAM_BRIGHT : u < 0.62 ? FOAM_LIGHT : JADE_PALE;
    r.rect(wx - sz * 0.5, wy, sz + 1, u < 0.45 ? 3 : 2, col, 1, 1, false);
  }

  // 3. Lively ballistic pixel spray droplets launching up & back from Zhusha's heels (solid crisp 1:1 pixel cells!)
  const count = steep ? 24 : 15;
  const cycle = steep ? 0.52 : 0.62;
  for (let i = 0; i < count; i++) {
    const seed = i * 97 + 13;
    const h1 = hash01(seed);
    const h2 = hash01(seed + 1);
    const h3 = hash01(seed + 2);
    const h4 = hash01(seed + 3);
    const age = ((animT / cycle + h1) % 1);
    if (age > 0.90) continue;
    const t = age * cycle;

    // Launch velocity: fanned backward along chute + lively upward spray kick
    const backSpd = (steep ? 88 : 56) + h2 * (steep ? 78 : 52);
    const upSpd = (steep ? 64 : 40) + h3 * (steep ? 66 : 42);
    const ox = x + bx * (3 + h4 * 12) + (h3 - 0.5) * 6;
    const oy = y - 2 - h2 * 3;
    const px = ox + bx * backSpd * t;
    const py = oy + (by * backSpd * 0.65 - upSpd) * t + 115 * t * t;

    const w = age < 0.42 && h4 > 0.4 ? (h2 > 0.72 ? 3 : 2) : age < 0.72 ? 2 : 1;
    const hh = age < 0.38 && h3 > 0.55 ? 2 : 1;
    const col = age < 0.30 ? FOAM_BRIGHT : age < 0.60 ? FOAM_LIGHT : h4 > 0.45 ? JADE_PALE : JADE_MID;
    r.rect(px, py, w, hh, col, 1, 1, false);
  }
}
