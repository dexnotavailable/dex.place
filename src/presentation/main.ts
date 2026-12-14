import gsap from "gsap";
import {
  DEMO_STOPS,
  HARVARD_REFS_COL1,
  HARVARD_REFS_COL2,
  PARALLAX_PLANES,
  ROLES,
  SHOWCASE_TABS,
  SLIDES_META,
  type RoleItem,
} from "./data.ts";

const TOTAL = SLIDES_META.length;
const SPECTRUM = ["#ffb000", "#10b981", "#1c9bef", "#ff3d7f", "#6366f1"] as const;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const appEl = document.getElementById("deck-app") as HTMLDivElement;
const stageEl = document.getElementById("slide-stage") as HTMLElement;
const wipeEl = document.getElementById("ink-wipe") as HTMLDivElement;
const hudBlocksEl = document.getElementById("hud-blocks") as HTMLDivElement;
const countBtn = document.getElementById("btn-grid") as HTMLButtonElement;
const prevBtn = document.getElementById("btn-prev") as HTMLButtonElement;
const nextBtn = document.getElementById("btn-next") as HTMLButtonElement;
const notesBtn = document.getElementById("btn-notes") as HTMLButtonElement;
const fsBtn = document.getElementById("btn-fs") as HTMLButtonElement;

const modalEl = document.getElementById("px-modal") as HTMLDivElement;
const modalPanelEl = document.getElementById("px-modal-panel") as HTMLDivElement;
const modalKickerEl = document.getElementById("px-modal-kicker") as HTMLSpanElement;
const modalTitleEl = document.getElementById("px-modal-title") as HTMLHeadingElement;
const modalBodyEl = document.getElementById("px-modal-body") as HTMLDivElement;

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
let selectedRoleIdx = 0;
let pivotSplit = 50;
let activePlaneIdx = 4;
let activeTabId = SHOWCASE_TABS[0]?.id ?? "bout";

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

function accentColor(a: RoleItem["accent"]): string {
  switch (a) {
    case "jade": return "#5ab2a7";
    case "scarlet": return "#c9304f";
    case "gold": return "#f3bd41";
    case "lagoon": return "#1c9bef";
  }
}

/* Native dex.place header: bare hairline + optional subtle mono suffix ONLY where earned */
function headerHtml(num: string, title: string, meta?: string): string {
  return `
    <header class="sh-row" data-anim>
      <div class="sh-left">
        <span class="sh-num" aria-hidden="true">${num}</span>
        <div class="sh-title-wrap">
          <h1 class="sh-title">${esc(title)}</h1>
          <div class="sh-bar" aria-hidden="true">
            <i class="sh-bar__main"></i>
            <i class="sh-bar__p1"></i>
            <i class="sh-bar__p2"></i>
            <i class="sh-bar__p3"></i>
          </div>
        </div>
      </div>
      ${meta ? `<i class="sh-rule" aria-hidden="true"></i><span class="sh-meta">${esc(meta)}</span>` : ""}
    </header>
  `;
}

function rolePreviewHtml(idx: number): string {
  const r = ROLES[idx] ?? ROLES[0]!;
  return `
    <div>
      <div class="s3-preview__k">LIVE MATCH PREVIEW / ${r.num}</div>
      <h2 class="s3-preview__h">${esc(r.studio)}</h2>
      <div class="s3-preview__sub">${esc(r.role)}</div>
    </div>
    <div class="s3-preview__block">
      <div class="s3-preview__lbl">KEY REQUIREMENT</div>
      <p class="s3-preview__txt">${esc(r.topQuote)}</p>
    </div>
    <div class="s3-preview__block s3-preview__block--proof">
      <div class="s3-preview__lbl">TESU PROOF</div>
      <p class="s3-preview__txt">${esc(r.topProof)}</p>
    </div>
    <div class="s3-preview__foot">
      <div class="s3-preview__actions">
        <button class="px-btn px-btn--scarlet" type="button" data-open-role-full="${idx}">FULL ROLE SCROLL (P) ▸</button>
        <span class="s3-preview__hint">KEYS 1-4 PREVIEW / CLICK FOR VERBATIM URL</span>
      </div>
      <img class="s3-preview__sprite px-sprite" src="/presentation/kit/zhusha_idle.png" alt="Zhusha sprite" />
    </div>
  `;
}

/* Crisp native stepped pixel SVG elevation map of all 12 Tesu zones */
function elevationMapSvg(): string {
  return `
    <svg class="s7-svg" viewBox="0 0 1200 220" shape-rendering="crispEdges" role="img" aria-label="12-Zone Continuous World Elevation Map">
      <rect x="0" y="0" width="1200" height="220" fill="#0d0e15"/>
      <!-- Subtle horizontal pixel guide lines -->
      <line x1="20" y1="60" x2="1180" y2="60" stroke="#1e2030" stroke-width="1"/>
      <line x1="20" y1="120" x2="1180" y2="120" stroke="#1e2030" stroke-width="1"/>
      <line x1="20" y1="175" x2="1180" y2="175" stroke="#1e2030" stroke-width="1"/>

      <!-- Water bands: Kagami (x=150..275) & Hoai Pho (x=660..800) -->
      <rect x="148" y="138" width="132" height="18" fill="#1f5358"/>
      <rect x="148" y="138" width="132" height="3" fill="#5ab2a7"/>
      <rect x="655" y="162" width="146" height="18" fill="#1f5358"/>
      <rect x="655" y="162" width="146" height="3" fill="#5ab2a7"/>

      <!-- Hall of Works interior hub band under Ink Palace -->
      <rect x="380" y="128" width="152" height="40" fill="#1d1828" stroke="#f3bd41" stroke-width="2"/>
      <text x="456" y="146" fill="#f3bd41" font-family="Departure Mono, monospace" font-size="11" text-anchor="middle">06 HALL OF WORKS</text>
      <text x="456" y="161" fill="#d4cbdf" font-family="Departure Mono, monospace" font-size="10" text-anchor="middle">1F 6 STATIONS + 2F GALLERY</text>

      <!-- Waterwheel Lift Loop (Hoai Pho -> Kagami) -->
      <polyline points="695,180 695,204 214,204 214,158" fill="none" stroke="#1c9bef" stroke-width="2" stroke-dasharray="6 4"/>
      <text x="455" y="198" fill="#1c9bef" font-family="Departure Mono, monospace" font-size="10" text-anchor="middle">WATERWHEEL LOOP -> KAGAMI</text>

      <!-- Silk Line Cableway (Hoai Pho -> Shanshui) -->
      <polyline points="800,162 848,90 870,90" fill="none" stroke="#1c9bef" stroke-width="2" stroke-dasharray="5 3"/>
      <text x="822" y="114" fill="#1c9bef" font-family="Departure Mono, monospace" font-size="10" text-anchor="end">SILK LINE</text>

      <!-- Main continuous Zhusha elevation path (01 -> 12) -->
      <polyline
        points="42,36 112,134 280,134 374,90 520,90 604,108 655,162 800,162 870,90 982,90 1020,46 1058,90 1146,136"
        fill="none" stroke="#ee4c31" stroke-width="4"/>

      <!-- Ink Palace twin silhouette + Prize Court gong marker -->
      <polyline points="384,90 384,64 416,52 448,64 480,52 512,64 512,90" fill="#2b1724" stroke="#c9304f" stroke-width="2"/>
      <rect x="576" y="80" width="12" height="12" fill="#f3bd41"/>
      <line x1="582" y1="92" x2="582" y2="108" stroke="#f3bd41" stroke-width="2"/>

      <!-- Yuemen Sky Well stone ring -->
      <rect x="1116" y="128" width="60" height="22" fill="#2b1724" stroke="#c9304f" stroke-width="2"/>

      <!-- 12 Crisp Zone Nodes & Labels -->
      <g font-family="Departure Mono, monospace" font-size="11">
        <rect x="36" y="30" width="12" height="12" fill="#1c9bef"/>
        <text x="56" y="40" fill="#faf3e4">01 OPENING SKY</text>

        <rect x="106" y="128" width="10" height="10" fill="#ee4c31"/>
        <text x="106" y="118" fill="#d4cbdf" text-anchor="middle">02 INTRO</text>

        <rect x="208" y="128" width="12" height="12" fill="#5ab2a7"/>
        <text x="214" y="118" fill="#00ffa2" text-anchor="middle">03 KAGAMI</text>

        <rect x="320" y="106" width="10" height="10" fill="#ee4c31"/>
        <text x="316" y="96" fill="#d4cbdf" text-anchor="end">04 GATE ROAD</text>

        <text x="448" y="42" fill="#ff9eb0" text-anchor="middle">05 INK PALACE</text>

        <rect x="598" y="102" width="12" height="12" fill="#f3bd41"/>
        <text x="614" y="94" fill="#f3bd41">07 PRIZE COURT</text>

        <rect x="630" y="134" width="10" height="10" fill="#5ab2a7"/>
        <text x="646" y="140" fill="#d4cbdf">08 SHIRAITO</text>

        <rect x="724" y="156" width="12" height="12" fill="#5ab2a7"/>
        <text x="730" y="150" fill="#00ffa2" text-anchor="middle">09 HOÀI PHỐ</text>

        <rect x="920" y="84" width="12" height="12" fill="#1c9bef"/>
        <text x="926" y="74" fill="#faf3e4" text-anchor="middle">10 SHANSHUI</text>

        <rect x="1014" y="40" width="12" height="12" fill="#f3bd41"/>
        <text x="1020" y="30" fill="#f3bd41" text-anchor="middle">11 TSUJI &amp; PEAK</text>

        <text x="1146" y="168" fill="#ff9eb0" text-anchor="middle">12 YUEMEN</text>
      </g>
    </svg>
  `;
}

// ---------------------------------------------------------------------------
// Slide HTML Templates (12 Pure dex.place / Tesu Pixel Slides - Round 2)
// ---------------------------------------------------------------------------
function renderSlideHtml(idx: number): string {
  switch (idx) {
    case 1:
      return `
        <section class="slide slide--cover">
          <div class="s1-bg-wrap">
            <img class="s1-bg crop-mute" src="/presentation/shots/11_ofuda_plunge.png" alt="Paper Ofuda soaring over Kagami lake and colossal beast" />
          </div>
          <div class="s1-scrim"></div>
          <div class="s1-motes" aria-hidden="true">
            <i class="s1-mote" style="left:16%;top:62%;animation-delay:0s;"></i>
            <i class="s1-mote" style="left:36%;top:68%;animation-delay:1.8s;"></i>
            <i class="s1-mote" style="left:60%;top:56%;animation-delay:3.2s;"></i>
            <i class="s1-mote" style="left:80%;top:64%;animation-delay:0.9s;"></i>
          </div>
          <div class="s1-top-meta" data-anim>GDEV60001 MID-POINT REVIEW / BA (HONS) GAMES ART</div>
          <div class="s1-bottom">
            <div class="s1-lockup" data-anim>
              <h1 class="s1-title">TESU // DEX.PLACE</h1>
              <p class="s1-tagline">A pixel world on top. This site underneath.</p>
              <div class="s1-meta">
                <span>HAN30065224</span>
                <span class="s1-meta__sep">|</span>
                <span>15 DEC 2026</span>
                <span class="s1-meta__sep">|</span>
                <span class="s1-meta__url">https://dex.place</span>
              </div>
            </div>
            <div class="s1-hanko-wrap" data-hanko-drop>
              <img class="s1-hanko px-sprite" src="/presentation/kit/hanko_seal_han30065224.png" alt="Hanko stamp HAN30065224" />
            </div>
          </div>
        </section>
      `;

    case 2:
      return `
        <section class="slide slide--light">
          ${headerHtml("02", "THE 50 MS PROBLEM")}
          <div class="s2-grid">
            <div class="s2-left">
              <div class="s2-shock" data-anim>
                <div class="s2-shock__num">
                  <span class="s2-shock__big">50 MS</span>
                  <span class="s2-shock__cite">Lindgaard et al. (2006)</span>
                </div>
                <p class="s2-shock__wit">Recruiters judge a site in 50 ms. Most portfolios lose before the font loads.</p>
              </div>
              <blockquote class="s2-quote" data-anim>
                <div class="s2-quote__label">GDEV60001 MODULE HANDBOOK</div>
                <p class="s2-quote__txt">“Produce something spectacular in those opening moments, to encourage the employer to click through.”</p>
              </blockquote>
              <p class="s2-thesis" data-anim>
                Evaluate 6-plane parallax, planar water shaders &amp; diegetic UI inside a strict 60 Hz WebGL2 budget.
              </p>
            </div>
            <div class="s2-right" data-anim>
              <div class="s2-frame">
                <div class="s2-shot-wrap">
                  <img class="crop-mute" src="/presentation/shots/02_kagami_reflections.png" alt="Kagami Lake real-time reflections" />
                </div>
              </div>
              <div class="s2-caption">
                <span>Playable world on top. Scroll-down site below.</span>
                <span class="s2-caption__k">KAGAMI LAKE</span>
              </div>
            </div>
          </div>
        </section>
      `;

    case 3:
      return `
        <section class="slide slide--dark">
          ${headerHtml("03", "FOUR LIVE TARGET ROLES")}
          <div class="s3-wrap">
            <div class="s3-strips">
              ${ROLES.map(
                (r, i) => `
                  <button class="role-strip${i === selectedRoleIdx ? " is-selected" : ""}" type="button" data-role-idx="${i}" data-anim style="--accent:${accentColor(r.accent)}">
                    <span class="role-strip__wm" aria-hidden="true">${r.num}</span>
                    <div class="role-strip__info">
                      <div class="role-strip__top">
                        <span class="role-strip__num">${r.num}</span>
                        <span class="role-strip__tag">${esc(r.tag)}</span>
                      </div>
                      <div class="role-strip__studio">${esc(r.studio)}</div>
                      <div class="role-strip__role">${esc(r.role)}</div>
                      <div class="role-strip__punch">${esc(r.punch)}</div>
                    </div>
                    <span class="role-strip__cta">SCROLL ▸</span>
                  </button>
                `,
              ).join("")}
            </div>
            <aside class="s3-preview" id="s3-preview" data-anim>
              ${rolePreviewHtml(selectedRoleIdx)}
            </aside>
          </div>
        </section>
      `;

    case 4:
      return `
        <section class="slide slide--light">
          ${headerHtml("04", "RESEARCH & BENCHMARKS", "ETHICS DISCLAIMER SAFE")}
          <div class="s4-grid">
            <div class="s4-col-left">
              <div class="s4-rtd-open" data-anim>
                <div class="s4-kicker">RESEARCH THROUGH DESIGN / ZIMMERMAN, FORLIZZI &amp; EVENSON (2007)</div>
                <h2 class="s4-h">TEST IN ENGINE</h2>
                <p class="s4-p">Every art call runs inside live WebGL2 builds, never as theory on paper.</p>
              </div>
              <div class="s4-ethics" data-anim>
                <div class="s4-ethics__k">OBJECTIVE EVALUATION (0 HUMAN PARTICIPANTS)</div>
                <ul class="s4-ethics__list">
                  <li>p95 frame time (&lt;16.67 ms), draw calls &amp; 931 tests</li>
                  <li>Visual parity across 1920 / 1366 / 390px</li>
                  <li>Zero surveys or analytics (Ethics Disclaimer)</li>
                </ul>
              </div>
              <div class="s4-venues-line" data-anim>
                <span><strong>VENUES:</strong> ACM CHI / GDC Vault / Game Developer / Khronos</span>
                <span><strong>TERMS:</strong> "3D-to-pixel", "2D lighting", "diegetic UI"</span>
              </div>
            </div>
            <div class="s4-matrix" data-anim>
              <div class="bench-row" style="--bcol:#c9304f">
                <div class="bench-row__head">
                  <div class="bench-row__name">BRUNO SIMON</div>
                  <div class="bench-row__cite">Simon (2019)</div>
                </div>
                <div class="bench-row__body">
                  <div class="bench-row__took">Took: Playable portfolios beat static grids.</div>
                  <div class="bench-row__alt"><strong>Altered:</strong> 2D pixel action + scroll-down fallback.</div>
                </div>
              </div>
              <div class="bench-row" style="--bcol:#5ab2a7">
                <div class="bench-row__head">
                  <div class="bench-row__name">HOLLOW KNIGHT</div>
                  <div class="bench-row__cite">Team Cherry (2017)</div>
                </div>
                <div class="bench-row__body">
                  <div class="bench-row__took">Took: Silhouette contrast, hitstop &amp; melee snap.</div>
                  <div class="bench-row__alt"><strong>Altered:</strong> Sunlit sky + zero-loss Prize Court duels.</div>
                </div>
              </div>
              <div class="bench-row" style="--bcol:#f3bd41">
                <div class="bench-row__head">
                  <div class="bench-row__name">EASTWARD</div>
                  <div class="bench-row__cite">Pixpil (2021); Francis (2021)</div>
                </div>
                <div class="bench-row__body">
                  <div class="bench-row__took">Took: Crisp pixel grids bathed in warm lantern light.</div>
                  <div class="bench-row__alt"><strong>Altered:</strong> Browser planar reflections under 8 ms.</div>
                </div>
              </div>
              <div class="bench-row" style="--bcol:#1c9bef">
                <div class="bench-row__head">
                  <div class="bench-row__name">JOURNEY</div>
                  <div class="bench-row__cite">thatgamecompany (2012)</div>
                </div>
                <div class="bench-row__body">
                  <div class="bench-row__took">Took: Distant landmarks guiding flow without text.</div>
                  <div class="bench-row__alt"><strong>Altered:</strong> Single continuous 480x330 H horizon.</div>
                </div>
              </div>
            </div>
          </div>
        </section>
      `;

    case 5:
      return `
        <section class="slide slide--dark">
          ${headerHtml("05", "THE OCT 12 PIVOT: ROSACE -> TESU")}
          <div class="s5-wrap">
            <div class="pivot-stage" id="pivot-stage" style="--split:${pivotSplit}%" data-anim>
              <img class="pivot-img crop-mute" src="/presentation/shots/09_legacy_rosace_world.png" alt="Legacy Rosace 3D-to-pixel prototype" />
              <img class="pivot-img pivot-after crop-mute" id="pivot-after" src="/presentation/shots/02_kagami_reflections.png" alt="Production Tesu continuous WebGL2 world" />
              <div class="pivot-beam" id="pivot-beam"></div>
              <div class="pivot-handle" id="pivot-handle">◀ DRAG ▶</div>
              <div class="pivot-label pivot-label--left">SEP: ROSACE (/world/)</div>
              <div class="pivot-label pivot-label--right">OCT 12: TESU (/tesu/)</div>
            </div>
            <div class="s5-foot" data-anim>
              <div class="s5-wit">21 rooms + headless Blender re-bakes per tweak (Vasseur, 2018). I chose sanity.</div>
              <div class="s5-pill s5-pill--bad">
                <strong>✕ ROSACE LIMIT</strong>
                162 .blend bakes muddied silhouettes; legacy MMD head excluded from A3.
              </div>
              <div class="s5-pill s5-pill--good">
                <strong>✓ TESU PAYOFF</strong>
                480x330 continuous world, px_fast.py lock, 0 cuts (/world/ stays live as proof).
              </div>
            </div>
          </div>
        </section>
      `;

    case 6:
      return `
        <section class="slide slide--dark">
          ${headerHtml("06", "UNDER THE HOOD: 60 HZ WEBGL2", "931/931 TESTS")}
          <div class="s6-grid">
            <div class="s6-explorer" data-anim>
              <div class="px-stage-box" id="px-stage-box">
                <div class="px-water-ground" aria-hidden="true"></div>
                <div class="px-plane-layer pl-sky" data-pl="0"></div>
                <div class="px-plane-layer pl-far" data-pl="1">
                  <img src="/tesu/art/storr-crags/00.webp" alt="" aria-hidden="true" />
                </div>
                <div class="px-plane-layer pl-mid" data-pl="2">
                  <img src="/tesu/art/palace-wing/00.webp" alt="" aria-hidden="true" />
                </div>
                <div class="px-plane-layer pl-back" data-pl="3">
                  <img class="pl-arch" src="/tesu/art/arch-span/00.webp" alt="" aria-hidden="true" />
                  <img class="pl-keep" src="/tesu/art/palace-keep/00.webp" alt="" aria-hidden="true" />
                </div>
                <div class="px-plane-layer pl-play" data-pl="4">
                  <img class="pl-bridge" src="/art/parts/hoaipho-bridge/00.webp" alt="" aria-hidden="true" />
                  <img class="pl-zhusha px-sprite" src="/presentation/kit/zhusha_idle.png" alt="Zhusha on P4 plane" />
                </div>
                <div class="px-plane-layer pl-near" data-pl="5">
                  <img class="pl-near-l" src="/tesu/art/storr-crags/00.webp" alt="" aria-hidden="true" />
                  <img class="pl-near-r" src="/tesu/art/storr-crags/00.webp" alt="" aria-hidden="true" />
                </div>
                <div class="px-stage-hud" id="px-stage-hud">P4 PLAY / DOLLY 1.00X</div>
              </div>
              <div class="px-planes-row">
                ${PARALLAX_PLANES.map(
                  (p, i) => `
                    <button class="plane-btn${i === activePlaneIdx ? " is-active" : ""}" type="button" data-plane-btn="${i}" style="--pcol:${p.color}">
                      <span class="plane-btn__id">${p.id} ${p.label}</span>
                      <span class="plane-btn__rate">${p.rate}</span>
                      <span class="plane-btn__haze">${p.haze}</span>
                    </button>
                  `,
                ).join("")}
              </div>
              <div class="plane-readout">
                <span id="plane-desc">${esc(PARALLAX_PLANES[activePlaneIdx]?.role ?? "")}</span>
                <span class="plane-readout__math">s(r,z) = 1 / (1/z + 1/r - 1)</span>
              </div>
            </div>
            <div class="s6-right">
              <div class="s6-metrics" data-anim>
                <div class="s6-stat" style="--scol:#00ffa2">
                  <div class="s6-stat__top"><span class="s6-stat__v">7.4-7.9 MS</span><span class="s6-stat__tag">&gt;2X HEADROOM</span></div>
                  <span class="s6-stat__k">Measured p95 frame time @ 60 Hz (16.67 ms cap)</span>
                </div>
                <div class="s6-stat" style="--scol:#f3bd41">
                  <div class="s6-stat__top"><span class="s6-stat__v">GL.NEAREST</span><span class="s6-stat__tag">1:1 PIXEL</span></div>
                  <span class="s6-stat__k">px_fast.py palette lock (Akenine-Möller et al., 2018)</span>
                </div>
                <div class="s6-stat" style="--scol:#1c9bef">
                  <div class="s6-stat__top"><span class="s6-stat__v">ASYNC GL</span><span class="s6-stat__tag">ZERO STUTTER</span></div>
                  <span class="s6-stat__k">Workers + KHR_parallel (Khronos Group, 2020; 2026)</span>
                </div>
              </div>
              <div class="s6-ai-strip" data-anim>
                <div class="s6-ai-strip__k">BUV 2026 AI DISCLOSURE / BRITISH UNIVERSITY VIETNAM (2026); PERKINS ET AL. (2024)</div>
                <div><strong>T1 Student:</strong> Shaders, parallax, px_fast.py, VFX &amp; 9 original paintings.</div>
                <div><strong>T2 Hybrid:</strong> Disclosed base plates &amp; pose takes. <strong>T3 OSS:</strong> MIT libs; 0 MMD / 0 tracking.</div>
              </div>
              <div class="s6-actions" data-anim>
                <button class="px-btn px-btn--jade" type="button" data-open-popup="pipeline">PIPELINE (D) ▸</button>
                <button class="px-btn px-btn--scarlet" type="button" data-open-popup="ai">AI MATRIX (P) ▸</button>
              </div>
            </div>
          </div>
        </section>
      `;

    case 7:
      return `
        <section class="slide slide--dark">
          ${headerHtml("07", "12 CONTINUOUS REGIONS")}
          <div class="s7-wrap">
            <div class="s7-schematic" data-anim>
              <div class="s7-schematic__head">
                <span class="s7-schematic__k">480 X 330 H SINGLE COORDINATE SPACE / ZERO ROOM CUTS</span>
                <button class="px-btn px-btn--jade" type="button" data-open-popup="worldmap">FULL SCHEMATIC (Z) ▸</button>
              </div>
              ${elevationMapSvg()}
              <div class="s7-legend">
                <div class="s7-legend__items">
                  <span><i class="s7-dot" style="background:#ee4c31"></i>ZHUSHA PATH</span>
                  <span><i class="s7-dot" style="background:#5ab2a7"></i>PLANAR WATER</span>
                  <span><i class="s7-dot" style="background:#f3bd41"></i>7 HALL STATIONS</span>
                  <span><i class="s7-dot" style="background:#1c9bef"></i>LOOP SHORTCUTS</span>
                </div>
                <span>KEYS 1-3 ZOOM VISTAS</span>
              </div>
            </div>
            <div class="s7-vistas" data-anim>
              <button class="vista-card" type="button" data-open-popup="shot-opening">
                <div class="vista-card__img">
                  <img class="crop-mute" src="/presentation/shots/11_ofuda_plunge.png" alt="Opening Sky Ofuda plunge" />
                </div>
                <div class="vista-card__body">
                  <div>
                    <span class="vista-card__k">01 OPENING SKY</span>
                    <span class="vista-card__t">Paper Ofuda plunge &amp; walker</span>
                  </div>
                  <span class="vista-card__key">[1] ▸</span>
                </div>
              </button>
              <button class="vista-card" type="button" data-open-popup="shot-gate">
                <div class="vista-card__img">
                  <img class="crop-mute" src="/presentation/shots/03_gate_palace.png" alt="Gate Road and Ink Palace" />
                </div>
                <div class="vista-card__body">
                  <div>
                    <span class="vista-card__k">04-05 GATE ROAD</span>
                    <span class="vista-card__t">6-plane viaduct &amp; lanterns</span>
                  </div>
                  <span class="vista-card__key">[2] ▸</span>
                </div>
              </button>
              <button class="vista-card" type="button" data-open-popup="shot-hoaipho">
                <div class="vista-card__img">
                  <img class="crop-mute" src="/presentation/shots/06_hoaipho_lanterns.png" alt="Hoài Phố lantern lagoon" />
                </div>
                <div class="vista-card__body">
                  <div>
                    <span class="vista-card__k">09 HOÀI PHỐ</span>
                    <span class="vista-card__t">Hội An bridge &amp; lagoon</span>
                  </div>
                  <span class="vista-card__key">[3] ▸</span>
                </div>
              </button>
            </div>
          </div>
        </section>
      `;

    case 8: {
      const curTab = SHOWCASE_TABS.find((t) => t.id === activeTabId) ?? SHOWCASE_TABS[0]!;
      return `
        <section class="slide slide--light">
          ${headerHtml("08", "ORIGINAL ART & DOWNLOAD = BOUT")}
          <div class="s8-grid">
            <div class="s8-left">
              <div class="s8-wit" data-anim>Why click a boring download button when you can jump a boss for it?</div>
              <div class="s8-tabs" data-anim>
                ${SHOWCASE_TABS.map(
                  (t, i) => `
                    <button class="s8-tab${t.id === curTab.id ? " is-active" : ""}" type="button" data-tab-id="${t.id}">
                      <span>0${i + 1} / ${esc(t.label)}</span>
                      <span>${t.id === curTab.id ? "■" : "▸"}</span>
                    </button>
                  `,
                ).join("")}
              </div>
              <div class="s8-versus" data-anim>
                <span class="s8-versus__tag">KEYS 1-4 SWITCH</span>
                <img class="s8-versus__slash px-sprite" src="/presentation/kit/zhusha_slash.png" alt="Zhusha slash sprite" />
                <img class="s8-versus__bao px-sprite" src="/presentation/kit/herald_bao.png" alt="Herald Bao sprite" />
              </div>
            </div>
            <div class="s8-right" data-anim>
              <div class="s8-frame">
                <div class="s8-shot-wrap">
                  <img id="s8-img" class="crop-mute" src="${curTab.img}" alt="${esc(curTab.label)}" />
                </div>
              </div>
              <div class="s8-caption">
                <div class="s8-caption__top">
                  <span class="s8-caption__badge" id="s8-badge">${esc(curTab.badge)}</span>
                  <span class="s8-caption__cites">Fagerholt &amp; Lorentzon (2009) / Swink (2009) / Nijman (2013)</span>
                </div>
                <span class="s8-caption__txt" id="s8-cap">${esc(curTab.caption)}</span>
              </div>
            </div>
          </div>
        </section>
      `;
    }

    case 9:
      return `
        <section class="slide slide--dark">
          ${headerHtml("09", "LIVE DEMO LAUNCHER")}
          <div class="s9-grid">
            <div class="s9-stops">
              ${DEMO_STOPS.map(
                (st, i) => `
                  <a class="demo-stop${i === 4 ? " is-hot" : ""}" href="${st.href}" target="_blank" rel="noopener" data-stop-img="${st.fallbackImg}" data-anim>
                    <span class="demo-stop__num">${st.num}</span>
                    <div>
                      <div class="demo-stop__title">${esc(st.label)}</div>
                      <div class="demo-stop__hint">${esc(st.hint)}</div>
                    </div>
                    <div class="demo-stop__right">
                      <span class="demo-stop__time">${st.time}</span>
                      <span class="demo-stop__go">LAUNCH ↗</span>
                    </div>
                  </a>
                `,
              ).join("")}
            </div>
            <div class="s9-right" data-anim>
              <div class="s9-preview">
                <div class="s9-shot-wrap">
                  <img id="s9-preview-img" class="crop-mute" src="/presentation/shots/06_hoaipho_lanterns.png" alt="Hoài Phố live demo preview" />
                </div>
              </div>
              <div class="s9-keys">
                <div class="s9-keys__h">CONTROLS</div>
                <div class="s9-key-grid">
                  <span><kbd class="px-kbd">A D</kbd>Move</span>
                  <span><kbd class="px-kbd">SPC</kbd>Jump</span>
                  <span><kbd class="px-kbd">J/Z</kbd>4-Hit</span>
                  <span><kbd class="px-kbd">K/X</kbd>Dash</span>
                  <span><kbd class="px-kbd">Q</kbd>Skill</span>
                  <span><kbd class="px-kbd">E</kbd>Bolt</span>
                  <span><kbd class="px-kbd">F</kbd>Use</span>
                  <span><kbd class="px-kbd">H</kbd>Keys</span>
                </div>
              </div>
              <div class="s9-actions">
                <a class="px-btn px-btn--scarlet" href="/world/" target="_blank" rel="noopener">COMPARE /WORLD/ ↗</a>
                <button class="px-btn px-btn--jade" type="button" data-open-popup="fallback">FALLBACK STILLS ▸</button>
              </div>
            </div>
          </div>
        </section>
      `;

    case 10:
      return `
        <section class="slide slide--dark">
          ${headerHtml("10", "PROGRESS VS PLAN", "844 COMMITS")}
          <div class="s10-wrap">
            <div class="s10-wit" data-anim>
              Peak week: 406 commits. November: 0 (other modules held me hostage). December: r67 polish &amp; 931/931 green.
            </div>
            <div class="s10-grid" data-anim>
              <div class="s10-bars-card">
                <div class="s10-bars__k">ORIGIN/MAIN MONTHLY COMMIT CADENCE</div>
                <div class="s10-bars-plot">
                  <div class="mbar" style="--bcol:#1c9bef;--h:14%">
                    <span class="mbar__val">33</span>
                    <div class="mbar__col"></div>
                    <span class="mbar__lbl">SEP</span>
                    <span class="mbar__note">Rosace R&amp;D</span>
                  </div>
                  <div class="mbar" style="--bcol:#ee4c31;--h:94%">
                    <span class="mbar__val">685</span>
                    <div class="mbar__col"></div>
                    <span class="mbar__lbl">OCT</span>
                    <span class="mbar__note">Pivot + W43</span>
                  </div>
                  <div class="mbar" style="--bcol:#988fa8;--h:4%">
                    <span class="mbar__val">0</span>
                    <div class="mbar__col mbar__col--zero"></div>
                    <span class="mbar__lbl">NOV</span>
                    <span class="mbar__note">Held hostage</span>
                  </div>
                  <div class="mbar" style="--bcol:#00ffa2;--h:36%">
                    <span class="mbar__val">126</span>
                    <div class="mbar__col"></div>
                    <span class="mbar__lbl">DEC</span>
                    <span class="mbar__note">r67 + 931</span>
                  </div>
                </div>
                <button class="px-btn px-btn--jade" type="button" data-open-popup="commits">OPEN FULL KANBAN (1) ▸</button>
              </div>
              <div class="s10-gantt-card" data-open-popup="gantt1" title="Click or press 2 to zoom">
                <img src="/presentation/diagrams/gantt_sem1.png" alt="Semester 1 Gantt actuals" />
                <div class="s10-gantt-card__cap">
                  <span>SEM 1 GANTT ACTUALS (PHASES 1-3)</span>
                  <span>ZOOM [2] ↗</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      `;

    case 11:
      return `
        <section class="slide slide--light">
          ${headerHtml("11", "SEMESTER 2 & CONTINGENCIES")}
          <div class="s11-grid">
            <div class="s11-gantt" data-open-popup="gantt2" data-anim title="Click or press Z to zoom">
              <img src="/presentation/diagrams/gantt_sem2.png" alt="Semester 2 roadmap Gantt" />
              <div class="s11-gantt__foot">
                <span>TET FEB 4-12  |  OFFLINE A3 APR 9  |  38/38 ASSETS</span>
                <span>ZOOM [Z] ↗</span>
              </div>
            </div>
            <div class="s11-bands">
              <div class="s11-band" data-anim style="--bcol:#c9304f">
                <div class="s11-band__k">CORE CONTRACT (A2 &amp; A3)</div>
                <ul>
                  <li>28/29 -> 29/29: Champion Dragon boss</li>
                  <li>Palace roofs, Hall r5 &amp; Opening r6 polish</li>
                  <li>Self-contained HAN30065224_arte.7z</li>
                  <li>2,500w Making-Of PDF (_rep.pdf)</li>
                </ul>
              </div>
              <div class="s11-band" data-anim style="--bcol:#0b7258">
                <div class="s11-band__k">FURTHER SEM 2 RESEARCH</div>
                <ul>
                  <li>Cross-device WebGL2 GPU &amp; VRAM profiling</li>
                  <li>Art-Book monograph layout design</li>
                </ul>
              </div>
              <div class="s11-band" data-anim style="--bcol:#8a5a00">
                <div class="s11-band__k">STRETCH &amp; SAFETY</div>
                <ul>
                  <li>Optional R-ult (ultchain) kept strictly as stretch</li>
                  <li>AIAS backup: pure Tier-1 plate swap ready</li>
                </ul>
              </div>
            </div>
          </div>
        </section>
      `;

    case 12:
    default:
      return `
        <section class="slide slide--dark">
          ${headerHtml("12", "REFERENCES & Q&A", "16/16 HARVARD")}
          <div class="s12-grid">
            <div class="ref-panel" data-anim>
              ${HARVARD_REFS_COL1.map(
                (r) => `<p class="ref-item"><span class="ref-item__lead">${esc(r.lead)}</span> ${esc(r.rest)}</p>`,
              ).join("")}
            </div>
            <div class="ref-panel" data-anim>
              ${HARVARD_REFS_COL2.map(
                (r) => `<p class="ref-item"><span class="ref-item__lead">${esc(r.lead)}</span> ${esc(r.rest)}</p>`,
              ).join("")}
            </div>
            <aside class="qa-panel" data-anim>
              <div>
                <div class="qa-panel__sub">OPEN FLOOR / ~7.5 MIN Q&amp;A</div>
                <h2 class="qa-panel__h">ASK ME<br/>ANYTHING</h2>
                <p class="qa-panel__wit">Thanks for playing. Let's talk Sem 2.</p>
              </div>
              <div>
                <div class="qa-checks-k">DEC 15 ALIGNMENT CHECKS</div>
                <ul class="qa-list">
                  <li>Primary Supervisor &amp; weekly Sem 2 slot</li>
                  <li>Permitted AIAS tier for Sem 2 A3 art</li>
                  <li>Ethics Disclaimer sign-off before Fri 16:00</li>
                  <li>Fold Q&amp;A notes into final Friday zip</li>
                </ul>
              </div>
              <div class="qa-stamp-row">
                <img class="px-sprite" src="/presentation/kit/hanko_seal_han30065224.png" alt="Hanko stamp HAN30065224" />
                <div>
                  <div class="qa-id">HAN30065224</div>
                  <a class="qa-url" href="https://dex.place" target="_blank" rel="noopener">https://dex.place ↗</a>
                </div>
              </div>
            </aside>
          </div>
        </section>
      `;
  }
}

// ---------------------------------------------------------------------------
// Interactive Modals / Popups
// ---------------------------------------------------------------------------
function openModal(kicker: string, title: string, bodyHtml: string, instant = false): void {
  modalKickerEl.textContent = kicker;
  modalTitleEl.textContent = title;
  modalBodyEl.innerHTML = bodyHtml;
  modalEl.hidden = false;
  if (instant || reducedMotion.matches) {
    gsap.set(modalPanelEl, { y: 0, opacity: 1, scale: 1 });
    return;
  }
  gsap.fromTo(
    modalPanelEl,
    { y: 20, opacity: 0, scale: 0.97 },
    { y: 0, opacity: 1, scale: 1, duration: 0.22, ease: "power2.out" },
  );
}

function closeModal(): void {
  modalEl.hidden = true;
}

function openRolePopup(index: number, instant = false): void {
  const role = ROLES[index];
  if (!role) return;
  openModal(
    `LIVE VERIFIED LISTING / ${role.num} / ${role.tag}`,
    `${role.studio}: ${role.role}`,
    `
      <div class="modal-cols">
        <div class="modal-box" style="--mcol:#c9304f">
          <h3>VERBATIM ROLE REQUIREMENTS</h3>
          <ul>${role.quotes.map((q) => `<li>${esc(q)}</li>`).join("")}</ul>
        </div>
        <div class="modal-box" style="--mcol:#5ab2a7">
          <h3>HOW TESU / DEX.PLACE ANSWERS IT</h3>
          <ul>${role.match.map((m) => `<li>${esc(m)}</li>`).join("")}</ul>
        </div>
      </div>
      <a class="modal-link" href="${role.url}" target="_blank" rel="noopener">VERIFIED LIVE LISTING (HTTP 200) ↗</a>
    `,
    instant,
  );
}

function openNamedPopup(kind: string, instant = false): void {
  switch (kind) {
    case "pipeline":
      openModal(
        "TECHNICAL ART ARCHITECTURE",
        "Rosace -> Tesu Real-Time WebGL2 Pipeline",
        `<img class="modal-img" src="/presentation/diagrams/art_tech_pipeline_diagram.png" alt="Real-time WebGL2 pipeline diagram" />`,
        instant,
      );
      break;
    case "ai":
      openModal(
        "BRITISH UNIVERSITY VIETNAM (2026) / PERKINS ET AL. (2024)",
        "Three-Tier Tools & AI Transparency Matrix",
        `
          <div class="modal-cols">
            <div class="modal-box" style="--mcol:#00ffa2">
              <h3>TIER 1 / 100% STUDENT-AUTHORED</h3>
              <ul>
                <li>Custom WebGL2 renderer &amp; GLSL water/fog shaders</li>
                <li>6-plane parallax stack &amp; 480x330 world architecture</li>
                <li>px_fast.py palette-lock tool, manual retiming &amp; 69 VFX sheets</li>
                <li>9 original /gallery/ paintings (8 hung in Hall 2F) &amp; /yuki/ mascot</li>
              </ul>
            </div>
            <div class="modal-box" style="--mcol:#f3bd41">
              <h3>TIER 2 / DISCLOSED HYBRID PROTOTYPING</h3>
              <ul>
                <li>Environment base passes (GPT Image 2.5) snapped &amp; shaded in-engine</li>
                <li>Raw motion reference takes quantized via px_fast.py</li>
                <li>Vetted ambient/SFX clips &amp; code/QA assistants verified by 931 tests</li>
                <li><strong>Contingency:</strong> Can swap Tier-2 plates for pure Tier-1 art in Sem 2 if AIAS requires it.</li>
              </ul>
            </div>
          </div>
          <p style="margin:16px 0 0;font-size:16px;color:#988fa8;">
            <strong>Tier 3 / Exclusions:</strong> MIT/CC0 runtime libs (Vite 8.3, GSAP, Lenis). Non-redistributable legacy Rosace MMD head permanently excluded from A3; legacy NSFW devlogs purged (100% SFW, 0 visitor analytics).
          </p>
        `,
        instant,
      );
      break;
    case "worldmap":
      openModal("480 X 330 H CONTINUOUS WORLD", "12-Zone Spatial Elevation & 7 Diegetic Stations",
        `<img class="modal-img" src="/presentation/diagrams/tesu_12zone_world_map.png" alt="Tesu 12-zone world map" />`, instant);
      break;
    case "shot-opening":
      openModal("ZONES 01-02 / OPENING PLUNGE", "Opening Sky & Paper Ofuda Drop",
        `<img class="modal-img" src="/presentation/shots/11_ofuda_plunge.png" alt="Opening Sky Ofuda plunge" />`, instant);
      break;
    case "shot-gate":
      openModal("ZONES 04-05 / 6-PLANE PARALLAX", "Gate Road Viaduct & Ink Palace",
        `<img class="modal-img" src="/presentation/shots/03_gate_palace.png" alt="Gate Road and Ink Palace" />`, instant);
      break;
    case "shot-hoaipho":
      openModal("ZONE 09 / PLANAR LAGOON REFLECTIONS", "Hoài Phố Lantern Harbour",
        `<img class="modal-img" src="/presentation/shots/06_hoaipho_lanterns.png" alt="Hoài Phố lantern harbour" />`, instant);
      break;
    case "commits":
      openModal("VERIFIED ORIGIN/MAIN TELEMETRY", "844 Commits Cadence & Production Kanban",
        `<img class="modal-img" src="/presentation/diagrams/commit_cadence_and_kanban.png" alt="Commit cadence and Kanban" />`, instant);
      break;
    case "gantt1":
      openModal("HAN30065224_GANTT_CHART.XLSX", "Semester 1 Actuals (Phases 1-3)",
        `<img class="modal-img" src="/presentation/diagrams/gantt_sem1.png" alt="Semester 1 Gantt" />`, instant);
      break;
    case "gantt2":
      openModal("HAN30065224_GANTT_CHART.XLSX", "Semester 2 Roadmap (Jan 11 - May 15, 2027)",
        `<img class="modal-img" src="/presentation/diagrams/gantt_sem2.png" alt="Semester 2 Gantt" />`, instant);
      break;
    case "fallback":
      openModal(
        "ZERO-PANIC LIVE BACKUP GALLERY",
        "Live Build Captures (1920x1080 / origin/main)",
        `
          <div class="modal-cols">
            <img class="modal-img" src="/presentation/shots/02_kagami_reflections.png" alt="Kagami" />
            <img class="modal-img" src="/presentation/shots/04_hall_diegetic_stations.png" alt="Hall of Works" />
            <img class="modal-img" src="/presentation/shots/06_hoaipho_lanterns.png" alt="Hoài Phố" />
            <img class="modal-img" src="/presentation/shots/10_hall_long_gallery.png" alt="2F Long Gallery" />
          </div>
        `,
        instant,
      );
      break;
  }
}

// ---------------------------------------------------------------------------
// Slide-Specific Interactive Controllers
// ---------------------------------------------------------------------------
function selectRoleInline(idx: number): void {
  const clamped = Math.max(0, Math.min(ROLES.length - 1, idx));
  selectedRoleIdx = clamped;
  const preview = document.getElementById("s3-preview");
  if (preview) {
    preview.innerHTML = rolePreviewHtml(clamped);
    preview.querySelector<HTMLButtonElement>("[data-open-role-full]")?.addEventListener("click", () => {
      openRolePopup(selectedRoleIdx);
    });
  }
  stageEl.querySelectorAll<HTMLButtonElement>("[data-role-idx]").forEach((b) => {
    b.classList.toggle("is-selected", Number(b.dataset.roleIdx) === clamped);
  });
}

function updatePivotSplit(pct: number): void {
  pivotSplit = Math.max(6, Math.min(94, pct));
  const stage = document.getElementById("pivot-stage");
  if (stage) stage.style.setProperty("--split", `${pivotSplit}%`);
}

function updateParallaxPlane(idx: number): void {
  activePlaneIdx = idx;
  const p = PARALLAX_PLANES[idx];
  if (!p) return;
  const stageBox = document.getElementById("px-stage-box");
  const hud = document.getElementById("px-stage-hud");
  const desc = document.getElementById("plane-desc");
  if (hud) hud.textContent = `${p.id} ${p.label} / DOLLY ${p.rate.toUpperCase()} / ${p.haze.toUpperCase()}`;
  if (desc) desc.textContent = `${p.id} (${p.rate}): ${p.role}`;

  stageBox?.querySelectorAll<HTMLElement>("[data-pl]").forEach((layer) => {
    const li = Number(layer.dataset.pl);
    const lp = PARALLAX_PLANES[li];
    const offset = lp ? Math.round((idx - 2.5) * lp.shiftPx * 0.16) : 0;
    layer.style.transform = `translateX(${offset}px)`;
    layer.classList.toggle("is-active", li === idx);
    layer.classList.toggle("is-dim", li !== idx);
  });

  stageEl.querySelectorAll<HTMLButtonElement>("[data-plane-btn]").forEach((b) => {
    b.classList.toggle("is-active", Number(b.dataset.planeBtn) === idx);
  });
}

function selectShowcaseTab(tabId: string): void {
  const tab = SHOWCASE_TABS.find((t) => t.id === tabId);
  if (!tab) return;
  activeTabId = tab.id;
  const img = document.getElementById("s8-img") as HTMLImageElement | null;
  const badge = document.getElementById("s8-badge");
  const cap = document.getElementById("s8-cap");
  if (img) {
    img.src = tab.img;
    img.alt = tab.label;
    if (!reducedMotion.matches) {
      gsap.fromTo(img, { opacity: 0.25 }, { opacity: 1, duration: 0.2, ease: "steps(4)" });
    }
  }
  if (badge) badge.textContent = tab.badge;
  if (cap) cap.textContent = tab.caption;
  stageEl.querySelectorAll<HTMLButtonElement>("[data-tab-id]").forEach((b) => {
    const on = b.dataset.tabId === tab.id;
    b.classList.toggle("is-active", on);
    const marker = b.lastElementChild;
    if (marker) marker.textContent = on ? "■" : "▸";
  });
}

function wireSlideInteractions(idx: number): void {
  stageEl.querySelectorAll<HTMLElement>("[data-open-popup]").forEach((el) => {
    el.addEventListener("click", () => {
      const k = el.dataset.openPopup;
      if (k) openNamedPopup(k);
    });
  });

  if (idx === 3) {
    stageEl.querySelectorAll<HTMLButtonElement>("[data-role-idx]").forEach((btn) => {
      const i = Number(btn.dataset.roleIdx);
      btn.addEventListener("mouseenter", () => selectRoleInline(i));
      btn.addEventListener("focus", () => selectRoleInline(i));
      btn.addEventListener("click", () => {
        selectRoleInline(i);
        openRolePopup(i);
      });
    });
    stageEl.querySelector<HTMLButtonElement>("[data-open-role-full]")?.addEventListener("click", () => {
      openRolePopup(selectedRoleIdx);
    });
  }

  if (idx === 5) {
    const stage = document.getElementById("pivot-stage");
    if (stage) {
      let dragging = false;
      const setFromClientX = (clientX: number): void => {
        const rect = stage.getBoundingClientRect();
        updatePivotSplit(((clientX - rect.left) / rect.width) * 100);
      };
      stage.addEventListener("pointerdown", (e) => {
        dragging = true;
        stage.setPointerCapture(e.pointerId);
        setFromClientX(e.clientX);
      });
      stage.addEventListener("pointermove", (e) => { if (dragging) setFromClientX(e.clientX); });
      stage.addEventListener("pointerup", () => { dragging = false; });
      stage.addEventListener("pointercancel", () => { dragging = false; });
    }
  }

  if (idx === 6) {
    stageEl.querySelectorAll<HTMLButtonElement>("[data-plane-btn]").forEach((btn) => {
      const select = (): void => updateParallaxPlane(Number(btn.dataset.planeBtn));
      btn.addEventListener("click", select);
      btn.addEventListener("mouseenter", select);
    });
    updateParallaxPlane(activePlaneIdx);
  }

  if (idx === 8) {
    stageEl.querySelectorAll<HTMLButtonElement>("[data-tab-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tid = btn.dataset.tabId;
        if (tid) selectShowcaseTab(tid);
      });
    });
  }

  if (idx === 9) {
    const previewImg = document.getElementById("s9-preview-img") as HTMLImageElement | null;
    stageEl.querySelectorAll<HTMLAnchorElement>("[data-stop-img]").forEach((link) => {
      const swap = (): void => {
        const src = link.dataset.stopImg;
        if (previewImg && src) previewImg.src = src;
        stageEl.querySelectorAll<HTMLAnchorElement>("[data-stop-img]").forEach((l) => l.classList.toggle("is-hot", l === link));
      };
      link.addEventListener("mouseenter", swap);
      link.addEventListener("focus", swap);
    });
  }
}

// ---------------------------------------------------------------------------
// Slide Rendering, Discrete 12-Block HUD & Transitions
// ---------------------------------------------------------------------------
function buildHudBlocks(): void {
  hudBlocksEl.innerHTML = SLIDES_META.map((m, i) => {
    const col = SPECTRUM[i % SPECTRUM.length];
    return `<button class="hud-blk" type="button" data-hud-jump="${m.index}" style="--bcol:${col}" title="${String(m.index).padStart(2, "0")}: ${esc(m.shortTitle)}"></button>`;
  }).join("");
  hudBlocksEl.querySelectorAll<HTMLButtonElement>("[data-hud-jump]").forEach((btn) => {
    btn.addEventListener("click", () => goToSlide(Number(btn.dataset.hudJump), 1));
  });
}

function updateChrome(idx: number): void {
  const meta = SLIDES_META[idx - 1];
  if (!meta) return;
  appEl.dataset.theme = meta.theme;
  countBtn.textContent = `${String(idx).padStart(2, "0")} / ${String(TOTAL).padStart(2, "0")}`;
  hudBlocksEl.querySelectorAll<HTMLButtonElement>("[data-hud-jump]").forEach((b) => {
    const n = Number(b.dataset.hudJump);
    b.classList.toggle("is-cur", n === idx);
    b.classList.toggle("is-done", n < idx);
  });
  notesTimingEl.textContent = `S${String(idx).padStart(2, "0")} / ${meta.timing}`;
  notesListEl.innerHTML = meta.notes.map((n) => `<li>${esc(n)}</li>`).join("");
  if (location.hash !== `#${idx}`) {
    history.replaceState(null, "", `#${idx}`);
  }
  gridCardsEl.querySelectorAll<HTMLButtonElement>("[data-jump]").forEach((b) => {
    b.classList.toggle("is-cur", Number(b.dataset.jump) === idx);
  });
}

function mountSlide(idx: number, instant = false): void {
  currentSlide = Math.max(1, Math.min(TOTAL, idx));
  closeModal();
  stageEl.innerHTML = renderSlideHtml(currentSlide);
  updateChrome(currentSlide);
  wireSlideInteractions(currentSlide);

  if (instant || reducedMotion.matches) return;

  const animNodes = stageEl.querySelectorAll("[data-anim]");
  gsap.fromTo(
    animNodes,
    { y: 14, opacity: 0 },
    { y: 0, opacity: 1, duration: 0.32, stagger: 0.05, ease: "power2.out", clearProps: "transform" },
  );

  const hanko = stageEl.querySelector("[data-hanko-drop]");
  if (hanko) {
    gsap.fromTo(
      hanko,
      { scale: 1.8, rotation: -12, opacity: 0 },
      { scale: 1, rotation: 0, opacity: 1, duration: 0.36, delay: 0.24, ease: "back.out(1.6)" },
    );
  }
}

function goToSlide(targetIdx: number, dir: 1 | -1 = 1): void {
  const clamped = Math.max(1, Math.min(TOTAL, targetIdx));
  if (clamped === currentSlide || isAnimating) return;
  if (reducedMotion.matches) {
    mountSlide(clamped, true);
    return;
  }
  isAnimating = true;
  const fromX = dir > 0 ? "102%" : "-102%";
  const toX = dir > 0 ? "-102%" : "102%";
  const tl = gsap.timeline({ onComplete: () => { isAnimating = false; } });
  tl.set(wipeEl, { x: fromX })
    .to(wipeEl, { x: "0%", duration: 0.16, ease: "steps(4)" })
    .add(() => mountSlide(clamped, false))
    .to(wipeEl, { x: toX, duration: 0.18, ease: "steps(4)" });
}

function buildGridJumper(): void {
  gridCardsEl.innerHTML = SLIDES_META.map(
    (m) => `
      <button class="grid-card${m.index === currentSlide ? " is-cur" : ""}" type="button" data-jump="${m.index}">
        <span class="grid-card__n">${String(m.index).padStart(2, "0")} / ${TOTAL}</span>
        <span class="grid-card__t">${esc(m.shortTitle)}</span>
        <span class="grid-card__tm">${m.timing}</span>
      </button>
    `,
  ).join("");
  gridCardsEl.querySelectorAll<HTMLButtonElement>("[data-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      gridEl.hidden = true;
      goToSlide(Number(btn.dataset.jump), 1);
    });
  });
}

function renderTimer(): void {
  const mm = String(Math.floor(timerSeconds / 60)).padStart(2, "0");
  const ss = String(timerSeconds % 60).padStart(2, "0");
  timerClockEl.textContent = `${mm}:${ss}`;
  timerClockEl.style.color = timerSeconds > 750 ? "#ee4c31" : "#00ffa2";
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
      renderTimer();
    }, 1000);
  }
}

// ---------------------------------------------------------------------------
// Global Controls & Complete Slide Keyboard Parity (#67)
// ---------------------------------------------------------------------------
prevBtn.addEventListener("click", () => goToSlide(currentSlide - 1, -1));
nextBtn.addEventListener("click", () => goToSlide(currentSlide + 1, 1));
notesBtn.addEventListener("click", () => { notesDrawerEl.hidden = !notesDrawerEl.hidden; });
notesCloseBtn.addEventListener("click", () => { notesDrawerEl.hidden = true; });
countBtn.addEventListener("click", () => { gridEl.hidden = !gridEl.hidden; });
gridCloseBtn.addEventListener("click", () => { gridEl.hidden = true; });
timerToggleBtn.addEventListener("click", toggleTimer);
timerResetBtn.addEventListener("click", () => { timerSeconds = 0; renderTimer(); });

fsBtn.addEventListener("click", () => {
  if (!document.fullscreenElement) {
    void document.documentElement.requestFullscreen?.();
  } else {
    void document.exitFullscreen?.();
  }
});

modalEl.querySelectorAll("[data-close-modal]").forEach((el) => {
  el.addEventListener("click", closeModal);
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (!modalEl.hidden) { closeModal(); return; }
    if (!gridEl.hidden) { gridEl.hidden = true; return; }
    if (!notesDrawerEl.hidden) { notesDrawerEl.hidden = true; return; }
    return;
  }
  if (!modalEl.hidden || !gridEl.hidden) return;

  const k = e.key.toLowerCase();
  if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") {
    e.preventDefault();
    goToSlide(currentSlide + 1, 1);
  } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
    e.preventDefault();
    goToSlide(currentSlide - 1, -1);
  } else if (k === "n") {
    notesDrawerEl.hidden = !notesDrawerEl.hidden;
  } else if (k === "g") {
    gridEl.hidden = !gridEl.hidden;
  } else if (k === "f") {
    fsBtn.click();
  } else if (currentSlide === 3) {
    if (["1", "2", "3", "4"].includes(k)) selectRoleInline(Number(k) - 1);
    else if (k === "p") openRolePopup(selectedRoleIdx);
  } else if (currentSlide === 5 && (e.key === "[" || e.key === "]")) {
    updatePivotSplit(pivotSplit + (e.key === "]" ? 10 : -10));
  } else if (currentSlide === 6) {
    if (["1", "2", "3", "4", "5", "6"].includes(k)) updateParallaxPlane(Number(k) - 1);
    else if (k === "p") openNamedPopup("ai");
    else if (k === "d") openNamedPopup("pipeline");
  } else if (currentSlide === 7) {
    if (k === "1") openNamedPopup("shot-opening");
    else if (k === "2") openNamedPopup("shot-gate");
    else if (k === "3") openNamedPopup("shot-hoaipho");
    else if (k === "z" || k === "m") openNamedPopup("worldmap");
  } else if (currentSlide === 8 && ["1", "2", "3", "4"].includes(k)) {
    const tab = SHOWCASE_TABS[Number(k) - 1];
    if (tab) selectShowcaseTab(tab.id);
  } else if (currentSlide === 10) {
    if (k === "1") openNamedPopup("commits");
    else if (k === "2") openNamedPopup("gantt1");
  } else if (currentSlide === 11 && k === "z") {
    openNamedPopup("gantt2");
  }
});

const params = new URLSearchParams(location.search);
const qSlide = Number(params.get("slide") || location.hash.replace("#", "") || "1");
const startSlide = Number.isFinite(qSlide) && qSlide >= 1 && qSlide <= TOTAL ? qSlide : 1;

buildHudBlocks();
buildGridJumper();
mountSlide(startSlide, true);

const qPopup = params.get("popup");
if (qPopup) {
  if (qPopup.startsWith("role")) {
    openRolePopup(Number(qPopup.replace("role", "")) || 0, true);
  } else {
    openNamedPopup(qPopup, true);
  }
}
