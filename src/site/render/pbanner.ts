// The project banners: stacked horizontal showcase strips down the projects panel, each overhanging the paper onto the
// world. Every visual is official non-AI project art or a real screenshot (data/projects.ts `art.backdrop` and
// `art.shot`), with a clean dark ink scrim behind the copy and a slanted showcase window on the world end.
// Styles: styles/pbanner.css; motion: motion/pbanner.ts (CardDeck contract).
//
// DOM, outside in (one owner per transform):
//   li.pban[data-pcard]        G (styles/bands.css): placement, the zig-zag step
//     div.pban__in             the deck: entrance + scroll-speed skew (GSAP); the banner's container
//       div.pban__tilt         touch: a view-timeline tilt (CSS)
//         div.pban__lift       hover: the lift (CSS)
//           span.pban__plate   the hard offset block in the accent colour
//           article.pban__b    art (clipped), hero window, front scrim & shine, words, brackets

import { projectHref, projects, type Project, type ProjectShot } from "../data/projects.ts";
import { cardArt } from "./cardart.ts";
import { button, chip, icon } from "./glyphs.ts";
import { cx, esc, pad2 } from "./html.ts";
import { captionOf, docsKey, fileOf, primaryAction, stateText } from "./pcard.ts";
import { yukiBack } from "./yukiart.ts";

/** A banner's real backdrop visual (null when none is configured). */
export function bannerArt(p: Project): { back: ProjectShot | null } {
  return { back: p.art.backdrop ?? null };
}

function backImg(shot: ProjectShot): string {
  const srcset = shot.srcset ? ` srcset="${esc(shot.srcset)}"` : "";
  const sizes = shot.sizes ? ` sizes="${esc(shot.sizes)}"` : "";
  const pos = shot.pos ? ` style="object-position:${esc(shot.pos)}"` : "";
  return (
    `<img class="${cx("pban__back", shot.pixelated && "pban__back--px")}" src="${esc(shot.src)}"${srcset}${sizes}` +
    ` alt="" width="${shot.w}" height="${shot.h}" loading="lazy" decoding="async"${pos}>`
  );
}

/** The banner's background layers, back to front (inside the clipped art box): backdrop visual and giant numeral. */
function artLayers(p: Project, no: string): string {
  const { back: shot } = bannerArt(p);
  const back = shot
    ? `<span class="pban__bk">${backImg(shot)}</span>`
    : p.art.code === "yuki"
      ? `<span class="pban__bk">${yukiBack()}</span>`
      : "";
  return `<span class="pban__art">${back}<span class="pban__num">${esc(no)}</span></span>`;
}

/** The slanted showcase window at the world end of the banner. */
function heroWindow(p: Project, picture = false): string {
  const tag = picture ? "div" : "a";
  const attrs = picture ? "" : ` href="${projectHref(p)}" tabindex="-1" aria-hidden="true"`;
  return (
    `<${tag} class="pban__hero"${attrs}><span class="pban__hplate" aria-hidden="true"></span>` +
    `<div class="pban__win"><div class="pban__hfloat">${cardArt(p, "pban__cart", picture ? {} : { decor: true })}</div></div></${tag}>`
  );
}

/** In front of the backdrop, clipped to the banner: the readable ink scrim and light sweep. */
function front(): string {
  return `<span class="pban__front" aria-hidden="true"><span class="pban__scrim"></span><span class="pban__shine"></span></span>`;
}

function tagList(p: Project): string {
  if (!p.tags?.length) return "";
  return `<p class="pban__tags">${p.tags.map((t) => `<span class="pban__tag">${esc(t)}</span>`).join("")}</p>`;
}

/** One banner (a list item). level: the name's heading level; here: home (in-page anchors) or a page of its own. */
function banner(p: Project, i: number, level: 2 | 3, here: "home" | "page"): string {
  const h = `h${level}`;
  const href = projectHref(p);
  const no = pad2(projects.indexOf(p) + 1);
  const state = stateText(p);
  const act = primaryAction(p, "m", here);
  const key = docsKey(p);
  const docs =
    `<a class="btn btn--paper btn--s btn--icon pban__docs" href="${esc(p.docs.href)}" aria-label="${esc(key.aria)}" title="${esc(key.title)}">` +
    `<span class="btn__ic">${icon("book", 2)}</span></a>`;
  const site = p.site
    ? button({ href: p.site.href, label: p.site.label, icon: "external", size: "m", tone: "paper", external: true, className: "pban__site" })
    : "";
  return (
    `<li class="${cx("pban", p.size && `pban--${p.size}`)}" data-pcard="${p.id}" style="--i:${Math.min(i, 5)}">` +
    `<div class="pban__in" data-tone="${p.tone}"><div class="pban__tilt"><div class="pban__lift">` +
    `<span class="pban__plate" aria-hidden="true"></span>` +
    `<article class="${cx("pban__b", `pban--${p.tone}`)}" id="p-${p.id}" aria-labelledby="p-${p.id}-name">` +
    `<a class="pban__hit" href="${href}" tabindex="-1" aria-hidden="true">${artLayers(p, no)}</a>` +
    heroWindow(p) +
    front() +
    `<div class="pban__info">` +
    `<div class="pban__top"><span class="pban__no" aria-hidden="true">${no}</span><p class="pban__plat">${esc(p.platform)}</p>` +
    `<span class="pban__cap" aria-hidden="true">${esc(captionOf(p))}</span></div>` +
    `<${h} class="pban__name" id="p-${p.id}-name"><a class="pban__link" href="${href}">${esc(p.name)}</a></${h}>` +
    (state ? `<p class="pban__state">${esc(state)}</p>` : "") +
    `<p class="pban__line">${esc(p.line)}</p>` +
    tagList(p) +
    `<div class="pban__acts">${button({ ...act, className: `pban__main pban__main--${act.icon ?? "arrow"}` })}${site}${docs}</div>` +
    `</div>` +
    `<i class="pban__brackets" aria-hidden="true"></i>` +
    `</article></div></div></div></li>`
  );
}

export interface ProjectBannersOptions {
  readonly level: 2 | 3;
  readonly here: "home" | "page";
  readonly className?: string;
}

/** The banner strips, `ul.pbans[data-pcards][data-pban]`: the choreography and main.ts find it as [data-pcards]. */
export const projectBanners = (list: readonly Project[], { level, here, className }: ProjectBannersOptions): string =>
  `<ul class="${cx("pbans", className)}" data-pcards="${here}" data-pban>${list.map((p, i) => banner(p, i, level, here)).join("")}</ul>`;

/** A project page's header as its banner: the same layers, the name as the page's h1, its chips and keys. */
export function bannerHeader(p: Project, crumbs: string): string {
  const no = pad2(projects.indexOf(p) + 1);
  const act = primaryAction(p, "m", "page");
  const f = fileOf(p);
  const chips = [chip(p.platform, "key"), ...(f ? [chip(`v${f.version}`, "value")] : [])].join("");
  return (
    `<header class="pbans pbans--head" data-pcards="page" data-pban>` +
    `<div class="pban pban--head" data-pcard="${p.id}" style="--i:0">` +
    `<div class="pban__in" data-tone="${p.tone}"><div class="pban__tilt"><div class="pban__lift">` +
    `<span class="pban__plate" aria-hidden="true"></span>` +
    `<div class="${cx("pban__b", `pban--${p.tone}`)}">` +
    `<span class="pban__hit" aria-hidden="true">${artLayers(p, no)}</span>` +
    heroWindow(p, true) +
    front() +
    `<div class="pban__info">` +
    `<div class="pban__top">${crumbs}</div>` +
    `<h1 class="pban__name" id="p-${p.id}-name">${esc(p.name)}</h1>` +
    `<p class="pban__line">${esc(p.line)}</p>` +
    `<p class="chips pban__chips">${chips}</p>` +
    `<div class="pban__acts">${button({ ...act, className: `pban__main pban__main--${act.icon ?? "arrow"}` })}` +
    `${button({ href: p.docs.href, label: p.docs.label, icon: "book", size: "m", className: "pban__docs-l" })}</div>` +
    `</div>` +
    `<i class="pban__brackets" aria-hidden="true"></i>` +
    `</div></div></div></div></div></header>`
  );
}
