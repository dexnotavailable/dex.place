// The ofuda in the world (Dex 10-18: "for the ofuda we just yoink it from the official processed Zhusha, then simulate
// it and animate it like real paper"; 10-19 18:34Z: its two jobs, (a) look like the ofuda on her hat in the catch clip:
// its colours, no line art, no lettering; (b) hand off into that clip so "you can't tell it went from a procedurally
// generated one to the one made and processed by us"). ONE object from the website's loader to her hat: the loader
// lane's PaperOfuda (src/site/motion/pixel-loader.ts: a 3D verlet strip, bend, twist, air drag with a leading-edge
// push, gusts) at her drawing's own pixel size (ART_PX world px per art px).
//
// - Its looks: at the press it IS the loader's ofuda (the exact hat crop, 7 x 13: the page hands it over in the black
//   without a change); from `stripAt`, as it drops out of the black and comes at the lens, it turns (`stripFor` s: its
//   shape and its texels both, one into the other) into the whole paper (5 x 20 art px in the hat paper's own colours:
//   its gold top that hides under the brim, its pale tip), the size and colours of the clip's own drifting paper.
// - The lens (Dex 10-20: "following the ofuda closely"): through the fall it is drawn as if near the camera, a set
//   share of the frame's height whatever the world's zoom (the camera rides with it, the world rushes past), as
//   pixels of its own (each art px a square block of frame px, like the website's loader draws it); it leaves the
//   lens for her plane before the hand-off, so the drawing takes over a paper at her drawing's own size.
// - The fall: it falls free in its own simulation, in the east wind and its gusts, carried along the opening's flight
//   (timeline.ts paperScreenAt). Its own drift is kept only as the quick part (the rocking side-slip of falling paper).
//   From the blend it is drawn on to her hand-off point, and in the last of it steered onto the clip's paper in the
//   hand-off drawing (beats.ts her.clip.band: that drawing's paper measured as 6 x 2 nodes, read-only), so the drawing
//   takes over a paper already in its place, angle, size and shape; from that drawing on the drawing has it.
// - On her hat (while she is the white box: a traced drawing has its own): held by its tie in her airflow.
//
// Drawn as pixels on the play plane's grid at the camera's scale (never a smoothly scaled picture): each facet
// rasterised with its texels (nearest), its back mirrored and darker, lit by how it faces the light. No line art: seen
// edge-on it is a line of its own gold.
//
// - Up close (loop r003: blown up ~9x the 5 x 20 paper read as "a column of tan squares"): while the lens has it, it
//   is drawn on a grid three times finer (GRID_H cells tall, whatever its texels) from STRIP_NEAR, the same paper at
//   3x its detail built from STRIP itself (its bands as a dithered gradient, fibre, its lit and shaded edges, a torn
//   tip; still only the hat paper's colours, no line art, no lettering), dissolved in texel by texel as it comes at the
//   lens and out again before it leaves (the hand-off sees today's paper). Near enough, its silhouette's sunward edge
//   is lit from inside, and a fast swing leaves a short dithered afterimage behind it (opaque pixels, no blending).

import {
  COLORS, MID_PAPER, OFUDA_TEXTURE, PaperOfuda, paperShift as shiftPaper, paperTexture, type PaperTexture,
} from "../../site/motion/pixel-loader.ts";

/**
 * The whole paper (5 x 20 art px, its tie at the top): the hat paper's own colours, its deep gold top (under the brim
 * on her hat) to its pale tip, the clip's two end tones (X deep gold, Y cream); no line art, no lettering.
 */
export const STRIP = paperTexture([
  "dXddd",
  "ddede",
  "deeed",
  "eehee",
  "ehghe",
  "hgghg",
  "ghjgh",
  "gjkjg",
  "jkkkj",
  "kkmkk",
  "kmmmk",
  "mmnmm",
  "mnnnm",
  "nnYnn",
  "nYYYn",
  "YYYYY",
  "YYYYY",
  "nYYYn",
  "YYYYY",
  "nYYYY",
]);

/**
 * The whole paper as the clip draws it up close: the same, with the mid-gold flecks the clip's paper has through its
 * lighter part (f001). The fall's last 0.3 s dissolve into it, texel by texel, so the drawing's busier paper takes
 * over from one that already has its grain (the coordinator 10-20: subtle; the drawings untouched).
 */
export const STRIP_CLIP = paperTexture([
  "dXddd",
  "ddede",
  "deeed",
  "eehee",
  "ehghe",
  "hgghg",
  "ghjgh",
  "gjkjg",
  "jkkkj",
  "khmkk",
  "kmhmk",
  "mjnmm",
  "mnhnm",
  "nkYhn",
  "nYhYn",
  "YYkYY",
  "YhYYY",
  "nYYkn",
  "YkYYY",
  "nYYYY",
]);

/** A seeded hash of a texel (0..1): the same on every frame and every load. */
function hash01(x: number, y: number, seed: number): number {
  let h = (Math.imul(x, 0x27d4eb2d) ^ Math.imul(y + 0x3c6ef372, 0x165667b1) ^ Math.imul(seed, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Fine rows of the paper's gold tie (its top, under the brim on her hat): kept as the hat's own blocks, no dither and
 * no fibre (dithered, its one deep-gold texel broke into a little dark arch that could read as a mark).
 */
const TIE_ROWS = 6;
/**
 * The ordered (Bayer) thresholds along a row, (b + 0.5) / 4 by (x + 2 (y & 1)) & 3: the 2 x 2 matrix's levels laid
 * along the row, so a row's share is its own (a quarter is 1 texel in 4 on every row, not all or none by its parity).
 */
const BAYER4 = [0.125, 0.625, 0.375, 0.875];

/**
 * The whole paper up close (loop r003): `src` at `n` times its detail, built from its own texels so it can never drift
 * from the hat paper's colours (every index is one of its own, or one of its own a light step or two along its own
 * ladder; no line art, no lettering, no new colour).
 * - each texel an n x n block, and toward the next band down its rows take that band's tone on an ordered pattern
 *   (n = 3: none, 1 in 4, 2 in 4), so the 20 flat bands become a gradient (below the tie: TIE_ROWS);
 * - fibre (seeded): +-1 light-step specks (~8%) and 2-4 texel vertical streaks a step down (~3%), never in the tie;
 * - edge tone, not line art: its left column (the lit side: the light is from the upper left) a step up, its right
 *   column and its bottom edge a step down;
 * - a torn tip: 4-6 texels of its last two rows gone in a deckled run of notches, and each bottom corner;
 * - its back as the loader's: mirrored, two light steps darker.
 */
export function nearStrip(src: PaperTexture, n = 3, seed = 29): PaperTexture {
  const w = src.w * n, h = src.h * n, S = src.front;
  const base = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const by = Math.floor(y / n), share = y >= TIE_ROWS && by + 1 < src.h && n > 1 ? ((y % n) / (n - 1)) * 0.5 : 0;
    for (let x = 0; x < w; x++) {
      const bx = Math.floor(x / n);
      let c = S[by * src.w + bx]!;
      if (share > 0 && c) {
        const next = S[(by + 1) * src.w + bx]!;
        if (next && BAYER4[(x + 2 * (y & 1)) & 3]! < share) c = next;
      }
      base[y * w + x] = c;
    }
  }
  // the torn tip: notches in the bottom row (non-adjacent, in the hash's order), one or two of them a texel deeper,
  // and both corners
  const gone = new Uint8Array(w * h);
  const notches = 3 + (hash01(1, 1, seed + 4) < 0.5 ? 1 : 0), deeper = 1 + (hash01(2, 2, seed + 4) < 0.5 ? 1 : 0);
  const cand = Array.from({ length: Math.max(0, w - 4) }, (_, i) => i + 2).sort((a, b) => hash01(a, h - 1, seed + 3) - hash01(b, h - 1, seed + 3));
  const cut: number[] = [];
  for (const x of cand) {
    if (cut.length >= notches) break;
    if (cut.every((c) => Math.abs(c - x) > 1)) cut.push(x);
  }
  cut.forEach((x, i) => {
    gone[(h - 1) * w + x] = 1;
    if (i < deeper) gone[(h - 2) * w + x] = 1;
  });
  gone[(h - 1) * w] = 1;
  gone[(h - 1) * w + w - 1] = 1;
  // fibre: specks, and streaks running down a column (a streak overrides a speck)
  const fibre = new Int8Array(w * h);
  for (let x = 1; x < w - 1; x++) {
    for (let y = TIE_ROWS; y < h - 1; y++) {
      const r = hash01(x, y, seed);
      if (r < 0.04) fibre[y * w + x] = 1;
      else if (r < 0.08) fibre[y * w + x] = -1;
    }
    for (let y = TIE_ROWS; y < h - 1; y++) {
      if (hash01(x, y, seed + 1) >= 0.01) continue;
      const len = 2 + Math.floor(hash01(x, y, seed + 2) * 3);
      for (let k = 0; k < len && y + k < h - 1; k++) fibre[(y + k) * w + x] = -1;
    }
  }
  const front = new Uint8Array(w * h), back = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (gone[i] || !base[i]) continue;
      // the paper's own edges (after the tear: a notch's floor is bottom edge too) take an edge tone, its inside fibre
      const bottom = y === h - 1 || !!gone[i + w];
      const edge = x === 0 || x === w - 1 || bottom;
      const s = edge ? (x === 0 ? 1 : 0) - (x === w - 1 ? 1 : 0) - (bottom ? 1 : 0) : fibre[i]!;
      front[i] = shiftPaper(base[i]!, s);
    }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) back[y * w + x] = shiftPaper(front[y * w + (w - 1 - x)]!, -2);
  return { w, h, front, back };
}

/** The whole paper up close (15 x 60): STRIP at 3x its detail (nearStrip), dissolved in while the lens has it. */
export const STRIP_NEAR = nearStrip(STRIP, 3, 29);

type RGB = [number, number, number];

const RGB01: RGB[] = COLORS.map((c) => [c[0] / 255, c[1] / 255, c[2] / 255]);
const GLINT_CORE: RGB = [1, 0.965, 0.784], GLINT_ARM: RGB = [1, 0.91, 0.57];
/** The light, from the upper left and in front (the loader's). */
const LIGHT = (() => {
  const v = [-0.35, -0.5, 1];
  const n = Math.hypot(v[0]!, v[1]!, v[2]!);
  return v.map((c) => c / n) as [number, number, number];
})();
const SEG = 5;
/** The least size it is drawn at, frame px per art px (see draw). */
const KMIN = 0.42;
/**
 * (the lens) Its grid's height in cells, whatever its texels: near the lens a cell is B = floor(length / GRID_H) frame
 * px, so B steps by whole frame px with the zoom and never jumps as STRIP_NEAR comes and goes (STRIP's texels are
 * whole 3 x 3 runs of cells on it).
 */
export const GRID_H = 60;
/** (the lens) The close look comes in over lens.w from NEAR_FROM to NEAR_FROM + NEAR_OVER (and goes out the same way). */
const NEAR_FROM = 0.45, NEAR_OVER = 0.4;
/** (the afterimage) Copies kept behind it: the ring of its last frame-space middles is this long. */
const TRAIL_N = 3;
/**
 * (the afterimage) It shows past this speed, a share of its drawn length per tick: a cell of its fine grid a tick (3
 * frame px at a 180 px paper), the least that moves a copy out from under it. (Measured at 1600 x 900, game speed:
 * its swings peak at 6.4 px a tick in the 3.2 s gust, 3.7 in the 7.3 s one, 2.9 in the 13.2 s one, and stay under 2
 * between them; r003's proposed 6 px would show it for three ticks of the first gust and never in the second.)
 */
const TRAIL_SPEED = 1 / GRID_H;
/** (the afterimage) Copy j comes in past TRAIL_SPEED x (1 + TRAIL_STEP (j - 1)), and goes below TRAIL_HOLD of that. */
const TRAIL_STEP = 0.15, TRAIL_HOLD = 0.8;
/** (the afterimage) A frame-space jump of more than this share of its drawn length in a tick is a cut, not motion. */
const TRAIL_JUMP = 0.25;
/** A texel the sun's rim light may take (kept beside its palette index while it is drawn). */
const RIM_BIT = 256;
/** The whole paper's stiffness against bending and twisting (the loader's paper: 1). */
const WHOLE_STIFF = 2.5;
/** Falling, the whole paper turns back to face the viewer by this share a tick (it shows its face, turning now and then). */
const WHOLE_FACE = 0.06;

export type PaperMode = "off" | "fall" | "hat";

/** One pose of the paper in world px: its nodes (x, y world px, z art px toward the viewer). */
export interface PaperPose {
  /** 12 nodes: rows of two (left, right edge) from the tie down. */
  pts: [number, number, number][];
  /** Its texels (the loader's crop, or the whole paper). */
  tex: PaperTexture;
  /** Dissolving into another look: `to`, a share of its texels (0..1), chosen by a fixed per-texel order. */
  into?: { to: PaperTexture; share: number };
  /** (falling) Its paper's afterimage ring: where it was drawn on the last ticks (see PaperTrail). */
  trail?: PaperTrail;
}

/**
 * (the afterimage) The falling paper's last TRAIL_N frame-space middles, one per tick it was drawn on: a fixed ring (no
 * allocation a frame), and its motion over them, frame px per tick. A second drawing of the same pose (the black
 * slab's, in the same frame) changes nothing; a gap of ticks or a jump (a cut, a scrub) starts it again.
 */
export class PaperTrail {
  /** Ticks of the fall so far (WorldPaper.fall counts them). */
  tick = 0;
  /** Its motion now, frame px per tick (0 until it has been drawn on two ticks). */
  vx = 0;
  vy = 0;
  /** Copies drawn behind it this tick (0..TRAIL_N): each comes in past its speed and holds a little below it. */
  copies = 0;
  private readonly x = new Float64Array(TRAIL_N);
  private readonly y = new Float64Array(TRAIL_N);
  private readonly t = new Float64Array(TRAIL_N);
  private n = 0;
  private head = 0;
  private last: PaperPose | null = null;

  reset(): void {
    this.n = 0;
    this.last = null;
    this.vx = 0;
    this.vy = 0;
    this.copies = 0;
  }

  /**
   * `pose` drawn with its middle at (mx, my) frame px, `h` frame px long; `most` copies allowed now (0..TRAIL_N: none
   * off the lens or in reduced motion, fewer while the close look comes in).
   */
  see(pose: PaperPose, mx: number, my: number, h: number, most: number): void {
    if (pose === this.last) return;
    this.last = pose;
    if (this.n > 0) {
      const p = (this.head + TRAIL_N - 1) % TRAIL_N, dt = this.tick - this.t[p]!;
      if (dt <= 0 || dt > 4 || Math.hypot(mx - this.x[p]!, my - this.y[p]!) > h * TRAIL_JUMP * dt) this.n = 0;
    }
    this.x[this.head] = mx;
    this.y[this.head] = my;
    this.t[this.head] = this.tick;
    this.head = (this.head + 1) % TRAIL_N;
    this.n = Math.min(TRAIL_N, this.n + 1);
    if (this.n < 2) {
      this.vx = 0;
      this.vy = 0;
    } else {
      const a = (this.head + TRAIL_N - this.n) % TRAIL_N, b = (this.head + TRAIL_N - 1) % TRAIL_N, dt = this.t[b]! - this.t[a]!;
      this.vx = (this.x[b]! - this.x[a]!) / dt;
      this.vy = (this.y[b]! - this.y[a]!) / dt;
    }
    const sp = Math.hypot(this.vx, this.vy);
    let c = 0;
    for (let j = 1; j <= TRAIL_N; j++) {
      const th = h * TRAIL_SPEED * (1 + TRAIL_STEP * (j - 1));
      if (sp > th || (j <= this.copies && sp > th * TRAIL_HOLD)) c = j;
      else break;
    }
    this.copies = Math.min(c, most);
  }
}

export class WorldPaper {
  /** The loader's ofuda (7 x 13) and the whole paper (5 x 20): one is falling at a time. */
  private readonly crop: PaperOfuda;
  private readonly whole: PaperOfuda;
  sim: PaperOfuda;
  mode: PaperMode = "off";
  /** The slow part of its own drift, removed (art px; a level and its trend): the flight carries it, not its sim. */
  private slow = [0, 0];
  private trend = [0, 0];
  private seeded = false;
  /** (the turn) The loader's paper it is turning from, still falling beside it, and how far it has turned (0..1). */
  private from: PaperOfuda | null = null;
  private turned = 1;
  private fromSlow = [0, 0];
  /** (the turn into the band) Last tick's angle to turn by, so it is followed without a jump of a whole turn. */
  private turnPrev: number | null = null;
  /** World px per art px (her drawing's). */
  readonly artPx: number;
  /** (the afterimage) Where the falling paper was drawn on its last ticks (its poses carry it to draw). */
  readonly trail = new PaperTrail();

  constructor(artPx: number, seed = 11) {
    this.artPx = artPx;
    this.crop = new PaperOfuda({ tie: { x: 0, y: 0 }, seed });
    // (the lens) seen up close the whole paper is card-stiff: it rocks, curls and turns, it does not crumple
    this.whole = new PaperOfuda({ tie: { x: 0, y: 0 }, seed: seed + 1, size: { w: STRIP.w, h: STRIP.h }, stiff: WHOLE_STIFF });
    this.sim = this.crop;
  }

  /** Its texels now. */
  get tex(): PaperTexture {
    return this.sim === this.whole ? STRIP : OFUDA_TEXTURE;
  }

  /**
   * Falling, it becomes the whole paper, turning as it was: the whole paper starts in the loader's paper's place and
   * direction, and `turn(u)` draws the one into the other (shape and texels) as u goes 0 to 1 (at once: `turn(1)`).
   */
  toWhole(): void {
    if (this.sim === this.whole || this.mode !== "fall") return;
    this.from = this.crop;
    this.turned = 0;
    this.fromSlow = this.centroid();
    const a = this.crop.p, b = this.whole;
    // the old paper's direction (tie to foot) and its middle carry over
    const tx = (a[0]! + a[3]!) / 2, ty = (a[1]! + a[4]!) / 2, fx = (a[30]! + a[33]!) / 2, fy = (a[31]! + a[34]!) / 2;
    const c = this.centroid();
    const ang = Math.atan2(fy - ty, fx - tx) - Math.PI / 2;
    b.reset();
    b.hold = "point";
    b.gravity = this.crop.gravity;
    const p = b.p, cs = Math.cos(ang), sn = Math.sin(ang), mid = STRIP.h / 2;
    for (let i = 0; i < 12; i++) {
      const x = p[i * 3]!, y = p[i * 3 + 1]! - mid;
      p[i * 3] = c[0] + x * cs - y * sn;
      p[i * 3 + 1] = c[1] + x * sn + y * cs;
    }
    b.pin();
    b.release();
    this.sim = b;
    this.slow = this.centroid();
  }

  /** How far it has turned from the loader's paper into the whole paper (0..1; 1 ends the turn). */
  turn(u: number): void {
    if (!this.from) return;
    this.turned = Math.max(0, Math.min(1, u));
    if (this.turned >= 1) this.from = null;
  }

  /**
   * The fall begins: a fresh paper let go where it hung (rev 5: from the page's loader, in the black slab), upright
   * and still, so it starts as the page drew it; its own air sets it rocking as it drops.
   */
  startFall(nodes?: readonly number[]): void {
    this.sim = this.crop;
    this.from = null;
    this.turned = 1;
    this.turnPrev = null;
    const s = this.sim;
    s.reset();
    s.hold = "point";
    s.gravity = 150;
    // (rev 5) the website's paper as it hung at the press (art px from its tie): the same pose, still
    if (nodes && nodes.length === s.p.length) s.p.set(nodes);
    s.pin();
    s.release();
    this.mode = "fall";
    this.slow = this.centroid();
    this.trend = [0, 0];
    this.seeded = true;
    this.trail.reset();
  }

  /** On her hat: held by its tie (the drawing's paper becomes this one when she is the white box). */
  toHat(): void {
    if (this.mode === "hat") return;
    this.sim = this.crop;
    this.from = null;
    const s = this.sim;
    s.moveTie(0, 0);
    s.reset();
    s.hold = "point";
    s.pinned = true;
    s.face = 0.03;
    this.mode = "hat";
  }

  off(): void {
    this.mode = "off";
  }

  /** The middle of a pose given as nodes (x, y, z art px from its tie). */
  middleOf(nodes: readonly number[]): [number, number] {
    let x = 0, y = 0;
    const n = nodes.length / 3;
    for (let i = 0; i < n; i++) { x += nodes[i * 3]!; y += nodes[i * 3 + 1]!; }
    return [x / n, y / n];
  }

  private centroid(sim: PaperOfuda = this.sim): [number, number] {
    const p = sim.p;
    let x = 0, y = 0;
    for (let i = 0; i < 12; i++) { x += p[i * 3]!; y += p[i * 3 + 1]!; }
    return [x / 12, y / 12];
  }

  /**
   * One tick of the fall: its own air (art px / s; the east wind is negative) and gustiness, then its pose with its
   * middle at (wx, wy) world px plus the quick part of its own drift.
   */
  fall(wx: number, wy: number, air: { x: number; gust: number }, dt = 1 / 60, steer?: { nodes: readonly (readonly [number, number])[]; u: number; grain?: number; turn?: number }): PaperPose {
    if (!this.seeded || this.mode !== "fall") this.startFall();
    this.trail.tick++;
    const s = this.sim;
    s.wind.x = air.x;
    s.wind.y = 0;
    s.wind.z = 0;
    s.gust = air.gust;
    s.step(dt);
    if (s === this.whole) s.faceViewer(WHOLE_FACE);
    const c = this.centroid();
    // the slow part of its drift (a level and its trend, about half a second: no lag on its steady fall) belongs to
    // the flight; the quick part (the rocking side-slip) stays
    const a = 1 - Math.exp(-dt / 0.5), b = 1 - Math.exp(-dt / 1.0);
    for (let i = 0; i < 2; i++) {
      const prev = this.slow[i]!;
      const lvl = a * c[i]! + (1 - a) * (prev + this.trend[i]!);
      this.trend[i] = b * (lvl - prev) + (1 - b) * this.trend[i]!;
      this.slow[i] = lvl;
    }
    const qx = Math.max(-6, Math.min(6, c[0] - this.slow[0]!)), qy = Math.max(-4, Math.min(4, c[1] - this.slow[1]!));
    const pose = this.pose(wx, wy, c[0] - qx, c[1] - qy, 1);
    // turning: the loader's paper falls on beside it (in its own place on the flight), the one drawn into the other
    const old = this.from;
    if (old) {
      old.wind.x = air.x;
      old.wind.y = 0;
      old.wind.z = 0;
      old.gust = air.gust;
      old.step(dt);
      const oc = this.centroid(old);
      for (let i = 0; i < 2; i++) this.fromSlow[i] = a * oc[i]! + (1 - a) * this.fromSlow[i]!;
      const ox = Math.max(-6, Math.min(6, oc[0] - this.fromSlow[0]!)), oy = Math.max(-4, Math.min(4, oc[1] - this.fromSlow[1]!));
      const o = this.pose(wx, wy, oc[0] - ox, oc[1] - oy, 1, old);
      const m = this.turned * this.turned * (3 - 2 * this.turned);
      pose.pts.forEach((q, i) => {
        const p = o.pts[i]!;
        q[0] = p[0] + (q[0] - p[0]) * m;
        q[1] = p[1] + (q[1] - p[1]) * m;
        q[2] = p[2] + (q[2] - p[2]) * m;
      });
      pose.into = { to: OFUDA_TEXTURE, share: 1 - m };
    }
    // before that it turns (in the screen's plane, about its middle) to lie the way the clip's paper lies, so the
    // steer moves a paper already pointing its way (never folding one end through the other)
    if (steer && (steer.turn ?? 0) > 0) {
      const P = pose.pts, N = steer.nodes;
      const ap = Math.atan2(P[10]![1] + P[11]![1] - P[0]![1] - P[1]![1], P[10]![0] + P[11]![0] - P[0]![0] - P[1]![0]);
      const ab = Math.atan2(N[10]![1] + N[11]![1] - N[0]![1] - N[1]![1], N[10]![0] + N[11]![0] - N[0]![0] - N[1]![0]);
      let d = ab - ap;
      d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
      if (this.turnPrev !== null) d += 2 * Math.PI * Math.round((this.turnPrev - d) / (2 * Math.PI));
      this.turnPrev = d;
      const th = d * Math.min(1, steer.turn!), cs = Math.cos(th), sn = Math.sin(th);
      const mx = P.reduce((s, q) => s + q[0] / P.length, 0), my = P.reduce((s, q) => s + q[1] / P.length, 0);
      for (const q of P) {
        const x = q[0] - mx, y = q[1] - my;
        q[0] = mx + x * cs - y * sn;
        q[1] = my + x * sn + y * cs;
      }
    }
    // the last of the fall: steered onto the clip's paper in the hand-off drawing (world px nodes), flat to the eye
    if (steer && steer.u > 0) {
      const u = Math.min(1, steer.u);
      pose.pts.forEach((q, i) => {
        const t = steer.nodes[i]!;
        q[0] += (t[0] - q[0]) * u;
        q[1] += (t[1] - q[1]) * u;
        q[2] *= 1 - u;
      });
      if (steer.grain && pose.tex === STRIP) pose.into = { to: STRIP_CLIP, share: Math.min(1, steer.grain) };
    }
    pose.trail = this.trail;
    return pose;
  }

  /**
   * One tick on her hat: the tie at (tx, ty) world px, facing; `back` the air speed past her from front to back
   * (H/s: her own speed plus a headwind; H = 96 world px), gust 0..1.
   */
  hat(tx: number, ty: number, facing: number, back: number, gust: number, reduced: boolean, dt = 1 / 60): PaperPose {
    if (this.mode !== "hat") this.toHat();
    const s = this.sim;
    // the air in the paper's own frame (art px / s): she moves through it, the wind blows (it streams behind her)
    const artPerH = 96 / this.artPx;
    s.wind.x = -back * artPerH * 0.6 * facing;
    s.wind.y = 0;
    s.wind.z = 0;
    s.gust = (reduced ? 0.25 : 1) * (0.25 + 0.5 * gust);
    s.step(dt);
    return this.pose(tx, ty, 0, 0, facing);
  }

  /** Its nodes in world px: art px (ox, oy) of the sim lands on (wx, wy); mirrored when facing left. */
  private pose(wx: number, wy: number, ox: number, oy: number, facing: number, sim: PaperOfuda = this.sim): PaperPose {
    const p = sim.p, a = this.artPx;
    const pts: [number, number, number][] = [];
    for (let i = 0; i < 12; i++) pts.push([wx + (p[i * 3]! - ox) * a * facing, wy + (p[i * 3 + 1]! - oy) * a, p[i * 3 + 2]! * facing]);
    return { pts, tex: this.tex };
  }

  /**
   * Draws a pose as pixels: toFrame maps world px to frame px; put(x, y, colour, size) fills a size x size block of
   * frame pixels from (x, y). glint: 0..1 through a glint (null: none). lens: near the camera, drawn `h` frame px long
   * (its length tie to tip) at w = 1, from its own size at w = 0 (between, the geometric mean's way: an even zoom).
   */
  static draw(pose: PaperPose, toFrame: (x: number, y: number) => [number, number], glint: number | null, reduced: boolean, put: (x: number, y: number, c: RGB, size: number) => void, lens?: { h: number; w: number }): void {
    const F = pose.pts.map((q) => { const f = toFrame(q[0], q[1]); return [f[0], f[1], q[2]] as [number, number, number]; });
    // how many frame px an art px is here (small: a few frame px, its shaded side darkened so it reads as paper)
    const len0 = Math.hypot(F[10]![0] + F[11]![0] - F[0]![0] - F[1]![0], F[10]![1] + F[11]![1] - F[0]![1] - F[1]![1]) / 2;
    const T = pose.tex;
    // the lens: scaled about its middle; never under a speck of KMIN frame px per art px (the camera's widest frames
    // would shrink it under a pixel: about 3 x 5 px, so the eye can follow it)
    let g = 1;
    const lensOn = !!lens && lens.w > 0;
    if (len0 > 0 && lens && lens.w > 0 && lens.h > 0) g = Math.exp(Math.log(lens.h / len0) * Math.min(1, lens.w));
    if (len0 > 0 && (len0 * g) / T.h < KMIN) g = (KMIN * T.h) / len0;
    // its own pixel: near the lens a square block of B frame px (drawn on a grid B times coarser, fixed to its middle's
    // frame pixel, so it moves a frame px at a time and its pixels stay square and upright), B from its length on the
    // fine grid (GRID_H cells, whatever its texels: B steps by whole frame px with the zoom, never with the look); off
    // the lens frame px by frame px like her drawing beside it
    const K = (len0 * g) / T.h, B = lensOn ? Math.max(1, Math.floor((len0 * g) / GRID_H + 1e-6)) : 1;
    // (loop r003) up close: the whole paper dissolves (texel by texel, the fixed order) into STRIP_NEAR as the lens takes
    // it and back before it leaves; under any other dissolve (the turn from the loader's crop, the clip's grain), so it
    // comes in with the turn rather than all at once after it. Past halfway the sun's rim light comes in the same way.
    const near = lensOn ? smooth01((lens!.w - NEAR_FROM) / NEAR_OVER) : 0;
    const close = near > 0 && T === STRIP ? { to: STRIP_NEAR, share: near, rim: Math.max(0, (near - 0.5) / 0.5) } : undefined;
    const m = F.reduce<[number, number]>((a, q) => [a[0] + q[0] / F.length, a[1] + q[1] / F.length], [0, 0]);
    const o: [number, number] = B > 1 ? [Math.floor(m[0]), Math.floor(m[1])] : [0, 0];
    for (const q of F) {
      q[0] = (m[0] + (q[0] - m[0]) * g - o[0]) / B;
      q[1] = (m[1] + (q[1] - m[1]) * g - o[1]) / B;
    }
    const k = Math.max(KMIN, K) / B;
    const out = OUT;
    out.clear();
    const set = (x: number, y: number, c: number): void => { out.set((y + 32768) * 65536 + x + 32768, c); };
    const at = (x: number, y: number, c: RGB): void => put(o[0] + x * B, o[1] + y * B, c, B);
    // the spine: a 1 px line of its own gold down its middle, so edge-on it is still a line of paper (no dark line art)
    let px = NaN, py = NaN;
    for (let r = 0; r <= SEG; r++) {
      const mx = Math.floor((F[r * 2]![0] + F[r * 2 + 1]![0]) / 2), my = Math.floor((F[r * 2]![1] + F[r * 2 + 1]![1]) / 2);
      if (!Number.isNaN(px)) line(px, py, mx, my, (x, y) => set(x, y, MID_PAPER));
      px = mx; py = my;
    }
    const order = Array.from({ length: SEG }, (_, r) => r).sort((ra, rb) => zOf(F, ra) - zOf(F, rb));
    for (const r of order) {
      const a = r * 2, b = a + 1, c = a + 2, d = a + 3;
      const va = r / SEG, vc = (r + 1) / SEG;
      tri(F, a, b, d, [0, va], [1, va], [1, vc], k, T, set, pose.into, close);
      tri(F, a, d, c, [0, va], [1, vc], [0, vc], k, T, set, pose.into, close);
    }
    // the rim light: a texel of its silhouette's sunward side (nothing above it or to its left) two light steps up,
    // lit from inside its edge (nothing drawn outside it, no line art)
    if (close && close.rim > 0) {
      for (const [key, v] of out) {
        if (!(v & RIM_BIT)) continue;
        const c = v & 255;
        out.set(key, !out.has(key - 65536) || !out.has(key - 1) ? shiftPaper(c, 2) : c);
      }
    }
    // the afterimage (behind it, so first): on a fast swing near the lens, its drawing again back along its motion (1,
    // 2 and 3 ticks of it), a light step darker each and fewer of its texels each (a fixed checker on its grid: half,
    // then a quarter, then the other quarter), opaque pixels; the copies come in one by one with the speed (PaperTrail)
    const trail = pose.trail;
    if (trail && lensOn) {
      // (no copies until the close look is half in, all three once it is three quarters in; none in reduced motion)
      const most = reduced ? 0 : Math.max(0, Math.min(TRAIL_N, Math.floor(((near - 0.5) / 0.25) * TRAIL_N + 1e-9)));
      trail.see(pose, m[0], m[1], lens!.h, most);
      for (let j = trail.copies; j >= 1; j--) {
        const dx = roundAway((-trail.vx * j) / B), dy = roundAway((-trail.vy * j) / B);
        if (!dx && !dy) continue;
        for (const [key, v] of out) {
          const x = (key % 65536) - 32768 + dx, y = Math.floor(key / 65536) - 32768 + dy;
          if (out.has((y + 32768) * 65536 + x + 32768)) continue;
          if (j === 1 ? (x + y) & 1 : j === 2 ? (x & 1) | (y & 1) : !(x & 1 && y & 1)) continue;
          at(x, y, RGB01[shiftPaper(v & 255, -j)]!);
        }
      }
    }
    for (const [key, v] of out) at((key % 65536) - 32768, Math.floor(key / 65536) - 32768, RGB01[v & 255]!);
    if (glint !== null) {
      // a 4-point star on the paper: 1 px core, arms growing and shrinking over five drawings
      const arms = reduced ? [3] : [1, 3, 5, 3, 1];
      const n = arms[Math.min(arms.length - 1, Math.floor(glint * arms.length))]!;
      const m = F[4]!, gx = Math.floor((m[0] + F[5]![0]) / 2), gy = Math.floor((m[1] + F[5]![1]) / 2);
      for (let dd = 1; dd <= Math.ceil(n / 2); dd++) {
        at(gx + dd, gy, GLINT_ARM); at(gx - dd, gy, GLINT_ARM); at(gx, gy + dd, GLINT_ARM); at(gx, gy - dd, GLINT_ARM);
      }
      at(gx, gy, GLINT_CORE);
    }
  }
}

/** The texels being drawn (grid cell -> palette index, RIM_BIT beside it): one map, cleared each drawing. */
const OUT = new Map<number, number>();

const smooth01 = (u: number): number => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

/** Rounded half away from zero (an afterimage the same either way it swings). */
const roundAway = (v: number): number => Math.sign(v) * Math.round(Math.abs(v));

function zOf(F: [number, number, number][], r: number): number {
  let z = 0;
  for (let k = r * 2; k < r * 2 + 4; k++) z += F[k]![2];
  return z;
}

/**
 * One facet triangle in frame px, textured from the sprite (nearest texel). `close`: (up close) under `into`, the
 * texels dissolving into the close look (`share`), and a share of them (`rim`) the rim light may take (RIM_BIT).
 */
function tri(F: [number, number, number][], i: number, j: number, k: number, ti: number[], tj: number[], tk: number[], scale: number, T: PaperTexture, put: (x: number, y: number, c: number) => void, into?: { to: PaperTexture; share: number }, close?: { to: PaperTexture; share: number; rim: number }): void {
  const [ax, ay, az] = F[i]!, [bx, by, bz] = F[j]!, [cx, cy, cz] = F[k]!;
  const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (Math.abs(area) < 1e-6) return;
  const front = area > 0;
  // the lit side's normal (frame px across, art px in depth: near enough for a few-px paper) and how it faces the light
  const e1 = [bx - ax, by - ay, (bz - az) * scale], e2 = [cx - ax, cy - ay, (cz - az) * scale];
  let nx = e1[1]! * e2[2]! - e1[2]! * e2[1]!, ny = e1[2]! * e2[0]! - e1[0]! * e2[2]!, nz = e1[0]! * e2[1]! - e1[1]! * e2[0]!;
  const nl = Math.hypot(nx, ny, nz) || 1;
  nx /= nl; ny /= nl; nz /= nl;
  if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
  const lit = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2] - LIGHT[2];
  const shift = Math.max(-4, Math.min(1, Math.round(lit * 7)));
  const tex = front ? T.front : T.back;
  const minX = Math.floor(Math.min(ax, bx, cx)), maxX = Math.ceil(Math.max(ax, bx, cx));
  const minY = Math.floor(Math.min(ay, by, cy)), maxY = Math.ceil(Math.max(ay, by, cy));
  const eps = 1e-7;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const sx = x + 0.5, sy = y + 0.5;
      const w0 = ((bx - sx) * (cy - sy) - (by - sy) * (cx - sx)) / area;
      const w1 = ((cx - sx) * (ay - sy) - (cy - sy) * (ax - sx)) / area;
      const w2 = 1 - w0 - w1;
      if (w0 < -eps || w1 < -eps || w2 < -eps) continue;
      const u = w0 * ti[0]! + w1 * tj[0]! + w2 * tk[0]!;
      const v = w0 * ti[1]! + w1 * tj[1]! + w2 * tk[1]!;
      let tx = Math.min(T.w - 1, Math.max(0, Math.floor(u * T.w)));
      const ty = Math.min(T.h - 1, Math.max(0, Math.floor(v * T.h)));
      if (!front) tx = T.w - 1 - tx;
      let c = tex[ty * T.w + tx]!;
      // (up close) the close look under any other dissolve, its texel turned once the share passes its own threshold;
      // the rim light comes in over the same order (a texel's part of the edge fades in, never flickers)
      let rim = 0;
      if (close) {
        const D = close.to;
        let dx = Math.min(D.w - 1, Math.max(0, Math.floor(u * D.w)));
        const dy = Math.min(D.h - 1, Math.max(0, Math.floor(v * D.h)));
        if (!front) dx = D.w - 1 - dx;
        const ord = texelOrder(dx, dy);
        if (ord < close.share) c = (front ? D.front : D.back)[dy * D.w + dx]!;
        if (ord < close.rim) rim = RIM_BIT;
      }
      // dissolving into the other look (sampled at its own size): its texel has turned once the share passes the
      // texel's own fixed threshold
      if (into) {
        const D = into.to;
        let dx = Math.min(D.w - 1, Math.max(0, Math.floor(u * D.w)));
        const dy = Math.min(D.h - 1, Math.max(0, Math.floor(v * D.h)));
        if (!front) dx = D.w - 1 - dx;
        if (texelOrder(dx, dy) < into.share) c = (front ? D.front : D.back)[dy * D.w + dx]!;
      }
      if (c) put(x, y, shiftPaper(c, shift) | rim);
    }
  }
}

/** A fixed order for a texel to turn in a dissolve (0..1), the same on every frame. */
function texelOrder(x: number, y: number): number {
  let h = Math.imul(x * 374761393 + y * 668265263 + 1442695041, 3266489917) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

function line(x0: number, y0: number, x1: number, y1: number, put: (x: number, y: number) => void): void {
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, x = x0, y = y0;
  for (let guard = 0; guard < 256; guard++) {
    put(x, y);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}
