// Projects on the landing and their pages, in Dex's order.
//   YUKI      the flagship Windows local-first AI workspace (v0.8.0-beta.2, https://yukiai.app)
//   dex.place this interactive 2D pixel world (Tesu) and static portfolio website
// Visuals: official non-AI project art & real screenshots only — YUKI uses its official Blender snow-cube render and
// real desktop workspace screenshot (/site/yuki/*); dex.place uses a real in-world Tesu screenshot
// (/site/cards/dex-place/tesu-shot.webp). No raw AI art.
// Download state comes from data/downloads.ts so a release updates in one place.

import type { IconName } from "../pixels.ts";
import { yukiFacts } from "./yuki.ts";

export type Tone = "yellow" | "mint" | "magenta" | "cyan" | "ink" | "paper";

export interface ProjectFact {
  readonly icon: IconName;
  readonly text: string;
}

/** A real official artwork or screenshot used for a project's banner, hero window, or card. */
export interface ProjectShot {
  readonly src: string;
  readonly srcset?: string;
  readonly sizes?: string;
  readonly w: number;
  readonly h: number;
  /** CSS object-position focal point (default "50% 50%"). */
  readonly pos?: string;
  /** Crisp nearest-neighbour rendering for pixel-art world screenshots. */
  readonly pixelated?: boolean;
}

export interface Project {
  readonly id: string;
  readonly name: string;
  /** One factual line (landing banner, project page, downloads block). */
  readonly line: string;
  /** Platform chip. */
  readonly platform: string;
  /** Short factual tags shown on the banner (no hype). */
  readonly tags?: readonly string[];
  /** Optional external homepage link (YUKI: https://yukiai.app). */
  readonly site?: { readonly href: string; readonly label: string };
  /** Short facts for the project page. */
  readonly facts: readonly ProjectFact[];
  /** The project's doc on this site (or its own install guide). */
  readonly docs: { readonly href: string; readonly label: string };
  /** The hero accent of its banner/card. */
  readonly tone: Tone;
  /** The character or place label for vertical chrome. */
  readonly hero: string;
  /** The project's visual (official render / real screenshot). */
  readonly art: CardArt;
  /** Its own page outside /projects/ (YUKI: /yuki/), in place of /projects/<id>/. */
  readonly page?: string;
  /** Its weight in the list: the lead banner, or a smaller one below it. */
  readonly size?: "lead" | "minor";
}

export interface CardArt {
  readonly w: number;
  readonly h: number;
  readonly layers: number;
  readonly standin: boolean;
  /** Alt text where the visual is presented as a picture (project page). */
  readonly alt?: string;
  /** Honest source credit. */
  readonly credit?: string;
  /** Optional layered rig (kept for cardrig unit compatibility). */
  readonly rig?: boolean;
  /** Code-drawn fallback stage. */
  readonly code?: "yuki";
  /** Primary official art / screenshot inside the hero window and project cards. */
  readonly shot?: ProjectShot;
  /** Wide official backdrop image for the project banner strip. */
  readonly backdrop?: ProjectShot;
}

export const projectHref = (p: Project): string => p.page ?? `/projects/${p.id}/`;

export const projects: readonly Project[] = [
  {
    id: "yuki",
    name: "YUKI",
    line: "AI that is yours. All in one, built for design.",
    platform: "Windows · Web",
    tags: ["Creative Studios", "Local + Cloud", "Pay-once Packs"],
    facts: yukiFacts().map((f) => ({ icon: f.icon, text: f.text })),
    docs: { href: "/docs/yuki/", label: "YUKI docs" },
    tone: "cyan",
    hero: "Yuki",
    art: {
      w: 720,
      h: 900,
      layers: 0,
      standin: false,
      shot: {
        src: "/site/yuki/cube-portrait.webp",
        w: 720,
        h: 900,
        pos: "54% 52%",
      },
      backdrop: {
        src: "/site/yuki/app-workspace.webp",
        w: 1440,
        h: 900,
        pos: "52% 45%",
      },
      credit: "Official YUKI 3D snow-cube render and Windows desktop app screenshot",
      alt: "Official YUKI snow-cube 3D render: a frosted dark cube in sunlit snow displaying Yuki's portrait, paired with the YUKI desktop workspace.",
    },
    page: "/yuki/",
    size: "lead",
  },
  {
    id: "dex-place",
    name: "dex.place",
    line: "An interactive 2D pixel world on top, with this portfolio site underneath.",
    platform: "Web · Canvas",
    tags: ["2D Pixel World", "Static Site", "Illustrations"],
    facts: [
      { icon: "grid", text: "A 2D side-view pixel world (Tesu) built on HTML5 Canvas with custom procedural painters, clouds, water reflections, and parallax." },
      { icon: "download", text: "A complete prerendered website underneath: every file, doc, gallery piece, and devlog works directly with no game or sign-in in the way." },
      { icon: "frame", text: "Justified multi-resolution illustration gallery with responsive WebP sets, a click-in viewer, and keyboard navigation." },
      { icon: "heart", text: "In-browser VietQR donation generator and a markdown docs/devlog pipeline with spoiler-blurred NSFW safeguards." },
    ],
    docs: { href: "/docs/about-dex-place/", label: "About dex.place" },
    tone: "magenta",
    hero: "Tesu",
    art: {
      w: 1600,
      h: 900,
      layers: 0,
      standin: false,
      shot: {
        src: "/site/cards/dex-place/tesu-shot.webp",
        w: 1600,
        h: 900,
        pos: "84% 48%",
        pixelated: true,
      },
      backdrop: {
        src: "/site/cards/dex-place/tesu-shot.webp",
        w: 1600,
        h: 900,
        pos: "34% 46%",
        pixelated: true,
      },
      credit: "Real in-world screenshot of Tesu on dex.place",
      alt: "Wide pixel-art screenshot of Tesu on dex.place: floating pagoda islands, karst cliffs, waterfalls, and the dark-roofed palace.",
    },
    size: "minor",
  },
];
