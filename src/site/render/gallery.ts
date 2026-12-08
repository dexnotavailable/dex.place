// The gallery: the collage (a home-page section and /gallery/) and
// /gallery/<id>/ (one piece).
//
// Dex: "dont name them, frame them nicely" and (2026-09-29) "arranged more
// close in a grid like a collage with adjustment for different aspect ratios,
// stuff shrink and grow as u hover". So: no visible titles (alt text stays),
// every piece in a sharp 2px frame, packed into justified rows with a 3px gap
// (src/site/collage.ts, build time). The hover field and the click-in viewer
// are progressive (motion/gallery.ts); without JS every piece is a plain link
// to its own page. Styles: styles/gallery.css.
//
// Display only: Dex's art never appears outside the gallery and its piece pages.

import { commissionsBlock } from "./stubs.ts";
import { collage, imageWidth, rowChrome, type LayoutName, type Slot } from "../collage.ts";
import { button, counter, icon, pageHead, sectionHead } from "./glyphs.ts";
import { esc, pad2 } from "./html.ts";
import type { GalleryItem, SiteContent } from "./types.ts";

const LAYOUT_KEYS: Readonly<Record<LayoutName, string>> = { wide: "w", mid: "m", narrow: "n" };

const orderCache = new WeakMap<readonly GalleryItem[], { placed: Placed[] }>();

export interface Placed {
  readonly item: GalleryItem;
  /** Position in the reading order (0-based). */
  readonly at: number;
  readonly slots: Readonly<Record<LayoutName, Slot>>;
}

/**
 * The gallery in reading order (row by row, left to right; the same order at
 * every width). The collage, the viewer and the piece pages all step through
 * pieces in this order, so "next" always means the same thing.
 */
export function galleryOrder(g: readonly GalleryItem[]): { placed: Placed[] } {
  // Every piece page asks for the same order; compute it once per content load.
  const cached = orderCache.get(g);
  if (cached) return cached;
  const c = collage(g);
  const placed = c.order.map((index, at) => ({
    item: g[index]!,
    at,
    slots: { wide: c.layouts.wide.slots[at]!, mid: c.layouts.mid.slots[at]!, narrow: c.layouts.narrow.slots[at]! },
  }));
  const result = { placed };
  orderCache.set(g, result);
  return result;
}

function slotVars(slots: Readonly<Record<LayoutName, Slot>>): string {
  return (Object.keys(LAYOUT_KEYS) as LayoutName[])
    .map((name) => `--fw${LAYOUT_KEYS[name]}:${slots[name].share.toFixed(5)};--gn${LAYOUT_KEYS[name]}:${slots[name].gaps}`)
    .join(";");
}

// ------------------------------------------------------- responsive images
//
// Every piece ships as its lossless display file plus smaller lossless copies
// (manifest `widths`, made by npm run gallery:derive). `sizes` states the
// width each image is actually drawn at, so the browser picks the smallest
// copy that is sharp on the screen in hand.
//
// The layout maths behind the numbers (styles/tokens.css, base.css,
// gallery.css): the collage box is the wrap, min(1200px, 100vw - 2 * --pad)
// with --pad = clamp(18px, 4.5vw, 48px), so it is 100vw - 36px below 400px,
// 91vw from 400px to 1066px, 100vw - 96px above that and 1200px from 1296px.
// Its container queries switch layouts at 600px and 1000px of box width, i.e.
// at 660px and 1096px of viewport. An image is its share of its row after the
// row's 3px gaps and every piece's 2px frame edges (collage.ts imageWidth).
//
// Phones get a cap: browsers take the smallest copy at or above the screen's
// full density, so a 3x phone would pull the 960/1280 copies (lossless, up to
// ~0.9 MB each) for tiles about 340 CSS px wide. Below the phone breakpoints
// the srcset stops at the copy nearest 2x of the image's width on a 390px
// phone: crisp at that size, a fraction of the bytes, and the full file is one
// tap away in the viewer.
//
// Tablets get one too. A 2x screen in the mid layout (660-1095px) would pull
// the 960/1280 copies for tiles 340-560 CSS px wide (13-15 s to the largest
// paint on a slow line), so there the srcset stops at the largest copy within
// 1.5x of the image's width on an 820px tablet, and never under 1x there. The
// cap sits behind `min-resolution: 1.5dppx`: a 1x window at those widths
// (a narrow desktop browser) keeps picking from every copy, as before.
//
// On a 1x desktop only the wide layout's lead pair is capped (leadWideCaps),
// and piece pages have their own caps per screen class (piecePhoneCap,
// pieceTabletCap, pieceDesktopCap), sharpened afterwards where the line
// allows (motion/piece.ts).

/** URL of a piece's smaller lossless copy, `w` pixels wide. */
export const galleryVariant = (src: string, w: number): string => src.replace(/\.webp$/, `-${w}.webp`);

/** Every width a piece comes in, ascending: its copies, then the display file. */
const allWidths = (item: GalleryItem): number[] => [...item.widths, item.width];
const urlAt = (item: GalleryItem, w: number): string => (w === item.width ? item.src : galleryVariant(item.src, w));
/** The smallest copy: film-strip thumbnails and the piece page's first paint. */
const thumb = (item: GalleryItem): string => urlAt(item, allWidths(item)[0]!);

/** srcset over a piece's copies and its display file, up to `max` pixels wide. */
export function artSrcset(item: GalleryItem, max = Infinity): string {
  const list = allWidths(item).filter((w) => w <= max);
  return (list.length ? list : [allWidths(item)[0]!]).map((w) => `${urlAt(item, w)} ${w}w`).join(", ");
}

/** The `src` for browsers without srcset: a mid-size copy, never the display file. */
function fallbackSrc(item: GalleryItem): string {
  return urlAt(item, [...item.widths].reverse().find((x) => x <= 640) ?? item.widths[0] ?? item.width);
}

/** The width nearest (on a log scale) to 2x a CSS width: the phone cap. */
export function phoneCap(item: GalleryItem, cssWidth: number): number {
  return nearest(item, 2 * cssWidth);
}

/** Viewport the phone caps are sized for. */
const PHONE_W = 390;
const PHONE_H = 844;
/** Below this the collage is its narrow (phone) layout. */
export const PHONE_COLLAGE = "(max-width: 659px)";
/** Below this the piece page uses its phone layout (gallery.css). */
export const PHONE_PIECE = "(max-width: 699px)";
/** Viewport width the tablet caps are sized for (iPad Air portrait; 768px tablets sit just under it). */
const TABLET_W = 820;
/** The collage's mid layout (container 600-999px, gallery.css) at any density. */
export const MID_COLLAGE = "(min-width: 660px) and (max-width: 1095px)";
/** The mid layout on a 1.5x-or-denser screen: a tablet. Its tiles are capped (tabletCap). */
export const TABLET_COLLAGE = `${MID_COLLAGE} and (min-resolution: 1.5dppx)`;
/**
 * TABLET_COLLAGE split at 850px, for the tablet lead tiles only (leadTabletCaps):
 * tablets up to an 11-inch one in portrait (768-834px), and the larger ones (1024px).
 */
export const TABLET_SMALL = "(min-width: 660px) and (max-width: 849px) and (min-resolution: 1.5dppx)";
export const TABLET_BIG = "(min-width: 850px) and (max-width: 1095px) and (min-resolution: 1.5dppx)";
/** The collage's wide layout. */
export const WIDE_COLLAGE = "(min-width: 1096px)";
/** The wide layout on a 1x screen: a desktop monitor. Its lead tiles are capped (leadWideCaps). */
export const WIDE_1X = `${WIDE_COLLAGE} and (max-resolution: 1dppx)`;
/** The wide layout on anything denser (WIDE_1X's complement, for preloads, which must not overlap). */
export const WIDE_DENSE = `${WIDE_COLLAGE} and (min-resolution: 1.01dppx)`;
/** Viewport the desktop caps are sized for. */
const DESKTOP_W = 1440;
const DESKTOP_H = 900;
/** A piece page on a 1.5x-or-denser screen past the phone layout: a tablet. Capped (pieceTabletCap). */
export const TABLET_PIECE = "(min-width: 700px) and (min-resolution: 1.5dppx)";
/** A piece page on any other screen past the phone layout: a desktop. Capped (pieceDesktopCap). */
export const DESKTOP_PIECE = "(min-width: 700px)";

const k4 = (n: number): string => n.toFixed(4);

const px = (n: number): string => `${Math.ceil(n)}px`;
/** calc() for an image in a slot when the collage box is `box` (a CSS length). */
const calcFor = (slot: Slot, box: string): string =>
  `calc((${box} - ${rowChrome(slot)}px) * ${k4(slot.share)})`;

function narrowSizes(slots: Readonly<Record<LayoutName, Slot>>): string {
  return [`(min-width: 400px) ${calcFor(slots.narrow, "91vw")}`, calcFor(slots.narrow, "100vw - 36px")].join(", ");
}

/** `sizes` in the mid layout. */
const midSizes = (slots: Readonly<Record<LayoutName, Slot>>): string => calcFor(slots.mid, "91vw");

/** `sizes` in the wide layout. */
function wideSizes(slots: Readonly<Record<LayoutName, Slot>>): string {
  return [`(min-width: 1296px) ${px(imageWidth(slots.wide, 1200))}`, calcFor(slots.wide, "100vw - 96px")].join(", ");
}

/** `sizes` for a collage tile across all three layouts. */
export function collageSizes(slots: Readonly<Record<LayoutName, Slot>>): string {
  return [
    `(min-width: 1296px) ${px(imageWidth(slots.wide, 1200))}`,
    `(min-width: 1096px) ${calcFor(slots.wide, "100vw - 96px")}`,
    `(min-width: 660px) ${midSizes(slots)}`,
    narrowSizes(slots),
  ].join(", ");
}

/**
 * `sizes` for the big image on a piece page (.piece__img in gallery.css): as
 * wide as the wrap less the frame (12px padding + 3px border a side), and no
 * taller than the viewport less the page chrome.
 */
export function pieceSizes(item: GalleryItem, phone: boolean): string {
  const a = k4(item.width / item.height);
  const tall = item.height > item.width ? 320 : 330;
  // The height cap, but never below the 220px min-height floor.
  const byHeight = (chrome: number) => `max(calc((100vh - ${chrome}px) * ${a}), ${Math.round((220 * item.width) / item.height)}px)`;
  const small = [`(min-width: 400px) min(calc(91vw - 30px), ${byHeight(260)})`, `min(calc(100vw - 66px), ${byHeight(260)})`];
  if (phone) return small.join(", ");
  return [
    `(min-width: 1296px) min(1170px, ${byHeight(tall)})`,
    `(min-width: 1067px) min(calc(100vw - 126px), ${byHeight(tall)})`,
    `(min-width: 700px) min(calc(91vw - 30px), ${byHeight(tall)})`,
    ...small,
  ].join(", ");
}

/** Width of the piece-page image on the reference phone (see pieceSizes). */
const piecePhoneWidth = (item: GalleryItem): number => Math.min(PHONE_W - 66, ((PHONE_H - 260) * item.width) / item.height);

/**
 * A piece page is often the first page a phone opens (a shared link), and its
 * big image is what the visitor waits for. On a slow phone line (Slow 4G,
 * ~200 KB/s) the image has to be about 200 KB to be on screen by 2.5 s, so
 * the phone cap here is the sharpest copy between 1x and 2x that fits that
 * budget: 1.5x or more for every piece but the grainiest, 09, whose 512 copy
 * (296 KB, 1.6x) held its page's largest paint at 2.9 s; it starts from its
 * 384 copy (198 KB, 1.2x) and sharpens where the line allows (motion/piece.ts).
 * The lead tiles on /gallery/ share the same budget between them (leadPhoneCaps).
 */
export const PIECE_PHONE_BUDGET = 200 * 1024;

/** The first copy at or above `css` pixels (the display file when none is). */
const atLeast = (item: GalleryItem, css: number): number => allWidths(item).find((w) => w >= css) ?? item.width;

function nearest(item: GalleryItem, want: number): number {
  return allWidths(item).reduce((best, w) => (Math.abs(Math.log(w / want)) < Math.abs(Math.log(best / want)) ? w : best));
}

/** The sharpest copy from `floor` to `top` inside PIECE_PHONE_BUDGET, else `floor` (else `top` without byte counts). */
function budgetCap(item: GalleryItem, top: number, floor: number): number {
  if (!item.bytes) return top;
  const fits = allWidths(item).filter((w) => w >= floor && w <= top && (item.bytes!.get(w) ?? Infinity) <= PIECE_PHONE_BUDGET);
  return fits.length ? fits[fits.length - 1]! : floor;
}

export function piecePhoneCap(item: GalleryItem): number {
  const css = piecePhoneWidth(item);
  return budgetCap(item, nearest(item, 2 * css), atLeast(item, css));
}

/** Width of the piece-page image in a `vw` x `vh` window past the phone layout (pieceSizes). */
export function pieceWidthAt(item: GalleryItem, vw: number, vh: number): number {
  const chrome = item.height > item.width ? 320 : 330;
  const byHeight = Math.max(((vh - chrome) * item.width) / item.height, (220 * item.width) / item.height);
  const byWidth = vw >= 1296 ? 1170 : vw >= 1067 ? vw - 126 : 0.91 * vw - 30;
  return Math.min(byWidth, byHeight);
}

// Tablets and desktops open piece pages from shared links too, and there the
// big image is drawn 470-1170 CSS px wide: a 2x tablet took the 2048 display
// file (1.8 MB, 11 s to the largest paint on a slow line) and a 1440x900
// desktop the 1280 copy (0.9 MB, 6.8 s). So they get caps in the lead tiles'
// style: the sharpest copy inside the same 200 KB budget, from the tablet cap
// (1.5x) on an 820x1180 tablet, or 1x on a 1440x900 desktop, down to half the
// drawn width. Portraits keep 1.1-1.6x; the big landscapes drop to 0.7-0.96x
// on a tablet and 0.5-0.63x on a 1440x900 desktop (a lossless 1x copy of the
// heaviest is 0.5 MB and more, which no slow line brings in by 2.5 s). A
// sharper copy follows once the budget copy has landed, on any line fast
// enough to bring it in time (motion/piece.ts): the capped <source>s (the
// phone's too) carry data-cap, and the <img> its copies' sizes in data-bytes.

/** The piece page's cap on a tablet (TABLET_PIECE), sized for an 820x1180 screen. */
export function pieceTabletCap(item: GalleryItem): number {
  const css = pieceWidthAt(item, TABLET_W, 1180);
  return budgetCap(item, tabletCap(item, css), atLeast(item, css / 2));
}

/** The piece page's cap on a desktop (DESKTOP_PIECE), sized for a 1440x900 screen at 1x. */
export function pieceDesktopCap(item: GalleryItem): number {
  const css = pieceWidthAt(item, DESKTOP_W, DESKTOP_H);
  return budgetCap(item, atLeast(item, css), atLeast(item, css / 2));
}

/** Width of a collage tile's image on the reference phone (see narrowSizes). */
const tilePhoneWidth = (slots: Readonly<Record<LayoutName, Slot>>): number => imageWidth(slots.narrow, PHONE_W - 36);
/** Width of a collage tile's image on the reference tablet (the mid layout's 91vw box). */
const tileTabletWidth = (slots: Readonly<Record<LayoutName, Slot>>): number => imageWidth(slots.mid, 0.91 * TABLET_W);

/**
 * The tablet cap for an image `cssWidth` wide on the reference tablet: the
 * largest copy within 1.5x of that width, but never a copy under 1x of it.
 */
export function tabletCap(item: GalleryItem, cssWidth: number): number {
  const all = allWidths(item);
  const oneX = all.find((w) => w >= cssWidth) ?? item.width;
  const within = all.filter((w) => w <= 1.5 * cssWidth);
  return Math.max(oneX, within[within.length - 1] ?? all[0]!);
}

// ------------------------------------------------------- the lead tiles
//
// On /gallery/ the collage is the page's main image, so its largest tiles on
// the first screen load at once, with high priority, straight from the markup
// (the browser's preload scanner starts them before the stylesheet is in).
// Which tiles those are depends on the layout, so each layout gets its own:
// a <picture> has one <source> per layout, and a tile's source is live (its
// srcset in place) only in the layouts where it leads. Elsewhere its sources
// wait in data-srcset like any deferred tile, so a tile that leads on a phone
// never costs a tablet a byte on its first load, and the other way round.
// - Phone (narrow): the lead (first in reading order) and its twin, the next
//   piece, the same shape, full width in the next row. The two are one size,
//   and which measures a pixel larger depends only on where their edges snap,
//   so a twin left to load after the lead became the page's largest paint
//   whenever it landed (6 s on a slow phone line). The pair loads together.
// - Tablet (mid): the largest picture in the first two rows, and any within
//   3% of it (today the big second-row piece, 03, which the phone pair's 960
//   copies used to hold back to 13-15 s), with its caps split at 850px
//   (leadTabletCaps: TABLET_SMALL, TABLET_BIG).
// - Desktop (wide): the phone's lead tiles, as before (the first row's pair),
//   on a 1x screen from copies of at least 0.9x (leadWideCaps).
// Each device class's lead tiles share one byte budget on its first load
// (PIECE_PHONE_BUDGET, 200 KB: about 2.5 s on a slow line), on /gallery/ and
// in the home section alike, so both pages share the same copies. Any larger
// tile the markup did not pick (a wider tablet, a page opened scrolled) is
// promoted when the stylesheet is in (render/layout.ts ARRIVAL).

/** Area of a piece's picture in the phone layout on the reference phone. */
function phoneArea(p: Placed): number {
  const w = tilePhoneWidth(p.slots);
  return (w * w * p.item.height) / p.item.width;
}

/** Area of a piece's picture in the mid layout on the reference tablet. */
function tabletArea(p: Placed): number {
  const w = tileTabletWidth(p.slots);
  return (w * w * p.item.height) / p.item.width;
}

/**
 * The tiles that load at once on a phone: the lead (first in reading order)
 * and every piece in the phone layout's first two rows that is at least as
 * large there as the lead, within 3% (a pixel's snapping either way).
 */
export function leadTiles(placed: readonly Placed[]): Placed[] {
  const lead = placed[0];
  if (!lead) return [];
  return placed.filter((p) => p === lead || (p.slots.narrow.row <= 1 && phoneArea(p) >= 0.97 * phoneArea(lead)));
}

/**
 * The tiles that load at once on a tablet: the largest picture in the mid
 * layout's first two rows (on screen on a 768x1024 or 820x1180 tablet) and
 * every piece there within 3% of it.
 */
export function tabletLeadTiles(placed: readonly Placed[]): Placed[] {
  const top = placed.filter((p) => p.slots.mid.row <= 1);
  const most = Math.max(0, ...top.map(tabletArea));
  return top.filter((p) => tabletArea(p) >= 0.97 * most);
}

/** A piece's copies from `top` down to `floor` (or just `top` when the floor is above it), sharpest first. */
const ladder = (item: GalleryItem, top: number, floor: number): number[] =>
  allWidths(item).filter((w) => w >= Math.min(floor, top) && w <= top).reverse();

/**
 * Caps for tiles that share the line on a first load: every tile steps down
 * its ladder one copy at a time, all together, until the lot fits
 * PIECE_PHONE_BUDGET, or every tile is on its last rung.
 */
function sharedCaps(tiles: readonly Placed[], ladders: readonly number[][]): Map<Placed, number> {
  const steps = Math.max(1, ...ladders.map((l) => l.length));
  for (let k = 0; k < steps; k++) {
    const caps = ladders.map((l) => l[Math.min(k, l.length - 1)]!);
    const bytes = tiles.reduce((sum, p, i) => sum + (p.item.bytes?.get(caps[i]!) ?? 0), 0);
    if (bytes <= PIECE_PHONE_BUDGET || k === steps - 1) return new Map(tiles.map((p, i) => [p, caps[i]!]));
  }
  return new Map();
}

/**
 * Phone caps for the phone's lead tiles: the sharpest copies between 1.5x
 * and 2x of each tile's width that together fit the budget, or the 1.5x
 * copies when nothing sharper fits. A lone lead keeps its plain cap
 * (phoneCap) whenever that fits.
 */
export function leadPhoneCaps(tiles: readonly Placed[]): Map<Placed, number> {
  return sharedCaps(
    tiles,
    tiles.map((p) => {
      const css = tilePhoneWidth(p.slots);
      return ladder(p.item, phoneCap(p.item, css), nearest(p.item, 1.5 * css));
    }),
  );
}

/** Pixels in a piece's copy `w` wide. */
const pixels = (item: GalleryItem, w: number): number => w * Math.round((w * item.height) / item.width);

/** The two tablet classes: the screen a lead's cap ladder is sized for, and the class's widest screen. */
const TABLET_CLASSES = { small: { ref: TABLET_W, max: 849 }, big: { ref: 1024, max: 1095 } } as const;
export type TabletClass = keyof typeof TABLET_CLASSES;

/**
 * Tablet caps for the tablet's lead tiles (tabletLeadTiles) in one tablet
 * class (TABLET_SMALL or TABLET_BIG): the sharpest copies from the tablet
 * cap (1.5x) of each tile's width on the class's reference tablet down to a
 * floor, that together fit the budget, or the floors when nothing sharper
 * fits. A browser scores an upscaled image by its own pixels for Largest
 * Contentful Paint, so a lead drawn from fewer pixels than another tile on
 * the screen scores would lose the largest paint to it when it lands: 03 at
 * its 512 copy lost to 04 at 640 (5.6-7.2 s at 820x1180), and at its 560 copy
 * to 04 at 640 on a 1024x1366 tablet (5.5 s). So the floor is the first copy
 * with at least as many pixels as any other tile can score on the class's
 * widest screen at its tablet cap, and never under 0.9x there (soft at 2x).
 * Today: 560 up to 849px (1.0-1.07x at 768-820, 208 KB), 640 from 850px (as
 * before the split: 0.86-0.92x at 1024-1095, 262 KB).
 */
export function leadTabletCaps(placed: readonly Placed[], size: TabletClass): Map<Placed, number> {
  const { ref, max } = TABLET_CLASSES[size];
  const tiles = tabletLeadTiles(placed);
  const rival = Math.max(
    0,
    ...placed
      .filter((p) => !tiles.includes(p))
      .map((p) => {
        const w = imageWidth(p.slots.mid, 0.91 * max);
        return Math.min((w * w * p.item.height) / p.item.width, pixels(p.item, tabletCap(p.item, tileTabletWidth(p.slots))));
      }),
  );
  return sharedCaps(
    tiles,
    tiles.map((p) => {
      const css = imageWidth(p.slots.mid, 0.91 * ref);
      const outscores = allWidths(p.item).find((w) => pixels(p.item, w) >= rival) ?? p.item.width;
      return ladder(p.item, tabletCap(p.item, css), Math.max(outscores, atLeast(p.item, 0.9 * css)));
    }),
  );
}

/** Width of a collage tile's image on the reference desktop (the wide layout's box, 1200px there). */
const tileDesktopWidth = (slots: Readonly<Record<LayoutName, Slot>>): number => imageWidth(slots.wide, Math.min(1200, DESKTOP_W - 96));

/**
 * Desktop caps for the wide layout's lead tiles on a 1x screen (WIDE_1X):
 * the sharpest copies from 1x down to 0.9x of each tile's width on a
 * 1440x900 desktop that together fit the budget, or the 0.9x copies when
 * nothing sharper fits. At 1x a copy 0.9x or more of the drawn width loses
 * no visible detail; the first-row pair (01, 02: 595 CSS px) then comes from
 * the 560 copies (222 KB together) instead of the 640s (277 KB), which held
 * the page's largest paint at 2.52-2.56 s on a slow line. Two landscapes of
 * one shape drawn from the same copy score the same area for Largest
 * Contentful Paint (their own pixels), so neither can take it from the other
 * by landing second.
 */
export function leadWideCaps(tiles: readonly Placed[]): Map<Placed, number> {
  return sharedCaps(
    tiles,
    tiles.map((p) => {
      const css = tileDesktopWidth(p.slots);
      return ladder(p.item, atLeast(p.item, css), atLeast(p.item, 0.9 * css));
    }),
  );
}

// Collage tiles that do not lead are deferred: their sources sit in
// data-srcset / data-src and motion/defer.ts moves them into srcset / src once
// the lead images have landed and the tile is within half a screen of view. A
// phone's first load is then the first screen, not the whole wall (native lazy
// loading fetches ~1250px ahead, which on a phone is every tile). <noscript>
// carries the plain image, and the head script (layout.ts) releases them if
// main.ts never runs. A tile that leads in some layouts only (the lead tiles)
// is deferred as a whole too, with only those layouts' sources live.

/** The layouts a tile loads at once in (the lead tiles on /gallery/). */
interface Live {
  readonly phone: boolean;
  readonly tablet: boolean;
  readonly wide: boolean;
}

const NONE: Live = { phone: false, tablet: false, wide: false };
const ALL: Live = { phone: true, tablet: true, wide: true };

/**
 * A tile's phone and tablet caps; a tablet lead's cap on the larger tablets
 * (TABLET_BIG) when it differs there; and its 1x desktop cap when it leads
 * the wide layout.
 */
interface Caps {
  readonly phone: number;
  readonly tablet: number;
  readonly tabletBig?: number;
  readonly wide?: number;
}

/** A tile's tablet <source> media and srcsets: split at 850px for a lead whose caps differ there. */
function tabletSets(item: GalleryItem, caps: Caps): [string, string][] {
  if (caps.tabletBig === undefined || caps.tabletBig === caps.tablet) return [[TABLET_COLLAGE, artSrcset(item, caps.tablet)]];
  return [
    [TABLET_SMALL, artSrcset(item, caps.tablet)],
    [TABLET_BIG, artSrcset(item, caps.tabletBig)],
  ];
}

/**
 * A tile's <source>s and <img>, in selection order: phone, tablet, then
 * the mid (1x) layout where its liveness differs from the <img> (which is
 * live only when the tile leads everywhere), the wide layout at 1x for a
 * wide lead tile (its desktop cap), and the wide layout where its liveness
 * differs from the <img>; elsewhere the <img> covers them with the same srcset.
 */
function tileSources(p: Placed, caps: Caps, live: Live, tail: string): string {
  const { item, slots } = p;
  const img = live.phone && live.tablet && live.wide;
  const at = (attr: string, on: boolean) => (on ? attr : `data-${attr}`);
  const source = (media: string, srcset: string, sizes: string, on: boolean) =>
    `<source media="${media}" ${at("srcset", on)}="${srcset}" sizes="${sizes}" />`;
  return (
    source(PHONE_COLLAGE, artSrcset(item, caps.phone), narrowSizes(slots), live.phone) +
    tabletSets(item, caps).map(([media, srcset]) => source(media, srcset, midSizes(slots), live.tablet)).join("") +
    (live.tablet !== img ? source(MID_COLLAGE, artSrcset(item), midSizes(slots), live.tablet) : "") +
    (caps.wide !== undefined ? source(WIDE_1X, artSrcset(item, caps.wide), wideSizes(slots), live.wide) : "") +
    (live.wide !== img ? source(WIDE_COLLAGE, artSrcset(item), wideSizes(slots), live.wide) : "") +
    `<img class="art__img" ${at("src", img)}="${fallbackSrc(item)}" ${at("srcset", img)}="${artSrcset(item)}" sizes="${collageSizes(slots)}" ` +
    `width="${item.width}" height="${item.height}" alt="${esc(item.alt)}" ${tail}/>`
  );
}

/** A tile's picture. `caps`: its phone and tablet caps; `live`: the layouts it loads at once in. */
function tileImage(p: Placed, caps: Caps, live: Live): string {
  const { item } = p;
  const lead = live.phone || live.tablet || live.wide;
  const all = live.phone && live.tablet && live.wide;
  const picture =
    `<picture class="art__pic"${all ? "" : " data-defer"}>` +
    tileSources(
      p,
      caps,
      live,
      (lead ? `loading="eager" fetchpriority="high" ` : "") +
        `decoding="async" style="view-transition-name:art-${item.id};aspect-ratio:${item.width}/${item.height}" `,
    ) +
    `</picture>`;
  if (all) return picture;
  return picture + `<noscript><picture class="art__pic">${tileSources(p, caps, ALL, `loading="lazy" decoding="async" `)}</picture></noscript>`;
}

function artTile(p: Placed, total: number, caps: Caps, live: Live): string {
  const { item } = p;
  const portrait = item.height > item.width;
  return (
    `<li class="art ${portrait ? "art--p" : "art--l"}" style="${slotVars(p.slots)};--ar:${k4(item.width / item.height)}">` +
    `<a class="art__link" href="/gallery/${item.id}/" aria-label="Open piece ${pad2(p.at + 1)} of ${pad2(total)}" data-piece="${item.id}" ` +
    `data-src="${item.src}" data-srcset="${artSrcset(item)}" data-w="${item.width}" data-h="${item.height}">` +
    tileImage(p, caps, live) +
    `<span class="art__open" aria-hidden="true">${icon("plus", 2)}</span>` +
    `</a></li>`
  );
}

/** The click-in viewer. A closed <dialog> never renders, so without JS it is inert. */
function viewer(): string {
  return (
    `<dialog class="viewer" data-viewer aria-label="Piece viewer">` +
    `<div class="viewer__bg" aria-hidden="true"></div>` +
    `<div class="viewer__stage" data-viewer-stage>` +
    `<figure class="viewer__frame" data-viewer-frame>` +
    `<img class="viewer__lo" alt="" decoding="async" data-viewer-lo />` +
    `<img class="viewer__hi" alt="" decoding="async" data-viewer-hi />` +
    `</figure></div>` +
    `<div class="viewer__bar">` +
    `<p class="viewer__count counter" data-viewer-count aria-live="polite"></p>` +
    `<a class="btn btn--paper btn--s viewer__full" data-viewer-full target="_blank" rel="noopener noreferrer" aria-label="Open full-size artwork in a new tab">Full size</a>` +
    `<button class="btn btn--paper btn--m btn--icon viewer__close" type="button" data-viewer-close aria-label="Close" autofocus>` +
    `<span class="btn__ic">${icon("close", 3)}</span></button>` +
    `</div>` +
    `<button class="btn btn--paper btn--m btn--icon viewer__nav viewer__nav--prev" type="button" data-viewer-go="-1" aria-label="Previous piece">` +
    `<span class="btn__ic">${icon("arrow-left", 3)}</span></button>` +
    `<button class="btn btn--paper btn--m btn--icon viewer__nav viewer__nav--next" type="button" data-viewer-go="1" aria-label="Next piece">` +
    `<span class="btn__ic">${icon("arrow", 3)}</span></button>` +
    `</dialog>`
  );
}

/** Each layout's lead tiles and every tile's caps. */
interface LeadPlan {
  readonly phone: readonly Placed[];
  readonly tablet: readonly Placed[];
  caps(p: Placed): Caps;
}

/**
 * The lead tiles and their shared budgets, the same on /gallery/ and in the
 * home section: arriving at /#gallery puts the same tiles on a phone's or a
 * tablet's first screen (ARRIVAL), and the two pages then share the same
 * copies.
 */
function leadPlan(placed: readonly Placed[]): LeadPlan {
  const phone = leadTiles(placed);
  const tablet = tabletLeadTiles(placed);
  const phoneCaps = leadPhoneCaps(phone);
  const tabletCaps = leadTabletCaps(placed, "small");
  const tabletBigCaps = leadTabletCaps(placed, "big");
  // Desktop keeps the phone's lead tiles (the first row's pair there).
  const wideCaps = leadWideCaps(phone);
  return {
    phone,
    tablet,
    caps: (p) => ({
      phone: phoneCaps.get(p) ?? phoneCap(p.item, tilePhoneWidth(p.slots)),
      tablet: tabletCaps.get(p) ?? tabletCap(p.item, tileTabletWidth(p.slots)),
      tabletBig: tabletBigCaps.get(p),
      wide: wideCaps.get(p),
    }),
  };
}

// ------------------------------------------------ arriving at /#gallery
//
// A Gallery link from any page opens the home page at its gallery section.
// There every tile is deferred, and ARRIVAL (render/layout.ts) can only start
// the first screen's tiles once the whole body is parsed and laid out, over a
// second into a slow line. A phone's lead (77 KB) landed at 2.2-2.6 s from
// there, a tablet's (03's 640 copy, 262 KB) at 2.7-3.3 s.
// So the home page's <head> ends with a script that, only when the address
// ends in #gallery, adds a preload for each layout's lead on that screen. It
// runs as soon as the stylesheet is in, before the body is even parsed. (Put
// ahead of the stylesheet it won a tablet nothing, the line being full from
// the start either way, and cost every screen its first paint: 1.5-2.1 s
// against 1.3-1.8 s.) It starts:
// - phone: the first tile, atop the section on every phone (its twin sits
//   below the fold on most, and ARRIVAL still starts it when it is in view);
// - tablet: the tablet lead tiles (tabletLeadTiles), with their shared caps,
//   one preload per tablet class where the caps differ;
// - desktop: the first row's pair (the phone's lead tiles, as on /gallery/),
//   at their desktop caps on a 1x screen (WIDE_1X) and uncapped on denser
//   ones (WIDE_DENSE: preload media must not overlap, or both would load).
// Each preload carries its tile's <source> media, srcset and sizes, so the
// browser picks the very copy the tile will pick, and the tile reuses it.
// A 1x window in the mid layout (a narrow desktop browser) gets none: its
// lead is a 960 copy that no head start brings under 2.5 s, and it would hold
// back everything else.

/**
 * The script that closes the home page's <head> (see above): preloads each layout's
 * first-screen lead when the page opens at #gallery. Empty without pieces.
 */
export function galleryArrival(content: SiteContent): string {
  const { placed } = galleryOrder(content.gallery);
  const first = placed[0];
  if (!first) return "";
  const plan = leadPlan(placed);
  const links: [string, string, string][] = [
    [PHONE_COLLAGE, artSrcset(first.item, plan.caps(first).phone), narrowSizes(first.slots)],
    ...plan.tablet.flatMap((p) => tabletSets(p.item, plan.caps(p)).map(([media, srcset]): [string, string, string] => [media, srcset, midSizes(p.slots)])),
    ...plan.phone.flatMap((p): [string, string, string][] => [
      [WIDE_1X, artSrcset(p.item, plan.caps(p).wide), wideSizes(p.slots)],
      [WIDE_DENSE, artSrcset(p.item), wideSizes(p.slots)],
    ]),
  ];
  // JSON is valid JS; "<" is escaped so no value can close the <script>.
  const data = JSON.stringify(links).replace(/</g, "\\u003c");
  return (
    `<script>if(location.hash==="#gallery")${data}.forEach(function(p){var l=document.createElement("link");` +
    `l.rel="preload";l.as="image";l.media=p[0];l.setAttribute("imagesrcset",p[1]);l.setAttribute("imagesizes",p[2]);` +
    `l.setAttribute("fetchpriority","high");document.head.appendChild(l)})</script>`
  );
}

/**
 * The collage and its viewer. `lead`: each layout's lead tiles (leadTiles,
 * tabletLeadTiles) load at once with high priority (only where the collage is
 * the page's main image, /gallery/); otherwise every tile waits for its turn.
 */
export function collageBlock(content: SiteContent, lead: boolean): string {
  const g = content.gallery;
  if (!g.length) return `<p class="empty">Nothing here yet.</p>`;
  const { placed } = galleryOrder(g);
  const plan = leadPlan(placed);
  const tile = (p: Placed): string => {
    // Desktop keeps the phone's lead tiles (the first row's pair there).
    const live: Live = lead ? { phone: plan.phone.includes(p), tablet: plan.tablet.includes(p), wide: plan.phone.includes(p) } : NONE;
    return artTile(p, g.length, plan.caps(p), live);
  };
  return (
    `<div class="collage-box">` +
    `<ul class="collage" data-collage>` +
    placed.map(tile).join("") +
    `</ul></div>` +
    viewer()
  );
}

/** The gallery as a home-page section (h2), all tiles deferred. */
export function gallerySection(content: SiteContent): string {
  const n = content.gallery.length;
  return (
    `<section class="sec sec--gallery" id="gallery" aria-labelledby="gallery-title">` +
    `<div class="wrap">` +
    sectionHead({ id: "gallery-title", kicker: "gallery", title: "Gallery", tone: "yellow", icon: "frame", aside: `${pad2(n)} pieces`, more: { href: "/gallery/", label: "See all" } }) +
    collageBlock(content, false) +
    `</div></section>`
  );
}

export function galleryPage(content: SiteContent): string {
  const g = content.gallery;
  return (
    `<div class="page page--gallery">` +
    `<div class="wrap">` +
    pageHead({ kicker: "gallery", title: "Gallery", tone: "yellow", icon: "frame", aside: `${pad2(g.length)} pieces` }) +
    collageBlock(content, true) +
    commissionsBlock(2) +
    `</div></div>`
  );
}

/** One piece at its own URL: shareable, readable without JS. */
export function piecePage(content: SiteContent, index: number): string {
  const g = content.gallery;
  const { placed } = galleryOrder(g);
  const at = placed.findIndex((p) => p.item === g[index]);
  const here = placed[at]!;
  const prev = placed[(at - 1 + placed.length) % placed.length]!;
  const next = placed[(at + 1) % placed.length]!;
  const item = here.item;
  const strip = placed
    .map((p) => {
      const current = p.at === at;
      return (
        `<li><a class="film__link${current ? " is-here" : ""}" href="/gallery/${p.item.id}/"${current ? ' aria-current="page"' : ""} ` +
        `aria-label="Piece ${pad2(p.at + 1)} of ${pad2(placed.length)}">` +
        // Thumbnails are 42px tall: the smallest copy is already 2x or more.
        // Deferred (motion/defer.ts) until the big image has landed, so they
        // don't race it.
        `<img data-defer="lead" data-src="${thumb(p.item)}" width="${p.item.width}" height="${p.item.height}" alt="" decoding="async" style="aspect-ratio:${p.item.width}/${p.item.height}" />` +
        `<noscript><img src="${thumb(p.item)}" width="${p.item.width}" height="${p.item.height}" alt="" loading="lazy" decoding="async" /></noscript></a></li>`
      );
    })
    .join("");
  return (
    `<div class="page page--piece">` +
    `<div class="wrap">` +
    `<nav class="piece__top" aria-label="Gallery">` +
    button({ href: "/gallery/", label: "Gallery", icon: "arrow-left", iconFirst: true, size: "s" }) +
    // The piece's place on the wall (reading order), like the viewer's
    // counter; the arrows walk the wall in the same order. The URL keeps the
    // catalogue id, so shared links never move.
    counter(at + 1, g.length, "piece__count") +
    `</nav>` +
    `<h1 class="sr">Gallery, piece ${pad2(at + 1)} of ${pad2(g.length)}</h1>` +
    `<figure class="piece ${item.height > item.width ? "piece--p" : "piece--l"}" data-reveal="pop-block">` +
    `<div class="piece__frame">` +
    // The smallest copy paints first as the image's own background, so the
    // piece is on screen within a moment even on a slow phone; the sharp copy
    // then draws over it.
    // Each screen class starts from its budget copy (phone, tablet, desktop);
    // the <img> keeps every copy for motion/piece.ts to sharpen from.
    `<picture class="piece__pic">` +
    `<source media="${PHONE_PIECE}" srcset="${artSrcset(item, piecePhoneCap(item))}" sizes="${pieceSizes(item, true)}" data-cap />` +
    `<source media="${TABLET_PIECE}" srcset="${artSrcset(item, pieceTabletCap(item))}" sizes="${pieceSizes(item, false)}" data-cap />` +
    `<source media="${DESKTOP_PIECE}" srcset="${artSrcset(item, pieceDesktopCap(item))}" sizes="${pieceSizes(item, false)}" data-cap />` +
    `<img class="piece__img" src="${fallbackSrc(item)}" srcset="${artSrcset(item)}" sizes="${pieceSizes(item, false)}" ` +
    (item.bytes ? `data-bytes="${allWidths(item).map((w) => item.bytes!.get(w) ?? 0).join(" ")}" ` : "") +
    `width="${item.width}" height="${item.height}" alt="${esc(item.alt)}" fetchpriority="high" decoding="async" ` +
    `style="view-transition-name:art-${item.id};--ar:${k4(item.width / item.height)};background-image:url(${thumb(item)})" /></picture>` +
    `</div>` +
    `<figcaption class="piece__full"><a class="btn btn--paper btn--s" href="${item.src}" target="_blank" rel="noopener noreferrer" aria-label="Open full-size artwork in a new tab">Full size</a></figcaption></figure>` +
    `<nav class="piece__pager" aria-label="More pieces">` +
    `<a class="btn btn--paper btn--m btn--icon" href="/gallery/${prev.item.id}/" rel="prev" data-key="ArrowLeft" aria-label="Previous piece">` +
    `<span class="btn__ic">${icon("arrow-left", 3)}</span></a>` +
    `<ul class="film">${strip}</ul>` +
    `<a class="btn btn--paper btn--m btn--icon" href="/gallery/${next.item.id}/" rel="next" data-key="ArrowRight" aria-label="Next piece">` +
    `<span class="btn__ic">${icon("arrow", 3)}</span></a>` +
    `</nav>` +
    // the keys the page answers to (motion/keys.ts), for a visitor with a keyboard
    `<p class="piece__keys"><kbd>←</kbd><kbd>→</kbd><span>the pieces before and after</span><kbd>Home</kbd><kbd>End</kbd><span>first and last</span><kbd>Esc</kbd><span>back to the gallery</span></p>` +
    `</div></div>`
  );
}
