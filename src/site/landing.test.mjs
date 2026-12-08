// node --test: the landing, /projects/ and project pages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { landing, projectPage, projectsIndex } from "./render/landing.ts";
import { routes } from "./render/routes.ts";
import { projects, projectHref } from "./data/projects.ts";
import { downloads, RETIRED, YUKI_SITE_URL } from "./data/downloads.ts";

const content = { docs: [], posts: [], gallery: [] };

test("every project has a page route, a doc link and at least one fact", () => {
  const paths = routes(content).map((r) => r.path);
  assert.ok(paths.includes("/projects/"));
  for (const p of projects) {
    assert.ok(paths.includes(projectHref(p)), `${p.id} route`);
    assert.match(p.docs.href, /^\/docs\/[\w-]+\/$/);
    assert.ok(p.facts.length > 0);
  }
  // YUKI's page is /yuki/, not /projects/yuki/; the retired projects' old pages say where they went
  assert.equal(projectHref(projects[0]), "/yuki/");
  assert.ok(!paths.includes("/projects/yuki/"));
  for (const r of RETIRED) assert.ok(paths.includes(`/projects/${r.id}/`), `/projects/${r.id}/ kept`);
});

test("landing lists the projects in Dex's order, renders YUKI's official vector lockup, and redirects YUKI straight to yukiai.app", () => {
  const html = landing(content);
  // Dex 10-26: YUKI the big one, the dex.place world smaller below it
  assert.deepEqual(projects.map((p) => p.name), ["YUKI", "dex.place"]);
  assert.deepEqual(projects.map((p) => p.size), ["lead", "minor"]);
  let at = -1;
  for (const p of projects) {
    const i = html.indexOf(`id="p-${p.id}"`);
    assert.ok(i > at, `${p.id} in order`);
    at = i;
    assert.ok(html.includes(`href="${projectHref(p)}"`));
  }
  // the banners carry official visuals / real screenshots (no "placeholder art" or raw AI banners)
  const strips = html.slice(html.indexOf('<ul class="pbans"'), html.indexOf("</ul>", html.indexOf('<ul class="pbans"')));
  assert.equal(strips.match(/<div class="cart[ "]/g)?.length, projects.length);
  assert.doesNotMatch(html, /Placeholder art/i);
  assert.doesNotMatch(html, /\/site\/banners\/|cards\/dex-place\/art\.webp/);
  // YUKI banner uses official stacked vector lockup inside .pban__nm (preserved by motion/pbanner.ts) and redirects straight to yukiai.app
  assert.match(strips, /<span class="pban__nm" aria-hidden="true"><span class="pban__ch pban__yklogo"><svg class="yk-lockup pban__yklock"/);
  assert.ok(strips.includes(`href="${YUKI_SITE_URL}" target="_blank" rel="noopener noreferrer"`));
  assert.doesNotMatch(strips, /yuki-releases|\.exe|No public download yet/i);
  // home opens straight on the project banners without a redundant overview bar, and keeps the retired note once on Downloads (and on /projects/)
  assert.doesNotMatch(html, /<div class="poverview">/);
  assert.match(html, /<p class="retired retired--downloads">/);
  assert.match(projectsIndex(), /<p class="retired retired--projects">/);
  assert.doesNotMatch(strips, /dexCode|dexClient/);
});

test("download state comes from data/downloads.ts, never invented", () => {
  const all = routes(content);
  for (const p of projects) {
    const entry = downloads.find((d) => d.id === p.id);
    // The project's own part of its page; "Other projects" cards carry their own state. (YUKI: /yuki/.)
    const page = p.page ? all.find((r) => r.path === p.page).render().body : projectPage(p);
    const html = page.includes('class="others"') ? page.slice(0, page.indexOf('class="others"')) : page;
    if (entry?.file) {
      assert.ok(html.includes(`href="${entry.file.href}"`), `${p.id} links its real file`);
    } else {
      assert.ok(!/\.exe"/.test(html), `${p.id} links no installer`);
    }
  }
});

test("no gallery pieces outside the gallery, and #world only on the root page", () => {
  const pages = projects.filter((p) => !p.page).map(projectPage);
  for (const html of [landing(content), projectsIndex(), ...pages]) {
    assert.ok(!/src="\/gallery\//.test(html));
    // the only pictures outside the gallery are official YUKI visuals and real project screenshots under /site/yuki/ and /site/cards/
    for (const [, src] of html.matchAll(/<img [^>]*src="([^"]+)"/g)) assert.match(src, /^\/site\/(cards|yuki)\//);
    assert.doesNotMatch(html, /\/site\/banners\/|\/site\/docs\//);
  }
  for (const html of [projectsIndex(), ...pages]) {
    assert.ok(!/href="#world"/.test(html));
  }
});

// ----------------------------------------------------- the one-scroll home

import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadContent } from "./build/content.ts";
import { NAV } from "./data/nav.ts";
import { shell } from "./render/layout.ts";

const real = loadContent(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."));

test("home: every section in Dex's order, each with the anchor the nav jumps to", () => {
  const html = landing(real);
  const order = ["projects", "downloads", "gallery", "donate", "docs", "blog"];
  let at = -1;
  for (const id of order) {
    const i = html.indexOf(`id="${id}"`);
    assert.ok(i > at, `#${id} after the one before it`);
    at = i;
  }
  assert.deepEqual(NAV.map((n) => n.id), order);
  // Each section is usable in place: YUKI redirects straight to yukiai.app, the collage, the docs, the QR.
  assert.match(html, /<article class="dlf" data-stitch id="yuki" data-yuki="site"/);
  assert.ok(html.includes(`href="${YUKI_SITE_URL}" target="_blank" rel="noopener noreferrer"`), "YUKI redirects to yukiai.app");
  assert.doesNotMatch(html, /yuki-releases|YUKI-Setup-|\.exe"|id="yuki-verify"/);
  assert.match(html, /data-collage/);
  assert.match(html, /data-donate/);
  for (const d of real.docs) assert.ok(html.includes(`href="${d.url}"`), d.url);
  for (const p of real.posts) assert.ok(html.includes(`href="${p.url}"`), p.url);
});

test("home: the gallery's pieces appear only inside the collage; project/download visuals stay under /site/yuki/ and /site/cards/", () => {
  const html = landing(real);
  const start = html.indexOf(`<div class="collage-box"`);
  const end = html.indexOf(`</ul></div>`, start);
  assert.ok(start > 0 && end > start);
  const outside = html.slice(0, start) + html.slice(end);
  // (The viewer dialog has two empty <img> slots it fills from the collage; banners, cards, and Downloads use official /site/yuki/ and /site/cards/ assets.)
  assert.doesNotMatch(
    outside
      .replace(/<img class="viewer__(lo|hi)" alt="" decoding="async" data-viewer-(lo|hi) \/>/g, "")
      .replace(/<img [^>]*src="\/site\/(?:cards|yuki)\/[^>]*alt=""[^>]*>/g, ""),
    /<img /,
  );
  assert.doesNotMatch(outside, /(src|srcset)="\/gallery\//);
});

test("nav: anchors on the home page, home + anchor elsewhere; inner pages mark their section", () => {
  const meta = (page, path) => ({ path, title: page, page, description: "" });
  const home = shell({ meta: meta("home", "/"), main: "" }).body;
  for (const n of NAV) assert.ok(home.includes(`class="nav__link" href="${n.anchor}"`), n.id);
  assert.doesNotMatch(home, /class="nav__link"[^>]*aria-current/);
  const docs = shell({ meta: meta("docs", "/docs/"), main: "" }).body;
  for (const n of NAV) assert.ok(docs.includes(`class="nav__link" href="/${n.anchor}"`), n.id);
  assert.match(docs, /class="nav__link" href="\/#docs" aria-current="page"/);
});
