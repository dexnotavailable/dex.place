// The Prize Court on the prow (GDK 5.1, A.3), in the morning: the paved arena with the great
// inked seal lying on it, its masonry foundation (a gold-figured frieze, pilasters, courses
// stepping down onto the karst), the gatehouse porch built against the hall's east wall, the
// Prize Board under its release banner, Bao's gong tower with the great bronze gong (a sprite
// that swings when struck), stone lantern pillars, the Prow Stair's mouth framed by newel
// posts, and at the tip a bench and a stone rail where the land falls away.
//
// Daylight from the upper left (COURT_LIGHT): lit faces up and left, shadows down and right.

import { definePainter, type PaintCtx } from "../../painter.ts";
import { bayer4 } from "../../raster.ts";
import { P } from "../../palette.ts";
import { paintPodium } from "./court-stone.ts";
import { paintFoundation } from "./court-found.ts";
import { COURT_LIGHT } from "./lights.ts";
import { tileRoof } from "./furniture.ts";
import { cloudScroll, plumCrest, rosette, text, textWidth, trophy } from "./signs.ts";
import { M, LitField, bevel, clamp, colBase, cyl, face, fbm, grain, hash, keep, lathe, mt, rect, tn, vnoise, type Ramp } from "./kit.ts";

const H = 96;
const SIDE = -1; // the sun is up and to the left

const lacq = M.lacqDay;
const day = (k = 0.92): number => k;

function woodBox(c: PaintCtx, x0: number, y0: number, x1: number, y1: number, ramp: Ramp, seed: number, lo = 0.1, hi = 1, bev = 3, k = 0.92): void {
  const w = x1 - x0, h = y1 - y0;
  rect(c, x0, y0, x1, y1, (X, Y, lx, ly) => {
    const [nx, ny] = bevel((lx - x0) / w, (ly - y0) / h, bev / w, bev / h);
    return mt(ramp, face(k, SIDE, nx, ny) + grain(lx, ly, seed, h > w) * 0.08, X, Y, lo, hi);
  });
}

function fitting(c: PaintCtx, x: number, y: number, sx: number, sy: number, s = 7): void {
  rect(c, Math.min(x, x + sx * s), Math.min(y, y + sy * s), Math.max(x, x + sx * s), Math.max(y, y + sy * s), (X, Y, lx, ly) => {
    const dx = Math.abs(lx - x), dy = Math.abs(ly - y);
    if (dx > 2.4 && dy > 2.4) return 0;
    return mt(M.gold, face(day(), SIDE, sx * 0.3, -sy * 0.3) * 1.05, X, Y, 0.0, 1);
  });
}

// ---------------------------------------------------------------------------
// The arena's floor surface (P3): paving receding from the stands to the play line, the great
// seal lying on it (an ink ring, a square seal, its script left in the stone)
// ---------------------------------------------------------------------------
export interface CourtFloorP {
  w: number;
  /** Plane px per H; how far down it runs. */
  u: number;
  below: number;
  /** The seal's centre (local px) and its radius (px across). */
  seal: [number, number];
}

export const courtFloor = definePainter<CourtFloorP>("court.floor", {
  bounds(p) {
    return [0, -p.below - 0.6 * H, p.w, 2];
  },
  paint(c, p) {
    // (hall loop round 2, W2-10: round 1's receding paving with diagonal shadows was a 3D top) the
    // floor is the walk line seen edge-on; the band behind it is the stands' podium, face-on (court-stone.ts)
    paintPodium(c, { w: p.w, below: p.below });
  },
});

// ---------------------------------------------------------------------------
// The foundation (play): the floor's coping (the walk line), a frieze of gold cartouches on
// grey stone, pilasters, courses stepping down; its foot follows the rock it is built on
// ---------------------------------------------------------------------------
export interface FoundationP {
  w: number;
  /** Depth of the masonry below the floor line (px) at each end and in the middle. */
  depth: number;
  /** The stairwell's mouth (local x range) where the coping breaks and the walls return. */
  well?: [number, number];
  /** Pilasters (local x). */
  pilasters: number[];
  /** (hall loop round 1) Where the frieze breaks for its one carved panel (local x; default 0.36 of w). */
  centre?: number;
  /** (round 5) When true, paints only the western palace-to-court seam transition over op.palace's terrace edge. */
  seamOnly?: boolean;
}

export const foundation = definePainter<FoundationP>("court.foundation", {
  bounds(p) {
    if (p.seamOnly) return [-0.75 * H, -4, 0.72 * H, p.depth + 0.8 * H];
    return [-0.85 * H, -4, p.w + 6, p.depth + 0.8 * H];
  },
  paint(c, p) {
    // (hall loop round 2, W2-11: round 1's was a uniform ashlar tile under a stamped frieze) chunks, never a
    // tile (court-found.ts)
    paintFoundation(c, p);
  },
});

// ---------------------------------------------------------------------------
// The gatehouse porch: vermilion posts on stone bases, a lacquer lintel, the doors ajar with
// the hall's warm light between them, its own small tiled roof against the hall's wall
// ---------------------------------------------------------------------------
export interface GateP {
  /** Width of the porch and the height of its doors (px); the anchor is its west end on the floor. */
  w: number;
  h: number;
}

export const gatehouse = definePainter<GateP>("court.gatehouse", {
  bounds(p) {
    return [-0.5 * H, -p.h - 1.4 * H, p.w + 0.6 * H, 4];
  },
  paint(c, p) {
    const W = p.w, D = p.h;
    const lf = new LitField(COURT_LIGHT, undefined, 16);
    void lf;
    // the wall the doors sit in: dark lacquer panels behind
    woodBox(c, 0, -D - 0.6 * H, W, 0, lacq, 3, 0.25, 1, 2);
    // (round 5: rebuilt flat polka-dot board into full built doors matching west doors — stiles, rails, raised
    // beveled lower panels, domed shaded bronze/gold studs with drop shadows, lion-head ring knockers, lintel
    // shadow, hand-push wear, stone threshold, and a deep warm ajar seam)
    const d0 = 0.2 * W, d1 = 0.8 * W, dW = d1 - d0, dcx = (d0 + d1) / 2, leafW = dW / 2;
    const stile = Math.max(4, leafW * 0.1), rail = Math.max(5, D * 0.06);
    const lock0 = D * 0.58, lock1 = lock0 + rail * 0.9, low1 = D - rail * 1.5;
    const cols = 4, rows = 5;
    rect(c, d0, -D, d1, 0, (X, Y, lx, ly) => {
      const y = ly + D, v = y / D;
      const li = Math.abs(lx - dcx), lu = leafW - li;
      const sideS = lx < dcx ? -1 : 1;
      // ajar center gap: warm hall glow receding into shadowed interior depth (not a flat orange stripe)
      if (li < 4.2) {
        const edgeDark = li > 2.8;
        if (edgeDark) return tn(M.ink, 0.0, X, Y, 0);
        const depthFade = Math.abs(li / 2.8) * 0.45 + (1 - v) * 0.35;
        return tn(M.glow, clamp(0.32 + depthFade, 0, 1), X, Y, 0.35);
      }
      // deep two-step morning cast shadow from the heavy lintel overhead
      const lintel = y < D * 0.06 ? -0.34 : y < D * 0.14 + Math.sin(lx * 0.3) * 0.6 ? -0.18 : 0;
      // shadowed jamb rebate thickness
      if (lu < 3.5) return lu > 2.2 ? mt(M.verm, face(0.9, SIDE) * 0.72 + lintel, X, Y, 0.2, 1) : mt(M.verm, 0.24 + lintel, X, Y, 0.35, 1);
      // door frame: proud stiles and top / lock / bottom rails
      const inStile = lu < 3.5 + stile || li < 4.2 + stile * 0.8;
      const inRail = y < rail || (y > lock0 && y < lock1) || y > low1;
      if (inStile || inRail) {
        const ein = Math.min(Math.abs(lu - 3.5 - stile), Math.abs(li - 4.2 - stile * 0.8), Math.abs(y - rail), Math.abs(y - lock0), Math.abs(y - lock1), Math.abs(y - low1));
        const arris = ein < 1.2 ? 0.1 : 0;
        const turn = sideS < 0 ? 0.04 : -0.06;
        return mt(M.verm, face(0.92, SIDE) * 0.76 + turn + arris + lintel + grain(lx, ly, 23, !inRail) * 0.05, X, Y, 0.2, 1);
      }
      // hand-push wear near center seam
      const handZone = Math.max(0, 1 - Math.abs(y - D * 0.56) / (D * 0.13)) * Math.max(0, 1 - li / (leafW * 0.44));
      if (handZone > 0 && fbm(lx * 0.14, ly * 0.14, 37, 2) < handZone * 0.7 - 0.1) return mt(M.wood, face(0.9, SIDE) * 0.66 + lintel, X, Y, 0.25, 1);
      const px0 = sideS < 0 ? d0 + 3.5 + stile : dcx + 4.2 + stile * 0.8;
      const px1 = sideS < 0 ? dcx - 4.2 - stile * 0.8 : d1 - 3.5 - stile;
      // lower raised beveled panel
      if (y > lock1 && y < low1) {
        const e = Math.min(lx - px0, px1 - lx, y - lock1, low1 - y);
        if (e < 3.8) {
          const topLeft = Math.min(lx - px0, y - lock1) < Math.min(px1 - lx, low1 - y);
          return mt(M.verm, face(0.92, SIDE) * (topLeft ? 0.96 : 0.46) + lintel, X, Y, 0.2, 1);
        }
        return mt(M.verm, face(0.92, SIDE) * 0.72 + lintel + grain(lx, ly, 29, false) * 0.04 + (y > low1 - 6 ? -0.08 : 0), X, Y, 0.2, 1);
      }
      // upper studded field: domed shaded studs with lower-right cast shadows
      const fw = Math.max(8, px1 - px0), fh = Math.max(8, lock0 - rail);
      const fu = (lx - px0) / fw, fv = (y - rail) / fh;
      const gi = Math.round(fu * cols - 0.5), gj = Math.round(fv * rows - 0.5);
      const sx = px0 + ((gi + 0.5) / cols) * fw, sy = rail + ((gj + 0.5) / rows) * fh;
      const ddx = lx - sx, ddy = y - sy, sr2 = 2.6;
      if (gi >= 0 && gi < cols && gj >= 0 && gj < rows) {
        const sd = Math.hypot(ddx, ddy);
        if (sd < sr2) {
          const lit = -(ddx + ddy) / (sr2 * 1.4);
          return mt(M.gold, face(0.95, SIDE) * (0.62 + lit * 0.5) + (lit > 0.42 ? 0.16 : 0) + lintel * 0.5, X, Y, 0.05, 1);
        }
        if (Math.hypot(ddx - 1.3, ddy - 1.5) < sr2 && ddx > -0.4 && ddy > -0.4) return mt(M.verm, face(0.9, SIDE) * 0.42 + lintel, X, Y, 0.25, 1);
      }
      // bronze lion-head knockers with golden rings near the seam
      const rx = dcx + sideS * leafW * 0.26, ry = D * 0.49;
      const rd = Math.hypot(lx - rx, y - ry);
      if (rd < 9.5 && rd > 6.5 && y > ry) return mt(M.gold, face(0.95, SIDE, (lx - rx) / 9.5, 0.3), X, Y, 0.05, 1);
      if (Math.hypot(lx - rx, y - ry + 4) < 7) return mt(M.bronze, face(0.95, SIDE, (lx - rx) / 7, (y - ry) / 7), X, Y, 0.08, 1);
      return mt(M.verm, face(0.92, SIDE, sideS < 0 ? -0.15 : 0.35, 0) * 0.72 + lintel + grain(lx, ly, 5, false) * 0.05, X, Y, 0.2, 1);
    });
    // stone threshold step at the door foot
    rect(c, d0 - 6, -10, d1 + 6, 0, (X, Y, _lx, ly) => mt(M.stone, face(0.95, SIDE, 0, ly < -7 ? -0.9 : 0.3) * (ly < -7 ? 1.15 : 0.85), X, Y, 0.08, 1));
    // posts on stone bases
    for (const px of [0.1 * W, 0.9 * W]) {
      colBase(c, px, 0.13 * H, 0.42 * H, 0.95, SIDE, 7);
      lathe(c, px, -D - 0.6 * H, -0.42 * H, () => 0.13 * H, (X, Y, u, _lx, ly) => {
        const band = -ly > D + 0.3 * H || (-ly > 1.0 * H && -ly < 1.15 * H);
        return band ? mt(M.gold, cyl(0.95, u, SIDE), X, Y, 0.05, 1) : mt(M.verm, cyl(0.95, u, SIDE, 0.15) * 0.85, X, Y, 0.1, 1);
      });
    }
    // the lintel with a plaque, then the roof
    woodBox(c, -0.1 * W, -D - 0.6 * H, 1.1 * W, -D - 0.25 * H, lacq, 9, 0.1, 1, 3);
    rect(c, 0.3 * W, -D - 0.56 * H, 0.7 * W, -D - 0.29 * H, (X, Y, lx, ly) => {
      const u = (lx - 0.3 * W) / (0.4 * W), v = (ly + D + 0.56 * H) / (0.27 * H);
      if (u < 0.05 || u > 0.95 || v < 0.1 || v > 0.9) return mt(M.gold, face(0.9, SIDE) * 0.95, X, Y, 0.05, 1);
      return mt(lacq, 0.4, X, Y, 0.1, 1);
    });
    // (round 2, W1-2: no pseudo-script) the plaque's mark: the hall's plum-blossom crest between two cloud scrolls
    {
      const pcx = Math.round(0.5 * W), pcy = Math.round(-D - 0.425 * H), r = Math.max(6, Math.round(0.27 * H * 0.8 / 2 - 1));
      plumCrest(c, pcx, pcy, r, (X, Y) => mt(M.gold, 0.92, X, Y, 0.05, 1), (X, Y) => mt(lacq, 0.25, X, Y, 0.1, 1), (X, Y) => mt(M.gold, 1.1, X, Y, 0.05, 1));
      const tail = Math.max(4, 0.2 * W - r - 12);
      cloudScroll(c, Math.round(0.3 * W + 7), pcy - 1, 3, 1, tail, (X, Y) => mt(M.gold, 0.85, X, Y, 0.05, 1));
      cloudScroll(c, Math.round(0.7 * W - 7), pcy - 1, 3, -1, tail, (X, Y) => mt(M.gold, 0.85, X, Y, 0.05, 1));
    }
    tileRoof(c, new LitField(COURT_LIGHT, undefined, 16), SIDE, -0.45 * W, 1.45 * W, -D - 0.6 * H, 0.75 * H, 3);
  },
});

// ---------------------------------------------------------------------------
// The Prize Board: a black-lacquer board on legs, a small roof, one gold-framed plaque per
// product with its champion's emblem; over it on two poles the newest release's banner
// ---------------------------------------------------------------------------
export interface BoardP {
  plaques: string[];
}

/**
 * (hall loop round 2, W2-14: round 1's red blob face and purple cone hat read as clip art) each product's
 * mark as an enamel seal: a round gold bezel lit from the upper left with a glint on its shoulder, a glossy
 * enamel field (its own sheen arc, darker toward the lower right), the mark raised in it in gold wire and
 * enamel. dexClient: the guardian lion's head (the banner's lion, the same drawing) on red enamel; dexCode:
 * Yuki's crooked mage hat in violet enamel, her red gem on its band, frost glints round it, on ice-blue.
 */
function emblem(c: PaintCtx, id: string, cx: number, cy: number, s: number): void {
  const R = 15 * s, RIM = Math.max(3, 0.16 * R);
  const lion = id === "dexclient";
  const FIELD: Ramp = lion ? M.verm : [P.blue[0]!, P.blue[1]!, P.blue[2]!, P.blue[3]!, P.blue[4]!, P.ink[1]!];
  // Yuki's hat in the field's unit coords: the brim's ellipse, the cone leaning, its tip bent over
  const hatCone = (u: number, v: number): boolean => {
    if (v > 0.3 || v < -0.72) return false;
    const t = (0.3 - v) / 1.02; // 0 at the brim .. 1 at the tip
    const axis = 0.06 + t * t * 0.32;
    return Math.abs(u - axis) < 0.3 * (1 - t) + 0.03;
  };
  const hatBrim = (u: number, v: number): boolean => Math.hypot(u / 0.66, (v - 0.33) / 0.12) < 1;
  const inHat = (u: number, v: number): boolean => hatCone(u, v) || hatBrim(u, v);
  rect(c, cx - R - 1, cy - R - 1, cx + R + 1, cy + R + 1, (X, Y, lx, ly) => {
    const dx = lx - cx, dy = ly - cy, d = Math.hypot(dx, dy);
    if (d > R) return 0;
    const nx = dx / R, ny = dy / R;
    if (d > R - RIM) {
      // the bezel: rounded, so it faces up-left on the upper left and away on the lower right
      const t = (d - (R - RIM)) / RIM;
      if (t < 0.18) return mt(M.gold, 0.32, X, Y, 0.1, 1);
      const roll = (t - 0.55) * 1.6;
      const lit = face(0.98, SIDE, nx * roll, ny * roll) * 1.02;
      if (Math.abs(Math.atan2(ny, nx) + 2.3) < 0.18 && t > 0.4 && t < 0.75) return mt(M.paper, 1.1, X, Y, 0.0, 1);
      return mt(M.gold, lit, X, Y, 0.0, 1);
    }
    const f = R - RIM;
    const u = dx / f, v = dy / f;
    // the enamel's gloss: a sheen arc along the upper left inside the bezel, a darker lower right
    const sheen = Math.abs(Math.hypot(u + 0.12, v + 0.12) - 0.86) < 0.06 && u + v < -0.5;
    const field = (): number => {
      if (sheen) return lion ? mt(M.verm, 1.0, X, Y, 0.0, 1) : mt(FIELD, 1.05, X, Y, 0.0, 1);
      return mt(FIELD, 0.72 - (u + v) * 0.14 - Math.hypot(u, v) * 0.08, X, Y, lion ? 0.15 : 0.05, 1, 0.3);
    };
    if (lion) {
      const st = lionThread(u / 0.66, (v + 0.02) / 0.6, lx, ly, 0.9, X, Y);
      return st || field();
    }
    // Yuki's hat: violet enamel in gold wire, lit up and left; its band gold with her red gem
    const wire = inHat(u, v) && !(inHat(u - 0.07, v) && inHat(u + 0.07, v) && inHat(u, v - 0.07) && inHat(u, v + 0.07));
    if (wire) return mt(M.gold, face(0.95, SIDE, -0.3, -0.3) * 0.95, X, Y, 0.0, 1);
    if (hatBrim(u, v)) return mt(P.violet, face(0.95, SIDE, u * 0.6, -0.2) * 0.8 - (v > 0.36 ? 0.12 : 0), X, Y, 0.0, 1);
    if (hatCone(u, v)) {
      const band = v > 0.1 && v < 0.24;
      if (band) return Math.hypot(u - 0.08, v - 0.17) < 0.09 ? mt(M.verm, Math.hypot(u - 0.05, v - 0.14) < 0.03 ? 1.1 : 0.85, X, Y, 0.0, 1) : mt(M.gold, 0.85, X, Y, 0.0, 1);
      const t = (0.3 - v) / 1.02, axis = 0.06 + t * t * 0.32;
      const across = (u - axis) / (0.3 * (1 - t) + 0.03);
      return mt(P.violet, face(0.95, SIDE, across * 0.8, -0.2) * 0.9, X, Y, 0.0, 1);
    }
    // frost glints in the field: small four-point stars
    for (const [sx, sy, sr] of [[-0.55, -0.32, 0.13], [0.55, -0.55, 0.09], [-0.4, 0.62, 0.08]] as const) {
      const ax = Math.abs(u - sx), ay = Math.abs(v - sy);
      if ((ax < 0.02 && ay < sr) || (ay < 0.02 && ax < sr) || ax + ay < 0.035) return mt(P.snow, 1.0 - (ax + ay) * 2, X, Y, 0.0, 1);
    }
    return field();
  });
}

/**
 * (hall loop round 2, W2-13: round 1's dot-eyed, grid-toothed mask read as a cartoon) the guardian lion's
 * head, embroidered on the release banner (and raised on the dexClient seal) in the gacha idiom: a mane
 * of snail-shell curls in two rings with a curled beard under the chin, a heavy carved brow, fierce
 * slanted eyes with gold irises, a broad nose with flared nostrils, curled cheeks, an open mouth with
 * fangs, a tongue; a small bronze jewel on the brow. Gold satin on red lacquer, every part in thread
 * (stitch grooves along its own direction), lit by the cloth's fold under it. (u, v) is the cloth point
 * in the face's unit circle; 0 where the head isn't.
 */
function lionThread(u: number, v: number, lx: number, ly: number, lit: number, X: number, Y: number): number {
  const r = Math.hypot(u, v);
  const groove = (dir: number): number => ((((lx * dir + ly) % 3) + 3) % 3 < 1 ? -0.07 : 0);
  const gold = (k: number): number => mt(M.gold, lit * k, X, Y, 0.12, 1);
  const red = (k: number): number => mt(M.verm, lit * k, X, Y, 0.2, 1);
  // a snail-shell curl at (cu, cv), radius cr: gold coils, its spiral groove red lacquer, lit up and left
  const curl = (cu: number, cv: number, cr: number): number => {
    const du = u - cu, dv = v - cv, d = Math.hypot(du, dv) / cr;
    if (d > 1) return 0;
    const sp = (((Math.atan2(dv, du) / (Math.PI * 2) + d * 1.9) % 1) + 1) % 1;
    if (sp < 0.27 && d > 0.15) return red(0.5 - d * 0.1);
    return gold(0.95 - (du + dv) / cr * 0.18 - d * 0.12);
  };
  // --- the face (drawn over the mane's inner ring)
  if (r < 0.9 && v > -0.95) {
    // the jewel on the brow
    const jr = Math.hypot(u, v + 0.6);
    if (jr < 0.11) return mt(M.bronze, lit * (jr < 0.04 ? 1.15 : u + v + 0.6 < 0 ? 1.0 : 0.65), X, Y, 0.0, 1);
    if (jr < 0.15) return gold(0.55);
    // the brow: two heavy ridges arching over the eyes, lit along their tops, a shadow under them
    const au = Math.abs(u);
    if (au > 0.06 && au < 0.74) {
      const vb = -0.27 - 0.11 * Math.sin(Math.PI * Math.min(1, (au - 0.06) / 0.68));
      const dv = v - vb;
      if (dv > -0.07 && dv < 0.06) return gold(dv < -0.03 ? 1.08 : 0.82 + groove(1.4) * 0.5);
      if (dv >= 0.06 && dv < 0.1) return red(0.42);
    }
    // (round 3, W2-11: dot eyes) the eyes: big almonds, fierce (outer corners up), a heavy ink upper lid that
    // sweeps out past the corner, a gold iris filling most of the eye, a slit pupil, a glint; the white only at
    // the inner corner
    for (const sgn of [-1, 1]) {
      const du = u - sgn * 0.34, dv = v + 0.1 + du * 0.45 * sgn;
      const e = (du / 0.24) ** 2 + (dv / 0.11) ** 2;
      const lid = dv < -0.04 && dv > -0.16 && Math.abs(du + sgn * 0.03) < 0.27 && e < 2.1 && e > 0.55;
      if (lid) return tn(M.ink, 0.0, X, Y, 0);
      if (e < 1) {
        if (e > 0.7 && dv > 0) return tn(M.ink, 0.3, X, Y, 0);
        if (Math.abs(du) < 0.022 && Math.abs(dv) < 0.075) return tn(M.ink, 0.0, X, Y, 0);
        if (Math.hypot(du + 0.05 * sgn, dv + 0.035) < 0.025) return mt(M.paper, 1.1, X, Y, 0.0, 1);
        if (Math.abs(du) < 0.16) return mt(M.gold, 1.0 - Math.abs(du) * 1.5 - (dv < -0.02 ? 0.2 : 0), X, Y, 0.0, 1);
        return du * sgn < 0 ? mt(M.paper, lit * 0.85, X, Y, 0.1, 1) : mt(M.gold, 0.6, X, Y, 0.1, 1);
      }
    }
    // the cheeks: a curl on each side
    for (const sgn of [-1, 1]) {
      const k = curl(sgn * 0.6, 0.18, 0.2);
      if (k) return k;
    }
    // the mouth: open, an ink lip line round it, fangs down from the top and up from the bottom, a tongue
    if (v > 0.33 && v < 0.82) {
      const t = (v - 0.33) / 0.49;
      const half = 0.46 * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2 * 0.55));
      if (au < half) {
        if (au > half - 0.045 || t < 0.06 || t > 0.95) return tn(M.ink, 0.3, X, Y, 0);
        // the fangs: two long ones from the top, two short from the bottom
        if (Math.abs(au - 0.27) < 0.055 * (1 - (t - 0.06) / 0.45) && t < 0.5) return mt(M.paper, lit * (u < 0 ? 1.05 : 0.85), X, Y, 0.0, 1);
        if (Math.abs(au - 0.17) < 0.045 * (1 - (0.95 - t) / 0.32) && t > 0.62) return mt(M.paper, lit * 0.9, X, Y, 0.0, 1);
        // (round 3, W2-11: a grid of teeth) the upper gum dark under the lip, two small incisors between the fangs
        if (t < 0.16) return au < 0.11 && t > 0.06 ? mt(M.paper, lit * 0.8, X, Y, 0.1, 1) : red(0.12);
        // the tongue and the dark of the mouth
        if (Math.hypot(u / 0.24, (t - 0.78) / 0.16) < 1) return mt(P.red, lit * 0.8, X, Y, 0.0, 1);
        return red(0.18);
      }
    }
    // the nose: a broad bulb, its bridge lit on the left, flared nostrils
    const nb = Math.hypot(u / 0.21, (v - 0.13) / 0.13);
    for (const sgn of [-1, 1]) if (Math.hypot(u - sgn * 0.1, v - 0.19) < 0.045) return tn(M.ink, 0.4, X, Y, 0);
    if (nb < 1) return gold((u < -0.05 ? 1.05 : 0.82) - (v > 0.19 ? 0.12 : 0) + groove(-0.5));
    if (au < 0.07 && v > -0.3 && v < 0.05) return gold((u < 0 ? 1.0 : 0.78) + groove(-0.4));
    // the face: gold satin, its stitches running diagonally, a little noise in the thread
    return gold(0.78 - (u + v) * 0.08 + groove(0.8) + (vnoise(lx * 0.4, ly * 0.4, 13) - 0.5) * 0.05);
  }
  // --- the mane: two rings of curls round the face, a curled beard under the chin
  const ang = Math.atan2(v, u);
  if (v < 0.75) {
    for (const [ring, n, cr, off] of [[1.0, 13, 0.21, 0], [1.26, 15, 0.18, 0.5]] as const) {
      const k = Math.round(((ang / (Math.PI * 2)) * n) - off);
      for (const kk of [k - 1, k, k + 1]) {
        const a = ((kk + off) / n) * Math.PI * 2;
        const cv = Math.sin(a) * ring;
        if (cv > 0.75) continue;
        const cc = curl(Math.cos(a) * ring, cv, cr);
        if (cc) return cc;
      }
    }
  }
  for (let i = 0; i < 5; i++) {
    const bu = (i - 2) * 0.22, bv = 0.95 + (i % 2) * 0.16 + Math.abs(i - 2) * -0.05;
    const cc = curl(bu, bv, 0.17);
    if (cc) return cc;
  }
  // the dark lacquer between the curls, so the mane reads as one mass
  if (r < 1.2 && v < 0.85) return red(0.3);
  if (Math.abs(u) < 0.55 && v > 0.8 && v < 1.08) return red(0.3);
  return 0;
}

/**
 * YUKI's embroidered crest for the overhead release banner: crooked violet mage hat satin-stitched in gold wire
 * with a crimson jewel on its gold band, encircled by a fine gold embroidery ring and frost stars — rendered
 * directly inside the folded silk pass so it bends and catches the morning light with the cloth folds.
 */
function yukiThread(u: number, v: number, lx: number, ly: number, lit: number, X: number, Y: number): number {
  const r = Math.hypot(u, v);
  const groove = (dir: number): number => ((((lx * dir + ly) % 3) + 3) % 3 < 1 ? -0.06 : 0);
  const hatCone = (uu: number, vv: number): boolean => {
    if (vv > 0.26 || vv < -0.78) return false;
    const t = (0.26 - vv) / 1.04;
    const axis = 0.06 + t * t * 0.34;
    return Math.abs(uu - axis) < 0.32 * (1 - t) + 0.035;
  };
  const hatBrim = (uu: number, vv: number): boolean => Math.hypot(uu / 0.72, (vv - 0.3) / 0.13) < 1;
  const inHat = (uu: number, vv: number): boolean => hatCone(uu, vv) || hatBrim(uu, vv);
  // gold embroidery medallion ring framing YUKI's hat
  if (Math.abs(r - 1.06) < 0.075) return mt(M.gold, lit * 0.96 + groove(0.8), X, Y, 0.08, 1);
  if (Math.abs(r - 0.92) < 0.03) return mt(M.gold, lit * 0.72, X, Y, 0.14, 1);
  // subtle corner frost stars embroidered in bright ice-white thread
  for (const [sx, sy, sr] of [[-0.58, -0.34, 0.16], [0.58, -0.52, 0.12], [-0.46, 0.6, 0.11], [0.54, 0.52, 0.09]] as const) {
    const ax = Math.abs(u - sx), ay = Math.abs(v - sy);
    if ((ax < 0.028 && ay < sr) || (ay < 0.028 && ax < sr) || ax + ay < 0.045) {
      return mt(P.snow, clamp(lit * 1.15 - (ax + ay) * 2, 0.2, 1.1), X, Y, 0.0, 1);
    }
  }
  const wire = inHat(u, v) && !(inHat(u - 0.065, v) && inHat(u + 0.065, v) && inHat(u, v - 0.065) && inHat(u, v + 0.065));
  if (wire) return mt(M.gold, lit * 1.02 + groove(1.1), X, Y, 0.05, 1);
  if (hatBrim(u, v)) return mt(P.violet, lit * (0.86 - (v > 0.34 ? 0.16 : 0)) + groove(0.6), X, Y, 0.05, 1);
  if (hatCone(u, v)) {
    const band = v > 0.06 && v < 0.21;
    if (band) {
      if (Math.hypot(u - 0.09, v - 0.13) < 0.095) return mt(M.verm, lit * (Math.hypot(u - 0.06, v - 0.1) < 0.035 ? 1.15 : 0.92), X, Y, 0.0, 1);
      return mt(M.gold, lit * 0.95 + groove(-0.5), X, Y, 0.05, 1);
    }
    const t = (0.26 - v) / 1.04, axis = 0.06 + t * t * 0.34;
    const across = (u - axis) / (0.32 * (1 - t) + 0.035);
    return mt(P.violet, lit * (0.94 - across * 0.18) + groove(-0.8), X, Y, 0.05, 1);
  }
  return 0;
}

/** The prize cards' paper where it turns from the sun (round 3): a cool grey cream. */
const CARD_COOL: Ramp = [P.cloud[2]!, P.stone[1]!, P.stone[2]!, P.stone[3]!];

/** The release banner's silk: royal midnight indigo for YUKI, or antique lacquer red. */
const SILK: Ramp = [P.red[2]!, P.red[3]!, P.red[4]!, P.red[5]!, P.umber[1]!, P.umber[2]!, P.umber[3]!];
const YUKI_SILK: Ramp = [P.blue[2]!, P.blue[3]!, P.blue[4]!, P.dusk[2]!, P.dusk[3]!, P.dusk[4]!, P.dusk[5]!];

export const board = definePainter<BoardP>("court.board", {
  bounds() {
    return [-1.5 * H, -4.4 * H, 1.5 * H, 4];
  },
  paint(c, p) {
    const plaques = p.plaques.length ? p.plaques : ["yuki"];
    const isYuki = plaques[0] === "yuki";
    const bw = 2.4 * H, bh = 1.62 * H, by1 = -0.62 * H, by0 = by1 - bh;
    const hh = 0.36 * H, hx0 = -bw / 2 - 0.12 * H, hx1 = bw / 2 + 0.12 * H, hy0 = by0 - hh, hy1 = by0 + 3;
    // the banner's poles (behind) and the banner: folded silk, gold border, YUKI's embroidered crest
    const poleTop = -4.12 * H;
    for (const px of [-0.98 * H, 0.92 * H]) {
      lathe(c, px, poleTop, 0, () => 4, (X, Y, u) => mt(lacq, cyl(0.95, u, SIDE, 0.2), X, Y, 0.0, 1));
      lathe(c, px, poleTop - 0.15 * H, poleTop + 0.05 * H, () => 6, (X, Y, u) => mt(M.gold, cyl(0.95, u, SIDE), X, Y, 0.0, 1));
    }
    woodBox(c, -1.05 * H, poleTop + 0.05 * H, 1.05 * H, poleTop + 0.15 * H, lacq, 2, 0.05, 1, 2);
    const bx0 = -0.76 * H, bx1 = 0.76 * H, ty0 = poleTop + 0.15 * H, ty1 = hy0 - 0.5 * H;
    const bwid = bx1 - bx0, drop = ty1 - ty0;
    const CREST_S = 3.15 * (drop / (1.9 * H)), CREST_CY = ty0 + drop * 0.46;
    const wind = (v: number): number => 4 * v ** 1.5 + 1.0 * Math.sin(v * 5);
    const foldAt = (u: number, v: number): [number, number] => {
      const A = 2.0 + 1.4 * Math.sin(v * 2.4);
      const ph = u * Math.PI * 2 * 2.6 + Math.sin(u * 7.1) * 0.9 + v * 0.8;
      return [A * Math.sin(ph), A * Math.cos(ph) * (Math.PI * 2 * 2.6) / bwid];
    };
    const bannerSilk = isYuki ? YUKI_SILK : SILK;
    rect(c, bx0 - 4, ty0, bx1 + 12, ty1 + 0.3 * H, (X, Y, lx, ly) => {
      const v = (ly - ty0) / drop;
      if (v < 0 || v > 1.16) return 0;
      const ex = lx - wind(v);
      const u0 = (ex - bx0) / bwid;
      const [hgt, slope] = foldAt(u0, v);
      const u = (ex + hgt * 0.35 * (Math.abs(u0 - 0.5) > 0.42 ? 1 : 0) - bx0) / bwid;
      if (u < 0 || u > 1) return 0;
      if (v > 1.0) {
        const th = Math.floor(ex / 2.2);
        const len = 0.07 + 0.08 * hash(th, 3, 17);
        if (v - 1.0 > len || ((ex % 2.2) + 2.2) % 2.2 > 1.3) return 0;
        return mt(M.gold, 0.62 - (v - 1) * 2.5 - slope * 0.6, X, Y, 0.15, 1);
      }
      const lit = face(0.95, SIDE) * (0.82 - u * 0.16) - slope * 0.7 - (v > 0.03 && v < 0.07 ? 0.12 : 0);
      const weave = (X + Y) % 3 === 0 ? -0.035 : 0;
      if (u < 0.05 || u > 0.95 || v < 0.03 || (v > 0.9 && v < 0.97)) return mt(M.gold, lit * 0.9 + weave, X, Y, 0.15, 1);
      if (v >= 0.97) return mt(M.verm, lit * 0.6, X, Y, 0.35, 1);
      if (u < 0.08 || u > 0.92 || (v > 0.86 && v <= 0.9)) return mt(M.gold, lit * 0.55, X, Y, 0.25, 1);
      const cx = (ex - 0) / (CREST_S * 15), cy = (ly - CREST_CY) / (CREST_S * 13);
      if (isYuki) {
        const st = yukiThread(cx, cy, lx, ly, lit, X, Y);
        if (st) return st;
      } else if (plaques[0] === "dexclient") {
        const st = lionThread(cx, cy, lx, ly, lit, X, Y);
        if (st) return st;
      }
      const ang = Math.atan2(v - 0.42, (u - 0.5) * 1.1);
      const ray = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 18) % 2 === 0;
      return mt(bannerSilk, lit * (ray ? 0.84 : 0.78) + weave, X, Y, 0.0, 1);
    });
    if (!isYuki && plaques[0] !== "dexclient") emblem(c, plaques[0]!, 0, CREST_CY, CREST_S);
    // the board's legs, its frame
    for (const lx0 of [-1.1 * H, 1.0 * H]) woodBox(c, lx0, by0 + 0.2 * H, lx0 + 0.11 * H, 0, lacq, 3, 0.05, 1, 2);
    rect(c, -1.1 * H, -0.28 * H, 1.11 * H, -0.24 * H, (X, Y) => mt(lacq, 0.6, X, Y, 0.1, 1));
    woodBox(c, -bw / 2, by0, bw / 2, by1, lacq, 5, 0.0, 1, 4);
    rect(c, -bw / 2 + 5, by0 + 5, bw / 2 - 5, by1 - 5, (X, Y, lx, ly) => {
      const e = Math.min(lx + bw / 2 - 5, bw / 2 - 5 - lx, ly - by0 - 5, by1 - 5 - ly);
      return e < 2 ? mt(M.gold, face(0.95, SIDE) * 0.9, X, Y, 0.05, 1) : 0;
    });
    for (const [fx, fy, sx, sy] of [[-bw / 2, by1, 1, -1], [bw / 2, by1, -1, -1]] as const) fitting(c, fx, fy, sx, sy, 9);
    // when displaying a single flagship release (YUKI), flank the central showcase plaque with gilt cloud-scroll filigree
    if (plaques.length === 1) {
      const goldF = (X: number, Y: number): number => tn(M.gold, 0.2, X, Y, 0);
      for (const sgn of [-1, 1] as const) {
        const fx = sgn * bw * 0.425;
        cloudScroll(c, fx, by0 + bh * 0.34, 6, (sgn > 0 ? -1 : 1) as 1 | -1, 12, goldF);
        cloudScroll(c, fx, by0 + bh * 0.66, 6, (sgn > 0 ? -1 : 1) as 1 | -1, 12, goldF);
      }
    }
    // the prize card(s): large lit card per product, cream silk-paper in a double gold frame, cloisonné emblem,
    // award rosette, and crisp gold pixel letters on a red-lacquer nameplate
    plaques.forEach((id, i) => {
      const n = plaques.length;
      const single = n === 1;
      const cx = -bw / 2 + ((i + 0.5) / n) * bw;
      const pw = single ? bw * 0.68 : (bw / n) * 0.86, ph = bh * (single ? 0.86 : 0.84);
      const py0 = by0 + (bh - ph) / 2 + 3;
      const plateY0 = single ? 0.72 : 0.78, plateY1 = single ? 0.93 : 0.94;
      rect(c, cx - pw / 2, py0, cx + pw / 2, py0 + ph, (X, Y, lx, ly) => {
        const u = (lx - cx + pw / 2) / pw, v = (ly - py0) / ph;
        const e = Math.min(u, 1 - u) * pw;
        const f = Math.min(v, 1 - v) * ph;
        const d = Math.min(e, f);
        if (d < 2) return mt(M.gold, face(0.95, SIDE, u < 0.5 ? -0.5 : 0.5, v < 0.5 ? -0.5 : 0.5), X, Y, 0.0, 1);
        if (d < 3.2) return mt(lacq, 0.5, X, Y, 0.1, 1);
        if (d < 5.2) return mt(M.gold, 0.74, X, Y, 0.1, 1);
        // subtle gilded corner notches on the showcase card
        if (single && e < 13 && f < 13 && Math.abs(e - 10) < 1.2) return mt(M.gold, 0.78, X, Y, 0.08, 1);
        // the red-lacquer nameplate
        if (v > plateY0 && v < plateY1 && Math.abs(u - 0.5) < (single ? 0.38 : 0.42)) {
          const hwN = single ? 0.38 : 0.42;
          const pe = Math.min((hwN - Math.abs(u - 0.5)) * pw, Math.min(v - plateY0, plateY1 - v) * ph);
          if (pe < 1.8) return mt(M.gold, 0.88, X, Y, 0.05, 1);
          return mt(M.verm, face(0.95, SIDE) * 0.62, X, Y, 0.2, 1);
        }
        const cyE = single ? 0.4 : 0.44;
        const r = Math.hypot((u - 0.5) * pw, (v - cyE) * ph) / (0.5 * pw);
        const rays = Math.floor(((Math.atan2(v - cyE, u - 0.5) + Math.PI) / (Math.PI * 2)) * 16) % 2 === 0 && r > 0.52 ? 0.05 : 0;
        const shadowT = f < 5 + 4 + (u < 0.2 ? 2 : 0), shadowL = e < 5 + 3;
        const shade = shadowT || shadowL ? 0.22 : 0;
        const weave = (X % 2 === 0) && (Y % 3 === 0) ? 0.03 : 0;
        const cool = clamp((u + v - 1) * 0.6, 0, 0.5);
        if (cool > 0.12 && !shade && bayer4(X, Y) < cool * 0.7) return mt(CARD_COOL, 1.0 - r * 0.25 - rays - shade, X, Y, 0.0, 1);
        return mt(M.paper, 1.0 - r * 0.22 - rays - shade - weave, X, Y, 0.0, 0.8);
      });
      emblem(c, id, cx, py0 + ph * (single ? 0.4 : 0.45), single ? 2.15 : 1.75);
      // flanking miniature frost stars inside the single showcase card
      if (single && id === "yuki") {
        for (const sgn of [-1, 1]) {
          const sx = cx + sgn * pw * 0.34, sy = py0 + ph * 0.4;
          rect(c, sx - 5, sy - 5, sx + 5, sy + 5, (X, Y, lx, ly) => {
            const ax = Math.abs(lx - sx), ay = Math.abs(ly - sy);
            return (ax < 1 && ay < 5) || (ay < 1 && ax < 5) || ax + ay < 2.2 ? tn(M.gold, 0.14, X, Y, 0) : 0;
          });
        }
      }
      // the product name in crisp gold pixel letters on the nameplate ("YUKI" at 2x scale on the showcase card!)
      const name = id === "yuki" ? "YUKI" : id.toUpperCase();
      const sc = single ? 2 : 1;
      const tw = textWidth(name, false, sc);
      const th = 7 * sc;
      const plateMidY = py0 + ph * ((plateY0 + plateY1) / 2);
      text(c, cx - tw / 2, plateMidY - th / 2, name, (X, Y) => tn(M.gold, 0.06, X, Y, 0), { shadow: (X, Y) => tn(M.verm, 0.88, X, Y, 0), scale: sc });
      // the award rosette pinned over the card's head
      rosette(c, cx, py0 + 4, single ? 9 : 8, (X, Y) => tn(M.verm, 0.3, X, Y, 0), (X, Y) => tn(M.gold, 0.1, X, Y, 0), (X, Y) => tn(M.verm, 0.6, X, Y, 0));
    });
    // the header across the board's head: red lacquer in a gold frame, a gold prize cup between two cloud
    // scrolls; a paper lantern at each end, lit, so the header is the lit line the eye finds first
    rect(c, hx0, hy0, hx1, hy1, (X, Y, lx, ly) => {
      const e = Math.min(lx - hx0, hx1 - lx, ly - hy0, hy1 - ly);
      if (e < 2) return mt(M.gold, face(0.95, SIDE, 0, ly - hy0 < 2 ? -0.9 : 0.5), X, Y, 0.0, 1);
      if (e < 3.5) return mt(lacq, 0.45, X, Y, 0.1, 1);
      return mt(M.verm, face(0.95, SIDE) * 0.8 + grain(lx, ly, 59, false) * 0.05, X, Y, 0.1, 1);
    });
    {
      const ccy = (hy0 + hy1) / 2;
      trophy(c, 0, ccy + 10, 10, (X, Y) => tn(M.gold, 0.2, X, Y, 0), (X, Y) => tn(M.gold, 0.55, X, Y, 0), (X, Y) => tn(M.gold, 0.0, X, Y, 0));
      const goldC = (X: number, Y: number): number => tn(M.gold, 0.12, X, Y, 0);
      cloudScroll(c, hx0 + 18, ccy, 6, 1, -16 - (hx0 + 18) - 4, goldC);
      cloudScroll(c, hx1 - 18, ccy, 6, -1, hx1 - 18 - 16 - 4, goldC);
      for (const lx0 of [hx0 + 2, hx1 - 2]) {
        const l0 = hy1 + 2, l1 = l0 + 0.26 * H;
        rect(c, lx0 - 0.5, hy1 - 2, lx0 + 0.5, l0, (X, Y) => tn(lacq, 0.5, X, Y, 0));
        rect(c, lx0 - 7, l0, lx0 + 7, l1, (X, Y, lx, ly) => {
          const u = (lx - lx0 + 7) / 14, v = (ly - l0) / (l1 - l0);
          if (Math.abs(u - 0.5) > 0.5 - Math.abs(v - 0.5) * 0.3) return 0;
          if (v < 0.1 || v > 0.9) return mt(lacq, 0.45, X, Y, 0.1, 1);
          if (Math.abs(v - 0.5) < 0.05) return tn(M.verm, 0.35, X, Y, 0);
          return tn(M.glow, clamp(0.02 + Math.abs(u - 0.5) * 0.8 + Math.abs(v - 0.5) * 0.4, 0, 1), X, Y, 0.45);
        });
      }
    }
    tileRoof(c, new LitField(COURT_LIGHT, undefined, 16), SIDE, hx0 - 0.25 * H, hx1 + 0.25 * H, hy0, 0.42 * H, 7);
  },
});

// ---------------------------------------------------------------------------
// The gong tower: two great posts on stone bases, cross beams with gold medallions, the
// tower going up out of the frame (storey roofs on the way); the gong hangs low between the
// posts (its own sprite)
// ---------------------------------------------------------------------------
export interface TowerP {
  /** The tower's body height (px); with `crown` a roof and a finial stand on it (about 0.9 H more). */
  h: number;
  crown?: boolean;
  /** Storey height (H): a gold band and a balcony roof every storey above the gong's frame (3.6 by default). */
  storey?: number;
  /** Half the span between the posts (px) and the gong's centre above the floor. */
  half: number;
  gongY: number;
}

/** Lacquered timber by day (round 5): warm sunlit highlight on west edge, cool core shadow, subtle court-floor bounce on east rim. */
const POST: Ramp = [P.timber[1]!, P.timber[2]!, P.lacquer[0]!, P.lacquer[1]!, P.lacquer[2]!, P.lacquer[3]!, P.umber[3]!, P.lacquer[4]!];
/** The sky seen through the tower's far lattice (round 3). */
const FAR_SKY: Ramp = [P.cloud[2]!, P.range[2]!, P.range[3]!, P.range[4]!, P.range[5]!, P.tile[3]!];

export const gongTower = definePainter<TowerP>("court.gongtower", {
  bounds(p) {
    return [-p.half - 0.9 * H, -p.h - (p.crown ? 1.0 * H : 0), p.half + 0.9 * H, 4];
  },
  paint(c, p) {
    const lf = new LitField(COURT_LIGHT, undefined, 16);
    const r = 0.17 * H;
    const S = p.storey ?? 3.6;
    // the upper storeys (round 5): stronger directional warm morning light, deep slanted eave cast shadows,
    // interior cross-beams & back-wall shadow muntins behind the vermilion diamond lattice for true 3D depth
    const tw = p.half * 0.62;
    rect(c, -tw, -p.h, tw, -p.gongY - 1.32 * H - 0.26 * H, (X, Y, lx, ly) => {
      const hgt = -ly / H;
      const u = (lx + tw) / (2 * tw);
      // stronger directional morning gradient across the tower facade: warm sunlit left -> deep cool right
      const k = 1.04 - u * 0.44;
      const storey = ((hgt - 3.2) % S + S) % S;
      if (storey < 0.12) return mt(M.gold, face(k, SIDE, 0, storey < 0.04 ? -0.8 : 0.2) * 0.95, X, Y, 0.06, 1);
      // deep slanted cast shadow thrown down from each storey balcony eave (reaches lower on the east/right side)
      const eaveCut = 0.24 + u * 0.22;
      const under = storey < eaveCut ? -0.36 : storey < eaveCut + 0.16 && bayer4(X, Y) < (eaveCut + 0.16 - storey) / 0.16 ? -0.32 : 0;
      const pu = (u * 3) % 1, pv = ((hgt - 3.2) % 1.2 + 1.2) % 1.2 / 1.2;
      const frame = pu < 0.09 || pu > 0.91 || pv < 0.08;
      if (frame) {
        const nx = pu < 0.045 ? -0.8 : pu > 0.955 ? 0.8 : 0;
        // warm golden sunlit edge on left jambs of each recessed bay
        if (pu > 0.065 && pu < 0.09 && under === 0 && u < 0.72) return mt(M.wood, face(k, SIDE, -0.7, -0.3) * 0.92, X, Y, 0.08, 1);
        return mt(lacq, face(k, SIDE, nx, pv < 0.04 ? -0.7 : 0) * 0.9 + under * 0.55, X, Y, 0.0, 1);
      }
      const recess = pu < 0.17 || pv < 0.18;
      const a = (((lx * 0.9 + ly) % 9) + 9) % 9, b = (((lx * 0.9 - ly) % 9) + 9) % 9;
      const bar = a < 1.7 || b < 1.7;
      if (bar) {
        const litFace = a < 0.85 || b > 0.85;
        const sun = recess ? 0.42 : litFace ? 1.06 : 0.52;
        return mt(M.verm, face(k, SIDE) * sun + under, X, Y, 0.15, 1);
      }
      // interior architectural depth seen through the front lattice: dark central ladder/post + recessed far muntins
      const inLadder = Math.abs(u - 0.5) < 0.12 && (Math.abs(Math.abs(u - 0.5) - 0.095) < 0.025 || (((ly % 11) + 11) % 11) < 2);
      if (inLadder) return mt(lacq, 0.16, X, Y, 0.2, 1);
      const farBar = ((((lx * 0.9 + ly + 4.5) % 9) + 9) % 9) < 1.3 || ((((lx * 0.9 - ly + 4.5) % 9) + 9) % 9) < 1.3;
      const band = 1 - Math.abs(pv - 0.46) / 0.28;
      if (!recess && under === 0 && band > 0.12) {
        if (farBar) return mt(lacq, 0.26, X, Y, 0.18, 1);
        return tn(FAR_SKY, clamp(0.32 + (1 - band) * 0.35 + u * 0.28, 0, 1), X, Y, 0.38);
      }
      return mt(lacq, face(k, SIDE) * (recess ? 0.06 : 0.16) + under * 0.35, X, Y, 0.1, 1);
    });
    for (let s = 3.2 + S; s * H < p.h - 0.5 * H; s += S) {
      tileRoof(c, lf, SIDE, -tw - 0.55 * H, tw + 0.55 * H, -s * H, 0.55 * H, Math.floor(s));
    }
    if (p.crown) {
      tileRoof(c, lf, SIDE, -tw - 0.6 * H, tw + 0.6 * H, -p.h + 0.06 * H, 0.52 * H, 11);
      const fy0 = -p.h + 0.06 * H - 0.52 * H - 0.5 * H, fy1 = -p.h + 0.06 * H - 0.52 * H - 0.08 * H;
      lathe(c, 0, fy0, fy1, (ly) => {
        const t = (ly - fy0) / (fy1 - fy0);
        return t < 0.25 ? 1.6 + t * 6 : t < 0.55 ? 3.2 + Math.sin((t - 0.25) / 0.3 * Math.PI) * 2.6 : t < 0.8 ? 2.4 : 2.4 + (t - 0.8) * 14;
      }, (X, Y, u) => mt(M.gold, cyl(0.95, u, SIDE, 0.25), X, Y, 0.0, 1));
    }
    // the tower's own corner posts above the gong's frame
    const frameTop = -p.gongY - 1.32 * H - 0.5 * H;
    const beams = [-p.gongY - 1.32 * H, -0.95 * H];
    const postLit = (X: number, Y: number, u: number, lx: number, ly: number, rr: number): number => {
      const hgt = -ly / H;
      // warm sunlit west rim + crisp cylindrical core + warm stone-floor bounce on east edge low down
      let n = cyl(1.04, u, SIDE, 0.32) * 1.04;
      if (u < -0.55) n += 0.14;
      const bounce = u > 0.58 ? clamp(1 - hgt / 4.2, 0.15, 1) * 0.14 : 0;
      const storey = ((hgt - 3.2) % S + S) % S;
      const eaveDrop = 0.28 + (rr > 0 ? 0.12 : 0);
      if (hgt > 3.2 + S - 0.2 && storey < eaveDrop + 0.14) n -= storey < eaveDrop ? 0.34 : bayer4(X, Y) < (eaveDrop + 0.14 - storey) / 0.14 ? 0.3 : 0;
      for (const by of beams) {
        const dy = ly - by;
        if (dy > 0 && dy < 0.36 * H) n -= dy < 0.1 * H ? 0.38 : bayer4(X, Y) < (0.36 * H - dy) / (0.26 * H) ? 0.24 : 0;
      }
      const streak = vnoise(lx * 0.45 + rr, ly * 0.015, 87) > 0.65 ? -0.09 : 0;
      const grime = hgt < 1.8 ? -(1.8 - hgt) * 0.1 : 0;
      return mt(POST, n * 0.94 + bounce + streak + grime, X, Y, 0.0, 1);
    };
    for (const px of [-tw, tw]) {
      lathe(c, px, -p.h, frameTop + 4, () => r * 0.7, (X, Y, u, lx, ly) => {
        const hgt = -ly / H;
        const band = ((hgt - 3.2) % S + S) % S < 0.16;
        return band ? mt(M.gold, cyl(0.95, u, SIDE), X, Y, 0.0, 1) : postLit(X, Y, u, lx, ly, px);
      });
    }
    // the great posts of the gong's frame, a finial on each, weathered carved stone bases
    for (const px of [-p.half, p.half]) {
      lathe(c, px, frameTop - 0.32 * H, frameTop, (ly) => r * (0.4 + 0.6 * Math.sin(((ly - frameTop + 0.32 * H) / (0.32 * H)) * Math.PI)), (X, Y, u) => mt(M.gold, cyl(0.95, u, SIDE), X, Y, 0.0, 1));
      colBase(c, px, r, 0.5 * H, 0.95, SIDE, 3);
      // subtle stone wear, cracks & moss fleck on the plinth base
      rect(c, px - r * 1.4, -0.5 * H, px + r * 1.4, 0, (X, Y, lx, ly) => {
        if (!c.buf.get(X, Y)) return 0;
        if (ly > -9 && fbm(lx * 0.22, ly * 0.25, 93, 2) > 0.66) return tn(P.moss, 0.5, X, Y, 0.25);
        if (fbm(lx * 0.35, ly * 0.35, 97, 2) > 0.79) return mt(M.stone, 0.38, X, Y, 0.2, 1);
        return 0;
      });
      lathe(c, px, frameTop, -0.5 * H, () => r, (X, Y, u, lx, ly) => {
        const hgt = -ly / H;
        const band = (hgt > 1.0 && hgt < 1.18) || (((hgt - 3.2) % S + S) % S < 0.16 && hgt > 3);
        return band ? mt(M.gold, cyl(0.95, u, SIDE), X, Y, 0.0, 1) : postLit(X, Y, u, lx, ly, px);
      });
    }
    // the gong's beam and lower brace: carved gilt cloud-scroll reliefs flanking central medallions & sunlit top edges
    for (const [bi, [by, dep]] of ([[-p.gongY - 1.32 * H, 0.26 * H], [-0.95 * H, 0.14 * H]] as const).entries()) {
      woodBox(c, -p.half - 0.3 * H, by - dep, p.half + 0.3 * H, by, lacq, 7, 0.0, 1, 3);
      // warm sunlit gold fillet along beam's upper edge and carved relief cloud scrolls along its span
      rect(c, -p.half - 0.28 * H, by - dep, p.half + 0.28 * H, by - dep + 2.2, (X, Y, lx) => mt(M.gold, 0.95 - (lx + p.half) / (2.6 * p.half) * 0.22, X, Y, 0.05, 1));
      if (bi === 0) {
        const cyB = by - dep * 0.5;
        const goldR = (X: number, Y: number, lx: number): number => mt(M.gold, 0.92 - (lx + p.half) / (2.6 * p.half) * 0.24, X, Y, 0.06, 1);
        cloudScroll(c, Math.round(-p.half * 0.62), Math.round(cyB), 5, 1, Math.round(p.half * 0.34), goldR);
        cloudScroll(c, Math.round(p.half * 0.62), Math.round(cyB), 5, -1, Math.round(p.half * 0.34), goldR);
      }
      rect(c, -0.17 * H, by - dep - 4, 0.17 * H, by + 4, (X, Y, lx, ly) => (Math.hypot(lx, (ly - by + dep / 2) * 1.2) < 0.17 * H ? mt(M.gold, face(0.95, SIDE, lx / (0.17 * H), (ly - by + dep / 2) / (0.17 * H)), X, Y, 0.0, 1) : 0));
      for (const ex of [-p.half - 0.3 * H, p.half + 0.3 * H]) fitting(c, ex, by - dep, ex < 0 ? 1 : -1, 1, 8);
    }
    // the striker's rest: a padded mallet hanging from the left post on a cord
    const mx = -p.half + r + 10;
    rect(c, mx - 1, -p.gongY - 1.0 * H, mx + 1, -p.gongY + 0.2 * H, (X, Y) => tn(M.verm, 0.4, X, Y, 0));
  },
});

// ---------------------------------------------------------------------------
// The gong (a sprite): a great bronze disc with a raised boss and rings, hung by two red
// cords; struck, it swings back and settles, its face flaring (frames: 0 at rest, 1-11 the
// strike and its decay)
// ---------------------------------------------------------------------------
export interface GongP {
  r: number;
  /** The cords' length above the disc (px); the anchor is the beam's underside at the middle. */
  cord: number;
  frame?: number;
}

// (GONG_FRAMES and gongFrame live in gong.ts, so the court's game code reads them without the hall's painters)
import { GONG_FRAMES } from "./gong.ts";
export { GONG_FRAMES, gongFrame } from "./gong.ts";

export const gong = definePainter<GongP>("court.gong", {
  bounds(p) {
    return [-p.r - 14, -2, p.r + 14, p.cord + p.r * 2 + 12];
  },
  paint(c, p) {
    const f = p.frame ?? 0;
    // the swing: struck from the left, it swings away and back, decaying; the face flares
    const t = f === 0 ? 0 : (f - 1) / (GONG_FRAMES - 1);
    const decay = f === 0 ? 0 : Math.exp(-t * 3.2);
    const swing = f === 0 ? 0 : Math.sin(t * Math.PI * 4.5) * 7 * decay;
    const flare = f === 0 ? 0 : Math.max(0, 1 - t * 2.4);
    const cx = Math.round(swing), cy = p.cord + p.r;
    for (const ax of [-p.r * 0.55, p.r * 0.55]) {
      const n = Math.ceil(Math.hypot(cx + ax * 0.9 - ax, cy - p.r * 0.85) * c.d);
      for (let i = 0; i <= n; i++) {
        const tt = i / n;
        const X = Math.round(c.X(ax + (cx + ax * 0.9 - ax) * tt)), Y = Math.round(c.Y((cy - p.r * 0.85) * tt));
        c.buf.set(X, Y, tt < 0.5 ? P.red[3]! : P.red[2]!);
        c.buf.set(X + 1, Y, P.red[4]!);
      }
    }
    rect(c, cx - p.r - 2, cy - p.r - 2, cx + p.r + 2, cy + p.r + 2, (X, Y, lx, ly) => {
      const dx = lx - cx, dy = ly - cy;
      const d = Math.hypot(dx, dy) / p.r;
      if (d > 1) return 0;
      const nx = dx / p.r, ny = dy / p.r;
      // the rim: a thick rolled edge; rings hammered into the face; the boss in the middle
      if (d > 0.92) {
        // (hall loop round 1) the rolled rim: a hot rim light where it faces the sun, its far side dark
        const sunward = -(nx * 0.62 + ny * 0.78);
        if (sunward > 0.55 && d > 0.95) return mt(M.bronze, 1.15, X, Y, 0.0, 1);
        return mt(M.bronze, face(0.95, SIDE, nx * 0.9, ny * 0.9) * (sunward < -0.3 ? 0.5 : 0.75), X, Y, 0.0, 1);
      }
      if (d > 0.86) return mt(M.bronze, face(0.95, SIDE, -nx * 0.6, -ny * 0.6) * 0.6, X, Y, 0.1, 1);
      const ring = Math.abs(d - 0.62) < 0.025 || Math.abs(d - 0.42) < 0.02;
      if (d < 0.2) return mt(M.bronze, face(0.95, SIDE, nx * 2.5, ny * 2.5) * 1.05 + flare * 0.3, X, Y, 0.0, 1);
      // the face: a broad sheen from the upper left, hammer marks, patina in the low rings
      const sheen = clamp(1 - Math.hypot(nx + 0.35, ny + 0.4) * 1.3, 0, 1);
      const hammer = hash(Math.floor(lx / 3), Math.floor(ly / 3), 5) > 0.82 ? -0.06 : 0;
      const patina = d > 0.7 && fbm(lx * 0.15, ly * 0.15, 9, 2) > 0.64;
      if (patina) return tn(P.jade, 0.55, X, Y, 0.3);
      return mt(M.bronze, 0.42 + sheen * 0.55 + hammer + flare * 0.35 - (ring ? 0.18 : 0), X, Y, 0.0, 1);
    });
    // a ring of ink characters round the face (abstract strokes)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const rx = cx + Math.cos(a) * p.r * 0.75, ry = cy + Math.sin(a) * p.r * 0.75;
      rect(c, rx - 3, ry - 3, rx + 3, ry + 3, (X, Y, lx, ly) => (Math.abs(lx - rx) < 0.8 || Math.abs(ly - ry) < 0.8 ? tn(M.bronze, 0.85, X, Y, 0) : 0));
    }
  },
});

// ---------------------------------------------------------------------------
// A stone lantern pillar: a shaft on a lotus base, a lantern house with lit paper, a roof cap
// ---------------------------------------------------------------------------
export interface LPillarP {
  h: number;
  lit?: boolean;
  /** Scale of the shaft and lantern house (near pillars are bigger). */
  s?: number;
}

export const lanternPillar = definePainter<LPillarP>("court.lanternpillar", {
  bounds(p) {
    const k = p.s ?? 1;
    return [-0.5 * H * k, -p.h - 0.9 * H * k, 0.5 * H * k, 4];
  },
  paint(c, p) {
    const lf = new LitField(COURT_LIGHT, undefined, 16);
    const k = p.s ?? 1;
    const r = 0.12 * H * k;
    colBase(c, 0, r * 1.3, 0.38 * H * k, 0.95, SIDE, 9);
    lathe(c, 0, -p.h, -0.38 * H * k, (ly) => r * (1 + 0.06 * Math.sin(ly * 0.05)), (X, Y, u, lx, ly) => {
      const band = Math.abs(ly + p.h * 0.62) < 3;
      return mt(M.stone, cyl(0.95, u, SIDE) * (band ? 0.75 : 0.95) + (fbm(lx * 0.3, ly * 0.1, 4, 2) > 0.7 ? -0.08 : 0), X, Y, 0.1, 1);
    });
    // the lantern house: a stone platform, four posts with lit paper between, a roof
    const hy1 = -p.h, hy0 = hy1 - 0.52 * H * k, hw = 0.24 * H * k;
    rect(c, -hw - 6, hy1 - 6, hw + 6, hy1, (X, Y, _lx, ly) => mt(M.stone, face(0.95, SIDE, 0, ly < hy1 - 4 ? -0.8 : 0.4), X, Y, 0.1, 1));
    rect(c, -hw, hy0, hw, hy1 - 6, (X, Y, lx, ly) => {
      const u = (lx + hw) / (2 * hw), v = (ly - hy0) / (hy1 - 6 - hy0);
      if (u < 0.14 || u > 0.86 || Math.abs(u - 0.5) < 0.05) return mt(M.stone, face(0.95, SIDE, u < 0.5 ? -0.6 : 0.6, 0) * 0.8, X, Y, 0.15, 1);
      return tn(p.lit ? M.glow : M.paper, clamp(0.25 + Math.abs(u - 0.5) * 0.5 + v * 0.15, 0, 1), X, Y, 0.5);
    });
    tileRoof(c, lf, SIDE, -hw - 0.2 * H * k, hw + 0.2 * H * k, hy0, 0.3 * H * k, 13);
    lathe(c, 0, hy0 - 0.42 * H * k, hy0 - 0.26 * H * k, (ly) => 5 * k * Math.sin(((ly - hy0 + 0.42 * H * k) / (0.16 * H * k)) * Math.PI), (X, Y, u) => mt(M.gold, cyl(0.95, u, SIDE), X, Y, 0.0, 1));
  },
});

// ---------------------------------------------------------------------------
// The newel posts at the Prow Stair's mouth: square stone posts with a small lantern each
// ---------------------------------------------------------------------------
export const newel = definePainter<{ h: number }>("court.newel", {
  bounds(p) {
    return [-0.3 * H, -p.h - 0.6 * H, 0.3 * H, 4];
  },
  paint(c, p) {
    const w = 0.16 * H;
    rect(c, -w, -p.h, w, 0, (X, Y, lx, ly) => {
      const u = (lx + w) / (2 * w), v = -ly / p.h;
      const [nx] = bevel(u, 0.5, 0.15, 0.1);
      const cap = v > 0.9;
      return mt(M.stone, face(0.95, SIDE, nx, cap && v > 0.97 ? -0.8 : 0) * (cap ? 1.05 : 0.9) + (fbm(lx * 0.3, ly * 0.2, 5, 2) > 0.72 ? -0.08 : 0), X, Y, 0.05, 1);
    });
    rect(c, -w - 4, -p.h - 4, w + 4, -p.h + 2, (X, Y, _lx, ly) => mt(M.stone, face(0.95, SIDE, 0, ly < -p.h - 2 ? -0.9 : 0.4), X, Y, 0.0, 1));
    // a small paper lantern on the cap
    const ly0 = -p.h - 0.42 * H;
    rect(c, -0.11 * H, ly0, 0.11 * H, -p.h - 4, (X, Y, lx, ly) => {
      const u = (lx + 0.11 * H) / (0.22 * H);
      if (u < 0.12 || u > 0.88) return mt(M.wood, 0.5, X, Y, 0.2, 1);
      return tn(M.paper, clamp(0.15 + Math.abs(u - 0.5) * 0.6 + (ly - ly0) / (0.4 * H) * 0.2, 0, 1), X, Y, 0.5);
    });
    rect(c, -0.15 * H, ly0 - 4, 0.15 * H, ly0, (X, Y) => mt(lacq, 0.5, X, Y, 0.1, 1));
  },
});

// ---------------------------------------------------------------------------
// The tip: a stone rail (front plane; she stands behind it) and a bench
// ---------------------------------------------------------------------------
export const tipRail = definePainter<{ w: number; h: number }>("court.rail", {
  bounds(p) {
    return [-0.2 * H, -p.h - 10, p.w + 0.2 * H, 6];
  },
  paint(c, p) {
    const postW = 0.13 * H;
    const n = Math.max(2, Math.round(p.w / (0.9 * H)));
    const step = p.w / n;
    rect(c, 0, -p.h * 0.62, p.w, -p.h * 0.5, (X, Y, _lx, ly) => mt(M.stone, face(0.95, SIDE, 0, ly < -p.h * 0.6 ? -0.6 : 0.3) * 0.9, X, Y, 0.1, 1));
    rect(c, 0, -p.h - 4, p.w, -p.h + 7, (X, Y, _lx, ly) => mt(M.stone, face(0.95, SIDE, 0, ly < -p.h - 1 ? -0.9 : 0.4), X, Y, 0.0, 1));
    for (let i = 0; i <= n; i++) {
      const px = i * step;
      rect(c, px - postW / 2, -p.h - 8, px + postW / 2, 0, (X, Y, lx, ly) => {
        const u = (lx - px + postW / 2) / postW;
        const top = ly < -p.h - 2;
        return mt(M.stone, face(0.95, SIDE, u < 0.25 ? -0.7 : u > 0.75 ? 0.7 : 0, top ? -0.8 : 0) + (fbm(lx * 0.3, ly * 0.2, 2, 2) > 0.74 ? -0.08 : 0), X, Y, 0.05, 1);
      });
    }
    // lichen and a crack or two
    rect(c, 0, -p.h - 8, p.w, 0, (X, Y, lx, ly) => (fbm(lx * 0.12, ly * 0.12, 8, 3) > 0.7 && keep(X, Y, 0.5) && c.buf.get(X, Y) ? tn(P.moss, 0.55, X, Y, 0.3) : 0));
  },
});

export const bench = definePainter<{ w: number }>("court.bench", {
  bounds(p) {
    return [-6, -0.6 * H, p.w + 6, 4];
  },
  paint(c, p) {
    rect(c, -4, -0.46 * H, p.w + 4, -0.38 * H, (X, Y, _lx, ly) => mt(M.stone, face(0.95, SIDE, 0, ly < -0.44 * H ? -0.9 : 0.4), X, Y, 0.0, 1));
    for (const lx0 of [4, p.w - 18]) {
      rect(c, lx0, -0.38 * H, lx0 + 14, 0, (X, Y, lx, _ly) => mt(M.stone, face(0.95, SIDE, lx - lx0 < 3 ? -0.7 : lx - lx0 > 11 ? 0.7 : 0) * 0.85, X, Y, 0.05, 1));
    }
    rect(c, -2, -3, p.w + 2, 2, (X, Y) => (keep(X, Y, 0.55) ? P.stone[5]! : 0));
  },
});

export { cyl };

// ---------------------------------------------------------------------------
// A festival banner on its pole (a sprite): long red silk on a crossbar, a gold-ringed
// emblem, a fringe; the wind from the west lifts it in a wave that travels down its length
// (8 frames at 5 fps), never frozen
// ---------------------------------------------------------------------------
export interface BannerP {
  /** Pole height (px; the anchor is its foot), banner width and drop (px). */
  h: number;
  w: number;
  drop: number;
  phase?: number;
  /** (hall loop round 1) How hard the wind takes this one (1 = as before) and its pattern (0 ring, 1 stripe, 2 band). */
  gust?: number;
  style?: number;
  frame?: number;
}

export const banner = definePainter<BannerP>("court.banner", {
  bounds(p) {
    const g = p.gust ?? 1;
    return [-p.w - 12, -p.h - 14, p.w + 16 + 6 * g, 4];
  },
  paint(c, p) {
    const f = ((p.frame ?? 0) + Math.round((p.phase ?? 0) * 8)) % 8;
    const ph = (f / 8) * Math.PI * 2;
    const g = p.gust ?? 1, style = p.style ?? 0;
    // the pole and its finial
    lathe(c, 0, -p.h, 0, () => 2.5, (X, Y, u) => mt(lacq, cyl(0.95, u, SIDE, 0.25), X, Y, 0.0, 1));
    lathe(c, 0, -p.h - 12, -p.h, (ly) => 4 * Math.sin(((ly + p.h + 12) / 12) * Math.PI), (X, Y, u) => mt(M.gold, cyl(0.95, u, SIDE), X, Y, 0.0, 1));
    const bar = -p.h + 4;
    rect(c, -p.w / 2 - 6, bar - 3, p.w / 2 + 6, bar + 1, (X, Y, _lx, ly) => mt(lacq, ly < bar - 2 ? 0.9 : 0.6, X, Y, 0.1, 1));
    // the silk: each row shifted by the travelling wave, more toward the free end and more in a
    // gust; shaded by the wave's slope (the folds facing the sun lit, the others in shade), the
    // far half of the cloth a little darker, a twill in it
    rect(c, -p.w / 2 - 8, bar, p.w / 2 + 10 + 6 * g, bar + p.drop + 12, (X, Y, lx, ly) => {
      const t = (ly - bar) / p.drop;
      if (t < 0 || t > 1.1) return 0;
      const amp = (1 + t * 4) * g;
      const off = Math.sin(t * 5 - ph) * amp + t * t * 3 * (g - 0.8);
      const slope = Math.cos(t * 5 - ph) * Math.min(1.4, g);
      const u = (lx - off + p.w / 2) / p.w;
      if (u < 0 || u > 1) return 0;
      const shade = -slope * 0.12 - u * 0.1 + ((X + Y) % 3 === 0 ? -0.03 : 0);
      if (t > 1) {
        // the fringe: threads of uneven length
        const th = Math.floor(lx / 2);
        return (((lx % 2) + 2) % 2) < 1.2 && t - 1 < 0.04 + 0.06 * hash(th, 2, style + 5) ? mt(M.gold, 0.8 + shade, X, Y, 0.2, 1) : 0;
      }
      if (u < 0.08 || u > 0.92) return mt(M.gold, face(0.95, SIDE) * 0.85 + shade, X, Y, 0.1, 1);
      const ex = (u - 0.5) * p.w, ey = (t - 0.32) * p.drop;
      if (style === 0) {
        const d = Math.hypot(ex, ey);
        if (d < p.w * 0.3 && d > p.w * 0.24) return mt(M.gold, 0.85 + shade, X, Y, 0.1, 1);
        if (d < p.w * 0.16 && Math.sin(Math.atan2(ey, ex) * 5) > -0.2) return mt(M.gold, 0.8 + shade, X, Y, 0.15, 1);
      } else if (style === 1) {
        // a dark stripe down the middle with a chain of gold lozenges on a thread (round 2, W1-2: a pattern,
        // no pseudo-script)
        if (Math.abs(u - 0.5) < 0.16) {
          const gy = ((t * 7) % 1 + 1) % 1, du = Math.abs(u - 0.5) * p.w, dv = Math.abs(gy - 0.5) * p.drop / 7;
          if (t > 0.12 && t < 0.86) {
            const loz = du / (0.1 * p.w) + dv / (0.36 * p.drop / 7);
            if (loz < 1) return mt(M.gold, (loz > 0.62 ? 0.7 : 0.9) + shade, X, Y, 0.1, 1);
            if (du < 0.6) return mt(M.gold, 0.7 + shade, X, Y, 0.1, 1);
          }
          return mt(lacq, 0.55 + shade, X, Y, 0.1, 1);
        }
      } else if (t < 0.18 && t > 0.1) {
        return mt(M.gold, 0.82 + shade, X, Y, 0.1, 1);
      }
      return mt(M.verm, 0.82 + shade, X, Y, 0.15, 1);
    });
  },
});

// ---------------------------------------------------------------------------
// A cliff pine on the near plane (P5), growing out of the rock below the prow: a gnarled trunk
// leaning out, its crown of flat cloud pads topping just below the court's floor line (so it
// frames the bottom corners without ever covering her)
// ---------------------------------------------------------------------------
export interface NearPineP {
  /** Height of the crown's top above the anchor (px) and the lean (-1 left .. 1 right). */
  h: number;
  lean: number;
  seed?: number;
}

export const nearPine = definePainter<NearPineP>("court.nearpine", {
  bounds(p) {
    return [-p.h * 0.95, -p.h - 24, p.h * 0.95, 4];
  },
  paint(c, p) {
    const sd = p.seed ?? 1;
    const BARK: Ramp = [P.timber[2]!, P.timber[4]!, P.umber[2]!, P.umber[3]!, P.umber[4]!, P.umber[5]!];
    const NEEDLE_LIT: Ramp = [P.moss[1]!, P.moss[2]!, P.pine[0]!, P.pine[1]!];
    const NEEDLE_BODY: Ramp = [P.pine[1]!, P.pine[2]!, P.pine[3]!, P.pine[4]!, P.pine[5]!, P.ink[1]!];
    // (round 5: rebuilt flat green slab ellipses into a graceful gnarled cliff pine with twisted furrowed bark,
    // articulated boughs reaching every foliage crown, and organic multi-lobed tufted needle clusters with rim highlights)
    const trunkAt = (t: number): [number, number] => [
      p.lean * p.h * 0.42 * Math.sin(t * Math.PI * 0.72) + Math.sin(t * 6.2 + sd) * 14 * t + Math.cos(t * 3.1 + sd) * 5,
      -p.h * 0.8 * t,
    ];
    const strokeLimb = (x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, sag: number, kSeed: number): void => {
      const steps = Math.max(12, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 3));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const cx = x0 + (x1 - x0) * t + Math.sin(t * Math.PI * 2 + kSeed) * 2.5 * t;
        const cy = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag;
        const rad = r0 + (r1 - r0) * t;
        rect(c, cx - rad - 1, cy - rad - 1, cx + rad + 1, cy + rad + 1, (X, Y, lx, ly) => {
          const dx = (lx - cx) / Math.max(1, rad), dy = (ly - cy) / Math.max(1, rad);
          if (dx * dx + dy * dy > 1) return 0;
          const sunRim = dx * -0.75 + dy * -0.65;
          const plate = fbm(lx * 0.24, ly * 0.16, sd + kSeed, 2) > 0.62 ? -0.14 : 0;
          const fissure = Math.sin(ly * 0.45 + lx * 0.25 + fbm(lx * 0.1, ly * 0.1, sd + 3, 2) * 3) > 0.72 ? -0.16 : 0;
          return mt(BARK, 0.56 + sunRim * 0.36 + plate + fissure, X, Y, 0.1, 1);
        });
      }
    };
    // main gnarled trunk built in smooth segments with exposed elbow twists
    const N = 22;
    for (let i = 0; i < N; i++) {
      const t0 = i / N, t1 = (i + 1) / N;
      const [ax, ay] = trunkAt(t0), [bx, by] = trunkAt(t1);
      strokeLimb(ax, ay, bx, by, 17 * (1 - t0 * 0.68), 17 * (1 - t1 * 0.68), 0, i + 1);
    }
    // layered needle cluster painter: scalloped multi-lobe fans with sunlit upper needle strokes and deep shadow bellies
    const paintCluster = (cx: number, cy: number, rw: number, rh: number, cSeed: number): void => {
      // 3 overlapping scalloped sub-lobes per bough crown so silhouette feels organic, never a flat ellipse
      const subLobes: [number, number, number, number][] = [
        [-rw * 0.42, rh * 0.1, rw * 0.56, rh * 0.78],
        [rw * 0.42, rh * 0.12, rw * 0.54, rh * 0.75],
        [0, -rh * 0.14, rw * 0.68, rh * 0.9],
      ];
      // dark under-clusters first, sunlit crown tufts on top
      for (const [ox, oy, lxR, lyR] of subLobes) {
        const px = cx + ox, py = cy + oy;
        rect(c, px - lxR - 6, py - lyR - 10, px + lxR + 6, py + lyR * 0.55 + 4, (X, Y, lx, ly) => {
          const du = (lx - px) / lxR;
          if (Math.abs(du) > 1.02) return 0;
          const dome = Math.sqrt(Math.max(0, 1 - du * du));
          // radiating tufted pine-needle fans along the crown silhouette
          const fan = Math.pow(0.5 + 0.5 * Math.cos((lx - px) * 0.42 + vnoise(lx * 0.08, 3, cSeed) * 3.8 + cSeed), 2.2);
          const jagged = (vnoise(lx * 0.55, ly * 0.15, cSeed + 7) - 0.5) * 4.5;
          const topY = py - dome * lyR - fan * 9 * dome + jagged;
          const botY = py + dome * lyR * 0.36 + 3 - fan * 2.5 + (vnoise(lx * 0.2, 9, cSeed) - 0.5) * 3;
          if (ly < topY || ly > botY) return 0;
          const depth = (ly - topY) / Math.max(1, botY - topY);
          const leftSun = clamp(0.5 - du * 0.45, 0, 1);
          // fine diagonal radiating pine-needle strokes
          const ang = Math.atan2(ly - (py + lyR * 0.2), lx - px);
          const needle = (((ang * 24 + fbm(lx * 0.16, ly * 0.16, cSeed + 11, 2) * 2.5) % 1) + 1) % 1;
          const tip = depth < 0.28 + leftSun * 0.12;
          if (tip && (fan > 0.32 || needle < 0.38)) {
            const hl = clamp(0.15 + depth * 1.4 - leftSun * 0.25 + (needle > 0.6 ? 0.18 : 0), 0, 1);
            return tn(NEEDLE_LIT, hl, X, Y, 0.25);
          }
          const belly = depth > 0.68 ? 0.25 : 0;
          const stroke = needle < 0.28 ? -0.1 : needle > 0.78 ? 0.12 : 0;
          const shade = clamp(0.18 + depth * 0.62 - leftSun * 0.18 + belly + stroke, 0, 1);
          return tn(NEEDLE_BODY, shade, X, Y, 0.28);
        });
      }
    };
    // primary sweeping boughs branching from the trunk, each carrying its own tufted foliage crown
    const branches: [number, number, number, number, number][] = [
      [0.44, -1, 56, 46, 22],
      [0.54, 1, 64, 52, 24],
      [0.64, -1, 52, 48, 22],
      [0.74, 1, 58, 50, 23],
      [0.86, -1, 40, 44, 21],
    ];
    for (const [bi, [t, dir, reach, rw, rh]] of branches.entries()) {
      const [bx, by] = trunkAt(t);
      const jitter = (hash(bi, 1, sd) - 0.5) * 18;
      const ex = bx + dir * (reach + jitter) + p.lean * 22;
      const ey = by - 10 - hash(bi, 2, sd) * 16;
      strokeLimb(bx, by, ex, ey + 6, 6.2 - t * 2.4, 2.2, 7, 30 + bi * 7);
      // secondary twig fork carrying a smaller companion tuft
      const fx = bx + (ex - bx) * 0.58, fy = by + (ey - by) * 0.58 - 6;
      strokeLimb(fx, fy + 4, fx + dir * 24, fy - 12, 3.0, 1.4, 3, 60 + bi * 5);
      paintCluster(ex, ey, rw + hash(bi, 3, sd) * 16, rh + hash(bi, 4, sd) * 6, sd * 13 + bi * 19 + 5);
      paintCluster(fx + dir * 24, fy - 14, rw * 0.66, rh * 0.72, sd * 17 + bi * 23 + 11);
    }
    // crowning apex tuft atop the trunk
    const [tx, ty] = trunkAt(1);
    strokeLimb(tx, ty + 8, tx + p.lean * 14, ty - 14, 4.8, 1.8, -3, 99);
    paintCluster(tx + p.lean * 14, ty - 18, 58, 28, sd * 31 + 7);
  },
});
