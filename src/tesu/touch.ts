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
      `<span class="hint-arr l">‹</span><span class="hint-nub"></span><span class="hint-arr r">›</span>`;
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
    // Crisp, platform-consistent SVG icons (no OS-dependent emoji or desktop key letters on touch)
    const icons = {
      attack: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.5 3.5L9.8 12.2l-2.6-2.6-1.4 1.4 2.6 2.6-3.9 3.9 2 2 3.9-3.9 2.6 2.6 1.4-1.4-2.6-2.6 8.7-8.7V3.5h-2z" fill="currentColor"/><path d="M5 5.5l4.2 4.2 1.4-1.4L6.4 4.1 5 5.5zm10.6 10.6l2.9 2.9 1.4-1.4-2.9-2.9-1.4 1.4z" fill="currentColor" opacity="0.65"/></svg>`,
      jump: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5l7.5 11.5h-15L12 5z" fill="currentColor"/></svg>`,
      dash: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 6.5L11.5 12l-6 5.5v-2.8L8.5 12l-3-2.7V6.5zm6.5 0L18 12l-6 5.5v-2.8L15 12l-3-2.7V6.5z" fill="currentColor"/></svg>`,
      skill: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.6 4.4c-1.5 0-3.8 1.5-6.6 4.3-1.7 1.7-3 3.4-3.7 4.7l2.3 2.3c1.3-.7 3-2 4.7-3.7 2.8-2.8 4.3-5.1 4.3-6.6 0-.6-.4-1-1-1z" fill="currentColor"/><path d="M7.3 14.5c-1.7.4-2.5 1.8-2.8 3.6-.1.7-.6 1.2-1.3 1.5 1.7.5 3.8.2 5.2-1.1.7-.7 1.1-1.7 1.1-2.6l-2.2-1.4z" fill="currentColor"/><path d="M4.5 20.5c3.5.4 8.5-.4 13.5-3.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" opacity="0.72"/></svg>`,
      ult: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.5 6.7 6.7 2.5-6.7 2.5L12 21.2l-2.5-6.7-6.7-2.5 6.7-2.5L12 2.8z" fill="currentColor"/></svg>`,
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
