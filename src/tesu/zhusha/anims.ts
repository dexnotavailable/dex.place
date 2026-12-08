// Character drawings in Tesu through the sprite contract (lanes/anim/SPRITE-CONTRACT.md): every slot that
// has an anim.json under public/assets/zhusha/<slot>/ (her) or public/assets/cast/<who>/<slot>/ (the cast,
// src/tesu/cast/) is loaded at start, trimmed and packed into one atlas, and drawn with nearest-neighbour
// scaling at her drawn height (feel.json charScale) at every camera zoom: 128 px art, one path, no second
// set (Dex 10-18). A role whose slot is missing draws the white box (draw.ts). Data-driven: a new move is a
// new folder, no code change.

import type { SpriteSheet } from "../../lab/engine/renderer.ts";
import type { WorldRenderer } from "../../world/render/renderer.ts";
import { artMarks, headOf, opaqueBox, timeline, validateAnim, type AnimDef, type ArtMarks } from "./contract.ts";
import { FEEL } from "./controller.ts";
import { lipStrips, type Lip } from "./lip.ts";
import { slotFor, SLOTS, type RoleDef } from "./roles.ts";
import { artTransform, type PlayView } from "./units.ts";
import { PHASE1_SLOTS, PHASE2_PRIORITY, isUltSlot, type PackedGroup, type PackedSlot } from "./atlas-types.ts";
import { cleanETapDischarge, cleanSkillQBeam } from "../fx/sharpen.ts";
import ART from "virtual:tesu-art";
import ZHUSHA_ATLAS from "virtual:tesu-zhusha-atlas";

/**
 * (lane C 10-19) The query that versions a drawing folder's files ("/assets/zhusha/idle" -> "?v=<content hash>"): the
 * server and Cloudflare keep /assets/ for a year, so a changed drawing needs a new URL. Empty on the dev server.
 */
export function artQuery(dir: string): string {
  const v = ART[dir.replace(/\/+$/, "")];
  return v ? `?v=${v}` : "";
}

export { PHASE1_SLOTS, SLOTS, isUltSlot, type RoleDef };

/** Slots present at build time, from public/assets/zhusha/<slot>/anim.json (a missing one is never fetched). */
export const PRESENT: string[] = Object.keys(import.meta.glob("/public/assets/zhusha/*/anim.json"))
  .map((k) => k.split("/")[4] ?? "")
  .filter(Boolean)
  .sort();

export const BASE = "/assets/zhusha/";
const ATLAS = 2048;

export interface Drawing {
  /** Atlas page. */
  sheet: number;
  /** Rect in the atlas, and its top-left from the pivot (art px). */
  r: [number, number, number, number];
  off: [number, number];
  ticks: number;
  start: number;
  /** The head from the soles (art px, facing right), for the hat's talisman. */
  head: [number, number] | null;
}

export interface Slot {
  id: string;
  def: AnimDef;
  loop: boolean;
  total: number;
  starts: number[];
  drawings: Drawing[];
  sheets: SpriteSheet[];
  /** Ticks into the clip where each marked hit drawing starts. */
  hitTicks: number[];
  /** The drawings' marks as clip ticks (apex, active, root motion, cancel windows). */
  marks: ArtMarks;
}

export class AnimSet {
  readonly slots: Map<string, Slot>;
  readonly failed: string[];
  /** Resolves once Phase 2 background-streamed slots have finished loading. */
  readonly ready: Promise<void>;

  constructor(slots: Map<string, Slot>, failed: string[] = [], ready: Promise<void> = Promise.resolve()) {
    this.slots = slots;
    this.failed = failed;
    this.ready = ready;
  }

  /** The slot a role plays in this form (roles.ts: the form's own, else its normal drawing; null: the white box). */
  forRole(role: string, ult: boolean): { slot: Slot; def: RoleDef } | null {
    const def = SLOTS.roles[role];
    const id = def ? slotFor(role, ult, (s) => this.slots.has(s)) : null;
    const slot = id ? this.slots.get(id) : undefined;
    return def && slot ? { slot, def } : null;
  }

  get size(): number {
    return this.slots.size;
  }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      if (typeof img.decode === "function") img.decode().catch(() => {}).then(() => resolve(img));
      else resolve(img);
    };
    img.onerror = () => reject(new Error(`could not load ${url}`));
    img.src = url;
  });
}

function yieldTurn(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof MessageChannel !== "undefined") {
      const c = new MessageChannel();
      c.port1.onmessage = () => resolve();
      c.port2.postMessage(0);
    } else {
      setTimeout(resolve, 0);
    }
  });
}

/** A shelf packer over atlases of ATLAS x ATLAS px. */
class Packer {
  pages: { canvas: HTMLCanvasElement; g: CanvasRenderingContext2D }[] = [];
  private x = 0;
  private y = 0;
  private row = 0;

  place(w: number, h: number): [number, number, number] {
    if (!this.pages.length || this.x + w > ATLAS) {
      this.x = 0;
      this.y += this.row;
      this.row = 0;
    }
    if (!this.pages.length || this.y + h > ATLAS) {
      const canvas = document.createElement("canvas");
      canvas.width = ATLAS;
      canvas.height = ATLAS;
      this.pages.push({ canvas, g: canvas.getContext("2d", { willReadFrequently: true })! });
      this.x = this.y = this.row = 0;
    }
    const at: [number, number, number] = [this.pages.length - 1, this.x, this.y];
    this.x += w + 1;
    this.row = Math.max(this.row, h + 1);
    return at;
  }
}

function slotFromPacked(id: string, packed: PackedSlot, pageSheets: Map<number, SpriteSheet>): Slot {
  const def = packed.def;
  const { starts, total } = timeline(def.frames);
  const sheetMap = new Map<number, number>();
  const sheets: SpriteSheet[] = [];
  const drawings: Drawing[] = packed.drawings.map((pd, i) => {
    let local = sheetMap.get(pd.p);
    if (local === undefined) {
      const sh = pageSheets.get(pd.p);
      if (!sh) throw new Error(`${id}: missing atlas page ${pd.p}`);
      local = sheets.length;
      sheetMap.set(pd.p, local);
      sheets.push(sh);
    }
    return {
      sheet: local,
      r: pd.r,
      off: pd.o,
      ticks: def.frames[i]!.ticks,
      start: starts[i]!,
      head: pd.h,
    };
  });
  const marks = artMarks(def);
  return { id, def, loop: !!def.loop, total, starts, drawings, sheets, hitTicks: marks.hitTicks, marks };
}

/** Shared per-renderer cache of uploaded atlas page textures by URL so direct loadSlot() calls reuse GPU textures. */
const atlasSheetCache = new WeakMap<WorldRenderer, Map<string, Promise<SpriteSheet>>>();

type CleanAtlasFrame = { kind: "e_tap" | "skill_q"; r: [number, number, number, number]; o: [number, number]; idx: number };

/**
 * Generates a lightweight 2D silhouette-edge normal texture for a packed sprite sheet so SPRITE_FS
 * renders crisp 1px directional & lantern-facing rim highlights without muddying baked anime shading.
 */
function buildSpriteNormal(r: WorldRenderer, src: HTMLCanvasElement): SpriteSheet["normal"] {
  const w = src.width, h = src.height;
  if (w <= 0 || h <= 0 || typeof document === "undefined") return r.flatNormal;
  const g = src.getContext("2d", { willReadFrequently: true });
  if (!g) return r.flatNormal;
  const data = g.getImageData(0, 0, w, h).data;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const og = out.getContext("2d")!;
  const img = og.createImageData(w, h);
  const dst = img.data;
  const isEmpty = (x: number, y: number): boolean => x < 0 || y < 0 || x >= w || y >= h || data[(y * w + x) * 4 + 3]! < 128;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (data[i + 3]! < 128) continue;
      const maxC = Math.max(data[i]!, data[i + 1]!, data[i + 2]!);
      // The silhouette's own edge (an empty pixel beside it) counts as ink too, whatever its colour: the rim lands on
      // the first pixel inside the ink, so it always sits inside a frame. Most of the cast (and half of Zhusha's edge)
      // have no near-black outline, and the rim painted their outermost pixel: a bright line round the figure that
      // read as a cut-out glow (Dex 12-09: "some have this weird white edge").
      if (maxC < 26 || isEmpty(x - 1, y) || isEmpty(x + 1, y) || isEmpty(x, y - 1) || isEmpty(x, y + 1)) {
        dst[i] = 128; dst[i + 1] = 128; dst[i + 2] = 255; dst[i + 3] = 0;
        continue;
      }
      // Outward silhouette direction over a 2px ring so the pixels just inside the edge get clean rim normals
      let gx = 0, gy = 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (dx === 0 && dy === 0) continue;
          const d2 = dx * dx + dy * dy;
          if (d2 > 5) continue;
          if (isEmpty(x + dx, y + dy)) {
            const wgt = d2 <= 2 ? 1.0 : 0.45;
            gx += dx * wgt;
            gy += dy * wgt;
          }
        }
      }
      const len = Math.hypot(gx, gy);
      if (len > 0.25) {
        const nx = (gx / len) * 0.68;
        const ny = (gy / len) * 0.68;
        const nz = 0.73;
        dst[i] = Math.round(128 + nx * 127);
        dst[i + 1] = Math.round(128 + ny * 127);
        dst[i + 2] = Math.round(128 + nz * 127);
        dst[i + 3] = 255;
      } else {
        dst[i] = 128; dst[i + 1] = 128; dst[i + 2] = 255; dst[i + 3] = 255;
      }
    }
  }
  og.putImageData(img, 0, 0);
  return r.texture(out);
}

function makeSpriteSheet(r: WorldRenderer, src: HTMLImageElement | HTMLCanvasElement): SpriteSheet {
  if (typeof document === "undefined") return { albedo: r.texture(src), normal: r.flatNormal, keyInfluence: 0.22 };
  let c: HTMLCanvasElement;
  if (src instanceof HTMLCanvasElement) {
    c = src;
  } else {
    c = document.createElement("canvas");
    c.width = src.naturalWidth;
    c.height = src.naturalHeight;
    c.getContext("2d", { willReadFrequently: true })!.drawImage(src, 0, 0);
  }
  return { albedo: r.texture(c), normal: buildSpriteNormal(r, c), keyInfluence: 0.22 };
}

function loadAtlasSheet(
  r: WorldRenderer,
  url: string,
  yieldUpload = false,
  cleanFrames?: readonly CleanAtlasFrame[],
): Promise<SpriteSheet> {
  let byUrl = atlasSheetCache.get(r);
  if (!byUrl) {
    byUrl = new Map();
    atlasSheetCache.set(r, byUrl);
  }
  const existing = byUrl.get(url);
  if (existing) return existing;
  const pending = loadImage(url).then(async (img) => {
    if (yieldUpload) await yieldTurn();
    if (cleanFrames?.length) {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const g = c.getContext("2d", { willReadFrequently: true })!;
      g.drawImage(img, 0, 0);
      const data = g.getImageData(0, 0, c.width, c.height);
      for (const fr of cleanFrames) {
        if (fr.kind === "e_tap") cleanETapDischarge(data.data, c.width, fr.r[0], fr.r[1], fr.r[2], fr.r[3], fr.o[0], fr.o[1], fr.idx);
        else cleanSkillQBeam(data.data, c.width, fr.r[0], fr.r[1], fr.r[2], fr.r[3], fr.o[0], fr.o[1], fr.idx);
      }
      g.putImageData(data, 0, 0);
      return makeSpriteSheet(r, c);
    }
    return makeSpriteSheet(r, img);
  });
  byUrl.set(url, pending);
  pending.catch(() => byUrl.delete(url));
  return pending;
}

/** Loads a build-packed lossless atlas group, inserting each slot into `slots` as soon as its atlas page(s) finish uploading. */
async function loadPackedGroup(
  r: WorldRenderer,
  group: PackedGroup,
  slots: Map<string, Slot>,
  yieldBetweenPages: boolean,
): Promise<void> {
  const pageSheets = new Map<number, SpriteSheet>();
  const pending = new Map<string, { packed: PackedSlot; need: Set<number> }>();
  for (const [id, packed] of Object.entries(group.slots)) {
    if (slots.has(id)) continue;
    pending.set(id, { packed, need: new Set(packed.drawings.map((d) => d.p)) });
  }
  if (!pending.size) return;

  const commitReady = (): void => {
    for (const [id, item] of pending) {
      let ready = true;
      for (const p of item.need) if (!pageSheets.has(p)) { ready = false; break; }
      if (!ready) continue;
      slots.set(id, slotFromPacked(id, item.packed, pageSheets));
      pending.delete(id);
    }
  };

  const eTap = group.slots["e_tap"];
  const skillQ = group.slots["skill_q"];
  await Promise.all(group.pages.map(async (url, idx) => {
    try {
      const cleanFrames: CleanAtlasFrame[] = [
        ...(eTap ? eTap.drawings.flatMap((d, fi) => (d.p === idx ? [{ kind: "e_tap" as const, r: d.r, o: d.o, idx: fi }] : [])) : []),
        ...(skillQ ? skillQ.drawings.flatMap((d, fi) => (d.p === idx ? [{ kind: "skill_q" as const, r: d.r, o: d.o, idx: fi }] : [])) : []),
      ];
      const sheet = await loadAtlasSheet(r, url, yieldBetweenPages && idx > 0, cleanFrames.length ? cleanFrames : undefined);
      pageSheets.set(idx, sheet);
      commitReady();
    } catch (e) {
      console.warn(`zhusha: atlas page ${url} failed, will fall back to raw frames:`, e instanceof Error ? e.message : e);
    }
  }));
}

/** Loads one slot from `${base}${id}/` (anim.json + its drawings), validated against the contract. */
export async function loadSlot(r: WorldRenderer, base: string, id: string): Promise<Slot> {
  // In prod builds, reuse pre-packed lossless Phase 1 atlas if asked directly for a Zhusha Phase 1 slot.
  const atlas = base === BASE ? ZHUSHA_ATLAS : null;
  const packed = atlas?.phase1.slots[id];
  if (packed && atlas) {
    try {
      const needed = [...new Set(packed.drawings.map((d) => d.p))];
      const pageSheets = new Map<number, SpriteSheet>();
      await Promise.all(needed.map(async (p) => {
        const url = atlas.phase1.pages[p];
        if (!url) throw new Error(`missing page ${p}`);
        pageSheets.set(p, await loadAtlasSheet(r, url));
      }));
      return slotFromPacked(id, packed, pageSheets);
    } catch {
      /* fall through to raw PNG path */
    }
  }
  const q = artQuery(`${base}${id}`);
  // versioned (immutable, cacheable) in a build; fresh from the dev server
  const res = await fetch(`${base}${id}/anim.json${q}`, q ? {} : { cache: "no-cache" });
  if (!res.ok) throw new Error(`${id}: anim.json HTTP ${res.status}`);
  // a slot-in --local drop shows on the dev server only
  const def = validateAnim(await res.json(), id, { allowLocal: import.meta.env.DEV });
  const [pvx, pvy] = [Math.round(def.pivot[0]), Math.round(def.pivot[1])];
  const imgs = await Promise.all(def.frames.map((f) => loadImage(`${base}${id}/${f.file}${q}`)));
  const { starts, total } = timeline(def.frames);
  const pack = new Packer();
  const scratch = document.createElement("canvas");
  const sg = scratch.getContext("2d", { willReadFrequently: true })!;
  const drawings: Drawing[] = [];
  imgs.forEach((img, i) => {
    const w = img.naturalWidth, h = img.naturalHeight;
    scratch.width = w;
    scratch.height = h;
    sg.clearRect(0, 0, w, h);
    sg.drawImage(img, 0, 0);
    const imgData = sg.getImageData(0, 0, w, h);
    const data = imgData.data;
    const [x0, y0, x1, y1] = opaqueBox(data, w, h) ?? [pvx, pvy, pvx + 1, pvy + 1];
    const bw = x1 - x0, bh = y1 - y0;
    const [page, ax, ay] = pack.place(bw, bh);
    if (id === "e_tap" || id === "skill_q") {
      if (id === "e_tap") cleanETapDischarge(data, w, x0, y0, bw, bh, x0 - pvx, y0 - pvy, i);
      else cleanSkillQBeam(data, w, x0, y0, bw, bh, x0 - pvx, y0 - pvy, i);
      sg.putImageData(imgData, 0, 0);
      pack.pages[page]!.g.drawImage(scratch, x0, y0, bw, bh, ax, ay, bw, bh);
    } else {
      pack.pages[page]!.g.drawImage(img, x0, y0, bw, bh, ax, ay, bw, bh);
    }
    const hd = headOf(data, w, h, pvx, def.figure_h);
    drawings.push({
      sheet: page,
      r: [ax, ay, bw, bh],
      off: [x0 - pvx, y0 - pvy],
      ticks: def.frames[i]!.ticks,
      start: starts[i]!,
      head: hd ? [hd[0] - pvx, hd[1] - pvy] : null,
    });
  });
  const marks = artMarks(def);
  return {
    id, def, loop: !!def.loop, total, starts, drawings,
    sheets: pack.pages.map((p) => makeSpriteSheet(r, p.canvas)),
    hitTicks: marks.hitTicks,
    marks,
  };
}

/** Slots active in this build (drops ult-only slots when ult is disabled and unused finisherReturn spin). */
export function activeSlots(present: readonly string[] = PRESENT): string[] {
  return present.filter((id) => {
    if (FEEL.ult.enabled === false && isUltSlot(id)) return false;
    if (!FEEL.windDown.finisherReturn && id === "guard_to_rest") return false;
    return true;
  });
}

async function loadRawSlots(r: WorldRenderer, ids: readonly string[], slots: Map<string, Slot>, failed: string[], batchSize = 0): Promise<void> {
  const loadOne = async (id: string): Promise<void> => {
    if (slots.has(id)) return;
    try {
      slots.set(id, await loadSlot(r, BASE, id));
    } catch (e) {
      failed.push(id);
      console.warn(`zhusha: slot ${id} left as the white box:`, e instanceof Error ? e.message : e);
    }
  };
  if (batchSize <= 0) {
    await Promise.all(ids.map(loadOne));
    return;
  }
  for (let i = 0; i < ids.length; i += batchSize) {
    await Promise.all(ids.slice(i, i + batchSize).map(loadOne));
  }
}

/**
 * 2-stage Zhusha loader:
 * - Phase 1 (boot-blocking): essential opening + base locomotion slots (opening_ofuda, idle, walk, run),
 *   served from a single build-packed lossless atlas in production (~116 KB, 0 getImageData).
 * - Phase 2 (background streaming): remaining active combat/reaction slots stream immediately after boot
 *   into the live `AnimSet.slots` map (2 lossless atlas pages in production, batched raw frames in dev).
 * Set `opts.eager = true` (e.g. `?manual`) to await Phase 2 before returning.
 */
export async function loadAnims(r: WorldRenderer, opts: { eager?: boolean } = {}): Promise<AnimSet> {
  const active = activeSlots();
  const activeSet = new Set(active);
  const phase1Ids = PHASE1_SLOTS.filter((id) => activeSet.has(id));
  const phase1Set = new Set<string>(phase1Ids);
  const p2Rank = new Map<string, number>(PHASE2_PRIORITY.map((id, i) => [id, i]));
  const phase2Ids = active
    .filter((id) => !phase1Set.has(id))
    .sort((a, b) => (p2Rank.get(a) ?? 999) - (p2Rank.get(b) ?? 999) || (a < b ? -1 : 1));

  const slots = new Map<string, Slot>();
  const failed: string[] = [];

  // --- Phase 1 (boot-blocking): opening_ofuda, idle, walk, run ---
  if (ZHUSHA_ATLAS?.phase1.pages.length) {
    await loadPackedGroup(r, ZHUSHA_ATLAS.phase1, slots, false);
  }
  const missingP1 = phase1Ids.filter((id) => !slots.has(id));
  if (missingP1.length) await loadRawSlots(r, missingP1, slots, failed);

  // --- Phase 2 (background streaming): remaining active slots ---
  const streamPhase2 = async (): Promise<void> => {
    if (!phase2Ids.length) return;
    if (!opts.eager) await yieldTurn();
    if (ZHUSHA_ATLAS?.phase2Manifest) {
      try {
        const res = await fetch(ZHUSHA_ATLAS.phase2Manifest);
        if (!res.ok) throw new Error(`phase2 manifest HTTP ${res.status}`);
        const group = (await res.json()) as PackedGroup;
        await loadPackedGroup(r, group, slots, !opts.eager);
      } catch (e) {
        console.warn("zhusha: phase2 atlas failed, falling back to raw frames:", e instanceof Error ? e.message : e);
      }
    }
    const missingP2 = phase2Ids.filter((id) => !slots.has(id));
    if (missingP2.length) await loadRawSlots(r, missingP2, slots, failed, opts.eager ? 0 : 4);
  };

  const ready = streamPhase2();
  const animSet = new AnimSet(slots, failed, ready);
  if (opts.eager) await ready;
  return animSet;
}

/**
 * Draws drawing `index` of a slot with its pivot at world (x, y), at `a` world px per art px (units.ts artPx),
 * nearest-neighbour, on the play plane's transform for this pass; leaves that transform set again.
 */
export function drawArt(
  r: WorldRenderer, view: PlayView, slot: Slot, index: number, x: number, y: number, flip: boolean, a: number,
  o: { tint?: [number, number, number, number]; opacity?: number; clipY?: number | null; lip?: { lip: Lip; band: number } | null; lit?: number; rot?: number } = {},
): void {
  const d = slot.drawings[index];
  const sheet = d ? slot.sheets[d.sheet] : undefined;
  if (!d || !sheet) return;
  const xf = artTransform(view, r.camX, r.camY, x, y, a);
  const [sx, sy, sw, sh0] = d.r;
  // (lane E 10-20) clipY: nothing of the drawing below this world y (the ground in front of her feet); its row k sits
  // at world y = pivot + (off + k) x a
  const sh = o.clipY === undefined || o.clipY === null ? sh0 : Math.max(0, Math.min(sh0, Math.ceil((o.clipY - Math.round(y)) / a - d.off[1])));
  if (sh <= 0) { r.setTransform(view.s, view.focus, view.mirror); return; }
  const lit = o.lit ?? 0;
  const rot = o.rot && Math.abs(o.rot) > 1e-4 ? o.rot : undefined;
  const pivot: [number, number] | undefined = rot ? [xf.q[0], xf.q[1]] : undefined;
  r.setTransform(xf.z, xf.focus, view.mirror, true);
  if (o.lip && (o.lip.lip.ahead !== null || o.lip.lip.behind !== null)) {
    // (dive 10-21) the chop's floor splash stops where the floor under it ends (lip.ts): column strips, the ones past
    // the floor's end without their bottom band (the drawing's own columns, facing right; flipped strips mirror back)
    for (const st of lipStrips(sw, sh, d.off, o.lip.lip, o.lip.band)) {
      if (st.rows <= 0) continue;
      const x0 = flip ? xf.q[0] - (d.off[0] + st.c1) : xf.q[0] + d.off[0] + st.c0;
      r.sprite({ sheet, sx: sx + st.c0, sy, sw: st.c1 - st.c0, sh: st.rows, x: x0, y: xf.q[1] + d.off[1], flip, lit, tint: o.tint, opacity: o.opacity, rot, pivot });
    }
  } else {
    const dx = flip ? xf.q[0] - (d.off[0] + sw) : xf.q[0] + d.off[0];
    r.sprite({ sheet, sx, sy, sw, sh, x: dx, y: xf.q[1] + d.off[1], flip, lit, tint: o.tint, opacity: o.opacity, rot, pivot });
  }
  r.setTransform(view.s, view.focus, view.mirror, true);
}
