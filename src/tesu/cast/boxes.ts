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

/** Proximity reach for floating box-free canon NPC lore whispers (~2.1 H horizontal, 1F/2F isolated). */
export const WHISPER_NEAR_X = 202; // ~2.1 H
export const WHISPER_NEAR_Y = 128; // ~1.33 H

/** Canon character lore whispers (Round 32 G13, CAST-DESIGNS.md voice; excludes interactive counters hanko & seo). */
export const NPC_WHISPERS: Record<string, string> = {
  bao: "The gong awaits.",
  tomoe: "State your business, please.",
  "abbot-gen": "Rest by the bell.",
  "master-tie": "Mind the sparks.",
  "kite-master": "The mist remembers.",
  mizuha: "The mist remembers.",
  kuro: "...",
  "black-lotus": "Everything has a price.",
  hinoe: "Stay for the night dance.",
  hayate: "Race you to the Peak?",
  mai: "A clean blade earns coin.",
  kagura: "A clean blade earns coin.",
  pon: "Best wares in the Hall!",
  sen: "Enjoy the gallery, dear.",
  ruyi: "Enjoy the gallery, dear.",
  ren: "Keep your guard up.",
  "hp-mai": "Fresh lanterns at dusk.",
  "hp-sen": "Careful on the planks, Hat.",
  "mirror-polisher": "Look closer.",
  "ropeway-keeper": "Three heaves to the clouds.",
  "kite-master-pav": "Wait for the updraft.",
  "hall-cat": "purr...",
  "npc-m5": "The lift climbs to the clouds.",
  "town-m4": "Watch your step on the truss.",
  "town-m2": "Lanterns light up at dusk.",
  "npc-m3": "Best view on the bay.",
  "town-m3": "Mind the bridge planks.",
  "npc-m1": "Fine stonework in this hall.",
  "npc-w1": "Hanko keeps every seal.",
};

export interface WhisperCandidate {
  id: string;
  who: string;
  x: number;
  footY: number;
  scale: number;
  clipAtY?: boolean;
}

export interface ActiveWhisper {
  id: string;
  text: string;
  x: number;
  y: number;
  dist: number;
}

const WHISPER_SKIP = new Set(["hanko", "seo", "champion"]);

/**
 * Selects the single closest canon NPC within ~2.1 H to float a box-free antique-ivory whisper above their head.
 * Excludes interactive counters (hanko, seo, clipAtY), active boss bouts, high-speed movement, and overlaps with [F] prompts.
 */
export function pickNpcWhisper(
  candidates: readonly WhisperCandidate[],
  playerX: number,
  playerY: number,
  opts?: {
    boutBusy?: boolean;
    suppressed?: boolean;
    playerSpeed?: number;
    bodyH?: number;
    nearUsable?: { x: number; y: number } | null;
    H?: number;
  },
): ActiveWhisper | null {
  if (opts?.suppressed || opts?.boutBusy) return null;
  if ((opts?.playerSpeed ?? 0) > 6.5) return null;
  const bodyH = opts?.bodyH ?? 84.48;
  const unitH = opts?.H ?? 96;
  let best: ActiveWhisper | null = null;
  for (const c of candidates) {
    if (c.clipAtY || WHISPER_SKIP.has(c.id)) continue;
    const text = NPC_WHISPERS[c.id] ?? NPC_WHISPERS[c.who];
    if (!text) continue;
    const dx = c.x - playerX;
    const dy = c.footY - playerY;
    if (Math.abs(dx) > WHISPER_NEAR_X || Math.abs(dy) > WHISPER_NEAR_Y) continue;
    const dist = Math.hypot(dx, dy * 1.4);
    if (best && dist >= best.dist) continue;
    let y = c.id === "hall-cat" ? c.footY - 58 : c.footY - Math.round(bodyH * c.scale) - 18;
    // Lift cleanly clear above any nearby [F] prompt glyph so the whisper never collides with it
    if (opts?.nearUsable) {
      const ux = opts.nearUsable.x;
      const uy = opts.nearUsable.y;
      if (Math.abs(c.x - ux) < 1.25 * unitH && Math.abs(y - uy) < 0.75 * unitH) {
        y = Math.min(y, uy - 34);
      }
    }
    best = { id: c.id, text, x: c.x, y, dist };
  }
  return best;
}

export type AuraRGB = [number, number, number];
export type CastAuraKind = "seal" | "ember" | "petal" | "ink" | "mist";

export interface CastAuraSpec {
  kind: CastAuraKind;
  count: number;
  spreadX: number;
  minY: number;
  maxY: number;
  speed: number;
  sway: number;
  salt: number;
  colors: readonly AuraRGB[];
}

export interface AuraParticle {
  x: number;
  y: number;
  w: number;
  h: number;
  color: AuraRGB;
  alpha: number;
  layer: "back" | "front";
}

const hexRgb = (s: string): AuraRGB => [
  parseInt(s.slice(1, 3), 16) / 255,
  parseInt(s.slice(3, 5), 16) / 255,
  parseInt(s.slice(5, 7), 16) / 255,
];

/** Subtle atmospheric depth tint for outdoor misty/dusk biomes so cast silhouettes sit inside the world air. */
export function npcZoneTint(x: number, y: number, white = 0, H = 96, id?: string): [number, number, number, number] | undefined {
  if (white > 0.5) return [1, 0.9, 0.85, 0.55];
  // Pale figures over bright karst cliffs (Mizuha on Shiraito, Kite Master on East Pavilion 1F): cool slate-indigo depth veil (zero pale washout!)
  if (id === "kite-master") return [0.36, 0.46, 0.62, 0.07];
  if (id === "kite-master-pav") return [0.34, 0.44, 0.60, 0.07];
  // Shiraito waterfall gorge: delicate cool glacier-mist veil (8%, preserves dark outlines & skin warmth)
  if (x >= 78 * H && x <= 172 * H && y >= 73 * H && y <= 152 * H) return [0.78, 0.91, 0.97, 0.08];
  // Yuemen night-market stone ring: subtle cool indigo twilight integration (warmed back by lantern rim-lights)
  if (x >= 332 * H && x <= 372 * H && y >= 94 * H && y <= 116 * H) return [0.66, 0.72, 0.92, 0.07];
  return undefined;
}

/**
 * Tasteful feathered cool-indigo/slate atmospheric spirit backdrop behind pale figures over bright cliffs
 * (Round 36 G17: organic tapered vertical oval with zero hard rectangle edges or thick outlines).
 */
export interface SpiritBackdropSpec {
  rx: number;
  h: number;
  color: AuraRGB;
  alpha: number;
}

export const SPIRIT_BACKDROPS: Record<string, SpiritBackdropSpec> = {
  "kite-master": { rx: 22, h: 86, color: hexRgb("#1b2638"), alpha: 0.24 },
  "kite-master-pav": { rx: 23, h: 94, color: hexRgb("#192434"), alpha: 0.28 },
};

export interface BackdropBand {
  x: number;
  y: number;
  w: number;
  h: number;
  color: AuraRGB;
  alpha: number;
}

/** Computes soft tapered vertical oval bands behind a pale spirit cast member (pure, Node-testable). */
export function spiritBackdropBands(id: string, cx: number, footY: number): BackdropBand[] {
  const sp = SPIRIT_BACKDROPS[id];
  if (!sp) return [];
  const bands: BackdropBand[] = [];
  const steps = 9;
  const bh = Math.max(4, Math.round(sp.h / steps));
  for (let i = 0; i < steps; i++) {
    const v = (i + 0.5) / steps;
    const arch = Math.sin(v * Math.PI);
    const outerW = Math.max(6, Math.round(sp.rx * 2 * (0.42 + 0.58 * arch)));
    const innerW = Math.max(4, Math.round(outerW * 0.62));
    const y = Math.round(footY - sp.h + i * bh);
    // Soft outer cool-slate atmospheric halo + slightly richer core shadow behind the pale robe
    bands.push({ x: Math.round(cx - outerW * 0.5), y, w: outerW, h: bh + 1, color: sp.color, alpha: sp.alpha * 0.48 * arch });
    bands.push({ x: Math.round(cx - innerW * 0.5), y, w: innerW, h: bh + 1, color: sp.color, alpha: sp.alpha * 0.72 * arch });
  }
  return bands;
}

/**
 * Canon character signature ambient auras (Round 31 G12, CAST-DESIGNS.md lore):
 * subtle 1-2px pixel motes strictly within camera range and reducedMotion-safe.
 */
export const CAST_AURAS: Record<string, CastAuraSpec> = {
  // Giant Bao (Prize Court): slow-rising golden seal-script embers & charm wisps sized for a 3.5 m giant
  bao: {
    kind: "seal",
    count: 14,
    spreadX: 44,
    minY: 16,
    maxY: 176,
    speed: 0.14,
    sway: 6,
    salt: 11.3,
    colors: [hexRgb("#f6cf66"), hexRgb("#fff2c2"), hexRgb("#ea843c")],
  },
  // Master Tie (The Peak): warm orange-gold forge heat embers drifting upward off his massive hammer
  "master-tie": {
    kind: "ember",
    count: 14,
    spreadX: 36,
    minY: 12,
    maxY: 138,
    speed: 0.22,
    sway: 7,
    salt: 27.7,
    colors: [hexRgb("#ff9b38"), hexRgb("#ffd45e"), hexRgb("#ff5d2e")],
  },
  // Abbot Gen (Tsuji Shrine): soft floating blossom & antique-gold meditation petals drifting lazily around him
  "abbot-gen": {
    kind: "petal",
    count: 12,
    spreadX: 40,
    minY: 20,
    maxY: 142,
    speed: 0.11,
    sway: 10,
    salt: 43.1,
    colors: [hexRgb("#f7c4d2"), hexRgb("#ffe8ef"), hexRgb("#f3cf68")],
  },
  // Black Lotus (Yuemen): shimmering dark-plum & silver-crimson ink motes curling softly around her heels
  "black-lotus": {
    kind: "ink",
    count: 12,
    spreadX: 28,
    minY: 4,
    maxY: 84,
    speed: 0.16,
    sway: 5,
    salt: 61.9,
    colors: [hexRgb("#48205c"), hexRgb("#dfd7ee"), hexRgb("#df385c")],
  },
  // Mizuha (Shiraito): delicate rising glacier-aqua mist droplets shimmering softly around her feet
  "kite-master": {
    kind: "mist",
    count: 12,
    spreadX: 30,
    minY: 3,
    maxY: 78,
    speed: 0.19,
    sway: 6,
    salt: 79.4,
    colors: [hexRgb("#88e8f4"), hexRgb("#e2fcff"), hexRgb("#54c4dc")],
  },
};

const fract = (n: number): number => n - Math.floor(n);
const hash1 = (i: number, salt: number): number => fract(Math.sin(i * 127.1 + salt * 311.7) * 43758.5453);

/** Computes deterministic 1-2px signature aura particles for a canon NPC (zero hidden state, reducedMotion-safe). */
export function castAuraParticles(id: string, cx: number, footY: number, time: number, reducedMotion = false): AuraParticle[] {
  const spec = CAST_AURAS[id];
  if (!spec) return [];
  const out: AuraParticle[] = [];
  const t = reducedMotion ? 0 : time;
  const step = reducedMotion ? 2 : 1;
  for (let i = 0; i < spec.count; i += step) {
    const u0 = hash1(i, spec.salt);
    const u1 = hash1(i + 37, spec.salt + 5.1);
    const u2 = hash1(i + 73, spec.salt + 13.7);
    const phase = reducedMotion ? 0.18 + u0 * 0.64 : fract(u0 + t * spec.speed * (0.76 + u1 * 0.48));
    const fade = Math.sin(phase * Math.PI);
    if (fade < 0.08) continue;
    const swayAngle = t * (1.5 + u2 * 1.3) + i * 2.17 + spec.salt;
    const x = Math.round(cx + (u1 * 2 - 1) * spec.spreadX + Math.sin(swayAngle) * spec.sway);
    // Petals float lazily across/around mid-height; embers, seals, ink & mist drift upward
    const y = spec.kind === "petal"
      ? Math.round(footY - spec.minY - (1 - phase) * (spec.maxY - spec.minY) + Math.cos(swayAngle * 0.8) * 5)
      : Math.round(footY - spec.minY - phase * (spec.maxY - spec.minY));
    let w = 1, h = 1;
    if (spec.kind === "seal") {
      if (i % 3 === 0) { w = 1; h = 3; }
      else if (i % 3 === 1) { w = 2; h = 2; }
    } else if (spec.kind === "ember") {
      w = phase < 0.55 ? 2 : 1;
      h = phase < 0.55 ? 2 : 1;
    } else if (spec.kind === "petal") {
      const flip = Math.floor(t * 2.2 + i) % 2 === 0;
      w = flip ? 2 : 1;
      h = flip ? 1 : 2;
    } else if (spec.kind === "ink") {
      w = 1;
      h = i % 2 === 0 ? 2 : 1;
    } else if (spec.kind === "mist") {
      w = 1;
      h = phase < 0.45 ? 2 : 1;
    }
    const baseAlpha = spec.kind === "ink" ? 0.78 : spec.kind === "mist" ? 0.76 : 0.86;
    out.push({
      x,
      y,
      w,
      h,
      color: spec.colors[i % spec.colors.length]!,
      alpha: fade * baseAlpha * (reducedMotion ? 0.72 : 1),
      layer: i % 2 === 0 ? "back" : "front",
    });
  }
  return out;
}

export interface FrustumSprite {
  x: number;
  y: number;
  flip?: boolean;
  hidden?: boolean;
  reflect?: boolean;
  kind: string;
  path?: readonly [number, number];
  drift?: number;
  bob?: { ax?: number; ay?: number };
  p: Record<string, unknown>;
}

/**
 * Conservative screen-space AABB frustum check for world sprites (both main pass and mirrored water reflection pass).
 * Skips off-screen static/animated sprites before per-sprite transform/frame evaluation without clipping a single
 * visible pixel or pre-warmed margin (`0.30` frame safety band; patrolling/drifting sprites always pass).
 */
export function spriteInFrustum(
  sp: FrustumSprite,
  rate: number,
  xf: { g: number; offX: number; offY: number },
  camW: number,
  camH: number,
  mirror: number | null,
  bounds?: readonly [number, number, number, number] | null,
): boolean {
  if (sp.hidden) return false;
  if (mirror !== null && sp.reflect === false) return false;
  if (sp.path || sp.drift) return true;
  let bx0: number, by0: number, bx1: number, by1: number;
  if (bounds) {
    [bx0, by0, bx1, by1] = bounds;
  } else if (sp.kind === "frames") {
    const reach = Number(sp.p.reach ?? 700);
    bx0 = -reach;
    by0 = -reach * 1.4;
    bx1 = reach;
    by1 = reach * 0.6;
  } else if (sp.kind === "image") {
    const pw = Number(sp.p.w ?? 200);
    const ph = Number(sp.p.h ?? 200);
    bx0 = -pw;
    by0 = -ph;
    bx1 = pw;
    by1 = ph;
  } else {
    return true;
  }
  const g = xf.g;
  const ax = sp.x * rate * g + xf.offX;
  const ay = sp.y * rate * g + xf.offY;
  const bobX = (Math.abs(sp.bob?.ax ?? 0) + 12) * g;
  const bobY = (Math.abs(sp.bob?.ay ?? 0) + 12) * g;
  const sx0 = (sp.flip ? ax - bx1 * g : ax + bx0 * g) - bobX;
  const sx1 = (sp.flip ? ax - bx0 * g : ax + bx1 * g) + bobX;
  const mx = camW * 0.3;
  if (sx1 < -mx || sx0 > camW + mx) return false;
  const sy0 = ay + by0 * g - bobY;
  const sy1 = ay + by1 * g + bobY;
  const my = camH * 0.3;
  if (mirror === null) {
    return sy1 >= -my && sy0 <= camH + my;
  }
  // Reflection pass renders strictly into [mirror, camH] mirrored about y = mirror:
  // unmirrored [sy0, sy1] reflects to [2*mirror - sy1, 2*mirror - sy0]
  return sy0 <= mirror + 8 && sy1 >= 2 * mirror - camH - my;
}
