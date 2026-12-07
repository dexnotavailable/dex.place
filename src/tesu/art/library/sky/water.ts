// Details on the still water that the lake shader does not draw: ripple rings that open
// slowly round anything standing in the lake (mooring posts, jetty legs, a wading Walker's
// feet, a dropped talisman). The lake itself, its mirror, shimmer, glints and haze stay the
// shader's (render/atmos.ts); its colours come from the time-of-day key (keys.ts).
//
// Drawn as a sprite on the front plane (rate 1, the play plane's depth) at the waterline,
// so it lands on top of the near water slice. Flattened ellipses: the lake is seen almost
// edge-on. The far half of a ring is a dark line (it faces away and mirrors the shore), the
// near half a light line (it mirrors the sky). Rings fade out as they open, by dither.

import { definePainter } from "../../painter.ts";
import { P } from "../../palette.ts";
import { bayer4, hash } from "../../raster.ts";

export interface RippleP {
  /** Largest ring radius across, px (level-1 of its plane). */
  rx: number;
  /** Flattening: ry = rx * flat (default 0.16). */
  flat?: number;
  /** Rings alive at once (default 3). */
  rings?: number;
  /** Frames in one cycle (default 8, played at 8 fps). */
  cycle?: number;
  frame?: number;
}

export const ripple = definePainter<RippleP>("sky.ripple", {
  bounds(p) {
    const ry = p.rx * (p.flat ?? 0.16);
    return [-p.rx - 2, -ry - 2, p.rx + 2, ry + 2];
  },
  paint(c, p) {
    const b = c.buf, d = c.d;
    const n = Math.max(1, p.rings ?? 3);
    const cycle = Math.max(2, p.cycle ?? 8);
    const f = ((p.frame ?? 0) % cycle) / cycle;
    const flat = p.flat ?? 0.16;
    for (let i = 0; i < n; i++) {
      const ph = (f + i / n) % 1;
      // rings start just outside the post and open; thin and faint by the time they are wide
      const rx = p.rx * (0.18 + 0.82 * ph);
      const ry = Math.max(1 / d, rx * flat);
      const keep = 1 - ph * ph;
      const steps = Math.max(24, Math.ceil(rx * d * 6));
      let lastX = NaN, lastY = NaN;
      for (let k = 0; k < steps; k++) {
        const a = (k / steps) * Math.PI * 2;
        const X = Math.round(c.X(Math.cos(a) * rx)), Y = Math.round(c.Y(Math.sin(a) * ry));
        if (X === lastX && Y === lastY) continue;
        lastX = X; lastY = Y;
        // gaps: a ring is never a perfect line on real water
        const seg = Math.floor((a / (Math.PI * 2)) * 13);
        const hSeg = hash(seg, i, c.seed);
        if (hSeg < 0.18) continue;
        if (bayer4(X, Y) > keep) continue;
        const far = Math.sin(a) < 0;
        const col = far
          ? (ph < 0.42 ? P.jade[6]! : P.jade[5]!)
          : (ph < 0.38 && hSeg > 0.80 ? P.ember[1]! : ph < 0.52 ? P.cloud[0]! : P.jade[0]!);
        b.set(X, Y, col);
      }
    }
  },
});

export interface GlintP {
  /** Span width & height across sunlit mirror lake surface, px. */
  w: number;
  h: number;
  /** Number of glint points in this bay (default 9). */
  count?: number;
  /** Frames in one seamless cycle (default 8). */
  cycle?: number;
  frame?: number;
}

/** Crisp 1px sunlit lake-surface shimmer glints dancing across open Kagami mirror water bays. */
export const glint = definePainter<GlintP>("sky.glint", {
  bounds(p) {
    return [-p.w / 2 - 8, -p.h / 2 - 4, p.w / 2 + 8, p.h / 2 + 4];
  },
  paint(c, p) {
    const b = c.buf;
    const n = Math.max(3, p.count ?? 9);
    const cycle = Math.max(4, p.cycle ?? 8);
    const f = ((p.frame ?? 0) % cycle + cycle) % cycle;
    const ang = (f / cycle) * Math.PI * 2;
    const hw = p.w * 0.5, hh = p.h * 0.5;
    for (let i = 0; i < n; i++) {
      // Elliptical organic distribution across the open sunlit mirror bay
      const rx = (hash(i, 11, c.seed) * 2 - 1) * hw;
      const ry = (hash(i, 23, c.seed) * 2 - 1) * hh * (1 - 0.35 * Math.abs(rx / Math.max(1, hw)));
      const ph = hash(i, 37, c.seed) * Math.PI * 2;
      const wave = Math.sin(ang + ph);
      if (wave < 0.25) continue;
      const pulse = (wave - 0.25) / 0.75; // 0..1 smooth shimmer envelope
      const driftX = Math.cos(ang + ph * 0.7) * 2.2;
      const halfLen = 1 + Math.round(pulse * (2.5 + hash(i, 41, c.seed) * 3.5));
      const cx = Math.round(c.X(rx + driftX));
      const cy = Math.round(c.Y(ry));
      for (let dx = -halfLen; dx <= halfLen; dx++) {
        const edge = Math.abs(dx) / Math.max(1, halfLen);
        const col = edge < 0.35 && pulse > 0.65
          ? (i % 4 === 0 ? P.ember[0]! : P.cloud[0]!)
          : edge < 0.7 ? P.cloud[1]! : P.jade[0]!;
        b.set(cx + dx, cy, col);
      }
      // Subtle 3px sunlit diamond cross-sparkle on peak gleam
      if (pulse > 0.76 && (i % 3 === 0)) {
        b.set(cx, cy - 1, P.cloud[0]!);
        b.set(cx, cy + 1, P.cloud[1]!);
      }
    }
  },
});
