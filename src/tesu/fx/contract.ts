// World effects as pixel sprite animations (lane C 10-19; lanes/engine/EFFECTS-CONTRACT.md is the spec B / B2 / E
// build to). The pure part, no browser: fx.json's rules and the player's clock (which effects live, which drawing each
// shows, where), so Node tests run it. fx/fx.ts loads the drawings and draws them.

/** Drawn at her art px: one effect px = one of her 128 px art px. */
export const FX_PX = 1;
/**
 * (rfinish 10-21) A big world effect seen only pulled out (the R's nuke and its smoke, at zoom 0.4-0.72: one frame px is
 * 1.4-2.5 world px there, 2-4 of her art px) may be drawn at a coarser grid: `px` 2-4 = each drawing px is that many of
 * her art px a side (1.3-2.6 world px, the world's own pixel size), so it stores a quarter (or less) of the px for the
 * same picture. Nothing finer than the frame is lost at those zooms. Her own effects stay at px 1.
 */
export const FX_PX_MAX = 4;
/**
 * A drawing at most this size (art px; 10-19 v2: raised for the huge R letter, the dive's nuke). The loader cuts every
 * drawing into FX_CELL cells, drops the empty ones, trims each to what is painted and stores a cell repeated anywhere
 * in the effect once, so one drawing bigger than an atlas page plays as one (same clock, aligned to the art px) and a
 * sparse or slowly building effect costs what is painted, not its canvas.
 */
export const FX_MAX_W = 4096;
export const FX_MAX_H = 4096;
export const FX_CELL = 128;
/** Per effect: stored px after the cells (GPU: 4 bytes each), and PNG bytes (the slot-in checks the bytes). */
export const FX_MAX_STORED = 16_000_000;
export const FX_MAX_BYTES = 8_000_000;
/** Effects alive at once (the oldest one-shot goes first). */
export const FX_MAX_LIVE = 64;

export type FxLayer = "back" | "front";
export type FxAttach = "world" | "her";

export interface FxFrame {
  file: string;
  ticks: number;
  /** This drawing's pivot moved by (dx, dy) art px. */
  off?: [number, number];
  /** Whole-drawing opacity (fades only). */
  opacity?: number;
}

export interface FxDef {
  id: string;
  stage: "pixel";
  /** Her art px per drawing px (1, or 2-4 for big world effects seen pulled out). */
  px: number;
  /** The drawing px placed on the spawn point. */
  pivot: [number, number];
  layer: FxLayer;
  attach: FxAttach;
  reflect: boolean;
  frames: FxFrame[];
  loop: boolean;
  /** Effects that start with this one, at the same point, facing and clock (one effect authored in parts). */
  with: string[];
  /**
   * (qdust 10-21) How a ground effect (feel.json draw.groundFx) sits on the floor (FxGround): "follow", every column on
   * the floor under it (a wave, a dust skirt, a fire band rolling along the ground); "anchor", the drawing kept whole,
   * stood on the floor under its column `x` (art px from the pivot, drawn facing right; an explosion, a flame); a lip or
   * a wall on the way to `x` moves it back to burst at that lip / against that wall (a boom down the wave's road).
   * (qdust 10-22 r4) With no floor within AIR H under where it was played (a Q cast high in the air): `air` "spill", it
   * spills off its pivot as off a lip into a void (drooping, its top thinning first, crumbling away within its spill);
   * "burst" (an anchor), it stands on a floor under its own column if one is in reach, else it bursts whole in the air
   * there, its bottom rounded off and crumbling (never a flat bottom in the air), only its first `airFrames` drawings
   * (the burst and its smoke: the fire it leaves burning on a floor is not drawn); absent, nothing is drawn.
   */
  ground?: { mode: "follow" | "anchor"; x: number; air?: "spill" | "burst"; airFrames?: number };
  notes?: string;
}

export class FxError extends Error {}

const ID = /^[a-z0-9_]+$/;
const FILE = /^f\d{3}\.png$/;
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Checks an fx.json against the contract; throws an FxError naming every problem. */
export function validateFx(json: unknown, id: string): FxDef {
  const o = json as Record<string, unknown>;
  if (!o || typeof o !== "object") throw new FxError(`${id}: fx.json is not an object`);
  const bad: string[] = [];
  if (!ID.test(id)) bad.push(`the folder "${id}" is not a valid id (lowercase, digits, _)`);
  if (o.id !== id) bad.push(`id "${String(o.id)}" is not the folder's "${id}"`);
  if (o.stage !== "pixel") bad.push(`stage "${String(o.stage)}": only finished pixel art ("pixel") ships`);
  if (!num(o.px) || !Number.isInteger(o.px) || o.px < FX_PX || o.px > FX_PX_MAX) bad.push(`px ${String(o.px)}: effects are drawn at her art px (px 1; 2-${FX_PX_MAX} for big world effects seen pulled out)`);
  const pv = o.pivot as unknown[];
  if (!Array.isArray(pv) || pv.length !== 2 || !pv.every((v) => num(v) && Number.isInteger(v))) bad.push("pivot must be [x, y] in whole drawing px");
  const layer = o.layer ?? "front";
  if (layer !== "back" && layer !== "front") bad.push(`layer "${String(layer)}": "back" or "front"`);
  const attach = o.attach ?? "world";
  if (attach !== "world" && attach !== "her") bad.push(`attach "${String(attach)}": "world" or "her"`);
  if ("reflect" in o && typeof o.reflect !== "boolean") bad.push("reflect must be true or false");
  if ("loop" in o && typeof o.loop !== "boolean") bad.push("loop must be true or false");
  const wth = o.with ?? [];
  if (!Array.isArray(wth) || !wth.every((v) => typeof v === "string" && ID.test(v) && v !== id)) bad.push("with must be a list of other effects' ids");
  const frames = o.frames;
  if (!Array.isArray(frames) || frames.length === 0) bad.push("no frames");
  else {
    frames.forEach((f: unknown, i: number) => {
      const fr = f as Record<string, unknown>;
      if (!fr || typeof fr !== "object") { bad.push(`frames[${i}] is not an object`); return; }
      if (typeof fr.file !== "string" || !FILE.test(fr.file)) bad.push(`frames[${i}].file "${String(fr.file)}": fNNN.png`);
      if (!num(fr.ticks) || !Number.isInteger(fr.ticks) || fr.ticks < 1) bad.push(`frames[${i}].ticks must be a whole number >= 1`);
      if ("off" in fr) {
        const of = fr.off as unknown[];
        if (!Array.isArray(of) || of.length !== 2 || !of.every((v) => num(v) && Number.isInteger(v))) bad.push(`frames[${i}].off must be [dx, dy] whole art px`);
      }
      if ("opacity" in fr && (!num(fr.opacity) || fr.opacity < 0 || fr.opacity > 1)) bad.push(`frames[${i}].opacity must be in [0, 1]`);
    });
  }
  let ground: FxDef["ground"];
  if ("ground" in o) {
    const g = o.ground as Record<string, unknown> | null;
    const whole = (k: string): boolean => !(k in g!) || (num(g![k]) && Number.isInteger(g![k]));
    if (!g || typeof g !== "object" || (g.mode !== "follow" && g.mode !== "anchor") || !whole("x")) {
      bad.push(`ground must be { "mode": "follow" | "anchor", "x"?: whole art px }`);
    } else {
      ground = { mode: g.mode as "follow" | "anchor", x: (g.x as number | undefined) ?? 0 };
      if ("air" in g) {
        if (g.air === (g.mode === "follow" ? "spill" : "burst")) ground.air = g.air as "spill" | "burst";
        else bad.push(`ground.air must be "${g.mode === "follow" ? "spill" : "burst"}" for a ${String(g.mode)} effect`);
      }
      if ("airFrames" in g) {
        if (ground.air === "burst" && num(g.airFrames) && Number.isInteger(g.airFrames) && g.airFrames >= 1) ground.airFrames = g.airFrames;
        else bad.push(`ground.airFrames must be a whole number >= 1, with air "burst"`);
      }
    }
  }
  if (bad.length) throw new FxError(`${id}: ${bad.join("; ")}`);
  return {
    id, stage: "pixel", px: o.px as number, pivot: [pv[0] as number, pv[1] as number], layer: layer as FxLayer, attach: attach as FxAttach,
    reflect: o.reflect !== false, frames: (frames as FxFrame[]).map((f) => ({ ...f })), loop: o.loop === true, with: [...(wth as string[])],
    ...(ground ? { ground } : {}),
    ...(typeof o.notes === "string" ? { notes: o.notes } : {}),
  };
}

/** Checks a drawing's size and pixels: at most FX_MAX_W x FX_MAX_H, alpha 0 or 255 only. Returns the problems. */
export function checkFxDrawing(rgba: Uint8Array | Uint8ClampedArray, w: number, h: number, name: string): string[] {
  const bad: string[] = [];
  if (w > FX_MAX_W || h > FX_MAX_H) bad.push(`${name}: ${w} x ${h} is over ${FX_MAX_W} x ${FX_MAX_H}`);
  let soft = 0;
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] !== 0 && rgba[i] !== 255) soft++;
  if (soft) bad.push(`${name}: ${soft} half-transparent px (alpha 0 or 255 only; draw translucency as a dither)`);
  return bad;
}

/** One stored cell of a drawing: where it sits in the drawing, its trimmed size, and its pixels' key (dedupe). */
export interface FxCell {
  x: number;
  y: number;
  w: number;
  h: number;
  key: string;
  px: Uint8Array;
}

/**
 * Cuts a drawing (RGBA, w x h) into `cell`-px cells, leaves out the empty ones and trims each to its painted box.
 * Each cell's `key` is the same for the same pixels (with its size), so an effect stores a repeated cell once.
 */
export function fxCells(rgba: Uint8Array | Uint8ClampedArray, w: number, h: number, cell = FX_CELL): FxCell[] {
  const out: FxCell[] = [];
  for (let cy = 0; cy < h; cy += cell) {
    for (let cx = 0; cx < w; cx += cell) {
      const ex = Math.min(w, cx + cell), ey = Math.min(h, cy + cell);
      let x0 = ex, y0 = ey, x1 = -1, y1 = -1;
      for (let y = cy; y < ey; y++) {
        for (let x = cx; x < ex; x++) {
          if (rgba[(y * w + x) * 4 + 3]! < 128) continue;
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
      if (x1 < 0) continue;
      const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
      const px = new Uint8Array(cw * ch * 4);
      for (let y = 0; y < ch; y++) px.set(rgba.subarray(((y0 + y) * w + x0) * 4, ((y0 + y) * w + x0 + cw) * 4), y * cw * 4);
      // FNV-1a over the pixels (+ the size): a key for dedupe (the loader compares the bytes before sharing)
      let a = 0x811c9dc5 ^ cw, b = 0x01000193 ^ ch;
      for (let i = 0; i < px.length; i++) { a = Math.imul(a ^ px[i]!, 0x01000193); b = Math.imul(b ^ px[i]!, 0x5bd1e995); }
      out.push({ x: x0, y: y0, w: cw, h: ch, key: `${cw}x${ch}:${(a >>> 0).toString(36)}:${(b >>> 0).toString(36)}`, px });
    }
  }
  return out;
}

/** What the game asks for when it plays an effect (EFFECTS-CONTRACT.md "How the game plays one"). */
export interface FxSpawn {
  /** World px; ignored for attach "her" (her soles). */
  x?: number;
  y?: number;
  facing?: number;
  attach?: FxAttach;
  layer?: FxLayer;
  /** Ticks before it starts. */
  delay?: number;
  /** Optional world ground slope (dy/dx, y down) to pitch directional FX (e_muzzle, e_bolt, slash trails) along ramps. */
  slope?: number;
}

export interface FxLive {
  def: FxDef;
  x: number;
  y: number;
  facing: number;
  attach: FxAttach;
  layer: FxLayer;
  /** Ticks since it started (negative while delayed). */
  t: number;
  serial: number;
  stopped: boolean;
  /** Its clock's rate (1: the game's; a skipped cinematic speeds its smoke on; a carried-on trail plays its rest faster:
   * FxClock.playFrom) and the fraction of a tick it owes. */
  rate: number;
  acc: number;
  /** A fade-out (a dither break-up, the renderer's opacity): ticks left of `fadeN`, then it stops. */
  fadeLeft: number;
  fadeN: number;
  /** Optional world slope (dy/dx, y down) for directional non-draped FX. */
  slope: number;
}

export interface FxHandle {
  stop(): void;
  readonly alive: boolean;
  /** Moves it (and its parts) to a world point (a live effect the game drifts). */
  move(x: number, y: number): void;
  /** Its clock runs `k` ticks a tick from now (and its parts'). */
  speed(k: number): void;
  /** Breaks up (dithers out) over `ticks`, then stops (and its parts). */
  fadeOut(ticks: number): void;
}

/** (cutoffs r2) A carried-on effect: its handle, and a way to keep it where she is (FxClock.playFrom). */
export interface FxCarry extends FxHandle {
  /** Puts it (and its parts) at world (x, y) from now on. */
  moveTo(x: number, y: number): void;
}

const DEAD: FxHandle = { stop: () => {}, alive: false, move: () => {}, speed: () => {}, fadeOut: () => {} };

/** A live effect's whole-drawing opacity from its fade-out (1 when none). */
export const fxFade = (e: FxLive): number => (e.fadeN > 0 ? Math.max(0, e.fadeLeft / e.fadeN) : 1);

/** The drawing an effect shows t ticks in (null when a one-shot is done). Loops wrap. */
export function fxFrameAt(def: FxDef, t: number): number | null {
  if (t < 0) return null;
  const total = def.frames.reduce((a, f) => a + f.ticks, 0);
  if (t >= total) {
    if (!def.loop) return null;
    t %= total;
  }
  for (let i = 0, at = 0; i < def.frames.length; i++) {
    at += def.frames[i]!.ticks;
    if (t < at) return i;
  }
  return def.frames.length - 1;
}

/** The effects alive and their clock (60 ticks a second, stopped by hitstop with the rest of the game). */
export class FxClock {
  readonly live: FxLive[] = [];
  private serial = 0;
  private warned = new Set<string>();

  readonly defs: ReadonlyMap<string, FxDef>;

  constructor(defs: ReadonlyMap<string, FxDef>) {
    this.defs = defs;
  }

  has(id: string): boolean {
    return this.defs.has(id);
  }

  /**
   * (cutoffs 10-21) Plays one (and its parts) already `from` ticks in: her slash trail carried on from the clip tick
   * her drawing was cut at (zhusha/controller.ts trailOn), so it fades out whatever the next move does. (r2) `rate`:
   * its clock runs that many ticks a game tick (the rest of a trail played out quickly, not a second slash on screen);
   * the handle's moveTo keeps it with her.
   */
  playFrom(id: string, o: FxSpawn, from: number, rate = 1): FxCarry {
    const s = this.serial;
    const h = this.play(id, o);
    const mine = this.live.filter((e) => e.serial >= s);
    for (const e of mine) {
      e.t = Math.max(e.t, Math.round(from));
      e.rate = Math.max(1, rate);
    }
    return {
      stop: () => h.stop(),
      get alive() { return h.alive; },
      move: (x, y) => h.move(x, y),
      speed: (k) => h.speed(k),
      fadeOut: (n) => h.fadeOut(n),
      moveTo: (x: number, y: number) => { for (const e of mine) { e.x = x; e.y = y; } },
    };
  }

  play(id: string, o: FxSpawn = {}, depth = 0): FxHandle {
    const def = this.defs.get(id);
    if (!def) {
      if (!this.warned.has(id)) { this.warned.add(id); console.warn(`fx: no effect called ${id} (public/assets/fx/${id}/)`); }
      return DEAD;
    }
    if (this.live.length >= FX_MAX_LIVE) {
      const i = this.live.findIndex((e) => !e.def.loop);
      this.live.splice(i >= 0 ? i : 0, 1);
    }
    const e: FxLive = {
      def, x: o.x ?? 0, y: o.y ?? 0, facing: (o.facing ?? 1) < 0 ? -1 : 1, attach: o.attach ?? def.attach, layer: o.layer ?? def.layer,
      t: -Math.max(0, Math.round(o.delay ?? 0)), serial: this.serial++, stopped: false, rate: 1, acc: 0, fadeLeft: 0, fadeN: 0,
      slope: o.slope && Number.isFinite(o.slope) ? Math.max(-0.95, Math.min(0.95, o.slope)) : 0,
    };
    this.live.push(e);
    // its parts start with it: the same point, facing, delay (so the same clock); stopping it stops them
    const parts = depth < 4 ? def.with.map((p) => this.play(p, { ...o, layer: undefined }, depth + 1)) : [];
    return {
      stop: () => { e.stopped = true; for (const p of parts) p.stop(); },
      get alive() { return !e.stopped && fxFrameAt(e.def, Math.max(0, e.t)) !== null; },
      move: (x, y) => { e.x = x; e.y = y; for (const p of parts) p.move(x, y); },
      speed: (k) => { e.rate = Math.max(0, k); for (const p of parts) p.speed(k); },
      fadeOut: (n) => {
        const k = Math.max(1, Math.round(n));
        if (e.fadeN === 0 || e.fadeLeft > k) { e.fadeN = k; e.fadeLeft = k; }
        for (const p of parts) p.fadeOut(n);
      },
    };
  }

  /** One tick: every effect ages (at its rate; a delay always counts down a tick a tick); finished one-shots, stopped
   * and faded-out ones go. */
  tick(): void {
    for (const e of this.live) {
      if (e.t < 0 || e.rate === 1) e.t++;
      else {
        e.acc += e.rate;
        while (e.acc >= 1) { e.t++; e.acc--; }
      }
      if (e.fadeN > 0 && --e.fadeLeft <= 0) e.stopped = true;
    }
    for (let i = this.live.length - 1; i >= 0; i--) {
      const e = this.live[i]!;
      if (e.stopped || (e.t >= 0 && fxFrameAt(e.def, e.t) === null)) this.live.splice(i, 1);
    }
  }

  clear(): void {
    this.live.length = 0;
  }
}

/**
 * (zhusha lead 10-20, Dex: "layer her just 1 layer behind the ground along with whatever effects") A ground effect
 * (its pivot on the ground) is drawn `dip` art px low and nothing of it shows below the ground line, like her drawing.
 * Returns the ground's world y to cut at, or null when the effect is not on the ground (in the air, a hit point, the
 * lake's pass). `prefixes`: the effects that sit on the ground (feel.json draw.groundFx); `dipY`: the dip in world px
 * (a pivot already dipped, like her soleY, still counts as on the ground).
 */
export function fxGroundClip(
  id: string, x: number, y: number, prefixes: readonly string[], groundAt: ((x: number, y: number) => number | null) | null, dipY = 0,
): number | null {
  if (!groundAt || !prefixes.some((p) => id.startsWith(p))) return null;
  const g = groundAt(x, y - dipY - 2);
  return g !== null && y >= g - 2 && y <= g + dipY + 2 ? g : null;
}

/** How many rows of a cell show above `clipY` (world y): row k of a cell sits at world y = pivotY + (offY + k) x a. */
export function fxClipRows(rows: number, offY: number, pivotY: number, clipY: number, a: number): number {
  return Math.max(0, Math.min(rows, Math.ceil((clipY - pivotY) / a - offY)));
}

/**
 * (rfinish 10-21, Dex: effects must "know where the ground and stuff is") A wide ground effect (the R's nuke, its dust
 * skirt, its wreck) follows the ground under each part of it, not only under its pivot: a cell `sw` drawing px wide
 * whose drawing column c sits at world x = x0 + dir x c x A (A: world px per drawing px; facing left the columns run
 * the other way) is cut strip by strip at the ground under that strip (`groundCol`: the ground's y there, or null when
 * there is none near: nothing cut). One run when the ground is level under the whole cell. Returns [c0, c1, clipY].
 */
export function fxGroundStrips(
  x0: number, sw: number, A: number, dir: 1 | -1, groundCol: (x: number) => number | null, strip = 8,
): [number, number, number | null][] {
  const at = (c: number): number | null => groundCol(x0 + dir * c * A);
  const same = (p: number | null, q: number | null): boolean => (p === null ? q === null : q !== null && Math.abs(p - q) < 0.5);
  const a = at(0.5), m = at(sw / 2), b = at(sw - 0.5);
  if (same(a, m) && same(m, b)) return [[0, sw, m]];
  const out: [number, number, number | null][] = [];
  for (let c = 0; c < sw; c += strip) {
    const c1 = Math.min(sw, c + strip);
    const g = at((c + c1) / 2);
    const last = out[out.length - 1];
    if (last && same(last[2], g)) last[1] = c1;
    else out.push([c, c1, g]);
  }
  return out;
}

/**
 * (rfinish round 4) A draped piece's strips (fxGroundStrips) that its drawing lifts the same whole drawing px (the
 * ground under them over `clipY`, `A` world px a drawing px) are drawn as one: the same picture with fewer quads.
 * Strips over no ground stay apart.
 */
export function fxMergeLifts(runs: readonly [number, number, number | null][], clipY: number, A: number): [number, number, number | null][] {
  const out: [number, number, number | null][] = [];
  const lift = (g: number | null): number | null => (g === null ? null : Math.round((g - clipY) / A));
  for (const r of runs) {
    const last = out[out.length - 1];
    if (last && last[2] !== null && r[2] !== null && lift(last[2]) === lift(r[2])) last[1] = r[1];
    else out.push([r[0], r[1], r[2]]);
  }
  return out;
}

/**
 * (rfinish round 4, critic 10-22: the nuke's dust skirt ended in a hard vertical edge at the court's ledge and at the
 * building's front, where its strips over no ground were dropped) Where the ground stops under a draped piece
 * (fxGroundStrips' runs; `col`: the ground under drawing column c, null where none), the drawing columns it stops at:
 * [at, side], the ground on the columns below `at` (side 1) or from `at` on (side -1).
 */
export function fxGroundEnds(runs: readonly [number, number, number | null][], col: (c: number) => number | null, strip = 8): [number, number][] {
  const out: [number, number][] = [];
  for (let k = 0; k + 1 < runs.length; k++) {
    const a = runs[k]!, b = runs[k + 1]!;
    if ((a[2] === null) === (b[2] === null)) continue;
    // the runs were read at their strips' middles: find the column itself, a strip either side of the seam
    const lo = Math.max(a[0], a[1] - strip), hi = Math.min(b[1], b[0] + strip);
    if (b[2] === null) {
      let c = lo;
      while (c < hi && col(c + 0.5) !== null) c++;
      out.push([c, 1]);
    } else {
      let c = hi;
      while (c > lo && col(c - 0.5) !== null) c--;
      out.push([c, -1]);
    }
  }
  return out;
}

/**
 * How high the ground's piece may stand at x near the ends where the ground stops (`ends`: [at, side] in the same
 * units as x, the ground below `at` for side 1, from `at` on for side -1), a share of its full height: a tapered end
 * `span` long (a sine shoulder: whole away from the end, sloping down to nothing at it, never a vertical edge; a slow
 * unevenness so it reads as the dust thinning out, not a ruled curve); 1 away from the ends; 0 just past one (within
 * `past`: further out the strips over no ground are not drawn at all). In world px, so pieces lying over each other
 * are cut to one line (their own columns cut apart showed thin slivers of the one behind, kept as streaks zoomed out).
 */
export function fxErodeKeep(x: number, ends: readonly [number, number][], span: number, past: number): number {
  let keep = 1;
  for (const [at, side] of ends) {
    const d = side > 0 ? at - x : x - at;
    if (d <= 0) {
      if (d > -past) return 0;
      continue;
    }
    if (d >= span) continue;
    const u = d / span, lump = u > 0.85 ? 1 : 1 - 0.08 * (0.5 + 0.5 * Math.sin((x / span) * 9.7 + at * 0.013));
    keep = Math.min(keep, Math.sin((u * Math.PI) / 2) * lump);
  }
  return keep;
}

/** (qdust 10-21) Columns of an effect looked at together on the ground (art px): the walk's strip width. */
export const FX_STRIP = 4;

/** How an effect meets the ground (FxGround): see FxDef.ground; "clip" = any other effect, only cut at the floor. */
export type FxGroundMode = "follow" | "anchor" | "clip";

/** The ground as the effects ask it (game.ts: the collision). */
export interface FxGroundWorld {
  /** The nearest ground at or below (x, y), world px; null: none. */
  at: (x: number, y: number) => number | null;
  /**
   * Going from x0 to x1 (world direction dir) along a floor at world y `floor`: stopped by a wall (not a railing: a wave
   * rolls over that) or solid ground's mass (a cliff face too high to climb). Absent: nothing stops it.
   */
  blocked?: (x0: number, x1: number, floor: number, dir: number) => boolean;
}

/**
 * (qdust 10-21 r2) The ground rules, in H (world px) unless named:
 * - RISE: a step up a ground effect climbs (its columns rise with it, at most RAMP art px a column, after its edge: the
 *   step's front edge hides them while they climb); higher is a wall (collide.ts fxBlocked): a wave crashes into its
 *   face, what would have gone on thrown up the face in a steep spray (SPLASH: ~2x its crumble length up by its end)
 *   and crumbling away within CRASH H (or half its height), never a straight cut at the wall; a boom down the road
 *   bursts against it, drawn whole;
 * - DROP: a step down it pours down onto: past the lip its columns droop d^2 / (DROOP H) (d world px past the lip) until
 *   they meet the lower floor, then follow it; deeper (a void, a gap), it spills: falling off the lip d^2 / (SPILL Lv)
 *   (Lv its spill's length, from its height: a dust puff drops off within a few px, the wave arcs over ~2.6 H), its top
 *   thinning first and the rest crumbling away within its spill, never a straight cut, a flat bottom or a dangling
 *   sliver in the air;
 * - AIR: played up to this over the floor (a Q from a jump), it comes down onto the floor; higher, nothing to stand on
 *   (FxDef.ground.air: a wave spills off her blade as off a lip, a boom bursts whole in the air; else not drawn).
 */
const RISE = 1.2, DROP = 2, DROOP = 1, SPILL = 0.8, RAMP = 1, AIR = 4, CRASH = 1.25, SPLASH = 1;
const FIT = 0.75;

/** A walk's strips: gone (behind a wall, past a spill), on a floor, poured over a lip onto a floor below, spilled over a void. */
export const FX_GONE = 0, FX_FLOOR = 1, FX_POUR = 2, FX_VOID = 3;

export interface FxLip {
  col: number;
  floor: number;
  lands: boolean;
}

interface WalkSide {
  kind: number[];
  g: number[];
  lip: (FxLip | null)[];
  f: number;
  at: FxLip | null;
  done: boolean;
  wall: number | null;
}

export interface FxWalkOpts extends FxGroundWorld {
  px: number;
  py: number;
  facing: number;
  a: number;
  dip: number;
  H: number;
}

/** (qdust 10-21 r2) The floor along both sides of a point, strip by strip (FX_STRIP art px), walked out as far as asked. */
export class FxWalk {
  readonly g0: number | null;
  readonly o: FxWalkOpts;
  private readonly sides: [WalkSide, WalkSide];

  constructor(o: FxWalkOpts) {
    this.o = o;
    const top = o.py - o.dip * o.a;
    let g0 = o.at(o.px, top - 0.3 * o.H);
    if (g0 !== null && g0 - top > AIR * o.H) g0 = null;
    this.g0 = g0;
    const side = (): WalkSide => ({ kind: [], g: [], lip: [], f: g0 ?? 0, at: null, done: g0 === null, wall: null });
    this.sides = [side(), side()];
  }

  x(col: number): number {
    return this.o.px + this.o.facing * col * this.o.a;
  }

  private rec(k: number): [WalkSide, number] {
    const right = k >= 0, sd = this.sides[right ? 0 : 1], i = right ? k : -1 - k;
    while (sd.kind.length <= i) this.step(sd, right);
    return [sd, i];
  }

  kind(k: number): number {
    const [sd, i] = this.rec(k);
    return sd.kind[i]!;
  }

  g(k: number): number {
    const [sd, i] = this.rec(k);
    return sd.g[i]!;
  }

  lip(k: number): FxLip | null {
    const [sd, i] = this.rec(k);
    return sd.lip[i]!;
  }

  wall(k: number): number | null {
    return this.rec(k)[0].wall;
  }

  private step(sd: WalkSide, right: boolean): void {
    const o = this.o, H = o.H, a = o.a, S = FX_STRIP, i = sd.kind.length;
    const k = right ? i : -1 - i, col = (k + 0.5) * S, x = this.x(col), sg = right ? 1 : -1;
    const push = (kind: number, g: number, lip: FxLip | null): void => {
      sd.kind.push(kind);
      sd.g.push(g);
      sd.lip.push(lip);
    };
    if (sd.done) return push(FX_GONE, NaN, null);
    if (!sd.at) {
      const f = sd.f, edge = right ? k * S : (k + 1) * S, cont = 1.5 * S * a + 0.5;
      if (o.blocked?.(this.x(i === 0 ? 0 : col - sg * S), x, f, sg * o.facing)) {
        sd.done = true;
        sd.wall = edge;
        return push(FX_GONE, NaN, null);
      }
      const p1 = o.at(x, f - 0.3 * H);
      let g: number | null = null;
      if (p1 !== null && p1 <= f + cont) g = p1;
      else {
        const p2 = o.at(x, f - RISE * H);
        if (p2 !== null && p2 < f - cont) g = p2;
      }
      if (g !== null) {
        sd.f = g;
        return push(FX_FLOOR, g, null);
      }
      const lip: FxLip = { col: edge, floor: f, lands: false };
      const reach = (Math.sqrt(DROP * DROOP) * H) / a;
      for (let c = col; Math.abs(c - edge) <= reach; c += sg * S) {
        const d = Math.abs(c - edge) * a, gb = o.at(this.x(c), f);
        if (gb !== null && (d * d) / (DROOP * H) >= gb - f) {
          lip.lands = true;
          break;
        }
      }
      sd.at = lip;
    }
    const lip = sd.at, d = Math.abs(col - lip.col) * a, gb = o.at(x, lip.floor);
    if (lip.lands && gb !== null && (d * d) / (DROOP * H) >= gb - lip.floor) {
      sd.at = null;
      sd.f = gb;
      return push(FX_FLOOR, gb, null);
    }
    push(lip.lands ? FX_POUR : FX_VOID, gb ?? NaN, lip);
  }
}

/** p(x + t) as a polynomial in x. */
export function fxPolyShift(p: readonly [number, number, number], t: number): [number, number, number] {
  return [p[0] + p[1] * t + p[2] * t * t, p[1] + 2 * p[2] * t, p[2]];
}

/** The least and most of p over [x0, x1]. */
export function fxPolyRange(p: readonly [number, number, number], x0: number, x1: number): [number, number] {
  const f = (x: number): number => p[0] + x * (p[1] + x * p[2]);
  let lo = Math.min(f(x0), f(x1)), hi = Math.max(f(x0), f(x1));
  if (p[2] !== 0) {
    const xv = -p[1] / (2 * p[2]);
    if (xv > x0 && xv < x1) {
      lo = Math.min(lo, f(xv));
      hi = Math.max(hi, f(xv));
    }
  }
  return [lo, hi];
}

export interface FxRun {
  c0: number;
  c1: number;
  s: [number, number, number];
  lo: [number, number, number] | null;
  loBand: number;
  hi: [number, number, number] | null;
  hiBand: number;
  op: [number, number];
  dissolve: boolean;
}

export const FX_FLAT_RUN: FxRun = { c0: -Infinity, c1: Infinity, s: [0, 0, 0], lo: null, loBand: 0, hi: null, hiBand: 0, op: [1, 0], dissolve: false };

export interface FxGroundOpts extends FxWalkOpts {
  mode: FxGroundMode;
  ax?: number;
  c0: number;
  c1: number;
  h: number;
  grid?: number;
  walkAt?: (px: number, py: number) => FxWalk;
  air?: "spill" | "burst";
  airFrames?: number;
}

interface Ana {
  s: [number, number, number];
  lo: [number, number, number] | null;
  loBand: number;
  hi: [number, number, number] | null;
  hiBand: number;
  op: [number, number];
  len: number;
  dissolve?: boolean;
}

/** (qdust 10-21 r2) Where an effect meets the ground, as runs of columns (FxRun). */
export class FxGround {
  readonly base: number | null = null;
  readonly dx: number = 0;
  readonly frames: number | null = null;
  readonly runs: FxRun[] = [];
  private readonly walk: FxWalk | null = null;
  private readonly wOff: number = 0;
  private readonly grid: number | null = null;

  constructor(o: FxGroundOpts) {
    const { a, H } = o, S = FX_STRIP, dipW = o.dip * a;
    const walkAt = o.walkAt ?? ((px: number, py: number) => new FxWalk({ ...o, px, py }));
    if (o.grid !== undefined) this.grid = o.grid;
    if (o.mode === "clip") {
      this.base = o.py;
      this.clipRuns(o);
      return;
    }
    const w0 = walkAt(o.px, o.py);
    let w = w0;
    const ax = o.mode === "anchor" ? (o.ax ?? 0) : 0;
    if (w0.g0 === null) {
      if (o.mode === "follow" && o.air === "spill") {
        this.base = o.py;
        this.airSpill(o);
      } else if (o.mode === "anchor" && o.air === "burst") {
        const x = w0.x(ax), top = o.py - dipW, g = o.at(x, top - 0.3 * H);
        const wa = g !== null && g - top <= AIR * H ? walkAt(x, g + dipW) : null;
        if (wa && wa.g0 !== null) {
          this.wOff = ax;
          this.walk = wa;
          this.base = wa.g0 + dipW;
          this.groundRuns(o, wa);
        } else {
          this.base = o.py;
          if (o.airFrames !== undefined) this.frames = o.airFrames;
          this.airBurst(o, ax);
        }
      }
      return;
    }
    if (ax !== 0) {
      let col = ax;
      const ka = Math.floor(ax / S), kind = w0.kind(ka);
      if (kind !== FX_FLOOR) {
        const sg = ax >= 0 ? 1 : -1;
        const ob = kind === FX_GONE ? w0.wall(ka) : (w0.lip(ka)?.col ?? null);
        if (ob === null) return;
        // Stagger later booms slightly tighter against a wall so stacked wall-booms don't pile on one exact pixel
        const wallBack = Math.abs(ax) > 1800 ? 0.22 : Math.abs(ax) > 1000 ? 0.31 : 0.4;
        col = ob - (sg * ((kind === FX_GONE ? wallBack : 0.25) * H)) / a;
        if (w0.kind(Math.floor(col / S)) !== FX_FLOOR) col = ob - (sg * S) / 2;
        if (w0.kind(Math.floor(col / S)) !== FX_FLOOR) return;
        col = ax + Math.round(col - ax);
        this.dx = col - ax;
      }
      w = walkAt(w0.x(col), w0.g(Math.floor(col / S)) + dipW);
      if (w.g0 === null) return;
      this.wOff = ax;
    }
    this.walk = w;
    this.base = w.g0! + dipW;
    this.groundRuns(o, w);
  }

  floorAt(c: number): number | null {
    if (!this.walk || this.base === null) return null;
    const k = Math.floor((c - this.wOff) / FX_STRIP);
    return this.walk.kind(k) === FX_FLOOR ? this.walk.g(k) : null;
  }

  private clipRuns(o: FxGroundOpts): void {
    const S = FX_STRIP, pyR = Math.round(o.py), top = o.py - o.dip * o.a - 0.3 * o.H;
    const k0 = Math.floor(o.c0 / S), k1 = Math.floor((o.c1 - 1) / S);
    const hi: number[] = [];
    for (let k = k0; k <= k1; k++) {
      const g = o.at(o.px + o.facing * (k + 0.5) * S * o.a, top);
      hi.push(g === null ? NaN : (g - pyR) / o.a);
    }
    this.fit(k0, hi.map(() => 1), hi.map(() => 0), hi, hi.map(() => null));
  }

  private groundRuns(o: FxGroundOpts, w: FxWalk): void {
    const S = FX_STRIP, a = o.a, H = o.H, pyR = Math.round(this.base!), g0 = w.g0!, follow = o.mode === "follow";
    const k0 = Math.floor((o.c0 - this.wOff) / S), k1 = Math.floor((o.c1 - 1 - this.wOff) / S);
    const n = k1 - k0 + 1;
    if (n <= 0) return;
    const type = new Array<number>(n).fill(0), s = new Array<number>(n).fill(0), hi = new Array<number>(n).fill(NaN);
    const ana = new Array<Ana | null>(n).fill(null);
    const { Hd, Lv, Hmax, band } = this.dims(o);
    for (const right of [true, false]) {
      const sg = right ? 1 : -1, kEnd = right ? k1 : k0;
      if (right ? kEnd < 0 : kEnd >= 0) continue;
      let sPrev = 0, gLast = g0, firstLip: FxLip | null = null, cur: Ana | null = null, curLip: FxLip | null = null, crash: Ana | null = null;
      for (let k = right ? 0 : -1; right ? k <= kEnd : k >= kEnd; k += sg) {
        const kind = w.kind(k), g = w.g(k), lip = w.lip(k), xw = (k + 0.5) * S, j = k - k0, inside = j >= 0 && j < n;
        if (kind === FX_GONE) {
          const L = w.wall(k);
          if (L === null || firstLip) break;
          if (!crash) {
            const hiW: [number, number, number] = [(gLast - pyR) / a, 0, 0];
            if (follow) {
              const F = Math.min(CRASH * H, 0.5 * Hd) / a, op = fxPolyShift([1.5, (-1.5 * sg) / F, 0], -L);
              const sp = fxPolyShift([sPrev, -SPLASH * sg, -SPLASH / F], -L);
              crash = { s: sp, lo: null, loBand: 0, hi: hiW, hiBand: 0, op: [op[0], op[1]], len: F, dissolve: true };
            } else crash = { s: [0, 0, 0], lo: null, loBand: 0, hi: hiW, hiBand: 0, op: [1, 0], len: Infinity, dissolve: false };
          }
          if (sg * (xw - L) >= crash.len) break;
          if (inside) {
            type[j] = 5;
            ana[j] = crash;
          }
          continue;
        }
        if (kind === FX_FLOOR) gLast = g;
        if (follow) {
          if (kind === FX_FLOOR) {
            const v = Math.max((g - g0) / a, sPrev - RAMP * S);
            sPrev = v;
            if (inside) {
              type[j] = 1;
              s[j] = v;
              hi[j] = (g - pyR) / a;
            }
            continue;
          }
          if (lip !== curLip) {
            curLip = lip;
            cur = this.spill(lip!, sg, sPrev, pyR, a, H, kind === FX_VOID, Lv, Hmax, band);
          }
          const u = xw - lip!.col;
          if (kind === FX_VOID && sg * u >= cur!.len) break;
          sPrev = cur!.s[0] + xw * (cur!.s[1] + xw * cur!.s[2]);
          if (inside) {
            type[j] = kind === FX_VOID ? 3 : 2;
            ana[j] = cur;
            hi[j] = Number.isNaN(g) ? NaN : (g - pyR) / a;
          }
        } else {
          if (kind === FX_FLOOR && !firstLip) {
            if (inside) {
              type[j] = 1;
              hi[j] = (g - pyR) / a;
            }
            continue;
          }
          if (!firstLip) {
            firstLip = lip;
            const L = firstLip!.col;
            cur = {
              s: [0, 0, 0], lo: null, loBand: 0, hi: fxPolyShift([(firstLip!.floor - pyR) / a, -0.25 * sg, 0], -L),
              hiBand: Math.min((0.3 * H) / a, Math.max(4, 0.3 * o.h)), op: [1, 0], len: Infinity,
            };
          }
          if (inside) {
            type[j] = 4;
            ana[j] = cur;
          }
        }
      }
    }
    this.fit(k0, type, s, hi, ana);
  }

  private dims(o: FxGroundOpts): { Hd: number; Lv: number; Hmax: number; band: number } {
    const { a, H } = o, Hd = Math.max(1, o.h) * a;
    return { Hd, Lv: Math.min(2.6 * H, Math.max(0.2 * H, 0.5 * Hd + 0.1 * H)), Hmax: Math.min(Hd, 6 * H), band: Math.min(0.35 * H, Math.max(4, 0.3 * Hd)) / a };
  }

  private airSpill(o: FxGroundOpts): void {
    const { a, H } = o, S = FX_STRIP, top = o.py - o.dip * a;
    const pyR = Math.round(o.py), { Lv, Hmax, band } = this.dims(o);
    const k0 = Math.floor(o.c0 / S), k1 = Math.floor((o.c1 - 1) / S), n = k1 - k0 + 1;
    if (n <= 0) return;
    const type = new Array<number>(n).fill(0), s = new Array<number>(n).fill(0), hi = new Array<number>(n).fill(NaN);
    const ana = new Array<Ana | null>(n).fill(null);
    for (const sg of [1, -1]) {
      const A = this.spill({ col: 0, floor: top, lands: false }, sg, 0, pyR, a, H, true, Lv, Hmax, band);
      for (let j = 0; j < n; j++) {
        const xw = (k0 + j + 0.5) * S;
        if (sg * xw < 0 || sg * xw >= A.len) continue;
        type[j] = 3;
        ana[j] = A;
      }
    }
    this.fit(k0, type, s, hi, ana);
  }

  private airBurst(o: FxGroundOpts, ax: number): void {
    const { a, H } = o;
    const R = Math.max(8, (o.c1 - o.c0) / 4), h0 = (o.py - o.dip * a - Math.round(o.py)) / a;
    const hi: [number, number, number] = [h0 - (ax * ax) / (2 * R), ax / R, -1 / (2 * R)];
    const hiBand = Math.min((0.3 * H) / a, Math.max(4, 0.3 * o.h));
    this.runs.push({ c0: o.c0, c1: o.c1, s: [0, 0, 0], lo: null, loBand: 0, hi, hiBand, op: [1, 0], dissolve: true });
  }

  private spill(lip: FxLip, sg: number, sLip: number, pyR: number, a: number, H: number, isVoid: boolean, Lv: number, Hmax: number, band: number): Ana {
    const L = lip.col, c = a / (isVoid ? SPILL * Lv : DROOP * H);
    const s = fxPolyShift([sLip, 0, c], -L);
    if (!isVoid) return { s, lo: null, loBand: 0, hi: null, hiBand: 0, op: [1, 0], len: Infinity };
    const b = (sg * a) / Lv, K = (lip.floor - pyR) / a - sLip, m = Hmax / a;
    const lo = fxPolyShift([K - m, m * b, 0], -L);
    const op = fxPolyShift([1.4, -1.8 * b, 0], -L);
    return { s, lo, loBand: band, hi: null, hiBand: 0, op: [op[0], op[1]], len: (0.8 * Lv) / a };
  }

  private fit(k0: number, type: number[], s: number[], hi: number[], ana: (Ana | null)[]): void {
    const S = FX_STRIP, n = type.length, off = this.wOff;
    const mid = (l: number, h: number): number => (Number.isFinite(l) && Number.isFinite(h) ? (l + h) / 2 : 0);
    for (let i = 0; i < n;) {
      const t = type[i]!;
      if (t === 0) {
        i++;
        continue;
      }
      const A = ana[i], cut = !Number.isNaN(hi[i]!), x0 = (k0 + i + 0.5) * S;
      let sl = -Infinity, sh = Infinity, hl = -Infinity, hh = Infinity, e = i;
      for (let j = i + 1; j < n; j++) {
        if (type[j] !== t || ana[j] !== A || Number.isNaN(hi[j]!) === cut) break;
        const dx = (j - i) * S;
        const nsl = t === 1 ? Math.max(sl, (s[j]! - s[i]! - FIT) / dx) : sl, nsh = t === 1 ? Math.min(sh, (s[j]! - s[i]! + FIT) / dx) : sh;
        const nhl = cut ? Math.max(hl, (hi[j]! - hi[i]! - FIT) / dx) : hl, nhh = cut ? Math.min(hh, (hi[j]! - hi[i]! + FIT) / dx) : hh;
        if (nsl > nsh || nhl > nhh) break;
        sl = nsl;
        sh = nsh;
        hl = nhl;
        hh = nhh;
        e = j;
      }
      const line = (v: number, m: number): [number, number, number] => fxPolyShift([v - m * x0, m, 0], -off);
      const hiLine = cut ? line(hi[i]!, mid(hl, hh)) : null;
      const run: FxRun = A
        ? {
          c0: 0, c1: 0, s: fxPolyShift(A.s, -off), lo: A.lo ? fxPolyShift(A.lo, -off) : null, loBand: A.loBand,
          hi: A.hi ? fxPolyShift(A.hi, -off) : hiLine, hiBand: A.hiBand, op: [A.op[0] - A.op[1] * off, A.op[1]], dissolve: A.dissolve ?? t >= 3,
        }
        : { c0: 0, c1: 0, s: line(s[i]!, t === 1 ? mid(sl, sh) : 0), lo: null, loBand: 0, hi: hiLine, hiBand: 0, op: [1, 0], dissolve: false };
      run.c0 = (k0 + i) * S + off;
      run.c1 = (k0 + e + 1) * S + off;
      this.runs.push(run);
      i = e + 1;
    }
    if (this.grid !== null) this.snap(k0, type, s, hi);
  }

  private snap(k0: number, type: number[], s: number[], hi: number[]): void {
    const S = FX_STRIP, off = this.wOff, n = type.length, C = FX_CELL, fitted = this.runs.splice(0);
    if (!fitted.length) return;
    const first = fitted[0]!.c0, last = fitted[fitted.length - 1]!.c1;
    const xc = (i: number): number => (k0 + i + 0.5) * S + off;
    const at = (v: number[], x: number, i0: number, i1: number): number => {
      let a = Math.floor((x - off) / S - 0.5 - k0);
      a = Math.max(i0, Math.min(i1 - 1, a));
      if (i1 <= i0) return v[i0]!;
      return v[a]! + ((v[a + 1]! - v[a]!) * (x - xc(a))) / S;
    };
    let r = 0;
    for (let L = this.grid! + Math.floor((first - this.grid!) / C) * C; L < last; L += C) {
      const R = L + C;
      const i0 = Math.max(0, Math.ceil((L - off) / S - 0.5 - k0)), i1 = Math.min(n - 1, Math.ceil((R - off) / S - 0.5 - k0) - 1);
      let one = i0 <= i1 && xc(i0) - S / 2 <= Math.max(L, first) && xc(i1) + S / 2 >= Math.min(R, last);
      const cut = one && !Number.isNaN(hi[i0]!);
      for (let i = i0; one && i <= i1; i++) one = type[i] === 1 && Number.isNaN(hi[i]!) !== cut;
      if (one) {
        let a = i0, b = i1;
        while (a > 0 && type[a - 1] === 1 && Number.isNaN(hi[a - 1]!) !== cut) a--;
        while (b < n - 1 && type[b + 1] === 1 && Number.isNaN(hi[b + 1]!) !== cut) b++;
        const sL = at(s, L, a, b), sR = at(s, R, a, b), hL = cut ? at(hi, L, a, b) : 0, hR = cut ? at(hi, R, a, b) : 0;
        const ms = (sR - sL) / C, mh = (hR - hL) / C;
        for (let i = i0; one && i <= i1; i++) {
          const x = xc(i) - L;
          one = Math.abs(s[i]! - (sL + ms * x)) <= FIT && (!cut || Math.abs(hi[i]! - (hL + mh * x)) <= FIT);
        }
        if (one) {
          this.runs.push({
            c0: Math.max(L, first), c1: Math.min(R, last), s: [sL - ms * L, ms, 0], lo: null, loBand: 0,
            hi: cut ? [hL - mh * L, mh, 0] : null, hiBand: 0, op: [1, 0], dissolve: false,
          });
          continue;
        }
      }
      while (r < fitted.length && fitted[r]!.c1 <= L) r++;
      for (let j = r; j < fitted.length && fitted[j]!.c0 < R; j++) {
        const f = fitted[j]!;
        this.runs.push({ ...f, c0: Math.max(f.c0, L), c1: Math.min(f.c1, R) });
      }
    }
  }
}
