// YUKI's showcase page (/yuki/) and official vector lockups copied verbatim from YUKI's website (yukiai.app).
// Typography & brand palette follow yukiai.app (Tektur, Instrument Sans, Geist Mono, Archivo Black, #e2203f crimson).
// Downloads do NOT replicate YUKI's installer/checksum flow: every download CTA redirects straight to https://yukiai.app.

import { downloads, type DownloadEntry } from "../data/downloads.ts";
import {
  YUKI_CONTACT_EMAIL, YUKI_FOOT, YUKI_LINE, YUKI_PACKS, YUKI_PACKS_INTRO, YUKI_PACKS_NOTE,
  YUKI_PACKS_URL, YUKI_REFUNDS, YUKI_SHOTS, YUKI_SITE_URL, YUKI_TIERS, YUKI_TIERS_LIVE, YUKI_TIERS_NOTE, YUKI_WEB,
  yukiFacts, type YukiPack,
} from "../data/yuki.ts";
import type { IconName } from "../pixels.ts";
import { button, icon, tile } from "./glyphs.ts";
import { cx, esc, pad2 } from "./html.ts";

/** YUKI's download entry (external redirect to https://yukiai.app). */
export const yukiDownload = (): DownloadEntry => downloads.find((d) => d.id === "yuki") as DownloadEntry;

const grouped = (n: number): string => n.toLocaleString("en-US");

// ------------------------------------------------------------------ official YUKI vector lockups (from yukiai.app)
// Exact geometry from YUKI packages/protocol/src/mark.ts, lockup/mark.ts, lockup/kanji.ts, and lockup/logo.ts.

const CELL = 100;
const GUT = 8;
const T = CELL / 3;
const BLOCK = 2 * CELL + GUT;
const YUKI_RED = "#e2203f";
const KANJI_STROKE = 2.6;

const num = (v: number): string => {
  const s = (Math.round(v * 100) / 100).toFixed(2).replace(/\.?0+$/, "");
  return s === "-0" ? "0" : s;
};

const YK = 1 / Math.sqrt(3);
const YD = ((T * 2) / Math.sqrt(3) - T) / YK;
const YN = (50 - T) / YK;
const KD = T * (Math.SQRT2 - 1);

const GLYPHS = {
  Y: (x: number, y: number): string =>
    `M${num(x)},${num(y)}h${num(T)}L${num(x + 50)},${num(y + YN)}L${num(x + 2 * T)},${num(y)}h${num(T)}v${num(YD)}L${num(x + 2 * T)},${num(y + 2 * T)}v${num(T)}h${num(-T)}v${num(-T)}L${num(x)},${num(y + YD)}z`,
  U: (x: number, y: number): string =>
    `M${num(x)},${num(y)}h${num(T)}v50a${num(T / 2)},${num(T / 2)} 0 0 0 ${num(T)},0v-50h${num(T)}v50a50,50 0 0 1 -100,0z`,
  K: (x: number, y: number): string =>
    `M${num(x)},${num(y)}h${num(T)}v100h${num(-T)}zM${num(x + T)},${num(y + T)}L${num(x + 2 * T)},${num(y)}H${num(x + 100)}V${num(y + KD)}L${num(x + 50 + KD)},${num(y + 50)}L${num(x + 100)},${num(y + 100 - KD)}V${num(y + 100)}H${num(x + 2 * T)}L${num(x + T)},${num(y + 2 * T)}Z`,
  I: (x: number, y: number): string =>
    `M${num(x)},${num(y)}h100v${num(T)}h${num(-T)}v${num(T)}h${num(T)}v${num(T)}h-100v${num(-T)}h${num(T)}v${num(-T)}h${num(-T)}z`,
} as const;

/** 雪 outline from YUKI lockup/kanji.ts (M PLUS 1 ExtraBold, SIL OFL 1.1) on the 208-unit square. */
const KANJI_D =
  "M91.85 106.18V66.29H48.35V97.29H22.06V49.43H91.85V43.82H29.86V22.79H178.14V43.82H116.15V49.43H185.94V97.29H159.65V66.29H116.15V106.18Z" +
  "M146.96 185.03V178.87H30.4V158.57H146.96V151.5H37.47V136.09H146.96V129.02H33.84V110.71H175.79V185.03Z" +
  "M53.97 104.91V90.77H86.42V104.91ZM53.97 85.69V71.55H86.42V85.69Z" +
  "M121.58 104.91V90.77H154.03V104.91ZM121.58 85.69V71.55H154.03V85.69Z";

const STACKED_CELLS = [
  GLYPHS.Y(0, 0),
  GLYPHS.U(CELL + GUT, 0),
  GLYPHS.K(0, CELL + GUT),
  GLYPHS.I(CELL + GUT, CELL + GUT),
] as const;

const LINE_XI = 3 * (CELL + GUT);
const LINE_W = Number(num(LINE_XI + T));
const LINE_CELLS = [
  GLYPHS.Y(0, 0),
  GLYPHS.U(CELL + GUT, 0),
  GLYPHS.K(2 * (CELL + GUT), 0),
  `M${num(LINE_XI)},${num(T + 2)}h${num(T)}v${num(CELL - T - 2)}h${num(-T)}z`,
] as const;

/** Split-seam 雪 + Unbounded Black YUKI logotype from YUKI lockup/logo.ts. */
const SPLIT_LOGO = {
  viewBox: "-478.4 -861.3 1001.8 1052.5",
  kanjiTop:
    "M-75 -391.3V-606.3H-295V-431.3H-460V-706.3H-75V-731.3H-415V-861.3H415V-731.3H75V-706.3H460V-431.3H295V-606.3H75V-391.3Z" +
    "M-270 -396.3V-476.3H-100V-396.3ZM-270 -501.3V-581.3H-100V-501.3ZM100 -396.3V-476.3H270V-396.3ZM100 -501.3V-581.3H270V-501.3Z",
  kanjiBottom: "M220 146.3V116.3H-415V-8.7H220V-38.7H-375V-128.7H220V-158.7H-395V-268.7H405V146.3Z",
  word:
    "M-368.9 -215.5V-331.3H-288.2V-215.5ZM-478.4 -450.1H-389.9L-312 -349.7H-345.5L-267.9 -450.1H-179.4L-302.6 -291.8L-354.9 -290.9Z" +
    "M-82.7 -323.1Q-82.7 -310.3 -78.2 -301.1Q-73.7 -291.8 -64.3 -286.8Q-54.9 -281.8 -40.2 -281.8Q-25.2 -281.8 -15.8 -286.7" +
    "Q-6.4 -291.5 -2 -300.9Q2.3 -310.3 2.3 -323.1V-450.1H83V-318.7Q83 -285.9 67.7 -261.5Q52.4 -237.1 24.7 -223.5" +
    "Q-3 -209.9 -40.2 -209.9Q-77.1 -209.9 -104.8 -223.5Q-132.5 -237.1 -147.9 -261.5Q-163.4 -285.9 -163.4 -318.7V-450.1H-82.7Z" +
    "M117.8 -215.5V-450.1H197.8V-278.4L177.5 -295.6L294.2 -450.1H378.6L191 -215.5ZM230.4 -323.4 289.8 -370 381.8 -215.5H290.4Z" +
    "M397.7 -450.1H478.4V-215.5H397.7Z",
} as const;

/** Official stacked YUKI lockup (YU over KI + crimson square with solid white 雪, as on yukiai.app's hero). */
export function yukiLockupStacked(opts: { className?: string; tone?: "red" | "one" } = {}): string {
  const sqX = BLOCK + GUT;
  const w = BLOCK + GUT + BLOCK;
  const fill = opts.tone === "one" ? "currentColor" : YUKI_RED;
  return (
    `<svg class="${cx("yk-lockup", opts.className)}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${BLOCK}" aria-hidden="true" focusable="false">` +
    STACKED_CELLS.map((d) => `<path class="yk-lockup__c" fill="currentColor" d="${d}"/>`).join("") +
    `<g class="yk-lockup__sq">` +
    `<rect x="${sqX}" y="0" width="${BLOCK}" height="${BLOCK}" fill="${fill}"/>` +
    `<path transform="translate(${sqX} 0)" d="${KANJI_D}" fill="#fff" stroke="#fff" stroke-width="${KANJI_STROKE}" stroke-linejoin="miter"/>` +
    `</g></svg>`
  );
}

/** Official inline YUKI wordmark (YUKi with crimson square dot on the i, as on yukiai.app's top bar). */
export function yukiLockupLine(opts: { className?: string } = {}): string {
  return (
    `<svg class="${cx("yk-line", opts.className)}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LINE_W} ${CELL}" aria-hidden="true" focusable="false">` +
    LINE_CELLS.map((d) => `<path class="yk-line__c" fill="currentColor" d="${d}"/>`).join("") +
    `<rect class="yk-line__dot" x="${LINE_XI}" y="0" width="${num(T)}" height="${num(T - 6)}" fill="${YUKI_RED}"/>` +
    `</svg>`
  );
}

/** Official split-seam 雪 + Unbounded Black YUKI logotype (from YUKI lockup/logo.ts). */
export function yukiSplitLogo(opts: { className?: string } = {}): string {
  return (
    `<svg class="${cx("yk-split", opts.className)}" xmlns="http://www.w3.org/2000/svg" viewBox="${SPLIT_LOGO.viewBox}" aria-hidden="true" focusable="false">` +
    `<g fill="${YUKI_RED}" opacity="0.22"><path d="${SPLIT_LOGO.kanjiTop}"/><path d="${SPLIT_LOGO.kanjiBottom}"/></g>` +
    `<path fill="currentColor" d="${SPLIT_LOGO.word}"/>` +
    `</svg>`
  );
}

/** Official external redirect button opening yukiai.app in a new tab with noopener noreferrer. */
function externalKey(opts: {
  href: string;
  label: string;
  iconName?: IconName;
  tone?: "yk" | "paper" | "ink";
  size?: "m" | "l";
  className?: string;
  ariaLabel?: string;
}): string {
  const size = opts.size ?? "m";
  const ic = opts.iconName ? `<span class="btn__ic">${icon(opts.iconName, size === "l" ? 3 : 2)}</span>` : "";
  const aria = opts.ariaLabel ? ` aria-label="${esc(opts.ariaLabel)}"` : "";
  return (
    `<a class="${cx("btn", `btn--${opts.tone ?? "yk"}`, `btn--${size}`, opts.className)}"` +
    ` href="${esc(opts.href)}" target="_blank" rel="noopener noreferrer"${aria}>` +
    `<span class="btn__label">${esc(opts.label)}</span>${ic}</a>`
  );
}

// ------------------------------------------------------------------ hero

function hero(): string {
  const crumbs =
    `<div class="dh__kicker ykh__kicker">` +
    `<img class="ykh__tile-ic" src="/site/yuki/yuki-tile.svg" width="28" height="28" alt="" decoding="async">` +
    `<span class="dh__slash" aria-hidden="true">//</span>` +
    `<nav class="dh__crumbs" aria-label="Breadcrumb"><a href="/projects/">Projects</a></nav>` +
    `<span class="dh__rule" aria-hidden="true"></span><span class="dh__aside">yukiai.app</span></div>`;
  return (
    `<header class="ykh" aria-labelledby="page-title">` +
    `<span class="ykh__plate" aria-hidden="true"></span>` +
    `<div class="ykh__box">` +
    `<div class="ykh__stage ykh__stage--media">` +
    `<img class="ykh__img" src="/site/yuki/hero-1280.webp" srcset="/site/yuki/hero-720.webp 720w, /site/yuki/hero-1280.webp 1280w, /site/yuki/hero-1920.webp 1920w" sizes="(max-width: 899px) 100vw, 55vw" width="1280" height="800" alt="Official YUKI 3D snow-cube render: a frosted dark cube in sunlit snow displaying Yuki's portrait." fetchpriority="high" decoding="async">` +
    `</div>` +
    `<div class="ykh__text">` +
    crumbs +
    `<h1 class="ykh__title ykh__title--lockup" id="page-title">${yukiLockupStacked({ className: "ykh__lockup" })}<span class="sr">YUKI</span></h1>` +
    `<p class="ykh__pitch">AI that is yours.</p>` +
    `<p class="ykh__under">All in one, built for design.</p>` +
    `<p class="ykh__line">${esc(YUKI_LINE)}</p>` +
    `<div class="ykh__acts">` +
    externalKey({
      href: YUKI_SITE_URL,
      label: "Download on yukiai.app",
      iconName: "external",
      tone: "yk",
      size: "l",
      className: "ykh__go",
      ariaLabel: "Download YUKI on its official website yukiai.app",
    }) +
    button({ href: YUKI_WEB.href, label: "YUKI on the web", icon: "window", tone: "paper", size: "l", className: "ykh__web" }) +
    `</div>` +
    `<p class="ykh__file">Downloads, setup, and auto-updates live on <a class="link" href="${esc(YUKI_SITE_URL)}" target="_blank" rel="noopener noreferrer">yukiai.app</a> · <a class="link" href="/docs/yuki/">YUKI docs</a></p>` +
    `</div>` +
    `</div>` +
    `</header>`
  );
}

// ------------------------------------------------------------------ what it includes

function what(): string {
  const facts = yukiFacts();
  return (
    `<section class="yks yks--what" aria-labelledby="yk-what">` +
    `<h2 class="yks__h" id="yk-what"><img class="yks__mark" src="/site/yuki/favicon.svg" width="28" height="28" alt="" decoding="async"><span>What YUKI includes</span>` +
    `<span class="sub__aside">${pad2(facts.length)} areas</span></h2>` +
    `<ul class="ykfacts">` +
    facts.map((x, i) =>
      `<li class="ykfact" data-reveal="pop" style="--i:${i}">${tile(x.icon, i === 0 ? "ink" : "paper", "m")}` +
      `<h3 class="ykfact__t">${esc(x.title)}</h3><p class="ykfact__p">${esc(x.text)}</p></li>`,
    ).join("") +
    `</ul>` +
    `<p class="yks__note yks__note--web">${icon("window", 2)}<span><a class="link" href="${esc(YUKI_WEB.href)}">${esc(YUKI_WEB.label)}</a> ${esc(YUKI_WEB.text)} Official site and downloads: <a class="link" href="${esc(YUKI_SITE_URL)}" target="_blank" rel="noopener noreferrer">${esc(YUKI_WEB.siteLabel)}</a>.</span></p>` +
    `</section>`
  );
}

// ------------------------------------------------------------------ official screenshots

function screenshots(): string {
  return (
    `<section class="yks yks--shots" id="screens" aria-labelledby="yk-shots">` +
    `<h2 class="yks__h" id="yk-shots">${tile("frame", "ink", "s")}<span>Screenshots</span>` +
    `<span class="sub__aside">${pad2(YUKI_SHOTS.length)} shots</span></h2>` +
    `<ul class="ykshots">` +
    YUKI_SHOTS.map((s, i) =>
      `<li class="${cx("ykshot", i === 0 && "ykshot--lead")}" data-reveal="pop" style="--i:${i}">` +
      `<figure class="ykshot__fig">` +
      `<div class="ykshot__frame"><img class="ykshot__img" src="${esc(s.src)}" width="${s.w}" height="${s.h}" alt="${esc(s.alt)}" loading="lazy" decoding="async"></div>` +
      `<figcaption class="ykshot__cap"><span class="ykshot__label">${esc(s.label)}</span><span class="ykshot__text">${esc(s.caption)}</span></figcaption>` +
      `</figure></li>`,
    ).join("") +
    `</ul>` +
    `</section>`
  );
}

// ------------------------------------------------------------------ pay-once credit packs

function packCard(p: YukiPack, i: number): string {
  const badge = p.pick ? `<span class="ykpack__pick">Our pick</span>` : "";
  const bonus = p.bonusPct > 0 ? `<span class="ykpack__bonus">+${p.bonusPct}% bonus</span>` : "";
  const keyTone = p.pick ? "yk" : "ink";
  return (
    `<li class="${cx("ykpack", `ykpack--${p.tone}`, `ykpack--${p.id}`, p.pick && "ykpack--pick")}" data-reveal="pop" style="--i:${i}">` +
    badge +
    `<div class="ykpack__head"><h3 class="ykpack__name">${tile(p.icon, p.pick ? "ink" : "paper", "s")}<span>${esc(p.name)}</span></h3>${bonus}</div>` +
    `<p class="ykpack__price"><span class="ykpack__amt">$${p.priceUsd}</span><span class="ykpack__per">once</span></p>` +
    `<p class="ykpack__topup">$${p.topUpUsd} top-up for app owners</p>` +
    `<div class="ykpack__meter">` +
    `<div class="ykpack__stat"><b>${grouped(p.credits)}</b><span>credits</span></div>` +
    `<span class="ykpack__eq" aria-hidden="true">≈</span>` +
    `<div class="ykpack__stat"><b>${p.hours} h</b><span>of agent work</span></div>` +
    `</div>` +
    `<ul class="ykpack__inc">${p.includes.map((x) => `<li>${icon("check", 2)}<span>${esc(x)}</span></li>`).join("")}</ul>` +
    `<p class="ykpack__keys">${externalKey({ href: YUKI_PACKS_URL, label: `Buy ${p.name} on yukiai.app`, iconName: "external", tone: keyTone, size: "m", ariaLabel: `Buy ${p.name} pack ($${p.priceUsd} once) via PayPal on yukiai.app` })}</p>` +
    `</li>`
  );
}

function packs(): string {
  return (
    `<section class="yks yks--packs" id="packs" aria-labelledby="yk-packs" tabindex="-1">` +
    `<span id="plans" aria-hidden="true"></span>` +
    `<h2 class="yks__h" id="yk-packs">${tile("coin", "ink", "s")}<span>Credit packs</span>` +
    `<span class="sub__aside">${pad2(YUKI_PACKS.length)} packs · pay once</span></h2>` +
    `<p class="yks__lead">${esc(YUKI_PACKS_INTRO)}</p>` +
    `<ul class="ykpacks">${YUKI_PACKS.map(packCard).join("")}</ul>` +
    `<p class="yks__note">${icon("info", 2)}<span>${esc(YUKI_PACKS_NOTE)}</span></p>` +
    `</section>`
  );
}

// ------------------------------------------------------------------ sales and refunds

const mail = (): string => `<a class="link" href="mailto:${esc(YUKI_CONTACT_EMAIL)}">${esc(YUKI_CONTACT_EMAIL)}</a>`;

function refunds(): string {
  return (
    `<section class="yks yks--refunds" id="refunds" aria-labelledby="yk-refunds" tabindex="-1">` +
    `<h2 class="yks__h" id="yk-refunds">${tile("check", "ink", "s")}<span>Sales and refunds</span>` +
    `<span class="sub__aside">Pay once</span></h2>` +
    `<ul class="ykrefunds">` +
    YUKI_REFUNDS.map((line) => `<li>${icon("arrow", 2)}<span>${line.split("{email}").map(esc).join(mail())}</span></li>`).join("") +
    `</ul>` +
    `</section>`
  );
}

// ------------------------------------------------------------------ local setup tiers

function tiers(): string {
  return (
    `<section class="yks yks--tiers" aria-labelledby="yk-tiers">` +
    `<h2 class="yks__h" id="yk-tiers">${tile("grid", "ink", "s")}<span>Your PC, your setup</span>` +
    `<span class="sub__aside">${pad2(YUKI_TIERS.length)} tiers</span></h2>` +
    `<ol class="yktiers">` +
    YUKI_TIERS.map((t, i) =>
      `<li class="yktier yktier--${t.tone}" data-reveal="pop" style="--i:${i}">` +
      `<span class="yktier__rank" aria-hidden="true">${esc(t.rank)}</span>` +
      `<h3 class="yktier__name"><span class="sr">${esc(t.rank)} tier: </span>${esc(t.name)}</h3>` +
      `<p class="yktier__pc">${esc(t.pc)}</p>` +
      `<p class="yktier__gets">${icon("arrow", 2)}<span>${esc(t.gets)}</span></p></li>`,
    ).join("") +
    `</ol>` +
    `<p class="yks__note">${icon("info", 2)}<span>${esc(YUKI_TIERS_NOTE)}</span></p>` +
    `</section>`
  );
}

// ------------------------------------------------------------------ redirect callout & page foot

function getYukiBanner(): string {
  return (
    `<section class="yks yks--go" aria-labelledby="yk-go">` +
    `<div class="ykgo">` +
    `<div class="ykgo__brand">` +
    `<img class="ykgo__tile" src="/site/yuki/yuki-tile.svg" width="64" height="64" alt="" loading="lazy" decoding="async">` +
    `<div class="ykgo__copy">` +
    `<h2 class="ykgo__title" id="yk-go">${yukiLockupLine({ className: "ykgo__line" })}<span class="sr">Get YUKI on yukiai.app</span></h2>` +
    `<p class="ykgo__text">Get the Windows installer, web workspace, and latest updates directly on yukiai.app.</p>` +
    `</div></div>` +
    `<div class="ykgo__acts">` +
    externalKey({
      href: YUKI_SITE_URL,
      label: "Go to yukiai.app",
      iconName: "external",
      tone: "yk",
      size: "l",
      ariaLabel: "Open yukiai.app to download YUKI",
    }) +
    `</div>` +
    `</div>` +
    `</section>`
  );
}

function foot(): string {
  return (
    `<nav class="ykfoot" aria-label="YUKI: site, web app, terms, privacy, refunds and contact">` +
    `<div class="ykfoot__head">${yukiLockupLine({ className: "ykfoot__mark" })}<span class="ykfoot__sign" aria-hidden="true">Yuki</span></div>` +
    `<ul>` +
    YUKI_FOOT.map((l) => {
      const contact = l.href.startsWith("mailto:");
      const ext = l.external ? ' target="_blank" rel="noopener noreferrer"' : "";
      return (
        `<li><a href="${esc(l.href)}"${ext}>${icon(l.icon, 2)}<span>${esc(l.label)}</span>` +
        (contact ? `<span class="ykfoot__mail">${esc(YUKI_CONTACT_EMAIL)}</span>` : "") +
        `</a></li>`
      );
    }).join("") +
    `</ul></nav>`
  );
}

/** The whole /yuki/ page (external redirect to yukiai.app; no remade download flow). */
export function yukiPage(_d: DownloadEntry = yukiDownload(), o: { tiers?: boolean } = {}): string {
  return (
    `<div class="page page--yuki" data-yuki-page>` +
    `<div class="wrap">` +
    hero() +
    what() +
    screenshots() +
    packs() +
    refunds() +
    ((o.tiers ?? YUKI_TIERS_LIVE) ? tiers() : "") +
    getYukiBanner() +
    foot() +
    `</div></div>`
  );
}
