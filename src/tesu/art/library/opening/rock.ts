// Karst rock for the play plane: every mass the opening stands on (Kagami's plateau and its
// cliff, Gate Road's natural bridge and its pillars, the corner rock under the palace).
//
// Read like real limestone seen from the side, never as paving: the face is built of vertical
// columns (weathered flutes of mixed widths that lean and wander a little), cut by irregular
// bedding ledges where the columns shift; every column is lit on its left edge and falls into
// shade on its right, with a dark crevice between columns that closes in places where they
// have fused. Ledges throw a short shadow under them; the odd one holds soil and plants. Dark
// water stains run down from some ledges. The face is lit near its top and darkens with depth,
// then dissolves into the valley's mist (never a cut bottom). The top carries a living lip:
// grass in rich and thin stretches, a ragged hem, hanging strands; or a worn path.
//
// Light: the morning key, from the upper left. Depth from value only: no tops, no bevels.

import { definePainter, type PaintCtx } from "../../painter.ts";
import { P } from "../../palette.ts";
import { clamp, fbm, fbm1, hash, hash1, rng, tone, vnoise, vnoise1 } from "../../raster.ts";
import { boxOf, cached, clump, yAt } from "./kit.ts";
import { chunkAt, chunkSides, chunkTop, faceCached, inChunk, limeChunk, nextLedge, prepFace, type FaceOpts, type LimeChunk } from "./face.ts";
import { needlePad } from "./flora.ts";
import { MIST_STEP, VAPOUR_MIX } from "./mistfoot.ts";
import { LX, LY, bladePath, dot, grass, reflOf, stroke } from "./bank.ts";
import { KERB_DEPTH, KERB_REACH, kerbAt, kerbGrit, kerbPx, kerbRocks, kerbShade, kerbTop, type KerbRock } from "./kerb.ts";

export interface RockP {
  /** Top polyline (the walk line where she stands), level-1 local px, x increasing. Kept exact. */
  top: number[];
  /** The rest of the outline, from the top's right end back to its left end (x decreasing). */
  bottom: number[];
  /** The lip: "grass" (living), "path" (a worn road over the rock), "bare". */
  cap?: "grass" | "path" | "bare";
  /** Lip thickness, px (default 10). */
  capH?: number;
  /** Wander of the sides and underside, px (default 10). */
  rough?: number;
  /** Hanging teeth on undersides, 0..1 (default 0.4). */
  teeth?: number;
  /** Average column width and ledge spacing, px. */
  col?: number;
  bed?: number;
  /** Plants on ledges and the lip, 0..1 (default 0.6). */
  veg?: number;
  /** Stretches of the lip [x0, x1, ...] where no bush or creeper hangs (where water spills over it). */
  bare?: number[];
  /** Extra shade over the whole face, 0..1 (default 0). */
  shade?: number;
  /** Atmospheric gorge haze (0..1) for distant canyon walls so foreground arches stand out cleanly. */
  haze?: number;
  /** Extra overhang shadow just below the cliff top (0..1), blending terrace crags into the cliff. */
  topShade?: number;
  /** The face dissolves into mist from this local y over `fadeH` px. */
  fadeY?: number;
  fadeH?: number;
  /** Local y of still water against the rock: a wet band above it. */
  water?: number;
  /** Giant buttresses this wide (px) with gullies between them: structure for the wide frames. */
  giant?: number;
  /** Depths below the top of big ledges carrying bands of forest (structure for the wide frames). */
  forest?: number[];
  /** Keep the outline exact this many px from each end of the top (where it joins other ground). */
  joinL?: number;
  joinR?: number;
  /** Deep wet-basalt chasm contrast ramp starting below this depth (px), keeping upper lips light while deepening chasm walls. */
  chasmDepth?: number;
}

const EDGE_BAND = 128;

interface EdgeGrid {
  /** Flat [xi, yi, xj, yj] for every non-horizontal edge of outline in local coords. */
  edges: Float64Array;
  minY: number;
  maxY: number;
  b0: number;
  buckets: Int32Array[];
}

function buildEdgeGrid(pts: readonly number[]): EdgeGrid {
  const n = pts.length >> 1;
  let minY = Infinity, maxY = -Infinity, cnt = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const yi = pts[i * 2 + 1]!, yj = pts[j * 2 + 1]!;
    if (yi < minY) minY = yi;
    if (yi > maxY) maxY = yi;
    if (yi !== yj) cnt++;
  }
  const edges = new Float64Array(cnt * 4);
  const b0 = Math.floor(minY / EDGE_BAND);
  const b1 = Math.floor(maxY / EDGE_BAND);
  const lists: number[][] = Array.from({ length: Math.max(1, b1 - b0 + 1) }, () => []);
  let ei = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = pts[i * 2]!, yi = pts[i * 2 + 1]!, xj = pts[j * 2]!, yj = pts[j * 2 + 1]!;
    if (yi === yj) continue;
    const o = ei * 4;
    edges[o] = xi; edges[o + 1] = yi; edges[o + 2] = xj; edges[o + 3] = yj;
    const lo = Math.floor(Math.min(yi, yj) / EDGE_BAND) - b0;
    const hi = Math.floor(Math.max(yi, yj) / EDGE_BAND) - b0;
    for (let k = lo; k <= hi; k++) lists[k]!.push(ei);
    ei++;
  }
  return { edges, minY, maxY, b0, buckets: lists.map((l) => Int32Array.from(l)) };
}

function rowHas(r: readonly number[], x: number): boolean {
  for (let i = 0; i + 1 < r.length; i += 2) {
    if (x < r[i]!) return false;
    if (x <= r[i + 1]!) return true;
  }
  return false;
}

/** Bit-exact drop-in replacement for Spans using Y-bucketed active edges & flat row cache. */
class TileSpans {
  readonly y0: number;
  readonly y1: number;
  private readonly yBase: number;
  private readonly rows: (number[] | undefined)[];
  private readonly extra = new Map<number, number[]>();
  private readonly minY: number;
  private readonly maxY: number;
  private readonly ae: Float64Array;

  constructor(c: PaintCtx, grid: EdgeGrid, yA: number, yB: number) {
    this.minY = c.Y(grid.minY);
    this.maxY = c.Y(grid.maxY);
    this.y0 = Math.max(yA, Math.floor(this.minY));
    this.y1 = Math.min(yB, Math.ceil(this.maxY) + 1);
    this.yBase = yA - 2;
    this.rows = new Array(Math.max(1, yB - yA + 8));
    if (this.y0 >= this.y1) {
      this.ae = new Float64Array(0);
      return;
    }
    const lyA = c.ly(yA - 2) - 1, lyB = c.ly(yB + 5) + 1;
    const lo = Math.max(0, Math.floor(lyA / EDGE_BAND) - grid.b0);
    const hi = Math.min(grid.buckets.length - 1, Math.floor(lyB / EDGE_BAND) - grid.b0);
    const ge = grid.edges;
    const picked: number[] = [];
    for (let k = lo; k <= hi; k++) {
      const bandMin = (k + grid.b0) * EDGE_BAND;
      const bkt = grid.buckets[k]!;
      for (let m = 0; m < bkt.length; m++) {
        const ei = bkt[m]!;
        const o = ei * 4;
        const yi = ge[o + 1]!, yj = ge[o + 3]!;
        const eMin = yi < yj ? yi : yj;
        const eMax = yi > yj ? yi : yj;
        if (k > lo && eMin < bandMin) continue; // already picked in an earlier bucket
        if (eMax < lyA || eMin > lyB) continue;
        picked.push(ei);
      }
    }
    const ae = new Float64Array(picked.length * 4);
    for (let i = 0; i < picked.length; i++) {
      const so = picked[i]! * 4, doff = i * 4;
      ae[doff] = c.X(ge[so]!);
      ae[doff + 1] = c.Y(ge[so + 1]!);
      ae[doff + 2] = c.X(ge[so + 2]!);
      ae[doff + 3] = c.Y(ge[so + 3]!);
    }
    this.ae = ae;
  }

  row(y: number): number[] {
    const idx = y - this.yBase;
    if (idx >= 0 && idx < this.rows.length) {
      const hit = this.rows[idx];
      if (hit !== undefined) return hit;
    } else {
      const hit = this.extra.get(y);
      if (hit !== undefined) return hit;
    }
    const r: number[] = [];
    const yc = y + 0.5;
    if (yc >= this.minY && yc <= this.maxY) {
      const xs: number[] = [];
      const ae = this.ae;
      for (let o = 0; o < ae.length; o += 4) {
        const yi = ae[o + 1]!, yj = ae[o + 3]!;
        if ((yi > yc) !== (yj > yc)) {
          const xi = ae[o]!, xj = ae[o + 2]!;
          xs.push(xi + ((yc - yi) / (yj - yi)) * (xj - xi));
        }
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const a = Math.ceil(xs[i]! - 0.5), b = Math.floor(xs[i + 1]! - 0.5);
        if (b >= a) r.push(a, b);
      }
    }
    if (idx >= 0 && idx < this.rows.length) this.rows[idx] = r;
    else this.extra.set(y, r);
    return r;
  }

  inside(x: number, y: number): boolean {
    return rowHas(this.row(y), x);
  }
}

/** Fast local-space inside query during build() using the exact same EdgeGrid buckets. */
function makeLocalInside(grid: EdgeGrid): (x: number, y: number) => boolean {
  const rowCache = new Map<number, number[]>();
  const ge = grid.edges;
  return (x: number, y: number): boolean => {
    let r = rowCache.get(y);
    if (r === undefined) {
      r = [];
      const yc = y + 0.5;
      if (yc >= grid.minY && yc <= grid.maxY) {
        const bi = Math.floor(yc / EDGE_BAND) - grid.b0;
        const bkt = grid.buckets[bi];
        if (bkt) {
          const xs: number[] = [];
          for (let m = 0; m < bkt.length; m++) {
            const o = bkt[m]! * 4;
            const yi = ge[o + 1]!, yj = ge[o + 3]!;
            if ((yi > yc) !== (yj > yc)) {
              const xi = ge[o]!, xj = ge[o + 2]!;
              xs.push(xi + ((yc - yi) / (yj - yi)) * (xj - xi));
            }
          }
          xs.sort((a, b) => a - b);
          for (let i = 0; i + 1 < xs.length; i += 2) {
            const a = Math.ceil(xs[i]! - 0.5), b = Math.floor(xs[i + 1]! - 0.5);
            if (b >= a) r.push(a, b);
          }
        }
      }
      if (rowCache.size > 4096) rowCache.clear();
      rowCache.set(y, r);
    }
    return rowHas(r, x);
  };
}

interface Built {
  outline: number[];
  grid: EdgeGrid;
  box: [number, number, number, number];
  plants: Plant[];
  /** (round 4) A paved road's stones and the rock breaking over its front edge (cap "path"). */
  road?: Road;
}

/**
 * (round 4, Dex: "the stone textures should have spots and chunks that overlap in front of the
 * paved path") A road over the rock is paved: a course of flagstones whose lit top we see, each its
 * own length and tone with moss in the odd joint, laid behind a kerb of cut stones of their own
 * lengths and heights (one sunk, one missing), soil and grass below it. (Round 5, the critic: "same-
 * value rounded cushions hung off the kerb, attached to nothing below") In front of it the cliff's
 * own chunks rise from below and break its edge (kerb.ts): a tall one past the walk line, a low
 * slab cracked through, middling blocks, alone or two or three overlapping at irregular gaps, each
 * standing on the face below with a contact shadow under its foot and throwing its shadow down and
 * right on the kerb behind it; loose stones and grit on the road by them.
 */
interface Road {
  /** Flagstone joints and kerb joints (level-1 x, sorted). */
  flags: number[];
  kerbs: number[];
  /** The chunks breaking the road's front edge and the stones on it (kerb.ts), in paint order. */
  rocks: KerbRock[];
}

interface Plant {
  kind: "bush" | "tuft" | "pine" | "strand";
  x: number;
  y: number;
  r: number;
  seed: number;
}

/**
 * (art loop round 3) Breaks an outline into chunks, never into teeth: every point is pushed along
 * the edge's normal by the chunk of the face it belongs to, so a hanging underside breaks along
 * the face's own joints into blocks that hang to different depths, and a side steps in and out
 * block by block; on top of that a slow wander and a hand wobble. Each step is a short slant, never
 * a spike. The first and last `keep` px stay where they are (joins).
 */
function chunkEdge(pts: readonly number[], amp: number, hang: number, keepStart: number, keepEnd: number, fo: FaceOpts, seed: number): number[] {
  const step = 3;
  const out: number[] = [];
  const n = pts.length / 2;
  let total = 0;
  for (let i = 1; i < n; i++) total += Math.hypot(pts[i * 2]! - pts[i * 2 - 2]!, pts[i * 2 + 1]! - pts[i * 2 - 1]!);
  let s = 0;
  for (let i = 0; i < n - 1; i++) {
    const ax = pts[i * 2]!, ay = pts[i * 2 + 1]!, bx = pts[i * 2 + 2]!, by = pts[i * 2 + 3]!;
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 1e-6) continue;
    const nx = (by - ay) / len, ny = -(bx - ax) / len;
    const k = Math.max(1, Math.ceil(len / step));
    for (let j = 0; j < k; j++) {
      const u = j / k;
      const px = ax + (bx - ax) * u, py = ay + (by - ay) * u;
      const ss = s + len * u;
      const keep = Math.min(1, clamp(ss / Math.max(1, keepStart), 0, 1), clamp((total - ss) / Math.max(1, keepEnd), 0, 1));
      let dd = amp * ((fbm1(ss / 110, seed, 3) - 0.5) * 1.1 + (vnoise1(ss / 5, seed + 5) - 0.5) * 0.12);
      // the chunk this stretch of edge belongs to (sampled a little inside the mass)
      const { c } = chunkAt(px - nx * amp * 1.5, py - ny * amp * 1.5, fo, seed);
      if (ny > 0.45) {
        // an underside: each column's block hangs to its own depth (deeper the more forward it stands)
        // (centred: some hang lower, some have broken away higher, the outline's mean kept)
        dd += amp * hang * (Math.pow(hash(c.L, c.k, seed + 13), 1.4) - 0.36) * 2.6 * (0.6 + 0.6 * c.z);
        // (round 4, the critic: "a smooth geometric arch") and inside each column the underside
        // breaks again into blocks of their own widths, each broken off at its own depth, the step
        // between two a short slant: a blocky underside like the sketch's, never a drawn arc
        const bw = 16 + 22 * hash1(Math.floor(ss / 40), seed + 19);
        const bp = (ss + 30 * vnoise1(ss / 90, seed + 20)) / bw;
        const bi = Math.floor(bp), bf = bp - bi;
        const hA = hash1(bi, seed + 21), hB = hash1(bi + 1, seed + 21);
        const sl = clamp((bf - 0.86) / 0.14, 0, 1);
        dd += amp * hang * ((hA + (hB - hA) * sl) - 0.55) * 1.3;
      } else if (Math.abs(nx) > 0.55) {
        // a side: each block steps out or in
        dd += amp * (hash(c.L, c.k, seed + 17) - 0.45) * 1.6;
      }
      out.push(px + nx * dd * keep, py + ny * dd * keep);
    }
    s += len;
  }
  out.push(pts[n * 2 - 2]!, pts[n * 2 - 1]!);
  return out;
}

function build(p: RockP, seed: number): Built {
  const rough = p.rough ?? 10;
  const top = p.top;
  // the outline: the top exact; the bottom broken into chunks (its ends kept where they join the top)
  const bot = chunkEdge([top[top.length - 2]!, top[top.length - 1]!, ...p.bottom, top[0]!, top[1]!], rough, p.teeth ?? 0.4, p.joinR ?? 6, p.joinL ?? 6, p, seed);
  const outline = [...top, ...bot.slice(2, -2)];
  const grid = buildEdgeGrid(outline);
  const box = boxOf(outline);
  const veg = p.veg ?? 0.6;
  const plants: Plant[] = [];
  const inOutline = makeLocalInside(grid);
  if (veg > 0) {
    const r = rng(seed + 77);
    const x0 = top[0]!, x1 = top[top.length - 2]!;
    const capH = p.capH ?? 10;
    // the lip: bushes hanging over the edge and strands of creeper, in rich and bare stretches
    // (in clumps: a patch of bushes, a bare stretch, a lone one; never evenly spaced)
    for (let x = x0 + 8; x < x1 - 8; x += 4 + r() * 10) {
      const rich = vnoise1(x / 160, seed + 79) * 0.7 + vnoise1(x / 47, seed + 80) * 0.3;
      if (rich < 0.6 - veg * 0.3) continue;
      const patch = vnoise1(x / 29, seed + 81);
      const y = yAt(top, x);
      const k = r(), rr = r(), sd = Math.floor(r() * 1e6);
      // never hang lip bushes or moss strands underwater beneath a lake surface
      if (p.water !== undefined && y > p.water + 6) continue;
      // nor where a fall spills over the lip
      if (p.bare) { let wet = false; for (let i = 0; i + 1 < p.bare.length; i += 2) if (x >= p.bare[i]! && x <= p.bare[i + 1]!) wet = true; if (wet) continue; }
      // Round 73 (W-HUNT-73-02a) + Round 83 (W-HUNT-83-02): Keep paved road lips clean of broccoli balls, and
      // never spawn lip bushes or moss strands below fadeY (prevents detached floating green strands in 0.25x mist!).
      if (p.fadeY !== undefined && y > p.fadeY - 24) continue;
      if (k < 0.34 * veg && patch > 0.5) {
        if ((p.cap ?? "grass") !== "path") plants.push({ kind: "bush", x, y: y + capH * 0.5, r: (4 + rr * 12 * rich) * (0.5 + (patch - 0.5) * 2), seed: sd });
      } else if (k < 0.6 && patch > 0.3) plants.push({ kind: "strand", x, y: y + capH * 0.6, r: 6 + rr * 34 * rich * rich, seed: sd });
    }
    // ledges: where the band below a bedding plane stands out, soil collects; plant there
    // (round 3: sparser; the green caps on the chunks' ledges already carry the green, plants are
    // the odd bush, tuft or pine in the richer stretches)
    for (let x = box[0] + 10; x < box[2] - 10; x += 9 + r() * 22) {
      const rich = vnoise1(x / 130, seed + 83);
      if (rich < 0.5 - veg * 0.2) continue;
      const ty = yAt(top, x);
      let y = ty + 20;
      for (let n = 0; n < 30 && y < box[3]; n++) {
        const L = nextLedge(x, y, p, seed);
        if (!L) break;
        const ledge = L.y;
        y = ledge + 2;
        if (ledge > box[3] - 6) break;
        // only on the face itself (not on a ledge line that runs out past the outline)
        if (!inOutline(Math.floor(x), Math.floor(ledge + 3)) || !inOutline(Math.floor(x), Math.floor(ledge + 12))) continue;
        if (ledge < ty + 18) continue;
        if (p.fadeY !== undefined && ledge > p.fadeY + (p.fadeH ?? 80) * 0.2) break;
        if (r() > veg * 0.55 * rich) continue;
        const k = r();
        // Round 71/72/73 (W-HUNT-73-02a): Never spawn detached procedural broccoli `pine` or dangling lollipop `bush`
        // stamps on sheer vertical cliff faces; replace vertical-ledge bushes with low seam-hugging grass tufts
        // (consume the exact RNG draws to preserve bit-identical downstream plant layout!)
        if (k < 0.12 && rich > 0.65) { r(); r(); continue; }
        else if (k < 0.72) { const rr2 = r(); const sd2 = Math.floor(r() * 1e6); plants.push({ kind: "tuft", x, y: ledge, r: 2.2 + rr2 * 3.2 * rich, seed: sd2 }); }
        else plants.push({ kind: "tuft", x, y: ledge, r: 3 + r() * 5, seed: Math.floor(r() * 1e6) });
      }
    }
  }
  let road: Road | undefined;
  if ((p.cap ?? "grass") === "path") {
    const r = rng(seed + 401);
    const x0 = top[0]!, x1 = top[top.length - 2]!;
    const flags: number[] = [], kerbs: number[] = [];
    for (let x = x0 - 10; x < x1 + 40; x += 12 + r() * 22) flags.push(x);
    for (let x = x0 - 6; x < x1 + 50; x += 17 + r() * 30) kerbs.push(x);
    // (round 5) the cliff's chunks breaking its front edge and the stones on it, laid by world x
    // (kerb.ts; the balustrade on the front plane finds the same ones), kept clear of the road's
    // ends (where it meets other ground)
    const rocks = kerbRocks(x0, x1).filter((q) => q.x0 > x0 + 10 && q.x1 < x1 - 10);
    road = { flags, kerbs, rocks };
    // grass in the odd chunk's moss
    for (const q of rocks) if (q.cap > 1.5 && q.kind !== "pebble" && veg > 0 && r() < 0.5) plants.push({ kind: "tuft", x: q.x0 + (q.x1 - q.x0) * (0.25 + 0.5 * r()), y: yAt(top, q.x0) + kerbTop(q, q.x0 + (q.x1 - q.x0) * 0.5) + 1, r: 2 + r() * 3, seed: Math.floor(r() * 1e6) });
    // (round 6) grass in the joints where a crag meets the road, either side of it
    if (veg > 0) for (const q of rocks) {
      if (q.kind !== "crag") continue;
      const rr = rng(q.seed + 7);
      for (const ex of [q.x0 + 1.5, q.x1 - 1]) if (rr() < 0.8) plants.push({ kind: "tuft", x: ex + (rr() - 0.5) * 3, y: yAt(top, ex) + 1.5, r: 2.5 + rr() * 3, seed: Math.floor(rr() * 1e6) });
    }
  }
  for (const fd of p.forest ?? []) {
    const r = rng(seed + 131 + Math.round(fd));
    for (let x = top[0]! + 20; x < top[top.length - 2]! - 20; x += 5 + r() * 9) {
      // patches of forest on a ledge that wanders up and down the face, never a straight band
      const rich = vnoise1(x / 160, seed + 133 + Math.round(fd));
      if (rich < 0.45) continue;
      const fy = fd + (fbm1(x / 260, seed + 93 + Math.round(fd), 3) - 0.5) * 150 + (vnoise1(x / 60, seed + 94) - 0.5) * 30;
      const rr = (7 + r() * 14) * (0.6 + rich * 0.6), sd = Math.floor(r() * 1e6);
      // (round 3 + Round 83 W-HUNT-83-02) green only on a chunk's top ledge strictly above valley-mist fadeY,
      // rendered as natural low seam-hugging alpine tufts (kills detached 0.25x mist moss & 24 H neon moss balls!)
      const L = nextLedge(x, yAt(top, x) + fy - 40, p, seed);
      if (L && (p.fadeY === undefined || L.y < p.fadeY - 28) && Math.abs(L.y - (yAt(top, x) + fy)) < 70 && inOutline(Math.floor(x), Math.floor(L.y + 3))) {
        plants.push({ kind: "tuft", x, y: L.y + 1, r: Math.min(5.5, 2.4 + rr * 0.22), seed: sd });
      }
    }
  }
  return { outline, grid, box, plants, road };
}

const BUILT_WM = new WeakMap<RockP, Map<number, Built>>();

function builtFor(p: RockP, seed: number): Built {
  let bySeed = BUILT_WM.get(p);
  if (bySeed) {
    const hit = bySeed.get(seed);
    if (hit) return hit;
  }
  const key = `rock|${seed}|${p.top.length}|${p.top[0]}|${p.top[1]}|${p.top[p.top.length - 2]}|${p.top[p.top.length - 1]}|${p.bottom.length}|${p.bottom[0]}|${p.bottom[1]}|${p.rough}|${p.teeth}|${p.veg}|${p.cap}|${p.capH}|${p.col}|${p.bed}|${p.fadeY ?? ""}|${p.fadeH ?? ""}|${p.joinL ?? ""}|${p.joinR ?? ""}|${p.water ?? ""}|${p.forest?.join(",") ?? ""}|${p.bare?.join(",") ?? ""}`;
  const res = cached(key, () => build(p, seed));
  if (!bySeed) { bySeed = new Map(); BUILT_WM.set(p, bySeed); }
  bySeed.set(seed, res);
  return res;
}

/** The joint at or left of x in a sorted list: [its index, it, the next one]. */
function jointSpan(js: readonly number[], x: number): [number, number, number] {
  let lo = 0, hi = js.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (js[m]! <= x) lo = m; else hi = m; }
  return [lo, js[lo]!, js[Math.min(js.length - 1, lo + 1)]!];
}
/** One step (or two) darker in the same ramp: a shadow on what is painted. */
const DARKER = ((): Map<number, number> => {
  const m = new Map<number, number>();
  for (const [ramp, k] of [[P.karst, 2], [P.stone, 2], [P.moss, 2], [P.earth, 1], [P.pine, 1]] as const) ramp.forEach((v, i) => m.set(v, ramp[Math.min(ramp.length - 1, i + k)]!));
  return m;
})();

export const rock = definePainter<RockP>("op.rock", {
  bounds(p) {
    const pts = [...p.top, ...p.bottom];
    const [x0, y0, x1, y1] = boxOf(pts);
    const r = (p.rough ?? 10) * 3.4 + 4;
    // plants hang over the lip and pines lean out of the face (round 7: a road's big crags rise up to
    // 45 px past its walk line)
    return [x0 - r - 30, y0 - (p.cap === "path" ? 50 : 24), x1 + r + 30, y1 + r];
  },
  paint(c, p) {
    paintRock(c, p);
  },
});

/** Paints a rock mass (shared with the cliff wall behind the road). */
export function paintRock(c: PaintCtx, p: RockP): void {
    const b = c.buf, d = c.d;
    const seed = c.seed;
    const B = builtFor(p, seed);
    const capKind = p.cap ?? "grass";
    const capH = p.capH ?? 10;
    const K = P.karst;
    const fadeY = p.fadeY, fadeH = p.fadeH ?? 80;
    const hasFade = fadeY !== undefined;
    // Fast skip of the polygon body pass when this tile doesn't touch B.box at all
    if (b.touches(Math.floor(c.X(B.box[0])) - 6, Math.floor(c.Y(B.box[1])) - 6, Math.ceil(c.X(B.box[2])) + 6, Math.ceil(c.Y(B.box[3])) + 6)) {
      const sp = new TileSpans(c, B.grid, b.oy - 6, b.y1 + 6);
      const y0 = Math.max(sp.y0, b.oy), y1 = Math.min(sp.y1, b.y1);
      if (y0 < y1) {
        const lx0 = c.lx(b.ox + 0.5), lxStep = c.lx(b.ox + 1.5) - lx0;
        const fc = prepFace(lx0, lxStep, b.w, p, seed);
        const topX0 = p.top[0]!, topX1 = p.top[p.top.length - 2]!;
        const boxY1 = B.box[1];
        const inTopCol = new Uint8Array(b.w);
        const tyCol = new Float64Array(b.w);
        const expTopCol = new Float64Array(b.w);
        const fyCol = hasFade ? new Float64Array(b.w) : null;
        const macroCol = hasFade ? new Float64Array(b.w) : null;
        const needLip = capKind !== "bare" && !(capKind === "path" && B.road);
        const hemCol = needLip ? new Float64Array(b.w) : null;
        const fadeAmpW1 = Math.min(fadeH * 0.24, 96);
        const fadeAmpW2 = Math.min(fadeH * 0.08, 28);
        const macroAmp = Math.min(fadeH * 0.14, 42);
        const scaleV = Math.min(fadeH, 320);
        const maxBillow = 0.35 * scaleV + 1e-6;
        const band3Cut = fadeH * 0.68;
        const invFadeH = 1 / fadeH;
        for (let i = 0; i < b.w; i++) {
          const lx = lx0 + i * lxStep;
          const inT = lx >= topX0 && lx <= topX1;
          inTopCol[i] = inT ? 1 : 0;
          const ty = inT ? yAt(p.top, lx) : boxY1;
          tyCol[i] = ty;
          expTopCol[i] = Math.exp(ty / 380);
          if (hasFade) {
            fyCol![i] = fadeY!
              + (vnoise1(lx / 220, seed + 205) - 0.5) * fadeAmpW1
              + (vnoise1(lx / 61, seed + 206) - 0.5) * fadeAmpW2;
            macroCol![i] = (vnoise1(lx / 140, seed + 311) - 0.5) * macroAmp;
          }
          if (needLip && inT) {
            const rich = vnoise1(lx / 70, seed + 6);
            const cl = capH * (0.45 + 0.9 * rich) * (0.75 + 0.5 * vnoise1(lx / 19, seed + 5));
            hemCol![i] = cl + (d >= 0.5 ? Math.abs(Math.sin(lx / 2.7 + vnoise1(lx / 9, seed) * 5)) * (1 + 2.5 * rich) : 0);
          }
        }
        const hz = p.haze ?? 0;
        const shadeVal = p.shade ?? 0;
        const hasJoinR = p.joinR !== undefined;
        const hasJoinL = p.joinL !== undefined;
        const joinRX = topX1 - 36;
        const joinLX = topX0 + 36;
        const dcLip = Math.max(d, 0.5);
        const put = (x: number, y: number, col: number, vb: number): void => {
          b.set(x, y, vb === 2 ? (VAPOUR_MIX.get(col) ?? MIST_STEP[1]!.get(col) ?? col) : col);
        };
        for (let y = y0; y < y1; y++) {
          const row = sp.row(y);
          if (!row.length) continue;
          const ly = c.ly(y + 0.5);
          const prevRow = sp.row(y - 1);
          const nextRow = sp.row(y + 1);
          const rowP2 = d >= 0.5 ? sp.row(y + 2) : null;
          const rowP3 = d >= 0.5 ? sp.row(y + 3) : null;
          for (let k = 0; k + 1 < row.length; k += 2) {
            const rk0 = row[k]!, rk1 = row[k + 1]!;
            const xa = Math.max(rk0, b.ox), xb = Math.min(rk1, b.x1 - 1);
            for (let x = xa; x <= xb; x++) {
              const ix = x - b.ox;
              const lx = lx0 + ix * lxStep;
              // (loop r017, D08) single-pass bit-exact vapourBand with exact mathematical fast-skip
              // outside the mist band (zero vnoise calls above fadeY - maxBillow, instant skip below band 3!)
              let vb: 0 | 1 | 2 | 3 = 0;
              if (hasFade) {
                const fy = fyCol![ix]!;
                const baseLy = ly + macroCol![ix]!;
                if (baseLy + maxBillow > fy) {
                  if (baseLy - maxBillow >= fy + band3Cut) continue;
                  const billowY = (
                    (vnoise(lx / 78, ly / 16, seed + 312) - 0.5) * 0.22
                    + (vnoise(lx / 46, ly / 18, seed + 313) - 0.5) * 0.24
                    + (vnoise(lx / 20, ly / 7, seed + 317) - 0.5) * 0.16
                    + (vnoise(lx / 10, ly / 4, seed + 319) - 0.5) * 0.08
                  ) * scaleV;
                  const shifted = baseLy + billowY;
                  if (shifted > fy) {
                    const f = clamp((shifted - fy) * invFadeH, 0, 1);
                    if (f >= 0.68) continue;
                    vb = f < 0.38 ? 1 : 2;
                  }
                }
              }
              const inTop = inTopCol[ix]! === 1;
              const ty = tyCol[ix]!;
              const rawDepth = ly - ty;
              const depth = rawDepth > 0 ? rawDepth : 0;
              const above = rowHas(prevRow, x);
              const leftIn = x > rk0 || rowHas(row, x - 1);
              const rightIn = x < rk1 || rowHas(row, x + 1);
              const belowIn = rowHas(nextRow, x);
              // (round 4) a paved road: its stones and the rock breaking over its front edge
              if (inTop && capKind === "path" && B.road) {
                const R = B.road;
                const Q = depth < KERB_DEPTH ? rocksNear(R, lx) : NONE;
                const q = Q.length ? kerbAt(Q, lx, depth) : null;
                if (q) {
                  put(x, y, kerbPx(q, lx, depth, d, x, y), vb);
                  continue;
                }
                const sh = Q.length ? kerbShade(Q, lx, depth) : 0;
                let col = roadPx(c, R, lx, depth, x, y, seed);
                if (col > 0) {
                  if (depth < 3 && Q.length) col = kerbGrit(Q, lx, depth) || col;
                  put(x, y, sh ? DARKER.get(col) ?? col : col, vb);
                  continue;
                }
                if (col < 0) {
                  const under = -col - 1;
                  if (sh === 2) { put(x, y, K[8]!, vb); continue; }
                  if (under < 3 / dcLip) { put(x, y, tone(P.earth, sh ? 0.95 : 0.82, x, y, 0.3), vb); continue; }
                  if (under < 8 / dcLip) {
                    put(x, y, tone(K, clamp(0.7 - under * 0.01 + shadeVal * 0.2 + (sh ? 0.15 : 0), 0, 1), x, y, 0.4), vb);
                    continue;
                  }
                  if (sh) {
                    const F = faceCached(fc, ix, lx, ly, depth, p, d, rawDepth >= 0 ? expTopCol[ix]! : undefined);
                    put(x, y, tone(K, clamp(Math.max(F.t + 0.3, 0.72), 0, 1), x, y, 0.12), vb);
                    continue;
                  }
                }
              }
              // the lip
              if (inTop && needLip) {
                const hem = hemCol![ix]!;
                if (depth < hem) {
                  const u = depth / Math.max(1, hem);
                  let t: number;
                  let ramp: readonly number[] = P.moss;
                  if (capKind === "path") {
                    ramp = depth < hem * 0.5 ? P.earth : P.moss;
                    t = depth < 1.2 / d ? 0.1 : ramp === P.earth ? 0.3 + 0.3 * u + (hash(x >> 1, y, seed) < 0.07 ? 0.25 : 0) : 0.5 + 0.3 * u;
                  } else {
                    if (hz > 0.08) {
                      // Round 82 + Round 83 (W-HUNT-83-02/03): Weathered rocky olive-pine lip on distant op.wall
                      // with natural karst rock breakthroughs (kills flat bright lime-green bar in 01l & 02d!)
                      const rockBreak = vnoise(lx / 11, ly / 6, seed + 17) > 0.68 && u > 0.22;
                      ramp = rockBreak ? K : P.pine;
                      t = rockBreak
                        ? 0.44 + u * 0.24
                        : depth < 1.2 / dcLip ? 0.24 + hz * 0.24 : 0.28 + u * 0.36 + hz * 0.18;
                    } else {
                      t = depth < 1.2 / dcLip ? 0.16 : u < 0.3 ? 0.28 : u < 0.62 ? 0.46 : 0.68;
                      if (d >= 0.5 && u > 0.3 && hash(x, Math.floor(y / 2), seed + 7) < 0.12) t -= 0.14;
                    }
                  }
                  if (!belowIn || depth > hem - 1 / dcLip) t = Math.max(t, 0.86);
                  put(x, y, tone(ramp, clamp(t, 0, 1), x, y, 0.3), vb);
                  continue;
                }
                const under = depth - hem;
                if (under < 3 / dcLip) {
                  put(x, y, tone(P.earth, 0.82, x, y, 0.3), vb);
                  continue;
                }
                if (under < 10 / dcLip) {
                  put(x, y, tone(K, clamp(0.72 - under * 0.01 + shadeVal * 0.2, 0, 1), x, y, 0.4), vb);
                  continue;
                }
              }
              const F = faceCached(fc, ix, lx, ly, depth, p, d, rawDepth >= 0 ? expTopCol[ix]! : undefined);
              let t = F.t;
              if (p.chasmDepth !== undefined && depth > p.chasmDepth) {
                const chasmK = clamp((depth - p.chasmDepth) / 380, 0, 1);
                t = (t - 0.36) * (1 + 0.55 * chasmK) + 0.36 + 0.28 * chasmK;
              }
              const atJoinR = hasJoinR && lx > joinRX;
              const atJoinL = hasJoinL && lx < joinLX;
              if ((!rightIn && !atJoinR) || !belowIn) t = Math.max(t + 0.28 * (1 - hz * 0.6), 0.78 - hz * 0.34);
              else if ((!leftIn && !atJoinL) || (!above && !inTop)) t -= 0.16 * (1 - hz * 0.55);
              else if (rowP2 !== null && ((!rowHas(rowP2, x + 2) && !atJoinR) || !rowHas(rowP3!, x))) t += 0.14 * (1 - hz * 0.55);
              if (p.water !== undefined && ly > p.water - 7 && ly < p.water + 1) t += 0.22;
              if (vb === 1) t = t * (1 - 0.25);
              const mat = F.mat;
              t += (vnoise(lx / 7, ly / 7, seed + 201) - 0.5) * 0.06;
              let col: number;
              if (mat === "moss" && rightIn && belowIn) {
                const coolMoss = t > 0.54 || shadeVal >= 0.22;
                col = coolMoss
                  ? tone(P.pine, clamp(t * 0.76 + 0.06, 0.14, 0.92), x, y, 0.12)
                  : tone(P.moss, clamp(t + 0.18, 0.36, 0.96), x, y, 0.12);
              } else if (mat === "warm" && t < 0.42 && rightIn && belowIn && leftIn) col = tone(P.stone, clamp(t * 0.9, 0, 1), x, y, 0.12);
              else col = tone(K, clamp(t, 0, 1), x, y, 0.12);
              put(x, y, col, vb);
            }
          }
        }
      }
    }
    // (round 5) what rises above the walk line: the tall chunks' tops and the stones on the road
    if (capKind === "path" && B.road) paintAboveRoad(c, p, B.road);
    paintPlants(c, B);
}

const NONE: KerbRock[] = [];

/** The road's chunks whose span reaches lx (bucketed by 32 px). */
function rocksNear(R: Road, lx: number): KerbRock[] {
  let m = BUCKETS.get(R);
  if (!m) {
    m = new Map();
    for (const q of R.rocks) for (let i = Math.floor((q.x0 - 12) / 32); i <= Math.floor((q.x1 + KERB_REACH) / 32); i++) {
      const a = m.get(i);
      if (a) a.push(q); else m.set(i, [q]);
    }
    BUCKETS.set(R, m);
  }
  return m.get(Math.floor(lx / 32)) ?? NONE;
}
const BUCKETS = new WeakMap<Road, Map<number, KerbRock[]>>();

/** The tops of the chunks rising past the walk line, and the stones lying on the road. */
function paintAboveRoad(c: PaintCtx, p: RockP, R: Road): void {
  const b = c.buf, d = c.d;
  for (const q of R.rocks) {
    if (q.top >= 0) continue;
    // (round 7: margins for a big block's leaning, wandering sides and its stepped, tilted top)
    const X0 = Math.max(b.ox, Math.floor(c.X(q.x0 - 9))), X1 = Math.min(b.x1, Math.ceil(c.X(q.x1 + 9)));
    if (X0 >= X1) continue;
    // (the road climbs across a wide block: its top from the higher end, its bottom from the lower)
    const wy = Math.min(yAt(p.top, q.x0 - 9), yAt(p.top, q.x1 + 9)), wy1 = Math.max(yAt(p.top, q.x0 - 9), yAt(p.top, q.x1 + 9));
    const Y0 = Math.max(b.oy, Math.floor(c.Y(wy + q.top - 8))), Y1 = Math.min(b.y1, Math.ceil(c.Y(wy1 + 1)));
    for (let y = Y0; y < Y1; y++) {
      for (let x = X0; x < X1; x++) {
        const lx = c.lx(x + 0.5), depth = c.ly(y + 0.5) - yAt(p.top, lx);
        if (depth >= 0) continue;
        const Q = rocksNear(R, lx);
        const hit = kerbAt(Q, lx, depth);
        if (hit) b.set(x, y, kerbPx(hit, lx, depth, d, x, y));
      }
    }
  }
}

/**
 * A pixel of the paved road at depth px below the walk line: > 0 a colour; < 0 below the road
 * (-(depth below its soil) - 1).
 */
function roadPx(c: PaintCtx, R: Road, lx: number, depth: number, x: number, y: number, seed: number): number {
  const d = c.d;
  const px = 1 / Math.max(d, 0.25);
  // the flagstones' lit top (a thin strip: we see the road almost edge-on)
  const surf = 2.4 + 0.9 * vnoise1(lx / 37, seed + 410);
  const [fi, fa] = jointSpan(R.flags, lx);
  const fk = hash1(fi, seed + 411);
  const sunk = fk < 0.18 ? 0.7 : 0;
  if (depth < surf + sunk) {
    if (depth < sunk) return 0;
    if (lx - fa < 0.9 * px && d >= 0.25) return hash1(fi, seed + 412) < 0.35 ? P.moss[4]! : P.stone[5]!;
    if (depth - sunk < px * 0.9) return fk < 0.5 ? P.stone[0]! : P.stone[1]!;
    // worn smooth where feet go, a stain here and there
    const t = 0.2 + 0.18 * fk + 0.25 * ((depth - sunk) / surf) + (vnoise(lx / 6, depth, seed + 413) > 0.7 ? 0.1 : 0);
    return tone(P.stone, clamp(t, 0, 1), x, y, 0.3);
  }
  // the kerb: cut stones of their own lengths and heights, one now and then missing
  const [ki, ka, kb] = jointSpan(R.kerbs, lx);
  const kk = hash1(ki, seed + 414);
  const kH = 3.6 + 2.6 * hash1(ki, seed + 415);
  const s = depth - surf;
  const missing = kk < 0.07;
  if (s < kH && !missing) {
    const ku = (lx - ka) / Math.max(1, kb - ka);
    if (lx - ka < 0.9 * px && d >= 0.25) return P.stone[6]!;
    if (s < px * 0.9) return ku < 0.15 ? P.stone[1]! : P.stone[2]!;
    if (kH - s < px * 0.9) return P.stone[6]!;
    // a chipped corner, weathering in streaks, moss where water sits at its foot
    if (kk > 0.8 && ku > 0.85 && s < 2.5) return P.stone[5]!;
    if (d >= 0.5 && kH - s < 2.2 && vnoise(lx / 3, s, seed + 416) > 0.62) return P.moss[5]!;
    let t = 0.4 + 0.16 * kk + 0.1 * (s / kH) + (ku < 0.1 ? -0.12 : ku > 0.8 ? 0.1 : 0);
    if (vnoise(lx / 2.4, depth / 9, seed + 417) > 0.7) t += 0.1;
    return tone(P.stone, clamp(t, 0, 1), x, y, 0.2);
  }
  // under it: a band of soil and moss, thick in the rich stretches, grass hanging over the rock
  const rich = vnoise1(lx / 70, seed + 6);
  const u = s - (missing ? 0 : kH);
  const m = 1.2 + 4.5 * rich * vnoise1(lx / 13, seed + 418) + (d >= 0.5 ? Math.abs(Math.sin(lx / 2.7 + vnoise1(lx / 9, seed) * 5)) * (0.5 + 2 * rich) : 0);
  if (u < m) {
    if (missing && u < 2) return P.earth[4]!;
    const t = u < 1 && !missing ? 0.55 : 0.32 + 0.45 * (u / m);
    return u > m - px ? P.moss[6]! : tone(vnoise(lx / 3, u, seed + 419) > 0.55 ? P.moss : P.earth, clamp(t, 0, 1), x, y, 0.3);
  }
  return -(u - m) - 1;
}

function paintPlants(c: PaintCtx, B: Built): void {
  const b = c.buf, d = c.d;
  const tlx0 = c.lx(b.ox) - 2, tlx1 = c.lx(b.x1) + 2;
  const tly0 = c.ly(b.oy) - 2, tly1 = c.ly(b.y1) + 2;
  for (const pl of B.plants) {
    const reach = pl.kind === "pine" ? pl.r * 2.2 : pl.kind === "strand" ? 6 : pl.r * 2.6;
    if (pl.x + reach < tlx0 || pl.x - reach > tlx1) continue;
    const down = pl.kind === "strand" ? pl.r + 4 : pl.kind === "pine" ? pl.r * 0.5 : pl.r * 3.2;
    const up = pl.kind === "pine" ? pl.r * 1.6 : pl.r * 1.4;
    if (pl.y + down < tly0 || pl.y - up > tly1) continue;
    if (!b.touches(Math.floor(c.X(pl.x - reach)), Math.floor(c.Y(pl.y - up)), Math.ceil(c.X(pl.x + reach)), Math.ceil(c.Y(pl.y + down)))) continue;
    if (pl.kind === "bush") {
      if (d < 0.25 && pl.r < 5) continue;
      bush(c, pl.x, pl.y, pl.r, pl.seed);
    } else if (pl.kind === "tuft") {
      if (d < 0.5) continue;
      // grass blades fanning out of a ledge
      const n = 3 + Math.floor(pl.r);
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (hash1(i, pl.seed) - 0.5) * 1.6;
        const len = pl.r * (0.6 + 0.6 * hash1(i, pl.seed + 1));
        for (let s = 0; s < len; s += 1 / d) {
          const bend = (s / len) * (s / len) * Math.cos(a) * 3;
          b.set(Math.round(c.X(pl.x + Math.cos(a) * s * 0.6 + bend)), Math.round(c.Y(pl.y + Math.sin(a) * s)), P.moss[s < len * 0.5 ? 4 : 2]!);
        }
      }
    } else if (pl.kind === "strand") {
      if (d < 0.25) continue;
      // a hanging strand of moss or creeper over the lip, leaves along it, swaying slightly out
      const len = pl.r;
      for (let s = 0; s < len; s += 1 / d) {
        const sx = pl.x + Math.sin(s / 7 + pl.seed) * Math.min(2, s / 8);
        const X = Math.round(c.X(sx)), Y = Math.round(c.Y(pl.y + s));
        b.set(X, Y, P.moss[s < len * 0.3 ? 4 : 5]!);
        if (d >= 0.5 && hash(Math.floor(s), 3, pl.seed) < 0.3) b.set(X + (hash(Math.floor(s), 4, pl.seed) < 0.5 ? -1 : 1), Y, P.moss[3]!);
      }
    } else {
      // a cliff pine (Huangshan): the trunk leaves the face, bends out and up; flat pads of needles
      if (d < 0.125) continue;
      const dir = hash1(1, pl.seed) < 0.6 ? -1 : 1;
      const H = pl.r;
      const pts: [number, number][] = [];
      for (let k = 0; k <= 10; k++) {
        const u = k / 10;
        pts.push([pl.x + dir * H * 0.55 * Math.sin(u * 1.4) + dir * H * 0.1 * u, pl.y - H * (0.15 * u + 0.75 * u * u)]);
      }
      for (let k = 0; k < pts.length - 1; k++) {
        const [ax, ay] = pts[k]!, [bx, by] = pts[k + 1]!;
        const w = Math.max(1 / d, (1 - k / 10) * 2.6);
        const steps = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay) * d));
        for (let s = 0; s <= steps; s++) {
          const u = s / steps;
          const X = c.X(ax + (bx - ax) * u), Y = c.Y(ay + (by - ay) * u);
          for (let o = -w * d / 2; o <= w * d / 2; o += 1) b.set(Math.round(X + o), Math.round(Y), o < 0 ? P.timber[4]! : P.timber[5]!);
        }
      }
      const pads = 3 + Math.floor(hash1(2, pl.seed) * 3);
      for (let k = 0; k < pads; k++) {
        const u = 0.45 + 0.55 * (k / Math.max(1, pads - 1));
        const [px, py] = pts[Math.round(u * 10)]!;
        const off = (hash1(k + 9, pl.seed) - 0.5) * H * 0.7;
        const pr = H * (0.22 + 0.12 * hash1(k + 3, pl.seed)) * (1 - 0.35 * u);
        clump(c, px + off, py - 2, pr, P.pine.slice(0, 4), P.pine.slice(3), 0.32, pl.seed + k * 7, 0.42);
      }
    }
  }
}

/**
 * A bush on a lip or ledge: three to six leaf clumps heaped together (the biggest at the back and
 * top, smaller ones lower and in front, darker toward the bottom), with a few strands of foliage
 * hanging from its underside over the rock below.
 */
export function bush(c: PaintCtx, x: number, y: number, r: number, seed: number, strands = true): void {
  const d = c.d;
  const n = 3 + Math.floor(hash1(1, seed) * 4);
  const parts: [number, number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (hash1(i * 3 + 2, seed) - 0.5) * 2.4;
    const rr = r * (0.45 + 0.55 * hash1(i * 3 + 3, seed)) * (i === 0 ? 1.1 : 0.85);
    parts.push([x + Math.sin(a) * r * 0.9, y - r * 0.35 + Math.abs(Math.cos(a)) * -r * 0.3 + (i / n) * r * 0.5, rr, i]);
  }
  // hanging foliage first (behind the clumps)
  if (d >= 0.25 && strands) {
    const nStrands = Math.floor(r * 0.6 * hash1(9, seed));
    for (let k = 0; k < nStrands; k++) {
      const sx = x + (hash1(k + 20, seed) - 0.5) * r * 1.6;
      const len = r * (0.8 + 2.2 * hash1(k + 30, seed));
      for (let s = 0; s < len; s += 1 / d) {
        const X = Math.round(c.X(sx + Math.sin(s / 5 + k) * Math.min(1.5, s / 6))), Y = Math.round(c.Y(y + s * 0.95));
        c.buf.set(X, Y, P.moss[s > len * 0.7 ? 3 : 5]!);
        if (d >= 0.5 && hash(Math.floor(s / 2), k, seed) < 0.35) c.buf.set(X + 1, Y, P.moss[4]!);
      }
    }
  }
  parts.sort((a, b) => a[1] - b[1]);
  for (const [px, py, pr, i] of parts) {
    // Round 82 + Round 83 Pass 2 (W-HUNT-83-02): Low wind-sculpted alpine scrub tufts (0.46 flat aspect in weathered
    // pine/moss tones, killing the 3 rounded green bowling-ball puffs at West Pass 24 H!)
    clump(c, px, py + pr * 0.22, pr * 0.92, P.moss.slice(4, 7), P.pine.slice(2), 0.54 + (py - (y - r)) / (r * 4), seed + i * 13, 0.46);
  }
}

// ---------------------------------------------------------------------------
// Kagami's west shore. Two painters:
// - op.headland (back plane): the far west shore past the water's west end, the P3 continuation
//   of the near shore: the massif's wooded foot shelving down to the lake in rock steps, a
//   pebble beach, reeds at the water, stones standing out in it, everything sinking into haze.
//   Its top is woods (crowns of very different sizes, a pine or two), never a flat ramp.
// - op.shore (play plane): the west shore where the jetty leaves it: limestone steps going down
//   from the walk line to the water, mud and pebbles at the waterline, sunk stones, a fallen
//   trunk with its root plate, clustered grass and shrubs along the top.
// Both drawn in whole level-1 px (one density at the close band), light from the upper left.

export interface HeadlandP {
  /** Length (the headland rises to the west, its east end runs out into the water) and height, px. */
  w: number;
  h: number;
}

/** The headland's ground top at local x (0 west .. w east), px above the waterline. */
function headTop(p: HeadlandP, lx: number, seed: number): number {
  const u = lx / p.w;
  if (u < 0 || u > 1) return -Infinity;
  // high and wooded in the middle; tapers organically down on BOTH west (Western Pass) and
  // east (lake shore) ends so it never terminates in a vertical knife-cut forest wall
  let sh = 1;
  if (u < 0.28) {
    const kw = clamp(u / 0.28, 0, 1);
    const step = kw * kw * (3 - 2 * kw);
    sh = Math.pow(step, 0.85) * (0.86 + 0.14 * vnoise1(lx / 28, seed + 17));
  } else if (u > 0.6) {
    const k = (u - 0.6) / 0.4;
    const edges = [0, 0.22 + 0.1 * hash1(1, seed), 0.5 + 0.1 * hash1(2, seed), 0.74 + 0.08 * hash1(3, seed), 1];
    const lv = [1, 0.62 + 0.12 * hash1(4, seed), 0.36 + 0.1 * hash1(5, seed), 0.14 + 0.06 * hash1(6, seed), 0];
    let i = 0;
    while (i < 3 && k > edges[i + 1]!) i++;
    const f = (k - edges[i]!) / (edges[i + 1]! - edges[i]!);
    // a ledge: level, then rounding over its lip into the next one down
    const lip = f > 0.72 ? Math.pow((f - 0.72) / 0.28, 1.6) : 0;
    sh = lv[i]! + (lv[i + 1]! - lv[i]!) * lip;
  }
  return p.h * 0.62 * sh * (0.85 + 0.3 * fbm1(lx / 140, seed + 1, 3)) + (vnoise1(lx / 9, seed + 2) - 0.5) * 4 * Math.min(1, sh * 3) - (u > 0.97 ? (u - 0.97) * 100 : 0);
}

/** The leaf cluster a point falls in: weighted cells of mixed sizes; how lit it is there (-1..1). */
function leafCell(lx: number, ly: number, seed: number, G = 12): { lit: number; q: number } {
  const gx = Math.floor(lx / G), gy = Math.floor(ly / G);
  let best = Infinity, bx = 0, by = 0, br = 1;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = gx + i, cy = gy + j;
    const px = (cx + 0.5 + (hash(cx, cy, seed) - 0.5) * 0.9) * G, py = (cy + 0.5 + (hash(cx, cy, seed + 1) - 0.5) * 0.9) * G;
    const R = G * (0.5 + 0.75 * hash(cx, cy, seed + 2));
    const q = Math.hypot(lx - px, ly - py) / R;
    if (q < best) { best = q; bx = px; by = py; br = R; }
  }
  const dx = (lx - bx) / br, dy = (ly - by) / br;
  return { lit: clamp(-(0.62 * dx + 0.78 * dy) * 1.3, -1, 1), q: best };
}

export const headland = definePainter<HeadlandP>("op.headland", {
  bounds(p) {
    return [-40, -p.h - 60, p.w + 60, 140];
  },
  paint(c, p) {
    const b = c.buf, d = c.d, seed = c.seed;
    const X0 = Math.max(b.ox, Math.floor(c.X(0))), X1 = Math.min(b.x1, Math.ceil(c.X(p.w + 2)));
    // (art loop round 3) the far wooded shore (P3: cooler, simpler, its darks lifted): the woods
    // as masses of leaf clusters of very different sizes with dark pockets between them (never a
    // field of shaded balls), limestone blocks breaking out of the slope with a cap of green, a
    // shoreline that changes as it goes (wet rock, mud, grass to the water, reeds), the lake's
    // mirror starting right at it.
    const crowns = cached(`headland-crowns|${seed}|${p.w}|${p.h}`, () => {
      const r = rng(seed + 120);
      const out: [number, number, number, number][] = [];
      // big trees first (they stand up out of the canopy), then medium, then small ones filling
      for (const [n, r0, r1] of [[34, 18, 34], [150, 9, 17], [280, 4, 9]] as const) {
        for (let i = 0; i < n; i++) {
          const x = p.w * (0.04 + 0.86 * r());
          const T = headTop(p, x, seed);
          if (T === -Infinity || T < 8) continue;
          const depth = (24 + 80 * fbm1(x / 120, seed + 24, 2)) * clamp((0.9 - x / p.w) / 0.14, 0, 1);
          if (depth < 6) continue;
          const R = r0 + (r1 - r0) * r() * (0.55 + 0.45 * (1 - x / p.w)) * clamp(T / 36, 0.45, 1);
          const y = r0 > 15 ? -T - R * (0.3 + 0.35 * r()) : -T + Math.pow(r(), r0 < 8 ? 0.7 : 1.3) * Math.min(depth, T * 0.85) - R * 0.3;
          out.push([x, y, R, Math.floor(r() * 1e6)]);
        }
      }
      // (round 3) the slope below the canopy, filled with crowns down to the shore
      for (let i = 0; i < 260; i++) {
        const x = p.w * (0.04 + 0.80 * r());
        const T = headTop(p, x, seed);
        if (T === -Infinity || T < 14) continue;
        const R = 5 + Math.pow(r(), 1.8) * 12;
        out.push([x, -T + R * 0.4 + r() * Math.max(0, T - R - 6), R, Math.floor(r() * 1e6)]);
      }
      return out.sort((a, q) => a[1] + a[2] * 0.5 - (q[1] + q[2] * 0.5));
    });
    // rock blocks breaking out of the wooded slope: a few, of their own sizes
    const blocks = cached(`headland-blocks|${seed}|${p.w}|${p.h}`, () => {
      const r = rng(seed + 140);
      const out: LimeChunk[] = [];
      for (const fx of [0.16, 0.31, 0.47, 0.63, 0.74]) {
        const x = p.w * (fx + (r() - 0.5) * 0.05), T = headTop(p, x, seed);
        if (T === -Infinity || T < 10) continue;
        const w = 18 + r() * 40, top = -T + 6 + r() * Math.min(40, T * 0.5);
        out.push({ x0: x, x1: x + w, top, foot: Math.min(-1, top + 10 + r() * 18), tilt: (r() - 0.5) * 0.12, z: 0.35 + 0.3 * r(), cap: 2 + r() * 3, shade: 0.08, seed: seed + 150 + Math.round(fx * 100) });
      }
      return out;
    });
    // the ground under the woods: shade, two steps of it, and the shoreline
    for (let x = X0; x < X1; x++) {
      const lx = LX(c, x);
      const T = headTop(p, lx, seed);
      if (T === -Infinity || T < 0.5) continue;
      const u = lx / p.w;
      // Taper the below-waterline shore skirt smoothly along the western peninsula edge (no vertical green wall!)
      const skirtMax = u < 0.30 ? Math.max(2, 136 * Math.pow(clamp((u - 0.02) / 0.28, 0, 1), 1.35) + (vnoise1(lx / 18, seed + 19) - 0.5) * 14) : 136;
      const Y0 = Math.max(b.oy, Math.floor(c.Y(-T) - 1)), Y1 = Math.min(b.y1, Math.ceil(c.Y(skirtMax)));
      // the shoreline's kind here: wet rock, mud, or grass running down to the water
      const kind = vnoise1(lx / 19, seed + 9) * 0.7 + vnoise1(lx / 6, seed + 10) * 0.3;
      const sh = kind < 0.36 ? 3 + 9 * vnoise1(lx / 7, seed + 8) * vnoise1(lx / 2.5, seed + 11) + 2 * vnoise1(lx / 3, seed + 12) : kind < 0.55 ? 1 + vnoise1(lx / 3, seed + 7) : 3 + 3 * vnoise1(lx / 5, seed + 6);
      for (let y = Y0; y < Y1; y++) {
        const ly = LY(c, y);
        if (ly < -T) continue;
        let col: number;
        if (ly > 0) {
          // the shore toward the camera (only seen west of the water)
          const m = vnoise(lx / 40, ly / 9, seed + 7) * 0.7 + vnoise(lx / 11, ly / 4, seed + 6) * 0.3;
          col = m > 0.6 ? P.moss[5]! : m > 0.36 ? P.pine[2]! : P.pine[3]!;
        } else if (-ly < sh) {
          const up = -ly;
          if (kind < 0.36) col = up > sh - 1 ? P.karst[4]! : up < 1.2 ? P.karst[8]! : vnoise1(lx / 2, seed + 13) > 0.6 ? P.karst[7]! : P.karst[6]!;
          else if (kind < 0.55) col = up < 0.8 && vnoise1(lx / 3, seed + 5) > 0.5 ? P.jade[2]! : P.earth[5]!;
          else col = up > sh - 1 ? P.moss[4]! : up < 1.4 ? P.pine[3]! : P.moss[5]!;
        } else {
          // the undergrowth on the slope: leaf clusters of two sizes, dark pockets between
          const s = ly + T;
          // (kagami9 round 1, the critic's W2-5: big cells read as a regular diagonal hatch over the
          // woods) small leaf clusters, the canopy's underside going dark and cool toward the water
          // (the cells' one-way lighting was the hatch itself: blotches of leaves with no direction)
          const n1 = vnoise(lx / 6, ly / 4.5, seed + 15), n2 = vnoise(lx / 2.6, ly / 2.2, seed + 16);
          const k = 3 - (n1 > 0.6 && n2 > 0.42 ? 1 : 0) + (n1 < 0.28 && n2 < 0.6 ? 1 : 0) + (s > 18 ? 1 : 0) + (s > 46 || -ly < 14 ? 1 : 0);
          col = s < 1.5 ? P.moss[4]! : [P.moss[4]!, P.moss[5]!, P.pine[1]!, P.pine[2]!, P.pine[3]!, P.pine[4]!][clamp(k, 1, 5)]!;
        }
        b.set(x, y, col);
      }
    }
    for (const q of blocks) limeChunk(c, q);
    // the woods: each crown a lumpy mass, light only along its upper-left rim, inside it leaf
    // clusters of two sizes catching the light or turning into shade; where a crown meets the one
    // behind it, a dark pocket. Cool greens only (P3).
    const COL = [P.moss[3]!, P.moss[4]!, P.pine[0]!, P.pine[1]!, P.pine[2]!, P.pine[3]!, P.pine[4]!];
    // (kagami9 round 1, the critic's W2-5: "identical round clumps") one massed canopy as ref 04's left
    // woods: each crown lit or shaded by where it stands in the mass (the top toward the sun lit, going
    // dark and cool toward the water), its own ball-shading quiet
    // (the crowns break the canopy's top; under it only a few stand out of the mass of leaves, so the
    // slope reads as one body in shade, not a field of balls)
    for (const [cx, cy, R, cs] of crowns) {
      const T = Math.max(1, headTop(p, Math.max(0, cx), seed));
      const v = clamp((cy + T) / Math.max(30, T * 0.8), -0.6, 1.2);
      if (v > 0.12 && hash1(cs, seed + 160) > 0.22) continue;
      crown(c, cx, cy, R, cs, COL, 2.1 + v * 2.2 + clamp(cx / p.w - 0.5, 0, 1) * 0.6, -1.5, 0.9);
    }
    const r = rng(seed + 20);
    // a pine or two standing out of the woods, anchored cleanly into the canopy
    for (let x = p.w * 0.14; x < p.w * 0.7; x += 140 + r() * 260) {
      const T = headTop(p, x, seed);
      const R = 8 + r() * 8;
      if (d >= 0.3 && T > 36) {
        const py = -T - 10 - R * 0.35;
        stroke(c, [[x, py + 1], [x + (r() - 0.5) * 3, -T + 8]], () => 1.6, () => P.umber[3]!);
        needlePad(c, x, py, R * 2.6, R * 0.7, seed + Math.round(x * 3), 0.2);
      }
    }
    // shrubs leaning out over the water here and there, their undersides dark over the lake
    for (let x = 30; x < p.w * 0.86; x += 40 + r() * 90) {
      const R = 4 + r() * 8;
      if (d >= 0.3) clump(c, x, -R * 0.55 - 1, R, P.moss.slice(3, 7), P.pine.slice(2), 0.55, seed + Math.round(x * 5), 0.7);
    }
    // (kagami9 round 1, the critic's W2-5: "a dead-straight foot with evenly spaced pebbles") the woods'
    // foot dipping into the water: dark low crowns hanging over it in runs of their own lengths (its
    // own rng: nothing above is reseeded), roots going down into the water under them
    {
      const r2 = rng(seed + 300);
      for (let x = p.w * 0.04 + r2() * 20; x < p.w * 0.8;) {
        const run = vnoise1(x / 70, seed + 301);
        if (run > 0.42) {
          const R = 5 + r2() * 9;
          crown(c, x, -R * (0.15 + 0.4 * r2()), R, seed + 3000 + Math.round(x), COL, 4.2 + r2() * 0.8, 2, 0.6);
          if (d >= 0.5 && r2() < 0.55) {
            const rx = x + (r2() - 0.5) * R;
            stroke(c, [[rx, -1.5], [rx + (r2() - 0.5) * 3, 1.5], [rx + (r2() - 0.5) * 4, 3.5]], (u) => (u < 0.4 ? 1.6 : 1), () => P.umber[3]!);
          }
          x += R * (0.8 + 0.6 * r2());
        } else x += 10 + r2() * 30;
      }
    }
    // the water's edge: reeds and grass in clumps, wet stones standing out in the lake
    for (let x = p.w * 0.03; x < p.w; x += 24 + r() * r() * 110) {
      const n = 3 + Math.floor(r() * 10), tall = 5 + r() * 15;
      for (let k = 0; k < n; k++) {
        const bx = x + (r() - 0.5) * 16, a = (r() - 0.45) * 0.5, bd = (r() - 0.45) * 0.8, l = r() * 0.7, ln = tall * (0.4 + 0.6 * r());
        if (d >= 0.3) grass(c, bx, 0.5, ln, a, bd, l);
      }
      if (r() < 0.45 && vnoise1(x / 90, seed + 302) > 0.55) {
        const sx = x + r() * 24, R = 1.5 + r() * r() * 5;
        for (let oy = -R; oy <= 0.5; oy += 0.5) for (let ox = -R * 1.3; ox <= R * 1.3; ox += 0.5) {
          if ((ox / (R * 1.3)) * (ox / (R * 1.3)) + (oy / R) * (oy / R) > 1) continue;
          dot(c, sx + ox, oy, oy > -0.8 ? P.karst[8]! : ox < -R * 0.3 ? P.karst[3]! : P.karst[5]!);
        }
      }
    }
    for (let i = 0; i < 4; i++) {
      const sx = p.w * (0.86 + 0.18 * r()), R = 2 + r() * 4;
      for (let oy = -R; oy <= 0.5; oy += 0.5) for (let ox = -R * 1.3; ox <= R * 1.3; ox += 0.5) {
        if ((ox / (R * 1.3)) * (ox / (R * 1.3)) + (oy / R) * (oy / R) > 1) continue;
        dot(c, sx + ox, oy, oy > -1.2 ? P.karst[7]! : ox < -R * 0.3 ? P.karst[3]! : P.karst[5]!);
      }
    }
    for (let i = 0; i < 70; i++) {
      const x = p.w * (0.66 + 0.38 * r());
      const T = Math.max(0, headTop(p, Math.min(p.w, x), seed));
      const len = 6 + r() * 18;
      const a = (r() - 0.45) * 0.6, bd = (r() - 0.45) * 0.8, l = r() * 0.8;
      if (d >= 0.3 && T < 30) grass(c, x, -T + 1, len, a, bd, l);
    }
  },
});

/**
 * (round 3) One crown of leaves seen side-on: a lumpy mass, light only along its upper-left rim,
 * inside it leaf clusters of two sizes catching the light or turning into shade, a dark pocket
 * where they meet; its lower part in its own shade. Never a shaded ball. `cols` lit to dark,
 * `t0` its middle step.
 */
function crown(c: PaintCtx, cx: number, cy: number, R: number, cs: number, cols: readonly number[], t0: number, maxY = Infinity, soft = 0): void {
  const b = c.buf, d = c.d;
  if (lxOut(c, cx, R)) return;
  const Xa = Math.max(b.ox, Math.floor(c.X(cx - R * 1.3))), Xb = Math.min(b.x1, Math.ceil(c.X(cx + R * 1.3)));
  const Ya = Math.max(b.oy, Math.floor(c.Y(cy - R * 1.2))), Yb = Math.min(b.y1, Math.ceil(c.Y(cy + R * 1.1)));
  const bump = Math.max(2.2, R * 0.35);
  const n = cols.length - 1;
  for (let y = Ya; y < Yb; y++) {
    const ly = LY(c, y);
    if (ly > maxY) continue;
    for (let x = Xa; x < Xb; x++) {
      const lx = LX(c, x);
      const dx = lx - cx, dy = (ly - cy) * 1.1;
      const ang = Math.atan2(dy, dx);
      const rim = R * (0.78 + 0.26 * vnoise1(ang * (R / bump) * 0.5 + 3, cs) + (d >= 0.5 ? 0.08 * vnoise1(ang * (R / bump) * 1.6, cs + 1) : 0)) * (dy > 0 ? 0.86 : 1);
      const q = Math.hypot(dx, dy) / rim;
      if (q > 1) continue;
      const lit = -(0.62 * dx + 0.78 * dy) / rim;
      const L = leafCell(lx, ly, cs + 2, Math.max(5, R * 0.55)), L2 = leafCell(lx, ly, cs + 3, Math.max(3, R * 0.22));
      // (kagami9 round 1, the critic's W2-5: every cell lit on the same diagonal half made a regular
      // hatch across the woods) in a massed canopy the leaf clusters catch the light in blotches
      if (soft > 0) {
        const n1 = vnoise(lx / Math.max(3, R * 0.4), ly / Math.max(2.5, R * 0.32), cs + 9);
        L.lit = (n1 - 0.5) * 2.4 + clamp(lit, -1, 1) * 0.4;
        L2.lit = (vnoise(lx / 2.4, ly / 2.1, cs + 10) - 0.5) * 2.2;
      }
      // (kagami9 round 1) `soft`: a crown inside a massed canopy, shaded by where it is in the mass
      // (its t0) more than as a ball of its own: its own under-shade and rim quieter
      const k1 = 1 - soft * 0.6;
      let t = t0 + (dy > R * 0.2 ? 1.2 * k1 : 0);
      if (L.lit > 0.3) t -= 1;
      else if (L.lit < -0.3) t += 1;
      if (L2.lit > 0.45) t -= 0.6;
      if (L.q > 0.88 && L.lit < 0.1) t += 1.4;
      if (q > 0.8 && lit > 0.3) t -= 1.2 * k1;
      if (q > 0.84 && lit < -0.1) t += 1.2 * k1;
      b.set(x, y, cols[clamp(Math.round(t), 0, n)]!);
    }
  }
}

/** Is a crown at local x with radius R wholly outside this buffer's columns? */
function lxOut(c: PaintCtx, cx: number, R: number): boolean {
  return c.X(cx + R * 1.3) < c.buf.ox || c.X(cx - R * 1.3) > c.buf.x1;
}

export interface ShoreP {
  /** Length along the shore, px; the anchor is its west end at the waterline. */
  w: number;
  /** The walk line's height above the water along the shore [x, h, ...] (local px): nothing here
   *  rises above it where she walks. */
  walk: number[];
  /** Where the shore runs out under the water (local x). */
  end: number;
  /** Round 80 (W-HUNT-80-04): Skip procedural 3-shade blob bush when fine-1:1 NB3 west-shore-thicket replaces it. */
  noBush?: boolean;
  /** Round 82 (W-HUNT-82-02): Omit blocky procedural front water chunks when NB3 `west-shore-water-rocks` replaces them. */
  noFrontRocks?: boolean;
  /** Round 84 (W-HUNT-84-03): Omit residual boxy A1..A3 shoreline loaf blocks & flat pale cobble ramp under NB3 shore rocks. */
  noLedge?: boolean;
}

export const shore = definePainter<ShoreP>("op.shore", {
  bounds(p) {
    let hm = 0;
    for (let i = 1; i < p.walk.length; i += 2) hm = Math.max(hm, p.walk[i]!);
    return [-180, -hm - 200, p.w + 60, 12];
  },
  paint(c, p) {
    const d = c.d, seed = c.seed;
    const walkAt = (x: number): number => yAt(p.walk, x);
    const r = rng(seed + 3);
    const e = p.end;
    // a thicket at the shore's west end: shrubs heaped on the bank, tall grass and reeds in
    // front; the dark left edge of the play-west view
    // (a heap of small leaf clusters inside a lopsided mound, so its edge is lumpy at every
    // scale; darker deeper in and lower down, the upper left catching the light)
    if (!p.noBush) {
      const th: [number, number, number, number][] = [];
      const heapH = (x: number): number => {
        const u = (x - 10) / 180;
        if (u <= 0 || u >= 1) return 0;
        // Round 71 (W-HUNT-71-04 #1): Smooth sin(u*PI) rise from 0px at u=0 (kills the razor-sharp 90-deg left vertical wall at 39.7 H!)
        return 126 * Math.pow(1 - u, 0.55) * Math.pow(Math.sin(u * Math.PI), 0.78) * (0.82 + 0.36 * vnoise1(x / 37, seed + 11));
      };
      for (let i = 0; i < 70; i++) {
        const x = 10 + r() * 180;
        const H = heapH(x);
        if (H < 10) continue;
        const v = Math.pow(r(), 0.7);
        // (clusters of very different sizes: a few big heads, many small; clamp R >= 5.5 so zero detached 2px pixels float!)
        const R = Math.max(5.5, 4 + Math.pow(r(), 2.2) * 18 * (1 - v * 0.3));
        th.push([x, -walkAt(x) - H * v * 0.88 + R * 0.35, R, v]);
      }
      th.sort((q, w) => q[1] - w[1]);
      // its body: leaf clusters filling the mound, darker deeper in; then the clusters on its skin
      {
        const b = c.buf;
        const X0 = Math.max(b.ox, Math.floor(c.X(10))), X1 = Math.min(b.x1, Math.ceil(c.X(190)));
        for (let x = X0; x < X1; x++) {
          const lx = LX(c, x);
          const H = heapH(lx) * 0.82 + (vnoise1(lx / 9, seed + 12) - 0.5) * 10;
          if (H < 4) continue;
          const wk = walkAt(lx);
          const Y0 = Math.max(b.oy, Math.floor(c.Y(-wk - H) - 1)), Y1 = Math.min(b.y1, Math.ceil(c.Y(-wk + 3)));
          for (let y = Y0; y < Y1; y++) {
            const ly = LY(c, y);
            const inD = ly + wk + H;
            if (inD < 0 || ly > -wk + 3) continue;
            // big masses of leaves and small clusters in them (two sizes of cell, never one grid)
            const L = leafCell(lx, ly, seed + 13, 26), L2 = leafCell(lx, ly, seed + 14, 8);
            const t = 0.42 - (L.lit > 0.35 ? 0.22 : L.lit > -0.2 ? 0 : -0.18) - L2.lit * 0.1 + clamp(inD / 70, 0, 1) * 0.5 + (L.q > 0.85 && L.lit < 0 ? 0.24 : 0);
            const i = clamp(Math.round(t * 4), 0, 4);
            b.set(x, y, [P.moss[3]!, P.moss[4]!, P.moss[5]!, P.pine[2]!, P.pine[3]!][i]!);
          }
        }
      }
      // (round 3 + Round 74 W-HUNT-74-05 #3) organic multi-scale alpine scrub crowns (`soft = 0.72` kills concentric
      // puffball domes, replacing round ball-shading halos with jagged layered leaf blotches & dark pockets!)
      const TH = [P.moss[2]!, P.moss[3]!, P.moss[4]!, P.moss[5]!, P.pine[1]!, P.pine[2]!, P.pine[3]!];
      for (const [x, y, R, v] of th) if (v > 0.55) crown(c, x, y, R * 1.05, seed + Math.round(x * 13 + y * 7), TH, 2.3 + (1 - v) * 1.4, Infinity, 0.72);
      if (d >= 0.3) {
        for (let i = 0; i < 24; i++) {
          const sx = 24 + r() * 150, H = heapH(sx);
          if (H < 18) continue;
          grass(c, sx, -walkAt(sx) - H * (0.72 + 0.22 * r()) + 2, 5 + r() * 9, (r() - 0.5) * 1.2, (r() - 0.45) * 1.4, r());
        }
      }
    }
    // (art loop round 3) the shore itself: limestone chunks stepping down into the water at
    // different heights and depths (Dex's chunk sketch; the top half of round-3/gen/g4): the bank's
    // back blocks carry the walk line on their tops under a cap of turf, nearer and lower blocks
    // stand in front of them in the water casting their shadows on them, mud and pebbles where the
    // ground runs out under the jetty's first piles, stones half sunk in front, reeds in clumps, a
    // kinked branch of driftwood. Every contact with the lake has its wet band and bright line; the
    // lake mirrors all of it (play plane). No edge runs straight for more than a few blocks.
    const top = (x: number): number => -walkAt(x);
    // the ground under the jetty's first piles: from the walk line's end down to the water, concave
    const mudH = (x: number): number => {
      const k = clamp((x - e * 0.66) / (e * 0.34), 0, 1);
      return Math.max(0, walkAt(Math.min(x, e * 0.73)) * Math.pow(1 - k, 1.6)) + (vnoise1(x / 11, seed + 31) - 0.5) * 3 + (vnoise1(x / 3, seed + 32) - 0.5) * 1.2;
    };
    // behind the path the ground rises in a few blocks of its own (darker, cooler, simpler): they
    // break the long walk line into an irregular skyline (the path meets their feet)
    // Round 83 (W-HUNT-83-02): Skip boxy procedural `back` step cubes when NB3 `west-shore-water-rocks` owns the shore!
    const back: LimeChunk[] = [];
    for (const [fx0, fx1, up, z] of [[0.33, 0.45, 15, 0.2], [0.56, 0.67, 24, 0.14]] as const) {
      const x0 = e * fx0 + (r() - 0.5) * 6, x1 = e * fx1 + (r() - 0.5) * 6;
      back.push({ x0, x1, top: top(x0) - up * (0.8 + 0.4 * r()), foot: top((x0 + x1) / 2) + 3, tilt: (r() - 0.5) * 0.1, z, cap: 3 + r() * 3, shade: 0.08, seed: seed + 50 + Math.round(fx0 * 100) });
    }
    if (!p.noFrontRocks) {
      for (const q of back) limeChunk(c, q);
      for (const q of back) {
        // shrubs and grass on their tops
        const n = 4 + Math.floor(r() * 6);
        for (let k = 0; k < n; k++) {
          const gx = q.x0 + 3 + r() * (q.x1 - q.x0 - 6), ln = 3 + r() * 9;
          if (d >= 0.3) grass(c, gx, chunkTop(q, gx) + 1.5, ln, (r() - 0.45) * 0.9, (r() - 0.4) * 1.1, r());
        }
        // (Round 73 W-HUNT-73-04) Soft alpine moss-grass spray instead of flat-bottomed round green ovals
        if (r() < 0.6 && d >= 0.3) {
          const tx = q.x0 + (q.x1 - q.x0) * (0.2 + 0.6 * r()), ty = chunkTop(q, (q.x0 + q.x1) / 2) + 1;
          for (let b2 = 0; b2 < 5; b2++) grass(c, tx + (b2 - 2) * 1.8, ty, 3.5 + r() * 5.5, (b2 - 2) * 0.22 + (r() - 0.5) * 0.3, (r() - 0.45) * 0.8, r());
        }
      }
    }
    // the bank's blocks, carrying the walk line on their tops under a cap of turf: each its own
    // block (a joint, a notch where they meet), the nearer, lower ones standing in front
    // (Round 74 W-HUNT-74-05 #3) Keep A1 strictly where the west shore meets the lake (x0 = -28, water: undefined)
    // so NO 180px ruler-straight dark horizontal bar or cyan waterline ticks paste across dry op.rock cliff at 37.8 H!
    const A1: LimeChunk = { x0: -28, x1: e * 0.15, top: top(0), foot: 6, topAt: (x) => top(x) + 0.6 + Math.max(0, x - e * 0.12) * 0.25, z: 0.4, cap: 3, shade: 0.05, seed: seed + 41 };
    const A2: LimeChunk = { x0: e * 0.145, x1: e * 0.4, top: top(e * 0.3), foot: 6, topAt: (x) => top(x) + 0.6 + Math.max(0, e * 0.17 - x) * 0.3, z: 0.24, cap: 3, water: 0, shade: 0.07, seed: seed + 43 };
    const A3: LimeChunk = { x0: e * 0.395, x1: e * 0.71, top: top(e * 0.5), foot: 6, topAt: (x) => top(x) + 1.2, z: 0.34, cap: 3, water: 0, shade: 0.07, seed: seed + 44 };
    // (round 5, the critic: "loaves on one ruled base") B tips hard toward the water
    // (round 6, the critic: "the shore still sits at one level: step it down to the water across at
    // least 30 px of height") the bank's blocks carry the walk line 35-48 px over the water; in front
    // of them the steps go down in clear treads: B a step down (about 24 px over the water), B2 and
    // the slab D lower still (12-16), C and a stone nearly awash
    const B: LimeChunk = { x0: e * 0.1, x1: e * 0.23, top: -23 - 3 * r(), foot: 5, tilt: 0.12, z: 0.86, cap: 3, water: 0, flat: true, seed: seed + 45 };
    const B2: LimeChunk = { x0: e * 0.245, x1: e * 0.36, top: -13 - 3 * r(), foot: 5, tilt: -0.05, z: 0.74, cap: 2, water: 0, flat: true, seed: seed + 46 };
    const C: LimeChunk = { x0: e * 0.55, x1: e * 0.63, top: -7 - 2 * r(), foot: 5, tilt: 0.1, z: 0.96, cap: 1.5, water: 0, seed: seed + 47 };
    // the back blocks first, the nearer ones' shadows on them (skipped when NB3 West Shore rocks own the entire bank edge!)
    if (!p.noLedge) {
      limeChunk(c, A1, [B]);
      limeChunk(c, A2, [B, B2]);
      limeChunk(c, A3, [C]);
    }
    // the turf on the bank: blades standing up out of the walk line in clumps with gaps, so its
    // edge is never ruled; a few strands hanging over the stone face
    for (let x = -165; x < e * 0.7; x += 4 + r() * r() * 26) {
      const n = 2 + Math.floor(r() * 7), rich = vnoise1(x / 37, seed + 33);
      for (let k = 0; k < n; k++) {
        const gx = x + (r() - 0.5) * 8, ln = (2.5 + r() * 8) * (0.5 + rich), a = (r() - 0.45) * 0.9, bd = (r() - 0.4) * 1.1, l = r();
        if (d >= 0.3) grass(c, gx, top(gx) + 1.5, ln, a, bd, l);
      }
      if (r() < 0.22 && d >= 0.3) {
        const sx = x + r() * 6, ln = 4 + r() * 9;
        for (let s = 0; s < ln; s += 0.5) dot(c, sx + Math.sin(s / 3 + x) * 0.8, top(sx) + 5 + s, s < ln * 0.5 ? P.moss[5]! : P.moss[6]!);
      }
    }
    // (Round 73 W-HUNT-73-04 + Round 84 W-HUNT-84-03) Skip flat pale procedural cobble ramp when NB3 `west-shore-edge-rocks` owns it!
    if (!p.noLedge) {
      const b = c.buf;
      const X0 = Math.max(b.ox, Math.floor(c.X(e * 0.4))), X1 = Math.min(b.x1, Math.ceil(c.X(e * 1.08)));
      for (let x = X0; x < X1; x++) {
        const lx = LX(c, x);
        const H = mudH(lx);
        if (H < 0.6) continue;
        for (let y = Math.max(b.oy, Math.floor(c.Y(-H) - 1)); y < Math.min(b.y1, Math.ceil(c.Y(5))); y++) {
          const ly = LY(c, y);
          if (ly < -H) continue;
          if (inChunk(C, lx, ly) || (lx < A3.x1 + 2 && inChunk(A3, lx, ly))) continue;
          const s = ly + H;
          const nStrata = vnoise((lx * 0.85 + ly * 0.45) / 10, ly / 3.2, seed + 36);
          let col: number;
          if (ly > 0.5) col = P.karst[8]!;
          else if (ly > -0.5) col = vnoise1(lx / 5.5, seed + 34) > 0.72 ? P.karst[6]! : P.karst[8]!;
          else if (s < 1.2) col = nStrata > 0.56 ? P.moss[4]! : P.karst[4]!;
          else if (-ly < 2.2 + 1.5 * vnoise1(lx / 6, seed + 35)) col = P.karst[7]!;
          else col = nStrata > 0.62 ? P.karst[5]! : nStrata < 0.28 ? P.pine[3]! : P.karst[6]!;
          b.set(x, y, col);
        }
      }
      // Crisp 1:1 faceted cool-limestone cobbles (R = 2.0..4.4px, lit upper-left bevel + cool slate underside, 0 1px static!)
      for (let x = e * 0.44; x < e * 1.00; x += 6.5 + r() * 8.5) {
        const dens = vnoise1(x / 24, seed + 37);
        if (r() > dens * 1.05) continue;
        const H = mudH(x);
        if (H < 2.5) continue;
        const R = 2.0 + r() * 2.4 * (0.6 + 0.4 * dens);
        const py = -H + 1.4 + r() * Math.min(H - 2, 5.5);
        for (let oy = -R; oy <= 0.6; oy += 0.5) for (let ox = -R * 1.45; ox <= R * 1.45; ox += 0.5) {
          const rx = ox / (R * 1.45), ry = oy / R;
          if (rx * rx + ry * ry > 1 + 0.14 * (vnoise1((x + ox) / 3, seed + 39) - 0.5)) continue;
          const lit = (-0.65 * rx - 0.76 * ry);
          dot(c, x + ox, py + oy, oy > 0.0 ? P.karst[8]! : lit > 0.48 ? P.karst[3]! : lit > 0.05 ? P.karst[4]! : lit > -0.35 ? P.karst[6]! : P.karst[7]!);
        }
      }
    }
    // the nearer blocks standing in the water in front of the bank (skipped when NB3 `west-shore-water-rocks` replaces them!)
    if (!p.noFrontRocks) {
      limeChunk(c, B);
      limeChunk(c, B2, [B]);
      limeChunk(c, C);
    }
    // (round 5, the critic: "loaves on one ruled base at y about 787") the blocks meet the water at
    // different heights: mud shelves heaped against their feet, each its own height and its own lit
    // lip, stepping down into the water, two of the blocks buried in them to well up their faces,
    // reeds and sedge growing out of them, a bright line only where the lake laps a shelf
    const shelf = (x0: number, x1: number, h0: number, sd: number): void => {
      const b = c.buf;
      // heaped against the block at its high end, falling away to the water in two or three treads
      const hi = hash1(9, sd) < 0.5;
      const hAt = (lx: number): number => {
        const u = (lx - x0) / (x1 - x0);
        if (u < 0 || u > 1) return -1;
        const v = hi ? u : 1 - u;
        const ends = Math.min(1, (1 - v) / 0.3);
        const nT = 2 + Math.floor(hash1(1, sd) * 2);
        const tv = v * nT + 0.35 * (vnoise1(lx / 9, sd + 1) - 0.5);
        const ti = Math.min(nT - 1, Math.floor(tv)), tf = clamp((tv - ti - 0.8) / 0.2, 0, 1);
        const tH = (k: number): number => 1 - 0.3 * k + 0.14 * (hash1(k, sd + 2) - 0.5);
        const th = h0 * (tH(ti) + (ti < nT - 1 ? (tH(ti + 1) - tH(ti)) * tf * tf * (3 - 2 * tf) : 0));
        return Math.max(0.5, th * Math.pow(ends, 0.7) + (vnoise1(lx / 4.5, sd + 3) - 0.5) * 2.4 + (vnoise1(lx / 1.7, sd + 11) - 0.5) * 1);
      };
      const X0 = Math.max(b.ox, Math.floor(c.X(x0))), X1 = Math.min(b.x1, Math.ceil(c.X(x1)));
      for (let x = X0; x < X1; x++) {
        const lx = LX(c, x);
        const H = hAt(lx);
        if (H < 0.6) continue;
        const lip = hAt(lx - 2) < H - 1.2;
        for (let y = Math.max(b.oy, Math.floor(c.Y(-H) - 1)); y < Math.min(b.y1, Math.ceil(c.Y(1))); y++) {
          const ly = LY(c, y);
          if (ly < -H) continue;
          const sdp = ly + H;
          let col: number;
          // (Round 73 W-HUNT-73-04) Stratified cool weathered limestone toe ledges & soft moss cushions
          // matching op.rock & wpass-hero-crag-pine (replaces warm mud bars & neon P.jade[1] horizontal stripes!)
          const sn = vnoise((lx * 0.85 + ly * 0.45) / 8.5, ly / 2.8, sd + 8);
          if (ly > -0.5) col = vnoise1(lx / 5.5, sd + 4) > 0.74 ? P.karst[6]! : P.karst[8]!;
          else if (sdp < 1.2) col = lip || vnoise1(lx / 6, sd + 5) > 0.48 ? P.moss[3]! : P.karst[3]!;
          else if (sdp < 2.8 && vnoise1(lx / 3.4, sd + 6) > 0.42) col = vnoise1(lx / 7, sd + 9) > 0.5 ? P.moss[4]! : P.moss[5]!;
          else if (-ly < 2 + 1.5 * vnoise1(lx / 6, sd + 7)) col = P.karst[8]!;
          else col = sn > 0.64 ? P.karst[4]! : sn > 0.36 ? P.karst[6]! : P.karst[7]!;
          b.set(x, y, col);
        }
      }
      // sedge and reeds out of it in clumps, a gap between
      if (d >= 0.3) for (let gx = x0 + 3 + r() * 6; gx < x1 - 3; gx += 5 + r() * r() * 28) {
        const H = hAt(gx);
        if (H < 1.5) continue;
        const n = 2 + Math.floor(r() * 5);
        for (let k = 0; k < n; k++) grass(c, gx + (r() - 0.5) * 5, -H + 1, 4 + r() * 12, (r() - 0.5) * 0.6, (r() - 0.45) * 1.1, r() * 0.7);
      }
    };
    // (Round 74 W-HUNT-74-05 #3) Start western toe shelf at x = -14 (not -120) so dry cliff rock stays clean
    if (!p.noFrontRocks) {
      shelf(-14, e * 0.1, 12 + 4 * r(), seed + 71);
      shelf(e * 0.22, e * 0.42, 17 + 4 * r(), seed + 72);
      shelf(e * 0.5, e * 0.61, 8 + 3 * r(), seed + 73);
      // stones half sunk in front, in a loose group: each a small chunk with its wet band and line
      const stones: LimeChunk[] = [];
      for (const [fx, fw, fh] of [[0.9, 15, 5], [0.97, 24, 7], [1.06, 9, 3], [1.13, 13, 4]] as const) {
        const x0 = e * fx + (r() - 0.5) * 10;
        stones.push({ x0, x1: x0 + fw * (0.8 + 0.4 * r()), top: -fh * (0.8 + 0.4 * r()), foot: 3, tilt: (r() - 0.5) * 0.12, z: 0.62 + 0.3 * r(), cap: r() < 0.5 ? 1.5 : 0, water: 0, seed: seed + 60 + Math.round(fx * 100) });
      }
      for (const q of stones) limeChunk(c, q);
    }
    // a branch of driftwood washed up against the near block: kinked, tapering, silvered on top,
    // its far end in the water; its shadow on the mud under it
    {
      const x0 = C.x1 - 6, y0 = C.top + 3;
      const pts: [number, number][] = [];
      let x = x0, y = y0;
      for (let k = 0; k <= 9; k++) {
        pts.push([x, y]);
        const kink = k === 3 || k === 6 ? (k === 3 ? -0.5 : 0.35) : 0;
        x += 6.5 + r() * 2.5;
        y += 1.3 + kink * 4 + (r() - 0.5) * 0.8;
      }
      if (d >= 0.3) {
        for (const [px, py] of pts) if (py < -0.5) dot(c, px + 1, py + 2.2, P.umber[3]!);
        stroke(c, pts, (u) => 3.4 - 2 * u, (u, sd) => {
          const [, py] = pts[Math.min(pts.length - 1, Math.round(u * (pts.length - 1)))]!;
          if (py > -0.6) return P.umber[2]!;
          return sd < -0.3 ? P.earth[1]! : sd < 0.4 ? P.earth[3]! : P.umber[1]!;
        });
        const [bx, by] = pts[4]!;
        stroke(c, bladePath(bx, by - 1, 5 + r() * 4, 0.6, -0.5), () => 1, () => P.earth[2]!);
      }
    }
    // reeds where the shore goes into the water, three clumps of their own heights
    for (const [rx, rw, rh, n] of [[e * 0.47, 14, 20, 12], [e * 0.69, 10, 13, 8], [e * 1.17, 18, 26, 15]] as const) {
      for (let k = 0; k < n; k++) {
        const bx = rx + (r() - 0.5) * rw, ln = rh * (0.35 + 0.65 * r());
        if (d >= 0.3) grass(c, bx, 0.5 - Math.max(0, mudH(bx)) * 0.4, ln, (r() - 0.5) * 0.35, (r() - 0.5) * 0.8, r() * 0.7);
      }
    }
    // tall grass in front of the thicket's foot (on the bank's top)
    for (let i = 0; i < 34; i++) {
      const x = 10 + r() * 190;
      const ln = 8 + r() * 26 * (1 - x / 260), a = (r() - 0.5) * 0.7, bd = (r() - 0.4) * 1.4, l = r();
      grass(c, x, -walkAt(x) + 2, ln, a, bd, l * 0.8, ln > 26);
    }
  },
});


// ---------------------------------------------------------------------------
// Kagami's east end (front plane): op.scree, where the lake runs out against the foot of the
// east lip. (Round 3) A few big limestone blocks fallen from the lip lie half sunk in the
// shallows in a chain coming toward the camera: the nearer a block, the lower in the frame and the
// bigger it is, each on its own waterline with a wet band, a bright line and its own painted
// reflection; they overlap where the water ends against the rock, so the lake never ends in a
// ruled edge, and leave the water open round their west sides. Drawn in whole level-1 px.

export interface ScreeP {
  /** Length along the waterline, px (anchor: its west end at the waterline). */
  w: number;
  /** How far toward the camera (down the frame) the chain of blocks reaches, px. */
  deep: number;
  /** Height of the tallest blocks above the waterline (against the lip at the east end), px (default 26). */
  h?: number;
}

/**
 * (round 7, the water lane; Dex: "the sudden water cutoff between the wood part at the start and the
 * path") The talus the scree's blocks lie in: a bank of fallen stones heaped against the lip's foot,
 * high against the cliff on its east side and spreading west and toward the camera into the
 * shallows, its water side stepping in and out in runs of its own lengths. The lake runs on under it
 * (kagami-rock.ts LAKE_HOLD), so between the blocks the water meets stone, never a ruled end of its
 * own with the cliff's pale face showing past it.
 */
interface Talus {
  W: number;
  D: number;
  seed: number;
}

/** Its water side (local x) at local y: west of the lip, stepping out toward the camera. */
function talusLeft(T: Talus, ly: number): number {
  const s = T.seed;
  const u = clamp(ly / T.D, 0, 1.2);
  // runs of 4 to 12 px down the shore, each its own step in or out; a slow wander and a hand wobble
  const ra = Math.floor((ly + 40) / 4);
  const ka = ra - (hash1(ra, s + 1) < 0.45 ? 1 : 0) - (hash1(ra, s + 2) < 0.25 ? 1 : 0);
  const jog = (hash1(ka, s + 3) - 0.5) * 12;
  return T.W * (0.6 - 0.2 * u) + jog + (vnoise1(ly / 17, s + 4) - 0.5) * 10 + (vnoise1(ly / 3.1, s + 5) - 0.5) * 1.6;
}

/** Its east side: the heap's front slope falling away from the cliff toward the camera. */
function talusRight(T: Talus, ly: number): number {
  const u = clamp(ly / T.D, 0, 1.2);
  return T.W * (1.16 - 0.26 * u * u) + (vnoise1(ly / 9, T.seed + 6) - 0.5) * 10;
}

/** Its top (local y): blocks just breaking the water, a low heap against the lip's foot. */
function talusTop(T: Talus, lx: number): number {
  const s = T.seed;
  const e = lx - T.W * 0.95;
  const heap = e > 0 ? e * (0.3 + 0.2 * vnoise1(lx / 13, s + 7)) : 0;
  // the skyline breaks into the tops of single blocks
  const st = Math.floor(lx / 16 + vnoise1(lx / 9, s + 8) * 0.8);
  return -Math.min(8, heap) - 2.5 * hash1(st, s + 9) * (e > -24 ? 1 : 0.3);
}

function inTalus(T: Talus, lx: number, ly: number): boolean {
  if (ly > T.D * 1.12 || ly < talusTop(T, lx)) return false;
  return lx >= talusLeft(T, ly) && lx <= talusRight(T, ly);
}

/**
 * The talus, side-on with the light up and to the left, in the shade of the slabs and the lip: big
 * blocks of their own sizes (wider than tall: we see them nearly edge-on), dim, only their upper
 * left rims catching light, deep crevices round them; moss on the odd top; wet and dark with algae
 * where the lake laps its water side, a broken bright line on the water just off it.
 */
function paintTalus(c: PaintCtx, T: Talus): void {
  const b = c.buf, s = T.seed;
  const X0 = Math.max(b.ox, Math.floor(c.X(T.W * 0.2 - 16))), X1 = Math.min(b.x1, Math.ceil(c.X(T.W * 1.3)));
  const Y0 = Math.max(b.oy, Math.floor(c.Y(-22))), Y1 = Math.min(b.y1, Math.ceil(c.Y(T.D * 1.12 + 1)));
  // (kagami9 round 1, the critic's W2-3: "round cobbles", a dry-stone wall of jittered cells) the talus
  // is a stack of fallen blocks, Dex's sketch: rows of them coming toward the camera, each block its
  // own size, its top a ledge (green on the odd one), each nearer row lower in the frame and standing
  // in front of the one behind, casting its shadow back up and to the right onto it; the deep shade
  // between them shows only in the gaps
  for (let y = Y0; y < Y1; y++) {
    const ly = LY(c, y);
    const xl = talusLeft(T, ly);
    for (let x = X0; x < X1; x++) {
      const lx = LX(c, x);
      if (!inTalus(T, lx, ly)) {
        // the lake lapping its water side: subtle muted sky-jade/wet-slate contact (zero neon cyan bar)
        if (ly > 1 && lx < xl && xl - lx <= 1.05 && vnoise1(ly / 2.8, s + 30) > 0.62) b.set(x, y, ly < T.D * 0.5 ? P.jade[3]! : P.karst[6]!);
        continue;
      }
      // the shade between and behind the blocks: dark, wet toward the water side
      const wet = clamp(1 - (lx - xl) / 8, 0, 1);
      b.set(x, y, wet > 0.5 || vnoise(lx / 5, ly / 4, s + 40) > 0.55 ? P.karst[8]! : P.karst[7]!);
    }
  }
  const rows = cached(`talus-rows|${s}|${T.W}|${T.D}`, () => {
    const r = rng(s + 50);
    const out: LimeChunk[][] = [];
    // (kagami9 round 1, second pass: rows of many small blocks of one size still read as a busy wall)
    // fewer rows, fewer and bigger blocks of very different widths, some standing taller than their row
    for (let y = -4; y < T.D * 1.08;) {
      // (kagami9 round 1, worker 2, third pass: the rows of slabs, each with its bedding lines, still read
      // as a dry-stone wall at play zoom) deeper rows of bigger blocks, most of them unbedded lumps
      const step = 26 + r() * 18;
      const row: LimeChunk[] = [];
      // (its extent over the whole row: with deep rows, the talus side sampled at mid-row left the shade
      // behind the blocks showing past the row's last block)
      const a = talusLeft(T, y + step * 0.5) - 3;
      const z = Math.max(talusRight(T, y), talusRight(T, y + step * 0.5), talusRight(T, y + step)) + 4;
      for (let x = a + (r() - 0.5) * 6; x < z - 4;) {
        const w = 44 + r() * 46 + r() * r() * 80;
        const top = y - 4 - r() * 8 - (r() < 0.3 ? 8 + r() * 10 : 0) - (w > 60 ? 4 : 0);
        const v = clamp(y / T.D, 0, 1);
        // (the nearest rows stand in the lake: wet feet, each on its own waterline, never one ruled row)
        const inLake = y + step > T.D * 0.9;
        const wl = y + step + 1 + 5 * hash1(row.length, s + out.length * 7 + 60);
        row.push({ x0: x, x1: Math.min(z + 8, x + w), top, foot: inLake ? wl + 3 : y + step + 6, tilt: (r() - 0.5) * 0.16, z: 0.35 + 0.4 * v + 0.15 * r(), cap: r() < 0.3 ? 1 + r() * 2 : 0, shade: 0.22 - 0.1 * v + 0.08 * r(), round: 0.35 + 0.4 * r(), flat: r() < 0.2, water: inLake ? wl : undefined, seed: s + 500 + out.length * 97 + row.length * 13 });
        x += w * (0.82 + 0.3 * r()) + (r() < 0.25 ? 3 + r() * 5 : 0);
      }
      out.push(row);
      y += step;
    }
    return out;
  });
  rows.forEach((row, i) => {
    const nearer = rows[i + 1] ?? [];
    for (const k of row) {
      // (inside the talus only: its water side stays the stepped shore the water's hold expects)
      if (k.x1 < talusLeft(T, k.foot) - 4) continue;
      limeChunk(c, k, nearer);
    }
  });
}

export const scree = definePainter<ScreeP>("op.scree", {
  bounds(p) {
    return [-64, -(p.h ?? 26) * 1.5 - 50, p.w + 46, p.deep * 1.2 + 100];
  },
  paint(c, p) {
    const b = c.buf, d = c.d, seed = c.seed;
    // (art loop round 3) a few big blocks fallen from the lip, lying in the shallows where the lake
    // runs out against its foot: a chain of them coming toward the camera (each nearer one lower
    // in the frame, bigger, standing on its own waterline), overlapping so the water never ends
    // on a ruled line against the rock, the lake open round their west sides. Each block stands
    // in the water on its own wet band and bright line and paints its own reflection (the lake
    // does not mirror the front plane below its waterline), broken by ripples and fading down;
    // reeds in their joints, a branch of driftwood across two of them.
    const H = p.h ?? 26, W = p.w, D = p.deep;
    const r = rng(seed + 20);
    // [x0, x1 as shares of w, base as a share of deep, height as a share of h, tilt, z, shade]:
    // one big block against the lip, a slab fallen aslant, small ones between, a big one nearest
    // (they overlap down the band where the lake's end falls in front of the lip, x 0..16 at the
    // frames that see it, so no ruled edge of water against rock shows between them)
    const plan: [number, number, number, number, number, number, number][] = [
      // (round 4, the critic's "scree pillows": blocks of one size and value, each a rounded box)
      // (round 6, the critic's P4: "still rounded grey pillows, each with a moss cap and a ruled
      // waterline") slabs broken off the bedded lip: wider than they are tall, flat tops, sharp
      // corners, a bedding plane or two across each, stacked and offset; one fallen aslant; the
      // nearest the darkest, low and wide
      // (kagami9 round 1, the critic's W2-3: "stacked rectangular slabs with dark joints", every one
      // the same width and the same flat slab) chunks each a different size and shape, overlapping at
      // different depths (Dex's sketch): a tall block fallen upright against the lip, a broad slab
      // fallen aslant behind a small one, a squat cube, the nearest a long low ledge and a narrow
      // stone; green only on the top ledges, each casting its shadow down and to the right
      // (Round 73 W-HUNT-73-04) Natural battered limestone talus proportions (eliminates tall vertical 8-bit dominoes!)
      [0.44, 0.88, 0.02, 1.85, -0.06, 0.4, 0.04],
      [-0.06, 0.62, 0.12, 0.85, 0.17, 0.52, 0.06],
      [0.64, 1.08, 0.24, 1.15, -0.14, 0.62, 0.1],
      [-0.08, 0.42, 0.46, 1.32, 0.08, 0.78, 0.12],
      [-0.2, 0.6, 0.8, 0.96, 0.03, 0.9, 0.2],
      [0.48, 0.70, 0.94, 0.98, -0.16, 0.95, 0.24],
    ];
    const ks: LimeChunk[] = plan.map(([a, q, bs, hs, tl, z, sh], i) => {
      const base = D * bs, x0 = W * a + (r() - 0.5) * 6, x1 = W * q + (r() - 0.5) * 6;
      return { x0, x1, top: base - H * hs * (0.9 + 0.2 * r()) - Math.max(0, -tl) * (q - a) * W, foot: base + 3, tilt: tl, z, shade: sh * 0.45 + 0.02, cap: i % 3 === 1 ? 1.5 : 2.5 + r() * 2.2, water: base, round: i % 2 ? 0.68 : 0.45, flat: i === 4, seed: seed + 100 + i * 17 };
    });
    // stones half sunk off the west sides, in the open water
    for (const [a, bs, sw, sh] of [[-0.3, 0.08, 13, 5], [-0.27, 0.36, 9, 4], [-0.36, 0.84, 16, 6]] as const) {
      const x0 = W * a + (r() - 0.5) * 4, base = D * bs;
      ks.push({ x0, x1: x0 + sw, top: base - sh, foot: base + 2, tilt: (r() - 0.5) * 0.2, z: 0.8, cap: r() < 0.5 ? 1 : 0, water: base, seed: seed + 200 + Math.round(bs * 100) });
    }
    // (round 5: "a pale wedge with a ruled side" under the lake's end) behind the slabs, toward the
    // lip, fallen blocks in its shadow
    // (round 6, the critic's P4: "a tile of dark rounded cells, like fish scales or cobbles, with a ruled
    // diagonal edge") a few distinct blocks of their own sizes, each on its own waterline, wet at its
    // foot, stepping down toward the camera, and a scatter of small dark stones between them
    const tplan: [number, number, number, number, number][] = [
      // [x0, x1 (shares of w), base (share of deep), height px, tilt]
      [0.5, 0.84, 0.0, 22, -0.08], [0.78, 1.14, 0.1, 15, 0.1], [0.58, 0.74, 0.19, 9, 0.2],
      [0.86, 1.08, 0.3, 18, -0.12], [0.66, 0.9, 0.42, 11, 0.06], [0.9, 1.04, 0.55, 7, 0.25],
    ];
    const tk: LimeChunk[] = tplan.map(([a2, q2, bs, hh, tl], i) => {
      const base = D * bs, x0 = W * a2 + (r() - 0.5) * 4, x1 = W * q2 + (r() - 0.5) * 4;
      return { x0, x1, top: base - hh * (0.85 + 0.3 * r()), foot: base + 3, tilt: tl, z: 0.3 + 0.1 * (i % 2), shade: 0.10, cap: i % 2 === 0 ? 1 + r() * 1.5 : 0, water: base, round: 0.55, seed: seed + 300 + i * 13 };
    });
    // (round 7) the talus they lie in, under everything; the blocks standing on it are dry at the
    // foot (a crevice of shadow there), the ones out in the water keep their wet band and reflection
    const tal: Talus = { W, D, seed: seed + 900 };
    paintTalus(c, tal);
    const dry = new Set([...ks, ...tk].filter((k) => inTalus(tal, (k.x0 + k.x1) / 2, k.water! + 1)));
    const lay = (k: LimeChunk, casters: LimeChunk[]): void => limeChunk(c, dry.has(k) ? { ...k, water: undefined } : k, casters);
    for (const k of tk) reflect(k);
    for (let i = 0; i < tk.length; i++) lay(tk[i]!, tk.slice(i + 1));
    // the reflections first (each block's, below its own waterline, broken by ripples and
    // fading downward), then the blocks back to front over them
    for (const k of ks) reflect(k);
    function reflect(k: LimeChunk): void {
      // Round 69 (Dex #944): Reflect EVERY rock face standing over visible water (inTalus below clips only
      // pixels genuinely covered by foreground talus; never skip an entire block floating over open blue water!),
      // extending natural rippled reflections down to 85% of rock height (up to 82px) with zero flat grey tray!
      const base = k.water!;
      const hgt = Math.max(2, base - k.top);
      const reach = Math.min(hgt < 12 ? Math.max(8, hgt * 0.95) : hgt * 0.88, 82);
      const Y0 = Math.max(b.oy, Math.floor(c.Y(base + 0.5))), Y1 = Math.min(b.y1, Math.ceil(c.Y(base + reach)));
      const X0 = Math.max(b.ox, Math.floor(c.X(k.x0 - 8))), X1 = Math.min(b.x1, Math.ceil(c.X(k.x1 + 8)));
      for (let y = Y0; y < Y1; y++) {
        const ly = LY(c, y);
        const dn = ly - base;
        const my = base - dn;
        const row = Math.floor(ly);
        const frac = dn / Math.max(1, reach);
        // Organic horizontal ripple sway matching Kagami's water shader (grows gently downward)
        const wave = Math.round(
          Math.sin(dn * 0.36 + k.seed * 0.17) * (0.7 + dn * 0.045) +
          (vnoise1(dn / 4.2, seed + 30 + (k.seed % 19)) - 0.5) * (1.8 + dn * 0.06),
        );
        for (let x = X0; x < X1; x++) {
          const lx = LX(c, x);
          if (inTalus(tal, lx, ly)) continue;
          const sx = lx + wave;
          if (!inChunk(k, sx, my)) continue;
          // Soft horizontal edge dissolution (no straight vertical clip)
          const [sa, sb] = chunkSides(k, my), ed = Math.min(sx - sa, sb - sx);
          if (ed < 4 && hash(Math.floor(lx), Math.floor(ly), seed + 35) * 4 > ed + 0.6) continue;
          // Natural horizontal water-ripple breaks thickening softly toward the tail (zero flat horizontal tray cutoff!)
          if (dn > 2.2 && hash1(row, seed + 31) < 0.08 + 0.34 * frac && hash1(Math.floor((lx + 38 * hash1(row, seed + 33)) / 18), seed + row) < 0.72) continue;
          if (frac > 0.42 && hash1(Math.floor((lx + 26 * hash1(Math.floor(dn / 2), seed + 34)) / 16) * 7 + Math.floor(dn / 2), seed + 32) < (frac - 0.42) * 1.45) continue;
          const T = chunkTop(k, sx), s = my - T;
          const span = Math.max(1, sb - sa), u = (sx - sa) / span;
          const f = Math.min(3, Math.floor(frac * 3.4));
          // Preserve sunlit west bevel, moss crown, and cool limestone shadow in the mirrored water
          const srcCol =
            s < (k.cap ?? 0) + 0.5 ? P.moss[4]! :
            u < 0.28 ? P.karst[3]! :
            u > 0.74 ? P.karst[6]! :
            P.karst[5]!;
          const col = dn < 1.2 && hash(Math.floor(lx), row, seed + 37) > 0.45 ? P.karst[7]! : reflOf(srcCol, f, 0);
          b.set(x, y, col);
        }
      }
    }
    // a nearer block stands in front of a farther one: draw by base (far first); each casts its
    // shadow on the next one behind it
    const order = ks.map((_, i) => i).sort((i, j) => ks[i]!.water! - ks[j]!.water!);
    order.forEach((i, n) => {
      const nearer = order.slice(n + 1).map((j) => ks[j]!).filter((q) => q.water! - ks[i]!.water! < 30);
      lay(ks[i]!, nearer);
    });
    // reeds out of the joints and the gaps, a tangle near the west side
    for (let i = 0; i < 9; i++) {
      const k = ks[Math.floor(r() * 6)]!;
      const x = k.x0 + r() * (k.x1 - k.x0) * 0.5, n = 3 + Math.floor(r() * 6), tall = 8 + r() * 16;
      if (d < 0.3) continue;
      for (let j = 0; j < n; j++) grass(c, x + (r() - 0.5) * 7, k.water! - 0.5, tall * (0.4 + 0.6 * r()), (r() - 0.5) * 0.7, (r() - 0.45) * 1.2, r() * 0.8);
    }
    // (Round 71 W-HUNT-71-02 #3: removed thin driftwood stick across ks[2]..ks[3] that read as a stray 1px brown diagonal wire over East Cove rocks!)
  },
});

// ---------------------------------------------------------------------------
// Kagami's east end (play plane, behind the jetty's end): op.pool, the east lip where the lake
// runs out against the foot of Shiraito's wall (round 5, the critic, fourth round: "the teal
// triangle": the lake's end seen against the wall's foot as a flat polygon with a straight
// diagonal edge, and the blank lip face over it). The lip is a stack of chunks (Dex's sketch): a
// back row of tall blocks, recessed, cooler and darker, stepping into an irregular skyline; a front
// row of lower blocks standing forward, lit on the left, each with a cap of green on its top ledge
// only, casting its shadow on the one behind; Shiraito's first veil pours down a gully between two
// back blocks into the falls' pool at their feet, churned white water and spray between the front
// blocks. Nothing in it runs straight.

export interface PoolP {
  /** Width along the lip, px (anchor: its west end on the waterline). */
  w: number;
  /** The tallest block's top above the water, px. */
  h: number;
}

export const pool = definePainter<PoolP>("op.pool", {
  bounds(p) {
    return [-40, -p.h * 1.15 - 30, p.w + 40, 4];
  },
  paint(c, p) {
    const b = c.buf, d = c.d, seed = c.seed;
    const W = p.w, H = p.h;
    const r = rng(seed + 3);
    const C = P.cloud;
    // Sculpted weathered cool-slate boulders stepping down into the gorge pool (replaces pale square tombstones)
    // [from, to (shares of w), top (share of h), z, shade, tilt]: irregular overlapping mossy crags
    const plan: [number, number, number, number, number, number][] = [
      [-0.04, 0.28, 0.56, 0.44, 0.12, -0.22], [0.18, 0.47, 0.92, 0.50, 0.10, -0.16], [0.51, 0.80, 0.78, 0.42, 0.14, 0.20], [0.73, 1.08, 0.54, 0.48, 0.12, 0.24],
      [-0.08, 0.18, 0.28, 0.86, 0.06, -0.18], [0.11, 0.34, 0.44, 0.74, 0.08, -0.14], [0.28, 0.46, 0.32, 0.92, 0.06, 0.16], [0.55, 0.75, 0.48, 0.72, 0.08, 0.18], [0.68, 0.91, 0.30, 0.88, 0.06, 0.22], [0.85, 1.10, 0.38, 0.80, 0.08, 0.14],
    ];
    const ks: LimeChunk[] = plan.map(([a, q, t, z, sh, tl], i) => {
      const x0 = W * a + (r() - 0.5) * 6, x1 = W * q + (r() - 0.5) * 6;
      // Unified cool-slate boulder shading & generous draping moss matching rock-cove-east and rock-pine-ledge
      return { x0, x1, top: -H * t * (0.94 + 0.12 * r()), foot: 3, tilt: tl + (r() - 0.5) * 0.1, z, shade: sh + (i < 4 ? 0.12 : 0.08), cap: i < 4 ? 5 + 4 * r() : 3.5 + 3.5 * r(), water: 0, round: 0.78, haze: i < 4 ? 0.14 : 0.04, seed: seed + 100 + i * 17 };
    });
    const back = ks.slice(0, 4), front = ks.slice(4);
    // (round 6) each back block's shadow on the wall behind it, down and to the right (the sun is up
    // and left): a cool band along its right side, ragged, where nothing of the lip stands
    {
      const SH = [P.karst[6]!, P.karst[7]!];
      for (const k of back) {
        const ox = 6 + 4 * hash1(1, k.seed), oy = 4 + 3 * hash1(2, k.seed);
        const X0 = Math.max(b.ox, Math.floor(c.X(k.x0))), X1 = Math.min(b.x1, Math.ceil(c.X(k.x1 + ox + 2)));
        const Y0 = Math.max(b.oy, Math.floor(c.Y(k.top))), Y1 = Math.min(b.y1, Math.ceil(c.Y(-2)));
        for (let y = Y0; y < Y1; y++) {
          const ly = LY(c, y);
          for (let x = X0; x < X1; x++) {
            const lx = LX(c, x);
            if (ks.some((q) => inChunk(q, lx, ly))) continue;
            const j = (vnoise1(ly / 5, k.seed + 3) - 0.5) * 3;
            if (!inChunk(k, lx - ox - j, ly - oy)) continue;
            // (darker in its core, by its block)
            b.set(x, y, SH[inChunk(k, lx - 2.5, ly - 2) ? 1 : 0]!);
          }
        }
      }
    }
    // the gully between the crown and the block east of it, where the veil comes down
    const gx0 = Math.max(ks[1]!.x1 - 6, W * 0.47), gx1 = Math.min(ks[2]!.x0 + 6, W * 0.53);
    // the back row (the front row's shadows on it)
    back.forEach((k, i) => limeChunk(c, k, [...back.slice(i + 1), ...front]));
    // the falls' pool: soft low foaming mist veil & turquoise water boil tucked behind the front mossy boulders
    {
      const sx = (gx0 + gx1) / 2, sw = W * 0.34, sh = H * 0.24;
      const X0 = Math.max(b.ox, Math.floor(c.X(sx - sw * 1.25))), X1 = Math.min(b.x1, Math.ceil(c.X(sx + sw * 1.25)));
      for (let x = X0; x < X1; x++) {
        const lx = LX(c, x);
        const u = (lx - sx) / sw;
        const env = Math.pow(Math.max(0, 1 - u * u), 1.35);
        const T = sh * env * (0.76 + 0.30 * fbm(lx / 24, seed * 0.01, seed + 8, 2)) + 2.2 * (vnoise1(lx / 12, seed + 9) - 0.5);
        if (T < 1.5) continue;
        for (let y = Math.max(b.oy, Math.floor(c.Y(-T - 4))); y < Math.min(b.y1, Math.ceil(c.Y(0))); y++) {
          const a = -LY(c, y);
          // Soft rounded atmospheric mist contour tucked below the pine & fence (zero jagged chalk-white stalagmites!)
          const bn = fbm(lx / 16, a / 11, seed + 10, 2);
          const edge = T + (bn - 0.5) * 6.5 * Math.min(1, env + 0.2);
          if (a > edge) continue;
          const rel = a / Math.max(1, edge);
          if (rel > 0.72 && bn < 0.44 + (rel - 0.72) * 1.1) continue;
          const lit = (fbm((lx - 2.4) / 14, (a + 2.2) / 11, seed + 11, 2) - bn) * 2.2 + (0.45 - rel) * 0.35;
          let col: number;
          if (a < 6 + 3.5 * bn && lit < 0.12) col = a < 3 ? P.jade[2]! : P.jade[1]!;
          else if (rel > 0.68 || a > edge - 3.5) col = bn > 0.56 ? C[2]! : P.jade[1]!;
          else if (lit > 0.24 && a < sh * 0.48) col = C[0]!;
          else if (lit > 0.02) col = C[1]!;
          else if (lit > -0.18) col = P.jade[0]!;
          else col = C[2]!;
          b.set(x, y, col);
        }
      }
    }
    // the front row, back to front by how far forward it stands, each casting on the ones behind
    const fo = [...front].sort((q, w) => q.z - w.z);
    fo.forEach((k, i) => limeChunk(c, k, fo.slice(i + 1)));
    // foam lapping at the front blocks' feet, brightest by the pool
    for (const k of front) {
      for (let x = Math.max(b.ox, Math.floor(c.X(k.x0 - 3))); x < Math.min(b.x1, Math.ceil(c.X(k.x1 + 4))); x++) {
        const lx = LX(c, x);
        const near = Math.exp(-(((lx - (gx0 + gx1) / 2) / (W * 0.3)) ** 2));
        const fh = (1 + 3.4 * vnoise1(lx / 3.5, seed + 40)) * (0.4 + near);
        for (let y = Math.max(b.oy, Math.floor(c.Y(-fh))); y < Math.min(b.y1, Math.ceil(c.Y(0))); y++) {
          if (vnoise(lx / 2.4, LY(c, y) / 1.6, seed + 41) < 0.38) continue;
          b.set(x, y, vnoise1(lx / 6, seed + 42) > 0.5 ? C[0]! : C[1]!);
        }
      }
    }
    // shrubs, hanging vines, and grass draping over the terraced boulders
    if (d >= 0.3) for (const k of ks) {
      const rr = rng(k.seed + 5);
      const n = 3 + Math.floor(rr() * 5);
      for (let j = 0; j < n; j++) {
        const gx = k.x0 + (k.x1 - k.x0) * (0.08 + 0.84 * rr());
        grass(c, gx, chunkTop(k, gx) + 1.2, 4 + rr() * 11, (rr() - 0.5) * 0.9, (rr() - 0.4) * 1.2, rr());
      }
      if (rr() < 0.72) bush(c, k.x0 + (k.x1 - k.x0) * (0.18 + 0.64 * rr()), chunkTop(k, (k.x0 + k.x1) / 2) + 1, 5 + rr() * 6, k.seed + 9);
    }
  },
});

// ---------------------------------------------------------------------------
// (round 6, the critic's P3, catch's right edge, fourth round: "a column with a straight left edge, a
// ruled base at the water, the shallows ending in one smooth diagonal") op.heap: a stack of chunks
// standing in the lake (Dex's sketch): blocks of their own sizes and depths, the back row taller,
// set back in the haze, the front row lower, darker, each casting its shadow on the ones behind,
// green only on their top ledges, foam lapping at their feet, a stone or two out in the water.
// Laid by a plan, so one painter serves any foot of a wall or lip.

export interface HeapP {
  /** Width along the waterline, px (anchor: its west end on the waterline). */
  w: number;
  /** Its chunks: [from, to (shares of w), top (px above the water), z (0 back .. 1 forward)]. */
  plan: [number, number, number, number][];
  /** How far it stands back in its plane's haze, 0..1 (default 0.3; the front row less). */
  haze?: number;
  /** Spray rising off the water: [x (share of w), half width (px), height (px)]. */
  spray?: [number, number, number][];
}

export const heap = definePainter<HeapP>("op.heap", {
  bounds(p) {
    let x0 = 0, x1 = p.w, t = 10;
    for (const [a, q, top] of p.plan) { x0 = Math.min(x0, a * p.w); x1 = Math.max(x1, q * p.w); t = Math.max(t, top); }
    for (const [sx, hw, sh] of p.spray ?? []) { x0 = Math.min(x0, sx * p.w - hw * 1.4); x1 = Math.max(x1, sx * p.w + hw * 1.4); t = Math.max(t, sh); }
    return [x0 - 30, -t * 1.2 - 24, x1 + 30, 4];
  },
  paint(c, p) {
    const b = c.buf, d = c.d, seed = c.seed;
    const W = p.w, hz = p.haze ?? 0.3;
    const r = rng(seed + 3);
    const C = P.cloud;
    const ks: LimeChunk[] = p.plan.map(([a, q, t, z], i) => {
      const x0 = W * a + (r() - 0.5) * 4, x1 = W * q + (r() - 0.5) * 4;
      return { x0, x1, top: -t * (0.94 + 0.12 * r()), foot: 3, tilt: (r() - 0.5) * 0.22, z, shade: z < 0.6 ? 0.08 : 0.04, cap: z < 0.6 ? 4 + 3 * r() : 2.5 + 2.5 * r(), water: 0, round: 0.65, haze: clamp(hz * (1.2 - z * 0.8), 0, 0.45), seed: seed + 100 + i * 17 };
    });
    // back to front by how far forward each stands, each casting on the ones behind it
    const order = ks.map((_, i) => i).sort((i, j) => ks[i]!.z - ks[j]!.z);
    order.forEach((i, n) => limeChunk(c, ks[i]!, order.slice(n + 1).map((j) => ks[j]!)));
    // spray where water falls on them: organic billowing mist & turquoise splash boil
    for (const [su, hw, sh] of p.spray ?? []) {
      const sx = su * W;
      const X0 = Math.max(b.ox, Math.floor(c.X(sx - hw * 1.3))), X1 = Math.min(b.x1, Math.ceil(c.X(sx + hw * 1.3)));
      for (let x = X0; x < X1; x++) {
        const lx = LX(c, x);
        const u = (lx - sx) / hw;
        const env = Math.pow(Math.max(0, 1 - u * u), 0.9);
        const T = sh * env * (0.72 + 0.48 * fbm(lx / 11, seed * 0.01, seed + 8, 2)) + 4 * (vnoise1(lx / 4.5, seed + 9) - 0.5);
        if (T < 1.5) continue;
        for (let y = Math.max(b.oy, Math.floor(c.Y(-T - 3))); y < Math.min(b.y1, Math.ceil(c.Y(0))); y++) {
          const a = -LY(c, y);
          const bn = fbm(lx / 8, a / 7.5, seed + 10, 2);
          const edge = T + (bn - 0.48) * 9 * Math.min(1, env + 0.25);
          if (a > edge) continue;
          const lit = (fbm((lx - 2) / 8.5, (a + 2) / 7.5, seed + 11, 2) - bn) * 2.5;
          b.set(x, y, a < 4.5 && lit < 0.05 ? P.jade[1]! : a > edge - 2.6 ? C[2]! : lit > 0.14 ? C[0]! : lit > -0.1 ? C[1]! : C[2]!);
        }
      }
    }
    // (no foam along their feet: a row of white dashes at one waterline read as a ruled dotted line;
    // their wet bands meet the water)
    // grass and a shrub on the ledges
    if (d >= 0.3) for (const k of ks) {
      const rr = rng(k.seed + 5);
      // (tufts of short blades fanning out of the moss, never lone tall stalks)
      const n = 1 + Math.floor(rr() * 3);
      for (let j = 0; j < n; j++) {
        const gx = k.x0 + (k.x1 - k.x0) * (0.1 + 0.8 * rr());
        for (let q = 0, nq = 3 + Math.floor(rr() * 4); q < nq; q++) grass(c, gx + (rr() - 0.5) * 4, chunkTop(k, gx) + 1.2, 2 + rr() * 4, (rr() - 0.5) * 1.3, (rr() - 0.4) * 1.2, rr());
      }
      // (Round 74 W-HUNT-74-05 #3) Replace tiny lollipop bush stamp with seam-hugging alpine grass tufts
      if (rr() < 0.35 && k.x1 - k.x0 > 14) {
        const bx = k.x0 + (k.x1 - k.x0) * (0.2 + 0.6 * rr()), by = chunkTop(k, (k.x0 + k.x1) / 2) + 1;
        for (let b2 = 0; b2 < 4; b2++) grass(c, bx + (b2 - 1.5) * 1.6, by, 2.5 + rr() * 4.5, (b2 - 1.5) * 0.28, (rr() - 0.45) * 0.9, rr());
      }
    }
  },
});
