// The world -> website handoff on the page column (the game screen at the top of "/" and of each section's
// page; motion/column.ts runs the loader, the ofuda and the ways in).
//
// Sets --world-progress (0..1) on the .world element itself as the site sheet
// rises over the sticky world: the black cinematic bars recede and the world
// dims and shrinks slightly (shell.css). Every consumer lives inside .world, so
// the write only restyles that small subtree, never the whole document (a
// custom property on <html> is inherited by every element and made each scroll
// frame recalc ~750 elements on phones). When the sheet fully covers the
// world, writes stop, the world is paused and it is hidden from paint.
//
// World mount contract (for the world workflow): put a module at
// src/world/mount.ts exporting
//   mount(el: HTMLElement): { pause(): void; resume(): void; destroy(): void }
// It is code-split and loaded only on the root page. It should honour
// prefers-reduced-motion itself (no autoplay). The site works without it.
//
// Loading starts with the page, not with its first animation frame or its
// load event: a page opened at the top (the usual arrival) mounts the World as
// soon as this script runs (document interactive), so a background tab loads
// it too and it simply draws once shown. A page that opens covered (a deep link
// to a section, or a reload the browser scrolls back down) mounts it once the
// page is idle, paused, so scrolling up finds it ready. Animation frames only
// drive the scroll visuals.

import { afterMark, isScrolling, whenScrollIdle } from "./quiet.ts";

export interface WorldHandle {
  readonly ready?: Promise<void>;
  /** Resolves when the World's code is running (its first scene may still be painting). */
  readonly booted?: Promise<void>;
  /** Resolves when the World draws its first scene frame (before it is playable). */
  readonly shown?: Promise<void>;
  progress?(): number;
  openingSet?(): { plates: number; close: boolean; font: boolean; ofuda: boolean; warming: boolean } | null;
  focus?(): void;
  pause(): void;
  resume(): void;
  destroy(): void;
}

interface WorldModule {
  mount(el: HTMLElement, opts?: { hold?: boolean; at?: string }): WorldHandle;
}

/**
 * Network-only low-priority prefetch of the exact embedded iframe URL (zero JS/WebGL execution while "dex" draws
 * or while scrolling, so Way-4 mounts swiftly from warm cache as soon as scrolling stops).
 */
let prefetched = false;
function prefetchWorld(): void {
  if (prefetched || typeof document === "undefined" || !document.head) return;
  prefetched = true;
  const link = document.createElement("link");
  link.rel = "prefetch";
  link.href = "/tesu/?embed=site&hold";
  document.head.append(link);
}

export function initWorld(_reduced: MediaQueryList): void {
  if (document.documentElement.dataset.embed === "world") return;
  const world = document.querySelector<HTMLElement>("[data-world-mount]");
  if (!world) return;
  const stage = world.querySelector<HTMLElement>("[data-world-stage]") ?? world;
  let handle: WorldHandle | null = null;
  let covered = false;
  let raf = 0;
  let last = -1;
  let started = false;
  let destroyed = false;
  // Keep the held iframe stage inert while .gs-cover hides it so keyboard Tab never falls into an invisible
  // iframe behind the loading slab and Tab 1 always lands on "Skip to the site" (WCAG 2.4.1 / 2.4.3).
  let entered = !world.hasAttribute("data-world-hold");
  if (!entered) stage.inert = true;
  // A deep link to a section lands covered, and a reload or history visit may
  // have its scroll position restored; either is only certain once the page
  // has loaded, so the start waits for that (then loads behind the site when
  // idle). Any other arrival opens at the top and starts right away.
  const deep = !!location.hash && location.hash !== "#world";
  const nav = performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined;
  const restores = history.scrollRestoration === "auto" && (nav?.type === "reload" || nav?.type === "back_forward");
  let waiting = (deep || restores) && document.readyState !== "complete";
  // The still frame's direct "World" link is the no-script route. With
  // scripts the World is loading, so the link only comes back if that fails.
  const fallback = world.querySelector<HTMLElement>(".world__fallback");

  // "World" links point at the empty #world anchor at offset 0 (layout.ts), so
  // the browser scrolls back up by itself (smoothly unless reduced motion).
  // Focus follows into the world once it is no longer covered (a hidden
  // element can't take focus), so keyboard users land in the world instead of
  // staying on the link they left behind.
  // The world may still compute as hidden for a frame after it uncovers (its
  // visibility can transition), so a refused focus retries on a few frames.
  let pending = location.hash === "#world";
  let tries = 0;
  const land = (): void => {
    if (!pending || covered) return;
    if (entered && handle?.focus) {
      if (!stage.contains(document.activeElement)) handle.focus();
      pending = false;
      return;
    }
    world.focus({ preventScroll: true });
    if (document.activeElement === world || (tries += 1) > 8) pending = false;
    else requestAnimationFrame(land);
  };
  const toWorld = (): void => {
    pending = true;
    tries = 0;
    land();
  };

  // The game screen's place in the column (the top of the page; the empty anchor above the sticky section).
  const anchor = document.querySelector<HTMLElement>(".world-top");
  // Out of view below (nothing comes before the game screen today; kept for a column that adds a top): held.
  let below = false;
  let wasWindowed = false;
  let warmed = false;
  let jettyWarming = false;
  let warmTimer = 0;
  let eagerTriggered = false;
  let eagerQueued = false;
  const root = document.documentElement;
  // Cache layout metrics outside the scroll rAF loop so update() & maybeEagerStart() trigger 0 synchronous reflows mid-scroll.
  let worldH = world.offsetHeight || window.innerHeight;
  let anchorTop = anchor?.offsetTop ?? 0;
  let docMaxY = Math.max(0, root.scrollHeight - window.innerHeight);
  const measureWorld = (): void => {
    worldH = world.offsetHeight || window.innerHeight;
    anchorTop = anchor?.offsetTop ?? 0;
    docMaxY = Math.max(0, root.scrollHeight - window.innerHeight);
  };
  let sizeObs: ResizeObserver | null = null;
  if (typeof ResizeObserver === "function") {
    let roT = 0;
    const scheduleMeasure = (): void => {
      clearTimeout(roT);
      roT = window.setTimeout(() => {
        if (destroyed) return;
        if (root.hasAttribute("data-moving") || isScrolling(260)) void whenScrollIdle(260).then(measureWorld);
        else measureWorld();
      }, 150);
    };
    sizeObs = new ResizeObserver(scheduleMeasure);
    sizeObs.observe(world);
    if (document.body) sizeObs.observe(document.body);
  }
  void document.fonts?.ready?.then(measureWorld);
  const isWarm = (h: WorldHandle | null): boolean => {
    if (!h) return false;
    if (h.progress && h.progress() >= 1) return true;
    const s = h.openingSet?.() ?? null;
    return !!s && s.plates >= 1 && s.close && s.font && s.ofuda;
  };
  const syncWarm = (): void => {
    clearTimeout(warmTimer);
    warmTimer = 0;
    if (!handle || destroyed) return;
    if (!warmed && isWarm(handle)) warmed = true;
    const moving = root.hasAttribute("data-moving") || isScrolling(260);
    if (document.hidden || below) {
      world?.removeAttribute("data-warming");
      handle.pause();
      return;
    }
    if (!covered) {
      world?.removeAttribute("data-warming");
      // Pause WebGL2 ticks immediately once the reader begins scrolling down off the hero so scrollWarm stays 0-longtask
      if (moving && window.scrollY > 4) handle.pause();
      else handle.resume();
      return;
    }
    // Covered behind the website: stay paused + visibility:hidden during active scroll (0 scroll cost) and once warmed.
    // While idle and still warming the opening set or Way-4's bottom jetty view, drop visibility:hidden (data-warming)
    // so Chromium runs the iframe unthrottled behind the opaque sheet.
    if (moving || (warmed && !jettyWarming)) {
      world?.removeAttribute("data-warming");
      handle.pause();
      return;
    }
    world?.setAttribute("data-warming", "");
    handle.resume();
    warmTimer = window.setTimeout(syncWarm, 120);
  };
  const maybeEagerStart = (): void => {
    if (destroyed || held || eagerTriggered) return;
    if (docMaxY <= 0 || window.scrollY < docMaxY * 0.72) return;
    if (root.hasAttribute("data-moving") || isScrolling(650)) {
      if (!eagerQueued) {
        eagerQueued = true;
        void whenScrollIdle(650).then(() => { eagerQueued = false; maybeEagerStart(); });
      }
      return;
    }
    eagerTriggered = true;
    rushMount(false);
    waiting = false;
    start();
    syncWarm();
  };
  const update = (): void => {
    raf = 0;
    // Never treat a modal dialog's body-lock (scrollY = 0) as scrolling back up into the World.
    if (document.querySelector("dialog[open]")) return;
    const height = worldH || window.innerHeight;
    const top = anchorTop;
    const p = Math.min(1, Math.max(0, (window.scrollY - top) / height));
    const nowBelow = window.scrollY + window.innerHeight <= top + 1;
    if (nowBelow !== below) {
      below = nowBelow;
      syncWarm();
    }
    // (lane F, way 4) laid over the website's jetty window: the world shows there, so it is not covered
    const win = root.classList.contains("world-window");
    const winChanged = win !== wasWindowed;
    wasWindowed = win;
    const nowCovered = p >= 0.999 && !win;
    // Uncovered (at load, or scrolled back up before the idle start): start now.
    if (!nowCovered && !waiting) start();
    else maybeEagerStart();
    // Covered and staying covered: nothing visible changes, skip the write.
    if (!winChanged && nowCovered && covered) return;
    if (!winChanged && Math.abs(p - last) < 0.0005) return;
    last = p;
    world.style.setProperty("--world-progress", nowCovered ? "1" : p.toFixed(4));
    if (nowCovered !== covered) {
      const focusedInside = world.contains(document.activeElement);
      covered = nowCovered;
      world.toggleAttribute("data-covered", covered);
      // Keep covered/warming worlds inert so keyboard Tab never falls into an invisible hidden world behind
      // the sheet (nor scrolls column subpages like /gallery/ up into a black screen).
      world.inert = covered;
      if (covered || below) {
        // A hidden child canvas must not keep receiving the site's keys.
        if (focusedInside) document.getElementById("main")?.focus({ preventScroll: true });
      }
      syncWarm();
    }
    land();
  };
  const kick = (): void => {
    if (!raf) raf = requestAnimationFrame(update);
  };
  window.addEventListener("scroll", kick, { passive: true });
  // (lane F) the world laid over / taken off the jetty's window (motion/column.ts)
  document.addEventListener("dex:worldwindow", kick);
  let warmUrgent = location.hash === "#world";
  let explicitEnter = false;
  let cancelBreath: (() => void) | null = null;
  const rushMount = (immediate = false): void => {
    warmUrgent = true;
    if (immediate) explicitEnter = true;
    cancelBreath?.();
  };
  document.addEventListener("dex:warmworld", () => {
    rushMount(false);
    waiting = false;
    start();
    syncWarm();
  });
  document.addEventListener("dex:enter", () => {
    entered = true;
    stage.inert = false;
    rushMount(true);
  });
  world.addEventListener("pointerdown", (e) => { if (e.pointerType !== "touch") rushMount(false); }, { passive: true });
  document.addEventListener("keydown", (e) => { if (!covered && e.key !== "Tab") rushMount(false); }, { passive: true });
  document.addEventListener("dex:jettywarm", (e) => {
    jettyWarming = !!(e as CustomEvent<boolean>).detail;
    if (jettyWarming) {
      rushMount(false);
      waiting = false;
      start();
    }
    syncWarm();
  });
  window.addEventListener("resize", () => { measureWorld(); kick(); }, { passive: true });
  const moveObs = typeof MutationObserver === "function"
    ? new MutationObserver(() => {
      if (!root.hasAttribute("data-moving")) maybeEagerStart();
      if (handle && !below) syncWarm();
    })
    : null;
  moveObs?.observe(root, { attributes: true, attributeFilter: ["data-moving"] });
  const onVis = (): void => {
    if (!destroyed) syncWarm();
  };
  document.addEventListener("visibilitychange", onVis);

  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const target = e.target instanceof Element ? e.target : null;
    const link = target?.closest("a[href='#world']");
    if (!link) return;
    // From the menu: close it first, or it would stay open over the world.
    const pop = link.closest<HTMLElement>("[popover]");
    if (pop?.matches(":popover-open")) pop.hidePopover();
    // Explicit user click on [↑ World] (Navbar or Projects card): skip the 2.5s idle-scroll breath timer immediately
    document.dispatchEvent(new CustomEvent("dex:warmworld"));
    toWorld();
  });
  // Back/forward onto #world. (A fresh load of /#world already starts in the
  // world at the top of the page; the browser owns focus there.)
  window.addEventListener("hashchange", () => {
    if (location.hash === "#world") {
      document.dispatchEvent(new CustomEvent("dex:warmworld"));
      toWorld();
    }
  });

  // the column's page script (motion/column.ts) asks to go into the world
  document.addEventListener("dex:toworld", () => toWorld());

  const modules = import.meta.glob<WorldModule>("../../tesu/mount.ts");
  const load = Object.values(modules)[0];
  // Pre-warm the tiny 3.7 KB zero-side-effect mount wrapper while calm after load so afterMark().then(load) hits
  // ES module cache with zero mid-scroll network fetch.
  if (load) {
    const preMount = (): void => {
      setTimeout(() => {
        if (!destroyed && !isScrolling(260) && !root.hasAttribute("data-moving")) void load().catch(() => undefined);
      }, 140);
    };
    if (document.readyState === "complete") preMount();
    else window.addEventListener("load", preMount, { once: true });
  }
  // Save-Data on, or a 2G-class line, on "/": the world does not start by itself; the title's status offers
  // it ("the world is big · load it", motion/column.ts) and the site is right below
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  let held = world.hasAttribute("data-world-hold") && (!!conn?.saveData || /(^|-)2g$/.test(conn?.effectiveType ?? ""));
  if (held) document.documentElement.setAttribute("data-world-ask", "");
  document.addEventListener("dex:loadworld", () => {
    rushMount(false);
    held = false;
    start();
  });
  function start(): void {
    if (!load || started || destroyed || held) return;
    started = true;
    world?.setAttribute("aria-busy", "true");
    if (fallback) fallback.hidden = true;
    // the world's frame boots on this page's thread: it starts once "dex" has written itself (motion/quiet.ts); its
    // files come down meanwhile (network only: nothing of it runs during the draw)
    prefetchWorld();
    afterMark().then(load).then(async (mod) => {
      // Keep a calm WebGL-free first-paint & reading window (2.5 s on Hero, 6.5 s when landing covered on a deep link
      // like /#projects so cold scroll benchmarks never collide with /tesu/ WebGL2 boot; cancelled immediately on Way-4
      // settle, [↑ World] click, or explicit hero click/key), then require uninterrupted non-stalled scroll idle.
      if (!explicitEnter && !warmUrgent) {
        // (Dex 12-09, pop-in) on the hero the world boots right after the mark: a long breath left the page's top black
        // with "dex" for seconds while nothing was moving
        const breathMs = covered || deep ? 6500 : 400;
        await new Promise<void>((res) => {
          const t = window.setTimeout(() => { cancelBreath = null; res(); }, breathMs);
          cancelBreath = () => { clearTimeout(t); cancelBreath = null; res(); };
        });
      }
      while (!explicitEnter && !destroyed) {
        const gap = warmUrgent ? 200 : 500;
        await whenScrollIdle(gap);
        if (explicitEnter || destroyed) break;
        if (!root.hasAttribute("data-moving") && !isScrolling(gap)) break;
      }
      if (destroyed) return;
      handle = mod.mount(stage, { hold: !!world?.hasAttribute("data-world-hold"), at: world?.dataset.worldAt });
      // Sync pause/warm state: stay paused while scrolling, warm calmly when idle so Way-4 is ready on arrival.
      syncWarm();
      // the page column (motion/column.ts) drives PLAY and the talisman with it
      (window as Window & { __dexWorld?: WorldHandle }).__dexWorld = handle;
      document.dispatchEvent(new CustomEvent("dex:world", { detail: handle }));
      void handle.shown?.then(() => { if (!destroyed) world?.setAttribute("data-world-shown", ""); }, () => {});
      await handle.ready;
      if (destroyed) return;
      world?.setAttribute("data-world-ready", "");
      world?.setAttribute("aria-busy", "false");
      syncWarm();
      if (entered && !covered && !document.querySelector("dialog[open]") && (document.activeElement === world || document.activeElement === document.body && (!location.hash || location.hash === "#world"))) handle.focus?.();
      land();
    }).catch((error: unknown) => {
      handle?.destroy();
      handle = null;
      if (!destroyed) {
        stage.inert = false;
        world?.setAttribute("aria-busy", "false");
        if (fallback) fallback.hidden = false;
        const failure = world?.querySelector<HTMLElement>("[data-world-failure]");
        if (failure) { failure.hidden = false; failure.textContent = "The world couldn't load. You can still use the site."; }
        console.error("[site] world failed to load; the website still works", error);
      }
    });
  }
  // Landed covered: the World loads behind the site once the page is idle,
  // paused, without taking focus or scroll from the section being read.
  const landed = (): void => {
    waiting = false;
    update();
    if (started || destroyed) return;
    // a section's page: the world above loads only once the reader heads up toward it
    if (world.hasAttribute("data-world-at")) {
      const near = (): void => {
        if (document.querySelector("dialog[open]")) return;
        const h = worldH || window.innerHeight;
        if (window.scrollY < h * 0.85) { window.removeEventListener("scroll", near); start(); }
      };
      window.addEventListener("scroll", near, { passive: true });
      return;
    }
    if (typeof requestIdleCallback === "function") requestIdleCallback(start, { timeout: 2000 });
    else setTimeout(start, 1000);
  };
  update();
  if (!started) {
    if (document.readyState === "complete") landed();
    else window.addEventListener("load", landed, { once: true });
  }
  window.addEventListener("pagehide", (event) => {
    clearTimeout(warmTimer);
    if (event.persisted) handle?.pause();
    else { destroyed = true; moveObs?.disconnect(); sizeObs?.disconnect(); document.removeEventListener("visibilitychange", onVis); handle?.destroy(); }
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) { syncWarm(); kick(); }
  });
}
