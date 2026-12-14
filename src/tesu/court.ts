// The Prize Court's bouts (GDK 5.1): download = bout. The board's panel picks a prize, Bao
// strikes the gong, the champion poofs in (3 s or less), the bout runs, and the champion's
// HP never drops below a sliver except by the visitor's own last press, which starts the
// download inside that very input event (main.ts calls finishPress() from the handler),
// then the hit plays, the champion bows its own bow and poofs out, and a note settles.
//
// One template for every champion: HP and the sliver, the stagger and the finish glint, the
// download handler, the poof in and out, the bow slot and the note. A product authors only
// its look, its entrance, one trademark move and its bow (the ChampionDef below). Nobody
// dies here and she cannot lose: a champion's hit never takes her last point.

import type { HitBox } from "../lab/contracts.ts";
import type { Vfx } from "../lab/engine/vfx.ts";
import { overlap, type WorldBox } from "../lab/game/events.ts";
import type { Zhusha as Player, ZHit } from "./zhusha/controller.ts";
import { downloads, type DownloadEntry, type DownloadFile } from "../site/data/downloads.ts";
import { H } from "./config.ts";
import { gongFrame } from "./art/library/hall/gong.ts";
import { BAO_X, GONG_X, LION_X, RING_SHOW_X0, RING_X1 } from "./world/sections/court-marks.ts";
import type { SpriteDef } from "./world/types.ts";

/** What a bout wins: the product picked on the board and its file (or official home site when externally hosted). */
export interface Prize {
  /** The plaque picked on the Prize Board. */
  picked: DownloadEntry;
  /** The entry that owns the file (the same, or the one it installs through). */
  owner: DownloadEntry;
  /** Direct file hosted/mirrored by dex.place, or null when downloads live on `website`. */
  file: DownloadFile | null;
  /** Official external website presented on victory when `file` is null (e.g. https://yukiai.app). */
  website?: string;
}

/** The direct-download prize for a board plaque, or null when no local/mirrored file exists. */
export function prizeFor(id: string): Prize | null {
  const picked = downloads.find((d) => d.id === id);
  if (!picked) return null;
  const owner = picked.file ? picked : downloads.find((d) => d.id === picked.installedBy);
  if (!owner?.file) return null;
  return { picked, owner, file: owner.file };
}

/**
 * The bout for a board plaque: a direct download prize when one exists, or a challenge bout whose
 * victory slip points to the product's official website (`website`, e.g. https://yukiai.app).
 */
export function boutFor(id: string): Prize | null {
  const direct = prizeFor(id);
  if (direct) return direct;
  const picked = downloads.find((d) => d.id === id);
  if (!picked?.website) return null;
  return { picked, owner: picked, file: null, website: picked.website };
}

/** A champion's own four pieces (and its numbers); everything else is the template's. */
interface ChampionDef {
  /** The product whose file it guards. */
  product: string;
  kind: string;
  hp: number;
  /** Body box relative to its feet, facing right (px). */
  body: { x: number; y: number; w: number; h: number };
  /** Half its length along the floor (keeps it inside the ring). */
  half: number;
  frames: { idle: [number, number]; blink: number; windup: number; move: number; flinch: number; stagger: number; bow: number; out: number; roar?: number; sweep?: number };
  /** Where the glint sits over a staggered champion (facing right). */
  glint: [number, number];
}

/** The Prize Court's guardian champion (guards YUKI's release). Entrance: it installs itself. Moves: Update Pounce, Imperial Roar Shockwave, Sweeping Lunge. */
const LION: ChampionDef = {
  product: "yuki",
  kind: "lion",
  hp: 120,
  body: { x: -170, y: -165, w: 345, h: 165 },
  half: 1.92 * H,
  frames: { idle: [0, 1], blink: 2, windup: 3, move: 4, flinch: 5, stagger: 6, bow: 7, out: 8, roar: 9, sweep: 10 },
  glint: [0.95 * H, -1.35 * H],
};

export interface CourtHost {
  readonly player: Player;
  readonly vfx: Vfx;
  readonly feel: { freeze(ticks: number): void; slowmo?(factor: number, ticks: number): void; sound(id: string, volume?: number): void; readonly reducedMotion?: boolean };
  readonly camera: { shake(amplitude: number, duration: number): void };
  sprite(id: string): SpriteDef;
  setFlag(f: string, on?: boolean): void;
  /** Holds her controls for a number of ticks (the summoning's short cut). */
  freeze(ticks: number): void;
  /** The music's cues (piece 6 wires them to the stems). */
  cue(name: string): void;
  /** The note after the bow: "it's in your downloads". */
  celebrate(prize: Prize): void;
}

type State = "idle" | "gong" | "entrance" | "fight" | "stagger" | "finish" | "bow" | "out";

export type BoutCue = "ROUND START" | "FIGHT!" | "VICTORY!" | null;

/** Quantized stepped pixel-art gong shockwave (drawn on integer world-pixel grid in game.ts). */
export interface GongWave {
  x: number;
  y: number;
  r: number;
  r0: number;
  r1: number;
  t: number;
  duration: number;
  delay: number;
  cell: number;
  tier: 0 | 1;
  alpha: number;
}

/** Zero-allocation HUD snapshot for the anchored top-center pixel Boss HP bar & ROUND START / FIGHT! cue. */
export interface CourtHudState {
  active: boolean;
  showBar: boolean;
  phase: State;
  bossName: string;
  prizeLabel: string;
  hp: number;
  maxHp: number;
  hpFrac: number;
  enraged: boolean;
  staggered: boolean;
  cue: BoutCue;
  cueSub: string;
}

const SLIVER = 0.05;

export class Court {
  state: State = "idle";
  private t = 0;
  private def: ChampionDef = LION;
  private prize: Prize | null = null;
  hp = 0;
  /** The champion's feet, its facing (1 right), a hop's height. */
  private x = LION_X;
  private y = 0;
  private facing = -1;
  private ai = {
    phase: "walk" as "walk" | "windup" | "leap" | "roar_in" | "roar" | "sweep_in" | "sweep",
    t: 0,
    next: 80,
    from: 0,
    to: 0,
    hitHer: false,
    seq: 0,
  };
  /** Travelling jade-gold floor shockwave unleashed by Imperial Roar (jump or dash through it). */
  private shock: { x: number; dir: 1 | -1; t: number; hitHer: boolean } | null = null;
  private enraged = false;
  /** Lingering post-victory celebration timer (ticks) driving golden motes across Prize Court after a win. */
  private celebrationT = 0;
  /** Subtle 1.5-2.5px directional visual micro-nudge on heavy hits (strictly gated off under reducedMotion). */
  private hitNudge = { dx: 0, t: 0 };
  /** Short ring-clamped skid-back impulse when the Lion drops to one knee on stagger (reducedMotion-safe). */
  private staggerSkid = { vx: 0, t: 0, dir: 1 as 1 | -1 };
  private flinch = 0;
  private white = 0;
  private cheer = 0;
  /** Ticks since Bao last struck the gong (null: the gong hangs still). */
  private struck: number | null = null;
  private hits = 0;
  /** Active quantized stepped pixel-art gong shockwaves. */
  private waves: GongWave[] = [];
  private liveWavesBuf: GongWave[] = [];
  private hudBuf: CourtHudState = {
    active: false, showBar: false, phase: "idle", bossName: "IMPERIAL GUARDIAN", prizeLabel: "PRIZE COURT",
    hp: 0, maxHp: LION.hp, hpFrac: 0, enraged: false, staggered: false, cue: null, cueSub: "",
  };

  private host: CourtHost;

  constructor(host: CourtHost) {
    this.host = host;
    this.y = host.sprite("champion").y;
  }

  /** A bout is on (the camera holds on the court, the board waits). */
  get busy(): boolean {
    return this.state !== "idle";
  }

  /** True during the festive post-victory linger window right after a bout win. */
  get celebrating(): boolean {
    return this.celebrationT > 0;
  }

  /** Foes she can lock onto (m1_3, Dex 10-19): the champion's body while it is out and fighting (or staggered). */
  foes(): WorldBox[] {
    return this.state === "fight" || this.state === "stagger" ? [this.bodyBox()] : [];
  }

  /** R is greyed out while the champion is staggered: the finish is one quick hit. */
  get ultLocked(): boolean {
    return this.state === "stagger" || this.state === "finish";
  }

  /** Fighter's west challenger mark inside the drawn red rope ring so she faces the Lion cleanly on every viewport. */
  static readonly CHALLENGER_X = RING_SHOW_X0 + 0.45 * H;
  /** Strict red-rope ring posts horizontal clamp for Zhusha during active combat (gong..finish). */
  static readonly PLAYER_RING_MIN = RING_SHOW_X0 + 0.35 * H;
  static readonly PLAYER_RING_MAX = RING_X1 - 0.35 * H;
  private stepFrom: number | null = null;
  private stepTo = Court.CHALLENGER_X;

  /** True while Zhusha is strictly clamped inside the red-roped Prize Court ring (released on bow/out/idle). */
  get ringActive(): boolean {
    return this.state === "gong" || this.state === "entrance" || this.state === "fight" || this.state === "stagger" || this.state === "finish";
  }

  /** Horizontal bounds [minX, maxX] that keep Zhusha cleanly inside the red-roped ring during active bouts. */
  playerRingBounds(): readonly [number, number] {
    return [Court.PLAYER_RING_MIN, Court.PLAYER_RING_MAX];
  }

  /** Clamps Zhusha's horizontal position inside the red-roped ring while active combat is underway. */
  clampPlayer(p: Player = this.host.player): void {
    if (this.state !== "entrance" && this.state !== "fight" && this.state !== "stagger" && this.state !== "finish" && !(this.state === "gong" && this.stepFrom === null)) {
      return;
    }
    const b = p.body;
    if (b.x < Court.PLAYER_RING_MIN) {
      b.x = Court.PLAYER_RING_MIN;
      if (b.vx < 0) b.vx = 0;
    } else if (b.x > Court.PLAYER_RING_MAX) {
      b.x = Court.PLAYER_RING_MAX;
      if (b.vx > 0) b.vx = 0;
    }
  }

  /** Live quantized pixel-art gong shockwaves for game.ts to render on the world grid (zero per-frame allocations). */
  gongWaves(): readonly GongWave[] {
    this.liveWavesBuf.length = 0;
    for (let i = 0; i < this.waves.length; i++) {
      const w = this.waves[i]!;
      if (w.delay <= 0 && w.t < w.duration) this.liveWavesBuf.push(w);
    }
    return this.liveWavesBuf;
  }

  /** Anchored top-center Boss HP bar & ROUND START / FIGHT! cue snapshot (zero per-frame allocations). */
  hudState(): CourtHudState {
    const s = this.state;
    const h = this.hudBuf;
    const active = s !== "idle" && s !== "out";
    const showBar = s === "entrance" || s === "fight" || s === "stagger" || s === "finish";
    const ownerName = this.prize?.owner?.name ? this.prize.owner.name.toUpperCase() : "PRIZE";
    h.active = active;
    h.showBar = showBar;
    h.phase = s;
    h.bossName = "IMPERIAL GUARDIAN";
    h.prizeLabel = this.prize ? `GUARDING ${ownerName}` : "PRIZE COURT";
    h.maxHp = this.def.hp;
    if (s === "entrance") {
      const k = Math.min(1, this.t / 64);
      h.hp = Math.round(this.def.hp * k);
      h.hpFrac = k;
    } else if (s === "finish" || s === "bow" || s === "out" || s === "idle") {
      h.hp = 0;
      h.hpFrac = 0;
    } else {
      h.hp = this.hp;
      h.hpFrac = Math.max(0, Math.min(1, this.hp / Math.max(1, this.def.hp)));
    }
    h.enraged = s === "fight" && (this.enraged || this.hp < this.def.hp * 0.55);
    h.staggered = s === "stagger";
    if ((s === "gong" && this.t >= 10) || (s === "entrance" && this.t < 54)) {
      h.cue = "ROUND START";
      h.cueSub = this.prize ? `IMPERIAL GUARDIAN · ${ownerName}` : "IMPERIAL GUARDIAN";
    } else if ((s === "entrance" && this.t >= 54) || (s === "fight" && this.t < 50)) {
      h.cue = "FIGHT!";
      h.cueSub = "DEFEND THE RING";
    } else if (s === "finish" || (s === "bow" && this.t < 52)) {
      h.cue = "VICTORY!";
      h.cueSub = this.prize ? `${ownerName} CLAIMED` : "PRIZE CLAIMED";
    } else {
      h.cue = null;
      h.cueSub = "";
    }
    return h;
  }

  /** Spawns quantized stepped pixel-art gong shockwaves centered on GONG_X (zero smooth anti-aliased vector rings). */
  private spawnGongWaves(victory: boolean): void {
    const reduced = !!this.host.feel.reducedMotion;
    const gx = GONG_X, gy = this.y - 1.45 * H;
    this.waves.push({
      x: gx, y: gy, r: 15, r0: 15, r1: reduced ? 108 : victory ? 183 : 168,
      t: 0, duration: reduced ? 24 : 36, delay: 0, cell: 3, tier: 0, alpha: 1,
    });
    if (!reduced) {
      this.waves.push({
        x: gx, y: gy, r: 18, r0: 18, r1: victory ? 231 : 216,
        t: 0, duration: 38, delay: 9, cell: 3, tier: 1, alpha: 1,
      });
    }
  }

  /** Spawns a quantized stepped pixel golden-seal landing wave when the Guardian Lion drops into the ring. */
  private spawnSealWave(cx: number, cy: number): void {
    const reduced = !!this.host.feel.reducedMotion;
    this.waves.push({
      x: cx, y: cy, r: 15, r0: 15, r1: reduced ? 90 : 138,
      t: 0, duration: reduced ? 20 : 28, delay: 0, cell: 3, tier: 0, alpha: 1,
    });
  }

  private tickGongWaves(): void {
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i]!;
      if (w.delay > 0) {
        w.delay--;
        continue;
      }
      w.t++;
      if (w.t >= w.duration) {
        this.waves.splice(i, 1);
        continue;
      }
      const u = w.t / w.duration;
      const ease = 1 - (1 - u) * (1 - u);
      // Quantize radius cleanly to whole pixel cells so the wave steps crisply without fractional shimmer
      w.r = Math.max(w.cell * 2, Math.round((w.r0 + (w.r1 - w.r0) * ease) / w.cell) * w.cell);
      w.alpha = u < 0.72 ? 1 : Math.max(0, 1 - (u - 0.72) / 0.28);
    }
  }

  /** The board's pick: Bao strikes the gong and the champion comes out. */
  summon(prize: Prize): void {
    if (this.busy) return;
    this.prize = prize;
    this.def = LION; // guardian champion for the active release
    this.hp = this.def.hp;
    this.x = LION_X;
    this.clampX();
    this.facing = -1;
    this.ai = { phase: "walk", t: 0, next: 64, from: 0, to: 0, hitHer: false, seq: 0 };
    this.shock = null;
    this.waves.length = 0;
    this.enraged = false;
    this.celebrationT = 0;
    this.hitNudge = { dx: 0, t: 0 };
    this.staggerSkid = { vx: 0, t: 0, dir: 1 };
    this.hits = 0;
    const p = this.host.player;
    if (p.body.x < Court.CHALLENGER_X) {
      this.stepFrom = p.body.x;
      this.stepTo = Court.CHALLENGER_X;
      p.facing = 1;
    } else if (p.body.x > Court.PLAYER_RING_MAX) {
      this.stepFrom = p.body.x;
      this.stepTo = Court.PLAYER_RING_MAX - 0.1 * H;
      p.facing = -1;
    } else {
      this.stepFrom = null;
    }
    this.go("gong");
    this.host.setFlag("bout", true);
    // her R is full at the start of every bout
    this.host.player.ultCd = 0;
    this.host.freeze(30);
  }

  /** She left (through the door): the champion bows out at once, nothing is downloaded. */
  cancel(): void {
    if (!this.busy) return;
    this.shock = null;
    this.waves.length = 0;
    this.enraged = false;
    this.celebrationT = 0;
    this.hitNudge = { dx: 0, t: 0 };
    this.staggerSkid = { vx: 0, t: 0, dir: 1 };
    this.hide();
    this.go("idle");
    this.host.setFlag("bout", false);
  }

  /**
   * The killing blow. Call this from the attack input's own event handler (J, Z, a click,
   * the attack button's release, Q or E): when the champion is staggered it returns the
   * file to download, and the caller starts that download right there, synchronously.
   */
  finishPress(): Prize | null {
    if (this.state !== "stagger" || !this.prize) return null;
    this.staggerSkid.t = 0;
    this.go("finish");
    return this.prize;
  }

  private go(s: State): void {
    this.state = s;
    this.t = 0;
  }

  private hide(): void {
    for (const id of ["champion", "install-bar", "glint", "champion-hp"]) this.host.sprite(id).hidden = true;
  }

  private ringBounds(): [number, number] {
    // Facing-aware clearance inside the drawn red rope posts (RING_SHOW_X0..RING_X1): the Lion's
    // snout/jaws extend ~1.92 H forward in pounce while its rear tail extends ~1.72 H behind, so
    // keeping 1.92 H on the facing side prevents clipping the foreground left post or gong beam.
    const west = this.facing < 0 ? 1.92 * H : 1.72 * H;
    const east = this.facing > 0 ? 1.92 * H : 1.72 * H;
    const lo = RING_SHOW_X0 + west;
    const hi = Math.max(lo, RING_X1 - east);
    return [lo, hi];
  }

  private clampX(): void {
    const [lo, hi] = this.ringBounds();
    this.x = Math.min(hi, Math.max(lo, this.x));
  }

  private bodyBox(): WorldBox {
    const b = this.def.body;
    const x = this.facing > 0 ? this.x + b.x : this.x - (b.x + b.w);
    return { x, y: this.y - this.hopY() + b.y, w: b.w, h: b.h };
  }

  private hopY(): number {
    if (this.ai.phase !== "leap" || this.state !== "fight") return 0;
    const u = Math.min(1, this.ai.t / 36);
    return Math.sin(u * Math.PI) * 1.3 * H;
  }

  /** Full-body martial drop-in altitude during entrance (zero vertical scissor wipe; disabled under reducedMotion). */
  private entranceDropY(): number {
    if (this.state !== "entrance" || this.host.feel.reducedMotion) return 0;
    const dropSpan = 22;
    if (this.t >= dropSpan) return 0;
    const rem = 1 - Math.min(1, this.t / dropSpan);
    return rem * rem * 3.1 * H;
  }

  /** One 60 Hz simulation tick (after her own update). */
  tick(): void {
    this.t++;
    if (this.waves.length) this.tickGongWaves();
    if (this.celebrationT > 0) {
      this.celebrationT--;
      // Gentle staggered post-victory festival petal & ember cascade behind the frosted Victory modal (reducedMotion-safe)
      if (!this.host.feel.reducedMotion && this.celebrationT > 40 && this.celebrationT % 54 === 0) {
        const side = ((this.celebrationT / 54) % 2 === 0 ? -1 : 1) * 1.15 * H;
        const cx = Math.min(RING_X1 - 0.8 * H, Math.max(RING_SHOW_X0 + 0.8 * H, this.x + side));
        const cy = this.y - 1.65 * H;
        this.host.vfx.spawn("feathers", { x: cx, y: cy, facing: side > 0 ? -1 : 1 });
        this.host.vfx.spawn("embers.gold", { x: cx, y: cy + 0.2 * H, facing: 1 });
      }
    }
    if (this.hitNudge.t > 0) this.hitNudge.t--;
    // the gong swings on each strike and settles (env-hall's gong: gongFrame, 12 frames)
    if (this.struck !== null) {
      this.struck++;
      const f = gongFrame(this.struck);
      this.host.sprite("gong").frame = f;
      if (f === 0) this.struck = null;
    }
    const p = this.host.player;
    const s = this.state;
    if (s === "gong") this.tickGong();
    else if (s === "entrance") this.tickEntrance();
    else if (s === "fight") this.tickFight(p);
    else if (s === "stagger") this.tickStagger();
    else if (s === "finish") this.tickFinish();
    else if (s === "bow") {
      if (this.t === 8) {
        // Herald Bao strikes a celebratory victory gong chime with crisp quantized pixel shockwaves
        this.struck = 0;
        this.host.sprite("gong").frame = gongFrame(0);
        this.host.feel.sound("gong");
        this.host.feel.sound("tink", 0.55);
        this.spawnGongWaves(true);
        this.host.camera.shake(2.5, 10);
      }
      if (this.t === 10) {
        // Ceremonial antique-gold laurel/halo crown gleaming briefly above Zhusha as the champion bows (reducedMotion-safe, 0 ms idle cost)
        const reduced = !!this.host.feel.reducedMotion;
        const cx = p.body.x;
        const cy = p.body.y - 1.08 * H;
        this.host.vfx.spawn("ring.halo", {
          x: cx, y: cy, facing: p.facing, layer: "front",
          core: "#fff9dc", colour: "#f4c854", edge: "#b87a1e",
          params: { r0: reduced ? 10 : 8, r1: reduced ? 24 : 34, thickness: 2.5, flat: 0.34, glow: reduced ? 1 : 2, duration: reduced ? 22 : 34 },
        });
        this.host.vfx.spawn("flash.gold", {
          x: cx, y: cy - 4, facing: p.facing, scale: reduced ? 0.52 : 0.72,
          core: "#fffdf0", colour: "#f7d46c", edge: "#c88a24",
        });
        if (!reduced) {
          this.host.vfx.spawn("ring.halo", {
            x: cx, y: cy, facing: p.facing, layer: "front", delay: 8,
            core: "#fff6cc", colour: "#e8b43c", edge: "#9e6416",
            params: { r0: 12, r1: 44, thickness: 1.8, flat: 0.34, glow: 1, duration: 30 },
          });
          this.host.vfx.spawn("embers.gold", {
            x: cx, y: cy - 2, facing: 1,
            colour: "#f7d46c", edge: "#c88a24",
            params: { count: 8, areaW: 44, areaH: 14, speedMin: 0.35, speedMax: 1.1, spread: 140, angle: -90, gravity: -0.015, lifeMin: 26, lifeMax: 44 },
          });
        }
      }
      if (this.t === 15) this.host.feel.sound("tink", 0.42);
      if (this.t === 14 || this.t === 28 || this.t === 42 || this.t === 56) {
        const offs = [-1.45 * H, 0, 1.45 * H, -0.7 * H];
        this.confettiBurst(offs[Math.floor((this.t - 14) / 14)] ?? 0);
      }
      if (this.t >= 66) {
        this.go("out");
        this.host.cue("music:resolve");
      }
    } else if (s === "out") {
      if (this.t === 16 || this.t === 40 || this.t === 64) {
        this.confettiBurst(this.t === 16 ? -1.05 * H : this.t === 40 ? 1.05 * H : 0);
      }
      if (this.t >= 84) {
        const c = this.center();
        this.host.vfx.spawn("burst.big", { x: c[0], y: c[1], facing: 1 });
        this.host.vfx.spawn("feathers", { x: c[0], y: c[1], facing: 1 });
        this.host.vfx.spawn("embers.gold", { x: c[0], y: c[1] - 0.3 * H, facing: 1 });
        this.host.feel.sound("poof");
        this.hide();
        this.host.setFlag(`won-${this.prize!.picked.id}`, true);
        this.host.setFlag("bout", false);
        const prize = this.prize!;
        this.celebrationT = 420;
        this.go("idle");
        this.host.celebrate(prize);
      }
    }
    this.clampPlayer(p);
    this.pose(p);
  }

  /** Festive burst of crimson/gold paper confetti & drifting petals across the Prize Court. */
  private confettiBurst(dx = 0): void {
    const cx = Math.min(RING_X1 - 0.8 * H, Math.max(RING_SHOW_X0 + 0.8 * H, this.x + dx));
    const cy = this.y - 1.55 * H;
    this.host.vfx.spawn("feathers", { x: cx, y: cy, facing: 1 });
    this.host.vfx.spawn("feathers", { x: cx + (dx >= 0 ? -24 : 24), y: cy - 16, facing: -1 });
    this.host.vfx.spawn("embers.gold", { x: cx, y: cy + 0.25 * H, facing: 1 });
    this.host.vfx.spawn("sparks.hit", { x: cx, y: cy + 0.08 * H, facing: 1, scale: 0.78, colour: "#f6cf66" });
    this.host.vfx.spawn("burst.red", { x: cx, y: cy + 0.1 * H, facing: 1, scale: 0.72 });
  }

  private center(): [number, number] {
    return [this.x, this.y - 0.9 * H];
  }

  private tickGong(): void {
    if (this.stepFrom !== null) {
      const u = Math.min(1, this.t / 24);
      const s = u * u * (3 - 2 * u);
      const p = this.host.player;
      p.body.x = this.stepFrom + (this.stepTo - this.stepFrom) * s;
      p.facing = this.stepTo >= this.stepFrom ? 1 : -1;
      if (u >= 1) {
        p.body.x = this.stepTo;
        p.facing = 1;
        this.stepFrom = null;
      }
    }
    if (this.t === 14) {
      // the strike: the gong booms, crisp quantized stepped pixel shockwaves radiate from the bronze gong
      const reduced = !!this.host.feel.reducedMotion;
      const gx = GONG_X, gy = this.y - 1.45 * H;
      this.host.camera.shake(4, 16);
      this.host.vfx.spawn("flash.gold", {
        x: gx, y: gy, facing: 1, scale: reduced ? 1.0 : 1.25,
        core: "#fff9e0", colour: "#f5d272", edge: "#c28d2e",
        light: { colour: "#ffe090", radius: 220, intensity: 1.15, duration: 28, height: 20 },
      });
      this.spawnGongWaves(false);
      this.host.vfx.spawn("embers.gold", {
        x: gx, y: gy, facing: 1,
        params: { count: reduced ? 4 : 10, areaW: 48, areaH: 36, speedMin: 0.4, speedMax: reduced ? 0.9 : 1.5 },
      });
      this.host.feel.sound("gong");
      this.host.feel.sound("tink", 0.52);
      this.host.cue("music:arena");
      this.struck = 0;
      this.host.sprite("gong").frame = gongFrame(0);
    }
    if (this.t >= 30) {
      // the poof: paper scraps, ink and sparks, and the champion starts to install itself
      const c = this.center();
      this.host.vfx.spawn("burst.big", { x: c[0], y: c[1], facing: 1 });
      this.host.vfx.spawn("feathers", { x: c[0], y: c[1], facing: 1 });
      this.host.vfx.spawn("smoke.dark", { x: c[0], y: c[1], facing: 1 });
      this.host.vfx.spawn("embers.gold", { x: c[0], y: c[1], facing: 1 });
      this.host.feel.sound("poof");
      const champ = this.host.sprite("champion");
      champ.hidden = false;
      champ.reveal = 1;
      this.host.sprite("install-bar").hidden = true;
      this.go("entrance");
      this.cheer = 140;
    }
  }

  private tickEntrance(): void {
    // Full-body martial drop-in & golden-seal burst reveal (replaces legacy .exe horizontal install-bar scissor wipe)
    const reduced = !!this.host.feel.reducedMotion;
    const champ = this.host.sprite("champion");
    champ.hidden = false;
    champ.reveal = 1;
    this.host.sprite("install-bar").hidden = true;
    this.host.sprite("champion-hp").hidden = true;
    const landTick = reduced ? 1 : 22;
    if (this.t === 1 && !reduced) {
      this.host.vfx.spawn("flash.gold", { x: this.x, y: this.y - 0.12 * H, facing: -1, scale: 0.95 });
      this.host.vfx.spawn("ring.dust", { x: this.x, y: this.y - 4, facing: 1, colour: "#f6cf66", params: { flat: 0.1 } });
    }
    if (this.t === landTick) {
      // Heavy martial touchdown slam onto the stone ring
      this.host.camera.shake(reduced ? 0 : 4.5, 14);
      this.host.feel.sound("lion-land");
      this.host.feel.sound("installed");
      this.spawnSealWave(this.x, this.y - 0.55 * H);
      this.host.vfx.spawn("flash.gold", {
        x: this.x, y: this.y - 0.85 * H, facing: -1, scale: reduced ? 0.95 : 1.35,
        core: "#fff9e0", colour: "#f5d272", edge: "#c9304f",
      });
      this.host.vfx.spawn("dust.land", { x: this.x, y: this.y, facing: 1 });
      this.host.vfx.spawn("dust.kick", { x: this.x - 0.45 * H, y: this.y, facing: -1, colour: "#dcd4c7" });
      this.host.vfx.spawn("dust.kick", { x: this.x + 0.45 * H, y: this.y, facing: 1, colour: "#dcd4c7" });
      this.host.vfx.spawn("embers.gold", {
        x: this.x, y: this.y - 0.4 * H, facing: 1,
        params: { count: reduced ? 5 : 14, areaW: 110, areaH: 36, speedMin: 0.6, speedMax: reduced ? 1.1 : 2.1 },
      });
      if (!reduced) {
        this.host.vfx.spawn("sparks.hit", {
          x: this.x, y: this.y - 10, facing: -1, scale: 1.15, colour: "#f6cf66", edge: "#d83154",
        });
      }
      this.cheer = Math.max(this.cheer, 120);
    }
    if (this.t === 44) {
      // Challenge roar telegraph just before FIGHT! slams in
      this.host.feel.sound("lion-windup");
      this.host.vfx.spawn("flash.gold", { x: this.x + this.facing * 0.85 * H, y: this.y - 1.15 * H, facing: this.facing, scale: reduced ? 0.8 : 1.15 });
      if (!reduced) {
        this.host.vfx.spawn("embers.gold", { x: this.x + this.facing * 0.85 * H, y: this.y - 1.1 * H, facing: this.facing });
      }
    }
    if (this.t >= 76) {
      champ.reveal = 1;
      this.go("fight");
      this.ai.next = 54;
    }
  }

  private tickFight(p: Player): void {
    const b = p.body;
    const [lo, hi] = this.ringBounds();
    const ai = this.ai;
    const enraged = this.enraged || this.hp < this.def.hp * 0.55;
    ai.t++;
    if (enraged && !this.host.feel.reducedMotion && this.t % 18 === 0) {
      // Restrained crimson-amber mane ember drift when the Imperial Lion is enraged (<55% HP, reducedMotion-safe, 0 ms outside bout)
      this.host.vfx.spawn("embers.gold", {
        x: this.x + this.facing * 0.55 * H, y: this.y - this.hopY() - 1.18 * H, facing: this.facing,
        colour: "#ff7a3c", edge: "#b82a1e",
        params: { count: 1, areaW: 22, areaH: 10, speedMin: 0.35, speedMax: 0.95, spread: 75, angle: -90, gravity: -0.014, lifeMin: 22, lifeMax: 36 },
      });
    }
    if (ai.phase === "walk") {
      this.facing = b.x < this.x ? -1 : 1;
      // a lion-dance shuffle to a respectful distance inside the drawn rope ring (snappier when enraged!)
      const want = Math.min(hi, Math.max(lo, b.x - this.facing * (enraged ? 2.9 : 3.3) * H));
      const d = want - this.x;
      const step = enraged ? 1.55 : 1.1;
      if (Math.abs(d) > 8) this.x += Math.sign(d) * Math.min(Math.abs(d), step);
      if (ai.t >= ai.next) {
        ai.t = 0;
        const dist = Math.abs(b.x - this.x);
        // 3-move festival cadence: rotate Update Pounce, Imperial Roar Shockwave, and Sweeping Lunge
        const mod = ai.seq++ % 3;
        const pick = enraged
          ? (mod === 0 ? "sweep" : mod === 1 ? "roar" : "pounce")
          : (mod === 0 ? "pounce" : mod === 1 ? "roar" : dist < 3.8 * H ? "sweep" : "pounce");
        if (pick === "roar") {
          ai.phase = "roar_in";
          // Sharp imperial inhale halo + golden brow flash so Roar Shockwave reads distinctly from Update Pounce
          this.host.vfx.spawn("ring.halo", { x: this.x + this.facing * 0.9 * H, y: this.y - 1.18 * H, facing: this.facing, scale: 1.15 });
          this.host.vfx.spawn("embers.gold", { x: this.x + this.facing * 0.85 * H, y: this.y - 1.15 * H, facing: this.facing });
          this.host.vfx.spawn("flash.gold", { x: this.x + this.facing * 0.85 * H, y: this.y - 1.2 * H, facing: this.facing, scale: 1.35 });
          this.host.vfx.spawn("ring.small", { x: this.x + this.facing * 0.9 * H, y: this.y - 5, facing: this.facing, params: { r1: 52, thickness: 4, flat: 0.09, glow: 0, duration: 24 } });
          this.host.feel.sound("lion-windup");
        } else if (pick === "sweep") {
          ai.phase = "sweep_in";
          ai.from = this.x;
          ai.to = Math.min(hi, Math.max(lo, this.x + this.facing * Math.min(2.6 * H, Math.max(1.4 * H, dist))));
          // Low-shoulder martial coil tell: crimson slash glint + golden eye flash + rear paw dig dust
          this.host.vfx.spawn("streak.markRed", { x: this.x + this.facing * 0.95 * H, y: this.y - 0.92 * H, facing: this.facing, scale: 1.2 });
          this.host.vfx.spawn("flash.gold", { x: this.x + this.facing * 0.85 * H, y: this.y - 0.9 * H, facing: this.facing, scale: 1.1 });
          this.host.vfx.spawn("sparks.hit", { x: this.x + this.facing * 0.9 * H, y: this.y - 0.85 * H, facing: this.facing });
          this.host.vfx.spawn("dust.kick", { x: this.x - this.facing * 0.55 * H, y: this.y, facing: -this.facing });
          this.host.feel.sound("lion-windup");
        } else {
          ai.phase = "windup";
          ai.to = Math.min(hi, Math.max(lo, b.x - this.facing * 0.6 * H));
          // Flat pixel-crisp landing telegraph seated squarely on the ring deck (never dipping onto the terrace lip)
          // plus a crisp golden flare at the rearing head so the Update Pounce reads cleanly.
          const tx = Math.min(RING_X1 - 0.7 * H, Math.max(RING_SHOW_X0 + 0.7 * H, ai.to));
          this.host.vfx.spawn("ring.small", {
            x: tx, y: this.y - 5, facing: this.facing,
            params: { r1: 58, thickness: 4, flat: 0.08, glow: 0, duration: 28 },
          });
          this.host.vfx.spawn("flash.gold", { x: this.x + this.facing * 0.9 * H, y: this.y - 1.25 * H, facing: this.facing, scale: 1.4 });
          this.host.vfx.spawn("sparks.hit", { x: this.x + this.facing * 0.9 * H, y: this.y - 1.15 * H, facing: this.facing });
          this.host.feel.sound("lion-windup");
        }
      }
    } else if (ai.phase === "windup") {
      // the Update Pounce's tell: it rears up, mouth wide
      if (ai.t >= (enraged ? 28 : 34)) {
        ai.phase = "leap";
        ai.t = 0;
        ai.from = this.x;
        ai.to = Math.min(hi, Math.max(lo, b.x - this.facing * 0.6 * H));
        ai.hitHer = false;
      }
    } else if (ai.phase === "leap") {
      const u = Math.min(1, ai.t / 36);
      this.x = ai.from + (ai.to - ai.from) * (u * u * (3 - 2 * u));
      if (!ai.hitHer && p.dead === 0) {
        const box = this.bodyBox();
        if (p.hurtboxes().some((hb) => overlap(hb, box))) {
          ai.hitHer = true;
          // she cannot lose: a champion never takes her last point
          p.hit(p.hp > 1 ? 1 : 0, this.facing, [4.5, -5]);
        }
      }
      if (ai.t >= 36) {
        ai.phase = "walk";
        ai.t = 0;
        ai.next = enraged ? 56 + Math.floor(Math.random() * 34) : 92 + Math.floor(Math.random() * 52);
        this.host.vfx.spawn("dust.land", { x: this.x, y: this.y, facing: 1 });
        this.host.vfx.spawn("ring.dust", { x: this.x, y: this.y - 4, facing: 1, params: { flat: 0.1 } });
        this.host.camera.shake(3, 10);
        this.host.feel.sound("lion-land");
      }
    } else if (ai.phase === "roar_in") {
      // Imperial Roar / Stomp Shockwave inhale: gathers golden sparks before stamping the court floor
      if (ai.t % 8 === 0) {
        this.host.vfx.spawn("embers.gold", { x: this.x + this.facing * 0.9 * H, y: this.y - 1.1 * H, facing: this.facing });
      }
      if (ai.t >= (enraged ? 24 : 28)) {
        ai.phase = "roar";
        ai.t = 0;
        const sx = this.x + this.facing * 1.1 * H;
        this.shock = { x: sx, dir: this.facing as 1 | -1, t: 0, hitHer: false };
        this.host.vfx.spawn("ring.wide", { x: sx, y: this.y - 6, facing: this.facing, params: { flat: 0.1 } });
        this.host.vfx.spawn("dust.land", { x: sx, y: this.y, facing: this.facing });
        this.host.vfx.spawn("embers.gold", { x: sx, y: this.y - 0.55 * H, facing: this.facing });
        this.host.camera.shake(4.5, 14);
        this.host.feel.sound("lion-land");
        this.cheer = Math.max(this.cheer, 45);
      }
    } else if (ai.phase === "roar") {
      // Hold roaring stomp posture (frame 9) while the jade-gold shockwave rolls across the ring
      if (ai.t >= (enraged ? 28 : 34)) {
        ai.phase = "walk";
        ai.t = 0;
        ai.next = enraged ? 54 + Math.floor(Math.random() * 32) : 88 + Math.floor(Math.random() * 48);
      }
    } else if (ai.phase === "sweep_in") {
      // Sweeping Lunge / Spin-Claw crouch coil
      if (ai.t >= (enraged ? 18 : 22)) {
        ai.phase = "sweep";
        ai.t = 0;
        ai.from = this.x;
        ai.to = Math.min(hi, Math.max(lo, this.x + this.facing * (enraged ? 2.55 : 2.15) * H));
        ai.hitHer = false;
        this.host.vfx.spawn("streak.thrust", { x: this.x + this.facing * 0.9 * H, y: this.y - 0.75 * H, facing: this.facing });
        this.host.vfx.spawn("dust.kick", { x: this.x, y: this.y, facing: -this.facing });
        this.host.feel.sound("lion-windup");
      }
    } else if (ai.phase === "sweep") {
      const span = enraged ? 22 : 26;
      const u = Math.min(1, ai.t / span);
      const ease = 1 - (1 - u) * (1 - u);
      this.x = ai.from + (ai.to - ai.from) * ease;
      const reduced = !!this.host.feel.reducedMotion;
      const nearRope = this.x <= lo + 0.35 * H || this.x >= hi - 0.35 * H;
      if (ai.t % 5 === 0) {
        this.host.vfx.spawn("dust.kick", { x: this.x - this.facing * 0.4 * H, y: this.y, facing: -this.facing });
        this.host.vfx.spawn("sparks.hit", { x: this.x + this.facing * 1.1 * H, y: this.y - 0.65 * H, facing: this.facing });
      }
      if (!reduced && ai.t === span - 3 && nearRope) {
        // Lead-in limestone skid puff & claw spark as the Lion digs in ahead of the red ring rope
        this.host.vfx.spawn("dust.kick", { x: this.x + this.facing * 0.55 * H, y: this.y, facing: this.facing, colour: "#dcd4c7" });
        this.host.vfx.spawn("sparks.hit", {
          x: this.x + this.facing * 0.72 * H, y: this.y - 8, facing: -this.facing,
          scale: 0.84, colour: "#f6cf66", edge: "#d83154",
        });
      }
      if (!ai.hitHer && p.dead === 0 && ai.t >= 3 && ai.t <= span - 3) {
        const box = this.bodyBox();
        if (p.hurtboxes().some((hb) => overlap(hb, box))) {
          ai.hitHer = true;
          p.hit(p.hp > 1 ? 1 : 0, this.facing, [5.2, -3.5]);
        }
      }
      if (ai.t >= span) {
        ai.phase = "walk";
        ai.t = 0;
        ai.next = enraged ? 50 + Math.floor(Math.random() * 30) : 84 + Math.floor(Math.random() * 44);
        this.host.vfx.spawn("dust.land", { x: this.x, y: this.y, facing: this.facing });
        // Crisp limestone brake dust + golden-crimson paw sparks when planting claws at the ring rope / lunge end
        this.host.vfx.spawn("dust.kick", { x: this.x + this.facing * 0.55 * H, y: this.y, facing: this.facing, colour: "#dcd4c7" });
        this.host.vfx.spawn("ring.dust", {
          x: this.x + this.facing * 0.32 * H, y: this.y - 4, facing: this.facing,
          colour: "#dcd4c7", params: { flat: 0.1 },
        });
        this.host.vfx.spawn("sparks.hit", {
          x: this.x + this.facing * 0.74 * H, y: this.y - 8, facing: -this.facing,
          scale: reduced ? 0.72 : nearRope ? 1.06 : 0.84, colour: "#f6cf66", edge: "#d83154",
        });
        if (!reduced && nearRope) {
          this.host.vfx.spawn("dust.kick", { x: this.x - this.facing * 0.35 * H, y: this.y, facing: -this.facing, colour: "#dcd4c7" });
          this.host.vfx.spawn("embers.gold", {
            x: this.x + this.facing * 0.8 * H, y: this.y - 12, facing: -this.facing,
            params: { count: 6, areaW: 36, areaH: 18, speedMin: 0.6, speedMax: 1.8 },
          });
        }
        this.host.camera.shake(2.5, 8);
      }
    }
    this.tickShock(p);
    this.clampX();
    this.takeHits(p);
    this.clampX();
  }

  /** Advances the Imperial Roar's readable horizontal floor shockwave (jumpable & dashable). */
  private tickShock(p: Player): void {
    const sh = this.shock;
    if (!sh) return;
    sh.t++;
    sh.x += sh.dir * (this.enraged ? 8.2 : 6.8);
    if (sh.t % 4 === 1) {
      this.host.vfx.spawn("ring.dust", { x: sh.x, y: this.y - 5, facing: sh.dir, params: { flat: 0.1 } });
      this.host.vfx.spawn("streak.thrust", { x: sh.x, y: this.y - 20, facing: sh.dir, scale: [0.85, 0.65], colour: "#f6cf66" });
      this.host.vfx.spawn("embers.gold", { x: sh.x, y: this.y - 22, facing: sh.dir });
      this.host.vfx.spawn("sparks.hit", { x: sh.x, y: this.y - 14, facing: sh.dir });
    }
    if (!sh.hitHer && p.dead === 0) {
      const waveBox: WorldBox = { x: sh.x - 34, y: this.y - 44, w: 68, h: 44 };
      if (p.hurtboxes().some((hb) => overlap(hb, waveBox))) {
        sh.hitHer = true;
        // she cannot lose: a champion never takes her last point
        p.hit(p.hp > 1 ? 1 : 0, sh.dir, [4.2, -5.2]);
      }
    }
    if (sh.x < RING_SHOW_X0 || sh.x > RING_X1 || sh.t >= 64) this.shock = null;
  }

  /** Her hits on the champion: each hitbox group once per swing; nothing but her press finishes it. */
  private takeHits(p: Player): void {
    const hits = p.hitboxes();
    if (!hits.length) return;
    const box = this.bodyBox();
    for (const { box: hb, hb: h } of hits) {
      // a reach that only breaks props (damage 0) never touches the champion
      if (h.damage <= 0 && h.group !== "r") continue;
      // R's nuke covers the whole court (the seal stamps the ring), wherever the champion is
      const ov = h.group === "r" ? { x: box.x + box.w * 0.3, y: box.y + box.h * 0.3, w: box.w * 0.4, h: box.h * 0.4 } : overlap(hb, box);
      if (!ov) continue;
      const group = h.group ?? `f${p.clip.index}`;
      let set = p.clip.hitGroups.get(group);
      if (!set) p.clip.hitGroups.set(group, (set = new Set()));
      if (set.has(this)) continue;
      set.add(this);
      p.clip.hit = true;
      const inRecovery = this.ai.phase === "walk" && this.ai.t <= 26 && this.ai.seq > 0;
      this.damage(h, p.facing);
      // FX v2's impact slash where it connects (else the stand-in burst)
      // (a dive's comes down onto the floor its blade struck, at the blade: ZHit fxX / fxY)
      const fxHit = (h as ZHit).fxHit, fy = (h as ZHit).fxY ?? ov.y + ov.h / 2, bx = (h as ZHit).fxX;
      const fx = bx === undefined ? ov.x + ov.w / 2 : Math.max(ov.x, Math.min(ov.x + ov.w, bx));
      if (!fxHit || !p.playFx(fxHit, { x: fx, y: fy, facing: p.facing })) this.host.vfx.spawn(h.hitVfx ?? "hit.light", { x: ov.x + ov.w / 2, y: ov.y + ov.h / 2, facing: p.facing });
      // Crisp directional golden-vermilion hit-spark bursts along Zhusha's attack vector (m1_3/m1_4/Q/E impact juice!)
      const sigHit = h.heavy || /^(m1_[34]|skill_q|e_tap|r)/.test(group);
      this.host.vfx.spawn("sparks.hit", {
        x: fx + p.facing * 10, y: fy, facing: p.facing,
        scale: sigHit ? 1.32 : 0.88,
        colour: sigHit ? "#f6cf66" : "#fff2c2",
        edge: sigHit ? "#d83154" : "#f6cf66",
      });
      if (sigHit) {
        this.host.vfx.spawn("flash.gold", { x: fx + p.facing * 8, y: fy - 4, facing: p.facing, scale: 0.95 });
        this.host.vfx.spawn("embers.gold", { x: fx + p.facing * 14, y: fy - 10, facing: p.facing });
        this.host.vfx.spawn("streak.markRed", { x: fx + p.facing * 12, y: fy, facing: p.facing, scale: 0.88 });
      }
      if (inRecovery) {
        // Crisp jade-gold counter-strike sparks accent during the Imperial Lion's post-attack recovery window (reducedMotion-safe)
        const reduced = !!this.host.feel.reducedMotion;
        this.host.vfx.spawn("sparks.hit", {
          x: fx + p.facing * 12, y: fy - 4, facing: p.facing,
          scale: reduced ? 0.85 : 1.18, colour: "#8ef0d0", edge: "#f5cf66",
        });
        if (!reduced) {
          this.host.vfx.spawn("ring.halo", {
            x: fx, y: fy, facing: p.facing, layer: "front",
            core: "#ffffff", colour: "#a2f5dc", edge: "#f5cf66",
            params: { flat: 1, r0: 6, r1: 38, thickness: 2.5, glow: 2, duration: 12 },
          });
        }
        this.host.feel.sound("tink", 0.45);
      }
      if (!this.host.feel.reducedMotion) {
        this.hitNudge = { dx: p.facing * (sigHit ? 2.5 : 1.5), t: 4 };
      }
      if (h.shake) this.host.camera.shake(h.shake.amplitude, h.shake.duration);
      if (this.state !== "fight") return;
    }
  }

  private damage(h: HitBox, dir: number): void {
    const floor = Math.ceil(this.def.hp * SLIVER);
    // R's nuke gets it there in one press; every hit and effect stops at the sliver
    this.hp = h.group === "r" ? floor : Math.max(floor, this.hp - h.damage);
    this.hits++;
    this.white = 2;
    // heavier hits read heavier (Dex 10-19): a longer flinch, and it is shoved back by the blow's weight (the Q's and
    // the E's reach shove it hardest)
    const reach = !!(h as ZHit).brk?.reach;
    this.flinch = h.heavy || reach ? 16 : 10;
    this.cheer = Math.max(this.cheer, 30);
    this.host.feel.freeze(h.hitstop);
    if (this.ai.phase !== "leap" && this.ai.phase !== "sweep") {
      this.x += dir * Math.min(reach ? 40 : h.heavy ? 26 : 10, Math.abs(h.knockback[0]) * 2);
      this.clampX();
    }
    if (!this.enraged && this.hp > floor && this.hp < this.def.hp * 0.55) {
      // Festival Enrage beat (<55% HP): fiery crimson-gold concentric shockwave halos, ember/spark burst & snappier cadence
      this.enraged = true;
      const reduced = !!this.host.feel.reducedMotion;
      const c = this.center();
      this.host.vfx.spawn("flash.red", { x: c[0], y: c[1], facing: 1, scale: reduced ? 1.0 : 1.45 });
      this.host.vfx.spawn("ring.redOut", {
        x: c[0], y: c[1], facing: 1,
        core: "#fff4d2", colour: "#ff485c", edge: "#d99228",
        params: { flat: 1, r0: 16, r1: reduced ? 96 : 148, thickness: 5, glow: 3, duration: reduced ? 18 : 28 },
      });
      if (!reduced) {
        this.host.vfx.spawn("ring.halo", {
          x: c[0], y: c[1], facing: 1, layer: "front", delay: 7,
          core: "#fff6d4", colour: "#f5b842", edge: "#b81d34",
          params: { flat: 1, r0: 20, r1: 196, thickness: 3.5, glow: 2, duration: 32 },
        });
      }
      this.host.vfx.spawn("ring.wide", {
        x: c[0], y: this.y - 8, facing: 1,
        colour: "#ff725c", edge: "#d99228",
        params: { flat: 0.12 },
      });
      this.host.vfx.spawn("embers.gold", {
        x: c[0], y: c[1], facing: 1,
        params: { count: reduced ? 8 : 20, areaW: 110, areaH: 52, speedMin: 0.8, speedMax: reduced ? 1.4 : 2.6 },
      });
      this.host.vfx.spawn("sparks.red", {
        x: c[0], y: c[1], facing: 1,
        params: { count: reduced ? 5 : 14, spread: 240, speedMin: 2.2, speedMax: 5.8 },
      });
      this.host.camera.shake(4, 14);
      this.cheer = Math.max(this.cheer, 120);
    }
    if (this.hp <= floor) {
      this.shock = null;
      this.go("stagger");
      this.ai.phase = "walk";
      const c = this.center();
      const reduced = !!this.host.feel.reducedMotion;
      const skidDir: 1 | -1 = dir >= 0 ? 1 : -1;
      this.host.vfx.spawn("flash.gold", { x: c[0], y: c[1], facing: 1 });
      this.host.vfx.spawn("dust.kick", { x: this.x + skidDir * 0.45 * H, y: this.y, facing: skidDir, colour: "#dcd4c7" });
      this.host.vfx.spawn("ring.dust", { x: this.x, y: this.y - 4, facing: skidDir, colour: "#dcd4c7", params: { flat: 0.1 } });
      this.host.vfx.spawn("sparks.hit", {
        x: this.x + skidDir * 0.5 * H, y: this.y - 8, facing: -skidDir,
        scale: reduced ? 0.72 : 0.96, colour: "#f6cf66", edge: "#d83154",
      });
      this.staggerSkid = reduced ? { vx: 0, t: 0, dir: skidDir } : { vx: skidDir * 4.2, t: 10, dir: skidDir };
      this.host.feel.freeze(10);
      this.host.feel.sound("stagger");
      this.host.cue("music:hush");
    }
  }

  private tickStagger(): void {
    // Short ring-clamped skid-back as the Lion drops to one knee (0 ms idle cost once settled; gated off under reducedMotion)
    if (this.staggerSkid.t > 0 && !this.host.feel.reducedMotion) {
      const prevX = this.x;
      this.x += this.staggerSkid.vx;
      this.clampX();
      this.staggerSkid.vx *= 0.78;
      this.staggerSkid.t--;
      const moved = Math.abs(this.x - prevX);
      if (this.staggerSkid.t === 7 || this.staggerSkid.t === 3) {
        this.host.vfx.spawn("dust.kick", {
          x: this.x - this.staggerSkid.dir * 0.35 * H, y: this.y, facing: this.staggerSkid.dir, colour: "#dcd4c7",
        });
        if (moved > 0.25 || this.staggerSkid.t === 7) {
          this.host.vfx.spawn("sparks.hit", {
            x: this.x + this.staggerSkid.dir * 0.45 * H, y: this.y - 7, facing: -this.staggerSkid.dir,
            scale: 0.76, colour: "#f6cf66", edge: "#d83154",
          });
        }
      }
    }
    // no timer: it sways on one knee and the glint pulses until she presses
  }

  private tickFinish(): void {
    if (this.t === 1) {
      // the hit plays after the download has started: dramatic hitstop + slow-mo impact beat + golden flash + confetti burst
      const c = this.center();
      this.white = 3;
      this.host.vfx.spawn("flash.big", { x: c[0], y: c[1], facing: 1 });
      this.host.vfx.spawn("flash.gold", { x: c[0], y: c[1] - 0.1 * H, facing: 1, scale: 1.45 });
      this.host.vfx.spawn("ring.halo", { x: c[0], y: c[1], facing: 1, scale: 1.25 });
      this.host.vfx.spawn("sparks.hit", { x: c[0], y: c[1], facing: this.host.player.facing, scale: 1.35, colour: "#f6cf66" });
      this.host.vfx.spawn("burst.red", { x: c[0], y: c[1], facing: 1 });
      this.host.vfx.spawn("ring.wide", { x: c[0], y: this.y - 8, facing: 1, params: { flat: 0.12 } });
      this.host.vfx.spawn("feathers", { x: c[0], y: c[1] - 0.35 * H, facing: 1 });
      this.host.vfx.spawn("embers.gold", { x: c[0], y: c[1] - 0.25 * H, facing: 1 });
      this.host.vfx.spawn("smoke.dark", { x: c[0], y: c[1], facing: 1 });
      this.host.feel.freeze(10);
      this.host.feel.slowmo?.(0.35, 20);
      this.host.camera.shake(6.5, 18);
      this.host.feel.sound("finish");
      // the win: the crowd cheers on the killing blow
      this.host.feel.sound("cheer");
      this.cheer = 220;
    }
    if (this.t === 8) {
      this.confettiBurst(-0.65 * H);
      this.confettiBurst(0.65 * H);
    }
    if (this.t >= 28) this.go("bow");
  }

  /** Sets the sprites for this tick: Bao, the stands, the champion, its glint and HP. */
  private pose(p: Player): void {
    const s = this.state;
    const f = this.def.frames;
    const bao = this.host.sprite("bao");
    if (s === "gong") {
      bao.flip = false;
      bao.frame = this.t < 14 ? 2 : 3;
    } else if (s === "bow" && this.t < 24) {
      bao.flip = false;
      bao.frame = this.t < 8 ? 2 : 3;
    } else {
      bao.flip = p.body.x < BAO_X;
      bao.frame = s === "stagger" ? 4 : Math.floor(this.t / 50) % 2;
    }
    const stands = this.host.sprite("stands");
    if (this.cheer > 0) this.cheer--;
    const reduced = !!this.host.feel.reducedMotion;
    if (reduced) {
      stands.frame = s === "stagger" ? 3 : this.cheer > 0 ? 2 : 0;
    } else if (s === "stagger") {
      stands.frame = 3;
    } else if (this.cheer > 0) {
      // Rhythmic live cheering bounce alternating arms-up cheer (2) & swaying excitement (1)
      stands.frame = Math.floor(this.t / 12) % 2 === 0 ? 2 : 1;
    } else if (s === "fight" || s === "entrance" || s === "gong") {
      // Energetic live bout spectator cadence (0 -> 1 -> 2 -> 1) so bleachers never freeze mid-fight
      const beat = Math.floor(this.t / 18) % 4;
      stands.frame = beat === 2 ? 2 : beat === 0 ? 0 : 1;
    } else {
      stands.frame = Math.floor(this.t / 28) % 2;
    }

    const champ = this.host.sprite("champion");
    if (s === "idle" || s === "gong") return;
    this.clampX();
    const [lo, hi] = this.ringBounds();
    const nudgeX = this.hitNudge.t > 0 && !reduced ? this.hitNudge.dx * (this.hitNudge.t / 4) : 0;
    champ.x = Math.min(hi, Math.max(lo, this.x + nudgeX));
    champ.flip = this.facing < 0;
    champ.reveal = 1;
    champ.white = this.white > 0 ? 1 : 0;
    if (this.white > 0) this.white--;
    let fr: number = f.idle[Math.floor(this.t / (this.enraged ? 10 : 14)) % 2]!;
    if (s === "entrance") {
      fr = this.t < 22 && !reduced ? f.move : (this.t >= 44 && this.t < 68) ? (f.roar ?? f.windup) : f.idle[0];
    } else if (s === "fight") {
      if (this.flinch > 0) { fr = f.flinch; this.flinch--; }
      else if (this.ai.phase === "windup" || this.ai.phase === "roar_in" || this.ai.phase === "sweep_in") fr = f.windup;
      else if (this.ai.phase === "leap") fr = f.move;
      else if (this.ai.phase === "roar") fr = f.roar ?? f.windup;
      else if (this.ai.phase === "sweep") fr = f.sweep ?? f.move;
      else if (this.t % 170 > 160) fr = f.blink;
    } else if (s === "stagger" || s === "finish") fr = f.stagger;
    else if (s === "bow") fr = f.bow;
    else if (s === "out") fr = f.out;
    champ.frame = fr;
    champ.y = this.y - this.hopY() - this.entranceDropY();
    const hp = this.host.sprite("champion-hp");
    hp.x = this.x;
    // Keep sprite coordinates synced for tests, while hiding the tiny floating bleacher sliver
    // in favor of the anchored top-center pixel-art Imperial Guardian Boss HP HUD (.boss-hud).
    hp.y = (s === "stagger" || s === "finish") ? this.y - 2.05 * H : champ.y - 2.15 * H;
    hp.hidden = true;
    hp.frame = s === "finish" ? 0 : Math.max(1, Math.round((this.hp / this.def.hp) * 20));
    const g = this.host.sprite("glint");
    g.hidden = s !== "stagger";
    g.x = this.x + (this.facing > 0 ? this.def.glint[0] : -this.def.glint[0]);
    g.y = this.y + this.def.glint[1];
    g.frame = Math.floor(this.t / 8) % 4;
  }

  /** Debug and tests. */
  state_(): { state: State; hp: number; x: number; hits: number; phase: string; enraged: boolean; shock: boolean; celebrating: boolean; hitNudge: number; ringActive: boolean; cue: BoutCue; gongWaves: number } {
    const nudge = this.hitNudge.t > 0 && !this.host.feel.reducedMotion ? +(this.hitNudge.dx * (this.hitNudge.t / 4)).toFixed(2) : 0;
    return {
      state: this.state, hp: this.hp, x: Math.round(this.x), hits: this.hits, phase: this.ai.phase,
      enraged: this.enraged, shock: !!this.shock, celebrating: this.celebrating, hitNudge: nudge,
      ringActive: this.ringActive, cue: this.hudState().cue, gongWaves: this.waves.length,
    };
  }
}
