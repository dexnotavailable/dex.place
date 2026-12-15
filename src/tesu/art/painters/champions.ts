// The Prize Court's people and the bout's marks (GDK 5.1, Appendix G): Herald Bao by his
// gong, the dexClient champion (a lion-dance Lion, the proposed design: two flustered
// performers inside a red and gold lion with white fur), the gold "finish" glint, the
// champion's paper HP strip and the paper-tile install bar the Lion assembles along.
// Stand-ins drawn in code in the world's palette until finished sprites replace them;
// every one is a sprite painter (frames by the `frame` param), anchored at the feet.

import { definePainter, type PaintCtx } from "../painter.ts";
import { P } from "../palette.ts";
import { clamp, hash, tone } from "../raster.ts";

function fill(c: PaintCtx, x0: number, y0: number, x1: number, y1: number, col: (x: number, y: number, u: number, v: number) => number): void {
  const X0 = Math.round(c.X(x0)), X1 = Math.round(c.X(x1)), Y0 = Math.round(c.Y(y0)), Y1 = Math.round(c.Y(y1));
  for (let y = Math.max(Y0, c.buf.oy); y < Math.min(Y1, c.buf.y1); y++) {
    for (let x = Math.max(X0, c.buf.ox); x < Math.min(X1, c.buf.x1); x++) {
      const v = col(x, y, (x - X0 + 0.5) / Math.max(1, X1 - X0), (y - Y0 + 0.5) / Math.max(1, Y1 - Y0));
      if (v) c.buf.set(x, y, v);
    }
  }
}

function oval(c: PaintCtx, cx: number, cy: number, rx: number, ry: number, col: (x: number, y: number, du: number, dv: number, d: number) => number): void {
  fill(c, cx - rx, cy - ry, cx + rx, cy + ry, (x, y, u, v) => {
    const du = u * 2 - 1, dv = v * 2 - 1;
    const d = du * du + dv * dv;
    return d > 1 ? 0 : col(x, y, du, dv, d);
  });
}

/** Sculpted multi-clump cream-ivory fur ruff/mane band (supports arched eyebrow curve via `archLift`). */
function furBand(c: PaintCtx, x0: number, x1: number, y: number, len: number, seed: number, pitch = 9, archLift = 0): void {
  const span = Math.max(1, x1 - x0);
  fill(c, x0 - 2, y - 4 - Math.max(0, archLift), x1 + 2, y + len + 4 - Math.min(0, archLift), (x, ypx) => {
    const lx = c.lx(x + 0.5), ly = c.ly(ypx + 0.5);
    if (lx < x0 - 1 || lx > x1 + 1) return 0;
    const u = clamp((lx - x0) / span, 0, 1);
    const baseY = y - Math.sin(u * Math.PI) * archLift;
    const tuIdx = Math.floor((lx - x0) / pitch);
    const inT = (((lx - x0) % pitch) + pitch) % pitch / pitch;
    const arch = Math.sin(inT * Math.PI);
    const hVar = 0.72 + 0.28 * hash(tuIdx, 7, seed);
    const topEdge = baseY - 1.5 - arch * 1.6;
    const botEdge = baseY + len * hVar * (0.58 + 0.42 * arch);
    if (ly < topEdge || ly > botEdge) return 0;
    const v = clamp((ly - topEdge) / Math.max(1, botEdge - topEdge), 0, 1);
    const crease = (inT < 0.14 || inT > 0.86) && v > 0.25;
    if (ly > botEdge - 1.2) return P.paper[3]!;
    if (crease) return v > 0.65 ? P.earth[2]! : P.paper[3]!;
    const lit = clamp(0.06 + v * 0.42 + (inT - 0.35) * 0.20, 0.02, 0.78);
    return tone(P.paper, lit, x, ypx, 0.14);
  });
}

/** A single sculpted billowing cloud-fur puff (used for spine tufts, tail plumes, cheek ruffs & ankle cuffs). */
function furPuff(c: PaintCtx, cx: number, cy: number, rx: number, ry: number, seed: number, maxY = 100): void {
  fill(c, cx - rx - 3, cy - ry - 3, cx + rx + 3, Math.min(maxY + 1, cy + ry + 3), (x, y) => {
    const absY = c.ly(y + 0.5);
    if (absY > maxY) return 0;
    const lx = c.lx(x + 0.5) - cx, ly = absY - cy;
    const ang = Math.atan2(ly / Math.max(1, ry), lx / Math.max(1, rx));
    const scallop = 0.88 + 0.14 * Math.sin(ang * 5 + seed * 1.7) + 0.06 * Math.cos(ang * 3 - seed);
    const d = Math.hypot(lx / (rx * scallop), ly / (ry * scallop));
    if (d > 1) return 0;
    if (d > 0.84 && (ly > 0 || lx < 0)) return P.paper[3]!;
    const lit = clamp(0.18 + (ly / Math.max(1, ry)) * 0.30 - (lx / Math.max(1, rx)) * 0.22, 0.02, 0.76);
    return tone(P.paper, lit, x, y, 0.14);
  });
}

// --- the Imperial Guardian Lion-Dance Champion (1:1 painterly pixel art matching Bao & Ink Palace) ---

export interface LionP {
  /**
   * 0, 1: idle (a stately rhythmic head bob), 2: blink, 3: Update Pounce wind-up (brow flash + fiery eyes),
   * 4: pouncing, 5: flinching from a hit, 6: staggered to one knee, 7: bowing, 8: the two performers out
   * of the costume bowing beside festive ribbons, 9: Imperial Roar / Stomp Shockwave (rearing wide-jaw
   * bellow w/ jade-mirror burst), 10: Sweeping Lunge / Spin-Claw (low driving forward strike).
   */
  frame?: number;
}

interface LionPose {
  /** Head centre. */
  hx: number;
  hy: number;
  /** Body top at the rear and front, hem height at the rear and front. */
  rearTop: number;
  frontTop: number;
  rearHem: number;
  frontHem: number;
  /** Body extent. */
  x0: number;
  x1: number;
  mouth: number;
  eyes: "open" | "shut" | "swirl" | "squeeze" | "flare";
  legs: "stand" | "crouch" | "leap" | "kneel" | "bow" | "roar" | "sweep";
  /** Ear perk (+1 perked / roaring, 0 relaxed, -1 pinned back). */
  ears: number;
  /** Tail lift offset (px, negative = higher). */
  tailDy: number;
  /** Jade-mirror forehead spirit flash + starburst on telegraph / roar / sweep frames. */
  mirrorFlash?: boolean;
  /** Glowing golden-ember roar aura inside wide-open jaws on Imperial Roar frame. */
  roarAura?: boolean;
  /** Extra dynamic streamer whip speed (0..1.5). */
  whip?: number;
}

const POSES: LionPose[] = [
  { hx: 118, hy: -98, rearTop: -106, frontTop: -102, rearHem: -46, frontHem: -48, x0: -162, x1: 78, mouth: 0.32, eyes: "open", legs: "stand", ears: 0.4, tailDy: -6, whip: 0.2 },
  { hx: 120, hy: -104, rearTop: -108, frontTop: -105, rearHem: -47, frontHem: -50, x0: -162, x1: 78, mouth: 0.68, eyes: "open", legs: "stand", ears: 0.8, tailDy: -12, whip: 0.35 },
  { hx: 118, hy: -98, rearTop: -106, frontTop: -102, rearHem: -46, frontHem: -48, x0: -162, x1: 78, mouth: 0.28, eyes: "shut", legs: "stand", ears: 0.2, tailDy: -5, whip: 0.15 },
  { hx: 128, hy: -124, rearTop: -84, frontTop: -96, rearHem: -30, frontHem: -40, x0: -166, x1: 82, mouth: 1.0, eyes: "flare", legs: "crouch", ears: 1.0, tailDy: -20, mirrorFlash: true, whip: 0.85 },
  { hx: 144, hy: -104, rearTop: -116, frontTop: -112, rearHem: -60, frontHem: -58, x0: -178, x1: 92, mouth: 0.90, eyes: "flare", legs: "leap", ears: 0.95, tailDy: -18, whip: 1.2 },
  { hx: 100, hy: -88, rearTop: -104, frontTop: -94, rearHem: -46, frontHem: -46, x0: -160, x1: 72, mouth: 0.10, eyes: "squeeze", legs: "stand", ears: -1.0, tailDy: 4, whip: 0.4 },
  { hx: 110, hy: -54, rearTop: -104, frontTop: -70, rearHem: -46, frontHem: -22, x0: -160, x1: 72, mouth: 0.48, eyes: "swirl", legs: "kneel", ears: -0.9, tailDy: 8, whip: 0.1 },
  { hx: 116, hy: -46, rearTop: -114, frontTop: -66, rearHem: -54, frontHem: -18, x0: -160, x1: 72, mouth: 0.0, eyes: "shut", legs: "bow", ears: -0.25, tailDy: -16, whip: 0.15 },
  // 8: handled specially in lion.paint (unmasked bowing performers finale)
  { hx: 58, hy: -44, rearTop: -36, frontTop: -32, rearHem: -7, frontHem: -7, x0: -102, x1: 30, mouth: 0, eyes: "shut", legs: "stand", ears: -0.5, tailDy: 14, whip: 0 },
  // 9: Imperial Roar / Stomp Shockwave (rearing chest-high inhale & wide-jaw bellow w/ jade-mirror flash & fiery eyes!)
  { hx: 132, hy: -134, rearTop: -96, frontTop: -120, rearHem: -38, frontHem: -56, x0: -168, x1: 86, mouth: 1.0, eyes: "flare", legs: "roar", ears: 1.0, tailDy: -26, mirrorFlash: true, roarAura: true, whip: 1.35 },
  // 10: Sweeping Lunge / Spin-Claw (low predatory forward-whipping strike w/ blazing eyes, gilded sweep arc & trailing streamers!)
  { hx: 156, hy: -82, rearTop: -116, frontTop: -80, rearHem: -54, frontHem: -28, x0: -178, x1: 98, mouth: 0.94, eyes: "flare", legs: "sweep", ears: 0.85, tailDy: -22, mirrorFlash: true, whip: 1.5 },
];

/** Sculpted Southern Foshan/Heshan guardian lion-dance head mask (gilded lacquer, jade mirror, curved horn, tiered fur!). */
function lionHead(c: PaintCtx, hx: number, hy: number, pose: LionPose): void {
  const redEdge = P.umber[5]!;
  const goldEdge = P.bronze[4]!;
  const set = (lx: number, ly: number, v: number): void => {
    const X = Math.round(c.X(lx)), Y = Math.round(c.Y(ly));
    if (X >= c.buf.ox && X < c.buf.x1 && Y >= c.buf.oy && Y < c.buf.y1) c.buf.set(X, Y, v);
  };

  // 1. Billowing layered cream-ivory fur mane collar framing the back of the mask + sweeping gilded silk streamers
  const whip = pose.whip ?? 0.25;
  // Sweeping articulated imperial crimson-and-gold silk collar streamers whipping behind the mane!
  if (hy < -58) {
    const sLen = Math.round(46 + whip * 34);
    const sTop = hy - 22 - Math.round(whip * 12);
    const sBot = Math.min(-4, hy + 46);
    fill(c, hx - 52 - sLen, sTop, hx - 34, sBot, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      if (ly > -2) return 0;
      const t = clamp(((hx - 40) - lx) / Math.max(1, sLen), 0, 1);
      if (t <= 0 || t >= 1) return 0;
      // Two undulating ceremonial gilded silk ribbons (upper crimson-gold + lower gold-jade trim)
      const y1 = hy - 4 + t * (18 - whip * 22) + Math.sin(t * 7.2 + whip * 3) * (4.5 + whip * 4.5);
      const y2 = hy + 18 + t * (26 - whip * 18) + Math.cos(t * 6.4 - whip * 2.4) * (4.0 + whip * 3.5);
      const w1 = 4.6 * (1 - t * 0.45);
      const w2 = 3.8 * (1 - t * 0.42);
      const d1 = Math.abs(ly - y1), d2 = Math.abs(ly - y2);
      if (d1 > w1 && d2 > w2) return 0;
      const isR1 = d1 <= w1;
      const d = isR1 ? d1 : d2;
      const rw = isR1 ? w1 : w2;
      // Swallowtail gold-tassel tip at ribbon end
      if (t > 0.86) return d > rw * 0.45 ? P.gold[0]! : P.gold[2]!;
      if (d > rw - 1.15) return isR1 ? P.gold[1]! : P.bronze[2]!;
      if (isR1 && Math.abs(((t * 6) % 1) - 0.5) < 0.08) return P.gold[1]!;
      return isR1
        ? tone(P.red, clamp(0.38 + t * 0.28 + (d / rw) * 0.16, 0.22, 0.92), x, y, 0.14)
        : tone(P.gold, clamp(0.24 + t * 0.30 + (d / rw) * 0.18, 0.08, 0.84), x, y, 0.14);
    });
  }
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const py = Math.min(-10, hy - 44 + t * 88);
    const px = hx - 49 - Math.sin(t * Math.PI) * (11 + whip * 3);
    furPuff(c, px, py, 17 + Math.sin(t * Math.PI) * 5.5, 14.5, i * 11 + 3, -1);
  }
  // Trailing crimson-and-gold ceremonial collar tassels hanging below the mane (clamped above floor!)
  const ribBot = Math.min(-2, hy + 70);
  if (hy < -58 && ribBot > hy + 30) {
    fill(c, hx - 66, hy + 28, hx - 34, ribBot, (x, y, u, v) => {
      const wave = Math.sin(v * 5 + pose.mouth + whip * 2) * (0.14 + whip * 0.06);
      const uu = u + wave;
      const r1 = Math.abs(uu - 0.34) < 0.12;
      const r2 = Math.abs(uu - 0.68) < 0.10;
      if (!r1 && !r2) return 0;
      if (v > 0.84) return v > 0.92 ? P.gold[0]! : P.gold[2]!;
      return tone(P.red, clamp(0.42 + v * 0.30 + (r2 ? 0.10 : 0), 0.28, 0.90), x, y, 0.14);
    });
  }

  // 2. Far flapping lion ear (behind crown) & sweeping curved antique-gold guardian unicorn horn (Jiao)
  const drawEar = (ex: number, ey: number, sc: number, isNear: boolean): void => {
    const tilt = pose.ears * 8;
    fill(c, ex - 18 * sc, ey - 24 * sc - Math.max(0, tilt), ex + 18 * sc, ey + 14 * sc - Math.min(0, tilt), (x, y) => {
      const lx = c.lx(x + 0.5) - ex, ly = c.ly(y + 0.5) - ey;
      // angled leaf-shaped guardian ear silhouette tilting with pose.ears
      const rx = lx * 0.92 + ly * (pose.ears < 0 ? -0.35 : 0.25);
      const ry = -lx * (pose.ears < 0 ? -0.35 : 0.25) + ly * 0.92 + tilt * 0.5;
      const d = Math.hypot(rx / (13 * sc), ry / (18 * sc));
      if (d > 1) return 0;
      if (d > 0.86) return isNear ? redEdge : P.red[5]!;
      if (d > 0.72) return isNear ? P.gold[1]! : P.bronze[2]!;
      // fluffy cream inner ear tuft
      if (Math.hypot((rx - 2 * sc) / (6.5 * sc), (ry + 2 * sc) / (9 * sc)) < 1) {
        return tone(P.paper, clamp(0.14 + (isNear ? 0 : 0.22) + (ry / 18) * 0.25, 0.04, 0.72), x, y, 0.14);
      }
      return tone(P.red, clamp((isNear ? 0.44 : 0.62) - rx / 30 + ry / 36, 0.28, 0.94), x, y, 0.14);
    });
  };
  drawEar(hx + 24, hy - 48, 0.78, false);

  // Curved carved antique-gold horn with lotus collar & crimson pom-pom finial
  fill(c, hx - 46, hy - 86, hx + 4, hy - 38, (x, y) => {
    const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
    const t = clamp(((hy - 42) - ly) / 38, 0, 1);
    if (ly > hy - 42 || ly < hy - 80) return 0;
    const hcx = hx - 10 - Math.pow(t, 1.35) * 24;
    const hw = 9.5 * (1 - t * 0.72);
    const dx = lx - hcx;
    if (Math.abs(dx) > hw) return 0;
    if (Math.abs(dx) > hw - 1.3 && dx < 0) return goldEdge;
    // carved lotus base collar ring
    if (t < 0.16) return Math.abs(dx) > hw - 2 ? P.bronze[4]! : dx > 0 ? P.jade[1]! : P.jade[3]!;
    // horizontal gilded scroll ribs along horn
    const rib = ((t * 5.5) % 1) < 0.14;
    if (rib) return P.bronze[4]!;
    return tone(P.gold, clamp(0.32 - (dx / Math.max(1, hw)) * 0.32 - t * 0.12, 0.04, 0.84), x, y, 0.14);
  });
  // tiny crimson pom-pom crown atop the golden horn tip
  oval(c, hx - 34, hy - 80, 6.5, 6.5, (x, y, du, dv, d) => {
    if (d > 0.78 && (du < 0 || dv > 0)) return redEdge;
    if (d < 0.25 && du > 0 && dv < 0) return P.gold[1]!;
    return tone(P.red, clamp(0.34 - du * 0.22 + dv * 0.26, 0.18, 0.88), x, y, 0.14);
  });

  // 3. Articulated Hinged Lower Jaw, Shadowed Cavern Throat, Curled Tongue, Ivory Fangs, Chin Beard & Throat Bell!
  const jy = Math.min(-13, hy + 32 + pose.mouth * 20);
  if (pose.mouth > 0.10) {
    // Deep crimson-lacquer roaring mouth interior (blazing golden-ember breath core on Imperial Roar!)
    fill(c, hx - 12, hy + 14, hx + 54, jy + 2, (x, y, u, v) => {
      if (u < 0.06 || v > 0.94) return P.lacquer[4]!;
      if (pose.roarAura) {
        const core = Math.hypot((u - 0.56) * 1.4, (v - 0.45) * 1.5);
        if (core < 0.42) return P.ember[0]!;
        if (core < 0.72) return tone(P.ember, clamp((core - 0.35) * 1.8, 0.10, 0.88), x, y, 0.14);
      }
      return tone(P.red, clamp(0.84 - u * 0.18 + v * 0.12, 0.60, 0.98), x, y, 0.14);
    });
    // Sculpted curled vermilion velvet tongue inside open maw
    oval(c, hx + 22, jy - 6, 20, 7.5, (x, y, du, dv, d) => {
      if (d > 0.82 && dv > 0) return redEdge;
      if (Math.abs(dv + 0.15) < 0.18 && du > -0.4 && du < 0.5) return P.red[1]!;
      return tone(P.red, clamp(0.34 + dv * 0.28 - du * 0.14, 0.18, 0.84), x, y, 0.14);
    });
    // Gleaming carved lower ivory fangs rising cleanly along the lower jaw rim
    for (const [fx, fLen] of [[hx + 14, 7], [hx + 27, 5.5], [hx + 40, 8]] as const) {
      const yBase = jy - 5;
      fill(c, fx - 3.5, yBase - fLen, fx + 3.5, yBase, (x, y) => {
        const lx = c.lx(x + 0.5) - fx;
        const vt = (yBase - c.ly(y + 0.5)) / fLen;
        const tw = 3.2 * (1 - vt * 0.72);
        if (Math.abs(lx) > tw) return 0;
        if (lx < -tw + 1.0) return P.paper[3]!;
        return lx > 0 ? P.paper[0]! : P.paper[1]!;
      });
    }
  }
  // Sculpted lacquered lower jaw plate with antique gold lip rim
  fill(c, hx - 16, jy - 8, hx + 58, jy + 13, (x, y) => {
    const lx = c.lx(x + 0.5) - (hx + 20), ly = c.ly(y + 0.5) - (jy + 1);
    const d = Math.hypot(lx / 36, ly / 10.5);
    if (d > 1) return 0;
    if (d > 0.84 && ly > 0) return redEdge;
    if (ly < -5.8) return lx > 0 ? P.gold[0]! : P.gold[2]!; // gilded lower lip rim
    const lit = clamp(0.50 - lx / 68 + ly / 22, 0.28, 0.94);
    return tone(P.red, lit, x, y, 0.14);
  });
  // Lush cascading scalloped white-ivory lion chin beard + antique bronze throat bell (clamped cleanly above y = -1!)
  const beardAvail = Math.max(0, -1 - (jy + 8));
  if (beardAvail > 4) {
    furBand(c, hx - 10, hx + 52, jy + 8, Math.min(22, beardAvail), 31, 9);
    if (beardAvail > 12) furBand(c, hx - 2, hx + 46, jy + 14, Math.min(24, beardAvail - 6), 37, 10);
    if (jy + 22 < -1) {
      oval(c, hx + 18, jy + 15, 6.5, 6.5, (x, y, du, dv, d) => {
        if (d > 0.82) return goldEdge;
        if (Math.abs(dv - 0.15) < 0.16) return P.bronze[4]!;
        return tone(P.gold, clamp(0.28 - du * 0.30 + dv * 0.25, 0.04, 0.82), x, y, 0.14);
      });
    }
  }

  // 4. Multi-Faceted Vermilion & Oxblood Guardian Lion Skull with Carved Gold Cloud-Scrolls & Jade Studs!
  fill(c, hx - 58, hy - 54, hx + 64, hy + 34, (x, y) => {
    const lx = c.lx(x + 0.5) - hx, ly = c.ly(y + 0.5) - hy;
    // Sculpted lion-mask silhouette: domed cranium, flared puffed cheeks, protruding muzzle ridge!
    const cranium = Math.hypot((lx + 4) / 52, (ly + 8) / 44);
    const cheek = Math.hypot((lx - 14) / 48, (ly - 10) / 24);
    const snout = Math.hypot((lx - 44) / 22, (ly - 8) / 18);
    const d = Math.min(cranium, cheek, snout);
    if (d > 1) return 0;
    // Selective material-tinted shadow contour along rear/bottom rim + warm gold outer filigree trim
    if (d > 0.92 && (lx < -10 || ly > 12)) return redEdge;
    if (d > 0.85 && d <= 0.94 && (ly > 14 || lx < -32)) return ly > 16 ? P.gold[2]! : P.bronze[2]!;
    // Carved gilded cheek cloud-scroll medallion on the main cheek plate
    const scDx = lx + 12, scDy = ly - 10;
    const scR = Math.hypot(scDx, scDy);
    const scAng = Math.atan2(scDy, scDx);
    if (scR > 4 && scR < 17 && Math.abs(((scR / 5.5 + scAng / (Math.PI * 2)) % 1 + 1) % 1 - 0.5) < 0.16) {
      return scDx > 0 ? P.gold[1]! : P.bronze[2]!;
    }
    // Carved antique-gold brow scroll & cheek contour ridges
    if (lx > -34 && lx < 48 && Math.abs(ly - (-26 + Math.pow((lx - 16) / 40, 2) * 12)) < 2.2) {
      return lx > 10 ? P.gold[0]! : P.gold[2]!;
    }
    // Emerald-jade inlay temple stud on the cheek
    if (Math.hypot(lx + 24, ly + 8) < 4.5) {
      const jd = Math.hypot(lx + 24, ly + 8);
      return jd > 3.2 ? P.gold[1]! : lx > -24 ? P.jade[0]! : P.jade[2]!;
    }
    // Flared carved gilded upper-lip trim curving cleanly across the muzzle
    if (ly > 15 && lx > -8 && lx < 58 && Math.abs(ly - (20 - Math.sin((lx + 8) / 66 * Math.PI) * 5)) < 2.4) {
      return lx > 20 ? P.gold[0]! : P.gold[2]!;
    }
    // Sculpted 3D Imperial lacquer lighting: deep cinnabar-vermilion to oxblood matching Ink Palace & Bao (ZERO flat coral-orange!)
    const lit = (lx * 0.55 - ly * 0.72) / 56;
    const specular = Math.hypot((lx - 8) / 20, (ly + 24) / 12) < 1 ? -0.10 : 0;
    return tone(P.red, clamp(0.54 - lit * 0.24 + specular, 0.28, 0.94), x, y, 0.14);
  });

  // 4b. Gleaming Carved Upper Ivory Fangs overhanging the roaring mouth directly beneath the gilded upper lip!
  if (pose.mouth > 0.14) {
    for (const [fx, fLen, fW] of [
      [hx + 8, 9.5, 3.6], [hx + 19, 6.2, 3.0], [hx + 29, 6.2, 3.0], [hx + 41, 10.2, 3.8], [hx + 50, 7.5, 3.0],
    ] as const) {
      const yBase = hy + 23;
      fill(c, fx - fW - 1, yBase, fx + fW + 1, yBase + fLen + 1, (x, y) => {
        const lx = c.lx(x + 0.5) - fx;
        const vt = clamp((c.ly(y + 0.5) - yBase) / fLen, 0, 1);
        const tw = fW * (1 - vt * 0.76);
        if (Math.abs(lx) > tw) return 0;
        if (lx < -tw + 1.1 || vt > 0.88) return P.paper[3]!;
        return lx > 0 ? P.paper[0]! : P.paper[1]!;
      });
    }
  }

  // 5. Octagonal Carved Antique-Gold & Glowing Emerald-Jade Forehead Mirror (Bagua Mirror + Telegraph Flash Burst!)
  const mx = hx + 4, my = hy - 34;
  const flashPad = pose.mirrorFlash ? 24 : 13;
  fill(c, mx - flashPad, my - flashPad, mx + flashPad, my + flashPad, (x, y) => {
    const dx = c.lx(x + 0.5) - mx, dy = c.ly(y + 0.5) - my;
    const oct = Math.max(Math.abs(dx), Math.abs(dy), (Math.abs(dx) + Math.abs(dy)) * 0.72);
    if (oct > 11.5) {
      if (!pose.mirrorFlash) return 0;
      // Crisp 4-point imperial jade-gold spirit starburst rays radiating from forehead mirror on telegraph/roar/sweep!
      const adx = Math.abs(dx), ady = Math.abs(dy);
      const onAxis = (adx < 2.2 && ady < 23) || (ady < 2.2 && adx < 23);
      const onDiag = Math.abs(adx - ady) < 1.8 && Math.hypot(dx, dy) < 18.5;
      if (!onAxis && !onDiag) return 0;
      const dist = Math.hypot(dx, dy);
      if (dist < 15.5) return P.paper[0]!;
      return onAxis ? P.gold[0]! : P.jade[0]!;
    }
    if (oct > 9.8) return pose.mirrorFlash ? P.gold[0]! : goldEdge;
    if (oct > 7.4) return dx - dy > 0 ? P.gold[0]! : (pose.mirrorFlash ? P.gold[1]! : P.gold[2]!);
    // glowing jade spirit mirror with blazing core on mirrorFlash frames
    if (pose.mirrorFlash) {
      if (Math.hypot(dx, dy) < 4.5) return P.paper[0]!;
      return tone(P.jade, clamp(0.06 + Math.hypot(dx, dy) / 20, 0.02, 0.44), x, y, 0.12);
    }
    if (Math.abs(dx + dy + 2) < 1.8) return P.paper[0]!;
    return tone(P.jade, clamp(0.24 + (dy - dx) / 22, 0.04, 0.80), x, y, 0.14);
  });

  // 6. Sculpted Multi-Lobed Carved Golden Lion Snout-Bulb with Scroll Nostrils & Specular Highlight
  const nx = hx + 50, ny = hy + 6;
  fill(c, nx - 18, ny - 16, nx + 20, ny + 16, (x, y) => {
    const dx = c.lx(x + 0.5) - nx, dy = c.ly(y + 0.5) - ny;
    const lobeC = Math.hypot(dx / 15, dy / 13);
    const lobeL = Math.hypot((dx + 9) / 9, (dy - 4) / 8);
    const lobeR = Math.hypot((dx - 8) / 8, (dy - 4) / 8);
    const d = Math.min(lobeC, lobeL, lobeR);
    if (d > 1) return 0;
    if (d > 0.86 && (dy > 2 || dx < -4)) return goldEdge;
    // dark curled nostril scrolls
    if (Math.hypot((dx + 5) / 3.5, (dy - 4) / 2.6) < 1 || Math.hypot((dx - 7) / 3.0, (dy - 4) / 2.4) < 1) return P.umber[5]!;
    if (Math.hypot((dx - 2) / 5.5, (dy + 4.5) / 3.8) < 1) return P.gold[0]!;
    return tone(P.gold, clamp(0.32 - dx / 36 + dy / 28, 0.06, 0.84), x, y, 0.14);
  });

  // 7. Expressive Sculpted Guardian Lion Eyes (Gold Eyelids, Sparkling Catchlight / Swirl / Wince) & Fluffy Fur Brows!
  const drawEye = (ex: number, ey: number, rx: number, ry: number): void => {
    // Gilded carved eye-socket bezel
    oval(c, ex, ey, rx + 3, ry + 3, (x, y, du, dv, d) => {
      if (d > 0.86 && dv > 0) return goldEdge;
      return tone(P.gold, clamp(0.26 - du * 0.24 + dv * 0.26, 0.06, 0.80), x, y, 0.14);
    });
    if (pose.eyes === "shut") {
      oval(c, ex, ey, rx, ry, (x, y, _du, dv) => tone(P.red, clamp(0.40 + dv * 0.25, 0.20, 0.86), x, y, 0.14));
      // graceful curved gold-lashed closed eyelid arc
      for (let lx = -rx + 1; lx <= rx - 1; lx += 0.5) {
        const ly = ey + 2 - Math.cos((lx / rx) * Math.PI * 0.5) * 4;
        set(ex + lx, ly, P.ink[0]!);
        set(ex + lx, ly + 1, P.ink[0]!);
        set(ex + lx, ly - 1, P.gold[1]!);
      }
      return;
    }
    if (pose.eyes === "squeeze") {
      oval(c, ex, ey, rx, ry, (x, y, _du, dv) => tone(P.red, clamp(0.46 + dv * 0.25, 0.24, 0.88), x, y, 0.14));
      // crisp bold wincing chevron "> <" pointing inward toward the snout bridge
      const dir = ex < hx + 30 ? 1 : -1;
      for (let t = 0; t <= 1; t += 0.05) {
        const lx = ex + dir * (-rx * 0.55 + t * rx * 1.05);
        const span = (1 - t) * (ry * 0.48);
        set(lx, ey - span, P.ink[0]!);
        set(lx, ey - span + 1, P.ink[0]!);
        set(lx, ey + span, P.ink[0]!);
        if (t < 0.7) set(lx, ey - span - 1, P.gold[1]!);
      }
      return;
    }
    // Crisp expressive open, blazing fiery flare, or staggered swirl eye with fierce slanted gilded guardian brow-lid!
    const isFlare = pose.eyes === "flare";
    oval(c, ex, ey, rx, ry, (x, y, du, dv, d) => {
      if (d > 0.82) return isFlare ? P.ember[3]! : P.lacquer[4]!;
      // Fierce regal slanted upper lacquer eyelid (angles boldly down toward snout -> ferocious guardian charisma!)
      const lidCut = (pose.eyes === "open" || isFlare) ? (-0.52 + du * (pose.mouth > 0.7 ? 0.36 : 0.22)) : -1.2;
      if (dv < lidCut) {
        if (dv > lidCut - 0.18) return P.gold[0]!;
        return tone(P.red, clamp(0.36 - du * 0.20, 0.18, 0.86), x, y, 0.14);
      }
      if (pose.eyes === "swirl") {
        const r = Math.sqrt(d);
        const a = Math.atan2(dv, du);
        const sp = ((r * 2.6 + a / (Math.PI * 2)) % 1 + 1) % 1;
        return sp < 0.34 ? P.ink[0]! : P.paper[0]!;
      }
      if (isFlare) {
        // Blazing incandescent imperial ember eye on telegraph/roar/pounce/sweep frames!
        const pd = Math.hypot((du - 0.14) * 1.12, (dv - 0.04) * 1.05);
        if (pd < 0.36) return P.paper[0]!;
        if (pd < 0.64) return tone(P.ember, clamp((pd - 0.30) * 1.8, 0.04, 0.65), x, y, 0.12);
        return tone(P.gold, clamp(0.18 + dv * 0.30, 0.04, 0.72), x, y, 0.12);
      }
      // Bold obsidian pupil + rich golden guardian iris + crisp twin catchlights!
      const pd = Math.hypot((du - 0.14) * 1.05, (dv - 0.04) * 1.05);
      if (pd < 0.50) {
        if (Math.hypot(du - 0.34, dv + 0.14) < 0.18 || Math.hypot(du + 0.02, dv - 0.20) < 0.09) return P.paper[0]!;
        return P.ink[0]!;
      }
      if (pd < 0.70) return tone(P.gold, clamp(0.20 + dv * 0.36, 0.04, 0.78), x, y, 0.14);
      return dv < lidCut + 0.18 ? P.paper[2]! : P.paper[0]!;
    });
    // Fiery trailing temple glint streaming backward from the outer eye corner on blazing combat frames
    if (isFlare) {
      fill(c, ex - rx - 14, ey - 5, ex - rx + 2, ey + 3, (x, y) => {
        const dx = (ex - rx) - c.lx(x + 0.5), dy = c.ly(y + 0.5) - (ey - 1 - dx * 0.18);
        if (dx < 0 || dx > 14 || Math.abs(dy) > 2.4 * (1 - dx / 15)) return 0;
        return dx < 5 ? P.paper[0]! : dx < 10 ? P.ember[0]! : P.gold[1]!;
      });
    }
  };
  drawEye(hx + 16, hy - 10, 12.5, 11.5);
  drawEye(hx + 42, hy - 12, 8.0, 9.0);
  // Expressive arched billowing scalloped cream-ivory fur eyebrows framing the jade forehead mirror!
  furBand(c, hx - 6, hx + 54, hy - 25, 9, 17, 8, 5);

  // 8. Near flapping ear & sculpted fluffy white cheek sideburn tuft framing the jaw hinge!
  drawEar(hx - 28, hy - 44, 1.0, true);
  furPuff(c, hx - 22, Math.min(-11, hy + 18), 13, 11, 43, -1);
  furPuff(c, hx - 12, Math.min(-9, hy + 26), 10, 9, 47, -1);
}

/** Embroidered imperial crimson-and-gold dragon-scale lion cape, dorsal fur crest, hem border & cloud-plume tail! */
function lionBody(c: PaintCtx, pose: LionPose): void {
  const { x0, x1 } = pose;
  const redEdge = P.umber[5]!;
  const goldEdge = P.bronze[4]!;
  const topAt = (lx: number): number => {
    const t = clamp((lx - x0) / (x1 - x0), 0, 1);
    const hump = Math.sin(t * Math.PI) * 13;
    return pose.rearTop + (pose.frontTop - pose.rearTop) * t - hump;
  };
  const hemAt = (lx: number): number => {
    const t = clamp((lx - x0) / (x1 - x0), 0, 1);
    // graceful sagging festival silk belly curve + subtle cloth ripple
    const sag = Math.sin(t * Math.PI) * 7 + Math.sin(t * Math.PI * 5) * 2.2;
    return pose.rearHem + (pose.frontHem - pose.rearHem) * t + sag;
  };

  // 1. Expressive Curved Lion Tail (crimson braided base, gilded collar ring & lush billowing white cloud-plume!)
  const tx0 = x0 + 6, ty0 = pose.rearTop + 8;
  const tx1 = x0 - (pose.tailDy > 10 ? 4 : 24), ty1 = Math.min(-18, pose.rearTop - 16 + pose.tailDy);
  fill(c, tx1 - 24, ty1 - 26, tx0 + 8, Math.min(-1, ty0 + 16), (x, y) => {
    const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
    if (ly > -1) return 0;
    const t = clamp((tx0 - lx) / Math.max(1, tx0 - tx1), 0, 1);
    const cy = ty0 + (ty1 - ty0) * Math.pow(t, 0.85) - Math.sin(t * Math.PI) * 8;
    const hw = 7.5 - t * 2.2;
    if (lx > tx0 || lx < tx1 || Math.abs(ly - cy) > hw) return 0;
    if (Math.abs(ly - cy) > hw - 1.3 && ly > cy) return redEdge;
    if (t > 0.72 && t < 0.90) return ly < cy ? P.gold[0]! : P.bronze[3]!;
    return tone(P.red, clamp(0.38 + (ly - cy) / (hw * 2.2), 0.18, 0.90), x, y, 0.14);
  });
  furPuff(c, tx1 - 3, ty1 - 6, 15, 14, 71, -1);
  furPuff(c, tx1 - 11, ty1 - 13, 11, 10, 73, -1);
  furPuff(c, tx1 + 5, ty1 - 11, 9.5, 8.5, 79, -1);

  // 2. Main Sculpted Embroidered Imperial Silk Cape (dragon scales, draped cloth valleys & obsidian/gold border!)
  const minT = Math.min(pose.rearTop, pose.frontTop) - 18;
  const maxH = Math.min(-1, Math.max(pose.rearHem, pose.frontHem) + 14);
  fill(c, x0 - 4, minT, x1 + 6, maxH, (x, y) => {
    const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
    if (lx < x0 || lx > x1 || ly > -1) return 0;
    const top = topAt(lx), hem = Math.min(-2, hemAt(lx));
    if (ly < top || ly > hem) return 0;
    const v = clamp((ly - top) / Math.max(1, hem - top), 0, 1);
    const u = clamp((lx - x0) / Math.max(1, x1 - x0), 0, 1);
    // Organic rounded rear silk drape instead of a ruler-straight vertical edge
    const rumpCurve = Math.pow((v - 0.5) * 2, 2) * 4.5;
    if (lx < x0 + rumpCurve) return 0;
    if (lx < x0 + rumpCurve + 1.5 || lx > x1 - 1.5) return redEdge;
    // Sculpted vertical cloth drapery folds hanging gently between front & rear performers
    const fold = Math.sin(u * Math.PI * 5.2 + v * 0.8) * 0.10 * Math.pow(v, 0.6);
    // 2a. Gilded imperial spine ribbon inlaid with emerald-jade diamond medallions (v < 0.15)
    if (v < 0.15) {
      if (v > 0.125) return goldEdge;
      const md = (((lx + 240) % 24) + 24) % 24 - 12;
      const my = (v - 0.07) * 52;
      if (Math.abs(md) + Math.abs(my) < 4.2) return Math.abs(md) + Math.abs(my) > 3.1 ? P.gold[0]! : P.jade[1]!;
      return tone(P.gold, clamp(0.18 + v * 2.4 + fold, 0.04, 0.80), x, y, 0.14);
    }
    // 2b. Ornate obsidian-lacquer & antique-gold key-fret hem border band (v > 0.78)
    if (v > 0.78) {
      if (v < 0.835) return v < 0.81 ? P.gold[1]! : P.bronze[3]!;
      if (v > 0.96) return P.lacquer[4]!;
      const kf = (((lx + 240) % 18) + 18) % 18;
      if ((kf > 4 && kf < 14 && v > 0.865 && v < 0.925) && (kf < 6 || kf > 12 || v < 0.885 || v > 0.908)) {
        return P.bronze[2]!;
      }
      return tone(P.lacquer, clamp(0.46 + (v - 0.78) * 1.4 + fold, 0.24, 0.94), x, y, 0.14);
    }
    // 2c. Embroidered golden dragon-scale arcs (Seigaiha silk brocade) over richly shaded vermilion silk!
    const sc = 16;
    const rowH = 11;
    const row = Math.floor((ly - top) / rowH);
    const ox = (row % 2) * (sc * 0.5);
    const sx = (((lx + ox + 400) % sc) + sc) % sc - sc * 0.5;
    const sy = (((ly - top) % rowH) + rowH) % rowH;
    const rDist = Math.hypot(sx, sy);
    if (Math.abs(rDist - sc * 0.48) < 1.15) {
      return tone(P.gold, clamp(0.24 + v * 0.36 + fold, 0.08, 0.84), x, y, 0.14);
    }
    // Subtle dark scale-lap shadow directly under each golden arc (deep imperial vermilion-to-oxblood brocade!)
    const lapSh = (rDist > sc * 0.48 && rDist < sc * 0.48 + 2.4) ? 0.15 : 0;
    const lit = clamp(0.36 + v * 0.40 + lapSh + fold + (u < 0.18 ? (0.18 - u) * 0.7 : 0), 0.26, 0.96);
    return tone(P.red, lit, x, y, 0.14);
  });

  // 3. Sculpted overlapping cream-ivory dorsal spine fur tufts & billowing lower hem fur fringe!
  for (let lx = x0 + 12; lx < x1 - 6; lx += 19) {
    furPuff(c, lx, topAt(lx) - 3, 9.5, 6.2, Math.round(lx) % 29, -1);
  }
  const hemSteps = Math.max(8, Math.round((x1 - x0) / 14));
  for (let i = 0; i <= hemSteps; i++) {
    const lx = x0 + 6 + (i / hemSteps) * (x1 - x0 - 12);
    furPuff(c, lx, Math.min(-5.5, hemAt(lx) + 3), 9.5, 6.0, i * 13 + 5, -1);
  }
}

/** One lion-dance performer's leg: draped antique-gold brocade festival trousers, sculpted fur paw cuff & Kung-Fu slipper! */
function leg(c: PaintCtx, hipX: number, hipY: number, footX: number, footY: number, kneeOut: number, isFar = false, flip = 1): void {
  const kx = (hipX + footX) * 0.5 + kneeOut, ky = (hipY + footY) * 0.5;
  const darkTint = isFar ? 0.24 : 0;
  const goldEdge = P.bronze[4]!;
  // Soft grounded stone contact shadow beneath planted feet
  if (footY >= -1) {
    fill(c, footX - 15, -1, footX + 15, 2, (x) => {
      const lx = (c.lx(x + 0.5) - footX) * flip;
      if (lx < -11 || lx > 14) return 0;
      return lx > -8 && lx < 10 ? P.karst[7]! : P.karst[6]!;
    });
  }
  // Sculpted baggy gold brocade trouser segments with smooth rounded capsule ends (ZERO square knee corners!)
  const drawTrouserSeg = (ax: number, ay: number, bx: number, by: number, radA: number, radB: number): void => {
    const dx = bx - ax, dy = by - ay, l2 = Math.max(1, dx * dx + dy * dy);
    const len = Math.sqrt(l2);
    const nx = -dy / len, ny = dx / len;
    const pad = Math.max(radA, radB) + 4;
    fill(c, Math.min(ax, bx) - pad, Math.min(ay, by) - pad, Math.max(ax, bx) + pad, Math.max(ay, by) + pad, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const t = clamp(((lx - ax) * dx + (ly - ay) * dy) / l2, 0, 1);
      const px = ax + dx * t, py = ay + dy * t;
      const rad = radA + (radB - radA) * t + Math.sin(t * Math.PI) * 2.0;
      const dist = Math.hypot(lx - px, ly - py);
      if (dist > rad) return 0;
      const side = ((lx - px) * nx + (ly - py) * ny) * flip;
      const u = clamp(side / Math.max(1, rad), -1, 1);
      if (dist > rad - 1.35 && (u < 0 || isFar)) return goldEdge;
      // ceremonial crimson trouser seam piping along outer thigh/shin
      if (Math.abs(u - 0.12) < 0.15) return tone(P.red, clamp(0.42 + darkTint, 0.24, 0.92), x, y, 0.14);
      const crease = Math.sin(t * Math.PI * 3.5) * 0.08;
      return tone(P.gold, clamp(0.36 - u * 0.28 + darkTint + crease, 0.08, 0.92), x, y, 0.14);
    });
  };
  drawTrouserSeg(hipX, hipY, kx, ky, 9.0, 8.6);
  drawTrouserSeg(kx, ky, footX, footY - 12, 8.4, 6.8);
  // Fluffy scalloped cream-ivory lion-paw fur ankle ruff!
  furPuff(c, footX, footY - 12, 10.5, 5.2, Math.round(footX) % 19 + (isFar ? 7 : 0), footY - 2);
  // Traditional martial-arts lacquered Kung-Fu slipper facing `flip` (+1 right, -1 left) with pale cloud sole & gilt toe trim
  fill(c, footX - 14, footY - 10, footX + 14, footY + 1, (x, y) => {
    const lx = (c.lx(x + 0.5) - footX) * flip, ly = c.ly(y + 0.5) - footY;
    const toeTop = lx > 4 ? -6.5 + (lx - 4) * 0.62 : -9.8;
    if (ly < toeTop || ly > 0 || lx < -9.5 || lx > 13.5) return 0;
    if (ly > -0.9 || lx < -8.2) return P.lacquer[4]!;
    if (ly > -2.8) return isFar ? P.paper[3]! : lx > 2 ? P.paper[0]! : P.paper[2]!; // crisp pale cloth sole
    if (lx > 9.5 && ly < -2.6) return P.gold[2]!; // antique-gold shoe toe trim
    if (ly < -7.2) return P.red[3]!; // crimson slipper collar
    return tone(P.lacquer, clamp(0.48 - lx / 22 + darkTint, 0.24, 0.94), x, y, 0.14);
  });
}

function lionLegs(c: PaintCtx, pose: LionPose, which: "far" | "near"): void {
  const isFar = which === "far";
  const feet: [number, number][] = isFar ? [[-114, 0], [26, 0]] : [[-82, 0], [58, 0]];
  feet.forEach(([fx], i) => {
    const front = i === 1;
    const hem = front ? pose.frontHem : pose.rearHem;
    let hipX = fx, footX = fx, footY = 0, knee = front ? 7 : -7;
    switch (pose.legs) {
      case "crouch": knee = front ? 17 : -17; footX = fx + (front ? 12 : -14); break;
      case "leap": footX = fx + (front ? 34 : -40); footY = hem + 32; knee = front ? -12 : 12; break;
      case "kneel": if (front) { footX = fx - 18; footY = 0; knee = 23; } break;
      case "bow": if (front) { footX = fx + 5; knee = 19; } break;
      case "roar": knee = front ? 14 : -18; footX = fx + (front ? 18 : -16); footY = front && !isFar ? -10 : 0; break;
      case "sweep": knee = front ? 22 : -14; footX = fx + (front ? 30 : -22); footY = 0; break;
    }
    if (pose.legs === "leap") hipX = fx + (front ? 8 : -8);
    leg(c, hipX, hem + 4, footX, footY, knee, isFar);
  });
}

/** Out-of-costume martial-arts lion-dance acrobat bowing in painterly 1:1 pixel art (matching Bao & Hall folk!). */
function performer(c: PaintCtx, x: number, flip: number, seed: number): void {
  const set = (lx: number, ly: number, v: number): void => {
    const X = Math.round(c.X(lx)), Y = Math.round(c.Y(ly));
    if (X >= c.buf.ox && X < c.buf.x1 && Y >= c.buf.oy && Y < c.buf.y1) c.buf.set(X, Y, v);
  };
  // Grounded martial stance legs & slippers oriented symmetrically in bowing direction `flip`!
  leg(c, x - flip * 5, -42, x - flip * 7, 0, flip * 3, true, flip);
  leg(c, x + flip * 5, -42, x + flip * 6, 0, flip * 4, false, flip);

  // Fluttering crimson martial headband ribbon tails behind head (symmetric for flip = ±1)
  const hx = x + flip * 25, hy = -84;
  const rxA = hx - flip * 22, rxB = hx - flip * 5;
  fill(c, Math.min(rxA, rxB), hy - 8, Math.max(rxA, rxB), hy + 12, (px, py, u, v) => {
    const uu = flip > 0 ? 1 - u : u;
    const wave = Math.sin(uu * 5 + seed) * 0.16;
    const vv = v + wave;
    if (Math.abs(vv - 0.36) < 0.11 || Math.abs(vv - 0.64) < 0.09) {
      return tone(P.red, clamp(0.38 + uu * 0.35, 0.24, 0.88), px, py, 0.14);
    }
    return 0;
  });

  // Bowing cream cotton Kung-Fu tunic with crimson frog-knot front placket, standing collar & cinched waist sash
  // (smooth tapered hem — ZERO dark half-moon butt cap!)
  const tx0 = x - flip * 1, ty0 = -41, tx1 = x + flip * 19, ty1 = -74;
  const dx = tx1 - tx0, dy = ty1 - ty0, l2 = dx * dx + dy * dy;
  const tLen = Math.sqrt(l2);
  const nx = -dy / tLen, ny = dx / tLen;
  fill(c, Math.min(tx0, tx1) - 18, ty1 - 14, Math.max(tx0, tx1) + 18, ty0 + 12, (px, py) => {
    const lx = c.lx(px + 0.5), ly = c.ly(py + 0.5);
    const rawT = ((lx - tx0) * dx + (ly - ty0) * dy) / l2;
    if (rawT < -0.14 || rawT > 1.16) return 0;
    const t = clamp(rawT, 0, 1);
    const cx = tx0 + dx * t, cy = ty0 + dy * t;
    const dist = Math.hypot(lx - cx, ly - cy);
    const rad = rawT < 0 ? 10.8 * (1 + rawT * 2.2) : 10.6 + Math.sin(t * Math.PI) * 2.0 - (t > 0.82 ? (t - 0.82) * 10 : 0);
    if (dist > rad) return 0;
    const side = ((lx - cx) * nx + (ly - cy) * ny) * flip; // >0 front belly, <0 upper back
    // Draped lower cream tunic hem peeking neatly below the cinched crimson waist sash
    if (rawT < 0.04) {
      if (dist > rad - 1.2 && ly > cy) return P.paper[3]!;
      return tone(P.paper, clamp(0.28 + (ly - cy) / 22, 0.10, 0.72), px, py, 0.14);
    }
    // Cinched oxblood-crimson silk waist sash with subtle gold tie highlight & shaded underside
    if (rawT >= 0.04 && rawT < 0.21) {
      if (rawT < 0.075 && ly > cy) return P.umber[4]!;
      if (Math.abs(rawT - 0.125) < 0.025 && side > 2) return P.gold[1]!;
      return tone(P.red, clamp(0.42 + (ly - cy) / 20, 0.24, 0.88), px, py, 0.14);
    }
    // Standing crimson Kung-Fu collar ring at top of tunic
    if (rawT > 0.90) {
      return tone(P.red, clamp(0.40 + (ly - cy) / 18, 0.24, 0.86), px, py, 0.14);
    }
    // Selective warm linen underside shadow only along bottom belly rim
    if (dist > rad - 1.3 && ly > cy + 2) return P.paper[3]!;
    // Traditional crimson front placket & tiny frog buttons along bowed chest
    if (side > rad * 0.48 && t > 0.24 && t < 0.88) {
      if (Math.abs(((t * 5.2) % 1) - 0.5) < 0.11 && side > rad * 0.62) return P.gold[1]!;
      return tone(P.red, clamp(0.46 + (ly - cy) / 24, 0.26, 0.88), px, py, 0.14);
    }
    const fold = Math.sin(t * Math.PI * 3.0) * 0.06;
    const lit = clamp(0.14 + (ly - cy) / 22 - (side / Math.max(1, rad)) * 0.10 + fold, 0.03, 0.72);
    return tone(P.paper, lit, px, py, 0.14);
  });
  // Short trailing crimson sash ribbon fluttering at the hip
  fill(c, tx0 - flip * 10, ty0 - 4, tx0 + flip * 6, ty0 + 13, (px, py) => {
    const lx = (c.lx(px + 0.5) - tx0) * flip, ly = c.ly(py + 0.5) - ty0;
    if (ly < 0 || ly > 11) return 0;
    const rc = -3 - ly * 0.35;
    if (Math.abs(lx - rc) > 1.7) return 0;
    return ly > 9 ? P.gold[1]! : tone(P.red, clamp(0.44 + ly * 0.03, 0.26, 0.88), px, py, 0.14);
  });

  // Shaded neck joining the standing Kung-Fu collar cleanly to the bowed portrait head!
  const neckX = x + flip * 21, neckY = -77;
  fill(c, neckX - 4, neckY - 4, neckX + 4, neckY + 5, (px, py) => {
    const d = Math.hypot((c.lx(px + 0.5) - neckX) / 3.4, (c.ly(py + 0.5) - neckY) / 4.2);
    if (d > 1) return 0;
    return c.ly(py + 0.5) > neckY + 1 ? P.skin[3]! : P.skin[2]!;
  });

  // Clasped arms bowed forward in respectful traditional martial-arts Baoquan (fist-in-palm) salute!
  const shX = x + flip * 14, shY = -67, hdX = x + flip * 26, hdY = -51;
  const adx = hdX - shX, ady = hdY - shY, al2 = Math.max(1, adx * adx + ady * ady);
  fill(c, Math.min(shX, hdX) - 7, Math.min(shY, hdY) - 7, Math.max(shX, hdX) + 7, Math.max(shY, hdY) + 7, (px, py) => {
    const lx = c.lx(px + 0.5), ly = c.ly(py + 0.5);
    const t = clamp(((lx - shX) * adx + (ly - shY) * ady) / al2, 0, 1);
    const ax = shX + adx * t, ay = shY + ady * t;
    const d = Math.hypot(lx - ax, ly - ay);
    const rad = t > 0.78 ? 4.4 : 4.2 + t * 0.9;
    if (d > rad) return 0;
    if (t > 0.80) {
      if (d > 3.3 && ly > ay) return P.skin[3]!;
      return (lx - ax) * flip > 0.6 ? P.skin[0]! : P.skin[1]!; // clasped martial hands
    }
    if (t > 0.72) return P.red[4]!; // crisp crimson sleeve cuff trim
    if (d > rad - 1.1 && ly > ay) return P.paper[3]!;
    return tone(P.paper, clamp(0.14 + (ly - ay) / 10, 0.04, 0.68), px, py, 0.14);
  });

  // Painterly sculpted 3/4 portrait head with topknot bun, curved dark bangs, crimson headband & joyful bowing smile!
  // Neat martial topknot bun tucked at the back crown
  oval(c, hx - flip * 7.5, hy - 8.5, 4.0, 3.6, (px, py, du, dv, d) => {
    if (d > 0.80 && dv > 0) return P.lacquer[4]!;
    return tone(P.lacquer, clamp(0.56 + dv * 0.25 - du * flip * 0.18, 0.28, 0.92), px, py, 0.14);
  });
  fill(c, hx - 11, hy - 11, hx + 11, hy + 11, (px, py) => {
    const lx = (c.lx(px + 0.5) - hx) * flip, ly = c.ly(py + 0.5) - hy;
    const jawTaper = ly > 2 ? (ly - 2) * 0.24 : 0;
    const d = Math.hypot(lx / Math.max(4.6, 9.2 - jawTaper), ly / 9.4);
    if (d > 1) return 0;
    // Tied crimson headband across brow
    if (ly > -5.2 && ly < -2.0) {
      return ly > -2.6 ? P.umber[4]! : tone(P.red, clamp(0.38 - lx / 20, 0.20, 0.86), px, py, 0.14);
    }
    // Swept obsidian hair & curved temple sideburn framing the face (organic curve, zero vertical ruler chop!)
    const hairCurve = -0.8 - Math.max(0, ly) * 0.35 + Math.sin(ly * 0.45) * 1.1;
    if (lx < hairCurve || ly < -4.4) {
      if (d > 0.86) return P.lacquer[4]!;
      const sheen = Math.abs(ly + 6.4) < 1.3 && lx > -3 ? -0.18 : 0;
      return tone(P.lacquer, clamp(0.58 - lx / 22 + ly / 28 + sheen, 0.28, 0.92), px, py, 0.14);
    }
    if (d > 0.84 && (ly > 2.5 || lx < 0)) return P.skin[3]!;
    const browSh = ly < -0.8 ? 0.12 : 0;
    return tone(P.skin, clamp(0.22 - lx / 22 + ly / 30 + browSh, 0.03, 0.64), px, py, 0.14);
  });
  // Joyful curved smiling bowing eye, rosy cheek & happy grin
  set(hx + flip * 3, hy + 0.5, P.ink[0]!);
  set(hx + flip * 4.2, hy - 0.3, P.ink[0]!);
  set(hx + flip * 5.4, hy + 0.5, P.ink[0]!);
  set(hx + flip * 3.5, hy + 3.2, P.red[2]!);
  set(hx + flip * 5.2, hy + 4.4, P.red[4]!);
}

export const lion = definePainter<LionP>("lion", {
  bounds() {
    return [-250, -236, 286, 4];
  },
  paint(c, p) {
    const f = p.frame ?? 0;
    if (f === 8) {
      // out of the costume: soft stone contact shadow + compact imperial lion silk slumped neatly on the
      // Prize Court flagstones with festive celebratory gold-crimson ribbon flourishes, flanked cleanly
      // inside the red rope ring by both bowing acrobat performers!
      fill(c, -118, -1, 126, 2, (x) => {
        const lx = c.lx(x + 0.5);
        if (lx < -114 || lx > 122) return 0;
        return lx > -106 && lx < 114 ? P.karst[7]! : P.karst[6]!;
      });
      const flat: LionPose = { hx: 58, hy: -44, rearTop: -36, frontTop: -32, rearHem: -7, frontHem: -7, x0: -102, x1: 30, mouth: 0, eyes: "shut", legs: "stand", ears: -0.5, tailDy: 14, whip: 0 };
      lionBody(c, flat);
      lionHead(c, flat.hx, flat.hy, flat);
      // Joyful festive crimson-and-gold celebratory ribbon bows arched over the folded lion cape!
      for (const [rcx, rcy, dir] of [[-58, -50, -1], [-12, -54, 1], [18, -56, 1]] as const) {
        fill(c, rcx - 22, rcy - 14, rcx + 22, rcy + 14, (x, y) => {
          const lx = (c.lx(x + 0.5) - rcx) * dir, ly = c.ly(y + 0.5) - rcy;
          const wave = Math.sin(lx * 0.24) * 5.5 - Math.abs(lx) * 0.16;
          if (Math.abs(lx) > 19 || Math.abs(ly - wave) > 2.4) return 0;
          if (Math.abs(lx) > 16) return P.gold[0]!;
          return Math.abs(ly - wave) > 1.3 ? P.gold[1]! : tone(P.red, clamp(0.32 + (lx + 20) / 60, 0.18, 0.86), x, y, 0.14);
        });
      }
      performer(c, -148, 1, 1);
      performer(c, 156, -1, 2);
      return;
    }
    const pose = POSES[f] ?? POSES[0]!;
    if (f === 7) {
      // soft grounded stone shadow directly under the lion's deeply bowed chin & front mane!
      fill(c, pose.hx - 36, -1, pose.hx + 58, 2, (x) => {
        const lx = c.lx(x + 0.5) - pose.hx;
        if (lx < -34 || lx > 56) return 0;
        return lx > -26 && lx < 48 ? P.karst[7]! : P.karst[6]!;
      });
    }
    lionLegs(c, pose, "far");
    lionBody(c, pose);
    lionLegs(c, pose, "near");
    lionHead(c, pose.hx, pose.hy, pose);
    // Crisp gilded-jade martial sweep crescent & trailing wind-ribbons on frame 10 (Sweeping Lunge!)
    if (f === 10) {
      fill(c, 118, -118, 258, -10, (x, y) => {
        const lx = c.lx(x + 0.5) - 166, ly = c.ly(y + 0.5) + 56;
        const r = Math.hypot(lx / 82, ly / 54);
        const ang = Math.atan2(ly / 54, lx / 82);
        if (ang < -0.95 || ang > 0.85) return 0;
        const outer = 0.96 - Math.abs(ang + 0.05) * 0.12;
        const inner = outer - (0.14 - Math.abs(ang + 0.05) * 0.08);
        if (r > outer || r < inner) return 0;
        if (r > outer - 0.035) return P.paper[0]!;
        if (r > inner + (outer - inner) * 0.45) return P.gold[0]!;
        return P.jade[1]!;
      });
    }
  },
});

// --- Herald Bao --------------------------------------------------------------------------------

export interface BaoP {
  /** 0, 1: idle, 2: the mallet raised, 3: the strike, 4: announcing (an arm out to the court). */
  frame?: number;
}

/**
 * Herald Bao (GDK Appendix F), crafted in painterly 1:1 native pixel art matching Zhusha & Prize Court
 * architecture (~94 px tall, anchor at feet; drawn facing +x and displayed with flip:true in Prize Court
 * so his front/+x catches the Prize Court's upper-left morning daylight cleanly!):
 * - Selective material-tinted contours (ZERO thick uniform cartoon black outlines!)
 * - Sculpted ceremonial oxblood cloud-collar shoulder capelet (yunjian) with gilt trim over a flared
 *   antique-gold brocade festival robe with draped vertical cloth folds & obsidian-and-gilt hem border
 * - Cinched oxblood silk waist sash with bronze clasp & twin trailing crimson sash ribbons
 * - Painterly 3/4 portrait shading with dark swept hair, kindly arched brows & neat mandarin goatee
 * - Detailed guardian lion-dance headpiece pushed up on his brow: scalloped fluffy fur ruff, gilded
 *   brow scrolls, jade forehead mirror jewel, curved golden horn, pointed ears & expressive lion eye
 * - Draped wide bell-sleeves, lacquered rosewood gong mallet with tufted crimson striker & tassel,
 *   and flowing cream silk herald kerchief in his far hand.
 */
export const bao = definePainter<BaoP>("bao", {
  bounds() {
    return [-44, -104, 54, 4];
  },
  paint(c, p) {
    const f = p.frame ?? 0;
    const breathe = f === 1 ? -1 : 0;
    // Selective material-tinted shadow contours (never a thick uniform pitch-black wireframe!)
    const goldEdge = P.bronze[4]!;
    const redEdge = P.umber[4]!;
    const darkEdge = P.lacquer[4]!;
    const skinEdge = P.skin[3]!;
    const BROCADE = [P.bronze[0]!, P.bronze[1]!, P.bronze[2]!, P.bronze[3]!, P.bronze[4]!];
    const set = (lx: number, ly: number, v: number): void => {
      const X = Math.round(c.X(lx)), Y = Math.round(c.Y(ly));
      if (X >= c.buf.ox && X < c.buf.x1 && Y >= c.buf.oy && Y < c.buf.y1) c.buf.set(X, Y, v);
    };

    // 1. Soft stepped stone contact shadow & sturdy asymmetrical festival boots with curled toes & trousers
    fill(c, -18, -1, 20, 2, (x) => {
      const lx = c.lx(x + 0.5);
      if (lx < -16 || lx > 18) return 0;
      return lx > -12 && lx < 14 ? P.karst[7]! : P.karst[6]!;
    });
    for (const [bx, isFront] of [[-9, false], [7.5, true]] as const) {
      // dark embroidered trousers tucked into boot tops (-16..-9)
      fill(c, bx - 4.5, -16, bx + 5, -9, (x, y) => {
        const lx = c.lx(x + 0.5) - bx;
        if (lx < -4.0) return darkEdge;
        return tone(P.lacquer, clamp(0.56 - lx / 16 + (isFront ? -0.08 : 0.14), 0.30, 0.92), x, y, 0.16);
      });
      // lacquered festival boots with pale sole, lit front toe (+x faces sunlight when flipped!)
      fill(c, bx - 5, -10, bx + 7.5, 0, (x, y) => {
        const lx = c.lx(x + 0.5) - bx, ly = c.ly(y + 0.5);
        const toeTop = lx > 3 ? -6.5 + (lx - 3) * 0.65 : -9.8;
        if (ly < toeTop) return 0;
        if (ly > -0.9 || lx < -4.2) return darkEdge;
        if (ly > -2.8) return lx > 1 ? P.paper[1]! : P.paper[3]!;
        if (lx > 5.8 && ly < -2.6) return P.bronze[2]!; // gilt boot toe trim
        const lit = clamp(0.50 - lx / 15 + (isFront ? -0.10 : 0.12), 0.24, 0.90);
        return tone(P.lacquer, lit, x, y, 0.16);
      });
    }

    // 2. Far draped bell-sleeve & fluttering cream silk herald handkerchief (grandly raised on frame 4!)
    const farSh: [number, number] = [-11, -52 + breathe];
    const farEnd: [number, number] = f === 4 ? [-31, -70 + breathe] : [-19, -35 + breathe];
    {
      const dx = farEnd[0] - farSh[0], dy = farEnd[1] - farSh[1], l2 = Math.max(1, dx * dx + dy * dy);
      fill(c, Math.min(farSh[0], farEnd[0]) - 8, Math.min(farSh[1], farEnd[1]) - 8, Math.max(farSh[0], farEnd[0]) + 8, Math.max(farSh[1], farEnd[1]) + 10, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const t = clamp(((lx - farSh[0]) * dx + (ly - farSh[1]) * dy) / l2, 0, 1);
        const px = farSh[0] + dx * t, py = farSh[1] + dy * t;
        // bell-sleeve drapes fuller downward beneath the forearm
        const droop = ly > py ? 1.55 : 0.95;
        const rad = (4.6 + t * 2.2);
        const dist = Math.hypot(lx - px, (ly - py) / droop) / rad;
        if (dist > 1) return 0;
        if (dist > 0.84 && (ly > py || lx < px)) return goldEdge;
        if (t > 0.80) {
          if (t < 0.86) return P.gold[2]!;
          return tone(P.lacquer, clamp(0.54 + (ly - py) * 0.04, 0.34, 0.90), x, y, 0.16);
        }
        const lit = clamp(0.38 + (ly - py) / (rad * 2.4) - (lx - px) / (rad * 4) + 0.10, 0.16, 0.88);
        return tone(BROCADE, lit, x, y, 0.16);
      });
      // warm hand & flowing silk handkerchief with scalloped trailing tips
      fill(c, farEnd[0] - 2.5, farEnd[1] - 2.5, farEnd[0] + 2.5, farEnd[1] + 2.5, (x, y) => {
        const d = Math.hypot(c.lx(x + 0.5) - farEnd[0], c.ly(y + 0.5) - farEnd[1]);
        return d > 2.4 ? 0 : d > 1.7 ? skinEdge : P.skin[1]!;
      });
      fill(c, farEnd[0] - 6.5, farEnd[1] + 1, farEnd[0] + 3.5, farEnd[1] + 13, (x, y, u, v) => {
        const wave = Math.sin(v * 4.2 + (f === 4 ? 1.2 : 0)) * 0.12;
        const uu = u + wave;
        if (uu < 0.08 || uu > 0.92) return 0;
        if (v > 0.62 && Math.abs(uu - 0.5) > 0.44 - (v - 0.62) * 0.9) return 0;
        if (uu < 0.18 && v > 0.2) return P.umber[3]!;
        const fold = Math.abs(uu - 0.46) < 0.08 && v > 0.25 ? 0.24 : 0;
        return tone(P.paper, clamp(0.14 + (1 - uu) * 0.24 + v * 0.22 + fold, 0.04, 0.72), x, y, 0.16);
      });
    }

    // 3. Layered Imperial Brocade Festival Coat with draped skirt folds, oxblood shoulder capelet & waist sash (-63..-10)
    fill(c, -22, -63 + breathe, 22, -9, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const t = clamp((ly - (-63 + breathe)) / (53 - breathe), 0, 1);
      // heroic tapered waist + gracefully flared ceremonial skirt (NOT a rigid barrel cylinder!)
      const waist = Math.exp(-Math.pow((t - 0.50) / 0.19, 2)) * 2.2;
      const flare = t > 0.55 ? (t - 0.55) * 8.5 : 0;
      const hwL = (t < 0.16 ? 8.5 + (t / 0.16) * 8.5 : 17.0 - waist + flare);
      const hwR = (t < 0.16 ? 9.2 + (t / 0.16) * 8.8 : 18.0 - waist + flare * 0.92);
      if (lx < -hwL || lx > hwR) return 0;
      // subtle central front skirt walking notch at very bottom hem
      if (t > 0.91 && Math.abs(lx - 2) < 2.2) return 0;
      const onBackEdge = lx < -hwL + 1.2;
      const onFrontEdge = lx > hwR - 1.15;
      const onBotEdge = ly > -10.4;

      // 3a. Cream silk standing under-collar & lapels framing neck
      if (t < 0.12 && lx > -3.5 && lx < 8.5) {
        if (Math.abs(lx - (4.8 - t * 24)) < 1.8) return P.paper[0]!;
        if (t < 0.08 && Math.abs(lx - 2) < 5.0) return P.paper[1]!;
      }

      // 3b. Sculpted ceremonial oxblood cloud-collar shoulder capelet (yunjian) with scalloped gold trim!
      const scallop = 0.23 + Math.sin((lx + 2) * 0.42) * 0.035 + (Math.abs(lx - 2) < 6 ? 0.05 : 0);
      if (t >= 0.06 && t < scallop) {
        const edgeDist = scallop - t;
        if (onBackEdge) return redEdge;
        if (edgeDist < 0.022) return redEdge;
        if (edgeDist < 0.048) return lx > 0 ? P.gold[1]! : P.bronze[2]!; // scalloped antique-gold filigree border
        // subtle cloud-scroll weave motif on the mantle
        const scroll = Math.abs(Math.sin(lx * 0.55) * Math.cos(t * 28)) > 0.78;
        if (scroll && lx > -10) return P.bronze[2]!;
        // lit from +x (screen-left morning sun after flip:true!)
        const litM = clamp(0.58 - (lx / hwR) * 0.24 + (t - 0.06) * 0.5, 0.34, 0.92);
        return tone(P.red, litM, x, y, 0.16);
      }

      // 3c. Dark obsidian-lacquer & gold-piped ceremonial lower hem border
      if (t > 0.81) {
        if (onBackEdge || onBotEdge) return darkEdge;
        if (t < 0.845) return lx > -2 ? P.gold[1]! : P.bronze[2]!;
        if (t > 0.93 && lx > -8) return P.bronze[3]!;
        const hemFold = (Math.abs(lx + 7) < 1.3 || Math.abs(lx - 9) < 1.3) ? 0.16 : 0;
        return tone(P.lacquer, clamp(0.52 - (lx / hwR) * 0.24 + hemFold, 0.28, 0.94), x, y, 0.16);
      }

      // 3d. Cinched oxblood silk waist sash with carved bronze medallion buckle & shaded underside
      if (Math.abs(t - 0.52) < 0.068) {
        const dv = t - 0.52;
        if (dv > 0.052 || onBackEdge) return redEdge;
        if (dv < -0.052) return P.bronze[3]!;
        if (Math.abs(lx - 4.5) < 3.6) {
          const bd = Math.hypot((lx - 4.5) / 3.4, dv / 0.055);
          if (bd < 0.55) return P.jade[1]!; // tiny jade inlay inside bronze herald clasp
          return tone(P.gold, clamp(0.28 - (lx - 4.5) / 10 + dv * 4, 0.06, 0.76), x, y, 0.16);
        }
        return tone(P.red, clamp(0.54 - (lx / hwR) * 0.24 + dv * 3.0, 0.34, 0.92), x, y, 0.16);
      }

      // 3e. Twin fluttering crimson-and-gold silk sash ribbons hanging below the bronze clasp
      if (t > 0.57 && t < 0.86) {
        const rib1 = Math.abs(lx - (3.5 + (t - 0.57) * 5.5)) < 1.9;
        const rib2 = Math.abs(lx - (6.8 + (t - 0.57) * 9.5)) < 1.5;
        if (rib1 || rib2) {
          if (t > 0.82) return P.gold[1]!; // gold ribbon fringe tips
          return tone(P.red, clamp(0.46 + (rib2 ? 0.10 : 0) + (t - 0.57) * 0.5, 0.32, 0.88), x, y, 0.16);
        }
      }

      // 3f. Central obsidian front placket with gilt piping & traditional frog knots
      if (Math.abs(lx - 4.5) < 4.6 && t < 0.48) {
        if (Math.abs(Math.abs(lx - 4.5) - 4.0) < 0.9) return lx > 4.5 ? P.gold[1]! : P.bronze[2]!;
        const frog = Math.abs(lx - 4.5) < 2.2 && Math.abs(((t * 6.5) % 1) - 0.5) < 0.13 && t > 0.22 && t < 0.45;
        if (frog) return P.gold[0]!;
        return tone(P.lacquer, clamp(0.48 - (lx - 4.5) / 14, 0.26, 0.90), x, y, 0.16);
      }

      // 3g. Draped antique-gold imperial brocade body with sculptural cloth folds & subtle woven diamond sheen
      if (onBackEdge) return goldEdge;
      if (onFrontEdge) return t > 0.55 ? P.bronze[2]! : P.bronze[1]!; // sunlit warm front rim (no black border!)
      // sculpted drapery valleys curving gently outward down the skirt
      const f1 = Math.exp(-Math.pow((lx + 7.5 + (t - 0.5) * 4) / 2.2, 2)) * (t > 0.52 ? 0.26 : 0.08);
      const f2 = Math.exp(-Math.pow((lx + 0.5 - (t - 0.5) * 2) / 2.0, 2)) * (t > 0.55 ? 0.22 : 0);
      const f3 = Math.exp(-Math.pow((lx - 10.5 - (t - 0.5) * 3) / 1.9, 2)) * (t > 0.56 ? 0.18 : 0);
      const capeSh = t >= scallop && t < scallop + 0.06 ? 0.18 : 0; // cast shadow directly below capelet!
      const sashSh = t > 0.58 && t < 0.64 ? 0.16 : 0; // cast shadow below waist sash!
      // delicate imperial brocade micro-pattern catching sunlight on the lit front half
      const pat = lx > -2 && (((Math.floor(lx + ly) % 6) === 0 && (Math.floor(lx - ly) % 6) === 0)) ? -0.10 : 0;
      const lit = clamp(0.36 - (lx / hwR) * 0.30 + t * 0.14 + f1 + f2 + f3 + capeSh + sashSh + pat, 0.05, 0.90);
      return tone(BROCADE, lit, x, y, 0.14);
    });

    // 4. Painterly 3/4 Portrait Face (warm morning light on front/+x, soft terracotta shadow under chin & back cheek)
    const hy = -72 + breathe;
    // solid shaded neck tucked cleanly into cream standing collar
    fill(c, -4.2, hy + 5, 5.8, -60 + breathe, (x) => {
      const lx = c.lx(x + 0.5);
      if (lx < -3.4) return skinEdge;
      return lx > 1.8 ? P.skin[1]! : P.skin[2]!;
    });
    // sculpted head & jawline (tapered chin toward +x, swept-back dark hair behind ear at -x)
    fill(c, -8.5, hy - 8.5, 11.2, hy + 9.2, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const jawTaper = ly > hy + 2 ? (ly - (hy + 2)) * 0.22 : 0;
      const d = Math.hypot((lx - 1.2) / Math.max(4.5, 8.6 - jawTaper), (ly - hy) / 8.3);
      if (d > 1) return 0;
      // swept-back obsidian hair & sideburn with cool top highlight
      if (lx < -3.2 || (lx < -1.5 && ly < hy - 2.5)) {
        if (d > 0.88) return darkEdge;
        const sheen = Math.abs(ly - (hy - 3.5)) < 1.4 && lx > -5.8 ? -0.18 : 0;
        return tone(P.lacquer, clamp(0.64 - lx / 24 + sheen, 0.34, 0.92), x, y, 0.14);
      }
      // selective warm terracotta contour ONLY along shaded underside/jaw (never thick black outline!)
      if (d > 0.86 && (ly > hy + 2.5 || lx < -2)) return skinEdge;
      // sculpted cheekbone/brow/nose-bridge lighting (+x faces morning sun!)
      const browSh = ly < hy - 3.6 ? 0.14 : 0; // soft cast shadow under lion headpiece fur ruff
      const litS = clamp(0.28 - (lx - 1.5) / 22 + (ly - hy) / 34 + browSh, 0.02, 0.64);
      return tone(P.skin, litS, x, y, 0.14);
    });
    // expressive jovial pixel features: arched brows, dark eyes with warm spark, smile/announcement & neat goatee
    set(2, hy - 3, P.umber[4]!); set(3, hy - 4, P.umber[4]!); set(4, hy - 3, P.umber[4]!);
    set(7, hy - 4, P.umber[4]!); set(8, hy - 3, P.umber[4]!);
    set(3, hy - 1, P.ink[0]!); set(3, hy, P.ink[0]!);
    set(7, hy - 1, P.ink[0]!); set(7, hy, P.ink[0]!);
    set(6, hy + 1, P.skin[0]!); // subtle sunlit nose tip
    if (f === 3 || f === 4) {
      set(5, hy + 3, P.red[4]!); set(6, hy + 3, P.red[5]!); set(5, hy + 4, P.red[5]!); set(6, hy + 4, P.red[4]!);
    } else {
      set(4, hy + 3, P.skin[2]!); set(5, hy + 3, P.red[4]!); set(6, hy + 3, P.red[4]!); set(7, hy + 2, P.skin[2]!);
    }
    // neat sculpted dark mandarin mustache corners & short beard tuft
    set(3, hy + 3, P.lacquer[3]!); set(8, hy + 3, P.lacquer[3]!);
    set(5, hy + 6, P.lacquer[3]!); set(6, hy + 6, P.lacquer[2]!); set(5, hy + 7, P.lacquer[4]!);

    // 5. Sculpted Ceremonial Guardian Lion-Dance Headpiece pushed up on his brow (rich gilded lacquer + scalloped fur!)
    const ly0 = hy - 13;
    // curved golden guardian horn sweeping proudly up from crown
    fill(c, -6, ly0 - 14, 4, ly0 - 5, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const t = clamp(((ly0 - 5) - ly) / 9, 0, 1);
      const cx = 0.5 - t * 3.8;
      const hw = 2.4 * (1 - t * 0.62);
      if (Math.abs(lx - cx) > hw) return 0;
      if (lx - cx < -hw + 0.9) return goldEdge;
      return lx - cx > 0 ? P.gold[0]! : P.gold[2]!;
    });
    // tufted gilded lion ears flanking the crown
    for (const [ex, shift] of [[-8.5, -1], [5.5, 1]] as const) {
      fill(c, ex - 3.5, ly0 - 11, ex + 3.5, ly0 - 3, (x, y) => {
        const lx = c.lx(x + 0.5) - ex, ly = c.ly(y + 0.5) - (ly0 - 11);
        const w = 1.0 + ly * 0.36;
        if (Math.abs(lx - shift * (1 - ly / 8)) > w) return 0;
        if (lx < -w + 0.9) return redEdge;
        if (Math.abs(lx) < w * 0.48 && ly > 2.2) return P.gold[1]!;
        return tone(P.red, lx > 0 ? 0.34 : 0.62, x, y, 0.14);
      });
    }
    // multi-faceted crimson lacquer lion-head dome with jade forehead mirror, gilded scroll ridges, sculpted eye & snout
    fill(c, -13, ly0 - 9.5, 16.5, ly0 + 8, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      // scalloped cloud-fur brow ruff hanging slightly below the crimson shell (+x front lip!)
      const furWave = Math.sin(lx * 0.72) * 1.4;
      const inFur = lx > -11.5 && lx < 14.5 && ly > ly0 + 2.4 + furWave * 0.4 && ly < ly0 + 6.8 + furWave;
      if (inFur) {
        if (ly > ly0 + 5.7 + furWave) return P.paper[3]!;
        const tuft = Math.abs(((lx + 20) % 4.5) - 2.25) < 0.7 ? 0.16 : 0;
        return tone(P.paper, clamp(0.14 - lx / 36 + (ly - (ly0 + 2.4)) * 0.08 + tuft, 0.02, 0.66), x, y, 0.14);
      }
      const d = Math.hypot((lx - 1.5) / 13.0, (ly - ly0) / 8.2);
      if (d > 1) return 0;
      if (d > 0.88 && (lx < 0 || ly > ly0 + 1)) return redEdge;
      // sculpted carved gold snout bulb projecting at front-right (+x)
      const sn = Math.hypot((lx - 10.6) / 3.4, (ly - (ly0 + 0.6)) / 2.8);
      if (sn < 1) {
        if (sn > 0.80 && ly > ly0 + 1) return goldEdge;
        if (Math.hypot(lx - 11.4, ly - (ly0 + 1.2)) < 0.9) return redEdge; // nostril notch
        return tone(P.gold, clamp(0.16 - (lx - 10.6) / 10 + (ly - ly0) / 10, 0.04, 0.72), x, y, 0.14);
      }
      // glowing carved jade forehead mirror medallion ringed in gold
      const mr = Math.hypot((lx - 2.2) / 3.0, (ly - (ly0 - 4.4)) / 2.4);
      if (mr < 1) {
        if (mr > 0.64) return P.gold[1]!;
        return lx > 2.2 ? P.jade[0]! : P.jade[2]!;
      }
      // sweeping curved gilded brow ridge scroll over the lion eye
      const browY = ly0 - 4.2 + Math.pow((lx - 5.2) / 4.2, 2) * 1.4;
      if (lx > 0.5 && lx < 10.0 && Math.abs(ly - browY) < 1.05) return lx > 5 ? P.gold[0]! : P.gold[2]!;
      // expressive wide sculpted lion-dance eye with gold lid & dark sparkling pupil
      const ed = Math.hypot((lx - 5.6) / 2.9, (ly - (ly0 - 0.8)) / 2.6);
      if (ed < 1) {
        if (ed > 0.74) return P.gold[1]!;
        if (Math.hypot(lx - 6.3, ly - (ly0 - 0.8)) < 1.1) return P.ink[0]!;
        return P.paper[0]!;
      }
      // carved gilded cheek scroll on the shaded rear half of the mask
      if (lx > -7.5 && lx < -1.5 && Math.abs(Math.hypot(lx + 4.5, ly - (ly0 + 0.2)) - 2.3) < 0.75) return P.bronze[1]!;
      // richly shaded oxblood-to-vermilion lacquer dome (+x front lit!)
      const litL = clamp(0.48 - (lx / 20) * 0.28 + (ly - ly0) / 22, 0.26, 0.92);
      return tone(P.red, litL, x, y, 0.14);
    });

    // 6. Near Draped Ceremonial Bell-Sleeve & Lacquered Rosewood Gong Mallet with Tufted Crimson Striker!
    const sh: [number, number] = [10, -48 + breathe];
    const hand: [number, number] = f === 2 ? [20, -76 + breathe] : f === 3 ? [30, -50 + breathe] : [17, -33 + breathe];
    {
      const dx = hand[0] - sh[0], dy = hand[1] - sh[1], l2 = Math.max(1, dx * dx + dy * dy);
      fill(c, Math.min(sh[0], hand[0]) - 9, Math.min(sh[1], hand[1]) - 9, Math.max(sh[0], hand[0]) + 9, Math.max(sh[1], hand[1]) + 11, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const t = clamp(((lx - sh[0]) * dx + (ly - sh[1]) * dy) / l2, 0, 1);
        const px = sh[0] + dx * t, py = sh[1] + dy * t;
        const droop = ly > py ? (1.15 + t * 0.65) : 0.92;
        const rad = 3.8 + t * 3.1;
        const dist = Math.hypot(lx - px, (ly - py) / droop) / rad;
        if (dist > 1) return 0;
        if (dist > 0.84 && (ly > py || lx < px)) return goldEdge;
        if (t > 0.78) {
          if (t < 0.85) return P.gold[1]!;
          return tone(P.lacquer, clamp(0.46 + (ly - py) * 0.04, 0.26, 0.88), x, y, 0.14);
        }
        const lit = clamp(0.32 + (ly - py) / (rad * 2.2) - (lx - px) / (rad * 3.8), 0.08, 0.86);
        return tone(BROCADE, lit, x, y, 0.14);
      });
    }
    // warm sunlit herald hand gripping the mallet shaft
    fill(c, hand[0] - 3.0, hand[1] - 3.0, hand[0] + 3.0, hand[1] + 3.0, (x, y) => {
      const lx = c.lx(x + 0.5) - hand[0], ly = c.ly(y + 0.5) - hand[1];
      const d = Math.hypot(lx, ly);
      if (d > 2.9) return 0;
      if (d > 2.1 && ly > 0.4) return skinEdge;
      return lx > 0 ? P.skin[0]! : P.skin[1]!;
    });
    // tapered rosewood mallet shaft with antique bronze ferrule & small silk grip tassel
    const mdx = f === 2 ? 0.18 : f === 3 ? 0.95 : 0.30;
    const mdy = f === 2 ? -0.98 : f === 3 ? -0.25 : 0.95;
    const mLen = 20, mx = hand[0] + mdx * mLen, my = hand[1] + mdy * mLen;
    fill(c, Math.min(hand[0], mx) - 4, Math.min(hand[1], my) - 4, Math.max(hand[0], mx) + 4, Math.max(hand[1], my) + 4, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const t = clamp(((lx - hand[0]) * (mx - hand[0]) + (ly - hand[1]) * (my - hand[1])) / (mLen * mLen), 0, 1);
      const px = hand[0] + (mx - hand[0]) * t, py = hand[1] + (my - hand[1]) * t;
      const dist = Math.hypot(lx - px, ly - py);
      if (dist > 1.8) return 0;
      if (t > 0.72 && t < 0.84) return P.gold[2]!; // bronze collar ferrule
      return dist > 1.15 && (ly > py || lx < px) ? P.umber[5]! : P.timber[2]!;
    });
    // plush tufted crimson velvet mallet striker head with sunlit highlight
    fill(c, mx - 5, my - 5, mx + 5, my + 5, (x, y) => {
      const lx = c.lx(x + 0.5) - mx, ly = c.ly(y + 0.5) - my;
      const d = Math.hypot(lx, ly);
      if (d > 4.6) return 0;
      if (d > 3.7 && (lx < 0 || ly > 0.6)) return redEdge;
      if (Math.hypot(lx - 1.1, ly + 1.1) < 1.7) return P.red[2]!; // sunlit plush highlight (+x front!)
      return tone(P.red, clamp(0.48 - lx / 12 + ly / 12, 0.28, 0.92), x, y, 0.14);
    });
  },
});

// --- the bout's marks ---------------------------------------------------------------------------

export interface GlintP {
  frame?: number;
}

/** The gold "finish" glint over a staggered champion: crisp 8-point celestial starburst (4 frames). */
export const glint = definePainter<GlintP>("glint", {
  bounds() {
    return [-70, -70, 70, 70];
  },
  paint(c, p) {
    const f = p.frame ?? 0;
    const r = [36, 52, 64, 52][f % 4]!;
    const w = [5.5, 7.0, 8.2, 7.0][f % 4]!;
    const diagR = r * 0.44;
    // Crisp subtle sparkle ring on bright frames (1px pixel-stepped dots, zero muddy blob!)
    if (f % 2 === 1) {
      const rr = r * 0.56;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + (f === 3 ? 0.2 : 0);
        const sx = Math.cos(a) * rr, sy = Math.sin(a) * rr;
        const X = Math.round(c.X(sx)), Y = Math.round(c.Y(sy));
        c.buf.set(X, Y, i % 2 === 0 ? P.gold[0]! : P.gold[2]!);
        if (i % 4 === 0) { c.buf.set(X + 1, Y, P.gold[1]!); c.buf.set(X, Y + 1, P.gold[1]!); }
      }
    }
    // 4 shorter crisp diagonal star spikes
    for (const [ax, ay] of [[0.707, 0.707], [-0.707, 0.707]] as const) {
      const nx = -ay, ny = ax;
      for (let t = -diagR; t <= diagR; t += 0.6 / c.d) {
        const k = 1 - Math.abs(t) / diagR;
        const half = Math.max(0.5, w * 0.45 * k * k);
        for (let s = -half; s <= half; s += 0.6 / c.d) {
          const X = Math.round(c.X(ax * t + nx * s)), Y = Math.round(c.Y(ay * t + ny * s));
          c.buf.set(X, Y, Math.abs(s) < half * 0.45 ? P.gold[1]! : P.bronze[2]!);
        }
      }
    }
    // 4 long razor-sharp cardinal starburst rays
    for (const [ax, ay] of [[1, 0], [0, 1]] as const) {
      for (let t = -r; t <= r; t += 0.6 / c.d) {
        const k = 1 - Math.abs(t) / r;
        const half = Math.max(0.5, w * k * k);
        for (let s = -half; s <= half; s += 0.6 / c.d) {
          const x = ax ? t : s, y = ay ? t : s;
          const X = Math.round(c.X(x)), Y = Math.round(c.Y(y));
          c.buf.set(X, Y, Math.abs(s) < half * 0.34 ? P.paper[0]! : Math.abs(s) < half * 0.72 ? P.gold[0]! : P.gold[2]!);
        }
      }
    }
    // Glowing diamond ivory-and-gold core
    fill(c, -9, -9, 9, 9, (x, y) => {
      const d = Math.abs(c.lx(x + 0.5)) + Math.abs(c.ly(y + 0.5));
      if (d > 8.5) return 0;
      if (d < 4.5) return P.paper[0]!;
      return d < 6.8 ? P.gold[0]! : P.gold[1]!;
    });
  },
});

export interface HpBarP {
  /** Fill in twentieths (0..20). */
  frame?: number;
}

/**
 * The champion's HP (W-HUNT-79-06B): crisp 1:1 imperial antique-bronze & vermilion-lacquer pixel plaque
 * with curled dragon-cloud end finials, central carved diamond crest, deep recessed trough & 20 clean HP notches.
 */
export const hpbar = definePainter<HpBarP>("hpbar", {
  bounds() {
    return [-90, -24, 90, 6];
  },
  paint(c, p) {
    const k = clamp((p.frame ?? 20) / 20, 0, 1);
    const sliver = k <= 0.05;
    const enraged = k > 0.05 && k < 0.55;

    // 1. Subtle 2px hard pixel drop-shadow beneath the main frame & scroll rollers
    fill(c, -74, -1, 76, 3, () => P.umber[5]!);

    // 2. Symmetrical curled dragon-cloud antique-bronze finials & turned vermilion-lacquer scroll rollers
    for (const dir of [-1, 1] as const) {
      // Turned lacquer scroll cylinder at x = ±73..±79, y = -20..+1
      const rx0 = dir < 0 ? -79 : 73;
      const rx1 = dir < 0 ? -73 : 79;
      fill(c, rx0, -20, rx1, 1, (_x, _y, u, v) => {
        const uu = dir < 0 ? u : 1 - u;
        if (v < 0.05 || v > 0.95 || uu < 0.14 || uu > 0.86) return P.umber[5]!;
        if (v < 0.16 || v > 0.84) return uu < 0.52 ? P.gold[0]! : P.bronze[2]!;
        if (v < 0.24 || v > 0.76) return P.bronze[3]!;
        // Central antique-gold rivet boss on cylinder mid
        if (v > 0.42 && v < 0.58 && uu > 0.34 && uu < 0.66) return P.gold[0]!;
        return uu < 0.44 ? P.red[3]! : uu < 0.72 ? P.red[4]! : P.umber[4]!;
      });
      // Upturned curled dragon-cloud bronze horn finial outside each roller (x = ±79..±89, y = -22..+1)
      const hx0 = dir < 0 ? -89 : 79;
      const hx1 = dir < 0 ? -79 : 89;
      fill(c, hx0, -22, hx1, 1, (_x, _y, u, v) => {
        const out = dir < 0 ? 1 - u : u; // 0 at roller .. 1 at outer tip
        const px = out * 10;
        const py = v * 23; // 0 top (-22) .. 23 bottom (+1)
        // Stepped dragon-cloud spiral silhouette: upper horn curl + central wing scroll + lower stepped foot
        const inUpperCurl = (px >= 1 && px <= 8 && py >= 1 && py <= 6) || (px >= 4 && px <= 9.2 && py >= 0 && py <= 4);
        const inMidWing = px >= 0 && px <= 7.2 && py >= 6 && py <= 16;
        const inTipBead = px >= 6.5 && px <= 9.5 && py >= 8 && py <= 13;
        const inLowerCurl = (px >= 1 && px <= 7.5 && py >= 16 && py <= 21) || (px >= 4 && px <= 8.5 && py >= 18 && py <= 22);
        const inside = inUpperCurl || inMidWing || inTipBead || inLowerCurl;
        if (!inside) return 0;
        // Crisp 1px dark-umber ink outline on exposed silhouette pixels
        const nearTop = py < 1.2 || (inMidWing && !inUpperCurl && py < 7.2);
        const nearBot = py > 20.8 || (inLowerCurl && py > 19.8 && px > 5) || (inMidWing && !inLowerCurl && py > 15.0);
        const nearOut = px > 8.2 || (inMidWing && !inTipBead && px > 6.2);
        if (nearTop || nearBot || nearOut) return P.umber[5]!;
        // Inner carved crimson-lacquer jewel recess in the scroll wing
        if (px >= 1.5 && px <= 4.5 && py >= 9 && py <= 13.5) return py < 11 ? P.red[1]! : P.red[3]!;
        // Sculpted gold crest on upper faces, deep antique bronze on lower curves
        if (py < 5 || (py >= 7.5 && py < 10.5)) return P.gold[0]!;
        if (py < 15.5) return P.gold[1]!;
        return P.bronze[2]!;
      });
    }

    // 3. Main carved antique-bronze & dark-lacquer horizontal frame (x = -73..+73, y = -20..+1)
    const x0 = -73, x1 = 73, y0 = -20, y1 = 1;
    fill(c, x0, y0, x1, y1, (_x, _y, u, v) => {
      const lx = x0 + u * (x1 - x0);
      const ly = y0 + v * (y1 - y0);
      // 1px outer dark-umber ink outline
      if (ly < -19 || ly >= 0 || lx < -72 || lx >= 72) return P.umber[5]!;
      // Top & bottom sculpted antique-gold / bronze stepped molding rails (y = -19..-17 and -3..0)
      if (ly < -17) {
        if (ly < -18) return sliver ? P.gold[0]! : P.gold[1]!;
        return enraged ? P.gold[0]! : P.bronze[2]!;
      }
      if (ly >= -3) {
        if (ly < -2) return P.bronze[2]!;
        if (ly < -1) return P.bronze[3]!;
        return P.bronze[4]!;
      }
      // Left & right inner bronze jambs (x = -72..-70 and +70..+72)
      if (lx < -70 || lx >= 70) {
        return lx < -71 || lx >= 71 ? P.bronze[3]! : P.gold[1]!;
      }
      // Inner 1px recessed lacquer groove ringing the 140px HP channel (-70..+70, -17..-3)
      if (ly < -16 || ly >= -4) return P.umber[5]!;

      // Live 20-notch HP channel: x in [-70..+70) (140px = 20 segments x 7px each), y in [-16..-4) (12px tall)
      const relX = lx + 70; // 0..140
      const seg = Math.floor(relX / 7); // 0..19
      const inSeg = relX - seg * 7; // 0..7
      const fu = relX / 140;
      const isQuarterTick = seg > 0 && seg % 5 === 0 && inSeg < 1.15;
      const isNotchTick = seg > 0 && inSeg < 1.0 && (ly < -13.5 || ly >= -6.2);

      // Gilded quarter-HP dividers (25%, 50%, 75%)
      if (isQuarterTick && (ly < -12.5 || ly >= -7.2)) {
        return ly < -10 ? P.gold[0]! : P.bronze[3]!;
      }

      if (fu < k) {
        // Gleaming leading-edge spark when damaged
        if (k < 0.99 && Math.abs(fu - k) < 0.011) return P.gold[0]!;
        if (isNotchTick) return P.red[4]!;
        // Sculpted crimson-vermilion lacquer fill (enraged <55% glows slightly brighter gold-crimson at top rim)
        if (ly < -14.5) return (sliver || enraged) ? P.gold[0]! : P.red[0]!;
        if (ly < -12.0) return P.red[1]!;
        if (ly < -8.0) return P.red[2]!;
        if (ly < -5.5) return P.red[3]!;
        return P.red[4]!;
      }

      // Deep recessed dark-lacquer empty trough with subtle bronze notch ticks (zero 1px checker!)
      if (isNotchTick) return P.bronze[4]!;
      if (ly < -14.5) return P.umber[5]!;
      if (ly < -10.5) return P.umber[4]!;
      return P.lacquer[4]!;
    });

    // 4. Centered imperial diamond crest medallion crowning the top frame (x = -8..+8, y = -24..-17)
    fill(c, -8, -24, 8, -17, (_x, _y, u, v) => {
      const dx = Math.abs((u - 0.5) * 16);
      const dy = Math.abs((v - 0.5) * 7);
      const d = dx / 7.5 + dy / 3.4;
      if (d > 1.0) return 0;
      if (d > 0.78) return P.umber[5]!;
      if (dx < 2.2 && dy < 1.3) return sliver ? P.gold[0]! : P.red[1]!;
      return v < 0.5 ? P.gold[0]! : P.bronze[2]!;
    });
  },
});

export interface InstallBarP {
  /** Tiles laid, 0..10. */
  frame?: number;
}

/** The Lion's install bar: ten imperial talisman tiles along the stone ring, igniting gold & vermilion as laid. */
export const installbar = definePainter<InstallBarP>("installbar", {
  bounds() {
    return [-180, -8, 180, 10];
  },
  paint(c, p) {
    const n = p.frame ?? 0;
    for (let i = 0; i < 10; i++) {
      const x0 = -170 + i * 34;
      const on = i < n;
      fill(c, x0, -5, x0 + 30, 6, (x, y, u, v) => {
        const edge = u < 0.06 || u > 0.94 || v < 0.14 || v > 0.86;
        if (!on) {
          if (edge) return v < 0.5 ? P.stone[2]! : P.karst[6]!;
          return Math.abs(u - 0.5) < 0.08 && Math.abs(v - 0.5) < 0.22 ? P.stone[3]! : 0;
        }
        if (edge) return v < 0.5 ? P.gold[0]! : P.bronze[4]!;
        if (u < 0.13 || u > 0.87 || v < 0.24 || v > 0.76) return P.gold[1]!;
        // crisp vermilion seal stamp emblem in tile center
        if (Math.abs(u - 0.5) < 0.16 && Math.abs(v - 0.5) < 0.24) {
          return Math.abs(u - 0.5) < 0.05 && Math.abs(v - 0.5) < 0.10 ? P.gold[0]! : P.red[2]!;
        }
        return tone(P.gold, clamp(0.14 + v * 0.24, 0.06, 0.64), x, y, 0.14);
      });
    }
  },
});
