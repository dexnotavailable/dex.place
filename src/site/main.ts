// Shared browser code for every website page. Small on purpose: pages are
// complete without it (prerendered HTML); this only adds motion and a few
// conveniences. Budget: ~12 kB gzipped shared JS (TECH-PLAN.md).

import "./styles/site.css";
import { initCopy } from "./motion/copy.ts";
import { initDefer } from "./motion/defer.ts";
import { initEmbed } from "./motion/embed.ts";
import { initKeys } from "./motion/keys.ts";
import { finishOfPage } from "./motion/finish-mode.ts";
import { lookOfPage } from "./motion/look-mode.ts";
import { initScenes } from "./motion/magnet.ts";
import { initMenu, initNav, initStuck } from "./motion/nav.ts";
import { initNsfw } from "./motion/nsfw.ts";
import { initSharpen } from "./motion/piece.ts";
import { initIdle, initReveal } from "./motion/reveal.ts";
import { initScatter } from "./motion/scatter.ts";
import { initSlideoff } from "./motion/slideoff.ts";
import { afterMark, initScrollSense, isScrolling, markDone, noteScrollIntent, whenScrollIdle } from "./motion/quiet.ts";
import { initWorld } from "./motion/world.ts";

const root = document.documentElement;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const fine = matchMedia("(hover: hover) and (pointer: fine)");

// A chunk import cut off by leaving the page (Safari rejects it with
// "Importing a module script failed" as the next page starts loading) is not
// a fault. The report waits a moment: by then a page that is leaving has
// fired pagehide (or is gone), and anything else is logged.
let leaving = false;
window.addEventListener("pagehide", () => { leaving = true; });
window.addEventListener("pageshow", () => { leaving = false; });
const failed = (name: string) => (error: unknown): void => {
  setTimeout(() => {
    if (!leaving) console.error(`[site] ${name} failed`, error);
  }, 1000);
};

// the look the page moves in (motion/look-mode.ts): the CSS keys off html[data-motion]
try { lookOfPage(); } catch { /* the page simply keeps still */ }
// how the cards' rigged art is finished (motion/finish-mode.ts): vector by CSS, pixel by motion/cardrig.ts
let cardFinish = "vector";
try { cardFinish = finishOfPage(); } catch { /* vector */ }

const steps: [string, () => void][] = [
  ["scrollSense", () => initScrollSense()],
  ["embed", () => initEmbed()],
  // Gallery tiles past the first screen (render/gallery.ts).
  ["defer", () => initDefer()],
  // Piece pages: a sharper copy of the big image when the line allows (render/gallery.ts).
  ["sharpen", () => initSharpen()],
  ["reveal", () => initReveal()],
  ["idle", () => initIdle()],
  ["world", () => initWorld(reduced)],
  // the page column (the game screen, "dex", the loader and the ofuda, the four ways in), own chunk
  ["column", () => {
    if (!document.querySelector("[data-gs-title]")) return;
    import("./motion/column.ts").then(
      (m) => m.initColumn(reduced),
      failed("column"),
    );
  }],
  // the white paper's pixel edge (styles/v2.css .band)
  ["scatter", () => initScatter()],
  // the windows into the world beside the sections and the jetty at the bottom, painted once "dex" has written itself
  // (motion/quiet.ts) or immediately when the visitor jumps/lands on #projects, own chunk (and workers)
  ["sky", () => {
    if (!document.querySelector("[data-window], [data-jetty]")) return;
    // Start off-thread prefetch + async decode of the 7 small #projects sky WebPs (~78 KB) immediately on DOMContentLoaded
    // (never waiting for window.load!) so jumping to #projects at T<300ms paints Walker + Bell Palace + clouds synchronously
    // from RAM (<100ms) with zero main-thread cost while "dex" writes and zero mid-scroll requests during scrollCold.
    if (document.querySelector('[data-window="sky"]')) {
      const warmHero = (): void => {
        if (window.scrollY > 100 || (!isScrolling(260) && !root.hasAttribute("data-moving"))) {
          void import("./motion/sky.ts").then((m) => {
            m.prewarmHeroSky();
            // Calmly pre-mount hidden backdrop <canvas> nodes at y=0 (zero landmark draws or workers) so cold 1080p
            // wheel tick-1 never hits a 280ms GPU canvas-backing allocation LoAF — strictly deferred if scrolling starts.
            const runPremount = (): void => {
              if (isScrolling(260) || root.hasAttribute("data-moving")) {
                void whenScrollIdle(300).then(runPremount);
                return;
              }
              m.premountWindowBackdrops();
            };
            if (typeof requestIdleCallback === "function") requestIdleCallback(runPremount, { timeout: 600 });
            else setTimeout(runPremount, 120);
          }).catch(() => undefined);
        }
      };
      warmHero();
    }
    // Release afterMark() immediately if the visitor already jumped/scrolled past half the hero (without waiting
    // on column.ts dynamic import waterfall); at y=0 this is a no-op so "dex" still writes on a 100% quiet thread.
    const checkEarlyCovered = (): void => {
      if (!document.querySelector(".sheet--home")) {
        window.removeEventListener("scroll", checkEarlyCovered);
        markDone();
        return;
      }
      const world = document.querySelector<HTMLElement>(".world");
      const h = world?.offsetHeight || window.innerHeight || 1;
      if (window.scrollY >= h * 0.02) {
        window.removeEventListener("scroll", checkEarlyCovered);
        markDone();
      }
    };
    checkEarlyCovered();
    window.addEventListener("scroll", checkEarlyCovered, { passive: true });
    void afterMark().then(() => window.removeEventListener("scroll", checkEarlyCovered));
    const anyWinInView = (): boolean => {
      const vh = window.innerHeight || 1;
      for (const el of document.querySelectorAll<HTMLElement>("[data-window]")) {
        const r = el.getBoundingClientRect();
        if (r.bottom > 0 && r.top < vh) return true;
      }
      return false;
    };
    afterMark().then(() => import("./motion/sky.ts")).then((m) => (isScrolling(180) && !anyWinInView() ? whenScrollIdle(180).then(() => m.initSky(reduced)) : m.initSky(reduced)), failed("sky"));
    const decodeShots = (): void => {
      // Pre-decode eager home hero/card/banner WebPs off-thread while calm so Chromium's GPU image decode cache never stalls scroll
      for (const im of document.querySelectorAll<HTMLImageElement>(".dlf__shot, .cart__shot, .pban__img, .pban__back")) {
        if (typeof im.decode === "function") void im.decode().catch(() => undefined);
      }
    };
    if (document.readyState === "complete") decodeShots();
    else window.addEventListener("load", decodeShots, { once: true });
  }],
  ["nav", () => initNav()],
  ["stuck", () => initStuck()],
  ["menu", () => initMenu()],
  ["scenes", () => initScenes(reduced, fine)],
  // the project cards' own motion (motion/pcard.ts, lane K) on the pages without the home's choreography (/projects/,
  // a project's page: "Other projects"), own chunk; on the home page the choreography drives the deck
  ["cards", () => {
    // (?cards-debug: the home deck too, for lane K's captures before the choreography lands; window.__deck)
    const debug = new URLSearchParams(location.search).has("cards-debug");
    const lists = document.querySelectorAll<HTMLElement>(debug ? "[data-pcards]" : '[data-pcards="page"]');
    if (!lists.length) return;
    import("./motion/pcard.ts").then((m) => {
      for (const ul of lists) m.initCards(ul, { reduced: reduced.matches, fine: fine.matches }).settle();
    }, failed("cards"));
  }],
  // the project cards' rigged art in the pixel finish (render/cardart.ts data-rig), own chunk, loaded only for that
  // finish and when a card has a rig (the default vector finish is CSS)
  ["cardrig", () => {
    if (cardFinish !== "pixel" || !document.querySelector("[data-rig]")) return;
    import("./motion/cardrig.ts").then((m) => m.initCardRigs(reduced, fine), failed("cardrig"));
  }],
  // the home page's choreography (motion/choreo.ts: the bands' paper, the content, the cards' deck, the speed; GSAP +
  // ScrollTrigger), own chunk, on the home page only and never with reduced motion (the page is all there without it).
  // It comes with the first of: the page loaded, "dex" written and the page idle; the first sign of a scroll; at once
  // when the page opens with the website already in view (lanes/motion/DESIGN-1019.md 6.1).
  ["choreo", () => {
    if (reduced.matches || root.dataset.embed || !document.querySelector(".band__strip")) return;
    let started = false;
    const start = (ev?: Event | void): void => {
      if (started) return;
      started = true;
      intents.forEach((t) => window.removeEventListener(t, start));
      if (ev && (ev.type === "wheel" || ev.type === "touchstart")) noteScrollIntent();
      whenScrollIdle(260).then(() => import("./motion/choreo.ts")).then((m) => {
        if (!isScrolling(260) && !root.hasAttribute("data-moving")) m.initChoreo(fine);
        else void whenScrollIdle(260).then(() => m.initChoreo(fine));
      }, failed("choreo"));
    };
    const intents = ["wheel", "touchstart", "keydown", "scroll"] as const;
    intents.forEach((t) => window.addEventListener(t, start, { once: true, passive: true }));
    const sheet = document.getElementById("site");
    if (sheet && sheet.getBoundingClientRect().top < innerHeight) start();
    const idle = (): Promise<void> => new Promise((done) => {
      if ("requestIdleCallback" in window) requestIdleCallback(() => done(), { timeout: 1500 });
      else setTimeout(done, 200);
    });
    const loaded = new Promise<void>((done) => {
      if (document.readyState === "complete") done();
      else window.addEventListener("load", () => done(), { once: true });
    });
    // Pre-parse choreo + pcard + sky chunks while calm (~120ms after load) so afterMark() & jetty never burst JS parse mid-scroll
    void loaded.then(() => {
      setTimeout(() => {
        if (!isScrolling(260) && !root.hasAttribute("data-moving")) {
          void import("./motion/choreo.ts").catch(() => undefined);
          void import("./motion/pcard.ts").catch(() => undefined);
          if (document.querySelector("[data-jetty-scene]")) void import("./motion/sky.ts").catch(() => undefined);
        }
      }, 120);
    });
    void loaded.then(afterMark).then(idle).then(start);
  }],
  // pixel Yuki wherever she is (render/yukiart.ts) and YUKI's page (render/yuki.ts): her glances, the page's stage and
  // its turn into the install guide after the Download click, own chunk, only where she is
  ["yuki", () => {
    if (!document.querySelector("svg.yk")) return;
    import("./motion/yuki.ts").then((m) => m.initYuki(reduced.matches, fine.matches), failed("yuki"));
  }],
  // way 4's slide-off (lane F's events dex:slideoff / dex:slideback; the home page only, where the jetty is)
  ["slideoff", () => { if (document.querySelector("[data-jetty-scene]")) initSlideoff(reduced); }],
  ["copy", () => initCopy()],
  // NSFW image spoilers in posts (render/nsfw.ts).
  ["nsfw", () => initNsfw()],
  ["keys", () => initKeys()],
  // Docs and posts only: contents scroll-spy and heading-link copy, own chunk.
  ["toc", () => {
    if (!document.querySelector(".prose")) return;
    import("./motion/toc.ts").then(
      (m) => m.initToc(reduced),
      failed("toc"),
    );
  }],
  // The donate section (home, /donate/): the amount slider and QR encoder, own chunk.
  ["donate", () => {
    if (!document.querySelector("[data-donate]")) return;
    import("./motion/donate.ts").then(
      (m) => m.initDonate(reduced),
      failed("donate"),
    );
  }],
  // The collage (home, /gallery/): the hover field and the click-in viewer, own chunk.
  ["gallery", () => {
    if (!document.querySelector("[data-collage]")) return;
    import("./motion/gallery.ts").then(
      (m) => m.initGallery(reduced, fine),
      failed("gallery"),
    );
  }],
];

for (const [name, run] of steps) {
  try {
    run();
  } catch (error) {
    // One broken enhancement must not take the others (or the content) down.
    console.error(`[site] ${name} failed`, error);
  }
}

root.classList.add("ready");

// Smooth in-page jumps start only once the page has loaded and any
// load-time #fragment scroll is done, so a deep link lands instead of
// riding the page (base.css html[data-smooth]).
const smooth = (): void => {
  requestAnimationFrame(() => requestAnimationFrame(() => root.setAttribute("data-smooth", "")));
};
if (document.readyState === "complete") smooth();
else window.addEventListener("load", smooth, { once: true });
