// (loop r021, Dex steer #1 / D04) One stone under Kagami: the cliff's karst buttresses never repeat an
// outline (each placement its own art, none mirrored) and every part they reference is on disk.

import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { buildWorld } from "./world/index.ts";
import { h } from "./config.ts";
import { QUAY_Y } from "./world/sections/hoaipho.ts";
import { face, faceCached, prepFace } from "./art/library/opening/face.ts";
import { vapourBand } from "./art/library/opening/mistfoot.ts";
import { paintThreads, threadsOf } from "./art/library/opening/wall.ts";
import { P, paletteRGBA } from "./art/palette.ts";
import { PlateIndex, paintRegion } from "./plates/paint.ts";
import { blendAtmos } from "./atmos-blend.ts";
import { ctxFor, painter } from "./art/painter.ts";
import { IdxBuf } from "./art/raster.ts";
import "./art/painters/index.ts";

const buttresses = () => buildWorld().sprites.filter((s) => s.id.startsWith("kagami-buttress-"));

function assertLosslessPart(base, count = 1) {
  const dir = new URL(`../../public${base}`, import.meta.url);
  assert.ok(existsSync(new URL("manifest.json", dir)), `${base}manifest.json missing`);
  for (let i = 0; i < count; i++) {
    const file = `${String(i).padStart(2, "0")}.webp`;
    assert.ok(existsSync(new URL(file, dir)), `${base}${file} missing`);
    const buf = readFileSync(new URL(file, dir));
    assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF", `${base}${file}: RIFF header`);
    assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP", `${base}${file}: WEBP header`);
    assert.ok(buf.includes(Buffer.from("VP8L")), `${base}${file}: must be lossless VP8L`);
    for (const bad of ["EXIF", "XMP ", "ICCP"]) {
      assert.ok(!buf.includes(Buffer.from(bad)), `${base}${file}: forbidden metadata chunk ${bad}`);
    }
  }
  const m = JSON.parse(readFileSync(new URL("manifest.json", dir), "utf8"));
  assert.equal(m.count, count, `${base}: count must be ${count}`);
  assert.ok(m.w > 0 && m.h > 0 && m.ax >= 0 && m.ay >= 0 && m.ay <= m.h, `${base}: sane dims and anchor`);
}

test("every kagami buttress has its own art and none is mirrored (r021 / Round 1)", () => {
  const parts = buttresses();
  assert.ok(parts.length >= 7, `expected the seven buttresses, found ${parts.length}`);
  const seen = new Map();
  for (const s of parts) {
    assert.ok(!s.flip, `${s.id}: mirrored (a mirrored repeat still reads as the same outline)`);
    assert.ok(!s.solid, `${s.id}: solid must be false so fadeFoot melts into mist without a blue-grey bar`);
    const bases = s.p.sets.map((set) => set.base);
    assert.equal(bases.length, 1, `${s.id}: one art set`);
    const base = bases[0];
    assert.match(base, /^\/art\/parts\/rock-buttress-[a-z]\/$/, `${s.id}: a rock-buttress part`);
    assert.ok(!seen.has(base), `${s.id}: ${base} already used by ${seen.get(base)}`);
    seen.set(base, s.id);
  }
});

test("every kagami buttress part is on disk: one lossless zero-EXIF frame and its manifest", () => {
  for (const s of buttresses()) {
    for (const set of s.p.sets) assertLosslessPart(set.base);
  }
});

test("all Round 1 rock-* art parts (Storr crags, bridge, east cove, pine ledge) exist as lossless zero-EXIF WebPs", () => {
  for (const name of ["rock-storr-west", "rock-storr-east", "rock-storr-bridge", "rock-cove-east", "rock-pine-ledge"]) {
    assertLosslessPart(`/art/parts/${name}/`);
  }
});

test("all Round 3 water-hoaipho-* art parts exist as lossless zero-EXIF VP8L WebPs (the banks: 4 waterline frames)", () => {
  for (const name of ["water-hoaipho-bank-w", "water-hoaipho-bank-e"]) assertLosslessPart(`/art/parts/${name}/`, 4);
  assertLosslessPart("/art/parts/water-hoaipho-lotus/");
  // (critic r7 #16) the near banks play their waterline frames: every placement loops all four, slowly
  const banks = buildWorld().sprites.filter((s) => s.id.startsWith("hp-near-bank-"));
  assert.equal(banks.length, 8, "the eight foreground banks");
  for (const s of banks) assert.ok(s.frames === 4 && s.fps > 0 && s.fps <= 6 && s.frame === undefined, `${s.id}: animated waterline`);
});

test("all Round 11 water-gorge-veil-* Silk Line mist parts exist as lossless zero-EXIF VP8L WebPs", () => {
  for (const name of ["water-gorge-veil-a", "water-gorge-veil-b", "water-gorge-veil-c"]) {
    assertLosslessPart(`/art/parts/${name}/`);
  }
});

test("Round 12 faceCached matches face() bit-identically across strata, moss, haze, giant, and LODs", () => {
  const configs = [
    { o: { col: 28, bed: 56, veg: 0.66, shade: 0.06, haze: 0.14 }, seed: 7919 * 17, d: 1 },
    { o: { col: 14, bed: 40, veg: 0.36, shade: 0.12, haze: 0.06 }, seed: 7919 * 31, d: 0.25 },
    { o: { col: 22, bed: 72, veg: 0.8, shade: 0.04, haze: 0.35, giant: 420 }, seed: 7919 * 53, d: 0.5 },
  ];
  for (const { o, seed, d } of configs) {
    const n = 96, lx0 = 123.5, step = 1 / d;
    const fc = prepFace(lx0, step, n, o, seed);
    for (let y = 0; y < 80; y++) {
      const ly = 1400.5 + y * step;
      for (let i = 0; i < n; i++) {
        const lx = lx0 + i * step;
        const depth = ly - 12.25;
        const ref = face(lx, ly, depth, o, seed, d);
        const fast = faceCached(fc, i, lx, ly, depth, o, d, Math.exp(12.25 / 380));
        assert.equal(fast.mat, ref.mat, `mat mismatch at (${lx},${ly}) d=${d}`);
        assert.ok(Math.abs(fast.t - ref.t) < 1e-12, `t mismatch at (${lx},${ly}) d=${d}: ${fast.t} vs ${ref.t}`);
      }
    }
  }
});

test("Round 13 W1: Prize Court op.rock shelf moss breaks organically without ruler-straight green stripes", () => {
  const o = { col: 18, bed: 44, veg: 0.6, shade: 0.3 };
  const seed = 7919 * 7;
  const w = 640;
  const fc = prepFace(17600.5, 1, w, o, seed);
  let maxRowMossFrac = 0;
  let totalMoss = 0;
  for (let y = 0; y < 320; y++) {
    const ly = 5800.5 + y;
    let mossInRow = 0;
    for (let i = 0; i < w; i++) {
      const r = faceCached(fc, i, 17600.5 + i, ly, 120 + y, o, 1, Math.exp(5680.5 / 380));
      if (r.mat === "moss") { mossInRow++; totalMoss++; }
    }
    maxRowMossFrac = Math.max(maxRowMossFrac, mossInRow / w);
  }
  assert.ok(totalMoss > 200, `expected natural cliff moss pockets, found only ${totalMoss} px`);
  assert.ok(maxRowMossFrac < 0.36, `horizontal moss stripe regression: max row fraction ${(maxRowMossFrac * 100).toFixed(1)}% >= 36%`);
  assert.ok(P.pine.length >= 6 && P.moss.length >= 8);
});

test("Round 13 W2: tall Hoai Pho waterfall flow overlay has full viewport height, exact totalDrop flare, and zero horizontal seam", () => {
  const world = buildWorld();
  const foot = world.sprites.find((s) => s.id === "shiraito-cascade-foot-flow");
  const lip = world.sprites.find((s) => s.id === "shiraito-cascade-lip-flow");
  const stat = world.pieces.find((pc) => pc.kind === "op.spring" && pc.p.cascade && !pc.p.flowOnly);
  assert.ok(foot && lip && stat, "Shiraito cascade static + flow overlays must exist");
  assert.ok(QUAY_Y - foot.y >= h(13), `foot-flow must extend >=13H above QUAY_Y (got ${((QUAY_Y - foot.y) / h(1)).toFixed(2)}H)`);
  assert.equal(foot.p.totalDrop, stat.p.drop, "foot-flow totalDrop must match static cascade drop for 0px flare parity");
  assert.equal(lip.p.totalDrop, stat.p.drop, "lip-flow totalDrop must match static cascade drop for 0px flare parity");
  const idx = new PlateIndex(world);
  const pal = paletteRGBA();
  const stripW = 160;
  const ox = Math.floor(foot.x) - stripW / 2;
  const checkBand = (targetY, label) => {
    const oy = Math.floor(targetY) - 64;
    const bh = 128;
    const base = paintRegion(idx, "play", 1, ox, oy, stripW, bh);
    const comp = new IdxBuf(stripW, bh, ox, oy, 1);
    comp.px.set(base.px);
    painter("op.spring").paint(ctxFor(comp, 1, foot.x, foot.y, foot.seed), { ...foot.p, frame: 0 });
    const rowLuma = (buf, y) => {
      let s = 0, n = 0;
      for (let x = stripW / 2 - 32; x <= stripW / 2 + 32; x++) {
        const pi = buf.px[y * stripW + x];
        if (!pi) continue;
        s += 0.299 * pal[pi * 4] + 0.587 * pal[pi * 4 + 1] + 0.114 * pal[pi * 4 + 2];
        n++;
      }
      return n ? s / n : 0;
    };
    let maxJump = 0, maxOverlayDelta = 0;
    for (let y = 16; y < bh - 16; y++) {
      const bJump = Math.abs((rowLuma(base, y) + rowLuma(base, y + 1) + rowLuma(base, y + 2)) / 3 - (rowLuma(base, y - 3) + rowLuma(base, y - 2) + rowLuma(base, y - 1)) / 3);
      const cJump = Math.abs((rowLuma(comp, y) + rowLuma(comp, y + 1) + rowLuma(comp, y + 2)) / 3 - (rowLuma(comp, y - 3) + rowLuma(comp, y - 2) + rowLuma(comp, y - 1)) / 3);
      maxJump = Math.max(maxJump, cJump);
      maxOverlayDelta = Math.max(maxOverlayDelta, Math.abs(cJump - bJump));
    }
    assert.ok(maxOverlayDelta < 3.5 && maxJump < 12.0, `${label}: overlay seam delta ${maxOverlayDelta.toFixed(1)} (maxJump ${maxJump.toFixed(1)})`);
  };
  checkBand(QUAY_Y - h(8.5), "old y=25% seam");
  checkBand(foot.y, "new foot-flow top join");
});

test("Round 14 W1 & W2: Hoai Pho mirrored horizon fog + organic islets + waterfall canal spill + sculpted lift-top crags & Flume crowns", async () => {
  const { PLANES } = await import("./world/types.ts");
  const { INTERIOR_Y } = await import("./config.ts");
  const { HARBOUR_Y } = await import("./world/sections/hoaipho.ts");
  const { LAKE_Y } = await import("./world/sections/common.ts");
  const world = buildWorld();
  const idx = new PlateIndex(world);

  // W1a: Outdoor lake/harbour atmos uses mirrored FogLayer[] (mist=0) and wandering far-horizon water melt
  for (const a of world.atmos.filter((e) => e.y0 === undefined || e.y0 < INTERIOR_Y)) {
    assert.equal(a.mist, 0, "no legacy unmirrored horizontal drawMist bands");
    assert.ok(Array.isArray(a.fog) && a.fog.length >= (a.x >= h(215) && (a.y1 ?? Infinity) <= h(90) ? 2 : 4), "mirrored FogLayer[] required on lake/harbour atmos");
    assert.ok((a.water?.near?.[3] ?? 0) >= 0.85, "wandering far-edge water horizon melt enabled");
    assert.ok((a.water?.edge?.[1] ?? 0) > 0, "far-plane horizon haze melt enabled");
  }
  // W1a: Hoai Pho back-plane shore has open mirror-water bays (not a continuous ruler-straight green-dot wall)
  const rBack = PLANES.back.rate;
  const shoreBuf = paintRegion(idx, "back", 1, Math.floor(h(70) * rBack), Math.floor(HARBOUR_Y * rBack) - 64, 960, 64);
  let openCols = 0, woodedCols = 0;
  for (let x = 0; x < shoreBuf.w; x++) {
    let hasPx = false;
    for (let y = 0; y < shoreBuf.h; y++) if (shoreBuf.px[y * shoreBuf.w + x]) { hasPx = true; break; }
    if (hasPx) woodedCols++; else openCols++;
  }
  assert.ok(openCols / shoreBuf.w >= 0.18 && woodedCols / shoreBuf.w >= 0.25,
    `Hoai Pho distant shoreline must mix open bays & wooded islets (open=${(openCols * 100 / shoreBuf.w).toFixed(1)}%, wooded=${(woodedCols * 100 / shoreBuf.w).toFixed(1)}%)`);

  // W1b: Waterfall canal spill sprite + widened race-rings
  const spill = world.sprites.find((s) => s.id === "shiraito-cascade-quay-spill");
  const rings = world.sprites.find((s) => s.id === "race-rings");
  assert.ok(spill && spill.plane === "front" && spill.p.canalSpill && spill.frames === 4, "quay canal spill sprite exists");
  assert.ok(rings && rings.p.rx >= 70, "canal ripple rings widened around spillway");
  const sBuf = new IdxBuf(200, 290, Math.floor(spill.x) - 100, Math.floor(QUAY_Y) - 24, 1);
  painter("op.spring").paint(ctxFor(sBuf, 1, spill.x, spill.y, spill.seed), { ...spill.p, frame: 0 });
  // (critic r7 #7) the fall lands behind the parapet and drains through a culvert in the pier's foot: nothing on the
  // walkway or down the dry wall, a dark arch over the waterline, and the canal shimmer under it
  let wallPx = 0, canalPx = 0, culvertPx = 0;
  const ink = new Set([P.ink[0], P.ink[1]]);
  for (let y = 0; y < sBuf.h; y++) {
    const wy = sBuf.oy + y;
    for (let x = 0; x < sBuf.w; x++) {
      const c = sBuf.px[y * sBuf.w + x];
      if (!c) continue;
      if (wy < HARBOUR_Y - 24) wallPx++;
      else if (wy >= HARBOUR_Y) canalPx++;
      if (ink.has(c) && wy < HARBOUR_Y && Math.abs(sBuf.ox + x - (spill.x + spill.p.outletX)) < 8) culvertPx++;
    }
  }
  assert.equal(wallPx, 0, "nothing of the fall on the walkway or the wall above the culvert");
  assert.ok(culvertPx >= 40, `the culvert's dark opening (${culvertPx} px)`);
  assert.ok(canalPx >= 600, `canal shimmer (${canalPx})`);

  // W2a: Kagami Lift-Top foreground crags include sunlit karst highlights (not flat dark slate slabs)
  const nr = PLANES.near.rate;
  const cragBuf = paintRegion(idx, "near", 1, Math.floor(h(38) * nr) + 9160, Math.floor(LAKE_Y * nr) - 120, 360, 220);
  const litKarst = new Set([P.karst[1], P.karst[2], P.karst[3], P.karst[4]]);
  let litPx = 0, totalCragPx = 0;
  for (let i = 0; i < cragBuf.px.length; i++) {
    const v = cragBuf.px[i];
    if (!v) continue;
    totalCragPx++;
    if (litKarst.has(v)) litPx++;
  }
  assert.ok(totalCragPx > 25000 && litPx / totalCragPx >= 0.08,
    `Lift-Top foreground crags must carry sunlit limestone facets (lit=${(litPx * 100 / Math.max(1, totalCragPx)).toFixed(1)}%)`);

  // W2b: Flume background karst pillar crowns have sculpted peaked vertical relief (zero flat roofs)
  const flumeBack = world.pieces.find((pc) => pc.plane === "back" && pc.kind === "pillar" && pc.p.crown && pc.x >= h(380) && pc.x <= h(420));
  assert.ok(flumeBack, "Flume back crown pillar exists");
  const pw = Math.ceil(flumeBack.box[2] - flumeBack.box[0]) + 16;
  const pBuf = paintRegion(idx, "back", 1, Math.floor(flumeBack.box[0]) - 8, Math.floor(flumeBack.box[1]) - 4, pw, 220);
  let minTop = 999, maxTop = 0;
  for (let x = 20; x < pBuf.w - 20; x++) {
    for (let y = 0; y < pBuf.h; y++) {
      if (pBuf.px[y * pBuf.w + x]) {
        if (y < minTop) minTop = y;
        if (y > maxTop) maxTop = y;
        break;
      }
    }
  }
  assert.ok(maxTop - minTop >= 24, `Flume pillar crown must have sculpted peak relief >=24px (got ${maxTop - minTop}px)`);
});

test("Round 15 W1-W4: MID_SEA east trim, horizontal mistfoot billows, sculpted Shiraito cascades & West Gate Road cleanup", () => {
  const world = buildWorld();

  // W1: MID_SEA trimmed clear of Kumoji/Tsuji/East Pavilion with wide organic eastern torn taper (Round 17 sync w/ sky #370/#374)
  const midSea = world.pieces.find((pc) => pc.plane === "mid" && pc.kind === "op.sea" && pc.x > h(50));
  assert.ok(midSea, "mid-plane MID_SEA exists");
  assert.equal(midSea.p.w, 3400, "MID_SEA width trimmed to 3400 (mid x 2900..6300, 55px west of kumoji_station)");
  assert.equal(midSea.p.floorEast, 450, "MID_SEA has 450px torn east floor taper");
  assert.equal(midSea.p.ends, 450, "MID_SEA has 450px torn east bank taper");

  // W2: vapourBand breaks tall-pillar mist transitions into 2D horizontal billows (zero smooth 1D arch) & stays 0 above fadeY
  const fadeY = h(72), fadeH = h(9);
  const fogAt = (_lx, ly) => (ly > fadeY ? Math.min(1, Math.max(0, (ly - fadeY) / fadeH)) : 0);
  for (let lx = 0; lx <= 400; lx += 25) {
    assert.equal(vapourBand(fogAt, lx, fadeY - 400, fadeH, 7919), 0, "far above fadeY stays clear rock");
    assert.equal(vapourBand(fogAt, lx, fadeY + fadeH + 200, fadeH, 7919), 3, "far below fadeY+fadeH dissolves cleanly");
  }
  let nonMonotonicCols = 0;
  for (let lx = 0; lx < 360; lx += 8) {
    let prev = 0, inversions = 0;
    for (let ly = fadeY - 120; ly <= fadeY + fadeH; ly += 6) {
      const b = vapourBand(fogAt, lx, ly, fadeH, 7919);
      if (b < prev) inversions++;
      prev = b;
    }
    if (inversions > 0) nonMonotonicCols++;
  }
  assert.ok(nonMonotonicCols >= 12, `vapourBand must form 2D horizontal mist wisps/billows (got ${nonMonotonicCols} non-monotonic cols)`);

  // W3a + W4a: op.wall / op.falls Shiraito Chasm cascades carry rich turquoise-jade depth (not flat chalk whitewash)
  // AND West Gate Road veils (vx ~ 614, 741) stay tucked behind the climbing stone parapet (0px peeking stubs!)
  const wall = world.pieces.find((pc) => pc.plane === "back" && pc.kind === "op.wall");
  assert.ok(wall, "op.wall exists");
  const flows = world.sprites.filter((s) => s.kind === "op.falls");
  assert.ok(flows.length >= 4, "op.falls sprites exist");
  // Check West Gate Road veil#1 (vx ~ 614) & veil#2 (vx ~ 741) have 0 water pixels above lip+95 (tucked below bridge parapet)
  const stubBuf = new IdxBuf(260, 95, 560, 0);
  for (const fl of flows) {
    painter("op.falls").paint(ctxFor(stubBuf, 1, 0, 0, fl.seed), { ...fl.p, frame: 0 });
  }
  let stubPx = 0;
  for (let i = 0; i < stubBuf.px.length; i++) if (stubBuf.px[i]) stubPx++;
  assert.equal(stubPx, 0, `West Gate Road op.falls must stay tucked behind bridge parapet (got ${stubPx} peeking px)`);
  // Check Shiraito Chasm depth (op.falls at ly 420..740 + static paintThreads at deep ly 1020..1340) carries rich turquoise-jade depth (<38% pure white)
  const jadeSet = new Set([P.jade[0], P.jade[1], P.jade[2], P.jade[3]]);
  const fallBuf = new IdxBuf(260, 320, 620, 420);
  for (const fl of flows) {
    painter("op.falls").paint(ctxFor(fallBuf, 1, 0, 0, fl.seed), { ...fl.p, frame: 0 });
  }
  const deepBuf = new IdxBuf(260, 320, 620, 1020);
  paintThreads(ctxFor(deepBuf, 1, 0, 0, wall.seed), wall.p, threadsOf(wall.p, wall.seed), -1);
  for (const [label, buf] of [["op.falls", fallBuf], ["op.wall deep", deepBuf]]) {
    let total = 0, white = 0, jade = 0;
    for (let i = 0; i < buf.px.length; i++) {
      const v = buf.px[i];
      if (!v) continue;
      total++;
      if (v === P.cloud[0]) white++;
      if (jadeSet.has(v)) jade++;
    }
    assert.ok(total > 1500 && jade / total >= 0.30 && white / total <= 0.38,
      `Shiraito Chasm ${label} must show rich jade depth (total=${total}, jade=${(jade * 100 / Math.max(1, total)).toFixed(1)}%, white=${(white * 100 / Math.max(1, total)).toFixed(1)}%)`);
  }

  // W3b: Shiraito Village cliffwall omits background cascade behind waterwheel (skipX) & keeps distant falls atmospherically hazed
  const cw = world.pieces.find((pc) => pc.plane === "back" && pc.kind === "cliffwall");
  assert.ok(cw && Array.isArray(cw.p.skipX) && cw.p.skipX.length >= 1, "Shiraito cliffwall carries waterwheel skipX exclusion");
  const cwFlows = world.sprites.filter((s) => s.kind === "cliffwall" && s.p.flowOnly);
  assert.equal(cwFlows.length, 6, "3 Shiraito cliffwall flow bands exist, each with its band over the falls' tops (critic r6 #5)");
  for (const s of cwFlows) assert.deepEqual(s.p.skipX, cw.p.skipX, `${s.id} matches static cliffwall skipX`);
  const wheelBgBuf = new IdxBuf(180, 260, 910, 1800);
  for (const s of cwFlows) painter("cliffwall").paint(ctxFor(wheelBgBuf, 1, 0, 0, s.seed), { ...s.p, frame: 0 });
  let wheelBgWater = 0;
  for (let i = 0; i < wheelBgBuf.px.length; i++) if (wheelBgBuf.px[i]) wheelBgWater++;
  assert.equal(wheelBgWater, 0, `waterwheel background cliffwall zone must stay clear of background falls (got ${wheelBgWater}px)`);
  // Distant village cascades stay atmospherically recessed (<18% pure white) behind cottages/fish
  const cottageBgBuf = new IdxBuf(220, 320, 1420, 1780);
  for (const s of cwFlows) painter("cliffwall").paint(ctxFor(cottageBgBuf, 1, 0, 0, s.seed), { ...s.p, frame: 0 });
  let vilTotal = 0, vilWhite = 0;
  for (let i = 0; i < cottageBgBuf.px.length; i++) {
    const v = cottageBgBuf.px[i];
    if (!v) continue;
    vilTotal++;
    if (v === P.cloud[0]) vilWhite++;
  }
  assert.ok(vilTotal > 1500 && vilWhite / vilTotal <= 0.18,
    `Shiraito Village distant cascades must stay atmospherically recessed (total=${vilTotal}, white=${(vilWhite * 100 / Math.max(1, vilTotal)).toFixed(1)}%)`);

  // W4b: op.pool plume behind West Gate Road's left curved pine stays tucked low (0 bright white px above ly = -68)
  const pool = world.pieces.find((pc) => pc.plane === "play" && pc.kind === "op.pool");
  assert.ok(pool, "op.pool exists");
  const poolBuf = new IdxBuf(480, 140, -20, -208);
  painter("op.pool").paint(ctxFor(poolBuf, 1, 0, 0, pool.seed), pool.p);
  let highWhite = 0;
  for (let i = 0; i < poolBuf.px.length; i++) {
    const v = poolBuf.px[i];
    if (v === P.cloud[0] || v === P.cloud[1]) highWhite++;
  }
  assert.equal(highWhite, 0, `op.pool must not poke a chalk-white plume above ly=-68 behind the left pine (got ${highWhite}px)`);
});

test("Round 16 W1-W4: Shiraito rock ledges/ramp/millrace, Chasm wet basalt contrast, Cove/Central falls & Western Pass mist", () => {
  const world = buildWorld();

  // W1a + P1 sync: millrace piece placed connecting shiraito-wheel to cliff-edge waterfall lip
  const race = world.pieces.find((pc) => pc.plane === "play" && pc.kind === "millrace");
  assert.ok(race && race.seed === 7919 * 569, "Shiraito millrace piece placed with explicit seed");
  assert.ok(Math.abs(race.p.wheelX - h(1.42)) < 2 && race.p.w === 66, "millrace spans wheel to cascade lip");

  // W1b: Shiraito Village cliffwall sculpts protruding wet dark-slate rock ledges at tier deflections (no opaque white cotton balls!)
  // (Span x=1260..1760 covers >=2 waterfall spacing intervals regardless of upstream auto-seed shifts!)
  const cw = world.pieces.find((pc) => pc.plane === "back" && pc.kind === "cliffwall");
  assert.ok(cw, "Shiraito cliffwall exists");
  const ledgeBuf = new IdxBuf(500, 900, 1260, 1100);
  painter("cliffwall").paint(ctxFor(ledgeBuf, 1, 0, 0, cw.seed), cw.p);
  const darkLedgeSet = new Set([P.karst[5], P.karst[6], P.karst[7], P.karst[8]]);
  let ledgeRockPx = 0, brightCottonPx = 0, waterishPx = 0;
  for (let i = 0; i < ledgeBuf.px.length; i++) {
    const v = ledgeBuf.px[i];
    if (darkLedgeSet.has(v)) ledgeRockPx++;
    if (v === P.cloud[0]) brightCottonPx++;
    if (v === P.cloud[0] || v === P.cloud[1] || v === P.cloud[2] || v === P.jade[1] || v === P.jade[2]) waterishPx++;
  }
  assert.ok(ledgeRockPx >= 250, `cliffwall must sculpt wet protruding dark-slate rock ledges under waterfall tiers (got ${ledgeRockPx}px)`);
  assert.ok(brightCottonPx / Math.max(1, waterishPx) <= 0.08,
    `cliffwall tier spray must be translucent aqua/mist, not snow-white cotton balls (${(brightCottonPx * 100 / Math.max(1, waterishPx)).toFixed(1)}%)`);

  // W1c: Shiraito Village climbing right ramp breaks stiff green strip with exposed weathered granite & has 0 steep-ramp underside vines
  const vilMass = world.pieces.find((pc) => pc.plane === "play" && pc.kind === "mass" && Array.isArray(pc.p.flags));
  assert.ok(vilMass, "Shiraito unified village+ramp mass exists");
  // Sample along steep right ramp surface (101..107 H, y ~ 117..125 H)
  const rampBuf = new IdxBuf(580, 560, Math.floor(h(101)), Math.floor(h(117.5)));
  painter("mass").paint(ctxFor(rampBuf, 1, 0, 0, vilMass.seed), vilMass.p);
  let rockTopCols = 0, mossTopCols = 0;
  const rockRampSet = new Set([...P.karst, ...P.stone]);
  const mossRampSet = new Set([...P.moss, ...P.pine]);
  for (let x = 20; x < rampBuf.w - 20; x += 2) {
    for (let y = 0; y < rampBuf.h; y++) {
      const v = rampBuf.px[y * rampBuf.w + x];
      if (!v) continue;
      if (rockRampSet.has(v)) rockTopCols++;
      else if (mossRampSet.has(v)) mossTopCols++;
      break;
    }
  }
  assert.ok(rockTopCols >= 30 && mossTopCols >= 30,
    `steep climbing ramp top must alternate exposed granite & alpine moss tufts (rock=${rockTopCols}, moss=${mossTopCols})`);

  // W2: Shiraito Chasm op.wall deepens into high-contrast wet basalt slate below Gate Road while keeping upper lip light
  const wall = world.pieces.find((pc) => pc.plane === "back" && pc.kind === "op.wall");
  assert.ok(wall, "op.wall exists");
  const upperBuf = new IdxBuf(180, 140, 260, 40);
  const chasmBuf = new IdxBuf(180, 240, 260, 820);
  painter("op.wall").paint(ctxFor(upperBuf, 1, 0, 0, wall.seed), wall.p);
  painter("op.wall").paint(ctxFor(chasmBuf, 1, 0, 0, wall.seed), wall.p);
  const deepSlate = new Set([P.karst[5], P.karst[6], P.karst[7], P.karst[8]]);
  const shareDark = (buf) => {
    let dark = 0, tot = 0;
    for (let i = 0; i < buf.px.length; i++) {
      const v = buf.px[i];
      if (!v) continue;
      tot++;
      if (deepSlate.has(v)) dark++;
    }
    return dark / Math.max(1, tot);
  };
  const upDark = shareDark(upperBuf), chDark = shareDark(chasmBuf);
  assert.ok(chDark >= 0.50 && chDark > upDark + 0.20,
    `Shiraito Chasm wall must deepen into dramatic wet basalt contrast (chasm=${(chDark * 100).toFixed(1)}% vs upper=${(upDark * 100).toFixed(1)}%)`);

  // W3: Kagami west cove cascade has zero dark rock barcode stripes inside core & op.spray has no stray east outlier
  const spray = world.pieces.find((pc) => pc.plane === "back" && pc.kind === "op.spray");
  assert.ok(spray && spray.p.h <= 36 && spray.p.at.every(([ax]) => ax <= 80),
    `op.spray must center cleanly under west cove veil without east outlier (h=${spray?.p.h}, at=${JSON.stringify(spray?.p.at)})`);
  const coveBuf = new IdxBuf(28, 90, 30, 95);
  paintThreads(ctxFor(coveBuf, 1, 0, 0, wall.seed), wall.p, threadsOf(wall.p, wall.seed), -1);
  let coveRockGap = 0, coveWater = 0;
  for (let i = 0; i < coveBuf.px.length; i++) {
    const v = coveBuf.px[i];
    if (!v) continue;
    if (v === P.karst[6] || v === P.karst[7]) coveRockGap++;
    else coveWater++;
  }
  assert.ok(coveWater > 1800 && coveRockGap === 0,
    `Kagami cove cascade must paint cohesive braided flow with 0 dark rock barcode gaps (water=${coveWater}, rockGaps=${coveRockGap})`);

  // W4b: Western Pass west mid op.sea paints zero glaring pure-white (P.cloud[0]) horizontal zebra spots across horizon
  const westSea = world.pieces.find((pc) => pc.plane === "mid" && pc.kind === "op.sea" && pc.p.wetFrom !== undefined);
  assert.ok(westSea, "Western Pass west op.sea exists");
  const wSeaBuf = new IdxBuf(1200, 180, 800, 0);
  painter("op.sea").paint(ctxFor(wSeaBuf, 1, 0, 0, westSea.seed), westSea.p);
  let starkWhite = 0;
  for (let i = 0; i < wSeaBuf.px.length; i++) if (wSeaBuf.px[i] === P.cloud[0]) starkWhite++;
  assert.equal(starkWhite, 0, `Western Pass west op.sea must not paint stark white P.cloud[0] zebra spots (got ${starkWhite}px)`);
});

test("Round 17 W1-W2: Kumoji karst rock spurs, MID_SEA 3400 east trim & Kagami left pine crag reflection clarity", () => {
  const world = buildWorld();

  // W1: 3 sculpted spur:true Zhangjiajie karst pillars seated beneath Kumoji Station eastern arch piers (268.90 / 271.23 / 273.57 H)
  const spurs = world.pieces.filter((pc) => pc.plane === "play" && pc.kind === "pillar" && pc.p.spur === true && pc.x < h(280));
  assert.equal(spurs.length, 3, "3 Kumoji eastern arch karst spurs placed");
  const wantXH = [268.90, 271.23, 273.57];
  const wantSeeds = [7919 * 6201, 7919 * 6202, 7919 * 6203];
  spurs.sort((a, b) => a.x - b.x).forEach((sp, i) => {
    assert.ok(Math.abs(sp.x - h(wantXH[i])) < 1.5, `spur #${i} centered at ${wantXH[i]} H`);
    assert.equal(sp.z, -2, `spur #${i} sits on play z=-2 behind tsuji.causeway z=-0.5`);
    assert.equal(sp.seed, wantSeeds[i], `spur #${i} uses explicit seed 7919*${6201 + i} (0 downstream reseed)`);
    const buf = new IdxBuf(280, 90, -140, -10);
    painter("pillar").paint(ctxFor(buf, 1, 0, 0, sp.seed), sp.p);
    // At arch sill (ly = 2 -> y = 12), rock top must stay tucked inside ±50px solid arch shaft (0px intruding into open vaulted arches!)
    let topMin = 999, topMax = -999, shMin = 999, shMax = -999;
    for (let x = 0; x < buf.w; x++) {
      if (buf.px[12 * buf.w + x]) { topMin = Math.min(topMin, x - 140); topMax = Math.max(topMax, x - 140); }
      if (buf.px[56 * buf.w + x]) { shMin = Math.min(shMin, x - 140); shMax = Math.max(shMax, x - 140); }
    }
    assert.ok(topMin >= -50 && topMax <= 50 && topMax - topMin >= 60,
      `spur #${i} crown at ly=2 must tuck cleanly inside ±50px arch pier shaft (got ${topMin}..${topMax})`);
    assert.ok(shMax - shMin >= 150,
      `spur #${i} shoulders at ly=46 must flare wide (>=150px) to clasp stepped masonry plinth (got ${shMin}..${shMax})`);
  });

  // W1c: Kumoji wide monoliths (266..321 H) sculpt organic mossy sloped rock shoulders outside central ±62px pier footing (no flat tabletop under open Zhaozhou arches!)
  const kumojiMonos = world.pieces.filter((pc) => pc.plane === "play" && pc.kind === "pillar" && pc.p.shoulder && pc.x < h(330));
  assert.equal(kumojiMonos.length, 5, "all 5 Kumoji rampart monoliths sculpt organic shoulders");
  const mono279 = kumojiMonos.find((pc) => Math.abs(pc.x - h(279)) < 2);
  assert.ok(mono279 && mono279.p.shoulder === true, "279 H monolith uses symmetric shoulder sculpting");
  const shBuf = new IdxBuf(440, 64, -220, 0);
  painter("pillar").paint(ctxFor(shBuf, 1, 0, 0, mono279.seed), mono279.p);
  let outerDropOk = 0, outerTopStone = 0;
  for (const sx of [-195, -170, 170, 195]) {
    const col = sx + 220;
    let firstY = -1;
    for (let y = 0; y < shBuf.h; y++) {
      const v = shBuf.px[y * shBuf.w + col];
      if (v) { firstY = y; if (P.stone.includes(v)) outerTopStone++; break; }
    }
    if (firstY >= 12) outerDropOk++;
  }
  assert.equal(outerDropOk, 4, `279 H outer cliff shoulders must slope naturally downward >=12px (got ${outerDropOk}/4 cols)`);
  assert.equal(outerTopStone, 0, `279 H outer cliff shoulders must not paint flat stone sidewalk coping (got ${outerTopStone})`);

  // W2: Kagami left pine crag islet (back x = 5330) cleared of white waterline mist bar & shaded in rich cool-slate
  const kagAtmos = world.atmos.find((a) => a.x === 0 && a.y1 === h(90));
  assert.ok(kagAtmos && Array.isArray(kagAtmos.fog), "Kagami atmosphere fog array exists");
  const backMainFog = kagAtmos.fog.find((f) => f.plane === "back" && f.pools && f.pools.some(([px]) => px < 6000));
  assert.ok(backMainFog, "Kagami back main fog layer exists");
  for (const [px, hw] of backMainFog.pools ?? []) {
    assert.ok(Math.abs(px - 5330) > hw + 60, `BACK_POOLS [${px}, ${hw}] must stay clear of left pine islet (back x=5330)`);
  }
  for (const [vx, hw] of backMainFog.veils ?? []) {
    assert.ok(vx + hw < 5260 || vx - hw > 5400, `BACK_VEILS [${vx}, ${hw}] must stay clear of left pine islet (back x=5330)`);
  }
  // Round 71 (W-HUNT-71-03b): Kagami left pine crag islet upgraded to 1:1 NB3 `kagami-crag-pine-islet` (reflect: true)
  const cragSp = world.sprites.find((sp) => sp.id === "kagami-crag-pine-islet" && sp.plane === "back" && sp.reflect === true);
  assert.ok(cragSp, "Kagami left pine crag islet NB3 sprite exists with reflection");
  const cragBuf = new IdxBuf(160, 80, -80, -76);
  painter("op.islet").paint(ctxFor(cragBuf, 1, 0, 0, 7919 * 3102), { kind: "crag", w: 110, h: 62, dir: 1, part: "rock" });
  const darkSlate = new Set([P.karst[6], P.karst[7], P.karst[8]]);
  let rockTot = 0, darkRock = 0, chalkBase = 0;
  for (let y = 0; y < cragBuf.h; y++) for (let x = 0; x < cragBuf.w; x++) {
    const v = cragBuf.px[y * cragBuf.w + x];
    if (!v) continue;
    if (P.karst.includes(v)) { rockTot++; if (darkSlate.has(v)) darkRock++; }
    if (y >= cragBuf.h - 10 && (v === P.cloud[0] || v === P.cloud[1] || v === P.cloud[2])) chalkBase++;
  }
  assert.ok(rockTot >= 1200 && darkRock / rockTot >= 0.45,
    `Kagami left pine crag must use weathered cool-slate contrast (dark=${(darkRock * 100 / Math.max(1, rockTot)).toFixed(1)}%, rockTot=${rockTot})`);
  assert.equal(chalkBase, 0, `Kagami left pine crag waterline must paint zero chalk-white pixels (got ${chalkBase})`);
});

test("Round 18 W1-W2: Kumoji P2 spires clear Bell/Drum Sky Palaces, 266 H corner weld & Kagami bottom-left rocky shore texture", () => {
  const world = buildWorld();

  // W1a: Every visible mid-plane P2 karst spire near Bell or Drum across Kumoji Station & Road clears their floating roots by >=60px
  const bellRoot = world.sprites.find((s) => s.id === "isle-bell-root");
  const drumRoot = world.sprites.find((s) => s.id === "isle-drum-root");
  assert.ok(bellRoot && drumRoot, "Bell & Drum floating sky isle roots exist");
  const midPillars = world.pieces.filter((pc) => pc.plane === "mid" && pc.kind === "pillar");
  for (const mp of midPillars) {
    if (mp.x >= h(250)) assert.ok(mp.y >= h(72), `Kumoji/Tsuji mid pillar at ${(mp.x / 96).toFixed(1)} H must stay <= sky palaces (topH=${(mp.y / 96).toFixed(1)})`);
  }
  const H = 1080, W = 1920;
  for (const [label, pxH, pyH] of [["kumoji_station", 265.2, 79.0], ["kumoji_road", 289.5, 78.2], ["kumoji_east_road", 315.0, 77.5]]) {
    const camX = h(pxH), camY = h(pyH) - (0.62 - 0.40) * H;
    const bellBotY = H * 0.40 + (bellRoot.y - camY) * 0.02 + 78;
    const drumBotY = H * 0.40 + (drumRoot.y - camY) * 0.02 + 78;
    const bellSx = W * 0.5 + (bellRoot.x - camX) * 0.02;
    const drumSx = W * 0.5 + (drumRoot.x - camX) * 0.02;
    for (const mp of midPillars) {
      const sx = W * 0.5 + (mp.x - camX) * 0.28;
      const nearBell = Math.abs(sx - bellSx) < 160;
      const nearDrum = Math.abs(sx - drumSx) < 160;
      if (!nearBell && !nearDrum) continue;
      const b = painter("pillar").bounds(mp.p);
      const topH = Math.ceil(-b[1]);
      const buf = new IdxBuf(Math.ceil(b[2] - b[0]), topH + 30, Math.floor(b[0]), Math.floor(b[1]));
      painter("pillar").paint(ctxFor(buf, 1, 0, 0, mp.seed), mp.p);
      let minLy = 0;
      outer: for (let y = 0; y < buf.h; y++) for (let x = 0; x < buf.w; x++) {
        if (buf.px[y * buf.w + x]) { minLy = Math.floor(b[1]) + y; break outer; }
      }
      const peakSy = H * 0.40 + (mp.y - camY) * 0.28 + minLy;
      const refBot = nearBell ? bellBotY : drumBotY;
      assert.ok(peakSy - refBot >= 60, `${label} mid spire at ${(mp.x / 96).toFixed(1)} H must clear ${nearBell ? "Bell" : "Drum"} by >=60px (gap=${(peakSy - refBot).toFixed(0)}px)`);
    }
  }

  // W1b: 266.0 H east shoulder holds solid rock airtight across 267.09..267.24 H inner barrel-vault pilaster (lx = 104..128)
  const mono266 = world.pieces.find((pc) => pc.plane === "play" && pc.kind === "pillar" && Math.abs(pc.x - h(266.0)) < 2);
  assert.ok(mono266 && mono266.p.shoulder === "east", "266.0 H monolith uses east shoulder sculpting");
  const weldBuf = new IdxBuf(160, 40, 80, 0);
  painter("pillar").paint(ctxFor(weldBuf, 1, 0, 0, mono266.seed), mono266.p);
  for (let lx = 102; lx <= 128; lx += 2) {
    assert.ok(weldBuf.px[2 * weldBuf.w + (lx - 80)] > 0, `266.0 H rock must weld airtight at lx=${lx} behind Kumoji left arch pilaster`);
  }
  const spurs = world.pieces.filter((pc) => pc.plane === "play" && pc.kind === "pillar" && pc.p.spur === true);
  for (const sp of spurs) {
    const sbuf = new IdxBuf(220, 36, -110, 0);
    painter("pillar").paint(ctxFor(sbuf, 1, 0, 0, sp.seed), sp.p);
    let rMax = -999;
    for (let x = 0; x < sbuf.w; x++) if (sbuf.px[22 * sbuf.w + x]) rMax = Math.max(rMax, x - 110);
    assert.ok(rMax >= 64, `Kumoji spur at ${(sp.x / 96).toFixed(2)} H must flare >= +64px at ly=22 to catch 3D inner vault wall (got ${rMax})`);
  }

  // W2: Kagami Start Spawn bottom-left foreground rise (near x=7130) embeds weathered cool-slate karst rock ledges & moss highlights
  const bank = world.pieces.find((pc) => pc.plane === "near" && pc.kind === "op.bank");
  assert.ok(bank, "Kagami near op.bank exists");
  const leftRise = bank.p.masses.find((m) => m.kind === "rise" && m.x === 7130);
  assert.ok(leftRise && leftRise.rocks === true, "Kagami Start Spawn bottom-left rise enables rocks:true");
  const shoreBuf = new IdxBuf(480, 280, 7256, -170, 1);
  painter("op.bank").paint(ctxFor(shoreBuf, 1, 0, 0, bank.seed), bank.p);
  const rockCol = new Set([P.karst[2], P.karst[3], P.karst[4], P.karst[5], P.karst[6], P.karst[7]]);
  const mossLit = new Set([P.moss[2], P.moss[3], P.moss[4], P.moss[5]]);
  let rockPx = 0, mossPx = 0;
  for (let i = 0; i < shoreBuf.px.length; i++) {
    const v = shoreBuf.px[i];
    if (rockCol.has(v)) rockPx++;
    if (mossLit.has(v)) mossPx++;
  }
  assert.ok(rockPx >= 10000, `Kagami bottom-left foreground bank must embed rich weathered karst rock detail (got ${rockPx}px)`);
  assert.ok(mossPx >= 2500, `Kagami bottom-left foreground bank must carry sunlit moss/fern relief (got ${mossPx}px)`);
});

test("Round 19 P0/P1: Prow Stair stairgallery seamless 176 H join + west stone portal & Walker low hoof mist skirt", () => {
  const world = buildWorld();

  // P0: stairgallery matches court.stairrun seamlessly across 176 H (craggy ceiling, warm stone/umber recess, stepped treads & Song lanterns)
  const sg = world.pieces.find((pc) => pc.plane === "play" && pc.kind === "stairgallery");
  const sr = world.pieces.find((pc) => pc.plane === "play" && pc.kind === "court.stairrun");
  assert.ok(sg && sr, "both stairgallery and court.stairrun exist");
  const seamX = Math.round(sr.x);
  const seamY = Math.round(sr.y);
  const leftBuf = new IdxBuf(12, 220, seamX - 12, seamY - 170);
  const rightBuf = new IdxBuf(12, 220, seamX, seamY - 170);
  painter("stairgallery").paint(ctxFor(leftBuf, 1, 0, 0, sg.seed), sg.p);
  painter("court.stairrun").paint(ctxFor(rightBuf, 1, sr.x, sr.y, sr.seed), sr.p);
  const colSpan = (buf, col) => {
    let y0 = -1, y1 = -1;
    for (let y = 0; y < buf.h; y++) if (buf.px[y * buf.w + col]) { if (y0 < 0) y0 = y; y1 = y; }
    return [y0, y1];
  };
  const [ly0, ly1] = colSpan(leftBuf, leftBuf.w - 1);
  const [ry0, ry1] = colSpan(rightBuf, 0);
  // Ceiling matches within <=2px across 176 H; bottom steps up by exactly 1 stair riser (RUN=15 * |slope| ~= 7.8px) at rlx=0!
  assert.ok(ly0 >= 0 && ry0 >= 0 && Math.abs(ly0 - ry0) <= 2 && Math.abs((ly1 - ry1) - 8) <= 2,
    `stairgallery & court.stairrun must join seamlessly at 176 H (left=${ly0}..${ly1} vs right=${ry0}..${ry1})`);
  // Verify west stone portal arch (x < 170 H) paints weathered stone/moss & interior carries warm amber/red Song lantern glow (zero legacy grey karst wall)
  const [bx0, by0, bx1, by1] = painter("stairgallery").bounds(sg.p);
  const fullW = Math.ceil(bx1 - bx0), fullH = Math.ceil(by1 - by0);
  const full = new IdxBuf(fullW, fullH, Math.floor(bx0), Math.floor(by0));
  painter("stairgallery").paint(ctxFor(full, 1, 0, 0, sg.seed), sg.p);
  const emberSet = new Set(P.ember);
  const cavernStone = new Set([...P.karst, ...P.stone, ...P.umber]);
  let portalPx = 0, emberPx = 0, cavernWallPx = 0;
  for (let y = 0; y < fullH; y++) for (let x = 0; x < fullW; x++) {
    const v = full.px[y * fullW + x];
    if (!v) continue;
    const wx = full.ox + x;
    if (wx < sg.p.pts[0] - 2) portalPx++;
    if (emberSet.has(v)) emberPx++;
    if (wx >= sg.p.pts[0] + 40 && cavernStone.has(v)) cavernWallPx++;
  }
  assert.ok(portalPx >= 800, `west portal arch/jamb must frame mouth west of 170 H (got ${portalPx}px)`);
  assert.ok(emberPx >= 60, `ornate Song lanterns must emit warm ember core glow (got ${emberPx}px)`);
  assert.ok(cavernWallPx >= 40000, `cavern recess & treads must use weathered karst/stone/umber palette (got ${cavernWallPx}px)`);
  // Seamless 2x2 tile split parity across the west portal + lantern bay
  const tx0 = Math.floor(sg.p.pts[0] - 28), ty0 = Math.floor(sg.p.pts[1] - 165);
  const tw = 220, th = 210;
  const whole = new IdxBuf(tw, th, tx0, ty0);
  painter("stairgallery").paint(ctxFor(whole, 1, 0, 0, sg.seed), sg.p);
  const mx = tx0 + 111, my = ty0 + 103;
  for (const [ax, ay, zx, zy] of [[tx0, ty0, mx, my], [mx, ty0, tx0 + tw, my], [tx0, my, mx, ty0 + th], [mx, my, tx0 + tw, ty0 + th]]) {
    const sub = new IdxBuf(zx - ax, zy - ay, ax, ay);
    painter("stairgallery").paint(ctxFor(sub, 1, 0, 0, sg.seed), sg.p);
    for (let y = ay; y < zy; y++) for (let x = ax; x < zx; x++) {
      assert.equal(sub.get(x, y), whole.get(x, y), `stairgallery tile seam at ${x},${y}`);
    }
  }

  // P1 (synced w/ @sky #404): WALKER_VEILS carries 2 low torn mist ribbons (<=48 far px per D05) dissolving hooves on 390x844
  const kagAtmos = world.atmos.find((a) => a.x === 0 && a.y1 === h(90));
  const farFrontFog = kagAtmos?.fog?.find((f) => f.plane === "far" && !f.behind);
  assert.ok(farFrontFog && (farFrontFog.veils?.length ?? 0) >= 2, "Kagami far fog carries 2 layered WALKER_VEILS hoof ribbons");
  for (const [vx, hw, vh, thick, str, tear] of farFrontFog.veils ?? []) {
    assert.ok(vx - hw <= 600 && vx + hw >= 700, `WALKER_VEILS [${vx}, ${hw}] must span portrait front-hoof zone (600..700)`);
    assert.ok(vh + thick <= 48, `WALKER_VEILS top (${vh + thick}) must stay <= 48 far px below knees/belly (D05)`);
    assert.ok(str >= 0.88 && tear <= 0.52, `WALKER_VEILS must feather flat hoof line without punching wide gaps (str=${str}, tear=${tear})`);
  }
});

test("Round 20 W1: Prow Stair cavern strata + timber ribs, rock-bonded quoin west portal & 176 H karst cliff rib", () => {
  const world = buildWorld();

  // W1a: stairgallery interior carries recessed timber rib bents + chiseled horizontal rock-bedding strata variation
  const sg = world.pieces.find((pc) => pc.plane === "play" && pc.kind === "stairgallery");
  assert.ok(sg, "stairgallery piece exists");
  const [bx0, by0, bx1, by1] = painter("stairgallery").bounds(sg.p);
  const full = new IdxBuf(Math.ceil(bx1 - bx0), Math.ceil(by1 - by0), Math.floor(bx0), Math.floor(by0));
  painter("stairgallery").paint(ctxFor(full, 1, 0, 0, sg.seed), sg.p);
  const timberSet = new Set(P.timber);
  let timberPx = 0;
  for (let i = 0; i < full.px.length; i++) if (timberSet.has(full.px[i])) timberPx++;
  assert.ok(timberPx >= 1200, `stairgallery must paint recessed weathered-timber tunnel rib bents (got ${timberPx}px)`);
  // Vertical scanline inside the cavern back wall (between portal and first rib) must vary across >=3 distinct warm stone/umber steps
  const sampleX = Math.round(sg.p.pts[0] + 100);
  const sampleY0 = Math.round(sg.p.pts[1] - 130);
  const wallTones = new Set();
  for (let y = sampleY0; y < sampleY0 + 80; y++) {
    const v = full.get(sampleX, y);
    if (v) wallTones.add(v);
  }
  assert.ok(wallTones.size >= 3, `cavern interior wall must show chiseled rock-bedding relief (got ${wallTones.size} tones)`);

  // W1b: West portal jamb breaks ruler-straight outer vertical edge with alternating stepped rock-bonded quoins & zero above-path beak
  const x0 = sg.p.pts[0], y0 = sg.p.pts[1];
  let minLeftX = 999999, maxLeftX = -999999;
  for (let y = Math.round(y0 - 80); y <= Math.round(y0 - 15); y += 3) {
    for (let x = Math.round(x0 - 36); x < Math.round(x0); x++) {
      if (full.get(x, y)) {
        minLeftX = Math.min(minLeftX, x);
        maxLeftX = Math.max(maxLeftX, x);
        break;
      }
    }
  }
  assert.ok(maxLeftX - minLeftX >= 5, `west portal jamb outer edge must step organically via rock-bonded quoins (spread=${maxLeftX - minLeftX}px)`);
  let beakPx = 0;
  for (let dx = -50; dx <= -34; dx++) {
    const wx = Math.round(x0 + dx);
    const pathY = Math.round(y0 + dx * -0.828);
    for (let y = pathY - 18; y < pathY - 3; y++) if (full.get(wx, y)) beakPx++;
  }
  assert.equal(beakPx, 0, `west portal retaining apron must hug DIAG -0.828 slope with zero stone beak above path (got ${beakPx}px)`);

  // W1c: Irregular fractured karst cliff rib masks 176 H vertical cliff join above & below tunnel (strictly below court.foundation!)
  const rib = world.pieces.find((pc) => pc.plane === "play" && pc.kind === "op.rock" && pc.seed === 7919 * 573);
  assert.ok(rib && rib.z === -0.5 && rib.minLevel === 0.45, "176 H karst seam-patch rib placed at z=-0.5, minLevel=0.45 with explicit seed");
  assert.ok(rib.p.top[1] >= h(59.7), `176 H karst rib must start below Prize Court / Palace East view (topY=${(rib.p.top[1] / 96).toFixed(2)} H)`);
  for (const [label, wy] of [["above tunnel", h(61.2)], ["below tunnel", h(68.2)]]) {
    const rbuf = new IdxBuf(120, 80, Math.round(h(176) - 60), Math.round(wy));
    painter("op.rock").paint(ctxFor(rbuf, 1, 0, 0, rib.seed), rib.p);
    let filled = 0;
    for (let i = 0; i < rbuf.px.length; i++) if (rbuf.px[i]) filled++;
    assert.ok(filled >= 6000, `176 H karst rib must densely bridge strata seam ${label} (got ${filled}px)`);
  }
});

test("Round 21 W1 + W2a + W2b: stepped cliffpath flagstones, Watchtower arch karst shoulder & Palace West Walker mist veil", () => {
  const world = buildWorld();

  // W1: Stepped mountain stone flagstones + mossy retaining masonry (`cliffpath`) replace legacy bare concrete ribbon
  const cp = world.pieces.find((pc) => pc.plane === "play" && pc.kind === "cliffpath");
  assert.ok(cp && cp.z === 1.8 && cp.seed === 7919 * 575 && cp.minLevel === 0.45, "cliffpath placed on play at z=1.8, seed=7919*575, minLevel=0.45");
  const pts = cp.p.pts;
  assert.ok(pts[0] <= h(149.3) && pts[pts.length - 2] >= h(170), `cliffpath must span boardwalk (149.2 H) to west portal (170 H)`);
  const upperLedges = world.pieces.filter((pc) => pc.plane === "play" && pc.kind === "op.rock" && pc.seed === 31337);
  assert.ok(upperLedges.length >= 2, "upper diagonal bedrock ledges exist with explicit seed 31337");
  for (const ul of upperLedges) assert.equal(ul.p.cap, "bare", "upper ledge must use cap:'bare' (no sheared concrete ribbon or pale kerbRocks icicle)");

  const xA = Math.round(h(166)), xB = Math.round(h(170.2));
  const yA = Math.round(pts[pts.length - 1] - 40), yB = Math.round(pts[pts.length - 1] + 410);
  const cbuf = new IdxBuf(xB - xA, yB - yA, xA, yA);
  painter("cliffpath").paint(ctxFor(cbuf, 1, 0, 0, cp.seed), cp.p);
  const stoneSet = new Set(P.stone);
  const mossSet = new Set([...P.moss, ...P.pine]);
  let stonePx = 0, mossPx = 0;
  for (let i = 0; i < cbuf.px.length; i++) {
    const v = cbuf.px[i];
    if (stoneSet.has(v)) stonePx++;
    if (mossSet.has(v)) mossPx++;
  }
  assert.ok(stonePx >= 2500, `cliffpath must paint stepped weathered limestone treads/masonry (got ${stonePx}px)`);
  assert.ok(mossPx >= 250, `cliffpath must paint alpine moss joints & draping pockets (got ${mossPx}px)`);
  // Check substantial 3-4 course retaining masonry thickness (~35+ px) along upper approach
  const checkX = Math.round(h(168));
  let topY = Infinity, botY = -Infinity;
  for (let y = yA; y < yB; y++) {
    if (cbuf.get(checkX, y)) { topY = Math.min(topY, y); botY = Math.max(botY, y); }
  }
  assert.ok(botY - topY >= 36, `cliffpath must build deep stepped retaining wall + cliff shadow at 168 H (got ${botY - topY}px)`);
  // Seamless 2x2 tile-split determinism
  const tw = 220, th = 220, tx0 = Math.round(h(168) - 110), ty0 = Math.round(topY - 30);
  const whole = new IdxBuf(tw, th, tx0, ty0);
  painter("cliffpath").paint(ctxFor(whole, 1, 0, 0, cp.seed), cp.p);
  const mx = tx0 + 111, my = ty0 + 109;
  for (const [ax, ay, zx, zy] of [[tx0, ty0, mx, my], [mx, ty0, tx0 + tw, my], [tx0, my, mx, ty0 + th], [mx, my, tx0 + tw, ty0 + th]]) {
    const sub = new IdxBuf(zx - ax, zy - ay, ax, ay);
    painter("cliffpath").paint(ctxFor(sub, 1, 0, 0, cp.seed), cp.p);
    for (let y = ay; y < zy; y++) for (let x = ax; x < zx; x++) {
      assert.equal(sub.get(x, y), whole.get(x, y), `cliffpath tile seam at ${x},${y}`);
    }
  }

  // W2a (synced w/ @palace #426/#431): Watchtower arch-to-Palace karst shoulder crag clasps Span 3 abutment cleanly
  const crag = world.pieces.find((pc) => pc.plane === "play" && pc.kind === "op.rock" && pc.seed === 7919 * 577);
  assert.ok(crag && crag.z === -0.5 && crag.minLevel === 0.45, "Watchtower karst shoulder crag placed at z=-0.5, seed=7919*577, minLevel=0.45");
  const archVoid = new IdxBuf(Math.round(h(2.5)), Math.round(h(3.5)), Math.round(h(141.4)), Math.round(h(59.6)));
  painter("op.rock").paint(ctxFor(archVoid, 1, 0, 0, crag.seed), crag.p);
  let intrude = 0;
  for (let i = 0; i < archVoid.px.length; i++) if (archVoid.px[i]) intrude++;
  assert.equal(intrude, 0, `Watchtower karst crag must not protrude into Span 3 open arch / waterfall (got ${intrude}px)`);
  const bridgeBox = new IdxBuf(Math.round(h(1.5)), Math.round(h(3.0)), Math.round(h(144.6)), Math.round(h(59.0)));
  painter("op.rock").paint(ctxFor(bridgeBox, 1, 0, 0, crag.seed), crag.p);
  let bridged = 0;
  for (let i = 0; i < bridgeBox.px.length; i++) if (bridgeBox.px[i]) bridged++;
  assert.ok(bridged >= 18000, `Watchtower karst crag must densely bridge Span 3 <-> Palace abutment (got ${bridged}px)`);

  // W2b (synced w/ @sky #429/#430): Gate Road / Palace West Wing (x >= 111 H, y <= 90 H) keeps WALKER_VEILS + pools
  // while Hoài Phố harbour (y > 90 H) remains 100% untouched
  const palWestAtmos = blendAtmos(world.atmos, h(144.8), h(55), h(300));
  const palFarFog = palWestAtmos.fog?.find((f) => f.plane === "far" && !f.behind);
  assert.ok(palFarFog && (palFarFog.veils?.length ?? 0) >= 2, "Palace West Wing far fog carries 2 layered WALKER_VEILS");
  for (const [vx, hw, vh, thick] of palFarFog.veils ?? []) {
    assert.ok(vx - hw <= 600 && vx + hw >= 700, `Palace West WALKER_VEILS [${vx}, ${hw}] must span Walker hooves`);
    assert.ok(vh + thick <= 48, `Palace West WALKER_VEILS top (${vh + thick}) must stay <= 48 far px (D05)`);
  }
  assert.ok((palFarFog.pools?.length ?? 0) >= 1 && palFarFog.pools.some(([px, hw]) => px - hw <= 560 && px + hw >= 700), "Palace West far fog carries Walker wading pools");

  const hpAtmos = blendAtmos(world.atmos, h(180), h(195), h(300));
  const hpFarFog = hpAtmos.fog?.find((f) => f.plane === "far" && !f.behind);
  assert.ok(hpFarFog, "Hoài Phố far fog exists");
  assert.equal(hpFarFog.veils, undefined, "Hoài Phố harbour (y > 90 H) far fog stays 100% untouched (no WALKER_VEILS)");
  assert.equal(hpFarFog.pools, undefined, "Hoài Phố harbour (y > 90 H) far fog stays 100% untouched (no Walker pools)");
});

test("Round 22 W1 + W2: Shiraito accelerated tile-split parity & Hoai Pho canal waterfall shimmer lip continuity", () => {
  const world = buildWorld();

  // W1: Accelerated op.rock (TileSpans/EdgeGrid), op.wall (cached lip/rp), mass (cached craggy outline),
  // and cliffwall (cached fallsOf + RowNoise + flowOnly) stay 0-diff seamless across 2x2 tile splits
  const idx = new PlateIndex(world);
  const splitChecks = [
    ["back", 0.6171875, 13 * 256 + 64, 17 * 256 + 64, 160, 160],
    ["back", 0.6171875, 15 * 256 + 32, 16 * 256 + 32, 160, 160],
    ["play", 0.5, 13 * 256 + 48, 22 * 256 + 48, 160, 160],
  ];
  for (const [plane, lv, ox, oy, w, hh] of splitChecks) {
    const whole = paintRegion(idx, plane, lv, ox, oy, w, hh);
    const mx = ox + (w >> 1) + 3, my = oy + (hh >> 1) - 5;
    for (const [ax, ay, zx, zy] of [[ox, oy, mx, my], [mx, oy, ox + w, my], [ox, my, mx, oy + hh], [mx, my, ox + w, oy + hh]]) {
      const sub = paintRegion(idx, plane, lv, ax, ay, zx - ax, zy - ay);
      for (let y = ay; y < zy; y++) for (let x = ax; x < zx; x++) {
        assert.equal(sub.get(x, y), whole.get(x, y), `Round 22 W1 ${plane} tile-split seam at ${x},${y}`);
      }
    }
  }
  // Verify cliffwall flowOnly accelerated back-to-front painter produces live moving 4-frame loops
  const fallSpr = world.sprites.find((s) => s.id === "shiraito-back-falls-e");
  assert.ok(fallSpr, "shiraito-back-falls-e sprite exists");
  const fb = painter("cliffwall").bounds(fallSpr.p);
  const f0 = new IdxBuf(160, 180, Math.floor((fb[0] + 180) * 0.6171875), Math.floor((fb[1] + 220) * 0.6171875));
  const f1 = new IdxBuf(160, 180, f0.ox, f0.oy);
  painter("cliffwall").paint(ctxFor(f0, 0.6171875, 0, 0, fallSpr.seed), { ...fallSpr.p, frame: 0 });
  painter("cliffwall").paint(ctxFor(f1, 0.6171875, 0, 0, fallSpr.seed), { ...fallSpr.p, frame: 1 });
  let fPainted = 0, fDiff = 0;
  for (let i = 0; i < f0.px.length; i++) {
    if (f0.px[i]) fPainted++;
    if (f0.px[i] !== f1.px[i]) fDiff++;
  }
  assert.ok(fPainted >= 400 && fDiff >= 200, `cliffwall flowOnly must paint lively animated cascades (painted=${fPainted}, diff=${fDiff})`);

  // W2 (paired w/ @gameplay G2 #447): Hoai Pho canal waterfall shimmer bridges smoothly across the reflected quay lip (dy === quayH)
  const spill = world.sprites.find((s) => s.id === "shiraito-cascade-quay-spill");
  assert.ok(spill && spill.p.canalSpill === true, "shiraito-cascade-quay-spill sprite exists");
  const qh = spill.p.quayH;
  const sb = painter("op.spring").bounds(spill.p);
  assert.ok(sb[3] >= qh + 190, `canalSpill bounds must extend >=190px below waterline past reflected quay lip (got ${sb[3] - qh})`);
  const jadeCloudSet = new Set([P.cloud[1], P.jade[0], P.jade[1]]);
  for (let f = 0; f < 4; f++) {
    const buf = new IdxBuf(180, Math.ceil(qh + 204), -90, 0);
    painter("op.spring").paint(ctxFor(buf, 1, 0, 0, spill.seed), { ...spill.p, frame: f });
    let pureWhiteMidQuay = 0, crossLipPx = 0, belowLipPx = 0, bottomEdgePx = 0;
    for (let ly = Math.floor(qh + 50); ly < Math.floor(qh + 108); ly++) {
      for (let lx = -80; lx <= 80; lx++) if (buf.get(lx, ly) === P.cloud[0]) pureWhiteMidQuay++;
    }
    for (let ly = Math.floor(qh * 2 - 12); ly < Math.floor(qh * 2 + 12); ly++) {
      for (let lx = -64; lx <= 64; lx++) if (jadeCloudSet.has(buf.get(lx, ly))) crossLipPx++;
    }
    for (let ly = Math.floor(qh * 2 + 12); ly < Math.floor(qh * 2 + 56); ly++) {
      for (let lx = -64; lx <= 64; lx++) if (jadeCloudSet.has(buf.get(lx, ly))) belowLipPx++;
    }
    for (let ly = Math.floor(qh + 194); ly < Math.floor(qh + 202); ly++) {
      for (let lx = -80; lx <= 80; lx++) if (buf.get(lx, ly)) bottomEdgePx++;
    }
    assert.equal(pureWhiteMidQuay, 0, `frame ${f}: pure-white P.cloud[0] must stay near waterline boil, not mid-quay (got ${pureWhiteMidQuay})`);
    assert.ok(crossLipPx >= 120, `frame ${f}: translucent aqua/cloud shimmer must bridge reflected quay lip (got ${crossLipPx}px)`);
    assert.ok(belowLipPx >= 120, `frame ${f}: tapering shimmer ripples must weave >=40px into reflected waterfall below lip (got ${belowLipPx}px)`);
    assert.equal(bottomEdgePx, 0, `frame ${f}: canal shimmer must feather cleanly to 0 before bounds bottom (got ${bottomEdgePx}px)`);
  }
});

test("Round 23 W1: Gate Road x=33..36% Veil 3 tucked cleanly below road kerb across all 4 viewports while keeping Span 2/3 & Widest TESU cascades intact", () => {
  const world = buildWorld();
  const ow = world.pieces.find((pc) => pc.plane === "back" && pc.kind === "op.wall");
  assert.ok(ow, "op.wall piece exists");
  const T = threadsOf(ow.p, ow.seed);
  const veil3 = T.find((t) => t.lead && (t.vx ?? t.x) > 1050 && (t.vx ?? t.x) < 1260);
  assert.ok(veil3, "Veil 3 exists around vx=1136");
  const vx = veil3.vx ?? veil3.x;
  // Paint static op.wall threads-only at play zoom (d = 1) around Veil 3's upper wall face (lip + 10..135 px):
  // MUST have 0 bright white/cyan waterfall pixels peeking above Gate Road's road kerb!
  const lipYAtV3 = 23.56 + (-23.56 - 23.56) * ((vx - 595.2) / (1785.6 - 595.2));
  const peekBuf = new IdxBuf(80, 120, Math.floor(vx - 40), Math.floor(lipYAtV3 + 10));
  paintThreads(ctxFor(peekBuf, 1, 0, 0, ow.seed), ow.p, T);
  const brightSet = new Set([P.cloud[0], P.cloud[1], P.cloud[2], P.jade[0], P.jade[1]]);
  let peekPx = 0;
  for (let i = 0; i < peekBuf.px.length; i++) if (brightSet.has(peekBuf.px[i])) peekPx++;
  assert.equal(peekPx, 0, `Veil 3 must stay tucked below lip+142px at play zoom (0 peeking splash px above Gate Road kerb, got ${peekPx})`);

  // Below Span 2's arch crown (lip + 175..275 px), Veil 3 MUST emerge richly as a full foaming cascade!
  const archBuf = new IdxBuf(80, 100, Math.floor(vx - 40), Math.floor(lipYAtV3 + 175));
  paintThreads(ctxFor(archBuf, 1, 0, 0, ow.seed), ow.p, T);
  let archPx = 0;
  for (let i = 0; i < archBuf.px.length; i++) if (brightSet.has(archBuf.px[i])) archPx++;
  assert.ok(archPx >= 850, `Veil 3 must still pour richly beneath Span 2 arch crown (got ${archPx}px)`);

  // Animated op.falls sprites matching Veil 3 also obey lipDrop (0 peeking px above Gate Road kerb!)
  const flowSprites = world.sprites.filter((s) => s.kind === "op.falls");
  let animPeekPx = 0;
  for (const fs of flowSprites) {
    const ab = new IdxBuf(80, 120, Math.floor(vx - 40), Math.floor(lipYAtV3 + 10));
    painter("op.falls").paint(ctxFor(ab, 1, 0, 0, fs.seed), { ...fs.p, frame: 0 });
    for (let i = 0; i < ab.px.length; i++) if (brightSet.has(ab.px[i])) animPeekPx++;
  }
  assert.equal(animPeekPx, 0, `animated op.falls sprites must also stay tucked below lip+142px at Veil 3 (got ${animPeekPx}px)`);

  // At Widest TESU LOD (d = 0.25 <= 0.36), Veil 3 keeps legacy lipDrop=36 so Widest TESU waterfalls stay 100% intact!
  const wideBuf = new IdxBuf(24, 30, Math.floor((vx - 40) * 0.25), Math.floor((lipYAtV3 + 40) * 0.25));
  paintThreads(ctxFor(wideBuf, 0.25, 0, 0, ow.seed), ow.p, T);
  let widePx = 0;
  for (let i = 0; i < wideBuf.px.length; i++) if (brightSet.has(wideBuf.px[i])) widePx++;
  assert.ok(widePx >= 40, `Widest TESU LOD must keep Veil 3 emerging right below lip+36px (got ${widePx}px)`);
});

test("Round 24 W1 + W2 + P2: rock-gorge-bridge lossless VP8L, unified rock/stone palette, face contrast, pillar p.haze & volumetric fog, Shiraito/Kumoji scale", () => {
  // W1: Seamless rock-abutted gorge bridge asset exists as lossless zero-EXIF VP8L WebP with 174px native height
  assertLosslessPart("/art/parts/rock-gorge-bridge/");
  const m = JSON.parse(readFileSync(new URL("../../public/art/parts/rock-gorge-bridge/manifest.json", import.meta.url), "utf8"));
  assert.ok(m.w >= 440 && m.h === 174 && m.ay === 174, `rock-gorge-bridge must be wide (>=440px) at 174px native height flush at ay=174 (got ${m.w}x${m.h} ay=${m.ay})`);

  // W2a: paintAshlarStone (mass rock:"stone") has ZERO orange-brown P.earth checkerboard blocks
  const earthSet = new Set(P.earth);
  const stoneSet = new Set(P.stone);
  const ashBuf = new IdxBuf(240, 180, 0, 0, 1);
  painter("mass").paint(ctxFor(ashBuf, 1, 0, 0, 7919 * 23), {
    top: [0, 8, 240, 8], bottom: 180, rock: "stone", cap: "none", flat: false, shade: 0.10,
  });
  let earthPx = 0, stonePx = 0;
  for (let i = 0; i < ashBuf.px.length; i++) {
    const v = ashBuf.px[i];
    if (earthSet.has(v)) earthPx++;
    if (stoneSet.has(v)) stonePx++;
  }
  assert.equal(earthPx, 0, `paintAshlarStone must emit 0 orange-brown P.earth pixels (got ${earthPx})`);
  assert.ok(stonePx >= 15000, `paintAshlarStone must paint unified P.stone limestone blocks (got ${stonePx})`);

  // W2b: face() / faceCached() deliver strong sunlit-left vs deep-crevice tonal spread while staying 100% bit-exact
  const o = { col: 22, bed: 64, veg: 0.5, shade: 0.12 };
  const fc = prepFace(100.5, 1, 180, o, 7919 * 41);
  let minT = 1, maxT = 0;
  for (let y = 0; y < 120; y++) {
    for (let i = 0; i < 180; i++) {
      const r = faceCached(fc, i, 100.5 + i, 200.5 + y, 40 + y, o, 1, Math.exp(160.5 / 380));
      if (r.mat === "rock") {
        if (r.t < minT) minT = r.t;
        if (r.t > maxT) maxT = r.t;
      }
    }
  }
  assert.ok(maxT - minT >= 0.60, `face() rock contrast spread must be >= 0.60 (got ${(maxT - minT).toFixed(3)})`);

  // W2c: Shanshui pillar wires p.haze into atmospheric aerial perspective (P2 mid uses P.range/P.cloud, play uses P.karst!)
  const rangeCloudSet = new Set([...P.range, ...P.cloud, ...P.jade]);
  const pPlay = new IdxBuf(140, 220, -70, -40, 1);
  const pMid = new IdxBuf(140, 220, -70, -40, 1);
  painter("pillar").paint(ctxFor(pPlay, 1, 0, 0, 7919 * 61), { w: 74, h: 200, crown: true, haze: 0 });
  painter("pillar").paint(ctxFor(pMid, 1, 0, 0, 7919 * 61), { w: 74, h: 200, crown: true, haze: 0.56 });
  let midTotal = 0, midRangeCloud = 0, playDarkKarst = 0;
  const darkKarst = new Set([P.karst[6], P.karst[7], P.karst[8]]);
  for (let i = 0; i < pMid.px.length; i++) {
    if (pMid.px[i]) { midTotal++; if (rangeCloudSet.has(pMid.px[i])) midRangeCloud++; }
    if (darkKarst.has(pPlay.px[i])) playDarkKarst++;
  }
  assert.ok(midTotal > 4000 && midRangeCloud / midTotal >= 0.95,
    `P2 hazed pillar (haze=0.56) must paint in cool aerial P.range/P.cloud (${(midRangeCloud * 100 / Math.max(1, midTotal)).toFixed(1)}%)`);
  assert.ok(playDarkKarst >= 1200, `Play pillar (haze=0) must carry deep sculpted cool-slate crevices (${playDarkKarst} px)`);

  // W2d: Strengthened volumetric fog & interleaved Kumoji/Tsuji/Yuemen mist veils
  const world = buildWorld();
  const upperVeils = world.sprites.filter((s) => /^shanshui-mist-m[4-7]$/.test(s.id));
  assert.equal(upperVeils.length, 4, "4 interleaved mid-plane mist silk veils span Kumoji/Tsuji/Yuemen");
  for (const v of upperVeils) assert.equal(v.plane, "mid", `${v.id} must sit on mid plane in front of P2 & behind P3`);
  const midHighMist = world.mists.find((m) => m.after === "mid" && m.y < h(100));
  assert.ok(midHighMist && midHighMist.density >= 0.5, "upper-chasm after:'mid' volumetric mist bank exists");

  // P2: Shiraito & Kumoji buildings scaled to monumental human-to-doorway proportions with clean clearance
  const houses = world.pieces.filter((pc) => pc.plane === "play" && pc.kind === "tsuji.house");
  const sh5 = houses.find((pc) => pc.p.variant === 5);
  const sh6 = houses.find((pc) => pc.p.variant === 6);
  const km4 = houses.find((pc) => pc.p.variant === 4);
  assert.ok(sh5 && sh5.p.w >= 200 && sh5.p.h >= 200, `Shiraito mill house (variant 5) scaled up (got ${sh5?.p.w}x${sh5?.p.h})`);
  assert.ok(sh6 && sh6.p.w >= 200 && sh6.p.h >= 190, `Shiraito old inn (variant 6) scaled up (got ${sh6?.p.w}x${sh6?.p.h})`);
  assert.ok(km4 && km4.p.w >= 270 && km4.p.h >= 230, `Kumoji Station (variant 4) scaled up (got ${km4?.p.w}x${km4?.p.h})`);
  const lash = world.props.find((pr) => pr.id === "kumo-bashi-lashing");
  assert.ok(lash && (km4.x - km4.p.w / 2) - lash.x >= 40, `Kumoji Station clears kumo-bashi-lashing by >=40px`);
});

test("Round 25 W3 + W4: Shiraito ramp rock-toe taper, live world animations (Shiraito/Kumoji/Kagami) & Phase 2 NPC hooks", () => {
  const world = buildWorld();

  // W3: Upper op.rock ledge (seed 31337) & cliffpath west toe taper cleanly under boardwalk stringer (ZERO ~48px vertical chop at 148..149.2 H!)
  const upperLedge = world.pieces.find((pc) => pc.plane === "play" && pc.kind === "op.rock" && pc.seed === 31337 && pc.z === 0);
  assert.ok(upperLedge && upperLedge.p.joinL >= 64, "upper diagonal op.rock ledge uses joinL damping at west toe");
  const topY0 = upperLedge.p.top[1];
  const botLastY = upperLedge.p.bottom[upperLedge.p.bottom.length - 1];
  assert.ok(botLastY - topY0 <= 12, `upper op.rock ledge west toe must taper to <=12px behind boardwalk stringer (got ${(botLastY - topY0).toFixed(1)}px)`);
  // Verify painted op.rock column right at x = h(148.05) has <= 16px vertical span (was ~48px blunt chop!)
  const toeX = Math.round(h(148.05));
  const toeBuf = new IdxBuf(24, 96, toeX - 8, Math.round(topY0 - 12));
  painter("op.rock").paint(ctxFor(toeBuf, 1, 0, 0, upperLedge.seed), upperLedge.p);
  let tMin = Infinity, tMax = -Infinity;
  for (let y = toeBuf.oy; y < toeBuf.y1; y++) {
    if (toeBuf.get(toeX, y)) { tMin = Math.min(tMin, y); tMax = Math.max(tMax, y); }
  }
  const toeSpan = tMax >= tMin ? tMax - tMin + 1 : 0;
  assert.ok(toeSpan <= 16, `painted upper op.rock west toe at 148.05 H must taper cleanly <=16px (got ${toeSpan}px)`);

  // cliffpath west start (149.2 H) tapers smoothly <= 12px behind boardwalk stringer while preserving >=36px depth at 168 H
  const cp = world.pieces.find((pc) => pc.plane === "play" && pc.kind === "cliffpath");
  assert.ok(cp, "cliffpath exists");
  const cpX0 = Math.round(cp.p.pts[0] + 2);
  const cpY0 = Math.round(cp.p.pts[1]);
  const cpBuf = new IdxBuf(24, 80, cpX0 - 4, cpY0 - 12);
  painter("cliffpath").paint(ctxFor(cpBuf, 1, 0, 0, cp.seed), cp.p);
  let cMin = Infinity, cMax = -Infinity;
  for (let y = cpBuf.oy; y < cpBuf.y1; y++) {
    if (cpBuf.get(cpX0, y)) { cMin = Math.min(cMin, y); cMax = Math.max(cMax, y); }
  }
  assert.ok(cMax - cMin + 1 <= 14, `cliffpath west toe at 149.2 H must tuck behind boardwalk stringer <=14px (got ${cMax - cMin + 1}px)`);

  // W4: Live animated sprites registered across Shiraito, Kumoji & Kagami with real multi-frame pixel motion (f0 != f2)
  const expectedAnimated = [
    ["shiraito-rack", "rack", 6, 6],
    ["shiraito-wheel", "millwheel", 8, 8],
    ["shiraito-mill-lantern-w", "swaylantern", 8, 6],
    ["shiraito-inn-lantern-e", "swaylantern", 8, 6],
    ["shiraito-pine-mid", "peakpine", 8, 4],
    ["kumoji-bullwheel", "bullwheel", 8, 8],
    ["kumoji-hoist-pulley", "bullwheel", 8, 6],
    ["kumoji-gantry-lantern", "swaylantern", 8, 6],
    ["kumoji-station-lantern-w", "swaylantern", 8, 6],
    ["kumoji-cable-tag-1", "cabletag", 6, 8],
    ["kumoji-cable-tag-west", "cabletag", 6, 8],
    ["egrets-west", "op.birds", 10, 10],
    ["egrets-low", "op.birds", 10, 10],
    ["kagami-glint-mid", "sky.glint", 8, 6],
    ["shore-reeds-east", "op.reeds", 8, 6],
    ["kagami-pine-breeze-arm", "breezepine", 6, 6],
  ];
  for (const [id, kind, minFrames, minFps] of expectedAnimated) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.kind === kind && sp.frames >= minFrames && (sp.fps ?? 0) >= minFps,
      `animated sprite ${id} (${kind}) must have frames>=${minFrames}, fps>=${minFps}`);
    const b = painter(kind).bounds(sp.p);
    const w = Math.ceil(b[2] - b[0]) + 4, hh = Math.ceil(b[3] - b[1]) + 4;
    const ox = Math.floor(b[0]) - 2, oy = Math.floor(b[1]) - 2;
    const f0 = new IdxBuf(w, hh, ox, oy);
    const f2 = new IdxBuf(w, hh, ox, oy);
    painter(kind).paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter(kind).paint(ctxFor(f2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let painted = 0, diff = 0;
    for (let i = 0; i < f0.px.length; i++) {
      if (f0.px[i] || f2.px[i]) painted++;
      if (f0.px[i] !== f2.px[i]) diff++;
    }
    assert.ok(painted >= 20 && diff >= 12, `animated sprite ${id} must paint & visibly move f0->f2 (painted=${painted}, diff=${diff})`);
  }

  // Ghost-free @palace #492 sync flags passed on Shiraito cottages, Kumoji Station & Kumoji causeway
  const kmCauseway = world.pieces.find((pc) => pc.plane === "play" && pc.kind === "tsuji.causeway" && pc.p.cantileverWest);
  assert.equal(kmCauseway?.p.noWheel, true, "Kumoji causeway passes noWheel:true so bullwheel/pulley/lantern animate ghost-free");
  for (const variant of [4, 5, 6]) {
    const house = world.pieces.find((pc) => pc.plane === "play" && pc.kind === "tsuji.house" && pc.p.variant === variant);
    assert.equal(house?.p.noLanterns, true, `tsuji.house variant ${variant} passes noLanterns:true for ghost-free swaying lanterns`);
  }

  // Upgraded Pillar Hop charm wind flutter (frame 0 vs frame 1 shows vigorous wind displacement while keeping frame 2 lit)
  const ch0 = new IdxBuf(48, 66, -24, -4);
  const ch1 = new IdxBuf(48, 66, -24, -4);
  painter("charm").paint(ctxFor(ch0, 1, 0, 0, 7919), { frame: 0 });
  painter("charm").paint(ctxFor(ch1, 1, 0, 0, 7919), { frame: 1 });
  let chDiff = 0;
  for (let i = 0; i < ch0.px.length; i++) if (ch0.px[i] !== ch1.px[i]) chDiff++;
  assert.ok(chDiff >= 250, `upgraded Pillar Hop charm must whip vigorously between f0 and f1 (diff=${chDiff}px)`);

  // Phase 2 NPC hooks (@gameplay #490 + Round 30 W9 kite-master/mizuha shifted cleanly west of drying fish rack onto 88.25 H dark-slate clearing!)
  const kmNpc = world.sprites.find((s) => s.id === "kite-master");
  const rkNpc = world.sprites.find((s) => s.id === "ropeway-keeper");
  // (Dex 12-09) Mizuha moved out of Shiraito to the Tsuji crossroads, with the rest of the revealing cast (cast.test.mjs)
  assert.ok(kmNpc && kmNpc.plane === "play" && kmNpc.seed === 7919 * 7510 && Math.abs(kmNpc.x - h(392.7)) < 1, "kite-master (mizuha) NPC on the Tsuji street at 392.7 H");
  assert.ok(rkNpc && rkNpc.plane === "play" && rkNpc.seed === 7919 * 7511 && Math.abs(rkNpc.x - h(264.6)) < 1, "ropeway-keeper NPC anchored at 264.6 H");

  // Round 26 W5: live waterfall lip crest boil & swaying canyon bluff/arch vines animate across frames
  for (const [id, kind] of [
    ["shiraito-waterfall-crest", "waterfallcrest"],
    ["shiraito-bluff-vines-w", "swayvine"],
    ["kumoji-arch-vines", "swayvine"],
  ]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.kind === kind && sp.frames >= 6 && (sp.fps ?? 0) >= 6, `W5 animated sprite ${id} (${kind}) registered`);
    const b = painter(kind).bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(b[2] - b[0]) + 4, Math.ceil(b[3] - b[1]) + 4, Math.floor(b[0]) - 2, Math.floor(b[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter(kind).paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter(kind).paint(ctxFor(f2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let diff = 0;
    for (let i = 0; i < f0.px.length; i++) if (f0.px[i] !== f2.px[i]) diff++;
    assert.ok(diff >= 30, `W5 sprite ${id} must animate cleanly f0->f2 (diff=${diff}px)`);
  }
});

test("Round 27 W6: Pillar Hop mossy spire caps, Kagami islet/cove lap ripples, East Pavilion & Pillar Hop vines and mist veils", () => {
  const world = buildWorld();

  // 1. Pillar Hop narrow karst spires (w <= 260) paint worn stepping-stone paving + alpine moss shoulder corners + corbel shadow
  const hopBuf = new IdxBuf(300, 96, -150, -6);
  painter("pillar").paint(ctxFor(hopBuf, 1, 0, 0, 7919 * 91), { w: h(2.4), h: 420 });
  const mossSet = new Set([...P.moss, ...P.pine]);
  const stoneSet = new Set([...P.karst, ...P.stone]);
  let hopMoss = 0, hopStone = 0;
  for (let y = 0; y < 14; y++) {
    for (let x = 0; x < hopBuf.w; x++) {
      const v = hopBuf.px[(y + 6) * hopBuf.w + x];
      if (mossSet.has(v)) hopMoss++;
      if (stoneSet.has(v)) hopStone++;
    }
  }
  assert.ok(hopStone >= 800 && hopMoss >= 120, `Pillar Hop spire cap must show worn stone paving & alpine moss shoulders (stone=${hopStone}, moss=${hopMoss})`);

  // 2. Kagami islet & cove/shore shoreline lap ripples animate cleanly (reflect: false, f0 != f2)
  for (const id of [
    "islet-reedbed-ripple", "islet-piles-ripple", "islet-crag-ripple", "islet-torii-ripple",
    "kagami-cove-east-ripple", "kagami-shore-west-ripple",
  ]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.kind === "sky.ripple" && sp.frames >= 8 && sp.reflect === false, `Kagami lap ripple ${id} registered cleanly`);
    const b = painter("sky.ripple").bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(b[2] - b[0]) + 4, Math.ceil(b[3] - b[1]) + 4, Math.floor(b[0]) - 2, Math.floor(b[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("sky.ripple").paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter("sky.ripple").paint(ctxFor(f2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let diff = 0;
    for (let i = 0; i < f0.px.length; i++) if (f0.px[i] !== f2.px[i]) diff++;
    assert.ok(diff >= 40, `Kagami lap ripple ${id} must animate f0->f2 (diff=${diff}px)`);
  }

  // 3. Pillar Hop & East Pavilion swaying cliff vines + drifting cloud-sea mist silk veils
  for (const id of [
    "hop-pillar-vines-1", "hop-pillar-vines-3", "hop-pillar-vines-5",
    "east-pavilion-vines-w", "east-pavilion-vines-e", "kumoji-east-vines",
  ]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.kind === "swayvine" && sp.frames >= 6 && (sp.fps ?? 0) >= 6, `W6 swaying vine ${id} registered`);
  }
  for (const id of ["shanshui-mist-m8", "shanshui-mist-m9", "shanshui-mist-b8", "shanshui-mist-b9", "shanshui-mist-b10"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && (sp.plane === "mid" || (sp.plane === "back" && sp.under === true)), `W6 drifting gorge mist veil ${id} properly depth-ordered`);
  }
});

test("Round 28 W7: Gate Road Kagami water-lip & lake mist continuity + live East Pavilion cascade spray", () => {
  const world = buildWorld();

  // 1. Gate Road (x >= 111 H, y <= 90 H) keeps KAGAMI_WATER (lip & edge[0]=64) + Kagami mid/back/FALLS_FOOT fog
  //    so Kagami Mirror Lake never terminates in a flat tray line behind Gate Road's left pine, while Hoài Phố stays untouched!
  const gateAtmos = blendAtmos(world.atmos, h(120), h(56), h(300));
  assert.ok(gateAtmos.water?.lip && gateAtmos.water.lip[1] >= 60, `Gate Road upper-world water must keep KAGAMI_LAKE.lip (got ${JSON.stringify(gateAtmos.water?.lip)})`);
  assert.ok((gateAtmos.water?.edge?.[0] ?? 0) >= 60, `Gate Road upper-world water must keep KAGAMI_LAKE.edge[0]>=60 (got ${gateAtmos.water?.edge?.[0]})`);
  const gateBackFogs = (gateAtmos.fog ?? []).filter((f) => f.plane === "back");
  assert.ok(gateBackFogs.some((f) => f.pools?.some(([px]) => px >= 6550 && px <= 6680)), "Gate Road upper-world fog keeps FALLS_FOOT lake spray bank");
  const hpAtmos = blendAtmos(world.atmos, h(180), h(195), h(300));
  assert.equal(hpAtmos.water?.lip, undefined, "Hoài Phố harbour (y > 90 H) stays on HOAIPHO_WATER (no Kagami lip)");

  // 2. East Pavilion vertical cascade spray sprites animate smoothly at all 5 deck/plunge elevations
  for (const id of ["east-pav-spray-top", "east-pav-spray-mid1", "east-pav-spray-mid2", "east-pav-spray-low", "east-pav-spray-foot"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.kind === "cascadespray" && sp.frames === 6 && sp.fps === 8, `W7 cascade spray ${id} registered cleanly`);
    assert.ok(sp.x >= h(459.2) && sp.x <= h(459.95), `${id} aligned to East Pavilion waterfall centerline (x=${(sp.x / 96).toFixed(2)} H)`);
    const b = painter("cascadespray").bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(b[2] - b[0]) + 4, Math.ceil(b[3] - b[1]) + 4, Math.floor(b[0]) - 2, Math.floor(b[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("cascadespray").paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter("cascadespray").paint(ctxFor(f2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let diff = 0;
    for (let i = 0; i < f0.px.length; i++) if (f0.px[i] !== f2.px[i]) diff++;
    assert.ok(diff >= 120, `W7 cascade spray ${id} must animate vividly f0->f2 (diff=${diff}px)`);
  }
});

test("Round 29 W8: Kagami cove water caustics, Shiraito waterfall plunge mist plumes & Peak Needle mossy corners", () => {
  const world = buildWorld();

  // 1. Kagami foreground stepping-rock sunlit water caustics animate smoothly (8f @ 6fps, reflect: false)
  for (const id of ["kagami-caustics-east-a", "kagami-caustics-east-b", "kagami-caustics-rise", "kagami-caustics-west"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.kind === "sky.caustics" && sp.frames === 8 && sp.fps === 6 && sp.reflect === false, `W8 Kagami caustics ${id} registered cleanly`);
    const b = painter("sky.caustics").bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(b[2] - b[0]) + 4, Math.ceil(b[3] - b[1]) + 4, Math.floor(b[0]) - 2, Math.floor(b[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("sky.caustics").paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter("sky.caustics").paint(ctxFor(f2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let diff = 0;
    for (let i = 0; i < f0.px.length; i++) if (f0.px[i] !== f2.px[i]) diff++;
    assert.ok(diff >= 35, `W8 Kagami caustics ${id} must animate f0->f2 (diff=${diff}px)`);
  }

  // 2. Shiraito Village cliff waterfall plunge billowing mist plumes animate vividly (6f @ 8fps, reflect: false)
  for (const id of ["shiraito-plunge-mid", "shiraito-plunge-cloud"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.kind === "plungeplume" && sp.frames === 6 && sp.fps === 8 && sp.reflect === false, `W8 Shiraito plunge plume ${id} registered cleanly`);
    const b = painter("plungeplume").bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(b[2] - b[0]) + 4, Math.ceil(b[3] - b[1]) + 4, Math.floor(b[0]) - 2, Math.floor(b[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("plungeplume").paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter("plungeplume").paint(ctxFor(f2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let diff = 0;
    for (let i = 0; i < f0.px.length; i++) if (f0.px[i] !== f2.px[i]) diff++;
    assert.ok(diff >= 180, `W8 Shiraito plunge plume ${id} must animate vividly f0->f2 (diff=${diff}px)`);
  }

  // 3. Monumental Peak Needle (w >= 700) softens sharp outer corners with alpine moss shoulders while keeping central deck solid
  const peak = world.pieces.find((pc) => pc.plane === "play" && pc.kind === "pillar" && (pc.p?.w ?? 0) >= 700);
  assert.ok(peak, "Monumental Peak Needle pillar (w >= 700) present");
  const W = Math.ceil(peak.p.w) + 60;
  const buf = new IdxBuf(W, 40, -Math.ceil(W / 2), -8);
  painter("pillar").paint(ctxFor(buf, 1, 0, 0, peak.seed), peak.p);
  const mossSet = new Set([...P.moss, ...P.pine]);
  const stoneSet = new Set([...P.karst, ...P.stone]);
  const halfW = peak.p.w / 2;
  let cornerMoss = 0, deckStone = 0;
  for (let y = 0; y < 14; y++) {
    for (let x = 0; x < buf.w; x++) {
      const v = buf.px[(y + 8) * buf.w + x];
      const wx = buf.ox + x;
      const u = (wx + halfW) / peak.p.w;
      if ((u >= -0.01 && u <= 0.045) || (u >= 0.955 && u <= 1.01)) {
        if (mossSet.has(v)) cornerMoss++;
      } else if (u >= 0.1 && u <= 0.9 && y < 6) {
        if (stoneSet.has(v)) deckStone++;
      }
    }
  }
  assert.ok(cornerMoss >= 30 && deckStone >= 1500, `Peak Needle outer corners must have mossy karst shoulders while central deck stays solid stone (cornerMoss=${cornerMoss}, deckStone=${deckStone})`);

  // 4. Round 29 Addendum (#533/#536): Shiraito east village shelf `kuro` anchor + boardwalk cast occlusion shadow
  const kuro = world.sprites.find((s) => s.id === "kuro");
  assert.ok(kuro && kuro.plane === "play" && kuro.kind === "seo" && kuro.reflect === false, "Shiraito kuro NPC anchor wired cleanly");
  assert.ok(Math.abs(kuro.x - h(95.95)) < 1, `kuro anchored at 95.95 H (got ${(kuro.x / 96).toFixed(2)} H)`);
  const bwBuf = new IdxBuf(120, 48, 0, -4);
  painter("boardwalk").paint(ctxFor(bwBuf, 1, 0, 0, 7919), { pts: [0, 0, 120, 0] });
  let bwShadowPx = 0;
  for (let y = 18; y < 26; y++) {
    for (let x = 10; x < 110; x++) {
      const v = bwBuf.px[(y + 4) * bwBuf.w + x];
      if (v === P.karst[7] || v === P.karst[8]) bwShadowPx++;
    }
  }
  assert.ok(bwShadowPx >= 250, `Boardwalk must cast a feathered occlusion shadow beneath its timber stringer (shadowPx=${bwShadowPx})`);
});

test("Round 30 W9: Shiraito mizuha dark-slate clearing contrast & Shading Depth Pass 2 (Kumoji spurs, Pillar Hop rim, op.heap 2-step AO)", () => {
  const world = buildWorld();

  // 1. Mizuha (id "kite-master") shifted off 91.45 H bright waterfall onto open dark-slate village clearing (88.0..88.5 H)
  // (Dex 12-09) she has since moved out to Tsuji with the rest of the revealing cast (cast.test.mjs)
  const mizuha = world.sprites.find((s) => s.id === "kite-master");
  assert.ok(mizuha && mizuha.plane === "play" && mizuha.kind === "seo" && mizuha.reflect === false, "mizuha (kite-master) anchor present");
  assert.ok(mizuha.x >= h(380), `Mizuha stands out east, past Kumoji (got ${(mizuha.x / 96).toFixed(2)} H)`);

  // 2. Kumoji viaduct karst spur (`spur: true`) casts deep pier-contact occlusion in its top 30px vs sunlit lower shaft
  const spurBuf = new IdxBuf(220, 180, -110, 0);
  painter("pillar").paint(ctxFor(spurBuf, 1, 0, 0, 7919 * 6201), { w: h(1.85), h: 280, spur: true });
  const karstIdx = new Map(P.karst.map((v, i) => [v, i]));
  let topSum = 0, topN = 0, midSum = 0, midN = 0;
  for (let y = 4; y < 28; y++) {
    for (let x = 75; x < 145; x++) {
      const ki = karstIdx.get(spurBuf.px[y * spurBuf.w + x]);
      if (ki !== undefined) { topSum += ki; topN++; }
    }
  }
  for (let y = 85; y < 145; y++) {
    for (let x = 55; x < 165; x++) {
      const ki = karstIdx.get(spurBuf.px[y * spurBuf.w + x]);
      if (ki !== undefined) { midSum += ki; midN++; }
    }
  }
  const topAvg = topSum / Math.max(1, topN), midAvg = midSum / Math.max(1, midN);
  assert.ok(topN >= 300 && midN >= 1000 && topAvg > midAvg + 0.45, `Kumoji viaduct spur top pier-contact zone must be visibly darker in AO shadow than lower shaft (topAvg=${topAvg.toFixed(2)}, midAvg=${midAvg.toFixed(2)})`);

  // 3. Foreground op.heap boulders show both bright sunlit left bevel (karst[0..3]) & deep inter-chunk cast occlusion (karst[7..8])
  const heapBuf = new IdxBuf(240, 130, -20, -118);
  painter("op.heap").paint(ctxFor(heapBuf, 1, 0, 0, 7919 * 521), {
    w: 200,
    plan: [[0.14, 0.66, 82, 0.25], [0.50, 0.94, 52, 0.55], [0.04, 0.44, 62, 0.78]],
  });
  let rimBright = 0, aoDark = 0;
  for (let i = 0; i < heapBuf.px.length; i++) {
    const ki = karstIdx.get(heapBuf.px[i]);
    if (ki !== undefined) {
      if (ki <= 3) rimBright++;
      if (ki >= 7) aoDark++;
    }
  }
  assert.ok(rimBright >= 180 && aoDark >= 800, `Foreground op.heap boulders must exhibit sunlit bevel contrast & deep cast occlusion (rimBright=${rimBright}, aoDark=${aoDark})`);
});

test("Round 31 W10: Kagami Great Massif & FALLS_FOOT live billowing waterfall mist plumes + Kumoji plinth AO", () => {
  const world = buildWorld();

  // 1. All 3 Kagami waterfall-base billowing mist plumes registered with reflect:true, strictly above waterline y<=0, animating f0->f2
  for (const [id, plane] of [
    ["kagami-massif-falls-mist", "mid"],
    ["kagami-massif-pillar-mist", "mid"],
    ["kagami-cove-falls-mist", "back"],
  ]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === plane && sp.kind === "sky.fallsmist" && sp.frames === 6 && sp.reflect === true, `W10 Kagami falls mist ${id} registered cleanly on ${plane} w/ reflect:true`);
    const b = painter("sky.fallsmist").bounds(sp.p);
    assert.ok(b[3] <= 2, `${id} stays above waterline so mirror reflection never clips (b[3]=${b[3]})`);
    const f0 = new IdxBuf(Math.ceil(b[2] - b[0]) + 4, Math.ceil(b[3] - b[1]) + 10, Math.floor(b[0]) - 2, Math.floor(b[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("sky.fallsmist").paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter("sky.fallsmist").paint(ctxFor(f2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let diff = 0, belowWater = 0;
    for (let y = 0; y < f0.h; y++) {
      const ly = f0.oy + y + 0.5;
      for (let x = 0; x < f0.w; x++) {
        const i = y * f0.w + x;
        if (f0.px[i] !== f2.px[i]) diff++;
        if (ly > 0.5 && (f0.px[i] || f2.px[i])) belowWater++;
      }
    }
    assert.equal(belowWater, 0, `${id} paints 0px below LAKE_Y waterline`);
    assert.ok(diff >= 180, `${id} must animate vividly f0->f2 (diff=${diff}px)`);
  }

  // 2. Round 31 S8/W10 sync (#561): Kumoji/Tsuji/Peak upper world (x >= 215 H, y <= 90 H) drops Kagami's mid/back/FALLS_FOOT
  //    lake-surface fog so zero rectangular mist strips stamp at Kumoji's top sky edge, while Gate Road & Hoai Pho stay untouched!
  const kumojiAtmos = blendAtmos(world.atmos, h(291), h(78), h(300));
  const kumojiPlanes = new Set((kumojiAtmos.fog ?? []).map((f) => f.plane));
  assert.ok(!kumojiPlanes.has("mid") && !kumojiPlanes.has("back"), `Kumoji upper sky must drop Kagami lake-surface mid/back fog (got ${[...kumojiPlanes].join(",")})`);
  const gateCheck = blendAtmos(world.atmos, h(120), h(56), h(300));
  assert.ok((gateCheck.fog ?? []).some((f) => f.plane === "mid") && gateCheck.water?.lip, "Gate Road keeps Kagami mid fog & water lip");
});

test("Round 32 W11: Shiraito upper cliffpath & Kumoji east waterfall back-plane cascade spray plumes", () => {
  const world = buildWorld();
  for (const id of [
    "shiraito-cliffpath-spray-1", "shiraito-cliffpath-spray-2", "shiraito-cliffpath-spray-3", "shiraito-cliffpath-spray-4",
    "kumoji-falls-spray-station", "kumoji-falls-spray-east-a", "kumoji-falls-spray-east-b", "kumoji-falls-spray-east-c",
  ]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "back" && sp.kind === "cascadespray" && sp.frames === 6 && sp.fps === 8 && sp.reflect === false && sp.p?.haze === true, `W11 back-plane cascade spray ${id} registered cleanly`);
    const b = painter("cascadespray").bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(b[2] - b[0]) + 4, Math.ceil(b[3] - b[1]) + 4, Math.floor(b[0]) - 2, Math.floor(b[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("cascadespray").paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter("cascadespray").paint(ctxFor(f2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let diff = 0;
    for (let i = 0; i < f0.px.length; i++) if (f0.px[i] !== f2.px[i]) diff++;
    assert.ok(diff >= 100, `W11 cascade spray ${id} must animate cleanly f0->f2 (diff=${diff}px)`);
  }
});

test("Round 33 W12: Shiraito live millrace foam & splash pearls + Kumoji west viaduct rock rim/crease", () => {
  const world = buildWorld();

  // 1. Live shiraito-millrace-flow aligns 1:1 with static millrace & animates briskly f0->f2
  const mr = world.pieces.find((pc) => pc.plane === "play" && pc.kind === "millrace");
  const mf = world.sprites.find((s) => s.id === "shiraito-millrace-flow");
  assert.ok(mr && mf && mf.kind === "millraceflow" && mf.frames === 6 && mf.fps === 10 && mf.reflect === false, "W12 shiraito-millrace-flow registered cleanly");
  assert.ok(Math.abs(mf.x - mr.x) < 1 && Math.abs(mf.y - mr.y) < 1, "shiraito-millrace-flow anchored 1:1 to millrace");
  const b = painter("millraceflow").bounds(mf.p);
  const f0 = new IdxBuf(Math.ceil(b[2] - b[0]) + 4, Math.ceil(b[3] - b[1]) + 4, Math.floor(b[0]) - 2, Math.floor(b[1]) - 2);
  const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
  painter("millraceflow").paint(ctxFor(f0, 1, 0, 0, mf.seed), { ...mf.p, frame: 0 });
  painter("millraceflow").paint(ctxFor(f2, 1, 0, 0, mf.seed), { ...mf.p, frame: 2 });
  let diff = 0;
  for (let i = 0; i < f0.px.length; i++) if (f0.px[i] !== f2.px[i]) diff++;
  assert.ok(diff >= 140, `W12 shiraito-millrace-flow must animate briskly f0->f2 (diff=${diff}px)`);

  // 2. Kumoji west cantilevered viaduct monolith (`shoulder: "east"`) exhibits crisp sunlit left rim vs darker under-arch crease
  const westMon = world.pieces.find((pc) => pc.plane === "play" && pc.kind === "pillar" && pc.p?.shoulder === "east");
  assert.ok(westMon, "Kumoji west viaduct monolith (shoulder: east) present");
  const wBuf = new IdxBuf(260, 120, -Math.round(westMon.p.w / 2) - 20, 0);
  painter("pillar").paint(ctxFor(wBuf, 1, 0, 0, westMon.seed), westMon.p);
  const karstIdx = new Map(P.karst.map((v, i) => [v, i]));
  let rimBright = 0, archDark = 0;
  for (let y = 12; y < 110; y++) {
    for (let x = 0; x < 70; x++) {
      const ki = karstIdx.get(wBuf.px[y * wBuf.w + x]);
      if (ki !== undefined && ki <= 3) rimBright++;
    }
  }
  for (let y = 2; y < 22; y++) {
    for (let x = 70; x < 240; x++) {
      const ki = karstIdx.get(wBuf.px[y * wBuf.w + x]);
      if (ki !== undefined && ki >= 6) archDark++;
    }
  }
  assert.ok(rimBright >= 180 && archDark >= 600, `Kumoji west viaduct shoulder must pair crisp sunlit left bevel w/ dark under-arch crease (rimBright=${rimBright}, archDark=${archDark})`);
});

test("Round 34 W13: Ink Palace west viaduct arch waterfall mossy-lip emergence & live arch cascade spray", () => {
  const world = buildWorld();

  // 1. All 3 Ink Palace west viaduct arch spray plumes registered on back plane (haze: true, reflect: false) & animate cleanly
  for (const id of ["palace-arch-spray-w", "palace-arch-spray-m", "palace-arch-spray-e"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "back" && sp.kind === "cascadespray" && sp.frames === 6 && sp.fps === 8 && sp.reflect === false && sp.p?.haze === true, `W13 arch spray ${id} registered cleanly`);
    const b = painter("cascadespray").bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(b[2] - b[0]) + 4, Math.ceil(b[3] - b[1]) + 4, Math.floor(b[0]) - 2, Math.floor(b[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("cascadespray").paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter("cascadespray").paint(ctxFor(f2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let diff = 0;
    for (let i = 0; i < f0.px.length; i++) if (f0.px[i] !== f2.px[i]) diff++;
    assert.ok(diff >= 100, `W13 arch spray ${id} must animate cleanly f0->f2 (diff=${diff}px)`);
  }

  // 2. Ink Palace arch waterfalls (op.wall veils 4/5/6 at vx >= 1500) spill right from beneath the mossy cliff lip
  //    (lip + 10..42 px) instead of starting abruptly 76px down bare cliff rock on a horizontal cutoff!
  const ow = world.pieces.find((pc) => pc.plane === "back" && pc.kind === "op.wall");
  const T = threadsOf(ow.p, ow.seed);
  const brightSet = new Set([P.cloud[0], P.cloud[1], P.cloud[2], P.jade[0], P.jade[1]]);
  const lipBuf = new IdxBuf(340, 36, 1510, -10);
  paintThreads(ctxFor(lipBuf, 1, 0, 0, ow.seed), ow.p, T);
  let lipWaterPx = 0;
  for (let i = 0; i < lipBuf.px.length; i++) if (brightSet.has(lipBuf.px[i])) lipWaterPx++;
  assert.ok(lipWaterPx >= 180, `Ink Palace arch waterfalls must spill directly from beneath the mossy cliff lip (lipWaterPx=${lipWaterPx})`);
});

test("Round 35 W14: Pillar Hop canyon waterfall cascade spray plumes, upper-chasm mist veils & spire rim craft", () => {
  const world = buildWorld();

  // 1. All 3 Pillar Hop canyon cascade spray plumes registered on back plane (haze: true, reflect: false) & animate cleanly
  for (const id of ["hop-falls-spray-c", "hop-falls-spray-mid", "hop-falls-spray-east"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "back" && sp.kind === "cascadespray" && sp.frames === 6 && sp.fps === 8 && sp.reflect === false && sp.p?.haze === true, `W14 Pillar Hop spray ${id} registered cleanly`);
    const b = painter("cascadespray").bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(b[2] - b[0]) + 4, Math.ceil(b[3] - b[1]) + 4, Math.floor(b[0]) - 2, Math.floor(b[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("cascadespray").paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter("cascadespray").paint(ctxFor(f2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let diff = 0;
    for (let i = 0; i < f0.px.length; i++) if (f0.px[i] !== f2.px[i]) diff++;
    assert.ok(diff >= 100, `W14 Pillar Hop spray ${id} must animate cleanly f0->f2 (diff=${diff}px)`);
  }

  // 2. Both upper-chasm drifting mist silk ribbons strictly behind Pillar Hop spires (`back`, `under: true`)
  for (const id of ["shanshui-mist-b11", "shanshui-mist-b12"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "back" && sp.under === true && sp.reflect === false, `W14 Pillar Hop chasm mist ${id} depth-ordered cleanly`);
  }
});

test("Round 36 W15: Shiraito wall without the old alcove, back-falls spray + waterwheel churn & Pillar Hop moorposts", () => {
  const world = buildWorld();

  // 1. (critic r7 #17: "the blurry dark smudge behind the houses") the wall carves no grotto behind the plaza any
  // more (Mizuha, whom it framed, moved out to Tsuji): where it stood the wall's own stone runs on, no dark slate blob
  const cw = world.pieces.find((pc) => pc.plane === "back" && pc.kind === "cliffwall");
  assert.ok(cw && cw.p.alcove === undefined, "Shiraito cliffwall carves no alcove");
  const alcBuf = new IdxBuf(180, 140, 1480, 2110);
  painter("cliffwall").paint(ctxFor(alcBuf, 1, 0, 0, cw.seed), cw.p);
  const darkKarst = new Set([P.karst[6], P.karst[7], P.karst[8]]);
  let darkSlatePx = 0, painted = 0;
  for (let i = 0; i < alcBuf.px.length; i++) {
    const v = alcBuf.px[i];
    if (v) painted++;
    if (darkKarst.has(v)) darkSlatePx++;
  }
  assert.ok(painted > alcBuf.px.length * 0.9, "the wall is painted where the alcove was");
  assert.ok(darkSlatePx < 1000, `no dark slate blob where the alcove was (darkSlatePx=${darkSlatePx})`);

  // 2. Shiraito 4 back-plane village waterfall spray plumes + live waterwheel churn plume animate cleanly
  for (const [id, plane, kind] of [
    ["shiraito-village-back-spray-1", "back", "cascadespray"],
    ["shiraito-village-back-spray-2", "back", "cascadespray"],
    ["shiraito-village-back-spray-3", "back", "cascadespray"],
    ["shiraito-village-back-spray-4", "back", "cascadespray"],
    ["shiraito-wheel-churn",          "play", "plungeplume"],
  ]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === plane && sp.kind === kind && sp.frames === 6 && sp.reflect === false, `W15 spray ${id} registered cleanly`);
    const b = painter(kind).bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(b[2] - b[0]) + 4, Math.ceil(b[3] - b[1]) + 4, Math.floor(b[0]) - 2, Math.floor(b[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter(kind).paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter(kind).paint(ctxFor(f2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let diff = 0;
    for (let i = 0; i < f0.px.length; i++) if (f0.px[i] !== f2.px[i]) diff++;
    assert.ok(diff >= 100, `W15 spray ${id} must animate cleanly f0->f2 (diff=${diff}px)`);
  }

  // 3. All 10 Pillar Hop stone spire crown moorposts seated 100% on solid painted spire rock/turf & tied dead-on ropecable eye-rings (0px air gap!)
  const posts = world.pieces.filter((pc) => pc.plane === "play" && pc.kind === "moorpost" && pc.p?.style !== "timber");
  assert.equal(posts.length, 10, `Expected 10 Pillar Hop stone moorposts (2 per spire x 5), got ${posts.length}`);
  const cables = world.pieces.filter((pc) => pc.plane === "play" && pc.kind === "ropecable");
  const hopPillars = world.pieces.filter((pc) => pc.plane === "play" && pc.kind === "pillar" && Math.abs(pc.p.w - h(2.4)) < 2);
  for (const mp of posts) {
    const pil = hopPillars.find((p) => Math.abs(p.x - mp.x) < h(1.4) && Math.abs(p.y - mp.y) <= 1);
    assert.ok(pil, `Moorpost at (${(mp.x / 96).toFixed(2)} H, ${(mp.y / 96).toFixed(2)} H) must sit on a Pillar Hop spire`);
    const pBuf = new IdxBuf(320, 12, Math.round(pil.x) - 160, Math.round(mp.y) - 2);
    painter("pillar").paint(ctxFor(pBuf, 1, pil.x, pil.y, pil.seed), pil.p);
    for (let dx = -5; dx <= 5; dx++) {
      const px = Math.round(mp.x) + dx - pBuf.ox;
      const py = Math.round(mp.y) + 2 - pBuf.oy;
      assert.ok(pBuf.px[py * pBuf.w + px] > 0, `Moorpost base x=${Math.round(mp.x) + dx} overhangs sky!`);
    }
    const tied = cables.some((cb) => {
      const pts = cb.p.pts;
      for (let i = 0; i < pts.length; i += 2) {
        if (Math.abs(pts[i] - mp.x) < 1 && Math.abs(pts[i + 1] - (mp.y - 12)) < 1) return true;
      }
      return false;
    });
    assert.ok(tied, `Moorpost at (${(mp.x / 96).toFixed(2)} H, ${(mp.y / 96).toFixed(2)} H) must tie dead-on a ropecable eye-ring`);
  }
});

test("Round 37 W16: craggy stratified Shiraito karst grotto, launch-deck timber mooring cleat & western mill-drop mist", () => {
  const world = buildWorld();

  // 1. Shiraito grotto brow is craggy/asymmetric (not a smooth semicircular dome!) w/ mossy fern tendrils & rich wet slate
  const cw = world.pieces.find((pc) => pc.plane === "back" && pc.kind === "cliffwall");
  const gBuf = new IdxBuf(260, 180, 1440, 2050);
  painter("cliffwall").paint(ctxFor(gBuf, 1, 0, 0, cw.seed), cw.p);
  const mossSet = new Set([P.moss[5], P.pine[2], P.pine[3]]);
  let mossTendrilPx = 0, inkPx = 0;
  for (let i = 0; i < gBuf.px.length; i++) {
    const v = gBuf.px[i];
    if (mossSet.has(v)) mossTendrilPx++;
    if (v === P.ink[0]) inkPx++;
  }
  assert.equal(inkPx, 0, "Craggy Shiraito karst grotto uses zero alien P.ink");
  assert.ok(mossTendrilPx >= 260, `Craggy karst overhang must carry mossy lip & draped fern tendrils (mossTendrilPx=${mossTendrilPx})`);

  // 2. Prize Court launch-deck forged-iron & timber mooring cleat seated squarely on court.leap east nose & tied dead-on ropecable
  const cleat = world.pieces.find((pc) => pc.plane === "play" && pc.kind === "moorpost" && pc.p?.style === "timber");
  assert.ok(cleat, "Launch-deck timber mooring cleat must be placed on Prow Leap east nose");
  const leap = world.pieces.find((pc) => pc.plane === "play" && pc.kind === "court.leap");
  assert.ok(leap, "court.leap plank must exist");
  assert.ok(cleat.x - 5 >= leap.x && cleat.x + 5 <= leap.x + leap.p.w, `Launch cleat x=${cleat.x} must sit 100% on court.leap [${leap.x}, ${leap.x + leap.p.w}]`);
  const cables = world.pieces.filter((pc) => pc.plane === "play" && pc.kind === "ropecable");
  const cleatTied = cables.some((cb) => Math.abs(cb.p.pts[0] - cleat.x) < 1 && Math.abs(cb.p.pts[1] - (cleat.y - 12)) < 1);
  assert.ok(cleatTied, "First ropecable must start dead-center on launch-deck mooring cleat eye-ring (0px floating gap!)");

  // 3. Shiraito western mill-drop crest & lip mist veil animate cleanly
  for (const [id, kind] of [["shiraito-waterfall-crest", "waterfallcrest"], ["shiraito-lip-mist", "plungeplume"]]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "play" && sp.kind === kind && sp.frames === 6 && sp.reflect === false, `W16 western drop ${id} registered cleanly`);
    const b = painter(kind).bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(b[2] - b[0]) + 4, Math.ceil(b[3] - b[1]) + 4, Math.floor(b[0]) - 2, Math.floor(b[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter(kind).paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter(kind).paint(ctxFor(f2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let diff = 0;
    for (let i = 0; i < f0.px.length; i++) if (f0.px[i] !== f2.px[i]) diff++;
    assert.ok(diff >= 150, `W16 ${id} must animate crisply f0->f2 (diff=${diff}px)`);
  }
});

test("Round 38 W17: Kagami wet-rock tide bands + waterline lap foam & East Pavilion / Tsuji-East back-falls mist", () => {
  const world = buildWorld();

  // 1. All 11 Kagami shoreline/islet/jetty sky.lapfoam sprites registered with reflect:false & animate smoothly f0->f3
  const lapIds = [
    ["islet-reedbed-lap", "back"], ["islet-piles-lap", "back"], ["islet-crag-lap", "back"], ["islet-torii-lap", "back"],
    ["jetty-landing-west-lap", "front"], ["jetty-cluster-east-lap", "front"], ["jetty-station-lap", "front"], ["jetty-landing-east-lap", "front"],
    ["kagami-scree-lap", "front"], ["kagami-west-ledge-lap", "front"], ["kagami-catch-spit-lap", "front"],
  ];
  for (const [id, plane] of lapIds) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === plane && sp.kind === "sky.lapfoam" && sp.frames === 8 && sp.reflect === false, `W17 lapfoam ${id} registered cleanly on ${plane}`);
    const b = painter("sky.lapfoam").bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(b[2] - b[0]) + 4, Math.ceil(b[3] - b[1]) + 4, Math.floor(b[0]) - 2, Math.floor(b[1]) - 2);
    const f3 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("sky.lapfoam").paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter("sky.lapfoam").paint(ctxFor(f3, 1, 0, 0, sp.seed), { ...sp.p, frame: 3 });
    let diff = 0, inkPx = 0;
    for (let i = 0; i < f0.px.length; i++) {
      if (f0.px[i] !== f3.px[i]) diff++;
      if (f0.px[i] === P.ink[0] || f3.px[i] === P.ink[0]) inkPx++;
    }
    assert.equal(inkPx, 0, `W17 ${id} uses zero P.ink`);
    assert.ok(diff >= 45, `W17 ${id} must animate softly f0->f3 (diff=${diff}px)`);
  }

  // 2. Kagami islets paint layered wet-limestone tide bands (dark cool P.karst[7..8] + P.pine[3] algae rim, 0 P.ink!)
  const cragSp17 = world.sprites.find((sp) => sp.id === "kagami-crag-pine-islet" && sp.plane === "back");
  assert.ok(cragSp17, "Kagami crag islet exists");
  const cBuf = new IdxBuf(140, 24, -70, -18);
  painter("op.islet").paint(ctxFor(cBuf, 1, 0, 0, 7919 * 3102), { kind: "crag", w: 110, h: 62, dir: 1, part: "rock" });
  let wetSlate = 0, algaeRim = 0, inkPx = 0;
  for (let i = 0; i < cBuf.px.length; i++) {
    const v = cBuf.px[i];
    if (v === P.karst[7] || v === P.karst[8]) wetSlate++;
    if (v === P.pine[3]) algaeRim++;
    if (v === P.ink[0]) inkPx++;
  }
  assert.equal(inkPx, 0, "Kagami crag islet waterline uses 0 alien P.ink");
  assert.ok(wetSlate >= 160 && algaeRim >= 8, `Kagami crag must show rich wet-slate tide band & algae rim (wetSlate=${wetSlate}, algaeRim=${algaeRim})`);

  // 3. Remaining 3 Tsuji-East & East Pavilion P3 back-plane waterfall spray plumes + 2 drifting East mist veils registered cleanly
  for (const id of ["tsuji-falls-spray-east", "east-pav-back-spray-a", "east-pav-back-spray-b"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "back" && sp.kind === "cascadespray" && sp.frames === 6 && sp.reflect === false && sp.p?.haze === true, `W17 ${id} registered cleanly`);
    const b = painter("cascadespray").bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(b[2] - b[0]) + 4, Math.ceil(b[3] - b[1]) + 4, Math.floor(b[0]) - 2, Math.floor(b[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("cascadespray").paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter("cascadespray").paint(ctxFor(f2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let diff = 0;
    for (let i = 0; i < f0.px.length; i++) if (f0.px[i] !== f2.px[i]) diff++;
    assert.ok(diff >= 120, `W17 ${id} must animate crisply f0->f2 (diff=${diff}px)`);
  }
  for (const id of ["shanshui-mist-b13", "shanshui-mist-b14"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "back" && sp.under === true && sp.reflect === false, `W17 ${id} registered cleanly on back under:true`);
  }

  // 4. Round 38 W17 surgical fix (#630): Hoai Pho mid-plane Guilin karst peaks stay in soft atmospheric P.range
  //    blue-slate (ZERO solid P.cloud[2] bright-white circular dome cutouts above elev >= 28!)
  const hpMidPlain = world.pieces.find((pc) => pc.plane === "mid" && pc.kind === "plain" && pc.p?.ramp === "range" && (pc.p?.amp ?? 0) >= 12);
  assert.ok(hpMidPlain, "Hoai Pho mid-plane Guilin plain exists");
  const gBuf = new IdxBuf(900, 120, 400, -148);
  painter("plain").paint(ctxFor(gBuf, 1, 0, 0, hpMidPlain.seed), hpMidPlain.p);
  let whiteDomePx = 0, rangePeakPx = 0;
  const rangeSet = new Set(P.range);
  for (let i = 0; i < gBuf.px.length; i++) {
    const v = gBuf.px[i];
    if (v === P.cloud[2] || v === P.cloud[1] || v === P.cloud[0]) whiteDomePx++;
    if (rangeSet.has(v)) rangePeakPx++;
  }
  assert.equal(whiteDomePx, 0, `Hoai Pho upper Guilin peaks must paint 0 bright-white P.cloud dome pixels (got ${whiteDomePx})`);
  assert.ok(rangePeakPx >= 8000, `Hoai Pho upper Guilin peaks must paint soft atmospheric P.range silhouettes (got ${rangePeakPx})`);
});

test("Round 39 W18: zero floating viaduct piers across Kumoji/Tsuji/Kumoji-East, toned sky-jade Kagami caustics & swaying islet reeds", () => {
  const world = buildWorld();

  // 1. ZERO ungrounded stone arch piers across ALL tsuji.causeway viaducts (261.9..448 H)
  const causeways = world.pieces.filter((pc) => pc.plane === "play" && pc.kind === "tsuji.causeway");
  const pillars = world.pieces.filter((pc) => pc.plane === "play" && pc.kind === "pillar");
  assert.equal(causeways.length, 2, "Both Kumoji and Tsuji/Kumoji-East causeways exist");
  for (const cw of causeways) {
    const piers = cw.p.piers ?? [];
    const gp = [...(cw.p.cantileverWest ? [200, 672, 896, 1120] : []), ...piers].sort((a, b) => a - b);
    const ws = [];
    for (let i = 0; i + 1 < gp.length; i++) {
      const pL = gp[i], pR = gp[i + 1];
      if (pR - pL > 420) {
        const padL = cw.p.cantileverWest && pL === 1120 ? 38 : 44;
        if (pR - 44 - (pL + padL) > 240) ws.push([pL + padL, pR - 44]);
      }
    }
    for (let lx = 0; lx <= cw.p.w; lx += 224) {
      if (ws.some(([a, b]) => lx > a && lx < b)) continue;
      if (cw.p.cantileverWest && lx < 200) continue;
      const wx = cw.x + lx;
      const grounded = pillars.some((pl) => Math.abs(pl.x - wx) <= pl.p.w * 0.55);
      assert.ok(grounded, `Viaduct arch pier at ${(wx / 96).toFixed(2)} H hangs ungrounded in mid-air!`);
    }
  }
  const eastSpur = pillars.find((pl) => pl.p?.spur === true && Math.abs(pl.x - h(446.0)) < 4);
  assert.ok(eastSpur, "Kumoji-East 446.0 H bridgehead pier grounded on flared mossy karst spur");

  // 2. Kagami foreground sky.caustics paint 0 chalk-white P.cloud pixels & stay tucked along shallow waterlines (<= LAKE_Y + 18)
  const lakeY = h(62.6);
  for (const id of ["kagami-caustics-east-a", "kagami-caustics-east-b", "kagami-caustics-rise", "kagami-caustics-west"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.y <= lakeY + 18 && (sp.p?.h ?? 99) <= 18, `W18 ${id} tucked tightly on shoreline waterline (y=${sp?.y}, h=${sp?.p?.h})`);
    const b = painter("sky.caustics").bounds(sp.p);
    const buf = new IdxBuf(Math.ceil(b[2] - b[0]) + 4, Math.ceil(b[3] - b[1]) + 4, Math.floor(b[0]) - 2, Math.floor(b[1]) - 2);
    painter("sky.caustics").paint(ctxFor(buf, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let chalkPx = 0;
    for (let i = 0; i < buf.px.length; i++) if (buf.px[i] === P.cloud[0] || buf.px[i] === P.cloud[1]) chalkPx++;
    assert.equal(chalkPx, 0, `W18 ${id} must paint 0 chalk-white P.cloud pixels (got ${chalkPx})`);
  }

  // 3. Swaying marsh reed tufts flank Kagami's red water-torii, crag pine & reedbed islets (reflect: true)
  for (const id of ["islet-torii-reeds-w", "islet-torii-reeds-e", "islet-crag-reeds-w", "islet-crag-reeds-e", "islet-reedbed-reeds-w"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "back" && sp.kind === "op.reeds" && sp.frames === 8 && sp.reflect === true, `W18 ${id} registered cleanly`);
    const b = painter("op.reeds").bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(b[2] - b[0]) + 4, Math.ceil(b[3] - b[1]) + 4, Math.floor(b[0]) - 2, Math.floor(b[1]) - 2);
    const f3 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("op.reeds").paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter("op.reeds").paint(ctxFor(f3, 1, 0, 0, sp.seed), { ...sp.p, frame: 3 });
    let diff = 0;
    for (let i = 0; i < f0.px.length; i++) if (f0.px[i] !== f3.px[i]) diff++;
    assert.ok(diff >= 12, `W18 ${id} must sway cleanly in lakeside breeze f0->f3 (diff=${diff}px)`);
  }

  // 4. Kagami MID_POOLS softened (synced w/ @sky #636) so far-horizon ovals dissolve into lake reflection
  const kagamiAtmos = blendAtmos(world.atmos, h(96), h(60), h(300));
  const midFog = (kagamiAtmos.fog ?? []).find((f) => f.plane === "mid");
  assert.ok(midFog && (midFog.density ?? 1) <= 0.60 && (midFog.apron ?? 99) <= 16, `Kagami mid fog softened (density=${midFog?.density}, apron=${midFog?.apron})`);
});

test("Round 40 W19: Gate Road Span 2 arch-soffit shadowed waterfall exit, soffit vines/spray & East Pavilion/Kumoji depth", () => {
  const world = buildWorld();

  // 1. op.wall Veil 3 (vx ~ 1136) emerges from beneath Span 2's dark arch soffit in shadowed cool jade (0 blazing P.cloud[0] flash at below=60..85!)
  const wall = world.pieces.find((pc) => pc.plane === "back" && pc.kind === "op.wall");
  assert.ok(wall, "Gate Road op.wall exists");
  const wBuf = new IdxBuf(90, 26, 1090, 200);
  painter("op.wall").paint(ctxFor(wBuf, 1, 0, 0, wall.seed), wall.p);
  const shadedJade = new Set([P.jade[2], P.jade[3], P.jade[4], P.jade[5]]);
  let shadedPx = 0, brightWhitePx = 0;
  for (let i = 0; i < wBuf.px.length; i++) {
    const v = wBuf.px[i];
    if (shadedJade.has(v)) shadedPx++;
    if (v === P.cloud[0]) brightWhitePx++;
  }
  assert.equal(brightWhitePx, 0, `Gate Road Span 2 arch-soffit waterfall emergence must paint 0 blazing P.cloud[0] flash pixels (got ${brightWhitePx})`);
  assert.ok(shadedPx >= 240, `Gate Road Span 2 arch-soffit waterfall must show recessed shadowed jade curtain (got ${shadedPx})`);

  // 2. Gate Road Span 2 back-plane arch spray plumes & hanging mossy soffit vines animate crisply
  for (const id of ["gate-arch-spray-w", "gate-arch-spray-e"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "back" && sp.kind === "cascadespray" && sp.frames === 6 && sp.reflect === false && sp.p?.haze === true, `W19 ${id} registered cleanly`);
    const b = painter("cascadespray").bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(b[2] - b[0]) + 4, Math.ceil(b[3] - b[1]) + 4, Math.floor(b[0]) - 2, Math.floor(b[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("cascadespray").paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter("cascadespray").paint(ctxFor(f2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let diff = 0;
    for (let i = 0; i < f0.px.length; i++) if (f0.px[i] !== f2.px[i]) diff++;
    assert.ok(diff >= 100, `W19 ${id} must animate crisply f0->f2 (diff=${diff}px)`);
  }
  for (const id of ["gate-span2-vines-w", "gate-span2-vines-e", "kumoji-viaduct-vines-w", "kumoji-viaduct-vines-e"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "play" && sp.kind === "swayvine" && sp.frames === 6 && sp.reflect === false, `W19 ${id} registered cleanly`);
  }
  const epMist = world.sprites.find((s) => s.id === "shanshui-mist-p3");
  assert.ok(epMist && epMist.plane === "play" && epMist.under === true && epMist.reflect === false, "East Pavilion lower foundation mist silk registered cleanly");
});

test("Round 41 W20: East Pavilion 1F Kite Master wet-limestone niche, 1F-3F waterfall deck-pass mist & Kumoji ropecar lantern glow", () => {
  const world = buildWorld();

  // 1. East Pavilion lone play-plane crown pillar has a recessed sculpted wet-limestone shadow cleft behind kite-master-pav (lx=-211, ly=1510..1632)
  const epPillar = world.pieces.find((pc) => pc.plane === "play" && pc.kind === "pillar" && pc.p?.crown === true);
  assert.ok(epPillar, "East Pavilion lone crown pillar exists");
  const nBuf = new IdxBuf(84, 120, Math.round(epPillar.x - 252), Math.round(epPillar.y + 1510));
  painter("pillar").paint(ctxFor(nBuf, 1, epPillar.x, epPillar.y, epPillar.seed), epPillar.p);
  const deepSlate = new Set([P.karst[5], P.karst[6], P.karst[7], P.karst[8]]);
  const seenKarst = new Set();
  let deepPx = 0, inkPx = 0;
  for (let i = 0; i < nBuf.px.length; i++) {
    const v = nBuf.px[i];
    if (deepSlate.has(v)) { deepPx++; seenKarst.add(v); }
    if (v === P.ink) inkPx++;
  }
  assert.equal(inkPx, 0, `East Pavilion 1F wet-limestone cliff niche must paint 0 P.ink pixels (got ${inkPx})`);
  assert.ok(deepPx >= 5500, `East Pavilion 1F niche behind Kite Master must paint rich cool wet-slate shadow (got ${deepPx})`);
  assert.ok(seenKarst.size >= 3, `East Pavilion 1F niche must preserve stratified limestone texture (distinct karst steps=${seenKarst.size})`);

  // 2. East Pavilion 1F, 2F & 3F waterfall floor-pass deck mist plumes animate cleanly on play plane
  for (const id of ["east-pav-deck-mist-3f", "east-pav-deck-mist-2f", "east-pav-deck-mist-1f"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "play" && sp.kind === "cascadespray" && sp.p?.deckMist === true && sp.frames === 6 && sp.fps === 6 && sp.reflect === false, `W20 ${id} registered cleanly`);
    const b = painter("cascadespray").bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(b[2] - b[0]) + 4, Math.ceil(b[3] - b[1]) + 4, Math.floor(b[0]) - 2, Math.floor(b[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("cascadespray").paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter("cascadespray").paint(ctxFor(f2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let diff = 0;
    for (let i = 0; i < f0.px.length; i++) if (f0.px[i] !== f2.px[i]) diff++;
    assert.ok(diff >= 120, `W20 ${id} must animate crisply f0->f2 (diff=${diff}px)`);
  }

  // 3. Kumoji Silk Line ropecars animate 8f @ 5fps w/ warm breathing cabin lantern glow & swaying bottom crimson charm
  for (const id of ["silk-car-a", "silk-car-b"]) {
    const back = world.sprites.find((s) => s.id === id);
    const front = world.sprites.find((s) => s.id === `${id}:front`);
    assert.ok(back && back.frames === 8 && back.fps === 5, `W20 ${id} animates 8f @ 5fps`);
    assert.ok(front && front.frames === 8 && front.fps === 5, `W20 ${id}:front animates 8f @ 5fps`);
    const bb = painter("ropecar").bounds(back.p);
    const bf0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const bf2 = new IdxBuf(bf0.w, bf0.h, bf0.ox, bf0.oy);
    painter("ropecar").paint(ctxFor(bf0, 1, 0, 0, back.seed), { ...back.p, frame: 0 });
    painter("ropecar").paint(ctxFor(bf2, 1, 0, 0, back.seed), { ...back.p, frame: 2 });
    let bDiff = 0, warmGlow = 0;
    for (let i = 0; i < bf0.px.length; i++) {
      if (bf0.px[i] !== bf2.px[i]) bDiff++;
      if (bf2.px[i] === P.gold[0] || bf2.px[i] === P.ember[0]) warmGlow++;
    }
    assert.ok(bDiff >= 120, `W20 ${id} cabin lantern glow & tassels must animate f0->f2 (diff=${bDiff}px)`);
    assert.ok(warmGlow >= 200, `W20 ${id} peak frame must radiate warm golden-amber cabin glow (warmGlow=${warmGlow}px)`);

    const ff0 = new IdxBuf(bf0.w, bf0.h, bf0.ox, bf0.oy);
    const ff2 = new IdxBuf(bf0.w, bf0.h, bf0.ox, bf0.oy);
    painter("ropecar").paint(ctxFor(ff0, 1, 0, 0, front.seed), { ...front.p, frame: 0 });
    painter("ropecar").paint(ctxFor(ff2, 1, 0, 0, front.seed), { ...front.p, frame: 2 });
    let fDiff = 0, charmRed = 0;
    for (let i = 0; i < ff0.px.length; i++) {
      if (ff0.px[i] !== ff2.px[i]) fDiff++;
      if (ff2.px[i] === P.red[1] || ff2.px[i] === P.red[2]) charmRed++;
    }
    assert.ok(fDiff >= 35, `W20 ${id}:front bottom charm & armrest catchlight must animate f0->f2 (diff=${fDiff}px)`);
    assert.ok(charmRed >= 12, `W20 ${id}:front must paint crimson bottom silk luck charm (charmRed=${charmRed}px)`);
  }
});

test("Round 42 W21: Prow Stair cavern living water drips & wet karst seep + Hoai Pho piling/sampan waterline meniscus", () => {
  const world = buildWorld();

  // 1. Prow Stair's 5 live cavern water drips animate cleanly across swelling/falling/splash cycle with 0 P.ink
  const drips = world.sprites.filter((s) => s.id.startsWith("prow-stair-drip-"));
  assert.equal(drips.length, 5, `Prow Stair registers 5 vaulted-bay cavern drips (got ${drips.length})`);
  for (const sp of drips) {
    assert.ok(sp.plane === "play" && sp.kind === "caverndrip" && sp.frames === 8 && sp.fps === 8 && sp.reflect === false, `W21 ${sp.id} registered cleanly`);
    const b = painter("caverndrip").bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(b[2] - b[0]) + 4, Math.ceil(b[3] - b[1]) + 4, Math.floor(b[0]) - 2, Math.floor(b[1]) - 2);
    painter("caverndrip").paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    let maxDiff = 0, inkPx = 0;
    for (let i = 0; i < f0.px.length; i++) if (f0.px[i] === P.ink) inkPx++;
    for (let fr = 1; fr < 8; fr++) {
      const fn = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
      painter("caverndrip").paint(ctxFor(fn, 1, 0, 0, sp.seed), { ...sp.p, frame: fr });
      let diff = 0;
      for (let i = 0; i < f0.px.length; i++) {
        if (f0.px[i] !== fn.px[i]) diff++;
        if (fn.px[i] === P.ink) inkPx++;
      }
      if (diff > maxDiff) maxDiff = diff;
    }
    assert.equal(inkPx, 0, `W21 ${sp.id} must paint 0 P.ink pixels (got ${inkPx})`);
    assert.ok(maxDiff >= 14, `W21 ${sp.id} must animate crisply across full drip-to-splash cycle (maxDiff=${maxDiff}px)`);
  }

  // 2. Prow Stair cavern back wall shows subtle cool wet-limestone karst seep veins (unified P.karst, 0 teal P.jade[4] stripes)
  const gal = world.pieces.find((pc) => pc.plane === "play" && pc.kind === "stairgallery");
  assert.ok(gal, "Prow Stair stairgallery exists");
  const pts = gal.p.pts;
  const gBuf = new IdxBuf(540, 420, Math.round(pts[0] + 10), Math.round(Math.min(pts[1], pts[3]) - 125));
  painter("stairgallery").paint(ctxFor(gBuf, 1, gal.x, gal.y, gal.seed), gal.p);
  const karstSeep = new Set([P.karst[4], P.karst[5], P.karst[6], P.karst[7], P.karst[8]]);
  let karstPx = 0, tealPx = 0;
  for (let i = 0; i < gBuf.px.length; i++) {
    const v = gBuf.px[i];
    if (karstSeep.has(v)) karstPx++;
    if (v === P.jade[4]) tealPx++;
  }
  assert.equal(tealPx, 0, `Prow Stair cavern seep must paint 0 teal P.jade[4] stripes (got ${tealPx})`);
  assert.ok(karstPx >= 900, `Prow Stair cavern back wall must show cool wet-limestone karst seep depth (got ${karstPx}px)`);

  // 3. Hoai Pho moored sampans, stone bridge/quay footings & timber pier pilings carry delicate sky.lapfoam waterline meniscus
  for (let i = 0; i < 4; i++) {
    const sp = world.sprites.find((s) => s.id === `hp-sampan-lap-${i}`);
    assert.ok(sp && sp.plane === "front" && sp.kind === "sky.lapfoam" && sp.frames === 8 && sp.fps === 5 && sp.reflect === false, `W21 hp-sampan-lap-${i} registered cleanly`);
  }
  for (const id of ["hp-quay-lap-corner", "hp-bridge-lap-w", "hp-bridge-lap-e"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "front" && sp.kind === "sky.lapfoam" && sp.frames === 8 && sp.reflect === false, `W21 ${id} registered cleanly`);
  }
  const pileLaps = world.sprites.filter((s) => s.id.startsWith("hp-pile-lap-"));
  assert.ok(pileLaps.length >= 40, `Hoai Pho registers waterline meniscus collars across front pier pilings (got ${pileLaps.length})`);
  for (const sp of pileLaps) {
    assert.ok(sp.plane === "front" && sp.kind === "sky.lapfoam" && sp.frames === 8 && sp.reflect === false, `W21 ${sp.id} valid`);
    assert.ok(!(sp.x > h(156.2) && sp.x < h(161.8)), `W21 ${sp.id} stays clear of Chua Cau open water arches (x=${(sp.x / 96).toFixed(2)}H)`);
    assert.ok(!(sp.x > h(189.2) && sp.x < h(199.0)), `W21 ${sp.id} stays clear of splash pool landing zone (x=${(sp.x / 96).toFixed(2)}H)`);
  }
  // Verify sky.lapfoam animates cleanly on sample piling collar
  const sampleLap = pileLaps[0];
  const lb = painter("sky.lapfoam").bounds(sampleLap.p);
  const lf0 = new IdxBuf(Math.ceil(lb[2] - lb[0]) + 4, Math.ceil(lb[3] - lb[1]) + 4, Math.floor(lb[0]) - 2, Math.floor(lb[1]) - 2);
  const lf2 = new IdxBuf(lf0.w, lf0.h, lf0.ox, lf0.oy);
  painter("sky.lapfoam").paint(ctxFor(lf0, 1, 0, 0, sampleLap.seed), { ...sampleLap.p, frame: 0 });
  painter("sky.lapfoam").paint(ctxFor(lf2, 1, 0, 0, sampleLap.seed), { ...sampleLap.p, frame: 2 });
  let lDiff = 0;
  for (let i = 0; i < lf0.px.length; i++) if (lf0.px[i] !== lf2.px[i]) lDiff++;
  assert.ok(lDiff >= 24, `W21 Hoai Pho piling meniscus must animate crisply f0->f2 (diff=${lDiff}px)`);
});

test("Round 43 W22: Shiraito 37-deg ramp wet-moss rockwork, Ink Palace forecourt join & Kagami Lift-Tower waterfall mist", () => {
  const world = buildWorld();

  // 1. Shiraito 37-deg climbing ramp wet-limestone ribs & clinging alpine moss (0 P.ink, rich P.karst & P.moss)
  const rib = world.pieces.find((pc) => pc.plane === "play" && pc.kind === "rampwetrib");
  assert.ok(rib, "Shiraito 37-deg ramp rampwetrib piece exists");
  const pts = rib.p.pts;
  const rBuf = new IdxBuf(1180, 1480, Math.round(pts[0]), Math.round(Math.min(pts[1], pts[pts.length - 1])));
  painter("rampwetrib").paint(ctxFor(rBuf, 1, rib.x, rib.y, rib.seed), rib.p);
  const wetKarst = new Set([P.karst[4], P.karst[5], P.karst[6], P.karst[7], P.karst[8]]);
  const mossSet = new Set([P.moss[3], P.moss[4], P.moss[5], P.pine[3]]);
  let karstPx = 0, mossPx = 0, inkPx = 0;
  for (let i = 0; i < rBuf.px.length; i++) {
    const v = rBuf.px[i];
    if (wetKarst.has(v)) karstPx++;
    if (mossSet.has(v)) mossPx++;
    if (v === P.ink) inkPx++;
  }
  assert.equal(inkPx, 0, `Shiraito 37-deg ramp wet ribs must paint 0 P.ink pixels (got ${inkPx})`);
  assert.ok(karstPx >= 6000, `Shiraito 37-deg ramp must paint rich cool wet-limestone moisture ribs (got ${karstPx}px)`);
  assert.ok(mossPx >= 1800, `Shiraito 37-deg ramp must paint clinging alpine moss cushions (got ${mossPx}px)`);
  for (const id of ["shiraito-ramp-vines-w", "shiraito-ramp-vines-e"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "play" && sp.kind === "swayvine" && sp.frames === 6 && sp.reflect === false, `W22 ${id} registered cleanly`);
  }

  // 2. Ink Palace west forecourt masonry-to-cliff join boulders & swaying cliff vines (strictly below FLOOR_Y)
  const fHeap = world.sprites.find((s) => s.id === "palace-forecourt-cliff-heap");
  assert.ok(fHeap && fHeap.plane === "play" && fHeap.kind === "op.heap" && fHeap.y > h(58.5) && fHeap.reflect === false, "Ink Palace west forecourt cliff-join mossy boulders registered cleanly below FLOOR_Y");
  for (const id of ["palace-forecourt-vines-w", "palace-forecourt-vines-e"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "play" && sp.kind === "swayvine" && sp.frames === 6 && sp.reflect === false, `W22 ${id} registered cleanly`);
  }

  // 3. Kagami lower Lift-Tower waterfall mist & downward cascade spray animate cleanly & reflect into Kagami Lake
  for (const [id, kind, minDiff] of [
    ["kagami-lift-falls-mist", "sky.fallsmist", 120],
    ["kagami-lift-falls-spray", "cascadespray", 80],
  ]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "back" && sp.kind === kind && sp.frames === 6 && sp.reflect === true, `W22 ${id} registered cleanly`);
    const b = painter(kind).bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(b[2] - b[0]) + 4, Math.ceil(b[3] - b[1]) + 4, Math.floor(b[0]) - 2, Math.floor(b[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter(kind).paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter(kind).paint(ctxFor(f2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let diff = 0;
    for (let i = 0; i < f0.px.length; i++) if (f0.px[i] !== f2.px[i]) diff++;
    assert.ok(diff >= minDiff, `W22 ${id} must animate crisply f0->f2 (diff=${diff}px)`);
  }
});

test("Round 44 W23: Hoai Pho West Shore quay & back-lagoon stilt waterline depth + Ink Palace east terrace cliff corbels", () => {
  const world = buildWorld();

  // 1. Hoai Pho West Shore stone quay wet tide darkening & sky-jade meniscus (0 P.ink, 0 P.cloud[0] chalk blobs)
  for (let i = 0; i < 6; i++) {
    const sp = world.sprites.find((s) => s.id === `hp-west-quay-wet-${i}`);
    assert.ok(sp && sp.plane === "front" && sp.kind === "lagoonwetbase" && sp.p?.kind === "quay" && sp.frames === 8 && sp.fps === 5 && sp.reflect === false, `W23 hp-west-quay-wet-${i} registered cleanly`);
  }
  const qSample = world.sprites.find((s) => s.id === "hp-west-quay-wet-1");
  const qb = painter("lagoonwetbase").bounds(qSample.p);
  const qf0 = new IdxBuf(Math.ceil(qb[2] - qb[0]) + 4, Math.ceil(qb[3] - qb[1]) + 4, Math.floor(qb[0]) - 2, Math.floor(qb[1]) - 2);
  const qf2 = new IdxBuf(qf0.w, qf0.h, qf0.ox, qf0.oy);
  painter("lagoonwetbase").paint(ctxFor(qf0, 1, 0, 0, qSample.seed), { ...qSample.p, frame: 0 });
  painter("lagoonwetbase").paint(ctxFor(qf2, 1, 0, 0, qSample.seed), { ...qSample.p, frame: 2 });
  let qDiff = 0, qInk = 0, qChalk = 0, qDamp = 0;
  for (let i = 0; i < qf0.px.length; i++) {
    if (qf0.px[i] !== qf2.px[i]) qDiff++;
    if (qf0.px[i] === P.ink || qf2.px[i] === P.ink) qInk++;
    if (qf0.px[i] === P.cloud[0] || qf2.px[i] === P.cloud[0]) qChalk++;
    if (qf0.px[i] === P.karst[6] || qf0.px[i] === P.karst[7]) qDamp++;
  }
  assert.equal(qInk, 0, `W23 West Shore quay wet base paints 0 P.ink (got ${qInk})`);
  assert.equal(qChalk, 0, `W23 West Shore quay meniscus paints 0 chalk-white P.cloud[0] blobs (got ${qChalk})`);
  assert.ok(qDamp >= 60, `W23 West Shore quay paints damp capillary stone darkening (got ${qDamp}px)`);
  assert.ok(qDiff >= 40, `W23 West Shore quay meniscus animates cleanly f0->f2 (diff=${qDiff}px)`);

  // 2. Hoai Pho 10 recessed back-lagoon stilt waterline bases (plane: back, fade: 0.28, 0 P.ink, 0 chalk blobs)
  for (let i = 0; i < 10; i++) {
    const sp = world.sprites.find((s) => s.id === `hp-bg-wetbase-${i}`);
    assert.ok(sp && sp.plane === "back" && sp.kind === "lagoonwetbase" && sp.p?.kind === "stilt" && sp.fade === 0.28 && sp.frames === 8 && sp.reflect === false, `W23 hp-bg-wetbase-${i} registered cleanly`);
  }
  const sSample = world.sprites.find((s) => s.id === "hp-bg-wetbase-6");
  const sb = painter("lagoonwetbase").bounds(sSample.p);
  const sf0 = new IdxBuf(Math.ceil(sb[2] - sb[0]) + 4, Math.ceil(sb[3] - sb[1]) + 4, Math.floor(sb[0]) - 2, Math.floor(sb[1]) - 2);
  const sf2 = new IdxBuf(sf0.w, sf0.h, sf0.ox, sf0.oy);
  painter("lagoonwetbase").paint(ctxFor(sf0, 1, 0, 0, sSample.seed), { ...sSample.p, frame: 0 });
  painter("lagoonwetbase").paint(ctxFor(sf2, 1, 0, 0, sSample.seed), { ...sSample.p, frame: 2 });
  let sDiff = 0, sInk = 0, sChalk = 0;
  for (let i = 0; i < sf0.px.length; i++) {
    if (sf0.px[i] !== sf2.px[i]) sDiff++;
    if (sf0.px[i] === P.ink || sf2.px[i] === P.ink) sInk++;
    if (sf0.px[i] === P.cloud[0] || sf2.px[i] === P.cloud[0]) sChalk++;
  }
  assert.equal(sInk, 0, `W23 recessed lagoon stilt waterline paints 0 P.ink (got ${sInk})`);
  assert.equal(sChalk, 0, `W23 recessed lagoon stilt waterline paints 0 chalk-white P.cloud[0] blobs (got ${sChalk})`);
  assert.ok(sDiff >= 30, `W23 recessed lagoon stilt meniscus animates cleanly f0->f2 (diff=${sDiff}px)`);

  // 3. Ink Palace eastern stone terrace mossy karst cliff corbels & swaying cliff vines (156..166 H, clear of Prow Stair, 0 P.ink, 0 waterline cyan)
  for (const id of ["palace-east-cliff-heap-w", "palace-east-cliff-heap-e"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "play" && sp.kind === "cliffcorbel" && sp.x >= h(156) && sp.x <= h(166) && sp.y > h(58.5) && sp.reflect === false, `W23 ${id} registered cleanly west of Prow Stair & below FLOOR_Y`);
    const cb = painter("cliffcorbel").bounds(sp.p);
    const cBuf = new IdxBuf(Math.ceil(cb[2] - cb[0]) + 4, Math.ceil(cb[3] - cb[1]) + 4, Math.floor(cb[0]) - 2, Math.floor(cb[1]) - 2);
    painter("cliffcorbel").paint(ctxFor(cBuf, 1, 0, 0, sp.seed), sp.p);
    let cInk = 0, cJade = 0, cKarst = 0;
    const jadeSet = new Set(P.jade);
    const karstSet = new Set(P.karst);
    for (let i = 0; i < cBuf.px.length; i++) {
      const v = cBuf.px[i];
      if (v === P.ink) cInk++;
      if (jadeSet.has(v)) cJade++;
      if (karstSet.has(v)) cKarst++;
    }
    assert.equal(cInk, 0, `W23 ${id} paints 0 P.ink (got ${cInk})`);
    assert.equal(cJade, 0, `W23 ${id} dry cliff corbel paints 0 waterline P.jade pixels (got ${cJade})`);
    assert.ok(cKarst >= 1800, `W23 ${id} paints stratified cool-slate karst rockwork (got ${cKarst}px)`);
  }
  for (const id of ["palace-east-vines-1", "palace-east-vines-2", "palace-east-vines-3"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "play" && sp.kind === "swayvine" && sp.frames === 6 && sp.x >= h(156) && sp.x <= h(166) && sp.reflect === false, `W23 ${id} registered cleanly`);
  }
});

test("Round 45 W24: Gate Road Span 1 arch soffit moss/cove mist & P3 Pillar Hop/Kumoji misty spire crown recession", () => {
  const world = buildWorld();

  // 1. Gate Road Span 1 western climb arch soffit vines, abutment cliff corbel & rising Kagami East Cove mist
  for (const id of ["gate-span1-vines-w", "gate-span1-vines-e"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "play" && sp.kind === "swayvine" && sp.frames === 6 && sp.reflect === false, `W24 ${id} registered cleanly`);
  }
  const corbel = world.sprites.find((s) => s.id === "gate-span1-corbel-w");
  assert.ok(corbel && corbel.plane === "play" && corbel.kind === "cliffcorbel" && corbel.x <= h(110.2) && corbel.reflect === false, "W24 gate-span1-corbel-w anchored cleanly on west cliff abutment clear of open arch");
  const mist = world.sprites.find((s) => s.id === "gate-span1-cove-mist");
  assert.ok(mist && mist.plane === "back" && mist.kind === "cascadespray" && mist.p?.deckMist === true && mist.p?.haze === true && mist.frames === 6 && mist.reflect === false, "W24 gate-span1-cove-mist registered cleanly");
  const mb = painter("cascadespray").bounds(mist.p);
  const mf0 = new IdxBuf(Math.ceil(mb[2] - mb[0]) + 4, Math.ceil(mb[3] - mb[1]) + 4, Math.floor(mb[0]) - 2, Math.floor(mb[1]) - 2);
  const mf2 = new IdxBuf(mf0.w, mf0.h, mf0.ox, mf0.oy);
  painter("cascadespray").paint(ctxFor(mf0, 1, 0, 0, mist.seed), { ...mist.p, frame: 0 });
  painter("cascadespray").paint(ctxFor(mf2, 1, 0, 0, mist.seed), { ...mist.p, frame: 2 });
  let mDiff = 0;
  for (let i = 0; i < mf0.px.length; i++) if (mf0.px[i] !== mf2.px[i]) mDiff++;
  assert.ok(mDiff >= 100, `W24 gate-span1-cove-mist animates crisply f0->f2 (diff=${mDiff}px)`);

  // 2. Recessed P3 back-plane Pillar Hop & Kumoji spires (haze = 0.28) use cool alpine pine-slate crowns (0 bright lime P.moss[2..3], 0 P.ink)
  const p3Spires = world.pieces.filter((pc) => pc.plane === "back" && pc.kind === "pillar" && pc.p?.crown === true && pc.x >= h(230) && pc.x <= h(252));
  assert.ok(p3Spires.length >= 3, `Pillar Hop has >=3 recessed P3 spires (got ${p3Spires.length})`);
  const pineSet = new Set([P.pine[0], P.pine[1], P.pine[2], P.pine[3], P.moss[5]]);
  let pinePx = 0, brightLimePx = 0, inkPx = 0;
  for (const sp of p3Spires.slice(0, 3)) {
    const sBuf = new IdxBuf(220, 140, -110, -48);
    painter("pillar").paint(ctxFor(sBuf, 1, 0, 0, sp.seed), sp.p);
    for (let i = 0; i < sBuf.px.length; i++) {
      const v = sBuf.px[i];
      if (pineSet.has(v)) pinePx++;
      if (v === P.moss[2] || v === P.moss[3]) brightLimePx++;
      if (v === P.ink) inkPx++;
    }
  }
  assert.equal(inkPx, 0, `W24 recessed P3 spire crowns paint 0 P.ink (got ${inkPx})`);
  assert.equal(brightLimePx, 0, `W24 recessed P3 spire crowns paint 0 bright-lime P.moss[2..3] slabs (got ${brightLimePx})`);
  assert.ok(pinePx >= 1500, `W24 recessed P3 spires paint rich misty alpine pine-slate crowns & tendrils (got ${pinePx}px)`);
});

test("Round 46 W25: Western Pass chiseled cliff corbels, swaying vines & far-west shore wet-limestone meniscus", () => {
  const world = buildWorld();

  // 1. Western Pass far-west wooded headland waterline meniscus (back plane, 0 P.ink, 0 chalk blobs)
  for (const id of ["wpass-headland-wet-w", "wpass-headland-wet-e"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "back" && sp.kind === "lagoonwetbase" && sp.p?.kind === "stilt" && sp.frames === 8 && sp.reflect === false, `W25 ${id} registered cleanly`);
  }

  // 2. Western Pass chiseled mossy karst cliff corbels & swaying alpine vines (strictly below walk ridge, 0 P.ink, 0 waterline cyan)
  for (const id of ["wpass-cliff-corbel-w", "wpass-cliff-corbel-m", "wpass-cliff-corbel-e"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "play" && sp.kind === "cliffcorbel" && sp.x >= h(24) && sp.x <= h(39) && sp.y >= h(61.5) && sp.reflect === false, `W25 ${id} registered cleanly below Western Pass ridge`);
    const cb = painter("cliffcorbel").bounds(sp.p);
    const cBuf = new IdxBuf(Math.ceil(cb[2] - cb[0]) + 4, Math.ceil(cb[3] - cb[1]) + 4, Math.floor(cb[0]) - 2, Math.floor(cb[1]) - 2);
    painter("cliffcorbel").paint(ctxFor(cBuf, 1, 0, 0, sp.seed), sp.p);
    const jadeSet = new Set(P.jade);
    let cInk = 0, cJade = 0;
    for (let i = 0; i < cBuf.px.length; i++) {
      if (cBuf.px[i] === P.ink) cInk++;
      if (jadeSet.has(cBuf.px[i])) cJade++;
    }
    assert.equal(cInk, 0, `W25 ${id} paints 0 P.ink (got ${cInk})`);
    assert.equal(cJade, 0, `W25 ${id} dry cliff corbel paints 0 waterline P.jade pixels (got ${cJade})`);
  }
  for (const id of ["wpass-cliff-vines-w", "wpass-cliff-vines-m", "wpass-cliff-vines-e"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "play" && sp.kind === "swayvine" && sp.frames === 6 && sp.reflect === false, `W25 ${id} registered cleanly`);
  }

  // 3. Western Pass far-west shore wet-limestone tide darkening, lap-foam meniscus & swaying marsh reeds
  const sw = world.sprites.find((s) => s.id === "wpass-shore-wet");
  assert.ok(sw && sw.plane === "front" && sw.kind === "lagoonwetbase" && sw.p?.kind === "quay" && sw.frames === 8 && sw.reflect === false, "W25 wpass-shore-wet registered cleanly");
  for (const id of ["wpass-shallows-lap-w", "wpass-jetty-west-lap"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "front" && sp.kind === "sky.lapfoam" && sp.frames === 8 && sp.reflect === false, `W25 ${id} registered cleanly`);
  }
  const wr = world.sprites.find((s) => s.id === "wpass-shore-reeds-far");
  assert.ok(wr && wr.plane === "front" && wr.kind === "op.reeds" && wr.frames === 8 && wr.reflect === false, "W25 wpass-shore-reeds-far registered cleanly");
});

test("Round 47 W26: Western Pass / Kagami distant sea-stack wet-limestone tide rims, mist skirts & mirrored waterfall bases", () => {
  const world = buildWorld();

  // 1. All 3 Western Pass / Kagami mid-plane sea-stack base sprites paint strictly above y=0 (reflect: true, 0 P.ink, 0 chalk blobs)
  for (const id of ["kagami-seastack-base-w1", "kagami-seastack-base-w2", "kagami-seastack-base-w3"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "mid" && sp.kind === "seastackbase" && sp.frames === 6 && sp.reflect === true, `W26 ${id} registered cleanly`);
    const sb = painter("seastackbase").bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(sb[2] - sb[0]) + 4, Math.ceil(sb[3] - sb[1]) + 4, Math.floor(sb[0]) - 2, Math.floor(sb[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("seastackbase").paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter("seastackbase").paint(ctxFor(f2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let diff = 0, inkPx = 0, dampPx = 0, belowWater = 0;
    for (let y = 0; y < f0.h; y++) {
      const ly = f0.oy + y + 0.5;
      for (let x = 0; x < f0.w; x++) {
        const v0 = f0.px[y * f0.w + x], v2 = f2.px[y * f0.w + x];
        if (v0 !== v2) diff++;
        if (v0 === P.ink || v2 === P.ink) inkPx++;
        if (v0 === P.karst[6] || v0 === P.karst[7]) dampPx++;
        if (ly > 1 && (v0 || v2)) belowWater++;
      }
    }
    assert.equal(inkPx, 0, `W26 ${id} paints 0 P.ink (got ${inkPx})`);
    assert.equal(belowWater, 0, `W26 ${id} stays strictly above waterline ly <= 0 for seam-free reflections (got ${belowWater}px below)`);
    assert.ok(dampPx >= 180, `W26 ${id} paints damp wet-limestone waterline tide rim (got ${dampPx}px)`);
    assert.ok(diff >= 80, `W26 ${id} low mist skirt & meniscus animate crisply f0->f2 (diff=${diff}px)`);
  }

  // 2. Both Western Pass sea-stack waterfalls dissolve into mirrored sky.fallsmist spray plumes
  for (const id of ["kagami-seastack-falls-w1", "kagami-seastack-falls-w2"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "mid" && sp.kind === "sky.fallsmist" && sp.frames === 6 && sp.reflect === true, `W26 ${id} registered cleanly`);
  }
});

test("Round 48 W27: Great Massif mid-shelf waterfall mist puffs & Kumoji Viaduct pier-to-rock mossy corbels", () => {
  const world = buildWorld();

  // 1. All 3 Kagami Great Massif cliff-ledge waterfall mist puffs use silky mirrored deckMist+haze (0 P.ink)
  for (const id of ["kagami-massif-shelf-mist-top", "kagami-massif-shelf-mist-main", "kagami-massif-shelf-mist-w"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(
      sp && sp.plane === "mid" && sp.kind === "cascadespray" && sp.p?.deckMist === true && sp.p?.haze === true && sp.frames === 6 && sp.reflect === true,
      `W27 ${id} registered cleanly`,
    );
    const sb = painter("cascadespray").bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(sb[2] - sb[0]) + 4, Math.ceil(sb[3] - sb[1]) + 4, Math.floor(sb[0]) - 2, Math.floor(sb[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("cascadespray").paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter("cascadespray").paint(ctxFor(f2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let diff = 0, inkPx = 0;
    for (let i = 0; i < f0.px.length; i++) {
      if (f0.px[i] !== f2.px[i]) diff++;
      if (f0.px[i] === P.ink || f2.px[i] === P.ink) inkPx++;
    }
    assert.equal(inkPx, 0, `W27 ${id} paints 0 P.ink (got ${inkPx})`);
    assert.ok(diff >= 30, `W27 ${id} cliff-ledge mist puff animates smoothly f0->f2 (diff=${diff}px)`);
  }

  // 2. All 4 Kumoji Viaduct pier-to-monolith footing corbels paint dry chiseled mossy limestone (0 P.ink, 0 waterline P.jade)
  const karstSet = new Set(P.karst);
  const jadeSet = new Set(P.jade);
  for (const id of ["kumoji-pier-corbel-279", "kumoji-pier-corbel-293", "kumoji-pier-corbel-307", "kumoji-pier-corbel-321"]) {
    const pc = world.sprites.find((p) => p.id === id);
    assert.ok(pc && pc.plane === "play" && pc.kind === "cliffcorbel" && pc.frames === 1 && pc.reflect === false, `W27 ${id} registered cleanly`);
    const pb = painter("cliffcorbel").bounds(pc.p);
    const buf = new IdxBuf(Math.ceil(pb[2] - pb[0]) + 4, Math.ceil(pb[3] - pb[1]) + 4, Math.floor(pb[0]) - 2, Math.floor(pb[1]) - 2);
    painter("cliffcorbel").paint(ctxFor(buf, 1, 0, 0, pc.seed), pc.p);
    let inkPx = 0, jadePx = 0, karstPx = 0;
    for (let i = 0; i < buf.px.length; i++) {
      const v = buf.px[i];
      if (!v) continue;
      if (v === P.ink) inkPx++;
      if (jadeSet.has(v)) jadePx++;
      if (karstSet.has(v)) karstPx++;
    }
    assert.equal(inkPx, 0, `W27 ${id} paints 0 P.ink (got ${inkPx})`);
    assert.equal(jadePx, 0, `W27 ${id} paints 0 waterline P.jade on dry cliff footing (got ${jadePx})`);
    assert.ok(karstPx >= 900, `W27 ${id} paints rich chiseled limestone strata (got ${karstPx}px)`);
  }

  // 3. All 3 Kumoji Viaduct pier footing vines drape cleanly on play plane
  for (const id of ["kumoji-pier-vines-279", "kumoji-pier-vines-293", "kumoji-pier-vines-321"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "play" && sp.kind === "swayvine" && sp.frames === 6 && sp.reflect === false, `W27 ${id} registered cleanly`);
  }
});

test("Round 49 W28: The Peak wind-swaying summit pines & eastern terrace/root mossy karst corbels", () => {
  const world = buildWorld();

  // 1. Both Peak summit pines are live 8f @ 4fps peakpine sprites registered BEFORE master-tie (0 ghost op.pine doubles!)
  const tieIdx = world.sprites.findIndex((s) => s.id === "master-tie");
  assert.ok(tieIdx >= 0, "W28 master-tie sprite present");
  const staticPeakPines = world.pieces.filter((p) => p.kind === "op.pine" && p.x >= 366 * 96 && p.x <= 378 * 96 && p.y <= 36 * 96);
  assert.equal(staticPeakPines.length, 0, `W28 zero static op.pine ghost doubles remain on The Peak (got ${staticPeakPines.length})`);

  for (const id of ["peak-pine-center", "peak-pine-east"]) {
    const idx = world.sprites.findIndex((s) => s.id === id);
    assert.ok(idx >= 0 && idx < tieIdx, `W28 ${id} registered BEFORE master-tie so Master Tie stands in front (idx=${idx}, tieIdx=${tieIdx})`);
    const sp = world.sprites[idx];
    assert.ok(sp.plane === "play" && sp.kind === "peakpine" && sp.frames === 8 && sp.fps === 4 && sp.reflect === false, `W28 ${id} configured cleanly`);
    const sb = painter("peakpine").bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(sb[2] - sb[0]) + 4, Math.ceil(sb[3] - sb[1]) + 4, Math.floor(sb[0]) - 2, Math.floor(sb[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("peakpine").paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter("peakpine").paint(ctxFor(f2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let canopyDiff = 0, rootDiff = 0, inkPx = 0;
    for (let y = 0; y < f0.h; y++) {
      const ly = f0.oy + y + 0.5;
      for (let x = 0; x < f0.w; x++) {
        const v0 = f0.px[y * f0.w + x], v2 = f2.px[y * f0.w + x];
        if (v0 === P.ink || v2 === P.ink) inkPx++;
        if (v0 !== v2) {
          if (ly >= -8) rootDiff++;
          else canopyDiff++;
        }
      }
    }
    assert.equal(inkPx, 0, `W28 ${id} paints 0 P.ink (got ${inkPx})`);
    assert.equal(rootDiff, 0, `W28 ${id} roots stay 100% locked onto karst rock (rootDiff=${rootDiff}px)`);
    assert.ok(canopyDiff >= 400, `W28 ${id} upper boughs & needle pads sway smoothly f0->f2 (canopyDiff=${canopyDiff}px)`);
  }

  // 2. All 3 Peak eastern-terrace & pine-root cliffcorbel pieces paint dry chiseled mossy karst rock (0 P.ink, 0 waterline P.jade)
  const peakCorbels = world.pieces.filter((p) => p.kind === "cliffcorbel" && p.x >= 370 * 96 && p.x <= 378 * 96 && p.y <= 36 * 96);
  assert.equal(peakCorbels.length, 3, `W28 3 Peak mossy karst corbels placed (got ${peakCorbels.length})`);
  assert.ok(peakCorbels.some((p) => p.p?.solid === true && p.z === 0), "W28 eastern terrace lip corbel uses crisp solid overhang behind deck");
  const jadeSet = new Set(P.jade);
  for (const pc of peakCorbels) {
    const pb = painter("cliffcorbel").bounds(pc.p);
    const buf = new IdxBuf(Math.ceil(pb[2] - pb[0]) + 4, Math.ceil(pb[3] - pb[1]) + 4, Math.floor(pb[0]) - 2, Math.floor(pb[1]) - 2);
    painter("cliffcorbel").paint(ctxFor(buf, 1, 0, 0, pc.seed), pc.p);
    let inkPx = 0, jadePx = 0;
    for (let i = 0; i < buf.px.length; i++) {
      if (buf.px[i] === P.ink) inkPx++;
      if (jadeSet.has(buf.px[i])) jadePx++;
    }
    assert.equal(inkPx, 0, "W28 Peak cliffcorbel paints 0 P.ink");
    assert.equal(jadePx, 0, "W28 Peak cliffcorbel paints 0 waterline P.jade");
  }

  // 3. Peak eastern cliff overhang vines drape cleanly on play plane
  const pv = world.sprites.find((s) => s.id === "peak-east-cliff-vines");
  assert.ok(pv && pv.plane === "play" && pv.kind === "swayvine" && pv.frames === 6 && pv.reflect === false, "W28 peak-east-cliff-vines registered cleanly");
});

test("Round 50 W29: Kagami Lift-Tower Great Pine & Prize Court East Launch Pine live breeze flex (0 ghost doubles, 0 P.ink)", () => {
  const world = buildWorld();

  // 1. Kagami Lift-Tower Great Pine: upgraded in Round 69 to crisp 1:1 NB3 pixel-art `kagami-great-east-pine`
  //    (zero static op.pine or procedural peakpine worm-trunk at 108.72 H, registered BEFORE lift-top-station, reflect: true!)
  const oldJettyPine = world.pieces.filter((p) => (p.kind === "op.pine" || p.kind === "peakpine") && p.x >= 107 * 96 && p.x <= 110 * 96);
  assert.equal(oldJettyPine.length, 0, `W29/R69 zero old procedural pine at Kagami Lift Tower (got ${oldJettyPine.length})`);
  const greatPineIdx = world.sprites.findIndex((s) => s.id === "kagami-great-east-pine");
  const liftIdx = world.sprites.findIndex((s) => s.id === "lift-top-station");
  assert.ok(greatPineIdx >= 0 && greatPineIdx < liftIdx, `W29/R69 kagami-great-east-pine registered BEFORE lift-top-station (${greatPineIdx} < ${liftIdx})`);
  const greatPine = world.sprites[greatPineIdx];
  assert.ok(greatPine.plane === "play" && greatPine.kind === "frames" && greatPine.reflect === true, "W29/R69 kagami-great-east-pine configured cleanly with live lake reflection");
  assertLosslessPart("/art/parts/kagami-great-east-pine/", 1);

  // 2. Prize Court East Launch Cliff Pine: live 8f @ 4fps near-plane nearpinesway sprite (0 ghost double, west nearpine intact for manifest parity)
  const remainingNearPines = world.pieces.filter((p) => p.kind === "court.nearpine");
  assert.equal(remainingNearPines.length, 1, `W29 only west court.nearpine remains static for manifest parity (got ${remainingNearPines.length})`);
  assert.ok(Number(remainingNearPines[0].p?.lean) > 0, "W29 remaining static nearpine is west (lean > 0)");
  const eastLaunch = world.sprites.find((s) => s.id === "court-east-launch-pine");
  assert.ok(eastLaunch && eastLaunch.plane === "near" && eastLaunch.kind === "nearpinesway" && eastLaunch.frames === 8 && eastLaunch.fps === 4 && eastLaunch.reflect === false, "W29 court-east-launch-pine registered cleanly");
  {
    const bb = painter("nearpinesway").bounds(eastLaunch.p);
    const f0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("nearpinesway").paint(ctxFor(f0, 1, 0, 0, eastLaunch.seed), { ...eastLaunch.p, frame: 0 });
    painter("nearpinesway").paint(ctxFor(f2, 1, 0, 0, eastLaunch.seed), { ...eastLaunch.p, frame: 2 });
    let canopyDiff = 0, rootDiff = 0, inkPx = 0;
    for (let y = 0; y < f0.h; y++) {
      const ly = f0.oy + y + 0.5;
      for (let x = 0; x < f0.w; x++) {
        const v0 = f0.px[y * f0.w + x], v2 = f2.px[y * f0.w + x];
        if (v0 === P.ink || v2 === P.ink) inkPx++;
        if (v0 !== v2) {
          if (ly >= -60) rootDiff++;
          else canopyDiff++;
        }
      }
    }
    assert.equal(inkPx, 0, `W29 court-east-launch-pine paints 0 P.ink (got ${inkPx})`);
    assert.equal(rootDiff, 0, `W29 court-east-launch-pine cliff-fissure roots & lower trunk stay 0px locked (rootDiff=${rootDiff})`);
    assert.ok(canopyDiff >= 8000, `W29 court-east-launch-pine boughs & tufted crowns sway smoothly f0->f2 (canopyDiff=${canopyDiff}px)`);
  }
});

test("Round 51 W30: Mirrored Kagami Crag Islet Pine & Gate Road Cliffside Pines live alpine sway (0 ghost doubles, 0 P.ink)", () => {
  const world = buildWorld();

  // 1. Round 71 (W-HUNT-71-03b): Kagami Crag Islet upgraded to 1:1 unclipped NB3 `kagami-crag-pine-islet` (reflect: true, old clipped islet-crag-pine hidden!)
  const cragArt = world.sprites.find((s) => s.id === "kagami-crag-pine-islet");
  assert.ok(cragArt && cragArt.plane === "back" && cragArt.kind === "frames" && cragArt.reflect === true && cragArt.seed === 7919 * 3102, "W30/R71 kagami-crag-pine-islet placed with live Kagami Lake reflection");
  const cragPine = world.sprites.find((s) => s.id === "islet-crag-pine");
  assert.ok(cragPine && cragPine.hidden === true, "W30/R71 legacy clipped islet-crag-pine hidden (zero ghost double)");

  // 2. Both Gate Road cliffside pines upgraded to 1:1 NB3 `gateroad-cliff-pine` sprites registered BEFORE gate-garland-0 (0 static op.pine ghost doubles!)
  const staticGatePines = world.pieces.filter((p) => p.kind === "op.pine" && p.x >= 110 * 96 && p.x <= 132 * 96);
  assert.equal(staticGatePines.length, 0, `W30 zero static op.pine ghost doubles remain on Gate Road (got ${staticGatePines.length})`);
  const garlandIdx = world.sprites.findIndex((s) => s.id === "gate-garland-0");
  assert.ok(garlandIdx >= 0, "W30 gate-garland-0 present");
  for (const id of ["gate-pine-west", "gate-pine-terrace"]) {
    const idx = world.sprites.findIndex((s) => s.id === id);
    assert.ok(idx >= 0 && idx < garlandIdx, `W30 ${id} registered BEFORE gate-garland-0 (${idx} < ${garlandIdx})`);
    const sp = world.sprites[idx];
    assert.ok(sp.plane === "play" && sp.kind === "frames" && sp.p?.sets?.[0]?.base === "/art/parts/gateroad-cliff-pine/" && sp.reflect === false, `W30/R70 ${id} uses 1:1 NB3 gateroad-cliff-pine`);
  }
});

test("Round 52 W31: Animated East Pavilion 4F Imperial Kite & Kagami Reedbed Islet Lantern Flame (0 P.ink)", () => {
  const world = buildWorld();

  // 1. East Pavilion 4F Imperial Kite: Round 77 upgraded to 8-frame fine-1:1 NB3 `shanshui-imperial-kite` (`kind: "frames"`, 8f @ 6fps, 0 Bayer, 0 P.ink fallback)
  const kt = world.sprites.find((s) => s.id === "kite");
  assert.ok(kt && kt.plane === "play" && kt.kind === "frames" && kt.p?.sets?.[0]?.base === "/art/parts/shanshui-imperial-kite/" && kt.frames === 8 && kt.fps === 6 && kt.reflect === false, "W31/R77 kite sprite uses 8-frame fine-1:1 NB3 shanshui-imperial-kite (8f @ 6fps)");
  assertLosslessPart("/art/parts/shanshui-imperial-kite/", 8);
  {
    const bb = painter("kite").bounds({});
    const f0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("kite").paint(ctxFor(f0, 1, 0, 0, kt.seed), { frame: 0 });
    painter("kite").paint(ctxFor(f2, 1, 0, 0, kt.seed), { frame: 2 });
    let diff = 0, inkPx = 0;
    for (let i = 0; i < f0.px.length; i++) {
      if (f0.px[i] !== f2.px[i]) diff++;
      if (f0.px[i] === P.ink || f2.px[i] === P.ink) inkPx++;
    }
    assert.equal(inkPx, 0, `W31 kite fallback paints 0 P.ink (got ${inkPx})`);
    assert.ok(diff >= 3500, `W31 kite fallback animates crisply f0->f2 (diff=${diff}px)`);
  }

  // 2. Kagami Reedbed Stone Lantern: warm breathing amber firebox flame locked 0px to reedbed islet & mirrored in Kagami Lake
  const rb = world.pieces.find((p) => p.kind === "op.islet" && p.p?.kind === "reedbed");
  assert.ok(rb && rb.plane === "back" && rb.seed === 7919 * 3100, "W31 reedbed islet piece present with exact seed");
  const fl = world.sprites.find((s) => s.id === "islet-reedbed-flame");
  assert.ok(fl && fl.plane === "back" && fl.kind === "op.islet" && fl.p?.kind === "reedbed" && fl.p?.part === "flame" && fl.frames === 8 && fl.fps === 5 && fl.reflect === true && fl.seed === 7919 * 3100, "W31 islet-reedbed-flame configured cleanly with live Kagami Lake reflection");
  assert.equal(fl.x, rb.x, "W31 islet-reedbed-flame x locked 0px to reedbed islet");
  assert.equal(fl.y, rb.y, "W31 islet-reedbed-flame y locked 0px to reedbed islet");
  {
    const bb = painter("op.islet").bounds(fl.p);
    const f0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const f4 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("op.islet").paint(ctxFor(f0, 1, 0, 0, fl.seed), { ...fl.p, frame: 0 });
    painter("op.islet").paint(ctxFor(f4, 1, 0, 0, fl.seed), { ...fl.p, frame: 4 });
    let diff = 0, inkPx = 0, litPx = 0;
    for (let i = 0; i < f0.px.length; i++) {
      if (f0.px[i] || f4.px[i]) litPx++;
      if (f0.px[i] !== f4.px[i]) diff++;
      if (f0.px[i] === P.ink || f4.px[i] === P.ink) inkPx++;
    }
    assert.equal(inkPx, 0, `W31 islet-reedbed-flame paints 0 P.ink (got ${inkPx})`);
    assert.ok(litPx >= 10 && litPx <= 40, `W31 islet-reedbed-flame stays compact inside miniature firebox (litPx=${litPx})`);
    assert.ok(diff >= 6, `W31 islet-reedbed-flame breathes warmly f0->f4 (diff=${diff}px)`);
  }
});

test("Round 53 W32: 100% living play-plane pines (0 static op.pine left), Shiraito stone lantern flames & East Pavilion crown pines", () => {
  const world = buildWorld();

  // 1. ZERO remaining static play-plane op.pine pieces across the ENTIRE world!
  const staticPlayOpPines = world.pieces.filter((p) => p.plane === "play" && p.kind === "op.pine");
  assert.equal(staticPlayOpPines.length, 0, `W32 zero static play-plane op.pine pieces remain across all 12 realms (got ${staticPlayOpPines.length})`);

  // 2. All 4 Shiraito pines are live 8f @ 4fps peakpine sprites with under:true (strictly behind cottages/lanterns/bench/NPCs, 0 P.ink, 0 breezepine ghosts!)
  const oldBreeze = world.sprites.filter((s) => s.id.startsWith("shiraito-pine-breeze-"));
  assert.equal(oldBreeze.length, 0, `W32 old static-overlay shiraito-pine-breeze-* sprites removed (got ${oldBreeze.length})`);
  for (const id of ["shiraito-pine-w", "shiraito-pine-mid", "shiraito-pine-e", "shiraito-pine-ramp"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "play" && sp.kind === "peakpine" && sp.frames === 8 && sp.fps === 4 && sp.reflect === false && sp.under === true, `W32 ${id} configured cleanly with under:true`);
    const bb = painter("peakpine").bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("peakpine").paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter("peakpine").paint(ctxFor(f2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let canopyDiff = 0, rootDiff = 0, inkPx = 0;
    for (let y = 0; y < f0.h; y++) {
      const ly = f0.oy + y + 0.5;
      for (let x = 0; x < f0.w; x++) {
        const v0 = f0.px[y * f0.w + x], v2 = f2.px[y * f0.w + x];
        if (v0 === P.ink || v2 === P.ink) inkPx++;
        if (v0 !== v2) {
          if (ly >= -8) rootDiff++;
          else canopyDiff++;
        }
      }
    }
    assert.equal(inkPx, 0, `W32 ${id} paints 0 P.ink (got ${inkPx})`);
    assert.equal(rootDiff, 0, `W32 ${id} trunk roots stay 0px locked (rootDiff=${rootDiff})`);
    assert.ok(canopyDiff >= 1800, `W32 ${id} sways smoothly f0->f2 (canopyDiff=${canopyDiff}px)`);
  }

  // 3. Shiraito's 2 village stone lanterns carry live breathing court.lanternflame sprites (100% living stone lanterns!)
  for (const id of ["shiraito-lantern-flame-w", "shiraito-lantern-flame-e"]) {
    const fl = world.sprites.find((s) => s.id === id);
    assert.ok(fl && fl.plane === "play" && fl.kind === "court.lanternflame" && fl.p?.h === 118 && fl.p?.s === 0.68 && fl.frames === 8 && fl.fps === 5 && fl.reflect === false, `W32 ${id} configured cleanly`);
    const bb = painter("court.lanternflame").bounds(fl.p);
    const f0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("court.lanternflame").paint(ctxFor(f0, 1, 0, 0, fl.seed), { ...fl.p, frame: 0 });
    painter("court.lanternflame").paint(ctxFor(f2, 1, 0, 0, fl.seed), { ...fl.p, frame: 2 });
    let diff = 0;
    for (let i = 0; i < f0.px.length; i++) if (f0.px[i] !== f2.px[i]) diff++;
    assert.ok(diff >= 40, `W32 ${id} firebox flame breathes crisply f0->f2 (diff=${diff}px)`);
  }

  // 4. East Pavilion rock-crown monolith uses noCrownPines:true + live 8f @ 4fps crownPinesOnly sprite (0 ghost doubles, 0 P.ink!)
  const epCrownRock = world.pieces.find((p) => p.plane === "play" && p.kind === "pillar" && p.p?.crown === true && p.p?.noCrownPines === true);
  assert.ok(epCrownRock, "W32 East Pavilion rock peak omits static crown pines (noCrownPines:true)");
  const epPines = world.sprites.find((s) => s.id === "east-pav-crown-pines");
  assert.ok(epPines && epPines.plane === "play" && epPines.kind === "pillar" && epPines.p?.crownPinesOnly === true && epPines.frames === 8 && epPines.fps === 4 && epPines.reflect === false && epPines.seed === epCrownRock.seed, "W32 east-pav-crown-pines locked to East Pavilion monolith seed");
  assert.equal(epPines.x, epCrownRock.x, "W32 east-pav-crown-pines x locked 0px to monolith");
  assert.equal(epPines.y, epCrownRock.y, "W32 east-pav-crown-pines y locked 0px to monolith");
  {
    const bb = painter("pillar").bounds(epPines.p);
    assert.ok(bb[3] <= 60, `W32 east-pav-crown-pines uses compact crown-only bounds (y1=${bb[3]})`);
    const f0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("pillar").paint(ctxFor(f0, 1, 0, 0, epPines.seed), { ...epPines.p, frame: 0 });
    painter("pillar").paint(ctxFor(f2, 1, 0, 0, epPines.seed), { ...epPines.p, frame: 2 });
    let diff = 0, inkPx = 0;
    for (let i = 0; i < f0.px.length; i++) {
      if (f0.px[i] !== f2.px[i]) diff++;
      if (f0.px[i] === P.ink || f2.px[i] === P.ink) inkPx++;
    }
    assert.equal(inkPx, 0, `W32 east-pav-crown-pines paints 0 P.ink (got ${inkPx})`);
    assert.ok(diff >= 800, `W32 east-pav-crown-pines summit pines sway smoothly f0->f2 (diff=${diff}px)`);
  }
});

test("Round 54 W33: Kagami broken jetty-stub ripples & Kumoji Station / Pillar Hop cliffside corbels and vines", () => {
  const world = buildWorld();

  // 1. All 3 standing Kagami broken jetty-stub clusters carry live 8f @ 6fps sky.ripple rings (0 P.ink, reflect: false)
  const stubRipples = [
    ["stub-back-west-ripple", "back"],
    ["stub-back-east-ripple", "back"],
    ["stub-front-shallows-ripple", "front"],
  ];
  for (const [id, plane] of stubRipples) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === plane && sp.kind === "sky.ripple" && sp.frames === 8 && sp.fps === 6 && sp.reflect === false, `W33 ${id} registered cleanly on ${plane}`);
    const bb = painter("sky.ripple").bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("sky.ripple").paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter("sky.ripple").paint(ctxFor(f2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let diff = 0, inkPx = 0;
    for (let i = 0; i < f0.px.length; i++) {
      if (f0.px[i] !== f2.px[i]) diff++;
      if (f0.px[i] === P.ink || f2.px[i] === P.ink) inkPx++;
    }
    assert.equal(inkPx, 0, `W33 ${id} paints 0 P.ink (got ${inkPx})`);
    assert.ok(diff >= 20, `W33 ${id} ripples animate smoothly f0->f2 (diff=${diff}px)`);
  }

  // 2. Kumoji Ropeway Station anchor monolith corbel (0 P.ink, 0 waterline P.jade) + swaying alpine vines
  const sc = world.sprites.find((s) => s.id === "kumoji-station-corbel");
  assert.ok(sc && sc.plane === "play" && sc.kind === "cliffcorbel" && sc.frames === 1 && sc.reflect === false, "W33 kumoji-station-corbel registered cleanly");
  const jadeSet = new Set(P.jade);
  {
    const bb = painter("cliffcorbel").bounds(sc.p);
    const buf = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    painter("cliffcorbel").paint(ctxFor(buf, 1, 0, 0, sc.seed), sc.p);
    let inkPx = 0, jadePx = 0;
    for (let i = 0; i < buf.px.length; i++) {
      if (buf.px[i] === P.ink) inkPx++;
      if (jadeSet.has(buf.px[i])) jadePx++;
    }
    assert.equal(inkPx, 0, "W33 kumoji-station-corbel paints 0 P.ink");
    assert.equal(jadePx, 0, "W33 kumoji-station-corbel paints 0 waterline P.jade");
  }
  for (const id of ["kumoji-station-vines-w", "kumoji-station-vines-e", "kumoji-spur-vines-e", "hop-pillar-flank-vines-1", "hop-pillar-flank-vines-3", "hop-pillar-flank-vines-5"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "play" && sp.kind === "swayvine" && sp.frames === 6 && sp.fps === 6 && sp.reflect === false, `W33 ${id} registered cleanly`);
  }

  // 3. All 5 Pillar Hop spire shoulder corbels placed cleanly below walk top
  const hopCorbels = world.pieces.filter((p) => p.plane === "play" && p.kind === "cliffcorbel" && p.x >= 205 * 96 && p.x <= 248 * 96);
  assert.equal(hopCorbels.length, 5, `W33 all 5 Pillar Hop spire shoulder corbels placed (got ${hopCorbels.length})`);
});

test("Round 55 W34: Kumoji Station upper-roof bronze wind-bells, Kagami East-Cove meniscus & Gate Road arch vines", () => {
  const world = buildWorld();

  // 1. Both Kumoji Ropeway Station upper clerestory bronze wind-bells bolted 0px flush (8f @ 5fps, reflect: false)
  for (const id of ["kumoji-station-bell-w", "kumoji-station-bell-e"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "play" && sp.kind === "op.eavebell" && sp.frames === 8 && sp.fps === 5 && sp.reflect === false, `W34 ${id} registered cleanly`);
    const bb = painter("op.eavebell").bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("op.eavebell").paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter("op.eavebell").paint(ctxFor(f2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let diff = 0;
    for (let i = 0; i < f0.px.length; i++) if (f0.px[i] !== f2.px[i]) diff++;
    assert.ok(diff >= 30, `W34 ${id} wind-bell & silk tanzaku animate smoothly f0->f2 (diff=${diff}px)`);
  }

  // 2. Kagami East-Cove waterline meniscus (sky.lapfoam, front plane, 8f @ 5fps, 0 P.ink, explicit seed 7919*3048)
  const lap = world.sprites.find((s) => s.id === "kagami-east-cove-lap");
  assert.ok(lap && lap.plane === "front" && lap.kind === "sky.lapfoam" && lap.frames === 8 && lap.fps === 5 && lap.reflect === false && lap.seed === 7919 * 3048, "W34 kagami-east-cove-lap registered cleanly");
  {
    const bb = painter("sky.lapfoam").bounds(lap.p);
    const f0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("sky.lapfoam").paint(ctxFor(f0, 1, 0, 0, lap.seed), { ...lap.p, frame: 0 });
    painter("sky.lapfoam").paint(ctxFor(f2, 1, 0, 0, lap.seed), { ...lap.p, frame: 2 });
    let diff = 0, inkPx = 0;
    for (let i = 0; i < f0.px.length; i++) {
      if (f0.px[i] !== f2.px[i]) diff++;
      if (f0.px[i] === P.ink || f2.px[i] === P.ink) inkPx++;
    }
    assert.equal(inkPx, 0, `W34 kagami-east-cove-lap paints 0 P.ink (got ${inkPx})`);
    assert.ok(diff >= 20, `W34 kagami-east-cove-lap shimmers smoothly f0->f2 (diff=${diff}px)`);
  }

  // 3. All 3 Gate Road Span 1 & Span 2 stone viaduct arch hanging vine clusters registered cleanly (0 P.ink)
  for (const id of ["gate-span1-crown-vines", "gate-span2-spandrel-vines-w", "gate-span2-spandrel-vines-e"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "play" && sp.kind === "swayvine" && sp.frames === 6 && sp.fps === 6 && sp.reflect === false, `W34 ${id} registered cleanly`);
  }
});

test("Round 56 W35: Gate Road Paifang & Kagami Lift-Tower bronze wind-bells + Gate Road Span 3 arch vines", () => {
  const world = buildWorld();

  // 1. Gate Road Scarlet Paifang upper central jade horn wind-bells (front plane, 8f @ 5fps, reflect: false, explicit seeds 7919*6135..6136)
  for (const [id, expectedSeed] of [["gate-paifang-bell-w", 7919 * 6135], ["gate-paifang-bell-e", 7919 * 6136]]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "front" && sp.kind === "op.eavebell" && sp.frames === 8 && sp.fps === 5 && sp.reflect === false && sp.seed === expectedSeed, `W35 ${id} registered cleanly`);
    const bb = painter("op.eavebell").bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("op.eavebell").paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter("op.eavebell").paint(ctxFor(f2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let diff = 0;
    for (let i = 0; i < f0.px.length; i++) if (f0.px[i] !== f2.px[i]) diff++;
    assert.ok(diff >= 30, `W35 ${id} wind-bell animates smoothly f0->f2 (diff=${diff}px)`);
  }
  // Confirm Paifang twin bells sit strictly clear of gate-life-paifang lower side lanterns
  const pfLife = world.sprites.find((s) => s.id === "gate-life-paifang");
  const pfBellW = world.sprites.find((s) => s.id === "gate-paifang-bell-w");
  const pfBellE = world.sprites.find((s) => s.id === "gate-paifang-bell-e");
  assert.ok(pfLife && pfBellW && pfBellE && pfBellW.x < pfLife.x - 60 && pfBellE.x > pfLife.x + 60, "W35 Paifang bells clear of lower side lanterns");

  // 2. Kagami Lift-Tower roof eave wind-bells (play plane, 8f @ 5fps, reflect: false, explicit fresh(45..46) seeds)
  for (const [id, expectedSeed] of [["lift-station-bell-w", 7919 * (2060 + 45)], ["lift-station-bell-e", 7919 * (2060 + 46)]]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "play" && sp.kind === "op.eavebell" && sp.frames === 8 && sp.fps === 5 && sp.reflect === false && sp.seed === expectedSeed, `W35 ${id} registered cleanly`);
  }
  // Confirm west lift bell stays well clear of lift-top-lantern-glow
  const liftGlow = world.sprites.find((s) => s.id === "lift-top-lantern-glow");
  const liftBellW = world.sprites.find((s) => s.id === "lift-station-bell-w");
  assert.ok(liftGlow && liftBellW && Math.abs(liftBellW.x - liftGlow.x) >= 40, "W35 lift-station-bell-w clear of lift-top-lantern-glow");

  // 3. Gate Road Span 3 curved stone arch hanging vine clusters (6f @ 6fps, reflect: false, 0 P.ink, explicit seeds 7919*6137..6138)
  for (const [id, expectedSeed] of [["gate-span3-vines-w", 7919 * 6137], ["gate-span3-vines-e", 7919 * 6138]]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "play" && sp.kind === "swayvine" && sp.frames === 6 && sp.fps === 6 && sp.reflect === false && sp.seed === expectedSeed, `W35 ${id} registered cleanly`);
    const bb = painter("swayvine").bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    painter("swayvine").paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    painter("swayvine").paint(ctxFor(f2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let diff = 0, inkPx = 0;
    for (let i = 0; i < f0.px.length; i++) {
      if (f0.px[i] !== f2.px[i]) diff++;
      if (f0.px[i] === P.ink[0] || f2.px[i] === P.ink[0]) inkPx++;
    }
    assert.equal(inkPx, 0, `W35 ${id} paints 0 P.ink (got ${inkPx})`);
    assert.ok(diff >= 20, `W35 ${id} sways smoothly f0->f2 (diff=${diff}px)`);
  }
});

test("Round 57 W36: Living Western Pass alpine meadow grass & wildflowers (7 staggered under:true tufts)", () => {
  const world = buildWorld();
  const top = [
    h(0), h(59.2), h(5), h(59.0), h(9), h(58.6), h(14), h(58.5), h(19), h(59.0), h(25), h(59.9),
    h(31), h(60.9), h(36), h(61.6), h(40), h(62.1), h(43.6), h(62.25),
  ];
  const yOnTop = (x) => {
    for (let i = 0; i + 2 < top.length; i += 2) {
      const x0 = top[i], y0 = top[i + 1], x1 = top[i + 2], y1 = top[i + 3];
      if (x >= x0 && x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
    }
    return top[1];
  };
  const jettyWalk = world.walks.find((w) => w.name === "jetty");
  assert.ok(jettyWalk, "jetty walk exists");
  const jettyX0 = jettyWalk.pts[0];

  const meadows = [];
  for (let i = 0; i < 7; i++) {
    const id = `wpass-meadow-${i}`;
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(
      sp && sp.plane === "play" && sp.under === true && sp.kind === "alpinegrass" &&
      sp.frames === 8 && sp.fps === 5 && sp.reflect === false && sp.seed === 7919 * (3050 + i),
      `W36 ${id} registered cleanly (under:true, 8f@5fps, explicit seed)`,
    );
    assert.ok(sp.x >= h(4) && sp.x <= h(38), `W36 ${id} placed cleanly in Western Pass 4..38 H`);
    assert.ok(sp.x < jettyX0 - h(5), `W36 ${id} strictly clear of Kagami jetty (x=${sp.x} < ${jettyX0 - h(5)})`);
    assert.ok(Math.abs(sp.y - yOnTop(sp.x)) <= 1.5, `W36 ${id} grounded flush on Western Pass walk spline (dy=${Math.abs(sp.y - yOnTop(sp.x)).toFixed(2)})`);
    meadows.push(sp);
  }
  assert.equal(meadows.length, 7, "W36 all 7 staggered Western Pass alpine meadow tufts registered");

  // Verify live wind-sway pixel diff, 0 P.ink, and wildflower accent pixels on painted frames
  for (const sp of [meadows[1], meadows[3], meadows[6]]) {
    const pt = painter("alpinegrass");
    const bb = pt.bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const f4 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    pt.paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    pt.paint(ctxFor(f4, 1, 0, 0, sp.seed), { ...sp.p, frame: 4 });
    let diff = 0, inkPx = 0, flowerPx = 0;
    const flowerSet = new Set([P.paper[0], P.paper[1], P.gold[0], P.gold[1], P.gold[2]]);
    for (let i = 0; i < f0.px.length; i++) {
      if (f0.px[i] !== f4.px[i]) diff++;
      if (f0.px[i] === P.ink[0] || f0.px[i] === P.ink[1] || f4.px[i] === P.ink[0] || f4.px[i] === P.ink[1]) inkPx++;
      if (flowerSet.has(f0.px[i])) flowerPx++;
    }
    assert.equal(inkPx, 0, `W36 ${sp.id} paints 0 P.ink (got ${inkPx})`);
    assert.ok(diff >= 60, `W36 ${sp.id} sways clearly in alpine breeze f0->f4 (diff=${diff}px)`);
    assert.ok(flowerPx >= 3, `W36 ${sp.id} carries delicate mountain wildflower accents (flowerPx=${flowerPx})`);
  }
});

test("Round 58 W37: Swaying alpine meadow grass along Kagami West Shore & Gate Road cliff verge", () => {
  const world = buildWorld();
  const top = [
    h(0), h(59.2), h(5), h(59.0), h(9), h(58.6), h(14), h(58.5), h(19), h(59.0), h(25), h(59.9),
    h(31), h(60.9), h(36), h(61.6), h(40), h(62.1), h(43.6), h(62.25),
  ];
  const yOnLine = (pts, x) => {
    for (let i = 0; i + 2 < pts.length; i += 2) {
      const x0 = pts[i], y0 = pts[i + 1], x1 = pts[i + 2], y1 = pts[i + 3];
      if (x >= x0 && x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
    }
    return pts[1];
  };
  const jettyWalk = world.walks.find((w) => w.name === "jetty");
  const roadWalkA = world.walks.find((w) => w.name === "gate-road");
  const roadWalkC = world.walks.find((w) => w.name === "gate-tunnel");
  assert.ok(jettyWalk && roadWalkA && roadWalkC, "jetty and Gate Road walks exist");
  const jettyX0 = jettyWalk.pts[0];

  // 1. Kagami West Shore descent (2 tufts, 38.6..42.4 H, under:true, explicit seeds 7919*3057..3058, clear of jetty)
  for (let i = 0; i < 2; i++) {
    const id = `wpass-shore-meadow-${i}`;
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(
      sp && sp.plane === "play" && sp.under === true && sp.kind === "alpinegrass" &&
      sp.frames === 8 && sp.fps === 5 && sp.reflect === false && sp.seed === 7919 * (3057 + i),
      `W37 ${id} registered cleanly`,
    );
    assert.ok(sp.x >= h(38.6) && sp.x <= h(42.4), `W37 ${id} in Kagami west shore descent 38.6..42.4 H`);
    assert.ok(sp.x < jettyX0 - h(1.5), `W37 ${id} strictly clear of Kagami jetty`);
    assert.ok(Math.abs(sp.y - yOnLine(top, sp.x)) <= 1.5, `W37 ${id} grounded flush on shore spline`);
  }

  // 2. Gate Road climbing cliff verge (5 tufts, 111..138 H, under:true, explicit seeds 7919*6139..6143, clear of chasm/terrace/gates)
  const leap0 = h(129.2 - 0.6), leap1 = h(129.2 + 0.6);
  const terrace0 = h(123.5), terrace1 = h(129.1);
  const gateXs = [h(115), h(119), h(130.4), h(135.2), h(140)];
  for (let i = 0; i < 5; i++) {
    const id = `gate-road-meadow-${i}`;
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(
      sp && sp.plane === "play" && sp.under === true && sp.kind === "alpinegrass" &&
      sp.frames === 8 && sp.fps === 5 && sp.reflect === false && sp.seed === 7919 * (6139 + i),
      `W37 ${id} registered cleanly`,
    );
    assert.ok(sp.x >= h(111) && sp.x <= h(138), `W37 ${id} in Gate Road cliff verge 111..138 H`);
    assert.ok(sp.x < leap0 - h(1.5) || sp.x > leap1 + h(1.5), `W37 ${id} strictly clear of Pilgrims' Leap chasm`);
    assert.ok(sp.x < terrace0 - h(1.0) || sp.x > terrace1 + h(1.0), `W37 ${id} strictly clear of viewing terrace masonry`);
    for (const gx of gateXs) {
      assert.ok(Math.abs(sp.x - gx) >= h(1.5), `W37 ${id} strictly clear of scarlet gate at ${(gx / h(1)).toFixed(1)} H`);
    }
    const roadPts = sp.x < leap0 ? roadWalkA.pts : roadWalkC.pts;
    assert.ok(Math.abs(sp.y - yOnLine(roadPts, sp.x)) <= 1.5, `W37 ${id} grounded flush on Gate Road spline`);

    // Verify 0 P.ink & live breeze sway on painted frames
    const pt = painter("alpinegrass");
    const bb = pt.bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const f4 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    pt.paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    pt.paint(ctxFor(f4, 1, 0, 0, sp.seed), { ...sp.p, frame: 4 });
    let diff = 0, inkPx = 0;
    for (let j = 0; j < f0.px.length; j++) {
      if (f0.px[j] !== f4.px[j]) diff++;
      if (f0.px[j] === P.ink[0] || f0.px[j] === P.ink[1] || f4.px[j] === P.ink[0] || f4.px[j] === P.ink[1]) inkPx++;
    }
    assert.equal(inkPx, 0, `W37 ${id} paints 0 P.ink`);
    assert.ok(diff >= 50, `W37 ${id} sways clearly f0->f4 (diff=${diff}px)`);
  }
});

test("Round 59 W38: Swaying alpine meadow grass across Shiraito terrace, The Peak summit & East Pavilion crown", () => {
  const world = buildWorld();
  const shiraitoWalk = world.walks.find((w) => w.name === "shiraito-village");
  const peakWalk = world.walks.find((w) => w.name === "the-peak");
  const epPillar = world.pieces.find((p) => p.kind === "pillar" && p.p.crown && p.p.noCrownPines);
  assert.ok(shiraitoWalk && peakWalk && epPillar, "Shiraito, Peak & East Pavilion crown exist");
  const footY = shiraitoWalk.pts[1];
  const peakY = peakWalk.pts[1];

  // 1. Shiraito Falls Sanctuary Terrace (3 tufts, under:true, explicit seeds 7919*617..619)
  const expected = [
    ["shiraito-meadow-0", 7919 * 617, footY],
    ["shiraito-meadow-1", 7919 * 618, footY],
    ["shiraito-meadow-2", 7919 * 619, footY],
    ["peak-meadow-0", 7919 * 6285, peakY],
    ["peak-meadow-1", 7919 * 6286, peakY],
    ["east-pav-crown-meadow-0", 7919 * 6287, null],
    ["east-pav-crown-meadow-1", 7919 * 6288, null],
  ];

  for (const [id, seed, expectedY] of expected) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(
      sp && sp.plane === "play" && sp.under === true && sp.kind === "alpinegrass" &&
      sp.frames === 8 && sp.fps === 5 && sp.reflect === false && sp.seed === seed,
      `W38 ${id} registered cleanly (under:true, 8f@5fps, explicit seed)`,
    );
    if (expectedY !== null) {
      assert.ok(Math.abs(sp.y - expectedY) <= 1.5, `W38 ${id} grounded flush on terrace (dy=${Math.abs(sp.y - expectedY).toFixed(2)})`);
    } else {
      assert.ok(
        Math.abs(sp.x - epPillar.x) <= epPillar.p.w * 0.45 && sp.y <= epPillar.y && sp.y >= epPillar.y - 50,
        `W38 ${id} seated cleanly atop East Pavilion crown dome`,
      );
    }
    const pt = painter("alpinegrass");
    const bb = pt.bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const f4 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    pt.paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    pt.paint(ctxFor(f4, 1, 0, 0, sp.seed), { ...sp.p, frame: 4 });
    let diff = 0, inkPx = 0;
    for (let j = 0; j < f0.px.length; j++) {
      if (f0.px[j] !== f4.px[j]) diff++;
      if (f0.px[j] === P.ink[0] || f0.px[j] === P.ink[1] || f4.px[j] === P.ink[0] || f4.px[j] === P.ink[1]) inkPx++;
    }
    assert.equal(inkPx, 0, `W38 ${id} paints 0 P.ink`);
    assert.ok(diff >= 50, `W38 ${id} sways clearly f0->f4 (diff=${diff}px)`);
  }
});

test("Milestone Round 60 W39: 100% Highland Alpine Meadow coverage across Ink Palace, Yuemen & all 7 outdoor mountain realms", () => {
  const world = buildWorld();
  const yRingTop = (x) => {
    const cx = h(355), cy = h(125), r = h(25);
    const dx = Math.max(-r, Math.min(r, x - cx));
    return cy - Math.sqrt(r * r - dx * dx);
  };

  // 1. Ink Palace mossy forecourt ledges (3 tufts, under:true, explicit seeds 7919*624..626)
  for (let i = 0; i < 3; i++) {
    const id = `palace-meadow-${i}`;
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(
      sp && sp.plane === "play" && sp.under === true && sp.kind === "alpinegrass" &&
      sp.frames === 8 && sp.fps === 5 && sp.reflect === false && sp.seed === 7919 * (624 + i),
      `W39 ${id} registered cleanly (under:true, 8f@5fps, explicit seed)`,
    );
    assert.ok(sp.x >= h(140.5) && sp.x <= h(145.2), `W39 ${id} positioned on Ink Palace forecourt approach`);
    const pt = painter("alpinegrass");
    const bb = pt.bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const f4 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    pt.paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    pt.paint(ctxFor(f4, 1, 0, 0, sp.seed), { ...sp.p, frame: 4 });
    let diff = 0, inkPx = 0;
    for (let j = 0; j < f0.px.length; j++) {
      if (f0.px[j] !== f4.px[j]) diff++;
      if (f0.px[j] === P.ink[0] || f0.px[j] === P.ink[1] || f4.px[j] === P.ink[0] || f4.px[j] === P.ink[1]) inkPx++;
    }
    assert.equal(inkPx, 0, `W39 ${id} paints 0 P.ink`);
    assert.ok(diff >= 50, `W39 ${id} sways clearly f0->f4 (diff=${diff}px)`);
  }

  // 2. Yuemen stone moon-gate ring coping (3 tufts, under:true, exact ringTop(x), explicit seeds 7919*6330..6332)
  for (let i = 0; i < 3; i++) {
    const id = `yuemen-meadow-${i}`;
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(
      sp && sp.plane === "play" && sp.under === true && sp.kind === "alpinegrass" &&
      sp.frames === 8 && sp.fps === 5 && sp.reflect === false && sp.seed === 7919 * (6330 + i),
      `W39 ${id} registered cleanly (under:true, 8f@5fps, explicit seed)`,
    );
    assert.ok(Math.abs(sp.y - yRingTop(sp.x)) <= 1.5, `W39 ${id} grounded flush on Yuemen ringTop(x)`);
    assert.ok(typeof sp.p.slope === "number" && Math.abs(sp.p.slope) <= 0.6, `W39 ${id} carries ring tangent slope`);
  }

  // 3. Global Milestone Round 60 Lock: 100% highland alpine meadow coverage across all 7 outdoor mountain realms (27 play-plane tufts!)
  const allMeadows = world.sprites.filter((s) => s.kind === "alpinegrass" && s.plane === "play");
  assert.equal(allMeadows.length, 27, `W39 all 27 play-plane alpinegrass tufts registered across all 7 outdoor mountain realms (got ${allMeadows.length})`);
  assert.ok(allMeadows.every((s) => s.plane === "play" && s.under === true && s.reflect === false), "W39 every play-plane alpinegrass tuft is play/under:true/reflect:false");
});

test("Round 61 W40: Hoai Pho quiet quay-corner reeds & Shiraito waterwheel tailrace cliff-lip mist", () => {
  const world = buildWorld();
  const shiraitoWalk = world.walks.find((w) => w.name === "shiraito-village");
  assert.ok(shiraitoWalk, "shiraito-village walk exists");

  // 1. Hoai Pho 3 quiet quay-corner op.reeds tufts (front plane, 8f @ 5fps, reflect: false, explicit hpSeed(532..534), splash pool 189.1..199.1 H 100% clear)
  const expectedReeds = [
    ["hp-quay-reeds-0", h(100.4), 7919 * (7100 + 532)],
    ["hp-quay-reeds-1", h(188.4), 7919 * (7100 + 533)],
    ["hp-quay-reeds-2", h(202.8), 7919 * (7100 + 534)],
  ];
  for (const [id, x, expectedSeed] of expectedReeds) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(
      sp && sp.plane === "front" && sp.kind === "op.reeds" &&
      sp.frames === 8 && sp.fps === 5 && sp.reflect === false && sp.seed === expectedSeed,
      `W40 ${id} registered cleanly`,
    );
    assert.ok(Math.abs(sp.x - x) <= 1, `W40 ${id} positioned cleanly at ${(x / h(1)).toFixed(1)} H`);
    assert.ok(sp.x < h(189.1) || sp.x > h(199.1), `W40 ${id} strictly clear of Hoai Pho splash-pool landing zone (189.1..199.1 H)`);
    const pt = painter("op.reeds");
    const bb = pt.bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const f4 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    pt.paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    pt.paint(ctxFor(f4, 1, 0, 0, sp.seed), { ...sp.p, frame: 4 });
    let diff = 0;
    for (let i = 0; i < f0.px.length; i++) if (f0.px[i] !== f4.px[i]) diff++;
    assert.ok(diff >= 40, `W40 ${id} sways smoothly f0->f4 (diff=${diff}px)`);
  }

  // 2. Shiraito waterwheel tailrace cliff-lip mist collar (play plane, cascadespray, 6f @ 8fps, 0 P.ink, explicit seed 7919 * 620)
  const mist = world.sprites.find((s) => s.id === "shiraito-wheel-mist");
  assert.ok(
    mist && mist.plane === "play" && mist.kind === "cascadespray" &&
    mist.frames === 6 && mist.fps === 8 && mist.reflect === false && mist.seed === 7919 * 620,
    "W40 shiraito-wheel-mist registered cleanly",
  );
  assert.ok(mist.x < h(83.5), "W40 shiraito-wheel-mist strictly west of cottages, drying rack & Mizuha");
  const ptM = painter("cascadespray");
  const bbM = ptM.bounds(mist.p);
  const m0 = new IdxBuf(Math.ceil(bbM[2] - bbM[0]) + 4, Math.ceil(bbM[3] - bbM[1]) + 4, Math.floor(bbM[0]) - 2, Math.floor(bbM[1]) - 2);
  const m3 = new IdxBuf(m0.w, m0.h, m0.ox, m0.oy);
  ptM.paint(ctxFor(m0, 1, 0, 0, mist.seed), { ...mist.p, frame: 0 });
  ptM.paint(ctxFor(m3, 1, 0, 0, mist.seed), { ...mist.p, frame: 3 });
  let mDiff = 0, mInk = 0;
  for (let i = 0; i < m0.px.length; i++) {
    if (m0.px[i] !== m3.px[i]) mDiff++;
    if (m0.px[i] === P.ink[0] || m0.px[i] === P.ink[1] || m3.px[i] === P.ink[0] || m3.px[i] === P.ink[1]) mInk++;
  }
  assert.equal(mInk, 0, `W40 shiraito-wheel-mist paints 0 P.ink (got ${mInk})`);
  assert.ok(mDiff >= 15, `W40 shiraito-wheel-mist animates smoothly f0->f3 (diff=${mDiff}px)`);
});

test("Round 62 W41: Kagami shoreline reed ripples & Kumoji Pier-307 / 336 / Pillar-Hop western cliff vines", () => {
  const world = buildWorld();

  // 1. Kagami shoreline reed concentric ripples (front plane, 8f @ 6fps, reflect: false, explicit fresh(47..48), 0 P.ink)
  for (const [id, expectedSeed] of [
    ["jetty-reeds-west-ripple", 7919 * (2060 + 47)],
    ["jetty-reeds-east-ripple", 7919 * (2060 + 48)],
  ]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(
      sp && sp.plane === "front" && sp.kind === "sky.ripple" &&
      sp.frames === 8 && sp.fps === 6 && sp.reflect === false && sp.seed === expectedSeed,
      `W41 ${id} registered cleanly`,
    );
    const pt = painter("sky.ripple");
    const bb = pt.bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const f4 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    pt.paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    pt.paint(ctxFor(f4, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let diff = 0, inkPx = 0;
    for (let i = 0; i < f0.px.length; i++) {
      if (f0.px[i] !== f4.px[i]) diff++;
      if (f0.px[i] === P.ink[0] || f0.px[i] === P.ink[1] || f4.px[i] === P.ink[0] || f4.px[i] === P.ink[1]) inkPx++;
    }
    assert.equal(inkPx, 0, `W41 ${id} paints 0 P.ink`);
    assert.ok(diff >= 12, `W41 ${id} ripples smoothly f0->f2 (diff=${diff}px)`);
  }

  // 2. Kumoji 4-pier vine parity (279/293/307/321) + 336 H & Pillar Hop western shoulder cliff vines (0 P.ink, explicit seeds 7919*6322..6324)
  for (const xH of [279, 293, 307, 321]) {
    assert.ok(world.sprites.find((s) => s.id === `kumoji-pier-vines-${xH}`), `W41 kumoji-pier-vines-${xH} present (4/4 pier parity)`);
  }
  for (const [id, expectedSeed] of [
    ["kumoji-pier-vines-307", 7919 * 6322],
    ["kumoji-pier-vines-336", 7919 * 6323],
    ["hop-west-shoulder-vines", 7919 * 6324],
  ]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(
      sp && sp.plane === "play" && sp.kind === "swayvine" &&
      sp.frames === 6 && sp.fps === 6 && sp.reflect === false && sp.seed === expectedSeed,
      `W41 ${id} registered cleanly`,
    );
    const pt = painter("swayvine");
    const bb = pt.bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const f3 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    pt.paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    pt.paint(ctxFor(f3, 1, 0, 0, sp.seed), { ...sp.p, frame: 3 });
    let diff = 0, inkPx = 0;
    for (let i = 0; i < f0.px.length; i++) {
      if (f0.px[i] !== f3.px[i]) diff++;
      if (f0.px[i] === P.ink[0] || f0.px[i] === P.ink[1] || f3.px[i] === P.ink[0] || f3.px[i] === P.ink[1]) inkPx++;
    }
    assert.equal(inkPx, 0, `W41 ${id} paints 0 P.ink`);
    assert.ok(diff >= 20, `W41 ${id} sways smoothly f0->f3 (diff=${diff}px)`);
  }
});

test("Round 63 W42: The Peak Chain Stair cliff moss vines & Kagami west shore steps waterline meniscus", () => {
  const world = buildWorld();

  // 1. The Peak Chain Stair 3 swaying cliff vine clusters (play plane, 6f @ 6fps, 0 P.ink, explicit seeds 7919*6289..6291)
  for (const [id, expectedSeed] of [
    ["chain-stair-vines-0", 7919 * 6289],
    ["chain-stair-vines-1", 7919 * 6290],
    ["chain-stair-vines-2", 7919 * 6291],
  ]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(
      sp && sp.plane === "play" && sp.kind === "swayvine" &&
      sp.frames === 6 && sp.fps === 6 && sp.reflect === false && sp.seed === expectedSeed,
      `W42 ${id} registered cleanly`,
    );
    assert.ok(sp.x >= h(367.6) && sp.x <= h(376.4), `W42 ${id} anchored on Peak Needle cliff face`);
    const pt = painter("swayvine");
    const bb = pt.bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const f3 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    pt.paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    pt.paint(ctxFor(f3, 1, 0, 0, sp.seed), { ...sp.p, frame: 3 });
    let diff = 0, inkPx = 0;
    for (let i = 0; i < f0.px.length; i++) {
      if (f0.px[i] !== f3.px[i]) diff++;
      if (f0.px[i] === P.ink[0] || f0.px[i] === P.ink[1] || f3.px[i] === P.ink[0] || f3.px[i] === P.ink[1]) inkPx++;
    }
    assert.equal(inkPx, 0, `W42 ${id} paints 0 P.ink`);
    assert.ok(diff >= 20, `W42 ${id} sways smoothly f0->f3 (diff=${diff}px)`);
  }

  // 2. Kagami West Shore limestone steps waterline meniscus (front plane, sky.lapfoam, 8f @ 5fps, 0 P.ink, explicit seed 7919*3059)
  const lap = world.sprites.find((s) => s.id === "kagami-west-shore-lap");
  assert.ok(
    lap && lap.plane === "front" && lap.kind === "sky.lapfoam" &&
    lap.frames === 8 && lap.fps === 5 && lap.reflect === false && lap.seed === 7919 * 3059,
    "W42 kagami-west-shore-lap registered cleanly",
  );
  const ptL = painter("sky.lapfoam");
  const bbL = ptL.bounds(lap.p);
  const l0 = new IdxBuf(Math.ceil(bbL[2] - bbL[0]) + 4, Math.ceil(bbL[3] - bbL[1]) + 4, Math.floor(bbL[0]) - 2, Math.floor(bbL[1]) - 2);
  const l2 = new IdxBuf(l0.w, l0.h, l0.ox, l0.oy);
  ptL.paint(ctxFor(l0, 1, 0, 0, lap.seed), { ...lap.p, frame: 0 });
  ptL.paint(ctxFor(l2, 1, 0, 0, lap.seed), { ...lap.p, frame: 2 });
  let lDiff = 0, lInk = 0;
  for (let i = 0; i < l0.px.length; i++) {
    if (l0.px[i] !== l2.px[i]) lDiff++;
    if (l0.px[i] === P.ink[0] || l0.px[i] === P.ink[1] || l2.px[i] === P.ink[0] || l2.px[i] === P.ink[1]) lInk++;
  }
  assert.equal(lInk, 0, `W42 kagami-west-shore-lap paints 0 P.ink`);
  assert.ok(lDiff >= 20, `W42 kagami-west-shore-lap shimmers smoothly f0->f2 (diff=${lDiff}px)`);
});

test("Round 64 W43: Gate Road Span 1-2 karst pillar cliff vines & Hoai Pho Chua Cau / West Quay waterline meniscuses", () => {
  const world = buildWorld();

  // 1. Gate Road Span 1 & Span 2 karst monolith pillar cliff vines (play plane, 6f @ 6fps, 0 P.ink, explicit seeds 7919*6144..6146)
  for (const [id, expectedSeed] of [
    ["gate-pillar1-vines-w", 7919 * 6144],
    ["gate-pillar1-vines-e", 7919 * 6145],
    ["gate-pillar2-vines",   7919 * 6146],
  ]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(
      sp && sp.plane === "play" && sp.kind === "swayvine" &&
      sp.frames === 6 && sp.fps === 6 && sp.reflect === false && sp.seed === expectedSeed,
      `W43 ${id} registered cleanly`,
    );
    assert.ok(sp.y >= h(61.5), `W43 ${id} strictly below Gate Road walk deck`);
    const pt = painter("swayvine");
    const bb = pt.bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const f3 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    pt.paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    pt.paint(ctxFor(f3, 1, 0, 0, sp.seed), { ...sp.p, frame: 3 });
    let diff = 0, inkPx = 0;
    for (let i = 0; i < f0.px.length; i++) {
      if (f0.px[i] !== f3.px[i]) diff++;
      if (f0.px[i] === P.ink[0] || f0.px[i] === P.ink[1] || f3.px[i] === P.ink[0] || f3.px[i] === P.ink[1]) inkPx++;
    }
    assert.equal(inkPx, 0, `W43 ${id} paints 0 P.ink`);
    assert.ok(diff >= 20, `W43 ${id} sways smoothly f0->f3 (diff=${diff}px)`);
  }

  // 2. Hoai Pho Chua Cau central pier & West Quay waterline meniscuses (front plane, sky.lapfoam, 8f @ 5fps, 0 P.ink, explicit hpSeed(535..536))
  for (const [id, expectedSeed] of [
    ["hp-bridge-lap-center", 7919 * (7100 + 535)],
    ["hp-west-quay-lap",     7919 * (7100 + 536)],
  ]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(
      sp && sp.plane === "front" && sp.kind === "sky.lapfoam" &&
      sp.frames === 8 && sp.fps === 5 && sp.reflect === false && sp.seed === expectedSeed,
      `W43 ${id} registered cleanly`,
    );
    const pt = painter("sky.lapfoam");
    const bb = pt.bounds(sp.p);
    const l0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const l2 = new IdxBuf(l0.w, l0.h, l0.ox, l0.oy);
    pt.paint(ctxFor(l0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    pt.paint(ctxFor(l2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let diff = 0, inkPx = 0;
    for (let i = 0; i < l0.px.length; i++) {
      if (l0.px[i] !== l2.px[i]) diff++;
      if (l0.px[i] === P.ink[0] || l0.px[i] === P.ink[1] || l2.px[i] === P.ink[0] || l2.px[i] === P.ink[1]) inkPx++;
    }
    assert.equal(inkPx, 0, `W43 ${id} paints 0 P.ink`);
    assert.ok(diff >= 20, `W43 ${id} shimmers smoothly f0->f2 (diff=${diff}px)`);
  }
});

test("Round 65 W44: Pillar Hop 5/5 spire flank vines, Kumoji Station eastern cliff vines & Kagami mid-lake piling ripples", () => {
  const world = buildWorld();

  // 1. Pillar Hop 5/5 spire flank vine parity + Kumoji Station eastern cliff overhang vines (play, 6f @ 6fps, 0 P.ink, explicit seeds 7919*6335..6337)
  for (let i = 1; i <= 5; i++) {
    assert.ok(world.sprites.find((s) => s.id === `hop-pillar-flank-vines-${i}`), `W44 hop-pillar-flank-vines-${i} present (5/5 parity)`);
  }
  for (const [id, expectedSeed] of [
    ["hop-pillar-flank-vines-2", 7919 * 6335],
    ["hop-pillar-flank-vines-4", 7919 * 6336],
    ["kumoji-station-cliff-vines-e", 7919 * 6337],
  ]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(
      sp && sp.plane === "play" && sp.kind === "swayvine" &&
      sp.frames === 6 && sp.fps === 6 && sp.reflect === false && sp.seed === expectedSeed,
      `W44 ${id} registered cleanly`,
    );
    const pt = painter("swayvine");
    const bb = pt.bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const f3 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    pt.paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    pt.paint(ctxFor(f3, 1, 0, 0, sp.seed), { ...sp.p, frame: 3 });
    let diff = 0, inkPx = 0;
    for (let i = 0; i < f0.px.length; i++) {
      if (f0.px[i] !== f3.px[i]) diff++;
      if (f0.px[i] === P.ink[0] || f0.px[i] === P.ink[1] || f3.px[i] === P.ink[0] || f3.px[i] === P.ink[1]) inkPx++;
    }
    assert.equal(inkPx, 0, `W44 ${id} paints 0 P.ink`);
    assert.ok(diff >= 20, `W44 ${id} sways smoothly f0->f3 (diff=${diff}px)`);
  }

  // 2. Kagami mid-lake wooden jetty piling ripples (front, sky.ripple, 8f @ 6fps, 0 P.ink, explicit fresh(49..50))
  for (const [id, expectedSeed] of [
    ["jetty-mid-piling-ripple-w", 7919 * (2060 + 49)],
    ["jetty-mid-piling-ripple-e", 7919 * (2060 + 50)],
  ]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(
      sp && sp.plane === "front" && sp.kind === "sky.ripple" &&
      sp.frames === 8 && sp.fps === 6 && sp.reflect === false && sp.seed === expectedSeed,
      `W44 ${id} registered cleanly`,
    );
    assert.ok(sp.x >= h(58) && sp.x <= h(83), `W44 ${id} positioned on mid-lake wooden jetty piling`);
    const pt = painter("sky.ripple");
    const bb = pt.bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const f2 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    pt.paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    pt.paint(ctxFor(f2, 1, 0, 0, sp.seed), { ...sp.p, frame: 2 });
    let diff = 0, inkPx = 0;
    for (let i = 0; i < f0.px.length; i++) {
      if (f0.px[i] !== f2.px[i]) diff++;
      if (f0.px[i] === P.ink[0] || f0.px[i] === P.ink[1] || f2.px[i] === P.ink[0] || f2.px[i] === P.ink[1]) inkPx++;
    }
    assert.equal(inkPx, 0, `W44 ${id} paints 0 P.ink`);
    assert.ok(diff >= 10, `W44 ${id} ripples smoothly f0->f2 (diff=${diff}px)`);
  }
});

test("Round 66 W45: Yuemen west moon-gate spandrel vines & Shiraito western overhang / ramp boulder vines", () => {
  const world = buildWorld();
  const shiraitoWalk = world.walks.find((w) => w.name === "shiraito-village");
  assert.ok(shiraitoWalk, "shiraito-village walk exists");
  const footY = shiraitoWalk.pts[1];

  const expected = [
    ["yuemen-spandrel-vines-w", 7919 * 6338, h(345), h(350)],
    ["yuemen-spandrel-vines-m", 7919 * 6339, h(345), h(350)],
    ["shiraito-west-overhang-vines", 7919 * 621, h(82.8), h(85.0)],
    ["shiraito-ramp-boulder-vines",  7919 * 622, h(101.0), h(104.5)],
  ];
  for (const [id, expectedSeed, xMin, xMax] of expected) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(
      sp && sp.plane === "play" && sp.kind === "swayvine" &&
      sp.frames === 6 && sp.fps === 6 && sp.reflect === false && sp.seed === expectedSeed,
      `W45 ${id} registered cleanly`,
    );
    assert.ok(sp.x >= xMin && sp.x <= xMax, `W45 ${id} cleanly placed in target rock zone`);
    if (id === "shiraito-west-overhang-vines") {
      assert.ok(sp.y > footY + h(0.8), "W45 shiraito-west-overhang-vines strictly below village walk deck");
    }
    const pt = painter("swayvine");
    const bb = pt.bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const f3 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    pt.paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    pt.paint(ctxFor(f3, 1, 0, 0, sp.seed), { ...sp.p, frame: 3 });
    let diff = 0, inkPx = 0;
    for (let i = 0; i < f0.px.length; i++) {
      if (f0.px[i] !== f3.px[i]) diff++;
      if (f0.px[i] === P.ink[0] || f0.px[i] === P.ink[1] || f3.px[i] === P.ink[0] || f3.px[i] === P.ink[1]) inkPx++;
    }
    assert.equal(inkPx, 0, `W45 ${id} paints 0 P.ink`);
    assert.ok(diff >= 20, `W45 ${id} sways smoothly f0->f3 (diff=${diff}px)`);
  }
});

test("Round 67 W46: Western Pass rocky cliff brow vines & Gate Road viewing terrace / Span 3 east buttress vines", () => {
  const world = buildWorld();
  const expected = [
    ["wpass-brow-vines-w",        7919 * 3060, h(14),  h(32),  h(60.0)],
    ["wpass-brow-vines-e",        7919 * 3061, h(14),  h(32),  h(60.5)],
    ["gate-terrace-under-vines",  7919 * 6147, h(124), h(129), h(60.0)],
    ["gate-span3-buttress-vines", 7919 * 6148, h(143), h(146), h(60.0)],
  ];
  for (const [id, expectedSeed, xMin, xMax, yMin] of expected) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(
      sp && sp.plane === "play" && sp.kind === "swayvine" &&
      sp.frames === 6 && sp.fps === 6 && sp.reflect === false && sp.seed === expectedSeed,
      `W46 ${id} registered cleanly`,
    );
    assert.ok(sp.x >= xMin && sp.x <= xMax && sp.y >= yMin, `W46 ${id} strictly below walk surface in target cliff zone`);
    const pt = painter("swayvine");
    const bb = pt.bounds(sp.p);
    const f0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const f3 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    pt.paint(ctxFor(f0, 1, 0, 0, sp.seed), { ...sp.p, frame: 0 });
    pt.paint(ctxFor(f3, 1, 0, 0, sp.seed), { ...sp.p, frame: 3 });
    let diff = 0, inkPx = 0;
    for (let i = 0; i < f0.px.length; i++) {
      if (f0.px[i] !== f3.px[i]) diff++;
      if (f0.px[i] === P.ink[0] || f0.px[i] === P.ink[1] || f3.px[i] === P.ink[0] || f3.px[i] === P.ink[1]) inkPx++;
    }
    assert.equal(inkPx, 0, `W46 ${id} paints 0 P.ink`);
    assert.ok(diff >= 20, `W46 ${id} sways smoothly f0->f3 (diff=${diff}px)`);
  }
});

test("Round 68 W47: Kagami npc-m5 unobstructed reflection, Walker NB3 cloud-mist dissolution, Gate Road pine/rail grounding & lossless rock/skyisle cleanup", () => {
  // 1. Lossless zero-EXIF VP8L audit on all R68 NB3 + cleaned pixel-art parts
  assertLosslessPart("/art/parts/walker-mist-cloudbank/", 1);
  assertLosslessPart("/art/parts/rock-storr-west/", 1);
  assertLosslessPart("/art/parts/rock-storr-bridge/", 1);
  assertLosslessPart("/art/parts/rock-storr-east/", 1);
  for (const base of ["/tesu/art/skyisle-root-bell/", "/tesu/art/skyisle-root-drum/"]) {
    const dir = new URL(`../../public${base}`, import.meta.url);
    const buf = readFileSync(new URL("00.webp", dir));
    assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF", `${base}00.webp: RIFF header`);
    assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP", `${base}00.webp: WEBP header`);
    assert.ok(buf.includes(Buffer.from("VP8L")), `${base}00.webp: lossless VP8L`);
    for (const bad of ["EXIF", "XMP ", "ICCP"]) assert.ok(!buf.includes(Buffer.from(bad)), `${base}00.webp: zero ${bad}`);
    const m = JSON.parse(readFileSync(new URL("manifest.json", dir), "utf8"));
    assert.ok(m.count === 1 && m.w > 0 && m.h > 0 && m.ay >= 0 && m.ay <= m.h, `${base}: sane hanging root manifest`);
  }

  const world = buildWorld();

  // 2. Walker volumetric cloud-mist banks + 4 peak-aligned 1:1 stride-locked skirts dissolve all hooves/shins organically
  const walker = world.sprites.find((s) => s.id === "walker-kagami");
  const cloudBank = world.sprites.find((s) => s.id === "walker-cloudbank");
  const skirtW = world.sprites.find((s) => s.id === "walker-mist-skirt-w");
  const skirtM = world.sprites.find((s) => s.id === "walker-mist-skirt-m");
  const skirtHL = world.sprites.find((s) => s.id === "walker-mist-skirt-hl");
  const skirtE = world.sprites.find((s) => s.id === "walker-mist-skirt-e");
  const mistBanks = world.sprites.filter((s) => /^walker-mist-bank-\d+$/.test(s.id));
  assert.ok(walker && cloudBank && cloudBank.kind === "op.cloudbank", "W47 walker-kagami & op.cloudbank preserved");
  assert.equal(mistBanks.length, 5, `W47 5 overlapping horizon walker-mist-bank sprites placed (got ${mistBanks.length})`);
  for (const [label, sp] of [["walker-mist-skirt-w", skirtW], ["walker-mist-skirt-m", skirtM], ["walker-mist-skirt-hl", skirtHL], ["walker-mist-skirt-e", skirtE]]) {
    assert.ok(
      sp && sp.plane === "far" && sp.kind === "frames" &&
      sp.speed === walker.speed && sp.stepMove === walker.stepMove &&
      Array.isArray(sp.fadeFoot) && sp.fadeFoot[0] >= 0.2,
      `W47 ${label} tracks walker-kagami in 1:1 lockstep with clean bottom fadeFoot`,
    );
  }
  assert.ok(skirtE.y >= walker.y && skirtW.y > skirtM.y && skirtM.y < walker.y && skirtHL.y < walker.y, "W47/R74 4-dome lockstep skirts step cleanly from raised rear/inner domes (-28/-22) to lower hoof seals (+8/+12)");
  assert.ok(skirtM.flip === true && skirtM.x < skirtW.x && skirtW.x < skirtHL.x && skirtHL.x < skirtE.x, "W47/R74 4 peak-aligned skirts span far-left rear thigh, lower base, inner hind-leg & front flank cleanly");

  // 3. Solitary Kagami opening (Dex #944: npc-m5 removed) + shifted mud spit & lapfoam intact
  const npcm5 = world.sprites.find((s) => s.id === "npc-m5");
  const mudSpit = world.pieces.find((p) => p.plane === "front" && p.kind === "op.shallows" && p.seed === 7919 * 3234);
  const spitLap = world.sprites.find((s) => s.id === "kagami-catch-spit-lap");
  assert.equal(npcm5, undefined, "W47/R69 npc-m5 removed for solitary Kagami Lake opening");
  assert.ok(mudSpit && spitLap, "W47 Kagami catch mud spit & lapfoam exist");
  const spitEast = mudSpit.x + Number(mudSpit.p.w ?? 0);
  assert.ok(spitLap.x >= mudSpit.x && spitLap.x <= spitEast, "W47 kagami-catch-spit-lap stays centered on shifted mud spit");

  // 4. Gate Road pines anchored on wide limestone corbels + play-plane bridge rails clear west pine & Watchtower doorway
  const pineW = world.sprites.find((s) => s.id === "gate-pine-west");
  const pineT = world.sprites.find((s) => s.id === "gate-pine-terrace");
  const corbelW = world.pieces.find((p) => p.kind === "cliffcorbel" && p.seed === 7919 * 6130);
  const corbelT = world.pieces.find((p) => p.kind === "cliffcorbel" && p.seed === 7919 * 6131);
  assert.ok(pineW && corbelW && Number(corbelW.p.w) >= 110 && Math.abs(pineW.x - corbelW.x) <= 8, "W47 gate-pine-west seated into solid limestone corbel");
  assert.ok(pineT && corbelT && pineT.x >= h(130.5) && Number(corbelT.p.w) >= 90, "W47/R69 gate-pine-terrace shifted firmly east onto solid tunnel bedrock");
  const rails = world.pieces.filter((p) => p.plane === "play" && p.kind === "op.rail" && Array.isArray(p.p.pts));
  assert.ok(rails.length >= 2, `W47/R69 Gate Road play-plane rails present behind Zhusha (${rails.length})`);
  const westPts = rails[0].p.pts;
  const eastPts = rails[1].p.pts;
  assert.ok(westPts[0] >= h(112.3), `W47 western op.rail starts cleanly east of gate-pine-west (x0=${(westPts[0] / 96).toFixed(2)}H)`);
  const eastEndX = eastPts[eastPts.length - 2];
  assert.ok(eastEndX <= h(141.4), `W47 eastern op.rail stops west of Watchtower doorway (x1=${(eastEndX / 96).toFixed(2)}H)`);
});

test("Round 69 W48: Player Z-layering sweep, unified NB3 karst cliffs, East Cove rock reflections & Hoai Pho continuous water basin", () => {
  // 1. All 5 new world NB3 WebP assets are lossless zero-EXIF VP8L
  for (const base of [
    "/art/parts/kagami-great-east-pine/",
    "/art/parts/bg-karst-massif-hero/",
    "/art/parts/bg-karst-massif-peak/",
    "/art/parts/bg-karst-spires-a/",
    "/art/parts/bg-karst-far-range/",
  ]) {
    assertLosslessPart(base, 1);
  }

  const world = buildWorld();

  // 2. Player Z-layering (Dex #956/#957 2.5D Layer Depth Doctrine): Gate Road op.gate front-part restores true z < 0
  // near-pillar walk-through split (bodyPx > 1000 AND overheadPx > 1000), while op.rail stays on play & East Cove rocks cast reflections!
  const frontRails = world.pieces.filter((p) => p.plane === "front" && p.kind === "op.rail");
  assert.equal(frontRails.length, 0, `W48 zero front-plane op.rail blocking Zhusha on Gate Road (got ${frontRails.length})`);
  const gatePt = painter("op.gate");
  for (const gp of [
    { kind: "torii", span: h(2.6), h: h(2.9), legs: true, part: "front", key: 11040 },
    { kind: "paifang", span: h(2.8), h: h(3.1), part: "front", key: 11424 },
  ]) {
    const bb = gatePt.bounds(gp);
    const buf = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    gatePt.paint(ctxFor(buf, 1, 0, 0, 7), gp);
    let bodyPx = 0, overheadPx = 0;
    for (let y = 0; y < buf.h; y++) {
      const ly = buf.oy + y + 0.5;
      for (let x = 0; x < buf.w; x++) {
        if (!buf.px[y * buf.w + x]) continue;
        if (ly >= -140) bodyPx++;
        else overheadPx++;
      }
    }
    assert.ok(bodyPx > 1000, `W48/R70 ${gp.kind} part:front restores z < 0 near-pillar depth so Zhusha walks THROUGH gate (${bodyPx}px)`);
    assert.ok(overheadPx > 1000, `W48 ${gp.kind} part:front still frames overhead eaves cleanly (${overheadPx}px)`);
  }
  const coveRocks = world.sprites.find((s) => s.id === "kagami-east-cove-rocks");
  assert.ok(coveRocks && coveRocks.plane === "play" && coveRocks.reflect === true, "W48 kagami-east-cove-rocks sits on play plane behind Zhusha AND casts live lake reflection");

  // 3. Unified NB3 background karst cliffs replace blocky procedural op.farkarst & mid plain trimmed behind MID_SEA
  const farKarsts = world.sprites.filter((s) => s.id.startsWith("bg-karst-far-"));
  const midKarsts = world.sprites.filter((s) => /^bg-karst-(wpass|kagami|gate|palace|court)-/.test(s.id));
  assert.ok(farKarsts.length >= 5, `W48 >=5 unified NB3 far-plane karst ranges placed (got ${farKarsts.length})`);
  assert.ok(midKarsts.length >= 7, `W48 >=7 unified NB3 mid-plane karst massifs/spires placed across Start->Prize Court (got ${midKarsts.length})`);
  assert.equal(world.pieces.filter((p) => p.kind === "op.farkarst").length, 0, "W48 zero blocky procedural op.farkarst placed");
  const midPlain = world.pieces.find((p) => p.plane === "mid" && p.kind === "plain");
  assert.ok(midPlain && Number(midPlain.p.w) <= 7500, `W48 mid plain trimmed cleanly behind MID_SEA (w=${midPlain?.p.w})`);

  // 4. Hoai Pho continuous waterBody (70..208 H, zero 100 H seam) & Splash Pool / Waterfall clearance
  const hpWater = world.pieces.find((p) => p.plane === "play" && p.kind === "waterBody" && p.y > h(180));
  assert.ok(hpWater && hpWater.x <= h(71) && hpWater.x + Number(hpWater.p.w) >= h(207), "W48 Hoai Pho waterBody spans continuously across 70..208 H");
  const hpBank0 = world.sprites.find((s) => s.id === "hp-near-bank-0");
  assert.ok(hpBank0 && hpBank0.x <= h(79.0), `W48 hp-near-bank-0 clear of 81.58 H waterfall splash (x=${(hpBank0?.x / 96).toFixed(2)}H)`);
  const hpHouse9 = world.sprites.find((s) => s.id === "hp-bg-house-9");
  assert.ok(hpHouse9 && hpHouse9.x >= h(200.0), `W48 hp-bg-house-9 shifted clear of Splash Pool (x=${(hpHouse9?.x / 96).toFixed(2)}H)`);
});

test("Round 70 W49: 5 NB3 world heroes, sculpted karst peak, Western Pass void closure, foreground meadow tufts & Gate Road / Hoai Pho fixes", () => {
  // 1. All 5 new Round 70 NB3 assets + sculpted bg-karst-massif-peak are lossless zero-EXIF VP8L
  for (const base of [
    "/art/parts/wpass-forested-headland/",
    "/art/parts/bg-karst-waterfall-citadel/",
    "/art/parts/wpass-hero-crag-pine/",
    "/art/parts/gateroad-cliff-pine/",
    "/art/parts/court-gatehouse-doors/",
    "/art/parts/bg-karst-massif-peak/",
  ]) {
    assertLosslessPart(base, 1);
  }

  const world = buildWorld();

  // 2. Western Pass white void closed (op.rock extended <= h(-8)), NB3 headland & hero crag pine placed, ankle-height front meadow tufts
  const wpassRock = world.pieces.find((p) => p.plane === "play" && p.kind === "op.rock" && Array.isArray(p.p.top) && p.p.top[0] <= 0);
  assert.ok(wpassRock && wpassRock.p.top[0] <= h(-8), `W49 Western Pass op.rock extends cleanly past 5 H camera left edge (x0=${(wpassRock?.p.top?.[0] / 96).toFixed(1)}H)`);
  const headland = world.sprites.find((s) => s.id === "wpass-forested-headland-art" && s.plane === "back" && s.reflect === true);
  assert.ok(headland, "W49 NB3 wpass-forested-headland-art replaces procedural op.headland on back plane with lake reflection");
  assert.equal(world.pieces.filter((p) => p.kind === "op.headland").length, 0, "W49 zero procedural op.headland broccoli silhouettes remain");
  const heroCrag = world.sprites.find((s) => s.id === "wpass-hero-crag-pine" && s.plane === "play");
  assert.ok(heroCrag && heroCrag.x >= h(13) && heroCrag.x <= h(16), "W49 NB3 wpass-hero-crag-pine anchors Western Pass Screen 1");
  const fgGrass = world.sprites.filter((s) => s.id.startsWith("wpass-fg-grass-") && s.plane === "front");
  assert.equal(fgGrass.length, 5, `W49 5 subtle ankle-height front-plane grass tufts along Western Pass (got ${fgGrass.length})`);
  for (const g of fgGrass) assert.ok(Number(g.p.h) <= 16, `W49 ${g.id} stays strictly ankle-height (h=${g.p.h})`);

  // 3. Kagami backdrop: lake mid karsts omit fadeFoot, cloud-sea court peaks & far karsts carry soft fadeFoot, NB3 waterfall citadel + aligned cascade, westSea extended depth 440, mid plain trimmed <= 6600 w/ fadeEnd 0
  const citadel = world.sprites.find((s) => s.id === "bg-karst-citadel" && s.plane === "mid" && s.reflect === true);
  const citadelFall = world.sprites.find((s) => s.id === "kagami-citadel-cascade" && s.plane === "mid" && s.reflect === true);
  assert.ok(citadel && citadelFall, "W49 NB3 bg-karst-citadel & live kagami-citadel-cascade placed cleanly on mid plane");
  const lakeMidKarsts = world.sprites.filter((s) => s.plane === "mid" && s.kind === "frames" && String(s.p?.sets?.[0]?.base ?? "").includes("bg-karst-") && !s.id.startsWith("bg-karst-court-"));
  for (const s of lakeMidKarsts) assert.equal(s.fadeFoot, undefined, `W49 lake-edge ${s.id} omits Bayer fadeFoot band`);
  const courtCloudKarsts = world.sprites.filter((s) => s.id === "bg-karst-court-c" || s.id === "bg-karst-court-d");
  assert.equal(courtCloudKarsts.length, 2, "W49 both cloud-sea court peaks exist");
  for (const s of courtCloudKarsts) assert.ok(Array.isArray(s.fadeFoot), `W49 cloud-sea ${s.id} feathers softly into Prow clouds`);
  const farKarstAll = world.sprites.filter((s) => s.id.startsWith("bg-karst-far-"));
  for (const s of farKarstAll) assert.ok(Array.isArray(s.fadeFoot), `W49 far-plane ${s.id} feathers softly into upper clouds`);
  const westSea = world.pieces.find((p) => p.plane === "mid" && p.kind === "op.sea" && p.p.wetFrom !== undefined);
  assert.ok(westSea && Number(westSea.p.depth) >= 440 && Number(westSea.p.wetFloor) >= 440, `W49 westSea reaches depth>=440 behind headland (depth=${westSea?.p.depth}, wetFloor=${westSea?.p.wetFloor})`);
  const midPlain = world.pieces.find((p) => p.plane === "mid" && p.kind === "plain");
  assert.ok(midPlain && Number(midPlain.p.w) <= 6600 && Number(midPlain.p.fadeEnd) === 0, `W49 mid plain stops behind MID_SEA with fadeEnd:0 (w=${midPlain?.p.w}, fadeEnd=${midPlain?.p.fadeEnd})`);
  const coveHeap = world.pieces.find((p) => p.plane === "back" && p.kind === "op.heap" && Math.abs(p.x - 6418 / 0.62) < 20);
  assert.ok(coveHeap && Number(coveHeap.p.w) >= 240, `W49 Cove Waterfall foot boulders widened to cover 110 H waterfall plunge (w=${coveHeap?.p.w})`);

  // 4. Hoai Pho liftcable timber booms (exact liftboom.test.mjs bounds) & Shiraito organic bluff vines (zero 1px barcode)
  const lift = world.pieces.find((p) => p.kind === "liftcable");
  assert.ok(lift && Array.isArray(lift.p.booms) && lift.p.booms[1] <= h(86.5) && lift.p.booms[2] <= h(79.52), `W49/R74 liftcable timber booms anchored cleanly flush to massif rock (${lift?.p.booms?.map((v) => (v / 96).toFixed(2) + "H").join(", ")})`);
  const shiraitoBluff = world.pieces.find((p) => p.plane === "play" && p.kind === "mass" && p.z === -1 && Array.isArray(p.p.flags));
  assert.ok(shiraitoBluff && shiraitoBluff.p.vines === false, "W49 Shiraito village bluff disables 1px vertical barcode vines");
  const bluffVines = world.sprites.filter((s) => s.id.startsWith("shiraito-bluff-vines-") && s.kind === "swayvine");
  assert.equal(bluffVines.length, 4, `W49 Shiraito bluff uses 4 organic animated swayvine clusters (got ${bluffVines.length})`);
});

test("Round 71 W50: 5 NB3 hero assets (Lift Tower, Crag/Torii Islets, Stands, Cabinet) + P0 glitch fixes (jar neck, shore wedge, corbel solid, cove pyramid)", () => {
  // 1. All 5 Round 71 NB3 assets are lossless zero-EXIF VP8L
  assertLosslessPart("/art/parts/court-imperial-stands/", 4);
  for (const base of [
    "/art/parts/kagami-lift-tower/",
    "/art/parts/kagami-crag-pine-islet/",
    "/art/parts/kagami-water-torii-islet/",
    "/art/parts/hall-hanko-curio-cabinet/",
  ]) {
    assertLosslessPart(base, 1);
  }

  const world = buildWorld();

  // 2. Kagami Lift Tower & Water Torii / Crag Pine Islets upgraded to 1:1 NB3 sprites with live lake reflection
  const lift = world.sprites.find((s) => s.id === "lift-top-station");
  const crag = world.sprites.find((s) => s.id === "kagami-crag-pine-islet");
  const torii = world.sprites.find((s) => s.id === "kagami-water-torii-islet");
  assert.ok(lift && lift.kind === "frames" && lift.reflect === true && lift.p?.sets?.[0]?.base === "/art/parts/kagami-lift-tower/", "W50 lift-top-station upgraded to NB3 kagami-lift-tower with live reflection");
  assert.ok(crag && crag.kind === "frames" && crag.reflect === true, "W50 kagami-crag-pine-islet placed with live reflection");
  assert.ok(torii && torii.kind === "frames" && torii.reflect === true, "W50 kagami-water-torii-islet placed with live reflection");

  // 3. Gate Road cliffcorbels use solid:true (zero 4x4 Bayer root skirt) & Cove Waterfall op.heap omits dry-rock pyramid spray
  const corbelW = world.pieces.find((p) => p.kind === "cliffcorbel" && p.seed === 7919 * 6130);
  const corbelT = world.pieces.find((p) => p.kind === "cliffcorbel" && p.seed === 7919 * 6131);
  assert.ok(corbelW?.p.solid === true && corbelT?.p.solid === true, "W50 Gate Road pine cliffcorbels use solid:true (zero Bayer root skirt)");
  const coveHeap = world.pieces.find((p) => p.plane === "back" && p.kind === "op.heap" && Math.abs(p.x - 6418 / 0.62) < 20);
  assert.ok(coveHeap && Array.isArray(coveHeap.p.spray) && coveHeap.p.spray.length === 1, "W50 Cove op.heap drops stray dry-rock white pyramid plume");

  // 4. Fisher's Corner op.jar neck never pinches to 0px at t=0.74 (zero floating cap, W-HUNT-71-09)
  const jarBuf = new IdxBuf(24, 30, -12, -24);
  painter("op.jar").paint(ctxFor(jarBuf, 1, 0, 0, 7), { h: 20, glaze: "clay" });
  let neckPx = 0;
  for (let x = 0; x < jarBuf.w; x++) if (jarBuf.get(x - 12, -15) !== 0) neckPx++;
  assert.ok(neckPx >= 4, `W50 op.jar paints solid neck connecting belly to cloth cap (neckPx=${neckPx})`);
});

test("Round 72 W51: Strict 0-deg flat-2D NB3 Gate Road portals, River Sampans, Shiraito 0.5x lift anchor & Hoai Pho waterfall catch-basin draw-order", () => {
  // 1. All 4 new world-art Round 72 flat-2D NB3 assets + flattened Hoai Pho shophouses are lossless zero-EXIF VP8L
  for (const [base, count] of [
    ["/art/parts/gateroad-ryobu-torii/", 1],
    ["/art/parts/gateroad-paifang/", 1],
    ["/art/parts/gateroad-tunnel-torii/", 1],
    ["/art/parts/river-sampan-flat/", 1],
    ["/art/parts/hoaipho-shophouse/", 4],
    ["/art/parts/hoaipho-bg-shophouse/", 1],
  ]) {
    assertLosslessPart(base, count);
  }

  const world = buildWorld();

  // 2. Round 73 Pass 3 (Dex #1030 override): Classic 2.5D walk-through Gate Road `op.gate` portals restored
  // (both play+front twin-pillar depth active, NO artReplaced, live swaying bells & lanterns visible, `gate-art-*` retired!)
  const gatePieces = world.pieces.filter((p) => p.kind === "op.gate");
  assert.equal(gatePieces.length, 10, `W51 5 Gate Road portals keep 10 play+front pieces (got ${gatePieces.length})`);
  for (const gp of gatePieces) assert.ok(!gp.p.artReplaced, `W51/Dex#1030 classic op.gate at x=${gp.x} active (artReplaced unset)`);
  for (const id of ["gate-art-ryobu", "gate-art-paifang", "gate-art-tunnel-0", "gate-art-tunnel-1", "gate-art-tunnel-2"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.hidden === true, `W51/Dex#1030 ${id} retired cleanly via hidden:true`);
  }
  for (const id of ["gate-life-ryobu", "gate-life-paifang", "gate-paifang-bell-w", "gate-paifang-bell-e"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && !sp.hidden, `W51/Dex#1030 ${id} restored visible`);
  }

  // 3. Shared flat-2D river-sampan-flat wired across Kagami (90.2 H) & all 4 Hoai Pho sampans
  const kagBoat = world.sprites.find((s) => s.id === "kagami-moored-sampan");
  assert.ok(kagBoat && kagBoat.plane === "front" && kagBoat.reflect === true && kagBoat.p?.sets?.[0]?.base === "/art/parts/river-sampan-flat/", "W51 Kagami moored sampan uses flat-2D river-sampan-flat with live reflection");
  const hpSampans = world.sprites.filter((s) => s.id.startsWith("hp-sampan-") && s.kind === "frames");
  assert.equal(hpSampans.length, 4, "W51 all 4 Hoai Pho moored sampans present");
  for (const sp of hpSampans) assert.equal(sp.p?.sets?.[0]?.base, "/art/parts/river-sampan-flat/", `W51 ${sp.id} uses flat-2D river-sampan-flat`);

  // 4. Shiraito 0.5x lift bracket continuous dark massif shoulder (Round 73: pale cliffcorbel 7919*625 retired!) + Hoai Pho waterfall catch-basin sprite AFTER shiraito-cascade-foot-flow
  const liftCorbel = world.pieces.find((p) => p.plane === "play" && p.kind === "cliffcorbel" && p.seed === 7919 * 625);
  assert.equal(liftCorbel, undefined, "W51/R73 pale moss-topped Shiraito lift cliffcorbel retired cleanly (continuous dark massif anchors liftcable)");
  const fallIdx = world.sprites.findIndex((s) => s.id === "shiraito-cascade-foot-flow");
  const basinIdx = world.sprites.findIndex((s) => s.id === "shiraito-cascade-catch-basin");
  assert.ok(fallIdx >= 0 && basinIdx > fallIdx, `W51 shiraito-cascade-catch-basin draws AFTER shiraito-cascade-foot-flow (${basinIdx} > ${fallIdx})`);
  // 5. Dex #1004 ground-layering parity: wpass-hero-crag-pine & Gate Road cliffside pines use under:true behind op.rock turf/road
  for (const id of ["wpass-hero-crag-pine", "gate-pine-west", "gate-pine-terrace"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.under === true, `W51 ${id} uses under:true so op.rock grass/road hides bottom seam`);
  }
});

test("Round 73 W52: Fine-1:1 strict-0-deg NB3 Shiraito cottages (under:true), Hoai Pho zero-3/4 stilt/station, retired near-banks & ford blobs, Kagami pine-ledge & crate stone shadow", () => {
  // 1. All Round 73 fine-1:1 NB3 assets are lossless zero-EXIF VP8L WebPs with exact frame counts
  for (const [base, count] of [
    ["/art/parts/kagami-crag-pine-islet/", 1],
    ["/art/parts/hoaipho-stilt-a/", 4],
    ["/art/parts/hoaipho-stilt-b/", 1],
    ["/art/parts/hoaipho-bg-stilt-a/", 1],
    ["/art/parts/hoaipho-bg-stilt-b/", 1],
    ["/art/parts/hoaipho-station/", 6],
    ["/art/parts/hoaipho-station-quay/", 6],
    ["/art/parts/hoaipho-ford-slab/", 3],
    ["/art/parts/shiraito-mill-cottage/", 1],
    ["/art/parts/shiraito-inn-cottage/", 1],
  ]) {
    assertLosslessPart(base, count);
  }

  const world = buildWorld();

  // 2. W-HUNT-73-01: All 8 flat-bottomed near-plane Hoai Pho boulders retired via hidden:true
  const hpBanks = world.sprites.filter((s) => s.id.startsWith("hp-near-bank-"));
  assert.equal(hpBanks.length, 8, "W52 all 8 hp-near-bank slots preserved");
  for (const s of hpBanks) assert.equal(s.hidden, true, `W52 ${s.id} retired cleanly via hidden:true`);

  // 3. W-HUNT-73-02d & Pass 2: Quay-seated West Lift Station, submerged jade-slate ford slabs, retired rock-pine-ledge & seastackbase Bayer overlays
  assert.equal(world.sprites.find((s) => s.id === "hp-lift-station")?.p?.sets?.[0]?.base, "/art/parts/hoaipho-station-quay/", "W52 West Lift Station uses quay-seated hoaipho-station-quay (0 stilts over stone quay)");
  assert.equal(world.sprites.find((s) => s.id === "hp-silk-station")?.p?.sets?.[0]?.base, "/art/parts/hoaipho-station/", "W52 East Silk Station keeps open-water stilts hoaipho-station");
  assert.equal(world.sprites.filter((s) => s.id.startsWith("hp-ford-stone-")).length, 0, "W52 terrestrial hp-ford-stone blobs removed from splash pool");
  assert.equal(world.sprites.filter((s) => s.id.startsWith("hp-ford-slab-")).length, 5, "W52 5 submerged jade-slate causeway ford slabs wired below HARBOUR_Y");
  assert.equal(world.sprites.filter((s) => s.id.startsWith("hp-ford-caustic-")).length, 5, "W52 5 submerged ford caustics remain");
  assert.equal(world.sprites.find((s) => s.id === "kagami-pine-ledge")?.hidden, true, "W52 clipped rock-pine-ledge retired cleanly");
  for (const id of ["kagami-seastack-base-w1", "kagami-seastack-base-w2", "kagami-seastack-base-w3"]) {
    assert.equal(world.sprites.find((s) => s.id === id)?.hidden, true, `W52 legacy Bayer mist-skirt ${id} retired cleanly via hidden:true`);
  }

  // 4. W-HUNT-73-05: Shiraito Water Mill & Mountain Inn upgraded to fine-1:1 NB3 cottages mounted under:true behind cliff grass
  for (const [id, base] of [
    ["shiraito-mill-cottage-art", "/art/parts/shiraito-mill-cottage/"],
    ["shiraito-inn-cottage-art",  "/art/parts/shiraito-inn-cottage/"],
  ]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "play" && sp.under === true && sp.kind === "frames" && sp.p?.sets?.[0]?.base === base, `W52 ${id} mounted under:true with ${base}`);
  }
  const retiredHouses = world.pieces.filter((p) => p.kind === "tsuji.house" && (p.p.variant === 5 || p.p.variant === 6));
  assert.equal(retiredHouses.length, 2, "W52 2 retired Shiraito tsuji.house pieces keep exact seed slots");
  for (const rh of retiredHouses) assert.ok((rh.minLevel ?? 0) >= 99, `W52 procedural tsuji.house v${rh.p.variant} suppressed via minLevel>=99`);
});

test("Round 74 W53: All 7 fine-1:1 NB3 heroes (Mirror Stall, Chùa Cầu, Citadel, Bamboo Grove, Reed Lantern Islet, Hall Teahouse & Docs Shelf), lift-boom flush, ford flanks, retired wheel/corbels", () => {
  // 1. All 7 Round 74 fine-1:1 NB3 assets are lossless zero-EXIF VP8L WebPs with canonical count manifests
  for (const [base, count] of [
    ["/art/parts/hoaipho-stilt-b/", 1],
    ["/art/parts/hoaipho-bridge/", 1],
    ["/art/parts/bg-karst-waterfall-citadel/", 1],
    ["/art/parts/palace-bamboo-grove/", 1],
    ["/art/parts/kagami-reed-lantern-islet/", 1],
    ["/art/parts/hall-teahouse-2f/", 1],
    ["/art/parts/hall-docs-shelf/", 1],
  ]) {
    assertLosslessPart(base, count);
  }

  const world = buildWorld();

  // 2. W-HUNT-74-01: Shiraito redundant waterwheel & spray churn retired; Hoai Pho lift boom[2] flush to dark cliff (79.48 H)
  assert.equal(world.sprites.find((s) => s.id === "shiraito-wheel")?.hidden, true, "W53 redundant shiraito-wheel retired");
  assert.equal(world.sprites.find((s) => s.id === "shiraito-wheel-churn")?.hidden, true, "W53 Bayer shiraito-wheel-churn retired");
  const cable = world.pieces.find((p) => p.kind === "liftcable");
  assert.ok(cable && Math.abs(cable.p.booms[2] - h(79.48)) <= 2, `W53 liftcable boom[2] flush at 79.48 H (got ${cable?.p?.booms?.[2]})`);

  // 3. W-HUNT-74-02: East Quay boardwalk seals East Cliff; ford slabs flank central reflection; Mirror Stall & Bridge legacy overlays hidden
  const eastJetty = world.pieces.find((p) => p.plane === "play" && p.kind === "op.jetty" && Math.abs(p.x - h(199.1)) <= 2);
  assert.ok(eastJetty && eastJetty.x + eastJetty.p.w >= h(205.0) + 12, "W53 East Quay boardwalk seals into East Cliff with 0px air-gap");
  const fordSlabs = world.sprites.filter((s) => s.id.startsWith("hp-ford-slab-"));
  assert.equal(fordSlabs.length, 5, "W53 5 ford slabs present");
  for (const s of fordSlabs) {
    assert.ok(s.x < h(192.6) || s.x > h(196.0), `W53 ${s.id} at ${(s.x / 96).toFixed(2)} H leaves central wading reflection unobstructed`);
  }
  for (const id of ["hp-mirror-stall-life", "hp-stilt-168-life", "hp-covered-bridge-life"]) {
    assert.equal(world.sprites.find((s) => s.id === id)?.hidden, true, `W53 legacy overlay ${id} hidden for NB3 hero`);
  }

  // 4. W-HUNT-74-05: NB3 Kagami Reed Lantern Islet (back, reflect:true) & Ink Palace Bamboo Grove (under:true); Gate Road zig-zag corbels retired
  const reedIslet = world.sprites.find((s) => s.id === "kagami-reed-lantern-islet");
  assert.ok(reedIslet && reedIslet.plane === "back" && reedIslet.reflect === true && reedIslet.p?.sets?.[0]?.base === "/art/parts/kagami-reed-lantern-islet/", "W53 NB3 kagami-reed-lantern-islet wired with live reflection");
  const bamboo = world.sprites.find((s) => s.id === "palace-bamboo-grove-art");
  assert.ok(bamboo && bamboo.plane === "play" && bamboo.under === true && bamboo.p?.sets?.[0]?.base === "/art/parts/palace-bamboo-grove/", "W53 NB3 palace-bamboo-grove-art wired under:true");
  assert.equal(world.sprites.find((s) => s.id === "forecourt-bamboo")?.hidden, true, "W53 rigid forecourt-bamboo retired");
  for (const seed of [7919 * 6130, 7919 * 6131]) {
    const cb = world.pieces.find((p) => p.kind === "cliffcorbel" && p.seed === seed);
    assert.ok(cb && (cb.minLevel ?? 0) >= 99, `W53 Gate Road cliffcorbel seed ${seed} retired via minLevel>=99`);
  }
});

test("Round 75 W54: All 6 fine-1:1 NB3 heroes (Palace Wings, Shophouses, Cool Quay/Pool Steps, 4/4 Kagami Islets, 2.5D Silk Gondola), flush bridge ay=214, open-bay hp-bg-house-6 & zero-Bayer Shanshui/Shiraito", () => {
  // 1. All Round 75 fine-1:1 NB3 world parts are lossless zero-EXIF VP8L WebPs with canonical count manifests
  for (const [base, count] of [
    ["/art/parts/hoaipho-shophouse/", 4],
    ["/art/parts/hoaipho-bg-shophouse/", 1],
    ["/art/parts/hoaipho-quay-wall/", 1],
    ["/art/parts/hoaipho-quay-corner/", 1],
    ["/art/parts/hoaipho-pool-steps/", 1],
    ["/art/parts/hoaipho-bg-stilt-a/", 1],
    ["/art/parts/kagami-pilings-reef-islet/", 1],
    ["/art/parts/silk-ropecar-back/", 8],
    ["/art/parts/silk-ropecar-front/", 8],
    ["/tesu/art/palace-wing-west/", 1],
    ["/tesu/art/palace-wing/", 1],
  ]) {
    assertLosslessPart(base, count);
  }

  const world = buildWorld();

  // 2. W-HUNT-75-03: Chùa Cầu ay=214 flush deck; hp-bg-house-6 shifted to 164.6 H open lagoon bay; 2.5D split NB3 Silk Line gondolas
  const brMan = JSON.parse(readFileSync(new URL("../../public/art/parts/hoaipho-bridge/manifest.json", import.meta.url), "utf8"));
  assert.equal(brMan.ay, 214, "W54 hoaipho-bridge ay=214 seats stone abutments flush with QUAY_Y boardwalk");
  const bg6 = world.sprites.find((s) => s.id === "hp-bg-house-6");
  assert.ok(bg6 && Math.abs(bg6.x - h(164.6)) <= 2, `W54 hp-bg-house-6 shifted into open bay at 164.6 H (got ${bg6?.x})`);
  for (const id of ["silk-car-a", "silk-car-b"]) {
    const back = world.sprites.find((s) => s.id === id);
    const front = world.sprites.find((s) => s.id === `${id}:front`);
    assert.equal(back?.p?.sets?.[0]?.base, "/art/parts/silk-ropecar-back/", `W54 ${id} uses fine-1:1 NB3 silk-ropecar-back`);
    assert.equal(front?.p?.sets?.[0]?.base, "/art/parts/silk-ropecar-front/", `W54 ${id}:front uses fine-1:1 NB3 silk-ropecar-front`);
  }

  // 3. W-HUNT-75-04: 4/4 Kagami NB3 islets (`kagami-pilings-reef-islet` at 4420/r3, reflect:true; procedural piles retired via minLevel>=99)
  const pilIslet = world.sprites.find((s) => s.id === "kagami-pilings-reef-islet");
  assert.ok(pilIslet && pilIslet.plane === "back" && pilIslet.reflect === true && pilIslet.p?.sets?.[0]?.base === "/art/parts/kagami-pilings-reef-islet/", "W54 4/4 Kagami NB3 kagami-pilings-reef-islet wired with live reflection");
  const oldPiles = world.pieces.find((p) => p.kind === "op.islet" && p.p?.kind === "piles");
  assert.ok(oldPiles && (oldPiles.minLevel ?? 0) >= 99, "W54 legacy procedural piles islet retired via minLevel>=99");
});

test("Round 76 W55: Fine-1:1 NB3 Foxiang Ge Keep, Watchtower, Sky-Isle Roots, 6 Tsuji/Kumoji Pavilions/Inns, 4 Yuemen Stalls, East Pavilion under:true splash & Hoai Pho quay/steps polish", () => {
  // 1. All Round 76 fine-1:1 NB3 world parts are lossless zero-EXIF VP8L WebPs with canonical count manifests
  for (const [base, count] of [
    ["/tesu/art/palace-keep/", 1],
    ["/tesu/art/palace-wing-west/", 1],
    ["/tesu/art/palace-wing/", 1],
    ["/tesu/art/skyisle-root-bell/", 1],
    ["/tesu/art/skyisle-root-drum/", 1],
    ["/art/parts/palace-watchtower/", 1],
    ["/art/parts/tsuji-station-pavilion/", 1],
    ["/art/parts/tsuji-headhouse-pavilion/", 1],
    ["/art/parts/tsuji-tea-inn-a/", 1],
    ["/art/parts/tsuji-tea-inn-b/", 1],
    ["/art/parts/yuemen-stall-crimson/", 1],
    ["/art/parts/yuemen-stall-indigo/", 1],
    ["/art/parts/yuemen-stall-jade/", 1],
    ["/art/parts/hoaipho-pool-steps/", 1],
  ]) {
    assertLosslessPart(base, count);
  }

  const world = buildWorld();

  // 2. W-HUNT-76-02: East Pavilion waterfall sprays & 1F-3F deck mists render under:true strictly behind canopy columns;
  //    all 6 fillRect tsuji.house (Kumoji + 4 Tsuji inns + Headhouse) & 4 fillRect yuemen.stall replaced by fine-1:1 NB3 heroes
  for (const id of ["east-pav-spray-top", "east-pav-spray-low", "east-pav-deck-mist-1f", "east-pav-deck-mist-2f", "east-pav-deck-mist-3f"]) {
    assert.equal(world.sprites.find((s) => s.id === id)?.under, true, `W55 ${id} renders under:true behind East Pavilion columns`);
  }
  assert.equal(world.sprites.find((s) => s.id === "kumoji-station-pavilion-art")?.p?.sets?.[0]?.base, "/art/parts/tsuji-station-pavilion/", "W55 Kumoji Station uses NB3 tsuji-station-pavilion");
  assert.equal(world.sprites.find((s) => s.id === "tsuji-headhouse-pavilion-art")?.p?.sets?.[0]?.base, "/art/parts/tsuji-headhouse-pavilion/", "W55 Tsuji Headhouse uses NB3 tsuji-headhouse-pavilion");
  for (let i = 0; i < 4; i++) {
    assert.ok(world.sprites.find((s) => s.id === `tsuji-tea-inn-art-${i}` && s.under === true), `W55 tsuji-tea-inn-art-${i} wired under:true`);
    assert.ok(world.sprites.find((s) => s.id === `yuemen-stall-art-${i}` && s.under === true), `W55 yuemen-stall-art-${i} wired under:true`);
  }
  for (const pc of world.pieces.filter((p) => p.kind === "tsuji.house" || p.kind === "yuemen.stall")) {
    assert.ok((pc.minLevel ?? 0) >= 99, `W55 legacy fillRect ${pc.kind} at x=${pc.x} retired via minLevel>=99`);
  }

  // 3. W-HUNT-76-05A/B: Hoai Pho 100 H boardwalk omits brown mainWestBank mud wedge; pool-steps ay=1 flush w/ QUAY_Y
  const westJetty = world.pieces.find((p) => p.plane === "play" && p.kind === "op.jetty" && Math.abs(p.x - h(100)) <= 2);
  assert.equal(westJetty?.p?.west, undefined, "W55 Hoai Pho 100 H westJetty omits brown mainWestBank dirt wedge over stone quay");
  const psMan = JSON.parse(readFileSync(new URL("../../public/art/parts/hoaipho-pool-steps/manifest.json", import.meta.url), "utf8"));
  assert.equal(psMan.ay, 1, "W55 hoaipho-pool-steps ay=1 sits 0px level with QUAY_Y boardwalk");
  for (const v of ["crimson", "indigo", "jade"]) {
    const ym = JSON.parse(readFileSync(new URL(`../../public/art/parts/yuemen-stall-${v}/manifest.json`, import.meta.url), "utf8"));
    assert.ok(ym.h - ym.ay >= 64, `W55 yuemen-stall-${v} carries >=64px plinth below ay=${ym.ay} (h=${ym.h}) to bury 344.5H/363.8H outer-ring slope`);
  }
});

test("Round 77 W56: Fine-1:1 NB3 Sky-Isle Tops, 3-Bay Palace Corridors + Keep Weld, Tsuji/Peak Bell Shrine, 8f Imperial Kite, Hoai Pho Lift Cage, Rock Cove East & 0.25-level Karst Buttresses", () => {
  // 1. All Round 77 fine-1:1 NB3 world parts are lossless zero-EXIF VP8L WebPs with canonical count manifests
  for (const [base, count] of [
    ["/tesu/art/skyisle-bell-top/", 1],
    ["/tesu/art/skyisle-drum-top/", 1],
    ["/tesu/art/palace-wing-west/", 1],
    ["/tesu/art/palace-wing/", 1],
    ["/art/parts/palace-corridor-join/", 1],
    ["/art/parts/palace-watchtower/", 1],
    ["/art/parts/tsuji-bell-shrine/", 1],
    ["/art/parts/tsuji-bell-shrine-summit/", 1],
    ["/art/parts/shanshui-imperial-kite/", 8],
    ["/art/parts/hoaipho-lift-cage/", 1],
    ["/art/parts/rock-cove-east/", 1],
    ["/art/parts/rock-buttress-a/", 1],
    ["/art/parts/rock-buttress-b/", 1],
    ["/art/parts/rock-buttress-c/", 1],
    ["/art/parts/rock-buttress-d/", 1],
    ["/art/parts/rock-buttress-e/", 1],
    ["/art/parts/rock-buttress-f/", 1],
    ["/art/parts/rock-buttress-g/", 1],
  ]) {
    assertLosslessPart(base, count);
  }

  const world = buildWorld();

  // 2. W-HUNT-77-01: Legacy op.palace retired via minLevel>=99; corridor-join-{w,e} wired under:true behind wings & keep
  const opPal = world.pieces.find((p) => p.kind === "op.palace");
  assert.ok(opPal && (opPal.minLevel ?? 0) >= 99, "W56 legacy op.palace retired via minLevel>=99 (0 colonnade bleed)");
  for (const id of ["palace-corridor-join-w", "palace-corridor-join-e"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.under === true && sp.p?.sets?.[0]?.base === "/art/parts/palace-corridor-join/", `W56 ${id} wired under:true`);
  }

  // 3. W-HUNT-77-02: All 7 Kagami karst buttresses run at 0.25 level (2x-res true 1:1 texels at 0.25x vista zoom!)
  for (const sp of buttresses()) {
    assert.equal(sp.p.sets[0].level, 0.25, `W56 ${sp.id} upgraded to level 0.25 fine-1:1 karst spur`);
  }

  // 4. W-HUNT-77-03 & 04: Tsuji & Peak shrines upgraded to NB3 tsuji-bell-shrine; 8-frame NB3 shanshui-imperial-kite
  for (const pc of world.pieces.filter((p) => p.kind === "tsuji.shrine")) {
    assert.ok((pc.minLevel ?? 0) >= 99, `W56 legacy fillRect tsuji.shrine at x=${pc.x} retired via minLevel>=99`);
  }
  assert.ok(world.sprites.find((s) => s.id === "tsuji-bell-shrine-art" && s.under === true && s.p?.sets?.[0]?.base === "/art/parts/tsuji-bell-shrine/"), "W56 tsuji-bell-shrine-art wired under:true");
  assert.ok(world.sprites.find((s) => s.id === "peak-bell-shrine-art" && s.under === true && s.p?.sets?.[0]?.base === "/art/parts/tsuji-bell-shrine-summit/"), "W56 peak-bell-shrine-art wired under:true w/ cantilevered summit corbel arch");
  for (const id of ["tsuji-shrine-life", "peak-shrine-life", "hp-lift-cage-life"]) {
    assert.equal(world.sprites.find((s) => s.id === id)?.hidden, true, `W56 legacy overlay ${id} hidden cleanly`);
  }

  // 5. W-HUNT-77-05B: Hoai Pho west cliff rock-cove-east renders under:true behind hoaipho-quay-wall coping
  for (const id of ["hoaipho-west-cliff-boulders", "hoaipho-west-cliff-boulders-mid", "hoaipho-west-cliff-boulders-far"]) {
    assert.equal(world.sprites.find((s) => s.id === id)?.under, true, `W56 ${id} renders under:true (0 flat seam over quay)`);
  }
});

test("Round 78 W57: Dex-Priority Flat-2D Palace Entrance & Aprons, Kagami Depth-Spread 4K Karsts & Dry-Rock Splash Cleanup, 6 Hall NB3 Kiosks, Bonsai Pines, Yuemen Pillar z & Hoai Pho Splash Pool", () => {
  // 1. All Round 78 NB3 / 4K->1:1 world parts are lossless zero-EXIF VP8L WebPs with canonical count manifests
  for (const [base, count] of [
    ["/tesu/art/storr-crags/", 1],
    ["/tesu/art/skyisle-root-bell/", 1],
    ["/tesu/art/skyisle-root-drum/", 1],
    ["/art/parts/palace-porch-lantern/", 1],
    ["/art/parts/bg-karst-spire-4k/", 1],
    ["/art/parts/bg-karst-far-spire-4k/", 1],
    ["/art/parts/kagami-crag-pine-islet/", 1],
    ["/art/parts/shiraito-bonsai-pine/", 1],
    ["/art/parts/hall-notice-wall/", 1],
    ["/art/parts/hall-sponsors-board/", 1],
    ["/art/parts/hall-world-map-stand/", 1],
    ["/art/parts/hall-crane-desk/", 1],
    ["/art/parts/hall-offering-box-2f/", 1],
    ["/art/parts/hall-request-board-2f/", 1],
  ]) {
    assertLosslessPart(base, count);
  }

  const world = buildWorld();

  // 2. Dex Priority 3A (superseded by R79 W58 clean terrace-over-buildings seam): palace-porch-lantern wired & chunky lantern hidden
  assert.ok(world.sprites.find((s) => s.id === "palace-porch-lantern-art" && s.p?.sets?.[0]?.base === "/art/parts/palace-porch-lantern/"), "W57 fine-1:1 NB3 palace-porch-lantern wired");
  assert.equal(world.sprites.find((s) => s.id === "palace-door-lantern-glow")?.hidden, true, "W57 legacy black-outlined palace-door-lantern-glow hidden");

  // 3. Dex Priority 3B: Phantom back-cliff waterfall splashes & legacy lime op.karst 3230 hidden; depth-spread 4K karsts wired
  for (const id of ["kagami-seastack-falls-w1", "kagami-seastack-falls-w2", "kagami-massif-pillar-mist", "kagami-massif-shelf-mist-w", "kagami-massif-veil-3230"]) {
    assert.equal(world.sprites.find((s) => s.id === id)?.hidden, true, `W57 phantom/legacy Kagami spray ${id} hidden`);
  }
  assert.ok(world.sprites.find((s) => s.id === "bg-karst-kagami-mid" && s.plane === "mid"), "W57 depth-spread mid karst spire wired");
  assert.ok(world.sprites.find((s) => s.id === "bg-karst-far-kagami" && s.plane === "far"), "W57 depth-spread far karst spire wired");

  // 4. W-HUNT-78-04A & 05B/C: Yuemen 340.4 H pillar sits z=-2.5 behind dome; Hoai Pho hp-bg-house-8 clears Splash Pool & pine shore w>=20000
  const yPillar = world.pieces.find((p) => p.plane === "play" && p.kind === "pillar" && Math.abs(p.x - h(340.4)) < 2);
  assert.ok(yPillar && yPillar.z < -2, `W57 Yuemen 340.4H pillar sits behind yuemen.dome (z=${yPillar?.z})`);
  const bgH8 = world.sprites.find((s) => s.id === "hp-bg-house-8");
  const bgH0 = world.sprites.find((s) => s.id === "hp-bg-house-0");
  assert.ok(bgH8 && bgH8.x < h(188), `W57 hp-bg-house-8 shifted clear west of Splash Pool (${bgH8?.x})`);
  assert.ok(bgH0 && bgH0.x > h(85), `W57 hp-bg-house-0 shifted east of hp-lift-station (${bgH0?.x})`);
  const hpPine = world.pieces.find((p) => p.plane === "back" && p.kind === "plain" && p.p?.ramp === "pine" && Math.abs(p.x - h(40)) < 2);
  assert.ok(hpPine && Number(hpPine.p.w) >= 20000, `W57 Hoai Pho pine shore extends past Splash Pool (w=${hpPine?.p?.w})`);

  // 5. Dex #1130 Kagami East Cove -> Gate Road (108.5..111.5 H) 4 exact layering fixes
  const gHeap = world.pieces.find((p) => p.kind === "op.heap" && p.seed === 7919 * 3061);
  assert.ok(gHeap && (gHeap.minLevel ?? 0) >= 99, "W57 beige play-dough op.heap at 110.7 H retired via minLevel>=99");
  const frontJoin = world.pieces.find((p) => p.plane === "front" && p.kind === "op.landing" && p.p?.end === "join");
  assert.ok(frontJoin && (frontJoin.minLevel ?? 0) >= 99, "W57 front-plane op.landing join slab retired via minLevel>=99");
  const eastPine = world.sprites.find((s) => s.id === "kagami-great-east-pine");
  assert.ok(eastPine && eastPine.plane === "play" && !eastPine.under && eastPine.reflect === true, "W57 kagami-great-east-pine renders on play plane (gnarled trunk in front of cliff, behind Zhusha)");
  const eastLap = world.sprites.find((s) => s.id === "kagami-east-cove-lap");
  const eastCove = world.sprites.find((s) => s.id === "kagami-east-cove-rocks");
  assert.ok(eastLap && eastLap.x <= h(108.0) && Number(eastLap.p.w) <= 80, "W57 kagami-east-cove-lap kept strictly over cove water (0 dry Gate Road overlap)");
  assert.ok(eastCove && eastCove.under === true && eastCove.x <= h(108.0), "W57 kagami-east-cove-rocks kept strictly over cove water & under:true");
});

test("Round 79 W58: Top-Level Karst fadeFoot, 2 New 4K->1:1 Mid Karsts, Clean Waterfall Citadel, Palace Terrace-Over-Buildings Seam, East Cove Grounding & Gate Road Lip Mist", () => {
  // 1. All Round 79 new & updated VP8L WebP parts are lossless zero-EXIF with canonical count manifests
  for (const [base, count] of [
    ["/art/parts/bg-karst-kagami-arch-4k/", 1],
    ["/art/parts/bg-karst-kagami-twin-4k/", 1],
    ["/art/parts/bg-karst-waterfall-citadel/", 1],
    ["/art/parts/bg-karst-far-range/", 1],
    ["/art/parts/bg-karst-far-spire-4k/", 1],
    ["/art/parts/bg-karst-massif-hero/", 1],
    ["/art/parts/bg-karst-spires-a/", 1],
    ["/art/parts/bg-karst-spire-4k/", 1],
    ["/art/parts/kagami-great-east-pine/", 1],
    ["/art/parts/hall-screen-2f-0/", 1],
    ["/art/parts/hall-screen-2f-1/", 1],
    ["/art/parts/hall-screen-2f-2/", 1],
    ["/art/parts/hall-nook-lamp/", 1],
    ["/art/parts/hall-nook-bench/", 1],
    ["/art/parts/hall-nook-table/", 1],
    ["/tesu/art/palace-keep/", 1],
    ["/tesu/art/palace-wing/", 1],
    ["/tesu/art/palace-wing-west/", 1],
    ["/art/parts/palace-corridor-join/", 1],
  ]) {
    assertLosslessPart(base, count);
  }

  const world = buildWorld();

  // 2. W-HUNT-79-02A: Every far-plane karst & east cloud-sea mid karst carries TOP-LEVEL fadeFoot (NOT nested inside p!)
  for (const id of ["bg-karst-far-w0", "bg-karst-far-w1", "bg-karst-far-e0", "bg-karst-far-kagami", "bg-karst-far-e1", "bg-karst-far-e2"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && Array.isArray(sp.fadeFoot) && sp.fadeFoot.length === 2, `W58 far karst ${id} has top-level fadeFoot`);
    assert.equal(sp.p?.fadeFoot, undefined, `W58 far karst ${id} does not bury fadeFoot inside p`);
  }
  for (const id of ["bg-karst-court-c", "bg-karst-court-d"]) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp && Array.isArray(sp.fadeFoot) && sp.fadeFoot.length === 2, `W58 cloud-sea karst ${id} has top-level fadeFoot`);
    assert.equal(sp.p?.fadeFoot, undefined, `W58 cloud-sea karst ${id} does not bury fadeFoot inside p`);
  }

  // 3. W-HUNT-79-02B & 02C: Blocky white Tetris-cross shelf mists hidden; 2 distinct 4K->1:1 karsts break up bg-karst-spire-4k clone
  assert.equal(world.sprites.find((s) => s.id === "kagami-massif-shelf-mist-top")?.hidden, true, "W58 blocky shelf-mist-top hidden");
  assert.equal(world.sprites.find((s) => s.id === "kagami-massif-shelf-mist-main")?.hidden, true, "W58 blocky shelf-mist-main hidden");
  assert.equal(world.sprites.find((s) => s.id === "bg-karst-kagami-mid")?.p?.sets?.[0]?.base, "/art/parts/bg-karst-kagami-arch-4k/", "W58 bg-karst-kagami-mid uses distinct arch massif");
  assert.equal(world.sprites.find((s) => s.id === "storr-crags-east")?.p?.sets?.[0]?.base, "/art/parts/bg-karst-kagami-twin-4k/", "W58 storr-crags-east uses distinct twin spire");

  // 4. W-HUNT-79-03: Ink Palace dark barcode aprons stripped (h - ay <= 3) AND palace-terrace-{w,m,e,seam} registered AFTER buildings at FLOOR_Y - 1
  for (const rel of ["public/tesu/art/palace-wing-west", "public/tesu/art/palace-wing", "public/tesu/art/palace-keep", "public/art/parts/palace-corridor-join"]) {
    const m = JSON.parse(readFileSync(new URL(`../../${rel}/manifest.json`, import.meta.url), "utf8"));
    assert.ok(m.h - m.ay <= 3, `W58 ${rel} stripped dark barcode apron (h=${m.h}, ay=${m.ay})`);
  }
  const idxKeep = world.sprites.findIndex((s) => s.id === "palace-keep");
  const idxWingE = world.sprites.findIndex((s) => s.id === "palace-wing-e");
  const idxTerrW = world.sprites.findIndex((s) => s.id === "palace-terrace-w");
  const idxTerrSeam = world.sprites.findIndex((s) => s.id === "palace-terrace-seam");
  assert.ok(idxKeep >= 0 && idxWingE > idxKeep && idxTerrW > idxWingE && idxTerrSeam > idxWingE, "W58 palace-terrace-{w,m,e,seam} draw AFTER palace-keep/wing-{w,e} for 0px flush coping seam");
  assert.equal(world.sprites[idxTerrW].y, h(57.2) - 1, "W58 palace-terrace-w seats flush at FLOOR_Y - 1");

  // 5. W-HUNT-79-04B/C/D: East cove boulders lifted to LAKE_Y, scree-lap moved strictly over water, Gate Road op.wall lip raised + misty crest added
  const lakeY = h(62.6);
  const eastCove = world.sprites.find((s) => s.id === "kagami-east-cove-rocks");
  assert.ok(eastCove && eastCove.y === lakeY, `W58 kagami-east-cove-rocks lifted out of water to LAKE_Y (y=${eastCove?.y})`);
  const screeLap = world.sprites.find((s) => s.id === "kagami-scree-lap");
  assert.ok(screeLap && screeLap.x <= h(107.8) && screeLap.y <= lakeY + 4, `W58 kagami-scree-lap moved west over cove water (x=${screeLap?.x}, y=${screeLap?.y})`);
  const lipMist = world.sprites.find((s) => s.id === "shiraito-west-lip-mist");
  assert.ok(lipMist && lipMist.plane === "back" && lipMist.kind === "sky.fallsmist", "W58 shiraito-west-lip-mist softens Gate Road west waterfall origin");
});
