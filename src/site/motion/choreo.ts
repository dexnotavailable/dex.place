// The home page's choreography (Dex 10-19: "more aggro ... scrolling down should really give you a premium website";
// built to lanes/motion/DESIGN-1019.md 3 and 4). Own chunk, loaded by main.ts on the home page only (never with reduced
// motion: the page is then simply all there). The world never moves with the scroll; the website does:
// - every band (render/landing.ts homeBand): its strip whips in from its side, latched to the scroll (it follows on
//   the way in, never goes back while you read) and fully in exactly as the change of place under it comes into view;
//   then its head plays (the title rises in its line mask); the panel slides in from the same side once its top is on
//   the screen (a triggered slide with its shade riding along, never a scrub that could stall half way); most of the
//   way through it the content lands in batches as it comes up, and the stitch flies in from the world side; the spine
//   draws; the fore piece rides the scroll a little faster than the paper; leaving, the paper backs off toward its edge
//   (desktop). A band that drops wholly below the screen again is set back, so scrolling down replays it.
// - the footer is the last strip: its paper rises over the lake, then its rows land.
// - the cards (lane K's deck, motion/pcard.ts): primed, then their entrance when the projects panel is in.
// - alive: the scroll's speed n (-1..1) leans the strip titles and the fore, and K's cards read it (velocity()).
// - arm time: a band already reached is simply there; a nav jump or focus settles what it passes; a watchdog lands
//   anything left waiting on screen. On the screen a settle plays the rest of the entrance out (SETTLE_TIME); only
//   what is off the screen is simply set.
// Lenis (the smooth wheel) ships last (phase G3, after lane F's OK): until then only ?smooth=lenis turns it on, and it
// comes in its own chunk then (site loop v4 round 1: bundled here it cost ~4 KB gzip of the motion budget on every visit).

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type Lenis from "lenis";
import {
  BANNER_AT, CONTENT_GATE, FAST_N, FAST_V, HEAD_LEAD, PANEL_AT, PANEL_IN_AT, PANEL_IN_EVENT, PANEL_TIME, PHONE_TIME, SETTLE_TIME,
  SPINE_AT, STRIP_START, contentFrom,
  foreY, isBelow, latch, liftY, onScreen, panelFrom, speedOf, stitchFrom, stripEnd, stripPose, worldShift, type Side,
  type Variant,
} from "./choreo-plan.ts";
import { initPointer, type Pointer } from "./pointer.ts";
import { isScrolling, noteScrollIntent, whenScrollIdle } from "./quiet.ts";
import { scroller, useSmooth } from "./scroller.ts";
import { SLIDEBACK_EVENT, SLIDEOFF_EVENT } from "./slideoff.ts";

gsap.registerPlugin(ScrollTrigger);

/** Lane F's "a way in starts the game" (motion/enter.ts ENTER_EVENT; named here so this chunk never pulls the opening's
 *  audio in with it; a test keeps the two the same). */
export const WAY_IN_EVENT = "dex:enter";

/** What GSAP leaves on a thing it moved, taken off once it has landed (so the CSS has it back). */
const CLEAR = "transform,opacity,visibility,translate,rotate,scale";
/** Round 017: a band's head starts this far through its strip's slide (it waited for the whole slide, so the title only
 *  began as the band reached the reading zone)... */
const HEAD_AT = 0.35;
/** ...and a head whose top is above this share of the screen is simply finished (a fling, a jump, a capture). */
const HEAD_SNAP = 0.85;

interface Band {
  el: HTMLElement;
  s: Side;
  /** the strip's latched progress */
  sp: number;
  /** wholly in: strip, panel, gate (content further down still lands as it comes up) */
  landed: boolean;
  headPlayed: boolean;
  /** the panel's slide has started / finished */
  panelIn: boolean;
  panelDone: boolean;
  gateOpen: boolean;
  /** a settle asked for everything at once (the gate lands every block, not only the ones that came up) */
  all: boolean;
  queue: HTMLElement[];
  seenAt: number;
  on: boolean;
  /** Lands the band: plays the rest of its entrance out if it is on the screen, else (or now) simply sets it. True when
   *  it was set. */
  settle(now?: boolean): boolean;
  reset(): void;
  stripTitle: HTMLElement | null;
  stripSurfaces: HTMLElement[];
  fore: HTMLElement | null;
  foreBase: number;
  lastN: number;
  lastFore: number;
  /** the strip itself on the screen (the band can be on while its strip is long gone above), and the shear last written
   *  (in 1/20 steps: site loop v3 round 2, a style write on every strip each tick cost frames at 1366) */
  stripOn: boolean;
  lastNq: number;
  /** what waits on the gate (the cards' deck); fast: the band came in fast, so it plays compressed */
  onGate: ((fast: boolean) => void) | null;
  /** the strip's light under the pointer (fine pointers), and its x last written */
  glare: HTMLElement | null;
  lastGx: number;
  /** the band's world and shades under the pointer (DESIGN-1019 4.2): its place's canvas (painted late: looked up until
   *  found), the shades, and what was last written */
  scene: HTMLCanvasElement | null;
  shades: HTMLElement[];
  lastWx: number;
  lastWy: number;
  lastSx: number;
  lastSy: number;
}

/** Parts switched off for a visit (diagnosis on a real device: ?choreo-off=tick,drift,fore,refresh,head,content). */
const OFF = new Set((new URLSearchParams(location.search).get("choreo-off") ?? "").split(",").filter(Boolean));

export function initChoreo(fine: MediaQueryList): void {
  const root = document.documentElement;
  const mm = gsap.matchMedia();
  ScrollTrigger.config({ ignoreMobileResize: true });
  mm.add("(prefers-reduced-motion: no-preference)", () => {
    const phone = matchMedia("(max-width: 699px)").matches;
    const desktop = matchMedia("(min-width: 1100px)").matches;
    const T = phone ? PHONE_TIME : 1;
    root.setAttribute("data-choreo", "");
    let lenis: Lenis | null = null, gone = false;
    if (fine.matches && /[?&]smooth=lenis/.test(location.search)) {
      void smoothWheel(root).then((l) => { if (gone) { l.destroy(); useSmooth(null); } else lenis = l; }, (error: unknown) => console.error("[site] lenis failed", error));
    }

    // --- the scroll's speed, n: our own measure each ticker frame (works with Lenis and with native touch scrolling)
    const speed = { n: 0 };
    const toN = gsap.quickTo(speed, "n", { duration: 0.4, ease: "power3.out" });
    let lastY = window.scrollY;
    let lastSpeed = 0;
    let lastPx = NaN, lastPy = NaN;
    let wasGoing = false;
    let tickDirty = true;
    const bands: Band[] = [];
    const onTeardown: (() => void)[] = [];
    // --- the pointer (fine pointers; not on a low-end device): the world shifts against it in whole art pixels, the
    // shades the other way (the light follows it); the keys pull toward it
    const lowEnd = (navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number }).connection?.saveData === true
      || ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 2;
    const ptr: Pointer | null = fine.matches && !OFF.has("pointer") ? initPointer(document.querySelector(".sheet--home") ?? document) : null;
    const wide = innerWidth >= 1600;
    const artPx = Math.round(2 * devicePixelRatio) / devicePixelRatio;
    const [ax, ay] = wide ? [10, 6] : [8, 4];
    let moving = isScrolling(260);
    let lastMoveAt = moving ? performance.now() : -Infinity;
    let stillFrames = 0;
    root.toggleAttribute("data-moving", moving);
    const tick = (): void => {
      const y = window.scrollY;
      const dy = y - lastY;
      lastY = y;
      const now = performance.now();
      if (dy !== 0) {
        lastMoveAt = now;
        stillFrames = 0;
        noteScrollIntent(y);
      } else {
        stillFrames++;
      }
      const s = speedOf(dy, phone);
      if (s !== lastSpeed) {
        lastSpeed = s;
        toN(s);
      }
      const n = Math.round(speed.n * 200) / 200;
      // the idle loops rest while the page moves: release ~260 ms after actual scroll stops, and once dy === 0 holds
      // across >=3 consecutive frames and >=300ms unconditionally clear data-moving so #projects never latches.
      const stillReady = dy === 0 && stillFrames >= 3 && now - lastMoveAt >= 300;
      const scrollingNow = dy !== 0 || now - lastMoveAt < 260 || (moving && !stillReady && isScrolling(260));
      if (scrollingNow !== moving) { moving = scrollingNow; root.toggleAttribute("data-moving", scrollingNow); }
      const going = scrollingNow || n !== 0;
      const px = ptr ? ptr.x : 0, py = ptr ? ptr.y : 0;
      const ptrMoved = ptr !== null && (px !== lastPx || py !== lastPy);
      if (!going && !wasGoing && !ptrMoved && !tickDirty) return;
      wasGoing = going;
      tickDirty = false;
      if (ptr) { lastPx = px; lastPy = py; }
      const wx = ptr && !lowEnd ? worldShift(px, ax, artPx) : 0, wy = ptr && !lowEnd ? worldShift(py, ay, artPx) : 0;
      const sx = ptr ? Math.round(-px * 16) / 2 : 0, sy = ptr ? Math.round(-py * 16) / 2 : 0;
      const gx = ptr ? Math.round((px + 1) * 0.5 * innerWidth) : 0;
      const tn = Math.round(n * 20) / 20;
      const nq = Math.round(n * 10) / 10;
      for (const b of bands) {
        if (!b.on) continue;
        // the strip's light follows the pointer along it (shown while the strip is hovered: styles/choreo.css)
        if (b.glare && b.stripOn && gx !== b.lastGx) { b.glare.style.translate = `${gx}px 0`; b.lastGx = gx; }
        if (ptr) {
          if (wx !== b.lastWx || wy !== b.lastWy) {
            b.scene ??= b.el.querySelector<HTMLCanvasElement>(".band__scene > canvas");
            if (b.scene) { b.scene.style.translate = wx || wy ? `${wx}px ${wy}px` : ""; b.lastWx = wx; b.lastWy = wy; }
          }
          if (!going && (sx !== b.lastSx || sy !== b.lastSy)) {
            // (x / y: the slide owns xPercent, the breath is CSS on their ::before; the three add up)
            gsap.set(b.shades, { x: sx, y: sy });
            b.lastSx = sx; b.lastSy = sy;
          }
        }
        const fy = b.fore ? Math.round(b.foreBase + n * (phone ? 14 : 28)) : 0;
        if (tn !== b.lastN) {
          b.lastN = tn;
          // the whole site leans on a fling, not only the cards: the strip titles drift (desktop) and tip with the scroll
          // (site loop v4 round 1: 1.5 degrees read as nothing in a fling's frames; now 3.5 at full speed, eased back with n)
          if (b.stripTitle && b.headPlayed) {
            b.stripTitle.style.transform = tn
              ? (desktop ? `translate3d(${(tn * 24).toFixed(2)}px, 0, 0) skewY(${(tn * 3.5).toFixed(2)}deg)` : `skewY(${(tn * 2.5).toFixed(2)}deg)`)
              : "";
          }
        }
        if (desktop && b.sp >= 1 && b.stripOn && nq !== b.lastNq) {
          b.lastNq = nq;
          const sx = nq ? `${(1 + Math.abs(nq) * 0.015).toFixed(4)} 1` : "";
          for (const el of b.stripSurfaces) el.style.scale = sx;
          // ...and its giant number shears with the scroll (styles/choreo.css: a transform on its own layer)
          b.stripSurfaces[0]!.style.setProperty("--n", String(nq));
        }
        if (b.fore && fy !== b.lastFore) {
          b.lastFore = fy;
          b.fore.style.transform = fy ? `translate3d(0, ${fy}px, 0)` : "";
        }
      }
    };
    // Prioritize before GSAP's root timeline update so window.scrollY reads happen while styles are clean (0 forced reflows)
    if (!OFF.has("tick")) gsap.ticker.add(tick, false, true);

    const markDirty = (): void => { tickDirty = true; };
    for (const el of document.querySelectorAll<HTMLElement>(".band")) {
      if (!el.querySelector(".band__strip")) continue;
      bands.push(band(el, phone, desktop, T, speed, () => ptr?.dirty(), markDirty, onTeardown));
    }
    // (site loop v4 round 1, the critic: "the cursor does nothing outside cards and keys") a soft light on each strip's
    // paper under a fine pointer, on its own layer (a translate per pointer frame, no repaint of the strip)
    if (ptr) {
      for (const b of bands) {
        const g = document.createElement("i");
        g.className = "band__glare";
        g.setAttribute("aria-hidden", "true");
        b.el.querySelector(".band__strip-paper")?.append(g);
        b.glare = g;
      }
    }

    // --- the projects (Dex 10-22: banner strips running down the panel; lane K's deck contract, motion/pbanner.ts):
    // primed or settled with their band; once its gate opens, each banner enters on its own as it reaches 85% of the
    // screen, on every width (a band that came in fast plays them at four times the pace)
    const list = document.querySelector<HTMLElement>("#projects [data-pcards]");
    const projects = bands.find((b) => b.el.id === "projects");
    let deckGone = false;
    let deck: import("./pcard.ts").CardDeck | null = null;
    if (list && projects) {
      void import("./pcard.ts").then((m) => {
        if (deckGone) return;
        const d = m.initCards(list, { reduced: false, fine: fine.matches, velocity: () => speed.n });
        deck = d;
        const lis = Array.from(list.children) as HTMLElement[];
        let liDocTops: number[] = [];
        const measureLis = (): void => {
          const sy = window.scrollY;
          liDocTops = lis.map((li) => li.getBoundingClientRect().top + sy);
        };
        measureLis();
        ScrollTrigger.addEventListener("refresh", measureLis);
        onTeardown.push(() => ScrollTrigger.removeEventListener("refresh", measureLis));
        let waiting: { kill(): void }[] = [];
        const drop = (): void => { for (const st of waiting) st.kill(); waiting = []; };
        const play = (fast = false): void => {
          drop();
          let up = 0;
          const sy = window.scrollY;
          lis.forEach((li, i) => {
            const go = (quick: boolean): void => { d.entrance({ side: "l", index: i }).timeScale(quick ? 4 : 1).play(); };
            // (already up the screen as the gate opens: now, one after another — cached doc top, 0 mid-scroll reflow)
            const top = (liDocTops[i] ?? (li.getBoundingClientRect().top + sy)) - sy;
            if (top < innerHeight * BANNER_AT) {
              const k = up++;
              if (k === 0) go(fast);
              else waiting.push(gsap.delayedCall(k * (fast ? 0.04 : 0.16), () => go(fast)));
              return;
            }
            waiting.push(ScrollTrigger.create({
              trigger: li, start: `top ${Math.round(BANNER_AT * 100)}%`, once: true,
              onEnter: (st) => go(fast || Math.abs(st.getVelocity()) >= FAST_V),
            }));
          });
        };
        // a band already landed (arm time, or set while the deck was on its way) has its banners simply there; else
        // they wait out of sight and enter one by one once its gate opens (a settle on the screen opens the gate: they
        // still enter)
        if (projects.landed) d.settle();
        else {
          d.prime();
          if (projects.gateOpen) play(projects.all);
          else projects.onGate = play;
        }
        const oldReset = projects.reset, oldSettle = projects.settle;
        projects.reset = () => { oldReset(); drop(); d.reset(); projects.onGate = play; };
        projects.settle = (now) => {
          const set = oldSettle(now);
          if (set) { drop(); d.settle(); }
          return set;
        };
        ScrollTrigger.create({ trigger: projects.el, start: "top bottom", end: "bottom top", onToggle: (st) => d.live(st.isActive) });
        // the strips breathe with the scroll (desktop): the stepped middle one rides a little against the others
        if (desktop && lis.length >= 2) {
          gsap.fromTo(lis[1]!, { y: 14 }, { y: -14, ease: "none", scrollTrigger: { trigger: projects.el, start: "top bottom", end: "bottom top", scrub: 0.6 } });
        }
        // Never run ScrollTrigger.refresh() synchronously mid-scroll (causes a 180-217 ms layout freeze!)
        if (root.hasAttribute("data-moving") || isScrolling(650)) void whenScrollIdle(650).then(() => { if (!deckGone) ScrollTrigger.refresh(); });
        else ScrollTrigger.refresh();
      }, (error: unknown) => console.error("[site] banners failed", error));
    }

    // --- the header: a scroll progress line across its foot
    const bar = document.querySelector<HTMLElement>(".hdr__progress");
    const hdr = bar?.closest<HTMLElement>(".hdr") ?? null;
    const sheet = document.querySelector<HTMLElement>(".sheet--home");
    if (bar && hdr && sheet) {
      gsap.fromTo(bar, { scaleX: 0 }, { scaleX: 1, ease: "none", scrollTrigger: { trigger: sheet, start: "top top", end: "bottom bottom", scrub: true } });
      // (the 10x14 ofuda that rode the line's tip, site loop v4 round 1, is gone: on every screen it read as a stray
      // chip hanging at the header's edge, site loop r004 D05. The line rides the header's full-width ink edge alone.)
      // The header takes the tone of the section you are in (its strip past 40% of the screen): the line, the
      // nav indicator's shadow (styles/bands.css --sec-tone); read once, set on a change only
      const toneOf = (b: Band | undefined): string => (b ? getComputedStyle(b.el).getPropertyValue("--tone").trim() : "");
      const bandTones = bands.map((b) => toneOf(b));
      const setTone = (t: string): void => { if (t) hdr.style.setProperty("--sec-tone", t); else hdr.style.removeProperty("--sec-tone"); };
      bands.forEach((b, i) => {
        const tone = bandTones[i]!;
        if (!tone) return;
        ScrollTrigger.create({
          trigger: b.el, start: "top 40%",
          onEnter: () => setTone(tone),
          onLeaveBack: () => setTone(i > 0 ? bandTones[i - 1]! : ""),
        });
      });
      // Reset sticky header wash cleanly to crisp white when entering the rainbow-hem footer or daylight Kagami .jetty
      const ftrReset = document.querySelector<HTMLElement>(".sheet--home .ftr");
      const jettyReset = document.querySelector<HTMLElement>("[data-jetty]");
      if (ftrReset) {
        ScrollTrigger.create({
          trigger: ftrReset, start: "top 45%",
          onEnter: () => setTone(""),
          onLeaveBack: () => setTone(bandTones.at(-1) ?? ""),
        });
      }
      if (jettyReset) {
        ScrollTrigger.create({
          trigger: jettyReset, start: "top 45%",
          onEnter: () => setTone(""),
        });
      }
    }

    // --- the hanko (site loop v3 round 2): a press on any key stamps a seal of its section's tone under the pointer
    // (styles/choreo.css .press-seal): one element, moved and replayed, compositor only
    const seal = document.createElement("i");
    seal.className = "press-seal";
    seal.setAttribute("aria-hidden", "true");
    document.body.append(seal);
    let stamp: Animation | null = null;
    const onPress = (e: PointerEvent): void => {
      const key = (e.target as Element | null)?.closest?.(".sheet--home :is(a, button, .dlf)");
      if (!key || e.button > 0) return;
      // (the deep twin of the section's tone: it reads on the section's own coloured keys too)
      const home = key.closest<HTMLElement>(".band");
      const cs = getComputedStyle(home ?? key);
      const tone = (cs.getPropertyValue("--tone-d") || cs.getPropertyValue("--tone")).trim();
      if (tone) seal.style.setProperty("--hk", tone); else seal.style.removeProperty("--hk");
      // (site loop v4 round 1: a plain square read as a focus ring) a real seal: the section's own glyph cut in it (its
      // strip's pixel icon; the footer's, the dex mark's heart), pressed at a 4-8 degree tilt, the ink bleeding out as it
      // fades
      const glyph = (home ?? document).querySelector(home ? ".sh__kicker .tile svg" : ".ftr__kofi svg, .sh__kicker .tile svg");
      if (glyph && seal.dataset.from !== (home?.id ?? "ftr")) {
        seal.dataset.from = home?.id ?? "ftr";
        seal.replaceChildren(glyph.cloneNode(true));
      }
      const r = (Math.random() < 0.5 ? -1 : 1) * (4 + Math.round(Math.random() * 4));
      seal.style.translate = `${Math.round(e.clientX)}px ${Math.round(e.clientY)}px`;
      stamp?.cancel();
      stamp = seal.animate([
        { opacity: 0.95, scale: "1.6", rotate: `${r}deg`, outlineOffset: "-10px" },
        { opacity: 0.92, scale: "1", rotate: `${r}deg`, outlineOffset: "-10px", offset: 0.14 },
        { opacity: 0.85, scale: "1", rotate: `${r}deg`, outlineOffset: "-10px", offset: 0.5 },
        { opacity: 0, scale: "1.08", rotate: `${r}deg`, outlineOffset: "-7px" },
      ], { duration: 1100, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
    };
    document.addEventListener("pointerdown", onPress, { passive: true });

    // --- the footer: the last strip
    const ftrEl = document.querySelector<HTMLElement>(".sheet--home .ftr");
    const foot = ftrEl?.querySelector(".ftr__paper") ? footerRise(ftrEl, bands.at(-1)?.el ?? null, phone, T, speed) : null;

    // --- the joins (site loop v4 round 1, the critic's dead band at donate -> docs: the pine and its cliffs stand at the
    // screen's foot, so the whole time the docs strip climbed, the window above it held only a bare dusk gradient): as
    // the next paper comes up over a place, the place rises with it at LIFT of its pace, so what it shows stays in the
    // window above the paper until the paper has it all; the next place waits, still, under the strip. Only the scene's
    // canvas moves (a transform on its own layer, inside the fixed scene). Not on phones: their places are sticky in
    // their bands and leave with them.
    const lifts: HTMLCanvasElement[] = [];
    if (!phone && !OFF.has("lift")) {
      bands.forEach((b, i) => {
        // Only lift a band's scene when another band strip climbs over it (never lift #docs/#blog's Sky Palaces behind .hdr as .ftr enters)
        const next = bands[i + 1]?.el.querySelector<HTMLElement>(".band__strip");
        if (!next) return;
        let last = 0;
        ScrollTrigger.create({
          trigger: next, start: "top bottom", end: "top top",
          onUpdate: (st) => {
            b.scene ??= b.el.querySelector<HTMLCanvasElement>(".band__scene > canvas");
            if (!b.scene) return;
            const y = liftY(st.progress, innerHeight);
            if (y === last) return;
            last = y;
            if (!lifts.includes(b.scene)) lifts.push(b.scene);
            b.scene.style.transform = y ? `translate3d(0, ${y}px, 0)` : "";
          },
        });
      });
    }

    // --- a nav jump settles the bands it passes; focus inside a band settles it; a watchdog lands what waits on screen
    // (on the screen a settle plays the rest out; off it, simply set)
    const settleBefore = (id: string): void => {
      const target = document.getElementById(id);
      if (target && ftrEl?.contains(target)) {
        for (const b of bands) b.settle();
        foot?.settle();
        return;
      }
      const i = bands.findIndex((b) => b.el.id === id || b.el.querySelector(`#${CSS.escape(id)}`));
      if (i < 0) return;
      for (const b of bands.slice(0, i + 1)) b.settle();
    };
    const onClick = (e: MouseEvent): void => {
      const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>("a[href*='#']");
      if (!a) return;
      const url = new URL(a.href, location.href);
      if (url.pathname === location.pathname && url.hash.length > 1) settleBefore(decodeURIComponent(url.hash.slice(1)));
    };
    const onHash = (): void => { if (location.hash.length > 1) settleBefore(decodeURIComponent(location.hash.slice(1))); };
    document.addEventListener("click", onClick, true);
    window.addEventListener("hashchange", onHash);
    const watchdog = window.setInterval(() => {
      if (document.hidden || root.hasAttribute("data-moving") || isScrolling(260)) return;
      const vh = innerHeight, now = performance.now();
      for (const b of bands) {
        if (b.landed) continue;
        const r = b.el.getBoundingClientRect();
        const showing = r.top < vh * 0.6 && r.bottom > vh * 0.2;
        if (!showing) { b.seenAt = 0; continue; }
        if (!b.seenAt) b.seenAt = now;
        else if (now - b.seenAt > 1200 && (b.sp >= 1 || r.top < 0)) b.settle();
      }
      if (ftrEl && foot) {
        const fr = ftrEl.getBoundingClientRect();
        if (fr.top < vh * 0.9 && fr.bottom > 0) foot.settle();
      }
    }, 1000);

    // --- triggers measured again when the page's height moves (fonts, the collage, the card art, a way in)
    let t = 0;
    let lastSheetH = sheet?.offsetHeight ?? 0;
    let pendingForce = false;
    const doRefresh = (): void => {
      if (gone) return;
      if (root.hasAttribute("data-moving") || isScrolling(650)) {
        void whenScrollIdle(650).then(doRefresh);
        return;
      }
      const nextH = sheet?.offsetHeight ?? 0;
      const force = pendingForce;
      pendingForce = false;
      if (!force && Math.abs(nextH - lastSheetH) < 2) return;
      lastSheetH = nextH;
      ScrollTrigger.refresh();
    };
    const refresh = (force = false): void => {
      if (force) pendingForce = true;
      clearTimeout(t);
      t = window.setTimeout(doRefresh, 150);
    };
    const onResizeSheet = (): void => refresh(false);
    const onForceRefresh = (): void => refresh(true);
    const ro = new ResizeObserver(onResizeSheet);
    if (sheet && !OFF.has("refresh")) ro.observe(sheet);
    void document.fonts?.ready.then(onForceRefresh);
    document.addEventListener(WAY_IN_EVENT, onForceRefresh);

    // way 4 (lane F): the page holds still while the website is slid off; back at its top afterwards, every band is
    // set up again as on a fresh load (motion/slideoff.ts moves the surfaces themselves)
    const onSlideOff = (): void => scroller.stop();
    const onSlideBack = (): void => {
      scroller.start();
      const vh = innerHeight;
      for (const b of bands) {
        if (isBelow(b.el.getBoundingClientRect().top, vh)) b.reset();
        else b.settle(true);
      }
      if (ftrEl && foot) {
        if (isBelow(ftrEl.getBoundingClientRect().top, vh)) foot.reset();
        else foot.settle(true);
      }
      ScrollTrigger.refresh();
    };
    document.addEventListener(SLIDEOFF_EVENT, onSlideOff);
    document.addEventListener(SLIDEBACK_EVENT, onSlideBack);
    const onVis = (): void => {
      if (OFF.has("tick")) return;
      if (document.hidden) {
        gsap.ticker.remove(tick);
      } else if (!gone) {
        tickDirty = true;
        gsap.ticker.add(tick, false, true);
      }
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      deckGone = true;
      for (const fn of onTeardown.splice(0)) fn();
      (deck as import("./pcard.ts").CardDeck | null)?.destroy();
      gsap.ticker.remove(tick);
      document.removeEventListener("visibilitychange", onVis);
      clearInterval(watchdog);
      clearTimeout(t);
      ro.disconnect();
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("hashchange", onHash);
      document.removeEventListener(WAY_IN_EVENT, onForceRefresh);
      document.removeEventListener(SLIDEOFF_EVENT, onSlideOff);
      document.removeEventListener(SLIDEBACK_EVENT, onSlideBack);
      document.removeEventListener("pointerdown", onPress);
      stamp?.cancel();
      seal.remove();
      for (const b of bands) b.settle(true);
      foot?.destroy();
      hdr?.style.removeProperty("--sec-tone");
      for (const c of lifts) c.style.transform = "";
      for (const b of bands) {
        b.glare?.remove();
        for (const el of b.stripSurfaces) el.style.scale = "";
        if (b.fore) b.fore.style.transform = "";
        if (b.stripTitle) b.stripTitle.style.transform = "";
      }
      ptr?.destroy();
      gone = true;
      if (lenis) { (lenis as Lenis).destroy(); useSmooth(null); }
      root.removeAttribute("data-choreo");
      root.removeAttribute("data-moving");
    };
  });
}

/** One band's choreography (3.1). speed: the scroll's speed n (a band entered fast lands its content with its paper);
 *  moved: its content has landed (the keys' boxes are read again). */
function band(el: HTMLElement, phone: boolean, desktop: boolean, T: number, speed: { n: number }, moved: () => void, markDirty: () => void, onTeardown: (() => void)[]): Band {
  const s: Side = el.classList.contains("band--r") ? 1 : -1;
  const q = <E extends HTMLElement>(sel: string): E | null => el.querySelector<E>(sel);
  const strip = q(".band__strip")!, stripPaper = q(".band__strip-paper")!, stripShade = q(".band__strip-shade")!;
  const panel = q(".band__panel")!, paper = q(".band__paper")!, shade = q(".band__shade")!, spine = q(".band__spine");
  const site = q(".band__site")!, fore = q(".band__fore");
  const head = q(".band__in");
  // (Dex 10-22: what plays its own entrance on dex:panel-in, the gallery's wall and the donate decor, PLAN 8.1, is left
  // alone: a block that is or holds [data-self])
  const own = (x: HTMLElement): boolean => x.matches("[data-pcards], [data-self]") || !!x.querySelector("[data-self]");
  const blocks = Array.from(el.querySelectorAll<HTMLElement>(".band__panel > .wrap > *"));
  const stitch0 = q("[data-stitch]");
  const stitch = stitch0 && !blocks.some((x) => x.contains(stitch0) && own(x)) ? stitch0 : null;
  // what unrolls solid: the stitch, or the block that holds it (site loop v3 round 2: the downloads file card sat in a
  // list that faded in as one, so the card faded with it and the palace showed through its overhang)
  const unroll = stitch ? (blocks.find((x) => x.contains(stitch)) ?? stitch) : null;
  const items = blocks.filter((x) => !own(x) && x !== unroll);
  // (site loop v3 round 1: everything slides out from under the layer above it, the strip over its panel)
  const variant: Variant = "drop";
  const rawFrom = contentFrom(variant, s, phone);
  // Keep opacity-only hiding instead of visibility:hidden (autoAlpha) so entering a band mid-scroll never forces
  // Chromium to rasterize newly-visible compositor layers from scratch during a scroll frame.
  const from: Record<string, number> = { ...rawFrom, opacity: 0 };
  delete from.autoAlpha;
  const sheet = [paper, shade];

  // Cached layout measurements (updated on init & ScrollTrigger refresh: ZERO forced synchronous reflows during scroll!)
  let headDocTop = NaN;
  let kickerUnder = -40;
  let moreUnder = -40;
  let stitchBox: { h: number; sl: number; sR: number } | null = null;
  let paperW = paper.offsetWidth || Math.round(innerWidth * 0.56);
  const kicker = head?.querySelector<HTMLElement>(".sh__kicker") ?? null;
  const more = head?.querySelector<HTMLElement>(".sh__more") ?? null;
  const syncLayout = (): void => {
    const sy = window.scrollY;
    paperW = paper.offsetWidth || Math.round(innerWidth * 0.56);
    if (head) headDocTop = head.getBoundingClientRect().top + sy;
    if (kicker) kickerUnder = -(topIn(kicker, strip) + kicker.offsetHeight + 6);
    if (more) moreUnder = -(topIn(more, strip) + more.offsetHeight + 6);
    if (stitch && unroll) {
      const ur = unroll.getBoundingClientRect(), sr = stitch.getBoundingClientRect();
      stitchBox = {
        h: unroll.offsetHeight + 24,
        sl: Math.ceil(Math.max(0, ur.left - sr.left)) + 16,
        sR: Math.ceil(Math.max(0, sr.right - ur.right)) + 16,
      };
    }
  };
  syncLayout();
  ScrollTrigger.addEventListener("refresh", syncLayout);
  onTeardown.push(() => ScrollTrigger.removeEventListener("refresh", syncLayout));

  // the strip's head, out from under the paper above it (the strip clips its top edge): the kicker drops in, the title
  // rises and fades in as one whole line, its underline and the rule draw from the band's side, the key drops in, the
  // icon blinks. Every part lands on its own place (explicit ends) and gives its transform back once the head has played
  // (the key's pixel pop and the rule's travelling dot are CSS on the same elements)
  // Site loop v4 round 1 (Dex 10-20 16:30Z: "the UI elements ... come in from under the top one"): the whole head comes
  // out from under the paper above as one beat, the kicker row with its rule drawing as it comes, the title, and the key
  // riding with them.
  // Round 017 (D03, the torn "GHLL▀▀" title in rounds 012/014/016): the title is never split into letters (a still frame
  // of a letter-by-letter drop showed glyphs cut at random heights). It moves as one block, its line mask lifted while it
  // does (no glyph is ever clipped), and the whole head is done in 0.35 s x T, started HEAD_AT into the strip's slide
  const headTl = gsap.timeline({ paused: true });
  if (head) {
    const line = head.querySelector<HTMLElement>(".sh__txt"), ul = head.querySelector(".sh__ul");
    const rule = head.querySelector(".sh__rule"), tile = head.querySelector(".sh__kicker .tile");
    const mask = line?.parentElement?.classList.contains("sh__line") ? line.parentElement : null;
    const origin = s < 0 ? "0% 50%" : "100% 50%";
    // a title left split into letters by an older run goes back to its plain, authored text (one copy, no letter boxes)
    if (line?.querySelector(".sh__ch")) line.textContent = line.querySelector(".sr")?.textContent ?? line.querySelector("[aria-hidden]")?.textContent ?? "";
    if (kicker) headTl.fromTo(kicker, { y: () => kickerUnder }, { y: 0, duration: 0.3 * T, ease: "expo.out" }, 0);
    if (rule) headTl.fromTo(rule, { scaleX: 0 }, { scaleX: 1, transformOrigin: origin, duration: 0.3 * T, ease: "expo.out" }, 0.02 * T);
    if (tile) headTl.fromTo(tile, { scale: 1 }, { keyframes: { scale: [1, 1.15, 1] }, duration: 0.3 * T, ease: "power2.out" }, 0);
    // the title: one solid line, up and in (no stagger, no squash, no overshoot: every frame shows whole letters)
    if (mask) headTl.set(mask, { overflowY: "visible" }, 0);
    if (line) headTl.fromTo(line, { yPercent: 60, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.28 * T, ease: "power2.out" }, 0);
    if (ul) headTl.fromTo(ul, { scaleX: 0 }, { scaleX: 1, transformOrigin: origin, duration: 0.28 * T, ease: "expo.out" }, 0.06 * T);
    if (more) {
      headTl.set(more, { transition: "none" }, 0)
        .fromTo(more, { y: () => moreUnder }, { y: 0, duration: 0.28 * T, ease: "expo.out" }, 0.04 * T);
    }
    const parts = [kicker, line, ul, rule, more, tile].filter((x): x is Element => x !== null);
    headTl.eventCallback("onComplete", () => {
      gsap.set(parts, { clearProps: `${CLEAR},transition` });
      if (mask) gsap.set(mask, { clearProps: "overflowY" });
    });
  }

  const b0title = head?.querySelector<HTMLElement>(".sh__title") ?? null;
  // the surfaces get their own layer only while they move (set when set back, cleared once landed)
  const surfaces = [stripPaper, stripShade, paper, shade];
  // ...and while the band is on the screen, the strip and its title keep a layer of their own: the scroll's speed
  // stretches the strip and leans the title every frame (compositor work, never a repaint of the strip and its number)
  const keep = [stripPaper, stripShade, ...(b0title ? [b0title] : [])];
  const lift = (on: boolean): void => {
    for (const x of surfaces) x.style.willChange = on ? "transform" : "";
    if (!on && b.on) for (const x of keep) x.style.willChange = "transform";
  };
  // the strip and its shade: one pose (direct compositor transform writes: zero GSAP parser overhead per scroll frame)
  const setStrip = (p: number): void => {
    const pose = stripPose(p, s, phone);
    const tr = pose.xPercent || pose.skewX ? `translate3d(${pose.xPercent.toFixed(2)}%, 0, 0) skewX(${pose.skewX.toFixed(2)}deg)` : "";
    stripPaper.style.transform = tr;
    stripShade.style.transform = tr;
    stripShade.style.opacity = String(pose.shade);
  };

  const b: Band = {
    el, s, sp: 0, landed: false, headPlayed: false, panelIn: false, panelDone: false, gateOpen: false, all: false, queue: [], seenAt: 0, on: false,
    stripTitle: b0title, stripSurfaces: [stripPaper, stripShade], fore, foreBase: 0, lastN: NaN, lastFore: NaN, stripOn: false, lastNq: 0, onGate: null, glare: null, lastGx: NaN,
    scene: null, shades: [stripShade, shade], lastWx: NaN, lastWy: NaN, lastSx: NaN, lastSy: NaN,
    settle: () => false,
    reset: () => {},
  };

  // the panel is in (its paper PANEL_IN_AT through its slide, or set): the page hears it once per entrance
  let panelSaid = false;
  const sayPanelIn = (): void => {
    if (panelSaid) return;
    panelSaid = true;
    el.setAttribute("data-panel-in", "");
    document.dispatchEvent(new CustomEvent(PANEL_IN_EVENT, { detail: { id: el.id } }));
  };

  let gateCall: gsap.core.Tween | null = null;
  let stripRun: gsap.core.Tween | null = null;
  const landedItems = new WeakSet<HTMLElement>();
  // the band's sleepy blob (downloads) peeks up as its band lands: a hop and a "!" (styles/choreo.css .is-awake)
  const zz = el.querySelector<HTMLElement>(".dlp__zz");
  const done = (): void => {
    if (b.landed || b.sp < 1 || !b.panelDone || !b.gateOpen) return;
    b.landed = true;
    if (zz && !zz.classList.contains("is-awake")) {
      zz.classList.add("is-awake");
      gsap.delayedCall(1.4, () => zz.classList.remove("is-awake"));
    }
    gsap.delayedCall(0.6, () => { if (b.landed) { lift(false); moved(); } });
  };
  // (site loop v4 round 1: on a fling the head plays at triple speed, never a strip left without its title mid-fling)
  const playHead = (fast = false): void => {
    if (b.headPlayed) return;
    b.headPlayed = true;
    headTl.timeScale(fast ? 3 : 1).play();
  };
  // (round 017) a head already in the reading zone is finished, never caught mid-reveal (a fling, an anchor or key jump,
  // a jump-then-screenshot): it is simply set to its end (uses cached headDocTop + st.scroll(): zero forced reflow mid-scroll!)
  const snapHead = (sy?: number): void => {
    if (!head || headTl.progress() >= 1) return;
    const scrollYNow = sy ?? window.scrollY;
    if ((Number.isFinite(headDocTop) ? headDocTop - scrollYNow : head.getBoundingClientRect().top) >= innerHeight * HEAD_SNAP) return;
    b.headPlayed = true;
    headTl.progress(1).pause();
  };

  // content lands in batches as it comes up, but only once the panel is (nearly) in; the stitch flies in solid
  const wipe = { p: 0 };
  const landStitch = (): void => {
    if (!stitch || stitch.dataset.landed !== undefined) return;
    stitch.dataset.landed = "";
    const u = unroll!;
    if (Math.abs(speed.n) >= FAST_N) { gsap.set(u, { y: 0, clearProps: `${CLEAR},clipPath` }); return; }
    const m = stitchBox ?? {
      h: u.offsetHeight + 24,
      sl: Math.ceil(Math.max(0, u.getBoundingClientRect().left - stitch.getBoundingClientRect().left)) + 16,
      sR: Math.ceil(Math.max(0, stitch.getBoundingClientRect().right - u.getBoundingClientRect().right)) + 16,
    };
    const { h, sl, sR } = m;
    u.style.willChange = "clip-path";
    let last = NaN;
    gsap.to(u, { y: 0, duration: 0.9 * T, ease: "expo.out", delay: 0.1 });
    wipe.p = 0;
    gsap.to(wipe, {
      p: 1, duration: 0.9 * T, ease: "expo.out", delay: 0.1,
      onUpdate: () => {
        const b = Math.round(((1 - wipe.p) * h) / 8) * 8 - 24;
        if (b !== last) { last = b; u.style.clipPath = `inset(-24px -${sR}px ${b}px -${sl}px)`; }
      },
      onComplete: () => { u.style.willChange = ""; gsap.set(u, { clearProps: `${CLEAR},clipPath` }); },
    });
  };
  const land = (batch: HTMLElement[], quick = false): void => {
    landStitch();
    const list = batch.filter((x) => !landedItems.has(x));
    if (!list.length) return;
    for (const x of list) landedItems.add(x);
    // (site loop v4 round 1: solid within 0.14 s, the slide carries the rest: no ghost of a row easing in)
    const each = quick ? 0.03 : 0.06;
    gsap.to(list, { opacity: 1, duration: 0.14, ease: "none", stagger: each });
    gsap.to(list, {
      x: 0, y: 0, scale: 1, duration: quick ? SETTLE_TIME + 0.15 : 0.8 * T, ease: "expo.out",
      stagger: each, overwrite: "auto",
      onComplete: () => { gsap.set(list, { clearProps: CLEAR }); },
    });
  };
  const openGate = (): void => {
    if (b.gateOpen) return;
    b.gateOpen = true;
    land(b.all ? items : b.queue.splice(0), b.all);
    b.queue = [];
    b.onGate?.(false);
    b.onGate = null;
    done();
  };

  // a band came in fast (a fling, a jump, a settle): all its content rides in on its paper, solid, the same slide (site
  // fix 10-21: it waited on the gate, a bare panel for ~0.2 s; faded in on its own, it crossed bare world ahead of it)
  const ride = (dur: number): void => {
    b.all = b.gateOpen = true;
    b.queue = [];
    const list = items.filter((x) => !landedItems.has(x));
    if (stitch && unroll && stitch.dataset.landed === undefined) {
      stitch.dataset.landed = "";
      gsap.set(unroll, { clearProps: "clipPath" });
      list.push(unroll);
    }
    for (const x of list) landedItems.add(x);
    if (list.length) {
      gsap.fromTo(list, { x: s * 1.01 * paperW, y: 0, scale: 1, opacity: 1 }, {
        x: 0, duration: dur, ease: "expo.out", overwrite: "auto",
        onComplete: () => { gsap.set(list, { clearProps: `${CLEAR},clipPath` }); },
      });
    }
    b.onGate?.(true);
    b.onGate = null;
    done();
  };
  // the panel: a triggered slide from its side, its shade riding with it (one pose), the spine drawn as it lands; the
  // content slides out from under the strip once the paper is (nearly) in (with it when the band came in fast)
  const playPanel = (dur: number, fast = false): void => {
    if (b.panelIn) return;
    b.panelIn = true;
    gsap.to(sheet, {
      xPercent: 0, duration: dur, ease: "expo.out",
      onUpdate() { if (this.ratio >= PANEL_IN_AT) sayPanelIn(); },
      onComplete: () => { b.panelDone = true; sayPanelIn(); done(); },
    });
    gsap.to(shade, { opacity: 1, duration: dur * 0.5, ease: "power1.out" });
    if (spine) gsap.to(spine, { scaleY: 1, duration: 0.7 * T, ease: "expo.out", delay: dur * SPINE_AT });
    if (fast || Math.abs(speed.n) >= FAST_N) ride(dur);
    // (site loop v4 round 1, the critic on a phone: the content was in before its title had risen) the title leads: the
    // gate waits until the head has played HEAD_LEAD of its time
    else gateCall = gsap.delayedCall(Math.max(dur * CONTENT_GATE, (HEAD_LEAD * T - (b.headPlayed ? headTl.time() : 0)) / headTl.timeScale()), openGate);
  };

  const killAll = (): void => {
    gateCall?.kill();
    stripRun?.kill();
    gateCall = stripRun = null;
    gsap.killTweensOf([...surfaces, ...items, ...(spine ? [spine] : []), ...(unroll ? [unroll] : []), wipe]);
  };
  const prime = (): void => {
    lift(true);
    killAll();
    b.sp = 0;
    b.landed = b.headPlayed = b.panelIn = b.panelDone = b.gateOpen = b.all = false;
    setStrip(0);
    gsap.set(sheet, { xPercent: panelFrom(s), force3D: true });
    gsap.set(shade, { opacity: 0 });
    headTl.invalidate().timeScale(1).pause(0);
    if (b.stripTitle) b.stripTitle.style.transform = "";
    b.lastN = NaN;
    if (spine) gsap.set(spine, { scaleY: 0, transformOrigin: "50% 0%" });
    gsap.set(items, from);
    for (const x of items) landedItems.delete(x);
    if (stitch && unroll) { delete stitch.dataset.landed; gsap.set(unroll, stitchFrom(phone)); }
    b.queue = [];
    panelSaid = false;
    el.removeAttribute("data-panel-in");
  };
  // off the screen: simply set (nobody sees it); nothing waits on the gate any more (the deck settles with it)
  const setDone = (): void => {
    killAll();
    lift(false);
    b.sp = 1;
    b.landed = b.headPlayed = b.panelIn = b.panelDone = b.gateOpen = b.all = true;
    setStrip(1);
    gsap.set(sheet, { xPercent: 0 });
    gsap.set(shade, { opacity: 1 });
    headTl.progress(1).pause();
    if (b.stripTitle) b.stripTitle.style.transform = "";
    b.lastN = NaN;
    if (spine) gsap.set(spine, { scaleY: 1 });
    gsap.set([...items, ...(unroll ? [unroll] : [])], { clearProps: `${CLEAR},clipPath` });
    for (const x of items) landedItems.add(x);
    if (stitch) stitch.dataset.landed = "";
    b.queue = [];
    b.onGate = null;
    sayPanelIn();
  };
  // on the screen: the rest of the entrance plays out (never a pop): the strip the rest of its way, its head, the
  // panel, then everything still waiting lands together
  const playOut = (): void => {
    b.all = true;
    if (b.sp < 1) {
      const o = { p: b.sp };
      stripRun = gsap.to(o, {
        p: 1, duration: SETTLE_TIME, ease: "power2.out",
        onUpdate: () => { if (o.p > b.sp) { b.sp = o.p; setStrip(o.p); if (o.p >= HEAD_AT) playHead(); } },
        onComplete: () => { b.sp = 1; setStrip(1); playHead(); done(); },
      });
    } else playHead();
    snapHead();
    playPanel(SETTLE_TIME, true);
    if (b.gateOpen) land(items, true);
  };
  b.settle = (now = false) => {
    if (b.landed && b.all) return true;
    const r = site.getBoundingClientRect();
    if (now || !onScreen(r.top, r.bottom, innerHeight)) { setDone(); return true; }
    playOut();
    return false;
  };
  b.reset = () => prime();

  // arm: a band already reached is simply there; one wholly below is set back to play
  if (isBelow(el.getBoundingClientRect().top, innerHeight)) prime();
  else b.settle(true);

  // the strip (no lag: it must cover the change of place under it, even on a fling)
  ScrollTrigger.create({
    trigger: strip, start: STRIP_START, end: () => stripEnd(strip.offsetHeight),
    onUpdate: (st) => {
      if (b.sp >= 1) return;
      const p = latch(b.sp, st.progress);
      if (p === b.sp) return;
      b.sp = p;
      setStrip(p);
      if (p >= HEAD_AT) playHead(Math.abs(st.getVelocity()) >= FAST_V || Math.abs(speed.n) >= FAST_N);
      if (p >= 1) { playHead(Math.abs(st.getVelocity()) >= FAST_V || Math.abs(speed.n) >= FAST_N); done(); }
      snapHead(st.scroll());
    },
  });
  // the panel: plays once its top crosses PANEL_AT (or the scroll jumps past it)
  ScrollTrigger.create({
    trigger: panel, start: PANEL_AT(phone), end: "bottom top",
    onUpdate: (st) => { if (!b.panelIn && st.progress > 0) playPanel(PANEL_TIME * T, Math.abs(st.getVelocity()) >= FAST_V); },
  });
  // content: batches as they come up the screen, queued behind the gate
  if (items.length && !OFF.has("content")) {
    ScrollTrigger.batch(items, {
      start: "clamp(top 88%)", interval: 0.05, batchMax: 6,
      onEnter: (batch) => {
        const list = (batch as HTMLElement[]).filter((x) => !landedItems.has(x));
        if (b.gateOpen) land(list);
        else b.queue.push(...list);
      },
    });
  }
  // the fore rides the scroll a little faster than the paper (it is nearer)
  if (fore && !OFF.has("fore")) {
    ScrollTrigger.create({
      trigger: el, start: "top bottom", end: "bottom top",
      onUpdate: (st) => { b.foreBase = foreY(st.progress, phone); markDirty(); },
    });
  }
  // leaving (desktop): the paper backs off toward its own edge, the world widens
  if (desktop && !OFF.has("drift")) {
    gsap.fromTo(site, { x: 0 }, { x: () => s * 0.03 * innerWidth, ease: "none", immediateRender: false, scrollTrigger: { trigger: el, start: "bottom 35%", end: "bottom top", scrub: true, invalidateOnRefresh: true } });
  }
  // on screen (the speed reactions run only here); set back once it is wholly below the screen again
  ScrollTrigger.create({
    trigger: el, start: "top bottom", end: "bottom top",
    onUpdate: (st) => snapHead(st.scroll()),
    onToggle: (st) => {
      snapHead(st.scroll());
      b.on = st.isActive;
      if (b.on) markDirty();
      if (!b.landed || b.sp < 1) return;
      const syncKeep = (): void => {
        if (!b.landed || b.sp < 1) return;
        for (const x of keep) x.style.willChange = b.on ? "transform" : "";
      };
      if (document.documentElement.hasAttribute("data-moving") || isScrolling(260)) {
        void whenScrollIdle(260).then(syncKeep);
      } else {
        syncKeep();
      }
    },
    onLeaveBack: () => {
      if (document.documentElement.hasAttribute("data-moving") || isScrolling(260)) {
        void whenScrollIdle(260).then(() => { if (isBelow(el.getBoundingClientRect().top, innerHeight)) b.reset(); });
      } else {
        b.reset();
      }
    },
  });
  ScrollTrigger.create({ trigger: strip, start: "top bottom", end: "bottom top", onToggle: (st) => { b.stripOn = st.isActive; if (b.stripOn) markDirty(); } });
  // focus inside settles it (playing out what is left)
  el.addEventListener("focusin", () => { b.settle(); });
  return b;
}

/** An element's layout top inside `box` (its offset parents summed: transforms are not counted). */
function topIn(el: HTMLElement, box: HTMLElement): number {
  let y = 0;
  for (let e: HTMLElement | null = el; e && e !== box; e = e.offsetParent as HTMLElement | null) y += e.offsetTop;
  return y;
}

/** The footer, the last strip (3.2): its paper rises over the lake (the last band's place reaches under it while the
 *  choreography runs), its shade casting up with it, then its rows land. Triggered like the panels, latched. */
function footerRise(ftr: HTMLElement, last: HTMLElement | null, phone: boolean, T: number, speed: { n: number }): { settle(now?: boolean): void; reset(): void; destroy(): void } {
  const paper = ftr.querySelector<HTMLElement>(".ftr__paper"), shade = ftr.querySelector<HTMLElement>(".ftr__shade");
  const parts = Array.from(ftr.querySelectorAll<HTMLElement>(".ftr__more-head, .ftr__chips > li, .ftr__mark, .ftr__nav li, .ftr__side > *, .ftr__base"));
  const sheet = [paper, shade].filter((x): x is HTMLElement => x !== null);
  // the lake under the footer: the last band's world reaches down by the footer's height (measured, never per frame)
  const measure = (): void => { last?.style.setProperty("--ftr-h", `${Math.ceil(ftr.offsetHeight)}px`); };
  measure();
  const ro = new ResizeObserver(measure);
  ro.observe(ftr);
  let played = false, landed = false;
  const prime = (): void => {
    gsap.killTweensOf([...sheet, ...parts]);
    played = landed = false;
    gsap.set(sheet, { yPercent: 100, force3D: true });
    if (shade) gsap.set(shade, { opacity: 0 });
    // (its rows drop in from under its top hem, as every band's do: opacity-only avoids visibility layer thrash)
    gsap.set(parts, { y: -24, opacity: 0 });
  };
  const setDone = (): void => {
    gsap.killTweensOf([...sheet, ...parts]);
    played = landed = true;
    gsap.set([...sheet, ...parts], { clearProps: CLEAR });
  };
  const play = (dur: number, quick = false): void => {
    if (played) return;
    played = true;
    const each = quick ? 0.01 : 0.02;
    const delay = quick ? 0 : dur * 0.16;
    gsap.to(sheet, { yPercent: 0, duration: dur, ease: "expo.out", onComplete: () => { gsap.set(sheet, { clearProps: CLEAR }); } });
    if (shade) gsap.to(shade, { opacity: 1, duration: dur * 0.45, ease: "power1.out" });
    // Solid within 0.14 s per item (same crisp arrival as band content) so scrolling to the footer never leaves blank white rows
    gsap.to(parts, { opacity: 1, duration: 0.14, ease: "none", stagger: each, delay });
    gsap.to(parts, {
      y: 0, duration: (quick ? SETTLE_TIME : 0.45) * T, ease: "expo.out", stagger: each, delay, overwrite: "auto",
      onComplete: () => { landed = true; gsap.set(parts, { clearProps: CLEAR }); },
    });
  };
  if (isBelow(ftr.getBoundingClientRect().top, innerHeight)) prime();
  else setDone();
  const rise = ScrollTrigger.create({
    trigger: ftr, start: PANEL_AT(phone), end: "bottom top",
    onUpdate: (st) => {
      if (!played && st.progress > 0) {
        const fast = Math.abs(st.getVelocity()) >= FAST_V || Math.abs(speed.n) >= FAST_N;
        play((fast ? SETTLE_TIME : PANEL_TIME) * T, fast);
      }
    },
  });
  const back = ScrollTrigger.create({
    trigger: ftr, start: "top bottom",
    onLeaveBack: () => {
      if (document.documentElement.hasAttribute("data-moving") || isScrolling(260)) {
        void whenScrollIdle(260).then(() => { if (isBelow(ftr.getBoundingClientRect().top, innerHeight)) prime(); });
      } else {
        prime();
      }
    },
  });
  function settle(now = false): void {
    if (landed) return;
    const r = ftr.getBoundingClientRect();
    if (now || !onScreen(r.top, r.bottom, innerHeight)) setDone();
    else play(SETTLE_TIME, true);
  }
  const onFocus = (): void => { settle(); };
  ftr.addEventListener("focusin", onFocus);
  return {
    settle,
    reset: prime,
    destroy: () => {
      ro.disconnect();
      rise.kill();
      back.kill();
      ftr.removeEventListener("focusin", onFocus);
      setDone();
      last?.style.removeProperty("--ftr-h");
    },
  };
}

/** Lenis on the window, on GSAP's ticker (phase G3; only ?smooth=lenis until lane F's OK), its own chunk. */
async function smoothWheel(root: HTMLElement): Promise<Lenis> {
  const { default: Lenis } = await import("lenis");
  const lenis = new Lenis({
    autoRaf: false,
    lerp: 0.09,
    smoothWheel: true,
    allowNestedScroll: true,
    stopInertiaOnNavigate: true,
    prevent: (node) => node.matches("dialog, [popover], iframe, .world, [data-lenis-prevent]"),
  });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  // lane F's jumps land where they jump: drop any glide in flight when the flow changes or a way in starts
  const drop = (): void => { lenis.stop(); lenis.start(); };
  new MutationObserver(drop).observe(root, { attributes: true, attributeFilter: ["data-flow"] });
  document.addEventListener(WAY_IN_EVENT, drop);
  useSmooth(lenis);
  return lenis;
}
