// The hall's moving light: hanging lanterns that sway on their long cords and flicker, the
// skylight's shaft that breathes slowly, and the dust turning in it. All sprites (authored
// frames); see the manifest for planes, rates and reduced motion.
//
// Timing (art bible 6): a lantern on a 3-5 m cord swings with a 4 s period, about a pixel and
// a half at the lantern (12 frames at 3 fps), its flame flickering irregularly frame to frame;
// the shaft breathes over 8 s (8 frames at 1 fps); the dust drifts down and to the right and
// turns, 16 frames at 4 fps, looping.

import { definePainter, type PaintCtx } from "../../painter.ts";
import { P } from "../../palette.ts";
import { M, SCREEN, clamp, hash, keep, lathe, poly, rect, tn, vnoise, type Ramp } from "./kit.ts";
import { cashCoin, cloudScroll, crossedBlades } from "./signs.ts";

// ---------------------------------------------------------------------------
// Hanging lanterns
// ---------------------------------------------------------------------------
export interface LanternP {
  kind: "round" | "tall" | "palace" | "drum";
  /** Size (1 = the play plane's standard lantern, about 0.4 H across). */
  s: number;
  /** Cord length from the hook (the anchor, up out of the frame) to the lantern's cap, px. */
  cord: number;
  /** Phase offset (0..1) so neighbours never swing together; how lit (0..1). */
  phase?: number;
  lit?: number;
  frame?: number;
}

const FRAMES = 12;

function dims(p: LanternP): { w: number; h: number } {
  const s = p.s;
  switch (p.kind) {
    case "round": return { w: 19 * s, h: 21 * s };
    case "tall": return { w: 14 * s, h: 30 * s };
    case "palace": return { w: 18 * s, h: 26 * s };
    default: return { w: 25 * s, h: 20 * s };
  }
}

export const lantern = definePainter<LanternP>("hall.lantern", {
  bounds(p) {
    const d = dims(p);
    const halo = d.w * 1.6;
    return [-halo - 4, 0, halo + 4, p.cord + d.h * 2 + 22 * p.s + halo * 0.6];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % FRAMES;
    const ph = p.phase ?? 0;
    const d = dims(p);
    const lit = p.lit ?? 1;
    // the swing: a readable gentle pendulum on the cord + lively warm candle flicker
    const ang = Math.sin(((f / FRAMES) + ph) * Math.PI * 2);
    const sway = Math.round(ang * 2.8 * Math.min(1.5, p.cord / 300 + 0.65));
    const flick = 0.80 + 0.20 * hash(f, 7, Math.floor(ph * 997));
    const cx = sway, top = p.cord;
    // the cord: from the hook, leaning with the swing; the last ~14 px above the cap catch warm amber light from
    // the lantern itself (round 5, W2-a: lights the cord and cap instead of a wall "flame" bullet)
    const n = Math.ceil(p.cord * c.d);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const lx = cx * t, ly = top * t;
      const X = Math.round(c.X(lx)), Y = Math.round(c.Y(ly));
      const dist = top - ly;
      const col = dist < 4 && lit > 0.3 ? P.gold[2]! : dist < 10 && lit > 0.3 ? P.ember[4]! : dist < 16 && lit > 0.3 ? P.umber[1]! : P.umber[4]!;
      c.buf.set(X, Y, col);
    }
    // (hall loop round 1) no dithered halo: the lantern's light is painted where it lands, on the
    // walls, things and floor round it (hall-light.ts); the lantern itself is the hot shape
    body(c, p, cx, top, d, lit * flick, ang);
  },
});

function body(c: PaintCtx, p: LanternP, cx: number, top: number, d: { w: number; h: number }, glow: number, ang = 0): void {
  const s = p.s;
  const capH = Math.max(2, 3 * s);
  const red: Ramp = [P.ember[1]!, P.ember[2]!, P.red[1]!, P.red[2]!, P.red[3]!, P.red[4]!, P.umber[2]!];
  // the body's light: bright core, darker toward the rim (it is lit from inside)
  const core = (u: number, v: number): number => clamp(1 - (u * u * 0.8 + (v - 0.05) * (v - 0.05) * 0.6) - (1 - glow) * 0.5, 0, 1);
  // top cap and hook: warm underside catches the lantern's own glow (round 5, W2-a)
  rect(c, cx - 1, top - 1, cx + 1, top + capH, (X, Y, _lx, ly) => tn(M.gold, ly > top + capH * 0.45 ? 0.22 : 0.45, X, Y, 0));
  if (p.kind === "round" || p.kind === "drum") {
    const ry = d.h / 2, rx = d.w / 2;
    const cy = top + capH + ry;
    rect(c, cx - rx * 0.55, top + capH * 0.4, cx + rx * 0.55, top + capH * 1.3, (X, Y, lx, ly) => tn(M.gold, ly > top + capH * 0.9 ? 0.14 : (lx - cx) / rx > 0.2 ? 0.45 : 0.22, X, Y, 0));
    lathe(c, cx, cy - ry, cy + ry, (ly) => {
      const t = (ly - cy) / ry;
      return rx * Math.sqrt(Math.max(0, 1 - t * t * (p.kind === "drum" ? 0.55 : 0.95)));
    }, (X, Y, u, _lx, ly) => {
      const v = (ly - cy) / ry;
      const rib = p.kind === "round" && Math.abs(((Math.asin(clamp(u, -1, 1)) / Math.PI) * 8 + 8) % 1 - 0.5) > 0.42;
      const b = core(u, v) - (rib ? 0.18 : 0);
      if (p.kind === "drum") {
        const band = Math.abs(v) > 0.72;
        if (band) return tn(M.verm, clamp(0.55 - b * 0.4, 0, 1), X, Y, 0.3);
        return tn(SCREEN, clamp(0.95 - b * 1.05, 0, 1), X, Y, 0.5);
      }
      return tn(red, clamp(1 - b * 1.05, 0, 1), X, Y, 0.5);
    });
    rect(c, cx - rx * 0.5, cy + ry - 1, cx + rx * 0.5, cy + ry + capH, (X, Y, lx) => tn(M.gold, (lx - cx) / rx > 0.2 ? 0.6 : 0.3, X, Y, 0));
    tassel(c, cx, cy + ry + capH, 12 * s, s, ang);
  } else if (p.kind === "tall") {
    const rx = d.w / 2, y0 = top + capH, y1 = y0 + d.h;
    rect(c, cx - rx - 1, y0 - 1, cx + rx + 1, y0 + capH, (X, Y, lx) => tn(M.gold, (lx - cx) / rx > 0.3 ? 0.6 : 0.3, X, Y, 0));
    lathe(c, cx, y0 + capH, y1, () => rx, (X, Y, u, lx, ly) => {
      const v = ((ly - y0) / d.h) * 2 - 1;
      const branch = Math.abs((lx - cx) - Math.sin(ly * 0.3) * rx * 0.5) < 0.8 && v > -0.2 && v < 0.7 && Math.abs(u) < 0.7;
      const b = core(u, v * 0.7);
      if (branch) return tn(M.wood, 0.55, X, Y, 0);
      return tn(SCREEN, clamp(0.95 - b * 1.0, 0, 1), X, Y, 0.5);
    });
    rect(c, cx - rx - 1, y1, cx + rx + 1, y1 + capH, (X, Y, lx) => tn(M.gold, (lx - cx) / rx > 0.3 ? 0.6 : 0.3, X, Y, 0));
    tassel(c, cx, y1 + capH, 13 * s, s, ang);
  } else {
    // the palace lantern: a lacquer frame, six paper panels (two seen), red corner ribs, tassels
    const rx = d.w / 2, y0 = top + capH + 2 * s, y1 = y0 + d.h * 0.78;
    // a little roof cap, its lower eaves catching warm light from the paper core below
    for (let i = 0; i < Math.ceil(4 * s); i++) {
      const w = rx * (0.55 + i / (4 * s) * 0.6);
      const low = i >= Math.ceil(4 * s) - 1;
      rect(c, cx - w, top + capH + i - 2 * s, cx + w, top + capH + i + 1 - 2 * s, (X, Y, lx) => low ? tn(M.gold, Math.abs(lx - cx) / w < 0.7 ? 0.28 : 0.48, X, Y, 0) : tn(M.lacq, (lx - cx) / w > 0.3 ? 0.65 : 0.38, X, Y, 0));
    }
    rect(c, cx - rx, y0, cx + rx, y1, (X, Y, lx, ly) => {
      const u = (lx - cx) / rx, v = ((ly - y0) / (y1 - y0)) * 2 - 1;
      const post = Math.abs(u) > 0.86 || Math.abs(u) < 0.07;
      if (post) return tn(M.verm, Math.abs(u) > 0.86 ? 0.55 : 0.4, X, Y, 0.3);
      if (Math.abs(v) > 0.86) return tn(M.lacq, 0.5, X, Y, 0.3);
      const b = core(u * 0.8, v * 0.6);
      const paint = Math.hypot((Math.abs(u) - 0.47) * 3, v * 1.6) < 0.5 && hash(Math.floor(lx), Math.floor(ly), 3) > 0.3;
      if (paint) return tn(red, clamp(0.85 - b * 0.6, 0, 1), X, Y, 0.4);
      return tn(SCREEN, clamp(0.92 - b * 1.0, 0, 1), X, Y, 0.5);
    });
    // the base skirt and three tassels
    rect(c, cx - rx * 0.8, y1, cx + rx * 0.8, y1 + 2.5 * s, (X, Y, lx) => tn(M.gold, (lx - cx) / rx > 0.2 ? 0.6 : 0.3, X, Y, 0));
    for (const t of [-0.85, 0, 0.85]) tassel(c, cx + t * rx, y1 + 2.5 * s, (t === 0 ? 13 : 9) * s, s * (t === 0 ? 1 : 0.7), ang);
  }
}

function tassel(c: PaintCtx, x: number, y: number, len: number, s: number, ang = 0): void {
  const tip = ang * 2.2 * s;
  rect(c, x - 1.5, y, x + 1.5 + Math.abs(tip), y + len * 0.35, (X, Y, lx, ly) => {
    const t = clamp((ly - y) / Math.max(1, len), 0, 1);
    return Math.abs(lx - (x + tip * t)) <= 0.65 ? tn(M.verm, 0.4, X, Y, 0) : 0;
  });
  const kx = x + tip * 0.35;
  rect(c, kx - 1.2 * s, y + len * 0.35, kx + 1.2 * s, y + len * 0.45, (X, Y) => tn(M.gold, 0.4, X, Y, 0));
  rect(c, x - 2 * s - Math.abs(tip), y + len * 0.45, x + 2 * s + Math.abs(tip), y + len, (X, Y, lx, ly) => {
    const t = clamp((ly - y) / Math.max(1, len), 0, 1);
    const sx = x + tip * t;
    if (Math.abs(lx - sx) > 1.4 * s) return 0;
    return tn(M.verm, (lx - sx) / (1.4 * s) > 0.2 ? 0.6 : 0.4, X, Y, 0.3);
  });
}

// ---------------------------------------------------------------------------
// The skylight's shaft
// ---------------------------------------------------------------------------
export interface ShaftP {
  /** The shaft's foot is the anchor (on the floor); its top is `h` px up and `lean` px to the left. */
  h: number;
  lean: number;
  /** Width at the foot and at the top (px). */
  w: number;
  wTop: number;
  /** Bands it passes behind (local y from the foot, negative: [top, bottom]) where nothing is drawn. */
  gaps?: [number, number][];
  /** (round 2) Drawn only above this local y: below it the play plane fills the shaft's path (the gate's
   *  bay) and the room's light lifts it in the shaft's body (hall-light.ts). */
  from?: number;
  /** (round 2) Boxes on the play plane in the shaft's path [x0, y0, x1, y1] (local): lifted there too, so
   *  nothing is drawn over them (the art's display screens upstairs). */
  skip?: [number, number, number, number][];
  frame?: number;
}

export const shaft = definePainter<ShaftP>("hall.shaft", {
  bounds(p) {
    return [-p.lean - p.wTop * 1.9, -p.h, p.w * 1.9, 2];
  },
  paint(c, p) {
    // (hall loop round 2, W2-4: the 1 px streaks read as rain) where the shaft crosses open air in front
    // of the far wall (upstairs, between the art's screens) its light is a few long, wide, faint rays
    // slanting down from the well, each fading out at its own length, their edges wandering slowly; they
    // breathe a px wider and narrower over the loop. Everywhere the play plane lies behind it, the room's
    // light lifts what is there in the shaft's whole body instead (hall-light.ts), so nothing is drawn.
    const f = p.frame ?? 0;
    const breathe = Math.sin((f / 8) * Math.PI * 2);
    const from = p.from ?? 0;
    // (round 2, second pass: three hard rays read as ropes from across the hall; an ordered dot screen reads as
    // a grid) a soft body of lit air: the dust in the light, one dim colour a step above the far wall's dusk,
    // scattered (no grid, no rows) at a density highest in the core near the well and falling off across the
    // shaft and down it, so the wall behind shows through it; three long wide rays a little denser; motes a
    // second step lighter here and there in the core. The scatter drifts a px over the loop (the air moving).
    const RAYS: [number, number, number][] = [[-0.45, 0.24, 0.42], [0.05, 0.32, 0.55], [0.48, 0.2, 0.3]];
    const drift = Math.floor(f / 2);
    rect(c, -p.lean - p.wTop * 1.9, -p.h, p.w * 1.9, Math.min(0, from), (X, Y, lx, ly) => {
      if (p.gaps && p.gaps.some((g) => ly > g[0] && ly < g[1])) return 0;
      if (p.skip && p.skip.some((b) => lx > b[0] && lx < b[2] && ly > b[1] && ly < b[3])) return 0;
      const t = -ly / p.h; // 0 at the foot .. 1 at the top
      const axis = -p.lean * t;
      const half = (p.w * (1 - t) + p.wTop * t) / 2;
      const off = (lx - axis) / half;
      const edge = 1.15 + (vnoise(ly * 0.01, 3, 41) - 0.5) * 0.3;
      if (Math.abs(off) > edge) return 0;
      // soft both sides: the density eases out over the outer third (no ruled edge)
      const across = clamp((edge - Math.abs(off)) / (edge * 0.55), 0, 1) ** 1.6;
      const down = clamp((t - 0.12) / 0.88, 0, 1);
      // (integration, round 2: light motes scattered over the dark upper wall read as glitter, a column of static or a
      // starry strip, never as light, at any density) over the far wall the shaft is only a thin haze of dust in the
      // light: a few motes one step over the wall (dusk 2), the next step (dusk 1) in the core, thickest just under the
      // well and thinning to almost nothing as it falls; the beam itself is carried by what it lights on the play plane
      // (the tie beam, the rail, the posts, the bay wall below, the landing on the floor: hall-light.ts)
      let k = across * (0.02 + 0.13 * down * down);
      for (const [ru, rw, end] of RAYS) {
        if (t <= end) continue;
        const e = Math.abs(off - ru - (vnoise(ly * 0.008, ru * 7, 43) - 0.5) * 0.14) / rw;
        if (e < 1) k += 0.04 * (1 - e * e) * clamp((t - end) / 0.3, 0, 1) * across;
      }
      k = clamp(k + breathe * 0.006, 0, 0.2);
      // a scatter, not a screen: each px its own chance, the motes clumped a little by a fine noise
      const r = hash(X + drift, Y - drift * 3, 47) * 0.7 + vnoise(X * 0.35, Y * 0.35, 49) * 0.3;
      if (r > k) return 0;
      return r < k * 0.35 && k > 0.1 ? P.dusk[1]! : P.dusk[2]!;
    });
  },
});

// ---------------------------------------------------------------------------
// Dust in the shaft
// ---------------------------------------------------------------------------
export interface DustP {
  h: number;
  lean: number;
  w: number;
  n: number;
  /** Optional vertical span (local y, negative up from foot) for grand upper skylight dust shafts (Milestone Round 50 P30). */
  yTop?: number;
  yBot?: number;
  /** Optional occluded horizontal bands [top, bottom] (e.g. gallery fascia) where no motes draw. */
  gaps?: [number, number][];
  /** Optional play-plane boxes [x0, y0, x1, y1] (e.g. 2F art display screens) kept 100% clear of specks. */
  skip?: [number, number, number, number][];
  /** Graceful 8-frame diagonal golden sunlit skylight-shaft mode (zero muddy wash, smooth twinkle fade). */
  skylight?: boolean;
  frame?: number;
}

const DUST_FRAMES = 16;

export const dust = definePainter<DustP>("hall.dust", {
  bounds(p) {
    const y0 = p.yTop ?? -p.h;
    const y1 = p.yBot ?? 4;
    const tTop = clamp(-y0 / Math.max(1, p.h), 0, 1);
    const tBot = clamp(-y1 / Math.max(1, p.h), 0, 1);
    const xL = Math.min(-p.lean * tTop, -p.lean * tBot) - p.w * 0.8 - 8;
    const xR = Math.max(-p.lean * tTop, -p.lean * tBot) + p.w * 0.8 + 8;
    return [xL, y0 - 8, xR, y1 + 8];
  },
  paint(c, p) {
    if (p.skylight) {
      // Grand Milestone Round 50 P30: delicate diagonal golden sunlit dust specks drifting lazily down the
      // Hall of Works central skylight shaft from 3F through 2F toward the 1F reception hall (0 muddy wash!)
      const f = (p.frame ?? 0) % 8;
      const tt = f / 8;
      const yTop = p.yTop ?? -p.h * 0.8;
      const yBot = p.yBot ?? -p.h * 0.14;
      const span = Math.max(40, yBot - yTop);
      const slopeX = p.lean / Math.max(1, p.h);
      const rays: readonly number[] = [-0.42, 0.04, 0.44];

      for (let i = 0; i < p.n; i++) {
        const phase = (tt + hash(i, 1, c.seed)) % 1;
        const vis = Math.sin(phase * Math.PI);
        if (vis < 0.22) continue;

        // Evenly stratify motes down the shaft height so 3F, 2F & upper-1F all breathe harmoniously
        const yFrac = (i + 0.5 + (hash(i, 3, c.seed) - 0.5) * 0.65) / Math.max(1, p.n);
        const baseY = yTop + clamp(yFrac, 0.02, 0.98) * span;
        // Lazy diagonal downward-right drift along the shaft + soft air-current curl (seamless fade wrap!)
        const driftY = (phase - 0.5) * 26;
        const ly = baseY + driftY;
        if (ly < yTop - 4 || ly > yBot + 4) continue;
        if (p.gaps && p.gaps.some((g) => ly > g[0] && ly < g[1])) continue;

        const t = clamp(-ly / Math.max(1, p.h), 0, 1);
        const axis = -p.lean * t;
        const half = (p.w * (1 - 0.15 * t)) * 0.5;
        // Gently cluster ~60% of specks near the 3 natural skylight ray axes for authentic diagonal shaft depth
        const rPick = rays[i % rays.length]!;
        const xSpread = i % 5 < 3
          ? rPick + (hash(i, 2, c.seed) - 0.5) * 0.34
          : (hash(i, 2, c.seed) * 2 - 1) * 0.88;
        const lx = axis + xSpread * half + driftY * slopeX + Math.sin(phase * Math.PI * 2 + i * 1.7) * 3.8;
        if (p.skip && p.skip.some((b) => lx > b[0] - 4 && lx < b[2] + 4 && ly > b[1] - 4 && ly < b[3] + 4)) continue;

        const X = Math.round(c.X(lx)), Y = Math.round(c.Y(ly));
        const col = vis > 0.80 ? P.paper[0]! : vis > 0.48 ? P.gold[0]! : P.ember[1]!;
        c.buf.set(X, Y, col);
        // Select warm golden peak motes get a delicate 1px sunlit shimmer tail aligned with the diagonal shaft
        if (vis > 0.72 && hash(i, 6, c.seed) > 0.52 && c.d >= 1) {
          c.buf.set(X, Y - 1, P.gold[0]!);
          if (vis > 0.88 && hash(i, 7, c.seed) > 0.60) c.buf.set(X + 1, Y + 1, P.ember[0]!);
        }
      }
      return;
    }

    const f = (p.frame ?? 0) % DUST_FRAMES;
    const tt = f / DUST_FRAMES;
    for (let i = 0; i < p.n; i++) {
      // each mote loops on its own small orbit, drifting down and right in the light
      const t0 = hash(i, 1, c.seed), x0 = hash(i, 2, c.seed) * 2 - 1, y0 = hash(i, 3, c.seed);
      const ph = (tt + t0) * Math.PI * 2;
      const ly = -p.h * (0.08 + 0.85 * y0) + Math.sin(ph) * 9;
      const t = -ly / p.h;
      const axis = -p.lean * t;
      const half = p.w * (1 - 0.15 * t) / 2;
      const lx = axis + x0 * half * 0.85 + Math.cos(ph * (hash(i, 4, c.seed) > 0.5 ? 1 : -1)) * 6;
      const tw = Math.sin(ph * 2 + i) > -0.3;
      if (!tw) continue;
      const X = Math.round(c.X(lx)), Y = Math.round(c.Y(ly));
      c.buf.set(X, Y, hash(i, 5, c.seed) > 0.4 ? P.ember[0]! : P.paper[1]!);
      if (hash(i, 6, c.seed) > 0.85 && c.d >= 1) c.buf.set(X + 1, Y, P.ember[1]!);
    }
  },
});

// ---------------------------------------------------------------------------
// A paper crane taking off from the Crane Desk: it lifts, finds the shaft and rises up it out
// of the frame toward the skylight, then the desk is quiet a while (frames 0-23 the flight at
// 8 fps, 24-63 empty: an 8 s loop). Wings beat every other frame, slower as it climbs.
// ---------------------------------------------------------------------------
export interface CraneFlightP {
  /** The rise (px) and the drift left along the shaft (px) over the flight. */
  rise: number;
  drift: number;
  frame?: number;
}

export const CRANE_FRAMES = 64;

export const craneFlight = definePainter<CraneFlightP>("hall.craneflight", {
  bounds(p) {
    return [-p.drift - 24, -p.rise - 24, 40, 6];
  },
  paint(c, p) {
    const f = p.frame ?? 0;
    if (f >= 24) return;
    const t = f / 23;
    // ease out of the desk, then a steady climb with a slow sideways weave
    const e = t < 0.25 ? (t / 0.25) ** 2 * 0.12 : 0.12 + (t - 0.25) / 0.75 * 0.88;
    const x = -p.drift * e + Math.sin(t * Math.PI * 3) * 6 * t;
    const y = -p.rise * e - 4;
    const up = f % 2 === 0;
    const s = 1;
    const body = [x - 6 * s, y, x + 7 * s, y - 2 * s, x + 9 * s, y - 5 * s, x + 4 * s, y - 1 * s, x - 2 * s, y + 1 * s];
    poly(c, body, (X, Y) => tn(M.paper, 0.05, X, Y, 0));
    const wing = up
      ? [x - 2 * s, y - 1 * s, x + 2 * s, y - 1 * s, x - 1 * s, y - 10 * s]
      : [x - 2 * s, y, x + 2 * s, y, x + 1 * s, y + 7 * s];
    poly(c, wing, (X, Y) => tn(M.paper, up ? 0.2 : 0.4, X, Y, 0));
  },
});

// ---------------------------------------------------------------------------
// Incense smoke: a thread rising from a censer, wavering, widening and breaking up as it
// climbs (16 frames at 4 fps, looping)
// ---------------------------------------------------------------------------
export interface SmokeP {
  h: number;
  frame?: number;
}

export const smoke = definePainter<SmokeP>("hall.smoke", {
  bounds(p) {
    return [-30, -p.h, 30, 2];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 16;
    const ph = (f / 16) * Math.PI * 2;
    // Soft whisper-thin incense wisp tinted to the warm dusk hall haze (ZERO bright white dot columns!)
    for (let ly = 0; ly > -p.h; ly -= 1 / c.d) {
      const t = -ly / p.h;
      const x = Math.sin(t * 6.5 - ph) * 3.5 * t + Math.sin(t * 2.8 - ph * 0.5) * 5 * t * t;
      const w = 0.6 + t * 2.8;
      const a = (t < 0.35 ? 0.34 : 0.34 * (1 - (t - 0.35) / 0.65)) * (0.65 + 0.35 * Math.sin(t * 11 - ph * 2));
      for (let dx = -w; dx <= w; dx += 1 / c.d) {
        const X = Math.round(c.X(x + dx)), Y = Math.round(c.Y(ly));
        const edge = 1 - Math.abs(dx) / (w + 0.01);
        if (keep(X, Y, a * edge)) c.buf.set(X, Y, t < 0.35 ? P.mauve[1]! : P.dusk[2]!);
      }
    }
  },
});

// ---------------------------------------------------------------------------
// 2F Long Gallery museum picture-lamp shimmer (Round 27 P7): soft breathing warm brass-hood glow
// & subtle drifting sunlit motes directly beneath each framed artwork's picture lamp!
// ---------------------------------------------------------------------------
export interface PicLampP {
  /** Artwork width & height (matching art-* / hall.frame); anchor at bottom center of frame. */
  w: number;
  h: number;
  phase?: number;
  frame?: number;
}

export const picLamp = definePainter<PicLampP>("hall.piclamp", {
  bounds(p) {
    const hw = Math.max(Math.min(31, p.w * 0.22) + 22, p.w / 2 + 12);
    const hy = -p.h - 10 - 19.2;
    return [-hw, hy - 3, hw, 12];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const ph = ((f / 8) + (p.phase ?? 0)) * Math.PI * 2;
    const hw = Math.min(30.72, p.w * 0.22);
    const y0 = -p.h - 10;
    const hy = y0 - 19.2;
    // Gentle warm filament breathing & subtle gliding brass specular
    const pulse = 0.5 + 0.5 * Math.sin(ph) + 0.14 * Math.cos(ph * 2 + 0.7);
    const glintX = Math.sin(ph) * hw * 0.36;

    // 1. Live polished brass hood glint & breathing warm bulb filament mouth (zero noisy wall scatter!)
    rect(c, -hw, hy - 1, hw, hy + 6, (X, Y, lx, ly) => {
      const u = lx / Math.max(1, hw);
      const hoodHalf = 1 - Math.max(0, hy + 4 - ly) * 0.04;
      if (ly <= hy + 4) {
        if (Math.abs(u) > hoodHalf) return 0;
        if (ly > hy + 2.4) {
          // Glowing bulb filament slit: warm cream-gold core pulsing smoothly outward
          const core = Math.abs(u) < 0.34 + pulse * 0.26;
          return core ? (pulse > 0.55 ? P.paper[0]! : P.ember[0]!) : (Math.abs(u) < 0.82 ? P.ember[1]! : P.gold[2]!);
        }
        // Subtle breathing specular gleam gliding across curved brass hood top
        const dGlint = Math.abs(lx - glintX);
        if (ly < hy + 1.2 && dGlint < 4.5 + pulse * 2.5) {
          return dGlint < 2.2 ? P.gold[0]! : P.gold[1]!;
        }
        return 0;
      }
      // Tight 2px warm amber under-rim glow directly beneath the bulb mouth (clean smooth taper)
      const dy = ly - (hy + 4);
      const halfRim = hw * (0.72 + pulse * 0.14 - dy * 0.14);
      if (Math.abs(lx) > halfRim) return 0;
      return dy < 1.1 ? (Math.abs(lx) < halfRim * 0.55 ? P.ember[1]! : P.gold[2]!) : (Math.abs(lx) < halfRim * 0.6 && ((X + Y + f) & 1) === 0 ? P.gold[3]! : 0);
    });

    // 2. Warm museum specular catch breathing along the golden top frame bead directly under the lamp
    const catchW = hw * (1.05 + pulse * 0.38);
    rect(c, -catchW, y0 + 1.4, catchW, y0 + 3.4, (X, Y, lx) => {
      const u = Math.abs(lx) / Math.max(1, catchW);
      if (u > 1) return 0;
      if (u < 0.38 + pulse * 0.16) return pulse > 0.52 ? P.gold[0]! : P.gold[1]!;
      if (u < 0.78) return P.gold[1]!;
      return ((X + Y) & 1) === 0 ? P.gold[2]! : 0;
    });

    // 3. Two delicate warm gold motes drifting lazily in the gap between brass hood and frame top
    for (let i = 0; i < 2; i++) {
      const mPh = ph + i * 3.14;
      const mx = Math.sin(mPh + i * 0.8) * (hw * 0.52);
      const my = hy + 7.5 + ((f * 1.4 + i * 4.5) % 9.5);
      c.buf.set(Math.round(c.X(mx)), Math.round(c.Y(my)), i === 0 ? P.gold[1]! : P.ember[1]!);
    }

    // 4. Hall 2F gallery gilded-frame specular catchlight shimmer (Round 47 P27):
    //    Glides smoothly along the lit inner bottom gold fillet lip & beveled outer gold corners
    //    (strictly outside the artwork canvas `(-p.w/2 .. +p.w/2, -p.h .. 0)` -> zero clutter!)
    const x0 = -p.w / 2 - 10, x1 = p.w / 2 + 10, y1 = 10;
    const lipSpan = Math.max(12, p.w * 0.38);
    const lipGx = Math.sin(ph - 0.65) * lipSpan;
    rect(c, lipGx - 14, 0.5, lipGx + 14, 2.5, (X, Y, lx) => {
      if (lx < -p.w / 2 - 2 || lx > p.w / 2 + 2) return 0;
      const d = Math.abs(lx - lipGx);
      if (d < 3.2 && pulse > 0.45) return P.paper[0]!;
      if (d < 8.5) return P.gold[0]!;
      return d < 13.5 && ((X + Y) & 1) === 0 ? P.gold[1]! : 0;
    });
    // Subtle slow specular glint alternating across top-left & bottom-right outer gold corner beads
    const corners: readonly [number, number, number][] = [
      [x0 + 2.5, y0 + 2.5, 0.0],
      [x1 - 2.5, y0 + 2.5, 1.57],
      [x1 - 2.5, y1 - 2.5, 3.14],
      [x0 + 2.5, y1 - 2.5, 4.71],
    ];
    for (const [cx, cy, cOff] of corners) {
      const cp = 0.5 + 0.5 * Math.sin(ph + cOff);
      if (cp < 0.68) continue;
      const px = Math.round(c.X(cx)), py = Math.round(c.Y(cy));
      c.buf.set(px, py, cp > 0.88 ? P.paper[0]! : P.gold[0]!);
      c.buf.set(px - 1, py, P.gold[1]!);
      c.buf.set(px + 1, py, P.gold[1]!);
      if (cp > 0.84) {
        c.buf.set(px, py - 1, P.gold[1]!);
        c.buf.set(px, py + 1, P.gold[1]!);
      }
    }
  },
});

// ---------------------------------------------------------------------------
// Hall East living candlelight (Round 29 P9): warm breathing candle cores, gentle brass/paper
// specular shimmer & rising ember motes for the Reading Nook standing floor lamp & Crane Desk lamp!
// ---------------------------------------------------------------------------
export interface LampGlowP {
  kind: "stand" | "table" | "lantern" | "desk";
  /** For "stand": matches hall.lamp { w, h }; for "table"/"desk": anchor is (lampX, deskTop); for "lantern": { w: rx, h: ry } centered on lantern. */
  w?: number;
  h?: number;
  phase?: number;
  frame?: number;
}

export const lampGlow = definePainter<LampGlowP>("hall.lampglow", {
  bounds(p) {
    if (p.kind === "stand") {
      const W = p.w ?? 25, Ht = p.h ?? 125;
      return [-W * 0.9, -Ht - 30, W * 0.9, -Ht + W * 1.5 + 4];
    }
    if (p.kind === "lantern") {
      const rx = p.w ?? 8, ry = p.h ?? 9;
      return [-rx - 4, -ry - 6, rx + 4, ry + 6];
    }
    if (p.kind === "desk") {
      return [-16, -54, 16, 4];
    }
    return [-20, -40, 20, 4];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const ph = ((f / 8) + (p.phase ?? 0)) * Math.PI * 2;
    const flick = 0.5 + 0.5 * Math.sin(ph) + 0.18 * Math.cos(ph * 2 + 1.1);
    const sway = Math.sin(ph) * 0.06;

    if (p.kind === "stand") {
      const W = p.w ?? 25, Ht = p.h ?? 125;
      const s0 = -Ht, s1 = -Ht + W * 1.5;
      // 1. Live flickering candle heart strictly inside the oiled-paper panes (preserving dark frame & lattice!)
      rect(c, -W / 2, s0, W / 2, s1, (X, Y, lx, ly) => {
        const u = lx / W + 0.5, v = (ly - s0) / (s1 - s0);
        if (u < 0.1 || u > 0.9 || v < 0.08 || v > 0.92) return 0;
        const lat = Math.abs(u - 0.5) < 0.05 || Math.abs(v - 0.5) < 0.04 || (Math.abs(Math.abs(u - 0.5) - 0.22) < 0.04 && Math.abs(v - 0.5) < 0.22);
        if (lat) return 0;
        const dCore = Math.hypot((u - (0.5 + sway)) * 1.05, (v - (0.56 - flick * 0.04)) * 1.1);
        if (dCore < 0.18 + flick * 0.08) return P.paper[0]!;
        return tn(SCREEN, clamp(0.02 + dCore * (0.98 - flick * 0.24), 0, 1), X, Y, 0.42);
      });
      // 2. Warm breathing amber catch along the underside of the lacquer cap lip
      const lipW = W * (0.28 + flick * 0.14);
      rect(c, -lipW, s0 - 1, lipW, s0 + 0.8, (X, Y, lx) => (Math.abs(lx) < lipW * 0.55 ? P.gold[1]! : tn(M.gold, 0.35, X, Y, 0)));
      // 3. Three delicate rising warm ember/gold dust wisps drifting quietly above the standing lamp
      for (let i = 0; i < 3; i++) {
        const t = ((f / 8) + i * 0.33) % 1;
        const mx = Math.sin(ph + i * 2.3 + t * 4.2) * (5 + t * 5);
        const my = s0 - 5 - t * 22;
        if (t > 0.86 && ((f + i) & 1) === 0) continue;
        c.buf.set(Math.round(c.X(mx)), Math.round(c.Y(my)), t < 0.35 ? P.ember[0]! : t < 0.72 ? P.gold[1]! : P.ember[2]!);
      }
      return;
    }

    if (p.kind === "lantern") {
      // Compact live flickering candle heart for Hall 1F service lanterns (Offering Box & Hanko Signboard, Round 31 P11)
      const rx = p.w ?? 8, ry = p.h ?? 9;
      rect(c, -rx, -ry, rx, ry, (X, Y, lx, ly) => {
        const u = lx / Math.max(1, rx), v = ly / Math.max(1, ry);
        if (Math.abs(v) > 0.78 || Math.abs(u) > 0.78) return 0;
        // preserve vertical red ribs
        if (Math.abs(Math.abs(u) - 0.45) < 0.11 || Math.abs(v) < 0.09) return 0;
        const dCore = Math.hypot((u - sway * 1.4) * 1.05, (v - (0.08 - flick * 0.06)) * 1.1);
        if (dCore > 0.88) return 0;
        if (dCore < 0.28 + flick * 0.12) return P.paper[0]!;
        return tn(SCREEN, clamp(0.04 + dCore * (0.76 - flick * 0.22), 0, 0.92), X, Y, 0.32);
      });
      // single tiny golden ember mote drifting gently above the lantern cap
      const t = (f / 8 + (p.phase ?? 0)) % 1;
      c.buf.set(Math.round(c.X(Math.sin(ph) * 2.5)), Math.round(c.Y(-ry - 2 - t * 4)), t < 0.5 ? P.ember[0]! : P.gold[1]!);
      return;
    }

    if (p.kind === "desk") {
      // Hanko's 1F reception desk lamp (Round 42 P22): warm breathing candlelight strictly inside both oiled-paper
      // panels (preserving the dark lacquer frame & center wooden muntin pixel-exact!) + warm desk surface catch.
      const sh0 = -0.38 * 96, sh1 = -7;
      rect(c, -8, sh0, 8, sh1, (X, Y, lx, ly) => {
        const u = (lx + 8) / 16, v = (ly - sh0) / (sh1 - sh0);
        if (u < 0.11 || u > 0.89 || v < 0.11 || v > 0.89 || Math.abs(u - 0.5) < 0.065) return 0;
        const dCore = Math.hypot((u - (0.5 + sway * 1.3)) * 1.05, (v - (0.53 - flick * 0.05)) * 1.15);
        if (dCore < 0.24 + flick * 0.10) return P.paper[0]!;
        return tn(SCREEN, clamp(0.03 + dCore * (0.76 - flick * 0.22), 0, 0.94), X, Y, 0.28);
      });
      // Soft golden candlelight catch breathing on the counter directly under the lamp base
      const matW = 9 + flick * 4.5;
      rect(c, -matW, -1.8, matW, 0.2, (X, Y, lx) => {
        const u = Math.abs(lx) / Math.max(1, matW);
        if (u > 1) return 0;
        if (u < 0.42) return flick > 0.52 ? P.paper[0]! : P.gold[0]!;
        return ((X + Y) & 1) === 0 ? P.gold[1]! : 0;
      });
      // Two delicate warm golden dust motes drifting softly upward above the lacquer lamp cap
      for (let i = 0; i < 2; i++) {
        const t = ((f / 8) + i * 0.5) % 1;
        const mx = Math.sin(ph + i * 2.5 + t * 3.6) * (2.5 + t * 3.2);
        const my = sh0 - 2.5 - t * 12;
        c.buf.set(Math.round(c.X(mx)), Math.round(c.Y(my)), t < 0.45 ? P.ember[0]! : P.gold[1]!);
      }
      return;
    }

    // "table": Crane Desk scholar's hexagonal bronze-and-oiled-paper table lamp (anchor at lampX, deskTop)
    rect(c, -6.2, -21.5, 6.2, -6.2, (X, Y, lx, ly) => {
      const u = lx / 5.6;
      const v = (ly - (-21.5)) / 15.3;
      if (v < 0.22 || v > 0.91) return 0;
      const half = 0.76 + Math.sin(clamp((v - 0.14) / 0.86, 0, 1) * Math.PI) * 0.24;
      if (Math.abs(u) > half - 0.15 || Math.abs(Math.abs(u) - 0.34) < 0.08) return 0;
      const dCore = Math.hypot((u - sway * 1.4) * 0.95, (v - (0.60 - flick * 0.04)) * 1.35);
      if (dCore < 0.24 + flick * 0.10) return P.paper[0]!;
      return tn(SCREEN, clamp(0.02 + dCore * (0.64 - flick * 0.18), 0, 0.88), X, Y, 0.22);
    });
    // Subtle warm candlelight sheen breathing across the ivory origami paper mat directly under the lamp
    const matW = 10 + flick * 5.5;
    rect(c, -matW, -2.1, matW, -0.4, (X, Y, lx) => {
      const u = Math.abs(lx) / Math.max(1, matW);
      if (u > 1) return 0;
      if (u < 0.45) return flick > 0.55 ? P.paper[0]! : P.gold[0]!;
      return ((X + Y) & 1) === 0 ? P.gold[1]! : 0;
    });
    // Two tiny warm ember wisps drifting upward above the antique-bronze finial
    for (let i = 0; i < 2; i++) {
      const t = ((f / 8) + i * 0.5) % 1;
      const mx = Math.sin(ph + i * 2.7 + t * 3.8) * (3 + t * 4);
      const my = -23.5 - t * 14;
      c.buf.set(Math.round(c.X(mx)), Math.round(c.Y(my)), t < 0.45 ? P.ember[0]! : P.gold[1]!);
    }
  },
});

// ---------------------------------------------------------------------------
// Hall 1F glowing bronze braziers (Round 42 P22): live pulsing charcoal ember beds,
// warm bronze-lip reflections & smoothly rising glowing ember sparks for both the
// back-floor tripod brazier and foreground near-plane tripod brazier!
// ---------------------------------------------------------------------------
const BRAZIER_COALS: Ramp = [P.ember[1]!, P.ember[3]!, P.red[1]!, P.red[2]!, P.red[3]!, P.red[5]!];

export interface BrazierGlowP {
  kind: "back" | "near";
  /** Back brazier unit scale `U` (plane px per H). */
  u?: number;
  /** Near brazier rim height above anchor `top` (px) and matching coal contour `seed`. */
  top?: number;
  seed?: number;
  phase?: number;
  frame?: number;
}

export const brazierGlow = definePainter<BrazierGlowP>("hall.brazierglow", {
  bounds(p) {
    if (p.kind === "near") {
      const T = -(p.top ?? 172);
      return [-52, T - 74, 52, T + 14];
    }
    const U = p.u ?? 80;
    return [-0.46 * U, -1.55 * U, 0.46 * U, -0.68 * U];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const ph = ((f / 8) + (p.phase ?? 0)) * Math.PI * 2;
    const breath = 0.5 + 0.5 * Math.sin(ph) + 0.18 * Math.cos(ph * 2 + 0.9);
    const seed = p.seed ?? 39;

    if (p.kind === "near") {
      const H = 96;
      const T = -(p.top ?? 172), R = 0.5 * H, lipY = T + 6;
      // 1. Live pulsing charcoal coals heaped over the exact near-plane brazier crown (rich fiery crimson-orange coals + select golden hot hearts)
      rect(c, -R + 4, T - 10, R - 4, lipY, (X, Y, lx, ly) => {
        const crown = lipY - (1 - (lx / (R - 4)) ** 2) * 10 + (vnoise(lx * 0.3, 1, seed) - 0.5) * 4;
        if (ly < crown) return 0;
        const n = vnoise(lx * 0.24, ly * 0.36, seed + 3);
        const wave = 0.5 + 0.5 * Math.sin(ph + lx * 0.15 + n * 4.5);
        // keep dark charred clinkers crisp between glowing coals
        if (n > 0.64 && wave < 0.70) return 0;
        const heat = clamp(0.34 + (ly - crown) / 13 + (n - 0.5) * 0.42 - wave * 0.30 - breath * 0.12, 0.04, 1);
        if (heat < 0.14 && wave > 0.78 && ly - crown < 4.0) return P.ember[0]!;
        return tn(BRAZIER_COALS, heat, X, Y, 0.35);
      });
      // 2. Subtle warm ember pulse catching the bronze rolled bowl lip directly beneath the coals
      rect(c, -R + 6, lipY, R - 6, lipY + 2.6, (X, Y, lx) => {
        const u = Math.abs(lx) / (R - 6);
        if (u > 0.92) return 0;
        const glow = (1 - u * u) * (0.45 + breath * 0.55);
        if (glow < 0.38) return 0;
        return ((X + Y + f) & 1) === 0 ? (glow > 0.78 ? P.ember[2]! : P.red[1]!) : 0;
      });
      // 3. Six smoothly rising glowing ember sparks drifting upward into `hall-smoke-near-brazier`
      for (let i = 0; i < 6; i++) {
        const t = ((f / 8) + hash(i, 3, seed)) % 1;
        const baseX = (hash(i, 1, seed) - 0.5) * R * 1.15;
        const sx = baseX + Math.sin(ph + i * 1.9 + t * 4.8) * (3.5 + t * 5.5);
        const sy = T - 10 - t * 54;
        if (t > 0.88 && ((f + i) & 1) === 0) continue;
        const col = t < 0.28 ? P.ember[0]! : t < 0.62 ? P.ember[2]! : P.red[1]!;
        const px = Math.round(c.X(sx)), py = Math.round(c.Y(sy));
        c.buf.set(px, py, col);
        if (t < 0.34) c.buf.set(px, py + 1, P.red[1]!);
      }
      return;
    }

    // "back": back-floor bronze tripod brazier at `(X(26.0), FY)` (`hall.clutter` `kind: "brazier"`)
    const U = p.u ?? 80;
    // 1. Live pulsing fiery crimson-orange charcoal ember bed sitting directly atop the bronze tripod rim
    rect(c, -0.40 * U, -0.85 * U, 0.40 * U, -0.73 * U, (X, Y, lx, ly) => {
      const u = lx / (0.40 * U);
      const crown = -0.74 * U - (1 - u * u) * (0.095 * U);
      if (ly < crown) return 0;
      const n = vnoise(lx * 0.28, ly * 0.42, 71);
      const pulse = 0.5 + 0.5 * Math.sin(ph + lx * 0.20 + n * 4.2);
      if (n > 0.64 && pulse < 0.66) return 0;
      const heat = clamp(0.32 + ((ly - crown) / (0.10 * U)) * 0.46 + (n - 0.5) * 0.36 - pulse * 0.30 - breath * 0.12, 0.04, 1);
      if (heat < 0.14 && pulse > 0.76) return P.ember[0]!;
      return tn(BRAZIER_COALS, heat, X, Y, 0.32);
    });
    // 2. Five tiny warm ember sparks rising gently from the back-floor brazier into `hall-smoke-brazier`
    for (let i = 0; i < 5; i++) {
      const t = ((f / 8) + i * 0.2 + hash(i, 4, 73) * 0.15) % 1;
      const sx = (hash(i, 1, 73) - 0.5) * 0.58 * U + Math.sin(ph + i * 2.1 + t * 4.5) * (2.5 + t * 4.5);
      const sy = -0.84 * U - t * 0.56 * U;
      if (t > 0.86 && ((f + i) & 1) === 0) continue;
      c.buf.set(Math.round(c.X(sx)), Math.round(c.Y(sy)), t < 0.34 ? P.ember[0]! : t < 0.68 ? P.ember[2]! : P.red[1]!);
    }
  },
});

// ---------------------------------------------------------------------------
// Hall 1F entrance wall sconces (Round 48 P28): forged antique-bronze wall bracket
// & breathing warm oiled-paper sconce lantern flanking the crimson front doors!
// ---------------------------------------------------------------------------
export interface SconceP {
  /** Side relative to doorway (-1 left jamb arm pointing left, +1 right jamb arm pointing right). */
  side?: -1 | 1;
  phase?: number;
  frame?: number;
}

export const sconce = definePainter<SconceP>("hall.sconce", {
  bounds() {
    return [-16, -24, 16, 22];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const ph = ((f / 8) + (p.phase ?? 0)) * Math.PI * 2;
    const side = p.side ?? 1;
    const flick = clamp(0.5 + 0.5 * Math.sin(ph) + 0.16 * Math.cos(ph * 2 + 0.8), 0, 1);

    // 1. Forged antique-bronze wall backplate & curved scroll bracket arm (`x = 0 -> side * 5`)
    const plateX = -side * 5;
    rect(c, plateX - 2.5, -14, plateX + 2.5, 10, (_X, _Y, lx, ly) => {
      if (Math.abs(lx - plateX) > 2.1 || ly < -13.5 || ly > 9.5) return 0;
      if (Math.abs(lx - plateX) > 1.3 || ly < -12 || ly > 8) return P.umber[5]!;
      return ly < -2 ? P.bronze[2]! : P.bronze[3]!;
    });
    // Horizontal iron/bronze scroll arm supporting lantern cap
    rect(c, Math.min(plateX, 1), -12.5, Math.max(plateX, 1), -9.5, (_X, _Y, _lx, ly) => (ly < -11.2 ? P.gold[1]! : P.umber[5]!));

    // 2. Sculpted hexagonal oiled-paper sconce lantern with breathing warm candle core (zero exterior dot spray!)
    rect(c, -7.5, -11.5, 7.5, 12.5, (X, Y, lx, ly) => {
      // Flared bronze pagoda cap (-11..-7)
      if (ly >= -11.0 && ly < -7.0) {
        const hw = 1.8 + ((ly + 11.0) / 4.0) * 5.0;
        if (Math.abs(lx) > hw) return 0;
        if (Math.abs(lx) > hw - 1.05 || ly > -7.9) return P.umber[5]!;
        return lx < 0.3 ? P.gold[1]! : P.bronze[2]!;
      }
      // Oiled-paper lantern panes (-7..7)
      if (ly >= -7.0 && ly <= 7.0) {
        const bt = (ly + 7.0) / 14.0;
        const hw = 5.4 - Math.abs(bt - 0.45) * 1.1;
        if (Math.abs(lx) > hw) return 0;
        if (Math.abs(lx) > hw - 1.05) return P.umber[5]!;
        if (Math.abs(Math.abs(lx) - hw * 0.44) < 0.65) return P.bronze[3]!;
        const core = Math.hypot((lx - Math.sin(ph) * 0.35) / Math.max(1, hw * 0.85), (bt - (0.52 - flick * 0.04)) * 1.5);
        if (core < 0.36 + flick * 0.14) return P.paper[0]!;
        return tn(SCREEN, clamp(0.04 + core * (0.72 - flick * 0.20), 0, 0.90), X, Y, 0.24);
      }
      // Tapered bronze finial base (7..11)
      if (ly > 7.0 && ly <= 11.0) {
        const hw = 4.6 * (1 - ((ly - 7.0) / 4.0) * 0.65);
        if (Math.abs(lx) > hw) return 0;
        if (Math.abs(lx) > hw - 1.0 || ly > 10.1) return P.umber[5]!;
        return lx < 0.3 ? P.gold[1]! : P.bronze[2]!;
      }
      return 0;
    });

    // 3. Tiny crimson silk pendant tassel & single warm rising dust mote above cap
    const sway = Math.sin(ph) * 1.1;
    rect(c, -3, 11, 3, 18.5, (_X, _Y, lx, ly) => {
      const dy = ly - 11.0;
      if (dy < 0 || dy > 7.0) return 0;
      const dx = lx - sway * (dy / 7.0);
      if (dy < 1.3) return Math.abs(dx) < 1.2 ? P.gold[0]! : 0;
      return Math.abs(dx) < 1.05 ? (dx < 0 ? P.red[1]! : P.red[3]!) : 0;
    });
    const mt0 = (f / 8 + (p.phase ?? 0)) % 1;
    c.buf.set(Math.round(c.X(Math.sin(ph) * 2.0)), Math.round(c.Y(-13 - mt0 * 7)), mt0 < 0.5 ? P.ember[0]! : P.gold[1]!);
  },
});

// ---------------------------------------------------------------------------
// Hall 1F Notice Wall indoor draft flutter (Round 57 P37): delicate breeze
// lifting 2 pinned ivory paper corners strictly inside the timber backing box
// (0px timber-frame bleed, zero ghost doubles).
// ---------------------------------------------------------------------------
export interface NoticeLifeP {
  w: number;
  h: number;
  frame?: number;
}

export const noticeLife = definePainter<NoticeLifeP>("hall.noticelife", {
  bounds(p) {
    const H = 96;
    const bx0 = 0.03 * p.w, bx1 = 0.97 * p.w;
    const by0 = -p.h + 0.32 * H, by1 = -0.95 * H;
    return [bx0 + 0.09 * H, by0 + 0.09 * H, bx1 - 0.09 * H, by1 - 0.09 * H];
  },
  paint(c, p) {
    const H = 96;
    const W = p.w, Ht = p.h;
    const f = (p.frame ?? 0) % 8;
    const ph = (f / 8) * Math.PI * 2;
    const bx0 = 0.03 * W, bx1 = 0.97 * W, by0 = -Ht + 0.32 * H, by1 = -0.95 * H;
    const ix0 = bx0 + 0.09 * H, iy0 = by0 + 0.09 * H;
    const iw = (bx1 - bx0) - 0.18 * H, ih = (by1 - by0) - 0.18 * H;

    // Two pinned ivory sheets whose bottom-right corners gently lift & settle in the hall draft:
    // Sheet 2 ([0.66, 0.10, 0.27, 0.36]) & Sheet 4 ([0.71, 0.52, 0.22, 0.40]) — matching hall.notice exact coords & tilt!
    const corners: readonly [number, number, number, number, number, number][] = [
      [2, 0.66, 0.10, 0.27, 0.36, 0.0],
      [4, 0.71, 0.52, 0.22, 0.40, 2.35],
    ];

    for (const [idx, u0, v0, uw, vh, phOff] of corners) {
      const sx0 = ix0 + u0 * iw, sy0 = iy0 + v0 * ih;
      const sw = uw * iw, sh = vh * ih;
      const tilt = (hash(idx, 1, 7) - 0.5) * 0.04;
      const curl = 0.5 + 0.5 * Math.sin(ph + phOff);
      // Cut diagonal advances upward-left as the draft lifts the paper corner (1.84 settled -> 1.56 lifted)
      const cut = 1.84 - curl * 0.28;
      const foldW = 0.12 + curl * 0.07;

      const x0 = Math.max(ix0 + 1, sx0 + sw * 0.48);
      const y0 = Math.max(iy0 + 1, sy0 + sh * 0.48);
      const x1 = Math.min(ix0 + iw - 1, sx0 + sw + 2);
      const y1 = Math.min(iy0 + ih - 1, sy0 + sh + 2);

      rect(c, x0, y0, x1, y1, (X, Y, lx, ly) => {
        if (lx < ix0 + 1 || lx > ix0 + iw - 1 || ly < iy0 + 1 || ly > iy0 + ih - 1) return 0;
        const u = (lx - sx0 - (ly - sy0) * tilt) / sw;
        const v = (ly - sy0 + (lx - sx0) * tilt) / sh;
        if (u < 0.50 || u > 1.02 || v < 0.50 || v > 1.02) return 0;
        const diag = u + v;

        // 1. Cast drop shadow onto dark wood backing directly beneath & outside the lifted corner
        if (diag > cut) {
          if (u > 1.0 || v > 1.0) {
            return (u <= 1.0 + 0.04 * curl && v <= 1.0 + 0.04 * curl) ? P.umber[5]! : 0;
          }
          // Exposed dark wood board backing revealed under the lifted paper corner (erases static paper edge cleanly!)
          const dUnder = diag - cut;
          if (dUnder < 0.05) return P.umber[5]!;
          return ((X + Y) & 1) === 0 ? P.umber[4]! : P.umber[3]!;
        }

        // 2. Curled ivory paper underside & sunlit ridge catching warm hall lantern light
        const dCrease = cut - diag;
        if (dCrease <= foldW && u <= 1.0 && v <= 1.0) {
          // Soft curled triangular flap: bright ivory highlight along the outer lip, gentle parchment shade near the bend
          if (dCrease < foldW * 0.30) return curl > 0.35 ? P.paper[0]! : P.paper[1]!;
          if (dCrease < foldW * 0.68) return P.paper[1]!;
          return tn(M.paper, 0.34, X, Y, 0.15);
        }

        // 3. Subtle 1px fold-crease tint just inboard of the lifted curl
        if (dCrease <= foldW + 0.05 && curl > 0.25 && u <= 1.0 && v <= 1.0) {
          return ((X + Y) & 1) === 0 ? P.paper[3]! : 0;
        }
        return 0;
      });
    }
  },
});

// ---------------------------------------------------------------------------
// Hall 1F Sponsors' Ranking Board gilded glint (Round 57 P37): soft sweeping
// antique-gold specular sheen across the top crest medallion, cloud scrolls,
// and inlaid Gold/Silver/Bronze rank tablet bevels (0px lacquer-frame bleed!).
// ---------------------------------------------------------------------------
export interface RankingLifeP {
  w: number;
  h: number;
  frame?: number;
}

export const rankingLife = definePainter<RankingLifeP>("hall.rankinglife", {
  bounds(p) {
    const H = 96;
    return [-6, -p.h, p.w + 6, -0.25 * H];
  },
  paint(c, p) {
    const H = 96;
    const W = p.w, Ht = p.h;
    const f = (p.frame ?? 0) % 8;
    const tt = f / 8;

    // 1. Header gilded crest medallion (`cashCoin`) & flanking `cloudScroll`s — 100% pixel-locked via signs.ts!
    const headH = 0.36 * H;
    const hx0 = -6, hx1 = W + 6, hy0 = -Ht, hy1 = -Ht + headH;
    const ccx = W / 2, ccy = (hy0 + hy1) / 2, cr = headH * 0.36;
    const sweepHead = hx0 - 20 + tt * (hx1 - hx0 + 40);

    const headerGlint = (X: number, Y: number, lx: number, ly: number): number => {
      const d = Math.abs((lx - sweepHead) + (ly - ccy) * 0.45);
      if (d < 4.5) return P.paper[0]!;
      if (d < 11.0) return P.gold[0]!;
      if (d < 16.5 && ((X + Y) & 1) === 0) return P.gold[1]!;
      return 0;
    };
    const headerRimGlint = (X: number, Y: number, lx: number, ly: number): number => {
      const d = Math.abs((lx - sweepHead) + (ly - ccy) * 0.45);
      if (d < 5.0) return P.gold[0]!;
      if (d < 11.5 && ((X + Y) & 1) === 0) return P.gold[1]!;
      return 0;
    };

    cashCoin(c, ccx, ccy, cr, headerGlint, headerRimGlint, headerGlint);
    cloudScroll(c, hx0 + 14, ccy, 5, 1, ccx - cr - 6 - (hx0 + 14), headerGlint);
    cloudScroll(c, hx1 - 14, ccy, 5, -1, hx1 - 14 - (ccx + cr + 6), headerGlint);

    // Subtle specular travel along the outer gilded header fillet only (0px red-lacquer interior bleed!)
    rect(c, hx0, hy0, hx1, hy1, (X, Y, lx, ly) => {
      const e = Math.min(lx - hx0, hx1 - lx, ly - hy0, hy1 - ly);
      if (e >= 1.8) return 0;
      return headerGlint(X, Y, lx, ly);
    });

    // 2. Top 3 inlaid metallic rank tablets (Gold, Silver, Bronze) — bevel sheen strictly inside each tablet rim!
    const bx0 = 11, bx1 = W - 11, by0 = -Ht + headH + 2;
    const tabs: readonly [number, number, number, number, number][] = [
      [0.80, 0.24, P.paper[0]!, P.gold[0]!, P.gold[1]!],
      [0.70, 0.17, P.paper[0]!, P.stone[0]!, P.stone[1]!],
      [0.66, 0.17, P.gold[0]!, P.ember[1]!, P.bronze[1]!],
    ];
    let ty = by0 + 9;
    for (let i = 0; i < tabs.length; i++) {
      const [fw, fh, hiCol, midCol, tailCol] = tabs[i]!;
      const tw = (bx1 - bx0) * fw + (i === 0 ? 10 : 0);
      const th = fh * H;
      const tx0 = (bx0 + bx1) / 2 - tw / 2 + (i % 2 === 1 ? -2 : 0);
      const tx1 = tx0 + tw;
      const y0 = ty, y1 = ty + th;
      const ix0 = tx0 + 15, ix1 = tx1 - 4, iy0 = y0 + 3, iy1 = y1 - 3;
      const sweepBar = tx0 - 16 + ((tt + 0.18 + i * 0.26) % 1) * (tw + 32);

      rect(c, tx0 + 0.5, y0 + 0.5, tx1 - 0.5, y1 - 0.5, (X, Y, lx, ly) => {
        // Stay strictly on the metallic tablet bevel border — keep numeral box & inner coin-stack inset untouched!
        const inInset = lx >= ix0 && lx <= ix1 && ly >= iy0 && ly <= iy1;
        const inNum = lx >= tx0 + 3.5 && lx <= tx0 + 14.5 && ly >= y0 + 2.5 && ly <= y1 - 2.5;
        if (inInset || inNum) return 0;
        const d = Math.abs((lx - sweepBar) + (ly - (y0 + y1) / 2) * 0.5);
        if (d < 4.0) return hiCol;
        if (d < 10.0) return midCol;
        if (d < 15.0 && ((X + Y) & 1) === 0) return tailCol;
        return 0;
      });
      ty = y1 + 6;
    }
  },
});

// ---------------------------------------------------------------------------
// Hall 2F Long Gallery Shuttered Teahouse life (Round 57 P37): subtle warm
// amber candlelight breathing behind the shuttered plank slats + 2 faint
// curling ivory kettle-steam wisps rising cleanly inside the teahouse arch
// (0px gallery fascia leak, 0px `休` notice overlap!).
// ---------------------------------------------------------------------------
export interface TeahouseLifeP {
  w: number;
  h: number;
  frame?: number;
}

export const teahouseLife = definePainter<TeahouseLifeP>("hall.teahouselife", {
  bounds(p) {
    const H = 96;
    return [0.04 * H, -p.h + 0.22 * H, p.w - 0.04 * H, -0.5];
  },
  paint(c, p) {
    const H = 96;
    const W = p.w, Ht = p.h;
    const f = (p.frame ?? 0) % 8;
    const ph = (f / 8) * Math.PI * 2;
    // Cosine breathing cycle peaks warmly at f0 and softens at f4 for unmistakable calm hearth cadence
    const breath = clamp(0.5 + 0.5 * Math.cos(ph) + 0.12 * Math.sin(ph * 2 + 0.6), 0, 1);

    const sx0 = 0.04 * H, sx1 = W - 0.04 * H;
    const pw = 0.24 * H;
    // Start strictly beneath the rolled indigo noren & its crimson tie-straps (0px noren/ribbon overlap!)
    const yTop = -Ht + 0.24 * H;
    // Exact `休` pasted paper notice box from hall.teahouse (plus 2px safety margin so paper stays crisp!)
    const nx0 = W * 0.36 - 2, nx1 = W * 0.64 + 2;
    const ny0 = -Ht * 0.85 - 2, ny1 = -Ht * 0.59 + 2;

    // 1. Subtle warm amber candlelight breathing strictly inside the narrow shutter plank seams & sill crack
    rect(c, sx0 + 2, yTop, sx1 - 2, -0.8, (X, Y, lx, ly) => {
      // Mask out iron cross-bar (`v ~ 0.52`) and `休` paper notice cleanly
      const v = (ly + Ht) / Ht;
      if (ly < yTop || Math.abs(v - 0.52) < 0.045) return 0;
      if (lx >= nx0 && lx <= nx1 && ly >= ny0 && ly <= ny1) return 0;

      const u = (lx - sx0) / Math.max(1, sx1 - sx0);
      const centerWarm = 1 - Math.abs(u - 0.5) * 1.15;
      if (centerWarm <= 0.08) return 0;

      const k = (((lx - sx0) % pw) + pw) % pw;
      const inVertSlit = k < 1.5 && lx > sx0 + 8 && lx < sx1 - 8 && ly > yTop + 1 && ly < -3.5;
      const inBottomSill = ly >= -2.6 && ly <= -0.9 && lx > sx0 + 8 && lx < sx1 - 8;
      if (!inVertSlit && !inBottomSill) return 0;

      const vertGlow = inBottomSill ? 0.90 : 1 - Math.abs(v - 0.65) * 1.40;
      const heat = clamp(centerWarm * vertGlow * (0.48 + breath * 0.56), 0, 1);
      if (heat < 0.22) return 0;
      if (heat > 0.78) return P.ember[0]!;
      if (heat > 0.56) return P.gold[0]!;
      if (heat > 0.38) return P.ember[2]!;
      return ((X + Y + f) & 1) === 0 ? P.gold[2]! : 0;
    });

    // 2. Two faint curling ivory kettle-steam wisps rising cleanly inside the teahouse arch (flanking `休` notice!)
    const wisps: readonly [number, number, number][] = [
      [W * 0.22, 0.0, 1.0],
      [W * 0.78, 2.8, -1.0],
    ];
    const steamBot = -Ht * 0.54;
    const steamTop = yTop + 1.0;
    const steamH = Math.max(24, steamBot - steamTop);

    for (const [baseX, wPh, dir] of wisps) {
      for (let ly = steamBot; ly > steamTop; ly -= 1 / c.d) {
        const t = (steamBot - ly) / steamH; // 0 at shutter seam -> 1 beneath noren
        const curlX = baseX + dir * (Math.sin(t * 5.6 - ph + wPh) * (2.6 + t * 4.2) + t * 2.2);
        if (curlX >= nx0 - 2 && curlX <= nx1 + 2 && ly >= ny0 - 2 && ly <= ny1 + 2) continue;
        if (curlX < sx0 + 6 || curlX > sx1 - 6) continue;

        const halfW = 0.85 + t * 1.85;
        const alpha = Math.sin(t * Math.PI) * (0.46 + 0.18 * Math.sin(t * 7.5 - ph * 2 + wPh));
        for (let dx = -halfW; dx <= halfW; dx += 1 / c.d) {
          const px = curlX + dx;
          if (px >= nx0 - 1 && px <= nx1 + 1 && ly >= ny0 - 1 && ly <= ny1 + 1) continue;
          const X = Math.round(c.X(px)), Y = Math.round(c.Y(ly));
          const edge = 1 - Math.abs(dx) / (halfW + 0.05);
          if (keep(X, Y, alpha * edge)) {
            c.buf.set(X, Y, t < 0.38 ? P.paper[2]! : t < 0.72 ? P.dusk[1]! : P.mauve[1]!);
          }
        }
      }
    }
  },
});

// ---------------------------------------------------------------------------
// Hall 1F World Map Stand gilded glint (Round 58 P38): soft sweeping antique-gold
// specular sheen across the TESU map's brass scroll-bar knobs, inner brocade gold
// fillet, gilded compass rose & gold-leaf landmark pins (0px outer frame bleed!).
// ---------------------------------------------------------------------------
export interface MapLifeP {
  w: number;
  frame?: number;
}

export const mapLife = definePainter<MapLifeP>("hall.maplife", {
  bounds(p) {
    const H = 96;
    return [-11, -1.17 * H - 10, p.w + 11, -0.32 * H];
  },
  paint(c, p) {
    const H = 96;
    const W = p.w;
    const f = (p.frame ?? 0) % 8;
    const tt = f / 8;
    const by0 = -1.17 * H, by1 = -0.32 * H;
    const mx0 = 7, mx1 = W - 7, my0 = by0 + 6, my1 = by1 - 6;
    const mw = mx1 - mx0, mh = my1 - my0;
    const U = (u: number): number => mx0 + u * mw;
    const V = (v: number): number => my0 + v * mh;

    // Smooth diagonal antique-gold specular wave sweeping west-to-east across the map
    const sweepX = -22 + tt * (W + 44);
    const glint = (X: number, Y: number, lx: number, ly: number, sx = sweepX, span = 14): number => {
      const d = Math.abs((lx - sx) + (ly - (by0 + by1) * 0.5) * 0.35);
      if (d < span * 0.28) return P.paper[0]!;
      if (d < span * 0.68) return P.gold[0]!;
      if (d < span && ((X + Y) & 1) === 0) return P.gold[1]!;
      return 0;
    };

    // 1. Turned brass scroll-bar end knobs (`kx = -7` & `W + 7`, `ly in [by0-9 .. by0+2]`, `r = 3.6`)
    for (const [ki, kx] of ([-7, W + 7] as const).entries()) {
      const kPh = 0.5 + 0.5 * Math.cos(((tt + ki * 0.5) % 1) * Math.PI * 2);
      if (kPh < 0.48) continue;
      rect(c, kx - 3.0, by0 - 8.2, kx + 2.4, by0 + 1.2, (X, Y, lx, ly) => {
        if (Math.abs(lx - kx) > 2.8) return 0;
        const d = Math.hypot((lx - (kx - 0.8)) / 2.2, (ly - (by0 - 4.0)) / 3.8);
        if (d > 1) return 0;
        if (d < 0.45 && kPh > 0.78) return P.paper[0]!;
        return d < 0.78 ? P.gold[0]! : (((X + Y) & 1) === 0 ? P.gold[1]! : 0);
      });
    }

    // 2. Crisp inner gold brocade fillet (`e in (5.2..6.4)` strictly inside `[0, by0, W, by1]` -> 0px outer wood bleed!)
    rect(c, 5.2, by0 + 5.2, W - 5.2, by1 - 5.2, (X, Y, lx, ly) => {
      const e = Math.min(lx, W - lx, ly - by0, by1 - ly);
      if (e <= 5.2 || e >= 6.4) return 0;
      return glint(X, Y, lx, ly, sweepX, 18);
    });

    // 3. Antique brass compass rose (`U(0.92), V(0.85), cr = 6.5`) — warm hub & cardinal tip twinkle (preserves cinnabar N needle!)
    {
      const cx = U(0.92), cyy = V(0.85), cr = 6.5;
      const cPulse = 0.5 + 0.5 * Math.sin((tt + 0.15) * Math.PI * 2);
      rect(c, cx - cr, cyy - cr, cx + cr, cyy + cr, (X, Y, lx, ly) => {
        const dx = lx - cx, dy = ly - cyy;
        const a = Math.atan2(dy, dx), d = Math.hypot(dx, dy) / cr;
        if (d > 0.96) return 0;
        const star = d < 0.28 + 0.72 * Math.pow(Math.abs(Math.cos(a * 2)), 6);
        if (!star) return 0;
        // Preserve cinnabar red north pointer (`dy < 0 && Math.abs(dx) < 1.3`)
        if (dy < -1.1 && Math.abs(dx) < 1.3) return 0;
        if (d < 0.26) return cPulse > 0.55 ? P.paper[0]! : P.gold[0]!;
        if (cPulse > 0.62 && d > 0.52 && d < 0.88) return ((X + Y + f) & 1) === 0 ? P.gold[0]! : 0;
        return 0;
      });
    }

    // 4. Gold-leaf landmark pins & Ink Palace diamond seal (preserving its crimson heart!) catching the sweep cleanly
    {
      // Ink Palace diamond imperial seal: glint ONLY its outer gold bevel (`man in (3.0..4.2]`) & 1.3px gold heart (`man < 1.35`)
      const hx = U(0.51) + 1, hy = V(0.33) - 15;
      const sealPh = 0.5 + 0.5 * Math.cos(((tt - 0.18 + 1) % 1) * Math.PI * 2);
      if (sealPh >= 0.55) {
        rect(c, hx - 4.2, hy - 4.2, hx + 4.2, hy + 4.2, (_X, _Y, lx, ly) => {
          const man = Math.abs(lx - hx) + Math.abs(ly - hy);
          if (man > 4.2) return 0;
          if (man < 1.35) return sealPh > 0.80 ? P.paper[0]! : P.gold[0]!;
          if (man > 3.05 && lx <= hx + 1 && ly <= hy + 1) return sealPh > 0.84 ? P.paper[0]! : P.gold[0]!;
          return 0;
        });
      }
    }
    const pins: readonly [number, number, number][] = [
      [U(0.25), V(0.58), 1.6],          // Kagami Jetty pin
      [U(0.605), V(0.37), 2.4],         // Prize Court golden prow
      [U(0.66), V(0.78), 1.6],          // Hoài Phố Lake pin
      [U(0.86), V(0.095), 1.6],         // The Peak golden needle summit pin
    ];
    for (let i = 0; i < pins.length; i++) {
      const [px, py, pr] = pins[i]!;
      const pPhase = 0.5 + 0.5 * Math.cos(((tt - i * 0.22 + 1) % 1) * Math.PI * 2);
      if (pPhase < 0.58) continue;
      rect(c, px - pr, py - pr, px + pr, py + pr, (_X, _Y, lx, ly) => {
        const d = Math.hypot(lx - px, ly - py);
        if (d > pr) return 0;
        if (d < pr * 0.45 && pPhase > 0.82) return P.paper[0]!;
        return d < pr * 0.75 ? P.gold[0]! : 0;
      });
    }
  },
});

// ---------------------------------------------------------------------------
// Hall 1F Crane Desk living micro-craft (Round 58 P38): delicate paper-wing
// breath on the folded ivory hero crane (`liveCrane: true` -> 0 ghost doubles!)
// + warm lantern catchlight on the dark inkstone pool & brass drawer pull
// (strictly west of `W * 0.56` -> 0px overlap with `hall-lamp-crane-glow`!).
// ---------------------------------------------------------------------------
export interface CraneLifeP {
  w: number;
  h: number;
  frame?: number;
}

export const craneLife = definePainter<CraneLifeP>("hall.cranelife", {
  bounds(p) {
    return [p.w * 0.12, -p.h - 24, p.w * 0.56, -p.h + 18];
  },
  paint(c, p) {
    const W = p.w, Ht = p.h;
    const top = -Ht;
    const f = (p.frame ?? 0) % 8;
    const ph = (f / 8) * Math.PI * 2;
    const breath = Math.cos(ph); // +1 (f0 lifted) .. -1 (f4 settled) gentle indoor draft wing breath

    // 1. Living hero folded ivory paper crane at `x = W * 0.25, y = top - 2, s = 1.15` (exact hall.cranedesk slot 1!)
    {
      const cx = W * 0.25, cy = top - 2, s = 1.15;
      const liftBack = breath * 1.45;
      const liftFront = breath * 1.15;
      const pts = [
        cx - 9 * s, cy - 6 * s + breath * 0.35,        // tail tip
        cx - 3 * s, cy - 2 * s,
        cx - 5 * s, cy - 13 * s - liftBack,            // back wing tip (gently breathing!)
        cx + 0 * s, cy - 3 * s,
        cx + 4 * s, cy - 11 * s - liftFront,           // front wing tip
        cx + 3 * s, cy - 2 * s,
        cx + 10 * s, cy - 9 * s - breath * 0.45,       // neck & beak
        cx + 8 * s, cy - 1 * s,
        cx - 2 * s, cy,
      ];
      poly(c, pts, (X, Y, lx, ly) => {
        const fold = Math.abs(lx - cx) < 1 || (ly < cy - 4 * s && Math.abs(lx - cx - 2 * s) < 1);
        const v = clamp((cy - ly) / (14 * s), 0, 1);
        // Subtle warm candlelight sheen along raised paper wing ridge
        const lit = clamp(0.68 + v * 0.30 + breath * 0.08 - (fold ? 0.22 : 0), 0.15, 1.0);
        if (v > 0.78 && breath > 0.35 && !fold) return P.paper[0]!;
        return tn(M.paper, clamp(1.0 - lit * 0.92, 0, 1), X, Y, 0.08);
      });
    }

    // 2. Subtle warm table-lamp catchlight on the carved lacquer inkstone wet-ink pool (`W * 0.35..0.45`) & brushpot rim (`W * 0.48`)
    const poolPulse = 0.5 + 0.5 * Math.cos(ph + 0.6);
    if (poolPulse > 0.35) {
      const ix0 = W * 0.365, ix1 = W * 0.435;
      const glintX = ix0 + (ix1 - ix0) * (0.25 + 0.5 * (0.5 + 0.5 * Math.sin(ph)));
      rect(c, ix0, top - 4.4, ix1, top - 2.6, (_X, _Y, lx, ly) => {
        if (ly > top - 3.2) return 0;
        const d = Math.abs(lx - glintX);
        if (d < 1.2 && poolPulse > 0.72) return P.gold[0]!;
        return d < 2.6 ? P.gold[2]! : 0;
      });
      // Tiny rim catchlight on the lacquer brush pot facing the scholar's table lamp
      const bx = W * 0.48;
      rect(c, bx + 0.6, top - 12.8, bx + 2.8, top - 10.6, (_X, _Y, lx, ly) => {
        if (ly > top - 11.4 || lx < bx + 1.0) return 0;
        return poolPulse > 0.74 ? P.gold[0]! : P.gold[2]!;
      });
    }

    // 3. Restrained antique-gold catchlight on the center brass desk drawer pull (`W/2 - 3 .. W/2 + 3, top + 13 .. top + 15`)
    const pullPulse = 0.5 + 0.5 * Math.sin(ph + 1.9);
    if (pullPulse > 0.45) {
      const px0 = W / 2 - 2.6, px1 = W / 2 + 2.6;
      const gx = W / 2 + Math.cos(ph) * 1.6;
      rect(c, px0, top + 13.0, px1, top + 14.8, (_X, _Y, lx, ly) => {
        if (ly > top + 14.2) return 0;
        const d = Math.abs(lx - gx);
        if (d < 1.1 && pullPulse > 0.80) return P.paper[0]!;
        return d < 2.2 ? P.gold[0]! : 0;
      });
    }
  },
});

// ---------------------------------------------------------------------------
// Hall 2F Small Offering Box brass & lantern shimmer (Round 58 P38): gentle
// sweeping antique-gold glint across the brass coin-slot escutcheon, 4 brass
// corner fittings, gold waist band & pedestal collar + warm breathing candle
// heart inside the tiny tabletop lid lantern (0px exterior bleed!).
// ---------------------------------------------------------------------------
export interface OfferingLifeP {
  w: number;
  h: number;
  ped?: number;
  /** Hall 1F grand main offering chest mode (`offeringStage`, Round 61 P41): sweeps coin-slot plate, cash-coin crest & trefoil bronze corner straps cleanly below `hall-lamp-offering-glow`. */
  main?: boolean;
  frame?: number;
}

export const offeringLife = definePainter<OfferingLifeP>("hall.offeringlife", {
  bounds(p) {
    const H = 96;
    if (p.main) {
      return [-4, -p.h, p.w + 4, -Math.round(0.11 * H)];
    }
    const base = -(p.ped ?? 0);
    return [-1, base - p.h - 0.20 * H, p.w + 1, base + 5];
  },
  paint(c, p) {
    const H = 96;
    const W = p.w, Hb = p.h;
    const f = (p.frame ?? 0) % 8;
    const tt = f / 8;

    if (p.main) {
      // Hall 1F Grand Main Offering Chest (`offeringStage`, Round 61 P41) — strictly below `-Hb` (`0px` overlap w/ `hall-lamp-offering-glow`!)
      const PL = Math.round(0.11 * H);
      const b1 = -PL, rim = Math.round(0.07 * H), slats = Math.round(0.09 * H);
      const r0 = -Hb, r1 = r0 + rim, s1 = r1 + slats;
      const sweepX = -16 + tt * (W + 32);

      const mainGlint = (X: number, Y: number, lx: number, ly: number, span = 14): number => {
        const d = Math.abs((lx - sweepX) + (ly - (s1 + b1) * 0.5) * 0.45);
        if (d < span * 0.28) return P.paper[0]!;
        if (d < span * 0.66) return P.gold[0]!;
        if (d < span && ((X + Y) & 1) === 0) return P.gold[1]!;
        return 0;
      };
      const rimGlint = (X: number, Y: number, lx: number, ly: number): number => {
        const d = Math.abs((lx - sweepX) + (ly - (s1 + b1) * 0.5) * 0.45);
        if (d < 5.5) return P.gold[0]!;
        if (d < 11.5 && ((X + Y) & 1) === 0) return P.gold[1]!;
        return 0;
      };

      // 1. Wide brass coin-slot escutcheon plate & half-inserted gleaming coin (`slY..slY+3` black coin slot 100% preserved!)
      const slW = Math.round(W * 0.5), slY = s1 + 7;
      const ex0 = W / 2 - slW / 2 - 6, ex1 = W / 2 + slW / 2 + 6, ey0 = s1 + 2, ey1 = s1 + 13;
      rect(c, ex0, ey0, ex1, ey1, (X, Y, lx, ly) => {
        if (lx >= W / 2 - slW / 2 - 0.6 && lx <= W / 2 + slW / 2 + 0.6 && ly >= slY - 0.6 && ly <= slY + 3.6) return 0;
        return mainGlint(X, Y, lx, ly, 16);
      });
      // Glinting upper half-coin slipping into the slot
      const coinX = W / 2 + 6, coinR = 3.6;
      rect(c, coinX - coinR, slY - coinR, coinX + coinR, slY - 0.6, (X, Y, lx, ly) => {
        if (Math.hypot(lx - coinX, ly - slY) > coinR) return 0;
        return mainGlint(X, Y, lx, ly, 18);
      });

      // 2. Center antique-gold cash-coin chest crest (100% 1:1 locked via `cashCoin`!)
      cashCoin(c, W / 2, s1 + (b1 - s1) * 0.68, Math.min(7, (b1 - s1) * 0.22), mainGlint, rimGlint, mainGlint);

      // 3. Four trefoil antique-bronze corner straps + overhanging rim bronze end-caps (`0px` lacquer board bleed!)
      const ST = Math.max(9, Math.round(0.13 * H)), SW = 3.2;
      for (const [fx, fy, sx, sy] of [[0, s1, 1, 1], [W, s1, -1, 1], [0, b1, 1, -1], [W, b1, -1, -1]] as const) {
        rect(c, Math.min(fx, fx + sx * ST), Math.min(fy, fy + sy * ST), Math.max(fx, fx + sx * ST), Math.max(fy, fy + sy * ST), (X, Y, lx, ly) => {
          const dx = Math.abs(lx - fx), dy = Math.abs(ly - fy);
          if (dx > SW && dy > SW) return 0;
          if (Math.max(dx, dy) > ST - 2 && Math.min(dx, dy) > SW - 1) return 0;
          return mainGlint(X, Y, lx, ly, 14);
        });
      }
      // Bronze rim end-caps (`lx < 1` or `lx > W - 1`, `ly in [r0+1..r1-1]`)
      for (const [cx0, cx1] of [[-4, 1], [W - 1, W + 4]] as const) {
        rect(c, cx0, r0 + 1, cx1, r1 - 1, (X, Y, lx, ly) => mainGlint(X, Y, lx, ly, 14));
      }
      return;
    }

    const ped = p.ped ?? 0;
    const base = -ped;
    const footH = 5, lidH = 0.1 * H;
    const b0 = base - Hb + lidH, b1 = base - footH;
    const ph = tt * Math.PI * 2;
    const sweepX = -10 + tt * (W + 20);

    const brassGlint = (X: number, Y: number, lx: number, ly: number, span = 11): number => {
      const d = Math.abs((lx - sweepX) + (ly - (b0 + b1) * 0.5) * 0.45);
      if (d < span * 0.30) return P.paper[0]!;
      if (d < span * 0.68) return P.gold[0]!;
      if (d < span && ((X + Y) & 1) === 0) return P.gold[1]!;
      return 0;
    };

    // 1. Brass coin-slot escutcheon (`slW = min(22, W*0.46), slY = b0 + 5`) — preserves dark black slot `P.ink[0]`!
    const slW = Math.min(22, W * 0.46), slY = b0 + 5;
    const ex0 = W / 2 - slW / 2 - 5, ex1 = W / 2 + slW / 2 + 5;
    const ey0 = slY - 4, ey1 = slY + 7;
    rect(c, ex0, ey0, ex1, ey1, (X, Y, lx, ly) => {
      // Never paint over the black coin slot opening (`slY .. slY + 3`, with 0.6px pixel-center guard!)
      if (lx >= W / 2 - slW / 2 - 0.6 && lx <= W / 2 + slW / 2 + 0.6 && ly >= slY - 0.6 && ly <= slY + 3.6) return 0;
      const u = (lx - ex0) / (ex1 - ex0), v = (ly - ey0) / (ey1 - ey0);
      const rr = Math.hypot(Math.max(0, Math.abs(u - 0.5) - 0.4) * (ex1 - ex0), Math.max(0, Math.abs(v - 0.5) - 0.2) * (ey1 - ey0));
      if (rr > 2.8) return 0;
      return brassGlint(X, Y, lx, ly, 12);
    });

    // 2. Four 6px brass corner fittings + gold waist band (`v ~ 0.84`) + pedestal gold collar (`base..base+5`)
    rect(c, 0, b0, W, b1, (X, Y, lx, ly) => {
      const v = (ly - b0) / (b1 - b0);
      const inCorner =
        ((lx < 6 || lx > W - 6) && (ly < b0 + 6 || ly > b1 - 6)) &&
        (Math.min(lx, W - lx) < 2.4 || Math.min(ly - b0, b1 - ly) < 2.4);
      const inBand = Math.abs(v - 0.84) < 0.045;
      if (!inCorner && !inBand) return 0;
      return brassGlint(X, Y, lx, ly, 11);
    });
    if (ped > 0) {
      rect(c, W * 0.1 + 0.5, base + 0.5, W * 0.9 - 0.5, base + 4.5, (X, Y, lx, ly) => brassGlint(X, Y, lx, ly, 10));
    }

    // 3. Warm breathing candle core strictly inside the tiny tabletop lid lantern's oiled-paper pane (right end of lid)
    const qy1 = base - Hb;
    const lx0 = W - 12, lx1 = W - 2, l0 = qy1 - 0.19 * H, l1 = qy1 - 2;
    const flick = clamp(0.5 + 0.5 * Math.cos(ph) + 0.14 * Math.sin(ph * 2 + 0.7), 0, 1);
    rect(c, lx0, l0, lx1, l1, (X, Y, lx, ly) => {
      const u = (lx - lx0) / (lx1 - lx0), v = (ly - l0) / (l1 - l0);
      // Stay strictly inside the inner oiled-paper pane (preserves dark lacquer frame 100% intact!)
      if (v < 0.16 || v > 0.82 || u < 0.18 || u > 0.82) return 0;
      const dCore = Math.hypot((u - 0.5) * 1.15, (v - (0.54 - flick * 0.05)) * 1.15);
      if (dCore < 0.24 + flick * 0.14) return P.paper[0]!;
      return tn(SCREEN, clamp(0.05 + dCore * (0.84 - flick * 0.24), 0, 0.92), X, Y, 0.28);
    });
  },
});

// ---------------------------------------------------------------------------
// Hall 1F Grand Moon-Gate Crossed-Swords Plaque sheen (Grand Milestone Round 60 P40):
// soft sweeping antique-gold metallic glint locked 1:1 via `crossedBlades` & `cloudScroll`
// + 2px outer gilt plaque border (0px crimson lacquer interior bleed, 0px gate opening bleed,
// 0px overlap with `hall-gate-scroll-tassels`!).
// ---------------------------------------------------------------------------
export interface MoonPlaqueLifeP {
  /** Matches `hall.gate` `rad` & `cy` (px); anchor at `(gateX, FY)`. */
  rad: number;
  cy: number;
  frame?: number;
}

export const moonPlaqueLife = definePainter<MoonPlaqueLifeP>("hall.moonplaquelife", {
  bounds(p) {
    const H = 96;
    const py1 = -p.cy - p.rad - 0.16 * H - 5;
    const py0 = py1 - 0.4 * H;
    const pw = 0.8 * H;
    return [-pw, py0, pw, py1];
  },
  paint(c, p) {
    const H = 96;
    const f = (p.frame ?? 0) % 8;
    const tt = f / 8;
    const py1 = -p.cy - p.rad - 0.16 * H - 5;
    const py0 = py1 - 0.4 * H;
    const pw = 0.8 * H;
    const pcy = (py0 + py1) / 2;
    const pr = Math.min(15, (py1 - py0) / 2 - 3);
    // Smooth west-to-east diagonal specular glint sweeping cleanly across plaque width
    const sweepX = -pw - 22 + tt * (2 * pw + 44);

    const glint = (X: number, Y: number, lx: number, ly: number): number => {
      const d = Math.abs((lx - sweepX) + (ly - pcy) * 0.55);
      if (d < 5.0) return P.paper[0]!;
      if (d < 12.5) return P.gold[0]!;
      if (d < 18.5 && ((X + Y) & 1) === 0) return P.gold[1]!;
      return 0;
    };
    const none = (): number => 0;

    // 1. Pixel-exact 1:1 crossed blades, crossguards, ring & flanking cloud scrolls (0px vermilion bleed!)
    crossedBlades(c, 0, pcy, pr, glint, none, none);
    cloudScroll(c, -pw + 20, pcy, 6, 1, pw - 26 - pr, glint);
    cloudScroll(c, pw - 20, pcy, 6, -1, pw - 26 - pr, glint);

    // 2. Outer 2px gilded plaque frame border catching the exact same sweeping morning-daylight sheen
    rect(c, -pw, py0, pw, py1, (X, Y, lx, ly) => {
      const e = Math.min(pw - Math.abs(lx), ly - py0, py1 - ly);
      if (e >= 2.0) return 0;
      return glint(X, Y, lx, ly);
    });
  },
});
