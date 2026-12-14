export interface RoleItem {
  readonly num: string;
  readonly tag: string;
  readonly studio: string;
  readonly role: string;
  readonly punch: string;
  readonly topQuote: string;
  readonly topProof: string;
  readonly accent: "scarlet" | "gold" | "jade" | "lagoon";
  readonly url: string;
  readonly quotes: readonly string[];
  readonly match: readonly string[];
}

export interface ParallaxPlane {
  readonly id: string;
  readonly label: string;
  readonly rate: string;
  readonly shiftPx: number;
  readonly haze: string;
  readonly role: string;
  readonly color: string;
}

export interface ShowcaseTab {
  readonly id: string;
  readonly label: string;
  readonly img: string;
  readonly badge: string;
  readonly caption: string;
}

export interface DemoStop {
  readonly num: string;
  readonly time: string;
  readonly label: string;
  readonly href: string;
  readonly hint: string;
  readonly fallbackImg: string;
}

export interface HarvardRef {
  readonly lead: string;
  readonly rest: string;
}

export interface SlideMeta {
  readonly index: number;
  readonly shortTitle: string;
  readonly theme: "dark" | "light";
  readonly timing: string;
  readonly notes: readonly string[];
}

export const ROLES: readonly RoleItem[] = [
  {
    num: "01",
    tag: "GRAD ENTRY",
    studio: "Zynga (Take-Two)",
    role: "Technical Artist Intern",
    punch: "Asset integration, sprite VFX, lighting & Git.",
    topQuote: "\"Integrating art assets (2D/3D), animations, VFX & environment lighting.\"",
    topProof: "12 continuous WebGL2 zones, 69 VFX sheets, px_fast.py & 844 commits.",
    accent: "jade",
    url: "https://job-boards.greenhouse.io/zyngaearlycareers/jobs/6275160004",
    quotes: [
      "\"Integrating art assets (prefabs 2D and 3D), animations, VFX in the game.\"",
      "\"Ability in creating and managing game environment, lighting, optimizations.\"",
      "\"Ability to script in languages for relevant applications\" + \"Git and version control.\"",
    ],
    match: [
      "12 continuous WebGL2 zones integrated via TypeScript 7 & Vite 8.3 Rolldown.",
      "69 timed pixel VFX sheets + custom px_fast.py Python palette quantization.",
      "844 disciplined Git commits & 931 passing automated node:test checks.",
    ],
  },
  {
    num: "02",
    tag: "APAC VFX",
    studio: "Nex (Hong Kong)",
    role: "VFX Artist",
    punch: "Slashes, dashes, hitstop rhythm & lantern light.",
    topQuote: "\"Real-time visual effects (slashes, dashes) & environmental lighting.\"",
    topProof: "4-hit melee chain, burst dash, Q/E VFX, hitstop & Hoài Phố glow under 8 ms.",
    accent: "scarlet",
    url: "https://job-boards.greenhouse.io/nex/jobs/5432578008",
    quotes: [
      "\"Implement real-time visual effects (e.g., impact feedback, slashes, dashes).\"",
      "\"Collaborate with designers to amplify game feel, ensuring player actions are satisfying.\"",
      "\"Enhance environmental storytelling through lighting, VFX, and dynamic world elements.\"",
    ],
    match: [
      "Zhusha 4-hit melee chain (m1_1..m1_4), burst dash, Q skill burst & E bolt.",
      "69 dedicated VFX sheets (1,929 frames) tuned with hitstop & micro-screenshake.",
      "Planar water reflections, swaying Hoài Phố lanterns & depth fog under 8 ms.",
    ],
  },
  {
    num: "03",
    tag: "SEA AAA",
    studio: "Riot Games (SG)",
    role: "Rendering Tech Artist II",
    punch: "GLSL shaders, stylized lighting & GPU budgets.",
    topQuote: "\"GLSL shaders, stylized content pipelines & in-game memory budgets.\"",
    topProof: "Custom WebGL2 renderer, gl.NEAREST contract, p95 7.4-7.9 ms @ 60 Hz.",
    accent: "gold",
    url: "https://www.riotgames.com/en/work-with-us/job/8142698/rendering-technical-artist-ii-league-of-legends-contract-singapore",
    quotes: [
      "\"Read, write, and debug common real-time shader languages such as HLSL and GLSL.\"",
      "\"Understanding of stylized, hand-painted content pipelines and lighting direction.\"",
      "\"Manage in-game memory budgets, profile shader cost, and document artist workflows.\"",
    ],
    match: [
      "Custom WebGL2 / GLSL renderer (gl.ts) with KHR_parallel_shader_compile.",
      "Strict gl.NEAREST pixel-art material rules & 6-plane parallax depth haze.",
      "p95 = 7.4-7.9 ms @ 60 Hz headroom + A2 industry Making-Of documentation.",
    ],
  },
  {
    num: "04",
    tag: "CREATIVE WEB",
    studio: "Stripe Creative Lab",
    role: "Creative Engineer",
    punch: "Public interactive web graphics built from scratch.",
    topQuote: "\"Technically ambitious work: experimental sites, realtime graphics, games.\"",
    topProof: "Live playable browser world at dex.place with scroll-down site & 931 tests.",
    accent: "lagoon",
    url: "https://stripe.com/careers/listing/creative-engineer-stripe-creative-lab/8283782",
    quotes: [
      "\"A portfolio of technically ambitious work: experimental websites, realtime graphics, games.\"",
      "\"Independently building and shipping public-facing web experiences.\"",
      "\"High bar for performance, reliability, usability, and craft.\"",
    ],
    match: [
      "Live playable stylized browser game mounted directly at https://dex.place.",
      "Dual-layer architecture: playable Tesu on top + instant scroll-down portfolio.",
      "Zero external tracking, reduced-motion fallbacks & 931/931 automated tests.",
    ],
  },
];

export const PARALLAX_PLANES: readonly ParallaxPlane[] = [
  { id: "P0", label: "SKY", rate: "0.02x", shiftPx: -6, haze: "0% haze", role: "Sunlit clouds, sun & celestial horizon", color: "#1c9bef" },
  { id: "P1", label: "FAR", rate: "0.08x", shiftPx: -18, haze: "62% sky", role: "Colossal walker & distant karst ridges", color: "#5ab2a7" },
  { id: "P2", label: "MID", rate: "0.28x", shiftPx: -38, haze: "40% sky", role: "Mid-lake waterfalls & floating shrines", color: "#83ccbf" },
  { id: "P3", label: "BACK", rate: "0.62x", shiftPx: -64, haze: "17% depth", role: "Palace wings, timber rafters & arches", color: "#f3bd41" },
  { id: "P4", label: "PLAY", rate: "1.00x", shiftPx: -94, haze: "1:1 pixel", role: "Zhusha, 28/29 NPCs, collision & 69 VFX", color: "#ee4c31" },
  { id: "P5", label: "NEAR", rate: "1.35x", shiftPx: -130, haze: "30% ink", role: "Foreground reeds & bridge silhouettes", color: "#c9304f" },
];

export const SHOWCASE_TABS: readonly ShowcaseTab[] = [
  {
    id: "bout",
    label: "PRIZE COURT",
    img: "/presentation/shots/05_prize_court_bout.png",
    badge: "DOWNLOAD = BOUT",
    caption: "Ring Herald Bao's gong for a zero-loss boss clash before unlocking any download (28/29 cast live).",
  },
  {
    id: "hall",
    label: "HALL 1F",
    img: "/presentation/shots/04_hall_diegetic_stations.png",
    badge: "7 DIEGETIC STATIONS",
    caption: "Portfolio sections live as physical world furniture. Moon Gate frames the Prize Court gong outside.",
  },
  {
    id: "gallery",
    label: "2F ORIGINAL ART",
    img: "/presentation/shots/10_hall_long_gallery.png",
    badge: "100% NON-AI PAINTINGS",
    caption: "8 of my 9 original /gallery/ paintings hung diegetically along the Hall of Works 2F Long Gallery.",
  },
  {
    id: "combat",
    label: "COMBAT & VFX",
    img: "/presentation/shots/08_zhusha_combat_vfx.png",
    badge: "69 VFX SHEETS",
    caption: "4-hit melee, burst dash (K/X), Q/E skills with hitstop, screenshake & live lake reflections.",
  },
];

export const DEMO_STOPS: readonly DemoStop[] = [
  {
    num: "01",
    time: "0:00-0:35",
    label: "Kagami Opening & Water",
    href: "/",
    hint: "Ofuda drop, planar reflections & NEAREST scale",
    fallbackImg: "/presentation/shots/02_kagami_reflections.png",
  },
  {
    num: "02",
    time: "0:35-1:15",
    label: "Combat Feel & 69 VFX",
    href: "/tesu/?skip&at=catch",
    hint: "4-hit combo, K/X dash, Q/E & hitstop",
    fallbackImg: "/presentation/shots/08_zhusha_combat_vfx.png",
  },
  {
    num: "03",
    time: "1:15-1:55",
    label: "Hall of Works (1F + 2F)",
    href: "/tesu/?skip&at=hall-in",
    hint: "Press F on stations & view 2F Long Gallery",
    fallbackImg: "/presentation/shots/04_hall_diegetic_stations.png",
  },
  {
    num: "04",
    time: "1:55-2:25",
    label: "Prize Court Bout",
    href: "/tesu/?skip&at=court-gate",
    hint: "Ring Bao's gong for a zero-loss boss duel",
    fallbackImg: "/presentation/shots/05_prize_court_bout.png",
  },
  {
    num: "05",
    time: "2:25-3:00",
    label: "Hoài Phố & Legacy /world/",
    href: "/tesu/?skip&at=hoai-pho",
    hint: "Lagoon lanterns (20s) then Rosace pivot (15s)",
    fallbackImg: "/presentation/shots/06_hoaipho_lanterns.png",
  },
];

export const HARVARD_REFS_COL1: readonly HarvardRef[] = [
  { lead: "Akenine-Möller, T. et al. (2018)", rest: "Real-Time Rendering. 4th edn. Boca Raton, FL: CRC Press." },
  { lead: "British University Vietnam. (2026)", rest: "Artificial Intelligence Guidelines: Students. Hanoi: BUV Academic Quality Office." },
  { lead: "Fagerholt, E. and Lorentzon, M. (2009)", rest: "Beyond the HUD: User Interfaces for Increased Player Immersion in FPS Games. MSc thesis. Chalmers Univ. of Technology." },
  { lead: "Francis, B. (2021)", rest: "Eastward's creators share insights on making pixel art adventures. Game Developer, 11 Oct." },
  { lead: "Khronos Group. (2020)", rest: "WebGL KHR_parallel_shader_compile Extension Specification (Rev. 6). registry.khronos.org." },
  { lead: "Khronos Group. (2026)", rest: "WebGL 2.0 Specification. Ed. K. Gilbert. registry.khronos.org/webgl/specs/latest/2.0/." },
  { lead: "Lindgaard, G. et al. (2006)", rest: "'Attention web designers: You have 50 milliseconds to make a good first impression!', Behaviour & IT, 25(2), pp. 115-126." },
  { lead: "Nijman, J.W. (2013)", rest: "The Art of Screenshake [Video]. Control Conference / INDIGO." },
];

export const HARVARD_REFS_COL2: readonly HarvardRef[] = [
  { lead: "Perkins, M. et al. (2024)", rest: "'The Artificial Intelligence Assessment Scale (AIAS)', JUTLP, 21(6). doi: 10.53761/q3azde36." },
  { lead: "Pixpil. (2021)", rest: "Eastward [Video game]. London: Chucklefish." },
  { lead: "Simon, B. (2019)", rest: "Bruno Simon: Portfolio (case study). Medium, 13 Nov. Live: bruno-simon.com." },
  { lead: "Swink, S. (2009)", rest: "Game Feel: A Game Designer's Guide to Virtual Sensation. Burlington, MA: Morgan Kaufmann." },
  { lead: "Team Cherry. (2017)", rest: "Hollow Knight [Video game]. Adelaide: Team Cherry." },
  { lead: "thatgamecompany. (2012)", rest: "Journey [Video game]. San Mateo, CA: Sony Computer Entertainment." },
  { lead: "Vasseur, T. (2018)", rest: "Art Design Deep Dive: Using a 3D pipeline for 2D animation in Dead Cells. Game Developer, 24 Jan." },
  { lead: "Zimmerman, J., Forlizzi, J. and Evenson, S. (2007)", rest: "'Research through design as a method for interaction design research in HCI', ACM CHI '07, pp. 493-502." },
];

export const SLIDES_META: readonly SlideMeta[] = [
  {
    index: 1,
    shortTitle: "Cover",
    theme: "dark",
    timing: "0:00 - 0:20",
    notes: [
      "Welcome Primary & Second Supervisors. Student ID HAN30065224, BA (Hons) Games Art.",
      "Introduce Tesu / dex.place: a playable stylized 2D pixel-art browser world mounted directly on top of a portfolio.",
      "Pacing: ~12.5 minutes including a 3-minute live demo, leaving ~7.5 minutes for Q&A inside the 20-min slot.",
    ],
  },
  {
    index: 2,
    shortTitle: "50ms Problem",
    theme: "light",
    timing: "0:20 - 1:20",
    notes: [
      "Hook for 2nd Supervisor: Lindgaard et al. (2006) prove first impressions form in 50 ms, echoing the Module Handbook's 'opening moments' thesis.",
      "Evaluative Game Art problem: balancing atmospheric 2D art direction, lighting, and crisp NEAREST pixel integrity against strict 60 Hz WebGL2 browser budgets.",
      "Recruiter safety net: live Tesu greets visitors on top; scrolling down reveals a clean conventional portfolio immediately.",
    ],
  },
  {
    index: 3,
    shortTitle: "Target Roles",
    theme: "dark",
    timing: "1:20 - 2:15",
    notes: [
      "4 live verified career targets across the ladder (hover or press 1-4 for inline match; click or press P for verbatim quotes & live URLs from Proposal §2).",
      "Grad Tech Art: Zynga Intern -> APAC VFX: Nex HK -> SEA AAA Shaders: Riot Games SG -> Creative Web: Stripe Creative Lab.",
    ],
  },
  {
    index: 4,
    shortTitle: "Research & Benchmarks",
    theme: "light",
    timing: "2:15 - 3:30",
    notes: [
      "Cover Module 8 Slide 22/24: researched across ACM CHI, Behaviour & IT, GDC Vault, Game Developer postmortems & Khronos WebGL2 specs using search terms '3D-to-pixel', '2D lighting', 'diegetic UI'.",
      "Research through Design (Zimmerman, Forlizzi & Evenson, 2007) with objective non-human evaluation (telemetry + visual parity + critique -> Ethics Disclaimer safe, 0 participants, 0 web analytics).",
      "Walk 4 comparable works: what we took AND what we altered for Tesu (Bruno Simon, Hollow Knight, Eastward, Journey).",
    ],
  },
  {
    index: 5,
    shortTitle: "The Big Pivot",
    theme: "dark",
    timing: "3:30 - 4:35",
    notes: [
      "Drag the interactive Before/After slider live (or press [ / ]) contrasting Sep's Legacy Rosace (/world/) against Oct 12's continuous Tesu (/tesu/).",
      "Workflow suitability (Module 8 Slide 24/26): tested Vasseur's (2018) Dead Cells 3D-to-pixel pipeline across 162 Blender scenes & 21 rooms; downsampling muddied silhouettes and slow re-bakes stalled a solo artist.",
      "Also note: third-party MMD head mesh from legacy Rosace test stays quarantined & excluded from A3.",
    ],
  },
  {
    index: 6,
    shortTitle: "60 Hz WebGL2",
    theme: "dark",
    timing: "4:35 - 5:50",
    notes: [
      "Technical Art highlight: click P0-P5 planes (or press 1-6) live to inspect the 6-plane dolly parallax stack & haze falloff.",
      "Technical craft (Akenine-Möller et al., 2018; Khronos Group, 2020, 2026): px_fast.py palette lock, hardware gl.NEAREST, Web Worker 256x256 plate streaming, KHR_parallel_shader_compile -> p95 = 7.4-7.9 ms @ 60 Hz & 931/931 tests.",
      "Press P for the BUV 2026 AI Disclosure popup (British University Vietnam, 2026; Perkins et al., 2024) or D for the full pipeline diagram.",
    ],
  },
  {
    index: 7,
    shortTitle: "12 Regions",
    theme: "dark",
    timing: "5:50 - 6:40",
    notes: [
      "Walk the single 480x330 H continuous coordinate space (0 room-load cuts) from Opening Sky -> Kagami -> Ink Palace & Hall (7 stations) -> Prize Court -> Shiraito -> Hoài Phố -> Shanshui -> Tsuji -> Yuemen.",
      "Press 1-3 to zoom any regional vista (Opening Sky, Gate Road, Hoài Phố) or Z for the full 12-zone schematic.",
    ],
  },
  {
    index: 8,
    shortTitle: "Art & Download=Bout",
    theme: "light",
    timing: "6:40 - 7:35",
    notes: [
      "Press 1-4 (or click tabs) live: Prize Court ('Download = Bout' zero-loss boss clash), Hall 1F (7 diegetic stations, Fagerholt & Lorentzon, 2009), Hall 2F Long Gallery (8 of 9 original non-AI paintings!), and Combat/69 VFX (Swink, 2009; Nijman, 2013).",
      "Highlight honestly that 28/29 cast NPCs are art-complete; only the Champion Dragon upgrade remains for Spring.",
    ],
  },
  {
    index: 9,
    shortTitle: "LIVE DEMO",
    theme: "dark",
    timing: "7:35 - 10:35",
    notes: [
      "3-MINUTE LIVE WALKTHROUGH: Launch stops 01-05 cleanly in browser tabs (hover any stop to preview). Stick strictly to these 5 clean SFW stops.",
      "CONTROLS REMINDER: Use K or X to dash (never rapid Shift to avoid Sticky Keys). Use J/Z melee, Q skill, E bolt, F interact; stay inside the red ropes during Prize Court bout.",
      "Finish with ~20s in Hoài Phố lagoon reflections + ~15s in legacy /world/ Rosace to prove why we pivoted. Fallback stills modal ready if Teams lags.",
    ],
  },
  {
    index: 10,
    shortTitle: "Progress vs Plan",
    theme: "dark",
    timing: "10:35 - 11:25",
    notes: [
      "Own production cadence transparently: 844 verified commits on origin/main synced with the 4-sheet module Gantt Chart.",
      "Sep Rosace (33) -> Oct 12 pivot & W43 peak sprint (685; 406 in W43) -> honest Nov pause for other modules (0) -> Dec recovery (126 commits, r67 polish waves, 931/931 tests green).",
      "Press 1 to open full Kanban poster or 2 to zoom Sem 1 Gantt.",
    ],
  },
  {
    index: 11,
    shortTitle: "Sem 2 & Contingencies",
    theme: "light",
    timing: "11:25 - 12:30",
    notes: [
      "Module 8 Slide 27 checklist: Sem 2 Gantt (Jan 11 - May 15, Tet Feb 4-12 break, Offline A3 Freeze Apr 9; press Z to zoom), 38/38 tracked assets (28/29 NPCs), contingencies, and Further Sem 2 Research.",
      "Core binding contract stays tight: Champion Dragon boss (29/29), Palace/Hall r5 polish, self-contained HAN30065224_arte.7z + Output Media, and 2,500w Making-Of PDF.",
      "Stretch & safety: optional R-ult stays strictly non-binding; AI base plates can be replaced with pure Tier-1 art if AIAS requires it.",
    ],
  },
  {
    index: 12,
    shortTitle: "References & Q&A",
    theme: "dark",
    timing: "12:30 - 20:00",
    notes: [
      "Close cleanly: 'Thanks for playing. Happy to take questions and talk Sem 2!' (~7.5 min left for Q&A).",
      "Confirm Sem 2 AIAS tier, Ethics Disclaimer non-human evaluation scope, and folding review feedback into the final archive.",
    ],
  },
];
