// The cast in Tesu until their art exists (Dex 10-18: "white placeholder boxes at player height"): every
// world sprite listed in cast.json is drawn here instead of by its painter, as a plain white box standing at
// Zhusha's drawn height (H x charScale), with an ink outline and an eye on the side it faces; the code that
// drives the sprite (court.ts: frame, flip, hidden, the entrance's reveal, the hit's white) drives the box.
// When a character's 128 px art lands in public/assets/cast/<who>/<slot>/ (the same sprite contract as
// hers) and cast.json maps the sprite's frame to that slot, the art is drawn instead, at the same scale.

import castRaw from "./cast.json?raw";
import type { RGB } from "../../lab/engine/renderer.ts";
import type { WorldRenderer } from "../../world/render/renderer.ts";
import { SpriteRenderer } from "../render/sprites.ts";
import { H } from "../config.ts";
import type { SpriteDef } from "../world/types.ts";
import { drawArt, loadSlot, type Slot } from "../zhusha/anims.ts";
import { drawingIndex } from "../zhusha/contract.ts";
import { ART_PX, BODY_H } from "../zhusha/controller.ts";
import type { PlayView } from "../zhusha/units.ts";
import {
  CAST_AURAS, castAuraParticles, npcBox, npcProximityPose, npcSlot, npcZoneTint, pickNpcWhisper,
  SPIRIT_BACKDROPS, spiritBackdropBands, validateCast,
  type ActiveWhisper, type AuraParticle, type BackdropBand, type CastAuraKind, type CastAuraSpec,
  type CastEntry, type SpiritBackdropSpec, type WhisperCandidate,
} from "./boxes.ts";
export {
  CAST_AURAS, castAuraParticles, npcZoneTint, pickNpcWhisper, SPIRIT_BACKDROPS, spiritBackdropBands,
  type ActiveWhisper, type AuraParticle, type BackdropBand, type CastAuraKind, type CastAuraSpec, type SpiritBackdropSpec,
};

export const CAST = validateCast(JSON.parse(castRaw));

/** Cast slots present at build time: public/assets/cast/<who>/<slot>/anim.json. */
const PRESENT: [string, string][] = Object.keys(import.meta.glob("/public/assets/cast/*/*/anim.json"))
  .map((k) => k.split("/"))
  .map((p): [string, string] => [p[4] ?? "", p[5] ?? ""])
  .filter(([w, s]) => !!w && !!s);

const hex = (s: string): RGB => [parseInt(s.slice(1, 3), 16) / 255, parseInt(s.slice(3, 5), 16) / 255, parseInt(s.slice(5, 7), 16) / 255];
const INK = hex("#1b1922"), PAPER = hex("#fbf8f1"), HURT = hex("#ffd2c8");
const HEART = hex("#e54b6b"), HEART_HI = hex("#ffb8c8"), PURR_GOLD = hex("#f6cf66");

export interface NpcPlayerHint {
  x: number;
  y: number;
  boutBusy?: boolean;
  reducedMotion?: boolean;
}

/** Loads every present cast slot (key "who/slot"); a slot that fails its contract stays the box. */
export async function loadCast(r: WorldRenderer): Promise<Map<string, Slot>> {
  const out = new Map<string, Slot>();
  await Promise.all(PRESENT.map(async ([who, slot]) => {
    try {
      out.set(`${who}/${slot}`, await loadSlot(r, `/assets/cast/${who}/`, slot));
    } catch (e) {
      console.warn(`cast: ${who}/${slot} left as the box:`, e instanceof Error ? e.message : e);
    }
  }));
  return out;
}

export class NpcDraw {
  private readonly defs: { def: SpriteDef; e: CastEntry }[];
  /** Subset of defs that carry a signature ambient aura or spirit backdrop (avoids scanning all 28 NPCs twice/frame). */
  private readonly auraDefs: { def: SpriteDef; e: CastEntry; hasAura: boolean; hasBackdrop: boolean }[];
  /** Pre-computed tapered backdrop bands per static NPC id (zero per-frame array/object allocation). */
  private readonly backdropCache = new Map<string, readonly BackdropBand[]>();
  private readonly ids: Set<string>;
  private readonly art: Map<string, Slot>;
  /** When each NPC's current slot started (a one-shot clip plays from there). */
  private readonly playing = new Map<string, { key: string; t0: number }>();
  /** Latest proximity reaction snapshot per NPC id (for telemetry & tests). */
  private readonly prox = new Map<string, { facing: 1 | -1; near: boolean; purr: boolean }>();

  constructor(art: Map<string, Slot>, sprites: readonly SpriteDef[]) {
    this.art = art;
    // Only intercept cast sprites that actually have a loaded 128 px cast slot; otherwise let
    // SpriteRenderer paint the world's 1:1 native pixel-art character painters (folk.ts / champions.ts)
    // so no white placeholder boxes appear in Prize Court or the Hall of Works while cast.json stays valid.
    this.defs = sprites
      .filter((s) => {
        const e = CAST.npcs[s.id];
        if (!e) return false;
        return Object.values(e.roles ?? {}).some((slot) => this.art.has(`${e.who}/${slot}`));
      })
      .map((def) => ({ def, e: CAST.npcs[def.id]! }));
    this.auraDefs = this.defs
      .map(({ def, e }) => ({ def, e, hasAura: !!CAST_AURAS[def.id], hasBackdrop: !!SPIRIT_BACKDROPS[def.id] }))
      .filter((d) => d.hasAura || d.hasBackdrop);
    for (const { def, e, hasBackdrop } of this.auraDefs) {
      if (hasBackdrop && !def.path && !def.bob) {
        this.backdropCache.set(def.id, spiritBackdropBands(def.id, def.x, def.y + (e.anchorOffsetY ?? 0)));
      }
    }
    this.ids = new Set(this.defs.map((d) => d.def.id));
  }

  /** Drawn here, not by the sprite renderer. */
  has(sp: SpriteDef): boolean {
    return this.ids.has(sp.id);
  }

  /** Latest proximity reactions for currently near NPCs (used in debug state & verification). */
  proximityState(): Record<string, { facing: 1 | -1; near: boolean; purr: boolean }> {
    const out: Record<string, { facing: 1 | -1; near: boolean; purr: boolean }> = {};
    for (const [id, st] of this.prox) if (st.near) out[id] = st;
    return out;
  }

  /** Picks the single closest canon NPC within ~2.1 H for a floating box-free lore whisper. */
  activeWhisper(
    time: number,
    player: { x: number; y: number; vx?: number; boutBusy?: boolean; suppressed?: boolean; nearUsable?: { x: number; y: number } | null },
  ): ActiveWhisper | null {
    const candidates: WhisperCandidate[] = [];
    for (const { def, e } of this.defs) {
      if (def.hidden || def.plane !== "play") continue;
      if (!def.path && (Math.abs(def.x - player.x) > 4 * H || Math.abs(def.y - player.y) > 3 * H)) continue;
      const pos = SpriteRenderer.position(def, time);
      candidates.push({
        id: def.id,
        who: e.who,
        x: pos.x,
        footY: pos.y + (e.anchorOffsetY ?? 0),
        scale: e.scale ?? 1,
        clipAtY: e.clipAtY,
      });
    }
    return pickNpcWhisper(candidates, player.x, player.y, {
      boutBusy: player.boutBusy,
      suppressed: player.suppressed,
      playerSpeed: Math.abs(player.vx ?? 0),
      bodyH: BODY_H,
      nearUsable: player.nearUsable,
      H,
    });
  }

  /**
   * Draws the NPCs on the play plane's transform for this pass (`view`, as game.ts set it); `reflection`:
   * the lake's mirrored pass (only those that reflect).
   */
  draw(
    r: WorldRenderer,
    view: PlayView,
    time: number,
    reflection = false,
    player?: NpcPlayerHint,
    cam?: { cx: number; cy: number; W: number; H: number; zoom: number },
  ): void {
    const z = cam ? Math.max(0.2, cam.zoom) : 1;
    const halfW = cam ? (cam.W / z) * 0.68 + 220 : Infinity;
    const halfH = cam ? (cam.H / z) * (reflection ? 1.45 : 0.72) + 320 : Infinity;
    for (const { def, e } of this.defs) {
      if (def.hidden || def.plane !== "play" || (reflection && def.reflect === false)) continue;
      if (cam && !def.path && (Math.abs(def.x - cam.cx) > halfW || Math.abs(def.y - cam.cy) > halfH)) continue;
      const pos = SpriteRenderer.position(def, time);
      if (cam && (Math.abs(pos.x - cam.cx) > halfW || Math.abs(pos.y - cam.cy) > halfH)) continue;
      const baseFacing: 1 | -1 = pos.flip ? -1 : 1;
      const react = player
        ? npcProximityPose(def.id, pos.x, pos.y + (e.anchorOffsetY ?? 0), baseFacing, player.x, player.y, time, {
            clipAtY: e.clipAtY,
            boutBusy: player.boutBusy,
            reducedMotion: player.reducedMotion,
          })
        : { facing: baseFacing, near: false, nodY: 0, purr: false };
      if (!reflection) this.prox.set(def.id, { facing: react.facing, near: react.near, purr: react.purr });
      const facing = react.facing;
      const opacity = 1;
      const slotId = npcSlot(e, pos.frame);
      const slot = slotId ? this.art.get(`${e.who}/${slotId}`) : undefined;
      if (slot) {
        const key = `${e.who}/${slotId}`;
        let p = this.playing.get(def.id);
        if (!p || p.key !== key) this.playing.set(def.id, (p = { key, t0: time }));
        // Cozy purr perk-up: hall-cat's ear-twitch & tail-sway animates livelier when Zhusha stands beside it
        const speed = react.purr && !player?.reducedMotion ? 1.45 : 1;
        const t = slot.loop ? time * 60 * speed : (time - p.t0) * 60;
        const artScale = ART_PX * (e.scale ?? 1);
        const dip = e.clipAtY ? 0 : 2 * artScale;
        const footY = pos.y + (e.anchorOffsetY ?? 0) + dip + react.nodY;
        const clipY = e.clipAtY ? pos.y - 3 : (!reflection && view.mirror === null ? pos.y + (e.anchorOffsetY ?? 0) : null);
        const tint = npcZoneTint(pos.x, footY, def.white ?? 0, H, def.id);
        drawArt(r, view, slot, drawingIndex(slot.starts, slot.total, t, slot.loop), pos.x, footY, facing < 0, artScale, {
          opacity,
          clipY,
          tint,
          lit: 0.85,
        });
        if (react.purr && !reflection && view.mirror === null) {
          this.drawCatPurr(r, pos.x, pos.y + (e.anchorOffsetY ?? 0) - Math.round(126 * artScale), time, !!player?.reducedMotion);
        }
        continue;
      }
      this.playing.delete(def.id);
      this.box(r, def, e, pos.x, pos.y, pos.frame, facing, opacity);
    }
    r.flush();
  }

  /** Cozy floating pixel-art crimson heart + golden purr-sparkle above the Hall Reading Nook calico cat. */
  private drawCatPurr(r: WorldRenderer, cx: number, topY: number, time: number, reduced: boolean): void {
    const cycle = reduced ? 0.35 : (time * 0.65) % 1;
    const fade = reduced ? 0.92 : Math.sin(cycle * Math.PI);
    if (fade < 0.08) return;
    const hx = Math.round(cx + 2 + (reduced ? 0 : Math.sin(time * 3.2) * 3));
    const hy = Math.round(topY - 8 - cycle * 12);
    // Crisp 7x6 pixel heart (two lobes + tapering point + 1px highlight)
    r.rect(hx - 3, hy - 2, 2, 2, HEART, 1, fade);
    r.rect(hx + 1, hy - 2, 2, 2, HEART, 1, fade);
    r.rect(hx - 3, hy, 6, 1, HEART, 1, fade);
    r.rect(hx - 2, hy + 1, 4, 1, HEART, 1, fade);
    r.rect(hx - 1, hy + 2, 2, 1, HEART, 1, fade);
    r.rect(hx - 2, hy - 2, 1, 1, HEART_HI, 1, fade);
    // Tiny alternating golden purr-sparkle beside the ears
    const sx = Math.round(cx - 10 + (reduced ? 0 : Math.cos(time * 4.1) * 2));
    const sy = Math.round(topY - 2 - ((cycle + 0.5) % 1) * 9);
    const sf = reduced ? 0.75 : Math.sin(((cycle + 0.5) % 1) * Math.PI) * 0.85;
    if (sf > 0.1) {
      r.rect(sx, sy - 1, 1, 3, PURR_GOLD, 1, sf);
      r.rect(sx - 1, sy, 3, 1, PURR_GOLD, 1, sf);
    }
  }

  /**
   * Draws subtle canon character signature ambient auras (`back` behind NPCs, `front` over NPCs)
   * strictly culled to the active camera view and reducedMotion-safe.
   */
  drawAuras(
    r: WorldRenderer,
    cam: { cx: number; cy: number; W: number; H: number; zoom: number },
    time: number,
    layer: "back" | "front",
    reducedMotion = false,
  ): void {
    if (!this.auraDefs.length) return;
    const z = Math.max(0.25, cam.zoom);
    const halfW = cam.W / z * 0.62 + 120;
    const halfH = cam.H / z * 0.62 + 220;
    let drew = false;
    for (const { def, e, hasAura, hasBackdrop } of this.auraDefs) {
      if (def.hidden || def.plane !== "play") continue;
      const wantBackdrop = layer === "back" && hasBackdrop;
      if (!hasAura && !wantBackdrop) continue;
      if (!def.path && (Math.abs(def.x - cam.cx) > halfW || Math.abs(def.y - cam.cy) > halfH)) continue;
      const posX = def.path || def.bob ? SpriteRenderer.position(def, time).x : def.x;
      const posY = def.path || def.bob ? SpriteRenderer.position(def, time).y : def.y;
      const footY = posY + (e.anchorOffsetY ?? 0);
      if (Math.abs(posX - cam.cx) > halfW || Math.abs(footY - cam.cy) > halfH) continue;
      if (wantBackdrop) {
        const bands = this.backdropCache.get(def.id) ?? spiritBackdropBands(def.id, posX, footY);
        for (const b of bands) {
          r.rect(b.x, b.y, b.w, b.h, b.color, 1, b.alpha);
          drew = true;
        }
      }
      if (hasAura) {
        const pts = castAuraParticles(def.id, posX, footY, time, reducedMotion);
        for (const p of pts) {
          if (p.layer !== layer) continue;
          r.rect(p.x, p.y, p.w, p.h, p.color, 1, p.alpha);
          drew = true;
        }
      }
    }
    if (drew) r.flush();
  }

  /** Grounded cast NPC sole positions for contact shadows & foreground ground-lip overdraw (viewport-culled, optional target array reuse). */
  groundedFeet(
    time: number,
    cam?: { cx: number; cy: number; W: number; H: number; zoom: number },
    out: { id: string; x: number; y: number; halfW: number }[] = [],
  ): { id: string; x: number; y: number; halfW: number }[] {
    out.length = 0;
    const z = cam ? Math.max(0.2, cam.zoom) : 1;
    const halfW = cam ? (cam.W / z) * 0.65 + 180 : Infinity;
    const halfH = cam ? (cam.H / z) * 0.68 + 240 : Infinity;
    for (const { def, e } of this.defs) {
      if (def.hidden || def.plane !== "play" || e.clipAtY) continue;
      if (cam && !def.path && (Math.abs(def.x - cam.cx) > halfW || Math.abs(def.y - cam.cy) > halfH)) continue;
      const x = def.path || def.bob ? SpriteRenderer.position(def, time).x : def.x;
      const y = def.path || def.bob ? SpriteRenderer.position(def, time).y : def.y;
      if (cam && (Math.abs(x - cam.cx) > halfW || Math.abs(y - cam.cy) > halfH)) continue;
      out.push({ id: def.id, x, y: y + (e.anchorOffsetY ?? 0), halfW: Math.round(e.w * BODY_H * 0.55 * (e.scale ?? 1)) });
    }
    return out;
  }

  /**
   * The white box, built like hers (zhusha/draw.ts): the paper is the body, w x h from its feet up; the ink outline
   * lies 2 px outside it; horizontal slices so a lean shears it in whole pixels; the eye on its facing side.
   */
  private box(r: WorldRenderer, def: SpriteDef, e: CastEntry, x: number, y: number, frame: number, facing: 1 | -1, opacity: number): void {
    const { w, h, lean } = npcBox(e, BODY_H, frame);
    const o = 2, n = 8, sh = h / n;
    const fill = (def.white ?? 0) > 0.5 ? HURT : PAPER;
    // the entrance's reveal: the share of its width shown, left to right on screen
    const left = x - w / 2 - o, reveal = Math.max(0, Math.min(1, def.reveal ?? 1));
    const right = left + (w + 2 * o) * reveal;
    if (right <= left) return;
    const span = (x0: number, x1: number, y0: number, y1: number, c: RGB): void => {
      const a = Math.round(x0), b = Math.round(Math.min(x1, right)), t = Math.round(y0), u = Math.round(y1);
      if (b > a && u > t) r.rect(a, t, b - a, u - t, c, 1, opacity);
    };
    const shift = (k: number): number => Math.round(lean * facing * k);
    // ink: the slices one outline wider, and a band under the feet and over the head
    for (let i = 0; i < n; i++) span(x - w / 2 - o + shift(sh * (i + 0.5)), x + w / 2 + o + shift(sh * (i + 0.5)), y - sh * (i + 1), y - sh * i, INK);
    span(x - w / 2 - o, x + w / 2 + o, y, y + o, INK);
    span(x - w / 2 - o + shift(h), x + w / 2 + o + shift(h), y - h - o, y - h, INK);
    // the paper
    for (let i = 0; i < n; i++) span(x - w / 2 + shift(sh * (i + 0.5)), x + w / 2 + shift(sh * (i + 0.5)), y - sh * (i + 1), y - sh * i, fill);
    // the eye, near the front of the box on the side it faces
    const ew = Math.max(2, Math.round(0.05 * BODY_H)), eh = Math.max(2, Math.round(0.04 * BODY_H));
    const ex = x + facing * (w / 2 - Math.max(4, 0.09 * BODY_H)) + shift(h * 0.82) - ew / 2;
    span(ex, ex + ew, y - h * 0.82 - eh / 2, y - h * 0.82 + eh / 2, INK);
  }
}
