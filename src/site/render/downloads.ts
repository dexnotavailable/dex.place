// Downloads: the home-page band (#downloads) and /downloads/.
//
// YUKI's installer, auto-updater, and download flow live on its own official website (https://yukiai.app).
// dex.place does not mirror binaries or remake YUKI's download/checksum flow: the card displays YUKI's official
// website typography, lockup, and artwork and redirects straight to https://yukiai.app.
// dexCode and dexClient are retired, noted in one line below with their legacy #dexcode / #dexclient anchors kept.

import { downloads, RETIRED, YUKI_SITE_URL, type DownloadEntry, type DownloadFile } from "../data/downloads.ts";
import { projects } from "../data/projects.ts";
import { button, hanko, icon, pageHead, sectionHead } from "./glyphs.ts";
import { esc } from "./html.ts";
import { yukiLockupStacked } from "./yuki.ts";

type Level = 2 | 3;

export const fileName = (f: DownloadFile): string => decodeURIComponent(f.href.slice(f.href.lastIndexOf("/") + 1));
const lineOf = (id: string): string => projects.find((p) => p.id === id)?.line ?? "";
const nameOf = (id: string): string => projects.find((p) => p.id === id)?.name ?? id;

/** YUKI's visual pane: official Blender snow-cube portrait with official YUKI app icon tag. */
function yukiSiteArt(): string {
  return (
    `<div class="dlf__art dlf__art--yuki" aria-hidden="true">` +
    `<img class="dlf__shot" src="/site/yuki/cube-portrait.webp" width="720" height="900" alt="" loading="lazy" decoding="async">` +
    `<span class="dlf__ykbadge"><img src="/site/yuki/yuki-tile.svg" width="28" height="28" alt="" loading="lazy" decoding="async"><span>yukiai.app</span></span>` +
    `</div>`
  );
}

/** Direct external redirect card for YUKI (straight to https://yukiai.app — no remade download/checksum flow). */
function externalCard(d: DownloadEntry, level: Level): string {
  const href = d.website ?? YUKI_SITE_URL;
  const host = href.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const h = `h${level}`;
  const isYuki = d.id === "yuki";
  return (
    // Exact `<article class="dlf"` prefix preserved so landing.ts HOME_BANDS stitch attaches `data-stitch`.
    `<article class="dlf" id="${d.id}"${isYuki ? ' data-yuki="site"' : ""} aria-labelledby="${d.id}-name" data-reveal="pop-block">` +
    hanko() +
    (isYuki ? yukiSiteArt() : "") +
    `<div class="dlf__body${isYuki ? " dlf__body--yuki" : ""}">` +
    `<div class="dlf__head">` +
    (isYuki ? `<span class="dlf__badge" aria-hidden="true"><img class="dlf__tile-mob" src="/site/yuki/yuki-tile.svg" width="48" height="48" alt="" loading="lazy" decoding="async"></span>` : "") +
    `<div class="dlf__title">` +
    `<p class="dl-state dl-state--yk"><span class="dl-state__dot" aria-hidden="true"></span>${esc(host)} · Official website</p>` +
    (isYuki
      ? `<${h} class="dlf__name dlf__name--yk" id="${d.id}-name">${yukiLockupStacked({ className: "dlf__yklock" })}<span class="sr">${esc(d.name)}</span></${h}>`
      : `<${h} class="dlf__name" id="${d.id}-name">${esc(d.name)}</${h}>`) +
    `</div></div>` +
    `<p class="dlf__line">${esc(lineOf(d.id))}</p>` +
    `<div class="dlf__cta">` +
    `<a class="btn btn--yk btn--l dlf__go" href="${esc(href)}" target="_blank" rel="noopener noreferrer" aria-label="Download ${esc(d.name)} on its official website ${esc(host)}">` +
    `<span class="btn__label">Download on ${esc(host)}</span><span class="btn__ic">${icon("external", 3)}</span></a>` +
    `</div>` +
    (d.notes.length ? `<ul class="dl-notes">${d.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : "") +
    (isYuki
      ? `<p class="dlf__guide"><a class="link" href="/yuki/">YUKI overview</a>` +
        ` · <a class="link" href="/yuki/app/">YUKI on the web</a>` +
        ` · <a class="link" href="/docs/yuki/">YUKI docs</a></p>`
      : "") +
    `</div></article>`
  );
}

/** Fallback card for any future non-external entry without a file. */
function pendingCard(d: DownloadEntry, i: number, level: Level): string {
  const h = `h${level}`;
  return (
    `<article class="dlp" id="${d.id}" aria-labelledby="${d.id}-name" data-reveal style="--i:${i}">` +
    `<div class="dlp__body">` +
    `<p class="dl-state"><span class="dl-state__dot" aria-hidden="true"></span>Not yet</p>` +
    `<${h} class="dlp__name" id="${d.id}-name">${esc(d.name)}</${h}>` +
    `<p class="dlp__line">${esc(lineOf(d.id))}</p>` +
    d.notes.map((n) => `<p class="dlp__note">${esc(n)}</p>`).join("") +
    `</div>` +
    `<div class="dlp__cta">${button({ href: "/projects/", label: "Projects", icon: "arrow", size: "m" })}</div>` +
    `</article>`
  );
}

/**
 * The retired projects, one small line where their entries were (Dex 10-26): on Downloads it keeps their old addresses
 * (/downloads/#dexcode, #dexclient: the docs and old links point there), on Projects it is plain text.
 */
export function retiredNote(where: "downloads" | "projects"): string {
  if (!RETIRED.length) return "";
  const names = RETIRED.map((r) => r.name);
  const by = nameOf(RETIRED[0]!.replacedBy);
  const href = projects.find((p) => p.id === RETIRED[0]!.replacedBy)?.page ?? "/projects/";
  const anchors = where === "downloads" ? RETIRED.map((r) => `<span class="retired__at" id="${r.id}"></span>`).join("") : "";
  return (
    `<p class="retired retired--${where}">${anchors}` +
    `<span class="retired__tag">Retired</span>` +
    `<span>${esc(names.join(" and "))}: <a class="link" href="${esc(href)}">${esc(by)}</a> replaces ${names.length > 1 ? "both" : "it"}.</span></p>`
  );
}

/** All entries on Downloads, followed by the retired notice. */
export function downloadsBody(level: Level, list: readonly DownloadEntry[] = downloads): string {
  const blocks = list
    .map((d, i) => (d.website || d.id === "yuki" ? externalCard(d, level) : pendingCard(d, i, level)))
    .join("");
  return `<div class="dl-list">${blocks}${retiredNote("downloads")}</div>`;
}

export function downloadsSection(list: readonly DownloadEntry[] = downloads): string {
  return (
    `<section class="sec sec--downloads" id="downloads" aria-labelledby="downloads-title">` +
    `<div class="wrap">` +
    sectionHead({ id: "downloads-title", kicker: "downloads", title: "Downloads", tone: "mint", icon: "download", aside: "yukiai.app", more: { href: "/downloads/", label: "Downloads page" } }) +
    downloadsBody(3, list) +
    `</div></section>`
  );
}

export function downloadsPage(list: readonly DownloadEntry[] = downloads): string {
  return (
    `<div class="page page--downloads">` +
    `<div class="wrap">` +
    pageHead({ kicker: "downloads", title: "Downloads", tone: "mint", icon: "download", aside: "yukiai.app" }) +
    downloadsBody(2, list) +
    `</div></div>`
  );
}
