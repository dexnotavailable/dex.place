// What the opening lays over the page (or over the world when /tesu/ runs it on its own): the cinematic
// bars (11% of the height each, in over 0.3 s in steps; out at drop 1 over 0.25 s), her lines' subtitles
// (Japanese over English) on a paper strip in the bottom bar, the skip chip in the bottom bar ("skip · esc", touch:
// "skip", at least 44 px to tap; it leaves WITH the bottom bar and is then removed from the page), and the
// "tap for sound" chip. Reduced motion: the bars fade instead of sliding. It brings its own styles, so it
// works in any document.

import { BEATS } from "./beats.ts";

const CSS = `
.op { position: fixed; inset: 0; z-index: 45; pointer-events: none; contain: layout style; }
.op-bar { position: absolute; left: 0; right: 0; height: VAR_BARvh; background: #0c0912; will-change: transform; }
.op-top { top: 0; border-bottom: 2px solid #8a5e14; }
.op-bot { bottom: 0; display: flex; align-items: center; justify-content: center; border-top: 2px solid #8a5e14; }
.op-cap { margin: 0 auto; max-width: min(88vw, 640px); padding: 6px 14px; text-align: center; background: #18121f; color: #faf3e4; border: 0; border-radius: 0;
  box-shadow: inset 0 2px 0 0 #f3bd41, inset 0 -2px 0 0 #8a5e14, 0 -2px 0 0 #0c0912, 0 2px 0 0 #0c0912, -2px 0 0 0 #0c0912, 2px 0 0 0 #0c0912;
  font: 400 15px / 1.4 "DotGothic16", var(--f-body, ui-monospace, monospace); visibility: hidden; }
.op-cap.on { visibility: inherit; }
.op-jp, .op-en { display: block; }
.op-jp { font-size: clamp(12px, 3.4vw, 16px); line-height: 1.45; color: #fff8eb; }
.op-en { font-size: clamp(11px, 3vw, 13px); line-height: 1.35; color: #f3bd41; }
.op-chip, .op-sound { position: absolute; top: 50%; translate: 0 -50%; min-height: 44px; min-width: 44px; padding: 0 14px; border: 0; border-radius: 0; cursor: pointer;
  pointer-events: auto; background: #18121f; color: #f3bd41;
  box-shadow: inset 0 2px 0 0 #f3bd41, inset 0 -2px 0 0 #8a5e14, inset 2px 0 0 0 #d9a02b, inset -2px 0 0 0 #8a5e14, 0 -2px 0 0 #0c0912, 0 2px 0 0 #0c0912, -2px 0 0 0 #0c0912, 2px 0 0 0 #0c0912, 3px 3px 0 0 rgba(5, 3, 8, 0.85);
  font: 700 14px / 1 "DotGothic16", var(--f-label, ui-monospace, monospace); letter-spacing: 0.1em; text-transform: uppercase; }
.op-chip:hover, .op-sound:hover { background: #c9304f; color: #fff8eb; }
.op-chip { right: max(16px, env(safe-area-inset-right)); }
.op-sound { left: max(16px, env(safe-area-inset-left)); }
.op-chip:focus-visible, .op-sound:focus-visible { outline: 3px solid #f3bd41; outline-offset: 2px; }
.op-chip[hidden], .op-sound[hidden] { display: none; }
.op-fade { position: absolute; inset: 0; background: #0c0912; opacity: 0; }
@media (forced-colors: active) {
  .op-cap, .op-chip, .op-sound { border: 2px solid CanvasText; box-shadow: none; background: Canvas; color: CanvasText; }
}
`;

/**
 * Pre-injects the opening overlay stylesheet once so clicking Continue never appends a <style> tag
 * into document.head (which would force a full-document stylesheet recalc on the click frame).
 */
export function ensureOverlayStyle(doc: Document, barVh: number = BEATS.ui.bars.vh): void {
  if (doc.getElementById("op-style") || !doc.head) return;
  const st = doc.createElement("style");
  st.id = "op-style";
  st.textContent = CSS.replace("VAR_BAR", String(barVh));
  doc.head.append(st);
}

if (typeof document !== "undefined") {
  if (document.head) ensureOverlayStyle(document, BEATS.ui.bars.vh);
  else document.addEventListener("DOMContentLoaded", () => ensureOverlayStyle(document, BEATS.ui.bars.vh), { once: true });
}

export class Overlay {
  readonly root: HTMLDivElement;
  private top: HTMLDivElement;
  private bot: HTMLDivElement;
  private cap: HTMLParagraphElement;
  private jp: HTMLSpanElement;
  private en: HTMLSpanElement;
  readonly chip: HTMLButtonElement;
  readonly sound: HTMLButtonElement;
  readonly fade: HTMLDivElement;
  private shownBars = -1;
  private shownCap: string | null = null;
  private chipGone = false;
  private chipGoneReady = false;
  private readonly reduced: boolean;

  constructor(doc: Document, opts: { reduced: boolean; barVh: number }) {
    this.reduced = opts.reduced;
    ensureOverlayStyle(doc, opts.barVh);
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string): HTMLElementTagNameMap[K] => {
      const e = doc.createElement(tag);
      e.className = cls;
      return e;
    };
    this.root = el("div", "op");
    this.root.hidden = true;
    this.fade = el("div", "op-fade");
    this.top = el("div", "op-bar op-top");
    this.bot = el("div", "op-bar op-bot");
    this.cap = el("p", "op-cap");
    this.cap.setAttribute("aria-live", "polite");
    this.jp = el("span", "op-jp");
    this.jp.lang = "ja";
    this.en = el("span", "op-en");
    this.en.lang = "en";
    this.cap.append(this.jp, this.en);
    this.chip = el("button", "op-chip");
    this.chip.type = "button";
    const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.chip.textContent = coarse ? "skip" : "skip · esc";
    this.chip.setAttribute("aria-label", "Skip the opening");
    this.chip.hidden = true;
    this.sound = el("button", "op-sound");
    this.sound.type = "button";
    this.sound.textContent = "tap for sound";
    this.sound.hidden = true;
    this.bot.append(this.cap, this.chip, this.sound);
    this.root.append(this.fade, this.top, this.bot);
    doc.body.append(this.root);
    this.bars(0);
  }

  show(on: boolean): void {
    this.root.hidden = !on;
  }

  /** The bars, 0 (out) to 1 (in). */
  bars(c: number): void {
    if (c === this.shownBars) return;
    this.shownBars = c;
    if (this.reduced) {
      this.top.style.opacity = this.bot.style.opacity = String(c);
      this.top.style.transform = this.bot.style.transform = "none";
    } else {
      this.top.style.transform = `translateY(${-(1 - c) * 100}%)`;
      this.bot.style.transform = `translateY(${(1 - c) * 100}%)`;
    }
    // the chip leaves with the bottom bar: once it is out the chip is gone for good (not focusable, not announced)
    if (c === 0 && this.chipGoneReady) this.removeChip();
  }

  /** After drop 1: the chip slides out with the bar, then it is removed. */
  retireChip(): void {
    this.chipGoneReady = true;
    if (this.shownBars === 0) this.removeChip();
  }

  private removeChip(): void {
    if (this.chipGone) return;
    this.chipGone = true;
    this.chip.remove();
    this.sound.remove();
  }

  /** The line being spoken (Japanese over the English), or none. */
  subtitle(line: { jp: string; en: string } | null): void {
    const key = line ? `${line.jp}|${line.en}` : null;
    if (key === this.shownCap) return;
    this.shownCap = key;
    if (line) {
      this.jp.textContent = line.jp;
      this.en.textContent = line.en;
    }
    this.cap.classList.toggle("on", !!line);
  }

  chipShown(on: boolean): void {
    if (this.chipGone) return;
    if (this.chip.hidden === !on) return;
    // a focused chip that hides hands focus back to the page, never to nothing
    if (!on && this.chip.ownerDocument.activeElement === this.chip) this.chip.blur();
    this.chip.hidden = !on;
  }

  soundShown(on: boolean): void {
    if (!this.chipGone) this.sound.hidden = !on;
  }

  /** A full-screen black for the reduced-motion cross-fades (0..1). */
  black(a: number): void {
    this.fade.style.opacity = String(a);
  }

  destroy(): void {
    this.root.remove();
  }
}
