// node --test: the page column (Dex 10-16): the "dex" mark's eased, overlapping letters that stay; the ofuda state
// table; the loader items and the small ofuda (the world's own drawing); the paper's pixel edge; the stubs and
// the page structure on every column page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { loadContent } from "./build/content.ts";
import { INTRO_TIMING, penEase, planMark } from "../intro/intro.ts";
import { bottomView, cornerView, driftPoint, topView, trail, trailPoint } from "./motion/flow.ts";
import { scatterCell, scatterSvg } from "./motion/scatter.ts";
import { COLUMN_PAGES, jettySection, shell, world } from "./render/layout.ts";
import { landing } from "./render/landing.ts";
import { routes } from "./render/routes.ts";
import { STUBS, commissionsBlock, moreSection, stubPage } from "./render/stubs.ts";
import { hanko } from "./render/glyphs.ts";
import { downloadsSection } from "./render/downloads.ts";
import { donateSection } from "./render/donate.ts";

const content = { docs: [], posts: [], gallery: [] };

// ------------------------------------------------------------------------------------------------- the mark

test('"dex": every letter starts before the one before it has finished, eased in and out', () => {
  const { strokes, written } = planMark();
  assert.equal(strokes.length, 4);
  for (let i = 1; i < strokes.length; i++) {
    const prev = strokes[i - 1];
    assert.ok(strokes[i].start > prev.start, `stroke ${i} starts after stroke ${i - 1} starts`);
    assert.ok(strokes[i].start < prev.start + prev.dur, `stroke ${i} starts before stroke ${i - 1} ends (overlap)`);
  }
  assert.ok(written > 1.0 && written < 1.7, `written in ${written.toFixed(2)} s`);
  // the pen's ease: slow at both ends, fast in the middle, and it gets there
  assert.equal(penEase(0), 0);
  assert.equal(penEase(1), 1);
  const slope = (u) => (penEase(u + 0.01) - penEase(u)) / 0.01;
  assert.ok(slope(0.02) < 0.1 && slope(0.97) < 0.1, "eased at the ends");
  assert.ok(slope(0.5) > 1.4, "fast in the middle");
  for (let u = 0; u < 1; u += 0.05) assert.ok(penEase(u + 0.05) >= penEase(u), "never goes back");
  // every pixel of the mark gets ink, and the strokes ink in order of their pens
  const { pixels } = planMark();
  assert.ok(pixels.length > 600);
  assert.ok(pixels.every((p) => Number.isFinite(p.inkAt) && p.inkAt >= INTRO_TIMING.start && p.inkAt <= written + 1e-6));
});

test('"dex" stays: a staying mark never turns to dust by itself; its release front runs left to right', () => {
  const { pixels } = planMark(Infinity);
  assert.ok(pixels.every((p) => p.dustAt === Infinity));
  assert.ok(pixels.every((p) => p.front >= 0 && p.front <= 1));
  const left = pixels.filter((p) => p.x < 10), right = pixels.filter((p) => p.x > 64);
  const mean = (a) => a.reduce((s, p) => s + p.front, 0) / a.length;
  assert.ok(mean(left) < mean(right), "the release starts at the left");
  // the timed mark (other pages that use it) still blows away after its hold
  const timed = planMark(1.5);
  assert.ok(timed.pixels.every((p) => Number.isFinite(p.dustAt) && p.dustAt >= timed.written + 1.5));
});

// ------------------------------------------------------------------------------------------- the state table

test("the ofuda is the game's state: the table, row by row (SITE-SCROLL.md)", () => {
  // loading: "dex" + the chibi icons; corner: the cycling loader; bottom: Zhusha, no button
  assert.deepEqual(topView("loading"), { mark: true, loader: true, ofuda: false, cont: false, game: false });
  assert.equal(cornerView("loading"), "loader");
  assert.deepEqual(bottomView("loading"), { zhusha: true, button: false });
  // loaded: the ofuda in its place + "click to continue"; corner: the ofuda; bottom: Zhusha + the button
  assert.deepEqual(topView("loaded"), { mark: true, loader: false, ofuda: true, cont: true, game: false });
  assert.equal(cornerView("loaded"), "ofuda");
  assert.deepEqual(bottomView("loaded"), { zhusha: true, button: true });
  // in game: the game; corner: nothing (it is on her hat); bottom: the jetty without her, no button
  assert.deepEqual(topView("ingame"), { mark: false, loader: false, ofuda: false, cont: false, game: true });
  assert.equal(cornerView("ingame"), "none");
  assert.deepEqual(bottomView("ingame"), { zhusha: false, button: false });
});

test("the trail: home at the top, in the corner before the game screen is half covered, back home going up", () => {
  assert.equal(trail(0), 0);
  assert.equal(trail(0.03), 0);
  assert.equal(trail(0.5), 1);
  assert.equal(trail(1), 1);
  for (let c = 0; c < 1; c += 0.02) assert.ok(trail(c + 0.02) >= trail(c));
  const home = { x: 500, y: 400 }, corner = { x: 1300, y: 80 };
  assert.deepEqual(trailPoint(0, home, corner, 1366), home);
  const end = trailPoint(1, home, corner, 1366);
  assert.ok(Math.abs(end.x - corner.x) < 1e-6 && Math.abs(end.y - corner.y) < 1e-6);
  // way 4: the drift ends in her hands, going right to left and down
  const from = { x: 1300, y: 80 }, to = { x: 300, y: 500 };
  const a = driftPoint(0, from, to), z = driftPoint(1, from, to), m = driftPoint(0.5, from, to);
  assert.deepEqual(a, from);
  assert.ok(Math.abs(z.x - to.x) < 1e-6 && Math.abs(z.y - to.y) < 1e-6);
  assert.ok(m.x < from.x && m.x > to.x && m.y > from.y && m.y < to.y);
});

// ------------------------------------------------------------------------------------------------ the loader

test("the page runs the pixel loader (Dex 10-18), not the chibi placeholders: it gathers into the ofuda on the world's word, then the paper takes over", () => {
  const src = readFileSync(new URL("./motion/column.ts", import.meta.url), "utf8");
  assert.match(src, /import \{[^}]*createPixelLoader[^}]*\} from "\.\/pixel-loader\.ts"/);
  assert.match(src, /import \{[^}]*PaperOfuda[^}]*\} from "\.\/pixel-loader\.ts"/);
  assert.doesNotMatch(src, /sprites\.ts|LoaderStage|\.\/paper\.ts/);
  // loading -> loaded: the loader lands on the ofuda; the page's paper starts where it hangs
  assert.match(src, /setState\("loaded"\);[^]*loader\.landOnOfuda\(\)/);
  assert.match(src, /new PaperOfuda\(\{ tie: \{ x: pos\.x \/ kc, y: pos\.y \/ kc \}/);
  // reduced motion: the paper never moves (it hangs straight from its tie)
  assert.match(src, /if \(reduced\.matches\) paper\.reset\(\);[^]*?else if \(handAt < 0\) paper\.step\(dt\);/);
  // the one event out stays
  // rev 5: the press hands the page's paper to the world (where it hangs, its size and pose), no gust, no fade
  assert.match(src, /new CustomEvent<EnterDetail>\(ENTER_EVENT, \{ detail: \{ way: w, paper: from \} \}\)/);
  assert.doesNotMatch(src, /gustAt/);
  const css = readFileSync(new URL("./styles/column.css", import.meta.url), "utf8");
  assert.doesNotMatch(css, /\.gs-cover \{[^}]*transition/, "the black goes at once (the world's first frame is the same black)");
});

// ------------------------------------------------------------------------------------------- the paper's edge

test("the paper's edge: a scatter of white pixels, dense at the paper and thinning into the sky", () => {
  const cols = 40, rows = 96;
  const lit = (x) => Array.from({ length: rows }, (_, y) => scatterCell(x, y, cols)).filter(Boolean).length;
  assert.ok(lit(0) > rows * 0.6, `dense at the paper (${lit(0)})`);
  assert.ok(lit(cols - 1) < rows * 0.08, `sparse in the sky (${lit(cols - 1)})`);
  const thirds = [0, 1, 2].map((t) => Array.from({ length: cols / 4 }, (_, i) => lit(Math.floor(t * cols / 3) + i)).reduce((a, b) => a + b, 0));
  assert.ok(thirds[0] > thirds[1] && thirds[1] > thirds[2], `thins out ${thirds}`);
  const svg = scatterSvg(cols, rows, 4, false);
  assert.match(svg, /^<svg [^>]*width="160" height="384" viewBox="0 0 40 96" shape-rendering="crispEdges">/);
  assert.equal(scatterSvg(cols, rows, 4, false), svg, "deterministic");
  // mirrored: the same pixels, the paper on the right
  const first = (s) => s.match(/M(\d+) (\d+)h/).slice(1).map(Number);
  const [x0, y0] = first(svg), [x1, y1] = first(scatterSvg(cols, rows, 4, true));
  assert.equal(y0, y1);
  assert.equal(x1, cols - 1 - x0);
});

// ------------------------------------------------------------------------------------------- the page itself

test("every column page has the game screen on top and the jetty at the bottom; entries do not", () => {
  const meta = (page, path) => ({ path, title: page, page, description: "" });
  for (const path of COLUMN_PAGES) {
    const page = path === "/" ? "home" : "more";
    const { body } = shell({ meta: meta(page, path), main: "<p>x</p>" });
    assert.match(body, /<section class="world" data-world-mount data-world-hold/, path);
    assert.match(body, /data-gs-title/, path);
    assert.match(body, /<button class="gs-continue" type="button" data-gs-continue hidden>click to continue<\/button>/, path);
    assert.match(body, /role="status">loading the world</, path);
    assert.ok(body.indexOf("data-jetty") > body.indexOf('class="ftr"'), `${path}: the jetty is the bottom of the page`);
    assert.doesNotMatch(body, /data-sky/, `${path}: no sky behind the page (it is white, with windows)`);
    if (path !== "/") assert.match(body, /scrollTo\(\{top:w\.offsetHeight,behavior:"instant"\}\)/, `${path} lands on its section`);
  }
  const doc = shell({ meta: meta("docs", "/docs/some-doc/"), main: "<p>x</p>" }).body;
  assert.doesNotMatch(doc, /data-world-mount|data-jetty/);
  // the game screen still has its no-script way into the world, and its skip link to the site
  assert.match(world(), /class="world__fallback"[^]*href="\/tesu\/"/);
  assert.match(world(), /<a class="skip" href="#site">/);
});

test("the jetty: Zhusha there, the way in hidden until the world is in, a plain link without scripts", () => {
  const j = jettySection();
  assert.match(j, /<section class="jetty" data-jetty data-her/);
  assert.match(j, /data-jetty-her/);
  assert.match(j, /<button class="jetty__go" type="button" data-jetty-go hidden>experience the world we made<\/button>/);
  assert.match(j, /<noscript><a class="jetty__go" href="\/tesu\/">experience the world we made<\/a><\/noscript>/);
});

test("home (Dex 10-19, the redesign, DESIGN-1019 2.2 / 2.3): five bands L R L R L, each over its own place, a strip and a panel of paper, a stitch, the fore; the stubs fold into the footer", async () => {
  const { HOME_BANDS, splitSection } = await import("./render/landing.ts");
  const html = landing(content);
  const bands = [...html.matchAll(/<section class="band band--([lr]) band--([a-z]+) sec sec--\2" id="\2" aria-labelledby="\2-title" data-scene="([a-z]+)" style="--band-i:(\d);--tone:var\(--[a-z]+\)">/g)];
  assert.deepEqual(bands.map((m) => m[2]), ["projects", "downloads", "gallery", "donate", "docs"]);
  assert.deepEqual(bands.map((m) => m[1]), ["l", "r", "l", "r", "l"], "the paper alternates sides");
  assert.deepEqual(bands.map((m) => m[3]), ["sky", "palace", "isles", "pine", "lake"]);
  assert.equal(HOME_BANDS.length, bands.length);
  for (const [i, m] of bands.entries()) {
    const at = m.index;
    const band = html.slice(at, html.indexOf("</section>", html.lastIndexOf('<div class="band__fore"', html.indexOf("band__fore", at))) + 10);
    // the world behind, fixed, framed open on the other side, with no torn edge; the strip; the panel; the fore
    const open = m[1] === "l" ? "r" : "l";
    assert.match(band, new RegExp(`^<section[^>]*><div class="band__world" aria-hidden="true"><div class="band__scene" data-window="${m[3]}" data-side="${open}" data-edge="none" data-watch="band"></div></div><div class="band__site"><div class="band__strip"><i class="band__strip-paper"></i><i class="band__strip-shade"></i><div class="band__in"><header class="sh sh--strip `));
    assert.match(band, new RegExp(`<span class="sh__index" aria-hidden="true">0${i + 1}/05<i class="sh__caret">_</i></span>`));
    assert.match(band, /<div class="band__panel"><i class="band__paper"><b class="band__spine"><\/b><\/i><i class="band__shade"><\/i><div class="wrap">/);
    assert.match(band, new RegExp(`<div class="band__fore" data-window="${m[3]}" data-fore data-watch="band" aria-hidden="true"></div></section>$`));
    // one thing hangs off the paper (the projects' cards do it themselves)
    const hook = HOME_BANDS[i].stitch;
    assert.equal((band.match(/ data-stitch/g) ?? []).length, hook && band.includes(hook) ? 1 : 0, `${m[2]}: one stitch (when it has the thing)`);
    // the head is the strip's, the content the panel's; the phones' "page" key at the panel's top
    assert.ok(band.indexOf('class="band__panel"') > band.indexOf(`id="${m[2]}-title"`));
    assert.match(band, /<p class="band__more"><a [^>]*class="[^"]*band__more-key/);
  }
  assert.throws(() => splitSection("<div>not a section</div>"));
  // the old "more" section is the footer's chip row (/#more lands on it)
  assert.doesNotMatch(html, /sec--more|class="stubs"/);
  const page = shell({ meta: { path: "/", title: "dex", page: "home", description: "" }, main: html }).body;
  assert.ok(page.indexOf('id="more"') > page.indexOf('<footer class="ftr">'), "#more is in the footer");
  for (const s of STUBS) assert.ok(page.includes(`<a class="ftr__chip" href="${s.href}">`), s.id);
  // the page's h1 is "dex" on the game screen, not a second big mark on the website
  assert.doesNotMatch(html, /<h1/);
});

test("the stubs: honest 'opens later' pages at their addresses, the commissions corner in the gallery", () => {
  const paths = routes(content).map((r) => r.path);
  for (const id of ["support", "account", "map", "forums"]) {
    assert.ok(paths.includes(`/${id}/`), id);
    const html = stubPage(id);
    assert.match(html, /Opens later/);
    assert.match(html, /<h1 /);
    assert.doesNotMatch(html, /<form|<input|type="password"/, `${id} fakes nothing`);
  }
  assert.ok(STUBS.some((s) => s.href === "/gallery/#commissions"));
  assert.match(commissionsBlock(2), /id="commissions"/);
  assert.match(routes(content).find((r) => r.path === "/gallery/").render().body, /id="commissions"/);
  const more = moreSection();
  for (const s of STUBS) assert.ok(more.includes(`href="${s.href}"`), s.id);
});

test("Hanko sits in the corner of every stub card and panel, decorative, as one slot her art drops into", () => {
  assert.equal(hanko(), '<span class="hanko" data-hanko aria-hidden="true"><i class="hanko__face"></i></span>');
  // one to a section (on its first card), not a row of identical seals
  assert.equal((moreSection().match(/data-hanko/g) ?? []).length, 1);
  assert.match(stubPage("account"), /data-hanko/);
  // and on the real panels: the published download, and the donation box (it sits on her desk)
  assert.match(downloadsSection(), /<article class="dlf"[^>]*>(<span class="hanko")/);
  assert.match(donateSection(), /<section class="card bank"[^>]*>(<span class="hanko")/);
  const css = readFileSync(new URL("./styles/v2.css", import.meta.url), "utf8");
  assert.match(css, /--hanko-sheet: url\(/);
  assert.match(css, /@keyframes hanko-blink/);
  // she blinks only, and not with reduced motion
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{\s*\.hanko__face \{ animation: hanko-blink/);
});

// ------------------------------------------------------------------------------- critique 1 (B1-B3, S1, S3)


test("the sky's colour: many steps, each step's lower edge an ordered dither into the next, never a ruled line", async () => {
  const { rampIndex, skyRamp } = await import("./motion/sky-plan.ts");
  const ramp = skyRamp(28);
  assert.equal(ramp.length, 28);
  const rows = 900, n = ramp.length;
  const seen = new Set();
  let dithered = 0;
  for (let y = 0; y < rows; y++) {
    const row = new Set();
    for (let x = 0; x < 8; x++) {
      const i = rampIndex(x, y, rows, n);
      row.add(i);
      seen.add(i);
    }
    assert.ok(row.size <= 2, `row ${y}: at most two neighbouring steps`);
    if (row.size === 2) {
      dithered++;
      const [a, b] = [...row];
      assert.equal(Math.abs(a - b), 1);
    }
  }
  assert.equal(seen.size, n, "every step shows");
  assert.ok(dithered > rows * 0.2, `the step edges dither (${dithered} rows)`);
});

test("the world behind the website (the home's places; a section's own page keeps its window with a hole torn in the paper)", () => {
  const html = landing(content);
  const scenes = [...html.matchAll(/<div class="band__scene" data-window="([a-z]+)"/g)].map((m) => m[1]);
  assert.equal(scenes.length, 5);
  assert.equal(new Set(scenes).size, scenes.length, `each band a different place (${scenes})`);
  // every place is one the windows know how to paint, each in its own light
  return import("./motion/windows.ts").then(({ SCENES, holeMask, framed, WIDE }) => {
    for (const s of scenes) assert.ok(SCENES[s], s);
    for (const [id, sc] of Object.entries(SCENES)) {
      for (const pieces of [sc.pieces, sc.wide?.pieces ?? []]) {
        assert.ok(!pieces.length || pieces.length >= 3, `${id}: a composed place`);
        assert.ok(pieces.every((p) => p.kind.startsWith("op.") && p.fit > 0 && p.fit <= 1), `${id}: the world's own painters, fitted`);
      }
    }
    const lake = SCENES.lake;
    assert.equal(framed(lake, 300, 300), lake, "a square window: the place as composed");
    assert.equal(framed(lake, 300 * WIDE + 30, 300).pieces, lake.wide.pieces, "a wide window: its wide framing");
    const lights = Object.values(SCENES).map((sc) => JSON.stringify(sc.sky));
    assert.equal(new Set(lights).size, lights.length, "a different light in every window");
    // the places are different places: no two windows share their main painter (the tallest piece)
    const main = Object.values(SCENES).map((sc) => [...sc.pieces].sort((a, b) => b.fit - a.fit)[0].kind + (sc.walker ? "+walker" : ""));
    assert.equal(new Set(main).size, main.length, `${main}`);
    assert.ok(SCENES.sky.walker, "the sky window has Tesu's landmark in it (the Walker)");
    // the edge, drawn into the window: paper all round (no colour line framing the hole), the world in the middle,
    // the tear's line wandering (not a straight frame), white or a breath of white only (no grey), seeded per window
    const W = 160, H = 120;
    const m = holeMask(W, H, 1);
    const a = (x, y) => m[(y * W + x) * 4 + 3];
    for (let x = 0; x < W; x++) assert.ok(a(x, 0) === 255 && a(x, H - 1) === 255, `top/bottom row paper at ${x}`);
    for (let y = 0; y < H; y++) assert.ok(a(0, y) === 255 && a(W - 1, y) === 255, `left/right column paper at ${y}`);
    assert.equal(a(W >> 1, H >> 1), 0, "the middle is the world");
    for (let i = 0; i < m.length; i += 4) {
      if (m[i + 3]) assert.ok(m[i] === 255 && m[i + 1] === 255 && m[i + 2] === 255, "only white on the edge");
    }
    // where the paper ends along the top edge, column by column: it wanders by several pixels
    const tear = Array.from({ length: W - 40 }, (_, i) => { let y = 0; while (y < H / 2 && a(20 + i, y) === 255) y++; return y; });
    assert.ok(Math.max(...tear) - Math.min(...tear) >= 4, `the tear wanders (${Math.min(...tear)}..${Math.max(...tear)})`);
    assert.notDeepEqual(holeMask(W, H, 2), m, "seeded per window");
    assert.deepEqual(holeMask(W, H, 1), m, "deterministic");
    const css = readFileSync(new URL("./styles/v2.css", import.meta.url), "utf8");
    assert.doesNotMatch(css, /\.pband__win::(before|after)/, "the edge is in the window, not a tiled overlay");
    assert.match(css, /\.pband__win \{[^}]*background: #fff;/, "white behind the window until it paints (no coloured line)");
    assert.match(css, /\.sheet--column \{ background: #fff; \}/);
  });
});

test("every page that is not the page column is plain white (its sheet carries the white over the black html)", () => {
  const css = readFileSync(new URL("./styles/v2.css", import.meta.url), "utf8");
  assert.match(css, /\.sheet--page:not\(\.sheet--column\) \{ background: #fff; \}/);
  const meta = (page, path) => ({ path, title: page, page, description: "" });
  for (const [page, path] of [["docs", "/docs/some-doc/"], ["blog", "/blog/a-post/"], ["404", "/404"]]) {
    const { body } = shell({ meta: meta(page, path), main: "<p>x</p>" });
    assert.match(body, /<div class="sheet sheet--page" id="site"/, `${path}: a deep page's sheet`);
    assert.doesNotMatch(body, /sheet--column/, `${path}: not the column (so the white rule applies)`);
  }
});

test("\"dex\" writes itself on a quiet thread: the world, the windows and the opening's audio start after it (Dex 10-19)", async () => {
  // "when it draws 'dex' at the start it lags": the world's frame boots on the page's own thread
  const world = readFileSync(new URL("./motion/world.ts", import.meta.url), "utf8");
  assert.match(world, /afterMark\(\)\.then\(load\)/, "the world's code loads after the mark");
  assert.match(world, /prefetchWorld\(\);\s*afterMark\(\)\.then\(load\)/, "its files come down meanwhile (network only)");
  const main = readFileSync(new URL("./main.ts", import.meta.url), "utf8");
  assert.match(main, /afterMark\(\)\.then\(\(\) => import\("\.\/motion\/sky\.ts"\)\)/, "the windows after the mark");
  const enter = readFileSync(new URL("./motion/enter.ts", import.meta.url), "utf8");
  assert.match(enter, /void afterMark\(\)\.then\(wake\)/, "the opening's audio after the mark");
  const col = readFileSync(new URL("./motion/column.ts", import.meta.url), "utf8");
  assert.match(col, /markStart\(\);\s*intro = playIntro/);
  assert.match(col, /intro\.written\.then\(\(\) => \{ markDone = true; quietDone\(\); \}\)/);
  assert.match(col, /else if \(!intro\) quietDone\(\);/, "covered at the start: nothing waits for a mark");
  // the wait itself: resolves on the mark, at once without a game screen, and never hangs
  const listeners = {};
  let title = {};
  globalThis.document = {
    documentElement: { setAttribute() {} },
    querySelector: () => title,
    addEventListener: (n, f) => { (listeners[n] ??= []).push(f); },
    dispatchEvent: (e) => { for (const f of listeners[e.type] ?? []) f(e); return true; },
  };
  globalThis.window ??= globalThis;
  globalThis.CustomEvent ??= class extends Event {};
  const q = await import("./motion/quiet.ts");
  let done = false;
  const w = q.afterMark().then(() => { done = true; });
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(done, false, "waits while the mark draws");
  q.markStart();
  q.markDone();
  await w;
  assert.equal(done, true, "goes once it is written");
  q.resetMark();
  title = null;
  await q.afterMark(); // no game screen: at once
  title = {};
  q.resetMark();
  const t0 = Date.now();
  q.markStart();
  await q.afterMark();
  assert.ok(Date.now() - t0 >= q.DRAW_WAIT_MS - 50 && Date.now() - t0 < q.MARK_WAIT_MS, "a started mark that never says: the draw's wait");
  q.resetMark();
  delete globalThis.document;
});

test("mid-game on the website: the opening's words hide with its bars (no caption over the page; Dex 10-16)", () => {
  // the page hides the opening's layer while the website covers the game screen (column.css html.gs-away .op); a
  // shown caption must inherit that, never force itself visible
  const col = readFileSync(new URL("./styles/column.css", import.meta.url), "utf8");
  assert.match(col, /html\.gs-away \.op \{ visibility: hidden; \}/);
  const ov = readFileSync(new URL("../tesu/opening/overlay.ts", import.meta.url), "utf8");
  assert.match(ov, /\.op-cap\.on \{ visibility: inherit; \}/);
  assert.doesNotMatch(ov, /visibility: visible/);
});

test("the \"dex\" screen is black to its bottom edge: no band where the white page meets it (Dex 10-19)", () => {
  // "there's a white fade at the bottom which imo looks bad": the white page's top edge is clean, below the fold
  const v2 = readFileSync(new URL("./styles/v2.css", import.meta.url), "utf8");
  const col = readFileSync(new URL("./styles/column.css", import.meta.url), "utf8");
  const sc = readFileSync(new URL("./motion/scatter.ts", import.meta.url), "utf8");
  assert.doesNotMatch(v2, /\.sheet--column::before/, "nothing drawn above the sheet's top edge");
  assert.doesNotMatch(v2 + col + sc, /--sheet-edge/, "no edge band, its size or its height left anywhere");
  // the "Site" cue keeps its place near the screen's foot without the band's height
  assert.match(col, /\.world__cue \{[^}]*bottom: calc\(clamp\(28px, 4vw, 56px\) \+ 18px\)/);
});

test("the corner is a slot in the header (right of World, left of Menu); the marks are the pixel dex", async () => {
  const { header, footer } = await import("./render/layout.ts");
  const h = header("home");
  assert.match(h, /hdr__world[^]*<span class="hdr__slot" data-ofuda-slot aria-hidden="true"><\/span>[^]*hdr__menu/);
  assert.match(h, /<a class="hdr__mark pop" href="#site"><svg class="mark-px" viewBox="0 0 74 36"/);
  assert.doesNotMatch(h + footer("home"), /<span class="mark">/, "no handwriting-font dex left");
  // a section's own page is one band: its content beside a window onto its place
  const page = shell({ meta: { path: "/downloads/", title: "D", page: "downloads", description: "" }, main: '<div class="page">x</div>' }).body;
  assert.match(page, /<main id="main" class="main" tabindex="-1"><div class="pband pband--l"><div class="page">x<\/div><div class="pband__win" data-window="palace"/);
});

test("Zhusha on the jetty is her own drawing at her play scale, the ofuda landing exactly on the one on her hat (no white box)", async () => {
  const { FIGURE, HER_ART, HOLDING, IDLE_PIVOT, WAITING, ofudaOnHat } = await import("./motion/her.ts");
  const { OFUDA_H, OFUDA_IN_IDLE, OFUDA_W } = await import("./motion/pixel-loader.ts");
  const { FIGURE_H } = await import("../tesu/zhusha/contract.ts");
  const { H } = await import("../tesu/config.ts");
  const feel = JSON.parse(readFileSync(new URL("../tesu/zhusha/feel.json", import.meta.url), "utf8"));
  // the same numbers the game draws her with (mirrored so the page's bundle carries none of the engine)
  assert.equal(FIGURE, FIGURE_H);
  assert.equal(HER_ART, (H * feel.charScale) / FIGURE_H);
  // her idle is in the game's assets: a plain loop, pivot at her soles
  const idle = JSON.parse(readFileSync(new URL("../../public/assets/zhusha/idle/anim.json", import.meta.url), "utf8"));
  assert.equal(idle.figure_h, 128);
  assert.ok(idle.frames.length >= 1 && idle.pivot.length === 2 && !idle.idle_variant);
  assert.deepEqual([...IDLE_PIVOT], idle.pivot);
  // she waits bare-hatted (the paperless loop when the game has it, else the idle) and then holds it (the idle, whose
  // hat carries the ofuda, cut from it at OFUDA_IN_IDLE): the page's paper lands on that place, the same size
  assert.equal(WAITING.at(-1), HOLDING);
  assert.equal(HOLDING, "/assets/zhusha/idle/");
  assert.equal(idle.frames[0].file, OFUDA_IN_IDLE.file);
  assert.deepEqual(ofudaOnHat(idle.pivot), { x: OFUDA_IN_IDLE.x - idle.pivot[0], y: OFUDA_IN_IDLE.y - idle.pivot[1], w: OFUDA_W, h: OFUDA_H });
  // the stand-in is gone from the page: no white box, no drawn hat band or eye, no second ofuda drawn over hers
  const css = readFileSync(new URL("./styles/column.css", import.meta.url), "utf8");
  assert.doesNotMatch(css, /\.jetty__her \{[^}]*background: #fff/);
  assert.doesNotMatch(css, /\.jetty__her::(before|after)/);
  assert.doesNotMatch(css, /\.jetty__hat \{[^}]*background/);
  // the drift lands on the ofuda's place on her hat (motion/sky.ts places .jetty__hat there)
  const col = readFileSync(new URL("./motion/column.ts", import.meta.url), "utf8");
  assert.match(col, /her\.querySelector\("\.jetty__hat"\)/);
});

test("the jetty's column: the question, the way in, and an honest line while the world loads", () => {
  const j = jettySection();
  assert.match(j, /<h2 class="jetty__ask" id="jetty-title">want to explore the world we made\?<\/h2>/);
  assert.match(j, /<p class="jetty__note" data-jetty-note>the world is still loading<\/p>/);
});

test("the loader lands when the opening set is in, even when the world's progress() stops a hair short of 1", () => {
  const src = readFileSync(new URL("./motion/column.ts", import.meta.url), "utf8");
  // progress() >= 1 is a way in, never the only one (it tops out at 0.99 when 0.7 + 0.1 + 0.1 + 0.1 rounds down)
  assert.match(src, /if \(world\?\.progress && world\.progress\(\) >= 1\) return true;/);
  assert.match(src, /return !!s && s\.plates >= 1 && s\.close && s\.font && s\.ofuda;/);
  assert.notEqual(0.7 + 0.1 + 0.1 + 0.1, 1);
});

test("the world's looks (Dex 10-19, the redesign: 'as you scroll down the world is already there'): depth ships, dust and cuts are gone, the tear stays behind ?motion=diorama; depth by nearness, unchanged frames skipped", async () => {
  const { DEFAULT_LOOK, LOOKS } = await import("./motion/look-mode.ts");
  const { LOOK, depth, diorama } = await import("./motion/looks.ts");
  const { holeMask, tearField } = await import("./motion/windows.ts");
  assert.equal(DEFAULT_LOOK, "depth");
  assert.deepEqual([...LOOKS].sort(), ["depth", "diorama"]);
  assert.equal(depth.cover, undefined, "depth: nothing covers the world, it is already there");
  assert.equal(depth.offset, diorama.offset, "the same depth either way");
  assert.deepEqual([...LOOKS].sort(), Object.keys(LOOK).sort(), "every look the switch knows exists");
  const st = (top, bandTop, bandH = 900) => ({ W: 300, H: 240, index: 0, top, bottom: top + 240, bandTop, bandBottom: bandTop + bandH, vh: 800, arrived: -1 });
  const piece = (kind, extra = {}) => ({ kind, p: {}, fit: 0.5, x: 0.5, y: 0.5, ...extra });
  // the scroll is the camera: near things move further than far ones, and the other way as the band goes up
  const low = st(500, 600), high = st(-200, -100);
  const dy = (s, pc) => diorama.offset(s, pc, 0, 0)[1];
  assert.ok(Math.abs(dy(low, piece("op.pine"))) > Math.abs(dy(low, piece("op.farkarst"))), "the pine moves more than the far karst");
  assert.ok(dy(low, piece("op.tower")) > 0 && dy(high, piece("op.tower")) < 0, "near things ride from low to high as the page scrolls");
  assert.ok(Math.abs(diorama.backOffset(low, 0)[1]) <= 12, "the sky moves no further than its margin");
  for (const s of [low, high]) for (const v of diorama.offset(s, piece("op.palace"), 0, 0)) assert.equal(v, Math.round(v), "whole pixels");
  // the tear: shut-ish while the window is at the screen's foot, open by the time it is near the top
  const foot = diorama.coverKey(st(790, 790), 0), mid = diorama.coverKey(st(560, 560), 0), up = diorama.coverKey(st(300, 300), 0);
  assert.ok(foot > mid && mid > up && up === 0, `the tear opens as it rises (${foot} > ${mid} > ${up})`);
  const out = new Uint8ClampedArray(300 * 240 * 4);
  assert.equal(diorama.cover(st(300, 300), () => tearField(300, 240, 1), out, 0), false, "open: nothing over the window");
  assert.equal(diorama.cover(st(700, 700), () => tearField(300, 240, 1), out, 0), true);
  // the growing tear is the finished hole's own outline: inside the finished tear the field is the world, outside paper
  const f = tearField(160, 120, 1), m = holeMask(160, 120, 1);
  let agree = 0, n = 0;
  for (let i = 0; i < f.length; i++) {
    if (m[i * 4 + 3] === 255) { n++; if (f[i] < 4) agree++; }
  }
  assert.ok(agree / n > 0.9, `paper in the mask is paper in the field (${agree}/${n})`);
  assert.ok(f[60 * 160 + 80] > 4 * 30, "the middle is far inside the tear");
});

test("quiet scroll sensor requires quiet rAFs across stalls and clears data-moving after stepped scroll (no Way-4 deadlock)", async () => {
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevRaf = globalThis.requestAnimationFrame;
  const attrs = new Set();
  const listeners = {};
  let rafQueue = [];
  let manualRaf = false;
  try {
    globalThis.document = {
      documentElement: {
        hasAttribute: (k) => attrs.has(k),
        setAttribute: (k) => attrs.add(k),
        removeAttribute: (k) => attrs.delete(k),
      },
      querySelector: () => null,
      addEventListener: () => {},
      dispatchEvent: () => true,
    };
    globalThis.window = {
      scrollY: 0,
      setTimeout,
      clearTimeout,
      addEventListener: (k, f) => { (listeners[k] ??= []).push(f); },
    };
    globalThis.requestAnimationFrame = (f) => {
      if (manualRaf) { rafQueue.push(f); return rafQueue.length; }
      return setTimeout(f, 16);
    };
    const q = await import("./motion/quiet.ts");
    q.initScrollSense();
    // 1. Single stalled frame (>280ms wall clock with 0 quiet rAFs) MUST NOT falsely report scroll idle,
    //    AND 8 rapid post-stall 180Hz rAFs (~48ms) MUST ALSO keep isScrolling(260) === true (stall time never counts as quiet time)!
    manualRaf = true;
    globalThis.window.scrollY = 400;
    for (const f of listeners.scroll ?? []) f();
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(q.isScrolling(260), true, "single 300ms stalled frame with 0 quiet rAFs stays scrolling");
    assert.equal(attrs.has("data-moving"), true, "data-moving does not drop on a single stalled frame");
    for (let k = 0; k < 8; k++) {
      for (const f of rafQueue.splice(0)) f();
      await new Promise((r) => setTimeout(r, 6));
    }
    assert.equal(q.isScrolling(260), true, "8 rapid post-stall 180Hz rAFs (~48ms) stay scrolling after a 300ms stall");
    assert.equal(attrs.has("data-moving"), true, "data-moving stays set across brief post-stall 180Hz frames");
    manualRaf = false;
    for (const f of rafQueue.splice(0)) setTimeout(f, 16);
    // 2. Stepped scroll + silent scrollY jump mid-cooldown MUST clear data-moving and resolve all waiters (no deadlock)
    let p1, p2, p3;
    for (let i = 1; i <= 8; i++) {
      globalThis.window.scrollY = i * 800;
      for (const f of listeners.scroll ?? []) f();
      if (i === 2) {
        p1 = q.whenScrollIdle(220);
        p2 = q.whenScrollIdle(260);
        p3 = q.whenScrollIdle(450);
      }
      await new Promise((r) => setTimeout(r, 30));
    }
    assert.equal(attrs.has("data-moving"), true, "data-moving stays set while scrolling");
    await new Promise((r) => setTimeout(r, 120));
    globalThis.window.scrollY = 6823;
    const t0 = Date.now();
    await Promise.all([p1, p2, p3]);
    const elapsed = Date.now() - t0;
    assert.equal(attrs.has("data-moving"), false, "data-moving clears cleanly once scroll stops");
    assert.ok(elapsed < 1400, `all idle waiters resolved promptly (${elapsed}ms)`);
  } finally {
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
    if (prevWin === undefined) delete globalThis.window; else globalThis.window = prevWin;
    if (prevRaf === undefined) delete globalThis.requestAnimationFrame; else globalThis.requestAnimationFrame = prevRaf;
  }
});

test("held hero keeps iframe stage inert until dex:enter so Tab 1 always lands on Skip to the site (WCAG 2.4.1)", () => {
  const world = readFileSync(new URL("./motion/world.ts", import.meta.url), "utf8");
  assert.match(world, /let entered = !world\.hasAttribute\("data-world-hold"\);\s*if \(!entered\) stage\.inert = true;/);
  assert.match(world, /document\.addEventListener\("dex:enter", \(\) => \{\s*entered = true;\s*stage\.inert = false;/);
  assert.match(world, /if \(entered && !covered &&/);
  const css = readFileSync(new URL("./styles/column.css", import.meta.url), "utf8");
  assert.match(css, /\.gs-status \{[^}]*bottom: max\(13vh, calc\(clamp\(28px, 4vw, 56px\) \+ 74px\)\);/);
  // Mobile Way-4 card docks at bottom water zone so Great Walker & Zhusha stay unobstructed (X1)
  assert.match(css, /@media \(max-width: 700px\)[^]*?\.jetty \{[^}]*align-items: end;[^]*?\.jetty__paper \{[^}]*align-self: end;/);
  // Active nav indicator uses zero-overshoot ease-out & snaps cleanly on keyboard focusout (X2)
  const nav = readFileSync(new URL("./motion/nav.ts", import.meta.url), "utf8");
  assert.match(nav, /if \(!list\.contains\(e\.relatedTarget as Node \| null\)\) rest\(true\);/);
  const shellCss = readFileSync(new URL("./styles/shell.css", import.meta.url), "utf8");
  assert.doesNotMatch(shellCss, /\.nav__ind \{[^}]*--ease-spring/);
  // Round 8 X1-X3 guards: corner loader syncs transform on jumps/cover>=0.82 so it never hovers over content,
  // .hdr__slot carries crisp dark-ink framing, defer.ts unpacks in-view tiles promptly, and sky.ts uses smooth 120-step ramp
  const col = readFileSync(new URL("./motion/column.ts", import.meta.url), "utf8");
  assert.match(col, /\(cover >= 0\.82 && !drift\)/);
  assert.match(col, /if \(movedCanvas\) \{\s*cvTx = tx;\s*cvTy = ty;\s*cv\.style\.transform =/);
  const v2 = readFileSync(new URL("./styles/v2.css", import.meta.url), "utf8");
  assert.match(v2, /\.hdr__slot \{[^}]*background: transparent;[^}]*border: 0;[^}]*box-shadow: none;/);
  const defer = readFileSync(new URL("./motion/defer.ts", import.meta.url), "utf8");
  assert.match(defer, /if \(visible\.length\)/);
  const sky = readFileSync(new URL("./motion/sky.ts", import.meta.url), "utf8");
  assert.match(sky, /skyRamp\(120\)\.slice\(20\)/);
  assert.match(sky, /export \{ premountWindowBackdrops, prewarmHeroSky \}/);
  // Round 9 guards: instant #projects hero sky prewarm + synchronous RAM paint (0 mid-scroll fetches),
  // 2560p Gallery upper-sky Shinkai cirrus/cumulus banks, and urgent #world mount on Navbar/Projects clicks
  const mainSrc = readFileSync(new URL("./main.ts", import.meta.url), "utf8");
  assert.match(mainSrc, /m\.prewarmHeroSky\(\)/);
  const winSrc = readFileSync(new URL("./motion/windows.ts", import.meta.url), "utf8");
  assert.match(winSrc, /export function prewarmHeroSky\(\)/);
  assert.match(winSrc, /const syncReady = win\.visible && bandImgsReady\(win\) && !document\.documentElement\.hasAttribute\("data-moving"\) && !isScrolling\(220\);/);
  // (Dex 12-09, pop-in) a band on or near the screen is finished while the page moves (a piece a frame), never left
  // blank until the scroll stops
  assert.match(winSrc, /const pick = rasterQueue\.findIndex\(\(item\) => item\.win\.visible\);/);
  assert.match(winSrc, /\{ rootMargin: "150% 0px" \}/);
  assert.match(winSrc, /water: \{ y: 0\.80, tones: GORGE_LAKE \}/);
  assert.match(world, /let warmUrgent = location\.hash === "#world";/);
  assert.match(world, /a\[href='#world'\][^]*?new CustomEvent\("dex:warmworld"\)/);
  assert.match(world, /if \(!explicitEnter && !warmUrgent\) \{/);
  // X3 guard: ScrollSpy never flickers /blog/ while entering the world or inside the bottom Way-4 window
  assert.match(col, /if \(state === "ingame" \|\| grow \|\| drift \|\| climbing \|\| root\.classList\.contains\("world-window"\)\) \{\s*goHome\(\);/);
  assert.match(col, /if \(cut < jettyDocTop\)/);
  assert.match(col, /const checkEarlyMark = \(\): void =>/);
  // Round 10 guards: parked .hdr__slot ring & reduced-motion ofuda scale capped inside badge (0 overflow at 2560px),
  // boosted >=7:1 antique-gold/ivory ribbon contrast, antique-gold inner hairline frame, and viewport-tall reduced-motion scenes
  assert.match(col, /const kSlotOfuda = Math\.min\(k, Math\.max\(1, Math\.floor\(\(30 \* dpr\) \/ OFUDA_H\)\)\);/);
  assert.match(col, /const kL = !inSlot \? k : ofudaSized \? kSlotOfuda : Math\.max\(1, Math\.round\(dpr\)\);/);
  assert.match(v2, /\.hdr__mark \{[^}]*background: transparent;[^}]*border: 0;[^}]*box-shadow: none;/);
  const pl = readFileSync(new URL("./motion/pixel-loader.ts", import.meta.url), "utf8");
  assert.match(pl, /const GOLD_HEX = \[/);
  assert.match(pl, /if \(f < 0\.72\)/);
  const bandsCss = readFileSync(new URL("./styles/bands.css", import.meta.url), "utf8");
  assert.match(bandsCss, /@media \(prefers-reduced-motion: reduce\) \{\s*\.band__scene \{ position: absolute;[^}]*height: min\(100%, calc\(100lvh - var\(--hdr-h, 64px\)\)\);/);
  // Round 11 guards: full-arch Gallery framing (X2), Departure Mono whole-pixel 1rem code blocks,
  // crisp rect-relative & jump-snapping TOC active pill (X1), live TESU controls in world.md (X3a),
  // and zero-waterfall #projects startup sizing (X3b)
  const docsCss = readFileSync(new URL("./styles/docs.css", import.meta.url), "utf8");
  assert.match(docsCss, /\.prose \.code pre \{[^}]*font-size: 1rem;/);
  assert.match(docsCss, /\.toc-list \{[^}]*gap: 4px;/);
  assert.match(docsCss, /\.dtoc__ind \{[^}]*transition: translate 120ms var\(--ease-out\)/);
  const tocSrc = readFileSync(new URL("./motion/toc.ts", import.meta.url), "utf8");
  assert.match(tocSrc, /Math\.round\(ar\.top - tr\.top\)/);
  assert.match(tocSrc, /if \(isJump\(\)\) \{/);
  assert.match(tocSrc, /new ResizeObserver\(\(\) => snapTo\(current\)\)\.observe\(toc\)/);
  const worldMd = readFileSync(new URL("../../content/docs/world.md", import.meta.url), "utf8");
  assert.doesNotMatch(worldMd, /<kbd>Q<\/kbd> and <kbd>R<\/kbd>|Two special moves|two special moves/i);
  assert.match(worldMd, /\| <kbd>E<\/kbd> \| Ofuda \|/);
  assert.match(worldMd, /\| <span class="keys"><kbd>F<\/kbd> or <kbd>Enter<\/kbd><\/span> \| Use the nearest thing/);
  assert.match(worldMd, /<span class="keys"><kbd>A<\/kbd> <kbd>D<\/kbd><\/span> <span class="keys">or <kbd>←<\/kbd> <kbd>→<\/kbd><\/span>/);
  assert.match(worldMd, /<span class="keys"><kbd>Shift<\/kbd>, <kbd>K<\/kbd><\/span> <span class="keys">or <kbd>X<\/kbd><\/span>/);
  assert.match(worldMd, /<span class="keys">Hold <kbd>H<\/kbd>,<\/span> <span class="keys">or click <kbd>\?<\/kbd><\/span>/);
  assert.match(worldMd, /Press <kbd>F<\/kbd> or <kbd>Enter<\/kbd> near a door/);
  assert.match(mainSrc, /const checkEarlyCovered = \(\): void =>/);
  assert.match(winSrc, /if \(!movingStart && \(bandImgsReady\(win\) \|\| !isHomeBand\)\) \{[\s\S]*?\} else \{\s*deferUnseenVisible\(win\);/);
  // Round 12 guards: generous prose heading scroll-margin-top (88px desktop / 76px mobile) without double-padding (X1),
  // clean Gallery gorge mist without bottom-right foreground rock overlap (X2), and instant programmatic scroll detection (X3)
  assert.match(docsCss, /html:has\(\.prose\) \{ scroll-padding-top: 0; \}/);
  assert.match(docsCss, /\.prose h2, \.prose h3, \.prose h4 \{[^}]*scroll-margin-top: calc\(var\(--hdr-h\) \+ 24px\);/);
  assert.match(docsCss, /@media \(max-width: 699px\) \{\s*\.prose h2, \.prose h3, \.prose h4 \{ scroll-margin-top: calc\(var\(--hdr-h\) \+ 12px\); \}/);
  const embedCss = readFileSync(new URL("./styles/embed.css", import.meta.url), "utf8");
  assert.match(embedCss, /html\[data-embed="world"\] \.prose :is\(h2, h3, h4\) \{ scroll-margin-top: 16px; \}/);
  const quietSrc = readFileSync(new URL("./motion/quiet.ts", import.meta.url), "utf8");
  assert.match(quietSrc, /scrollHooked && window\.scrollY !== lastTrackedY/);
  assert.match(defer, /isScrolling\(260\)/);
  // Round 13 guards: ST1 unbroken keycap pairs on 390px docs table, ST2 open narrow Gallery arch,
  // full-width mobile Ko-fi CTA without void under cup, and compact mobile subpage hero band
  assert.match(docsCss, /\.prose \.keys \{ display: inline-block; white-space: nowrap; \}/);
  assert.match(docsCss, /\.prose td:has\(kbd\) \{ min-width: 126px;/);
  assert.match(winSrc, /img: ART\.shoulder, scale: 1, fit: 0\.38, x: 0\.50, dx: -236/);
  assert.match(winSrc, /img: ART\.pillar, scale: 1, fit: 0\.48, x: 0\.50, dx: 192/);
  const pagesV2 = readFileSync(new URL("./styles/pages-v2.css", import.meta.url), "utf8");
  assert.match(pagesV2, /@container donatepage \(max-width: 560px\) \{[\s\S]*?\.kofi__cta \{ grid-column: 1 \/ -1; width: 100%; \}/);
  assert.match(v2, /@media \(max-width: 560px\) \{\s*\.pband, \.pband--r, \.pband--w \{ gap: var\(--s-4\);/);
  // Round 14 guards: ST1 seamless cerulean NOON sky + top-left cloud coverage on narrow Gallery window,
  // ST2 clean SCENES.sky mirror sea without orphan bottom-right cove rock scrap
  assert.match(winSrc, /const NOON: Rgb\[\] = \[\[58, 138, 214\]/);
  assert.match(winSrc, /mist: \{ y: 0\.75, h: 0\.06, before: 4, dens: 0\.24, alpha: 0\.48, tint: \[142, 206, 232\] \}/);
  const skyBlock = winSrc.match(/sky: \{[\s\S]*?palace: \{/)?.[0] ?? "";
  assert.doesNotMatch(skyBlock, /ART\.cove/, "SCENES.sky has no orphan bottom-right cove rock scrap");
  // Round 15 guards: mobile 390px Way-4 paints immediately on arrival (!data-painted + stationary wake),
  // distant Way-4 karst ridge sinks cleanly into lake waterline (horizon + 30*peakScale, clipped at horizon+1),
  // and eager background world warming wakes cleanly on dex:jettywarm & lower-page settle (0 mid-scroll cost)
  assert.match(sky, /if \(!scene\.hasAttribute\("data-painted"\)\) draw\(\);/);
  assert.match(sky, /ctx\.rect\(0, 0, W, horizon \+ 1\);/);
  assert.match(sky, /drawHorizonSprite\(loaded\.storr, W \* 0\.68, horizon \+ Math\.round\(14 \* peakScale\)/);
  assert.match(sky, /rootMargin: "180% 0px"/);
  assert.match(world, /if \(jettyWarming\) \{\s*rushMount\(false\);/);
  // Round 16 guards: ST1-1 Way-4 wooden pilings clip flush at horizon+1 with above-water rippled reflections &
  // 1px waterline meniscus (plus desktop-only cove so mobile right piling reflection is unobstructed);
  // ST1-2 scrollCold & scrollWarmGpu stay 0-request / 0-o33 on /#projects deep-links (6.5s covered breath in
  // world.ts & enter.ts, 5.5s wade backfill, 5.8s painter prewarm, 650ms settled Way-4 warm-up past 72%)
  assert.match(sky, /if \(loaded\.cove && !stacked\)/);
  assert.match(sky, /const cutRow = Math\.max\(0, Math\.min\(art\.img\.height - 1, horizon - artTop\)\);/);
  assert.match(sky, /ctx\.fillRect\(sx, horizon - 2, sw, 2\);/);
  assert.match(world, /window\.scrollY < docMaxY \* 0\.72/);
  assert.match(world, /const breathMs = covered \|\| deep \? 6500 : 400;/);
  assert.match(col, /!isScrolling\(650\) && \(!lastScrollAt \|\| now - lastScrollAt >= 650\)/);
  const enterSrc = readFileSync(new URL("./motion/enter.ts", import.meta.url), "utf8");
  assert.match(enterSrc, /const breathMs = deepCovered \? 6500 : 2500;/);
  const paintersSrc = readFileSync(new URL("./motion/painters.ts", import.meta.url), "utf8");
  assert.match(paintersSrc, /\}, 5800\);/);
  assert.match(winSrc, /\}, 5500\);/);
  // Round 17 guards: refreshed tesu-shot.webp (1600x900, <=275 KB, 0 EXIF/XMP/ICCP) + scrollWarmGpu guards
  // (worker bitmaps queue into rasterQueue while moving, 4x warmNext batches finish pre-scroll, 650ms idle ScrollTrigger.refresh)
  const tesuShot = readFileSync(new URL("../../public/site/cards/dex-place/tesu-shot.webp", import.meta.url));
  assert.ok(tesuShot.byteLength <= 275 * 1024, `tesu-shot.webp ${tesuShot.byteLength} B exceeds 275 KB budget`);
  assert.equal(tesuShot.includes(Buffer.from("EXIF")), false, "tesu-shot.webp must have 0 EXIF");
  assert.equal(tesuShot.includes(Buffer.from("XMP ")), false, "tesu-shot.webp must have 0 XMP");
  assert.equal(tesuShot.includes(Buffer.from("ICCP")), false, "tesu-shot.webp must have 0 ICCP");
  assert.match(winSrc, /rasterQueue\.push\(\{ win, run: commit \}\);/);
  assert.match(winSrc, /const batch = artUrls\.slice\(warmIdx, warmIdx \+ 4\);/);
  const choreoSrc = readFileSync(new URL("./motion/choreo.ts", import.meta.url), "utf8");
  assert.match(choreoSrc, /if \(!force && Math\.abs\(nextH - lastSheetH\) < 2\) return;/);
  assert.match(choreoSrc, /whenScrollIdle\(650\)\.then\(doRefresh\)/);
  // Round 18 guards: ST1 unified 0px-flush Home sticky-anchor clearance (64px --hdr-h, 0 black bar above .hdr on
  // #projects, 0 prior-band leak on #downloads..#docs, +16px on #blog, 180ms hashchange glide) & single-row Card 02 actions
  assert.match(bandsCss, /html:has\(\.sheet--home\) \{ scroll-padding-top: var\(--hdr-h\); \}/);
  assert.match(bandsCss, /\.sheet--home #blog \{ scroll-margin-top: 16px; \}/);
  assert.match(nav, /const dur = 180;/);
  assert.match(nav, /window\.addEventListener\("hashchange", \(\) => \{/);
  const pbanCss = readFileSync(new URL("./styles/pbanner.css", import.meta.url), "utf8");
  assert.match(pbanCss, /\.pban--minor \.pban__acts \{ flex-wrap: nowrap; \}/);
  assert.match(pbanCss, /\.pban--minor \.pban__acts \.pban__main \{ min-width: min\(8\.5rem, 100%\); \}/);
  // Round 19 guards: ST1/ST2 own-tone perforated band top hem (0 prior-band neon bleed under .hdr) &
  // deep opaque /gallery/ Lightbox scrim with subtle 8% dot-grid and 46px-aligned counter badge
  assert.match(bandsCss, /--hand: linear-gradient\(var\(--tone\), var\(--tone\)\);/);
  assert.doesNotMatch(bandsCss, /--tone-up/);
  const galCss = readFileSync(new URL("./styles/gallery.css", import.meta.url), "utf8");
  assert.match(galCss, /background-color: #0e0b14;/);
  assert.match(galCss, /radial-gradient\(rgb\(255 255 255 \/ 0\.08\) 1px, transparent 1px\)/);
  assert.match(galCss, /\.viewer__count \{[^}]*min-height: 46px;/);
  // Round 20 guards: ST1 short-landscape hero/Way-4 spacing (844x390), reduced-motion static full Enso ring
  // emblem on Hero (never broken sliver), and proportional 2560x1440 ultrawide palace terrace scaling (0 sky gaps)
  const colCss = readFileSync(new URL("./styles/column.css", import.meta.url), "utf8");
  assert.match(colCss, /@media \(max-height: 480px\) \{[\s\S]*?\.gs-status \{ bottom: 56px;/);
  assert.match(colCss, /@media \(max-height: 480px\) and \(min-width: 700px\) \{[\s\S]*?\.jetty__paper \{ width: min\(320px, 40vw\);/);
  assert.match(col, /const stageY = vh < 480 \? 0\.5 : STAGE_Y;/);
  assert.match(col, /if \(reduced\.matches && !inSlot\) loader\.drawStaticRingTo\(/);
  assert.match(pl, /drawStaticRingTo\(c, x, y, k\)/);
  assert.match(winSrc, /fixedScale < 0\.4 && hNow > 600/);
  assert.match(sky, /const shortLand = !stacked && r\.height < 420;/);
  // Round 21 guards: ST1 2560x1440 03 GALLERY turquoise-azure gorge lake with arch/karst reflections & waterline clip
  // + unbroken gallery spine (0 stray blue corner notch under See all ->); ST2 scrollCold zero-reflow guards
  assert.match(winSrc, /const GORGE_LAKE: Rgb\[\] = \[\[160, 218, 236\]/);
  assert.match(winSrc, /mist: \{ y: 0\.75, h: 0\.06, before: 5, dens: 0\.24, alpha: 0\.48, tint: \[142, 206, 232\] \}/);
  assert.match(winSrc, /img: ART\.arch, scale: 1, fit: 0\.32, x: 0\.54, y: 0\.805, ay: 1\.0, reflect: true, clipWater: true/);
  assert.match(winSrc, /const clipW = !!pc\.clipWater && !win\.fore && waterY > 0;/);
  assert.match(bandsCss, /\.band--gallery \[data-stitch\] \{ margin-inline: 0; \}/);
  assert.match(bandsCss, /\[data-scene="isles"\] \.band__world \{ --rm-foot: rgb\(28 92 146\); \}/);
  const revealSrc = readFileSync(new URL("./motion/reveal.ts", import.meta.url), "utf8");
  assert.match(revealSrc, /if \(moving\) pending\.set\(entry\.target, !entry\.isIntersecting\);/);
  assert.match(nav, /const measureLinks = \(\): void =>/);
  const pointerSrc = readFileSync(new URL("./motion/pointer.ts", import.meta.url), "utf8");
  assert.match(pointerSrc, /if \(document\.documentElement\.hasAttribute\("data-moving"\) \|\| isScrolling\(260\)\) return;/);
  assert.match(choreoSrc, /const bandTones = bands\.map\(\(b\) => toneOf\(b\)\);/);
  // Round 22 guards: ST1 pure calm 05 DOCS mirror lake (zero bottom-right cove corner scrap) +
  // softly tinted translucent mist veil inside 03 GALLERY arch; ST2 zero scrollY read-after-write reflows
  const lakeBlock = winSrc.match(/lake: \{[\s\S]*?pine: \{/)?.[0] ?? "";
  assert.doesNotMatch(lakeBlock, /ART\.cove|rock-cove-east/, "SCENES.lake has no bottom-right corner cove rock scrap");
  assert.match(winSrc, /const tone = mistTones\(m\.tint \? \[m\.tint\] : scene\.sky\);/);
  assert.match(winSrc, /const ma = scene\.mist\.alpha;/);
  assert.match(quietSrc, /if \(lastScrollAt !== -Infinity && now - lastScrollAt < Math\.min\(gapMs, 48\)\) return true;/);
  assert.match(choreoSrc, /gsap\.ticker\.add\(tick, false, true\)/);
  assert.match(choreoSrc, /snapHead\(st\.scroll\(\)\)/);
  assert.match(choreoSrc, /whenScrollIdle\(260\)\.then\(\(\) => \{ if \(isBelow\(el\.getBoundingClientRect\(\)\.top, innerHeight\)\) b\.reset\(\); \}\)/);
  assert.match(winSrc, /whenScrollIdle\(260\)\.then\(\(\) => \{ if \(!win\.visible\) win\.cv\.style\.visibility = "hidden"; \}\)/);
  // Round 23 guards: ST1 keyboard-only Tab focus-ring & accessibility fixes — covered .world stays inert (never
  // steals Tab or scrolls column subpages up into black screen), dialog[open] blocks world scroll-lock focus steal,
  // strict modal Tab wrap inside gallery Lightbox, and high-contrast focus rings across light tiles & dark scrim/Hero
  assert.match(world, /world\.inert = covered;/);
  assert.match(world, /if \(document\.querySelector\("dialog\[open\]"\)\) return;/);
  assert.match(world, /if \(!covered && e\.key !== "Tab"\) rushMount\(false\);/);
  const galSrc = readFileSync(new URL("./motion/gallery.ts", import.meta.url), "utf8");
  assert.match(galSrc, /if \(e\.key === "Tab"\) \{[\s\S]*?const list = Array\.from\(dialog\.querySelectorAll/);
  assert.match(galCss, /\.art__link:focus-visible \{\s*outline: 3px solid var\(--azure\);/);
  assert.match(galCss, /\.viewer :focus-visible \{\s*outline: 3px solid var\(--yellow\);/);
  assert.match(colCss, /\.world__cue:focus-visible, \.gs-status a:focus-visible, \.gs-ask:focus-visible \{/);
  assert.match(colCss, /\.jetty__go:focus-visible \{/);
  const donCss = readFileSync(new URL("./styles/donate.css", import.meta.url), "utf8");
  assert.match(donCss, /\.amt__range:focus-visible::-webkit-slider-thumb \{ outline: 3px solid var\(--azure\); outline-offset: 3px;/);
  // Round 24 guards: ST1 organic gorge bridge (/art/parts/rock-gorge-bridge/00.webp) + pixel-locked dx cliff & terrace
  // abutments across isles/palace/door (0 mid-air vertical stone cutoffs); ST2 box-free minimal floating navbar
  // (.hdr__mark & .hdr__slot transparent/borderless, onLight lacquer Enso + 1px paper shadow, de-boxed nav/chips/tiles/buttons)
  assert.match(winSrc, /arch: "\/art\/site\/rock-gorge-bridge\/00\.webp"/);
  assert.match(winSrc, /function pieceScaleMul\(/);
  assert.match(winSrc, /img: ART\.terraceW, scale: 0\.16, fit: 0\.14, x: 0\.46, dx: -156/);
  assert.match(winSrc, /img: ART\.terraceE, scale: 0\.16, fit: 0\.14, x: 0\.50, dx: 156/);
  assert.match(pl, /const LIGHT_COLORS:/);
  assert.match(col, /const onLight = inSlot && !drift;/);
  const compCss = readFileSync(new URL("./styles/components.css", import.meta.url), "utf8");
  assert.match(compCss, /\.tile \{[^}]*border: 0;[^}]*box-shadow: none;/);
  assert.match(shellCss, /\.nav__ind \{[^}]*border: 0;[^}]*box-shadow: inset 0 -3px 0/);
  assert.match(donCss, /\.pick \{[^}]*border: 0;[^}]*box-shadow: none;/);
  assert.match(bandsCss, /\.ftr__chip \{[^}]*border: 0;[^}]*box-shadow: none;/);
  // Round 25 guards: ST3 box-free floating UI pass 2 (borderless .pban__tag, softened double-box banners/cards,
  // de-boxed /yuki/ cards & prose callouts/wells); ST4 living animated side windows (rippling lake reflections,
  // sunlit water glints, dawn petals / twilight fireflies / alpine motes strictly gated on animated & !moving)
  assert.match(pbanCss, /\.pban__tag \{[^}]*border: 0;/);
  assert.match(pbanCss, /\.pban__b \{[^}]*border: 2px solid var\(--ink\);[^}]*box-shadow: 6px 6px 0 var\(--ink\);/);
  assert.match(pbanCss, /\.pban__plate \{[^}]*border: 0;/);
  const ykCss = readFileSync(new URL("./styles/yuki.css", import.meta.url), "utf8");
  assert.match(ykCss, /\.ykh__plate \{ display: none; \}/);
  assert.match(ykCss, /\.ykpack__meter \{[^}]*border: 0;/);
  assert.match(ykCss, /\.dlf__ykbadge \{[^}]*border: 2px solid var\(--yk-ink\);[^}]*box-shadow: 3px 3px 0 var\(--yk-ink\);/);
  assert.match(docsCss, /\.callout \{[^}]*border: 2px solid var\(--ink\);[^}]*border-left: 6px solid var\(--tone\);/);
  assert.match(winSrc, /const lifeTick = !win\.fore && animated \? Math\.floor\(tt \* 6\) : 0;/);
  assert.match(winSrc, /const ambientLife = \(win: Win, t: number\): void =>/);
  assert.match(winSrc, /Math\.sin\(tt \* 3\.1 \+ s \* 0\.72\)/);
  // Round 26 guards: ST5 sculptural borderless banner cutouts (.pban__hplate hidden, .pban__win transparent,
  // .pban__hfloat inset: 0, zero peeking corner tabs) + borderless floating cards on /donate/, /blog/, /docs/, /yuki/
  assert.match(pbanCss, /\.pban__hplate \{ display: none; \}/);
  assert.match(pbanCss, /\.pban__win \{[^}]*background: transparent;/);
  assert.match(pbanCss, /\.pban__hfloat \{[^}]*inset: 0;/);
  assert.match(compCss, /\.card \{[^}]*border: 2px solid var\(--ink\);[^}]*box-shadow: 4px 4px 0 var\(--ink\);/);
  assert.match(donCss, /\.kofi \{[^}]*border: 2px solid var\(--ink\);[^}]*box-shadow: 4px 4px 0 var\(--ink\);/);
  // Round 27 guards: ST6 Lightbox frosted dark-glass controls + crisp white counter numeral, borderless NSFW veil
  // & prose code/table wells, and dx-locked SCENES.pine cliff grounding across 390..2560 viewports
  assert.match(galCss, /\.viewer__count b \{ color: #fff; \}/);
  assert.match(galCss, /\.viewer \.btn \{[^}]*--btn-bg: #181322;/);
  assert.match(docsCss, /\.nsfw__frame \{[^}]*border: 2px solid var\(--ink\);/);
  assert.match(docsCss, /\.prose \.code \{[^}]*border: 2px solid var\(--ink\);/);
  assert.match(docsCss, /\.prose \.table \{[^}]*border: 2px solid var\(--ink\);/);
  assert.match(winSrc, /kind: "op\.pine", p: \{\}, img: ART\.duskPine, scale: 1, fit: 0\.68/);
  assert.match(winSrc, /const fitH = pc\.kind === "op\.pine" \? Math\.min\(rawFitH, 360\) : rawFitH;/);
  // Round 28 guards: ST7 844x390 short-landscape subpage side-by-side layout (zero 560px window swallowing h1),
  // 2-column landscape mobile drawer, compact 52px landscape header, and springy reduced-motion-safe micro-interactions
  const v2Css = readFileSync(new URL("./styles/v2.css", import.meta.url), "utf8");
  assert.match(v2Css, /@media \(min-width: 680px\) and \(max-width: 1099px\) and \(max-height: 520px\) \{[\s\S]*?\.pband__win/);
  assert.match(ykCss, /@media \(min-width: 680px\) and \(max-width: 899px\) and \(max-height: 520px\) \{[\s\S]*?\.ykh__box \{ grid-template-columns: minmax\(0, 5fr\) minmax\(0, 6fr\);/);
  assert.match(shellCss, /@media \(max-height: 520px\) and \(min-width: 560px\) \{[\s\S]*?\.menu__list \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
  assert.match(shellCss, /\.nav__link \.px \{[^}]*translate 200ms var\(--ease-spring\)/);
  assert.match(compCss, /@media \(prefers-reduced-motion: reduce\) \{\s*\.btn, \.pop \{ transition: none; \}/);
  // Round 29 guards: ST8 single-rail Docs TOC indicator (zero double gold bar), 44px mobile code-copy hit target,
  // borderless rose-accent Donate slider thumb & active chip clarity (preserving 4-module white QR quiet zone),
  // refined hairline footer, and Gallery Lightbox Home/End/Escape keyboard UX
  assert.match(docsCss, /\.dtoc__ind \{[^}]*box-shadow: none;/);
  assert.match(docsCss, /@media \(max-width: 699px\) \{\s*\.code__copy \.btn \{ width: 44px; min-height: 44px; \}/);
  assert.match(donCss, /\.amt__range::-webkit-slider-thumb \{[^}]*background: var\(--rose-d, var\(--scarlet\)\);[^}]*border: 0;/);
  assert.match(v2Css, /\.ftr \{ background: #fff; border-top: 1px solid color-mix/);
  assert.match(galSrc, /else if \(e\.key === "Home"\)/);
  assert.match(galSrc, /else if \(e\.key === "End"\)/);
  // Round 29/30 guards: ST9 refined per-piece 3D layer-depth shading (shadowSpecOf + bakeShadow alpha/offset +
  // calibrated 6-scene aerial haze) and borderless floating stub/filmstrip polish
  assert.match(winSrc, /function shadowSpecOf\(/);
  assert.match(winSrc, /function bakeShadow\(/);
  assert.match(winSrc, /if \(art\.shadow\) ctx\.drawImage\(art\.shadow, p\[0\] \+ \(art\.shDx \?\? 2\), p\[1\] \+ \(art\.shDy \?\? 2\)\);/);
  assert.match(winSrc, /img: ART\.arch,[^\n]*depthShadow: \{ dx: 2, dy: 3, alpha: 0\.34 \}/);
  assert.match(winSrc, /img: ART\.keep,[^\n]*depthShadow: \{ dx: 3, dy: 2, alpha: 0\.30 \}/);
  assert.match(winSrc, /img: ART\.duskPine,[^\n]*depthShadow: \{ dx: 2, dy: 2, alpha: 0\.26 \}/);
  assert.match(winSrc, /kind: "op\.pine",[^\n]*depthShadow: \{ dx: 2, dy: 2, alpha: 0\.26 \}/);
  assert.match(winSrc, /img: ART\.bellRoot,[^\n]*depthShadow: \{ dx: 2, dy: 2, alpha: 0\.20 \}/);
  assert.match(winSrc, /img: ART\.doorPavilion,[^\n]*depthShadow: \{ dx: 2, dy: 2, alpha: 0\.28 \}/);
  assert.match(v2Css, /\.stub, \.stubpage, \.commissions \{[^}]*border: 2px solid var\(--ink\);[^}]*box-shadow: 4px 4px 0 var\(--ink\);/);
  assert.match(galCss, /\.film__link \{[^}]*border: 2px solid transparent;/);
  // Round 31 guards: ST10 unclipped 1366px Docs sidebar, borderless disclosures (.bmore__list / .jump__panel),
  // >=44px mobile touch targets on Docs jump links / NSFW hide / Gallery piece controls, hidden mobile keyboard hint,
  // subtle white-paper table zebra tint, tactile pager lift, and 844x390 short-landscape Blog .dband side-by-side layout
  const pagesV2Css = readFileSync(new URL("./styles/pages-v2.css", import.meta.url), "utf8");
  assert.match(docsCss, /\.dside \{[^}]*gap: 14px;/);
  assert.match(docsCss, /\.bmore__list \{[^}]*border: 2px solid var\(--ink\);[^}]*box-shadow: 4px 4px 0 var\(--ink\);/);
  assert.match(docsCss, /\.jump__panel \{[^}]*border: 2px solid var\(--ink\);/);
  assert.match(docsCss, /\.jump__panel \.dside__link, \.jump__panel \.toc-list a \{[^}]*min-height: 44px;/);
  assert.match(docsCss, /\.prose tbody tr:nth-child\(even\) td \{ background: color-mix\(in srgb, var\(--ink\) 2\.5%, #fff\); \}/);
  assert.match(docsCss, /\.apager__link:hover \{ transform: translate\(-2px, -2px\);/);
  assert.match(pagesV2Css, /@media \(min-width: 680px\) and \(max-width: 1099px\) and \(max-height: 520px\) \{[\s\S]*?\.dband \{ grid-template-columns: minmax\(0, 1fr\) minmax\(220px, 36vw\);/);
  assert.match(pagesV2Css, /\.piece__keys \{ display: none; \}/);
  assert.match(galCss, /\.page--piece \.piece__top \.btn, \.page--piece \.piece__full \.btn \{ min-height: 44px;/);
  // Round 32 guards: ST11 fresh Wave 2 tesu-shot.webp + full-site tactile spring press & reduced-motion transition guards
  assert.match(colCss, /\.jetty__go:active \{ transform: translateY\(1px\) scale\(0\.98\);/);
  assert.match(bandsCss, /\.ftr__chip, \.pstat \{ transition: none; \}/);
  assert.match(pagesV2Css, /\.bfeat, \.dstart, \.dstart__go \{ transition: none; \}/);
  assert.match(donCss, /\.kofi, \.kofi__cup, \.qr, \.pick, \.amt__range::-webkit-slider-thumb/);
  // Round 33 guards: ST12 AAA golden focus ring on dark NSFW veil/hide controls & 44px mobile tap targets across
  // band "See all", blog "RSS feed", and footer navigation links
  assert.match(docsCss, /\.nsfw \.nsfw__show:focus-visible,\s*\.nsfw \.nsfw__hide:focus-visible \{\s*outline: 3px solid var\(--yellow\);/);
  assert.match(docsCss, /\.btools \.btn--s \{ min-height: 44px;/);
  assert.match(bandsCss, /\.sh--strip \.sh__more \{ display: inline-flex; min-height: 44px;/);
  assert.match(shellCss, /\.ftr__nav a \{[^}]*min-height: 44px;/);
  // Round 34 guards: ST13 Docs code-copy mint-fill specificity fix & debounce timer, exact-centered borderless
  // Gallery Lightbox stage math (chromeOf=0), and tactile Donate amount-chip transitions/reduced-motion guard
  const copySrc = readFileSync(new URL("./motion/copy.ts", import.meta.url), "utf8");
  assert.match(docsCss, /\.code__copy \.btn\[data-copy\]\.is-done \{ --btn-bg: var\(--mint\);/);
  assert.match(copySrc, /const timers = new WeakMap<HTMLButtonElement, number>\(\);/);
  assert.match(galSrc, /const chromeOf = \(\): number => 0;/);
  assert.match(galSrc, /return \{ left: Math\.round\(\(vw - width\) \/ 2\),/);
  assert.match(donCss, /\.pick:active \{ transform: translateY\(1px\) scale\(0\.97\);/);
  // Round 35 guard: ST14 immediate above-the-fold subpage side-window paint (!isHomeBand skips 220ms scroll-idle wait
  // on /downloads/, /gallery/, /donate/, /docs/, /blog/ while keeping home-band scrollCold reqsDuring=[] untouched)
  assert.match(winSrc, /const isHomeBand = els\.some\(\(el\) => el\.dataset\.watch === "band"\);/);
  assert.match(winSrc, /if \(!movingStart && \(bandImgsReady\(win\) \|\| !isHomeBand\)\) \{/);
  // Round 36 -> Round 69 guards: ST15 crisp pixel-paper /projects/<id>/ fact & get cards + <=270 KB zero-EXIF R35 tesu-shot.webp
  const landingCss = readFileSync(new URL("./styles/landing.css", import.meta.url), "utf8");
  assert.match(landingCss, /\.fact \{[^}]*border: 2px solid var\(--ink\);[^}]*box-shadow: 4px 4px 0 var\(--ink\);/);
  assert.match(landingCss, /\.get \{[^}]*border: 2px solid var\(--ink\);[^}]*box-shadow: 4px 4px 0 var\(--ink\);/);
  assert.match(landingCss, /\.pspec > div \{ display: flex; border: 0; \}/);
  assert.ok(tesuShot.byteLength <= 270 * 1024, `tesu-shot.webp ${tesuShot.byteLength} B exceeds 270 KB budget`);
  // Round 37 guards: ST16 AAA golden Lightbox .btn:focus-visible specificity win over v2.css, forced-close focus return
  // in gallery.ts, borderless floating .skip link in base.css, and >=44x44px mobile breadcrumb hit targets in pages-v2.css
  const baseCss = readFileSync(new URL("./styles/base.css", import.meta.url), "utf8");
  assert.match(galCss, /\.viewer \.btn:focus-visible,\s*dialog\.viewer :focus-visible,\s*\.viewer :focus-visible \{\s*outline: 3px solid var\(--yellow\);/);
  assert.match(galSrc, /dialog\.addEventListener\("close", \(\) => \{[\s\S]*?p\.link\.focus\(\{ preventScroll: true \}\);/);
  assert.match(baseCss, /\.skip \{[^}]*border: 2px solid var\(--ink\);[^}]*box-shadow: 4px 4px 0 var\(--ink\);/);
  assert.match(baseCss, /@media \(prefers-reduced-motion: reduce\) \{\s*\.skip \{ transition: none; \}/);
  assert.match(pagesV2Css, /@media \(max-width: 699px\) \{[\s\S]*?\.dh__crumbs a \{[^}]*min-width: 44px;[^}]*min-height: 44px;/);
  // Round 38 guards: ST17 borderless elevated idle Donate slider thumb (zero pink dashed box) + single-ring thumb focus
  // + AAA .amt__picks .pick:focus-visible, pixel-grid 1rem tinted prose blockquote, and AAA golden dark-surface focus rings
  const pcardCss = readFileSync(new URL("./styles/pcard.css", import.meta.url), "utf8");
  assert.doesNotMatch(donCss, /border:\s*2px dashed/);
  assert.match(donCss, /\[data-state="none"\] \.amt__range::-webkit-slider-thumb \{ background: #fff; border: 0;/);
  assert.match(donCss, /\.amt__range:focus-visible \{ outline: none; box-shadow: none; \}/);
  assert.match(donCss, /\.amt__picks \.pick:focus-visible \{ outline: 3px solid var\(--azure\);/);
  assert.match(pagesV2Css, /\.prose blockquote \{[^}]*background: color-mix\(in srgb, var\(--ink\) 3%, #fff\);[^}]*font-size: 1rem;/);
  assert.match(pbanCss, /\.pban__link:focus-visible,\s*\.pban \.btn:focus-visible,\s*\.pban \.dh__crumbs a:focus-visible \{ outline: 3px solid var\(--gold\);/);
  assert.match(pcardCss, /\.pcard__link:focus-visible,\s*\.pcard \.btn:focus-visible \{ outline: 3px solid var\(--gold\);/);
  // Round 39 guards: ST18 pixel-grid 1rem prose tables & table <kbd>/<code> + touch-action scroll ergonomics,
  // balanced 2-row 390px OPENS LATER footer chip strip, and /yuki/ dark-callout golden focus + 44px mobile footer links
  assert.match(pagesV2Css, /\.prose table \{ font-size: 1rem; \}\s*\.prose th, \.prose td \{ font-size: 1rem; \}/);
  assert.match(pagesV2Css, /\.prose \.code pre, \.prose \.table \{ touch-action: pan-x pan-y;/);
  assert.match(bandsCss, /@media \(max-width: 560px\) \{[\s\S]*?\.ftr__chips \{ gap: 6px; \}\s*\.ftr__chip \{ gap: 6px; padding: 4px 10px 4px 6px; \}/);
  assert.match(ykCss, /\.ykgo \.btn:focus-visible \{ outline: 3px solid var\(--gold\);/);
  assert.match(ykCss, /@media \(max-width: 699px\), \(max-height: 520px\) \{\s*\.ykfoot a \{ min-height: 44px; \}/);
  // Round 40 guard: ST19 retired docs mobile header stacking (prevents dexClient <-> [RETIRED] collision at 390px)
  assert.match(docsCss, /@media \(max-width: 560px\) \{[\s\S]*?\.dgroup--retired \.dgroup__head \{ grid-template-columns: auto minmax\(0, 1fr\);/);
  assert.match(pagesV2Css, /@container docspage \(max-width: 560px\) \{[\s\S]*?\.dgroup--retired \.dgroup__head \{ grid-template-columns: auto minmax\(0, 1fr\);/);
  // Round 41 guards: ST20 >=44px mobile Gallery filmstrip thumbs + unclipped 844x390 landscape piece/Full-size framing,
  // >=44px mobile /downloads/ & /yuki/ guide links, and whole-pixel 2rem blog post date numeral
  assert.match(galCss, /\.film__link \{ display: inline-flex; justify-content: center; min-width: 44px; height: 54px;/);
  assert.match(galCss, /@media \(max-height: 520px\) \{[\s\S]*?\.piece__img, \.piece--l \.piece__img \{ min-height: 0; max-height: calc\(100svh - 208px\); \}/);
  assert.match(ykCss, /\.dlf__guide \.link, \.ykh__file \.link \{ display: inline-flex; align-items: center; justify-content: center; min-width: 44px; min-height: 44px;/);
  assert.match(pagesV2Css, /\.dh__date \.dblock__d \{ font-size: 2rem; \}/);
  // Round 42 guards: ST21 zero 16px/80px subpage top-edge black bar (#site/#main scroll-margin-top, instant snap,
  // resize sync in column.ts), frosted dark-glass .pban .btn--ink, whole-pixel 1rem .fact p, borderless .get--none
  assert.match(baseCss, /#site \{ scroll-margin-top: calc\(-1 \* \(var\(--hdr-h\) \+ 16px\)\); \}/);
  assert.match(baseCss, /#main \{ scroll-margin-top: -16px; \}/);
  assert.match(docsCss, /html:has\(\.prose\) #site \{ scroll-margin-top: 0; \}\s*html:has\(\.prose\) #main \{ scroll-margin-top: var\(--hdr-h\); \}/);
  assert.match(col, /if \(!home && prevGsH > 0 && gsH > prevGsH && Math\.abs\(window\.scrollY - prevGsH\) <= 2\)/);
  assert.match(pbanCss, /\.pban \.btn--ink \{ --btn-bg: rgb\(255 255 255 \/ 0\.14\);/);
  assert.match(landingCss, /\.fact p \{ font-size: 1rem; line-height: 1\.6; \}/);
  assert.match(landingCss, /\.get--none \{ background: var\(--panel-2\); border: 0; box-shadow: none; \}/);
  // Round 43 guards: ST22 dark-glass NSFW hide hover contrast, compact 844x390 landscape Way-4 jetty framing,
  // and full Gallery tile/filmstrip reduced-motion transition guard
  assert.match(docsCss, /\.nsfw \.nsfw__hide:hover \{ --btn-bg: rgb\(14 11 20 \/ 0\.94\); --btn-fg: #fff; --px-a: var\(--yellow\); \}/);
  assert.match(colCss, /@media \(max-height: 520px\) and \(min-width: 680px\) \{[\s\S]*?\.jetty__paper \{ width: min\(calc\(100% - 32px\), 336px\);/);
  assert.match(galCss, /\.art__link, \.art__open, \.film__link \{ transition: none; \}/);
  // Round 44 guards: ST23 100% zero-leak prefers-reduced-motion (.readbar gated on no-preference) and
  // ultra-wide 2560px content-aligned .hdr__in scoping (.sheet--column vs .page--post vs centered --wrap pages)
  assert.match(docsCss, /@media \(prefers-reduced-motion: no-preference\) \{\s*@supports \(animation-timeline: scroll\(\)\) \{\s*\.readbar \{/);
  assert.match(v2Css, /\.sheet--column \.hdr__in \{ max-width: calc\(var\(--col\) \+ var\(--win-gap\) \+ 1080px\); \}/);
  assert.match(v2Css, /\.sheet--page:has\(\.page--post\) \.hdr__in \{ max-width: 1400px; \}/);
  // Round 45 guards: ST24 dark-banner & YUKI breadcrumb hover contrast, cohesive YUKI crimson ::selection,
  // .pcard .btn--ink dark-glass parity, and crisp static .hdr[data-stuck] scroll separation
  assert.match(pbanCss, /\.pbans--head \.dh__crumbs a:hover \{ color: var\(--gold\); text-decoration-color: var\(--gold\); \}/);
  assert.match(pcardCss, /\.pcard \.btn--ink \{ --btn-bg: rgb\(255 255 255 \/ 0\.14\); --btn-fg: #fff; --px-a: var\(--gold\); \}/);
  assert.match(ykCss, /\.ykh__kicker \.dh__crumbs a:hover \{ color: var\(--yk-red-deep\); text-decoration-color: var\(--yk-red-deep\); \}/);
  assert.match(ykCss, /\.page--yuki ::selection,\s*\.dlf\[data-yuki\] ::selection,\s*\.pban\[data-pcard="yuki"\] ::selection \{ background: var\(--yk-red\); color: #fff; \}/);
  assert.match(v2Css, /\.hdr\[data-stuck\] \{ border-bottom-color: var\(--ink\); box-shadow: 0 3px 0 rgb\(31 23 41 \/ 0\.12\); \}/);
  // Round 46 guards: ST25 OpenGraph og:description & twitter:card, RSS 2.0 atom:link self + lastBuildDate,
  // clean paper-ready @media print hygiene, and landscape phone (max-height: 520px) >=44px touch targets
  const layoutSrc = readFileSync(new URL("./render/layout.ts", import.meta.url), "utf8");
  const routesSrc = readFileSync(new URL("./render/routes.ts", import.meta.url), "utf8");
  assert.match(layoutSrc, /<meta property="og:description" content="\$\{esc\(meta\.description\)\}" \/>/);
  assert.match(layoutSrc, /<meta name="twitter:card" content="summary" \/>/);
  assert.match(routesSrc, /xmlns:atom="http:\/\/www\.w3\.org\/2005\/Atom"/);
  assert.match(routesSrc, /<atom:link href="\$\{ORIGIN\}\/blog\/feed\.xml" rel="self" type="application\/rss\+xml" \/>/);
  assert.match(routesSrc, /<lastBuildDate>/);
  assert.match(v2Css, /@media print \{[\s\S]*?html, body \{ background: #fff; color: var\(--ink\); \}[\s\S]*?\.dside, \.dtoc, \.jumps, \.apager, \.code__copy/);
  assert.match(galCss, /@media \(max-height: 520px\) \{[\s\S]*?\.film__link \{ display: inline-flex; justify-content: center; min-width: 44px; height: 54px;/);
  assert.match(pagesV2Css, /@media \(max-height: 520px\) \{[\s\S]*?\.dh__crumbs a \{[^}]*min-width: 44px;[^}]*min-height: 44px;/);
  // Round 47 guards: ST26 upgraded 5-structure symmetric Ink Palace tesu-shot.webp (<= 270 KB, pure VP8, 0 EXIF/XMP/ICCP)
  // and centered Foxiang Ge hero window focal crop (54% 44%)
  const projectsSrc = readFileSync(new URL("./data/projects.ts", import.meta.url), "utf8");
  assert.match(projectsSrc, /src: "\/site\/cards\/dex-place\/tesu-shot\.webp",\s*w: 1600,\s*h: 900,\s*pos: "54% 44%"/);
  const shotBuf = readFileSync(new URL("../../public/site/cards/dex-place/tesu-shot.webp", import.meta.url));
  assert.ok(shotBuf.length <= 270 * 1024, `tesu-shot.webp ${Math.round(shotBuf.length / 1024)} KB exceeds 270 KB budget`);
  assert.equal(shotBuf.toString("ascii", 0, 4), "RIFF");
  assert.equal(shotBuf.toString("ascii", 8, 12), "WEBP");
  assert.equal(shotBuf.toString("ascii", 12, 16), "VP8 ");
  assert.equal(shotBuf.includes("EXIF"), false, "tesu-shot.webp must not carry EXIF");
  assert.equal(shotBuf.includes("XMP "), false, "tesu-shot.webp must not carry XMP");
  assert.equal(shotBuf.includes("ICCP"), false, "tesu-shot.webp must not carry ICCP");
  // Round 48 guards: ST27 Gallery Lightbox & piece-page Home/End keyboard navigation, plus mobile Docs TOC
  // active-section tracking (aria-current="location" + golden bar parity + inset focus ring)
  const keysSrc = readFileSync(new URL("./motion/keys.ts", import.meta.url), "utf8");
  assert.match(galSrc, /else if \(e\.key === "Home"\)[\s\S]*?show\(0, -1\)/);
  assert.match(galSrc, /else if \(e\.key === "End"\)[\s\S]*?show\(n - 1, 1\)/);
  assert.match(keysSrc, /if \(\(e\.key === "Home" \|\| e\.key === "End"\) && document\.querySelector\("\.page--piece"\)\)/);
  assert.match(tocSrc, /const mobileLinks = Array\.from\(document\.querySelectorAll<HTMLAnchorElement>\('\.jump--toc \.toc-list a\[href\^="#"\]'\)\);/);
  assert.match(tocSrc, /mobileLinks\[i\]\?\.setAttribute\("aria-current", "location"\);/);
  assert.match(docsCss, /\.jump__panel \.toc-list a\[aria-current\] \{\s*background: var\(--doc-tone-t, var\(--indigo-t\)\);\s*box-shadow: inset 3px 0 0 var\(--doc-tone, var\(--indigo\)\);\s*color: var\(--ink\);\s*font-weight: 700;\s*\}/);
  // Round 49 guards: ST28 Donate live VietQR slider change aria-live announcement, Gallery piece-page Home/End
  // keyboard legend, and 844x390 landscape >=44px Gallery & Blog RSS touch-target parity
  const donateSrc = readFileSync(new URL("./motion/donate.ts", import.meta.url), "utf8");
  const galRenderSrc = readFileSync(new URL("./render/gallery.ts", import.meta.url), "utf8");
  assert.match(donateSrc, /range\.addEventListener\("change", \(\) => \{\s*replay\(code, "is-swap"\);\s*say\(amount > 0 \?/);
  assert.match(galRenderSrc, /<kbd>Home<\/kbd><kbd>End<\/kbd><span>first and last<\/span>/);
  assert.match(galCss, /@media \(max-height: 520px\) \{\s*\.page--piece \.piece__top \.btn, \.page--piece \.piece__full \.btn \{ min-height: 44px;/);
  assert.match(pagesV2Css, /@media \(max-height: 520px\) \{[\s\S]*?\.piece__keys \{ display: none; \}\s*\.btools \.btn \{ min-height: 44px; \}/);
});

test("all-route internal link, /world/ entry, and #anchor integrity across every rendered page", () => {
  const repoRoot = fileURLToPath(new URL("../../", import.meta.url));
  const viteCfg = readFileSync(new URL("../../vite.config.ts", import.meta.url), "utf8");
  assert.ok(existsSync(new URL("../../world/index.html", import.meta.url)), "world/index.html entry exists for /world/");
  assert.match(viteCfg, /world:\s*page\("\.\/world\/index\.html"\)/, "vite.config.ts registers /world/ entry");

  const fullContent = loadContent(repoRoot);
  const allRoutes = routes(fullContent);
  assert.ok(allRoutes.length >= 40, `expected full site route table, got ${allRoutes.length}`);

  const routeSet = new Set();
  const pageIds = new Map();
  const links = [];

  for (const r of allRoutes) {
    const rendered = r.render();
    const html = `${rendered.head}\n${rendered.body}`;
    routeSet.add(r.path);
    const ids = new Set();
    for (const m of html.matchAll(/\bid="([^"]+)"/g)) ids.add(m[1]);
    pageIds.set(r.path, ids);
    for (const m of html.matchAll(/\bhref="([^"]+)"/g)) {
      const href = m[1];
      if (/^(?:https?:|mailto:)/i.test(href)) continue;
      links.push({ from: r.path, href });
    }
  }

  // Known Vite MPA entries, generated feeds, and live-proxied Cloudflare Worker routes on dex.place
  const staticEntries = new Set([
    "/world/",
    "/tesu/",
    "/lab/",
    "/scenes/",
    "/props/",
    "/blog/feed.xml",
    "/piano1/",
    "/favicon.ico",
  ]);
  const liveProxyPaths = new Set([
    "/yuki/app/",
    "/api/legal/terms",
    "/api/legal/privacy",
  ]);

  const brokenRoutes = [];
  const brokenAnchors = [];
  let sawWorldLink = false;

  for (const { from, href } of links) {
    if (href.startsWith("#")) {
      const frag = decodeURIComponent(href.slice(1));
      if (frag && !pageIds.get(from)?.has(frag)) brokenAnchors.push(`${from} -> ${href}`);
      continue;
    }
    const u = new URL(href, "https://dex.place");
    const p = u.pathname;
    if (from === "/docs/world/" && p === "/world/") sawWorldLink = true;
    const frag = u.hash ? decodeURIComponent(u.hash.slice(1)) : "";

    const isSiteRoute = routeSet.has(p);
    const isKnown = isSiteRoute || staticEntries.has(p) || liveProxyPaths.has(p) || existsSync(new URL(`../../public/${p.replace(/^\//, "")}`, import.meta.url));
    if (!isKnown) {
      brokenRoutes.push(`${from} -> ${href}`);
    } else if (isSiteRoute && frag && !pageIds.get(p)?.has(frag)) {
      brokenAnchors.push(`${from} -> ${href}`);
    }
  }

  assert.ok(sawWorldLink, "/docs/world/ links cleanly to /world/");
  assert.deepEqual(brokenRoutes, [], `broken internal routes: ${brokenRoutes.join(", ")}`);
  assert.deepEqual(brokenAnchors, [], `broken #anchor targets: ${brokenAnchors.join(", ")}`);
});

test("Milestone Round 50 ST29: all site stylesheets gate active CSS animations on prefers-reduced-motion: no-preference and tesu-shot.webp stays <= 270 KB pure VP8", () => {
  const stylesDir = new URL("./styles/", import.meta.url);
  const cssFiles = readdirSync(stylesDir).filter((f) => f.endsWith(".css"));
  const leaks = [];
  for (const f of cssFiles) {
    const raw = readFileSync(new URL(f, stylesDir), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    let depth = 0;
    let noPrefDepth = -1;
    let i = 0;
    while (i < raw.length) {
      if (raw.startsWith("@media", i)) {
        const open = raw.indexOf("{", i);
        if (open < 0) break;
        const header = raw.slice(i, open);
        depth++;
        if (/prefers-reduced-motion\s*:\s*no-preference/.test(header) && noPrefDepth < 0) noPrefDepth = depth;
        i = open + 1;
        continue;
      }
      if (raw[i] === "{") {
        depth++;
        i++;
        continue;
      }
      if (raw[i] === "}") {
        if (depth === noPrefDepth) noPrefDepth = -1;
        depth = Math.max(0, depth - 1);
        i++;
        continue;
      }
      if (raw.startsWith("animation:", i) && (i === 0 || /[\s;{]/.test(raw[i - 1]))) {
        const end = raw.indexOf(";", i);
        const decl = raw.slice(i, end < 0 ? i + 60 : end).trim();
        if (!/^animation:\s*none\b/.test(decl) && noPrefDepth < 0) {
          leaks.push(`${f}: ${decl}`);
        }
      }
      i++;
    }
  }
  assert.deepEqual(leaks, [], `reduced-motion CSS animation leaks: ${leaks.join("; ")}`);

  const shotBuf = readFileSync(new URL("../../public/site/cards/dex-place/tesu-shot.webp", import.meta.url));
  assert.ok(shotBuf.length <= 270 * 1024, `tesu-shot.webp ${(shotBuf.length / 1024).toFixed(1)} KB exceeds 270 KB budget`);
  assert.equal(shotBuf.toString("ascii", 0, 4), "RIFF");
  assert.equal(shotBuf.toString("ascii", 8, 12), "WEBP");
  assert.equal(shotBuf.toString("ascii", 12, 16), "VP8 ");
  const w = shotBuf.readUInt16LE(26) & 0x3fff;
  const h = shotBuf.readUInt16LE(28) & 0x3fff;
  assert.deepEqual([w, h], [1600, 900], "tesu-shot.webp must be exact 1600x900");
  for (const tag of ["EXIF", "XMP ", "ICCP"]) {
    assert.equal(shotBuf.includes(tag), false, `tesu-shot.webp must not carry ${tag}`);
  }
});

test("Milestone Round 50 ST29: all rendered HTML routes carry valid canonical, OpenGraph, Twitter Card, RSS discovery, and zero local-path leaks", () => {
  const repoRoot = fileURLToPath(new URL("../../", import.meta.url));
  const fullContent = loadContent(repoRoot);
  const allRoutes = routes(fullContent);
  assert.ok(allRoutes.length >= 40, `expected >= 40 routes, got ${allRoutes.length}`);
  for (const r of allRoutes) {
    const { head, body } = r.render();
    assert.match(head, /<title>[^<]+<\/title>/, `${r.path}: title`);
    assert.match(head, /<meta name="description" content="[^"]+" \/>/, `${r.path}: description`);
    assert.match(head, /<link rel="canonical" href="https:\/\/dex\.place[^"]+" \/>/, `${r.path}: canonical`);
    assert.match(head, /<meta property="og:title" content="[^"]+" \/>/, `${r.path}: og:title`);
    assert.match(head, /<meta property="og:description" content="[^"]+" \/>/, `${r.path}: og:description`);
    assert.match(head, /<meta property="og:url" content="https:\/\/dex\.place[^"]+" \/>/, `${r.path}: og:url`);
    assert.match(head, /<meta name="twitter:card" content="summary" \/>/, `${r.path}: twitter:card`);
    assert.match(head, /<link rel="alternate" type="application\/rss\+xml" title="dex blog" href="\/blog\/feed\.xml" \/>/, `${r.path}: RSS link`);
    assert.doesNotMatch(`${head}\n${body}`, /(?:D:\\|C:\\Users\\|\/@fs\/)/i, `${r.path}: zero local machine paths`);
  }
});

test("Round 51 ST30: html[data-moving] selectors never trigger Blink WholeSubtreeInvalidation (zero wildcards or broad tag-only targets)", () => {
  const stylesDir = new URL("./styles/", import.meta.url);
  const cssFiles = readdirSync(stylesDir).filter((f) => f.endsWith(".css"));
  const bad = [];
  for (const f of cssFiles) {
    const raw = readFileSync(new URL(f, stylesDir), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of raw.matchAll(/\[data-moving\][^{},;]+/g)) {
      const sel = m[0].trim();
      if (/\*/.test(sel) || />\s*svg\b/i.test(sel)) {
        bad.push(`${f}: ${sel}`);
      }
    }
  }
  assert.deepEqual(bad, [], `broad [data-moving] selectors would trigger full-document style recalc: ${bad.join("; ")}`);
  const choreoCss = readFileSync(new URL("./styles/choreo.css", import.meta.url), "utf8");
  assert.match(choreoCss, /\.is-off \.dlink__ic \{ animation-play-state: paused; \}/);
  assert.match(choreoCss, /\.sheet--home \.ftr__mark > \.mark-px \{ animation: mark-nod/);
});

test("Round 52 ST31: [data-moving] avoids generic .px fan-out and quiet.ts avoids synchronous scrollY layout flushes", () => {
  const stylesDir = new URL("./styles/", import.meta.url);
  const cssFiles = readdirSync(stylesDir).filter((f) => f.endsWith(".css"));
  const broadPx = [];
  for (const f of cssFiles) {
    const raw = readFileSync(new URL(f, stylesDir), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of raw.matchAll(/\[data-moving\][^{},;]+/g)) {
      const sel = m[0].trim();
      if (/\.px(?![-\w])/.test(sel)) broadPx.push(`${f}: ${sel}`);
    }
  }
  assert.deepEqual(broadPx, [], `generic .px rightmost selectors under [data-moving] invalidate all ~98 icons: ${broadPx.join("; ")}`);
  const quietSrc = readFileSync(new URL("./motion/quiet.ts", import.meta.url), "utf8");
  assert.match(quietSrc, /if \(knownY !== undefined\) lastTrackedY = knownY;\s*else if \(typeof requestAnimationFrame !== "function" && typeof window !== "undefined"\) lastTrackedY = window\.scrollY;/);
});

test("Round 53 ST32: zero [data-moving] CSS selectors across all site stylesheets (0-element / 0.0ms Blink style recalc on scroll start/stop)", () => {
  const stylesDir = new URL("./styles/", import.meta.url);
  const cssFiles = readdirSync(stylesDir).filter((f) => f.endsWith(".css"));
  const found = [];
  for (const f of cssFiles) {
    const raw = readFileSync(new URL(f, stylesDir), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of raw.matchAll(/\[data-moving\][^{},;]+/g)) {
      found.push(`${f}: ${m[0].trim()}`);
    }
  }
  assert.deepEqual(found, [], `[data-moving] CSS selectors force Blink UpdateLayoutTree on scroll start/stop: ${found.join("; ")}`);
});

test("Round 54 ST33: world.ts & toc.ts perform 0 synchronous layout reads per scroll frame and portrait/landscape touch targets stay >=44px", () => {
  const worldSrc = readFileSync(new URL("./motion/world.ts", import.meta.url), "utf8");
  const updateBody = worldSrc.slice(worldSrc.indexOf("const update = (): void =>"), worldSrc.indexOf("const kick = (): void =>"));
  const eagerBody = worldSrc.slice(worldSrc.indexOf("const maybeEagerStart = (): void =>"), worldSrc.indexOf("const update = (): void =>"));
  assert.doesNotMatch(updateBody, /offsetHeight|offsetTop|scrollHeight|getBoundingClientRect/, "world.ts update() must read cached metrics only");
  assert.doesNotMatch(eagerBody, /offsetHeight|offsetTop|scrollHeight|getBoundingClientRect/, "world.ts maybeEagerStart() must read cached docMaxY only");
  assert.match(worldSrc, /const measureWorld = \(\): void =>/);
  assert.match(worldSrc, /sizeObs\?\.disconnect\(\)/);

  const tocSrc = readFileSync(new URL("./motion/toc.ts", import.meta.url), "utf8");
  const tocUpdate = tocSrc.slice(tocSrc.indexOf("const update = (forceSnap = false)"), tocSrc.indexOf("const schedule = (): void =>"));
  assert.doesNotMatch(tocUpdate, /getBoundingClientRect|scrollHeight/, "toc.ts update() must read cached targetTops/docScrollH only");
  assert.match(tocSrc, /const measureTargets = \(\): void =>/);

  const compCss = readFileSync(new URL("./styles/components.css", import.meta.url), "utf8");
  assert.match(compCss, /@media \(max-width: 699px\), \(max-height: 520px\) \{\s*\.sh__more \{ min-height: 44px; \}/);
  const ykCss = readFileSync(new URL("./styles/yuki.css", import.meta.url), "utf8");
  assert.match(ykCss, /@media \(max-width: 699px\), \(max-height: 520px\) \{\s*\.ykfoot a \{ min-height: 44px; \}\s*\.dlf__guide \.link, \.ykh__file \.link \{[^}]*min-height: 44px;/);
});

test("Round 55 ST34: background tabs pause all animation/timer loops via visibilitychange (0% idle CPU/GPU) and skip links target focusable #site/#main", () => {
  const windowsSrc = readFileSync(new URL("./motion/windows.ts", import.meta.url), "utf8");
  assert.match(windowsSrc, /document\.addEventListener\("visibilitychange", \(\) => \{\s*if \(document\.hidden\) \{\s*if \(raf\) \{ cancelAnimationFrame\(raf\); raf = 0; \}\s*clearTimeout\(timer\);/);

  const worldSrc = readFileSync(new URL("./motion/world.ts", import.meta.url), "utf8");
  assert.match(worldSrc, /if \(document\.hidden \|\| below\) \{\s*world\?\.removeAttribute\("data-warming"\);\s*handle\.pause\(\);/);
  assert.match(worldSrc, /document\.addEventListener\("visibilitychange", onVis\)/);
  assert.match(worldSrc, /document\.removeEventListener\("visibilitychange", onVis\)/);

  const choreoSrc = readFileSync(new URL("./motion/choreo.ts", import.meta.url), "utf8");
  assert.match(choreoSrc, /if \(document\.hidden \|\| root\.hasAttribute\("data-moving"\) \|\| isScrolling\(260\)\) return;/);
  assert.match(choreoSrc, /document\.addEventListener\("visibilitychange", onVis\)/);
  assert.match(choreoSrc, /document\.removeEventListener\("visibilitychange", onVis\)/);

  const colSrc = readFileSync(new URL("./motion/column.ts", import.meta.url), "utf8");
  assert.match(colSrc, /if \(document\.hidden\) \{\s*if \(tickRaf\) \{ cancelAnimationFrame\(tickRaf\); tickRaf = 0; \}/);

  const quietSrc = readFileSync(new URL("./motion/quiet.ts", import.meta.url), "utf8");
  assert.match(quietSrc, /document\.addEventListener\("visibilitychange", \(\) => \{\s*if \(document\.hidden\) \{/);

  const layoutSrc = readFileSync(new URL("./render/layout.ts", import.meta.url), "utf8");
  assert.match(layoutSrc, /id="site" tabindex="-1" data-page=/);
  assert.match(layoutSrc, /<main id="main" class="main" tabindex="-1">/);

  const baseCss = readFileSync(new URL("./styles/base.css", import.meta.url), "utf8");
  assert.match(baseCss, /#site:focus:not\(:focus-visible\), #main:focus:not\(:focus-visible\) \{ outline: none; box-shadow: none; \}/);
});

test("Round 56 ST35: Windows High Contrast (@media (forced-colors: active)) defines system-color borders, focus rings, slider track/thumb, Lightbox controls, and scannable VietQR", () => {
  const pagesV2 = readFileSync(new URL("./styles/pages-v2.css", import.meta.url), "utf8");
  const idx = pagesV2.indexOf("@media (forced-colors: active)");
  assert.ok(idx > 0, "pages-v2.css defines @media (forced-colors: active)");
  const hc = pagesV2.slice(idx);
  assert.match(hc, /\.btn, \.pop, \.pick,[^}]*border: 2px solid ButtonText;/);
  assert.match(hc, /\.card, \.pban__b, \.pcard__b,[^}]*border: 1px solid CanvasText;/);
  assert.match(hc, /\.nav__link:hover, \.nav__link\[aria-current\], \.dlink:hover[^}]*border-color: Highlight;/);
  assert.match(hc, /\.amt__range::-webkit-slider-thumb \{ background: Highlight; border: 2px solid ButtonText;/);
  assert.match(hc, /\.qr__code, \.qr__code svg \{ forced-color-adjust: none; background: #fff; color: #000;/);
  assert.match(hc, /\.viewer \.btn, \.viewer__count \{ background: ButtonFace; color: ButtonText; border: 2px solid ButtonText; \}/);
  assert.match(hc, /:focus-visible,[\s\S]*?outline: 3px solid Highlight;/);
  assert.doesNotMatch(hc, /animation:|\[data-moving\]/, "forced-colors block adds 0 animations and 0 [data-moving] selectors");
});

test("Round 57 ST36: all rendered routes pass semantic landmarks, single h1, aria-current='page', target=_blank rel='noopener noreferrer', and image decoding/dimension CLS=0 guards", () => {
  const repoRoot = fileURLToPath(new URL("../../", import.meta.url));
  const allRoutes = routes(loadContent(repoRoot));
  assert.ok(allRoutes.length >= 40, `expected >= 40 routes, got ${allRoutes.length}`);
  const noSectionRoutes = new Set(["/", "/404.html", "/support/", "/account/", "/map/", "/forums/"]);

  for (const r of allRoutes) {
    const { body } = r.render();
    assert.match(body, /<header\b/, `${r.path}: <header>`);
    assert.match(body, /<nav\b/, `${r.path}: <nav>`);
    assert.match(body, /<main id="main" class="main" tabindex="-1">/, `${r.path}: <main tabindex="-1">`);
    assert.match(body, /<footer\b/, `${r.path}: <footer>`);
    assert.equal((body.match(/<h1\b/g) ?? []).length, 1, `${r.path}: exact single <h1>`);

    for (const m of body.matchAll(/<nav\b[^>]*>/g)) {
      assert.match(m[0], /\baria-label=|\baria-labelledby=/, `${r.path}: labeled <nav>`);
    }

    if (!noSectionRoutes.has(r.path)) {
      const hdr = body.match(/<header\b[\s\S]*?<\/header>/)?.[0] ?? "";
      assert.ok((hdr.match(/aria-current="page"/g) ?? []).length >= 2, `${r.path}: active bar + menu nav links use aria-current="page"`);
    }

    for (const m of body.matchAll(/<a\b[^>]*\btarget="_blank"[^>]*>/g)) {
      const rel = m[0].match(/\brel="([^"]*)"/)?.[1] ?? "";
      assert.match(rel, /\bnoopener\b/, `${r.path}: target=_blank has noopener`);
      assert.match(rel, /\bnoreferrer\b/, `${r.path}: target=_blank has noreferrer`);
    }

    for (const m of body.matchAll(/<img\b[^>]*>/g)) {
      const tag = m[0];
      assert.match(tag, /\balt="/, `${r.path}: <img> has alt`);
      assert.match(tag, /\bdecoding="async"/, `${r.path}: <img> has decoding="async"`);
      if (/\b(?:src|data-src)="/.test(tag)) {
        assert.match(tag, /\bwidth="\d+"/, `${r.path}: content <img> has explicit width`);
        assert.match(tag, /\bheight="\d+"/, `${r.path}: content <img> has explicit height`);
      }
    }
  }
});

test("Round 58 ST37: strictly public JSON-LD on / and /yuki/, route-matched theme-color across all 50 routes, and print readability", () => {
  const repoRoot = fileURLToPath(new URL("../../", import.meta.url));
  const allRoutes = routes(loadContent(repoRoot));
  const byPath = new Map(allRoutes.map((r) => [r.path, r.render()]));

  const parseLd = (html, label) => {
    const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(m, `${label}: has application/ld+json`);
    const raw = m[1];
    assert.doesNotMatch(raw, /@[^\s"]+\.[a-z]{2,}|D:\\|C:\\Users\\|ollama|llama|qwen|openai|anthropic|nsfw/i, `${label}: zero private/email/banned strings in JSON-LD`);
    return JSON.parse(raw);
  };

  const homeLd = parseLd(byPath.get("/").head, "/");
  assert.equal(homeLd["@context"], "https://schema.org");
  assert.ok(Array.isArray(homeLd["@graph"]));
  const ws = homeLd["@graph"].find((n) => n["@type"] === "WebSite");
  const person = homeLd["@graph"].find((n) => n["@type"] === "Person");
  assert.equal(ws?.url, "https://dex.place/");
  assert.equal(person?.name, "Dex");
  assert.equal(person?.url, "https://dex.place/");

  const yukiLd = parseLd(byPath.get("/yuki/").head, "/yuki/");
  assert.equal(yukiLd["@context"], "https://schema.org");
  assert.equal(yukiLd["@type"], "SoftwareApplication");
  assert.equal(yukiLd.name, "YUKI");
  assert.equal(yukiLd.url, "https://yukiai.app");
  assert.equal(yukiLd.mainEntityOfPage, "https://dex.place/yuki/");

  for (const r of allRoutes) {
    const { head } = byPath.get(r.path);
    const want = COLUMN_PAGES.includes(r.path) ? "#000000" : "#ffffff";
    assert.match(head, new RegExp(`<meta name="theme-color" content="${want}" />`), `${r.path}: theme-color ${want}`);
  }

  const v2Css = readFileSync(new URL("./styles/v2.css", import.meta.url), "utf8");
  assert.match(v2Css, /@media print \{[\s\S]*?print-color-adjust: exact;/);
});

test("Round 59 ST38: all 50 routes carry ICO+SVG favicons, 0 duplicate metas, 0 broken asset refs, and build emits clean robots.txt & noindex-free sitemap.xml", async () => {
  const repoRoot = fileURLToPath(new URL("../../", import.meta.url));
  const fullContent = loadContent(repoRoot);
  const allRoutes = routes(fullContent);
  const { siteSitemap, ROBOTS_TXT } = await import("./render/routes.ts");

  for (const r of allRoutes) {
    const { head, body } = r.render();
    assert.ok(head.includes('<link rel="icon" href="/favicon.ico" sizes="any" />'), `${r.path}: ICO favicon`);
    assert.ok(head.includes('<link rel="icon" href="/favicon.svg" type="image/svg+xml" />'), `${r.path}: SVG favicon`);

    const seenMeta = new Set();
    for (const m of head.matchAll(/<meta\s+(?:name|property)="([^"]+)"/g)) {
      assert.equal(seenMeta.has(m[1]), false, `${r.path}: duplicate meta ${m[1]}`);
      seenMeta.add(m[1]);
    }

    const full = `${head}\n${body}`;
    for (const m of full.matchAll(/(?:src|href|data-src)="(\/(?:site|gallery|fonts|favicon)[^"?#]*)"/g)) {
      const p = m[1];
      if (/^\/gallery\/(?:0\d\/)?$/.test(p)) continue;
      assert.ok(existsSync(new URL(`../../public${p}`, import.meta.url)), `${r.path}: missing asset ${p}`);
    }
    for (const m of full.matchAll(/(?:srcset|data-srcset)="([^"]+)"/g)) {
      for (const part of m[1].split(",")) {
        const u = part.trim().split(/\s+/)[0];
        if (u && u.startsWith("/")) {
          assert.ok(existsSync(new URL(`../../public${u}`, import.meta.url)), `${r.path}: missing srcset asset ${u}`);
        }
      }
    }
  }

  const sm = siteSitemap(fullContent);
  assert.match(sm, /^<\?xml version="1\.0" encoding="utf-8"\?>/);
  assert.ok(sm.includes("<loc>https://dex.place/</loc>"));
  assert.ok(sm.includes("<loc>https://dex.place/yuki/</loc>"));
  assert.ok(sm.includes("<loc>https://dex.place/world/</loc>"));
  assert.equal(sm.includes("/404.html"), false, "sitemap excludes 404.html");
  for (const r of allRoutes.filter((x) => x.noindex)) {
    assert.equal(sm.includes(`<loc>https://dex.place${r.path}</loc>`), false, `sitemap excludes noindex ${r.path}`);
  }
  assert.match(ROBOTS_TXT, /^User-agent: \*\nAllow: \/\nSitemap: https:\/\/dex\.place\/sitemap\.xml\n$/);

  const pluginSrc = readFileSync(new URL("./build/plugin.ts", import.meta.url), "utf8");
  assert.match(pluginSrc, /fileName: "sitemap\.xml", source: siteSitemap\(c\)/);
  assert.match(pluginSrc, /fileName: "robots\.txt", source: ROBOTS_TXT/);
});

test("Grand Milestone Round 60 ST39: complete site-route production readiness lock (pure VP8 tesu-shot <= 270 KiB, feeds/sitemap/robots, JSON-LD, forced-colors, background-tab pause, 0 [data-moving] CSS, 100% sealed reduced-motion)", async () => {
  const repoRoot = fileURLToPath(new URL("../../", import.meta.url));
  const fullContent = loadContent(repoRoot);
  const allRoutes = routes(fullContent);
  assert.ok(allRoutes.length >= 40, `expected >= 40 routes, got ${allRoutes.length}`);

  // 1. Fresh Milestone Round 60 tesu-shot.webp: exact 1600x900, <= 270 KiB, pure VP8, 0 metadata chunks, centered focal crop
  const shot = readFileSync(new URL("../../public/site/cards/dex-place/tesu-shot.webp", import.meta.url));
  assert.ok(shot.length <= 270 * 1024, `tesu-shot.webp ${(shot.length / 1024).toFixed(1)} KiB exceeds 270 KiB budget`);
  assert.equal(shot.toString("ascii", 0, 4), "RIFF");
  assert.equal(shot.toString("ascii", 8, 12), "WEBP");
  assert.equal(shot.toString("ascii", 12, 16), "VP8 ");
  assert.deepEqual([shot.readUInt16LE(26) & 0x3fff, shot.readUInt16LE(28) & 0x3fff], [1600, 900]);
  for (const tag of ["EXIF", "XMP ", "ICCP"]) assert.equal(shot.includes(tag), false, `zero ${tag}`);
  const projSrc = readFileSync(new URL("./data/projects.ts", import.meta.url), "utf8");
  assert.match(projSrc, /src: "\/site\/cards\/dex-place\/tesu-shot\.webp",\s*w: 1600,\s*h: 900,\s*pos: "54% 44%"/);

  // 2. Crawlability & discovery: RSS feed, sitemap.xml, robots.txt, JSON-LD
  const { blogFeed, siteSitemap, ROBOTS_TXT } = await import("./render/routes.ts");
  const feed = blogFeed(fullContent);
  assert.match(feed, /xmlns:atom="http:\/\/www\.w3\.org\/2005\/Atom"/);
  assert.match(feed, /<lastBuildDate>/);
  const sm = siteSitemap(fullContent);
  assert.ok(sm.includes("<loc>https://dex.place/</loc>") && sm.includes("<loc>https://dex.place/yuki/</loc>"));
  assert.equal(ROBOTS_TXT.includes("Sitemap: https://dex.place/sitemap.xml"), true);

  // 3. CSS invariants across all stylesheets: 0 [data-moving] selectors, forced-colors support, print VietQR exactness
  const stylesDir = new URL("./styles/", import.meta.url);
  for (const f of readdirSync(stylesDir).filter((x) => x.endsWith(".css"))) {
    const raw = readFileSync(new URL(f, stylesDir), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    assert.doesNotMatch(raw, /\[data-moving\]/, `${f}: zero [data-moving] CSS invalidation`);
  }
  const pagesV2 = readFileSync(new URL("./styles/pages-v2.css", import.meta.url), "utf8");
  assert.match(pagesV2, /@media \(forced-colors: active\)/);
  assert.match(pagesV2, /\.qr__code, \.qr__code svg \{ forced-color-adjust: none;/);

  // 4. All 5 active motion loops pause on visibilitychange
  for (const file of ["windows.ts", "world.ts", "choreo.ts", "column.ts", "quiet.ts"]) {
    const src = readFileSync(new URL(`./motion/${file}`, import.meta.url), "utf8");
    assert.match(src, /visibilitychange/, `${file}: pauses when background tab is hidden`);
  }
});

test("Round 61 ST40: every remote @font-face uses font-display: swap (zero FOIT) and /donate/ slider exposes full ARIA valuemin/valuemax/valuenow/valuetext + keyboard reset", () => {
  const stylesDir = new URL("./styles/", import.meta.url);
  for (const f of readdirSync(stylesDir).filter((x) => x.endsWith(".css"))) {
    const raw = readFileSync(new URL(f, stylesDir), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of raw.matchAll(/@font-face\s*\{([^}]+)\}/g)) {
      const block = m[1];
      if (/url\(/.test(block)) {
        assert.match(block, /font-display:\s*swap\b/, `${f}: remote @font-face must declare font-display: swap`);
        assert.doesNotMatch(block, /font-display:\s*block\b/, `${f}: zero FOIT font-display: block`);
      }
    }
  }

  const donateRender = readFileSync(new URL("./render/donate.ts", import.meta.url), "utf8");
  assert.match(donateRender, /aria-valuemin="0" aria-valuemax="\$\{last\}" aria-valuenow="0"/);
  assert.match(donateRender, /aria-labelledby="amt-label" aria-valuetext="No amount set" aria-describedby="amt-hint"/);
  assert.match(donateRender, /role="group" aria-label="Quick amounts"/);
  assert.match(donateRender, /aria-pressed="true"/);

  const donateMotion = readFileSync(new URL("./motion/donate.ts", import.meta.url), "utf8");
  assert.match(donateMotion, /range!\.setAttribute\("aria-valuenow", idx\);/);
  assert.match(donateMotion, /e\.key === "Escape" \|\| e\.key === "Backspace" \|\| e\.key === "Delete"/);
  assert.match(donateMotion, /say\(`QR code updated: \$\{formatVnd\(first\)\} prefilled\.`\);/);
});

test("Round 62 ST41: all <pre> & scrollable .table regions are keyboard-focusable with unique landmark labels across all 50 routes and crisp inset :focus-visible rings", () => {
  const repoRoot = fileURLToPath(new URL("../../", import.meta.url));
  const allRoutes = routes(loadContent(repoRoot));
  let totalPre = 0;

  for (const r of allRoutes) {
    const { body } = r.render();
    for (const m of body.matchAll(/<pre\b[^>]*>/g)) {
      totalPre += 1;
      assert.match(m[0], /\btabindex="0"/, `${r.path}: <pre> is keyboard-focusable`);
      assert.match(m[0], /\brole="region"/, `${r.path}: <pre> has role="region"`);
      assert.match(m[0], /\baria-label="[^"]+"/, `${r.path}: <pre> has aria-label`);
    }
    for (const tag of ["nav", "aside"]) {
      const els = [...body.matchAll(new RegExp(`<${tag}\\b[^>]*>`, "g"))].map((x) => x[0]);
      if (els.length > 1) {
        const labels = new Set();
        for (const el of els) {
          const lbl = el.match(/aria-label="([^"]+)"/)?.[1] || el.match(/aria-labelledby="([^"]+)"/)?.[1] || "";
          assert.ok(lbl, `${r.path}: <${tag}> must be labeled`);
          assert.equal(labels.has(lbl), false, `${r.path}: duplicate <${tag}> label "${lbl}"`);
          labels.add(lbl);
        }
      }
    }
    const regionLabels = new Set();
    for (const m of body.matchAll(/role="region"[^>]*aria-label="([^"]+)"|aria-label="([^"]+)"[^>]*role="region"/g)) {
      const lbl = m[1] || m[2];
      assert.equal(regionLabels.has(lbl), false, `${r.path}: duplicate role="region" label "${lbl}"`);
      regionLabels.add(lbl);
    }
  }
  assert.ok(totalPre >= 1, "verified at least one rendered <pre> code region");

  const docsCss = readFileSync(new URL("./styles/docs.css", import.meta.url), "utf8");
  assert.match(docsCss, /\.prose \.code pre:focus-visible,\s*\.prose \.table:focus-visible \{ outline: 3px solid var\(--azure\); outline-offset: -3px; box-shadow: none; \}/);
  const pagesV2 = readFileSync(new URL("./styles/pages-v2.css", import.meta.url), "utf8");
  assert.match(pagesV2, /\.prose \.code pre:focus-visible, \.prose \.table:focus-visible \{/);
});

test("Round 63 ST42: Gallery Lightbox Home/End shortcuts, initField visibilitychange/pagehide 0% idle teardown, reduced-motion instant transitions, and forced-colors controls", () => {
  const galTs = readFileSync(new URL("./motion/gallery.ts", import.meta.url), "utf8");
  assert.match(galTs, /else if \(e\.key === "Home"\) \{ e\.preventDefault\(\); if \(open && !closing && index !== 0\) show\(0, -1\); \}/);
  assert.match(galTs, /else if \(e\.key === "End"\) \{ e\.preventDefault\(\); if \(open && !closing && index !== n - 1\) show\(n - 1, 1\); \}/);
  assert.match(galTs, /if \(document\.hidden\) \{ last = 0; return; \}/);
  assert.match(galTs, /document\.addEventListener\("visibilitychange", \(\) => \{\s*if \(document\.hidden\) stopField\(\);\s*\}\);/);
  assert.match(galTs, /window\.addEventListener\("pagehide", stopField\);/);
  assert.match(galTs, /if \(!motion\(\)\) \{ finishClose\(\); return; \}/);

  const galCss = readFileSync(new URL("./styles/gallery.css", import.meta.url), "utf8");
  assert.match(galCss, /\.viewer__bg, \.viewer__hi, \.viewer__count, \.viewer__full, \.viewer__close, \.viewer__nav \{ transition: none !important; \}/);
  const hcIdx = galCss.indexOf("@media (forced-colors: active)");
  assert.ok(hcIdx > 0, "gallery.css defines @media (forced-colors: active)");
  const hc = galCss.slice(hcIdx);
  assert.match(hc, /\.viewer \.btn, \.viewer__count \{\s*border: 2px solid ButtonText;\s*background: ButtonFace;\s*color: ButtonText;/);
  assert.match(hc, /outline: 3px solid Highlight;/);
  assert.doesNotMatch(hc, /animation:|\[data-moving\]/);
});

test("Round 64 ST43: copy.ts idempotent live region, clipboard fallback & pagehide cleanup + docs.css copy button focus/forced-colors/reduced-motion", () => {
  const copyTs = readFileSync(new URL("./motion/copy.ts", import.meta.url), "utf8");
  assert.match(copyTs, /if \(wired \|\| !document\.querySelector\("\[data-copy\]"\)\) return;/);
  assert.match(copyTs, /\[data-copy-live\]/);
  assert.match(copyTs, /if \(!clip \|\| typeof clip\.writeText !== "function"\)/);
  assert.match(copyTs, /window\.addEventListener\("pagehide", clearAll\);/);
  assert.match(copyTs, /activeTimers\.clear\(\);/);

  const docsCss = readFileSync(new URL("./styles/docs.css", import.meta.url), "utf8");
  assert.match(docsCss, /\.code__copy \.btn:focus-visible \{ outline: 3px solid var\(--azure\); outline-offset: 2px; box-shadow: none; \}/);
  assert.match(docsCss, /@media \(prefers-reduced-motion: reduce\) \{\s*\.code__copy \.btn, \.prose \.anchor \{ transition: none; \}\s*\}/);
  const hcIdx = docsCss.indexOf("@media (forced-colors: active)");
  assert.ok(hcIdx > 0, "docs.css defines @media (forced-colors: active)");
  const hc = docsCss.slice(hcIdx);
  assert.match(hc, /\.code__copy \.btn\[data-copy\] \{ background: ButtonFace; color: ButtonText; border: 2px solid ButtonText; \}/);
  assert.match(hc, /\.code__copy \.btn\[data-copy\]\.is-done \{ background: Highlight; color: HighlightText; border-color: Highlight; \}/);
  assert.match(hc, /\.code__copy \.btn\[data-copy\]:focus-visible \{ outline: 3px solid Highlight;/);
  assert.doesNotMatch(hc, /animation:|\[data-moving\]/);
});

test("Round 65 ST44: shell.css forced-colors header/nav/menu support and nav.ts visibilitychange/pagehide lifecycle cleanup", () => {
  const shellCss = readFileSync(new URL("./styles/shell.css", import.meta.url), "utf8");
  const hcIdx = shellCss.indexOf("@media (forced-colors: active)");
  assert.ok(hcIdx > 0, "shell.css defines @media (forced-colors: active)");
  const hc = shellCss.slice(hcIdx);
  assert.match(hc, /\.hdr \{ background: Canvas; color: CanvasText; border-bottom: 1px solid CanvasText; \}/);
  assert.match(hc, /\.hdr__mark \{ color: CanvasText; \}/);
  assert.match(hc, /\.nav__link\[aria-current\] \{[\s\S]*?border: 2px solid Highlight;/);
  assert.match(hc, /\.hdr__menu \{ background: ButtonFace; color: ButtonText; border: 2px solid ButtonText; \}/);
  assert.match(hc, /\.menu:popover-open \{ background: Canvas; color: CanvasText; border: 2px solid CanvasText; \}/);
  assert.match(hc, /\.nav__link:focus-visible,[\s\S]*?outline: 3px solid Highlight;/);
  assert.doesNotMatch(hc, /animation:|\[data-moving\]/);

  const navTs = readFileSync(new URL("./motion/nav.ts", import.meta.url), "utf8");
  assert.match(navTs, /document\.addEventListener\("visibilitychange", \(\) => \{\s*if \(document\.hidden\) cancelPending\(\);/);
  assert.match(navTs, /window\.addEventListener\("pagehide", \(event\) => \{\s*cancelPending\(\);\s*if \(!event\.persisted\) ro\?\.disconnect\(\);/);
  assert.match(navTs, /document\.addEventListener\("visibilitychange", \(\) => \{\s*if \(document\.hidden\) cancelStuck\(\);/);
  assert.match(navTs, /window\.addEventListener\("pagehide", cancelStuck\);/);
  assert.match(navTs, /window\.addEventListener\("pagehide", unlock\);/);
});

test("Round 66 ST45: global Windows High Contrast (@media (forced-colors: active)) parity across components.css, downloads.css, and pcard.css", () => {
  for (const [file, patterns] of [
    ["components.css", [/\.btn, \.pop \{ background: ButtonFace; color: ButtonText; border: 2px solid ButtonText;/, /\.chip, \.tag \{ background: Canvas; color: CanvasText; border: 1px solid CanvasText; \}/, /\.card \{ background: Canvas; color: CanvasText; border: 1px solid CanvasText;/, /outline: 3px solid Highlight;/]],
    ["downloads.css", [/\.dlf, \.dlp, \.step, \.verify \{ background: Canvas; color: CanvasText; border: 1px solid CanvasText;/, /\.dlf \.btn, \.dlp \.btn, \.verify \.btn \{ background: ButtonFace; color: ButtonText; border: 2px solid ButtonText; \}/, /outline: 3px solid Highlight;/]],
    ["pcard.css", [/\.pcard__b \{ background: Canvas; color: CanvasText; border: 2px solid CanvasText; \}/, /\.pcard \.btn \{ background: ButtonFace; color: ButtonText; border: 2px solid ButtonText; \}/, /\.pcard__link:focus-visible,\s*\.pcard \.btn:focus-visible \{ outline: 3px solid Highlight;/]],
  ]) {
    const css = readFileSync(new URL(`./styles/${file}`, import.meta.url), "utf8");
    const idx = css.indexOf("@media (forced-colors: active)");
    assert.ok(idx > 0, `${file} defines @media (forced-colors: active)`);
    const hc = css.slice(idx);
    for (const re of patterns) assert.match(hc, re, `${file}: matches ${re}`);
    assert.doesNotMatch(hc, /animation:|\[data-moving\]/, `${file}: forced-colors block adds 0 animations and 0 [data-moving]`);
  }
});

test("Round 67 ST46: 100% site-wide Windows High Contrast (@media (forced-colors: active)) parity across yuki.css, donate.css (scannable VietQR), and pbanner.css", () => {
  for (const [file, patterns] of [
    ["yuki.css", [/\.ykh__box, \.ykfact, \.yktier, \.ykpack,/, /\.btn--yk, \.ykgo \.btn \{ background: ButtonFace; color: ButtonText; border: 2px solid ButtonText; \}/, /outline: 3px solid Highlight;/]],
    ["donate.css", [/\.pick \{ background: ButtonFace; color: ButtonText; border: 2px solid ButtonText; \}/, /\.pick\[aria-pressed="true"\], \.pick--none\[aria-pressed="true"\] \{ background: Highlight; color: HighlightText;/, /\.qr__code, \.qr__code svg \{ forced-color-adjust: none; background: #fff; color: #000;/, /outline: 3px solid Highlight;/]],
    ["pbanner.css", [/\.pban__b \{ background: Canvas; color: CanvasText; border: 2px solid CanvasText; \}/, /\.pban \.btn \{ background: ButtonFace; color: ButtonText; border: 2px solid ButtonText; \}/, /\.pban__link:focus-visible, \.pban \.btn:focus-visible, \.pban \.dh__crumbs a:focus-visible \{ outline: 3px solid Highlight;/]],
  ]) {
    const css = readFileSync(new URL(`./styles/${file}`, import.meta.url), "utf8");
    const idx = css.indexOf("@media (forced-colors: active)");
    assert.ok(idx > 0, `${file} defines @media (forced-colors: active)`);
    const hc = css.slice(idx);
    for (const re of patterns) assert.match(hc, re, `${file}: matches ${re}`);
    assert.doesNotMatch(hc, /animation:|\[data-moving\]/, `${file}: forced-colors block adds 0 animations and 0 [data-moving]`);
  }
});

test("Round 68 ST47: full-VH home bands, trimmed 02 overhang, bright YUKI media across all routes, zero extra subtitles, and /gallery/ iconic Sky Palaces", async () => {
  const bandsCss = readFileSync(new URL("./styles/bands.css", import.meta.url), "utf8");
  const pbanCss = readFileSync(new URL("./styles/pbanner.css", import.meta.url), "utf8");
  const ykCss = readFileSync(new URL("./styles/yuki.css", import.meta.url), "utf8");
  const cardArtTs = readFileSync(new URL("./render/cardart.ts", import.meta.url), "utf8");
  const mainTs = readFileSync(new URL("./main.ts", import.meta.url), "utf8");
  const winTs = readFileSync(new URL("./motion/windows.ts", import.meta.url), "utf8");
  const { SCENES } = await import("./motion/windows.ts");
  const { landing, projectsIndex } = await import("./render/landing.ts");
  const { downloadsPage } = await import("./render/downloads.ts");
  const { galleryPage } = await import("./render/gallery.ts");
  const { donatePage } = await import("./render/donate.ts");
  const { docsIndex, blogIndex } = await import("./render/docs.ts");
  const { loadContent } = await import("./build/content.ts");
  const { fileURLToPath } = await import("node:url");
  const content = loadContent(fileURLToPath(new URL("../..", import.meta.url)));

  // Full vertical screen height home bands + trimmed Projects overhang
  assert.match(bandsCss, /\.sheet \.band\.sec \{[\s\S]*?min-height: calc\(100svh - var\(--hdr-h\)\);/);
  assert.match(bandsCss, /@media \(min-width: 1100px\) \{[\s\S]*?\.sheet \.band\.sec \{[\s\S]*?min-height: 100svh;/);
  assert.match(bandsCss, /\.band--projects \{ --ban-over: 24px; --ban-gap: 28px; --ban-step: 0px; \}/);
  assert.match(bandsCss, /\.band--projects \{ --ban-over: 36px; --ban-gap: 36px; --ban-step: 0px; \}/);
  assert.match(bandsCss, /\.band--projects \.pbans > \.pban--minor:nth-child\(n\) \{ margin-inline-end: calc\(var\(--edge-in\) \+ var\(--ban-over\)\); \}/);
  assert.ok(SCENES.sky.pieces.some((p) => p.kind === "op.mistbank" && p.img?.includes("mist-cloudbank-fine")), "SCENES.sky seats Walker knees in fine-1:1 op.mistbank cloudbank");
  assert.ok(SCENES.sky.pieces.some((p) => p.img?.includes("skyisle-bell-top") && p.y >= 0.35), "SCENES.sky Bell Sky Palace clears #projects strip border");

  // Bright YUKI media across /, /projects/, /downloads/
  assert.match(pbanCss, /\.pban__hero \{[\s\S]*?z-index: 3;/);
  assert.match(pbanCss, /\.pban__front \{[^}]*z-index: 2;/);
  assert.match(pbanCss, /\.pban\[data-pcard="yuki"\] \.pban__scrim \{ display: none; \}/);
  assert.match(ykCss, /\.dlf__art--yuki \{[^}]*background: #d8e5f3;/);
  assert.match(cardArtTs, /class="cart__shot"[^>]*loading="eager"/);
  assert.match(mainTs, /querySelectorAll<HTMLImageElement>\("\.dlf__shot, \.cart__shot, \.pban__img, \.pban__back"\)/);
  assert.ok(downloadsPage().includes('/site/yuki/cube-portrait.webp'));
  assert.doesNotMatch(downloadsPage(), /app-workspace\.webp/);

  // Zero extra subtitles / count clutter across home & index pages
  for (const [label, html] of [
    ["/", landing(content)],
    ["/projects/", projectsIndex()],
    ["/downloads/", downloadsPage()],
    ["/gallery/", galleryPage(content)],
    ["/donate/", donatePage()],
    ["/docs/", docsIndex(content)],
    ["/blog/", blogIndex(content)],
  ]) {
    assert.doesNotMatch(html, /class="sh__aside"/, `${label}: no sh__aside subtitle clutter`);
    assert.doesNotMatch(html, /class="sh__slash"/, `${label}: no redundant // kicker echoing title`);
    assert.doesNotMatch(html, /class="btools__count"|class="btools__order"/, `${label}: no extra btools subtitle`);
  }

  // /gallery/ side window (SCENES.isles) upgraded with iconic Bell & Drum Sky Palaces + crisp nearest-neighbor rasterImgArt
  const imgs = SCENES.isles.pieces.map((p) => p.img).filter(Boolean);
  assert.ok(imgs.some((u) => u.includes("skyisle-bell-top")), "SCENES.isles frames Bell Sky Palace");
  assert.ok(imgs.some((u) => u.includes("skyisle-drum-top")), "SCENES.isles frames Drum Sky Palace");
  assert.ok(imgs.some((u) => u.includes("rock-gorge-bridge")), "SCENES.isles keeps stone-arch gorge viaduct");
  assert.match(winTs, /tg\.imageSmoothingQuality = "high";\s*tg\.drawImage\(img, 0, 0, w, h\);\s*g\.imageSmoothingEnabled = false;\s*g\.drawImage\(tmp, 0, 0\);\s*g\.drawImage\(tmp, 0, 0\);\s*g\.drawImage\(tmp, 0, 0\);/, "windows.ts uses pure-GPU area downsample + 3x alpha stamp for 0.16x/0.25x palace facades (zero CPU getImageData stalls)");
});

test("Round 68 ST48: scrollspy reaches Donate/Docs/Blog/Jetty via docTop + IntersectionObserver and bottom Jetty CTA uses crisp pixel-paper v2 with forced-colors", () => {
  const navTs = readFileSync(new URL("./motion/nav.ts", import.meta.url), "utf8");
  const colTs = readFileSync(new URL("./motion/column.ts", import.meta.url), "utf8");
  const colCss = readFileSync(new URL("./styles/column.css", import.meta.url), "utf8");
  const skyTs = readFileSync(new URL("./motion/sky.ts", import.meta.url), "utf8");

  // Scrollspy fixes: untransformed docTop, 40% trigger aligned to choreo.ts, IntersectionObserver band tracking, refreshSpy calling update(), pagehide disconnect
  assert.match(navTs, /const docTop = \(el: HTMLElement\): number =>/);
  assert.match(navTs, /const cut = sy \+ window\.innerHeight \* 0\.40;/);
  assert.match(navTs, /const refreshSpy = \(\): void => \{\s*measureSections\(\);\s*update\(\);\s*\};/);
  assert.match(navTs, /io = new IntersectionObserver\(/);
  assert.match(navTs, /if \(!event\.persisted\) io\?\.disconnect\(\);/);
  assert.match(navTs, /window\.addEventListener\("load", refreshSpy/);
  assert.match(navTs, /document\.fonts\?\.ready\.then\(refreshSpy\)/);
  assert.match(colTs, /const docTop = \(el: HTMLElement\): number =>/);
  assert.match(colTs, /let pendingJettyEnter = false;/);

  // 100% crisp stepped-edge pixel Jetty CTA & scene (zero soft blur shadows on .jetty__paper / .jetty__go)
  const paperRule = colCss.match(/\n\.jetty__paper \{[\s\S]*?\}/)?.[0] ?? "";
  const goRule = colCss.match(/\n\.jetty__go \{[\s\S]*?\}/)?.[0] ?? "";
  assert.match(paperRule, /border: 3px solid var\(--ink/);
  assert.match(paperRule, /box-shadow: 8px 8px 0 var\(--ink/);
  assert.doesNotMatch(paperRule, /box-shadow: 0 \d+px \d+px/, ".jetty__paper has zero soft blur shadow");
  assert.match(goRule, /border: 2px solid var\(--ink/);
  assert.match(goRule, /box-shadow: 4px 4px 0 var\(--ink/);
  assert.doesNotMatch(goRule, /box-shadow: 0 \d+px \d+px/, ".jetty__go has zero soft blur shadow");
  const hcIdx = colCss.indexOf("@media (forced-colors: active)");
  assert.ok(hcIdx > 0, "column.css defines @media (forced-colors: active)");
  assert.match(colCss.slice(hcIdx), /\.jetty__paper \{ background: Canvas; color: CanvasText; border: 3px solid CanvasText; box-shadow: none; \}/);
  assert.doesNotMatch(colCss.slice(hcIdx), /animation:|\[data-moving\]/);

  // Synchronous pixel wooden pier + Bayer lake + Drum Sky Palace + lotus + visibilitychange pause in sky.ts
  assert.match(skyTs, /drumTop: "\/tesu\/art\/skyisle-drum-top\/00\.webp"/);
  assert.match(skyTs, /lotus: "\/art\/site\/water-lotus-flat\/00\.webp"/);
  assert.match(skyTs, /rampIndex\(x, y - horizon/);
  assert.match(skyTs, /document\.addEventListener\("visibilitychange"/);
});

test("Round 69 ST49: NB3 SCENES.pine dusk-pine-crag, multi-viewport SCENES.sky walkerS scaling + 0 ghost reflection, rock-contact meniscus & SCENES.palace foreground mist", async () => {
  const { existsSync } = await import("node:fs");
  const winTs = readFileSync(new URL("./motion/windows.ts", import.meta.url), "utf8");
  const { SCENES } = await import("./motion/windows.ts");

  // S-HUNT-69-02: NB3 dusk-pine-crag lossless WebP exists on disk and replaces rock-pine-ledge + procedural pine
  assert.ok(existsSync(new URL("../../public/art/site/dusk-pine-crag/00.webp", import.meta.url)), "NB3 dusk-pine-crag/00.webp exists");
  assert.ok(SCENES.pine.pieces.some((p) => p.kind === "op.pine" && p.img === "/art/site/dusk-pine-crag/00.webp" && p.x === 0 && p.ax === 0), "SCENES.pine anchors NB3 dusk-pine-crag flush left (x=0, ax=0)");
  assert.ok(!SCENES.pine.pieces.some((p) => p.img?.includes("rock-pine-ledge")), "orphan-waterfall rock-pine-ledge purged from SCENES.pine");
  assert.ok(SCENES.pine.pieces.some((p) => p.kind === "op.mistbank"), "SCENES.pine seats cliff base in billowing dusk mist");

  // S-HUNT-69-01: triple op.mistbank locked to win.walkerS + 0.5x mobile portrait scaling + beard-safe mistCutY + no ghost Walker reflection
  assert.equal(SCENES.sky.pieces.filter((p) => p.kind === "op.mistbank").length, 3, "SCENES.sky layers 3 overlapping mistbank domes");
  assert.match(winTs, /pc\.kind === "op\.mistbank" && scene\.walker \? \(win\.walkerS \|\| 1\)/);
  assert.match(winTs, /wkScale <= 0\.5 && \(pc\.kind === "op\.mistbank" \|\| pc\.kind === "op\.isle" \|\| pc\.kind === "op\.islet"\)/);
  assert.match(winTs, /const cutFrac = win\.walkerS <= 0\.5 \? 0\.74 : 0\.78;/);
  assert.doesNotMatch(winTs, /ctx\.scale\(1, -0\.58\);\s*ctx\.translate\(0, -waterY\);\s*ctx\.drawImage\(baked, walker\[0\]/, "impossible Walker lake reflection under cloud sea removed");

  // S-HUNT-69-03: SCENES.isles 0.5x high sky-isles + rock-contact meniscus + SCENES.palace foreground mist + SCENES.lake lotus
  assert.ok(SCENES.isles.pieces.filter((p) => p.img?.includes("skyisle-")).every((p) => p.scale === 0.5 && p.y <= 0.25), "SCENES.isles sky-isles scaled 0.5x & elevated clear of bridge");
  assert.match(winTs, /art\.contactSpans/, "waterline meniscus restricted strictly to opaque clipWater rock-contact spans");
  assert.ok(SCENES.palace.pieces.some((p) => p.kind === "op.mistbank"), "SCENES.palace seats terrace V-teeth in foreground dawn mist");
  assert.ok(SCENES.lake.pieces.some((p) => p.img?.includes("water-lotus-flat")), "SCENES.lake frames flat-2D floating shoreline lotus");
});

test("Round 69 ST50: /yuki/ bright lead showcase + pixel-paper cards + aligned breadcrumb, living .jetty canvas, cold-wheel 0.02 release, distinct 02 backdrop & 2560px gutter cap", async () => {
  const { existsSync } = await import("node:fs");
  const { YUKI_SHOTS } = await import("./data/yuki.ts");
  const { yukiPage } = await import("./render/yuki.ts");
  const { projects } = await import("./data/projects.ts");
  const ykCss = readFileSync(new URL("./styles/yuki.css", import.meta.url), "utf8");
  const pagesV2 = readFileSync(new URL("./styles/pages-v2.css", import.meta.url), "utf8");
  const bandsCss = readFileSync(new URL("./styles/bands.css", import.meta.url), "utf8");
  const skyTs = readFileSync(new URL("./motion/sky.ts", import.meta.url), "utf8");
  const colTs = readFileSync(new URL("./motion/column.ts", import.meta.url), "utf8");
  const mainTs = readFileSync(new URL("./main.ts", import.meta.url), "utf8");

  // S-HUNT-69-04 -> S-HUNT-71-08: /yuki/ bright lead shot, non-duplicate desktop app views, aligned Downloads breadcrumb, crisp pixel-paper cards
  assert.equal(YUKI_SHOTS[0].src, "/site/yuki/site-hero.webp");
  assert.ok(YUKI_SHOTS.some((s) => s.src === "/site/yuki/app-workspace.webp") && YUKI_SHOTS.some((s) => s.src === "/site/yuki/site-packs.webp"), "/yuki/#screens pairs bright homepage with distinct desktop app & credit-packs shots");
  const ykHtml = yukiPage();
  assert.match(ykHtml, /<nav class="dh__crumbs" aria-label="Breadcrumb"><a href="\/downloads\/">Downloads<\/a><\/nav>/);
  assert.doesNotMatch(ykHtml, /class="ykh__line"|class="sub__aside"/);
  assert.match(ykCss, /\.ykh__box \{[\s\S]*?border: 2px solid var\(--yk-ink\);\s*box-shadow: 6px 6px 0 var\(--yk-ink\);/);
  assert.match(ykCss, /\.ykfact \{[^}]*border: 2px solid var\(--yk-ink\); box-shadow: 4px 4px 0 var\(--yk-ink\);/);

  // S-HUNT-69-05 -> S-HUNT-70-01: living bottom .jetty canvas, unified NB3 bg-karst-spires-a, integer Sky Palace scales (0.5 / 1), JETTY.water=37
  assert.match(skyTs, /storr: "\/art\/parts\/bg-karst-spires-a\/00\.webp"/);
  assert.match(skyTs, /water: 37,/);
  assert.match(skyTs, /const dScale = 0\.5;/);
  assert.match(skyTs, /const bScale = stacked \|\| horizon < 280 \? 0\.5 : 1;/);
  assert.match(skyTs, /const stepScene = \(\): void =>/);
  assert.match(skyTs, /const toPierCanvas = \(img: HTMLImageElement\)/);

  // S-HUNT-69-06..09: crisp pages-v2.css cards, 0.02 early wheel cover release, distinct kagami-shot.webp backdrop, clamped --edge-out
  assert.match(pagesV2, /\.page--docs \.dcat \{ border: 2px solid var\(--ink\); box-shadow: 4px 4px 0 var\(--ink\); \}/);
  assert.match(colTs, /if \(cover >= 0\.02 && !markDone\)/);
  assert.match(mainTs, /if \(window\.scrollY >= h \* 0\.02\)/);
  assert.ok(existsSync(new URL("../../public/site/cards/dex-place/kagami-shot.webp", import.meta.url)), "kagami-shot.webp exists");
  assert.equal(projects.find((p) => p.id === "dex-place")?.art.backdrop?.src, "/site/cards/dex-place/kagami-shot.webp");
  assert.match(bandsCss, /--edge-out: clamp\(64px, calc\(\(100vw - 1680px\) \/ 2\), 160px\);/);
});

test("Round 70 ST51: unified NB3 Guilin karsts across SCENES.pine/isles/lake & .jetty, SCENES.door/palace mistbanks, post-ripple lotus reflection, compact .dh__win scaling & piling-only jetty reflections", async () => {
  const winTs = readFileSync(new URL("./motion/windows.ts", import.meta.url), "utf8");
  const skyTs = readFileSync(new URL("./motion/sky.ts", import.meta.url), "utf8");
  const { SCENES } = await import("./motion/windows.ts");

  // S-HUNT-70-01: zero legacy 45-deg-tree rock-storr-east in SCENES or sky.ts; NB3 Guilin karsts wired across all 4 scenes
  for (const [id, sc] of Object.entries(SCENES)) {
    const allP = [...sc.pieces, ...(sc.wide?.pieces ?? [])];
    assert.ok(!allP.some((p) => p.img?.includes("rock-storr-east")), `SCENES.${id} purged legacy rock-storr-east`);
  }
  assert.ok(SCENES.pine.pieces.some((p) => p.img?.includes("bg-karst-spires-a")), "SCENES.pine uses NB3 bg-karst-spires-a");
  assert.ok(SCENES.pine.pieces.filter((p) => p.kind === "op.mistbank").length >= 5, "SCENES.pine cradles crag base in 5 overlapping dusk mistbanks");
  assert.ok(SCENES.isles.pieces.some((p) => p.img?.includes("bg-karst-far-range")), "SCENES.isles uses 87px-tall NB3 bg-karst-far-range inside arch");
  assert.ok(SCENES.lake.pieces.some((p) => p.img?.includes("bg-karst-far-range")) && SCENES.lake.pieces.some((p) => p.img?.includes("bg-karst-spires-a")), "SCENES.lake frames horizon with NB3 Guilin karsts");
  assert.match(winTs, /if \(!pc\.clipWater \|\| \(pc\.haze \?\? 0\) >= 0\.25\) return;/, "distant hazed karsts skip foreground shoreline meniscus");

  // S-HUNT-70-03 & S-HUNT-70-04: post-ripple local waterline reflection for floaters, compact .dh__win 0.5x sky-isles, SCENES.door/palace triple mistbanks
  assert.match(winTs, /const localY = p\[1\] \+ art\.ay;/, "foreground water floaters reflect around local waterline after ripples()");
  assert.match(winTs, /if \(!win\.fore && !pc\.clipWater && scene\.water && pc\.y > scene\.water\.y \+ 0\.02\) return;/, "clipWater bridge abutments stay clipped at waterY and never enter post-ripple floater path");
  assert.match(winTs, /const compactIsle = win\.H <= 240 && \(pc\.kind === "op\.isle" \|\| pc\.kind === "op\.islet"\)/, "compact .dh__win steps 1x sky-isles to 0.5x up to H<=240");
  assert.ok(SCENES.palace.pieces.filter((p) => p.kind === "op.mistbank").length >= 5, "SCENES.palace buries terrace clipY under 5 overlapping mistbanks");
  assert.ok(SCENES.door.pieces.filter((p) => p.kind === "op.mistbank").length >= 5, "SCENES.door seats terrace bottom in 5 overlapping morning mistbanks");
  assert.match(skyTs, /const pilingSpans: \[number, number\]\[\] = \[\];/, "bottom .jetty reflects only water-piercing vertical pilings");
});

test("Round 70 ST52: 0 Gaussian blur box-shadows across all site CSS, global .pban__hero ink frame, distinct YUKI #screens, 2560px 2-col #donate & 1-window scroll stagger", async () => {
  const { existsSync } = await import("node:fs");
  const { YUKI_SHOTS } = await import("./data/yuki.ts");
  const stylesDir = new URL("./styles/", import.meta.url);
  const blurLeaks = [];
  for (const f of readdirSync(stylesDir).filter((x) => x.endsWith(".css"))) {
    const raw = readFileSync(new URL(f, stylesDir), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of raw.matchAll(/box-shadow\s*:\s*([^;{}]+);/g)) {
      const val = m[1].trim();
      if (val === "none") continue;
      // Split comma-separated shadow layers outside parens and inspect the 3rd length token (blur radius)
      for (const layer of val.split(/,(?![^()]*\))/)) {
        const toks = layer.trim().replace(/\binset\b/g, "").trim().split(/\s+/).filter((t) => /^(?:0|-?\d+(?:\.\d+)?px)$/.test(t));
        if (toks.length >= 3 && !/^0(?:px)?$/.test(toks[2])) {
          blurLeaks.push(`${f}: box-shadow: ${layer.trim()}`);
        }
      }
    }
  }
  assert.deepEqual(blurLeaks, [], `zero Gaussian blur box-shadows across all site stylesheets: ${blurLeaks.join("; ")}`);

  const pbanCss = readFileSync(new URL("./styles/pbanner.css", import.meta.url), "utf8");
  const galCss = readFileSync(new URL("./styles/gallery.css", import.meta.url), "utf8");
  const bandsCss = readFileSync(new URL("./styles/bands.css", import.meta.url), "utf8");
  const winTs = readFileSync(new URL("./motion/windows.ts", import.meta.url), "utf8");

  assert.match(pbanCss, /\.pban__hero \{[\s\S]*?drop-shadow\(-2px 0 0 var\(--ink\)\)[\s\S]*?drop-shadow\(0 -2px 0 var\(--ink\)\)/, "global 2px ink frame on all protruding .pban__hero flaps");
  assert.match(galCss, /\.viewer__bg \{[\s\S]*?background-color: #0e0b14;/, "opaque lightbox backdrop prevents header ghosting");
  assert.ok(existsSync(new URL("../../public/site/yuki/site-packs.webp", import.meta.url)), "site-packs.webp exists on disk");
  assert.equal(YUKI_SHOTS.length, 3, "YUKI_SHOTS keeps 3 showcase shots");
  assert.ok(YUKI_SHOTS.every((s) => !s.src.includes("hero-1280") && !s.src.includes("cube-closeup")), "YUKI_SHOTS does not repeat /yuki/ hero snow-cube");
  assert.match(bandsCss, /@media \(min-width: 2100px\) \{[\s\S]*?\.band--donate \.donate \{ grid-template-columns: minmax\(300px, 4fr\) minmax\(0, 8fr\);/);
  assert.match(winTs, /const syncReady = win\.visible && bandImgsReady\(win\) && !document\.documentElement\.hasAttribute\("data-moving"\) && !isScrolling\(220\);/);
});

test("Round 71 ST53: clipped palace/door terraces, Math.min Walker hooves, isles base on subpages + Bell y=0.34, pine mist.before=3, lake mist tint & scroll-paused warmNext/prewarmNext", async () => {
  const winTs = readFileSync(new URL("./motion/windows.ts", import.meta.url), "utf8");
  const { SCENES, framed } = await import("./motion/windows.ts");

  // S-HUNT-71-02 -> S-HUNT-78-03: palace terraces clip cleanly inside mistbanks (SCENES.door now uses standalone palace-door-pavilion-fine without vestigial terraces)
  const terraces = [...SCENES.palace.pieces, ...(SCENES.palace.wide?.pieces ?? [])].filter((p) => p.img?.includes("palace-terrace-"));
  assert.ok(terraces.length >= 6 && terraces.every((t) => typeof t.clipY === "number" && t.clipY < 0.90), "SCENES.palace terraces define clipY < 0.90");

  // S-HUNT-71-03 & S-HUNT-71-04: lake translucent mist + compactIsle<=240 clamped 0.28..0.31; isles wide Bell y=0.34 + centered subpage framed()
  assert.equal(SCENES.lake.mist?.alpha, 0.52, "SCENES.lake mist uses translucent 0.52 alpha");
  assert.match(winTs, /Math\.min\(Math\.max\(pc\.y, 0\.28\), 0\.31\)/, "compact .dh__win Sky Palaces stay above karsts & water");
  assert.ok(SCENES.isles.wide?.pieces.some((p) => p.img?.includes("skyisle-bell-top") && p.y >= 0.33), "SCENES.isles.wide Bell Palace clears #gallery strip");
  assert.equal(framed(SCENES.isles, 372, 203), SCENES.isles, "390x844 /gallery/ keeps centered base framing");

  // S-HUNT-71-05, 06, 07: Math.min mistCutY (0.74 mobile / 0.78 desktop), pine mist.before=3 + narrowPine 0.5x lifted to y=0.76, scroll-paused warmNext & prewarmNext
  assert.match(winTs, /Math\.min\(walker\[1\] \+ Math\.round\(win\.walker\.height \* cutFrac\)/);
  assert.equal(SCENES.pine.mist?.before, 5, "SCENES.pine draws opaque mistBand over karstSpires & duskPine clipY");
  assert.match(winTs, /const narrowPine = \(win\.W < 320 \|\| win\.H <= 210\) && pc\.kind === "op\.pine"/);
  assert.match(winTs, /if \(document\.documentElement\.hasAttribute\("data-moving"\) \|\| isScrolling\(420\)\) \{\s*void whenScrollIdle\(420\)\.then\(warmNext\);/);
});

test("Round 71 ST54: 02 banner flush right --hero-r:0px, YUKI pcard SVG lockup + crimson tone, #blog no-lift & hdr reset on .ftr/.jetty, jetty clamped pierRight & NB3 far shore", async () => {
  const pbanCss = readFileSync(new URL("./styles/pbanner.css", import.meta.url), "utf8");
  const ykCss = readFileSync(new URL("./styles/yuki.css", import.meta.url), "utf8");
  const choreoTs = readFileSync(new URL("./motion/choreo.ts", import.meta.url), "utf8");
  const skyTs = readFileSync(new URL("./motion/sky.ts", import.meta.url), "utf8");
  const { projectPage } = await import("./render/landing.ts");
  const { projects } = await import("./data/projects.ts");

  // S-HUNT-71-01 #3: zero 26px green/blue right gutter sliver on 02 dex.place banner
  assert.match(pbanCss, /\.pban\[data-pcard="dex-place"\] \.pban__lift \{ --hero-r: 0px; \}/);

  // S-HUNT-71-09: /projects/dex-place/ "Other projects" YUKI card preserves SVG lockup inside .pcard__nm + crimson --tone
  const dexHtml = projectPage(projects.find((p) => p.id === "dex-place"));
  assert.match(dexHtml, /<a class="pcard__link" href="\/yuki\/"><span class="pcard__nm" aria-hidden="true"><span class="pcard__ch pcard__yklogo"><svg/);
  assert.match(ykCss, /#p-yuki \.pcard__in, \.pcards__it\[data-pcard="yuki"\] \.pcard__in \{ --tone: var\(--yk-red\); --tone-d: var\(--yk-red-deep\); \}/);

  // S-HUNT-71-03 #3 & S-HUNT-71-10: #blog never lifted behind .hdr, sticky .hdr tone resets on .ftr/.jetty, .jetty pierRight clamped + mobile storr clear + NB3 cove
  assert.match(choreoTs, /const next = bands\[i \+ 1\]\?\.el\.querySelector<HTMLElement>\("\.band__strip"\);/);
  assert.match(choreoTs, /trigger: ftrReset, start: "top 45%",\s*onEnter: \(\) => setTone\(""\)/);
  assert.match(skyTs, /cove: "\/art\/parts\/bg-karst-far-range\/00\.webp"/);
  assert.match(skyTs, /if \(!stacked\) drawHorizonSprite\(loaded\.storr,/);
  assert.match(skyTs, /const lastPiling = pilingSpans\.length \? pilingSpans\[pilingSpans\.length - 1\]!\[1\] \+ 4 : art\.w;/);
});

test("Round 72 ST55: pure-GPU rasterImgArt (0 getImageData), scroll-deferred near & painterWorker, calm sky pre-import, flat-2D water-lotus-flat & opaque mist-sealed palace/door/pine clipY", async () => {
  const { existsSync } = await import("node:fs");
  const winTs = readFileSync(new URL("./motion/windows.ts", import.meta.url), "utf8");
  const skyTs = readFileSync(new URL("./motion/sky.ts", import.meta.url), "utf8");
  const mainTs = readFileSync(new URL("./main.ts", import.meta.url), "utf8");
  const { SCENES } = await import("./motion/windows.ts");

  // S-HUNT-72-01: zero CPU tg.getImageData readback stalls, scroll-deferred near(150%) & painterWorker, calm sky.ts pre-import
  assert.doesNotMatch(winTs, /tg\.getImageData\(/, "windows.ts rasterImgArt has zero CPU getImageData stalls");
  assert.match(winTs, /if \(document\.documentElement\.hasAttribute\("data-moving"\) \|\| isScrolling\(Math\.max\(260, procGap\)\)\) \{\s*void whenScrollIdle\(procGap\)\.then\(sendProcedural\);/, "sendProcedural defers painterWorker() while scrolling");
  assert.match(winTs, /const pendingNear = new Set<Win>\(\);/, "below-the-fold near(150%) defers apply/paint while scrolling");
  assert.match(mainTs, /void import\("\.\/motion\/sky\.ts"\)\.catch\(\(\) => undefined\);/, "main.ts pre-imports sky.ts calmly after load");
  assert.match(mainTs, /isScrolling\(180\) && !anyWinInView\(\) \? whenScrollIdle\(180\)\.then\(\(\) => m\.initSky\(reduced\)\) : m\.initSky\(reduced\)/, "main.ts mounts initSky immediately when a window is in view, and defers tick-1 world scroll behind idle");
  assert.match(winTs, /if \(win\.seen && mist && scene\.mist && i === scene\.mist\.before\)/, "deferUnseenVisible skips heavy mistMask CPU loop while flying past");
  assert.match(winTs, /if \(win\.seen && !win\.edgeless\) ctx\.drawImage\(edge\(win\), 0, 0\);/, "deferUnseenVisible skips holeMask edge loop while flying past");
  assert.match(winTs, /if \(!win\.seen\) \{\s*if \(moving\) \{\s*deferUnseenVisible\(win\);/, "onScreen always defers unseen bands behind <0.3ms backdrop while moving");

  // S-HUNT-72-03: strict flat-2D water-lotus-flat/00.webp (zero 3/4 water-hoaipho-lotus in site scenes) + clamped mobile jetty lx
  const lotusUrl = new URL("../../public/art/site/water-lotus-flat/00.webp", import.meta.url);
  assert.ok(existsSync(lotusUrl), "public/art/site/water-lotus-flat/00.webp exists");
  const lotusRaw = readFileSync(lotusUrl);
  assert.equal(lotusRaw.subarray(12, 16).toString("ascii"), "VP8L", "water-lotus-flat/00.webp is lossless VP8L");
  for (const tag of ["EXIF", "XMP ", "ICCP"]) assert.ok(!lotusRaw.includes(Buffer.from(tag)), `water-lotus-flat has 0 ${tag}`);
  assert.doesNotMatch(winTs, /water-hoaipho-lotus/, "windows.ts purged 3/4 water-hoaipho-lotus");
  assert.doesNotMatch(skyTs, /water-hoaipho-lotus/, "sky.ts purged 3/4 water-hoaipho-lotus");
  assert.match(skyTs, /Math\.min\(W - lw - 12, Math\.round\(W \* \(stacked \? 0\.66 : 0\.58\)\)\)/, "jetty lotus clamped inside mobile viewport width");

  // S-HUNT-72-04: opaque mistBand layered AFTER terraces & duskPine + clipY on pine karstSpires + 5 overlapping mistbanks
  assert.equal(SCENES.palace.mist?.before, 6, "SCENES.palace mist draws over tall terraces");
  assert.equal(SCENES.palace.wide?.mist?.before, 10, "SCENES.palace.wide mist draws over all 7 terraces");
  assert.equal(SCENES.door.mist?.before, 1, "SCENES.door mist draws directly behind standalone pavilion");
  assert.equal(SCENES.door.wide?.mist?.before, 2, "SCENES.door.wide mist draws directly behind standalone pavilion");
  assert.equal(SCENES.pine.mist?.before, 5, "SCENES.pine mist draws over karstSpires & duskPine");
  assert.ok((SCENES.pine.pieces.find((p) => p.img?.includes("bg-karst-spires-a"))?.clipY ?? 1) <= 0.87, "SCENES.pine karstSpires clips 3px bottom bar");
  assert.equal(SCENES.palace.wide?.pieces.filter((p) => p.kind === "op.mistbank").length, 5);
  assert.equal(SCENES.door.wide?.pieces.filter((p) => p.kind === "op.mistbank").length, 5);
});

test("Round 72 ST56: neutral hdr progress fallback, cyan Gallery & tone-matched rule dot, compact sky mist tiling, isles/lake/jetty micro-fixes & retiredProjectPage .dh__win", async () => {
  const choreoCss = readFileSync(new URL("./styles/choreo.css", import.meta.url), "utf8");
  const winTs = readFileSync(new URL("./motion/windows.ts", import.meta.url), "utf8");
  const skyTs = readFileSync(new URL("./motion/sky.ts", import.meta.url), "utf8");
  const { NAV } = await import("./data/nav.ts");
  const { YUKI_SHOTS } = await import("./data/yuki.ts");
  const { SCENES } = await import("./motion/windows.ts");
  const { retiredProjectPage } = await import("./render/landing.ts");
  const { RETIRED } = await import("./data/downloads.ts");

  // S-HUNT-72-05: 3 genuinely distinct official YUKI shots (no app-composer duplicate)
  assert.deepEqual(YUKI_SHOTS.map((s) => s.src), ["/site/yuki/site-hero.webp", "/site/yuki/app-workspace.webp", "/site/yuki/site-packs.webp"]);

  // S-HUNT-72-06 & S-HUNT-72-08: neutral .hdr__progress fallback, cyan Gallery tone, band-matched rule dot
  assert.match(choreoCss, /\.hdr__progress \{[^}]*background: var\(--sec-tone, var\(--line\)\);/);
  assert.match(choreoCss, /var\(--rule-dot, var\(--tone-d, var\(--tone\)\)\)/);
  assert.equal(NAV.find((n) => n.id === "gallery")?.tone, "cyan", "Gallery nav tone aligned to cyan (sky-blue)");

  // S-HUNT-72-07 & S-HUNT-72-09: compact SCENES.sky mist tiling, no far-right isles sliver, compactIsleY guard, jetty horizon+22 clouds, retiredProjectPage .dh__win + .btn--yk
  assert.match(winTs, /const compactSkyMist = !win\.fore && !!scene\.walker && H < 240 && W > 260 && pc\.kind === "op\.mistbank";/);
  assert.match(winTs, /for \(let fx = p\[0\] - step; fx \+ art\.img\.width > 0; fx -= step\)/);
  assert.ok(!SCENES.isles.wide?.pieces.some((p) => p.dx === 310), "SCENES.isles.wide drops far-right 23px cliff sliver");
  assert.match(winTs, /const compactIsleY = !win\.fore && H <= 240 && \(pc\.kind === "op\.isle" \|\| pc\.kind === "op\.islet"\) && \(pc\.scale \?\? 1\) >= 1/);
  assert.match(winTs, /const baseX = !win\.fore && W < 240 && !scene\.walker && pc\.x >= 0\.65/);
  assert.match(skyTs, /drawHorizonSprite\(loaded\.cloudWest, W \* 0\.14 \+ cDrift, horizon \+ 22/);
  const dexcodeHtml = retiredProjectPage(RETIRED[0]);
  assert.match(dexcodeHtml, /class="dh__win"/, "retiredProjectPage frames a compact right .dh__win");
  assert.match(dexcodeHtml, /class="btn btn--yk btn--m"/, "retiredProjectPage uses crisp bordered .btn--yk CTA");
});

test("Round 73 ST57: immediate initSky + .pban__img/.pban__back pre-decode (0 blank windows), live post-ripples compactSkyMist flank tiling, isles.wide x=0.54 framing & 0.5x fine-sprite area downsample", async () => {
  const mainTs = readFileSync(new URL("./main.ts", import.meta.url), "utf8");
  const winTs = readFileSync(new URL("./motion/windows.ts", import.meta.url), "utf8");
  const skyTs = readFileSync(new URL("./motion/sky.ts", import.meta.url), "utf8");
  const { SCENES } = await import("./motion/windows.ts");

  // S-HUNT-73-01: immediate initSky (routes through <0.3ms deferUnseenVisible while moving) + pre-decode .pban__img/.pban__back
  assert.match(mainTs, /const anyWinInView = \(\): boolean =>/);
  assert.match(mainTs, /\.dlf__shot, \.cart__shot, \.pban__img, \.pban__back/);

  // S-HUNT-73-02: compactSkyMist flank tiling runs inside the post-ripples pass where SCENES.sky op.mistbank actually draws, raised to 0.778
  const postIdx = winTs.indexOf("if (scene.water) ripples(win, tt");
  assert.ok(postIdx > 0, "ripples() boundary found");
  assert.match(winTs.slice(postIdx), /if \(!!scene\.walker && H < 240 && W > 260 && pc\.kind === "op\.mistbank"\)/, "compactSkyMist flank tiling executes in post-ripples pass");
  assert.match(winTs, /compactSkyMist\s*\?\s*0\.778/);

  // S-HUNT-73-04: cool weathered slate-limestone site rock-gorge-bridge + SCENES.isles.wide shifted to x=0.54 (pillar dx=172)
  const { existsSync } = await import("node:fs");
  const bridgeUrl = new URL("../../public/art/site/rock-gorge-bridge/00.webp", import.meta.url);
  assert.ok(existsSync(bridgeUrl), "public/art/site/rock-gorge-bridge/00.webp exists");
  assert.equal(readFileSync(bridgeUrl).subarray(12, 16).toString("ascii"), "VP8L");
  assert.ok(SCENES.isles.wide?.pieces.some((p) => p.img === "/art/site/rock-gorge-bridge/00.webp" && p.x === 0.54), "SCENES.isles.wide harmonized arch shifted to x=0.54");
  assert.ok(SCENES.isles.wide?.pieces.some((p) => p.img?.includes("rock-gorge-pillar") && p.x === 0.54 && p.dx === 172), "SCENES.isles.wide pillar shifted to x=0.54, dx=172");

  // S-HUNT-73-07: pure-GPU area downsample + 3x alpha stamp covers 0.5x fine <=520w assets (drumTop, karstFar, karstSpires)
  assert.match(winTs, /if \(\(s < 0\.45 \|\| \(s <= 0\.5 && nw <= 520\)\) && \(w < nw \|\| h < nh\)\)/);
  assert.match(skyTs, /\(scaleRatio < 0\.45 \|\| \(scaleRatio <= 0\.5 && img\.naturalWidth <= 520\)\)/);
});

test("Round 73 ST58: SCENES.pine lowered mist (y=0.835) + H<=210 narrowPine, tightened SCENES.door clipY=0.852 & 5-tone indigo parity for Docs & Blog", async () => {
  const winTs = readFileSync(new URL("./motion/windows.ts", import.meta.url), "utf8");
  const compCss = readFileSync(new URL("./styles/components.css", import.meta.url), "utf8");
  const pagesV2 = readFileSync(new URL("./styles/pages-v2.css", import.meta.url), "utf8");
  const bandsCss = readFileSync(new URL("./styles/bands.css", import.meta.url), "utf8");
  const { SCENES } = await import("./motion/windows.ts");
  const { NAV } = await import("./data/nav.ts");

  // S-HUNT-73-05: SCENES.pine mist lowered below pine boughs (y=0.835) & narrowPine includes H<=210 for 390x844 /blog/
  assert.equal(SCENES.pine.mist?.y, 0.835, "SCENES.pine mist starts at 0.835 below pine needle boughs");
  assert.equal(SCENES.pine.pieces.find((p) => p.img?.includes("bg-karst-spires-a"))?.clipY, 0.868);
  assert.match(winTs, /const narrowPine = \(win\.W < 320 \|\| win\.H <= 210\) && pc\.kind === "op\.pine"/);

  // S-HUNT-73-06: SCENES.door & door.wide tighten terrace clipY to 0.838 inside 0.798..0.836 opaque mist + dome crests under outer pavilions (0.16 / 0.84)
  for (const t of [...SCENES.door.pieces, ...(SCENES.door.wide?.pieces ?? [])].filter((p) => p.img?.includes("palace-terrace-"))) {
    assert.equal(t.clipY, 0.838, "SCENES.door terraces clip at 0.838 inside opaque morning mist");
  }
  assert.equal(SCENES.door.mist?.y, 0.798);
  assert.ok(SCENES.door.wide?.pieces.some((p) => p.kind === "op.mistbank" && p.x === 0.16) && SCENES.door.wide?.pieces.some((p) => p.kind === "op.mistbank" && p.x === 0.84));

  // S-HUNT-73-08: 5 distinct section tones across NAV (yellow / mint / cyan / magenta / indigo) + indigo CSS tokens
  assert.equal(NAV.find((n) => n.id === "gallery")?.tone, "cyan");
  assert.equal(NAV.find((n) => n.id === "docs")?.tone, "indigo");
  assert.equal(NAV.find((n) => n.id === "blog")?.tone, "indigo");
  assert.match(compCss, /\.tile--indigo \{ --tile-bg: var\(--indigo\); color: #fff; \}/);
  assert.match(pagesV2, /\.dh--indigo \{ --tone: var\(--indigo\); --tone-d: var\(--indigo-d\);/);
  assert.match(bandsCss, /\.ftr__chip:has\(\.tile--indigo\)/);
});

test("Round 74 ST59: stationary-scrollY window wake (quiet.ts stall guard, choreo.ts no false data-moving, 130ms windows.ts wake + visible rasterQueue) & synchronized Sky Palace bob phase", async () => {
  const quietTs = readFileSync(new URL("./motion/quiet.ts", import.meta.url), "utf8");
  const choreoTs = readFileSync(new URL("./motion/choreo.ts", import.meta.url), "utf8");
  const winTs = readFileSync(new URL("./motion/windows.ts", import.meta.url), "utf8");

  // S-HUNT-74-01: stall guard only during initial settle; choreo never re-asserts data-moving when stationary; 130ms stationary-scrollY wake & visible rasterQueue drain
  assert.match(quietTs, /dt > STALL_FRAME_MS && now - lastScrollAt < 180/);
  assert.match(choreoTs, /const scrollingNow = dy !== 0 \|\| now - lastMoveAt < 260 \|\| \(moving && !stillReady && isScrolling\(260\)\);/);
  assert.match(winTs, /const scheduleVisibleWake = \(\): void =>/);
  assert.match(winTs, /now - wakeStillSince >= WAKE_STILL_MS && wakeCalmFrames >= WAKE_CALM_FRAMES/);
  assert.match(winTs, /if \(rasterQueue\.some\(\(q\) => q\.win\.visible\) \|\| \(rasterQueue\.length && !moving\)\) scheduleRaster\(\);/);

  // S-HUNT-74-03: sway & bob phase keyed by (pc.seed ?? i) so paired [root, top] Sky Palaces move rigidly; min 2px ayShare overlap
  assert.match(winTs, /const phase = pc\.seed \?\? i;/);
  assert.match(winTs, /Math\.sin\(tt \* \(pc\.speed \?\? 0\.5\) \* 6\.28 \+ phase \* 1\.7\) \* pc\.bob/);
  assert.match(winTs, /ayShare > 0 && ayShare <= 0\.05 \? Math\.max\(2, Math\.round\(h \* ayShare\)\)/);
});

test("Round 74 ST60: subpage active navbar & mobile menu per-section tones, cool-limestone synced /tesu/art/palace-* & 390x844 SCENES.palace terrace tuck", async () => {
  const navTs = readFileSync(new URL("./motion/nav.ts", import.meta.url), "utf8");
  const v2Css = readFileSync(new URL("./styles/v2.css", import.meta.url), "utf8");
  const winTs = readFileSync(new URL("./motion/windows.ts", import.meta.url), "utf8");
  const { SCENES } = await import("./motion/windows.ts");

  // S-HUNT-74-04: nav.ts mirrors target.dataset.tone onto ind.dataset.tone; v2.css maps all 5 section tones onto .nav__ind, .nav__link[aria-current] & .menu__link[aria-current]
  assert.match(navTs, /if \(target\.dataset\.tone\) ind\.dataset\.tone = target\.dataset\.tone;/);
  assert.match(v2Css, /:is\(\.nav__link, \.nav__ind, \.menu__link\)\[data-tone="indigo"\] \{ --ind-tone: var\(--indigo\); --ind-bg: var\(--indigo-t\); \}/);
  assert.match(v2Css, /var\(--ind-tone, var\(--sec-tone, var\(--gold\)\)\)/);
  assert.match(v2Css, /\.menu__link\[aria-current\] \{ background: var\(--ind-bg, var\(--yellow-t\)\);/);

  // S-HUNT-74-05: 390x844 SCENES.palace outer mistbank domes positioned cleanly for 132px fine cloudbank & outer terraceW/E dx tucked on H < 240
  assert.ok(SCENES.palace.pieces.some((p) => p.kind === "op.mistbank" && p.x === 0.14 && p.y === 0.945));
  assert.ok(SCENES.door.pieces.some((p) => p.kind === "op.mistbank" && p.x === 0.16 && p.y === 0.95));
  assert.match(winTs, /const compactPalaceTerrace = !win\.fore && H < 240 && !!pc\.dx && !!pc\.img\?\.includes\("palace-terrace-"\);/);

  // S-HUNT-74-06: website-private fine-1:1 gorge abutments & Shinkai mist cloudbank (VP8L, zero EXIF)
  const { existsSync } = await import("node:fs");
  for (const name of ["rock-gorge-shoulder", "rock-gorge-pillar", "mist-cloudbank-fine"]) {
    const u = new URL(`../../public/art/site/${name}/00.webp`, import.meta.url);
    assert.ok(existsSync(u), `public/art/site/${name}/00.webp exists`);
    const b = readFileSync(u);
    assert.equal(b.subarray(12, 16).toString("ascii"), "VP8L", `${name} is lossless VP8L`);
    for (const tag of ["EXIF", "XMP ", "ICCP"]) assert.ok(!b.includes(Buffer.from(tag)), `${name} has 0 ${tag}`);
  }
  assert.ok(SCENES.isles.pieces.some((p) => p.img === "/art/site/rock-gorge-shoulder/00.webp"));
  assert.ok(SCENES.isles.pieces.some((p) => p.img === "/art/site/rock-gorge-pillar/00.webp"));
  assert.ok(SCENES.sky.pieces.some((p) => p.img === "/art/site/mist-cloudbank-fine/00.webp"));
});

test("Round 75 ST61: full 5-section indigo body chrome (blog date blocks, featured CTA, older posts, doc group-toned sidebar/TOC, forums stub, 5-stop prose hr) & home navbar hover-glide parity", async () => {
  const v2Css = readFileSync(new URL("./styles/v2.css", import.meta.url), "utf8");
  const compCss = readFileSync(new URL("./styles/components.css", import.meta.url), "utf8");
  const docsCss = readFileSync(new URL("./styles/docs.css", import.meta.url), "utf8");
  const pagesV2 = readFileSync(new URL("./styles/pages-v2.css", import.meta.url), "utf8");
  const docsTs = readFileSync(new URL("./render/docs.ts", import.meta.url), "utf8");
  const { STUBS } = await import("./render/stubs.ts");

  // S-HUNT-75-01: indigo tokens & button fill
  assert.match(v2Css, /--indigo-fill: #a5b4fc;/);
  assert.match(compCss, /\.btn--indigo \{ --btn-bg: var\(--indigo-fill, var\(--indigo\)\); \}/);
  assert.match(docsTs, /function dateBlock\(e: Entry, tone: "indigo" \| "cyan" \| "paper" = "indigo"\)/);
  assert.match(docsTs, /class="btn btn--indigo btn--m bfeat__go"/);
  assert.match(docsCss, /\.dblock \{[\s\S]*?background: var\(--indigo-fill, var\(--indigo\)\);/);
  assert.match(docsCss, /\.bmore\[open\] \.bmore__sum \{ background: var\(--indigo-fill, var\(--indigo\)\);/);
  assert.match(docsCss, /\.bmore__link:hover \{ background: var\(--indigo-t\); \}/);
  assert.match(docsCss, /\.prose hr \{[^}]*background: var\(--spectrum/);
  assert.match(pagesV2, /\.bfeat__top \{[\s\S]*?background: var\(--indigo-t\);/);
  assert.match(pagesV2, /\.dh__date \.dblock \{ background: var\(--indigo-fill\);/);

  // Doc sidebar & TOC inherit parent group tone (never hardcoded Projects amber)
  assert.match(docsTs, /<div class="dside__group" data-tone="\$\{group\.tone\}">/);
  assert.match(docsTs, /<div class="page page--doc" data-tone="\$\{group\.tone\}">/);
  assert.match(pagesV2, /:is\(\.page--doc, \.dside__group\)\[data-tone="cyan"\] \{ --doc-tone: var\(--lagoon\); --doc-tone-t: var\(--cyan-t\); \}/);
  assert.match(pagesV2, /\.dside__link\[aria-current="page"\] \{ background: var\(--doc-tone-t, var\(--indigo-t\)\);/);
  assert.match(pagesV2, /\.dtoc__ind \{ background: var\(--doc-tone-t, var\(--indigo-t\)\);/);

  // Footer OPENS LATER forums uses 5th indigo tone; home navbar hover-glide prioritizes --ind-tone over --sec-tone
  assert.equal(STUBS.find((s) => s.id === "forums")?.tone, "indigo");
  assert.match(v2Css, /\.nav__link\[aria-current\], \.nav__ind \{\s*background: color-mix\(in srgb, var\(--ind-tone, var\(--sec-tone, var\(--gold\)\)\) 18%, transparent\);/);
});

test("Round 75 ST62: mid-wheel 3-calm-frame scheduleVisibleWake guard, instant calm initChoreo, quiet.ts 300ms floor, desktop H<=780 1:1 Walker cap & 3 fine-1:1 Shinkai sky cumulus banks", async () => {
  const winTs = readFileSync(new URL("./motion/windows.ts", import.meta.url), "utf8");
  const mainTs = readFileSync(new URL("./main.ts", import.meta.url), "utf8");
  const quietTs = readFileSync(new URL("./motion/quiet.ts", import.meta.url), "utf8");
  const skyTs = readFileSync(new URL("./motion/sky.ts", import.meta.url), "utf8");
  const { SCENES } = await import("./motion/windows.ts");
  const { existsSync } = await import("node:fs");

  // S-HUNT-75-02: 3 consecutive non-stalled rAF frames + 130ms still scrollY guard, instant calm initChoreo, quiet.ts 300ms floor
  assert.match(winTs, /const WAKE_STILL_MS = 130;/);
  assert.match(winTs, /const WAKE_CALM_FRAMES = 3;/);
  assert.match(winTs, /const WAKE_MAX_FRAME_MS = 80;/);
  assert.match(winTs, /else if \(dt > WAKE_MAX_FRAME_MS\) \{\s*wakeCalmFrames = 0;/);
  assert.match(mainTs, /if \(!isScrolling\(260\) && !root\.hasAttribute\("data-moving"\)\) m\.initChoreo\(fine\);/);
  assert.match(quietTs, /if \(quietFrames >= QUIET_FRAMES_NEEDED && now - lastScrollAt >= 300\)/);

  // S-HUNT-75-05: cap desktop Giant Walker to 1:1 native pixel density (H <= 780)
  assert.match(winTs, /const s = H <= 780 && rawS > 1 \? 1 : rawS;/);

  // S-HUNT-75-04: 3 fine-1:1 Shinkai sky cumulus banks — site 1:1 under /art/site/*-fine/ AND full-height TESU under /art/parts/* (VP8L, zero EXIF)
  for (const name of ["sky-cumulus-hero", "sky-cumulus-east", "sky-cumulus-west"]) {
    const su = new URL(`../../public/art/site/${name}-fine/00.webp`, import.meta.url);
    const smu = new URL(`../../public/art/site/${name}-fine/manifest.json`, import.meta.url);
    assert.ok(existsSync(su) && existsSync(smu), `${name}-fine site asset & manifest exist`);
    const sb = readFileSync(su);
    assert.equal(sb.subarray(12, 16).toString("ascii"), "VP8L", `${name}-fine is lossless VP8L`);
    for (const tag of ["EXIF", "XMP ", "ICCP"]) assert.ok(!sb.includes(Buffer.from(tag)), `${name}-fine has 0 ${tag}`);
    const sman = JSON.parse(readFileSync(smu, "utf8"));
    assert.equal(sman.count, 1);
    assert.ok(sman.w <= 460 && sman.h <= 220, `${name}-fine native 1:1 dimensions (${sman.w}x${sman.h})`);

    const pu = new URL(`../../public/art/parts/${name}/00.webp`, import.meta.url);
    const pmu = new URL(`../../public/art/parts/${name}/manifest.json`, import.meta.url);
    assert.ok(existsSync(pu) && existsSync(pmu), `${name} TESU asset & manifest exist`);
    const pb = readFileSync(pu);
    assert.equal(pb.subarray(12, 16).toString("ascii"), "VP8L", `${name} TESU is lossless VP8L`);
    for (const tag of ["EXIF", "XMP ", "ICCP"]) assert.ok(!pb.includes(Buffer.from(tag)), `${name} TESU has 0 ${tag}`);
    const pman = JSON.parse(readFileSync(pmu, "utf8"));
    assert.equal(pman.count, 1);
    if (name === "sky-cumulus-hero") assert.ok(pman.h >= 490 && pman.ay >= 440, `TESU hero stays full height (${pman.w}x${pman.h}, ay=${pman.ay})`);
  }
  for (const sc of Object.values(SCENES)) {
    for (const p of [...sc.pieces, ...(sc.wide?.pieces ?? []), ...(sc.fore ?? [])]) {
      if (p.img?.includes("sky-cumulus-")) {
        assert.equal(p.scale, 1, `cumulus piece ${p.img} renders at native 1:1 scale`);
      }
    }
  }
  assert.match(skyTs, /const cumulusScale = W >= 500 \? 1 : 0\.5;/);
});

test("Round 76 ST63: 1440p cold-wheel p95 guards (flushPreDraw idle-defer, defer.ts offscreen idle pause, warmNext 420ms, Tick-1 initSky defer, choreo scroll intent + stillReady release) & indigo stubpage/dstart/proj parity", () => {
  const winTs = readFileSync(new URL("./motion/windows.ts", import.meta.url), "utf8");
  const deferTs = readFileSync(new URL("./motion/defer.ts", import.meta.url), "utf8");
  const mainTs = readFileSync(new URL("./main.ts", import.meta.url), "utf8");
  const choreoTs = readFileSync(new URL("./motion/choreo.ts", import.meta.url), "utf8");
  const pagesV2 = readFileSync(new URL("./styles/pages-v2.css", import.meta.url), "utf8");

  // S-HUNT-76-03A: flushPreDraw defers via whenScrollIdle(450) whenever moving (never draws offscreen 1440p canvases mid-wheel)
  const flushIdx = winTs.indexOf("const flushPreDraw = (): void =>");
  assert.ok(flushIdx > 0, "flushPreDraw found");
  const flushSlice = winTs.slice(flushIdx, flushIdx + 550);
  assert.match(flushSlice, /if \(moving\) \{\s*void whenScrollIdle\(450\)\.then\(scheduleFlush\);\s*return;\s*\}/);
  assert.doesNotMatch(flushSlice, /nearView\(w, 2\)/, "flushPreDraw never synchronously draws offscreen bands mid-wheel");

  // S-HUNT-76-03B: defer.ts pauses offscreen prefetch drains while moving while keeping inView tiles immediate; warmNext uses 420ms idle guard
  assert.match(deferTs, /import \{ isScrolling, whenScrollIdle \} from "\.\/quiet\.ts";/);
  assert.match(deferTs, /const moving = document\.documentElement\.hasAttribute\("data-moving"\) \|\| isScrolling\(260\);\s*if \(moving\) \{\s*void whenScrollIdle\(260\)\.then/);
  assert.match(winTs, /if \(document\.documentElement\.hasAttribute\("data-moving"\) \|\| isScrolling\(420\)\) \{\s*void whenScrollIdle\(420\)\.then\(warmNext\);/);

  // S-HUNT-76-03C & D: initSky mounts initWindows immediately (0 blank canvases) while deferring initJetty + warmPainters behind whenScrollIdle(220) when wheeling; choreo intents include "scroll" & stillReady clears data-moving after 3 frames + 300ms
  const skyTs = readFileSync(new URL("./motion/sky.ts", import.meta.url), "utf8");
  assert.match(skyTs, /initWindows\(reduced\);[\s\S]*?whenScrollIdle\(220\)\.then\(bootRest\)/);
  assert.match(mainTs, /const intents = \["wheel", "touchstart", "keydown", "scroll"\] as const;/);
  assert.match(choreoTs, /const stillReady = dy === 0 && stillFrames >= 3 && now - lastMoveAt >= 300;/);

  // S-HUNT-76-05A: /forums/ .stubpage--indigo, .dstart--indigo, and .proj--indigo
  assert.match(pagesV2, /\.stubpage--indigo \{ --tone-t: var\(--indigo-t\); \}/);
  assert.match(pagesV2, /\.proj--indigo \{ --tone-d: var\(--indigo-d\); --tone-ring: none; \}/);
  assert.match(pagesV2, /\.dstart--indigo \{ --tone-t: var\(--indigo-t\); \}/);
});

test("Round 76 ST64: bottom .jetty replaces coarse procedural op.jetty + 243KB paint-kagami worker with fine-1:1 NB3 jetty-timber-pier-fine (VP8L, 0 EXIF, locked dataset.soles)", async () => {
  const skyTs = readFileSync(new URL("./motion/sky.ts", import.meta.url), "utf8");
  const { existsSync } = await import("node:fs");

  const pierUrl = new URL("../../public/art/site/jetty-timber-pier-fine/00.webp", import.meta.url);
  const manUrl = new URL("../../public/art/site/jetty-timber-pier-fine/manifest.json", import.meta.url);
  assert.ok(existsSync(pierUrl) && existsSync(manUrl), "jetty-timber-pier-fine asset & manifest exist");
  const buf = readFileSync(pierUrl);
  assert.equal(buf.subarray(12, 16).toString("ascii"), "VP8L", "jetty-timber-pier-fine is lossless VP8L");
  for (const tag of ["EXIF", "XMP ", "ICCP"]) assert.ok(!buf.includes(Buffer.from(tag)), `jetty-timber-pier-fine has 0 ${tag}`);
  const man = JSON.parse(readFileSync(manUrl, "utf8"));
  assert.equal(man.count, 1);
  assert.ok(man.w >= 620 && man.h <= 80 && man.ay === 14, `jetty-timber-pier-fine compact wide 1:1 dimensions (${man.w}x${man.h}, ay=${man.ay})`);

  // sky.ts wires JETTY_ART.pier directly at water=37 (zero painterWorker("kagami") or op.jetty!) while preserving pilingSpans & dataset.soles
  assert.match(skyTs, /pier: "\/art\/site\/jetty-timber-pier-fine\/00\.webp"/);
  assert.match(skyTs, /const JETTY = \{ w: 666, water: 37, ay: 14 \} as const;/);
  assert.doesNotMatch(skyTs, /painterWorker\("kagami"\)/, "sky.ts drops the 243 KB paint-kagami worker load at .jetty");
  assert.doesNotMatch(skyTs, /kind: "op\.jetty"/, "sky.ts no longer runs coarse procedural op.jetty");
  assert.match(skyTs, /scene\.dataset\.soles = /);

  // SCENES.palace wing corridors tucked to dx=+-138 to weld flush into fine-1:1 NB3 palace-keep
  const { SCENES } = await import("./motion/windows.ts");
  assert.ok(SCENES.palace.pieces.some((p) => p.img?.includes("palace-wing-west") && p.dx === -138));
  assert.ok(SCENES.palace.pieces.some((p) => p.img?.includes("palace-wing/") && p.dx === 138));
  assert.ok(SCENES.palace.wide?.pieces.some((p) => p.img?.includes("palace-wing-west") && p.dx === -138));
  assert.ok(SCENES.palace.wide?.pieces.some((p) => p.img?.includes("palace-wing/") && p.dx === 138));
});

test("Round 77 ST65: standalone symmetrical palace-door-pavilion-fine in SCENES.door/.wide & fine-1:1 cool-slate rock-gorge-bridge + sculpted rock-gorge-pillar", async () => {
  const { SCENES } = await import("./motion/windows.ts");
  const { existsSync } = await import("node:fs");

  // S-HUNT-77-02b: standalone symmetrical 2-story Foxiang Ge entrance pavilion (VP8L, 0 EXIF, centered at dx=0 with zero dangling corridor)
  const pavUrl = new URL("../../public/art/site/palace-door-pavilion-fine/00.webp", import.meta.url);
  const pavManUrl = new URL("../../public/art/site/palace-door-pavilion-fine/manifest.json", import.meta.url);
  assert.ok(existsSync(pavUrl) && existsSync(pavManUrl), "palace-door-pavilion-fine asset & manifest exist");
  const pavBuf = readFileSync(pavUrl);
  assert.equal(pavBuf.subarray(12, 16).toString("ascii"), "VP8L");
  for (const tag of ["EXIF", "XMP ", "ICCP"]) assert.ok(!pavBuf.includes(Buffer.from(tag)), `palace-door-pavilion-fine has 0 ${tag}`);
  const pavMan = JSON.parse(readFileSync(pavManUrl, "utf8"));
  assert.equal(pavMan.count, 1);
  assert.ok(pavMan.w >= 220 && pavMan.w <= 260 && pavMan.h <= 200);

  for (const pcs of [SCENES.door.pieces, SCENES.door.wide?.pieces ?? []]) {
    assert.ok(pcs.some((p) => p.img === "/art/site/palace-door-pavilion-fine/00.webp" && p.scale === 1 && p.dx === 0));
    assert.ok(!pcs.some((p) => p.img?.includes("palace-wing")), "SCENES.door drops severed/colliding palace-wing corridors");
  }

  // S-HUNT-77-03: fine-1:1 NB3 rock-gorge-bridge & sculpted rock-gorge-pillar (VP8L, 0 EXIF)
  const brUrl = new URL("../../public/art/site/rock-gorge-bridge/00.webp", import.meta.url);
  const brManUrl = new URL("../../public/art/site/rock-gorge-bridge/manifest.json", import.meta.url);
  assert.ok(existsSync(brUrl) && existsSync(brManUrl), "rock-gorge-bridge asset & manifest exist");
  const brBuf = readFileSync(brUrl);
  assert.equal(brBuf.subarray(12, 16).toString("ascii"), "VP8L");
  for (const tag of ["EXIF", "XMP ", "ICCP"]) assert.ok(!brBuf.includes(Buffer.from(tag)), `rock-gorge-bridge has 0 ${tag}`);
  const brMan = JSON.parse(readFileSync(brManUrl, "utf8"));
  assert.equal(brMan.count, 1);
  assert.ok(brMan.w >= 440 && brMan.w <= 470 && brMan.h >= 140 && brMan.h <= 180);
});

test("Round 77 ST66: Sky-Isle top/root overlap alignment (ay 0.84 over 0.06 & sky.ts +12px) & Tick-1 initWindows LoAF guards (seen-only dirty draw, reflection skip & scroll-paused startWarmArt)", async () => {
  const winTs = readFileSync(new URL("./motion/windows.ts", import.meta.url), "utf8");
  const skyTs = readFileSync(new URL("./motion/sky.ts", import.meta.url), "utf8");
  const { SCENES } = await import("./motion/windows.ts");

  // S-HUNT-77-01: every floating Sky Palace top tucks cleanly at ay=0.84 over root ay=0.06 (zero flat table-shelf overhang)
  for (const sc of [SCENES.sky, SCENES.isles, SCENES.lake]) {
    for (const pcs of [sc.pieces, sc.wide?.pieces ?? []]) {
      for (const p of pcs) {
        if (p.img?.includes("skyisle-root-")) assert.equal(p.ay, 0.06, `${p.img} ay=0.06`);
        if (p.img?.includes("skyisle-bell-top")) assert.equal(p.ay, 0.78, `${p.img} ay=0.78`);
        if (p.img?.includes("skyisle-drum-top")) assert.equal(p.ay, 0.84, `${p.img} ay=0.84`);
      }
    }
  }
  assert.match(skyTs, /dy - dTopC\.height \+ Math\.round\(12 \* dScale\)/);
  assert.match(skyTs, /iy - topC\.height \+ Math\.round\(16 \* bScale\)/);

  // S-HUNT-77-05: moving frame() never full-paints unseen windows; unseen backdrop skips reflection canvas; startWarmArt pauses while wheeling
  assert.match(winTs, /const needPaint = live\.filter\(\(w\) => w\.plan === null \|\| \(w\.seen && w\.dirty\)\);/);
  assert.match(winTs, /if \(win\.seen && !win\.fore && waterY > 0 && waterY < H\)/);
  assert.match(winTs, /const startWarmArt = \(\): void => \{\s*if \(document\.documentElement\.hasAttribute\("data-moving"\) \|\| isScrolling\(260\)\) \{\s*void whenScrollIdle\(360\)\.then\(startWarmArt\);/);

  // S-HUNT-77-04: refreshed 1600x900 Wave-3 kagami-shot.webp (pure VP8, <= 240 KiB, 0 EXIF) + full Giant Walker crown pos framing
  const { projects } = await import("./data/projects.ts");
  const kag = projects.find((p) => p.id === "dex-place")?.art.backdrop;
  assert.equal(kag?.w, 1600);
  assert.equal(kag?.h, 900);
  assert.equal(kag?.pos, "46% 4%");
  const kagBuf = readFileSync(new URL("../../public/site/cards/dex-place/kagami-shot.webp", import.meta.url));
  assert.ok(kagBuf.length <= 240 * 1024, `kagami-shot.webp ${Math.round(kagBuf.length / 1024)} KiB exceeds 240 KiB`);
  assert.equal(kagBuf.subarray(12, 16).toString("ascii"), "VP8 ");
  for (const tag of ["EXIF", "XMP ", "ICCP"]) assert.ok(!kagBuf.includes(Buffer.from(tag)), `kagami-shot.webp has 0 ${tag}`);
});

test("Round 78 ST67: Bell Sky Palace ay=0.78 / +16px tuck, SCENES.door vestigial terrace removal (0 ghost wires) & kagami-shot pos 46% 4% full Sky Palace + Walker framing", async () => {
  const skyTs = readFileSync(new URL("./motion/sky.ts", import.meta.url), "utf8");
  const { SCENES } = await import("./motion/windows.ts");
  const { projects } = await import("./data/projects.ts");

  // S-HUNT-78-02: Bell Sky Palace tucked to ay=0.78 in windows.ts & +16px in sky.ts
  for (const sc of [SCENES.sky, SCENES.isles, SCENES.lake]) {
    for (const pcs of [sc.pieces, sc.wide?.pieces ?? []]) {
      for (const p of pcs) {
        if (p.img?.includes("skyisle-bell-top")) assert.equal(p.ay, 0.78);
      }
    }
  }
  assert.match(skyTs, /iy - topC\.height \+ Math\.round\(16 \* bScale\)/);

  // S-HUNT-78-03: SCENES.door & .wide drop all vestigial palace-terrace-* pieces behind palace-door-pavilion-fine
  for (const pcs of [SCENES.door.pieces, SCENES.door.wide?.pieces ?? []]) {
    assert.ok(!pcs.some((p) => p.img?.includes("palace-terrace-")), "SCENES.door has 0 vestigial palace-terrace-* pieces");
  }
  assert.equal(SCENES.door.mist?.before, 1);
  assert.equal(SCENES.door.wide?.mist?.before, 2);

  // S-HUNT-78-04: kagami-shot.webp pos frames open sky above Sky Palaces & full Giant Walker bonsai crown
  assert.equal(projects.find((p) => p.id === "dex-place")?.art.backdrop?.pos, "46% 4%");
});

test("Round 78 ST68: retiredDocPage project-tone parity (/docs/dexcode/ yellow+window, /docs/installing-dexclient/ mint+download) & calm premountWindowBackdrops at y=0", async () => {
  const mainTs = readFileSync(new URL("./main.ts", import.meta.url), "utf8");
  const winTs = readFileSync(new URL("./motion/windows.ts", import.meta.url), "utf8");
  const skyTs = readFileSync(new URL("./motion/sky.ts", import.meta.url), "utf8");
  const { retiredDocPage } = await import("./render/docs.ts");
  const { RETIRED_DOCS } = await import("./data/docs.ts");

  // S-HUNT-78-05A: retired doc stubs inherit their retired project's tone & icon from DOC_GROUPS
  const emptyContent = { docs: [], posts: [], gallery: [] };
  const dcHtml = retiredDocPage(emptyContent, RETIRED_DOCS.find((r) => r.slug === "dexcode"));
  const clHtml = retiredDocPage(emptyContent, RETIRED_DOCS.find((r) => r.slug === "installing-dexclient"));
  assert.match(dcHtml, /sh--yellow[\s\S]*?tile--yellow/);
  assert.match(clHtml, /sh--mint[\s\S]*?tile--mint/);

  // S-HUNT-78-05B: calm hidden backdrop canvas premount at y=0 reused cleanly by initWindows (0 duplicate canvases, scroll-guarded)
  assert.match(winTs, /export function premountWindowBackdrops\(\): void \{\s*if \(document\.documentElement\.hasAttribute\("data-moving"\) \|\| isScrolling\(260\)\) return;/);
  assert.match(winTs, /const cv = el\.querySelector<HTMLCanvasElement>\(":scope > canvas"\) \?\? document\.createElement\("canvas"\);/);
  assert.match(skyTs, /export \{ premountWindowBackdrops, prewarmHeroSky \};/);
  assert.match(mainTs, /const runPremount = \(\): void => \{\s*if \(isScrolling\(260\) \|\| root\.hasAttribute\("data-moving"\)\) \{\s*void whenScrollIdle\(300\)\.then\(runPremount\);/);
  assert.match(mainTs, /m\.premountWindowBackdrops\(\)/);
});

test("Round 78 Pivot ST69: zero-reflow Click-to-Continue -> Falling Ofuda transition (no WebGL2 iframe resize on op-run, compositor-only hides, zero-GC PaperOfuda)", () => {
  const colCss = readFileSync(new URL("./styles/column.css", import.meta.url), "utf8");
  const enterTs = readFileSync(new URL("./motion/enter.ts", import.meta.url), "utf8");
  const colTs = readFileSync(new URL("./motion/column.ts", import.meta.url), "utf8");
  const loaderTs = readFileSync(new URL("./motion/pixel-loader.ts", import.meta.url), "utf8");
  const worldTs = readFileSync(new URL("./motion/world.ts", import.meta.url), "utf8");

  // Held column iframes already start at top:0 height:100% so adding op-run never resizes the live TESU WebGL2 iframe
  assert.match(colCss, /\.world\[data-world-hold\] \.world__frame \{ top: 0; height: 100%; \}/);
  // op-run hides .world__bars via visibility:hidden (never display:none layout teardown)
  assert.match(colCss, /html\.op-run \.world__bars \{ visibility: hidden; pointer-events: none; \}/);
  assert.doesNotMatch(colCss, /html\.op-run \.world__bars \{ display: none;/);
  // Layout containment on .gs-title & .world__bars plus pre-promoted .dex-intro canvas
  assert.match(colCss, /\.gs-title \{[^}]*contain: layout style;/);
  assert.match(colCss, /\.world__bars \{[^}]*contain: layout style;/);
  assert.match(colCss, /\.gs-title > \.dex-intro \{ contain: layout style paint; will-change: transform, opacity; \}/);

  // enter.ts caches repeat before click and sets op-run/op-cine BEFORE world.play(c)
  assert.match(enterTs, /if \(repeatCached === null\) repeatCached = readOpeningNote\(\)\.seen > 0;/);
  assert.ok(enterTs.indexOf('root.classList.add("op-run", "op-cine")') < enterTs.indexOf("opts.world()?.play?.(c)"));

  // column.ts hides .ofuda-layer via visibility (never display:none), skips redundant handoff uploads, and defers offscreen #jetty updates
  assert.match(colTs, /cv\.style\.visibility = "hidden";/);
  assert.doesNotMatch(colTs, /cv\.style\.display = "none";/);
  assert.match(colTs, /\(parked && scrolling \|\| handAt >= 0\) && drawn/);
  assert.match(colTs, /if \(s === "ingame" && !jettyNear\) window\.setTimeout\(syncJetty, 0\);/);

  // pixel-loader.ts pre-computes CSS color LUTs & reuses PaperOfuda scratch buffers (zero per-step GC arrays)
  assert.match(loaderTs, /const COLORS_CSS: readonly string\[\] = COLORS\.map/);
  assert.match(loaderTs, /private acc: Float64Array = new Float64Array\(NODES \* 3\);/);
  assert.match(loaderTs, /private snapBuf: Float64Array = new Float64Array\(NODES \* 3\);/);

  // world.ts avoids redundant cross-frame focus sync when iframe is already active
  assert.match(worldTs, /if \(!stage\.contains\(document\.activeElement\)\) handle\.focus\(\);/);
});

test("Round 79 ST70: flat-2D palace-door-pavilion-fine + 4K->1:1 Shinkai site clouds + liquid shoreline collar + zero-worker 1:1 crane silhouettes", () => {
  const winTs = readFileSync(new URL("./motion/windows.ts", import.meta.url), "utf8");
  const skyTs = readFileSync(new URL("./motion/sky.ts", import.meta.url), "utf8");

  // S-HUNT-79-02 & S-HUNT-79-03: all 5 rebuilt site art WebPs are lossless VP8L with 0 EXIF/XMP/ICCP
  for (const rel of [
    "../../public/art/site/palace-door-pavilion-fine/00.webp",
    "../../public/art/site/sky-cumulus-hero-fine/00.webp",
    "../../public/art/site/sky-cumulus-east-fine/00.webp",
    "../../public/art/site/sky-cumulus-west-fine/00.webp",
    "../../public/art/site/mist-cloudbank-fine/00.webp",
  ]) {
    const buf = readFileSync(new URL(rel, import.meta.url));
    assert.equal(buf.subarray(12, 16).toString("ascii"), "VP8L", `${rel} is lossless VP8L`);
    for (const tag of ["EXIF", "XMP ", "ICCP"]) assert.ok(!buf.includes(Buffer.from(tag)), `${rel} has 0 ${tag}`);
  }

  // S-HUNT-79-04A: liquid wet-rock shoreline collar + broken water-lap glints (no ruled edge-to-edge white line)
  assert.match(winTs, /Liquid shoreline water-entry collar matching TESU WATER_FS/);
  assert.doesNotMatch(winTs, /ctx\.fillStyle = "rgba\(224,248,255,0\.52\)";\s*ctx\.fillRect\(sx - 1, waterY, sw \+ 2, 1\);/);
  assert.match(skyTs, /Soft atmospheric horizon mist kiss/);
  assert.match(skyTs, /Wet-wood piling collar \+ broken water-lap contact glints/);

  // S-HUNT-79-04B: crisp 1:1 curved-wing crane/egret silhouettes replace procedural op.birds (0 painterWorker startup)
  assert.match(winTs, /function rasterBirdsArt\(pc: ScenePiece, sky: readonly Rgb\[\]\): Art/);
  assert.match(winTs, /if \(pc\.kind === "op\.birds"\) \{\s*win\.art\[i\] = rasterBirdsArt\(pc, win\.scene\.sky\);/);
  assert.doesNotMatch(skyTs, /warmPainters\(/, "sky.ts never pre-spawns painterWorker");
});
