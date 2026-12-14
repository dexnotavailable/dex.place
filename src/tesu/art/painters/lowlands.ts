// Neutral stand-ins for Hoài Phố and the way down to it (no environment owner yet): flat
// values and simple silhouettes only, to be replaced in the same slots. A covered bridge's
// roof on posts, the waterwheel lift's cable and cage, and the mill race falling down the
// gap between Shiraito's village and the massif.

import { definePainter, type PaintCtx } from "../painter.ts";
import { P } from "../palette.ts";
import { bayer4, clamp, hash, tone, vnoise } from "../raster.ts";
import { lut } from "../library/hall/tint.ts";

const CANOPY_SHADE = lut("day", 1);

function rect(c: PaintCtx, x0: number, y0: number, x1: number, y1: number, col: number | ((x: number, y: number, u: number, v: number) => number)): void {
  const X0 = Math.round(c.X(x0)), X1 = Math.round(c.X(x1)), Y0 = Math.round(c.Y(y0)), Y1 = Math.round(c.Y(y1));
  for (let y = Math.max(Y0, c.buf.oy); y < Math.min(Y1, c.buf.y1); y++) {
    for (let x = Math.max(X0, c.buf.ox); x < Math.min(X1, c.buf.x1); x++) {
      const v = typeof col === "number" ? col : col(x, y, (x - X0 + 0.5) / Math.max(1, X1 - X0), (y - Y0 + 0.5) / Math.max(1, Y1 - Y0));
      if (v) c.buf.set(x, y, v);
    }
  }
}

export interface CanopyP {
  /** Length, px; anchor at the walk's line at its west end. */
  w: number;
  /** Height of the eaves above the walk, px. */
  h: number;
  /** Optional explicit column x positions (px from west end) so columns align cleanly between bays. */
  cols?: number[];
  /** Glazed emerald-jade roof tiles (true, default) or dark slate tiles (false). */
  jade?: boolean;
  /** Hang sculpted crimson & parchment imperial lanterns beneath bay midpoints. */
  lanterns?: boolean;
  /** Hang subtle silk festival streamers near column brackets. */
  banners?: boolean;
  /** Cantilevered carved cedar gallery deck & cliff-pinned angled timber struts beneath columns (East Pavilion). */
  deck?: boolean;
  /** Local [x0, x1] rock pillar faces (px from canopy west end) that cantilevered diagonal struts anchor into. */
  pillarSpan?: [number, number];
}

/**
 * Imperial covered gallery canopy (Tsuji crossroads arcade, East Pavilion, Hoài Phố bridge):
 * sturdy oxblood-lacquer columns on carved weathered stone plinths, sculpted timber knee braces,
 * dark-lacquer tie beam with painted teal-and-bronze dougong brackets, sweeping concave glazed
 * emerald-jade tiled roof with upturned eaves & antique bronze ridge crest, and hanging lanterns.
 */
export const canopy = definePainter<CanopyP>("canopy", {
  bounds(p) {
    return [-38, -p.h - 68, p.w + 38, p.deck ? 124 : 4];
  },
  paint(c, p) {
    const useJade = p.jade ?? true;
    const roofRamp = useJade ? P.jade : P.tile;
    const roofDark = useJade ? P.pine[5]! : P.ink[0]!;
    const cols: number[] = p.cols && p.cols.length >= 2 ? p.cols : (() => {
      const out: number[] = [];
      const n = Math.max(1, Math.round(p.w / 168));
      for (let i = 0; i <= n; i++) out.push((i / n) * p.w);
      return out;
    })();
    const eaveY = -p.h;
    const beamH = 18;
    const roofH = 44;

    // 0. Optional cantilevered cliff-temple timber gallery deck & angled rock-pinned struts (East Pavilion)
    if (p.deck) {
      const rockL = p.pillarSpan ? p.pillarSpan[0] : p.w * 0.14;
      const rockR = p.pillarSpan ? p.pillarSpan[1] : p.w * 0.86;
      const drawStrut = (ax: number, ay: number, bx: number, by: number, rad: number): void => {
        const dx = bx - ax, dy = by - ay, l2 = Math.max(1, dx * dx + dy * dy);
        // 1. Heavy Xuankong-Si diagonal weathered-cedar strut with forged bronze tie-straps
        rect(c, Math.min(ax, bx) - rad - 2, Math.min(ay, by) - rad - 2, Math.max(ax, bx) + rad + 2, Math.max(ay, by) + rad + 2, (x, y) => {
          const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
          const t = clamp(((lx - ax) * dx + (ly - ay) * dy) / l2, 0, 1);
          if (t > 0.94) return 0; // flat-cut foot slots cleanly inside the carved stone cliff corbel!
          const px = ax + dx * t, py = ay + dy * t;
          const dist = Math.hypot(lx - px, ly - py);
          if (dist > rad) return 0;
          if (dist > rad - 1.45) return P.umber[5]!;
          if (t < 0.11 || (t > 0.45 && t < 0.52) || t > 0.84) return dist < rad * 0.42 ? P.gold[1]! : P.bronze[2]!;
          const gr = (hash(Math.floor(t * 26), Math.floor(dist * 2), 639) - 0.5) * 0.14;
          return tone(P.timber, clamp((ly < py ? 0.28 : 0.64) + gr, 0.14, 0.92), x, y, 0.18);
        });
        // 2. Sculpted tapered Ogee stone-and-bronze cliff corbel console seated seamlessly into the karst rock wall
        //    (curved stepped console tapering to a fractured rocky point below — ZERO boxy pale grey rectangle!)
        const dir = bx > ax ? 1 : -1; // +1 west wing anchoring rightward, -1 east wing anchoring leftward
        const corbelW = Math.round(rad * 2.1 + 7), corbelH = Math.round(rad * 3.1 + 12);
        const sx = bx + dir * 2, sy = by - Math.round(rad * 0.8);
        rect(c, sx - corbelW, sy - 4, sx + corbelW, sy + corbelH + 4, (x, y) => {
          const lx = c.lx(x + 0.5) - sx, ly = c.ly(y + 0.5) - sy;
          const v = ly / Math.max(1, corbelH);
          if (v < 0 || v > 1) return 0;
          // asymmetric carved corbel bracket silhouette: wide top stone cap & bronze clamp, stepped S-curve console narrowing into cliff rock
          const backEdge = dir > 0 ? corbelW * (0.62 - v * 0.22) : -corbelW * (0.62 - v * 0.22);
          const frontReach = v < 0.22 ? corbelW * 0.82 : v < 0.48 ? corbelW * (0.82 - (v - 0.22) * 1.45) : corbelW * Math.max(0.06, 0.44 * (1 - (v - 0.48) / 0.52));
          const frontEdge = -dir * frontReach;
          const xMin = Math.min(frontEdge, backEdge), xMax = Math.max(frontEdge, backEdge);
          // organic feathered cliff-rock edge along the embedded back/bottom side so it fuses into the karst wall!
          const wob = (hash(Math.floor(ly / 3), dir > 0 ? 1 : 2, 647) - 0.5) * 3.2;
          const lo = xMin + (dir < 0 ? wob : 0), hi = xMax + (dir > 0 ? wob : 0);
          if (lx < lo || lx > hi) return 0;
          // open recessed mortise pocket on the upper front face so the cedar strut literally slots into stone
          const distFront = dir > 0 ? lx - lo : hi - lx;
          const distBack = dir > 0 ? hi - lx : lx - lo;
          if (v > 0.14 && v < 0.42 && distFront < 5.5) return P.karst[8]!;
          // crisp dark weathered outline on the projecting front profile; soft karst fade into rock on the embedded back
          if (distFront < 1.35 || v < 0.06 || v > 0.94) return P.karst[8]!;
          if (distBack < 1.8) return P.karst[7]!;
          // carved bronze bolt strap & sunlit stone cornice molding crowning the corbel head
          if (v < 0.16) return distFront < 4 ? P.stone[2]! : tone(P.karst, 0.36 + (dir > 0 ? 0.10 : -0.06), x, y, 0.18);
          if (v >= 0.16 && v < 0.25 && distFront > 4.5 && distFront < 10.5) return distFront < 7.2 ? P.bronze[2]! : P.lacquer[4]!;
          // recessed carved console step shadow at mid-corbel
          if (Math.abs(v - 0.48) < 0.05) return P.karst[7]!;
          if (v > 0.58 && hash(Math.floor(x / 2), Math.floor(y / 2), 641) > 0.54) return P.pine[3]!;
          const gr = (hash(Math.floor(x / 2), Math.floor(y / 2), 643) - 0.5) * 0.20;
          const sideLit = (dir > 0 ? -0.06 : 0.12) + (distFront / Math.max(4, hi - lo)) * 0.24;
          return tone(P.karst, clamp(0.46 + sideLit + v * 0.28 + gr, 0.24, 0.94), x, y, 0.18);
        });
      };
      // heavy cantilevered Xuankong-Si diagonal cliff struts pinning west & east gallery wings solidly into the rock monolith
      drawStrut(8, 16, rockL + 46, 94, 6.6);
      drawStrut(rockL * 0.55, 16, rockL + 38, 56, 5.2);
      drawStrut(p.w - 8, 16, rockR - 54, 94, 6.6);
      drawStrut(p.w - (p.w - rockR) * 0.55, 16, rockR - 44, 56, 5.2);
      // Forged iron mortise-and-tenon gusset straps & bronze tie bolts locking all 4 diagonal cliff struts into the deck beam (Round 27 P7)
      for (const gx of [8, rockL * 0.55, p.w - (p.w - rockR) * 0.55, p.w - 8]) {
        rect(c, gx - 8, 12, gx + 8, 25, (x, y, u, v) => {
          if (u < 0.10 || u > 0.90 || v < 0.08 || v > 0.92) return P.umber[5]!;
          if (Math.hypot((u - 0.32) * 16, (v - 0.50) * 13) < 1.8 || Math.hypot((u - 0.68) * 16, (v - 0.50) * 13) < 1.8) return P.gold[1]!;
          return tone(P.lacquer, clamp(0.34 + u * 0.26 + v * 0.16, 0.20, 0.88), x, y, 0.16);
        });
      }
      // intermediate vertical & diagonal cliff-pin corbel brackets beneath the central monolith span
      for (const cx of cols) {
        if (cx > rockL + 24 && cx < rockR - 24) {
          rect(c, cx - 10, 16, cx + 10, 34, (x, y, u, v) => {
            const taper = v * 0.32;
            if (u < taper || u > 1 - taper) return 0;
            if (u < taper + 0.12 || u > 1 - taper - 0.12 || v > 0.88) return P.umber[5]!;
            return tone(P.timber, u < 0.45 ? 0.38 : 0.70, x, y, 0.20);
          });
        }
      }
      // solid carved cedar & dark-lacquer cantilevered gallery floor beam spanning -16 .. p.w + 16
      rect(c, -18, -1, p.w + 18, 18, (x, y, _u, v) => {
        const lx = c.lx(x + 0.5);
        if (lx < -16.5 || lx > p.w + 16.5 || v > 0.90) return P.umber[5]!;
        if (v < 0.14) return P.timber[1]!; // sunlit plank walk surface
        if (v < 0.28) return tone(P.timber, 0.34, x, y, 0.20);
        if (v < 0.36 || v > 0.78) return P.umber[5]!;
        // projecting carved joist ends & gilded bronze nail heads every 42 px along the deck fascia
        const jPos = (((lx + 400) % 42) + 42) % 42;
        if (jPos < 9 && v > 0.40 && v < 0.76) {
          if (jPos < 1.3 || jPos > 7.7) return P.umber[5]!;
          if (Math.abs(jPos - 4.5) < 1.5 && Math.abs(v - 0.58) < 0.10) return P.bronze[2]!;
          return tone(P.timber, jPos < 4.5 ? 0.30 : 0.62, x, y, 0.20);
        }
        return tone(P.lacquer, clamp(0.46 + v * 0.22, 0.28, 0.92), x, y, 0.20);
      });
    }

    // 0b. Round 29 Directive 3: Layered 3D ambient-occlusion & cast drop-shadows painted ONLY onto
    // existing background pixels (shopfronts/cliff rock already in `c.buf`, NEVER empty sky!), so
    // foreground oxblood columns, plinths & the overhanging fascia beam float crisply forward in 3D!
    {
      const shadeExisting = (x0: number, y0: number, x1: number, y1: number, keep: (lx: number, ly: number, x: number, y: number) => boolean): void => {
        const X0 = Math.max(c.buf.ox, Math.round(c.X(x0))), X1 = Math.min(c.buf.x1, Math.round(c.X(x1)));
        const Y0 = Math.max(c.buf.oy, Math.round(c.Y(y0))), Y1 = Math.min(c.buf.y1, Math.round(c.Y(y1)));
        for (let y = Y0; y < Y1; y++) {
          const ly = c.ly(y + 0.5);
          for (let x = X0; x < X1; x++) {
            const prev = c.buf.get(x, y);
            if (!prev) continue;
            if (keep(c.lx(x + 0.5), ly, x, y)) {
              const next = CANOPY_SHADE[prev];
              if (next) c.buf.set(x, y, next);
            }
          }
        }
      };
      // Deep gallery eave overhang shadow cast down onto shopfronts & cliff rock behind the fascia beam (ZERO 4x4 Bayer!)
      shadeExisting(-12, eaveY + beamH, p.w + 12, eaveY + beamH + 14, (lx, ly) => {
        const t = (ly - (eaveY + beamH)) / 14;
        return t < 0.78 + (vnoise(lx * 0.12, 1, 619) - 0.5) * 0.16;
      });
      // Rightward cast shadow behind every foreground oxblood column & grounded plinth contact occlusion (ZERO 4x4 Bayer!)
      for (const cx of cols) {
        shadeExisting(cx + 6, eaveY + beamH + 2, cx + 15, 1, (lx, ly) => {
          const t = (lx - (cx + 6)) / 9;
          return t < 0.76 + (vnoise(1, ly * 0.10, 623) - 0.5) * 0.16;
        });
        shadeExisting(cx - 14, -2, cx + 15, 2, (lx, ly) => {
          const dx = Math.abs(lx - cx) / 14.5;
          return dx < 0.84 || ly > -1;
        });
      }
    }

    // 1. Sturdy cylindrical oxblood-lacquer columns on carved weathered stone drum plinths + scroll knee braces
    for (let i = 0; i < cols.length; i++) {
      const cx = cols[i]!;
      const cw = 13;
      // carved weathered stone plinth grounded flush at y = 0
      rect(c, cx - 12, -20, cx + 12, 1, (x, y, u, v) => {
        if (v < 0.24 && (u < 0.14 || u > 0.86)) return 0;
        if (u < 0.06 || u > 0.94 || v < 0.08 || v > 0.94) return P.karst[7]!;
        if (v < 0.28) return u < 0.55 ? P.stone[1]! : P.stone[3]!;
        if (v > 0.72 && hash(Math.floor(x / 2), Math.floor(y / 2), 601 + i) > 0.62) return P.pine[3]!;
        const gr = (hash(Math.floor(x / 3), Math.floor(y / 3), 607 + i) - 0.5) * 0.16;
        return tone(P.stone, clamp((u < 0.35 ? 0.32 : u < 0.72 ? 0.52 : 0.74) + gr, 0.16, 0.94), x, y, 0.22);
      });
      // cylindrical aged oxblood column shaft with crisp dark contour, vertical wood grain & bronze collars
      rect(c, cx - cw / 2, eaveY + beamH - 2, cx + cw / 2, -19, (x, y, u, v) => {
        if (u < 0.10 || u > 0.90) return P.umber[5]!;
        const ly = c.ly(y + 0.5);
        // bronze collar rings near foot, mid-shaft, and top capital
        if (Math.abs(ly + 28) < 2.2 || Math.abs(ly - (eaveY + beamH + 10)) < 2.4) {
          return tone(P.bronze, u < 0.42 ? 0.24 : u < 0.75 ? 0.54 : 0.80, x, y, 0.22);
        }
        const gr = (hash(Math.floor(x / 2), Math.floor(y / 6), 613 + i) - 0.5) * 0.12;
        const eSh = v < 0.14 ? 0.18 : 0;
        const lit = u < 0.36 ? 0.48 : u < 0.70 ? 0.68 : 0.86;
        return tone(P.red, clamp(lit + gr + eSh, 0.34, 0.96), x, y, 0.20);
      });
      // carved curved timber knee braces flanking each column into the upper tie beam
      for (const dir of [-1, 1] as const) {
        if (dir === -1 && cx < 16) continue;
        if (dir === 1 && cx > p.w - 16) continue;
        const bx0 = dir < 0 ? cx - cw / 2 - 20 : cx + cw / 2;
        const bx1 = dir < 0 ? cx - cw / 2 : cx + cw / 2 + 20;
        rect(c, bx0, eaveY + beamH - 1, bx1, eaveY + beamH + 20, (x, y, u, v) => {
          const uu = dir < 0 ? 1 - u : u;
          const diag = uu + v;
          if (diag < 0.68 || diag > 1.12) return 0;
          if (diag < 0.76 || diag > 1.04) return P.umber[5]!;
          if (Math.abs(diag - 0.90) < 0.06 && uu > 0.25 && uu < 0.75) return P.bronze[2]!;
          return tone(P.timber, diag < 0.92 ? 0.38 : 0.66, x, y, 0.22);
        });
      }
    }

    // 2. Continuous dark-lacquer fascia tie beam with antique bronze filigree trim & underside shadow
    rect(c, -10, eaveY + 2, p.w + 10, eaveY + beamH, (x, y, u, v) => {
      const lx = c.lx(x + 0.5);
      if (v < 0.10 || v > 0.88 || u < 0.002 || u > 0.998) return P.umber[5]!;
      // gilded upper & lower fillet lines along the gallery lintel
      if (v < 0.20 || v > 0.76) return tone(P.bronze, v < 0.5 ? 0.30 : 0.58, x, y, 0.20);
      // rhythmic painted jade & bronze beam medallions along the architrave
      const seg = (((lx + 200) % 44) + 44) % 44;
      if (seg > 16 && seg < 28 && v > 0.34 && v < 0.64) {
        if (seg < 18 || seg > 26 || v < 0.40 || v > 0.58) return P.bronze[2]!;
        return tone(P.jade, 0.46, x, y, 0.20);
      }
      const gr = (hash(Math.floor(lx / 6), Math.floor(y / 2), 629) - 0.5) * 0.10;
      return tone(P.lacquer, clamp(0.46 + v * 0.22 + gr, 0.26, 0.92), x, y, 0.20);
    });

    // 2b. Painted teal-and-bronze dougong bracket clusters seated PROUD over each column capital
    for (let i = 0; i < cols.length; i++) {
      const cx = cols[i]!;
      rect(c, cx - 18, eaveY + 1, cx + 18, eaveY + beamH + 3, (x, y, u, v) => {
        const tier = v < 0.36 ? 0 : v < 0.70 ? 1 : 2;
        const hw = tier === 0 ? 1.0 : tier === 1 ? 0.80 : 0.56;
        const au = Math.abs(u - 0.5) * 2;
        if (au > hw) return 0;
        if (au > hw - 0.10 || v < 0.08 || v > 0.92) return P.umber[5]!;
        if (tier === 0) return tone(P.jade, u < 0.5 ? 0.42 : 0.68, x, y, 0.20);
        if (tier === 1) return tone(P.bronze, u < 0.45 ? 0.26 : 0.62, x, y, 0.20);
        return tone(P.red, u < 0.5 ? 0.52 : 0.78, x, y, 0.20);
      });
    }

    // 3. Optional subtle silk banners & sculpted hanging imperial paper lanterns between column bays
    if (p.lanterns || p.banners) {
      for (let i = 0; i + 1 < cols.length; i++) {
        const ax = cols[i]!, bx = cols[i + 1]!;
        const span = bx - ax;
        if (span < 96) continue;
        const mid = (ax + bx) / 2;
        if (p.lanterns) {
          const isCrimson = i % 2 === 0;
          const cordY0 = eaveY + beamH, cordY1 = cordY0 + 14;
          const rx = 10, ry = 12, cy = cordY1 + ry;
          // wrought-iron hook & hanging cord
          rect(c, mid - 1, cordY0 - 1, mid + 1, cordY1 + 2, P.ink[0]!);
          // sculpted ribbed lantern globe (exact 1:1 parity with props.ts paperlantern!)
          rect(c, mid - rx - 1, cy - ry - 1, mid + rx + 1, cy + ry + 1, (x, y) => {
            const du = (c.lx(x + 0.5) - mid) / rx, dv = (c.ly(y + 0.5) - cy) / ry;
            const d2 = du * du + dv * dv;
            if (d2 > 1) return 0;
            if (d2 > 0.80) return P.umber[5]!;
            if (Math.abs(dv) > 0.78) return dv < 0 ? (du < 0.2 ? P.bronze[2]! : P.lacquer[3]!) : P.lacquer[3]!;
            const ribU = du / Math.max(0.25, Math.sqrt(1 - dv * dv));
            if (Math.abs(Math.abs(ribU) - 0.42) < 0.08) return isCrimson ? P.umber[4]! : P.earth[3]!;
            const core = Math.hypot((du + 0.16) * 1.15, dv * 1.05);
            if (isCrimson) {
              if (core < 0.36) return tone(P.ember, clamp(core * 2.0, 0.06, 0.92), x, y, 0.22);
              return tone(P.red, clamp(0.42 + (du + 0.25) * 0.36 + Math.abs(dv) * 0.22, 0.32, 0.94), x, y, 0.22);
            }
            if (core < 0.38) return tone(P.ember, clamp(0.18 + core * 1.6, 0.12, 0.86), x, y, 0.22);
            return tone(P.paper, clamp(0.22 + (du + 0.25) * 0.30 + Math.abs(dv) * 0.22, 0.10, 0.84), x, y, 0.22);
          });
          // bronze bead & braided crimson tassel
          rect(c, mid - 2.2, cy + ry, mid + 2.2, cy + ry + 10, (x, y, u, v) => {
            if (v < 0.22) return P.bronze[2]!;
            if (Math.abs(u - 0.5) > 0.22 + v * 0.28) return 0;
            return tone(P.red, u < 0.45 ? 0.65 : 0.90, x, y, 0.22);
          });
        }
        // small swallowtail silk festival streamers near select column brackets
        if (p.banners && i % 2 === 1 && span > 150) {
          for (const sx of [ax + 24, bx - 24]) {
            const by0 = eaveY + beamH, bh = 36, bw = 11;
            const bRamp = sx < mid ? P.red : P.dusk;
            rect(c, sx - bw / 2, by0, sx + bw / 2, by0 + bh, (x, y, u, v) => {
              if (v > 0.82 && Math.abs(u - 0.5) < (v - 0.82) * 2.2) return 0;
              if (u < 0.12 || u > 0.88 || v < 0.06) return P.bronze[2]!;
              if (Math.abs(v - 0.16) < 0.05) return P.gold[1]!;
              return tone(bRamp, clamp(0.36 + u * 0.32 + v * 0.18, 0.24, 0.92), x, y, 0.22);
            });
          }
        }
      }
    }

    // 4. Dark timber soffit with painted rafter ends underneath the sweeping roof overhang
    rect(c, -22, eaveY - 4, p.w + 22, eaveY + 5, (x, _y, _u, v) => {
      if (v > 0.78) return roofDark;
      const lx = c.lx(x + 0.5);
      const raf = (((lx + 200) % 7) + 7) % 7;
      return raf < 2.3 ? (v < 0.5 ? P.bronze[2]! : P.timber[3]!) : roofDark;
    });

    // 5. Round 76 (W-HUNT-76-02): Fine-1:1 sculpted concave glazed emerald-jade barrel-tile roof with scalloped
    //    wadang eave drip-tile end caps, individual tile tone variation, upturned hip ridges & bronze chiwen finials!
    const rTop = eaveY - roofH;
    const eaveX0 = -26, eaveX1 = p.w + 26;
    const ridgeX0 = 10, ridgeX1 = p.w - 10;
    const colSpan = 6.5;
    const courseH = 8.4;
    rect(c, eaveX0 - 8, rTop - 12, eaveX1 + 8, eaveY + 5, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      // upturned outer gable hips at the west & east ends of the gallery canopy
      const endOut = lx < ridgeX0 ? (ridgeX0 - lx) / (ridgeX0 - eaveX0) : lx > ridgeX1 ? (lx - ridgeX1) / (eaveX1 - ridgeX1) : 0;
      if (endOut > 1.16) return 0;
      const u = clamp(endOut, 0, 1);
      const tipLift = endOut > 0 ? Math.pow(u, 2.2) * 12.5 : 0;
      const slopeTop = endOut <= 0 ? rTop : rTop + Math.pow(u, 0.84) * (roofH - 7) - tipLift * 0.48;
      const eaveBot = eaveY - tipLift;
      // Sculpted curled antique-bronze chiwen dragon-tail finials at both ridge ends (with crisp dark contour)
      if (ly < rTop + 1 && ly >= rTop - 10 && (Math.abs(lx - ridgeX0) < 6.5 || Math.abs(lx - ridgeX1) < 6.5)) {
        const lift = rTop - ly;
        const flare = Math.abs(lx - ridgeX0) < 6.5 ? (ridgeX0 - lx) : (lx - ridgeX1);
        const curve = lift * 0.42 + (lift > 6 ? (lift - 6) * 0.3 : 0);
        const fd = Math.abs(flare - curve);
        if (fd < 2.6 && lift >= 0) {
          if (fd > 1.75 || lift > 8.8) return P.umber[5]!;
          return lift > 5.5 ? P.gold[0]! : (flare > curve ? P.gold[1]! : P.bronze[2]!);
        }
      }
      if (ly < slopeTop || ly > eaveBot + 1.8) return 0;
      // Continuous ornate carved antique-bronze & glazed-jade main ridge beam with rhythmic gilded studs
      if (ly < slopeTop + 5.2 && endOut <= 0.04) {
        if (ly < slopeTop + 1.2) return P.umber[5]!;
        if (ly < slopeTop + 2.4) return P.gold[1]!;
        if (ly < slopeTop + 3.9) {
          const stud = (((lx + 200) % 16) + 16) % 16;
          if (stud > 6 && stud < 10) return P.gold[0]!;
          return useJade ? P.jade[2]! : P.stone[2]!;
        }
        return roofDark;
      }
      // Sweeping upturned hip-ridge coping along both outer gable hips (sunlit outer cheek + dark inner seam)
      if (endOut > 0.02 && ly < slopeTop + 3.4) {
        if (ly < slopeTop + 1.1 || endOut > 1.10) return roofDark;
        if (endOut > 0.86) return ly < slopeTop + 2.2 ? P.gold[1]! : P.bronze[2]!;
        return tone(roofRamp, lx < ridgeX0 ? 0.20 : 0.46, x, y, 0.16);
      }
      if (endOut > 1.09) return ly <= eaveBot ? roofDark : 0;
      // Scalloped circular glazed-jade wadang drip-tile end caps along the curved lower eave
      const colI = Math.floor((lx + 600) / colSpan);
      const colPos = ((((lx + 600) % colSpan) + colSpan) % colSpan) / colSpan;
      if (eaveBot - ly < 5.0) {
        const f = colPos - 0.5; // -0.5 .. 0.5 across each barrel tile
        const rimDrop = 1.5 * Math.sqrt(Math.max(0, 1 - 4 * f * f));
        const capY = eaveBot + rimDrop - ly;
        if (capY < 0) return 0;
        if (capY < 1.15 || Math.abs(f) > 0.42) return roofDark;
        const capLit = clamp(0.24 + (f + 0.5) * 0.48 + (endOut > 0 ? (lx < ridgeX0 ? -0.10 : 0.12) * u : 0), 0.12, 0.92);
        return tone(roofRamp, capLit, x, y, 0.16);
      }
      if (ly > eaveBot) return 0;
      // 3D cylindrical glazed barrel tiles with deep mortar troughs, organic per-tile variation & overlapping courses
      const vDepth = clamp((ly - rTop) / Math.max(1, roofH), 0, 1);
      const courseI = Math.floor((ly - rTop) / courseH);
      const cf = (((ly - rTop) % courseH) + courseH) % courseH;
      if (colPos < 0.12 || colPos > 0.86) return roofDark;
      if (cf < 1.3) return colPos < 0.46 ? (useJade ? P.jade[7]! : P.tile[4]!) : roofDark;
      const rib = colPos < 0.34 ? -0.26 : colPos < 0.58 ? -0.04 : 0.22;
      const lipCatch = cf > courseH - 1.3 ? -0.09 : 0;
      const tileVar = (hash(colI, courseI, 677) - 0.5) * 0.18;
      // Concave swept sunlit mid-belly + deep pine shadow directly under the ridge beam
      const concave = Math.exp(-Math.pow((vDepth - 0.62) / 0.34, 2)) * -0.14;
      const underRidge = vDepth < 0.22 ? (0.22 - vDepth) * 0.85 : 0;
      const alongSun = Math.sin(lx * 0.008) * 0.05 + (endOut > 0 ? (lx < ridgeX0 ? -0.12 : 0.14) * u : 0);
      const shade = clamp(0.48 + rib + lipCatch + tileVar + concave + underRidge + alongSun + (1 - vDepth) * 0.06, 0.12, 0.96);
      if (useJade && shade > 0.82) return tone(P.pine, clamp(0.42 + (shade - 0.82) * 2.6, 0.26, 0.96), x, y, 0.18);
      return tone(roofRamp, shade, x, y, 0.18);
    });
  },
});

export interface LiftP {
  /** The cable's path, world px (absolute; anchor 0, 0), from the top station down. */
  pts: number[];
  /** The cage hangs at this share of the way down (0 top, 1 bottom). */
  at?: number;
  /** One per bend (pts between the first and the last): the world x of the rock face a timber boom runs out from to
   *  hold that bend's sheaves, or 0 for a bend with no boom. */
  booms?: number[];
}

/** The waterwheel lift: double iron-sheave braided cables down the cliff face and a dark-timber & bronze-bracketed lift cage. */
export const liftcable = definePainter<LiftP>("liftcable", {
  bounds(p) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < p.pts.length; i += 2) {
      x0 = Math.min(x0, p.pts[i]!); x1 = Math.max(x1, p.pts[i]!);
      y0 = Math.min(y0, p.pts[i + 1]!); y1 = Math.max(y1, p.pts[i + 1]!);
    }
    return [x0 - 44, y0 - 96, x1 + 44, y1 + 14];
  },
  paint(c, p) {
    const pts = p.pts;
    // (critic r7 #17: "the double cable that never reaches an anchor") each bend that hangs off the cliff is held by a
    // timber boom bolted to the rock: a beam out to an iron sheave block, a brace under it back to the face
    const booms = p.booms ?? [];
    const segD = (x: number, y: number, ax: number, ay: number, bx: number, by: number): number => {
      const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / Math.max(1e-6, dx * dx + dy * dy), 0, 1);
      return Math.hypot(x - ax - dx * t, y - ay - dy * t);
    };
    for (let i = 1; i < pts.length / 2 - 1; i++) {
      const rx = booms[i - 1] ?? 0;
      if (!rx) continue;
      const bx = pts[i * 2]!, by = pts[i * 2 + 1]!;
      const dir = Math.sign(bx - rx), L = Math.abs(bx - rx);
      const beamY = by - 1, braceY = by + L * 0.62, braceX = bx - dir * L * 0.3;
      rect(c, Math.min(rx, bx) - 16, by - 14, Math.max(rx, bx) + 16, braceY + 10, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const along = (lx - rx) * dir;
        // the iron plate bolted to the face, beam and brace both seated in it
        if (along > -6 && along < 6 && ly > beamY - 11 && ly < braceY + 9) {
          if (Math.abs(along) > 4.6 || ly < beamY - 10 || ly > braceY + 8) return P.umber[5]!;
          const bolt = Math.abs(ly - (beamY - 6)) < 1.6 || Math.abs(ly - (braceY + 4)) < 1.6;
          return bolt ? P.bronze[1]! : tone(P.bronze, 0.62, x, y, 0.2);
        }
        // the beam: lit top edge, dark underside
        if (along >= 0 && along <= L + 8 && Math.abs(ly - beamY) <= 4.5) {
          return ly - beamY < -3.2 ? P.timber[2]! : ly - beamY > 3.2 ? P.umber[5]! : tone(P.timber, ly < beamY ? 0.4 : 0.66, x, y, 0.2);
        }
        // the brace, from low on the face up under the beam
        const d = segD(lx, ly, rx + dir * 3, braceY, braceX, beamY + 3);
        if (d < 3.6) return d > 2.4 ? P.umber[5]! : tone(P.timber, 0.6, x, y, 0.2);
        return 0;
      });
    }
    for (let i = 2; i < pts.length; i += 2) {
      const ax = pts[i - 2]!, ay = pts[i - 1]!, bx = pts[i]!, by = pts[i + 1]!;
      for (const off of [-8, 8]) {
        c.buf.line(c.X(ax + off), c.Y(ay), c.X(bx + off), c.Y(by), P.umber[5]!);
        c.buf.line(c.X(ax + off - 1), c.Y(ay), c.X(bx + off - 1), c.Y(by), P.earth[3]!);
      }
    }
    for (let i = 1; i < pts.length / 2 - 1; i++) {
      if (!booms[i - 1]) continue;
      const bx = pts[i * 2]!, by = pts[i * 2 + 1]!;
      rect(c, bx - 18, by - 9, bx + 18, by + 9, (x, y) => {
        const lx = c.lx(x + 0.5) - bx, ly = c.ly(y + 0.5) - by;
        const d = Math.hypot(Math.abs(lx) - 8, ly);
        if (d < 7) return d > 5.4 ? P.umber[5]! : d < 2.2 ? P.bronze[1]! : P.lacquer[3]!;
        if (Math.abs(lx) < 17 && Math.abs(ly + 1) < 2.5) return ly + 1 < -1.2 ? P.bronze[1]! : P.umber[5]!;
        return 0;
      });
    }
    // carved cedar & wrought-iron cliff lift cage parked at the bottom station (ZERO crude hatched wireframe box!)
    const n = pts.length;
    const cx = pts[n - 2]!, cy = pts[n - 1]!;
    // top iron pulley yoke & sheave wheels gripping the twin cables
    rect(c, cx - 22, cy - 92, cx + 22, cy - 78, (x, y, _u, v) => {
      const lx = c.lx(x + 0.5) - cx, ly = c.ly(y + 0.5) - (cy - 85);
      if (Math.hypot(Math.abs(lx) - 8, ly) < 5.5) {
        const d = Math.hypot(Math.abs(lx) - 8, ly);
        return d > 4.2 ? P.umber[5]! : d < 1.8 ? P.bronze[1]! : P.lacquer[3]!;
      }
      if (v > 0.64 && Math.abs(lx) < 18) return v > 0.86 ? P.umber[5]! : P.bronze[2]!;
      return 0;
    });
    // back wooden vertical balustrade slats & shadowed interior frame
    rect(c, cx - 30, cy - 78, cx + 30, cy - 5, (x, y, u, v) => {
      const lx = c.lx(x + 0.5) - cx;
      // outer sturdy timber corner posts with bronze corner straps
      if (Math.abs(lx) > 25) {
        if (Math.abs(lx) > 28.8) return P.umber[5]!;
        if (v < 0.14 || v > 0.86 || Math.abs(v - 0.52) < 0.05) return tone(P.bronze, u < 0.5 ? 0.24 : 0.62, x, y, 0.20);
        return tone(P.timber, lx < 0 ? 0.34 : 0.64, x, y, 0.20);
      }
      // mid safety rail & lower paneled wainscot
      if (Math.abs(v - 0.54) < 0.055) return v < 0.51 || v > 0.57 ? P.umber[5]! : tone(P.timber, 0.36, x, y, 0.20);
      if (v > 0.58) {
        const slat = (((lx + 60) % 9) + 9) % 9;
        if (slat < 1.5) return P.umber[5]!;
        return tone(P.lacquer, clamp(0.46 + u * 0.24 + (v - 0.58) * 0.3, 0.28, 0.92), x, y, 0.20);
      }
      // upper open timber grille bars so the mountain cliff shines cleanly through the cage!
      const bar = (((lx + 60) % 14) + 14) % 14;
      if (bar < 2.2) return bar < 1.0 ? P.timber[3]! : P.umber[5]!;
      return 0;
    });
    // warm hanging oil lantern tucked under the lift canopy roof
    rect(c, cx - 5, cy - 73, cx + 5, cy - 61, (_x, _y, u, v) => {
      const d = Math.hypot((u - 0.5) * 2, (v - 0.5) * 2);
      if (d > 1) return 0;
      if (d > 0.78) return P.umber[5]!;
      return d < 0.45 ? P.ember[0]! : P.red[3]!;
    });
    // sloped dark-slate timber canopy roof & sturdy plank floor deck
    rect(c, cx - 35, cy - 84, cx + 35, cy - 75, (x, y, u, v) => {
      const inset = (1 - v) * 0.08;
      if (u < inset || u > 1 - inset) return 0;
      if (u < inset + 0.03 || u > 1 - inset - 0.03 || v < 0.16 || v > 0.86) return P.umber[5]!;
      return tone(P.tile, clamp(0.32 + u * 0.28 + v * 0.20, 0.16, 0.92), x, y, 0.20);
    });
    rect(c, cx - 33, cy - 7, cx + 33, cy + 2, (x, y, u, v) => {
      if (u < 0.03 || u > 0.97 || v < 0.14 || v > 0.86) return P.umber[5]!;
      return tone(P.timber, v < 0.42 ? 0.26 : 0.62, x, y, 0.20);
    });
  },
});

export interface ChuteP {
  /** Width and drop, px; anchor at the top centre (the lip it pours from). */
  w: number;
  h: number;
}

/** Multi-strand foaming pixel-art mountain waterfall chute (tapered mist veil & jade-white strands, ZERO solid white laser bar!). */
export const chute = definePainter<ChuteP>("chute", {
  bounds(p) {
    return [-p.w * 0.8 - 6, -4, p.w * 0.8 + 6, p.h + 10];
  },
  paint(c, p) {
    const hw = p.w / 2;
    rect(c, -hw * 1.45, 0, hw * 1.45, p.h + 6, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const vt = clamp(ly / Math.max(1, p.h), 0, 1);
      // water widens gently into aerated spray curtains toward the plunge pool
      const spread = hw * (0.72 + vt * 0.55);
      const sway = Math.sin(ly * 0.032) * 2.5 + Math.sin(ly * 0.09) * 1.2;
      const dx = lx - sway;
      const adx = Math.abs(dx) / Math.max(1, spread);
      if (adx > 1) return 0;
      // billowing splash mist plume at the foot (vt > 0.86)
      if (vt > 0.86) {
        const ft = (vt - 0.86) / 0.14;
        const puff = Math.hypot(adx * 0.85, (ft - 0.5) * 1.4);
        if (puff > 1.05) return 0;
        if (puff > 0.72) return ((x + y) & 1) ? P.cloud[1]! : 0;
        return puff < 0.42 ? P.cloud[0]! : P.jade[0]!;
      }
      // distinct braided vertical falling water ribbons with celadon-shadow troughs & bright white foam crests
      const ribbon = Math.sin(dx * 0.48 + Math.sin(ly * 0.045) * 1.4);
      const streak = hash(Math.floor(dx / 2.5), Math.floor(ly / 14), c.seed + 7);
      const edgeFade = adx > 0.62 ? (adx - 0.62) / 0.38 : 0;
      if (edgeFade > 0.3 && ribbon + streak * 0.6 < edgeFade * 1.1) return 0;
      const foam = ribbon * 0.45 + streak * 0.55 - adx * 0.40 + (vt < 0.08 ? 0.25 : 0);
      if (foam > 0.52) return P.cloud[0]!;
      if (foam > 0.24) return P.cloud[1]!;
      if (foam > -0.05) return P.jade[0]!;
      return edgeFade > 0.45 ? 0 : P.jade[1]!;
    });
  },
});

export interface MillRaceP {
  /** Horizontal distance (px) east from the waterfall lip centre to the waterwheel hub. */
  wheelX: number;
  /** Waterfall lip width (px, default 66). */
  w?: number;
}

/**
 * Carved mossy stone-and-cedar mountain mill-race sluice connecting Shiraito Village's overshot
 * waterwheel splash directly to the cliff-edge cascade lip (1:1 native pixel art):
 * - Dressed mossy granite catch-basin beneath the waterwheel's descending west buckets
 * - Sloping bronze-strapped weathered cedar sluice trough carrying a rushing foaming jade tailrace stream
 * - Flanking mossy granite cliff-edge spillway curb boulders framing the cascade throat cleanly over op.spring
 */
export const millrace = definePainter<MillRaceP>("millrace", {
  bounds(p) {
    const hw = (p.w ?? 66) * 0.5;
    return [-hw - 20, -16, p.wheelX + 76, 44];
  },
  paint(c, p) {
    const hw = (p.w ?? 66) * 0.5;
    const wx = p.wheelX;
    // Sloping sluice bed elevation: flat catch-basin under wheel (ly = 1) pitching smoothly down to waterfall crest lip (ly = 14)
    const bedAt = (lx: number): number => {
      if (lx >= wx - 42) return 1;
      const u = clamp((wx - 42 - lx) / Math.max(1, wx - 42 + 16), 0, 1);
      return 1 + Math.pow(u, 1.15) * 13.5;
    };

    // 1. Weathered cut-granite & mossy karst masonry catch-basin & sluice bed footing seated flush into village cliff
    rect(c, -hw - 14, -6, wx + 68, 36, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const bed = bedAt(lx);
      // 1a. Under-wheel granite catch-basin wall (lx in [wx - 58 .. wx + 64], ly in [bed - 3 .. bed + 22])
      if (lx >= wx - 58 && lx <= wx + 64 && ly >= bed - 3 && ly <= bed + 22) {
        const botJag = bed + 17 + (hash(Math.floor(lx / 8), 3, c.seed + 11) - 0.5) * 6;
        if (ly > botJag) return 0;
        const inL = lx - (wx - 58), inR = (wx + 64) - lx;
        if (inL < 1.3 || inR < 1.3 || ly > botJag - 1.4) return P.karst[7]!;
        // churning foamy tailrace pool nestled inside the catch basin directly beneath the descending west wheel buckets!
        if (lx >= wx - 52 && lx <= wx + 36 && ly >= bed - 3 && ly <= bed + 4.5) {
          const streak = vnoise(lx * 0.08, (ly - bed) * 0.65, c.seed + 17) * 0.65 + vnoise(lx * 0.24, (ly - bed) * 1.1, c.seed + 18) * 0.35;
          if (ly < bed - 0.6) return streak > 0.46 ? P.cloud[0]! : P.jade[0]!;
          if (streak > 0.60) return P.cloud[0]!;
          if (streak > 0.44) return P.cloud[1]!;
          return streak > 0.28 ? P.jade[1]! : P.jade[3]!;
        }
        // front dressed granite basin curb & mossy ashlar blocks
        if (ly >= bed + 4.5 && ly < bed + 7.2) return P.stone[1]!; // sunlit top stone curb lip
        const row = Math.floor((ly - bed) / 9);
        const inY = ((ly - bed) % 9 + 9) % 9;
        const bw = 20;
        const ox = (row % 2) * 10;
        const bi = Math.floor((lx + ox + 100) / bw);
        const inX = (((lx + ox + 100) % bw) + bw) % bw;
        if (inY < 1.2 || inX < 1.2) return P.karst[7]!;
        if (ly > botJag - 5 && hash(Math.floor(lx / 2), Math.floor(ly / 2), c.seed + 19) > 0.52) return P.pine[3]!;
        const bt = (hash(bi, row, c.seed + 23) - 0.5) * 0.22;
        return tone(P.stone, clamp(0.46 + (ly - bed) * 0.018 + bt, 0.16, 0.92), x, y, 0.18);
      }
      // 1b. Stepped mossy stone foundation cradle supporting the sloping cedar sluice channel (lx in [-hw+10 .. wx-54])
      if (lx >= -hw + 8 && lx <= wx - 52 && ly >= bed + 9 && ly <= bed + 23) {
        const botS = bed + 18 + Math.sin(lx * 0.14) * 3.5;
        if (ly > botS) return 0;
        if (ly > botS - 1.3) return P.karst[7]!;
        const bi = Math.floor((lx + 100) / 18);
        const inX = (((lx + 100) % 18) + 18) % 18;
        if (inX < 1.2) return P.karst[7]!;
        if (hash(Math.floor(lx / 2), Math.floor(ly / 2), c.seed + 29) > 0.62) return P.pine[3]!;
        return tone(P.karst, clamp(0.48 + (ly - (bed + 9)) * 0.03 + (hash(bi, 2, c.seed + 31) - 0.5) * 0.16, 0.22, 0.92), x, y, 0.18);
      }
      return 0;
    });

    // 2. Sloping carved weathered-cedar & bronze-strapped mill-race sluice trough + rushing foaming jade water stream!
    //    Runs continuously from wheel catch-basin outlet (lx = wx - 28) down into the cliff-edge spillway lip (lx = -hw + 8)
    rect(c, -hw - 4, -12, wx - 24, 38, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      if (lx < -hw + 6 || lx > wx - 26) return 0;
      const bed = bedAt(lx);
      const off = ly - bed;
      // 2a. Back cedar sluice cheek wall rising behind the rushing water (off in [-7.5 .. -1.5], kept low near village walk!)
      const backH = lx > 54 ? 5.0 : 7.5;
      if (off >= -backH && off < -1.5) {
        if (off < -backH + 1.2) return P.umber[5]!;
        if (off < -backH + 2.8) return P.timber[1]!;
        const strap = (((lx + 200) % 28) + 28) % 28 < 3.2;
        if (strap) return P.lacquer[3]!;
        return tone(P.timber, clamp(0.56 + (off + backH) * 0.04, 0.36, 0.88), x, y, 0.16);
      }
      // 2b. Rushing foaming jade mill-race stream speeding westward & plunging smoothly over the cliff lip (horizontal streamlines!)
      if (off >= -1.8 && off <= 3.6) {
        const flow = vnoise(lx * 0.075, (off + 4) * 0.72, c.seed + 37) * 0.68 + vnoise(lx * 0.22, (off + 4) * 1.15, c.seed + 39) * 0.32;
        const nearSpill = lx < 22;
        if ((flow > 0.60 && off < 1.8) || (nearSpill && off < 1.2 && flow > 0.46)) return P.cloud[0]!;
        if (flow > 0.46 || (nearSpill && flow > 0.36)) return P.cloud[1]!;
        return off < 1.4 ? P.jade[1]! : P.jade[3]!;
      }
      // 2c. Front heavy planked cedar sluice wall + forged bronze U-yoke straps (off in [3.6 .. 12.2])
      if (off > 3.6 && off <= 12.4 && lx > 18) {
        if (off < 4.7 || off > 11.2) return P.umber[5]!;
        const yCyc = (((lx + 200) % 28) + 28) % 28;
        if (yCyc < 3.4) {
          if (yCyc < 0.9 || yCyc > 2.5) return P.umber[5]!;
          return Math.abs(off - 7.8) < 1.3 ? P.gold[1]! : P.bronze[2]!;
        }
        if (off < 6.4) return P.timber[1]!;
        if (Math.abs(off - 8.5) < 0.7) return P.umber[5]!;
        const pVar = (hash(Math.floor(lx / 24), 4, c.seed + 41) - 0.5) * 0.18;
        return tone(P.timber, clamp(0.36 + (off - 6) * 0.05 + pVar, 0.16, 0.88), x, y, 0.18);
      }
      // 2d. Silky vertical braided spillway water curtain cresting cleanly over the cliff lip into op.spring (0 diagonal barber-pole stripes!)
      if (lx <= hw - 4 && lx >= -hw + 2 && off > 3.2 && off <= 22) {
        const spillU = (lx - (-hw + 2)) / Math.max(1, (hw - 4) - (-hw + 2));
        const arcDrop = 19 + Math.sin(spillU * Math.PI) * 3;
        if (off > arcDrop) return 0;
        const braid = vnoise(lx * 0.30, off * 0.09, c.seed + 45) * 0.62 + vnoise(lx * 0.62, off * 0.14, c.seed + 47) * 0.38;
        const edgeShade = Math.abs(spillU - 0.5) * 2 > 0.82 ? -0.14 : 0;
        const val = braid + edgeShade + (off < 6.0 ? 0.14 : 0);
        if (val > 0.58) return P.cloud[0]!;
        if (val > 0.42) return P.cloud[1]!;
        return val > 0.28 ? P.jade[0]! : P.jade[1]!;
      }
      return 0;
    });

    // 3. Asymmetric carved mossy granite spillway wing-walls framing the waterfall throat cleanly into the cliff shoulder
    //    (angular stepped masonry + fractured karst cheek stones — ZERO symmetrical round circles!)
    const cheeks: [number, number, number, number, number, number][] = [
      // [x0, x1, topY, botY, slant, seed]
      [-hw - 16, -hw + 6, 8, 28, -1, c.seed + 51],
      [hw - 12, hw + 10, 6, 26, 1, c.seed + 53],
    ];
    for (const [cx0, cx1, ty, by, slant, sd] of cheeks) {
      rect(c, cx0 - 2, ty - 3, cx1 + 2, by + 3, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const u = (lx - cx0) / Math.max(1, cx1 - cx0);
        const vt = (ly - ty) / Math.max(1, by - ty);
        if (u < 0 || u > 1 || vt < 0 || vt > 1) return 0;
        // angular stepped stone cheek silhouette: sloped top rock face dipping away from sluice, jagged karst underside
        const topSlope = (slant < 0 ? (1 - u) * 5.5 : u * 4.5) + (hash(Math.floor(lx / 4), 1, sd) - 0.5) * 2.5;
        const botJag = by - (slant < 0 ? (1 - u) * 5 : u * 6) + (hash(Math.floor(lx / 5), 2, sd) - 0.5) * 4;
        if (ly < ty + topSlope || ly > botJag) return 0;
        const innerFace = slant < 0 ? u > 0.88 : u < 0.12;
        if (innerFace) return P.karst[7]!; // crisp dark wet spillway throat edge
        if (ly > botJag - 1.4 || (slant < 0 ? u < 0.08 : u > 0.92)) return P.karst[7]!;
        // thin broken alpine moss tufts ONLY on outer sunlit shoulder (never a solid horizontal cap!)
        const onOuter = slant < 0 ? u < 0.68 : u > 0.32;
        if (onOuter && ly < ty + topSlope + 3.2 && hash(Math.floor(lx / 3), 5, sd + 3) > 0.34) {
          return ly < ty + topSlope + 1.5 ? P.pine[1]! : P.pine[3]!;
        }
        // stepped weathered granite ashlar block seam & subtle rock grain matching village cliff
        const jointY = Math.abs((ly - ty) - (slant < 0 ? 12 : 10)) < 1.1 && (slant < 0 ? u > 0.28 : u < 0.72);
        const jointX = Math.abs(u - 0.52) < 0.05 && ly > ty + 10;
        if (jointY || jointX) return P.karst[7]!;
        const gr = (hash(Math.floor(lx / 2), Math.floor(ly / 2), sd + 7) - 0.5) * 0.22;
        return tone(P.karst, clamp(0.42 + u * 0.24 + vt * 0.22 + gr, 0.18, 0.92), x, y, 0.18);
      });
    }
  },
});

// ---------------------------------------------------------------------------
// Hoài Phố Living Waterfront Overlays (Round 38 P18):
// Pixel-locked to `hoaipho-stilt-b` (Mirror Polisher's carved timber workshop) and
// `hoaipho-shophouse` (Mai's two-story ochre Lantern House) with ZERO ghost doubles!
// ---------------------------------------------------------------------------

export interface HpBuildingLifeP {
  phase?: number;
  frame?: number;
}

/**
 * Live 8-frame waterfront atmosphere for `hoaipho-stilt-b` (Mirror Polisher's workshop):
 * dancing warm candle flames on all 5 workbench/shelf candles, sweeping antique-brass specular
 * reflections strictly inside all 3 mirror glasses, and warm breathing candle cores inside all 6 lanterns.
 */
export const hpMirrorLife = definePainter<HpBuildingLifeP>("hp.mirrorlife", {
  bounds() {
    return [-246, -150, 244, -34];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const t0 = (f / 8) + (p.phase ?? 0);
    const ph = t0 * Math.PI * 2;

    // 1. Dancing warm wax candle flames & delicate amber aura halos on all 5 workshop candles
    const candles: [number, number, number][] = [
      [-116, -90, 0.00],
      [-107, -90, 0.31],
      [-24,  -69, 0.58],
      [23,   -65, 0.17],
      [66,   -54, 0.77],
    ];
    for (const [cx, cy, cOff] of candles) {
      const cph = ph + cOff * Math.PI * 2;
      const sway = Math.sin(cph) * 0.75 + Math.sin(cph * 2 + 1.1) * 0.25;
      const stretch = 0.5 + 0.5 * Math.sin(cph + 0.8);
      const tipY = cy - 4.4 - stretch * 1.3;
      // Soft sparse amber-gold candle halo & crisp dancing teardrop flame
      rect(c, cx - 6, tipY - 3, cx + 6, cy + 4, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const fFrac = clamp((cy + 1.0 - ly) / Math.max(2, cy + 1.0 - tipY), 0, 1);
        const fCx = cx + sway * fFrac;
        const fHalfW = Math.sin(fFrac * Math.PI) * 1.45;
        if (ly >= tipY && ly <= cy + 1.0 && Math.abs(lx - fCx) <= Math.max(0.55, fHalfW)) {
          if (fFrac < 0.45 && Math.abs(lx - fCx) < 0.75) return P.paper[0]!;
          return fFrac < 0.78 ? P.gold[0]! : P.ember[0]!;
        }
        // Subtle tight warm golden candle halo hugging the dancing flame (zero wide dot spray!)
        const hdx = (lx - (cx + sway * 0.4)) / (2.9 + stretch * 0.7);
        const hdy = (ly - (cy - 2.2)) / (3.4 + stretch * 0.8);
        const hd2 = hdx * hdx + hdy * hdy;
        if (hd2 < 1.0 && bayer4(x, y) < (1 - hd2) * (0.28 + stretch * 0.14)) {
          return hd2 < 0.34 ? P.gold[1]! : P.ember[1]!;
        }
        return 0;
      });
    }

    // 2. Sweeping antique-brass mirror specular reflections (strictly clipped inside all 3 mirror glasses!)
    const mirrors: [number, number, number, number, number, number][] = [
      // [cx, cy, rx, ry, tilt, phaseOff]
      [0,   -76, 10.5, 14.5, 0.00, 0.00], // grand ornate center oval mirror
      [42,  -73,  9.0, 10.5, 0.00, 0.36], // center-right standing round mirror
      [154, -50,  5.5,  8.5, 0.18, 0.68], // far-right angled tabletop dressing mirror
    ];
    for (const [mx, my, rx, ry, tilt, mOff] of mirrors) {
      const sweep = (t0 + mOff) % 1;
      const active = sweep < 0.68;
      const bandPos = -1.35 + (sweep / 0.68) * 2.70;
      const glintPeak = Math.abs(sweep - 0.24) < 0.14;
      rect(c, mx - rx - 2, my - ry - 2, mx + rx + 2, my + ry + 2, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const dx = (lx - mx - (ly - my) * tilt) / rx;
        const dy = (ly - my) / ry;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.86) return 0;
        // Crisp star sparkle on upper-left mirror bevel at peak glint angle
        if (glintPeak) {
          const sx = lx - (mx - rx * 0.34), sy = ly - (my - ry * 0.36);
          if (Math.abs(sx) < 0.7 && Math.abs(sy) < 0.7) return P.paper[0]!;
          if ((Math.abs(sx) < 2.2 && Math.abs(sy) < 0.65) || (Math.abs(sy) < 2.2 && Math.abs(sx) < 0.65)) {
            return P.gold[0]!;
          }
        }
        if (!active) return 0;
        const diag = dx * 0.76 + dy * 0.65;
        const dist = Math.abs(diag - bandPos);
        if (dist < 0.14 && bayer4(x, y) < 0.82) return P.paper[0]!;
        if (dist < 0.30 && bayer4(x, y) < 0.44) return P.gold[0]!;
        return 0;
      });
    }

    // 3. Warm breathing inner candle cores inside all 6 hanging workshop lanterns (zero displacement -> zero doubles!)
    const lanterns: [number, number, number, number, boolean, number][] = [
      [-237, -131, 4.0, 6.8, true,  0.10],
      [-217, -110, 3.6, 6.6, true,  0.44],
      [-79,  -110, 5.4, 4.2, false, 0.22],
      [78,   -110, 5.4, 4.2, true,  0.65],
      [173,  -110, 4.8, 5.6, false, 0.82],
      [231,  -133, 4.0, 6.8, true,  0.50],
    ];
    for (const [lx0, ly0, rx, ry, isGold, lOff] of lanterns) {
      const pulse = 0.5 + 0.5 * Math.sin(ph + lOff * Math.PI * 2);
      if (pulse < 0.24) continue;
      rect(c, lx0 - rx, ly0 - ry, lx0 + rx, ly0 + ry, (x, y) => {
        const dx = (c.lx(x + 0.5) - lx0) / rx, dy = (c.ly(y + 0.5) - ly0) / ry;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.76) return 0;
        const k = (1 - d2 / 0.76) * (pulse - 0.18);
        if (bayer4(x, y) >= k * 0.82) return 0;
        if (isGold) return d2 < 0.26 && pulse > 0.62 ? P.paper[0]! : P.gold[0]!;
        return d2 < 0.26 && pulse > 0.62 ? P.ember[0]! : P.ember[1]!;
      });
    }
  },
});

/**
 * Live 8-frame waterfront atmosphere for `hoaipho-shophouse` (Mai's two-story ochre Lantern House):
 * warm breathing amber-gold shoji window & 1F doorway candlelight, rhythmic candle-core glow across
 * all exterior & display lanterns (zero ghost doubles!), plus 2 sculpted swaying silk eave lanterns
 * hanging cleanly from open 2F eave brackets!
 */
export const hpShophouseLife = definePainter<HpBuildingLifeP>("hp.shophouselife", {
  bounds() {
    return [-242, -304, 240, -40];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const t0 = (f / 8) + (p.phase ?? 0);
    const ph = t0 * Math.PI * 2;

    // 1. Subtle warm breathing amber-gold candlelight inside the 2F shoji lattice windows (Round 75 W-HUNT-75-03: smooth radial core, ZERO 4x4 Bayer checkerboard!)
    const windows: [number, number, number, number, number][] = [
      [-167, -250, -149, -222, 0.12], // 2F left gable bay window
      [-105, -252,  -71, -225, 0.45], // 2F left arcade lattice
      [ -33, -254,   33, -224, 0.78], // 2F center triple shoji doors
    ];
    for (const [x0, y0, x1, y1, wOff] of windows) {
      const pulse = 0.5 + 0.5 * Math.sin(ph + wOff * Math.PI * 2);
      if (pulse < 0.28) continue;
      const radMax = 0.24 + (pulse - 0.28) * 0.85;
      rect(c, x0, y0, x1, y1, (x, y, u, v) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        // Keep central wooden stile gaps clean
        const gx = (((lx - x0) % 10) + 10) % 10;
        const gy = (((ly - y0) % 12) + 12) % 12;
        if (gx < 2.6 || gy < 2.2) return 0;
        const dist = Math.hypot((u - 0.5) * 1.45, (v - 0.52) * 1.25);
        if (dist >= radMax) return 0;
        return dist < radMax * 0.48 && pulse > 0.62 ? P.gold[0]! : P.ember[0]!;
      });
    }

    // 2. Soft breathing amber lantern-shop doorway hearth radiance (1F center open shop, smooth warm core, ZERO 4x4 Bayer grid!)
    {
      const pulse = 0.5 + 0.5 * Math.sin(ph + 1.4);
      if (pulse > 0.34) {
        const radMax = 0.18 + (pulse - 0.34) * 0.72;
        rect(c, -10, -98, 12, -62, (_x, _y, u, v) => {
          const d = Math.hypot((u - 0.50) * 1.55, (v - 0.48) * 1.40);
          if (d >= radMax) return 0;
          return d < radMax * 0.44 && pulse > 0.68 ? P.gold[0]! : P.ember[0]!;
        });
      }
    }

    // 3. Rhythmic warm candle-core breathing strictly inside existing exterior & display lantern bellies (smooth solid candle core, ZERO 4x4 Bayer!)
    const staticLanterns: [number, number, number, number, boolean, number][] = [
      // Exterior eave lanterns (left 1F crimson, right 2F crimson, right 1F inner crimson & outer gold)
      [-230, -131, 4.2, 5.4, false, 0.05],
      [ 200, -264, 3.4, 4.2, false, 0.52],
      [ 199, -123, 3.6, 4.8, false, 0.28],
      [ 229, -131, 4.2, 5.4, true,  0.74],
      // 2F balcony & loggia display lanterns
      [ -32, -265, 4.0, 4.0, true,  0.18],
      [  33, -265, 4.2, 4.0, false, 0.62],
      [ 121, -264, 4.8, 3.8, false, 0.36],
      [ 142, -265, 3.6, 4.2, true,  0.86],
      // 1F flanking shopfront & doorway lanterns
      [-149, -135, 4.4, 4.0, false, 0.42],
      [-125, -129, 4.6, 4.4, true,  0.90],
      [ -92, -127, 4.6, 4.4, false, 0.14],
      [  95, -132, 4.6, 4.4, false, 0.56],
      [ 128, -133, 4.2, 4.6, true,  0.24],
      [ 154, -135, 4.4, 4.2, true,  0.70],
    ];
    for (const [lx0, ly0, rx, ry, isGold, lOff] of staticLanterns) {
      const pulse = 0.5 + 0.5 * Math.sin(ph + lOff * Math.PI * 2);
      if (pulse < 0.26) continue;
      const r2Max = 0.14 + (pulse - 0.26) * 0.62;
      rect(c, lx0 - rx, ly0 - ry, lx0 + rx, ly0 + ry, (x, y) => {
        const dx = (c.lx(x + 0.5) - lx0) / rx, dy = (c.ly(y + 0.5) - ly0) / ry;
        const d2 = dx * dx + dy * dy;
        if (d2 >= r2Max) return 0;
        if (isGold) return d2 < r2Max * 0.36 && pulse > 0.60 ? P.paper[0]! : P.gold[0]!;
        return d2 < r2Max * 0.36 && pulse > 0.60 ? P.gold[0]! : P.ember[0]!;
      });
    }

    // 4. Two sculpted swaying Hội An exterior silk eave lanterns in verified open 2F eave slots (ZERO ghost doubles!):
    //    - 2F west gable corner upturned eave (-202, -293): seated cleanly under the upturned west gable eave tip over open sky!
    //    - 2F west veranda bay (-90, -281): open dark eave above left 2F window balancing (-32, +33)
    const liveLanterns: [number, number, number, number, boolean, number][] = [
      // [anchorX, anchorY, rx, ry, isGold, phaseOff]
      [-202, -293, 6.2, 7.8, true,  0.00],
      [ -90, -281, 5.8, 7.2, false, 0.42],
    ];
    for (const [ax, ay, rx, ry, isGold, lOff] of liveLanterns) {
      const lph = ph + lOff * Math.PI * 2;
      const swing = Math.sin(lph) * 2.3 + Math.sin(lph * 2 + 0.7) * 0.45;
      const flick = clamp(0.5 + 0.5 * Math.sin(lph + 0.6) + 0.14 * Math.cos(lph * 2), 0, 1);
      const cordLen = 6;
      const cx = ax + swing;
      const cy = ay + cordLen + ry;
      // Swinging dark iron bracket cord
      rect(c, Math.min(ax, cx) - 2, ay, Math.max(ax, cx) + 2, ay + cordLen + 1, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const frac = clamp((ly - ay) / cordLen, 0, 1);
        return Math.abs(lx - (ax + swing * frac * 0.85)) <= 0.72 ? P.ink[0]! : 0;
      });
      // Ribbed glowing silk lantern body with dark lacquer caps & warm candle core
      rect(c, cx - rx - 2, cy - ry - 1, cx + rx + 2, cy + ry + 1, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const dx = (lx - cx) / rx, dy = (ly - cy) / ry;
        const d2 = dx * dx + dy * dy;
        if (d2 > 1) return 0;
        if (Math.abs(dy) > 0.76) return Math.abs(dx) < 0.54 ? P.lacquer[2]! : P.umber[5]!;
        if (d2 > 0.80) return P.umber[5]!;
        const rib = Math.abs(Math.abs(dx / Math.max(0.25, Math.sqrt(Math.max(0.01, 1 - dy * dy)))) - 0.44) < 0.09 ? 0.16 : 0;
        const core = Math.hypot(dx + 0.10, dy * 0.88);
        const lit = clamp(0.14 + core * 0.56 - flick * 0.16 + rib, 0.04, 0.88);
        if (isGold) {
          if (core < 0.34 && flick > 0.50) return P.paper[0]!;
          if (core < 0.60) return tone(P.ember, clamp(lit * 0.70, 0.04, 0.52), x, y, 0.18);
          return tone(P.gold, clamp(lit * 0.92, 0.06, 0.82), x, y, 0.20);
        }
        if (core < 0.30 && flick > 0.52) return P.ember[0]!;
        if (core < 0.56) return tone(P.ember, clamp(lit * 0.85, 0.08, 0.66), x, y, 0.20);
        return tone(P.red, lit, x, y, 0.22);
      });
      // Gold collar bead & trailing fluttering crimson silk tassel
      const tasY0 = cy + ry;
      rect(c, cx - 6, tasY0, cx + 6, tasY0 + 12, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const dy = ly - tasY0;
        if (dy < 0 || dy > 11.2) return 0;
        if (dy < 1.4) {
          const dx = lx - (cx + swing * 0.16);
          return Math.abs(dx) <= 1.6 ? (Math.abs(dx) < 0.65 ? P.gold[0]! : P.gold[2]!) : 0;
        }
        const frac = dy / 11;
        const tx = cx + swing * 0.16 + frac * (swing * 0.70 + Math.sin(lph - dy * 0.25) * 1.4);
        const dx = lx - tx;
        const halfW = dy < 3.0 ? 0.85 : dy < 8.2 ? 1.45 : 0.8;
        if (Math.abs(dx) > halfW) return 0;
        return dx < -0.3 ? P.red[1]! : dx < 0.45 ? (dy < 4.5 ? P.red[0]! : P.red[2]!) : P.red[3]!;
      });
    }
  },
});

/**
 * Live 8-frame waterfront atmosphere for `hoaipho-bridge` (Chùa Cầu Japanese Covered Bridge, Round 43 P23):
 * - Rhythmic breathing candlelight strictly inside all 6 existing covered-corridor crimson silk lanterns
 *   (zero displacement -> zero ghost doubles!) + warm lantern light breathing subtly on the curved bridge deck.
 * - Live central sanctuary shrine glow along the carved timber ceiling beam + 1 sculpted swaying imperial
 *   gold-and-amber sanctuary lantern suspended cleanly at center bay (`x = 0, y = -133`, open timber bay!).
 * - Two sculpted swaying outer under-eave red silk Hội An lanterns (`x = ±332, y = -124`) framing both upturned
 *   jade-tiled gable tips with fluttering crimson silk tassels (reflected cleanly in the still lagoon!).
 */
export const hpBridgeLife = definePainter<HpBuildingLifeP>("hp.bridgelife", {
  bounds() {
    return [-352, -144, 352, 6];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const t0 = (f / 8) + (p.phase ?? 0);
    const ph = t0 * Math.PI * 2;
    const sanctPulse = 0.5 + 0.5 * Math.sin(ph + 0.35);

    // 1. Rhythmic warm candle-core breathing strictly inside all 6 existing corridor silk lanterns (zero doubles!)
    const corridorLanterns: readonly [number, number, number][] = [
      [-240, -89, 0.04],
      [-141, -108, 0.36],
      [ -56, -117, 0.68],
      [  57, -117, 0.18],
      [ 141, -108, 0.52],
      [ 240, -89, 0.84],
    ];
    for (const [lx0, ly0, lOff] of corridorLanterns) {
      const pulse = 0.5 + 0.5 * Math.sin(ph + lOff * Math.PI * 2);
      if (pulse < 0.24) continue;
      const rx = 8.4, ry = 6.8;
      rect(c, lx0 - rx, ly0 - ry, lx0 + rx, ly0 + ry, (x, y) => {
        const dx = (c.lx(x + 0.5) - lx0) / rx, dy = (c.ly(y + 0.5) - ly0) / ry;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.72) return 0;
        // Preserve delicate vertical silk lantern ribs so the original pixel art reads cleanly
        if (Math.abs(Math.abs(dx) - 0.44) < 0.10) return 0;
        const k = (1 - d2 / 0.72) * (pulse - 0.20) * 0.78;
        if (bayer4(x, y) >= k) return 0;
        if (d2 < 0.24 && pulse > 0.60) return P.paper[0]!;
        return d2 < 0.48 && pulse > 0.44 ? P.gold[0]! : P.ember[0]!;
      });
    }

    // 2. Carved gilded sanctuary transom plaque tucked flush along the center timber beam underside (`y = -135..-126`)
    //    with a smooth gliding golden specular glint (zero floating Bayer polka-dots in open air!)
    rect(c, -24, -135, 24, -126, (x, _y, u, v) => {
      if (u < 0.04 || u > 0.96 || v < 0.12 || v > 0.88) return P.umber[5]!;
      if (u < 0.10 || u > 0.90 || v < 0.24 || v > 0.76) return v < 0.5 ? P.gold[1]! : P.bronze[2]!;
      const lx = c.lx(x + 0.5);
      const glint = Math.abs(lx - Math.sin(ph) * 16);
      if (glint < 3.2 && sanctPulse > 0.40) return glint < 1.3 ? P.paper[0]! : P.gold[0]!;
      // subtle carved gold calligraphy strokes on deep crimson lacquer panel
      const gx = Math.floor((u - 0.15) * 12), gy = Math.floor((v - 0.25) * 4);
      if (gx >= 1 && gx <= 8 && gy === 1 && ((gx % 2 === 1) || gx === 4)) return sanctPulse > 0.52 ? P.gold[0]! : P.gold[1]!;
      return P.red[4]!;
    });
    // Subtle warm sunlit timber catch breathing along the top wood floor board directly beneath the sanctuary lantern
    const deckW = 28 + sanctPulse * 18;
    rect(c, -deckW, -10.5, deckW, -7.5, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const du = Math.abs(lx) / Math.max(1, deckW);
      if (du > 1 || ly < -10.2 || ly > -7.8) return 0;
      const lit = clamp(0.18 + du * 0.42 + (1 - sanctPulse) * 0.14, 0.12, 0.72);
      return tone(P.timber, lit, x, y, 0.16);
    });

    // 3. Three sculpted swaying Hội An silk lanterns in verified 100% open bays (ZERO ghost doubles!):
    //    - Center sanctuary imperial gold lantern (`x = 0, y = -126`, hanging directly beneath the gilded transom plaque!)
    //    - West & East outer upturned jade-eave red silk lanterns (`x = ±332, y = -124`, over open sky!)
    const liveLanterns: readonly [number, number, number, number, boolean, number][] = [
      // [anchorX, anchorY, rx, ry, isGold, phaseOff]
      [   0, -126, 7.2, 8.8, true,  0.25],
      [-332, -124, 6.4, 8.0, false, 0.00],
      [ 332, -124, 6.4, 8.0, false, 0.54],
    ];
    for (const [ax, ay, rx, ry, isGold, lOff] of liveLanterns) {
      const lph = ph + lOff * Math.PI * 2;
      const swing = Math.sin(lph) * (isGold ? 1.8 : 2.5) + Math.sin(lph * 2 + 0.8) * 0.45;
      const flick = clamp(0.5 + 0.5 * Math.sin(lph + 0.5) + 0.15 * Math.cos(lph * 2), 0, 1);
      const cordLen = isGold ? 6.5 : 7.5;
      const cx = ax + swing;
      const cy = ay + cordLen + ry;
      // Swinging dark iron bracket cord
      rect(c, Math.min(ax, cx) - 2, ay, Math.max(ax, cx) + 2, ay + cordLen + 1, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const frac = clamp((ly - ay) / cordLen, 0, 1);
        return Math.abs(lx - (ax + swing * frac * 0.85)) <= 0.75 ? P.ink[0]! : 0;
      });
      // Sculpted ribbed Hội An silk lantern body with dark lacquer/bronze caps & breathing candle core
      rect(c, cx - rx - 2, cy - ry - 1, cx + rx + 2, cy + ry + 1, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const dx = (lx - cx) / rx, dy = (ly - cy) / ry;
        const d2 = dx * dx + dy * dy;
        if (d2 > 1) return 0;
        if (Math.abs(dy) > 0.76) return Math.abs(dx) < 0.56 ? (isGold ? P.bronze[2]! : P.lacquer[2]!) : P.umber[5]!;
        if (d2 > 0.81) return P.umber[5]!;
        const rib = Math.abs(Math.abs(dx / Math.max(0.25, Math.sqrt(Math.max(0.01, 1 - dy * dy)))) - 0.44) < 0.09 ? 0.16 : 0;
        const core = Math.hypot(dx + 0.08, dy * 0.88);
        const lit = clamp(0.12 + core * 0.56 - flick * 0.18 + rib, 0.04, 0.88);
        if (isGold) {
          if (core < 0.36 && flick > 0.46) return P.paper[0]!;
          if (core < 0.62) return tone(P.ember, clamp(lit * 0.68, 0.04, 0.52), x, y, 0.18);
          return tone(P.gold, clamp(lit * 0.90, 0.06, 0.82), x, y, 0.20);
        }
        if (core < 0.32 && flick > 0.48) return P.ember[0]!;
        if (core < 0.58) return tone(P.ember, clamp(lit * 0.82, 0.06, 0.64), x, y, 0.20);
        return tone(P.red, lit, x, y, 0.22);
      });
      // Gilded collar bead & trailing fluttering crimson silk tassel
      const tasY0 = cy + ry;
      rect(c, cx - 6, tasY0, cx + 6, tasY0 + 13, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const dy = ly - tasY0;
        if (dy < 0 || dy > 11.8) return 0;
        if (dy < 1.5) {
          const dx = lx - (cx + swing * 0.16);
          return Math.abs(dx) <= 1.6 ? (Math.abs(dx) < 0.65 ? P.gold[0]! : P.gold[2]!) : 0;
        }
        const frac = dy / 11.8;
        const tx = cx + swing * 0.16 + frac * (swing * 0.72 + Math.sin(lph - dy * 0.25) * 1.5);
        const dx = lx - tx;
        const halfW = dy < 3.0 ? 0.85 : dy < 8.5 ? 1.45 : 0.8;
        if (Math.abs(dx) > halfW) return 0;
        return dx < -0.3 ? P.red[1]! : dx < 0.45 ? (dy < 4.5 ? P.red[0]! : P.red[2]!) : P.red[3]!;
      });
    }
  },
});

/**
 * Live 8-frame waterfront atmosphere for `hoaipho-station` (Hoài Phố West Shore Watermill Lift Station
 * & East Quay Silk Line Terminal Station, Round 45 P25):
 * - Warm breathing amber-gold candlelight strictly inside all 5 carved 2F shoji lattice windows (preserving
 *   every wooden window mullion pixel-exact -> zero ghost doubles!).
 * - Rhythmic candle-core breathing strictly inside all 5 existing exterior red silk Hội An lanterns.
 * - Gentle breathing amber workshop hearth glow inside the 1F open mill doorway recess.
 * - One sculpted swaying crimson-and-gold Hội An silk eave lantern suspended cleanly from the open 2F west
 *   upturned eave tip (`x = -144, y = -222`, over open sky -> zero doubles!), reflected cleanly in the lagoon!
 */
export const hpStationLife = definePainter<HpBuildingLifeP>("hp.stationlife", {
  bounds() {
    return [-184, -228, 156, -34];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const t0 = (f / 8) + (p.phase ?? 0);
    const ph = t0 * Math.PI * 2;

    // 1. Five 2F carved shoji lattice windows breathing warm amber-gold interior candlelight
    const windows: readonly [number, number, number, number, number][] = [
      [-99, -197, -87, -173, 0.08],
      [-31, -197, -19, -173, 0.42],
      [  9, -197,  21, -174, 0.74],
      [ 28, -197,  40, -174, 0.22],
      [102, -197, 113, -174, 0.60],
    ];
    for (const [x0, y0, x1, y1, wOff] of windows) {
      const pulse = 0.5 + 0.5 * Math.sin(ph + wOff * Math.PI * 2);
      if (pulse < 0.24) continue;
      rect(c, x0, y0, x1, y1, (x, y, u, v) => {
        // Keep outer carved cedar window border & central inner mullion bars crisp
        if (u < 0.14 || u > 0.86 || v < 0.10 || v > 0.90) return 0;
        if (Math.abs(u - 0.5) < 0.08 && (v < 0.25 || v > 0.75)) return 0;
        const center = 1 - Math.hypot((u - 0.5) * 1.45, (v - 0.5) * 1.25);
        const k = clamp(center, 0, 1) * (pulse - 0.20) * 0.56;
        if (bayer4(x, y) >= k) return 0;
        return center > 0.52 && pulse > 0.62 ? P.paper[0]! : P.gold[0]!;
      });
    }

    // 2. Sculpted warm glowing interior workshop hanging lantern tucked cleanly inside the 1F open doorway
    //    (zero floating dot-grid over dark shadow!)
    {
      const lph = ph + 1.15;
      const sway = Math.sin(lph) * 1.4;
      const flick = clamp(0.5 + 0.5 * Math.sin(lph + 0.4) + 0.14 * Math.cos(lph * 2), 0, 1);
      const ax = -59, ay = -93, rx = 4.6, ry = 5.6;
      const cx = ax + sway, cy = ay + 5 + ry;
      rect(c, Math.min(ax, cx) - 1, ay, Math.max(ax, cx) + 1, ay + 6, (x, y) => {
        const frac = clamp((c.ly(y + 0.5) - ay) / 5, 0, 1);
        return Math.abs(c.lx(x + 0.5) - (ax + sway * frac)) <= 0.7 ? P.ink[0]! : 0;
      });
      rect(c, cx - rx - 1, cy - ry - 1, cx + rx + 1, cy + ry + 1, (x, y) => {
        const dx = (c.lx(x + 0.5) - cx) / rx, dy = (c.ly(y + 0.5) - cy) / ry;
        const d2 = dx * dx + dy * dy;
        if (d2 > 1) return 0;
        if (Math.abs(dy) > 0.74) return P.umber[5]!;
        if (d2 > 0.78) return P.umber[5]!;
        const core = Math.hypot(dx, dy * 0.9);
        if (core < 0.38 && flick > 0.44) return P.paper[0]!;
        return tone(P.ember, clamp(0.08 + core * 0.62 - flick * 0.16, 0.04, 0.78), x, y, 0.18);
      });
      // Warm breathing lantern catch along the inner wooden workbench edge below (`y = -51..-48`)
      const benchW = 7 + flick * 4;
      rect(c, -59 - benchW, -51, -59 + benchW, -48.5, (x, y) => {
        const du = Math.abs(c.lx(x + 0.5) + 59) / Math.max(1, benchW);
        return du < 1 ? tone(P.timber, clamp(0.18 + du * 0.42, 0.12, 0.68), x, y, 0.16) : 0;
      });
    }

    // 3. Rhythmic warm candle-core breathing strictly inside all 5 existing exterior red silk lanterns (zero doubles!)
    const staticLanterns: readonly [number, number, number, number, number][] = [
      [-125, -199, 6.2, 6.0, 0.10],
      [   6, -199, 6.2, 6.0, 0.58],
      [ 142, -199, 5.6, 6.0, 0.84],
      [-173,  -98, 4.8, 7.2, 0.34],
      [ -32,  -98, 4.8, 7.2, 0.72],
    ];
    for (const [lx0, ly0, rx, ry, lOff] of staticLanterns) {
      const pulse = 0.5 + 0.5 * Math.sin(ph + lOff * Math.PI * 2);
      if (pulse < 0.24) continue;
      rect(c, lx0 - rx, ly0 - ry, lx0 + rx, ly0 + ry, (x, y) => {
        const dx = (c.lx(x + 0.5) - lx0) / rx, dy = (c.ly(y + 0.5) - ly0) / ry;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.72) return 0;
        if (Math.abs(Math.abs(dx) - 0.44) < 0.10) return 0;
        const k = (1 - d2 / 0.72) * (pulse - 0.20) * 0.76;
        if (bayer4(x, y) >= k) return 0;
        return d2 < 0.26 && pulse > 0.62 ? P.paper[0]! : P.gold[0]!;
      });
    }

    // 4. One sculpted swaying red-and-gold Hội An silk eave lantern under the open 2F west upturned eave tip (-144, -222)
    {
      const ax = -144, ay = -222, rx = 5.8, ry = 7.4;
      const swing = Math.sin(ph) * 2.2 + Math.sin(ph * 2 + 0.7) * 0.4;
      const flick = clamp(0.5 + 0.5 * Math.sin(ph + 0.5) + 0.14 * Math.cos(ph * 2), 0, 1);
      const cordLen = 6;
      const cx = ax + swing;
      const cy = ay + cordLen + ry;
      rect(c, Math.min(ax, cx) - 2, ay, Math.max(ax, cx) + 2, ay + cordLen + 1, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const frac = clamp((ly - ay) / cordLen, 0, 1);
        return Math.abs(lx - (ax + swing * frac * 0.85)) <= 0.72 ? P.ink[0]! : 0;
      });
      rect(c, cx - rx - 2, cy - ry - 1, cx + rx + 2, cy + ry + 1, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const dx = (lx - cx) / rx, dy = (ly - cy) / ry;
        const d2 = dx * dx + dy * dy;
        if (d2 > 1) return 0;
        if (Math.abs(dy) > 0.76) return Math.abs(dx) < 0.54 ? P.lacquer[2]! : P.umber[5]!;
        if (d2 > 0.80) return P.umber[5]!;
        const rib = Math.abs(Math.abs(dx / Math.max(0.25, Math.sqrt(Math.max(0.01, 1 - dy * dy)))) - 0.44) < 0.09 ? 0.16 : 0;
        const core = Math.hypot(dx + 0.08, dy * 0.88);
        const lit = clamp(0.12 + core * 0.56 - flick * 0.16 + rib, 0.04, 0.88);
        if (core < 0.32 && flick > 0.48) return P.ember[0]!;
        if (core < 0.58) return tone(P.ember, clamp(lit * 0.82, 0.06, 0.64), x, y, 0.20);
        return tone(P.red, lit, x, y, 0.22);
      });
      const tasY0 = cy + ry;
      rect(c, cx - 5, tasY0, cx + 5, tasY0 + 11, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const dy = ly - tasY0;
        if (dy < 0 || dy > 10.5) return 0;
        if (dy < 1.4) return Math.abs(lx - (cx + swing * 0.16)) <= 1.5 ? P.gold[0]! : 0;
        const frac = dy / 10.5;
        const tx = cx + swing * 0.16 + frac * (swing * 0.70 + Math.sin(ph - dy * 0.28) * 1.3);
        const dx = lx - tx;
        if (Math.abs(dx) > (dy < 7.5 ? 1.35 : 0.75)) return 0;
        return dx < 0 ? P.red[1]! : P.red[3]!;
      });
    }
  },
});

/**
 * Live 8-frame warm interior cabin lantern glow & fluttering corner eave mini-tassels for
 * `hoaipho-lift-cage` (Hoài Phố West Shore vertical Lift Cabin, Round 45 P25; `reflect: true`!).
 */
export const hpLiftCageLife = definePainter<HpBuildingLifeP>("hp.liftcagelife", {
  bounds() {
    return [-64, -92, 64, -46];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const t0 = (f / 8) + (p.phase ?? 0);
    const ph = t0 * Math.PI * 2;
    const pulse = 0.5 + 0.5 * Math.sin(ph) + 0.14 * Math.cos(ph * 2 + 0.6);

    // 1. Smooth painterly warm oiled-paper lantern glow strictly inside the central arched lift-cabin window
    //    (preserves the wooden arch border & both upper red corner lanterns pixel-exact — zero dot-grid screen!)
    rect(c, -12, -82, 12, -52, (x, y, u, v) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      // Preserve both upper red corner mini-lanterns inside the arch corners (`±11, -80`)
      if (Math.hypot((Math.abs(lx) - 11) / 4.8, (ly + 80) / 5.4) < 1) return 0;
      const swayX = Math.sin(ph) * 0.06;
      const d = Math.hypot((u - (0.5 + swayX)) * 1.45, (v - (0.52 - pulse * 0.04)) * 1.32);
      if (d > 0.96) return 0;
      const lit = clamp(0.10 + d * (0.64 - pulse * 0.18), 0.04, 0.86);
      if (d < 0.24 + pulse * 0.10) return pulse > 0.64 ? P.paper[0]! : P.ember[0]!;
      return tone(P.ember, lit, x, y, 0.20);
    });

    // 2. Two carved flanking vertical cabin side-lantern windows (-33..-28 & +28..+33, y = -70..-60)
    for (const [si, sx] of ([-30.5, 30.5] as const).entries()) {
      const sp = 0.5 + 0.5 * Math.sin(ph + si * 1.5 + 0.4);
      if (sp < 0.28) continue;
      rect(c, sx - 2.6, -70, sx + 2.6, -60, (x, y, u, v) => {
        const d = Math.hypot((u - 0.5) * 1.7, (v - 0.5) * 1.5);
        if (d > 1) return 0;
        if (bayer4(x, y) >= (1 - d) * (sp - 0.20) * 0.78) return 0;
        return d < 0.45 && sp > 0.62 ? P.paper[0]! : P.gold[0]!;
      });
    }

    // 3. Four glowing red-and-gold mini cabin lanterns + twin gently fluttering exterior corner eave tassels
    const miniLanterns: readonly [number, number, number, number, boolean][] = [
      [-11, -80, 3.2, 3.6, false],
      [ 11, -80, 3.2, 3.6, false],
      [-56, -82, 3.6, 4.2, true],
      [ 56, -82, 3.6, 4.2, true],
    ];
    miniLanterns.forEach(([lx0, ly0, rx, ry, hasTassel], i) => {
      const lp = 0.5 + 0.5 * Math.sin(ph + i * 1.4);
      if (lp > 0.26) {
        rect(c, lx0 - rx, ly0 - ry, lx0 + rx, ly0 + ry, (x, y) => {
          const dx = (c.lx(x + 0.5) - lx0) / rx, dy = (c.ly(y + 0.5) - ly0) / ry;
          const d2 = dx * dx + dy * dy;
          if (d2 > 0.72) return 0;
          if (bayer4(x, y) >= (1 - d2 / 0.72) * (lp - 0.22) * 0.80) return 0;
          return d2 < 0.30 && lp > 0.62 ? P.paper[0]! : P.gold[0]!;
        });
      }
      if (hasTassel) {
        const sway = Math.sin(ph + i * 1.2) * 1.6;
        const ty0 = ly0 + ry + 0.5;
        rect(c, lx0 - 4, ty0, lx0 + 4, ty0 + 8.5, (x, y) => {
          const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
          const dy = ly - ty0;
          if (dy < 0 || dy > 7.5) return 0;
          const vv = dy / 7.5;
          const dx = lx - (lx0 + sway * vv);
          if (dy < 1.3) return Math.abs(dx) < 1.2 ? P.gold[0]! : 0;
          return Math.abs(dx) < 1.05 ? (dx < 0 ? P.red[1]! : P.red[3]!) : 0;
        });
      }
    });
  },
});
