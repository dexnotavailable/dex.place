// The page column (Dex 10-16; roadmap SITE-SCROLL.md): the game screen at the top, the website below it, the
// jetty scene at the bottom; the ofuda is the game's state (motion/flow.ts holds the table).
//
// - On load "dex" writes itself (eased, overlapping letters) and STAYS; under it the pixel loader runs (Dex 10-18:
//   "a smooth pixelized loading pixel graphic, then it forms into the ofuda"; motion/pixel-loader.ts) while the world
//   streams in behind a black cover. When the world is in, it gathers into the small ofuda, which from then on is a
//   real piece of paper (PaperOfuda), and "click to continue" shows.
// - Scroll down early and the loader trails down with you and settles in the website's top-right corner; scroll
//   all the way back up and it goes home. A deep link (/downloads/ ...) lands on its section with it there.
// - Four ways into the game, all ending in one event, `dex:enter` with the way (motion/enter.ts plays today's
//   opening from it): 1 "continue" at the top; 2 the corner ofuda (the page goes up, the same cutscene);
//   3 back up from the website, then "continue"; 4 at the bottom, "experience the world we made": the corner
//   ofuda drifts right to left down into the jetty scene to her, the white fade clears, then the game.
// - In game the corner is empty (the ofuda is on her hat) and the jetty has no Zhusha; the game pauses while
//   the website covers it (motion/world.ts) and carries on when you scroll back up.
// - "continue" without accidents (src/tesu/opening/press.ts): the button, Space or Enter, or a click anywhere
//   on the game screen but the loader (a click on the loader pokes it); nothing for 300 ms after it appears.
// - The address follows the scroll on "/" with no reload and no Back-button pile-up (replaceState only).

import { playIntro, type IntroHandle } from "../../intro/index.ts";
import { isScrolling, markDone as quietDone, markStart, whenScrollIdle } from "./quiet.ts";
import { BEATS } from "../../tesu/opening/beats.ts";
import { pressContinues } from "../../tesu/opening/press.ts";
import type { OpeningSet } from "../../tesu/mount.ts";
import { ENTER_EVENT, initOpening, type EnterDetail, type Way } from "./enter.ts";
import type { PaperFrom } from "../../tesu/opening/conductor.ts";
import { bottomView, cornerView, driftPoint, topView, trail, trailPoint, type FlowState } from "./flow.ts";
import { BOX_H, BOX_W, OFUDA_H, PaperOfuda, TIE, createPixelLoader } from "./pixel-loader.ts";

interface ColumnWorld {
  ready?: Promise<void>;
  booted?: Promise<void>;
  play?(link?: unknown): void;
  holding?(): boolean;
  openingSet?(): OpeningSet | null;
  progress?(): number;
  hold?(way: "top" | "bottom", fx?: number, fy?: number, artCss?: number): void;
}

/** Section ids on "/" and their addresses, in page order. */
const SECTIONS: [string, string][] = [
  ["downloads", "/downloads/"],
  ["gallery", "/gallery/"],
  ["donate", "/donate/"],
  ["docs", "/docs/"],
  ["blog", "/blog/"],
];

/** About how much the world downloads before it can play (the Save-Data note). */
const WORLD_MB = 6;
/** Where the mark's middle and the loader's top sit on the game screen (shares of its height). */
const MARK_Y = 0.4;
const STAGE_Y = 0.6;
/** Way 4: the ofuda's drift into the jetty, then the beat before the game (s). */
const DRIFT_S = 2.4;
/** Way 4, live (Dex 10-19 18:34Z): the jetty's window opens to the full screen over this long (s). */
const GROW_S = 0.9;

/** After the catch: the white fade clears (1.2 s), then the whole scene holds this long before the game. */
const CAUGHT_S = 1.2 + 1.6;
/** The cut up to the game screen: a short white cover, out and back in (s each way). */
const CUT_S = 0.32;

declare global {
  interface Window {
    __dexWorld?: ColumnWorld;
    /** For checks: the column's state. */
    __dexFlow?: () => { state: FlowState; cover: number; trail: number; stage: string; shown: string[]; way: Way | null; corner: string };
  }
}

export function initColumn(reduced: MediaQueryList): void {
  const gs = document.querySelector<HTMLElement>(".world[data-world-mount]");
  const title = document.querySelector<HTMLElement>("[data-gs-title]");
  const sheet = document.getElementById("site");
  if (!gs || !title || !sheet) return;
  const cont = title.querySelector<HTMLButtonElement>("[data-gs-continue]")!;
  const status = title.querySelector<HTMLElement>("[data-gs-status]")!;
  const jetty = document.querySelector<HTMLElement>("[data-jetty]");
  const jettyGo = jetty?.querySelector<HTMLButtonElement>("[data-jetty-go]") ?? null;
  const her = jetty?.querySelector<HTMLElement>("[data-jetty-her]") ?? null;
  const jettyNote = jetty?.querySelector<HTMLElement>("[data-jetty-note]") ?? null;
  const hdr = sheet.querySelector<HTMLElement>(".hdr");
  const slot = hdr?.querySelector<HTMLElement>("[data-ofuda-slot]") ?? null;
  // the game screen is sticky (its own offsetTop follows the scroll): measure from the empty anchor above it
  const anchor = document.querySelector<HTMLElement>(".world-top");
  const root = document.documentElement;
  const home = sheet.dataset.page === "home";
  let gsH = gs.offsetHeight || innerHeight;
  let anchorTop = anchor?.offsetTop ?? 0;
  let docClientW = document.documentElement.clientWidth || innerWidth;
  let slotMetrics: { left: number; width: number; height: number; restTop: number; stuckTop: number } | null = null;
  let hdrBottom = 0;
  const syncMetrics = (): void => {
    const prevGsH = gsH;
    gsH = gs.offsetHeight || innerHeight;
    anchorTop = anchor?.offsetTop ?? 0;
    docClientW = document.documentElement.clientWidth || innerWidth;
    if (!home && prevGsH > 0 && gsH > prevGsH && Math.abs(window.scrollY - prevGsH) <= 2) {
      window.scrollTo({ top: gsH, behavior: "instant" });
    }
    hdrBottom = 0;
    if (slot) {
      const sy = window.scrollY;
      const r = slot.getBoundingClientRect();
      const hdrTop = hdr ? hdr.getBoundingClientRect().top : r.top;
      const offsetInHdr = r.top - hdrTop;
      const sheetTop = sheet.getBoundingClientRect().top + sy;
      slotMetrics = r.width ? { left: r.left, width: r.width, height: r.height, restTop: sheetTop + offsetInHdr, stuckTop: offsetInHdr } : null;
    } else {
      slotMetrics = null;
    }
  };
  syncMetrics();
  window.addEventListener("resize", syncMetrics, { passive: true });
  void document.fonts?.ready?.then(syncMetrics);
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(() => {
      if (document.documentElement.hasAttribute("data-moving") || isScrolling(260)) void whenScrollIdle(260).then(syncMetrics);
      else syncMetrics();
    }).observe(gs);
  }
  const coverOf = (): number => Math.max(0, Math.min(1, (window.scrollY - anchorTop) / (gsH || innerHeight)));
  const t0 = performance.now();

  // --- the overlay the loader and the ofuda are drawn on, and the corner ofuda's button
  const cv = document.createElement("canvas");
  cv.className = "ofuda-layer";
  cv.setAttribute("aria-hidden", "true");
  document.body.append(cv);
  const ctx = cv.getContext("2d")!;
  const corner = document.createElement("button");
  corner.type = "button";
  corner.className = "ofuda-btn";
  corner.setAttribute("aria-label", "Enter the world (the ofuda)");
  corner.title = "Enter the world";
  corner.hidden = true;
  // way 4's cut up to the game screen
  const cut = document.createElement("div");
  cut.className = "page-cut";
  cut.setAttribute("aria-hidden", "true");
  document.body.append(cut);
  // in the tab order right after the header
  if (hdr) hdr.after(corner);
  else sheet.prepend(corner);

  const seed = (Date.now() / 1000) | 0;
  // the pixel loader under "dex" (its box drawn on the overlay from this loop), and once it has gathered into the
  // ofuda, the paper alone in page space (art px = css px / kc), carried to the corner, the jetty or away
  const loader = createPixelLoader({ reduced, seed });
  let paper: PaperOfuda | null = null;
  /** The loader has gathered into the ofuda (landOnOfuda resolved) and the page's paper has taken over. */
  let landed = false;
  let landing = false;
  /** A poke on the ofuda: a puff of air (ms). */
  let pokeAt = -Infinity;

  // --- the world and the opening
  let world: ColumnWorld | null = window.__dexWorld ?? null;
  let worldReady = false;
  let failed: string | null = null;
  const onWorld = (w: ColumnWorld): void => {
    world = w;
    void w.ready?.then(() => {
      worldReady = true;
      lastSetCheck = -Infinity;
    }, (e: unknown) => {
      failed = e instanceof Error && /WebGL2/.test(e.message) ? "webgl" : "failed";
    });
  };
  if (world) onWorld(world);
  document.addEventListener("dex:world", (e) => onWorld((e as CustomEvent<ColumnWorld>).detail));
  const opening = initOpening({ reduced, world: () => world });
  // Save-Data, or a 2G-class line: the world waits to be asked (motion/world.ts marks it)
  let asked = !root.hasAttribute("data-world-ask");

  // --- "dex": written once the game screen is in view, and it stays
  let intro: IntroHandle | null = null;
  let markDone = false;
  // (the world and the website's windows wait for it: motion/quiet.ts, Dex 10-19 "when it draws 'dex' it lags")
  const startMark = (): void => {
    if (intro) return;
    try {
      markStart();
      intro = playIntro({ parent: title, reducedMotion: reduced.matches, stay: true, y: innerHeight < 480 ? 0.27 : MARK_Y });
      void intro.written.then(() => { markDone = true; quietDone(); });
    } catch {
      markDone = true;
      quietDone();
    }
  };

  // --- the state
  let state: FlowState = "loading";
  let way: Way | null = null;
  let wentDown = false;
  /** Way 2: going up to the game screen first. */
  let climbing: { at: number } | null = null;
  /** Way 4: the drift into the jetty, then the catch. */
  let drift: { at: number; from: { x: number; y: number } } | null = null;
  let caughtAt = -1;
  // Way 4 enters directly at Kagami's jetty (bar 6, never Ways 1-3's sky-fall plunge whose plates `s.plates` pre-warms):
  // as soon as the jetty's first scene & opening audio are ready, Way 4's CTA & live window open immediately.
  const isWay4Ready = (): boolean => worldReady && opening.ready() && !failed && !root.hasAttribute("data-world-ask");

  const setState = (s: FlowState): void => {
    if (s === state) return;
    state = s;
    root.dataset.flow = s;
    const b = bottomView(s);
    const syncJetty = (): void => {
      jetty?.toggleAttribute("data-her", b.zhusha);
      if (jettyGo) {
        const nextHidden = !b.button && !(state === "loading" && isWay4Ready());
        if (jettyGo.hidden !== nextHidden) jettyGo.hidden = nextHidden;
      }
    };
    // Avoid dirtying offscreen #jetty layout on the exact Continue click frame at y=0
    if (s === "ingame" && !jettyNear) window.setTimeout(syncJetty, 0);
    else syncJetty();
  };
  root.dataset.flow = state;
  setState("loading");
  jetty?.toggleAttribute("data-her", true);

  const isSetIn = (): boolean => {
    if (!worldReady || !opening.ready()) return false;
    if (world?.progress && world.progress() >= 1) return true;
    // the opening set itself: progress() can stop a hair short of 1 (0.7 + 0.1 + 0.1 + 0.1 is 0.9999999999999999 in
    // floating point, so it tops out at 0.99), and then the loader would never land
    const s = world?.openingSet?.() ?? null;
    return !!s && s.plates >= 1 && s.close && s.font && s.ofuda;
  };

  // rev 5 (Dex 10-19 18:34Z): the black loading screen is a slab above everything; the press drops the ofuda out of it.
  // No gust and no fade: the cover goes at once (the world shows the same black) and the world takes the paper over
  // where it hangs, at the same size and pose; the page keeps drawing it until the world says it has it.
  let handAt = -1;
  const handPaper = (): PaperFrom | null => {
    if (!paper || !landed) return null;
    const dpr = window.devicePixelRatio || 1;
    const k = Math.max(2, Math.round((innerHeight * dpr) / 540));
    const tx = paper.tie.x, ty = paper.tie.y;
    const nodes = Array.from(paper.p, (v, i) => (i % 3 === 0 ? v - tx : i % 3 === 1 ? v - ty : v));
    // (css px of the page's viewport: the world measures its own frame's place once the opening has laid it out)
    return { x: pos.x, y: pos.y, k, nodes };
  };
  const enter = (w: Way, liveBottom = false): void => {
    if (state !== "loaded" && !(w === "bottom" && state === "loading" && isWay4Ready())) return;
    way = w;
    if (home) goHome();
    const from = w !== "bottom" || liveBottom ? handPaper() : null;
    setState("ingame");
    intro?.release();
    if (w !== "bottom" || liveBottom) handAt = performance.now();
    gs.setAttribute("data-entered", "");
    if (!cont.hidden) cont.hidden = true;
    if (!corner.hidden) corner.hidden = true;
    document.dispatchEvent(new CustomEvent<EnterDetail>(ENTER_EVENT, { detail: { way: w, paper: from } }));
  };
  // (way 4 live: not before the window has opened over the paper's place)
  document.addEventListener("dex:paperworld", () => { if (handAt >= 0 && !grow) handAt = -2; });
  const toTop = (): void => {
    window.scrollTo({ top: 0, behavior: reduced.matches ? "instant" : "smooth" });
  };

  // way 1 and 3: "continue" (CHECK-1 item 12 rules)
  const guard = BEATS.ui.guardMs;
  let readyAt = Infinity;
  let downAt = -Infinity;
  let downPoke = false;
  const pokeRect = { x: 0, y: 0, w: 0, h: 0 };
  const inPoke = (x: number, y: number): boolean => x >= pokeRect.x && x <= pokeRect.x + pokeRect.w && y >= pokeRect.y && y <= pokeRect.y + pokeRect.h;
  const otherControl = (el: Element | null): boolean => !!el && el !== cont && !!el.closest("a, button, input, select, textarea, [role='button']");
  const press = (): void => enter(wentDown ? "top" : "continue");
  gs.addEventListener("pointerdown", (e) => {
    opening.unlock();
    downAt = performance.now();
    downPoke = inPoke(e.clientX, e.clientY);
    if (downPoke && landed) pokeAt = performance.now();
  });
  gs.addEventListener("click", (e) => {
    if (state !== "loaded") return;
    if (pressContinues({ ready: !cont.hidden, readyAt, guardMs: guard, downAt, onStage: downPoke, onOtherControl: otherControl(e.target as Element | null) })) press();
  });
  document.addEventListener("keydown", (e) => {
    opening.unlock();
    if (state !== "loaded" || cont.hidden) return;
    if (!pressContinues({ ready: !cont.hidden, readyAt, guardMs: guard, downAt: performance.now(), onStage: false, onOtherControl: otherControl(document.activeElement), repeat: e.repeat, key: e.key })) return;
    e.preventDefault();
    press();
  });
  document.addEventListener("pointerdown", () => opening.unlock(), { capture: true, passive: true });

  // way 2: the corner ofuda
  corner.addEventListener("click", () => {
    if (state !== "loaded" || climbing || drift) return;
    opening.unlock();
    climbing = { at: performance.now() };
    toTop();
  });

  // way 4: "experience the world we made" (always visible & clickable — if TESU is still warming, wake it & enter on ready)
  let pendingJettyEnter = false;
  const launchWay4 = (): void => {
    opening.unlock();
    if (jettyGo) jettyGo.hidden = true;
    // live: the world in the window takes the corner's ofuda where it is and the window opens to the full screen
    // while the website slides off around it; the page holds its paper still until the window has opened
    if (live) {
      const r = live;
      grow = { at: performance.now(), rect: { left: r.left, top: r.top, width: r.width, height: r.height }, top: liveTop };
      document.dispatchEvent(new CustomEvent("dex:slideoff", { detail: { rect: grow.rect, duration: reduced.matches ? 0 : GROW_S * 1000, ease: "expo.inOut" } }));
      enter("bottom", true);
      return;
    }
    drift = { at: performance.now(), from: { x: pos.x, y: pos.y } };
  };
  jettyGo?.addEventListener("click", () => {
    if (state === "ingame" || climbing || drift || grow) return;
    opening.unlock();
    if (state === "loaded" || (state === "loading" && isWay4Ready())) {
      pendingJettyEnter = false;
      launchWay4();
      return;
    }
    if (failed) {
      location.href = "/tesu/";
      return;
    }
    pendingJettyEnter = true;
    asked = true;
    root.removeAttribute("data-world-ask");
    warmAsked = true;
    document.dispatchEvent(new CustomEvent("dex:loadworld"));
    document.dispatchEvent(new CustomEvent("dex:warmworld"));
    jettyGo.hidden = true;
    if (jettyNote) {
      jettyNote.textContent = "entering the world…";
      jettyNote.hidden = false;
    }
  });

  // --- way 4, live (Dex 10-19 18:34Z: "the ofuda in the top-right corner drifts into position the same seamless way,
  // as the website around the world window slides off screen"): while the jetty is on screen and the world waits
  // for the press, the live world is laid over the jetty's window (the game screen above the website, clipped to the
  // window's rect; the iframe never moves), holding way 4's first frame with her where the jetty shows her, at that
  // size. The press opens the clip to the full screen while the website slides off (lane G, dex:slideoff); then the
  // page goes to the top behind the full-screen world (its normal place there is the same full screen), all at once.
  let live: DOMRect | null = null;
  let grow: { at: number; rect: { left: number; top: number; width: number; height: number }; top: number } | null = null;
  let liveTop = 0;
  let held = "";
  let lastWinKey = "";
  let holdBottomAt = -1;
  let jettyWarmSent = false;
  const setJettyWarm = (on: boolean): void => {
    if (on === jettyWarmSent) return;
    jettyWarmSent = on;
    document.dispatchEvent(new CustomEvent("dex:jettywarm", { detail: on }));
  };
  // Verify the live TESU iframe has actually finished painting Kagami's jetty play-tiles before revealing
  // html.world-window (prevents a 1-frame flash of Zhusha floating over bare water before planks paint).
  const isBottomPainted = (now: number): boolean => {
    if (holdBottomAt < 0 || now - holdBottomAt < 100) return false;
    const ifr = gs.querySelector<HTMLIFrameElement>("[data-world-frame]");
    const g = (ifr?.contentWindow as { __tesu?: { game?: { loading?: boolean; shown?: boolean; sprites?: { waiting?: number } } } } | null)?.__tesu?.game;
    if (g) return !!g.shown && (g.sprites?.waiting ?? 0) === 0;
    return now - holdBottomAt >= 300;
  };
  const jettyScene = jetty?.querySelector<HTMLElement>("[data-jetty-scene]") ?? null;
  let jettyNear = !jetty || typeof IntersectionObserver !== "function";
  if (jetty && typeof IntersectionObserver === "function") {
    new IntersectionObserver((entries) => {
      for (const e of entries) jettyNear = e.isIntersecting;
    }, { rootMargin: "1000px 0px" }).observe(jetty);
  }
  let prevScrollY = window.scrollY;
  let lastScrollAt = 0;
  let warmAsked = false;
  const ease = (u: number): number => (u < 0.5 ? 16 * u ** 5 : 1 - (-2 * u + 2) ** 5 / 2);
  const setLive = (on: boolean): void => {
    if (root.classList.contains("world-window") === on) return;
    root.classList.toggle("world-window", on);
    if (on && home) goHome();
    document.dispatchEvent(new CustomEvent("dex:worldwindow"));
    if (!on) {
      held = "";
      lastWinKey = "";
      (world as ColumnWorld & { hold?: ColumnWorld["hold"] } | null)?.hold?.("top");
    }
  };
  const liveTick = (now: number): void => {
    const scene = jettyScene;
    const w = world as ColumnWorld | null;
    const canLive = !!scene && !!w?.hold && worldReady && !failed && !root.hasAttribute("data-world-ask");
    if (grow) {
      const u = reduced.matches ? 1 : Math.min(1, (now - grow.at) / (GROW_S * 1000));
      const e = ease(u), r = grow.rect;
      ws.setProperty("--win-t", `${(grow.top * (1 - e)).toFixed(2)}px`);
      ws.setProperty("--win-l", `${(r.left * (1 - e)).toFixed(2)}px`);
      ws.setProperty("--win-r", `${((innerWidth - r.left - r.width) * (1 - e)).toFixed(2)}px`);
      ws.setProperty("--win-b", `${((innerHeight - r.top - r.height) * (1 - e)).toFixed(2)}px`);
      if (u >= 1) {
        // open: the page goes to the top behind it (the world's own place there is this same full screen)
        grow = null;
        live = null;
        window.scrollTo({ top: 0, behavior: "instant" });
        setLive(false);
        document.dispatchEvent(new CustomEvent("dex:slideback"));
      }
      return;
    }
    const wasLive = live !== null;
    live = null;
    const bottomReady = state === "loaded" || (state === "loading" && isWay4Ready());
    if (!canLive || !bottomReady || drift || climbing || (!wasLive && !jettyNear)) {
      setJettyWarm(false);
      holdBottomAt = -1;
      setLive(false);
      return;
    }
    // Wait until actual scroll pauses (~80 ms) before switching TESU to bottom-jetty mode (0 mid-scroll spikes).
    if (!wasLive && (root.hasAttribute("data-moving") || (lastScrollAt > 0 && now - lastScrollAt < 80))) return;
    const r = scene.getBoundingClientRect();
    const hb = hdr ? (hdrBottom || (hdrBottom = hdr.getBoundingClientRect().bottom)) : 0;
    if (r.bottom <= Math.max(r.top, hb) + 8 || r.top >= innerHeight || r.width < 8) {
      setJettyWarm(false);
      holdBottomAt = -1;
      setLive(false);
      return;
    }
    // the window reaches up under the header when the scene starts at its foot (the header covers it; as the header
    // slides off at the press the world is already there, never the page's black)
    const top = r.top <= hb + 1 ? 0 : r.top;
    liveTop = top;
    const wt = top.toFixed(2), wl = r.left.toFixed(2), wr = (innerWidth - r.right).toFixed(2), wb = (innerHeight - r.bottom).toFixed(2);
    const winKey = `${wt},${wl},${wr},${wb}`;
    if (winKey !== lastWinKey) {
      lastWinKey = winKey;
      ws.setProperty("--win-t", `${wt}px`);
      ws.setProperty("--win-l", `${wl}px`);
      ws.setProperty("--win-r", `${wr}px`);
      ws.setProperty("--win-b", `${wb}px`);
    }
    // her soles and size as the jetty draws her (motion/sky.ts), in shares of the world's (full-screen) frame
    const sol = scene.dataset.soles?.split(",").map(Number), art = Number(scene.dataset.art ?? 0);
    if (sol && sol.length === 2) {
      const fx = (r.left + sol[0]!) / innerWidth, fy = (r.top + sol[1]!) / innerHeight;
      const key = `${fx.toFixed(4)},${fy.toFixed(4)},${art.toFixed(3)}`;
      if (key !== held) {
        held = key;
        if (holdBottomAt < 0) holdBottomAt = now;
        w!.hold!("bottom", fx, fy, art);
      }
    }
    // Keep the grounded static .jetty canvas visible until the iframe's jetty planks & sprites finish painting
    if (!wasLive && !isBottomPainted(now)) {
      setJettyWarm(true);
      return;
    }
    setJettyWarm(false);
    live = r;
    setLive(true);
  };
  const ws = (document.querySelector<HTMLElement>("[data-world-mount]") ?? gs).style;

  // --- the status line under the loader
  let statusKey = "";
  const say = (key: string, html: string): void => {
    if (key === statusKey) return;
    statusKey = key;
    status.innerHTML = html;
    status.querySelector<HTMLButtonElement>("[data-world-ask]")?.addEventListener("click", () => {
      asked = true;
      root.removeAttribute("data-world-ask");
      document.dispatchEvent(new CustomEvent("dex:loadworld"));
    });
  };

  // --- the address (home only)
  const sections = SECTIONS.map(([id, path]) => [document.getElementById(id), path] as const).filter(([el]) => !!el) as [HTMLElement, string][];
  let address = location.pathname;
  const goHome = (): void => {
    if (location.pathname !== "/") history.replaceState(history.state, "", "/" + location.search);
    address = "/";
  };
  if (home) {
    // Following a link from here: the homepage's history entry goes back to "/" first, so the navigation is an
    // ordinary new entry and Back returns to the homepage, scrolled where it was.
    document.addEventListener("click", (e) => {
      if (e.defaultPrevented || e.button !== 0) return;
      const a = (e.target instanceof Element ? e.target : null)?.closest<HTMLAnchorElement>("a[href]");
      if (!a || a.hasAttribute("download") || (a.target && a.target !== "_self")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search && url.hash) return;
      goHome();
    }, true);
    window.addEventListener("pagehide", () => goHome());
  }
  let lastRouteY = -1;
  let sectionTops: [number, string][] = [];
  let jettyDocTop = Infinity;
  const docTop = (el: HTMLElement): number => {
    let y = 0;
    for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) y += n.offsetTop;
    return y;
  };
  const measureRoute = (): void => {
    sectionTops = sections.map(([el, p]) => [docTop(el), p]);
    jettyDocTop = jetty ? docTop(jetty) : Infinity;
  };
  measureRoute();
  window.addEventListener("resize", measureRoute);
  window.addEventListener("load", measureRoute, { once: true });
  void document.fonts?.ready?.then(measureRoute);
  if (typeof ResizeObserver === "function") {
    let rT = 0;
    const rObs = new ResizeObserver(() => {
      clearTimeout(rT);
      rT = window.setTimeout(() => {
        if (root.hasAttribute("data-moving") || isScrolling(260)) void whenScrollIdle(260).then(measureRoute);
        else measureRoute();
      }, 150);
    });
    rObs.observe(document.body);
    rObs.observe(sheet);
  }
  const route = (vh: number, scrolling: boolean): void => {
    if (!home) return;
    // Never replaceState /blog/ while entering the world or inside the bottom Way-4 live world window
    if (state === "ingame" || grow || drift || climbing || root.classList.contains("world-window")) {
      goHome();
      return;
    }
    // Update browser address cleanly once scroll pauses: avoids 5+ mid-scroll history commits & /favicon.svg refetches
    if (scrolling) return;
    const sy = window.scrollY;
    if (sy === lastRouteY) return;
    lastRouteY = sy;
    const st = history.state as { gallery?: string } | null;
    if (st && typeof st === "object" && "gallery" in st) return; // the gallery's viewer owns the address
    const cut = sy + vh / 2;
    let path = "/";
    if (cut < jettyDocTop) {
      for (const [top, p] of sectionTops) if (top <= cut) path = p;
    }
    if (path !== address) {
      address = path;
      history.replaceState(history.state, "", path);
    }
  };

  // --- the frame loop
  // Tight 64x64 art-px overlay canvas positioned via translate3d around the ofuda/loader (100x fewer pixels than
  // a full-viewport canvas, and zero pixel uploads while the ofuda is parked during website scroll).
  const LAYER_ART = 64;
  let cvBox = 0;
  let cvDpr = 0;
  let cvTx = NaN;
  let cvTy = NaN;
  let cvHidden = false;
  let lastDrawAt = -Infinity;
  let stepAcc = 0;
  let staticDrawKey = "";
  let lastSetCheck = -Infinity;
  let cornerBox = "";
  let awayOn = false;
  let last = performance.now();
  const pos = { x: innerWidth / 2, y: innerHeight * STAGE_Y };
  let placed = false;
  let drawn = false;
  let paperFresh = false;
  let tickRaf = 0;
  const tick = (now: number): void => {
    tickRaf = 0;
    if (document.hidden) return;
    // after a stall (the world's loading can hold the page for seconds) it snaps to where it belongs
    const stalled = now - last > 100;
    const frameDt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const dpr = window.devicePixelRatio || 1;
    const vw = innerWidth, vh = innerHeight;
    const scrolling = root.hasAttribute("data-moving") || isScrolling(350);
    const jumped = Math.abs(window.scrollY - prevScrollY) > vh * 0.6;
    if (window.scrollY !== prevScrollY) {
      prevScrollY = window.scrollY;
      lastScrollAt = now;
    }
    const h = gsH || vh;
    const cover = coverOf();
    const p = (now - t0) / 1000;
    if (cover < 0.98) { if (cover < 0.02) startMark(); }
    // opened covered (a deep link, a restored scroll): no mark now, so nothing waits for one
    else if (!intro) quietDone();
    // Release world & windows as soon as the user begins scrolling off y=0 (cover >= 0.02) via macrotask yield
    // (Round 80 S-HUNT-80-01: avoids blocking the first cold wheel rAF callback with a 70ms synchronous mount burst!).
    if (cover >= 0.02 && !markDone) { markDone = true; window.setTimeout(() => quietDone(), 0); }
    // eager background world warm-up once near Way-4 (#jetty) AND scroll has genuinely settled (>= 650 ms uninterrupted
    // quiet frames), so brief bottom bounces (e.g. scrollWarmGpu turnaround) never trigger a mid-scroll /tesu/ WebGL
    // mount while real Way-4 arrivals still warm promptly right after landing.
    if (!warmAsked && state === "loading" && asked && !failed && jettyNear && !scrolling && !isScrolling(650) && (!lastScrollAt || now - lastScrollAt >= 650)) {
      warmAsked = true;
      document.dispatchEvent(new CustomEvent("dex:warmworld"));
    }
    const away = cover > 0.5;
    if (away !== awayOn) {
      awayOn = away;
      root.classList.toggle("gs-away", away);
    }
    opening.covered(cover >= 0.999);

    // loading -> loaded (poll world progress every 45 ms so Way-4 transitions immediately once warmed)
    if (state === "loading" && !failed && now - lastSetCheck >= 45) {
      lastSetCheck = now;
      if (isSetIn()) {
        setState("loaded");
        landing = true;
        void loader.landOnOfuda().then(() => { landing = false; landed = true; paperFresh = true; });
      }
    }
    if (state === "loading") {
      if (failed) {
        say(failed, failed === "webgl"
          ? `the world needs a newer browser · <a href="#site">visit the site ↓</a>`
          : `the world couldn't load · <a href="#site">you can still use the site ↓</a>`);
      } else if (!asked) {
        say("ask", `the world is big (about ${WORLD_MB} MB) · <button type="button" class="gs-ask" data-world-ask>load it</button>`);
      } else if (p >= BEATS.ui.slowAt) {
        say("slow", `still loading the world · <a href="#site">you can visit the site meanwhile ↓</a>`);
      } else {
        say("loading", "loading the world");
      }
    }

    // the pixel scale: the ofuda at about the size it is in the game (12 x 30 css px on a desktop); the loader's box
    // at the same scale on the game screen, at half of it (whole device px) in the header's slot
    const k = Math.max(2, Math.round((vh * dpr) / 540));
    const kc = k / dpr;
    if (cover > 0.9) wentDown = true;

    const boxDev = LAYER_ART * k;
    if (boxDev !== cvBox || dpr !== cvDpr) {
      cvBox = boxDev;
      cvDpr = dpr;
      cv.width = boxDev;
      cv.height = boxDev;
      const css = `${boxDev / dpr}px`;
      cv.style.width = css;
      cv.style.height = css;
      drawn = false;
      staticDrawKey = "";
    }

    // where it wants to be (pure arithmetic from cached anchorTop: zero layout reads per scroll frame!)
    const headerStuck = cover >= 1 && window.scrollY > anchorTop + h + 8;
    const gsTop = headerStuck ? 0 : Math.max(0, anchorTop - window.scrollY);
    const stageY = vh < 480 ? 0.5 : STAGE_Y;
    const homeAt = { x: vw / 2, y: Math.round(gsTop + h * stageY) };
    // the website's corner: the slot in the header (right of World, or left of Menu), the thing centred in it;
    // never lower than home (it rides up with the website as it comes up)
    const f = trail(cover);
    const inSlot = f > 0.55;
    // Under prefers-reduced-motion the corner slot shows the static 7x13 ofuda at crisp badge scale kSlotOfuda
    // (14x26 CSS px, centered inside the 44px .hdr__slot), while the full-screen hero preloader shows a complete
    // static Enso ring emblem (never a tiny sliver); while the live 36x36 spinning ring sits in .hdr__slot, cap to
    // 1 CSS px/art px (Math.round(dpr)) so it fits inside with clean margin at 390..2560px.
    const ofudaSized = landed || (reduced.matches && inSlot);
    const kSlotOfuda = Math.min(k, Math.max(1, Math.floor((30 * dpr) / OFUDA_H)));
    const kL = !inSlot ? k : ofudaSized ? kSlotOfuda : Math.max(1, Math.round(dpr));
    const kcL = kL / dpr;
    // (positions are the ofuda's tie: the middle of its top edge; the box is drawn round it — zero per-frame layout reads!)
    const srTop = slotMetrics ? Math.max(slotMetrics.stuckTop, slotMetrics.restTop - window.scrollY) : 0;
    const sr = slotMetrics ? { left: slotMetrics.left, right: slotMetrics.left + slotMetrics.width, top: srTop, bottom: srTop + slotMetrics.height, width: slotMetrics.width, height: slotMetrics.height } : undefined;
    const cornerAt = sr && sr.width
      ? {
        x: sr.left + sr.width / 2,
        y: Math.min(ofudaSized ? sr.top + (sr.height - OFUDA_H * (landed ? kc : kcL)) / 2 : sr.top + sr.height / 2 - (BOX_H / 2 - TIE.y) * kcL, homeAt.y),
      }
      : { x: docClientW - 30, y: Math.min(homeAt.y, 78) };
    let target = trailPoint(f, homeAt, cornerAt, vw);
    // the air the paper hangs in: the loader's own breeze at home, a headwind while it trails, a still corner
    let wind = 6, gust = 0.4, show = true;
    if (f > 0.02 && f < 0.98) { wind = -40; gust = 1; }
    else if (f >= 0.98) { wind = 4; gust = 0.3; }

    // way 4, live: the world laid over the jetty's window (and, after the press, opening to the full screen)
    liveTick(now);

    // way 2: up to the game screen, then the same cutscene
    if (climbing) {
      if (window.scrollY <= 2 || now - climbing.at > 1800) {
        climbing = null;
        if (window.scrollY > 2) window.scrollTo({ top: 0, behavior: "instant" });
        enter("corner");
      }
    }
    // way 4: the drift into the jetty, the catch, then the game
    if (drift && her) {
      // onto the tie on her hat (motion/sky.ts places .jetty__hat there from her idle drawing; the ofuda's top on it)
      const r = (her.querySelector(".jetty__hat") ?? her).getBoundingClientRect();
      const to = { x: r.left + r.width / 2, y: r.top };
      const u = reduced.matches ? 1 : Math.min(1, (now - drift.at) / (DRIFT_S * 1000));
      target = driftPoint(u, drift.from, to);
      wind = -120 * (1 - u);
      gust = 1;
      if (u >= 1 && caughtAt < 0) {
        caughtAt = now;
        jetty?.setAttribute("data-caught", "");
      }
      if (caughtAt >= 0) {
        show = false;
        if (now - caughtAt > (reduced.matches ? 0 : CAUGHT_S * 1000)) {
          drift = null;
          climbing = null;
          // up to the game screen in one cut under a short cover (never a long ride back through the website),
          // and the game starts from the catch's way in
          if (reduced.matches) {
            window.scrollTo({ top: 0, behavior: "instant" });
            enter("bottom");
          } else {
            cut.classList.add("is-on");
            window.setTimeout(() => {
              window.scrollTo({ top: 0, behavior: "instant" });
              enter("bottom");
              cut.classList.remove("is-on");
            }, CUT_S * 1000);
          }
        }
      }
    }

    // after the press: it hangs still where it is (the world draws the same paper under it) until the world has it
    if (handAt >= 0) {
      target = { x: pos.x, y: pos.y };
      wind = 0;
      gust = 0;
      if (now - handAt > (grow ? GROW_S * 1000 + 600 : 600)) handAt = -2;
    } else if (state === "ingame") show = false;

    // it eases toward where it is going (paper on the wind, not a cursor); once the hero is mostly covered (>= 0.82),
    // after a stall, or on a jump into the corner slot it locks cleanly into .hdr__slot so it never hovers over page content
    if (!placed || reduced.matches || stalled || (cover >= 0.82 && !drift) || (jumped && !drift && f >= 0.98)) {
      pos.x = target.x;
      pos.y = target.y;
      if (placed && (stalled || jumped) && paper) { paper.moveTie(target.x / kc, target.y / kc); paper.reset(); }
      placed = true;
    } else {
      const ease = drift ? 1 - Math.pow(0.00002, frameDt) : 1 - Math.pow(0.00012, frameDt);
      pos.x += (target.x - pos.x) * ease;
      pos.y += (target.y - pos.y) * ease;
    }

    // the loader and the ofuda
    // (in game, once the gust has gone, the layer is cleared once and hidden so Skia skips it completely)
    const asking = !asked || !!failed;
    const hideCanvas = !show || (!landed && asking && !landing);
    if (hideCanvas) {
      if (drawn) {
        ctx.clearRect(0, 0, cv.width, cv.height);
        drawn = false;
        staticDrawKey = "";
      }
      if (!cvHidden) {
        cv.style.visibility = "hidden";
        cvHidden = true;
      }
      stepAcc = 0;
    } else {
      if (cvHidden) {
        cv.style.visibility = "";
        cvHidden = false;
      }
      const orgX = Math.round((pos.x * dpr) / k) * k - 32 * k;
      const orgY = Math.round((pos.y * dpr) / k) * k - 24 * k;
      const tx = orgX / dpr, ty = orgY / dpr;
      const movedCanvas = tx !== cvTx || ty !== cvTy;
      // Always sync compositor transform even while scrolling so an instant jump off the hero never leaves the
      // ofuda frozen at mid-screen over project cards until the scroll cooldown ends.
      if (movedCanvas) {
        cvTx = tx;
        cvTy = ty;
        cv.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
      }
      const parked = f >= 0.98 && !drift && !climbing && handAt < 0
        && now - pokeAt > 650
        && Math.abs(target.x - pos.x) < 0.25 && Math.abs(target.y - pos.y) < 0.25;
      stepAcc = Math.min(0.05, stepAcc + frameDt);
      let shouldDraw: boolean;
      let nextStaticKey = "";
      if ((parked && scrolling || handAt >= 0) && drawn && !paperFresh && !movedCanvas && !jumped) {
        // Pause corner redraws during scroll & skip redundant static uploads while frozen during dex:paperworld handoff
        shouldDraw = false;
        stepAcc = 0;
      } else if (reduced.matches && drawn && !paperFresh) {
        nextStaticKey = `${orgX},${orgY},${Math.round(pos.x * dpr)},${Math.round(pos.y * dpr)},${k},${kL},${landed ? 1 : 0},${inSlot ? 1 : 0},${failed ? 1 : 0}`;
        shouldDraw = nextStaticKey !== staticDrawKey;
      } else {
        // (Dex 12-09) the talisman flutters on the catch clip's cadence (7.5 fps: the drawings the world hands it to);
        // the loader's ink ring before it stays smooth. A move of its tie still redraws at once.
        const minGap = landed ? 1000 / 7.5 : parked ? 33 : 16;
        shouldDraw = !drawn || paperFresh || movedCanvas || jumped || stalled || now - lastDrawAt >= minGap;
      }
      if (shouldDraw) {
        const dt = stepAcc;
        stepAcc = 0;
        lastDrawAt = now;
        ctx.clearRect(0, 0, cv.width, cv.height);
        ctx.globalAlpha = failed ? 0.4 : 1;
        const onLight = inSlot && !drift;
        if (!landed) {
          // the loader (gathering into the ofuda once the world is in), its tie at `pos`
          if (!asking || state !== "loading") loader.tick(dt);
          const drawX = Math.round(((pos.x - TIE.x * kcL) * dpr) / kL) * kL;
          const drawY = Math.round(((pos.y - TIE.y * kcL) * dpr) / kL) * kL;
          if (reduced.matches && !inSlot) loader.drawStaticRingTo(ctx, drawX - orgX, drawY - orgY, kL);
          else loader.drawTo(ctx, drawX - orgX, drawY - orgY, kL, onLight);
          if (reduced.matches) staticDrawKey = nextStaticKey || `${orgX},${orgY},${Math.round(pos.x * dpr)},${Math.round(pos.y * dpr)},${k},${kL},0,${inSlot ? 1 : 0},${failed ? 1 : 0}`;
        } else {
          // the paper alone, from where the loader's paper hangs at the landing (at rest then: no jump)
          if (!paper || paperFresh) {
            paper = new PaperOfuda({ tie: { x: pos.x / kc, y: pos.y / kc }, seed });
            paperFresh = false;
          }
          paper.wind.x = wind;
          paper.wind.y = 0;
          paper.gust = Math.max(gust, 1.4 * Math.max(0, 1 - (now - pokeAt) / 600));
          paper.moveTie(pos.x / kc, pos.y / kc);
          // reduced motion: it never moves (it hangs straight from its tie)
          if (reduced.matches) paper.reset();
          // (at the press it holds the pose the world took over, until the world draws it)
          else if (handAt < 0) paper.step(dt);
          paper.drawTo(ctx, -orgX, -orgY, k, onLight);
          if (reduced.matches) staticDrawKey = nextStaticKey || `${orgX},${orgY},${Math.round(pos.x * dpr)},${Math.round(pos.y * dpr)},${k},${kL},1,${inSlot ? 1 : 0},${failed ? 1 : 0}`;
        }
        ctx.globalAlpha = 1;
        drawn = true;
      }
    }

    // the poke zone (on the game screen only)
    const szW = (landed ? 16 : BOX_W) * kc, szH = (landed ? OFUDA_H + 6 : BOX_H) * kc;
    pokeRect.x = pos.x - szW / 2 - 10;
    pokeRect.y = pos.y - (landed ? 0 : TIE.y * kc) - 10;
    pokeRect.w = szW + 20;
    pokeRect.h = cover < 0.5 && show ? szH + 20 : 0;

    // the game screen's own bits
    const top = topView(state);
    const showCont = top.cont && way === null && !drift && caughtAt < 0 && landed && markDone && cover < 0.4 && !climbing;
    if (showCont && cont.hidden) {
      cont.hidden = false;
      readyAt = now;
    } else if (!showCont && !cont.hidden) {
      cont.hidden = true;
      readyAt = Infinity;
    }
    status.hidden = state !== "loading";
    const way4Up = state === "loaded" || (state === "loading" && isWay4Ready());
    if (pendingJettyEnter && way4Up && !drift && !grow && !climbing) {
      pendingJettyEnter = false;
      launchWay4();
    }
    const jettyBusy = state === "ingame" || !!drift || !!grow || !!climbing || pendingJettyEnter;
    if (jettyGo) jettyGo.hidden = jettyBusy || !!failed;
    if (jettyNote) jettyNote.hidden = !pendingJettyEnter && !failed;

    // the corner ofuda is a way in (way 2) once it has settled there
    const inCorner = cornerView(state) === "ofuda" && f >= 0.98 && landed && !climbing && !drift && show;
    corner.hidden = !inCorner;
    if (inCorner) {
      // the button covers the slot (a steady target), kept inside the screen
      const b = sr && sr.width ? { x0: sr.left, y0: sr.top, x1: sr.right, y1: sr.bottom } : { x0: pos.x - 12, y0: pos.y - 4, x1: pos.x + 12, y1: pos.y + OFUDA_H * kc + 4 };
      const x0 = Math.max(0, Math.round(b.x0 - 4)), y0 = Math.max(0, Math.round(b.y0 - 2));
      const bw = Math.min(vw - x0, Math.round(b.x1 - b.x0 + 8)), bh = Math.round(b.y1 - b.y0 + 4);
      const nextBox = `${x0},${y0},${bw},${bh}`;
      if (nextBox !== cornerBox) {
        cornerBox = nextBox;
        corner.style.left = `${x0}px`;
        corner.style.top = `${y0}px`;
        corner.style.width = `${bw}px`;
        corner.style.height = `${bh}px`;
      }
    }

    route(vh, scrolling);
    if (!document.hidden) tickRaf = requestAnimationFrame(tick);
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (tickRaf) { cancelAnimationFrame(tickRaf); tickRaf = 0; }
    } else if (!tickRaf) {
      last = performance.now();
      tickRaf = requestAnimationFrame(tick);
    }
  });
  // Release afterMark() immediately if already covered on init or the instant the visitor scrolls past halfway
  // (shaves a full rAF off #projects hero window first-paint without affecting y=0 "dex" drawing).
  const checkEarlyMark = (): void => {
    if (markDone) return;
    if (coverOf() >= 0.02) {
      markDone = true;
      quietDone();
      window.removeEventListener("scroll", checkEarlyMark);
    }
  };
  checkEarlyMark();
  if (!markDone) window.addEventListener("scroll", checkEarlyMark, { passive: true });
  if (!document.hidden) tickRaf = requestAnimationFrame(tick);

  window.__dexFlow = () => ({
    state, cover: coverOf(), trail: trail(coverOf()),
    // ("done" once the paper has taken over: the checks' word for landed)
    stage: landed ? "done" : loader.phase, shown: [], way, corner: cornerView(state),
  });
}
