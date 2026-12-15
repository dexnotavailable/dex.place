// Streaming plate tiles: the camera asks for what it can see (and a margin around it);
// workers paint them; finished tiles go into texture-array slots, least recently used
// first out. Empty tiles cost nothing. This replaces the room graph's streaming: the
// world is one continuous plate, painted where you look.

import { TILE } from "../config.ts";
import type { PlaneRenderer } from "../render/planes.ts";
import type { PlaneId, WorldDef } from "../world/types.ts";
import { worldFromJson, type BakeIndex, type BakeInfo } from "./bake.ts";
import { PlateIndex, paintTile } from "./paint.ts";
import { currentWorld } from "../world/current.ts";

interface Entry {
  /** Texture layer, or -1 while painting, or -2 when the tile is empty. */
  layer: number;
  used: number;
  pri: number;
  /** Asked for by a frame drawing it (get), not only ahead of need (want). */
  shown?: boolean;
}

interface Job {
  key: string;
  plane: PlaneId;
  level: number;
  tx: number;
  ty: number;
  pri: number;
}

export const key = (plane: PlaneId, level: number, tx: number, ty: number): string => `${plane}|${level}|${tx}|${ty}`;

/** (round 7) A sprite frame to paint in a worker (render/sprite-paint.ts). */
export interface SpriteJob {
  key: string;
  kind: string;
  p: Record<string, unknown>;
  seed: number;
  frame: number;
  level: number;
}

/** A sprite frame painted by a worker (RGBA), or null when it could not be. */
export interface SpriteDone {
  rgba: Uint8Array;
  w: number;
  h: number;
  ax: number;
  ay: number;
}

/**
 * (engine 10-18, loading) The plate workers, started first thing at boot: worker 0 builds the world (it must anyway,
 * to paint) and hands it to the page, which then never builds it on its own thread (~0.35 s in one task on a desktop
 * CPU, over a second on a phone, on the same thread as the website's "dex" when the world is framed in the page).
 * `world` resolves null when there are no workers or worker 0 fails (the page builds it then).
 */
export interface PlatePool {
  workers: Worker[];
  world: Promise<WorldDef | null>;
  /** (engine, perf) A worker has said it is up (it may say so before the store listens). */
  up: { alive: boolean };
  /** (engine, perf) The world's painted sprites' bounds by sprite id (worker 0 has the painters; the page has not). */
  bounds: Promise<Record<string, [number, number, number, number]> | null>;
  /** Baked plate index fetched once on the page (null in dev or on fetch failure). */
  bakeIndex?: Promise<BakeIndex | null>;
  /** Compare baked tiles against live painters (?bakecheck). */
  bakeCheck?: boolean;
}

export function startPlateWorkers(n = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1)), bake: BakeInfo | null = null): PlatePool {
  const workers: Worker[] = [];
  try {
    if (typeof Worker === "undefined") throw new Error("no workers");
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
      workers.push(w);
    }
  } catch {
    return { workers: [], world: Promise.resolve(null), up: { alive: false }, bounds: Promise.resolve(null) };
  }
  const up = { alive: false };
  for (const w of workers) w.addEventListener("message", (e: MessageEvent<{ alive?: boolean }>) => { if (e.data?.alive) up.alive = true; });
  // Fetch the baked plate index ONCE here instead of once per worker; TileStore owns the pack cache and transfers
  // only each requested tile's compressed bytes to whichever worker is free.
  const bakeIndex = bake?.index
    ? fetch(bake.index).then((r) => (r.ok ? r.text() : null)).then((t) => (t ? (JSON.parse(t) as BakeIndex) : null), () => null)
    : undefined;
  const bakeCheck = !!bake?.check;
  const wb = workers[0]!;
  // Fetch baked world ONCE here and broadcast the parsed WorldDef to every worker (instead of 5x fetches + parses).
  let world: Promise<WorldDef | null>;
  if (bake?.world) {
    for (const w of workers) w.postMessage({ expectWorld: true });
    const url = bake.world;
    world = fetch(url).then((r) => (r.ok ? r.text() : Promise.reject(new Error(`${r.status}`)))).then((t) => {
      performance.mark("tesu:world-built");
      const def = worldFromJson(t);
      for (const w of workers) w.postMessage({ bakeWorld: def });
      return def;
    }).catch(() => {
      for (const w of workers) w.postMessage({ bakeWorld: null });
      return null;
    });
  } else {
    // Dev mode: worker 0 builds the world once and hands it to the page and to its peer workers.
    for (let i = 1; i < workers.length; i++) workers[i]!.postMessage({ expectWorld: true });
    world = new Promise<WorldDef | null>((resolve) => {
      const done = (def: WorldDef | null): void => {
        wb.removeEventListener("message", onMsg);
        wb.removeEventListener("error", onErr);
        for (let i = 1; i < workers.length; i++) workers[i]!.postMessage({ bakeWorld: def });
        resolve(def);
      };
      const onMsg = (e: MessageEvent<{ world?: WorldDef; ms?: number }>): void => {
        if (!e.data || !("world" in e.data)) return;
        performance.mark("tesu:world-built");
        done(e.data.world ?? null);
      };
      const onErr = (): void => done(null);
      wb.addEventListener("message", onMsg);
      wb.addEventListener("error", onErr);
      wb.postMessage({ world: true });
    });
  }
  const bounds = new Promise<Record<string, [number, number, number, number]> | null>((resolve) => {
    const on = (e: MessageEvent<{ spriteBounds?: Record<string, [number, number, number, number]> }>): void => {
      if (!e.data?.spriteBounds) return;
      wb.removeEventListener("message", on);
      resolve(e.data.spriteBounds);
    };
    wb.addEventListener("message", on);
    wb.addEventListener("error", () => resolve(null), { once: true });
    wb.postMessage({ bounds: true });
  });
  return { workers, world, up, bounds, bakeIndex, bakeCheck };
}

export class TileStore {
  private entries = new Map<string, Entry>();
  private free: number[] = [];
  private byLayer: (string | null)[];
  private queue = new Map<string, Job>();
  private sorted: Job[] = [];
  private sortedDirty = true;
  private lastPrune = -999;
  private readyUploads: { key: string; px: Uint8Array; ms: number }[] = [];
  paused = false;
  private workers: { w: Worker; busy: number }[] = [];
  /** (round 7) Sprite frames waiting for a worker, and those being painted (their callbacks). */
  private sprQueue: { job: SpriteJob; done: (r: SpriteDone | null) => void }[] = [];
  private sprWait = new Map<string, (r: SpriteDone | null) => void>();
  sprInFlight = 0;
  /** (engine, perf) The world's painters are loaded on this page (sync painting); set at once in sync mode. */
  private paintersHere = false;
  private loadingPainters: Promise<void> | null = null;
  /** (engine, perf) A worker has said it is up. */
  private up: { alive: boolean } = { alive: false };
  /** (engine, perf) The bake check (?bakecheck): baked tiles equal to the painted ones, and different. */
  bakeSame = 0;
  bakeDiff = 0;
  /** Centralized baked plate index and per-pack byte cache (each pack fetched at most once across all workers). */
  private bakeIndex: BakeIndex | null = null;
  private bakeIndexReady = true;
  private bakeCheck = false;
  private packDone = new Map<number, Uint8Array | null>();
  private packFetch = new Map<number, Promise<void>>();
  sprPainted = 0;
  sprMs = 0;
  private index: PlateIndex | null = null;
  frame = 0;
  painted = 0;
  paintMs = 0;
  evicted = 0;
  inFlight = 0;
  /** Paint on the main thread (no workers, or deterministic captures). */
  sync: boolean;
  /**
   * (the opening) Tiles its camera will draw again, with the T spans it has them on screen: kept while the
   * opening's T (keepT) is at or before the end of one of them, so a frame asked for ahead (the widest frame
   * under TESU) is still there when the camera gets to it. -Infinity: before the press (all kept).
   */
  private keepSpan = new Map<string, [number, number][]>();
  /** Kept tiles that cannot be painted in time once the camera needs them (go last of all). */
  private firm = new Set<string>();
  keepT = -Infinity;
  /** Kept tiles a full store had to let go (the opening's streaming stops asking for them). */
  lost = new Set<string>();

  private planes: PlaneRenderer;

  constructor(planes: PlaneRenderer, opts: { workers?: number; sync?: boolean; pool?: PlatePool | null } = {}) {
    this.planes = planes;
    this.byLayer = new Array(planes.layers).fill(null);
    for (let i = planes.layers - 1; i >= 0; i--) this.free.push(i);
    const n = opts.workers ?? Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
    const spawned = opts.pool?.workers.length ? opts.pool.workers : null;
    this.sync = !!opts.sync || (!spawned && typeof Worker === "undefined");
    if (!this.sync) {
      try {
        if (opts.pool) this.up = opts.pool.up;
        for (let i = 0; i < (spawned ? spawned.length : n); i++) {
          const w = spawned ? spawned[i]! : new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
          const slot = { w, busy: 0 };
          w.onmessage = (e: MessageEvent<{ key: string; px?: ArrayBuffer | null; ms: number; chk?: number; sprite?: true; rgba?: ArrayBuffer | null; w?: number; h?: number; ax?: number; ay?: number }>) => {
            const d = e.data;
            // (the world handed over at boot: startPlateWorkers' own message; a worker saying it is up)
            if (d && "world" in d) return;
            if (d && ("alive" in d || "spriteBounds" in d)) return;
            slot.busy--;
            if (d.sprite) {
              this.sprInFlight--;
              this.sprPainted++;
              this.sprMs += d.ms;
              const done = this.sprWait.get(d.key);
              this.sprWait.delete(d.key);
              done?.(d.rgba ? { rgba: new Uint8Array(d.rgba), w: d.w!, h: d.h!, ax: d.ax!, ay: d.ay! } : null);
              if (!this.paused) this.feedSlot(slot);
              return;
            }
            this.inFlight--;
            if (d.chk) { if (d.chk > 0) this.bakeSame++; else this.bakeDiff++; }
            if (!d.px) {
              this.finish(d.key, null, d.ms);
            } else {
              // Defer texSubImage3D to pump() with a per-frame cap so worker arrivals never spike frame time.
              this.readyUploads.push({ key: d.key, px: new Uint8Array(d.px), ms: d.ms });
            }
            // (engine, perf) the worker that answered gets the next job now, unless paused or upload queue is full.
            if (!this.paused && this.readyUploads.length < 48) this.feedSlot(slot);
          };
          w.onerror = (e) => console.error("plate worker", e.message);
          this.workers.push(slot);
        }
      } catch {
        this.workers = [];
      }
    }
    if (!this.workers.length) this.sync = true;
    // (sync from the start: main.ts built the world here, with its painters)
    this.paintersHere = this.sync;
    if (!this.sync && opts.pool?.bakeIndex) {
      this.bakeCheck = !!opts.pool.bakeCheck;
      this.bakeIndexReady = false;
      void opts.pool.bakeIndex.then((ix) => {
        this.bakeIndex = ix;
        this.bakeIndexReady = true;
        if (!this.sync) {
          this.prefetchQueuedPacks();
          this.feedAll();
        }
      });
    }
  }

  private idx(): PlateIndex {
    if (!this.index) this.index = new PlateIndex(currentWorld());
    return this.index;
  }

  /** Starts a single shared fetch for baked pack `pi` (no-op if already loaded or in flight). */
  private ensurePack(pi: number): void {
    if (this.packDone.has(pi) || this.packFetch.has(pi)) return;
    const url = this.bakeIndex?.packs[pi];
    if (!url) {
      this.packDone.set(pi, null);
      return;
    }
    const p = fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((b) => (b ? new Uint8Array(b) : null), () => null)
      .then((bytes) => {
        this.packDone.set(pi, bytes);
        this.packFetch.delete(pi);
        this.feedAll();
      });
    this.packFetch.set(pi, p);
  }

  private prefetchQueuedPacks(): void {
    if (!this.bakeIndex) return;
    for (const k of this.queue.keys()) {
      const at = this.bakeIndex.tiles[k];
      if (at) this.ensurePack(at[0]);
    }
  }

  private jobReady(j: Job): boolean {
    const at = this.bakeIndex?.tiles[j.key];
    return !at || this.packDone.has(at[0]);
  }

  private dispatchJob(slot: { w: Worker; busy: number }, j: Job): void {
    this.queue.delete(j.key);
    slot.busy++;
    this.inFlight++;
    if (!this.firstSend) this.firstSend = performance.now();
    const at = this.bakeIndex?.tiles[j.key];
    if (at) {
      const bytes = this.packDone.get(at[0]);
      if (bytes) {
        const slice = bytes.slice(at[1], at[1] + at[2]);
        slot.w.postMessage(
          { key: j.key, plane: j.plane, level: j.level, tx: j.tx, ty: j.ty, baked: slice.buffer, check: this.bakeCheck },
          [slice.buffer],
        );
        return;
      }
    }
    slot.w.postMessage({ key: j.key, plane: j.plane, level: j.level, tx: j.tx, ty: j.ty });
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    if (!paused && !this.sync && this.bakeIndexReady) this.feedAll();
  }

  private ensureSorted(): void {
    if (!this.sortedDirty) return;
    // Descending by priority so the lowest pri (most urgent) sits at the tail for O(1) pop.
    this.sorted = [...this.queue.values()].sort((a, b) => b.pri - a.pri);
    this.sortedDirty = false;
  }

  private popReadyJob(): Job | null {
    this.ensureSorted();
    for (let i = this.sorted.length - 1; i >= 0; i--) {
      const j = this.sorted[i]!;
      if (!this.queue.has(j.key)) {
        this.sorted.splice(i, 1);
        continue;
      }
      const e = this.entries.get(j.key);
      if (!e) {
        this.queue.delete(j.key);
        this.sorted.splice(i, 1);
        continue;
      }
      if (!this.jobReady(j)) {
        const at = this.bakeIndex?.tiles[j.key];
        if (at) this.ensurePack(at[0]);
        continue;
      }
      this.sorted.splice(i, 1);
      return j;
    }
    return null;
  }

  private drainUploads(maxUploads: number, budgetMs: number): void {
    if (!this.readyUploads.length) return;
    // Prioritize currently visible (`shown`) tiles ahead of off-screen prefetch tiles when capped.
    if (this.readyUploads.length > maxUploads) {
      this.readyUploads.sort((a, b) => {
        const ea = this.entries.get(a.key), eb = this.entries.get(b.key);
        const sa = ea?.shown ? 0 : 1, sb = eb?.shown ? 0 : 1;
        return sa - sb || (ea?.pri ?? 99) - (eb?.pri ?? 99);
      });
    }
    const t0 = performance.now();
    let done = 0;
    while (this.readyUploads.length && done < maxUploads) {
      if (done > 0 && performance.now() - t0 >= budgetMs) break;
      const item = this.readyUploads.shift()!;
      this.finish(item.key, item.px, item.ms);
      done++;
    }
  }

  /** True when any queued plate tile is urgently needed on screen (or imminent arrival/fall). */
  private hasUrgentTile(): boolean {
    if (!this.queue.size) return false;
    this.ensureSorted();
    for (let i = this.sorted.length - 1; i >= 0; i--) {
      const j = this.sorted[i]!;
      if (this.queue.has(j.key)) return j.pri < 10;
    }
    return false;
  }

  /** Dispatches one queued sprite frame to `slot` if permitted. */
  private dispatchSprite(slot: { w: Worker; busy: number }): boolean {
    if (!this.sprQueue.length || this.sync || slot.busy >= 2) return false;
    const { job, done } = this.sprQueue.shift()!;
    slot.busy++;
    this.sprInFlight++;
    this.sprWait.set(job.key, done);
    try {
      slot.w.postMessage({ sprite: true, ...job });
      return true;
    } catch {
      // (params a worker cannot be sent: painted on the main thread)
      slot.busy--;
      this.sprInFlight--;
      this.sprWait.delete(job.key);
      done(null);
      return false;
    }
  }

  /** Feeds a single worker slot cleanly without starving urgent plate tiles behind sprites. */
  private feedSlot(slot: { w: Worker; busy: number }): void {
    if (this.paused || this.sync) return;
    const urgent = this.hasUrgentTile();
    const maxSpr = urgent ? Math.max(1, Math.floor(this.workers.length / 2)) : this.workers.length;
    if (urgent) {
      while (slot.busy < 2) {
        // Dispatch bounded concurrent sprites (maxSpr) BEFORE refilling tiles so sprQueue (e.g. jetty-face-0..7)
        // is NEVER starved to 0 painted sprites during large tile bursts while 75%+ worker capacity still paints tiles!
        if (this.sprQueue.length && this.sprInFlight < maxSpr && this.dispatchSprite(slot)) continue;
        if (this.feed(slot)) continue;
        break;
      }
      return;
    }
    if (this.sprQueue.length && slot.busy < (this.queue.size ? 1 : 2)) this.dispatchSprite(slot);
    while (slot.busy < 2 && this.feed(slot)) { /* fed */ }
    if (!this.queue.size) {
      while (slot.busy < 2 && this.dispatchSprite(slot)) { /* fed */ }
    }
  }

  private feedAll(): void {
    if (this.paused || this.sync || !this.bakeIndexReady || this.readyUploads.length >= 48) return;
    const urgent = this.hasUrgentTile();
    const maxSpr = urgent ? Math.max(1, Math.floor(this.workers.length / 2)) : this.workers.length;
    if (urgent) {
      // Pass 1: give every idle worker an urgent on-screen tile FIRST so sky holes never wait behind slow sprites.
      for (const slot of this.workers) {
        if (slot.busy < 1) this.feed(slot);
      }
      // Pass 2: allow bounded concurrent sprite painting alongside tiles (never starving tile slots!).
      for (const slot of this.workers) {
        if (slot.busy < 2 && this.sprQueue.length && this.sprInFlight < maxSpr) this.dispatchSprite(slot);
      }
      // Pass 3: top up every remaining worker slot with plate tiles.
      for (const slot of this.workers) {
        while (slot.busy < 2 && this.feed(slot)) { /* fed */ }
      }
      return;
    }
    if (this.sprQueue.length) {
      const most = this.queue.size ? 1 : 2;
      for (const slot of this.workers) {
        while (slot.busy < most && this.sprQueue.length) this.dispatchSprite(slot);
      }
    }
    if (!this.queue.size) return;
    for (const slot of this.workers) {
      while (slot.busy < 2 && this.feed(slot)) { /* fed */ }
    }
  }

  /**
   * The layer of a tile if it is painted, -2 if it is empty, or -1 if it is not ready yet
   * (it is then requested at this priority; lower is sooner).
   */
  get(plane: PlaneId, level: number, tx: number, ty: number, pri: number): number {
    const k = key(plane, level, tx, ty);
    const e = this.entries.get(k);
    if (e) {
      e.used = this.frame;
      e.shown = true;
      if (e.layer === -1) {
        const j = this.queue.get(k);
        if (j && pri < j.pri) {
          j.pri = pri;
          this.sortedDirty = true;
        }
      }
      return e.layer;
    }
    this.entries.set(k, { layer: -1, used: this.frame, pri, shown: true });
    this.queue.set(k, { key: k, plane, level, tx, ty, pri });
    this.sortedDirty = true;
    const at = this.bakeIndex?.tiles[k];
    if (at) this.ensurePack(at[0]);
    return -1;
  }

  /** A tile's layer if painted (-2 empty), else -1; never requests. */
  peek(plane: PlaneId, level: number, tx: number, ty: number): number {
    const e = this.entries.get(key(plane, level, tx, ty));
    if (!e) return -1;
    if (e.layer >= 0) e.used = this.frame;
    return e.layer;
  }

  /** Asks for a tile ahead of need (prefetch) without marking it used this frame. */
  want(plane: PlaneId, level: number, tx: number, ty: number, pri: number): void {
    const k = key(plane, level, tx, ty);
    const prev = this.entries.get(k);
    if (prev) {
      if (prev.layer === -1) {
        prev.used = Math.max(prev.used, this.frame - 1);
        if (pri < prev.pri) prev.pri = pri;
        const j = this.queue.get(k);
        if (j && pri < j.pri) {
          j.pri = pri;
          this.sortedDirty = true;
        }
      }
      return;
    }
    this.entries.set(k, { layer: -1, used: this.frame - 1, pri });
    this.queue.set(k, { key: k, plane, level, tx, ty, pri });
    this.sortedDirty = true;
    const at = this.bakeIndex?.tiles[k];
    if (at) this.ensurePack(at[0]);
  }

  /** A tile's state without touching it: its layer, -1 asked for, -2 empty, undefined unknown. */
  layerOf(k: string): number | undefined {
    return this.entries.get(k)?.layer;
  }

  /** (the opening) Keeps a tile from T `from` to `until` (see keepSpan; a tile may have several spans). */
  keep(k: string, from: number, until: number, firm = false): void {
    if (firm) this.firm.add(k);
    const s = this.keepSpan.get(k);
    if (!s) {
      this.keepSpan.set(k, [[from, until]]);
      return;
    }
    if (s.some((v) => v[0] === from && v[1] === until)) return;
    s.push([from, until]);
    s.sort((a, b) => a[0] - b[0]);
  }

  /** (the opening) Lets every kept tile go (the hand-back, or a new plan). */
  clearKeep(): void {
    this.keepSpan.clear();
    this.firm.clear();
    this.lost.clear();
    this.keepT = -Infinity;
  }

  /** Whether a tile is kept now. */
  isKept(k: string): boolean {
    return !!this.kept(k);
  }

  /** The span a tile is kept for now (the first not yet over), or null. */
  private kept(k: string): [number, number] | null {
    const s = this.keepSpan.get(k);
    if (!s) return null;
    for (const v of s) if (v[1] >= this.keepT) return v;
    return null;
  }

  /** Kept tiles that hold a layer now (painted, not empty). */
  keptLayers(): number {
    let n = 0;
    for (const k of this.keepSpan.keys()) {
      const e = this.entries.get(k);
      if (e && e.layer >= 0 && this.kept(k)) n++;
    }
    return n;
  }

  /** Painted tiles holding a layer. */
  get layersUsed(): number {
    return this.byLayer.length - this.free.length;
  }

  /**
   * (round 7, performance) Paints a sprite frame in a worker; done() gets the pixels (or null) on a
   * later task. False when there are no workers (the caller paints it on the main thread).
   */
  paintSprite(job: SpriteJob, done: (r: SpriteDone | null) => void): boolean {
    if (this.sync || !this.workers.length) return false;
    // Structural walkway/deck sprites (`op.jetty`: jetty-face-0..7, hp-jetty-face-*) jump to the front of sprQueue
    // ahead of multi-frame ambient ripples/birds/mist so walkable wooden planks paint immediately!
    if (job.kind === "op.jetty") this.sprQueue.unshift({ job, done });
    else this.sprQueue.push({ job, done });
    return true;
  }

  /** Jobs waiting, painting, or awaiting budgeted GPU upload. */
  get pending(): number {
    return this.queue.size + this.inFlight + this.readyUploads.length;
  }

  private finish(k: string, px: Uint8Array | null, ms: number): void {
    this.painted++;
    this.paintMs += ms;
    const e = this.entries.get(k);
    if (!e) return;
    if (!px) {
      e.layer = -2;
      return;
    }
    // a kept tile may take the layer of one kept for later; a tile on screen now, of any kept for later
    const span = this.kept(k);
    const layer = this.alloc(span ? span[0] : e.shown && e.used >= this.frame - 2 ? -Infinity : null);
    if (layer < 0) {
      // no room: forget it; it is asked for again when needed
      this.entries.delete(k);
      if (this.keepSpan.has(k)) this.lost.add(k);
      return;
    }
    this.byLayer[layer] = k;
    e.layer = layer;
    this.planes.upload(layer, px);
  }

  /**
   * A layer for a new tile: a free one, else the least recently used painted tile not drawn this frame. Tiles
   * the opening keeps go last, and only for a tile needed before them (`needFrom`: the T a kept tile is needed
   * from, -Infinity for one on screen now; null: never); then the one needed latest (a firm one only when no
   * other will do), never one needed within the next half second.
   */
  private alloc(needFrom: number | null = null): number {
    const f = this.free.pop();
    if (f !== undefined) return f;
    let worst = -1, age = -1, kWorst = -1, kFrom = -Infinity, fWorst = -1, fFrom = -Infinity;
    const need = needFrom ?? Infinity;
    for (let i = 0; i < this.byLayer.length; i++) {
      const k = this.byLayer[i];
      if (!k) continue;
      const e = this.entries.get(k);
      if (!e) continue;
      const a = this.frame - e.used;
      if (a <= 0) continue;
      const s = this.keepSpan.size ? this.kept(k) : null;
      if (s) {
        if (s[0] > this.keepT + 0.5 && s[0] > need) {
          if (!this.firm.has(k)) {
            if (s[0] > kFrom) { kFrom = s[0]; kWorst = i; }
          } else if (s[0] > fFrom) { fFrom = s[0]; fWorst = i; }
        }
        continue;
      }
      if (a > age) { age = a; worst = i; }
    }
    if (worst < 0) worst = kWorst;
    if (worst < 0) worst = fWorst;
    if (worst < 0) return -1;
    const old = this.byLayer[worst]!;
    this.entries.delete(old);
    this.byLayer[worst] = null;
    this.evicted++;
    return worst;
  }

  private firstSend = 0;

  /** Workers that never answer (a blocked module worker) hand over to the main thread. */
  private watchdog(): void {
    // (engine, perf) a worker that is up but still fetching or painting is not a dead one: with the bake the first
    // tile can wait on its pack over a slow line, so only workers that never started count
    if (this.sync || !this.firstSend || this.painted > 0 || this.up.alive || performance.now() - this.firstSend < 4000) return;
    console.warn("plate workers did not answer; painting on the main thread");
    for (const s of this.workers) s.w.terminate();
    this.workers = [];
    this.sync = true;
    this.inFlight = 0;
    this.bakeIndexReady = true;
    this.packFetch.clear();
    this.packDone.clear();
    // sprite frames asked of them are painted on the main thread instead
    const waiting = [...this.sprWait.values(), ...this.sprQueue.map((q) => q.done)];
    this.sprWait.clear();
    this.sprQueue = [];
    this.sprInFlight = 0;
    for (const done of waiting) done(null);
    for (const [k, e] of this.entries) if (e.layer === -1 && !this.queue.has(k)) this.entries.delete(k);
  }

  /** (engine, perf) One worker's next job: pops the highest-priority ready job from the cached sorted tail. */
  private feed(slot: { w: Worker; busy: number }): boolean {
    if (this.paused || this.sync || !this.bakeIndexReady || slot.busy >= 2 || !this.queue.size || this.readyUploads.length >= 48) return false;
    const best = this.popReadyJob();
    if (!best) return false;
    this.dispatchJob(slot, best);
    return true;
  }

  /** Round 81 + Round 83 Pass 2 (W-HUNT-83-01): Purge ALL unstarted queue entries (including stale `firm` tiles
   *  from the pre-warp viewport!) on place() teleports so newly visible tiles dispatch immediately with 0 queue lag! */
  dropStaleQueue(): void {
    if (!this.queue.size) return;
    for (const [k] of this.queue) {
      this.queue.delete(k);
      this.firm.delete(k);
      const e = this.entries.get(k);
      if (e && e.layer === -1) this.entries.delete(k);
    }
    this.sortedDirty = true;
  }

  /** Sends queued jobs to idle workers (or paints within a budget on the main thread) and drains budgeted GPU uploads. */
  pump(budgetMs = 6, maxUploads = 16): void {
    this.watchdog();
    if (this.paused) return;
    this.drainUploads(maxUploads, maxUploads <= 4 ? 3 : Math.min(12, budgetMs));
    // drop requests nobody has looked at for a while (the camera moved on); amortized every 30 frames
    if (this.queue.size && (this.sync || this.frame - this.lastPrune >= 30)) {
      this.lastPrune = this.frame;
      for (const [k, j] of this.queue) {
        const e = this.entries.get(k);
        const at = this.bakeIndex?.tiles[k];
        const waitingPack = !this.bakeIndexReady || (!!at && this.packFetch.has(at[0]));
        if (!e || (!waitingPack && this.frame - e.used > 90 && !(this.keepSpan.size && this.kept(k)))) {
          this.queue.delete(k);
          this.entries.delete(k);
          this.sortedDirty = true;
        } else if (e.pri < j.pri) {
          j.pri = e.pri;
          this.sortedDirty = true;
        }
      }
    }
    if (!this.sync && !this.bakeIndexReady) {
      if (this.queue.size && !this.firstSend) this.firstSend = performance.now();
      // Still allow sprites while waiting on the baked tile index
      if (this.sprQueue.length) {
        for (const slot of this.workers) {
          while (slot.busy < 1 && this.sprQueue.length) this.dispatchSprite(slot);
        }
      }
      return;
    }
    if (this.sync) {
      if (!this.queue.size) return;
      // (engine, perf) the page loads the world's painters only when it paints itself (the workers stopped)
      if (!this.paintersHere) {
        this.loadingPainters ??= import("../world/index.ts").then(() => { this.paintersHere = true; });
        return;
      }
      this.ensureSorted();
      const t0 = performance.now();
      while (this.sorted.length) {
        if (performance.now() - t0 > budgetMs) break;
        const j = this.sorted.pop()!;
        if (!this.queue.delete(j.key)) continue;
        const s = performance.now();
        const px = paintTile(this.idx(), j.plane, j.level, j.tx, j.ty);
        this.finish(j.key, px, performance.now() - s);
      }
      return;
    }
    this.feedAll();
  }

  /** Paints everything queued now, on the main thread (tools, tests, a stalled worker). */
  drain(): void {
    while (this.readyUploads.length) {
      const item = this.readyUploads.shift()!;
      this.finish(item.key, item.px, item.ms);
    }
    for (const j of [...this.queue.values()]) {
      this.queue.delete(j.key);
      const px = paintTile(this.idx(), j.plane, j.level, j.tx, j.ty);
      this.finish(j.key, px, 0);
    }
    this.sorted.length = 0;
    this.sortedDirty = false;
  }

  stats(): string {
    let used = 0, empty = 0;
    for (const e of this.entries.values()) {
      if (e.layer >= 0) used++;
      else if (e.layer === -2) empty++;
    }
    return `tiles ${used}/${this.byLayer.length} empty ${empty} queue ${this.queue.size} busy ${this.inFlight} painted ${this.painted} (${(this.paintMs / Math.max(1, this.painted)).toFixed(1)} ms) evicted ${this.evicted}${this.keepSpan.size ? ` kept ${this.keptLayers()}/${this.keepSpan.size}` : ""} sprites ${this.sprPainted} (${(this.sprMs / Math.max(1, this.sprPainted)).toFixed(1)} ms)${this.bakeSame + this.bakeDiff ? ` baked-check ${this.bakeSame} same ${this.bakeDiff} different` : ""}`;
  }
}

/** Tile index range covering art px [a, b). */
export function tileRange(a: number, b: number): [number, number] {
  return [Math.floor(a / TILE), Math.floor((b - 1) / TILE)];
}
