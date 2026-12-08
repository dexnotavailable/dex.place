// Docs and blog articles (render/docs.ts). Loaded as its own chunk, only on
// pages with .prose. Everything here is an extra: without it the contents list
// is plain links and heading anchors are plain #links.
//
// - Scroll-spy: the "On this page" link for the section you are reading gets
//   aria-current="location", and a yellow key block glides behind it.
// - Heading anchors: clicking one also copies the section's full URL.
// - The compact disclosures on narrow screens close after you pick a link.

export function initToc(reduced: MediaQueryList): void {
  spy(reduced);
  anchors();
  for (const details of document.querySelectorAll<HTMLDetailsElement>("details.jump")) {
    details.addEventListener("click", (e) => {
      if ((e.target as Element | null)?.closest(".jump__panel a")) details.open = false;
    });
  }
}

function spy(reduced: MediaQueryList): void {
  const toc = document.querySelector<HTMLElement>("[data-toc]");
  const ind = toc?.querySelector<HTMLElement>(".dtoc__ind");
  if (!toc || !ind) return;
  const links = Array.from(toc.querySelectorAll<HTMLAnchorElement>('a[href^="#"]'));
  const mobileLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('.jump--toc .toc-list a[href^="#"]'));
  const targets = links
    .map((a) => document.getElementById(decodeURIComponent(a.hash.slice(1))))
    .filter((el): el is HTMLElement => el !== null);
  if (targets.length !== links.length || !targets.length) return;

  let current = -1;
  let raf = 0;
  let lastY = window.scrollY;
  // Cache heading document tops & scrollHeight outside the scroll rAF loop so update() triggers 0 layout reflows per scroll frame.
  let targetTops: number[] = [];
  let docScrollH = 0;
  const measureTargets = (): void => {
    const sy = window.scrollY;
    targetTops = targets.map((el) => el.getBoundingClientRect().top + sy);
    docScrollH = document.documentElement.scrollHeight;
  };
  measureTargets();
  const place = (i: number): void => {
    const a = links[i];
    if (!a || a.offsetParent === null) return;
    const tr = toc.getBoundingClientRect();
    const ar = a.getBoundingClientRect();
    ind.style.setProperty("--y", `${Math.round(ar.top - tr.top)}px`);
    ind.style.setProperty("--h", `${Math.round(ar.height)}px`);
  };
  const snapTo = (i: number): void => {
    ind.style.transition = "none";
    place(i);
    void ind.offsetWidth;
    ind.style.transition = reduced.matches ? "none" : "";
  };
  const isJump = (): boolean => Math.abs(window.scrollY - lastY) > Math.max(160, window.innerHeight * 0.25);
  const update = (forceSnap = false): void => {
    raf = 0;
    const jump = forceSnap || isJump();
    lastY = window.scrollY;
    // The section being read is the last heading that has reached the top
    // third of the viewport; at the very bottom it is the last one.
    const sy = window.scrollY;
    const line = sy + Math.min(innerHeight * 0.33, 220);
    let i = 0;
    for (let n = 0; n < targetTops.length; n += 1) {
      const top = targetTops[n];
      if (top !== undefined && top <= line) i = n;
    }
    if (innerHeight + sy >= docScrollH - 4) i = targets.length - 1;
    if (i === current) {
      if (forceSnap) snapTo(i);
      return;
    }
    const prev = current;
    links[prev]?.removeAttribute("aria-current");
    links[i]?.setAttribute("aria-current", "location");
    mobileLinks[prev]?.removeAttribute("aria-current");
    mobileLinks[i]?.setAttribute("aria-current", "location");
    current = i;
    if (jump || prev < 0 || reduced.matches || Math.abs(i - prev) > 1) snapTo(i);
    else place(i);
  };
  const schedule = (): void => {
    if (isJump()) {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      update(true);
      return;
    }
    if (!raf) raf = requestAnimationFrame(() => update(false));
  };

  // First placement without the glide, then let it move.
  update(true);
  toc.setAttribute("data-ready", "");
  if (reduced.matches) ind.style.transition = "none";

  addEventListener("scroll", schedule, { passive: true });
  addEventListener("hashchange", () => requestAnimationFrame(() => update(true)));
  toc.addEventListener("click", (e) => {
    if ((e.target as Element | null)?.closest('a[href^="#"]')) {
      requestAnimationFrame(() => update(true));
    }
  });
  addEventListener("resize", () => {
    measureTargets();
    snapTo(current);
    schedule();
  });
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(() => snapTo(current)).observe(toc);
    if (document.body) {
      let roT = 0;
      new ResizeObserver(() => {
        clearTimeout(roT);
        roT = window.setTimeout(measureTargets, 150);
      }).observe(document.body);
    }
  }
  void document.fonts?.ready.then(() => { measureTargets(); snapTo(current); });
}

function anchors(): void {
  document.addEventListener("click", (e) => {
    const a = (e.target as Element | null)?.closest<HTMLAnchorElement>(".prose a.anchor");
    if (!a || !navigator.clipboard) return;
    navigator.clipboard.writeText(a.href).then(
      () => {
        a.classList.add("is-copied");
        window.setTimeout(() => a.classList.remove("is-copied"), 1400);
      },
      () => undefined,
    );
  });
}
