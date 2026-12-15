// The camera: follows her with a look-ahead, takes its framing (zoom, feet row, horizon)
// from tracks keyed to where she is (never to a clock), eases between them and rests where the
// framing puts it (lane C 10-19: no snapping to authored levels; Dex "remove zoom levels
// entirely"), shakes and punches for hits, and cuts to the close band (2x) on demand.

import { FRAME_H, INTERIOR_Y, ZOOMS, H } from "./config.ts";
import { planeArtScale, planeScale, type CamState } from "./render/view.ts";
import type { CamKey, CamTrack } from "./world/types.ts";

export const DEFAULT_KEY: Required<Omit<CamKey, "x" | "fixX" | "fixY" | "pin">> = {
  zoom: 1,
  anchor: 0.66,
  horizon: 0.38,
  lead: 0.07,
};

const smooth = (t: number): number => t * t * (3 - 2 * t);

export interface Framing {
  zoom: number;
  anchor: number;
  horizon: number;
  lead: number;
  fixX: number | null;
  fixY: number | null;
  /** A world x pinned to a fraction of the frame's width (resolved by the camera against its width). */
  pin: { x: number; at: number } | null;
  /** World x the frame's edges stay within (a room's walls, the world's ends). */
  bounds: [number, number] | null;
  /** (rfinish round 4) A cinematic's own shot (R's): its zoom as given, reduced motion too (its held framings and
   * cuts are its own, not snapped to the play levels). */
  exact?: boolean;
}

/** Framing from the active tracks at x (tracks blend in over their first and last keys). */
export function framingAt(tracks: readonly CamTrack[], x: number, flags: (f: string) => boolean, y = 0): Framing {
  const out: Framing = { ...DEFAULT_KEY, fixX: null, fixY: null, pin: null, bounds: null };
  for (const t of tracks) {
    if (x < t.x0 || x > t.x1) continue;
    if ((t.y0 !== undefined && y < t.y0) || (t.y1 !== undefined && y > t.y1)) continue;
    // outdoor tracks without a band stay above the interiors' band
    if (t.y0 === undefined && y > INTERIOR_Y) continue;
    if (t.unless && flags(t.unless)) continue;
    if (t.when && !flags(t.when)) continue;
    const ks = t.keys;
    if (!ks.length) continue;
    let a = ks[0]!, b = ks[0]!, u = 0;
    if (x <= ks[0]!.x) { a = b = ks[0]!; }
    else if (x >= ks[ks.length - 1]!.x) { a = b = ks[ks.length - 1]!; }
    else {
      for (let i = 1; i < ks.length; i++) {
        if (ks[i]!.x >= x) {
          a = ks[i - 1]!; b = ks[i]!;
          u = smooth((x - a.x) / Math.max(1, b.x - a.x));
          break;
        }
      }
    }
    const mix = (k: keyof typeof DEFAULT_KEY): number => {
      const va = a[k] ?? out[k], vb = b[k] ?? out[k];
      return va + (vb - va) * u;
    };
    // zoom blends in log space, so a pull-back feels even
    const za = a.zoom ?? out.zoom, zb = b.zoom ?? out.zoom;
    out.zoom = Math.exp(Math.log(za) + (Math.log(zb) - Math.log(za)) * u);
    out.anchor = mix("anchor");
    out.horizon = mix("horizon");
    out.lead = mix("lead");
    const fx = a.fixX !== undefined && b.fixX !== undefined ? a.fixX + (b.fixX - a.fixX) * u : (u < 0.5 ? a.fixX : b.fixX) ?? null;
    out.fixX = fx;
    const fy = a.fixY !== undefined && b.fixY !== undefined ? a.fixY + (b.fixY - a.fixY) * u : (u < 0.5 ? a.fixY : b.fixY) ?? null;
    out.fixY = fy;
    out.bounds = t.bounds ?? null;
    out.pin = a.pin && b.pin
      ? { x: a.pin.x + (b.pin.x - a.pin.x) * u, at: a.pin.at + (b.pin.at - a.pin.at) * u }
      : (u < 0.5 ? a.pin : b.pin) ?? null;
  }
  return out;
}

/**
 * Adapts a framing to the active frame's aspect and height so major landmarks (the wading Walker
 * and the floating sky palaces on Kagami) never slice off the top edge and narrow portrait screens
 * get a wider playable sightline. In website Way-4 embed mode (`?embed=site`), adds safe top
 * headroom for the sticky website navbar while keeping `anchor` locked to the page's jetty deck
 * so the static-to-live swap has zero vertical jump. Exact cinematic shots (`f.exact`) and wide
 * vistas pass through untouched; standalone 16:9 desktop zoom stays exact.
 */
export function adaptFraming(f: Framing, W: number, Hf: number, topInset?: number, py?: number): Framing {
  if (f.exact || W <= 0 || Hf <= 0) return f;
  let zoom = f.zoom;
  let anchor = f.anchor;
  let horizon = f.horizon;
  let lead = f.lead;
  const aspect = W / Hf;
  const embedSite = topInset === undefined
    && typeof window !== "undefined"
    && window.parent !== window
    && new URLSearchParams(window.location.search).get("embed") === "site";
  // Safe top inset in logical frame px when framed beneath the website's sticky `.hdr` in Way-4
  // (`html.cine` is toggled on exclusively while Way-4 holds the bottom jetty window under `.hdr`).
  const way4Embed = embedSite
    && typeof document !== "undefined"
    && document.documentElement.classList.contains("cine");
  let navInset = 0;
  if (topInset !== undefined) {
    navInset = Math.max(0, topInset);
  } else if (way4Embed) {
    let hdrCss = 66;
    try {
      const b = window.parent?.document?.querySelector<HTMLElement>(".hdr")?.getBoundingClientRect().bottom ?? 0;
      if (b >= 36 && b <= 110) hdrCss = Math.ceil(b);
    } catch { /* cross-origin fallback keeps 66 CSS px */ }
    const vh = Math.max(360, window.innerHeight || Hf);
    navInset = Math.max(20, Math.min(96, Math.round(hdrCss * (Hf / vh))));
  }
  // Portrait viewports: pull out smoothly so horizontal sightline opens from ~4 H to ~6.4 H
  // without shrinking Zhusha into specks, and soften look-ahead so she stays well-centred.
  // During fixed-arena Prize Court boss bouts (`fixX !== null && anchor >= 0.72`), pull out slightly
  // wider (~8.2 H) to show the entire drawn red rope ring, Lion, and HP scroll together, and lift
  // the floor anchor to 0.62 so the fighting arena sits safely above portrait touch controls.
  if (aspect < 1 && zoom > 0.35) {
    const portraitBout = f.fixX !== null && f.pin === null && zoom >= 0.8 && anchor >= 0.72;
    if (portraitBout) {
      const k = Math.max(0.47, Math.min(0.62, 0.22 + 0.62 * aspect));
      zoom = Math.max(0.28, zoom * k);
      anchor = 0.68;
      // Keep the floating Bell sky palace cleanly below the top-right 44x44 mobile speaker pill
      // (y = 14..58 px + 6 px outer ring/shadow) plus bob headroom (~6 px), while preserving upper cumulus cloud fill.
      const sSky = planeScale(0.02, zoom), gSky = planeArtScale(0.02, zoom);
      const kSky = sSky / zoom;
      const reqHorizon = (84 + 336 * gSky - kSky * anchor * Hf) / Math.max(1, (1 - kSky) * Hf);
      horizon = Math.min(0.59, Math.max(horizon, reqHorizon));
      lead = 0;
    } else {
      const k = Math.max(0.55, Math.min(1, 0.32 + 0.68 * aspect));
      zoom = Math.max(0.28, zoom * k);
      lead *= Math.max(0.35, aspect);
    }
  }
  // Low-horizon outdoor Kagami framing: ensure headroom for both the far Walker (274 px above
  // wl_far) and the sky palaces (Bell 358 px / Drum 361 px above wl_sky) while keeping Zhusha's
  // lake reflection comfortably inside the frame. Smoothly fades out as horizon approaches 0.38
  // (Gate Road / Palace / interiors are unaffected). In site-embed Way-4 mode (`navInset > 0`),
  // also covers integerFrames k=1 zoom up to 2.25 (e.g. zoom=2.0 on 1080p/900p/768p), adds
  // ~24 CSS px open sky below the sticky navbar, and locks `anchor` for a 0 px swap jump.
  const kagamiMix = navInset > 0
    ? Math.max(0, Math.min(1, (0.48 - horizon) / 0.08))
    : Math.max(0, Math.min(1, (0.38 - horizon) / 0.08));
  const maxKagamiZoom = navInset > 0 ? 2.25 : 1.25;
  const maxKagamiAnchor = navInset > 0 ? 0.84 : 0.78;
  if (kagamiMix > 0 && anchor < maxKagamiAnchor && zoom <= maxKagamiZoom) {
    const sSky = planeScale(0.02, zoom), gSky = planeArtScale(0.02, zoom);
    const sFar = planeScale(0.08, zoom), gFar = planeArtScale(0.08, zoom);
    const kSky = sSky / zoom, kFar = sFar / zoom;
    const skyMargin = navInset > 0 ? Math.max(12, Math.round(navInset * 0.36)) : 18;
    const farMargin = navInset > 0 ? Math.max(24, Math.round(navInset * 0.68)) : 48;
    const skyH = navInset > 0 ? 361 : 358;
    const lakeDrop = navInset > 0 ? 58 : 0;
    const reqSky = (skyH * gSky + skyMargin + navInset - lakeDrop * sSky) / Hf;
    const reqFar = (274 * gFar + farMargin + navInset - lakeDrop * sFar) / Hf;
    const hSky = (reqSky - kSky * anchor) / (1 - kSky);
    const hFar = (reqFar - kFar * anchor) / (1 - kFar);
    const maxHorizon = navInset > 0 ? 0.62 : Hf <= 760 ? 0.475 : 0.47;
    const maxAnchor = Hf <= 760 ? 0.715 : 0.725;
    const targetH = Math.min(maxHorizon, Math.max(horizon, hSky, hFar));
    const lift = (targetH - horizon) * kagamiMix;
    horizon += lift;
    if (navInset === 0) anchor = Math.min(maxAnchor, anchor + lift * 0.28);
  }
  // Shorter viewports (< 864 px tall, e.g. 1366x768 laptop or 844x390 landscape phone): recover
  // upper architectural headroom in non-Kagami zones (Watchtower, Palace wing, Hall gallery, Court)
  // while leaving >= 864 px desktops and Kagami's lake reflection margin completely untouched.
  if (Hf < FRAME_H && kagamiMix < 1 && zoom >= 0.7 && zoom <= 1.25 && anchor >= 0.6 && anchor < 0.84) {
    const shortFrac = (FRAME_H - Hf) / FRAME_H;
    anchor = Math.min(0.84, anchor + (1 - kagamiMix) * shortFrac * 0.58);
  }
  // Upper-world Sky Palace headroom (Round 22 S1, synced w/ @sky #449): on 2560x1440@2x (1280x720),
  // 1366x768, and 1600x900, ensure Bell & Drum Sky Palaces (358/361 sky-px above LAKE_Y=62.6 H) keep
  // clean blue-sky headroom (+14..17 logical px even at peak bob) across all 9 upper-world realms
  // without altering Play-plane geometry, 1920x1080, 844x390 landscape phones, Way-4, or lowlands.
  if (navInset === 0 && py !== undefined && Hf >= 600 && zoom >= 0.45 && zoom <= 1.25) {
    const skyMix = Math.max(0, Math.min(1, (92 * H - py) / (10 * H)));
    if (skyMix > 0) {
      const sSky = planeScale(0.02, zoom), gSky = planeArtScale(0.02, zoom), kSky = sSky / zoom;
      const hReq = (361 * gSky + 14 - (62.6 * H - py) * sSky - anchor * Hf * kSky) / Math.max(1, (1 - kSky) * Hf);
      const targetH = Math.min(0.58, Math.max(horizon, hReq));
      horizon += (targetH - horizon) * skyMix;
    }
  }
  if (zoom === f.zoom && anchor === f.anchor && horizon === f.horizon && lead === f.lead) return f;
  return { ...f, zoom, anchor, horizon, lead };
}

export class Camera {
  cx = 0;
  cy = 0;
  zoom = 1;
  anchor = DEFAULT_KEY.anchor;
  horizon = DEFAULT_KEY.horizon;
  W = 1536;
  H = FRAME_H;
  /** 0..1 close band (R's dive and stamp, the opening's first frame). */
  closeup = 0;
  private closeTarget = 0;
  /** Hit punch (lens zoom added in the presenter). */
  punch = 0;
  private punchTarget = 0;
  private shakeAmp = 0;
  private shakeT = 0;
  shakeX = 0;
  shakeY = 0;
  /** Seconds the framing target has been still (a held framing eases in faster). */
  private still = 0;
  private lastTargetZoom = 1;
  private lookX = 0;
  reducedMotion = false;
  /** Count of held-level cuts (reduced motion), so the game can cross-fade them. */
  cuts = 0;
  /** The zoom the framing asks for (before snapping), for debug. */
  wantZoom = 1;
  /** Whether the frame is at an authored level (plates drawn 1:1). */
  atLevel = true;

  /** Snaps to a framing at once (spawns, reloads). */
  snap(px: number, py: number, f: Framing, facing: number): void {
    const eff = adaptFraming(f, this.W, this.H, undefined, f.fixY ?? py);
    const adapted = Math.abs(eff.zoom - f.zoom) > 1e-4;
    this.zoom = this.reducedMotion && !eff.exact && !adapted
      ? (eff.zoom >= 1.5 ? 2 : eff.zoom >= 0.75 ? 1 : eff.zoom >= 0.3 ? 0.5 : 0.125)
      : eff.zoom;
    this.anchor = eff.anchor;
    this.horizon = eff.horizon;
    this.lookX = facing * eff.lead * this.W / Math.min(1, this.zoom);
    this.cx = this.bounded(this.fixedX(eff, px) ?? px + this.lookX, eff);
    this.cy = eff.fixY ?? py;
  }

  /**
   * Puts the frame exactly here (the opening's camera, time-locked to the music: opening/timeline.ts). cx is the
   * world x at the frame's centre, her feet (py) sit on the anchor row. The next update() eases on from it.
   */
  set(s: { zoom: number; anchor: number; horizon: number; cx: number }, px: number, py: number): void {
    this.zoom = s.zoom;
    this.anchor = s.anchor;
    this.horizon = s.horizon;
    this.cx = s.cx;
    this.cy = py;
    this.lookX = s.cx - px;
    this.wantZoom = s.zoom;
    this.lastTargetZoom = s.zoom;
    this.still = 0;
    this.closeup = this.closeTarget = 0;
    this.atLevel = ZOOMS.some((z) => Math.abs(z - this.zoom) < 1e-4);
  }

  /** A camera centre kept half a frame inside the framing's bounds (centred when the room is narrower). */
  private bounded(x: number, f: Framing): number {
    if (!f.bounds) return x;
    const [b0, b1] = f.bounds;
    const half = this.W / 2 / f.zoom;
    if (b1 - b0 <= half * 2) return (b0 + b1) / 2;
    return Math.min(b1 - half, Math.max(b0 + half, x));
  }

  /** The framing's fixed camera x, if any (a pin uses the zoom the framing settles at). */
  private fixedX(f: Framing, px?: number): number | null {
    if (f.pin) return f.pin.x - (f.pin.at - 0.5) * this.W / f.zoom;
    if (f.fixX !== null && px !== undefined && !f.exact) {
      // Keep Zhusha and nearby [F] prompts visibly inside the frame when walking toward the outer
      // edge of a fixed-center zone (Yuemen ring leg-stair & needle exit on 1366/1536 desktops,
      // East Pavilion approach, or portrait Prize Court bouts), locking back onto fixX in the centre.
      const half = this.W / 2 / f.zoom;
      const pad = Math.min(half * 0.35, 1.35 * H);
      if (px < f.fixX - half + pad) return px + half - pad;
      if (px > f.fixX + half - pad) return px - half + pad;
    }
    return f.fixX;
  }

  /** One 60 Hz tick. px, py: her feet. */
  update(px: number, py: number, facing: number, vx: number, f: Framing, dt = 1 / 60): void {
    const eff = adaptFraming(f, this.W, this.H, undefined, f.fixY ?? py);
    // the close band overrides the framing's zoom
    this.closeup += (this.closeTarget - this.closeup) * (this.closeTarget > this.closeup ? 0.22 : 0.12);
    if (Math.abs(this.closeTarget - this.closeup) < 0.002) this.closeup = this.closeTarget;
    const want = eff.zoom;
    // (lane C 10-19, Dex: "remove zoom levels entirely") no rest snapping: the zoom settles where the framing puts it;
    // the painted plate levels are only the renderer's hidden optimisation (in-between zooms are reduced crisply)
    if (Math.abs(want - this.lastTargetZoom) > 1e-4) this.still = 0;
    else this.still += dt;
    this.lastTargetZoom = want;
    this.wantZoom = want;
    let zTarget = want * (1 - this.closeup) + 2 * this.closeup;
    if (this.reducedMotion) {
      // no zoom swings: hold viewport-adapted framings (portrait mobile / navbar-inset Way-4) and cut cleanly
      // across the four calm held levels (2, 1, 0.5 vistas, 0.125 widest) with cross-fade; exact shots stay exact
      const adapted = Math.abs(eff.zoom - f.zoom) > 1e-4 && this.closeup < 1e-3;
      if (!eff.exact && !adapted) {
        zTarget = zTarget >= 1.5 ? 2 : zTarget >= 0.75 ? 1 : zTarget >= 0.3 ? 0.5 : 0.125;
      }
      if (Math.abs(zTarget - this.zoom) > 1e-4) {
        this.zoom = zTarget;
        this.cuts++;
      }
    } else {
      // zoom eases in log space; a held framing settles within ~150 ms
      const lz = Math.log(this.zoom), lt = Math.log(zTarget);
      const rate = this.still > 0.25 ? 0.2 : 0.09;
      this.zoom = Math.abs(lt - lz) < 1e-4 ? zTarget : Math.exp(lz + (lt - lz) * rate);
    }
    this.atLevel = ZOOMS.some((z) => Math.abs(z - this.zoom) < 1e-4);
    this.anchor += (eff.anchor - this.anchor) * 0.06;
    if (Math.abs(eff.anchor - this.anchor) < 1e-5) this.anchor = eff.anchor;
    this.horizon += (eff.horizon - this.horizon) * 0.06;
    if (Math.abs(eff.horizon - this.horizon) < 1e-5) this.horizon = eff.horizon;
    // follow: a look-ahead toward her facing that grows at a run
    const zEff = Math.min(1, this.zoom);
    const lead = (eff.lead * facing + 0.03 * Math.max(-1, Math.min(1, vx / 3.2))) * this.W / zEff;
    this.lookX += (lead - this.lookX) * 0.035;
    const fixed = this.fixedX(eff, px);
    // the target is kept inside the bounds; the camera eases toward it, so it slows into a wall
    const tx = this.bounded(fixed ?? px + this.lookX, eff);
    const ty = eff.fixY ?? py;
    this.cx += (tx - this.cx) * (fixed !== null ? 0.05 : 0.1);
    // vertical: a dead zone so small hops do not move the frame
    const dz = 0.55 * H;
    const dy = ty - this.cy;
    if (eff.fixY !== null) this.cy += dy * 0.05;
    // (far behind, in a long drop, it catches up harder so she never leaves the frame)
    else if (Math.abs(dy) > dz) this.cy += (dy - Math.sign(dy) * dz) * (Math.abs(dy) > 3 * H ? 0.3 : 0.12);
    else this.cy += dy * 0.01;
    if (Math.abs(ty - this.cy) < 0.05) this.cy = ty;
    // shake and punch
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = this.reducedMotion ? 0 : this.shakeAmp * Math.max(0, this.shakeT / 0.3);
      this.shakeX = Math.round((Math.random() * 2 - 1) * a);
      this.shakeY = Math.round((Math.random() * 2 - 1) * a);
    } else this.shakeX = this.shakeY = 0;
    this.punch += (this.punchTarget - this.punch) * (this.punchTarget > this.punch ? 0.35 : 0.09);
    this.punchTarget *= 0.8;
  }

  setCloseup(on: boolean): void {
    this.closeTarget = on ? 1 : 0;
  }

  // --- the lab's Feel calls these
  shake(amp: number, dur: number): void {
    if (this.reducedMotion) return;
    this.shakeAmp = Math.max(this.shakeAmp * Math.max(0, this.shakeT / 0.3), amp);
    this.shakeT = Math.max(this.shakeT, dur / 60);
  }

  zoomPunch(steps: number): void {
    if (this.reducedMotion) return;
    this.punchTarget = Math.min(0.12, this.punchTarget + 0.035 * steps);
  }

  state(): CamState {
    return { cx: this.cx + this.shakeX, cy: this.cy + this.shakeY, zoom: this.zoom, anchor: this.anchor, horizon: this.horizon, W: this.W, H: this.H };
  }
}

/** The authored zoom level nearest to z (in log space). */
export function nearestLevel(z: number): number {
  let best: number = ZOOMS[0], d = Infinity;
  for (const l of ZOOMS) {
    const v = Math.abs(Math.log(l) - Math.log(z));
    if (v < d) { d = v; best = l; }
  }
  return best;
}
