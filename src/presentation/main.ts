import gsap from "gsap";
import {
  DEMO_STOPS,
  GAME_REFS,
  HARVARD_REFS_COL1,
  HARVARD_REFS_COL2,
  SCENE_PASSES,
  SLIDES_META,
  STORY_STEPS,
  STUDIO_ROLES,
} from "./data.ts";

const TOTAL = SLIDES_META.length;
const SPECTRUM = ["#c9304f", "#b45309", "#0b7258", "#12549c"] as const;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const stageEl = document.getElementById("slide-stage") as HTMLElement;
const wipeEl = document.getElementById("ink-wipe") as HTMLDivElement;
const hudBlocksEl = document.getElementById("hud-blocks") as HTMLDivElement;
const countBtn = document.getElementById("btn-grid") as HTMLButtonElement;
const prevBtn = document.getElementById("btn-prev") as HTMLButtonElement;
const nextBtn = document.getElementById("btn-next") as HTMLButtonElement;
const notesBtn = document.getElementById("btn-notes") as HTMLButtonElement;
const fsBtn = document.getElementById("btn-fs") as HTMLButtonElement;

const notesDrawerEl = document.getElementById("notes-drawer") as HTMLElement;
const notesTimingEl = document.getElementById("notes-timing") as HTMLSpanElement;
const notesListEl = document.getElementById("notes-list") as HTMLUListElement;
const notesCloseBtn = document.getElementById("notes-close") as HTMLButtonElement;
const timerClockEl = document.getElementById("timer-clock") as HTMLSpanElement;
const timerToggleBtn = document.getElementById("timer-toggle") as HTMLButtonElement;
const timerResetBtn = document.getElementById("timer-reset") as HTMLButtonElement;

const gridEl = document.getElementById("grid-overlay") as HTMLDivElement;
const gridCardsEl = document.getElementById("grid-cards") as HTMLDivElement;
const gridCloseBtn = document.getElementById("grid-close") as HTMLButtonElement;

let currentSlide = 1;
let isAnimating = false;
let pivotSplit = 50;
let activeDemoIdx = 3; // Default preview: Hoai Pho lantern lagoon

let timerRunning = false;
let timerSeconds = 0;
let timerHandle: number | null = null;

function esc(str: string): string {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function headerHtml(num: string, title: string): string {
  return `
    <header class="sh-center" data-anim>
      <div class="sh-top">
        <span class="sh-num" aria-hidden="true">${num}</span>
        <h1 class="sh-title">${esc(title)}</h1>
      </div>
      <div class="sh-bar" aria-hidden="true">
        <i class="sh-bar__a"></i>
        <i class="sh-bar__b"></i>
        <i class="sh-bar__c"></i>
        <i class="sh-bar__d"></i>
      </div>
    </header>
  `;
}

// ---------------------------------------------------------------------------
// 11 Light-Theme Centered Visual-Breakdown Slides (Zero Hidden Popups/Tabs!)
// ---------------------------------------------------------------------------
function renderSlideHtml(idx: number): string {
  switch (idx) {
    case 1:
      return `
        <section class="slide slide--cover">
          <div class="s1-stage" data-anim>
            <img class="s1-hero-img px-art" src="/presentation/shots/01_landing_ofuda.png" alt="Tesu live landing vista over Kagami Lake, Gate Road, and Ink Palace" />
          </div>

          <div class="s1-colophon" data-anim>
            <div class="s1-colophon__text">
              <div class="s1-brand">dex.place - Tesu</div>
              <div class="s1-meta-line">
                <span>GDEV60001 Mid-Point Review</span>
                <span>|</span>
                <span>BA (Hons) Games Art</span>
                <span>|</span>
                <strong>HAN30065224</strong>
                <span>|</span>
                <span>15 Dec 2026</span>
              </div>
            </div>
            <div class="s1-hanko-wrap" data-hanko-drop>
              <img class="s1-hanko px-art" src="/presentation/kit/hanko_seal_han30065224.png" alt="Hanko stamp HAN30065224" />
            </div>
          </div>
        </section>
      `;

    case 2:
      return `
        <section class="slide slide--white">
          ${headerHtml("02", "Why Make a Game Out of a Portfolio?")}
          <div class="slide-inner">
            <div class="s2-hero-wrap" data-anim>
              <div class="px-frame s2-frame">
                <img class="crop-clean px-art" src="/presentation/shots/02_kagami_reflections.png" alt="Kagami Lake real-time rippled water reflections" />
              </div>
            </div>
            <div class="s2-lead" data-anim>
              <p class="s2-hook">
                People judge a site in <span class="s2-50ms">50 MS</span> (Lindgaard et al., 2006). Most portfolios lose while the spinner is still spinning.
              </p>
              <p class="s2-follow">
                <strong>So the top of dex.place IS a playable pixel world</strong> (Simon, 2019). Scroll down if you just want the resume.
              </p>
            </div>
          </div>
        </section>
      `;

    case 3:
      return `
        <section class="slide slide--washi">
          ${headerHtml("03", "What Inspired the Look & Feel")}
          <div class="slide-inner">
            <div class="s3-mood-top">
              ${GAME_REFS.slice(0, 3)
                .map(
                  (g) => `
                    <article class="mood-card" style="--pcol:${g.accent}" data-anim>
                      <div class="mood-card__img">
                        <img src="${g.img}" alt="${esc(g.title)} visual reference" />
                      </div>
                      <div class="mood-card__body">
                        <div class="mood-card__head">
                          <h2 class="mood-card__h">${esc(g.title)}</h2>
                          <span class="mood-card__cite">${esc(g.cite)}</span>
                        </div>
                        <p class="mood-card__p">${esc(g.takeaway)}</p>
                      </div>
                    </article>
                  `,
                )
                .join("")}
            </div>
            <div class="s3-mood-bot">
              ${GAME_REFS.slice(3)
                .map(
                  (g) => `
                    <article class="mood-card" style="--pcol:${g.accent}" data-anim>
                      <div class="mood-card__img">
                        <img src="${g.img}" alt="${esc(g.title)} visual reference" />
                      </div>
                      <div class="mood-card__body">
                        <div class="mood-card__head">
                          <h2 class="mood-card__h">${esc(g.title)}</h2>
                          <span class="mood-card__cite">${esc(g.cite)}</span>
                        </div>
                        <p class="mood-card__p">${esc(g.takeaway)}</p>
                      </div>
                    </article>
                  `,
                )
                .join("")}
            </div>
          </div>
        </section>
      `;

    case 4:
      return `
        <section class="slide slide--white">
          ${headerHtml("04", "Scene Built Layer by Layer")}
          <div class="slide-inner">
            <div class="s4-passes">
              ${SCENE_PASSES.map(
                (p, i) => `
                  <article class="pass-card" style="--pcol:${p.accent}" data-anim>
                    <div class="pass-card__img">
                      <img class="${i === 2 ? "" : "px-art"}" src="${p.img}" alt="${esc(p.title)}" />
                    </div>
                    <div class="pass-card__foot">
                      <span class="pass-card__step">${esc(p.step)}</span>
                      <strong class="pass-card__title">${esc(p.title)}</strong>
                      <span class="pass-card__note">${esc(p.note)}</span>
                    </div>
                  </article>
                `,
              ).join("")}
            </div>
            <div class="s10-foot-note" data-anim>
              Live 60 FPS WebGL2 layer stack captured directly from src/tesu/ (Khronos Group, 2020; 2026)
            </div>
          </div>
        </section>
      `;

    case 5:
      return `
        <section class="slide slide--washi">
          ${headerHtml("05", "Water Reflections Under a Microscope")}
          <div class="slide-inner">
            <div class="px-frame s4-pano" data-anim>
              <img class="px-art" src="/presentation/shots/02_kagami_reflections.png" alt="Full Kagami Lake water reflection sweep" />
              <div class="loupe-box loupe-box--left"><span class="loupe-tag">ZOOM A: KAGAMI RIPPLES</span></div>
            </div>

            <div class="s4-zooms">
              <div class="zoom-card" data-anim>
                <div class="zoom-card__img">
                  <img class="px-art" src="/presentation/zooms/zoom_water_reflection.png" alt="Macro zoom of Kagami 3-octave rippled water reflection" />
                </div>
                <div class="zoom-card__foot">
                  <span class="zoom-card__title">Kagami Mirror Lake</span>
                  <div class="zoom-card__tags">
                    <span class="zoom-pill">3-slice pixel ripples</span>
                    <span class="zoom-pill">Waterline foam</span>
                  </div>
                </div>
              </div>

              <div class="zoom-card" data-anim>
                <div class="zoom-card__img">
                  <img class="px-art" src="/presentation/zooms/zoom_water_lanterns.png" alt="Macro zoom of Hoài Phố glowing lantern water reflections" />
                </div>
                <div class="zoom-card__foot">
                  <span class="zoom-card__title">Hoài Phố Wet Lagoon</span>
                  <div class="zoom-card__tags">
                    <span class="zoom-pill">Warm lantern streaks</span>
                    <span class="zoom-pill">Live reflected bridge</span>
                  </div>
                </div>
              </div>
            </div>

            <p class="s5-bottom-wit" data-anim>
              Fake reflections look cheap. Real raytracing melts laptops.
              <strong>Three sliced pixel ripples fool your brain at 60 FPS.</strong>
              <span class="s4-cite">(Akenine-Möller et al., 2018)</span>
            </p>
          </div>
        </section>
      `;

    case 6:
      return `
        <section class="slide slide--white">
          ${headerHtml("06", "Throwing Away My Old Prototype")}
          <div class="slide-inner">
            <div class="pivot-stage" id="pivot-stage" style="--split:${pivotSplit}%" data-anim>
              <img class="pivot-img px-art" src="/presentation/shots/09_legacy_rosace_world.png" alt="Legacy Rosace September prototype" />
              <img class="pivot-img pivot-after px-art" id="pivot-after" src="/presentation/shots/02_kagami_reflections.png" alt="Production Tesu continuous world" />
              <div class="pivot-beam" id="pivot-beam"></div>
              <div class="pivot-handle" id="pivot-handle">◀ DRAG ▶</div>
              <div class="pivot-label pivot-label--left">SEP: OLD ROSACE (/world/)</div>
              <div class="pivot-label pivot-label--right">OCT 12: TESU (/tesu/)</div>
            </div>

            <div class="s6-compare" data-anim>
              <div class="s6-note" style="--ncol:#c9304f">
                <div class="s6-note__k">OLD PLAN (SEP)</div>
                <p class="s6-note__p">21 separate rooms baked out of Blender (Vasseur, 2018). Every tiny tweak meant re-baking for an hour, and the old MMD head stayed out of A3.</p>
              </div>
              <div class="s6-note" style="--ncol:#0b7258">
                <div class="s6-note__k">NEW PLAN (OCT 12)</div>
                <p class="s6-note__p">One continuous pixel world, locked palette, zero room cuts. I chose sanity. (Old /world/ is still live if you want proof.)</p>
              </div>
            </div>
          </div>
        </section>
      `;

    case 7:
      return `
        <section class="slide slide--washi">
          ${headerHtml("07", "Sprites, Hitboxes, Bosses & Original Art")}
          <div class="slide-inner">
            <div class="s7-trio">
              <article class="trio-card" data-anim>
                <div class="trio-card__img">
                  <img src="/presentation/breakdowns/char_p1_hitbox_frames.png" alt="Zhusha melee anticipation, smear, and impact hitbox breakdown" />
                </div>
                <div class="trio-card__body">
                  <span class="trio-card__tag" style="--tcol:#12549c">ANTICIPATION -> SMEAR -> HITBOX</span>
                  <h2 class="trio-card__h">Combat Feel &amp; Bounds</h2>
                  <p class="trio-card__p">Crisp pixel slash smears, tight hitboxes, and freeze frames so every swing hits heavy.</p>
                  <span class="trio-card__cite">Swink (2009); Nijman (2013)</span>
                </div>
              </article>

              <article class="trio-card trio-card--featured" data-anim>
                <div class="trio-card__img">
                  <img src="/presentation/breakdowns/char_p3_boss_ring_bounds.png" alt="Round 68 Imperial Guardian Lion Boss with hurtbox and 10-pip pixel HP bar" />
                </div>
                <div class="trio-card__body">
                  <span class="trio-card__tag" style="--tcol:#c9304f">ROUND 68 BOSS + HURTBOX</span>
                  <h2 class="trio-card__h">Imperial Guardian Lion</h2>
                  <p class="trio-card__p">Why click a boring download button when you can jump a lion for it? Zero-loss bout unlocks files.</p>
                  <span class="trio-card__cite">10-pip pixel HP bar &amp; ring bounds</span>
                </div>
              </article>

              <article class="trio-card" data-anim>
                <div class="trio-card__img">
                  <img class="crop-clean px-art" src="/presentation/shots/10_hall_long_gallery.png" alt="Hall of Works 2F Long Gallery original paintings" />
                </div>
                <div class="trio-card__body">
                  <span class="trio-card__tag" style="--tcol:#0b7258">100% NON-AI PAINTINGS</span>
                  <h2 class="trio-card__h">Hall 2F Long Gallery</h2>
                  <p class="trio-card__p">Eight of my own original paintings hung upstairs so visitors literally walk through the gallery.</p>
                  <span class="trio-card__cite">9 original /gallery/ works (8 hung in-world)</span>
                </div>
              </article>
            </div>
          </div>
        </section>
      `;

    case 8: {
      const cur = DEMO_STOPS[activeDemoIdx] ?? DEMO_STOPS[3]!;
      return `
        <section class="slide slide--white">
          ${headerHtml("08", "Live Demo (3 Minutes)")}
          <div class="slide-inner">
            <div class="px-frame s8-hero" data-anim>
              <img id="s8-preview-img" class="crop-clean px-art" src="${cur.previewImg}" alt="${esc(cur.label)}" />
            </div>
            <div class="s8-cap-live" id="s8-preview-cap" data-anim>${esc(cur.caption)}</div>
            <div class="s8-routes" data-anim>
              ${DEMO_STOPS.map(
                (st, i) => `
                  <a class="demo-btn${i === activeDemoIdx ? " is-active" : ""}" href="${st.href}" target="_blank" rel="noopener" data-demo-idx="${i}">
                    <span class="demo-btn__num">${st.num} / LAUNCH ↗</span>
                    <span class="demo-btn__lbl">${esc(st.label)}</span>
                  </a>
                `,
              ).join("")}
            </div>
            <div class="s8-controls" data-anim>
              <span><kbd>WASD</kbd>Move</span>
              <span><kbd>Space</kbd>Jump</span>
              <span><kbd>J</kbd>Attack</span>
              <span><kbd>K</kbd>Dash</span>
              <span><kbd>Q / E</kbd>Skills</span>
              <span><kbd>F</kbd>Interact</span>
            </div>
          </div>
        </section>
      `;
    }

    case 9:
      return `
        <section class="slide slide--washi">
          ${headerHtml("09", "Where This Fits")}
          <div class="slide-inner">
            <div class="s9-roles">
              ${STUDIO_ROLES.map(
                (r) => `
                  <article class="role-card" style="--rcol:${r.accent}" data-anim>
                    <div class="role-card__studio">${esc(r.studio)}</div>
                    <div class="role-card__title">${esc(r.role)}</div>
                    <p class="role-card__skill">${esc(r.skill)}</p>
                  </article>
                `,
              ).join("")}
            </div>

            <div class="s9-honest" data-anim>
              <div class="honest-band" style="--hcol:#0b7258">
                <div class="honest-band__k">METHOD &amp; ETHICS (ZERO HUMAN TESTERS)</div>
                <p class="honest-band__p">
                  Built via Research through Design: every visual call is judged live inside the browser (Zimmerman, Forlizzi &amp; Evenson, 2007). Zero user surveys, zero web tracking, Ethics Disclaimer compliant.
                </p>
              </div>
              <div class="honest-band" style="--hcol:#b45309">
                <div class="honest-band__k">HONEST TOOLING &amp; BUV 2026 AI DISCLOSURE</div>
                <p class="honest-band__p">
                  All shaders, water ripples, parallax, VFX, pixel rules &amp; 9 gallery paintings are student-authored; AI-assisted base plates and pose takes are transparently disclosed and swappable (British University Vietnam, 2026; Perkins et al., 2024).
                </p>
              </div>
            </div>
          </div>
        </section>
      `;

    case 10:
      return `
        <section class="slide slide--white">
          ${headerHtml("10", "Honest Progress & Semester 2 Plan")}
          <div class="slide-inner">
            <div class="s10-story">
              ${STORY_STEPS.map(
                (st) => `
                  <article class="story-card" style="--scol:${st.accent}" data-anim>
                    <span class="story-card__mo">${esc(st.month)}</span>
                    <h2 class="story-card__h">${esc(st.title)}</h2>
                    <p class="story-card__p">${esc(st.detail)}</p>
                  </article>
                `,
              ).join("")}
            </div>

            <div class="s10-section-lbl" data-anim>SEMESTER 2</div>
            <div class="s10-spring" data-anim>
              <div class="spring-step">
                <span class="spring-step__k">01 / ART COMPLETION</span>
                <h3 class="spring-step__h">Finish Boss &amp; Final Zones</h3>
                <p class="spring-step__p">Complete Champion Dragon animations (28/29 to 29/29 cast) plus Palace roof and Hall lighting polish.</p>
              </div>
              <div class="spring-step">
                <span class="spring-step__k">02 / OFFLINE A3 PACKAGE</span>
                <h3 class="spring-step__h">Standalone Runnable Zip</h3>
                <p class="spring-step__p">Freeze a self-contained offline build (HAN30065224_arte.7z) with cross-device browser check in April.</p>
              </div>
              <div class="spring-step">
                <span class="spring-step__k">03 / A2 ART BOOK</span>
                <h3 class="spring-step__h">2,500-Word Making-Of</h3>
                <p class="spring-step__p">Illustrated monograph breaking down the water, pixel-lock, depth haze, and pivot decisions.</p>
              </div>
            </div>

            <div class="s10-foot-note" data-anim>
              Full 4-sheet Gantt schedule &amp; 38-asset Kanban tracker live inside the submission zip.
            </div>
          </div>
        </section>
      `;

    case 11:
    default:
      return `
        <section class="slide slide--washi">
          ${headerHtml("11", "References & Q&A")}
          <div class="slide-inner">
            <div class="s11-refs" data-anim>
              <div class="ref-col">
                ${HARVARD_REFS_COL1.map(
                  (r) => `<p class="ref-item"><span class="ref-item__lead">${esc(r.lead)}</span> ${esc(r.rest)}</p>`,
                ).join("")}
              </div>
              <div class="ref-col">
                ${HARVARD_REFS_COL2.map(
                  (r) => `<p class="ref-item"><span class="ref-item__lead">${esc(r.lead)}</span> ${esc(r.rest)}</p>`,
                ).join("")}
              </div>
            </div>

            <div class="s11-qa-bar" data-anim>
              <div class="s11-qa-left">
                <span class="s11-qa-brand">dex.place - Tesu</span>
                <span class="s11-qa-sep">|</span>
                <span class="s11-qa-id">HAN30065224</span>
                <span class="s11-qa-sep">|</span>
                <span class="s11-qa-q">Questions?</span>
              </div>
              <div class="s11-qa-right">
                <a class="s11-qa-url" href="https://dex.place" target="_blank" rel="noopener">https://dex.place ↗</a>
                <div class="s11-hanko-wrap" data-hanko-drop>
                  <img class="s11-hanko px-art" src="/presentation/kit/hanko_seal_han30065224.png" alt="Hanko stamp HAN30065224" />
                </div>
              </div>
            </div>
          </div>
        </section>
      `;
  }
}

// ---------------------------------------------------------------------------
// Per-Slide Interactivity (S6 Before/After Wipe + S8 Live Hover Preview)
// ---------------------------------------------------------------------------
function bindSlideInteractions(idx: number): void {
  if (idx === 6) {
    const stage = document.getElementById("pivot-stage");
    if (!stage) return;
    let dragging = false;

    const setSplit = (clientX: number) => {
      const rect = stage.getBoundingClientRect();
      const pct = Math.max(8, Math.min(92, ((clientX - rect.left) / rect.width) * 100));
      pivotSplit = Math.round(pct);
      stage.style.setProperty("--split", `${pivotSplit}%`);
    };

    stage.addEventListener("pointerdown", (e) => {
      dragging = true;
      stage.setPointerCapture(e.pointerId);
      setSplit(e.clientX);
    });
    stage.addEventListener("pointermove", (e) => {
      if (dragging) setSplit(e.clientX);
    });
    stage.addEventListener("pointerup", () => {
      dragging = false;
    });
    stage.addEventListener("pointercancel", () => {
      dragging = false;
    });
  }

  if (idx === 8) {
    const imgEl = document.getElementById("s8-preview-img") as HTMLImageElement | null;
    const capEl = document.getElementById("s8-preview-cap");
    const btns = stageEl.querySelectorAll<HTMLAnchorElement>("[data-demo-idx]");
    btns.forEach((btn) => {
      const i = Number(btn.dataset.demoIdx);
      const activate = () => {
        const stop = DEMO_STOPS[i];
        if (!stop) return;
        activeDemoIdx = i;
        btns.forEach((b) => b.classList.toggle("is-active", Number(b.dataset.demoIdx) === i));
        if (imgEl) imgEl.src = stop.previewImg;
        if (capEl) capEl.textContent = stop.caption;
      };
      btn.addEventListener("mouseenter", activate);
      btn.addEventListener("focus", activate);
    });
  }
}

// ---------------------------------------------------------------------------
// Navigation, Crisp GSAP Motion & Presenter Utilities (N / G / F)
// ---------------------------------------------------------------------------
function renderHudBlocks(idx: number): void {
  hudBlocksEl.innerHTML = Array.from({ length: TOTAL }, (_, i) => {
    const n = i + 1;
    const cls = n === idx ? "hud-blk is-cur" : n < idx ? "hud-blk is-done" : "hud-blk";
    const col = SPECTRUM[i % SPECTRUM.length];
    return `<button type="button" class="${cls}" style="--bcol:${col}" data-hud-slide="${n}" title="Slide ${n}" aria-label="Go to slide ${n}"></button>`;
  }).join("");
  hudBlocksEl.querySelectorAll<HTMLButtonElement>("[data-hud-slide]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = Number(btn.dataset.hudSlide);
      void goToSlide(target);
    });
  });
}

function updateNotes(idx: number): void {
  const meta = SLIDES_META[idx - 1];
  if (!meta) return;
  notesTimingEl.textContent = `${String(idx).padStart(2, "0")} / ${TOTAL}  |  ${meta.timing}`;
  notesListEl.innerHTML = meta.notes.map((n) => `<li>${esc(n)}</li>`).join("");
}

function updateGrid(): void {
  gridCardsEl.innerHTML = SLIDES_META.map(
    (m) => `
      <button class="grid-card${m.index === currentSlide ? " is-current" : ""}" type="button" data-jump-slide="${m.index}">
        <div class="grid-card__num">${String(m.index).padStart(2, "0")}</div>
        <div class="grid-card__title">${esc(m.shortTitle)}</div>
        <div class="grid-card__time">${esc(m.timing)}</div>
      </button>
    `,
  ).join("");
  gridCardsEl.querySelectorAll<HTMLButtonElement>("[data-jump-slide]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = Number(btn.dataset.jumpSlide);
      gridEl.hidden = true;
      void goToSlide(target);
    });
  });
}

function animateEntrance(instant: boolean): void {
  const items = Array.from(stageEl.querySelectorAll<HTMLElement>("[data-anim]"));
  const wordmark = stageEl.querySelector<HTMLElement>("[data-wordmark]");
  const fgLayers = Array.from(stageEl.querySelectorAll<HTMLElement>("[data-fg-layer]"));
  const hankos = Array.from(stageEl.querySelectorAll<HTMLElement>("[data-hanko-drop]"));

  const allTargets: HTMLElement[] = [
    ...items,
    ...(wordmark ? [wordmark] : []),
    ...fgLayers,
    ...hankos,
  ];

  if (instant || reducedMotion.matches) {
    if (allTargets.length) {
      gsap.set(allTargets, { clearProps: "all", opacity: 1 });
    }
    return;
  }

  if (items.length) {
    gsap.fromTo(
      items,
      { y: 16, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.34, stagger: 0.055, ease: "power2.out", clearProps: "transform" },
    );
  }

  if (wordmark) {
    gsap.fromTo(
      wordmark,
      { scale: 0.94, opacity: 0 },
      { scale: 1, opacity: 1, duration: 0.42, delay: 0.08, ease: "power2.out" },
    );
  }

  if (fgLayers.length) {
    gsap.fromTo(
      fgLayers,
      { y: 24, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.44, delay: 0.16, stagger: 0.06, ease: "power2.out" },
    );
  }

  if (hankos.length) {
    gsap.fromTo(
      hankos,
      { scale: 1.24, opacity: 0 },
      { scale: 1, opacity: 1, duration: 0.32, delay: 0.24, ease: "back.out(1.7)" },
    );
  }
}

async function goToSlide(
  target: number,
  instant = false,
  historyMode: "push" | "replace" | "none" = "push",
): Promise<void> {
  const clamped = Math.max(1, Math.min(TOTAL, target));
  if (!instant && clamped === currentSlide && stageEl.childElementCount > 0) return;
  if (isAnimating && !instant) return;

  const commit = () => {
    currentSlide = clamped;
    stageEl.innerHTML = renderSlideHtml(currentSlide);
    countBtn.textContent = `${String(currentSlide).padStart(2, "0")} / ${TOTAL}`;
    prevBtn.disabled = currentSlide <= 1;
    nextBtn.disabled = currentSlide >= TOTAL;
    renderHudBlocks(currentSlide);
    updateNotes(currentSlide);
    bindSlideInteractions(currentSlide);
    if (historyMode !== "none") {
      const url = new URL(window.location.href);
      url.searchParams.set("slide", String(currentSlide));
      if (historyMode === "push") {
        window.history.pushState({ slide: currentSlide }, "", url.toString());
      } else {
        window.history.replaceState({ slide: currentSlide }, "", url.toString());
      }
    }
    animateEntrance(instant);
  };

  if (instant || reducedMotion.matches) {
    gsap.killTweensOf(wipeEl);
    gsap.set(wipeEl, { x: "-104%" });
    isAnimating = false;
    commit();
    return;
  }

  isAnimating = true;
  try {
    gsap.killTweensOf(wipeEl);
    gsap.set(wipeEl, { x: "-104%" });
    await gsap.to(wipeEl, { x: "0%", duration: 0.13, ease: "power2.in" });
    commit();
    await gsap.to(wipeEl, { x: "104%", duration: 0.17, ease: "power2.out" });
  } catch {
    if (currentSlide !== clamped) commit();
  } finally {
    gsap.set(wipeEl, { x: "-104%" });
    isAnimating = false;
  }
}

// ---------- Timer ----------
function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function toggleTimer(): void {
  if (timerRunning) {
    timerRunning = false;
    if (timerHandle !== null) window.clearInterval(timerHandle);
    timerHandle = null;
    timerToggleBtn.textContent = "START";
  } else {
    timerRunning = true;
    timerToggleBtn.textContent = "PAUSE";
    timerHandle = window.setInterval(() => {
      timerSeconds += 1;
      timerClockEl.textContent = formatTime(timerSeconds);
    }, 1000);
  }
}

// ---------- Global Controls & Keyboard Parity ----------
prevBtn.addEventListener("click", () => void goToSlide(currentSlide - 1));
nextBtn.addEventListener("click", () => void goToSlide(currentSlide + 1));
notesBtn.addEventListener("click", () => {
  notesDrawerEl.hidden = !notesDrawerEl.hidden;
});
notesCloseBtn.addEventListener("click", () => {
  notesDrawerEl.hidden = true;
});
timerToggleBtn.addEventListener("click", toggleTimer);
timerResetBtn.addEventListener("click", () => {
  timerSeconds = 0;
  timerClockEl.textContent = "00:00";
});
countBtn.addEventListener("click", () => {
  updateGrid();
  gridEl.hidden = !gridEl.hidden;
});
gridCloseBtn.addEventListener("click", () => {
  gridEl.hidden = true;
});
fsBtn.addEventListener("click", () => {
  if (!document.fullscreenElement) {
    void document.documentElement.requestFullscreen?.();
  } else {
    void document.exitFullscreen?.();
  }
});

window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key;

  if (k === "Escape") {
    gridEl.hidden = true;
    notesDrawerEl.hidden = true;
    return;
  }
  if (!gridEl.hidden) return;

  if (k === "ArrowRight" || k === " " || k === "PageDown") {
    e.preventDefault();
    void goToSlide(currentSlide + 1);
  } else if (k === "ArrowLeft" || k === "PageUp") {
    e.preventDefault();
    void goToSlide(currentSlide - 1);
  } else if (k === "Home") {
    e.preventDefault();
    void goToSlide(1);
  } else if (k === "End") {
    e.preventDefault();
    void goToSlide(TOTAL);
  } else if (k === "n" || k === "N") {
    notesDrawerEl.hidden = !notesDrawerEl.hidden;
  } else if (k === "g" || k === "G") {
    updateGrid();
    gridEl.hidden = !gridEl.hidden;
  } else if (k === "f" || k === "F") {
    fsBtn.click();
  } else if (currentSlide === 6 && (k === "[" || k === "]")) {
    pivotSplit = Math.max(8, Math.min(92, pivotSplit + (k === "]" ? 10 : -10)));
    const st = document.getElementById("pivot-stage");
    if (st) st.style.setProperty("--split", `${pivotSplit}%`);
  } else if (currentSlide === 8 && /^[1-5]$/.test(k)) {
    const idx = Number(k) - 1;
    const btn = stageEl.querySelector<HTMLAnchorElement>(`[data-demo-idx="${idx}"]`);
    btn?.dispatchEvent(new Event("mouseenter"));
  }
});

window.addEventListener("popstate", () => {
  const p = new URLSearchParams(window.location.search);
  const s = Number(p.get("slide") ?? "1");
  const safe = Number.isFinite(s) ? Math.max(1, Math.min(TOTAL, s)) : 1;
  void goToSlide(safe, true, "none");
});

// ---------- Boot ----------
const params = new URLSearchParams(window.location.search);
const startSlide = Number(params.get("slide") ?? "1");
const safeStart = Number.isFinite(startSlide) ? Math.max(1, Math.min(TOTAL, startSlide)) : 1;
void goToSlide(safeStart, true, "replace");
