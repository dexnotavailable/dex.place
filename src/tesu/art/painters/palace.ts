// The Ink Palace in side view: black lacquer, gold ridges, vermilion columns, one red seal.
// The Hall of Works is a long, three-tier hall on a stone platform at て's corner; its
// entrance is at the west end, between twin gate towers with cable stays and festival
// banners (GDK A.3, "Frame, front"; the Liyue gate reference turned side-on).

import { definePainter, type PaintCtx } from "../painter.ts";
import { P } from "../palette.ts";
import { bayer4, clamp, hash, tone, vnoise } from "../raster.ts";

/** Fills a level-1 rectangle with a per-pixel colour. */
function fill(c: PaintCtx, x0: number, y0: number, x1: number, y1: number, col: (x: number, y: number, u: number, v: number) => number): void {
  const X0 = Math.round(c.X(x0)), X1 = Math.round(c.X(x1)), Y0 = Math.round(c.Y(y0)), Y1 = Math.round(c.Y(y1));
  for (let y = Math.max(Y0, c.buf.oy); y < Math.min(Y1, c.buf.y1); y++) {
    for (let x = Math.max(X0, c.buf.ox); x < Math.min(X1, c.buf.x1); x++) {
      const v = col(x, y, (x - X0 + 0.5) / Math.max(1, X1 - X0), (y - Y0 + 0.5) / Math.max(1, Y1 - Y0));
      if (v) c.buf.set(x, y, v);
    }
  }
}

/**
 * A sweeping tiled roof seen from the side: eave line at y (the lowest edge), x0..x1 at the
 * eave, rising `rh` to a ridge with a gold crest; the eave corners turn up.
 */
function roof(c: PaintCtx, x0: number, x1: number, y: number, rh: number, inset = 0.32, ridgeOrn = true): void {
  const steps = Math.max(2, Math.ceil(rh * c.d));
  for (let i = 0; i <= steps; i++) {
    const u = i / steps; // 0 at the eave, 1 at the ridge
    const ly = y - u * rh;
    const span = (x1 - x0) / 2;
    const cx = (x0 + x1) / 2;
    // a concave sweep: steep near the ridge, flat at the eave, the corners turned up
    const halfW = span * (1 - inset * Math.pow(u, 0.7));
    const lift = u < 0.22 ? (1 - u / 0.22) * rh * 0.32 : 0;
    const Y = Math.round(c.Y(ly));
    const xa = Math.round(c.X(cx - halfW)), xb = Math.round(c.X(cx + halfW));
    for (let x = xa; x < xb; x++) {
      const k = Math.abs(c.lx(x + 0.5) - cx) / Math.max(1, halfW);
      // only the turned-up corner rows reach past the eave line at the ends
      if (lift > 0 && k > 0.92 && hash(i, 0, 3) < 0) continue;
      const course = Math.floor(u * rh / 7) % 2;
      let col = tone(P.tile, clamp(0.22 + 0.5 * (1 - u) + course * 0.1, 0, 1), x, Y, 0.3);
      if (i === steps) col = P.gold[1]!;
      else if (i >= steps - Math.max(1, Math.round(5 * c.d))) col = P.gold[2 + (x % 2)]!;
      if (x === xa || x === xb - 1) col = P.ink[0]!;
      c.buf.set(x, Y, col);
    }
    // the upturned corners
    if (lift > 0) {
      for (const side of [-1, 1]) {
        const ex = cx + side * halfW;
        const X = Math.round(c.X(ex + side * 4)), Y2 = Math.round(c.Y(ly - lift));
        c.buf.set(X, Y2, P.ink[0]!);
        c.buf.set(X, Y2 + 1, P.tile[3]!);
      }
    }
  }
  // the eave's underside: a dark band of rafter ends
  fill(c, x0 + 6, y, x1 - 6, y + 9, (x, _y, _u, v) => (v < 0.4 ? P.ink[0]! : (x & 3) === 0 ? P.gold[3]! : P.lacquer[3]!));
  if (ridgeOrn) {
    // gold finials at the ridge's ends
    const cx = (x0 + x1) / 2, halfW = ((x1 - x0) / 2) * (1 - inset);
    for (const side of [-1, 1]) {
      fill(c, cx + side * halfW - 7, y - rh - 22, cx + side * halfW + 7, y - rh + 2, (_x, _yy, u) => (u < 0.4 ? P.gold[1]! : P.gold[3]!));
    }
  }
}

/** A storey: stone or timber, vermilion columns, black lacquer lattice between them, gold trims. */
function storey(c: PaintCtx, x0: number, x1: number, y0: number, y1: number, bay: number, lattice = true): void {
  fill(c, x0, y0, x1, y1, (x, y, _u, v) => {
    const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
    const inBay = ((lx - x0) % bay + bay) % bay;
    const col = inBay < 16;
    if (x === Math.round(c.X(x0)) || x === Math.round(c.X(x1)) - 1) return P.ink[0]!;
    if (col) return tone(P.red, inBay < 5 ? 0.15 : inBay < 11 ? 0.4 : 0.7, x, y, 0.3);
    // gold trim under the eave and a rail band at the base
    if (v < 0.04 || (v > 0.86 && v < 0.89)) return P.gold[2]!;
    if (v > 0.89) return tone(P.lacquer, 0.7, x, y, 0.3);
    if (!lattice || c.d < 0.5) return tone(P.lacquer, 0.45 + 0.1 * bayer4(x, y), x, y, 0.3);
    // lattice: a grid of thin gold-brown bars over dark paper
    const gx = (inBay - 16) % 18, gy = (ly - y0) % 18;
    if (gx < 2 || gy < 2) return P.lacquer[1]!;
    return tone(P.lacquer, 0.6 + 0.2 * (gy / 18), x, y, 0.3);
  });
}

export interface PalaceP {
  /** Length of the hall, level-1 px; the anchor is the floor line at its west end. */
  w: number;
  /** Ground storey height, upper storey, top pavilion (px). */
  h0: number;
  h1: number;
  h2: number;
  /** The entrance: x from the west end, width, height (px). */
  door: [number, number, number];
}

export const palace = definePainter<PalaceP>("palace", {
  bounds(p) {
    return [-180, -(p.h0 + p.h1 + p.h2 + 760), p.w + 180, 60];
  },
  paint(c, p) {
    const w = p.w;
    // heights: each storey sits on the roof below it; roofs are drawn last, top tier first,
    // so each one laps over the foot of the storey above
    const r0 = 250, r1 = 240, r2 = 300;
    const g0 = -p.h0;
    const s1 = 150;
    const g1top = g0 - r0 * 0.62;
    const g1 = g1top - p.h1;
    const s2 = w * 0.32;
    const g2top = g1 - r1 * 0.62;
    const g2 = g2top - p.h2;
    // the stone platform the hall stands on
    fill(c, -40, 0, w + 40, 48, (x, y, _u, v) => (y === Math.round(c.Y(0)) ? P.stone[0]! : tone(P.stone, v < 0.15 ? 0.15 : 0.45 + 0.2 * v + (((c.lx(x) / 60) | 0) % 2) * 0.06, x, y, 0.3)));
    // the storeys, top down
    storey(c, s2, w - s2, g2, g2top, 128);
    storey(c, s1, w - s1, g1, g1top, 154);
    storey(c, 0, w, g0, 0, 154);
    // bracket friezes under each eave: gold and teal-blue clusters
    const frieze = (x0: number, x1: number, y: number): void => {
      fill(c, x0 + 8, y, x1 - 8, y + 26, (x, _yy, _u, v) => {
        const lx = c.lx(x + 0.5);
        const k = ((lx - x0) % 38 + 38) % 38;
        if (v < 0.2) return P.lacquer[3]!;
        if (k < 20 && v < 0.75) return v < 0.45 ? P.gold[2]! : P.blue[2]!;
        if (k < 26) return P.red[3]!;
        return P.lacquer[2]!;
      });
    };
    frieze(0, w, g0);
    frieze(s1, w - s1, g1);
    frieze(s2, w - s2, g2);
    // a balcony rail along the gallery's foot
    fill(c, s1 - 24, g1top - 16, w - s1 + 24, g1top - 2, (x, _y, _u, v) => (v < 0.25 ? P.red[2]! : ((x >> 2) & 1) === 0 ? P.red[4]! : 0));
    // the entrance: a deep red portal with gold studs and warm light at the seam
    const [dx, dw, dh] = p.door;
    fill(c, dx - 14, -dh - 14, dx + dw + 14, 0, (_x, _y, u, v) => (u < 0.06 || u > 0.94 || v < 0.06 ? P.gold[2]! : 0));
    fill(c, dx, -dh, dx + dw, 0, (x, y, u, v) => {
      const seam = Math.abs(u - 0.5) < 0.02;
      if (seam) return v > 0.1 ? P.gold[0]! : P.gold[1]!;
      const stud = c.d >= 0.5 && ((x - Math.round(c.X(dx))) % Math.max(2, Math.round(16 * c.d))) === 6 && ((y - Math.round(c.Y(-dh))) % Math.max(2, Math.round(16 * c.d))) === 6;
      if (stud) return P.gold[1]!;
      return tone(P.red, 0.3 + 0.35 * v + (u < 0.5 ? 0 : 0.1), x, y, 0.4);
    });
    roof(c, dx - 40, dx + dw + 40, -dh - 18, 38, 0.2, false);
    // the red seal under the top eave
    const sealX = w / 2;
    fill(c, sealX - 30, g2 + 34, sealX + 30, g2 + 94, (x, y, u, v) => (u < 0.08 || u > 0.92 || v < 0.08 || v > 0.92 ? P.gold[1]! : tone(P.red, 0.3 + 0.2 * v, x, y, 0.3)));
    // the roofs, top tier first
    roof(c, s2 - 130, w - s2 + 130, g2, r2, 0.42);
    roof(c, s1 - 110, w - s1 + 110, g1, r1, 0.22);
    roof(c, -110, w + 110, g0, r0, 0.16);
    // lanterns under the first eave, every other bay
    if (c.d >= 0.25) {
      for (let lx = 77; lx < w - 40; lx += 308) {
        fill(c, lx - 10, g0 + 40, lx + 10, g0 + 70, (x, y, u, v) => (v < 0.12 || v > 0.88 ? P.gold[3]! : tone(P.red, u < 0.35 ? 0.05 : u < 0.7 ? 0.25 : 0.5, x, y, 0.3)));
        fill(c, lx - 1, g0 + 26, lx + 1, g0 + 40, () => P.ink[0]!);
      }
    }
  },
});

export interface TowerP {
  /** Height to the top of the cap roof, px; the anchor is its foot. */
  h: number;
  /** Width of the post, px. */
  w?: number;
}

/** A gate tower: a tall square post of lacquer and vermilion with a little roof and a lantern. */
export const gatetower = definePainter<TowerP>("gatetower", {
  bounds(p) {
    const w = p.w ?? 70;
    return [-w - 30, -p.h - 60, w + 30, 4];
  },
  paint(c, p) {
    const w = p.w ?? 70;
    const half = w / 2;
    // the body: a stone foot, a vermilion post with lacquer panels, gold bands
    fill(c, -half - 6, -40, half + 6, 0, (x, y, u, v) => tone(P.stone, v < 0.1 ? 0.1 : u < 0.3 ? 0.3 : u < 0.75 ? 0.5 : 0.8, x, y, 0.3));
    fill(c, -half, -p.h + 70, half, -40, (x, y, u, v) => {
      if (u < 0.06 || u > 0.94) return P.ink[0]!;
      const band = Math.abs((v * 9) % 1 - 0.5) < 0.04;
      if (band) return P.gold[2]!;
      const panel = u > 0.22 && u < 0.78;
      if (panel) return tone(P.lacquer, 0.4 + 0.25 * u, x, y, 0.3);
      return tone(P.red, u < 0.15 ? 0.15 : u < 0.5 ? 0.38 : 0.68, x, y, 0.3);
    });
    // a round window with warm light
    const wy = -p.h + 150;
    fill(c, -14, wy - 14, 14, wy + 14, (x, y) => {
      const dx = c.lx(x + 0.5), dy = c.ly(y + 0.5) - wy;
      const r = Math.hypot(dx, dy);
      if (r > 14) return 0;
      return r > 11 ? P.gold[2]! : r > 8 ? P.ink[0]! : P.gold[0]!;
    });
    roof(c, -half - 34, half + 34, -p.h + 70, 58, 0.3);
  },
});

export interface StayP {
  /** The far end of the cable, level-1 px from the anchor (the tower's top). */
  dx: number;
  dy: number;
}

/** A cable stay: a taut dark line with a slight sag, tied off with a red tassel. */
export const stay = definePainter<StayP>("stay", {
  bounds(p) {
    return [Math.min(0, p.dx) - 6, Math.min(0, p.dy) - 6, Math.max(0, p.dx) + 6, Math.max(0, p.dy) + 16];
  },
  paint(c, p) {
    const n = Math.max(4, Math.ceil(Math.hypot(p.dx, p.dy) * c.d));
    let px = c.X(0), py = c.Y(0);
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const sag = Math.sin(t * Math.PI) * Math.abs(p.dx) * 0.03;
      const x = c.X(p.dx * t), y = c.Y(p.dy * t + sag);
      c.buf.line(px, py, x, y, P.ink[0]!);
      if (c.d >= 0.5) c.buf.line(px, py + 1, x, y + 1, P.lacquer[2]!);
      px = x; py = y;
    }
  },
});

export interface BannersP {
  /** Span between the two hanging points, px; the anchor is the left one. */
  w: number;
  /** Banner drop, px. */
  drop: number;
  /** How many banners hang on the rope. */
  n?: number;
}

/** Festival banners hanging from a rope strung between two towers: long, red, gold and blue. */
export const banners = definePainter<BannersP>("banners", {
  bounds(p) {
    return [-6, -6, p.w + 6, p.drop + p.w * 0.12 + 30];
  },
  paint(c, p) {
    const n = p.n ?? 5;
    const sagAt = (lx: number): number => Math.sin((lx / p.w) * Math.PI) * p.w * 0.1;
    // the rope
    for (let lx = 0; lx <= p.w; lx += 1 / c.d) {
      const X = Math.round(c.X(lx)), Y = Math.round(c.Y(sagAt(lx)));
      c.buf.set(X, Y, P.ink[0]!);
    }
    const ramps = [P.red, P.gold, P.blue, P.paper, P.red];
    for (let i = 0; i < n; i++) {
      const bx = ((i + 0.5) / n) * p.w;
      const top = sagAt(bx);
      const bw = Math.min(46, (p.w / n) * 0.55);
      const drop = p.drop * (0.75 + 0.25 * hash(i, 1, c.seed));
      const ramp = ramps[i % ramps.length]!;
      fill(c, bx - bw / 2, top, bx + bw / 2, top + drop, (x, y, u, v) => {
        // a swallowtail hem
        const hem = Math.abs(u - 0.5) * 2;
        if (v > 1 - 0.08 * (1 - hem)) return 0;
        if (u < 0.07 || u > 0.93) return ramp[ramp.length - 1]!;
        const stripe = Math.abs(v - 0.18) < 0.03 || Math.abs(v - 0.8) < 0.03;
        if (stripe) return P.gold[1]!;
        return tone(ramp, u < 0.35 ? 0.15 : u < 0.7 ? 0.35 : 0.6, x, y, 0.3);
      });
    }
  },
});

// ---------------------------------------------------------------------------
// Yuemen 月門 night-market architecture built specifically for the curved stone ring:
// 1:1 native pixel-block parity with Ink Palace & Prize Court, mathematically seated into ringTop(x).
// ---------------------------------------------------------------------------

export interface YuemenKerbP {
  /** Local x span relative to the ring centre (anchor is RING_CX, RING_CY). */
  x0: number;
  x1: number;
  r: number;
}

/** Weathered carved limestone coping & stepped ashlar edge crowning the walkable arc of Yuemen's ring. */
export const yuemenKerb = definePainter<YuemenKerbP>("yuemen.kerb", {
  bounds(p) {
    const edge = Math.max(Math.abs(p.x0), Math.abs(p.x1));
    const low = -Math.sqrt(Math.max(0, p.r * p.r - edge * edge)) + 34;
    return [p.x0 - 6, -p.r - 4, p.x1 + 6, low];
  },
  paint(c, p) {
    const r = p.r;
    const X0 = Math.max(c.buf.ox, Math.floor(c.X(p.x0)));
    const X1 = Math.min(c.buf.x1, Math.ceil(c.X(p.x1)));
    for (let x = X0; x < X1; x++) {
      const lx = c.lx(x + 0.5);
      if (Math.abs(lx) >= r - 2) continue;
      const topY = -Math.sqrt(r * r - lx * lx);
      // arc length along the ring so stone joints run perpendicular to the slope
      const s = r * Math.asin(clamp(lx / r, -0.99, 0.99));
      const endFade = Math.min(1, Math.min(lx - p.x0, p.x1 - lx) / 36);
      const subDepth = 10 + Math.round((11 + 7 * hash(Math.floor(s / 48), 3, 701)) * endFade);
      const Y0 = Math.max(c.buf.oy, Math.floor(c.Y(topY - 1)));
      const Y1 = Math.min(c.buf.y1, Math.ceil(c.Y(topY + subDepth)));
      for (let y = Y0; y < Y1; y++) {
        const depth = c.ly(y + 0.5) - topY;
        if (depth < 0 || depth > subDepth) continue;
        // top coping course (0..8 px)
        if (depth < 8.5) {
          const blkI = Math.floor(s / 46);
          const inB = ((s % 46) + 46) % 46;
          if (depth > 7.3) {
            c.buf.set(x, y, P.karst[7]!);
            continue;
          }
          if (inB < 1.3) {
            c.buf.set(x, y, P.karst[6]!);
            continue;
          }
          const shift = (hash(blkI, 1, 703) - 0.5) * 0.14;
          const rough = (hash(Math.floor(s / 3), Math.floor(depth / 2), 705) - 0.5) * 0.10;
          const lit = depth < 1.8 ? 0.12 : depth < 5.5 ? 0.32 : 0.52;
          c.buf.set(x, y, tone(P.karst, clamp(lit + shift + rough, 0.08, 0.90), x, y, 0));
          continue;
        }
        // stepped lower ashlar apron blending down into the ring face
        const row = depth < 17 ? 0 : 1;
        const off = row * 24;
        const blkI = Math.floor((s + off) / 52);
        const inB = (((s + off) % 52) + 52) % 52;
        const inR = row === 0 ? depth - 8.5 : depth - 17;
        const stepBot = row === 0 ? 8.5 : subDepth - 17;
        if (inR > stepBot - 1.1) continue;
        if (inB < 1.3 || inR < 1.2) {
          if (hash(blkI, row + 9, 709) > 0.72) c.buf.set(x, y, P.pine[4]!);
          else c.buf.set(x, y, P.karst[7]!);
          continue;
        }
        const shift = (hash(blkI, row + 5, 711) - 0.5) * 0.18;
        const grain = (hash(Math.floor(s / 3), Math.floor(depth / 3), 713) - 0.5) * 0.10;
        const base = (row === 0 ? 0.44 : 0.52) + (inR < 2.2 ? -0.10 : 0) + shift + grain;
        c.buf.set(x, y, tone(P.karst, clamp(base, 0.16, 0.92), x, y, 0));
      }
    }
  },
});

export interface YuemenStallP {
  /** Pavilion body width and height above its level wooden floor (px). */
  w: number;
  h: number;
  /** Stone ring centre (rx, ry) relative to the stall's anchor (x, ringTop(x)), and ring radius r. */
  rx: number;
  ry: number;
  r: number;
  /** Visual variant (0..3) so no two market stalls look identical. */
  variant?: number;
  /** Skip static eave lanterns so live swaying lantern sprites replace them cleanly with zero ghost doubles (Round 25 W4). */
  noLanterns?: boolean;
  /** Skip static split doorway noren curtain so live billowing `tsuji.shojiglow` replaces it with zero doubles (Round 36 P16). */
  noNoren?: boolean;
}

/**
 * A folded daytime Yuemen night-market stall perched level atop a curved-ring-hugging coursed stone
 * retaining terrace: emerald-jade/slate concave tiled roof, dark-cedar posts, folded timber shutters,
 * rolled dyed cloth awning, wooden plaque, and cloth-draped market crates.
 */
export const yuemenStall = definePainter<YuemenStallP>("yuemen.stall", {
  bounds(p) {
    const hw = p.w / 2;
    const gAt = (lx: number): number => p.ry - Math.sqrt(Math.max(0, p.r * p.r - (lx - p.rx) * (lx - p.rx)));
    const topG = Math.min(gAt(-hw - 8), gAt(hw + 8));
    const botG = Math.max(gAt(-hw - 8), gAt(hw + 8));
    const floorY = Math.min(-4, topG + 2);
    return [-hw - 36, floorY - p.h - 46, hw + 36, botG + 18];
  },
  paint(c, p) {
    const v = (p.variant ?? 0) % 4;
    const hw = p.w / 2;
    const gAt = (lx: number): number => p.ry - Math.sqrt(Math.max(0, p.r * p.r - (lx - p.rx) * (lx - p.rx)));
    // place the wooden stall floor level right at the uphill side of the stall so nothing ever sinks or floats
    const gL = gAt(-hw), gR = gAt(hw);
    const floorY = Math.min(-4, Math.min(gL, gR) + 4);
    const maxBot = Math.max(gL, gR) + 12;
    const bodyH = Math.round(p.h * 0.66);
    const roofH = Math.round(p.h * 0.34);
    const eaveY = floorY - bodyH;
    const seed = c.seed + v * 37;

    // 1. Curved-ring-hugging weathered stone retaining terrace (floorY down to gAt(lx) + 10)
    const pHW = hw + 8;
    const tallSide = gL > gR ? -1 : 1;
    const maxDrop = Math.max(gL, gR) - floorY;
    fill(c, -pHW, floorY, pHW, maxBot, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const g = gAt(lx);
      if (ly > g + 9) return 0;
      const inL = lx + pHW, inR = pHW - lx;
      // soft contact shadow right where the retaining wall sits on the stone ring
      if (ly > g + 5.5) return P.karst[7]!;
      // dark perimeter contour
      if (inL < 1.3 || inR < 1.3) return P.karst[7]!;
      // beveled top stone coping slab
      const dy = ly - floorY;
      if (dy < 7.5) {
        if (dy > 6.3) return P.karst[7]!;
        const joint = (((lx + 53 + v * 17) % 38) + 38) % 38 < 1.2;
        if (joint) return P.karst[6]!;
        const grain = (hash(Math.floor(lx / 3), Math.floor(dy / 2), seed + 3) - 0.5) * 0.12;
        return tone(P.stone, clamp((dy < 1.8 ? 0.10 : dy < 4.5 ? 0.30 : 0.52) + grain, 0.05, 0.92), x, y, 0.22);
      }
      // arched stone under-terrace storage nook on steep downhill plinths
      if (maxDrop > 34) {
        const acx = tallSide * hw * 0.36;
        const ar = Math.min(20, maxDrop * 0.36);
        const ay0 = floorY + 18 + ar;
        const adx = lx - acx, ady = ly - ay0;
        const inArch = Math.abs(adx) < ar && (ady >= 0 || Math.hypot(adx, ady) < ar) && ly < g + 2;
        if (inArch) {
          const rim = ady < 0 ? ar - Math.hypot(adx, ady) : ar - Math.abs(adx);
          if (rim < 2.2) return P.karst[7]!;
          // shadowed stacked timber crate tucked inside the stone arch
          if (ly > g - 16 && Math.abs(adx) < ar * 0.65) {
            return tone(P.umber, 0.55 + (adx > 0 ? 0.18 : 0), x, y, 0.22);
          }
          return tone(P.ink, clamp(0.15 + (ly - (ay0 - ar)) / 50 * 0.3, 0.05, 0.65), x, y, 0.2);
        }
      }
      // coursed weathered ashlar masonry blocks with staggered mortar joints & crevice pine moss
      const rowH = 12;
      const ri = Math.floor((dy - 7.5) / rowH);
      const inY = (dy - 7.5) - ri * rowH;
      const bw = 28 + (ri % 2) * 8;
      const ox = (ri % 2) * 14 + v * 7;
      const bi = Math.floor((lx + ox) / bw);
      const inX = (((lx + ox) % bw) + bw) % bw;
      if (inY < 1.3 || inX < 1.3) {
        if (ly > g - 14 && hash(bi, ri, seed + 11) > 0.52) return P.pine[4]!;
        return P.karst[7]!;
      }
      // damp dark pine moss clinging near the ring foot
      if (ly > g - 6 && hash(Math.floor(lx / 3), Math.floor(ly / 2), seed + 13) > 0.62) {
        return tone(P.pine, 0.35 + (ly - (g - 6)) / 14 * 0.4, x, y, 0.22);
      }
      const bTone = (hash(bi, ri, seed + 17) - 0.5) * 0.22;
      const bev = inY < 2.6 ? -0.10 : inX < 2.4 ? -0.06 : inX > bw - 2.4 ? 0.10 : 0;
      const eShade = lx > pHW - 12 ? 0.12 : lx < -pHW + 12 ? -0.08 : 0;
      const grain = (hash(Math.floor(lx / 3), Math.floor(ly / 3), seed + 19) - 0.5) * 0.10;
      const damp = ly > g - 10 ? 0.14 : 0;
      return tone(P.stone, clamp(0.46 + bTone + bev + eShade + grain + damp, 0.14, 0.95), x, y, 0.22);
    });

    // 2. Timber pavilion body: dark-lacquer back wall, folded daytime wooden shutters, warm transom lattice, counter
    const postW = 9;
    fill(c, -hw, eaveY, hw, floorY, (x, y, u, vv) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      // outer timber posts with crisp dark contours & wood grain
      const inLeftPost = lx < -hw + postW;
      const inRightPost = lx > hw - postW;
      const hasMidPost = p.w >= 162 && Math.abs(lx - hw * 0.12) < 4;
      if (inLeftPost || inRightPost || hasMidPost) {
        const pu = inLeftPost ? (lx + hw) / postW : inRightPost ? (lx - (hw - postW)) / postW : (lx - (hw * 0.12 - 4)) / 8;
        if (pu < 0.12 || pu > 0.88) return P.umber[5]!;
        // antique bronze bracket collars near top & foot of posts
        if (vv < 0.10 || vv > 0.90) return tone(P.bronze, pu < 0.45 ? 0.26 : 0.62, x, y, 0.22);
        const gr = (hash(Math.floor(lx / 2), Math.floor(ly / 6), seed + 23) - 0.5) * 0.12;
        const eSh = vv < 0.22 ? 0.18 : 0;
        const colRamp = v === 1 ? P.red : P.timber;
        const base = v === 1 ? (pu < 0.4 ? 0.52 : pu < 0.72 ? 0.72 : 0.88) : (pu < 0.4 ? 0.34 : pu < 0.72 ? 0.56 : 0.78);
        return tone(colRamp, clamp(base + gr + eSh, 0.22, 0.96), x, y, 0.22);
      }
      // top frieze beam directly under the eaves
      if (vv < 0.16) {
        if (vv > 0.14) return P.umber[5]!;
        return tone(P.lacquer, vv < 0.05 ? 0.42 : 0.68, x, y, 0.22);
      }
      // upper shoji lattice transom (0.16..0.38): muted warm daylight/incense interior glow through timber muntins
      if (vv < 0.38) {
        if (vv > 0.36) return P.umber[5]!;
        const gx = (((lx + 40) % 10) + 10) % 10;
        const gy = (((ly - eaveY) % 9) + 9) % 9;
        if (gx < 1.8 || gy < 1.6) return P.umber[4]!;
        const shade = vv < 0.27 ? 0.32 * (1 - (vv - 0.16) / 0.11) + 0.10 : 0;
        return tone(P.paper, clamp(0.32 + u * 0.20 + shade, 0.18, 0.88), x, y, 0.22);
      }
      // wooden counter ledge separating upper folded shutters from lower wainscoting (0.64..0.72)
      if (vv >= 0.64 && vv < 0.72) {
        if (vv < 0.655 || vv > 0.705) return P.umber[5]!;
        return tone(P.timber, vv < 0.68 ? 0.22 : 0.56, x, y, 0.22);
      }
      // folded daytime storm shutters (0.38..0.64): vertical slatted cedar boards with iron locking bar
      if (vv < 0.64) {
        // dark horizontal iron locking bar across the folded shutters
        if (Math.abs(vv - 0.53) < 0.025) return P.lacquer[2]!;
        const slat = (((lx + 100) % 7) + 7) % 7;
        if (slat < 1.1) return P.umber[5]!;
        const slatTone = (hash(Math.floor((lx + 100) / 7), v, seed + 29) - 0.5) * 0.14;
        const under = vv < 0.42 ? 0.18 : 0;
        return tone(P.timber, clamp(0.48 + u * 0.18 + slatTone + under, 0.24, 0.94), x, y, 0.22);
      }
      // lower paneled timber wainscot (0.72..1.0)
      const panelX = (((lx + 80) % 24) + 24) % 24;
      if (panelX < 1.8 || vv > 0.96) return P.umber[5]!;
      const inset = panelX > 4 && panelX < 20 && vv > 0.76 && vv < 0.93;
      const gr = (hash(Math.floor(lx / 3), Math.floor(ly / 3), seed + 31) - 0.5) * 0.10;
      return tone(P.lacquer, clamp((inset ? 0.58 : 0.42) + u * 0.16 + gr, 0.22, 0.94), x, y, 0.22);
    });

    // 3. Rolled-up daytime market awning lashed snugly under the eave (matching yuemen-market lore!)
    const awningRamps = [P.dusk, P.red, P.paper, P.jade];
    const awnRamp = awningRamps[v]!;
    const awnY0 = eaveY + 10, awnY1 = eaveY + 21;
    fill(c, -hw + 5, awnY0, hw - 5, awnY1, (x, y, u, vv) => {
      const lx = c.lx(x + 0.5);
      // rolled cloth cylinder contour + gentle sag between hemp lashings
      const tieDist = Math.abs(((((lx + 90) % 26) + 26) % 26) - 13);
      const bulge = Math.sin(vv * Math.PI);
      if (u < 0.015 || u > 0.985 || vv < 0.10 || vv > 0.90) return P.umber[5]!;
      // dark hemp lashing cord every 26 px pinching the rolled cloth
      if (tieDist < 1.3) return vv < 0.5 ? P.earth[1]! : P.earth[4]!;
      const fold = Math.sin(lx * 0.28) * 0.06;
      const lit = clamp(0.28 + (1 - bulge) * 0.24 + (vv > 0.55 ? 0.26 : -0.06) + u * 0.12 + fold, 0.14, 0.92);
      const tShift = v === 1 ? 0.24 : v === 0 ? 0.18 : v === 3 ? 0.16 : 0.06;
      return tone(awnRamp, clamp(lit + tShift, 0.14, 0.94), x, y, 0.22);
    });

    // 4. Wooden shop signboard plaque over center bay (dark lacquer + antique bronze border + abstract strokes)
    const signW = 36, signH = 12;
    const signY0 = eaveY + 1, signY1 = signY0 + signH;
    fill(c, -signW / 2, signY0, signW / 2, signY1, (x, y, u, vv) => {
      if (u < 0.06 || u > 0.94 || vv < 0.14 || vv > 0.86) return tone(P.bronze, vv < 0.5 ? 0.28 : 0.62, x, y, 0.2);
      // abstract gilded character glyph strokes
      const gx = Math.floor(u * 9), gy = Math.floor(vv * 5);
      if (gx >= 2 && gx <= 6 && gy >= 1 && gy <= 3 && hash(gx, gy, seed + 41) > 0.48) return P.gold[1]!;
      return P.lacquer[3]!;
    });

    // 5. Cloth-draped stacked night-market crates & stoneware jar resting flush on the wooden terrace apron
    const crX = (v % 2 === 0 ? -1 : 1) * (hw - 26);
    fill(c, crX - 16, floorY - 22, crX + 16, floorY, (x, y, u, vv) => {
      if (u < 0.05 || u > 0.95 || vv < 0.06 || vv > 0.94) return P.umber[5]!;
      // folded pale linen tarp draped over the top half of the stacked crates
      const drapeEdge = 0.48 + Math.sin(u * 14 + v) * 0.10;
      if (vv < drapeEdge) {
        if (vv > drapeEdge - 0.06) return P.umber[4]!;
        const fold = Math.sin(u * 18) * 0.08;
        return tone(P.paper, clamp(0.24 + u * 0.26 + vv * 0.24 + fold, 0.10, 0.82), x, y, 0.22);
      }
      if (u < 0.16 || u > 0.84) return tone(P.timber, 0.36 + u * 0.24, x, y, 0.22);
      return tone(P.timber, 0.48 + u * 0.22 + (Math.floor(vv * 6) % 2 ? 0.08 : 0), x, y, 0.22);
    });

    // 6. Sweeping concave glazed jade/slate tiled gable roof (1:1 Foxiang Ge & Prize Court parity!)
    const eaveHW = hw + 22;
    const ridgeHW = hw * 0.62;
    const useJade = v % 2 === 0;
    const roofRamp = useJade ? P.jade : P.tile;
    const roofDark = useJade ? P.pine[5]! : P.ink[0]!;
    // dark soffit shadow & painted timber rafter ends underneath the overhang
    fill(c, -eaveHW + 10, eaveY - 2, eaveHW - 10, eaveY + 6, (x, _y, _u, vv) => {
      if (vv > 0.78) return roofDark;
      const lx = c.lx(x + 0.5);
      const raf = (((lx + 200) % 7) + 7) % 7;
      return raf < 2.2 ? (vv < 0.5 ? P.bronze[2]! : P.timber[3]!) : roofDark;
    });
    // concave curved tiled roof slopes + bronze ridge cap & curled upturned horn finials
    const rTop = eaveY - roofH;
    fill(c, -eaveHW - 8, rTop - 10, eaveHW + 8, eaveY + 4, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const ax = Math.abs(lx);
      if (ax > eaveHW + 6) return 0;
      const u = clamp((ax - ridgeHW) / Math.max(1, eaveHW - ridgeHW), 0, 1);
      // upturned concave eaves sweeping upward cleanly at the outer tips
      const tipLift = ax > ridgeHW ? Math.pow(u, 2.2) * 11 : 0;
      const slopeTop = ax <= ridgeHW ? rTop : rTop + Math.pow(u, 0.88) * (roofH - 7) - tipLift * 0.45;
      const eaveBot = eaveY - tipLift;
      // curled chiwen horn finials at both ridge ends
      if (ly < rTop && ly >= rTop - 7 && Math.abs(ax - ridgeHW) < 4.5) {
        const lift = rTop - ly;
        const flare = (ax - ridgeHW) * (lx < 0 ? -1 : 1);
        if (Math.abs(flare - lift * 0.35) < 1.8) return lift > 4 ? P.gold[1]! : P.bronze[2]!;
      }
      if (ly < slopeTop || ly > eaveBot) return 0;
      // ridge beam & antique bronze crest along the top
      if (ly < slopeTop + 3.2 && ax <= ridgeHW + 2) {
        if (ly < slopeTop + 1.2) return P.bronze[1]!;
        return ly < slopeTop + 2.3 ? (useJade ? P.jade[1]! : P.stone[2]!) : roofDark;
      }
      // crisp dark outer roof outline & upturned eave lip
      if (ly > eaveBot - 1.5 || ax > eaveHW + 4.2 || ly < slopeTop + 1.2) return roofDark;
      // fluted vertical glazed barrel tile ribs & horizontal overlapping tile drip courses
      const colSpan = 5.4;
      const colPos = (((lx + 400) % colSpan) + colSpan) % colSpan / colSpan;
      const isGroove = colPos < 0.22;
      const isHighlight = colPos > 0.42 && colPos < 0.66;
      const course = (((ly - rTop) % 7.5) + 7.5) % 7.5;
      const isStep = course > 6.3;
      const sun = clamp(lx / Math.max(1, eaveHW), -1, 1) * 0.16;
      const vDepth = clamp((ly - rTop) / Math.max(1, roofH), 0, 1);
      // scalloped wadang drip tiles along the lower eave edge
      if (ly > eaveBot - 4.2) {
        return isGroove ? roofDark : tone(roofRamp, clamp(0.28 + sun, 0.10, 0.84), x, y, 0.20);
      }
      const shade = clamp(0.38 + vDepth * 0.18 + sun + (isGroove ? 0.34 : isHighlight ? -0.14 : 0) + (isStep ? 0.18 : 0), 0.14, 0.94);
      return tone(roofRamp, shade, x, y, 0.20);
    });

    // 7. Small sculpted eave lantern hanging cleanly from a dark timber bracket under one corner
    // (skipped when `noLanterns` is set so live `yuemen.shojiglow` owns the swaying lantern with zero ghost doubles)
    if (!p.noLanterns) {
      const lanSide = v % 2 === 0 ? 1 : -1;
      const lanX = lanSide * (hw - 4);
      const lanY0 = eaveY + 6;
      fill(c, lanX - 1, lanY0, lanX + 1, lanY0 + 7, () => P.ink[0]!);
      fill(c, lanX - 6, lanY0 + 6, lanX + 6, lanY0 + 21, (x, y) => {
        const dx = (c.lx(x + 0.5) - lanX) / 5.5, dy = (c.ly(y + 0.5) - (lanY0 + 13.5)) / 7.2;
        const d2 = dx * dx + dy * dy;
        if (d2 > 1) return 0;
        if (d2 > 0.78) return P.umber[5]!;
        if (Math.abs(dy) > 0.74) return P.lacquer[3]!;
        return tone(v % 2 === 0 ? P.paper : P.red, clamp(0.26 + (dx + 0.3) * 0.32 + Math.abs(dy) * 0.2, 0.14, 0.90), x, y, 0.22);
      });
    }
  },
});

export interface YuemenStringP {
  /** Pole x offsets relative to RING_CX (anchor is RING_CX, RING_CY). */
  poles: number[];
  r: number;
  /** Mean timber pole height above ringTop(x), px (default 168). */
  h?: number;
  /** Optional per-pole heights above ringTop(x), px (overrides `h` per pole to keep clear of overhead flume). */
  heights?: number[];
  /** Animation frame (0..7) for live swaying night-market lanterns & fluttering tassels. */
  frame?: number;
}

/**
 * Grounded Yuemen night-market lantern poles embedded flush into the curved stone ring on carved stone
 * plinths, joined by taut sagging hemp cables carrying sculpted imperial paper lanterns & pennants.
 */
export const yuemenString = definePainter<YuemenStringP>("yuemen.string", {
  bounds(p) {
    const x0 = Math.min(...p.poles), x1 = Math.max(...p.poles);
    const maxH = p.heights && p.heights.length > 0 ? Math.max(...p.heights) : (p.h ?? 168);
    const poleH = maxH + 34;
    const edge = Math.max(Math.abs(x0), Math.abs(x1));
    const low = -Math.sqrt(Math.max(0, p.r * p.r - edge * edge)) + 16;
    return [x0 - 24, -p.r - poleH, x1 + 24, low];
  },
  paint(c, p) {
    const r = p.r;
    const baseH = p.h ?? 168;
    const f = (p.frame ?? 0) % 8;
    const phase = (f / 8) * Math.PI * 2;
    const gAt = (lx: number): number => -Math.sqrt(Math.max(0, r * r - lx * lx));
    const poleTops = p.poles.map((px, i) => {
      const g = gAt(px);
      const targetH = p.heights?.[i];
      const hh = targetH !== undefined ? targetH : baseH + Math.round((hash(i, 7, 733) - 0.5) * 18);
      return { px, g, top: g - hh, hh };
    });

    // 1. Taut festive hemp lantern cables + live swaying sculpted lanterns flanking stall roofs cleanly!
    for (let i = 0; i + 1 < poleTops.length; i++) {
      const A = poleTops[i]!, B = poleTops[i + 1]!;
      const ax = A.px, ay = A.top + 10;
      const bx = B.px, by = B.top + 10;
      const span = bx - ax;
      // Tauter cable sag (0.044) so cables & lanterns float gracefully clear of stall eaves!
      const sag = Math.min(20, span * 0.044) + Math.sin(phase + i * 1.4) * 1.1;
      const ropeY = (t: number): number => ay + (by - ay) * t + sag * 4 * t * (1 - t);
      const steps = Math.max(8, Math.ceil(span * c.d * 1.4));
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        const X = Math.round(c.X(ax + span * t));
        const Y = Math.round(c.Y(ropeY(t)));
        c.buf.set(X, Y, P.ink[0]!);
        c.buf.set(X, Y + 1, P.umber[4]!);
      }
      // Hang 2 lanterns cleanly near each open pole bay (t=0.14, 0.86) so ZERO lantern overlaps any stall roof/eave!
      const lanTs = [0.14, 0.86];
      for (let j = 0; j < lanTs.length; j++) {
        const t = lanTs[j]!;
        const anchorX = ax + span * t;
        const ry0 = ropeY(t);
        const swing = Math.sin(phase + i * 1.3 + j * 2.1);
        const lx0 = anchorX + swing * 3.4;
        const rad = 10 + (j % 2);
        const drop = 5;
        // angled cord from cable to swinging lantern ring
        for (let s = 0; s <= drop + 2; s++) {
          const ct = s / (drop + 2);
          const X = Math.round(c.X(anchorX + (lx0 - anchorX) * ct));
          const Y = Math.round(c.Y(ry0 + s));
          c.buf.set(X, Y, P.ink[0]!);
        }
        const cy = ry0 + drop + rad * 1.05;
        const rx = rad, ry = rad * 1.12;
        const isCrimson = (i + j) % 2 === 0;
        const flick = 0.06 * Math.cos(phase * 2 + i * 2.3 + j * 1.7);
        // sculpted ribbed lantern globe (exact 1:1 parity with props.ts paperlantern!)
        fill(c, lx0 - rx - 1, cy - ry - 1, lx0 + rx + 1, cy + ry + 1, (x, y) => {
          const du = (c.lx(x + 0.5) - lx0) / rx, dv = (c.ly(y + 0.5) - cy) / ry;
          const d2 = du * du + dv * dv;
          if (d2 > 1) return 0;
          if (d2 > 0.80) return P.umber[5]!;
          if (Math.abs(dv) > 0.78) return dv < 0 ? (du < 0.2 ? P.bronze[2]! : P.lacquer[3]!) : P.lacquer[3]!;
          const ribU = du / Math.max(0.25, Math.sqrt(1 - dv * dv));
          if (Math.abs(Math.abs(ribU) - 0.42) < 0.08) return isCrimson ? P.umber[4]! : P.earth[3]!;
          const core = Math.hypot((du + 0.16) * 1.15, dv * 1.05);
          if (isCrimson) {
            if (core < 0.36 + flick) return tone(P.ember, clamp(core * 2.1 - flick, 0.06, 0.92), x, y, 0.22);
            return tone(P.red, clamp(0.42 + (du + 0.25) * 0.36 + Math.abs(dv) * 0.22 - flick, 0.30, 0.94), x, y, 0.22);
          }
          return tone(P.paper, clamp(0.24 + (du + 0.25) * 0.30 + Math.abs(dv) * 0.22 - flick, 0.08, 0.84), x, y, 0.22);
        });
        // bronze bead & fluttering braided crimson tassel below lantern
        fill(c, lx0 - 5, cy + ry, lx0 + 5, cy + ry + 10, (x, y) => {
          const ly = c.ly(y + 0.5) - (cy + ry);
          const vv = clamp(ly / 10, 0, 1);
          const tx = lx0 + swing * 2.6 * vv + Math.sin(phase + vv * 3 + j) * 0.9 * vv;
          const dx = c.lx(x + 0.5) - tx;
          if (vv < 0.22) return Math.abs(dx) < 1.3 ? P.bronze[2]! : 0;
          if (Math.abs(dx) > 1.1 + vv * 1.1) return 0;
          return tone(P.red, dx < 0 ? 0.62 : 0.90, x, y, 0.22);
        });
      }
      // Subtle fluttering triangular crimson/gold/jade night-market bunting pennants high on open mid-span cables (Round 39 P19)
      if (span > 320) {
        for (const [pi, pt] of [0.38, 0.50, 0.62].entries()) {
          const px0 = ax + span * pt;
          const py0 = ropeY(pt) + 1;
          const pSwing = Math.sin(phase + i * 1.5 + pi * 1.1) * 2.2;
          const pH = 11.5;
          const pW = 5.0;
          const pRamp = pi === 0 ? P.red : pi === 1 ? P.gold : P.jade;
          fill(c, px0 - pW - 4, py0, px0 + pW + 4, py0 + pH + 2, (x, y) => {
            const dy = c.ly(y + 0.5) - py0;
            if (dy < 0 || dy > pH) return 0;
            const vt = dy / pH;
            const cx = px0 + pSwing * vt * vt + Math.sin(phase - vt * 2.2 + pi) * 0.8 * vt;
            const halfW = pW * (1 - vt);
            const dx = c.lx(x + 0.5) - cx;
            if (Math.abs(dx) > halfW) return 0;
            if (dy < 1.3 || Math.abs(dx) > halfW - 1.1) return P.umber[5]!;
            return tone(pRamp, clamp(0.28 + (dx / Math.max(1, halfW)) * 0.26 + vt * 0.18, 0.14, 0.88), x, y, 0.20);
          });
        }
      }
    }

    // 2. Grounded weathered cedar poles seated on carved stone plinths sunk cleanly into ringTop(x)
    for (const [i, po] of poleTops.entries()) {
      const { px, g, top } = po;
      // chamfered stone plinth sunk 10px below ringTop(px) + crisp grounded contact AO along stone ring foot (Round 30 P10)
      fill(c, px - 14, g - 15, px + 15, g + 11, (x, y, _u, vv) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const gLoc = gAt(lx);
        if (ly > gLoc + 8.5) return 0;
        const inPlinth = lx >= px - 12 && lx <= px + 12;
        if (!inPlinth) return ly > gLoc + 4.0 && ly <= gLoc + 8.0 ? P.karst[8]! : 0;
        if (ly > gLoc + 4.5) return P.karst[8]!;
        const pu = (lx - (px - 12)) / 24;
        if (vv < 0.14 && (pu < 0.14 || pu > 0.86)) return 0;
        if (pu < 0.08 || pu > 0.92 || vv < 0.08) return P.karst[7]!;
        if (vv < 0.20) return pu < 0.55 ? P.stone[1]! : P.stone[3]!;
        if (ly > gLoc - 4 && hash(Math.floor(lx / 2), Math.floor(ly / 2), 751 + i) > 0.60) return P.pine[3]!;
        const gr = (hash(Math.floor(lx / 3), Math.floor(ly / 3), 757 + i) - 0.5) * 0.16;
        return tone(P.stone, clamp((pu < 0.35 ? 0.34 : pu < 0.72 ? 0.54 : 0.74) + gr, 0.18, 0.92), x, y, 0.22);
      });
      // sturdy cedar pole shaft with dark contour, grain, bronze collars & cast cross-tie under-shadow
      fill(c, px - 5.5, top, px + 5.5, g - 13, (x, y, u) => {
        const ly = c.ly(y + 0.5);
        if (u < 0.14 || u > 0.86) return P.umber[5]!;
        if (Math.abs(ly - (g - 22)) < 2.2 || Math.abs(ly - (top + 16)) < 2.4) {
          return tone(P.bronze, u < 0.42 ? 0.24 : u < 0.74 ? 0.54 : 0.80, x, y, 0.22);
        }
        const tieSh = ly > top + 16 && ly < top + 29 ? 0.24 * (1 - (ly - (top + 16)) / 13) : 0;
        const gr = (hash(Math.floor(x / 2), Math.floor(y / 6), 761 + i) - 0.5) * 0.14;
        return tone(P.timber, clamp((u < 0.38 ? 0.32 : u < 0.72 ? 0.54 : 0.76) + gr + tieSh, 0.20, 0.96), x, y, 0.22);
      });
      // carved horizontal top cross-tie & sloped lacquer post cap
      fill(c, px - 14, top + 11, px + 14, top + 16, (x, y, u, vv) => {
        if (u < 0.05 || u > 0.95 || vv < 0.16 || vv > 0.84) return P.umber[5]!;
        return tone(P.timber, vv < 0.45 ? 0.30 : 0.62, x, y, 0.22);
      });
      fill(c, px - 9, top - 6, px + 9, top + 1, (x, y, u, vv) => {
        if (vv < 0.35 && (u < 0.18 || u > 0.82)) return 0;
        if (u < 0.08 || u > 0.92 || vv > 0.84) return P.umber[5]!;
        return tone(P.jade, vv < 0.45 ? 0.34 : 0.66, x, y, 0.22);
      });
    }
  },
});

// ---------------------------------------------------------------------------
// Yuemen 月門 monumental carved moon-gate stone dome & timber-and-rope mountain aqueduct
// ---------------------------------------------------------------------------

export interface YuemenDomeP {
  /** Outer radius and band thickness, px; anchor at RING_CX, RING_CY. */
  r: number;
  w: number;
  /** Optional local x clip span (defaults to full upper arch [-r, r]). */
  x0?: number;
  x1?: number;
}

/**
 * Replaces the giant flat grey stone ring face underneath Yuemen Night Market with monumental
 * carved sandstone & karst masonry: radial arch voussoirs, curved lunar relief frieze with
 * antique bronze medallions, staggered stepped mountain-citadel ashlar courses, 7 recessed
 * shadowed moon-gate tunnel alcoves (with warm amber subterranean lattice windows), creeping
 * dark-pine cliff moss & ivy, and a bold carved inner moon-gate voussoir soffit rim.
 */
export const yuemenDome = definePainter<YuemenDomeP>("yuemen.dome", {
  bounds(p) {
    const x0 = p.x0 ?? -p.r - 4, x1 = p.x1 ?? p.r + 4;
    const edge = Math.min(p.r, Math.max(Math.abs(x0), Math.abs(x1)));
    const low = -Math.sqrt(Math.max(0, (p.r - p.w) * (p.r - p.w) - Math.min(edge, p.r - p.w) ** 2)) + 160;
    return [x0 - 4, -p.r - 4, x1 + 4, Math.min(p.r * 0.25, Math.max(40, low))];
  },
  paint(c, p) {
    const rOut = p.r, rIn = p.r - p.w;
    const xMin = p.x0 ?? -rOut, xMax = p.x1 ?? rOut;
    // Round 75 (W-HUNT-75-05): Unified cool weathered P.karst slate-limestone across Yuemen Dome (ZERO warm tan/4x4 Bayer!)
    const WARM_STONE = [P.karst[0]!, P.karst[1]!, P.karst[2]!, P.karst[3]!, P.karst[4]!, P.karst[5]!, P.karst[6]!];
    const COOL_STONE = [P.karst[1]!, P.karst[2]!, P.karst[3]!, P.karst[4]!, P.karst[5]!, P.karst[6]!, P.karst[7]!];
    // 7 deeply recessed vaulted stone tunnel niches carved into the upper arch masonry
    const niches = [-1080, -760, -420, 0, 420, 760, 1080].map((nx, ni) => {
      const topY = -Math.sqrt(Math.max(0, rOut * rOut - nx * nx));
      const drop = 190 + (ni % 2) * 32;
      const rw = ni === 3 ? 52 : 38 + (ni % 2) * 6;
      const rh = ni === 3 ? 96 : 74 + (ni % 2) * 10;
      return { cx: nx, cy: topY + drop + rh * 0.45, rw, rh, lit: ni === 1 || ni === 3 || ni === 5, ni };
    });

    const X0 = Math.max(c.buf.ox, Math.floor(c.X(xMin)));
    const X1 = Math.min(c.buf.x1, Math.ceil(c.X(xMax)));
    const Y0 = Math.max(c.buf.oy, Math.floor(c.Y(-rOut)));
    const Y1 = Math.min(c.buf.y1, Math.ceil(c.Y(Math.min(rOut * 0.22, -rIn + 460))));

    for (let y = Y0; y < Y1; y++) {
      const ly = c.ly(y + 0.5);
      for (let x = X0; x < X1; x++) {
        const lx = c.lx(x + 0.5);
        const rad = Math.hypot(lx, ly);
        if (rad < rIn || rad > rOut - 12) continue;
        const depth = rOut - rad; // 12 at kerb edge .. p.w at inner arch soffit
        const ang = Math.atan2(lx, -ly); // 0 at top zenith, negative west, positive east
        const arcS = ang * rOut; // arc length along outer rim
        // smooth upper-left morning daylight across the colossal arch face
        const macroSun = clamp(-lx / rOut * 0.16 + depth / p.w * 0.18, -0.14, 0.24);

        // 1. Outer radial arch voussoir ring (depth 12..66)
        if (depth < 66) {
          const vStep = 44;
          const vi = Math.floor(arcS / vStep);
          const inV = ((arcS % vStep) + vStep) % vStep;
          const inD = depth - 12;
          if (inD > 52.5 || inV < 1.5 || (depth > 38 && depth < 40 && vi % 2 === 0)) {
            if (inD < 18 && hash(vi, 5, 801) > 0.45) c.buf.set(x, y, P.pine[4]!);
            else c.buf.set(x, y, P.karst[7]!);
            continue;
          }
          // creeping pine moss wisps hanging down from yuemen.kerb over the outer voussoirs
          const mossDrop = 8 + 16 * vnoise(arcS * 0.035, 3, 803);
          if (inD < mossDrop && vnoise(arcS * 0.12, inD * 0.14, 805) > 0.46) {
            c.buf.set(x, y, tone(P.pine, clamp(0.24 + inD / mossDrop * 0.56, 0.14, 0.92), x, y, 0.22));
            continue;
          }
          const useWarm = hash(vi, 3, 807) > 0.52;
          const ramp = useWarm ? WARM_STONE : COOL_STONE;
          const bTone = (hash(vi, 7, 809) - 0.5) * 0.22;
          const bev = inD < 3.2 ? -0.15 : inV < 3.2 ? -0.10 : inV > vStep - 3.2 ? 0.14 : 0;
          // Deep under-kerb overhang cast shadow along outer voussoir ring lip (Round 30 P10)
          const kerbOver = inD < 15 ? 0.24 * (1 - inD / 15) : 0;
          const grain = (hash(Math.floor(lx / 3), Math.floor(ly / 3), 811) - 0.5) * 0.10;
          c.buf.set(x, y, tone(ramp, clamp(0.40 + bTone + bev + kerbOver + grain + macroSun, 0.08, 0.96), x, y, 0));
          continue;
        }

        // 2. Curved imperial stone relief frieze & lunar bronze medallions (depth 66..126)
        if (depth < 126) {
          const fv = (depth - 66) / 60;
          if (fv < 0.07 || fv > 0.93) {
            c.buf.set(x, y, fv < 0.07 ? P.karst[1]! : P.karst[7]!);
            continue;
          }
          if (fv < 0.13 || fv > 0.87) {
            c.buf.set(x, y, P.karst[7]!);
            continue;
          }
          // projecting radial stone corbel pilasters + circular moon medallions every 240 px of arc
          const per = 240;
          const inP = ((arcS % per) + per) % per;
          const pDist = Math.min(inP, per - inP);
          if (pDist < 15) {
            if (pDist > 13.4) { c.buf.set(x, y, P.karst[7]!); continue; }
            const lit = inP < 15 ? -0.08 : 0.10;
            c.buf.set(x, y, tone(COOL_STONE, clamp(0.38 + lit + macroSun, 0.12, 0.92), x, y, 0));
            continue;
          }
          // central bronze lunar seal medallion in each frieze bay
          const mDx = inP - per * 0.5, mDy = (fv - 0.5) * 60;
          const mR = Math.hypot(mDx, mDy);
          if (mR < 19) {
            if (mR > 17.2) { c.buf.set(x, y, P.karst[7]!); continue; }
            if (mR > 13.5) {
              c.buf.set(x, y, tone(P.bronze, clamp(0.32 + (mDx + mDy) / 38 + macroSun * 0.5, 0.12, 0.88), x, y, 0));
              continue;
            }
            // crescent moon emblem inside recessed dark lacquer disc
            const cres = Math.hypot(mDx - 3.5, mDy + 1.5);
            if (mR < 10.5 && cres > 7.8) {
              c.buf.set(x, y, tone(P.gold, clamp(0.24 + mDy / 24, 0.08, 0.78), x, y, 0));
              continue;
            }
            c.buf.set(x, y, P.lacquer[3]!);
            continue;
          }
          // carved seigaiha / cloud wave relief grooves along the recessed stone frieze field
          const waveP = 38;
          const wx = (((inP - 20) % waveP) + waveP) % waveP - waveP * 0.5;
          const wd = Math.hypot(wx, mDy - 12);
          const ridge = Math.abs(wd - 18) < 1.8 || Math.abs(wd - 11) < 1.6;
          const under = Math.abs(wd - 19.6) < 1.3 || Math.abs(wd - 12.6) < 1.2;
          const sh = (fv < 0.22 ? 0.16 : 0) + (ridge ? -0.16 : under ? 0.18 : 0);
          c.buf.set(x, y, tone(COOL_STONE, clamp(0.54 + sh + macroSun, 0.16, 0.94), x, y, 0));
          continue;
        }

        // 3. Inner moon-gate arch voussoir soffit rim (depth > p.w - 46)
        if (depth > p.w - 46) {
          const inD = depth - (p.w - 46);
          const vStep = 40;
          const vi = Math.floor(arcS / vStep);
          const inV = ((arcS % vStep) + vStep) % vStep;
          if (inD < 2.2 || depth > p.w - 2.5 || inV < 1.5) {
            c.buf.set(x, y, P.karst[7]!);
            continue;
          }
          const bTone = (hash(vi, 13, 817) - 0.5) * 0.20;
          const soffitSh = clamp((inD / 46) * 0.26, 0, 0.26);
          c.buf.set(x, y, tone(COOL_STONE, clamp(0.46 + bTone + soffitSh + macroSun, 0.16, 0.96), x, y, 0));
          continue;
        }

        // 4. Deeply recessed vaulted moon-gate tunnel alcoves carved into the dome masonry
        let hitNiche = false;
        for (const n of niches) {
          const dx = lx - n.cx, dy = ly - n.cy;
          if (Math.abs(dx) > n.rw + 14 || dy < -n.rh * 0.65 - 14 || dy > n.rh * 0.55 + 12) continue;
          const springY = -n.rh * 0.12;
          const archR = dy < springY ? Math.hypot(dx, dy - springY) : Math.abs(dx);
          const inside = archR < n.rw && dy < n.rh * 0.52;
          const surround = archR < n.rw + 11 && archR >= n.rw && dy < n.rh * 0.56;
          if (surround) {
            hitNiche = true;
            const edge = archR > n.rw + 9.4 || archR < n.rw + 1.4 || dy > n.rh * 0.54;
            const angN = dy < springY ? Math.atan2(dx, -(dy - springY)) : (dx > 0 ? 1.6 : -1.6);
            const vJoint = dy < springY ? Math.abs(((angN * 6) % 1 + 1) % 1) < 0.08 : Math.abs(((dy % 14) + 14) % 14) < 1.4;
            if (edge || vJoint) { c.buf.set(x, y, P.karst[7]!); break; }
            const litV = dx < 0 ? -0.10 : 0.12;
            c.buf.set(x, y, tone(WARM_STONE, clamp(0.42 + litV + macroSun, 0.14, 0.92), x, y, 0.20));
            break;
          }
          if (inside) {
            hitNiche = true;
            // recessed stone reveal on the east edge catching morning light
            if (dx > n.rw - 7) {
              c.buf.set(x, y, tone(COOL_STONE, clamp(0.62 + macroSun, 0.24, 0.95), x, y, 0.20));
              break;
            }
            // stone sill ledge at bottom of alcove
            if (dy > n.rh * 0.44) {
              c.buf.set(x, y, dy < n.rh * 0.47 ? P.stone[2]! : P.karst[7]!);
              break;
            }
            // warm amber subterranean tea-house lattice window inside select alcoves!
            if (n.lit && Math.abs(dx) < n.rw * 0.52 && dy > springY - n.rw * 0.22 && dy < n.rh * 0.36) {
              const wx = Math.abs(dx) / (n.rw * 0.52);
              const wy = (dy - (springY - n.rw * 0.22)) / (n.rh * 0.36 - (springY - n.rw * 0.22));
              if (wx > 0.90 || wy < 0.08 || wy > 0.92) { c.buf.set(x, y, P.umber[5]!); break; }
              const gx = (((lx + 400) % 9) + 9) % 9, gy = (((ly + 400) % 9) + 9) % 9;
              if (gx < 1.6 || gy < 1.6) { c.buf.set(x, y, P.umber[4]!); break; }
              const glow = clamp(0.18 + Math.hypot(wx * 0.65, (wy - 0.55) * 0.9) * 0.72, 0.10, 0.88);
              c.buf.set(x, y, tone(P.ember, glow, x, y, 0.22));
              break;
            }
            // Unlit flanking arch vaults (Round 40 P20): stepped 3D inner limestone archivolt reveal,
            // recessed wrought-iron portcullis grillwork & dimly-lit stone tunnel interior (subtle, never competing w/ lit shoji!)
            if (!n.lit) {
              // 1. Stepped inner stone barrel-vault reveal ring (archR in [n.rw - 6.8 .. n.rw])
              if (archR >= n.rw - 6.8) {
                const revIn = (n.rw - archR) / 6.8;
                const angN = dy < springY ? Math.atan2(dx, -(dy - springY)) : (dx > 0 ? 1.57 : -1.57);
                const ribJoint = dy < springY ? Math.abs(((angN * 5) % 1 + 1) % 1) < 0.09 : Math.abs(((dy % 13) + 13) % 13) < 1.3;
                if (ribJoint || revIn > 0.84) { c.buf.set(x, y, P.karst[8]!); break; }
                const revLit = (dx > 0 ? -0.10 : 0.14) + revIn * 0.24 + (dy < springY ? 0.12 : 0);
                c.buf.set(x, y, tone(COOL_STONE, clamp(0.56 + revLit + macroSun, 0.28, 0.96), x, y, 0.20));
                break;
              }
              // 2. Stepped recessed limestone inner sill & faint warm ambient rim glint (dy in [0.37..0.44])
              if (dy > n.rh * 0.37) {
                const sillT = (dy - n.rh * 0.37) / Math.max(1, n.rh * 0.07);
                if (sillT < 0.22) {
                  c.buf.set(x, y, Math.abs(dx) < n.rw * 0.42 ? P.earth[3]! : P.karst[6]!);
                  break;
                }
                c.buf.set(x, y, tone(P.karst, clamp(0.68 + sillT * 0.22, 0.50, 0.94), x, y, 0.20));
                break;
              }
              // 3. Recessed weathered wrought-iron arched grillwork (vertical bars, arched lunette ring & cross-ties w/ bronze rivets)
              const innerR = n.rw - 7.0;
              const onLunette = dy < springY && Math.abs(archR - (innerR - 4.5)) < 1.25;
              const onTieA = Math.abs(dy - (springY + 1.5)) < 1.35;
              const onTieB = Math.abs(dy - n.rh * 0.20) < 1.25;
              const barPhase = (((dx + innerR * 2 + 5.5) % 11) + 11) % 11;
              const onVBar = barPhase < 1.85 && archR < innerR - 0.8;
              if (onVBar || onTieA || onTieB || onLunette) {
                if (onVBar && (onTieA || onTieB)) { c.buf.set(x, y, P.bronze[3]!); break; }
                c.buf.set(x, y, barPhase < 0.85 || onLunette ? P.lacquer[3]! : P.lacquer[4]!);
                break;
              }
              // 4. Receding 3D shadowed stone barrel-vault corridor behind the grillwork (nested arched vault -> deep gallery, ZERO circular blobs!)
              const innerArchR = dy < springY + 4 ? Math.hypot(dx, dy - (springY + 4)) : Math.abs(dx);
              const stoneCourse = (((dy + 200) % 10) + 10) % 10 < 1.1;
              const deepArch = innerArchR < innerR - 8.5;
              if (!deepArch) {
                // Mid-depth recessed stone barrel-vault cheek & soffit courses stepping inward behind the reveal
                const sideLit = dx > 0 ? -0.06 : 0.10;
                const crownDark = dy < springY ? 0.14 : 0;
                const sh = clamp(0.68 + sideLit + crownDark + (stoneCourse ? 0.14 : 0), 0.56, 0.96);
                c.buf.set(x, y, tone(P.karst, sh, x, y, 0.20));
                break;
              }
              // Deep inner arched stone passage: darkest under upper vault crown, subtle cool-to-warm ambient spill along lower flagstone floor
              const vProg = clamp((dy - (springY - innerR * 0.4)) / Math.max(1, n.rh * 0.37 - (springY - innerR * 0.4)), 0, 1);
              if (dy > n.rh * 0.25 && !stoneCourse) {
                const floorGlow = clamp((dy - n.rh * 0.25) / Math.max(1, n.rh * 0.12), 0, 1);
                const centerF = clamp(1 - Math.abs(dx) / Math.max(1, innerR - 8), 0, 1);
                if (floorGlow * centerF > 0.34) {
                  c.buf.set(x, y, tone(P.umber, clamp(0.84 - floorGlow * centerF * 0.22, 0.56, 0.92), x, y, 0.22));
                  break;
                }
              }
              const deepShade = clamp(0.18 + (1 - vProg) * 0.52 + (dx < 0 ? 0.12 : 0), 0.14, 0.94);
              c.buf.set(x, y, tone(P.ink, deepShade, x, y, 0.22));
              break;
            }
            // deeply recessed vaulted arch shadow pocket for lit alcoves (darker upper vault header & recessed west reveal)
            const headDark = dy < springY ? 0.26 : 0;
            const westPocket = dx < -n.rw * 0.45 ? 0.18 : 0;
            const vaultDepth = clamp(0.36 + (n.rw - archR) / n.rw * 0.34 + headDark + westPocket, 0.18, 0.96);
            c.buf.set(x, y, tone(P.ink, vaultDepth, x, y, 0.20));
            break;
          }
        }
        if (hitNiche) continue;

        // 5. Monumental horizontal stepped sandstone/karst masonry courses nested inside the stone dome
        const rowPattern = [24, 34, 22, 38, 28, 30];
        let yCursor = -rOut + 126, ri = 0;
        // fast course index from ly
        const relY = ly - (-rOut + 126);
        const periodY = 176;
        const cyc = Math.floor(relY / periodY);
        let inP = relY - cyc * periodY;
        let rowH = 28;
        for (let k = 0; k < rowPattern.length; k++) {
          const hh = rowPattern[k]!;
          if (inP < hh) { ri = cyc * rowPattern.length + k; rowH = hh; break; }
          inP -= hh;
        }
        void yCursor;
        const bw = (rowH > 32 ? 68 : 48) + Math.round(hash(ri, 2, 821) * 24);
        const ox = (ri % 2) * (bw * 0.5) + hash(ri, 4, 823) * 18;
        const bi = Math.floor((lx + ox) / bw);
        const inX = (((lx + ox) % bw) + bw) % bw;

        // lush creeping dark-pine cliff ivy trails descending down select vertical water-seep seams
        const vineZone = vnoise(lx * 0.016, 7, 827);
        if (vineZone > 0.62 && depth < 126 + (vineZone - 0.62) * 520) {
          const strand = Math.sin(lx * 0.34 + Math.sin(ly * 0.07) * 1.6) > 0.34;
          const leaf = vnoise(lx * 0.22, ly * 0.22, 829);
          if (strand && leaf > 0.44) {
            c.buf.set(x, y, leaf > 0.72 ? P.pine[2]! : leaf > 0.56 ? P.pine[3]! : P.pine[5]!);
            continue;
          }
        }

        // dark mortar seams & occasional mossy joint
        if (inP < 1.5 || inX < 1.5) {
          if (hash(bi, ri, 831) > 0.76) c.buf.set(x, y, P.pine[4]!);
          else c.buf.set(x, y, P.karst[7]!);
          continue;
        }
        // subtle weathering cracks across isolated stones
        if (hash(bi, ri, 833) > 0.86 && Math.abs(inX - bw * 0.52 - Math.sin(inP * 0.28) * 3) < 0.9) {
          c.buf.set(x, y, P.karst[7]!);
          continue;
        }
        // whole-block warm-ochre-sandstone vs cool-karst stratification (ZERO speckled Bayer mid-block!)
        const warmBand = vnoise(bi * 0.42, ri * 0.55, 839) > 0.58;
        const ramp = warmBand ? WARM_STONE : COOL_STONE;
        const bTone = (hash(bi, ri, 841) - 0.5) * 0.28 + (hash(ri, 9, 843) - 0.5) * 0.12;
        const bev = inP < 3.0 ? -0.10 : inX < 2.8 ? -0.07 : inX > bw - 2.6 ? 0.09 : inP > rowH - 2.5 ? 0.08 : 0;
        const grain = (hash(Math.floor(lx / 3), Math.floor(ly / 3), 847) - 0.5) * 0.10;
        const drip = vnoise(lx * 0.08, 11, 851) > 0.74 && depth < 260 ? 0.12 : 0;
        const friezeSh = depth < 134 ? 0.16 : 0;
        c.buf.set(x, y, tone(ramp, clamp(0.46 + bTone + bev + grain + drip + friezeSh + macroSun, 0.14, 0.95), x, y, 0));
      }
    }
  },
});

export interface YuemenFlumeP {
  /** World-px polyline of the aqueduct/flume bed (anchor 0, 0). */
  pts: number[];
  /** Ring centre & outer radius so lower trestle bents seat flush into ringTop(x) with zero overhangs! */
  rx: number;
  ry: number;
  r: number;
  /** Play-plane karst monolith pillars [x0, x1, topY] (world px) so cliff brackets & diagonal knee-braces bolt solidly into rock! */
  pillars?: [number, number, number][];
  /** Skip static hanging sky-lanterns under flume brackets so live `yuemen.flumelantern` sprites own them with zero doubles (Round 39 P19). */
  noLanterns?: boolean;
  /** Skip static foaming water jet/spray inside stone cistern so live `yuemen.flumesplash` owns it with zero doubles (Round 39 P19). */
  noSplash?: boolean;
}

/** Exact deterministic bracket-tip coordinates [wx, topY, isCrimson] where overhead flume sky-lanterns hang (1:1 parity w/ `yuemen.flume`). */
export function flumeLanternSpots(pts: number[], rx: number, ry: number, r: number): [number, number, boolean][] {
  const gAt = (wx: number): number => {
    const dx = wx - rx;
    if (Math.abs(dx) >= r - 40) return Infinity;
    return ry - Math.sqrt(r * r - dx * dx);
  };
  const out: [number, number, boolean][] = [];
  let lanIdx = 0;
  for (let i = 2; i < pts.length; i += 2) {
    const ax = pts[i - 2]!, ay = pts[i - 1]!, bx = pts[i]!, by = pts[i + 1]!;
    const dx = bx - ax, dy = by - ay;
    const len = Math.hypot(dx, dy);
    if (Math.abs(dy / len) < 0.26 && len > 180) {
      const nL = Math.max(1, Math.floor(len / 310));
      for (let j = 0; j < nL; j++) {
        const u = (j + 0.5) / nL;
        const wx = ax + dx * u, wy = ay + dy * u;
        if (gAt(wx) - wy > 250) {
          out.push([wx, wy + 20, (lanIdx++) % 2 === 0]);
        }
      }
    }
  }
  return out;
}

/**
 * Carved mountain cedar & bound-bamboo imperial aqueduct flume (1:1 native pixel art):
 * - Normal-compensated deep U-shaped timber trough (back cedar cheek wall wy-10..wy, shimmering wet jade bed
 *   wy-2..wy+2 aligned 0px flush with Zhusha's boots & wake, heavy planked outer trough + longitudinal runner
 *   beam wy+2..wy+21 with forged iron/bronze U-yoke clamps — full structural depth even on 60° steep chutes!)
 * - Mortised cliff-bolted diagonal knee-braces, carved stone rock-sockets & timber turn-cribs anchoring every
 *   pillar crossing and sharp chute elbow solidly into the play-plane karst monoliths behind
 * - Sleek underslung timber truss chords across open canyon spans + carved cedar lantern-bracket arms
 * - Grounded braced cedar trestle bents & carved mossy stone splash cistern on Yuemen's ring
 */
export const yuemenFlume = definePainter<YuemenFlumeP>("yuemen.flume", {
  bounds(p) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < p.pts.length; i += 2) {
      x0 = Math.min(x0, p.pts[i]!); x1 = Math.max(x1, p.pts[i]!);
      y0 = Math.min(y0, p.pts[i + 1]!); y1 = Math.max(y1, p.pts[i + 1]!);
    }
    return [x0 - 160, y0 - 48, x1 + 180, y1 + 360];
  },
  paint(c, p) {
    const pts = p.pts;
    const pillars = p.pillars ?? [];
    const gAt = (wx: number): number => {
      const dx = wx - p.rx;
      if (Math.abs(dx) >= p.r - 40) return Infinity;
      return p.ry - Math.sqrt(p.r * p.r - dx * dx);
    };

    // Helper: solid normal-width weathered cedar timber beam/strut with dark contour, sunlit upper edge & bronze end-straps
    const drawBeam = (
      x0: number, y0: number, x1: number, y1: number,
      halfT: number, straps = true,
    ): void => {
      const dx = x1 - x0, dy = y1 - y0;
      const len = Math.hypot(dx, dy);
      if (len < 2) return;
      const tx = dx / len, ty = dy / len;
      let nx = -ty, ny = tx;
      if (ny < 0) { nx = -nx; ny = -ny; }
      const pad = halfT + 3;
      const bx0 = Math.min(x0, x1) - pad, bx1 = Math.max(x0, x1) + pad;
      const by0 = Math.min(y0, y1) - pad, by1 = Math.max(y0, y1) + pad;
      fill(c, bx0, by0, bx1, by1, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const s = (lx - x0) * tx + (ly - y0) * ty;
        if (s < -1 || s > len + 1) return 0;
        const n = (lx - x0) * nx + (ly - y0) * ny;
        const an = Math.abs(n);
        if (an > halfT) return 0;
        if (an > halfT - 1.25 || s < 0.4 || s > len - 0.4) return P.umber[5]!;
        if (straps && ((s > 2.5 && s < 7.5) || (s > len - 7.5 && s < len - 2.5))) {
          return an < 1.3 ? P.bronze[1]! : P.lacquer[3]!;
        }
        const grain = (hash(Math.floor(s / 8), Math.floor(n + 10), 613) - 0.5) * 0.14;
        const shade = clamp(0.42 + (n / Math.max(1, halfT)) * 0.28 + grain, 0.14, 0.90);
        return tone(P.timber, shade, x, y, 0.20);
      });
    };

    // Helper: carved weathered karst mortise socket & iron bolt plate anchoring a cliff bracket into rock
    const drawRockSocket = (sx: number, sy: number): void => {
      fill(c, sx - 10, sy - 7, sx + 10, sy + 11, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const dx = lx - sx, dy = ly - sy;
        const halfW = dy > 2 ? 9.5 - (dy - 2) * 0.45 : 9.5;
        if (Math.abs(dx) > halfW || dy < -6 || dy > 10) return 0;
        if (Math.abs(dx) > halfW - 1.3 || dy > 8.6 || dy < -4.8) return P.karst[7]!;
        if (dy < -2.2) return tone(P.stone, 0.22, x, y, 0.18); // sunlit top stone corbel lip
        if (Math.abs(dx) < 3.6 && dy > -1.5 && dy < 3.5) {
          return Math.abs(dx) < 1.3 && Math.abs(dy - 1) < 1.3 ? P.bronze[1]! : P.lacquer[4]!; // forged iron bolt plate
        }
        if (dy > 5.5 && hash(Math.floor(lx / 2), Math.floor(ly / 2), 619) > 0.58) return P.pine[3]!;
        return tone(P.karst, clamp(0.46 + (dy + 6) * 0.028 + (dx > 0 ? 0.10 : -0.06), 0.24, 0.90), x, y, 0.20);
      });
    };

    // Helper: carved cedar hanging-lantern bracket arm + warm crimson/parchment sky-lantern with twin tassels
    const drawLanternMount = (lx0: number, topY: number, isCrimson: boolean): void => {
      // carved cedar stub, diagonal scroll brace & protruding timber mounting arm bolted under trough stringer
      fill(c, lx0 - 7, topY - 4, lx0 + 7, topY + 12, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const dx = lx - lx0, dy = ly - topY;
        const inStub = Math.abs(dx) < 3.2 && dy >= -3 && dy <= 9;
        const inCross = Math.abs(dx) < 6.4 && dy >= 2 && dy <= 6.2;
        const inScroll = Math.abs(dx) >= 3 && Math.abs(dx) < 5.6 && dy >= -1 && dy <= 2.4 && Math.abs(dx) + dy < 6.5;
        if (!inStub && !inCross && !inScroll) return 0;
        if (Math.abs(dx) < 1.3 && dy >= 1 && dy <= 4) return P.bronze[2]!;
        if (inCross && (dy < 3.1 || dy > 5.1 || Math.abs(dx) > 5.3)) return P.umber[5]!;
        if (inStub && Math.abs(dx) > 2.1) return P.umber[5]!;
        return dx < 0 ? P.timber[2]! : P.timber[4]!;
      });
      // forged iron suspension ring, glowing lantern & twin tassels (skipped when `noLanterns` is set so live `yuemen.flumelantern` owns them!)
      if (p.noLanterns) return;
      fill(c, lx0 - 1.5, topY + 9, lx0 + 1.5, topY + 15, (x) => (Math.abs(c.lx(x + 0.5) - lx0) < 0.9 ? P.bronze[2]! : P.ink[0]!));
      // sculpted wood-framed sky-lantern with dark cap/base finials, vertical lacquer ribs & glowing ember core
      const rx = 8.5, ry = 10.5, cy = topY + 15 + ry;
      fill(c, lx0 - rx - 1.5, cy - ry - 2, lx0 + rx + 1.5, cy + ry + 2, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const du = (lx - lx0) / rx, dv = (ly - cy) / ry;
        const d2 = du * du + dv * dv;
        // top & bottom stepped lacquer wood caps
        if (Math.abs(dv) >= 0.80 && Math.abs(dv) <= 1.08 && Math.abs(du) <= 0.62) {
          return Math.abs(du) > 0.48 || Math.abs(dv) > 0.98 ? P.umber[5]! : P.bronze[2]!;
        }
        if (d2 > 1) return 0;
        if (d2 > 0.80) return P.umber[5]!;
        // vertical delicate dark lacquer ribs
        if (Math.abs(Math.abs(du) - 0.42) < 0.09) return P.umber[4]!;
        const core = Math.hypot((du + 0.14) * 1.1, dv);
        if (isCrimson) {
          if (core < 0.38) return tone(P.ember, clamp(core * 1.9, 0.06, 0.90), x, y, 0.20);
          return tone(P.red, clamp(0.40 + (du + 0.22) * 0.36 + Math.abs(dv) * 0.24, 0.30, 0.94), x, y, 0.20);
        }
        if (core < 0.36) return tone(P.ember, clamp(core * 1.3, 0.04, 0.72), x, y, 0.20);
        return tone(P.paper, clamp(0.18 + (du + 0.22) * 0.30 + Math.abs(dv) * 0.24, 0.08, 0.84), x, y, 0.20);
      });
      // bronze knot + fluttering twin crimson silk tassels
      fill(c, lx0 - 2.5, cy + ry + 1, lx0 + 2.5, cy + ry + 10, (x, y) => {
        const dx = c.lx(x + 0.5) - lx0, dy = c.ly(y + 0.5) - (cy + ry + 1);
        if (dy < 2 && Math.abs(dx) < 1.6) return P.bronze[2]!;
        if (Math.abs(dx) < 0.6 && dy > 3) return 0;
        if (Math.abs(dx) > 2.0) return 0;
        return dy > 6.5 ? P.red[5]! : P.red[3]!;
      });
    };

    const pillarAt = (wx: number, wy: number): [number, number, number] | undefined =>
      pillars.find(([x0, x1, topY]) => wx >= x0 + 10 && wx <= x1 - 10 && wy >= topY - 12);

    const nearPillar = (wx: number, wy: number, maxDist: number): { pil: [number, number, number]; anchorX: number; side: -1 | 1 } | null => {
      let best: { pil: [number, number, number]; anchorX: number; side: -1 | 1; dist: number } | null = null;
      for (const pil of pillars) {
        const [x0, x1, topY] = pil;
        if (wy < topY - 10) continue;
        if (wx >= x0 + 10 && wx <= x1 - 10) continue;
        const distL = x0 - wx;
        const distR = wx - x1;
        if (distL > -10 && distL < maxDist && (!best || distL < best.dist)) {
          best = { pil, anchorX: x0 + 28, side: 1, dist: Math.max(0, distL) };
        }
        if (distR > -10 && distR < maxDist && (!best || distR < best.dist)) {
          best = { pil, anchorX: x1 - 28, side: -1, dist: Math.max(0, distR) };
        }
      }
      return best ? { pil: best.pil, anchorX: best.anchorX, side: best.side } : null;
    };

    // 0. Pillar-anchored cliff brackets, diagonal cedar knee-braces, hairpin turn-cribs & open-span timber trusses
    //    (drawn BEFORE the trough so every strut & bolt seats cleanly underneath the longitudinal runner beam!)
    // 0a. Underslung timber truss chords on long gentle open-air spans between rock monoliths
    for (let i = 2; i < pts.length; i += 2) {
      const ax = pts[i - 2]!, ay = pts[i - 1]!, bx = pts[i]!, by = pts[i + 1]!;
      const dx = bx - ax, dy = by - ay;
      const len = Math.hypot(dx, dy);
      if (len < 240 || Math.abs(dy / len) > 0.35) continue;
      // break segment into open-air sub-intervals outside pillar interiors & high above Yuemen's ring
      const samples = Math.max(8, Math.ceil(len / 40));
      let runStart = -1;
      const emitTruss = (u0: number, u1: number): void => {
        const subLen = (u1 - u0) * len;
        if (subLen < 190) return;
        const sx0 = ax + dx * u0, sy0 = ay + dy * u0 + 18;
        const sx1 = ax + dx * u1, sy1 = ay + dy * u1 + 18;
        const sag = clamp(subLen * 0.045, 16, 30);
        const panels = Math.max(3, Math.round(subLen / 110));
        let prevX = sx0, prevY = sy0;
        for (let k = 1; k <= panels; k++) {
          const f = k / panels;
          const cx = sx0 + (sx1 - sx0) * f;
          const topY = sy0 + (sy1 - sy0) * f;
          const botY = topY + Math.sin(f * Math.PI) * sag;
          // lower arched timber truss chord segment
          drawBeam(prevX, prevY, cx, botY, 3.0, false);
          if (k < panels) {
            // vertical timber king-post strut between trough stringer & lower truss chord
            drawBeam(cx, topY - 2, cx, botY + 1, 2.5, false);
            // slender diagonal V-brace from strut foot back to previous upper node
            const midTopX = (prevX + cx) * 0.5, midTopY = (sy0 + (sy1 - sy0) * ((k - 1) / panels) + topY) * 0.5;
            drawBeam(prevX, prevY, midTopX, midTopY - 1, 1.9, false);
          }
          prevX = cx;
          prevY = botY;
        }
      };
      for (let k = 0; k <= samples; k++) {
        const u = k / samples;
        const wx = ax + dx * u, wy = ay + dy * u;
        const open = !pillarAt(wx, wy) && (gAt(wx) - wy > 235);
        if (open && runStart < 0) runStart = u;
        else if (!open && runStart >= 0) {
          emitTruss(runStart, (k - 1) / samples);
          runStart = -1;
        }
      }
      if (runStart >= 0) emitTruss(runStart, 1);
    }

    // 0b. On-pillar cliff-bolted zhandao trestle brackets + splayed diagonal knee-braces across every rock monolith
    for (let i = 2; i < pts.length; i += 2) {
      const ax = pts[i - 2]!, ay = pts[i - 1]!, bx = pts[i]!, by = pts[i + 1]!;
      const dx = bx - ax, dy = by - ay;
      const len = Math.hypot(dx, dy);
      if (len < 12) continue;
      for (const pil of pillars) {
        const [px0, px1, pTop] = pil;
        const segMinX = Math.min(ax, bx), segMaxX = Math.max(ax, bx);
        const ov0 = Math.max(segMinX, px0 + 30);
        const ov1 = Math.min(segMaxX, px1 - 30);
        if (ov1 - ov0 < 28) continue;
        const yAtSeg = (wx: number): number => ay + ((wx - ax) / (dx || 1)) * dy;
        const midY = yAtSeg((ov0 + ov1) * 0.5);
        if (midY < pTop - 4) continue;
        const count = ov1 - ov0 > 420 ? 3 : ov1 - ov0 > 180 ? 2 : 1;
        const anchors: [number, number][] = [];
        for (let k = 0; k < count; k++) {
          const wx = count === 1 ? (ov0 + ov1) * 0.5 : ov0 + ((ov1 - ov0) * (k + 0.35)) / (count - 0.3);
          const wy = yAtSeg(wx);
          const drop = Math.abs(dy / len) > 0.45 ? 64 : 74;
          const sockY = wy + drop;
          // heavy vertical timber wall-post bolted straight into the karst rock face
          drawBeam(wx, wy + 12, wx, sockY, 4.2, true);
          // splayed twin diagonal cedar knee-braces supporting the trough left & right of the bracket
          const span = Math.abs(dy / len) > 0.45 ? 36 : 54;
          const lxA = clamp(wx - span, segMinX, segMaxX);
          const rxA = clamp(wx + span, segMinX, segMaxX);
          if (wx - lxA > 16) drawBeam(wx, sockY - 6, lxA, yAtSeg(lxA) + 14, 3.6, true);
          if (rxA - wx > 16) drawBeam(wx, sockY - 6, rxA, yAtSeg(rxA) + 14, 3.6, true);
          drawRockSocket(wx, sockY);
          anchors.push([wx, sockY - 12]);
        }
        // horizontal timber tie-beam uniting twin brackets across the same rock pillar face
        for (let a = 0; a + 1 < anchors.length; a++) {
          const [xA, yA] = anchors[a]!, [xB, yB] = anchors[a + 1]!;
          if (Math.abs(yB - yA) < 42) drawBeam(xA, yA, xB, yB, 3.0, false);
        }
      }
    }

    // 0c. Cantilevered cliff-bolted rock struts & diagonal raking knee-braces anchoring EVERY sharp elbow
    //     that sits near a pillar flank (e.g. [382.4, 91.6] -> 386H cliff wall, East hairpin -> 416H wall, Tsuji mouth!)
    for (let i = 2; i < pts.length - 2; i += 2) {
      const vx = pts[i]!, vy = pts[i + 1]!;
      const near = nearPillar(vx, vy, 270);
      if (near) {
        const { anchorX, side } = near;
        const hDist = Math.abs(anchorX - vx);
        // stout horizontal cantilever tie-beam thrusting from elbow directly into the rock pillar flank
        const tieY = vy + 16;
        drawBeam(vx, tieY, anchorX, tieY + 2, 4.2, true);
        drawRockSocket(anchorX, tieY + 2);
        // deep diagonal raking cedar knee-brace triangulating the cantilever down into a lower rock socket!
        const rakingDrop = clamp(hDist * 0.58 + 38, 62, 118);
        const lowSockY = tieY + rakingDrop;
        drawBeam(vx + side * 6, tieY + 2, anchorX, lowSockY, 4.2, true);
        drawRockSocket(anchorX, lowSockY);
        // vertical intermediate timber king-strut pinning the cantilever triangle mid-span
        if (hDist > 75) {
          const midX = vx + (anchorX - vx) * 0.52;
          const diagY = tieY + 2 + ((midX - (vx + side * 6)) / Math.max(1, anchorX - (vx + side * 6))) * (lowSockY - (tieY + 2));
          drawBeam(midX, tieY, midX, diagY, 2.8, false);
        }
      } else if (pillarAt(vx, vy)) {
        // Elbow lying directly on a karst monolith face (e.g. [386.5, 86.0] & [384.2, 88.4] on 386H):
        // stout load-bearing vertical timber bend-post + carved rock socket + diagonal brace landing exact on adjacent trough arm!
        const sockY = vy + 66;
        drawBeam(vx, vy + 14, vx, sockY, 4.2, true);
        // pick the gentler / uphill adjacent segment at ~38px along its tangent so the diagonal brace meets the trough 0px flush
        const pxP = pts[i - 2]!, pyP = pts[i - 1]!, nxP = pts[i + 2]!, nyP = pts[i + 3]!;
        const lp = Math.hypot(pxP - vx, pyP - vy), ln = Math.hypot(nxP - vx, nyP - vy);
        const [bxT, byT] = lp > 20 && (pyP <= nyP || ln <= 20)
          ? [vx + ((pxP - vx) / lp) * Math.min(44, lp * 0.45), vy + ((pyP - vy) / lp) * Math.min(44, lp * 0.45) + 14]
          : [vx + ((nxP - vx) / Math.max(1, ln)) * Math.min(44, ln * 0.45), vy + ((nyP - vy) / Math.max(1, ln)) * Math.min(44, ln * 0.45) + 14];
        drawBeam(vx, sockY - 6, bxT, byT, 3.4, true);
        drawRockSocket(vx, sockY);
      }
      // Note (Round 52 P32): Do NOT emit unanchored corbel struts on vertices where neither a
      // rock pillar face nor a masonry pier exists (e.g. v[1] 380.4H hangs over Tsuji's open
      // Song Zhaozhou arch; the chute above it already embeds flush into Tsuji's stone viaduct
      // spandrel and v[2] 381.2H anchors solidly east into the 386H monolith!).
    }

    // 0d. Hairpin stacked timber turn-crib stanchions tying upper & lower arms at East (412 H) & West (341 H) switchbacks
    const hairpins: [number, number, number, number][] = [
      // [x, topArmY, botArmY, width]
      [412.2 * 96, 81.3 * 96 + 16, 83.6 * 96 + 6, 48],  // East hairpin beside 416 H pillar
      [341.2 * 96, 94.9 * 96 + 16, 97.4 * 96 + 6, 48],  // West hairpin wrapping 340.4 H column
    ];
    for (const [hx, hy0, hy1, hw] of hairpins) {
      drawBeam(hx - hw * 0.5, hy0, hx - hw * 0.5, hy1, 3.6, true);
      drawBeam(hx + hw * 0.5, hy0, hx + hw * 0.5, hy1, 3.6, true);
      drawBeam(hx - hw * 0.5, hy0 + 14, hx + hw * 0.5, hy1 - 14, 2.6, false);
      drawBeam(hx + hw * 0.5, hy0 + 14, hx - hw * 0.5, hy1 - 14, 2.6, false);
    }

    // 1. Grounded braced cedar trestle bents ONLY on open ring approaches clear of every Yuemen stall roof
    //    and clear of the terminal stone abutment pier (skip cramped low stubs near lxEnd!)
    const lxEnd = pts[pts.length - 2]!, lyEnd = pts[pts.length - 1]!;
    const lxPrev = pts[pts.length - 4]!, lyPrev = pts[pts.length - 3]!;
    const endSlope = (lyEnd - lyPrev) / Math.max(1, lxEnd - lxPrev);
    const stallZones: [number, number][] = [
      [p.rx - 1200, p.rx - 860],  // stall 0 (344.5 H)
      [p.rx - 650, p.rx - 340],   // stall 1 (349.8 H)
      [p.rx - 100, p.rx + 210],   // stall 2 (355.6 H)
      [p.rx + 690, p.rx + 1000],  // stall 3 (363.8 H)
    ];
    const overStall = (wx: number): boolean => stallZones.some(([a, b]) => wx > a && wx < b);
    for (let i = 2; i < pts.length; i += 2) {
      const ax = pts[i - 2]!, ay = pts[i - 1]!, bx = pts[i]!, by = pts[i + 1]!;
      const len = Math.hypot(bx - ax, by - ay);
      const count = Math.max(1, Math.floor(len / 260));
      for (let k = 0; k < count; k++) {
        const u = (k + 0.48) / count;
        let wx = ax + (bx - ax) * u;
        let wy = ay + (by - ay) * u;
        // keep clear of Yuemen's grounded lantern poles (especially 358.4 H right near the lower trestle!)
        const pole358 = p.rx + 3.4 * 96;
        if (Math.abs(wx - pole358) < 52) {
          const shift = wx <= pole358 ? -44 : 44;
          const nu = clamp((wx + shift - ax) / Math.max(1, bx - ax), 0.14, 0.86);
          wx = ax + (bx - ax) * nu;
          wy = ay + (by - ay) * nu;
        }
        if (overStall(wx)) continue;
        if (Math.hypot(wx - lxEnd, wy - lyEnd) < 175) continue;
        const gy = gAt(wx);
        const drop = gy - (wy + 18);
        if (drop < 88 || drop > 265) continue;
        // stone plinth seated flush into ringTop(wx) (ZERO overhang below coping!)
        fill(c, wx - 16, gy - 8, wx + 16, gy + 5, (x, y, uu, vv) => {
          const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
          const gl = gAt(lx);
          if (ly > gl + 5) return 0;
          if (uu < 0.08 || uu > 0.92 || vv < 0.14 || ly > gl + 3.2) return P.karst[7]!;
          return tone(P.stone, clamp(0.32 + uu * 0.36, 0.16, 0.90), x, y, 0.22);
        });
        // paired stout cedar trestle posts flanking wx, each trimmed individually to the exact sloped trough bed!
        const halfSpan = 8;
        const slopeSeg = (by - ay) / Math.max(1e-6, bx - ax);
        const topAtPx = (px: number): number => wy + (px - wx) * slopeSeg;
        // angled cedar saddle-cap & gusset blocks bolting the trestle bent flush to the sloped trough underside
        fill(c, wx - halfSpan - 6, Math.min(topAtPx(wx - halfSpan - 5), topAtPx(wx + halfSpan + 5)) + 14, wx + halfSpan + 6, Math.max(topAtPx(wx - halfSpan - 5), topAtPx(wx + halfSpan + 5)) + 28, (x, y) => {
          const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
          const tr = topAtPx(lx) + 17;
          const off = ly - tr;
          if (off < -1 || off > 7.5) return 0;
          if (Math.abs(lx - wx) > halfSpan + 5) return 0;
          if (off > 6.2 || Math.abs(lx - wx) > halfSpan + 3.8) return P.umber[5]!;
          if (Math.abs(Math.abs(lx - wx) - halfSpan) < 1.8) return P.bronze[2]!; // bolted iron strap gusset
          return tone(P.timber, off < 3.0 ? 0.30 : 0.62, x, y, 0.20);
        });
        for (const sgn of [-1, 1] as const) {
          const px = wx + sgn * halfSpan;
          const pTop = topAtPx(px) + 17;
          const pBot = gAt(px) - 5;
          fill(c, px - 3, pTop, px + 3, pBot, (x, y, uu) => {
            if (uu < 0.16 || uu > 0.84) return P.umber[5]!;
            return tone(P.timber, uu < 0.45 ? 0.34 : 0.64, x, y, 0.22);
          });
        }
        // horizontal timber cross-struts & diagonal X-braces every 64 px down the trestle bent
        const topClear = Math.max(topAtPx(wx - halfSpan), topAtPx(wx + halfSpan)) + 36;
        for (let ty = topClear; ty < gy - 20; ty += 64) {
          fill(c, wx - halfSpan - 3, ty - 2, wx + halfSpan + 3, ty + 3, (_x, _y, _uu, vv) => (vv < 0.22 || vv > 0.78 ? P.umber[5]! : P.timber[3]!));
          const ny = Math.min(gy - 10, ty + 62);
          c.buf.line(c.X(wx - halfSpan), c.Y(ty + 2), c.X(wx + halfSpan), c.Y(ny), P.umber[5]!);
          c.buf.line(c.X(wx - halfSpan + 1), c.Y(ty + 2), c.X(wx + halfSpan + 1), c.Y(ny), P.timber[4]!);
          c.buf.line(c.X(wx + halfSpan), c.Y(ty + 2), c.X(wx - halfSpan), c.Y(ny), P.umber[5]!);
        }
      }
    }

    // 1b. Stepped carved weathered-stone abutment pier & timber sill bracket footing seated 16 px deep
    //     into ringTop(x) directly under the descending flume mouth (ZERO floating gap!)
    const WARM_ST = [P.stone[0]!, P.stone[1]!, P.stone[2]!, P.stone[3]!, P.stone[4]!, P.stone[5]!, P.stone[6]!];
    const COOL_ST = [P.stone[0]!, P.stone[1]!, P.stone[2]!, P.karst[3]!, P.karst[5]!, P.karst[6]!, P.karst[7]!];
    // Diagonal cedar knee-strut & sill cap bolting the descending flume shoulder cleanly into the stone pier
    const buttX0 = lxEnd - 44, buttX1 = lxEnd + 4;
    const buttShoulderY = lyEnd - 30;
    fill(c, buttX0 - 16, buttShoulderY - 38, buttX0 + 8, gAt(buttX0) + 4, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const gl = gAt(lx);
      if (ly > gl + 2) return 0;
      const trY = lyEnd + (lx - lxEnd) * endSlope;
      if (ly < trY + 12) return 0;
      const braceY = (lyEnd + (buttX0 - 15 - lxEnd) * endSlope + 15) + ((lx - (buttX0 - 15)) / 19) * ((buttShoulderY + 16) - (lyEnd + (buttX0 - 15 - lxEnd) * endSlope + 15));
      const dB = Math.abs(ly - braceY);
      if (lx >= buttX0 - 16 && lx <= buttX0 + 3 && dB < 4.4) {
        if (dB > 3.1) return P.umber[5]!;
        return ly < braceY ? P.timber[2]! : P.timber[4]!;
      }
      return 0;
    });
    // Back masonry of the stepped weathered-stone abutment pier + carved receiving cistern backwall
    fill(c, buttX0 - 4, buttShoulderY - 12, lxEnd + 38, gAt(lxEnd + 38) + 18, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const gl = gAt(lx);
      if (ly > gl + 14) return 0;
      const trY = lyEnd + (lx - lxEnd) * endSlope;
      const topLine = lx < lxEnd - 24
        ? Math.max(buttShoulderY - 10, trY + 12)
        : lx < buttX1
          ? Math.max(buttShoulderY + 2, trY + 10)
          : gl - 14;
      if (ly < topLine) return 0;
      if (lx < buttX0 - 2.4 || lx > lxEnd + 36.4 || ly < topLine + 1.6 || ly > gl + 12.2) return P.karst[7]!;
      if (ly < topLine + 4.4) {
        return tone(COOL_ST, lx < lxEnd ? 0.22 : 0.32, x, y, 0.20);
      }
      if (lx > lxEnd - 1 && lx < lxEnd + 28 && ly < gl - 1) {
        return tone(P.karst, clamp(0.68 + (ly - topLine) * 0.014, 0.55, 0.94), x, y, 0.20);
      }
      const rowH = 12;
      const ri = Math.floor((ly - buttShoulderY) / rowH);
      const inY = (((ly - buttShoulderY) % rowH) + rowH) % rowH;
      const bw = 22;
      const ox = (ri % 2) * 11;
      const bi = Math.floor((lx + ox) / bw);
      const inX = (((lx + ox) % bw) + bw) % bw;
      if (inY < 1.3 || inX < 1.3) return hash(bi, ri, 773) > 0.62 ? P.pine[4]! : P.karst[7]!;
      if ((ly > gl - 4 || lx > lxEnd - 8) && hash(Math.floor(lx / 2), Math.floor(ly / 2), 779) > 0.68) {
        return tone(P.pine, clamp(0.28 + (lx - buttX0) / 110 * 0.4, 0.18, 0.86), x, y, 0.20);
      }
      const ramp = hash(bi, ri, 787) > 0.48 ? WARM_ST : COOL_ST;
      const bTone = (hash(bi, ri, 797) - 0.5) * 0.22;
      const bev = inY < 2.6 ? -0.09 : inX < 2.4 ? -0.06 : inX > bw - 2.4 ? 0.09 : 0;
      const sun = clamp((lx - buttX0) / 86 * 0.16, 0, 0.18);
      return tone(ramp, clamp(0.42 + bTone + bev + sun, 0.14, 0.92), x, y, 0.20);
    });

    // 2. Sculpted normal-compensated carved cedar mountain water-flume trough (full 31px depth on EVERY slope!)
    //    Back cheek wall: d in [-10 .. -2], wet jade water-bed: d in [-2 .. +2] (0px flush w/ Zhusha & wake!),
    //    Planked outer trough belly + longitudinal runner beam + iron/bronze U-yoke clamps: d in [+2 .. +21]
    let accum = 0, lanIdx = 0;
    for (let i = 2; i < pts.length; i += 2) {
      const ax = pts[i - 2]!, ay = pts[i - 1]!, bx = pts[i]!, by = pts[i + 1]!;
      const dx = bx - ax, dy = by - ay;
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;
      const tx = dx / len, ty = dy / len;
      let nx = -ty, ny = tx;
      if (ny < 0) { nx = -nx; ny = -ny; }
      const gentle = Math.abs(dy / len) < 0.55;
      const isLast = i === pts.length - 2;
      const pad = 28;
      const bx0 = Math.min(ax, bx) - pad, bx1 = Math.max(ax, bx) + pad;
      const by0 = Math.min(ay, by) - pad, by1 = Math.max(ay, by) + pad;
      fill(c, bx0, by0, bx1, by1, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        if (isLast && (lx > lxEnd - 2 || ly > gAt(lx) + 2)) return 0;
        const s = (lx - ax) * tx + (ly - ay) * ty;
        if (s < -4 || s > len + 4) return 0;
        const d = (lx - ax) * nx + (ly - ay) * ny;
        if (d < -23 || d > 21.2) return 0;
        const dist = accum + s;

        // 2a. Handrail stanchions & twin guard-lines (gentle spans) OR low splash-guard stanchions (steep chutes)
        if (d < -10) {
          if (gentle) {
            const pCyc = ((dist % 60) + 60) % 60;
            const onPost = pCyc < 4.2 && d >= -22.5;
            if (onPost) {
              if (d < -20.5) return pCyc < 1.0 || pCyc > 3.2 ? P.umber[5]! : P.bronze[2]!;
              if (pCyc < 1.1 || pCyc > 3.1) return P.umber[5]!;
              return pCyc < 2.2 ? P.timber[2]! : P.timber[4]!;
            }
            // top carved cedar handrail & lower hemp tension line
            if (d >= -19.8 && d <= -17.4) return d < -18.5 ? P.timber[2]! : P.umber[5]!;
            if (d >= -14.4 && d <= -12.8) return d < -13.6 ? P.earth[3]! : P.umber[4]!;
            return 0;
          }
          // steep chute: stout bronze-riveted splash-guard cheek rail & stanchion ribs every 44px
          const sCyc = ((dist % 44) + 44) % 44;
          if (sCyc < 4.2 && d >= -14.2) {
            return sCyc < 1.1 || sCyc > 3.1 || d < -13.0 ? P.umber[5]! : P.timber[3]!;
          }
          if (d >= -12.6 && d <= -10.0) {
            return d < -11.4 ? P.umber[5]! : P.timber[2]!;
          }
          return 0;
        }

        // forged iron & antique-bronze U-yoke clamping straps encircling the trough every 34 px
        const yCyc = ((dist % 34) + 34) % 34;
        const isYoke = yCyc < 4.2 && s > 6 && s < len - 6;

        // 2b. Back (far) carved cedar trough cheek wall (d in [-10 .. -2]): gives real 3D U-trough depth behind Zhusha!
        if (d < -2.0) {
          if (d < -8.7) return P.umber[5]!;
          if (isYoke && d > -9.2) {
            return yCyc < 1.0 || yCyc > 3.2 ? P.umber[5]! : (d < -6.5 ? P.bronze[2]! : P.lacquer[3]!);
          }
          if (d < -6.8) return P.timber[1]!; // sunlit top rim of back cheek plank
          const backSeam = (((dist + 17) % 48) + 48) % 48 < 1.2;
          if (backSeam) return P.umber[5]!;
          const grain = (hash(Math.floor(dist / 10), Math.floor(d + 12), 631) - 0.5) * 0.14;
          return tone(P.timber, clamp(0.56 + (d + 7) * 0.04 + grain, 0.36, 0.90), x, y, 0.18);
        }

        // 2c. Shimmering wet jade-water bed (d in [-2.0 .. +2.0], locked 0px flush with FLUME_PTS!)
        if (d < 2.0) {
          const streak = ((Math.floor(dist / 5) + Math.floor(d * 1.4 + 4)) % 6 === 0);
          if (streak && d < 0.8) return P.cloud[0]!;
          return d < -0.5 ? P.jade[2]! : d < 0.8 ? P.jade[1]! : P.jade[3]!;
        }

        // 2d. Heavy planked outer cedar trough side-wall + bolted bronze U-yokes + structural runner beam (d in [+2.0 .. +21.2])
        if (d < 3.2 || d > 19.9) return P.umber[5]!;
        if (isYoke) {
          if (yCyc < 1.0 || yCyc > 3.2) return P.umber[5]!;
          // bright antique-bronze rivet bolts at d=6.8 and d=16.0
          if (Math.abs(yCyc - 2.1) < 1.0 && (Math.abs(d - 6.8) < 1.3 || Math.abs(d - 16.0) < 1.3)) return P.gold[1]!;
          return d < 7.5 ? P.bronze[2]! : d < 13.8 ? P.bronze[3]! : P.lacquer[3]!;
        }
        if (d < 5.3) return P.timber[1]!; // bright sunlit chamfered front trough lip
        if (Math.abs(d - 9.3) < 0.75 || (d >= 13.0 && d <= 14.4)) return P.umber[5]!; // plank tongue-groove & runner shadow
        if (d < 13.0) {
          // two staggered weathered cedar trough plank courses
          const course = d < 9.3 ? 0 : 1;
          const pW = 52;
          const pOff = dist + course * 26;
          const pIdx = Math.floor(pOff / pW);
          if ((((pOff % pW) + pW) % pW) < 1.3) return P.umber[5]!;
          const pVar = (hash(pIdx, course, 641) - 0.5) * 0.22;
          const grain = (hash(Math.floor(dist / 9), course * 7 + Math.floor(d), 643) - 0.5) * 0.12;
          return tone(P.timber, clamp(0.32 + (d - 5.3) * 0.042 + pVar + grain, 0.14, 0.86), x, y, 0.18);
        }
        // heavy recessed structural underside runner beam (d in [14.4 .. 19.9])
        const bGrain = (hash(Math.floor(dist / 12), Math.floor(d), 647) - 0.5) * 0.14;
        return tone(P.timber, clamp(0.58 + (d - 14.4) * 0.055 + bGrain, 0.44, 0.94), x, y, 0.20);
      });

      // Carved cedar lantern-bracket arms + glowing mountain sky-lanterns beneath gentle overhead spans
      if (Math.abs(dy / len) < 0.26 && len > 180) {
        const nL = Math.max(1, Math.floor(len / 310));
        for (let j = 0; j < nL; j++) {
          const u = (j + 0.5) / nL;
          const wx = ax + dx * u, wy = ay + dy * u;
          if (gAt(wx) - wy > 250) {
            drawLanternMount(wx, wy + 20, (lanIdx++) % 2 === 0);
          }
        }
      }
      accum += len;
    }

    // 2e. Forged iron & bronze corner miter-straps wrapping the outer trough underside cleanly at every bend
    //     (preserves continuous flowing jade water-bed & back cheek wall — ZERO stamped circular medallions!)
    for (let i = 2; i < pts.length - 2; i += 2) {
      const px = pts[i - 2]!, py = pts[i - 1]!;
      const vx = pts[i]!, vy = pts[i + 1]!;
      const nxP = pts[i + 2]!, nyP = pts[i + 3]!;
      const l1 = Math.hypot(vx - px, vy - py), l2 = Math.hypot(nxP - vx, nyP - vy);
      if (l1 < 1 || l2 < 1) continue;
      const dot = ((vx - px) * (nxP - vx) + (vy - py) * (nyP - vy)) / (l1 * l2);
      if (dot > 0.985) continue;
      fill(c, vx - 10, vy - 9, vx + 10, vy + 21, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const dx = lx - vx, dy = ly - vy;
        // subtle miter fill across the back cheek & wet water bend so no V-gap opens on convex bends
        if (Math.abs(dx) <= 6.5 && dy >= -9 && dy <= 2.2) {
          if (dy < -7.8) return P.umber[5]!;
          if (dy < -6.2) return P.timber[1]!;
          if (dy < -1.8) return P.timber[4]!;
          return Math.abs(dx) < 3.2 && dy < 0.6 ? P.cloud[0]! : P.jade[1]!;
        }
        // forged square-chamfered cedar & bronze corner gusset strap clasping the trough belly (dy in [2..20])
        if (dy >= 2.2 && dy <= 20.4 && Math.abs(dx) <= 7.5 - Math.max(0, dy - 14) * 0.45) {
          const hw = 7.5 - Math.max(0, dy - 14) * 0.45;
          if (dy < 3.4 || dy > 19.2 || Math.abs(dx) > hw - 1.2) return P.umber[5]!;
          // paired vertical bronze corner straps & rivets
          if (Math.abs(Math.abs(dx) - 2.6) < 1.35) {
            if (Math.abs(dy - 7.5) < 1.3 || Math.abs(dy - 14.5) < 1.3) return P.gold[1]!;
            return dy < 12 ? P.bronze[2]! : P.lacquer[3]!;
          }
          if (dy < 5.2) return P.timber[1]!;
          if (dy > 13.4 && dy < 14.6) return P.umber[5]!;
          return tone(P.timber, clamp(0.32 + (dy - 4) * 0.032 + (dx > 0 ? 0.12 : -0.06), 0.16, 0.90), x, y, 0.18);
        }
        return 0;
      });
    }

    // 3. Carved stone chute collar, timber sill cap, and foaming jade water splash nestled INSIDE the stone cistern
    //    (drawn cleanly around the trough mouth so the cedar aqueduct embeds solidly with ZERO gap or erased wood!)
    // Horizontal timber sill beam bolting the trough mouth onto the stone abutment shoulder
    fill(c, lxEnd - 22, lyEnd - 14, lxEnd + 4, lyEnd + 22, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const gl = gAt(lx);
      if (ly > gl + 2) return 0;
      const trY = lyEnd + (lx - lxEnd) * endSlope;
      // iron-strapped timber collar band clasping the flume mouth right at the stone spout
      if (lx >= lxEnd - 12 && lx <= lxEnd + 2 && Math.abs(ly - (trY + 8)) < 11.5) {
        if (lx < lxEnd - 10.6 || lx > lxEnd + 0.6 || Math.abs(ly - (trY + 8)) > 10.2) return P.umber[5]!;
        if (Math.abs(lx - (lxEnd - 5)) < 1.8) return P.bronze[2]!;
        return tone(P.timber, ly < trY + 8 ? 0.30 : 0.62, x, y, 0.20);
      }
      return 0;
    });
    // Foaming jade water stream pouring out of the trough mouth into the carved stone cistern + front stone cistern lip
    fill(c, lxEnd - 2, lyEnd - 26, lxEnd + 37, gAt(lxEnd + 37) + 14, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const gl = gAt(lx);
      if (ly > gl + 11) return 0;
      if (lx >= lxEnd - 1 && lx <= lxEnd + 36 && ly >= gl - 5) {
        if (lx < lxEnd + 0.6 || lx > lxEnd + 34.4 || ly < gl - 3.6 || ly > gl + 9.4) return P.karst[7]!;
        if (ly < gl - 1.2) return tone(COOL_ST, 0.24, x, y, 0.20);
        const bi = Math.floor((lx - lxEnd) / 14);
        const inX = (((lx - lxEnd) % 14) + 14) % 14;
        if (inX < 1.2) return P.karst[7]!;
        if (hash(Math.floor(lx / 2), Math.floor(ly / 2), 811) > 0.72) return P.pine[3]!;
        return tone(bi % 2 === 0 ? WARM_ST : COOL_ST, clamp(0.44 + (lx - lxEnd) / 70 * 0.20, 0.18, 0.90), x, y, 0.20);
      }
      if (!p.noSplash && lx >= lxEnd - 1 && lx <= lxEnd + 30 && ly < gl - 4) {
        const dx = lx - lxEnd;
        const jetY = (lyEnd - 1) + dx * 0.42 + (dx * dx) * 0.018;
        const inJet = dx >= 0 && dx <= 21 && Math.abs(ly - jetY) < 3.4 - dx * 0.06;
        const inPool = dx >= 2 && dx <= 27 && ly >= gl - 10;
        const spDist = Math.hypot((dx - 13) / 11, (ly - (gl - 9)) / 5.5);
        const inSpray = spDist < 1 && ((Math.floor(lx) + Math.floor(ly)) % 2 === 0 || spDist < 0.56);
        if (inJet) {
          return Math.abs(ly - jetY) < 1.3 ? P.cloud[0]! : P.jade[1]!;
        }
        if (inSpray) {
          return spDist < 0.52 ? P.cloud[0]! : P.jade[0]!;
        }
        if (inPool) {
          const wave = Math.sin(lx * 0.65) > 0.35 && ly < gl - 7.5;
          return wave ? P.cloud[0]! : tone(P.jade, clamp(0.24 + (ly - (gl - 10)) * 0.09, 0.14, 0.76), x, y, 0.20);
        }
      }
      return 0;
    });
  },
});

export interface YuemenFlumeLanternP {
  /** Crimson (true) or warm parchment (false) overhead aqueduct sky-lantern; anchor at bracket `(wx, topY)`. */
  crimson?: boolean;
  phase?: number;
  frame?: number;
}

/**
 * Live 8-frame swaying overhead Yuemen aqueduct sky-lantern & fluttering twin crimson silk tassels
 * hanging cleanly from `yuemen.flume`'s fixed carved cedar bracket arm (paired with `noLanterns: true` -> ZERO ghost doubles!).
 */
export const yuemenFlumeLantern = definePainter<YuemenFlumeLanternP>("yuemen.flumelantern", {
  bounds() {
    return [-18, 7, 18, 52];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const ph = ((f / 8) + (p.phase ?? 0)) * Math.PI * 2;
    const isCrimson = p.crimson ?? true;
    const swing = Math.sin(ph) * 2.8 + Math.sin(ph * 2 + 0.9) * 0.45;
    const flick = 0.08 * Math.cos(ph * 2 + 1.3);
    // Swinging forged-iron suspension ring & chain link (y = 8..15)
    fill(c, -5, 8, 5, 16, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const ct = clamp((ly - 8) / 7, 0, 1);
      const cx = swing * ct * 0.85;
      const dx = Math.abs(lx - cx);
      if (dx > 1.35) return 0;
      return dx < 0.72 ? P.bronze[2]! : P.ink[0]!;
    });
    // Sculpted swaying ribbed wood-framed sky-lantern with glowing breathing ember core
    const rx = 8.5, ry = 10.5, cx = swing, cy = 15 + ry;
    fill(c, cx - rx - 2, cy - ry - 2.5, cx + rx + 2, cy + ry + 2.5, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const du = (lx - cx) / rx, dv = (ly - cy) / ry;
      const d2 = du * du + dv * dv;
      if (Math.abs(dv) >= 0.80 && Math.abs(dv) <= 1.08 && Math.abs(du) <= 0.62) {
        return Math.abs(du) > 0.48 || Math.abs(dv) > 0.98 ? P.umber[5]! : P.bronze[2]!;
      }
      if (d2 > 1) return 0;
      if (d2 > 0.80) return P.umber[5]!;
      if (Math.abs(Math.abs(du) - 0.42) < 0.09) return P.umber[4]!;
      const core = Math.hypot((du + 0.14) * 1.1, dv);
      if (isCrimson) {
        if (core < 0.38 + flick) return tone(P.ember, clamp(core * 1.9 - flick, 0.05, 0.90), x, y, 0.20);
        return tone(P.red, clamp(0.40 + (du + 0.22) * 0.36 + Math.abs(dv) * 0.24 - flick, 0.28, 0.94), x, y, 0.20);
      }
      if (core < 0.36 + flick) return tone(P.ember, clamp(core * 1.3 - flick, 0.04, 0.72), x, y, 0.20);
      return tone(P.paper, clamp(0.18 + (du + 0.22) * 0.30 + Math.abs(dv) * 0.24 - flick, 0.08, 0.84), x, y, 0.20);
    });
    // Bronze knot collar & twin fluttering crimson silk tassels
    const tasY0 = cy + ry + 1;
    fill(c, cx - 7, tasY0, cx + 7, tasY0 + 11, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const dy = ly - tasY0;
      if (dy < 0 || dy > 10.2) return 0;
      const vt = dy / 10.2;
      const tCx = cx + swing * 0.22 + vt * (swing * 0.78 + Math.sin(ph - dy * 0.26) * 1.45);
      const dx = lx - tCx;
      if (dy < 2.0) return Math.abs(dx) < 1.65 ? P.bronze[2]! : 0;
      if (Math.abs(dx) < 0.55 && dy > 3.2) return 0; // split twin silk strands!
      if (Math.abs(dx) > 2.15) return 0;
      return dy > 6.8 ? P.red[5]! : P.red[2]!;
    });
  },
});

export interface YuemenFlumeSplashP {
  /** Ring center offset relative to flume spout `(RING_CX - lxEnd, RING_CY - lyEnd)` and outer ring radius `r`. */
  rx: number;
  ry: number;
  r: number;
  frame?: number;
}

/**
 * Live 8-frame gushing jade-and-whitewater spout stream, foaming splash crest, leaping mist pearls,
 * and animated cistern ripples nestled cleanly inside `yuemen.flume`'s stone receiving cistern
 * (paired with `noSplash: true` on `yuemen.flume` -> ZERO ghost doubles!).
 */
export const yuemenFlumeSplash = definePainter<YuemenFlumeSplashP>("yuemen.flumesplash", {
  bounds() {
    return [-4, -28, 36, 16];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const t0 = f / 8;
    const ph = t0 * Math.PI * 2;
    const gAt = (lx: number): number => p.ry - Math.sqrt(Math.max(0, p.r * p.r - (lx - p.rx) * (lx - p.rx)));

    // 1. Live rushing arching water jet, boiling foam splash crown & shimmering cistern ripples
    fill(c, -2, -24, 32, 12, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const gl = gAt(lx);
      if (ly >= gl - 4.0) return 0;
      if (lx < -1 || lx > 30) return 0;
      const dx = lx;
      // Pulsing arching water stream pouring out of cedar spout
      const jetWob = Math.sin(dx * 0.34 - ph) * 0.55;
      const jetY = -1 + dx * 0.42 + (dx * dx) * 0.018 + jetWob;
      const jetHalf = 3.5 - dx * 0.05 + Math.sin(ph + dx * 0.25) * 0.35;
      if (dx >= 0 && dx <= 22 && Math.abs(ly - jetY) < jetHalf) {
        const ribbon = Math.sin(dx * 0.55 - ph * 2.0 + (ly - jetY) * 0.6);
        if (Math.abs(ly - jetY) < 1.35 || ribbon > 0.52) return P.cloud[0]!;
        return ribbon > -0.15 ? P.jade[0]! : P.jade[1]!;
      }
      // Boiling frothy whitewater splash plume rising out of the cistern basin
      const spPulse = 1 + Math.sin(ph) * 0.14;
      const spCx = 13.5 + Math.sin(ph + 0.8) * 1.4;
      const spCy = gl - 9.5 - Math.sin(ph) * 1.1;
      const spDist = Math.hypot((dx - spCx) / (11.5 * spPulse), (ly - spCy) / (6.2 * spPulse));
      if (spDist < 1.0) {
        const froth = Math.sin(dx * 0.85 - ph) * Math.cos((ly - spCy) * 0.9 + ph);
        if (spDist < 0.56 || froth > 0.28) return spDist < 0.50 ? P.cloud[0]! : P.cloud[1]!;
        if (froth > -0.18) return P.jade[0]!;
      }
      // Agitated shimmering cistern water surface
      if (dx >= 2 && dx <= 28 && ly >= gl - 10.5) {
        const wave = Math.sin(dx * 0.62 - ph * 2) > 0.32 && ly < gl - 7.2;
        return wave ? P.cloud[0]! : tone(P.jade, clamp(0.22 + (ly - (gl - 10.5)) * 0.09, 0.12, 0.76), x, y, 0.20);
      }
      return 0;
    });

    // 2. Six crisp leaping spray droplets / mist pearls arcing above the splash crest
    for (let i = 0; i < 6; i++) {
      const prog = (t0 + i / 6) % 1;
      const dir = i % 2 === 0 ? 1 : -1;
      const px = 13.5 + dir * (2.5 + prog * (7.5 + (i % 3) * 2.8));
      const gl = gAt(px);
      const arc = Math.sin(prog * Math.PI) * (9.5 + (i % 3) * 2.5);
      const py = gl - 11.0 - arc;
      if (prog < 0.08 || prog > 0.92) continue;
      const X = Math.round(c.X(px)), Y = Math.round(c.Y(py));
      c.buf.set(X, Y, prog < 0.55 ? P.cloud[0]! : P.jade[0]!);
      if (prog < 0.45 && i % 2 === 0) c.buf.set(X + 1, Y, P.cloud[1]!);
    }
  },
});

export interface YuemenFlumeFlowP {
  /** Local polyline [x0, y0, x1, y1, ...] relative to the sprite's anchor point. */
  pts: number[];
  /** Paint the bubbling intake crest right at the Tsuji mouth lip (true on upper mouth, false on mid/lower runs). */
  intake?: boolean;
  /** Optional px trim at the final segment end so the lower splash chute joins `yuemen-flume-splash` 0px flush. */
  trimEnd?: number;
  frame?: number;
}

/**
 * Live 8-frame sunlit mountain-spring water-flow shimmer gliding seamlessly down Tsuji's upper
 * bamboo flume mouth & Yuemen's lower overhead aqueduct + final splash chute (`yuemen.flumeflow`, Round 52-53):
 * strictly locked 1:1 inside `yuemen.flume`'s wet jade trough bed (`|d| <= 1.85 px`, 0px timber bleed!)
 * with racing sunlit whitewater foam streaks & sparkling jade-turquoise current highlights.
 */
export const yuemenFlumeFlow = definePainter<YuemenFlumeFlowP>("yuemen.flumeflow", {
  bounds(p) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < p.pts.length; i += 2) {
      x0 = Math.min(x0, p.pts[i]!); x1 = Math.max(x1, p.pts[i]!);
      y0 = Math.min(y0, p.pts[i + 1]!); y1 = Math.max(y1, p.pts[i + 1]!);
    }
    return [x0 - 8, y0 - 8, x1 + 8, y1 + 8];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const t0 = f / 8;
    const ph = t0 * Math.PI * 2;
    const pts = p.pts;
    const showIntake = p.intake ?? true;
    const trimEnd = p.trimEnd ?? 0;
    let accum = 0;
    for (let i = 2; i < pts.length; i += 2) {
      const ax = pts[i - 2]!, ay = pts[i - 1]!, bx = pts[i]!, by = pts[i + 1]!;
      const dx = bx - ax, dy = by - ay;
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;
      const isLast = i === pts.length - 2;
      const maxS = isLast ? Math.max(0, len - trimEnd) : len;
      const tx = dx / len, ty = dy / len;
      let nx = -ty, ny = tx;
      if (ny < 0) { nx = -nx; ny = -ny; }
      const pad = 6;
      const bx0 = Math.min(ax, bx) - pad, bx1 = Math.max(ax, bx) + pad;
      const by0 = Math.min(ay, by) - pad, by1 = Math.max(ay, by) + pad;
      fill(c, bx0, by0, bx1, by1, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const s = (lx - ax) * tx + (ly - ay) * ty;
        if (s < 0 || s > maxS) return 0;
        const d = (lx - ax) * nx + (ly - ay) * ny;
        // Strictly inside wet jade water channel (d in [-1.85 .. +1.85]), preserving cedar cheek & lip 0px clean!
        if (d < -1.85 || d > 1.85) return 0;
        const dist = accum + s;
        // Seamless downstream-scrolling wave (32px wavelength advances 1 full wavelength per 8-frame loop!)
        const flow = dist - t0 * 32;
        const cyc = ((flow % 32) + 32) % 32;
        const laneWave = Math.sin(flow * 0.1963495 + d * 1.15);
        // Bubbling sunlit intake crest right at the Tsuji mouth lip (first 16px when `intake` is active)
        if (showIntake && dist >= 1 && dist < 16) {
          const intake = Math.sin(dist * 0.72 - ph * 2.0 + d * 1.4);
          if (intake > 0.36 && Math.abs(d) < 1.35) return P.paper[0]!;
          if (intake > -0.10) return P.jade[0]!;
        }
        // Crisp racing whitewater foam streaks gliding down the center of the water trough
        if (Math.abs(d) < 1.15 && ((cyc > 2 && cyc < 11) || (cyc > 18 && cyc < 24))) {
          if (Math.abs(d) < 0.65 && (cyc < 9 || (cyc > 19 && cyc < 23))) return P.paper[0]!;
          return P.cloud[0]!;
        }
        // Sparkling sunlit turquoise-jade current highlights along the channel flanks
        if (laneWave > 0.38) return d < 0.5 ? P.jade[0]! : P.jade[1]!;
        if (laneWave < -0.52) return P.jade[3]!;
        return 0;
      });
      accum += len;
    }
  },
});

// ---------------------------------------------------------------------------
// Tsuji 辻 Imperial Sky-Causeway, Crossroads Pavilions & Wayside Shrine
// ---------------------------------------------------------------------------

export interface TsujiCausewayP {
  /** Length, px; anchor is the walk line at west end (KUMOJI_X1, TSUJI_Y). */
  w: number;
  /** Depth of the masonry viaduct deck below the walk line, px (default 250). */
  depth: number;
  /** X offsets (px from west end) of structural pier buttresses. */
  piers?: number[];
  /** Optional relative walk polyline [x, y, ...] for sloping ramps (e.g. kumoji-east); defaults to flat y=0. */
  pts?: number[];
  /** Sculpt the west end (lx = 0..172) as a sweeping cantilevered stone corbel arch & cliff strut into the anchor monolith (Kumoji Station). */
  cantileverWest?: boolean;
  /** Skip static lower fairlead pulley, overhead R=16 bullwheel & east gantry lantern so live animated sprites replace them cleanly (Round 25 W4). */
  noWheel?: boolean;
}

/**
 * Replaces Tsuji's flat beige floor slab (and sloping kumoji-east ramp) with a monumental
 * weathered-stone imperial sky-causeway:
 * - Carved back stone parapet balustrade rising 36 px behind the walkway (open baluster cutouts!)
 * - Beveled limestone flagstone coping, carved seigaiha/diamond stone frieze
 * - Varied-height sandstone & karst ashlar courses, quoined pier buttresses, blind viaduct arches,
 *   creeping dark-pine cliff vines, and chamfered bottom cornice molding.
 */
export const tsujiCauseway = definePainter<TsujiCausewayP>("tsuji.causeway", {
  bounds(p) {
    let minY = 0, maxY = 0;
    if (p.pts) {
      for (let i = 1; i < p.pts.length; i += 2) {
        minY = Math.min(minY, p.pts[i]!);
        maxY = Math.max(maxY, p.pts[i]!);
      }
    }
    return [p.cantileverWest ? -52 : -16, p.cantileverWest ? minY - 264 : minY - 46, p.w + 34, maxY + p.depth + 62];
  },
  paint(c, p) {
    const W = p.w, D = p.depth;
    // Round 75 (W-HUNT-75-05): Unified cool weathered P.karst slate-limestone across Kumoji & Tsuji viaducts (ZERO warm tan/4x4 Bayer!)
    const WARM_STONE = [P.karst[0]!, P.karst[1]!, P.karst[2]!, P.karst[3]!, P.karst[4]!, P.karst[5]!, P.karst[6]!];
    const COOL_STONE = [P.karst[1]!, P.karst[2]!, P.karst[3]!, P.karst[4]!, P.karst[5]!, P.karst[6]!, P.karst[7]!];
    const piers = p.piers ?? [];
    const pts = p.pts;
    const topAt = (lx: number): number => {
      if (!pts || pts.length < 4) return 0;
      if (lx <= pts[0]!) return pts[1]!;
      for (let i = 2; i < pts.length; i += 2) {
        if (lx <= pts[i]! || i === pts.length - 2) {
          const ax = pts[i - 2]!, ay = pts[i - 1]!, bx = pts[i]!, by = pts[i + 1]!;
          return ay + (clamp((lx - ax) / Math.max(1e-6, bx - ax), 0, 1)) * (by - ay);
        }
      }
      return pts[pts.length - 1]!;
    };
    let minY = 0, maxY = 0;
    if (pts) for (let i = 1; i < pts.length; i += 2) { minY = Math.min(minY, pts[i]!); maxY = Math.max(maxY, pts[i]!); }
    const xPadL = -10;
    const xPadR = p.cantileverWest ? W + 2 : pts ? W + 30 : W + 10;

    // 1. Carved imperial back stone parapet balustrade rising behind the street walk line (-42..1 relative to topAt)
    const postStep = 136;
    fill(c, -8, minY - 42, p.cantileverWest ? W + 2 : pts ? W + 28 : W + 8, maxY + 1, (x, y) => {
      const lx = c.lx(x + 0.5);
      const ly = c.ly(y + 0.5) - topAt(lx);
      if (ly < -42 || ly > 1) return 0;
      const inSpan = ((lx % postStep) + postStep) % postStep;
      const pDist = Math.min(inSpan, postStep - inSpan);
      // carved square stone parapet posts with lotus-bud finials every 136 px
      if (pDist < 8.5) {
        if (ly < -36) {
          const capT = (-36 - ly) / 6;
          if (pDist > 5.5 * (1 - capT * 0.65)) return 0;
          if (pDist > 5.5 * (1 - capT * 0.65) - 1.2 || ly < -41) return P.karst[7]!;
          return tone(COOL_STONE, inSpan < 9 ? 0.22 : 0.56, x, y, 0.20);
        }
        if (pDist > 7.2 || Math.abs(ly + 35) < 1.2) return P.karst[7]!;
        if (ly > -7 && hash(Math.floor(lx / 2), Math.floor(ly / 2), 901) > 0.66) return P.pine[4]!;
        return tone(COOL_STONE, clamp((inSpan < 9 ? 0.30 : 0.58) + (hash(Math.floor(lx / 3), Math.floor(ly / 3), 903) - 0.5) * 0.14, 0.14, 0.92), x, y, 0.20);
      }
      if (ly < -33) return 0;
      // upper coping rail (-33..-26)
      if (ly < -25.5) {
        if (ly < -31.8 || ly > -26.8) return P.karst[7]!;
        return tone(COOL_STONE, ly < -29.5 ? 0.16 : 0.44, x, y, 0.20);
      }
      // low stone plinth curb (-9..0)
      if (ly > -9.5) {
        if (ly < -8.2) return P.stone[1]!;
        return tone(COOL_STONE, clamp(0.46 + (hash(Math.floor(lx / 3), Math.floor(ly / 2), 905) - 0.5) * 0.12, 0.18, 0.90), x, y, 0.20);
      }
      // middle carved stone balusters & diamond fretwork (-25.5..-9.5)
      const balX = (((lx + 200) % 22) + 22) % 22;
      if (balX < 5.5) {
        if (balX < 1.1 || balX > 4.4) return P.karst[7]!;
        return tone(COOL_STONE, balX < 2.8 ? 0.30 : 0.60, x, y, 0.20);
      }
      return 0;
    });

    // 2. Monumental viaduct deck face, stepped pier haunches & under-arch corbel relief below walk (0..D+56)
    const COPE = 14, FRIEZE_END = 58, BOT_MOLD = D - 14;
    const archPer = 224;
    const archR = 62;
    const westKeep = p.cantileverWest ? 220 : 110;
    const westCurveX = (ct: number): number => {
      const c0 = clamp(ct, 0, 1);
      const qArch = Math.sqrt(Math.max(0, 1 - (1 - c0) * (1 - c0)));
      return -10 + (0.56 * qArch + 0.44 * Math.pow(c0, 0.52)) * 176;
    };
    // Sorted list of rock-grounded pier centerlines (monoliths + Kumoji's 3 eastern karst-spur piers);
    // any wide chasm gap (> 420px) between consecutive grounded piers becomes a sweeping Song Zhaozhou
    // open-spandrel segmental stone arch bridge (ZERO dangling boat-keel piers floating over clouds!).
    const groundedPiers = [
      ...(p.cantileverWest ? [200, 672, 896, 1120] : []),
      ...piers,
    ].sort((a, b) => a - b);
    const wideSpans: [number, number][] = [];
    for (let i = 0; i + 1 < groundedPiers.length; i++) {
      const pL = groundedPiers[i]!, pR = groundedPiers[i + 1]!;
      if (pR - pL > 420) {
        const padL = p.cantileverWest && pL === 1120 ? 38 : 44;
        const padR = 44;
        if (pR - padR - (pL + padL) > 240) wideSpans.push([pL + padL, pR - padR]);
      }
    }
    const spanAt = (lx: number): [number, number] | null => {
      for (const sp of wideSpans) if (lx > sp[0] && lx < sp[1]) return sp;
      return null;
    };
    const SPRING_BOT = BOT_MOLD - 4;
    const CROWN_Y = FRIEZE_END + 64;
    const mainArchY = (u: number): number => {
      const s = 4 * u * (1 - u);
      return SPRING_BOT - (SPRING_BOT - CROWN_Y) * Math.pow(clamp(s, 0, 1), 0.68);
    };
    fill(c, xPadL, minY, xPadR, maxY + D + 58, (x, y) => {
      const lx = c.lx(x + 0.5);
      const ly = c.ly(y + 0.5) - topAt(lx);
      if (ly < 0 || ly > D + 58) return 0;
      // 2a. Beveled weathered cool-slate flagstone coping (0..14) with chiseled arris & moss seams
      if (ly < COPE) {
        if (ly < 1.8) return (hash(Math.floor(lx / 4), 1, 909) > 0.82) ? P.karst[1]! : P.karst[0]!;
        if (ly > COPE - 1.5) return P.karst[8]!;
        const bi = Math.floor(lx / 54);
        const inB = ((lx % 54) + 54) % 54;
        if (inB < 1.4) return hash(bi, 2, 910) > 0.78 ? P.pine[4]! : P.karst[7]!;
        const shift = (hash(bi, 1, 911) - 0.5) * 0.18;
        const strata = (vnoise(lx * 0.09, ly * 0.28, 912) - 0.5) * 0.14;
        const rough = (hash(Math.floor(lx / 2), Math.floor(ly / 2), 913) - 0.5) * 0.10;
        const arris = inB < 3.0 ? -0.09 : inB > 51.5 ? 0.10 : 0;
        return tone(COOL_STONE, clamp((ly < 5.5 ? 0.22 : 0.44) + shift + strata + rough + arris, 0.08, 0.92), x, y, 0);
      }
      // 2b. Round 78 (W-HUNT-78-06A): Sculpted high-relief imperial stone frieze band (14..58) matching `court-found.ts`
      //     (beveled pilasters w/ capitals & plinths, recessed weathered panels, sunlit/undercut 3D seigaiha & lozenge medallions!)
      if (ly < FRIEZE_END) {
        const fv = (ly - COPE) / (FRIEZE_END - COPE);
        if (fv < 0.06) return P.karst[8]!; // crisp coping overhang shadow line
        if (fv > 0.93) return P.karst[7]!;
        if (fv > 0.86) return P.karst[1]!; // sunlit lower frieze sill lip
        const pilPer = 224;
        const inP = ((lx % pilPer) + pilPer) % pilPer;
        const pDist = Math.min(inP, pilPer - inP);
        const pGran = (vnoise(lx * 0.16, ly * 0.24, 914) - 0.5) * 0.14 + (hash(Math.floor(lx / 2), Math.floor(ly / 2), 915) - 0.5) * 0.08;
        // Projecting carved fluted stone pilasters every 224 px w/ stepped abacus capital, plinth foot & weathered grain
        if (pDist < 14.5) {
          const relP = inP < 14.5 ? inP : inP - pilPer; // -14.5..+14.5
          if (pDist > 13.0) return relP > 0 ? P.karst[8]! : P.karst[6]!;
          if (fv < 0.20 || fv > 0.78) {
            if (Math.abs(fv - 0.20) < 0.035 || Math.abs(fv - 0.78) < 0.035) return P.karst[7]!;
            const capLit = (fv < 0.13 || fv > 0.82 ? -0.10 : 0.08) + (relP / 14.5) * 0.18;
            return tone(COOL_STONE, clamp(0.32 + capLit + pGran, 0.10, 0.88), x, y, 0);
          }
          const fluteDist = Math.abs(Math.abs(relP) - 4.8);
          if (fluteDist < 1.8) return relP < 0 ? (fluteDist < 0.8 ? P.karst[6]! : P.karst[4]!) : (fluteDist < 0.8 ? P.karst[5]! : P.karst[2]!);
          const pilLit = relP < -9.5 ? -0.16 : relP > 9.5 ? 0.18 : (relP / 14.5) * 0.10;
          return tone(COOL_STONE, clamp(0.34 + pilLit + pGran, 0.10, 0.90), x, y, 0);
        }
        // Cast shadow trailing right of each pilaster & recessed carved panel molding frame
        if (inP >= 14.5 && inP < 19.0) return tone(COOL_STONE, clamp(0.68 + pGran * 0.6, 0.48, 0.94), x, y, 0);
        const panelI = Math.floor(lx / pilPer);
        const panMarginX = Math.min(inP - 14.5, pilPer - 14.5 - inP);
        const panMarginY = Math.min(ly - (COPE + 3), (FRIEZE_END - 6) - ly);
        const inRecess = panMarginX > 5.5 && panMarginY > 4.2;
        if (!inRecess) {
          const isTopLeftLip = (inP - 14.5 <= 5.5) || (ly - (COPE + 3) <= 4.2);
          const frameSh = isTopLeftLip ? 0.12 : -0.14;
          return tone(COOL_STONE, clamp(0.44 + frameSh + pGran, 0.14, 0.90), x, y, 0);
        }
        // Subtle inner shadow along recessed frame edge
        const frameShadow = (inP - 14.5 < 7.6 || ly - (COPE + 3) < 6.4) ? 0.16 : (pilPer - 14.5 - inP < 7.2 || (FRIEZE_END - 6) - ly < 5.8) ? -0.10 : 0;
        const panelVar = (hash(panelI, 4, 916) - 0.5) * 0.12;
        const vy = (fv - 0.47) * (FRIEZE_END - COPE);
        let relief = 0;
        if (panelI % 2 === 0) {
          // High-relief sculpted stone cloud-wave (`seigaiha`) medallions w/ sunlit upper-left bevel, shaded undercut & center pearl
          const wp = 36;
          const wx = (((inP - 18) % wp) + wp) % wp - wp * 0.5;
          const wd = Math.hypot(wx, vy - 8.5);
          const dirLit = (wx * 0.62 + (vy - 8.5) * 0.78) / Math.max(2, wd); // -1 sunlit top-left .. +1 shaded bot-right
          if (wd < 3.4) {
            relief = dirLit < 0 ? -0.24 : 0.20;
          } else if (Math.abs(wd - 9.2) < 2.1 || Math.abs(wd - 15.6) < 2.2) {
            const ringOff = Math.abs(wd - 9.2) < 2.1 ? wd - 9.2 : wd - 15.6;
            relief = ringOff < -0.5 ? -0.22 + dirLit * 0.08 : ringOff > 0.6 ? 0.24 : dirLit * 0.16;
          } else if (Math.abs(wd - 12.4) < 1.2 || Math.abs(wd - 18.2) < 1.1) {
            relief = 0.22; // carved recessed shadow groove
          }
        } else {
          // High-relief beveled 4-facet stone lozenge/ruyi medallions w/ sunlit upper-left facet, shaded lower-right facet & boss
          const fp = 40;
          const sx = (((inP - 18) % fp) + fp) % fp - fp * 0.5;
          const fx = Math.abs(sx);
          const dia = fx * 0.92 + Math.abs(vy) * 1.12;
          if (dia < 5.5) {
            relief = (sx + vy < 0) ? -0.26 : 0.22;
          } else if (dia < 11.8) {
            if (dia > 9.8) relief = (sx + vy < 0) ? -0.20 : 0.24;
            else relief = (sx * 0.55 + vy * 0.85 < 0) ? -0.14 : 0.14;
          } else if (dia < 14.0) {
            relief = 0.26; // deep carved outer groove around medallion
          } else if (Math.abs(vy) < 1.7 && fx > 13.5) {
            relief = vy < 0 ? -0.18 : 0.20; // carved horizontal tie bar linking medallions
          }
        }
        const overhang = ly < COPE + 8 ? 0.14 : 0;
        const mossF = (ly < COPE + 7 || ly > FRIEZE_END - 9) && vnoise(lx * 0.24, ly * 0.24, 918) > 0.74;
        if (mossF) return P.pine[4]!;
        return tone(COOL_STONE, clamp(0.54 + relief + frameShadow + panelVar + overhang + pGran, 0.12, 0.96), x, y, 0);
      }
      // 2b2. Kumoji Station west cantilevered CONCAVE quarter-arch stone vault sweeping organically
      //      straight onto the top abacus capital of the west monolith abutment (clean stone intrados + vines, ZERO stray diagonal stick!)
      if (p.cantileverWest && ly >= FRIEZE_END && lx < 204 && ly <= D + 2) {
        const ct = clamp((ly - FRIEZE_END) / Math.max(1, BOT_MOLD - 6 - FRIEZE_END), 0, 1);
        const curveX = westCurveX(ct);
        if (lx < curveX) {
          // Round 82 (W-HUNT-82-07): Soft compact mossy leaf tufts tucked cleanly under concave stone arch soffit
          // (replaces rigid vertical 1px-3px barcode icicle vines!)
          const vWave = vnoise(lx * 0.14, 17, 943);
          const vLen = vWave > 0.64 && lx > 14 && lx < 150 ? (vWave - 0.64) * 38 : 0;
          if (vLen > 4) {
            let lo = 0, hi = 1;
            for (let it = 0; it < 7; it++) {
              const mid = (lo + hi) * 0.5;
              if (westCurveX(mid) < lx) lo = mid; else hi = mid;
            }
            const archRimY = FRIEZE_END + ((lo + hi) * 0.5) * (BOT_MOLD - 6 - FRIEZE_END);
            if (ly > archRimY && ly < archRimY + vLen) {
              const prog = (ly - archRimY) / vLen;
              if (vnoise(lx * 0.24, ly * 0.22, 949) > 0.42 + prog * 0.42) return vnoise(lx * 0.25, ly * 0.25, 949) > 0.58 ? P.pine[2]! : P.pine[4]!;
            }
          }
          return 0;
        }
        // uniform smooth radial carved stone arch voussoirs + crisp shaded intrados bevel (clamped normalScale eliminates top pinch!)
        if (ly < BOT_MOLD - 8) {
          const dxdt = (westCurveX(ct + 0.01) - westCurveX(ct - 0.01)) / (0.02 * Math.max(1, BOT_MOLD - 6 - FRIEZE_END));
          const normalScale = Math.max(0.46, 1 / Math.hypot(1, dxdt));
          const perpDist = (lx - curveX) * normalScale;
          if (perpDist < 15.0) {
            if (perpDist < 1.8 || perpDist > 13.5) return P.karst[7]!;
            const vPos = ct * 11;
            const vIdx = Math.floor(vPos);
            const vFrac = vPos - vIdx;
            if (vFrac < 0.09) return P.karst[7]!;
            const vRamp = vIdx % 2 === 0 ? WARM_STONE : COOL_STONE;
            const sh = perpDist < 5.2 ? 0.16 : -0.06;
            return tone(vRamp, clamp(0.45 + sh + (hash(vIdx, 5, 951) - 0.5) * 0.14, 0.16, 0.94), x, y, 0.14);
          }
        }
      }
      // 2b3. STEPPED FLARED STONE PIER HAUNCHES & MOSS-GRIPPED BATTERED BUTTRESS PLINTHS (BOT_MOLD-8..D+54)!
      //      Descends cleanly from every viaduct pier onto the supporting karst monolith crown (`z: -0.5` over `z: -2`)
      //      PLUS a west abutment haunch at `lx = 200` (`264.0 H`) seamlessly catching the concave quarter-arch!
      if (ly >= BOT_MOLD - 8) {
        const renderPierHaunch = (px: number, shaftHW: number, footHW: number, maxDrop: number, seedOff: number): number => {
          const pdx = lx - px;
          const apdx = Math.abs(pdx);
          if (apdx > footHW + 6) return 0;
          // Projecting stepped pier abacus capital crowning the shaft right at BOT_MOLD (ly = BOT_MOLD-8 .. BOT_MOLD+4)
          if (ly < BOT_MOLD + 4) {
            const capHW = shaftHW + (ly < BOT_MOLD - 2 ? 7 : 10);
            if (apdx > capHW) return 0;
            if (apdx > capHW - 1.5 || ly > BOT_MOLD + 2.4) return P.karst[7]!;
            if (ly < BOT_MOLD - 6.2) return P.stone[0]!;
            const litC = pdx < -capHW * 0.55 ? -0.10 : pdx > capHW * 0.55 ? 0.14 : 0;
            return tone(COOL_STONE, clamp((ly < BOT_MOLD - 2 ? 0.30 : 0.48) + litC, 0.12, 0.92), x, y, 0.14);
          }
          // Stepped battered stone pier haunch flaring smoothly downward onto the karst monolith crown!
          const dt = clamp((ly - (BOT_MOLD + 4)) / Math.max(1, maxDrop), 0, 1);
          const stepFlare = dt < 0.28 ? shaftHW + 10 + (dt / 0.28) * 8 : dt < 0.34 ? shaftHW + 21 : shaftHW + 21 + Math.pow((dt - 0.34) / 0.66, 0.78) * (footHW - (shaftHW + 21));
          if (apdx > stepFlare) return 0;
          // Organic jagged stone teeth at the bottom foot so cyclopean masonry locks seamlessly into the cliff rock
          const edgeTaper = apdx > footHW - 16 ? (apdx - (footHW - 16)) * 0.65 : 0;
          const jaggedBot = BOT_MOLD + 4 + maxDrop - 12 + Math.sin(pdx * 0.14 + seedOff) * 5.5 + (vnoise(lx * 0.09, 5, 923 + seedOff) - 0.5) * 14 - edgeTaper;
          if (ly > jaggedBot) return 0;
          if (apdx > stepFlare - 1.6 || ly > jaggedBot - 1.5) return P.karst[7]!;
          if (dt >= 0.30 && dt < 0.36 && apdx > shaftHW + 14) return P.stone[1]!;
          if (ly > jaggedBot - 11 && vnoise(lx * 0.18, ly * 0.18, 927 + seedOff) > 0.46) {
            const mv = vnoise(lx * 0.28, ly * 0.28, 931 + seedOff);
            return mv > 0.68 ? P.pine[2]! : mv > 0.42 ? P.pine[3]! : P.pine[4]!;
          }
          const hRowH = dt < 0.34 ? 14 : 18;
          const hRelY = ly - (BOT_MOLD + 4);
          const hRi = Math.floor(hRelY / hRowH);
          const inHY = hRelY % hRowH;
          const hBW = dt < 0.34 ? 26 : 34;
          const hOx = (hRi % 2) * (hBW * 0.5);
          const hBi = Math.floor((pdx + hOx + 200) / hBW);
          const inHX = (((pdx + hOx + 200) % hBW) + hBW) % hBW;
          if (inHY < 1.5 || inHX < 1.5) return hash(hBi, hRi, 933 + seedOff) > 0.64 ? P.pine[4]! : P.karst[7]!;
          const sideLit = pdx < -stepFlare * 0.55 ? -0.10 : pdx > stepFlare * 0.55 ? 0.15 : 0;
          const bVar = (hash(hBi, hRi, 937 + seedOff) - 0.5) * 0.22;
          const bev = inHY < 2.8 ? -0.08 : 0;
          const warmH = (hBi + hRi) % 2 === 0;
          return tone(warmH ? WARM_STONE : COOL_STONE, clamp(0.44 + dt * 0.16 + sideLit + bVar + bev, 0.14, 0.94), x, y, 0);
        };
        for (const px of piers) {
          const colH = renderPierHaunch(px, 42, 76, 62, Math.round(px) % 97);
          if (colH) return colH;
        }
        if (p.cantileverWest && lx >= 140 && lx <= 262) {
          const colW = renderPierHaunch(200, 34, 54, 54, 41);
          if (colW) return colW;
        }
        // Round 17->18 P1/P2: Kumoji eastern spandrel piers (`spIdx = 3, 4, 5` -> `lx = 672, 896, 1120` = `268.90, 271.23, 273.57 H`)
        // grounded with stepped abacus caps (`capHW = 40 + 10 = 50` flush with the ±50px pier shaft!) and flared battered
        // stone footings locking 0px flush onto @water's Zhangjiajie karst spurs!
        if (p.cantileverWest && lx >= 602 && lx <= 1190) {
          for (const [si, spx] of ([672, 896, 1120] as const).entries()) {
            if (Math.abs(lx - spx) <= 70) {
              const colE = renderPierHaunch(spx, 40, 62, 48, 61 + si * 19);
              if (colE) return colE;
            }
          }
        }
        // Round 18 P1: Recessed 3D barrel-vault inner pier-wall footings descending cleanly below BOT_MOLD into the
        // supporting karst rock crowns (`ly = BOT_MOLD..D+14`) on every grounded open-arch pier, PLUS a mossy masonry
        // abutment skirt welding the 266 H east shoulder (`lx = 446..504`) 0px airtight into the cliff!
        if (p.cantileverWest && ly >= BOT_MOLD && ly <= D + 14) {
          // 266 H east abutment skirt directly beneath BOT_MOLD molding (seals 2px corner gap at x=64..66%!)
          if (lx >= 446 && lx <= 504 && ly >= D - 1) {
            const skBot = D + 9 + (vnoise(lx * 0.14, 7, 941) - 0.5) * 6;
            if (ly <= skBot) {
              if (ly > skBot - 1.4) return P.karst[7]!;
              if (ly > skBot - 5 && vnoise(lx * 0.24, ly * 0.24, 943) > 0.44) return P.pine[3]!;
              const sBi = Math.floor((lx + 100) / 22);
              const sJx = (((lx + 100) % 22) + 22) % 22 < 1.3;
              return sJx ? P.karst[7]! : tone(sBi % 2 === 0 ? WARM_STONE : COOL_STONE, 0.54, x, y, 0.14);
            }
          }
          // Recessed shadowed 3D inner-vault back-pier footing for Kumoji's 3 open vaulted bays (archIdx = 2, 3, 4)
          for (const aIdx of [2, 3, 4] as const) {
            const leftEdge = (aIdx + 0.5) * archPer - archR; // 498, 722, 946
            const rel = lx - leftEdge;
            const revW = ly < D + 2 ? 14.5 : 13.0;
            if (rel >= 0 && rel <= revW) {
              const fBot = D + 17 + (vnoise(lx * 0.18, aIdx * 5, 947) - 0.5) * 6 - (rel > 9 ? (rel - 9) * 1.4 : 0);
              if (ly <= fBot) {
                if (rel > revW - 1.4 || ly > fBot - 1.4) return P.karst[8]!;
                if (ly < BOT_MOLD + 3) return P.karst[7]!; // recessed abacus shadow band
                if (ly > fBot - 6.5 && vnoise(lx * 0.26, ly * 0.26, 949) > 0.44) return P.pine[4]!;
                const jY = ((ly % 12) + 12) % 12 < 1.3;
                const dSeam = Math.abs(rel - 7.5) < 1.0;
                if (jY || dSeam) return P.ink[1]!;
                return tone(COOL_STONE, clamp(0.74 + (rel / revW) * 0.16, 0.66, 0.96), x, y, 0.16);
              }
            }
          }
        }
      }
      // 2b4. Under-deck symmetric carved stone spandrel corbel brackets & hanging alpine moss below D (D..D+26)
      if (ly >= D) {
        if (p.cantileverWest && lx < 166) return 0;
        if (spanAt(lx)) return 0; // wide chasm spans curve smoothly up via sweeping Zhaozhou main arch (zero dangling stubs!)
        const isArchOpen = (aIdx: number): boolean => {
          const ac = (aIdx + 0.5) * archPer;
          return ac >= westKeep && ac <= W - 110 && !piers.some((px) => Math.abs(ac - px) < 112);
        };
        // Find nearest spandrel centerline between arch k and arch k+1; ONLY draw a symmetric corbel
        // when BOTH flanking arches are open AND no rock-seated spandrel footing already occupies it!
        const spIdx = Math.round(lx / archPer);
        const spX = spIdx * archPer;
        const spHalf = archPer * 0.5 - (archR - 4);
        const spDx = Math.abs(lx - spX);
        const isGroundedSpandrel = p.cantileverWest && (spIdx === 3 || spIdx === 4 || spIdx === 5);
        if (!isGroundedSpandrel && spDx < spHalf && isArchOpen(spIdx - 1) && isArchOpen(spIdx)) {
          const spanFrac = clamp(1 - spDx / spHalf, 0, 1);
          const corbelH = 18 * Math.pow(spanFrac, 0.72);
          if (ly <= D + corbelH) {
            if (ly > D + corbelH - 1.6) return P.karst[8]!;
            const cBi = Math.floor((lx + 100) / 28);
            const cJoint = (((lx + 100) % 28) + 28) % 28 < 1.3;
            if (cJoint) return P.karst[7]!;
            const sh = (ly - D) / Math.max(1, corbelH) * 0.24;
            return tone(cBi % 2 === 0 ? WARM_STONE : COOL_STONE, clamp(0.46 + sh + (hash(cBi, 9, 959) - 0.5) * 0.14, 0.20, 0.94), x, y, 0.14);
          }
        }
        // Organic tapered dark-pine moss wisps clinging STRICTLY under solid masonry piers/walls (NEVER floating under open arch sky voids or grounded spur footings!)
        const aIdxM = Math.floor(lx / archPer);
        const inAM = ((lx % archPer) + archPer) % archPer;
        const adxM = inAM - archPer * 0.5;
        const underOpenArch = isArchOpen(aIdxM) && Math.abs(adxM - 15) < archR - 1;
        if (!underOpenArch && !isGroundedSpandrel) {
          const uMoss = vnoise(lx * 0.15, 29, 963);
          const uLen = uMoss > 0.66 ? (uMoss - 0.66) * 24 : 0;
          if (uLen > 3 && ly < D + uLen) {
            const prog = (ly - D) / uLen;
            if (vnoise(lx * 0.24, ly * 0.24, 965) > 0.44 + prog * 0.40) return vnoise(lx * 0.28, ly * 0.28, 965) > 0.56 ? P.pine[2]! : P.pine[4]!;
          }
        }
        return 0;
      }
      // 2b5. GRAND ZHAOZHOU OPEN-SPANDREL SWEEPING SEGMENTAL STONE ARCHES across wide sky-chasm spans!
      //      Every wide span between rock-grounded monoliths sweeps smoothly across the clouds on radial
      //      carved sandstone voussoirs with graduated open spandrel relief arches resting cleanly above the
      //      main arch ring — ZERO floating chopped piers or dangling boat-keel blocks over open mist!
      const wsp = ly >= FRIEZE_END ? spanAt(lx) : null;
      if (wsp) {
        const [aL, aR] = wsp;
        const clearW = aR - aL;
        const u = (lx - aL) / clearW;
        const archY = mainArchY(u);
        if (ly > archY) {
          // Round 82 (W-HUNT-82-07): Compact organic moss clusters hugging arch soffit (kills rigid 1px barcode vines!)
          const vWave = vnoise(lx * 0.13, 31, 981);
          const vLen = vWave > 0.66 ? (vWave - 0.66) * 32 : 0;
          if (vLen > 4 && ly < archY + vLen) {
            const prog = (ly - archY) / vLen;
            if (vnoise(lx * 0.22, ly * 0.22, 983) > 0.42 + prog * 0.44) return vnoise(lx * 0.26, ly * 0.26, 983) > 0.58 ? P.pine[2]! : P.pine[4]!;
          }
          return 0;
        }
        const dydx = (mainArchY(Math.min(0.999, u + 0.004)) - mainArchY(Math.max(0.001, u - 0.004))) / (0.008 * clearW);
        const normalScale = Math.max(0.50, 1 / Math.hypot(1, dydx));
        const perpDist = (archY - ly) * normalScale;
        // Round 82 (W-HUNT-82-07): Flush weathered cool-slate keystone strictly inside arch intrados (ly <= archY - 1.5,
        // kills the stray bright-white triangular tooth hanging off the causeway arch underside at 405 H!)
        const midDx = Math.abs(lx - (aL + aR) * 0.5);
        if (midDx < 11 && ly >= archY - 19 && ly <= archY - 1.5) {
          const kt = clamp((ly - (archY - 19)) / 17.5, 0, 1);
          const kw = 10.5 - kt * 2.2;
          if (midDx < kw) {
            if (midDx > kw - 1.4 || ly < archY - 17.6 || ly > archY - 2.8) return P.karst[7]!;
            return tone(COOL_STONE, clamp(0.38 + ((lx - (aL + aR) * 0.5) / kw) * 0.14 + kt * 0.14, 0.22, 0.88), x, y, 0);
          }
        }
        // Continuous radial carved sandstone & limestone main arch voussoir ring (16px thick!)
        if (perpDist < 16.0) {
          if (perpDist < 1.9 || perpDist > 14.3) return P.karst[7]!;
          const vCount = Math.max(16, Math.round(clearW / 30));
          const vPos = u * vCount;
          const vIdx = Math.floor(vPos);
          const vFrac = vPos - vIdx;
          if (vFrac < 0.085) return P.karst[7]!;
          const vRamp = vIdx % 2 === 0 ? WARM_STONE : COOL_STONE;
          const intradosSh = perpDist < 5.0 ? 0.16 : perpDist > 11.5 ? -0.09 : 0;
          const sunShift = u < 0.5 ? -0.06 : 0.09;
          return tone(vRamp, clamp(0.44 + intradosSh + sunShift + (hash(vIdx, 7, 985) - 0.5) * 0.14, 0.14, 0.94), x, y, 0);
        }
        // Graduated open Zhaozhou spandrel relief archways resting cleanly ON TOP OF the main arch extrados!
        if (clearW >= 680) {
          const extradosY = archY - 16.0 / normalScale;
          const spArchSpecs: [number, number][] = clearW >= 1050
            ? [[0.095, 36], [0.215, 25], [0.785, 25], [0.905, 36]]
            : [[0.14, 30], [0.86, 30]];
          for (const [su, srMax] of spArchSpecs) {
            const scx = aL + clearW * su;
            const sdx = lx - scx;
            if (Math.abs(sdx) > srMax + 12) continue;
            const localExt = mainArchY(su) - 18.0;
            const availH = localExt - (FRIEZE_END + 14);
            if (availH < 24) continue;
            const sr = Math.min(srMax, availH * 0.56);
            const sTop = FRIEZE_END + 14;
            const sSpring = sTop + sr;
            if (ly < sTop - 10 || ly > extradosY + 1) continue;
            const sdA = ly < sSpring ? Math.hypot(sdx, ly - sSpring) : Math.abs(sdx);
            if (sdA < sr) {
              // 3D shadowed stone barrel-vault reveal inside the open spandrel relief archway
              const bDx = sdx - 10, bSpr = sSpring + 7, bR = sr - 1;
              const dBk = ly < bSpr ? Math.hypot(bDx, ly - bSpr) : Math.abs(bDx);
              if (dBk < bR) return 0;
              if (Math.abs(dBk - bR) < 1.3) return P.karst[8]!;
              return tone(COOL_STONE, clamp(0.64 + (sdx < 0 ? 0.14 : -0.06), 0.44, 0.94), x, y, 0.18);
            }
            if (sdA < sr + 8.5) {
              const angS = ly < sSpring ? Math.atan2(sdx, -(ly - sSpring)) : (sdx > 0 ? 1.6 : -1.6);
              const svIdx = ly < sSpring ? Math.floor(angS * 5.0) : Math.floor(ly / 12);
              const svj = ly < sSpring ? Math.abs(((angS * 5.0) % 1 + 1) % 1) < 0.095 : ((ly % 12) + 12) % 12 < 1.2;
              if (svj || sdA > sr + 7.2 || sdA < sr + 1.3) return P.karst[7]!;
              return tone(svIdx % 2 === 0 ? WARM_STONE : COOL_STONE, clamp(0.42 + (sdx < 0 ? -0.08 : 0.12), 0.14, 0.92), x, y, 0.16);
            }
          }
        }
        // Masonry above the sweeping arch ring falls straight through to section 2f coursed weathered stone (skipping 2c & 2d!)
      }
      // 2c. TRUE OPEN SEE-THROUGH VAULTED STONE ARCHWAYS (strictly between closely spaced grounded piers, e.g. Kumoji Station bays!)
      const archIdx = Math.floor(lx / archPer);
      const archCenter = (archIdx + 0.5) * archPer;
      const nearPier = !!wsp || archCenter < westKeep || archCenter > W - 110 || piers.some((px) => Math.abs(archCenter - px) < 112);
      const inA = ((lx % archPer) + archPer) % archPer;
      const adx = inA - archPer * 0.5;
      const archTop = FRIEZE_END + 18;
      const springY = archTop + archR;
      if (!nearPier && ly > archTop - 16 && ly < D && Math.abs(adx) < archR + 18) {
        const dA = ly < springY ? Math.hypot(adx, ly - springY) : Math.abs(adx);
        // Round 82 (W-HUNT-82-07): Flush cool-slate keystone strictly above archTop - 1 (kills bright white arch tooth!)
        if (ly >= archTop - 14 && ly <= archTop - 1) {
          const kt = clamp((ly - (archTop - 14)) / 13, 0, 1);
          const kw = 10.0 - kt * 2.0;
          if (Math.abs(adx) < kw) {
            if (Math.abs(adx) > kw - 1.3 || ly < archTop - 12.6 || ly > archTop - 2.2) return P.karst[7]!;
            return tone(COOL_STONE, clamp(0.38 + (adx / kw) * 0.14 + kt * 0.12, 0.22, 0.88), x, y, 0);
          }
        }
        // Carved projecting stone impost capitals on both piers at the arch springing line
        if (ly >= springY - 2 && ly <= springY + 7 && Math.abs(adx) >= archR - 1 && Math.abs(adx) <= archR + 15) {
          if (ly < springY - 0.6) return P.stone[1]!;
          if (ly > springY + 5.6 || Math.abs(adx) > archR + 13.6 || Math.abs(adx) < archR + 0.4) return P.karst[7]!;
          return tone(COOL_STONE, ly < springY + 2.5 ? 0.30 : 0.62, x, y, 0.20);
        }
        // Inside the grand vaulted archway opening (dA < archR) — open straight down through ly = D into open sky!
        if (dA < archR) {
          const backDx = adx - 15, backSpringY = springY + 11, backR = archR - 1;
          const dBack = ly < backSpringY ? Math.hypot(backDx, ly - backSpringY) : Math.abs(backDx);
          // Round 82 (W-HUNT-82-07): Compact organic moss clusters hugging arch vault crown (kills 1px barcode vines!)
          const vWave = vnoise((lx + archIdx * 37) * 0.16, 13, 967);
          const archCeilingY = Math.abs(adx) < archR ? springY - Math.sqrt(Math.max(0, archR * archR - adx * adx)) : springY;
          const drapeLen = vWave > 0.65 ? (vWave - 0.65) * 28 : 0;
          if (drapeLen > 4 && ly > archCeilingY && ly < archCeilingY + drapeLen) {
            const prog = (ly - archCeilingY) / drapeLen;
            if (vnoise(lx * 0.24, ly * 0.24, 971) > 0.42 + prog * 0.44) {
              const leaf = vnoise(lx * 0.26, ly * 0.26, 971);
              return leaf > 0.68 ? P.pine[2]! : leaf > 0.42 ? P.pine[3]! : P.pine[5]!;
            }
          }
          // TRUE OPEN SEE-THROUGH VOID ALL THE WAY THROUGH D (and terminate 3D barrel-vault inner reveal flush at
          // BOT_MOLD + 2 so zero dark vertical wall strip dangles beside stepped stone pier abacus capitals!)
          if (dBack < backR || ly >= BOT_MOLD + 2) {
            return 0;
          }
          // Deep shadowed 3D stone barrel-vault soffit & inner pier reveal
          if (Math.abs(dBack - backR) < 1.5 || ly > BOT_MOLD + 0.5) return P.karst[8]!;
          const isEastLitReveal = adx > archR - 6;
          if (isEastLitReveal) {
            const jY = ((ly % 16) + 16) % 16 < 1.3;
            return jY ? P.karst[7]! : tone(COOL_STONE, 0.54, x, y, 0.20);
          }
          const vaultProgress = clamp((dBack - backR) / 17, 0, 1);
          const angV = ly < springY ? Math.atan2(adx, -(ly - springY)) : -1.55;
          const ribJoint = ly < springY ? Math.abs(((angV * 7) % 1 + 1) % 1) < 0.08 : ((ly % 18) + 18) % 18 < 1.3;
          const depthSeam = Math.abs(vaultProgress - 0.52) < 0.07;
          if (ribJoint || depthSeam) return P.ink[1]!;
          const soffitVal = clamp(0.68 + (1 - vaultProgress) * 0.24 + (ly < springY ? 0.06 : 0), 0.56, 0.98);
          return tone(COOL_STONE, soffitVal, x, y, 0);
        }
        // Carved radial sandstone & limestone arch voussoirs surrounding the open portal
        if (dA < archR + 11.5 && ly < BOT_MOLD) {
          const angA = ly < springY ? Math.atan2(adx, -(ly - springY)) : (adx > 0 ? 1.6 : -1.6);
          const vIdx = ly < springY ? Math.floor(angA * 6.5) : Math.floor(ly / 16);
          const vj = ly < springY ? Math.abs(((angA * 6.5) % 1 + 1) % 1) < 0.085 : ((ly % 16) + 16) % 16 < 1.3;
          if (vj || dA > archR + 10.1 || dA < archR + 1.4) return P.karst[7]!;
          const vWarm = (vIdx + archIdx) % 2 === 0;
          const bShift = (hash(vIdx, archIdx, 977) - 0.5) * 0.16;
          return tone(vWarm ? WARM_STONE : COOL_STONE, clamp(0.40 + (adx < 0 ? -0.09 : 0.13) + bShift, 0.12, 0.92), x, y, 0);
        }
      }
      // 2d. Bottom chamfered stone cornice molding strictly on SOLID spandrel piers & abutment walls (never across open sky or wide Zhaozhou spans!)
      if (!wsp && ly >= BOT_MOLD) {
        const bv = (ly - BOT_MOLD) / 14;
        if (bv < 0.12) return P.karst[1]!;
        if (bv < 0.22 || bv > 0.88) return P.karst[7]!;
        const bi = Math.floor(lx / 46);
        const inB = ((lx % 46) + 46) % 46;
        if (inB < 1.3) return P.karst[7]!;
        const dent = (((lx + 200) % 24) + 24) % 24;
        const dentSh = bv > 0.52 && dent < 10 ? (dent < 2 ? 0.14 : -0.10) : 0;
        const bShift = (hash(bi, 3, 917) - 0.5) * 0.14;
        return tone(COOL_STONE, clamp((bv < 0.48 ? 0.36 : 0.64) + dentSh + bShift, 0.14, 0.94), x, y, 0);
      }
      // 2e. Harmonized coursed weathered-stone pier buttresses lining up with support monoliths
      //     (staggered multi-block ashlar & edge quoins matching surrounding viaduct — ZERO zebra horizontal stripes!)
      for (const px of piers) {
        const pdx = lx - px;
        if (Math.abs(pdx) < 42) {
          if (Math.abs(pdx) > 40.5) return P.karst[7]!;
          const qH = 22;
          const qRow = Math.floor((ly - FRIEZE_END) / qH);
          const inQY = ((ly - FRIEZE_END) % qH);
          // staggered vertical joints: outer alternating header/stretcher quoins + central ashlar block
          const quoinW = qRow % 2 === 0 ? 22 : 14;
          const isLeftQuoin = pdx < -42 + quoinW;
          const isRightQuoin = pdx > 42 - quoinW;
          const onVJoint = Math.abs(pdx - (-42 + quoinW)) < 1.2 || Math.abs(pdx - (42 - quoinW)) < 1.2 || (qRow % 2 === 1 && Math.abs(pdx) < 1.2);
          if (inQY < 1.4 || onVJoint) {
            return hash(qRow, Math.floor(pdx / 16), 921) > 0.72 && ly > FRIEZE_END + 60 ? P.pine[4]! : P.karst[7]!;
          }
          const blockId = isLeftQuoin ? 0 : isRightQuoin ? 3 : pdx < 0 ? 1 : 2;
          const litP = pdx < -34 ? -0.10 : pdx > 34 ? 0.15 : 0;
          const bev = inQY < 2.8 ? -0.07 : inQY > qH - 2.6 ? 0.08 : 0;
          const bTone = (hash(qRow * 5 + blockId, Math.round(px), 919) - 0.5) * 0.22;
          const gr = (hash(Math.floor(lx / 3), Math.floor(ly / 3), 923) - 0.5) * 0.10;
          // natural weathered mix matching the surrounding viaduct wall (subtle warm blocks scattered per block, never full-width stripes!)
          const isWarm = hash(qRow * 7 + blockId, Math.round(px) + 3, 925) > 0.62;
          return tone(isWarm ? WARM_STONE : COOL_STONE, clamp(0.45 + litP + bev + bTone + gr, 0.14, 0.94), x, y, 0);
        }
        if (pdx >= 42 && pdx < 46) return P.karst[7]!;
      }
      // 2f. Round 78 (W-HUNT-78-06A): Weathered cool-slate imperial ashlar wall w/ stratified cleavage, chiseled pillow bevels & moss
      const vine = vnoise(lx * 0.018, 5, 929);
      if (vine > 0.64 && ly < FRIEZE_END + (vine - 0.64) * 320) {
        const strand = Math.sin(lx * 0.36 + Math.sin(ly * 0.08) * 1.5) > 0.34;
        const leaf = vnoise(lx * 0.24, ly * 0.24, 931);
        if (strand && leaf > 0.44) return leaf > 0.72 ? P.pine[2]! : leaf > 0.54 ? P.pine[3]! : P.pine[5]!;
      }
      const rowHs = [22, 30, 19, 34, 24, 28];
      const relY = ly - FRIEZE_END;
      const cyc = Math.floor(relY / 157);
      let inY = relY - cyc * 157, ri = 0, rowH = 24;
      for (let k = 0; k < rowHs.length; k++) {
        if (inY < rowHs[k]!) { ri = cyc * rowHs.length + k; rowH = rowHs[k]!; break; }
        inY -= rowHs[k]!;
      }
      const bw = (rowH > 28 ? 64 : 44) + Math.round(hash(ri, 3, 937) * 20);
      const ox = (ri % 2) * (bw * 0.5);
      const bi = Math.floor((lx + ox) / bw);
      const inX = (((lx + ox) % bw) + bw) % bw;
      // Weathered stone mortar joints w/ organic chip variation & corner moss tufts (breaks rigid ruler grid!)
      const chipJ = (vnoise(lx * 0.32, ly * 0.32, 939) - 0.5) * 0.65;
      if (inY < 1.35 + chipJ || inX < 1.35 + chipJ) {
        const nearCorner = inY < 5 && inX < 5;
        if ((nearCorner && hash(bi, ri, 941) > 0.56) || hash(bi, ri, 941) > 0.78) return P.pine[4]!;
        return hash(Math.floor(lx / 3), Math.floor(ly / 3), 942) > 0.52 ? P.karst[7]! : P.karst[6]!;
      }
      const warmBlock = vnoise(bi * 0.45, ri * 0.55, 947) > 0.54;
      const bTone = (hash(bi, ri, 953) - 0.5) * 0.28 + (hash(ri, 7, 955) - 0.5) * 0.12;
      // Chiseled 3D pillow bevel (sunlit top & west arris, shaded bottom & east undercut)
      const bev = inY < 3.0 ? -0.14 : inY > rowH - 2.6 ? 0.15 : inX < 2.8 ? -0.10 : inX > bw - 2.8 ? 0.14 : 0;
      // Stratified horizontal karst cleavage + fine chisel micro-grain + occasional weathered hairline crack
      const strata = (vnoise((lx + bi * 13) * 0.08, (ly + ri * 7) * 0.26, 959) - 0.5) * 0.16;
      const chisel = (hash(Math.floor(lx / 2), Math.floor(ly / 2), 961) - 0.5) * 0.11;
      const underFrieze = relY < 5.5 ? (5.5 - relY) * 0.04 : 0;
      const depthSh = clamp((ly - FRIEZE_END) / (D - FRIEZE_END) * 0.16, 0, 0.16);
      return tone(warmBlock ? WARM_STONE : COOL_STONE, clamp(0.46 + bTone + bev + strata + chisel + underFrieze + depthSh, 0.12, 0.96), x, y, 0);
    });

    // 3. Kumoji Station West Cantilevered Timber-and-Wrought-Iron Hoist & Bridge-Cradle Pulley Bracket!
    //    Trimmed compactly (`lx = -35..+4, ly = 4..68`, brass fairlead pulley dead-on `(-28, +18)`) so it
    //    exclusively anchors the Pillar Hop prayer-flag cable & cradles @water's coiled Kumo-bashi rope bridge
    //    (`(-16, 40)`), giving 84px clean air separation from the rising Silk Line cable!
    if (p.cantileverWest) {
      const y0 = topAt(0);
      // 3a. Diagonal forged-iron & cedar knee-brace running from under the hoist beam (-28, 16) back into the frieze (-8, 56)
      fill(c, -32, y0 + 13, -4, y0 + 62, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5) - y0;
        const ax = -28, ay = 16, bx = -8, by = 56;
        const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
        const t = clamp(((lx - ax) * dx + (ly - ay) * dy) / l2, 0, 1);
        const px = ax + dx * t, py = ay + dy * t;
        const dist = Math.hypot(lx - px, ly - py);
        if (dist > 3.5) return 0;
        if (dist > 2.3) return P.lacquer[4]!;
        if (t < 0.12 || t > 0.88) return P.bronze[2]!;
        return ly < py ? P.lacquer[1]! : P.lacquer[3]!;
      });
      // 3b. Curved lower wrought-iron & timber cradle arm supporting the bottom of the coiled rope bridge (-33..-6, y = 55..66)
      fill(c, -35, y0 + 53, -4, y0 + 67, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5) - y0;
        const cupY = 60.5 - Math.pow((lx + 17) / 19, 2) * 5.0;
        if (lx < -33 || lx > -6 || Math.abs(ly - cupY) > 3.1) return 0;
        if (Math.abs(ly - cupY) > 2.0 || lx < -31.8) return P.lacquer[4]!;
        if (Math.abs(lx + 17) < 2.2) return P.bronze[1]!;
        return ly < cupY ? P.lacquer[1]! : P.lacquer[3]!;
      });
      // 3c. Heavy riveted wrought-iron wall-mount backing plate bolted solidly into the west stone frieze (-10..+4, y = 5..64)
      fill(c, -10, y0 + 5, 4, y0 + 64, (x, y, u, vv) => {
        const ly = c.ly(y + 0.5) - y0;
        if (u < 0.12 || u > 0.88 || vv < 0.03 || vv > 0.97) return P.lacquer[4]!;
        for (const by of [12, 26, 44, 57] as const) {
          if (Math.hypot((u - 0.5) * 14, ly - by) < 2.1) return u < 0.5 ? P.bronze[1]! : P.bronze[3]!;
        }
        return tone(P.lacquer, clamp(0.36 + u * 0.34, 0.20, 0.88), x, y, 0.14);
      });
      // 3d. Cantilevered carved cedar-and-iron upper hoist arm (-34..-4, y = 6..16) with wrought-iron straps & hanging clevis
      fill(c, -35, y0 + 5, -4, y0 + 23, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5) - y0;
        if (ly >= 15 && ly <= 22 && Math.abs(lx + 16) < 4.5) {
          const d = Math.hypot((lx + 16) / 3.6, (ly - 18.5) / 3.2);
          if (d <= 1 && d >= 0.42) return lx < -16 ? P.bronze[2]! : P.lacquer[4]!;
          return 0;
        }
        if (ly < 6 || ly > 16 || lx < -34 || lx > -4) return 0;
        if (lx < -32.2 && ly > 12) return 0;
        if (ly < 7.3 || ly > 14.7 || lx < -32.8) return P.umber[5]!;
        if ((lx > -30.5 && lx < -25.5) || (lx > -18.5 && lx < -13.5)) {
          if (Math.abs(ly - 11) < 1.5 && (Math.abs(lx + 28) < 1.3 || Math.abs(lx + 16) < 1.3)) return P.bronze[1]!;
          return ly < 11 ? P.lacquer[1]! : P.lacquer[3]!;
        }
        return tone(P.timber, clamp((ly < 9.5 ? 0.24 : ly < 12.5 ? 0.42 : 0.64), 0.16, 0.88), x, y, 0.14);
      });
      // 3e. Spoked antique-bronze & iron fairlead pulley wheel sheave at EXACT (-28, +18) anchoring Pillar Hop cable!
      if (!p.noWheel) {
        fill(c, -35, y0 + 11, -21, y0 + 25, (x, y) => {
          const lx = c.lx(x + 0.5) + 28, ly = c.ly(y + 0.5) - (y0 + 18);
          const r = Math.hypot(lx, ly);
          if (r > 6.2) return 0;
          if (r > 5.0) return P.lacquer[4]!;
          if (r > 3.6) return lx + ly < 0 ? P.bronze[1]! : P.bronze[3]!;
          if (r < 1.8) return P.gold[1]!;
          if (Math.abs(lx) < 1.0 || Math.abs(ly) < 1.0) return P.lacquer[2]!;
          return 0;
        });
      }

      // 4. Silk Line Upper Terminal Gantry & Overhead Bullwheel House (Round 9 P1a)!
      //    Grounded squarely onto Kumoji's west stone deck (`lx = +10..+168, ly = -256..0`), centered
      //    directly on `SILK_TOP_X - h(261.9) = +67.2 px` and `y = -SILK_HANG = -190 px` so the incoming
      //    65-degree Silk Line cable wraps cleanly onto a heavy forged-iron overhead bullwheel beneath a
      //    sweeping glazed-jade gable canopy instead of shooting into empty sky!
      const gx = 67.2; // exact local x of SILK_TOP_X (h(262.6) - h(261.9))
      const gy = y0 - 190; // exact local y of KUMOJI_Y - SILK_HANG (CAR.hanger + CAR.h = 190)
      const postL = gx - 46, postR = gx + 46; // wide portal framing docked cabin (w=104) cleanly in background
      const beamY0 = gy - 26, beamY1 = gy - 12;

      // 4a. Heavy angled cedar & wrought-iron tension backstay strut + taut return anchor cable resisting
      //     the steep west cable pull down to a carved granite anchor bollard on Kumoji's deck (x = +158)
      fill(c, postR + 2, beamY0 + 6, postR + 54, y0 + 2, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const ax = postR + 5, ay = beamY1 + 2, bx = postR + 46, by = y0 - 12;
        const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
        const t = clamp(((lx - ax) * dx + (ly - ay) * dy) / l2, 0, 1);
        const px = ax + dx * t, py = ay + dy * t;
        const dStrut = Math.hypot(lx - px, ly - py);
        if (dStrut <= 4.4) {
          if (dStrut > 3.2) return P.umber[5]!;
          if (Math.abs(t - 0.14) < 0.04 || Math.abs(t - 0.50) < 0.035 || Math.abs(t - 0.86) < 0.04) {
            return lx < px ? P.lacquer[1]! : P.lacquer[3]!;
          }
          return lx < px ? P.timber[2]! : P.timber[4]!;
        }
        return 0;
      });
      // Taut return anchor cable descending from the bullwheel east rim (gx+14, gy-2) down to the granite anchor block
      fill(c, gx + 12, gy - 6, postR + 46, y0 - 8, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const ax = gx + 14, ay = gy - 2, bx = postR + 41, by = y0 - 14;
        const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
        const t = clamp(((lx - ax) * dx + (ly - ay) * dy) / l2, 0, 1);
        const px = ax + dx * t, py = ay + dy * t;
        const dist = Math.hypot(lx - px, ly - py);
        if (dist > 1.55) return 0;
        return lx < px ? P.lacquer[1]! : P.lacquer[4]!;
      });
      // Carved granite tension-anchor block & iron tie-shackle on Kumoji's west deck (x = +148..+166)
      fill(c, postR + 34, y0 - 20, postR + 54, y0 + 2, (x, y, u, vv) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5) - y0;
        if (ly < -15 && (u < 0.16 || u > 0.84)) return 0;
        if (u < 0.08 || u > 0.92 || ly < -18.5 || ly > 0.5) return P.karst[7]!;
        if (ly >= -19 && ly <= -13 && Math.abs(lx - (postR + 43)) < 3.5) {
          return Math.abs(lx - (postR + 43)) < 1.5 ? P.bronze[1]! : P.lacquer[3]!;
        }
        if (ly > -6 && vnoise(lx / 4, ly / 4, 811) > 0.65) return P.pine[3]!;
        return tone(COOL_STONE, clamp(0.32 + u * 0.34 + vv * 0.18, 0.18, 0.86), x, y, 0.16);
      });

      // 4b. Twin heavy imperial crimson-lacquered & dark-cedar gantry uprights on stepped granite plinths
      for (const px of [postL, postR]) {
        fill(c, px - 10, y0 - 20, px + 10, y0 + 2, (x, y, u, vv) => {
          const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5) - y0;
          if (ly < -13 && (u < 0.14 || u > 0.86)) return 0;
          if (u < 0.08 || u > 0.92 || ly < -18.8 || ly > 0.5) return P.karst[7]!;
          if (Math.abs(ly + 13) < 1.0) return P.karst[6]!;
          if (ly > -6 && vnoise(lx / 4, ly / 4, 823) > 0.66) return P.pine[3]!;
          return tone(COOL_STONE, clamp(0.30 + u * 0.32 + vv * 0.16, 0.18, 0.88), x, y, 0.16);
        });
        fill(c, px - 5.5, beamY1 - 2, px + 5.5, y0 - 18, (x, y, u) => {
          const ly = c.ly(y + 0.5);
          if (u < 0.11 || u > 0.89) return P.umber[5]!;
          const band = Math.abs(ly - (y0 - 26)) < 3.2 || Math.abs(ly - (y0 - 110)) < 3.2 || Math.abs(ly - (beamY1 + 8)) < 3.5;
          if (band) {
            if (Math.abs(u - 0.35) < 0.12 || Math.abs(u - 0.65) < 0.12) return P.bronze[1]!;
            return u < 0.45 ? P.lacquer[1]! : P.lacquer[3]!;
          }
          const lit = clamp(0.24 + u * 0.54 + (vnoise(u * 8, ly * 0.05, 831) - 0.5) * 0.10, 0.14, 0.92);
          return tone([P.red[3]!, P.red[3]!, P.red[4]!, P.red[4]!, P.red[5]!, P.umber[4]!], lit, x, y, 0.12);
        });
        for (const sgn of [-1, 1]) {
          const bw = sgn * (px === postL ? 1 : -1) > 0 ? 18 : 12;
          const bh = 22;
          const bx0 = px + sgn * 5.2, bx1 = bx0 + sgn * bw;
          fill(c, Math.min(bx0, bx1), beamY1, Math.max(bx0, bx1), beamY1 + bh, (x, y) => {
            const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
            const bu = Math.abs(lx - bx0) / bw, bv = (ly - beamY1) / bh;
            const curve = 1 - Math.sqrt(Math.max(0, 1 - (1 - bu) * (1 - bu))) * 0.85;
            if (bv > curve) return 0;
            if (bv > curve - 0.16) return P.umber[5]!;
            return bu < 0.35 ? P.timber[3]! : P.timber[5]!;
          });
        }
      }

      // 4c. Heavy dark-cedar overhead gantry tie-beam with forged-iron end straps & antique-gold bead
      fill(c, postL - 18, beamY0, postR + 18, beamY1, (x, y, u, vv) => {
        const lx = c.lx(x + 0.5);
        if (u < 0.015 || u > 0.985 || vv < 0.08 || vv > 0.92) return P.umber[5]!;
        if (vv < 0.22) return u < 0.55 ? P.timber[1]! : P.timber[2]!;
        if (Math.abs(vv - 0.52) < 0.08 && Math.abs(lx - gx) < 42) return P.bronze[2]!;
        if (Math.abs(lx - postL) < 7 || Math.abs(lx - postR) < 7) {
          return Math.abs(vv - 0.5) < 0.14 ? P.bronze[1]! : vv < 0.5 ? P.lacquer[1]! : P.lacquer[3]!;
        }
        return tone(P.timber, clamp(0.32 + vv * 0.44 + (vnoise(lx / 14, vv * 3, 841) - 0.5) * 0.12, 0.16, 0.92), x, y, 0.14);
      });

      // 4d. Heavy forged-iron overhead bullwheel bracket & grooved spoked terminal cable sheave at EXACT (gx, gy)!
      const R = 16;
      fill(c, gx - 8, beamY0 - 2, gx + 8, gy + 5, (x, y) => {
        const lx = c.lx(x + 0.5) - gx, ly = c.ly(y + 0.5);
        if (ly < beamY1 + 2 && Math.abs(lx) < 7.5) {
          if (Math.abs(lx) > 6.2 || ly < beamY0) return P.lacquer[4]!;
          if (Math.abs(Math.abs(lx) - 4.2) < 1.3 && Math.abs(ly - (beamY0 + 7)) < 1.3) return P.bronze[1]!;
          return lx < 0 ? P.lacquer[1]! : P.lacquer[3]!;
        }
        if (Math.abs(Math.abs(lx) - 4.2) < 2.1 && ly <= gy + 4) {
          return Math.abs(lx) < 3.4 ? P.lacquer[1]! : P.lacquer[4]!;
        }
        return 0;
      });
      if (!p.noWheel) {
        fill(c, gx - R - 2, gy - R - 2, gx + R + 2, gy + R + 2, (x, y) => {
          const dx = c.lx(x + 0.5) - gx, dy = c.ly(y + 0.5) - gy;
          const r = Math.hypot(dx, dy);
          if (r > R) return 0;
          const lit = (-0.65 * dx - 0.76 * dy) / Math.max(1, r);
          if (r > R - 3.0) {
            if (r > R - 1.0) return P.lacquer[4]!;
            if (r > R - 2.0) return lit > 0.15 ? P.lacquer[0]! : P.lacquer[3]!;
            return P.umber[5]!;
          }
          if (r > R - 5.2) return lit > 0.1 ? P.bronze[1]! : P.bronze[3]!;
          if (r < 4.2) {
            if (r < 1.8) return P.gold[1]!;
            return r > 3.2 ? P.lacquer[4]! : lit > 0 ? P.bronze[1]! : P.bronze[3]!;
          }
          const ang = Math.atan2(dy, dx);
          const sp = Math.abs((((ang / (Math.PI / 4)) % 1) + 1) % 1 - 0.5);
          if (sp > 0.5 - 1.55 / Math.max(3, r)) {
            return lit > 0.05 ? P.timber[2]! : P.timber[5]!;
          }
          return 0;
        });
      }

      // 4e. Round 77 (W-HUNT-77-03): Fine-1:1 sculpted concave glazed emerald-jade barrel-tile roof crowning Kumoji's
      //     terminal wheelhouse (matching NB3 `tsuji-station-pavilion` & R76 `canopy` `wadang` drip-tile craft!)
      const rfX0 = postL - 26, rfX1 = postR + 26, rfBot = beamY0 + 1, rfTop = beamY0 - 28;
      const gColSpan = 6.2, gCourseH = 7.4;
      fill(c, rfX0 - 5, rfTop - 11, rfX1 + 5, rfBot + 6, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const u = (lx - rfX0) / (rfX1 - rfX0);
        if (u < -0.03 || u > 1.03) return 0;
        const e = Math.abs(u - 0.5) * 2; // 0 center .. 1 eaves tips
        const eaveFlip = Math.pow(Math.max(0, e - 0.60) / 0.40, 2.1) * 11.5;
        const botY = rfBot - eaveFlip;
        // True imperial hipped-gable silhouette: horizontal ridge across inner 60%, graceful concave hip slope on outer 40%
        const slopeTop = e <= 0.60
          ? rfTop
          : rfTop + Math.pow((e - 0.60) / 0.40, 1.32) * (botY - rfTop - 2);
        // Sculpted antique-gold lotus finial centered on the roof ridge (with crisp dark contour)
        if (Math.abs(lx - gx) < 4.5 && ly >= rfTop - 11 && ly < rfTop - 3.5) {
          const d = Math.hypot((lx - gx) / 3.0, (ly - (rfTop - 7.2)) / 3.4);
          if (d <= 1) return d > 0.72 ? P.umber[5]! : (lx < gx ? P.gold[0]! : P.gold[2]!);
        }
        // Ornate carved bronze-and-jade ridge beam & curled chiwen corner finials across the 60% horizontal ridge
        if (e <= 0.65) {
          const curl = e > 0.50 ? Math.pow((e - 0.50) / 0.15, 2.0) * 6.5 : 0;
          const ridgeTop = rfTop - 4.8 - curl;
          if (ly >= ridgeTop - 0.8 && ly < rfTop + 1.2) {
            if (ly < ridgeTop + 0.6 || e > 0.63) return P.umber[5]!;
            if (ly < ridgeTop + 2.0) return e > 0.54 ? P.gold[0]! : (u < 0.5 ? P.gold[1]! : P.bronze[1]!);
            if (ly < ridgeTop + 3.6) {
              const stud = (((lx + 200) % 14) + 14) % 14;
              if (stud > 5 && stud < 9 && e < 0.50) return P.gold[0]!;
              return P.jade[3]!;
            }
            return P.pine[5]!;
          }
        }
        if (ly < slopeTop || ly > botY + 2.2) return 0;
        // Sweeping upturned hip-ridge coping along outer hips with antique-bronze upturned horn tips
        if (e > 0.60 && ly < slopeTop + 3.2) {
          if (ly < slopeTop + 1.1 || e > 0.99) return P.pine[5]!;
          if (e > 0.86) return ly < slopeTop + 2.1 ? P.gold[1]! : P.bronze[2]!;
          return tone(P.jade, u < 0.5 ? 0.24 : 0.48, x, y, 0.14);
        }
        if (e > 0.985) return ly <= botY ? P.pine[5]! : 0;
        // Scalloped circular glazed-jade wadang drip-tile end caps along the curved lower eave
        const colCoord = (lx - gx) + Math.max(0, (ly - slopeTop) / Math.max(1, botY - slopeTop)) * 5.0 * (u - 0.5);
        const colI = Math.floor((colCoord + 600) / gColSpan);
        const colPos = ((((colCoord + 600) % gColSpan) + gColSpan) % gColSpan) / gColSpan;
        if (botY - ly < 4.8) {
          const f = colPos - 0.5;
          const rimDrop = 1.5 * Math.sqrt(Math.max(0, 1 - 4 * f * f));
          const capY = botY + rimDrop - ly;
          if (capY < 0) return 0;
          if (capY < 1.15 || Math.abs(f) > 0.42) return P.pine[5]!;
          const capLit = clamp(0.26 + (f + 0.5) * 0.46 + (u - 0.5) * 0.18, 0.14, 0.92);
          return tone(P.jade, capLit, x, y, 0.14);
        }
        if (ly > botY) return 0;
        // 3D cylindrical glazed emerald-jade barrel tiles with deep pine troughs, course overlap & organic tile variation
        const vDepth = clamp((ly - rfTop) / Math.max(1, rfBot - rfTop), 0, 1);
        const courseI = Math.floor((ly - rfTop) / gCourseH);
        const cf = (((ly - rfTop) % gCourseH) + gCourseH) % gCourseH;
        if (colPos < 0.13 || colPos > 0.85) return P.pine[5]!;
        if (cf < 1.25) return colPos < 0.46 ? P.jade[7]! : P.pine[5]!;
        const rib = colPos < 0.34 ? -0.24 : colPos < 0.58 ? -0.04 : 0.22;
        const lipCatch = cf > gCourseH - 1.25 ? -0.08 : 0;
        const tileVar = (hash(colI, courseI, 853) - 0.5) * 0.18;
        const concave = Math.exp(-Math.pow((vDepth - 0.62) / 0.34, 2)) * -0.14;
        const underRidge = vDepth < 0.24 ? (0.24 - vDepth) * 0.85 : 0;
        const sun = (u - 0.5) * 0.24;
        const shade = clamp(0.50 + rib + lipCatch + tileVar + concave + underRidge + sun + (1 - vDepth) * 0.06, 0.14, 0.96);
        if (shade > 0.80) return tone(P.pine, clamp(0.40 + (shade - 0.80) * 2.6, 0.24, 0.96), x, y, 0.16);
        return tone(P.jade, shade, x, y, 0.16);
      });

      // 4f. Warm glowing terminal signal lantern hanging cleanly from the east gantry eave (x = postR + 13)
      if (!p.noWheel) {
        const lxL = postR + 13, lyL0 = beamY1 + 2, lyL1 = beamY1 + 19;
        fill(c, lxL - 5, beamY1 - 1, lxL + 5, lyL1 + 6, (x, y) => {
          const lx = c.lx(x + 0.5) - lxL, ly = c.ly(y + 0.5);
          if (ly < lyL0) return Math.abs(lx) < 0.8 ? P.umber[5]! : 0;
          if (ly > lyL1) return Math.abs(lx) < 0.9 && ly < lyL1 + 5 ? P.red[3]! : 0;
          const v = (ly - lyL0) / (lyL1 - lyL0);
          const hw = 4.2 * Math.sin(clamp(v, 0.08, 0.92) * Math.PI) + 0.8;
          if (Math.abs(lx) > hw) return 0;
          if (v < 0.14 || v > 0.86) return P.lacquer[3]!;
          if (Math.abs(lx) > hw - 0.9) return P.red[4]!;
          const d = Math.hypot(lx / hw, (v - 0.5) * 1.4);
          return d < 0.48 ? P.ember[0]! : d < 0.76 ? P.ember[1]! : P.red[2]!;
        });
      }
    }
  },
});

export interface TsujiHouseP {
  /** Building width & total height above the walk line, px; anchor at bottom center. */
  w: number;
  h: number;
  /**
   * 0: Tea & Noodle Post, 1: Grand Crossroads Inn, 2: Lantern & Scroll Shop, 3: Sky Well Lift Headhouse,
   * 4: Kumoji Sky-Cableway Station Pavilion (double-eave glazed-jade pagoda roof + veranda + dougong),
   * 5: Shiraito Water-Mill Mountain Cottage (sweeping jade eaves, cantilevered cedar porch & stone piers),
   * 6: Shiraito Old Mountain Inn (sweeping moss-slate eaves, dark cedar porch bench & lattice shutters).
   */
  variant?: number;
  /** Skip static eave lanterns so live swaying lantern sprites replace them cleanly with zero ghost doubles (Round 25 W4). */
  noLanterns?: boolean;
  /** Skip static split doorway noren curtain so live billowing `tsuji.shojiglow` replaces it with zero doubles (Round 36 P16). */
  noNoren?: boolean;
}

/**
 * Rich 1:1 native pixel-art imperial timber-and-stone mountain pavilions & cottages
 * (Tsuji crossroads shops, Kumoji Sky-Cableway Station, and Shiraito Village sanctuary cottages).
 */
export const tsujiHouse = definePainter<TsujiHouseP>("tsuji.house", {
  bounds(p) {
    const extraTop = p.variant === 4 ? 54 : 28;
    return [-p.w / 2 - 42, -p.h - extraTop, p.w / 2 + 42, 6];
  },
  paint(c, p) {
    const v = p.variant ?? 0;
    const hw = p.w / 2;
    const seed = c.seed + v * 43;

    // --- Variant 4: Ornate Kumoji Sky-Cableway Station Pavilion (double-tier glazed-jade pagoda!) ---
    if (v === 4) {
      const stepH = 16;
      const mainRoofH = Math.round(p.h * 0.27);
      const bodyH = p.h - mainRoofH - stepH;
      const eaveY = -stepH - bodyH;
      // 1. Stepped carved weathered-stone station platform & center entrance steps (-stepH..2)
      fill(c, -hw - 12, -stepH, hw + 12, 2, (x, y, u, vv) => {
        const lx = c.lx(x + 0.5);
        if (vv < 0.16 && (u < 0.02 || u > 0.98)) return 0;
        if (u < 0.015 || u > 0.985 || vv < 0.10 || vv > 0.92) return P.karst[7]!;
        // recessed center stone steps leading up onto the boarding veranda
        if (Math.abs(lx) < 28 && vv > 0.24) {
          const stp = Math.floor((vv - 0.24) / 0.25);
          if (((vv - 0.24) % 0.25) < 0.06) return P.stone[0]!;
          return tone(P.stone, clamp(0.32 + stp * 0.14, 0.18, 0.88), x, y, 0.20);
        }
        if (vv < 0.26) return P.stone[1]!;
        const joint = (((lx + 140) % 38) + 38) % 38 < 1.3;
        if (joint) return P.karst[7]!;
        if (vv > 0.72 && hash(Math.floor(lx / 2), Math.floor(y / 2), seed + 5) > 0.64) return P.pine[4]!;
        const bTone = (hash(Math.floor((lx + 140) / 38), 2, seed + 7) - 0.5) * 0.18;
        return tone(P.stone, clamp(0.38 + u * 0.22 + bTone, 0.16, 0.92), x, y, 0.20);
      });
      // 2. Pavilion timber body: recessed coffered walnut wainscot, fine glowing shoji lattice windows,
      //    central arched dispatch doorway with crimson-gold noren, and 4 sculpted oxblood columns!
      const cols = [-hw + 6, -hw * 0.34, hw * 0.34, hw - 6];
      fill(c, -hw + 2, eaveY + 12, hw - 2, -stepH, (x, y, u, vv) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        // deep shadowed veranda lintel frieze
        if (vv < 0.12) {
          if (vv > 0.10) return P.umber[5]!;
          if (vv > 0.06 && vv < 0.095) return P.bronze[2]!;
          return tone(P.lacquer, vv < 0.04 ? 0.42 : 0.68, x, y, 0.20);
        }
        // central cableway dispatch archway with split oxblood-and-gold station noren curtain
        // (generous ~155px portal height so Zhusha ~90px enters comfortably below the lintel!)
        if (Math.abs(lx) < hw * 0.28 && vv > 0.14) {
          const du = (lx + hw * 0.28) / (hw * 0.56);
          if (du < 0.05 || du > 0.95 || vv < 0.16) return P.umber[5]!;
          if (!p.noNoren && vv < 0.44) {
            const slit = Math.abs(du - 0.5) < 0.035 && vv > 0.21;
            if (!slit) {
              if (vv > 0.40) return P.gold[2]!;
              const crest = Math.hypot((du - 0.5) * hw * 0.56, (vv - 0.30) * bodyH);
              if (Math.abs(crest - 7.5) < 1.4 && Math.abs(du - 0.5) > 0.04) return P.gold[1]!;
              return tone(P.red, clamp(0.46 + du * 0.24 + (vv < 0.20 ? 0.18 : 0), 0.28, 0.92), x, y, 0.20);
            }
          }
          // warm radial lantern-lit interior reception counter behind the noren (clean timber rail, zero linear cone!)
          if (vv > 0.72) {
            if (vv < 0.755) return P.timber[1]!;
            if (vv < 0.78) return P.umber[5]!;
            const slat = (((lx + 80) % 10) + 10) % 10 < 1.2;
            return slat ? P.umber[4]! : tone(P.timber, clamp(0.44 + Math.abs(du - 0.5) * 0.28, 0.28, 0.84), x, y, 0.10);
          }
          const rGlow = Math.hypot((du - 0.5) * 1.45, (vv - 0.52) * 2.1);
          return tone(P.ember, clamp(0.18 + rGlow * 0.52, 0.12, 0.84), x, y, 0.10);
        }
        // flanking fine-lattice shoji observation windows (delicate 8x8 cedar grid, ZERO boxy panes!)
        if (Math.abs(lx) > hw * 0.40 && Math.abs(lx) < hw - 13 && vv > 0.18 && vv < 0.60) {
          const we = Math.min(vv - 0.18, 0.60 - vv);
          if (we < 0.028) return P.umber[5]!;
          const gx = (((lx + 300) % 9) + 9) % 9;
          const gy = (((ly - eaveY) % 8.5) + 8.5) % 8.5;
          if (gx < 1.5 || gy < 1.5) return P.umber[5]!;
          // ornate diamond transom fretwork along top strip of window
          if (vv < 0.29 && Math.abs(((lx % 12) + 12) % 12 - 6) + Math.abs((vv - 0.235) * bodyH) < 3.6) return P.timber[4]!;
          const glow = clamp(0.14 + Math.hypot((Math.abs(lx) - hw * 0.68) / (hw * 0.34), (vv - 0.46) * 2.2) * 0.54, 0.08, 0.88);
          return tone(P.ember, glow, x, y, 0.22);
        }
        // carved waist timber sill rail (0.60..0.67)
        if (vv >= 0.60 && vv < 0.67) {
          if (vv < 0.615 || vv > 0.655) return P.umber[5]!;
          return tone(P.timber, vv < 0.635 ? 0.24 : 0.58, x, y, 0.20);
        }
        // lower dark coffered walnut balustrade & wainscot panels (0.67..1.0)
        const px = (((lx + 240) % 22) + 22) % 22;
        if (px < 1.6 || vv > 0.96) return P.umber[5]!;
        const inset = px > 4 && px < 18 && vv > 0.73 && vv < 0.91;
        const stud = Math.abs(px - 11) < 1.4 && Math.abs(vv - 0.82) < 0.03;
        if (stud) return P.bronze[2]!;
        return tone(P.lacquer, clamp((inset ? 0.56 : 0.42) + u * 0.16, 0.24, 0.94), x, y, 0.20);
      });
      // 2b. Four sculpted oxblood columns on carved stone drum plinths + painted teal-bronze dougong brackets!
      for (const cx of cols) {
        fill(c, cx - 7, -stepH - 8, cx + 7, -stepH + 1, (x, y, u, vv) => (u < 0.10 || u > 0.90 || vv < 0.14 ? P.karst[7]! : tone(P.stone, 0.32 + u * 0.34, x, y, 0.20)));
        fill(c, cx - 5, eaveY + 14, cx + 5, -stepH - 7, (x, y, u, vv) => {
          if (u < 0.12 || u > 0.88) return P.umber[5]!;
          if (vv < 0.08 || vv > 0.90) return tone(P.bronze, u < 0.45 ? 0.24 : 0.62, x, y, 0.20);
          return tone(P.red, clamp((u < 0.38 ? 0.46 : u < 0.72 ? 0.68 : 0.86) + (vv < 0.18 ? 0.16 : 0), 0.30, 0.96), x, y, 0.20);
        });
        // 3-tier painted jade & antique-bronze dougong bracket cluster seated proud beneath eaves
        fill(c, cx - 13, eaveY + 2, cx + 13, eaveY + 16, (x, y, u, vv) => {
          const tier = vv < 0.36 ? 0 : vv < 0.70 ? 1 : 2;
          const bw = tier === 0 ? 1.0 : tier === 1 ? 0.78 : 0.54;
          const au = Math.abs(u - 0.5) * 2;
          if (au > bw) return 0;
          if (au > bw - 0.12 || vv < 0.08 || vv > 0.92) return P.umber[5]!;
          if (tier === 0) return tone(P.jade, u < 0.5 ? 0.40 : 0.66, x, y, 0.20);
          if (tier === 1) return tone(P.bronze, u < 0.45 ? 0.24 : 0.60, x, y, 0.20);
          return tone(P.red, u < 0.5 ? 0.50 : 0.78, x, y, 0.20);
        });
      }
      // 2c. Gilded lacquered Kumoji Station signboard plaque with crisp hand-crafted 3-glyph pixel calligraphy
      const PLAQUE_GLYPHS = [
        ".....11111.....11111.....11111.....",
        "....1.....1....1...1......1.1......",
        "....1111111....11111....1111111....",
        ".....1.1.1.......1........1.1......",
        "....1111111....11111.....1...1.....",
        "......1.1......1...1....1111111....",
        ".....1...1.....11111......1.1......",
      ];
      fill(c, -28, eaveY + 8, 28, eaveY + 23, (x, y, u, vv) => {
        if (u < 0.04 || u > 0.96 || vv < 0.12 || vv > 0.88) return tone(P.bronze, vv < 0.5 ? 0.24 : 0.58, x, y, 0.16);
        const gx = Math.floor((u - 0.06) / 0.88 * 35);
        const gy = Math.floor((vv - 0.16) / 0.68 * 7);
        if (gy >= 0 && gy < 7 && gx >= 0 && gx < 35 && PLAQUE_GLYPHS[gy]![gx] === "1") return P.gold[1]!;
        return P.red[5]!;
      });
      // 3. Sweeping DOUBLE-TIERED curved glazed emerald-jade pagoda roof + upper clerestory ridge pavilion!
      const paintJadeTier = (yBot: number, rH: number, eHW: number, rHW: number, spire: boolean): void => {
        fill(c, -eHW + 10, yBot - 2, eHW - 10, yBot + 5, (x, _y, _u, vv) => {
          if (vv > 0.78) return P.pine[5]!;
          return (((c.lx(x + 0.5) + 400) % 7) + 7) % 7 < 2.2 ? (vv < 0.5 ? P.bronze[2]! : P.timber[3]!) : P.pine[5]!;
        });
        const rTop = yBot - rH;
        fill(c, -eHW - 10, rTop - (spire ? 22 : 10), eHW + 10, yBot + 4, (x, y) => {
          const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
          const ax = Math.abs(lx);
          // central bronze lotus spire atop the upper pagoda crown
          if (spire && ly < rTop && ly >= rTop - 19 && ax < 6) {
            const ft = (rTop - ly) / 19;
            const fr = ft < 0.22 ? 4.8 : ft < 0.62 ? 3.8 * Math.sin(((ft - 0.22) / 0.4) * Math.PI) + 1.4 : (1 - ft) * 4.2;
            if (ax <= fr) return ax > fr - 1.1 ? P.umber[5]! : tone(P.gold, clamp(0.18 + (lx / Math.max(1, fr)) * 0.36, 0.06, 0.84), x, y, 0.20);
          }
          // curled antique bronze chiwen dragon-horn finials at ridge corners
          if (ly < rTop && ly >= rTop - 9 && Math.abs(ax - rHW) < 5) {
            const lift = rTop - ly;
            const flare = (ax - rHW) * (lx < 0 ? -1 : 1);
            if (Math.abs(flare - lift * 0.38) < 1.9) return lift > 4.5 ? P.gold[1]! : P.bronze[2]!;
          }
          if (ax > eHW + 7) return 0;
          const u = clamp((ax - rHW) / Math.max(1, eHW - rHW), 0, 1);
          const tipLift = ax > rHW ? Math.pow(u, 2.1) * 14 : 0;
          const slopeTop = ax <= rHW ? rTop : rTop + Math.pow(u, 0.86) * (rH - 7) - tipLift * 0.45;
          const eaveBot = yBot - tipLift;
          if (ly < slopeTop || ly > eaveBot) return 0;
          if (ly < slopeTop + 3.6 && ax <= rHW + 2) return ly < slopeTop + 1.3 ? P.gold[1]! : ly < slopeTop + 2.5 ? P.jade[1]! : P.pine[5]!;
          if (ly > eaveBot - 1.5 || ax > eHW + 5.2 || ly < slopeTop + 1.2) return P.pine[5]!;
          const colPos = (((lx + 500) % 5.4) + 5.4) % 5.4 / 5.4;
          const isGroove = colPos < 0.22, isHl = colPos > 0.42 && colPos < 0.66;
          const isStep = (((ly - rTop) % 7.4) + 7.4) % 7.4 > 6.2;
          const sun = clamp(lx / Math.max(1, eHW), -1, 1) * 0.16;
          const vDepth = clamp((ly - rTop) / Math.max(1, rH), 0, 1);
          if (ly > eaveBot - 4.2) return isGroove ? P.pine[5]! : tone(P.jade, clamp(0.26 + sun, 0.10, 0.82), x, y, 0.20);
          return tone(P.jade, clamp(0.36 + vDepth * 0.20 + sun + (isGroove ? 0.34 : isHl ? -0.14 : 0) + (isStep ? 0.18 : 0), 0.14, 0.94), x, y, 0.20);
        });
      };
      // lower broad sweeping station roof
      paintJadeTier(eaveY + 2, mainRoofH, hw + 28, hw * 0.62, false);
      // elevated clerestory gallery neck with warm glowing upper transoms & oxblood corner posts
      const neckY1 = eaveY - mainRoofH + 4, neckY0 = neckY1 - 24, neckHW = hw * 0.52;
      fill(c, -neckHW, neckY0, neckHW, neckY1, (x, y, u, vv) => {
        const lx = c.lx(x + 0.5);
        if (Math.abs(lx) > neckHW - 6) return Math.abs(lx) > neckHW - 1.4 ? P.umber[5]! : tone(P.red, u < 0.5 ? 0.46 : 0.72, x, y, 0.20);
        if (vv < 0.16 || vv > 0.88) return P.umber[5]!;
        const gx = (((lx + 200) % 10) + 10) % 10;
        if (gx < 1.8) return P.umber[5]!;
        return tone(P.ember, clamp(0.20 + Math.abs(u - 0.5) * 0.55 + vv * 0.18, 0.10, 0.88), x, y, 0.22);
      });
      // crowning upper pagoda roof with golden lotus spire
      paintJadeTier(neckY0 + 2, 28, neckHW + 22, neckHW * 0.46, true);
      // 4. Warm ribbed crimson lanterns hung beneath both sweeping lower eave corners
      if (!p.noLanterns) for (const sgn of [-1, 1] as const) {
        const lx0 = sgn * (hw + 6), ly0 = eaveY + 3;
        fill(c, lx0 - 1, ly0 - 2, lx0 + 1, ly0 + 8, () => P.ink[0]!);
        fill(c, lx0 - 7, ly0 + 7, lx0 + 7, ly0 + 24, (x, y) => {
          const du = (c.lx(x + 0.5) - lx0) / 6.5, dv = (c.ly(y + 0.5) - (ly0 + 15.5)) / 8.0;
          const d2 = du * du + dv * dv;
          if (d2 > 1) return 0;
          if (d2 > 0.78) return P.umber[5]!;
          if (Math.abs(dv) > 0.74) return P.lacquer[3]!;
          const core = Math.hypot((du + 0.15) * 1.1, dv);
          if (core < 0.38) return tone(P.ember, clamp(core * 1.9, 0.06, 0.90), x, y, 0.22);
          return tone(P.red, clamp(0.42 + (du + 0.25) * 0.34 + Math.abs(dv) * 0.20, 0.32, 0.92), x, y, 0.22);
        });
        fill(c, lx0 - 1.6, ly0 + 23.5, lx0 + 1.6, ly0 + 30, () => P.red[4]!);
      }
      return;
    }

    // --- Variants 5 & 6: Shiraito Mountain Sanctuary Cottages (curved jade/slate eaves, cedar porches & mossy stone piers!) ---
    if (v === 5 || v === 6) {
      const isMill = v === 5;
      const porchH = 18;
      const roofH = Math.round(p.h * 0.31);
      const bodyH = p.h - roofH - porchH;
      const eaveY = -porchH - bodyH;
      // 1. Mossy stepped stone pier foundation & cantilevered weathered-cedar front veranda porch (-porchH..2)
      fill(c, -hw - 10, -porchH, hw + 10, 2, (x, y, u, vv) => {
        const lx = c.lx(x + 0.5);
        // top cantilevered cedar veranda deck beam (vv 0..0.38)
        if (vv < 0.38) {
          if (u < 0.015 || u > 0.985 || vv < 0.07 || vv > 0.32) return P.umber[5]!;
          const joist = (((lx + 200) % 24) + 24) % 24 < 6;
          return tone(P.timber, vv < 0.18 ? 0.24 : joist ? 0.44 : 0.66, x, y, 0.20);
        }
        // recessed dark crawlspace + sturdy mossy stone foundation piers supporting the veranda
        const pierDist = Math.min(Math.abs(lx + hw * 0.82), Math.abs(lx), Math.abs(lx - hw * 0.82));
        if (pierDist < 12) {
          if (pierDist > 10.6 || vv > 0.92) return P.karst[7]!;
          if (vv > 0.68 && hash(Math.floor(lx / 2), Math.floor(y / 2), seed + 9) > 0.56) return P.pine[3]!;
          return tone(P.stone, clamp(0.36 + u * 0.24 + (pierDist / 12) * 0.14, 0.16, 0.92), x, y, 0.20);
        }
        // stone entry steps centered cleanly under front doorway
        const stepCx = isMill ? -hw * 0.36 : hw * 0.34;
        if (Math.abs(lx - stepCx) < Math.max(22, Math.round(p.w * 0.125)) && vv > 0.38) {
          const stp = Math.floor((vv - 0.38) / 0.30);
          return ((vv - 0.38) % 0.30) < 0.07 ? P.stone[1]! : tone(P.stone, 0.38 + stp * 0.16, x, y, 0.20);
        }
        return tone(P.umber, 0.78, x, y, 0.20); // deep shadowed sub-porch recess
      });
      // 2. Weathered mountain timber facade, fine delicate shoji lattice windows, split dyed noren & veranda rail
      fill(c, -hw, eaveY, hw, -porchH, (x, y, u, vv) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        // sturdy corner & bay weathered cedar columns
        const inCol = lx < -hw + 9 || lx > hw - 9 || Math.abs(lx - (isMill ? hw * 0.14 : -hw * 0.14)) < 4;
        if (inCol) {
          if (lx < -hw + 1.4 || lx > hw - 1.4) return P.umber[5]!;
          if (vv < 0.09 || vv > 0.91) return P.bronze[3]!;
          const gr = (hash(Math.floor(lx / 2), Math.floor(ly / 6), seed + 13) - 0.5) * 0.14;
          return tone(P.timber, clamp(0.42 + u * 0.22 + (vv < 0.18 ? 0.18 : 0) + gr, 0.20, 0.94), x, y, 0.20);
        }
        // dark eave fascia & carved timber bracket shadow
        if (vv < 0.15) {
          if (vv > 0.13) return P.umber[5]!;
          return tone(P.lacquer, vv < 0.06 ? 0.46 : 0.72, x, y, 0.20);
        }
        // doorway with split dyed mountain noren (generous ~125-134px portal clearance for 90px Zhusha!)
        const doorX = isMill ? -hw * 0.36 : hw * 0.34;
        const doorHW = Math.max(22, Math.round(p.w * 0.125));
        if (Math.abs(lx - doorX) < doorHW && vv > 0.14) {
          const du = (lx - (doorX - doorHW)) / (doorHW * 2);
          if (du < 0.06 || du > 0.94 || vv < 0.16) return P.umber[5]!;
          if (!p.noNoren && vv < 0.45) {
            const slit = Math.abs(du - 0.5) < 0.04 && vv > 0.21;
            if (!slit) {
              const crest = Math.hypot((du - 0.5) * (doorHW * 2), (vv - 0.31) * bodyH);
              if (Math.abs(crest - 6.2) < 1.3 && Math.abs(du - 0.5) > 0.04) return P.paper[1]!;
              return tone(isMill ? P.jade : P.red, clamp((isMill ? 0.42 : 0.52) + du * 0.22 + (vv < 0.22 ? 0.16 : 0), 0.24, 0.92), x, y, 0.20);
            }
          }
          // old mountain inn: aged plank door boarded up with freshly nailed pale crossed cedar planks!
          if (!isMill && vv > 0.43) {
            // two crisp fresh crossed diagonal pale cedar boarding planks nailed over the dark aged door
            const dyA = Math.abs((vv - 0.72) + (du - 0.5) * 0.28);
            const dyB = Math.abs((vv - 0.72) - (du - 0.5) * 0.28);
            if ((dyA < 0.055 || dyB < 0.055) && du > 0.03 && du < 0.97) {
              const onRim = (dyA < 0.055 && dyA > 0.040 && dyB >= 0.040) || (dyB < 0.055 && dyB > 0.040 && dyA >= 0.040);
              if (onRim) return P.umber[5]!;
              // crisp dark forged-iron nail heads pinning the fresh planks at all 4 doorpost corners
              if ((Math.abs(du - 0.14) < 0.045 || Math.abs(du - 0.86) < 0.045) && (dyA < 0.024 || dyB < 0.024)) return P.lacquer[4]!;
              return tone(P.timber, clamp(0.18 + du * 0.16, 0.10, 0.56), x, y, 0.10);
            }
            const seam = Math.abs(du - 0.5) < 0.03 || (((du * 4) % 1) < 0.07);
            return seam ? P.umber[5]! : tone(P.umber, clamp(0.56 + du * 0.22, 0.36, 0.94), x, y, 0.16);
          }
          // warm radial lantern-lit hearth glow behind water-mill noren (zero linear cone!)
          const rGlow = Math.hypot((du - 0.5) * 1.45, (vv - 0.62) * 1.85);
          return tone(P.ember, clamp(0.16 + rGlow * 0.54, 0.10, 0.86), x, y, 0.10);
        }
        // warm fine-grid shoji lattice window (delicate 8x8 cedar mullions + hearth warmth, NEVER giant boxes!)
        const winX0 = isMill ? hw * 0.22 : -hw + 14;
        const winX1 = isMill ? hw - 14 : -hw * 0.22;
        if (lx > winX0 && lx < winX1 && vv > 0.22 && vv < 0.62) {
          if (lx < winX0 + 2 || lx > winX1 - 2 || vv < 0.245 || vv > 0.595) return P.umber[5]!;
          const gx = (((lx - winX0) % 8.5) + 8.5) % 8.5;
          const gy = (((ly - eaveY) % 8) + 8) % 8;
          if (gx < 1.5 || gy < 1.5) return P.umber[5]!;
          const cx = (winX0 + winX1) * 0.5;
          const glow = clamp(0.14 + Math.hypot((lx - cx) / Math.max(8, (winX1 - winX0) * 0.6), (vv - 0.46) * 2.1) * 0.56, 0.08, 0.88);
          return tone(P.ember, glow, x, y, 0.22);
        }
        // weathered timber veranda railing & vertical cedar balusters across the lower porch bay
        if (vv >= 0.62 && vv < 0.68) return vv < 0.635 || vv > 0.665 ? P.umber[5]! : tone(P.timber, 0.30, x, y, 0.20);
        // stacked woven grain/rice sacks with crimson tie cords tucked onto the water-mill's east veranda porch!
        if (isMill && lx > hw * 0.38 && lx < hw - 12 && vv > 0.68) {
          const sx1 = hw * 0.54, sx2 = hw * 0.78, sx3 = (sx1 + sx2) * 0.5;
          for (const [scx, scv, srx, srv] of [[sx3, 0.77, 9.5, 0.085], [sx1, 0.88, 10.5, 0.115], [sx2, 0.89, 10.0, 0.11]] as const) {
            const dx = (lx - scx) / srx, dv = (vv - scv) / srv;
            const d = Math.hypot(dx, dv);
            if (d < 1) {
              if (d > 0.82) return P.umber[5]!;
              if (Math.abs(dv + 0.42) < 0.16 && Math.abs(dx) < 0.55) return P.red[4]!; // hemp tie cord near sack neck
              const lit = clamp(0.20 + dx * 0.24 + dv * 0.22, 0.08, 0.82);
              return tone(P.earth, lit, x, y, 0.12);
            }
          }
        }
        // lower vertical weathered dark-walnut wainscot boards & veranda balusters
        if (vv >= 0.68) {
          const px = (((lx + 200) % 14) + 14) % 14;
          if (px < 1.4 || vv > 0.95) return P.umber[5]!;
          const gr = (hash(Math.floor(lx / 3), Math.floor(ly / 5), seed + 17) - 0.5) * 0.14;
          return tone(P.timber, clamp(0.56 + u * 0.20 + gr, 0.30, 0.94), x, y, 0.20);
        }
        // upper aged lime-plaster & timber bracing strips (warm parchment plaster harmonizing with P.stone)
        const pl = (hash(Math.floor(lx / 4), Math.floor(ly / 4), seed + 19) - 0.5) * 0.12;
        return tone(P.paper, clamp(0.28 + u * 0.22 + (vv < 0.24 ? 0.18 : 0) + pl, 0.14, 0.78), x, y, 0.20);
      });
      // 3. Generous sweeping concave mountain sanctuary roof (glazed emerald-jade for mill, moss-slate for old inn!)
      const eaveHW = hw + 28, ridgeHW = hw * 0.48;
      const roofRamp = isMill ? P.jade : P.tile;
      const roofDark = isMill ? P.pine[5]! : P.ink[0]!;
      fill(c, -eaveHW + 10, eaveY - 2, eaveHW - 10, eaveY + 6, (x, _y, _u, vv) => {
        if (vv > 0.78) return roofDark;
        return (((c.lx(x + 0.5) + 300) % 7) + 7) % 7 < 2.2 ? (vv < 0.5 ? P.bronze[2]! : P.timber[3]!) : roofDark;
      });
      const rTop = eaveY - roofH;
      fill(c, -eaveHW - 9, rTop - 10, eaveHW + 9, eaveY + 5, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const ax = Math.abs(lx);
        if (ly < rTop && ly >= rTop - 8 && Math.abs(ax - ridgeHW) < 4.5) {
          const lift = rTop - ly;
          const flare = (ax - ridgeHW) * (lx < 0 ? -1 : 1);
          if (Math.abs(flare - lift * 0.36) < 1.8) return lift > 4 ? P.gold[1]! : P.bronze[2]!;
        }
        if (ax > eaveHW + 4.5) return 0;
        const u = clamp((ax - ridgeHW) / Math.max(1, eaveHW - ridgeHW), 0, 1);
        const tipLift = ax > ridgeHW ? Math.pow(u, 2.1) * 13 : 0;
        const slopeTop = ax <= ridgeHW ? rTop : rTop + Math.pow(u, 0.86) * (roofH - 7) - tipLift * 0.45;
        const eaveBot = eaveY + 1 - tipLift;
        if (ly < slopeTop || ly > eaveBot) return 0;
        if (ly < slopeTop + 3.4 && ax <= ridgeHW + 2) return ly < slopeTop + 1.2 ? P.bronze[1]! : ly < slopeTop + 2.4 ? P.jade[1]! : roofDark;
        if (ly > eaveBot - 1.5 || ax > eaveHW + 5.2 || ly < slopeTop + 1.2) return roofDark;
        const colPos = (((lx + 400) % 5.4) + 5.4) % 5.4 / 5.4;
        const isGroove = colPos < 0.22, isHl = colPos > 0.42 && colPos < 0.66;
        const isStep = (((ly - rTop) % 7.4) + 7.4) % 7.4 > 6.2;
        const sun = clamp(lx / Math.max(1, eaveHW), -1, 1) * 0.16;
        const vDepth = clamp((ly - rTop) / Math.max(1, roofH), 0, 1);
        // mountain-mist roof moss nestled in upper shaded tile valleys!
        if (isGroove && vDepth > 0.25 && vDepth < 0.72 && vnoise(lx * 0.08, ly * 0.08, seed + 41) > 0.64) return P.pine[3]!;
        if (ly > eaveBot - 4.2) return isGroove ? roofDark : tone(roofRamp, clamp(0.28 + sun, 0.10, 0.84), x, y, 0.20);
        return tone(roofRamp, clamp(0.36 + vDepth * 0.20 + sun + (isGroove ? 0.34 : isHl ? -0.14 : 0) + (isStep ? 0.18 : 0), 0.14, 0.94), x, y, 0.20);
      });
      // 4. Warm glowing red paper lanterns hung beneath both generous sweeping eaves
      if (!p.noLanterns) for (const sgn of [-1, 1] as const) {
        const lx0 = sgn * (hw + 4), ly0 = eaveY + 5;
        fill(c, lx0 - 1, ly0 - 1, lx0 + 1, ly0 + 7, () => P.ink[0]!);
        fill(c, lx0 - 6, ly0 + 6, lx0 + 6, ly0 + 21, (x, y) => {
          const du = (c.lx(x + 0.5) - lx0) / 5.5, dv = (c.ly(y + 0.5) - (ly0 + 13.5)) / 7.0;
          const d2 = du * du + dv * dv;
          if (d2 > 1) return 0;
          if (d2 > 0.78) return P.umber[5]!;
          if (Math.abs(dv) > 0.74) return P.lacquer[3]!;
          const core = Math.hypot((du + 0.15) * 1.1, dv);
          if (core < 0.38) return tone(P.ember, clamp(core * 1.9, 0.06, 0.90), x, y, 0.22);
          return tone(P.red, clamp(0.42 + (du + 0.25) * 0.34 + Math.abs(dv) * 0.20, 0.32, 0.92), x, y, 0.22);
        });
        fill(c, lx0 - 1.4, ly0 + 20.5, lx0 + 1.4, ly0 + 26, () => P.red[4]!);
      }
      return;
    }

    const stepH = 12;
    const roofH = Math.round(p.h * 0.29);
    const bodyH = p.h - roofH - stepH;
    const eaveY = -stepH - bodyH;

    // 1. Weathered carved stone threshold plinth (-stepH..1)
    fill(c, -hw - 8, -stepH, hw + 8, 1, (x, y, u, vv) => {
      const lx = c.lx(x + 0.5);
      if (u < 0.015 || u > 0.985 || vv < 0.12 || vv > 0.92) return P.karst[7]!;
      if (vv < 0.28) return P.stone[1]!;
      const joint = (((lx + 100) % 36) + 36) % 36 < 1.2;
      if (joint) return P.karst[6]!;
      if (vv > 0.72 && hash(Math.floor(lx / 2), Math.floor(y / 2), seed + 5) > 0.66) return P.pine[4]!;
      return tone(P.stone, clamp(0.36 + u * 0.24 + (hash(Math.floor(lx / 3), Math.floor(y / 2), seed + 7) - 0.5) * 0.12, 0.16, 0.92), x, y, 0.22);
    });

    // 2. Pavilion timber body: oxblood/cedar columns, glowing shoji lattice windows, split noren curtains, dark wainscot
    const postW = 10;
    const norenRamp = v === 1 ? P.red : v === 2 ? P.jade : P.dusk;
    const useOxbloodCols = v === 1 || v === 3;
    const doorHW = Math.max(26, Math.round(p.w * 0.135));
    const doorCx = v === 1 ? -hw + postW + 10 + doorHW : hw - postW - 10 - doorHW;
    const midX = v === 1 ? doorCx + doorHW + 9 : doorCx - doorHW - 9;
    fill(c, -hw, eaveY, hw, -stepH, (x, y, u, vv) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const inL = lx < -hw + postW, inR = lx > hw - postW;
      const inMid = v === 3
        ? Math.abs(Math.abs(lx) - hw * 0.46) < 4.5
        : p.w >= 170 && Math.abs(lx - midX) < 4.5;
      if (inL || inR || inMid) {
        const pu = inL ? (lx + hw) / postW : inR ? (lx - (hw - postW)) / postW : v === 3 ? (Math.abs(lx) - (hw * 0.46 - 4.5)) / 9 : (lx - (midX - 4.5)) / 9;
        if (pu < 0.12 || pu > 0.88) return P.umber[5]!;
        if (vv < 0.08 || vv > 0.91) return tone(P.bronze, pu < 0.45 ? 0.26 : 0.62, x, y, 0.22);
        const gr = (hash(Math.floor(lx / 2), Math.floor(ly / 6), seed + 11) - 0.5) * 0.12;
        const eSh = vv < 0.25 ? 0.26 * (1 - vv / 0.25) + 0.06 : 0;
        const colR = useOxbloodCols ? P.red : P.timber;
        const base = useOxbloodCols ? (pu < 0.38 ? 0.50 : pu < 0.72 ? 0.70 : 0.88) : (pu < 0.38 ? 0.32 : pu < 0.72 ? 0.54 : 0.76);
        return tone(colR, clamp(base + gr + eSh, 0.22, 0.96), x, y, 0.20);
      }
      // top dark-lacquer fascia frieze
      if (vv < 0.14) {
        if (vv > 0.12) return P.umber[5]!;
        if (vv > 0.08 && vv < 0.11) return tone(P.bronze, 0.44, x, y, 0.20);
        return tone(P.lacquer, vv < 0.05 ? 0.42 : 0.68, x, y, 0.20);
      }
      // variant 3: Sky Well Lift Headhouse — arched timber winch bay with dark iron pulley wheel & chain
      if (v === 3 && Math.abs(lx) < hw * 0.44 && vv > 0.18 && vv < 0.84) {
        const wdx = lx, wdy = ly - (eaveY + bodyH * 0.46);
        const wr = Math.hypot(wdx, wdy);
        if (wr < 22 && wr > 16) return P.lacquer[2]!;
        if (wr < 22 && (Math.abs(wdx) < 2 || Math.abs(wdy) < 2 || Math.abs(Math.abs(wdx) - Math.abs(wdy)) < 1.8)) return P.lacquer[3]!;
        if (wr < 6) return P.bronze[2]!;
        if (Math.abs(wdx) < 2.2 && wdy > 0) return (((Math.floor(ly / 3)) & 1) ? P.lacquer[1]! : P.ink[0]!);
        return tone(P.ink, 0.28 + vv * 0.35, x, y, 0.20);
      }
      // warm glowing shoji wooden lattice windows cleanly confined to the window bay (never thin slivers flanking doorway!)
      const inWinBay = v === 1 ? lx > midX + 5 : v === 3 ? Math.abs(lx) > hw * 0.46 + 5 : lx < midX - 5;
      const winBand = inWinBay && vv > 0.18 && vv < 0.62;
      const inDoor = v !== 3 && Math.abs(lx - doorCx) < doorHW && vv > 0.14;
      if (inDoor) {
        // recessed shadowed doorway (~135-146px tall -> ~1.5-1.6x Zhusha!) with warm interior & split dyed noren!
        const du = (lx - (doorCx - doorHW)) / (doorHW * 2);
        if (du < 0.06 || du > 0.94 || vv < 0.16) return P.umber[5]!;
        // split noren cloth curtain (vv 0.16..0.42) with center slit & circular crest (skipped when live `tsuji.shojiglow` owns it!)
        if (!p.noNoren && vv < 0.42) {
          const slit = Math.abs(du - 0.5) < 0.035 && vv > 0.21;
          if (!slit) {
            const crestD = Math.hypot((du - 0.5) * (doorHW * 2), (vv - 0.29) * bodyH);
            if (Math.abs(crestD - 7.0) < 1.3 && Math.abs(du - 0.5) > 0.04) return P.paper[1]!;
            const fold = Math.sin(du * 18) * 0.06;
            const nBase = v === 1 ? 0.54 : v === 2 ? 0.44 : 0.46;
            const eaveDrop = vv < 0.26 ? 0.24 * (1 - (vv - 0.16) / 0.10) : 0;
            return tone(norenRamp, clamp(nBase + du * 0.20 + eaveDrop + fold, 0.22, 0.94), x, y, 0.20);
          }
        }
        // warm lantern-lit interior behind the doorway, with its counter, shelves and lantern
        const inn = innDoorway(lx - (doorCx - doorHW), -stepH - ly, doorHW * 2, bodyH * 0.84, v, Math.round(c.ax / c.d), 0.5);
        if (inn) return inn;
        const glow = clamp(0.28 + Math.abs(du - 0.5) * 0.6 + (1 - vv) * 0.35, 0.16, 0.90);
        return tone(P.ember, glow, x, y, 0.24);
      }
      if (winBand) {
        // warm glowing shoji window with dark wooden lattice muntins & carved sill
        const we = Math.min(vv - 0.20, 0.62 - vv);
        if (we < 0.03) return P.umber[5]!;
        const gx = (((lx + 300) % 12) + 12) % 12;
        const gy = (((ly - eaveY) % 11) + 11) % 11;
        if (gx < 1.9 || gy < 1.7) return P.umber[5]!;
        // warm lantern glow radiating from lower-center inside the tea shop window + deep eave overhang shadow along top
        const distGlow = Math.hypot((u - 0.5) * 1.1, (vv - 0.48) * 2.2);
        const lit = clamp(0.14 + distGlow * 0.58 + (vv < 0.30 ? 0.26 * (1 - (vv - 0.18) / 0.12) : 0), 0.08, 0.90);
        return tone(P.ember, lit, x, y, 0.22);
      }
      // horizontal timber sill rail (0.62..0.68)
      if (vv >= 0.62 && vv < 0.68) {
        if (vv < 0.635 || vv > 0.665) return P.umber[5]!;
        return tone(P.timber, vv < 0.65 ? 0.24 : 0.56, x, y, 0.20);
      }
      // lower paneled timber wainscot (0.68..1.0)
      const px = (((lx + 200) % 24) + 24) % 24;
      if (px < 1.8 || vv > 0.96) return P.umber[5]!;
      const inset = px > 4.5 && px < 19.5 && vv > 0.74 && vv < 0.92;
      const gr = (hash(Math.floor(lx / 3), Math.floor(ly / 3), seed + 17) - 0.5) * 0.10;
      return tone(P.lacquer, clamp((inset ? 0.58 : 0.42) + u * 0.16 + gr, 0.24, 0.94), x, y, 0.20);
    });

    // 3. Gilded wooden hanging shop signboard plaque over eave lintel
    const sw = 44, sh = 14;
    fill(c, -sw / 2, eaveY + 3, sw / 2, eaveY + 3 + sh, (x, y, u, vv) => {
      if (u < 0.05 || u > 0.95 || vv < 0.12 || vv > 0.88) return tone(P.bronze, vv < 0.5 ? 0.26 : 0.60, x, y, 0.20);
      const gx = Math.floor(u * 10), gy = Math.floor(vv * 5);
      if (gx >= 2 && gx <= 7 && gy >= 1 && gy <= 3 && hash(gx, gy, seed + 29) > 0.46) return P.gold[1]!;
      return v === 1 ? P.red[5]! : P.lacquer[3]!;
    });

    // 4. Sweeping concave glazed emerald-jade / dark-slate gable roof (1:1 Ink Palace parity!)
    const eaveHW = hw + 22, ridgeHW = hw * 0.58;
    const useJade = v === 0 || v === 1;
    const roofRamp = useJade ? P.jade : P.tile;
    const roofDark = useJade ? P.pine[5]! : P.ink[0]!;
    fill(c, -eaveHW + 10, eaveY - 2, eaveHW - 10, eaveY + 6, (x, _y, _u, vv) => {
      if (vv > 0.78) return roofDark;
      const raf = (((c.lx(x + 0.5) + 300) % 7) + 7) % 7;
      return raf < 2.2 ? (vv < 0.5 ? P.bronze[2]! : P.timber[3]!) : roofDark;
    });
    const rTop = eaveY - roofH;
    fill(c, -eaveHW - 8, rTop - 10, eaveHW + 8, eaveY + 4, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const ax = Math.abs(lx);
      if (ax > eaveHW + 6) return 0;
      const u = clamp((ax - ridgeHW) / Math.max(1, eaveHW - ridgeHW), 0, 1);
      const tipLift = ax > ridgeHW ? Math.pow(u, 2.2) * 11 : 0;
      const slopeTop = ax <= ridgeHW ? rTop : rTop + Math.pow(u, 0.88) * (roofH - 7) - tipLift * 0.45;
      const eaveBot = eaveY - tipLift;
      if (ly < rTop && ly >= rTop - 8 && Math.abs(ax - ridgeHW) < 4.5) {
        const lift = rTop - ly;
        const flare = (ax - ridgeHW) * (lx < 0 ? -1 : 1);
        if (Math.abs(flare - lift * 0.36) < 1.8) return lift > 4 ? P.gold[1]! : P.bronze[2]!;
      }
      if (ly < slopeTop || ly > eaveBot) return 0;
      if (ly < slopeTop + 3.4 && ax <= ridgeHW + 2) {
        if (ly < slopeTop + 1.2) return P.bronze[1]!;
        return ly < slopeTop + 2.4 ? (useJade ? P.jade[1]! : P.stone[2]!) : roofDark;
      }
      if (ly > eaveBot - 1.5 || ax > eaveHW + 4.2 || ly < slopeTop + 1.2) return roofDark;
      const colSpan = 5.4;
      const colPos = (((lx + 400) % colSpan) + colSpan) % colSpan / colSpan;
      const isGroove = colPos < 0.22;
      const isHighlight = colPos > 0.42 && colPos < 0.66;
      const isStep = (((ly - rTop) % 7.5) + 7.5) % 7.5 > 6.3;
      const sun = clamp(lx / Math.max(1, eaveHW), -1, 1) * 0.16;
      const vDepth = clamp((ly - rTop) / Math.max(1, roofH), 0, 1);
      if (ly > eaveBot - 4.2) return isGroove ? roofDark : tone(roofRamp, clamp(0.28 + sun, 0.10, 0.84), x, y, 0.20);
      return tone(roofRamp, clamp(0.36 + vDepth * 0.20 + sun + (isGroove ? 0.34 : isHighlight ? -0.14 : 0) + (isStep ? 0.18 : 0), 0.14, 0.94), x, y, 0.20);
    });

    // 5. Pair of warm glowing shop lanterns suspended beneath both front eave corners
    if (!p.noLanterns) for (const sgn of [-1, 1] as const) {
      const lx0 = sgn * (hw - 4), ly0 = eaveY + 6;
      fill(c, lx0 - 1, ly0, lx0 + 1, ly0 + 7, () => P.ink[0]!);
      fill(c, lx0 - 6.5, ly0 + 6, lx0 + 6.5, ly0 + 22, (x, y) => {
        const du = (c.lx(x + 0.5) - lx0) / 6, dv = (c.ly(y + 0.5) - (ly0 + 14)) / 7.5;
        const d2 = du * du + dv * dv;
        if (d2 > 1) return 0;
        if (d2 > 0.78) return P.umber[5]!;
        if (Math.abs(dv) > 0.74) return P.lacquer[3]!;
        const core = Math.hypot((du + 0.15) * 1.1, dv);
        if (core < 0.38) return tone(P.ember, clamp(core * 1.9, 0.06, 0.90), x, y, 0.22);
        return tone(P.red, clamp(0.42 + (du + 0.25) * 0.34 + Math.abs(dv) * 0.20, 0.32, 0.92), x, y, 0.22);
      });
      fill(c, lx0 - 1.5, ly0 + 21.5, lx0 + 1.5, ly0 + 27, () => P.red[4]!);
    }
  },
});

export interface TsujiShrineP {
  /** Shrine width & total height above walk line, px; anchor at bottom center. */
  w: number;
  h: number;
  /** Summit shrine on The Peak (coin bowl instead of rainwater basin). */
  summit?: boolean;
  /** Skip static hanging bonsho bell/rope & Peak prayer banners so live animated `tsuji.shrine.life` replaces them cleanly! */
  live?: boolean;
}

/**
 * Bespoke wayside crossroads rest shrine (Tsuji) / summit shrine (The Peak):
 * carved stone plinth, open-sided oxblood-and-cedar posts, twisted shimenawa rope with white shide
 * streamers, hanging antique bronze temple bell on oxblood cord, wooden rest bench, carved stone
 * rainwater tsukubai basin with bamboo ladle (or coin bowl), and sweeping glazed jade shrine roof.
 */
export const tsujiShrine = definePainter<TsujiShrineP>("tsuji.shrine", {
  bounds(p) {
    if (p.summit) return [-130, -p.h - 32, 910, 156];
    return [-p.w / 2 - 36, -p.h - 32, p.w / 2 + 36, 4];
  },
  paint(c, p) {
    const hw = p.w / 2;
    const stepH = 11;
    const roofH = Math.round(p.h * 0.32);
    const eaveY = -p.h + roofH;

    // 0. Monumental cantilevered carved weathered-stone summit terrace, CONCAVE carved quarter-arch corbel vault,
    //    stepped timber-and-stone cliff knee-bracket nestled cleanly into a mossy Needle rock pocket,
    //    seamless Needle crown mossy rock coping & billowing crimson-gold summit prayer banners on The Peak!
    if (p.summit) {
      // Unified weathered limestone/karst family (ZERO orange-brown P.earth checkerboard blocks!)
      const WARM_ST = [P.stone[0]!, P.stone[1]!, P.stone[2]!, P.stone[3]!, P.stone[4]!, P.stone[5]!, P.stone[6]!];
      const COOL_ST = [P.stone[0]!, P.stone[1]!, P.stone[2]!, P.karst[3]!, P.karst[5]!, P.karst[6]!, P.karst[7]!];
      const peakArchLeft = (t: number): number => {
        const c0 = clamp(t, 0, 1);
        const qArch = Math.sqrt(Math.max(0, 1 - (1 - c0) * (1 - c0)));
        return -104 + (0.62 * qArch + 0.38 * Math.pow(c0, 0.46)) * 156;
      };
      // 0a. Compact carved cedar corbel bearer tucked cleanly beneath the outer balcony overhang
      //     (removed the straight diagonal chord stick that sliced across open air under the concave stone arch!)
      fill(c, -104, 17, -56, 25, (x, y, u, vv) => {
        if (u < 0.08 && vv > 0.52) return 0; // carved chamfered scroll nose
        if (u > 0.65 && vv > 0.72) return 0;
        if (vv < 0.16 || vv > 0.84 || u < 0.06) return P.umber[5]!;
        if (u > 0.24 && u < 0.34) return P.bronze[2]!;
        return tone(P.timber, vv < 0.46 ? 0.28 : 0.62, x, y, 0.14);
      });
      // 0b. Cantilevered stepped weathered-stone summit balcony & deeply CONCAVE carved quarter-arch corbel vault (-114..+104, y=0..136)
      fill(c, -116, -1, 108, 138, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        if (ly < 0) return 0;
        // stepped upper stone cornice (0..18) on cantilevered overhang (-114..+42), smoothly meeting Needle crown coping at +36!
        if (ly < 18) {
          const lEdge = ly < 10 ? -114 : -106;
          if (lx < lEdge || lx > 44) return 0;
          if (ly < 2.1) return P.stone[0]!; // sunlit summit flagstone top edge
          if (lx < lEdge + 1.5 || ly > 16.5) return P.karst[7]!;
          if (ly >= 10 && ly < 11.4 && lx < 36) return P.karst[7]!; // crisp shadow recess under cantilevered slab
          const bi = Math.floor((lx + 120) / 38);
          const inX = (((lx + 120) % 38) + 38) % 38;
          if (inX < 1.3) return P.karst[7]!;
          const bev = ly < 4.5 ? -0.10 : ly > 13 ? 0.14 : 0;
          return tone(bi % 2 === 0 ? WARM_ST : COOL_ST, clamp(0.38 + bev + (hash(bi, 3, 981) - 0.5) * 0.16, 0.12, 0.92), x, y, 0.14);
        }
        // deeply concave carved stone quarter-arch profile sweeping smoothly from (-104, 18) into the Needle cliff (+52, 124)!
        const t = clamp((ly - 18) / 106, 0, 1);
        const leftBound = peakArchLeft(t);
        // subtle draped alpine cliff moss hanging cleanly from the underside of the concave stone arch
        if (lx < leftBound) {
          const vWave = vnoise(lx * 0.16, 11, 973);
          if (vWave > 0.56 && lx > -96 && lx < 42 && ly < 118) {
            let lo = 0, hi = 1;
            for (let it = 0; it < 7; it++) {
              const mid = (lo + hi) * 0.5;
              if (peakArchLeft(mid) < lx) lo = mid; else hi = mid;
            }
            const rimY = 18 + ((lo + hi) * 0.5) * 106;
            const drape = (vWave - 0.56) * 58;
            if (ly > rimY && ly < rimY + drape) {
              const prog = (ly - rimY) / drape;
              const stem = Math.sin((lx + Math.sin(ly * 0.15) * 1.1) * 0.46);
              if (stem > 0.28 + prog * 0.56) return vnoise(lx * 0.26, ly * 0.26, 975) > 0.58 ? P.pine[2]! : P.pine[4]!;
            }
          }
          return 0;
        }
        // sculpted mossy weathered-stone rock pocket & cliff corbel foot grounding the arch into the Needle face (+16..+96, y=82..136)
        const eastEdge = 86 + Math.sin(ly * 0.16) * 8 + (vnoise(ly * 0.12, 3, 979) - 0.5) * 14 - Math.max(0, ly - 102) * 0.9;
        const botRock = 122 + Math.sin(lx * 0.12) * 5 + (vnoise(lx * 0.10, 7, 980) - 0.5) * 12 - Math.max(0, 40 - lx) * 0.4;
        if (lx > eastEdge || ly > botRock) return 0;
        // mossy stratified karst rock-pocket foot cradling the bottom of the concave stone arch & timber bracket!
        if (ly > 88 && lx > 20) {
          const rockEdge = ly > botRock - 1.6 || lx < leftBound + 1.6;
          if (rockEdge) return P.karst[7]!;
          const mN = vnoise(lx * 0.18, ly * 0.18, 982);
          if (mN > 0.50 || (ly < 96 && mN > 0.36)) {
            return mN > 0.68 ? P.pine[2]! : mN > 0.54 ? P.pine[3]! : P.pine[4]!;
          }
          const rockGr = (vnoise(lx * 0.15, ly * 0.22, 984) - 0.5) * 0.24;
          return tone(COOL_ST, clamp(0.50 + (ly - 88) / 48 * 0.24 + rockGr, 0.20, 0.94), x, y, 0.16);
        }
        // smooth uniform radial carved sandstone/limestone arch voussoirs (clamped normalScale -> ZERO top pinch!)
        const dxdt = (peakArchLeft(t + 0.01) - peakArchLeft(t - 0.01)) / (0.02 * 106);
        const normalScale = Math.max(0.48, 1 / Math.hypot(1, dxdt));
        const perpDist = (lx - leftBound) * normalScale;
        if (perpDist < 14.0) {
          if (perpDist < 1.5 || perpDist > 12.6) return P.karst[7]!;
          const vPos = t * 10;
          const vIdx = Math.floor(vPos);
          const vFrac = vPos - vIdx;
          if (vFrac < 0.095) return P.karst[7]!;
          const sh = perpDist < 4.4 ? 0.15 : -0.06;
          return tone(vIdx % 2 === 0 ? WARM_ST : COOL_ST, clamp(0.45 + sh + (hash(vIdx, 7, 985) - 0.5) * 0.14, 0.16, 0.94), x, y, 0.14);
        }
        // carved weathered stone corbel masonry spandrel courses backing the concave arch into the Needle cliff
        const rowH = 16;
        const ri = Math.floor((ly - 18) / rowH);
        const inY = (ly - 18) % rowH;
        const bw = 30;
        const ox = (ri % 2) * 15;
        const bi = Math.floor((lx + ox + 120) / bw);
        const inX = (((lx + ox + 120) % bw) + bw) % bw;
        if (inY < 1.4 || inX < 1.4) return hash(bi, ri, 983) > 0.66 ? P.pine[4]! : P.karst[7]!;
        const bTone = (hash(bi, ri, 987) - 0.5) * 0.20;
        return tone(hash(bi, ri, 989) > 0.48 ? WARM_ST : COOL_ST, clamp(0.46 + bTone + t * 0.18, 0.16, 0.94), x, y, 0.14);
      });
      // 0c. Organic weathered stone summit terrace, mossy rocky outcrops & alpine grass seamlessly crowning the Needle (+36 .. +888)
      fill(c, 36, -24, 892, 26, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const edgeFade = lx > 876 ? (lx - 876) / 14 : 0;
        if (edgeFade > 1) return 0;
        const botY = 17 + Math.sin(lx * 0.045) * 3.8 + (vnoise(lx * 0.08, 2, 991) - 0.5) * 5.5;
        if (ly > botY) return 0;
        // Craggy fractured summit rock outcrops, moss cushions & gnarled exposed pine root-fingers gripping cliff stone!
        if (ly < 10) {
          // 3 asymmetric fractured karst crag outcrops directly anchoring left pine (394), bench cairn (624), and leaning right pine (818)!
          for (const [bx, brx, bry, isPineCrag] of [[394, 46, 17, true], [624, 34, 13, false], [816, 56, 20, true]] as const) {
            const dx = (lx - bx) / brx;
            if (Math.abs(dx) < 1.05) {
              // jagged multi-faceted karst rock silhouette (NEVER a smooth geometric dome!)
              const ridge = Math.max(0, 1 - Math.pow(Math.abs(dx + (isPineCrag ? 0.10 : -0.08)) / 1.02, 1.35)) * bry;
              const cragNoise = (vnoise(lx * 0.14, 7, bx) - 0.5) * 7.5 + (vnoise(lx * 0.36, 11, bx + 3) - 0.5) * 3.0;
              const topH = Math.max(0, ridge + cragNoise);
              // gnarled exposed cedar root-fingers clasping over the crag and gripping down over the stone coping lip (ly = -topH..+9)!
              if (isPineCrag && Math.abs(lx - bx) < 30 && ly >= -topH * 0.72 && ly <= 9) {
                const rDist = lx - bx;
                const root1 = Math.abs(ly - (-topH * 0.55 + Math.abs(rDist) * 0.58 + Math.sin(rDist * 0.26) * 2.2));
                const root2 = Math.abs(ly - (-topH * 0.32 + Math.abs(rDist - 8) * 0.46 + Math.cos(rDist * 0.22) * 2.0));
                const rThick = clamp(2.8 - Math.abs(rDist) * 0.05, 1.1, 2.8);
                if (root1 < rThick || (rDist > -6 && rDist < 26 && root2 < rThick * 0.85)) {
                  const rMin = Math.min(root1, root2);
                  if (rMin > rThick - 0.9) return P.umber[5]!;
                  return ly < -2 ? P.timber[2]! : P.timber[4]!;
                }
              }
              if (ly < 0 && -ly <= topH) {
                // thick feathered alpine pine-moss cushion hugging the upper crag shelves
                const mossBand = 3.2 + 3.0 * vnoise(lx * 0.22, 3, bx + 5);
                if (-ly > topH - mossBand) {
                  return -ly > topH - 1.8 && dx < 0.25 ? P.moss[4]! : tone(P.pine, clamp(0.18 + (dx + 1) * 0.30, 0.12, 0.88), x, y, 0.20);
                }
                // stratified fractured karst rock faces with horizontal rock strata crevices
                const strata = Math.abs((((ly + Math.sin(lx * 0.09) * 2.4) % 6.5) + 6.5) % 6.5) < 1.15;
                if (strata || Math.abs(dx) > 0.94) return P.karst[7]!;
                const facet = (vnoise(lx * 0.18, ly * 0.22, bx + 9) - 0.5) * 0.28;
                return tone(P.karst, clamp(0.38 + dx * 0.28 + (-ly < 4 ? 0.14 : 0) + facet, 0.16, 0.92), x, y, 0.18);
              }
            }
          }
          const tuft = vnoise(lx * 0.09, 5, 993);
          if (lx > 155 && ly < 0 && tuft > 0.56 && ly > -(tuft - 0.56) * 14) return ly < -(tuft - 0.56) * 8 ? P.pine[1]! : P.pine[3]!;
          if (ly < 0) return 0;
        }
        if (ly < 2.0) return P.stone[0]!;
        if (ly > botY - 1.5 || lx > 889) return P.karst[7]!;
        const bi = Math.floor(lx / 44);
        const inX = ((lx % 44) + 44) % 44;
        if (inX < 1.3) return hash(bi, 2, 995) > 0.58 ? P.pine[4]! : P.karst[7]!;
        if (ly > botY - 5.0 && hash(Math.floor(lx / 2), Math.floor(ly / 2), 997) > 0.58) return P.pine[3]!;
        const bTone = (hash(bi, 7, 998) - 0.5) * 0.18;
        return tone(bi % 3 === 0 ? WARM_ST : COOL_ST, clamp(0.36 + (ly / botY) * 0.28 + bTone, 0.12, 0.94), x, y, 0.20);
      });
      // 0d. Carved Kite Line mooring post (+140 px) + tall billowing crimson-and-gold temple prayer banner poles (+260 & +690 px)!
      const drawSummitPole = (kx: number, poleH: number, bannerLen: number, bigBanner: boolean): void => {
        fill(c, kx - 9, -8, kx + 9, 2, (x, y, u, vv) => (u < 0.08 || u > 0.92 || vv < 0.14 ? P.karst[7]! : tone(P.stone, 0.34 + u * 0.30, x, y, 0.20)));
        fill(c, kx - 4.2, -poleH, kx + 4.2, -7, (x, y, u) => {
          const ly = c.ly(y + 0.5);
          if (u < 0.14 || u > 0.86 || ly < -poleH + 1.5) return P.umber[5]!;
          if (ly < -poleH + 8) return u < 0.5 ? P.gold[1]! : P.bronze[3]!;
          if (!bigBanner && ly > -32 && ly < -18) return Math.floor(ly / 2) % 2 ? P.earth[1]! : P.earth[3]!;
          return tone(P.red, clamp(0.46 + u * 0.36, 0.30, 0.92), x, y, 0.20);
        });
        // fluttering red-and-gold mountain summit prayer banner streaming east in the alpine wind
        if (!p.live) {
          const bH = bigBanner ? 24 : 13;
          fill(c, kx + 4, -poleH + 8, kx + 4 + bannerLen, -poleH + 8 + bH, (x, y, u, vv) => {
            const wave = Math.sin(u * 5.4 + kx) * 0.18;
            const vy = vv + wave;
            const taper = bigBanner ? u * 0.16 : u * 0.24;
            if (vy < 0.12 + taper || vy > 0.88 - taper) return 0;
            // swallowtail notch at banner tip
            if (u > 0.82 && Math.abs(vy - 0.5) < (u - 0.82) * 1.4) return 0;
            if (u > 0.78 || vy < 0.20 + taper || vy > 0.80 - taper) return P.gold[1]!;
            if (bigBanner && Math.abs(vy - 0.5) < 0.11 && u > 0.14 && u < 0.72) return P.gold[2]!;
            return tone(P.red, clamp(0.36 + u * 0.30 + vy * 0.16, 0.24, 0.90), x, y, 0.20);
          });
        }
      };
      drawSummitPole(140, 64, 34, false);
      drawSummitPole(285, 118, 56, true);
      drawSummitPole(682, 104, 48, true);
    }

    // 1. Stepped carved granite shrine dais with central entry stone step & mossy crevices
    fill(c, -hw - 8, -stepH - 2, hw + 8, 1, (x, y, u, vv) => {
      const lx = c.lx(x + 0.5);
      const isStep = Math.abs(lx) < 16 && vv > 0.44;
      if (vv < 0.22 && (u < 0.05 || u > 0.95)) return 0;
      if (u < 0.02 || u > 0.98 || vv < 0.10 || vv > 0.92) return P.karst[7]!;
      if (vv < 0.26) return lx < 0 ? P.stone[0]! : P.stone[2]!;
      if (Math.abs(vv - 0.54) < 0.07 && !isStep) return P.karst[7]!;
      const bi = Math.floor((lx + 100) / 22);
      const inX = (((lx + 100) % 22) + 22) % 22;
      if (inX < 1.2 && !isStep) return P.karst[7]!;
      if (vv > 0.72 && hash(Math.floor(x / 2), Math.floor(y / 2), 971) > 0.60) return P.pine[4]!;
      const shift = (hash(bi, 5, 972) - 0.5) * 0.14;
      return tone(P.stone, clamp((isStep ? 0.28 : 0.38) + u * 0.24 + shift, 0.14, 0.92), x, y, 0.18);
    });

    // 2. Sculpted cylindrical oxblood pillars on lotus stone drum bases + bronze collars, curved knee braces & dougong capitals!
    for (const sgn of [-1, 1] as const) {
      const px = sgn * (hw - 9);
      // carved stepped stone drum plinth
      fill(c, px - 8, -stepH - 11, px + 8, -stepH + 1, (x, y, u, vv) => {
        if (vv < 0.24 && (u < 0.14 || u > 0.86)) return 0;
        if (u < 0.08 || u > 0.92 || vv < 0.10 || vv > 0.92) return P.karst[7]!;
        if (vv < 0.30) return u < 0.5 ? P.stone[0]! : P.stone[2]!;
        return tone(P.stone, clamp(0.32 + u * 0.34, 0.16, 0.90), x, y, 0.18);
      });
      // cylindrical aged oxblood column with bronze collar bands
      fill(c, px - 5.2, eaveY + 8, px + 5.2, -stepH - 10, (x, y, u) => {
        const ly = c.ly(y + 0.5);
        if (u < 0.12 || u > 0.88) return P.umber[5]!;
        if (Math.abs(ly + stepH + 15) < 2.1 || Math.abs(ly - (eaveY + 14)) < 2.2) {
          return tone(P.bronze, u < 0.45 ? 0.22 : 0.62, x, y, 0.18);
        }
        const lit = u < 0.38 ? 0.44 : u < 0.72 ? 0.66 : 0.86;
        return tone(P.red, clamp(lit + (ly < eaveY + 20 ? 0.12 : 0), 0.30, 0.96), x, y, 0.18);
      });
      // carved curved wooden knee-brace supporting the lintel inward from each pillar
      const bx0 = sgn < 0 ? px + 5 : px - 18;
      const bx1 = sgn < 0 ? px + 18 : px - 5;
      fill(c, bx0, eaveY + 11, bx1, eaveY + 24, (x, y, u, vv) => {
        const uu = sgn < 0 ? u : 1 - u;
        const diag = uu + vv;
        if (diag < 0.66 || diag > 1.12) return 0;
        if (diag < 0.76 || diag > 1.04) return P.umber[5]!;
        return tone(P.timber, diag < 0.90 ? 0.34 : 0.64, x, y, 0.18);
      });
    }
    // dark-lacquer frieze tie beam with antique-gold fillets & jade medallion center plaque
    fill(c, -hw - 6, eaveY + 1, hw + 6, eaveY + 13, (x, y, u, vv) => {
      const lx = c.lx(x + 0.5);
      if (u < 0.015 || u > 0.985 || vv < 0.10 || vv > 0.90) return P.umber[5]!;
      if (vv < 0.24 || vv > 0.76) return tone(P.bronze, vv < 0.5 ? 0.26 : 0.58, x, y, 0.18);
      if (Math.abs(lx) < 12 && vv > 0.26 && vv < 0.74) {
        if (Math.abs(lx) > 10 || vv < 0.34 || vv > 0.66) return P.gold[1]!;
        return tone(P.jade, 0.44, x, y, 0.18);
      }
      return tone(P.lacquer, vv < 0.48 ? 0.42 : 0.72, x, y, 0.18);
    });
    // painted teal-and-bronze dougong bracket clusters seated over both pillar capitals
    for (const sgn of [-1, 1] as const) {
      const px = sgn * (hw - 9);
      fill(c, px - 13, eaveY, px + 13, eaveY + 13, (x, y, u, vv) => {
        const tier = vv < 0.36 ? 0 : vv < 0.70 ? 1 : 2;
        const thw = tier === 0 ? 1.0 : tier === 1 ? 0.76 : 0.54;
        const au = Math.abs(u - 0.5) * 2;
        if (au > thw) return 0;
        if (au > thw - 0.12 || vv < 0.08 || vv > 0.92) return P.umber[5]!;
        if (tier === 0) return tone(P.jade, u < 0.5 ? 0.40 : 0.66, x, y, 0.18);
        if (tier === 1) return tone(P.bronze, u < 0.5 ? 0.24 : 0.60, x, y, 0.18);
        return tone(P.red, u < 0.5 ? 0.50 : 0.78, x, y, 0.18);
      });
    }

    // 3. Sacred twisted straw shimenawa rope (diagonal twist grain!) + 5 crisp zigzag folded white shide streamers
    for (let lx = -hw + 14; lx <= hw - 14; lx += 0.5 / c.d) {
      const u = lx / Math.max(1, hw - 14);
      const sag = (1 - u * u) * 7.5;
      const thick = 2.6 + (1 - u * u) * 2.4;
      for (let o = -thick; o <= thick; o += 0.8) {
        const X = Math.round(c.X(lx)), Y = Math.round(c.Y(eaveY + 14 + sag + o));
        const twist = (((lx + o * 1.4) % 5) + 5) % 5 < 1.3;
        if (Math.abs(o) > thick - 0.8) c.buf.set(X, Y, P.umber[5]!);
        else if (twist) c.buf.set(X, Y, P.umber[4]!);
        else c.buf.set(X, Y, o < -thick * 0.25 ? P.earth[0]! : o < thick * 0.4 ? P.earth[2]! : P.earth[4]!);
      }
    }
    if (!p.live) {
      for (const sx of [-hw * 0.56, -hw * 0.28, 0, hw * 0.28, hw * 0.56]) {
        const u = sx / Math.max(1, hw - 14);
        const sy0 = eaveY + 16 + (1 - u * u) * 7.5;
        fill(c, sx - 3.5, sy0, sx + 3.5, sy0 + 14, (x, y) => {
          const lx = c.lx(x + 0.5) - sx, ly = c.ly(y + 0.5) - sy0;
          const step = Math.floor(ly / 3.4);
          const shift = (step % 2 === 0 ? -1.0 : 1.0);
          if (Math.abs(lx - shift) > 2.2) return 0;
          if (Math.abs(lx - shift) > 1.5 && step % 2 === 1) return P.stone[4]!;
          return step % 2 === 0 ? P.paper[0]! : P.paper[2]!;
        });
      }
    }

    // 4. Sculpted antique-bronze bonsho temple bell with dragon loop, raised rib bands, lotus boss & crimson-gold bell rope
    if (!p.live) {
      const bellTop = eaveY + 10;
      fill(c, -2.5, bellTop, 2.5, bellTop + 7, (x) => (Math.abs(c.lx(x + 0.5)) > 1.4 ? P.umber[5]! : P.bronze[2]!));
      fill(c, -10.5, bellTop + 6, 10.5, bellTop + 25, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5) - (bellTop + 6);
        const t = ly / 19;
        const r = 5.0 + Math.pow(t, 0.78) * 5.0;
        if (Math.abs(lx) > r) return 0;
        if (Math.abs(lx) > r - 1.25 || t > 0.92 || t < 0.08) return P.umber[5]!;
        // lotus striking medallion (tsukiza) & horizontal rib bands
        if (Math.hypot(lx, ly - 13.0) < 2.6) return Math.hypot(lx, ly - 13.0) < 1.2 ? P.gold[1]! : P.umber[4]!;
        const band = Math.abs(t - 0.30) < 0.06 || Math.abs(t - 0.78) < 0.07;
        const vRib = Math.abs(Math.abs(lx) - r * 0.45) < 0.8 && t > 0.16 && t < 0.76;
        const lit = (band ? 0.16 : vRib ? 0.24 : 0.34) + (lx / Math.max(1, r)) * 0.34;
        return tone(P.bronze, clamp(lit, 0.08, 0.90), x, y, 0.18);
      });
      // braided crimson-and-gold bell pull-rope with silk tassel knot
      fill(c, -2.0, bellTop + 24, 2.0, -stepH - 20, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        if (Math.abs(lx) > 1.5) return 0;
        if (Math.abs(ly - (-stepH - 25)) < 2.2) return P.gold[1]!;
        return Math.floor(y / 2) % 2 ? P.red[3]! : P.red[5]!;
      });
    }

    // 5. Left: weathered cedar rest bench; Right: carved stone rainwater basin (or bronze coin bowl)
    fill(c, -hw + 14, -stepH - 18, -10, -stepH - 12, (x, y, u, vv) => (u < 0.05 || u > 0.95 || vv < 0.16 || vv > 0.84 ? P.umber[5]! : tone(P.timber, vv < 0.45 ? 0.24 : 0.56, x, y, 0.20)));
    for (const bx of [-hw + 18, -16]) {
      fill(c, bx - 2.5, -stepH - 12, bx + 2.5, -stepH, (_x, _y, u) => (u < 0.2 || u > 0.8 ? P.umber[5]! : P.timber[4]!));
    }
    const bxR = hw * 0.44;
    if (p.summit) {
      // bronze coin offering bowl on stone pedestal
      fill(c, bxR - 8, -stepH - 18, bxR + 8, -stepH, (x, y, u, vv) => {
        if (vv < 0.35) return Math.hypot((u - 0.5) * 16, (vv - 0.2) * 18) < 7 ? tone(P.bronze, 0.30 + u * 0.35, x, y, 0.20) : 0;
        if (u < 0.18 || u > 0.82) return 0;
        return u < 0.26 || u > 0.74 ? P.karst[7]! : tone(P.stone, 0.38 + u * 0.28, x, y, 0.20);
      });
    } else {
      // carved stone tsukubai rainwater bowl + bamboo ladle resting across its rim
      fill(c, bxR - 11, -stepH - 19, bxR + 11, -stepH, (x, y, u, vv) => {
        const waist = vv > 0.65 ? 0.18 : 0.06;
        if (u < waist || u > 1 - waist) return 0;
        if (u < waist + 0.08 || u > 1 - waist - 0.08 || vv < 0.08) return P.karst[7]!;
        if (vv < 0.22 && u > 0.20 && u < 0.80) return P.jade[1]!; // rainwater surface
        return tone(P.stone, clamp(0.32 + u * 0.34, 0.16, 0.90), x, y, 0.20);
      });
      // slender bamboo ladle across the rainwater bowl
      fill(c, bxR - 14, -stepH - 21, bxR + 10, -stepH - 18.5, (_x, _y, u) => (u < 0.25 ? P.timber[3]! : P.earth[1]!));
    }
    // 5b. Sculpted antique-bronze tripod incense censer (xianglu) resting flush on the shrine dais beside the bowl
    const cxCen = Math.round(hw * 0.16);
    fill(c, cxCen - 7, -stepH - 14, cxCen + 7, -stepH, (x, y, _u, vv) => {
      const lx = c.lx(x + 0.5) - cxCen;
      // three slender tripod feet (bottom 26%)
      if (vv > 0.74) {
        const onLeg = Math.abs(Math.abs(lx) - 3.6) < 1.35 || Math.abs(lx) < 1.1;
        return onLeg ? (lx < 0 ? P.bronze[3]! : P.umber[5]!) : 0;
      }
      // bulbous bronze cauldron belly with two tiny sculpted side loop ears
      const bellyR = vv < 0.22 ? 4.8 : vv < 0.40 ? 4.4 : 5.6 - (vv - 0.40) * 3.2;
      const inEar = vv > 0.14 && vv < 0.44 && Math.abs(Math.abs(lx) - 5.6) < 1.3;
      if (inEar) return Math.abs(lx) > 6.2 ? P.umber[5]! : P.bronze[2]!;
      if (Math.abs(lx) > bellyR) return 0;
      if (Math.abs(lx) > bellyR - 1.15 || vv > 0.68) return P.umber[5]!;
      if (vv < 0.16) return Math.abs(lx) < 3.2 ? P.karst[2]! : P.bronze[1]!; // pale incense ash rim
      return tone(P.bronze, clamp(0.28 + (lx / Math.max(1, bellyR)) * 0.34 + (vv > 0.50 ? 0.18 : 0), 0.10, 0.90), x, y, 0.18);
    });
    // 3 tiny upright crimson-tipped incense sticks rising from the censer ash bed
    for (const [dx, len] of [[-2.0, 6], [0.0, 7.5], [2.0, 5.5]] as const) {
      for (let iy = 0; iy < len; iy += 0.9) {
        const sx = cxCen + dx * (1 + iy * 0.06);
        const sy = -stepH - 14 - iy;
        c.buf.set(Math.round(c.X(sx)), Math.round(c.Y(sy)), iy > len - 1.8 ? P.ember[1]! : P.timber[4]!);
      }
    }

    // 6. Dark timber eave soffit with visible painted rafter ends + sweeping concave glazed emerald-jade shrine roof & bronze lotus finial!
    const eaveHW = hw + 22, ridgeHW = hw * 0.44;
    const rTop = eaveY - roofH - 4;
    // dark wooden soffit & projecting carved rafter tails directly beneath the upturned eaves
    fill(c, -eaveHW + 4, eaveY - 4, eaveHW - 4, eaveY + 4, (x, _y, _u, vv) => {
      if (vv > 0.76) return P.pine[5]!;
      const lx = c.lx(x + 0.5);
      const raf = (((lx + 200) % 6.5) + 6.5) % 6.5;
      return raf < 2.2 ? (vv < 0.48 ? P.bronze[2]! : P.timber[3]!) : P.umber[5]!;
    });
    fill(c, -eaveHW - 10, rTop - 20, eaveHW + 10, eaveY + 5, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const ax = Math.abs(lx);
      // central gleaming bronze-and-gold lotus jewel finial atop the shrine ridge
      if (ly < rTop && ly >= rTop - 17 && ax < 6.5) {
        const ft = (rTop - ly) / 17;
        const fr = ft < 0.24 ? 5.0 : ft < 0.66 ? 4.2 * Math.sin(((ft - 0.24) / 0.42) * Math.PI) + 1.5 : (1 - ft) * 4.8;
        if (ax <= fr) return ax > fr - 1.15 ? P.umber[5]! : tone(P.gold, clamp(0.16 + (lx / Math.max(1, fr)) * 0.36, 0.05, 0.85), x, y, 0.16);
      }
      if (ax > eaveHW + 8) return 0;
      const u = clamp((ax - ridgeHW) / Math.max(1, eaveHW - ridgeHW), 0, 1);
      const tipLift = ax > ridgeHW ? Math.pow(u, 2.1) * 14 : 0;
      const slopeTop = ax <= ridgeHW ? rTop : rTop + Math.pow(u, 0.84) * (roofH - 3) - tipLift * 0.46;
      const eaveBot = eaveY + 3 - tipLift;
      if (ly < slopeTop || ly > eaveBot) return 0;
      // sculpted bronze ridge beam & dragon-tail ridge finials
      if (ly < slopeTop + 4.0 && ax <= ridgeHW + 3) {
        if (ly < slopeTop + 1.5) return P.gold[1]!;
        return ax > ridgeHW - 3 ? P.bronze[1]! : P.pine[5]!;
      }
      // gilded bronze corner eave tip ornament
      if (ax > eaveHW + 2.5 && ly < eaveBot - 0.8) return P.bronze[2]!;
      if (ly > eaveBot - 1.6 || ax > eaveHW + 6.0 || ly < slopeTop + 1.2) return P.pine[5]!;
      const colPos = (((lx + 300) % 5.0) + 5.0) % 5.0 / 5.0;
      const isGroove = colPos < 0.22, isHl = colPos > 0.44 && colPos < 0.68;
      const isStep = (((ly - rTop) % 7.0) + 7.0) % 7.0 > 5.8;
      const sun = clamp(lx / Math.max(1, eaveHW), -1, 1) * 0.16;
      const vDepth = clamp((ly - rTop) / Math.max(1, roofH + 4), 0, 1);
      return tone(P.jade, clamp(0.32 + vDepth * 0.22 + sun + (isGroove ? 0.36 : isHl ? -0.15 : 0) + (isStep ? 0.18 : 0), 0.12, 0.94), x, y, 0.18);
    });
  },
});

// ---------------------------------------------------------------------------
// Live Animated World Accents (Round 25 P4): Tsuji Gallery Lanterns/Banners & Shrine/Peak Wind Life
// ---------------------------------------------------------------------------

export interface TsujiCanopyLifeP {
  /** Gallery width & height, matching `canopy`; anchor at west end on walk line. */
  w: number;
  h: number;
  cols?: number[];
  /** Vertical offset below `-p.h` where cords & banners attach (default 38 for Tsuji; 18 for East Pavilion `deck` canopy). */
  yOff?: number;
  /** Skip vertical column banners (e.g. lower tiers of East Pavilion carry swaying lanterns only). */
  noBanners?: boolean;
  frame?: number;
}

/**
 * Live 8-frame swaying crimson & paper gallery lanterns (with fluttering crimson tassels & warm flicker)
 * and billowing imperial crimson-and-gold silk vertical banners suspended along Tsuji's arcade & East Pavilion!
 */
export const tsujiCanopyLife = definePainter<TsujiCanopyLifeP>("tsuji.canopy.life", {
  bounds(p) {
    const yOff = p.yOff ?? 38;
    return [-16, -p.h + yOff - 16, p.w + 16, -p.h + yOff + 98];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const phase = (f / 8) * Math.PI * 2;
    const eaveY = -p.h + (p.yOff ?? 38);
    const cols: number[] = p.cols && p.cols.length >= 2 ? p.cols : (() => {
      const out: number[] = [];
      const n = Math.max(1, Math.round(p.w / 168));
      for (let i = 0; i <= n; i++) out.push((i / n) * p.w);
      return out;
    })();
    for (let i = 0; i + 1 < cols.length; i++) {
      const c0 = cols[i]!, c1 = cols[i + 1]!;
      const mid = (c0 + c1) * 0.5;
      const swing = Math.sin(phase + i * 1.15);
      const flick = 0.06 * Math.cos(phase * 2 + i * 1.9);
      // 1. Live swaying sculpted lantern centered in each gallery bay
      const lx0 = mid + swing * 3.8;
      const cordLen = 18;
      for (let s = 0; s <= cordLen; s++) {
        const ct = s / cordLen;
        c.buf.set(Math.round(c.X(mid + (lx0 - mid) * ct)), Math.round(c.Y(eaveY + s)), P.ink[0]!);
      }
      const isCrimson = i % 2 === 0;
      const rx = 10, ry = 12, cy = eaveY + cordLen + ry;
      fill(c, lx0 - rx - 1, cy - ry - 1, lx0 + rx + 1, cy + ry + 1, (x, y) => {
        const du = (c.lx(x + 0.5) - lx0) / rx, dv = (c.ly(y + 0.5) - cy) / ry;
        const d2 = du * du + dv * dv;
        if (d2 > 1) return 0;
        if (d2 > 0.80) return P.umber[5]!;
        if (Math.abs(dv) > 0.76) return dv < 0 ? P.bronze[2]! : P.lacquer[3]!;
        const ribU = du / Math.max(0.25, Math.sqrt(1 - dv * dv));
        if (Math.abs(Math.abs(ribU) - 0.42) < 0.08) return isCrimson ? P.umber[4]! : P.earth[3]!;
        const core = Math.hypot((du + 0.14) * 1.15, dv);
        if (isCrimson) {
          if (core < 0.36 + flick) return tone(P.ember, clamp(core * 2.0 - flick, 0.06, 0.90), x, y, 0.20);
          return tone(P.red, clamp(0.42 + (du + 0.22) * 0.34 + Math.abs(dv) * 0.20 - flick, 0.28, 0.94), x, y, 0.20);
        }
        return tone(P.paper, clamp(0.22 + (du + 0.22) * 0.28 + Math.abs(dv) * 0.22 - flick, 0.08, 0.84), x, y, 0.20);
      });
      // fluttering crimson silk tassel
      fill(c, lx0 - 5, cy + ry, lx0 + 5, cy + ry + 12, (x, y) => {
        const vv = clamp((c.ly(y + 0.5) - (cy + ry)) / 12, 0, 1);
        const tx = lx0 + swing * 3.0 * vv + Math.sin(phase + vv * 3.5 + i) * 1.0 * vv;
        const dx = c.lx(x + 0.5) - tx;
        if (vv < 0.20) return Math.abs(dx) < 1.4 ? P.bronze[2]! : 0;
        if (Math.abs(dx) > 1.1 + vv * 1.2) return 0;
        return tone(P.red, dx < 0 ? 0.58 : 0.88, x, y, 0.20);
      });

      // 2. Live billowing crimson-and-gold silk vertical banners flanking every column bracket
      if (!p.noBanners) for (const [bx, sgn] of [[c0 + 18, 1], [c1 - 18, -1]] as const) {
        if (c1 - c0 < 150 && sgn < 0) continue;
        const bLen = 46;
        const bPh = phase + i * 0.9 + (sgn > 0 ? 0 : 1.7);
        fill(c, bx - 10, eaveY + 4, bx + 14, eaveY + 4 + bLen, (x, y) => {
          const ly = c.ly(y + 0.5) - (eaveY + 4);
          const vv = clamp(ly / bLen, 0, 1);
          const wave = Math.sin(vv * 4.5 - bPh) * 3.6 * vv + Math.sin(bPh) * 1.8 * vv;
          const dx = c.lx(x + 0.5) - (bx + wave);
          const hw = 4.6 - vv * 0.6;
          if (Math.abs(dx) > hw) return 0;
          // swallowtail notch at bottom tip
          if (vv > 0.84 && Math.abs(dx) < (vv - 0.84) * 24) return 0;
          if (Math.abs(dx) > hw - 1.1 || vv < 0.08) return P.gold[1]!;
          if (vv > 0.24 && vv < 0.66 && Math.abs(dx) < 1.2 && Math.floor(ly / 5) % 2 === 0) return P.gold[0]!;
          const fold = Math.cos(vv * 4.5 - bPh) * 0.14;
          return tone(i % 3 === 1 ? P.jade : P.red, clamp(0.42 + (dx / hw) * 0.22 + fold, 0.24, 0.92), x, y, 0.18);
        });
      }
    }
  },
});

export interface TsujiShrineLifeP {
  /** Shrine height above walk line (matching `tsuji.shrine`), px; anchor at bottom center. */
  h: number;
  /** Optional shrine width (defaults to 140 on Peak summit, 164 on Tsuji crossroads). */
  w?: number;
  summit?: boolean;
  frame?: number;
}

/**
 * Live 8-frame animated shrine accents: gently swaying antique-bronze bonsho temple bell & braided
 * crimson-gold pull-rope/tassel, delicate rising incense smoke wisps from the shrine's bronze censer,
 * plus on The Peak all 3 vividly billowing crimson-and-gold prayer banners!
 */
export const tsujiShrineLife = definePainter<TsujiShrineLifeP>("tsuji.shrine.life", {
  bounds(p) {
    const hw = (p.w ?? (p.summit ? 140 : 164)) / 2;
    if (p.summit) return [-hw + 6, -p.h, 760, -8];
    return [-hw + 6, -p.h, hw - 6, -8];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const phase = (f / 8) * Math.PI * 2;
    const stepH = 11;
    const hw = (p.w ?? (p.summit ? 140 : 164)) / 2;
    const roofH = Math.round(p.h * 0.32);
    const eaveY = -p.h + roofH;

    // 0. Live alpine-wind fluttering zigzag folded white shide streamers along the shimenawa rope (Round 38 P18, zero doubles!)
    const shideXs = [-hw * 0.56, -hw * 0.28, 0, hw * 0.28, hw * 0.56];
    const shideAmp = p.summit ? 2.5 : 1.55;
    shideXs.forEach((sx, si) => {
      const u = sx / Math.max(1, hw - 14);
      const sy0 = eaveY + 16 + (1 - u * u) * 7.5;
      const sPh = phase - si * 0.72;
      fill(c, sx - 6.5, sy0, sx + 7.5, sy0 + 15, (x, y) => {
        const ly = c.ly(y + 0.5) - sy0;
        if (ly < 0 || ly > 14.2) return 0;
        const vt = ly / 14.2;
        const wind = (Math.sin(sPh - vt * 1.4) * shideAmp + (p.summit ? 1.1 : 0.3)) * vt;
        const lx = c.lx(x + 0.5) - (sx + wind);
        const step = Math.floor(ly / 3.4);
        const shift = step % 2 === 0 ? -1.0 : 1.0;
        if (Math.abs(lx - shift) > 2.2) return 0;
        if (Math.abs(lx - shift) > 1.5 && step % 2 === 1) return P.stone[4]!;
        return step % 2 === 0 ? P.paper[0]! : P.paper[2]!;
      });
    });

    // 1. Rigid-body alpine-wind pendulum swing on the antique-bronze bonsho temple bell & knotted crimson strike-cord + tassel
    const bellTop = eaveY + 10;
    const ang = Math.sin(phase) * (p.summit ? 0.148 : 0.108) + (p.summit ? 0.025 : 0);
    const cosA = Math.cos(ang), sinA = Math.sin(ang);
    const glintShift = Math.sin(phase) * 0.12;
    // Swinging bronze dragon loop shackle & tilted cast-bronze bonsho bell body
    fill(c, -17, bellTop - 1, 17, bellTop + 28, (x, y) => {
      const wx = c.lx(x + 0.5);
      const wy = c.ly(y + 0.5) - bellTop;
      // Rotate world point by -ang around pivot (0, bellTop) into bell-local space
      const blx = wx * cosA - wy * sinA;
      const bly = wx * sinA + wy * cosA;
      // Top bronze dragon loop hanger (0..6.5)
      if (bly >= 0 && bly < 6.5) {
        if (Math.abs(blx) > 2.5) return 0;
        return Math.abs(blx) > 1.4 ? P.umber[5]! : P.bronze[2]!;
      }
      // Flaring bonsho bell body (bly 6..25.5)
      const ly = bly - 6;
      if (ly < 0 || ly > 19.5) return 0;
      const t = clamp(ly / 19.5, 0, 1);
      const r = 5.0 + Math.pow(t, 0.78) * 5.4;
      if (Math.abs(blx) > r) return 0;
      if (Math.abs(blx) > r - 1.25 || t > 0.91 || t < 0.08) return P.umber[5]!;
      // Raised golden lotus striking boss (tsukiza)
      const bossD = Math.hypot(blx, ly - 13.0);
      if (bossD < 2.7) return bossD < 1.25 ? P.gold[0]! : P.umber[4]!;
      // Horizontal relief bands & vertical ribs with shifting specular catch as bell tilts
      const band = Math.abs(t - 0.30) < 0.06 || Math.abs(t - 0.78) < 0.07;
      const vRib = Math.abs(Math.abs(blx) - r * 0.45) < 0.8 && t > 0.16 && t < 0.76;
      const uBell = blx / Math.max(1, r);
      if (t > 0.14 && t < 0.84 && Math.abs(uBell - (-0.36 + glintShift)) < 0.12) return P.gold[1]!;
      const lit = (band ? 0.16 : vRib ? 0.24 : 0.34) + uBell * 0.34 - glintShift * 0.4;
      return tone(P.bronze, clamp(lit, 0.08, 0.90), x, y, 0.18);
    });
    // Fluid knotted crimson-and-gold strike-cord & plush swinging crimson silk tassel hanging from tilted bell mouth
    const mouthX = sinA * 24.5;
    const ropeY0 = bellTop + cosA * 24.0;
    const knotY = -stepH - 26;
    const ropeY1 = -stepH - 14;
    const ropeAmp = p.summit ? 4.4 : 2.9;
    fill(c, -16, ropeY0 - 2, 16, ropeY1 + 2, (x, y) => {
      const ly = c.ly(y + 0.5);
      if (ly < ropeY0 || ly > ropeY1) return 0;
      const rt = clamp((ly - ropeY0) / Math.max(1, ropeY1 - ropeY0), 0, 1);
      const rx = mouthX * (1 - rt * 0.18) + Math.sin(phase - rt * 2.3) * ropeAmp * rt + (p.summit ? 1.5 : 0.4) * rt;
      const lx = c.lx(x + 0.5) - rx;
      // Sculpted antique-gold woven ring knot above the tassel
      if (Math.abs(ly - knotY) < 2.6) {
        if (Math.abs(lx) > 2.5) return 0;
        if (Math.abs(lx) > 1.8) return P.umber[5]!;
        return lx < 0.2 ? P.gold[0]! : P.gold[2]!;
      }
      // Flared swinging crimson silk tassel below the gold knot
      if (ly > knotY + 2.4) {
        const tf = clamp((ly - (knotY + 2.4)) / Math.max(1, ropeY1 - (knotY + 2.4)), 0, 1);
        const halfW = 1.6 + tf * 1.1;
        if (Math.abs(lx) > halfW) return 0;
        if (tf > 0.78 && Math.abs(Math.sin(lx * 3.8)) < 0.28) return 0; // feathered tassel fringe tips
        return lx < -0.5 ? P.red[1]! : lx < 0.6 ? P.red[2]! : P.red[4]!;
      }
      // Braided crimson & gold-flecked bell strike-cord
      if (Math.abs(lx) > 1.65) return 0;
      const braid = Math.floor((ly + lx * 0.7) / 2.2) % 3;
      return braid === 0 ? P.red[2]! : braid === 1 ? P.red[4]! : P.lacquer[3]!;
    });

    // 1b. Delicate rising incense smoke wisps curling gently up from the bronze censer (Round 28 P8)
    const cxCen = Math.round(hw * 0.16);
    const tipY = -stepH - 21;
    const smokeH = 56;
    const breeze = p.summit ? 1.55 : 0.95; // alpine summit breeze leans the curl slightly further east
    // subtle breathing warm ember glow on the 3 incense tips
    const glowHot = Math.sin(phase * 2) > 0;
    for (const [dx, dy] of [[-2.4, 1.5], [0, 0], [2.4, 2.0]] as const) {
      c.buf.set(Math.round(c.X(cxCen + dx)), Math.round(c.Y(tipY + dy)), glowHot ? P.ember[0]! : P.ember[1]!);
    }
    // Two slender intertwined rising incense curls that scroll smoothly upward across the 8-frame loop
    for (let strand = 0; strand < 2; strand++) {
      const sOff = strand === 0 ? -1.4 : 1.5;
      const sPh = phase + strand * Math.PI;
      const maxH = strand === 0 ? smokeH : smokeH * 0.78;
      for (let dy = 2; dy <= maxH; dy += 0.85) {
        const t = dy / maxH; // 0 at stick tip .. 1 near eaves
        const drift = t * t * 9.5 * breeze;
        const curl = Math.sin(t * 7.6 - sPh) * (1.5 + t * 3.6) + Math.cos(t * 3.8 - sPh * 0.5) * (t * 1.4);
        const sx = cxCen + sOff * (1 - t * 0.4) + drift + curl;
        const sy = tipY - dy;
        // Organic gossamer breakup near the top so the wisp dissolves gracefully into mountain air
        const breakWave = Math.sin(dy * 0.65 - sPh * 1.5 + strand * 2.1);
        if (t > 0.72 && breakWave < (t - 0.72) * 2.6) continue;
        if (t > 0.46 && ((Math.floor(dy + f + strand) % 3) === 0 && breakWave < -0.35)) continue;
        const X = Math.round(c.X(sx));
        const Y = Math.round(c.Y(sy));
        const col = t < 0.28 ? P.paper[0]! : t < 0.62 ? P.paper[2]! : P.karst[2]!;
        c.buf.set(X, Y, col);
        // Subtle 2px ribbon curl width at mid-height inflection crests
        if (t > 0.16 && t < 0.66 && Math.abs(Math.cos(t * 7.6 - sPh)) < 0.42) {
          c.buf.set(X + 1, Y, t < 0.42 ? P.paper[2]! : P.karst[2]!);
        }
      }
    }

    // 2. Peak Summit: 3 vividly billowing alpine crimson-and-gold prayer banners rippling in the mountain gale!
    if (p.summit) {
      const poles: [number, number, number, boolean][] = [
        [140, 64, 34, false],
        [285, 118, 56, true],
        [682, 104, 48, true],
      ];
      for (const [pi, [kx, poleH, bannerLen, bigBanner]] of poles.entries()) {
        const bH = bigBanner ? 24 : 13;
        const bPh = phase + pi * 1.6;
        fill(c, kx + 4, -poleH + 3, kx + 4 + bannerLen, -poleH + 13 + bH, (x, y, u) => {
          const ly = c.ly(y + 0.5) - (-poleH + 8);
          const vv = ly / bH;
          const wave = Math.sin(u * 5.8 - bPh) * (0.20 + u * 0.14);
          const vy = vv + wave;
          const taper = bigBanner ? u * 0.16 : u * 0.24;
          if (vy < 0.12 + taper || vy > 0.88 - taper) return 0;
          if (u > 0.82 && Math.abs(vy - 0.5) < (u - 0.82) * 1.4) return 0;
          if (u > 0.78 || vy < 0.20 + taper || vy > 0.80 - taper) return P.gold[1]!;
          if (bigBanner && Math.abs(vy - 0.5) < 0.11 && u > 0.14 && u < 0.72) return P.gold[2]!;
          const fold = Math.cos(u * 5.8 - bPh) * 0.14;
          return tone(P.red, clamp(0.36 + u * 0.26 + vy * 0.14 + fold, 0.22, 0.90), x, y, 0.20);
        });
      }
    }
  },
});

// ---------------------------------------------------------------------------
// Live Breathing Shoji Window & Tea-House Candlelight (Round 31 P11):
// Tsuji street inns, Yuemen night-market stall transoms & Yuemen vaulted dome tea-house windows!
// ---------------------------------------------------------------------------

/**
 * What stands inside a Tsuji inn's lit doorway (critic r7 #9: "the stall doors are still large empty orange panels"
 * beside Hoai Pho's busy shopfronts): a slatted counter on the window side, two shelves of jars, boxes and bottles on
 * the back wall, and a paper lantern hanging on the open side. Dark silhouettes with a warm rim against the glow, 0
 * where the glow shows. `dx` px across the doorway from its left jamb, `dy` px up from the step, `dw` and `dh` its
 * width and height; `key` varies the goods per inn (the anchor's x, shared by the plate and its live glow); `lamp`
 * 0..1 the lantern's flame.
 */
function innDoorway(dx: number, dy: number, dw: number, dh: number, v: number, key: number, lamp: number): number {
  const x = Math.floor(dx), y = Math.floor(dy);
  const xl = Math.ceil(dw * 0.06), xr = Math.floor(dw * 0.94) - 1; // the inner jambs' first and last open columns
  const counterLeft = v !== 1; // the window bay is left of the door, except in variant 1
  const lampX = Math.round(dw * (counterLeft ? 0.76 : 0.24));
  // the hanging lantern: a red paper body 7 px wide on a cord from the lintel, its core brightening with the flame
  const LB = 67, LT = 75;
  if (Math.abs(x - lampX) <= 3 && y >= LB && y <= LT) {
    const ax = Math.abs(x - lampX);
    if (y === LB || y === LT) return ax <= 1 ? P.umber[5]! : 0;
    if (y === LB + 1 || y === LT - 1) return ax <= 2 ? (ax === 2 ? P.red[4]! : P.red[3]!) : 0;
    if (ax === 3) return P.red[4]!;
    if (ax === 2) return P.red[3]!;
    return y > LB + 2 && y < LT - 2 && ax === 0 ? (lamp > 0.6 ? P.ember[1]! : P.red[0]!) : lamp > 0.6 ? P.red[1]! : P.red[2]!;
  }
  if (x === lampX && y > LT && y < dh) return P.umber[5]!; // hung from the lintel, behind the noren
  if (x === lampX && (y === LB - 1 || y === LB - 2)) return P.red[4]!; // its tassel
  // the counter: lit top edge, a dark lip, a front of 3 px slats between dark gaps
  const TOP = 22;
  const c0 = counterLeft ? xl : Math.round(dw * 0.42), c1 = counterLeft ? Math.round(dw * 0.58) : xr;
  if (x >= c0 && x <= c1 && y <= TOP) {
    if (y === TOP) return P.timber[2]!;
    if (y === TOP - 1) return P.umber[2]!;
    if (y === TOP - 2) return P.umber[5]!;
    if (x === c0 || x === c1) return P.umber[5]!;
    if ((x - c0) % 4 === 0) return P.umber[5]!;
    return y < 2 ? P.umber[4]! : (x - c0) % 4 === 1 ? P.umber[2]! : P.umber[3]!;
  }
  // a teapot and a cup on the counter
  const tp = Math.round((c0 + c1) / 2) + (counterLeft ? -4 : 4);
  if (y > TOP && y <= TOP + 5) {
    const r = y - TOP;
    const half = r === 1 || r === 4 ? 2 : r === 5 ? 0 : 3;
    if (Math.abs(x - tp) <= half && r <= 4) return x - tp === (counterLeft ? 2 : -2) && r <= 3 && r >= 2 ? P.ember[3]! : P.umber[3]!;
    if (r === 5 && Math.abs(x - tp) <= 1) return P.umber[4]!; // the lid's knob
    if (r === 3 && x - tp === (counterLeft ? 4 : -4)) return P.umber[3]!; // the spout
    if (r <= 2 && x === tp + (counterLeft ? 8 : -8)) return P.umber[2]!; // a cup
    if (r <= 2 && x === tp + (counterLeft ? 9 : -9)) return P.umber[3]!;
  }
  // two shelves across the back wall, each a dark plank with a shadow under it, laden with goods
  for (const s of [40, 57]) {
    if (x < xl || x > xr) break;
    if (y === s) return P.umber[3]!;
    if (y === s - 1) return P.ember[4]!;
    if (y <= s || y > s + 8) continue;
    let gx = xl + 1 + Math.floor(hash(s, key, 3) * 3), k = 0;
    while (gx <= xr - 1 && k < 24) {
      const t = hash(k, s, key);
      const bottle = t > 0.8;
      const w = bottle ? 2 : 3 + Math.floor(hash(k, s, key + 1) * 4);
      if (gx + w - 1 > xr - 1) break;
      if (x >= gx && x < gx + w && t > 0.18) {
        const r = y - s - 1, i = x - gx; // row up from the plank, column across the item
        const warm = counterLeft ? i === w - 1 : i === 0; // the side facing the lantern
        if (bottle) {
          const hgt = 6 + Math.floor(hash(k, s, key + 2) * 2);
          if (r >= hgt || (r >= hgt - 2 && i === 1)) return 0;
          return warm && r < hgt - 2 ? P.jade[5]! : P.jade[7]!;
        }
        if (t < 0.52) {
          // a jar: a narrow foot, a full belly, a shoulder and a short neck
          const hgt = Math.min(8, w + 2);
          const inset = r === 0 ? 1 : r === hgt - 2 ? 1 : r === hgt - 1 ? Math.max(1, Math.floor((w - 1) / 2)) : 0;
          if (r >= hgt || i < inset || i > w - 1 - inset) return 0;
          if (r === hgt - 1) return P.umber[4]!;
          const glaze = hash(k, s, key + 4) < 0.3 ? P.red : P.umber;
          return warm && r > 0 ? (glaze === P.red ? P.red[3]! : P.ember[4]!) : glaze === P.red ? P.red[5]! : P.umber[2]!;
        }
        // a box: lid, body, a dark seam under the lid
        const hgt = 3 + Math.floor(hash(k, s, key + 3) * 3);
        if (r >= hgt) return 0;
        if (r === hgt - 1) return P.timber[4]!;
        if (r === hgt - 2) return P.umber[5]!;
        return warm ? P.timber[4]! : P.umber[3]!;
      }
      gx += w + 1 + Math.floor(hash(k, s, key + 5) * 2);
      k++;
    }
  }
  return 0;
}

export interface TsujiShojiGlowP {
  /** Building width & height above walk line (matching `tsuji.house`), px; anchor at bottom center. */
  w: number;
  h: number;
  variant?: number;
  phase?: number;
  frame?: number;
}

/**
 * Live 8-frame warm breathing interior candlelight strictly inside `tsuji.house`'s glowing shoji
 * lattice window & lower lantern-lit open doorway + gentle breeze-rippling split doorway noren
 * curtains (preserving every dark cedar muntin bar & roof overhang shadow, zero ghost doubles!) (Round 31 P11 + Round 36 P16).
 */
export const tsujiShojiGlow = definePainter<TsujiShojiGlowP>("tsuji.shojiglow", {
  bounds(p) {
    const hw = p.w / 2;
    const stepH = 12;
    const roofH = Math.round(p.h * 0.29);
    const bodyH = p.h - roofH - stepH;
    const eaveY = -stepH - bodyH;
    return [-hw + 8, eaveY + Math.floor(bodyH * 0.14), hw - 8, -stepH + 1];
  },
  paint(c, p) {
    const v = (p.variant ?? 0) % 4;
    const f = (p.frame ?? 0) % 8;
    const ph = ((f / 8) + (p.phase ?? 0)) * Math.PI * 2;
    const pulse = 0.5 + 0.5 * Math.sin(ph) + 0.18 * Math.cos(ph * 2 + 0.9);
    const sway = Math.sin(ph) * 0.055;
    const hw = p.w / 2;
    const stepH = 12;
    const roofH = Math.round(p.h * 0.29);
    const bodyH = p.h - roofH - stepH;
    const eaveY = -stepH - bodyH;
    const postW = 10;
    const norenRamp = v === 1 ? P.red : v === 2 ? P.jade : P.dusk;
    const doorHW = Math.max(26, Math.round(p.w * 0.135));
    const doorCx = v === 1 ? -hw + postW + 10 + doorHW : hw - postW - 10 - doorHW;
    const midX = v === 1 ? doorCx + doorHW + 9 : doorCx - doorHW - 9;

    fill(c, -hw + postW, eaveY + Math.floor(bodyH * 0.155), hw - postW, -stepH, (x, y, u) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const vv = (ly - eaveY) / Math.max(1, bodyH);
      const inMid = v === 3
        ? Math.abs(Math.abs(lx) - hw * 0.46) < 4.5
        : p.w >= 170 && Math.abs(lx - midX) < 4.5;
      if (inMid) return 0;

      // 1. Glowing shoji lattice window bay (strictly skipping dark wooden muntins & window frame!)
      const inWinBay = v === 1 ? lx > midX + 5 : v === 3 ? Math.abs(lx) > hw * 0.46 + 5 : lx < midX - 5;
      if (inWinBay && vv > 0.20 && vv < 0.62) {
        const we = Math.min(vv - 0.20, 0.62 - vv);
        if (we < 0.03) return 0;
        const gx = (((lx + 300) % 12) + 12) % 12;
        const gy = (((ly - eaveY) % 11) + 11) % 11;
        if (gx < 1.9 || gy < 1.7) return 0;
        const distGlow = Math.hypot((u - (0.5 + sway)) * 1.1, (vv - (0.48 - pulse * 0.03)) * 2.2);
        const eaveShadow = vv < 0.30 ? 0.26 * (1 - (vv - 0.18) / 0.12) : 0;
        const lit = clamp(0.16 - pulse * 0.11 + distGlow * 0.58 + eaveShadow, 0.02, 0.90);
        if (lit < 0.07 && pulse > 0.58) return P.paper[0]!;
        return tone(P.ember, lit, x, y, 0.22);
      }

      // 2. Open inn doorway: live breeze-rippling split dyed noren curtain (vv 0.16..0.44) + warm breathing hearth doorway!
      if (v !== 3 && Math.abs(lx - doorCx) < doorHW && vv > 0.16) {
        const du = (lx - (doorCx - doorHW)) / (doorHW * 2);
        if (du < 0.06 || du > 0.94) return 0;
        if (vv < 0.455) {
          const bend = clamp((vv - 0.185) / 0.24, 0, 1);
          const flapL = Math.sin(ph + 0.3) * 0.048 * bend;
          const flapR = Math.sin(ph + 1.55) * 0.056 * bend;
          const slitCx = 0.5 + (flapL + flapR) * 0.45;
          const side = du < slitCx ? -1 : 1;
          const sideFlap = side < 0 ? flapL : flapR;
          const slitHalf = vv > 0.21 ? (0.016 + 0.032 * bend + Math.abs(flapR - flapL) * 0.34 * bend + (Math.sin(ph - vv * 8) * 0.5 + 0.5) * 0.012 * bend) : 0;
          const hemV = 0.42 + Math.sin(ph + side * 1.35 + du * 5.2) * 0.024 * bend - Math.abs(sideFlap) * 0.22;
          const inCurtain = vv < hemV && Math.abs(du - slitCx) >= slitHalf;
          if (inCurtain) {
            // Subtle dark bottom hem edge & shifting circular white crest moving with each split panel
            if (hemV - vv < 0.014) return P.umber[5]!;
            const uCloth = du - sideFlap * 0.85;
            const crestD = Math.hypot((uCloth - 0.5) * (doorHW * 2), (vv - 0.29) * bodyH);
            if (Math.abs(crestD - 7.0) < 1.3 && Math.abs(du - slitCx) > slitHalf + 0.025) return P.paper[1]!;
            const fold = Math.sin(uCloth * 18 - ph * 1.2 + side * 0.7) * (0.06 + 0.05 * bend);
            const nBase = v === 1 ? 0.54 : v === 2 ? 0.44 : 0.46;
            const eaveDrop = vv < 0.26 ? 0.24 * (1 - (vv - 0.16) / 0.10) : 0;
            return tone(norenRamp, clamp(nBase + uCloth * 0.20 + eaveDrop + fold, 0.22, 0.94), x, y, 0.20);
          }
        }
        // Warm breathing lantern-lit open inn doorway visible below hem & peeking through the parting center slit!
        const inn = innDoorway(lx - (doorCx - doorHW), -stepH - ly, doorHW * 2, bodyH * 0.84, v, Math.round(c.ax / c.d), pulse);
        if (inn) return inn;
        const glow = clamp(0.30 - pulse * 0.12 + Math.abs(du - (0.5 + sway * 1.3)) * 0.62 + (1 - vv) * 0.34, 0.08, 0.90);
        return tone(P.ember, glow, x, y, 0.24);
      }
      return 0;
    });
  },
});

export interface YuemenShojiGlowP {
  /** Stall body width, height & curved-ring relative coords (matching `yuemen.stall`). */
  w: number;
  h: number;
  rx: number;
  ry: number;
  r: number;
  variant?: number;
  phase?: number;
  frame?: number;
}

/**
 * Live 8-frame warm breathing candlelight inside `yuemen.stall`'s exposed upper shoji lattice transom
 * directly below the rolled daytime awning, plus the stall's live swaying & warm-flickering sculpted
 * corner eave lantern with fluttering gold-collared crimson silk tassel (paired with `noLanterns: true`
 * on `yuemen.stall` for zero ghost doubles).
 */
export const yuemenShojiGlow = definePainter<YuemenShojiGlowP>("yuemen.shojiglow", {
  bounds(p) {
    const hw = p.w / 2;
    const gAt = (lx: number): number => p.ry - Math.sqrt(Math.max(0, p.r * p.r - (lx - p.rx) * (lx - p.rx)));
    const floorY = Math.min(-4, Math.min(gAt(-hw), gAt(hw)) + 4);
    const bodyH = Math.round(p.h * 0.66);
    const eaveY = floorY - bodyH;
    return [-hw - 12, eaveY + 4, hw + 12, eaveY + Math.max(40, Math.ceil(bodyH * 0.38) + 2)];
  },
  paint(c, p) {
    const v = (p.variant ?? 0) % 4;
    const f = (p.frame ?? 0) % 8;
    const ph = ((f / 8) + (p.phase ?? 0)) * Math.PI * 2;
    const pulse = 0.5 + 0.5 * Math.sin(ph) + 0.16 * Math.cos(ph * 2 + 1.2);
    const sway = Math.sin(ph) * 0.06;
    const hw = p.w / 2;
    const gAt = (lx: number): number => p.ry - Math.sqrt(Math.max(0, p.r * p.r - (lx - p.rx) * (lx - p.rx)));
    const floorY = Math.min(-4, Math.min(gAt(-hw), gAt(hw)) + 4);
    const bodyH = Math.round(p.h * 0.66);
    const eaveY = floorY - bodyH;
    const postW = 9;
    const awnY1 = eaveY + 21;

    // 1. Warm breathing shoji lattice transom candlelight
    fill(c, -hw + postW, awnY1 + 1, hw - postW, eaveY + Math.floor(bodyH * 0.36), (x, y, u) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const hasMidPost = p.w >= 162 && Math.abs(lx - hw * 0.12) < 4;
      if (hasMidPost) return 0;
      const gx = (((lx + 40) % 10) + 10) % 10;
      const gy = (((ly - eaveY) % 9) + 9) % 9;
      if (gx < 1.8 || gy < 1.6) return 0;
      const center = Math.abs(u - (0.5 + sway));
      const lit = clamp(0.18 - pulse * 0.12 + center * 0.52 + (ly < awnY1 + 5 ? 0.18 : 0), 0.04, 0.86);
      if (v % 2 === 0 && lit < 0.14 && pulse > 0.55) return P.paper[0]!;
      return tone(P.ember, lit, x, y, 0.22);
    });

    // 2. Live swaying & warm-flickering sculpted corner eave lantern + fluttering silk tassel
    const lanSide = v % 2 === 0 ? 1 : -1;
    const lanAx = lanSide * (hw - 4);
    const lanY0 = eaveY + 6;
    const swing = Math.sin(ph) * 2.1 + Math.sin(ph * 2 + 0.8) * 0.45;
    const flick = clamp(0.5 + 0.5 * Math.sin(ph + 0.7) + 0.14 * Math.cos(ph * 2 - 0.5), 0, 1);
    const lanCx = lanAx + swing;
    const lanCy = lanY0 + 13.5;

    // Bracket hook & swinging dark cord (density-safe via fill)
    fill(c, Math.min(lanAx, lanCx) - 2, lanY0, Math.max(lanAx, lanCx) + 2, lanY0 + 7, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const frac = clamp((ly - lanY0) / 7, 0, 1);
      const cx = lanAx + swing * frac * 0.82;
      if (Math.abs(lx - cx) <= 0.75) return P.ink[0]!;
      if (ly < lanY0 + 2 && lx >= cx - 1.8 && lx <= cx + 0.8) return P.umber[5]!;
      return 0;
    });

    // Sculpted paper/crimson lantern body with warm inner flicker & dark lacquer caps
    fill(c, lanCx - 7, lanY0 + 5, lanCx + 7, lanY0 + 22, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const dx = (lx - lanCx) / 5.6;
      const dy = (ly - lanCy) / 7.3;
      const d2 = dx * dx + dy * dy;
      if (d2 > 1) return 0;
      if (Math.abs(dy) > 0.74) return Math.abs(dx) < 0.52 ? P.lacquer[2]! : P.lacquer[4]!;
      if (d2 > 0.80) return P.umber[5]!;
      const rib = Math.abs(((ly - (lanY0 + 7)) % 3.2) - 1.6) < 0.34 ? 0.14 : 0;
      const coreDist = Math.hypot(dx + 0.12, dy * 0.85);
      const lit = clamp(0.14 + coreDist * 0.56 - flick * 0.16 + rib, 0.04, 0.88);
      if (v % 2 === 0) {
        if (coreDist < 0.34 && flick > 0.52) return P.paper[0]!;
        if (coreDist < 0.58) return tone(P.ember, clamp(lit * 0.72, 0.04, 0.55), x, y, 0.18);
        return tone(P.paper, lit, x, y, 0.22);
      } else {
        if (coreDist < 0.30 && flick > 0.55) return P.ember[0]!;
        if (coreDist < 0.54) return tone(P.ember, clamp(lit * 0.85, 0.08, 0.68), x, y, 0.20);
        return tone(P.red, lit, x, y, 0.22);
      }
    });

    // Gold tassel collar & trailing fluttering crimson silk tassel (density-safe via fill)
    const tasY0 = lanY0 + 21;
    fill(c, lanCx - 6, tasY0, lanCx + 6, tasY0 + 12, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const dy = ly - tasY0;
      if (dy < 0 || dy > 11.4) return 0;
      if (dy < 1.3) {
        const dx = lx - (lanCx + swing * 0.18);
        if (Math.abs(dx) > 1.7) return 0;
        return Math.abs(dx) < 0.65 ? P.gold[0]! : P.gold[2]!;
      }
      const frac = dy / 11;
      const tx = lanCx + swing * 0.18 + frac * (swing * 0.72 + Math.sin(ph - dy * 0.24) * 1.35);
      const dx = lx - tx;
      const halfW = dy < 3.2 ? 0.9 : dy < 8.5 ? 1.5 : 0.85;
      if (Math.abs(dx) > halfW) return 0;
      return dx < -0.35 ? P.red[1]! : dx < 0.45 ? (dy < 4.5 ? P.red[0]! : P.red[2]!) : P.red[3]!;
    });
  },
});

export interface YuemenDomeGlowP {
  /** Outer ring radius (matching `yuemen.dome`); anchor at RING_CX, RING_CY. */
  r: number;
  frame?: number;
}

/**
 * Live 8-frame Yuemen Moon-Bridge vaulted stone arch atmosphere (Round 31 P11 + Round 49 P29):
 * - Flickering warm amber candlelight inside the 3 lit subterranean tea-house lattice windows & subtle gallery hearth-spill in the 2 grilled vaults
 * - Graceful sunlit antique-gold specular sheen gliding west-to-east across the 6 carved bronze lunar-crescent frieze medallions along the upper arch (strictly locked 1:1 to `yuemen.dome`'s polar bezel & crescent geometry, ZERO extra sprites!)
 */
export const yuemenDomeGlow = definePainter<YuemenDomeGlowP>("yuemen.domeglow", {
  bounds(p) {
    const topMid = -p.r + 68;
    const botSide = -Math.sqrt(Math.max(0, p.r * p.r - 760 * 760)) + 340;
    return [-810, topMid, 810, botSide];
  },
  paint(c, p) {
    const rOut = p.r;
    const f = (p.frame ?? 0) % 8;
    const ph = (f / 8) * Math.PI * 2;
    const litNiches = [
      { nx: -760, ni: 1 },
      { nx: 0, ni: 3 },
      { nx: 760, ni: 5 },
    ];
    for (const { nx, ni } of litNiches) {
      const topY = -Math.sqrt(Math.max(0, rOut * rOut - nx * nx));
      const drop = 190 + (ni % 2) * 32;
      const rw = ni === 3 ? 52 : 38 + (ni % 2) * 6;
      const rh = ni === 3 ? 96 : 74 + (ni % 2) * 10;
      const cy = topY + drop + rh * 0.45;
      const springY = -rh * 0.12;
      const winX = rw * 0.52;
      const wy0 = springY - rw * 0.22;
      const wy1 = rh * 0.36;
      const nPh = ph + ni * 1.15;
      const pulse = 0.5 + 0.5 * Math.sin(nPh) + 0.18 * Math.cos(nPh * 2 + 0.6);
      const sway = Math.sin(nPh) * 0.12;

      fill(c, nx - winX, cy + wy0, nx + winX, cy + wy1, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const dx = lx - nx, dy = ly - cy;
        const wx = Math.abs(dx) / winX;
        const wy = (dy - wy0) / Math.max(1, wy1 - wy0);
        if (wx > 0.90 || wy < 0.08 || wy > 0.92) return 0;
        const gx = (((lx + 400) % 9) + 9) % 9, gy = (((ly + 400) % 9) + 9) % 9;
        if (gx < 1.6 || gy < 1.6) return 0;
        const isCenter = ni === 3;
        const hearthY = 0.46 - pulse * 0.05;
        const dist = Math.hypot((dx / winX - sway) * (isCenter ? 0.62 : 0.66), (wy - hearthY) * 0.84);
        const glow = clamp((isCenter ? 0.18 : 0.20) - pulse * 0.15 + dist * 0.72, 0.03, 0.88);
        if (dist < (isCenter ? 0.14 : 0.12) + pulse * 0.11) return pulse > 0.56 ? P.paper[0]! : P.gold[0]!;
        if (dist < (isCenter ? 0.25 : 0.22) + pulse * 0.13) return P.gold[0]!;
        if (glow < 0.10 && pulse > 0.60) return P.paper[0]!;
        return tone(P.ember, glow, x, y, 0.22);
      });

      // Round 53-54 (P33-P34): Subtle warm hearthlight catch inside ALL 3 lit Moon-Gate arch alcoves (`ni = 1, 3, 5`)
      // warming each inner east stone jamb edge, carved timber lintel lip, limestone sill & rising golden motes — strictly
      // inside `archR < rw - 1.2` with ZERO floating dot-grids and `0px` outer stone voussoir bleed!
      fill(c, nx - rw + 2, cy + springY - rw + 2, nx + rw - 1, cy + rh * 0.48, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const dx = lx - nx, dy = ly - cy;
        const archR = dy < springY ? Math.hypot(dx, dy - springY) : Math.abs(dx);
        if (archR >= rw - 1.2 || dy >= rh * 0.472) return 0;
        const inWinBox = Math.abs(dx) < winX + 1.0 && dy > wy0 - 0.8 && dy < wy1 + 1.0;
        if (inWinBox) return 0;
        // 1. Subtle warm hearth bounce along the inner edge of the recessed east stone jamb (`dx in [rw - 6.6 .. rw - 2.4]`)
        if (dx > rw - 6.6 && dx < rw - 2.4 && dy > wy0 - 4 && dy < rh * 0.42) {
          const vF = clamp(1 - Math.abs(dy - (wy0 + wy1) * 0.48) / (rh * 0.42), 0, 1);
          const hF = clamp(1 - (dx - (rw - 6.6)) / 4.2, 0, 1);
          const k = vF * hF * (0.38 + pulse * 0.52);
          if (k > 0.54) return P.earth[2]!;
          if (k > 0.30 && ((x + y) & 1) === 0) return P.umber[2]!;
          return 0;
        }
        // 2. Crisp 2px warm candlelight catch on the upper carved timber window-lintel bevel (`0` floating air stipple!)
        if (Math.abs(dx) < winX * 0.82 && dy <= wy0 - 0.8 && dy >= wy0 - 2.4) {
          const cF = clamp(1 - Math.abs(dx) / (winX * 0.85), 0, 1) * (0.35 + pulse * 0.55);
          if (cF > 0.58) return P.gold[1]!;
          if (cF > 0.32) return P.ember[3]!;
          return 0;
        }
        // 3. Continuous warm hearth reflection across the recessed limestone sill top surface (`dy in [rh * 0.44 .. rh * 0.468]`)
        if (dy >= rh * 0.44 && Math.abs(dx) < winX * 0.88) {
          const cF = clamp(1 - Math.abs(dx) / (winX * 0.90), 0, 1) * (0.42 + pulse * 0.55);
          if (cF > 0.72) return P.gold[0]!;
          if (cF > 0.48) return P.gold[1]!;
          if (cF > 0.28) return P.earth[2]!;
          return 0;
        }
        return 0;
      });
      // Delicate rising warm golden hearth motes drifting inside the dark upper vaulted arch above each lit shoji window
      const moteN = ni === 3 ? 3 : 2;
      for (let m = 0; m < moteN; m++) {
        const mt0 = ((f / 8) + m / moteN + ni * 0.17) % 1;
        const spread = ni === 3 ? 14 : 10;
        const mx = nx + (m - (moteN - 1) * 0.5) * spread + Math.sin(nPh + m * 2.1 + mt0 * 4.0) * 3.0;
        const my = cy + wy0 - 5 - mt0 * (ni === 3 ? 22 : 16);
        const mArchR = Math.hypot(mx - nx, my - (cy + springY));
        if (mArchR >= rw - 5 || (mt0 > 0.86 && ((f + m) & 1) === 0)) continue;
        c.buf.set(Math.round(c.X(mx)), Math.round(c.Y(my)), mt0 < 0.45 ? P.gold[0]! : P.ember[1]!);
      }
    }

    // Subtle dim distant gallery hearth-spill along the lower stone floor of the 2 upper-flank grilled vaults (-420, +420)
    // (strictly subdued & masked behind the iron grillwork bars so it NEVER competes w/ the 3 bright shoji windows!)
    for (const { nx, ni } of [{ nx: -420, ni: 2 }, { nx: 420, ni: 4 }]) {
      const topY = -Math.sqrt(Math.max(0, rOut * rOut - nx * nx));
      const drop = 190 + (ni % 2) * 32;
      const rw = 38, rh = 74;
      const cy = topY + drop + rh * 0.45;
      const innerR = rw - 7.0;
      const nPh = ph + ni * 1.45;
      const pulse = 0.5 + 0.5 * Math.sin(nPh);
      if (pulse < 0.30) continue;
      fill(c, nx - (innerR - 8), cy + rh * 0.18, nx + (innerR - 8), cy + rh * 0.37, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const dx = lx - nx, dy = ly - cy;
        // Preserve dark wrought-iron grillwork bars & tie-bar pixel-exact!
        const barPhase = (((dx + innerR * 2 + 5.5) % 11) + 11) % 11;
        if (barPhase < 1.9 || Math.abs(dy - rh * 0.20) < 1.35) return 0;
        const floorF = clamp((dy - rh * 0.18) / Math.max(1, rh * 0.19), 0, 1);
        const cxF = clamp(1 - Math.abs(dx) / Math.max(1, innerR - 8), 0, 1);
        const k = floorF * cxF * (pulse - 0.24) * 0.72;
        if (bayer4(x, y) >= k) return 0;
        return floorF > 0.65 && cxF > 0.45 && pulse > 0.72 ? P.ember[3]! : P.umber[3]!;
      });
    }

    // Sunlit antique-gold specular glint gliding west-to-east across the 6 carved bronze crescent-moon
    // frieze medallions along the upper Moon-Bridge arch (strictly 1:1 locked to `yuemen.dome` geometry!)
    const per = 240;
    const rMid = rOut - 96;
    for (let k = -3; k <= 2; k++) {
      const mPhase = ph - (k + 0.5) * 0.72;
      const wave = Math.cos(mPhase);
      if (wave < 0.30) continue;
      const sweepPos = Math.sin(mPhase) * 16;
      const theta = ((k + 0.5) * per) / rOut;
      const mcx = rMid * Math.sin(theta);
      const mcy = -rMid * Math.cos(theta);
      fill(c, mcx - 22, mcy - 22, mcx + 22, mcy + 22, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const rad = Math.hypot(lx, ly);
        const depth = rOut - rad;
        if (depth <= 66 || depth >= 126) return 0;
        const fv = (depth - 66) / 60;
        const ang = Math.atan2(lx, -ly);
        const arcS = ang * rOut;
        const inP = ((arcS % per) + per) % per;
        const mDx = inP - per * 0.5;
        const mDy = (fv - 0.5) * 60;
        const mR = Math.hypot(mDx, mDy);
        if (mR >= 17.0) return 0;
        const sd = Math.abs((mDx * 0.85 + mDy * 0.55) - sweepPos);
        if (sd > 6.8) return 0;
        // Circular antique-bronze outer bezel glint (weighted toward sunlit upper-left bevel)
        if (mR > 13.7 && mR < 17.0) {
          if (mDx + mDy > 11) return 0;
          if (sd < 2.4 && wave > 0.70 && mDx + mDy < 4) return P.paper[0]!;
          if (sd < 4.2 && wave > 0.45) return P.gold[0]!;
          return bayer4(x, y) < (1 - sd / 6.8) * wave ? P.gold[0]! : 0;
        }
        // Carved golden crescent-moon emblem glint (preserves dark recessed lacquer disc 100% untouched!)
        const cres = Math.hypot(mDx - 3.5, mDy + 1.5);
        if (mR < 10.4 && cres > 7.9) {
          if (sd < 2.6 && wave > 0.65) return P.paper[0]!;
          if (sd < 4.6) return P.gold[0]!;
          return bayer4(x, y) < (1 - sd / 6.8) * wave ? P.gold[0]! : 0;
        }
        return 0;
      });
    }
  },
});

export const hpStiltALife = definePainter<{ phase?: number; frame?: number }>("hp.stiltalife", {
  bounds() {
    return [-206, -193, 212, -46];
  },
  paint(c, p) {
    // Round 54 P34: Live 8-frame twilight warmth for Hoài Phố's 6 `hoaipho-stilt-a` waterfront stilt houses (`reflect: true`):
    // - Breathing golden-amber candlelight strictly inside all 10 carved lattice window leaves (0px wood-mullion bleed!)
    // - Warm in-place candle-core pulse inside all 4 baked crimson silk eave lanterns (0 displacement -> 0 ghost doubles!)
    // - Sculpted swaying Hội An crimson-and-gold silk lantern bolted 0px flush onto the open East Gable upturned roof horn (194, -189)
    const f = (p.frame ?? 0) % 8;
    const t0 = (f / 8) + (p.phase ?? 0);
    const ph = t0 * Math.PI * 2;

    // 1. All 10 carved amber lattice window leaves measured pixel-exact from `hoaipho-stilt-a/00.webp`
    const windows: readonly [number, number, number, number, number, number, number][] = [
      // [x0, y0, x1, y1, pitchX, pitchY, phaseOff]
      [ -98, -178,  -73, -162, 10, 8, 0.08], // 2F clerestory left
      [ -61, -178,  -38, -162, 10, 8, 0.42], // 2F clerestory mid
      [ -27, -178,   -4, -162, 10, 8, 0.74], // 2F clerestory right
      [-143, -103, -130,  -56,  8, 12, 0.18], // 1F west leaf 1
      [-120, -103, -107,  -56,  8, 12, 0.56], // 1F west leaf 2
      [ -15, -103,   -2,  -56,  8, 12, 0.30], // 1F center-east leaf 1
      [  10, -103,   23,  -56,  8, 12, 0.68], // 1F center-east leaf 2
      [  99, -112,  108,  -73,  9, 12, 0.14], // 1F east gable leaf 1
      [ 118, -112,  127,  -73,  9, 12, 0.50], // 1F east gable leaf 2
      [ 137, -112,  146,  -73,  9, 12, 0.84], // 1F east gable leaf 3
    ];
    for (const [x0, y0, x1, y1, pxStep, pyStep, wOff] of windows) {
      const pulse = 0.5 + 0.5 * Math.sin(ph + wOff * Math.PI * 2);
      if (pulse < 0.26) continue;
      fill(c, x0, y0, x1, y1, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        // Keep foreground 1F crimson lantern (`20.5, -94.5`) & its dark silk rim 100% crisp in front of `1F_C2`!
        if (Math.hypot((lx - 20.5) / 9.5, (ly + 94.5) / 12.5) < 1) return 0;
        const u = (lx - x0) / Math.max(1, x1 - x0);
        const v = (ly - y0) / Math.max(1, y1 - y0);
        if (u < 0.08 || u > 0.92 || v < 0.06 || v > 0.94) return 0;
        // Preserve carved inner wooden muntin bars cleanly (0px wood-frame bleed!)
        const gx = (((lx - x0) % pxStep) + pxStep) % pxStep;
        const gy = (((ly - y0) % pyStep) + pyStep) % pyStep;
        if (gx < 2.1 || gy < 2.0) return 0;
        const center = 1 - Math.hypot((u - 0.5) * 1.4, (v - 0.52) * 1.25);
        const k = clamp(center, 0, 1) * (pulse - 0.22) * 0.48;
        if (bayer4(x, y) >= k) return 0;
        return center > 0.50 && pulse > 0.66 ? P.gold[0]! : P.ember[0]!;
      });
    }

    // 2. Rhythmic warm candle-core breathing strictly inside all 4 baked crimson eave lanterns (0 ghost doubles!)
    const staticLanterns: readonly [number, number, number, number, number][] = [
      [-189.0, -171.0, 4.2, 5.2, 0.10], // 2F west eave crimson lantern
      [  42.0, -169.0, 4.6, 5.4, 0.52], // 2F center eave crimson lantern
      [-192.0,  -96.0, 4.2, 5.4, 0.34], // 1F west eave crimson lantern
      [  20.5,  -94.5, 4.4, 5.6, 0.78], // 1F center eave crimson lantern
    ];
    for (const [cx, cy, rx, ry, lOff] of staticLanterns) {
      const flick = 0.5 + 0.40 * Math.sin(ph + lOff * Math.PI * 2) + 0.14 * Math.cos(ph * 2 + lOff * 9);
      const jitterX = Math.sin(ph + lOff * 6) * 0.45;
      fill(c, cx - rx - 1, cy - ry - 1, cx + rx + 1, cy + ry + 1, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const d = Math.hypot((lx - (cx + jitterX)) / rx, (ly - cy) / ry);
        if (d > 1.0) return 0;
        if (d < 0.34 + flick * 0.18) return flick > 0.56 ? P.paper[0]! : P.gold[0]!;
        const k = (1 - d) * (0.48 + flick * 0.46);
        if (bayer4(x, y) >= k) return 0;
        return d < 0.66 ? P.gold[0]! : P.ember[0]!;
      });
    }

    // 3. Sculpted swaying Hội An crimson-and-gold silk lantern bolted 0px flush under the open East Gable upturned roof horn (194, -189)
    {
      const ax = 194, ay = -189;
      const lph = ph + 1.25;
      const swing = Math.sin(lph) * 2.1 + Math.sin(lph * 2 + 0.6) * 0.35;
      const flick = 0.5 + 0.40 * Math.sin(lph * 2 + 0.4) + 0.12 * Math.cos(lph);
      const bx = ax + swing * 0.75;
      const topY = ay + 6;
      const botY = topY + 18;
      // Forged eye-bolt seated 0px flush into jade horn soffit + hanging silk cord
      fill(c, ax - 3, ay - 1, ax + 4, topY + 1, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        if (ly < ay + 1.6) return Math.abs(lx - ax) < 2.2 ? (Math.abs(lx - ax) < 1.0 ? P.gold[1]! : P.umber[5]!) : 0;
        const frac = clamp((ly - ay) / 6, 0, 1);
        return Math.abs(lx - (ax + (bx - ax) * frac)) < 0.85 ? P.umber[5]! : 0;
      });
      // Ribbed crimson-lacquer & glowing amber lantern belly + bronze crown/base collars
      fill(c, bx - 9, topY - 1, bx + 9, botY + 2, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const dx = lx - bx;
        if (ly < topY + 2.2) return Math.abs(dx) < 3.6 ? (Math.abs(dx) > 2.6 ? P.umber[5]! : P.bronze[2]!) : 0;
        if (ly > botY - 2.0) return Math.abs(dx) < 3.2 ? (Math.abs(dx) > 2.2 ? P.umber[5]! : P.bronze[2]!) : 0;
        const u = dx / 7.2, v = ((ly - (topY + 2.2)) / Math.max(1, botY - topY - 4.2)) * 2 - 1;
        const d2 = u * u + v * v;
        if (d2 > 1) return 0;
        if (d2 > 0.78) return P.umber[5]!;
        if (Math.abs(Math.abs(u) - 0.44) < 0.10) return P.umber[4]!;
        const core = Math.hypot((u + 0.08) * 1.1, v);
        if (core < 0.34 + flick * 0.14) return flick > 0.55 ? P.paper[0]! : P.gold[0]!;
        if (core < 0.62) return tone(P.ember, clamp(core * 0.9 - flick * 0.12, 0.06, 0.72), x, y, 0.20);
        return tone(P.red, clamp(0.32 + (u + 0.2) * 0.32 + Math.abs(v) * 0.20, 0.18, 0.92), x, y, 0.20);
      });
      // Fluttering gold-collared crimson silk tassel
      fill(c, bx - 6, botY + 1, bx + 6, botY + 12, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const dy = ly - (botY + 1);
        if (dy < 0 || dy > 10) return 0;
        const vt = dy / 10;
        const tx = bx + swing * 0.25 + vt * (swing * 0.85 + Math.sin(lph - dy * 0.3) * 1.4);
        const dx = lx - tx;
        if (dy < 1.6) return Math.abs(dx) < 1.5 ? P.gold[0]! : 0;
        if (Math.abs(dx) > (dy < 7 ? 1.35 : 0.85)) return 0;
        return dx < 0 ? P.red[1]! : P.red[3]!;
      });
    }
  },
});

export const hpBgShopLife = definePainter<{ phase?: number; frame?: number }>("hp.bgshoplife", {
  bounds() {
    return [-128, -142, 128, -12];
  },
  paint(c, p) {
    // Round 55 P35: Delicate miniature twilight candlelight breath & lantern shimmer strictly locked 1:1 onto
    // Hoài Phố's 5 distant `back`-plane `hoaipho-bg-shophouse` lagoon houses (`fade: 0.28, reflect: true`,
    // `0` ghost doubles, `0px` wall/roof bleed!)
    const f = (p.frame ?? 0) % 8;
    const t0 = (f / 8) + (p.phase ?? 0);
    const ph = t0 * Math.PI * 2;

    // 1. Miniature 2F carved amber lattice windows (measured pixel-exact from `hoaipho-bg-shophouse/00.webp`)
    const windows: readonly [number, number, number, number, number, number, number][] = [
      [-90, -135, -79, -116, 6, 7, 0.12], // 2F left gable bay window
      [-57, -135, -36, -121, 6, 7, 0.46], // 2F left arcade lattice
      [-21, -136,  20, -120, 7, 7, 0.78], // 2F center triple shoji doors
    ];
    for (const [x0, y0, x1, y1, pxStep, pyStep, wOff] of windows) {
      const pulse = 0.5 + 0.5 * Math.sin(ph + wOff * Math.PI * 2);
      if (pulse < 0.26) continue;
      fill(c, x0, y0, x1, y1, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        // Keep foreground 2F center lanterns (-17, -135) & (+18, -135) crisp in front of 2F center doors
        if (Math.hypot((lx + 17) / 4.2, (ly + 135) / 5.2) < 1 || Math.hypot((lx - 18) / 4.2, (ly + 135) / 5.2) < 1) return 0;
        const u = (lx - x0) / Math.max(1, x1 - x0);
        const v = (ly - y0) / Math.max(1, y1 - y0);
        if (u < 0.08 || u > 0.92 || v < 0.08 || v > 0.92) return 0;
        const gx = (((lx - x0) % pxStep) + pxStep) % pxStep;
        const gy = (((ly - y0) % pyStep) + pyStep) % pyStep;
        if (gx < 1.8 || gy < 1.6) return 0;
        const center = 1 - Math.hypot((u - 0.5) * 1.4, (v - 0.52) * 1.25);
        const k = clamp(center, 0, 1) * (pulse - 0.22) * 0.48;
        if (bayer4(x, y) >= k) return 0;
        return center > 0.50 && pulse > 0.66 ? P.gold[0]! : P.ember[0]!;
      });
    }

    // 2. Soft breathing amber lantern-shop doorway hearth radiance inside open 1F shopfront
    {
      const pulse = 0.5 + 0.5 * Math.sin(ph + 1.35);
      if (pulse > 0.26) {
        fill(c, -9, -54, 11, -18, (x, y) => {
          const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
          const u = (lx + 9) / 20, v = (ly + 54) / 36;
          const d = Math.hypot((u - 0.5) * 1.45, (v - 0.48) * 1.3);
          if (d > 1) return 0;
          const k = (1 - d) * (pulse - 0.22) * 0.44;
          if (bayer4(x, y) >= k) return 0;
          return d < 0.40 && pulse > 0.66 ? P.gold[0]! : P.ember[0]!;
        });
      }
    }

    // 3. Miniature in-place candle-core shimmer strictly inside existing baked crimson/gold silk lanterns (0 ghost doubles!)
    const lanterns: readonly [number, number, number, number, boolean, number][] = [
      // [cx, cy, rx, ry, isGold, phaseOff]
      [-121,  -64, 2.8, 3.3, false, 0.06], // 1F outer west eave crimson
      [ 121,  -64, 2.8, 3.3, true,  0.54], // 1F outer east eave gold
      [ 106, -135, 2.5, 2.8, false, 0.28], // 2F outer east eave crimson
      [ -17, -135, 2.6, 2.8, true,  0.18], // 2F center-west gold
      [  18, -135, 2.6, 2.8, false, 0.66], // 2F center-east crimson
      [  42, -134, 2.3, 2.6, false, 0.36], // 2F right gallery cluster
      [  52, -133, 2.3, 2.5, true,  0.80],
      [  65, -134, 2.5, 2.6, false, 0.14],
      [  74, -135, 2.2, 2.5, true,  0.58],
      [ -79,  -65, 2.6, 2.8, false, 0.42], // 1F west showcase lanterns
      [ -66,  -63, 2.6, 2.8, true,  0.88],
      [ -49,  -62, 2.6, 2.8, false, 0.22],
      [ -11,  -66, 2.3, 2.8, false, 0.72], // 1F doorway pair
      [  11,  -66, 2.3, 2.8, false, 0.30],
      [  50,  -64, 2.6, 2.8, false, 0.60], // 1F east showcase lanterns
      [  67,  -64, 2.6, 2.8, true,  0.08],
      [  82,  -65, 2.6, 2.8, true,  0.48],
      [  94,  -58, 2.5, 2.8, false, 0.92],
    ];
    for (const [cx, cy, rx, ry, isGold, lOff] of lanterns) {
      const flick = 0.5 + 0.40 * Math.sin(ph + lOff * Math.PI * 2) + 0.14 * Math.cos(ph * 2 + lOff * 9);
      fill(c, cx - rx - 1, cy - ry - 1, cx + rx + 1, cy + ry + 1, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const d = Math.hypot((lx - cx) / rx, (ly - cy) / ry);
        if (d > 1.0) return 0;
        if (d < 0.38 + flick * 0.18) return flick > 0.56 ? P.paper[0]! : P.gold[0]!;
        const k = (1 - d) * (0.42 + flick * 0.44);
        if (bayer4(x, y) >= k) return 0;
        return isGold ? P.gold[0]! : P.ember[0]!;
      });
    }
  },
});

export const hpBgStiltLife = definePainter<{ kind?: "a" | "b"; phase?: number; frame?: number }>("hp.bgstiltlife", {
  bounds(p) {
    return p.kind === "b" ? [-156, -158, 152, -92] : [-92, -152, 72, -90];
  },
  paint(c, p) {
    // Round 56 P36: Delicate miniature twilight candlelight breath & lantern shimmer strictly locked 1:1 onto
    // Hoài Phố's final 5 distant `back`-plane lagoon stilt houses (`hoaipho-bg-stilt-a` & `hoaipho-bg-stilt-b`,
    // `fade: 0.28, reflect: true`, `0` ghost doubles, `0px` roof/wall bleed!)
    const f = (p.frame ?? 0) % 8;
    const t0 = (f / 8) + (p.phase ?? 0);
    const ph = t0 * Math.PI * 2;

    if (p.kind === "b") {
      // `hoaipho-bg-stilt-b` (`328x243, ax=164, ay=235`): miniature Mirror-Polisher's waterfront pavilion
      // 1. Six miniature silk lanterns pulsing warm candle cores in-place (0 ghost doubles!)
      const lanterns: readonly [number, number, number, number, boolean, number][] = [
        [-148, -148, 2.8, 5.0, true,  0.08], // outer west high gold cylinder
        [-135, -136, 2.6, 4.8, true,  0.46], // outer west low gold cylinder
        [ -50, -135, 3.8, 3.6, false, 0.22], // inner left crimson globe
        [  48, -135, 3.8, 3.6, true,  0.64], // inner right gold globe
        [ 107, -134, 3.4, 4.4, false, 0.34], // right crimson teardrop
        [ 144, -149, 2.8, 5.0, true,  0.80], // outer east high gold cylinder
      ];
      for (const [cx, cy, rx, ry, isGold, lOff] of lanterns) {
        const flick = 0.5 + 0.40 * Math.sin(ph + lOff * Math.PI * 2) + 0.14 * Math.cos(ph * 2 + lOff * 9);
        fill(c, cx - rx - 1, cy - ry - 1, cx + rx + 1, cy + ry + 1, (x, y) => {
          const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
          const d = Math.hypot((lx - cx) / rx, (ly - cy) / ry);
          if (d > 1.0) return 0;
          if (d < 0.38 + flick * 0.18) return flick > 0.56 ? P.paper[0]! : P.gold[0]!;
          const k = (1 - d) * (0.44 + flick * 0.44);
          if (bayer4(x, y) >= k) return 0;
          return isGold ? P.gold[0]! : P.ember[0]!;
        });
      }
      // 2. Six tiny dancing workbench candle flames (left shelf trio, center mirror pair, right pillar)
      const candles: readonly [number, number, number][] = [
        [-79, -123, 0.10], [-72, -124, 0.42], [-66, -124, 0.74],
        [-15, -111, 0.26], [ 14, -108, 0.60], [ 41, -106, 0.88],
      ];
      for (const [cx, cy, cOff] of candles) {
        const cf = 0.5 + 0.5 * Math.sin(ph + cOff * Math.PI * 2);
        const X = Math.round(c.X(cx)), Y = Math.round(c.Y(cy));
        c.buf.set(X, Y, cf > 0.48 ? P.paper[0]! : P.gold[0]!);
        if (cf > 0.42) c.buf.set(X, Y - 1, cf > 0.76 ? P.gold[0]! : P.ember[0]!);
      }
      // 3. Subtle gliding antique-bronze mirror specular sheen across the two round workshop mirrors
      for (const [mx, my, mr, mOff] of [[-1, -116, 8.2, 0.0], [27, -113, 6.4, 0.45]] as const) {
        const mPh = ph + mOff * Math.PI * 2;
        const wave = Math.cos(mPh);
        if (wave < 0.25) continue;
        const sweep = Math.sin(mPh) * mr * 1.1;
        fill(c, mx - mr, my - mr, mx + mr, my + mr, (x, y) => {
          const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
          const dx = lx - mx, dy = ly - my;
          if (Math.hypot(dx, dy) > mr - 1.2) return 0;
          const sd = Math.abs((dx * 0.8 + dy * 0.6) - sweep);
          if (sd > 2.4) return 0;
          if (sd < 1.1 && wave > 0.62) return P.paper[0]!;
          return bayer4(x, y) < (1 - sd / 2.4) * wave ? P.gold[0]! : 0;
        });
      }
      return;
    }

    // `hoaipho-bg-stilt-a` (`207x206, ax=104, ay=198`): miniature waterfront stilt residence
    // 1. All 10 miniature carved amber lattice windows (3 on 2F clerestory + 7 on 1F)
    const windows: readonly [number, number, number, number, number, number, number][] = [
      [-44, -146, -32, -138, 6, 6, 0.08], // 2F clerestory left
      [-28, -146, -17, -138, 6, 6, 0.42], // 2F clerestory mid
      [-13, -146,  -2, -138, 6, 6, 0.76], // 2F clerestory right
      [-65, -114, -58,  -94, 5, 7, 0.18], // 1F west leaf 1
      [-54, -114, -47,  -94, 5, 7, 0.54], // 1F west leaf 2
      [ -7, -114,  -1,  -94, 5, 7, 0.30], // 1F center leaf 1
      [  4, -114,  11,  -94, 5, 7, 0.68], // 1F center leaf 2
      [ 43, -118,  49, -101, 5, 7, 0.14], // 1F east gable leaf 1
      [ 52, -118,  57, -101, 5, 7, 0.50], // 1F east gable leaf 2
      [ 60, -118,  66, -101, 5, 7, 0.84], // 1F east gable leaf 3
    ];
    for (const [x0, y0, x1, y1, pxStep, pyStep, wOff] of windows) {
      const pulse = 0.5 + 0.5 * Math.sin(ph + wOff * Math.PI * 2);
      if (pulse < 0.26) continue;
      fill(c, x0, y0, x1, y1, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        // Keep foreground 1F crimson eave lantern (10, -110) crisp in front of `1F center leaf 2`
        if (Math.hypot((lx - 10) / 4.4, (ly + 110) / 5.4) < 1) return 0;
        const u = (lx - x0) / Math.max(1, x1 - x0);
        const v = (ly - y0) / Math.max(1, y1 - y0);
        if (u < 0.08 || u > 0.92 || v < 0.08 || v > 0.92) return 0;
        const gx = (((lx - x0) % pxStep) + pxStep) % pxStep;
        const gy = (((ly - y0) % pyStep) + pyStep) % pyStep;
        if (gx < 1.5 || gy < 1.5) return 0;
        const center = 1 - Math.hypot((u - 0.5) * 1.4, (v - 0.52) * 1.25);
        const k = clamp(center, 0, 1) * (pulse - 0.22) * 0.50;
        if (bayer4(x, y) >= k) return 0;
        return center > 0.48 && pulse > 0.66 ? P.gold[0]! : P.ember[0]!;
      });
    }

    // 2. Four miniature baked crimson silk eave lanterns pulsing warm cores in-place (0 ghost doubles!)
    const lanterns: readonly [number, number, number, number, number][] = [
      [-85, -144, 2.8, 3.2, 0.12], // 2F west crimson lantern
      [ 18, -142, 3.0, 3.4, 0.56], // 2F center crimson lantern
      [-86, -110, 2.8, 3.4, 0.34], // 1F west crimson lantern
      [ 10, -110, 3.0, 3.4, 0.78], // 1F center crimson lantern
    ];
    for (const [cx, cy, rx, ry, lOff] of lanterns) {
      const flick = 0.5 + 0.40 * Math.sin(ph + lOff * Math.PI * 2) + 0.14 * Math.cos(ph * 2 + lOff * 9);
      fill(c, cx - rx - 1, cy - ry - 1, cx + rx + 1, cy + ry + 1, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const d = Math.hypot((lx - cx) / rx, (ly - cy) / ry);
        if (d > 1.0) return 0;
        if (d < 0.38 + flick * 0.18) return flick > 0.56 ? P.paper[0]! : P.gold[0]!;
        const k = (1 - d) * (0.44 + flick * 0.46);
        if (bayer4(x, y) >= k) return 0;
        return d < 0.66 ? P.gold[0]! : P.ember[0]!;
      });
    }
  },
});

export interface KumojiStationLifeP {
  /** Station width & height matching Kumoji's `tsuji.house` (`variant: 4`), px; anchor at bottom center. */
  w: number;
  h: number;
  frame?: number;
}

/**
 * Live 8-frame atmosphere for Kumoji Sky-Cableway Station Pavilion (`tsuji.house` `variant: 4`, Round 40 P20):
 * - Warm breathing amber candlelight inside the elevated 2F clerestory gallery transoms & both 1F ticket/observation shoji windows
 * - Live alpine-breeze rippling center split oxblood-and-gold station noren with golden cable-wheel crest (paired w/ `noNoren: true` -> ZERO doubles!)
 * - Subtle warm sunlight glint across the gilded Kumoji Station calligraphy plaque
 */
export const kumojiStationLife = definePainter<KumojiStationLifeP>("kumoji.stationlife", {
  bounds(p) {
    const hw = p.w / 2;
    const stepH = 16;
    const mainRoofH = Math.round(p.h * 0.27);
    const bodyH = p.h - mainRoofH - stepH;
    const eaveY = -stepH - bodyH;
    const neckY0 = eaveY - mainRoofH + 4 - 24;
    return [-hw + 8, neckY0, hw - 8, -stepH - 4];
  },
  paint(c, p) {
    const hw = p.w / 2;
    const f = (p.frame ?? 0) % 8;
    const ph = (f / 8) * Math.PI * 2;
    const pulse = 0.5 + 0.5 * Math.sin(ph) + 0.16 * Math.cos(ph * 2 + 0.9);
    const sway = Math.sin(ph) * 0.08;
    const stepH = 16;
    const mainRoofH = Math.round(p.h * 0.27);
    const bodyH = p.h - mainRoofH - stepH;
    const eaveY = -stepH - bodyH;

    // 1. Elevated 2F clerestory gallery transoms warm breathing glow (preserving dark vertical mullions pixel-exact!)
    const neckY1 = eaveY - mainRoofH + 4, neckY0 = neckY1 - 24, neckHW = hw * 0.52;
    fill(c, -neckHW + 6, neckY0 + 3, neckHW - 6, neckY1 - 3, (x, y, u, vv) => {
      const lx = c.lx(x + 0.5);
      const gx = (((lx + 200) % 10) + 10) % 10;
      if (gx < 1.85) return 0;
      const lit = clamp(0.18 - pulse * 0.13 + Math.abs(u - (0.5 + sway)) * 0.58 + vv * 0.16, 0.04, 0.86);
      if (lit < 0.11 && pulse > 0.60) return P.paper[0]!;
      return tone(P.ember, lit, x, y, 0.22);
    });

    // 2. Flanking 1F ticket & observation fine-lattice shoji windows + center dispatch archway & live rippling split noren!
    const yTop = eaveY + 12, yBot = -stepH;
    const bH = yBot - yTop;
    fill(c, -hw + 12, yTop, hw - 12, yBot, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const vv = (ly - yTop) / Math.max(1, bH);
      // 2a. Flanking fine-grid 1F observation shoji windows (preserving cedar 8x8 mullions & diamond fretwork!)
      if (Math.abs(lx) > hw * 0.40 && Math.abs(lx) < hw - 13 && vv > 0.18 && vv < 0.60) {
        const we = Math.min(vv - 0.18, 0.60 - vv);
        if (we < 0.030) return 0;
        const gx = (((lx + 300) % 9) + 9) % 9;
        const gy = (((ly - eaveY) % 8.5) + 8.5) % 8.5;
        if (gx < 1.55 || gy < 1.55) return 0;
        if (vv < 0.29 && Math.abs(((lx % 12) + 12) % 12 - 6) + Math.abs((vv - 0.235) * bodyH) < 3.65) return 0;
        const sidePh = lx < 0 ? ph : ph + 1.9;
        const wPulse = 0.5 + 0.5 * Math.sin(sidePh);
        const wSway = Math.sin(sidePh) * 0.07;
        const glow = clamp(0.16 - wPulse * 0.11 + Math.hypot((Math.abs(lx) - hw * (0.68 + wSway)) / (hw * 0.34), (vv - 0.46) * 2.2) * 0.54, 0.04, 0.88);
        if (glow < 0.11 && wPulse > 0.62) return P.paper[0]!;
        return tone(P.ember, glow, x, y, 0.22);
      }
      // 2b. Central cableway dispatch archway: live breeze-rippling split crimson-gold noren & warm breathing hearth!
      if (Math.abs(lx) < hw * 0.28 && vv > 0.16 && vv < 0.72) {
        const du = (lx + hw * 0.28) / (hw * 0.56);
        if (du < 0.055 || du > 0.945) return 0;
        const flap = clamp((vv - 0.16) / 0.28, 0, 1);
        const flap2 = flap * flap;
        const panelWave = Math.sin(ph - du * 4.4 - flap * 1.4) * 0.032 * flap2;
        const hemV = 0.44 + panelWave - 0.014 * flap2 * Math.abs(Math.sin(ph));
        if (vv < hemV) {
          const slitHalf = 0.034 + 0.022 * flap2 * (0.5 + 0.5 * Math.sin(ph + 0.7));
          const uShift = du - Math.sin(ph - flap * 1.2) * 0.026 * flap2;
          const slit = Math.abs(uShift - 0.5) < slitHalf && vv > 0.21;
          if (!slit) {
            if (vv > hemV - 0.042) return P.gold[2]!;
            const crest = Math.hypot((uShift - 0.5) * hw * 0.56, (vv - 0.30) * bodyH);
            if (Math.abs(crest - 7.5) < 1.4 && Math.abs(uShift - 0.5) > slitHalf + 0.008) return P.gold[1]!;
            const fold = Math.sin(ph - uShift * 7.5 + flap * 2.2) * 0.09 * flap;
            return tone(P.red, clamp(0.46 + uShift * 0.24 + (vv < 0.20 ? 0.18 : 0) + fold, 0.24, 0.92), x, y, 0.20);
          }
        }
        // Warm breathing lantern-lit interior reception hearth visible beneath & through the parting noren!
        const rGlow = Math.hypot((du - (0.5 + sway)) * 1.45, (vv - 0.52) * 2.1);
        const lit = clamp(0.18 - pulse * 0.12 + rGlow * 0.52, 0.04, 0.84);
        if (lit < 0.11 && pulse > 0.58) return P.paper[0]!;
        return tone(P.ember, lit, x, y, 0.14);
      }
      return 0;
    });

    // 3. Subtle moving golden glint along the Kumoji Station gilded plaque rim
    const glintX = -26 + ((f / 8) * 52);
    fill(c, glintX - 4, eaveY + 8, glintX + 4, eaveY + 10, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      if (lx < -27 || lx > 27 || ly > eaveY + 9.4) return 0;
      const d = Math.abs(lx - glintX);
      return d < 1.6 ? P.paper[0]! : d < 3.4 ? P.gold[0]! : 0;
    });
  },
});

export interface PavStairLanternP {
  /** Optional phase offset (0..1) and tint variant (false: warm brass-amber, true: brass-crimson); anchor at landing deck underside. */
  crimson?: boolean;
  phase?: number;
  frame?: number;
}

/**
 * Live 8-frame warm glowing swaying hexagonal brass-and-crimson lantern tucked beneath East Pavilion's
 * zig-zag cantilevered timber stair landings, casting soft golden warmth against the wet grey karst cliff (Round 41 P21).
 */
export const pavStairLantern = definePainter<PavStairLanternP>("pav.stairlantern", {
  bounds() {
    return [-18, -2, 18, 46];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const ph = ((f / 8) + (p.phase ?? 0)) * Math.PI * 2;
    const isCrimson = p.crimson ?? false;
    const swing = Math.sin(ph) * 2.2 + Math.sin(ph * 2 + 0.8) * 0.4;
    const flick = clamp(0.5 + 0.5 * Math.sin(ph + 0.6) + 0.16 * Math.cos(ph * 2 - 0.5), 0, 1);

    // 1. Bolted wrought-iron deck bracket plate & swinging brass suspension chain (y = -1..9)
    fill(c, -4, -1, 4, 10, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      if (ly < 2.2) return Math.abs(lx) < 3.2 ? (Math.abs(lx) < 1.2 ? P.bronze[2]! : P.umber[5]!) : 0;
      const ct = clamp((ly - 2.2) / 6.8, 0, 1);
      const cx = swing * ct * 0.84;
      const dx = Math.abs(lx - cx);
      if (dx > 1.2) return 0;
      return Math.floor(ly / 2) % 2 === 0 && dx < 0.7 ? P.gold[2]! : P.ink[0]!;
    });

    // 2. Sculpted hexagonal antique-brass pagoda cap, glowing warm oiled-paper lantern body & brass base (crisp, zero loose dot spray!)
    const cx = swing;
    fill(c, cx - 9, 8.5, cx + 9, 31.5, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const dx = lx - cx;
      // Flared hexagonal pagoda brass roof cap (y = 9..13.5)
      if (ly >= 9.0 && ly < 13.5) {
        const ct = (ly - 9.0) / 4.5;
        const hw = 2.0 + ct * 5.8;
        if (Math.abs(dx) > hw) return 0;
        if (Math.abs(dx) > hw - 1.15 || ly > 12.4) return P.umber[5]!;
        return dx < 0.4 ? P.gold[1]! : P.bronze[2]!;
      }
      // Tapered hexagonal lantern body (y = 13.5..26.0)
      if (ly >= 13.5 && ly <= 26.0) {
        const bt = (ly - 13.5) / 12.5;
        const hw = 6.2 - Math.abs(bt - 0.45) * 1.8;
        if (Math.abs(dx) > hw) return 0;
        // Dark iron/brass outer frame & twin inner corner struts
        if (Math.abs(dx) > hw - 1.15) return P.umber[5]!;
        if (Math.abs(Math.abs(dx) - hw * 0.44) < 0.72) return P.bronze[3]!;
        const core = Math.hypot(dx / Math.max(1, hw * 0.85), (bt - 0.50) * 1.7);
        const lit = clamp(0.10 + core * 0.58 - flick * 0.16, 0.04, 0.88);
        if (isCrimson) {
          if (core < 0.34 && flick > 0.48) return P.ember[0]!;
          if (core < 0.62) return tone(P.ember, clamp(lit * 0.82, 0.06, 0.65), x, y, 0.20);
          return tone(P.red, clamp(lit + 0.10, 0.20, 0.90), x, y, 0.20);
        }
        if (core < 0.38 && flick > 0.44) return P.paper[0]!;
        if (core < 0.68) return tone(P.ember, clamp(lit * 0.68, 0.04, 0.52), x, y, 0.18);
        return tone(P.gold, clamp(lit * 0.86, 0.08, 0.78), x, y, 0.20);
      }
      // Stepped antique-brass lantern foot & pendant ring (y = 26.0..29.5)
      if (ly > 26.0 && ly <= 29.6) {
        const ft = (ly - 26.0) / 3.6;
        const hw = 5.4 * (1 - ft * 0.55);
        if (Math.abs(dx) > hw) return 0;
        if (Math.abs(dx) > hw - 1.1 || ly > 28.6) return P.umber[5]!;
        return dx < 0.3 ? P.gold[1]! : P.bronze[2]!;
      }
      return 0;
    });

    // 4. Fluttering crimson silk tassel tail swaying beneath the brass pendant ring (y = 29.5..39.5)
    fill(c, cx - 6, 29.5, cx + 6, 40.5, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const dy = ly - 29.5;
      if (dy < 0 || dy > 10.0) return 0;
      const vt = dy / 10.0;
      const tx = cx + swing * 0.22 + vt * (swing * 0.75 + Math.sin(ph - dy * 0.28) * 1.35);
      const dx = lx - tx;
      if (dy < 1.5) return Math.abs(dx) < 1.4 ? P.gold[0]! : 0;
      const hwT = dy < 7.2 ? 1.35 : 0.78;
      if (Math.abs(dx) > hwT) return 0;
      return dx < -0.25 ? P.red[1]! : dx < 0.45 ? P.red[2]! : P.red[4]!;
    });
  },
});

export interface PavSummitWindsockP {
  /** "mast": tall ceremonial kite-launch windsock & wind-gauge mast; "beacon": deck-side brass launch lantern-post w/ twin ribbons. */
  variant?: "mast" | "beacon";
  /** Horizontal wind direction (-1 streams westward toward The Peak; +1 streams eastward). */
  dir?: -1 | 1;
  /** Optional animation phase offset (0..1). */
  phase?: number;
  frame?: number;
}

/**
 * Live 8-frame East Pavilion 4F Kite Summit Launch Deck focal animation (Round 42 P22):
 * - "mast": weathered carved-stone & bronze base seated flush on the 4F timber deck, lacquered vermilion &
 *   antique-bronze summit wind-mast crowned with a gilded finial, a briskly billowing crimson-and-gold ringed
 *   silk kite-launch windsock catching the alpine gale, twin fluttering wind-gauge ribbons, and a warm glowing
 *   hexagonal brass summit lantern on an opposite bracket arm.
 * - "beacon": carved dark-lacquer & antique-bronze summit deck launch post with a warm breathing hexagonal
 *   beacon lantern + twin briskly whipping crimson-and-gold wind-teller streamers flanking the 4F arrival prow.
 */
export const pavSummitWindsock = definePainter<PavSummitWindsockP>("pav.summitwindsock", {
  bounds(p) {
    if (p.variant === "beacon") return [-56, -112, 34, 6];
    return [-96, -162, 42, 6];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const ph = ((f / 8) + (p.phase ?? 0)) * Math.PI * 2;
    const dir = p.dir ?? -1;
    const isBeacon = p.variant === "beacon";
    const flick = clamp(0.5 + 0.5 * Math.sin(ph + 0.5) + 0.16 * Math.cos(ph * 2 - 0.6), 0, 1);

    // Helper: crisp hexagonal brass-and-oiled-paper summit beacon lantern (zero exterior dot spray!)
    const drawSummitLantern = (ax: number, ay: number, swing: number, crimson: boolean): void => {
      // short suspension chain
      fill(c, ax - 4, ay - 1, ax + 4, ay + 8, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const ct = clamp((ly - ay) / 7, 0, 1);
        const dx = Math.abs(lx - (ax + swing * ct * 0.7));
        if (dx > 1.15) return 0;
        return Math.floor(ly / 2) % 2 === 0 && dx < 0.65 ? P.gold[1]! : P.ink[0]!;
      });
      const cx = ax + swing;
      const topY = ay + 6.5;
      fill(c, cx - 9, topY - 1, cx + 9, topY + 23, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const dx = lx - cx, dy = ly - topY;
        // flared antique-brass pagoda cap (0..4.5)
        if (dy >= 0 && dy < 4.5) {
          const hw = 2.0 + (dy / 4.5) * 5.6;
          if (Math.abs(dx) > hw) return 0;
          if (Math.abs(dx) > hw - 1.1 || dy > 3.5) return P.umber[5]!;
          return dx < 0.4 ? P.gold[1]! : P.bronze[2]!;
        }
        // hexagonal oiled-paper glowing lantern body (4.5..17.0)
        if (dy >= 4.5 && dy <= 17.0) {
          const bt = (dy - 4.5) / 12.5;
          const hw = 6.0 - Math.abs(bt - 0.45) * 1.6;
          if (Math.abs(dx) > hw) return 0;
          if (Math.abs(dx) > hw - 1.15) return P.umber[5]!;
          if (Math.abs(Math.abs(dx) - hw * 0.44) < 0.72) return P.bronze[3]!;
          const core = Math.hypot(dx / Math.max(1, hw * 0.85), (bt - 0.50) * 1.7);
          const lit = clamp(0.10 + core * 0.56 - flick * 0.16, 0.04, 0.88);
          if (crimson) {
            if (core < 0.34 && flick > 0.46) return P.ember[0]!;
            if (core < 0.62) return tone(P.ember, clamp(lit * 0.82, 0.06, 0.65), x, y, 0.20);
            return tone(P.red, clamp(lit + 0.10, 0.20, 0.90), x, y, 0.20);
          }
          if (core < 0.40 && flick > 0.42) return P.paper[0]!;
          if (core < 0.68) return tone(P.ember, clamp(lit * 0.68, 0.04, 0.52), x, y, 0.18);
          return tone(P.gold, clamp(lit * 0.86, 0.08, 0.78), x, y, 0.20);
        }
        // tapered brass foot (17.0..20.5)
        if (dy > 17.0 && dy <= 20.5) {
          const hw = 5.2 * (1 - ((dy - 17.0) / 3.5) * 0.55);
          if (Math.abs(dx) > hw) return 0;
          if (Math.abs(dx) > hw - 1.05 || dy > 19.5) return P.umber[5]!;
          return dx < 0.3 ? P.gold[1]! : P.bronze[2]!;
        }
        return 0;
      });
      // small fluttering crimson tassel under brass base
      fill(c, cx - 5, topY + 20, cx + 5, topY + 30, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const dy = ly - (topY + 20.2);
        if (dy < 0 || dy > 8.5) return 0;
        const vt = dy / 8.5;
        const tx = cx + swing * 0.2 + vt * (swing * 0.8 + dir * 2.2 + Math.sin(ph - dy * 0.35) * 1.3);
        const dx = lx - tx;
        if (dy < 1.4) return Math.abs(dx) < 1.3 ? P.gold[0]! : 0;
        if (Math.abs(dx) > (dy < 6 ? 1.25 : 0.72)) return 0;
        return dx < 0 ? P.red[1]! : P.red[3]!;
      });
    };

    // 1. Carved limestone & forged-bronze deck plinth seated 0px flush on the 4F timber deck (y = -13..2)
    const plinthW = isBeacon ? 10 : 12;
    fill(c, -plinthW - 1, -13, plinthW + 1, 2.5, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const vt = clamp((ly + 13) / 15, 0, 1);
      const hw = vt < 0.25 ? plinthW * 0.62 : vt < 0.72 ? plinthW * 0.82 : plinthW;
      if (Math.abs(lx) > hw) return 0;
      if (Math.abs(lx) > hw - 1.2 || ly > 1.2 || ly < -12.0) return P.umber[5]!;
      if (vt < 0.26) return lx < 0 ? P.gold[1]! : P.bronze[2]!;
      const lit = clamp(0.32 + (lx / plinthW) * 0.24 + vt * 0.22, 0.14, 0.88);
      return tone(P.stone, lit, x, y, 0.18);
    });

    const mastTop = isBeacon ? -92 : -148;
    const mastHW = isBeacon ? 2.6 : 3.2;

    // 2. Lacquered vermilion & antique-bronze summit wind-mast with bronze collar rings & gilded finial
    fill(c, -mastHW - 3, mastTop - 12, mastHW + 3, -11.5, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      // Gilded pagoda spire & wind-ball finial above mastTop
      if (ly < mastTop) {
        const ft = (mastTop - ly) / 11;
        const fhw = ft < 0.32 ? 4.2 * Math.sin((ft / 0.32) * Math.PI * 0.85 + 0.25) : Math.max(0.75, 2.4 * (1 - (ft - 0.32) / 0.68));
        if (Math.abs(lx) > fhw) return 0;
        if (Math.abs(lx) > fhw - 0.95 && ft < 0.65) return P.umber[5]!;
        return lx < 0.3 ? P.gold[0]! : P.bronze[2]!;
      }
      const mt = clamp((ly - mastTop) / (-12 - mastTop), 0, 1);
      const hw = mastHW * (0.82 + mt * 0.24);
      const isCollar = mt < 0.05 || Math.abs(mt - 0.26) < 0.028 || Math.abs(mt - 0.58) < 0.028 || mt > 0.94;
      const cw = isCollar ? hw + 1.0 : hw;
      if (Math.abs(lx) > cw) return 0;
      if (Math.abs(lx) > cw - 1.05) return P.umber[5]!;
      if (isCollar) return lx < 0.2 ? P.gold[1]! : P.bronze[2]!;
      return tone(P.red, clamp(0.28 + (lx / hw) * 0.28 + mt * 0.16, 0.16, 0.90), x, y, 0.18);
    });

    if (isBeacon) {
      // Compact carved curved bronze lantern arm + warm summit beacon lantern on the wind-sheltered side
      const armSide = -dir;
      const armY = mastTop + 10;
      fill(c, Math.min(0, armSide * 19), armY - 4, Math.max(0, armSide * 19), armY + 6, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const u = clamp(lx / (armSide * 17), 0, 1);
        if (lx * armSide < 0 || u > 1.05) return 0;
        const barY = armY - Math.sin(u * Math.PI) * 2.2;
        if (Math.abs(ly - barY) < 1.8) return ly < barY ? P.gold[1]! : P.umber[5]!;
        // curved scroll strut underneath
        const braceY = armY + 6.5 * (1 - u);
        if (u < 0.62 && Math.abs(ly - braceY) < 1.25) return P.bronze[3]!;
        return 0;
      });
      const bSwing = dir * 1.4 + Math.sin(ph) * 2.0;
      drawSummitLantern(armSide * 15.5, armY + 1, bSwing, false);

      // Twin briskly whipping crimson-and-gold wind-teller silk ribbons tied below the gilded finial
      const ribbons: readonly [number, number, number, "red" | "gold"][] = [
        [mastTop + 6, 40, 0.0, "red"],
        [mastTop + 15, 31, 1.85, "gold"],
      ];
      for (const [ry, rLen, rPh, colKind] of ribbons) {
        const x0 = Math.min(0, dir * (rLen + 8)), x1 = Math.max(0, dir * (rLen + 8));
        fill(c, x0, ry - 11, x1, ry + 14, (x, y) => {
          const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
          const dist = lx * dir;
          if (dist < 2.2 || dist > rLen) return 0;
          const u = (dist - 2.2) / (rLen - 2.2);
          const wave = Math.sin(u * 5.2 - ph + rPh) * (2.2 + u * 3.8) + u * u * 3.2;
          const dy = ly - (ry + wave);
          const hw = 2.6 * (1 - u * 0.48);
          if (Math.abs(dy) > hw) return 0;
          // swallowtail notch at ribbon tip
          if (u > 0.84 && Math.abs(dy) < (u - 0.84) * 10) return 0;
          if (Math.abs(dy) > hw - 0.85) return P.umber[5]!;
          const lit = clamp(0.24 + (dy / hw) * 0.24 + Math.cos(u * 5.2 - ph + rPh) * 0.16, 0.10, 0.88);
          return colKind === "red"
            ? tone(P.red, clamp(lit + 0.10, 0.16, 0.90), x, y, 0.18)
            : tone(P.gold, clamp(lit, 0.08, 0.84), x, y, 0.18);
        });
      }
      return;
    }

    // 3. "mast": Horizontal forged-bronze swivel bracket + briskly billowing ringed crimson-and-gold silk windsock!
    const sockY = mastTop + 20;
    const sockLen = 78;
    const swX = dir * 8.5;
    // Swivel hoop & tie lines connecting mast to windsock mouth
    fill(c, Math.min(0, dir * 13), sockY - 12, Math.max(0, dir * 13), sockY + 12, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const dist = lx * dir;
      if (dist < 1.5 || dist > 10.5) return 0;
      const u = (dist - 1.5) / 9.0;
      if (Math.abs(ly - (sockY - u * 8.5)) < 1.1 || Math.abs(ly - (sockY + u * 8.5)) < 1.1) return P.gold[2]!;
      // bronze mouth ring at dist ~ 9.5
      if (Math.abs(dist - 9.5) < 1.5 && Math.abs(ly - sockY) <= 9.6) return Math.abs(ly - sockY) > 7.8 ? P.umber[5]! : P.gold[1]!;
      return 0;
    });

    // Ringed crimson-gold-ivory silk koi/kite-launch windsock catching the brisk mountain gale
    const sx0 = Math.min(swX, swX + dir * (sockLen + 10));
    const sx1 = Math.max(swX, swX + dir * (sockLen + 10));
    fill(c, sx0, sockY - 22, sx1, sockY + 26, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const dist = (lx - swX) * dir;
      if (dist < 0 || dist > sockLen) return 0;
      const u = dist / sockLen;
      // lively travelling alpine wind wave along the sleeve + slight gravity sag
      const wave = Math.sin(u * 5.6 - ph) * (1.8 + u * 5.8) + Math.sin(u * 10.0 - ph * 2) * (u * 1.1) + u * u * 4.5;
      const cy = sockY + wave;
      const dy = ly - cy;
      // tapered open sleeve silhouette flaring gently into twin split tail streamers at u > 0.78
      const baseHW = 9.2 * (1 - u * 0.54) + Math.sin(u * 12 - ph) * 0.55;
      if (u > 0.78) {
        const tu = (u - 0.78) / 0.22;
        const gap = tu * 3.0;
        const tailWave = Math.sin(tu * 4.2 - ph) * 1.4;
        const topDist = Math.abs(dy + (gap + 1.5) - tailWave);
        const botDist = Math.abs(dy - (gap + 1.5) + tailWave);
        const tHW = 2.0 * (1 - tu * 0.55);
        if (topDist > tHW && botDist > tHW) return 0;
        if (topDist > tHW - 0.75 && botDist > tHW - 0.75) return P.umber[5]!;
        return topDist <= tHW ? tone(P.gold, 0.22 + tu * 0.28, x, y, 0.18) : tone(P.red, 0.34 + tu * 0.26, x, y, 0.18);
      }
      if (Math.abs(dy) > baseHW) return 0;
      // crisp dark umber outline & bronze mouth trim
      if (Math.abs(dy) > baseHW - 1.25 || dist < 1.8) return P.umber[5]!;
      const normY = dy / Math.max(1, baseHW); // -1 sunlit top .. +1 shadowed underside
      const ripple = Math.cos(u * 5.6 - ph) * 0.16;
      const lit = clamp(0.32 + normY * 0.30 + ripple, 0.08, 0.90);
      // alternating imperial silk bands: crimson body -> gilded band -> ivory-paper stripe -> deep vermilion -> gold cuff
      const band = Math.floor(u * 5.2);
      if (Math.abs((u * 5.2) % 1) < 0.07) return P.gold[0]!; // stitched gold ring seam!
      if (band === 1 || band === 3) return tone(P.gold, clamp(lit * 0.88, 0.08, 0.84), x, y, 0.18);
      if (band === 2) return tone(P.paper, clamp(lit * 0.76 + 0.06, 0.10, 0.82), x, y, 0.18);
      return tone(P.red, clamp(lit + 0.12, 0.16, 0.92), x, y, 0.18);
    });

    // 4. Lower bronze wind-gauge yardarm with twin briskly fluttering jade & gold silk ribbons (y = mastTop + 44)
    const yardY = mastTop + 46;
    const gaugeRibbons: readonly [number, number, number, "jade" | "gold"][] = [
      [yardY, 44, 1.2, "jade"],
      [yardY + 9, 34, 3.1, "gold"],
    ];
    for (const [ry, rLen, rPh, colKind] of gaugeRibbons) {
      const rx0 = Math.min(0, dir * (rLen + 8)), rx1 = Math.max(0, dir * (rLen + 8));
      fill(c, rx0, ry - 11, rx1, ry + 14, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const dist = lx * dir;
        if (dist < 2.5 || dist > rLen) return 0;
        const u = (dist - 2.5) / (rLen - 2.5);
        const wave = Math.sin(u * 5.8 - ph + rPh) * (1.8 + u * 4.2) + u * u * 3.8;
        const dy = ly - (ry + wave);
        const hw = 2.2 * (1 - u * 0.45);
        if (Math.abs(dy) > hw) return 0;
        if (Math.abs(dy) > hw - 0.75) return P.umber[5]!;
        const lit = clamp(0.28 + (dy / hw) * 0.24 + Math.cos(u * 5.8 - ph + rPh) * 0.14, 0.10, 0.88);
        return colKind === "jade"
          ? tone(P.jade, clamp(lit, 0.12, 0.86), x, y, 0.18)
          : tone(P.gold, clamp(lit, 0.08, 0.84), x, y, 0.18);
      });
    }

    // 5. Opposite wrought-iron bracket arm carrying a warm glowing brass-and-crimson summit launch lantern!
    const armSide = -dir;
    const armY = mastTop + 34;
    fill(c, Math.min(0, armSide * 20), armY - 4, Math.max(0, armSide * 20), armY + 7, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const u = clamp(lx / (armSide * 18), 0, 1);
      if (lx * armSide < 0 || u > 1.05) return 0;
      const barY = armY - Math.sin(u * Math.PI) * 2.2;
      if (Math.abs(ly - barY) < 1.8) return ly < barY ? P.gold[1]! : P.umber[5]!;
      const braceY = armY + 7.2 * (1 - u);
      if (u < 0.62 && Math.abs(ly - braceY) < 1.25) return P.bronze[3]!;
      return 0;
    });
    const lSwing = dir * 1.6 + Math.sin(ph + 0.7) * 2.2;
    drawSummitLantern(armSide * 16.5, armY + 1, lSwing, true);
  },
});

export interface ShiraitoStallLifeP {
  /** Building width & height matching Shiraito's `tsuji.house` (`variant: 5` mill or `6` old inn), px; anchor at bottom center. */
  w: number;
  h: number;
  variant: 5 | 6;
  /** Optional animation phase offset (0..1). */
  phase?: number;
  frame?: number;
}

/**
 * Live 8-frame atmosphere for BOTH Shiraito Village roadside cottages (`tsuji.house` variants 5 & 6, Round 43 P23):
 * - Breeze-rippling split dyed mountain doorway noren curtains (emerald-jade on the west water-mill, deep vermilion
 *   on the east old inn) with split ivory mountain-crest ring swaying organically in the chasm waterfall breeze
 *   (paired with `noNoren: true` on `tsuji.house` -> ZERO ghost doubles!).
 * - Warm breathing interior shoji lattice hearthlight strictly inside the fine 8.5x8 cedar window panes (preserving
 *   every wooden muntin pixel-exact!) + gentle breathing hearth glow inside the water-mill's open doorway!
 */
export const shiraitoStallLife = definePainter<ShiraitoStallLifeP>("shiraito.stalllife", {
  bounds(p) {
    const hw = p.w / 2;
    const porchH = 18;
    const roofH = Math.round(p.h * 0.31);
    const bodyH = p.h - roofH - porchH;
    const eaveY = -porchH - bodyH;
    return [-hw - 8, eaveY - 4, hw + 8, -porchH + 4];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const ph = ((f / 8) + (p.phase ?? 0)) * Math.PI * 2;
    const isMill = p.variant === 5;
    const hw = p.w / 2;
    const porchH = 18;
    const roofH = Math.round(p.h * 0.31);
    const bodyH = p.h - roofH - porchH;
    const eaveY = -porchH - bodyH;
    const breath = 0.5 + 0.5 * Math.sin(ph + 0.4) + 0.14 * Math.cos(ph * 2 - 0.5);

    // 1. Warm breathing interior hearthlight strictly inside the fine 8.5x8 shoji lattice window panes
    const winX0 = isMill ? hw * 0.22 : -hw + 14;
    const winX1 = isMill ? hw - 14 : -hw * 0.22;
    const wy0 = eaveY + bodyH * 0.22;
    const wy1 = eaveY + bodyH * 0.62;
    fill(c, winX0, wy0, winX1, wy1, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const vv = (ly - eaveY) / bodyH;
      if (lx < winX0 + 2 || lx > winX1 - 2 || vv < 0.245 || vv > 0.595) return 0;
      const gx = (((lx - winX0) % 8.5) + 8.5) % 8.5;
      const gy = (((ly - eaveY) % 8) + 8) % 8;
      if (gx < 1.5 || gy < 1.5) return 0;
      const cx = (winX0 + winX1) * 0.5 + Math.sin(ph) * 2.2;
      const core = Math.hypot((lx - cx) / Math.max(8, (winX1 - winX0) * 0.58), (vv - (0.46 - breath * 0.03)) * 2.05);
      const lit = clamp(0.10 + core * (0.64 - breath * 0.18), 0.04, 0.90);
      if (core < 0.26 + breath * 0.12) return breath > 0.58 ? P.paper[0]! : P.gold[0]!;
      return tone(P.ember, lit, x, y, 0.22);
    });

    // 2. Gentle breathing amber hearth radiance behind the west water-mill's open doorway (below the noren)
    const doorX = isMill ? -hw * 0.36 : hw * 0.34;
    const doorHW = Math.max(22, Math.round(p.w * 0.125));
    if (isMill) {
      fill(c, doorX - doorHW + 2, eaveY + bodyH * 0.38, doorX + doorHW - 2, -porchH - 2, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const du = (lx - (doorX - doorHW)) / (doorHW * 2);
        const vv = (ly - eaveY) / bodyH;
        if (du < 0.08 || du > 0.92 || vv > 0.98) return 0;
        const rGlow = Math.hypot((du - (0.5 + Math.sin(ph) * 0.04)) * 1.45, (vv - (0.62 - breath * 0.03)) * 1.85);
        if (rGlow > 0.72) return 0;
        const lit = clamp(0.12 + rGlow * (0.58 - breath * 0.16), 0.06, 0.86);
        return tone(P.ember, lit, x, y, 0.22);
      });
    }

    // 3. Breeze-rippling split dyed mountain doorway noren curtains (paired w/ `noNoren: true` on `tsuji.house`!)
    //    Swings gently in the chasm waterfall draft with curved parting slit, hanging cedar rod & split ivory crest ring.
    const ny0 = eaveY + bodyH * 0.155;
    const ny1 = eaveY + bodyH * 0.455;
    const nH = Math.max(24, ny1 - ny0);
    const nRamp = isMill ? P.jade : P.red;
    // Wooden noren hanging pole across top of doorway
    fill(c, doorX - doorHW + 1, ny0 - 2.2, doorX + doorHW - 1, ny0 + 1.2, (_x, y) => {
      const ly = c.ly(y + 0.5);
      return ly < ny0 - 0.6 ? P.timber[2]! : P.umber[5]!;
    });
    // Two independently fluttering silk panels (left = -1, right = +1)
    for (const side of [-1, 1] as const) {
      const pPh = ph + (side < 0 ? 0 : 0.65);
      const px0 = side < 0 ? doorX - doorHW + 2.5 : doorX + 1.0;
      const px1 = side < 0 ? doorX - 1.0 : doorX + doorHW - 2.5;
      const pW = Math.max(8, px1 - px0);
      fill(c, px0 - 7, ny0, px1 + 7, ny1 + 6, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const vt = (ly - ny0) / nH;
        if (vt < 0 || vt > 1.08) return 0;
        // Chasm waterfall breeze blows subtly eastward (+1) with rhythmic billow & parted center slit
        const wind = (1.6 + Math.sin(pPh) * 2.8 + Math.sin(pPh * 2 - vt * 3.8) * 1.1) * vt * vt;
        const part = side * (0.6 + Math.max(0, Math.sin(pPh + 0.3)) * 1.6) * Math.max(0, vt - 0.16);
        const hemLift = (1 - Math.abs(Math.sin(pPh) * 0.12)) - Math.sin(pPh - side * 0.5) * 0.045;
        if (vt > hemLift) return 0;
        const ux = (lx - (px0 + wind + part)) / pW;
        if (ux < 0 || ux > 1) return 0;
        // Crisp dark outline & top rod tie-loops
        if (ux < 0.08 || ux > 0.92 || vt > hemLift - 0.07) return P.umber[5]!;
        if (vt < 0.08) return ux > 0.18 && ux < 0.82 && Math.floor(ux * 6) % 2 === 0 ? P.umber[5]! : 0;
        // Split ivory mountain-ring crest centered across the two panels
        const fullU = side < 0 ? ux * 0.48 : 0.52 + ux * 0.48;
        const crest = Math.hypot((fullU - 0.5) * (doorHW * 2), (vt - 0.52) * nH);
        if (Math.abs(crest - 6.2) < 1.35) return P.paper[1]!;
        // Sculpted cloth fold highlight/shadow riding the live breeze wave
        const fold = Math.sin(vt * 4.5 - pPh) * 0.14;
        const baseShade = isMill ? 0.40 : 0.48;
        const lit = clamp(baseShade + fullU * 0.22 + (vt < 0.22 ? 0.14 : 0) + fold, 0.20, 0.92);
        return tone(nRamp, lit, x, y, 0.20);
      });
    }
  },
});

// --- the flume's mouth on Tsuji's street: what holds its top ---------------------------------------------------

export interface FlumeHeadP {
  /** Toward the flume's next bed point from its mouth (the anchor, on the deck at the mouth), px. */
  dx: number;
  dy: number;
  /** The trough's half thickness across its line, px. */
  half: number;
}

/**
 * (Dex 12-09: "some parts that dont make sense a string connects to nothing") The flume's top used to end in a square
 * cut at the deck's front edge, under an unbroken balustrade, nothing holding it: a board stabbed through the bridge.
 * Now a timber intake box stands on the deck over its mouth (the trough leaves from under its lip), an iron strap
 * hangs it from a bolt plate on the cornice, and a cedar knee-brace bolted into the masonry props it lower down.
 */
export const flumeHead = definePainter<FlumeHeadP>("yuemen.flumehead", {
  bounds() {
    return [-46, -36, 56, 150];
  },
  paint(c, p) {
    const len = Math.max(1, Math.hypot(p.dx, p.dy));
    const ux = p.dx / len, uy = p.dy / len;
    // the trough's underside faces down and back (away from its open top)
    const nx = -uy, ny = ux;
    const under = nx < 0 ? [nx, ny] : [-nx, -ny];
    const H = p.half;
    const along = (lx: number, ly: number): [number, number] => [lx * ux + ly * uy, lx * nx + ly * ny];
    // a timber member from (x0, y0) to (x1, y1), half thickness t: dark contour, lit top edge, grain
    const beam = (x0: number, y0: number, x1: number, y1: number, t: number): void => {
      const bl = Math.hypot(x1 - x0, y1 - y0), tx = (x1 - x0) / bl, ty = (y1 - y0) / bl;
      let bnx = -ty, bny = tx;
      if (bny < 0) { bnx = -bnx; bny = -bny; }
      fill(c, Math.min(x0, x1) - t - 2, Math.min(y0, y1) - t - 2, Math.max(x0, x1) + t + 2, Math.max(y0, y1) + t + 2, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const s = (lx - x0) * tx + (ly - y0) * ty, n = (lx - x0) * bnx + (ly - y0) * bny;
        if (s < 0 || s > bl || Math.abs(n) > t) return 0;
        if (Math.abs(n) > t - 1.1 || s < 1 || s > bl - 1) return P.umber[5]!;
        return tone(P.timber, clamp(0.36 + (n / t) * 0.3 + (hash(Math.floor(s / 7), 3, 617) - 0.5) * 0.12, 0.14, 0.9), x, y, 0.2);
      });
    };
    // an iron bolt plate on the stone, w x h centred at (cx, cy), two rivets
    const plate = (cx: number, cy: number, w: number, h: number): void => {
      fill(c, cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, (x, y) => {
        const lx = c.lx(x + 0.5) - cx, ly = c.ly(y + 0.5) - cy;
        if (Math.abs(lx) > w / 2 - 1 || Math.abs(ly) > h / 2 - 1) return P.umber[5]!;
        if (Math.abs(lx) < 1.2 && Math.abs(Math.abs(ly) - h * 0.25) < 1.1) return P.bronze[1]!;
        return ly < -h / 2 + 2 ? P.lacquer[2]! : P.lacquer[3]!;
      });
    };

    // 1. Round 86 (W-HUNT-86-07): Heavy twin-chord braced Song cedar knee-corbel + riveted iron masonry anchor plates
    // (replaces the thin single horizontal stick strut at Tsuji 387 H!)
    const tb = 98;
    const bx1 = ux * tb + under[0]! * (H + 0.5), by1 = uy * tb + under[1]! * (H + 0.5);
    const bx0 = bx1 - 52, by0 = Math.min(by1 + 10, 104);
    beam(bx0, by0, bx1, by1, 4.4);
    beam(bx0, by0 - 24, bx1 - ux * 32, by1 - uy * 32, 3.6);
    beam(bx0 + 18, by0 - 16, bx1 - ux * 12, by1 - uy * 12, 2.8);
    plate(bx0, by0, 11, 14);
    plate(bx0, by0 - 24, 10, 12);

    // 2. Forged iron collar strap round the aqueduct chute + twin riveted anchor brackets onto viaduct cornice
    const ts = 30;
    fill(c, -40, -4, 52, 62, (x, y) => {
      const [s, n] = along(c.lx(x + 0.5), c.ly(y + 0.5));
      if (Math.abs(s - ts) > 2.2 || Math.abs(n) > H + 1.5) return 0;
      return Math.abs(s - ts) > 1.2 || Math.abs(n) > H + 0.4 ? P.umber[5]! : n * under[1]! < 0 ? P.bronze[1]! : P.lacquer[3]!;
    });
    const hx = ux * ts + under[0]! * (H + 1), hy = uy * ts + under[1]! * (H + 1);
    const px = hx - 14, py = 9;
    plate(px, py, 10, 11);
    beam(px, py, hx, hy, 2.2);

    // 3. Round 86 (W-HUNT-86-07): Carved cool-granite & bronze-strapped dark-cedar Song aqueduct sluice headgate
    // seated flush into Tsuji's stone bridge balustrade (replaces the tiny flat tan #c29b58 box!)
    const X0 = -42, X1 = Math.ceil(ux * 4 + H / Math.max(0.3, uy)) + 10, Y0 = -30, Y1 = 10;
    fill(c, X0 - 4, Y0 - 12, X1 + 4, Y1 + 2, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      // Flanking dressed-granite cheek piers with carved cloud caps anchoring the sluice gate to the balustrade
      const leftPier = lx >= X0 - 4 && lx <= X0 + 9;
      const rightPier = lx >= X1 - 9 && lx <= X1 + 4;
      if ((leftPier || rightPier) && ly >= Y0 - 10 && ly <= Y1 + 1) {
        const px0 = leftPier ? X0 - 4 : X1 - 9;
        const px1 = leftPier ? X0 + 9 : X1 + 4;
        const cap = ly < Y0 - 4;
        if (cap && (lx < px0 + 1 || lx > px1 - 1)) return 0;
        const edge = lx < px0 + 1.1 || lx > px1 - 1.1 || ly < Y0 - 9.0 || ly > Y1 - 0.2;
        if (edge) return P.karst[8]!;
        if (Math.abs(ly - (Y0 - 4)) < 1.1) return P.karst[7]!;
        const courseY = ((ly - Y0) % 10 + 10) % 10;
        if (!cap && courseY < 1.1) return P.karst[7]!;
        const u = (lx - px0) / Math.max(1, px1 - px0);
        const lit = clamp(0.24 + u * 0.30 + (cap ? -0.10 : 0) + (hash(Math.floor(ly / 10), leftPier ? 1 : 2, 623) - 0.5) * 0.14, 0.10, 0.78);
        return tone(P.stone, lit, x, y, 0.14);
      }
      if (lx < X0 + 9 || lx > X1 - 9 || ly < Y0 - 3 || ly > Y1) return 0;
      // Overhead sculpted bronze-capped timber gate lintel & sluice wheel-rod
      if (ly < Y0 + 1) {
        if (ly < Y0 - 1.8) return P.umber[5]!;
        return lx < (X0 + X1) * 0.5 ? P.timber[2]! : P.timber[3]!;
      }
      if (ly > Y1 - 1.2) return P.umber[5]!;
      // Shimmering foaming jade water spilling smoothly over the bronze-lipped weir notch into the chute!
      const weirX = lx > X0 + 14 && lx < X1 - 14;
      if (weirX && ly >= Y0 + 1 && ly < Y0 + 7) {
        const wN = vnoise(lx * 0.35, ly * 0.45, 629);
        if (ly < Y0 + 2.5) return wN > 0.45 ? P.cloud[0]! : P.cloud[1]!;
        return wN > 0.52 ? P.jade[0]! : P.jade[1]!;
      }
      // Heavy forged-iron horizontal cinch strap with bronze rivets
      if (Math.abs(ly - (Y0 + 16)) < 2.1 || Math.abs(ly - (Y0 + 28)) < 1.8) {
        if (Math.abs(ly - (Y0 + 16)) > 1.3 && Math.abs(ly - (Y0 + 28)) > 1.1) return P.umber[5]!;
        const riv = (((lx + 100) % 12) + 12) % 12;
        return riv < 2.2 ? P.gold[1]! : P.lacquer[3]!;
      }
      // Deep weathered dark-cedar horizontal sluice gate boards with plank grooves & wood grain
      const board = Math.floor((ly - (Y0 + 1)) / 8.5);
      const inB = (ly - (Y0 + 1)) - board * 8.5;
      if (inB < 1.1) return P.umber[5]!;
      const grainW = (vnoise(lx * 0.22, ly * 0.7, 631 + board) - 0.5) * 0.18;
      return tone(P.timber, clamp(0.42 + board * 0.09 + grainW, 0.22, 0.88), x, y, 0.16);
    });
  },
});
