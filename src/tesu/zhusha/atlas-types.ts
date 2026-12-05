// Shared types and slot partition rules for Zhusha's 2-stage loading and build-time lossless sprite atlases.
// Pure (no browser, no Node): shared by anims.ts (browser) and atlas-plugin.ts (Vite build).

import type { AnimDef } from "./contract.ts";

/** Boot-blocking Phase 1 slots: opening catch + base locomotion (everything the opening & idle/walk/run need). */
export const PHASE1_SLOTS = ["opening_ofuda", "idle", "walk", "run"] as const;

/** Priority order for Phase 2 background-streamed slots (movement + core combat on page 0 first). */
export const PHASE2_PRIORITY = [
  "jump_arc",
  "dash",
  "m1_1",
  "m1_2",
  "m1_3",
  "m1_4",
  "m1_1_ret",
  "m1_2_ret",
  "m1_3_ret",
  "skill_q",
  "e_tap",
  "hurt",
  "ko_trip",
  "defeat",
  "respawn",
] as const;

/** Ult-only Zhusha slots (skipped at runtime & build while FEEL.ult.enabled is false). */
const ULT_ONLY = new Set(["r_call", "r_flurry", "r_reveal", "transform"]);
export const isUltSlot = (id: string): boolean => id.startsWith("uf_") || ULT_ONLY.has(id);

export interface PackedDrawing {
  /** Atlas page index inside this group's pages array. */
  p: number;
  /** Rect [ax, ay, bw, bh] inside the atlas page (art px). */
  r: [number, number, number, number];
  /** Offset [x0 - pvx, y0 - pvy] from the frame's rounded pivot (art px). */
  o: [number, number];
  /** Head [hx - pvx, hy - pvy] from pivot (art px), or null. */
  h: [number, number] | null;
}

export interface PackedSlot {
  def: AnimDef;
  drawings: PackedDrawing[];
}

export interface PackedGroup {
  /** Content-hashed lossless atlas page URLs under /assets/zhusha-atlas/. */
  pages: string[];
  /** Packed slots belonging to this group. */
  slots: Record<string, PackedSlot>;
}

export interface ZhushaAtlasBundle {
  /** Phase 1 (boot-blocking): opening_ofuda, idle, walk, run. */
  phase1: PackedGroup;
  /** Phase 2 (background streaming): content-hashed manifest JSON URL for remaining active slots, or null. */
  phase2Manifest: string | null;
}
