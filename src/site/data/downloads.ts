// Downloads hub data.
//
// YUKI's installer, auto-updater, and download flow live on its own official website (https://yukiai.app).
// dex.place does not mirror installers or remake YUKI's download flow: every YUKI download link redirects
// straight to https://yukiai.app. The release/entry types remain exported for world-engine compatibility.

import type { IconName } from "../pixels.ts";

/** Official YUKI website where downloads, updates, and credit packs live. */
export const YUKI_SITE_URL = "https://yukiai.app";

/** The public releases repo (kept for releaseAsset / unit compatibility). */
export const RELEASES_REPO = "https://github.com/dexnotavailable/yuki-releases";

/** Shape of a published binary release (unused on dex.place now that YUKI downloads redirect to yukiai.app). */
export interface YukiRelease {
  readonly version: string;
  readonly file: string;
  readonly bytes: number;
  readonly sha256: string;
  readonly sidecar?: boolean;
  readonly tag?: string;
  readonly released?: boolean;
}

/** Null: dex.place does not host or mirror YUKI binaries — all YUKI downloads redirect straight to yukiai.app. */
export const YUKI_RELEASE: YukiRelease | null = null;

/** GitHub release asset URL helper (retained for compatibility). */
export const releaseAsset = (r: Pick<YukiRelease, "version" | "file" | "tag">): string =>
  `${RELEASES_REPO}/releases/download/${encodeURIComponent(r.tag ?? `v${r.version}`)}/${encodeURIComponent(r.file)}`;

export interface DownloadFile {
  /** Where the file is: a site path, or a release asset's address. */
  readonly href: string;
  readonly version: string;
  /** Exact size in bytes; shown rounded. */
  readonly bytes: number;
  /** Lowercase hex. */
  readonly sha256: string;
  readonly platform: string;
  /** The checksum file beside it (`${href}.sha256`), when there is one. */
  readonly sidecar?: string;
}

export interface DownloadEntry {
  /** Anchor id on /downloads/ and key into projects. */
  readonly id: string;
  readonly name: string;
  /** Direct file hosted/mirrored by dex.place, or null when downloads live on the project's own website. */
  readonly file: DownloadFile | null;
  /** Official external website where downloads live (YUKI: https://yukiai.app). */
  readonly website?: string;
  /** Plain facts shown with the entry. */
  readonly notes: readonly string[];
  /** When there is no file: the entry (id) whose download installs this one. */
  readonly installedBy?: string;
  /** Optional install steps (none on dex.place for externally hosted projects). */
  readonly steps?: readonly InstallStep[];
  /** Optional caveat. */
  readonly caveat?: string;
  /** Destination link for primary card actions when no local file is mirrored (YUKI: https://yukiai.app). */
  readonly guide?: string;
  /** Optional installer notes. */
  readonly installer?: readonly string[];
}

export interface InstallStep {
  readonly title: string;
  readonly text: string;
  readonly icon: IconName;
  readonly ways?: readonly { readonly who: string; readonly how: string }[];
}

/** The release as a download, or null. */
export function releaseFile(r: YukiRelease | null): DownloadFile | null {
  if (!r) return null;
  const href = releaseAsset(r);
  return { href, version: r.version, bytes: r.bytes, sha256: r.sha256, platform: "Windows", ...(r.sidecar ? { sidecar: `${href}.sha256` } : {}) };
}

/** YUKI's downloads entry: redirects straight to https://yukiai.app (no remade download/checksum flow on dex.place). */
export function yukiEntry(r: YukiRelease | null = YUKI_RELEASE): DownloadEntry {
  return {
    id: "yuki",
    name: "YUKI",
    file: releaseFile(r),
    website: YUKI_SITE_URL,
    notes: [
      "Downloads, setup, and auto-updates live directly on yukiai.app.",
      "Windows 10 or 11 (64-bit) desktop app and web access.",
    ],
    guide: YUKI_SITE_URL,
  };
}

export const downloads: readonly DownloadEntry[] = [yukiEntry(YUKI_RELEASE)];

/** Retired projects: shown only where their entries were, as one small line that points at what replaced them. */
export interface RetiredEntry {
  readonly id: string;
  readonly name: string;
  readonly replacedBy: string;
}

export const RETIRED: readonly RetiredEntry[] = [
  { id: "dexcode", name: "dexCode", replacedBy: "yuki" },
  { id: "dexclient", name: "dexClient", replacedBy: "yuki" },
];

const UNITS = ["B", "kB", "MB", "GB"] as const;

/** Decimal (SI) size with one decimal place, e.g. 102781000 -> "102.8 MB". */
export function formatBytes(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (unit < UNITS.length - 1 && Math.round(value * 10) / 10 >= 1000) {
    value /= 1000;
    unit += 1;
  }
  const amount = unit === 0 ? String(bytes) : value.toFixed(1);
  return `${amount} ${UNITS[unit]}`;
}
