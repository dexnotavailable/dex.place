// The opening's furniture and props, side-on, in the jetty's weathered timber and the road's
// stone: the road's balustrade (stone rails on posts with vermilion caps, following the ground,
// posts sunk into it), the terrace's stone bench, water barrels, a crate, a jar, the jetty's
// bucket, coil of rope and moored sampan. Each sits in its world: a contact shadow under it, the
// odd tuft or puddle at its foot. Props that break follow the builder's contract (anchor at the
// feet; the builder cuts the pieces from these pixels).

import { definePainter, type PaintCtx } from "../../painter.ts";
import { P } from "../../palette.ts";
import { bayer4, clamp, hash, hash1, tone, vnoise, vnoise1 } from "../../raster.ts";
import { wood } from "./jetty.ts";
import { PINE_GAP, ROAD_PINES, kerbAt, kerbPx, kerbRocks, kerbTop } from "./kerb.ts";
import { clump } from "./kit.ts";
import { grass } from "./bank.ts";

function fill(c: PaintCtx, x0: number, y0: number, x1: number, y1: number, col: (x: number, y: number, u: number, v: number) => number): void {
  const X0 = Math.round(c.X(x0)), X1 = Math.max(Math.round(c.X(x0)) + 1, Math.round(c.X(x1)));
  const Y0 = Math.round(c.Y(y0)), Y1 = Math.max(Math.round(c.Y(y0)) + 1, Math.round(c.Y(y1)));
  if (!c.buf.touches(X0, Y0, X1, Y1)) return;
  for (let y = Math.max(Y0, c.buf.oy); y < Math.min(Y1, c.buf.y1); y++) {
    for (let x = Math.max(X0, c.buf.ox); x < Math.min(X1, c.buf.x1); x++) {
      const v = col(x, y, (x - X0 + 0.5) / (X1 - X0), (y - Y0 + 0.5) / (Y1 - Y0));
      if (v) c.buf.set(x, y, v);
    }
  }
}

/**
 * A contact shadow on stone ground under a prop from x0 to x1 (round 3): darkest right at the
 * contact, cast down and to the right (the sun is up and to the left), a step lighter as it
 * reaches out past the prop's right side; hard steps, no dither field.
 */
export function contact(c: PaintCtx, x0: number, x1: number, y = 0): void {
  const w = x1 - x0, reach = Math.min(10, w * 0.25 + 2);
  fill(c, x0 + 1, y - 1, x1 + reach, y + 2, (x, _yy, _u, v) => {
    const lx = c.lx(x + 0.5);
    const out = (lx - x1) / reach;
    if (lx < x0 + 1 + v * 3 || out > 1 - v * 0.6) return 0;
    return v < 0.34 && out < 0 ? P.karst[8]! : out < 0.45 ? P.karst[7]! : P.karst[6]!;
  });
}

// --- the road's fence ------------------------------------------------------------------------

export interface RailP {
  /** Run of the fence, following the ground: [x, y, ...] relative to the anchor, x increasing. */
  pts: number[];
  /** Height of a full post above the ground, px (default 46). */
  h?: number;
  /** Mean post spacing, px (default 62). */
  every?: number;
  /** Where the gates' near pillars stand: [x, half width]. No post there; the pillar takes the rope. */
  breaks?: [number, number][];
}

function railY(pts: number[], lx: number): number {
  if (lx <= pts[0]!) return pts[1]!;
  for (let i = 2; i < pts.length; i += 2) if (pts[i]! >= lx) return pts[i - 1]! + ((lx - pts[i - 2]!) / (pts[i]! - pts[i - 2]!)) * (pts[i + 1]! - pts[i - 1]!);
  return pts[pts.length - 1]!;
}

interface FencePost {
  x: number;
  /** Width at the foot, height, lean (px across per px up). */
  w: number;
  ht: number;
  lean: number;
  kind: "post" | "low" | "stump";
  seed: number;
  /** Where the rope is tied, px above the ground. */
  tie: number;
}

/**
 * The fence's posts (round 7, Dex: "too uniform; make them look more either stone or something,
 * more irregular"): rough limestone posts of the road's own rock, each its own width and height,
 * leaning a little or a lot, the odd squat block and the odd broken stump, spaced unevenly; posts
 * flank the pines' trunks, and none stands where a gate's near pillar does.
 */
function fencePosts(p: RailP): FencePost[] {
  const hgt = p.h ?? 46, every = p.every ?? 62;
  const pts = p.pts;
  const x0 = pts[0]!, x1 = pts[pts.length - 2]!;
  const pines = ROAD_PINES.filter((px) => px > x0 + 20 && px < x1 - 20).map((px) => [px - PINE_GAP, px + PINE_GAP] as const);
  const gates = (p.breaks ?? []).map(([gx, hw]) => [gx - hw, gx + hw] as const);
  const blocked = (x: number, pad: number): boolean => pines.some(([a, b]) => x > a - pad && x < b + pad) || gates.some(([a, b]) => x > a - pad && x < b + pad);
  const make = (x: number): FencePost => {
    const k = Math.round(x);
    const r = (i: number): number => hash1(k * 7 + i, 9137);
    const roll = r(1);
    const kind: FencePost["kind"] = roll < 0.13 ? "stump" : roll < 0.3 ? "low" : "post";
    const ht = kind === "stump" ? hgt * (0.36 + 0.22 * r(2)) : kind === "low" ? hgt * (0.56 + 0.16 * r(2)) : hgt * (0.8 + 0.42 * r(2));
    const w = kind === "low" ? 15 + 6 * r(3) : 10 + 8 * r(3);
    const lean = (r(4) - 0.5) * (r(5) < 0.22 ? 0.36 : 0.12);
    return { x, w, ht, lean, kind, seed: k * 31 + 7, tie: clamp(ht * (0.74 + 0.1 * r(6)), 16, hgt * 0.84) };
  };
  const out: FencePost[] = [];
  for (let x = x0 + 6 + 20 * hash1(Math.round(x0), 9138); x <= x1 - 4;) {
    if (!blocked(x, 12)) out.push(make(x));
    x += every * (0.62 + 0.8 * hash1(Math.round(x), 9139));
  }
  for (const [a, b] of pines) out.push({ ...make(a - 4), lean: 0.02 }, { ...make(b + 4), lean: -0.02 });
  return out.filter((q) => q.x >= x0 - 2 && q.x <= x1 + 2).sort((q, u) => q.x - u.x);
}

/** A rough limestone post's pixel, or 0 outside it: lit west face, shaded east, a mossy top ledge, bedding and cracks. */
function postPx(c: PaintCtx, q: FencePost, g: number, lx: number, ly: number, X: number, Y: number): number {
  const a = g - ly;
  if (a < -2 || a > q.ht + 4) return 0;
  const k = clamp(a / q.ht, 0, 1);
  const w = q.w * (1 - 0.14 * k) * (1 + 0.06 * (vnoise1(a / 6, q.seed) - 0.5));
  const cx = q.x + q.lean * a;
  const u = (lx - cx + w / 2) / w;
  if (u < 0 || u > 1) return 0;
  // the top: a slanted, chipped cap on a post; a jagged break on a stump
  const slope = (hash1(q.seed, 3) - 0.5) * 0.4 * q.w;
  let top = q.ht + slope * (u - 0.5) - (Math.min(u, 1 - u) < 0.14 ? (0.14 - Math.min(u, 1 - u)) * 10 : 0);
  if (q.kind === "stump") top -= 5 * Math.abs(vnoise1(u * 3.2, q.seed + 1) - 0.4) + 3 * (hash1(Math.floor(u * 5), q.seed + 2) - 0.5);
  if (a > top) return 0;
  const d = c.d;
  const fromTop = top - a;
  // moss on the top ledge only (the terrain's chunks carry theirs the same way), hanging a little
  const mossDrop = (q.kind === "stump" ? 1.5 : 2.2) + 3 * vnoise1(u * 4 + 2, q.seed + 3);
  if (fromTop < mossDrop && vnoise1(u * 5, q.seed + 4) > 0.28) {
    return tone(P.moss, clamp(0.2 + (fromTop < 1.2 / d ? 0 : 0.25) + u * 0.35 + (fromTop > mossDrop - 1.2 ? 0.2 : 0), 0, 1), X, Y, 0.35);
  }
  // the faces: the lit west face, the front, the east in shade, a dark edge on the east
  // (the near plane: darker than the cliff behind it, its lit rim and top edge crisp)
  let t = u < 0.1 ? 0.12 : u < 0.34 ? 0.36 : u < 0.68 ? 0.5 : u < 0.9 ? 0.64 : 0.8;
  if (fromTop < 1.4 / d) t = 0.06;
  // bedding: the limestone's layers, faint, dying out across the post
  const bed = (a + 5 * vnoise1(u * 2, q.seed + 5)) / 9;
  if (d >= 0.5 && bed - Math.floor(bed) < 0.12 && vnoise1(u * 3 + bed, q.seed + 6) > 0.45) t += 0.12;
  // a crack down the post, wandering
  const cu = 0.3 + 0.4 * hash1(q.seed, 7) + 0.06 * Math.sin(a / 5 + q.seed);
  if (d >= 0.5 && Math.abs(u - cu) * w < 0.6 && a > q.ht * 0.25 && a < q.ht * 0.85 && hash1(q.seed, 8) < 0.6) t = 0.78;
  // lichen, and the damp at the foot
  if (d >= 0.5 && vnoise(lx / 2.2, ly / 2.2, q.seed + 9) > 0.76) return tone(P.moss, 0.35 + u * 0.3, X, Y, 0.35);
  if (a < 6 * vnoise1(u * 4, q.seed + 10)) t += 0.14;
  return tone(P.karst, clamp(0.1 + t * 0.9, 0, 1), X, Y, 0.3);
}

/** A thick straw rope from (ax, ay) to (bx, by) sagging `sag` px: twisted strands, lit along its top. */
function rope(c: PaintCtx, ax: number, ay: number, bx: number, by: number, sag: number, th: number): void {
  const d = c.d;
  const len = Math.hypot(bx - ax, by - ay) + sag;
  const n = Math.max(2, Math.ceil(len * d * 1.6));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = ax + (bx - ax) * t, y = ay + (by - ay) * t + sag * 4 * t * (1 - t);
    const X = Math.round(c.X(x));
    if (X < c.buf.ox || X >= c.buf.x1) continue;
    for (let o = 0; o < th; o += 0.5 / d) {
      const Y = Math.round(c.Y(y + o - th / 2));
      const tw = (((X + Y) % 4) + 4) % 4;
      const v = o / th;
      c.buf.set(X, Y, v < 0.3 ? P.earth[tw < 2 ? 0 : 1]! : v < 0.7 ? P.earth[tw < 2 ? 1 : 2]! : P.earth[tw < 2 ? 3 : 4]!);
    }
  }
}

/** A paper streamer (shide) hanging from the rope: white zigzag folds, the shaded side of each fold greyer. */
function shide(c: PaintCtx, x: number, y: number, len: number, seed: number): void {
  const w = 3.2, steps = 4;
  const sw = (hash1(seed, 1) - 0.5) * 1.6;
  fill(c, x - w - 2, y, x + w + 2, y + len, (X, Y) => {
    const lx = c.lx(X + 0.5) - x, ly = c.ly(Y + 0.5) - y;
    const v = ly / len;
    const i = Math.floor(v * steps);
    const off = (i % 2 ? 1 : -1) * w * 0.35 + sw * v;
    if (Math.abs(lx - off) > w / 2) return 0;
    return i % 2 ? P.paper[2]! : lx - off < 0 ? P.paper[0]! : P.paper[1]!;
  });
}

/**
 * The road's fence (round 7): rough limestone posts of every height, leaning, the odd stump,
 * joined by a sagging straw rope tied round each post; a span broken here and there (the rope's
 * end hanging), paper streamers on the rope by the gates; grass and moss at the feet.
 */
export const rail = definePainter<RailP>("op.rail", {
  bounds(p) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < p.pts.length; i += 2) {
      x0 = Math.min(x0, p.pts[i]!); x1 = Math.max(x1, p.pts[i]!);
      y0 = Math.min(y0, p.pts[i + 1]!); y1 = Math.max(y1, p.pts[i + 1]!);
    }
    return [x0 - 22, y0 - (p.h ?? 46) * 1.2 - 14, x1 + 22, y1 + 12];
  },
  paint(c, p) {
    const d = c.d;
    const pts = p.pts;
    const x0 = pts[0]!, x1 = pts[pts.length - 2]!;
    const posts = fencePosts(p);
    const gaps = ROAD_PINES.filter((px) => px > x0 + 20 && px < x1 - 20).map((px) => [px - PINE_GAP, px + PINE_GAP] as const);
    const nearGate = (x: number): boolean => (p.breaks ?? []).some(([gx]) => Math.abs(x - gx) < 150);
    // the rope, post to post (none across a pine's gap), behind the posts it is tied to
    for (let i = 0; i + 1 < posts.length; i++) {
      const A = posts[i]!, B = posts[i + 1]!;
      if (gaps.some(([a, b]) => A.x < b && B.x > a)) continue;
      const ga = railY(pts, A.x), gb = railY(pts, B.x);
      const ax = A.x + A.lean * A.tie, ay = ga - A.tie, bx = B.x + B.lean * B.tie, by = gb - B.tie;
      const span = bx - ax;
      const sag = span * (0.07 + 0.07 * hash1(Math.round(A.x), 9140));
      const th = 2.6;
      if (hash1(Math.round(A.x), 9141) < 0.1 && span > 40) {
        // broken: the rope's end hangs from the west post, a frayed stub on the east one
        const len = Math.min(30, span * (0.32 + 0.2 * hash1(Math.round(A.x), 9142)));
        const n = Math.ceil(len * d * 1.5) + 2;
        for (let j = 0; j <= n; j++) {
          const t = j / n;
          const x = ax + len * 0.55 * t * (1 - 0.6 * t), y = ay + len * (0.25 * t + 0.6 * t * t);
          for (let o = 0; o < th * (1 - 0.4 * t); o += 0.5 / d) {
            const X = Math.round(c.X(x + o * 0.3)), Y = Math.round(c.Y(y + o - th / 2));
            c.buf.set(X, Y, o < th * 0.35 ? P.earth[1]! : P.earth[(X + Y) % 2 ? 2 : 3]!);
          }
        }
        rope(c, bx - 7, by + 2.5, bx, by, 0.5, th);
        continue;
      }
      rope(c, ax, ay, bx, by, sag, th);
      if (d >= 0.5 && nearGate((ax + bx) / 2)) {
        const n = 1 + (hash1(Math.round(A.x), 9143) < 0.5 ? 1 : 0);
        for (let j = 0; j < n; j++) {
          const t = n === 1 ? 0.5 : 0.32 + 0.36 * j;
          shide(c, ax + span * t, ay + (by - ay) * t + sag * 4 * t * (1 - t) + 1, 10 + 4 * hash1(j, Math.round(A.x)), Math.round(A.x) + j);
        }
      }
    }
    // the posts, each with the rope's turns round it where it is tied, a contact shadow at its foot
    for (const q of posts) {
      const g = railY(pts, q.x);
      const top = g - q.ht - 6, reach = q.w / 2 + Math.abs(q.lean) * q.ht + 2;
      contact(c, q.x - q.w / 2 - 2.5, q.x + q.w / 2 + 4.0, g + 1);
      const X0 = Math.max(c.buf.ox, Math.floor(c.X(q.x - reach))), X1 = Math.min(c.buf.x1, Math.ceil(c.X(q.x + reach)));
      const Y0 = Math.max(c.buf.oy, Math.floor(c.Y(top))), Y1 = Math.min(c.buf.y1, Math.ceil(c.Y(g + 3)));
      for (let Y = Y0; Y < Y1; Y++) {
        for (let X = X0; X < X1; X++) {
          const col = postPx(c, q, g + 2, c.lx(X + 0.5), c.ly(Y + 0.5), X, Y);
          if (col) c.buf.set(X, Y, col);
        }
      }
      // the turns of rope round the post where it is tied
      {
        const cx = q.x + q.lean * q.tie, w = q.w * (1 - 0.14 * (q.tie / q.ht));
        rope(c, cx - w / 2 - 0.5, g - q.tie - 1, cx + w / 2 + 0.5, g - q.tie - 1, 0, 2.2);
        rope(c, cx - w / 2 - 0.5, g - q.tie + 1.4, cx + w / 2 + 0.5, g - q.tie + 1.4, 0, 2.2);
      }
      // grass at the foot, a fallen chip by a stump
      if (d >= 0.5) {
        const n = 2 + Math.floor(hash1(q.seed, 11) * 4);
        for (let i = 0; i < n; i++) {
          const gx = q.x + (hash1(i, q.seed + 12) - 0.5) * (q.w + 8);
          grass(c, gx, railY(pts, gx) + 2.5, 3 + 6 * hash1(i, q.seed + 13), (hash1(i, q.seed + 14) - 0.5) * 0.9, (hash1(i, q.seed + 15) - 0.4) * 1.2, hash1(i, q.seed + 16));
        }
        if (q.kind === "stump") {
          const fx = q.x + q.w * 0.9 + 3, fw = q.w * 0.8, fg = railY(pts, fx) + 2;
          fill(c, fx - fw / 2, fg - 4.5, fx + fw / 2, fg + 1, (X, Y, u, v) => {
            if (v < 0.35 && Math.min(u, 1 - u) < 0.2 - v * 0.4) return 0;
            return v < 0.25 ? tone(P.moss, 0.4 + u * 0.3, X, Y, 0.35) : tone(P.karst, u < 0.3 ? 0.35 : u < 0.75 ? 0.5 : 0.65, X, Y, 0.3);
          });
        }
      }
    }
    // (round 5 -> Round 1 kerb polish) only chunks that actually rise above the road's walk line
    // (q.top < 1) paint on the front plane in front of the post feet; low embedded cliff stones
    // below foot level stay cleanly on the play plane so Zhusha's boots & ankles are never occluded.
    const R = kerbRocks(x0, x1).filter((q) => q.top < 1 && q.kind !== "pebble" && q.x0 > x0 - 6 && q.x1 < x1 + 6);
    // (round 7: blocks of the face, big ones up to 45 px over the road; margins for their wandering
    // sides and stepped tops)
    for (const q of R) {
      const X0 = Math.max(c.buf.ox, Math.floor(c.X(q.x0 - 9))), X1 = Math.min(c.buf.x1, Math.ceil(c.X(q.x1 + 9)));
      if (X0 >= X1) continue;
      // (the road climbs across a wide block: its top from the higher end, its bottom from the lower)
      const wy = Math.min(railY(pts, q.x0 - 9), railY(pts, q.x1 + 9)) - 3, wy1 = Math.max(railY(pts, q.x0 - 9), railY(pts, q.x1 + 9)) - 3;
      const Y0 = Math.max(c.buf.oy, Math.floor(c.Y(wy + q.top - 8))), Y1 = Math.min(c.buf.y1, Math.ceil(c.Y(wy1 + 14)));
      for (let y = Y0; y < Y1; y++) {
        for (let x = X0; x < X1; x++) {
          const lx = c.lx(x + 0.5), depth = c.ly(y + 0.5) - (railY(pts, lx) - 3);
          if (depth > 10) continue;
          if (kerbAt([q], lx, depth) && kerbAt(R, lx, depth) === q) c.buf.set(x, y, kerbPx(q, lx, depth, d, x, y));
        }
      }
    }
    // (round 6) grass on the crags' tops in front of the rail, and a shrub rooted on the odd one
    // hanging over the posts' feet (ref 01: stone and foliage break in front of the walkway)
    if (d >= 0.3) for (const q of R) {
      if (q.kind !== "crag") continue;
      const w = q.x1 - q.x0;
      const wyAt = (lx: number): number => railY(pts, lx) - 3 + kerbTop(q, lx);
      const n = 4 + Math.floor(hash1(1, q.seed + 61) * 6);
      for (let i = 0; i < n; i++) {
        const gx = q.x0 + w * (0.12 + 0.76 * hash1(i + 2, q.seed + 62));
        grass(c, gx, wyAt(gx) + 1.2, 3 + 7 * hash1(i + 3, q.seed + 63), (hash1(i + 4, q.seed + 64) - 0.5) * 0.9, (hash1(i + 5, q.seed + 65) - 0.4) * 1.3, hash1(i + 6, q.seed + 66));
      }
      if (hash1(7, q.seed + 67) < 0.5) {
        const left = hash1(8, q.seed + 67) < 0.5;
        const bx = left ? q.x0 + w * 0.18 : q.x1 - w * 0.2, by = wyAt(bx) + 1;
        const rr = 3.5 + 2.5 * hash1(9, q.seed + 67);
        clump(c, bx + (left ? -rr * 0.6 : rr * 0.6), by - rr * 0.3, rr * 0.8, P.moss.slice(1, 6), P.pine.slice(2), 0.42, q.seed + 70, 0.78);
        clump(c, bx, by - rr * 0.75, rr, P.moss.slice(1, 6), P.pine.slice(2), 0.34, q.seed + 71, 0.78);
        clump(c, bx + (left ? rr * 0.8 : -rr * 0.8), by - rr * 0.35, rr * 0.7, P.moss.slice(1, 6), P.pine.slice(2), 0.4, q.seed + 72, 0.78);
      }
    }
  },
});

// --- the terrace bench ------------------------------------------------------------------------

export interface BenchP {
  w: number;
}

/** A stone bench: a thick slab on two carved legs, worn smooth on top, lichen on the legs. */
export const bench = definePainter<BenchP>("op.bench", {
  bounds(p) {
    return [-8, -38, p.w + 18, 4];
  },
  paint(c, p) {
    const w = p.w, seed = c.seed;
    contact(c, -6, w + 6, 1);
    for (const lx of [10, w - 26]) {
      fill(c, lx, -24, lx + 16, 0, (x, y, u, v) => {
        // a waisted leg: narrower in the middle
        const waist = 0.18 * Math.sin(v * Math.PI);
        if (u < waist || u > 1 - waist) return 0;
        let t = u < 0.3 ? 0.18 : u < 0.72 ? 0.4 : 0.66;
        if (vnoise(c.lx(x) / 3, c.ly(y) / 3, seed) > 0.68) return tone(P.moss, 0.5 + v * 0.3, x, y, 0.3);
        if (v > 0.9) t += 0.2;
        return tone(P.stone, clamp(t, 0, 1), x, y, 0.3);
      });
    }
    fill(c, -2, -34, w + 2, -23, (x, y, u, v) => {
      const end = Math.min(u, 1 - u) * (w + 4);
      if (end < 2 && v < 0.3) return 0;
      let t = v < 0.18 ? 0.05 : v < 0.65 ? 0.3 : 0.6;
      if (u > 0.97) t += 0.25;
      if (c.d >= 0.5 && hash(Math.floor(c.lx(x) / 3), Math.floor(c.ly(y)), seed + 2) < 0.06) t += 0.15;
      return tone(P.stone, clamp(t, 0, 1), x, y, 0.3);
    });
  },
});

// --- barrels, crates, jars, a bucket --------------------------------------------------------

export interface BarrelP {
  h?: number;
  /** A ladle resting on the lid. */
  ladle?: boolean;
}

/** A water barrel: bulging staves of weathered timber, two iron hoops, a lid, a wet ring at its foot. */
export const barrel = definePainter<BarrelP>("op.barrel", {
  bounds(p) {
    const hh = p.h ?? 40;
    return [-hh * 0.5, -hh * 1.3 - 6, hh * 0.36 + 16, 4];
  },
  paint(c, p) {
    const hh = p.h ?? 40, seed = c.seed, d = c.d;
    const rw = hh * 0.36;
    contact(c, -rw - 4, rw + 4, 1);
    fill(c, -rw - 3, -hh, rw + 3, 0, (x, y, _u, v) => {
      const bulge = rw + 3 * Math.sin(v * Math.PI);
      const lx = c.lx(x + 0.5);
      if (Math.abs(lx) > bulge) return 0;
      const u = (lx + bulge) / (2 * bulge);
      const hoop = Math.abs(v - 0.22) < 0.055 || Math.abs(v - 0.78) < 0.055;
      if (hoop) return u < 0.28 ? P.karst[6]! : u < 0.75 ? P.lacquer[4]! : P.umber[5]!;
      // staves: vertical seams, each its own tone
      const stave = Math.floor(u * 7);
      let t = (u < 0.18 ? 0.14 : u < 0.6 ? 0.34 : u < 0.85 ? 0.54 : 0.76) + (hash1(stave, seed) - 0.5) * 0.1;
      if (d >= 0.5 && Math.abs(u * 7 - Math.round(u * 7)) < 0.06 * (2 / Math.max(1, d))) t += 0.2;
      if (v > 0.9 || v < 0.06) t += 0.16;
      return wood(x, y, clamp(t, 0, 1));
    });
    // Strict 0-deg flat horizontal wooden rim lip (zero 3/4 tilted top-down elliptical lid!)
    fill(c, -rw - 1, -hh - 2, rw + 1, -hh, (x, y, u, v) => (v < 0.5 ? wood(x, y, u < 0.45 ? 0.12 : 0.42) : P.umber[5]!));
    if (p.ladle) {
      for (let s = 0; s < hh * 0.44; s += 0.5 / d) c.buf.set(Math.round(c.X(rw * 0.18 + s * 0.6)), Math.round(c.Y(-hh - 2 - s * 0.42)), P.timber[3]!);
      fill(c, -rw * 0.36, -hh - 6, rw * 0.14, -hh - 2, (x, y, u) => wood(x, y, u < 0.4 ? 0.14 : 0.48));
    }
  },
});


/** How far a prop's cast shadow reaches past its right side, px (for its width). */
function shadowReach(w: number): number {
  // (round 5, the critic: "1 px lines straight down") a longer wedge, so the cast reads at play zoom
  return Math.min(22, w * 0.7 + 4);
}

/**
 * Contact on the deck under a prop: its shadow falling down and to the right over the deck's edge,
 * darkest at the foot (1 to 3 px); with damp, a wet ring darkening the boards round its foot.
 */
function footShadow(c: PaintCtx, x0: number, x1: number, damp = false): void {
  const b = c.buf;
  if (damp) {
    for (let y = Math.round(c.Y(0)); y < Math.round(c.Y(2.2)); y++) {
      for (let x = Math.round(c.X(x0 - 3)); x < Math.round(c.X(x1 + 4)); x++) {
        const u = (c.lx(x + 0.5) - x0 + 3) / (x1 - x0 + 7);
        if (bayer4(x, y) > (1 - Math.pow(Math.abs(u - 0.5) * 2, 2)) * 0.55) continue;
        b.set(x, y, P.timber[4]!);
      }
    }
  }
  // (round 3) the shadow it casts: the sun stands up and to the left beyond the lake, so it falls
  // toward us and to the right over the deck's lit edge: darkest right under its foot, a wedge
  // reaching out past its right side, thinning as it goes (hard steps, no dither field)
  const reach = shadowReach(x1 - x0);
  // (round 6, the critic's P7: "still invisible at 1:1": it lay only on the deck's edge-on top, a
  // dark band the same as the deck's own top line) it falls on down over the plank ends' lit face
  // below the top: a wedge from the foot, shortening out to the right, so each thing's shadow has
  // a shape of its own on the boards
  const DOWN = 8;
  for (let y = Math.round(c.Y(0)); y < Math.round(c.Y(DOWN)); y++) {
    const ly = c.ly(y + 0.5);
    const a = x0 + 0.4 + ly * 1.4, z = x1 + reach * (1 - ly / (DOWN + 0.6)) - ly * 0.6;
    for (let x = Math.round(c.X(a)); x < Math.round(c.X(z)); x++) {
      const lx = c.lx(x + 0.5);
      const out = (lx - x1) / Math.max(1, reach);
      // under the foot: the contact, darkest; out past it the cast shadow, a step lighter, its
      // far edge one step lighter again
      const edge = z - lx < 1.5;
      const col = out < 0 ? (ly < 1.2 ? P.timber[6]! : ly < 3 ? P.timber[5]! : P.umber[1]!) : edge ? P.umber[0]! : out < 0.55 - ly * 0.05 ? P.timber[5]! : P.umber[1]!;
      b.set(x, y, col);
    }
  }
}

/** A cord or rope band across a shape: twisted strands, lit on top. */
function cord(c: PaintCtx, ax: number, ay: number, bx: number, by: number, th: number): void {
  const d = c.d;
  const len = Math.hypot(bx - ax, by - ay);
  const n = Math.max(2, Math.ceil(len * d * 1.5));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
    for (let o = 0; o < th; o += 0.5 / d) {
      const X = Math.round(c.X(x)), Y = Math.round(c.Y(y + o));
      const tw = ((X + Y * 2) % 3 + 3) % 3;
      c.buf.set(X, Y, o < th * 0.4 ? P.earth[tw === 0 ? 0 : 1]! : P.earth[tw === 0 ? 2 : 3]!);
    }
  }
}

export interface CrateP {
  /** Width and height, px; anchor at the bottom centre. */
  w?: number;
  h?: number;
  /** Seated on stone/terrace instead of a wooden jetty deck: crisp cool-stone contact shadow instead of brown plank shadow. */
  stone?: boolean;
}

/**
 * A fisher's crate: rough boards of different widths nailed to corner battens, one board split
 * and chipped, the top edge worn, a rope lashed round it twice with a knot on top, a shadow at
 * its foot. Cosmetic breakable: anchor at the feet.
 */
export const crateOp = definePainter<CrateP>("op.crate", {
  bounds(p) {
    const w = p.w ?? 40, h = p.h ?? 36;
    return [-w / 2 - 2, -h - 4, w / 2 + shadowReach(w) + 2, 9];
  },
  paint(c, p) {
    const w = p.w ?? 40, h = p.h ?? 36, seed = c.seed, d = c.d;
    if (p.stone) contact(c, -w / 2 - 1, w / 2 + 2, 0.5);
    else footShadow(c, -w / 2, w / 2);
    // the boards: their own heights and tones
    const boards: [number, number, number][] = [];
    let y = 0;
    let i = 0;
    while (y < h) {
      const bh = Math.min(h - y, 5 + hash1(i, seed) * 5);
      boards.push([y, bh, hash1(i, seed + 1)]);
      y += bh;
      i++;
    }
    const split = Math.floor(hash1(9, seed) * boards.length);
    boards.forEach(([by, bh, k], bi) => {
      fill(c, -w / 2, -by - bh, w / 2, -by, (x, yy, u, v) => {
        const lx = c.lx(x + 0.5);
        // a chipped corner on the split board
        if (bi === split && u > 0.86 && v < 0.5) return 0;
        let t = 0.3 + k * 0.25 + v * 0.15;
        if (v < 0.18) t -= 0.15;
        if (v > 0.82) t = 0.85;
        if (bi === split && Math.abs(v - 0.45 - (u - 0.5) * 0.15) < 0.12 && u > 0.2) t = 0.95;
        if (d >= 0.5 && vnoise(lx / 9, c.ly(yy) / 1.2, seed + bi) > 0.7) t += 0.1;
        if (u > 0.92) t += 0.2;
        return wood(x, yy, clamp(t, 0, 1), true);
      });
    });
    // corner battens, nailed
    for (const [bx, sh] of [[-w / 2, 0], [w / 2 - 4, 0.25]] as const) {
      fill(c, bx, -h, bx + 4, 0, (x, yy, u, v) => {
        if (v < 0.04 && u > 0.5) return 0;
        const t = (u < 0.3 ? 0.18 : u > 0.75 ? 0.8 : 0.5) + sh;
        if (d >= 1 && Math.abs(u - 0.5) < 0.2 && (Math.round(c.ly(yy) + h) % 7) === 3) return P.ink[1]!;
        return wood(x, yy, clamp(t, 0, 1), false);
      });
    }
    // the rope: twice round, a knot on the top
    for (const fx of [-0.18, 0.24]) {
      const x = w * fx;
      cord(c, x, -h - 1, x + 1, 0.2, 2);
      for (let yy = Math.round(c.Y(-h - 1)); yy < Math.round(c.Y(0)); yy++) {
        c.buf.set(Math.round(c.X(x + 1.5)), yy, ((yy & 1) ? P.earth[1] : P.earth[2])!);
        c.buf.set(Math.round(c.X(x - 0.5)), yy, P.earth[3]!);
      }
    }
    cord(c, -w * 0.18, -h - 1.5, w * 0.24, -h - 1.5, 1.6);
    const kx = w * 0.04;
    fill(c, kx - 2.5, -h - 4, kx + 2.5, -h, (_x, _y, u, v) => ((u - 0.5) * (u - 0.5) + (v - 0.6) * (v - 0.6) < 0.2 ? (u < 0.5 ? P.earth[0]! : P.earth[2]!) : 0));
    for (let s = 0; s < 6; s += 0.5 / d) c.buf.set(Math.round(c.X(kx + 2 + s * 0.4)), Math.round(c.Y(-h + s * 0.9)), P.earth[2]!);
  },
});

export interface JarP {
  h?: number;
  /** "clay" (terracotta, the default), "celadon" or "ink". */
  glaze?: string;
}

/**
 * A storage jar with a narrow neck, a cloth tied over its mouth, a cord net round its belly for
 * carrying, worn and dusty at its foot. Cosmetic breakable: anchor at the feet.
 */
export const jarOp = definePainter<JarP>("op.jar", {
  bounds(p) {
    const h = p.h ?? 34;
    const r = h * 0.42;
    return [-h * 0.45 - 2, -h - 5, Math.max(h * 0.45 + 3, r * 0.65 + 12), 4];
  },
  paint(c, p) {
    const h = p.h ?? 34, d = c.d;
    const ramp = p.glaze === "ink" ? P.lacquer : p.glaze === "celadon" ? P.jade : P.earth;
    const r = h * 0.42;
    // Round 75 (W-HUNT-75-04 #3): Subtle horizontal cool-stone contact shadow (ry <= 2px at y = 0)
    // instead of 8px warm brown `footShadow` dirt-diamond polygons bleeding over Prize Court & Shiraito stone!
    contact(c, -r * 0.65, r * 0.65, 0);
    // Round 71 (W-HUNT-71-09): Keep shoulder wide into neck (`(t + 0.1) / 1.04`) so cloth cap never floats detached at t=0.74!
    const half = (t: number): number => (t > 0.84 ? r * 0.42 : t > 0.74 ? r * (0.42 + (0.84 - t) * 2.6) : r * Math.pow(Math.sin(Math.min(0.92, (t + 0.1) / 1.04) * Math.PI), 0.62));
    fill(c, -r - 1, -h, r + 1, 0, (x, y, _u, v) => {
      const ly = c.ly(y + 0.5), lx = c.lx(x + 0.5);
      const t = -ly / h;
      const hw = half(t);
      if (Math.abs(lx) > hw) return 0;
      // the cloth over its mouth, tied
      if (t > 0.84) return tone(P.paper, lx < 0 ? 0.15 : 0.45, x, y, 0.3);
      if (Math.abs(t - 0.82) < 0.03) return P.red[4]!;
      // the carrying net: a diamond lattice of cord over the belly
      if (d >= 1 && t < 0.62 && t > 0.08) {
        const a = (lx / hw) * 3.2 + t * 9, bq = -(lx / hw) * 3.2 + t * 9;
        if (Math.abs(a - Math.round(a)) < 0.09 || Math.abs(bq - Math.round(bq)) < 0.09) return P.earth[t < 0.3 ? 3 : 2]!;
      }
      if (Math.abs(lx) > hw - 1.1) return ramp[ramp.length - 1]!;
      const lit = (-lx / Math.max(1, hw)) * 0.6 - (v - 0.5) * 0.8;
      // Crisp 1:1 crescent glaze specular (zero Bayer checkerboard dots on celadon/ink ceramics)
      if (p.glaze !== "clay" && p.glaze !== undefined && lit > 0.62 && lx < -hw * 0.12 && t > 0.34 && t < 0.72) return P.paper[0]!;
      let tt = 0.45 - lit * 0.35;
      // dust and wear toward the foot
      if (t < 0.12) tt += 0.15;
      return tone(ramp, clamp(tt, 0.05, 0.95), x, y, 0.35);
    });
    // the net's cord gathered at the neck, its tail hanging
    if (d >= 0.5) for (let s = 0; s < h * 0.35; s += 0.5 / d) c.buf.set(Math.round(c.X(r * 0.35 + s * 0.2)), Math.round(c.Y(-h * 0.78 + s)), P.earth[2]!);
  },
});

export interface NetP {
  /** Width and height of the heap, px; anchor at its foot on the deck, middle. */
  w: number;
  h: number;
  /** Net hanging over the deck's edge, px below the deck top (0: none). */
  drape?: number;
}

/** Is (lx, ly) on a cord of the net's diamond mesh (cell size m)? */
function onMesh(lx: number, ly: number, m: number, d: number): boolean {
  const a = (lx + ly) / m, q = (lx - ly) / m;
  const tol = Math.max(0.12, 0.6 / (m * Math.max(0.5, d)));
  return Math.abs(a - Math.round(a)) < tol || Math.abs(q - Math.round(q)) < tol;
}

/** Subtle tight deck contact shadow under jetty props (ry <= 2.5px at y = 0, zero 8px brown triangle hanging down pier fascia). */
function deckContact(c: PaintCtx, x0: number, x1: number): void {
  const reach = Math.min(8, (x1 - x0) * 0.22 + 2);
  fill(c, x0, 0, x1 + reach, 2.5, (x, _y, _u, v) => {
    const lx = c.lx(x + 0.5);
    const out = (lx - x1) / Math.max(1, reach);
    if (lx < x0 + v * 2.2 || out > 1 - v * 0.65) return 0;
    return v < 0.48 && out < 0 ? P.timber[6]! : out < 0.42 ? P.timber[5]! : P.umber[1]!;
  });
}

/**
 * A fishing net heaped on the deck and draped over its edge: layered folds of weathered hemp mesh
 * catching warm upper-left light on fold crests and dark umber creases in hollows, a catenary-draped
 * curtain over the deck's edge weighted by tiny iron sinkers, and lashed cork floats along the headrope.
 * Anchor: its foot on the deck, middle.
 */
export const net = definePainter<NetP>("op.net", {
  bounds(p) {
    return [-p.w / 2 - 4, -p.h - 4, p.w / 2 + Math.max(8, shadowReach(p.w) + 2), Math.max(9, (p.drape ?? 0) + 8)];
  },
  paint(c, p) {
    const b = c.buf, d = c.d, seed = c.seed;
    const W = p.w / 2, H = p.h;
    deckContact(c, -W, W);
    const top = (lx: number): number => {
      const u = lx / W;
      if (Math.abs(u) > 1) return 0;
      // slumped: high on the left where it was thrown down, sliding off to the right
      const env = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 1.6)), 0.65) * (1 - 0.32 * (u + 1) / 2);
      return -H * env * (0.72 + 0.45 * vnoise1(lx / 5, seed)) - 1.4 * (vnoise1(lx / 1.8, seed + 1) - 0.5);
    };
    const X0 = Math.max(b.ox, Math.round(c.X(-W - 2))), X1 = Math.min(b.x1, Math.round(c.X(W + 2)));
    for (let x = X0; x < X1; x++) {
      const lx = c.lx(x + 0.5);
      const T = top(lx);
      if (T > -0.5) continue;
      for (let y = Math.max(Math.round(c.Y(T)), b.oy); y < Math.min(Math.round(c.Y(0)), b.y1); y++) {
        const ly = c.ly(y + 0.5);
        const v = (ly - T) / Math.max(1, -T);
        // Round 77 (W-HUNT-77-05C): Rich 1:1 layered hemp-net drapery folds & sunlit cord diamond knots
        const crease = vnoise(lx / 3.4, ly / 2.0, seed + 2);
        const fold = Math.sin(lx * 0.42 + ly * 0.28 + crease * 3.2);
        let t = 0.40 + v * 0.36 + (lx / W > 0.32 ? 0.14 : 0) - fold * 0.14;
        if (crease > 0.66) t += 0.24;
        else if (crease < 0.30 && v < 0.65) t -= 0.14;
        if (ly - T < 1.1 / d) t -= 0.22;
        const mesh = onMesh(lx, ly, 2.8, d);
        if (mesh) {
          // Sunlit braided cord catches light on upper-left fold ridges; dark knot shadows in deep hollows
          if (t < 0.36 && v < 0.55) { b.set(x, y, P.paper[2]!); continue; }
          t -= 0.18;
        } else if (t > 0.78) {
          b.set(x, y, P.timber[6]!);
          continue;
        }
        b.set(x, y, tone(P.earth, clamp(0.18 + t * 0.78, 0, 1), x, y, 0.25));
      }
    }
    // the drape: a ragged catenary curtain of open mesh down the deck's face, weighted by dark sinkers
    const dr = p.drape ?? 0;
    const hx0 = W * 0.05, hx1 = W * 1.05;
    if (dr > 0) {
      for (let x = Math.max(b.ox, Math.round(c.X(hx0))); x < Math.min(b.x1, Math.round(c.X(hx1))); x++) {
        const lx = c.lx(x + 0.5), u = (lx - hx0) / (hx1 - hx0);
        const swag = Math.abs(Math.sin(u * Math.PI * 2.5)) * 1.8;
        const edge = dr * (0.45 + 0.55 * Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.85)) + swag + 2.0 * (vnoise1(lx / 2.5, seed + 4) - 0.5);
        for (let y = Math.max(Math.round(c.Y(0)), b.oy); y < Math.min(Math.round(c.Y(edge)), b.y1); y++) {
          const ly = c.ly(y + 0.5);
          const nearHem = edge - ly < 1.6;
          // the mesh stretches as it hangs: crisp braided diamond cord with sunlit upper rim
          if (!onMesh(lx + ly * 0.14, ly, 2.8 + ly * 0.11, d) && ly > 1.2 && !nearHem) continue;
          if (nearHem && Math.abs(((lx * 0.55) % 2.4 + 2.4) % 2.4 - 1.2) < 0.45) {
            b.set(x, y, P.karst[7]!);
          } else {
            b.set(x, y, ly < 1.2 ? P.timber[6]! : tone(P.earth, clamp(0.28 + ly / dr * 0.52, 0, 1), x, y, 0.25));
          }
        }
      }
    }
    // the float line: carved weathered cork floats with sunlit bevel & central lashing cord
    const nf = 3 + Math.floor(hash1(1, seed) * 2);
    for (let i = 0; i < nf; i++) {
      const fx = -W * 0.7 + (W * 1.5 * (i + 0.3 * hash1(i, seed + 3))) / nf;
      const fy = fx > hx0 + 2 && dr > 0 ? Math.min(dr * 0.82, (fx - hx0) / (hx1 - hx0) * dr + 1) : top(fx) * 0.55 + 0.4;
      for (let y = Math.round(c.Y(fy - 1.4)); y < Math.round(c.Y(fy + 1.4)); y++) {
        for (let x = Math.round(c.X(fx - 1.8)); x < Math.round(c.X(fx + 1.8)); x++) {
          const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
          const ex = (lx - fx) / 1.8, ey = (ly - fy) / 1.4;
          if (ex * ex + ey * ey > 1) continue;
          if (Math.abs(ex) < 0.22) { b.set(x, y, P.umber[4]!); continue; }
          b.set(x, y, ex + ey < -0.38 ? P.paper[1]! : ex + ey < 0.35 ? P.earth[1]! : P.timber[5]!);
        }
      }
    }
  },
});

export interface BasketP {
  /** Height, px; anchor at its foot, middle. */
  h: number;
}

/**
 * A fisher's creel of weathered split bamboo, squat and wide: crisp 1:1 over-under woven coils
 * with dark crevice ribs, carved dark-bamboo collar & lug ears, a ribbed domed lid with lashed
 * wood knob, and a braided hemp carrying arch. Anchor: its foot, middle.
 */
export const basket = definePainter<BasketP>("op.basket", {
  bounds(p) {
    return [-p.h * 0.75 - 2, -p.h * 1.4, Math.max(p.h * 0.75 + 4, p.h * 0.64 * 0.8 + shadowReach(p.h * 1.02) + 2), 9];
  },
  paint(c, p) {
    const hh = p.h, d = c.d, seed = c.seed;
    const r = hh * 0.64;
    deckContact(c, -r * 0.76, r * 0.76);
    const half = (t: number): number => (t > 0.84 ? r * 0.44 * Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.84) / 0.17, 2))) + r * 0.05 : t > 0.74 ? r * 0.48 : r * (0.72 + 0.28 * Math.sin(Math.min(1, (t + 0.06) / 0.8) * Math.PI)) * (t < 0.08 ? 0.88 + t * 1.5 : 1));
    fill(c, -r - 1, -hh, r + 1, 0, (x, y, _u, v) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const t = -ly / hh;
      const hw = half(t);
      if (Math.abs(lx) > hw) return 0;
      const q = lx / Math.max(1, hw);
      // Ribbed domed bamboo lid with crisp sunlit bevel & dark cane rim
      if (t > 0.84) {
        const rib = d >= 1 && Math.abs(((q * 3.5) % 1 + 1) % 1 - 0.5) < 0.14;
        const lt = (q < -0.25 ? 0.10 : q < 0.35 ? 0.34 : 0.62) + (rib ? 0.20 : 0);
        return tone(P.timber, clamp(lt, 0, 1), x, y, 0.22);
      }
      // Carved dark-bamboo collar & twin lashing bands below the lid
      if (t > 0.73) {
        if (t > 0.80 || t < 0.76) return q < -0.2 ? P.timber[4]! : P.timber[6]!;
        return q < -0.15 ? P.earth[1]! : P.earth[3]!;
      }
      // Crisp 1:1 over-under split-bamboo horizontal coils + dark vertical cane uprights
      const coilH = d >= 1 ? 2.0 : 2.4;
      const rowF = -ly / coilH;
      const row = Math.floor(rowF);
      const inSeam = (rowF - row) < 0.24;
      const colF = q * 4.5 + 4.5 + (row & 1) * 0.5;
      const colw = Math.floor(colF);
      const upright = d >= 1 && Math.abs(colF - Math.round(colF)) < 0.14;
      if (Math.abs(q) > 0.88) return q > 0 ? P.timber[6]! : P.timber[4]!;
      if (inSeam) return q < -0.25 ? P.timber[4]! : P.timber[6]!;
      let tt = (q < -0.42 ? 0.08 : q < 0.18 ? 0.28 : q < 0.62 ? 0.52 : 0.72) + ((colw + row) & 1 ? 0.14 : -0.04);
      tt += (hash1(colw * 13 + row * 7, seed) - 0.5) * 0.10;
      if (upright) tt += 0.18;
      if (v > 0.84) tt += 0.22;
      return tone(tt > 0.58 ? P.timber : P.earth, clamp(tt, 0.05, 0.94), x, y, 0.22);
    });
    // Side cane handle-lug ears at neck collar
    const earX = r * 0.50;
    for (const sx of [-earX, earX]) {
      c.buf.set(Math.round(c.X(sx)), Math.round(c.Y(-hh * 0.78)), P.timber[6]!);
      c.buf.set(Math.round(c.X(sx)), Math.round(c.Y(-hh * 0.84)), P.earth[2]!);
    }
    // Lashed wooden lid knob with sunlit top glint
    fill(c, -1.5, -hh - 2.0, 1.5, -hh + 0.2, (_x, _y, u, v) => (v < 0.45 && u < 0.55 ? P.earth[1]! : P.timber[6]!));
    // Braided double-strand hemp carrying arch (lit upper strand + dark shadow underside)
    for (let a = 0.18; a <= Math.PI - 0.18; a += 0.04 / Math.max(1, d)) {
      const hx = Math.cos(a) * r * 0.52;
      const hy = -hh * 0.80 - Math.sin(a) * hh * 0.44;
      const rx = Math.round(c.X(hx)), ry = Math.round(c.Y(hy));
      c.buf.set(rx, ry, ((rx + ry) & 1) === 0 ? P.earth[0]! : P.earth[2]!);
      c.buf.set(rx, ry + 1, P.timber[5]!);
    }
  },
});

export interface BucketP {
  h?: number;
}

/** A strict 0-deg side-elevation wooden bucket with flat stave rim, iron lug ears, two iron hoops & upright bail handle. */
export const bucket = definePainter<BucketP>("op.bucket", {
  bounds(p) {
    const hh = p.h ?? 20;
    return [-hh * 0.7, -hh * 1.7, Math.max(hh * 0.7 + 3, hh * 0.62 + shadowReach(hh * 1.24) + 2), 9];
  },
  paint(c, p) {
    const hh = p.h ?? 20, d = c.d, seed = c.seed;
    footShadow(c, -hh * 0.62, hh * 0.62, true);
    fill(c, -hh * 0.55, -hh, hh * 0.55, 0, (x, y, _u, v) => {
      const half = hh * (0.55 - 0.1 * v);
      const lx = c.lx(x + 0.5);
      if (Math.abs(lx) > half) return 0;
      const u = (lx + half) / (2 * half);
      // Strict 0-deg flat horizontal top rim lip + dark under-rim crease (zero 3/4 elliptical open top!)
      if (v < 0.08) return wood(x, y, u < 0.35 ? 0.06 : u < 0.72 ? 0.18 : 0.36, true);
      if (v < 0.13) return wood(x, y, u < 0.4 ? 0.52 : 0.72, false);
      if (Math.abs(v - 0.28) < 0.065 || Math.abs(v - 0.78) < 0.065) return u < 0.28 ? P.karst[6]! : P.ink[1]!;
      // staves, each its own tone, seams between
      const st = Math.floor(u * 6);
      let t = (u < 0.2 ? 0.14 : u < 0.6 ? 0.32 : 0.6) + (hash1(st, seed) - 0.5) * 0.14;
      if (d >= 1 && Math.abs(u * 6 - Math.round(u * 6)) < 0.08) t += 0.2;
      // wet and dark toward the foot
      if (v > 0.86) t += 0.2;
      return wood(x, y, clamp(t, 0, 1), v < 0.8);
    });
    // Strict 0-deg side-profile iron handle ears at rim corners + upright bail wire & wooden center grip
    const earX = hh * 0.54;
    for (const sx of [-earX, earX]) {
      for (let oy = -2; oy <= 1; oy += 0.5 / Math.max(1, d)) {
        c.buf.set(Math.round(c.X(sx)), Math.round(c.Y(-hh + oy)), P.ink[1]!);
      }
    }
    for (let a = 0.06; a <= Math.PI - 0.06; a += 0.04 / Math.max(1, d)) {
      const gx = Math.cos(a) * earX;
      const gy = -hh - 1.2 - Math.sin(a) * hh * 0.44;
      const atGrip = Math.abs(a - Math.PI * 0.5) < 0.38;
      c.buf.set(Math.round(c.X(gx)), Math.round(c.Y(gy)), atGrip ? P.timber[2]! : P.karst[7]!);
      if (atGrip) c.buf.set(Math.round(c.X(gx)), Math.round(c.Y(gy + 0.8)), P.timber[5]!);
    }
  },
});

export interface CoilP {
  r?: number;
  /** Its free end hangs over the deck's edge this far, px (default 0: it trails along the deck). */
  hang?: number;
}

/**
 * A coil of rope lying on the deck, seen side-on: a short stack of fat loops (each a twisted band
 * of strands, lit along its top, a dark gap under it), the top loop's opening a dark slit, its
 * free end trailing off and over the deck's edge.
 */
export const coil = definePainter<CoilP>("op.coil", {
  bounds(p) {
    const r = p.r ?? 12;
    return [-r - 18, -r - 3, r + shadowReach(2 * r) + 2, Math.max(9, (p.hang ?? 0) + 3)];
  },
  paint(c, p) {
    const r = p.r ?? 12, d = c.d, seed = c.seed;
    footShadow(c, -r, r);
    // a stack of loops of rope, each the same size give or take (a coil, not a mound), each a
    // fat twisted band whose ends turn round out of sight, a dark crease between loops
    const loops = 4;
    const th = r * 0.27;
    for (let k = 0; k < loops; k++) {
      const off = (hash1(k, seed) - 0.5) * r * 0.16;
      const rr = r * (0.94 + 0.08 * hash1(k, seed + 1)) - (k === loops - 1 ? r * 0.06 : 0);
      const yb = -k * th * 0.92;
      for (let lx = -rr; lx <= rr; lx += 0.5 / d) {
        const X = Math.round(c.X(lx + off));
        const q = lx / rr;
        // the loop's ends round off: its band thins where the rope turns away
        const e = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(q), 6)));
        const y0 = yb - th * (0.25 + 0.75 * e), y1 = yb - th * 0.08 * (1 - e);
        for (let s = y0; s < y1; s += 0.5 / d) {
          const Y = Math.round(c.Y(s));
          const v = (s - y0) / Math.max(0.5, y1 - y0);
          // strands: twists slanting across the band, lit on top, a lit left end
          const tw = ((lx * 1.25 - s * 1.7 + k * 0.9) % 2.6 + 2.6) % 2.6;
          let i = v < 0.3 ? 0 : v < 0.65 ? 1 : 3;
          if (d >= 0.5 && tw < 0.8) i += 1;
          if (q > 0.55) i += 1;
          if (q < -0.8 && v < 0.6) i = Math.max(0, i - 1);
          c.buf.set(X, Y, P.earth[Math.min(5, i)]!);
        }
        if (k > 0 && e > 0.3) c.buf.set(X, Math.round(c.Y(yb - 0.1)), P.earth[5]!);
      }
    }
    // the free end: out of the top loop, over its side and off along the deck, then over the edge
    const yt = -(loops - 1) * th * 0.92 - th * 0.6;
    const pts: [number, number][] = [[-r * 0.3, yt], [-r * 0.9, yt + 0.5], [-r - 2, yt + th * 1.4], [-r - 4, -1.5], [-r - 10, -1], [-r - 16, -1.2]];
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, ay] = pts[i]!, [bx, by] = pts[i + 1]!;
      const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay) * d * 2));
      for (let j = 0; j <= n; j++) {
        const t = j / n;
        const X = Math.round(c.X(ax + (bx - ax) * t)), Y = Math.round(c.Y(ay + (by - ay) * t));
        c.buf.set(X, Y, P.earth[((X + Y) & 1) ? 1 : 2]!);
        c.buf.set(X, Y + 1, P.earth[4]!);
      }
    }
    const hang = p.hang ?? 0;
    for (let s = 0; s < hang; s += 0.5 / d) {
      const X = Math.round(c.X(-r - 16 - Math.sin(s / hang * 1.4) * 2)), Y = Math.round(c.Y(-0.5 + s));
      c.buf.set(X, Y, P.earth[(Math.round(s * 2) & 1) ? 1 : 2]!);
      if (d >= 1) c.buf.set(X + 1, Y, P.earth[4]!);
    }
    // a frayed tip
    if (d >= 1) for (let k = -1; k <= 1; k++) c.buf.set(Math.round(c.X(-r - 16 + k * 0.6)), Math.round(c.Y(hang + 0.8)), P.earth[2]!);
  },
});

export interface BoatP {
  /** Hull length, px; anchor at the waterline at the bow (left) end. */
  w: number;
  /** Bob frame (0..7). */
  frame?: number;
}

/**
 * A moored sampan seen side-on, floating: a long low hull of dark weathered planks with a sheer
 * rising to the bow and a little to the stern (nothing under the water: the lake hides it), a
 * rubbing strake, the planks dark and wet at the waterline with a slick line on it, a low woven
 * canopy over its middle with its dark open end toward the bow, a bamboo pole lying along it
 * past the stern, a coil of rope and the bow post its line is tied to, and a dark line where it
 * sits in the water. Lit from the upper left.
 */
export const boat = definePainter<BoatP>("op.boat", {
  bounds(p) {
    return [-12, -46, p.w * 1.12 + 4, 4];
  },
  paint(c, p) {
    const b = c.buf, w = p.w, d = c.d;
    const f = p.frame ?? 0;
    const bob = Math.round(Math.sin((f / 8) * Math.PI * 2) * 1);
    const rock = Math.sin((f / 8) * Math.PI * 2 + 1) * 0.012;
    const yOf = (lx: number, ly: number): number => ly + bob + (lx - w / 2) * rock;
    const sheerAt = (u: number): number => {
      const e = Math.abs(u - 0.5) * 2;
      return -8 - 9 * Math.pow(e, 3.2) - (u < 0.5 ? 6 * Math.pow(e, 4) : 0);
    };
    // the hull, down to the waterline
    for (let lx = -2; lx <= w + 2; lx += 0.5 / d) {
      const u = lx / w;
      if (u < -0.01 || u > 1.01) continue;
      const X = Math.round(c.X(lx));
      if (X < b.ox - 1 || X > b.x1) continue;
      // the bow and stern rake: the hull draws in toward the water at its ends
      const e = Math.abs(u - 0.5) * 2;
      const rake = Math.pow(Math.max(0, e - 0.82) / 0.18, 1.6);
      const bot = -rake * 7;
      const sh = sheerAt(u);
      const Y0 = Math.round(c.Y(yOf(lx, sh))), Y1 = Math.round(c.Y(yOf(lx, bot)));
      for (let y = Y0; y < Y1; y++) {
        const ly = c.ly(y + 0.5) - bob;
        const v = (ly - sh) / Math.max(1, bot - sh);
        let t: number;
        if (y === Y0) t = u < 0.55 ? 0.02 : 0.2;
        else if (v < 0.18) t = 0.4;
        else if (Math.abs(v - 0.26) < 0.06) t = 0.86;
        else t = 0.5 + v * 0.25 + (u > 0.75 ? 0.08 : 0);
        if (d >= 0.5 && v > 0.32 && Math.abs(((v * 3.2) % 1) - 0.5) < 0.07) t += 0.16;
        if (d >= 1 && hash(Math.floor(lx / 5), Math.floor(v * 6), 7) < 0.06) t += 0.14;
        // wet and dark for the last few px above the water, a slick line at it
        const above = -ly;
        if (above < 4.5) t = Math.min(1, t + 0.32 + (4.5 - Math.max(0, above)) * 0.05);
        if (above < 1.1 && u > 0.04 && u < 0.96 && d >= 0.5) { b.set(X, y, u < 0.5 ? P.jade[4]! : P.jade[5]!); continue; }
        b.set(X, y, wood(X, y, clamp(t, 0, 1), y === Y0));
      }
      // where it sits in the water: a dark line under it, a little longer than its foot
      if (u > 0.02 && u < 0.98) {
        const Yw = Math.round(c.Y(yOf(lx, 0)));
        b.set(X, Yw, P.jade[7]!);
        if (d >= 1 && bayer4(X, Yw + 1) < 0.5 - Math.abs(u - 0.5)) b.set(X, Yw + 1, P.jade[7]!);
      }
    }
    // the canopy: woven bamboo matting on hoops over the middle, low and long, its open end dark
    const cx0 = w * 0.4, cx1 = w * 0.74;
    for (let lx = cx0; lx <= cx1; lx += 0.5 / d) {
      const u = (lx - cx0) / (cx1 - cx0);
      const base = sheerAt(lx / w) + 1;
      const top = base - 15 * Math.pow(Math.sin(Math.min(1, u * 1.08 + 0.04) * Math.PI), 0.35);
      const X = Math.round(c.X(lx));
      for (let y = Math.round(c.Y(yOf(lx, top))); y < Math.round(c.Y(yOf(lx, base))); y++) {
        const ly = c.ly(y + 0.5) - bob;
        const v = (ly - top) / Math.max(1, base - top);
        if (u < 0.07) { b.set(X, y, v < 0.15 ? P.earth[3]! : P.timber[6]!); continue; }
        const rib = d >= 0.5 && Math.abs(((u * 5.5) % 1) - 0.5) < 0.06;
        const weave = d >= 1 && ((X + y) & 3) === 0;
        let t = v < 0.2 ? 0.08 : v < 0.6 ? 0.3 : 0.55;
        if (u > 0.7) t += 0.14;
        if (rib) t += 0.3;
        if (weave) t += 0.12;
        b.set(X, y, tone(P.earth, clamp(t, 0, 1), X, y, 0.3));
      }
    }
    // a bamboo pole lying along the gunwale, past the stern
    for (let lx = w * 0.12; lx < w * 1.1; lx += 0.5 / d) {
      const yy = sheerAt(Math.min(1, lx / w)) - 2.5 - (lx - w * 0.12) * 0.02;
      const node = (lx % 22) < 0.8;
      for (let o = 0; o < 2.2; o += 0.5 / d) {
        const X = Math.round(c.X(lx)), Y = Math.round(c.Y(yOf(lx, yy + o)));
        b.set(X, Y, node ? P.earth[3]! : o < 0.7 ? P.earth[0]! : o < 1.5 ? P.earth[1]! : P.earth[3]!);
      }
    }
    // the bow post the mooring line is tied to, and a coil of rope by it
    const px = w * 0.07, py = sheerAt(0.07);
    for (let y = Math.round(c.Y(yOf(px, py - 6))); y < Math.round(c.Y(yOf(px, py + 2))); y++) {
      b.set(Math.round(c.X(px - 0.8)), y, P.timber[3]!);
      b.set(Math.round(c.X(px + 0.8)), y, P.timber[5]!);
    }
    for (let k = 0; k < 3; k++) for (let lx = w * 0.13; lx < w * 0.13 + 7; lx += 0.5 / d) b.set(Math.round(c.X(lx)), Math.round(c.Y(yOf(lx, sheerAt(lx / w) - 1 - k * 1.1))), P.earth[k === 2 ? 1 : 2 + (k & 1)]!);
  },
});
