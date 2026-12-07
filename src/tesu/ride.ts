// Ropeways (GDK A.3: Shanshui's Silk Line). Two cars hang from one cable, one at each station;
// boarding one sends it to the far end while its partner comes the other way, passing midway.
// She rides with controls held: each tick the car moves along the cable and she stands on its
// floor (a small stand-in world for the player's physics, so she idles in the car as on ground).

import type { Body } from "../lab/game/world.ts";
import type { RideDef, SpriteDef, Usable } from "./world/types.ts";

/** Horizontal step-out offset on arrival so Zhusha steps cleanly onto the station deck clear of the docked cabin, gantry & bollards. */
export function alightOffset(rideId: string, dir: 1 | -1, unitH = 96): number {
  if (rideId !== "silk-line") return 0;
  // Kumoji upper station (dir = 1): steps onto open station apron (264.55 H) clear of cabin (263.14 H), gantry anchor (263.64 H) & bollard (263.95 H)
  // Hoai Pho lower station (dir = -1): steps onto east-quay (202.85 H) clear of cabin (203.56 H) & mooring post (203.25 H)
  return (dir === 1 ? 1.95 : -1.25) * unitH;
}

/**
 * World-space `[x, y]` anchor for a usable's `[F]` prompt cap so it centers cleanly over its feature
 * without covering lift cables, slate roof tiles, the Kumoji terminal gantry, or the Hall nook's blue noren crest.
 */
export function promptAnchor(u: Pick<Usable, "id" | "x0" | "x1" | "y0" | "y1" | "action">, unitH = 96): [number, number] {
  const cx = (u.x0 + u.x1) / 2;
  if (u.id === "lift-top") return [cx - 34.5, u.y1 - 226];
  if (u.id === "lift-low") return [cx - 50, u.y1 - 140];
  if (u.id === "silk-line-top") return [u.x0 + 0.5 * unitH, u.y1 - 260];
  if (u.id === "skywell-lift-top") return [cx, u.y1 - 202];
  if (u.id === "kite-station") return [u.x0 + 0.12 * unitH, u.y1 - 134];
  if (u.id === "yuemen-leg-stair") return [cx, u.y0 - 36];
  if (u.id === "docs-shelf") return [u.x0 + 1.03 * unitH, u.y0 - 4];
  if (u.action.kind === "panel" && u.action.panel === "art" && u.y1 > 288 * unitH) {
    return [u.x1 + 14, u.y0 + 0.64 * unitH];
  }
  return [cx, u.y0];
}

export interface RideHost {
  sprite(id: string): SpriteDef | undefined;
}

/** The point at a share (0..1) of the way along a polyline, by length. */
export function along(pts: readonly number[], u: number): [number, number] {
  let len = 0;
  for (let i = 2; i < pts.length; i += 2) len += Math.hypot(pts[i]! - pts[i - 2]!, pts[i + 1]! - pts[i - 1]!);
  let d = Math.max(0, Math.min(1, u)) * len;
  for (let i = 2; i < pts.length; i += 2) {
    const sl = Math.hypot(pts[i]! - pts[i - 2]!, pts[i + 1]! - pts[i - 1]!);
    if (d <= sl || i === pts.length - 2) {
      const k = sl > 0 ? Math.min(1, d / sl) : 0;
      return [pts[i - 2]! + (pts[i]! - pts[i - 2]!) * k, pts[i - 1]! + (pts[i + 1]! - pts[i - 1]!) * k];
    }
    d -= sl;
  }
  return [pts[0]!, pts[1]!];
}

/**
 * Share of the way along a ride `t` seconds after leaving, of `secs` in all: it eases out of
 * the station over the first few seconds, runs even, and eases into the other one.
 */
export function rideShare(t: number, secs: number): number {
  const ta = Math.min(3, secs / 4);
  const v = 1 / (secs - ta);
  if (t <= 0) return 0;
  if (t >= secs) return 1;
  if (t < ta) return (0.5 * v * t * t) / ta;
  if (t < secs - ta) return v * (t - ta / 2);
  const r = secs - t;
  return 1 - (0.5 * v * r * r) / ta;
}

/** A slide's timing: the time (s) at which each sampled share of the way is reached. */
export function slideTable(pts: readonly number[], secs: number, min: number, gain: number, H: number): { t: number[]; u: number[] } {
  const seg: number[] = [];
  let len = 0;
  for (let i = 2; i < pts.length; i += 2) { const l = Math.hypot(pts[i]! - pts[i - 2]!, pts[i + 1]! - pts[i - 1]!); seg.push(l); len += l; }
  const n = Math.max(2, Math.ceil(len / (H / 4)));
  const t: number[] = [0], u: number[] = [0];
  let v = min * H, time = 0;
  for (let k = 1; k <= n; k++) {
    // the slope where this step lies (drop over run, downhill positive)
    let d = (len * (k - 0.5)) / n, i = 0;
    while (i < seg.length - 1 && d > seg[i]!) { d -= seg[i]!; i++; }
    const dx = Math.abs(pts[i * 2 + 2]! - pts[i * 2]!), dy = pts[i * 2 + 3]! - pts[i * 2 + 1]!;
    const want = (min + gain * Math.max(0, dy / Math.max(1, dx))) * H;
    // speed builds up on a drop and eases off on the level, over a few H
    v += (want - v) * 0.12;
    time += len / n / v;
    t.push(time);
    u.push(k / n);
  }
  const k = secs / time;
  return { t: t.map((x) => x * k), u };
}

interface Riding {
  def: RideDef;
  dir: 1 | -1;
  /** Which of the two cars she is in. */
  car: 0 | 1;
  t: number;
}

export class Rides {
  /** Each ride's first car, as a share of the way up (0 at the low station); the second is at 1 minus it. */
  private at = new Map<string, number>();
  active: Riding | null = null;
  /** The car's floor under her (world px), while riding. */
  private floor: [number, number] = [0, 0];

  private readonly defs: readonly RideDef[];
  private readonly host: RideHost;
  private slides = new Map<string, { t: number[]; u: number[] }>();

  constructor(defs: readonly RideDef[], host: RideHost, H = 96) {
    this.defs = defs;
    this.host = host;
    for (const d of defs) if (d.slide) this.slides.set(d.id, slideTable(d.pts, d.secs, d.slide.min, d.slide.gain, H));
    for (const d of defs) {
      this.at.set(d.id, 0);
      this.placeCars(d);
    }
  }

  /** Where a car hangs (its cable point), by ride and car. */
  carAt(id: string, car: 0 | 1): [number, number] {
    const d = this.defs.find((r) => r.id === id)!;
    const u = this.at.get(id) ?? 0;
    return along(d.pts, car === 0 ? u : 1 - u);
  }

  /** Boards the car waiting at this end (dir 1: the low station, going up). */
  board(id: string, dir: 1 | -1, b: Body): boolean {
    if (this.active) return false;
    const def = this.defs.find((r) => r.id === id);
    if (!def) return false;
    if (def.oneWay && dir !== 1) return false;
    if (def.oneWay) this.at.set(id, 0);
    const u = this.at.get(id) ?? 0;
    // the car at her station: share 0 at the low end, 1 at the high end
    const here = dir === 1 ? 0 : 1;
    const car: 0 | 1 = Math.abs(u - here) < 1e-6 ? 0 : 1;
    this.active = { def, dir, car, t: 0 };
    this.carry(b);
    return true;
  }

  /** Her car's share of the way up. */
  private share(r: Riding): number {
    const tab = this.slides.get(r.def.id);
    let s: number;
    if (tab) {
      // where the slide's timing puts her now
      const { t, u } = tab;
      if (r.t >= t[t.length - 1]!) s = 1;
      else {
        let i = 1;
        while (t[i]! < r.t) i++;
        s = u[i - 1]! + ((u[i]! - u[i - 1]!) * (r.t - t[i - 1]!)) / Math.max(1e-6, t[i]! - t[i - 1]!);
      }
    } else s = rideShare(r.t, r.def.secs);
    return r.dir === 1 ? s : 1 - s;
  }

  /** How steep the way is under her now (drop over run, downhill positive), for the ride's feel. */
  slope(): number {
    const r = this.active;
    if (!r) return 0;
    const s = this.share(r), e = Math.min(1, s + 0.004);
    const [x0, y0] = along(r.def.pts, s), [x1, y1] = along(r.def.pts, e);
    return (y1 - y0) / Math.max(1, Math.abs(x1 - x0));
  }

  /** Instantaneous travel vector `[dx, dy]` (world px over a short lookahead) along the active ride's true direction. */
  direction(): [number, number] {
    const r = this.active;
    if (!r) return [0, 0];
    const s0 = this.share(r);
    const s1 = Math.max(0, Math.min(1, s0 + r.dir * 0.01));
    const [x0, y0] = along(r.def.pts, s0), [x1, y1] = along(r.def.pts, s1);
    return [x1 - x0, y1 - y0];
  }

  /** One sim tick of the ride: the cars move, she is carried. Returns the ride when it has arrived. */
  tick(b: Body): Riding | null {
    const r = this.active;
    if (!r) return null;
    r.t += 1 / 60;
    const s = this.share(r);
    this.at.set(r.def.id, r.car === 0 ? s : 1 - s);
    this.placeCars(r.def);
    this.carry(b);
    if (r.t >= r.def.secs) {
      this.active = null;
      // a one-way ride's car goes back to wait at its first station
      if (r.def.oneWay) {
        this.at.set(r.def.id, 0);
        this.placeCars(r.def);
      }
      return r;
    }
    return null;
  }

  /** She stands in her car: carried along (x) and locked onto its floor (y) with 0px cable gap and 0px floor jitter. */
  private carry(b: Body): void {
    const r = this.active;
    if (!r) return;
    const [x, y] = along(r.def.pts, this.share(r));
    this.floor = [x, y + r.def.hang];
    b.x = x;
    b.vx = 0;
    if (b.grounded || b.y > this.floor[1]) {
      b.y = this.floor[1];
      b.vy = 0;
      b.grounded = true;
    }
  }

  private placeCars(d: RideDef): void {
    const u = this.at.get(d.id) ?? 0;
    d.cars.forEach((id, i) => {
      const [x, y] = along(d.pts, i === 0 ? u : 1 - u);
      for (const s of [this.host.sprite(id), this.host.sprite(`${id}:front`)]) {
        if (!s) continue;
        s.x = x;
        s.y = y;
      }
    });
  }

  /** The player's physics while riding: the car's floor is the only ground, and it carries her. */
  readonly world = {
    move: (b: Body, _dx: number, dy: number): { landed: boolean } => {
      const fy = this.floor[1];
      const was = b.grounded;
      if (b.y + dy >= fy) {
        b.y = fy;
        b.vy = 0;
        b.grounded = true;
        return { landed: !was };
      }
      b.y += dy;
      b.grounded = false;
      return { landed: false };
    },
  };
}
