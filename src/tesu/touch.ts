// Touch (GDK 6.8): the left half of the screen is a floating stick; the right has attack,
// jump and dash, with her kit in a fan round attack. A touch that starts on a usable
// object and lifts within 200 ms having moved less than 10 px is a tap on that object
// (the same as F): object taps win.

import type { Action, Input } from "../lab/engine/input.ts";

interface Stick {
  id: number;
  x: number;
  y: number;
  t: number;
  moved: number;
  sx: number;
  sy: number;
}

export class Touch {
  shown = false;
  /** A short, still tap at a client point: the game decides whether it hit something usable. */
  onTap: (clientX: number, clientY: number) => boolean = () => false;
  /** A button let go (the killing blow listens for the attack button's release). */
  onRelease: (a: Action) => void = () => {};
  /** The talisman tab (only in the page column): down to the website. */
  private onTab: (() => void) | null = null;

  setTab(go: () => void): void {
    this.onTab = go;
    if (this.shown) this.addTab();
  }

  private addTab(): void {
    if (!this.onTab || this.root.querySelector(".tab")) return;
    // the talisman tab at the bottom centre: where both halves of the screen are controls,
    // this is the way down to the website (GDK 3.8, 6.8)
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "tb tab";
    tab.setAttribute("aria-label", "To the website");
    tab.addEventListener("click", () => this.onTab?.());
    this.root.append(tab);
  }
  private stick: Stick | null = null;
  private knob: HTMLDivElement;
  private base: HTMLDivElement;
  private hint: HTMLDivElement;
  private held = new Set<Action>();

  private ultEnabled: boolean;

  constructor(private input: Input, private root: HTMLElement, private surface: HTMLElement, opts: { ult?: boolean } = {}) {
    this.ultEnabled = opts.ult ?? false;
    this.base = document.createElement("div");
    this.base.className = "stick-base";
    this.knob = document.createElement("div");
    this.knob.className = "stick-knob";
    this.base.append(this.knob);
    // Subtle resting left-thumb movement cue (hides while the floating stick is actively dragged)
    this.hint = document.createElement("div");
    this.hint.className = "stick-hint";
    this.hint.setAttribute("aria-hidden", "true");
    this.hint.dataset.label = "move";
    this.hint.innerHTML =
      `<span class="hint-arr l"><svg viewBox="0 0 6 10" width="6" height="10" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="M4 0h2v2H4V0ZM2 2h2v2H2V2ZM0 4h2v2H0V4ZM2 6h2v2H2V6ZM4 8h2v2H4V8Z"/></svg></span>`
      + `<span class="hint-nub"></span>`
      + `<span class="hint-arr r"><svg viewBox="0 0 6 10" width="6" height="10" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="M0 0h2v2H0V0ZM2 2h2v2H2V2ZM4 4h2v2H4V4ZM2 6h2v2H2V6ZM0 8h2v2H0V8Z"/></svg></span>`;
    const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    if (coarse) this.show();
    window.addEventListener("touchstart", () => this.show(), { once: true, passive: true });
    surface.addEventListener("pointerdown", (e) => this.down(e));
    window.addEventListener("pointermove", (e) => this.move(e));
    window.addEventListener("pointerup", (e) => this.up(e));
    window.addEventListener("pointercancel", (e) => this.up(e));
    window.addEventListener("blur", () => this.releaseStick());
  }

  show(): void {
    if (this.shown) return;
    this.shown = true;
    this.root.hidden = false;
    this.root.append(this.hint, this.base);
    // Crisp 16x16 integer pixel-art SVG icons (shape-rendering="crispEdges", zero anti-aliased vectors)
    const icons = {
      attack:
        `<svg viewBox="0 0 16 16" aria-hidden="true" shape-rendering="crispEdges">`
        + `<path fill="currentColor" d="M12 2h2v2h-1v1h-1v1h-1v1h-1v1H9v1H8v1h1v1H8v1H7v-1H6v1H5v1H4v1H2v-2h1v-1h1v-1h1V9H4V8h1V7h1v1h1V7h1V6h1V5h1V4h1V3h1V2Z"/>`
        + `</svg>`,
      jump:
        `<svg viewBox="0 0 16 16" aria-hidden="true" shape-rendering="crispEdges">`
        + `<path fill="currentColor" d="M7 2h2v1h1v1h1v1h1v1h1v2h-3v6H6V8H3V6h1V5h1V4h1V3h1V2Z"/>`
        + `</svg>`,
      dash:
        `<svg viewBox="0 0 16 16" aria-hidden="true" shape-rendering="crispEdges">`
        + `<path fill="currentColor" d="M2 3h2v1h1v1h1v1h1v1h1v2H7v1H6v1H5v1H4v1H2v-2h1v-1h1V9h1V7H4V6H3V5H2V3Zm6 0h2v1h1v1h1v1h1v1h1v2h-1v1h-1v1h-1v1h-1v1H8v-2h1v-1h1V9h1V7h-1V6H9V5H8V3Z"/>`
        + `</svg>`,
      skill:
        `<svg viewBox="0 0 16 16" aria-hidden="true" shape-rendering="crispEdges">`
        + `<path fill="currentColor" d="M11 2h3v3h-1v1h-1v1h-1v1h-1v1H9v1H8v1H6v1H4v1H2v-2h1v-1h1V9h1V8h1V7h1V6h1V5h1V4h1V3h1V2ZM3 13h10v1H3v-1Z"/>`
        + `</svg>`,
      ult:
        `<svg viewBox="0 0 16 16" aria-hidden="true" shape-rendering="crispEdges">`
        + `<path fill="currentColor" d="M7 1h2v3h1v2h2v1h3v2h-3v1h-2v2H9v3H7v-3H6v-2H4V9H1V7h3V6h2V4h1V1Z"/>`
        + `</svg>`,
    };
    const btn = (action: Action, icon: string, aria: string, cls: string, caption: string): void => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = `tb ${cls}`;
      el.innerHTML = icon;
      el.setAttribute("aria-label", aria);
      // a small caption under it (Dex 10-19: the controls named on touch too)
      el.dataset.label = caption;
      const id = `touch-${action}`;
      const down = (e: PointerEvent): void => {
        e.preventDefault();
        e.stopPropagation();
        el.setPointerCapture(e.pointerId);
        el.classList.add("on");
        this.input.down(action, id);
      };
      const up = (e: PointerEvent): void => {
        e.preventDefault();
        el.classList.remove("on");
        this.input.up(action, id);
        if (e.type === "pointerup") this.onRelease(action);
      };
      el.addEventListener("pointerdown", down);
      el.addEventListener("pointerup", up);
      el.addEventListener("pointercancel", up);
      el.addEventListener("lostpointercapture", () => {
        el.classList.remove("on");
        this.input.up(action, id);
      });
      this.root.append(el);
    };
    btn("m1", icons.attack, "attack", "attack", "attack");
    btn("jump", icons.jump, "jump", "jump", "jump");
    btn("m2", icons.dash, "dash", "dash", "dash");
    btn("skill", icons.skill, "vermilion brush", "kit q", "skill");
    if (this.ultEnabled) btn("ult", icons.ult, "decree of the vermilion seal", "kit r", "ult");
    this.addTab();
  }

  private down(e: PointerEvent): void {
    if (e.pointerType === "mouse" || !this.shown) return;
    if (this.stick) return;
    const w = this.surface.clientWidth;
    const r = this.surface.getBoundingClientRect();
    if (e.clientX - r.left > w / 2) {
      // the right half: a quick still tap may still be an object tap
      this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, sx: e.clientX, sy: e.clientY };
      this.stick.moved = -1; // marks "tap only"
      return;
    }
    this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, sx: e.clientX, sy: e.clientY };
    this.base.style.left = `${e.clientX - r.left}px`;
    this.base.style.top = `${e.clientY - r.top}px`;
    this.base.classList.add("on");
    this.hint.classList.add("dim");
    this.knob.style.transform = "translate(-50%, -50%)";
  }

  private move(e: PointerEvent): void {
    const s = this.stick;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (s.moved >= 0) s.moved = Math.max(s.moved, Math.hypot(e.clientX - s.sx, e.clientY - s.sy));
    if (s.moved < 0) return;
    const max = 40;
    const len = Math.hypot(dx, dy);
    const k = len > max ? max / len : 1;
    this.knob.style.transform = `translate(calc(-50% + ${dx * k}px), calc(-50% + ${dy * k}px))`;
    // the base follows a finger that drags far, so the stick never runs out
    if (len > max * 1.6) {
      s.x = e.clientX - (dx / len) * max * 1.6;
      s.y = e.clientY - (dy / len) * max * 1.6;
      const r = this.surface.getBoundingClientRect();
      this.base.style.left = `${s.x - r.left}px`;
      this.base.style.top = `${s.y - r.top}px`;
    }
    this.set("left", dx < -12);
    this.set("right", dx > 12);
    this.set("down", dy > 30 && Math.abs(dy) > Math.abs(dx));
  }

  private up(e: PointerEvent): void {
    const s = this.stick;
    if (!s || s.id !== e.pointerId) return;
    const quick = performance.now() - s.t < 200;
    const still = Math.hypot(e.clientX - s.sx, e.clientY - s.sy) < 10;
    if (quick && still) this.onTap(e.clientX, e.clientY);
    this.releaseStick();
  }

  private releaseStick(): void {
    this.stick = null;
    this.base.classList.remove("on");
    this.hint.classList.remove("dim");
    for (const a of [...this.held]) this.set(a, false);
  }

  private set(a: Action, on: boolean): void {
    if (on === this.held.has(a)) return;
    if (on) {
      this.held.add(a);
      this.input.down(a, "stick");
    } else {
      this.held.delete(a);
      this.input.up(a, "stick");
    }
  }

  /** Greys the kit buttons while they recharge. */
  cooldowns(skillReady: boolean, ultReady: boolean): void {
    this.root.querySelector(".kit.q")?.classList.toggle("cool", !skillReady);
    this.root.querySelector(".kit.r")?.classList.toggle("cool", !ultReady);
  }
}
