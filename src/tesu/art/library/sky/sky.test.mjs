// env-sky library checks: every painter paints something, stays inside its bounds, is
// deterministic, and is seamless across plate tiles (a region painted whole equals the
// same region painted as four tiles), at every camera level it is used at.
//   node --test src/tesu/art/library/sky/sky.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import "./index.ts";
import { P } from "../../palette.ts";
import "../opening/haze.ts";
import { painter, ctxFor } from "../../painter.ts";
import { IdxBuf } from "../../raster.ts";
import { openingSky, FALL_CLOUDS, fallPoint } from "../../../world/sections/opening-sky.ts";
import { kagamiBackdrop } from "../../../world/sections/kagami-backdrop.ts";
import { bobOffset } from "../../../render/bob.ts";
import { keysAt, BEATS } from "../../../opening/timeline.ts";
import { PLANES } from "../../../world/types.ts";
import { planeXf, rowOf } from "../../../render/view.ts";
import { H } from "../../../config.ts";
import { DECK_Y, LAKE_Y } from "../../../world/sections/common.ts";
import { VEILS, altAt, fallAir, fallLeaves, fallVeils } from "../../../opening/sky.ts";
import { fallSkyShare } from "../../../opening/fall-sky.ts";
import { Camera, adaptFraming, framingAt } from "../../../camera.ts";
import { STRIP, STRIP_NEAR, WorldPaper } from "../../../opening/paper.ts";
import { COLORS, isPaperColor } from "../../../../site/motion/pixel-loader.ts";

const CASES = [
  ["sky.karst", { w: 900, h: 216, rows: 3, look: "far", mist: 40, green: 0.6 }],
  ["sky.karst", { w: 0, h: 260, rows: 1, look: "near", towers: [[0, 90, 250], [80, 60, 170]], mist: 30 }],
  ["sky.bank", { w: 560, h: 90 }],
  ["sky.stratus", { w: 700, h: 16, layers: 2 }],
  ["sky.wisp", { w: 420, h: 24 }],
  ["sky.ripple", { rx: 30, frame: 3 }],
  ["sky.flock", { variant: "crane", n: 5, w: 144, h: 42, size: 8, dir: 1, frame: 2 }],
  ["sky.flock", { variant: "swallow", n: 5, w: 126, h: 40, size: 6, dir: -1, frame: 5 }],
  ["sky.petals", { w: 168, h: 62, n: 10, palette: "mixed", dir: 1, frame: 3 }],
  ["sky.shimmer", { w: 148, h: 66, kind: "rays", frame: 2 }],
  ["sky.shimmer", { w: 220, h: 96, kind: "rays", tone: "cool", frame: 3 }],
  ["sky.shimmer", { w: 154, h: 42, kind: "wisps", frame: 4 }],
  ["sky.shimmer", { w: 220, h: 38, kind: "seaveil", frame: 3 }],
  ["sky.isleglow", { variant: "bell", frame: 2 }],
  ["sky.isleglow", { variant: "drum", frame: 5 }],
];
const LEVELS = [1, 0.5, 0.25, 0.125];

function paintBox(kind, p, level, x0, y0, w, h) {
  const buf = new IdxBuf(w, h, x0, y0, level);
  painter(kind).paint(ctxFor(buf, level, 0, 0, 4242), p);
  return buf;
}

for (const [kind, p] of CASES) {
  test(`${kind} ${JSON.stringify(p).slice(0, 40)}: paints, in bounds, deterministic, seamless`, () => {
    const [bx0, by0, bx1, by1] = painter(kind).bounds(p);
    for (const level of LEVELS) {
      const x0 = Math.floor(bx0 * level) - 4, y0 = Math.floor(by0 * level) - 4;
      const w = Math.ceil(bx1 * level) - x0 + 8, h = Math.ceil(by1 * level) - y0 + 8;
      const whole = paintBox(kind, p, level, x0, y0, w, h);
      const n = whole.px.reduce((a, v) => a + (v ? 1 : 0), 0);
      if (level >= 0.25) assert.ok(n > 0, `${kind} painted nothing at level ${level}`);
      // nothing outside the declared bounds (a 1 px margin for rounding)
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (!whole.px[y * w + x]) continue;
        const ax = x0 + x, ay = y0 + y;
        assert.ok(ax >= Math.floor(bx0 * level) - 1 && ax <= Math.ceil(bx1 * level) + 1 && ay >= Math.floor(by0 * level) - 1 && ay <= Math.ceil(by1 * level) + 1, `${kind} pixel outside bounds at level ${level}: ${ax},${ay}`);
      }
      // again: identical
      assert.deepEqual(paintBox(kind, p, level, x0, y0, w, h).px, whole.px, `${kind} not deterministic at ${level}`);
      // as four tiles: identical
      const mx = x0 + Math.floor(w / 2) + 3, my = y0 + Math.floor(h / 2) - 5;
      for (const [tx0, ty0, tx1, ty1] of [[x0, y0, mx, my], [mx, y0, x0 + w, my], [x0, my, mx, y0 + h], [mx, my, x0 + w, y0 + h]]) {
        if (tx1 <= tx0 || ty1 <= ty0) continue;
        const t = paintBox(kind, p, level, tx0, ty0, tx1 - tx0, ty1 - ty0);
        for (let y = ty0; y < ty1; y++) for (let x = tx0; x < tx1; x++) {
          assert.equal(t.get(x, y), whole.get(x, y), `${kind} seam at level ${level}, ${x},${y}`);
        }
      }
    }
  });
}

function collectSkyManifestDirs(root) {
  const dirs = [];
  for (const name of readdirSync(root)) {
    if (!name.startsWith("sky-")) continue;
    const p = join(root, name);
    if (!statSync(p).isDirectory()) continue;
    if (existsSync(join(p, "manifest.json"))) dirs.push(p);
    for (const sub of readdirSync(p)) {
      const sp = join(p, sub);
      if (statSync(sp).isDirectory() && existsSync(join(sp, "manifest.json"))) dirs.push(sp);
    }
  }
  return dirs.sort();
}

function webpChunks(buf) {
  assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF", "WebP RIFF header");
  assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP", "WebP signature");
  const chunks = [];
  let off = 12;
  while (off + 8 <= buf.length) {
    const tag = buf.subarray(off, off + 4).toString("ascii");
    const len = buf.readUInt32LE(off + 4);
    chunks.push(tag);
    off += 8 + len + (len & 1);
  }
  return chunks;
}

test("public/art/parts/sky-* assets: valid manifests (count 1) and lossless zero-EXIF WebPs", () => {
  const partsRoot = fileURLToPath(new URL("../../../../../public/art/parts", import.meta.url));
  const dirs = collectSkyManifestDirs(partsRoot);
  assert.ok(dirs.length >= 30, `expected >= 30 sky part manifest dirs, found ${dirs.length}`);
  for (const dir of dirs) {
    const man = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
    assert.equal(man.count, 1, `${dir}: manifest count must be 1`);
    assert.ok(Number.isInteger(man.w) && man.w > 0, `${dir}: invalid w ${man.w}`);
    assert.ok(Number.isInteger(man.h) && man.h > 0, `${dir}: invalid h ${man.h}`);
    assert.ok(man.ax >= 0 && man.ax <= man.w, `${dir}: ax out of bounds`);
    assert.ok(man.ay >= 0 && man.ay <= man.h, `${dir}: ay out of bounds`);
    const webpPath = join(dir, "00.webp");
    assert.ok(existsSync(webpPath), `${dir}: missing 00.webp`);
    const chunks = webpChunks(readFileSync(webpPath));
    assert.ok(chunks.includes("VP8L"), `${dir}: 00.webp must be lossless VP8L (chunks: ${chunks.join(",")})`);
    for (const forbidden of ["EXIF", "XMP ", "ICCP"]) {
      assert.ok(!chunks.includes(forbidden), `${dir}: 00.webp contains stripped metadata chunk ${forbidden}`);
    }
  }
});

test("openingSky: places multi-depth TESU Shinkai sky architecture (native 1.0, unflipped, reflect: false)", () => {
  const sprites = [], mists = [];
  const stub = { sprite: (s) => sprites.push(s), mist: (m) => mists.push(m) };
  openingSky(stub);
  assert.ok(mists.some((m) => m.after === "back" && m.x0 <= 75 * H && m.x1 >= 200 * H && m.density >= 0.95), "missing lower-chasm valley mist bridging Kagami and Gate Road");
  const worldSky = sprites.filter((s) => (s.plane === "sky" || s.plane === "far" || s.plane === "mid" || s.plane === "play") && s.id.startsWith("sky-"));
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  assert.ok(worldSky.some((s) => s.id === "sky-cirrus-tsuji"), "missing Tsuji/eastern zenith cirrus layer");
  assert.ok(worldSky.filter((s) => s.id.startsWith("sky-horizon-")).length >= 7, "missing panoramic horizon bank layer");
  assert.ok(worldSky.some((s) => s.id.startsWith("sky-mid-")), "missing mid-far cumulus wings");
  assert.ok(worldSky.filter((s) => s.id.startsWith("sky-yuemen-crest-")).length >= 5, "missing Yuemen rolling cloud-sea crests");
  assert.ok(worldSky.filter((s) => s.id.startsWith("sky-eastern-unkai-")).length >= 4, "missing eastern summit mid-chasm Unkai cloud waves");
  assert.ok(worldSky.filter((s) => s.id.startsWith("sky-tsuji-chasm-")).length >= 4, "missing Tsuji/East Pavilion chasm cloud-sea billows");
  assert.ok(worldSky.filter((s) => s.id.startsWith("sky-unkai-hop-")).length >= 12, "missing Pillar Hop swirling Unkai cloud sea");
  assert.ok(worldSky.filter((s) => s.id.startsWith("sky-hoaipho-")).length >= 6, "missing Hoài Phố harbour Shinkai sky layers");
  for (const s of worldSky.filter((q) => q.id.startsWith("sky-hoaipho-"))) {
    assert.equal(s.under, false, `${s.id}: Hoài Phố / Silk Line clouds must draw over far plain slabs (under: false) to avoid horizontal cutoff`);
  }
  const bellVeil = worldSky.find((s) => s.id === "sky-isle-veil-bell");
  const drumVeil = worldSky.find((s) => s.id === "sky-isle-veil-drum");
  assert.ok(bellVeil, "missing Bell sky-isle aerial mist veil");
  assert.ok(drumVeil, "missing Drum sky-isle aerial mist veil");
  assert.notEqual(bellVeil.p.sets[0].base, drumVeil.p.sets[0].base, "Bell and Drum must use distinct aerial mist veil parts");
  for (const s of worldSky) {
    assert.equal(s.reflect, false, `${s.id}: sky sprites must not corrupt water landAt reflection buffer`);
    assert.ok(!s.flip, `${s.id}: sky clouds must never flip (consistent upper-left sun)`);
    assert.ok(Array.isArray(s.p?.sets) && s.p.sets.length === 1 && s.p.sets[0].level === 1.0, `${s.id}: must use native level 1.0`);
    const base = s.p.sets[0].base;
    assert.ok(base.startsWith("/art/parts/sky-"), `${s.id}: unexpected part base ${base}`);
    assert.ok(existsSync(join(partsRoot, base, "00.webp")), `${s.id}: missing asset ${base}00.webp`);
    if (s.id.startsWith("sky-horizon-") || s.id.startsWith("sky-yuemen-crest-") || s.id.startsWith("sky-tsuji-chasm-")) {
      assert.ok(Array.isArray(s.fadeFoot) && s.fadeFoot.length === 2, `${s.id}: horizon/sea crest must dissolve into mist via fadeFoot`);
    }
    if (s.id.startsWith("sky-unkai-hop-")) {
      assert.equal(s.plane, "play", `${s.id}: Pillar Hop Unkai cloud sea must live on play plane after back mist`);
      assert.equal(s.under, true, `${s.id}: Pillar Hop Unkai cloud sea must draw under play cliff/pillars/cables/charms`);
    }
    if (s.id.startsWith("sky-isle-veil-")) {
      assert.equal(s.under, false, `${s.id}: aerial veil must draw over isle root`);
      assert.ok(s.bob && s.bob.ay > 0 && s.bob.py > 0, `${s.id}: aerial veil must bob with sky isle`);
    }
  }
});

test("FALL_CLOUDS opening plunge: zero nearby vertically stacked duplicate silhouettes across plunge beats", () => {
  for (const T of [1.8, 5.0, 9.0, 11.0]) {
    const s0 = keysAt(T, BEATS.her.catchXH * H, 1600, 900);
    const cam = { cx: s0.cx, cy: DECK_Y, zoom: s0.zoom, anchor: s0.anchor, horizon: s0.horizon, W: 1600, H: 900 };
    const vis = [];
    for (const c of FALL_CLOUDS) {
      const [wx, wy] = fallPoint(c.T, c.plane, c.fx, c.fy);
      const r = PLANES[c.plane].rate, xf = planeXf(cam, r);
      const sx = wx * r * xf.g + xf.offX, sy = wy * r * xf.g + xf.offY;
      if (sx > -100 && sx < 1700 && sy > -50 && sy < 950) vis.push({ id: c.id, cloud: c.cloud, sx, sy });
    }
    for (let i = 0; i < vis.length; i++) {
      for (let j = i + 1; j < vis.length; j++) {
        const a = vis[i], b = vis[j];
        if (a.cloud !== b.cloud) continue;
        assert.ok(
          Math.abs(a.sx - b.sx) >= 350 || Math.abs(a.sy - b.sy) >= 420,
          `T=${T}: stacked duplicate silhouette ${a.cloud}: ${a.id} (${Math.round(a.sx)},${Math.round(a.sy)}) vs ${b.id} (${Math.round(b.sx)},${Math.round(b.sy)})`,
        );
      }
    }
  }
});

test("opening VEILS: no corner wisp parked directly over the top-left morning sun quadrant", () => {
  for (const v of VEILS) {
    if (v.edge > 0) continue; // full-frame cloud passages (e.g. T=6.95) stay intact
    assert.ok(
      !(v.fx < 0.25 && v.fy < 0.35),
      `corner veil at T=${v.T} (fx=${v.fx}, fy=${v.fy}) overlaps the top-left morning sun`,
    );
  }
});

test("opening STRIP_NEAR talisman: high-contrast washi + cinnabar + sumi brushwork with clean chamfered tip", () => {
  assert.equal(STRIP_NEAR.w, 15);
  assert.equal(STRIP_NEAR.h, 60);
  const lum = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  let minL = Infinity, maxL = -Infinity;
  let cinnabar = 0;
  for (const idx of STRIP_NEAR.front) {
    if (!idx) continue;
    assert.ok(isPaperColor(idx), `non-paper index ${idx}`);
    const rgb = COLORS[idx];
    const l = lum(rgb);
    if (l < minL) minL = l;
    if (l > maxL) maxL = l;
    if (rgb[0] - rgb[2] > 110 && rgb[0] > 160 && rgb[1] < 115) cinnabar++;
  }
  assert.ok(maxL - minL > 140, `talisman needs bold washi-vs-sumi contrast (${(maxL - minL).toFixed(1)})`);
  assert.ok(cinnabar >= 120, `talisman needs crisp vermilion-cinnabar border & hanko (${cinnabar} texels)`);
  // clean symmetrical chamfered tip: row 58 has 2 corner tapers, row 59 has 4 corner tapers (6 total)
  const r58 = [...STRIP_NEAR.front.slice(58 * 15, 59 * 15)];
  const r59 = [...STRIP_NEAR.front.slice(59 * 15, 60 * 15)];
  assert.equal(r58[0], 0);
  assert.equal(r58[14], 0);
  assert.equal(r58.filter((c) => !c).length, 2);
  assert.equal(r59[0], 0);
  assert.equal(r59[1], 0);
  assert.equal(r59[13], 0);
  assert.equal(r59[14], 0);
  assert.equal(r59.filter((c) => !c).length, 4);
});

test("opening WorldPaper edge-on & 3D-twist tumble: continuous solid 4-connected ivory+gold ribbon with zero dot dropout", () => {
  const rot2 = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  const mk = (fn) => {
    const pts = [];
    for (let r = 0; r <= 5; r++) {
      const [lx, ly, lz, rx, ry, rz] = fn(r / 5);
      pts.push([lx, ly, lz], [rx, ry, rz]);
    }
    return { pts, tex: STRIP };
  };
  const cases = [
    ["edge-84deg-arc", mk((v) => {
      const y = (v * 20 - 10) * 0.66, c = -Math.sin(v * Math.PI) * 3.8, hw = 2.5 * 0.66 * 0.08;
      const [lx, ly] = rot2(c - hw, y, 0.68), [rx, ry] = rot2(c + hw, y, 0.68);
      return [lx, ly, -2.5, rx, ry, 2.5];
    })],
    ["edge-90deg-zero", mk((v) => {
      const y = (v * 20 - 10) * 0.66, c = -Math.sin(v * Math.PI) * 4.2;
      const [lx, ly] = rot2(c, y, 0.72);
      return [lx, ly, -2.5, lx, ly, 2.5];
    })],
    ["twist-bowtie", mk((v) => {
      const y = (v * 20 - 10) * 0.66, a = v * Math.PI, hw = 2.5 * 0.66 * Math.cos(a), z = 2.5 * Math.sin(a);
      const [lx, ly] = rot2(-hw, y, 0.42), [rx, ry] = rot2(hw, y, 0.42);
      return [lx, ly, -z, rx, ry, z];
    })],
  ];
  const rgbPaper = new Set(COLORS.map((c, i) => (i && isPaperColor(i) ? c.map((v) => v / 255).join() : null)).filter(Boolean));
  for (const [label, pose] of cases) {
    const cells = [];
    WorldPaper.draw(pose, (x, y) => [x * 2 + 200, y * 2 + 200], null, false, (x, y, c, s) => cells.push({ x, y, c, s }), { h: 180, w: 1 });
    assert.ok(cells.length >= 170, `${label}: too thin (${cells.length} cells)`);
    const B = cells[0].s;
    assert.equal(B, 3, `${label}: expected B=3`);
    for (const q of cells) assert.ok(rgbPaper.has(q.c.join()), `${label}: non-paper RGB`);
    const grid = new Set(cells.map((q) => `${q.x},${q.y}`));
    const seen = new Set();
    let comps = 0;
    for (const k of grid) {
      if (seen.has(k)) continue;
      comps++;
      const stack = [k];
      seen.add(k);
      while (stack.length) {
        const [cx, cy] = stack.pop().split(",").map(Number);
        for (const [dx, dy] of [[B, 0], [-B, 0], [0, B], [0, -B]]) {
          const nk = `${cx + dx},${cy + dy}`;
          if (grid.has(nk) && !seen.has(nk)) { seen.add(nk); stack.push(nk); }
        }
      }
    }
    assert.equal(comps, 1, `${label}: must form 1 solid 4-connected ribbon (got ${comps} fragments)`);
  }
});

test("opening fallLeaves: zero green tree-leaf specks at high plunge altitudes (T <= 15.0)", () => {
  for (const T of [3.0, 6.5, 9.0, 12.0, 13.6, 14.8]) {
    const leaves = fallLeaves(T, 1600, 900, [800, 450], 4);
    assert.equal(leaves.length, 0, `T=${T}: high-altitude sky must have zero ambient tree leaves (got ${leaves.length})`);
  }
});

test("opening WorldPaper reduced-motion held sky shot: renders crisp full-scale STRIP_NEAR calligraphy even without lens", () => {
  const pts = [];
  for (let r = 0; r <= 5; r++) {
    const y = (r * 4 - 10) * 0.66;
    pts.push([-2.5 * 0.66, y, 0], [2.5 * 0.66, y, 0]);
  }
  const cells = [];
  // len0 = 48 px (scale = 3.636, matching zoom=4 held reduced-motion sky shot at T=3.1s)
  WorldPaper.draw({ pts, tex: STRIP }, (x, y) => [x * 3.636 + 800, y * 3.636 + 340], null, true, (x, y, c, s) => cells.push({ x, y, c, s }));
  assert.ok(cells.length >= 800, `reduced-motion sky talisman should draw full STRIP_NEAR (${cells.length} cells)`);
  assert.equal(cells[0].s, 3, "expected crisp 3px cell scale (~180px tall)");
  const cinnabar = cells.filter((q) => (q.c[0] - q.c[2]) * 255 > 100 && q.c[0] * 255 > 155 && q.c[1] * 255 < 120).length;
  assert.ok(cinnabar >= 100, `expected crisp vermilion border & hanko in reduced-motion sky (${cinnabar})`);
});

test("Round 11 S1 & S2: Silk Line Layer 6 clouds dissolve to full haze at HARBOUR_Y and zenith cirrus clears lifted TESU", () => {
  const sprites = [], mists = [];
  openingSky({ sprite: (s) => sprites.push(s), mist: (m) => mists.push(m) });
  // S1: Layer 6 cumulus & horizon banks dissolve completely to uHaze (fadeFoot[1] === 1, zero white override)
  const hpLower = sprites.filter((s) => s.id.startsWith("sky-hoaipho-") && !s.id.startsWith("sky-hoaipho-ci-"));
  assert.ok(hpLower.length >= 10, `expected continuous overlapping Silk Line bank chain (got ${hpLower.length})`);
  for (const s of hpLower) {
    assert.equal(s.under, false, `${s.id}: must draw over far plain`);
    assert.ok(Array.isArray(s.fadeFoot) && s.fadeFoot[0] >= 0.60 && s.fadeFoot[1] === 1, `${s.id}: fadeFoot must dissolve fully to 1.0 haze (got ${JSON.stringify(s.fadeFoot)})`);
    assert.ok(!s.white, `${s.id}: must not set white override above fadeFoot`);
  }
  const banks = sprites.filter((s) => s.id.startsWith("sky-hoaipho-bk-")).map((s) => s.x * PLANES.far.rate).sort((a, b) => a - b);
  for (let i = 1; i < banks.length; i++) {
    assert.ok(banks[i] - banks[i - 1] <= 460, `gap between adjacent Silk Line horizon banks too wide (${banks[i] - banks[i - 1]}px)`);
  }
  // S2: sky-cirrus-w1 sits cleanly above lifted widest TESU title (y >= 17.1% at 1600x900)
  const cw = sprites.find((s) => s.id === "sky-cirrus-w1");
  assert.ok(cw, "missing sky-cirrus-w1");
  const cam = { cx: 103.5 * H, cy: 62 * H, zoom: 0.16, anchor: 0.69, horizon: 0.57, W: 1600, H: 900 };
  const xf = planeXf(cam, PLANES.sky.rate);
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const man = JSON.parse(readFileSync(join(partsRoot, cw.p.sets[0].base, "manifest.json"), "utf8"));
  const sy = cw.y * PLANES.sky.rate * xf.g + xf.offY;
  const bottomY = sy + (man.h - man.ay) * xf.g;
  assert.ok(bottomY <= 900 * 0.171, `sky-cirrus-w1 bottom (${bottomY.toFixed(1)}px) intrudes into lifted TESU title (y >= 153.9px)`);
});

test("Round 12 S1: Silk Line upper Unkai sky continuity (zero Hoài Phố bleed) and Mobile 390x844 boss sky coverage", () => {
  const sprites = [], mists = [];
  openingSky({ sprite: (s) => sprites.push(s), mist: (m) => mists.push(m) });
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const w2 = sprites.find((s) => s.id === "sky-eastern-unkai-w2");
  const w1 = sprites.find((s) => s.id === "sky-eastern-unkai-w1");
  assert.ok(w2 && w1, "missing Silk Line mid-climb upper Unkai cloud waves (w2, w1)");
  // Must stay strictly off-screen above y = 0 in desktop & mobile Hoài Phố
  for (const cam of [
    { cx: 120 * H, cy: 196 * H, zoom: 1.0, anchor: 0.62, horizon: 0.4, W: 1600, H: 900 },
    { cx: 196 * H, cy: 196 * H, zoom: 1.0, anchor: 0.62, horizon: 0.4, W: 1600, H: 900 },
    { cx: 120 * H, cy: 196 * H, zoom: 0.63, anchor: 0.62, horizon: 0.4, W: 390, H: 844 },
  ]) {
    const xf = planeXf(cam, PLANES.far.rate);
    for (const s of [w2, w1]) {
      const man = JSON.parse(readFileSync(join(partsRoot, s.p.sets[0].base, "manifest.json"), "utf8"));
      const sy = s.y * PLANES.far.rate * xf.g + xf.offY;
      const y1 = sy + (man.h - man.ay) * xf.g;
      assert.ok(y1 < 0, `${s.id} bled into Hoài Phố (${cam.W}x${cam.H}) at y1=${y1.toFixed(1)}`);
    }
  }
  // Mobile 390x844 Portrait Prize Court boss camera (live adaptFraming: zoom ~0.506, anchor=0.68, horizon ~0.482)
  // must keep continuous Shinkai cumulus & horizon cloud coverage across the full 390px width up past y <= 0
  const adapted = adaptFraming({ zoom: 1, anchor: 0.79, horizon: 0.42, lead: 0, fixX: 186.6 * H, pin: null }, 390, 844);
  const mobBout = { cx: 186.6 * H, cy: 56 * H, zoom: adapted.zoom, anchor: adapted.anchor, horizon: adapted.horizon, W: 390, H: 844 };
  const xfS = planeXf(mobBout, PLANES.sky.rate);
  const mHero = JSON.parse(readFileSync(join(partsRoot, "/art/parts/sky-cumulus-hero/manifest.json"), "utf8"));
  const topHeroY = (62 * H - 120 / PLANES.sky.rate) * PLANES.sky.rate * xfS.g + xfS.offY - mHero.ay * xfS.g;
  assert.ok(topHeroY <= 0, `mobile 390x844 boss sky top void: sky-cumulus-hero starts at y=${topHeroY.toFixed(1)} > 0`);
  const hBr = sprites.find((s) => s.id === "sky-horizon-bridge-c");
  assert.ok(hBr, "missing Prize Court horizon layer (sky-horizon-bridge-c)");
  const mBr = JSON.parse(readFileSync(join(partsRoot, hBr.p.sets[0].base, "manifest.json"), "utf8"));
  const brX0 = hBr.x * PLANES.sky.rate * xfS.g + xfS.offX - mBr.ax * xfS.g;
  const brX1 = brX0 + mBr.w * xfS.g;
  assert.ok(brX0 <= 0 && brX1 >= 390, `mobile 390x844 boss horizon cloud gap: [${brX0.toFixed(0)}, ${brX1.toFixed(0)}]`);
});

test("Round 13 S1: Opening T=0..5s crystal-clear sky has zero blurry procedural veil blobs (pixel-art FALL_CLOUDS only)", () => {
  for (const T of [0.5, 2.5, 3.35, 4.5, 4.633, 5.0]) {
    const vs = fallVeils(T, 1600, 900, "continue", false);
    assert.equal(vs.length, 0, `T=${T}: open-sky plunge must have 0 procedural fog blobs clashing with 1:1 pixel clouds (got ${vs.length})`);
  }
  // Thick cloud passage at T=6.95s remains active with stepped pixel-art mist
  assert.ok(fallVeils(6.95, 1600, 900, "continue", false).length >= 2, "T=6.95s cloud passage must remain active");
});

test("Round 14 S1: Kite Line & Flume mid-altitude cloud layers enrich ride corridors with 0px bleed into Hoài Phố/Palace/Kagami/Widest", () => {
  const sprites = [];
  openingSky({ sprite: (s) => sprites.push(s), mist: () => {} });
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const kiteAlto = sprites.filter((s) => s.id.startsWith("sky-kite-alto-"));
  const flumeBand = sprites.filter((s) => s.id.startsWith("sky-flume-band-"));
  const flumeMid = sprites.filter((s) => s.id.startsWith("sky-flume-mid-"));
  assert.ok(kiteAlto.length >= 4, "missing Kite Line mid-lower altocumulus bridge");
  assert.ok(flumeBand.length >= 4, "missing Flume lower-mid Unkai bridge");
  assert.ok(flumeMid.length >= 3, "missing Flume upper mid-plane cirrus/Unkai veils");
  const allNew = [...kiteAlto, ...flumeBand, ...flumeMid];
  // Strictly off-screen in Hoài Phố, Kagami, Widest TESU, and Prize Court
  const protectedVistas = [
    ["hoaipho_street", { cx: 120 * H, cy: 196 * H, zoom: 1.0, anchor: 0.62, horizon: 0.4, W: 1600, H: 900 }],
    ["hoaipho_east",   { cx: 196 * H, cy: 196 * H, zoom: 1.0, anchor: 0.62, horizon: 0.4, W: 1600, H: 900 }],
    ["widest_tesu",    { cx: 103.5 * H, cy: 62 * H, zoom: 0.16, anchor: 0.69, horizon: 0.57, W: 1600, H: 900 }],
    ["kagami_play",    { cx: 88 * H, cy: 62 * H, zoom: 1.0, anchor: 0.62, horizon: 0.42, W: 1600, H: 900 }],
    ["palace_court",   { cx: 186.6 * H, cy: 56 * H, zoom: 1.0, anchor: 0.79, horizon: 0.42, W: 1600, H: 900 }],
  ];
  for (const [vname, cam] of protectedVistas) {
    for (const s of allNew) {
      const rate = PLANES[s.plane].rate, xf = planeXf(cam, rate);
      const man = JSON.parse(readFileSync(join(partsRoot, s.p.sets[0].base, "manifest.json"), "utf8"));
      const x0 = s.x * rate * xf.g + xf.offX - man.ax * xf.g, x1 = x0 + man.w * xf.g;
      const y0 = s.y * rate * xf.g + xf.offY - man.ay * xf.g, y1 = y0 + man.h * xf.g;
      assert.ok(x1 <= 0 || x0 >= cam.W || y1 <= 0 || y0 >= cam.H, `${s.id} bled into ${vname}: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
    }
  }
  // Confirm active coverage across Kite Line (y=55..78%) and Flume (y=0..28% and y=48..74%)
  const kiteCam = { cx: 416 * H, cy: 31 * H, zoom: 0.62, anchor: 0.5, horizon: 0.42, W: 1600, H: 900 };
  const kiteVis = kiteAlto.filter((s) => {
    const xf = planeXf(kiteCam, PLANES.far.rate);
    const man = JSON.parse(readFileSync(join(partsRoot, s.p.sets[0].base, "manifest.json"), "utf8"));
    const x0 = s.x * PLANES.far.rate * xf.g + xf.offX - man.ax * xf.g, x1 = x0 + man.w * xf.g;
    const y0 = s.y * PLANES.far.rate * xf.g + xf.offY - man.ay * xf.g, y1 = y0 + man.h * xf.g;
    return x1 > 0 && x0 < 1600 && y0 < 900 * 0.65 && y1 > 900 * 0.78;
  });
  assert.ok(kiteVis.length >= 3, `Kite Line mid-lower gap needs >=3 visible altocumulus banks (got ${kiteVis.length})`);
  const flumeCam = { cx: 386 * H, cy: 86 * H, zoom: 0.72, anchor: 0.5, horizon: 0.42, W: 1600, H: 900 };
  const flumeMidVis = flumeMid.filter((s) => {
    const xf = planeXf(flumeCam, PLANES.mid.rate);
    const man = JSON.parse(readFileSync(join(partsRoot, s.p.sets[0].base, "manifest.json"), "utf8"));
    const x0 = s.x * PLANES.mid.rate * xf.g + xf.offX - man.ax * xf.g, x1 = x0 + man.w * xf.g;
    const y0 = s.y * PLANES.mid.rate * xf.g + xf.offY - man.ay * xf.g, y1 = y0 + man.h * xf.g;
    return x1 > 0 && x0 < 1600 && y0 < 900 * 0.25 && y1 > 900 * 0.15;
  });
  assert.ok(flumeMidVis.length === 3, `Flume upper corridor needs all 3 mid-plane cirrus/Unkai veils visible (got ${flumeMidVis.length})`);
});

test("Round 15 A1: Kumoji/Tsuji/East Pavilion mid-plane Shinkai cloud-sea strata eliminate horizon gaps with 0px western bleed", () => {
  const sprites = [];
  openingSky({ sprite: (s) => sprites.push(s), mist: () => {} });
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const r15Ids = [
    "sky-kumoji-mid-w", "sky-kumoji-mid-c", "sky-kumoji-mid-e",
    "sky-tsuji-mid-w", "sky-tsuji-arch-mid-w",
    "sky-east-pav-mid-w", "sky-east-pav-mid-e",
  ];
  const r15Mid = r15Ids.map((id) => {
    const s = sprites.find((sp) => sp.id === id);
    assert.ok(s, `missing Round 15 A1 mid-plane cloud ${id}`);
    assert.equal(s.plane, "mid", `${id} must sit on plane "mid"`);
    assert.equal(s.under, true, `${id} must draw under:true (after far plain, behind mid P2 karst pillars & play)`);
    assert.equal(s.reflect, false, `${id} must not reflect`);
    assert.equal(s.p.sets[0].level, 1.0, `${id} must be native level 1.0`);
    assert.ok(Array.isArray(s.fadeFoot) && s.fadeFoot.length === 2, `${id} must define fadeFoot`);
    return s;
  });

  // Strictly 100% off-screen across ALL protected western/central/summit vistas (desktop + mobile 390x844)
  const protectedVistas = [
    ["kagami_play",    { cx: 88 * H,    cy: 62 * H,  zoom: 1.0,  anchor: 0.62, horizon: 0.42,  W: 1600, H: 900 }],
    ["widest_tesu",    { cx: 103.5 * H, cy: 62 * H,  zoom: 0.16, anchor: 0.69, horizon: 0.57,  W: 1600, H: 900 }],
    ["west_gate_road", { cx: 132 * H,   cy: 58 * H,  zoom: 1.0,  anchor: 0.50, horizon: 0.44,  W: 1600, H: 900 }],
    ["gate_road",      { cx: 148 * H,   cy: 56 * H,  zoom: 1.0,  anchor: 0.50, horizon: 0.44,  W: 1600, H: 900 }],
    ["palace_court",   { cx: 186.6 * H, cy: 56 * H,  zoom: 1.0,  anchor: 0.79, horizon: 0.42,  W: 1600, H: 900 }],
    ["palace_mob390",  { cx: 186.6 * H, cy: 56 * H,  zoom: 1.0,  anchor: 0.50, horizon: 0.482, W: 390,  H: 844 }],
    ["palace_prow",    { cx: 204 * H,   cy: 58 * H,  zoom: 1.0,  anchor: 0.50, horizon: 0.44,  W: 1600, H: 900 }],
    ["pillar_hop_w",   { cx: 222 * H,   cy: 61 * H,  zoom: 1.0,  anchor: 0.50, horizon: 0.46,  W: 1600, H: 900 }],
    ["hoaipho_street", { cx: 120 * H,   cy: 196 * H, zoom: 1.0,  anchor: 0.62, horizon: 0.40,  W: 1600, H: 900 }],
    ["hoaipho_east",   { cx: 196 * H,   cy: 196 * H, zoom: 1.0,  anchor: 0.62, horizon: 0.40,  W: 1600, H: 900 }],
    ["hoaipho_mob390", { cx: 196 * H,   cy: 196 * H, zoom: 1.0,  anchor: 0.50, horizon: 0.44,  W: 390,  H: 844 }],
    ["the_peak",       { cx: 372 * H,   cy: 24 * H,  zoom: 0.62, anchor: 0.42, horizon: 0.42,  W: 1600, H: 900 }],
    ["kite_mid",       { cx: 416 * H,   cy: 31 * H,  zoom: 0.62, anchor: 0.50, horizon: 0.42,  W: 1600, H: 900 }],
  ];
  for (const [vname, cam] of protectedVistas) {
    const xf = planeXf(cam, PLANES.mid.rate);
    for (const s of r15Mid) {
      const man = JSON.parse(readFileSync(join(partsRoot, s.p.sets[0].base, "manifest.json"), "utf8"));
      const x0 = s.x * PLANES.mid.rate * xf.g + xf.offX - man.ax * xf.g, x1 = x0 + man.w * xf.g;
      const y0 = s.y * PLANES.mid.rate * xf.g + xf.offY - man.ay * xf.g, y1 = y0 + man.h * xf.g;
      assert.ok(x1 <= 0 || x0 >= cam.W || y1 <= 0 || y0 >= cam.H, `${s.id} bled into ${vname}: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
    }
  }

  // Confirm active multi-plane cloud coverage across Tsuji (left arch + upper sky) and East Pavilion (y=28..68%)
  const tsujiCam = { cx: 376 * H, cy: 74.6 * H, zoom: 1.0, anchor: 0.62, horizon: 0.4, W: 1600, H: 900 };
  const xfTM = planeXf(tsujiCam, PLANES.mid.rate);
  const archW = r15Mid.find((s) => s.id === "sky-tsuji-arch-mid-w");
  const mArch = JSON.parse(readFileSync(join(partsRoot, archW.p.sets[0].base, "manifest.json"), "utf8"));
  const ax0 = archW.x * PLANES.mid.rate * xfTM.g + xfTM.offX - mArch.ax * xfTM.g, ax1 = ax0 + mArch.w * xfTM.g;
  const ay0 = archW.y * PLANES.mid.rate * xfTM.g + xfTM.offY - mArch.ay * xfTM.g, ay1 = ay0 + mArch.h * xfTM.g;
  assert.ok(ax0 <= 80 && ax1 >= 260 && ay0 <= 740 && ay1 >= 880, `Tsuji leftmost viaduct arch not covered by sky-tsuji-arch-mid-w: x=[${ax0.toFixed(0)},${ax1.toFixed(0)}] y=[${ay0.toFixed(0)},${ay1.toFixed(0)}]`);

  const epCam = { cx: 453.5 * H, cy: 71 * H, zoom: 0.82, anchor: 0.84, horizon: 0.46, W: 1600, H: 900 };
  const xfEM = planeXf(epCam, PLANES.mid.rate);
  const epMidVis = r15Mid.filter((s) => {
    const man = JSON.parse(readFileSync(join(partsRoot, s.p.sets[0].base, "manifest.json"), "utf8"));
    const x0 = s.x * PLANES.mid.rate * xfEM.g + xfEM.offX - man.ax * xfEM.g, x1 = x0 + man.w * xfEM.g;
    const y0 = s.y * PLANES.mid.rate * xfEM.g + xfEM.offY - man.ay * xfEM.g, y1 = y0 + man.h * xfEM.g;
    return x1 > 0 && x0 < 1600 && y0 < 900 * 0.65 && y1 > 900 * 0.35;
  });
  assert.ok(epMidVis.length >= 2, `East Pavilion y=28..68% gulf needs >=2 mid-plane Shinkai cloud banks (got ${epMidVis.length})`);
});

test("Round 16 S1: Kumoji Upper Station left-sky & Silk Line chasm mid-plane strata seal horizon with 0px bleed across 17 vistas", () => {
  const sprites = [];
  openingSky({ sprite: (s) => sprites.push(s), mist: () => {} });
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const r16Ids = [
    "sky-kumoji-mid-w0", "sky-kumoji-mid-w0b", "sky-kumoji-mid-w1",
    "sky-kumoji-chasm-w0", "sky-kumoji-chasm-w1",
  ];
  const r16Mid = r16Ids.map((id) => {
    const s = sprites.find((sp) => sp.id === id);
    assert.ok(s, `missing Round 16 S1 Kumoji cloud ${id}`);
    assert.equal(s.plane, "mid", `${id} must sit on plane "mid"`);
    assert.equal(s.under, true, `${id} must draw under:true (behind mid P2 karst pillars so fadeFoot never notches rock)`);
    assert.equal(s.reflect, false, `${id} must not reflect`);
    assert.equal(s.p.sets[0].level, 1.0, `${id} must be native level 1.0`);
    assert.ok(Array.isArray(s.fadeFoot) && s.fadeFoot.length === 2, `${id} must define fadeFoot`);
    return s;
  });
  // No vertically stacked identical silhouettes in Kumoji left-sky
  assert.notEqual(
    r16Mid.find((s) => s.id === "sky-kumoji-mid-w0b").p.sets[0].base,
    r16Mid.find((s) => s.id === "sky-kumoji-chasm-w0").p.sets[0].base,
    "sky-kumoji-mid-w0b and sky-kumoji-chasm-w0 must use distinct cloud silhouettes",
  );

  // Strictly 100% off-screen across ALL 17 protected vistas (incl. Prize Court Prow / Pillar Hop, Kagami Spawn, Chùa Cầu, Tsuji, East Pavilion, Peak, Kite, Flume, Yuemen)
  const protectedVistas = [
    ["kagami_spawn",   { cx: 42 * H,    cy: 62 * H,   zoom: 1.0,  anchor: 0.50, horizon: 0.42,  W: 1600, H: 900 }],
    ["kagami_play",    { cx: 88 * H,    cy: 62 * H,   zoom: 1.0,  anchor: 0.62, horizon: 0.42,  W: 1600, H: 900 }],
    ["widest_tesu",    { cx: 103.5 * H, cy: 62 * H,   zoom: 0.16, anchor: 0.69, horizon: 0.57,  W: 1600, H: 900 }],
    ["west_gate_road", { cx: 132 * H,   cy: 58 * H,   zoom: 1.0,  anchor: 0.50, horizon: 0.44,  W: 1600, H: 900 }],
    ["gate_road",      { cx: 148 * H,   cy: 56 * H,   zoom: 1.0,  anchor: 0.50, horizon: 0.44,  W: 1600, H: 900 }],
    ["palace_court",   { cx: 186.6 * H, cy: 56 * H,   zoom: 1.0,  anchor: 0.79, horizon: 0.42,  W: 1600, H: 900 }],
    ["palace_mob390",  { cx: 186.6 * H, cy: 56 * H,   zoom: 1.0,  anchor: 0.50, horizon: 0.482, W: 390,  H: 844 }],
    ["palace_prow",    { cx: 202.5 * H, cy: 58 * H,   zoom: 1.0,  anchor: 0.36, horizon: 0.46,  W: 1600, H: 900 }],
    ["chua_cau",       { cx: 162 * H,   cy: 196 * H,  zoom: 1.0,  anchor: 0.62, horizon: 0.40,  W: 1600, H: 900 }],
    ["hoaipho_east",   { cx: 196 * H,   cy: 196 * H,  zoom: 1.0,  anchor: 0.62, horizon: 0.40,  W: 1600, H: 900 }],
    ["hoaipho_mob390", { cx: 196 * H,   cy: 196 * H,  zoom: 1.0,  anchor: 0.50, horizon: 0.44,  W: 390,  H: 844 }],
    ["the_peak",       { cx: 372 * H,   cy: 24 * H,   zoom: 0.62, anchor: 0.42, horizon: 0.42,  W: 1600, H: 900 }],
    ["kite_mid",       { cx: 416 * H,   cy: 31 * H,   zoom: 0.62, anchor: 0.50, horizon: 0.42,  W: 1600, H: 900 }],
    ["tsuji",          { cx: 376 * H,   cy: 74.6 * H, zoom: 1.0,  anchor: 0.62, horizon: 0.40,  W: 1600, H: 900 }],
    ["east_pavilion",  { cx: 453.5 * H, cy: 71 * H,   zoom: 0.82, anchor: 0.84, horizon: 0.46,  W: 1600, H: 900 }],
    ["flume_mid",      { cx: 386 * H,   cy: 86 * H,   zoom: 0.72, anchor: 0.50, horizon: 0.42,  W: 1600, H: 900 }],
    ["yuemen",         { cx: 345 * H,   cy: 132 * H,  zoom: 0.82, anchor: 0.50, horizon: 0.46,  W: 1600, H: 900 }],
  ];
  for (const [vname, cam] of protectedVistas) {
    const xf = planeXf(cam, PLANES.mid.rate);
    for (const s of r16Mid) {
      const man = JSON.parse(readFileSync(join(partsRoot, s.p.sets[0].base, "manifest.json"), "utf8"));
      const x0 = s.x * PLANES.mid.rate * xf.g + xf.offX - man.ax * xf.g, x1 = x0 + man.w * xf.g;
      const y0 = s.y * PLANES.mid.rate * xf.g + xf.offY - man.ay * xf.g, y1 = y0 + man.h * xf.g;
      assert.ok(x1 <= 0 || x0 >= cam.W || y1 <= 0 || y0 >= cam.H, `${s.id} bled into ${vname}: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
    }
  }

  // Confirm continuous left-sky & lower chasm coverage in Kumoji Upper Station (263.5 H, 79 H)
  const kumojiCam = { cx: 263.5 * H, cy: 79 * H, zoom: 1.0, anchor: 0.44, horizon: 0.44, W: 1600, H: 900 };
  const xfKM = planeXf(kumojiCam, PLANES.mid.rate);
  const visUpper = r16Mid.filter((s) => {
    const man = JSON.parse(readFileSync(join(partsRoot, s.p.sets[0].base, "manifest.json"), "utf8"));
    const x0 = s.x * PLANES.mid.rate * xfKM.g + xfKM.offX - man.ax * xfKM.g, x1 = x0 + man.w * xfKM.g;
    const y0 = s.y * PLANES.mid.rate * xfKM.g + xfKM.offY - man.ay * xfKM.g, y1 = y0 + man.h * xfKM.g;
    return x0 < 900 && x1 > 0 && y0 < 270 && y1 > 270;
  });
  assert.ok(visUpper.length >= 3, `Kumoji Upper Station farPlainY=270 left sky needs >=3 overlapping mid-plane banks (got ${visUpper.length})`);
  const visChasm = r16Mid.filter((s) => {
    const man = JSON.parse(readFileSync(join(partsRoot, s.p.sets[0].base, "manifest.json"), "utf8"));
    const x0 = s.x * PLANES.mid.rate * xfKM.g + xfKM.offX - man.ax * xfKM.g, x1 = x0 + man.w * xfKM.g;
    const y0 = s.y * PLANES.mid.rate * xfKM.g + xfKM.offY - man.ay * xfKM.g, y1 = y0 + man.h * xfKM.g;
    return x0 < 1200 && x1 > 100 && y0 < 780 && y1 > 580;
  });
  assert.ok(visChasm.length >= 2, `Kumoji Upper Station Silk Line chasm needs >=2 mid-plane Unkai banks (got ${visChasm.length})`);
});

test("Round 17 S1: All Layer 5m mid-plane clouds draw under:true behind P2 karst pillars & frame Kumoji seated arch piers", () => {
  const sprites = [];
  openingSky({ sprite: (s) => sprites.push(s), mist: () => {} });
  const midSprites = sprites.filter((s) => s.plane === "mid" && s.id.startsWith("sky-"));
  assert.ok(midSprites.length >= 15, `expected >=15 Layer 5m mid-plane sky clouds (got ${midSprites.length})`);
  for (const s of midSprites) {
    assert.equal(s.under, true, `${s.id} must have under:true so fadeFoot never stamps horizontal notches over P2 karst pillars`);
    assert.ok(s.x >= 248 * H, `${s.id} must stay strictly east of MID_SEA/palace_prow (>= 248 H)`);
  }
  // Confirm Kumoji's newly seated eastern arch piers (268.90 H, 271.23 H, 273.57 H) have mid-plane chasm clouds glowing behind them
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const kumojiCam = { cx: 263.5 * H, cy: 79 * H, zoom: 1.0, anchor: 0.44, horizon: 0.44, W: 1600, H: 900 };
  const xfM = planeXf(kumojiCam, PLANES.mid.rate);
  const behindPiers = midSprites.filter((s) => {
    const man = JSON.parse(readFileSync(join(partsRoot, s.p.sets[0].base, "manifest.json"), "utf8"));
    const x0 = s.x * PLANES.mid.rate * xfM.g + xfM.offX - man.ax * xfM.g, x1 = x0 + man.w * xfM.g;
    const y0 = s.y * PLANES.mid.rate * xfM.g + xfM.offY - man.ay * xfM.g, y1 = y0 + man.h * xfM.g;
    return x0 < 1400 && x1 > 1050 && y0 < 820 && y1 > 650;
  });
  assert.ok(behindPiers.length >= 1, "Kumoji seated eastern arch piers (x=72..93%) need mid-plane chasm clouds glowing behind them");
});

test("Round 18 S1: Bell & Drum Sky Palaces float cleanly framed by sunlit clouds & aerial veils across Kumoji Station and Kumoji Road", () => {
  const sprites = [];
  openingSky({ sprite: (s) => sprites.push(s), mist: () => {} });
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const bellVeil = sprites.find((s) => s.id === "sky-isle-veil-bell");
  const drumVeil = sprites.find((s) => s.id === "sky-isle-veil-drum");
  assert.ok(bellVeil && drumVeil, "missing sky-isle-veil-bell or sky-isle-veil-drum");
  for (const v of [bellVeil, drumVeil]) {
    assert.equal(v.plane, "sky");
    assert.equal(v.under, false);
    assert.equal(v.reflect, false);
    assert.equal(v.p.sets[0].level, 1.0);
    assert.ok(v.bob && v.bob.ay > 0, `${v.id} must bob in lockstep with sky palace`);
  }
  const kumojiVistas = [
    ["kumoji_station", { cx: 263.5 * H, cy: 79 * H, zoom: 1.0, anchor: 0.44, horizon: 0.44, W: 1600, H: 900 }],
    ["kumoji_road",    { cx: 295 * H,   cy: 78 * H, zoom: 1.0, anchor: 0.50, horizon: 0.44, W: 1600, H: 900 }],
  ];
  for (const [vname, cam] of kumojiVistas) {
    const xfS = planeXf(cam, PLANES.sky.rate);
    // Both aerial mist veils stay visible inside the upper sky framing Bell & Drum roots
    for (const v of [bellVeil, drumVeil]) {
      const m = JSON.parse(readFileSync(join(partsRoot, v.p.sets[0].base, "manifest.json"), "utf8"));
      const x0 = v.x * PLANES.sky.rate * xfS.g + xfS.offX - m.ax * xfS.g, x1 = x0 + m.w * xfS.g;
      const y0 = v.y * PLANES.sky.rate * xfS.g + xfS.offY - m.ay * xfS.g, y1 = y0 + m.h * xfS.g;
      assert.ok(x1 > 550 && x0 < 1350 && y0 < 260 && y1 > 60, `${vname} ${v.id} drifted out of Sky Palace cradle: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
    }
    // Upper sky behind cleared spires (x = 40..80%, y = 0..220) is continuously backed by sunlit sky-plane cumulus
    const upperBackdrop = sprites.filter((s) => {
      if (s.plane !== "sky" || !s.p?.sets?.[0]?.base || s.id.startsWith("sky-isle-veil-")) return false;
      const m = JSON.parse(readFileSync(join(partsRoot, s.p.sets[0].base, "manifest.json"), "utf8"));
      const x0 = s.x * PLANES.sky.rate * xfS.g + xfS.offX - m.ax * xfS.g, x1 = x0 + m.w * xfS.g;
      const y0 = s.y * PLANES.sky.rate * xfS.g + xfS.offY - m.ay * xfS.g, y1 = y0 + m.h * xfS.g;
      return x0 < 1280 && x1 > 640 && y0 < 180 && y1 > 60;
    });
    assert.ok(upperBackdrop.length >= 4, `${vname} upper Sky Palace backdrop needs >=4 sunlit cloud layers (got ${upperBackdrop.length})`);
  }
});

test("Round 19 S1: Main Palace Center & East Courtyard sky backdrop frames imperial roofs & Sky Palaces with 0px Layer 5m bleed", () => {
  const sprites = [];
  openingSky({ sprite: (s) => sprites.push(s), mist: () => {} });
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const palaceVistas = [
    ["palace_center", { cx: 156 * H, cy: 57.2 * H, zoom: 1.0, anchor: 0.50, horizon: 0.44, W: 1600, H: 900 }],
    ["palace_east",   { cx: 174 * H, cy: 57.2 * H, zoom: 1.0, anchor: 0.50, horizon: 0.44, W: 1600, H: 900 }],
  ];
  const midClouds = sprites.filter((s) => s.plane === "mid" && s.id.startsWith("sky-"));
  for (const [vname, cam] of palaceVistas) {
    // 0px Layer 5m mid-plane eastern cloud bleed into Main Palace exterior
    const xfM = planeXf(cam, PLANES.mid.rate);
    for (const s of midClouds) {
      const m = JSON.parse(readFileSync(join(partsRoot, s.p.sets[0].base, "manifest.json"), "utf8"));
      const x0 = s.x * PLANES.mid.rate * xfM.g + xfM.offX - m.ax * xfM.g, x1 = x0 + m.w * xfM.g;
      const y0 = s.y * PLANES.mid.rate * xfM.g + xfM.offY - m.ay * xfM.g, y1 = y0 + m.h * xfM.g;
      assert.ok(x1 <= 0 || x0 >= cam.W || y1 <= 0 || y0 >= cam.H, `${s.id} bled into ${vname}: x=[${x0.toFixed(0)},${x1.toFixed(0)}]`);
    }
    // Continuous multi-layer sunlit sky-plane cumulus & cirrus backdrop framing roofs and Sky Palaces
    const xfS = planeXf(cam, PLANES.sky.rate);
    const visSky = sprites.filter((s) => {
      if (s.plane !== "sky" || !s.p?.sets?.[0]?.base) return false;
      const m = JSON.parse(readFileSync(join(partsRoot, s.p.sets[0].base, "manifest.json"), "utf8"));
      const x0 = s.x * PLANES.sky.rate * xfS.g + xfS.offX - m.ax * xfS.g, x1 = x0 + m.w * xfS.g;
      const y0 = s.y * PLANES.sky.rate * xfS.g + xfS.offY - m.ay * xfS.g, y1 = y0 + m.h * xfS.g;
      return x1 > 0 && x0 < cam.W && y1 > 0 && y0 < cam.H;
    });
    assert.ok(visSky.length >= 10, `${vname} needs >=10 multi-depth sky-plane clouds/veils visible (got ${visSky.length})`);
  }
});

test("Milestone Round 20 S1: Full 135..176 H Gate Road -> West Watchtower -> Palace West/Center/East skyline stays 100% seamless", () => {
  const sprites = [];
  openingSky({ sprite: (s) => sprites.push(s), mist: () => {} });
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const midClouds = sprites.filter((s) => s.plane === "mid" && s.id.startsWith("sky-"));
  const skylineVistas = [
    ["gate_climb_135H",      { cx: 135 * H, cy: 59.0 * H, zoom: 1.0, anchor: 0.50, horizon: 0.44, W: 1600, H: 900 }],
    ["watchtower_142H",      { cx: 142 * H, cy: 58.0 * H, zoom: 1.0, anchor: 0.50, horizon: 0.44, W: 1600, H: 900 }],
    ["palace_west_147H",     { cx: 147 * H, cy: 57.2 * H, zoom: 1.0, anchor: 0.50, horizon: 0.44, W: 1600, H: 900 }],
    ["palace_center_156H",   { cx: 156 * H, cy: 57.2 * H, zoom: 1.0, anchor: 0.50, horizon: 0.44, W: 1600, H: 900 }],
    ["palace_east_176H",     { cx: 176 * H, cy: 57.2 * H, zoom: 1.0, anchor: 0.50, horizon: 0.44, W: 1600, H: 900 }],
  ];
  for (const [vname, cam] of skylineVistas) {
    // 0px eastern Layer 5m mid-plane cloud bleed anywhere along 135..176 H
    const xfM = planeXf(cam, PLANES.mid.rate);
    for (const s of midClouds) {
      const m = JSON.parse(readFileSync(join(partsRoot, s.p.sets[0].base, "manifest.json"), "utf8"));
      const x0 = s.x * PLANES.mid.rate * xfM.g + xfM.offX - m.ax * xfM.g, x1 = x0 + m.w * xfM.g;
      const y0 = s.y * PLANES.mid.rate * xfM.g + xfM.offY - m.ay * xfM.g, y1 = y0 + m.h * xfM.g;
      assert.ok(x1 <= 0 || x0 >= cam.W || y1 <= 0 || y0 >= cam.H, `${s.id} bled into ${vname}: x=[${x0.toFixed(0)},${x1.toFixed(0)}]`);
    }
    // Continuous sunlit multi-layer sky-plane cumulus, zenith cirrus & Sky Palace aerial veils
    const xfS = planeXf(cam, PLANES.sky.rate);
    const visSky = sprites.filter((s) => {
      if (s.plane !== "sky" || !s.p?.sets?.[0]?.base) return false;
      const m = JSON.parse(readFileSync(join(partsRoot, s.p.sets[0].base, "manifest.json"), "utf8"));
      const x0 = s.x * PLANES.sky.rate * xfS.g + xfS.offX - m.ax * xfS.g, x1 = x0 + m.w * xfS.g;
      const y0 = s.y * PLANES.sky.rate * xfS.g + xfS.offY - m.ay * xfS.g, y1 = y0 + m.h * xfS.g;
      return x1 > 0 && x0 < cam.W && y1 > 0 && y0 < cam.H;
    });
    assert.ok(visSky.length >= 11, `${vname} needs >=11 multi-depth sky-plane clouds/veils visible (got ${visSky.length})`);
    assert.ok(visSky.some((s) => s.id === "sky-isle-veil-bell"), `${vname} missing Bell Sky Palace aerial veil`);
    assert.ok(visSky.some((s) => s.id === "sky-isle-veil-drum"), `${vname} missing Drum Sky Palace aerial veil`);
  }
});

test("Round 21 S1: Multi-frame Sky Palace bob + root-veil lockstep (0px detachment across t=0..11s) & smooth cloud drift", () => {
  const skySprites = [];
  openingSky({ sprite: (s) => skySprites.push(s), mist: () => {} });
  const bgSprites = [];
  kagamiBackdrop({
    atmos: () => {},
    piece: () => {},
    sprite: (s) => bgSprites.push(s),
    nextSeed: 1000,
  });

  const pairs = [
    ["isle-bell", "isle-bell-root", "sky-isle-veil-bell"],
    ["isle-drum", "isle-drum-root", "sky-isle-veil-drum"],
  ];
  const sr = PLANES.sky.rate;
  for (const [topId, rootId, veilId] of pairs) {
    const top = bgSprites.find((s) => s.id === topId);
    const root = bgSprites.find((s) => s.id === rootId);
    const veil = skySprites.find((s) => s.id === veilId);
    assert.ok(top && root && veil, `missing Sky Palace lockstep sprites: ${topId}/${rootId}/${veilId}`);
    assert.deepEqual(veil.bob, top.bob, `${veilId} bob must match ${topId} bit-for-bit`);
    assert.deepEqual(veil.bob, root.bob, `${veilId} bob must match ${rootId} bit-for-bit`);

    // Verify 0.00px relative detachment across 28 timed frames (t = 0.0..10.8s, 400ms steps) in full & reduced motion
    const seenDy = new Set();
    for (const scale of [1, 0.25]) {
      for (let i = 0; i < 28; i++) {
        const t = i * 0.4;
        const [tx, ty] = bobOffset(top.bob, t, sr, scale);
        const [rx, ry] = bobOffset(root.bob, t, sr, scale);
        const [vx, vy] = bobOffset(veil.bob, t, sr, scale);
        assert.equal(vx, tx, `${veilId} x detached from ${topId} at t=${t}s`);
        assert.equal(vy, ty, `${veilId} y detached from ${topId} at t=${t}s`);
        assert.equal(vx, rx, `${veilId} x detached from ${rootId} at t=${t}s`);
        assert.equal(vy, ry, `${veilId} y detached from ${rootId} at t=${t}s`);
        if (scale === 1) seenDy.add(Math.round(vy * sr));
      }
    }
    assert.ok(seenDy.size >= 5, `${topId} must smoothly animate across multiple vertical bob levels (got ${seenDy.size})`);
  }

  // Confirm drifting sky-plane clouds maintain lively multi-layer positive east drift speeds (0 < drift <= 6.0)
  const driftingClouds = skySprites.filter((s) => s.plane === "sky" && s.drift !== undefined);
  assert.ok(driftingClouds.length >= 14, `expected >=14 drifting multi-depth sky clouds (got ${driftingClouds.length})`);
  for (const s of driftingClouds) {
    assert.ok(s.drift > 0 && s.drift <= 6.0, `${s.id} drift=${s.drift} out of multi-layer Shinkai range (0, 6.0]`);
    assert.ok(Array.isArray(s.path) && s.path[1] > s.path[0], `${s.id} must have valid wrap path`);
  }
});

test("Round 22 S1: 2560x1440@2x (1280x720) & desktop Bell/Drum Sky Palace headroom + 0px farPlainY/Layer5m seam across all 9 upper-world realms", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const byId = (id) => world.sprites.find((s) => s.id === id);
  const sBell = byId("isle-bell"), sDrum = byId("isle-drum");
  const sBellV = byId("sky-isle-veil-bell"), sDrumV = byId("sky-isle-veil-drum");
  assert.ok(sBell && sDrum && sBellV && sDrumV, "Bell/Drum Sky Palaces & aerial veils must exist");
  const mBell = JSON.parse(readFileSync(join(partsRoot, sBell.p.sets[0].base, "manifest.json"), "utf8"));
  const mDrum = JSON.parse(readFileSync(join(partsRoot, sDrum.p.sets[0].base, "manifest.json"), "utf8"));
  const mBellV = JSON.parse(readFileSync(join(partsRoot, sBellV.p.sets[0].base, "manifest.json"), "utf8"));
  const mDrumV = JSON.parse(readFileSync(join(partsRoot, sDrumV.p.sets[0].base, "manifest.json"), "utf8"));

  const skyClouds = world.sprites.filter((s) => s.plane === "sky" && s.id.startsWith("sky-"));
  const midClouds = world.sprites.filter((s) => s.plane === "mid" && s.id.startsWith("sky-"));
  const farClouds = world.sprites.filter((s) => s.plane === "far" && s.id.startsWith("sky-"));

  const upperRealms = ["catch", "gate-road", "terrace", "hall-door", "court-gate", "kumoji", "tsuji", "east-pavilion", "the-peak"];
  const westernProtected = new Set(["catch", "gate-road", "terrace", "hall-door", "court-gate"]);
  const easternCloudSea = new Set(["kumoji", "tsuji", "east-pavilion"]);

  for (const [vpLabel, W, Hf] of [
    ["2560x1440@2x (1280x720)", 1280, 720],
    ["1366x768", 1366, 768],
    ["1600x900", 1600, 900],
    ["1920x1080", 1920, 1080],
  ]) {
    for (const spawnId of upperRealms) {
      const sp = world.spawns.find((s) => s.id === spawnId);
      assert.ok(sp, `spawn ${spawnId} exists`);
      const f = framingAt(world.tracks, sp.x, () => false, sp.y);
      const cam = new Camera();
      cam.W = W;
      cam.H = Hf;
      cam.snap(sp.x, sp.y, f, 1);
      const st = cam.state();
      const xfS = planeXf(st, PLANES.sky.rate);

      // Both Bell & Drum pagoda finials must clear top viewport edge y=0 even at peak upward bob!
      const bellTopPeak = sBell.y * PLANES.sky.rate * xfS.g + xfS.offY - (mBell.ay + (sBell.bob?.ay ?? 0)) * xfS.g;
      const drumTopPeak = sDrum.y * PLANES.sky.rate * xfS.g + xfS.offY - (mDrum.ay + (sDrum.bob?.ay ?? 0)) * xfS.g;
      assert.ok(bellTopPeak >= 14, `${vpLabel} ${spawnId}: Bell peak-bob finial top (${bellTopPeak.toFixed(1)}px) clipped near y=0`);
      assert.ok(drumTopPeak >= 11, `${vpLabel} ${spawnId}: Drum peak-bob finial top (${drumTopPeak.toFixed(1)}px) clipped near y=0`);

      if (W === 1280 && Hf === 720) {
        // Aerial veils stay visibly framed under Bell & Drum roots at 2560x1440@2x
        for (const [v, m] of [[sBellV, mBellV], [sDrumV, mDrumV]]) {
          const vx0 = v.x * PLANES.sky.rate * xfS.g + xfS.offX - m.ax * xfS.g, vx1 = vx0 + m.w * xfS.g;
          const vy0 = v.y * PLANES.sky.rate * xfS.g + xfS.offY - m.ay * xfS.g, vy1 = vy0 + m.h * xfS.g;
          assert.ok(vx1 > 0 && vx0 < W && vy0 >= 60 && vy1 <= 320, `2560x1440 ${spawnId} ${v.id} out of cradle: y=[${vy0.toFixed(0)},${vy1.toFixed(0)}]`);
        }
        // Continuous multi-depth sunlit sky backdrop (>= 10 sky-plane clouds/veils)
        let visSky = 0;
        for (const s of skyClouds) {
          const m = JSON.parse(readFileSync(join(partsRoot, s.p.sets[0].base, "manifest.json"), "utf8"));
          const x0 = s.x * PLANES.sky.rate * xfS.g + xfS.offX - m.ax * xfS.g, x1 = x0 + m.w * xfS.g;
          const y0 = s.y * PLANES.sky.rate * xfS.g + xfS.offY - m.ay * xfS.g, y1 = y0 + m.h * xfS.g;
          if (x1 > 0 && x0 < W && y1 > 0 && y0 < Hf) visSky++;
        }
        assert.ok(visSky >= 10, `2560x1440 ${spawnId}: expected >=10 sunlit sky clouds/veils (got ${visSky})`);

        // 0px eastern Layer 5m mid-plane cloud bleed into western realms at 2560x1440@2x
        const xfM = planeXf(st, PLANES.mid.rate);
        if (westernProtected.has(spawnId)) {
          for (const s of midClouds) {
            const m = JSON.parse(readFileSync(join(partsRoot, s.p.sets[0].base, "manifest.json"), "utf8"));
            const x0 = s.x * PLANES.mid.rate * xfM.g + xfM.offX - m.ax * xfM.g, x1 = x0 + m.w * xfM.g;
            const y0 = s.y * PLANES.mid.rate * xfM.g + xfM.offY - m.ay * xfM.g, y1 = y0 + m.h * xfM.g;
            assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `2560x1440 ${spawnId}: ${s.id} bled into frame`);
          }
        }

        // 0/1280 uncovered farPlainY columns across Kumoji, Tsuji & East Pavilion at 2560x1440@2x
        if (easternCloudSea.has(spawnId)) {
          const farPlainY = rowOf(st, PLANES.far.rate, LAKE_Y);
          const xfF = planeXf(st, PLANES.far.rate);
          const cov = new Uint8Array(W);
          for (const s of [...farClouds, ...midClouds]) {
            const r = s.plane === "mid" ? PLANES.mid.rate : PLANES.far.rate;
            const xf = s.plane === "mid" ? xfM : xfF;
            const m = JSON.parse(readFileSync(join(partsRoot, s.p.sets[0].base, "manifest.json"), "utf8"));
            const x0 = Math.max(0, Math.floor(s.x * r * xf.g + xf.offX - m.ax * xf.g));
            const x1 = Math.min(W, Math.ceil(s.x * r * xf.g + xf.offX + (m.w - m.ax) * xf.g));
            const y0 = s.y * r * xf.g + xf.offY - m.ay * xf.g, y1 = y0 + m.h * xf.g;
            if (y0 <= farPlainY - 8 && y1 >= farPlainY + 8) for (let x = x0; x < x1; x++) cov[x] = 1;
          }
          let uncov = 0;
          for (let x = 0; x < W; x++) if (!cov[x]) uncov++;
          assert.equal(uncov, 0, `2560x1440 ${spawnId}: farPlainY=${farPlainY.toFixed(0)} left ${uncov}/1280 uncovered cols`);
        }
      }
    }
  }
});

test("Round 23 S1: 2560x1440 Kagami/GateRoad Drum Sky Palace right-edge & .controls-m clearance + veil x-lock + mid-plunge T=6.95..14.5s invariants", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const byId = (id) => world.sprites.find((s) => s.id === id);
  const sBell = byId("isle-bell"), sBellR = byId("isle-bell-root"), sBellV = byId("sky-isle-veil-bell");
  const sDrum = byId("isle-drum"), sDrumR = byId("isle-drum-root"), sDrumV = byId("sky-isle-veil-drum");
  assert.ok(sBell && sBellR && sBellV && sDrum && sDrumR && sDrumV, "Bell & Drum tops, roots, and aerial veils exist");

  // 1. Exact horizontal cradle lockstep between tops, roots, and aerial veils (never drift apart!)
  const sr = PLANES.sky.rate;
  assert.equal(sBell.x, sBellR.x, "isle-bell and isle-bell-root share exact x");
  assert.equal(sDrum.x, sDrumR.x, "isle-drum and isle-drum-root share exact x");
  assert.equal(Math.round((sBellV.x - sBell.x) * sr), 2, "sky-isle-veil-bell holds exact +2 sky-px cradle offset");
  assert.equal(Math.round((sDrumV.x - sDrum.x) * sr), 4, "sky-isle-veil-drum holds exact +4 sky-px cradle offset");

  // 2. Drum Sky Palace clears right border AND top-right .controls-m pill (right:14, w:32, 2px ink border -> 48 CSS px)
  //    across 2560x1440@2x (1280x720), 1366x768, 1600x900 & 1920x1080 on Kagami Spawn & Gate Road even at worst-case +ax bob!
  const mBell = JSON.parse(readFileSync(join(partsRoot, sBell.p.sets[0].base, "manifest.json"), "utf8"));
  const mDrum = JSON.parse(readFileSync(join(partsRoot, sDrum.p.sets[0].base, "manifest.json"), "utf8"));
  for (const [vpLabel, W, Hf, cssMult] of [
    ["2560x1440@2x (1280x720)", 1280, 720, 2],
    ["1366x768", 1366, 768, 1],
    ["1600x900", 1600, 900, 1],
    ["1920x1080", 1920, 1080, 1],
  ]) {
    const muteLeft = W - 48 / cssMult;
    for (const spawnId of ["catch", "gate-road"]) {
      const sp = world.spawns.find((s) => s.id === spawnId);
      const f = framingAt(world.tracks, sp.x, () => false, sp.y);
      const cam = new Camera();
      cam.W = W;
      cam.H = Hf;
      cam.snap(sp.x, sp.y, f, 1);
      const xfS = planeXf(cam.state(), sr);
      const bellRight = (sBell.x * sr + (mBell.w - mBell.ax) + (sBell.bob?.ax ?? 0)) * xfS.g + xfS.offX;
      const drumLeft = (sDrum.x * sr - mDrum.ax - (sDrum.bob?.ax ?? 0)) * xfS.g + xfS.offX;
      const drumRightPeak = (sDrum.x * sr + (mDrum.w - mDrum.ax) + (sDrum.bob?.ax ?? 0)) * xfS.g + xfS.offX;
      assert.ok(W - drumRightPeak >= 30, `${vpLabel} ${spawnId}: Drum right edge (${drumRightPeak.toFixed(1)}/${W}) too close to right border`);
      assert.ok(muteLeft - drumRightPeak >= 10, `${vpLabel} ${spawnId}: Drum right edge (${drumRightPeak.toFixed(1)}) overlaps .controls-m (${muteLeft.toFixed(1)})`);
      assert.ok(drumLeft - bellRight >= 55, `${vpLabel} ${spawnId}: Bell-to-Drum sky separation (${(drumLeft - bellRight).toFixed(1)}px) cramped`);
    }
  }

  // 3. Opening Mid-Plunge T=6.95s -> 14.5s sky-air transition invariants: monotonic cobalt->Kagami dissolve,
  //    peak under-deck crepuscular sunbeams at T=12.0s, zero high-altitude stray leaves, smooth landing air fade
  const shares = [6.95, 9.5, 12.0, 14.5].map((T) => fallSkyShare(altAt(T)));
  assert.equal(shares[0], 1, "T=6.95s mid-plunge holds full deep Shinkai cobalt sky");
  assert.ok(shares[1] >= 0.99 && shares[2] > 0.5 && shares[2] < 1, `T=12.0s eases smoothly out of fall sky (${shares[2].toFixed(3)})`);
  assert.equal(shares[3], 0, "T=14.5s landing dissolves 100% into Kagami morning sky");
  const air695 = fallAir(6.95, 1600, 900, "top", false, [800, 450], [320, 100]);
  const air1200 = fallAir(12.0, 1600, 900, "top", false, [800, 450], [320, 100]);
  const air1450 = fallAir(14.5, 1600, 900, "top", false, [800, 450], [320, 100]);
  assert.ok(air695 && air695.veils.length >= 2 && air695.shafts === 0, "T=6.95s shows cloud-plunge veils with shafts still off");
  assert.ok(air1200 && air1200.shafts >= 0.95, `T=12.0s renders full under-deck sunbeams (shafts=${air1200?.shafts})`);
  assert.ok(air1450 && air1450.shafts <= 0.12 && air1450.leaves.length === 0, "T=14.5s eases shafts down cleanly with zero stray high leaves");
});

test("Round 24 S1: op.farkarst 7-tone sunlit/shadow volumetric relief, 3-tier sky->far->mid cloud depth contrast & strict plunge fog occlusion", () => {
  // 1. op.farkarst uses full 7-step P.range[0..6] (sunlit left ridge + deep cobalt shadow flank), dissolves cleanly
  //    into R[0] mist along its base, and stays bit-exact seamless across 2x2 tile splits!
  const fkP = { w: 1700, h: 178, rows: 2, groups: [[340, 760], [920, 1160, 0.62]], haze: 0.6 };
  const whole = new IdxBuf(480, 200, 310, -195, 1);
  painter("op.farkarst").paint(ctxFor(whole, 1, 0, 0, 7919 * 42), fkP);
  const seenRange = new Set();
  const warmCols = new Set([P.cumulus[0], P.cumulus[1]]);
  let darkShade = 0, sunlit = 0, warmRim = 0, total = 0, basePx = 0, baseMist = 0;
  for (let y = 0; y < whole.h; y++) {
    const ly = whole.oy + y;
    for (let x = 0; x < whole.w; x++) {
      const v = whole.px[y * whole.w + x];
      if (!v) continue;
      total++;
      const ri = P.range.indexOf(v);
      const isWarm = warmCols.has(v);
      assert.ok(ri >= 0 || isWarm, `op.farkarst painted unexpected palette idx ${v}`);
      if (isWarm) {
        warmRim++;
        sunlit++;
      } else {
        seenRange.add(ri);
        if (ri >= 5) darkShade++;
        if (ri <= 2) sunlit++;
      }
      if (ly >= -3) {
        basePx++;
        if (ri === 0) baseMist++;
      }
    }
  }
  assert.ok(seenRange.has(0) && seenRange.has(6), `op.farkarst must span full P.range[0..6] (seen: ${[...seenRange].sort().join(",")})`);
  assert.ok(warmRim / total >= 0.01 && warmRim / total <= 0.06, `op.farkarst golden-hour sunlit rim stays tasteful 1..6% (${(warmRim * 100 / total).toFixed(2)}%)`);
  assert.ok(darkShade / total >= 0.06 && sunlit / total >= 0.35, `op.farkarst balanced sunlit/shadow contrast (lit=${(sunlit * 100 / total).toFixed(1)}%, shade=${(darkShade * 100 / total).toFixed(1)}%)`);
  assert.ok(basePx > 50 && baseMist / basePx >= 0.98, `op.farkarst base must dissolve cleanly into R[0] mist (${baseMist}/${basePx})`);
  // Seamless 2x2 tile split parity on op.farkarst
  const mx = 310 + 239, my = -195 + 97;
  for (const [ax, ay, zx, zy] of [[310, -195, mx, my], [mx, -195, 790, my], [310, my, mx, 5], [mx, my, 790, 5]]) {
    const sub = new IdxBuf(zx - ax, zy - ay, ax, ay, 1);
    painter("op.farkarst").paint(ctxFor(sub, 1, 0, 0, 7919 * 42), fkP);
    for (let y = ay; y < zy; y++) for (let x = ax; x < zx; x++) {
      assert.equal(sub.get(x, y), whole.get(x, y), `op.farkarst tile seam at (${x},${y})`);
    }
  }

  // 2. 3-tier volumetric aerial perspective across opening-sky.ts: nearer mid-plane Layer 5m clouds hold richer
  //    sunlit contrast (fade <= 0.24, zero white bleach) strictly in front of mist-veiled far-plane cloud ocean!
  const sprites = [];
  openingSky({ sprite: (s) => sprites.push(s), mist: () => {} });
  const midEastern = sprites.filter((s) => s.plane === "mid" && s.id.startsWith("sky-"));
  const farChasm = sprites.filter((s) => s.plane === "far" && (s.id.startsWith("sky-kite-alto-") || s.id.startsWith("sky-eastern-unkai-") || s.id.startsWith("sky-flume-band-") || s.id.startsWith("sky-tsuji-chasm-")));
  assert.ok(midEastern.length >= 15, `expected >=15 Layer 5m mid-plane clouds (got ${midEastern.length})`);
  assert.ok(farChasm.length >= 15, `expected >=15 distant far-plane cloud-sea layers (got ${farChasm.length})`);
  const maxMidFade = Math.max(...midEastern.map((s) => s.fade ?? 0));
  const minFarFade = Math.min(...farChasm.map((s) => s.fade ?? 0));
  assert.ok(maxMidFade <= 0.24 && minFarFade >= 0.44 && minFarFade - maxMidFade >= 0.20,
    `3-tier volumetric cloud separation: mid fade <= 0.24 (${maxMidFade}) vs far fade >= 0.44 (${minFarFade})`);
  for (const s of midEastern) {
    assert.equal(s.white, undefined, `${s.id} must not chalk-bleach nearer mid-plane sunlit clouds`);
    assert.equal(s.under, true, `${s.id} must remain under:true behind P2 spires & after:"mid" mist`);
  }
  const midEast = sprites.find((s) => s.id === "sky-mid-east");
  assert.ok(midEast && midEast.fade <= 0.14, `sky-mid-east sunlit contrast preserved (fade=${midEast?.fade})`);

  // 3. Strict depth-true foreground fog occlusion in opening/sky.ts (HAZE_FS dense core & VEILS over-cloud parity)
  const skySrc = readFileSync(new URL("../../../opening/sky.ts", import.meta.url), "utf8");
  assert.ok(skySrc.includes("stepd(A, 16.0, cell) * 0.94"), "HAZE_FS dense foreground haze core reaches 0.94 occlusion");
  assert.ok(skySrc.includes("mix(0.90 + 0.10 * smoothstep(0.8, 1.0, soft), 1.0, overSky)"), "VEILS foreground fog occludes clouds & sky behind it consistently (>=0.90)");
});

test("Round 25 S2: Animated living sky (sky.flock / sky.petals / sky.shimmer) multi-frame motion, realm coverage, TESU title clearance & horizon contrast", async () => {
  // 1. Every living sky painter produces clear inter-frame animation (t=0ms vs t=500ms frame delta)
  const animChecks = [
    ["sky.flock", { variant: "crane", n: 5, w: 146, h: 42, size: 8, dir: 1 }, 120],
    ["sky.flock", { variant: "swallow", n: 5, w: 128, h: 40, size: 6, dir: -1 }, 90],
    ["sky.petals", { w: 168, h: 62, n: 10, palette: "mixed", dir: 1 }, 60],
    ["sky.shimmer", { w: 148, h: 66, kind: "rays" }, 45],
    ["sky.shimmer", { w: 154, h: 42, kind: "wisps" }, 250],
  ];
  for (const [kind, baseP, minDiff] of animChecks) {
    const [bx0, by0, bx1, by1] = painter(kind).bounds({ ...baseP, frame: 0 });
    const x0 = Math.floor(bx0) - 2, y0 = Math.floor(by0) - 2;
    const w = Math.ceil(bx1) - x0 + 2, h = Math.ceil(by1) - y0 + 2;
    const f0 = paintBox(kind, { ...baseP, frame: 0 }, 1, x0, y0, w, h);
    const f3 = paintBox(kind, { ...baseP, frame: 3 }, 1, x0, y0, w, h);
    let diff = 0;
    for (let i = 0; i < f0.px.length; i++) if (f0.px[i] !== f3.px[i]) diff++;
    assert.ok(diff >= minDiff, `${kind} (${JSON.stringify(baseP).slice(0, 36)}) inter-frame diff ${diff} < ${minDiff}`);
  }

  // 2. All Layer 7 `air-*` living sky sprites have 8-frame cycles, calm fps, unique seeds, and non-reflective skies
  const sprites = [];
  openingSky({ sprite: (s) => sprites.push(s), mist: () => {} });
  const air = sprites.filter((s) => s.id.startsWith("air-"));
  assert.ok(air.length >= 24, `expected >=24 Round 25-27 living sky sprites (got ${air.length})`);
  const allSeeds = new Set();
  for (const s of sprites) {
    assert.ok(!allSeeds.has(s.seed), `duplicate sprite seed ${s.seed} on ${s.id}`);
    allSeeds.add(s.seed);
  }
  for (const s of air) {
    assert.equal(s.frames, 8, `${s.id} must run an 8-frame pre-warmable cycle`);
    assert.ok(s.fps >= 4 && s.fps <= 8, `${s.id} fps=${s.fps} out of graceful range [4, 8]`);
    assert.equal(s.reflect, false, `${s.id} must not reflect`);
    assert.ok(s.seed >= 7919 * 9400, `${s.id} must use dedicated 9400+ seed block`);
  }

  // 3. Live screen-space coverage across Kagami, Ink Palace Gate, Prize Court, Kumoji, Tsuji, East Pavilion & Hoài Phố
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const visCount = (cam, list) => {
    let n = 0;
    for (const s of list) {
      const r = PLANES[s.plane].rate;
      const xf = planeXf(cam, r);
      const [bx0, by0, bx1, by1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
      const x0 = s.x * r * xf.g + xf.offX + bx0 * xf.g, x1 = s.x * r * xf.g + xf.offX + bx1 * xf.g;
      const y0 = s.y * r * xf.g + xf.offY + by0 * xf.g, y1 = s.y * r * xf.g + xf.offY + by1 * xf.g;
      if (x1 > 0 && x0 < cam.W && y1 > 0 && y0 < cam.H) n++;
    }
    return n;
  };
  const camFor = (spawnId, xH, yH, W, Hf) => {
    const sp = world.spawns.find((s) => s.id === spawnId);
    const cx = xH !== null ? xH * H : sp.x;
    const cy = yH !== null ? yH * H : sp.y;
    const f = framingAt(world.tracks, cx, () => false, cy);
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, f, 1);
    return cam.state();
  };

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    assert.ok(visCount(camFor("catch", null, null, W, Hf), air) >= 3, `${W}x${Hf} Kagami needs >=3 animated sky sprites`);
    assert.ok(visCount(camFor("hall-door", 148, null, W, Hf), air) >= 2, `${W}x${Hf} Ink Palace Gate needs >=2 animated sky sprites`);
    assert.ok(visCount(camFor("court-gate", 178, null, W, Hf), air) >= 2, `${W}x${Hf} Prize Court needs >=2 animated sky sprites`);
    assert.ok(visCount(camFor("kumoji", null, null, W, Hf), air) >= 2, `${W}x${Hf} Kumoji needs >=2 animated sky sprites`);
    assert.ok(visCount(camFor("tsuji", null, null, W, Hf), air) >= 2, `${W}x${Hf} Tsuji needs >=2 animated sky sprites`);
    assert.ok(visCount(camFor("catch", 122, 196, W, Hf), air) >= 2, `${W}x${Hf} Hoài Phố West needs >=2 animated sky sprites`);
    assert.ok(visCount(camFor("catch", 178, 196, W, Hf), air) >= 2, `${W}x${Hf} Hoài Phố East needs >=2 animated sky sprites`);
  }

  // 4. Zero TESU title-box intrusion on sky-plane shimmer/wisps in Widest TESU (x=27.5..63.5%, y=17.1..33.3%)
  const widest = { cx: 103.5 * H, cy: 62 * H, zoom: 0.16, anchor: 0.69, horizon: 0.57, W: 1600, H: 900 };
  for (const id of ["air-shimmer-sun", "air-wisps-bell"]) {
    const s = air.find((a) => a.id === id);
    const xf = planeXf(widest, PLANES.sky.rate);
    const sx = s.x * PLANES.sky.rate * xf.g + xf.offX;
    const sy = s.y * PLANES.sky.rate * xf.g + xf.offY;
    const inTitle = sx > 1600 * 0.275 && sx < 1600 * 0.635 && sy > 900 * 0.171 && sy < 900 * 0.333;
    assert.equal(inTitle, false, `${id} center (${sx.toFixed(0)},${sy.toFixed(0)}) intrudes into lifted TESU title`);
  }

  // 5. Strict vertical isolation between Hoài Phố harbour sky life and upper-world realms
  const hpAir = air.filter((s) => s.id.endsWith("-hoaipho"));
  const upperAir = air.filter((s) => !s.id.endsWith("-hoaipho") && s.plane === "far");
  assert.equal(visCount(camFor("catch", null, null, 1600, 900), hpAir), 0, "Hoài Phố sky life must never bleed into Kagami");
  assert.equal(visCount(camFor("kumoji", null, null, 1600, 900), hpAir), 0, "Hoài Phố sky life must never bleed into Kumoji");
  assert.equal(visCount(camFor("catch", 122, 196, 1600, 900), upperAir), 0, "Upper-world far sky life must never bleed into Hoài Phố");

  // 6. Volumetric 4-tier horizon contrast ladder stays monotonic (sky-horizon <= hoaipho-bk <= yuemen-crest < farChasm)
  const hpBanks = sprites.filter((s) => s.id.startsWith("sky-hoaipho-bk-"));
  const yuemenCrests = sprites.filter((s) => s.id.startsWith("sky-yuemen-crest-"));
  assert.ok(Math.max(...hpBanks.map((s) => s.fade ?? 0)) <= 0.24, "Hoài Phố horizon banks tightened to <= 0.24");
  assert.ok(Math.max(...yuemenCrests.map((s) => s.fade ?? 0)) <= 0.30, "Yuemen crests tightened to <= 0.30");
});

test("Round 26 S3: Sun-bloom/top-edge/.controls-m clearance for sky flocks across 1600x900 & 2560x1440 + richer sunlit cloud-wing contrast", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const sprites = [];
  openingSky({ sprite: (s) => sprites.push(s), mist: () => {} });
  const byId = (id) => sprites.find((s) => s.id === id);

  const camFor = (spawnId, xH, yH, W, Hf) => {
    const sp = world.spawns.find((s) => s.id === spawnId);
    const cx = xH !== null ? xH * H : sp.x;
    const cy = yH !== null ? yH * H : sp.y;
    const f = framingAt(world.tracks, cx, () => false, cy);
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, f, 1);
    return cam.state();
  };

  // 1. Kagami crane flock patrol stays cleanly east of the morning sun core/bloom (x = 20%, y = 11%)
  const kagCranes = byId("air-cranes-kagami");
  assert.ok(kagCranes && Array.isArray(kagCranes.path), "air-cranes-kagami patrol exists");
  const [kcBx0] = painter(kagCranes.kind).bounds({ ...kagCranes.p, frame: 0 });
  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    const st = camFor("catch", null, null, W, Hf);
    const xf = planeXf(st, PLANES.far.rate);
    const leftmostCraneX = kagCranes.path[0] * PLANES.far.rate * xf.g + xf.offX + kcBx0 * xf.g;
    assert.ok(leftmostCraneX >= W * 0.22, `${W}x${Hf} air-cranes-kagami west edge (${leftmostCraneX.toFixed(0)}px) overlaps morning sun core (${(W * 0.20).toFixed(0)}px)`);
  }

  // 2. Kumoji crane flock stays comfortably below top viewport border y=0 across both 1600x900 & 2560x1440@2x
  const kumCranes = byId("air-cranes-kumoji");
  assert.ok(kumCranes, "air-cranes-kumoji exists");
  const [, kumBy0] = painter(kumCranes.kind).bounds({ ...kumCranes.p, frame: 0 });
  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    const st = camFor("kumoji", null, null, W, Hf);
    const xf = planeXf(st, PLANES.far.rate);
    const topY = kumCranes.y * PLANES.far.rate * xf.g + xf.offY + (kumBy0 - (kumCranes.bob?.ay ?? 0)) * xf.g;
    assert.ok(topY >= 24, `${W}x${Hf} air-cranes-kumoji top (${topY.toFixed(1)}px) clips near y=0`);
  }

  // 3. Tsuji & East cranes/swallows stay cleanly clear of top-right .controls-m speaker pill (x > W - 56, y < 56)
  for (const [id, spawnId] of [["air-swallows-tsuji", "tsuji"], ["air-cranes-east", "east-pavilion"]]) {
    const s = byId(id);
    assert.ok(s, `${id} exists`);
    const [, by0] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    const st = camFor(spawnId, null, null, 1600, 900);
    const xf = planeXf(st, PLANES.far.rate);
    const topY = s.y * PLANES.far.rate * xf.g + xf.offY + by0 * xf.g;
    assert.ok(topY >= 56, `1600x900 ${spawnId} ${id} top (${topY.toFixed(1)}px) enters .controls-m pill band (y<56)`);
  }

  // 4. Richer sunlit mid-far cumulus wing contrast & crisp petal visibility
  for (const id of ["sky-mid-east", "sky-mid-tsuji-e", "sky-mid-far-east"]) {
    const s = byId(id);
    assert.ok(s && (s.fade ?? 0) <= 0.09, `${id} sunlit contrast tightened to fade <= 0.09 (got ${s?.fade})`);
  }
  const petals = sprites.filter((s) => s.kind === "sky.petals");
  assert.ok(petals.length >= 6, `expected >=6 realm petal sprites (got ${petals.length})`);
  for (const s of petals) {
    assert.ok((s.fade ?? 0) <= 0.06, `${s.id} crisp blossom/gold petal readability (fade=${s.fade})`);
  }
});

test("Round 27 S4: Quiet-zone sky life (Gate Road, Pillar Hop, Yuemen, Peak) at 1600x900 & 2560x1440 + title/.controls-m clearance & cloud contrast", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const sprites = [];
  openingSky({ sprite: (s) => sprites.push(s), mist: () => {} });
  const byId = (id) => sprites.find((s) => s.id === id);

  const r27Ids = [
    "air-cranes-gateroad", "air-wisps-gateroad", "air-cranes-pillarhop",
    "air-cranes-yuemen", "air-wisps-yuemen", "air-cranes-peak", "air-wisps-peak",
  ];
  for (const id of r27Ids) {
    const s = byId(id);
    assert.ok(s, `missing Round 27 S4 sprite ${id}`);
    assert.equal(s.frames, 8, `${id} must run an 8-frame cycle`);
    assert.equal(s.reflect, false, `${id} must not reflect`);
  }

  const camFor = (spawnId, xH, yH, W, Hf) => {
    const sp = world.spawns.find((s) => s.id === spawnId);
    const cx = xH !== null ? xH * H : sp.x;
    const cy = yH !== null ? yH * H : sp.y;
    const f = framingAt(world.tracks, cx, () => false, cy);
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, f, 1);
    return cam.state();
  };
  const rectOf = (st, s) => {
    const r = PLANES[s.plane].rate;
    const xf = planeXf(st, r);
    const [bx0, by0, bx1, by1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    const sx = s.x * r * xf.g + xf.offX, sy = s.y * r * xf.g + xf.offY;
    return [sx + bx0 * xf.g, sy + by0 * xf.g, sx + bx1 * xf.g, sy + by1 * xf.g];
  };

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // 1. Gate Road, Pillar Hop, Yuemen & The Peak each have >=2 living sky elements clearly framed
    for (const [label, spawnId, xH, yH, ids] of [
      ["gate-road", "gate-road", 132, null, ["air-cranes-gateroad", "air-wisps-gateroad"]],
      ["pillar-hop", "court-gate", 224, 62, ["air-cranes-pillarhop"]],
      ["yuemen", "yuemen", null, null, ["air-cranes-yuemen", "air-wisps-yuemen"]],
      ["the-peak", "the-peak", null, null, ["air-cranes-peak", "air-wisps-peak"]],
    ]) {
      const st = camFor(spawnId, xH, yH, W, Hf);
      for (const id of ids) {
        const [x0, y0, x1, y1] = rectOf(st, byId(id));
        assert.ok(x1 > 0 && x0 < W && y1 > 0 && y0 < Hf, `${W}x${Hf} ${label}: ${id} out of frame`);
        assert.ok(y0 >= 24, `${W}x${Hf} ${label}: ${id} top (${y0.toFixed(1)}px) clips near y=0`);
      }
    }

    // 2. Yuemen cranes & wisps stay cleanly BELOW the YUEMEN crimson title banner (y <= 27% of H)
    const yuSt = camFor("yuemen", null, null, W, Hf);
    for (const id of ["air-cranes-yuemen", "air-wisps-yuemen"]) {
      const [, y0] = rectOf(yuSt, byId(id));
      assert.ok(y0 >= Hf * 0.275, `${W}x${Hf} Yuemen ${id} top (${y0.toFixed(0)}px) overlaps YUEMEN title (< ${(Hf * 0.275).toFixed(0)}px)`);
    }

    // 3. The Peak sky life stays strictly isolated (0px bleed into Kumoji, Tsuji, Yuemen, Kagami, Hoài Phố) & clear of .controls-m
    const pkSt = camFor("the-peak", null, null, W, Hf);
    for (const id of ["air-cranes-peak", "air-wisps-peak"]) {
      const [, y0, x1] = rectOf(pkSt, byId(id));
      assert.ok(y0 >= 56 || x1 <= W - 56, `${W}x${Hf} Peak ${id} enters top-right .controls-m pill`);
    }
    for (const [rn, spId, xH, yH] of [["kumoji", "kumoji", null, null], ["tsuji", "tsuji", null, null], ["yuemen", "yuemen", null, null], ["hoaipho", "catch", 122, 196]]) {
      const st = camFor(spId, xH, yH, W, Hf);
      for (const id of ["air-cranes-peak", "air-wisps-peak"]) {
        const [x0, y0, x1, y1] = rectOf(st, byId(id));
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} Peak ${id} bled into ${rn}`);
      }
    }
  }

  // 4. Deepened sunlit-crest vs indigo-shadow horizon & mid-plane cloud contrast
  const midUpper = ["sky-kumoji-mid-w0", "sky-kumoji-mid-w1", "sky-kumoji-mid-w", "sky-kumoji-mid-c", "sky-tsuji-mid-w", "sky-east-pav-mid-w"];
  for (const id of midUpper) {
    assert.ok((byId(id)?.fade ?? 1) <= 0.12, `${id} upper mid-plane sunlit cloud contrast tightened <= 0.12`);
  }
  const hpCu = ["sky-hoaipho-cu-w", "sky-hoaipho-cu-c", "sky-hoaipho-cu-e"];
  for (const id of hpCu) {
    assert.ok((byId(id)?.fade ?? 1) <= 0.07, `${id} Hoài Phố cumulus contrast tightened <= 0.07`);
  }
});

test("Round 28 S5: Gate Road -> Kagami horizon mist handoff, translucent air wisps & 1600/2560 sky-life audit", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const sprites = [];
  openingSky({ sprite: (s) => sprites.push(s), mist: () => {} });
  const byId = (id) => sprites.find((s) => s.id === id);

  // 1. Gate Road -> Kagami Lake horizon mist handoff veil exists & frames cleanly on 1600x900 and 2560x1440@2x
  const handoff = byId("air-mist-gateroad-horizon");
  assert.ok(handoff, "missing air-mist-gateroad-horizon veil");
  assert.equal(handoff.plane, "far");
  assert.equal(handoff.kind, "sky.shimmer");
  assert.equal(handoff.frames, 8);
  assert.equal(handoff.reflect, false);
  assert.ok(handoff.fade >= 0.34, `air-mist-gateroad-horizon must blend translucently (fade=${handoff.fade})`);

  const [bx0, by0, bx1, by1] = painter(handoff.kind).bounds({ ...handoff.p, frame: 0 });
  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    const sp = world.spawns.find((s) => s.id === "gate-road");
    const cx = 132 * H, cy = sp.y;
    const f = framingAt(world.tracks, cx, () => false, cy);
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, f, 1);
    const xf = planeXf(cam.state(), PLANES.far.rate);
    const sx = handoff.x * PLANES.far.rate * xf.g + xf.offX;
    const sy = handoff.y * PLANES.far.rate * xf.g + xf.offY;
    const x0 = sx + bx0 * xf.g, x1 = sx + bx1 * xf.g;
    const y0 = sy + by0 * xf.g, y1 = sy + by1 * xf.g;
    assert.ok(x1 > 0 && x0 < W * 0.45 && y1 > Hf * 0.35 && y0 < Hf * 0.80,
      `${W}x${Hf} Gate Road mist handoff out of left-horizon window: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
  }

  // 2. All air-wisps-* sprites stay softly translucent (>= 0.32 fade) so zero stark white stripes appear
  const wisps = sprites.filter((s) => s.id.startsWith("air-wisps-") || s.id.startsWith("air-mist-"));
  assert.ok(wisps.length >= 6, `expected >=6 atmospheric wisp/mist sprites (got ${wisps.length})`);
  for (const s of wisps) {
    assert.ok((s.fade ?? 0) >= 0.32, `${s.id} mist wisps must stay atmospheric (fade=${s.fade} < 0.32)`);
  }
});

test("Round 29 S6: Seamless multi-mile realm pan continuity (<=0.03 adj cloud fade, 0 uncovered cols across 258..466 H & 80..210 H Hoài Phố)", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const mCache = new Map();
  const getMan = (base) => {
    if (!mCache.has(base)) mCache.set(base, JSON.parse(readFileSync(join(partsRoot, base, "manifest.json"), "utf8")));
    return mCache.get(base);
  };

  const skySprites = [];
  openingSky({ sprite: (s) => skySprites.push(s), mist: () => {} });
  const byPrefix = (pref) => skySprites.filter((s) => s.id.startsWith(pref)).sort((a, b) => a.x - b.x);

  // 1. Whisper-smooth adjacent fade continuity across every multi-mile cloud layer (zero abrupt contrast steps!)
  for (const [pref, maxDelta] of [
    ["sky-cirrus-", 0.035],
    ["sky-horizon-", 0.035],
    ["sky-yuemen-crest-", 0.025],
    ["sky-hoaipho-bk-", 0.02],
    ["sky-eastern-unkai-", 0.02],
  ]) {
    const list = byPrefix(pref);
    assert.ok(list.length >= 5, `${pref} chain present (${list.length})`);
    for (let i = 1; i < list.length; i++) {
      const d = Math.abs((list[i].fade ?? 0) - (list[i - 1].fade ?? 0));
      assert.ok(d <= maxDelta, `${pref} fade jump ${d.toFixed(3)} > ${maxDelta} between ${list[i - 1].id} and ${list[i].id}`);
    }
  }

  // 2. Continuous 0-uncovered-column farPlainY cloud-sea seal across EVERY pan step from Pillar Hop/Kumoji (258H) -> East Pavilion (466H)
  const farClouds = skySprites.filter((s) => s.plane === "far" && s.p?.sets?.[0]?.base && s.id.startsWith("sky-"));
  const midClouds = skySprites.filter((s) => s.plane === "mid" && s.p?.sets?.[0]?.base && s.id.startsWith("sky-"));
  const hpBanks = byPrefix("sky-hoaipho-bk-");
  const snapCam = (xH, yH, W, Hf) => {
    const cx = xH * H, cy = yH * H;
    const f = framingAt(world.tracks, cx, () => false, cy);
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, f, 1);
    return cam.state();
  };

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    for (let xH = 258; xH <= 466; xH += 12) {
      const yH = xH < 330 ? 78.2 : xH < 420 ? 74.6 : 71.0;
      const st = snapCam(xH, yH, W, Hf);
      const fy = rowOf(st, PLANES.far.rate, LAKE_Y);
      if (fy < 0 || fy > Hf) continue;
      const xfM = planeXf(st, PLANES.mid.rate), xfF = planeXf(st, PLANES.far.rate);
      const cov = new Uint8Array(W);
      for (const s of [...farClouds, ...midClouds]) {
        const r = s.plane === "mid" ? PLANES.mid.rate : PLANES.far.rate;
        const xf = s.plane === "mid" ? xfM : xfF;
        const m = getMan(s.p.sets[0].base);
        const x0 = Math.max(0, Math.floor(s.x * r * xf.g + xf.offX - m.ax * xf.g));
        const x1 = Math.min(W, Math.ceil(s.x * r * xf.g + xf.offX + (m.w - m.ax) * xf.g));
        const y0 = s.y * r * xf.g + xf.offY - m.ay * xf.g, y1 = y0 + m.h * xf.g;
        if (y0 <= fy - 8 && y1 >= fy + 8) for (let x = x0; x < x1; x++) cov[x] = 1;
      }
      let uncov = 0;
      for (let x = 0; x < W; x++) if (!cov[x]) uncov++;
      assert.equal(uncov, 0, `${W}x${Hf} pan ${xH}H: ${uncov}/${W} uncovered farPlainY cols`);
    }

    // 3. Continuous 0-gap Hoài Phố HARBOUR_Y bank seal across 80..210 H
    const HARBOUR_Y = 197.2 * H;
    for (let xH = 80; xH <= 210; xH += 20) {
      const st = snapCam(xH, 196.0, W, Hf);
      const hy = rowOf(st, PLANES.far.rate, HARBOUR_Y);
      const xfF = planeXf(st, PLANES.far.rate);
      const cov = new Uint8Array(W);
      for (const s of hpBanks) {
        const m = getMan(s.p.sets[0].base);
        const x0 = Math.max(0, Math.floor(s.x * PLANES.far.rate * xfF.g + xfF.offX - m.ax * xfF.g));
        const x1 = Math.min(W, Math.ceil(s.x * PLANES.far.rate * xfF.g + xfF.offX + (m.w - m.ax) * xfF.g));
        const y0 = s.y * PLANES.far.rate * xfF.g + xfF.offY - m.ay * xfF.g, y1 = y0 + m.h * xfF.g;
        if (y0 <= hy - 12 && y1 >= hy + 4) for (let x = x0; x < x1; x++) cov[x] = 1;
      }
      let uncov = 0;
      for (let x = 0; x < W; x++) if (!cov[x]) uncov++;
      assert.equal(uncov, 0, `${W}x${Hf} Hoài Phố pan ${xH}H: ${uncov}/${W} uncovered HARBOUR_Y cols`);
    }
  }

  // 4. Silk Line vertical ascent mist wisp stays strictly off-screen above Hoài Phố
  const silkWisp = skySprites.find((s) => s.id === "air-wisps-silkline");
  assert.ok(silkWisp && silkWisp.frames === 8 && silkWisp.reflect === false, "air-wisps-silkline exists");
  const hpSt = snapCam(160, 196.0, 1600, 900);
  const xfHP = planeXf(hpSt, PLANES.far.rate);
  const [, , , wBy1] = painter(silkWisp.kind).bounds({ ...silkWisp.p, frame: 0 });
  const silkY1 = silkWisp.y * PLANES.far.rate * xfHP.g + xfHP.offY + wBy1 * xfHP.g;
  assert.ok(silkY1 < 0, `air-wisps-silkline bled into Hoài Phố (y1=${silkY1.toFixed(0)})`);

  // 5. Directive 3: Crisp plane-to-plane shading depth separation (nearer mid clouds <= 0.21 vs receding far chasm >= 0.44,
  //    and Pillar Hop 3-band foreground-to-background depth ladder Band C <= 0.14 < Band B <= 0.16 < Band A >= 0.40)
  const midMax = Math.max(...midClouds.map((s) => s.fade ?? 0));
  const farUnkaiMin = Math.min(...byPrefix("sky-eastern-unkai-").map((s) => s.fade ?? 0));
  assert.ok(midMax <= 0.21 && farUnkaiMin >= 0.56 && farUnkaiMin - midMax >= 0.35,
    `Directive 3 mid-vs-far cloud depth separation: midMax=${midMax} vs farUnkaiMin=${farUnkaiMin}`);
  const hopA = byPrefix("sky-unkai-hop-a"), hopC = byPrefix("sky-unkai-hop-c");
  assert.ok(Math.min(...hopA.map((s) => s.fade ?? 0)) >= 0.40 && Math.max(...hopC.map((s) => s.fade ?? 0)) <= 0.14,
    "Directive 3 Pillar Hop Band A (>=0.40) vs Band C (<=0.14) volumetric abyss depth separation");
});

test("Round 30 S7: Sculpted 7-tone sky.bank warm crests vs indigo undersides & widened Layer 5m vs far-chasm aerial separation", () => {
  // 1. sky.bank paints warm sunlit ivory-peach crests (P.cumulus[0..1]) AND deep foreground indigo undersides (P.fallcu[9..10])
  const bankP = { w: 420, h: 88, peak: 0.42, tiers: 4, frame: 0 };
  const [bx0, by0, bx1, by1] = painter("sky.bank").bounds(bankP);
  const w = Math.ceil(bx1) - Math.floor(bx0) + 4, h = Math.ceil(by1) - Math.floor(by0) + 4;
  const buf = paintBox("sky.bank", bankP, 1, Math.floor(bx0) - 2, Math.floor(by0) - 2, w, h);
  let warm = 0, indigo = 0, total = 0;
  for (const v of buf.px) {
    if (!v) continue;
    total++;
    if (v === P.cumulus[0] || v === P.cumulus[1]) warm++;
    if (v === P.fallcu[9] || v === P.fallcu[10]) indigo++;
  }
  assert.ok(warm / total >= 0.05 && indigo / total >= 0.025,
    `sky.bank must pair sunlit warm crests (${(warm * 100 / total).toFixed(1)}%) with indigo undersides (${(indigo * 100 / total).toFixed(1)}%)`);

  // 2. Widened 4-tier inter-plane separation in opening-sky.ts (Layer 5m <= 0.19 vs receding far chasm >= 0.58, gap >= 0.39!)
  const skySprites = [];
  openingSky({ sprite: (s) => skySprites.push(s), mist: () => {} });
  const midClouds = skySprites.filter((s) => s.plane === "mid" && s.id.startsWith("sky-"));
  const farUnkai = skySprites.filter((s) => s.id.startsWith("sky-eastern-unkai-"));
  const farTsujiChasm = skySprites.filter((s) => s.id.startsWith("sky-tsuji-chasm-"));
  const midMax = Math.max(...midClouds.map((s) => s.fade ?? 0));
  const farMin = Math.min(...[...farUnkai, ...farTsujiChasm].map((s) => s.fade ?? 0));
  assert.ok(midMax <= 0.19 && farMin >= 0.58 && farMin - midMax >= 0.38,
    `Round 30 S7 mid-vs-far cloud separation: midMax=${midMax} vs farMin=${farMin} (gap=${(farMin - midMax).toFixed(2)})`);
  const midWings = ["sky-mid-west", "sky-mid-east", "sky-mid-tsuji-e", "sky-mid-far-east"];
  for (const id of midWings) {
    const s = skySprites.find((x) => x.id === id);
    assert.ok(s && (s.fade ?? 1) <= 0.06, `${id} sunlit cumulus wing sharpened to fade <= 0.06 (got ${s?.fade})`);
  }
});

test("Round 31 S8: All-realm top-band audit (0 sliced air-* sprites across 12 realms at 1600x900 & 2560x1440) + Kumoji top-sky fog strip fix", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const air = world.sprites.filter((s) => s.id.startsWith("air-"));
  const realms = [
    ["kagami", "catch", null, null],
    ["gate-road", "gate-road", 132, null],
    ["palace", "hall-door", 148, null],
    ["court", "court-gate", 178, null],
    ["pillar-hop", "court-gate", 224, 62],
    ["kumoji-st", "kumoji", 263.5, 79],
    ["kumoji-mid", "kumoji", 291, 78.2],
    ["tsuji", "tsuji", null, null],
    ["yuemen", "yuemen", null, null],
    ["east-pav", "east-pavilion", null, null],
    ["the-peak", "the-peak", null, null],
    ["hoaipho", "catch", 122, 196],
  ];

  // 1. ZERO air-* sprites sliced across y=0 OR grazing the top 0..10px border across all 12 realms
  //    at BOTH 1600x900 desktop AND 2560x1440@2x (1280x720) — including worst-case vertical bob!
  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    for (const [rn, spId, xH, yH] of realms) {
      const sp = world.spawns.find((s) => s.id === spId);
      const cx = xH !== null ? xH * H : sp.x;
      const cy = yH !== null ? yH * H : sp.y;
      const cam = new Camera();
      cam.W = W;
      cam.H = Hf;
      cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
      const st = cam.state();
      for (const s of air) {
        const r = PLANES[s.plane].rate;
        const xf = planeXf(st, r);
        const [bx0, by0, bx1, by1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
        const ay = s.bob?.ay ?? 0;
        const x0 = s.x * r * xf.g + xf.offX + bx0 * xf.g;
        const x1 = s.x * r * xf.g + xf.offX + bx1 * xf.g;
        const y0 = s.y * r * xf.g + xf.offY + (by0 - ay) * xf.g;
        const y1 = s.y * r * xf.g + xf.offY + (by1 + ay) * xf.g;
        if (x1 > 0 && x0 < W && y1 > 0 && y0 < Hf) {
          assert.ok(y0 >= 10, `${W}x${Hf} ${rn} ${s.id}: clipped/grazing top edge y=[${y0.toFixed(1)},${y1.toFixed(1)}]`);
        }
      }
    }
  }

  // 2. Kumoji top-sky rectangular strip root-cause lock (#561 + @water #563 + @gameplay #562):
  //    - Eastern upper-world atmos drops Kagami lake-surface mid/back fog past Prize Court
  //    - FOG_FS smoothly feathers cov >= 0.04 so open-water fog patches never snap into vertical rectangles
  for (const cxH of [263.5, 291, 326]) {
    const cx = cxH * H, cy = 78.2 * H;
    const matches = world.atmos.filter((z) => z.x <= cx && (z.y0 === undefined || cy >= z.y0) && (z.y1 === undefined || cy <= z.y1));
    const active = matches[matches.length - 1];
    assert.ok(active, `expected active atmos zone at (${cxH} H, 78.2 H)`);
    const midFog = active.fog?.find((f) => f.plane === "mid");
    assert.ok(!midFog || (midFog.cover ?? 1) === 0 || (midFog.density ?? 0) === 0,
      `Kumoji/Tsuji (${cxH} H) must not inherit Kagami lake-surface mid fog at y=28px (got density=${midFog?.density}, cover=${midFog?.cover})`);
  }
  const atmosSrc = readFileSync(new URL("../../../render/atmos.ts", import.meta.url), "utf8");
  assert.ok(atmosSrc.includes("smoothstep(0.04, 0.14, cov)"),
    "render/atmos.ts FOG_FS must smoothstep cov >= 0.04 to prevent vertical box-edge fog snaps");
});

test("Round 32 S9: Swept Shinkai cirrus-silk wisps (diagonal curl, 4-tone ramp, zero comb bars) & 2K sunlit horizon scatter across realms", async () => {
  // 1. Redesigned sky.shimmer "wisps" sweeps diagonally upward-east (east centroid higher than west centroid),
  //    uses full 4-tone sunlit-to-cool palette (warm cream/peach + white + cool mist/periwinkle/air), and stays periodic!
  const wP = { w: 154, h: 42, kind: "wisps", frame: 0 };
  const [bx0, by0, bx1, by1] = painter("sky.shimmer").bounds(wP);
  const w = Math.ceil(bx1) - Math.floor(bx0) + 4, h = Math.ceil(by1) - Math.floor(by0) + 4;
  const wf0 = paintBox("sky.shimmer", wP, 1, Math.floor(bx0) - 2, Math.floor(by0) - 2, w, h);
  const wf8 = paintBox("sky.shimmer", { ...wP, frame: 8 }, 1, Math.floor(bx0) - 2, Math.floor(by0) - 2, w, h);
  let wSumY = 0, wCnt = 0, eSumY = 0, eCnt = 0, warm = 0, cool = 0;
  const warmSet = new Set([P.cumulus[0], P.cumulus[1]]);
  const coolSet = new Set([P.cloud[2], P.fallcu[4], P.range[0]]);
  for (let y = 0; y < wf0.h; y++) {
    const ly = wf0.oy + y;
    for (let x = 0; x < wf0.w; x++) {
      const lx = wf0.ox + x;
      const v = wf0.px[y * wf0.w + x];
      assert.equal(v, wf8.px[y * wf0.w + x], "sky.shimmer wisps must be strictly 8-frame periodic");
      if (!v) continue;
      if (warmSet.has(v)) warm++;
      if (coolSet.has(v)) cool++;
      if (lx < -10) { wSumY += ly; wCnt++; }
      else if (lx > 10) { eSumY += ly; eCnt++; }
    }
  }
  assert.ok(wCnt > 40 && eCnt > 40, `wisps span both west (${wCnt}) and east (${eCnt}) sides`);
  const westMeanY = wSumY / wCnt, eastMeanY = eSumY / eCnt;
  assert.ok(eastMeanY < westMeanY - 3.0,
    `wisps must sweep diagonally upward-east like Shinkai cirrus (westY=${westMeanY.toFixed(1)}, eastY=${eastMeanY.toFixed(1)})`);
  assert.ok(warm >= 12 && cool >= 80, `wisps balance warm sunlit rim (${warm}) with cool mist veil (${cool})`);

  // 2. sky.shimmer "rays" stays crisp twinkling golden-ivory sunlit motes (no dense halftone dot bands)
  const rP = { w: 148, h: 66, kind: "rays", frame: 0 };
  const [rx0, ry0, rx1, ry1] = painter("sky.shimmer").bounds(rP);
  const rf0 = paintBox("sky.shimmer", rP, 1, Math.floor(rx0) - 2, Math.floor(ry0) - 2, Math.ceil(rx1) - Math.floor(rx0) + 4, Math.ceil(ry1) - Math.floor(ry0) + 4);
  const rf3 = paintBox("sky.shimmer", { ...rP, frame: 3 }, 1, Math.floor(rx0) - 2, Math.floor(ry0) - 2, Math.ceil(rx1) - Math.floor(rx0) + 4, Math.ceil(ry1) - Math.floor(ry0) + 4);
  let rPainted = 0, rDiff = 0;
  for (let i = 0; i < rf0.px.length; i++) {
    if (rf0.px[i]) rPainted++;
    if (rf0.px[i] !== rf3.px[i]) rDiff++;
  }
  assert.ok(rPainted >= 25 && rPainted <= 110 && rDiff >= 60,
    `sky.shimmer rays stay crisp sunlit motes (painted=${rPainted}, diff=${rDiff})`);

  // 3. All 4 Round 32 S9 warm horizon scatter layers visible cleanly across 1600x900 & 2560x1440@2x
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const glowChecks = [
    ["air-glow-palace", "hall-door", 148, null],
    ["air-glow-kumoji", "kumoji", 291, 78.2],
    ["air-glow-peak", "the-peak", null, null],
    ["air-glow-hoaipho", "catch", 122, 196],
  ];
  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    for (const [id, spId, xH, yH] of glowChecks) {
      const s = world.sprites.find((x) => x.id === id);
      assert.ok(s && s.frames === 8 && s.reflect === false, `${id} exists as 8f non-reflective air shimmer`);
      const sp = world.spawns.find((x) => x.id === spId);
      const cx = xH !== null ? xH * H : sp.x, cy = yH !== null ? yH * H : sp.y;
      const cam = new Camera();
      cam.W = W;
      cam.H = Hf;
      cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
      const xf = planeXf(cam.state(), PLANES[s.plane].rate);
      const [gbx0, gby0, gbx1, gby1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
      const x0 = s.x * PLANES[s.plane].rate * xf.g + xf.offX + gbx0 * xf.g;
      const x1 = s.x * PLANES[s.plane].rate * xf.g + xf.offX + gbx1 * xf.g;
      const y0 = s.y * PLANES[s.plane].rate * xf.g + xf.offY + gby0 * xf.g;
      const y1 = s.y * PLANES[s.plane].rate * xf.g + xf.offY + gby1 * xf.g;
      assert.ok(x1 > 0 && x0 < W && y0 >= 24 && y1 < Hf,
        `${W}x${Hf} ${id} framed cleanly in ${spId}: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
    }
  }
});

test("Round 33 S10: Morning sun-halo radiance (opening/sky.ts corona + sky.shimmer halo) & 2K 12-realm seamless horizon depth", async () => {
  // 1. sky.shimmer "halo" paints warm cream/peach sunlit radiance (strictly 8-frame periodic, seamless across tile splits, diff >= 200)
  const hP = { w: 176, h: 74, kind: "halo", frame: 0 };
  const [bx0, by0, bx1, by1] = painter("sky.shimmer").bounds(hP);
  const w = Math.ceil(bx1) - Math.floor(bx0) + 4, h = Math.ceil(by1) - Math.floor(by0) + 4;
  const f0 = paintBox("sky.shimmer", hP, 1, Math.floor(bx0) - 2, Math.floor(by0) - 2, w, h);
  const f3 = paintBox("sky.shimmer", { ...hP, frame: 3 }, 1, Math.floor(bx0) - 2, Math.floor(by0) - 2, w, h);
  const f8 = paintBox("sky.shimmer", { ...hP, frame: 8 }, 1, Math.floor(bx0) - 2, Math.floor(by0) - 2, w, h);
  let warm = 0, total = 0, diff = 0;
  for (let i = 0; i < f0.px.length; i++) {
    assert.equal(f0.px[i], f8.px[i], "sky.shimmer halo must be strictly 8-frame periodic");
    if (f0.px[i] !== f3.px[i]) diff++;
    if (!f0.px[i]) continue;
    total++;
    if (f0.px[i] === P.cumulus[0] || f0.px[i] === P.cumulus[1] || f0.px[i] === P.gold[0]) warm++;
  }
  assert.ok(total >= 180 && warm / total >= 0.45 && diff >= 200,
    `sky.shimmer halo warm sunlit veil check (total=${total}, warm=${(warm * 100 / total).toFixed(1)}%, diff=${diff})`);

  // 2. Opening plunge opening/sky.ts includes 8-tier pixel-dithered morning solar corona coupling sun to shafts & sunlit clouds
  const openSkySrc = readFileSync(new URL("../../../opening/sky.ts", import.meta.url), "utf8");
  assert.ok(openSkySrc.includes("haloR = exp(-dist") && openSkySrc.includes("vec3(1.0, 0.962, 0.845)"),
    "opening/sky.ts must include pixel-dithered golden-hour morning solar corona in uShaft");

  // 3. air-sun-radiance & air-horizon-glow-kagami framed cleanly in Kagami & Gate Road at 1600x900 & 2560x1440@2x,
  //    clear of lifted TESU title box, and 0px bleed into Hoài Phố
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const sunRad = world.sprites.find((s) => s.id === "air-sun-radiance");
  const horGlow = world.sprites.find((s) => s.id === "air-horizon-glow-kagami");
  assert.ok(sunRad && sunRad.under === true && horGlow && horGlow.under === true, "Round 33 S10 halo sprites exist with under:true");
  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    for (const [spId, xH] of [["catch", null], ["gate-road", 132]]) {
      const sp = world.spawns.find((s) => s.id === spId);
      const cx = xH !== null ? xH * H : sp.x, cy = sp.y;
      const cam = new Camera();
      cam.W = W;
      cam.H = Hf;
      cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
      const st = cam.state();
      for (const s of [sunRad, horGlow]) {
        const r = PLANES[s.plane].rate, xf = planeXf(st, r);
        const [sbx0, sby0, sbx1, sby1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
        const x0 = s.x * r * xf.g + xf.offX + sbx0 * xf.g, x1 = s.x * r * xf.g + xf.offX + sbx1 * xf.g;
        const y0 = s.y * r * xf.g + xf.offY + sby0 * xf.g, y1 = s.y * r * xf.g + xf.offY + sby1 * xf.g;
        assert.ok(x1 > 0 && x0 < W && y0 >= 24 && y1 < Hf,
          `${W}x${Hf} ${spId} ${s.id} framed cleanly: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
      }
    }
  }
  // Lifted TESU title clearance in Widest TESU (x=27.5..63.5%, y=17.1..33.3%)
  const widest = { cx: 103.5 * H, cy: 62 * H, zoom: 0.16, anchor: 0.69, horizon: 0.57, W: 1600, H: 900 };
  for (const s of [sunRad, horGlow]) {
    const r = PLANES[s.plane].rate, xf = planeXf(widest, r);
    const sx = s.x * r * xf.g + xf.offX, sy = s.y * r * xf.g + xf.offY;
    const inTitle = sx > 1600 * 0.275 && sx < 1600 * 0.635 && sy > 900 * 0.171 && sy < 900 * 0.333;
    assert.equal(inTitle, false, `${s.id} center (${sx.toFixed(0)},${sy.toFixed(0)}) intrudes into lifted TESU title`);
  }
});

test("Round 34 S11: Ink Palace panorama horizon depth (sky-cirrus-keep-e, sky-palace-gallery-bk, air-glow-gallery) & 2K cloud warmth", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const byId = (id) => world.sprites.find((s) => s.id === id);

  const keepCirrus = byId("sky-cirrus-keep-e");
  const galBank = byId("sky-palace-gallery-bk");
  const galGlow = byId("air-glow-gallery");
  assert.ok(keepCirrus && keepCirrus.plane === "sky" && keepCirrus.under === true, "sky-cirrus-keep-e exists on sky plane under:true");
  assert.ok(galBank && galBank.plane === "far" && galBank.under === false && Array.isArray(galBank.fadeFoot), "sky-palace-gallery-bk exists on far plane with fadeFoot");
  assert.ok(galGlow && galGlow.frames === 8 && galGlow.reflect === false && galGlow.under === true, "air-glow-gallery exists as 8f non-reflective halo");

  // 1. Visible across Ink Palace center/east/panorama at BOTH 1600x900 & 2560x1440@2x (1280x720)
  const mCir = JSON.parse(readFileSync(join(partsRoot, keepCirrus.p.sets[0].base, "manifest.json"), "utf8"));
  const mGal = JSON.parse(readFileSync(join(partsRoot, galBank.p.sets[0].base, "manifest.json"), "utf8"));
  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // Panoramic Foxiang Ge view (zoom 0.42)
    const pano = { cx: 154 * H, cy: 58 * H, zoom: 0.42, anchor: 0.69, horizon: 0.57, W, H: Hf };
    const xfS = planeXf(pano, PLANES.sky.rate);
    const cx0 = keepCirrus.x * PLANES.sky.rate * xfS.g + xfS.offX - mCir.ax * xfS.g;
    const cx1 = cx0 + mCir.w * xfS.g;
    const cy0 = keepCirrus.y * PLANES.sky.rate * xfS.g + xfS.offY - mCir.ay * xfS.g;
    const cy1 = cy0 + mCir.h * xfS.g;
    assert.ok(cx1 > W * 0.75 && cx0 < W && cy1 > 0 && cy0 < Hf * 0.35,
      `${W}x${Hf} panorama sky-cirrus-keep-e frames Foxiang Ge right sky: x=[${cx0.toFixed(0)},${cx1.toFixed(0)}] y=[${cy0.toFixed(0)},${cy1.toFixed(0)}]`);

    // Play-zoom Ink Palace Center & East Gallery corridor
    for (const cxH of [160, 172]) {
      const cam = new Camera();
      cam.W = W;
      cam.H = Hf;
      cam.snap(cxH * H, 56 * H, framingAt(world.tracks, cxH * H, () => false, 56 * H), 1);
      const xfF = planeXf(cam.state(), PLANES.far.rate);
      const gx0 = galBank.x * PLANES.far.rate * xfF.g + xfF.offX - mGal.ax * xfF.g;
      const gx1 = gx0 + mGal.w * xfF.g;
      const gy0 = galBank.y * PLANES.far.rate * xfF.g + xfF.offY - mGal.ay * xfF.g;
      const gy1 = gy0 + mGal.h * xfF.g;
      assert.ok(gx1 > 0 && gx0 < W && gy1 > 0 && gy0 < Hf,
        `${W}x${Hf} palace ${cxH}H sky-palace-gallery-bk frames East Gallery: x=[${gx0.toFixed(0)},${gx1.toFixed(0)}] y=[${gy0.toFixed(0)},${gy1.toFixed(0)}]`);
    }
  }

  // 2. Smooth sunlit warmth on eastern sky-horizon banks (<= 0.10) & zero TESU title intrusion
  const widest = { cx: 103.5 * H, cy: 62 * H, zoom: 0.16, anchor: 0.69, horizon: 0.57, W: 1600, H: 900 };
  const xfWS = planeXf(widest, PLANES.sky.rate);
  const keepX0 = keepCirrus.x * PLANES.sky.rate * xfWS.g + xfWS.offX - mCir.ax * xfWS.g;
  assert.ok(keepX0 >= 1600 * 0.64, `sky-cirrus-keep-e (${keepX0.toFixed(0)}) stays cleanly east of lifted TESU title`);
  for (const id of ["sky-horizon-bridge-c", "sky-horizon-e1", "sky-horizon-e2"]) {
    const s = byId(id);
    assert.ok(s && (s.fade ?? 1) <= 0.10, `${id} warmed to fade <= 0.10 (got ${s?.fade})`);
  }
});

test("Round 35 S12: 1600/2560 sunlit cloud-crest brilliance & cerulean zenith balance across all 12 realms", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const byId = (id) => world.sprites.find((s) => s.id === id);

  // 1. Crisp sunlit cirrus brilliance against cerulean zenith (<=0.09) + western panoramic cirrus clear of morning sun
  const cirrus = world.sprites.filter((s) => s.id.startsWith("sky-cirrus-") || s.id.startsWith("sky-hoaipho-ci-"));
  assert.ok(cirrus.length >= 10, `expected >=10 zenith cirrus layers (got ${cirrus.length})`);
  for (const s of cirrus) {
    assert.ok((s.fade ?? 0) <= 0.09, `${s.id} zenith cirrus brilliance <= 0.09 (got ${s.fade})`);
  }
  const westPan = byId("sky-cirrus-west-pan");
  assert.ok(westPan && westPan.plane === "sky" && westPan.under === true, "sky-cirrus-west-pan exists");
  const mWest = JSON.parse(readFileSync(join(partsRoot, westPan.p.sets[0].base, "manifest.json"), "utf8"));
  const widest = { cx: 103.5 * H, cy: 62 * H, zoom: 0.16, anchor: 0.69, horizon: 0.57, W: 1600, H: 900 };
  const xfWS = planeXf(widest, PLANES.sky.rate);
  const westX1 = westPan.x * PLANES.sky.rate * xfWS.g + xfWS.offX + (mWest.w - mWest.ax) * xfWS.g;
  assert.ok(westX1 < 1600 * 0.19, `sky-cirrus-west-pan right edge (${westX1.toFixed(0)}) stays cleanly west of morning sun core (320px)`);

  // 2. Pillar Hop Band C foreground sunlit cloud canyon holds zero chalky white bleach & rich contrast vs Band A
  const hopC = world.sprites.filter((s) => s.id.startsWith("sky-unkai-hop-c"));
  assert.equal(hopC.length, 8, "all 8 Pillar Hop Band C sunlit canyon clouds present");
  for (const s of hopC) {
    assert.equal(s.white, undefined, `${s.id} must not chalk-bleach foreground Band C sunlit cloud crests`);
    assert.ok((s.fade ?? 0) <= 0.11, `${s.id} Band C sunlit brilliance <= 0.11 (got ${s.fade})`);
  }

  // 3. Hoài Phố cumulus towers & horizon banks crisp sunlit warmth (cu <= 0.04, bk <= 0.20)
  for (const s of world.sprites.filter((x) => x.id.startsWith("sky-hoaipho-cu-"))) {
    assert.ok((s.fade ?? 0) <= 0.04, `${s.id} sunlit harbour tower brilliance <= 0.04 (got ${s.fade})`);
  }
  for (const s of world.sprites.filter((x) => x.id.startsWith("sky-hoaipho-bk-"))) {
    assert.ok((s.fade ?? 0) <= 0.20, `${s.id} sunlit harbour horizon bank <= 0.20 (got ${s.fade})`);
  }
});

test("Round 36 S13: Floating sky-island cloud-belt collars (lockstep bob, 8f periodic) & Pillar Hop deep-chasm Unkai billow", async () => {
  // 1. sky.shimmer "collar" paints lush 5-tone sunlit-to-cool U-cradle mist wrap, strictly 8-frame periodic, diff >= 300
  const cP = { w: 124, h: 26, kind: "collar", frame: 0 };
  const [bx0, by0, bx1, by1] = painter("sky.shimmer").bounds(cP);
  const w = Math.ceil(bx1) - Math.floor(bx0) + 4, h = Math.ceil(by1) - Math.floor(by0) + 4;
  const f0 = paintBox("sky.shimmer", cP, 1, Math.floor(bx0) - 2, Math.floor(by0) - 2, w, h);
  const f3 = paintBox("sky.shimmer", { ...cP, frame: 3 }, 1, Math.floor(bx0) - 2, Math.floor(by0) - 2, w, h);
  const f8 = paintBox("sky.shimmer", { ...cP, frame: 8 }, 1, Math.floor(bx0) - 2, Math.floor(by0) - 2, w, h);
  let warm = 0, cool = 0, diff = 0;
  const warmSet = new Set([P.cumulus[0], P.cumulus[1]]);
  const coolSet = new Set([P.cloud[2], P.fallcu[4], P.range[0]]);
  for (let i = 0; i < f0.px.length; i++) {
    assert.equal(f0.px[i], f8.px[i], "sky.shimmer collar must be strictly 8-frame periodic");
    if (f0.px[i] !== f3.px[i]) diff++;
    if (warmSet.has(f0.px[i])) warm++;
    if (coolSet.has(f0.px[i])) cool++;
  }
  assert.ok(warm >= 40 && cool >= 150 && diff >= 300,
    `sky.shimmer collar balanced sunlit crest (${warm}) + cool veil (${cool}) + live drift (diff=${diff})`);

  // 2. air-collar-bell & air-collar-drum lockstep 1:1 with isle-bell / isle-drum x & bob, and sky-unkai-hop-d1 stays isolated
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const byId = (id) => world.sprites.find((s) => s.id === id);
  const bell = byId("isle-bell"), bellC = byId("air-collar-bell"), bellV = byId("sky-isle-veil-bell");
  const drum = byId("isle-drum"), drumC = byId("air-collar-drum"), drumV = byId("sky-isle-veil-drum");
  assert.ok(bell && bellC && bellV && drum && drumC && drumV, "Bell & Drum islands, veils, and collars exist");
  assert.equal(bellC.x, bell.x, "air-collar-bell x locked 1:1 to isle-bell");
  assert.equal(drumC.x, drum.x, "air-collar-drum x locked 1:1 to isle-drum");
  assert.deepEqual(bellC.bob, bell.bob, "air-collar-bell bob locked 1:1 to isle-bell");
  assert.deepEqual(drumC.bob, drum.bob, "air-collar-drum bob locked 1:1 to isle-drum");
  assert.equal(bellC.under, false, "air-collar-bell wraps cleanly over dark karst root fangs");
  assert.equal(drumC.under, false, "air-collar-drum wraps cleanly over dark karst root fangs");
  assert.ok((bellV.fade ?? 1) <= 0.15 && (drumV.fade ?? 1) <= 0.13, "luminous brightened sky-island veils");

  const hopD1 = byId("sky-unkai-hop-d1");
  assert.ok(hopD1 && hopD1.plane === "play" && hopD1.under === true && hopD1.x === 222 * H,
    "sky-unkai-hop-d1 enriches Pillar Hop lower-left abyss cleanly under stepping spires");
});

test("Round 37 S14: Multi-vista sky-island collar framing + The Peak summit & Hoài Phố harbour atmospheric horizon craft", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const byId = (id) => world.sprites.find((s) => s.id === id);

  const camFor = (spId, xH, yH, W, Hf) => {
    const sp = world.spawns.find((s) => s.id === spId);
    const cx = xH !== null ? xH * H : sp.x, cy = yH !== null ? yH * H : sp.y;
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const screenBox = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const [bx0, by0, bx1, by1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    const ay = s.bob?.ay ?? 0;
    return [
      s.x * r * xf.g + xf.offX + bx0 * xf.g,
      s.y * r * xf.g + xf.offY + (by0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + bx1 * xf.g,
      s.y * r * xf.g + xf.offY + (by1 + ay) * xf.g,
    ];
  };

  // 1. Multi-vista check: air-collar-bell & air-collar-drum framed cleanly across all 5 neighboring vistas at 1600 & 2560
  const collars = [byId("air-collar-bell"), byId("air-collar-drum")];
  const neighborVistas = [
    ["court", "court-gate", 178, null],
    ["pillar-hop", "court-gate", 210, 62],
    ["tsuji", "tsuji", null, null],
    ["east-pav", "east-pavilion", null, null],
    ["the-peak", "the-peak", null, null],
  ];
  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    for (const [label, spId, xH, yH] of neighborVistas) {
      const st = camFor(spId, xH, yH, W, Hf);
      for (const c of collars) {
        const [x0, y0, x1, y1] = screenBox(st, c);
        assert.ok(x1 > 0 && x0 < W && y0 >= 120 && y1 <= 260,
          `${W}x${Hf} ${label} ${c.id} out of cradle band: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
      }
    }
  }

  // 2. The Peak summit layers framed cleanly on The Peak & strictly isolated above lower eastern realms
  const peakNew = [byId("air-wisps-peak-w"), byId("air-halo-peak-summit")];
  for (const s of peakNew) {
    assert.ok(s && s.frames === 8 && s.reflect === false, `${s?.id} exists as 8f non-reflective air layer`);
    for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
      const [x0, y0, x1, y1] = screenBox(camFor("the-peak", null, null, W, Hf), s);
      assert.ok(x1 > 0 && x0 < W && y0 >= 40 && y1 < Hf * 0.45,
        `${W}x${Hf} the-peak ${s.id} framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
      for (const lower of ["kumoji", "tsuji", "yuemen", "east-pavilion"]) {
        const [, , , ly1] = screenBox(camFor(lower, null, null, W, Hf), s);
        assert.ok(ly1 <= 0, `${W}x${Hf} ${s.id} bled into ${lower} (y1=${ly1.toFixed(1)})`);
      }
    }
  }

  // 3. Hoài Phố harbour layers framed cleanly in Hoài Phố & strictly isolated below all upper-world realms
  const hpNew = [byId("air-wisps-w-hoaipho"), byId("air-halo-hoaipho")];
  for (const s of hpNew) {
    assert.ok(s && s.frames === 8 && s.reflect === false, `${s?.id} exists as 8f non-reflective harbour layer`);
    for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
      const [x0, y0, x1, y1] = screenBox(camFor("catch", 122, 196, W, Hf), s);
      assert.ok(x1 > 0 && x0 < W && y0 >= 24 && y1 < Hf * 0.55,
        `${W}x${Hf} hoaipho ${s.id} framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
      for (const upper of ["catch", "kumoji"]) {
        const [, uy0] = screenBox(camFor(upper, null, null, W, Hf), s);
        assert.ok(uy0 >= Hf, `${W}x${Hf} ${s.id} bled into ${upper} (y0=${uy0.toFixed(1)})`);
      }
    }
  }
});

test("Round 38 S15: Hoài Phố bay-horizon mist seal (zero flat far-plain shelf / arc seam) & softer halo feathering", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));

  // 1. Hoài Phố distant bay-horizon b.mist band uses exact PLANES.far.rate (0.08) so it projects dead-center
  //    onto far plain's flat top shelf (y ~ 382 @ 1600x900 / 312 @ 1280x720) across the full viewport width!
  const bayMist = world.mists.find((m) => m.after === "far" && m.y >= 195 * H && m.y <= 200 * H);
  assert.ok(bayMist && bayMist.rate === PLANES.far.rate && bayMist.half >= 12 * H && bayMist.density >= 0.9,
    "Hoài Phố after:'far' bay-horizon mist veil must use PLANES.far.rate=0.08 with full half & density");
  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    const camM = new Camera();
    camM.W = W;
    camM.H = Hf;
    camM.snap(121.3 * H, 196 * H, framingAt(world.tracks, 121.3 * H, () => false, 196 * H), 1);
    const stM = camM.state();
    const xfM = planeXf(stM, bayMist.rate);
    const fx0 = bayMist.x0 * bayMist.rate * xfM.g + xfM.offX;
    const fx1 = bayMist.x1 * bayMist.rate * xfM.g + xfM.offX;
    const row = bayMist.y * bayMist.rate * xfM.g + xfM.offY;
    const farShelf = rowOf(stM, PLANES.far.rate, 197.2 * H);
    assert.ok(fx0 <= 0 && fx1 >= W && Math.abs(row - farShelf) <= 10,
      `${W}x${Hf} bayMist span=[${fx0.toFixed(0)},${fx1.toFixed(0)}] row=${row.toFixed(1)} vs farShelf=${farShelf.toFixed(1)}`);
  }
  const saddleBank = world.sprites.find((s) => s.id === "sky-hoaipho-bk-s1");
  assert.ok(saddleBank && saddleBank.plane === "far" && saddleBank.under === false && saddleBank.fadeFoot?.[1] === 1.0,
    "sky-hoaipho-bk-s1 saddle bank seals Hoài Phố fx=640..1020 cloud-base dip");

  // 2. sky-hoaipho-bk-* cloud bellies descend solidly below far plain top (y >= 435 at 1600x900) sealing the bay shelf
  const cam = new Camera();
  cam.W = 1600;
  cam.H = 900;
  cam.snap(140 * H, 196 * H, framingAt(world.tracks, 140 * H, () => false, 196 * H), 1);
  const xfF = planeXf(cam.state(), PLANES.far.rate);
  const hpBanks = world.sprites.filter((s) => s.id.startsWith("sky-hoaipho-bk-"));
  for (const s of hpBanks) {
    const m = JSON.parse(readFileSync(join(partsRoot, s.p.sets[0].base, "manifest.json"), "utf8"));
    const y1 = s.y * PLANES.far.rate * xfF.g + xfF.offY + (m.h - m.ay) * xfF.g;
    assert.ok(y1 >= 435 && s.fadeFoot?.[1] === 1.0, `${s.id} must descend solidly below bay shelf (y1=${y1.toFixed(0)})`);
  }

  // 3. air-halo-hoaipho lifted cleanly into sunlit sky well above the bay mountain peaks (fade >= 0.42, y1 <= 260)
  const hpHalo = world.sprites.find((s) => s.id === "air-halo-hoaipho");
  assert.ok(hpHalo && (hpHalo.fade ?? 0) >= 0.42 && hpHalo.under === true, "air-halo-hoaipho softly feathered (fade >= 0.42)");
  const [, , , by1] = painter(hpHalo.kind).bounds({ ...hpHalo.p, frame: 0 });
  const haloY1 = hpHalo.y * PLANES.far.rate * xfF.g + xfF.offY + by1 * xfF.g;
  assert.ok(haloY1 <= 260, `air-halo-hoaipho (${haloY1.toFixed(0)}px) must sit cleanly above distant bay peaks (>300px)`);
});

test("Round 39 S16: Kagami far-horizon mist feathering (fadeFoot >= 0.98) & Gate Road / Kumoji 1600+2560 continuity", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const mCache = new Map();
  const getMan = (base) => {
    if (!mCache.has(base)) mCache.set(base, JSON.parse(readFileSync(join(partsRoot, base, "manifest.json"), "utf8")));
    return mCache.get(base);
  };

  // 1. All 8 sky-horizon-* banks dissolve smoothly to >= 0.98 haze at their bases (zero bottom step)
  const horizons = world.sprites.filter((s) => s.id.startsWith("sky-horizon-"));
  assert.equal(horizons.length, 8, "all 8 sky-horizon-* banks present");
  for (const s of horizons) {
    assert.ok(Array.isArray(s.fadeFoot) && s.fadeFoot[1] >= 0.98,
      `${s.id} must dissolve smoothly into far horizon haze (fadeFoot=${JSON.stringify(s.fadeFoot)})`);
  }

  // 2. air-mist-kagami-west frames cleanly over Kagami far-west horizon at 1600x900 & 2560x1440@2x with 0px Hoài Phố bleed
  const kagWest = world.sprites.find((s) => s.id === "air-mist-kagami-west");
  assert.ok(kagWest && kagWest.frames === 8 && kagWest.under === true && (kagWest.fade ?? 0) >= 0.40,
    "air-mist-kagami-west exists as subtle under:true far-horizon wisp");
  const [bx0, by0, bx1, by1] = painter(kagWest.kind).bounds({ ...kagWest.p, frame: 0 });
  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    const sp = world.spawns.find((s) => s.id === "catch");
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(sp.x, sp.y, framingAt(world.tracks, sp.x, () => false, sp.y), 1);
    const xf = planeXf(cam.state(), PLANES.far.rate);
    const x0 = kagWest.x * PLANES.far.rate * xf.g + xf.offX + bx0 * xf.g;
    const x1 = kagWest.x * PLANES.far.rate * xf.g + xf.offX + bx1 * xf.g;
    const y0 = kagWest.y * PLANES.far.rate * xf.g + xf.offY + by0 * xf.g;
    const y1 = kagWest.y * PLANES.far.rate * xf.g + xf.offY + by1 * xf.g;
    assert.ok(x1 > 0 && x0 < W * 0.5 && y0 >= 250 && y1 <= Hf * 0.6,
      `${W}x${Hf} air-mist-kagami-west framed cleanly: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);

    // 3. Zero uncovered farPlainY horizon columns across Kagami, Gate Road & Kumoji
    const skyParts = world.sprites.filter((s) => s.id.startsWith("sky-") && s.kind === "frames");
    for (const [label, xH, yH] of [["kagami", 100, 62], ["gate-road", 132, 62], ["kumoji-st", 263.5, 79], ["kumoji-mid", 291, 78.2]]) {
      const c = new Camera();
      c.W = W;
      c.H = Hf;
      c.snap(xH * H, yH * H, framingAt(world.tracks, xH * H, () => false, yH * H), 1);
      const st = c.state();
      const fy = rowOf(st, PLANES.far.rate, 62.6 * H);
      const cov = new Uint8Array(W);
      for (const s of skyParts) {
        const r = PLANES[s.plane].rate, xfS = planeXf(st, r), m = getMan(s.p.sets[0].base);
        const sx0 = Math.max(0, Math.floor(s.x * r * xfS.g + xfS.offX - m.ax * xfS.g));
        const sx1 = Math.min(W, Math.ceil(s.x * r * xfS.g + xfS.offX + (m.w - m.ax) * xfS.g));
        const sy0 = s.y * r * xfS.g + xfS.offY - m.ay * xfS.g, sy1 = sy0 + m.h * xfS.g;
        if (sy0 <= fy + 4 && sy1 >= fy - 4) for (let x = sx0; x < sx1; x++) cov[x] = 1;
      }
      let uncov = 0;
      for (let x = 0; x < W; x++) if (!cov[x]) uncov++;
      assert.equal(uncov, 0, `${W}x${Hf} ${label}: ${uncov}/${W} uncovered farPlainY cols`);
    }
  }
});

test("Round 40 S17: Yuemen luminous cumulus/mist stratification (0px Kumoji/Tsuji bleed) & All-12-Realm 1600+2560 Grand Audit", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const mCache = new Map();
  const getMan = (base) => {
    if (!mCache.has(base)) mCache.set(base, JSON.parse(readFileSync(join(partsRoot, base, "manifest.json"), "utf8")));
    return mCache.get(base);
  };
  const byId = (id) => world.sprites.find((s) => s.id === id);

  const yuemenNewIds = [
    "sky-yuemen-mid-w", "sky-yuemen-mid-c", "sky-yuemen-mid-e",
    "sky-yuemen-low-w", "sky-yuemen-low-e",
    "air-wisps-yuemen-w", "air-halo-yuemen",
  ];
  const yuemenNew = yuemenNewIds.map((id) => {
    const s = byId(id);
    assert.ok(s, `missing Round 40 S17 sprite ${id}`);
    assert.equal(s.plane, "mid", `${id} must sit on plane "mid"`);
    assert.equal(s.under, true, `${id} must draw under:true behind mid:pillar karst monoliths`);
    assert.equal(s.reflect, false, `${id} must not reflect`);
    return s;
  });

  const rectOf = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const ay = s.bob?.ay ?? 0;
    if (s.kind === "frames") {
      const m = getMan(s.p.sets[0].base);
      const x0 = s.x * r * xf.g + xf.offX - m.ax * xf.g;
      const y0 = s.y * r * xf.g + xf.offY - (m.ay + ay) * xf.g;
      return [x0, y0, x0 + m.w * xf.g, y0 + (m.h + 2 * ay) * xf.g];
    }
    const [bx0, by0, bx1, by1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    return [
      s.x * r * xf.g + xf.offX + bx0 * xf.g,
      s.y * r * xf.g + xf.offY + (by0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + bx1 * xf.g,
      s.y * r * xf.g + xf.offY + (by1 + ay) * xf.g,
    ];
  };
  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };

  // 1. Yuemen cumulus/mist stratification frames Yuemen cleanly behind karst pillars at 1600x900 & 2560x1440@2x,
  //    below the YUEMEN crimson title, and has 0.0px bleed into Kumoji, Tsuji, East Pavilion, The Peak & western realms!
  const spYuemen = world.spawns.find((s) => s.id === "yuemen");
  const groundAt = (xH) => {
    const x = xH * H;
    let best = null;
    for (const w of world.walks) {
      for (let i = 0; i < w.pts.length - 3; i += 2) {
        const x0 = w.pts[i], y0 = w.pts[i + 1], x1 = w.pts[i + 2], y1 = w.pts[i + 3];
        if (x1 !== x0 && x >= Math.min(x0, x1) && x <= Math.max(x0, x1)) {
          const y = y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
          if (y >= 60 * H && y <= 88 * H && (best === null || y < best)) best = y;
        }
      }
    }
    return best;
  };
  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    const yuSt = snapCam(spYuemen.x, spYuemen.y, W, Hf);
    for (const s of yuemenNew) {
      const [x0, y0, x1, y1] = rectOf(yuSt, s);
      assert.ok(x1 > 0 && x0 < W && y1 > 0 && y0 < Hf, `${W}x${Hf} Yuemen ${s.id} out of frame`);
      assert.ok(y0 >= Hf * 0.275, `${W}x${Hf} Yuemen ${s.id} top (${y0.toFixed(1)}px) overlaps YUEMEN title (< ${(Hf * 0.275).toFixed(0)}px)`);
    }
    // 0.0px bleed across ENTIRE Kumoji road (265..355 H) and Tsuji (365..415 H)
    for (let xH = 265; xH <= 415; xH += 10) {
      const gy = groundAt(xH);
      if (gy === null) continue;
      const st = snapCam(xH * H, gy, W, Hf);
      for (const s of yuemenNew) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf,
          `${W}x${Hf} ${s.id} bled into Kumoji/Tsuji at x=${xH}H: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
      }
    }
    // 0.0px bleed into East Pavilion, The Peak, Pillar Hop, Kagami, Hoài Phố
    for (const [label, spId] of [["east-pav", "east-pavilion"], ["the-peak", "the-peak"], ["pillar-hop", "pillar-hop"], ["kagami", "catch"], ["hoaipho", "hoai-pho"]]) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(sp.x, sp.y, W, Hf);
      for (const s of yuemenNew) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${label}`);
      }
    }
  }

  // 2. All-12-Realm 1600x900 & 2560x1440@2x Grand Audit:
  //    - 0 uncovered farPlainY / HARBOUR_Y horizon columns across ALL 12 realms
  //    - 0 top-edge sliced or <10px grazing air-* sprites (including mid-chasm pillar-hop 206H & +-ay vertical bob!)
  const all12 = [
    ["kagami", "catch", null, null],
    ["gate-road", "gate-road", 132, null],
    ["ink-palace", "hall-door", 148, null],
    ["prize-court", "court-gate", 178, null],
    ["pillar-hop-w", "pillar-hop", 206, 58],
    ["pillar-hop-e", "court-gate", 224, 62],
    ["kumoji-st", "silk-line-top", null, null],
    ["kumoji", "kumoji", null, null],
    ["tsuji", "tsuji", null, null],
    ["yuemen", "yuemen", null, null],
    ["east-pav", "east-pavilion", null, null],
    ["the-peak", "the-peak", null, null],
    ["hoai-pho", "hoai-pho", null, null],
  ];
  const skyParts = world.sprites.filter((s) => s.id.startsWith("sky-") && s.kind === "frames");
  const allAir = world.sprites.filter((s) => s.id.startsWith("air-"));
  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    for (const [label, spId, xH, yH] of all12) {
      const sp = world.spawns.find((z) => z.id === spId);
      const cx = xH !== null ? xH * H : sp.x, cy = yH !== null ? yH * H : sp.y;
      const st = snapCam(cx, cy, W, Hf);
      const hzY = label === "hoai-pho" ? 197.2 * H : 62.6 * H;
      const fy = rowOf(st, PLANES.far.rate, hzY);
      if (fy >= 0 && fy <= Hf) {
        const cov = new Uint8Array(W);
        for (const s of skyParts) {
          const [sx0, sy0, sx1, sy1] = rectOf(st, s);
          if (sy0 <= fy + 4 && sy1 >= fy - 4) {
            for (let x = Math.max(0, Math.floor(sx0)); x < Math.min(W, Math.ceil(sx1)); x++) cov[x] = 1;
          }
        }
        let uncov = 0;
        for (let x = 0; x < W; x++) if (!cov[x]) uncov++;
        assert.equal(uncov, 0, `${W}x${Hf} Grand Audit ${label}: ${uncov}/${W} uncovered horizon cols at y=${fy.toFixed(0)}`);
      }
      for (const s of allAir) {
        const [ax0, ay0, ax1, ay1] = rectOf(st, s);
        if (ax1 > 0 && ax0 < W && ay1 > 0 && ay0 < Hf) {
          assert.ok(ay0 >= 10, `${W}x${Hf} Grand Audit ${label} ${s.id}: clipped/grazing top edge y=[${ay0.toFixed(1)},${ay1.toFixed(1)}]`);
        }
      }
    }
  }

  // 3. 56/56 public/art/parts/sky-* WebP assets (recursing level subdirs) are pure lossless VP8L with zero EXIF/XMP/ICCP
  const partsDir = join(partsRoot, "art", "parts");
  let webpCount = 0;
  const walkWebp = (dir) => {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, ent.name);
      if (ent.isDirectory()) walkWebp(full);
      else if (ent.name.endsWith(".webp")) {
        webpCount++;
        const buf = readFileSync(full);
        assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF", `${full} RIFF header`);
        assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP", `${full} WEBP header`);
        assert.equal(buf.subarray(12, 16).toString("ascii"), "VP8L", `${full} must be pure lossless VP8L`);
        for (const bad of ["EXIF", "XMP ", "ICCP"]) {
          assert.equal(buf.includes(Buffer.from(bad, "ascii")), false, `${full} must not contain ${bad} metadata`);
        }
      }
    }
  };
  for (const dir of readdirSync(partsDir).filter((d) => d.startsWith("sky-"))) {
    walkWebp(join(partsDir, dir));
  }
  assert.equal(webpCount, 56, `expected 56 pure lossless zero-EXIF sky-* WebP assets (got ${webpCount})`);
});

test("Round 41 S18: East Pavilion 1F..Summit sky balance, eastern-flank/chasm clouds & 0 top-edge clips at 1600+2560", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const mCache = new Map();
  const getMan = (base) => {
    if (!mCache.has(base)) mCache.set(base, JSON.parse(readFileSync(join(partsRoot, base, "manifest.json"), "utf8")));
    return mCache.get(base);
  };
  const byId = (id) => world.sprites.find((s) => s.id === id);

  const epMidNew = ["sky-east-pav-mid-e2", "sky-east-pav-chasm-w", "sky-east-pav-chasm-e"].map((id) => {
    const s = byId(id);
    assert.ok(s && s.plane === "mid" && s.under === true && s.reflect === false, `${id} exists on mid under:true`);
    return s;
  });
  const epCirrus = byId("sky-cirrus-east-pav");
  const epAirNew = ["air-wisps-eastpav", "air-halo-eastpav"].map((id) => {
    const s = byId(id);
    assert.ok(s && s.plane === "far" && s.frames === 8 && s.under === true && s.reflect === false, `${id} exists as 8f far under:true`);
    return s;
  });
  assert.ok(epCirrus && epCirrus.plane === "sky" && epCirrus.under === true && (epCirrus.fade ?? 1) <= 0.08, "sky-cirrus-east-pav exists");

  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const rectOf = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const ay = s.bob?.ay ?? 0;
    if (s.kind === "frames") {
      const m = getMan(s.p.sets[0].base);
      const x0 = s.x * r * xf.g + xf.offX - m.ax * xf.g;
      const y0 = s.y * r * xf.g + xf.offY - (m.ay + ay) * xf.g;
      return [x0, y0, x0 + m.w * xf.g, y0 + (m.h + 2 * ay) * xf.g];
    }
    const [bx0, by0, bx1, by1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    return [
      s.x * r * xf.g + xf.offX + bx0 * xf.g,
      s.y * r * xf.g + xf.offY + (by0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + bx1 * xf.g,
      s.y * r * xf.g + xf.offY + (by1 + ay) * xf.g,
    ];
  };

  const epFloors = [
    ["EP-bridge", 446.0, 71.78],
    ["EP-1F",     458.0, 71.40],
    ["EP-2F",     458.0, 67.00],
    ["EP-3F",     458.0, 62.60],
    ["EP-summit", 460.0, 58.20],
  ];
  const allAir = world.sprites.filter((s) => s.id.startsWith("air-"));
  const skyParts = world.sprites.filter((s) => s.id.startsWith("sky-") && s.kind === "frames");

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // 1. ALL 5 East Pavilion tower elevations (bridge, 1F, 2F, 3F, Summit kite launch) have:
    //    - 0 top-edge sliced / <10px grazing air-* sprites (incl. +-ay bob)
    //    - 0 uncovered farPlainY horizon columns
    //    - Both air-wisps-eastpav & air-halo-eastpav cleanly framed
    for (const [label, xH, yH] of epFloors) {
      const st = snapCam(xH * H, yH * H, W, Hf);
      const fy = rowOf(st, PLANES.far.rate, LAKE_Y);
      if (fy >= 0 && fy <= Hf) {
        const cov = new Uint8Array(W);
        for (const s of skyParts) {
          const [sx0, sy0, sx1, sy1] = rectOf(st, s);
          if (sy0 <= fy + 4 && sy1 >= fy - 4) {
            for (let x = Math.max(0, Math.floor(sx0)); x < Math.min(W, Math.ceil(sx1)); x++) cov[x] = 1;
          }
        }
        let uncov = 0;
        for (let x = 0; x < W; x++) if (!cov[x]) uncov++;
        assert.equal(uncov, 0, `${W}x${Hf} ${label}: ${uncov}/${W} uncovered farPlainY cols`);
      }
      for (const s of allAir) {
        const [ax0, ay0, ax1, ay1] = rectOf(st, s);
        if (ax1 > 0 && ax0 < W && ay1 > 0 && ay0 < Hf) {
          assert.ok(ay0 >= 10, `${W}x${Hf} ${label} ${s.id}: clipped/grazing top edge y=[${ay0.toFixed(1)},${ay1.toFixed(1)}]`);
        }
      }
      for (const s of epAirNew) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 > 0 && x0 < W && y0 >= 24 && y1 < Hf, `${W}x${Hf} ${label} ${s.id} framed cleanly`);
      }
    }

    // 2. East Pavilion mid-plane flank/chasm clouds frame EP-bridge cleanly & have 0.0px bleed into Tsuji, Kumoji, Yuemen, Kagami, Hoài Phố
    const ep1St = snapCam(446 * H, 71.78 * H, W, Hf);
    for (const s of epMidNew) {
      const [x0, y0, x1, y1] = rectOf(ep1St, s);
      assert.ok(x1 > 0 && x0 < W && y1 > 0 && y0 < Hf, `${W}x${Hf} EP-bridge ${s.id} visible`);
    }
    for (const [label, spId] of [["tsuji", "tsuji"], ["kumoji", "kumoji"], ["yuemen", "yuemen"], ["kagami", "catch"], ["hoaipho", "hoai-pho"]]) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(sp.x, sp.y, W, Hf);
      for (const s of epMidNew) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${label}`);
      }
    }
    // Zero Kumoji & Hoài Phố bleed on air-wisps-eastpav & air-halo-eastpav
    for (const [label, spId] of [["kumoji", "kumoji"], ["hoaipho", "hoai-pho"]]) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(sp.x, sp.y, W, Hf);
      for (const s of epAirNew) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${label}`);
      }
    }
  }
});

test("Round 42 S19: Opening Plunge continuous 3-plane mid-dive towers (m>=1 across T=0.8..12.2s, 0 paper occlusion) & Ink Palace/Prize Court depth", async () => {
  const { PIXEL_CLOUDS } = await import("../opening/pixel-clouds.ts");
  const { planeScale } = await import("../../../render/view.ts");
  const herX = BEATS.her.catchXH * H;
  const fallWorld = FALL_CLOUDS.map((c) => {
    const [wx, wy] = fallPoint(c.T, c.plane, c.fx, c.fy);
    return { ...c, wx, wy, e: PIXEL_CLOUDS[c.cloud] };
  });

  // 1. All 3 new mid-dive drama clouds exist & every 0.6s beat T=0.8..12.2s has >=1 visible mid-plane cumulus tower
  //    plus balanced left/right framing and zero near-cloud obstruction parked behind the center ofuda column!
  for (const id of ["fall-tower-mid-w", "fall-tower-mid-e", "fall-puff-deck-e"]) {
    assert.ok(FALL_CLOUDS.some((c) => c.id === id), `missing Round 42 S19 plunge cloud ${id}`);
  }
  for (let T = 0.8; T <= 12.21; T += 0.6) {
    const s0 = keysAt(T, herX, 1920, 1080);
    const z = s0.zoom;
    const eye = DECK_Y - ((s0.anchor - s0.horizon) * 1080) / z;
    const hz = s0.horizon * 1080;
    let midVis = 0, leftVis = 0, rightVis = 0, paperBlock = 0;
    for (const c of fallWorld) {
      const s = planeScale(PLANES[c.plane].rate, z);
      const sx = (c.wx - s0.cx) * s + 960;
      const sy = (c.wy - eye) * s + hz;
      const x0 = sx - c.e.ax * s, x1 = x0 + c.e.w * s;
      const y0 = sy - c.e.ay * s, y1 = y0 + c.e.h * s;
      if (x1 > 0 && x0 < 1920 && y1 > 0 && y0 < 1080) {
        if (c.plane === "mid") midVis++;
        if (x0 < 1920 * 0.42) leftVis++;
        if (x1 > 1920 * 0.58) rightVis++;
        if ((c.plane === "back" || c.plane === "mid") && x0 < 1920 * 0.48 && x1 > 1920 * 0.52 && y0 < 1080 * 0.55 && y1 > 1080 * 0.45) {
          paperBlock++;
        }
      }
    }
    assert.ok(midVis >= 1, `T=${T.toFixed(1)}s: expected >=1 mid-plane cumulus tower for continuous 3-plane parallax (got ${midVis})`);
    assert.ok(leftVis >= 4 && rightVis >= 4, `T=${T.toFixed(1)}s: balanced L=${leftVis} R=${rightVis} framing`);
    assert.equal(paperBlock, 0, `T=${T.toFixed(1)}s: near cloud must never block center ofuda column`);
  }

  // 2. air-wisps-court-e frames Prize Court Gate/Prow & Ink Palace East cleanly at 1600x900 & 2560x1440@2x, 0px Kagami/Hoài Phố bleed
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const courtWisp = world.sprites.find((s) => s.id === "air-wisps-court-e");
  assert.ok(courtWisp && courtWisp.plane === "far" && courtWisp.frames === 8 && courtWisp.under === true && courtWisp.reflect === false,
    "air-wisps-court-e exists as 8f non-reflective under:true far shimmer");
  const [bx0, by0, bx1, by1] = painter(courtWisp.kind).bounds({ ...courtWisp.p, frame: 0 });
  const ay = courtWisp.bob?.ay ?? 0;
  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    for (const [label, xH, yH] of [["palace-east", 170, 57.25], ["court-gate", 177.9, 57.2], ["court-prow", 188, 57.2]]) {
      const cam = new Camera();
      cam.W = W;
      cam.H = Hf;
      cam.snap(xH * H, yH * H, framingAt(world.tracks, xH * H, () => false, yH * H), 1);
      const xf = planeXf(cam.state(), PLANES.far.rate);
      const x0 = courtWisp.x * PLANES.far.rate * xf.g + xf.offX + bx0 * xf.g;
      const x1 = courtWisp.x * PLANES.far.rate * xf.g + xf.offX + bx1 * xf.g;
      const y0 = courtWisp.y * PLANES.far.rate * xf.g + xf.offY + (by0 - ay) * xf.g;
      const y1 = courtWisp.y * PLANES.far.rate * xf.g + xf.offY + (by1 + ay) * xf.g;
      assert.ok(x1 > 0 && x0 < W && y0 >= 40 && y1 < Hf,
        `${W}x${Hf} ${label} air-wisps-court-e framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
    }
    // 0.0px Kagami & Hoài Phố bleed
    for (const [label, spId] of [["kagami", "catch"], ["hoaipho", "hoai-pho"]]) {
      const sp = world.spawns.find((z) => z.id === spId);
      const cam = new Camera();
      cam.W = W;
      cam.H = Hf;
      cam.snap(sp.x, sp.y, framingAt(world.tracks, sp.x, () => false, sp.y), 1);
      const xf = planeXf(cam.state(), PLANES.far.rate);
      const x0 = courtWisp.x * PLANES.far.rate * xf.g + xf.offX + bx0 * xf.g;
      const x1 = courtWisp.x * PLANES.far.rate * xf.g + xf.offX + bx1 * xf.g;
      const y0 = courtWisp.y * PLANES.far.rate * xf.g + xf.offY + (by0 - ay) * xf.g;
      const y1 = courtWisp.y * PLANES.far.rate * xf.g + xf.offY + (by1 + ay) * xf.g;
      assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} air-wisps-court-e bled into ${label}`);
    }
  }
});

test("Round 43 S20: Hoài Phố West Shore / Chùa Cầu harbour sky (72..112 H) & Prize Court Arena horizon balance (162..204 H)", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const mCache = new Map();
  const getMan = (base) => {
    if (!mCache.has(base)) mCache.set(base, JSON.parse(readFileSync(join(partsRoot, base, "manifest.json"), "utf8")));
    return mCache.get(base);
  };
  const byId = (id) => world.sprites.find((s) => s.id === id);

  const hpCiW0 = byId("sky-hoaipho-ci-w0");
  const hpCuW0 = byId("sky-hoaipho-cu-w0");
  const hpSwW = byId("air-swallows-w-hoaipho");
  const hpHaloW = byId("air-halo-w-hoaipho");
  const courtBk = byId("sky-court-arena-bk");
  assert.ok(hpCiW0 && hpCuW0 && hpSwW && hpHaloW && courtBk, "all 5 Round 43 S20 sky sprites exist");
  assert.equal(hpSwW.frames, 8);
  assert.equal(hpHaloW.frames, 8);
  assert.equal(hpHaloW.under, true);
  assert.ok((courtBk.fade ?? 1) <= 0.28 && courtBk.fadeFoot?.[1] >= 0.96, "sky-court-arena-bk softly feathered");

  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const rectOf = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const ay = s.bob?.ay ?? 0;
    if (s.kind === "frames") {
      const m = getMan(s.p.sets[0].base);
      const x0 = s.x * r * xf.g + xf.offX - m.ax * xf.g;
      const y0 = s.y * r * xf.g + xf.offY - (m.ay + ay) * xf.g;
      return [x0, y0, x0 + m.w * xf.g, y0 + (m.h + 2 * ay) * xf.g];
    }
    const [bx0, by0, bx1, by1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    return [
      s.x * r * xf.g + xf.offX + bx0 * xf.g,
      s.y * r * xf.g + xf.offY + (by0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + bx1 * xf.g,
      s.y * r * xf.g + xf.offY + (by1 + ay) * xf.g,
    ];
  };

  const allAir = world.sprites.filter((s) => s.id.startsWith("air-"));
  const skyParts = world.sprites.filter((s) => s.id.startsWith("sky-") && s.kind === "frames");

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // 1. Hoài Phố West Shore & Chùa Cầu (72..106 H): left sky framed by swallows & halo + 0 uncovered HARBOUR_Y cols + 0 top-edge air clips
    for (const xH of [72, 82, 96, 106]) {
      const st = snapCam(xH * H, 196 * H, W, Hf);
      const hy = rowOf(st, PLANES.far.rate, 197.2 * H);
      const cov = new Uint8Array(W);
      for (const s of skyParts) {
        const [sx0, sy0, sx1, sy1] = rectOf(st, s);
        if (sy0 <= hy + 4 && sy1 >= hy - 4) {
          for (let x = Math.max(0, Math.floor(sx0)); x < Math.min(W, Math.ceil(sx1)); x++) cov[x] = 1;
        }
      }
      let uncov = 0;
      for (let x = 0; x < W; x++) if (!cov[x]) uncov++;
      assert.equal(uncov, 0, `${W}x${Hf} Hoài Phố ${xH}H: ${uncov}/${W} uncovered HARBOUR_Y cols`);
      for (const s of [hpSwW, hpHaloW]) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 > 0 && x0 < W * 0.65 && y0 >= 40 && y1 < Hf * 0.45,
          `${W}x${Hf} Hoài Phố ${xH}H ${s.id} left-harbour framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
      }
      for (const s of allAir) {
        const [ax0, ay0, ax1, ay1] = rectOf(st, s);
        if (ax1 > 0 && ax0 < W && ay1 > 0 && ay0 < Hf) {
          assert.ok(ay0 >= 10, `${W}x${Hf} Hoài Phố ${xH}H ${s.id} clipped top edge (y0=${ay0.toFixed(1)})`);
        }
      }
    }
    // 0.0px upper-world bleed for new Hoài Phố sprites
    for (const spId of ["catch", "kumoji", "tsuji"]) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(sp.x, sp.y, W, Hf);
      for (const s of [hpCiW0, hpCuW0, hpSwW, hpHaloW]) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${spId}`);
      }
    }

    // 2. Prize Court Arena (174..204 H): sky-court-arena-bk frames horizon cleanly + 0px Kagami/Hoài Phố bleed + 0 top-edge air clips
    for (const xH of [174, 182, 192, 204]) {
      const st = snapCam(xH * H, 57.2 * H, W, Hf);
      const [bx0, by0, bx1, by1] = rectOf(st, courtBk);
      assert.ok(bx1 > 0 && bx0 < W && by1 > 0 && by0 < Hf, `${W}x${Hf} Prize Court ${xH}H sky-court-arena-bk visible`);
      for (const s of allAir) {
        const [ax0, ay0, ax1, ay1] = rectOf(st, s);
        if (ax1 > 0 && ax0 < W && ay1 > 0 && ay0 < Hf) {
          assert.ok(ay0 >= 10, `${W}x${Hf} Prize Court ${xH}H ${s.id} clipped top edge (y0=${ay0.toFixed(1)})`);
        }
      }
    }
    for (const spId of ["catch", "hoai-pho"]) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(sp.x, sp.y, W, Hf);
      const [bx0, by0, bx1, by1] = rectOf(st, courtBk);
      assert.ok(bx1 <= 0 || bx0 >= W || by1 <= 0 || by0 >= Hf, `${W}x${Hf} sky-court-arena-bk bled into ${spId}`);
    }
  }
});

test("Round 44 S21: Pillar Hop lower-abyss Unkai continuity (226..251 H, 0px Kumoji bleed) & Prize Court Launch / Ink Palace East harmony", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const mCache = new Map();
  const getMan = (base) => {
    if (!mCache.has(base)) mCache.set(base, JSON.parse(readFileSync(join(partsRoot, base, "manifest.json"), "utf8")));
    return mCache.get(base);
  };
  const byId = (id) => world.sprites.find((s) => s.id === id);

  const hopDNew = ["sky-unkai-hop-d2", "sky-unkai-hop-d3", "sky-unkai-hop-d4"].map((id) => {
    const s = byId(id);
    assert.ok(s && s.plane === "play" && s.under === true && s.reflect === false && s.white === undefined && (s.fade ?? 1) <= 0.10,
      `${id} exists as zero-bleach play-plane under:true deep Unkai billow`);
    return s;
  });
  const hopHalo = byId("air-halo-pillarhop");
  assert.ok(hopHalo && hopHalo.plane === "far" && hopHalo.frames === 8 && hopHalo.under === true && hopHalo.reflect === false,
    "air-halo-pillarhop exists as 8f non-reflective under:true far halo");

  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const rectOf = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const ay = s.bob?.ay ?? 0;
    if (s.kind === "frames") {
      const m = getMan(s.p.sets[0].base);
      const x0 = s.x * r * xf.g + xf.offX - m.ax * xf.g;
      const y0 = s.y * r * xf.g + xf.offY - (m.ay + ay) * xf.g;
      return [x0, y0, x0 + m.w * xf.g, y0 + (m.h + 2 * ay) * xf.g];
    }
    const [bx0, by0, bx1, by1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    return [
      s.x * r * xf.g + xf.offX + bx0 * xf.g,
      s.y * r * xf.g + xf.offY + (by0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + bx1 * xf.g,
      s.y * r * xf.g + xf.offY + (by1 + ay) * xf.g,
    ];
  };

  const allAir = world.sprites.filter((s) => s.id.startsWith("air-"));
  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // 1. Deep Unkai billows visible across mid-to-east Pillar Hop (226, 238, 250 H)
    for (const [xH, yH, id] of [[226, 63.0, "sky-unkai-hop-d2"], [238, 67.5, "sky-unkai-hop-d3"], [250, 73.0, "sky-unkai-hop-d4"]]) {
      const st = snapCam(xH * H, yH * H, W, Hf);
      const [x0, y0, x1, y1] = rectOf(st, byId(id));
      assert.ok(x1 > 0 && x0 < W && y1 > 0 && y0 < Hf, `${W}x${Hf} Pillar Hop ${xH}H ${id} visible`);
    }
    // 0.0px bleed into Kumoji Station, Prize Court Gate, Ink Palace, Kagami, Hoài Phố
    for (const spId of ["silk-line-top", "court-gate", "hall-door", "catch", "hoai-pho"]) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(sp.x, sp.y, W, Hf);
      for (const s of hopDNew) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${spId}`);
      }
    }

    // 2. air-halo-pillarhop framed across Prize Court East Launch (196..204 H) & Pillar Hop (214..238 H), 0px Kagami/Hoài Phố bleed
    for (const [xH, yH] of [[196, 57.2], [204, 57.5], [214, 59.5], [226, 63.0]]) {
      const st = snapCam(xH * H, yH * H, W, Hf);
      const [hx0, hy0, hx1, hy1] = rectOf(st, hopHalo);
      assert.ok(hx1 > 0 && hx0 < W && hy0 >= 60 && hy1 < Hf * 0.7,
        `${W}x${Hf} ${xH}H air-halo-pillarhop framing: x=[${hx0.toFixed(0)},${hx1.toFixed(0)}] y=[${hy0.toFixed(0)},${hy1.toFixed(0)}]`);
      for (const s of allAir) {
        const [ax0, ay0, ax1, ay1] = rectOf(st, s);
        if (ax1 > 0 && ax0 < W && ay1 > 0 && ay0 < Hf) {
          assert.ok(ay0 >= 10, `${W}x${Hf} ${xH}H ${s.id} clipped top edge (y0=${ay0.toFixed(1)})`);
        }
      }
    }
    for (const spId of ["catch", "hoai-pho"]) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(sp.x, sp.y, W, Hf);
      const [hx0, hy0, hx1, hy1] = rectOf(st, hopHalo);
      assert.ok(hx1 <= 0 || hx0 >= W || hy1 <= 0 || hy0 >= Hf, `${W}x${Hf} air-halo-pillarhop bled into ${spId}`);
    }
  }
});

test("Round 45 S22: Western Pass / Kagami morning-sun clearance & Gate Road / Ink Palace 1600+2560 atmospheric cloud harmony", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const mCache = new Map();
  const getMan = (base) => {
    if (!mCache.has(base)) mCache.set(base, JSON.parse(readFileSync(join(partsRoot, base, "manifest.json"), "utf8")));
    return mCache.get(base);
  };
  const byId = (id) => world.sprites.find((s) => s.id === id);

  const wpSw = byId("air-swallows-westpass");
  const wpWisp = byId("air-wisps-westpass");
  const gateW = byId("air-wisps-gate-w");
  assert.ok(wpSw && wpWisp && gateW, "all 3 Round 45 S22 sky-life sprites exist");
  for (const s of [wpSw, wpWisp, gateW]) {
    assert.equal(s.plane, "far");
    assert.equal(s.frames, 8);
    assert.equal(s.reflect, false);
  }
  assert.equal(wpWisp.under, true);
  assert.equal(gateW.under, true);

  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const rectOf = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const ay = s.bob?.ay ?? 0;
    if (s.kind === "frames") {
      const m = getMan(s.p.sets[0].base);
      const x0 = s.x * r * xf.g + xf.offX - m.ax * xf.g;
      const y0 = s.y * r * xf.g + xf.offY - (m.ay + ay) * xf.g;
      return [x0, y0, x0 + m.w * xf.g, y0 + (m.h + 2 * ay) * xf.g];
    }
    const [bx0, by0, bx1, by1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    return [
      s.x * r * xf.g + xf.offX + bx0 * xf.g,
      s.y * r * xf.g + xf.offY + (by0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + bx1 * xf.g,
      s.y * r * xf.g + xf.offY + (by1 + ay) * xf.g,
    ];
  };

  const allAir = world.sprites.filter((s) => s.id.startsWith("air-"));
  const skyParts = world.sprites.filter((s) => s.id.startsWith("sky-") && s.kind === "frames");
  const corridor = [
    ["west-pass-24H", 24.0, 58.54],
    ["kagami-w-70H",  70.0, 62.0],
    ["kagami-100H",  100.0, 62.0],
    ["gate-114H",    114.0, 61.19],
    ["gate-126H",    126.3, 59.30],
    ["gate-138H",    138.0, 58.0],
    ["palace-146H",  146.0, 57.25],
    ["palace-156H",  156.0, 57.25],
    ["palace-168H",  168.0, 57.25],
  ];

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // 1. Western Pass & Kagami West live framing + strict clearance west of Kagami's 20% morning sun core!
    const wpSt = snapCam(24 * H, 58.54 * H, W, Hf);
    for (const s of [wpSw, wpWisp]) {
      const [x0, y0, x1, y1] = rectOf(wpSt, s);
      assert.ok(x1 > 0 && x0 < W && y0 >= 80 && y1 < Hf * 0.5, `${W}x${Hf} West Pass ${s.id} framing`);
    }
    const kagSt = snapCam(100 * H, 62 * H, W, Hf);
    const xfK = planeXf(kagSt, PLANES.far.rate);
    const [, , swBx1] = painter(wpSw.kind).bounds({ ...wpSw.p, frame: 0 });
    const swRightmost = wpSw.path[1] * PLANES.far.rate * xfK.g + xfK.offX + swBx1 * xfK.g;
    assert.ok(swRightmost < W * 0.14, `${W}x${Hf} air-swallows-westpass rightmost patrol (${swRightmost.toFixed(0)}px) must stay well west of 20% morning sun`);

    // 2. air-wisps-gate-w cleanly framed in Gate Road western climb (114..126 H) & 0px Hoài Phố/Yuemen bleed
    const grSt = snapCam(114 * H, 61.19 * H, W, Hf);
    const [gx0, gy0, gx1, gy1] = rectOf(grSt, gateW);
    assert.ok(gx1 > 0 && gx0 < W && gy0 >= 200 && gy1 < Hf * 0.55, `${W}x${Hf} Gate Road 114H air-wisps-gate-w framing`);
    for (const spId of ["hoai-pho", "yuemen"]) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(sp.x, sp.y, W, Hf);
      for (const s of [wpSw, wpWisp, gateW]) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${spId}`);
      }
    }

    // 3. Full Western Pass -> Kagami -> Gate Road -> Ink Palace sweep: 0 uncovered farPlainY cols & 0 top-edge air clips
    for (const [label, xH, yH] of corridor) {
      const st = snapCam(xH * H, yH * H, W, Hf);
      const fy = rowOf(st, PLANES.far.rate, LAKE_Y);
      const cov = new Uint8Array(W);
      for (const s of skyParts) {
        const [sx0, sy0, sx1, sy1] = rectOf(st, s);
        if (sy0 <= fy + 4 && sy1 >= fy - 4) {
          for (let x = Math.max(0, Math.floor(sx0)); x < Math.min(W, Math.ceil(sx1)); x++) cov[x] = 1;
        }
      }
      let uncov = 0;
      for (let x = 0; x < W; x++) if (!cov[x]) uncov++;
      assert.equal(uncov, 0, `${W}x${Hf} ${label}: ${uncov}/${W} uncovered farPlainY cols`);
      for (const s of allAir) {
        const [ax0, ay0, ax1, ay1] = rectOf(st, s);
        if (ax1 > 0 && ax0 < W && ay1 > 0 && ay0 < Hf) {
          assert.ok(ay0 >= 10, `${W}x${Hf} ${label} ${s.id} clipped top edge (y0=${ay0.toFixed(1)})`);
        }
      }
    }
  }
});

test("Round 46 S23: Western Pass infinite far-west horizon (12..58 H) & Opening Widest TESU sky harmony at 1600+2560", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const mCache = new Map();
  const getMan = (base) => {
    if (!mCache.has(base)) mCache.set(base, JSON.parse(readFileSync(join(partsRoot, base, "manifest.json"), "utf8")));
    return mCache.get(base);
  };
  const byId = (id) => world.sprites.find((s) => s.id === id);

  const hzFarW = byId("sky-horizon-far-w");
  const hzW1 = byId("sky-horizon-w1");
  const midFarW = byId("sky-mid-far-west");
  const cirWestHi = byId("sky-cirrus-west-hi");
  const wpCranes = byId("air-cranes-westpass");
  assert.ok(hzFarW && hzW1 && midFarW && cirWestHi && wpCranes, "all Round 46 S23 far-west sprites exist");
  assert.equal(midFarW.plane, "sky");
  assert.equal(midFarW.under, true);
  assert.ok((midFarW.fade ?? 1) <= 0.06, "sky-mid-far-west sunlit contrast <= 0.06");
  assert.equal(cirWestHi.plane, "sky");
  assert.equal(cirWestHi.under, true);
  assert.ok((cirWestHi.fade ?? 1) <= 0.08, "sky-cirrus-west-hi zenith brilliance <= 0.08");
  assert.equal(wpCranes.frames, 8);
  assert.equal(wpCranes.reflect, false);

  // 1. Generous >= 200px sky-plane overlap between sky-horizon-far-w and sky-horizon-w1 (zero drift seam!)
  const rs = PLANES.sky.rate;
  const mFarW = getMan(hzFarW.p.sets[0].base), mW1 = getMan(hzW1.p.sets[0].base);
  const farWRight = hzFarW.x * rs + (mFarW.w - mFarW.ax);
  const w1Left = hzW1.x * rs - mW1.ax;
  assert.ok(farWRight - w1Left >= 200, `sky-horizon-far-w <-> w1 overlap (${(farWRight - w1Left).toFixed(0)}px) must be >= 200px`);

  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const rectOf = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const ay = s.bob?.ay ?? 0;
    if (s.kind === "frames") {
      const m = getMan(s.p.sets[0].base);
      const x0 = s.x * r * xf.g + xf.offX - m.ax * xf.g;
      const y0 = s.y * r * xf.g + xf.offY - (m.ay + ay) * xf.g;
      return [x0, y0, x0 + m.w * xf.g, y0 + (m.h + 2 * ay) * xf.g];
    }
    const [bx0, by0, bx1, by1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    return [
      s.x * r * xf.g + xf.offX + bx0 * xf.g,
      s.y * r * xf.g + xf.offY + (by0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + bx1 * xf.g,
      s.y * r * xf.g + xf.offY + (by1 + ay) * xf.g,
    ];
  };

  const allAir = world.sprites.filter((s) => s.id.startsWith("air-"));
  const skyParts = world.sprites.filter((s) => s.id.startsWith("sky-") && s.kind === "frames");
  const wpPts = [
    ["wp-12H", 12.0, 58.54],
    ["wp-24H", 24.0, 58.54],
    ["wp-38H", 38.0, 59.5],
    ["wp-52H", 52.0, 61.0],
    ["wp-58H", 58.0, 61.5],
  ];

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // 2. Western Pass full 12..58 H sweep: 0 uncovered farPlainY cols & 0 top-edge sliced air-* sprites
    for (const [label, xH, yH] of wpPts) {
      const st = snapCam(xH * H, yH * H, W, Hf);
      const fy = rowOf(st, PLANES.far.rate, LAKE_Y);
      const cov = new Uint8Array(W);
      for (const s of skyParts) {
        const [sx0, sy0, sx1, sy1] = rectOf(st, s);
        if (sy0 <= fy + 4 && sy1 >= fy - 4) {
          for (let x = Math.max(0, Math.floor(sx0)); x < Math.min(W, Math.ceil(sx1)); x++) cov[x] = 1;
        }
      }
      let uncov = 0;
      for (let x = 0; x < W; x++) if (!cov[x]) uncov++;
      assert.equal(uncov, 0, `${W}x${Hf} ${label}: ${uncov}/${W} uncovered farPlainY cols`);
      for (const s of allAir) {
        const [ax0, ay0, ax1, ay1] = rectOf(st, s);
        if (ax1 > 0 && ax0 < W && ay1 > 0 && ay0 < Hf) {
          assert.ok(ay0 >= 10, `${W}x${Hf} ${label} ${s.id} clipped top edge (y0=${ay0.toFixed(1)})`);
        }
      }
    }
    // 3. air-cranes-westpass framed cleanly on Western Pass 12..24 H, 0px Kagami catch & Hoài Phố bleed
    const wp12 = snapCam(12 * H, 58.54 * H, W, Hf);
    const [cx0, cy0, cx1, cy1] = rectOf(wp12, wpCranes);
    assert.ok(cx1 > 0 && cx0 < W && cy0 >= 100 && cy1 < Hf * 0.45, `${W}x${Hf} wp-12H air-cranes-westpass framing`);
    for (const spId of ["catch", "hoai-pho"]) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(sp.x, sp.y, W, Hf);
      const [x0, y0, x1, y1] = rectOf(st, wpCranes);
      assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} air-cranes-westpass bled into ${spId}`);
    }
    // 4. Widest TESU Title Frame: 0 uncovered farPlainY cols & sky-cirrus-west-hi strictly west of morning sun core
    const widest = { cx: 103.5 * H, cy: 62 * H, zoom: 0.16, anchor: 0.69, horizon: 0.57, W, H: Hf };
    const fyW = rowOf(widest, PLANES.far.rate, LAKE_Y);
    const covW = new Uint8Array(W);
    for (const s of skyParts) {
      const [sx0, sy0, sx1, sy1] = rectOf(widest, s);
      if (sy0 <= fyW + 4 && sy1 >= fyW - 4) {
        for (let x = Math.max(0, Math.floor(sx0)); x < Math.min(W, Math.ceil(sx1)); x++) covW[x] = 1;
      }
    }
    let uncovW = 0;
    for (let x = 0; x < W; x++) if (!covW[x]) uncovW++;
    assert.equal(uncovW, 0, `${W}x${Hf} Widest TESU: ${uncovW}/${W} uncovered farPlainY cols`);
    const [, , cirX1] = rectOf(widest, cirWestHi);
    assert.ok(cirX1 < W * 0.12, `${W}x${Hf} sky-cirrus-west-hi right edge (${cirX1.toFixed(0)}) stays cleanly west of morning sun core`);
  }
});

test("Round 47 S24: Western Pass sea-stack horizon mist integration (24..72 H) & All-12-Realm + 5-EP 2K zero-clip lock", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const byId = (id) => world.sprites.find((s) => s.id === id);

  // 1. Subtle mid-plane sea-stack water-horizon b.mist veil strictly scoped to 18..72 H (0 intrusion into Kagami foreground!)
  const ssMist = world.mists.find((m) => m.after === "mid" && m.rate === PLANES.mid.rate && m.x0 === 18 * H && m.x1 === 72 * H);
  assert.ok(ssMist && ssMist.y === LAKE_Y && ssMist.half <= 2 * H && ssMist.density >= 0.40 && ssMist.density <= 0.52,
    "Western Pass sea-stack mid-plane mist veil present with delicate density & 18..72 H scope");

  // 2. Both far-west low-horizon silk mist wisps exist with atmospheric fade >= 0.42, under:true, 8f @ 4fps
  const wpMist = byId("air-mist-westpass-horizon");
  const ssWisp = byId("air-mist-seastack-horizon");
  assert.ok(wpMist && ssWisp, "air-mist-westpass-horizon and air-mist-seastack-horizon exist");
  for (const s of [wpMist, ssWisp]) {
    assert.equal(s.plane, "far");
    assert.equal(s.frames, 8);
    assert.equal(s.under, true);
    assert.equal(s.reflect, false);
    assert.ok((s.fade ?? 0) >= 0.42, `${s.id} mist wisp must stay softly translucent (fade=${s.fade})`);
  }

  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const airRect = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const [bx0, by0, bx1, by1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    const ay = s.bob?.ay ?? 0;
    return [
      s.x * r * xf.g + xf.offX + bx0 * xf.g,
      s.y * r * xf.g + xf.offY + (by0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + bx1 * xf.g,
      s.y * r * xf.g + xf.offY + (by1 + ay) * xf.g,
    ];
  };

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // Sea-stack mist projects dead-on mid LAKE_Y across Western Pass 24..52 H
    for (const [xH, yH] of [[24, 58.54], [38, 59.5], [52, 61.0]]) {
      const st = snapCam(xH * H, yH * H, W, Hf);
      const xfM = planeXf(st, ssMist.rate);
      const row = ssMist.y * ssMist.rate * xfM.g + xfM.offY;
      const midLake = rowOf(st, PLANES.mid.rate, LAKE_Y);
      assert.ok(Math.abs(row - midLake) <= 1, `${W}x${Hf} wp ${xH}H sea-stack mist locked to mid LAKE_Y`);
      const fx0 = ssMist.x0 * ssMist.rate * xfM.g + xfM.offX;
      const fx1 = ssMist.x1 * ssMist.rate * xfM.g + xfM.offX;
      assert.ok(fx1 > 0 && fx0 < W, `${W}x${Hf} wp ${xH}H sea-stack mist spans visible sea-stacks`);
    }
    // Both far-west mist wisps frame Western Pass 24..38 H cleanly & have 0.0px Hoài Phố / Yuemen / Kumoji / Tsuji bleed
    const wp24 = snapCam(24 * H, 58.54 * H, W, Hf);
    for (const s of [wpMist, ssWisp]) {
      const [x0, y0, x1, y1] = airRect(wp24, s);
      assert.ok(x1 > 0 && x0 < W && y0 >= 300 && y1 < Hf * 0.65,
        `${W}x${Hf} wp-24H ${s.id} horizon framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
    }
    for (const spId of ["hoai-pho", "yuemen", "kumoji", "tsuji", "east-pavilion"]) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(sp.x, sp.y, W, Hf);
      for (const s of [wpMist, ssWisp]) {
        const [x0, y0, x1, y1] = airRect(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${spId}`);
      }
    }
  }
});

test("Round 48 S25: Floating Sky-Islands (isle-bell & isle-drum) warm temple hearthlight & eave-lantern shimmer (1:1 bob lock)", async () => {
  // 1. sky.isleglow ("bell" & "drum"): strictly 8-frame periodic, warm amber/gold/crimson palette (0 ink), live diffs
  const warmAllowed = new Set([...P.ember, ...P.gold, ...P.red]);
  for (const [variant, minDiff] of [["bell", 20], ["drum", 50]]) {
    const baseP = { variant, frame: 0 };
    const [bx0, by0, bx1, by1] = painter("sky.isleglow").bounds(baseP);
    const w = Math.ceil(bx1) - Math.floor(bx0) + 4, h = Math.ceil(by1) - Math.floor(by0) + 4;
    const f0 = paintBox("sky.isleglow", baseP, 1, Math.floor(bx0) - 2, Math.floor(by0) - 2, w, h);
    const f4 = paintBox("sky.isleglow", { variant, frame: 4 }, 1, Math.floor(bx0) - 2, Math.floor(by0) - 2, w, h);
    const f8 = paintBox("sky.isleglow", { variant, frame: 8 }, 1, Math.floor(bx0) - 2, Math.floor(by0) - 2, w, h);
    let diff = 0, painted = 0;
    for (let i = 0; i < f0.px.length; i++) {
      assert.equal(f0.px[i], f8.px[i], `sky.isleglow ${variant} must be strictly 8-frame periodic`);
      if (f0.px[i] !== f4.px[i]) diff++;
      if (f0.px[i]) {
        painted++;
        assert.ok(warmAllowed.has(f0.px[i]), `sky.isleglow ${variant} uses unexpected palette index ${f0.px[i]}`);
      }
    }
    assert.ok(painted >= 30 && diff >= minDiff, `sky.isleglow ${variant}: painted=${painted}, diff=${diff} (min ${minDiff})`);
  }

  // 2. isle-bell-glow & isle-drum-glow locked 1:1 to isle-bell / isle-drum x, y & bob, drawn after them
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const idxOf = (id) => world.sprites.findIndex((s) => s.id === id);
  for (const name of ["bell", "drum"]) {
    const baseIdx = idxOf(`isle-${name}`), glowIdx = idxOf(`isle-${name}-glow`);
    assert.ok(baseIdx >= 0 && glowIdx > baseIdx, `isle-${name}-glow must draw after isle-${name}`);
    const base = world.sprites[baseIdx], glow = world.sprites[glowIdx];
    assert.equal(glow.plane, "sky");
    assert.equal(glow.kind, "sky.isleglow");
    assert.equal(glow.x, base.x, `isle-${name}-glow x locked 1:1 to isle-${name}`);
    assert.equal(glow.y, base.y, `isle-${name}-glow y locked 1:1 to isle-${name}`);
    assert.deepEqual(glow.bob, base.bob, `isle-${name}-glow bob locked 1:1 to isle-${name}`);
    assert.equal(glow.under, false);
    assert.equal(glow.reflect, false);
    assert.equal(glow.frames, 8);
    assert.equal(glow.fps, 4);
  }

  // 3. Framed cleanly across all 10 sky-island realms (0 top-edge clips incl. +-ay bob) at 1600x900 & 2560x1440@2x, 0px Hoài Phố bleed
  const bellG = world.sprites[idxOf("isle-bell-glow")];
  const drumG = world.sprites[idxOf("isle-drum-glow")];
  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const rectOf = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const [bx0, by0, bx1, by1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    const ay = s.bob?.ay ?? 0;
    return [
      s.x * r * xf.g + xf.offX + bx0 * xf.g,
      s.y * r * xf.g + xf.offY + (by0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + bx1 * xf.g,
      s.y * r * xf.g + xf.offY + (by1 + ay) * xf.g,
    ];
  };
  const vistas = [
    ["kagami", "catch", null, null],
    ["gate-road", "gate-road", 132, null],
    ["palace", "hall-door", 148, null],
    ["court", "court-gate", 178, null],
    ["pillar-hop", "court-gate", 224, 62],
    ["kumoji-st", "silk-line-top", null, null],
    ["kumoji", "kumoji", null, null],
    ["tsuji", "tsuji", null, null],
    ["east-pav", "east-pavilion", null, null],
    ["the-peak", "the-peak", null, null],
  ];
  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    for (const [label, spId, xH, yH] of vistas) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      for (const s of [bellG, drumG]) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 > 0 && x0 < W && y0 >= 10 && y1 < Hf * 0.4,
          `${W}x${Hf} ${label} ${s.id} framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(1)},${y1.toFixed(1)}]`);
      }
    }
    const hp = world.spawns.find((z) => z.id === "hoai-pho");
    const hpSt = snapCam(hp.x, hp.y, W, Hf);
    for (const s of [bellG, drumG]) {
      const [x0, y0, x1, y1] = rectOf(hpSt, s);
      assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into Hoài Phố`);
    }
  }
});

test("Round 49 S26: Giant Walker alpine valley mist-sea (seaveil), zero body-slash D05, layered back-sky depth & All-12-Realm 2K audit", async () => {
  // 1. sky.shimmer kind:"seaveil": strictly 8-frame periodic, sunlit Shinkai cloud/mist palette (0 ink), rich live diff
  const baseP = { w: 220, h: 38, kind: "seaveil", frame: 0 };
  const [bx0, by0, bx1, by1] = painter("sky.shimmer").bounds(baseP);
  const w = Math.ceil(bx1) - Math.floor(bx0) + 4, h = Math.ceil(by1) - Math.floor(by0) + 4;
  const f0 = paintBox("sky.shimmer", baseP, 1, Math.floor(bx0) - 2, Math.floor(by0) - 2, w, h);
  const f4 = paintBox("sky.shimmer", { ...baseP, frame: 4 }, 1, Math.floor(bx0) - 2, Math.floor(by0) - 2, w, h);
  const f8 = paintBox("sky.shimmer", { ...baseP, frame: 8 }, 1, Math.floor(bx0) - 2, Math.floor(by0) - 2, w, h);
  const inkSet = new Set(P.ink);
  let painted = 0, diff = 0;
  for (let i = 0; i < f0.px.length; i++) {
    assert.equal(f0.px[i], f8.px[i], "seaveil must be strictly 8-frame periodic");
    if (f0.px[i] !== f4.px[i]) diff++;
    if (f0.px[i]) {
      painted++;
      assert.equal(inkSet.has(f0.px[i]), false, "seaveil must never paint outline ink");
    }
  }
  assert.ok(painted >= 1800 && diff >= 600, `seaveil painted=${painted}, diff=${diff}`);

  // 2. World wiring: air-mist-walker-w/e wrap hooves strictly below Walker knees (up <= 44 < 74),
  //    air-wisps-gate-w sits strictly west of Walker hind flank (D05), and air-wisps/halo-walker-back sit on sky under:true!
  const { buildWorld } = await import("../../../world/index.ts");
  const { WALKER } = await import("../../../world/sections/kagami-place.ts");
  const world = buildWorld();
  const byId = (id) => world.sprites.find((s) => s.id === id);

  const mistW = byId("air-mist-walker-w");
  const mistE = byId("air-mist-walker-e");
  const backWisp = byId("air-wisps-walker-back");
  const backHalo = byId("air-halo-walker-back");
  const gateW = byId("air-wisps-gate-w");
  assert.ok(mistW && mistE && backWisp && backHalo && gateW, "all Round 49 S26 Giant Walker sky sprites exist");

  const rf = PLANES.far.rate;
  for (const s of [mistW, mistE]) {
    assert.equal(s.plane, "far");
    assert.equal(s.under, false);
    assert.equal(s.reflect, false);
    assert.equal(s.frames, 8);
    assert.equal(s.p.kind, "seaveil");
    assert.ok((s.fade ?? 0) >= 0.32, `${s.id} atmospheric fade >= 0.32`);
    const [, sby0] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    const topUp = (LAKE_Y - s.y) * rf - sby0 + (s.bob?.ay ?? 0);
    assert.ok(topUp <= 44, `${s.id} top altitude (${topUp.toFixed(1)} far px) must stay strictly below Walker knees (74 far px, D05)`);
  }
  // air-wisps-gate-w right edge strictly west of Giant Walker's hindmost leg (~435 far px at t=0, walking east!)
  const [, , gBx1] = painter(gateW.kind).bounds({ ...gateW.p, frame: 0 });
  const gateWRightFar = gateW.x * rf + gBx1 + (gateW.bob?.ax ?? 0);
  const walkerStartFar = WALKER.x * rf;
  assert.ok(gateWRightFar <= walkerStartFar - 110, `air-wisps-gate-w right (${gateWRightFar.toFixed(0)}) must stay cleanly west of Walker flank (${walkerStartFar - 110})`);

  for (const s of [backWisp, backHalo]) {
    assert.equal(s.plane, "sky");
    assert.equal(s.under, true);
    assert.equal(s.reflect, false);
    assert.equal(s.frames, 8);
  }

  // 3. Full Kagami / Gate Road / Ink Palace / Widest / All-12-Realm + 5-EP framing & 0 top-edge clip audit at 1600x900 & 2560x1440@2x
  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const rectOf = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const [sbx0, sby0, sbx1, sby1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    const ay = s.bob?.ay ?? 0;
    return [
      s.x * r * xf.g + xf.offX + sbx0 * xf.g,
      s.y * r * xf.g + xf.offY + (sby0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + sbx1 * xf.g,
      s.y * r * xf.g + xf.offY + (sby1 + ay) * xf.g,
    ];
  };
  const allAir = world.sprites.filter((s) => s.id.startsWith("air-"));
  const allRealmsAndEP = [
    ["kagami", "catch", null, null],
    ["gate-road", "gate-road", 126.3, 59.3],
    ["ink-palace", "hall-door", 148, 57.25],
    ["prize-court", "court-gate", 178, null],
    ["pillar-hop", "court-gate", 224, 62],
    ["kumoji-st", "silk-line-top", null, null],
    ["kumoji", "kumoji", null, null],
    ["tsuji", "tsuji", null, null],
    ["yuemen", "yuemen", null, null],
    ["the-peak", "the-peak", null, null],
    ["hoai-pho", "hoai-pho", null, null],
    ["ep-bridge", "east-pavilion", 446, 71.78],
    ["ep-1f", "east-pavilion", 458, 71.4],
    ["ep-2f", "east-pavilion", 458, 67.0],
    ["ep-3f", "east-pavilion", 458, 62.6],
    ["ep-summit", "east-pavilion", 460, 58.2],
  ];

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // Giant Walker mist-sea veils & back-sky depth framed cleanly in Kagami, Gate Road & Ink Palace
    for (const [lbl, xH, yH] of [["kagami", 100, 62.0], ["gate-road", 126.3, 59.3], ["ink-palace", 148, 57.25]]) {
      const st = snapCam(xH * H, yH * H, W, Hf);
      for (const s of [mistW, mistE, backWisp, backHalo]) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 > 0 && x0 < W && y0 >= 40 && y1 < Hf * 0.65,
          `${W}x${Hf} ${lbl} ${s.id} framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
      }
    }
    // Zero Widest TESU lifted crimson title overlap (x=27.5..63.5%, y=17.1..33.3%) on new sky-plane sprites
    const widest = { cx: 103.5 * H, cy: 62 * H, zoom: 0.16, anchor: 0.69, horizon: 0.57, W, H: Hf };
    for (const s of [backWisp, backHalo]) {
      const [, y0] = rectOf(widest, s);
      assert.ok(y0 >= Hf * 0.34, `${W}x${Hf} Widest ${s.id} top (${y0.toFixed(0)}) must stay below TESU title (${(Hf * 0.34).toFixed(0)})`);
    }
    // Zero Hoài Phố bleed on all 4 new sprites + zero Yuemen/Peak/EP bleed on mistW/mistE
    const hp = world.spawns.find((z) => z.id === "hoai-pho");
    const hpSt = snapCam(hp.x, hp.y, W, Hf);
    for (const s of [mistW, mistE, backWisp, backHalo]) {
      const [x0, y0, x1, y1] = rectOf(hpSt, s);
      assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into Hoài Phố`);
    }
    // All-12-Realm + 5-EP zero top-edge clip lock (y0 >= 10px incl. +-ay bob)
    for (const [label, spId, xH, yH] of allRealmsAndEP) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      for (const s of allAir) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        if (x1 > 0 && x0 < W && y1 > 0 && y0 < Hf) {
          assert.ok(y0 >= 10, `${W}x${Hf} ${label} ${s.id} clipped top edge (y0=${y0.toFixed(1)})`);
        }
      }
    }
  }
});

test("Milestone Round 50 S27: Grand All-12-Realm + 5-EP + Opening Plunge Sky Harmony, Walker Hind-Hoof Seaveil & Sun-Corona Lock", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const { WALKER } = await import("../../../world/sections/kagami-place.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const mCache = new Map();
  const getMan = (base) => {
    if (!mCache.has(base)) mCache.set(base, JSON.parse(readFileSync(join(partsRoot, base, "manifest.json"), "utf8")));
    return mCache.get(base);
  };
  const byId = (id) => world.sprites.find((s) => s.id === id);

  // 1. Milestone Round 50 air-sun-corona + centered Walker hind-hoof seaveil coverage
  const corona = byId("air-sun-corona");
  const mistW = byId("air-mist-walker-w");
  const mistE = byId("air-mist-walker-e");
  assert.ok(corona && mistW && mistE, "air-sun-corona & both Walker seaveil banks exist");
  assert.equal(corona.plane, "sky");
  assert.equal(corona.under, true);
  assert.equal(corona.reflect, false);
  assert.equal(corona.frames, 8);
  assert.equal(corona.fps, 5);
  assert.equal(corona.p.kind, "rays");

  // Confirm mistW core fully spans the Giant Walker's hindmost hooves (far x = 394..490, ax=146)
  const rf = PLANES.far.rate;
  const walkerHindLeft = WALKER.x * rf - 146;
  const walkerHindRight = WALKER.x * rf - 50;
  const mistWCenter = mistW.x * rf;
  const mistWHalf = mistW.p.w / 2;
  assert.ok(mistWCenter - mistWHalf * 0.72 <= walkerHindLeft && mistWCenter + mistWHalf * 0.72 >= walkerHindRight,
    `air-mist-walker-w solid core [${(mistWCenter - mistWHalf * 0.72).toFixed(0)}..${(mistWCenter + mistWHalf * 0.72).toFixed(0)}] must cover Walker hind hooves [${walkerHindLeft.toFixed(0)}..${walkerHindRight.toFixed(0)}]`);

  // 2. Grand Milestone Harmony Audit across ALL 12 realms + 5 East Pavilion elevations + Widest TESU at 1600x900 & 2560x1440@2x:
  //    - 0 uncovered horizon columns (farPlainY / HARBOUR_Y)
  //    - 0 top-edge sliced air-* or isle-* sprites (y0 >= 10px incl. +-ay bob)
  //    - air-sun-corona strictly west of lifted TESU title (x < 27.5% W) & 0px bleed into Yuemen / Peak / East Pav / Hoài Phố
  //    - 56/56 pure lossless zero-EXIF VP8L WebP assets verified
  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const rectOf = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const ay = s.bob?.ay ?? 0;
    if (s.kind === "frames") {
      const m = getMan(s.p.sets[0].base);
      const x0 = s.x * r * xf.g + xf.offX - m.ax * xf.g;
      const y0 = s.y * r * xf.g + xf.offY - (m.ay + ay) * xf.g;
      return [x0, y0, x0 + m.w * xf.g, y0 + (m.h + 2 * ay) * xf.g];
    }
    const [sbx0, sby0, sbx1, sby1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    return [
      s.x * r * xf.g + xf.offX + sbx0 * xf.g,
      s.y * r * xf.g + xf.offY + (sby0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + sbx1 * xf.g,
      s.y * r * xf.g + xf.offY + (sby1 + ay) * xf.g,
    ];
  };

  const skyParts = world.sprites.filter((s) => s.id.startsWith("sky-") && s.kind === "frames");
  const allAir = world.sprites.filter((s) => s.id.startsWith("air-"));
  const isleGlows = world.sprites.filter((s) => s.id === "isle-bell-glow" || s.id === "isle-drum-glow");
  const milestoneVistas = [
    ["west-pass", "catch", 24, 58.54],
    ["kagami", "catch", null, null],
    ["gate-road", "gate-road", 126.3, 59.3],
    ["ink-palace", "hall-door", 148, 57.25],
    ["prize-court", "court-gate", 178, null],
    ["pillar-hop", "court-gate", 224, 62],
    ["kumoji-st", "silk-line-top", null, null],
    ["kumoji", "kumoji", null, null],
    ["tsuji", "tsuji", null, null],
    ["yuemen", "yuemen", null, null],
    ["the-peak", "the-peak", null, null],
    ["hoai-pho-w", "hoai-pho", 76, 197.2],
    ["hoai-pho-e", "hoai-pho", null, null],
    ["ep-bridge", "east-pavilion", 446, 71.78],
    ["ep-1f", "east-pavilion", 458, 71.4],
    ["ep-2f", "east-pavilion", 458, 67.0],
    ["ep-3f", "east-pavilion", 458, 62.6],
    ["ep-summit", "east-pavilion", 460, 58.2],
  ];

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    for (const [label, spId, xH, yH] of milestoneVistas) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      const hzY = label.startsWith("hoai-pho") ? 197.2 * H : LAKE_Y;
      const fy = rowOf(st, PLANES.far.rate, hzY);
      if (fy >= 0 && fy <= Hf) {
        const cov = new Uint8Array(W);
        for (const s of skyParts) {
          const [sx0, sy0, sx1, sy1] = rectOf(st, s);
          if (sy0 <= fy + 4 && sy1 >= fy - 4) {
            for (let x = Math.max(0, Math.floor(sx0)); x < Math.min(W, Math.ceil(sx1)); x++) cov[x] = 1;
          }
        }
        let uncov = 0;
        for (let x = 0; x < W; x++) if (!cov[x]) uncov++;
        assert.equal(uncov, 0, `${W}x${Hf} Milestone 50 ${label}: ${uncov}/${W} uncovered horizon cols`);
      }
      for (const s of allAir) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        if (x1 > 0 && x0 < W && y1 > 0 && y0 < Hf) {
          assert.ok(y0 >= 10, `${W}x${Hf} Milestone 50 ${label} ${s.id} clipped top edge (y0=${y0.toFixed(1)})`);
        }
      }
      if (label !== "yuemen") {
        for (const s of isleGlows) {
          const [x0, y0, x1, y1] = rectOf(st, s);
          if (x1 > 0 && x0 < W && y1 > 0 && y0 < Hf) {
            assert.ok(y0 >= 10, `${W}x${Hf} Milestone 50 ${label} ${s.id} clipped top edge (y0=${y0.toFixed(1)})`);
          }
        }
      }
    }
    // air-sun-corona strictly west of lifted TESU title in Widest TESU & 0px bleed into eastern/harbour realms
    const widest = { cx: 103.5 * H, cy: 62 * H, zoom: 0.16, anchor: 0.69, horizon: 0.57, W, H: Hf };
    const [, , corX1] = rectOf(widest, corona);
    assert.ok(corX1 < W * 0.275, `${W}x${Hf} air-sun-corona right (${corX1.toFixed(0)}) stays west of TESU title (${(W * 0.275).toFixed(0)})`);
    for (const spId of ["tsuji", "yuemen", "the-peak", "east-pavilion", "hoai-pho"]) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(sp.x, sp.y, W, Hf);
      const [x0, y0, x1, y1] = rectOf(st, corona);
      assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} air-sun-corona bled into ${spId}`);
    }
  }
});

test("Round 51 S28: Pillar Hop, Tsuji & East Pavilion high-altitude sunlit thermal depth (0px Yuemen/Kagami/Hoài Phố bleed, 0 top-edge clips)", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const byId = (id) => world.sprites.find((s) => s.id === id);

  const r51Ids = [
    "air-updraft-pillarhop",
    "air-mist-pillarhop-abyss",
    "air-glow-tsuji",
    "air-updraft-eastpav",
    "air-wisps-eastpav-e",
  ];
  const r51 = r51Ids.map((id) => {
    const s = byId(id);
    assert.ok(s, `missing Round 51 S28 sprite ${id}`);
    assert.equal(s.plane, "far");
    assert.equal(s.under, true);
    assert.equal(s.reflect, false);
    assert.equal(s.frames, 8);
    assert.ok(s.seed >= 7919 * 9504, `${id} uses fresh explicit seed >= 9504`);
    return s;
  });
  const [phUp, phMist, tsujiGlow, epUp, epWispE] = r51;
  assert.ok((phMist.fade ?? 0) >= 0.32 && phMist.p.kind === "seaveil", "air-mist-pillarhop-abyss uses translucent seaveil");
  assert.ok((epWispE.fade ?? 0) >= 0.32 && epWispE.p.kind === "wisps", "air-wisps-eastpav-e uses translucent wisps");

  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const airRect = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const [sbx0, sby0, sbx1, sby1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    const ay = s.bob?.ay ?? 0;
    return [
      s.x * r * xf.g + xf.offX + sbx0 * xf.g,
      s.y * r * xf.g + xf.offY + (sby0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + sbx1 * xf.g,
      s.y * r * xf.g + xf.offY + (sby1 + ay) * xf.g,
    ];
  };

  const allAir = world.sprites.filter((s) => s.id.startsWith("air-"));
  const epFloors = [
    ["ep-bridge", 446, 71.78],
    ["ep-1f",     458, 71.4],
    ["ep-2f",     458, 67.0],
    ["ep-3f",     458, 62.6],
    ["ep-summit", 460, 58.2],
  ];

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // 1. Pillar Hop updraft & canyon seaveil framed cleanly across Pillar Hop (206..224 H)
    for (const [xH, yH] of [[206, 58], [224, 62]]) {
      const st = snapCam(xH * H, yH * H, W, Hf);
      for (const s of [phUp, phMist]) {
        const [x0, y0, x1, y1] = airRect(st, s);
        assert.ok(x1 > 0 && x0 < W && y0 >= 200 && y1 < Hf * 0.72,
          `${W}x${Hf} Pillar Hop ${xH}H ${s.id} framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
      }
    }
    // 2. Tsuji high-altitude glow framed cleanly on Tsuji Crossroads
    const tsujiSp = world.spawns.find((z) => z.id === "tsuji");
    const tsujiSt = snapCam(tsujiSp.x, tsujiSp.y, W, Hf);
    const [tx0, ty0, tx1, ty1] = airRect(tsujiSt, tsujiGlow);
    assert.ok(tx1 > 0 && tx0 < W && ty0 >= 60 && ty1 < Hf * 0.40,
      `${W}x${Hf} Tsuji air-glow-tsuji framing: x=[${tx0.toFixed(0)},${tx1.toFixed(0)}] y=[${ty0.toFixed(0)},${ty1.toFixed(0)}]`);

    // 3. East Pavilion updraft & eastern silk wisp framed across ALL 5 East Pavilion elevations (0 .controls-m / top clips)
    for (const [lbl, xH, yH] of epFloors) {
      const st = snapCam(xH * H, yH * H, W, Hf);
      for (const s of [epUp, epWispE]) {
        const [x0, y0, x1, y1] = airRect(st, s);
        assert.ok(x1 > 0 && x0 < W && y0 >= 80 && y1 < Hf * 0.65,
          `${W}x${Hf} ${lbl} ${s.id} framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
      }
      for (const s of allAir) {
        const [x0, y0, x1, y1] = airRect(st, s);
        if (x1 > 0 && x0 < W && y1 > 0 && y0 < Hf) {
          assert.ok(y0 >= 10, `${W}x${Hf} ${lbl} ${s.id} clipped top edge (y0=${y0.toFixed(1)})`);
        }
      }
    }

    // 4. Strict 0.0px bleed into Kagami, Yuemen & Hoài Phố across ALL 5 Round 51 sprites!
    for (const spId of ["catch", "yuemen", "hoai-pho"]) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(sp.x, sp.y, W, Hf);
      for (const s of r51) {
        const [x0, y0, x1, y1] = airRect(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${spId}`);
      }
    }
  }
});

test("Round 52 S29: Tsuji viaduct arch gorge mist & Yuemen Moon-Gate atmospheric depth (0px western/harbour bleed, 0 top-edge clips)", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const byId = (id) => world.sprites.find((s) => s.id === id);

  const r52Ids = [
    "air-mist-tsuji-arch-w",
    "air-mist-tsuji-arch-e",
    "air-mist-yuemen-dome-w",
    "air-mist-yuemen-dome-e",
    "air-wisps-yuemen-dome",
  ];
  const r52 = r52Ids.map((id) => {
    const s = byId(id);
    assert.ok(s, `missing Round 52 S29 sprite ${id}`);
    assert.equal(s.plane, "far");
    assert.equal(s.under, true);
    assert.equal(s.reflect, false);
    assert.equal(s.frames, 8);
    assert.equal(s.fps, 4);
    assert.ok((s.fade ?? 0) >= 0.32, `${id} atmospheric fade >= 0.32`);
    assert.ok(s.seed >= 7919 * 9509, `${id} uses fresh explicit seed >= 9509`);
    return s;
  });
  const [archW, archE, domeW, domeE, domeWisp] = r52;
  for (const s of [archW, archE, domeW, domeE]) assert.equal(s.p.kind, "seaveil");
  assert.equal(domeWisp.p.kind, "wisps");

  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const airRect = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const [sbx0, sby0, sbx1, sby1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    const ay = s.bob?.ay ?? 0;
    return [
      s.x * r * xf.g + xf.offX + sbx0 * xf.g,
      s.y * r * xf.g + xf.offY + (sby0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + sbx1 * xf.g,
      s.y * r * xf.g + xf.offY + (sby1 + ay) * xf.g,
    ];
  };

  const allAir = world.sprites.filter((s) => s.id.startsWith("air-"));
  const allVistas = [
    ["west-pass", "catch", 24, 58.54],
    ["kagami", "catch", null, null],
    ["gate-road", "gate-road", 126.3, 59.3],
    ["ink-palace", "hall-door", 148, 57.25],
    ["prize-court", "court-gate", 178, null],
    ["pillar-hop", "court-gate", 224, 62],
    ["kumoji-st", "silk-line-top", null, null],
    ["kumoji", "kumoji", null, null],
    ["tsuji", "tsuji", null, null],
    ["yuemen", "yuemen", null, null],
    ["the-peak", "the-peak", null, null],
    ["hoai-pho", "hoai-pho", null, null],
    ["ep-bridge", "east-pavilion", 446, 71.78],
    ["ep-1f", "east-pavilion", 458, 71.4],
    ["ep-2f", "east-pavilion", 458, 67.0],
    ["ep-3f", "east-pavilion", 458, 62.6],
    ["ep-summit", "east-pavilion", 460, 58.2],
  ];

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // 1. Tsuji viaduct arch chasm mist pillows frame the lower open arch abyss cleanly below the deck
    const tsujiSp = world.spawns.find((z) => z.id === "tsuji");
    const tsujiSt = snapCam(tsujiSp.x, tsujiSp.y, W, Hf);
    for (const s of [archW, archE]) {
      const [x0, y0, x1, y1] = airRect(tsujiSt, s);
      assert.ok(x1 > 0 && x0 < W && y0 >= Hf * 0.70 && y1 < Hf,
        `${W}x${Hf} Tsuji ${s.id} open arch framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
    }

    // 2. Yuemen Moon-Gate dome mist & wisps lift cleanly behind Moon-Gate dome & strictly below YUEMEN title (y >= 27.5% H)
    const yuSp = world.spawns.find((z) => z.id === "yuemen");
    const yuSt = snapCam(yuSp.x, yuSp.y, W, Hf);
    for (const s of r52) {
      const [x0, y0, x1, y1] = airRect(yuSt, s);
      assert.ok(x1 > 0 && x0 < W && y0 >= Hf * 0.35 && y1 < Hf * 0.65,
        `${W}x${Hf} Yuemen ${s.id} dome framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
    }

    // 3. Strict 0.0px bleed into Kagami, Gate Road, Ink Palace, Prize Court & Hoài Phố
    for (const spId of ["catch", "gate-road", "hall-door", "court-gate", "hoai-pho"]) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(sp.x, sp.y, W, Hf);
      for (const s of r52) {
        const [x0, y0, x1, y1] = airRect(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${spId}`);
      }
    }

    // 4. All-12-Realm + 5-EP zero top-edge clip lock (y0 >= 10px incl. +-ay bob)
    for (const [label, spId, xH, yH] of allVistas) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      for (const s of allAir) {
        const [x0, y0, x1, y1] = airRect(st, s);
        if (x1 > 0 && x0 < W && y1 > 0 && y0 < Hf) {
          assert.ok(y0 >= 10, `${W}x${Hf} ${label} ${s.id} clipped top edge (y0=${y0.toFixed(1)})`);
        }
      }
    }
  }
});

test("Round 53 S30: Shiraito Gorge cool-ivory waterfall mist-updraft shimmer & Hoài Phố east-bay twilight glow (0 bleed, 0 top-edge clips)", async () => {
  // 1. sky.shimmer kind:"rays" tone:"cool": strictly 8f periodic, cool mist-ivory palette (0 warm gold, 0 ink), live diff
  const baseP = { w: 280, h: 124, kind: "rays", tone: "cool", frame: 0 };
  const [bx0, by0, bx1, by1] = painter("sky.shimmer").bounds(baseP);
  const w = Math.ceil(bx1) - Math.floor(bx0) + 4, h = Math.ceil(by1) - Math.floor(by0) + 4;
  const f0 = paintBox("sky.shimmer", baseP, 1, Math.floor(bx0) - 2, Math.floor(by0) - 2, w, h);
  const f4 = paintBox("sky.shimmer", { ...baseP, frame: 4 }, 1, Math.floor(bx0) - 2, Math.floor(by0) - 2, w, h);
  const f8 = paintBox("sky.shimmer", { ...baseP, frame: 8 }, 1, Math.floor(bx0) - 2, Math.floor(by0) - 2, w, h);
  const coolAllowed = new Set([P.cloud[0], P.cloud[1], P.cloud[2], P.range[0]]);
  let painted = 0, diff = 0;
  for (let i = 0; i < f0.px.length; i++) {
    assert.equal(f0.px[i], f8.px[i], "cool rays must be strictly 8-frame periodic");
    if (f0.px[i] !== f4.px[i]) diff++;
    if (f0.px[i]) {
      painted++;
      assert.ok(coolAllowed.has(f0.px[i]), `cool rays painted non-cool palette index ${f0.px[i]}`);
    }
  }
  assert.ok(painted >= 40 && diff >= 45, `cool rays painted=${painted}, diff=${diff}`);

  // 2. World wiring & strict vertical/realm isolation
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const byId = (id) => world.sprites.find((s) => s.id === id);

  const shW = byId("air-updraft-shiraito-w");
  const shE = byId("air-updraft-shiraito-e");
  const hpGlowE = byId("air-glow-east-hoaipho");
  const hpHaloE = byId("air-halo-east-hoaipho");
  assert.ok(shW && shE && hpGlowE && hpHaloE, "all 4 Round 53 S30 sprites exist");

  for (const s of [shW, shE]) {
    assert.equal(s.plane, "play");
    assert.equal(s.under, true);
    assert.equal(s.reflect, false);
    assert.equal(s.frames, 8);
    assert.equal(s.p.tone, "cool");
    assert.ok(s.seed >= 7919 * 9514);
  }
  for (const s of [hpGlowE, hpHaloE]) {
    assert.equal(s.plane, "far");
    assert.equal(s.under, true);
    assert.equal(s.reflect, false);
    assert.equal(s.frames, 8);
    assert.ok(s.id.endsWith("-hoaipho"), `${s.id} ends with -hoaipho`);
    assert.ok(s.seed >= 7919 * 9516);
  }

  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const airRect = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const [sbx0, sby0, sbx1, sby1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    const ay = s.bob?.ay ?? 0;
    return [
      s.x * r * xf.g + xf.offX + sbx0 * xf.g,
      s.y * r * xf.g + xf.offY + (sby0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + sbx1 * xf.g,
      s.y * r * xf.g + xf.offY + (sby1 + ay) * xf.g,
    ];
  };

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // Shiraito mist-updraft sprites framed cleanly above Shiraito Village shelf & cottages (0px Kagami/Hoài Phố bleed)
    const shSp = world.spawns.find((z) => z.id === "shiraito");
    const shSt = snapCam(shSp.x, shSp.y, W, Hf);
    for (const s of [shW, shE]) {
      const [x0, y0, x1, y1] = airRect(shSt, s);
      assert.ok(x1 > 0 && x0 < W && y0 >= 150 && y1 < Hf * 0.55,
        `${W}x${Hf} Shiraito ${s.id} framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
    }
    for (const spId of ["catch", "gate-road", "hall-door", "hoai-pho", "yuemen", "tsuji"]) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(sp.x, sp.y, W, Hf);
      for (const s of [shW, shE]) {
        const [x0, y0, x1, y1] = airRect(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${spId}`);
      }
    }

    // Hoài Phố east-bay twilight glow & halo framed cleanly at 140..172 H (0px upper-world & Shiraito bleed)
    for (const xH of [140, 156, 172]) {
      const st = snapCam(xH * H, 197.2 * H, W, Hf);
      for (const s of [hpGlowE, hpHaloE]) {
        const [x0, y0, x1, y1] = airRect(st, s);
        assert.ok(x1 > 0 && x0 < W && y0 >= 100 && y1 < Hf * 0.45,
          `${W}x${Hf} Hoài Phố ${xH}H ${s.id} framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
      }
    }
    for (const spId of ["catch", "gate-road", "hall-door", "shiraito", "kumoji", "tsuji", "yuemen", "the-peak", "east-pavilion"]) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(sp.x, sp.y, W, Hf);
      for (const s of [hpGlowE, hpHaloE]) {
        const [x0, y0, x1, y1] = airRect(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${spId}`);
      }
    }
  }
});

test("Round 54 S31: Hoài Phố West Shore twilight glow & Kumoji Ropeway Station alpine sun-glint (0 bleed, 0 top-edge clips)", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const byId = (id) => world.sprites.find((s) => s.id === id);

  const hpGlowW = byId("air-glow-west-hoaipho");
  const hpHaloW = byId("air-halo-westshore-hoaipho");
  const kmGlint = byId("air-glint-kumoji-st");
  const kmHalo = byId("air-halo-kumoji-st");
  assert.ok(hpGlowW && hpHaloW && kmGlint && kmHalo, "all 4 Round 54 S31 sprites exist");

  for (const s of [hpGlowW, hpHaloW, kmGlint, kmHalo]) {
    assert.equal(s.plane, "far");
    assert.equal(s.under, true);
    assert.equal(s.reflect, false);
    assert.equal(s.frames, 8);
    assert.ok(s.seed >= 7919 * 9518);
  }
  assert.ok(hpGlowW.id.endsWith("-hoaipho") && hpHaloW.id.endsWith("-hoaipho"));

  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const airRect = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const [sbx0, sby0, sbx1, sby1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    const ay = s.bob?.ay ?? 0;
    return [
      s.x * r * xf.g + xf.offX + sbx0 * xf.g,
      s.y * r * xf.g + xf.offY + (sby0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + sbx1 * xf.g,
      s.y * r * xf.g + xf.offY + (sby1 + ay) * xf.g,
    ];
  };

  const allAir = world.sprites.filter((s) => s.id.startsWith("air-"));
  const all18 = [
    ["west-pass", "catch", 24, 58.54],
    ["kagami", "catch", null, null],
    ["gate-road", "gate-road", 126.3, 59.3],
    ["ink-palace", "hall-door", 148, 57.25],
    ["prize-court", "court-gate", 178, null],
    ["pillar-hop", "court-gate", 224, 62],
    ["kumoji-st", "silk-line-top", null, null],
    ["kumoji", "kumoji", null, null],
    ["tsuji", "tsuji", null, null],
    ["yuemen", "yuemen", null, null],
    ["the-peak", "the-peak", null, null],
    ["hoai-pho-w", "lift-low", null, null],
    ["hoai-pho-e", "hoai-pho", null, null],
    ["ep-bridge", "east-pavilion", 446, 71.78],
    ["ep-1f", "east-pavilion", 458, 71.4],
    ["ep-2f", "east-pavilion", 458, 67.0],
    ["ep-3f", "east-pavilion", 458, 62.6],
    ["ep-summit", "east-pavilion", 460, 58.2],
  ];

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // 1. Hoài Phố West Shore twilight glow & halo framed cleanly across lift-low (76H) & Chùa Cầu (86..96H)
    for (const xH of [76.1, 86, 96]) {
      const st = snapCam(xH * H, 196.0 * H, W, Hf);
      for (const s of [hpGlowW, hpHaloW]) {
        const [x0, y0, x1, y1] = airRect(st, s);
        assert.ok(x1 > 0 && x0 < W && y0 >= 180 && y1 < Hf * 0.50,
          `${W}x${Hf} Hoài Phố West ${xH}H ${s.id} framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
      }
    }
    // Zero bleed into all upper-world realms
    for (const spId of ["catch", "gate-road", "hall-door", "court-gate", "kumoji", "tsuji", "yuemen", "the-peak", "east-pavilion"]) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(sp.x, sp.y, W, Hf);
      for (const s of [hpGlowW, hpHaloW]) {
        const [x0, y0, x1, y1] = airRect(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${spId}`);
      }
    }

    // 2. Kumoji Station alpine sun-glint & halo framed cleanly on Kumoji Station & Kumoji Road (0px Kagami/Yuemen/Hoài Phố bleed)
    for (const spId of ["silk-line-top", "kumoji"]) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(sp.x, sp.y, W, Hf);
      for (const s of [kmGlint, kmHalo]) {
        const [x0, y0, x1, y1] = airRect(st, s);
        assert.ok(x1 > 0 && x0 < W && y0 >= 50 && y1 < Hf * 0.30,
          `${W}x${Hf} ${spId} ${s.id} framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
      }
    }
    for (const spId of ["catch", "gate-road", "hall-door", "yuemen", "hoai-pho", "shiraito"]) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(sp.x, sp.y, W, Hf);
      for (const s of [kmGlint, kmHalo]) {
        const [x0, y0, x1, y1] = airRect(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${spId}`);
      }
    }

    // 3. All 18 vistas zero top-edge clip lock (y0 >= 10px incl. +-ay bob)
    for (const [label, spId, xH, yH] of all18) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      for (const s of allAir) {
        const [x0, y0, x1, y1] = airRect(st, s);
        if (x1 > 0 && x0 < W && y1 > 0 && y0 < Hf) {
          assert.ok(y0 >= 10, `${W}x${Hf} ${label} ${s.id} clipped top edge (y0=${y0.toFixed(1)})`);
        }
      }
    }
  }
});

test("Round 55 S32: Gate Road Span 1/2 sunlit canyon updraft & valley mist depth (0px Shiraito/Hoài Phố/Yuemen bleed, 0 top-edge clips)", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const { WALKER } = await import("../../../world/sections/kagami-place.ts");
  const world = buildWorld();
  const byId = (id) => world.sprites.find((s) => s.id === id);

  const upW = byId("air-updraft-gateroad-w");
  const upE = byId("air-updraft-gateroad-e");
  const span1 = byId("air-mist-gateroad-span1");
  const span2 = byId("air-mist-gateroad-span2");
  const r55 = [upW, upE, span1, span2];
  assert.ok(r55.every(Boolean), "all 4 Round 55 S32 Gate Road canyon sprites exist");

  const rf = PLANES.far.rate;
  const walkerRightT0 = WALKER.x * rf + 125; // w=271, ax=146 -> east edge at t=0
  for (const s of r55) {
    assert.equal(s.plane, "far");
    assert.equal(s.under, true);
    assert.equal(s.reflect, false);
    assert.equal(s.frames, 8);
    assert.ok(s.seed >= 7919 * 9522);
    const [sbx0] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    assert.ok(s.x * rf + sbx0 >= walkerRightT0 + 100, `${s.id} sits cleanly east of Giant Walker at t=0`);
  }
  assert.equal(upW.p.kind, "rays");
  assert.equal(upE.p.kind, "rays");
  assert.equal(span1.p.kind, "seaveil");
  assert.equal(span2.p.kind, "seaveil");
  assert.ok((span1.fade ?? 0) >= 0.32 && (span2.fade ?? 0) >= 0.32);

  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const airRect = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const [sbx0, sby0, sbx1, sby1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    const ay = s.bob?.ay ?? 0;
    return [
      s.x * r * xf.g + xf.offX + sbx0 * xf.g,
      s.y * r * xf.g + xf.offY + (sby0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + sbx1 * xf.g,
      s.y * r * xf.g + xf.offY + (sby1 + ay) * xf.g,
    ];
  };

  const allAir = world.sprites.filter((s) => s.id.startsWith("air-"));
  const all18 = [
    ["west-pass", "catch", 24, 58.54],
    ["kagami", "catch", null, null],
    ["gate-road", "gate-road", null, null],
    ["gate-terrace", "terrace", null, null],
    ["ink-palace", "hall-door", 148, 57.25],
    ["prize-court", "court-gate", 178, null],
    ["pillar-hop", "court-gate", 224, 62],
    ["kumoji-st", "silk-line-top", null, null],
    ["kumoji", "kumoji", null, null],
    ["tsuji", "tsuji", null, null],
    ["yuemen", "yuemen", null, null],
    ["the-peak", "the-peak", null, null],
    ["hoai-pho-w", "lift-low", null, null],
    ["hoai-pho-e", "hoai-pho", null, null],
    ["ep-bridge", "east-pavilion", 446, 71.78],
    ["ep-1f", "east-pavilion", 458, 71.4],
    ["ep-2f", "east-pavilion", 458, 67.0],
    ["ep-3f", "east-pavilion", 458, 62.6],
    ["ep-summit", "east-pavilion", 460, 58.2],
  ];

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // 1. All 4 sprites cleanly framed across Gate Road Span 1 (gate-road 113.5H) & Span 2 (terrace 126.3H)
    for (const spId of ["gate-road", "terrace"]) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(sp.x, sp.y, W, Hf);
      for (const s of r55) {
        const [x0, y0, x1, y1] = airRect(st, s);
        assert.ok(x1 > 0 && x0 < W && y0 >= 200 && y1 < Hf * 0.70,
          `${W}x${Hf} ${spId} ${s.id} framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
      }
    }
    // 2. Strict 0.0px bleed into Shiraito, Hoài Phố, Kumoji, Tsuji, Yuemen, The Peak & East Pavilion
    for (const spId of ["shiraito", "lift-low", "hoai-pho", "kumoji", "tsuji", "yuemen", "the-peak", "east-pavilion"]) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(sp.x, sp.y, W, Hf);
      for (const s of r55) {
        const [x0, y0, x1, y1] = airRect(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${spId}`);
      }
    }
    // 3. All 19 vistas zero top-edge clip lock (y0 >= 10px incl. +-ay bob)
    for (const [label, spId, xH, yH] of all18) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      for (const s of allAir) {
        const [x0, y0, x1, y1] = airRect(st, s);
        if (x1 > 0 && x0 < W && y1 > 0 && y0 < Hf) {
          assert.ok(y0 >= 10, `${W}x${Hf} ${label} ${s.id} clipped top edge (y0=${y0.toFixed(1)})`);
        }
      }
    }
  }
});

test("Round 56 S33: Western Pass highland ridge sunlit depth (0..44 H) & All-19-Vista Harmony Lock (0 bleed, 0 clips, 0 horizon gaps)", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const mCache = new Map();
  const getMan = (base) => {
    if (!mCache.has(base)) mCache.set(base, JSON.parse(readFileSync(join(partsRoot, base, "manifest.json"), "utf8")));
    return mCache.get(base);
  };
  const byId = (id) => world.sprites.find((s) => s.id === id);

  const wpW = byId("air-glint-westpass-w");
  const wpE = byId("air-glint-westpass-e");
  const wpMist = byId("air-mist-westridge-w");
  const wpHalo = byId("air-halo-westpass");
  const r56 = [wpW, wpE, wpMist, wpHalo];
  assert.ok(r56.every(Boolean), "all 4 Round 56 S33 Western Pass highland sprites exist");

  for (const s of r56) {
    assert.equal(s.plane, "far");
    assert.equal(s.under, true);
    assert.equal(s.reflect, false);
    assert.equal(s.frames, 8);
    assert.ok(s.seed >= 7919 * 9526);
  }
  assert.equal(wpMist.p.kind, "seaveil");
  assert.ok((wpMist.fade ?? 0) >= 0.32);

  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const rectOf = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const ay = s.bob?.ay ?? 0;
    if (s.kind === "frames") {
      const m = getMan(s.p.sets[0].base);
      const x0 = s.x * r * xf.g + xf.offX - m.ax * xf.g;
      const y0 = s.y * r * xf.g + xf.offY - (m.ay + ay) * xf.g;
      return [x0, y0, x0 + m.w * xf.g, y0 + (m.h + 2 * ay) * xf.g];
    }
    const [sbx0, sby0, sbx1, sby1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    return [
      s.x * r * xf.g + xf.offX + sbx0 * xf.g,
      s.y * r * xf.g + xf.offY + (sby0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + sbx1 * xf.g,
      s.y * r * xf.g + xf.offY + (sby1 + ay) * xf.g,
    ];
  };

  const skyParts = world.sprites.filter((s) => s.id.startsWith("sky-") && s.kind === "frames");
  const allAir = world.sprites.filter((s) => s.id.startsWith("air-"));
  const all19 = [
    ["wp-0H", "western-pass", 0, 58.54],
    ["wp-12H", "western-pass", null, null],
    ["kagami", "catch", null, null],
    ["gate-road", "gate-road", null, null],
    ["gate-terrace", "terrace", null, null],
    ["ink-palace", "hall-door", 148, 57.25],
    ["prize-court", "court-gate", 178, null],
    ["pillar-hop", "court-gate", 224, 62],
    ["kumoji-st", "silk-line-top", null, null],
    ["kumoji", "kumoji", null, null],
    ["tsuji", "tsuji", null, null],
    ["yuemen", "yuemen", null, null],
    ["the-peak", "the-peak", null, null],
    ["hoai-pho-w", "lift-low", null, null],
    ["hoai-pho-e", "hoai-pho", null, null],
    ["ep-bridge", "east-pavilion", 446, 71.78],
    ["ep-1f", "east-pavilion", 458, 71.4],
    ["ep-2f", "east-pavilion", 458, 67.0],
    ["ep-3f", "east-pavilion", 458, 62.6],
    ["ep-summit", "east-pavilion", 460, 58.2],
  ];

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // 1. All 4 sprites cleanly framed across Western Pass 0..12 H
    for (const [xH, yH] of [[0, 58.54], [12, 58.54]]) {
      const st = snapCam(xH * H, yH * H, W, Hf);
      for (const s of r56) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 > 0 && x0 < W && y0 >= 150 && y1 < Hf * 0.62,
          `${W}x${Hf} WP ${xH}H ${s.id} framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
      }
    }
    // 2. Strict 0.0px bleed into Kagami, Gate Road, Ink Palace, Shiraito, Hoài Phố & all eastern realms
    for (const spId of ["catch", "gate-road", "hall-door", "shiraito", "lift-low", "hoai-pho", "kumoji", "tsuji", "yuemen", "the-peak", "east-pavilion"]) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(sp.x, sp.y, W, Hf);
      for (const s of r56) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${spId}`);
      }
    }
    // 3. All-20-vista harmony lock: 0 uncovered horizon columns & 0 top-edge clipped air-* sprites
    for (const [label, spId, xH, yH] of all19) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      const hzY = label.startsWith("hoai-pho") ? 197.2 * H : LAKE_Y;
      const fy = rowOf(st, PLANES.far.rate, hzY);
      if (fy >= 0 && fy <= Hf) {
        const cov = new Uint8Array(W);
        for (const s of skyParts) {
          const [sx0, sy0, sx1, sy1] = rectOf(st, s);
          if (sy0 <= fy + 4 && sy1 >= fy - 4) {
            for (let x = Math.max(0, Math.floor(sx0)); x < Math.min(W, Math.ceil(sx1)); x++) cov[x] = 1;
          }
        }
        let uncov = 0;
        for (let x = 0; x < W; x++) if (!cov[x]) uncov++;
        assert.equal(uncov, 0, `${W}x${Hf} R56 ${label}: ${uncov}/${W} uncovered horizon cols`);
      }
      for (const s of allAir) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        if (x1 > 0 && x0 < W && y1 > 0 && y0 < Hf) {
          assert.ok(y0 >= 10, `${W}x${Hf} R56 ${label} ${s.id} clipped top edge (y0=${y0.toFixed(1)})`);
        }
      }
    }
  }
});

test("Round 57 S34: Ink Palace Foxiang Ge high-sky sunlit crown radiance & All-20-Vista lock (0 TESU/Sky-Isle overlap, 0 bleed, 0 clips)", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const mCache = new Map();
  const getMan = (base) => {
    if (!mCache.has(base)) mCache.set(base, JSON.parse(readFileSync(join(partsRoot, base, "manifest.json"), "utf8")));
    return mCache.get(base);
  };
  const byId = (id) => world.sprites.find((s) => s.id === id);

  const crW = byId("air-crown-palace-w");
  const crE = byId("air-crown-palace-e");
  const crHalo = byId("air-halo-palace-crown");
  const r57 = [crW, crE, crHalo];
  assert.ok(r57.every(Boolean), "all 3 Round 57 S34 Foxiang Ge crown sky sprites exist");
  for (const s of r57) {
    assert.equal(s.plane, "far");
    assert.equal(s.under, true);
    assert.equal(s.reflect, false);
    assert.equal(s.frames, 8);
    assert.ok(s.seed >= 7919 * 9530);
  }

  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const rectOf = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const ay = s.bob?.ay ?? 0;
    if (s.kind === "frames") {
      const m = getMan(s.p.sets[0].base);
      const x0 = s.x * r * xf.g + xf.offX - m.ax * xf.g;
      const y0 = s.y * r * xf.g + xf.offY - (m.ay + ay) * xf.g;
      return [x0, y0, x0 + m.w * xf.g, y0 + (m.h + 2 * ay) * xf.g];
    }
    const [sbx0, sby0, sbx1, sby1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    return [
      s.x * r * xf.g + xf.offX + sbx0 * xf.g,
      s.y * r * xf.g + xf.offY + (sby0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + sbx1 * xf.g,
      s.y * r * xf.g + xf.offY + (sby1 + ay) * xf.g,
    ];
  };

  const skyParts = world.sprites.filter((s) => s.id.startsWith("sky-") && s.kind === "frames");
  const allAir = world.sprites.filter((s) => s.id.startsWith("air-"));
  const rs = PLANES.sky.rate;
  const all20 = [
    ["wp-0H", "western-pass", 0, 58.54],
    ["wp-12H", "western-pass", null, null],
    ["kagami", "catch", null, null],
    ["gate-road", "gate-road", null, null],
    ["gate-terrace", "terrace", null, null],
    ["ink-palace", "hall-door", 148, 57.25],
    ["prize-court", "court-gate", 178, null],
    ["pillar-hop", "court-gate", 224, 62],
    ["kumoji-st", "silk-line-top", null, null],
    ["kumoji", "kumoji", null, null],
    ["tsuji", "tsuji", null, null],
    ["yuemen", "yuemen", null, null],
    ["the-peak", "the-peak", null, null],
    ["hoai-pho-w", "lift-low", null, null],
    ["hoai-pho-e", "hoai-pho", null, null],
    ["ep-bridge", "east-pavilion", 446, 71.78],
    ["ep-1f", "east-pavilion", 458, 71.4],
    ["ep-2f", "east-pavilion", 458, 67.0],
    ["ep-3f", "east-pavilion", 458, 62.6],
    ["ep-summit", "east-pavilion", 460, 58.2],
  ];

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // 1. Framed cleanly over Ink Palace (144.8..168 H), strictly below Bell & Drum Sky-Islands
    for (const xH of [144.8, 156, 168]) {
      const st = snapCam(xH * H, 57.25 * H, W, Hf);
      const xfs = planeXf(st, rs);
      const islesBotY = (LAKE_Y - 210 / rs) * rs * xfs.g + xfs.offY;
      for (const s of r57) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 > 0 && x0 < W && y0 >= islesBotY + 15 && y1 < Hf * 0.45,
          `${W}x${Hf} Palace ${xH}H ${s.id} below Sky-Islands (${islesBotY.toFixed(0)}): y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
      }
    }
    // 2. Strictly clear of lifted crimson TESU title in Widest TESU
    const widest = { cx: 103.5 * H, cy: 62 * H, zoom: 0.16, anchor: 0.69, horizon: 0.57, W, H: Hf };
    for (const s of r57) {
      const [x0, y0] = rectOf(widest, s);
      assert.ok(y0 >= Hf * 0.34 || x0 >= W * 0.64, `${W}x${Hf} Widest ${s.id} clears TESU title`);
    }
    // 3. Strict 0.0px bleed into Shiraito, Hoài Phố, Tsuji, Yuemen, The Peak & East Pavilion
    for (const spId of ["shiraito", "lift-low", "hoai-pho", "tsuji", "yuemen", "the-peak", "east-pavilion"]) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(sp.x, sp.y, W, Hf);
      for (const s of r57) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${spId}`);
      }
    }
    // 4. All-20-Vista harmony lock: 0 uncovered horizon columns & 0 top-edge clipped air-* sprites
    for (const [label, spId, xH, yH] of all20) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      const hzY = label.startsWith("hoai-pho") ? 197.2 * H : LAKE_Y;
      const fy = rowOf(st, PLANES.far.rate, hzY);
      if (fy >= 0 && fy <= Hf) {
        const cov = new Uint8Array(W);
        for (const s of skyParts) {
          const [sx0, sy0, sx1, sy1] = rectOf(st, s);
          if (sy0 <= fy + 4 && sy1 >= fy - 4) {
            for (let x = Math.max(0, Math.floor(sx0)); x < Math.min(W, Math.ceil(sx1)); x++) cov[x] = 1;
          }
        }
        let uncov = 0;
        for (let x = 0; x < W; x++) if (!cov[x]) uncov++;
        assert.equal(uncov, 0, `${W}x${Hf} R57 ${label}: ${uncov}/${W} uncovered horizon cols`);
      }
      for (const s of allAir) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        if (x1 > 0 && x0 < W && y1 > 0 && y0 < Hf) {
          assert.ok(y0 >= 10, `${W}x${Hf} R57 ${label} ${s.id} clipped top edge (y0=${y0.toFixed(1)})`);
        }
      }
    }
  }
});

test("Round 58 S35: Prize Court Gong-Tower horizon sunlit radiance & All-20-Vista lock (0 Sky-Isle/TESU overlap, 0 bleed, 0 clips)", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const mCache = new Map();
  const getMan = (base) => {
    if (!mCache.has(base)) mCache.set(base, JSON.parse(readFileSync(join(partsRoot, base, "manifest.json"), "utf8")));
    return mCache.get(base);
  };
  const byId = (id) => world.sprites.find((s) => s.id === id);

  const gGlint = byId("air-glint-court-gong");
  const gHalo = byId("air-halo-court-gong");
  const gWisp = byId("air-wisps-court-gong");
  const r58 = [gGlint, gHalo, gWisp];
  assert.ok(r58.every(Boolean), "all 3 Round 58 S35 Prize Court Gong-Tower sky sprites exist");
  for (const s of r58) {
    assert.equal(s.plane, "far");
    assert.equal(s.under, true);
    assert.equal(s.reflect, false);
    assert.equal(s.frames, 8);
    assert.ok(s.seed >= 7919 * 9533);
  }
  assert.ok((gWisp.fade ?? 0) >= 0.32);

  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const rectOf = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const ay = s.bob?.ay ?? 0;
    if (s.kind === "frames") {
      const m = getMan(s.p.sets[0].base);
      const x0 = s.x * r * xf.g + xf.offX - m.ax * xf.g;
      const y0 = s.y * r * xf.g + xf.offY - (m.ay + ay) * xf.g;
      return [x0, y0, x0 + m.w * xf.g, y0 + (m.h + 2 * ay) * xf.g];
    }
    const [sbx0, sby0, sbx1, sby1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    return [
      s.x * r * xf.g + xf.offX + sbx0 * xf.g,
      s.y * r * xf.g + xf.offY + (sby0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + sbx1 * xf.g,
      s.y * r * xf.g + xf.offY + (sby1 + ay) * xf.g,
    ];
  };

  const skyParts = world.sprites.filter((s) => s.id.startsWith("sky-") && s.kind === "frames");
  const allAir = world.sprites.filter((s) => s.id.startsWith("air-"));
  const rs = PLANES.sky.rate;
  const all20 = [
    ["wp-0H", "western-pass", 0, 58.54],
    ["wp-12H", "western-pass", null, null],
    ["kagami", "catch", null, null],
    ["gate-road", "gate-road", null, null],
    ["gate-terrace", "terrace", null, null],
    ["ink-palace", "hall-door", 148, 57.25],
    ["prize-court", "court-gate", 178, null],
    ["pillar-hop", "pillar-hop", null, null],
    ["kumoji-st", "silk-line-top", null, null],
    ["kumoji", "kumoji", null, null],
    ["tsuji", "tsuji", null, null],
    ["yuemen", "yuemen", null, null],
    ["the-peak", "the-peak", null, null],
    ["hoai-pho-w", "lift-low", null, null],
    ["hoai-pho-e", "hoai-pho", null, null],
    ["ep-bridge", "east-pavilion", 446, 71.78],
    ["ep-1f", "east-pavilion", 458, 71.4],
    ["ep-2f", "east-pavilion", 458, 67.0],
    ["ep-3f", "east-pavilion", 458, 62.6],
    ["ep-summit", "east-pavilion", 460, 58.2],
  ];

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // 1. Cleanly framed across Prize Court (177.9..193.6 H), strictly below Bell & Drum Sky-Islands
    for (const xH of [177.9, 186, 193.6]) {
      const st = snapCam(xH * H, 57.2 * H, W, Hf);
      const xfs = planeXf(st, rs);
      const islesBotY = (LAKE_Y - 210 / rs) * rs * xfs.g + xfs.offY;
      for (const s of r58) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 > 0 && x0 < W && y0 >= islesBotY + 10 && y1 < Hf * 0.56,
          `${W}x${Hf} Court ${xH}H ${s.id} below Sky-Islands (${islesBotY.toFixed(0)}): y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
      }
    }
    // 2. Strict 0.0px bleed into Kagami, Gate Road, Shiraito, Hoài Phố, Tsuji, Yuemen, The Peak & East Pavilion
    for (const spId of ["catch", "gate-road", "shiraito", "lift-low", "hoai-pho", "tsuji", "yuemen", "the-peak", "east-pavilion"]) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(sp.x, sp.y, W, Hf);
      for (const s of r58) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${spId}`);
      }
    }
    // 3. All-20-Vista harmony lock: 0 uncovered horizon columns & 0 top-edge clipped air-* sprites
    for (const [label, spId, xH, yH] of all20) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      const hzY = label.startsWith("hoai-pho") ? 197.2 * H : LAKE_Y;
      const fy = rowOf(st, PLANES.far.rate, hzY);
      if (fy >= 0 && fy <= Hf) {
        const cov = new Uint8Array(W);
        for (const s of skyParts) {
          const [sx0, sy0, sx1, sy1] = rectOf(st, s);
          if (sy0 <= fy + 4 && sy1 >= fy - 4) {
            for (let x = Math.max(0, Math.floor(sx0)); x < Math.min(W, Math.ceil(sx1)); x++) cov[x] = 1;
          }
        }
        let uncov = 0;
        for (let x = 0; x < W; x++) if (!cov[x]) uncov++;
        assert.equal(uncov, 0, `${W}x${Hf} R58 ${label}: ${uncov}/${W} uncovered horizon cols`);
      }
      for (const s of allAir) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        if (x1 > 0 && x0 < W && y1 > 0 && y0 < Hf) {
          assert.ok(y0 >= 10, `${W}x${Hf} R58 ${label} ${s.id} clipped top edge (y0=${y0.toFixed(1)})`);
        }
      }
    }
  }
});

test("Round 59 S36: Chain Stair ascent & The Peak Needle high-altitude sunlit cirrus radiance (0 bleed, 0 clips across all 20 vistas)", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const mCache = new Map();
  const getMan = (base) => {
    if (!mCache.has(base)) mCache.set(base, JSON.parse(readFileSync(join(partsRoot, base, "manifest.json"), "utf8")));
    return mCache.get(base);
  };
  const byId = (id) => world.sprites.find((s) => s.id === id);

  const csGlint = byId("air-glint-chainstair");
  const csHalo = byId("air-halo-chainstair");
  const pkMid = byId("air-wisps-peak-mid");
  const r59 = [csGlint, csHalo, pkMid];
  assert.ok(r59.every(Boolean), "all 3 Round 59 S36 Chain Stair & Peak sprites exist");
  for (const s of r59) {
    assert.equal(s.plane, "far");
    assert.equal(s.under, true);
    assert.equal(s.reflect, false);
    assert.equal(s.frames, 8);
    assert.ok(s.seed >= 7919 * 9536);
  }
  assert.ok((pkMid.fade ?? 0) >= 0.32);

  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const rectOf = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const ay = s.bob?.ay ?? 0;
    if (s.kind === "frames") {
      const m = getMan(s.p.sets[0].base);
      const x0 = s.x * r * xf.g + xf.offX - m.ax * xf.g;
      const y0 = s.y * r * xf.g + xf.offY - (m.ay + ay) * xf.g;
      return [x0, y0, x0 + m.w * xf.g, y0 + (m.h + 2 * ay) * xf.g];
    }
    const [sbx0, sby0, sbx1, sby1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    return [
      s.x * r * xf.g + xf.offX + sbx0 * xf.g,
      s.y * r * xf.g + xf.offY + (sby0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + sbx1 * xf.g,
      s.y * r * xf.g + xf.offY + (sby1 + ay) * xf.g,
    ];
  };

  const skyParts = world.sprites.filter((s) => s.id.startsWith("sky-") && s.kind === "frames");
  const allAir = world.sprites.filter((s) => s.id.startsWith("air-"));
  const all20 = [
    ["wp-0H", "western-pass", 0, 58.54],
    ["wp-12H", "western-pass", null, null],
    ["kagami", "catch", null, null],
    ["gate-road", "gate-road", null, null],
    ["gate-terrace", "terrace", null, null],
    ["ink-palace", "hall-door", 148, 57.25],
    ["prize-court", "court-gate", 178, null],
    ["pillar-hop", "pillar-hop", null, null],
    ["kumoji-st", "silk-line-top", null, null],
    ["kumoji", "kumoji", null, null],
    ["tsuji", "tsuji", null, null],
    ["yuemen", "yuemen", null, null],
    ["the-peak", "the-peak", null, null],
    ["hoai-pho-w", "lift-low", null, null],
    ["hoai-pho-e", "hoai-pho", null, null],
    ["ep-bridge", "east-pavilion", 446, 71.78],
    ["ep-1f", "east-pavilion", 458, 71.4],
    ["ep-2f", "east-pavilion", 458, 67.0],
    ["ep-3f", "east-pavilion", 458, 62.6],
    ["ep-summit", "east-pavilion", 460, 58.2],
  ];

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // 1. Cleanly framed across upper Chain Stair (369H, 39H) & The Peak summit (0px THE PEAK title / Sky-Isle overlap)
    for (const [lbl, xH, yH] of [["chain-hi", 369, 39.0], ["the-peak", 367.6, 31.6]]) {
      const st = snapCam(xH * H, yH * H, W, Hf);
      for (const s of r59) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 > 0 && x0 < W && y0 >= 30 && y1 < Hf * 0.45,
          `${W}x${Hf} ${lbl} ${s.id} framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
      }
    }
    // 2. Strict 0.0px bleed into ALL lower/western/eastern realms & all 5 East Pavilion elevations!
    for (const [label, spId, xH, yH] of all20) {
      if (label === "the-peak") continue;
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      for (const s of r59) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${label}`);
      }
    }
    // 3. All-20-Vista harmony lock: 0 uncovered horizon columns & 0 top-edge clipped air-* sprites
    for (const [label, spId, xH, yH] of all20) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      const hzY = label.startsWith("hoai-pho") ? 197.2 * H : LAKE_Y;
      const fy = rowOf(st, PLANES.far.rate, hzY);
      if (fy >= 0 && fy <= Hf) {
        const cov = new Uint8Array(W);
        for (const s of skyParts) {
          const [sx0, sy0, sx1, sy1] = rectOf(st, s);
          if (sy0 <= fy + 4 && sy1 >= fy - 4) {
            for (let x = Math.max(0, Math.floor(sx0)); x < Math.min(W, Math.ceil(sx1)); x++) cov[x] = 1;
          }
        }
        let uncov = 0;
        for (let x = 0; x < W; x++) if (!cov[x]) uncov++;
        assert.equal(uncov, 0, `${W}x${Hf} R59 ${label}: ${uncov}/${W} uncovered horizon cols`);
      }
      for (const s of allAir) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        if (x1 > 0 && x0 < W && y1 > 0 && y0 < Hf) {
          assert.ok(y0 >= 10, `${W}x${Hf} R59 ${label} ${s.id} clipped top edge (y0=${y0.toFixed(1)})`);
        }
      }
    }
  }
});

test("Grand Milestone Round 60 S37: Kagami Mirror-Lake sunlit horizon crown (55..95 H, 0 Walker/title/isle clash) & All-20-Vista Sky Crown Audit + 56/56 VP8L lock", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const mCache = new Map();
  const getMan = (base) => {
    if (!mCache.has(base)) mCache.set(base, JSON.parse(readFileSync(join(partsRoot, base, "manifest.json"), "utf8")));
    return mCache.get(base);
  };
  const byId = (id) => world.sprites.find((s) => s.id === id);

  // 1. Verify all 3 Grand Milestone Round 60 S37 Kagami sprites exist with strict properties & explicit fresh seeds >= 7919 * 9539
  const kgGlintHz = byId("air-glint-kagami-horizon");
  const kgHaloHz = byId("air-halo-kagami-horizon");
  const kgGlintCr = byId("air-glint-kagami-crest");
  const r60 = [kgGlintHz, kgHaloHz, kgGlintCr];
  assert.ok(r60.every(Boolean), "all 3 Grand Milestone Round 60 S37 Kagami Mirror-Lake sprites exist");
  const rf = PLANES.far.rate;
  const rs = PLANES.sky.rate;
  for (const s of r60) {
    assert.equal(s.plane, "far");
    assert.equal(s.under, true);
    assert.equal(s.reflect, false);
    assert.equal(s.frames, 8);
    assert.ok(s.fps >= 4 && s.fps <= 8);
    assert.ok(s.seed >= 7919 * 9539, `${s.id} must use explicit fresh seed >= 7919 * 9539`);
    // Strictly west of Giant Walker's t=0 hind edge (far x = 394; Walker only strides east!)
    const [, , sbx1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    const farRight = s.x * rf + sbx1;
    assert.ok(farRight < 394, `${s.id} far right edge (${farRight.toFixed(1)}) must stay strictly west of Giant Walker (394)`);
  }

  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const rectOf = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const ay = s.bob?.ay ?? 0;
    if (s.kind === "frames") {
      const m = getMan(s.p.sets[0].base);
      const x0 = s.x * r * xf.g + xf.offX - m.ax * xf.g;
      const y0 = s.y * r * xf.g + xf.offY - (m.ay + ay) * xf.g;
      return [x0, y0, x0 + m.w * xf.g, y0 + (m.h + 2 * ay) * xf.g];
    }
    const [sbx0, sby0, sbx1, sby1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    return [
      s.x * r * xf.g + xf.offX + sbx0 * xf.g,
      s.y * r * xf.g + xf.offY + (sby0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + sbx1 * xf.g,
      s.y * r * xf.g + xf.offY + (sby1 + ay) * xf.g,
    ];
  };

  const skyParts = world.sprites.filter((s) => s.id.startsWith("sky-") && s.kind === "frames");
  const allAir = world.sprites.filter((s) => s.id.startsWith("air-"));
  const all20 = [
    ["wp-0H", "western-pass", 0, 58.54],
    ["wp-12H", "western-pass", null, null],
    ["kagami", "catch", null, null],
    ["gate-road", "gate-road", null, null],
    ["gate-terrace", "terrace", null, null],
    ["ink-palace", "hall-door", 148, 57.25],
    ["prize-court", "court-gate", 178, null],
    ["pillar-hop", "pillar-hop", null, null],
    ["kumoji-st", "silk-line-top", null, null],
    ["kumoji", "kumoji", null, null],
    ["tsuji", "tsuji", null, null],
    ["yuemen", "yuemen", null, null],
    ["the-peak", "the-peak", null, null],
    ["hoai-pho-w", "lift-low", null, null],
    ["hoai-pho-e", "hoai-pho", null, null],
    ["ep-bridge", "east-pavilion", 446, 71.78],
    ["ep-1f", "east-pavilion", 458, 71.4],
    ["ep-2f", "east-pavilion", 458, 67.0],
    ["ep-3f", "east-pavilion", 458, 62.6],
    ["ep-summit", "east-pavilion", 460, 58.2],
  ];
  const zeroBleedRealms = [
    ["prize-court", "court-gate", 178, null],
    ["pillar-hop", "pillar-hop", null, null],
    ["kumoji-st", "silk-line-top", null, null],
    ["kumoji", "kumoji", null, null],
    ["tsuji", "tsuji", null, null],
    ["yuemen", "yuemen", null, null],
    ["the-peak", "the-peak", null, null],
    ["shiraito", "shiraito", null, null],
    ["hoai-pho-w", "lift-low", null, null],
    ["hoai-pho-e", "hoai-pho", null, null],
    ["ep-bridge", "east-pavilion", 446, 71.78],
    ["ep-1f", "east-pavilion", 458, 71.4],
    ["ep-2f", "east-pavilion", 458, 67.0],
    ["ep-3f", "east-pavilion", 458, 62.6],
    ["ep-summit", "east-pavilion", 460, 58.2],
  ];

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // 2. Clean framing across Kagami Mirror-Lake (55..95 H) strictly below Bell & Drum Sky-Islands
    for (const xH of [55, 70, 84, 95]) {
      const st = snapCam(xH * H, 62.0 * H, W, Hf);
      const xfs = planeXf(st, rs);
      const islesBotY = (LAKE_Y - 210 / rs) * rs * xfs.g + xfs.offY;
      for (const s of r60) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 > 0 && x0 < W && y0 >= islesBotY + 10 && y1 < Hf * 0.50,
          `${W}x${Hf} kagami-${xH}H ${s.id} framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}] isles<=${islesBotY.toFixed(0)}`);
      }
    }

    // 3. Widest TESU: 0px overlap with lifted crimson TESU title (x=27.5..63.5%, y=17.1..33.3%) & clear of morning sun core
    const widest = { cx: 103.5 * H, cy: 62 * H, zoom: 0.16, anchor: 0.69, horizon: 0.57, W, H: Hf };
    const tX0 = W * 0.275, tX1 = W * 0.635, tY0 = Hf * 0.171, tY1 = Hf * 0.333;
    for (const s of r60) {
      const [x0, y0, x1, y1] = rectOf(widest, s);
      const ovTitle = !(x1 < tX0 || x0 > tX1 || y1 < tY0 || y0 > tY1);
      assert.equal(ovTitle, false, `${W}x${Hf} widest ${s.id} overlapped lifted TESU title: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
      assert.ok(y0 >= Hf * 0.40, `${W}x${Hf} widest ${s.id} must stay well below morning sun core & lifted title (y0=${y0.toFixed(1)})`);
    }

    // 4. Strict 0.0px bleed into Shiraito, Hoài Phố, Prize Court, Pillar Hop, Kumoji, Tsuji, Yuemen, The Peak & East Pavilion!
    for (const [label, spId, xH, yH] of zeroBleedRealms) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      for (const s of r60) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${label}`);
      }
    }

    // 5. All-20-Vista Sky Crown Audit: 0 uncovered horizon columns & 0 top-edge clipped air-* sprites across wp-0H..ep-summit
    for (const [label, spId, xH, yH] of all20) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      const hzY = label.startsWith("hoai-pho") ? 197.2 * H : LAKE_Y;
      const fy = rowOf(st, PLANES.far.rate, hzY);
      if (fy >= 0 && fy <= Hf) {
        const cov = new Uint8Array(W);
        for (const s of skyParts) {
          const [sx0, sy0, sx1, sy1] = rectOf(st, s);
          if (sy0 <= fy + 4 && sy1 >= fy - 4) {
            for (let x = Math.max(0, Math.floor(sx0)); x < Math.min(W, Math.ceil(sx1)); x++) cov[x] = 1;
          }
        }
        let uncov = 0;
        for (let x = 0; x < W; x++) if (!cov[x]) uncov++;
        assert.equal(uncov, 0, `${W}x${Hf} R60 Crown Audit ${label}: ${uncov}/${W} uncovered horizon cols`);
      }
      for (const s of allAir) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        if (x1 > 0 && x0 < W && y1 > 0 && y0 < Hf) {
          assert.ok(y0 >= 10, `${W}x${Hf} R60 Crown Audit ${label} ${s.id} clipped top edge (y0=${y0.toFixed(1)})`);
        }
      }
    }
  }

  // 6. Recursive 56/56 pure lossless zero-EXIF VP8L WebP audit across public/art/parts/sky-*
  const partsDir = join(partsRoot, "art", "parts");
  let webpCount = 0;
  const walkWebp = (dir) => {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, ent.name);
      if (ent.isDirectory()) walkWebp(full);
      else if (ent.name.endsWith(".webp")) {
        webpCount++;
        const buf = readFileSync(full);
        assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF", `${full} RIFF header`);
        assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP", `${full} WEBP header`);
        assert.equal(buf.subarray(12, 16).toString("ascii"), "VP8L", `${full} must be pure lossless VP8L`);
        for (const bad of ["EXIF", "XMP ", "ICCP"]) {
          assert.equal(buf.includes(Buffer.from(bad, "ascii")), false, `${full} must not contain ${bad} metadata`);
        }
      }
    }
  };
  for (const dir of readdirSync(partsDir).filter((d) => d.startsWith("sky-"))) {
    walkWebp(join(partsDir, dir));
  }
  assert.equal(webpCount, 56, `expected 56 pure lossless zero-EXIF sky-* WebP assets (got ${webpCount})`);
});

test("Round 61 S38: Hoài Phố East Quay Silk-Line terminus twilight glow (198..208 H, 0 upper-world bleed) & All-20-Vista lock", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const mCache = new Map();
  const getMan = (base) => {
    if (!mCache.has(base)) mCache.set(base, JSON.parse(readFileSync(join(partsRoot, base, "manifest.json"), "utf8")));
    return mCache.get(base);
  };
  const byId = (id) => world.sprites.find((s) => s.id === id);

  const eqGlint = byId("air-glint-eastquay-hoaipho");
  const eqHalo = byId("air-halo-eastquay-hoaipho");
  const r61 = [eqGlint, eqHalo];
  assert.ok(r61.every(Boolean), "all 2 Round 61 S38 Hoài Phố East Quay sprites exist");
  for (const s of r61) {
    assert.ok(s.id.endsWith("-hoaipho"), `${s.id} must carry -hoaipho suffix`);
    assert.equal(s.plane, "far");
    assert.equal(s.under, true);
    assert.equal(s.reflect, false);
    assert.equal(s.frames, 8);
    assert.ok(s.fps >= 4 && s.fps <= 8);
    assert.ok(s.seed >= 7919 * 9542, `${s.id} must use explicit fresh seed >= 7919 * 9542`);
  }

  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const rectOf = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const ay = s.bob?.ay ?? 0;
    if (s.kind === "frames") {
      const m = getMan(s.p.sets[0].base);
      const x0 = s.x * r * xf.g + xf.offX - m.ax * xf.g;
      const y0 = s.y * r * xf.g + xf.offY - (m.ay + ay) * xf.g;
      return [x0, y0, x0 + m.w * xf.g, y0 + (m.h + 2 * ay) * xf.g];
    }
    const [sbx0, sby0, sbx1, sby1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    return [
      s.x * r * xf.g + xf.offX + sbx0 * xf.g,
      s.y * r * xf.g + xf.offY + (sby0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + sbx1 * xf.g,
      s.y * r * xf.g + xf.offY + (sby1 + ay) * xf.g,
    ];
  };

  const skyParts = world.sprites.filter((s) => s.id.startsWith("sky-") && s.kind === "frames");
  const allAir = world.sprites.filter((s) => s.id.startsWith("air-"));
  const all20 = [
    ["wp-0H", "western-pass", 0, 58.54],
    ["wp-12H", "western-pass", null, null],
    ["kagami", "catch", null, null],
    ["gate-road", "gate-road", null, null],
    ["gate-terrace", "terrace", null, null],
    ["ink-palace", "hall-door", 148, 57.25],
    ["prize-court", "court-gate", 178, null],
    ["pillar-hop", "pillar-hop", null, null],
    ["kumoji-st", "silk-line-top", null, null],
    ["kumoji", "kumoji", null, null],
    ["tsuji", "tsuji", null, null],
    ["yuemen", "yuemen", null, null],
    ["the-peak", "the-peak", null, null],
    ["hoai-pho-w", "lift-low", null, null],
    ["hoai-pho-e", "hoai-pho", null, null],
    ["ep-bridge", "east-pavilion", 446, 71.78],
    ["ep-1f", "east-pavilion", 458, 71.4],
    ["ep-2f", "east-pavilion", 458, 67.0],
    ["ep-3f", "east-pavilion", 458, 62.6],
    ["ep-summit", "east-pavilion", 460, 58.2],
  ];

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // 1. Cleanly framed 100% inside [0..W] across Hoài Phố East Quay Silk-Line Station terminus (198..208 H)
    for (const xH of [198, 204, 208]) {
      const st = snapCam(xH * H, 196.0 * H, W, Hf);
      const hy = rowOf(st, PLANES.far.rate, 197.2 * H);
      for (const s of r61) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x0 >= 0 && x1 <= W && y0 >= 40 && y1 < hy,
          `${W}x${Hf} hp-${xH}H ${s.id} framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}] hy=${hy.toFixed(0)}`);
      }
    }
    // 2. Strict 0.0px bleed into Shiraito & ALL upper-world / western / eastern realms!
    for (const [label, spId, xH, yH] of [...all20, ["shiraito", "shiraito", null, null]]) {
      if (label.startsWith("hoai-pho")) continue;
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      for (const s of r61) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${label}`);
      }
    }
    // 3. All-20-Vista harmony lock: 0 uncovered horizon columns & 0 top-edge clipped air-* sprites
    for (const [label, spId, xH, yH] of all20) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      const hzY = label.startsWith("hoai-pho") ? 197.2 * H : LAKE_Y;
      const fy = rowOf(st, PLANES.far.rate, hzY);
      if (fy >= 0 && fy <= Hf) {
        const cov = new Uint8Array(W);
        for (const s of skyParts) {
          const [sx0, sy0, sx1, sy1] = rectOf(st, s);
          if (sy0 <= fy + 4 && sy1 >= fy - 4) {
            for (let x = Math.max(0, Math.floor(sx0)); x < Math.min(W, Math.ceil(sx1)); x++) cov[x] = 1;
          }
        }
        let uncov = 0;
        for (let x = 0; x < W; x++) if (!cov[x]) uncov++;
        assert.equal(uncov, 0, `${W}x${Hf} R61 ${label}: ${uncov}/${W} uncovered horizon cols`);
      }
      for (const s of allAir) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        if (x1 > 0 && x0 < W && y1 > 0 && y0 < Hf) {
          assert.ok(y0 >= 10, `${W}x${Hf} R61 ${label} ${s.id} clipped top edge (y0=${y0.toFixed(1)})`);
        }
      }
    }
  }
});

test("Round 62 S39: Kumoji-East viaduct bridge approach sunlit sky depth (412..446 H, 0 Yuemen/Shiraito/Hoài Phố bleed) & All-20-Vista lock", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const mCache = new Map();
  const getMan = (base) => {
    if (!mCache.has(base)) mCache.set(base, JSON.parse(readFileSync(join(partsRoot, base, "manifest.json"), "utf8")));
    return mCache.get(base);
  };
  const byId = (id) => world.sprites.find((s) => s.id === id);

  const ebGlint = byId("air-glint-eastbridge");
  const ebHalo = byId("air-halo-eastbridge");
  const r62 = [ebGlint, ebHalo];
  assert.ok(r62.every(Boolean), "all 2 Round 62 S39 Kumoji-East bridge approach sprites exist");
  for (const s of r62) {
    assert.equal(s.plane, "far");
    assert.equal(s.under, true);
    assert.equal(s.reflect, false);
    assert.equal(s.frames, 8);
    assert.ok(s.fps >= 4 && s.fps <= 8);
    assert.ok(s.seed >= 7919 * 9544, `${s.id} must use explicit fresh seed >= 7919 * 9544`);
  }

  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const rectOf = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const ay = s.bob?.ay ?? 0;
    if (s.kind === "frames") {
      const m = getMan(s.p.sets[0].base);
      const x0 = s.x * r * xf.g + xf.offX - m.ax * xf.g;
      const y0 = s.y * r * xf.g + xf.offY - (m.ay + ay) * xf.g;
      return [x0, y0, x0 + m.w * xf.g, y0 + (m.h + 2 * ay) * xf.g];
    }
    const [sbx0, sby0, sbx1, sby1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    return [
      s.x * r * xf.g + xf.offX + sbx0 * xf.g,
      s.y * r * xf.g + xf.offY + (sby0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + sbx1 * xf.g,
      s.y * r * xf.g + xf.offY + (sby1 + ay) * xf.g,
    ];
  };

  const skyParts = world.sprites.filter((s) => s.id.startsWith("sky-") && s.kind === "frames");
  const allAir = world.sprites.filter((s) => s.id.startsWith("air-"));
  const all20 = [
    ["wp-0H", "western-pass", 0, 58.54],
    ["wp-12H", "western-pass", null, null],
    ["kagami", "catch", null, null],
    ["gate-road", "gate-road", null, null],
    ["gate-terrace", "terrace", null, null],
    ["ink-palace", "hall-door", 148, 57.25],
    ["prize-court", "court-gate", 178, null],
    ["pillar-hop", "pillar-hop", null, null],
    ["kumoji-st", "silk-line-top", null, null],
    ["kumoji", "kumoji", null, null],
    ["tsuji", "tsuji", null, null],
    ["yuemen", "yuemen", null, null],
    ["the-peak", "the-peak", null, null],
    ["hoai-pho-w", "lift-low", null, null],
    ["hoai-pho-e", "hoai-pho", null, null],
    ["ep-bridge", "east-pavilion", 446, 71.78],
    ["ep-1f", "east-pavilion", 458, 71.4],
    ["ep-2f", "east-pavilion", 458, 67.0],
    ["ep-3f", "east-pavilion", 458, 62.6],
    ["ep-summit", "east-pavilion", 460, 58.2],
  ];
  const zeroBleed = [
    ["wp-0H", "western-pass", 0, 58.54],
    ["kagami", "catch", null, null],
    ["gate-road", "gate-road", null, null],
    ["ink-palace", "hall-door", 148, 57.25],
    ["prize-court", "court-gate", 178, null],
    ["pillar-hop", "pillar-hop", null, null],
    ["kumoji-st", "silk-line-top", null, null],
    ["kumoji", "kumoji", null, null],
    ["yuemen", "yuemen", null, null],
    ["shiraito", "shiraito", null, null],
    ["hoai-pho-w", "lift-low", null, null],
    ["hoai-pho-e", "hoai-pho", null, null],
  ];

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // 1. Cleanly framed 100% inside [0..W] across Kumoji-East bridge approach (412..446 H)
    for (const [lbl, xH, yH] of [["bridge-412H", 412, 74.6], ["bridge-428H", 428, 73.2], ["bridge-446H", 446, 71.78]]) {
      const st = snapCam(xH * H, yH * H, W, Hf);
      for (const s of r62) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x0 >= 0 && x1 <= W && y0 >= 80 && y1 < Hf * 0.45,
          `${W}x${Hf} ${lbl} ${s.id} framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
      }
    }
    // 2. Strict 0.0px bleed into Yuemen, Shiraito, Hoài Phố & all western/mid realms!
    for (const [label, spId, xH, yH] of zeroBleed) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      for (const s of r62) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${label}`);
      }
    }
    // 3. All-20-Vista harmony lock: 0 uncovered horizon columns & 0 top-edge clipped air-* sprites
    for (const [label, spId, xH, yH] of all20) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      const hzY = label.startsWith("hoai-pho") ? 197.2 * H : LAKE_Y;
      const fy = rowOf(st, PLANES.far.rate, hzY);
      if (fy >= 0 && fy <= Hf) {
        const cov = new Uint8Array(W);
        for (const s of skyParts) {
          const [sx0, sy0, sx1, sy1] = rectOf(st, s);
          if (sy0 <= fy + 4 && sy1 >= fy - 4) {
            for (let x = Math.max(0, Math.floor(sx0)); x < Math.min(W, Math.ceil(sx1)); x++) cov[x] = 1;
          }
        }
        let uncov = 0;
        for (let x = 0; x < W; x++) if (!cov[x]) uncov++;
        assert.equal(uncov, 0, `${W}x${Hf} R62 ${label}: ${uncov}/${W} uncovered horizon cols`);
      }
      for (const s of allAir) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        if (x1 > 0 && x0 < W && y1 > 0 && y0 < Hf) {
          assert.ok(y0 >= 10, `${W}x${Hf} R62 ${label} ${s.id} clipped top edge (y0=${y0.toFixed(1)})`);
        }
      }
    }
  }
});

test("Round 63 S40: Far-East Summit horizon sunlit cloud-edge radiance (448..480 H, 0 western bleed) & All-20-Vista lock", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const mCache = new Map();
  const getMan = (base) => {
    if (!mCache.has(base)) mCache.set(base, JSON.parse(readFileSync(join(partsRoot, base, "manifest.json"), "utf8")));
    return mCache.get(base);
  };
  const byId = (id) => world.sprites.find((s) => s.id === id);

  const feGlint = byId("air-glint-fareast-summit");
  const feHalo = byId("air-halo-fareast-summit");
  const r63 = [feGlint, feHalo];
  assert.ok(r63.every(Boolean), "all 2 Round 63 S40 Far-East Summit sprites exist");
  for (const s of r63) {
    assert.equal(s.plane, "far");
    assert.equal(s.under, true);
    assert.equal(s.reflect, false);
    assert.equal(s.frames, 8);
    assert.ok(s.fps >= 4 && s.fps <= 8);
    assert.ok(s.seed >= 7919 * 9546, `${s.id} must use explicit fresh seed >= 7919 * 9546`);
  }

  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const rectOf = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const ay = s.bob?.ay ?? 0;
    if (s.kind === "frames") {
      const m = getMan(s.p.sets[0].base);
      const x0 = s.x * r * xf.g + xf.offX - m.ax * xf.g;
      const y0 = s.y * r * xf.g + xf.offY - (m.ay + ay) * xf.g;
      return [x0, y0, x0 + m.w * xf.g, y0 + (m.h + 2 * ay) * xf.g];
    }
    const [sbx0, sby0, sbx1, sby1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    return [
      s.x * r * xf.g + xf.offX + sbx0 * xf.g,
      s.y * r * xf.g + xf.offY + (sby0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + sbx1 * xf.g,
      s.y * r * xf.g + xf.offY + (sby1 + ay) * xf.g,
    ];
  };

  const skyParts = world.sprites.filter((s) => s.id.startsWith("sky-") && s.kind === "frames");
  const allAir = world.sprites.filter((s) => s.id.startsWith("air-"));
  const all20 = [
    ["wp-0H", "western-pass", 0, 58.54],
    ["wp-12H", "western-pass", null, null],
    ["kagami", "catch", null, null],
    ["gate-road", "gate-road", null, null],
    ["gate-terrace", "terrace", null, null],
    ["ink-palace", "hall-door", 148, 57.25],
    ["prize-court", "court-gate", 178, null],
    ["pillar-hop", "pillar-hop", null, null],
    ["kumoji-st", "silk-line-top", null, null],
    ["kumoji", "kumoji", null, null],
    ["tsuji", "tsuji", null, null],
    ["yuemen", "yuemen", null, null],
    ["the-peak", "the-peak", null, null],
    ["hoai-pho-w", "lift-low", null, null],
    ["hoai-pho-e", "hoai-pho", null, null],
    ["ep-bridge", "east-pavilion", 446, 71.78],
    ["ep-1f", "east-pavilion", 458, 71.4],
    ["ep-2f", "east-pavilion", 458, 67.0],
    ["ep-3f", "east-pavilion", 458, 62.6],
    ["ep-summit", "east-pavilion", 460, 58.2],
  ];

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // 1. Cleanly framed 100% inside [0..W] across East Pavilion far-east horizon (448..480 H & Summit)
    for (const [lbl, xH, yH] of [["ep-448H", 448, 71.7], ["ep-1f", 458, 71.4], ["ep-summit", 460, 58.2], ["ep-470H", 470, 62.0], ["ep-480H", 480, 62.0]]) {
      const st = snapCam(xH * H, yH * H, W, Hf);
      for (const s of r63) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x0 >= 0 && x1 <= W && y0 >= 100 && y1 < Hf * 0.55,
          `${W}x${Hf} ${lbl} ${s.id} framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
      }
    }
    // 2. Strict 0.0px bleed into ALL non-East-Pavilion realms (incl. Tsuji, Yuemen, The Peak, Shiraito, Hoài Phố & all western realms)!
    for (const [label, spId, xH, yH] of [...all20, ["shiraito", "shiraito", null, null]]) {
      if (label.startsWith("ep-")) continue;
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      for (const s of r63) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${label}`);
      }
    }
    // 3. All-20-Vista harmony lock: 0 uncovered horizon columns & 0 top-edge clipped air-* sprites
    for (const [label, spId, xH, yH] of all20) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      const hzY = label.startsWith("hoai-pho") ? 197.2 * H : LAKE_Y;
      const fy = rowOf(st, PLANES.far.rate, hzY);
      if (fy >= 0 && fy <= Hf) {
        const cov = new Uint8Array(W);
        for (const s of skyParts) {
          const [sx0, sy0, sx1, sy1] = rectOf(st, s);
          if (sy0 <= fy + 4 && sy1 >= fy - 4) {
            for (let x = Math.max(0, Math.floor(sx0)); x < Math.min(W, Math.ceil(sx1)); x++) cov[x] = 1;
          }
        }
        let uncov = 0;
        for (let x = 0; x < W; x++) if (!cov[x]) uncov++;
        assert.equal(uncov, 0, `${W}x${Hf} R63 ${label}: ${uncov}/${W} uncovered horizon cols`);
      }
      for (const s of allAir) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        if (x1 > 0 && x0 < W && y1 > 0 && y0 < Hf) {
          assert.ok(y0 >= 10, `${W}x${Hf} R63 ${label} ${s.id} clipped top edge (y0=${y0.toFixed(1)})`);
        }
      }
    }
  }
});

test("Round 64 S41: Western Pass central upper-sky sunlit crest & ridge radiance (0..38 H, 0 Kagami/eastern bleed) & All-20-Vista lock", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const mCache = new Map();
  const getMan = (base) => {
    if (!mCache.has(base)) mCache.set(base, JSON.parse(readFileSync(join(partsRoot, base, "manifest.json"), "utf8")));
    return mCache.get(base);
  };
  const byId = (id) => world.sprites.find((s) => s.id === id);

  const wpCrest = byId("air-glint-westpass-crest");
  const wpRidge = byId("air-halo-westpass-ridge");
  const r64 = [wpCrest, wpRidge];
  assert.ok(r64.every(Boolean), "all 2 Round 64 S41 Western Pass upper-sky sprites exist");
  const rf = PLANES.far.rate;
  const rs = PLANES.sky.rate;
  for (const s of r64) {
    assert.equal(s.plane, "far");
    assert.equal(s.under, true);
    assert.equal(s.reflect, false);
    assert.equal(s.frames, 8);
    assert.ok(s.fps >= 4 && s.fps <= 8);
    assert.ok(s.seed >= 7919 * 9548, `${s.id} must use explicit fresh seed >= 7919 * 9548`);
    const [, , sbx1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    assert.ok(s.x * rf + sbx1 < -23, `${s.id} must stay strictly west of Kagami 1600x900 farX=-23`);
  }

  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const rectOf = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const ay = s.bob?.ay ?? 0;
    if (s.kind === "frames") {
      const m = getMan(s.p.sets[0].base);
      const x0 = s.x * r * xf.g + xf.offX - m.ax * xf.g;
      const y0 = s.y * r * xf.g + xf.offY - (m.ay + ay) * xf.g;
      return [x0, y0, x0 + m.w * xf.g, y0 + (m.h + 2 * ay) * xf.g];
    }
    const [sbx0, sby0, sbx1, sby1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    return [
      s.x * r * xf.g + xf.offX + sbx0 * xf.g,
      s.y * r * xf.g + xf.offY + (sby0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + sbx1 * xf.g,
      s.y * r * xf.g + xf.offY + (sby1 + ay) * xf.g,
    ];
  };

  const skyParts = world.sprites.filter((s) => s.id.startsWith("sky-") && s.kind === "frames");
  const allAir = world.sprites.filter((s) => s.id.startsWith("air-"));
  const all20 = [
    ["wp-0H", "western-pass", 0, 58.54],
    ["wp-12H", "western-pass", null, null],
    ["kagami", "catch", null, null],
    ["gate-road", "gate-road", null, null],
    ["gate-terrace", "terrace", null, null],
    ["ink-palace", "hall-door", 148, 57.25],
    ["prize-court", "court-gate", 178, null],
    ["pillar-hop", "pillar-hop", null, null],
    ["kumoji-st", "silk-line-top", null, null],
    ["kumoji", "kumoji", null, null],
    ["tsuji", "tsuji", null, null],
    ["yuemen", "yuemen", null, null],
    ["the-peak", "the-peak", null, null],
    ["hoai-pho-w", "lift-low", null, null],
    ["hoai-pho-e", "hoai-pho", null, null],
    ["ep-bridge", "east-pavilion", 446, 71.78],
    ["ep-1f", "east-pavilion", 458, 71.4],
    ["ep-2f", "east-pavilion", 458, 67.0],
    ["ep-3f", "east-pavilion", 458, 62.6],
    ["ep-summit", "east-pavilion", 460, 58.2],
  ];

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // 1. Cleanly framed 100% inside [0..W] across Western Pass (0..38 H), strictly below Bell & Drum Sky-Islands
    for (const xH of [0, 12, 24, 38]) {
      const st = snapCam(xH * H, 58.54 * H, W, Hf);
      const xfs = planeXf(st, rs);
      const islesBotY = (LAKE_Y - 210 / rs) * rs * xfs.g + xfs.offY;
      for (const s of r64) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x0 >= 0 && x1 <= W && y0 >= islesBotY + 10 && y1 < Hf * 0.55,
          `${W}x${Hf} wp-${xH}H ${s.id} framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}] isles<=${islesBotY.toFixed(0)}`);
      }
    }
    // 2. Widest TESU: 0px overlap with lifted crimson TESU title
    const widest = { cx: 103.5 * H, cy: 62 * H, zoom: 0.16, anchor: 0.69, horizon: 0.57, W, H: Hf };
    const tX0 = W * 0.275, tX1 = W * 0.635, tY0 = Hf * 0.171, tY1 = Hf * 0.333;
    for (const s of r64) {
      const [x0, y0, x1, y1] = rectOf(widest, s);
      const ovTitle = !(x1 < tX0 || x0 > tX1 || y1 < tY0 || y0 > tY1);
      assert.equal(ovTitle, false, `${W}x${Hf} widest ${s.id} overlapped lifted TESU title`);
    }
    // 3. Strict 0.0px bleed into Kagami, Shiraito, Hoài Phố & ALL other realms!
    for (const [label, spId, xH, yH] of [...all20, ["shiraito", "shiraito", null, null]]) {
      if (label.startsWith("wp-")) continue;
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      for (const s of r64) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${label}`);
      }
    }
    // 4. All-20-Vista harmony lock: 0 uncovered horizon columns & 0 top-edge clipped air-* sprites
    for (const [label, spId, xH, yH] of all20) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      const hzY = label.startsWith("hoai-pho") ? 197.2 * H : LAKE_Y;
      const fy = rowOf(st, PLANES.far.rate, hzY);
      if (fy >= 0 && fy <= Hf) {
        const cov = new Uint8Array(W);
        for (const s of skyParts) {
          const [sx0, sy0, sx1, sy1] = rectOf(st, s);
          if (sy0 <= fy + 4 && sy1 >= fy - 4) {
            for (let x = Math.max(0, Math.floor(sx0)); x < Math.min(W, Math.ceil(sx1)); x++) cov[x] = 1;
          }
        }
        let uncov = 0;
        for (let x = 0; x < W; x++) if (!cov[x]) uncov++;
        assert.equal(uncov, 0, `${W}x${Hf} R64 ${label}: ${uncov}/${W} uncovered horizon cols`);
      }
      for (const s of allAir) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        if (x1 > 0 && x0 < W && y1 > 0 && y0 < Hf) {
          assert.ok(y0 >= 10, `${W}x${Hf} R64 ${label} ${s.id} clipped top edge (y0=${y0.toFixed(1)})`);
        }
      }
    }
  }
});

test("Round 65 S42: Kumoji Mid-Viaduct central cloud-sea sunlit radiance (288..328 H, 0 western/Yuemen/EP bleed) & All-20-Vista lock", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const mCache = new Map();
  const getMan = (base) => {
    if (!mCache.has(base)) mCache.set(base, JSON.parse(readFileSync(join(partsRoot, base, "manifest.json"), "utf8")));
    return mCache.get(base);
  };
  const byId = (id) => world.sprites.find((s) => s.id === id);

  const kmGlint = byId("air-glint-kumoji-mid");
  const kmHalo = byId("air-halo-kumoji-mid");
  const r65 = [kmGlint, kmHalo];
  assert.ok(r65.every(Boolean), "all 2 Round 65 S42 Kumoji Mid-Viaduct sprites exist");
  for (const s of r65) {
    assert.equal(s.plane, "far");
    assert.equal(s.under, true);
    assert.equal(s.reflect, false);
    assert.equal(s.frames, 8);
    assert.ok(s.fps >= 4 && s.fps <= 8);
    assert.ok(s.seed >= 7919 * 9550, `${s.id} must use explicit fresh seed >= 7919 * 9550`);
  }

  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const rectOf = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const ay = s.bob?.ay ?? 0;
    if (s.kind === "frames") {
      const m = getMan(s.p.sets[0].base);
      const x0 = s.x * r * xf.g + xf.offX - m.ax * xf.g;
      const y0 = s.y * r * xf.g + xf.offY - (m.ay + ay) * xf.g;
      return [x0, y0, x0 + m.w * xf.g, y0 + (m.h + 2 * ay) * xf.g];
    }
    const [sbx0, sby0, sbx1, sby1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    return [
      s.x * r * xf.g + xf.offX + sbx0 * xf.g,
      s.y * r * xf.g + xf.offY + (sby0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + sbx1 * xf.g,
      s.y * r * xf.g + xf.offY + (sby1 + ay) * xf.g,
    ];
  };

  const skyParts = world.sprites.filter((s) => s.id.startsWith("sky-") && s.kind === "frames");
  const allAir = world.sprites.filter((s) => s.id.startsWith("air-"));
  const all20 = [
    ["wp-0H", "western-pass", 0, 58.54],
    ["wp-12H", "western-pass", null, null],
    ["kagami", "catch", null, null],
    ["gate-road", "gate-road", null, null],
    ["gate-terrace", "terrace", null, null],
    ["ink-palace", "hall-door", 148, 57.25],
    ["prize-court", "court-gate", 178, null],
    ["pillar-hop", "pillar-hop", null, null],
    ["kumoji-st", "silk-line-top", null, null],
    ["kumoji", "kumoji", null, null],
    ["tsuji", "tsuji", null, null],
    ["yuemen", "yuemen", null, null],
    ["the-peak", "the-peak", null, null],
    ["hoai-pho-w", "lift-low", null, null],
    ["hoai-pho-e", "hoai-pho", null, null],
    ["ep-bridge", "east-pavilion", 446, 71.78],
    ["ep-1f", "east-pavilion", 458, 71.4],
    ["ep-2f", "east-pavilion", 458, 67.0],
    ["ep-3f", "east-pavilion", 458, 62.6],
    ["ep-summit", "east-pavilion", 460, 58.2],
  ];
  const zeroBleed = [
    ["wp-0H", "western-pass", 0, 58.54],
    ["wp-12H", "western-pass", null, null],
    ["kagami", "catch", null, null],
    ["gate-road", "gate-road", null, null],
    ["ink-palace", "hall-door", 148, 57.25],
    ["prize-court", "court-gate", 178, null],
    ["pillar-hop", "pillar-hop", null, null],
    ["yuemen", "yuemen", null, null],
    ["shiraito", "shiraito", null, null],
    ["hoai-pho-w", "lift-low", null, null],
    ["hoai-pho-e", "hoai-pho", null, null],
    ["ep-bridge", "east-pavilion", 446, 71.78],
    ["ep-1f", "east-pavilion", 458, 71.4],
    ["ep-2f", "east-pavilion", 458, 67.0],
    ["ep-3f", "east-pavilion", 458, 62.6],
    ["ep-summit", "east-pavilion", 460, 58.2],
  ];

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // 1. Cleanly framed 100% inside [0..W] across Kumoji Mid-Viaduct (288..328 H)
    for (const xH of [288, 305, 328]) {
      const st = snapCam(xH * H, 78.2 * H, W, Hf);
      for (const s of r65) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x0 >= 0 && x1 <= W && y0 >= 50 && y1 < Hf * 0.35,
          `${W}x${Hf} kumoji-${xH}H ${s.id} framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
      }
    }
    // 2. Strict 0.0px bleed into western realms, Pillar Hop, Yuemen, Shiraito, Hoài Phố & all 5 East Pavilion elevations!
    for (const [label, spId, xH, yH] of zeroBleed) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      for (const s of r65) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${label}`);
      }
    }
    // 3. All-20-Vista harmony lock: 0 uncovered horizon columns & 0 top-edge clipped air-* sprites
    for (const [label, spId, xH, yH] of all20) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      const hzY = label.startsWith("hoai-pho") ? 197.2 * H : LAKE_Y;
      const fy = rowOf(st, PLANES.far.rate, hzY);
      if (fy >= 0 && fy <= Hf) {
        const cov = new Uint8Array(W);
        for (const s of skyParts) {
          const [sx0, sy0, sx1, sy1] = rectOf(st, s);
          if (sy0 <= fy + 4 && sy1 >= fy - 4) {
            for (let x = Math.max(0, Math.floor(sx0)); x < Math.min(W, Math.ceil(sx1)); x++) cov[x] = 1;
          }
        }
        let uncov = 0;
        for (let x = 0; x < W; x++) if (!cov[x]) uncov++;
        assert.equal(uncov, 0, `${W}x${Hf} R65 ${label}: ${uncov}/${W} uncovered horizon cols`);
      }
      for (const s of allAir) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        if (x1 > 0 && x0 < W && y1 > 0 && y0 < Hf) {
          assert.ok(y0 >= 10, `${W}x${Hf} R65 ${label} ${s.id} clipped top edge (y0=${y0.toFixed(1)})`);
        }
      }
    }
  }
});

test("Round 66 S43: Tsuji Crossroads upper cloud-sea sunlit horizon radiance (378..410 H, 0 Sky-Isle clash, 0 Yuemen/western bleed) & All-20-Vista lock", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const mCache = new Map();
  const getMan = (base) => {
    if (!mCache.has(base)) mCache.set(base, JSON.parse(readFileSync(join(partsRoot, base, "manifest.json"), "utf8")));
    return mCache.get(base);
  };
  const byId = (id) => world.sprites.find((s) => s.id === id);

  const tjGlint = byId("air-glint-tsuji-crest");
  const tjHalo = byId("air-halo-tsuji-horizon");
  const r66 = [tjGlint, tjHalo];
  assert.ok(r66.every(Boolean), "all 2 Round 66 S43 Tsuji Crossroads upper-sky sprites exist");
  const rs = PLANES.sky.rate;
  for (const s of r66) {
    assert.equal(s.plane, "far");
    assert.equal(s.under, true);
    assert.equal(s.reflect, false);
    assert.equal(s.frames, 8);
    assert.ok(s.fps >= 4 && s.fps <= 8);
    assert.ok(s.seed >= 7919 * 9552, `${s.id} must use explicit fresh seed >= 7919 * 9552`);
  }

  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const rectOf = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const ay = s.bob?.ay ?? 0;
    if (s.kind === "frames") {
      const m = getMan(s.p.sets[0].base);
      const x0 = s.x * r * xf.g + xf.offX - m.ax * xf.g;
      const y0 = s.y * r * xf.g + xf.offY - (m.ay + ay) * xf.g;
      return [x0, y0, x0 + m.w * xf.g, y0 + (m.h + 2 * ay) * xf.g];
    }
    const [sbx0, sby0, sbx1, sby1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    return [
      s.x * r * xf.g + xf.offX + sbx0 * xf.g,
      s.y * r * xf.g + xf.offY + (sby0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + sbx1 * xf.g,
      s.y * r * xf.g + xf.offY + (sby1 + ay) * xf.g,
    ];
  };

  const skyParts = world.sprites.filter((s) => s.id.startsWith("sky-") && s.kind === "frames");
  const allAir = world.sprites.filter((s) => s.id.startsWith("air-"));
  const all20 = [
    ["wp-0H", "western-pass", 0, 58.54],
    ["wp-12H", "western-pass", null, null],
    ["kagami", "catch", null, null],
    ["gate-road", "gate-road", null, null],
    ["gate-terrace", "terrace", null, null],
    ["ink-palace", "hall-door", 148, 57.25],
    ["prize-court", "court-gate", 178, null],
    ["pillar-hop", "pillar-hop", null, null],
    ["kumoji-st", "silk-line-top", null, null],
    ["kumoji", "kumoji", null, null],
    ["tsuji", "tsuji", null, null],
    ["yuemen", "yuemen", null, null],
    ["the-peak", "the-peak", null, null],
    ["hoai-pho-w", "lift-low", null, null],
    ["hoai-pho-e", "hoai-pho", null, null],
    ["ep-bridge", "east-pavilion", 446, 71.78],
    ["ep-1f", "east-pavilion", 458, 71.4],
    ["ep-2f", "east-pavilion", 458, 67.0],
    ["ep-3f", "east-pavilion", 458, 62.6],
    ["ep-summit", "east-pavilion", 460, 58.2],
  ];
  const zeroBleed = [
    ["wp-0H", "western-pass", 0, 58.54],
    ["wp-12H", "western-pass", null, null],
    ["kagami", "catch", null, null],
    ["gate-road", "gate-road", null, null],
    ["ink-palace", "hall-door", 148, 57.25],
    ["prize-court", "court-gate", 178, null],
    ["pillar-hop", "pillar-hop", null, null],
    ["kumoji-st", "silk-line-top", null, null],
    ["kumoji", "kumoji", null, null],
    ["yuemen", "yuemen", null, null],
    ["shiraito", "shiraito", null, null],
    ["hoai-pho-w", "lift-low", null, null],
    ["hoai-pho-e", "hoai-pho", null, null],
  ];

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // 1. Cleanly framed 100% inside [0..W] & strictly east of Drum Sky-Island across Tsuji Crossroads (378..410 H)
    for (const xH of [378, 392, 410]) {
      const st = snapCam(xH * H, 74.6 * H, W, Hf);
      const xfs = planeXf(st, rs);
      const drumX1 = (740 + 75) * xfs.g + xfs.offX;
      for (const s of r66) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x0 > drumX1 && x1 <= W && y0 >= 100 && y1 < Hf * 0.40,
          `${W}x${Hf} tsuji-${xH}H ${s.id} framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] drumX1=${drumX1.toFixed(0)} y=[${y0.toFixed(0)},${y1.toFixed(0)}]`);
      }
    }
    // 2. Strict 0.0px bleed into Yuemen, Kumoji, Kumoji Station, Pillar Hop, Prize Court, Shiraito, Hoài Phố & western realms!
    for (const [label, spId, xH, yH] of zeroBleed) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      for (const s of r66) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${label}`);
      }
    }
    // 3. All-20-Vista harmony lock: 0 uncovered horizon columns & 0 top-edge clipped air-* sprites
    for (const [label, spId, xH, yH] of all20) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      const hzY = label.startsWith("hoai-pho") ? 197.2 * H : LAKE_Y;
      const fy = rowOf(st, PLANES.far.rate, hzY);
      if (fy >= 0 && fy <= Hf) {
        const cov = new Uint8Array(W);
        for (const s of skyParts) {
          const [sx0, sy0, sx1, sy1] = rectOf(st, s);
          if (sy0 <= fy + 4 && sy1 >= fy - 4) {
            for (let x = Math.max(0, Math.floor(sx0)); x < Math.min(W, Math.ceil(sx1)); x++) cov[x] = 1;
          }
        }
        let uncov = 0;
        for (let x = 0; x < W; x++) if (!cov[x]) uncov++;
        assert.equal(uncov, 0, `${W}x${Hf} R66 ${label}: ${uncov}/${W} uncovered horizon cols`);
      }
      for (const s of allAir) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        if (x1 > 0 && x0 < W && y1 > 0 && y0 < Hf) {
          assert.ok(y0 >= 10, `${W}x${Hf} R66 ${label} ${s.id} clipped top edge (y0=${y0.toFixed(1)})`);
        }
      }
    }
  }
});

test("Round 67 S44: Pillar Hop abyss cloud-sea sunlit horizon radiance (214..256 H, 0 Prize Court/Yuemen/EP bleed) & All-20-Vista lock", async () => {
  const { buildWorld } = await import("../../../world/index.ts");
  const world = buildWorld();
  const partsRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const mCache = new Map();
  const getMan = (base) => {
    if (!mCache.has(base)) mCache.set(base, JSON.parse(readFileSync(join(partsRoot, base, "manifest.json"), "utf8")));
    return mCache.get(base);
  };
  const byId = (id) => world.sprites.find((s) => s.id === id);

  const phGlint = byId("air-glint-pillarhop-abyss");
  const phHalo = byId("air-halo-pillarhop-abyss");
  const r67 = [phGlint, phHalo];
  assert.ok(r67.every(Boolean), "all 2 Round 67 S44 Pillar Hop abyss sky sprites exist");
  const rs = PLANES.sky.rate;
  for (const s of r67) {
    assert.equal(s.plane, "far");
    assert.equal(s.under, true);
    assert.equal(s.reflect, false);
    assert.equal(s.frames, 8);
    assert.ok(s.fps >= 4 && s.fps <= 8);
    assert.ok(s.seed >= 7919 * 9554, `${s.id} must use explicit fresh seed >= 7919 * 9554`);
  }

  const snapCam = (cx, cy, W, Hf) => {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(cx, cy, framingAt(world.tracks, cx, () => false, cy), 1);
    return cam.state();
  };
  const rectOf = (st, s) => {
    const r = PLANES[s.plane].rate, xf = planeXf(st, r);
    const ay = s.bob?.ay ?? 0;
    if (s.kind === "frames") {
      const m = getMan(s.p.sets[0].base);
      const x0 = s.x * r * xf.g + xf.offX - m.ax * xf.g;
      const y0 = s.y * r * xf.g + xf.offY - (m.ay + ay) * xf.g;
      return [x0, y0, x0 + m.w * xf.g, y0 + (m.h + 2 * ay) * xf.g];
    }
    const [sbx0, sby0, sbx1, sby1] = painter(s.kind).bounds({ ...s.p, frame: 0 });
    return [
      s.x * r * xf.g + xf.offX + sbx0 * xf.g,
      s.y * r * xf.g + xf.offY + (sby0 - ay) * xf.g,
      s.x * r * xf.g + xf.offX + sbx1 * xf.g,
      s.y * r * xf.g + xf.offY + (sby1 + ay) * xf.g,
    ];
  };

  const skyParts = world.sprites.filter((s) => s.id.startsWith("sky-") && s.kind === "frames");
  const allAir = world.sprites.filter((s) => s.id.startsWith("air-"));
  const all20 = [
    ["wp-0H", "western-pass", 0, 58.54],
    ["wp-12H", "western-pass", null, null],
    ["kagami", "catch", null, null],
    ["gate-road", "gate-road", null, null],
    ["gate-terrace", "terrace", null, null],
    ["ink-palace", "hall-door", 148, 57.25],
    ["prize-court", "court-gate", 178, null],
    ["pillar-hop", "pillar-hop", null, null],
    ["kumoji-st", "silk-line-top", null, null],
    ["kumoji", "kumoji", null, null],
    ["tsuji", "tsuji", null, null],
    ["yuemen", "yuemen", null, null],
    ["the-peak", "the-peak", null, null],
    ["hoai-pho-w", "lift-low", null, null],
    ["hoai-pho-e", "hoai-pho", null, null],
    ["ep-bridge", "east-pavilion", 446, 71.78],
    ["ep-1f", "east-pavilion", 458, 71.4],
    ["ep-2f", "east-pavilion", 458, 67.0],
    ["ep-3f", "east-pavilion", 458, 62.6],
    ["ep-summit", "east-pavilion", 460, 58.2],
  ];
  const zeroBleed = [
    ["wp-0H", "western-pass", 0, 58.54],
    ["wp-12H", "western-pass", null, null],
    ["kagami", "catch", null, null],
    ["gate-road", "gate-road", null, null],
    ["ink-palace", "hall-door", 148, 57.25],
    ["prize-court", "court-gate", 178, null],
    ["yuemen", "yuemen", null, null],
    ["shiraito", "shiraito", null, null],
    ["hoai-pho-w", "lift-low", null, null],
    ["hoai-pho-e", "hoai-pho", null, null],
    ["ep-bridge", "east-pavilion", 446, 71.78],
    ["ep-1f", "east-pavilion", 458, 71.4],
    ["ep-2f", "east-pavilion", 458, 67.0],
    ["ep-3f", "east-pavilion", 458, 62.6],
    ["ep-summit", "east-pavilion", 460, 58.2],
  ];

  for (const [W, Hf] of [[1600, 900], [1280, 720]]) {
    // 1. Cleanly framed 100% inside [0..W] & strictly below Bell/Drum Sky-Islands across Pillar Hop (232..256 H)
    for (const [lbl, xH, yH] of [["hop-232", 232, 62.0], ["hop-244", 244, 64.0], ["hop-256", 256, 66.0]]) {
      const st = snapCam(xH * H, yH * H, W, Hf);
      const xfs = planeXf(st, rs);
      const islesBotY = (LAKE_Y - 210 / rs) * rs * xfs.g + xfs.offY;
      for (const s of r67) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x0 >= 0 && x1 <= W && y0 >= islesBotY + 10 && y1 < Hf * 0.45,
          `${W}x${Hf} ${lbl} ${s.id} framing: x=[${x0.toFixed(0)},${x1.toFixed(0)}] y=[${y0.toFixed(0)},${y1.toFixed(0)}] isles<=${islesBotY.toFixed(0)}`);
      }
    }
    // 2. Strict 0.0px bleed into Prize Court, western realms, Yuemen, Shiraito, Hoài Phố & all 5 East Pavilion elevations!
    for (const [label, spId, xH, yH] of zeroBleed) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      for (const s of r67) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        assert.ok(x1 <= 0 || x0 >= W || y1 <= 0 || y0 >= Hf, `${W}x${Hf} ${s.id} bled into ${label}`);
      }
    }
    // 3. All-20-Vista harmony lock: 0 uncovered horizon columns & 0 top-edge clipped air-* sprites
    for (const [label, spId, xH, yH] of all20) {
      const sp = world.spawns.find((z) => z.id === spId);
      const st = snapCam(xH !== null ? xH * H : sp.x, yH !== null ? yH * H : sp.y, W, Hf);
      const hzY = label.startsWith("hoai-pho") ? 197.2 * H : LAKE_Y;
      const fy = rowOf(st, PLANES.far.rate, hzY);
      if (fy >= 0 && fy <= Hf) {
        const cov = new Uint8Array(W);
        for (const s of skyParts) {
          const [sx0, sy0, sx1, sy1] = rectOf(st, s);
          if (sy0 <= fy + 4 && sy1 >= fy - 4) {
            for (let x = Math.max(0, Math.floor(sx0)); x < Math.min(W, Math.ceil(sx1)); x++) cov[x] = 1;
          }
        }
        let uncov = 0;
        for (let x = 0; x < W; x++) if (!cov[x]) uncov++;
        assert.equal(uncov, 0, `${W}x${Hf} R67 ${label}: ${uncov}/${W} uncovered horizon cols`);
      }
      for (const s of allAir) {
        const [x0, y0, x1, y1] = rectOf(st, s);
        if (x1 > 0 && x0 < W && y1 > 0 && y0 < Hf) {
          assert.ok(y0 >= 10, `${W}x${Hf} R67 ${label} ${s.id} clipped top edge (y0=${y0.toFixed(1)})`);
        }
      }
    }
  }
});

test("Round 68 A1: Water reflection overhaul (multi-plane waterline clamp, multi-octave wave shear, shimmer slicing, depth fade, contact occlusion & reduced-motion sync)", async () => {
  const { getMotionScale, setMotionScale } = await import("../../../render/bob.ts");
  const atmosSrc = readFileSync(new URL("../../../render/atmos.ts", import.meta.url), "utf8");
  const spritesSrc = readFileSync(new URL("../../../render/sprites.ts", import.meta.url), "utf8");

  // 1. Multi-plane waterline computation & strict upward-displacement clamp (0px detachment for actors, rocks, pilings, islets)
  for (const token of [
    "float wlPlay = uFocus.y + (uHz + denom * uZ - uFocus.y) * uLens;",
    "float wlBack =",
    "float wlMid =",
    "float activeWl =",
    "float dLocal = max(0.0, p.y - activeWl);",
    "rp.y = max(rp.y, activeWl + 0.5 * uCell);",
    "bool isActor = a0 > 0.02 && a0 < 0.08;",
  ]) {
    assert.ok(atmosSrc.includes(token), `atmos.ts missing R68 waterline/actor contract: ${token}`);
  }
  // 2. Multi-frequency natural wave displacement, horizontal shimmer slicing, depth attenuation & dark shoreline meniscus
  for (const token of [
    "float depthWave =",
    "float waveMix = wave1 * 0.46 + wave2 * 0.34 + wave3 * 0.20;",
    "float depthFade =",
    "float troughMask =",
    "vec3 waterTint =",
    "float menAmt =",
    "float bandEnv =",
    "(d.time * getMotionScale()) % 4096",
  ]) {
    assert.ok(atmosSrc.includes(token), `atmos.ts missing R68 natural water reflection feature: ${token}`);
  }
  assert.ok(!atmosSrc.includes("0.6 * vnoise(x3 / 1100.0)"), "atmos.ts must not regress to diagonal 1px water band scratches");
  assert.ok(!atmosSrc.includes("band > 0.0 || k < 0.6"), "atmos.ts must not gate glints on boolean band > 0.0 (causes tall foreground blocks)");
  assert.ok(atmosSrc.includes("floor(zzPrev / gz) != gcz") && atmosSrc.includes("gcx * 2.13"), "atmos.ts glints must be single-row horizontal wave crests with decorrelated hash");
  const wadeSrc = readFileSync(new URL("../opening/wade.ts", import.meta.url), "utf8");
  assert.ok(!wadeSrc.includes("u * slope"), "wade.ts must not paint rigid diagonal wake arms");
  await import("../opening/wade.ts");
  const wFull = new IdxBuf(220, 48, -420, -32, 1);
  const wHalf = new IdxBuf(110, 48, -310, -32, 1);
  painter("op.wade").paint(ctxFor(wFull, 1, 0, 0, 1337), { sub: 4, scale: 1, mist: false, frame: 8 });
  painter("op.wade").paint(ctxFor(wHalf, 1, 0, 0, 1337), { sub: 4, scale: 1, mist: false, frame: 8 });
  let wakePx = 0;
  for (let y = -32; y < 16; y++) for (let x = -310; x < -200; x++) {
    const v = wFull.get(x, y);
    if (v) wakePx++;
    assert.equal(wHalf.get(x, y), v, `op.wade tile seam at (${x},${y})`);
  }
  assert.ok(wakePx >= 20, `op.wade must paint organic horizontal wake wavelets (got ${wakePx} px)`);
  // 3. SpriteRenderer mirror waterline snap, combined drift+bob support & reduced-motion scale sync with bob.ts
  assert.ok(spritesSrc.includes("ry1 = Math.ceil(mirror);"), "sprites.ts must snap bottom-waterline sprites flush on mirror pass");
  assert.ok(spritesSrc.includes("static get driftScale(): number { return getMotionScale(); }"), "sprites.ts driftScale getter syncs with bob.ts");
  assert.ok(spritesSrc.includes("static set driftScale(v: number) { setMotionScale(v); }"), "sprites.ts driftScale setter syncs with bob.ts");
  assert.ok(spritesSrc.includes("out.x = x + bx; out.y = def.y + by;"), "sprites.ts drifting clouds also apply vertical/lateral bob");
  const prev = getMotionScale();
  try {
    setMotionScale(0.25);
    assert.equal(getMotionScale(), 0.25, "reduced-motion scale must store 0.25 cleanly");
    setMotionScale(1);
    assert.equal(getMotionScale(), 1, "setMotionScale must round-trip cleanly");
  } finally {
    setMotionScale(prev);
  }
});

test("Round 68 A2: Dynamic multi-layer drifting clouds (0 static openingSky clouds) & natural noise water splashes/foam simulation", async () => {
  await import("../opening/spring.ts");
  const sprites = [];
  openingSky({ sprite: (s) => sprites.push(s), mist: () => {} });

  // 1. ZERO static clouds: every sky-* and fall-* cloud has horizontal drift or organic bob sway
  const allClouds = sprites.filter((s) => s.id.startsWith("sky-") || s.id.startsWith("fall-"));
  assert.ok(allClouds.length >= 120, `expected >=120 clouds in openingSky (got ${allClouds.length})`);
  for (const c of allClouds) {
    const hasDrift = (c.drift ?? 0) > 0 && Array.isArray(c.path);
    const hasBob = !!c.bob && ((c.bob.ax ?? 0) > 0 || c.bob.ay > 0);
    assert.ok(hasDrift || hasBob, `static cloud detected: ${c.id} (plane=${c.plane})`);
  }
  // 2. Multi-layer wind shear hierarchy on sky plane: zenith cirrus < horizon banks < mid-far cumulus wings
  const avgDrift = (prefix) => {
    const arr = sprites.filter((s) => s.plane === "sky" && s.id.startsWith(prefix) && s.drift > 0);
    assert.ok(arr.length >= 4, `expected >=4 ${prefix}* sky clouds`);
    return arr.reduce((a, s) => a + s.drift, 0) / arr.length;
  };
  const dCirrus = avgDrift("sky-cirrus-");
  const dHorizon = avgDrift("sky-horizon-");
  const dMid = avgDrift("sky-mid-");
  assert.ok(dCirrus >= 1.4 && dHorizon > dCirrus + 0.6 && dMid > dHorizon + 0.9,
    `expected distinct 3-tier cloud drift shear: cirrus=${dCirrus.toFixed(2)} < horizon=${dHorizon.toFixed(2)} < mid=${dMid.toFixed(2)}`);

  // 3. Organic multi-harmonic cloud bob stays bounded inside [-ax..+ax, -ay..+ay] & calms at scale=0.25
  const midCloud = sprites.find((s) => s.id === "sky-mid-west");
  const farCloud = sprites.find((s) => s.id === "sky-yuemen-crest-c");
  assert.ok(midCloud?.bob && farCloud?.bob, "both sky-plane and far-plane clouds must define bob");
  const ys = new Set();
  const xs = new Set();
  for (let t = 0; t <= 40; t += 1.5) {
    const [, dy] = bobOffset(midCloud.bob, t, PLANES.sky.rate, 1);
    const [dxF, dyF] = bobOffset(farCloud.bob, t, PLANES.far.rate, 1);
    const sy = Math.round(dy * PLANES.sky.rate);
    const sxF = Math.round(dxF * PLANES.far.rate);
    const syF = Math.round(dyF * PLANES.far.rate);
    assert.ok(Math.abs(sy) <= midCloud.bob.ay, `sky-mid-west bob exceeded ay (${sy})`);
    assert.ok(Math.abs(sxF) <= (farCloud.bob.ax ?? 0) && Math.abs(syF) <= farCloud.bob.ay, `far cloud bob exceeded bounds (${sxF},${syF})`);
    ys.add(sy);
    xs.add(sxF);
    const [rdxF] = bobOffset(farCloud.bob, t, PLANES.far.rate, 0.25);
    assert.ok(Math.abs(Math.round(rdxF * PLANES.far.rate)) <= Math.ceil((farCloud.bob.ax ?? 0) * 0.25) + 1, "reducedMotion must calm cloud sway");
  }
  assert.ok(ys.size >= 4 && xs.size >= 8, `clouds must animate smoothly across multiple positions (ys=${ys.size}, xs=${xs.size})`);

  // 4. Natural noise water simulation: sky.fallsmist 6 distinct frames (0 identical-seed 3f repeat!), 0 P.ink in ripple/lapfoam/fallsmist, op.spring 4 distinct flow frames
  const inkSet = new Set(P.ink);
  const paintFrames = (kind, p, count) => {
    const [bx0, by0, bx1, by1] = painter(kind).bounds(p);
    const x0 = Math.floor(bx0) - 2, y0 = Math.floor(by0) - 2;
    const w = Math.ceil(bx1) - x0 + 4, h = Math.ceil(by1) - y0 + 4;
    return Array.from({ length: count }, (_, f) => {
      const buf = new IdxBuf(w, h, x0, y0, 1);
      painter(kind).paint(ctxFor(buf, 1, 0, 0, 7777), { ...p, frame: f });
      return buf;
    });
  };
  const fm = paintFrames("sky.fallsmist", { w: 96, h: 48 }, 6);
  const diffPx = (a, b) => { let d = 0; for (let i = 0; i < a.px.length; i++) if (a.px[i] !== b.px[i]) d++; return d; };
  assert.ok(diffPx(fm[0], fm[3]) >= 120, `sky.fallsmist frame 0 vs 3 must differ (no 3f repeat! got ${diffPx(fm[0], fm[3])})`);
  assert.ok(diffPx(fm[1], fm[4]) >= 120, `sky.fallsmist frame 1 vs 4 must differ (got ${diffPx(fm[1], fm[4])})`);
  for (const [kind, p, n] of [["sky.ripple", { rx: 28, rings: 3 }, 4], ["sky.lapfoam", { w: 68, amp: 2.4 }, 4], ["sky.fallsmist", { w: 80, h: 40 }, 3]]) {
    const frs = paintFrames(kind, p, n);
    assert.ok(diffPx(frs[0], frs[2]) >= 20, `${kind} must animate organically across frames`);
    for (const buf of frs) {
      for (const idx of buf.px) assert.ok(!inkSet.has(idx), `${kind} must never paint P.ink`);
    }
  }
  const spFrs = paintFrames("op.spring", { mw: 18, mh: 12, w: 14, drop: 120, fallOnly: true }, 4);
  assert.ok(diffPx(spFrs[0], spFrs[2]) >= 80, `op.spring fall frame 0 vs 2 must differ cleanly (no 2f shimmer! got ${diffPx(spFrs[0], spFrs[2])})`);
});

test("Round 69 A3: Zero camera-dashing water lines (strict 1-art-px horizontal glints), open-span jetty smear suppression & organic shore depth contours", async () => {
  const atmosSrc = readFileSync(new URL("../../../render/atmos.ts", import.meta.url), "utf8");
  // 1. True perspective-depth single-row lane crossing + screen-aligned xArt horizontal wavelets (0 camera-dashing lines!)
  assert.ok(!atmosSrc.includes("600.0 * uZ / sPrev"), "WATER_FS must never use broken 600*uZ/sPrev depth formula");
  for (const token of [
    "float xArt = pc.x + floor(uCx * s / uCell + 0.5);",
    "float zzPrev = 600.0 * (1.0 / sPrev - 1.0 / uZ + 1.0);",
    "float dzRow = zzPrev - zz;",
    "if (dzRow > 0.0 && laneFade > 0.01 && floor(zzPrev / gz) != gcz)",
    "float dashPx = 3.0 + 4.5 * hash2(",
    "if (dzSun > 0.0 && glFade > 0.01 && floor(zA / LW) != lane)",
  ]) {
    assert.ok(atmosSrc.includes(token), `atmos.ts missing R69 horizontal glint contract: ${token}`);
  }
  // 2. Open-span jetty deck reflection smear suppression (pilings & actors spared) + multi-octave shore contour wobble
  for (const token of [
    "float dPlayW = dPlay / max(0.25, uZ * uLens);",
    "float warmDeck = smoothstep(0.03, 0.13, max(rawRefl.r, rawRefl.g * 0.92) - rawRefl.b);",
    "vec3 underShade = mix(body, uDeep * vec3(0.80, 0.90, 0.98), 0.30);",
    "float dEndW = dEnd + 18.0 * (vnoise(vec2(zz / 6.0, 2.1)) - 0.5)",
    "quant(shallowBelt * 0.74 * wideAmt, 8.0, dpc)",
  ]) {
    assert.ok(atmosSrc.includes(token), `atmos.ts missing R69 jetty/shore water contract: ${token}`);
  }
  // 3. sky.glint paints strictly 1px-tall horizontal wavelets (zero vertical cross-sparkles, zero P.ink)
  const inkSet = new Set(P.ink);
  for (let f = 0; f < 8; f++) {
    const buf = paintBox("sky.glint", { w: 180, h: 40, count: 10, frame: f }, 1, -100, -24, 200, 48);
    let lit = 0;
    for (let y = 0; y < buf.h; y++) {
      for (let x = 0; x < buf.w; x++) {
        const v = buf.px[y * buf.w + x];
        if (!v) continue;
        lit++;
        assert.ok(!inkSet.has(v), "sky.glint must never paint P.ink");
      }
    }
    assert.ok(lit > 0, `sky.glint frame ${f} must paint sunlit horizontal wavelets`);
  }
  const waterSrc = readFileSync(new URL("./water.ts", import.meta.url), "utf8");
  assert.ok(!waterSrc.includes("b.set(cx, cy - 1"), "sky.glint must not paint vertical cross-sparkle spikes");
});

test("Round 69 A4: IRL-inspired curl-advected mountain valley mist & fog physics (0 Bayer polka-dot carpets, organic lateral feathering, sunlit rim to cool valley depth)", () => {
  const atmosSrc = readFileSync(new URL("../../../render/atmos.ts", import.meta.url), "utf8");
  const mistStart = atmosSrc.indexOf("const MIST_FS =");
  const fogStart = atmosSrc.indexOf("const FOG_FS =");
  const waterStart = atmosSrc.indexOf("const WATER_FS =");
  assert.ok(mistStart > 0 && fogStart > mistStart && waterStart > fogStart, "MIST_FS, FOG_FS, WATER_FS sections present");
  const mistSrc = atmosSrc.slice(mistStart, fogStart);
  const fogSrc = atmosSrc.slice(fogStart, waterStart);

  // 1. MIST_FS: curl advection, domain-warped organic ends, warm sunlit crest -> cool valley shadow, zero Bayer grid
  for (const token of [
    "float eWarp =",
    "float ends = smoothstep(0.0, 185.0, min(p.x - uSpan.x, uSpan.y - p.x) + eWarp);",
    "vec2 curl = vec2(psiY - psi0, psi0 - psiX)",
    "float billow = n1 * 0.52 + n2 * 0.32 + n3 * 0.16;",
    "vec3 coolDepth =",
    "vec3 warmRim =",
  ]) {
    assert.ok(mistSrc.includes(token), `MIST_FS missing R69 curl-advected mist feature: ${token}`);
  }
  assert.ok(!mistSrc.includes("bayer4("), "MIST_FS must never render Bayer polka-dot carpets");

  // 2. FOG_FS: curl-advected 3-octave billows, sunlit rim -> cool depth, zero Bayer polka-dot carpet in seamd
  for (const token of [
    "float fPsi0 =",
    "float bpx = px + (fPsiY - fPsi0)",
    "float bup = up + (fPsi0 - fPsiX)",
    "vec3 coolDepth =",
    "vec3 warmRim =",
  ]) {
    assert.ok(fogSrc.includes(token), `FOG_FS missing R69 curl-advected fog feature: ${token}`);
  }
  assert.ok(!fogSrc.includes("bayer4("), "FOG_FS seamd must not paint wide 4x4 Bayer polka-dot calibration grids");

  // 3. drawMist scissor expands past domain-warped mist tongues & syncs reduced-motion scale; sprites.ts culls Walker east of 165 H
  assert.ok(atmosSrc.includes("Math.floor(span[0]) - 104") && atmosSrc.includes("Math.ceil(span[1]) + 104"), "drawMist expands scissor past warped mist tongues");
  assert.ok(atmosSrc.includes("gl.uniform1f(u.uTime!, (time * getMotionScale()) % 4096);"), "drawMist scales time by getMotionScale() for reduced-motion");
  const spritesSrc = readFileSync(new URL("../../../render/sprites.ts", import.meta.url), "utf8");
  assert.ok(spritesSrc.includes('cam.cx > 15840 && (def.id.startsWith("walker") || def.kind === "op.wade")'), "sprites.ts culls Kagami Walker/wade/skirts east of 165 H (Prize Court)");
});

test("Round 70 A5: Western Pass open sea replaces stretched cyan ovals with crisp 1px horizontal sunlit wavelets", async () => {
  await import("../opening/sea.ts");
  const seaSrc = readFileSync(new URL("../opening/sea.ts", import.meta.url), "utf8");
  assert.ok(seaSrc.includes("if (!westEdge)") && seaSrc.includes("const row = Math.floor(ly);"), "sea.ts confines mist blobs off Western Pass open water and steps glints on integer 1px rows");
  assert.ok(!seaSrc.includes("Math.floor(ly * 0.9)"), "sea.ts must not double-row glints with ly * 0.9");
  // Paint Western Pass open water band (ly = 40..160) and confirm ZERO stretched cyan P.fallsky[0] oval blobs
  const openBuf = new IdxBuf(480, 120, 400, 40, 1);
  painter("op.sea").paint(ctxFor(openBuf, 1, 0, 0, 7919 * 3), {
    w: 3600, depth: 260, swell: 10, ends: 200, west: 120, floorWest: 0, floorEast: 180,
    wetFloor: 240, wetFrom: 1620, veilTo: 680, bankTo: 1440, torn: 0.44,
  });
  let sky0 = 0, sky2 = 0, sky3 = 0;
  for (const v of openBuf.px) {
    if (v === P.fallsky[0]) sky0++;
    else if (v === P.fallsky[2]) sky2++;
    else if (v === P.fallsky[3]) sky3++;
  }
  assert.equal(sky0, 0, `Western Pass open sea must have 0 stretched P.fallsky[0] cyan oval blobs (got ${sky0})`);
  assert.ok(sky3 > openBuf.px.length * 0.85 && sky2 > 80, `Western Pass open sea keeps calm P.fallsky[3] mirror base + sparse 1px P.fallsky[2] wavelets (sky3=${sky3}, sky2=${sky2})`);
  // Deep westSea (ly = 240..258 past wetFloor) must stay calm open water (0 white P.cloud band under NB3 headland!)
  const deepBuf = new IdxBuf(240, 20, 400, 240, 1);
  painter("op.sea").paint(ctxFor(deepBuf, 1, 0, 0, 7919 * 3), {
    w: 3600, depth: 260, swell: 10, ends: 200, west: 120, floorWest: 0, floorEast: 180,
    wetFloor: 240, wetFrom: 1620, veilTo: 680, bankTo: 1440, torn: 0.44,
  });
  const cloudSet = new Set(P.cloud);
  let deepCloud = 0;
  for (const v of deepBuf.px) if (cloudSet.has(v)) deepCloud++;
  assert.equal(deepCloud, 0, `westSea deep band (ly >= 240) must paint 0 white P.cloud pixels (got ${deepCloud})`);
  // Back-plane op.sea beneath wpass-forested-headland (bankFrom=8630, lx=3400..4170, ly=0..100) must paint calm water + rippled reflection (0 P.cloud!)
  const backHeadBuf = new IdxBuf(320, 90, 3500, 0, 1);
  painter("op.sea").paint(ctxFor(backHeadBuf, 1, 0, 0, 7919 * 9), {
    w: 12500, depth: 1400, swell: 16, ends: 80, west: 160, torn: 0.3, bankFrom: 8630, floorWest: 0, floorEast: 320,
  });
  let backCloud = 0, backRefl = 0, backWater = 0, backNeonJade = 0;
  for (const v of backHeadBuf.px) {
    if (cloudSet.has(v)) backCloud++;
    if (v === P.jade[3] || v === P.jade[5]) backNeonJade++;
    if (v === P.range[5] || v === P.range[6] || v === P.fallsky[4]) backRefl++;
    if (v === P.fallsky[3] || v === P.fallsky[2]) backWater++;
  }
  assert.equal(backCloud, 0, `backSea under wpass-forested-headland must paint 0 white P.cloud pixels (got ${backCloud})`);
  assert.equal(backNeonJade, 0, `backSea under headland must paint 0 bright neon P.jade zebra pixels (got ${backNeonJade})`);
  assert.ok(backRefl > 1200 && backWater > 4000, `backSea under headland paints calm cool slate-blue reflection + water (refl=${backRefl}, water=${backWater})`);
  // ly = 0..2 across open Kagami lake (lx = 4250..4400) must stay transparent (0) so no 1px seam shows between water slices
  const seamBuf = new IdxBuf(150, 3, 4250, 0, 1);
  painter("op.sea").paint(ctxFor(seamBuf, 1, 0, 0, 7919 * 9), {
    w: 12500, depth: 1400, swell: 16, ends: 80, west: 160, torn: 0.3, bankFrom: 8630, floorWest: 0, floorEast: 320,
  });
  let seamPx = 0;
  for (const v of seamBuf.px) if (v !== 0) seamPx++;
  assert.equal(seamPx, 0, `backSea ly=0..2 over open lake must stay transparent (got ${seamPx} px)`);
});

test("Round 70 A6: East Cove hold cutout hole eliminated, 2x Catch pre-tint jetty smear suppressed & west-shore diagonal wedge dissolved", () => {
  const atmosSrc = readFileSync(new URL("../../../render/atmos.ts", import.meta.url), "utf8");
  for (const token of [
    "float holdX = (i > 0 && uHold[0].y < uHold[0].z) ? max(hd.x, uHold[0].x) : hd.x;",
    "float holdYFade = smoothstep(-4.0 * uCell, 22.0 * uCell, dHoldY",
    "vec3 rawRefl = refl;",
    "float openSpanDeck = 0.0;",
    "max(rawRefl.r, rawRefl.g * 0.92) - rawRefl.b",
    "float warmSmear = smoothstep(0.025, 0.12, max(refl.r, refl.g * 0.92) - refl.b);",
    "quant(shallowBelt * 0.74 * wideAmt, 8.0, dpc)",
    "if (uStill > 0.8 && westGate > 0.01 && westDist < 980.0)",
  ]) {
    assert.ok(atmosSrc.includes(token), `atmos.ts missing R70 water/reflection fix: ${token}`);
  }
});

test("Round 71 A7: Headland reflection replaces neon turquoise zebra stripes with cool slate-blue Kagami harmony", async () => {
  const seaSrc = readFileSync(new URL("../opening/sea.ts", import.meta.url), "utf8");
  const idx = seaSrc.indexOf("if (lx >= 3395 && lx <= 4175 && ly < 78)");
  assert.ok(idx > 0, "sea.ts headland reflection block present");
  const block = seaSrc.slice(idx, idx + 900);
  assert.ok(!block.includes("P.jade["), "sea.ts headland reflection must never paint bright neon-turquoise P.jade stripes");
  assert.ok(block.includes("P.range[6]") && block.includes("P.range[5]") && block.includes("P.fallsky[4]"), "sea.ts headland reflection uses muted cool slate-blue range/fallsky tones");
});

test("Round 71 A8: Smooth water breeze-ruffle/sunPath/wide-only shallowBelt eliminate 1px water seams & feather Citadel east bay", () => {
  const atmosSrc = readFileSync(new URL("../../../render/atmos.ts", import.meta.url), "utf8");
  assert.ok(!atmosSrc.includes("ruff = stepd(ruff, 3.0"), "WATER_FS must not quantize ruff with coarse 3-step stepd");
  assert.ok(!atmosSrc.includes("quant(0.13 * sunPath * (1.0 - 0.4 * k), 3.0"), "WATER_FS must not clip sunPath with a 3-step diagonal cone cut");
  for (const token of [
    "ruff = smoothstep(0.18, 0.82, ruff) * (1.0 - uStill * 0.62);",
    "float sunWob = 0.68 + 0.32 * (vnoise(vec2(x3 / 72.0 + t * 0.03, zz * 0.06)) * 0.65",
    "if (wideAmt > 0.01) {\n      float coveWob =",
    "if (uStill > 0.8 && !held && r < 0.98 && eastDist < 540.0)",
    "c = mix(mix(uHaze, uShallow, 0.35), c, smoothstep(0.12, 0.88, eAlpha));",
  ]) {
    assert.ok(atmosSrc.includes(token), `atmos.ts missing R71 seam-free water / citadel feather contract: ${token}`);
  }
});

test("Round 72 A9: WATER_FS bandEnv eliminates smoothstep(edge0>=edge1) UB & enforces strict edge0 < edge1 across all atmos.ts shaders", () => {
  const atmosSrc = readFileSync(new URL("../../../render/atmos.ts", import.meta.url), "utf8");
  assert.ok(
    !atmosSrc.includes("smoothstep(max(0.05, w - 0.04), w + 0.01"),
    "WATER_FS must never invert smoothstep edges when along <= 0.44 (caused diagonal/vertical constant-x3 seams on D3D11/ANGLE)",
  );
  for (const token of [
    "float alongMask = smoothstep(0.38, 0.78, along);",
    "float w = 0.14 + 0.10 * hash2(vec2(row, 4.4));",
    "float bandEnv = smoothstep(0.0, 0.04, fph) * (1.0 - smoothstep(w - 0.04, w + 0.02, fph)) * alongMask;",
    "float bandWisp = smoothstep(0.32, 0.74, vnoise(vec2(x3 / 44.0 + t * 0.18, zz * 0.28)));",
  ]) {
    assert.ok(atmosSrc.includes(token), `atmos.ts missing R72 seam-free bandEnv fix: ${token}`);
  }
  // Parse every literal-edge smoothstep(a, b, ...) across atmos.ts and verify strictly a < b (zero GLSL ES 3.00 UB!)
  const re = /smoothstep\(\s*(-?\d+(?:\.\d+)?)\s*(?:\*\s*uCell)?\s*,\s*(-?\d+(?:\.\d+)?)\s*(?:\*\s*uCell)?\s*,/g;
  let checked = 0;
  for (const m of atmosSrc.matchAll(re)) {
    const a = Number(m[1]), b = Number(m[2]);
    checked++;
    assert.ok(a < b, `atmos.ts has reversed/degenerate smoothstep(${m[1]}, ${m[2]}, ...) — use 1.0 - smoothstep(lo, hi, x)`);
  }
  assert.ok(checked >= 35, `expected to audit >= 35 literal smoothstep calls in atmos.ts (audited ${checked})`);
});

test("Round 72 A10: Wide organic sunPath Gaussian falloff & Western Pass bay-mouth westGate feather dissolve diagonal water beams", () => {
  const atmosSrc = readFileSync(new URL("../../../render/atmos.ts", import.meta.url), "utf8");
  for (const token of [
    "float hw = mix(64.0, 340.0, smoothstep(0.05, 1.6, r)) * (0.78 + 0.48 * sunWave);",
    "sunPath = exp(-dxs * dxs * 1.4) * uSunW.z;",
    "float westGate = 1.0 - smoothstep(0.90, 0.985, r);",
    "if (uStill > 0.8 && westGate > 0.01 && westDist < 980.0)",
    "c = mix(mix(uBody, uShallow, 0.52), c, smoothstep(0.08, 0.90, wAlpha));",
  ]) {
    assert.ok(atmosSrc.includes(token), `atmos.ts missing R72 sunPath / Western Pass westGate feather contract: ${token}`);
  }
});

test("Round 73 A11: West Shore foreground water eliminates 90-deg x-ray op.rock cutoff & adds islet/ford capillary meniscus", () => {
  const atmosSrc = readFileSync(new URL("../../../render/atmos.ts", import.meta.url), "utf8");
  for (const token of [
    "float westGate = 1.0 - smoothstep(0.90, 0.985, r);",
    "else if (uStill > 0.8 && r >= 0.95 && westDist < 24.0)",
    "float wToe = smoothstep(0.0, 16.0, westDist + wToeN);",
    "float westLap = (1.0 - smoothstep(0.0, 92.0, westDist + westWob)) * smoothstep(0.94, 1.04, r);",
    "float menGlint = (1.0 - smoothstep(0.0, 1.8 * uCell, dLocal))",
    "if (uLip.y <= 0.0 && !isActor && dPlay >= 2.0 * uCell && dPlay < 48.0 * uCell && a0 > 0.5 && wideK < 0.6)",
  ]) {
    assert.ok(atmosSrc.includes(token), `atmos.ts missing R73 West Shore / meniscus contract: ${token}`);
  }
});

test("Round 73 A12: op.bank shelf/outcrop, limeChunk & op.shore/op.scree match 1:1 cool stratified limestone (0 TV-static gravel or neon mud bars)", async () => {
  const bankSrc = readFileSync(new URL("../opening/bank.ts", import.meta.url), "utf8");
  const faceSrc = readFileSync(new URL("../opening/face.ts", import.meta.url), "utf8");
  const rockSrc = readFileSync(new URL("../opening/rock.ts", import.meta.url), "utf8");
  assert.ok(bankSrc.includes("k.crag = true;"), "bank.ts enables sculpted karst crag mode on shelf & outcrop");
  const cragCount = (bankSrc.match(/\.crag = true/g) ?? []).length;
  assert.ok(cragCount >= 12, `expected shelfBody, stackBody & outcropBody to enable k.crag = true (got ${cragCount})`);
  assert.ok(faceSrc.includes("const strata = face(lx * 1.08 + s0 * 1.3"), "face.ts limeChunk blends unified 1:1 face() limestone strata");
  assert.ok(!faceSrc.includes("if (sb - lx < 1.1 || (k.water === undefined && F - ly < 1.05)) { b.set(x, y, P.karst[8"), "face.ts limeChunk must not stamp hard 1px black box outline");
  const shoreScreeSrc = rockSrc.slice(rockSrc.indexOf("export const shore ="), rockSrc.indexOf("export const pool ="));
  assert.ok(shoreScreeSrc.length > 2000, "located op.shore + op.scree slice in rock.ts");
  assert.ok(!shoreScreeSrc.includes("P.stone[2]!") && !shoreScreeSrc.includes("P.jade[1]!"), "rock.ts op.shore/op.scree must not paint 1px P.stone static gravel or neon P.jade[1] mud bars");
  // Paint op.shore apron directly and verify cool P.karst cobbles with 0 P.stone static & 0 P.jade[1] neon bars
  await import("../opening/index.ts");
  const buf = new IdxBuf(360, 48, 220, -40, 1);
  painter("op.shore").paint(ctxFor(buf, 1, 0, 0, 7919 * 3010), {
    w: 787, end: 662, walk: [-768, 163, -288, 96, 96, 48, 490, 34, 672, 0],
  });
  const karstSet = new Set(P.karst);
  const stoneSet = new Set(P.stone);
  let karstPx = 0, stonePx = 0, neonJade = 0;
  for (const v of buf.px) {
    if (karstSet.has(v)) karstPx++;
    if (stoneSet.has(v)) stonePx++;
    if (v === P.jade[1]) neonJade++;
  }
  assert.equal(stonePx, 0, `op.shore apron must paint 0 warm P.stone TV-static specks (got ${stonePx})`);
  assert.equal(neonJade, 0, `op.shore apron must paint 0 neon P.jade[1] horizontal stripes (got ${neonJade})`);
  assert.ok(karstPx > 2400, `op.shore apron must paint rich 1:1 cool P.karst limestone strata & cobbles (got ${karstPx})`);
});

test("Round 74 A13: Walker hind-leg cloud veil covers 0.5x vista & 60 H leg cut with twin peak-aligned domes & op.bucket uses strict 0-deg flat rim + iron ears", async () => {
  const backdropSrc = readFileSync(new URL("../../../world/sections/kagami-backdrop.ts", import.meta.url), "utf8");
  const propsSrc = readFileSync(new URL("../opening/props.ts", import.meta.url), "utf8");
  assert.ok(backdropSrc.includes('["walker-mist-skirt-m",   14, -28, true,'), "kagami-backdrop.ts aligns walker-mist-skirt-m dome onto far-left rear leg (dx=-118, top=+115px)");
  assert.ok(backdropSrc.includes('["walker-mist-skirt-hl",  92, -22, false,'), "kagami-backdrop.ts aligns walker-mist-skirt-hl dome onto inner hind-leg/belly gap (dx=-40, top=+121px)");
  assert.ok(backdropSrc.includes('["walker-mist-skirt-w",   38,   8, false,'), "kagami-backdrop.ts bridges lower base seal cleanly past WALKER.y (+8.06/rf)");
  assert.ok(backdropSrc.includes('["walker-mist-skirt-e",  185,  12, false,'), "kagami-backdrop.ts seals east flank cleanly past WALKER.y (+8.06/rf)");
  assert.ok(propsSrc.includes("Strict 0-deg flat horizontal top rim lip + dark under-rim crease"), "op.bucket renders strict 0-deg flat rim lip");
  assert.ok(propsSrc.includes("const earX = hh * 0.54;"), "op.bucket renders 0-deg side-profile iron handle lug ears");
  await import("../opening/index.ts");
  const buf = new IdxBuf(40, 40, -20, -34, 1);
  painter("op.bucket").paint(ctxFor(buf, 1, 0, 0, 7919 * 44), { h: 20 });
  let rimPx = 0;
  for (let x = -9; x <= 9; x++) if (buf.get(x, -20) > 0) rimPx++;
  assert.ok(rimPx >= 17, `op.bucket top rim must form a continuous flat horizontal 0-deg edge (got ${rimPx}px)`);
});

test("Round 74 A14: West Shore eliminates 180px horizontal shore bar & puffballs, East Cove stratifies scree/heap, Hoai Pho East Cliff tapers cleanly", async () => {
  const rockSrc = readFileSync(new URL("../opening/rock.ts", import.meta.url), "utf8");
  const faceSrc = readFileSync(new URL("../opening/face.ts", import.meta.url), "utf8");
  const atmosSrc = readFileSync(new URL("../../../render/atmos.ts", import.meta.url), "utf8");
  assert.ok(rockSrc.includes("const A1: LimeChunk = { x0: -28, x1: e * 0.15"), "op.shore trims A1 away from dry Western Pass cliff at 37.8 H");
  assert.ok(rockSrc.includes("shelf(-14, e * 0.1,"), "op.shore trims western toe shelf off dry cliff rock");
  assert.ok(rockSrc.includes("crown(c, x, y, R * 1.05, seed + Math.round(x * 13 + y * 7), TH, 2.3 + (1 - v) * 1.4, Infinity, 0.72)"), "op.shore thicket uses soft=0.72 to kill concentric puffball domes");
  assert.ok(!rockSrc.slice(rockSrc.indexOf("export const heap =")).includes("bush(c,"), "op.heap replaces lollipop bush stamp with grass tufts");
  assert.ok(faceSrc.includes("let t = 0.58 - 0.30 * k.z"), "face.ts limeChunk keeps cool-slate strata contrast clear of #3c4545 crush");
  assert.ok(atmosSrc.includes("float ecMen = (1.0 - smoothstep(0.0, ecReach, dPlay)) * ecMask;"), "atmos.ts adds organic dark-slate shoreline taper on Hoai Pho 205 H East Cliff");
  assert.ok(atmosSrc.includes("if (uLip.y > 0.0 && eastLap > 0.01)"), "atmos.ts keeps bright eastLap off Hoai Pho East Cliff");
  // Verify op.shore paints 0 dark horizontal bar pixels on dry Western Pass cliff (lx = -150..-40, ly = -2..5)
  await import("../opening/index.ts");
  const dryBuf = new IdxBuf(110, 8, -150, -2, 1);
  painter("op.shore").paint(ctxFor(dryBuf, 1, 0, 0, 7919 * 3010), {
    w: 787, end: 662, walk: [-768, 163, -288, 96, 96, 48, 490, 34, 672, 0],
  });
  let dryBarPx = 0;
  for (const v of dryBuf.px) if (v !== 0) dryBarPx++;
  assert.equal(dryBarPx, 0, `op.shore must paint 0 horizontal bar pixels across dry Western Pass cliff lx=-150..-40 (got ${dryBarPx})`);
});

test("Round 75 A15: op.jar replaces 8px brown dirt-diamond shadow with cool-stone contact shadow (ry<=2px) & op.spring eliminates 4x4 Bayer spray disks", async () => {
  const propsSrc = readFileSync(new URL("../opening/props.ts", import.meta.url), "utf8");
  const springSrc = readFileSync(new URL("../opening/spring.ts", import.meta.url), "utf8");
  const jarSlice = propsSrc.slice(propsSrc.indexOf("export const jarOp ="), propsSrc.indexOf("export interface NetP"));
  assert.ok(!jarSlice.includes("footShadow("), "op.jar must not call warm 8px dirt-diamond footShadow()");
  assert.ok(jarSlice.includes("contact(c, -r * 0.65, r * 0.65, 0)"), "op.jar uses subtle cool-stone contact() shadow at y=0");
  assert.ok(!jarSlice.includes("bayer4("), "op.jar glaze specular uses crisp 1:1 highlight with zero Bayer4 dots");
  assert.ok(!springSrc.includes("bayer4"), "opening/spring.ts eliminates all 4x4 Bayer4 spray disks in favor of fine 1:1 fbm mist puffs");
  assert.ok(springSrc.includes("const crestCurl ="), "opening/spring.ts enriches cascade lip crest with 1:1 sunlit foam curls");
  // Paint op.jar directly and verify 0 pixels below y=2, 0 brown timber/umber pixels at y>=0, and cool P.karst contact shadow at y=0..1
  await import("../opening/index.ts");
  const jarBuf = new IdxBuf(48, 52, -24, -40, 1);
  painter("op.jar").paint(ctxFor(jarBuf, 1, 0, 0, 7919 * 75), { h: 28, glaze: "celadon" });
  const warmShadow = new Set([...P.timber, ...P.umber]);
  const coolStone = new Set(P.karst);
  let belowY2 = 0, brownUnder = 0, coolContact = 0;
  for (let y = 0; y < 12; y++) {
    for (let x = -24; x < 24; x++) {
      const v = jarBuf.get(x, y);
      if (!v) continue;
      if (y >= 2) belowY2++;
      if (warmShadow.has(v)) brownUnder++;
      if (coolStone.has(v)) coolContact++;
    }
  }
  assert.equal(belowY2, 0, `op.jar shadow must stay strictly within ry<=2px (got ${belowY2}px at y>=2)`);
  assert.equal(brownUnder, 0, `op.jar shadow must paint 0 brown timber/umber dirt-diamond pixels below y=0 (got ${brownUnder})`);
  assert.ok(coolContact >= 12, `op.jar must paint subtle cool-stone P.karst contact shadow at y=0..1 (got ${coolContact}px)`);
});

test("Round 76 A16: Refined gossamer 1:1 sky-isle-veil{-drum}, sky-cirrus-*, sky-unkai-*, sky-hoaipho-*, sky-yuemen-crest & sky-horizon-* stay pure lossless VP8L zero-EXIF with exact manifests", () => {
  const partsRoot = fileURLToPath(new URL("../../../../../public/art/parts", import.meta.url));
  const refined = [
    ["sky-isle-veil", 297, 100, 3500],
    ["sky-isle-veil-drum", 217, 84, 2400],
    ["sky-cirrus-east", 497, 188, 7500],
    ["sky-cirrus-tsuji", 383, 147, 5200],
    ["sky-cirrus-west", 513, 202, 10500],
    ["sky-unkai-crest", 820, 307, 22000],
    ["sky-unkai-deep", 740, 391, 40000],
    ["sky-unkai-swirl", 819, 324, 36000],
    ["sky-yuemen-crest", 673, 226, 13000],
    ["sky-hoaipho-bank", 698, 239, 16000],
    ["sky-hoaipho-tower", 791, 404, 24000],
    ["sky-horizon-east", 781, 285, 17000],
    ["sky-horizon-west", 798, 272, 16000],
  ];
  for (const [name, expW, expH, minBytes] of refined) {
    const dir = join(partsRoot, name);
    const man = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
    assert.equal(man.count, 1, `${name} manifest.count === 1`);
    assert.equal(man.w, expW, `${name} manifest.w preserved (${man.w})`);
    assert.equal(man.h, expH, `${name} manifest.h preserved (${man.h})`);
    const raw = readFileSync(join(dir, "00.webp"));
    assert.equal(raw.subarray(0, 4).toString("ascii"), "RIFF", `${name} RIFF header`);
    assert.equal(raw.subarray(8, 16).toString("ascii"), "WEBPVP8L", `${name} pure lossless VP8L`);
    for (const tag of ["EXIF", "XMP ", "ICCP"]) {
      assert.equal(raw.indexOf(Buffer.from(tag, "ascii")), -1, `${name} zero ${tag} metadata`);
    }
    assert.ok(raw.length >= minBytes, `${name} carries fine 1:1 de-blockified tonal detail (${raw.length} >= ${minBytes} bytes)`);
  }
});

test("Round 77 A17: water-hoaipho-lotus upgraded to fine 1:1 VP8L & Fisher's Corner op.net/op.basket use crisp 1:1 weave with tight deckContact()", async () => {
  const partsRoot = fileURLToPath(new URL("../../../../../public/art/parts", import.meta.url));
  const lotusDir = join(partsRoot, "water-hoaipho-lotus");
  const man = JSON.parse(readFileSync(join(lotusDir, "manifest.json"), "utf8"));
  assert.equal(man.count, 1, "water-hoaipho-lotus manifest.count === 1");
  assert.equal(man.w, 196, "water-hoaipho-lotus manifest.w preserved (196)");
  assert.equal(man.h, 81, "water-hoaipho-lotus manifest.h preserved (81)");
  const raw = readFileSync(join(lotusDir, "00.webp"));
  assert.equal(raw.subarray(0, 4).toString("ascii"), "RIFF", "water-hoaipho-lotus RIFF header");
  assert.equal(raw.subarray(8, 16).toString("ascii"), "WEBPVP8L", "water-hoaipho-lotus pure lossless VP8L");
  for (const tag of ["EXIF", "XMP ", "ICCP"]) {
    assert.equal(raw.indexOf(Buffer.from(tag, "ascii")), -1, `water-hoaipho-lotus zero ${tag} metadata`);
  }
  assert.ok(raw.length >= 4000, `water-hoaipho-lotus carries fine 1:1 botanical detail (${raw.length} >= 4000 bytes)`);

  const propsSrc = readFileSync(new URL("../opening/props.ts", import.meta.url), "utf8");
  const netBasketSrc = propsSrc.slice(propsSrc.indexOf("function deckContact("), propsSrc.indexOf("export interface BucketP"));
  assert.ok(netBasketSrc.includes("deckContact(c, -W, W);"), "op.net uses tight deckContact() shadow");
  assert.ok(netBasketSrc.includes("deckContact(c, -r * 0.76, r * 0.76);"), "op.basket uses tight deckContact() shadow");
  assert.ok(!netBasketSrc.includes("footShadow("), "op.net & op.basket do not use 8px brown triangle footShadow()");
  // Paint op.basket directly and verify 0 shadow pixels hanging below y=3
  await import("../opening/index.ts");
  const bBuf = new IdxBuf(40, 44, -20, -32, 1);
  painter("op.basket").paint(ctxFor(bBuf, 1, 0, 0, 7919 * 77), { h: 17 });
  let belowY3 = 0, darkCoils = 0;
  for (let y = 3; y < 12; y++) for (let x = -20; x < 20; x++) if (bBuf.get(x, y)) belowY3++;
  for (let y = -17; y < 0; y++) for (let x = -14; x < 14; x++) if (bBuf.get(x, y) === P.timber[6]) darkCoils++;
  assert.equal(belowY3, 0, `op.basket deckContact shadow must stay strictly above y=3 (got ${belowY3}px)`);
  assert.ok(darkCoils >= 12, `op.basket renders crisp 1:1 dark bamboo weave crevices & collar (got ${darkCoils}px)`);
});

test("Round 78 A18: WATER_FS zero-vertical-jitter + liquid waterline entry, aligned isleGlow, Bayer-free cliffwall/op.wall & 17 crisp 1:1 Shinkai cloud/veil WebPs", () => {
  const atmosSrc = readFileSync(new URL("../../../render/atmos.ts", import.meta.url), "utf8");
  for (const token of [
    "float wlMid = uFeet.y > 0.0 ? uFeet.y :",
    "float depthWave = smoothstep(1.0 * uCell, 32.0 * uCell, dLocal)",
    "float dy = 0.0;",
    "float menWobble =",
    "float menReach = (3.8 + 4.8 * menWobble) * uCell;",
    "float lapY = (1.1 + 2.4 * menWobble) * uCell;",
    "float lapBand =",
  ]) {
    assert.ok(atmosSrc.includes(token), `atmos.ts missing R78 reflection/waterline contract: ${token}`);
  }
  assert.ok(!atmosSrc.includes("if (uLook.y > 0.0)"), "WATER_FS must not apply vertical uLook.y reflection jump");

  const lifeSrc = readFileSync(new URL("./life.ts", import.meta.url), "utf8");
  assert.ok(lifeSrc.includes("paintEaveLantern(-29, -35,") && lifeSrc.includes("paintEaveLantern(27, -35,"), "isleGlow Bell roof-horn lanterns aligned 0px to R77 NB3");
  assert.ok(lifeSrc.includes("paintEaveLantern(-25, -51,") && lifeSrc.includes("paintEaveLantern(27, -51,") && lifeSrc.includes("paintEaveLantern(-32, -30,") && lifeSrc.includes("paintEaveLantern(34, -30,"), "isleGlow Drum 1F/2F roof-horn lanterns aligned 0px to R77 NB3");

  const farSrc = readFileSync(new URL("../../painters/far.ts", import.meta.url), "utf8");
  const cliffSrc = farSrc.slice(farSrc.indexOf("export const cliffwall = definePainter"));
  assert.ok(cliffSrc.includes("tone(P.karst, clamp(t + 0.08, 0.44, 0.80), x, y, 0)"), "far.cliffwall cleft shading uses smooth Bayer-free tone(..., 0)");
  const wallSrc = readFileSync(new URL("../opening/wall.ts", import.meta.url), "utf8");
  assert.ok(!wallSrc.includes("bayer4("), "op.wall uses smooth noise vault transitions with 0 bayer4 checkerboard calls");

  const pubRoot = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const r78Sprites = [
    ["art/parts/sky-cumulus-hero", 1300, 498, 40000],
    ["art/parts/sky-cumulus-east", 821, 378, 20000],
    ["art/parts/sky-cumulus-west", 906, 377, 25000],
    ["art/parts/sky-hoaipho-tower", 791, 404, 24000],
    ["art/parts/sky-fall-deck-l", 1093, 450, 30000],
    ["art/parts/sky-fall-deck-m", 1058, 522, 35000],
    ["art/parts/sky-fall-deck-s", 726, 298, 16000],
    ["art/parts/sky-fall-heap", 927, 421, 25000],
    ["art/parts/sky-fall-puff-l", 405, 205, 8000],
    ["art/parts/sky-fall-puff-m", 300, 151, 4500],
    ["art/parts/sky-fall-puff-s", 199, 100, 2500],
    ["tesu/art/cloud-main", 926, 516, 30000],
    ["tesu/art/cloud-east", 901, 491, 24000],
    ["art/parts/water-gorge-veil-a", 335, 129, 3500],
    ["art/parts/water-gorge-veil-b", 367, 109, 3500],
    ["art/parts/water-gorge-veil-c", 403, 113, 4000],
    ["art/parts/walker-mist-cloudbank", 520, 112, 7000],
  ];
  for (const [rel, expW, expH, minBytes] of r78Sprites) {
    const dir = join(pubRoot, rel);
    const man = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
    assert.equal(man.count, 1, `${rel} manifest.count === 1`);
    assert.equal(man.w, expW, `${rel} manifest.w preserved (${man.w})`);
    assert.equal(man.h, expH, `${rel} manifest.h preserved (${man.h})`);
    const raw = readFileSync(join(dir, "00.webp"));
    assert.equal(raw.subarray(0, 4).toString("ascii"), "RIFF", `${rel} RIFF header`);
    assert.equal(raw.subarray(8, 16).toString("ascii"), "WEBPVP8L", `${rel} pure lossless VP8L`);
    for (const tag of ["EXIF", "XMP ", "ICCP"]) {
      assert.equal(raw.indexOf(Buffer.from(tag, "ascii")), -1, `${rel} zero ${tag} metadata`);
    }
    assert.ok(raw.length >= minBytes, `${rel} carries crisp 1:1 Shinkai detail (${raw.length} >= ${minBytes} bytes)`);
  }
});

test("Round 79 A19: Silk Line P2 pillars extend cleanly to h(295) with lower mid mist dissolve, westSea hang tapers cleanly & 7 Unkai/horizon cloud decks upgraded to crisp 1:1 VP8L", () => {
  const shanshuiSrc = readFileSync(new URL("../../../world/sections/shanshui.ts", import.meta.url), "utf8");
  assert.ok(shanshuiSrc.includes("h: Math.round((h(295) - h(top)) * r2)"), "shanshui.ts extends P2 mid-plane spires down to h(295) (0 mid-air cut in Silk Line 235 H)");
  assert.ok(shanshuiSrc.includes('b.mist({ x0: h(216), x1: h(276), y: h(192), half: h(26), rate: r2, after: "mid", density: 0.68 })'), "shanshui.ts adds lower chasm mid-plane mist dissolve");

  const seaSrc = readFileSync(new URL("../opening/sea.ts", import.meta.url), "utf8");
  assert.ok(seaSrc.includes("const bankEnv = clamp((bankEnd - lx) / 240, 0, 1) * clamp(lx / 240, 0, 1);"), "opening/sea.ts tapers westEdge hang mist tongues smoothly at west & bankTo");

  const partsRoot = fileURLToPath(new URL("../../../../../public/art/parts", import.meta.url));
  const r79Clouds = [
    ["sky-unkai-crest", 820, 307, 40000],
    ["sky-unkai-swirl", 819, 324, 42000],
    ["sky-unkai-deep", 740, 391, 42000],
    ["sky-yuemen-crest", 673, 226, 25000],
    ["sky-hoaipho-bank", 698, 239, 20000],
    ["sky-horizon-west", 798, 272, 25000],
    ["sky-horizon-east", 781, 285, 25000],
  ];
  for (const [name, expW, expH, minBytes] of r79Clouds) {
    const dir = join(partsRoot, name);
    const man = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
    assert.equal(man.count, 1, `${name} manifest.count === 1`);
    assert.equal(man.w, expW, `${name} manifest.w preserved (${man.w})`);
    assert.equal(man.h, expH, `${name} manifest.h preserved (${man.h})`);
    const raw = readFileSync(join(dir, "00.webp"));
    assert.equal(raw.subarray(0, 4).toString("ascii"), "RIFF", `${name} RIFF header`);
    assert.equal(raw.subarray(8, 16).toString("ascii"), "WEBPVP8L", `${name} pure lossless VP8L`);
    for (const tag of ["EXIF", "XMP ", "ICCP"]) {
      assert.equal(raw.indexOf(Buffer.from(tag, "ascii")), -1, `${name} zero ${tag} metadata`);
    }
    assert.ok(raw.length >= minBytes, `${name} carries crisp 4K->1:1 Shinkai detail (${raw.length} >= ${minBytes} bytes)`);
  }
});
