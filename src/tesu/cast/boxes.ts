// The cast's placeholder boxes, the parts with no browser in them (npcs.ts draws; the tests check): which
// world sprites are NPCs, and the box each one stands in at a frame. Dex 10-18: "white placeholder boxes at
// player height" until every character's 128 px art exists; the art then comes through the same contract.

export interface Pose {
  sx?: number;
  sy?: number;
  lean?: number;
}

export interface CastEntry {
  who: string;
  name?: string;
  /** Box width in her drawn heights. */
  w: number;
  /** Optional art-scale multiplier relative to Zhusha's ART_PX (default 1). */
  scale?: number;
  /** Optional vertical world-px offset from sprite anchor y to soles (e.g. Hanko standing behind the desk). */
  anchorOffsetY?: number;
  /** Clip sprite rows below sprite anchor y (so Hanko's legs stay hidden behind the front desk). */
  clipAtY?: boolean;
  /** Frame index (or "*") -> slot in public/assets/cast/<who>/. */
  roles?: Record<string, string>;
  poses?: Record<string, Pose>;
}

export interface CastFile {
  npcs: Record<string, CastEntry>;
}

const WHO = /^[a-z0-9][a-z0-9_-]*$/;
const SLOT = /^[a-z0-9_]+$/;

/** Checks cast.json; throws naming every problem. */
export function validateCast(json: unknown): CastFile {
  const bad: string[] = [];
  const o = json as { npcs?: Record<string, Record<string, unknown>> } | null;
  if (!o || typeof o !== "object" || !o.npcs || typeof o.npcs !== "object") throw new Error("cast.json: no npcs");
  for (const [id, e] of Object.entries(o.npcs)) {
    if (!e || typeof e !== "object") { bad.push(`${id}: not an object`); continue; }
    if (typeof e.who !== "string" || !WHO.test(e.who)) bad.push(`${id}: who must be a folder name`);
    if (typeof e.w !== "number" || !(e.w > 0) || e.w > 8) bad.push(`${id}: w must be a width in her drawn heights (0..8]`);
    if (e.scale !== undefined && (typeof e.scale !== "number" || !Number.isFinite(e.scale) || e.scale <= 0.25 || e.scale > 3)) {
      bad.push(`${id}: scale must be in (0.25, 3]`);
    }
    if (e.anchorOffsetY !== undefined && (typeof e.anchorOffsetY !== "number" || !Number.isFinite(e.anchorOffsetY))) {
      bad.push(`${id}: anchorOffsetY must be finite`);
    }
    if (e.clipAtY !== undefined && typeof e.clipAtY !== "boolean") {
      bad.push(`${id}: clipAtY must be boolean`);
    }
    const roles = (e.roles ?? {}) as Record<string, unknown>;
    for (const [k, v] of Object.entries(roles)) {
      if (k !== "*" && !/^\d+$/.test(k)) bad.push(`${id}: roles key "${k}" must be a frame index or "*"`);
      if (typeof v !== "string" || !SLOT.test(v)) bad.push(`${id}: roles.${k} must be a slot name`);
    }
    const poses = (e.poses ?? {}) as Record<string, Record<string, unknown>>;
    for (const [k, p] of Object.entries(poses)) {
      if (!/^\d+$/.test(k)) bad.push(`${id}: poses key "${k}" must be a frame index`);
      for (const [f, v] of Object.entries(p ?? {})) {
        if (!["sx", "sy", "lean"].includes(f) || typeof v !== "number" || !Number.isFinite(v)) bad.push(`${id}: poses.${k}.${f}`);
        else if (f !== "lean" && (v <= 0 || v > 2)) bad.push(`${id}: poses.${k}.${f} must be in (0, 2]`);
      }
    }
  }
  if (bad.length) throw new Error(`cast.json: ${bad.join("; ")}`);
  return o as unknown as CastFile;
}

/** The box an NPC stands in at a frame: width and height (world px) and its lean (top shift per px of height). */
export function npcBox(e: CastEntry, bodyH: number, frame: number): { w: number; h: number; lean: number } {
  const p = e.poses?.[String(frame)] ?? {};
  return { w: e.w * bodyH * (p.sx ?? 1), h: bodyH * (p.sy ?? 1), lean: p.lean ?? 0 };
}

/** The slot a frame plays (null: the box). */
export function npcSlot(e: CastEntry, frame: number): string | null {
  return e.roles?.[String(frame)] ?? e.roles?.["*"] ?? null;
}

/** Proximity reaction parameters: reach (world px) & vertical floor tolerance (separates Hall 1F vs 2F). */
export const NPC_NEAR_X = 240; // 2.5 H
export const NPC_NEAR_Y = 130; // ~1.35 H
export const CAT_PURR_X = 182; // ~1.9 H

export interface NpcProximity {
  facing: 1 | -1;
  near: boolean;
  /** Subtle welcoming vertical perk-up / breathing nod offset in world px (0 or -1). */
  nodY: number;
  /** True when Zhusha stands right beside the Hall Reading Nook cat. */
  purr: boolean;
}

/**
 * Computes an NPC's organic proximity reaction to Zhusha: grounded cast members turn to face her
 * within ~2.5 H with a subtle welcoming nod beat (excluding counter-bound Hanko, active-bout Bao,
 * the Lion boss, and the seated Hall cat, which purrs with a floating heart/ear-twitch flourish).
 */
export function npcProximityPose(
  id: string,
  npcX: number,
  npcY: number,
  baseFacing: 1 | -1,
  playerX: number,
  playerY: number,
  time: number,
  opts?: { clipAtY?: boolean; boutBusy?: boolean; reducedMotion?: boolean },
): NpcProximity {
  const dx = playerX - npcX;
  const dy = playerY - npcY;
  const isCat = id === "hall-cat";
  const near = Math.abs(dx) <= (isCat ? CAT_PURR_X : NPC_NEAR_X) && Math.abs(dy) <= NPC_NEAR_Y;
  if (!near) return { facing: baseFacing, near: false, nodY: 0, purr: false };
  if (isCat) return { facing: baseFacing, near: true, nodY: 0, purr: true };
  const locked = !!opts?.clipAtY || id === "champion" || (id === "bao" && !!opts?.boutBusy);
  const facing: 1 | -1 = locked || Math.abs(dx) <= 14 ? baseFacing : (dx >= 0 ? 1 : -1);
  const nodY = !locked && !opts?.reducedMotion && Math.sin(time * 3.4 + npcX * 0.01) > 0.72 ? -1 : 0;
  return { facing, near: true, nodY, purr: false };
}
