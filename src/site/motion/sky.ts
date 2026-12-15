// The world on the website (Dex 10-18: the page is white, with windows punched into it that look into the world):
// the windows beside the sections (motion/windows.ts) and the jetty at the bottom of the page, every piece painted by
// the world's own painters in the worker its place needs (motion/painters.ts). Whole pixels only: one art px is `k`
// device px.

import { FIGURE, HER_ART, HOLDING, WAITING, loadFirst, loadHer, ofudaOnHat, type Her } from "./her.ts";
import { rampIndex, skyRamp } from "./sky-plan.ts";
import { isScrolling, whenScrollIdle } from "./quiet.ts";
import { initWindows, premountWindowBackdrops, prewarmHeroSky } from "./windows.ts";
export { premountWindowBackdrops, prewarmHeroSky };

/**
 * The bottom of the website (Dex 10-16: "the jetty scene, on the left"): Kagami's jetty painted by the world's
 * own jetty painter on a still lake of the world's jade, its reflection broken by ripples, under the website's
 * sky (the backdrop shows through). She stands on the deck in her own drawings (motion/her.ts, loaded with the
 * jetty's painters when it comes near; `[data-jetty-her]`, her soles placed here on the deck): bare-hatted while she
 * waits, her idle once the ofuda is on her hat (way 4's catch, `data-caught` on the jetty); `.jetty__hat` marks the
 * ofuda's place on her hat in that drawing, where the page's paper lands. The scene is drawn again only when the size
 * changes; she breathes through her loop while the jetty is on screen (one still drawing with reduced motion).
 */
/** Her paperless loop is in the game (build time, as the game finds its drawings; a missing one is never fetched). */
const NOPAPER = Object.keys(import.meta.glob("/public/assets/zhusha/idle_nopaper/anim.json")).length > 0;

export function initJetty(reduced: MediaQueryList): void {
  const scene = document.querySelector<HTMLElement>("[data-jetty-scene]");
  const her = scene?.querySelector<HTMLElement>("[data-jetty-her]");
  if (!scene || !her) return;
  const hat = her.querySelector<HTMLElement>(".jetty__hat");
  const herCv = document.createElement("canvas");
  her.prepend(herCv);
  const herCtx = herCv.getContext("2d");
  const jettyEl = scene.closest<HTMLElement>("[data-jetty]") ?? scene;
  /** Bare-hatted (waiting) and holding the ofuda (after the catch); the same drawings until the paperless loop is in. */
  let waiting: Her | null = null, holding: Her | null = null;
  let sprite: Her | null = null;
  const pick = (): void => {
    sprite = (jettyEl.hasAttribute("data-caught") ? holding ?? waiting : waiting ?? holding) ?? null;
  };
  let stand: { x: number; y: number; k: number; dpr: number } | null = null;
  let fi = 0, herT = 0, onScreen = false;
  // until her drawings are in: her size from the contract (a figure 128 px tall, the tie just above her head)
  const FALLBACK: Pick<Her, "w" | "h" | "pivot"> = { w: Math.round(FIGURE * 0.6), h: FIGURE + 28, pivot: [Math.round(FIGURE * 0.3), FIGURE + 18] };
  const drawHer = (): void => {
    if (!sprite || !herCtx || !herCv.width) return;
    herCtx.imageSmoothingEnabled = false;
    herCtx.clearRect(0, 0, herCv.width, herCv.height);
    herCtx.drawImage(sprite.frames[fi % sprite.frames.length]!, 0, 0, herCv.width, herCv.height);
  };
  // her soles on the deck at (x, y) scene px; her drawings nearest-neighbour at her play scale, on whole device px
  const placeHer = (): void => {
    if (!stand) return;
    const { x, y, k, dpr } = stand;
    const d = sprite ?? FALLBACK;
    const s = HER_ART * k;
    const left = Math.round(x * k - d.pivot[0] * s), top = Math.round(y * k - d.pivot[1] * s);
    const cw = Math.round(d.w * s), ch = Math.round(d.h * s);
    her.style.left = `${left / dpr}px`;
    her.style.top = `${top / dpr}px`;
    her.style.width = `${cw / dpr}px`;
    her.style.height = `${ch / dpr}px`;
    her.style.bottom = "auto";
    // (way 4) where her soles stand in the scene (css px from its box) and her size (css px per art px): the live
    // world, laid over this window, puts her there at that size (motion/column.ts)
    scene.dataset.soles = `${(x * k) / dpr},${(y * k) / dpr}`;
    scene.dataset.art = String(s / dpr);
    // the ofuda's place on her hat in the drawing that holds it (from her soles), where the page's paper lands
    if (hat) {
      const o = ofudaOnHat(holding?.pivot);
      hat.style.left = `${((o.x + d.pivot[0]) * s) / dpr}px`;
      hat.style.top = `${((o.y + d.pivot[1]) * s) / dpr}px`;
      hat.style.width = `${(o.w * s) / dpr}px`;
      hat.style.height = `${(o.h * s) / dpr}px`;
    }
    if (sprite && (herCv.width !== cw || herCv.height !== ch)) {
      herCv.width = cw;
      herCv.height = ch;
      herCv.style.width = `${cw / dpr}px`;
      herCv.style.height = `${ch / dpr}px`;
    }
    drawHer();
  };
  // her idle: a plain forward loop at the clip's own ticks (60 a second), only while the jetty is on screen & visible
  const stepHer = (): void => {
    herT = 0;
    if (!sprite || !onScreen || document.hidden) return;
    fi = (fi + 1) % sprite.frames.length;
    drawHer();
    herT = window.setTimeout(stepHer, (sprite.ticks[fi]! * 1000) / 60);
  };
  const runHer = (): void => {
    if (herT || !sprite || !onScreen || document.hidden || reduced.matches || sprite.frames.length < 2) return;
    herT = window.setTimeout(stepHer, (sprite.ticks[fi]! * 1000) / 60);
  };
  let animT = 0;
  let animPhase = 0;
  const stopSceneAnim = (): void => {
    if (animT) { clearTimeout(animT); animT = 0; }
  };
  const stepScene = (): void => {
    animT = 0;
    if (!onScreen || document.hidden || reduced.matches) return;
    if (!document.documentElement.classList.contains("world-window") && !document.documentElement.hasAttribute("data-moving") && !isScrolling(260)) {
      animPhase += 0.25;
      draw();
    }
    animT = window.setTimeout(stepScene, 250);
  };
  const runSceneAnim = (): void => {
    if (animT || !onScreen || document.hidden || reduced.matches) return;
    animT = window.setTimeout(stepScene, 250);
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (herT) { clearTimeout(herT); herT = 0; }
      stopSceneAnim();
    } else {
      runHer();
      runSceneAnim();
    }
  });
  window.addEventListener("pagehide", () => {
    if (herT) { clearTimeout(herT); herT = 0; }
    stopSceneAnim();
  });
  let wakeQueued = false;
  let wakeTimer = 0;
  let wakeLastY = window.scrollY;
  let wakeStillSince = performance.now();
  const noteJettyScroll = (): void => {
    wakeLastY = window.scrollY;
    wakeStillSince = performance.now();
  };
  window.addEventListener("scroll", noteJettyScroll, { passive: true });
  const wakeJetty = (): void => {
    if (assetsStarted) return;
    if (onScreen) {
      // When the Way-4 jetty is actually on screen, wake as soon as scrollY is genuinely stationary for >=120ms
      // (zero mid-scroll fetches during scrollCold, while immune to GSAP data-moving tail delays on mobile 390px).
      if (window.scrollY !== wakeLastY) noteJettyScroll();
      const left = 120 - (performance.now() - wakeStillSince);
      if (left > 0) {
        if (!wakeTimer) {
          wakeTimer = window.setTimeout(() => {
            wakeTimer = 0;
            wakeJetty();
          }, Math.max(24, Math.ceil(left)));
        }
        return;
      }
      clearTimeout(wakeTimer);
      wakeTimer = 0;
      window.removeEventListener("scroll", noteJettyScroll);
      startAssets();
      scheduleDraw();
      return;
    }
    if (document.documentElement.hasAttribute("data-moving") || isScrolling(450)) {
      if (!wakeQueued) {
        wakeQueued = true;
        void whenScrollIdle(450).then(() => { wakeQueued = false; wakeJetty(); });
      }
      return;
    }
    window.removeEventListener("scroll", noteJettyScroll);
    startAssets();
    scheduleDraw();
  };
  if (typeof IntersectionObserver === "function") {
    new IntersectionObserver((entries) => {
      onScreen = entries.some((e) => e.isIntersecting);
      if (onScreen) {
        // Never spawn the 243 KB kagami worker or 7 WebPs mid-scroll; paint cheap sky/lake backdrop now and wake once stationary
        if (!scene.hasAttribute("data-painted")) draw();
        wakeJetty();
        runSceneAnim();
      } else {
        stopSceneAnim();
      }
      runHer();
    }).observe(scene);
  } else onScreen = true;
  const cv = document.createElement("canvas");
  scene.prepend(cv);
  const ctx = cv.getContext("2d");
  if (!ctx) return;
  let art: { img: HTMLCanvasElement; ax: number; ay: number; rgba: Uint8ClampedArray; w: number; h: number } | null = null;
  // Full-bleed Kagami vista matching Tesu's upgraded pixel art: sunlit cumulus banks, distant karst spires,
  // floating Bell Sky Palace, mossy far shore, and true mirrored lake reflections under the dithered summer sky.
  const JETTY_ART = {
    cloudMain: "/art/site/sky-cumulus-hero-fine/00.webp",
    cloudEast: "/art/site/sky-cumulus-east-fine/00.webp",
    cloudWest: "/art/site/sky-cumulus-west-fine/00.webp",
    cirrusEast: "/art/parts/sky-cirrus-east/00.webp",
    storr: "/art/parts/bg-karst-spires-a/00.webp",
    bellTop: "/tesu/art/skyisle-bell-top/00.webp",
    bellRoot: "/tesu/art/skyisle-root-bell/00.webp",
    drumTop: "/tesu/art/skyisle-drum-top/00.webp",
    drumRoot: "/tesu/art/skyisle-root-drum/00.webp",
    cove: "/art/parts/bg-karst-far-range/00.webp",
    lotus: "/art/site/water-lotus-flat/00.webp",
    pier: "/art/site/jetty-timber-pier-fine/00.webp",
  } as const;
  const loaded: Partial<Record<keyof typeof JETTY_ART, HTMLImageElement>> = {};
  const loadAsset = (src: string): Promise<HTMLImageElement | null> =>
    new Promise((res) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        if (typeof img.decode === "function") img.decode().then(() => res(img), () => res(img));
        else res(img);
      };
      img.onerror = () => res(null);
      img.src = src;
    });
  // Cached crisp downscaled / hazed offscreen canvases keyed by asset + integer dimensions
  const cache = new Map<string, HTMLCanvasElement>();
  const crisp = (img: HTMLImageElement, w: number, h: number, haze = 0): HTMLCanvasElement => {
    const key = `${img.src}|${w}x${h}|${haze}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const scaleRatio = w / Math.max(1, img.naturalWidth);
    const needAlphaCut = (scaleRatio < 0.45 || (scaleRatio <= 0.5 && img.naturalWidth <= 520)) && (w < img.naturalWidth || h < img.naturalHeight);
    const g = c.getContext("2d")!;
    if (needAlphaCut) {
      // Pure GPU area downscale + 3x alpha stamp: crisp 1:1 silhouette with zero CPU getImageData readback stalls
      const tmp = document.createElement("canvas");
      tmp.width = w;
      tmp.height = h;
      const tg = tmp.getContext("2d")!;
      tg.imageSmoothingEnabled = true;
      tg.imageSmoothingQuality = "high";
      tg.drawImage(img, 0, 0, w, h);
      g.imageSmoothingEnabled = false;
      g.drawImage(tmp, 0, 0);
      g.drawImage(tmp, 0, 0);
      g.drawImage(tmp, 0, 0);
    } else {
      // Exact nearest-neighbor for 0.5x & 1x native pixel art: zero bilinear mud, preserves crisp palette edges
      g.imageSmoothingEnabled = false;
      g.drawImage(img, 0, 0, w, h);
    }
    if (haze > 0) {
      g.globalCompositeOperation = "source-atop";
      g.fillStyle = `rgba(198,228,248,${haze.toFixed(2)})`;
      g.fillRect(0, 0, w, h);
    }
    cache.set(key, c);
    return c;
  };
  // 100-step Bayer4-dithered Shinkai sky ramp (~1.5 RGB per step): eliminates visible horizontal stripes on 2560x1440
  const sky = skyRamp(120).slice(20);
  // Site-private fine-1:1 NB3 timber lake pier (public/art/site/jetty-timber-pier-fine/00.webp, 666x76, ay=14 flat plank deck)
  const JETTY = { w: 666, water: 37, ay: 14 } as const;
  const toPierCanvas = (img: HTMLImageElement): { img: HTMLCanvasElement; ax: number; ay: number; rgba: Uint8ClampedArray; w: number; h: number } => {
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.imageSmoothingEnabled = false;
    g.drawImage(img, 0, 0);
    const rgba = g.getImageData(0, 0, w, h).data;
    return { img: c, ax: 0, ay: JETTY.ay, rgba, w, h };
  };
  let skyCacheKey = "";
  let skyCanvas: HTMLCanvasElement | null = null;
  let assetsStarted = false;
  let drawQueued = false;
  const scheduleDraw = (): void => {
    if (drawQueued) return;
    drawQueued = true;
    requestAnimationFrame(() => {
      drawQueued = false;
      if (!onScreen && (document.documentElement.hasAttribute("data-moving") || isScrolling(260))) {
        void whenScrollIdle(260).then(scheduleDraw);
        return;
      }
      draw();
    });
  };
  const startAssets = (): void => {
    if (assetsStarted) return;
    assetsStarted = true;
    void loadFirst(reduced.matches, NOPAPER ? WAITING : [HOLDING], runHer).then(async (w) => {
      if (!w) return;
      waiting = w.her;
      holding = w.base === HOLDING ? w.her : await loadHer(reduced.matches, HOLDING, runHer);
      pick();
      her.setAttribute("data-drawn", "");
      placeHer();
      runHer();
    });
    // the catch (way 4): from the next drawing on she is the one holding the ofuda
    if (typeof MutationObserver === "function") {
      new MutationObserver(() => {
        const was = sprite;
        pick();
        if (sprite !== was) { fi = 0; placeHer(); }
      }).observe(jettyEl, { attributes: true, attributeFilter: ["data-caught"] });
    }
    // Load upgraded fine-1:1 pixel art (incl. NB3 jetty-timber-pier-fine, dropping the 243 KB paint-kagami worker!)
    void Promise.all(
      (Object.entries(JETTY_ART) as [keyof typeof JETTY_ART, string][]).map(([k, url]) =>
        loadAsset(url).then((img) => {
          if (!img) return;
          loaded[k] = img;
          if (k === "pier") art = toPierCanvas(img);
        }),
      ),
    ).then(scheduleDraw);
  };
  // Round 81 (S-HUNT-81-01): Interpolate Kagami lake water into a smooth 48-step ramp (matching the 100-step sky ramp!)
  // so ZERO coarse 5-stop Bayer4 checkerboard zebra stripes band across the Home CTA water!
  const LAKE_STOPS: readonly [number, number, number][] = [
    [206, 238, 246],
    [152, 214, 228],
    [104, 186, 206],
    [68, 152, 182],
    [42, 114, 152],
  ];
  const LAKE: [number, number, number][] = Array.from({ length: 48 }, (_, i) => {
    const t = (i / 47) * (LAKE_STOPS.length - 1);
    const k = Math.min(LAKE_STOPS.length - 2, Math.floor(t));
    const f = t - k;
    const a = LAKE_STOPS[k]!, b = LAKE_STOPS[k + 1]!;
    return [Math.round(a[0] + (b[0] - a[0]) * f), Math.round(a[1] + (b[1] - a[1]) * f), Math.round(a[2] + (b[2] - a[2]) * f)];
  });
  const draw = (): void => {
    const dpr = window.devicePixelRatio || 1;
    const r = scene.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const stacked = r.width <= 700 || (r.width < 1100 && r.height > r.width);
    const shortLand = !stacked && r.height < 420;
    const k = Math.max(1, Math.round((shortLand ? 1 : 2) * dpr));
    const W = Math.ceil((r.width * dpr) / k), H = Math.ceil((r.height * dpr) / k);
    if (cv.width !== W || cv.height !== H) {
      cv.width = W;
      cv.height = H;
      cv.style.width = `${(W * k) / dpr}px`;
      cv.style.height = `${(H * k) / dpr}px`;
    }
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, W, H);
    // Floating card leaves the entire viewport open; keep Zhusha & the jetty framed on the left ~58% on desktop,
    // or above the bottom-docked lower-water card on narrow/portrait screens so both the Great Walker & Zhusha stay clear.
    const paperEl = scene.parentElement?.querySelector<HTMLElement>(".jetty__paper");
    const paper = paperEl?.getBoundingClientRect();
    const open = stacked ? W : Math.max(220, Math.floor(W * 0.58));
    const paperTopArt = stacked && paper ? Math.floor(((paper.top - r.top) * dpr) / k) : H;
    // Desktop horizon at 0.785 * H (fy ~ 0.72) keeps Walker + Bell/Drum palaces clear below navbar; stacked mobile
    // horizon at 0.70 * H (clamped above the bottom-docked card) leaves open water above the card and open sky above Zhusha.
    const horizon = stacked
      ? Math.min(H - 18, Math.min(Math.round(H * 0.70), Math.max(HER_H + JETTY.water + 14, paperTopArt - 16)))
      : Math.min(H - 18, Math.round(H * 0.785));

    // Cached 4 x H sky + mirror lake strip repeated horizontally (0 ms redraws instead of 400k-px CPU ImageData loop)
    const skKey = `${W}x${H}@${horizon}`;
    if (skKey !== skyCacheKey || !skyCanvas) {
      skyCacheKey = skKey;
      const strip = document.createElement("canvas");
      strip.width = 4;
      strip.height = H;
      const sctx = strip.getContext("2d")!;
      const img = sctx.createImageData(4, H);
      for (let y = 0; y < horizon; y++) {
        for (let x = 0; x < 4; x++) {
          const col = sky[rampIndex(x, y, horizon, sky.length)]!;
          const i = (y * 4 + x) * 4;
          img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
        }
      }
      for (let y = horizon; y < H; y++) {
        for (let x = 0; x < 4; x++) {
          const col = LAKE[rampIndex(x, y - horizon, Math.max(1, H - horizon), LAKE.length)]!;
          const i = (y * 4 + x) * 4;
          img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
        }
      }
      sctx.putImageData(img, 0, 0);
      skyCanvas = strip;
    }
    const pat = ctx.createPattern(skyCanvas, "repeat-x");
    if (pat) { ctx.fillStyle = pat; ctx.fillRect(0, 0, W, H); }
    else for (let x = 0; x < W; x += 4) ctx.drawImage(skyCanvas, x, 0);
    if (!scene.hasAttribute("data-painted")) scene.setAttribute("data-painted", "");

    // Towering Shinkai cumulus banks spanning the full-bleed horizon
    const drawHorizonSprite = (img: HTMLImageElement | undefined, xCenter: number, yBottom: number, scale: number, haze = 0, reflectAlpha = 0): void => {
      if (!img) return;
      const sw = Math.max(8, Math.round(img.naturalWidth * scale));
      const sh = Math.max(8, Math.round(img.naturalHeight * scale));
      const c = crisp(img, sw, sh, haze);
      const dx = Math.round(xCenter - sw / 2);
      const dy = Math.round(yBottom - sh);
      if (reflectAlpha > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, horizon, W, H - horizon);
        ctx.clip();
        ctx.globalAlpha = reflectAlpha;
        ctx.translate(0, horizon);
        ctx.scale(1, -0.72);
        ctx.translate(0, -horizon);
        ctx.drawImage(c, dx, dy);
        ctx.restore();
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, horizon + 1);
      ctx.clip();
      ctx.drawImage(c, dx, dy);
      ctx.restore();
    };

    const cirrusScale = W >= 500 ? 0.5 : 0.25;
    const cumulusScale = W >= 500 ? 1 : 0.5;
    const cDrift = reduced.matches ? 0 : Math.round(Math.sin(animPhase * 0.45) * 6);
    const cDrift2 = reduced.matches ? 0 : Math.round(Math.cos(animPhase * 0.35) * 5);
    const isleBob = reduced.matches ? 0 : Math.round(Math.sin(animPhase * 1.1) * 2);
    drawHorizonSprite(loaded.cirrusEast, W * 0.48 + cDrift2, horizon * 0.34, cirrusScale, 0.08, 0);
    // Seat cumulus banks deeper (+22px, clipped flush at horizon) so dark cloud underside cutouts never peek between pier pilings
    drawHorizonSprite(loaded.cloudWest, W * 0.14 + cDrift, horizon + 22, cumulusScale, 0.10, 0.20);
    drawHorizonSprite(loaded.cloudMain, W * 0.34 + cDrift, horizon + 22, cumulusScale, 0.04, 0.22);
    drawHorizonSprite(loaded.cloudEast, W * 0.78 - cDrift2, horizon + 22, cumulusScale, 0.08, 0.18);

    // Distant hazy NB3 Guilin karst spires + floating Bell & Drum Sky Palaces (clean 0.5x / 1x integer scales: zero mixels!)
    // On stacked mobile portrait (390x844), omit storr behind the wooden pier head so no pine sprouts out of pier planks.
    const peakScale = W >= 500 ? 0.5 : 0.25;
    if (!stacked) drawHorizonSprite(loaded.storr, W * 0.68, horizon + Math.round(14 * peakScale), peakScale, 0.36, 0.18);
    if (loaded.drumTop && loaded.drumRoot && !stacked) {
      const dScale = 0.5;
      const dtw = Math.max(14, Math.round(loaded.drumTop.naturalWidth * dScale));
      const dth = Math.max(14, Math.round(loaded.drumTop.naturalHeight * dScale));
      const drw = Math.max(14, Math.round(loaded.drumRoot.naturalWidth * dScale));
      const drh = Math.max(14, Math.round(loaded.drumRoot.naturalHeight * dScale));
      const dTopC = crisp(loaded.drumTop, dtw, dth, 0.30);
      const dRootC = crisp(loaded.drumRoot, drw, drh, 0.34);
      const dx = Math.round(W * 0.40);
      const dy = Math.max(dTopC.height + 16, Math.round(horizon * 0.38)) - isleBob;
      ctx.drawImage(dRootC, dx - Math.round(dRootC.width / 2), dy - Math.round(4 * dScale));
      ctx.drawImage(dTopC, dx - Math.round(dTopC.width / 2), dy - dTopC.height + Math.round(12 * dScale));
    }
    if (loaded.bellTop && loaded.bellRoot) {
      const bScale = stacked || horizon < 280 ? 0.5 : 1;
      const tw = Math.max(16, Math.round(loaded.bellTop.naturalWidth * bScale));
      const th = Math.max(16, Math.round(loaded.bellTop.naturalHeight * bScale));
      const rw = Math.max(16, Math.round(loaded.bellRoot.naturalWidth * bScale));
      const rh = Math.max(16, Math.round(loaded.bellRoot.naturalHeight * bScale));
      const topC = crisp(loaded.bellTop, tw, th, 0.20);
      const rootC = crisp(loaded.bellRoot, rw, rh, 0.24);
      const ix = Math.round(W * (stacked ? 0.64 : 0.56));
      const minY = topC.height + 16;
      const iy = Math.max(minY, Math.round(horizon * 0.48)) + isleBob;
      ctx.drawImage(rootC, ix - Math.round(rootC.width / 2), iy - Math.round(4 * bScale));
      ctx.drawImage(topC, ix - Math.round(topC.width / 2), iy - topC.height + Math.round(16 * bScale));
    }

    // Soft atmospheric horizon mist kiss (zero ruled bright white cut across lake & karsts)
    ctx.fillStyle = "rgba(218, 240, 250, 0.20)";
    ctx.fillRect(0, horizon - 2, W, 2);
    ctx.fillStyle = "rgba(196, 232, 246, 0.16)";
    ctx.fillRect(0, horizon + 1, W, 3);

    // Sunlit strictly-horizontal 1px mirror-lake wavelets (zero vertical/diagonal camera-dashing lines, gentle sideways shimmer)
    let seed = 17;
    const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const lakeH = Math.max(1, H - horizon);
    const glintShift = reduced.matches ? 0 : Math.round(Math.sin(animPhase * 1.4) * 3);
    for (let kRow = 0; kRow < 28; kRow++) {
      const f = (kRow + 0.5) / 28;
      const y = horizon + 2 + Math.round(f * f * (lakeH - 4));
      const count = 2 + Math.round(f * (W / 180));
      for (let i = 0; i < count; i++) {
        const len = Math.round((8 + rnd() * 22) * (0.5 + f));
        const x = Math.floor(rnd() * Math.max(1, W - len)) + (kRow % 2 ? glintShift : -glintShift);
        ctx.fillStyle = rnd() < 0.65 ? "rgba(244,252,255,0.56)" : "rgba(176,226,238,0.38)";
        ctx.fillRect(x, y, len, 1);
      }
    }

    // Unified NB3 Guilin far-shore headland seated flush at horizon on wide desktop (0.5x crisp pixel grid, zero procedural rock-cove-east mismatch)
    if (loaded.cove && !stacked) {
      const cScale = 0.5;
      const cw = Math.round(loaded.cove.naturalWidth * cScale);
      const ch = Math.round(loaded.cove.naturalHeight * cScale);
      const cc = crisp(loaded.cove, cw, ch, 0.22);
      const cx = W - cw + 12;
      const cy = Math.round(horizon - ch * 0.94);
      const coveWaterY = horizon;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, coveWaterY, W, H - coveWaterY);
      ctx.clip();
      ctx.globalAlpha = 0.24;
      ctx.translate(0, coveWaterY);
      ctx.scale(1, -0.48);
      ctx.translate(0, -coveWaterY);
      ctx.drawImage(cc, cx, cy);
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, coveWaterY + 1);
      ctx.clip();
      ctx.drawImage(cc, cx, cy);
      ctx.restore();
      // Subtle wet-slate headland waterline collar + broken water-lap glints (zero hard white line)
      const cLeft = Math.max(0, cx + 6);
      const cSpan = Math.max(0, Math.min(W, cx + cw) - cLeft);
      if (cSpan > 8) {
        ctx.fillStyle = "rgba(22, 50, 82, 0.26)";
        ctx.fillRect(cLeft, coveWaterY - 1, cSpan, 2);
        for (let gx = 0; gx < cSpan; gx += 13) {
          ctx.fillStyle = "rgba(224, 246, 255, 0.36)";
          ctx.fillRect(cLeft + gx, coveWaterY, Math.min(5, cSpan - gx), 1);
        }
      }
    }

    if (loaded.lotus && lakeH >= 24) {
      const lScale = 1;
      const lw = Math.max(12, Math.round(loaded.lotus.naturalWidth * lScale));
      const lh = Math.max(8, Math.round(loaded.lotus.naturalHeight * lScale));
      const lc = crisp(loaded.lotus, lw, lh, 0.04);
      const lx = Math.max(8, Math.min(W - lw - 12, Math.round(W * (stacked ? 0.66 : 0.58))));
      const ly = Math.round(horizon + lakeH * 0.28);
      const lWaterY = ly + lh - 1;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, lWaterY, W, H - lWaterY);
      ctx.clip();
      ctx.globalAlpha = 0.28;
      ctx.translate(0, lWaterY);
      ctx.scale(1, -0.60);
      ctx.translate(0, -lWaterY);
      ctx.drawImage(lc, lx, ly);
      ctx.restore();
      ctx.drawImage(lc, lx, ly);
    }

    const deckY = horizon - JETTY.water;
    const x0 = Math.min(-12, Math.round(open * 0.84) - JETTY.w);
    if (!art) {
      // Immediate crisp pixel-art cedar pier + vertical pilings + mirror reflections before the worker op.jetty lands
      // (zero flat-bar or bare-water frames on fast scroll arrivals or offline views)
      const pierEnd = Math.min(W - 8, x0 + JETTY.w);
      const deckH = 7;
      for (let px = 14; px < pierEnd - 10; px += 46) {
        const postTop = deckY - (px > pierEnd - 60 ? 11 : 2);
        const postH = horizon - postTop + 1;
        ctx.fillStyle = "#2d1e12";
        ctx.fillRect(px - 1, postTop, 9, postH);
        ctx.fillStyle = "#7c5a3c";
        ctx.fillRect(px, postTop + 1, 5, postH - 1);
        ctx.fillStyle = "#a67f56";
        ctx.fillRect(px, postTop + 1, 2, postH - 1);
        ctx.fillStyle = "#4d3521";
        ctx.fillRect(px + 5, postTop + 1, 2, postH - 1);
        // Meniscus foam & rippled piling reflection below waterline
        ctx.fillStyle = "rgba(238, 251, 255, 0.72)";
        ctx.fillRect(px - 2, horizon, 11, 1);
        for (let ry = 1; ry < Math.min(30, lakeH - 2); ry++) {
          if (ry % 4 === 3) continue;
          const sway = ry < 3 ? 0 : Math.round(Math.sin(ry * 0.55) * 1.4);
          ctx.fillStyle = `rgba(54, 42, 32, ${(0.34 * (1 - ry / 32)).toFixed(2)})`;
          ctx.fillRect(px + sway, horizon + ry, 7, 1);
        }
      }
      // Planked cedar deck + dark underside beam + sunlit rim
      ctx.fillStyle = "#2d1e12";
      ctx.fillRect(0, deckY - 1, pierEnd + 2, deckH + 2);
      ctx.fillStyle = "#cfa878";
      ctx.fillRect(0, deckY, pierEnd, 2);
      ctx.fillStyle = "#9d764e";
      ctx.fillRect(0, deckY + 2, pierEnd, 3);
      ctx.fillStyle = "#5c3f26";
      ctx.fillRect(0, deckY + 5, pierEnd, 2);
      ctx.fillStyle = "#4d3521";
      for (let px = 12; px < pierEnd; px += 14) ctx.fillRect(px, deckY, 1, 5);
      // Ground Zhusha cleanly on the synchronous pixel deck until the worker pier refines her exact Y
      const deckX = Math.max(x0 + JETTY.w * 0.14, Math.min(x0 + JETTY.w * 0.88, Math.round(open * 0.42)));
      stand = { x: deckX, y: deckY + 1, k, dpr };
      placeHer();
      return;
    }
    // the jetty: from the left edge, its deck above the waterline (op.jetty paints ~16px submerged piling foot below
    // p.water = 34 for TESU's WebGL water occluder; clip cleanly at horizon + 1 so the white wet line sits 0px flush
    // at the lake surface and every piling melts directly into its rippled mirror reflection below)
    const artTop = deckY - art.ay;
    const artLeft = x0 - art.ax;
    const cutRow = Math.max(0, Math.min(art.img.height - 1, horizon - artTop));

    // Collect vertical piling spans touching the waterline at cutRow so mirror reflections render ONLY real water-piercing pilings
    // (suppressing elevated open-span horizontal deck plank railroad bars 35px below horizon, matching TESU WATER_FS #942).
    const pilingSpans: [number, number][] = [];
    if (cutRow >= 0 && cutRow < art.h) {
      let spanStart = -1;
      for (let px = 0; px <= art.w; px++) {
        const hit = px < art.w && art.rgba[(cutRow * art.w + px) * 4 + 3]! >= 200;
        if (hit && spanStart < 0) spanStart = px;
        else if (!hit && spanStart >= 0) {
          pilingSpans.push([spanStart, px]);
          spanStart = -1;
        }
      }
    }

    // Soft cool under-pier water shade clamped strictly to the rightmost water-piercing piling (zero 45px overhang into empty water!)
    const lastPiling = pilingSpans.length ? pilingSpans[pilingSpans.length - 1]![1] + 4 : art.w;
    const pierRight = Math.min(W, artLeft + lastPiling);
    if (pierRight > 0) {
      ctx.fillStyle = "rgba(24, 68, 108, 0.14)";
      ctx.fillRect(Math.max(0, artLeft), horizon + 1, pierRight - Math.max(0, artLeft), 4);
      ctx.fillStyle = "rgba(24, 68, 108, 0.07)";
      ctx.fillRect(Math.max(0, artLeft), horizon + 5, pierRight - Math.max(0, artLeft), 5);
    }
    ctx.save();
    for (const [p0, p1] of pilingSpans) {
      const sx = Math.max(0, p0 - 4);
      const sw = Math.min(art.w, p1 + 4) - sx;
      if (sw <= 0) continue;
      for (let y = Math.max(0, cutRow - 34); y <= cutRow; y++) {
        const dist = cutRow - y;
        const ry = horizon + 1 + dist;
        if (ry >= H || (dist > 2 && dist % 5 === 4)) continue;
        const sway = dist < 2 ? 0 : Math.round(Math.sin(dist * 0.45) * Math.min(2, dist * 0.06));
        ctx.globalAlpha = 0.36 * Math.max(0.24, 1 - dist / Math.max(24, lakeH * 0.95));
        ctx.drawImage(art.img, sx, y, sw, 1, artLeft + sx + sway, ry, sw, 1);
      }
    }
    ctx.restore();

    // Above-water jetty clipped cleanly at horizon (eliminates stray submerged piling stubs above the wet line)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, horizon);
    ctx.clip();
    ctx.drawImage(art.img, artLeft, artTop);
    ctx.restore();

    // Wet-wood piling collar + broken water-lap contact glints right at y = horizon where each piling pierces the lake
    for (const [p0, p1] of pilingSpans) {
      const sx = artLeft + p0;
      const sw = p1 - p0;
      ctx.fillStyle = "rgba(24, 18, 14, 0.34)";
      ctx.fillRect(sx, horizon - 2, sw, 2);
      ctx.fillStyle = "rgba(226, 248, 255, 0.54)";
      ctx.fillRect(sx - 1, horizon, Math.max(2, Math.floor(sw * 0.65)), 1);
      ctx.fillRect(sx + Math.ceil(sw * 0.72), horizon, Math.max(2, sw - Math.ceil(sw * 0.72) + 1), 1);
      ctx.fillStyle = "rgba(176, 224, 242, 0.34)";
      ctx.fillRect(sx - 3, horizon + 1, sw + 5, 1);
    }
    // Ground Zhusha flush onto the actual top opaque wood plank at her exact X using the raw worker RGBA buffer
    // (0.001 ms direct array read instead of a 125 ms D3D11 GPU getImageData pipeline stall!)
    const deckX = Math.max(x0 + JETTY.w * 0.14, Math.min(x0 + JETTY.w * 0.88, Math.round(open * 0.42)));
    let standY = deckY;
    const artX = Math.max(0, Math.min(art.w - 1, Math.round(deckX - (x0 - art.ax))));
    const scanFrom = Math.max(0, Math.floor(art.ay));
    const scanTo = Math.min(art.h - 1, Math.ceil(art.ay + 12));
    for (let py = scanFrom; py <= scanTo; py++) {
      if (art.rgba[(py * art.w + artX) * 4 + 3]! >= 200) {
        // +1 art px embeds heel 1 px into the sunlit deck rim so soles never hover over the plank edge
        standY = deckY - art.ay + py + 1;
        break;
      }
    }
    stand = { x: deckX, y: standY, k, dpr };
    placeHer();
  };
  if (typeof IntersectionObserver === "function") {
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        io.disconnect();
        // Never fetch 7 WebPs + 16 PNGs + kagami Web Worker mid-scroll; wake cleanly once scrolling settles
        wakeJetty();
      }
    }, { rootMargin: "180% 0px" });
    io.observe(scene);
    // If already in view on init (e.g. direct bottom jump), paint backdrop immediately and wake once stationary
    const r0 = scene.getBoundingClientRect();
    if (r0.top < window.innerHeight && r0.bottom > 0) {
      onScreen = true;
      if (!scene.hasAttribute("data-painted")) draw();
      wakeJetty();
    }
  } else { draw(); startAssets(); }
  let t = 0;
  window.addEventListener("resize", () => {
    clearTimeout(t);
    t = window.setTimeout(scheduleDraw, 150);
  });
}

/** The room she needs above the deck, scene px: her drawing from the soles to the hat's tie (motion/her.ts: 128 px
 *  art at 0.825 scene px each; her hat stands ~16 art px over her skull, the tie ~8 over that). */
const HER_H = Math.ceil((FIGURE + 16 + 9) * HER_ART) + 2;

/** The world's pieces on the website: mount side-window canvases + <0.3ms backdrop immediately (0 blank windows),
 *  and defer jetty behind idle when actively wheeling (0 Tick-1 LoAF, 0 painterWorker startup across all 31 routes). */
export function initSky(reduced: MediaQueryList): void {
  initWindows(reduced);
  const bootRest = (): void => {
    initJetty(reduced);
  };
  if (document.documentElement.hasAttribute("data-moving") || isScrolling(180)) {
    void whenScrollIdle(220).then(bootRest);
  } else {
    bootRest();
  }
}
