// node --test: /downloads/ and the home page's #downloads band redirect YUKI straight to https://yukiai.app
// with YUKI's official website lockup & assets — zero remade download flow, checksum UI, or installer walkthrough.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { downloads, formatBytes, releaseAsset, RELEASES_REPO, RETIRED, YUKI_RELEASE, YUKI_SITE_URL, yukiEntry } from "../data/downloads.ts";
import { downloadsPage, downloadsSection } from "../render/downloads.ts";

const SAMPLE = { version: "0.8.0-beta.2", file: "YUKI-Setup-0.8.0-beta.2.exe", bytes: 134_588_889, sha256: "ab".repeat(32) };

test("data: YUKI redirects straight to https://yukiai.app with no locally mirrored binary or remade install steps", () => {
  assert.deepEqual(downloads.map((d) => d.id), ["yuki"]);
  assert.equal(YUKI_SITE_URL, "https://yukiai.app");
  assert.equal(RELEASES_REPO, "https://github.com/dexnotavailable/yuki-releases");
  assert.equal(YUKI_RELEASE, null, "dex.place does not mirror YUKI binaries");
  assert.equal(downloads[0].file, null);
  assert.equal(downloads[0].website, "https://yukiai.app");
  assert.equal(downloads[0].guide, "https://yukiai.app");
  assert.equal(downloads[0].steps, undefined, "no remade install walkthrough on dex.place");
  // compatibility helpers kept intact
  assert.equal(releaseAsset(SAMPLE), "https://github.com/dexnotavailable/yuki-releases/releases/download/v0.8.0-beta.2/YUKI-Setup-0.8.0-beta.2.exe");
  assert.equal(formatBytes(134_588_889), "134.6\u00a0MB");
  assert.equal(yukiEntry(SAMPLE).file?.href, releaseAsset(SAMPLE));
  for (const r of RETIRED) assert.ok(!downloads.some((d) => d.id === r.id), r.id);
  // docs do not say "isn't out yet"
  for (const doc of ["yuki.md", "installing-yuki.md"]) {
    const text = fs.readFileSync(new URL(`../../../content/docs/${doc}`, import.meta.url), "utf8");
    assert.doesNotMatch(text, /isn't out yet|Until the first release is out/i, doc);
    assert.ok(text.includes("https://yukiai.app"), `${doc} links yukiai.app`);
  }
});

test("downloads page & home band: official YUKI lockup + direct yukiai.app redirect, zero remade download flow", () => {
  for (const html of [downloadsPage(), downloadsSection()]) {
    assert.match(html, /<article class="dlf" id="yuki" data-yuki="site"/);
    assert.match(html, /<svg class="yk-lockup dlf__yklock"/, "official YUKI stacked lockup rendered");
    assert.ok(html.includes('src="/site/yuki/cube-portrait.webp"'), "official bright YUKI snow-cube portrait render");
    assert.ok(html.includes('src="/site/yuki/yuki-tile.svg"'), "official YUKI app tile SVG");
    assert.match(html, /<a class="btn btn--yk btn--l dlf__go" href="https:\/\/yukiai\.app" target="_blank" rel="noopener noreferrer"/);
    assert.ok(html.includes('href="/yuki/"'), "links YUKI overview");
    assert.ok(html.includes('href="/docs/yuki/"'), "links YUKI docs");
    // NO remade download flow, checksum widget, .exe link, or installer steps
    assert.doesNotMatch(html, /href="[^"]+\.(exe|msi|zip|dmg)"|yuki-releases/i);
    for (const [tag] of html.matchAll(/<a\b[^>]*>/g)) {
      assert.doesNotMatch(tag.replace(/aria-label="[^"]*"/g, ""), /\sdownload(?:\s|=|>)/i, `no download attribute on ${tag}`);
    }
    assert.doesNotMatch(html, /id="yuki-verify"|Get-FileHash|class="dlg"|class="steps"|SHA-256|No public download yet/i);
  }
  assert.match(downloadsPage(), /<h2 class="dlf__name dlf__name--yk" id="yuki-name">/);
  assert.match(downloadsSection(), /<h3 class="dlf__name dlf__name--yk" id="yuki-name">/);
  assert.match(downloadsSection(), /<section class="sec sec--downloads" id="downloads"/);
  assert.match(downloadsSection(), /href="\/downloads\/"/);
});

test("retired: one small line where dexCode and dexClient were, keeping their old addresses", () => {
  for (const html of [downloadsPage(), downloadsSection()]) {
    const line = html.match(/<p class="retired retired--downloads">[\s\S]*?<\/p>/);
    assert.ok(line, "the retired line");
    for (const r of RETIRED) assert.ok(line[0].includes(`id="${r.id}"`), `#${r.id} still lands`);
    assert.match(line[0], /dexCode and dexClient: <a class="link" href="\/yuki\/">YUKI<\/a> replaces both\./);
    assert.equal(html.match(/class="retired /g).length, 1, "said once");
  }
  const css = fs.readFileSync(new URL("../styles/yuki.css", import.meta.url), "utf8");
  assert.match(css, /\n\.retired__at \{ position: absolute; top: 0; left: 0;/);
  assert.match(css, /\n\.retired--downloads \{ position: relative;/);
});
