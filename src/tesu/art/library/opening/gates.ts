// Gate Road's vermilion gates, SIDE-ON (round 7, the architecture lane). Dex: "no front view 2
// pillars for the toriis, rework them". The camera looks along the land from the side and the road
// runs across the frame, so a gate standing across the road is seen in profile: its near pillar
// covers the far one (the far one shows as a darker sliver to the west of it, the gate turned a
// few degrees off true side-on), and every beam that runs across the road is seen end-on: its cut
// end facing us with its metal end plate, its lit west side trailing off behind it, the kasagi's
// ends swept up so its underside lifts at both ends of the cap.
//
// Built as a small solid model (round shafts with entasis, beams as sections swept across the road)
// drawn through a per-pixel depth test, so every part overlaps every other the way it would. The
// road runs at depth 0: everything nearer than that (the near pillar, its legs or braces, the near
// halves of the beams) is drawn again on the front plane by the piece placed with part "front", so
// she walks BEHIND the near pillar and in front of the far one.
//
// Torii (myōjin): round lacquered pillars on black sleeves, stone kamebara drums on a sunk plinth,
// the nuki's end with its wedge, a black daiwa ring under the shimaki, the black-capped kasagi with
// gold end plates. With `legs` (ryōbu, the first gate): each pillar braced fore and aft along the
// road by a shorter leg, tied to it at two heights and capped with a small roof: the side view's
// weight. Paifang: four posts in a row across the road held in stone clamps and braced fore and aft
// by raking struts, two lintels end-on, three hip-and-gable roofs seen from their gable ends (the
// middle one highest), bracket sets stepping out under the eaves, a ridge beast on each ridge.
// Weathered lacquer, not flat red: a lit stripe down the west of every shaft, the cap's shadow
// under it, rain streaks under the beams, sun-faded patches, chips to dark wood near the feet,
// moss and grass at the stones.
//
// Anchor: the ground at the gate's centre. Sizes in level-1 px of the play plane.

import { definePainter, type PaintCtx } from "../../painter.ts";
import { P } from "../../palette.ts";
import { clamp, hash, hash1, tone, vnoise, vnoise1 } from "../../raster.ts";

// (r023 -> Round 1 Palace Unification) Deep weathered Imperial Crimson lacquer matched to the Ink
// Palace & Watchtower: sunlit west bevel in #ca3220 (P.red[3]), body in #9c2217/#6c1610 (P.red[4..5]),
// core shade & contours turning into rich P.umber[3..5] (zero screaming neon orange-red!).
const LACQUER_AGE = 0.34;
/** Weathered imperial crimson pixel: deep oxblood body turning to dark umber in deep shadow. */
function crimsonPx(t: number, X: number, Y: number): number {
  const ct = clamp(t + LACQUER_AGE, 0.52, 1.35);
  if (ct > 1.02) return tone(P.umber, clamp(0.45 + (ct - 1.02) * 1.5, 0.35, 0.98), X, Y, 0.28);
  return tone(P.red, clamp(ct, 0.52, 1), X, Y, 0.28);
}
// (r023) a paifang's carved stone clamp plinth reach along the road
const BRACE_TOP = 0.22, BRACE_D = 0.095;

export interface GateP {
  kind?: "torii" | "paifang";
  /** Distance between the pillar centres across the road, px. */
  span: number;
  /** Height of the top of the kasagi's middle (or the middle roof's eave) above the ground, px. */
  h: number;
  /** Pillar diameter at the foot, px. */
  pw?: number;
  /** "front": only what stands nearer than the road (the near pillar and the near halves). */
  part?: "all" | "front";
  /** The plaque's glyph (the builder's data). The plaque hangs edge-on between the pillars now. */
  glyph?: string;
  /** How far off true side-on the gate is turned: the share of its depth that shows across (default 0.045-0.06 from its key). */
  turn?: number;
  /** A torii braced fore and aft by legs (ryōbu). */
  legs?: boolean;
  /**
   * A rope of paper lanterns strung along the road's middle from this gate to the next: [dx, dy]
   * to the next gate's foot (the tunnel's gates, tied together into one way through).
   */
  /** A rope of lanterns from this gate to the next gate's foot. */
  garland?: [number, number];
  /** Skip static garland inside op.gate so live swaying `op.gategarland` sprite replaces it cleanly (Round 27 P7). */
  noGarland?: boolean;
  /** Skip static hanging pillar lantern inside op.gate so live swaying `op.gatelife` sprite owns it with zero doubles (Round 39 P19). */
  noLantern?: boolean;
  /** Detail seed shared by the gate's two pieces (its x), so the front copy matches the play copy. */
  key?: number;
  /**
   * (round 7, the integration) The ground's slope west and east of the gate's foot, px down per px
   * east (the road climbs, so both are negative there): a ryōbu's legs and a paifang's struts stand
   * on the road where it is, not on the level of the gate's middle (they floated over the road on
   * the downhill side and sank into it on the uphill side). Default level.
   */
  /** Ground slope west & east of the gate's foot. */
  ground?: [number, number];
  /** Round 72 (W-HUNT-72-01): Suppressed when strict 0-deg flat-2D NB3 portal sprite owns the silhouette! */
  artReplaced?: boolean;
}

type Shade = (sx: number, sy: number, end: boolean, X: number, Y: number) => number;

/** A colour and a depth per pixel over a gate's box (clipped to the buffer being painted). */
class Depth {
  readonly X0: number;
  readonly Y0: number;
  readonly w: number;
  readonly h: number;
  readonly col: Uint8Array;
  readonly z: Float32Array;
  constructor(c: PaintCtx, x0: number, y0: number, x1: number, y1: number) {
    const X0 = Math.max(c.buf.ox, Math.floor(c.X(x0))), X1 = Math.min(c.buf.x1, Math.ceil(c.X(x1)));
    const Y0 = Math.max(c.buf.oy, Math.floor(c.Y(y0))), Y1 = Math.min(c.buf.y1, Math.ceil(c.Y(y1)));
    this.X0 = X0;
    this.Y0 = Y0;
    this.w = Math.max(0, X1 - X0);
    this.h = Math.max(0, Y1 - Y0);
    this.col = new Uint8Array(this.w * this.h);
    this.z = new Float32Array(this.w * this.h).fill(Infinity);
  }
  get empty(): boolean {
    return this.w === 0 || this.h === 0;
  }
  put(X: number, Y: number, z: number, col: number): void {
    const x = X - this.X0, y = Y - this.Y0;
    if (!col || x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x;
    if (z < this.z[i]!) {
      this.z[i] = z;
      this.col[i] = col;
    }
  }
  /** The nearest surface's depth at a buffer pixel (Infinity: nothing). */
  at(X: number, Y: number): number {
    const x = X - this.X0, y = Y - this.Y0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return Infinity;
    return this.z[y * this.w + x]!;
  }
  /** Writes the pixels whose nearest surface passes `keep(z, ly)` into the buffer. */
  out(c: PaintCtx, keep: (z: number, ly: number) => boolean): void {
    for (let y = 0; y < this.h; y++) {
      const ly = c.ly(this.Y0 + y + 0.5);
      for (let x = 0; x < this.w; x++) {
        const i = y * this.w + x;
        const col = this.col[i]!;
        if (col && keep(this.z[i]!, ly)) c.buf.set(this.X0 + x, this.Y0 + y, col);
      }
    }
  }
}

/** The side-on view: screen x = x + s * z (z across the road, negative toward the camera). */
interface View {
  c: PaintCtx;
  D: Depth;
  s: number;
}

/**
 * A round shaft standing at (x, z) on the ground at gy, H tall, radius r0 at the foot and r1 at the
 * top, its axis leaning `leanZ` across the road over its height. shade(u, a, k, X, Y) gets u 0
 * (west, lit) .. 1 across the shaft, a the height above the ground, k = a / H.
 */
function shaft(v: View, x: number, z: number, gy: number, H: number, r0: number, r1: number, leanZ: number, shade: (u: number, a: number, k: number, X: number, Y: number) => number): void {
  const { c, D, s } = v;
  const Ya = Math.max(D.Y0, Math.floor(c.Y(gy - H))), Yb = Math.min(D.Y0 + D.h, Math.ceil(c.Y(gy)));
  for (let Y = Ya; Y < Yb; Y++) {
    const a = gy - c.ly(Y + 0.5);
    if (a > H || a < 0) continue;
    const k = clamp(a / H, 0, 1);
    // entasis: the shaft swells a little a third of the way up, then tapers
    const r = (r0 + (r1 - r0) * k) * (1 + 0.035 * Math.sin(Math.min(1, k * 1.5) * Math.PI));
    const zc = z + leanZ * k;
    const xc = x + s * zc;
    const Xa = Math.max(D.X0, Math.floor(c.X(xc - r))), Xb = Math.min(D.X0 + D.w, Math.ceil(c.X(xc + r)));
    for (let X = Xa; X < Xb; X++) {
      const dx = (c.lx(X + 0.5) - xc) / r;
      if (dx < -1 || dx > 1) continue;
      D.put(X, Y, zc - r * Math.sqrt(1 - dx * dx), shade((dx + 1) / 2, a, k, X, Y));
    }
  }
}

/**
 * A section swept across the road from z1 (far) to z0 (near), its reference line at (x, yAt(z)):
 * the section's box [sx0, sx1] x [sy0, sy1] around it, shade(sx, sy, end) its colour (0: not in
 * it). The near end's face (end) is drawn last; the slices behind it show as the side trailing off.
 */
function sweep(v: View, x: number, z0: number, z1: number, yAt: (z: number) => number, box: [number, number, number, number], shade: Shade): void {
  const { c, D, s } = v;
  const n = Math.min(400, Math.ceil(Math.abs(s) * (z1 - z0) * c.d * 2) + 2);
  for (let i = 0; i <= n; i++) {
    const z = z1 - ((z1 - z0) * i) / n;
    const end = i === n;
    const xo = x + s * z, yo = yAt(z);
    const Xa = Math.max(D.X0, Math.floor(c.X(xo + box[0]))), Xb = Math.min(D.X0 + D.w, Math.ceil(c.X(xo + box[1])));
    const Ya = Math.max(D.Y0, Math.floor(c.Y(yo + box[2]))), Yb = Math.min(D.Y0 + D.h, Math.ceil(c.Y(yo + box[3])));
    for (let Y = Ya; Y < Yb; Y++) {
      const sy = c.ly(Y + 0.5) - yo;
      for (let X = Xa; X < Xb; X++) {
        const col = shade(c.lx(X + 0.5) - xo, sy, end, X, Y);
        if (col) D.put(X, Y, end ? z - 0.01 : z, col);
      }
    }
  }
}

/** A beam running ALONG the road (x) at depth z, from xa to xb, its top at y, th thick: seen from the side, its whole length. */
function bar(v: View, xa: number, xb: number, z: number, y: number, th: number, shade: (u: number, w: number, X: number, Y: number) => number): void {
  const { c, D, s } = v;
  const X0 = Math.max(D.X0, Math.floor(c.X(xa + s * z))), X1 = Math.min(D.X0 + D.w, Math.ceil(c.X(xb + s * z)));
  const Y0 = Math.max(D.Y0, Math.floor(c.Y(y))), Y1 = Math.min(D.Y0 + D.h, Math.ceil(c.Y(y + th)));
  for (let Y = Y0; Y < Y1; Y++) {
    const w = (c.ly(Y + 0.5) - y) / th;
    for (let X = X0; X < X1; X++) D.put(X, Y, z - th * 0.3, shade((c.lx(X + 0.5) - s * z - xa) / (xb - xa), w, X, Y));
  }
}

/** Lacquer on a round shaft lit from the west and high: a rim, the lit stripe, the core shadow, the road's bounce, the shade rim. */
function roundT(u: number): number {
  return u < 0.05 ? 0.1 : u < 0.15 ? -0.1 : u < 0.33 ? -0.26 : u < 0.5 ? -0.08 : u < 0.7 ? 0.08 : u < 0.87 ? 0.24 : u < 0.95 ? 0.14 : 0.36;
}

interface PillarO {
  /** Height of the black sleeve at the foot (0: none). */
  sleeve: number;
  seed: number;
  /** The far pillar: a step darker and flatter (further off, under the near one's shade). */
  far: boolean;
  /** Bands of cast shadow down the shaft: [top a, length] (under the cap, under the nuki). */
  shadows: [number, number][];
  /** Standing in water: dark wet to a hand's height, a bright line at the waterline. */
  wet?: boolean;
  small?: boolean;
}

/**
 * A lacquered pillar's pixel: vermilion above a black sleeve with a gold band, the beams' shadow
 * under them, rain streaks, a faded patch on the lit side, chips to dark wood near the foot.
 */
function pillarPx(c: PaintCtx, u: number, a: number, k: number, X: number, Y: number, o: PillarO): number {
  const rt = roundT(u) * (o.far ? 0.55 : 1);
  // Crisp dark pixel-art contour matching Ink Palace columns
  if (!o.small && (u < 0.05 || u > 0.95)) return P.umber[5]!;
  if (o.wet) {
    const wh = 4 + 2 * hash1(o.seed, 3);
    if (a < 0.7 / c.d) return P.cloud[2]!;
    if (a < wh) return crimsonPx(0.84 + rt * 0.4, X, Y);
  }
  const sleeve = a < o.sleeve;
  if (o.sleeve > 0 && Math.abs(a - o.sleeve) < 1.3 / c.d) return tone(P.bronze, u < 0.38 ? 0.24 : u < 0.78 ? 0.48 : 0.78, X, Y, 0.28);
  if (sleeve) {
    let t = 0.56 + rt * 0.85 + (o.far ? 0.14 : 0);
    // weathered stone dust & lichen flecks near the base
    if (!o.small && a < o.sleeve * 0.35 && vnoise(u * 7, a / 3, o.seed + 9) > 0.68) return tone(P.karst, 0.72, X, Y, 0.3);
    return tone(P.lacquer, clamp(t, 0.18, 1), X, Y, 0.28);
  }
  let t = 0.48 + rt + (o.far ? 0.20 : 0);
  // the beams' shadow falls on the shaft under them, the sun high and west: deeper cast overhang occlusion (Round 30 P10)
  for (const [top, len] of o.shadows) {
    const below = top - a;
    if (below > -0.5 && below < len * (0.50 + 0.52 * u)) t += below < len * 0.38 ? 0.36 : 0.25;
  }
  if (!o.small) {
    // subtle vertical timber grain & weathered lacquer seams
    const grain = (vnoise(u * 14, a / 22, o.seed + 2) - 0.5) * 0.10;
    t += grain;
    // rain streaks run down from the beams, darker where water runs most
    const st = vnoise(u * 9, a / 36, o.seed + 3);
    if (st > 0.66 && k > 0.20) t += 0.12 * (k - 0.20) / 0.80 + 0.06;
    // sun-weathered patina on lit side (muted, never bright orange)
    if (u > 0.10 && u < 0.38 && vnoise(u * 5, a / 16, o.seed + 4) > 0.72) t -= 0.06;
    // chips & bark-wear near the foot: dark weathered cedar showing through
    if (c.d >= 0.5 && a < o.sleeve + 46 && hash(Math.floor(u * 12), Math.floor(a / 2), o.seed + 5) < 0.04) {
      return tone(P.umber, clamp(0.68 + rt * 0.4, 0.4, 1), X, Y, 0.28);
    }
  }
  return crimsonPx(t, X, Y);
}

/**
 * A stone kamebara on a sunk plinth round a pillar's foot: the plinth a squared, chipped block
 * bedded in the path, the drum a rounded tortoise-back on it, lichen on its shoulder, moss up from
 * the ground, grass at its foot. (torii-1021, Dex: "make sure their legs and base are planted
 * properly") On a sloping road the plinth's top stays level and its foot follows the road (`ground`,
 * GateP.ground): deeper on the downhill side instead of floating over the road there, cut at the
 * road on the uphill side instead of hanging over its edge.
 */
function drum(v: View, x: number, z: number, gy: number, r: number, hh: number, seed: number, ground?: [number, number], gx0 = x, gOff = 0): void {
  const { c, D, s } = v;
  const xc = x + s * z;
  const d = c.d;
  // the plinth: a low squared block, its top edge lit, chipped corners, half in the path
  const pr = r * 1.22, ph = hh * 0.42;
  {
    const sink = Math.max(0, groundAt(ground, xc - pr - gx0) - gOff, groundAt(ground, xc + pr - gx0) - gOff);
    const Ya = Math.max(D.Y0, Math.floor(c.Y(gy - ph))), Yb = Math.min(D.Y0 + D.h, Math.ceil(c.Y(gy + 3 + sink)));
    const Xa = Math.max(D.X0, Math.floor(c.X(xc - pr))), Xb = Math.min(D.X0 + D.w, Math.ceil(c.X(xc + pr)));
    for (let Y = Ya; Y < Yb; Y++) for (let X = Xa; X < Xb; X++) {
      const lx = c.lx(X + 0.5) - xc, ly = c.ly(Y + 0.5) - gy;
      // the road's line under this column, px below this plinth's own foot
      const g = groundAt(ground, c.lx(X + 0.5) - gx0) - gOff;
      if (ly >= 3 + g) continue;
      const ex = pr - Math.abs(lx);
      // rough-hewn chipped stone corners & weathered quarry edges (never smooth cake slabs)
      if (ly < -ph + 3.0 && ex < 3.0 - (ly + ph) * 0.65 + 2.2 * hash1(Math.sign(lx) + 3, seed)) continue;
      const u = (lx + pr) / (2 * pr);
      const grain = (vnoise(lx / 4.2, ly / 3.4, seed + 19) - 0.5) * 0.22;
      let t = (u < 0.14 ? 0.44 : u < 0.60 ? 0.56 : u < 0.88 ? 0.72 : 0.86) + grain;
      if (ly < -ph + 1.5 / d) t = u < 0.58 ? 0.30 : 0.54;
      // dark weathered stone border & vertical joint fissure
      if (ex < 1.2 / d) t = 0.92;
      if (d >= 0.5 && Math.abs(lx - (hash1(1, seed + 8) - 0.5) * pr * 0.7) < 0.8 && ly > -ph + 2) t += 0.24;
      const useWarm = vnoise(lx / 8, ly / 6, seed + 22) > 0.56 && t < 0.66;
      let col = tone(useWarm ? P.stone : P.karst, clamp(t, 0.24, 0.96), X, Y, 0.22);
      if (ly > -ph * (0.28 + 0.58 * vnoise1(lx / 4, seed + 4)) && vnoise1(lx / 5 + 9, seed + 5) > 0.44) {
        col = tone(ly > g - 2 ? P.pine : P.moss, clamp(0.50 + u * 0.25 + (ly > g ? 0.15 : 0), 0.30, 0.94), X, Y, 0.28);
      }
      if (ly > g) col = tone(P.karst, 0.84 + (u > 0.5 ? 0.1 : 0), X, Y, 0.26);
      D.put(X, Y, z - pr * 0.8, col);
    }
  }
  // the kamebara drum: rough-hewn weathered dark granite/limestone collar, deeply carved & mossy
  const g2 = gy - ph + 1;
  const Ya = Math.max(D.Y0, Math.floor(c.Y(g2 - hh))), Yb = Math.min(D.Y0 + D.h, Math.ceil(c.Y(g2)));
  for (let Y = Ya; Y < Yb; Y++) {
    const ly = c.ly(Y + 0.5) - g2;
    const up = clamp(-ly / hh, 0, 1);
    const rr = r * Math.pow(Math.max(0, 1 - Math.pow(up, 2.4)), 1 / 2.4) * (1 + (vnoise1(ly / 3, seed + 29) - 0.5) * 0.06);
    const Xa = Math.max(D.X0, Math.floor(c.X(xc - rr))), Xb = Math.min(D.X0 + D.w, Math.ceil(c.X(xc + rr)));
    for (let X = Xa; X < Xb; X++) {
      const lx = c.lx(X + 0.5) - xc;
      const dx = lx / rr;
      if (dx < -1 || dx > 1) continue;
      const grain = (vnoise(lx / 3.5, ly / 2.8, seed + 25) - 0.5) * 0.22;
      let t = (dx < -0.68 ? 0.42 : dx < -0.18 ? 0.34 : dx < 0.35 ? 0.54 : dx < 0.76 ? 0.70 : 0.86) + grain;
      if (up > 0.82) t -= 0.08;
      // deeply carved molding groove + dark outer edge contour
      if (Math.abs(up - 0.34) < 0.075 || Math.abs(dx) > 0.90) t += 0.24;
      const useWarm = vnoise(lx / 7, ly / 5, seed + 26) > 0.52 && t < 0.64;
      let col = tone(useWarm ? P.stone : P.karst, clamp(t, 0.24, 0.96), X, Y, 0.22);
      // dark lichen & moss tucked into groove and lower shoulder
      if (up > 0.56 && vnoise(lx / 2.4, ly / 2.4, seed + 6) > 0.72) col = tone(P.moss, 0.44 + (dx > 0 ? 0.22 : 0), X, Y, 0.28);
      else if (Math.abs(up - 0.34) < 0.09 && vnoise1(lx / 3, seed + 7) > 0.48) col = tone(P.pine, 0.42 + dx * 0.18, X, Y, 0.28);
      D.put(X, Y, z - r * Math.sqrt(1 - dx * dx), col);
    }
  }
  // grass blades at the plinth's foot, both sides of it
  if (d >= 0.5) {
    for (let i = 0; i < 10; i++) {
      const gx = xc + (hash1(i, seed + 7) - 0.5) * pr * 2.6;
      const gh = 2 + 7 * hash1(i, seed + 8);
      const lean = (hash1(i, seed + 9) - 0.5) * 0.8;
      const gg = gy + 1 + groundAt(ground, gx - gx0) - gOff;
      for (let a = 0; a < gh; a += 1 / d) D.put(Math.round(c.X(gx + lean * a)), Math.round(c.Y(gg - a)), z - pr - 1, P.moss[a < gh * 0.4 ? 5 : a < gh * 0.75 ? 3 : 2]!);
    }
  }
}

/** Contact shadow on the road around & east of a foot (Round 30 P10): crisp grounded AO + trailing east shadow on the road slope. */
function contactShadow(v: View, x: number, z: number, gy: number, w: number, ground?: [number, number], gx0 = x, gOff = 0): void {
  const { c, D, s } = v;
  const xc = x + s * z;
  const ga = groundAt(ground, xc - w * 0.44 - gx0) - gOff, gb = groundAt(ground, xc + w * 1.28 - gx0) - gOff;
  const Ya = Math.max(D.Y0, Math.floor(c.Y(gy - 1 + Math.min(0, ga, gb)))), Yb = Math.min(D.Y0 + D.h, Math.ceil(c.Y(gy + 3.5 + Math.max(0, ga, gb))));
  const Xa = Math.max(D.X0, Math.floor(c.X(xc - w * 0.44))), Xb = Math.min(D.X0 + D.w, Math.ceil(c.X(xc + w * 1.28)));
  for (let Y = Ya; Y < Yb; Y++) for (let X = Xa; X < Xb; X++) {
    const ly = c.ly(Y + 0.5) - gy - (groundAt(ground, c.lx(X + 0.5) - gx0) - gOff);
    if (ly < -1 || ly >= 3.4) continue;
    const out = (c.lx(X + 0.5) - xc) / w;
    const col = out < 0.42 && ly < 2.2 ? P.karst[8]! : out < 0.88 ? P.karst[7]! : P.karst[6]!;
    D.put(X, Y, z + 4, col);
  }
}

// --- the torii ---------------------------------------------------------------------------------

export interface ToriiO {
  span: number;
  h: number;
  pw: number;
  /** Turn off side-on (negative: the far side shows to the west). */
  s: number;
  seed: number;
  /** "front": only what is nearer than the road's middle; "all": everything. */
  part?: "all" | "front";
  /** Standing in water: no drums, wet dark feet with a bright line at the waterline instead. */
  wet?: boolean;
  /** Drop the small details (the islet's small torii). */
  small?: boolean;
  /** Braced fore and aft by legs (ryōbu). */
  legs?: boolean;
  /** A rope of lanterns from this gate to the next one at [dx, dy] (its foot from this one's). */
  garland?: [number, number];
  noGarland?: boolean;
  noLantern?: boolean;
  /** (round 7) The ground's slope west and east of the foot (GateP.ground). */
  /** Ground slope west & east of the gate's foot. */
  ground?: [number, number];
  /** Round 72 (W-HUNT-72-01): Suppressed when strict 0-deg flat-2D NB3 portal sprite owns the silhouette! */
  artReplaced?: boolean;
}

/** The ground under a point dx along the road from a gate's foot, px below it. */
const groundAt = (ground: [number, number] | undefined, dx: number): number => (ground ? dx * (dx < 0 ? ground[0] : ground[1]) : 0);

/** The torii's parts' sizes, from its pillar diameter. */
function toriiDims(o: Pick<ToriiO, "span" | "h" | "pw" | "small">) {
  const { span, h, pw } = o;
  const big = !o.small;
  const half = span / 2;
  const capH = Math.max(1.5, pw * (big ? 0.56 : 0.42)), redH = Math.max(1.5, pw * (big ? 0.36 : 0.38)), gapH = Math.max(0.5, pw * 0.05);
  // Sleek wide concave glazed-jade canopy eaves matching Paifang & Foxiang Ge (snugly seated on shimaki — zero dark gap box!)
  const kW = pw * (big ? 3.55 : 1.85), shimW = pw * (big ? 1.24 : 1.16);
  const sweepK = Math.max(1.5, capH * (big ? 0.28 : 0.75));
  const peak = capH * (big ? 1.08 : 0.42);
  const ridgeH = big ? Math.max(3, capH * 0.32) : 0;
  const daiH = Math.max(1, pw * (big ? 0.24 : 0.2));
  // Seat shimaki snugly right under the concave eave arch (big: +gapH; small: +capH+gapH) so zero blank box sits under the roof
  const yK = -h, yS = -h + (big ? gapH : capH + gapH);
  const pillarTop = yS + redH + daiH;
  const nukiY = -h + Math.max(o.small ? 0 : 62, h * 0.24), nukiH = Math.max(1.5, pw * 0.56), nukiW = Math.max(1.5, pw * 0.46);
  const LK = half + 2.1 * pw, LS = half + 1.45 * pw, LN = half + 1.05 * pw;
  // Ryōbu bracing legs: stately ~0.71h tiered-gate height & balanced stance framing the main shaft
  const legD = h * 0.245, legH = h * 0.71, legR = pw * 0.35;
  return { half, capH, redH, gapH, kW, shimW, sweepK, peak, ridgeH, daiH, yK, yS, pillarTop, nukiY, nukiH, nukiW, LK, LS, LN, legD, legH, legR };
}

/** The box a torii paints, level-1 px around its foot. */
export function toriiBounds(o: Pick<ToriiO, "span" | "h" | "pw" | "s" | "legs" | "small" | "wet" | "garland" | "ground">): [number, number, number, number] {
  const D = toriiDims(o);
  const spread = Math.abs(o.s) * D.LK + D.kW / 2 + 6;
  const legCap = D.legR * 4.2;
  const legPlinth = D.legR * 1.48 * 1.22 + 3;
  const legs = o.legs ? D.legD + Math.max(legCap, legPlinth) + Math.abs(o.s) * D.half + 6 : 0;
  const foot = o.pw * 1.4;
  const corbel = !o.small && !o.legs ? o.pw * 1.35 + Math.abs(o.s) * D.half + 6 : 0;
  const w = Math.max(spread, legs, corbel, foot + Math.abs(o.s) * D.half + 6);
  // (torii-1021) the plinths' and the contact shadows' feet follow the road too (drum, contactShadow)
  const foot0 = o.wet || o.small ? 0 : o.pw * 1.4 + Math.abs(o.s) * D.half + 2;
  const legSpan = D.legD + legPlinth + Math.abs(o.s) * D.half + 2;
  const sink = Math.max(0, groundAt(o.ground, -foot0), groundAt(o.ground, foot0), ...(o.legs ? [groundAt(o.ground, -legSpan), groundAt(o.ground, legSpan)] : []));
  const topRise = D.sweepK + D.peak + D.ridgeH * 2.2 + 8;
  const b: [number, number, number, number] = [-w - 4, -o.h - topRise, w + o.pw * 1.4 + 4, 8 + Math.ceil(sink)];
  if (o.garland) {
    const [gx, gy] = o.garland;
    b[0] = Math.min(b[0], gx - 12);
    b[2] = Math.max(b[2], gx + 12);
    b[1] = Math.min(b[1], -o.h + gy - 12);
  }
  return b;
}

/** A myōjin torii in profile at (x, y) (its foot), drawn through its own depth test. */
export function torii(c: PaintCtx, x: number, y: number, o: ToriiO): void {
  const b = toriiBounds(o);
  const D = new Depth(c, x + b[0], y + b[1], x + b[2], y + b[3]);
  if (D.empty) return;
  const v: View = { c, D, s: o.s };
  const { pw, seed } = o;
  const d = c.d;
  const T = toriiDims(o);
  const { half, capH, redH, gapH, kW, shimW, sweepK, peak, ridgeH, daiH, yK, yS, pillarTop, nukiY, nukiH, nukiW, LK, LS, LN } = T;
  const lean = Math.max(1, o.span * 0.014);
  const sleeve = o.wet ? 0 : Math.max(8, o.h * 0.1);
  // shadows down the shafts: the cap's (long, the sun high) and the nuki's
  const shadows: [number, number][] = [[-pillarTop, pw * 1.35], [-nukiY - nukiH, pw * 0.65]];
  // the shafts and their stones (far first; the depth test sorts the rest)
  for (const zs of [1, -1]) {
    const far = zs > 0;
    const sd = seed + (far ? 2 : 1);
    shaft(v, x, zs * half, y, -pillarTop, pw / 2, pw * 0.43, -zs * lean, (u, a, k, X, Y) => {
      // Ornate bronze collar ring midway up tall standalone tunnel gate pillars (Ryōbu uses its horizontal tie beams)
      if (!o.small && !o.legs && Math.abs(k - 0.54) < 0.014 && u > 0.05 && u < 0.95) {
        return tone(P.bronze, u < 0.36 ? 0.26 : u < 0.76 ? 0.54 : 0.80, X, Y, 0.28);
      }
      return pillarPx(c, u, a, k, X, Y, { sleeve, seed: sd, far, shadows, wet: o.wet, small: o.small });
    });
    // the daiwa: a dark lacquered collar with antique bronze trim at the pillar's head, under the shimaki
    const zt = zs * half - zs * lean;
    sweep(v, x, zt - pw * 0.52, zt + pw * 0.52, () => y + pillarTop - daiH, [-pw * 0.58, pw * 0.58, 0, daiH], (sx, sy, end, X, Y) => {
      const u = (sx + pw * 0.58) / (pw * 1.16);
      if (end) {
        if (!o.small && sy > daiH * 0.76) return tone(P.bronze, u < 0.4 ? 0.24 : 0.64, X, Y, 0.28);
        return tone(P.lacquer, clamp(0.5 + roundT(u) * 0.8 + (sy < daiH * 0.25 ? -0.2 : 0) + (far ? 0.1 : 0), 0, 1), X, Y, 0.3);
      }
      return tone(P.lacquer, 0.3, X, Y, 0.3);
    });
    if (!o.wet && !o.small) {
      drum(v, x, zs * half, y, pw * 0.86, Math.max(6, pw * 0.52), sd + 10, o.ground);
      contactShadow(v, x, zs * half, y, pw * 1.05, o.ground);
    }
    // Carved dark-lacquer & crimson scrolled cloud corbels under the nuki on tunnel torii
    if (!o.small && !o.legs) {
      const zc = zs * half;
      const corbelY = y + nukiY + nukiH * 0.28;
      const corbelReach = pw * 0.94;
      const corbelH = pw * 0.88;
      for (const dir of [-1, 1]) {
        const Xa = Math.max(D.X0, Math.floor(c.X(x + o.s * zc + (dir < 0 ? -corbelReach : pw * 0.36)))), Xb = Math.min(D.X0 + D.w, Math.ceil(c.X(x + o.s * zc + (dir < 0 ? -pw * 0.36 : corbelReach))));
        const Ya = Math.max(D.Y0, Math.floor(c.Y(corbelY - 1))), Yb = Math.min(D.Y0 + D.h, Math.ceil(c.Y(corbelY + corbelH)));
        for (let Y = Ya; Y < Yb; Y++) for (let X = Xa; X < Xb; X++) {
          const lx = (c.lx(X + 0.5) - (x + o.s * zc)) * dir;
          const ly = c.ly(Y + 0.5) - corbelY;
          const u = (lx - pw * 0.36) / Math.max(1, corbelReach - pw * 0.36);
          const vv = ly / corbelH;
          if (u < 0 || u > 1 || vv < 0 || vv > 1) continue;
          // Graceful concave temple cloud-scroll bracket (no flat yellow shelf!)
          const topDip = u > 0.65 ? Math.pow((u - 0.65) / 0.35, 2) * 0.14 : 0;
          const curve = Math.pow(1 - u, 1.45) * 0.94 + (u > 0.70 && vv < 0.34 ? 0.18 : 0);
          if (vv < topDip || vv > curve) continue;
          let col: number;
          if (vv < topDip + 0.10 || vv > curve - 0.14 || u > 0.90) col = P.umber[5]!;
          else if (u > 0.72 && vv < 0.34) col = tone(P.jade, (dir < 0 ? 0.62 : 0.84) + (far ? 0.12 : 0), X, Y, 0.26);
          else if (u > 0.38 && u < 0.60 && vv > 0.14 && vv < 0.30) col = tone(P.bronze, (dir < 0 ? 0.38 : 0.62) + (far ? 0.16 : 0), X, Y, 0.28);
          else col = crimsonPx((dir < 0 ? 0.38 : 0.60) + (far ? 0.18 : 0) + vv * 0.18, X, Y);
          D.put(X, Y, zc - pw * 0.22, col);
        }
      }
      // Warm hanging temple lantern suspended cleanly on the near pillar's clear east side (or west on final gate without garland)
      if (!far && d >= 0.5) {
        const lDir = o.garland ? -1 : 1;
        // Clear the far shaft on the west side by reaching slightly past it on an iron hook arm
        const hookReach = lDir < 0 ? corbelReach * 1.24 : corbelReach * 1.06;
        const lhx = x + o.s * zc + lDir * hookReach;
        const lhy = corbelY + 6;
        // Dark wrought-iron hook bar from corbel tip to lantern ring (kept grounded even when live op.gatelife owns the swaying lantern!)
        const hx0 = Math.min(x + o.s * zc + lDir * corbelReach * 0.78, lhx);
        const hx1 = Math.max(x + o.s * zc + lDir * corbelReach * 0.78, lhx);
        for (let hx = hx0; hx <= hx1; hx += 0.5 / d) D.put(Math.round(c.X(hx)), Math.round(c.Y(corbelY + 2)), zc - pw * 0.24, P.lacquer[3]!);
        if (!o.noLantern) {
          for (let sy = 2; sy < 6; sy += 0.5 / d) D.put(Math.round(c.X(lhx)), Math.round(c.Y(corbelY + sy)), zc - pw * 0.24, P.lacquer[3]!);
          const lr = 4.5, lh = 13.5;
          const Ya = Math.max(D.Y0, Math.floor(c.Y(lhy))), Yb = Math.min(D.Y0 + D.h, Math.ceil(c.Y(lhy + lh + 6)));
          const Xa = Math.max(D.X0, Math.floor(c.X(lhx - lr - 1))), Xb = Math.min(D.X0 + D.w, Math.ceil(c.X(lhx + lr + 1)));
          for (let Y = Ya; Y < Yb; Y++) for (let X = Xa; X < Xb; X++) {
            const u = (c.lx(X + 0.5) - (lhx - lr)) / (2 * lr), vv = (c.ly(Y + 0.5) - lhy) / lh;
            if (vv > 1.0) {
              if (Math.abs(u - 0.5) < 0.14 && vv < 1.38) D.put(X, Y, zc - pw * 0.25, P.red[4]!);
              continue;
            }
            const kx = Math.abs(u - 0.5) * 2;
            if (vv < 0.14 || vv > 0.86) {
              if (kx < 0.68) D.put(X, Y, zc - pw * 0.25, vv < 0.08 ? P.bronze[2]! : P.lacquer[3]!);
              continue;
            }
            if (kx > Math.sqrt(Math.max(0, 1 - Math.pow(vv * 2 - 1, 2))) * 1.05) continue;
            const core = Math.hypot(u - 0.44, (vv - 0.5) * 1.25);
            const col = core < 0.28 ? tone(P.ember, 0.16 + core * 2.2, X, Y, 0.3) : crimsonPx(u < 0.32 ? 0.20 : u < 0.70 ? 0.42 : 0.72, X, Y);
            D.put(X, Y, zc - pw * 0.25, col);
          }
        }
      }
    }
    // ryōbu: a stately leg fore and aft of the pillar along the road, grounded on its own carved stone drum,
    // tied to the main shaft at two heights with bronze-strapped crimson beams, and crowned with a sweeping jade gable cap
    if (o.legs) {
      const { legD, legH, legR } = T;
      for (const lx of [-legD, legD]) {
        const ls = sd + 20 + (lx > 0 ? 1 : 0);
        // (round 7) its foot on the road where the road is (the cap and the ties stay level)
        const gl = groundAt(o.ground, lx);
        shaft(v, x + lx, zs * half, y + gl, legH + gl, legR, legR * 0.9, 0, (u, a, k, X, Y) => pillarPx(c, u, a, k, X, Y, { sleeve: sleeve * 0.85, seed: ls, far, shadows: [[legH + gl, legR * 2.6]], wet: o.wet, small: o.small }));
        // Grounded carved stone drum plinth & contact shadow under EVERY ryōbu side leg!
        if (!o.wet && !o.small) {
          drum(v, x + lx, zs * half, y + gl, legR * 1.48, Math.max(5, legR * 1.15), ls + 10, o.ground, x, gl);
          contactShadow(v, x + lx, zs * half, y + gl, legR * 1.8, o.ground, x, gl);
        }
        // the ties: two weathered crimson beams along the road from the leg into the pillar, with bronze collar bands
        for (const [ta, th] of [[legH * 0.88, legR * 1.28], [legH * 0.50, legR * 1.08]] as const) {
          const xa = lx < 0 ? x + lx - legR * 1.6 : x + pw * 0.3, xb = lx < 0 ? x - pw * 0.3 : x + lx + legR * 1.6;
          const len = xb - xa;
          bar(v, xa, xb, zs * half - legR * 0.2, y - ta, th, (u, w, X, Y) => {
            const along = u * len;
            const outer = lx < 0 ? along : len - along, inner = lx < 0 ? len - along : along;
            if (w < 0.09 || w > 0.91) return P.umber[5]!;
            // antique bronze collar strap clamping tie beam to outer leg & main shaft
            if (Math.abs(outer - legR * 1.55) < 1.3 || Math.abs(inner - pw * 0.42) < 1.3) {
              return tone(P.bronze, w < 0.3 ? 0.24 : w < 0.72 ? 0.50 : 0.78, X, Y, 0.28);
            }
            if (outer < legR * 0.6) return crimsonPx(0.66 + (far ? 0.12 : 0) + (w < 0.2 ? -0.18 : 0), X, Y);
            if (Math.abs(inner - pw * 0.58) < Math.max(1, legR * 0.2) && w > 0.15) return tone(P.lacquer, 0.55, X, Y, 0.3);
            let t = w < 0.20 ? 0.18 : w < 0.36 ? 0.34 : w < 0.72 ? 0.50 : 0.72;
            if (w > 0.3 && vnoise(along / 9, w * 2, seed + Math.round(lx) + 7) > 0.70) t += 0.10;
            if (far) t += 0.16;
            return crimsonPx(t, X, Y);
          });
        }
        // the leg's cap: sweeping concave glazed emerald-jade temple gable rain roof with upturned tips,
        // fluted tile ribs, bronze ridge ornament, teal bracket block & deep crimson soffit beam
        const capL = legR * 3.9, capT = Math.max(3, legR * 1.15), capRed = Math.max(2, legR * 0.62);
        const zc = zs * half - legR * 1.1;
        const ya = y - legH;
        const Xa = Math.max(D.X0, Math.floor(c.X(x + lx + o.s * zc - capL - 2))), Xb = Math.min(D.X0 + D.w, Math.ceil(c.X(x + lx + o.s * zc + capL + 2)));
        const Ya = Math.max(D.Y0, Math.floor(c.Y(ya - capRed - capT * 2.6))), Yb = Math.min(D.Y0 + D.h, Math.ceil(c.Y(ya + 3)));
        for (let Y = Ya; Y < Yb; Y++) for (let X = Xa; X < Xb; X++) {
          const sx = c.lx(X + 0.5) - (x + lx + o.s * zc), ly = c.ly(Y + 0.5) - ya;
          const k = Math.abs(sx) / capL;
          if (k > 1) continue;
          const up = capT * 0.85 * Math.pow(Math.max(0, k - 0.52) / 0.48, 2.2);
          const dome = capT * 0.92 * Math.pow(Math.max(0, 1 - k / 0.95), 1.45);
          const redTop = -capRed;
          const roofBot = redTop - up * 0.55 + (k > 0.84 ? 0 : 1.2);
          const roofTop = redTop - capT * 0.55 - dome - up;
          let col = 0;
          // bronze ridge pearl / crest atop the small side roof (receded & darker on far leg so it never looks like twin yellow ears)
          if (k < 0.09 && ly < roofTop && ly >= roofTop - Math.max(2.2, capT * 0.42)) {
            col = far ? tone(P.jade, 0.86, X, Y, 0.26) : tone(P.bronze, sx < 0 ? 0.22 : 0.58, X, Y, 0.28);
          } else if (ly < 2 && ly >= redTop && k < 0.52) {
            // painted teal-and-bronze mini-bracket + crimson collar directly under the eave
            col = ly < redTop + 2.0 ? tone(P.jade, (sx < 0 ? 0.56 : 0.82) + (far ? 0.14 : 0), X, Y, 0.26) : (Math.abs(sx) > capL * 0.36 ? tone(P.bronze, 0.44 + (far ? 0.22 : 0), X, Y, 0.28) : crimsonPx(0.46 + (far ? 0.18 : 0), X, Y));
          } else if (ly < roofBot && ly >= roofTop) {
            const w = (ly - roofTop) / Math.max(1, roofBot - roofTop);
            if (k > 0.92 || ly < roofTop + 1.0 / d || ly > roofBot - 1.1 / d) {
              col = P.pine[5]!;
            } else if (w > 0.76) {
              const cap = sx / 4.2 - Math.floor(sx / 4.2) - 0.5;
              col = Math.abs(cap) < 0.32 ? tone(P.jade, (cap < 0 ? 0.48 : 0.82) + (far ? 0.14 : 0), X, Y, 0.26) : P.pine[5]!;
            } else {
              const run = (sx + capL) / 3.4;
              const fr = run - Math.floor(run);
              const t = 0.66 + (fr < 0.28 ? -0.22 : fr > 0.72 ? 0.24 : 0) + k * 0.12 + (sx > 0 ? 0.12 : -0.06) + (far ? 0.18 : 0);
              col = t > 0.88 ? tone(P.pine, clamp(0.45 + (t - 0.88) * 3.0, 0.35, 1), X, Y, 0.26) : tone(P.jade, clamp(t, 0.32, 0.98), X, Y, 0.26);
            }
          }
          if (col) D.put(X, Y, zc - 0.5, col);
        }
      }
    }
  }
  // the nuki: its end block toward us, weathered imperial crimson with sculpted bronze medallion, dark wedge beside each pillar
  sweep(v, x, -LN, LN, () => nukiY + y, [-nukiW / 2, nukiW / 2, 0, nukiH], (sx, sy, end, X, Y) => {
    const u = (sx + nukiW / 2) / nukiW, w = sy / nukiH;
    if (end) {
      if (u > 0.86 || w > 0.86 || u < 0.08) return P.umber[5]!;
      if (w < 0.14) return P.red[3]!;
      if (!o.small && d >= 0.5) {
        const r = Math.hypot((u - 0.48) * nukiW, (w - 0.5) * nukiH);
        if (r < nukiW * 0.34) return Math.abs(r - nukiW * 0.24) < 0.8 ? P.bronze[1]! : r < nukiW * 0.12 ? P.bronze[2]! : P.lacquer[3]!;
      }
      return crimsonPx(u < 0.32 ? 0.50 : 0.66, X, Y);
    }
    return crimsonPx(w < 0.18 ? 0.22 : w > 0.80 ? 0.64 : 0.38, X, Y);
  });
  if (!o.small) {
    for (const zs of [1, -1]) {
      const zw = zs * (half + pw * 0.66);
      sweep(v, x, zw - pw * 0.1, zw + pw * 0.1, () => nukiY + y, [-nukiW * 0.2, nukiW * 0.2, -pw * 0.14, nukiH * 0.3], (sx, sy, end, X, Y) => {
        // the wedge driven down into the nuki, its head standing proud above it, dark lacquer
        const taper = nukiW * 0.2 * (1 - 0.45 * clamp((sy + pw * 0.14) / (nukiH * 0.3 + pw * 0.14), 0, 1));
        if (Math.abs(sx) > taper) return 0;
        return tone(P.lacquer, end ? (sx < -taper * 0.4 ? 0.3 : 0.62) : 0.35, X, Y, 0.3);
      });
    }
  }
  // the shimaki and the kasagi sweep up toward their ends
  const lift = (z: number, L: number, k: number): number => k * Math.pow(Math.max(0, Math.abs(z) / L - 0.38) / 0.62, 2.1);
  const sweepS = sweepK * 0.42;
  // Painted Ink-Palace teal-and-bronze dougong bracket collar directly beneath the shimaki (full-size gates)
  if (!o.small) {
    brackets(v, x, -half - pw * 0.65, half + pw * 0.65, y + yS + redH - 1, shimW * 0.68, Math.max(9, pw * 0.52), pw * 0.48);
  }
  // the shimaki: the deep imperial crimson beam under the cap, accented with an antique bronze bead along its upper edge
  sweep(v, x, -LS, LS, (z) => yS + y - lift(z, LS, sweepS), [-shimW / 2, shimW / 2, 0, redH], (sx, sy, end, X, Y) => {
    const u = (sx + shimW / 2) / shimW, w = sy / redH;
    if (end) {
      if (u > 0.88 || w > 0.86 || u < 0.08) return P.umber[5]!;
      if (!o.small && w < 0.18) return tone(P.bronze, u < 0.45 ? 0.24 : 0.56, X, Y, 0.28);
      if (w < 0.14) return P.red[3]!;
      return crimsonPx(u < 0.16 ? 0.42 : 0.60, X, Y);
    }
    if (!o.small && w < 0.18) return P.bronze[2]!;
    return crimsonPx(w < 0.20 ? 0.20 : w > 0.78 ? 0.60 : 0.34, X, Y);
  });
  // the kasagi: for full-size Gate Road torii, a sleek sweeping concave glazed emerald-jade tiled temple canopy
  // with sharp upturned eaves, fluted barrel tiles, antique bronze ridge finial & dark pine drip caps
  // (matching the Paifang, Watchtower & Ink Palace roof language with zero bulky belly underneath!).
  const slab = Math.max(4.5, capH * 0.42);
  const kTop = (ax: number): number => {
    if (o.small) return -peak * (1 - ax) - capH * 0.2 * Math.pow(Math.max(0, ax - 0.8) / 0.2, 2);
    return -peak * Math.pow(Math.max(0, 1 - ax / 0.96), 1.55) - capH * 0.58 * Math.pow(Math.max(0, (ax - 0.58) / 0.42), 2.4);
  };
  const kBot = (ax: number): number => {
    if (o.small) return capH * (1 - 0.5 * ax * ax) - capH * 0.18 * Math.pow(Math.max(0, ax - 0.8) / 0.2, 2);
    return kTop(ax) + slab * (0.55 + 0.62 * (1 - ax * 0.72));
  };
  sweep(v, x, -LK, LK, (z) => yK + y - lift(z, LK, sweepK), [-kW / 2 - 1, kW / 2 + 1, -peak - ridgeH * 2.2 - 2, capH + gapH + 2], (sx, sy, end, X, Y) => {
    const ax = Math.abs(sx) / (kW / 2);
    if (ax > 1) return 0;
    const top = kTop(ax), bot = kBot(ax);
    // Glazed jade ridge & sculpted antique bronze crest ornament on full-size torii
    if (!o.small && ax < 0.16) {
      const rt = -peak - ridgeH * (1 - Math.pow(ax / 0.16, 2.8));
      if (sy >= rt && sy < top) {
        return end ? tone(P.jade, sx < 0 ? 0.52 : 0.86, X, Y, 0.26) : P.jade[5]!;
      }
      if (end && ax < 0.10 && sy < rt && sy > -peak - ridgeH * 2.15) {
        const k = (-peak - ridgeH - sy) / Math.max(1, ridgeH * 1.15);
        const hw = (kW / 2) * (0.08 - 0.045 * k);
        if (Math.abs(sx) < hw) return k > 0.55 ? tone(P.bronze, sx < 0 ? 0.18 : 0.54, X, Y, 0.28) : tone(P.jade, sx < 0 ? 0.54 : 0.86, X, Y, 0.26);
      }
    }
    if (sy < top) return 0;
    if (sy > bot) {
      // Snug recessed gable pediment between the arched jade underside and the shimaki beam
      if (Math.abs(sx) > shimW * 0.46 || sy > yS - yK + 1) return 0;
      if (o.small) return P.lacquer[4]!;
      // Carved dark-crimson gable recess with bronze center boss under the arched roof peak
      const edge = Math.abs(sx) > shimW * 0.40 || sy < bot + 1.4;
      if (!end) return P.pine[5]!;
      if (edge) return P.pine[5]!;
      if (Math.abs(sx) < 2.2 && sy > bot + 2.0 && sy < yS - yK - 1.2) return tone(P.bronze, sx < 0 ? 0.28 : 0.58, X, Y, 0.28);
      return crimsonPx(0.76 + (sx > 0 ? 0.14 : 0), X, Y);
    }
    const w = (sy - top) / Math.max(0.5, bot - top);
    if (o.small) {
      if (end) {
        if (sy < top + 1 / d) return tone(P.lacquer, sx < 0 ? 0.02 : 0.25, X, Y, 0.3);
        if (w > 0.8 || sy > bot - 1.2 / d) return P.lacquer[4]!;
        return tone(P.lacquer, sx < 0 ? 0.42 : 0.66, X, Y, 0.3);
      }
      if (w < 0.3) return P.lacquer[0]!;
      if (w > 0.78) return P.lacquer[3]!;
      return tone(P.lacquer, 0.22, X, Y, 0.3);
    }
    // Full-size glazed emerald-jade tiled torii canopy: sleek trailing roof slope matching Paifang roofEnd()
    if (!end) {
      return sy < top + 1.2 / d ? P.jade[4]! : tone(P.jade, 0.84, X, Y, 0.26);
    }
    if (ax > 0.94 || sy < top + 1.0 / d) return P.pine[5]!;
    // Eave lip: round glazed jade drip-tile end caps over crisp dark pine soffit
    if (sy > bot - Math.max(1.8, slab * 0.42)) {
      if (sy > bot - 1.0 / d) return P.pine[5]!;
      const cap = sx / 4.8 - Math.floor(sx / 4.8) - 0.5;
      return Math.abs(cap) < 0.32 ? tone(P.jade, cap < 0 ? 0.46 : 0.80, X, Y, 0.26) : P.pine[5]!;
    }
    // Deep crimson gable board with antique bronze trim tucked high under the ridge
    const gab = 0.42 * (1 - (sy + peak) / Math.max(1, peak * 0.78));
    if (ax < gab && sy < -peak * 0.22) {
      return ax > gab - 0.055 ? tone(P.bronze, sx < 0 ? 0.24 : 0.54, X, Y, 0.28) : crimsonPx(0.56 + (sx > 0 ? 0.14 : 0), X, Y);
    }
    // Fluted cylindrical emerald-jade barrel tiles catching sunlight on the west slope
    const run = (sx + kW / 2) / 3.6;
    const fr = run - Math.floor(run);
    let t = 0.66 + (fr < 0.28 ? -0.22 : fr > 0.72 ? 0.24 : 0) + ax * 0.14 + (sx > 0 ? 0.14 : -0.08);
    if (d >= 0.5 && hash(Math.floor(run), Math.floor(sy / 2), seed) < 0.06) t += 0.16;
    if (t > 0.90) return tone(P.pine, clamp(0.45 + (t - 0.90) * 3.2, 0.35, 1), X, Y, 0.26);
    return tone(P.jade, clamp(t, 0.30, 0.98), X, Y, 0.26);
  });
  // Tie the lantern garland directly into the carved nuki beam height so the rope anchors structurally!
  if (o.garland && !o.noGarland) garland(v, x, y + nukiY + nukiH * 0.42, o.garland, seed);
  // Round 70 (Dex #956/#957 2.5D Layer Depth Doctrine): Restore full per-pixel `z < 0` near-pillar / near-leg /
  // near-beam front split so Zhusha genuinely walks THROUGH every Ryōbu Torii, Myōjin Torii, Paifang & Tunnel Gate!
  D.out(c, o.part === "front" ? (z) => z < 0 : () => true);
}

/**
 * A rope along the road's middle (z 0: behind the near pillars, in front of the far ones) from a
 * gate's strut to the next gate's, sagging, hung with small paper lanterns, red and white by
 * turns, each with a warm core and black caps.
 */
function garland(v: View, x: number, y: number, to: [number, number], seed: number): void {
  const { c, D } = v;
  const d = c.d;
  const [gx, gy] = to;
  const sag = Math.abs(gx) * 0.13;
  const at = (t: number): [number, number] => [x + gx * t, y + gy * t + sag * 4 * t * (1 - t)];
  const n = Math.ceil(Math.abs(gx) * d * 1.6) + 2;
  for (let i = 0; i <= n; i++) {
    const [rx, ry] = at(i / n);
    const X = Math.round(c.X(rx));
    for (let o = 0; o < 2; o += 0.5 / d) {
      const Y = Math.round(c.Y(ry + o - 1));
      D.put(X, Y, 0, o < 0.8 ? P.earth[2]! : P.earth[4]!);
    }
  }
  const k = Math.max(1, Math.round(Math.abs(gx) / 38) - 1);
  for (let i = 1; i <= k; i++) {
    const t = i / (k + 1) + (hash1(i, seed + 31) - 0.5) * 0.06;
    const [lx, ly] = at(t);
    const white = (i + Math.round(hash1(0, seed + 32) * 2)) % 2 === 0;
    const r = 5.2, hh = 14.5, top = ly + 3.5;
    // its string
    for (let s = 0; s < 3.5; s += 0.5 / d) D.put(Math.round(c.X(lx)), Math.round(c.Y(ly + s)), 0, P.ink[0]!);
    const Ya = Math.floor(c.Y(top)), Yb = Math.ceil(c.Y(top + hh + 2));
    const Xa = Math.floor(c.X(lx - r - 1)), Xb = Math.ceil(c.X(lx + r + 1));
    for (let Y = Ya; Y < Yb; Y++) for (let X = Xa; X < Xb; X++) {
      const u = (c.lx(X + 0.5) - (lx - r)) / (2 * r), vv = (c.ly(Y + 0.5) - top) / hh;
      if (vv > 1.12) {
        // the tassel
        if (Math.abs(u - 0.5) < 0.12 && vv < 1.22) D.put(X, Y, 0.2, P.red[3]!);
        continue;
      }
      const kx = Math.abs(u - 0.5) * 2;
      if (vv < 0.1 || vv > 0.9) {
        if (kx < 0.62) D.put(X, Y, 0.2, P.lacquer[3]!);
        continue;
      }
      if (kx > Math.sqrt(Math.max(0, 1 - Math.pow(vv * 2 - 1, 2))) * 1.05) continue;
      const core = Math.hypot(u - 0.42, (vv - 0.5) * 1.3);
      let col: number;
      if (core < 0.2) col = tone(P.ember, 0.20 + core * 2.5, X, Y, 0.3);
      else if (d >= 1 && Math.abs(((vv * 5) % 1) - 0.5) < 0.1) col = white ? P.paper[3]! : P.umber[4]!;
      else col = white ? tone(P.paper, u < 0.3 ? 0.12 : u < 0.7 ? 0.32 : 0.60, X, Y, 0.3) : crimsonPx(u < 0.3 ? 0.22 : u < 0.7 ? 0.44 : 0.74, X, Y);
      D.put(X, Y, 0.2, col);
    }
  }
}

// --- the paifang -------------------------------------------------------------------------------

/**
 * A hip-and-gable roof seen from its gable end, swept across the road from z1 to z0, glazed in
 * Ink-Palace emerald jade tiles (P.jade + P.pine) with dark lacquered chiwen dragon finials,
 * deep imperial crimson gable board with antique bronze trim, and shadowed jade tile drip caps.
 */
function roofEnd(v: View, x: number, z0: number, z1: number, eave: number, rise: number, R: number, seed: number): void {
  const d = v.c.d;
  const tip = rise * 0.48, ridgeH = Math.max(3, rise * 0.16), slab = Math.max(3, rise * 0.17);
  const topAt = (a: number): number => -rise * Math.pow(Math.max(0, 1 - a / 0.96), 1.55) - tip * Math.pow(Math.max(0, (a - 0.62) / 0.38), 2.4);
  sweep(v, x, z0, z1, () => eave, [-R - 1, R + 1, -rise - ridgeH * 2.8, slab + 2], (sx, sy, end, X, Y) => {
    const a = Math.abs(sx) / R;
    if (a > 1) return 0;
    const top = topAt(a);
    // the glazed jade ridge & sculpted chiwen dragon finial (antique bronze tip, deep emerald body)
    if (a < 0.16) {
      const rt = -rise - ridgeH * (1 - Math.pow(a / 0.16, 3));
      if (sy >= rt && sy < top) return end ? tone(P.jade, sx < 0 ? 0.56 : 0.86, X, Y, 0.26) : P.jade[5]!;
      if (end && a < 0.11 && sy < rt && sy > -rise - ridgeH * 2.7) {
        const k = (-rise - ridgeH - sy) / (ridgeH * 1.7);
        const cx = -0.04 * R + k * k * 0.07 * R;
        if (Math.abs(sx - cx) < R * (0.075 - 0.035 * k)) return k > 0.8 ? P.bronze[2]! : tone(P.jade, sx < cx ? 0.58 : 0.88, X, Y, 0.26);
      }
    }
    const bottom = top + slab * (0.7 + 0.5 * (1 - a));
    if (sy < top || sy > bottom) return 0;
    if (!end) {
      // the roof's side, at a grazing angle: rich deep glazed emerald-jade tiles, sunlit rim on top
      return sy < top + 1.2 / d ? P.jade[4]! : tone(P.jade, 0.84, X, Y, 0.26);
    }
    // crisp dark outline on the outer upturned tip
    if (a > 0.94 || sy < top + 1.0 / d) return P.pine[5]!;
    // the eave's edge: round glazed jade tile caps over a deep pine-ink shadow soffit
    if (sy > bottom - Math.max(1.5, slab * 0.45)) {
      const cap = sx / 5.2 - Math.floor(sx / 5.2) - 0.5;
      if (sy > bottom - 1 / d) return P.pine[5]!;
      return Math.abs(cap) < 0.32 ? tone(P.jade, cap < 0 ? 0.48 : 0.80, X, Y, 0.26) : P.pine[5]!;
    }
    // the gable: deep imperial crimson board with antique bronze rim high under the ridge
    const gab = 0.5 * (1 - (sy + rise) / (rise * 0.62));
    if (a < gab && sy < -rise * 0.36) return a > gab - 0.06 ? tone(P.bronze, 0.36, X, Y, 0.28) : crimsonPx(0.56 + (sx > 0 ? 0.14 : 0), X, Y);
    // the hip slope: deep glazed emerald-jade cylindrical tile ribs matching Ink Palace roofs!
    const run = (sx + R) / 3.6;
    const fr = run - Math.floor(run);
    let t = 0.68 + (fr < 0.28 ? -0.22 : fr > 0.72 ? 0.24 : 0) + a * 0.14 + (sx > 0 ? 0.12 : -0.06);
    if (d >= 0.5 && hash(Math.floor(run), Math.floor(sy / 2), seed) < 0.06) t += 0.16;
    if (t > 0.90) return tone(P.pine, clamp(0.45 + (t - 0.90) * 3.2, 0.35, 1), X, Y, 0.26);
    return tone(P.jade, clamp(t, 0.32, 0.98), X, Y, 0.26);
  });
}

/** A set of painted Ink-Palace teal-and-bronze dougong brackets stepping out under an eave. */
function brackets(v: View, x: number, z0: number, z1: number, eave: number, reach: number, hgt: number, base: number): void {
  sweep(v, x, z0, z1, () => eave, [-reach, reach, 0, hgt], (sx, sy, end, X, Y) => {
    const tier = Math.min(2, Math.floor((sy / hgt) * 3));
    const w = reach - (reach - base) * (tier / 2.4) - (sy / hgt) * 2;
    if (Math.abs(sx) > w) return 0;
    if (!end) return P.pine[4]!;
    const f = (sy / hgt) * 3 - tier;
    if (f < 0.42 && Math.abs(sx) > w - 4.2) return tone(P.bronze, sx < 0 ? 0.22 : 0.52, X, Y, 0.28);
    if (f < 0.42 && Math.abs(sx) < 3) return P.red[4]!;
    return f > 0.85 ? P.pine[5]! : tone(P.jade, sx < 0 ? 0.60 : 0.80, X, Y, 0.28);
  });
}

/**
 * A carved weathered stone buttress & iron-strapped dark timber knee brace holding a paifang's
 * outer post against gorge winds — rugged ancient masonry & dark cedar, never a bright red flare.
 */
function strut(v: View, x: number, z: number, top: number, dx: number, r: number, far: boolean, seed: number, gy = 0): void {
  const { c, D, s } = v;
  const xs = x + s * z;
  const len = Math.hypot(dx, top + gy);
  const n = Math.ceil(len * c.d * 1.5) + 2;
  // Dark lacquered iron-bound timber knee brace tucked tight to the stone clamp
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const cx = xs + dx * (1 - t), cy = gy * (1 - t) - top * t;
    const nx = (top + gy) / len, ny = -dx / len;
    const rr = r * 0.86 * (1 - 0.18 * t);
    for (let q = -rr; q <= rr; q += 0.5 / c.d) {
      const X = Math.round(c.X(cx + nx * q)), Y = Math.round(c.Y(cy + ny * q));
      const u = (q + rr) / (2 * rr);
      const a = gy - cy;
      let col: number;
      if (u < 0.14 || u > 0.86) col = P.umber[5]!;
      else if (a < 10 || Math.abs(t - 0.72) < 0.08) col = tone(P.lacquer, clamp(0.48 + roundT(u) * 0.75 + (far ? 0.14 : 0), 0, 1), X, Y, 0.28);
      else col = tone(P.umber, clamp(0.42 + roundT(u) * (far ? 0.45 : 0.85) + (far ? 0.22 : 0), 0.18, 0.96), X, Y, 0.28);
      D.put(X, Y, z - rr * Math.sqrt(Math.max(0, 1 - (q / rr) ** 2)) - 0.5, col);
    }
  }
  // Rough-hewn weathered karst/limestone footing socket bedded in the road
  const fx = xs + dx, fw = r * 2.2, fh = r * 1.45;
  const Ya = Math.max(D.Y0, Math.floor(c.Y(gy - fh))), Yb = Math.min(D.Y0 + D.h, Math.ceil(c.Y(gy + 2)));
  const Xa = Math.max(D.X0, Math.floor(c.X(fx - fw))), Xb = Math.min(D.X0 + D.w, Math.ceil(c.X(fx + fw)));
  for (let Y = Ya; Y < Yb; Y++) for (let X = Xa; X < Xb; X++) {
    const lx = c.lx(X + 0.5) - fx, ly = c.ly(Y + 0.5) - gy;
    const ax = Math.abs(lx) / fw;
    if (ly < -fh * (1 - Math.pow(ax, 2.8))) continue;
    const grain = (vnoise(lx / 3.2, ly / 2.6, seed + 17) - 0.5) * 0.22;
    let t = (lx < -fw * 0.5 ? 0.42 : lx < fw * 0.3 ? 0.58 : 0.76) + grain;
    if (ly < -fh * (1 - Math.pow(ax, 2.8)) + 1.2 / c.d) t -= 0.12;
    if (ax > 0.88) t = 0.90;
    let col = tone(P.karst, clamp(t + (far ? 0.12 : 0), 0.24, 0.96), X, Y, 0.24);
    if (ly > -fh * 0.35 && vnoise1(lx / 3 + 5, seed + 2) > 0.44) col = tone(P.pine, 0.45 + ax * 0.24, X, Y, 0.30);
    D.put(X, Y, z - fw * 0.5, col);
  }
}

function paifang(c: PaintCtx, p: GateP, s: number, pw: number, seed: number): void {
  const half = p.span / 2, h = p.h;
  const b = gate.bounds(p);
  const D = new Depth(c, b[0], b[1], b[2], b[3]);
  if (D.empty) return;
  const v: View = { c, D, s };
  // four posts across the road (the middle pair taller), each held in a pair of weathered carved stone clamps
  const posts = [-half, -half * 0.36, half * 0.36, half];
  const braceTop = (h - 74) * BRACE_TOP, braceD = h * BRACE_D;
  posts.forEach((zp, i) => {
    const tall = Math.abs(zp) < half;
    const top = -h + (tall ? 50 : 74);
    const far = zp > 0;
    const shadows: [number, number][] = [[h - 84 - 18, pw * 0.7], [-top, pw * 0.8]];
    shaft(v, 0, zp, 0, -top, pw * (tall ? 0.56 : 0.5), pw * (tall ? 0.5 : 0.45), 0, (u, a, k, X, Y) => pillarPx(c, u, a, k, X, Y, { sleeve: 16, seed: seed + i * 13, far, shadows }));
    // the outer posts carry dark iron-bound knee braces seated in weathered stone footings
    if (!tall) for (const dir of [-1, 1]) strut(v, 0, zp + (far ? 2 : -2), braceTop, dir * braceD, pw * 0.22, far, seed + i * 13 + dir, groundAt(p.ground, dir * braceD));
    // the carved stone clamp blocks (baogushi): weathered dark karst/limestone with iron bands & moss
    const ch = Math.max(15, h * 0.105), cw = pw * 1.15;
    const sinkC = Math.max(0, groundAt(p.ground, -cw - Math.abs(s) * half - 2), groundAt(p.ground, cw + Math.abs(s) * half + 2));
    sweep(v, 0, zp - pw * 0.64, zp + pw * 0.64, () => 0, [-cw, cw, -ch - 4, 2 + sinkC], (sx, sy, end, X, Y) => {
      const ax = Math.abs(sx) / cw;
      const top = -ch * (0.64 + 0.36 * Math.sqrt(Math.max(0, 1 - Math.pow(ax, 2.4)))) - (ax < 0.32 ? 3 : 0);
      if (sy < top || sy >= 2 + groundAt(p.ground, c.lx(X + 0.5))) return 0;
      if (!end) return tone(P.karst, sy < top + 1.5 ? 0.30 : 0.52, X, Y, 0.26);
      const grain = (vnoise(sx / 3.5, sy / 2.8, seed + i * 7) - 0.5) * 0.22;
      let t = (sx < -cw * 0.5 ? 0.42 : sx < cw * 0.25 ? 0.58 : 0.76) + grain;
      if (sy < top + 1.5) t -= 0.14;
      if (ax > 0.90) t = 0.92;
      if (far) t += 0.12;
      // dark wrought-iron clamp band + carved molding groove + mossy base
      if (Math.abs(sy + ch * 0.55) < 1.6) return P.lacquer[3]!;
      if (sy > -ch * (0.14 + 0.32 * vnoise1(sx / 4, seed + i)) && vnoise1(sx / 3 + 7, seed + i + 3) > 0.42) {
        return tone(P.pine, 0.42 + ax * 0.24, X, Y, 0.30);
      }
      const useWarm = vnoise(sx / 8, sy / 6, seed + i * 11) > 0.55 && t < 0.66;
      return tone(useWarm ? P.stone : P.karst, clamp(t, 0.24, 0.96), X, Y, 0.24);
    });
    contactShadow(v, 0, zp, 0, cw * 1.1, p.ground);
  });
  // the lintels end-on: deep weathered imperial crimson with antique bronze end medallion
  const lin = (z0: number, z1: number, y: number, th: number, w: number): void => {
    sweep(v, 0, z0, z1, () => y, [-w / 2, w / 2, 0, th], (sx, sy, end, X, Y) => {
      const u = (sx + w / 2) / w, k = sy / th;
      if (!end) return crimsonPx(k < 0.2 ? 0.22 : k > 0.8 ? 0.62 : 0.38, X, Y);
      if (u > 0.88 || k > 0.84 || u < 0.08) return P.umber[5]!;
      const r = Math.hypot((u - 0.48) * w, (k - 0.5) * th);
      if (c.d >= 0.5 && r < th * 0.36) return Math.abs(r - th * 0.26) < 0.8 ? P.bronze[1]! : r < th * 0.12 ? P.bronze[2]! : P.lacquer[3]!;
      return crimsonPx(k < 0.16 ? 0.34 : 0.56, X, Y);
    });
  };
  lin(-half - 18, half + 18, -h + 84, 18, pw * 0.9);
  lin(-half * 0.36 - 10, half * 0.36 + 10, -h + 140, 13, pw * 0.76);
  // brackets under each roof, then the roofs: the two side roofs (over the side bays, near and
  // far) at one height, the middle roof higher and wider over them
  for (const zs of [1, -1]) {
    const za = zs > 0 ? half * 0.36 - 16 : -half - 30, zb = zs > 0 ? half + 30 : -half * 0.36 + 16;
    brackets(v, 0, za + 8, zb - 8, -h + 66, pw * 1.45, 18, pw * 0.5);
    roofEnd(v, 0, za, zb, -h + 66, 38, pw * 2.4, seed + 5 + zs);
  }
  brackets(v, 0, -half * 0.36 - 26, half * 0.36 + 26, -h + 30, pw * 1.7, 20, pw * 0.5);
  roofEnd(v, 0, -half * 0.36 - 34, half * 0.36 + 34, -h + 30, 52, pw * 2.9, seed + 7);
  // Round 70 (Dex #956/#957 2.5D Layer Depth Doctrine): Restore full per-pixel `z < 0` near-pillar / near-strut /
  // near-lintel front split so Zhusha genuinely walks THROUGH the Scarlet Paifang!
  D.out(c, p.part === "front" ? (z) => z < 0 : () => true);
}

/** The turn off side-on for a gate (its key's; a sliver of the far side showing west). */
function turnOf(p: GateP, key: number): number {
  return -(p.turn ?? 0.055 + 0.015 * hash1(7, key));
}

function pwOf(p: GateP): number {
  return Math.max(p.pw ?? 0, p.h * (p.kind === "paifang" ? 0.072 : 0.082), 23);
}

/**
 * Where a gate's near feet stand along the road, [dx from its centre, half width]: the pillar's
 * stones, a ryōbu's legs, a paifang's strut feet. The road's fence leaves these clear.
 */
export function gateFeet(p: GateP): [number, number][] {
  const pw = pwOf(p);
  if (p.kind === "paifang") {
    const braceD = p.h * BRACE_D;
    return [[0, pw * 1.3], [-braceD, pw * 0.6], [braceD, pw * 0.6]];
  }
  const T = toriiDims({ span: p.span, h: p.h, pw });
  const out: [number, number][] = [[0, pw * 1.35]];
  if (p.legs) out.push([-T.legD, T.legR * 2.4], [T.legD, T.legR * 2.4]);
  return out;
}

export const gate = definePainter<GateP>("op.gate", {
  bounds(p) {
    const pw = pwOf(p);
    if (p.kind === "paifang") {
      const reach = Math.max(pw * 2.9 + 0.06 * (p.span / 2 + 34) + 6, p.h * BRACE_D + pw * 0.7);
      const sink = Math.max(0, groundAt(p.ground, -p.h * BRACE_D), groundAt(p.ground, p.h * BRACE_D));
      return [-reach - 4, -p.h - 52 - 52 * 0.16 * 2.8 - 6, reach + pw * 1.3 + 4, 8 + Math.ceil(sink)];
    }
    return toriiBounds({ span: p.span, h: p.h, pw, s: Math.max(0.07, Math.abs(p.turn ?? 0)), legs: p.legs, garland: p.garland, ground: p.ground });
  },
  paint(c, p) {
    if (p.artReplaced) return;
    const pw = pwOf(p);
    const key = Math.round(p.key ?? c.seed);
    const s = turnOf(p, key);
    if (p.kind === "paifang") {
      paifang(c, p, s, pw, key);
      return;
    }
    torii(c, 0, 0, { span: p.span, h: p.h, pw, s, seed: key, part: p.part, legs: p.legs, garland: p.garland, noGarland: p.noGarland, noLantern: p.noLantern, ground: p.ground });
  },
});

export interface GateGarlandP {
  /** Gate height & pillar diameter (matching op.gate) so anchor locks 1:1 to nuki beam. */
  h: number;
  pw?: number;
  /** Vector [dx, dy] from this gate's foot to the next gate's foot. */
  to: [number, number];
  frame?: number;
}

/**
 * Live 8-frame swaying Gate Road torii lantern garland: taut sagging hemp rope tied structurally
 * at `nukiY + nukiH * 0.42` with gently swinging red & white ribbed paper lanterns, fluttering
 * crimson silk tassels, and warm candlelight shimmer (Round 27 P7).
 */
export const gateGarland = definePainter<GateGarlandP>("op.gategarland", {
  bounds(p) {
    const pw = p.pw ?? 26;
    const nukiY = -p.h + Math.max(62, p.h * 0.24), nukiH = Math.max(1.5, pw * 0.56);
    const y0 = nukiY + nukiH * 0.42;
    const [gx, gy] = p.to;
    const sag = Math.abs(gx) * 0.13;
    return [Math.min(0, gx) - 18, y0 + Math.min(0, gy) - 10, Math.max(0, gx) + 18, y0 + Math.max(0, gy) + sag + 38];
  },
  paint(c, p) {
    const d = c.d, seed = c.seed;
    const f = (p.frame ?? 0) % 8;
    const ph = (f / 8) * Math.PI * 2;
    const pw = p.pw ?? 26;
    const nukiY = -p.h + Math.max(62, p.h * 0.24), nukiH = Math.max(1.5, pw * 0.56);
    const y0 = nukiY + nukiH * 0.42;
    const [gx, gy] = p.to;
    const sag = Math.abs(gx) * 0.13 + Math.sin(ph) * 1.4;
    const at = (t: number): [number, number] => [gx * t, y0 + gy * t + sag * 4 * t * (1 - t)];
    const n = Math.ceil(Math.abs(gx) * d * 1.6) + 2;
    for (let i = 0; i <= n; i++) {
      const [rx, ry] = at(i / n);
      const X = Math.round(c.X(rx));
      for (let o = 0; o < 2; o += 0.5 / d) {
        const Y = Math.round(c.Y(ry + o - 1));
        c.buf.set(X, Y, o < 0.8 ? P.earth[2]! : P.earth[4]!);
      }
    }
    const k = Math.max(1, Math.round(Math.abs(gx) / 38) - 1);
    for (let i = 1; i <= k; i++) {
      const t = i / (k + 1) + (hash1(i, seed + 31) - 0.5) * 0.06;
      const [ax, ay] = at(t);
      const swing = Math.sin(ph + i * 1.25) * 2.8;
      const lx = ax + swing;
      const white = (i + Math.round(hash1(0, seed + 32) * 2)) % 2 === 0;
      const r = 5.4, hh = 15.0, top = ay + 3.5;
      for (let s = 0; s < 3.8; s += 0.5 / d) {
        const st = s / 3.8;
        c.buf.set(Math.round(c.X(ax + swing * st)), Math.round(c.Y(ay + s)), P.ink[0]!);
      }
      const flick = 0.06 * Math.cos(ph * 2 + i * 1.9);
      const Ya = Math.floor(c.Y(top)), Yb = Math.ceil(c.Y(top + hh + 6));
      const Xa = Math.floor(c.X(lx - r - 3)), Xb = Math.ceil(c.X(lx + r + 3));
      for (let Y = Ya; Y < Yb; Y++) for (let X = Xa; X < Xb; X++) {
        const vv = (c.ly(Y + 0.5) - top) / hh;
        if (vv > 1.0) {
          if (vv > 1.38) continue;
          const tv = (vv - 1.0) / 0.38;
          const tx = lx + swing * 0.7 * tv;
          if (Math.abs(c.lx(X + 0.5) - tx) < 1.1) c.buf.set(X, Y, tv < 0.25 ? P.gold[1]! : P.red[3]!);
          continue;
        }
        const u = (c.lx(X + 0.5) - (lx - r)) / (2 * r);
        const kx = Math.abs(u - 0.5) * 2;
        if (vv < 0.1 || vv > 0.9) {
          if (kx < 0.62) c.buf.set(X, Y, P.lacquer[3]!);
          continue;
        }
        if (kx > Math.sqrt(Math.max(0, 1 - Math.pow(vv * 2 - 1, 2))) * 1.05) continue;
        const core = Math.hypot(u - 0.42, (vv - 0.5) * 1.3);
        let col: number;
        if (core < 0.22 + flick) col = tone(P.ember, clamp(0.18 + core * 2.4 - flick, 0.04, 0.90), X, Y, 0.3);
        else if (d >= 1 && Math.abs(((vv * 5) % 1) - 0.5) < 0.1) col = white ? P.paper[3]! : P.umber[4]!;
        else col = white ? tone(P.paper, u < 0.3 ? 0.12 : u < 0.7 ? 0.32 : 0.60, X, Y, 0.3) : crimsonPx(u < 0.3 ? 0.22 : u < 0.7 ? 0.44 : 0.74, X, Y);
        c.buf.set(X, Y, col);
      }
      // Alternating delicate fluttering prayer slip (tanzaku) tucked halfway to the next lantern (Round 39 P19)
      if (i < k) {
        const tm = (i + 0.5) / (k + 1);
        const [mx, my] = at(tm);
        const mSwing = Math.sin(ph + i * 1.65 + 0.8) * 2.2;
        const slipH = 9.5;
        const Ya2 = Math.floor(c.Y(my + 1)), Yb2 = Math.ceil(c.Y(my + 2 + slipH));
        const Xa2 = Math.floor(c.X(mx - 5)), Xb2 = Math.ceil(c.X(mx + 6));
        for (let Y = Ya2; Y < Yb2; Y++) for (let X = Xa2; X < Xb2; X++) {
          const sy = c.ly(Y + 0.5) - (my + 1);
          if (sy < 0 || sy > slipH) continue;
          const vt = sy / slipH;
          const sx = mx + mSwing * vt + Math.sin(ph - vt * 2.4 + i) * 0.9 * vt;
          const dx = c.lx(X + 0.5) - sx;
          if (Math.abs(dx) > 1.45) continue;
          if (sy < 1.3) { c.buf.set(X, Y, P.gold[1]!); continue; }
          c.buf.set(X, Y, i % 2 === 0 ? (dx < 0 ? P.paper[0]! : P.paper[2]!) : (dx < 0 ? P.red[2]! : P.red[4]!));
        }
      }
    }
  },
});

export interface GateLifeP {
  kind: "torii" | "paifang";
  span: number;
  h: number;
  pw?: number;
  legs?: boolean;
  hasGarland?: boolean;
  key?: number;
  phase?: number;
  frame?: number;
}

/**
 * Live 8-frame swaying Gate Road shrine & imperial lanterns hanging cleanly beneath:
 * - Ryōbu Torii (`legs: true`): pair of sculpted crimson/paper lanterns under both flanking side-leg jade roofs
 * - Ceremonial Paifang (`kind: "paifang"`): pair of imperial lanterns under the flanking lower side-roof eaves
 * - Tunnel Torii (`!legs`, paired with `noLantern: true` on `op.gate` -> ZERO ghost doubles!): swaying pillar-hook temple lantern!
 */
export const gateLife = definePainter<GateLifeP>("op.gatelife", {
  bounds(p) {
    const pw = pwOf(p);
    if (p.kind === "paifang") {
      const reach = Math.ceil(pw * 2.1 + 16);
      return [-reach, -p.h + 52, reach, -p.h + 132];
    }
    const T = toriiDims({ span: p.span, h: p.h, pw });
    if (p.legs) {
      const reach = Math.ceil(T.legD + Math.abs(0.07) * T.half + T.legR * 3.2 + 16);
      return [-reach, -T.legH - 6, reach, -T.legH + 46];
    }
    const reach = Math.ceil(pw * 1.45 + 0.07 * T.half + 18);
    const y0 = T.nukiY + T.nukiH * 0.28;
    return [-reach, y0 - 4, reach, y0 + 40];
  },
  paint(c, p) {
    const pw = pwOf(p);
    const key = Math.round(p.key ?? c.seed);
    const s = turnOf(p, key);
    const f = (p.frame ?? 0) % 8;
    const ph = ((f / 8) + (p.phase ?? 0)) * Math.PI * 2;
    const half = p.span / 2;

    const paintLantern = (ax: number, ay: number, r: number, hh: number, isWhite: boolean, lOff: number): void => {
      const lph = ph + lOff * Math.PI * 2;
      const swing = Math.sin(lph) * 2.4 + Math.sin(lph * 2 + 0.7) * 0.4;
      const flick = 0.07 * Math.cos(lph * 2 + 1.1);
      const cordLen = 4.6;
      const lx = ax + swing;
      const top = ay + cordLen;
      // Swinging dark iron chain/cord
      const cSteps = Math.max(4, Math.ceil(cordLen * c.d * 1.6));
      for (let i = 0; i <= cSteps; i++) {
        const ct = i / cSteps;
        c.buf.set(Math.round(c.X(ax + swing * ct * 0.88)), Math.round(c.Y(ay + cordLen * ct)), P.ink[0]!);
      }
      // Sculpted glowing lantern body + gold collar & fluttering crimson silk tassel
      const Ya = Math.floor(c.Y(top - 1)), Yb = Math.ceil(c.Y(top + hh + 9.5));
      const Xa = Math.floor(c.X(lx - r - 3)), Xb = Math.ceil(c.X(lx + r + 3));
      for (let Y = Ya; Y < Yb; Y++) for (let X = Xa; X < Xb; X++) {
        const ly = c.ly(Y + 0.5);
        const vv = (ly - top) / hh;
        if (vv < 0) continue;
        if (vv > 1.0) {
          const dy = ly - (top + hh);
          if (dy > 8.8) continue;
          const tv = dy / 8.8;
          const tx = lx + swing * 0.22 + tv * (swing * 0.65 + Math.sin(lph - dy * 0.28) * 1.2);
          const dx = c.lx(X + 0.5) - tx;
          if (dy < 1.5) {
            if (Math.abs(dx) <= 1.5) c.buf.set(X, Y, Math.abs(dx) < 0.6 ? P.gold[0]! : P.gold[2]!);
            continue;
          }
          const hwT = dy < 6.4 ? 1.25 : 0.75;
          if (Math.abs(dx) <= hwT) c.buf.set(X, Y, dx < 0 ? P.red[2]! : P.red[4]!);
          continue;
        }
        const u = (c.lx(X + 0.5) - (lx - r)) / (2 * r);
        const kx = Math.abs(u - 0.5) * 2;
        if (vv < 0.13 || vv > 0.87) {
          if (kx < 0.64) c.buf.set(X, Y, vv < 0.08 ? P.bronze[2]! : P.lacquer[3]!);
          continue;
        }
        const env = Math.sqrt(Math.max(0, 1 - Math.pow(vv * 2 - 1, 2))) * 1.04;
        if (kx > env) continue;
        if (kx > env - 0.16) { c.buf.set(X, Y, P.umber[5]!); continue; }
        const core = Math.hypot(u - 0.44, (vv - 0.5) * 1.25);
        let col: number;
        if (core < 0.26 + flick) col = tone(P.ember, clamp(0.14 + core * 2.2 - flick, 0.04, 0.86), X, Y, 0.26);
        else if (Math.abs(((vv * 4.5) % 1) - 0.5) < 0.09) col = isWhite ? P.paper[3]! : P.umber[4]!;
        else col = isWhite ? tone(P.paper, u < 0.3 ? 0.12 : u < 0.7 ? 0.30 : 0.58, X, Y, 0.28) : crimsonPx(u < 0.3 ? 0.20 : u < 0.7 ? 0.42 : 0.72, X, Y);
        c.buf.set(X, Y, col);
      }
    };

    if (p.kind === "paifang") {
      // Flanking lower side-roof eave brackets on the near side of the ceremonial Paifang
      const eaveY = -p.h + 71;
      const reach = pw * 1.34;
      paintLantern(-reach, eaveY, 5.4, 15.2, false, 0.00);
      paintLantern(reach,  eaveY, 5.4, 15.2, true,  0.46);
      return;
    }

    const T = toriiDims({ span: p.span, h: p.h, pw });
    const zNear = -half;
    if (p.legs) {
      // Pair of swaying shrine lanterns under the near side's outer upturned ryōbu leg jade gable eave tips (clear of columns!)
      const zc = zNear - T.legR * 1.1;
      const xOff = s * zc;
      const capY = -T.legH + 1;
      paintLantern(-T.legD + xOff - T.legR * 2.6, capY, 5.2, 14.4, false, 0.10);
      paintLantern(T.legD + xOff + T.legR * 2.3,  capY, 5.2, 14.4, true,  0.58);
      return;
    }

    // Tunnel Torii near-pillar iron hook lantern (exact match to op.gate lines 496-500, zero ghost doubles!)
    const corbelY = T.nukiY + T.nukiH * 0.28;
    const corbelReach = pw * 0.94;
    const lDir = p.hasGarland ? -1 : 1;
    const hookReach = lDir < 0 ? corbelReach * 1.24 : corbelReach * 1.06;
    const lhx = s * zNear + lDir * hookReach;
    paintLantern(lhx, corbelY + 2, 4.7, 13.8, false, 0.22);
  },
});
