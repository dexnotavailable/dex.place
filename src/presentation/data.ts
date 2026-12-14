export interface GameRefCard {
  readonly title: string;
  readonly cite: string;
  readonly takeaway: string;
  readonly img: string;
  readonly accent: string;
}

export const GAME_REFS: readonly GameRefCard[] = [
  {
    title: "Nine Sols",
    cite: "Red Candle Games (2024)",
    takeaway: "Taoist ink-fantasy & sharp combat rhythm.",
    img: "/presentation/refs/ref_nine_sols.jpg",
    accent: "#c9304f",
  },
  {
    title: "Hollow Knight",
    cite: "Team Cherry (2017); Fagerholt & Lorentzon (2009)",
    takeaway: "Snappy movement & zero-clutter diegetic UI.",
    img: "/presentation/refs/ref_hollow_knight.jpg",
    accent: "#12549c",
  },
  {
    title: "Eastward",
    cite: "Pixpil (2021); Francis (2021)",
    takeaway: "Crisp 1:1 pixel art + warm dynamic lighting.",
    img: "/presentation/refs/ref_eastward.jpg",
    accent: "#b45309",
  },
  {
    title: "Journey",
    cite: "thatgamecompany (2012)",
    takeaway: "Giant architectural scale & quiet mist.",
    img: "/presentation/refs/ref_journey.jpg",
    accent: "#0b7258",
  },
  {
    title: "Dead Cells",
    cite: "Motion Twin (2018); Vasseur (2018)",
    takeaway: "Why I tested 3D-to-pixel bakes first.",
    img: "/presentation/refs/ref_dead_cells.jpg",
    accent: "#574b66",
  },
];

export interface ScenePass {
  readonly step: string;
  readonly title: string;
  readonly note: string;
  readonly img: string;
  readonly accent: string;
}

export interface DemoStop {
  readonly num: string;
  readonly label: string;
  readonly href: string;
  readonly previewImg: string;
  readonly caption: string;
}

export interface StudioRole {
  readonly studio: string;
  readonly role: string;
  readonly skill: string;
  readonly accent: string;
}

export interface StoryStep {
  readonly month: string;
  readonly title: string;
  readonly detail: string;
  readonly accent: string;
}

export interface HarvardRef {
  readonly lead: string;
  readonly rest: string;
}

export interface SlideMeta {
  readonly index: number;
  readonly shortTitle: string;
  readonly timing: string;
  readonly notes: readonly string[];
}

export const SCENE_PASSES: readonly ScenePass[] = [
  {
    step: "PASS 01",
    title: "Sky & Far Mist",
    note: "P0 sky, sun & P1 far karst",
    img: "/presentation/breakdowns/scene_p1_unlit_silhouette.png",
    accent: "#574b66",
  },
  {
    step: "PASS 02",
    title: "Mid & Architecture",
    note: "P2 waterfalls & P3 structures",
    img: "/presentation/breakdowns/scene_p2_bounds_wireframe.png",
    accent: "#12549c",
  },
  {
    step: "PASS 03",
    title: "Play Plane & Colliders",
    note: "P4 jetty, cast & live hitboxes",
    img: "/presentation/breakdowns/scene_p3_water_reflection_zoom.png",
    accent: "#0b7258",
  },
  {
    step: "PASS 04",
    title: "Reflections & Final",
    note: "Water ripples, fog & P5 reeds",
    img: "/presentation/breakdowns/scene_p4_final_lit.png",
    accent: "#c9304f",
  },
];

export const DEMO_STOPS: readonly DemoStop[] = [
  {
    num: "01",
    label: "Opening",
    href: "/",
    previewImg: "/presentation/shots/02_kagami_reflections.png",
    caption: "Ofuda plunge into Kagami Lake: 3-slice water reflections and scroll-down portfolio",
  },
  {
    num: "02",
    label: "Hall of Works",
    href: "/tesu/?skip&at=hall-in",
    previewImg: "/presentation/shots/04_hall_diegetic_stations.png",
    caption: "Diegetic portfolio stations on 1F + eight original non-AI paintings in 2F Long Gallery",
  },
  {
    num: "03",
    label: "Prize Court Boss",
    href: "/tesu/?skip&at=court-gate",
    previewImg: "/presentation/shots/05_prize_court_bout.png",
    caption: "Ring Bao's gong to fight the Round 68 Imperial Guardian Lion for your downloads",
  },
  {
    num: "04",
    label: "Hoài Phố",
    href: "/tesu/?skip&at=hoai-pho",
    previewImg: "/presentation/shots/06_hoaipho_lanterns.png",
    caption: "Hội An inspired lantern bridge and warm wet mirror lagoon reflections",
  },
  {
    num: "05",
    label: "Old Rosace",
    href: "/world/",
    previewImg: "/presentation/shots/09_legacy_rosace_world.png",
    caption: "Legacy September Blender-baked prototype kept live to show why we pivoted",
  },
];

export const STUDIO_ROLES: readonly StudioRole[] = [
  {
    studio: "Zynga (Take-Two)",
    role: "Technical Artist Intern",
    skill: "Sprite integration, VFX sheets, lighting & Git discipline.",
    accent: "#0b7258",
  },
  {
    studio: "Nex (Hong Kong)",
    role: "VFX Artist",
    skill: "Combat slashes, dashes, hitstop rhythm & lantern glow.",
    accent: "#c9304f",
  },
  {
    studio: "Riot Games (SG)",
    role: "Rendering Tech Artist",
    skill: "Stylized pixel lighting, water shaders & 60 FPS budgets.",
    accent: "#b45309",
  },
  {
    studio: "Stripe Creative Lab",
    role: "Creative Engineer",
    skill: "Playable browser world mounted over a real public site.",
    accent: "#12549c",
  },
];

export const STORY_STEPS: readonly StoryStep[] = [
  {
    month: "SEP",
    title: "21 Blender rooms (pain)",
    detail: "Tested 3D-to-pixel room bakes in Rosace. One edit took an hour.",
    accent: "#574b66",
  },
  {
    month: "OCT",
    title: "Scrapped it, built Tesu",
    detail: "Oct 12 pivot to one continuous 12-zone pixel world with locked palette.",
    accent: "#c9304f",
  },
  {
    month: "NOV",
    title: "Other modules held me hostage",
    detail: "Zero repo commits while finishing parallel semester coursework.",
    accent: "#b45309",
  },
  {
    month: "DEC",
    title: "Live world + Lion boss",
    detail: "Shipped rippled water, 100% pixel HUD, Hall 2F gallery & Lion duel.",
    accent: "#0b7258",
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
  { lead: "Motion Twin. (2018)", rest: "Dead Cells [Video game]. Bordeaux: Motion Twin." },
  { lead: "Nijman, J.W. (2013)", rest: "The Art of Screenshake [Video]. Control Conference / INDIGO." },
];

export const HARVARD_REFS_COL2: readonly HarvardRef[] = [
  { lead: "Perkins, M. et al. (2024)", rest: "'The Artificial Intelligence Assessment Scale (AIAS)', JUTLP, 21(6). doi: 10.53761/q3azde36." },
  { lead: "Pixpil. (2021)", rest: "Eastward [Video game]. London: Chucklefish." },
  { lead: "Red Candle Games. (2024)", rest: "Nine Sols [Video game]. Taipei: Red Candle Games." },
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
    timing: "0:00 - 0:25",
    notes: [
      "Welcome assessors. Student ID HAN30065224, BA (Hons) Games Art.",
      "Introduce dex.place - Tesu: a playable 2D pixel-art world mounted directly on top of a working portfolio site.",
      "Pacing: ~12.5 minutes total including a 3-minute live demo, leaving ~7.5 minutes for Q&A.",
    ],
  },
  {
    index: 2,
    shortTitle: "Why a Game Portfolio",
    timing: "0:25 - 1:25",
    notes: [
      "Open with Lindgaard et al. (2006): visitors judge visual appeal in 50 ms, echoing the Module Handbook's 'opening moments' hook.",
      "Inspired by Bruno Simon (2019), the top of dex.place drops you straight into playable Kagami Lake; scrolling down reveals a normal portfolio immediately for busy recruiters.",
    ],
  },
  {
    index: 3,
    shortTitle: "Visual References",
    timing: "1:25 - 2:30",
    notes: [
      "Walk all 5 real visual benchmarks directly on screen: Nine Sols (Red Candle Games, 2024) for Taoist ink-fantasy & combat rhythm; Hollow Knight (Team Cherry, 2017; Fagerholt & Lorentzon, 2009) for movement & diegetic UI.",
      "Eastward (Pixpil, 2021; Francis, 2021) for 1:1 pixel lighting; Journey (thatgamecompany, 2012) for architectural scale & mist; Dead Cells (Motion Twin, 2018; Vasseur, 2018) for why I tested 3D-to-pixel first before pivoting.",
    ],
  },
  {
    index: 4,
    shortTitle: "Scene Layer by Layer",
    timing: "2:30 - 3:45",
    notes: [
      "Walk all 4 real live tesu engine passes of the exact same camera frame (Khronos Group, 2020; 2026):",
      "Pass 01 Sky & Far Mist (P0-P1) -> Pass 02 Mid & Architecture (P2-P3) -> Pass 03 Play Plane & Real Colliders (P4 jetty, Zhusha & NPC bounds) -> Pass 04 Water Reflections, Ripples, Fog & P5 Foreground.",
    ],
  },
  {
    index: 5,
    shortTitle: "Water Under a Microscope",
    timing: "3:45 - 4:50",
    notes: [
      "Visual macro breakdown of the Round 68 water shader (Akenine-Möller et al., 2018).",
      "Left zoom shows Kagami's 3-octave pixel-sliced horizontal ripples + waterline foam meniscus; right zoom shows Hoài Phố's glowing lantern streaks.",
      "Cheap sliced pixel offsets fool the eye at 60 FPS without melting a browser laptop.",
    ],
  },
  {
    index: 6,
    shortTitle: "Rosace -> Tesu Pivot",
    timing: "4:50 - 6:00",
    notes: [
      "Drag the interactive Before/After wipe slider live (or press [ and ]) comparing September's Legacy Rosace (/world/) against October 12's continuous Tesu.",
      "Tested Vasseur's (2018) Dead Cells 3D-to-pixel Blender workflow across 21 rooms; every edit required slow re-bakes and muddied silhouettes. Pivoting to a single continuous pixel world saved the project.",
      "Note: the old MMD head test stays quarantined in legacy /world/ and completely excluded from A3.",
    ],
  },
  {
    index: 7,
    shortTitle: "Hitboxes, Boss & Art",
    timing: "6:00 - 7:15",
    notes: [
      "Walk all 3 visual panels left-to-right (nothing hidden behind tabs):",
      "1. Real Zhusha m1_3 anticipation -> smear -> impact frames with attack/hurtbox bounds overlaid (Swink, 2009; Nijman, 2013).",
      "2. Brand-new Round 68 Imperial Guardian Lion Boss + 10-pip pixel HP bar: 'Download = Bout' zero-loss clash.",
      "3. Hall 2F Long Gallery hanging 8 of my 9 original non-AI paintings diegetically inside the game.",
    ],
  },
  {
    index: 8,
    shortTitle: "Live Demo (3 Min)",
    timing: "7:15 - 10:15",
    notes: [
      "3-MINUTE LIVE WALKTHROUGH: Hover any button to preview, click to open in a fresh tab (Opening -> Hall of Works -> Prize Court Boss -> Hoài Phố -> Old Rosace).",
      "Controls reminder: use K (not Shift!) to dash so Windows Sticky Keys never pops up; keep melee inside the red Prize Court ropes during the Lion bout.",
      "Never press R (unmapped) and stay strictly on these 5 clean SFW stops.",
    ],
  },
  {
    index: 9,
    shortTitle: "Industry & Tooling",
    timing: "10:15 - 11:20",
    notes: [
      "Connect the art & pipeline directly to 4 verified live target roles (Zynga, Nex, Riot Games SG, Stripe Creative Lab; verbatim listings in Proposal §2).",
      "State methodology clearly: Research through Design (Zimmerman, Forlizzi & Evenson, 2007) with 0 human participants and 0 web tracking (Ethics Disclaimer compliant).",
      "Transparent BUV 2026 AI disclosure (British University Vietnam, 2026; Perkins et al., 2024): shaders, pixel rules, VFX & 9 gallery paintings are student-authored; AI-assisted base plates/pose takes are disclosed and swappable.",
    ],
  },
  {
    index: 10,
    shortTitle: "Progress & Sem 2",
    timing: "11:20 - 12:25",
    notes: [
      "Tell the honest production story cleanly without burying assessors in charts: Sep Rosace pain -> Oct pivot to Tesu -> Nov pause for parallel module deadlines -> Dec Round 68 polish & Lion boss.",
      "Outline the 3 clear Semester 2 commitments: finish Champion Dragon boss & final zone polish (28/29 -> 29/29), freeze standalone offline A3 zip in April, and write the 2,500-word visual Making-Of art book.",
      "Mention that the full 4-sheet Gantt chart and 38-asset Kanban tracker are included in the submission zip.",
    ],
  },
  {
    index: 11,
    shortTitle: "References & Q&A",
    timing: "12:25 - 20:00",
    notes: [
      "All 18/18 Staffordshire Harvard references matched 1-to-1 with S2-S10.",
      "Open the floor for questions and Semester 2 feedback (~7.5 minutes remaining).",
      "Key alignment points: confirm Sem 2 AIAS boundary, non-human evaluation scope, and folding review feedback into the Friday archive.",
    ],
  },
];
