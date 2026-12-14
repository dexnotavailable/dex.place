// node --test: the project banners (Dex 10-22: "make the projects more like banners, have them going in strips all the
// way down"; lanes\site-art-1022\PLAN.md 5.4): markup (render/pbanner.ts), Dex's layers (public/site/banners/), styles
// (styles/pbanner.css, the band's placement in styles/bands.css) and motion (motion/pbanner.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { landing, projectPage, projectsIndex } from "./render/landing.ts";
import { bannerArt } from "./render/pbanner.ts";
import { projects, projectHref } from "./data/projects.ts";

const content = { docs: [], posts: [], gallery: [] };
const pub = (p) => new URL(`../../public${p}`, import.meta.url);
const css = readFileSync(new URL("./styles/pbanner.css", import.meta.url), "utf8");
const bands = readFileSync(new URL("./styles/bands.css", import.meta.url), "utf8");

/** A webp's RIFF chunks (VP8 / VP8L / VP8X / ALPH / ICCP / EXIF / XMP ...). */
function chunks(path) {
  const b = readFileSync(path);
  assert.equal(b.toString("latin1", 0, 4), "RIFF");
  assert.equal(b.toString("latin1", 8, 12), "WEBP");
  const out = [];
  for (let at = 12; at + 8 <= b.length;) {
    const id = b.toString("latin1", at, at + 4), n = b.readUInt32LE(at + 4);
    out.push(id.trim());
    at += 8 + n + (n % 2);
  }
  return out;
}
/** A webp's canvas size (VP8X, VP8 or VP8L). */
function sizeOf(path) {
  const b = readFileSync(path);
  const id = b.toString("latin1", 12, 16);
  if (id === "VP8X") return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (id === "VP8 ") return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  const v = b.readUInt32LE(21);
  return [1 + (v & 0x3fff), 1 + ((v >> 14) & 0x3fff)];
}

test("home and /projects/ show the banner strips, in Dex's order (YUKI leads, dex.place smaller below), each linking its page, its docs and its one action", () => {
  for (const [html, h] of [[landing(content), "h3"], [projectsIndex(), "h2"]]) {
    const list = html.slice(html.indexOf('<ul class="pbans"'), html.indexOf("</ul>", html.indexOf('<ul class="pbans"')));
    const ids = [...list.matchAll(/<li class="pban[^"]*" data-pcard="([\w-]+)"/g)].map((m) => m[1]);
    assert.deepEqual(ids, projects.map((p) => p.id));
    // (Dex 10-26: the lead banner and a smaller one; their sizes are pbanner.css's, the list's place is G's)
    assert.deepEqual([...list.matchAll(/<li class="(pban[^"]*)" data-pcard/g)].map((m) => m[1]), ["pban pban--lead", "pban pban--minor"]);
    for (const p of projects) {
      const li = list.slice(list.indexOf(`data-pcard="${p.id}"`), list.indexOf("</li>", list.indexOf(`data-pcard="${p.id}"`)));
      assert.match(li, new RegExp(`<${h} class="pban__name" id="p-${p.id}-name"><a class="pban__link" href="${projectHref(p)}">`));
      assert.ok(li.includes(`href="${p.docs.href}"`), `${p.id} docs`);
      // the small key says where it goes, from the project's own label (YUKI's goes to its install guide, not "docs")
      const key = li.match(/<a class="btn btn--paper btn--s btn--icon pban__docs" href="[^"]+" aria-label="([^"]+)" title="([^"]+)">/);
      assert.ok(key, `${p.id}: a docs key`);
      assert.equal(key[2], p.docs.label);
      assert.ok(key[1].toLowerCase().includes(p.docs.label.toLowerCase()) && key[1].includes(p.name), `${p.id}: "${key[1]}"`);
      assert.match(li, /class="btn [^"]*pban__main /);
      // one link for keyboards: the name; the art is a pointer shortcut
      assert.match(li, /<a class="pban__hit" href="[^"]+" tabindex="-1" aria-hidden="true">/);
    }
  }
});

test("a banner's layers, back to front: ink base, official backdrop, numeral, slanted showcase window, ink scrim, then copy and brackets", () => {
  const html = landing(content);
  for (const p of projects) {
    const at = html.indexOf(`<li class="pban pban--${p.size}" data-pcard="${p.id}"`);
    const li = html.slice(at, html.indexOf("</li>", at) + 5);
    const no = String(projects.indexOf(p) + 1).padStart(2, "0");
    // outside in: one owner per wrapper (the deck, the touch tilt, the hover lift)
    assert.match(li, new RegExp(`^<li class="pban pban--${p.size}" data-pcard="${p.id}" style="--i:\\d"><div class="pban__in" data-tone="${p.tone}"><div class="pban__tilt"><div class="pban__lift"><span class="pban__plate" aria-hidden="true"></span><article class="pban__b pban--${p.tone}" id="p-${p.id}"`));
    const order = ["pban__back", "pban__num", "pban__hero", "pban__cart", "pban__front", "pban__scrim", "pban__info", "pban__brackets"];
    const where = order.map((k) => li.indexOf(`class="${k}`) >= 0 ? li.indexOf(`class="${k}`) : li.indexOf(` ${k}`));
    for (let i = 0; i < order.length; i++) {
      if (order[i] === "pban__back" && !bannerArt(p).back) continue;
      assert.ok(where[i] >= 0, `${p.id}: ${order[i]}`);
      if (i) assert.ok(where[i] > where[i - 1] || where[i - 1] < 0, `${p.id}: ${order[i]} after ${order[i - 1]}`);
    }
    assert.match(li, new RegExp(`<span class="pban__num">${no}</span>`));
    // no raw AI banner overlays (/site/banners/, fx, slash)
    assert.doesNotMatch(li, /pban__(?:slash|fx)|\/site\/banners\//);
    // the hero window holds a clean official screenshot/render (.cart--shot), decorative here
    assert.ok(p.art.shot, `${p.id}: has official shot`);
    assert.match(li, new RegExp(`<a class="pban__hero" href="${projectHref(p)}" tabindex="-1" aria-hidden="true">.*<div class="cart cart--shot(?: cart--px)? pban__cart" aria-hidden="true"`));
    assert.ok(!/<(?:a|button)\b/.test(li.slice(li.indexOf('class="pban__hero"'), li.indexOf('class="pban__front"'))), `${p.id}: nothing interactive inside the hero link`);
    for (const [img] of li.matchAll(/<img class="pban__back[^"]*"[^>]*>/g)) {
      assert.match(img, /alt="" width="\d+" height="\d+" loading="lazy" decoding="async"/);
    }
  }
});

test("official project visuals: WebP assets exist on disk without metadata, within size budgets, and dead raw-AI folders are gone", () => {
  // Dead/raw AI art folders and legacy card assets must not return
  for (const dead of [
    "/site/banners",
    "/site/docs",
    "/site/cards/dexclient",
    "/site/cards/dexcode",
    "/site/cards/dex-place/art.webp",
    "/site/cards/dex-place/rig.json",
  ]) {
    assert.equal(existsSync(pub(dead)), false, `${dead} removed`);
  }
  const files = new Set();
  for (const p of projects) {
    if (p.art.shot) files.add(p.art.shot.src);
    if (p.art.backdrop) files.add(p.art.backdrop.src);
  }
  assert.ok(files.has("/site/cards/dex-place/tesu-shot.webp"), "dex.place uses real Tesu screenshot");
  assert.ok(files.has("/site/yuki/cube-portrait.webp"), "YUKI card uses official snow-cube render");
  // r022d (D04): YUKI's banner has no backdrop; its workspace screenshot behind the copy read as a ghost UI and a second logo
  assert.equal(projects.find((p) => p.id === "yuki").art.backdrop, undefined, "YUKI banner: no busy backdrop behind the copy");
  for (const f of files) {
    assert.ok(existsSync(pub(f)), `${f} exists`);
    const kb = statSync(pub(f)).size / 1024;
    assert.ok(kb <= 300, `${f}: ${kb.toFixed(0)} KB (budget 300 KB)`);
    const [w, h] = sizeOf(pub(f));
    assert.ok(w >= 400 && h >= 400, `${f}: ${w}x${h}`);
    const c = chunks(pub(f));
    assert.ok(!c.some((id) => id === "EXIF" || id === "XMP"), `${f}: no metadata (${c.join(" ")})`);
  }
  // Every WebP under /site/yuki/ is clean (no EXIF/XMP) and lightweight
  const yukiFiles = readdirSync(pub("/site/yuki/")).filter((f) => f.endsWith(".webp"));
  assert.ok(yukiFiles.length >= 6, `expected official YUKI webps (${yukiFiles.length})`);
  for (const f of yukiFiles) {
    const u = pub(`/site/yuki/${f}`);
    const c = chunks(u);
    assert.ok(!c.some((id) => id === "EXIF" || id === "XMP"), `/site/yuki/${f}: no metadata`);
    assert.ok(statSync(u).size / 1024 <= 150, `/site/yuki/${f}: lightweight`);
  }
});

test("sizes (PLAN 5.4): ~10:3 strips sized off their own width, the hero a 4:5 window lifted 8% and slanted, a phone's art strip 168 tall with the words under it", () => {
  assert.match(css, /--ban-h: clamp\(240px, 30cqw, 340px\);/);
  assert.match(css, /--hero-h: calc\(var\(--ban-h\) \* 1\.08\);/);
  assert.match(css, /--hero-w: calc\(var\(--hero-h\) \* 0\.8\);/);
  assert.match(css, /--slant: polygon\(22% 0, 100% 0, 100% 100%, 0 100%\);/);
  assert.match(css, /@container pban \(max-width: 559px\) \{\n  \.pban__lift \{ --ban-h: 168px; --hero-w: calc\(var\(--hero-h\) \* 2 \/ 3\);/);
  // the numeral on whole font pixels (25 font px an em), outlined one font pixel in ink
  for (const [, px] of css.matchAll(/\.pban__num \{[^}]*?font(?:-size)?:[^;]*?(\d+)px/g)) assert.equal(+px % 25, 0, px);
  for (const [, np, px] of css.matchAll(/\.pban__num \{ --np: (\d+)px; font-size: (\d+)px/g)) assert.equal(+np * 25, +px, `${np} a font pixel at ${px}`);
  // the band places the list only: trimmed overhang onto the world (12 / 0 / 24 / 36 px) so 02 dex.place never clips the Walker window
  assert.match(bands, /\.band--projects \{\n  --ban-over: 12px;\n  --ban-gap: 24px;/);
  assert.match(bands, /\.band--projects \{ --ban-over: 0px; --ban-gap: 28px; --ban-step: 2vw; \}/);
  assert.match(bands, /\.band--projects \{ --ban-over: 24px; --ban-gap: 28px; --ban-step: 0px; \}/);
  assert.match(bands, /\.band--projects \{ --ban-over: 36px; --ban-gap: 36px; --ban-step: 0px; \}/);
  assert.match(bands, /margin: 0 calc\(-1 \* \(var\(--edge-in\) \+ var\(--ban-over\)\)\) 0 0;/);
  assert.match(bands, /\.band--projects \.pbans > :nth-child\(2\) \{ margin-inline: var\(--ban-step\) calc\(-1 \* var\(--ban-step\)\); \}/);
  assert.doesNotMatch(bands, /\.pban__/, "G never reaches inside a banner");
});

test("the plate (PLAN 5.3, Dex 10-22 'a little more dominant'): wider papers on a desktop, a deeper shade, a 6 px spine, whole strip numerals", () => {
  const wide = bands.slice(bands.indexOf("@media (min-width: 1600px) {\n  .band--projects"));
  const lap = bands.slice(bands.indexOf("@media (min-width: 1100px) {\n  .band--projects"));
  for (const [sheet, want] of [[lap, { projects: 62, docs: 64, gallery: 70, donate: 62 }], [wide, { projects: 60, docs: 62, gallery: 68, donate: 58 }]]) {
    for (const [id, vw] of Object.entries(want)) assert.match(sheet.slice(0, 400), new RegExp(`\\.band--${id}[^{]*\\{ --panel-w: ${vw}vw; \\}`), `${id} ${vw}vw`);
  }
  assert.match(bands, /\.band--downloads, \.band--docs \{ --panel-w: 64vw; \}/);
  assert.match(bands, /\.band--downloads, \.band--docs \{ --panel-w: 62vw; \}/);
  assert.match(bands, /\.band__spine \{ position: absolute; top: 0; bottom: 0; right: 0; width: 6px;/);
  assert.match(bands, /\.band__shade \{ position: absolute; inset: 0; z-index: 1; pointer-events: none; \}/);
  assert.match(bands, /\.band__shade::before \{[^}]*var\(--panel-shade-c\)/);
  // the strip numerals: whole (no clip, nothing sunk past the hem)
  const num = bands.slice(bands.indexOf(".band--r .band__strip-paper::before {\n    margin-left: max("));
  assert.doesNotMatch(num.slice(0, num.indexOf("}")), /clip-path|margin-bottom: -/);
});

test("motion (PLAN 5.4): the deck's entrance as timed, the idle loops on the compositor and paused off screen, nothing under reduced motion; code <= 10 KB gzip", () => {
  const ts = readFileSync(new URL("./motion/pbanner.ts", import.meta.url), "utf8");
  for (const fn of ["settle", "prime", "entrance"]) {
    const body = ts.slice(ts.indexOf(`function ${fn}(`), ts.indexOf(`function ${fn}(`) + 300);
    assert.match(body, /if \(!motion\) return/, `${fn} does nothing under reduced motion`);
  }
  for (const bit of [
    "x: s * 0.24 * vw, rotation: s * 2", "duration: 1.1 * D", // the banner from its side, expo.out 1100 ms
    "ft(b.bk, { x: s * 48 }", "duration: 1.3 * D", // the plate lags
    "scaleX: 0, transformOrigin", "at + 0.15 * D", // the slash drawn 150 ms in
    "ft(b.num, { x: -s * 80 }", // the numeral counter-moves
    "ft(b.hero, { x: -s * 64, autoAlpha: 0 }", "at + 0.3 * D", // the hero from the world side
    "at + 0.45 * D", "at + 0.55 * D", // the fx, the name's letters
  ]) assert.ok(ts.includes(bit), bit);
  const tick = ts.slice(ts.indexOf("const tick = "), ts.indexOf("const wake = "));
  assert.doesNotMatch(tick, /getBoundingClientRect|offsetWidth|offsetHeight|clientWidth/);
  // idle: the plate drifts +-6 px over 12 s, the hero floats +-3 px; all within no-preference, paused off screen
  const idle = css.slice(css.indexOf("@media (prefers-reduced-motion: no-preference) {\n  .pban__back"));
  assert.match(idle, /pban-drift 12s/);
  assert.match(idle, /pban-float 6\.4s/);
  assert.match(css, /@keyframes pban-drift \{ from \{ translate: -6px 0; \} to \{ translate: 6px 0; \} \}/);
  assert.match(css, /\.pban__in\.is-off :is\(\.pban__back, \.pban__hfloat, \.pban__shine, \.btn__ic, \.rig__p\) \{ animation-play-state: paused; \}/);
  const outside = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}\n/g, "");
  assert.doesNotMatch(outside, /animation:/, "every loop waits for motion to be allowed");
  assert.doesNotMatch(css, /animation:[^;]*(?:box-shadow|filter)|transition:[^;]*box-shadow|backdrop-filter/);
  // the budget: the banners' code, both halves, gzipped (TypeScript source: an upper bound on what ships)
  const render = readFileSync(new URL("./render/pbanner.ts", import.meta.url), "utf8");
  assert.ok(gzipSync(ts).length <= 10 * 1024, `motion ${gzipSync(ts).length} B gzip`);
  assert.ok(gzipSync(css).length <= 10 * 1024, `css ${gzipSync(css).length} B gzip`);
  assert.ok(render.length > 0);
});

test("a project's page: its banner is the header (P2), the name its h1, the art its picture", () => {
  // (YUKI's page is /yuki/, render/yuki.ts: yuki.test.mjs)
  for (const p of projects.filter((q) => !q.page)) {
    const html = projectPage(p);
    assert.match(html, /^<div class="page page--project"><div class="wrap"><header class="pbans pbans--head" data-pcards="page" data-pban>/);
    assert.match(html, new RegExp(`<h1 class="pban__name" id="p-${p.id}-name">${p.name.replace(".", "\\.")}</h1>`));
    assert.equal(html.match(/<h1\b/g).length, 1);
    assert.match(html, /<div class="pban__hero"><span class="pban__hplate"[^>]*><\/span><div class="pban__win"><div class="pban__hfloat"><div class="cart cart--shot(?: cart--px)? pban__cart" role="img" aria-label="[^"]+"/);
    assert.match(html, /<nav class="dh__crumbs" aria-label="Breadcrumb"><a href="\/projects\/">Projects<\/a><\/nav>/);
  }
});
