// Projects on the landing and their pages, in Dex's order.
//   YUKI      the flagship Windows local-first AI workspace (v0.8.0-beta.2, https://yukiai.app)
//   dex.place this interactive 2D pixel world (Tesu) and static portfolio website
// Visuals: official non-AI project art & real screenshots only — YUKI uses its official Blender snow-cube render
// (/site/yuki/*); dex.place uses a real in-world Tesu screenshot
// (/site/cards/dex-place/tesu-shot.webp). No raw AI art.
// Download state comes from data/downloads.ts so a release updates in one place.

import type { IconName } from "../pixels.ts";
import { yukiFacts } from "./yuki.ts";

export type Tone = "yellow" | "mint" | "magenta" | "cyan" | "indigo" | "ink" | "paper";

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
    line: "AI that is yours, built for design.",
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
      // no backdrop (r022d, D04): the app screenshot behind the copy read as a ghost UI and a second YUKI logo
      credit: "Official YUKI 3D snow-cube render",
      alt: "Official YUKI snow-cube 3D render: a frosted dark cube in sunlit snow displaying Yuki's portrait.",
    },
    page: "/yuki/",
    size: "lead",
  },
  {
    id: "dex-place",
    name: "dex.place",
    line: "A pixel world on top, this site underneath.",
    platform: "Web · Canvas",
    tags: ["2D Pixel World", "Static Site", "Illustrations"],
    facts: [
      { icon: "grid", text: "Tesu, a side-view pixel world painted live in your browser." },
      { icon: "download", text: "A full website underneath that works without ever touching the game." },
      { icon: "frame", text: "A gallery of illustrations you can click into and page through." },
      { icon: "heart", text: "Docs, devlogs and a VietQR donate page, with NSFW posts blurred until you choose." },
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
        pos: "54% 44%",
        pixelated: true,
      },
      backdrop: {
        src: "/site/cards/dex-place/kagami-shot.webp",
        w: 1600,
        h: 900,
        pos: "50% 30%",
        pixelated: true,
      },
      credit: "Real in-world screenshot of Tesu on dex.place",
      alt: "Wide pixel-art screenshot of Tesu on dex.place: floating pagoda islands, karst cliffs, waterfalls, and the dark-roofed palace.",
    },
    size: "minor",
  },
];
