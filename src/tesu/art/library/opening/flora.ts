// Trees and terraces that frame Kagami's east lip and Gate Road: great cliff pines growing out of
// the rock (Huangshan pines: roots clawing over the rock and down into its cracks with soil and
// moss at the join, a heavy twisting trunk, arms reaching out nearly level and tapering to twigs,
// needles in clustered cloud masses, each on its own twig, with ragged tufted tops and dark
// undersides), a bamboo grove by the forecourt that sways, and the viewing terrace itself, a paved
// platform built out over the rock with a cut-stone retaining face.

import { definePainter, type PaintCtx } from "../../painter.ts";
import { P } from "../../palette.ts";
import { IdxBuf, bayer4, clamp, hash, hash1, rng, tone, vnoise, vnoise1 } from "../../raster.ts";
import { contact } from "./props.ts";
import { LX, LY, dot, grass } from "./bank.ts";
import { chunkTop, limeChunk, type LimeChunk } from "./face.ts";

export interface PadOpts {
  /**
   * Where the mass's wood comes from (local px): a twig runs from it into the mass and forks to
   * its tufts, seen in the gaps between them and under their rounded bottoms.
   */
  stem?: [number, number];
  /** The lake's light lifting the mass's underside (0..1; 1 over open water). */
  bounce?: number;
}

const smooth01 = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * A mass of pine needles seen side-on, the way a cloud pine carries them: a cluster of tufts of
 * different sizes on a near-flat base, domed and bumpy on top, the odd gap of sky between two
 * tufts, a dark crease where two tufts meet and dark pockets inside, the underside in shadow with
 * short needles hanging from it, a warm rim of sun along the lit tops on the upper left and
 * needle tips standing out of them; over the lake its underside takes the water's light. (cx, cy):
 * the mass's middle; w, h: its width and depth; dark (0..1) deepens it (in shade, or nearer the
 * camera). With a stem, the mass sits on its own twig.
 */
export function needlePad(c: PaintCtx, cx: number, cy: number, w: number, h: number, seed: number, dark = 0, o: PadOpts = {}): void {
  const b = c.buf, d = c.d;
  const hw = w / 2;
  let ex0 = cx - hw - h * 0.6 - 4, ex1 = cx + hw + h * 0.6 + 4, ey0 = cy - h * 1.3 - 6, ey1 = cy + h * 0.9 + 9;
  if (o.stem) { ex0 = Math.min(ex0, o.stem[0] - 3); ex1 = Math.max(ex1, o.stem[0] + 3); ey0 = Math.min(ey0, o.stem[1] - 3); ey1 = Math.max(ey1, o.stem[1] + 3); }
  if (!b.touches(Math.floor(c.X(ex0)), Math.floor(c.Y(ey0)), Math.ceil(c.X(ex1)), Math.ceil(c.Y(ey1)))) return;
  const bounce = o.bounce ?? 0;
  // the tufts: domes of different sizes across the mass, bigger toward its middle
  const nt = clamp(Math.round(w / Math.max(2, h * 0.85)), 2, 9);
  const base = cy + h * 0.24;
  const tufts: { x: number; rw: number; r: number }[] = [];
  for (let i = 0; i < nt; i++) {
    const u = -1 + (2 * (i + 0.5 + (hash1(i, seed + 12) - 0.5) * 0.55)) / nt;
    const env = Math.sqrt(Math.max(0, 1 - u * u * 0.9));
    tufts.push({ x: cx + u * hw * 0.9, rw: (hw / nt) * (1.05 + 0.8 * hash1(i, seed + 14)) * (0.7 + 0.3 * env), r: h * (0.34 + 0.46 * hash1(i, seed + 13)) * (0.5 + 0.5 * env) });
  }
  const baseAt = (lx: number): number => base + (vnoise1(lx / 4, seed + 15) - 0.5) * h * 0.14;
  const profile = (lx: number): [number, number, number, number] => {
    let T = 0, T2 = 0, k = -1, q0 = 0;
    for (let i = 0; i < tufts.length; i++) {
      const tf = tufts[i]!;
      const q = (lx - tf.x) / tf.rw;
      if (Math.abs(q) >= 1) continue;
      const hg = tf.r * Math.sqrt(1 - q * q) * (1 + 0.16 * (vnoise1(lx / 2.2, seed + 20 + i) - 0.5));
      if (hg > T) { T2 = T; T = hg; k = i; q0 = q; } else if (hg > T2) T2 = hg;
    }
    return [T, T2, k, q0];
  };
  // the wood: a twig from the stem into the mass, forking to the tufts (drawn first; the needles
  // cover it except in the gaps and under the tufts' rounded bottoms)
  if (o.stem) {
    const [sx, sy] = o.stem;
    const jx = cx + clamp(sx - cx, -hw * 0.45, hw * 0.45), jy = base - h * 0.05;
    limb(c, [[sx, sy], [(sx + jx) / 2, (sy + jy) / 2 - h * 0.08], [jx, jy]], Math.max(1.6, Math.min(3.2, h * 0.16)), Math.max(1.2, h * 0.1), seed + 3);
    for (const tf of tufts) {
      if (Math.abs(tf.x - jx) < 1) continue;
      limb(c, [[jx, jy], [(jx + tf.x) / 2, jy - tf.r * 0.12 + 0.6], [tf.x, base - tf.r * 0.3]], Math.max(1.1, h * 0.09), 0.8, seed + 4 + Math.round(tf.x));
    }
  }
  // needles: a stroke from (x, y) at angle a, length L, drooping a little, its inner part darker
  const stroke = (x: number, y: number, a: number, L: number, col: number, inner: number): void => {
    const ca = Math.cos(a), sa = Math.sin(a);
    for (let s = 0; s <= L; s += 0.5 / d) b.set(Math.round(c.X(x + ca * s)), Math.round(c.Y(y + sa * s + s * s * 0.015)), s < L * 0.4 ? inner : col);
  };
  const fan = (x: number, y: number, rf: number, a0: number, a1: number, cols: (a: number) => [number, number], s: number): void => {
    const k = Math.max(3, Math.min(14, Math.round(rf * d * 1.4)));
    for (let i = 0; i < k; i++) {
      const a = a0 + (a1 - a0) * ((i + 0.2 + hash1(i, s) * 0.6) / k);
      const [col, inner] = cols(a);
      stroke(x, y, a, rf * (0.6 + 0.5 * hash1(i, s + 1)), col, inner);
    }
  };
  const dk = Math.round(dark * 3);
  const pick = (i: number): number => P.pine[clamp(i + (i > 0 ? dk : 0), 0, 5)]!;
  const sz = Math.max(1.6, h * 0.3);
  const zoomRf = d < 0.35 ? clamp(d / 0.35, 0.45, 1) : 1;
  // the body: dark under the needles, darker toward its underside and in the creases
  for (let x = Math.max(b.ox, Math.floor(c.X(cx - hw - h * 0.5))); x < Math.min(b.x1, Math.ceil(c.X(cx + hw + h * 0.5))); x++) {
    const lx = c.lx(x + 0.5);
    const [T, T2, k, q] = profile(lx);
    if (k < 0) continue;
    const tf = tufts[k]!;
    const yb = baseAt(lx) + tf.r * 0.16 * Math.sqrt(Math.max(0, 1 - q * q));
    const yt = base - T * 0.86;
    for (let y = Math.max(Math.round(c.Y(yt)), b.oy); y < Math.min(Math.round(c.Y(yb)), b.y1); y++) {
      const ly = c.ly(y + 0.5);
      const v = (ly - yt) / Math.max(0.5, yb - yt);
      let t = 0.4 + v * 0.46 + (q > 0.35 ? 0.08 : 0) + dark;
      if (T - T2 < 2 && base - ly < T2 * 0.9) t += 0.18;
      if (d >= 0.5 && v > 0.3 && vnoise(lx / 3.2, ly / 2.4, seed + 9) > 0.74) t += 0.2;
      if (d >= 0.5 && hash(Math.floor((lx + ly * 0.8) * 1.3), Math.floor(ly / 1.5), seed + 10) < 0.22) t += 0.12;
      // the lake's light under a mass over the water
      if (bounce > 0 && yb - ly < 1.05 / d && hash(x, 3, seed) < 0.3 + bounce * 0.6) { b.set(x, y, P.jade[6]!); continue; }
      b.set(x, y, tone(P.pine, clamp(t, 0, 1), x, y, 0.3));
    }
  }
  // under fans: short needles pointing down and out, the odd longer tassel, the lake's light on their tips
  const nU = Math.max(2, Math.round(w / Math.max(2.6, h * 0.36)));
  for (let i = 0; i < nU; i++) {
    const u = -0.94 + (1.88 * (i + 0.3 + hash1(i, seed + 20) * 0.4)) / nU;
    const lx = cx + u * hw;
    const [T, , k, q] = profile(lx);
    if (k < 0 || T < 0.5) continue;
    const yb = baseAt(lx) + tufts[k]!.r * 0.16 * Math.sqrt(Math.max(0, 1 - q * q));
    const rf = sz * zoomRf * (0.5 + 0.45 * hash1(i, seed + 21)) * (hash1(i, seed + 22) < 0.1 ? 1.5 : 1);
    fan(lx, yb - rf * 0.3, rf, 0.45, Math.PI - 0.45, () => [bounce > 0.5 && hash1(i, seed + 23) < 0.35 ? P.jade[6]! : pick(u > 0.3 ? 5 : 4), pick(5)], seed + 300 + i);
  }
  // fans inside the mass: needle texture in mid tones
  if (d >= 0.5) {
    const nM = Math.round((w * h) / 34);
    for (let i = 0; i < nM; i++) {
      const u = (hash1(i, seed + 30) - 0.5) * 1.8;
      const lx = cx + u * hw;
      const [T, , k] = profile(lx);
      if (k < 0 || T < 1) continue;
      const yy = base - T * (0.25 + 0.55 * hash1(i, seed + 31));
      const a0 = -Math.PI * (0.9 + 0.2 * hash1(i, seed + 32));
      fan(lx, yy, sz * (0.45 + 0.35 * hash1(i, seed + 33)), a0, a0 + Math.PI * 1.1, (a) => [pick(Math.sin(a) < -0.3 ? 2 : 3 + (u > 0.35 ? 1 : 0)), pick(4)], seed + 500 + i);
    }
  }
  // the tops: each tuft's ragged row of needle fans radiating up, lit on the sun's side; the
  // lower tufts first so the higher ones stand over them
  const order = tufts.map((_, i) => i).sort((a, q) => tufts[a]!.r - tufts[q]!.r);
  for (const ti of order) {
    const tf = tufts[ti]!;
    const nT = Math.max(2, Math.round((tf.rw * 2) / Math.max(2.2, h * 0.28)));
    for (let j = 0; j < nT; j++) {
      const qq = -0.9 + (1.8 * (j + 0.2 + hash1(j, seed + 40 + ti) * 0.6)) / nT;
      const lx = tf.x + qq * tf.rw;
      const [T, , k] = profile(lx);
      if (k !== ti) continue;
      const rf = sz * zoomRf * (0.7 + 0.55 * hash1(j, seed + 41 + ti)) * (0.6 + 0.4 * Math.sqrt(1 - qq * qq));
      const fy = base - T + rf * 0.5;
      const sun = (lx - cx) / hw < 0.3 && qq < 0.4;
      fan(lx, fy, rf, -Math.PI + 0.3, -0.3, (a) => {
        const lit = a < -2.2 ? 0 : a < -1.3 ? 1 : 2;
        if (lit === 0 && sun && d >= 0.35 && hash1(j, seed + 42 + ti) < 0.5 && dark < 0.3) return [P.moss[4]!, pick(2)];
        return [pick(lit + (sun ? 0 : 1)), pick(lit + 2)];
      }, seed + 700 + ti * 31 + j);
    }
  }
}

export interface PineP {
  /** Height of the tree, px; anchor at the root on the rock. */
  h: number;
  /** Lean: -1 out to the left, 1 to the right. */
  dir?: number;
  /** A long arm reaching out toward dir: [length px, share of the trunk's height it leaves from]. */
  arm?: [number, number];
  /** How far the trunk swings out toward dir (default 1; negative leans it back). */
  bend?: number;
  /** Arms grow from this share of the trunk up (default 0.38 under a long arm, else 0.66: a pine by a path keeps its wood above the walkers' heads). */
  armsFrom?: number;
  /** Roots: how far they spread along the rock and how deep they claw down below the anchor, px. */
  roots?: number;
  grip?: number;
  /**
   * (round 3) Its shadow on the rock right behind it: [dx, dy] px, down and to the right (the sun
   * is up and to the left). It darkens only rock, moss and earth already painted behind it.
   */
  cast?: [number, number];
}

/** One step darker for the rock, moss and earth the pine's shadow falls on (by palette index). */
const SHADE_OF = ((): Map<number, number> => {
  const m = new Map<number, number>();
  for (const [ramp, k] of [[P.karst, 2], [P.moss, 2], [P.earth, 1], [P.stone, 2], [P.pine, 1]] as const) {
    ramp.forEach((v, i) => m.set(v, ramp[Math.min(ramp.length - 1, i + k)]!));
  }
  return m;
})();

/** Pine bark, lit to dark (round 3: in the timber family): grey-brown plates on the sun's side, warm brown in the fissures and shade. */
const BARK = [P.earth[3]!, P.timber[4]!, P.timber[5]!, P.umber[3]!, P.timber[6]!];

/** A twisting limb along pts, width w0 tapering to w1 (taper > 1 keeps it thick longer), bark lit on its upper side. */
function limb(c: PaintCtx, pts: [number, number][], w0: number, w1: number, seed: number, root = false, taper = 1.4, knots: number[] = []): void {
  const b = c.buf, d = c.d;
  for (let k = 0; k + 1 < pts.length; k++) {
    const [ax, ay] = pts[k]!, [bx, by] = pts[k + 1]!;
    const len = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(2, Math.ceil(len * d * 1.4));
    const nx = -(by - ay) / Math.max(1e-6, len), ny = (bx - ax) / Math.max(1e-6, len);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const u = (k + t) / (pts.length - 1);
      let w = Math.max(1 / d, w0 + (w1 - w0) * Math.pow(u, taper));
      // knots: the limb swells where an old branch was
      for (const kn of knots) w *= 1 + 0.42 * Math.exp(-Math.pow((u - kn) * 26, 2));
      const px = ax + (bx - ax) * t, py = ay + (by - ay) * t;
      for (let o = -w / 2; o <= w / 2; o += 0.5 / d) {
        const q = o / Math.max(0.5, w / 2);
        // lit on the side facing up and left
        const up = ny < 0 ? -q : q;
        let i = up > 0.45 ? 0 : up > -0.2 ? 1 : up > -0.7 ? 2 : 3;
        if (d >= 0.5 && w * d > 3 && hash(Math.round((px + nx * o) * d / 2), Math.round((py + ny * o) * d / 3), seed) < 0.14) i = Math.min(4, i + 1);
        if (root) {
          // roots: earthy, moss in their upper creases
          if (up > 0.2 && vnoise((px + nx * o) / 2.5, (py + ny * o) / 2, seed + 7) > 0.58) { b.set(Math.round(c.X(px + nx * o)), Math.round(c.Y(py + ny * o)), P.moss[up > 0.6 ? 3 : 5]!); continue; }
          i = Math.min(4, i + 1);
        }
        b.set(Math.round(c.X(px + nx * o)), Math.round(c.Y(py + ny * o)), BARK[i]!);
      }
    }
  }
}

/** A dead stub where a branch broke off: silvered, splintered at its end. */
function deadStub(c: PaintCtx, x: number, y: number, ang: number, len: number, w: number, seed: number): void {
  const b = c.buf, d = c.d;
  const ca = Math.cos(ang), sa = Math.sin(ang);
  for (let s = 0; s < len; s += 0.5 / d) {
    const ww = w * (1 - 0.45 * s / len);
    for (let o = -ww / 2; o <= ww / 2; o += 0.5 / d) {
      if (s > len - 2.2 && hash(Math.round(o * 3), Math.round(s * 2), seed) < 0.45) continue;
      const q = o / Math.max(0.5, ww / 2);
      b.set(Math.round(c.X(x + ca * s - sa * o)), Math.round(c.Y(y + sa * s + ca * o)), q < -0.2 ? P.earth[1]! : q < 0.4 ? P.earth[3]! : P.umber[1]!);
    }
  }
}

/** A point along a polyline at share t (0..1 of its segments). */
function along(pts: [number, number][], t: number): [number, number] {
  const f = clamp(t, 0, 1) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), k = f - i;
  const [ax, ay] = pts[i]!, [bx, by] = pts[i + 1]!;
  return [ax + (bx - ax) * k, ay + (by - ay) * k];
}

/** A needle mass to paint: middle, size (its radius), seed, dark, its stem and its lake light. */
interface Mass { x: number; y: number; r: number; s: number; dark: number; stem: [number, number]; bounce: number; under: boolean }

/** A great cliff pine: roots clawing into the rock, a heavy twisting trunk, arms reaching out nearly level and tapering to twigs, needle masses on their own twigs. */
export const pine = definePainter<PineP>("op.pine", {
  bounds(p) {
    const reach = p.arm ? p.arm[0] + p.h * 0.3 : 0;
    const grip = p.grip ?? p.h * 0.12;
    // (round 4: a path pine's roots pour down the cliff's face below it)
    const drape = !p.arm && (p.roots ?? 1) > 0 ? grip * 2.5 + 20 : 0;
    return [-p.h * 1.35 - reach, -p.h * 1.12 - (reach ? p.h * 0.12 : 0), p.h * 1.35 + reach, Math.max(p.h * 0.1 + 6, grip + 10, drape)];
  },
  paint(c, p) {
    if (p.cast) {
      // its shadow first, from a copy of the tree painted into a scratch buffer offset up and to
      // the left, so it falls only on what is already painted behind it
      const b0 = c.buf, d0 = c.d;
      const ox = Math.round(p.cast[0] * d0), oy = Math.round(p.cast[1] * d0);
      const m = new IdxBuf(b0.w, b0.h, b0.ox - ox, b0.oy - oy, d0);
      pine.paint({ ...c, buf: m }, { ...p, cast: undefined });
      for (let y = 0; y < b0.h; y++) for (let x = 0; x < b0.w; x++) {
        if (!m.px[y * b0.w + x]) continue;
        const i = y * b0.w + x, v = b0.px[i]!;
        const dk = SHADE_OF.get(v);
        if (dk !== undefined) b0.px[i] = dk;
      }
    }
    const b = c.buf, d = c.d, seed = c.seed;
    const H = p.h, dir = p.dir ?? 1;
    const bend = p.bend ?? 1;
    const great = !!p.arm;
    const r = rng(seed);
    // the trunk: leaves the rock, twists, splits into arms (a path by height)
    const pts: [number, number][] = [];
    if (great) {
      for (let k = 0; k <= 16; k++) {
        const u = k / 16;
        pts.push([dir * H * bend * (0.35 * Math.sin(u * 2.2) + 0.12 * u) + (vnoise1(u * 5, seed) - 0.5) * H * 0.08, -H * 0.72 * u]);
      }
    } else {
      // a pine by a path climbs near upright out of its roots, then leans out more and more, so
      // no wood lies across the walk line at her height
      let x = 0;
      pts.push([0, 0]);
      for (let k = 1; k <= 16; k++) {
        const u = k / 16;
        const th = (0.08 + 0.86 * smooth01(0.14, 0.86, u)) * bend;
        x += dir * Math.tan(th) * (H * 0.72 / 16);
        pts.push([x + (vnoise1(u * 5, seed) - 0.5) * H * 0.06 * u, -H * 0.72 * u]);
      }
    }
    const tw = (u: number): number => Math.max(1.5 / d, H * (great ? 0.072 : 0.085) * (1 - u * 0.7));
    const at = (u: number): [number, number] => along(pts, u);
    // roots: thick where they leave the trunk, running out over the rock, then down into its cracks
    const spread = p.roots ?? H * 0.15, grip = p.grip ?? H * 0.1;
    const w0 = tw(0);
    // (round 3) roots: 0 when the rock the tree stands on paints the roots gripping it (the
    // jetty's east landing does), so no disc of roots lies over the rock here
    // the trunk, row by row: tapering, bulging at old knots, bark in plates lit on the left
    // (round 4: painted before the roots, so they come out from under it; a path pine's trunk runs
    // on down into the edge, flaring, its foot ragged where the soil and roots take it)
    const pathPine = !great && spread > 0;
    {
      const Y0 = Math.round(c.Y(-H * 0.72)), Y1 = Math.round(c.Y(pathPine ? 9 : 2));
      for (let y = Math.max(Y0, b.oy); y < Math.min(Y1, b.y1); y++) {
        const ly = c.ly(y + 0.5);
        const u = clamp(-ly / (H * 0.72), 0, 1);
        const [mx] = at(u);
        let half = tw(u) / 2 * (1 + 0.1 * (vnoise1(ly / 9, seed + 7) - 0.5));
        if (u < 0.07) half *= 1 + ((0.07 - u) / 0.07) * 0.7;
        if (pathPine && ly > -6) half *= 1 + 0.5 * clamp((ly + 6) / 14, 0, 1);
        const X0 = Math.round(c.X(mx - half)), X1 = Math.round(c.X(mx + half));
        for (let x = Math.max(X0, b.ox); x < Math.min(X1, b.x1); x++) {
          const q = ((x + 0.5 - X0) / Math.max(1, X1 - X0)) * 2 - 1;
          let i = q < -0.55 ? 0 : q < 0.15 ? 1 : q < 0.65 ? 2 : 3;
          if (pathPine && ly > 1 + 6 * vnoise1(c.lx(x + 0.5) / 3, seed + 11)) continue;
          if (d >= 0.5) {
            const pl = vnoise(c.lx(x + 0.5) / 2.2, ly / 7, seed + 8);
            if (pl > 0.66) i = Math.min(4, i + 1);
            else if (pl < 0.2 && q < 0.4) { b.set(x, y, P.timber[q < -0.3 ? 2 : 3]!); continue; }
          }
          if (X1 - x === 1) i = 4;
          if (u < 0.12 && q < -0.1 && vnoise(c.lx(x) / 2, ly / 2.5, seed + 9) > 0.6) { b.set(x, y, P.moss[q < -0.6 ? 2 : 4]!); continue; }
          b.set(x, y, BARK[i]!);
        }
      }
    }
    // (round 4, Dex: "a tree trunk chopped off at the cliff top") a pine by a path stands on the
    // cliff's front edge: its trunk flares wide and runs on down past the path into the edge, and
    // its buttress roots, thick where they leave it, hug the edge a little way and then pour OVER
    // it and down the face, splitting and tapering to threads that go into the rock's cracks, each
    // throwing a short shadow on the stone; soil and moss packed between them. So the tree grows
    // out of the rock, never a trunk sliced flat on a line.
    if (!pathPine) {
      // a great pine keeps its round-3 roots (none when the rock paints them: roots 0), drawn the
      // same way and taking the same draws, so its arms and masses are unchanged
      const nr = 4 + Math.floor(r() * 2);
      for (let i = 0; i < nr; i++) {
        const side = i % 2 ? -1 : 1;
        const sx = side * w0 * (0.2 + 0.25 * r());
        const len = spread * (0.5 + 0.6 * r());
        const deep = grip * (0.5 + 0.5 * r());
        const rp: [number, number][] = [];
        const over = i === 0;
        for (let k = 0; k <= 8; k++) {
          const t = k / 8;
          const x = sx + side * len * (1 - Math.pow(1 - t, 1.5)) * (over ? 1 : 0.55 + 0.3 * hash1(i, seed + 4));
          const arch = -Math.sin(t * Math.PI) * w0 * (0.08 + 0.1 * hash1(i, seed + 5));
          const y = -w0 * 0.05 + arch + (over ? deep * 0.7 * Math.pow(t, 2.6) : t * 1.5) + (vnoise1(t * 4 + i, seed + 3) - 0.5) * 1.2;
          rp.push([x, y]);
        }
        const rw = w0 * (0.36 + 0.16 * r());
        if (spread <= 0) continue;
        limb(c, rp, rw, over ? 2 : 3.5, seed + 40 + i, true);
        const [ex, ey] = rp[rp.length - 1]!;
        for (let k = 0; k < 6; k += 0.5 / d) b.set(Math.round(c.X(ex + side * k * 0.3)), Math.round(c.Y(ey + k * 0.6)), P.karst[8]!);
      }
      for (let x = Math.round(c.X(-w0 * 1.5)); spread > 0 && x < Math.round(c.X(w0 * 1.5)); x++) {
        const u = c.lx(x + 0.5) / (w0 * 1.5);
        const top = -w0 * 0.3 * Math.pow(1 - u * u, 1.5) - 1.5 * vnoise1(c.lx(x) / 2, seed + 5);
        for (let y = Math.round(c.Y(top)); y < Math.round(c.Y(3 + 2 * (1 - u * u))); y++) {
          const v = (c.ly(y + 0.5) - top) / 5;
          if (v < 0.4 && vnoise(c.lx(x) / 2.2, c.ly(y) / 2, seed + 6) > 0.45) { b.set(x, y, tone(P.moss, clamp(0.35 + v + (u > 0 ? 0.2 : 0), 0, 1), x, y, 0.35)); continue; }
          b.set(x, y, tone(P.earth, clamp(0.6 + v * 0.3, 0, 1), x, y, 0.35));
        }
      }
    } else {
      // (round 5, the critic: "roots hang as a loose beard") the pine grips a chunk of the cliff's
      // edge: the block under its foot (a lit top, its face turning into shade, a bedding crack
      // across it), a lower one beside it on each side, the joints between them dark. Two thick
      // roots leave the flare, wrap over the block's top and dive down into the joints on either
      // side; a third drapes a little way down its face into the bedding crack; thin roots track on
      // down the cracks from where each one goes in. Soil and moss are packed into the flare
      // between them, grass in it. (Same draws as before, so its arms and masses are unchanged.)
      for (let i = 0, nr = 4 + Math.floor(r() * 2); i < nr; i++) { r(); r(); r(); r(); r(); }
      const ks = seed + 501;
      const A: LimeChunk = { x0: -w0 * 0.72, x1: w0 * (1.1 + 0.3 * hash1(1, ks)), top: 1.5 + 1.5 * hash1(2, ks), foot: 36 + 10 * hash1(3, ks), tilt: 0.1, z: 0.5, cap: 0, round: 0.7, seed: ks };
      const Bk: LimeChunk = { x0: -w0 * (2.1 + 0.4 * hash1(4, ks)), x1: A.x0 + 3, top: A.top + 6 + 3 * hash1(5, ks), foot: A.foot - 6 - 6 * hash1(6, ks), tilt: -0.05, z: 0.35, cap: 2.2, round: 0.5, seed: ks + 1 };
      const Ck: LimeChunk = { x0: A.x1 - 3, x1: A.x1 + w0 * (0.9 + 0.5 * hash1(7, ks)), top: A.top + 7 + 4 * hash1(8, ks), foot: A.foot - 2 - 8 * hash1(9, ks), tilt: 0.06, z: 0.45, cap: 1.8, round: 0.5, seed: ks + 2 };
      limeChunk(c, Bk);
      limeChunk(c, Ck);
      limeChunk(c, A, []);
      // the joints between the blocks: dark, running on down past the lower blocks' tops
      const jointX = (side: number, ly: number): number => (side < 0 ? A.x0 + 0.6 : A.x1 - 0.6) + (vnoise1(ly / 5 + side, ks + 11) - 0.5) * 1.4;
      for (const side of [-1, 1]) {
        const jy0 = A.top + 2, jy1 = A.foot + 6;
        for (let ly = jy0; ly < jy1; ly += 0.5 / d) {
          const jx = jointX(side, ly);
          b.set(Math.round(c.X(jx)), Math.round(c.Y(ly)), P.karst[8]!);
          if (side < 0) b.set(Math.round(c.X(jx)) + 1, Math.round(c.Y(ly)), P.karst[d >= 1 ? 3 : 5]!);
        }
      }
      // the bedding crack across the block
      const crackY = A.top + (A.foot - A.top) * (0.42 + 0.12 * hash1(10, ks));
      for (let lx = A.x0 + 2; lx < A.x1 - 2; lx += 0.5 / d) {
        if ((lx - A.x0) / (A.x1 - A.x0) > 0.78) break;
        const cy = crackY + (vnoise1(lx / 6, ks + 12) - 0.5) * 2;
        b.set(Math.round(c.X(lx)), Math.round(c.Y(cy)), P.karst[7]!);
        b.set(Math.round(c.X(lx)), Math.round(c.Y(cy + 1)), P.karst[3]!);
      }
      // the roots, as paths: [points], width at the trunk, and where the end goes in
      const roots: { pts: [number, number][]; w: number; side: number }[] = [];
      const topA = (x: number): number => chunkTop(A, x);
      for (const side of [-1, 1]) {
        // over the block's top to its edge, then down into the joint beside it
        const pts: [number, number][] = [];
        const x0 = side * w0 * (0.18 + 0.1 * hash1(20 + side, ks)), xe = side < 0 ? A.x0 + 1 : A.x1 - 1;
        for (let k = 0; k <= 7; k++) {
          const t = k / 7, x = x0 + (xe - x0) * Math.pow(t, 0.85);
          const arch = Math.sin(t * Math.PI) * 1.4;
          pts.push([x, Math.min(topA(x), A.top + 2) - 1.2 - arch - (1 - t) * 2]);
        }
        const dive = (side < 0 ? Bk.top : Ck.top) + 8 + 6 * hash1(22 + side, ks);
        const [lx0, ly0] = pts[pts.length - 1]!;
        for (let k = 1; k <= 5; k++) {
          const t = k / 5;
          const ly = ly0 + (dive - ly0) * t;
          pts.push([lx0 + side * 2.2 * Math.sin(t * Math.PI * 0.5) * (1 - t * 0.6) + (jointX(side, ly) - lx0) * t * t, ly]);
        }
        roots.push({ pts, w: w0 * (0.52 + 0.1 * hash1(24 + side, ks)), side });
      }
      {
        // the third, down the block's face into the bedding crack, then along it
        const sx = w0 * (0.2 + 0.3 * hash1(26, ks));
        const pts: [number, number][] = [[sx, A.top - 1]];
        for (let k = 1; k <= 6; k++) {
          const t = k / 6;
          pts.push([sx + 3 * Math.sin(t * 2.4) + t * 4, A.top + (crackY - A.top) * t + (vnoise1(t * 3, ks + 27) - 0.5) * 1.5]);
        }
        const [ex, ey] = pts[pts.length - 1]!;
        pts.push([ex + 5, ey + 0.5], [ex + 10, crackY + (vnoise1((ex + 10) / 6, ks + 12) - 0.5) * 2]);
        roots.push({ pts, w: w0 * 0.3, side: 1 });
      }
      // their shadow on the rock first, down and to the right of each
      {
        const b0 = c.buf;
        const ox = Math.max(1, Math.round(2 * d)), oy = Math.max(1, Math.round(2 * d));
        const m = new IdxBuf(b0.w, b0.h, b0.ox - ox, b0.oy - oy, d);
        const mc = { ...c, buf: m };
        for (const rt of roots) limb(mc, rt.pts, rt.w, 1, seed + 1, true, 1.3);
        for (let i = 0; i < m.px.length; i++) {
          if (!m.px[i]) continue;
          const dk = SHADE_OF.get(b0.px[i]!);
          if (dk !== undefined) b0.px[i] = dk;
        }
      }
      // soil and moss packed into the flare on the block's top, ragged, grass in it
      const sw = w0 * 1.15;
      for (let x = Math.round(c.X(-sw)); x < Math.round(c.X(sw)); x++) {
        const lx = c.lx(x + 0.5), u = lx / sw;
        const top = -w0 * 0.2 * Math.pow(Math.max(0, 1 - u * u), 1.4) - 1.6 * vnoise1(lx / 2, seed + 5) + 0.5;
        const bot = Math.min(topA(lx) + 1.5, top + 2 + 4 * Math.pow(Math.max(0, 1 - u * u), 0.8));
        for (let y = Math.round(c.Y(top)); y < Math.round(c.Y(bot)); y++) {
          const ly = c.ly(y + 0.5), v = (ly - top) / Math.max(1, bot - top);
          if (v < 0.5 && vnoise(lx / 2.6, ly / 2.2, seed + 16) > 0.36) { b.set(x, y, tone(P.moss, clamp(0.26 + v * 0.6 + (u > 0 ? 0.18 : 0), 0, 1), x, y, 0.35)); continue; }
          b.set(x, y, tone(P.earth, clamp(0.56 + v * 0.4 + (u > 0.2 ? 0.08 : 0), 0, 1), x, y, 0.35));
        }
      }
      // the roots: thick where they leave the flare, tapering as they go in
      // (the thick ones lit along their tops like the trunk they flare from)
      roots.forEach((rt, i) => limb(c, rt.pts, rt.w, i < 2 ? 2 : 1, seed + 40 + i * 13, i >= 2, 0.9));
      // thin roots tracking on down the joints from where the thick ones go in, and along the crack
      roots.forEach((rt, i) => {
        const [ex, ey] = rt.pts[rt.pts.length - 1]!;
        const len = i < 2 ? 10 + 10 * hash1(30 + i, ks) : 6;
        for (let k = 0; k < len; k += 0.5 / d) {
          const ly = ey + (i < 2 ? k : 0.3 * k);
          const lx = i < 2 ? jointX(rt.side, ly) + (k > len * 0.5 ? rt.side * 0.6 : 0) : ex + k;
          b.set(Math.round(c.X(lx + (i < 2 ? -rt.side : 0))), Math.round(c.Y(ly)), k < len * 0.4 ? BARK[3]! : BARK[4]!);
        }
      });
      if (d >= 0.5) for (let k = 0; k < 7; k++) grass(c, (hash1(k, seed + 17) - 0.5) * sw * 1.8, -0.5 + hash1(k, seed + 18) * 2, 3 + 6 * hash1(k, seed + 19), (hash1(k, seed + 20) - 0.5) * 1.2, (hash1(k, seed + 21) - 0.45) * 1.4, hash1(k, seed + 22));
    }
    // the needle masses, collected first and painted after the wood (those hanging under a limb
    // before it): sizes vary threefold, each on a twig of its own
    const masses: Mass[] = [];
    const sizeK = [0.55, 1.35, 0.8, 1.6, 0.6, 1.1, 0.9, 1.45, 0.5, 1.2];
    let si = Math.floor(r() * sizeK.length);
    const nextSize = (): number => sizeK[(si++) % sizeK.length]! * (0.9 + 0.2 * r());
    const ps = great ? 0.4 : 1;
    // arms from the upper trunk: tapering, kinked, ending in a mass, a second one along the way
    const arms = great ? 3 + Math.floor(r() * 2) : 4 + Math.floor(r() * 2);
    const from = p.armsFrom ?? (great ? 0.38 : 0.66);
    for (let i = 0; i < arms; i++) {
      const u = from + (1 - from) * (i / Math.max(1, arms - 1));
      const [ax, ay] = at(u);
      // (a pine by a path: its lower arms grow only on the side it leans to, over the drop, so no
      // needles hang at head height over the path behind it)
      const side = i === arms - 1 || (!great && u < 0.8) ? dir : i % 2 ? -dir : dir;
      const len = H * (0.25 + 0.3 * r()) * (1 - 0.45 * u) * (side === dir ? 1.25 : 0.8) * (great ? 0.45 : 1);
      const rise = len * (0.08 + 0.16 * r());
      const kink = 0.35 + 0.3 * r();
      const ap: [number, number][] = [[ax, ay], [ax + side * len * kink, ay - rise * (0.2 + 0.5 * r())], [ax + side * len, ay - rise]];
      limb(c, ap, Math.max(1.6, tw(u) * 0.5), 1.3, seed + 60 + i, false, 0.9, [0.45]);
      const [ex, ey] = ap[2]!;
      const pr = H * 0.13 * ps * nextSize();
      masses.push({ x: ex + side * pr * 0.3, y: ey - pr * 0.35, r: pr, s: seed + 200 + i * 17, dark: great ? 0.12 : 0, stem: [ex - side * pr * 0.4, ey + 0.5], bounce: great ? 0.5 : 0.25, under: false });
      if (len > H * 0.16 * (great ? 0.5 : 1)) {
        const [mx2, my2] = along(ap, 0.55);
        const pr2 = H * 0.09 * ps * nextSize();
        masses.push({ x: mx2 + side * pr2 * 0.2, y: my2 - pr2 * 0.5 - 1, r: pr2, s: seed + 260 + i * 17, dark: great ? 0.12 : 0, stem: [mx2, my2], bounce: great ? 0.5 : 0.25, under: false });
      }
    }
    // the long arm: out over the water from a heavy root, tapering to twigs, kinked where it
    // broke and regrew, knots and a dead stub or two, shoots carrying masses of every size
    if (p.arm) {
      const [len, au] = p.arm;
      const [ax, ay] = at(au);
      const ap: [number, number][] = [[ax, ay]];
      let x = ax, y = ay;
      const segs = 7;
      for (let k = 1; k <= segs; k++) {
        const t = k / segs;
        // rising as it leaves, a dip at an old break, level, the tip drooping
        // elbows: each segment bends against the last, the way a limb regrows after each break
        // (round 3: sharper elbows, one hard drop where it broke and regrew)
        const slope = -0.16 + 0.4 * t * t + (t > 0.3 && t < 0.45 ? 0.2 : 0) + (k % 2 ? 1 : -1) * (0.11 + 0.13 * hash1(k, seed + 15)) + (hash1(k, seed + 13) - 0.5) * 0.1;
        const dx = (len / segs) * (0.8 + 0.4 * hash1(k, seed + 14));
        x += dir * dx; y += dx * slope;
        ap.push([x, y]);
      }
      // dead stubs where branches broke off (behind the masses)
      for (const t of [0.22 + 0.1 * r(), 0.52 + 0.1 * r()]) {
        const [sx, sy] = along(ap, t);
        deadStub(c, sx, sy - 1, -Math.PI / 2 + dir * (0.25 + 0.4 * r()), 8 + r() * 9, 2.6, seed + 70 + Math.round(t * 100));
      }
      // (round 3) a heavier broken limb near the trunk, snapped off short and splintered
      {
        const [sx, sy] = along(ap, 0.12 + 0.05 * hash1(1, seed + 78));
        deadStub(c, sx, sy + 1, Math.PI / 2 - dir * (0.5 + 0.3 * hash1(2, seed + 78)), 10 + hash1(3, seed + 78) * 6, 4.4, seed + 77);
      }
      // a fork near its middle: a second limb rising out of it, carrying masses of its own
      {
        const [fx, fy] = along(ap, 0.5 + 0.06 * r());
        const fl = len * (0.2 + 0.06 * r());
        const fp: [number, number][] = [[fx, fy], [fx + dir * fl * 0.45, fy - fl * 0.32], [fx + dir * fl, fy - fl * 0.42]];
        limb(c, fp, tw(au) * 0.42, 1.6, seed + 85, false, 0.9, [0.5]);
        const [qx, qy] = fp[2]!;
        const pr = H * 0.13 * ps * nextSize();
        masses.push({ x: qx + dir * pr * 0.3, y: qy - pr * 0.4, r: pr, s: seed + 350, dark: 0.12, stem: [qx, qy + 0.5], bounce: 0.8, under: false });
        const [mx, my] = along(fp, 0.5);
        const pr2 = H * 0.09 * ps * nextSize();
        masses.push({ x: mx - dir * pr2 * 0.2, y: my - pr2 * 0.55, r: pr2, s: seed + 360, dark: 0.12, stem: [mx, my], bounce: 0.8, under: false });
      }
      // shoots: up and out from the arm, a few hanging down under it
      // (the outer third, the arm's "hand", carries the biggest masses, some hung under it: in the
      // catch they are the top right corner's frame)
      const shoots: [number, boolean, number][] = [[0.18, false, 0.9], [0.33, false, 1], [0.46, true, 0.8], [0.6, false, 1.05], [0.7, true, 1.15], [0.79, false, 1.2], [0.86, true, 1.35], [0.95, false, 1]];
      const unders: Mass[] = [];
      shoots.forEach(([t0, down, big], k) => {
        const [sx, sy] = along(ap, t0 + (r() - 0.5) * 0.04);
        const sl = H * (down ? 0.03 + 0.045 * t0 : 0.025 + 0.03 * r());
        const ang = down ? 0.45 + 0.3 * r() : -(0.5 + 0.7 * r());
        const tx = sx + dir * Math.cos(ang) * sl, ty = sy + Math.sin(ang) * sl;
        limb(c, [[sx, sy], [(sx + tx) / 2 + dir * 1, (sy + ty) / 2 - (down ? 0 : 1.5)], [tx, ty]], Math.max(1.6, 3.2 * (1 - t0 * 0.5)), 1.2, seed + 90 + k, false, 0.8);
        // (round 3) twigs fork: a second, thinner twig from the shoot's middle
        {
          const fx = (sx + tx) / 2 + dir * 1, fy = (sy + ty) / 2 - (down ? 0 : 1.5);
          const fa = ang + (k % 2 ? 0.55 : -0.5);
          limb(c, [[fx, fy], [fx + dir * Math.cos(fa) * sl * 0.55, fy + Math.sin(fa) * sl * 0.55]], 1.3, 1, seed + 120 + k, false, 0.8);
        }
        const pr = H * (down ? 0.085 : 0.1 + 0.04 * t0) * ps * nextSize() * big;
        (down ? unders : masses).push({ x: tx + dir * pr * 0.25, y: ty - pr * (down ? 0.05 : 0.4), r: pr, s: seed + 300 + k * 23, dark: down ? 0.22 : 0.12, stem: [tx, ty + 0.5], bounce: 1, under: down });
      });
      // the masses hanging under the arm go behind it
      for (const m of unders) needlePad(c, m.x, m.y, m.r * 2.7, m.r * 0.85, m.s, m.dark, { stem: m.stem, bounce: m.bounce });
      // the arm itself, from the trunk's girth down to a twig, knots along it
      // (round 3: thick where it leaves the trunk, thinning fast then slowly, so it never reads
      // as a tube; knots swell at the old breaks)
      // (round 4, the critic: still "a constant-width tube" where the catch sees its outer half) it
      // thins steadily along its whole length, still a branch, not a twig, where its hand begins
      limb(c, ap, tw(au) * 1.25, 2.6, seed + 80, false, 0.95, [0.18, 0.41, 0.66]);
      // its tip turns up into the last mass
      const [tx, ty] = ap[segs]!;
      const prT = H * 0.14 * ps * nextSize();
      masses.push({ x: tx + dir * prT * 0.5, y: ty - prT * 0.45, r: prT, s: seed + 400, dark: 0.12, stem: [tx, ty], bounce: 1, under: false });
    }
    const [tx, ty] = pts[16]!;
    const prTop = H * 0.15 * ps * nextSize();
    masses.push({ x: tx + dir * prTop * 0.2, y: ty - prTop * 0.3, r: prTop, s: seed + 500, dark: great ? 0.12 : 0, stem: [tx, ty + 1], bounce: 0.3, under: false });
    // from the lowest up: each upper layer's dark underside over the one below
    masses.sort((a, q) => q.y - a.y);
    for (const m of masses) {
      const wk = 2.6 + hash1(m.s, seed + 22) * 0.9;
      needlePad(c, m.x, m.y, m.r * wk, m.r * (0.82 + 0.25 * hash1(m.s, seed + 23)), m.s, m.dark, { stem: m.stem, bounce: m.bounce });
    }
    void bayer4;
  },
});

export interface BambooP {
  /** Width of the grove and the tallest culm, px; anchor at the ground at its left end. */
  w: number;
  h: number;
  frame?: number;
  /** Total frame count for smooth sinusoidal breeze loop (default 4). */
  frames?: number;
}

/** A bamboo grove: culms with nodes, leaning a little, leaf sprays at the top that sway. */
export const bamboo = definePainter<BambooP>("op.bamboo", {
  bounds(p) {
    return [-p.h * 0.3, -p.h - 24, p.w + p.h * 0.3, 18];
  },
  paint(c, p) {
    const b = c.buf, d = c.d, seed = c.seed;
    const f = p.frame ?? 0;
    const totalF = p.frames ?? 4;
    const n = Math.max(5, Math.round(p.w / 6.5));
    const culms: { x0: number; hh: number; lean: number; i: number; depth: number; w: number }[] = [];
    for (let i = 0; i < n; i++) {
      const x0 = ((i + 0.25 + 0.5 * hash1(i, seed)) / n) * p.w;
      const depth = hash1(i, seed + 3); // 0 far/dark .. 1 near/lit
      const hh = p.h * (0.54 + 0.46 * hash1(i, seed + 1));
      const lean = (hash1(i, seed + 2) - 0.5) * 0.14;
      const w = Math.max(3.0, hh * (0.019 + 0.008 * depth));
      culms.push({ x0, hh, lean, i, depth, w });
    }
    // Paint far/darker culms first, front/sunlit culms on top
    culms.sort((a, q) => a.depth - q.depth);

    const leaf = (bx: number, by: number, a: number, len: number, col: number, col2: number, edge: number): void => {
      const ca = Math.cos(a), sa = Math.sin(a);
      for (let s = 0; s < len; s += 0.5 / d) {
        const t = s / len;
        const lx = bx + sa * s;
        const ly = by - ca * s * 0.42 + t * t * len * 0.58;
        const X = Math.round(c.X(lx)), Y = Math.round(c.Y(ly));
        b.set(X, Y, t > 0.72 ? col2 : col);
        if (t > 0.12 && t < 0.82) b.set(X, Y + 1, t > 0.55 ? edge : col2);
        if (d >= 0.8 && t > 0.22 && t < 0.58) b.set(X, Y + 2, edge);
      }
    };

    // 1. Back shadowy foliage clusters behind the main culms for rich forest depth
    for (const q of culms) {
      if (q.depth >= 0.55) continue;
      const ph = (f / totalF) * Math.PI * 2 + q.x0 / 32;
      const sway = Math.sin(ph) * Math.min(7.2, q.hh / 44);
      for (let k = 0; k < 6; k++) {
        const at = q.hh * (0.42 + 0.56 * hash1(k, seed + q.i * 7 + 91));
        const u = at / q.hh;
        const bx = q.x0 + q.lean * at + sway * u * u;
        const side = hash1(k + 9, seed + q.i + 3) < 0.5 ? -1 : 1;
        for (let l = 0; l < 6; l++) {
          const len = 14 + 16 * hash1(l, seed + q.i * 31 + k + 5);
          const a = side * (0.55 + 1.05 * hash1(l + 3, seed + q.i + k)) + sway * 0.075;
          leaf(bx, -at, a, len, P.pine[3]!, P.pine[4]!, P.pine[5]!);
        }
      }
    }

    // 2. Culms: shaded pine-emerald back stalks & natural weathered olive-bamboo front stalks with dark pixel contours
    for (const q of culms) {
      const ph = (f / totalF) * Math.PI * 2 + q.x0 / 30;
      const sway = Math.sin(ph) * Math.min(7.5, q.hh / 42);
      const back = q.depth < 0.42;
      const mid = !back && q.depth < 0.74;
      const baseH = q.hh;
      const nodePitch = 22 + 10 * hash1(q.i, seed + 19);
      for (let s = -4; s < baseH; s += 0.5 / d) {
        const u = clamp(s / baseH, 0, 1);
        // Taper gently upward, subtle basal flare near roots
        const sw = q.w * (1 - 0.24 * u) * (s < 16 ? 1 + 0.18 * (1 - clamp(s / 16, 0, 1)) : 1);
        const cx = q.x0 + q.lean * Math.max(0, s) + sway * u * u;
        // Internodes are slightly shorter near the ground like real bamboo
        const nodeCoord = (s + 4 + 3 * Math.sqrt(Math.max(0, s + 4))) / nodePitch;
        const nf = nodeCoord - Math.floor(nodeCoord);
        const isNodeDark = nf < 0.075 && s > 6;
        const isNodeLip = nf >= 0.075 && nf < 0.14 && s > 6;
        const nodeSwell = isNodeDark || isNodeLip ? 0.65 : 0;
        const hw = sw * 0.5 + nodeSwell;
        const baseShade = s < 26 ? (1 - clamp((s + 4) / 30, 0, 1)) * 0.26 : 0;

        for (let o = -hw; o <= hw; o += 0.5 / d) {
          const qq = (o + hw) / Math.max(0.5, 2 * hw);
          const X = Math.round(c.X(cx + o)), Y = Math.round(c.Y(-s));
          // Crisp dark pixel-art contour matching palace & watchtower linework
          if (qq < 0.13 || qq > 0.87) {
            b.set(X, Y, back ? P.pine[5]! : P.ink[1]!);
            continue;
          }
          if (isNodeDark) {
            b.set(X, Y, P.pine[5]!);
            continue;
          }
          if (isNodeLip) {
            b.set(X, Y, back ? P.pine[2]! : qq < 0.45 ? P.bamboo[2]! : P.moss[5]!);
            continue;
          }
          // Subtle basal root sheath darkening near ground
          if (s < 9 && vnoise(cx / 3, s / 2.5, seed + q.i) > 0.42) {
            b.set(X, Y, qq < 0.4 ? P.earth[4]! : P.umber[4]!);
            continue;
          }
          const speck = d >= 0.6 && vnoise((cx + o) / 3.5, s / 9, seed + q.i * 11) > 0.72 ? 0.14 : 0;
          if (back) {
            const pt = clamp((qq < 0.34 ? 0.34 : qq < 0.70 ? 0.56 : 0.82) + baseShade + speck, 0.25, 0.98);
            b.set(X, Y, tone(P.pine, pt, X, Y, 0.22));
          } else if (mid) {
            const mt = clamp((qq < 0.28 ? 0.42 : qq < 0.68 ? 0.62 : 0.84) + baseShade + speck, 0.30, 0.96);
            b.set(X, Y, qq > 0.74 ? tone(P.pine, clamp(mt - 0.15, 0.3, 0.95), X, Y, 0.22) : tone(P.moss, mt, X, Y, 0.22));
          } else {
            // Front sunlit culm: natural olive-bamboo lit west face turning into deep pine shade east
            if (qq > 0.74) {
              b.set(X, Y, tone(P.pine, clamp(0.48 + baseShade + speck, 0.35, 0.95), X, Y, 0.22));
            } else if (qq > 0.48) {
              b.set(X, Y, tone(P.moss, clamp(0.54 + baseShade + speck, 0.36, 0.92), X, Y, 0.22));
            } else {
              const bt = clamp((qq < 0.28 ? 0.36 : 0.58) + baseShade + speck, 0.28, 0.96);
              b.set(X, Y, tone(P.bamboo, bt, X, Y, 0.22));
            }
          }
        }
      }

      // Layered drooping bamboo leaf sprays & fine twigs from upper nodes
      const sprayN = back ? 6 : 9;
      for (let k = 0; k < sprayN; k++) {
        const at = baseH * (0.40 + 0.58 * hash1(k, seed + q.i * 7));
        const u = at / baseH;
        const bx = q.x0 + q.lean * at + sway * u * u;
        const side = hash1(k + 9, seed + q.i) < 0.5 ? -1 : 1;
        // Short woody twig offshoot
        for (let ts = 0; ts < 7; ts += 0.5 / d) {
          b.set(Math.round(c.X(bx + side * ts * 0.85)), Math.round(c.Y(-at - ts * 0.35)), P.pine[5]!);
        }
        const tx = bx + side * 5.5, ty = -at - 2.2;
        for (let l = 0; l < 7; l++) {
          const len = 12 + 17 * hash1(l, seed + q.i * 31 + k);
          const a = side * (0.55 + 1.15 * hash1(l + 3, seed + q.i + k)) + sway * 0.085;
          const lit = !back && hash1(l + 5, seed + q.i * 3 + k) < (mid ? 0.26 : 0.44);
          if (back) {
            leaf(tx, ty, a, len, P.pine[3]!, P.pine[4]!, P.pine[5]!);
          } else if (lit) {
            leaf(tx, ty, a, len, P.bamboo[2]!, P.moss[4]!, P.pine[4]!);
          } else {
            leaf(tx, ty, a, len, P.moss[5]!, P.pine[3]!, P.pine[5]!);
          }
        }
      }
    }

    // 3. Round 73 (W-HUNT-73-08): Crisp grounded low mossy stone cobbles & dark humus bed tucked tight to the walk line
    // (replaces the old drooping grey-green smudged oval pillow hanging over the Ink Palace flagstone sidewalk!)
    const padL = -8, padR = p.w + 8;
    const cobbles = Math.max(4, Math.round((padR - padL) / 14));
    for (let ci = 0; ci < cobbles; ci++) {
      const cx0 = padL + (ci / cobbles) * (padR - padL) + (hash1(ci, seed + 701) - 0.5) * 4;
      const cw = 9 + hash1(ci, seed + 702) * 8;
      const ch = 4 + hash1(ci, seed + 703) * 4.5;
      const rx0 = Math.max(b.ox, Math.floor(c.X(cx0 - cw * 0.55)));
      const rx1 = Math.min(b.x1, Math.ceil(c.X(cx0 + cw * 0.55)));
      const ry0 = Math.max(b.oy, Math.floor(c.Y(-ch - 1)));
      const ry1 = Math.min(b.y1, Math.ceil(c.Y(2.2)));
      for (let x = rx0; x < rx1; x++) {
        const lx = LX(c, x);
        const u = (lx - cx0) / (cw * 0.52);
        if (Math.abs(u) > 1) continue;
        const arch = Math.sqrt(Math.max(0, 1 - u * u));
        const topC = -ch * arch + (vnoise1(lx / 3.2, seed + 704 + ci) - 0.5) * 1.4;
        const botC = 1.6 + 0.8 * arch;
        for (let y = ry0; y < ry1; y++) {
          const ly = LY(c, y);
          if (ly < topC || ly > botC) continue;
          const v = (ly - topC) / Math.max(1, botC - topC);
          if (botC - ly < 1.0) { b.set(x, y, P.karst[8]!); continue; }
          if (v < 0.34 && vnoise(lx / 3.5, ly / 3, seed + 705 + ci) > 0.36) {
            b.set(x, y, v < 0.16 && u < 0.2 ? P.moss[4]! : P.pine[3]!);
          } else {
            const kt = clamp(0.36 + v * 0.42 + u * 0.16 + (vnoise(lx / 2.8, ly / 2.8, seed + 706) - 0.5) * 0.14, 0.24, 0.88);
            b.set(x, y, tone(P.karst, kt, x, y, 0.14));
          }
        }
      }
    }
    // Low arched cliff ferns & crisp grass blades sprouting between the bamboo culm feet
    if (d >= 0.4) {
      const nf = Math.max(9, Math.round(p.w / 5.5));
      for (let i = 0; i < nf; i++) {
        const fx = -5 + ((i + hash1(i, seed + 720)) / nf) * (p.w + 10);
        const side = hash1(i, seed + 721) < 0.5 ? -1 : 1;
        const flen = 8 + 11 * hash1(i, seed + 722);
        const fa = side * (0.4 + 0.85 * hash1(i, seed + 723));
        leaf(fx, -2.5 - 3.5 * hash1(i, seed + 724), fa, flen, hash1(i, seed + 725) < 0.35 ? P.moss[4]! : P.pine[2]!, P.pine[4]!, P.pine[5]!);
      }
    }
  },
});

export interface TerraceP {
  /** Length of the terrace and depth of its retaining face, px; anchor at its west end, walk line. */
  w: number;
  depth: number;
}

/**
 * The viewing terrace (round 3): a paved platform on a retaining wall of cut stone, built into the
 * rock it stands on, not pasted on it. The rock under the wall is a run of limestone blocks at
 * different heights (higher at the ends, where the road's rock rises to meet it); the wall comes
 * down onto each block's top on a footing course of bigger stones, so its foot steps with the rock;
 * at both ends the rock rises in front of the wall's end courses. Ashlar in courses of their own
 * heights, each stone its own length and tone, lit along its top, a shadow joint under it; rain
 * stains running down from the coping's drips; moss only where water sits (the joints near the foot
 * and under the coping); rubble, soil, moss and grass where masonry meets rock.
 */
export const terrace = definePainter<TerraceP>("op.terrace", {
  bounds(p) {
    return [-30, -4, p.w + 60, p.depth + 46];
  },
  paint(c, p) {
    const b = c.buf, d = c.d, seed = c.seed;
    const W = p.w, D = p.depth;
    const r = rng(seed + 9);
    // the rock under it: blocks of their own widths, their tops stepping (deepest in the middle)
    const rocks: LimeChunk[] = [];
    {
      let x = -24;
      let i = 0;
      while (x < W + 52) {
        const bw = 60 + r() * 110;
        const mid = clamp(1 - Math.abs((x + bw / 2) / W - 0.5) * 2, 0, 1);
        const top = 14 + (D - 22) * Math.pow(mid, 0.7) * (0.75 + 0.3 * r());
        rocks.push({ x0: x, x1: Math.min(W + 56, x + bw), top, foot: Math.min(D + 34, top + 44 + r() * 24), tilt: (r() - 0.5) * 0.06, z: 0.62 + 0.20 * r(), cap: r() < 0.65 ? 2.5 : 0, shade: 0.16, seed: seed + 40 + i * 7 });
        x += bw - 2;
        i++;
      }
    }
    const footAt = (lx: number): number => {
      let y = D + 40;
      for (const q of rocks) if (lx >= q.x0 && lx <= q.x1) y = Math.min(y, chunkTop(q, lx));
      return y;
    };
    // Round 75 (W-HUNT-75-04 #2): Replace smooth grey toothpaste footing aprons with chiseled, horizontally
    // stratified cool-slate limestone bedrock courses (diagonal cleavage cracks + horizontal bedding seams,
    // ZERO smooth grey paste blobs, ZERO 4x4 Bayer!), extending east to W+52 to seal the 129.5 H sky hole!
    {
      const fx0 = Math.max(b.ox, Math.floor(c.X(-26))), fx1 = Math.min(b.x1, Math.ceil(c.X(W + 54)));
      for (let x = fx0; x < fx1; x++) {
        const lx = LX(c, x);
        const topF = footAt(lx) - 1;
        const env = clamp(Math.min((lx + 26) / 14, (W + 54 - lx) / 14), 0, 1);
        const stepOff = Math.floor(lx / 18) * 18;
        const teeth = (10 + 10 * hash1(stepOff, seed + 51) + 5 * vnoise1(lx / 6, seed + 52)) * Math.pow(env, 0.60);
        const botF = topF + teeth;
        const y0 = Math.max(b.oy, Math.floor(c.Y(topF))), y1 = Math.min(b.y1, Math.ceil(c.Y(botF)));
        for (let y = y0; y < y1; y++) {
          const ly = LY(c, y);
          if (ly < topF || ly > botF) continue;
          const v = (ly - topF) / Math.max(1, botF - topF);
          // Round 82 (W-HUNT-82-04): Natural horizontal limestone bedding planes & irregular vertical rock joints
          // (replaces repeating `((lx - ly * 0.55) % 27)` diagonal dashed wedges under op.terrace!)
          const bedY = ly + (vnoise1(lx / 14, seed + 54) - 0.5) * 3.2;
          const strata = ((bedY % 9) + 9) % 9;
          const joint = vnoise(lx / 11, bedY / 26, seed + 55) > 0.76 && strata > 1.8;
          const n1 = vnoise(lx / 5.5, ly / 4.2, seed + 53);
          if (v < 0.16 && n1 > 0.52) {
            b.set(x, y, n1 > 0.70 ? P.moss[4]! : P.pine[3]!);
          } else if (strata < 1.15 || joint) {
            b.set(x, y, P.karst[8]!);
          } else {
            let kt = 0.28 + (strata < 2.8 ? -0.10 : strata > 7.2 ? 0.14 : 0) + v * 0.30 + (n1 - 0.5) * 0.22;
            if (v > 0.85) kt += 0.14;
            b.set(x, y, tone(P.karst, clamp(kt, 0.18, 0.88), x, y, 0));
          }
        }
      }
    }
    // the courses: their own heights, top down from the coping
    const courses: number[] = [10];
    while (courses[courses.length - 1]! < D + 40) courses.push(courses[courses.length - 1]! + 10 + Math.floor(r() * 7));
    const scupperX = W * 0.62;
    const X0 = Math.max(b.ox, Math.floor(c.X(-20))), X1 = Math.min(b.x1, Math.ceil(c.X(W + 52)));
    for (let x = X0; x < X1; x++) {
      const lx = LX(c, x);
      const foot = footAt(lx) - 0.5;
      for (let y = Math.max(b.oy, Math.floor(c.Y(-2))); y < Math.min(b.y1, Math.ceil(c.Y(foot))); y++) {
        const ly = LY(c, y);
        if (ly > foot) continue;
        // the wall's ends: built into the rock, each course stopping at its own place (extended east to W+48 to seal 129.5 H gap!)
        const ci = courses.findIndex((v) => v > ly) - 1;
        const endL = -14 + (ci >= 0 ? 9 * hash1(ci, seed + 6) : -6), endR = W + 48 - (ci >= 0 ? 7 * hash1(ci, seed + 7) : -6);
        if (lx < endL || lx > endR) continue;
        if (ly < 1.3 / d) { b.set(x, y, P.karst[1]!); continue; }
        // the coping: cool weathered slate-limestone slabs (zero warm tan clash!)
        if (ly < 7) {
          const k = Math.floor((lx + 3) / 34 + hash1(Math.floor((lx + 3) / 34), seed + 2) * 0.3);
          const joint = ((lx + 3) % 34 + 34) % 34 < 1.1 / d;
          b.set(x, y, joint ? P.karst[7]! : tone(P.karst, ly < 3 ? 0.16 : 0.34 + 0.1 * hash1(k, seed), x, y, 0));
          continue;
        }
        if (ly < 10) { b.set(x, y, ly < 8.2 ? P.karst[8]! : P.karst[7]!); continue; }
        const c0 = courses[Math.max(0, ci)]!, c1 = courses[Math.max(0, ci) + 1] ?? c0 + 14;
        const ch = c1 - c0, sy = ly - c0;
        // a footing course of bigger, rougher stones just above the rock
        const footing = foot - ly < 12;
        // the stones in this course: lengths of their own, the joints staggered course to course
        const len = footing ? 46 : 26 + 30 * hash1(ci, seed + 3);
        const off = hash1(ci, seed + 4) * len;
        const si = Math.floor((lx + off) / len + (vnoise1(lx / 40 + ci, seed + 5) - 0.5) * 0.4);
        const sl = len * (0.75 + 0.5 * hash(si, ci, seed + 8));
        const sx = ((lx + off) - si * len) / Math.max(1, sl);
        const dc = Math.max(d, 0.35);
        const vj = sx < 1.1 / (len * dc) || sx > 1;
        const hj = sy < 1.1 / dc;
        const sk = hash(si, ci, seed + 10);
        let t = 0.36 + 0.24 * sk + clamp(ly / D, 0, 1) * 0.16 + (footing ? 0.10 : 0);
        if (hj || vj) t = 0.94;
        else if (sy < 2.2) t -= 0.17;
        else if (sy > ch - 2.2) t += 0.14;
        // a chipped corner on the odd stone; weathered limestone pitting & streaks
        if (!hj && !vj && sk > 0.82 && sy < 3.2 && sx < 0.09) t = 0.94;
        if (!hj && !vj) t += (vnoise(lx / 4.2, ly / 3.5, seed + 17) - 0.5) * 0.16;
        if (vnoise(lx / 2.6, ly / 24, seed + 11) > 0.68) t += 0.12;
        // the ends of the wall turn away from the light: the west end lit, the east in shade
        if (lx < endL + 3) t -= 0.10;
        if (lx > endR - 4) t += 0.22;
        // rain stains down from the coping's drips (a few, thinning as they run)
        const dx = Math.floor(lx / 23);
        if (hash1(dx, seed + 12) < 0.3 && Math.abs(lx - (dx * 23 + 11 + 6 * hash1(dx, seed + 13))) < 1.2 * (1 - (ly - 10) / (D * (0.4 + 0.5 * hash1(dx, seed + 14))))) t += 0.14;
        // organic damp seepage & mossy drip below the carved terrace scupper (no rigid white line)
        if (ly >= 16) {
          const drift = (vnoise1(ly / 15, seed + 18) - 0.5) * 3.2;
          const sd = Math.abs(lx - (scupperX + 0.5 + drift));
          const sLen = Math.max(24, (foot - 16) * 0.80);
          const sv = (ly - 16) / sLen;
          if (sv < 1) {
            const sw = (4.4 - sv * 2.2) * (0.76 + 0.48 * vnoise1(ly / 9, seed + 19));
            if (sd < sw) {
              const wet = (1 - sd / sw) * (1 - sv * 0.72);
              t += 0.24 * wet;
              if ((hj || vj || (sv < 0.24 && wet > 0.48)) && vnoise(lx / 3.4, ly / 3.4, seed + 20) > 0.42) {
                b.set(x, y, wet > 0.55 ? P.pine[4]! : P.moss[5]!);
                continue;
              }
            }
          }
        }
        // moss where water sits: in the joints near the foot, and along the joint under the coping
        const nearFoot = foot - ly < 20 + 10 * vnoise1(lx / 21, seed + 15);
        if ((hj || vj) && (nearFoot || ci === 0) && vnoise(lx / 5, ly / 3, seed + 16) > (nearFoot ? 0.36 : 0.58)) { b.set(x, y, nearFoot ? P.pine[3]! : P.moss[5]!); continue; }
        // Round 74 (W-HUNT-74-05 #2): Unified cool weathered slate-limestone ashlar with crisp solid 1px mortar seams (ZERO 4x4 black Bayer mortar squares!)
        if (hj || vj) {
          b.set(x, y, P.karst[8]!);
          continue;
        }
        b.set(x, y, tone(P.karst, clamp(t, 0.16, 0.88), x, y, 0));
      }
    }
    // where masonry meets rock: a wedge of rubble and soil along the foot, moss and grass on it
    for (let lx = -16; lx < W + 16; lx += 1.6 + r() * 3) {
      const f = footAt(lx);
      if (f > D + 39) continue;
      const R = 1 + r() * 2.6;
      const py = f - R * 0.5;
      for (let oy = -R; oy <= 0.6; oy += 0.5) for (let ox = -R * 1.3; ox <= R * 1.3; ox += 0.5) {
        if ((ox / (R * 1.3)) ** 2 + (oy / R) ** 2 > 1) continue;
        const lit = (-0.62 * ox - 0.78 * oy) / R;
        dot(c, lx + ox, py + oy, oy > 0 ? P.earth[5]! : lit > 0.45 ? P.karst[3]! : lit > -0.2 ? P.karst[5]! : P.karst[7]!);
      }
      if (r() < 0.4 && d >= 0.3) for (let k = 0; k < 3; k++) grass(c, lx + (r() - 0.5) * 4, f + 0.5, 3 + r() * 6, (r() - 0.5) * 1.1, (r() - 0.4) * 1.2, r());
    }
    // Round 75 (W-HUNT-75-04 #2): Stratified cool-slate karst shoulder haunches sealing both terrace ends cleanly
    // (extended east to W+56 to eliminate the 18x14px cyan sky hole under 129.5 H plank; zero floating dark-green blobs!)
    for (const [ex0, ex1, sideSeed] of [[-28, -6, seed + 30], [W + 18, W + 56, seed + 31]] as const) {
      const rx0 = Math.max(b.ox, Math.floor(c.X(ex0))), rx1 = Math.min(b.x1, Math.ceil(c.X(ex1)));
      const span = Math.max(1, ex1 - ex0);
      for (let x = rx0; x < rx1; x++) {
        const lx = LX(c, x);
        const u = clamp((lx - ex0) / span, 0, 1);
        const inner = ex0 < 0 ? u : 1 - u;
        const topE = 8 + (1 - inner) * 6 + (vnoise1(lx / 8, sideSeed) - 0.5) * 3;
        const botE = topE + (16 + 16 * inner) * (0.68 + 0.32 * vnoise1(lx / 11, sideSeed + 2));
        const y0 = Math.max(b.oy, Math.floor(c.Y(topE))), y1 = Math.min(b.y1, Math.ceil(c.Y(botE)));
        for (let y = y0; y < y1; y++) {
          const ly = LY(c, y);
          if (ly < topE || ly > botE) continue;
          const v = (ly - topE) / Math.max(1, botE - topE);
          const strata = ((ly + lx * 0.14) % 8 + 8) % 8;
          const n1 = vnoise(lx / 5.5, ly / 4.5, sideSeed + 3);
          if (strata < 1.1) {
            b.set(x, y, P.karst[8]!);
          } else {
            b.set(x, y, tone(P.karst, clamp(0.30 + v * 0.36 + (strata < 2.6 ? -0.09 : 0) + (n1 - 0.5) * 0.20, 0.18, 0.86), x, y, 0));
          }
        }
      }
    }
    for (const [ex, dir] of [[-6, 1], [W + 2, -1]] as const) {
      for (let k = 0; k < 5; k++) {
        const gx = ex + dir * r() * 5;
        if (d >= 0.3) grass(c, gx, 8 + r() * 10, 3 + r() * 6, dir * (0.2 + 0.4 * r()), dir * 0.5, r());
      }
    }
    // carved weathered limestone drainage scupper seated flush below the coping overhang (replaces
    // the old pasted grey block + 1px pure-white vertical line that read as a wall seam at 2K)
    {
      const scX0 = Math.max(b.ox, Math.floor(c.X(scupperX - 5.5)));
      const scX1 = Math.min(b.x1, Math.ceil(c.X(scupperX + 6.5)));
      const scY0 = Math.max(b.oy, Math.floor(c.Y(10.0)));
      const scY1 = Math.min(b.y1, Math.ceil(c.Y(19.2)));
      for (let y2 = scY0; y2 < scY1; y2++) {
        const ly = LY(c, y2);
        for (let x2 = scX0; x2 < scX1; x2++) {
          const lx = LX(c, x2);
          if (ly > footAt(lx) - 0.5) continue;
          const dx = lx - (scupperX + 0.5);
          // subtle cast shadow tucked directly under the projecting stone sill
          if (ly >= 17.2) {
            if (lx >= scupperX - 4.2 && lx <= scupperX + 6.2 && ly < 18.8) b.set(x2, y2, P.karst[8]!);
            continue;
          }
          if (lx < scupperX - 5.2 || lx > scupperX + 6.2 || ly < 10.0) continue;
          // dark mortar bed tucked cleanly beneath the coping overhang
          if (ly < 10.8) {
            b.set(x2, y2, P.stone[6]!);
            continue;
          }
          // recessed dark weep-hole throat in the middle of the carved block
          if (ly >= 12.2 && ly < 15.4 && dx >= -2.6 && dx <= 2.6) {
            b.set(x2, y2, ly < 14.1 ? P.karst[8]! : P.karst[7]!);
            continue;
          }
          // moss tuck clinging to the damp lower corners of the scupper sill
          if (ly >= 15.4 && ly < 16.8 && Math.abs(dx) >= 1.6 && Math.abs(dx) <= 3.4 && vnoise(lx / 2.2, ly / 2.2, seed + 21) > 0.54) {
            b.set(x2, y2, P.pine[4]!);
            continue;
          }
          // weathered limestone surround matched to the retaining-wall stone register
          let st = 0.50 + (dx / 6) * 0.15 + (vnoise(lx / 3.2, ly / 3.2, seed + 22) - 0.5) * 0.12;
          if (ly < 12.0) st -= 0.10;
          else if (ly >= 15.4 && ly < 16.3) st -= 0.08;
          else if (ly >= 16.3) st += 0.22;
          if (dx > 4.4) st += 0.18;
          b.set(x2, y2, tone(P.stone, clamp(st, 0.28, 0.92), x2, y2, 0.18));
        }
      }
    }
    contact(c, -20, W + 20, 0);
  },
});
