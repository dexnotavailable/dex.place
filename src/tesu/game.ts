// Tesu's runtime: one continuous world. A 60 Hz simulation (Zhusha's controller,
// zhusha/controller.ts, on the continuous ground), a camera keyed to where she is, plates streamed where the camera
// looks, and a frame built from the depth stack with still water in the middle of it.
//
// Draw order (A.1): sky gradient, P0 sky pieces, P1 far, far mist, the far part of the
// lake, P2, mid mist, P3, P4 play (behind her), her and her effects, the near part of the
// lake, P4 front, P5 near. The reflection target is drawn first: the sky mirrored about
// the horizon, each plane about its own waterline, her about the play plane's.

import type { Action, Input } from "../lab/engine/input.ts";
import type { Camera as LabCamera } from "../lab/engine/camera.ts";
import type { Lighting, Renderer as LabRenderer } from "../lab/engine/renderer.ts";
import { Vfx } from "../lab/engine/vfx.ts";
import { Feel } from "../lab/game/feel.ts";
import { ART_PX, dismountFlourish, FEEL, launchFlourish, lionImpactFlourish, rideMotionFx, ringTempleBell, Zhusha, type MoveWorld } from "./zhusha/controller.ts";
import { Fx } from "./fx/fx.ts";
import { ZhushaDraw } from "./zhusha/draw.ts";
import { NpcDraw } from "./cast/npcs.ts";
import { spriteInFrustum } from "./cast/boxes.ts";
import { makeTarget, type PointLight, type Target, type WorldRenderer } from "../world/render/renderer.ts";
import { ActorLayer } from "./render/reduce.ts";
import { ScreenActors } from "./render/actors.ts";
import { screenCamInto } from "./render/grid.ts";
import { rgb } from "./art/palette.ts";
import { Camera, framingAt } from "./camera.ts";
import { Collision } from "./collide.ts";
import { Court, type Prize } from "./court.ts";
import { ColdLoader, CourtHud } from "./controls.ts";
import { Props } from "./props.ts";
import { alightOffset, promptAnchor, Rides } from "./ride.ts";
import { blendAtmos } from "./atmos-blend.ts";
import { Sound } from "./sound.ts";
import { placeAt, THEME_FADE } from "./region-music.ts";
import { spaceFor } from "./mix.ts";
import { CHARM_PERCH, H, INTERIOR_Y, PHYSICS, TILE } from "./config.ts";
import { TileStore, type PlatePool } from "./plates/store.ts";
import { levelOfPlane, openingTiles, tileSpanOf } from "./plates/span.ts";
import type { ZhushaAssets } from "./player.ts";
import { Atmos, waterHolds, type FogDraw, type MistBand, type SkyGlow, type WaterDraw } from "./render/atmos.ts";
import { Motes } from "./render/motes.ts";
import { drawFlumeRibbon, drawFlumeWake, drawKiteWind } from "./render/ride-art.ts";
import { SpriteRenderer } from "./render/sprites.ts";
import { Opening } from "./opening.ts";
import { SilentLink, type OpeningLink, type PaperFrom } from "./opening/conductor.ts";
import { WorldPaper, warmPaper, type PaperPose } from "./opening/paper.ts";
import { BEATS, CLIP_END, HANDOFF_T, barsAt, ceilingRow, clamp01, keysAt, mixShot, paperAirAt, paperBlendAt, paperLensAt, paperScreenAt, setStartZoom, smooth, startT, type Shot } from "./opening/timeline.ts";
import { Veils, fallAir, fallHaze } from "./opening/sky.ts";
import { FallSky, fallSkyOf } from "./opening/fall-sky.ts";
import { Titles } from "./title.ts";
import { PlaneRenderer, type PlaneLook, type TileQuad } from "./render/planes.ts";
import { planePriority, prefetchMotion, prefetchRequests, tileUploadCap, type PrefetchMotion } from "./render/prefetch.ts";
import { eyeY, planeLevels, planeXf, planeXfInto, rowOf, type CamState, type PlaneXf } from "./render/view.ts";
import { currentWorld } from "./world/current.ts";
import { isReload, loadSave, resumePlace, writeSave, type TesuSave } from "./save.ts";
import { PLANES, PLANE_IDS, type CharmDef, type Atmos as AtmosDef, type PlaneId, type SpriteDef, type Spawn, type Usable, type Water, type WorldDef } from "./world/types.ts";

/** Flags that live only for this visit (never saved): a bout in progress. */
const TRANSIENT_FLAGS = new Set(["bout"]);
/** The Pillar Hop's paper charms: how far below the charm her feet hang, how far ahead Q reaches one, how long a warp, a hold and a re-arm last (ticks). */
const PERCH = CHARM_PERCH;
const CHARM_REACH = 7 * H;
const WARP_T = 10;
const PERCH_T = 50;
const CHARM_REARM = 120;
/** The falling paper's cadence: ticks each pose holds (the catch clip's f000/f001 hold 8: 7.5 fps). */
const PAPER_HOLD = 8;
/** Flags for this visit only (a bout on, a ride under way): never saved. */
const TRANSIENT = { has: (f: string): boolean => TRANSIENT_FLAGS.has(f) || f.startsWith("ride:") };
const CLEAR_BLACK: [number, number, number, number] = [0, 0, 0, 1];
const ACTOR_STEPS = ["back", "art", "front"] as const;

const DAY: Lighting = {
  ambient: [0.68, 0.70, 0.75],
  keyDir: [0.5, -0.66, 0.56],
  keyColour: [0.35, 0.34, 0.29],
  rimColour: [1.0, 0.96, 0.84],
  rimDir: [-0.66, -0.75],
  rimIntensity: 0.56,
  rimBoost: 1.18,
  rimPointGain: 1.08,
  rimThreshold: 0.35,
  bands: 6,
  lightRoom: 0.58,
  lightTint: 0.92,
  lightCap: 1.28,
};

const HALL_LIGHT: Lighting = {
  ambient: [0.46, 0.39, 0.34],
  keyDir: [0.18, -0.82, 0.54],
  keyColour: [0.22, 0.18, 0.14],
  rimColour: [1.0, 0.82, 0.46],
  rimDir: [0.0, -1.0],
  rimIntensity: 0.42,
  rimBoost: 1.22,
  rimPointGain: 1.58,
  rimThreshold: 0.30,
  bands: 6,
  lightRoom: 0.66,
  lightTint: 1.1,
  lightCap: 1.26,
};

const TUNNEL_LIGHT: Lighting = {
  ambient: [0.44, 0.46, 0.52],
  keyDir: [0.25, -0.78, 0.56],
  keyColour: [0.16, 0.16, 0.18],
  rimColour: [1.0, 0.72, 0.40],
  rimDir: [0.0, -1.0],
  rimIntensity: 0.32,
  rimBoost: 1.18,
  rimPointGain: 1.55,
  rimThreshold: 0.31,
  bands: 6,
  lightRoom: 0.65,
  lightTint: 1.15,
  lightCap: 1.24,
};

const CHASM_LIGHT: Lighting = {
  ambient: [0.58, 0.68, 0.76],
  keyDir: [0.45, -0.68, 0.58],
  keyColour: [0.28, 0.30, 0.30],
  rimColour: [0.82, 0.96, 1.0],
  rimDir: [-0.60, -0.80],
  rimIntensity: 0.54,
  rimBoost: 1.20,
  rimPointGain: 1.05,
  rimThreshold: 0.34,
  bands: 6,
  lightRoom: 0.58,
  lightTint: 0.92,
  lightCap: 1.26,
};

const YUEMEN_LIGHT: Lighting = {
  ambient: [0.56, 0.59, 0.70],
  keyDir: [0.42, -0.72, 0.56],
  keyColour: [0.26, 0.25, 0.28],
  rimColour: [1.0, 0.86, 0.56],
  rimDir: [-0.55, -0.83],
  rimIntensity: 0.46,
  rimBoost: 1.20,
  rimPointGain: 1.52,
  rimThreshold: 0.32,
  bands: 6,
  lightRoom: 0.62,
  lightTint: 1.08,
  lightCap: 1.26,
};

const HOAIPHO_LIGHT: Lighting = {
  ambient: [0.67, 0.68, 0.71],
  keyDir: [0.48, -0.68, 0.55],
  keyColour: [0.35, 0.33, 0.28],
  rimColour: [1.0, 0.88, 0.66],
  rimDir: [-0.62, -0.78],
  rimIntensity: 0.52,
  rimBoost: 1.18,
  rimPointGain: 1.45,
  rimThreshold: 0.34,
  bands: 6,
  lightRoom: 0.62,
  lightTint: 1.08,
  lightCap: 1.28,
};

const lerp3 = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [
  a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t,
];

function mixLighting(a: Lighting, b: Lighting, t: number): Lighting {
  if (t <= 0) return a;
  if (t >= 1) return b;
  return {
    ambient: lerp3(a.ambient, b.ambient, t),
    keyDir: lerp3(a.keyDir, b.keyDir, t),
    keyColour: lerp3(a.keyColour, b.keyColour, t),
    rimColour: lerp3(a.rimColour, b.rimColour, t),
    rimDir: [a.rimDir[0] + (b.rimDir[0] - a.rimDir[0]) * t, a.rimDir[1] + (b.rimDir[1] - a.rimDir[1]) * t],
    rimIntensity: a.rimIntensity + (b.rimIntensity - a.rimIntensity) * t,
    rimBoost: a.rimBoost + (b.rimBoost - a.rimBoost) * t,
    rimPointGain: a.rimPointGain + (b.rimPointGain - a.rimPointGain) * t,
    rimThreshold: a.rimThreshold + (b.rimThreshold - a.rimThreshold) * t,
    bands: a.bands,
    lightRoom: a.lightRoom + (b.lightRoom - a.lightRoom) * t,
    lightTint: a.lightTint + (b.lightTint - a.lightTint) * t,
    lightCap: a.lightCap + (b.lightCap - a.lightCap) * t,
  };
}

/** Surface-matched 2px foreground ground-lip bevel colours [topEdge, subFace] for z-behind-by-1 foot tucking. */
// (Dex 12-09) the contact shadow as a little pixel oval, row by row: [row below the feet, half-width as a share of the
// radius, alpha]; nested rows build a darker core and tapered ends (it was three stacked rectangles, a slab)
const SHADOW_TIERS: readonly [number, number, number][] = [
  [-1, 0.68, 0.2],
  [0, 1.0, 0.16], [0, 0.74, 0.2], [0, 0.44, 0.24],
  [1, 0.82, 0.12], [1, 0.48, 0.16],
];
const HP_LANTERN_X: readonly number[] = [81.6, 93.8, 98.9, 107.1, 113.5, 119.6, 124.2, 132.8, 140.0, 146.6, 153.8, 164.2, 172.4, 178.9, 188.3];
const HP_CARGO_X: readonly number[] = [92.9, 106.2, 120.6, 133.4, 173.4, 187.2, 202.9];
const HP_SHOP_X: readonly number[] = [85.0, 91.0, 116.5, 128.5, 143.2, 168.5, 181.2];
const HALL_GROUND_LIGHTS: readonly [number, number, number, number][] = [
  [2.2, 2.3, 210, 0.85], [6.0, 2.2, 210, 0.88], [9.8, 2.3, 220, 0.92],
  [12.4, 2.0, 230, 1.05], [15.2, 2.0, 230, 1.05],
  [21.6, 2.2, 210, 0.90], [26.8, 2.0, 230, 1.02], [30.8, 2.1, 210, 0.88],
];
const PROW_ARCH_LIGHTS: readonly [number, number][] = [[182.6, 61.2], [179.4, 63.3], [176.2, 65.4], [173.0, 67.5]];
const YUEMEN_POLE_LIGHTS: readonly number[] = [342.4, 347.2, 352.6, 357.4, 361.9, 366.0];
const LIGHT_HALL_WARM: [number, number, number] = [1.0, 0.76, 0.40];
const LIGHT_HALL_SKY: [number, number, number] = [0.86, 0.94, 1.0];
const LIGHT_PROW_AMBER: [number, number, number] = [1.0, 0.62, 0.28];
const LIGHT_HP_CRIMSON: [number, number, number] = [1.0, 0.68, 0.34];
const LIGHT_YUEMEN_GOLD: [number, number, number] = [1.0, 0.74, 0.36];
const LIGHT_LIFT_AMBER: [number, number, number] = [1.0, 0.76, 0.38];

/** A plate tile of the opening set: first and last T the opening's camera has it on screen; rank: what for (game.ts warmPlan). */
interface WarmTile {
  id: PlaneId;
  lv: number;
  tx: number;
  ty: number;
  k: string;
  from: number;
  until: number;
  rank: number;
}

interface PlaneDraw {
  quads: TileQuad[];
  look: PlaneLook;
  /** Every visible tile was ready at the chosen level. */
  complete: boolean;
  level: number;
}

const HEX_RGB_CACHE = new Map<string, [number, number, number]>();
const hexRgb = (h: string): [number, number, number] => {
  let c = HEX_RGB_CACHE.get(h);
  if (!c) {
    if (HEX_RGB_CACHE.size >= 256) HEX_RGB_CACHE.clear();
    c = rgb(h);
    HEX_RGB_CACHE.set(h, c);
  }
  return c;
};
const INK_RGB: [number, number, number] = hexRgb("#1b1922");
const DEFAULT_GRADE: [number, number, number, number] = [1, 1, 1, 0];
const MENISCUS_SHADOW: [number, number, number] = [0.11, 0.31, 0.35];
const MENISCUS_JADE: [number, number, number] = [0.61, 0.89, 0.87];
const MENISCUS_FOAM: [number, number, number] = [0.91, 0.99, 0.98];
const POOL_WATER_Y = 197.2 * H;
const POOL_X_MIN = 189.1 * H;
const POOL_X_MAX = 199.1 * H;

export interface TesuOpts {
  start: string;
  /** Started from a link (a place address): no resume, no opening. */
  link: boolean;
  /** Skip the opening on a fresh start (tools). */
  noOpening?: boolean;
  /**
   * The page column's world window (`/`): show Kagami still, controls held, until the PLAY
   * press (or "continue") calls play() with the page's conductor, which starts the opening at T 0.
   */
  hold?: boolean;
  manual: boolean;
  sync: boolean;
  /** (engine 10-18) The plate workers started at boot (main.ts), which handed over the world. */
  pool?: PlatePool | null;
  /**
   * (the homepage) The frame the opening will run at, if not the one drawn now: the world window waits between
   * the page's bars and is the whole window from the press, so the opening set is planned for that size.
   */
  landed?: () => [number, number] | null;
}

export class TesuGame {
  readonly world: WorldDef;
  readonly collision: Collision;
  readonly camera = new Camera();
  readonly planes: PlaneRenderer;
  readonly store: TileStore;
  readonly atmos: Atmos;
  readonly sprites: SpriteRenderer;
  /** (engine 10-18) Her, her effects and the talisman at play density, reduced onto the frame when zoomed out. */
  readonly actors: ActorLayer;
  /** (engine 10-18) Her drawing at screen resolution at play zoom and closer (render/actors.ts). */
  readonly screen: ScreenActors;
  readonly titles: Titles;
  /** The opening's fog layers on the lens (opening/sky.ts). */
  readonly veils: Veils;
  /** (the fall loop) the deep sky the opening falls through, eased into the place's own sky under the deck */
  readonly fallSky: FallSky;
  readonly opening: Opening;
  readonly player: Zhusha;
  /** Her drawings (traced pixel art per slot) or the white box. */
  readonly zdraw: ZhushaDraw;
  /** The cast: white boxes at her drawn height until their 128 px art lands (cast/npcs.ts draws them, not the sprite renderer). */
  readonly npcs: NpcDraw;
  readonly vfx: Vfx;
  /** (lane C 10-19) World effects as pixel sprite animations (fx/fx.ts, lanes/engine/EFFECTS-CONTRACT.md): main.ts
   * loads them at start; play one with `game.fx.play(id, { x, y, facing })`. */
  fx: Fx = Fx.none();
  readonly feel: Feel;
  readonly flags = new Set<string>();
  /** The Prize Court's bouts (the board picks, the champion, the killing blow's download). */
  readonly court: Court;
  /** Things that break, with weight, and the support rule. */
  readonly props: Props;
  /** Ropeways (the Silk Line): two cars on a cable, and the ride she is on. */
  readonly rides: Rides;
  /** Effects, ambience beds and the adaptive score. */
  readonly sound = new Sound();
  /** Also told every score cue (tools). */
  onCue: (name: string) => void = () => {};
  /** A bout won: the note "it's in your downloads" (the page draws it). */
  onCelebrate: (prize: Prize) => void = () => {};
  /** Floating box-free canon NPC lore whisper projected to CSS viewport coordinates (main.ts renders in #stage). */
  onWhisper: ((w: { id: string; text: string; sx: number; sy: number; alpha: number } | null) => void) | null = null;
  private whisper: { id: string; text: string; x: number; y: number; alpha: number } | null = null;
  private spriteById = new Map<string, SpriteDef>();
  /** Non-NPC world sprites pre-bucketed once by PlaneId (plus reflection subset & cached boot bounds) to cut per-frame hot-loop overhead. */
  private spritesByPlane = new Map<PlaneId, SpriteDef[]>();
  private reflSpritesByPlane = new Map<PlaneId, SpriteDef[]>();
  private spriteBoundsByPlane = new Map<PlaneId, (readonly [number, number, number, number] | undefined)[]>();
  private reflBoundsByPlane = new Map<PlaneId, (readonly [number, number, number, number] | undefined)[]>();
  private mistsByPlane = new Map<PlaneId, WorldDef["mists"]>();
  private mistBandBuf: [MistBand] = [{ row: 0, half: 0, density: 0, drift: 0 }];
  private lastRiding: boolean | null = null;
  private lastInTransit: boolean | null = null;
  private whisperShown = false;
  /** Cached once per realTick() so simTick/updateWhisper/syncWhisperOverlay never re-query DOM classList 3x/frame. */
  private panelOpen = false;
  private nearAnchorBuf = { x: 0, y: 0 };
  private whisperQueryBuf: { x: number; y: number; vx: number; boutBusy: boolean; suppressed: boolean; nearUsable: { x: number; y: number } | null } = {
    x: 0, y: 0, vx: 0, boutBusy: false, suppressed: false, nearUsable: null,
  };
  private planeLooks = new Map<PlaneId, PlaneLook>();
  /** (loop r002) A plane's visible sprites drawn before its plate (`under`) and after it, refilled per draw (reused, no allocation). */
  private spUnder: SpriteDef[] = [];
  private spOver: SpriteDef[] = [];
  /**
   * (loop r002 + R40 G21 + R46 G27) Fills spUnder / spOver with a plane's viewport-culled world sprites (not the cast's),
   * split by `under`. Uses pre-filtered reflection buckets and lazily cached SpriteRenderer.bootBounds to avoid per-frame
   * string-keyed Map lookups across hundreds of animated world sprites.
   */
  private planeSprites(id: PlaneId, reflecting: boolean, cam?: CamState, mirror: number | null = null): void {
    const under = this.spUnder, over = this.spOver;
    under.length = 0;
    over.length = 0;
    const list = (reflecting ? this.reflSpritesByPlane : this.spritesByPlane).get(id);
    if (!list?.length) return;
    const boundsList = (reflecting ? this.reflBoundsByPlane : this.spriteBoundsByPlane).get(id)!;
    const rate = PLANES[id].rate;
    const xf = cam ? planeXfInto(cam, rate, this.xfSpritesBuf) : null;
    const bootBounds = SpriteRenderer.bootBounds;
    for (let i = 0; i < list.length; i++) {
      const sp = list[i]!;
      if (sp.hidden) continue;
      if (cam && xf) {
        let b = boundsList[i];
        if (b === undefined) {
          b = bootBounds.get(sp.id);
          if (b !== undefined) boundsList[i] = b;
        }
        if (!spriteInFrustum(sp, rate, xf, cam.W, cam.H, mirror, b)) continue;
      }
      (sp.under ? under : over).push(sp);
    }
  }
  readonly save: TesuSave;
  readonly motes = new Motes({ colours: [[1, 0.96, 0.84], [0.99, 0.92, 0.72], [0.97, 0.95, 0.86]], count: 36, drift: [7, -3], sway: 9, size: 1 });
  /** Warm drifting golden harbour lantern motes rising gently through Hoài Phố. */
  readonly lanternMotes = new Motes({ colours: [[1.0, 0.82, 0.36], [1.0, 0.64, 0.26], [1.0, 0.92, 0.58]], count: 24, drift: [4, -9], sway: 11, size: 2 }, [1]);
  /** Gentle warm golden-amber lantern reflection shimmer motes drifting softly across Hoài Phố's twilight canal harbor. */
  readonly canalMotes = new Motes({ colours: [[1.0, 0.80, 0.38], [0.98, 0.62, 0.34], [1.0, 0.94, 0.72]], count: 20, drift: [5.5, -1.8], sway: 6, size: 1.5 }, [1]);
  /** Lingering crimson & imperial-gold celebration motes shimmering across Prize Court after a bout victory. */
  readonly celebrationMotes = new Motes({ colours: [[1.0, 0.84, 0.34], [0.92, 0.24, 0.36], [1.0, 0.96, 0.78]], count: 32, drift: [6, -12], sway: 14, size: 2 }, [1]);
  /** Delicate warm candlelight & incense gold dust motes drifting inside the Hall of Works. */
  readonly hallMotes = new Motes({ colours: [[1.0, 0.86, 0.48], [0.98, 0.72, 0.34], [1.0, 0.95, 0.78]], count: 28, drift: [2.5, -5.5], sway: 7, size: 1.5 }, [1]);
  /** Soft sunlit courtyard dust & pollen motes drifting across the Ink Palace forecourt. */
  readonly palaceMotes = new Motes({ colours: [[1.0, 0.94, 0.74], [1.0, 0.86, 0.52], [0.98, 0.96, 0.88]], count: 24, drift: [5, -4], sway: 9, size: 1.5 }, [1]);
  /** Delicate warm golden-amber night-market lantern motes drifting over Yuemen's curved stone dome stalls. */
  readonly yuemenMotes = new Motes({ colours: [[1.0, 0.84, 0.42], [1.0, 0.66, 0.30], [0.98, 0.92, 0.68]], count: 26, drift: [3.5, -7.5], sway: 10, size: 1.5 }, [1]);
  /** Delicate sunlit cherry-blossom & cream-gold alpine breeze motes across Tsuji, East Pavilion & The Peak. */
  readonly alpineMotes = new Motes({ colours: [[0.98, 0.80, 0.85], [1.0, 0.94, 0.76], [0.99, 0.92, 0.94]], count: 26, drift: [7.5, -2.5], sway: 12, size: 1.5 }, [1]);
  /** Cool glacier-aqua & pearl mist droplets rising gently across Shiraito Chasm & Village. */
  readonly chasmMotes = new Motes({ colours: [[0.72, 0.94, 0.98], [0.92, 0.99, 1.0], [0.54, 0.84, 0.92]], count: 26, drift: [2.5, -8.5], sway: 9, size: 1.5 }, [1]);
  refl: Target;
  debug = false;
  manual = false;
  loading = true;
  time = 0;
  tick = 0;
  fps = 0;
  private acc = 0;
  private simAcc = 0;
  private last = 0;
  private fpsN = 0;
  private fpsT = 0;
  private input: Input;
  private inputProxy: Input;
  private frozen = 0;
  /** Ink-wash fade (0..1) for the void tug-back. */
  fade = 0;
  private cutFade = 0;
  /** After a tug-back, movement keys count only once they have been let go. */
  private waitRelease = false;
  private fadeCut = 0;
  private tug: { t: number; x: number; y: number } | null = null;
  private lastSafe: [number, number] = [0, 0];
  private fallFrom: number | null = null;
  cloudDrop = false;
  private cloudSpeed = 0;
  private levels = new Map<PlaneId, number[]>();
  private lastLevel = new Map<PlaneId, number>();
  /** (round 7) The frame size the last picture was drawn at; the first scene has been shown. */
  private drawnAt = "";
  private shown = false;
  /** Previous frame camera centre & per-frame camera velocity (world px/frame) for directional tile prefetch. */
  private prevCam: [number, number] | null = null;
  private camVel: [number, number] = [0, 0];
  /** Reused scratch camera for zero-allocation door-cut & falling landing-zone tile lookahead. */
  private scratchCam = new Camera();
  /** Reused per-frame plane-draw map + pooled TileQuad storage (eliminates ~200 tile-quad object allocations/frame). */
  private planeDraws = new Map<PlaneId, PlaneDraw>();
  private mainQuadPools = new Map<PlaneId, TileQuad[]>();
  private reflQuadPool: TileQuad[] = [];
  private reflQuadScratch: TileQuad[] = [];
  private reflPlaneDraw: PlaneDraw = { quads: [], look: { haze: [0, 0, 0], fade: 0, ink: INK_RGB, inkAmt: 0, grade: DEFAULT_GRADE }, complete: true, level: 1 };
  /** Reused per-frame actor/shadow/light scratch buffers (zero GC churn on 60–180 Hz hot loop). */
  private visFeetBuf: { id: string; x: number; y: number; halfW: number }[] = [];
  /** The contact shadows' rows this frame, for the renderer's true multiply (pooled: [x, y, w, h, mul]). */
  private shadeBuf: [number, number, number, number, number][] = [];
  private shadeN = 0;
  private actLightsBuf: PointLight[] = [];
  private zoneLightPool: PointLight[] = [];
  /** Reused per-frame transform, water, mist & presenter buffers (zero GC churn on 60–180 Hz hot loop). */
  private xfPlayBuf: PlaneXf = { s: 1, g: 1, offX: 0, offY: 0 };
  private xfScratch: PlaneXf = { s: 1, g: 1, offX: 0, offY: 0 };
  private focusBuf: [number, number] = [0, 0];
  private mistSpanBuf: [number, number] = [0, 0];
  private presentFadeBuf: [number, number, number, number] = [0.106, 0.098, 0.133, 0];
  private waterRowsBuf: [number, number] = [0, 0];
  private waterExtBuf: [number, number, number, number] = [0, 0, 0, 0];
  private waterDepthBuf: [number, number] = [0, 0];
  private waterFeetBuf: [number, number] = [0, 0];
  private waterSunBuf: [number, number, number, number] = [0, 0, 0, 0];
  private actorViewBuf = { cx: 0, cy: 0 };
  private actorHerBuf: [number, number] = [0, 0];
  private actorAnchorBuf: [number, number] = [0, 0];
  private actorFocusBuf: [number, number] = [0, 0];
  private actorLayerFocusBuf: [number, number] = [0, 0];
  private actorScaledXfBuf = { s: 1, offX: 0, offY: 0 };
  private screenCamBuf: CamState = { cx: 0, cy: 0, zoom: 1, anchor: 0.5, horizon: 0.5, W: 1, H: 1 };
  private xfPassBuf: PlaneXf = { s: 1, g: 1, offX: 0, offY: 0 };
  private xfQuadsBuf: PlaneXf = { s: 1, g: 1, offX: 0, offY: 0 };
  private xfSpritesBuf: PlaneXf = { s: 1, g: 1, offX: 0, offY: 0 };
  private skyGlowBuf: SkyGlow = { radius: 0, strength: 0, colour: [1, 1, 1], cell: 1 };
  private fogDrawBuf: FogDraw = { wl: 0, g: 1, offX: 0, drift: 0, density: 0, height: 0, apron: 0, roll: 0.6, size: 260, foot: 0, cell: 1, colour: [1, 1, 1], mirrored: false };
  private waterDrawBuf: WaterDraw = {
    hz: 0, eye: 0, wy: 0, z: 1, cx: 0, lens: 1, focus: [0, 0], ext: [0, 0, 0, 0], depth: [0, 0], rows: [0, 0],
    time: 0, deep: [0, 0, 0], body: [0, 0, 0], shallow: [0, 0, 0], haze: [0, 0, 0], glint: [1, 1, 1], still: 1,
  };
  private prevCourtState = "idle";
  private npcPlayerBuf = { x: 0, y: 0, boutBusy: false, reducedMotion: false };
  private drawViewBuf: { s: number; focus: [number, number]; mirror: number | null } = { s: 1, focus: [0, 0], mirror: null };
  private fxOwnerBuf = { x: 0, y: 0, facing: 1 as 1 | -1 };
  private fxGroundBuf: {
    dip: number; ids: string[]; follow: string[]; drape: string[]; erode: string[]; erodeSpan: number; erodeH: number;
    fine: string[]; at: (x: number, y: number) => number | null; blocked: (x0: number, x1: number, floor: number, dir: number) => boolean; H: number;
  } | null = null;
  /** Cached Yuemen Flume polyline for 1:1 pixel-art rushing water ribbon & wake rendering. */
  private flumePts: readonly number[] | null = null;
  /** Instantaneous rider velocity `[vx, vy]` (world px/tick) during active rides for spray wake alignment. */
  private rideVel: [number, number] = [0, 0];
  /** Anchored top-center pixel-art Boss HP bar & ROUND START / FIGHT! HUD (created lazily on first bout). */
  private courtHud: CourtHud | null = null;
  /** Standalone /tesu/ crisp pixel-art cold-load progress indicator (never shown when embedded on / or ?manual). */
  private coldLoader: ColdLoader | null = null;
  private coldLoaderSyncBuf = { visible: false, progress: 0, ready: false, stage: null as HTMLElement | null };

  constructor(readonly r: WorldRenderer, input: Input, assets: ZhushaAssets, opts: TesuOpts) {
    // (engine, perf) adopted at boot (main.ts): the bake's, a worker's, or built there when neither
    this.world = currentWorld();
    this.flumePts = this.world.rides.find((rd) => rd.id === "flume")?.pts ?? null;
    this.collision = new Collision(this.world.walks, this.world.walls);
    this.collision.minX = 0;
    this.collision.maxX = this.world.w;
    const gl = r.gl;
    const maxLayers = Math.min(gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS) as number, 768);
    this.planes = new PlaneRenderer(gl, maxLayers);
    this.store = new TileStore(this.planes, { sync: opts.sync, pool: opts.pool });
    this.atmos = new Atmos(gl, r.emptyVao);
    this.sprites = new SpriteRenderer(gl, r.emptyVao);
    this.actors = new ActorLayer(gl, r.emptyVao);
    this.screen = new ScreenActors(gl, r.emptyVao);
    // (round 7, performance) painted sprites' frames are painted by the plate workers (not for
    // deterministic captures: ?manual paints them on the page, as it paints the plates)
    if (!opts.manual) this.sprites.async = (job, done) => this.store.paintSprite(job, done);
    this.titles = new Titles(gl, r.emptyVao);
    this.veils = new Veils(gl, r.emptyVao);
    this.fallSky = new FallSky(gl, r.emptyVao);
    this.opening = new Opening({
      herX: () => this.player.body.x,
      moveTo: (x, jump) => this.driveTo(x, jump),
      pose: (kind, tick) => this.posePlayer(kind, tick),
      touchedSince: (t) => this.touchedSince(t),
      inputTick: () => this.input.tick,
      release: (vx) => {
        this.player.body.vx = vx;
        this.frozen = 0;
      },
      // TESU's moment: the palace's gate is pinned at 0.8 of the width, so the title keeps to
      // the sky between, at most 56% of the frame wide (on narrow screens it shrinks instead)
      title: (text, hold, out, after, maxFrac) => {
        this.titles.show(text, true, false, after, maxFrac, { hold, out, fadeIn: this.feel.reducedMotion ? 0.08 : 0 });
        this.setFlag("title:tesu");
      },
      titleAt: (t) => this.titles.setTime(true, t),
      sfx: (id, at) => this.sound.sfx(id, 1, at),
      sfxCancel: () => this.sound.cancelAhead(),
      bed: (k, secs) => this.sound.bedLevel(k, secs),
      framing: (x) => this.trackFraming(x, false),
      frameW: () => this.r.iw,
      frameH: () => this.r.ih,
      cut: () => {
        if (this.opening.T >= BEATS.camera.widest.from && this.opening.T < BEATS.camera.easeIn.from) return;
        this.cutFade = 1;
      },
      cine: (on) => { document.documentElement.classList.toggle("cine", on); },
    });
    this.refl = makeTarget(gl, r.iw, r.ih, false);
    r.onFrame = () => {
      gl.deleteFramebuffer(this.refl.fbo);
      gl.deleteTexture(this.refl.color.tex);
      this.refl = makeTarget(gl, r.iw, r.ih, false);
      this.openingGpuSize = "";
      this.openingGpuStep = 0;
    };
    for (const id of PLANE_IDS) this.levels.set(id, planeLevels(PLANES[id].rate));
    this.input = input;
    this.manual = opts.manual;
    this.landed = opts.landed ?? null;
    this.vfx = new Vfx(assets.vfx);
    const cam = this.camera;
    const labCam = {
      shake: (a: number, d: number) => cam.shake(a, d),
      zoom: (s: number) => cam.zoomPunch(s),
      reducedMotion: false,
    } as unknown as LabCamera;
    this.feel = new Feel(labCam, assets.feel);
    cam.reducedMotion = this.feel.reducedMotion;
    this.titles.reducedMotion = this.feel.reducedMotion;
    this.opening.reducedMotion = this.feel.reducedMotion;
    SpriteRenderer.driftScale = this.feel.reducedMotion ? 0.25 : 1;
    // frozen controls read nothing; "down" only means drop-through on one-way ground
    this.inputProxy = new Proxy(input, {
      get: (t, k, rcv) => {
        // (down: drop-through on one-way ground, a fast fall in the air)
        if (k === "isDown") return (a: Action) => (this.frozen > 0 ? false : a === "down" ? t.isDown(a) && (!this.player.body.grounded || this.collision.onOneWay(this.player.body)) : t.isDown(a));
        if (k === "axis") return () => {
          if (this.frozen > 0) return 0;
          if (this.waitRelease) {
            if (t.isDown("left") || t.isDown("right")) return 0;
            this.waitRelease = false;
          }
          return t.axis();
        };
        if (k === "pressTick") return (a: Action) => (this.frozen > 0 || (a === "ult" && this.court?.ultLocked) ? undefined : t.pressTick(a));
        const v = Reflect.get(t, k, rcv);
        return typeof v === "function" ? v.bind(t) : v;
      },
    });
    // foes: what m1_3 locks onto (the court's champion while a bout is on; read when she lunges)
    this.player = new Zhusha({ vfx: this.vfx, feel: this.feel, camera: this.camera, foes: () => this.court?.foes() ?? [] }, [0, 0]);
    this.zdraw = new ZhushaDraw(assets.anims);
    this.zdraw.bind(this.player);
    // (lane E 10-20) her drawing goes behind the ground's front edge: it asks the world where the ground is under her
    this.zdraw.groundAt = (x, y) => this.collision.groundBelow(x, y)?.y ?? null;
    this.npcs = new NpcDraw(assets.cast, this.world.sprites);
    this.vfx.groundAt = (x, y) => this.collision.groundAt(x, y);
    this.save = loadSave();
    for (const f of this.save.flags) if (!TRANSIENT.has(f)) this.flags.add(f);
    for (const id of PLANE_IDS) {
      this.spritesByPlane.set(id, []);
      this.reflSpritesByPlane.set(id, []);
      this.spriteBoundsByPlane.set(id, []);
      this.reflBoundsByPlane.set(id, []);
      this.mistsByPlane.set(id, []);
    }
    for (const m of this.world.mists) this.mistsByPlane.get(m.after)?.push(m);
    for (const s of this.world.sprites) {
      this.spriteById.set(s.id, s);
      if (!this.npcs.has(s)) {
        this.spritesByPlane.get(s.plane)!.push(s);
        this.spriteBoundsByPlane.get(s.plane)!.push(undefined);
        if (s.reflect !== false) {
          this.reflSpritesByPlane.get(s.plane)!.push(s);
          this.reflBoundsByPlane.get(s.plane)!.push(undefined);
        }
      }
    }
    this.gatedSprites = this.world.sprites.filter((s) => s.when || s.unless);
    const feelRef = this.feel;
    const courtFeel = {
      get reducedMotion(): boolean { return feelRef.reducedMotion; },
      sound: (id: string, volume?: number): void => {
        feelRef.sound(id, volume);
        if (this.court.busy && id === "lion-land") {
          const ch = this.spriteById.get("champion");
          if (ch) lionImpactFlourish("slam", { x: ch.x, y: ch.y, facing: ch.flip ? 1 : -1 }, this.vfx, { reducedMotion: feelRef.reducedMotion });
        } else if (this.court.busy && id === "lion-windup") {
          const ch = this.spriteById.get("champion");
          if (ch) lionImpactFlourish("telegraph", { x: ch.x, y: ch.y, facing: ch.flip ? 1 : -1 }, this.vfx, { reducedMotion: feelRef.reducedMotion });
        }
      },
      freeze: (ticks: number): void => feelRef.freeze(ticks),
      impactFrame: (kind: "invert" | "mono", ticks: number): void => feelRef.impactFrame(kind, ticks),
    };
    this.court = new Court({
      player: this.player, vfx: this.vfx, feel: courtFeel, camera: this.camera,
      sprite: (id) => {
        const s = this.spriteById.get(id);
        if (!s) throw new Error(`no sprite ${id}`);
        return s;
      },
      setFlag: (f, on) => this.setFlag(f, on),
      freeze: (n) => { this.frozen = Math.max(this.frozen, n); },
      cue: (n) => this.cue(n),
      celebrate: (p) => this.onCelebrate(p),
    });
    // sounds by id (props, the court, the world) wait for the tick's end; her cues (move, phase, tier) claim theirs and
    // play her mapped sound and voice (sound.ts heard / herCue / flush)
    this.feel.onSound = (id, v) => this.sound.heard(id, v);
    this.player.onCue = (c) => this.sound.herCue(c);
    // R plays the FX loop's effects when they are in (zhusha/ult.ts; its stand-ins draw until then)
    this.player.r.fx = { has: (id) => this.fx.clock.has(id), play: (id, o) => this.fx.play(id, o), extent: (p, ahead) => this.fx.extent(p, ART_PX, ahead) };
    // (lane E 10-20) her moves play FX v2's built effects through the same door
    this.player.fx = { ...this.player.r.fx, playFrom: (id, o, from, rate) => this.fx.playFrom(id, o, from, rate) };
    this.props = new Props({
      player: this.player, vfx: this.vfx, feel: this.feel, camera: this.camera,
      ground: (x, y) => this.collision.groundBelow(x, y)?.y ?? null,
      addSprite: (s) => {
        this.world.sprites.push(s);
        this.spriteById.set(s.id, s);
        if (!this.npcs.has(s)) {
          this.spritesByPlane.get(s.plane)?.push(s);
          this.spriteBoundsByPlane.get(s.plane)?.push(undefined);
          if (s.reflect !== false) {
            this.reflSpritesByPlane.get(s.plane)?.push(s);
            this.reflBoundsByPlane.get(s.plane)?.push(undefined);
          }
        }
      },
      removeSprite: (id) => {
        const i = this.world.sprites.findIndex((s) => s.id === id);
        if (i >= 0) {
          const sp = this.world.sprites[i]!;
          this.world.sprites.splice(i, 1);
          const pl = this.spritesByPlane.get(sp.plane);
          if (pl) {
            const j = pl.indexOf(sp);
            if (j >= 0) {
              pl.splice(j, 1);
              this.spriteBoundsByPlane.get(sp.plane)?.splice(j, 1);
            }
          }
          const rl = this.reflSpritesByPlane.get(sp.plane);
          if (rl) {
            const k = rl.indexOf(sp);
            if (k >= 0) {
              rl.splice(k, 1);
              this.reflBoundsByPlane.get(sp.plane)?.splice(k, 1);
            }
          }
        }
        this.spriteById.delete(id);
      },
      setFlag: (f, on) => this.setFlag(f, on),
      hasFlag: (f) => this.flags.has(f),
      usables: () => this.world.usables,
      bottom: this.world.h + 4 * H,
    }, this.world.props, (id) => this.spriteById.get(id)!);
    this.rides = new Rides(this.world.rides, { sprite: (id) => this.spriteById.get(id) });
    const catchS = this.world.spawns.find((s) => s.id === "catch")!;
    const resume = opts.link ? null : resumePlace(this.save, Date.now(), catchS.x, isReload());
    if (resume) this.spawnAt({ id: "resume", x: resume.x, y: resume.y, facing: resume.facing });
    else this.spawnAt(this.world.spawns.find((s) => s.id === opts.start) ?? catchS);
    this.startedBy = resume ? "resume" : opts.link ? "link" : "fresh";
    if (opts.hold || (this.startedBy === "fresh" && !opts.noOpening)) {
      // the world waits for the press (PLAY or "continue" on the homepage, "continue" on /tesu/ itself):
      // Kagami held at the postcard, bare-hatted, controls held
      this.holding = true;
      this.awaitingPress = !opts.hold;
      this.frozen = 1e9;
      this.sound.locked = true;
      this.camera.snap(this.player.body.x, this.player.body.y, this.framing(), 1);
    }
    if (!opts.hold && !opts.manual && typeof document !== "undefined") {
      const stage = document.getElementById("stage");
      if (stage) {
        void import("./panels/panels.ts").then((m) => m.ensurePixelFont());
        this.coldLoader = new ColdLoader(stage);
        this.coldLoaderSyncBuf.stage = stage;
        this.syncColdLoader();
      }
    }
  }

  readonly startedBy: "fresh" | "resume" | "link" = "fresh";
  /** /tesu/ on its own, fresh: the page shows "continue" and the press starts the opening (main.ts). */
  awaitingPress = false;
  /** The ofuda (the loader lane's PaperOfuda, her sprite's paper): falling in the opening, then on her hat (the white box's). */
  readonly paper = new WorldPaper(ART_PX);
  private paperPose: PaperPose | null = null;
  /** The falling paper's pose as drawn now (held on the clip's cadence, shownPaper). */
  private paperHeld: { beat: number; pose: PaperPose; mid: [number, number] } | null = null;
  private paperX = 0;
  /** Her drawings are in (the opening set waits for them; they load before the world starts). */
  closeReady = true;

  /** Sets a progress flag (kept on this device). */
  setFlag(f: string, on = true): void {
    if (on === this.flags.has(f)) return;
    if (on) this.flagSince.set(f, this.tick);
    if (on) this.flags.add(f);
    else this.flags.delete(f);
    if (TRANSIENT.has(f)) return;
    this.save.flags = [...this.flags].filter((x) => !TRANSIENT.has(x));
    writeSave(this.save);
  }

  /** A score cue (the opening, the court). */
  private cue(name: string): void {
    this.sound.cue(name);
    this.onCue(name);
  }

  /**
   * The score: the opening plays Track 1 (the page's conductor owns it), then each place's main theme; beds follow the
   * place; her footsteps land on the drawings where a foot meets the ground (sound.ts STEP_FRAMES).
   */
  private scoreTick(): void {
    const b = this.player.body;
    // the place's main theme (region-music.ts): none while the press waits or the opening's cinema runs; when a
    // theme starts it takes Track 1 down with it (the conductor's handOver, through the link the game kept)
    const themes = this.sound.regions;
    const was = themes.sounding;
    themes.update(placeAt(this.world.places, b.x, b.y, INTERIOR_Y), this.holding || this.opening.active);
    if (themes.sounding && !was) this.openingLink?.handOver?.(THEME_FADE);
    this.sound.flush();
    const shown = this.zdraw.shown(this.player);
    this.sound.footstep(shown?.slot.id ?? null, shown?.index ?? 0, b.grounded && !this.rides.active, this.collision.lastSurface);
    // her voice follows her state, the space she is in (its reverb) and her place on screen (its pan)
    const inside = b.y >= INTERIOR_Y;
    const cam = this.camera.state();
    const p = this.player;
    this.sound.follow({ state: p.state, phase: p.ultPhase, ult: p.ultForm }, spaceFor(themes.playing, inside), ((b.x - cam.cx) * planeXf(cam, 1).s) / Math.max(1, cam.W / 2));
    if (this.tick % 30 !== 0) return;
    if (this.opening.active && this.opening.T < 2.5) return;
    this.sound.setBed(inside ? "hall" : b.x < 109 * H ? "lake" : "heights");
  }

  private notePlace(): void {
    const b = this.player.body;
    // (a reload before the opening hands back replays it from its start: no place is noted in it)
    if (!b.grounded || this.tug || this.rides.active || this.holding || this.opening.active) return;
    this.save.place = { x: Math.round(b.x), y: Math.round(b.y), facing: this.player.facing as 1 | -1, at: Date.now() };
    writeSave(this.save);
  }

  private syncRidingHud(): void {
    if (typeof document === "undefined") return;
    const riding = !!this.rides.active;
    const inTransit = !!(this.rides.active || this.cloudDrop || this.cut || this.tug);
    if (riding === this.lastRiding && inTransit === this.lastInTransit) return;
    const root = document.documentElement;
    if (riding !== this.lastRiding) {
      root.classList.toggle("riding", riding);
      this.lastRiding = riding;
    }
    if (inTransit !== this.lastInTransit) {
      root.classList.toggle("in-transit", inTransit);
      this.lastInTransit = inTransit;
    }
  }

  spawnAt(s: Spawn, keepCut = false, skipPrefetch = false): void {
    const b = this.player.body;
    if (this.rides.active) {
      this.flags.delete(`ride:${this.rides.active.def.id}`);
      this.rides.active = null;
    }
    this.cloudDrop = false;
    this.tug = null;
    if (!keepCut) {
      this.cut = null;
      this.fadeCut = 0;
    }
    this.syncRidingHud();
    b.x = s.x;
    b.y = s.y;
    b.vx = b.vy = 0;
    b.grounded = false;
    this.player.facing = s.facing;
    this.player.checkpoint = [s.x, s.y];
    this.collision.move(b, 0, 1);
    this.player.snapSlope(this.collision);
    this.lastSafe = [b.x, b.y];
    this.vista = null;
    this.whisper = null;
    this.whisperShown = false;
    this.onWhisper?.(null);
    if (!this.opening.active) this.titles.clear();
    else this.titles.clearPlace();
    this.camera.W = this.r.iw;
    this.camera.H = this.r.ih;
    this.camera.snap(b.x, b.y, this.framing(), s.facing);
    this.prevCam = [this.camera.cx, this.camera.cy];
    this.camVel = [0, 0];
    // Post-boot warps/spawns/doors: immediately queue & dispatch visible tiles before the next RAF.
    // Skip during opening startup (play() -> spawnAt -> opening.start) so click-to-Ofuda never fires
    // redundant ground-level tile prefetches & 24-tile GPU uploads before the sky camera is even set.
    if (this.shown && !this.holding && !skipPrefetch && !this.opening.active) {
      const cam = this.camera.state();
      this.warmJettyWalkwaySprites(cam);
      this.prefetchCam(cam, true, 0);
    }
  }

  /** Round 80 (W-HUNT-80-03): Short post-teleport tile upload burst so `place()` / door warps fill `mid`/`far` horizon tiles on frame 1 (0 `tx=-3` seam!). */
  private warpBurst = 0;

  /** Puts her at world x (y = the ground there) and settles the camera. */
  place(x: number, y?: number): void {
    // Round 83 (W-HUNT-83-01): Sustained post-teleport burst (clears early once allComplete) so 100% of visible
    // direct tiles (incl. left-edge `tx=-3` `mid`/`back`/`near`) land well inside 350ms before reflection fills compete.
    this.warpBurst = 56;
    this.store.dropStaleQueue();
    const g = this.collision.groundBelow(x, y ?? -1e9);
    this.spawnAt({ id: "place", x, y: y ?? g?.y ?? 0, facing: this.player.facing as 1 | -1 });
  }

  /** A held entrance shot (indoors grand): zoom and where it frames, seconds left. */
  vista: { zoom: number; x: number; y: number; anchor: number; t: number; pin?: { x: number; at: number } } | null = null;
  /** Doors, services and things to inspect within reach (nearest first). */
  near: Usable | null = null;
  /** A scene cut in progress (through a door). */
  private cut: { t: number; to: Spawn; title?: string; hold?: number } | null = null;
  /** What happens when she uses something (panels live in the page, not here). */
  onUse: (u: Usable) => void = () => {};
  /** Places already entered this visit (place names show once each). */
  private entered = new Set<string>();

  /** Debug and tools: force a framing (zoom, anchor, horizon), or null to follow the tracks. */
  framingOverride: Partial<ReturnType<typeof framingAt>> | null = null;

  /** The world's tracks at x, with the opening's reveal track on or off (the opening's camera reads them). */
  private trackFraming(x: number, opening: boolean, y = this.groundY(x)): ReturnType<typeof framingAt> {
    const has = (fl: string): boolean => (fl === "opening" ? opening : this.flags.has(fl));
    return framingAt(this.world.tracks, x, has, y);
  }

  /** The ground's y under x near her (the jetty, the shore road, the terrace). */
  private groundY(x: number): number {
    const b = this.player.body;
    return this.collision.groundBelow(x, b.y - 2 * H)?.y ?? b.y;
  }

  private framing(): ReturnType<typeof framingAt> {
    const has = (fl: string): boolean => (fl === "opening" ? this.opening.active : this.flags.has(fl));
    let f = framingAt(this.world.tracks, this.player.body.x, has, this.player.body.y);
    // an entrance shot: a held vista on first entry, ended early by moving
    if (this.vista) f = { ...f, zoom: this.vista.zoom, fixX: this.vista.pin ? null : this.vista.x, fixY: this.vista.y, anchor: this.vista.anchor, pin: this.vista.pin ?? null, bounds: null };
    // outdoors the frame never shows past the world's ends (the widest frames on ultra-wide screens)
    if (!f.bounds && this.player.body.y < INTERIOR_Y) f = { ...f, bounds: [0, this.world.w] };
    // the world window waiting for the press: the opening's first frame, high in the sky over Kagami (behind
    // the website's "dex"), where the fall starts
    if (this.holding && this.holdView.way === "bottom") {
      // (way 4) the website's jetty window shows the live world: way 4's first frame, her standing at the frame
      // point the window puts her (shares of this frame: the page lays the frame over the whole screen, clipped)
      const W = this.r.iw, Hf = this.r.ih, v = this.holdView;
      const s0 = keysAt(BEATS.camera.bottom.from, this.player.body.x, W, Hf, "bottom");
      // her size as the page's jetty drew her (css px per art px), else way 4's own first zoom
      const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
      const zoom = v.artCss > 0 ? (v.artCss * dpr) / ((this.r.presenter.rect.scale || 1) * ART_PX) : s0.zoom;
      f = { ...f, zoom, anchor: v.fy, horizon: s0.horizon + (v.fy - s0.anchor), lead: 0, fixX: this.player.body.x - ((v.fx - 0.5) * W) / zoom, fixY: null, pin: null, bounds: null };
    } else if (this.holding) {
      const s0 = keysAt(0, this.player.body.x, this.r.iw, this.r.ih);
      f = { ...f, zoom: s0.zoom, anchor: s0.anchor, horizon: s0.horizon, lead: 0, fixX: s0.cx, fixY: null, pin: null, bounds: null };
    }
    // R's climb: the frame pulls out to hold the whole rise and dive
    if (this.player.camZoom !== null) f = { ...f, zoom: Math.min(f.zoom, this.player.camZoom) };
    // the Q's pull-out holds the exploded area in frame (zhusha/controller.ts camAt)
    if (this.player.camAt !== null) f = { ...f, fixX: this.player.camAt, pin: null };
    return this.framingOverride ? { ...f, ...this.framingOverride } : f;
  }

  // --- time ---------------------------------------------------------------

  /** The world window is covered by the website: no ticks, no drawing, sound faded down. */
  away = false;
  /** Player-toggled audio mute (M key or top-right speaker pill). */
  muted = false;
  /** Optional master mute GainNode gating Opening Track 1 (standalonePress or embedded Conductor track). */
  private openingGain: GainNode | null = null;
  /** Waiting for PLAY in the page column (controls held, Kagami still). */
  holding = false;
  /**
   * What the held world shows: the black slab over the sky (the top of the page, ways 1-3), or (way 4) the jetty's
   * window: way 4's first frame, her bare-hatted at the catch, at frame point (fx, fy) (shares).
   */
  holdView: { way: "top" | "bottom"; fx: number; fy: number; artCss: number } = { way: "top", fx: 0.5, fy: 0.8, artCss: 0 };
  setHold(way: "top" | "bottom", fx = 0.5, fy = 0.8, artCss = 0): void {
    const v = this.holdView;
    if (way === v.way && fx === v.fx && fy === v.fy && artCss === v.artCss) return;
    const snap = way !== v.way;
    this.holdView = { way, fx, fy, artCss };
    if (!this.holding) return;
    // (the jetty's window shows the world as a picture: no touch controls over it)
    if (typeof document !== "undefined") document.documentElement.classList.toggle("cine", way === "bottom");
    if (way === "bottom") {
      // she waits where way 4's catch happens (the opening's catch spot), so the press never moves her out of the
      // window's frame
      if (snap) this.place(BEATS.her.catchXH * H);
      this.posePlayer("clip", 0);
    } else this.player.posed("still");
    // a change of place is a cut (no one sees it: the window it shows in is changing too); a move of the window, a follow
    if (snap) this.camera.snap(this.player.body.x, this.player.body.y, this.framing(), 1);
  }

  /** She is in the player's hands: no press awaited, the opening handed her back (or never ran: a ?at= start). */
  get playable(): boolean {
    return !this.holding && !this.awaitingPress && (this.opening.state === "off" || this.opening.state === "done");
  }
  /** The opening's link, kept after the opening lets go of it (Track 1 can still sound: the theme fades it). */
  private openingLink: OpeningLink | null = null;
  private scrollResumeAt = 0;
  private warmProgAt = -Infinity;
  private warmProgVal = 0;

  private parentScrolling(): boolean {
    try {
      return window.parent !== window && !!window.parent?.document?.documentElement?.hasAttribute("data-moving");
    } catch {
      return false;
    }
  }

  /** True while the parent page is actively scrolling (when away or holding before play) or within 250ms settle. */
  private isScrollPaused(now = performance.now()): boolean {
    if (!this.away && !this.holding) {
      if (this.store.paused) this.store.setPaused(false);
      return false;
    }
    if (this.parentScrolling()) {
      this.scrollResumeAt = now + 250;
      this.store.setPaused(true);
      return true;
    }
    if (now < this.scrollResumeAt) {
      this.store.setPaused(true);
      return true;
    }
    if (this.store.paused) this.store.setPaused(false);
    return false;
  }

  setAway(away: boolean): void {
    if (away === this.away) return;
    this.away = away;
    this.sound.setVisible(away ? 0 : 1);
    if (!away) {
      this.scrollResumeAt = 0;
      this.store.setPaused(false);
    }
  }

  /** Attaches the GainNode gating Track 1 during standalone Opening playback and syncs current mute state. */
  attachOpeningGain(gain: GainNode | null): void {
    this.openingGain = gain;
    this.syncOpeningMute(true);
  }

  private syncOpeningMute(instant = false): void {
    const node = this.openingGain;
    if (!node) return;
    const g = node.gain;
    const target = this.muted ? 0 : 1;
    const ctx = node.context;
    if (ctx && typeof g.cancelScheduledValues === "function") {
      const now = ctx.currentTime;
      g.cancelScheduledValues(now);
      if (instant) {
        g.setValueAtTime(target, now);
      } else {
        g.setValueAtTime(g.value, now);
        g.linearRampToValueAtTime(target, now + 0.015);
      }
    } else {
      g.value = target;
    }
  }

  setMuted(muted: boolean): void {
    if (muted === this.muted) return;
    this.muted = muted;
    this.sound.setMuted(muted);
    this.syncOpeningMute(false);
  }

  /**
   * The press (PLAY or "continue"): the opening starts on the link's clock (the page's conductor: Track 1 as
   * heard). Without one (tools) it runs silent on the world's own simulated time.
   */
  play(link?: OpeningLink, way: "continue" | "corner" | "top" | "bottom" = "continue"): void {
    if (!this.holding) return;
    this.holding = false;
    this.awaitingPress = false;
    this.frozen = 0;
    this.sound.locked = false;
    this.sound.setMuted(this.muted);
    // Route embedded Conductor's Track 1 through a muteable GainNode before t0 (+50 ms) when not already wrapped by standalonePress.
    const linkTrack = (link as { track?: { out?: GainNode } } | undefined)?.track;
    if (!this.openingGain && link?.ctx && linkTrack?.out && typeof linkTrack.out.disconnect === "function" && typeof link.ctx.createGain === "function") {
      try {
        const g = link.ctx.createGain();
        g.gain.setValueAtTime(this.muted ? 0 : 1, link.ctx.currentTime);
        linkTrack.out.disconnect();
        linkTrack.out.connect(g);
        g.connect(link.ctx.destination);
        this.openingGain = g;
      } catch { /* mocked audio context */ }
    } else {
      this.syncOpeningMute(true);
    }
    if (link?.ctx) this.sound.start(link.ctx, (url) => link.decoded?.(url) ?? null);
    this.openingLink = link ?? null;
    // (way 4) from the jetty's window: the camera eases from that held frame into way 4's own keys
    const st = this.camera.state(), fromWindow = this.holdView.way === "bottom";
    // (reduced motion: no ease, its held frames cut)
    this.heldShot = this.holdView.way === "bottom" && (link?.way ?? way) === "bottom" && !this.feel.reducedMotion ? { zoom: st.zoom, anchor: st.anchor, horizon: st.horizon, cx: st.cx } : null;
    this.holdView = { ...this.holdView, way: "top" };
    // (rev 5) the website's ofuda at the press: the world takes it over where it hangs, at its size and pose
    this.paperFrom = link?.paperFrom ?? null;
    this.pageK = this.paperFrom?.k ?? null;
    this.paperShown = false;
    this.paperFrameRect = null;
    // Finish any uncompleted opening GPU warmup steps only if Continue was clicked before calm prewarm completed.
    if (this.openingGpuStep < 3) this.warmOpeningGpu(true);
    // (from the jetty's window she already stands at the catch, in its frame: moving her would cut the camera)
    if (!fromWindow) this.spawnAt(this.world.spawns.find((s) => s.id === "catch")!, false, true);
    this.opening.start(link ?? new SilentLink(() => this.time, this.feel.reducedMotion, way));
    // (from the jetty's window: its own frame, held; the camera eases from it in realTick)
    const shot = this.heldShot ?? this.opening.camera(this.player.body.x);
    if (shot) this.camera.set(shot, this.player.body.x, this.player.body.y);
  }

  // --- the opening drives her (opening.ts): visual and timing only, on the ground the world already has

  /** Along the ground to x; far (a skip) or not yet on the ground: put down there. */
  private driveTo(x: number, jump: boolean): void {
    const b = this.player.body;
    const dx = x - b.x;
    if (jump || Math.abs(dx) > H) {
      this.place(x);
      this.player.facing = 1;
      return;
    }
    if (!b.grounded) this.collision.move(b, 0, 2);
    if (Math.abs(dx) > 1e-4) this.collision.move(b, dx, 0);
    if (!b.grounded) {
      const g = this.collision.groundBelow(b.x, b.y - PHYSICS.stepUp * H);
      if (g && g.y - b.y < 2 * H) this.collision.move(b, 0, g.y - b.y + 0.5);
    }
    b.vx = 0;
    b.vy = 0;
    this.player.facing = 1;
  }

  /** The catch's drawing at its clip tick, her idle held as a still, her walk, or her run playing (opening.ts moves her). */
  private posePlayer(kind: "clip" | "still" | "walk" | "run", tick = 0): void {
    if (kind !== "clip") {
      this.player.posed(kind);
      return;
    }
    // the catch (opening_ofuda): the opening sets the clip's tick from the music; it holds still between
    this.player.posed("still");
    this.player.anim = { role: BEATS.her.clip.slot, t: tick, hitAt: null, hidden: false, flame: 0, dist: 0 };
  }

  /** A movement or action input since input tick t (held now, or pressed after it). */
  private touchedSince(t: number): boolean {
    const acts = ["left", "right", "up", "down", "jump", "m1", "m2", "skill", "ult"] as const;
    return acts.some((a) => this.input.isDown(a) || (this.input.pressTick(a) ?? -Infinity) > t);
  }

  frame(now: number): void {
    // covered or out of view: nothing runs, except the drawing that streams in the first plates
    // (so a world loaded behind the website is ready when she scrolls up to it)
    if (this.away && !this.loading) {
      this.last = now;
      // Pause background plate/sprite warming while the user is actively scrolling the website; resume ~200ms after idle.
      if (!this.isScrollPaused(now) && this.warming) this.warmPump();
      return;
    }
    const dt = Math.min(100, this.last ? now - this.last : 16.7);
    this.last = now;
    this.fpsN++;
    this.fpsT += dt;
    if (this.fpsT >= 500) {
      this.fps = (this.fpsN * 1000) / this.fpsT;
      this.fpsN = 0;
      this.fpsT = 0;
    }
    if (!this.manual) {
      this.acc += dt;
      let n = 0;
      while (this.acc >= 1000 / 60 && n < 6) {
        this.realTick();
        this.acc -= 1000 / 60;
        n++;
      }
      if (n >= 6) this.acc = 0;
      // (round 7, performance) everything that moves moves on ticks, so a frame in which no tick ran
      // would draw the picture already on screen again: on a 120-240 Hz screen that is two frames in
      // three (Dex's runs at 180 Hz). They are not drawn (the canvas keeps its picture) unless the
      // frame changed size; the plates keep streaming, and a tile or sprite frame that lands between
      // ticks shows with the next one (at most 1/60 s later). (Once the first scene is in: the world
      // reports itself loading again for a moment whenever a giant's frame set at a new zoom streams in.)
      const size = `${this.r.iw}x${this.r.ih}`;
      if (n === 0 && this.shown && size === this.drawnAt) {
        if (!this.isScrollPaused(now)) {
          const cap = this.loading ? 16 : (this.holding && this.warming ? 12 : 4);
          this.store.pump(this.holding && this.warming ? 8 : 6, cap);
        }
        return;
      }
      this.drawnAt = size;
    }
    this.render();
  }

  realTick(): void {
    this.tick++;
    this.time += 1 / 60;
    this.panelOpen = typeof document !== "undefined" && document.documentElement.classList.contains("panel-open");
    this.opening.tick();
    this.warmStream();
    this.warmFall();
    this.warmJettySprites();
    this.feel.realTick();
    this.vfx.realTick();
    this.simAcc += this.feel.slowFactor;
    while (this.simAcc >= 1) {
      this.simAcc -= 1;
      this.simTick();
    }
    const b = this.player.body;
    this.camera.W = this.r.iw;
    this.camera.H = this.r.ih;
    const f = this.framing();
    const cuts = this.camera.cuts;
    // the opening's camera is time-locked to the music; then the world's tracks have the frame again. Its first
    // keys show the paper at the page's own scale (the loader's: max(2, round(vh x dpr / 540)) device px per art px)
    setStartZoom(this.pageArtPx() / (ART_PX * (this.r.presenter.rect.scale || 1)));
    let shot = this.opening.camera(b.x);
    if (shot && this.heldShot && this.opening.way === "bottom") {
      // (way 4 from the jetty's window) the window's own frame held while it opens to the full screen (0.9 s), then
      // eased onto way 4's close band (bar 8), so the camera never pulls out and back in on the way
      const from = startT("bottom") + 0.9, to = BEATS.camera.bottom.keys[BEATS.camera.bottom.keys.length - 1]!.T;
      const u = (this.opening.T - from) / (to - from);
      if (u >= 1) this.heldShot = null;
      else shot = mixShot(this.heldShot, keysAt(to, b.x, this.r.iw, this.r.ih, "bottom"), smooth(u));
    }
    const cine = shot ? null : this.player.r.shot;
    if (shot) this.camera.set(shot, b.x, b.y);
    else if (cine) {
      // R's shots (zhusha/ult.ts): placed exactly each tick (its own cuts and moves), shake and punch still run
      const cf = { ...f, zoom: cine.zoom, anchor: cine.anchor, lead: 0, fixX: cine.x, fixY: cine.y, pin: null, exact: true };
      this.camera.snap(cine.x, cine.y, cf, this.player.facing);
      this.camera.update(cine.x, cine.y, this.player.facing, 0, cf);
      // reduced motion: its cuts cross-fade like the camera's own
      if (cine.cut && this.feel.reducedMotion) this.cutFade = 1;
    } else {
      // (rfinish 10-22) control back while R's smoke is still up: the frame stays out far enough to hold it whole
      const keep = this.player.r.keepIn(this.camera.W, this.camera.H, b.y, f.anchor);
      this.camera.update(b.x, b.y, this.player.facing, b.vx, keep !== null && keep < f.zoom ? { ...f, zoom: keep } : f);
    }
    this.paperTick();
    // reduced motion: a cut between held frames is a brisk cross-fade so beat reveals (e.g. TESU at bar 16) land full-bright
    if (this.camera.cuts !== cuts && this.tick > 2) this.cutFade = 1;
    this.cutFade = Math.max(0, this.cutFade - 1 / 4);
    this.tugTick();
    this.cutTick();
    if (this.vista) {
      this.vista.t -= 1 / 60;
      if (this.vista.t <= 0 || Math.abs(b.vx) > 0.6) this.vista = null;
    }
    this.syncGates();
    this.syncFall();
    this.doorTick();
    if (this.court.busy) this.warmCourtSprites(this.camera.state());
    this.near = this.cut || this.tug || this.rides.active || this.warp || this.opening.state === "cine" || this.holding || this.player.r.active ? null : this.findNear();
    this.updateWhisper();
    this.placeNames();
    const moteDt = this.feel.reducedMotion ? 1 / 240 : 1 / 60;
    const mCamX = this.camera.cx, mCamY = this.camera.cy;
    this.motes.update(moteDt);
    // Region-gated mote updates: skip off-screen biome mote pools each tick to keep hot-loop FPS lean
    if (mCamY >= INTERIOR_Y) this.hallMotes.update(moteDt);
    else if (mCamX >= 134 * H && mCamX <= 178 * H && mCamY < 85 * H) this.palaceMotes.update(moteDt);
    else if (mCamX >= 365 * H && mCamY < 92 * H) this.alpineMotes.update(moteDt);
    if (mCamY >= 178 * H && mCamY < INTERIOR_Y) {
      this.lanternMotes.update(moteDt);
      if (mCamX >= 68 * H && mCamX <= 212 * H && mCamY >= 180 * H) this.canalMotes.update(moteDt);
    } else if (mCamX >= 74 * H && mCamX <= 176 * H && mCamY >= 74 * H && mCamY < 176 * H) {
      this.chasmMotes.update(moteDt);
    } else if (mCamX >= 330 * H && mCamX <= 376 * H && mCamY >= 90 * H && mCamY <= 122 * H) {
      this.yuemenMotes.update(moteDt);
    }
    if (this.court.celebrating || this.court.state === "bow" || this.court.state === "out") {
      this.celebrationMotes.update(moteDt);
    }
    this.scoreTick();
    this.titles.update(1 / 60);
    this.syncCourtHud();
    this.syncColdLoader();
    if (this.tick % 60 === 0) this.notePlace();
  }

  private simTick(): void {
    if (this.feel.hitstop > 0) {
      this.feel.hitstop--;
      return;
    }
    this.fx.tick();
    if (this.frozen > 0) this.frozen--;
    const b = this.player.body;
    // (way 4) held for the jetty: bare-hatted at the catch, the clip's first drawing (nothing else moves her)
    if (this.holding && this.holdView.way === "bottom") {
      this.posePlayer("clip", 0);
      this.input.tick++;
      return;
    }
    if (this.opening.drive()) {
      // the cinematic (and the hands-free run after the drop) moves her; her own controls wait
      this.vfx.update();
      this.input.tick++;
      this.fallFrom = null;
      this.cloudDrop = false;
      return;
    }
    const wasGrounded = b.grounded;
    this.collision.holdDown = this.frozen <= 0 && this.input.isDown("down");
    // on a ropeway: the car carries her, its floor is her ground, nothing else applies
    if (this.rides.active) {
      this.frozen = Math.max(this.frozen, 2);
      const wasX = b.x, wasY = b.y;
      const done = this.rides.tick(b);
      const active = this.rides.active;
      const rdx = b.x - wasX, rdy = b.y - wasY;
      if (Math.hypot(rdx, rdy) > 0.05) this.rideVel = [rdx, rdy];
      // Face the true direction of travel on both slides (Flume) and the Kite Line
      if (active && (active.def.slide || active.def.id === "kite-line") && Math.abs(rdx) > 0.15) {
        this.player.facing = rdx > 0 ? 1 : -1;
      }
      // Subtle drop rumble on steep flume plunges (white-jade spray wake renders cleanly in ride-art.ts)
      if (active?.def.slide && this.tick % 6 === 0 && this.rides.slope() > 0.8) {
        this.camera.shake(1.5, 6);
      }
      this.player.update(this.inputProxy, this.rides.world as unknown as MoveWorld);
      if (active) {
        if (active.def.id === "kite-line") {
          this.player.ridePose("ride_kite");
        } else if (active.def.slide) {
          this.player.ridePose(this.rides.slope() > 0.32 ? "ride_flume_steep" : "ride_flume");
        }
        rideMotionFx(active.def.id, { x: b.x, y: b.y, facing: this.player.facing as 1 | -1 }, this.vfx, this.tick, {
          reducedMotion: this.feel.reducedMotion,
        });
      }
      this.tickCourt();
      this.player.afterHits();
      this.props.tick();
      this.vfx.update();
      this.input.tick++;
      this.fallFrom = null;
      this.cloudDrop = false;
      if (done) this.arrive(done.def, done.dir);
      return;
    }
    for (const [id, t] of this.charmT) if (t > 0) this.charmT.set(id, t - 1);
    // a paper charm: Q with one in reach ahead warps her to it, and she hangs from it a moment
    if (this.tryCharm() || this.warp || this.perch) {
      this.charmTick(b);
      this.tickCourt();
      this.props.takeHits(this.player);
      this.player.afterHits();
      this.props.tick();
      this.vfx.update();
      this.input.tick++;
      this.fallFrom = null;
      this.cloudDrop = false;
      return;
    }
    this.player.update(this.inputProxy, this.collision as unknown as MoveWorld);
    this.player.tickIdleBladeGlint(
      !this.court.busy && !this.opening.active && !this.holding && !this.cut && !this.tug && !this.panelOpen && b.y < 178 * H,
    );
    this.tickCourt();
    this.props.takeHits(this.player);
    this.player.afterHits();
    this.props.tick();
    this.vfx.update();
    this.input.tick++;
    // falls: no damage anywhere; a long one is a cloud drop
    // a cloud drop speeds up past her ordinary falling speed (the Prow Leap is a 7 s fall)
    if (!b.grounded && this.cloudDrop && !this.tug) {
      this.cloudSpeed = Math.min(this.cloudSpeed + 0.5, 26);
      this.collision.move(b, 0, this.cloudSpeed);
      // in a long drop she only drifts (holding a direction all the way down no longer
      // carries her far past where she was headed), and over open air she is steered toward
      // the nearest ground below, so a held key never takes her off the map into the void
      const cap = 0.35;
      if (Math.abs(b.vx) > cap) {
        // (the step she just took at her full air speed is taken back down to the cap)
        this.collision.move(b, -(b.vx - Math.sign(b.vx) * cap), 0);
        b.vx = Math.sign(b.vx) * cap;
      }
      if (!this.collision.groundBelow(b.x, b.y, false)) {
        for (let d = 0.25 * H; d <= 10 * H; d += 0.25 * H) {
          const dir = this.collision.groundBelow(b.x - d, b.y, false) ? -1 : this.collision.groundBelow(b.x + d, b.y, false) ? 1 : 0;
          if (dir) {
            this.collision.move(b, dir * Math.min(2.5, d), 0);
            break;
          }
        }
      }
    }
    if (b.grounded) {
      if (this.fallFrom !== null && b.y - this.fallFrom > PHYSICS.cloudDrop * H) {
        const wet = this.collision.standingOn?.surface === "water";
        this.vfx.spawn(wet ? "ring.wide" : "dust.land", { x: b.x, y: b.y, facing: 1 });
        if (wet) this.vfx.spawn("dust.kick", { x: b.x, y: b.y, facing: 1 });
        this.feel.sound(wet ? "splash" : "land", 1);
        this.camera.shake(3, 10);
      }
      this.fallFrom = null;
      this.cloudDrop = false;
      this.cloudSpeed = 0;
      if (!this.collision.onOneWay(b) || this.collision.standingOn) this.lastSafe = [b.x, b.y];
    } else {
      if (wasGrounded || this.fallFrom === null) this.fallFrom = this.fallFrom ?? b.y;
      if (this.fallFrom !== null && b.y - this.fallFrom > 1.5 * 9 * H) this.cloudDrop = true;
    }
    // the void: a fall into nothing fades and the hat talisman tugs her back
    if (!this.tug) {
      for (const v of this.world.voids) {
        if (b.x >= v.x0 && b.x <= v.x1 && b.y > v.y && (v.y1 === undefined || b.y < v.y1)) {
          this.tug = { t: 0, ...this.safeSpot() };
          this.frozen = 9999;
          break;
        }
      }
      if (b.y > this.world.h + H * 4) this.tug = { t: 0, ...this.safeSpot() };
    }
  }

  /**
   * Where the tug-back sets her down: the last ground she stood on, a step back from the
   * edge she left (on the same ground), so she never lands on the lip.
   */
  private safeSpot(): { x: number; y: number } {
    const [x, y] = this.lastSafe;
    const away = -this.player.facing;
    for (const step of [0.8, 0.5, 0.25]) {
      const nx = x + away * step * H;
      const g = this.collision.groundBelow(nx, y - 0.3 * H);
      if (g && Math.abs(g.y - y) < 0.4 * H) return { x: nx, y: g.y };
    }
    return { x, y };
  }

  private tugTick(): void {
    if (!this.tug) {
      this.fade = Math.max(0, this.fade - 0.04);
      return;
    }
    this.tug.t++;
    this.fade = Math.min(1, this.tug.t / 24);
    if (this.tug.t === 30) {
      const b = this.player.body;
      b.x = this.tug.x;
      b.y = this.tug.y - 2;
      b.vx = b.vy = 0;
      b.grounded = false;
      this.collision.move(b, 0, 4);
      this.camera.snap(b.x, b.y, this.framing(), this.player.facing);
      this.fallFrom = null;
    }
    if (this.tug.t >= 36) {
      this.tug = null;
      this.frozen = 6;
      // a key still held from before the fall does not walk her straight off again
      this.waitRelease = true;
    }
  }

  // --- the ofuda ---------------------------------------------------------------

  /** The hat's tie from the drawn frame's head anchor (world px at 96, facing right). */
  private static readonly HAT_TIE: [number, number] = [2, -7];

  /**
   * The ofuda this tick: none before the press; falling through the opening's sky (its flight on the frame, drawn on
   * to her hand-off point); the catch's drawing has it from f001 to the clip's end; then on her hat, live, while she is
   * the white box (a traced drawing has its own).
   */
  private paperTick(): void {
    const b = this.player.body, f = this.player.facing;
    const speed = (((b.x - this.paperX) * 60) / H) * f;
    this.paperX = b.x;
    const o = this.opening, reduced = this.feel.reducedMotion;
    if (this.holding) {
      this.paperPose = null;
      this.paper.off();
      return;
    }
    const T = o.T;
    if (o.active && T < HANDOFF_T) {
      const sp = paperScreenAt(T, o.way);
      if (!sp || T < startT(o.way)) { this.paperPose = null; this.paper.off(); return; }
      const cam = this.camera.state(), xf = planeXf(cam, 1);
      // its place on the frame, as a world point on the play plane, drawn on to the paper in the catch's f001
      const wx = (sp[0] * cam.W - xf.offX) / xf.s, wy = (sp[1] * cam.H - xf.offY) / xf.s;
      const ho = BEATS.her.clip.handoff;
      const hx = b.x + ho[0] * ART_PX * f, hy = b.y + ho[1] * ART_PX;
      const k = paperBlendAt(T, o.way);
      const fresh = this.paper.mode !== "fall";
      if (fresh) {
        this.paper.startFall(this.paperFrom?.nodes);
        this.paperOff = [0, 0];
      }
      // where the page's paper hangs, against the flight's first point: an offset that fades out as it falls (measured
      // until it drops, avoiding repeated cross-frame getBoundingClientRect() forced parent reflows once settled)
      {
        const pf = this.paperFrom;
        // (held still in place: until it drops (ways 1-3), or while the jetty's window opens over it (way 4))
        if (pf && (fresh || T < startT(o.way) + (o.way === "bottom" ? 0.9 : 0.3))) {
          const dpr = window.devicePixelRatio || 1, pr = this.r.presenter.rect, s0 = this.paper.middleOf(pf.nodes);
          const feEl = window.frameElement as HTMLElement | null;
          let cached = this.paperFrameRect;
          const sizeChanged = !cached || cached.iw !== this.r.iw || cached.ih !== this.r.ih;
          // Only read frameElement.getBoundingClientRect() when actually needed (fresh, resize, or animated way-4
          // jetty window), stopping once ways 1-3 settle at fullscreen (0, 0) so parent layout never reflows per tick!
          if (!feEl) {
            cached = { left: 0, top: 0, iw: this.r.iw, ih: this.r.ih, settled: true };
            this.paperFrameRect = cached;
          } else if (!cached || fresh || o.way === "bottom" || (!cached.settled && sizeChanged)) {
            const rect = feEl.getBoundingClientRect();
            const settled = o.way !== "bottom" && Math.abs(rect.left) < 0.5 && Math.abs(rect.top) < 0.5;
            cached = { left: rect.left, top: rect.top, iw: this.r.iw, ih: this.r.ih, settled };
            this.paperFrameRect = cached;
          }
          const fx = ((pf.x - cached.left) * dpr - pr.x) / pr.scale + s0[0] * (pf.k / pr.scale);
          const fy = ((pf.y - cached.top) * dpr - pr.y) / pr.scale + s0[1] * (pf.k / pr.scale);
          const p0 = paperScreenAt(startT(o.way), o.way) ?? sp;
          this.paperOff = [fx - p0[0] * cam.W, fy - p0[1] * cam.H];
        }
      }
      const fade = o.way === "bottom" ? 1 - smooth((T - startT(o.way) - 0.9) / 1.4) : 1 - smooth((T - startT(o.way)) / 1.2);
      const wxo = wx + (this.paperOff[0] * fade) / xf.s, wyo = wy + (this.paperOff[1] * fade) / xf.s;
      // dropping out of the black it turns into the whole paper (the clip's own size and colours); way 4 (from the
      // jetty's corner) once the window has opened round it
      const turnAt = o.way === "bottom" ? startT(o.way) + 0.9 : BEATS.ofuda.stripAt;
      if (T >= turnAt) {
        this.paper.toWhole();
        this.paper.turn((T - turnAt) / BEATS.ofuda.stripFor);
      }
      // the last of it: steered onto the clip's paper in the hand-off drawing, so the drawing takes it over in place
      const band = BEATS.her.clip.band, steerFrom = HANDOFF_T - BEATS.ofuda.steer;
      // (on it a tick before the drawing takes over: that tick shows exactly the drawing's paper, drawn by us; drawn on
      // the clip's cadence (shownPaper), on it by the last held pose's first tick, so that whole hold is the drawing's paper)
      const onAt = HANDOFF_T - (this.feel.reducedMotion ? 1 : PAPER_HOLD + 0.5) / 60;
      const u = T <= steerFrom ? 0 : Math.min(1, (T - steerFrom) / (onAt - steerFrom)) ** 2;
      const nodes = band.map((n) => [b.x + n[0] * ART_PX * f, b.y + n[1] * ART_PX] as [number, number]);
      // and over its last 0.3 s it takes on the clip paper's grain (texel by texel), so the drawing's busier paper follows
      const grain = clamp01((T - (HANDOFF_T - 0.3)) / (onAt - (HANDOFF_T - 0.3)));
      // and before the steer it turns to lie the clip paper's way
      const turn = smooth((T - (HANDOFF_T - BEATS.ofuda.turn)) / (BEATS.ofuda.turn - BEATS.ofuda.steer / 2));
      this.paperPose = this.paper.fall(wxo + (hx - wxo) * k, wyo + (hy - wyo) * k, paperAirAt(T, o.way), 1 / 60, { nodes, u, grain, turn });
      // the page draws its own paper over this one until the world has drawn it once (column.ts)
      if (!this.paperShown) {
        this.paperShown = true;
        try { window.parent?.document.dispatchEvent(new Event("dex:paperworld")); } catch { /* no page around */ }
      }
      return;
    }
    if (o.active && T < CLIP_END) {
      this.paperPose = null;
      this.paper.off();
      return;
    }
    // a traced drawing has her hat's paper drawn in: the live one is the white box's
    if (this.zdraw.shown(this.player)) {
      this.paperPose = null;
      this.paper.off();
      return;
    }
    const head = this.zdraw.head(this.player);
    const tie = TesuGame.HAT_TIE;
    const w = o.wind();
    this.paperPose = this.paper.hat(b.x + (head[0] + tie[0]) * f, b.y + head[1] + tie[1], f, speed - w.base * f, w.gust, reduced);
  }

  /** Device px per art px the website's loader drew the ofuda at (motion/column.ts), or as it would on this screen. */
  pageArtPx(): number {
    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const vh = typeof window !== "undefined" ? window.innerHeight : 720;
    return this.pageK ?? Math.max(2, Math.round((vh * dpr) / 540));
  }
  /** The page's own figure, when it sent one with the press. */
  pageK: number | null = null;
  /** (way 4) The frame the jetty's window held at the press (the camera eases from it into way 4's keys). */
  private heldShot: Shot | null = null;
  /** The website's ofuda at the press (conductor.ts PaperFrom), and its offset from the flight's first point (frame px). */
  private paperFrom: PaperFrom | null = null;
  private paperOff: [number, number] = [0, 0];
  /** Cached parent iframe offset to avoid repeated cross-frame getBoundingClientRect() layout flushes in paperTick(). */
  private paperFrameRect: { left: number; top: number; iw: number; ih: number; settled: boolean } | null = null;
  /** Last frame dimensions & micro-step (0..3) where opening GPU shaders/FBOs & paper JIT were pre-warmed. */
  private openingGpuSize = "";
  private openingGpuStep = 0;
  private openingGpuAt = -Infinity;
  /** The world has drawn the paper since the press (the page stops drawing its own then). */
  private paperShown = false;
  /** Reusable frame-projection tuple & callbacks for drawOfuda (zero per-frame closure alloc). */
  private readonly ofudaFrameBuf: [number, number] = [0, 0];
  private ofudaXfS = 1;
  private ofudaXfOffX = 0;
  private ofudaXfOffY = 0;
  private readonly ofudaToFrame = (x: number, y: number): [number, number] => {
    this.ofudaFrameBuf[0] = x * this.ofudaXfS + this.ofudaXfOffX;
    this.ofudaFrameBuf[1] = y * this.ofudaXfS + this.ofudaXfOffY;
    return this.ofudaFrameBuf;
  };
  private readonly ofudaPut = (x: number, y: number, c: [number, number, number], s: number): void => {
    this.r.rect(x, y, s, s, c, 1, 1, true);
  };

  /**
   * The black loading screen as a slab above everything (beats.ts ceiling): drawn over the world where the camera is
   * still inside it, the falling paper over the black (it hangs there at the press and falls out of it).
   */
  private drawCeiling(cam: CamState): void {
    const o = this.opening;
    if (!(this.holding || (o.active && o.T < 4))) return;
    const xf = planeXfInto(cam, 1, this.xfPassBuf);
    const row = Math.ceil(ceilingRow(this.player.body.y, xf.s, xf.offY));
    if (row <= 0) return;
    const r = this.r;
    r.begin(0, 0, DAY, []);
    r.rect(0, 0, cam.W, Math.min(cam.H, row), [0, 0, 0], 1, 1, true);
    r.flush();
    this.drawOfuda(cam, false, true);
  }

  /** How near the lens the falling paper is now (opening/timeline.ts paperLensAt; reduced motion holds full lens detail on the still sky shot). */
  private paperLens(): number {
    const o = this.opening;
    if (!o.active || o.T >= HANDOFF_T) return 0;
    if (this.feel.reducedMotion) return o.T < (BEATS.camera.reduced[1]?.from ?? 8.622) ? Math.max(0.95, paperLensAt(o.T, o.way)) : 0;
    return paperLensAt(o.T, o.way);
  }

  /** (the lens) Near the camera the falling paper is in front of every plane (the fog in front of the camera passes over it). */
  private drawLensOfuda(cam: CamState): void {
    if (this.paperLens() <= 0) return;
    this.r.begin(0, 0, DAY, []);
    this.drawOfuda(cam, false, true);
    this.r.flush();
  }

  /**
   * The ofuda as pixels at the camera's scale (in front of her: it hangs at the front of her hat, or falls). `top`:
   * the call over every plane (near the lens, and over the black slab); the play plane's own call skips it then.
   */
  private drawOfuda(cam: CamState, behind: boolean, top = false): void {
    const p = this.shownPaper();
    if (!p || behind || this.fade >= 1) return;
    if (!top && this.paperLens() > 0) return;
    const r = this.r, xf = planeXfInto(cam, 1, this.xfPassBuf), o = this.opening;
    let glint: number | null = null;
    let lens: { h: number; w: number } | undefined;
    if (o.active && o.T < HANDOFF_T) {
      for (const g of BEATS.ofuda.glints) {
        const u = (o.T - g) / (5 / 12);
        if (u >= 0 && u < 1) glint = u;
      }
      // the camera rides with it: near the lens through the fall (reduced motion: its own size, no zoom on it)
      const w = this.paperLens();
      if (w > 0) lens = { h: BEATS.ofuda.lens.h * cam.H, w };
    }
    r.setTransform();
    // (Dex 12-09: "a soft shade around it which gives away when the cut happens") over its last moments the paper
    // drops its lit/shaded sides to the clip's flat paper colours, so the drawing takes over the same flat paper
    const flat = o.active && o.T < HANDOFF_T ? clamp01((o.T - (HANDOFF_T - 0.7)) / 0.5) : 0;
    this.ofudaXfS = xf.s;
    this.ofudaXfOffX = xf.offX;
    this.ofudaXfOffY = xf.offY;
    WorldPaper.draw(p, this.ofudaToFrame, glint, this.feel.reducedMotion, this.ofudaPut, lens, flat);
  }

  /**
   * (Dex 12-09: "have it be lower fps? cuz like when it transitions to the cutscene talisman its lower fps there") the
   * falling paper is drawn on the catch clip's own cadence: its pose held for PAPER_HOLD ticks at a time, on beats
   * that land on the hand-off drawing (HANDOFF_T), so its last world drawing and the clip's first change on the same
   * beat. While the camera rides with it (the lens) its place keeps following smoothly (only its flutter steps: no
   * judder against the frame); off the lens it steps whole, like a drawing.
   */
  private shownPaper(): PaperPose | null {
    const p = this.paperPose, o = this.opening;
    if (!p || !o.active || o.T >= HANDOFF_T || this.paper.mode !== "fall" || this.feel.reducedMotion) { this.paperHeld = null; return p; }
    const beat = Math.floor((HANDOFF_T - o.T) * 60 / PAPER_HOLD - 1e-6);
    const mid = (q: PaperPose): [number, number] => [(q.pts[0]![0] + q.pts[11]![0]) / 2, (q.pts[0]![1] + q.pts[11]![1]) / 2];
    if (!this.paperHeld || this.paperHeld.beat !== beat || this.paperHeld.pose.tex !== p.tex) {
      // through the steer it also slims to the clip paper's own thickness (its drawing has it 2 art px across, the
      // measured band's edges 3.2 apart), so the last world pose and the drawing's paper are the same strip
      const steer = BEATS.ofuda.steer, k = 1 - 0.36 * smooth((o.T - (HANDOFF_T - steer)) / (steer - PAPER_HOLD / 60));
      const pts = p.pts.map((q) => [q[0], q[1], q[2]] as [number, number, number]);
      if (k < 1) {
        for (let r = 0; r + 1 < pts.length; r += 2) {
          const a = pts[r]!, b = pts[r + 1]!, cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
          a[0] = cx + (a[0] - cx) * k; a[1] = cy + (a[1] - cy) * k;
          b[0] = cx + (b[0] - cx) * k; b[1] = cy + (b[1] - cy) * k;
        }
      }
      this.paperHeld = { beat, pose: { pts, tex: p.tex }, mid: mid(p) };
    }
    const h = this.paperHeld, w = this.paperLens(), now = mid(p);
    const dx = (now[0] - h.mid[0]) * w, dy = (now[1] - h.mid[1]) * w;
    if (dx === 0 && dy === 0) return h.pose;
    return { pts: h.pose.pts.map((q) => [q[0] + dx, q[1] + dy, q[2]] as [number, number, number]), tex: h.pose.tex };
  }

  private tickCourt(): void {
    const prev = this.prevCourtState;
    this.court.tick();
    const cur = this.court.state;
    if (prev !== "stagger" && cur === "stagger") {
      const ch = this.spriteById.get("champion");
      if (ch) lionImpactFlourish("stagger", { x: ch.x, y: ch.y, facing: ch.flip ? 1 : -1 }, this.vfx, { reducedMotion: this.feel.reducedMotion });
    } else if (prev !== "bow" && cur === "bow") {
      const ch = this.spriteById.get("champion");
      if (ch) lionImpactFlourish("victory", { x: ch.x, y: ch.y, facing: ch.flip ? 1 : -1 }, this.vfx, { reducedMotion: this.feel.reducedMotion });
    }
    this.prevCourtState = cur;
  }

  /** After the hand-back, no input for a while: a small paper tag "->" beside her (gone on the first input). */
  private drawHint(cam: CamState): void {
    if (!this.opening.hint) return;
    const xf = planeXfInto(cam, 1, this.xfPassBuf), b = this.player.body;
    const fx = Math.round(b.x * xf.s + xf.offX + 0.5 * H * Math.min(1, xf.s) + 8);
    const bob = this.feel.reducedMotion ? 0 : Math.round(Math.sin(this.time * 4) * 1.5);
    const fy = Math.round((b.y - 0.62 * H) * xf.s + xf.offY + bob);
    const r = this.r;
    const ink: [number, number, number] = [0.106, 0.098, 0.133];
    r.begin(0, 0, DAY, []);
    r.rect(fx - 1, fy - 1, 21, 15, ink, 1, 1, true);
    r.rect(fx, fy, 19, 13, [1, 0.96, 0.94], 1, 1, true);
    r.rect(fx + 4, fy + 5, 9, 3, ink, 1, 1, true);
    r.rect(fx + 11, fy + 3, 2, 7, ink, 1, 1, true);
    r.rect(fx + 13, fy + 4, 1, 5, ink, 1, 1, true);
    r.rect(fx + 14, fy + 5, 1, 3, ink, 1, 1, true);
    r.flush();
  }

  // --- the opening set's plates: every tile the opening's camera draws on its hands-free path, with the T span
  // it is on screen. "continue" waits for the ones that cannot be painted in time once the music runs: the widest
  // frame under TESU first (it lands on drop 2 out of a two-second whip, and holds four seconds), then the drift
  // from the press to the close band, then TESU's ease back in, as many as the plate store can hold beside the
  // frame on screen (empty tiles cost nothing). The rest (the walk's reveal, the whip-out) streams in ahead of the
  // camera while it runs, and the store keeps each tile until the camera is past it (plates/store.ts keep).

  private warm: { plan: WarmTile[]; gate: number; gateMax: number; done: number; size: string; budget: number } | null = null;

  /** Plates of the opening set (or calm opening GPU prewarm micro-steps) are still coming in. */
  get warming(): boolean {
    return !!this.warm && (this.warm.done < this.warm.gate || this.openingGpuStep < 3);
  }

  /** The opening's plan of plates for the frame as it is now (its size and reduced motion). */
  private landed: (() => [number, number] | null) | null;

  /** The frame the opening runs at (the landed world window on the homepage, else the frame now). */
  private openingFrame(): [number, number] {
    return this.landed?.() ?? [this.r.iw, this.r.ih];
  }

  /**
   * (Dex 12-09, pop-in) The frame the page's jetty window will hold (way 4's first, as framing() makes it for a bottom
   * hold), asked for ahead while the world waits at the top. Where the page puts her: its usual placing (measured 12-09:
   * her soles a quarter across and three quarters down on a wide screen, near the middle on a phone; 1.32 css px per art
   * px), until it holds the jetty itself.
   */
  private jettyCam(): CamState {
    const W = this.r.iw, Hf = this.r.ih;
    const v = this.holdView.way === "bottom" ? this.holdView : W / Hf < 0.8 ? { fx: 0.42, fy: 0.65, artCss: 1.32 } : { fx: 0.24, fy: 0.74, artCss: 1.32 };
    const x = BEATS.her.catchXH * H;
    const y = this.collision.groundBelow(x, -1e9)?.y ?? 0;
    const s0 = keysAt(BEATS.camera.bottom.from, x, W, Hf, "bottom");
    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const zoom = v.artCss > 0 ? (v.artCss * dpr) / ((this.r.presenter.rect.scale || 1) * ART_PX) : s0.zoom;
    return { cx: x - ((v.fx - 0.5) * W) / zoom, cy: y, zoom, anchor: v.fy, horizon: s0.horizon + (v.fy - s0.anchor), W, H: Hf };
  }

  /**
   * (Dex 12-09, pop-in) The jetty window's sprites (her catch pose, the jetty's own things): their drawings are asked for
   * while the world waits at the top, one plane every third of a second, so the window opens on them at once.
   */
  private jettyWarmAt = 0;
  private jettyFaceDefs: SpriteDef[] | null = null;
  private hpJettyFaceDefs: SpriteDef[] | null = null;

  /**
   * Pre-warms structural `op.jetty` boardwalk sprites (`jetty-face-0..7` in Kagami and `hp-jetty-face-*`
   * in Hoai Pho) ahead of ambient ripples/mist so walkable wooden planks are immediately visible everywhere
   * along 44..109 H and Hoai Pho's waterfront (W-HUNT-79-01). Scroll-guarded for 0 wheel LoAFs.
   */
  private warmJettyWalkwaySprites(cam: CamState, allKagami = false): void {
    if (cam.W <= 0 || cam.H <= 0 || this.isScrollPaused()) return;
    if (!this.jettyFaceDefs) {
      this.jettyFaceDefs = this.world.sprites.filter((s) => s.kind === "op.jetty" && s.id.startsWith("jetty-face-"));
      this.hpJettyFaceDefs = this.world.sprites.filter((s) => s.kind === "op.jetty" && (s.id.startsWith("hp-jetty-face-") || s.id === "hp-east-jetty-face"));
    }
    let queued = false;
    if (allKagami || (cam.cy < 85 * H && cam.cx < 125 * H)) {
      for (const def of this.jettyFaceDefs) {
        if (this.sprites.warm(def, cam, this.manual)) queued = true;
      }
    }
    if (cam.cy >= 178 * H && cam.cy < INTERIOR_Y && this.hpJettyFaceDefs) {
      for (const def of this.hpJettyFaceDefs) {
        if (this.sprites.warm(def, cam, this.manual)) queued = true;
      }
    }
    if (queued && !this.manual) this.store.pump(6, 12);
  }

  private warmJettySprites(): void {
    if (!this.holding || this.holdView.way === "bottom" || this.loading || this.tick % 20 || this.isScrollPaused()) return;
    if (this.jettyWarmAt === 0) {
      // First calm pre-play tick: pre-warm all 8 Kagami boardwalk planks at standard play zoom (1.0) & jetty zoom.
      const playCam: CamState = { cx: 68 * H, cy: 62 * H, zoom: 1, anchor: 0.74, horizon: 0.4, W: this.r.iw, H: this.r.ih };
      this.warmJettyWalkwaySprites(playCam, true);
      this.warmJettyWalkwaySprites(this.jettyCam(), true);
    }
    if (this.jettyWarmAt >= PLANE_IDS.length * 3) return;
    const id = PLANE_IDS[this.jettyWarmAt % PLANE_IDS.length]!;
    this.jettyWarmAt++;
    const jc = this.jettyCam();
    this.planeSprites(id, false, jc);
    const look = this.look(id, this.atmosAt(jc.cx, jc.cy));
    this.sprites.ask(this.spUnder, jc, look, this.time);
    this.sprites.ask(this.spOver, jc, look, this.time);
  }

  private warmPlan(): { plan: WarmTile[]; gateMax: number; budget: number } {
    const [W, Hf] = this.openingFrame();
    const reduced = this.feel.reducedMotion;
    const cam = BEATS.camera, ui = BEATS.ui, walkFrom = BEATS.her.walkFrom;
    // per tile, the runs of T it is on screen (a far plane's tile in the drift may come back in the ease-in);
    // (engine, perf) shared with the build's bake (plates/span.ts), so both name the same tiles
    const { span, most } = openingTiles(this.world, this.collision, W, Hf, reduced, this.levels, (f) => this.flags.has(f));
    // S-HUNT-79-05: Gate "Continue" strictly on the immediate sky-fall + cloud break-out (rank 0: T < 12.6 s) and
    // the low-level widest TESU frame (rank 1: T = 32.4..36.4 s), while streaming rank 2 (T = 12.6..20.6 s close
    // catch, skip landing, and way-4 jetty window) in the background right after Continue appears (and across the
    // first 12 s of the fall). Halves cold time-to-Continue while preserving 0 click LoAFs and 0 pop-in!
    const fallEnd = BEATS.bars[6] ?? 12.61;
    const plan: WarmTile[] = [];
    for (const [k, t] of span) {
      for (const [from, until] of t.runs) {
        const widest = until >= cam.widest.from && from < cam.easeIn.from;
        const skip = until >= ui.skipTo && from <= ui.skipTo + 0.5;
        const rank = from < fallEnd ? 0 : widest ? 1 : (from < walkFrom || skip) ? 2 : from >= cam.easeIn.from ? 5 : from >= cam.whip.from ? 3 : 4;
        // (on screen until the next sample)
        plan.push({ id: t.id, lv: t.lv, tx: t.tx, ty: t.ty, k, from, until: until + 0.25, rank });
      }
    }
    // (Dex 12-09, pop-in) way 4's first frame, the website's jetty window at the foot of the page: queued at rank 2
    // so it streams right behind Continue unhiding without blocking the hero's cold Continue gate!
    const jc = this.jettyCam(), jT = cam.bottom.from;
    for (const id of PLANE_IDS) {
      if (id === "near" && jc.zoom > 1.6) continue;
      const sp = tileSpanOf(jc, id, levelOfPlane(jc, id, this.levels.get(id)!), 0, jc.H);
      // (one tile wider each side: the page places her a little differently on each screen)
      for (let ty = sp.ty0; ty <= sp.ty1; ty++) {
        for (let tx = sp.tx0 - 1; tx <= sp.tx1 + 1; tx++) {
          plan.push({ id, lv: sp.level, tx, ty, k: `${id}|${sp.level}|${tx}|${ty}`, from: jT, until: jT + 1, rank: 2 });
        }
      }
    }
    plan.sort((a, b) => a.rank - b.rank || a.from - b.from);
    const gateMax = plan.findIndex((t) => t.rank > 1);
    // the store's layers less a frame on screen and its margin (measured: about a fifth to a third of a frame's
    // tiles hold paint, the rest are empty and cost nothing)
    const budget = Math.max(64, this.planes.layers - Math.ceil(most * 0.3) - 48);
    return { plan, gateMax: gateMax < 0 ? plan.length : gateMax, budget };
  }

  /**
   * The fall's clouds (world/sections/opening-sky.ts) are sprites, painted on demand: while the world waits for the
   * press (behind "dex"), their drawings are asked for at the level the fall shows them, one moment of the fall every
   * third of a second, so none pops in on the way down.
   */
  private fallWarm = { i: 0, defs: null as SpriteDef[] | null };
  private warmFall(): void {
    if (!this.holding || this.loading || this.tick % 20 || this.isScrollPaused()) return;
    const w = this.fallWarm;
    w.defs ??= this.world.sprites.filter((s) => s.id.startsWith("fall-"));
    // (the fall loop) they are hidden outside the fall (syncFall): warmed all the same
    for (const d of w.defs) d.hidden = false;
    // (the fall loop r2, rev 5: the pull-out, the vast frame, the push-in, the deck, the break-out, the postcard)
    const moments = [0.7, 1.2, 1.9, 2.6, 3.6, 4.6, 5.6, 6.6, 7.6, 8.4, 9.2, 10, 10.6, 11.6, 12.6];
    if (w.i >= moments.length * 4 || !w.defs.length) return;
    const T = moments[Math.floor(w.i / 4)]!, frame = w.i % 4;
    w.i++;
    const [W, Hf] = this.openingFrame();
    const s = keysAt(T, BEATS.her.catchXH * H, W, Hf);
    const cam: CamState = { cx: s.cx, cy: BEATS.her.deckYH * H, zoom: s.zoom, anchor: s.anchor, horizon: s.horizon, W, H: Hf };
    const a = this.atmosAt(cam.cx, cam.cy);
    for (const id of PLANE_IDS) {
      const defs = w.defs.filter((d) => d.plane === id);
      if (defs.length) this.sprites.draw(defs, cam, this.look(id, a), frame + 0.01, null, false, true);
    }
    this.syncFall();
  }

  /**
   * (the fall loop, round 1) The fall's clouds are the fall's alone: shown while the opening falls (to her walk, when
   * the close band has long left them above the frame), never in the game, the hold, the TESU zoom-out or a window.
   */
  private fallDefs: SpriteDef[] | null = null;
  private syncFall(): void {
    this.fallDefs ??= this.world.sprites.filter((s) => s.id.startsWith("fall-"));
    const on = this.opening.active && this.opening.T < BEATS.her.walkFrom;
    for (const d of this.fallDefs) d.hidden = !on;
    // (the fall loop, round 1c: PENDING the Kagami loop's agreement, lanes\art\fall\ASKS.txt; one block to revert)
    // Kagami's sky-plane cumulus (kagami-backdrop.ts) would hang under the fall's deck in the old side-on style, a
    // second cloud family in the break-out and the postcard: hidden while the opening falls (the deck is the sky
    // there); by the walk the close band has left them above the frame, so they are back unseen.
    this.kagamiSkyDefs ??= this.world.sprites.filter((s) => s.plane === "sky" && s.kind === "op.cloud");
    for (const d of this.kagamiSkyDefs) d.hidden = on;
  }
  private kagamiSkyDefs: SpriteDef[] | null = null;

  /**
   * Pre-warms opening-only GPU pipelines & FBOs (FallSky, Veils copy/skyCopy FBOs + veils/haze PSOs)
   * and WorldPaper/STRIP_NEAR JIT BEFORE openingSet() reports ready so clicking Continue triggers ZERO
   * lazy shader links, ZERO full-screen FBO allocations, and ZERO first-frame paper JIT stalls.
   * Scroll-guarded and split into 3 calm micro-steps (0: warmPaper, 1: fallSky, 2: veils) so active wheel
   * scrolling on 2560x1440 never sees a mid-scroll GPU LoAF burst!
   */
  private warmOpeningGpu(force = false): void {
    if (!force && this.isScrollPaused()) return;
    const key = `${this.r.iw}x${this.r.ih}`;
    if (this.openingGpuSize !== key) {
      this.openingGpuSize = key;
      this.openingGpuStep = 0;
    }
    if (this.openingGpuStep >= 3) return;
    const now = performance.now();
    if (!force && now - this.openingGpuAt < 32) return;
    const runStep = (step: number): void => {
      if (step === 0) {
        warmPaper();
        return;
      }
      try {
        const W = Math.max(1, this.r.iw), Hf = Math.max(1, this.r.ih);
        this.r.bindTarget(this.r.main, false);
        if (step === 1) this.fallSky.prewarm(W, Hf);
        else if (step === 2) this.veils.prewarm(this.r.main, W, Hf);
        this.r.bindTarget(this.r.main, false);
      } catch { /* mocked/headless GL */ }
    };
    if (force) {
      while (this.openingGpuStep < 3) {
        runStep(this.openingGpuStep);
        this.openingGpuStep++;
      }
      this.openingGpuAt = now;
      return;
    }
    runStep(this.openingGpuStep);
    this.openingGpuStep++;
    this.openingGpuAt = now;
  }

  startWarm(): void {
    if (this.isScrollPaused()) return;
    this.warmOpeningGpu();
    const [fw, fh] = this.openingFrame();
    const size = `${fw}x${fh}${this.feel.reducedMotion ? "r" : ""}`;
    if (this.warm?.size === size) return;
    this.store.clearKeep();
    const p = this.warmPlan();
    this.warm = { ...p, gate: p.gateMax, done: 0, size };
    this.warmProgAt = -Infinity;
    this.warmProgVal = 0;
    this.warmProgress();
    const n = (r: number): number => p.plan.filter((t) => t.rank === r).length;
    console.info(`[opening] the opening set at ${size}: up to ${p.gateMax} plate tiles before "continue" (widest frame ${n(0)}, drift ${n(1)}, skip landing ${n(2)}), ${p.plan.length - p.gateMax} streaming behind (whip ${n(3)}, walk ${n(4)}, ease-in ${n(5)}); the store holds ${this.planes.layers} painted, the opening keeps up to ${p.budget}`);
  }

  private warmPump(): void {
    if (!this.loading && !this.isScrollPaused()) this.warmOpeningGpu();
    if (!this.isScrollPaused()) this.store.pump(this.holding ? 8 : 6, this.holding ? 12 : 4);
  }

  /**
   * The opening set's plates in (0..1). Asks (again) for the ones "continue" waits for, in order, while the store
   * has room to keep them: where it runs out, what "continue" waits for ends (the rest streams in later).
   */
  warmProgress(): number {
    const w = this.warm;
    if (!w) return 0;
    const now = performance.now();
    const calm = !this.isScrollPaused(now);
    if (!this.loading && calm) this.warmOpeningGpu();
    if (now - this.warmProgAt < 60 && this.warmProgVal < 1) return this.warmProgVal;
    this.warmProgAt = now;
    const st = this.store;
    let room = w.budget - st.keptLayers(), done = 0, i = 0;
    for (; i < w.gateMax; i++) {
      const t = w.plan[i]!;
      const l = st.layerOf(t.k);
      if (l === -2 || st.lost.has(t.k)) { done++; continue; }
      // (a kept tile holding paint is already counted in keptLayers; any other takes room)
      if (!(l !== undefined && l >= 0 && st.isKept(t.k))) {
        if (room <= 0) break;
        room--;
      }
      st.keep(t.k, t.from, t.until, t.rank <= 1);
      if (l === undefined) st.want(t.id, t.lv, t.tx, t.ty, 30 + i * 0.001);
      else if (l >= 0) done++;
    }
    w.gate = i;
    w.done = done;
    // Once gate tiles are in, keep background-warming rank 2 (catch/skip/jetty window) while calm & holding!
    if (done >= i && this.holding && calm && room > 0) {
      for (let j = w.gateMax; j < w.plan.length && w.plan[j]!.rank === 2; j++) {
        const t = w.plan[j]!;
        const l = st.layerOf(t.k);
        if (l === -2 || st.lost.has(t.k)) continue;
        if (!(l !== undefined && l >= 0 && st.isKept(t.k))) {
          if (room <= 0) break;
          room--;
        }
        st.keep(t.k, t.from, t.until, false);
        if (l === undefined) st.want(t.id, t.lv, t.tx, t.ty, 40 + j * 0.001);
      }
    }
    if (this.away && done < i && calm) st.pump(8, 12);
    this.warmProgVal = i ? done / i : 1;
    return this.warmProgVal;
  }

  /**
   * While the opening runs: the store keeps what the camera still needs (until it is past it) and the plates
   * ahead are asked for, nearest in T first (the widest frame and the whip-out from the walk on, the rest four
   * seconds ahead), while the store has room to keep them. After the hand-back the store is the world's again.
   */
  private warmStream(): void {
    const w = this.warm, st = this.store, o = this.opening;
    if (!w || this.holding) return;
    if (!o.active) {
      this.warm = null;
      st.clearKeep();
      return;
    }
    const T = o.T;
    st.keepT = T;
    // The opening's first 12 s of tiles are already locked in the store by warmPlan(): keep the first 0.4 s
    // after clicking Continue 100% free of mid-fall prefetch scans and extra worker dispatches.
    if (T < startT(o.way) + 0.4) return;
    // (Dex 12-09, pop-in: "during cutscenes") the frame a second and a half ahead is asked for too, every plane: the
    // plan leaves out the near plane when the shot is close (openingTiles), and her own x can run off the sampled path;
    // measured 12-09: the near and back planes drew holes for a few frames as the walk began (T 23-24.5)
    // and its sprites' drawings, three seconds ahead as well (the whip-out reaches the widest frame, its many sprites
    // all coming in at once, in two seconds: measured 12-09, six were still being painted as TESU came up)
    if (this.tick % 10 === 3 && !this.manual && !this.isScrollPaused()) {
      const lead = this.tick % 20 === 3 ? 1.5 : 3;
      const ahead = o.cameraAhead(lead);
      if (ahead) {
        const c = this.aheadCam, [W, Hf] = this.openingFrame();
        c.cx = ahead.cx; c.cy = this.player.body.y; c.zoom = ahead.zoom; c.anchor = ahead.anchor; c.horizon = ahead.horizon; c.W = W; c.H = Hf;
        if (lead < 2) this.prefetchCam(c, false, 3);
        const a = this.atmosAt(c.cx, c.cy);
        for (const id of PLANE_IDS) {
          this.planeSprites(id, false, c);
          if (!this.spUnder.length && !this.spOver.length) continue;
          const look = this.look(id, a);
          this.sprites.ask(this.spUnder, c, look, this.time + lead);
          this.sprites.ask(this.spOver, c, look, this.time + lead);
        }
      }
    }
    if (this.tick % 6) return;
    let room = w.budget - st.keptLayers();
    // first what is on screen within two seconds, whatever it is for; then by what it is for, each its lead ahead
    for (const soon of [true, false]) {
      for (const t of w.plan) {
        if (t.until < T || st.lost.has(t.k)) continue;
        const lead = soon ? 2 : t.rank === 0 || t.rank === 3 ? 12 : 4;
        if (t.from - lead > T) continue;
        const l = st.layerOf(t.k);
        if (l === -2) continue;
        if (!(l !== undefined && l >= 0 && st.isKept(t.k))) {
          if (room <= 0) break;
          room--;
        }
        st.keep(t.k, t.from, t.until, t.rank === 0 || t.rank === 3);
        if (l === undefined) st.want(t.id, t.lv, t.tx, t.ty, 30 + Math.max(0, t.from - T));
      }
    }
  }

  // --- using things ---------------------------------------------------------

  // --- flags that change the world: a bridge dropped, a rail gone, a sign that no longer holds

  private flagSince = new Map<string, number>();
  private gatedSprites: SpriteDef[] = [];

  /** Gated ground, walls and sprites follow the flags (ground a second after its flag: the deck's drop). */
  private syncGates(): void {
    const settled = (f: string, after: number): boolean => {
      if (!this.flags.has(f)) return false;
      const since = this.flagSince.get(f);
      return since === undefined || this.tick - since >= after;
    };
    this.collision.gate((f) => settled(f, 60));
    for (const s of this.gatedSprites) {
      const on = !s.when || settled(s.when, s.delay ?? 0);
      s.hidden = !on || (!!s.unless && this.flags.has(s.unless));
    }
    // the charms light while they re-arm, and sway otherwise
    for (const c of this.world.charms) {
      const s = this.spriteById.get(c.id);
      if (s) s.frame = (this.charmT.get(c.id) ?? 0) > 0 ? 2 : Math.floor(this.time * 1.5 + c.x / 97) % 2;
    }
  }

  // --- doors that open as she comes near (round 7): a sprite's frame, eased; visual only

  private doors: { world: WorldDef; list: SpriteDef[]; t: Map<string, number> } | null = null;

  private doorTick(): void {
    if (!this.doors || this.doors.world !== this.world) this.doors = { world: this.world, list: this.world.sprites.filter((s) => s.opens), t: new Map() };
    const b = this.player.body;
    for (const s of this.doors.list) {
      const o = s.opens!;
      const inside = !this.cut && b.x >= o.x0 && b.x <= o.x1 && Math.abs(b.y - s.y) <= (o.dy ?? 2 * H);
      const was = this.doors.t.get(s.id) ?? 0;
      const t = inside ? Math.min(1, was + 1 / (60 * (o.open ?? 0.9))) : Math.max(0, was - 1 / (60 * (o.close ?? 1.3)));
      this.doors.t.set(s.id, t);
      // ease in and out: the leaves start heavy, swing, and settle
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      s.frame = Math.round(e * (Math.max(1, s.frames ?? 1) - 1));
    }
  }

  // --- the Pillar Hop's paper charms

  private charmT = new Map<string, number>();
  private warp: { c: CharmDef; t: number; from: [number, number] } | null = null;
  private perch: { c: CharmDef; t: number } | null = null;
  /** Where the charm she holds (or flies to) puts her feet. */
  private perchAt: [number, number] = [0, 0];
  private readonly perchWorld = {
    move: (b: { x: number; y: number; vy: number; grounded: boolean }, dx: number, dy: number): { landed: boolean } => {
      b.x += dx;
      const [px, py] = this.perchAt;
      const was = b.grounded;
      if (Math.abs(b.x - px) <= 0.45 * H && b.y <= py + 1 && b.y + dy >= py) {
        b.y = py;
        b.vy = 0;
        b.grounded = true;
        return { landed: !was };
      }
      b.y += dy;
      b.grounded = false;
      return { landed: false };
    },
  };

  /** The armed charm ahead of her within Q's reach, nearest first. */
  private charmInReach(): CharmDef | null {
    const b = this.player.body, f = this.player.facing;
    let best: CharmDef | null = null, bd = Infinity;
    for (const c of this.world.charms) {
      if ((this.charmT.get(c.id) ?? 0) > 0 || this.perch?.c === c) continue;
      const dx = (c.x - b.x) * f, dy = c.y + PERCH - b.y;
      if (dx < 0.5 * H || dx > CHARM_REACH || dy < -4.5 * H || dy > 4 * H) continue;
      const d = Math.hypot(dx, dy);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  /** Q with a charm in reach: the press is the charm's, not the sword's. */
  private tryCharm(): boolean {
    if (this.frozen > 0 || this.warp || this.cut || this.tug) return false;
    const t = this.input.pressTick("skill");
    if (t === undefined || this.input.tick - t > 8) return false;
    const c = this.charmInReach();
    if (!c) return false;
    this.input.consume("skill");
    const b = this.player.body;
    this.warp = { c, t: 0, from: [b.x, b.y] };
    this.perch = null;
    this.charmT.set(c.id, CHARM_REARM);
    this.vfx.spawn("afterimage.trail", { x: b.x, y: b.y, facing: this.player.facing });
    this.feel.sound("dash", 1);
    return true;
  }

  /** The warp to a charm (a short flight), then the hold: jump, dash, walk off or warp on; it lets go in time. */
  private charmTick(b: { x: number; y: number; vx: number; vy: number; grounded: boolean }): void {
    const w = this.warp;
    if (w) {
      w.t++;
      const k = Math.min(1, w.t / WARP_T), e = 1 - (1 - k) * (1 - k);
      this.perchAt = [w.from[0] + (w.c.x - w.from[0]) * e, w.from[1] + (w.c.y + PERCH - w.from[1]) * e];
      b.x = this.perchAt[0];
      b.y = this.perchAt[1];
      b.vx = b.vy = 0;
      b.grounded = true;
      this.frozen = Math.max(this.frozen, 1);
      this.player.update(this.inputProxy, this.perchWorld as unknown as MoveWorld);
      if (k >= 1) {
        this.warp = null;
        this.perch = { c: w.c, t: 0 };
        this.vfx.spawn("ring.halo", { x: w.c.x, y: w.c.y, facing: 1 });
      }
      return;
    }
    const p = this.perch!;
    p.t++;
    this.perchAt = [p.c.x, p.c.y + PERCH];
    this.player.update(this.inputProxy, this.perchWorld as unknown as MoveWorld);
    // off the charm: she jumped, dashed or walked off, or it let go
    if (!b.grounded || Math.abs(b.x - p.c.x) > 0.45 * H || p.t >= PERCH_T) {
      this.perch = null;
      if (p.t >= PERCH_T && b.grounded) {
        b.grounded = false;
        b.y += 1;
      }
    }
  }

  /** The nearest usable thing within reach of her (about half an H around its area). */
  private findNear(): Usable | null {
    const b = this.player.body;
    const reach = 0.45 * H;
    let best: Usable | null = null, bd = Infinity;
    for (const u of this.world.usables) {
      if (u.unless && this.flags.has(u.unless)) continue;
      // During an active Prize Court bout, suppress all ring/board prompts (incl. prow-stair under the Lion's back);
      // only the west Hall exit doors remain reachable if the player chooses to leave and cancel the bout.
      if (this.court.busy && u.id !== "court-doors") continue;
      if (b.x < u.x0 - reach || b.x > u.x1 + reach || b.y < u.y0 - reach || b.y - b.h > u.y1 + reach) continue;
      // the thing she stands in front of wins over a neighbour whose centre is nearer
      const edge = b.x < u.x0 ? u.x0 - b.x : b.x > u.x1 ? b.x - u.x1 : 0;
      const d = edge * 4 + Math.abs(b.x - (u.x0 + u.x1) / 2) * 0.01;
      if (d < bd) { bd = d; best = u; }
    }
    return best;
  }

  /** F, Enter or a tap on the thing: use what is within reach. */
  use(u: Usable | null = this.near): void {
    if (!u || this.cut || this.tug || this.opening.state === "cine" || this.holding) return;
    // the board and ring stairwell wait while a bout is on; leaving through the Hall doors ends the bout
    if (this.court.busy && u.id !== "court-doors") return;
    if (u.action.kind === "ride") {
      if (this.rides.active) return;
      this.court.cancel();
      const b = this.player.body;
      if (!this.rides.board(u.action.ride, u.action.dir, b)) return;
      this.flags.add(`ride:${u.action.ride}`);
      const [dvx, dvy] = this.rides.direction();
      this.rideVel = [dvx, dvy];
      this.player.facing = Math.abs(dvx) > 1 ? (dvx > 0 ? 1 : -1) : u.action.dir;
      const rideId = u.action.ride;
      const rDef = this.world.rides.find((rd) => rd.id === rideId);
      if (rideId === "kite-line") {
        this.player.ridePose("ride_kite");
        launchFlourish("kite-line", { x: b.x, y: b.y, facing: this.player.facing as 1 | -1 }, this.vfx, {
          reducedMotion: this.feel.reducedMotion,
        });
        this.feel.sound("tink", 0.55);
      } else if (rDef?.slide) this.player.ridePose(this.rides.slope() > 0.32 ? "ride_flume_steep" : "ride_flume");
      this.frozen = Math.max(this.frozen, 2);
      this.syncRidingHud();
      this.feel.sound("lift-start", 1);
      return;
    }
    if (u.action.kind === "door") {
      const a = u.action;
      if (a.needs && !this.flags.has(a.needs)) {
        this.onUse({ ...u, action: { kind: "say", text: a.closed ?? "It does not open from this side." } });
        return;
      }
      if (a.opens) this.setFlag(a.opens, true);
      this.court.cancel();
      const id = u.action.to;
      const to = this.world.spawns.find((sp) => sp.id === id);
      if (to) {
        if (id === "lift-top" || id === "lift-low") this.feel.sound("lift-start", 0.85);
        this.cut = { t: 0, to, title: u.action.title };
      }
      return;
    }
    if (u.id === "tsuji-shrine" || u.id === "peak-shrine") {
      const lifeSp = this.spriteById.get(u.id === "peak-shrine" ? "peak-shrine-life" : "tsuji-shrine-life");
      const shrineH = typeof lifeSp?.p?.h === "number" ? lifeSp.p.h : (u.id === "peak-shrine" ? 174 : 186);
      ringTempleBell(u, this.vfx, { shrineH, reducedMotion: this.feel.reducedMotion });
      this.feel.sound("shrine.bell", 1);
    }
    this.onUse(u);
  }

  /**
   * The car has docked: she stands on the station's ground again. Up at the top the frame holds
   * a Vista over what she rode through, with its big title (once a visit); moving ends it.
   */
  private arrive(def: WorldDef["rides"][number], dir: 1 | -1): void {
    const b = this.player.body;
    this.flags.delete(`ride:${def.id}`);
    this.rideVel = [0, 0];
    this.syncRidingHud();
    this.player.posed("still");
    const stepOut = alightOffset(def.id, dir, H);
    if (stepOut !== 0) {
      b.x += stepOut;
      this.player.facing = dir;
    }
    b.grounded = false;
    b.vy = 0;
    // (from a hair above, so a station's ground a pixel off the car's floor still takes her)
    b.y -= 4;
    this.collision.move(b, 0, 8);
    this.lastSafe = [b.x, b.y];
    this.frozen = Math.max(this.frozen, 6);
    this.waitRelease = true;
    const rideKey: "silk-line" | "flume" | "kite-line" = def.id === "kite-line" ? "kite-line" : def.splash ? "flume" : "silk-line";
    dismountFlourish(rideKey, { x: b.x, y: b.y, facing: this.player.facing as 1 | -1 }, this.vfx, {
      surface: this.collision.lastSurface,
      reducedMotion: this.feel.reducedMotion,
    });
    if (rideKey === "flume") {
      this.feel.sound("splash", 1);
      this.camera.shake(3, 12);
    } else if (rideKey === "kite-line") {
      this.feel.sound("land", 0.8);
      this.feel.sound("tink", 0.52);
    } else {
      this.feel.sound("lift-dock", 1);
      this.feel.sound("tink", 0.42);
    }
    if (dir === 1 && def.top) {
      const t = def.top;
      this.vista = { zoom: 0.5, x: t.x, y: t.y, anchor: t.anchor, t: t.secs, pin: t.pin };
      if (t.title && !this.entered.has(`title:${def.id}`)) {
        this.entered.add(`title:${def.id}`);
        this.titles.show(t.title, true, false, t.titleAfter ?? "back", t.titleFrac ?? 0.9);
      }
    }
  }

  /** The usable thing under a frame point (touch: object taps win). */
  usableAt(fx: number, fy: number): Usable | null {
    const cam = this.camera.state();
    const xf = planeXf(cam, 1);
    const x = (fx - xf.offX) / xf.s, y = (fy - xf.offY) / xf.s;
    const b = this.player.body;
    for (const u of this.world.usables) {
      if (u.unless && this.flags.has(u.unless)) continue;
      if (this.court.busy && u.id !== "court-doors") continue;
      if (x >= u.x0 && x <= u.x1 && y >= u.y0 - H && y <= u.y1 && Math.abs(b.x - (u.x0 + u.x1) / 2) < 4 * H) return u;
    }
    return null;
  }

  /** A door is a scene cut: fade, move, fade back in on the other side (with its entrance shot). */
  private cutTick(): void {
    const c = this.cut;
    if (!c) return;
    if (c.t === 0) {
      // Pre-warm destination tiles across the 16-tick fade-to-black so arrival never flashes sky holes.
      this.prefetchCam(this.camForSpot(c.to.x, c.to.y, c.to.facing), false, 1, ["play", "back", "front"]);
    }
    if (c.t === 16 && !this.manual && this.loading && (c.hold ?? 0) < 18) {
      c.hold = (c.hold ?? 0) + 1;
      this.frozen = Math.max(this.frozen, 2);
      this.fadeCut = 1;
      return;
    }
    c.t++;
    this.frozen = Math.max(this.frozen, 2);
    if (c.t === 16) {
      this.spawnAt(c.to, true);
      if (c.to.id === "lift-top" || c.to.id === "lift-low") {
        const lb = this.player.body;
        dismountFlourish("waterwheel-lift", { x: lb.x, y: lb.y, facing: this.player.facing as 1 | -1 }, this.vfx, {
          surface: this.collision.lastSurface,
          reducedMotion: this.feel.reducedMotion,
        });
        this.feel.sound("lift-dock", 0.9);
        this.feel.sound("tink", 0.45);
      }
      if (c.to.y >= INTERIOR_Y && !this.entered.has(`vista:${c.to.id}`)) {
        // the held Vista entrance shot of an indoors-grand room (about 2.5 s; moving ends it)
        this.entered.add(`vista:${c.to.id}`);
        const room = this.world.places.find((p) => c.to.x >= p.x0 && c.to.x <= p.x1 && p.y0 !== undefined && c.to.y >= p.y0);
        if (room && room.vista !== undefined) {
          this.vista = { zoom: 0.5, x: (room.x0 + room.x1) / 2, y: room.vista, anchor: 0.82, t: 2.5 };
          this.camera.snap(this.player.body.x, this.player.body.y, this.framing(), c.to.facing);
          if (this.shown) this.prefetchCam(this.camera.state(), true, 0);
        }
      }
    }
    this.fadeCut = c.t < 16 ? c.t / 16 : Math.max(0, 1 - (c.t - 16) / 18);
    if (c.t >= 34) {
      this.cut = null;
      this.fadeCut = 0;
    }
  }

  /** Computes the snapped camera state for an upcoming destination (door cut or falling landing track). */
  private camForSpot(x: number, y: number, facing: 1 | -1): CamState {
    const has = (fl: string): boolean => (fl === "opening" ? false : this.flags.has(fl));
    let f = framingAt(this.world.tracks, x, has, y);
    if (!f.bounds && y < INTERIOR_Y) f = { ...f, bounds: [0, this.world.w] };
    const sc = this.scratchCam;
    sc.W = this.r.iw;
    sc.H = this.r.ih;
    sc.reducedMotion = this.camera.reducedMotion;
    sc.snap(x, y, f, facing);
    return sc.state();
  }

  private static readonly COURT_SPRITES = ["champion", "bao", "gong", "stands", "court-tier-crowd-life", "court-tier-strings", "glint", "install-bar", "champion-hp"] as const;

  /** Pre-warms every pose of the Prize Court cast & champion so stagger/bow/out never fall back to idle frame 0. */
  private warmCourtSprites(cam: CamState): void {
    if (cam.W <= 0 || cam.H <= 0) return;
    let queued = false;
    for (const id of TesuGame.COURT_SPRITES) {
      const def = this.spriteById.get(id);
      if (def && this.sprites.warm(def, cam, this.manual)) queued = true;
    }
    if (queued && !this.manual && !this.isScrollPaused()) this.store.pump(6, 24);
  }

  /** Queues visible tiles for `cam` center-out and dispatches them to workers immediately. */
  private prefetchCam(cam: CamState, immediate: boolean, priBase = 0, planes: readonly PlaneId[] = PLANE_IDS): void {
    if (cam.W <= 0 || cam.H <= 0) return;
    for (const id of planes) {
      const lv = this.levelOf(cam, id);
      const { tx0, tx1, ty0, ty1 } = this.tileSpan(cam, id, lv, 0, cam.H);
      const cxT = (tx0 + tx1) / 2, cyT = (ty0 + ty1) / 2;
      const planePri = planePriority(id);
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          const pri = priBase + planePri + Math.hypot(tx - cxT, ty - cyT) * 0.5;
          if (immediate) this.store.get(id, lv, tx, ty, pri);
          else this.store.want(id, lv, tx, ty, pri);
        }
      }
    }
    if (!this.manual && !this.isScrollPaused()) this.store.pump(this.warpBurst > 0 ? 12 : 6, 24);
  }

  /**
   * (Dex 12-09, pop-in: "same for in the world") the sprites just past the frame's edges have their drawings asked for
   * before they come in (a painted sprite is otherwise painted only once within a quarter frame of the edge, and on a
   * slow machine a fast run reached it first): every sixth tick a frame-wide look beside the frame, on the side she is
   * heading (both sides in turn when still), asks without drawing.
   */
  private aheadCam: CamState = { cx: 0, cy: 0, zoom: 1, anchor: 0.5, horizon: 0.5, W: 1, H: 1 };
  private aheadTurn = 0;
  private warmSpritesAhead(cam: CamState, motion: PrefetchMotion): void {
    if (this.manual || this.holding || this.loading || this.tick % 6 || this.isScrollPaused()) return;
    const side = motion.moveRight ? 1 : motion.moveLeft ? -1 : (this.aheadTurn++ & 1 ? 1 : -1);
    const c = this.aheadCam;
    Object.assign(c, cam);
    c.cx = cam.cx + (side * 0.85 * cam.W) / Math.max(0.05, cam.zoom);
    const a = this.atmosAt(c.cx, c.cy);
    for (const id of PLANE_IDS) {
      this.planeSprites(id, false, c);
      if (!this.spUnder.length && !this.spOver.length) continue;
      const look = this.look(id, a);
      this.sprites.ask(this.spUnder, c, look, this.time);
      this.sprites.ask(this.spOver, c, look, this.time);
    }
  }

  /** Small place names, once each per visit, as she crosses into a place. */
  private placeNames(): void {
    const b = this.player.body;
    const pad = 2 * H;
    let activePlace: string | undefined;
    let activeBig: string | undefined;
    for (const p of this.world.places) {
      if (p.title !== "place" && p.title !== "big") continue;
      const yMin = p.y0 !== undefined ? p.y0 - pad : -Infinity;
      const yMax = p.y1 !== undefined ? p.y1 + pad : (p.y0 === undefined ? INTERIOR_Y : Infinity);
      if (b.x >= p.x0 - pad && b.x <= p.x1 + pad && b.y >= yMin && b.y <= yMax) {
        if (p.title === "place") activePlace = p.name;
        else activeBig = p.name;
      }
      if (this.entered.has(p.id)) continue;
      if (b.x < p.x0 || b.x > p.x1) continue;
      if ((p.y0 !== undefined && b.y < p.y0) || (p.y1 !== undefined && b.y > p.y1)) continue;
      if (p.y0 === undefined && b.y >= INTERIOR_Y) continue;
      this.entered.add(p.id);
      if (this.opening.active) continue;
      // a region's big title (YUEMEN) slams in once a visit, written after the back plane
      if (p.title === "big") this.titles.show(p.name, true, false, "back", 0.6, undefined, true);
      else this.titles.show(p.name, false, b.y >= INTERIOR_Y);
    }
    this.titles.clearPlace(activePlace, activeBig);
  }

  // --- drawing ------------------------------------------------------------

  /**
   * Her: a drawing for what she is doing, or the white box (zhusha/draw.ts), at her drawn height
   * (128 px art, feel.json charScale) on the play plane's transform at every zoom.
   */
  private drawPlayer(cam: CamState, focus: [number, number], mirror: number | null): void {
    if (this.fade >= 1) return;
    const v = this.drawViewBuf;
    v.s = planeXfInto(cam, 1, this.xfPassBuf).s;
    v.focus = focus;
    v.mirror = mirror;
    this.zdraw.draw(this.r, this.player, v);
  }

  /**
   * (engine 10-18) What moves on the play plane, one step of it, in depth order: "back" (her effects behind her, the
   * talisman behind), "art" (her drawing; worker 6: the NPCs), "front" (the talisman in front, her effects in front).
   * `c` and `focus` are the camera of the grid it lands on (the frame, the screen-res layer or the zoomed-out actor
   * buffer, see drawActors): planeXf(c, 1) is the play plane's transform there. The renderer's begin() is done.
   */
  private actorsPass(step: "back" | "art" | "front", c: CamState, focus: [number, number], split = false): void {
    const r = this.r, s = planeXfInto(c, 1, this.xfPassBuf).s;
    // (lane C 10-19) `split`: the screen-res layer's passes, where the sprite effects go with her drawing (her art px
    // at screen res, EFFECTS-CONTRACT.md) instead of with the world-grid back / front steps
    if (step === "back") {
      if (s !== 1) r.setTransform(s, focus);
      if (!split) this.drawFx(c, focus, "back");
      this.vfx.draw(r as unknown as LabRenderer, "back");
      this.vfx.drawAfterimages(r as unknown as LabRenderer);
      this.drawOfuda(c, true);
    } else if (step === "art") {
      // the cast's boxes (or art), then her: the characters stand in front of the play plane's props (engine 10-18:
      // with her on whichever grid she is drawn, so every character's pixels match hers)
      if (split) this.drawFx(c, focus, "back");
      r.setTransform(s, focus);
      this.npcs.drawAuras(r, c, this.time, "back", this.feel.reducedMotion);
      const np = this.npcPlayerBuf;
      np.x = this.player.body.x; np.y = this.player.body.y; np.boutBusy = this.court.busy; np.reducedMotion = this.feel.reducedMotion;
      const v = this.drawViewBuf;
      v.s = s; v.focus = focus; v.mirror = null;
      this.npcs.draw(r, v, this.time, false, np, c);
      r.setTransform(s, focus);
      this.npcs.drawAuras(r, c, this.time, "front", this.feel.reducedMotion);
      if (s !== 1) r.setTransform(s, focus);
      else r.setTransform();
      this.drawPlayer(c, focus, null);
      if (split) this.drawFx(c, focus, "front");
    } else {
      this.drawOfuda(c, false);
      if (s !== 1) r.setTransform(s, focus);
      if (this.rides.active?.def.slide) {
        const b = this.player.body;
        drawFlumeWake(r, b.x, b.y, this.rideVel[0], this.rideVel[1], this.rides.slope(), this.time, this.feel.reducedMotion);
      } else if (this.rides.active?.def.id === "kite-line") {
        const b = this.player.body;
        drawKiteWind(r, b.x, b.y, this.rideVel[0], this.rideVel[1], this.time, this.feel.reducedMotion);
      }
      if (!split) this.drawFx(c, focus, "front");
      this.vfx.draw(r as unknown as LabRenderer, "front");
    }
    r.flush();
    r.setTransform();
  }

  /** (lane C 10-19) The sprite effects of a layer on the play plane's transform of `c` (her art px, her pivot snap). */
  private drawFx(c: CamState, focus: [number, number], layer: "back" | "front", mirror: number | null = null): void {
    if (!this.fx.clock.live.length) return;
    const b = this.player.body, s = planeXfInto(c, 1, this.xfPassBuf).s;
    this.r.setTransform(s, focus, mirror);
    // (zhusha lead 10-20 / qdust 10-21) ground effects dip into the ground with her and stop at its front edge / walls
    let ground = this.fxGroundBuf;
    if (!ground) {
      const col = this.collision;
      ground = {
        dip: this.zdraw.dip, ids: FEEL.draw.groundFx, follow: FEEL.draw.groundFollow, drape: FEEL.draw.groundDrape,
        erode: FEEL.draw.groundErode, erodeSpan: FEEL.draw.groundErodeSpan * H, erodeH: FEEL.draw.groundErodeH * H,
        fine: FEEL.draw.groundDrapeFine, at: (x: number, y: number) => col.groundBelow(x, y)?.y ?? null,
        blocked: col.fxBlocked.bind(col), H,
      };
      this.fxGroundBuf = ground;
    } else {
      ground.dip = this.zdraw.dip;
    }
    const v = this.drawViewBuf;
    v.s = s; v.focus = focus; v.mirror = mirror;
    const ow = this.fxOwnerBuf;
    ow.x = b.x; ow.y = b.y; ow.facing = this.player.facing;
    this.fx.draw(this.r, v, layer, ART_PX, ow, mirror !== null, ground);
    this.r.flush();
  }

  /** (engine 10-18) The actors in the lake's reflection target (world res): her drawing (worker 6: the NPCs). */
  private reflActors(c: CamState, focus: [number, number], mirror: number | null, reflection = true): void {
    const s = planeXfInto(c, 1, this.xfPassBuf).s;
    this.drawFx(c, focus, "back", mirror);
    this.r.setTransform(s, focus, mirror);
    const np = this.npcPlayerBuf;
    np.x = this.player.body.x; np.y = this.player.body.y; np.boutBusy = this.court.busy; np.reducedMotion = this.feel.reducedMotion;
    const v = this.drawViewBuf;
    v.s = s; v.focus = focus; v.mirror = mirror;
    this.npcs.draw(this.r, v, this.time, reflection, np, c);
    this.r.setTransform(s, focus, mirror);
    this.drawPlayer(c, focus, mirror);
    this.drawFx(c, focus, "front", mirror);
    this.r.setTransform(s, focus, mirror);
  }

  /**
   * (lane C 10-19) Whether her drawing goes through the reduction (reducedActors) on a grid that shows the play plane
   * at scale s: zoomed out, or where one of her art px would land under one px of that grid (her 0.88 size on a 1080p
   * screen: 0.66 px), so she is reduced with the feature-keeping rule instead of nearest-neighbour dropping rows.
   */
  private reduceActors(s: number, zoom: number): boolean {
    return ActorLayer.wants(zoom) || s * ART_PX < 1 - 1e-6;
  }

  /**
   * One row of a contact shadow, queued for the renderer's true multiply (renderer.shade): r.rect's opacity is a
   * dither, which drew the shadows as dotted black dashes (Dex 12-09, the figurine bases).
   */
  private shadeRow(x: number, y: number, w: number, a: number): void {
    let slot = this.shadeBuf[this.shadeN];
    if (!slot) { slot = [0, 0, 0, 0, 1]; this.shadeBuf.push(slot); }
    slot[0] = x; slot[1] = y; slot[2] = w; slot[3] = 1; slot[4] = 1 - a;
    this.shadeN++;
  }

  /** Draws one grounded ambient-occlusion shadow ellipse (hoisted out of drawActorShadows to eliminate per-frame closure alloc). */
  private drawShadowEllipse(cx: number, cy: number, rx: number, slope: number, strength: number): void {
    if (strength <= 0.03 || rx < 4) return;
    for (let ti = 0; ti < SHADOW_TIERS.length; ti++) {
      const tier = SHADOW_TIERS[ti]!;
      const dy = tier[0], f = tier[1], a = tier[2] * strength;
      const hw = Math.max(1, Math.round(rx * f));
      const y = Math.round(cy) + dy;
      if (Math.abs(slope) > 0.05) {
        // Segmented slope-following rows so shadows hug Gate Road, Shiraito & Yuemen ramps
        const segs = 4;
        const sw = Math.max(1, Math.ceil((hw * 2) / segs));
        for (let i = 0; i < segs; i++) {
          const sx = Math.round(cx - hw + i * sw);
          const ddx = sx + sw * 0.5 - cx;
          this.shadeRow(sx, Math.round(y + ddx * slope), sw, a);
        }
      } else {
        this.shadeRow(Math.round(cx - hw), y, hw * 2, a);
      }
    }
  }

  /**
   * Grounded ambient-occlusion contact shadows beneath Zhusha, every cast NPC, and Hoài Phố quay
   * props/overhangs (Round 29 Directive 3: physical shading depth preventing flat sticker cut-outs).
 
   * (Dex 12-09) There is no ground lip any more: a 2 px strip in the surface's stock colours, drawn over the soles
   * a few px above where the painted ground begins, it read as a figurine base under everyone ("feet over the ground").
   */
  private drawActorShadows(r: WorldRenderer, cam: CamState): void {
    this.shadeN = 0;
    // 1. Hoài Phố layered quay contact occlusion shadows beneath lantern posts, cargo & shophouse overhangs (viewport-culled)
    if (cam.cy >= 178 * H && cam.cy < INTERIOR_Y) {
      const qy = 196 * H;
      const halfW = (cam.W / Math.max(0.25, cam.zoom)) * 0.65 + 200;
      for (let i = 0; i < HP_LANTERN_X.length; i++) {
        const lx = HP_LANTERN_X[i]!;
        if (Math.abs(lx * H - cam.cx) <= halfW) this.drawShadowEllipse(lx * H, qy + 1, 20, 0, 0.72);
      }
      for (let i = 0; i < HP_CARGO_X.length; i++) {
        const cxH = HP_CARGO_X[i]!;
        if (Math.abs(cxH * H - cam.cx) <= halfW) this.drawShadowEllipse(cxH * H, qy + 1, 30, 0, 0.78);
      }
      for (let i = 0; i < HP_SHOP_X.length; i++) {
        const shX = HP_SHOP_X[i]!;
        if (Math.abs(shX * H - cam.cx) <= halfW) for (let k = 0; k < 3; k++) this.shadeRow(Math.round(shX * H - 115), Math.round(qy - 1) + k, 230, 0.16);
      }
    }

    // 2. Grounded contact occlusion shadows under visible cast NPCs (into the pooled visFeetBuf)
    const feet = this.npcs.groundedFeet(this.time, cam, this.visFeetBuf);
    for (let i = 0; i < feet.length; i++) {
      const f = feet[i]!;
      const slope = this.collision.slopeAt(f.x, f.y);
      const paleCliff = f.id === "kite-master" || f.id === "kite-master-pav";
      const strength = paleCliff ? 1.28 : 1;
      this.drawShadowEllipse(f.x, f.y + 1, Math.max(14, Math.round(f.halfW * (paleCliff ? 1.32 : 1.18))), slope, strength);
    }

    // 3. Zhusha's contact shadow (softly fades & shrinks with altitude when jumping/airborne!)
    if (!this.rides.active && !this.player.anim.hidden) {
      const b = this.player.body;
      const gy = b.grounded ? b.y : this.collision.groundBelow(b.x, b.y - 6)?.y;
      if (gy !== undefined) {
        const alt = Math.max(0, gy - b.y);
        const k = Math.max(0, 1 - alt / (1.8 * H));
        if (k > 0.05) {
          const slope = this.collision.slopeAt(b.x, gy);
          this.drawShadowEllipse(b.x, gy + 1, Math.round(18 * (0.62 + 0.38 * k)), slope, k);
        }
      }
    }
    r.flush();
    if (this.shadeN) r.shade(this.shadeBuf, this.shadeN);
  }

  /** Dynamic zone-aware actor lighting (Hall candlelight, Prow Stair cavern, Shiraito mist, Hoài Phố lanterns, daylight). */
  private actorLighting(): Lighting {
    const b = this.player.body;
    if (b.y >= INTERIOR_Y) return HALL_LIGHT;
    const onStair = this.collision.standingOn?.name === "prow-stair";
    const inTunnel = onStair || (b.x >= 170 * H && b.x <= 185.5 * H && b.y >= 59.8 * H && b.y <= 73 * H);
    if (inTunnel) {
      // Smoothly transition from daylight at the stairwell mouth (y~59.5 H) into deep stone vault shadow (y~62.5 H)
      const depth = clamp01((b.y - 59.2 * H) / (2.8 * H));
      const exitFade = clamp01((b.x - 169.5 * H) / (2.0 * H));
      return mixLighting(DAY, TUNNEL_LIGHT, depth * exitFade);
    }
    if (b.y >= 186 * H) return HOAIPHO_LIGHT;
    if (b.x >= 332 * H && b.x <= 372 * H && b.y >= 94 * H && b.y <= 116 * H) {
      return YUEMEN_LIGHT;
    }
    if (b.x >= 78 * H && b.x <= 172 * H && b.y >= 73 * H && b.y <= 152 * H) {
      const k = clamp01((b.y - 72 * H) / (8 * H)) * clamp01((154 * H - b.y) / (10 * H));
      return mixLighting(DAY, CHASM_LIGHT, k);
    }
    return DAY;
  }

  /** Local environmental point lights (Hall lanterns & Moon Gate sky spill, Prow Stair arches, Hoài Phố lantern posts). */
  private zoneActorLights(base: readonly PointLight[]): PointLight[] {
    const b = this.player.body;
    const out = this.actLightsBuf;
    out.length = 0;
    for (let i = 0; i < base.length; i++) out.push(base[i]!);
    const pool = this.zoneLightPool;
    let pi = 0;
    const pushLight = (x: number, y: number, height: number, radius: number, colour: [number, number, number], intensity: number): void => {
      let l = pool[pi];
      if (!l) { l = { x, y, height, radius, colour, intensity }; pool.push(l); }
      else { l.x = x; l.y = y; l.height = height; l.radius = radius; l.colour = colour; l.intensity = intensity; }
      pi++;
      out.push(l);
    };
    const t = this.time;
    const pulse = (i: number): number => 0.94 + 0.06 * Math.sin(t * 3.8 + i * 1.73);
    if (b.y >= INTERIOR_Y) {
      const fy = 292 * H, gy = fy - 7.2 * H, x0 = 130 * H;
      for (let i = 0; i < HALL_GROUND_LIGHTS.length; i++) {
        const [ox, up, rad, inten] = HALL_GROUND_LIGHTS[i]!;
        pushLight(x0 + ox * H, fy - up * H, 48, rad, LIGHT_HALL_WARM, inten * pulse(i));
      }
      // Open Moon Gate outdoor daylight spill at X(17.85)
      pushLight(x0 + 17.85 * H, fy - 1.9 * H, 64, 290, LIGHT_HALL_SKY, 1.05);
      // Long Gallery upstairs lamps
      for (let i = 0; i < 4; i++) {
        pushLight(x0 + (5.8 + i * 5.2) * H, gy - 2.3 * H, 46, 230, LIGHT_HALL_WARM, 0.92 * pulse(i + 12));
      }
    } else if (b.x >= 168 * H && b.x <= 187 * H && b.y >= 58 * H && b.y <= 76 * H) {
      // Prow Stair vaulted tunnel hanging red-amber lanterns
      for (let i = 0; i < PROW_ARCH_LIGHTS.length; i++) {
        const [ax, ay] = PROW_ARCH_LIGHTS[i]!;
        pushLight(ax * H, ay * H, 34, 190, LIGHT_PROW_AMBER, 1.08 * pulse(i + 20));
      }
    } else if (b.y >= 186 * H) {
      // Hoài Phố street lantern standards along the harbour quay & stilt boardwalk
      const quayY = 196 * H;
      for (let i = 0; i < HP_LANTERN_X.length; i++) {
        const px = HP_LANTERN_X[i]!;
        if (Math.abs(px * H - b.x) > 7 * H) continue;
        pushLight(px * H, quayY - 1.35 * H, 38, 175, LIGHT_HP_CRIMSON, 0.68 * pulse(i + 30));
      }
    } else if (b.x >= 332 * H && b.x <= 372 * H && b.y >= 94 * H && b.y <= 116 * H) {
      // Yuemen night-market lantern poles cast warm golden rim-light onto Black Lotus, Hayate, Hinoe & Zhusha
      for (let i = 0; i < YUEMEN_POLE_LIGHTS.length; i++) {
        const px = YUEMEN_POLE_LIGHTS[i]!;
        const dx = (px - 355) * H;
        const ry = 125 * H - Math.sqrt(Math.max(0, 25 * H * 25 * H - dx * dx));
        pushLight(px * H, ry - 1.55 * H, 42, 220, LIGHT_YUEMEN_GOLD, 0.78 * pulse(i + 50));
      }
    } else if (b.x >= 96 * H && b.x <= 114 * H && b.y < 76 * H) {
      // Kagami east jetty waterwheel lift lantern casts warm amber rim-light onto Zhusha
      pushLight(107.4 * H - 63, 62 * H - 131, 38, 220, LIGHT_LIFT_AMBER, 0.82 * pulse(41));
    }
    return out;
  }

  /**
   * (engine 10-18) The actors in the frame pass. On a screen shown at a whole scale k >= 2 they get their own
   * screen-res layer (render/actors.ts; everything drawn after them goes to the front target, composited over them by
   * the presenter): at play zoom and closer her drawing at screen res, her effects and the talisman on the world grid;
   * zoomed out (lane C 10-19, Dex: "below zoom 1 she and her effects reduce onto HER pixel size, never the world's
   * 2 px grid") all of them reduced from her art density onto that screen-res layer. At k = 1 (1080p) the screen is
   * the frame: reduced onto it zoomed out or where her art px would be under one px (reducedActors), else drawn
   * straight onto it.
   */
  private drawActors(cam: CamState, focus: [number, number], lights: PointLight[]): void {
    const r = this.r, xf = planeXfInto(cam, 1, this.xfScratch);
    const actLight = this.actorLighting();
    const actLights = this.zoneActorLights(lights);
    // the renderer maps x to ((x - camX) - fx) * s + fx: match the play plane exactly
    const camX = (focus[0] * (1 - xf.s) - xf.offX) / xf.s;
    const camY = (focus[1] * (1 - xf.s) - xf.offY) / xf.s;
    const k = r.presenter.rect.scale;
    // (Dex 12-09) the contact shadows first, multiplied straight into the world frame under where everyone will stand:
    // on a 2x screen, or zoomed out, the actors are drawn on a layer of their own, where a multiply has nothing under it
    r.begin(camX, camY, actLight, actLights);
    r.setTransform(xf.s, focus);
    this.drawActorShadows(r, cam);
    r.setTransform();
    const all = (c: CamState): void => {
      this.actorLayerFocusBuf[0] = c.W / 2;
      this.actorLayerFocusBuf[1] = c.anchor * c.H;
      for (let i = 0; i < ACTOR_STEPS.length; i++) this.actorsPass(ACTOR_STEPS[i]!, c, this.actorLayerFocusBuf);
    };
    if (ScreenActors.wants(k) && ActorLayer.wants(cam.zoom)) {
      // zoomed out on a 2x+ screen: reduced onto her own (screen-res) grid
      this.screen.begin(r, cam.W, cam.H, k);
      this.reducedActors(cam, null, actLights, null, all, actLight);
      this.screen.end(r);
      r.begin(camX, camY, actLight, actLights);
      return;
    }
    if (!ScreenActors.wants(k) && this.reduceActors(xf.s, cam.zoom)) {
      this.reducedActors(cam, r.main, actLights, null, all, actLight);
      r.begin(camX, camY, actLight, actLights);
      return;
    }
    if (!ScreenActors.wants(k)) {
      r.begin(camX, camY, actLight, actLights);
      for (let i = 0; i < ACTOR_STEPS.length; i++) this.actorsPass(ACTOR_STEPS[i]!, cam, focus);
      return;
    }
    const sc = screenCamInto(cam, xf, k, this.screenCamBuf);
    const fs = this.actorFocusBuf;
    fs[0] = focus[0] * k;
    fs[1] = focus[1] * k;
    const sk = xf.s * k;
    const sx = (fs[0] * (1 - sk) - xf.offX * k) / sk;
    const sy = (fs[1] * (1 - sk) - xf.offY * k) / sk;
    this.screen.begin(r, cam.W, cam.H, k);
    this.screen.world(r, () => { r.begin(camX, camY, actLight, actLights); this.actorsPass("back", cam, focus, true); });
    this.screen.art(r, () => { r.begin(sx, sy, actLight, actLights); this.actorsPass("art", sc, fs, true); });
    this.screen.world(r, () => { r.begin(camX, camY, actLight, actLights); this.actorsPass("front", cam, focus, true); });
    this.screen.end(r);
    r.begin(camX, camY, actLight, actLights);
  }

  /**
   * (engine 10-18) Wider than play zoom (or where her art px would be under one frame px), what moves on the play plane
   * (her, her effects, the talisman) is drawn at her art density into the actor layer (lane C 10-19: one layer px per
   * art px; `draw` gets the layer's camera), then reduced onto `target` on the frame's grid, or (target null) onto the
   * screen-res actor layer begun for this frame (her own grid, k x the frame's), the reduction anchored to her feet
   * (render/reduce.ts). `mirror`: the reflection's waterline row.
   */
  private reducedActors(cam: CamState, target: Target | null, lights: PointLight[], mirror: number | null, draw: (c: CamState) => void, lighting: Lighting = DAY): void {
    const r = this.r, xf = planeXfInto(cam, 1, this.xfScratch), b = this.player.body;
    const view = this.actorViewBuf;
    view.cx = (cam.W / 2 - xf.offX) / xf.s;
    view.cy = (cam.H / 2 - xf.offY) / xf.s;
    // (rfinish 10-21) R's nuke and its pall fill the frame while she is hidden in them: the layer covers the whole view
    // (and for as long as the nuke or its pall is drawn: the reveal, a control back in the smoke)
    const fit = this.player.r.bigFx();
    const her = this.actorHerBuf;
    her[0] = b.x;
    her[1] = b.y - H;
    const c = this.actors.begin(r, cam, view, her, Math.max(1, 1 / ART_PX), fit);
    // the renderer maps x to ((x - camX) - f) * s + f: match the layer's play-plane transform about the pass's focus
    const lx = this.actors.xf;
    const fx = c.W / 2, fy = c.anchor * c.H;
    r.begin((fx * (1 - lx.s) - lx.offX) / lx.s, (fy * (1 - lx.s) - lx.offY) / lx.s, lighting, lights);
    draw(c);
    this.actors.end(r);
    const anchor = this.actorAnchorBuf;
    anchor[0] = b.x;
    anchor[1] = b.y;
    if (target) {
      r.bindTarget(target, false);
      this.actors.composite(cam.W, cam.H, xf, anchor, mirror);
      return;
    }
    const k = r.presenter.rect.scale;
    const sxf = this.actorScaledXfBuf;
    sxf.s = xf.s * k;
    sxf.offX = xf.offX * k;
    sxf.offY = xf.offY * k;
    this.screen.reduced(r, () => this.actors.composite(cam.W * k, cam.H * k, sxf, anchor, null));
  }

  /** The light at a point: neighbouring atmos entries blend across their `blend` widths (atmos-blend.ts). */
  private atmosAt(x: number, y: number): AtmosDef {
    return blendAtmos(this.world.atmos, x, y, INTERIOR_Y);
  }

  private look(id: PlaneId, a: AtmosDef): PlaneLook {
    const sp = PLANES[id];
    // (round 5) a place may keep its own haze on a plane (Kagami's mid plane keeps its darks)
    let out = this.planeLooks.get(id);
    const haze = hexRgb(a.haze);
    const fade = a.fades?.[id] ?? sp.fade;
    const grade = a.grade ?? DEFAULT_GRADE;
    if (!out) {
      out = { haze, fade, ink: INK_RGB, inkAmt: sp.ink, grade };
      this.planeLooks.set(id, out);
    } else {
      out.haze = haze;
      out.fade = fade;
      out.inkAmt = sp.ink;
      out.grade = grade;
    }
    return out;
  }

  /**
   * Tiles of a plane covering frame rows [ya, yb), at the level for the current zoom.
   * Requests what is missing; draws the last complete level underneath until it lands.
   */
  /** The plate level a plane is drawn at for this camera. */
  private levelOf(cam: CamState, id: PlaneId): number {
    return levelOfPlane(cam, id, this.levels.get(id)!);
  }

  /** The tiles of a plane at level lv covering frame rows [ya, yb). */
  private tileSpan(cam: CamState, id: PlaneId, lv: number, ya: number, yb: number): { level: number; tx0: number; tx1: number; ty0: number; ty1: number } {
    return tileSpanOf(cam, id, lv, ya, yb);
  }

  private planeQuads(cam: CamState, id: PlaneId, ya: number, yb: number, a: AtmosDef, prefetch: boolean, motion?: PrefetchMotion, reflecting = false, skipQueue = false): PlaneDraw {
    const rate = PLANES[id].rate;
    const xf = planeXfInto(cam, rate, this.xfQuadsBuf);
    // (round 6, the critic's E3/S9) at the catch's 2x the sky's, far and mid planes' plates sit on
    // the frame's 2 px art cells like everything near (painted at half the density for it), as
    // their sprites already do (render/sprites.ts)
    // (round 7, density) and the back plane's: at the catch it stood at 1.45x its play density, so its
    // art px landed on 1 and 2 px cells in turn (the massif's face and falls a patchwork beside the
    // lake's 2 px); every plane behind the lake now shares the 2 px cell, the near planes the 1 px
    const level = this.levelOf(cam, id);
    let pool: TileQuad[];
    let outDraw: PlaneDraw;
    if (reflecting) {
      pool = this.reflQuadPool;
      outDraw = this.reflPlaneDraw;
    } else {
      pool = this.mainQuadPools.get(id)!;
      if (!pool) this.mainQuadPools.set(id, (pool = []));
      outDraw = this.planeDraws.get(id)!;
      if (!outDraw) {
        outDraw = { quads: [], look: this.look(id, a), complete: true, level };
        this.planeDraws.set(id, outDraw);
      }
    }
    const quads = outDraw.quads;
    quads.length = 0;
    let poolIdx = 0;
    let complete = true;
    const pushQuad = (tx: number, ty: number, k: number, layer: number, right: number, down: number, diag: number): void => {
      let q = pool[poolIdx];
      if (!q) {
        q = { x0: 0, y0: 0, x1: 0, y1: 0, layer: 0, ax: 0, ay: 0, k: 1, off: [0, 0], right: -1, down: -1, diag: -1 };
        pool[poolIdx] = q;
      }
      poolIdx++;
      q.x0 = tx * TILE * k + xf.offX;
      q.y0 = ty * TILE * k + xf.offY;
      q.x1 = (tx + 1) * TILE * k + xf.offX;
      q.y1 = (ty + 1) * TILE * k + xf.offY;
      q.layer = layer;
      q.ax = tx * TILE;
      q.ay = ty * TILE;
      q.k = k;
      q.off![0] = xf.offX;
      q.off![1] = xf.offY;
      q.right = right;
      q.down = down;
      q.diag = diag;
      quads.push(q);
    };
    const add = (lv: number, mark: boolean): void => {
      const k = xf.g / lv;
      const span = this.tileSpan(cam, id, lv, ya, yb);
      const { tx0, tx1, ty0, ty1 } = span;
      const cxT = (tx0 + tx1) / 2, cyT = (ty0 + ty1) / 2;
      const planePri = planePriority(id);
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          const pri = planePri + Math.hypot(tx - cxT, ty - cyT) * 0.25 + (mark ? 0 : 10);
          const doQueue = mark && !skipQueue;
          const layer = doQueue ? this.store.get(id, lv, tx, ty, pri) : this.peek(id, lv, tx, ty);
          if (layer === -1 && mark) complete = false;
          if (layer < 0) continue;
          // (engine 10-18) zoomed out between levels the plate is reduced onto the frame's grid, a footprint reaching
          // into the right / lower neighbours (render/reduce.ts)
          const red = k < 0.999;
          pushQuad(
            tx, ty, k, layer,
            red ? this.peek(id, lv, tx + 1, ty) : -1,
            red ? this.peek(id, lv, tx, ty + 1) : -1,
            red ? this.peek(id, lv, tx + 1, ty + 1) : -1,
          );
        }
      }
      if (prefetch && mark && motion) {
        for (const [tx, ty, pri] of prefetchRequests(span, planePri, motion)) {
          this.store.want(id, lv, tx, ty, pri);
        }
      }
    };
    add(level, true);
    if (!complete) {
      const prev = this.lastLevel.get(id);
      if (prev !== undefined && prev !== level) {
        const scratch = this.reflQuadScratch;
        scratch.length = 0;
        for (let i = 0; i < quads.length; i++) scratch.push(quads[i]!);
        quads.length = 0;
        add(prev, false);
        for (let i = 0; i < scratch.length; i++) quads.push(scratch[i]!);
      }
    } else this.lastLevel.set(id, level);
    outDraw.look = this.look(id, a);
    outDraw.complete = complete;
    outDraw.level = level;
    return outDraw;
  }

  /** A tile's layer if it is already painted at that level (never requests). */
  private peek(id: PlaneId, lv: number, tx: number, ty: number): number {
    return this.store.peek(id, lv, tx, ty);
  }

  private activeWater(cam: CamState): Water | null {
    if (cam.cy >= INTERIOR_Y) return null;
    // the water nearest the camera: its near extent in x, and its height (Kagami's lake and
    // Hoài Phố's harbour lie one above the other)
    let best: Water | null = null, d = Infinity;
    for (const w of this.world.waters) {
      const x0 = Math.min(w.x0, w.fx0 ?? w.x0), x1 = Math.max(w.x1, w.fx1 ?? w.x1);
      const span = cam.W / Math.min(1, cam.zoom) / 0.06;
      if (cam.cx + span < x0 || cam.cx - span > x1) continue;
      const dd = (cam.cx < w.x0 ? w.x0 - cam.cx : cam.cx > w.x1 ? cam.cx - w.x1 : 0) + Math.abs(cam.cy - w.y);
      if (dd < d) { d = dd; best = w; }
    }
    return best;
  }

  render(): void {
    this.syncRidingHud();
    const r = this.r, gl = r.gl;
    const cam = this.camera.state();
    if (this.prevCam) {
      const dx = cam.cx - this.prevCam[0], dy = cam.cy - this.prevCam[1];
      if (Math.hypot(dx, dy) > 4 * H) {
        this.camVel[0] = 0;
        this.camVel[1] = 0;
      } else {
        this.camVel[0] = dx;
        this.camVel[1] = dy;
      }
      this.prevCam[0] = cam.cx;
      this.prevCam[1] = cam.cy;
    } else {
      this.prevCam = [cam.cx, cam.cy];
    }
    const pb = this.player.body;
    const motion = prefetchMotion(this.rides.direction(), pb.vx, pb.vy, pb.grounded, this.cloudDrop, this.cloudSpeed, this.camVel[0], this.camVel[1]);
    const uploadCap = this.holding && this.warming && !this.isScrollPaused()
      ? 12
      : tileUploadCap(this.loading || this.warpBurst > 0, !!this.cut, !!this.rides.active, motion.fastMove);
    const maxBusy = this.loading || this.warpBurst > 0 ? 12 : this.holding && this.warming ? 8 : 6;
    if (this.warpBurst > 0) this.warpBurst--;
    if (this.manual) this.store.drain();
    else if (!this.isScrollPaused()) this.store.pump(maxBusy, uploadCap);
    this.sprites.newFrame();
    this.store.frame++;
    const W = cam.W, Hf = cam.H;
    const a = this.atmosAt(cam.cx, cam.cy);
    const hz = cam.horizon * Hf;
    // (round 5: the glowing sun's core is small and bright, its bloom does the rest; at the catch's 2x
    // the same size on the frame)
    const sunPx: [number, number, number] = a.sun ? [a.sun[0] * W, a.sun[1] * Hf, a.glow ? 8 : 9] : [0, 0, 0];
    // (the fall loop, round 1) under the opening's black bars the sun keeps its place in the frame the player sees,
    // never sliced by the top bar: as far down the visible frame as it sits in the whole one
    if (a.sun && this.opening.active) {
      const bar = barsAt(this.opening.T, this.feel.reducedMotion, startT(this.opening.way)) * (BEATS.ui.bars.vh / 100) * Hf;
      sunPx[1] = bar + a.sun[1] * (Hf - 2 * bar);
    }
    const sky0 = hexRgb(a.sky[0]), sky1 = hexRgb(a.sky[1]), sky2 = hexRgb(a.sky[2]);
    // the banded sky and the sun's bloom, where the place has them (cells of two px at the catch's 2x)
    let glow: SkyGlow | undefined;
    if (a.glow && a.glow.strength > 0) {
      const gb = this.skyGlowBuf;
      gb.radius = a.glow.radius * Hf;
      gb.strength = a.glow.strength;
      gb.colour = hexRgb(a.glow.colour);
      gb.cell = cam.zoom >= 1.9 ? 2 : 1;
      gb.plain = a.glow.plain;
      glow = gb;
    }
    const water = this.activeWater(cam);
    const draws = this.planeDraws;
    let allComplete = true;
    for (const id of PLANE_IDS) {
      // Round 82/83 (W-HUNT-82-02 / W-HUNT-83-01): Suppress off-screen prefetch during post-teleport warpBurst so all workers
      // finish 100% of visible on-screen tiles (incl. left-edge `mid`/`back`/`near` tx=-3) inside 350ms!
      const pd = this.planeQuads(cam, id, 0, Hf, a, !this.manual && this.warpBurst === 0, motion, false);
      if (!pd.complete) allComplete = false;
    }
    if (allComplete && this.warpBurst > 0) this.warpBurst = 0;
    this.warmSpritesAhead(cam, motion);
    // Pre-warm Kagami & Hoai Pho boardwalk sprites at active zoom so planks never starve behind tiles.
    if (!this.holding && (this.tick % 12 === 0 || !this.shown)) this.warmJettyWalkwaySprites(cam);
    // Pre-warm all Prize Court actor/champion frames on court entry or during a bout so dramatic poses
    // (stagger frame 6, ceremonial bow frame 7, unmasked performers frame 8) never fall back to idle frame 0.
    if (this.court.busy || (pb.x >= 166 * H && pb.x <= 198 * H && pb.y < 80 * H)) {
      this.warmCourtSprites(cam);
    }
    // During steep falls, look ahead along upcoming camera tracks (e.g. Shiraito Village zoom=0.5 or
    // Hoài Phố zoom=1.0) so zoom-level switches already have warm play+back tiles on landing!
    if (!this.manual && !this.isScrollPaused()) {
      if (!pb.grounded && motion.moveDown && this.tick % 3 === 0) {
        const lookY = pb.y + (this.cloudDrop ? 30 * H : 16 * H);
        const landCam = this.camForSpot(pb.x, lookY, this.player.facing as 1 | -1);
        if (Math.abs(Math.log(landCam.zoom / Math.max(0.05, cam.zoom))) > 0.15) {
          this.prefetchCam(landCam, false, 6, ["play", "back"]);
        }
      }
      // Dispatch newly queued visible tiles on the exact same frame (Round 81 W-HUNT-81-01: honor maxBusy during warpBurst!).
      if (this.store.pending > 0) this.store.pump(maxBusy, uploadCap);
    }
    // the world shows once its plates are in and its rendered giants have a frame to show
    const wasLoading = this.loading;
    this.loading = !allComplete || (this.sprites.waiting > 0 && this.tick < 60 * 20);
    if (wasLoading && !this.loading) performance.mark("tesu:first-scene");
    // the first scene is in: the rest of the opening's plates stream in behind it while it waits for the press
    // (asked again if the frame changes size: the set is the frame's)
    if (!this.loading && (this.holding || (this.opening.active && this.opening.T < BEATS.ui.handBack))) this.startWarm();
    if (!this.loading) this.shown = true;
    // (engine 10-18, loading) until the first scene is in, a frame only asks for what it needs (plates, the reflection's
    // rows, sprite frames) and draws nothing: the world is not shown while it loads, and a drawn frame there cost the
    // page's thread and GPU a whole scene per animation frame, beside the website's "dex"
    if (this.loading && !this.shown && !this.manual) {
      this.syncColdLoader();
      if (water) {
        for (const id of PLANE_IDS) {
          if (id === "near") continue;
          const m = rowOf(cam, PLANES[id].rate, water.y);
          if (m >= Hf + 2) continue;
          // Round 83 (W-HUNT-83-01): While post-warp direct visible tiles are still painting, draw already-cached
        // reflection tiles (`peek`) without queuing new reflection jobs that starve direct `mid`/`back`/`near` workers!
        const pd = this.planeQuads(cam, id, Math.max(-Hf * 3, 2 * m - Hf), m + 1, a, false, undefined, true, this.warpBurst > 0 && !allComplete);
          this.planeSprites(id, true, cam, m);
          this.sprites.draw(this.spUnder, cam, pd.look, this.time, m, false, true);
          this.sprites.draw(this.spOver, cam, pd.look, this.time, m, false, true);
        }
      }
      for (const id of PLANE_IDS) {
        this.planeSprites(id, false, cam, null);
        this.sprites.draw(this.spUnder, cam, draws.get(id)!.look, this.time, null, false, true);
        this.sprites.draw(this.spOver, cam, draws.get(id)!.look, this.time, null, false, true);
      }
      return;
    }
    const z = cam.zoom;
    const xfPlay = planeXfInto(cam, 1, this.xfPlayBuf);
    const focus = this.focusBuf;
    focus[0] = W / 2;
    focus[1] = cam.anchor * Hf;
    // the sprite renderer maps x to ((x - camX) - fx) * s + fx: match the play plane exactly
    const s4 = xfPlay.s;
    const camX = (focus[0] * (1 - s4) - xfPlay.offX) / s4, camY = (focus[1] * (1 - s4) - xfPlay.offY) / s4;
    const b = this.player.body;
    const lights = this.vfx.pointLights();

    // banks of fog lying on the water at a background plane's waterline (the place's `fog`):
    // drawn over that plane and the water at its depth, behind every nearer plane, and mirrored
    // in the lake's reflection target
    // (round 6: a layer marked `behind` lies behind its plane's land instead, drawn before it)
    const fogOn = (id: PlaneId, mirrored: boolean, behind = false): void => {
      if (!water || !a.fog) return;
      for (const f of a.fog) {
        if (f.plane !== id || f.density <= 0 || (f.behind ?? false) !== behind) continue;
        const rate = PLANES[id].rate, xf = planeXfInto(cam, rate, this.xfScratch);
        const fd = this.fogDrawBuf;
        fd.wl = rowOf(cam, rate, water.y);
        fd.g = xf.g;
        fd.offX = xf.offX;
        fd.drift = -this.time * (f.drift ?? 1.5) * (this.feel.reducedMotion ? 0.25 : 1);
        fd.density = f.density;
        fd.height = f.height;
        fd.apron = f.apron ?? f.height * 0.5;
        fd.roll = f.roll ?? 0.6;
        fd.size = f.size ?? 260;
        fd.foot = f.foot ?? 0;
        fd.pools = f.pools;
        fd.cover = f.cover;
        fd.veils = f.veils;
        fd.cell = cam.zoom >= 1.9 ? 2 : 1;
        fd.colour = hexRgb(f.colour ?? a.haze);
        fd.mirrored = mirrored;
        this.atmos.drawFog(W, Hf, fd);
      }
    };

    // --- the reflection target
    let wlPlay = Hf;
    if (water) {
      wlPlay = rowOf(cam, 1, water.y);
      r.bindTarget(this.refl, true, CLEAR_BLACK);
      this.atmos.drawSky(W, Hf, hz, sky0, sky1, sky2, sunPx, true, glow);
      for (const id of PLANE_IDS) {
        if (id === "near") continue;
        const m = rowOf(cam, PLANES[id].rate, water.y);
        if (m >= Hf + 2) continue;
        // Round 83 (W-HUNT-83-01): While post-warp direct visible tiles are still painting, draw already-cached
        // reflection tiles (`peek`) without queuing new reflection jobs that starve direct `mid`/`back`/`near` workers!
        const pd = this.planeQuads(cam, id, Math.max(-Hf * 3, 2 * m - Hf), m + 1, a, false, undefined, true, this.warpBurst > 0 && !allComplete);
        fogOn(id, true, true);
        // (loop r002) `under` sprites before the plate, so its opaque art hides them (the Walker behind the far karst)
        this.planeSprites(id, true, cam, m);
        if (this.spUnder.length) this.sprites.draw(this.spUnder, cam, pd.look, this.time, m, this.manual);
        if (pd.quads.length) this.planes.draw(pd.quads, pd.look, W, Hf, m);
        if (this.spOver.length) this.sprites.draw(this.spOver, cam, pd.look, this.time, m, this.manual);
        fogOn(id, true);
        if (id === "play" && this.reduceActors(s4, cam.zoom)) {
          // (engine 10-18) zoomed out (lane C 10-19: or her art px under one world px): the reflection is the actors'
          // reduced drawing, mirrored
          this.reducedActors(cam, this.refl, this.zoneActorLights(lights), wlPlay, (c) => this.reflActors(c, [c.W / 2, c.anchor * c.H], null), this.actorLighting());
        } else if (id === "play") {
          r.begin(camX, camY, this.actorLighting(), this.zoneActorLights(lights));
          r.setTransform(s4, focus, wlPlay);
          gl.blendColor(0, 0, 0, 0.05);
          gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.CONSTANT_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          if (cam.zoom < 2.6) this.reflActors(cam, focus, wlPlay);
          r.flush();
          gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          r.setTransform();
        }
      }
    }

    // --- the frame
    r.bindTarget(r.main, true, CLEAR_BLACK);
    // (the opening's fall) high in the sky the eye-level row lies below the frame: the sky keeps its gradient over
    // the frame (deep above, paler toward the haze below), never one flat fill
    this.atmos.drawSky(W, Hf, Math.min(hz, Hf * 1.04), sky0, sky1, sky2, sunPx, false, glow);
    // (the fall loop) the deep sky of the fall over it while the camera is high (its altitude: the frame's middle
    // above her feet), easing into this sky as it comes down through the deck
    if (this.opening.active && this.opening.T < BEATS.her.walkFrom) {
      const lift = ((cam.anchor - 0.5) * Hf) / cam.zoom / H;
      this.fallSky.draw(W, Hf, fallSkyOf(lift, hz, sky0, sky1, sky2, sunPx, glow ? [glow.radius, glow.strength, 0] : [Hf * 0.26, 0.5, 0], glow?.colour ?? [1, 0.945, 0.847]));
      // (fall loop r1, integration) only snapshot skyCopy once fallAir() actually renders (T >= 0.28, non-way-4, full motion)
      // — saves a wasted full-screen framebuffer blit on every frame of the Click-to-Ofuda transition!
      if (this.opening.way !== "bottom" && !this.feel.reducedMotion && this.opening.T >= 0.28) {
        this.veils.skyShot(r.main);
      }
    }
    const eye = eyeY(cam);
    // the lake is a flat plane: each band of its rows sits between two planes' waterlines,
    // so it is drawn in slices, each in front of the planes behind it
    const wl = (id: PlaneId): number => (water ? rowOf(cam, PLANES[id].rate, water.y) : Hf);
    const waterRows = this.waterRowsBuf;
    waterRows[0] = 0; waterRows[1] = 0;
    let feet: [number, number] | undefined;
    let sun: [number, number, number, number] | undefined;
    if (water) {
      this.waterExtBuf[0] = water.x0; this.waterExtBuf[1] = water.x1;
      this.waterExtBuf[2] = water.fx0 ?? water.x0; this.waterExtBuf[3] = water.fx1 ?? water.x1;
      this.waterDepthBuf[0] = water.near; this.waterDepthBuf[1] = water.far;
      if (water.shore) {
        this.waterFeetBuf[0] = wl("back");
        this.waterFeetBuf[1] = 0;
        feet = this.waterFeetBuf;
      }
      if (a.water?.sun && a.sun) {
        this.waterSunBuf[0] = sunPx[0]; this.waterSunBuf[1] = sunPx[1];
        this.waterSunBuf[2] = a.water.sun[0]; this.waterSunBuf[3] = a.water.sun[1];
        sun = this.waterSunBuf;
      }
      const wb = this.waterDrawBuf;
      wb.hz = hz; wb.eye = eye; wb.wy = water.y; wb.z = z; wb.cx = cam.cx; wb.lens = 1; wb.focus = focus;
      wb.ext = this.waterExtBuf; wb.depth = this.waterDepthBuf; wb.rows = waterRows;
      wb.time = this.time;
      wb.deep = hexRgb(a.water?.deep ?? "#1f5a60");
      wb.body = hexRgb(a.water?.body ?? "#3f8f8a");
      wb.shallow = hexRgb(a.water?.shallow ?? "#bfe0dc");
      wb.haze = hexRgb(a.haze);
      wb.glint = hexRgb(a.water?.glint ?? "#fffbe8");
      wb.still = water.kind === "lake" ? 1 : 0.4;
      wb.mirror = a.water?.mirror;
      wb.cell = a.water?.near && cam.zoom >= 1.9 ? 2 : 1;
      wb.near = a.water?.near;
      wb.hold = waterHolds(cam, water);
      wb.shore = water.shore;
      wb.feet = feet;
      wb.lip = a.water?.lip;
      wb.sun = sun;
      wb.look = a.water?.look;
      wb.edge = a.water?.edge;
    }
    const waterBase = water ? this.waterDrawBuf : null;
    const mistRgb = hexRgb(a.mistColour);
    const mist = (rate: number, strength: number, drift: number): void => {
      if (!water || a.mist <= 0) return;
      const row = rowOf(cam, rate, water.y);
      const band = this.mistBandBuf[0];
      band.row = row - 4 * Math.max(Math.min(1, z), 0.3);
      band.half = 26 * Math.max(0.45, planeXfInto(cam, rate, this.xfScratch).g);
      band.density = a.mist * strength;
      band.drift = drift;
      this.atmos.drawMist(W, Hf, this.mistBandBuf, mistRgb, this.time, cam.cx * rate);
    };
    let waterFrom = 0;
    const waterTo = (row: number): void => {
      const to = Math.min(Hf, Math.ceil(row));
      if (waterBase && to > waterFrom) {
        waterRows[0] = Math.max(0, Math.floor(waterFrom));
        waterRows[1] = to;
        this.atmos.drawWater(W, Hf, this.refl.color.tex, waterBase);
      }
      waterFrom = Math.max(waterFrom, to);
    };
    for (const id of PLANE_IDS) {
      const d = draws.get(id)!;
      if (id === "far") fogOn("sky", false);
      if (id === "mid") {
        waterTo(wl("mid"));
        mist(PLANES.far.rate, 1, 4);
        fogOn("far", false);
      }
      if (id === "back") {
        waterTo(wl("back"));
        mist(PLANES.mid.rate, 0.75, 7);
        fogOn("mid", false);
      }
      if (id === "play") {
        waterTo(wl("play"));
        fogOn("back", false);
      }
      if (id === "front") {
        // her and her effects (on the frame, on the screen-res layer, or reduced when zoomed out: drawActors), then
        // the near water over the play plane's underwater parts
        this.drawActors(cam, focus, lights);
        r.setTransform();
        this.motes.draw(r, cam, 1);
        if (cam.cy >= INTERIOR_Y) this.hallMotes.draw(r, cam, 1);
        else if (cam.cx >= 134 * H && cam.cx <= 178 * H && cam.cy < 85 * H) this.palaceMotes.draw(r, cam, 1);
        else if (cam.cx >= 365 * H && cam.cy < 92 * H) this.alpineMotes.draw(r, cam, 1);
        if (cam.cy >= 178 * H && cam.cy < INTERIOR_Y) {
          this.lanternMotes.draw(r, cam, 1);
          if (cam.cx >= 68 * H && cam.cx <= 212 * H && cam.cy >= 180 * H) this.canalMotes.draw(r, cam, 1);
        }
        else if (cam.cx >= 74 * H && cam.cx <= 176 * H && cam.cy >= 74 * H && cam.cy < 176 * H) this.chasmMotes.draw(r, cam, 1);
        else if (cam.cx >= 330 * H && cam.cx <= 376 * H && cam.cy >= 90 * H && cam.cy <= 122 * H) this.yuemenMotes.draw(r, cam, 1);
        if ((this.court.celebrating || this.court.state === "bow" || this.court.state === "out") && cam.cx >= 170 * H && cam.cx <= 200 * H && cam.cy < 85 * H) {
          this.celebrationMotes.draw(r, cam, 1);
        }
        r.flush();
        waterTo(Hf);
      }
      // (fall loop r1) the fall's haze at its depth: the bank behind the far karsts, the ribbon, the air under the deck
      if (this.opening.active && this.opening.T < BEATS.her.walkFrom) this.veils.haze(W, Hf, fallHaze(this.opening.T, this.opening.way, this.feel.reducedMotion, id, cam, water ? water.y : null), sunPx);
      if (id === "near" && z > 1.6) continue;
      // (round 6, the integration) the near plane is not drawn in the close band; coming into the
      // pull-back it dissolves in over zoom 1.6 to 1.45 instead of popping in whole in one frame (the
      // pull-back's dark near corner stands in the frame there). (round 7) By clumps of its own art
      // cells anchored to the plane, the frame's foot first (render/planes.ts SHOW_GLSL), not the
      // round-6 ordered dither that read as a checker mesh half-way.
      const nearXf = id === "near" && z > 1.45 ? planeXfInto(cam, PLANES.near.rate, this.xfScratch) : null;
      const look = nearXf ? { ...d.look, show: (1.6 - z) / 0.15, showAt: [nearXf.offX, nearXf.offY, nearXf.g] as [number, number, number] } : d.look;
      fogOn(id, false, true);
      // (loop r002) `under` sprites before the plate, so its opaque art hides them (the Walker behind the far karst)
      this.planeSprites(id, false, cam, null);
      if (this.spUnder.length) this.sprites.draw(this.spUnder, cam, look, this.time, null, this.manual);
      if (d.quads.length) this.planes.draw(d.quads, look, W, Hf);
      if (this.spOver.length) this.sprites.draw(this.spOver, cam, look, this.time, null, this.manual);
      // Animated 1:1 white-jade rushing water ribbon seated flush inside Yuemen's cedar flume trough (behind Zhusha)
      if (id === "play" && this.flumePts && cam.cx > 315 * H) {
        r.begin(camX, camY, DAY, lights);
        r.setTransform(s4, focus);
        drawFlumeRibbon(r, cam, this.flumePts, this.time, this.feel.reducedMotion);
        r.flush();
        r.setTransform();
      }
      // banks of mist lying in valleys at this depth (pre-bucketed once by plane)
      const planeMists = this.mistsByPlane.get(id);
      if (planeMists?.length) {
        const band = this.mistBandBuf[0];
        const span = this.mistSpanBuf;
        const drift = this.feel.reducedMotion ? 1.25 : 5;
        for (let i = 0; i < planeMists.length; i++) {
          const m = planeMists[i]!;
          const xf = planeXfInto(cam, m.rate, this.xfScratch);
          const fx0 = m.x0 * m.rate * xf.g + xf.offX, fx1 = m.x1 * m.rate * xf.g + xf.offX;
          if (fx1 < 0 || fx0 > W) continue;
          band.row = m.y * m.rate * xf.g + xf.offY;
          band.half = m.half * m.rate * xf.g;
          band.density = m.density;
          band.drift = drift;
          span[0] = fx0;
          span[1] = fx1;
          this.atmos.drawMist(W, Hf, this.mistBandBuf, mistRgb, this.time, cam.cx * m.rate, span);
        }
      }
      // a big title written into the landscape after its plane (nearer planes pass in front)
      this.titles.draw(W, Hf, id);
      if (id === "back" || id === "near") {
        r.begin(camX, camY, DAY, lights);
        this.motes.draw(r, cam, id === "back" ? 0.6 : 1.3);
        r.flush();
      }
    }
    // the opening's fall: fog layers in front of the camera, sweeping up past it as it comes down (opening/sky.ts)
    // the paper near the lens first: the fog in front of the camera passes over it (lane F, rev 6)
    this.drawLensOfuda(cam);
    // (fall loop r1) the pass reads the frame under it (the paper's point keeps a hole of sky round it; the sun lights it)
    if (this.opening.active && this.opening.T < BEATS.her.walkFrom) {
      r.flush();
      const pp = this.paperPose, pxf = planeXfInto(cam, 1, this.xfPassBuf);
      const paper: [number, number] | null = pp ? [((pp.pts[0]![0] + pp.pts[11]![0]) / 2) * pxf.s + pxf.offX, ((pp.pts[0]![1] + pp.pts[11]![1]) / 2) * pxf.s + pxf.offY] : null;
      this.veils.draw(r.main, W, Hf, fallAir(this.opening.T, W, Hf, this.opening.way, this.feel.reducedMotion, paper, sunPx));
    }
    this.drawCeiling(cam);
    this.drawWadingMeniscus(cam);
    this.drawGongWaves(cam);
    this.drawPrompt(cam);
    this.syncWhisperOverlay(cam);
    this.drawHint(cam);
    this.titles.draw(W, Hf);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    void b;
    this.presentFadeBuf[3] = this.loading && this.tick < 2 ? 1 : Math.max(this.fade, this.cutFade * 0.85, this.fadeCut);
    r.present({
      impact: this.feel.impact,
      zoom: 1 + this.camera.punch,
      view: 1,
      focus,
      fade: this.presentFadeBuf,
      bars: this.player.r.bars,
      overlay: false,
      layers: this.screen.take(),
    });
  }

  /** Updates smooth fade-in/out for the single closest canon NPC's box-free floating lore whisper. */
  private updateWhisper(): void {
    const suppressed = this.panelOpen || !!this.rides.active || this.opening.active || this.holding || !!this.cut || !!this.tug || this.fade > 0.1;
    if (suppressed || this.court.busy) {
      this.whisper = null;
      return;
    }
    const b = this.player.body;
    let nearUsable: { x: number; y: number } | null = null;
    if (this.near) {
      const [px, py] = promptAnchor(this.near, H);
      this.nearAnchorBuf.x = px;
      this.nearAnchorBuf.y = py;
      nearUsable = this.nearAnchorBuf;
    }
    const q = this.whisperQueryBuf;
    q.x = b.x;
    q.y = b.y;
    q.vx = b.vx;
    q.boutBusy = false;
    q.suppressed = false;
    q.nearUsable = nearUsable;
    const pick = this.npcs.activeWhisper(this.time, q);
    const instant = this.feel.reducedMotion;
    if (pick) {
      if (this.whisper && this.whisper.id === pick.id) {
        this.whisper.x = pick.x;
        this.whisper.y = pick.y;
        this.whisper.text = pick.text;
        this.whisper.alpha = instant ? 1 : Math.min(1, this.whisper.alpha + 0.12);
      } else {
        this.whisper = { id: pick.id, text: pick.text, x: pick.x, y: pick.y, alpha: instant ? 1 : 0.16 };
      }
    } else if (this.whisper) {
      this.whisper.alpha = instant ? 0 : Math.max(0, this.whisper.alpha - 0.12);
      if (this.whisper.alpha <= 0.01) this.whisper = null;
    }
  }

  /** Projects active NPC whisper to CSS viewport coordinates for main.ts's box-free #stage overlay. */
  private syncWhisperOverlay(cam: CamState): void {
    if (!this.onWhisper) return;
    const w = this.whisper;
    const hide = !w || w.alpha <= 0.02 || this.court.busy || !!this.rides.active || this.opening.active || this.holding || !!this.cut || this.panelOpen;
    if (hide) {
      if (this.whisperShown) {
        this.whisperShown = false;
        this.onWhisper(null);
      }
      return;
    }
    const xf = planeXfInto(cam, 1, this.xfPassBuf);
    const pr = this.r.presenter.rect;
    const dpr = typeof window !== "undefined" ? (window.devicePixelRatio || 1) : 1;
    const sx = (pr.x + (w.x * xf.s + xf.offX) * pr.scale) / dpr;
    const sy = (pr.y + (w.y * xf.s + xf.offY) * pr.scale) / dpr;
    this.whisperShown = true;
    this.onWhisper({ id: w.id, text: w.text, sx, sy, alpha: w.alpha });
  }

  /** Syncs the anchored top-center crisp pixel-art Boss HP bar & ROUND START / FIGHT! / VICTORY! banner. */
  private syncCourtHud(): void {
    if (typeof document === "undefined") return;
    const hud = this.court.hudState();
    if (!this.courtHud) {
      if (!hud.active) return;
      const stage = document.getElementById("stage");
      if (!stage) return;
      void import("./panels/panels.ts").then((m) => m.ensurePixelFont());
      this.courtHud = new CourtHud(stage);
    }
    const suppressed = this.panelOpen || this.opening.active || this.holding || !!this.rides.active || !!this.cut;
    this.courtHud.sync(hud, suppressed);
  }

  /** Syncs the standalone /tesu/ crisp stepped pixel cold-load progress bar & CLICK OR PRESS ENTER prompt. */
  private syncColdLoader(): void {
    const loader = this.coldLoader;
    if (!loader) return;
    const waiting = this.awaitingPress || (this.loading && !this.shown);
    const warmP = this.warm ? this.warmProgress() : 0;
    const ready = this.awaitingPress && !this.loading && warmP >= 1;
    const prog = ready ? 1 : this.warm ? 0.25 + 0.75 * warmP : Math.min(0.24, 0.06 + (this.tick % 90) * 0.002);
    const buf = this.coldLoaderSyncBuf;
    buf.visible = waiting;
    buf.progress = prog;
    buf.ready = ready;
    loader.sync(buf);
  }

  /**
   * Draws a crisp 1:1 pixel waterline ripple & meniscus collar around waist-deep wading Zhusha
   * in Hoài Phố's splash pool (189.1..199.1 H, HARBOUR_Y = 197.2 H; 0.0 ms idle cost outside pool).
   */
  private drawWadingMeniscus(cam: CamState): void {
    const b = this.player.body;
    if (this.rides.active || this.player.anim.hidden || this.fade >= 1) return;
    if (b.x < POOL_X_MIN || b.x > POOL_X_MAX || b.y <= POOL_WATER_Y + 3 || b.y >= 199.5 * H) return;
    const xf = planeXfInto(cam, 1, this.xfPassBuf);
    const fx = Math.round(b.x * xf.s + xf.offX);
    const fy = Math.round(POOL_WATER_Y * xf.s + xf.offY);
    if (fx < -48 || fx > cam.W + 48 || fy < -16 || fy > cam.H + 16) return;
    const sub = clamp01((b.y - POOL_WATER_Y) / (0.55 * H));
    const reduced = this.feel.reducedMotion;
    const step = Math.max(1, Math.round(Math.min(2, xf.s)));
    const breathe = reduced ? 0 : Math.round(Math.sin(this.time * 3.4) * 1.4);
    const wake = Math.min(8, Math.round(Math.abs(b.vx) * 1.1));
    const halfW = Math.max(6, Math.round((11 + 5 * sub) * xf.s)) + breathe;
    const r = this.r;
    r.begin(0, 0, DAY, []);
    // 1. Submerged contact shadow hugging Zhusha's waist/legs cleanly at the waterline
    r.rect(fx - halfW, fy + step, halfW * 2, step, MENISCUS_SHADOW, 1, 0.72, true);
    // 2. Stepped jade meniscus body collar across torso width
    r.rect(fx - halfW - step, fy, (halfW + step) * 2, step, MENISCUS_JADE, 1, 0.88, true);
    // 3. Broken sunlit ivory-foam crest dashes (organic pixel highlight clusters, zero solid chalk bar)
    const dashL = Math.max(2, Math.round(halfW * 0.42));
    const dashR = Math.max(2, Math.round(halfW * 0.36));
    const shift = reduced ? 0 : (Math.floor(this.time * 5) % 2) * step;
    r.rect(fx - halfW + shift, fy, dashL, step, MENISCUS_FOAM, 1, 0.94, true);
    r.rect(fx + Math.max(1, halfW - dashR - shift), fy, dashR, step, MENISCUS_FOAM, 1, 0.92, true);
    r.rect(fx - step, fy - step, step * 3, step, MENISCUS_FOAM, 1, 0.78, true);
    // 4. Outer expanding stepped pixel ripple brackets flanking left & right (plus trailing wake when moving)
    const pulse = reduced ? 3 : 2 + Math.floor((this.time * 3.2) % 4);
    const outer = halfW + (pulse + 2) * step;
    const brW = Math.max(2, 3 * step);
    const outerA = reduced ? 0.58 : Math.max(0.28, 0.76 - pulse * 0.11);
    r.rect(fx - outer - brW, fy + step, brW, step, MENISCUS_JADE, 1, outerA, true);
    r.rect(fx + outer, fy + step, brW, step, MENISCUS_JADE, 1, outerA, true);
    if (wake >= 2) {
      const trailDir = b.vx > 0 ? -1 : 1;
      const trailX = fx + trailDir * (halfW + 3 * step + wake);
      r.rect(trailX - brW, fy + step * 2, brW * 2, step, MENISCUS_FOAM, 1, 0.68, true);
    }
    r.flush();
  }

  /** Draws crisp integer-stepped pixel-art Bresenham gong shockwaves (zero anti-aliased vector rings). */
  private drawGongWaves(cam: CamState): void {
    const waves = this.court.gongWaves();
    if (!waves.length) return;
    const xf = planeXfInto(cam, 1, this.xfPassBuf);
    const r = this.r;
    const ivory: [number, number, number] = [1.0, 0.965, 0.83];
    const gold: [number, number, number] = [0.953, 0.741, 0.255];
    const bronze: [number, number, number] = [0.788, 0.451, 0.165];
    const ink: [number, number, number] = [0.09, 0.075, 0.125];
    r.begin(0, 0, DAY, []);
    const plotRing = (cx: number, cy: number, radPx: number, step: number, col: [number, number, number], alpha: number): void => {
      const n = Math.max(1, Math.round(radPx / step));
      let x = n, y = 0, err = 1 - n;
      while (x >= y) {
        const xs = x * step, ys = y * step;
        r.rect(cx + xs, cy + ys, step, step, col, 1, alpha, true);
        r.rect(cx - xs - step, cy + ys, step, step, col, 1, alpha, true);
        r.rect(cx + xs, cy - ys - step, step, step, col, 1, alpha, true);
        r.rect(cx - xs - step, cy - ys - step, step, step, col, 1, alpha, true);
        if (x !== y) {
          r.rect(cx + ys, cy + xs, step, step, col, 1, alpha, true);
          r.rect(cx - ys - step, cy + xs, step, step, col, 1, alpha, true);
          r.rect(cx + ys, cy - xs - step, step, step, col, 1, alpha, true);
          r.rect(cx - ys - step, cy - xs - step, step, step, col, 1, alpha, true);
        }
        y++;
        if (err < 0) err += 2 * y + 1;
        else { x--; err += 2 * (y - x) + 1; }
      }
    };
    for (let i = 0; i < waves.length; i++) {
      const w = waves[i]!;
      const step = Math.max(2, Math.round(w.cell * Math.max(0.75, Math.min(1.5, xf.s))));
      const cx = Math.round((w.x * xf.s + xf.offX) / step) * step;
      const cy = Math.round((w.y * xf.s + xf.offY) / step) * step;
      const rad = Math.max(step * 2, Math.round((w.r * xf.s) / step) * step);
      const a = w.alpha;
      if (w.tier === 0) {
        if (rad > step * 3) plotRing(cx, cy, rad - step * 2, step, bronze, a * 0.78);
        if (rad > step * 2) plotRing(cx, cy, rad - step, step, gold, a);
        plotRing(cx, cy, rad, step, ivory, a);
        // 4 crisp cardinal stepped acoustic diamond notches outside the primary shockwave
        const tickR = rad + step * 2;
        r.rect(cx + tickR, cy - step, step, step * 2, ivory, 1, a, true);
        r.rect(cx - tickR - step, cy - step, step, step * 2, ivory, 1, a, true);
        r.rect(cx - step, cy + tickR, step * 2, step, ivory, 1, a, true);
        r.rect(cx - step, cy - tickR - step, step * 2, step, ivory, 1, a, true);
      } else {
        if (rad > step * 2) plotRing(cx, cy, rad - step, step, ink, a * 0.55);
        plotRing(cx, cy, rad, step, gold, a * 0.92);
      }
    }
    r.flush();
  }

  /** Box-free floating imperial antique-gold F glyph with tight dark-lacquer halo & pulsing diamond chevron. */
  private drawPrompt(cam: CamState): void {
    const u = this.near;
    if (!u || this.cut) return;
    const xf = planeXfInto(cam, 1, this.xfPassBuf);
    const [px, py] = promptAnchor(u, H);
    const fx = Math.round(px * xf.s + xf.offX);
    const bob = this.feel.reducedMotion ? 0 : Math.round(Math.sin(this.time * 4) * 1.5);
    const fy = Math.round(py * xf.s + xf.offY - 18 + bob);
    const r = this.r;
    r.begin(0, 0, DAY, []);
    const halo: [number, number, number] = [0.09, 0.075, 0.125];
    const gold: [number, number, number] = [0.965, 0.775, 0.285];
    const cream: [number, number, number] = [1.0, 0.945, 0.76];
    const pulse = this.feel.reducedMotion ? 0.88 : 0.74 + 0.22 * Math.sin(this.time * 5.2);
    // Tight 1px dark-lacquer halo strictly hugging the 'F' strokes (zero square box!)
    r.rect(fx - 4, fy - 6, 9, 4, halo, 1, 0.88, true);
    r.rect(fx - 4, fy - 2, 7, 4, halo, 1, 0.88, true);
    r.rect(fx - 4, fy + 2, 4, 4, halo, 1, 0.88, true);
    // Luminous pixel 'F' glyph (bright ivory-gold crest + warm imperial gold body)
    r.rect(fx - 3, fy - 5, 2, 10, gold, 1, 1, true);
    r.rect(fx - 3, fy - 5, 7, 2, cream, 1, 1, true);
    r.rect(fx - 3, fy - 1, 5, 2, gold, 1, 1, true);
    // Subtle floating diamond chevron beneath the glyph pointing gently to the interactable
    r.rect(fx - 2, fy + 8, 5, 2, halo, 1, 0.72 * pulse, true);
    r.rect(fx - 1, fy + 8, 3, 1, gold, 1, pulse, true);
    r.rect(fx, fy + 9, 1, 1, cream, 1, pulse, true);
    r.flush();
  }

  state(): Record<string, unknown> {
    const b = this.player.body;
    const cam = this.camera;
    return {
      x: Math.round(b.x), y: Math.round(b.y), xH: +(b.x / H).toFixed(2), yH: +(b.y / H).toFixed(2),
      grounded: b.grounded, vx: +b.vx.toFixed(2), vy: +b.vy.toFixed(2), facing: this.player.facing,
      on: this.collision.standingOn?.name ?? null, surface: this.collision.lastSurface,
      zoom: +cam.zoom.toFixed(4), wantZoom: +cam.wantZoom.toFixed(4), atLevel: cam.atLevel, anchor: +cam.anchor.toFixed(3), horizon: +cam.horizon.toFixed(3),
      muted: this.muted,
      cam: [Math.round(cam.cx), Math.round(cam.cy)], loading: this.loading, fade: +this.fade.toFixed(2), cloudDrop: this.cloudDrop,
      tiles: this.store.stats(), fps: Math.round(this.fps), frame: [this.r.iw, this.r.ih], present: this.r.presenter.rect,
      clip: this.player.anim.role, zhusha: this.player.debug(), slots: this.zdraw.anims.size,
      opening: this.opening.state, T: +this.opening.T.toFixed(3), autoRun: this.opening.autoRun, holding: this.holding, holdView: this.holdView, startedBy: this.startedBy, near: this.near?.id ?? null, cut: !!this.cut,
      warm: this.warm ? `${this.warm.done}/${this.warm.gate} of ${this.warm.gateMax}, ${this.warm.plan.length} planned` : null,
      ofuda: this.paperPose ? [Math.round((this.paperPose.pts[0]![0] + this.paperPose.pts[11]![0]) / 2), Math.round((this.paperPose.pts[0]![1] + this.paperPose.pts[11]![1]) / 2)] : null, paper: this.paper.mode,
      charm: this.warp ? `warp:${this.warp.c.id}` : this.perch ? `perch:${this.perch.c.id}` : null,
      ride: this.rides.active ? { id: this.rides.active.def.id, dir: this.rides.active.dir, t: +this.rides.active.t.toFixed(2) } : null, vista: !!this.vista,
      court: this.court.state_(), hp: this.player.hp, ultCd: this.player.ultCd,
      npcs: this.npcs.proximityState(),
      whisper: this.whisper && this.whisper.alpha > 0.02 ? { id: this.whisper.id, text: this.whisper.text, alpha: +this.whisper.alpha.toFixed(2) } : null,
      props: this.props.state(), airborne: this.props.airborne(), broken: this.props.broken,
      music: { theme: this.sound.regions.playing },
    };
  }

  debugText(): string {
    const s = this.state();
    return Object.entries(s).map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`).join("\n");
  }
}
