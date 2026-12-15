// Timber on the water: Kagami's jetty (a plank deck on posts the whole length of the lake),
// mooring posts and their rope. Side view; the posts run down past the waterline so the
// lake can cover them and still reflect them.

import { definePainter } from "../painter.ts";
import { P } from "../palette.ts";
import { clamp, hash, tone, vnoise } from "../raster.ts";

export interface JettyP {
  /** Deck length, level-1 px; the anchor is the deck's top-left corner. */
  w: number;
  /** Waterline below the deck top, px. */
  water: number;
  /** Post spacing, px (default 118). */
  every?: number;
  /** Deck beam thickness, px (default 9). */
  beam?: number;
}

export const jetty = definePainter<JettyP>("jetty", {
  bounds(p) {
    return [-6, -3, p.w + 6, p.water + 14];
  },
  paint(c, p) {
    const b = c.buf, d = c.d;
    const every = p.every ?? 118;
    const beam = p.beam ?? 9;
    const T = P.timber;
    // posts first (behind the beam), with a brace pair under every other span
    const n = Math.max(1, Math.round(p.w / every));
    for (let i = 0; i <= n; i++) {
      const lx = (i / n) * p.w;
      const pw = 7;
      const X0 = Math.round(c.X(lx - pw / 2)), X1 = Math.max(X0 + 1, Math.round(c.X(lx + pw / 2)));
      const Y0 = Math.round(c.Y(beam - 1)), Y1 = Math.round(c.Y(p.water + 12));
      for (let y = Y0; y < Y1; y++) {
        for (let x = X0; x < X1; x++) {
          const u = (x - X0) / Math.max(1, X1 - X0 - 1);
          const wet = c.ly(y + 0.5) > p.water - 10;
          let t = 0.3 + 0.45 * u + (vnoise(x / 1.5, y / 9, c.seed + i) - 0.5) * 0.2;
          if (wet) t += 0.2;
          if (x === X0 || x === X1 - 1) t = 0.95;
          b.set(x, y, tone(T, clamp(t, 0, 1), x, y, 0.4));
        }
      }
      // diagonal braces between this post and the next, every other span
      if (i < n && i % 2 === 0 && d >= 0.5) {
        const nx = ((i + 1) / n) * p.w;
        const ya = beam + 4, yb = p.water - 6;
        b.line(c.X(lx + 3), c.Y(ya), c.X(nx - 3), c.Y(yb), T[4]!);
        b.line(c.X(lx + 3), c.Y(ya + 1), c.X(nx - 3), c.Y(yb + 1), T[5]!);
      }
    }
    // the deck: a lit top edge, plank ends along the beam's face, a dark underside
    const X0 = Math.round(c.X(0)), X1 = Math.round(c.X(p.w));
    const Y0 = Math.round(c.Y(0)), Y1 = Math.max(Y0 + 2, Math.round(c.Y(beam)));
    for (let y = Y0; y < Y1; y++) {
      for (let x = X0; x < X1; x++) {
        const lx = c.lx(x + 0.5);
        const r = y - Y0;
        let t: number;
        if (r === 0) t = 0.02;
        else if (y === Y1 - 1) t = 0.92;
        else {
          // plank ends: a seam every ~13 px, each plank its own tone
          const plank = Math.floor((lx + 3 * Math.sin(lx * 0.01)) / 13);
          const seam = d >= 0.5 && Math.abs(((lx % 13) + 13) % 13) < 1.1 / d;
          t = 0.22 + 0.25 * hash(plank, 0, c.seed) + 0.18 * (r / Math.max(1, Y1 - Y0));
          if (seam) t = 0.75;
        }
        b.set(x, y, tone(T, clamp(t, 0, 1), x, y, 0.4));
      }
    }
  },
});

export interface MoorP {
  /** Post height above the deck, px. */
  h: number;
  /** Below the deck to the water, px. */
  down: number;
  /** Rope looped on it. */
  rope?: boolean;
}

export const moorPost = definePainter<MoorP>("moorPost", {
  bounds(p) {
    return [-8, -p.h - 4, 8, p.down + 12];
  },
  paint(c, p) {
    const b = c.buf;
    const T = P.timber;
    const X0 = Math.round(c.X(-5)), X1 = Math.max(X0 + 1, Math.round(c.X(5)));
    const Y0 = Math.round(c.Y(-p.h)), Y1 = Math.round(c.Y(p.down + 10));
    for (let y = Y0; y < Y1; y++) {
      for (let x = X0; x < X1; x++) {
        const u = (x - X0) / Math.max(1, X1 - X0 - 1);
        let t = 0.2 + 0.55 * u + (hash(x, Math.floor(y / 3), c.seed) - 0.5) * 0.12;
        if (y === Y0) t = 0.05;
        if (x === X0 || x === X1 - 1) t = 0.95;
        b.set(x, y, tone(T, clamp(t, 0, 1), x, y, 0.4));
      }
    }
    // an iron cap band and the rope
    const capY = Math.round(c.Y(-p.h + 4));
    for (let x = X0; x < X1; x++) b.set(x, capY, P.ink[1]!);
    if (p.rope && c.d >= 0.5) {
      const ry = c.Y(-p.h * 0.45);
      for (let k = 0; k < 3; k++) {
        b.line(c.X(-6), ry + k * 2 * c.d, c.X(6), ry + k * 2 * c.d + c.d, P.earth[k % 2 ? 1 : 2]!);
      }
    }
  },
});

export interface PlankP {
  /** Length, level-1 px; the anchor is the plank's top-left. */
  w: number;
  /** Thickness, px (default 7). */
  t?: number;
  /** Optional relative end y (px) for sloped timber bridges & cliff stairs. */
  y1?: number;
  /** Render as a full cedar-and-hemp suspension footbridge with newel posts, cables & prayer pennants. */
  bridge?: boolean;
  /** Skip static bridge prayer pennants so live animated `bridgeflags` owns them with zero ghost doubles (Round 41 P21). */
  noFlags?: boolean;
  /** Render as a cliff-bolted mountain Chain Stair flight with notched treads, heavy timber/stone cliff brackets & iron chains. */
  stair?: boolean;
}

/** A plank laid across a gap (or a suspended cedar bridge / bolted Chain Stair flight). */
export const plank = definePainter<PlankP>("plank", {
  bounds(p) {
    if (p.bridge || p.stair) {
      const yMin = Math.min(0, p.y1 ?? 0), yMax = Math.max(0, p.y1 ?? 0);
      return [-36, yMin - 86, p.w + 36, yMax + 86];
    }
    return [-2, -2, p.w + 2, (p.t ?? 7) + 8];
  },
  paint(c, p) {
    const b = c.buf;
    if (p.stair) {
      const W = p.w, Yend = p.y1 ?? 0;
      const yAt = (lx: number): number => (lx / Math.max(1, W)) * Yend;
      const hyp = Math.hypot(W, Yend);
      const cosA = Math.max(0.54, W / Math.max(1, hyp));
      const beamDepth = Math.round(16 / cosA); // normal-compensated ~16px carved cedar double-stringer even on 45deg flights!
      const steps = Math.max(16, Math.ceil(hyp * c.d * 1.6));

      // Helper: draw true perpendicular-width cedar strut with crisp dark outline, sunlit upper edge & bronze bolt collars
      const drawStrut = (ax: number, ay: number, bx: number, by: number, halfT: number, straps = true): void => {
        const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
        if (len < 2) return;
        const tx = dx / len, ty = dy / len;
        let nx = -ty, ny = tx;
        if (ny < 0) { nx = -nx; ny = -ny; }
        const pad = halfT + 2;
        const X0 = Math.max(b.ox, Math.floor(c.X(Math.min(ax, bx) - pad)));
        const X1 = Math.min(b.x1, Math.ceil(c.X(Math.max(ax, bx) + pad)));
        const Y0 = Math.max(b.oy, Math.floor(c.Y(Math.min(ay, by) - pad)));
        const Y1 = Math.min(b.y1, Math.ceil(c.Y(Math.max(ay, by) + pad)));
        for (let yy = Y0; yy < Y1; yy++) {
          for (let xx = X0; xx < X1; xx++) {
            const lx = c.lx(xx + 0.5), ly = c.ly(yy + 0.5);
            const s = (lx - ax) * tx + (ly - ay) * ty;
            if (s < -0.5 || s > len + 0.5) continue;
            const n = (lx - ax) * nx + (ly - ay) * ny;
            const an = Math.abs(n);
            if (an > halfT) continue;
            if (an > halfT - 1.25 || s < 0.5 || s > len - 0.5) { b.set(xx, yy, P.umber[5]!); continue; }
            if (straps && ((s > 2 && s < 6.5) || (s > len - 6.5 && s < len - 2))) {
              b.set(xx, yy, an < 1.2 ? P.bronze[1]! : P.lacquer[3]!);
              continue;
            }
            const gr = (hash(Math.floor(s / 7), Math.floor(n + 8), c.seed + 37) - 0.5) * 0.14;
            b.set(xx, yy, tone(P.timber, clamp(0.42 + (n / Math.max(1, halfT)) * 0.28 + gr, 0.14, 0.90), xx, yy, 0.20));
          }
        }
      };

      // 1. Sturdy zhandao mortised cliffside diagonal cedar knee-braces & carved tapered karst rock-sockets every 76 px!
      const bSpan = 76;
      for (let bx = 46; bx < W - 32; bx += bSpan) {
        const by = yAt(bx);
        const dir = Yend > 0 ? -1 : 1; // brace downward into cliff behind/under flight
        const sx = bx + dir * 26, sy = by + 54;
        // stout vertical wall-pin & diagonal cedar knee-brace bolting the stringer beam into the cliff face
        drawStrut(bx, by + beamDepth - 3, sx, sy, 3.6, true);
        drawStrut(sx, by + beamDepth - 1, sx, sy, 3.0, false);
        // sculpted tapered weathered-karst mortise corbel socket (organic beveled corbel, ZERO boxy grey square!)
        const RX0 = Math.max(b.ox, Math.round(c.X(sx - 9))), RX1 = Math.min(b.x1 - 1, Math.round(c.X(sx + 9)));
        const RY0 = Math.max(b.oy, Math.round(c.Y(sy - 6))), RY1 = Math.min(b.y1 - 1, Math.round(c.Y(sy + 11)));
        for (let yy = RY0; yy <= RY1; yy++) {
          const vt = (yy - RY0) / Math.max(1, RY1 - RY0);
          const halfW = vt < 0.35 ? 8.5 : Math.max(2, 8.5 - (vt - 0.35) * 9.5);
          const cx = Math.round(c.X(sx));
          for (let xx = RX0; xx <= RX1; xx++) {
            const dx = Math.abs(xx - cx);
            if (dx > halfW) continue;
            if (dx > halfW - 1.25 || yy === RY1 || yy === RY0) {
              b.set(xx, yy, yy === RY0 ? P.stone[1]! : P.karst[7]!);
            } else if (dx < 2.8 && vt > 0.22 && vt < 0.52) {
              b.set(xx, yy, dx < 1.2 && Math.abs(vt - 0.36) < 0.1 ? P.bronze[1]! : P.lacquer[4]!);
            } else if (vt > 0.56 && hash(Math.floor(xx / 2), Math.floor(yy / 2), c.seed + 19) > 0.58) {
              b.set(xx, yy, P.pine[3]!);
            } else {
              b.set(xx, yy, tone(P.karst, clamp(0.42 + vt * 0.30 + (xx > cx ? 0.10 : -0.06), 0.20, 0.92), xx, yy, 0.20));
            }
          }
        }
      }

      // 2. Substantial carved cedar & iron handrail posts (5px wide, bronze caps) + twin taut shaded iron/hemp chains,
      //    anchored cleanly at both ends into weathered-stone parapet newel plinths!
      const postH = 42;
      const postXs: number[] = [];
      const firstX = Yend > 0 ? 5 : 12;
      const lastX = Yend < 0 ? W - 5 : W - 12;
      for (let px = firstX; px <= lastX; px += 84) postXs.push(px);
      if (postXs.length && lastX - postXs[postXs.length - 1]! > 32) postXs.push(lastX);
      for (let i = 0; i + 1 < postXs.length; i++) {
        const ax = postXs[i]!, bx = postXs[i + 1]!;
        // twin draped handrail lines: upper forged iron/hemp chain + lower stabilizing hemp line
        for (const [hOff, sagAmp, isTop] of [[7, 8.5, true], [20, 5.5, false]] as const) {
          const ay = yAt(ax) - postH + hOff, by = yAt(bx) - postH + hOff;
          const cSteps = Math.max(10, Math.ceil(Math.hypot(bx - ax, by - ay) * c.d * 1.5));
          for (let k = 0; k <= cSteps; k++) {
            const u = k / cSteps;
            const lx = ax + (bx - ax) * u;
            const ly = ay + (by - ay) * u + Math.sin(u * Math.PI) * sagAmp;
            const X = Math.round(c.X(lx)), Y = Math.round(c.Y(ly));
            if (isTop) {
              b.set(X, Y - 1, P.umber[5]!);
              b.set(X, Y, (k & 3) < 2 ? P.earth[1]! : P.timber[2]!);
              b.set(X, Y + 1, (k & 3) === 1 ? P.stone[3]! : P.umber[5]!);
            } else {
              b.set(X, Y, P.umber[4]!);
              b.set(X, Y + 1, P.earth[3]!);
            }
          }
        }
      }
      for (let pi = 0; pi < postXs.length; pi++) {
        const px = postXs[pi]!;
        const py = yAt(px);
        const X = Math.round(c.X(px));
        const isHighEnd = (Yend > 0 && pi === 0) || (Yend < 0 && pi === postXs.length - 1);
        const isEnd = pi === 0 || pi === postXs.length - 1;
        if (isEnd) {
          const baseW = isHighEnd ? 6 : 5;
          const baseY0 = Math.round(c.Y(py - (isHighEnd ? 6 : 4)));
          const baseY1 = Math.round(c.Y(py + (isHighEnd ? 7 : 8)));
          for (let yy = baseY0; yy <= baseY1; yy++) {
            for (let xx = X - baseW; xx <= X + baseW; xx++) {
              const onRim = xx === X - baseW || xx === X + baseW || yy === baseY1;
              if (yy === baseY0) b.set(xx, yy, P.stone[1]!);
              else if (onRim) b.set(xx, yy, P.karst[7]!);
              else b.set(xx, yy, xx < X ? P.stone[2]! : P.stone[4]!);
            }
          }
        } else {
          const fY = Math.round(c.Y(py + 2));
          for (let xx = X - 4; xx <= X + 4; xx++) b.set(xx, fY, P.umber[5]!);
          for (let xx = X - 3; xx <= X + 3; xx++) b.set(xx, fY - 1, P.bronze[2]!);
        }
        const topY = Math.round(c.Y(py - postH));
        const botY = Math.round(c.Y(py + (isEnd ? -3 : 6)));
        for (let yy = topY; yy <= botY; yy++) {
          const isCap = yy < topY + 5;
          const isRing = Math.abs(yy - (topY + 8)) <= 1 || Math.abs(yy - (topY + 21)) <= 1;
          b.set(X - 2, yy, P.umber[5]!);
          b.set(X - 1, yy, isCap || isRing ? P.bronze[1]! : P.timber[2]!);
          b.set(X, yy, isCap || isRing ? P.bronze[2]! : P.timber[3]!);
          b.set(X + 1, yy, isCap ? P.bronze[3]! : P.timber[4]!);
          b.set(X + 2, yy, P.umber[5]!);
        }
        if (isHighEnd) {
          b.set(X, topY - 2, P.gold[1]!);
          b.set(X - 1, topY - 1, P.bronze[1]!);
          b.set(X, topY - 1, P.gold[2]!);
          b.set(X + 1, topY - 1, P.bronze[3]!);
        }
      }

      // Round 86 (W-HUNT-86-07): Thicker architectural cedar handrail + spaced balusters along stair spans
      for (let pi = 0; pi < postXs.length - 1; pi++) {
        const ax = postXs[pi]!, bx = postXs[pi + 1]!;
        const nBal = Math.max(2, Math.round((bx - ax) / 28) - 1);
        for (let bi = 1; bi <= nBal; bi++) {
          const lx = ax + ((bx - ax) * bi) / (nBal + 1);
          const py = yAt(lx);
          const X = Math.round(c.X(lx));
          const bTop = Math.round(c.Y(py - postH + 4)), bBot = Math.round(c.Y(py + 2));
          for (let yy = bTop; yy <= bBot; yy++) {
            b.set(X - 1, yy, P.umber[5]!);
            b.set(X, yy, P.timber[3]!);
            b.set(X + 1, yy, P.umber[5]!);
          }
        }
      }
      // 3. Sturdy normal-compensated carved cedar double-stringer beam + crisp horizontal notched wooden treads
      //    (top lip clamped flush to landing/summit coping so ZERO brown triangle pokes above the terrace!)
      const treadW = 16;
      const thickDepth = beamDepth + 3.5;
      const minY = Math.min(0, Yend);
      for (let i = 0; i <= steps; i++) {
        const lx = (i / steps) * W;
        const sy = yAt(lx);
        const stepIdx = Math.floor(lx / treadW);
        const stepCenterX = (stepIdx + 0.5) * treadW;
        const treadTop = Math.max(minY + 1.4, Math.min(sy, yAt(clamp(stepCenterX, 0, W))));
        const inStep = ((lx % treadW) + treadW) % treadW;
        const isRiserEdge = (Yend > 0 ? inStep > treadW - 2.0 : inStep < 2.0);
        const boltCyc = ((lx % 34) + 34) % 34;
        const isBolt = boltCyc > 14 && boltCyc < 18;
        const X = Math.round(c.X(lx));
        const Y0 = Math.round(c.Y(treadTop - 1.5)), Y1 = Math.round(c.Y(sy + thickDepth));
        for (let yy = Y0; yy <= Y1; yy++) {
          const ly = c.ly(yy + 0.5);
          if (ly < treadTop - 0.8 || ly < minY + 1.2) continue;
          const off = ly - sy;
          let col: number;
          if (ly < treadTop + 0.6) col = P.umber[5]!; // crisp dark tread top contour
          else if (ly < treadTop + 2.6) col = P.timber[1]!; // bright sunlit stepped tread nosing
          else if (ly < sy + 2.5 && isRiserEdge) col = P.umber[5]!; // crisp dark step riser edge
          else if (off > thickDepth - 1.5) col = P.umber[5]!; // dark bottom beam contour
          else if (Math.abs(off - 4.0) < 0.85 || Math.abs(off - (thickDepth - 5.6)) < 0.85) col = P.umber[5]!; // double-stringer plank grooves
          else if (isBolt && Math.abs(off - (thickDepth * 0.52)) < 1.8) col = Math.abs(boltCyc - 16) < 0.9 ? P.gold[1]! : P.bronze[3]!;
          else if (off > thickDepth - 5.6) col = tone(P.timber, clamp(0.62 + (off - (thickDepth - 5.6)) * 0.05, 0.48, 0.94), X, yy, 0.18);
          else col = tone(P.timber, clamp(0.28 + off * 0.028 + (hash(stepIdx, 3, c.seed) - 0.5) * 0.16, 0.12, 0.88), X, yy, 0.18);
          b.set(X, yy, col);
        }
      }
      return;
    }
    if (p.bridge) {
      const W = p.w, Yend = p.y1 ?? 0;
      const yAt = (lx: number): number => (lx / Math.max(1, W)) * Yend;
      const sagAt = (lx: number): number => {
        const u = clamp(lx / Math.max(1, W), 0, 1);
        return Math.sin(u * Math.PI) * 18;
      };
      const steps = Math.max(16, Math.ceil(W * c.d * 1.5));

      // 0. Solid weathered-stone bridgehead abutment pier anchoring the west Tsuji stone end (x = -14..+14, y = +6..+46)
      {
        const py = yAt(0);
        const X0 = Math.max(b.ox, Math.round(c.X(-14))), X1 = Math.min(b.x1 - 1, Math.round(c.X(14)));
        const Y0 = Math.max(b.oy, Math.round(c.Y(py + 6))), Y1 = Math.min(b.y1 - 1, Math.round(c.Y(py + 46)));
        for (let yy = Y0; yy <= Y1; yy++) {
          const vt = (yy - Y0) / Math.max(1, Y1 - Y0);
          const stepOut = vt > 0.45 ? 3 : 0;
          for (let xx = X0 - stepOut; xx <= X1 + stepOut; xx++) {
            const onEdge = xx <= X0 - stepOut + 1 || xx >= X1 + stepOut - 1 || yy >= Y1 - 1;
            const row = Math.floor((yy - Y0) / 10);
            const inR = (yy - Y0) % 10;
            if (onEdge || inR < 1) { b.set(xx, yy, P.karst[7]!); continue; }
            if (vt > 0.72 && hash(Math.floor(xx / 2), Math.floor(yy / 2), c.seed + 59) > 0.62) { b.set(xx, yy, P.pine[3]!); continue; }
            const u = (xx - (X0 - stepOut)) / Math.max(1, (X1 + stepOut) - (X0 - stepOut));
            const bTone = (hash(row, 1, c.seed + 61) - 0.5) * 0.16;
            b.set(xx, yy, tone(P.stone, clamp(0.36 + u * 0.28 + vt * 0.16 + bTone, 0.16, 0.92), xx, yy, 0.20));
          }
        }
      }

      // 1. Deep sculpted curved cedar underside arch-chord (9px thick): seats solidly into Tsuji's stone pier on
      //    the west (+36px) and sweeps cleanly UP into East Pavilion's cantilevered gallery girder on the east (+12px, 0px float!)
      const archDropAt = (u: number): number => {
        const endDrop = 36 * (1 - u) + 12 * u;
        return endDrop - Math.sin(u * Math.PI) * 14 + (1 - Math.sin(u * Math.PI)) * 4;
      };
      for (let i = 0; i <= steps; i++) {
        const u = i / steps, lx = u * W;
        const deckY = yAt(lx);
        const archDrop = archDropAt(u);
        const X = Math.round(c.X(lx));
        const aY0 = Math.round(c.Y(deckY + archDrop)), aY1 = Math.round(c.Y(deckY + archDrop + 8));
        const bCyc = ((lx % 48) + 48) % 48;
        const isStrap = bCyc < 3.5;
        for (let yy = aY0; yy <= aY1; yy++) {
          const r = yy - aY0;
          if (r === 0 || yy === aY1) b.set(X, yy, P.umber[5]!);
          else if (isStrap) b.set(X, yy, r < 4 ? P.bronze[2]! : P.lacquer[3]!);
          else b.set(X, yy, tone(P.timber, clamp(0.32 + (r / Math.max(1, aY1 - aY0)) * 0.42, 0.18, 0.90), X, yy, 0.18));
        }
        // sturdy 6px vertical timber truss struts between deck underside and arch chord every 56 px
        const sCyc = ((lx % 56) + 56) % 56;
        if (u > 0.03 && u < 0.97 && sCyc < 5.2) {
          for (let yy = Math.round(c.Y(deckY + 13)); yy <= aY0; yy++) {
            b.set(X, yy, sCyc < 1.2 || sCyc > 4.0 ? P.umber[5]! : sCyc < 2.6 ? P.timber[2]! : P.timber[4]!);
          }
        }
      }
      // Round 85 (W-HUNT-85-07): Heavy shaded cedar diagonal truss cross-braces with forged-iron tie bolts
      for (let lx = 56; lx + 56 < W - 16; lx += 56) {
        const ax = lx + 3, bx = lx + 53;
        const ya0 = yAt(ax) + 14, yb0 = yAt(bx) + 14;
        const ya1 = yAt(ax) + archDropAt(ax / W), yb1 = yAt(bx) + archDropAt(bx / W);
        b.line(c.X(ax), c.Y(ya0 - 1), c.X(bx), c.Y(yb1 - 1), P.umber[5]!);
        b.line(c.X(ax), c.Y(ya0),     c.X(bx), c.Y(yb1),     P.timber[2]!);
        b.line(c.X(ax), c.Y(ya0 + 1), c.X(bx), c.Y(yb1 + 1), P.timber[4]!);
        b.line(c.X(ax), c.Y(ya0 + 2), c.X(bx), c.Y(yb1 + 2), P.umber[5]!);
        b.line(c.X(bx), c.Y(yb0 - 1), c.X(ax), c.Y(ya1 - 1), P.umber[5]!);
        b.line(c.X(bx), c.Y(yb0),     c.X(ax), c.Y(ya1),     P.timber[3]!);
        b.line(c.X(bx), c.Y(yb0 + 1), c.X(ax), c.Y(ya1 + 1), P.umber[4]!);
        // forged bronze center-cross pin bolt
        const mx = Math.round(c.X((ax + bx) * 0.5)), my = Math.round(c.Y((ya0 + yb1) * 0.5));
        b.set(mx, my, P.bronze[2]!);
      }

      // 2. Thick shaded braided hemp suspension cables, criss-cross safety rope-netting & fluttering silk prayer flags
      const postH = 62;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps, lx = u * W;
        const deckY = yAt(lx);
        const topCable = deckY - postH + 12 + sagAt(lx) * 1.12;
        const midCable = deckY - postH * 0.50 + sagAt(lx) * 0.68;
        const lowCable = deckY - postH * 0.24 + sagAt(lx) * 0.34;
        const X = Math.round(c.X(lx));
        // thick 3px braided upper main suspension rope
        const ty = Math.round(c.Y(topCable));
        b.set(X, ty - 1, P.umber[5]!);
        b.set(X, ty, (Math.floor(lx / 3) % 2 === 0) ? P.earth[1]! : P.earth[2]!);
        b.set(X, ty + 1, P.umber[5]!);
        // secondary shaded rope lines
        const my = Math.round(c.Y(midCable));
        b.set(X, my, P.umber[5]!);
        b.set(X, my + 1, P.earth[3]!);
        b.set(X, Math.round(c.Y(lowCable)), P.umber[4]!);
        // braided vertical hemp suspenders every 34 px
        const rCyc = ((lx % 34) + 34) % 34;
        if (u > 0.04 && u < 0.96 && rCyc < 2.1) {
          for (let yy = ty + 2; yy <= Math.round(c.Y(deckY)); yy++) {
            b.set(X, yy, rCyc < 1.0 ? P.umber[5]! : P.earth[3]!);
          }
        }
        // subtle diagonal hemp safety-netting diamond weave between midCable & deck
        if (u > 0.05 && u < 0.95) {
          const netY0 = Math.round(c.Y(midCable + 2)), netY1 = Math.round(c.Y(deckY - 1));
          for (let yy = netY0; yy < netY1; yy++) {
            if ((((X + yy) % 14 + 14) % 14 === 0) || (((X - yy) % 14 + 14) % 14 === 0)) {
              b.set(X, yy, P.umber[4]!);
            }
          }
        }
        // vivid stepped silk prayer pennants strung along the top suspension cable (skipped when `noFlags` is set so live `bridgeflags` owns them!)
        const pCycle = ((lx % 44) + 44) % 44;
        if (!p.noFlags && u > 0.06 && u < 0.94 && pCycle > 12 && pCycle < 26) {
          const fi = Math.floor(lx / 44) % 5;
          const flagCol = fi === 0 ? P.red[2]! : fi === 1 ? P.gold[1]! : fi === 2 ? P.jade[2]! : fi === 3 ? P.blue[1]! : P.paper[1]!;
          const flagShade = fi === 0 ? P.red[4]! : fi === 1 ? P.bronze[2]! : fi === 2 ? P.jade[4]! : fi === 3 ? P.blue[3]! : P.paper[3]!;
          const flagLen = 13 - Math.abs(pCycle - 19) * 1.1;
          for (let dy = 2; dy < 2 + flagLen; dy++) {
            const colF = dy > flagLen - 1.2 || pCycle < 13.2 || pCycle > 24.8 ? P.umber[5]! : dy > flagLen * 0.55 ? flagShade : flagCol;
            b.set(X, Math.round(c.Y(topCable + dy)), colF);
          }
        }
      }

      // 3. Substantial 16px weathered cedar plank walkway deck & bolted fascia stringer (-1..+15, spanning -4..W+14!)
      const deckSteps = Math.max(16, Math.ceil((W + 18) * c.d * 1.5));
      for (let i = 0; i <= deckSteps; i++) {
        const lx = -4 + (i / deckSteps) * (W + 18);
        const deckY = yAt(clamp(lx, 0, W));
        const X = Math.round(c.X(lx));
        const plankI = Math.floor(lx / 14);
        const seam = (((lx % 14) + 14) % 14) < 1.3;
        const bolt = (((lx % 32) + 32) % 32) > 14 && (((lx % 32) + 32) % 32) < 17.5;
        const Y0 = Math.round(c.Y(deckY - 1)), Y1 = Math.round(c.Y(deckY + 15));
        for (let yy = Y0; yy <= Y1; yy++) {
          const off = c.ly(yy + 0.5) - deckY;
          let col: number;
          if (off < 0.0 || off > 13.8) col = P.umber[5]!;
          else if (off < 2.2) col = P.timber[1]!; // sunlit weathered walk plank nosing
          else if (Math.abs(off - 5.2) < 0.8 || Math.abs(off - 10.6) < 0.8) col = P.umber[5]!; // fascia groove & lower joist seam
          else if (bolt && Math.abs(off - 7.8) < 1.5) col = P.bronze[2]!; // forged bronze deck carriage bolts
          else if (seam && off < 5.2) col = P.umber[4]!;
          else col = tone(P.timber, clamp(0.28 + off * 0.036 + (hash(plankI, 2, c.seed) - 0.5) * 0.16, 0.10, 0.92), X, yy, 0.18);
          b.set(X, yy, col);
        }
      }

      // 4. Monumental carved oxblood-and-cedar temple bridgehead newel gate-posts at x = 2 and x = W - 2 (gilded lotus finial!)
      for (const px of [2, W - 2]) {
        const py = yAt(px);
        const X0 = Math.round(c.X(px - 8)), X1 = Math.round(c.X(px + 8));
        const Y0 = Math.round(c.Y(py - postH - 6)), Y1 = Math.round(c.Y(py + 16));
        for (let yy = Y0; yy <= Y1; yy++) {
          for (let xx = X0; xx <= X1; xx++) {
            const uu = (xx - X0) / Math.max(1, X1 - X0);
            const ly = c.ly(yy + 0.5) - py;
            if (ly < -postH) {
              // tapered gilded lotus-bud finial crowning each bridgehead post
              const ft = (-postH - ly) / 6;
              const hw = 0.45 * (1 - ft * 0.72);
              if (Math.abs(uu - 0.5) > hw) continue;
              if (Math.abs(uu - 0.5) > hw - 0.10 || yy === Y0) b.set(xx, yy, P.umber[5]!);
              else b.set(xx, yy, uu < 0.48 ? P.gold[1]! : P.bronze[2]!);
              continue;
            }
            if (uu < 0.10 || uu > 0.90 || yy === Y1) b.set(xx, yy, P.umber[5]!);
            else if (ly < -postH + 6) b.set(xx, yy, uu < 0.48 ? P.gold[1]! : P.bronze[3]!);
            else if (Math.abs(ly + postH - 13) < 2.2 || Math.abs(ly + 6) < 2.2) b.set(xx, yy, uu < 0.45 ? P.bronze[1]! : P.bronze[3]!);
            else b.set(xx, yy, tone(P.red, clamp(0.44 + uu * 0.36, 0.30, 0.94), xx, yy, 0.18));
          }
        }
      }
      return;
    }
    const t = p.t ?? 7;
    const X0 = Math.round(c.X(0)), X1 = Math.round(c.X(p.w));
    const Y0 = Math.round(c.Y(0)), Y1 = Math.max(Y0 + 2, Math.round(c.Y(t)));
    for (let y = Y0; y < Y1; y++) {
      for (let x = X0; x < X1; x++) {
        let v = 0.3 + 0.35 * ((y - Y0) / Math.max(1, Y1 - Y0)) + (hash(Math.floor(x / 3), y, c.seed) - 0.5) * 0.1;
        if (y === Y0) v = 0.05;
        if (y === Y1 - 1 || x === X0 || x === X1 - 1) v = 0.95;
        b.set(x, y, tone(P.timber, clamp(v, 0, 1), x, y, 0.4));
      }
    }
    // two pegs under it
    for (const fx of [0.12, 0.88]) {
      const px = Math.round(c.X(p.w * fx));
      for (let y = Y1; y < Y1 + Math.round(6 * c.d); y++) b.set(px, y, P.timber[5]!);
    }
  },
});

export interface BridgeFlagsP {
  /** Suspension bridge span & relative end y (matching `plank` `bridge: true`); anchor at west bridgehead deck. */
  w: number;
  y1?: number;
  frame?: number;
}

/**
 * Live 8-frame briskly billowing mountain-chasm prayer flags & bridgehead silk ribbons strung along
 * East Pavilion's suspension bridge upper cable (paired w/ `noFlags: true` on `plank` -> ZERO ghost doubles, Round 41 P21).
 */
export const bridgeFlags = definePainter<BridgeFlagsP>("bridgeflags", {
  bounds(p) {
    const yMin = Math.min(0, p.y1 ?? 0), yMax = Math.max(0, p.y1 ?? 0);
    return [-16, yMin - 64, p.w + 30, yMax + 2];
  },
  paint(c, p) {
    const b = c.buf;
    const W = p.w, Yend = p.y1 ?? 0;
    const f = (p.frame ?? 0) % 8;
    const ph = (f / 8) * Math.PI * 2;
    const postH = 62;
    const yAt = (lx: number): number => (lx / Math.max(1, W)) * Yend;
    const sagAt = (lx: number): number => Math.sin(clamp(lx / Math.max(1, W), 0, 1) * Math.PI) * 18;
    const topCableAt = (lx: number): number => yAt(lx) - postH + 12 + sagAt(lx) * 1.12;

    // 1. Billowing red/gold/jade/blue/ivory stepped silk prayer pennants pinned to topCable every 44 px
    const count = Math.floor(W / 44);
    for (let idx = 0; idx <= count; idx++) {
      const xStart = idx * 44 + 12;
      const xEnd = idx * 44 + 26;
      const midX = (xStart + xEnd) * 0.5;
      const uMid = midX / Math.max(1, W);
      if (uMid <= 0.06 || uMid >= 0.94) continue;
      const fi = idx % 5;
      const flagCol = fi === 0 ? P.red[2]! : fi === 1 ? P.gold[1]! : fi === 2 ? P.jade[2]! : fi === 3 ? P.blue[1]! : P.paper[1]!;
      const flagHl = fi === 0 ? P.red[1]! : fi === 1 ? P.gold[0]! : fi === 2 ? P.jade[1]! : fi === 3 ? P.blue[0]! : P.paper[0]!;
      const flagShade = fi === 0 ? P.red[4]! : fi === 1 ? P.bronze[2]! : fi === 2 ? P.jade[4]! : fi === 3 ? P.blue[3]! : P.paper[3]!;
      const fPh = ph - idx * 0.92;
      const yTop = topCableAt(midX) + 1.5;
      const X0 = Math.max(b.ox, Math.floor(c.X(xStart - 3)));
      const X1 = Math.min(b.x1, Math.ceil(c.X(xEnd + 9)));
      const Y0 = Math.max(b.oy, Math.floor(c.Y(yTop - 3)));
      const Y1 = Math.min(b.y1, Math.ceil(c.Y(yTop + 17)));
      for (let Y = Y0; Y < Y1; Y++) {
        for (let X = X0; X < X1; X++) {
          const lx = c.lx(X + 0.5), ly = c.ly(Y + 0.5);
          const dy = ly - yTop;
          if (dy < 0 || dy > 15.2) continue;
          const vt = dy / 14.5;
          // Mountain chasm wind blows pennants gently downwind (+x) with rippling silk wave
          const gust = (2.6 + Math.sin(fPh - vt * 2.5) * 2.1 + Math.cos(fPh * 2 - vt * 1.4) * 0.5) * vt * vt;
          const lift = Math.sin(fPh - vt * 2.2) * 1.1 * vt;
          const uFlag = (lx - gust - xStart) / 14;
          if (uFlag < 0 || uFlag > 1) continue;
          const maxLen = 14.0 - Math.abs(uFlag - 0.5) * 11.5 - lift;
          if (dy > maxLen) continue;
          const onRim = dy > maxLen - 1.25 || uFlag < 0.08 || uFlag > 0.92;
          if (onRim) { b.set(X, Y, P.umber[5]!); continue; }
          const fold = Math.sin(fPh - uFlag * 4.2 + vt * 3.1);
          b.set(X, Y, fold > 0.45 && vt < 0.65 ? flagHl : dy > maxLen * 0.58 || fold < -0.35 ? flagShade : flagCol);
        }
      }
    }

    // 2. Twin briskly whipping crimson & gold silk wind-ribbons tied to the downwind collar of both bridgehead newel posts
    for (const [ri, [px, isEast]] of ([[9, false], [W + 5, true]] as const).entries()) {
      const py = yAt(px) - postH + 13;
      const rPh = ph + ri * 2.1;
      const rLen = 19;
      const X0 = Math.max(b.ox, Math.floor(c.X(px - 2)));
      const X1 = Math.min(b.x1, Math.ceil(c.X(px + rLen + 3)));
      const Y0 = Math.max(b.oy, Math.floor(c.Y(py - 8)));
      const Y1 = Math.min(b.y1, Math.ceil(c.Y(py + 12)));
      for (let Y = Y0; Y < Y1; Y++) {
        for (let X = X0; X < X1; X++) {
          const lx = c.lx(X + 0.5), ly = c.ly(Y + 0.5);
          const dx = lx - px;
          if (dx < 0 || dx > rLen) continue;
          const ut = dx / rLen;
          const cy = py + ut * 2.6 + Math.sin(rPh - ut * 5.2) * (1.2 + ut * 3.0);
          const halfH = 1.65 * (1 - ut * 0.48);
          const dy = ly - cy;
          if (Math.abs(dy) > halfH) continue;
          if (Math.abs(dy) > halfH - 0.55 && ut < 0.85) { b.set(X, Y, P.umber[5]!); continue; }
          b.set(X, Y, isEast ? (dy < 0 ? P.gold[0]! : P.gold[2]!) : (dy < 0 ? P.red[1]! : P.red[3]!));
        }
      }
    }
  },
});

export interface BoatP {
  /** Hull length, px; the anchor is the waterline at the bow end (left). */
  w: number;
}

/** A small moored sampan: a dark timber hull riding on the waterline, a woven half-canopy. */
export const boat = definePainter<BoatP>("boat", {
  bounds(p) {
    return [-8, -54, p.w + 8, 14];
  },
  paint(c, p) {
    const b = c.buf;
    const w = p.w;
    // hull: a shallow crescent, its sheer line rising at bow and stern
    for (let lx = 0; lx <= w; lx += 1 / c.d) {
      const u = lx / w;
      const sheer = -14 - 10 * Math.pow(Math.abs(u - 0.5) * 2, 3);
      const keel = 8 - 6 * Math.pow(Math.abs(u - 0.5) * 2, 2);
      const X = Math.round(c.X(lx));
      const Y0 = Math.round(c.Y(sheer)), Y1 = Math.round(c.Y(keel));
      for (let y = Y0; y < Y1; y++) {
        const v = (y - Y0) / Math.max(1, Y1 - Y0);
        let t = v < 0.12 ? 0.08 : v < 0.3 ? 0.55 : 0.75;
        if (y === Y1 - 1 || u < 0.01 || u > 0.99) t = 0.95;
        b.set(X, y, tone(P.timber, t, X, y, 0.3));
      }
    }
    // a woven canopy over the middle third
    const cx0 = w * 0.38, cx1 = w * 0.7;
    for (let lx = cx0; lx <= cx1; lx += 1 / c.d) {
      const u = (lx - cx0) / (cx1 - cx0);
      const top = -14 - 26 * Math.sqrt(Math.max(0, 1 - (u * 2 - 1) ** 2));
      const X = Math.round(c.X(lx));
      for (let y = Math.round(c.Y(top)); y < Math.round(c.Y(-14)); y++) {
        const weave = ((X + y) & 3) === 0;
        b.set(X, y, weave ? P.earth[3]! : tone(P.earth, u < 0.3 ? 0.15 : 0.45, X, y, 0.3));
      }
    }
  },
});

export interface CoilP {
  r?: number;
}

/** A coil of rope lying on the deck. */
export const coil = definePainter<CoilP>("coil", {
  bounds(p) {
    const r = p.r ?? 12;
    return [-r - 2, -r * 0.8 - 2, r + 2, 2];
  },
  paint(c, p) {
    const r = p.r ?? 12;
    for (let k = 0; k < 3; k++) {
      const rr = r - k * 3;
      for (let a = Math.PI; a <= Math.PI * 2; a += 0.5 / (rr * c.d)) {
        const X = Math.round(c.X(Math.cos(a) * rr)), Y = Math.round(c.Y(Math.sin(a) * rr * 0.55 - k * 2));
        c.buf.set(X, Y, k % 2 ? P.earth[2]! : P.earth[1]!);
        c.buf.set(X, Y + 1, P.earth[3]!);
      }
    }
  },
});

export interface ReedsP {
  /** Width of the bed, px; the anchor is the waterline at its left end. */
  w: number;
  /** Tallest reed above the water, px. */
  h: number;
}

/** Reeds and cattails standing in the shallows (a near-front plane silhouette). */
export const reeds = definePainter<ReedsP>("reeds", {
  bounds(p) {
    return [-6, -p.h - 10, p.w + 6, 16];
  },
  paint(c, p) {
    const n = Math.round(p.w / 5);
    for (let i = 0; i < n; i++) {
      const x0 = ((i + hash(i, 1, c.seed)) / n) * p.w;
      const hh = p.h * (0.35 + 0.65 * hash(i, 2, c.seed)) * Math.sin(Math.PI * Math.min(1, Math.max(0.15, x0 / p.w)));
      const lean = (hash(i, 3, c.seed) - 0.4) * 0.35;
      const col = hash(i, 4, c.seed) < 0.5 ? P.moss[5]! : P.moss[6]!;
      for (let ly = 12; ly > -hh; ly -= 1 / c.d) {
        const X = Math.round(c.X(x0 + lean * (12 - ly))), Y = Math.round(c.Y(ly));
        c.buf.set(X, Y, col);
      }
      // a cattail head on some
      if (hash(i, 5, c.seed) < 0.25 && hh > p.h * 0.5) {
        const tx = x0 + lean * (12 + hh);
        for (let ly = -hh + 2; ly < -hh + 12; ly += 1 / c.d) {
          const X = Math.round(c.X(tx)), Y = Math.round(c.Y(ly));
          c.buf.set(X, Y, P.timber[4]!);
          c.buf.set(X + 1, Y, P.timber[5]!);
        }
      }
    }
  },
});
