// The controls card (Dex 10-19: he had "no clue how to dash in game"). The first time she is playable (after the
// opening's hand-back, or at once on a ?at= start) a small card lists her keys, read from the game's own key map so it
// can never disagree with it; it fades after a few seconds or on the first game input (after a short grace, so a key
// already held through the hand-back does not wipe it unread). Holding H, or the "?" in the corner, brings it back.
// On touch the buttons carry their own labels instead (touch.ts), so the card stays away.

import type { Action, KeyMap } from "../lab/engine/input.ts";
import type { CourtHudState } from "./court.ts";

/** What the card lists, in order: a name and the actions whose keys it shows (and keys the map does not hold). */
const ROWS: { what: string; acts: Action[]; extra?: string[] }[] = [
  { what: "move", acts: ["left", "right"] },
  { what: "jump", acts: ["jump"] },
  { what: "attack", acts: ["m1"], extra: ["click"] },
  { what: "dash", acts: ["m2"] },
  { what: "skill", acts: ["skill"] },
  { what: "ofuda", acts: ["e"] },
  { what: "ult", acts: ["ult"] },
  { what: "use", acts: [], extra: ["F"] },
  { what: "mute", acts: [], extra: ["M"] },
];

const ICON_SOUND_ON =
  '<svg viewBox="0 0 14 12" width="14" height="12" aria-hidden="true" shape-rendering="crispEdges">'
  + '<path fill="currentColor" d="M0 4h2v4H0V4Zm2-1h1v6H2V3Zm1-1h1v8H3V2Zm1-1h2v10H4V1Zm4 2h1v1H8V3Zm1 1h1v4H9V4ZM8 8h1v1H8V8Zm3-6h1v1h-1V2Zm1 1h1v6h-1V3Zm-1 6h1v1h-1V9Z"/>'
  + "</svg>";
const ICON_SOUND_MUTE =
  '<svg viewBox="0 0 14 12" width="14" height="12" aria-hidden="true" shape-rendering="crispEdges">'
  + '<path fill="currentColor" d="M0 4h2v4H0V4Zm2-1h1v6H2V3Zm1-1h1v8H3V2Zm1-1h2v10H4V1Zm4 2h2v1H8V3Zm4 0h2v1h-2V3ZM9 4h4v1H9V4Zm1 1h2v2h-2V5ZM9 7h4v1H9V7ZM8 8h2v1H8V8Zm4 0h2v1h-2V8Z"/>'
  + "</svg>";

/** How long the card stays the first time (ms), and the grace before an input may dismiss it. */
const SHOW_MS = 7000;
const GRACE_MS = 1500;

/** A key code as a keycap ("KeyA" -> "A", "ShiftLeft" -> "Shift", the arrows as arrows). */
export function capOf(code: string): string {
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code.startsWith("Shift")) return "Shift";
  const arrows: Record<string, string> = { ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓" };
  return arrows[code] ?? code;
}

/** The card's rows from a key map: each action's keys as caps, letters first, no repeats; actions with no mapped keys are omitted. */
export function controlRows(keys: KeyMap): { what: string; caps: string[] }[] {
  return ROWS.map((r) => {
    const codes = Object.keys(keys).filter((c) => r.acts.some((a) => keys[c]!.includes(a)));
    // letters and Shift / Space before the arrows (the arrows read as a pair after them)
    const caps = [...new Set(codes.map(capOf))].sort((a, b) => Number(/[←→↑↓]/.test(a)) - Number(/[←→↑↓]/.test(b)));
    return { what: r.what, caps: [...caps, ...(r.extra ?? [])] };
  }).filter((r) => r.caps.length > 0);
}

const MUTE_KEY = "tesu:muted";

function readMuted(): boolean {
  try { return typeof localStorage !== "undefined" && localStorage.getItem(MUTE_KEY) === "1"; } catch { return false; }
}

function writeMuted(on: boolean): void {
  try { if (typeof localStorage !== "undefined") localStorage.setItem(MUTE_KEY, on ? "1" : "0"); } catch { /* ignore */ }
}

export class ControlsHint {
  readonly card: HTMLElement;
  readonly button: HTMLButtonElement;
  readonly muteButton: HTMLButtonElement;
  /** When it first showed by itself (null: not yet), and until when that showing lasts. */
  private firstAt: number | null = null;
  private until = 0;
  private held = false;
  private pinned = false;
  private muted = false;
  private onMute?: (muted: boolean) => void;

  constructor(stage: HTMLElement, keys: KeyMap, canvas: HTMLElement, opts?: { onMute?: (muted: boolean) => void }) {
    this.onMute = opts?.onMute;
    const card = document.createElement("div");
    card.className = "controls";
    card.setAttribute("role", "note");
    card.setAttribute("aria-label", "Controls");
    const head = document.createElement("p");
    head.className = "head";
    head.textContent = "controls";
    const list = document.createElement("ul");
    for (const r of controlRows(keys)) {
      const li = document.createElement("li");
      const k = document.createElement("span");
      k.className = "keys";
      for (const c of r.caps) {
        const kbd = document.createElement("kbd");
        kbd.textContent = c;
        k.append(kbd);
      }
      const w = document.createElement("span");
      w.className = "what";
      w.textContent = r.what;
      li.append(k, w);
      list.append(li);
    }
    const again = document.createElement("p");
    again.className = "again";
    again.innerHTML = "hold <kbd>H</kbd> to see this again";
    card.append(head, list, again);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "controls-q";
    button.innerHTML =
      '<svg viewBox="0 0 8 12" width="8" height="12" aria-hidden="true" shape-rendering="crispEdges">'
      + '<path fill="currentColor" d="M2 0h4v1h1v1H1V1h1V0ZM0 2h2v2H0V2Zm6 0h2v2H6V2ZM5 4h2v1H5V4ZM4 5h2v1H4V5ZM3 6h2v2H3V6ZM3 10h2v2H3v-2Z"/>'
      + "</svg>";
    button.title = "Controls (H)";
    button.setAttribute("aria-label", "Controls (or hold H)");
    button.setAttribute("aria-pressed", "false");
    button.hidden = true;
    button.addEventListener("click", (e) => {
      this.pinned = !this.pinned;
      this.until = 0;
      if (e.detail > 0) canvas.focus({ preventScroll: true });
    });
    const muteButton = document.createElement("button");
    muteButton.type = "button";
    muteButton.className = "controls-m";
    muteButton.innerHTML = ICON_SOUND_ON;
    muteButton.title = "Mute audio (M)";
    muteButton.setAttribute("aria-label", "Mute audio (M)");
    muteButton.setAttribute("aria-pressed", "false");
    muteButton.hidden = true;
    muteButton.addEventListener("click", (e) => {
      this.setMuted(!this.muted);
      if (e.detail > 0) canvas.focus({ preventScroll: true });
    });
    stage.append(card, button, muteButton);
    this.card = card;
    this.button = button;
    this.muteButton = muteButton;
    const savedMute = readMuted();
    if (savedMute) this.applyMuted(true, false);
    const isGame = (code: string): boolean => code in keys || code === "KeyF" || code === "Enter";
    window.addEventListener("keydown", (e) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "KeyM" && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        this.setMuted(!this.muted);
        return;
      }
      if (e.code === "KeyH") {
        if (!e.repeat) this.held = true;
        return;
      }
      if (e.code === "Escape") this.pinned = false;
      if (isGame(e.code)) this.dismiss();
    });
    window.addEventListener("keyup", (e) => {
      if (e.code === "KeyH") this.held = false;
    });
    window.addEventListener("blur", () => { this.held = false; });
    canvas.addEventListener("pointerdown", () => this.dismiss());
  }

  /** A game input: the first showing ends (after its grace); a pinned card stays until "?" or Esc. */
  private dismiss(): void {
    if (this.firstAt !== null && performance.now() - this.firstAt > GRACE_MS) this.until = 0;
  }

  /** Instant dismiss on biome teleports / cuts so a half-faded controls card never lingers into the next zone. */
  dismissNow(): void {
    this.until = 0;
    this.pinned = false;
    this.card.classList.remove("on");
  }

  private applyMuted(muted: boolean, persist: boolean): void {
    this.muted = muted;
    this.muteButton.classList.toggle("muted", muted);
    this.muteButton.innerHTML = muted ? ICON_SOUND_MUTE : ICON_SOUND_ON;
    const label = muted ? "Unmute audio (M)" : "Mute audio (M)";
    this.muteButton.title = label;
    this.muteButton.setAttribute("aria-label", label);
    this.muteButton.setAttribute("aria-pressed", String(muted));
    if (persist) writeMuted(muted);
    this.onMute?.(muted);
  }

  setMuted(muted: boolean): void {
    if (muted === this.muted) return;
    this.applyMuted(muted, true);
  }

  get isMuted(): boolean {
    return this.muted;
  }

  /** Every frame: playable = she is in the player's hands and the world is on screen; touch: the touch buttons are up; showMute = speaker pill visibility (stays visible during Opening T=0..38s). */
  tick(now: number, playable: boolean, touch: boolean, showMute = playable): void {
    if (this.firstAt === null && playable && !touch) {
      this.firstAt = now;
      this.until = now + SHOW_MS;
    }
    const on = !touch && playable && (this.held || this.pinned || now < this.until);
    this.card.classList.toggle("on", on);
    this.button.hidden = touch || this.firstAt === null || !playable;
    this.button.classList.toggle("on", on);
    this.button.setAttribute("aria-pressed", String(on));
    this.muteButton.hidden = !showMute;
  }

  /** Debug and tests. */
  get shown(): boolean {
    return this.card.classList.contains("on");
  }
}

const ICON_BOSS_CREST =
  '<svg class="boss-hud__crest" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" shape-rendering="crispEdges">'
  + '<path fill="#f3bd41" d="M2 1h2v2H2V1Zm6 0h2v2H8V1ZM1 3h10v2H1V3Zm0 2h2v3H1V5Zm8 0h2v3H9V5ZM3 5h6v5H3V5Zm1 5h4v1H4v-1Z"/>'
  + '<rect x="4" y="6" width="1" height="1" fill="#0c0912"/>'
  + '<rect x="7" y="6" width="1" height="1" fill="#0c0912"/>'
  + '<rect x="5" y="8" width="2" height="1" fill="#c9304f"/>'
  + "</svg>";

/**
 * Anchored top-center crisp pixel-art Prize Court Boss HP bar & ROUND START / FIGHT! / VICTORY! callout HUD.
 * Strictly hidden outside active bouts; updates DOM only when state changes (0 ms idle cost).
 */
export class CourtHud {
  readonly bar: HTMLDivElement;
  readonly cue: HTMLDivElement;
  private nameEl: HTMLSpanElement;
  private tagEl: HTMLSpanElement;
  private fillEl: HTMLDivElement;
  private trailEl: HTMLDivElement;
  private cueTextEl: HTMLSpanElement;
  private cueSubEl: HTMLSpanElement;
  private lastShowBar = false;
  private lastPct = -1;
  private lastEnraged = false;
  private lastStaggered = false;
  private lastTag = "";
  private lastCue = "";
  private lastCueSub = "";

  constructor(stage: HTMLElement) {
    const bar = document.createElement("div");
    bar.className = "boss-hud";
    bar.hidden = true;
    bar.setAttribute("role", "status");
    bar.setAttribute("aria-live", "polite");
    const head = document.createElement("div");
    head.className = "boss-hud__head";
    const idWrap = document.createElement("span");
    idWrap.className = "boss-hud__id";
    idWrap.innerHTML = ICON_BOSS_CREST;
    const nameEl = document.createElement("span");
    nameEl.className = "boss-hud__name";
    nameEl.textContent = "IMPERIAL GUARDIAN";
    idWrap.append(nameEl);
    const tagEl = document.createElement("span");
    tagEl.className = "boss-hud__tag";
    tagEl.textContent = "PRIZE COURT";
    head.append(idWrap, tagEl);
    const track = document.createElement("div");
    track.className = "boss-hud__track";
    const trailEl = document.createElement("div");
    trailEl.className = "boss-hud__trail";
    const fillEl = document.createElement("div");
    fillEl.className = "boss-hud__fill";
    const pips = document.createElement("div");
    pips.className = "boss-hud__pips";
    for (let i = 0; i < 10; i++) {
      const pip = document.createElement("span");
      pip.className = "boss-hud__pip";
      pips.append(pip);
    }
    track.append(trailEl, fillEl, pips);
    bar.append(head, track);

    const cue = document.createElement("div");
    cue.className = "bout-cue";
    cue.hidden = true;
    cue.setAttribute("aria-live", "assertive");
    const cueTextEl = document.createElement("span");
    cueTextEl.className = "bout-cue__text";
    const cueSubEl = document.createElement("span");
    cueSubEl.className = "bout-cue__sub";
    cue.append(cueTextEl, cueSubEl);

    stage.append(bar, cue);
    this.bar = bar;
    this.cue = cue;
    this.nameEl = nameEl;
    this.tagEl = tagEl;
    this.fillEl = fillEl;
    this.trailEl = trailEl;
    this.cueTextEl = cueTextEl;
    this.cueSubEl = cueSubEl;
  }

  sync(s: CourtHudState, suppressed: boolean): void {
    const showBar = !suppressed && s.showBar;
    if (showBar !== this.lastShowBar) {
      this.bar.hidden = !showBar;
      this.lastShowBar = showBar;
    }
    if (showBar) {
      if (this.nameEl.textContent !== s.bossName) this.nameEl.textContent = s.bossName;
      const pct = Math.round(s.hpFrac * 100);
      if (pct !== this.lastPct) {
        this.fillEl.style.width = `${pct}%`;
        this.trailEl.style.width = `${pct}%`;
        this.lastPct = pct;
      }
      if (s.enraged !== this.lastEnraged) {
        this.bar.classList.toggle("enraged", s.enraged);
        this.lastEnraged = s.enraged;
      }
      if (s.staggered !== this.lastStaggered) {
        this.bar.classList.toggle("staggered", s.staggered);
        this.lastStaggered = s.staggered;
      }
      const tag = s.staggered ? "STRIKE TO FINISH!" : s.enraged ? "ENRAGED" : s.prizeLabel;
      if (tag !== this.lastTag) {
        this.tagEl.textContent = tag;
        this.lastTag = tag;
      }
    }
    const cueText = !suppressed && s.cue ? s.cue : "";
    if (cueText !== this.lastCue || s.cueSub !== this.lastCueSub) {
      this.lastCue = cueText;
      this.lastCueSub = s.cueSub;
      this.cue.hidden = !cueText;
      if (cueText) {
        this.cueTextEl.textContent = cueText;
        this.cueSubEl.textContent = s.cueSub;
        this.cue.classList.toggle("is-fight", cueText === "FIGHT!");
        this.cue.classList.toggle("is-victory", cueText === "VICTORY!");
      }
    }
  }
}

/**
 * Crisp stepped pixel-art cold-load progress indicator for standalone /tesu/ boot (replaces blank #000 screen).
 * Shows a 16-cell stepped gold-and-lacquer progress bar, then an unmistakable "CLICK OR PRESS ENTER" prompt once ready.
 */
export class ColdLoader {
  readonly root: HTMLDivElement;
  private cells: HTMLSpanElement[] = [];
  private labelEl: HTMLParagraphElement;
  private lastLit = -1;
  private lastReady = false;
  private lastHidden = false;
  private lastText = "";
  private pressEnhanced = false;

  constructor(stage: HTMLElement) {
    const existing = stage.querySelector<HTMLDivElement>("#cold-loader");
    if (existing) {
      this.root = existing;
      this.cells = [...existing.querySelectorAll<HTMLSpanElement>(".cold-loader__cell")];
      this.labelEl = existing.querySelector<HTMLParagraphElement>(".cold-loader__label") ?? document.createElement("p");
      this.lastHidden = Boolean(existing.hidden);
      return;
    }
    const root = document.createElement("div");
    root.id = "cold-loader";
    root.className = "cold-loader";
    root.setAttribute("role", "status");
    root.setAttribute("aria-live", "polite");
    const card = document.createElement("div");
    card.className = "cold-loader__card";
    const title = document.createElement("p");
    title.className = "cold-loader__title";
    title.textContent = "TESU";
    const bar = document.createElement("div");
    bar.className = "cold-loader__bar";
    bar.setAttribute("aria-hidden", "true");
    for (let i = 0; i < 16; i++) {
      const cell = document.createElement("span");
      cell.className = "cold-loader__cell";
      this.cells.push(cell);
      bar.append(cell);
    }
    const labelEl = document.createElement("p");
    labelEl.className = "cold-loader__label";
    labelEl.textContent = "LOADING WORLD · 0%";
    card.append(title, bar, labelEl);
    root.append(card);
    stage.append(root);
    this.root = root;
    this.labelEl = labelEl;
  }

  sync(opts: { visible: boolean; progress: number; ready: boolean; stage?: HTMLElement | null }): void {
    const hidden = !opts.visible;
    if (hidden !== this.lastHidden) {
      this.root.hidden = hidden;
      this.lastHidden = hidden;
    }
    if (hidden) return;
    const p = Math.max(0, Math.min(1, opts.progress));
    const lit = opts.ready ? 16 : Math.max(1, Math.min(15, Math.round(p * 16)));
    if (lit !== this.lastLit) {
      for (let i = 0; i < this.cells.length; i++) {
        this.cells[i]!.classList.toggle("on", i < lit);
      }
      this.lastLit = lit;
    }
    if (opts.ready !== this.lastReady) {
      this.root.classList.toggle("is-ready", opts.ready);
      this.lastReady = opts.ready;
    }
    const text = opts.ready ? "CLICK OR PRESS ENTER" : `LOADING WORLD · ${Math.round(p * 100)}%`;
    if (text !== this.lastText) {
      this.labelEl.textContent = text;
      this.lastText = text;
    }
    if (opts.ready && !this.pressEnhanced && opts.stage) {
      const btn = opts.stage.querySelector<HTMLButtonElement>("button.press");
      if (btn) {
        btn.textContent = "CLICK OR PRESS ENTER";
        this.pressEnhanced = true;
      }
    }
  }
}
