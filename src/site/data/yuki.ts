// YUKI's page (/yuki/): current truth as of Dec 2026 (v0.8.0-beta.2, https://yukiai.app).
// Every line follows CANON.md and YUKI's brand/copy rules: plain, honest, no hype, no underlying model/provider/host
// names, and no adult or "uncensored" wording.
// The release itself (version, file, size, SHA-256) lives in data/downloads.ts YUKI_RELEASE.

import type { IconName } from "../pixels.ts";

export const YUKI_LINE = "A local-first AI workspace for Windows.";

/** Official YUKI website and PayPal pack checkout anchor. */
export const YUKI_SITE_URL = "https://yukiai.app";
export const YUKI_PACKS_URL = "https://yukiai.app/#packs";

export interface YukiFact {
  readonly icon: IconName;
  readonly title: string;
  readonly text: string;
}

/** Real shipped workspace capabilities (Dec 2026 desktop + web + Android companion). */
export const YUKI_FACTS: readonly YukiFact[] = [
  {
    icon: "frame",
    title: "Built-in creative studios",
    text: "Dex Browser, Paint with pen pressure and tilt, a Video Editor, a 3D and VRM studio, and a DAW with plugin support, all inside one workspace.",
  },
  {
    icon: "grid",
    title: "Library and Flows",
    text: "An Eagle-style Library with full undo for every asset you make, plus visual Flows for repeatable multi-step work.",
  },
  {
    icon: "window",
    title: "Any task on your PC",
    text: "Files, the shell, desktop apps, and the built-in browser. Talk to Yuki while helper agents handle long tasks in the background.",
  },
  {
    icon: "cards",
    title: "Local and cloud models",
    text: "Run local models on your own PC free forever, or switch to cloud models with pay-once credits. Every model stays open to anyone with credits.",
  },
  {
    icon: "sparkle",
    title: "Folders, search and voice",
    text: "Keep work tidy with chat folders and cross-chat search, speak hands-free with built-in voice, and pick up from the Android companion or the web.",
  },
  {
    icon: "heart",
    title: "Your machine, your data",
    text: "The desktop app runs on your own PC, and your chats stay there unless you pick a cloud model. No ads, no tracking cookies, nothing sold.",
  },
];

export const yukiFacts = (): readonly YukiFact[] => YUKI_FACTS;

/** Official screenshots showcased on /yuki/ (lightweight WebP under /site/yuki/). */
export interface YukiShot {
  readonly id: string;
  readonly src: string;
  readonly w: number;
  readonly h: number;
  readonly label: string;
  readonly caption: string;
  readonly alt: string;
}

export const YUKI_SHOTS: readonly YukiShot[] = [
  {
    id: "workspace",
    src: "/site/yuki/app-workspace.webp",
    w: 1440,
    h: 900,
    label: "Desktop workspace",
    caption: "YUKI for Windows with studio dock, tabbed chats, and quick mode switcher.",
    alt: "Screenshot of the YUKI Windows desktop app showing the dark workspace, studio sidebar, chat tabs, and composer bar.",
  },
  {
    id: "site",
    src: "/site/yuki/site-hero.webp",
    w: 1280,
    h: 800,
    label: "yukiai.app",
    caption: "The official YUKI website pairing the live app preview with the 3D snow-cube scene.",
    alt: "Screenshot of the yukiai.app homepage with the YUKI lockup, live desktop preview, and Blender snow-cube visual.",
  },
  {
    id: "packs",
    src: "/site/yuki/site-packs.webp",
    w: 1280,
    h: 800,
    label: "Pay-once packs",
    caption: "Standard, Pro, and Ultra credit packs with no recurring subscriptions.",
    alt: "Screenshot of the yukiai.app Packs section showing Standard, Pro, and Ultra pay-once credit packs.",
  },
];

/** A class of PC and the local setup YUKI's first run picks for it. */
export interface YukiTier {
  readonly rank: "S" | "A" | "B" | "C" | "D";
  readonly name: string;
  readonly pc: string;
  readonly gets: string;
  readonly tone: "cyan" | "mint" | "yellow" | "magenta" | "paper";
}

export const YUKI_TIERS: readonly YukiTier[] = [
  {
    rank: "S", name: "Big rig", tone: "magenta",
    pc: "An NVIDIA card with 24 GB of graphics memory, and 64 GB of RAM.",
    gets: "Runs the largest local models, pictures, video, and audio right on this PC.",
  },
  {
    rank: "A", name: "Big card", tone: "cyan",
    pc: "An NVIDIA card with 20 GB or more, and 32 GB of RAM.",
    gets: "Runs capable local models, pictures, and video on this PC.",
  },
  {
    rank: "B", name: "Gaming PC", tone: "mint",
    pc: "An NVIDIA card with 12 GB or more, like an RTX 3060 12 GB.",
    gets: "Makes pictures locally and runs a compact local brain when RAM allows, with cloud credits anytime.",
  },
  {
    rank: "C", name: "Smaller card", tone: "yellow",
    pc: "An NVIDIA card with 8 GB or more.",
    gets: "Makes pictures locally and runs a compact local brain with enough RAM, or uses cloud credits.",
  },
  {
    rank: "D", name: "Any other PC", tone: "paper",
    pc: "A 6 GB card, AMD or Intel graphics, or integrated graphics.",
    gets: "A 6 GB NVIDIA card with 16 GB of RAM still runs a compact local brain. Any PC can use cloud models with credit packs.",
  },
];

export const YUKI_TIERS_NOTE = "YUKI checks your PC on first run and offers a local setup that fits it. Models on your own PC stay free forever; cloud models work on any Windows 10 or 11 PC.";

export const YUKI_TIERS_LIVE = true;

/** YUKI on the web: served at yukiai.app and mirrored on dex.place/yuki/app/. */
export const YUKI_WEB = {
  href: "/yuki/app/",
  label: "YUKI on the web",
  siteUrl: YUKI_SITE_URL,
  siteLabel: "yukiai.app",
  text: "runs in any browser as a remote for YUKI on your PC or with cloud credits.",
} as const;

export const YUKI_NEEDS = "For Windows 10 or 11, 64-bit.";

// ------------------------------------------------------------------ pay-once credit packs, sales terms, contact

/**
 * The single public contact address for YUKI (matches YUKI packages/cloud/config/contact.json).
 * Written once here and imported everywhere else.
 */
export const YUKI_CONTACT_EMAIL = "dex@yukiai.app";

export type YukiPackId = "standard" | "pro" | "ultra";

export interface YukiPack {
  readonly id: YukiPackId;
  readonly name: string;
  readonly icon: IconName;
  readonly tone: "cyan" | "magenta" | "scarlet";
  /** Whole USD, first purchase (includes YUKI for PC). */
  readonly priceUsd: number;
  /** Whole USD, top-up for people who already own the app. */
  readonly topUpUsd: number;
  /** Total credits granted. */
  readonly credits: number;
  /** Bonus credit percent (0 for none). */
  readonly bonusPct: number;
  /** Typical hours of agent work. */
  readonly hours: number;
  /** Typical everyday chats. */
  readonly chats: number;
  /** Highlighted recommended pack. */
  readonly pick?: true;
  readonly includes: readonly string[];
}

export const YUKI_PACKS_EXPIRY_MONTHS = 12;

export const YUKI_PACKS_INTRO = "Pay once with PayPal on yukiai.app. No subscriptions, nothing renews. Your first pack includes YUKI for Windows, yours to keep.";

export const YUKI_PACKS: readonly YukiPack[] = [
  {
    id: "standard",
    name: "Standard",
    icon: "star",
    tone: "cyan",
    priceUsd: 10,
    topUpUsd: 5,
    credits: 5000,
    bonusPct: 0,
    hours: 6,
    chats: 1500,
    includes: [
      "YUKI for your PC, yours to keep",
      "Every model, pay as you go",
      "Models on your own PC are free forever",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    icon: "sparkle",
    tone: "magenta",
    priceUsd: 25,
    topUpUsd: 20,
    credits: 23000,
    bonusPct: 15,
    hours: 26,
    chats: 7000,
    pick: true,
    includes: [
      "YUKI for your PC, yours to keep",
      "Every model, pay as you go",
      "Models on your own PC are free forever",
    ],
  },
  {
    id: "ultra",
    name: "Ultra",
    icon: "cards",
    tone: "scarlet",
    priceUsd: 55,
    topUpUsd: 50,
    credits: 65000,
    bonusPct: 30,
    hours: 75,
    chats: 20000,
    includes: [
      "YUKI for your PC, yours to keep",
      "Every model, pay as you go",
      "Models on your own PC are free forever",
    ],
  },
];

export const YUKI_PACKS_NOTE =
  "First purchase includes YUKI for your PC; top-ups for owners are $5, $20, and $50. Models on your own PC are free forever. Credits last 12 months from purchase. Counts are typical: longer chats and bigger models use more. Sales are final. This doesn't take away a right that the law of your country gives you and that can't be excluded. Prices in USD, paid via PayPal on yukiai.app.";

/** Sales and refund terms. `{email}` is replaced with a mailto link to YUKI_CONTACT_EMAIL. */
export const YUKI_REFUNDS: readonly string[] = [
  "Pay once via PayPal on yukiai.app — there are no recurring subscriptions and nothing to cancel.",
  "Your first pack includes YUKI for Windows, yours to keep. Models running on your own PC are free forever, and cloud credits last 12 months from purchase.",
  "Sales are final. This doesn't take away a right that the law of your country gives you and that can't be excluded.",
  "Payment question or something didn't land right? Email {email}.",
];

/** Page footer links on /yuki/. */
export const YUKI_FOOT: readonly { readonly label: string; readonly href: string; readonly icon: IconName; readonly external?: true }[] = [
  { label: "yukiai.app", href: YUKI_SITE_URL, icon: "external", external: true },
  { label: "YUKI Web", href: YUKI_WEB.href, icon: "window" },
  { label: "Terms", href: "/api/legal/terms", icon: "page" },
  { label: "Privacy", href: "/api/legal/privacy", icon: "book" },
  { label: "Sales & refunds", href: "#refunds", icon: "coin" },
  { label: "Contact", href: `mailto:${YUKI_CONTACT_EMAIL}`, icon: "arrow" },
];

/**
 * Optional local engine status ping (off until engine CORS allows dex.place).
 */
export const YUKI_LINK = {
  enabled: false,
  base: "http://127.0.0.1:47800",
  path: "/health",
  everyMs: 4000,
  giveUpMs: 20 * 60 * 1000,
} as const;

export type YukiLinkState =
  | { readonly kind: "none" }
  | { readonly kind: "setup"; readonly progress: number | null; readonly version: string | null }
  | { readonly kind: "ready"; readonly version: string | null };

/** Reads the engine's answer. Tolerant: anything it doesn't recognise is "none". */
export function readLinkStatus(body: unknown): YukiLinkState {
  if (!body || typeof body !== "object") return { kind: "none" };
  const b = body as Record<string, unknown>;
  if (b["ok"] !== true) return { kind: "none" };
  const version = typeof b["engineVersion"] === "string" ? (b["engineVersion"] as string).slice(0, 32) : null;
  const stage = b["stage"];
  if (stage === "setup" || stage === "downloading") {
    const p = typeof b["progress"] === "number" && Number.isFinite(b["progress"]) ? Math.max(0, Math.min(1, b["progress"] as number)) : null;
    return { kind: "setup", progress: p, version };
  }
  return { kind: "ready", version };
}
