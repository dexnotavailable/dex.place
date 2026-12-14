// The "dex" mark's moment is its own (Dex 10-19: "when it draws 'dex' at the start it lags"). The world's frame boots
// on the page's own thread (same origin), and the website's windows paint as their results land, so while the mark
// writes itself (~1.4 s) nothing heavy may start: they wait for `afterMark()`.
//
// The page column (motion/column.ts) calls markStart() as the pen touches down and markDone() once the mark is
// written, or at once when it does not draw it now (the game screen covered: a deep link, a restored scroll). A page
// without the game screen has no mark. If the column never says (its chunk failed), the wait gives up after a few
// seconds (and a started mark gets a little longer than its draw): the world always loads.

export const MARKED_EVENT = "dex:marked";
/** The longest the heavy work waits for the mark (ms): for the column to start it, then for its draw (~1.4 s). */
export const MARK_WAIT_MS = 4000;
export const DRAW_WAIT_MS = 2500;

let marked = false;
let waiters: (() => void)[] = [];
let timer = 0;
const settle = (): void => {
  if (marked) return;
  marked = true;
  clearTimeout(timer);
  document.documentElement.setAttribute("data-marked", "");
  waiters.splice(0).forEach((f) => f());
};

/** The column: the pen touches down (the wait now lasts at most the draw and a little). */
export function markStart(): void {
  if (marked) return;
  clearTimeout(timer);
  timer = window.setTimeout(settle, DRAW_WAIT_MS);
}

/** The column: the mark is written (or is not being drawn now). */
export function markDone(): void {
  if (marked) return;
  settle();
  document.dispatchEvent(new CustomEvent(MARKED_EVENT));
}

/** Resolves once the "dex" mark has written itself, at once on a page without one (or after MARK_WAIT_MS). */
export function afterMark(): Promise<void> {
  if (marked || !document.querySelector("[data-gs-title]")) return Promise.resolve();
  return new Promise((res) => {
    waiters.push(res);
    if (waiters.length === 1) {
      document.addEventListener(MARKED_EVENT, settle, { once: true });
      if (!timer) timer = window.setTimeout(settle, MARK_WAIT_MS);
    }
  });
}

/** (checks) Back to the start. */
export function resetMark(): void {
  marked = false;
  waiters = [];
  clearTimeout(timer);
  timer = 0;
}

// Lightweight native scroll sensor: sets html[data-moving] on the very first scroll/wheel/touchmove frame
// (even before choreo.ts lazy-loads) and requires BOTH consecutive non-stalled quiet animation frames
// (`quietFrames >= 6`) AND uninterrupted non-stalled quiet wall-clock duration (`now - quietSince >= gapMs`),
// so neither a single >260 ms frame stall NOR 6 rapid post-stall frames on a 180 Hz display (33 ms!) can ever
// prematurely trip idle work mid-scroll, while `data-moving` is guaranteed to clear cleanly once scrolling stops.
let lastScrollAt = -Infinity;
let lastTrackedY = 0;
let lastRafAt = 0;
let quietSince = -Infinity;
let quietFrames = 6;
let scrollClear = 0;
let quietRaf = 0;
let scrollHooked = false;

const QUIET_FRAMES_NEEDED = 6;
const STALL_FRAME_MS = 80;
const TRACK_MAX_MS = 800;

function hasQuietClock(now: number, gapMs: number): boolean {
  if (typeof requestAnimationFrame !== "function") return now - lastScrollAt >= gapMs;
  return quietFrames >= QUIET_FRAMES_NEEDED && quietSince !== -Infinity && now - quietSince >= gapMs;
}

function clearMovingIfCalm(): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (root?.hasAttribute?.("data-choreo")) return;
  const now = performance.now();
  if (now - lastScrollAt >= 260 && hasQuietClock(now, 260)) {
    root?.removeAttribute?.("data-moving");
  }
}

function tickQuiet(): void {
  quietRaf = 0;
  if (typeof document !== "undefined" && document.hidden) {
    lastRafAt = 0;
    return;
  }
  const now = performance.now();
  const dt = lastRafAt > 0 ? now - lastRafAt : 16;
  lastRafAt = now;
  const y = typeof window !== "undefined" ? window.scrollY : 0;
  if (y !== lastTrackedY) {
    lastTrackedY = y;
    lastScrollAt = now;
    quietFrames = 0;
    quietSince = -Infinity;
  } else if (dt > STALL_FRAME_MS && now - lastScrollAt < 180) {
    // Only discount stalled frames during the initial post-scroll settle; once scrollY has genuinely held
    // stationary for >=180ms, background /tesu/ warming must never pretend the user scrolled again.
    quietFrames = 0;
    quietSince = -Infinity;
  } else {
    if (quietFrames === 0 || quietSince === -Infinity) quietSince = now;
    quietFrames++;
    // Floor quietSince once scrollY has held unchanged >=300ms across >=3 frames so html[data-moving] always clears
    if (quietFrames >= QUIET_FRAMES_NEEDED && now - lastScrollAt >= 300) {
      quietSince = Math.min(quietSince, lastScrollAt);
    }
  }
  if (now - lastScrollAt >= 260 && hasQuietClock(now, 260)) {
    clearMovingIfCalm();
  }
  // Keep tracking through the longest caller's idle window so quietSince stays accurate for 450-550ms callers too
  if (now - lastScrollAt >= TRACK_MAX_MS && hasQuietClock(now, TRACK_MAX_MS)) {
    lastRafAt = 0;
    return;
  }
  if (typeof requestAnimationFrame === "function") {
    quietRaf = requestAnimationFrame(tickQuiet);
  }
}

function scheduleScrollClear(): void {
  clearTimeout(scrollClear);
  if (typeof document !== "undefined" && document.hidden) return;
  const now = performance.now();
  const ref = quietSince !== -Infinity ? Math.max(lastScrollAt, quietSince) : now;
  const left = Math.max(24, Math.ceil(280 - (now - ref)));
  scrollClear = window.setTimeout(() => {
    scrollClear = 0;
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    if (root?.hasAttribute?.("data-choreo")) return;
    const y = typeof window !== "undefined" ? window.scrollY : 0;
    if (y !== lastTrackedY) {
      markScrolling();
      return;
    }
    const t = performance.now();
    if (t - lastScrollAt >= 260 && hasQuietClock(t, 260)) {
      root?.removeAttribute?.("data-moving");
    } else {
      scheduleScrollClear();
    }
  }, left);
}

function markScrolling(knownY?: number): void {
  const now = performance.now();
  lastScrollAt = now;
  // Avoid synchronous window.scrollY layout flushes inside passive scroll/wheel/touchmove handlers after
  // section-tone header writes; tickQuiet() reads window.scrollY cleanly at the start of the next rAF.
  if (knownY !== undefined) lastTrackedY = knownY;
  else if (typeof requestAnimationFrame !== "function" && typeof window !== "undefined") lastTrackedY = window.scrollY;
  quietFrames = 0;
  quietSince = -Infinity;
  if (typeof requestAnimationFrame === "function" && !quietRaf) {
    lastRafAt = now;
    quietRaf = requestAnimationFrame(tickQuiet);
  }
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (typeof root?.hasAttribute === "function" && !root.hasAttribute("data-choreo")) {
    if (!root.hasAttribute("data-moving")) root.setAttribute("data-moving", "");
    scheduleScrollClear();
  }
}

/** Mark an imminent scroll gesture (wheel/touchstart) or detected scroll delta before the next native event. */
export function noteScrollIntent(knownY?: number): void {
  markScrolling(knownY);
}

export function initScrollSense(): void {
  if (scrollHooked || typeof window === "undefined" || typeof window.addEventListener !== "function") return;
  scrollHooked = true;
  lastTrackedY = window.scrollY;
  window.addEventListener("scroll", () => markScrolling(), { passive: true });
  window.addEventListener("wheel", (e) => { if (e.deltaY !== 0) markScrolling(); }, { passive: true });
  window.addEventListener("touchmove", () => markScrolling(), { passive: true });
  if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        if (quietRaf && typeof cancelAnimationFrame === "function") { cancelAnimationFrame(quietRaf); quietRaf = 0; }
        clearTimeout(scrollClear);
        scrollClear = 0;
        lastRafAt = 0;
      } else if (lastScrollAt !== -Infinity) {
        lastRafAt = performance.now();
        if (typeof requestAnimationFrame === "function" && !quietRaf) quietRaf = requestAnimationFrame(tickQuiet);
        const root = document.documentElement;
        if (typeof root?.hasAttribute === "function" && !root.hasAttribute("data-choreo") && root.hasAttribute("data-moving")) {
          scheduleScrollClear();
        }
      }
    });
  }
}

export function isScrolling(gapMs = 260): boolean {
  const now = typeof performance !== "undefined" ? performance.now() : 0;
  // Fast-path during active scroll: skip redundant window.scrollY DOM reads (which force Blink style/layout
  // flushes after per-frame transform writes) when a scroll tick was already recorded within the last 48 ms.
  if (lastScrollAt !== -Infinity && now - lastScrollAt < Math.min(gapMs, 48)) return true;
  if (typeof window !== "undefined" && scrollHooked && window.scrollY !== lastTrackedY) {
    markScrolling();
    return true;
  }
  if (typeof performance === "undefined" || lastScrollAt === -Infinity) return false;
  if (now - lastScrollAt < gapMs) return true;
  return !hasQuietClock(now, gapMs);
}

export function whenScrollIdle(gapMs = 260): Promise<void> {
  const root = typeof document !== "undefined" ? document.documentElement : null;
  const quietNow = (): boolean =>
    !isScrolling(gapMs) &&
    (!root || typeof root.hasAttribute !== "function" || !root.hasAttribute("data-moving"));
  if (quietNow()) return Promise.resolve();
  return new Promise((res) => {
    let lastY = typeof window !== "undefined" ? window.scrollY : 0;
    const check = (): void => {
      const y = typeof window !== "undefined" ? window.scrollY : 0;
      if (y !== lastY) {
        lastY = y;
        markScrolling();
      } else if (typeof requestAnimationFrame === "function" && !quietRaf && lastScrollAt !== -Infinity && !hasQuietClock(performance.now(), gapMs)) {
        lastRafAt = performance.now();
        quietRaf = requestAnimationFrame(tickQuiet);
      }
      const now = performance.now();
      const ref = quietSince !== -Infinity ? Math.max(lastScrollAt, quietSince) : now;
      const left = gapMs - (now - ref);
      const calm = now - lastScrollAt >= gapMs && hasQuietClock(now, gapMs);
      // Defense-in-depth: if choreo hasn't taken over and both wall-clock & uninterrupted quiet frames are met, clear stale data-moving
      if (calm && root && typeof root.hasAttribute === "function" && !root.hasAttribute("data-choreo") && root.hasAttribute("data-moving")) {
        root.removeAttribute("data-moving");
      }
      if (calm && quietNow()) {
        if (typeof requestAnimationFrame === "function") {
          requestAnimationFrame(() => {
            const y2 = typeof window !== "undefined" ? window.scrollY : 0;
            if (y2 !== lastY || !quietNow()) {
              if (y2 !== lastY) { lastY = y2; markScrolling(); }
              setTimeout(check, 32);
              return;
            }
            requestAnimationFrame(() => {
              const y3 = typeof window !== "undefined" ? window.scrollY : 0;
              if (y3 !== lastY || !quietNow()) {
                if (y3 !== lastY) { lastY = y3; markScrolling(); }
                setTimeout(check, 32);
              } else {
                res();
              }
            });
          });
        } else {
          res();
        }
      } else {
        setTimeout(check, Math.max(20, Math.ceil(Math.max(left, 24))));
      }
    };
    const now0 = performance.now();
    const ref0 = quietSince !== -Infinity ? Math.max(lastScrollAt, quietSince) : now0;
    const initialLeft = Math.max(20, Math.ceil(gapMs - (now0 - ref0)));
    setTimeout(check, initialLeft);
  });
}
