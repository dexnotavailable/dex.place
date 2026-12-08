// Copy buttons ([data-copy]); hidden without JS. Announces the result.

let wired = false;

export function initCopy(): void {
  if (wired || !document.querySelector("[data-copy]")) return;
  wired = true;
  let live = document.querySelector<HTMLElement>("[data-copy-live]");
  if (!live) {
    live = document.createElement("div");
    live.className = "sr";
    live.setAttribute("data-copy-live", "");
    live.setAttribute("aria-live", "polite");
    document.body.append(live);
  }
  let sayRaf = 0;
  const say = (text: string): void => {
    if (sayRaf) cancelAnimationFrame(sayRaf);
    live.textContent = "";
    sayRaf = requestAnimationFrame(() => {
      sayRaf = 0;
      live.textContent = text;
    });
  };

  const timers = new WeakMap<HTMLButtonElement, number>();
  const activeTimers = new Set<number>();
  const clearAll = (): void => {
    if (sayRaf) { cancelAnimationFrame(sayRaf); sayRaf = 0; }
    for (const id of activeTimers) window.clearTimeout(id);
    activeTimers.clear();
  };
  window.addEventListener("pagehide", clearAll);

  document.addEventListener("click", (e) => {
    const button = (e.target as Element | null)?.closest<HTMLButtonElement>("[data-copy]");
    if (!button) return;
    const value = button.dataset.copy ?? "";
    const clip = navigator.clipboard;
    if (!clip || typeof clip.writeText !== "function") {
      say("Copy failed. Select the text instead.");
      return;
    }
    clip.writeText(value).then(
      () => {
        const prev = timers.get(button);
        if (prev) {
          window.clearTimeout(prev);
          activeTimers.delete(prev);
        }
        button.classList.add("is-done");
        say("Copied");
        const id = window.setTimeout(() => {
          button.classList.remove("is-done");
          timers.delete(button);
          activeTimers.delete(id);
        }, 1600);
        timers.set(button, id);
        activeTimers.add(id);
      },
      () => say("Copy failed. Select the text instead."),
    );
  });
}
