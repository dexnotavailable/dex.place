// Section nav (DESIGN-SYSTEM.md §4).
//
// - Indicator: a square yellow block sits behind the current section's link
//   and glides to whichever link is hovered or focused, then back.
// - Scroll-spy (home page): as you scroll, the section being read becomes the
//   current one (aria-current="true" on its links, bar and menu alike). Links
//   are ordinary #anchors, so jumping and smooth scrolling are the browser's
//   own (smooth unless reduced motion, base.css).
// - Stuck: once the header sits over content it gets its bottom edge.
// Without JS inner pages still mark their section; the home page marks none.

import { isScrolling, whenScrollIdle } from "./quiet.ts";

export function initNav(): void {
  const nav = document.querySelector<HTMLElement>(".nav");
  const list = nav?.querySelector<HTMLElement>("[data-nav]");
  const ind = nav?.querySelector<HTMLElement>("[data-nav-ind]");
  if (!nav || !list || !ind) return;
  const links = Array.from(list.querySelectorAll<HTMLAnchorElement>(".nav__link"));
  let current: HTMLElement | null = links.find((a) => a.hasAttribute("aria-current")) ?? null;
  let moving = false;

  let linkBox = new Map<HTMLElement, { x: number; w: number }>();
  const measureLinks = (): void => {
    linkBox = new Map();
    const base = nav.getBoundingClientRect();
    if (!base.width) return;
    for (const a of links) {
      if (a.offsetParent === null) continue;
      const r = a.getBoundingClientRect();
      if (r.width > 0) linkBox.set(a, { x: Math.max(0, Math.round(r.left - base.left)), w: Math.round(r.width) });
    }
  };
  measureLinks();

  let clearTransRaf = 0;
  const place = (target: HTMLElement | null, instant = false): void => {
    if (!target) {
      nav.removeAttribute("data-ind");
      ind.style.opacity = "0";
      return;
    }
    let box = linkBox.get(target);
    if (!box) {
      if (target.offsetParent === null) {
        nav.removeAttribute("data-ind");
        ind.style.opacity = "0";
        return;
      }
      const base = nav.getBoundingClientRect();
      const r = target.getBoundingClientRect();
      box = { x: Math.max(0, Math.round(r.left - base.left)), w: Math.round(r.width) };
      if (box.w > 0) linkBox.set(target, box);
    }
    const snap = instant || ind.style.opacity !== "1";
    if (snap) ind.style.transition = "none";
    ind.style.setProperty("--x", `${box.x}px`);
    ind.style.setProperty("--w", `${box.w}px`);
    if (target.dataset.tone) ind.dataset.tone = target.dataset.tone;
    else delete ind.dataset.tone;
    ind.style.opacity = "1";
    // The indicator now marks the current section; drop the static highlight.
    nav.setAttribute("data-ind", "");
    if (snap) {
      cancelAnimationFrame(clearTransRaf);
      clearTransRaf = requestAnimationFrame(() => { ind.style.transition = ""; });
    }
  };

  const rest = (instant = false): void => {
    moving = false;
    place(current, instant);
  };
  const go = (a: HTMLElement): void => {
    if (!moving && current) place(current, true);
    moving = true;
    place(a);
  };

  for (const a of links) {
    a.addEventListener("pointerenter", () => go(a));
    a.addEventListener("focus", () => go(a));
  }
  list.addEventListener("pointerleave", () => rest(false));
  list.addEventListener("focusout", (e) => {
    if (!list.contains(e.relatedTarget as Node | null)) rest(true);
  });
  window.addEventListener("resize", () => { measureLinks(); place(moving ? null : current, true); });
  void document.fonts?.ready.then(() => { measureLinks(); place(current, true); });
  place(current, true);

  // Scroll-spy, home page only (sections carry the ids the links point at).
  const spyLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>("a[data-spy][href^='#']"));
  if (!spyLinks.length) return;
  const ids = Array.from(new Set(spyLinks.map((a) => a.dataset.spy!)));
  const sections = ids
    .map((id) => document.getElementById(id))
    .filter((el): el is HTMLElement => el !== null);
  if (!sections.length) return;
  let active = "";
  let raf = 0;
  let secTops: [string, number][] = [];
  let docMaxY = 0;
  const jettyEl = document.querySelector<HTMLElement>("[data-jetty]");
  let jettyTop = Infinity;
  const inBand = new Set<string>();
  const docTop = (el: HTMLElement): number => {
    let y = 0;
    for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) y += n.offsetTop;
    return y;
  };
  const measureSections = (): void => {
    secTops = sections.map((el) => [el.id, docTop(el)]);
    jettyTop = jettyEl ? docTop(jettyEl) : Infinity;
    docMaxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  };
  measureSections();
  let ro: ResizeObserver | null = null;
  let io: IntersectionObserver | null = null;
  let roT = 0;
  const refreshSpy = (): void => {
    measureSections();
    update();
  };
  if (typeof ResizeObserver === "function") {
    const scheduleMeasure = (): void => {
      clearTimeout(roT);
      roT = window.setTimeout(() => {
        if (document.hidden) return;
        if (document.documentElement.hasAttribute("data-moving") || isScrolling(260)) {
          void whenScrollIdle(260).then(refreshSpy);
        } else {
          refreshSpy();
        }
      }, 150);
    };
    ro = new ResizeObserver(scheduleMeasure);
    ro.observe(document.body);
    const sheet = document.querySelector<HTMLElement>(".sheet");
    if (sheet) ro.observe(sheet);
  }
  const update = (): void => {
    raf = 0;
    if (document.hidden) return;
    // Cached untransformed section tops + IntersectionObserver band aligned to choreo.ts (top 40%): zero reflow per frame!
    const sy = window.scrollY;
    const cut = sy + window.innerHeight * 0.40;
    let id = "";
    if (cut < jettyTop) {
      for (const [sid, top] of secTops) if (top <= cut) id = sid;
      if (inBand.size > 0) {
        let bandId = "";
        for (const el of sections) if (inBand.has(el.id)) bandId = el.id;
        if (bandId) id = bandId;
      }
      if (docMaxY > 0 && sy >= docMaxY - 4) id = sections.at(-1)!.id;
    }
    if (id === active) return;
    active = id;
    for (const a of spyLinks) {
      if (a.dataset.spy === id) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    }
    current = links.find((a) => a.dataset.spy === id) ?? null;
    if (!moving) place(current);
  };
  const kick = (): void => {
    if (!raf && !document.hidden) raf = requestAnimationFrame(update);
  };
  if (typeof IntersectionObserver === "function") {
    io = new IntersectionObserver((entries) => {
      const sy = window.scrollY;
      for (const e of entries) {
        const el = e.target as HTMLElement;
        if (e.isIntersecting) inBand.add(el.id);
        else inBand.delete(el.id);
        const idx = secTops.findIndex(([sid]) => sid === el.id);
        if (idx >= 0 && !document.documentElement.hasAttribute("data-moving")) {
          secTops[idx] = [el.id, e.boundingClientRect.top + sy];
        }
      }
      kick();
    }, { rootMargin: "-64px 0px -60% 0px", threshold: 0 });
    for (const el of sections) io.observe(el);
  }
  let stopGlide: (() => void) | null = null;
  const cancelPending = (): void => {
    if (clearTransRaf) { cancelAnimationFrame(clearTransRaf); clearTransRaf = 0; ind.style.transition = ""; }
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    clearTimeout(roT);
    roT = 0;
    stopGlide?.();
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelPending();
    else { measureSections(); update(); }
  });
  window.addEventListener("pagehide", (event) => {
    cancelPending();
    if (!event.persisted) ro?.disconnect();
    if (!event.persisted) io?.disconnect();
  });
  window.addEventListener("scroll", kick, { passive: true });
  window.addEventListener("resize", () => { measureSections(); kick(); });
  window.addEventListener("load", refreshSpy, { once: true });
  void document.fonts?.ready.then(refreshSpy);
  // Crisp 180ms cubic-out same-page section hash glide on the home column: replaces Chromium's slow ~700ms native
  // compositor smooth-scroll (which left .hdr lagging up to 28px and #donate 108px short mid-flight) while honoring
  // exact scroll-padding-top + scroll-margin-top and yielding immediately to any user scroll input.
  if (document.querySelector(".sheet--home")) {
    const sectionSet = new Set(ids);
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    let glideRaf = 0;
    const cancelGlide = (): void => {
      if (!glideRaf) return;
      cancelAnimationFrame(glideRaf);
      glideRaf = 0;
    };
    stopGlide = cancelGlide;
    for (const ev of ["wheel", "touchstart", "pointerdown", "keydown"] as const) {
      window.addEventListener(ev, cancelGlide, { passive: true });
    }
    const anchorTop = (el: HTMLElement): number => {
      const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
      const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
      const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      return Math.max(0, Math.min(maxY, Math.round(el.getBoundingClientRect().top + window.scrollY - pad - margin)));
    };
    const glideTo = (el: HTMLElement): void => {
      cancelGlide();
      const from = window.scrollY;
      const to = anchorTop(el);
      // Cancel any in-flight native browser smooth scroll immediately before starting our controlled glide
      window.scrollTo({ top: from, behavior: "instant" });
      if (reducedMotion.matches || Math.abs(to - from) < 4) {
        window.scrollTo({ top: to, behavior: "instant" });
        glideRaf = requestAnimationFrame(() => {
          glideRaf = 0;
          window.scrollTo({ top: anchorTop(el), behavior: "instant" });
          measureSections();
          update();
        });
        return;
      }
      const start = performance.now();
      const dur = 180;
      const step = (now: number): void => {
        const u = Math.min(1, (now - start) / dur);
        const eased = 1 - (1 - u) ** 3;
        if (u < 1) {
          window.scrollTo({ top: Math.round(from + (to - from) * eased), behavior: "instant" });
          glideRaf = requestAnimationFrame(step);
        } else {
          glideRaf = 0;
          window.scrollTo({ top: anchorTop(el), behavior: "instant" });
          measureSections();
          update();
        }
      };
      glideRaf = requestAnimationFrame(step);
    };
    window.addEventListener("hashchange", () => {
      const id = location.hash.length > 1 ? decodeURIComponent(location.hash.slice(1)) : "";
      if (!id || !sectionSet.has(id)) return;
      const el = document.getElementById(id);
      if (el) glideTo(el);
    });
  }
  update();
}

// The header gets its bottom edge once it is stuck over content. On the
// home page its mark waits until the big intro mark has scrolled under it.
export function initStuck(): void {
  const hdr = document.querySelector<HTMLElement>("[data-hdr]");
  if (!hdr) return;
  const big = document.querySelector<HTMLElement>(".intro__mark");
  if (big) hdr.setAttribute("data-solo", "");
  let raf = 0;
  let restTop = 0;
  let markCut = 0;
  const measure = (): void => {
    restTop = hdr.parentElement?.offsetTop ?? 0;
    if (big) markCut = big.getBoundingClientRect().bottom + window.scrollY - hdr.offsetHeight;
  };
  measure();
  let lastStuck = false;
  let lastMark = false;
  const update = (): void => {
    raf = 0;
    if (document.hidden) return;
    const sy = window.scrollY;
    const stuck = sy > restTop + 8;
    if (stuck !== lastStuck) { lastStuck = stuck; hdr.toggleAttribute("data-stuck", stuck); }
    if (big) {
      const mark = sy > markCut;
      if (mark !== lastMark) { lastMark = mark; hdr.toggleAttribute("data-mark", mark); }
    }
  };
  const kick = (): void => {
    if (!raf && !document.hidden) raf = requestAnimationFrame(update);
  };
  const cancelStuck = (): void => {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelStuck();
    else update();
  });
  window.addEventListener("pagehide", cancelStuck);
  window.addEventListener("scroll", kick, { passive: true });
  window.addEventListener("resize", () => { measure(); kick(); });
  update();
}

// Mobile menu focus (WCAG 2.4.3, 2.4.11). The menu is a native popover, so it
// opens and closes without JS; this makes it behave like a modal sheet:
// - on open, focus moves to its Close key (the Menu key is covered);
// - everything behind it is inert, and Tab / Shift+Tab step through its keys
//   and wrap, in every engine;
// - Esc (native light dismiss) or Close hides it and focus returns to the
//   Menu key;
// - picking a section on this page closes it, then jumps there and puts focus
//   on the section itself, so the next Tab carries on from where you landed.
// Every focus move here passes preventScroll: focusing the sticky Menu key
// lets the browser scroll the page toward it, which cancels a jump that has
// just started (phones and tablets, mid-page).
const FOCUSABLE = "a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex='-1'])";

export function initMenu(): void {
  const menu = document.querySelector<HTMLElement>("#menu[popover]");
  const opener = document.querySelector<HTMLButtonElement>("button.hdr__menu");
  if (!menu || !opener || typeof menu.showPopover !== "function") return;
  let inerted: HTMLElement[] = [];
  /** The section picked in the sheet; the jump runs once the sheet has closed. */
  let jumpTo: { el: HTMLElement; hash: string } | null = null;

  // Scrolls to a section (smoothly unless reduced motion: base.css) and gives
  // it focus without a second scroll. Its heading (the one that names it)
  // takes the focus, so screen readers announce where you are.
  const jump = (el: HTMLElement, hash: string): void => {
    if (location.hash === hash) el.scrollIntoView();
    else location.hash = hash;
    const named = el.getAttribute("aria-labelledby");
    const heading = (named && document.getElementById(named)) || el.querySelector<HTMLElement>("h1, h2, h3") || el;
    if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
    heading.focus({ preventScroll: true });
  };

  const focusables = (): HTMLElement[] =>
    Array.from(menu.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null || el.getClientRects().length > 0);

  // Inert every branch of the page except the one that holds the menu.
  const lock = (): void => {
    for (let node: HTMLElement | null = menu; node && node !== document.body; node = node.parentElement) {
      const parent: HTMLElement | null = node.parentElement;
      if (!parent) break;
      for (const sib of Array.from(parent.children)) {
        if (sib === node || !(sib instanceof HTMLElement) || sib.inert || sib.tagName === "SCRIPT") continue;
        sib.inert = true;
        inerted.push(sib);
      }
    }
  };
  const unlock = (): void => {
    for (const el of inerted) el.inert = false;
    inerted = [];
  };

  // Unlock before the popover hides, so the browser's own focus return to
  // the Menu key (Esc, Close) is not blocked by inert.
  menu.addEventListener("beforetoggle", (event) => {
    if ((event as ToggleEvent).newState === "closed") unlock();
  });
  menu.addEventListener("toggle", (event) => {
    if ((event as ToggleEvent).newState === "open") {
      lock();
      // `autofocus` on the Close key already does this where supported.
      if (!menu.contains(document.activeElement)) focusables()[0]?.focus();
      return;
    }
    unlock();
    const target = jumpTo;
    jumpTo = null;
    if (target) {
      jump(target.el, target.hash);
      return;
    }
    // Focus left in the hidden sheet (or dropped to <body>) goes back to the
    // Menu key. A link that moved focus elsewhere (World) keeps it there.
    const active = document.activeElement;
    if ((!active || active === document.body || menu.contains(active)) && opener.offsetParent !== null) opener.focus({ preventScroll: true });
  });

  // Tab and Shift+Tab step through the sheet's keys and wrap at the ends. The
  // step is done here rather than left to the browser: Safari leaves links out
  // of the Tab order by default, so from Close it would drop focus onto the
  // (inert) page behind. Registered on the document so a stray focus (a tap on
  // the sheet's background) still comes back into the sheet.
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Tab" || !menu.matches(":popover-open")) return;
    const list = focusables();
    if (!list.length) return;
    event.preventDefault();
    const at = list.indexOf(document.activeElement as HTMLElement);
    const step = event.shiftKey ? -1 : 1;
    const next = at < 0 ? (event.shiftKey ? list.length - 1 : 0) : (at + step + list.length) % list.length;
    list[next]!.focus();
  });

  // Picking a section on this page closes the sheet, then jumps. The jump
  // waits for the sheet's "closed" toggle event (above): a link inside a
  // closing top-layer sheet does not reliably scroll the page behind it, and
  // the browser's own focus return must be over before the scroll starts.
  menu.addEventListener("click", (event) => {
    const link = (event.target as Element | null)?.closest?.<HTMLAnchorElement>("a[href^='#']");
    if (!link || !menu.matches(":popover-open") || link.hash === "#world") return;
    const target = document.getElementById(decodeURIComponent(link.hash.slice(1)));
    if (!target) return;
    event.preventDefault();
    jumpTo = { el: target, hash: link.hash };
    menu.hidePopover();
  });

  // Growing past the phone layout hides the Menu key; close the sheet with it.
  matchMedia("(max-width: 1099px)").addEventListener("change", (e) => {
    if (!e.matches && menu.matches(":popover-open")) menu.hidePopover();
  });
  window.addEventListener("pagehide", unlock);
}
