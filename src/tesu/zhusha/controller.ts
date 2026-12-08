// Zhusha's controller in Tesu: "a heavy hitter moving fast". Fast: full sprint in 7 ticks, a
// 3 H dash in a quarter second, jump / dash / Q on the press. Heavy: the weight is after contact
// (hitstop by weight, shake by trauma, knockback, cracks), and falls are 1.8x faster than rises.
// Every number is in feel.json (H units and ticks); the test room's numbers were the start (its
// code is scrapped). Her drawings come through the sprite contract (anims.ts): this file only
// decides which role plays and where in it she is (`anim`); draw.ts draws a slot's drawing or,
// with no pixel art for that role yet, the white box with the squash and lean kept here.
// A drawing's marks (apex, active, root motion, cancel windows) override feel.json's numbers for
// its move when present (timing.ts). Her body (drawn height, hurtbox, attack boxes) is H x charScale;
// her movement is in H and m/s, untouched by charScale (units.ts).
//
// The world (game.ts, court.ts, props.ts) talks to her through the same surface the lab's
// Player had: body, facing, hp, dead, ultCd, skillCd, checkpoint, update(), hit(),
// hitboxes(), hurtboxes(), and `clip` (the current swing: its hit groups, whether it hit).

import feelRaw from "./feel.json?raw";
import derivedRaw from "./derived.json?raw";
import type { HitBox } from "../../lab/contracts.ts";
import type { Action, Input } from "../../lab/engine/input.ts";
import type { SpawnOptions } from "../../lab/engine/vfx.ts";
import type { WorldBox } from "../../lab/game/events.ts";
import type { Body } from "../collide.ts";
import { H } from "../config.ts";
import { timeline, type AnimDef } from "./contract.ts";
import { FX_FLOOR, FX_GONE, FX_STRIP, FX_VOID, FxWalk } from "../fx/contract.ts";
import type { DerivedSlot, Rect } from "./derive.ts";
import { clipToMove, diveClip, diveSlot, hopSpeed, lockEase, lockTarget, resolveMove, windClock, type BreakDef, type DiveSlot, type DiveSplash, type HitDef, type MoveDef, type ResolvedMove, type Weight } from "./timing.ts";
import { UltDirector, type UltCtx, type UltPhase } from "./ult.ts";
import { UltForm, type FormCtx } from "./ultform.ts";
import { artPx, checkUnits, drawnH, runHps } from "./units.ts";

export interface FeelFile {
  charScale: number;
  units: { metresPerH: number };
  body: { collider: [number, number]; boxW: number; hurtW: number; hurtH: number; hp: number };
  run: { mps: number; ultMps: number; accelTicks: number; stopTicks: number; turnTicks: number; airAccelTicks: number; airStopTicks: number; stopAnimFrom: number; playRate: number; ultPlayRate: number };
  jump: { height: number; riseTicks: number; fallGravity: number; maxFall: number; cut: number; hangSpeed: number; hangGravity: number; coyote: number; buffer: number; airJumps: number; airJumpHeight: number; fastFall: number; fastFallMax: number };
  land: { squashFrom: number; heavyFrom: number; heavyShake: number };
  dash: {
    distance: number; ticks: number; rampTicks: number; curve: number; iframes: number; cooldown: number; airDashes: number; attackFrom: number; jumpCarry: number; keepRun: number;
    airHold: number; airGravity: number; skidFrom: number; skidDustEvery: number;
    clips: Record<string, { keys: Record<string, number>; skid: number }>;
  };
  buffer: { attack: number; skill: number; dash: number; chainGrace: number };
  weights: Record<Weight, { hitstop: number; shake: number; punch: number; flash: number }>;
  shakePx: number;
  hitstopCap: number;
  moves: Record<string, MoveDef>;
  /** finisherReturn (cutoffs r2): m1_4's return role (guard_to_rest) after its drawing; false: its drawing ends at rest. */
  windDown: { rate: number; finisherReturn?: boolean };
  /** (cutoffs r2) A carried-on slash trail plays its rest in at most `ticks`. */
  trailCarry: { ticks: number };
  q: { hold: number; flash: number; camZoom: number; camTicks: number; camLeave: number };
  e: { hold: number; flash: number; skidEvery: number; boltFrom: number; boltSpeed: number };
  hurt: { stun: number; kb: [number, number]; iframes: number; heavyFrom: number; freeze: number; heavyFreeze: number; friction: number };
  /** Her drawing's visual dip into the ground (art px) and the ground width looked at under her (drawn heights). */
  draw: { dip: number; foot: number; groundFx: string[]; groundFollow: string[]; groundDrape: string[]; groundErode: string[]; groundErodeSpan: number; groundErodeH: number; groundDrapeFine: string[] };
  knockdown: { ticks: number; kb: [number, number]; getUpFrom: number; iframes: number; bounce: number; friction: number };
  defeat: { ticks: number; fadeFrom: number };
  respawn: { ticks: number };
  ult: {
    /** Whether R / the ult form is enabled (Dex 12-04: removed for now; true brings it back). */
    enabled?: boolean;
    /** The form's E (Dex 10-20: removed for now; true brings it back). */
    e?: boolean;
    callTicks: number; flurryTicks: number; flurryCuts: number; flurryReach: number; flurryDmg: number;
    riseTicks: number; riseHeight: number; zenithTicks: number; diveTicks: number; diveForward: number;
    impactRadius: number; impactDmg: number; impactKb: [number, number]; smokeTicks: number; transformTicks: number;
    revealTicks: number; formTicks: number; exitTicks: number; slowmoTicks: number; slowmo: number; zoomOut: number;
    cooldown: number; dmgMul: number; airDashes: number; ghostDelay: number; ghostReach: number; ghostDmg: number; superArmour: boolean;
  };
}

export const FEEL = JSON.parse(feelRaw) as FeelFile;
checkUnits(FEEL);
/** What tools/zhusha/derive.mjs read off her attack drawings (hit boxes, live drawings, planted-foot movement), by slot. */
export const DERIVED = (JSON.parse(derivedRaw) as { slots: Record<string, DerivedSlot> }).slots;

/**
 * A sound cue from her, for the audio lane to layer on (Dex 10-19: her calls and hits mixed AAA-style). `id` is the cue
 * name feel.sound always got (swing, hit, slam, dash, jump, djump, land, hurt, charge, wave, rise, ult; new: skid);
 * the rest says what made it. Fired on the derived frames: a move's hit ticks are its drawings' live drawings.
 */
export interface Cue {
  id: string;
  volume: number;
  /** The move or action: m1_1..m1_4, skill_q, e_tap, r (the ult), dash, jump, djump, land, hurt, knockdown. */
  move: string;
  /** windup (the press), swing (a hit's first tick), hit (it connected), boom (Q / E / R detonation, m1_4's slam),
   *  land, recoil (the kick back), move (dash, jump), hurt (she is hit), rise / reveal (R's beats). */
  phase: "windup" | "swing" | "hit" | "boom" | "land" | "recoil" | "move" | "hurt" | "rise" | "reveal";
  /** How big: light chain hit .. R. */
  tier: Weight;
  /** 0..1 from the tier (light .3, medium .5, heavy .7, q .9, ult 1). */
  intensity: number;
  /** In the ult form (the far more powerful register, Dex 10-16). */
  ult: boolean;
  /** Which hit of the move (0 first), when it is one. */
  hit?: number;
  /** The game tick (input.tick). */
  tick: number;
}

const INTENSITY: Record<Weight, number> = { light: 0.3, medium: 0.5, heavy: 0.7, q: 0.9, ult: 1 };

/** A hit as props.ts and court.ts take it, plus what it breaks (its origin and direction for a travelling wave). */
export interface ZHit extends HitBox {
  /** ox, dir: where the hit came from and which way (a wave travels out from ox); area: this box is the hit's reach. */
  brk?: BreakDef & { ox: number; dir: 1 | -1; area?: boolean };
  /** The FX v2 impact slash where it connects (court.ts, props.ts play it when the game has it). */
  fxHit?: string;
  /** Where the impact slash plays (world y), else the middle of the overlap: the dive's lands its arc on the floor its
   *  blade struck (feel.json m1_4 dive.impactDrop), not in the middle of the foe. */
  fxY?: number;
  /** Where along the overlap it plays (world x, kept inside it), else its middle: the dive's where its blade comes down. */
  fxX?: number;
}

/** The game's sprite effects (fx/fx.ts, game.ts hands them over): FX v2's built effects. */
export interface ZFx {
  has(id: string): boolean;
  play(id: string, o: { x?: number; y?: number; facing?: number; attach?: "her" | "world"; layer?: "back" | "front"; delay?: number; slope?: number }): { stop(): void } | unknown;
  /** Plays one already `from` ticks in, its clock at `rate` (fx/contract.ts FxClock.playFrom); moveTo keeps it with her. */
  playFrom?(id: string, o: { x?: number; y?: number; facing?: number; slope?: number }, from: number, rate?: number): { stop(): void; moveTo?(x: number, y: number): void; readonly alive?: boolean } | unknown;
}

/** Where her drawing was and at which clip tick (controller.ts trailShown). */
interface TrailAt { slot: string; t: number; total: number; x: number; y: number; facing: 1 | -1; grounded: boolean }

/** The trail carried on (controller.ts trailOn): its handle, the way she faced, and whether it still goes with her. */
interface Carried { h: { stop(): void; moveTo?(x: number, y: number): void; readonly alive?: boolean }; facing: 1 | -1; withHer: boolean }

/** Which impact slash each of her hits leaves (FX v2 PLAN: a light, b medium, c heavy, f pierce, g finisher, h ult form). */
export function impactSlash(move: string, weight: Weight, ult: boolean): string | undefined {
  if (move === "e_tap") return undefined;
  // (Dex 10-21: the form's drawings already carry its swirls) not h: its black first drawing, held through every hit's
  // freeze, blotted out her drawing; the light cuts read over it
  if (ult) return move === "m1_4" ? "impact_slash_g" : weight === "heavy" ? "impact_slash_c" : "impact_slash_a";
  if (move === "m1_3") return "impact_slash_f";
  if (move === "m1_4") return "impact_slash_g";
  return weight === "light" ? "impact_slash_a" : weight === "medium" ? "impact_slash_b" : "impact_slash_c";
}

/** H per second to world px per tick. */
const pt = (hps: number): number => (hps * H) / 60;
/** Her drawn body, world px (H x charScale): the box, the art, the hurtbox, the attack boxes. */
export const BODY_H = drawnH(FEEL, H);
/** World px per art px (128 px art at her drawn height). */
export const ART_PX = artPx(FEEL, H);

/** What the world gives her each tick: movement against its ground (collide.ts, a ride's car, a charm). */
export interface MoveWorld {
  move(b: Body, dx: number, dy: number): { landed: boolean };
  /** The ground at or below y at x (collide.ts has it; a ride's car or a charm does not). */
  groundBelow?(x: number, y: number): { y: number } | null;
  /** Local ground slope (dy/dx, y down) under (x, y), for slope stance & attack alignment. */
  slopeAt?(x: number, y: number): number;
  /** Active walkable surface beneath her (stone, wood, tile, grass, earth, water) for tactile footstep dust. */
  readonly lastSurface?: string;
  /** Currently occupied walk segment (used to grant forgiving coyote/jump-buffer feel on narrow Pillar Hop spires & stair climb micro-dust). */
  readonly standingOn?: { name?: string; stair?: boolean } | null;
  /** (qdust 10-21 r2) A wall or a cliff face stopping an effect rolling along a floor from x0 to x1 (collide.ts). */
  fxBlocked?(x0: number, x1: number, floor: number, dir: number): boolean;
}

/** Surface-matched dust puff colours for tactile sprint, turn & landing feedback across every Tesu deck. */
const SURFACE_DUST: Record<string, string> = {
  stone: "#dcd4c7",
  tile:  "#cfe0db",
  wood:  "#cca87e",
  grass: "#9ea976",
  earth: "#b99c77",
  water: "#b8ece8",
};

/** Classifies tactile micro-feedback ground zones (Shiraito/Prow Stair wet-slate vs Hoài Phố / East Pavilion timber boardwalks & cliff stairs). */
export function surfaceMicroZone(world: MoveWorld | null): "wet-slate" | "boardwalk" | null {
  const walkName = world?.standingOn?.name ?? "";
  const surf = world?.lastSurface ?? "stone";
  if ((walkName.includes("shiraito") || walkName === "prow-stair") && (surf === "stone" || surf === "earth")) return "wet-slate";
  if (
    surf === "wood" &&
    (walkName === "hoai-pho" || walkName === "east-quay" || walkName.startsWith("pavilion-") || walkName.startsWith("chain-landing-"))
  ) {
    return "boardwalk";
  }
  return null;
}

/** Resolves surface-matched dust colour from ground surface & micro-zone (shared across landings, lunges & ride dismounts). */
export function surfaceDustColour(surface = "stone", microZone: "wet-slate" | "boardwalk" | null = null): string {
  if (microZone === "wet-slate") return "#8ba0ad";
  return SURFACE_DUST[surface] ?? SURFACE_DUST.stone ?? "#dcd4c7";
}

/**
 * True when (x, y) lies in a high-altitude open-sky realm (Kumoji, Pillar Hop, Tsuji Crossroads,
 * The Peak, East Pavilion: `x >= 198 H` and `y < 95 H`), strictly false indoors (Hall of Works)
 * or in lowlands (Hoài Phố, Shiraito chasm, western realms).
 */
export function isHighAltitudeOpenSky(x: number, y: number): boolean {
  return x >= 198 * H && y < 95 * H;
}

/**
 * True when (x, y) lies outdoors in a forested alpine realm (Western Pass, Kagami, Gate Road, Ink Palace,
 * Prize Court, Tsuji Crossroads, East Pavilion, The Peak) — strictly false inside Hall of Works (y >= INTERIOR_Y),
 * Shiraito chasm/cavern, or Hoài Phố lowlands (y >= 178 H).
 */
export function isForestedAlpineZone(x: number, y: number, walkName = ""): boolean {
  if (y >= 178 * H) return false;
  if (walkName.includes("hall") || walkName.includes("shiraito")) return false;
  if (y < 82 * H && x <= 212 * H) return true;
  if (y < 92 * H && x >= 362 * H) return true;
  return false;
}

/**
 * Surface-matched step-off dust & bespoke arrival flourish across all 4 Tesu rides
 * (Kagami Waterwheel Lift, Silk Line, Yuemen Flume, East Pavilion Kite Line; reducedMotion-safe, zero FPS spike).
 */
export function dismountFlourish(
  rideId: "waterwheel-lift" | "silk-line" | "flume" | "kite-line",
  pos: { x: number; y: number; facing: 1 | -1 },
  vfx: { spawn(id: string, o: SpawnOptions): void },
  opts: { surface?: string; reducedMotion?: boolean } = {},
): void {
  const reduced = !!opts.reducedMotion;
  const surf = opts.surface ?? (rideId === "waterwheel-lift" ? "wood" : "stone");
  const dustCol = surfaceDustColour(surf);
  if (rideId === "flume") {
    vfx.spawn("ring.wide", { x: pos.x, y: pos.y, facing: 1, core: "#e8fbff", colour: "#a8e8ea", edge: "#589aa6" });
    vfx.spawn("dust.kick", { x: pos.x - 6, y: pos.y, facing: -pos.facing, scale: 0.9, colour: "#b8ece8" });
    vfx.spawn("dust.kick", { x: pos.x + 6, y: pos.y, facing: pos.facing, scale: 0.85, colour: "#b8ece8" });
    if (!reduced) {
      vfx.spawn("sparks.hit", {
        x: pos.x, y: pos.y - 6, facing: pos.facing, scale: 0.65,
        colour: "#b8f2fa", edge: "#5a9eb2",
        params: { count: 5, speedMin: 1.4, speedMax: 3.2, spread: 120, angle: -90, gravity: 0.14, lifeMin: 9, lifeMax: 16 },
      });
    }
    return;
  }
  // Surface-matched soft step-off heel dust on deck touchdown
  vfx.spawn("dust.kick", { x: pos.x - pos.facing * 6, y: pos.y, facing: -pos.facing, scale: 0.72, colour: dustCol });
  if (!reduced) {
    vfx.spawn("dust.kick", { x: pos.x + pos.facing * 4, y: pos.y, facing: pos.facing, scale: 0.56, colour: dustCol });
    if (rideId === "waterwheel-lift") {
      vfx.spawn("embers.gold", {
        x: pos.x, y: pos.y - 8, facing: pos.facing,
        colour: "#d9a96c", edge: "#8f6236",
        params: { count: 4, areaW: 24, areaH: 10, speedMin: 0.3, speedMax: 0.9, spread: 140, angle: -90, gravity: -0.008, lifeMin: 20, lifeMax: 34 },
      });
    } else if (rideId === "silk-line") {
      vfx.spawn("ring.dust", {
        x: pos.x, y: pos.y - 1, facing: 1,
        core: "#f7efde", colour: dustCol, edge: "#7e766b",
        params: { r0: 4, r1: 22, thickness: 2, flat: 0.22, glow: 0, duration: 14 },
      });
    } else if (rideId === "kite-line") {
      vfx.spawn("feathers", {
        x: pos.x, y: pos.y - 24, facing: pos.facing,
        params: { count: 5, areaW: 44, areaH: 18, speedMin: 0.4, speedMax: 1.2, spread: 160, angle: -90, gravity: 0.018, drag: 0.96, lifeMin: 36, lifeMax: 64, sizeMin: 2, sizeMax: 3 },
      });
    }
  }
}

/**
 * Celebratory alpine summit wind-gust & warm golden trail burst when Zhusha steps off East Pavilion 4F
 * onto the Kite Line (reducedMotion-safe, zero FPS spike).
 */
export function launchFlourish(
  rideId: "kite-line" | "silk-line" | "flume",
  pos: { x: number; y: number; facing: 1 | -1 },
  vfx: { spawn(id: string, o: SpawnOptions): void },
  opts: { reducedMotion?: boolean } = {},
): void {
  if (rideId !== "kite-line") return;
  const reduced = !!opts.reducedMotion;
  vfx.spawn("flash.gold", {
    x: pos.x, y: pos.y - 44, facing: pos.facing, scale: reduced ? 0.85 : 1.05,
    core: "#fff9e4", colour: "#f6d470", edge: "#6ac8d8",
  });
  vfx.spawn("ring.small", {
    x: pos.x, y: pos.y - 34, facing: pos.facing,
    core: "#fff9e4", colour: "#f6d470", edge: "#6ac8d8",
    params: { flat: 0.32, r0: 8, r1: reduced ? 52 : 84, thickness: 3, glow: 2, duration: reduced ? 16 : 24 },
  });
  vfx.spawn("feathers", {
    x: pos.x, y: pos.y - 38, facing: pos.facing,
    params: {
      count: reduced ? 4 : 11, areaW: 54, areaH: 24,
      speedMin: 0.9, speedMax: reduced ? 1.5 : 2.6,
      spread: 120, angle: -135, gravity: 0.016, drag: 0.96,
      lifeMin: 44, lifeMax: 78, sizeMin: 2, sizeMax: 3,
    },
  });
  vfx.spawn("embers.gold", {
    x: pos.x, y: pos.y - 32, facing: pos.facing,
    params: {
      count: reduced ? 4 : 10, areaW: 36, areaH: 22,
      speedMin: 0.7, speedMax: reduced ? 1.2 : 2.1,
      spread: 140, angle: -130, gravity: -0.012, drag: 0.96,
      lifeMin: 30, lifeMax: 54,
    },
  });
}

/**
 * Subtle ride-motion atmosphere while soaring on the Kite Line (delicate pale wind-stream flecks)
 * or descending the Yuemen Bamboo Flume (crisp jade-white water-spray droplets).
 * Strictly reducedMotion-safe and 0.0 ms cost when not riding.
 */
export function rideMotionFx(
  rideId: string,
  pos: { x: number; y: number; facing: 1 | -1 },
  vfx: { spawn(id: string, o: SpawnOptions): void },
  tick: number,
  opts: { reducedMotion?: boolean } = {},
): boolean {
  if (opts.reducedMotion) return false;
  if (rideId === "kite-line") {
    if (tick % 10 !== 0) return false;
    vfx.spawn("feathers", {
      x: pos.x + pos.facing * 24, y: pos.y - 0.52 * BODY_H, facing: -pos.facing,
      colour: "#eef9fc", edge: "#a8d9e6",
      params: {
        count: 2, areaW: 36, areaH: 26, speedMin: 1.4, speedMax: 2.8,
        spread: 32, angle: pos.facing > 0 ? 174 : 6, gravity: 0.004, lifeMin: 16, lifeMax: 26,
      },
    });
    return true;
  }
  if (rideId === "flume") {
    if (tick % 7 !== 0) return false;
    vfx.spawn("sparks.hit", {
      x: pos.x - pos.facing * 8, y: pos.y - 6, facing: -pos.facing,
      scale: 0.48, colour: "#d4fbf8", edge: "#6ac8c4",
      params: {
        count: 2, speedMin: 1.1, speedMax: 2.4, spread: 70,
        angle: pos.facing > 0 ? -135 : -45, gravity: 0.14, lifeMin: 9, lifeMax: 15,
      },
    });
    return true;
  }
  return false;
}

/**
 * Ceremonial mountain temple bell ring VFX (Tsuji Crossroads & The Peak shrines): emits expanding antique-gold
 * harmonic soundwave rings, a warm golden bell gleam, and gentle drifting gold-blossom petals centered dead-on
 * the hanging bronze bonsho bell (reducedMotion-safe, zero FPS spike).
 */
export function ringTempleBell(
  u: { id: string; x0: number; x1: number; y1: number },
  vfx: { spawn(id: string, o: SpawnOptions): void },
  opts: { shrineH?: number; reducedMotion?: boolean } = {},
): { x: number; y: number } {
  const shrineH = opts.shrineH ?? (u.id === "peak-shrine" ? 174 : 186);
  const reduced = !!opts.reducedMotion;
  const bx = (u.x0 + u.x1) * 0.5;
  const roofH = Math.round(shrineH * 0.32);
  const by = u.y1 - shrineH + roofH + 25;
  // Warm antique-gold bell gleam + subtle bronze-gold point light across the shrine eaves
  vfx.spawn("flash.gold", {
    x: bx, y: by, facing: 1, scale: reduced ? 0.95 : 1.15,
    core: "#fff9e0", colour: "#f5d272", edge: "#c28d2e",
    light: { colour: "#ffe296", radius: 170, intensity: 1.0, duration: 28, height: 18 },
  });
  // Primary circular expanding antique-gold harmonic soundwave shimmer ring
  vfx.spawn("ring.small", {
    x: bx, y: by, facing: 1,
    core: "#fff6d4", colour: "#f2c868", edge: "#b88228",
    params: { flat: 1, r0: 10, r1: reduced ? 84 : 132, thickness: 3.5, glow: 2, duration: reduced ? 22 : 38 },
  });
  // Secondary harmonic overtone echo ring (omitted under reducedMotion)
  if (!reduced) {
    vfx.spawn("ring.small", {
      x: bx, y: by, facing: 1, delay: 10,
      core: "#fff0be", colour: "#dfb14c", edge: "#9c6d22",
      params: { flat: 1, r0: 14, r1: 168, thickness: 2, glow: 1, duration: 42 },
    });
  }
  // Gentle drifting gold-blossom petals & antique-gold shimmer motes radiating cleanly from the bell
  vfx.spawn("feathers", {
    x: bx, y: by - 4, facing: 1,
    params: {
      count: reduced ? 4 : 11, areaW: 54, areaH: 26,
      speedMin: 0.4, speedMax: reduced ? 0.9 : 1.5,
      spread: 240, angle: -90, gravity: 0.018, drag: 0.96,
      lifeMin: 52, lifeMax: 92, sizeMin: 2, sizeMax: 3,
    },
  });
  vfx.spawn("embers.gold", {
    x: bx, y: by, facing: 1,
    params: {
      count: reduced ? 4 : 10, areaW: 48, areaH: 28,
      speedMin: 0.35, speedMax: reduced ? 0.7 : 1.2,
      spread: 320, angle: -90, gravity: -0.012, drag: 0.97,
      lifeMin: 36, lifeMax: 66,
    },
  });
  return { x: bx, y: by };
}

/**
 * Warm bronze-amber ground-slam dust/ember sparks & antique-gold stagger burst for the Imperial Lion
 * Boss in Prize Court (reducedMotion-safe, zero ring.small, 0.0 ms idle cost outside Prize Court).
 */
export function lionImpactFlourish(
  kind: "slam" | "stagger" | "telegraph" | "victory",
  pos: { x: number; y: number; facing: 1 | -1 },
  vfx: { spawn(id: string, o: SpawnOptions): void },
  opts: { reducedMotion?: boolean } = {},
): void {
  const reduced = !!opts.reducedMotion;
  if (kind === "victory") {
    // Celebratory golden-jade spark & petal cascade on Imperial Lion Boss defeat (reducedMotion-safe, zero ring.small)
    vfx.spawn("flash.gold", {
      x: pos.x, y: pos.y - 1.05 * H, facing: pos.facing,
      scale: reduced ? 0.85 : 1.24, core: "#ffffff", colour: "#fff9df", edge: "#66d8b8",
    });
    if (!reduced) {
      vfx.spawn("sparks.hit", {
        x: pos.x, y: pos.y - 0.92 * H, facing: pos.facing,
        scale: 0.92, colour: "#f5d86e", edge: "#5ccca8",
        params: { count: 9, speedMin: 1.5, speedMax: 4.1, spread: 150, angle: -90, gravity: 0.08, lifeMin: 16, lifeMax: 30 },
      });
      vfx.spawn("feathers", {
        x: pos.x, y: pos.y - 1.18 * H, facing: pos.facing,
        colour: "#f7e28a", edge: "#72d6b4",
        params: { count: 6, areaW: 64, areaH: 22, speedMin: 0.5, speedMax: 1.6, spread: 160, angle: -90, gravity: 0.016, drag: 0.96, lifeMin: 28, lifeMax: 48, sizeMin: 2, sizeMax: 3 },
      });
    }
    return;
  }
  if (kind === "telegraph") {
    // Crimson-amber roar/charge telegraph micro-spark at the Imperial Lion's rearing jaws (reducedMotion-safe, zero ring.small)
    vfx.spawn("flash.gold", {
      x: pos.x + pos.facing * 0.85 * H, y: pos.y - 1.08 * H, facing: pos.facing,
      scale: reduced ? 0.62 : 0.92, core: "#ffffff", colour: "#ffdda6", edge: "#e04a32",
    });
    if (!reduced) {
      vfx.spawn("sparks.hit", {
        x: pos.x + pos.facing * 0.88 * H, y: pos.y - 1.05 * H, facing: pos.facing,
        scale: 0.76, colour: "#ff7a3c", edge: "#c82c22",
        params: { count: 5, speedMin: 1.2, speedMax: 3.1, spread: 95, angle: pos.facing > 0 ? -24 : 204, gravity: 0.08, lifeMin: 10, lifeMax: 18 },
      });
    }
    return;
  }
  if (kind === "slam") {
    vfx.spawn("dust.kick", { x: pos.x - 10, y: pos.y, facing: -1, scale: reduced ? 0.68 : 1.02, colour: "#d8a862", edge: "#9e682c" });
    if (!reduced) {
      vfx.spawn("dust.kick", { x: pos.x + 10, y: pos.y, facing: 1, scale: 1.02, colour: "#d8a862", edge: "#9e682c" });
      vfx.spawn("embers.gold", {
        x: pos.x, y: pos.y - 6, facing: pos.facing,
        colour: "#f0b356", edge: "#b26824",
        params: { count: 6, areaW: 48, areaH: 10, speedMin: 0.9, speedMax: 2.6, spread: 140, angle: -90, gravity: 0.06, lifeMin: 16, lifeMax: 28 },
      });
    }
    return;
  }
  // Stagger break: warm antique-gold crest flash + bronze-amber recoil sparks
  vfx.spawn("flash.gold", {
    x: pos.x + pos.facing * 18, y: pos.y - 0.85 * H, facing: pos.facing,
    scale: reduced ? 0.82 : 1.18, core: "#ffffff", colour: "#fff3cc", edge: "#e8a848",
  });
  vfx.spawn("dust.kick", { x: pos.x, y: pos.y, facing: -pos.facing, scale: reduced ? 0.66 : 0.96, colour: "#d8a862", edge: "#9e682c" });
  if (!reduced) {
    vfx.spawn("sparks.hit", {
      x: pos.x + pos.facing * 14, y: pos.y - 0.72 * H, facing: -pos.facing,
      scale: 0.86, colour: "#f0b356", edge: "#b26824",
      params: { count: 7, speedMin: 1.4, speedMax: 3.6, spread: 115, angle: -90, gravity: 0.14, lifeMin: 12, lifeMax: 22 },
    });
  }
}

/** Effects, feel and camera, as game.ts wires them. */
export interface ZhushaHost {
  vfx: { spawn(id: string, o: SpawnOptions): void };
  feel: { freeze(n: number): void; slowmo(f: number, d: number): void; impactFrame(m: "invert" | "mono", d: number): void; sound(id: string, v?: number): void; readonly reducedMotion: boolean };
  /** (W, H: the frame's size in frame px, for R's shots that keep its nuke in frame; tests may leave them out) */
  camera: { shake(a: number, d: number): void; zoomPunch(steps: number): void; readonly W?: number; readonly H?: number };
  /** Her foes' bodies now (world boxes: the court's champion), for m1_3's lock-on; none: she lunges straight. */
  foes?(): WorldBox[];
}

export type State = "free" | "dash" | "move" | "hurt" | "down" | "dead" | "ult" | "exit";
export type { UltPhase };

/** The current swing, as props.ts and court.ts read it (hit groups each target once; `hit` once it connected). */
export interface Swing {
  id: string;
  index: number;
  hitGroups: Map<string, Set<object>>;
  hit: boolean;
}

/** What draw.ts shows this tick: a role (slots.json), the tick into its clip, and the box's pose. */
export interface AnimState {
  role: string;
  t: number;
  /** For moves: the move's first hit tick (the clip's hit drawing is timed to land on it). */
  hitAt: number | null;
  /** For moves: the clip tick that shows on hitAt (undefined: the clip's own first marked hit). */
  clipHitAt?: number | null;
  /** World px travelled in this role (walk / run cycles with root motion are played by distance: no foot sliding). */
  dist?: number;
  /** Hidden (R's flurry: she is the cuts; the smoke). */
  hidden: boolean;
  /** R's flame / line (the box is drawn as one). */
  flame: number;
  /** The wind-down (Dex 10-16: back to idle slower than the windup): from anim tick `from` the clip plays at `rate`. */
  wind?: { from: number; rate: number };
}

interface Spring { v: number; vel: number }
const spring = (v = 1): Spring => ({ v, vel: 0 });
function stepSpring(s: Spring, target: number, k: number, damp: number): void {
  s.vel = (s.vel + (target - s.v) * k) * damp;
  s.v += s.vel;
}

interface Ghost { x: number; y: number; lean: number; life: number; max: number; ult: boolean }

/** m1_4's dive under way (feel.json m1_4 dive): its slot's drawings, the clip's timeline, and where it is. */
interface Dive {
  slot: DiveSlot;
  /** The clip's drawings (null: the white box). */
  clip: { starts: number[]; ticks: number[] } | null;
  /** Started on the floor; touched down (the chop comes next); ticks in the air; ticks held waiting for the floor. */
  fromGround: boolean;
  down: boolean;
  air: number;
  held: number;
  /** Her highest point (world y) since the move started: a real dive lands bigger than the hop. */
  top: number;
}

const M1 = ["m1_1", "m1_2", "m1_3", "m1_4"] as const;
/** A move's return-to-rest role (slots.json), played after its own clip ends while she stands. */
const TAILS: Record<string, string | null> = {
  m1_1: "m1_1_ret", m1_2: "m1_2_ret", m1_3: "m1_3_ret",
  // (cutoffs r2) the finisher's own drawing ends at rest (m1_4 f014: blade upright before her); guard_to_rest after it is
  // a full sword spin with big arcs (~2 s, reads as a fifth hit) that live never showed: feel.json windDown.finisherReturn
  m1_4: FEEL.windDown.finisherReturn ? "m1_4_ret" : null,
  skill_q: null, e_tap: null,
};
/**
 * Roles whose clip plays out while she stands (any input still takes her out). (cutoffs 10-21, Dex: "I'm still seeing
 * some cut off parts of animations") hurt and knockdown too: their state ends before their drawing does (hurt: stun 22 of
 * the clip's 52 ticks), so the recovery to guard (hurt f008-f014, ko_trip's last) was cut to idle in one frame.
 */
const RETURNS = new Set(["m1_1_ret", "m1_2_ret", "m1_3_ret", "m1_4_ret", "run_stop", "dash", "hurt", "knockdown"]);

export class Zhusha {
  readonly body: Body;
  facing: 1 | -1 = 1;
  hp: number;
  /** Ticks since the killing blow (0: alive). */
  dead = 0;
  ultCd = 0;
  skillCd = 0;
  eCd = 0;
  dashCd = 0;
  checkpoint: [number, number] = [0, 0];
  state: State = "free";
  /** Ticks in the current state. */
  t = 0;
  /** The ult form: ticks left (0: her base form). */
  form = 0;
  clip: Swing = { id: "", index: 0, hitGroups: new Map(), hit: false };
  anim: AnimState = { role: "idle", t: 0, hitAt: null, hidden: false, flame: 0 };
  readonly pose = { sx: spring(), sy: spring(), lean: spring(0), rot: spring(0), oy: spring(0) };
  ghosts: Ghost[] = [];
  /** Hurt flash ticks; invulnerable ticks. */
  flash = 0;
  invuln = 0;
  /** The Q's pull-out on the exploded area: the blast's middle, the move's start, ticks left. */
  private qCam: { x: number; x0: number; t: number } | null = null;
  /** Smoothly damped ground slope (dy/dx, y down) under Zhusha; eases to 0 in air. */
  slope = 0;
  /** Smoothly damped ground slope angle in radians (atan(slope), clockwise y-down); exposed for stance & attack alignment. */
  slopeRad = 0;
  /**
   * The E's bolt in flight (Worker B 10-21: Dex "you can tell she shot something but there's no collision or
   * explosion"): from her soles' x along `dir` on her palm's line `y`, its nose `FEEL.e.boltFrom + boltSpeed * t` art px
   * out (as e_bolt draws it); it bursts (e_hit) on the first foe it reaches, else at the end of its reach `len`.
   */
  private bolt: { x0: number; y: number; dir: 1 | -1; slope: number; t: number; len: number; fx: { stop(): void } | null } | null = null;
  /** The last action taken (debug). */
  lastAction = "";
  /** R's phase (debug, drawing). */
  ultPhase: UltPhase | null = null;
  /** R's line: from the zenith to her (world px), while it fades. */
  streak: { x0: number; y0: number; x1: number; y1: number; life: number } | null = null;
  /** Ink / paint fade for defeat and respawn (0 = whole, 1 = gone). */
  ink = 0;
  /** R's smoke cloud after the impact (draw.ts), ticks into it and how long it lasts. */
  smoke: { x: number; y: number; t: number; life: number } | null = null;
  /** R, directed (ult.ts: the timeline, the camera's shots, the letterbox); the ult form's still idle and ghost blades (ultform.ts). */
  readonly r = new UltDirector();
  readonly uf = new UltForm();
  /** Set by the drawing side (anims.ts): has this anim's clip played out (true with no drawing)? Does a role have one? */
  clipDone: (a: AnimState, ult: boolean) => boolean = () => true;
  hasRole: (role: string, ult: boolean) => boolean = () => false;
  /** The drawing's anim.json for a role (its marks time the move), null for the white box. */
  clipOf: (role: string, ult: boolean) => AnimDef | null = () => null;
  /** Set by the drawing side (draw.ts): the slot an anim state shows and its clip tick (null: the white box). */
  clipAt: (a: AnimState, ult: boolean) => { slot: string; t: number; total: number } | null = () => null;
  /** The game's sprite effects (FX v2), when it has them: where one is built, it replaces the stand-in. */
  fx: ZFx | null = null;
  /** Plays a built effect if the game has it (true), else nothing (false: the caller draws its stand-in). */
  playFx(id: string, o: Parameters<ZFx["play"]>[1]): boolean {
    if (!this.fx?.has(id)) return false;
    this.fx.play(id, o);
    return true;
  }

  /** Plays a built effect and hands back its stop (null when the game does not have it). */
  private playFxHandle(id: string, o: Parameters<ZFx["play"]>[1]): { stop(): void } | null {
    if (!this.fx?.has(id)) return null;
    const h = this.fx.play(id, o) as { stop?: () => void } | undefined;
    return h && typeof h.stop === "function" ? { stop: () => h.stop!() } : { stop: () => {} };
  }

  /** The E's bolt, one tick: where its nose passes a foe it strikes there; at the end of its reach it bursts anyway. */
  private tickBolt(): void {
    const k = this.bolt;
    if (!k) return;
    const E = FEEL.e;
    const at = (t: number): number => Math.min(k.len, (E.boltFrom + E.boltSpeed * t) * ART_PX);
    // the stretch its nose covers on this tick's drawing (from the last drawing's nose to this one's)
    const a = k.t > 0 ? at(k.t - 1) : 0, z = at(k.t);
    k.t++;
    let hit: number | null = null;
    for (const fb of this.host.foes?.() ?? []) {
      const near = k.dir > 0 ? fb.x - k.x0 : k.x0 - (fb.x + fb.w);
      if (near + fb.w < a || near > z) continue;
      // a foe already over her muzzle is struck at the muzzle (never behind her)
      const d = Math.max(near, E.boltFrom * ART_PX);
      const by = k.y + k.dir * d * k.slope;
      if (by < fb.y || by > fb.y + fb.h) continue;
      if (hit === null || d < hit) hit = d;
    }
    if (hit === null && z < k.len) {
      // Crisp golden-azure ofuda talisman flight trail sparks along the exact sloped bolt trajectory
      if (!this.host.feel.reducedMotion) {
        const mid = (a + z) * 0.5;
        const tx = k.x0 + k.dir * mid;
        const ty = k.y + k.dir * mid * k.slope;
        this.host.vfx.spawn("embers.gold", { x: tx, y: ty, facing: k.dir, params: { count: 4, areaW: 18, areaH: 8 } });
        if (k.t % 2 === 1) {
          this.host.vfx.spawn("sparks.hit", { x: tx, y: ty, facing: k.dir, scale: 0.52, colour: "#9fe4ff", edge: "#f5d25c" });
        }
      }
      return;
    }
    const d = hit ?? k.len;
    const hy = k.y + k.dir * d * k.slope;
    k.fx?.stop();
    this.bolt = null;
    // the collision: the burst where it struck (a foe, else the end of its reach), every time
    const hx = k.x0 + k.dir * d;
    this.playFx("e_hit", { x: hx, y: hy, facing: k.dir });
    // High-contrast detonation sparkle so E's sloped impact reads clearly against bright skies & dark interiors
    this.host.vfx.spawn("flash.gold", { x: hx, y: hy, facing: k.dir, scale: 1.15 });
    this.host.vfx.spawn("sparks.hit", { x: hx, y: hy, facing: k.dir, scale: 1.1 });
    this.host.vfx.spawn("ring.small", { x: hx, y: hy, facing: k.dir, params: { r1: 38, thickness: 3, glow: 0, duration: 14 } });
    this.shake(hit === null ? 0.25 : 0.4);
  }

  /** Every sound cue with what made it (the audio lane listens here; feel.sound still gets id + volume). */
  onCue: ((c: Cue) => void) | null = null;
  /** The last cues (debug, tests, captures). */
  readonly cueLog: Cue[] = [];

  private host: ZhushaHost;
  /** The Q's shockwave origin (world x), for its fire's embers. */
  private qx: number | null = null;

  /**
   * (qdust 10-21) The Q's thrown floor: stones off the floor along the wave's road as its front passes (q_wave's front:
   * +750 art px at tick 11, +1553 at 23, +2565 at 39), heavier at its three booms, on real arcs that land, bounce and
   * settle on the floor (vfx.ts); the drawings' frozen shards are gone. Only where the floor carries on from her soles
   * (fx/contract.ts FxWalk, as the wave stands on it): none over a drop, none behind a wall.
   */
  private qDebris(g: FxWalk, qx: number, dir: 1 | -1): void {
    if (g.g0 === null) return;
    const front: [number, number][] = [[0, 0], [750, 11], [1553, 23], [2565, 39]];
    const tickAt = (c: number): number => {
      for (let i = 1; i < front.length; i++) {
        const [c0, t0] = front[i - 1]!, [c1, t1] = front[i]!;
        if (c <= c1) return t0 + ((c - c0) / (c1 - c0)) * (t1 - t0);
      }
      return 39;
    };
    for (const [c, boom] of [[220, false], [480, false], [750, true], [1150, false], [1553, true], [2050, false], [2565, true]] as const) {
      const k = Math.floor(c / FX_STRIP);
      if (g.kind(k) !== FX_FLOOR) continue;
      const params = boom ? { count: 18, speedMin: 2, speedMax: 5.4, angle: -72, areaW: 70 } : { count: 8, speedMin: 1.4, speedMax: 3.4, angle: -70, areaW: 50 };
      this.host.vfx.spawn("debris.stone", { x: qx + dir * c * ART_PX, y: g.g(k) - 1, facing: dir, params, delay: tickAt(c) });
    }
  }

  /** The floor along the Q wave's road from where it starts (fx/contract.ts FxWalk, as fx.ts stands the wave on it). */
  private qRoad(qx: number, dir: 1 | -1): FxWalk | null {
    const w = this.world;
    if (!w?.groundBelow) return null;
    return new FxWalk({
      px: qx, py: this.soleY, facing: dir, a: ART_PX, dip: FEEL.draw.dip, H, at: (x, y) => w.groundBelow!(x, y)?.y ?? null,
      ...(w.fxBlocked ? { blocked: w.fxBlocked.bind(w) } : {}),
    });
  }

  /**
   * (qdust 10-22 r4) Where the wave's road ends short of its reach (q_wave stops at +2717 art px), world px from its
   * start: a wall it crashes into (its booms go off there) or a lip over a void (it spills, its booms burst at the lip);
   * null: it runs its whole reach (or has no floor: its booms burst along it in the air).
   */
  private qRoadEnd(g: FxWalk): number | null {
    if (g.g0 === null) return null;
    for (let k = 0; k * FX_STRIP < 2717; k++) {
      const kind = g.kind(k);
      if (kind === FX_GONE) return (g.wall(k) ?? k * FX_STRIP) * ART_PX;
      if (kind === FX_VOID) return (g.lip(k)?.col ?? k * FX_STRIP) * ART_PX;
    }
    return null;
  }

  /** Where the Q's warp puts her soles down: the rest of the warp from this tick, then the creep (tickMove's carry). */
  private qWaveX(): number {
    const m = this.move, b = this.body;
    if (!m || m.id !== "skill_q") return b.x;
    const wt = m.def.warpTicks ?? 3, step = ((m.def.warp ?? 0) * H) / wt;
    const left = Math.max(0, wt - this.t + 1) * step;
    const creep = (step * 0.08) / (1 - (b.grounded ? 0.6 : 0.85));
    return b.x + m.dir * (left + (left > 0 ? creep : 0));
  }
  /**
   * The move playing: `carry` is her speed along it that is not her planted foot's (a lunge's or recoil's, momentum);
   * `lock` is m1_3's lunge: from x0, `travel` px along the move, homing on a foe (`foe`, last seen centred at fx).
   */
  private move: {
    id: string; def: ResolvedMove; startX: number; startY: number; dir: 1 | -1; fxDone: Set<number>; landed: boolean; carry: number;
    lock: { x0: number; travel: number; foe: boolean; fx: number } | null;
    dive: Dive | null;
  } | null = null;
  private moveStart = -9999;
  private chainIdx = -1;
  private chainEnd = -9999;
  private graceUntil = -1;
  private graceFrom = 0;
  private airJumps = 0;
  private coyote = 0;
  private cutDone = true;
  private airDashes = 0;
  private dashDir: 1 | -1 = 1;
  private dashProfile: number[];
  private fallSpeed = 0;
  private landT = 99;
  private lastLand = 0;
  /** Did locomotionAnim count this tick into landT (else update() does, so a landing inside a move ages too). */
  private landCounted = false;
  /** The slash trail carried on from a drawing the next move cut short (one at a time; trailOn). */
  private carried: Carried | null = null;
  private stopT = 99;
  private jumpT = 0;
  /** Calm outdoor daylight idle counter (ticks) driving a subtle sunlit blade micro-glint every ~4.5 s (270 ticks). */
  private idleGlintT = 0;
  /** Ticks since she started falling (jump_arc's fall drawings). */
  fallT = 0;
  private wasRunning = false;
  private tick = 0;
  private lastHits = 0;
  private formSerial = 0;
  private ultC: (UltCtx & FormCtx) | null = null;
  /** The world her move last moved in (its ground: where the dive's impact comes down). */
  private world: MoveWorld | null = null;

  /**
   * The floor under x near her feet (from `up` H above `y` down to `down` H below it), null: none there (a ledge, a gap,
   * her in the air) or no ground to ask (a ride). Effects that come off the floor start on it.
   */
  private floorAt(x: number, y = this.body.y, up = 0.4, down = 0.6): number | null {
    const g = this.world?.groundBelow?.(x, y - up * H)?.y;
    return g === undefined || g > y + down * H ? null : g;
  }
  private poseX: number | null = null;

  constructor(host: ZhushaHost, spawn: [number, number] = [0, 0]) {
    this.host = host;
    const [w, h] = FEEL.body.collider;
    this.body = { x: spawn[0], y: spawn[1], w, h, vx: 0, vy: 0, grounded: true, dropThrough: 0 };
    this.checkpoint = [spawn[0], spawn[1]];
    this.hp = FEEL.body.hp;
    this.dashProfile = Zhusha.profile();
  }

  /** The dash, tick by tick: two ticks to full burst, then an ease-out; the sum is the dash distance. */
  static profile(): number[] {
    const d = FEEL.dash;
    const n = d.ticks;
    const raw: number[] = [];
    for (let i = 0; i < n; i++) {
      const u0 = i / n, u1 = (i + 1) / n;
      const step = (1 - Math.pow(1 - u1, d.curve)) - (1 - Math.pow(1 - u0, d.curve));
      raw.push(step * Math.min(1, (i + 1) / (d.rampTicks + 1)));
    }
    const sum = raw.reduce((a, b) => a + b, 0);
    return raw.map((v) => (v / sum) * d.distance * H);
  }

  // --- the world's view of her ------------------------------------------------

  /** Run speed, world px per tick: 9 m/s, 11 m/s in the ult form (feel.json run.mps / ultMps). */
  get runSpeed(): number {
    return pt(runHps(FEEL, this.ultForm));
  }

  get ultForm(): boolean {
    return this.form > 0;
  }

  /** Immediately snaps slope / slopeRad to the ground beneath her (used on spawn / warp). */
  snapSlope(world: MoveWorld): void {
    const raw = this.body.grounded ? (world.slopeAt?.(this.body.x, this.body.y) ?? 0) : 0;
    this.slope = Math.abs(raw) < 0.002 ? 0 : Math.max(-0.95, Math.min(0.95, raw));
    this.slopeRad = Math.atan(this.slope);
  }

  /** Subtle athletic sprite pitch (radians, clockwise y-down) aligned to the current damped ground slope. */
  visualPitch(): number {
    if (Math.abs(this.slopeRad) < 0.005) return 0;
    const isAttack = this.state === "move";
    const gain = isAttack ? 0.80 : 0.52;
    const cap = isAttack ? 0.40 : 0.28;
    return Math.max(-cap, Math.min(cap, this.slopeRad * gain));
  }

  /** Her soles as drawn (her drawing sits feel.json draw.dip art px into the ground): effects anchored on her go there. */
  get soleY(): number {
    return this.body.y + FEEL.draw.dip * ART_PX;
  }

  /**
   * The dive's floor splash in the drawings showing now (feel.json m1_4 dive.slots splash), while she stands after its
   * touchdown: draw.ts cuts it where the floor under it ends (lip.ts). Null: no splash to place.
   */
  get diveSplash(): DiveSplash | null {
    const d = this.move?.dive;
    return this.state === "move" && d?.down && this.body.grounded ? d.slot.splash ?? null : null;
  }

  /** The widest zoom the framing may show now (the Q's pull-out), null: the world's framing. R frames itself (ult.ts shots). */
  get camZoom(): number | null {
    return this.qCam ? FEEL.q.camZoom : null;
  }

  /** A world x the frame should centre on now (the Q's exploded area, kept with her), null: follow her. */
  get camAt(): number | null {
    const q = this.qCam;
    if (!q) return null;
    // the blast's middle, drifting with her as she moves off from where she struck
    return q.x + (this.body.x - q.x0) * 0.5;
  }

  /** Not hittable now (dash i-frames, R, defeat, respawn blink). */
  get iframes(): boolean {
    if (this.dead > 0 || this.invuln > 0 || this.state === "ult" || this.state === "exit") return true;
    return this.state === "dash" && this.t < FEEL.dash.iframes;
  }

  hurtboxes(): WorldBox[] {
    if (this.dead > 0 || this.anim.hidden) return [];
    const b = this.body, w = FEEL.body.hurtW * BODY_H, h = FEEL.body.hurtH * BODY_H;
    return [{ x: b.x - w / 2, y: b.y - h, w, h }];
  }

  /** Her hits active this tick, as world boxes with the lab's hit data (props.ts and court.ts take them). */
  hitboxes(): { box: WorldBox; hb: ZHit }[] {
    const out: { box: WorldBox; hb: ZHit }[] = [];
    if (this.state === "ult") return this.r.hitboxes(this.ultCtx());
    const m = this.move;
    if (this.state !== "move" || !m) return out;
    // (Dex 10-21) stage 4 is a dive: it only hits when she is fully grounded (its ghost and second hit too)
    if (m.dive && (!m.dive.down || !this.body.grounded)) return out;
    const t = this.t, ult = this.ultForm, U = FEEL.ult;
    m.def.hits.forEach((h, i) => {
      if (t >= h.at && t < h.at + h.len) out.push(...this.hitOf(h, `${this.clip.id}:${i}`, m, 1, ult ? U.dmgMul : 1, m.def.rects?.[t] ?? null, t === h.at));
      // the form's ghost: each M1 hit lands again a moment later, a little longer, at 60%
      if (ult && m.id.startsWith("m1_")) {
        const g = h.at + U.ghostDelay;
        if (t >= g && t < g + h.len) out.push(...this.hitOf(h, `${this.clip.id}:${i}:ghost`, m, U.ghostReach, U.dmgMul * U.ghostDmg, m.def.rects?.[t - U.ghostDelay] ?? null, false));
      }
    });
    return out;
  }

  /**
   * A hit's boxes this tick: the drawing's own (derived.json: the boxes over its slash, art px from her pivot) or, with
   * none, feel.json's box; plus, on its first tick, its break reach (the Q / E destruction band) when it has one.
   */
  private hitOf(h: HitDef, group: string, m: { startX: number; startY: number; dir: 1 | -1 }, reach: number, mul: number, rects: Rect[] | null, first: boolean): { box: WorldBox; hb: ZHit }[] {
    const f = h.anchor === "start" ? m.dir : this.facing;
    const ox = h.anchor === "start" ? m.startX : this.body.x;
    const oy = h.anchor === "start" ? m.startY : this.body.y;
    const K = BODY_H, A = ART_PX;
    const W = FEEL.weights[h.weight];
    const make = (box: WorldBox): { box: WorldBox; hb: ZHit } => ({
      box,
      hb: {
        ...box,
        damage: Math.round(h.dmg * mul),
        knockback: [pt(h.kb[0]), -pt(h.kb[1])],
        hitstop: Math.min(FEEL.hitstopCap, W.hitstop),
        group,
        heavy: h.weight === "heavy" || h.weight === "q" || h.weight === "ult",
        hitVfx: h.weight === "light" ? "hit.light" : "hit.heavy",
        brk: h.break ? { ...h.break, ox, dir: f } : undefined,
        fxHit: this.move ? impactSlash(this.move.id, h.weight, this.ultForm) : undefined,
        ...(this.move?.dive ? { fxY: this.diveImpactY(), fxX: this.diveContactX() } : {}),
      },
    });
    const sl = Math.abs(this.slope) > 0.02 ? this.slope : 0;
    const pitchBox = (box: WorldBox, refX: number): WorldBox => {
      if (sl === 0) return box;
      const dxMid = box.x + box.w * 0.5 - refX;
      const dy = Math.max(-1.6 * BODY_H, Math.min(1.6 * BODY_H, dxMid * sl));
      const pad = Math.min(0.35 * BODY_H, Math.abs(box.w * sl) * 0.35);
      return { x: box.x, y: box.y + dy - pad * 0.5, w: box.w, h: box.h + pad };
    };
    const out: { box: WorldBox; hb: ZHit }[] = [];
    if (rects) {
      // the drawing's boxes sit where the drawing is: on her, whatever the hit's anchor
      const bx = this.body.x, by = this.body.y, bf = this.facing;
      for (const [x0, y0, x1, y1] of rects) {
        const a = x0 * reach, b = x1 * reach;
        out.push(make(pitchBox({ x: bf > 0 ? bx + a * A : bx - b * A, y: by + y0 * A, w: (b - a) * A, h: (y1 - y0) * A }, bx)));
      }
    } else {
      const [fw, up, w0, hh] = h.box;
      const w = w0 * reach;
      out.push(make(pitchBox({ x: f > 0 ? ox + fw * K : ox - (fw + w) * K, y: oy - (up + hh) * K, w: w * K, h: hh * K }, ox)));
    }
    // the reach is a world effect (the Q's blast, the E's beam): world H, whatever her drawn size (charScale)
    const R = h.break?.reach;
    if (R && first) {
      const [fw, up, w, hh] = R;
      const r = make(pitchBox({ x: f > 0 ? ox + fw * H : ox - (fw + w) * H, y: oy - (up + hh) * H, w: w * H, h: hh * H }, ox));
      r.hb.brk = { ...r.hb.brk!, area: true };
      // a reach that only breaks never hurts (the champion takes the hit's own boxes); one that hurts shares the hit's
      // group, so a target in both is hit once
      if (!h.break?.damages) {
        r.hb.damage = 0;
        r.hb.group = `${group}:reach`;
      }
      out.push(r);
    }
    return out;
  }

  /** Her head from the soles (world px, facing right): the box's top; draw.ts swaps in a drawing's own. */
  headFromBox(): [number, number] {
    const lean = this.pose.lean.v;
    const h = BODY_H * this.pose.sy.v;
    return [lean * h, -h - 0.03 * BODY_H + this.pose.oy.v];
  }

  /**
   * Subtle sunlit jade-ivory micro-glint off Zhusha's resting cyan-jade sword blade every ~4.5 s (270 ticks)
   * while standing calmly idle outdoors in daylight (not inside Hall of Works, not in a bout, not in a modal;
   * reducedMotion-safe, 0.0 ms idle hot-loop cost).
   */
  tickIdleBladeGlint(outdoorDaylight: boolean): boolean {
    const b = this.body;
    if (
      !outdoorDaylight
      || this.host.feel.reducedMotion
      || this.state !== "free"
      || !b.grounded
      || Math.abs(b.vx) >= 0.08
      || this.anim.hidden
    ) {
      this.idleGlintT = 0;
      return false;
    }
    if (++this.idleGlintT < 270) return false;
    this.idleGlintT = 0;
    const gx = b.x + this.facing * 0.18 * BODY_H;
    const gy = b.y - 0.48 * BODY_H;
    this.host.vfx.spawn("flash.gold", {
      x: gx, y: gy, facing: this.facing, scale: 0.42,
      core: "#ffffff", colour: "#d8fff4", edge: "#f5df96",
    });
    this.host.vfx.spawn("sparks.hit", {
      x: gx, y: gy, facing: this.facing, scale: 0.34,
      colour: "#e4fff7", edge: "#f5df96",
      params: { count: 2, speedMin: 0.45, speedMax: 1.15, spread: 110, angle: -85, gravity: 0.04, lifeMin: 9, lifeMax: 15 },
    });
    return true;
  }

  // --- taking hits ------------------------------------------------------------

  /** A hit on her: damage, which way it came from (+1: from her left, pushing right), knockback px/tick. */
  hit(damage: number, dir: number, kb?: [number, number]): boolean {
    if (this.iframes) return false;
    const s = this.host;
    this.hp = Math.max(0, this.hp - damage);
    this.flash = 10;
    this.cue("hurt", 1, "hurt", "hurt", damage >= FEEL.hurt.heavyFrom ? "heavy" : "light");
    s.vfx.spawn("hit.player", { x: this.body.x, y: this.body.y - 0.5 * H, facing: dir });
    if (this.hp <= 0) {
      this.startDefeat(dir);
      return true;
    }
    if (this.ultForm && FEEL.ult.superArmour) {
      // the form's super armour: it costs health and flashes, nothing moves her
      s.feel.freeze(4);
      return true;
    }
    const heavy = damage >= FEEL.hurt.heavyFrom;
    const f = dir >= 0 ? 1 : -1;
    this.facing = (-f) as 1 | -1;
    const K = heavy ? FEEL.knockdown.kb : FEEL.hurt.kb;
    this.body.vx = kb ? kb[0] * f : pt(K[0]) * f;
    this.body.vy = kb ? kb[1] : -pt(K[1]);
    this.body.grounded = false;
    this.move = null;
    this.qCam = null;
    this.setState(heavy ? "down" : "hurt");
    this.downBounced = false;
    this.invuln = heavy ? 0 : FEEL.hurt.iframes;
    // the weight of being hit (Dex 10-19: damage reactions read heavy): a long stop, a red flash, the frame kicked
    s.feel.freeze(heavy ? FEEL.hurt.heavyFreeze : FEEL.hurt.freeze);
    s.vfx.spawn("burst.red", { x: this.body.x, y: this.body.y - 0.55 * BODY_H, facing: dir, scale: heavy ? 1.4 : 1 });
    if (heavy) s.feel.impactFrame("invert", 2);
    this.shake(heavy ? 0.6 : 0.35);
    s.camera.zoomPunch(heavy ? 1 : 0.5);
    return true;
  }

  private startDefeat(dir: number): void {
    this.move = null;
    this.setState("dead");
    this.dead = 1;
    this.body.vx = pt(4) * (dir >= 0 ? 1 : -1);
    this.body.vy = -pt(4);
    this.body.grounded = false;
    this.host.feel.slowmo(0.4, 30);
    this.shake(0.6);
  }

  // --- the tick ---------------------------------------------------------------

  update(input: Input, world: MoveWorld): void {
    this.tick = input.tick;
    const trail = this.trailShown();
    if (this.dashCd > 0) this.dashCd--;
    if (this.skillCd > 0) this.skillCd--;
    if (this.eCd > 0) this.eCd--;
    if (this.ultCd > 0) this.ultCd--;
    if (this.invuln > 0) this.invuln--;
    if (this.flash > 0) this.flash--;
    if (this.streak && --this.streak.life <= 0) this.streak = null;
    if (this.smoke && ++this.smoke.t >= this.smoke.life) this.smoke = null;
    for (const g of this.ghosts) g.life--;
    this.ghosts = this.ghosts.filter((g) => g.life > 0);
    this.t++;
    this.landCounted = false;
    switch (this.state) {
      case "dead": this.tickDead(world); break;
      case "ult": this.r.tick(this.ultCtx(), input, world); break;
      case "exit": this.tickExit(world); break;
      case "hurt": this.tickHurt(input, world); break;
      case "down": this.tickDown(input, world); break;
      case "dash": this.tickDash(input, world); break;
      case "move": this.tickMove(input, world); break;
      default: this.tickFree(input, world); break;
    }
    // (cutoffs 10-21) the landing's age runs whatever she is doing: a landing during a move / hurt / knockdown (m1_4's
    // hop, the ult chain's, a knock-up) used to stay "just landed" until she was next free, however much later, so the
    // move's last drawings and its return were cut for jump_arc's landing crouch (the pose pop)
    if (!this.landCounted && this.body.grounded && this.landT < 99) this.landT++;
    this.tickBolt();
    if (this.form > 0 && this.state !== "ult" && this.state !== "exit" && --this.form === 0) this.startExit();
    this.r.after(this.state === "ult");
    this.uf.tick(this.ultCtx());
    // the Q's pull-out lets go when its time is up, or she has gone far from the blast, or R / defeat take the frame
    const q = this.qCam;
    if (q && (--q.t <= 0 || this.state === "ult" || this.dead > 0 || Math.abs(this.body.x - q.x) > FEEL.q.camLeave * H)) this.qCam = null;
    this.tickPose();
    this.keepTrail();
    this.trailOn(trail);
  }

  /**
   * (cutoffs 10-21, Dex: "I'm still seeing some cut off parts of animations ... it's mostly trails") Her drawing as the
   * tick starts, when its slash trail is also an effect of its own (fx <slot>_trail: the trail px of each drawing,
   * same pivot and ticks): which slot, at which clip tick, where.
   */
  private trailShown(): TrailAt | null {
    if (!this.fx?.playFrom || this.anim.hidden) return null;
    const c = this.clipAt(this.anim, this.ultForm);
    if (!c || !this.fx.has(`${c.slot}_trail`)) return null;
    return { slot: c.slot, t: c.t, total: c.total, x: this.body.x, y: this.soleY, facing: this.facing, grounded: this.body.grounded };
  }

  /**
   * The drawing was cut short this tick (the next move of the chain, a dash, Q, E, a hit, walking off: another slot now,
   * or the same one from its start): its trail carries on from the clip tick it was cut at, where it was drawn, and fades
   * out as it would have (the chain's timing is untouched; mashing m1 used to drop m1_1's crescent f005 and its whole fade).
   */
  private trailOn(was: TrailAt | null): void {
    if (!was) return;
    const now = this.anim.hidden ? null : this.clipAt(this.anim, this.ultForm);
    if (now && now.slot === was.slot && now.t >= was.t) return;
    const from = Math.floor(was.t) + 1;
    if (from >= was.total) return;
    // (cutoffs r2, critic: after a jump attack the carried m1_2 sweep hung 100-150 px over the floor) only from the
    // ground: her trail drawings sit on her soles' floor line (m1_2's sweep, m1_4's crescents hug it), so one carried
    // from the air would stay where she was in the air; in the air her drawing's trail goes with her drawing, as live
    if (!was.grounded) return;
    // one at a time (mashing left two beside the current move), and quick: the rest of the trail plays out in at most
    // feel.json trailCarry.ticks (the normal chain reads as Dex has it: one slash on screen, its predecessor dissolving)
    this.carried?.h.stop();
    this.carried = null;
    const rate = Math.max(1, (was.total - from) / FEEL.trailCarry.ticks);
    const h = this.fx?.playFrom?.(`${was.slot}_trail`, { x: was.x, y: was.y, facing: was.facing, slope: this.slope }, from, rate);
    if (h && typeof h === "object") this.carried = { h: h as Carried["h"], facing: was.facing, withHer: true };
  }

  /**
   * (cutoffs r2, critic: lunging or running on, the carried trails were left 150-250 screen px behind her) The carried
   * trail goes with her while she attacks on or runs on, on the ground, facing the way she cut it (her drawing's trail
   * moved with her the same way); once she leaves the ground, turns, dashes off or is hit, it stays where it is (on the
   * floor) and fades there.
   */
  private keepTrail(): void {
    const c = this.carried;
    if (!c) return;
    if (c.h.alive === false) {
      this.carried = null;
      return;
    }
    if (!c.withHer) return;
    if (!this.body.grounded || this.facing !== c.facing || this.anim.hidden || (this.state !== "move" && this.state !== "free")) {
      c.withHer = false;
      return;
    }
    c.h.moveTo?.(this.body.x, this.soleY);
  }

  private setState(s: State): void {
    this.state = s;
    this.t = 0;
  }

  /** A press of `a` still alive: within its buffer, or made during the current move (kept until a window takes it). */
  private live(input: Input, a: Action, buf: number): boolean {
    const t = input.pressTick(a);
    if (t === undefined) return false;
    if (input.tick - t <= buf) return true;
    if ((this.state === "move" || this.state === "dash") && t >= this.moveStart) return true;
    return input.tick <= this.graceUntil && t >= this.graceFrom;
  }

  private gravityStep(input: Input, mul = 1): void {
    const J = FEEL.jump, b = this.body;
    const g0 = (2 * J.height * H) / (J.riseTicks * J.riseTicks);
    let g = g0 * mul;
    const held = input.isDown("jump");
    if (b.vy > 0) g *= J.fallGravity;
    if (!b.grounded && held && Math.abs(b.vy) < pt(J.hangSpeed)) g *= J.hangGravity;
    let max = pt(J.maxFall);
    if (!b.grounded && b.vy > -pt(J.hangSpeed) && input.isDown("down")) {
      g *= J.fastFall;
      max = pt(J.fastFallMax);
    }
    b.vy = Math.min(max, b.vy + g);
  }

  private moveBody(world: MoveWorld): boolean {
    const b = this.body;
    this.world = world;
    if (b.vy > 0) this.fallSpeed = b.vy;
    const { landed } = world.move(b, b.vx, b.vy);
    if (b.grounded) {
      // Snappier coyote-time on steep diagonal walkways (+2) and narrow Pillar Hop spires (+3)
      const onSlope = Math.abs(this.slope) > 0.15;
      const onSpire = !!world.standingOn?.name?.startsWith("hop-");
      this.coyote = FEEL.jump.coyote + (onSpire ? 3 : onSlope ? 2 : 0);
      this.airJumps = FEEL.jump.airJumps;
      this.airDashes = this.ultForm ? FEEL.ult.airDashes : FEEL.dash.airDashes;
    } else if (this.coyote > 0) this.coyote--;
    // Smoothly track ground slope angle while grounded (bounded per-tick delta prevents angular pops on
    // abrupt switchbacks like The Peak's Chain Stair or Shiraito's 37° ramp); ease back to 0 in air
    const rawSlope = b.grounded ? (world.slopeAt?.(b.x, b.y) ?? 0) : 0;
    const targetSlope = Math.max(-0.95, Math.min(0.95, rawSlope));
    const slopeRate = b.grounded ? 0.30 : 0.18;
    const maxSlopeStep = b.grounded ? 0.22 : 0.16;
    const slopeDelta = (targetSlope - this.slope) * slopeRate;
    this.slope += Math.max(-maxSlopeStep, Math.min(maxSlopeStep, slopeDelta));
    if (Math.abs(this.slope) < 0.002 && targetSlope === 0) this.slope = 0;
    this.slopeRad = Math.atan(this.slope);
    if (landed) this.onLand();
    return landed;
  }

  private onLand(): void {
    const hs = (this.fallSpeed * 60) / H; // H/s
    // the dive touching down is the move's own landing (its drawing, then the chop)
    if (this.state === "move" && this.move?.dive && !this.move.dive.down) {
      this.diveLand(this.move.dive);
      this.fallSpeed = 0;
      return;
    }
    this.lastLand = hs;
    this.landT = 0;
    const L = FEEL.land, s = this.host;
    // the dust her soles blast out (Worker B 10-21, Dex: "Landing makes no sense with the effect"): on this tick, at
    // her soles on the floor, both ways along it, the bigger curl the way she travels (drawn facing right)
    const way = Math.abs(this.body.vx) > 0.5 ? (Math.sign(this.body.vx) as 1 | -1) : this.facing;
    const walkName = this.world?.standingOn?.name ?? "";
    const surf = this.world?.lastSurface ?? "stone";
    const microZone = surfaceMicroZone(this.world);
    const dustCol = microZone === "wet-slate" ? "#8ba0ad" : (SURFACE_DUST[surf] ?? SURFACE_DUST.stone);
    const onSpire = walkName.startsWith("hop-");
    const onSlope = Math.abs(this.slope) > 0.12;
    const slopeTilt = Math.abs(this.slopeRad) > 0.08 ? this.slopeRad : 0;
    const slopeDeg = slopeTilt !== 0 ? (slopeTilt * 180) / Math.PI : 0;
    const tx = Math.cos(slopeTilt) * 6, ty = Math.sin(slopeTilt) * 6;
    const velScale = Math.min(1.18, 0.56 + (hs / 24) * 0.52);
    if (hs >= L.heavyFrom) {
      this.shake(L.heavyShake + 0.1);
      this.pose.sy.v = 0.84;
      this.pose.sx.v = 1.14;
      if (surf === "water") {
        this.spawnWaterWade(this.body.x, this.body.y, way, this.fallSpeed >= 9 ? "plunge" : "landHeavy", slopeTilt);
      } else if (surf === "wood") {
        if (!this.playFx("land_dust", { x: this.body.x, y: this.soleY, facing: way, slope: this.slope })) {
          s.vfx.spawn("dust.land", { x: this.body.x, y: this.body.y, facing: 1, rotation: slopeDeg, colour: "#d8b489", edge: "#a87e52" });
        }
        this.spawnWoodCedarPuff(this.body.x, this.body.y, way, "landHeavy", velScale, slopeTilt);
      } else {
        if (!this.playFx("land_dust", { x: this.body.x, y: this.soleY, facing: way, slope: this.slope })) s.vfx.spawn("dust.land", { x: this.body.x, y: this.body.y, facing: 1, rotation: slopeDeg, colour: dustCol });
        // Velocity-scaled, slope-aligned, surface-matched twin heel puffs so high drops & steep ramps feel weighty
        if (!s.feel.reducedMotion) {
          s.vfx.spawn("dust.kick", { x: this.body.x - tx, y: this.body.y - ty, facing: -1, rotation: slopeDeg, scale: velScale, colour: dustCol });
          s.vfx.spawn("dust.kick", { x: this.body.x + tx, y: this.body.y + ty, facing: 1, rotation: slopeDeg, scale: velScale, colour: dustCol });
          if (surf === "grass") this.spawnGrassFlick(this.body.x, this.body.y, way, "landHeavy", slopeTilt);
        }
      }
      // Crisp steep-drop heavy landing ring + surface-matched spark accent across dry surfaces (reducedMotion-safe, zero ring.small)
      if (surf !== "water" && this.fallSpeed >= 22) {
        const reduced = !!s.feel.reducedMotion;
        const rCol = surf === "wood" ? "#f0c892" : surf === "grass" ? "#8ad26a" : "#e8e0cf";
        const rEdge = surf === "wood" ? "#a87e52" : surf === "grass" ? "#3f7337" : "#b8ae9e";
        s.vfx.spawn("ring.dust", {
          x: this.body.x, y: this.body.y - 1, facing: way, rotation: slopeDeg,
          core: "#ffffff", colour: rCol, edge: rEdge,
          params: { r0: 4, r1: reduced ? 24 : 36, thickness: 2.4, flat: 0.22, glow: 0, duration: reduced ? 12 : 16 },
        });
        if (!reduced) {
          s.vfx.spawn("sparks.hit", {
            x: this.body.x, y: this.body.y - 3, facing: way, rotation: slopeDeg, scale: 0.64,
            colour: rCol, edge: rEdge,
            params: { count: 5, speedMin: 1.3, speedMax: 3.1, spread: 135, angle: -90 + slopeDeg, gravity: 0.16, lifeMin: 9, lifeMax: 16 },
          });
        }
      }
      this.cue("land", 1, "land", "land", "medium");
    } else if (hs >= L.squashFrom) {
      this.pose.sy.v = 0.92;
      this.pose.sx.v = 1.06;
      if (surf === "water") {
        this.spawnWaterWade(this.body.x, this.body.y, way, this.fallSpeed >= 9 ? "plunge" : "land", slopeTilt);
      } else {
        if (!this.playFx("land_dust_s", { x: this.body.x, y: this.soleY, facing: way, slope: this.slope })) s.vfx.spawn("dust.land", { x: this.body.x, y: this.body.y, facing: 1, rotation: slopeDeg, scale: 0.6, colour: dustCol });
        if ((onSlope || onSpire || microZone === "boardwalk") && !s.feel.reducedMotion) {
          s.vfx.spawn("dust.kick", { x: this.body.x, y: this.body.y, facing: -way, rotation: slopeDeg, scale: Math.min(0.95, velScale * 0.85), colour: dustCol });
          if (onSpire) s.vfx.spawn("dust.kick", { x: this.body.x, y: this.body.y, facing: way, rotation: slopeDeg, scale: Math.min(0.85, velScale * 0.72), colour: dustCol });
          if (microZone === "boardwalk") {
            s.vfx.spawn("embers.gold", {
              x: this.body.x, y: this.body.y - 2, facing: way,
              colour: "#d9a96c", edge: "#8f6236",
              params: { count: 3, areaW: 12, areaH: 4, speedMin: 0.3, speedMax: 0.9, spread: 120, angle: -90 + slopeDeg, gravity: 0.014, lifeMin: 14, lifeMax: 22 },
            });
          }
        }
      }
      this.cue("land", 0.5, "land", "land", "light");
    }
    this.fallSpeed = 0;
  }

  /**
   * Subtle sunlit emerald grass-blade flicks (`#6ea854`/`#3f7337`) on `surface === "grass"` walks
   * (Western Pass alpine meadow & grassy highland verges) during sprint turns, grounded dashes, and
   * heavy landings — completing 4/4 distinct tactile surface FX (`grass`, `stone`, `wood`, `water`;
   * reducedMotion-safe, zero ring.small, 0.0 ms cost outside grass).
   */
  private spawnGrassFlick(x: number, y: number, dir: 1 | -1, tier: "turn" | "dash" | "landHeavy", slopeRad = 0): void {
    if (this.host.feel.reducedMotion) return;
    const isLand = tier === "landHeavy";
    const slopeDeg = Math.abs(slopeRad) > 0.08 ? (slopeRad * 180) / Math.PI : 0;
    this.host.vfx.spawn("feathers", {
      x: isLand ? x : x - dir * 6, y: y - 3, facing: -dir, rotation: slopeDeg,
      colour: "#6ea854", edge: "#3f7337",
      params: {
        count: 2, areaW: isLand ? 20 : 14, areaH: 6,
        speedMin: isLand ? 1.0 : 0.85, speedMax: isLand ? 2.4 : 2.1,
        spread: isLand ? 120 : 65, angle: isLand ? -90 + slopeDeg : (dir > 0 ? -140 : -40),
        gravity: 0.045, drag: 0.96, lifeMin: 18, lifeMax: 30, sizeMin: 2, sizeMax: 3,
      },
    });
  }

  /**
   * Subtle warm cedar-plank dust puffs (`#d8b489`/`#a87e52`, distinct from cool stone `#dcd4c7` &
   * splash-pool turquoise `#d8fcf8`) across every `surface === "wood"` walk (Kagami Jetty, Hoài Phố
   * Boardwalk, East Pavilion decks & bridges, Hall galleries) on sprint turns, dashes, and heavy landings
   * (reducedMotion-safe, zero ring.small, 0.0 ms idle cost).
   */
  private spawnWoodCedarPuff(x: number, y: number, dir: 1 | -1, tier: "turn" | "dash" | "landHeavy", scale = 1, slopeRad = 0): void {
    const reduced = !!this.host.feel.reducedMotion;
    const colour = "#d8b489", edge = "#a87e52";
    const slopeDeg = Math.abs(slopeRad) > 0.08 ? (slopeRad * 180) / Math.PI : 0;
    if (tier === "landHeavy") {
      if (reduced) {
        this.host.vfx.spawn("dust.kick", { x, y, facing: dir, rotation: slopeDeg, scale: 0.64, colour, edge });
        return;
      }
      const tx = Math.cos(slopeRad) * 6, ty = Math.sin(slopeRad) * 6;
      this.host.vfx.spawn("dust.kick", { x: x - tx, y: y - ty, facing: -1, rotation: slopeDeg, scale, colour, edge });
      this.host.vfx.spawn("dust.kick", { x: x + tx, y: y + ty, facing: 1, rotation: slopeDeg, scale, colour, edge });
      this.host.vfx.spawn("embers.gold", {
        x, y: y - 2, facing: dir, colour, edge,
        params: { count: 4, areaW: 16, areaH: 4, speedMin: 0.4, speedMax: 1.1, spread: 140, angle: -90 + slopeDeg, gravity: 0.015, lifeMin: 16, lifeMax: 26 },
      });
      return;
    }
    const isDash = tier === "dash";
    this.host.vfx.spawn("dust.kick", {
      x: isDash ? x - dir * 6 : x, y, facing: -dir, rotation: slopeDeg,
      scale: reduced ? (isDash ? 0.62 : 0.56) : (isDash ? 0.90 : 0.80),
      colour, edge,
    });
    if (reduced) return;
    this.host.vfx.spawn("embers.gold", {
      x: isDash ? x - dir * 5 : x, y: y - 2, facing: -dir, colour, edge,
      params: {
        count: 3, areaW: 12, areaH: 4,
        speedMin: isDash ? 0.45 : 0.35, speedMax: isDash ? 1.2 : 1.0,
        spread: isDash ? 70 : 85, angle: dir > 0 ? -145 : -35, gravity: 0.014, lifeMin: 14, lifeMax: 24,
      },
    });
  }

  /**
   * Dedicated turquoise water-wade splash droplets, Prow-Leap celebratory plunge plumes, and concentric
   * surface ripples on `surface === "water"` (Hoài Phố's sunken stone splash pool) instead of dry dust
   * (reducedMotion-safe, 0.0 ms cost outside water, zero ring.small).
   */
  private spawnWaterWade(x: number, y: number, dir: 1 | -1, tier: "stride" | "turn" | "dash" | "land" | "landHeavy" | "plunge", slopeRad = 0): void {
    const reduced = !!this.host.feel.reducedMotion;
    const slopeDeg = Math.abs(slopeRad) > 0.08 ? (slopeRad * 180) / Math.PI : 0;
    if (tier === "plunge") {
      // Celebratory turquoise-white Prow-Leap plunge plume + dual staggered concentric ripples
      this.host.vfx.spawn("ring.dust", {
        x, y: y - 1, facing: dir, rotation: slopeDeg,
        core: "#ffffff", colour: "#d8fcf8", edge: "#6cc8cc",
        params: { r0: 3, r1: reduced ? 28 : 42, thickness: 2.8, flat: 0.22, glow: 0, duration: reduced ? 16 : 20 },
      });
      if (reduced) {
        this.host.vfx.spawn("flash.gold", {
          x, y: y - 8, facing: dir, scale: 0.58,
          core: "#ffffff", colour: "#eefefc", edge: "#6cc8cc",
        });
        return;
      }
      this.host.vfx.spawn("ring.dust", {
        x, y: y - 1, facing: dir, delay: 6, rotation: slopeDeg,
        core: "#ffffff", colour: "#d8fcf8", edge: "#6cc8cc",
        params: { r0: 5, r1: 54, thickness: 2.0, flat: 0.22, glow: 0, duration: 22 },
      });
      // Tall celebratory turquoise-white fountain plume rising cleanly from the pool
      this.host.vfx.spawn("sparks.hit", {
        x, y: y - 4, facing: 1, scale: 0.92,
        colour: "#eefefc", edge: "#5ac2c8",
        params: { count: 11, speedMin: 2.2, speedMax: 5.4, spread: 75, angle: -90 + slopeDeg, gravity: 0.17, lifeMin: 12, lifeMax: 22 },
      });
      // Wide turquoise splash crown fanning outward across the pool surface
      this.host.vfx.spawn("sparks.hit", {
        x, y: y - 3, facing: -dir, scale: 0.72,
        colour: "#d8fcf8", edge: "#6cc8cc",
        params: { count: 7, speedMin: 1.4, speedMax: 3.4, spread: 145, angle: -90 + slopeDeg, gravity: 0.16, lifeMin: 10, lifeMax: 18 },
      });
      return;
    }
    const isLand = tier === "land" || tier === "landHeavy";
    const r1 = tier === "landHeavy" ? (reduced ? 22 : 34)
      : tier === "dash" ? (reduced ? 16 : 24)
      : tier === "land" ? (reduced ? 16 : 22)
      : tier === "turn" ? (reduced ? 12 : 18) : 14;
    if (!reduced || tier !== "stride") {
      this.host.vfx.spawn("ring.dust", {
        x, y: y - 1, facing: dir, rotation: isLand || tier === "turn" ? slopeDeg : 0,
        core: "#ffffff", colour: "#d8fcf8", edge: "#6cc8cc",
        params: { r0: 2, r1, thickness: tier === "landHeavy" ? 2.6 : 2, flat: 0.22, glow: 0, duration: isLand ? 16 : 12 },
      });
    }
    if (reduced) return;
    const count = tier === "landHeavy" ? 7 : tier === "dash" ? 5 : tier === "turn" || tier === "land" ? 4 : 3;
    const angle = isLand ? -90 + slopeDeg : (dir > 0 ? -135 : -45);
    const spread = isLand ? 140 : tier === "dash" ? 80 : 65;
    this.host.vfx.spawn("sparks.hit", {
      x: isLand ? x : x - dir * 5, y: y - 3, facing: -dir,
      scale: tier === "landHeavy" ? 0.68 : tier === "dash" ? 0.58 : 0.46,
      colour: "#d8fcf8", edge: "#6cc8cc",
      params: {
        count, speedMin: isLand ? 1.2 : 0.9, speedMax: tier === "landHeavy" ? 3.2 : 2.3,
        spread, angle, gravity: 0.16, lifeMin: 8, lifeMax: 15,
      },
    });
  }

  /**
   * The dive touches down (feel.json m1_4 dive): the dust her soles blast out goes BEHIND her on the floor (Dex: her
   * outfit is never covered; the front-layer curls hid her boots), the small one off the hop, the big one off a real
   * dive; the same shake and cue the landing always had. Her landing pose never replays after the move (Dex 10-21: the
   * stale jump_arc crouch, and the ult form's floor glow disc, cut the move's own ending and return).
   */
  private diveLand(d: Dive): void {
    const L = FEEL.land, b = this.body;
    this.lastLand = 0;
    this.landT = 99;
    d.down = true;
    const big = b.y - d.top > 1.2 * H;
    if (!this.playFx(big ? "land_dust" : "land_dust_s", { x: b.x, y: this.soleY, facing: this.facing, layer: "back" })) this.host.vfx.spawn("dust.land", { x: b.x, y: b.y, facing: 1, scale: big ? 1 : 0.6 });
    this.shake(L.heavyShake + 0.1);
    this.cue("land", 1, "land", "land", "medium");
  }

  /** Where the dive's blade meets the floor (world x), from its hit drawing (feel.json m1_4 dive.slots contact). */
  private diveContactX(): number {
    const c = this.move?.dive?.slot.contact ?? 54;
    return this.body.x + this.facing * c * ART_PX;
  }

  /** A dive's impact on a foe: its arc comes down onto the floor the blade struck (else her floor). */
  private diveImpactY(): number {
    const b = this.body;
    const g = this.floorAt(this.diveContactX(), b.y, 0.4, 0.4) ?? b.y;
    return g - (FEEL.moves.m1_4?.dive?.impactDrop ?? 165) * ART_PX;
  }

  // --- moving -----------------------------------------------------------------

  private tickFree(input: Input, world: MoveWorld): void {
    const b = this.body, R = FEEL.run, J = FEEL.jump, B = FEEL.buffer;
    const ax = input.axis();
    // actions out of free movement: R, Q, E, dash, attack (the latest press wins ties)
    if (this.tryUlt(input, world)) return;
    if (this.skillCd <= 0 && this.live(input, "skill", B.skill)) { input.consume("skill"); this.startMove("skill_q", input); return; }
    if (this.eReady(input) && this.live(input, "e", B.skill)) { input.consume("e"); this.startMove("e_tap", input); return; }
    if (this.dashReady() && this.live(input, "m2", B.dash)) { input.consume("m2"); this.startDash(input); return; }
    if (this.live(input, "m1", B.attack)) {
      input.consume("m1");
      const next = this.tick - this.chainEnd <= B.chainGrace && this.chainIdx >= 0 && this.chainIdx < 3 ? this.chainIdx + 1 : 0;
      this.startMove(M1[next]!, input);
      return;
    }
    // run (gentle natural diagonal footing normalization on steep slopes; 100% untouched on flat ground)
    const slopeNorm = b.grounded && Math.abs(this.slope) > 0.12 ? 1 / Math.sqrt(1 + this.slope * this.slope * 0.45) : 1;
    const V = this.runSpeed * slopeNorm;
    const target = ax * V;
    const turning = ax !== 0 && Math.sign(b.vx) === -ax;
    // Smooth slope walk-to-run acceleration & crisp downhill-to-uphill pivot bite on steep ramps/switchbacks
    const steepSlope = Math.abs(this.slope) > 0.14;
    const slopeAccel = b.grounded && ax !== 0 && !turning && steepSlope
      ? (ax * this.slope > 0 ? 1.06 : 0.96)
      : b.grounded && turning && steepSlope ? 1.08 : 1;
    let rate: number;
    if (b.grounded) rate = ax !== 0 ? (V / (turning ? R.turnTicks : R.accelTicks)) * slopeAccel : V / R.stopTicks;
    else rate = ax !== 0 ? V / R.airAccelTicks : V / R.airStopTicks;
    const prevVx = b.vx;
    if (b.vx < target) b.vx = Math.min(target, b.vx + rate);
    else if (b.vx > target) b.vx = Math.max(target, b.vx - rate);
    if (ax !== 0) this.facing = ax as 1 | -1;
    const surf = world.lastSurface ?? "stone";
    const microZone = surfaceMicroZone(world);
    const dustCol = microZone === "wet-slate" ? "#8ba0ad" : (SURFACE_DUST[surf] ?? SURFACE_DUST.stone);
    const turnKick = turning && b.grounded && (Math.abs(prevVx) > V * 0.72 || (Math.abs(b.vx) > V * 0.52 && this.tick % 3 === 0));
    if (turnKick) {
      const slopeTilt = Math.abs(this.slopeRad) > 0.08 ? this.slopeRad : 0;
      const slopeDeg = slopeTilt !== 0 ? (slopeTilt * 180) / Math.PI : 0;
      if (surf === "water") {
        this.spawnWaterWade(b.x, b.y, ax as 1 | -1, "turn", slopeTilt);
      } else if (surf === "wood") {
        this.spawnWoodCedarPuff(b.x, b.y, ax as 1 | -1, "turn", 1, slopeTilt);
      } else {
        this.host.vfx.spawn("dust.kick", { x: b.x, y: b.y, facing: -ax, rotation: slopeDeg, scale: 0.82, colour: dustCol });
        if (!this.host.feel.reducedMotion) {
          if (Math.abs(prevVx) > V * 0.72) {
            const tx = Math.cos(slopeTilt) * 7, ty = Math.sin(slopeTilt) * 7;
            this.host.vfx.spawn("dust.kick", {
              x: b.x - ax * tx, y: b.y - ax * ty, facing: -ax, rotation: slopeDeg, scale: 0.56, colour: dustCol,
            });
          }
          if (surf === "grass") {
            this.spawnGrassFlick(b.x, b.y, ax as 1 | -1, "turn", slopeTilt);
          } else if (microZone === "wet-slate") {
            this.host.vfx.spawn("ring.dust", {
              x: b.x, y: b.y - 1, facing: -ax,
              core: "#e8fbff", colour: "#9de4ee", edge: "#5a9eb2",
              params: { r0: 2, r1: 14, thickness: 2, flat: 0.24, glow: 0, duration: 11 },
            });
            this.host.vfx.spawn("sparks.hit", {
              x: b.x, y: b.y - 4, facing: -ax, scale: 0.42,
              colour: "#9de4ee", edge: "#5a9eb2",
              params: { count: 3, speedMin: 1.0, speedMax: 2.4, spread: 70, angle: -135, gravity: 0.14, lifeMin: 7, lifeMax: 12 },
            });
          }
        }
      }
    } else if (b.grounded && ax !== 0 && Math.abs(b.vx) > V * 0.72) {
      // Tactile surface-matched sprint footstep dust puffs + turquoise water-wade spray / wet-slate pearls / boardwalk motes
      const onSlope = Math.abs(this.slope) > 0.14;
      const onStair = !!world.standingOn?.stair;
      const cadence = surf === "water" ? 9 : (onSlope || onStair ? 8 : 11);
      if (this.tick % cadence === 0) {
        if (surf === "water") {
          this.spawnWaterWade(b.x, b.y, ax as 1 | -1, "stride");
        } else {
          this.host.vfx.spawn("dust.kick", { x: b.x - ax * 8, y: b.y, facing: -ax, scale: onSlope ? 0.62 : 0.48, colour: dustCol });
          if (!this.host.feel.reducedMotion) {
            if (microZone === "wet-slate") {
              this.host.vfx.spawn("sparks.hit", {
                x: b.x - ax * 7, y: b.y - 3, facing: -ax, scale: 0.36,
                colour: "#b8f2fa", edge: "#62a6ba",
                params: { count: 2, speedMin: 0.8, speedMax: 1.9, spread: 55, angle: -140, gravity: 0.13, lifeMin: 6, lifeMax: 11 },
              });
            } else if (microZone === "boardwalk") {
              this.host.vfx.spawn("embers.gold", {
                x: b.x - ax * 7, y: b.y - 2, facing: -ax,
                colour: "#d9a96c", edge: "#8f6236",
                params: { count: 2, areaW: 10, areaH: 4, speedMin: 0.3, speedMax: 0.85, spread: 60, angle: -145, gravity: 0.012, lifeMin: 14, lifeMax: 22 },
              });
            } else if (onStair && ax * this.slope < -0.05) {
              this.host.vfx.spawn("dust.kick", {
                x: b.x - ax * 4, y: b.y, facing: -ax, scale: 0.42, colour: dustCol,
                params: { count: 2, speedMin: 0.4, speedMax: 1.0, spread: 45, angle: ax > 0 ? -150 : -30, lifeMin: 8, lifeMax: 14 },
              });
            }
          }
        }
      }
    } else if (!this.host.feel.reducedMotion && b.grounded && ax !== 0 && !!world.standingOn?.stair && Math.abs(b.vx) > V * 0.32 && ax * this.slope < -0.05) {
      // Subtle surface-matched tread micro-dust while climbing stone or timber stairs (reducedMotion-safe, 0.0 ms idle cost)
      if (this.tick % 9 === 0) {
        this.host.vfx.spawn("dust.kick", {
          x: b.x - ax * 5, y: b.y, facing: -ax, scale: 0.44, colour: dustCol,
          params: { count: 2, speedMin: 0.4, speedMax: 1.0, spread: 45, angle: ax > 0 ? -150 : -30, lifeMin: 8, lifeMax: 14 },
        });
      }
    }
    // jump (responsive +2 tick jump-buffer on steep diagonal slopes & narrow Pillar Hop spires alongside coyote-time)
    const onSpire = !!world.standingOn?.name?.startsWith("hop-");
    const jumpBuf = J.buffer + (onSpire || Math.abs(this.slope) > 0.15 ? 2 : 0);
    if (this.live(input, "jump", jumpBuf)) {
      const w1 = world as unknown as { onOneWay?: (b: Body) => boolean };
      if (input.isDown("down") && b.grounded && w1.onOneWay?.(b)) {
        b.dropThrough = 10;
        b.grounded = false;
        input.consume("jump");
      } else if (b.grounded || this.coyote > 0) {
        const slopeVault = Math.abs(this.slope) > 0.12;
        input.consume("jump");
        this.jump(J.height);
        this.host.vfx.spawn("dust.kick", { x: b.x, y: b.y, facing: this.facing, colour: dustCol });
        if (slopeVault) {
          this.host.vfx.spawn("dust.kick", { x: b.x - this.facing * 6, y: b.y, facing: -this.facing, scale: 0.68, colour: dustCol });
        }
        this.cue("jump", 0.8, "jump", "move", "light");
      } else if (this.airJumps > 0) {
        input.consume("jump");
        this.jump(J.airJumpHeight);
        this.airJumps--;
        this.host.vfx.spawn("jump.double", { x: b.x, y: b.y, facing: this.facing });
        this.spawnAirStepVfx();
        this.cue("djump", 0.8, "djump", "move", "light");
      }
    }
    if (!this.cutDone && b.vy < 0 && !input.isDown("jump")) {
      b.vy *= J.cut;
      this.cutDone = true;
    }
    if (b.vy >= 0) this.cutDone = true;
    this.gravityStep(input);
    const before = b.vx, x0 = b.x, y0 = b.y;
    this.moveBody(world);
    this.jumpT++;
    this.fallT = !b.grounded && b.vy > 0 ? this.fallT + 1 : 0;
    // the run's own ending: she was running and let go on the ground
    const running = b.grounded && Math.abs(before) > pt(R.stopAnimFrom);
    if (b.grounded && ax === 0 && this.wasRunning) this.stopT = 0;
    else if (ax !== 0 || !b.grounded) this.stopT = 99;
    else this.stopT++;
    this.wasRunning = running && ax !== 0;
    // True diagonal arc stride distance when grounded on slopes keeps root-motion soles locked 1:1 with ramps
    const strideDist = b.grounded ? Math.hypot(b.x - x0, b.y - y0) : Math.abs(b.x - x0);
    this.locomotionAnim(ax, strideDist);
  }

  private jump(height: number): void {
    const J = FEEL.jump, b = this.body;
    const g0 = (2 * J.height * H) / (J.riseTicks * J.riseTicks);
    if (b.grounded && Math.abs(this.slope) > 0.12) {
      b.y -= 1;
      // Forgiving uphill/downhill slope jump momentum preservation (capped cleanly near runSpeed)
      b.vx = Math.max(-this.runSpeed * 1.06, Math.min(this.runSpeed * 1.06, b.vx * 1.04));
    }
    b.vy = -Math.sqrt(2 * g0 * height * H);
    b.grounded = false;
    this.coyote = 0;
    this.cutDone = false;
    this.jumpT = 0;
    this.pose.sy.v = 1.18;
    this.pose.sx.v = 0.86;
  }

  /** Crisp delicate jade-white air-step ring + 2 tiny silk-ember motes right beneath Zhusha's boots on mid-air double-jump (reducedMotion-safe, never uses ring.small). */
  private spawnAirStepVfx(): void {
    const b = this.body;
    const reduced = !!this.host.feel.reducedMotion;
    this.host.vfx.spawn("ring.halo", {
      x: b.x, y: b.y - 2, facing: this.facing, layer: "front",
      core: "#ffffff", colour: "#dcf8ef", edge: "#6cc7b3",
      params: { r0: reduced ? 6 : 4, r1: reduced ? 18 : 28, thickness: 2.2, flat: 0.30, glow: reduced ? 0 : 1, duration: reduced ? 9 : 12 },
    });
    if (!reduced) {
      this.host.vfx.spawn("embers.gold", {
        x: b.x, y: b.y - 3, facing: this.facing,
        colour: "#e4fbf4", edge: "#f5d276",
        params: { count: 2, areaW: 18, areaH: 5, speedMin: 0.45, speedMax: 1.25, spread: 130, angle: -90, gravity: -0.012, lifeMin: 16, lifeMax: 24 },
      });
      if (isHighAltitudeOpenSky(b.x, b.y)) {
        // High-altitude open-sky pale-jade wind-wisp streaks gliding off Zhusha's air-step ring (The Peak, Pillar Hop, Kumoji, Tsuji, East Pavilion)
        this.host.vfx.spawn("feathers", {
          x: b.x, y: b.y - 4, facing: -this.facing,
          colour: "#d8f6ec", edge: "#8cd6c4",
          params: {
            count: 2, areaW: 26, areaH: 8, speedMin: 1.1, speedMax: 2.4,
            spread: 50, angle: this.facing > 0 ? 168 : 12, gravity: 0.008, drag: 0.96, lifeMin: 20, lifeMax: 32, sizeMin: 2, sizeMax: 3,
          },
        });
      }
    }
  }

  /**
   * Crisp restrained metallic blade-sheathe glint at Zhusha's hilt when combat recovery finishes
   * cleanly back to grounded idle after an `m1` combo or `Q`/`E` cast (reducedMotion-safe, zero
   * ring.small, 0.0 ms idle cost, FEEL.ult locked false).
   */
  private spawnBladeSheatheGlint(): void {
    const b = this.body;
    const reduced = !!this.host.feel.reducedMotion;
    const gx = b.x - this.facing * 0.14 * BODY_H;
    const gy = b.y - 0.50 * BODY_H;
    this.host.vfx.spawn("flash.gold", {
      x: gx, y: gy, facing: this.facing, scale: reduced ? 0.34 : 0.48,
      core: "#ffffff", colour: "#fff6d4", edge: "#d8b468",
    });
    if (!reduced) {
      this.host.vfx.spawn("streak.mark", {
        x: gx, y: gy, facing: this.facing, scale: [0.46, 0.34],
        core: "#ffffff", colour: "#fff6d4", edge: "#9edfd0",
      });
    }
  }

  private locomotionAnim(ax: number, moved = 0): void {
    const b = this.body, a = this.anim;
    let role: string;
    if (!b.grounded) role = "jump";
    else if (this.landT < 10 && this.lastLand >= FEEL.land.squashFrom && Math.abs(b.vx) < this.runSpeed * 0.5) role = "jump";
    else if (Math.abs(b.vx) > this.runSpeed * 0.3 && ax !== 0) role = "run";
    else if (this.stopT < 40 && this.hasRole("run_stop", this.ultForm)) role = "run_stop"; // Dex 10-19: run_stop is out (no slot), the run cuts to idle
    else role = "idle";
    // a finished move's drawing plays out its wind-down (then its return to rest) while she stands, slower than its
    // windup (Dex 10-16: "the wind-down has to go back to idle state slower"); any input still takes her out of it
    if (role === "idle" && (TAILS[a.role] !== undefined || RETURNS.has(a.role))) {
      if (!this.clipDone(a, this.ultForm)) {
        a.t += a.wind?.rate ?? 1;
        return;
      }
      const ret = TAILS[a.role];
      if (ret && this.hasRole(ret, this.ultForm)) {
        const rate = a.wind?.rate ?? FEEL.windDown.rate;
        this.anim = { role: ret, t: 0, hitAt: null, hidden: false, flame: 0, wind: { from: 0, rate } };
        return;
      }
    }
    if (role !== a.role) {
      const prevRole = a.role;
      a.role = role;
      a.t = role === "jump" && b.grounded ? -1 : 0;
      a.hitAt = null;
      a.clipHitAt = undefined;
      a.dist = 0;
      if (role === "idle" && b.grounded && (prevRole.startsWith("m1_") || prevRole === "skill_q" || prevRole === "e_tap" || RETURNS.has(prevRole))) {
        this.spawnBladeSheatheGlint();
      }
    }
    a.t++;
    a.dist = (a.dist ?? 0) + moved;
    a.hidden = false;
    a.flame = 0;
    if (b.grounded) this.landT++;
    this.landCounted = true;
  }

  /** jump_arc's clock for draw.ts: rise, hold at the apex and fall drawings, then the settle after touchdown. */
  jumpPhase(): { phase: "rise" | "fall" | "land"; t: number } {
    const b = this.body;
    if (b.grounded) return { phase: "land", t: this.landT };
    return { phase: b.vy < 0 ? "rise" : "fall", t: this.jumpT };
  }

  /** The E is ready: off cooldown, and not in the ult form while its E is off (Dex 10-20: there a press is dropped). */
  private eReady(input: Input): boolean {
    if (this.ultForm && !FEEL.ult.e) {
      if (input.pressTick("e") !== undefined) input.consume("e");
      return false;
    }
    return this.eCd <= 0;
  }

  /** Does E do anything now (the finish blow asks too: in the form with its E off, E is nothing). */
  get eLive(): boolean {
    return !(this.ultForm && !FEEL.ult.e);
  }

  private dashReady(): boolean {
    return this.dashCd <= 0 && (this.body.grounded || this.airDashes > 0);
  }

  private startDash(input: Input): void {
    const ax = input.axis();
    if (ax !== 0) this.facing = ax as 1 | -1;
    this.dashDir = this.facing;
    if (!this.body.grounded) this.airDashes--;
    this.dashCd = FEEL.dash.ticks + FEEL.dash.cooldown;
    this.moveStart = input.tick;
    this.move = null;
    this.setState("dash");
    this.body.vy = 0;
    this.lastAction = "dash";
    this.anim = { role: "dash", t: 0, hitAt: null, hidden: false, flame: 0 };
    this.dashSkid = false;
    const b = this.body;
    const reduced = !!this.host.feel.reducedMotion;
    const pitchRad = b.grounded ? this.slopeRad : 0;
    const deg = (this.facing * pitchRad * 180) / Math.PI;
    this.host.vfx.spawn("dash.speed", { x: b.x, y: b.y, facing: this.facing });
    this.host.vfx.spawn("sparks.hit", { x: b.x - this.facing * 12, y: b.y - 0.35 * BODY_H, facing: -this.facing, scale: 0.72 });
    // Slope-pitched crimson-gold silk wind-streaks trailing Zhusha's dash burst (reducedMotion-safe, 0 ms idle cost)
    this.host.vfx.spawn("streak.markRed", {
      x: b.x - this.facing * 10, y: b.y - 0.56 * BODY_H - this.facing * Math.sin(pitchRad) * 10,
      facing: this.facing, rotation: deg, scale: reduced ? [0.75, 0.8] : [1.22, 0.92],
      core: "#fff5d6", colour: "#e6394e", edge: "#9a1224",
    });
    if (!reduced) {
      this.host.vfx.spawn("streak.mark", {
        x: b.x - this.facing * 16, y: b.y - 0.30 * BODY_H - this.facing * Math.sin(pitchRad) * 16,
        facing: this.facing, rotation: deg, scale: [1.05, 0.78], delay: 1,
        core: "#fffbe0", colour: "#f7cd62", edge: "#c78624",
      });
      if (isForestedAlpineZone(b.x, b.y, this.world?.standingOn?.name ?? "")) {
        // Delicate wind-swept emerald-pine leaf/needle flutter trailing Zhusha's dash outdoors in forested alpine realms
        this.host.vfx.spawn("feathers", {
          x: b.x - this.facing * 12, y: b.y - 0.44 * BODY_H, facing: -this.facing,
          colour: "#4f8a58", edge: "#2a5234",
          params: {
            count: 3, areaW: 26, areaH: 18, speedMin: 0.9, speedMax: 2.3,
            spread: 75, angle: this.facing > 0 ? 162 : 18, gravity: 0.022, lifeMin: 26, lifeMax: 44,
          },
        });
      }
    }
    if (b.grounded) {
      const surf = this.world?.lastSurface ?? "stone";
      if (surf === "water") {
        this.spawnWaterWade(b.x, b.y, this.facing, "dash");
      } else if (surf === "wood") {
        this.spawnWoodCedarPuff(b.x, b.y, this.facing, "dash");
      } else {
        const dustCol = surfaceDustColour(surf, surfaceMicroZone(this.world));
        this.host.vfx.spawn("dust.kick", {
          x: b.x - this.facing * 6, y: b.y, facing: -this.facing,
          scale: reduced ? 0.65 : 0.92, colour: dustCol,
        });
        if (surf === "grass") this.spawnGrassFlick(b.x, b.y, this.facing, "dash");
      }
    } else {
      // Crisp aerodynamic air-dash wind-ring burst behind Zhusha
      this.host.vfx.spawn("ring.small", { x: b.x - this.facing * 10, y: b.y - 0.45 * BODY_H, facing: this.facing, params: { r1: 30, thickness: 3, glow: 0, duration: 12 } });
    }
    this.ghost(9);
    this.cue("dash", 1, "dash", "move", "light");
    this.pose.sx.v = 1.3;
    this.pose.sy.v = 0.82;
  }

  /** The dash's skid has started (its dust and cue fire once). */
  private dashSkid = false;

  /**
   * The dash's drawing on the dash's clock (Dex 10-14: "a ground burst ... then a skid or plant to stop"): feel.json
   * dash.clips names, per slot, the dash tick each key drawing lands on (the burst on the speed's peak, the heel skid
   * as it bleeds off; the ult form's streak, then gone while she flies, reforming as she slows); between keys the clip
   * is stretched or squeezed, after the last it plays 1:1 (on into the tail while she stands). In the air the skid
   * drawings never show (she holds the glide). With no keys for the slot: 1:1.
   */
  dashClip(t: number, grounded: boolean): number {
    const clip = this.clipOf("dash", this.ultForm);
    const k = clip ? FEEL.dash.clips[clip.id] : undefined;
    if (!clip || !k) return t;
    const { starts } = timeline(clip.frames);
    const pts: [number, number][] = [[0, 0]];
    for (const [i, tick] of Object.entries(k.keys)) if (starts[+i] !== undefined) pts.push([tick, starts[+i]!]);
    pts.sort((a, b) => a[0] - b[0]);
    const last = pts[pts.length - 1]!;
    let c = last[1] + (t - last[0]);
    for (let j = 1; j < pts.length; j++) {
      const [t0, c0] = pts[j - 1]!, [t1, c1] = pts[j]!;
      if (t <= t1) { c = c0 + ((c1 - c0) * (t - t0)) / Math.max(1e-9, t1 - t0); break; }
    }
    const skidAt = starts[k.skid];
    if (!grounded && skidAt !== undefined) c = Math.min(c, skidAt - 0.01);
    return c;
  }

  private tickDash(input: Input, world: MoveWorld): void {
    const D = FEEL.dash, B = FEEL.buffer, b = this.body;
    const i = this.t - 1;
    this.anim.t = this.dashClip(this.t, b.grounded);
    if (this.t % 3 === 0) this.ghost(10);
    // out of the dash: R any time; attack, Q, E from attackFrom; a jump keeps most of its speed
    if (this.tryUlt(input, world)) return;
    if (this.t >= D.attackFrom) {
      if (this.skillCd <= 0 && this.live(input, "skill", B.skill)) { input.consume("skill"); this.startMove("skill_q", input); return; }
      if (this.eReady(input) && this.live(input, "e", B.skill)) { input.consume("e"); this.startMove("e_tap", input); return; }
      if (this.live(input, "m1", B.attack)) { input.consume("m1"); this.startMove("m1_1", input); return; }
    }
    if (this.t >= 3 && this.live(input, "jump", FEEL.jump.buffer) && (b.grounded || this.coyote > 0 || this.airJumps > 0)) {
      input.consume("jump");
      const v = Math.abs(b.vx);
      const carry = Math.max(this.runSpeed, Math.min(v * D.jumpCarry, this.runSpeed * 1.7));
      const air = !b.grounded && this.coyote <= 0;
      this.setState("free");
      this.jump(air ? FEEL.jump.airJumpHeight : FEEL.jump.height);
      if (air) {
        this.airJumps--;
        this.spawnAirStepVfx();
      }
      b.vx = this.dashDir * carry;
      this.cue("jump", 0.8, "jump", "move", "light");
      this.moveBody(world);
      this.locomotionAnim(this.dashDir);
      return;
    }
    if (i >= this.dashProfile.length) {
      const held = input.axis() === this.dashDir;
      b.vx = held && D.keepRun > 0 ? this.dashDir * this.runSpeed * D.keepRun : this.dashDir * (this.dashProfile[this.dashProfile.length - 1] ?? 0);
      this.setState("free");
      this.wasRunning = held;
      this.locomotionAnim(held ? this.dashDir : 0);
      return;
    }
    b.vx = this.dashDir * this.dashProfile[i]!;
    const peak = Math.max(...this.dashProfile);
    if (b.grounded) {
      // the burst: dust off the driving foot; the skid: her heels bite as the speed bleeds off (Dex 10-14), only past the
      // peak (qdust 10-21: the ramp-up's first tick is slow too, and the skid's dust played at her start)
      if (i === D.rampTicks) {
        const surf = world.lastSurface ?? "stone";
        if (surf === "water") {
          this.spawnWaterWade(b.x, b.y, this.dashDir, "stride");
        } else if (surf === "wood") {
          this.host.vfx.spawn("dust.kick", { x: b.x, y: b.y, facing: -this.dashDir, colour: "#d8b489", edge: "#a87e52" });
        } else {
          const dustCol = surfaceDustColour(surf, surfaceMicroZone(world));
          this.host.vfx.spawn("dust.kick", { x: b.x, y: b.y, facing: -this.dashDir, colour: dustCol });
        }
      }
      if (i > this.dashProfile.indexOf(peak) && this.dashProfile[i]! < D.skidFrom * peak) {
        if (!this.dashSkid) {
          this.dashSkid = true;
          this.cue("skid", 0.7, "dash", "move", "light");
          this.playFx("dust_roll_l", { x: b.x, y: this.soleY, facing: this.dashDir });
        }
        if (i % D.skidDustEvery === 0) {
          const surf = world.lastSurface ?? "stone";
          if (surf === "wood") {
            this.host.vfx.spawn("dust.kick", { x: b.x, y: b.y, facing: this.dashDir, colour: "#d8b489", edge: "#a87e52" });
          } else {
            this.host.vfx.spawn("dust.kick", { x: b.x, y: b.y, facing: this.dashDir });
          }
        }
      }
      // on the ground she stays on it (slopes)
      b.vy = 2;
    } else if (this.t <= D.airHold) b.vy = 0;
    // the air dash is a burst, not flight: after the hold, gravity comes back (gently) and she arcs into the fall
    else this.gravityStep(input, D.airGravity);
    this.moveBody(world);
  }

  // --- attacks, Q and E -----------------------------------------------------

  private startMove(id: string, input: Input): void {
    const feel = FEEL.moves[id];
    if (!feel) return;
    const clip = this.clipOf(id, this.ultForm);
    const def = resolveMove(feel, clip, ART_PX, { derived: clip ? DERIVED[clip.id] ?? null : null, windRate: FEEL.windDown.rate });
    const ax = input.axis();
    if (ax !== 0) this.facing = ax as 1 | -1;
    const b = this.body;
    // m1_3 locks onto a foe in reach (Dex 10-19): she turns to it and her lunge is aimed to stop at striking distance
    let lock: { x0: number; travel: number; foe: boolean; fx: number } | null = null;
    if (def.lock) {
      const foes = this.host.foes?.() ?? [];
      const L = lockTarget(b.x, b.y, this.facing, foes, def.lock, BODY_H);
      const f = foes[L.foe];
      if (f) this.facing = L.dir;
      lock = { x0: b.x, travel: L.travel, foe: !!f, fx: f ? f.x + f.w / 2 : 0 };
    }
    // m1_4 is a dive (feel.json m1_4 dive): which drawings show while she is on the floor / in the air / touching down
    let dive: Dive | null = null;
    if (def.dive && def.plunge) {
      // (its entry while the clip has the ticks it was authored for; a redrawn clip is read from its first hit drawing)
      const hitDrawing = clip ? ([...(clip.hits ?? [])].sort((x, y) => x - y)[0] ?? DERIVED[clip.id]?.hits[0]?.first ?? null) : null;
      const slot = diveSlot(def.dive, id, clip ? { id: clip.id, ticks: clip.frames.map((f) => f.ticks) } : null, hitDrawing);
      const tl = clip ? timeline(clip.frames) : null;
      dive = { slot, clip: tl && clip ? { starts: tl.starts, ticks: clip.frames.map((f) => f.ticks) } : null, fromGround: b.grounded, down: false, air: 0, held: 0, top: b.y };
    }
    this.move = { id, def, startX: b.x, startY: b.y, dir: this.facing, fxDone: new Set(), landed: false, carry: def.inPlace || lock?.foe ? 0 : b.vx * this.facing, lock, dive };
    this.moveStart = input.tick;
    this.clip = { id: `${id}#${input.tick}`, index: 0, hitGroups: new Map(), hit: false };
    this.lastHits = 0;
    this.setState("move");
    this.lastAction = id;
    const mi = M1.indexOf(id as (typeof M1)[number]);
    if (mi >= 0) this.chainIdx = mi;
    // the form's chain summons ghost blades on its hits (ultform.ts); it moves her as the normal chain does
    if (mi >= 0 && this.ultForm) this.uf.begin(mi, def.hits.map((h) => h.at), FEEL.ult.ghostDelay);
    if (id === "m1_2" || id === "m1_3") {
      const reduced = this.host.feel.reducedMotion;
      const reach = (id === "m1_3" ? 0.56 : 0.44) * BODY_H;
      const tipX = b.x + this.facing * Math.cos(this.slopeRad) * reach;
      const tipY = b.y - 0.56 * BODY_H + this.facing * Math.sin(this.slopeRad) * reach;
      const deg = (this.facing * this.slopeRad * 180) / Math.PI;
      // Brief slope-pitched sword-tip gleam & surface-matched lunge push-off dust
      this.host.vfx.spawn("flash.gold", {
        x: tipX, y: tipY, facing: this.facing, scale: id === "m1_3" ? 0.86 : 0.68,
        core: "#fff9e0", colour: id === "m1_3" ? "#ffd26a" : "#ffe6a0", edge: "#d49a34",
      });
      if (!reduced) {
        this.host.vfx.spawn("streak.mark", {
          x: tipX, y: tipY, facing: this.facing, rotation: deg, scale: id === "m1_3" ? 1.05 : 0.78,
          core: "#fffdf0", colour: id === "m1_3" ? "#ffd26a" : "#ffe8a6", edge: "#c98b2c",
        });
        if (b.grounded) {
          const dustCol = surfaceDustColour(this.world?.lastSurface ?? "stone", surfaceMicroZone(this.world));
          this.host.vfx.spawn("dust.kick", {
            x: b.x - this.facing * 6, y: b.y, facing: -this.facing,
            scale: id === "m1_3" ? 0.85 : 0.68, colour: dustCol,
          });
        }
      }
    }
    if (id === "skill_q") {
      this.skillCd = def.cooldown ?? 0;
      const reduced = !!this.host.feel.reducedMotion;
      const pitchRad = b.grounded ? this.slopeRad : 0;
      const deg = (this.facing * pitchRad * 180) / Math.PI;
      const sx = b.x + this.facing * Math.cos(pitchRad) * 0.28 * BODY_H;
      const sy = b.y - 0.56 * BODY_H + this.facing * Math.sin(pitchRad) * 0.28 * BODY_H;
      // Crisp slope-pitched emerald-gold cast glint & surface-matched stance kick-off puff on Q wind-up (reducedMotion-safe)
      this.host.vfx.spawn("flash.gold", {
        x: sx, y: sy, facing: this.facing, rotation: deg, scale: reduced ? 0.78 : 1.02,
        core: "#ffffff", colour: "#a8f2dc", edge: "#f5cf66",
      });
      if (!reduced) {
        this.host.vfx.spawn("streak.mark", {
          x: sx, y: sy, facing: this.facing, rotation: deg, scale: 0.92,
          core: "#ffffff", colour: "#a8f2dc", edge: "#f5cf66",
        });
        this.host.vfx.spawn("sparks.hit", {
          x: sx, y: sy, facing: this.facing, rotation: deg, scale: 0.52,
          colour: "#a8f2dc", edge: "#f5cf66",
          params: { count: 3, speedMin: 1.0, speedMax: 2.4, spread: 85, angle: this.facing > 0 ? -18 + deg : 198 + deg, lifeMin: 8, lifeMax: 15 },
        });
      }
      if (b.grounded) {
        const dustCol = surfaceDustColour(this.world?.lastSurface ?? "stone", surfaceMicroZone(this.world));
        this.host.vfx.spawn("dust.kick", {
          x: b.x - this.facing * 6, y: b.y, facing: -this.facing,
          scale: reduced ? 0.62 : 0.88, colour: dustCol,
        });
      }
    }
    if (id === "e_tap") {
      this.eCd = def.cooldown ?? 0;
      const reduced = !!this.host.feel.reducedMotion;
      const pitchRad = b.grounded ? this.slopeRad : 0;
      const deg = (this.facing * pitchRad * 180) / Math.PI;
      const sx = b.x + this.facing * Math.cos(pitchRad) * 0.30 * BODY_H;
      const sy = b.y - 0.60 * BODY_H + this.facing * Math.sin(pitchRad) * 0.30 * BODY_H;
      // Crisp slope-pitched golden deflect/seal gleam & surface-matched stance brace dust on E wind-up (reducedMotion-safe)
      this.host.vfx.spawn("flash.gold", {
        x: sx, y: sy, facing: this.facing, rotation: deg, scale: reduced ? 0.72 : 0.90,
        core: "#ffffff", colour: "#b2f5e2", edge: "#f5cf66",
      });
      if (!reduced) {
        this.host.vfx.spawn("streak.mark", {
          x: sx, y: sy, facing: this.facing, rotation: deg, scale: 0.82,
          core: "#ffffff", colour: "#b2f5e2", edge: "#f5cf66",
        });
        this.host.vfx.spawn("sparks.hit", {
          x: sx, y: sy, facing: this.facing, rotation: deg, scale: 0.48,
          colour: "#ffe99e", edge: "#f5cf66",
          params: { count: 3, speedMin: 1.1, speedMax: 2.5, spread: 75, angle: this.facing > 0 ? -12 + deg : 192 + deg, lifeMin: 8, lifeMax: 14 },
        });
      }
      if (b.grounded) {
        const dustCol = surfaceDustColour(this.world?.lastSurface ?? "stone", surfaceMicroZone(this.world));
        this.host.vfx.spawn("dust.kick", {
          x: b.x - this.facing * 5, y: b.y, facing: -this.facing,
          scale: reduced ? 0.56 : 0.76, colour: dustCol,
        });
      }
    }
    this.anim = { role: id, t: 0, hitAt: def.hits[0]?.at ?? null, clipHitAt: def.clipHitAt, hidden: false, flame: 0, wind: def.wind };
    // a dive started in the air shows its air drawings from the first frame (never the planted lunge, in mid-air)
    if (dive?.clip && !b.grounded) {
      const c = diveClip(dive.slot, dive.clip.starts, dive.clip.ticks, { phase: "air", t: 0, groundTicks: 1, air: 0, fromAir: true });
      this.anim.t = clipToMove(c, def.hits[0]?.at ?? null, def.clipHitAt);
    }
    // (the finisher's hop and plunge: tickMove, feel.json m1_4 dive)
    if (!b.grounded && !dive && b.vy > 0) b.vy *= 0.3;
    this.cue(id === "skill_q" ? "charge" : "swing", 0.7, id, "windup", def.hits[0]?.weight ?? "light");
  }

  /**
   * Crisp directional jade-silver wind-blade micro-glint (`#e2fff8`/`#8fd4cf`) on Zhusha's aerial
   * attacks & downward plunge initiation (reducedMotion-safe, zero ring.small, 0.0 ms idle/ground cost).
   */
  private spawnAerialWindBlade(x: number, y: number, dir: 1 | -1, plunge = false): void {
    const reduced = !!this.host.feel.reducedMotion;
    const rot = plunge ? 90 : (dir > 0 ? -12 : 12);
    this.host.vfx.spawn("flash.gold", {
      x, y, facing: dir, rotation: rot, scale: reduced ? 0.50 : (plunge ? 0.80 : 0.72),
      core: "#ffffff", colour: "#e2fff8", edge: "#8fd4cf",
    });
    if (!reduced) {
      this.host.vfx.spawn("streak.mark", {
        x, y, facing: dir, rotation: rot, scale: plunge ? [1.04, 0.62] : [0.92, 0.56],
        core: "#ffffff", colour: "#e2fff8", edge: "#8fd4cf",
      });
    }
  }

  private tickMove(input: Input, world: MoveWorld): void {
    const m = this.move!, def = m.def, b = this.body, B = FEEL.buffer;
    this.world = world;
    // the dive waits for the floor (feel.json m1_4 dive): in the air its clock never reaches the chop; diving too long
    // (off a ledge into the void) it gives up and she falls on as herself
    const dv = m.dive, hitAt = def.hits[0]?.at ?? 13;
    if (dv && !dv.down && !b.grounded && this.t > hitAt - 2) {
      this.t = hitAt - 2;
      if (++dv.held > (def.dive?.hold ?? 60)) {
        this.endMove(input);
        this.tickFree(input, world);
        return;
      }
    }
    const t = this.t;
    // the drawing's clock: 1:1 to the last hit, then the slower wind-down
    this.anim.t = windClock(t, def.wind);
    const connected = this.clip.hit || [...this.clip.hitGroups.values()].some((g) => g.size > 0);
    m.landed = connected;
    // effects on the move's own beats (they read even on air)
    def.hits.forEach((h, i) => {
      if (t === h.at && !m.fxDone.has(i)) {
        m.fxDone.add(i);
        this.swingFx(h, m, i);
        // Crisp cadence spark accents on m1_1..m1_3 swings + jade-gold trailing crescent spark on m1_3 finisher + aerial wind-blade glint
        if (m.id === "m1_1" || m.id === "m1_2" || m.id === "m1_3") {
          const reachX = b.x + m.dir * (m.id === "m1_3" ? 0.85 : 0.55) * BODY_H;
          const reachY = b.y - 0.52 * BODY_H + m.dir * 0.55 * BODY_H * this.slope;
          this.host.vfx.spawn("sparks.hit", { x: reachX, y: reachY, facing: m.dir, scale: m.id === "m1_3" ? 1.05 : 0.72 });
          if (!b.grounded) this.spawnAerialWindBlade(reachX, reachY, m.dir, false);
          if (m.id === "m1_3") {
            const reduced = !!this.host.feel.reducedMotion;
            const slopeDeg = b.grounded && Math.abs(this.slopeRad) > 0.02 ? (m.dir * this.slopeRad * 180) / Math.PI : 0;
            this.host.vfx.spawn("flash.gold", {
              x: reachX, y: reachY, facing: m.dir, rotation: slopeDeg, scale: reduced ? 0.56 : 0.78,
              core: "#ffffff", colour: "#e8fff6", edge: "#f7d46c",
            });
            if (!reduced) {
              this.host.vfx.spawn("streak.mark", {
                x: reachX, y: reachY, facing: m.dir, rotation: slopeDeg, scale: [0.96, 0.72],
                core: "#ffffff", colour: "#e8fff6", edge: "#8cd6c4",
              });
            }
          }
        }
      }
    });
    // windows
    const cancelAt = connected && def.hitCancelFrom !== undefined ? Math.min(def.cancelFrom, def.hitCancelFrom) : def.cancelFrom;
    if (this.tryUlt(input, world)) return;
    const mi = M1.indexOf(m.id as (typeof M1)[number]);
    if (mi >= 0 && mi < 3 && def.chainFrom !== undefined && t >= def.chainFrom && this.live(input, "m1", B.attack)) {
      input.consume("m1");
      const nextId = M1[mi + 1]!;
      // Subtle crimson/jade ribbon echo & afterimage when chaining m1_2 -> m1_3 lunge finisher (slope-pitched & reducedMotion-safe)
      if (m.id === "m1_2" && nextId === "m1_3" && !this.host.feel.reducedMotion) {
        const nextDir = (input.axis() || this.facing) as 1 | -1;
        const reach = 0.45 * BODY_H;
        const deg = (nextDir * this.slopeRad * 180) / Math.PI;
        this.ghost(10);
        this.host.vfx.spawn("streak.markRed", {
          x: b.x + nextDir * Math.cos(this.slopeRad) * reach,
          y: b.y - 0.56 * BODY_H + nextDir * Math.sin(this.slopeRad) * reach,
          facing: nextDir, rotation: deg, scale: 0.9,
        });
      }
      this.startMove(nextId, input);
      return;
    }
    if (t >= cancelAt) {
      if (this.skillCd <= 0 && m.id !== "skill_q" && this.live(input, "skill", B.skill)) { input.consume("skill"); this.startMove("skill_q", input); return; }
      if (this.eReady(input) && m.id !== "e_tap" && this.live(input, "e", B.skill)) { input.consume("e"); this.startMove("e_tap", input); return; }
      if (this.dashReady() && this.live(input, "m2", B.dash)) {
        input.consume("m2");
        if (mi >= 0) {
          // Crisp jade-gold directional sparks accent when cancelling an m1 swing into a dash (reducedMotion-safe, 0 ms idle cost)
          const reduced = !!this.host.feel.reducedMotion;
          const dashDir = (input.axis() || this.facing) as 1 | -1;
          this.host.vfx.spawn("sparks.hit", {
            x: b.x + dashDir * 0.25 * BODY_H, y: b.y - 0.52 * BODY_H, facing: dashDir,
            scale: reduced ? 0.62 : 0.92, colour: "#9ef0d6", edge: "#f5cf66",
          });
          if (!reduced) {
            this.host.vfx.spawn("flash.gold", {
              x: b.x + dashDir * 0.2 * BODY_H, y: b.y - 0.52 * BODY_H, facing: dashDir,
              scale: 0.68, core: "#ffffff", colour: "#b8f7e4", edge: "#f5cf66",
            });
          }
        }
        this.startDash(input);
        return;
      }
      if (this.live(input, "jump", FEEL.jump.buffer) && (b.grounded || this.coyote > 0 || this.airJumps > 0)) {
        this.endMove(input);
        this.tickFree(input, world);
        return;
      }
    }
    if (t >= def.moveFrom && input.axis() !== 0) {
      this.endMove(input);
      this.tickFree(input, world);
      return;
    }
    if (t >= def.ticks) {
      this.endMove(input);
      this.tickFree(input, world);
      return;
    }
    // motion, along the move's direction: her planted foot (the drawing's root motion) plus the chain's push (Dex 10-19:
    // m1_1 and m1_2 lunge forward, m1_3 and the E recoil back, m1_4 in place); between pushes her speed bleeds off
    const rootV = def.root ? (def.root[t] ?? 0) : 0;
    let push: number | null = null;
    for (const l of def.lunge ?? []) if (t >= l.at && t < l.at + l.ticks) push = (l.dist * H) / l.ticks;
    const rc = def.recoil;
    if (rc && t >= rc[0] && t < rc[0] + rc[2]) push = -pt(rc[1]) * (1 - (t - rc[0]) / rc[2]);
    // m1_3's lunge: on its eased plan from where she started, re-aimed every tick at the locked foe
    const lk = def.lock, ml = m.lock;
    const homing = !!(lk && ml && ml.foe && t >= lk.at && t <= lk.at + lk.ticks);
    if (lk && ml && t >= lk.at && t < lk.at + lk.ticks) {
      if (ml.foe) {
        let best: WorldBox | null = null;
        for (const f of this.host.foes?.() ?? []) {
          const c = f.x + f.w / 2;
          if (Math.abs(c - ml.fx) < 2 * BODY_H && (!best || Math.abs(c - ml.fx) < Math.abs(best.x + best.w / 2 - ml.fx))) best = f;
        }
        if (best) {
          ml.fx = best.x + best.w / 2;
          const near = m.dir > 0 ? best.x - ml.x0 : ml.x0 - (best.x + best.w);
          ml.travel = Math.min(lk.maxDist * BODY_H, Math.max(0, near - lk.strike * BODY_H));
        }
      }
      const want = ml.x0 + m.dir * ml.travel * lockEase((t - lk.at + 1) / lk.ticks);
      push = (want - b.x) * m.dir - rootV;
    } else if (homing) push = -rootV;
    const wt = def.warpTicks ?? 3;
    if (m.id === "skill_q" && t <= wt) {
      // the Q's warp: 2.5 H in 3 ticks, then a dead stop
      m.carry = ((def.warp ?? 0) * H) / wt;
      if (t === 1) this.ghost(14);
    } else if (m.id === "skill_q" && t === wt + 1) m.carry *= 0.08;
    else if (def.inPlace || def.rootFrom === "marks") m.carry = 0;
    else if (push !== null) m.carry = push;
    else m.carry *= m.id === "skill_q" ? (b.grounded ? 0.6 : 0.85) : b.grounded ? 0.7 : 0.92;
    // the recoil's skid: dust under her feet while she slides back on the ground (and a cue as it starts)
    if (rc && push !== null && push < 0 && b.grounded && (t - rc[0]) % FEEL.e.skidEvery === 0) this.host.vfx.spawn("dust.kick", { x: b.x, y: b.y, facing: -m.dir });
    if (rc && t === rc[0]) {
      this.cue("skid", 0.8, m.id, "recoil", def.hits[0]?.weight ?? "medium");
      if (b.grounded) this.playFx("dust_roll_s", { x: b.x, y: this.soleY, facing: -m.dir });
    }
    // locked on, she stops dead at striking distance when the lunge is done
    if (lk && ml?.foe && t >= lk.at + lk.ticks) m.carry = 0;
    const along = rootV + m.carry;
    b.vx = m.dir * (connected && along > 0 && !homing ? along * 0.3 : along);
    const diving = !!dv && !dv.down;
    if (m.id === "skill_q" && !b.grounded && t < (def.airHang ?? 0)) b.vy = 0;
    else if (dv && diving) this.diveStep(input, dv, t);
    else this.gravityStep(input, def.airGravity ?? 1);
    this.moveBody(world);
    if (dv && diving) this.diveAfter(dv, t);
  }

  /**
   * The dive before the chop (feel.json m1_4 dive), its motion: planted until hopAt, then (a slot that hops) up to `hop`
   * H by plungeAt; from plungeAt in the air she plunges at `plunge` H/s until she touches down.
   */
  private diveStep(input: Input, dv: Dive, t: number): void {
    const def = this.move!.def, D = def.dive!, b = this.body;
    if (b.grounded && dv.fromGround && dv.slot.hop && t === D.hopAt) {
      const g = ((2 * FEEL.jump.height * H) / (FEEL.jump.riseTicks * FEEL.jump.riseTicks)) * (def.airGravity ?? 1);
      b.vy = -hopSpeed((def.hop ?? 0) * H, D.plungeAt - D.hopAt, g);
      b.grounded = false;
    }
    if (!b.grounded && t >= D.plungeAt) {
      if (t === D.plungeAt) this.spawnAerialWindBlade(b.x + this.facing * 0.32 * BODY_H, b.y - 0.45 * BODY_H, this.facing, true);
      b.vy = Math.max(b.vy, pt(def.plunge ?? 0));
    }
    else this.gravityStep(input, def.airGravity ?? 1);
  }

  /**
   * After she moved: touching down (onLand: diveLand) or still planted at plungeAt (a slot that stays on the floor) is
   * the dive's landing: the clock goes to the tick before the chop (it comes out next tick). Then the drawing: the
   * slot's `ground` drawings on the floor, `air` in the air, `land` on the touchdown tick (no drawing is skipped or
   * stands in the air: Dex 10-21, "cut off parts of animations", "floating").
   */
  private diveAfter(dv: Dive, t: number): void {
    const m = this.move!, def = m.def, D = def.dive!, b = this.body, hitAt = def.hits[0]?.at ?? 13;
    if (!dv.down && b.grounded && t >= D.plungeAt) dv.down = true;
    if (dv.down) this.t = hitAt - 1;
    else if (!b.grounded) {
      dv.air++;
      dv.top = Math.min(dv.top, b.y);
    }
    if (dv.clip) {
      const phase = dv.down ? "land" : b.grounded ? "ground" : "air";
      const c = diveClip(dv.slot, dv.clip.starts, dv.clip.ticks, { phase, t, groundTicks: dv.slot.hop ? D.hopAt : D.plungeAt, air: dv.air, fromAir: !dv.fromGround });
      this.anim.t = clipToMove(c, hitAt, def.clipHitAt);
    } else if (dv.down) this.anim.t = this.t;
  }

  private endMove(input: Input): void {
    const m = this.move;
    if (m && M1.includes(m.id as (typeof M1)[number])) this.chainEnd = this.tick;
    this.graceUntil = input.tick + FEEL.buffer.chainGrace;
    this.graceFrom = this.moveStart;
    this.move = null;
    this.setState("free");
  }

  private swingFx(h: HitDef, m: { id: string; startX: number; startY: number; dir: 1 | -1 }, i: number): void {
    const s = this.host, b = this.body, f = this.facing;
    const at = (fw: number, up: number): SpawnOptions => ({ x: b.x + f * fw * BODY_H, y: b.y - up * BODY_H, facing: f });
    const ult = this.ultForm;
    const col = ult ? { colour: "#9fe4ff", edge: "#3a8fd8" } : {};
    // a traced drawing draws its own blade trail: the stand-in crescents step aside (impacts stay)
    const own = this.move ? this.hasRole(this.move.id, ult) : false;
    const trail = (id: string, o: SpawnOptions): void => { if (!own) s.vfx.spawn(id, o); };
    switch (h.fx) {
      case "slash_up": trail("smear.rise", { ...at(0.3, 0.55), ...col }); break;
      case "slash_down": trail("smear.cleave", { ...at(0.25, 0.6), ...col }); break;
      case "thrust": trail("streak.thrust", { ...at(0.5, 0.6), ...col }); break;
      case "thrust_big": trail("streak.thrust", { ...at(0.7, 0.62), scale: [1.6, 1.3], ...col }); break;
      case "chop":
        trail("smear.slam", { ...at(0.35, 0.6), ...col });
        // side-on (Dex 10-19: no destructive rings on the ground): the ground bursts up where the blade bites: her
        // drawing's own splash, on the floor where the blade meets it, and only ever on the floor now (the dive hits
        // only grounded). (Dex 10-21: "make sure these effects actually react and know where the ground is") the lab's
        // procedural chips and specks are gone: they littered the floor at a fixed reach ahead, over drops, into walls,
        // buried in or floating off slopes; a sim'd dust roll from the blade read as a dark boulder rolling off
        // (Dex 12-09: the tall crescent read as an upward arc while she thrusts down) the blade's bite now bursts
        // radially across the floor: m1_4_burst (its far half, behind her; the near half in front is its part), flat on
        // the ground, a wide shallow ellipse seen side-on. Only on a floor under the blade.
        if (i === 0 && !ult && this.body.grounded && m.id === "m1_4") {
          const cx = this.diveContactX();
          const gy = this.floorAt(cx, b.y, 0.4, 0.4);
          if (gy !== null && gy !== undefined) this.playFx("m1_4_burst", { x: cx, y: gy, facing: f, layer: "back" });
        }
        this.cue("slam", 0.9, m.id, "boom", h.weight, i);
        break;
      case "shock":
        // the ult form's second hit (its drawing's own floor glow is the shock; the procedural dust and white / gold
        // crack lines are gone, Dex 10-21): the frame shakes, on the ground only
        if (this.body.grounded) this.shake(0.3);
        break;
      case "q_boom": {
        // the jumpscare (Dex 10-15): input to BOOM in a few ticks; the boom reads with or without a target: the frame
        // holds on it, flashes, and pulls out over the exploded area. Stand-in effects, side-on (Dex 10-19: no rings on
        // the ground) until lane B2's blast lands.
        const Q = FEEL.q;
        const cx = m.startX + m.dir * 1.9 * H;
        // the shockwave (Worker B 10-21, Dex: "a whole beam makes no sense, it's supposed to be a huge shockwave
        // forward"): q_wave runs along the floor from her blade, the booms / ignitions / her fire with it as parts;
        // pivot = her soles where the warp puts her down (qdust 10-21: at the cast tick she still has the warp's last
        // step and its creep ahead, and the wave started a full H behind her); fx.ts stands it on the floor under her
        const qx = this.qWaveX(), road = this.qRoad(qx, m.dir);
        this.qx = qx;
        if (this.playFx("q_wave", { x: qx, y: this.soleY, facing: m.dir })) {
          if (road) this.qDebris(road, qx, m.dir);
          // High-contrast detonation flash, golden shock ring & golden-jade rim spark scatter along Q wave ignition
          s.vfx.spawn("flash.gold", { x: qx + m.dir * 0.65 * H, y: m.startY - 0.55 * H, facing: m.dir, scale: 1.35 });
          s.vfx.spawn("ring.wide", { x: qx + m.dir * 0.8 * H, y: m.startY - 6, facing: m.dir, params: { flat: 0.12 } });
          s.vfx.spawn("sparks.hit", { x: qx + m.dir * 1.15 * H, y: m.startY - 0.45 * H, facing: m.dir, scale: 1.2, colour: "#f5d25c", edge: "#9fe4ff" });
          if (!s.feel.reducedMotion) {
            s.vfx.spawn("sparks.hit", { x: qx + m.dir * 2.1 * H, y: m.startY - 0.36 * H, facing: m.dir, scale: 0.92, colour: "#9fe4ff", edge: "#f5d25c", delay: 6 });
          }
        } else {
          s.vfx.spawn("burst.big", { x: cx, y: m.startY - 0.6 * H, facing: m.dir, scale: 1.6 });
          s.vfx.spawn("burst.red", { x: cx + m.dir * 1.2 * H, y: m.startY - 0.8 * H, facing: m.dir, scale: 1.5 });
          s.vfx.spawn("streak.markRed", { x: cx, y: m.startY - 0.55 * H, facing: m.dir, scale: [3, 1.4] });
          s.vfx.spawn("debris.stone", { x: cx, y: m.startY - 0.2 * H, facing: m.dir, scale: 1.4 });
          s.vfx.spawn("smoke.dark", { x: cx + m.dir * 0.8 * H, y: m.startY - 0.4 * H, facing: m.dir, scale: 1.6 });
        }
        this.cue("wave", 1, m.id, "boom", h.weight, i);
        s.feel.freeze(Q.hold);
        if (Q.flash > 0) s.feel.impactFrame("invert", Q.flash);
        this.shake(0.7);
        s.camera.zoomPunch(1);
        // the pull-out: centred on the blast's reach (its middle), held, then back to her framing; (qdust 10-22 r4, the
        // critic: at a closed gate it panned over the empty facade past it) a road stopped short by a wall or a void:
        // centred between her and where it ends, where the wave crashes / spills and its booms go off
        const r = h.break?.reach;
        const mid = r ? (r[0] + r[2] / 2) * H : 4 * H;
        let camX = m.startX + m.dir * mid;
        const end = road ? this.qRoadEnd(road) : null;
        if (end !== null) camX = qx + m.dir * Math.min(m.dir * (camX - qx), Math.max(H, end / 2 + 0.5 * H));
        this.qCam = { x: camX, x0: b.x, t: Q.camTicks };
        break;
      }
      case "burn": {
        // (qdust 10-21) the fire's embers rise out of the burning floor along the wave (not a cloud in the air behind her)
        const x0 = this.qx ?? m.startX;
        for (const k of i % 2 ? [1.4, 3.6] : [2.4, 5]) {
          const x = x0 + m.dir * k * H, g = this.floorAt(x, m.startY, 1, 1.5);
          if (g !== null) {
            s.vfx.spawn("embers.gold", { x, y: g - 2, facing: m.dir, params: { areaH: 0, areaW: 50 } });
            if (!s.feel.reducedMotion) {
              s.vfx.spawn("sparks.hit", { x, y: g - 16, facing: m.dir, scale: 0.62, colour: "#9fe4ff", edge: "#f5d25c" });
            }
          }
        }
        break;
      }
      case "rail": {
        // the E (Dex 10-19: Misaka's railgun): the tap fires; the frame holds a beat on the discharge, then she is
        // kicked back (feel.json e_tap.recoil). The beam is a stand-in streak along its reach until lane B2's lands.
        const E = FEEL.e;
        const r = h.break?.reach;
        const len = r ? r[2] * H : 8 * H;
        // FX v2: the muzzle blast (pivot = her soles at the cast), then the bolt flies (Worker B 10-21): e_bolt draws
        // it along her palm's line (82 art px up); tickBolt bursts e_hit where it strikes a foe or ends its reach
        const sl = Math.abs(this.slope) > 0.02 ? this.slope : 0;
        const pitchRad = b.grounded ? this.slopeRad : 0;
        const deg = (f * pitchRad * 180) / Math.PI;
        const reduced = !!s.feel.reducedMotion;
        const real = this.playFx("e_muzzle", { x: b.x, y: this.soleY, facing: f, slope: sl });
        if (real) {
          this.bolt?.fx?.stop();
          const reach = r ? (r[0] + r[2]) * H : len;
          const by0 = this.soleY - 82 * ART_PX;
          this.bolt = { x0: b.x, y: by0, dir: f, slope: sl, t: 0, len: reach, fx: this.playFxHandle("e_bolt", { x: b.x, y: this.soleY, facing: f, slope: sl }) };
          if (!reduced) {
            s.vfx.spawn("embers.gold", { x: b.x + f * 0.42 * BODY_H, y: by0, facing: f, params: { count: 6, areaW: 14, areaH: 10 } });
            s.vfx.spawn("sparks.hit", { x: b.x + f * 0.48 * BODY_H, y: by0, facing: f, scale: 0.68, colour: "#9fe4ff", edge: "#f5d25c" });
          }
        } else {
          s.vfx.spawn("streak.thrust", { x: b.x + f * ((r?.[0] ?? 0.3) * H + len / 2), y: b.y - 0.6 * BODY_H, facing: f, scale: [len / 168, 1.6], colour: "#8fdcff", edge: "#2a6fb8" });
          s.vfx.spawn("burst.hit", at(0.7, 0.6));
          s.vfx.spawn("sparks.hit", at(0.8, 0.6));
        }
        // Slope-pitched jade-gold release seal & surface-matched recoil kick-off dust on E ofuda discharge (zero ring.small)
        if (!reduced) {
          s.vfx.spawn("streak.mark", {
            x: b.x + f * Math.cos(pitchRad) * 0.42 * BODY_H,
            y: b.y - 0.58 * BODY_H + f * Math.sin(pitchRad) * 0.42 * BODY_H,
            facing: f, rotation: deg, scale: 0.94,
            core: "#ffffff", colour: "#9ef0d6", edge: "#f5cf66",
          });
        }
        if (b.grounded) {
          const dustCol = surfaceDustColour(this.world?.lastSurface ?? "stone", surfaceMicroZone(this.world));
          s.vfx.spawn("dust.kick", {
            x: b.x - f * 4, y: b.y, facing: -f,
            scale: reduced ? 0.58 : 0.82, colour: dustCol,
          });
        }
        s.feel.freeze(E.hold);
        if (E.flash > 0) s.feel.impactFrame("invert", E.flash);
        this.shake(0.45);
        s.camera.zoomPunch(1);
        this.cue("hit", 1, m.id, "boom", h.weight, i);
        break;
      }
      case "pillar":
        s.vfx.spawn("sparks.hit", at(0.9, 0.5));
        this.shake(0.3);
        this.cue("hit", 0.7, m.id, "swing", h.weight, i);
        break;
      default: trail("smear.cleave", at(0.3, 0.6));
    }
    if (h.fx !== "burn" && h.fx !== "shock" && h.fx !== "q_boom" && h.fx !== "rail" && h.fx !== "pillar") this.cue("swing", 0.6, m.id, "swing", h.weight, i);
  }

  /** After the world took her hits this tick (props.ts, court.ts): the weight of whatever connected. */
  afterHits(): void {
    let n = 0;
    for (const g of this.clip.hitGroups.values()) n += g.size;
    if (n <= this.lastHits) return;
    this.lastHits = n;
    const m = this.move;
    // R's weight is its own (ult.ts: the storm flows without hitstops, the nuke freezes once): here only the hit's cue
    if (this.state === "ult") {
      this.cue("hit", 0.6, "r", "hit", this.r.weight());
      return;
    }
    let w: Weight = "light";
    if (m) {
      const act = m.def.hits.filter((h) => this.t >= h.at && this.t < h.at + h.len + FEEL.ult.ghostDelay);
      const order: Weight[] = ["light", "medium", "heavy", "q", "ult"];
      for (const h of act) if (order.indexOf(h.weight) > order.indexOf(w)) w = h.weight;
    }
    const W = FEEL.weights[w], s = this.host;
    s.feel.freeze(Math.min(FEEL.hitstopCap, W.hitstop));
    this.shake(W.shake);
    if (W.punch > 0) s.camera.zoomPunch(W.punch);
    if (W.flash > 0) s.feel.impactFrame("invert", W.flash);
    const hi = m ? m.def.hits.findIndex((h) => this.t >= h.at && this.t < h.at + h.len + FEEL.ult.ghostDelay) : -1;
    this.cue("hit", w === "light" ? 0.6 : 1, m?.id ?? "?", "hit", w, hi >= 0 ? hi : undefined);
  }

  /** A sound cue: the old feel.sound(id, volume), plus the cue with what made it for the audio lane. */
  private cue(id: string, volume: number, move: string, phase: Cue["phase"], tier: Weight, hit?: number): void {
    this.host.feel.sound(id, volume);
    const c: Cue = { id, volume, move, phase, tier, intensity: INTENSITY[tier], ult: this.ultForm, tick: this.tick };
    if (hit !== undefined) c.hit = hit;
    this.cueLog.push(c);
    if (this.cueLog.length > 64) this.cueLog.shift();
    this.onCue?.(c);
  }

  /** Trauma 0..1: the frame moves by trauma squared. */
  private shake(trauma: number): void {
    const k = Math.min(1, trauma);
    this.host.camera.shake(Math.max(1, Math.round(k * k * FEEL.shakePx + k * 3)), Math.round(8 + 22 * k));
  }

  private ghost(life: number): void {
    // the afterimage is the white box's outline: with her drawing playing it reads as a blue rectangle (a primitive,
    // Dex 10-19), so it is only left for roles still drawn as the box (a drawn afterimage is the effects lane's)
    if (this.hasRole(this.anim.role, this.ultForm)) return;
    const b = this.body;
    this.ghosts.push({ x: b.x, y: b.y, lean: this.pose.lean.v, life, max: life, ult: this.ultForm });
  }

  // --- hurt, down, defeat -----------------------------------------------------

  private tickHurt(input: Input, world: MoveWorld): void {
    const b = this.body;
    this.anim.role = "hurt";
    this.anim.t = this.t;
    // (cutoffs 10-21) its recovery plays out after the stun at the drawing's own pace (no leftover wind-down rate)
    this.anim.wind = undefined;
    // knocked back, she skids: a longer slide on the ground, dust off her heels
    b.vx *= b.grounded ? FEEL.hurt.friction : 0.95;
    if (b.grounded && Math.abs(b.vx) > 1 && this.t % 3 === 0) this.host.vfx.spawn("dust.kick", { x: b.x, y: b.y, facing: Math.sign(b.vx) || 1 });
    this.gravityStep(input);
    this.moveBody(world);
    if (this.t >= FEEL.hurt.stun) this.setState("free");
  }

  /** The knockdown's first landing has bounced (she hits the ground, bounces once, then lies). */
  private downBounced = false;

  private tickDown(input: Input, world: MoveWorld): void {
    const b = this.body, K = FEEL.knockdown;
    this.anim.role = "knockdown";
    this.anim.t = this.t;
    this.anim.wind = undefined;
    b.vx *= b.grounded ? K.friction : 0.96;
    if (b.grounded && Math.abs(b.vx) > 1 && this.t % 3 === 0) this.host.vfx.spawn("dust.kick", { x: b.x, y: b.y, facing: Math.sign(b.vx) || 1 });
    this.gravityStep(input);
    const landed = this.moveBody(world);
    if (landed && !this.downBounced) {
      // the body hits the ground hard: a stop, a jolt, dust, and one low bounce
      this.downBounced = true;
      b.vy = -pt(K.bounce);
      b.grounded = false;
      this.host.feel.freeze(4);
      this.shake(0.4);
      this.host.vfx.spawn("dust.land", { x: b.x, y: b.y, facing: 1 });
      this.cue("land", 1, "knockdown", "land", "heavy");
      this.playFx("dust_roll_l", { x: b.x, y: this.soleY, facing: Math.sign(b.vx) || 1 });
    }
    const any = input.axis() !== 0 || input.pressTick("jump") !== undefined || input.pressTick("m1") !== undefined;
    if (this.t >= K.ticks || (this.t >= K.getUpFrom && any && b.grounded)) {
      this.setState("free");
      this.invuln = K.iframes;
    }
  }

  private tickDead(world: MoveWorld): void {
    const b = this.body, D = FEEL.defeat, Rs = FEEL.respawn;
    this.dead++;
    if (this.dead <= D.ticks) {
      this.anim.role = "defeat";
      this.anim.t = this.dead;
      b.vx *= b.grounded ? 0.8 : 0.96;
      b.vy = Math.min(pt(FEEL.jump.maxFall), b.vy + 0.6);
      world.move(b, b.vx, b.vy);
      this.ink = this.dead < D.fadeFrom ? 0 : Math.min(1, (this.dead - D.fadeFrom) / (D.ticks - D.fadeFrom));
      if (this.dead === D.ticks) {
        b.x = this.checkpoint[0];
        b.y = this.checkpoint[1];
        b.vx = b.vy = 0;
        this.hp = FEEL.body.hp;
        this.form = 0;
        this.facing = 1;
        world.move(b, 0, 1);
      }
      return;
    }
    const r = this.dead - D.ticks;
    this.anim.role = "respawn";
    this.anim.t = r;
    this.ink = Math.max(0, 1 - r / Rs.ticks);
    if (r >= Rs.ticks) {
      this.dead = 0;
      this.ink = 0;
      this.invuln = 60;
      this.setState("free");
      this.host.vfx.spawn("ring.halo", { x: b.x, y: b.y - 4, facing: 1, scale: 1.4 });
    }
  }

  // --- R ------------------------------------------------------------------------

  private tryUlt(input: Input, world: MoveWorld): boolean {
    if (FEEL.ult.enabled === false) {
      if (input.pressTick("ult") !== undefined) input.consume("ult");
      return false;
    }
    if (this.live(input, "ult", FEEL.buffer.skill)) {
      if (this.ultForm) {
        // R again ends the form early
        input.consume("ult");
        this.startExit();
        return true;
      }
      if (this.ultCd > 0) return false;
      input.consume("ult");
      this.startUlt(world);
      return true;
    }
    return false;
  }

  private startUlt(world: MoveWorld): void {
    this.move = null;
    this.setState("ult");
    this.clip = { id: `r#${this.tick}`, index: 0, hitGroups: new Map(), hit: false };
    this.lastHits = 0;
    this.lastAction = "R";
    this.uf.clear();
    this.r.start(this.ultCtx(), world);
  }

  /** What R (ult.ts) and the form (ultform.ts) may do to her beyond her public fields. */
  private ultCtx(): UltCtx & FormCtx {
    const U = FEEL.ult;
    return (this.ultC ??= {
      z: this,
      host: this.host,
      bodyH: BODY_H,
      feel: { impactRadius: U.impactRadius, impactDmg: U.impactDmg, impactKb: U.impactKb, flurryDmg: U.flurryDmg, hitstop: FEEL.weights.ult.hitstop },
      shake: (k) => this.shake(k),
      ghost: (n) => this.ghost(n),
      foes: () => this.host.foes?.() ?? [],
      cue: (id, v, phase, move) => this.cue(id, v, move, phase, move === "r" ? "ult" : "heavy"),
      release: (input, world) => {
        this.ultPhase = null;
        this.setState("free");
        this.anim = { role: "idle", t: 0, hitAt: null, hidden: false, flame: 0 };
        // an R mashed during the cinematic must not end the form it just began
        input.consume("ult");
        this.tickFree(input, world);
      },
      enterForm: () => {
        this.form = U.formTicks;
        this.formSerial++;
        this.airDashes = U.airDashes;
      },
    });
  }

  private startExit(): void {
    this.form = 0;
    this.move = null;
    this.uf.clear();
    this.setState("exit");
    this.ultCd = FEEL.ult.cooldown;
    this.anim = { role: "uf_exit", t: 0, hitAt: null, hidden: false, flame: 0 };
    this.host.vfx.spawn("embers.gold", { x: this.body.x, y: this.body.y - 0.5 * H, facing: this.facing });
  }

  private tickExit(world: MoveWorld): void {
    const b = this.body;
    this.anim.t = this.t;
    b.vx *= 0.7;
    b.vy = Math.min(pt(FEEL.jump.maxFall), b.vy + 0.8);
    this.moveBody(world);
    if (this.t >= FEEL.ult.exitTicks) {
      this.setState("free");
      this.anim = { role: "idle", t: 0, hitAt: null, hidden: false, flame: 0 };
    }
  }

  // --- the opening drives her ----------------------------------------------------

  /** The opening's poses: a held still, her walk, her run (opening.ts moves her; only the drawing here). */
  posed(kind: "still" | "walk" | "run"): void {
    const role = kind === "still" ? "idle" : kind;
    if (this.anim.role !== role) this.anim = { role, t: 0, hitAt: null, hidden: false, flame: 0, dist: 0 };
    if (kind !== "still") this.anim.t++;
    this.anim.dist = (this.anim.dist ?? 0) + (this.poseX === null ? 0 : Math.abs(this.body.x - this.poseX));
    this.poseX = this.body.x;
    this.state = "free";
    this.tickPose();
  }

  /** Ride stances (Kite Line overhead crossbar glide & Flume crouched/steep surfing) using Phase-1 hand-drawn frames. */
  ridePose(role: "ride_kite" | "ride_flume" | "ride_flume_steep"): void {
    if (this.anim.role !== role) this.anim = { role, t: 0, hitAt: null, hidden: false, flame: 0 };
    this.state = "free";
  }

  // --- the box's procedural pose (squash, stretch, lean), sprung ----------------

  private tickPose(): void {
    const b = this.body, f = this.facing, p = this.pose, V = this.runSpeed;
    let sx = 1, sy = 1, lean = 0, rot = 0, oy = 0;
    const run = Math.min(1, Math.abs(b.vx) / V);
    switch (this.state) {
      case "free":
        if (!b.grounded) {
          const up = b.vy < 0;
          sy = up ? 1.08 : 1 + Math.min(0.12, b.vy / 80);
          sx = 2 - sy;
          lean = 0.12 * Math.sign(b.vx) * run;
        } else if (this.landT < 10 && this.lastLand > FEEL.land.squashFrom) {
          const k = Math.min(1, (this.lastLand - FEEL.land.squashFrom) / (FEEL.land.heavyFrom * 1.4)) * (1 - this.landT / 10);
          sy = 1 - 0.32 * k;
          sx = 1 + 0.3 * k;
        } else if (this.stopT < 14) lean = -0.14 * f * (1 - this.stopT / 14);
        else lean = 0.17 * Math.sign(b.vx) * run;
        break;
      case "dash":
        sx = 1.22;
        sy = 0.86;
        lean = 0.32 * this.dashDir;
        break;
      case "move": {
        const m = this.move!;
        const h0 = m.def.hits[0];
        const t = this.t;
        if (h0 && t < h0.at) {
          // the wind-up is short and low
          sy = 0.94;
          sx = 1.05;
          lean = -0.06 * f;
        } else if (h0 && t < h0.at + 6) {
          sy = 1.06;
          sx = 0.95;
          lean = (m.id === "e_tap" ? 0.12 : 0.24) * f;
        } else lean = 0.04 * f;
        if (m.id === "m1_4") {
          rot = h0 && t < h0.at ? -f * Math.PI * 2 * (t / h0.at) : 0;
          if (h0 && t >= h0.at && t < h0.at + 8) { sy = 0.8; sx = 1.25; }
        }
        if (m.id === "skill_q" && t <= (m.def.warpTicks ?? 3)) { sx = 1.6; sy = 0.7; lean = 0.4 * f; }
        if (m.id === "e_tap" && t >= 8 && t < 16) lean = -0.2 * f;
        break;
      }
      case "hurt":
        lean = -0.25 * f;
        sy = 0.92;
        break;
      case "down":
        rot = this.t < FEEL.knockdown.getUpFrom ? -f * Math.PI * 0.48 : -f * Math.PI * 0.48 * Math.max(0, 1 - (this.t - FEEL.knockdown.getUpFrom) / 14);
        oy = 0;
        break;
      case "dead":
        rot = -f * Math.PI * 0.5;
        break;
      case "ult":
        ({ sx, sy, lean, rot } = this.r.pose());
        break;
      default:
        break;
    }
    if (this.ultForm && this.state === "free" && b.grounded && Math.abs(b.vx) < 0.5) oy = -Math.round(Math.sin(this.tick * 0.08) * 1.5);
    stepSpring(p.sx, sx, 0.35, 0.62);
    stepSpring(p.sy, sy, 0.35, 0.62);
    stepSpring(p.lean, lean, 0.25, 0.7);
    if (this.state === "move" || this.state === "down" || this.state === "dead" || this.state === "ult") p.rot.v = rot;
    else stepSpring(p.rot, rot, 0.3, 0.6);
    stepSpring(p.oy, oy, 0.3, 0.6);
  }

  /** Debug. */
  debug(): Record<string, unknown> {
    return { state: this.state, t: this.t, role: this.anim.role, at: Math.round(this.anim.t), form: this.form, ult: this.ultPhase, last: this.lastAction, hp: this.hp };
  }
}
