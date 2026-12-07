// Deferred images (render/gallery.ts: collage tiles after the lead one, and
// the film strip on piece pages).
// Their sources wait in data-srcset / data-src so a phone's first load is the
// first screen, not the whole wall. They are released once the page's lead
// images (fetchpriority="high": the lead tile, or the largest on the first
// screen, render/layout.ts ARRIVAL) have landed, so they never compete with
// them, and then only as they come within half a screen of view; those marked
// data-defer="lead" (the film strip, small and inside its own scroller, where
// the page's scroll position says nothing; and the other tiles on the first
// screen, ARRIVAL) as soon as the lead images have landed, and the rest only
// once those have landed too.
// Without this module the <noscript> copies show, and if main.ts never runs
// the head script (render/layout.ts) releases them all.

import { isScrolling, whenScrollIdle } from "./quiet.ts";

/** Moves a deferred <picture>'s (or <img>'s) sources into place; the browser then picks and loads. */
export function release(el: Element | null): void {
  if (!el?.hasAttribute("data-defer")) return;
  el.removeAttribute("data-defer");
  const all = [el, ...Array.from(el.querySelectorAll("source, img"))] as (HTMLSourceElement | HTMLImageElement)[];
  for (const node of all) {
    if (node instanceof HTMLImageElement) node.decoding = "async";
    if (node.dataset.srcset !== undefined) {
      node.srcset = node.dataset.srcset;
      delete node.dataset.srcset;
    }
    if (node instanceof HTMLImageElement && node.dataset.src !== undefined) {
      node.src = node.dataset.src;
      delete node.dataset.src;
    }
  }
}

/** Calls `done` once every image has loaded or failed, or after `wait` ms, whichever is first. */
function settle(imgs: readonly HTMLImageElement[], done: () => void, wait = 2500): void {
  let left = imgs.length;
  let called = false;
  const finish = (): void => {
    if (called) return;
    called = true;
    done();
  };
  const one = (): void => {
    if (--left <= 0) finish();
  };
  for (const img of imgs) {
    img.addEventListener("load", one, { once: true });
    img.addEventListener("error", one, { once: true });
  }
  setTimeout(finish, wait);
}

export function initDefer(): void {
  const pictures = Array.from(document.querySelectorAll<HTMLElement>("[data-defer]"));
  if (!pictures.length) return;
  if (!("IntersectionObserver" in window)) {
    pictures.forEach(release);
    return;
  }
  let started = false;
  const start = (): void => {
    if (started) return;
    started = true;
    const first: HTMLImageElement[] = [];
    const rest = pictures.filter((el) => {
      if (el.dataset.defer !== "lead") return true;
      release(el);
      const img = el instanceof HTMLImageElement ? el : el.querySelector("img");
      if (img && !img.complete) first.push(img);
      return false;
    });
    // The "lead" group (an arrival's in-view tiles, render/layout.ts ARRIVAL;
    // the film strip) lands before the rest of the wall starts.
    if (!first.length) watch(rest);
    else settle(first, () => watch(rest));
  };
  const watch = (rest: HTMLElement[]): void => {
    if (!rest.length) return;
    // Stagger off-screen gallery image prefetches while idle so flying past Gallery stays 60-180 FPS with zero
    // mid-scroll fetches (reqsDuringScroll: []), yet unpack currently-in-viewport tiles immediately (~130 ms after
    // scroll stops + 2 still rAFs) so jumping straight to #gallery on mobile never shows blank white boxes.
    const inView = (el: HTMLElement): boolean => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight;
    };
    const queue: HTMLElement[] = [];
    let draining = false;
    let retryTimer = 0;
    let lastMoveAt = performance.now();
    let lastY = window.scrollY;
    let stillFrames = 2;
    const noteScroll = (): void => {
      lastMoveAt = performance.now();
      lastY = window.scrollY;
      stillFrames = 0;
      if (queue.length) {
        clearTimeout(retryTimer);
        retryTimer = window.setTimeout(drain, 135);
      }
    };
    window.addEventListener("scroll", noteScroll, { passive: true });
    const countStill = (): void => {
      if (window.scrollY !== lastY) {
        noteScroll();
        return;
      }
      if (stillFrames < 2) {
        stillFrames++;
        if (stillFrames < 2) requestAnimationFrame(countStill);
      }
    };
    const drain = (): void => {
      clearTimeout(retryTimer);
      retryTimer = 0;
      if (!queue.length) { draining = false; return; }
      const now = performance.now();
      if (window.scrollY !== lastY) noteScroll();
      const visible: HTMLElement[] = [];
      const offscreen: HTMLElement[] = [];
      for (const el of queue) (inView(el) ? visible : offscreen).push(el);
      if (visible.length) {
        if (stillFrames < 2) requestAnimationFrame(countStill);
        const waitMs = 130 - (now - lastMoveAt);
        if (waitMs > 0 || stillFrames < 2 || document.documentElement.hasAttribute("data-moving") || isScrolling(130)) {
          retryTimer = window.setTimeout(drain, Math.max(24, Math.ceil(Math.max(waitMs, 36))));
          return;
        }
        queue.length = 0;
        queue.push(...offscreen);
        for (const el of visible) {
          const img = el instanceof HTMLImageElement ? el : el.querySelector("img");
          if (img) img.loading = "eager";
          release(el);
        }
        if (queue.length) requestAnimationFrame(drain);
        else draining = false;
        return;
      }
      const moving = document.documentElement.hasAttribute("data-moving") || isScrolling(260);
      if (moving) {
        // Hold offscreen gallery illustration decodes until scroll pauses so flying past Gallery stays 60-180 FPS
        void whenScrollIdle(260).then(drain);
        return;
      }
      const batch = 2;
      for (let i = 0; i < batch && queue.length; i++) release(queue.shift()!);
      if (queue.length) requestAnimationFrame(drain);
      else draining = false;
    };
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          io.unobserve(entry.target);
          queue.push(entry.target as HTMLElement);
        }
        if (queue.length && !draining) {
          draining = true;
          drain();
        }
      },
      { rootMargin: "120% 0px 80% 0px" },
    );
    for (const picture of rest) io.observe(picture);
  };
  // Every high-priority image: more than one when tiles of one size share the
  // first screen (ARRIVAL). A stalled one holds the rest back 2.5 s at most.
  const leads = Array.from(document.querySelectorAll<HTMLImageElement>('img[fetchpriority="high"]')).filter((img) => !img.complete);
  if (!leads.length) start();
  else settle(leads, start);
}
