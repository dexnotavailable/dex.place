// The painter workers (one each, shared by every window and the jetty). Started once the page is idle after its first
// paint, so a jump down the page never finds a window still waiting for its painters; with the browser's data saver on,
// only when a place that needs one comes near. The worker URLs are written out so the build bundles each entry with just
// its painters.

import { isScrolling, whenScrollIdle } from "./quiet.ts";

export type PainterEntry = "sky" | "palace" | "kagami";

const workers: Partial<Record<PainterEntry, Worker>> = {};

export function painterWorker(e: PainterEntry): Worker {
  const have = workers[e];
  if (have) return have;
  const w =
    e === "sky" ? new Worker(new URL("./paint-sky.ts", import.meta.url), { type: "module" })
      : e === "palace" ? new Worker(new URL("./paint-palace.ts", import.meta.url), { type: "module" })
        : new Worker(new URL("./paint-kagami.ts", import.meta.url), { type: "module" });
  workers[e] = w;
  return w;
}

/** Pre-warm only the kagami painter worker once the visitor has genuinely rested at idle (never collides with cold
 *  or warm scroll passes; sky/palace workers spawn strictly on-demand when an idle band needs procedural pieces). */
export function warmPainters(): void {
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
  if (!document.querySelector(".sheet--column")) return;
  const start = (): void => {
    if (document.documentElement.hasAttribute("data-moving") || isScrolling(450)) {
      void whenScrollIdle(450).then(start);
      return;
    }
    painterWorker("kagami");
  };
  setTimeout(() => {
    void whenScrollIdle(450).then(() => {
      if (typeof requestIdleCallback === "function") requestIdleCallback(start, { timeout: 1500 });
      else setTimeout(start, 150);
    });
  }, 5800);
}
