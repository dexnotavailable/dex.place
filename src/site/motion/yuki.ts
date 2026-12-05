// Pixel Yuki sprite motion (when svg.yk sprites appear on a page): glances, press/hop, and off-screen pause.
// YUKI's download flow and installer live on https://yukiai.app — dex.place never intercepts or remakes downloads.

import { OPEN_EYES, YUKI_TIMING, type YukiEyes } from "../yuki-sprite.ts";

const POKES = ["hehe.", "that tickles!", "snow's nice tonight.", "i live on your PC.", "hi again!"] as const;

interface Her {
  svg: SVGSVGElement;
  eyes: string;
  mouth: string;
}

function hersIn(root: ParentNode): Her[] {
  return Array.from(root.querySelectorAll<SVGSVGElement>("svg.yk")).map((svg) => ({
    svg, eyes: svg.dataset["eyes"] ?? "open", mouth: svg.dataset["mouth"] ?? "small",
  }));
}

/** Her eyes follow a fine pointer: left, ahead or right (-1, 0, 1). */
function initGlances(): () => void {
  const all = hersIn(document);
  if (!all.length) return () => {};
  let raf = 0, px = 0;
  const look = (): void => {
    raf = 0;
    for (const h of all) {
      const r = h.svg.getBoundingClientRect();
      if (r.width < 24 || r.bottom < 0 || r.top > innerHeight) continue;
      const cx = r.left + r.width / 2, dx = px - cx;
      const gx = Math.abs(dx) < r.width * 0.35 ? 0 : dx < 0 ? -1 : 1;
      h.svg.dataset["look"] = String(gx);
    }
  };
  const move = (e: PointerEvent): void => {
    px = e.clientX;
    if (!raf) raf = requestAnimationFrame(look);
  };
  const leave = (): void => { for (const h of all) delete h.svg.dataset["look"]; };
  window.addEventListener("pointermove", move, { passive: true });
  document.documentElement.addEventListener("pointerleave", leave);
  return () => {
    window.removeEventListener("pointermove", move);
    document.documentElement.removeEventListener("pointerleave", leave);
  };
}

/** Pauses animations inside each element while off screen. */
function restOffScreen(els: Iterable<Element>): void {
  if (!("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver((es) => {
    for (const e of es) e.target.classList.toggle("is-off", !e.isIntersecting);
  }, { rootMargin: "10% 0px" });
  for (const el of els) io.observe(el);
}

class Stage {
  private timers: number[] = [];
  private beat = 0;
  constructor(
    private readonly stage: HTMLElement,
    private readonly her: Her | null,
    private readonly reduced: boolean,
  ) {}

  private later(ms: number, fn: () => void): void {
    this.timers.push(window.setTimeout(fn, ms));
  }

  private clear(): void {
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
  }

  face(eyes: string, mouth: string, ms = 0): void {
    const her = this.her;
    if (!her) return;
    const svg = her.svg;
    const set = (e: string): void => { svg.dataset["eyes"] = e; };
    svg.dataset["mouth"] = mouth;
    if (svg.dataset["eyes"] !== eyes && !this.reduced) {
      const [[shut, shutMs], [half, halfMs]] = YUKI_TIMING.swapSteps;
      set(shut);
      this.later(shutMs, () => {
        if (OPEN_EYES.includes(eyes as YukiEyes)) { set(half); this.later(halfMs, () => set(eyes)); } else set(eyes);
      });
    } else set(eyes);
    if (ms) this.later(ms, () => this.rest());
  }

  rest(): void {
    if (!this.her) return;
    this.face(this.her.eyes, this.her.mouth);
  }

  press(down: boolean): void {
    const svg = this.her?.svg;
    if (!svg || this.reduced) return;
    if (down) {
      this.clear();
      svg.classList.add("is-press");
      svg.dataset["eyes"] = "squeeze";
      svg.dataset["mouth"] = "smile";
      return;
    }
    if (!svg.classList.contains("is-press")) return;
    const { popMs, letMs, springMs } = YUKI_TIMING.press;
    svg.classList.remove("is-press");
    svg.classList.add("is-pop");
    window.clearTimeout(this.beat);
    this.beat = window.setTimeout(() => {
      svg.classList.replace("is-pop", "is-spring");
      this.beat = window.setTimeout(() => svg.classList.remove("is-spring"), springMs);
    }, popMs);
    svg.dataset["eyes"] = "half";
    const her = this.her!;
    this.later(letMs, () => { svg.dataset["eyes"] = her.eyes; svg.dataset["mouth"] = her.mouth; });
  }

  say(text: string, then: { eyes: string; mouth: string; ms?: number }): void {
    this.clear();
    const bubble = this.stage.querySelector<HTMLElement>("[data-yuki-say]");
    const line = bubble?.querySelector<HTMLElement>("[data-yuki-line]");
    if (bubble && line) {
      line.textContent = text;
      bubble.classList.remove("is-new");
      void bubble.offsetWidth;
      bubble.classList.add("is-new");
    }
    this.face(then.eyes, "open");
    if (!this.reduced && this.her) {
      const svg = this.her.svg;
      const beats = Math.max(3, Math.min(12, Math.round(text.length / 3)));
      for (let i = 1; i <= beats; i++) this.later(i * 110, () => { svg.dataset["mouth"] = i % 2 ? "small" : "open"; });
      this.later((beats + 1) * 110, () => this.face(then.eyes, then.mouth, then.ms ?? 0));
    } else {
      this.face(then.eyes, then.mouth, then.ms ?? 0);
    }
  }

  hop(): void {
    if (this.reduced) return;
    const g = this.her?.svg;
    if (!g) return;
    window.clearTimeout(this.beat);
    g.classList.remove("is-pop", "is-spring");
    g.classList.remove("is-hop");
    void g.getBoundingClientRect();
    g.classList.add("is-hop");
  }
}

export function initYuki(reduced: boolean, fine: boolean): void {
  if (fine && !reduced) initGlances();
  restOffScreen(document.querySelectorAll(".ykh, .dlf__art--yuki, .yktile"));
  const page = document.querySelector<HTMLElement>("[data-yuki-page]");
  if (!page) return;
  const stageEl = page.querySelector<HTMLElement>("[data-yuki-stage]");
  const stage = stageEl ? new Stage(stageEl, hersIn(stageEl)[0] ?? null, reduced) : null;
  if (stageEl && stage) {
    let n = 0;
    stageEl.addEventListener("pointerdown", (e) => { if (e.button === 0) stage.press(true); });
    for (const t of ["pointerup", "pointercancel", "pointerleave"] as const) stageEl.addEventListener(t, () => stage.press(false));
    stageEl.addEventListener("click", () => {
      stage.hop();
      stage.say(POKES[n++ % POKES.length]!, { eyes: "happy", mouth: "smile", ms: 1600 });
    });
  }
}
