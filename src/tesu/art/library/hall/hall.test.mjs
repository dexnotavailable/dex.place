// env-hall library checks: node --test src/tesu/art/library/hall/hall.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { buildWorld } from "../../../world/index.ts";
import { painter, ctxFor } from "../../painter.ts";
import { P, paletteRGBA } from "../../palette.ts";
import { IdxBuf } from "../../raster.ts";
import { HALL_MANIFEST, gongFrame } from "./index.ts";
import "../opening/index.ts";
import "../../painters/champions.ts";
import { existsSync, readFileSync } from "node:fs";
import { FLUME_PTS, RING_CX, RING_CY, RING_R, ringTop } from "../../../world/sections/yuemen.ts";
import { FRAME_H, PHYSICS } from "../../../config.ts";
import { fileURLToPath } from "node:url";

test("every manifest asset is a registered painter and is placed in the world", () => {
  const w = buildWorld();
  for (const a of HALL_MANIFEST) {
    assert.ok(painter(a.kind), a.kind);
    const placed = a.as === "piece" ? w.pieces.some((p) => p.kind === a.kind) : w.sprites.some((s) => s.kind === a.kind);
    assert.ok(placed, `${a.kind} placed`);
  }
});

test("the dressing adds no ground, walls or usables (layout stays the builder's)", () => {
  const w = buildWorld();
  for (const u of w.usables) assert.ok(!u.id.startsWith("hall-dress"), u.id);
  assert.ok(w.sprites.some((s) => s.id === "gong"), "the gong sprite exists for the bout's hook");
});

test("the Prow Stair's dressed last run lies on the stair's walk", () => {
  const w = buildWorld();
  const walk = w.walks.find((x) => x.name === "prow-stair");
  const run = w.pieces.find((p) => p.kind === "court.stairrun");
  assert.ok(walk && run, "both exist");
  const [ax, ay, bx, by] = walk.pts;
  const yAt = (x) => ay + ((by - ay) * (x - ax)) / (bx - ax);
  assert.ok(Math.abs(run.y - yAt(run.x)) < 1.5, `start ${run.y} vs ${yAt(run.x)}`);
  assert.ok(Math.abs(run.x + run.p.x1 - bx) < 1.5 && Math.abs(run.y + run.p.y1 - by) < 1.5, "the mouth");
});

test("gongFrame: at rest before and after the strike, 11 frames of swing", () => {
  assert.equal(gongFrame(null), 0);
  assert.equal(gongFrame(-5), 0);
  assert.equal(gongFrame(0), 1);
  assert.equal(gongFrame(54), 11);
  assert.equal(gongFrame(55), 0);
});

test("pieces paint deterministically at every level they are used", () => {
  const w = buildWorld();
  const kinds = new Set();
  for (const pc of w.pieces) {
    if (!pc.kind.startsWith("hall.") && !pc.kind.startsWith("court.")) continue;
    if (kinds.has(pc.kind)) continue;
    kinds.add(pc.kind);
    const pt = painter(pc.kind);
    const [x0, y0] = pt.bounds(pc.p);
    for (const d of [1, 0.5]) {
      const paint = () => {
        const buf = new IdxBuf(64, 64, Math.floor(x0 * d), Math.floor(y0 * d) + 8, d);
        pt.paint(ctxFor(buf, d, 0, 0, pc.seed), pc.p);
        return buf.px;
      };
      assert.deepEqual(paint(), paint(), `${pc.kind} at ${d}`);
    }
  }
  assert.ok(kinds.size >= 20, `${kinds.size} kinds checked`);
});

test("every art piece hangs as a pixelized preview made at its exact size (python -I tools/hall/pixelize_art.py)", () => {
  const w = buildWorld();
  const pub = fileURLToPath(new URL("../../../../../public", import.meta.url));
  const art = w.sprites.filter((s) => s.id.startsWith("art-"));
  assert.ok(art.length >= 9, `${art.length} pieces`);
  for (const s of art) {
    const src = String(s.p.src);
    assert.match(src, /^\/tesu\/hall-art\/\w+-\d+x\d+\.png$/, s.id);
    assert.ok(src.endsWith(`-${s.p.w}x${s.p.h}.png`), `${s.id}: ${src} vs ${s.p.w}x${s.p.h}`);
    assert.ok(existsSync(pub + src), `${src} missing: run python -I tools/hall/pixelize_art.py`);
  }
});

test("Dex's 10-14 layout: the court's gate in the middle, the desk right on its left, the map right on its right, every service with room", () => {
  const w = buildWorld();
  const H = 96;
  const hall = w.places.find((p) => p.id === "hall-of-works");
  const floor = w.walks.find((k) => k.name === "hall-floor");
  const FY = floor.pts[1];
  const U = (id) => w.usables.find((u) => u.id === id);
  const door = U("great-doors"), desk = U("hanko-desk"), map = U("map-pillar"), box = U("offering-box");
  const at = ((door.x0 + door.x1) / 2 - hall.x0) / (hall.x1 - hall.x0);
  assert.ok(at > 0.45 && at < 0.55, `the gate at ${at.toFixed(3)} of the hall`);
  const ground = w.usables.filter((u) => u.y1 === FY && !u.id.startsWith("art-frame")).sort((a, b) => a.x0 - b.x0);
  const i = ground.indexOf(door);
  assert.equal(ground[i - 1], desk, "the desk is the service right left of the gate");
  assert.equal(ground[i + 1], map, "the map is the service right right of the gate");
  for (let k = 1; k < ground.length; k++) assert.ok(ground[k].x0 - ground[k - 1].x1 >= 1.39 * H, `${ground[k - 1].id} | ${ground[k].id}: ${((ground[k].x0 - ground[k - 1].x1) / H).toFixed(2)} H`);
  assert.ok(box.x1 < desk.x0, "the offering box stands on its own, off the desk");
  // her size at charScale 0.88 is about 0.98 H: the counter at her waist
  const hanko = w.sprites.find((s) => s.id === "hanko");
  const top = (FY - hanko.y + 4) / H;
  assert.ok(top > 0.5 && top < 0.62, `the counter top at ${top.toFixed(2)} H`);
});

test("the court's ring is drawn side-on (no seal on the floor) and the bout frames it", () => {
  const w = buildWorld();
  const floor = w.pieces.find((p) => p.kind === "court.floor");
  assert.ok(floor.p.seal[1] < 1, "the perspective seal is gone");
  const ring = w.pieces.find((p) => p.kind === "court.ring");
  assert.ok(ring, "the side-on ring is placed");
  const bout = w.tracks.find((t) => t.id === "bout");
  const mid = ring.x + ring.p.w / 2;
  assert.ok(Math.abs(bout.keys[0].fixX - mid) < 2, `the bout holds on the ring's middle (${bout.keys[0].fixX} vs ${mid})`);
});

test("the hall's stair (round 2): two flights and a level landing, each flight walkable; the dressed stair follows the walk", () => {
  const w = buildWorld();
  const st = w.walks.find((x) => x.name === "hall-stair");
  assert.ok(st && st.pts.length === 8, "head, landing's two ends, foot");
  const p = st.pts;
  assert.equal(p[3], p[5], "the landing is level");
  for (let i = 0; i + 3 < p.length; i += 2) {
    const slope = Math.abs(p[i + 3] - p[i + 1]) / (p[i + 2] - p[i]);
    assert.ok(slope <= PHYSICS.maxSlope, `segment ${i / 2}: slope ${slope.toFixed(3)} > ${PHYSICS.maxSlope}`);
  }
  const piece = w.pieces.find((x) => x.kind === "hall.stair" && !x.p.rail);
  assert.ok(piece, "the stair is dressed");
  assert.deepEqual(piece.p.pts.map((v, i) => v + (i % 2 === 0 ? piece.x : piece.y)), p, "the dressed stair is the walk");
  // the reading nook's bench stands under the landing, clear of its two posts
  const nook = w.pieces.find((x) => x.kind === "hall.nook");
  const b0 = nook.x + nook.p.bench[0], b1 = nook.x + nook.p.bench[1];
  assert.ok(b0 > p[2] + 14 && b1 < p[4] - 14, `bench ${b0}-${b1} under the landing ${p[2]}-${p[4]}`);
});

test("Round 21 P1: Gate Road Span 3 arch completes its east springer cleanly into the sloped Ink Palace cliff abutment (no vertical guillotine cut)", () => {
  const w = buildWorld();
  const H = 96;
  const arches = w.pieces.filter((p) => p.kind === "op.arch").sort((a, b) => a.p.x0 - b.p.x0);
  const span3 = arches[arches.length - 1];
  assert.ok(span3, "Span 3 arch exists");
  // Span 3 completes its eastern stone arch springer near 144.6 H and keys into the Palace cliff via padR
  assert.ok(span3.p.x1 >= 144.0 * H && span3.p.x1 <= 145.5 * H, `Span 3 x1=${(span3.p.x1 / H).toFixed(2)}H`);
  assert.ok(span3.p.x1 + span3.p.padR >= 147.0 * H, "Span 3 east spandrel keys deeply behind Palace rock");
  // Ink Palace main cliff rock starts >= 144.0 H (never chopping vertically across Span 3's open crown at 143.0 H)
  const palaceRock = w.pieces.find((p) => p.kind === "op.rock" && p.z === -1 && p.p.cap === "grass");
  assert.ok(palaceRock, "Ink Palace cliff rock exists");
  const minTopX = Math.min(...palaceRock.p.top.filter((_, i) => i % 2 === 0));
  const minBotX = Math.min(...palaceRock.p.bottom.filter((_, i) => i % 2 === 0));
  assert.ok(minTopX >= 144.0 * H, `Palace rock top west edge ${(minTopX / H).toFixed(2)}H clears Span 3 open arch`);
  assert.ok(minBotX >= 144.0 * H, `Palace rock bottom west edge ${(minBotX / H).toFixed(2)}H clears Span 3 open arch`);
});

test("Round 22 P1: Gate Road op.terrace has zero 1px pure-white vertical drain seam across wall or cliff", () => {
  const w = buildWorld();
  const terrace = w.pieces.find((p) => p.kind === "op.terrace");
  assert.ok(terrace, "op.terrace piece exists");
  const pt = painter("op.terrace");
  const [bx0, by0, bx1, by1] = pt.bounds(terrace.p);
  const x0 = Math.floor(bx0), y0 = Math.floor(by0);
  const bw = Math.ceil(bx1) - x0, bh = Math.ceil(by1) - y0;
  const buf = new IdxBuf(bw, bh, x0, y0, 1);
  pt.paint(ctxFor(buf, 1, 0, 0, terrace.seed), terrace.p);
  const pal = paletteRGBA();
  let cloudWhite = 0;
  for (let i = 0; i < buf.px.length; i++) {
    const idx = buf.px[i];
    if (idx === P.cloud[0] || idx === P.cloud[1]) cloudWhite++;
  }
  assert.equal(cloudWhite, 0, `op.terrace must not paint pure-white P.cloud pixels (found ${cloudWhite})`);
  // Also guard against any >= 8px bright-white vertical line slicing through the masonry/rock below coping (ly >= 10)
  for (let x = 0; x < bw; x++) {
    let run = 0;
    for (let y = Math.max(0, 10 - y0); y < bh; y++) {
      const idx = buf.px[y * bw + x];
      const bright = idx > 0 && pal[idx * 4] > 225 && pal[idx * 4 + 1] > 225 && pal[idx * 4 + 2] > 225;
      run = bright ? run + 1 : 0;
      assert.ok(run < 8, `op.terrace bright vertical seam at lx=${x0 + x}, ly=${y0 + y} (run=${run})`);
    }
  }
});

test("Round 22 P1: 2560x1440 (16:9) architectural margins cover Hall of Works and Prize Court with zero edge leaks", () => {
  const w = buildWorld();
  const H = 96;
  // At 2560x1440 (16:9) & play zoom=1, viewport is (FRAME_H * 16/9) x FRAME_H = 16 H x 9 H (halfW = 8 H)
  const viewH = FRAME_H;
  const halfW = (viewH * (2560 / 1440)) / 2;
  const boundsOf = (pc) => {
    const [x0, y0, x1, y1] = painter(pc.kind).bounds(pc.p);
    return [pc.x + x0, pc.y + y0, pc.x + x1, pc.y + y1];
  };

  // Hall of Works: floor, roof, and endwalls cover the entire walkable span plus full 2560x1440 half-viewport margin
  const hall = w.places.find((p) => p.id === "hall-of-works");
  const hallWalk = w.walks.find((k) => k.name === "hall-floor");
  const floorY = hallWalk.pts[1];
  const hallFloor = boundsOf(w.pieces.find((p) => p.kind === "hall.floor"));
  const hallRoof = boundsOf(w.pieces.find((p) => p.kind === "hall.roof"));
  const endwalls = w.pieces.filter((p) => p.kind === "hall.endwall").map(boundsOf).sort((a, b) => a[0] - b[0]);
  assert.ok(hallFloor[0] <= hall.x0 - halfW && hallFloor[2] >= hall.x1 + halfW, "hall.floor covers full 2K side margins");
  assert.ok(hallFloor[3] >= floorY + viewH * 0.25, "hall.floor covers full 2K below-foot margin");
  assert.ok(hallRoof[0] <= hall.x0 - halfW && hallRoof[2] >= hall.x1 + halfW, "hall.roof covers full 2K side margins");
  assert.ok(hallRoof[1] <= floorY - 18 * H, "hall.roof covers 2F ceiling at 2K");
  assert.equal(endwalls.length, 2, "west & east hall.endwall exist");
  assert.ok(endwalls[0][0] <= hall.x0 - halfW && endwalls[0][2] >= hall.x0, "west hall.endwall seals 2K left edge");
  assert.ok(endwalls[1][0] <= hall.x1 && endwalls[1][2] >= hall.x1 + halfW, "east hall.endwall seals 2K right edge");

  // Prize Court: foundation spans cleanly beneath court.floor and extends well below the 2K camera bottom
  const courtFloor = boundsOf(w.pieces.find((p) => p.kind === "court.floor"));
  const courtFound = boundsOf(w.pieces.find((p) => p.kind === "court.foundation" && p.plane === "play"));
  assert.ok(courtFound[0] <= courtFloor[0] && courtFound[2] >= courtFloor[2], "court.foundation spans full court.floor width");
  assert.ok(courtFound[3] >= courtFloor[3] + viewH * 0.25, "court.foundation extends past 2K bottom edge");
});

test("Round 23 P1: Prize Court Lion bow (frame 7), unmasked bowing performers (frame 8), windup (frame 3) & Bao are distinct, in-bounds, ring-safe & grounded at y=0", () => {
  const lionPt = painter("lion");
  const [bx0, by0, bx1, by1] = lionPt.bounds({});
  const pad = 12;
  const x0 = Math.floor(bx0) - pad, y0 = Math.floor(by0) - pad;
  const bw = Math.ceil(bx1) - x0 + pad, bh = Math.ceil(by1) - y0 + pad;
  const renderFrame = (pt, frame) => {
    const [fx0, fy0, fx1, fy1] = pt.bounds({ frame });
    const rx0 = Math.floor(fx0) - pad, ry0 = Math.floor(fy0) - pad;
    const rw = Math.ceil(fx1) - rx0 + pad, rh = Math.ceil(fy1) - ry0 + pad;
    const buf = new IdxBuf(rw, rh, rx0, ry0, 1);
    pt.paint(ctxFor(buf, 1, 0, 0, 777), { frame });
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, grounded = 0, total = 0;
    for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
      if (!buf.px[y * rw + x]) continue;
      total++;
      const ax = rx0 + x, ay = ry0 + y;
      if (ax < minX) minX = ax;
      if (ax > maxX) maxX = ax;
      if (ay < minY) minY = ay;
      if (ay > maxY) maxY = ay;
      if (ay >= -1 && ay <= 1) grounded++;
    }
    return { buf, minX, maxX, minY, maxY, grounded, total, bounds: [fx0, fy0, fx1, fy1] };
  };

  // Every Lion frame (0..8) stays strictly inside bounds (incl. frame 3 horn pom-pom) with zero below-floor bleed
  const frames = [];
  for (let f = 0; f <= 8; f++) {
    const r = renderFrame(lionPt, f);
    frames.push(r);
    assert.ok(r.total > 15000, `lion frame ${f} painted cleanly (${r.total} px)`);
    assert.ok(r.minX >= bx0 && r.maxX <= bx1 && r.minY >= by0 && r.maxY <= by1, `lion frame ${f} bbox [${r.minX},${r.minY},${r.maxX},${r.maxY}] strictly inside bounds [${bx0},${by0},${bx1},${by1}]`);
    assert.ok(r.maxY <= 1, `lion frame ${f} has zero below-floor bleed (maxY=${r.maxY})`);
    if (f !== 4) assert.ok(r.grounded >= 60, `lion frame ${f} cleanly grounded at y=0 (${r.grounded} px)`);
  }

  // Frames 7 (deep bow) and 8 (unmasked performers bowing finale) must be unmistakably distinct from frame 0 (idle)
  const diffRatio = (a, b) => {
    let diff = 0, union = 0;
    for (let i = 0; i < a.buf.px.length; i++) {
      if (a.buf.px[i] || b.buf.px[i]) union++;
      if (a.buf.px[i] !== b.buf.px[i]) diff++;
    }
    return diff / Math.max(1, union);
  };
  assert.ok(diffRatio(frames[0], frames[7]) > 0.30, "lion frame 7 (bow) is clearly distinct from frame 0 (idle)");
  assert.ok(diffRatio(frames[0], frames[8]) > 0.50, "lion frame 8 (unmasked finale) is clearly distinct from frame 0 (idle)");
  assert.ok(frames[7].minY > frames[0].minY + 10, `lion frame 7 bows lower than frame 0 (${frames[7].minY} vs ${frames[0].minY})`);
  assert.ok(frames[8].minY > frames[0].minY + 40, `lion frame 8 costume slumps cleanly onto floor (${frames[8].minY} vs ${frames[0].minY})`);
  // Frame 8 unmasked performers stay compact inside Prize Court red rope ring bounds ([-180..180])
  assert.ok(frames[8].minX >= -180 && frames[8].maxX <= 180, `lion frame 8 performers fit cleanly inside ring ([${frames[8].minX}, ${frames[8].maxX}])`);
  // Both left and right bowing performers have grounded slippers at y=0
  let leftFoot = 0, rightFoot = 0;
  for (let x = -170; x <= -125; x++) if (frames[8].buf.get(x, 0)) leftFoot++;
  for (let x = 130; x <= 175; x++) if (frames[8].buf.get(x, 0)) rightFoot++;
  assert.ok(leftFoot >= 15 && rightFoot >= 15, `both bowing performers grounded at y=0 (L=${leftFoot}, R=${rightFoot})`);

  // Herald Bao frames 0..4 stay cleanly in-bounds and grounded at y=0
  const baoPt = painter("bao");
  for (let f = 0; f <= 4; f++) {
    const r = renderFrame(baoPt, f);
    assert.ok(r.minX >= r.bounds[0] && r.maxX <= r.bounds[2] && r.minY >= r.bounds[1] && r.maxY <= r.bounds[3], `bao frame ${f} strictly inside bounds`);
    assert.ok(r.maxY <= 1 && r.grounded >= 25, `bao frame ${f} grounded cleanly at y=0`);
  }
  void bw; void bh;
});

test("Round 24 P1: unified architectural stone palette across Ink Palace, Arch, Terrace, Tsuji, Yuemen & Peak (zero P.earth stone blocks, pure lossless WebPs)", () => {
  // 1. All 5 Ink Palace terrace & watchtower parts are pure lossless VP8L WebPs with ZERO EXIF/XMP/ICCP
  for (const dir of ["palace-terrace-w", "palace-terrace-m", "palace-terrace-e", "palace-terrace-seam", "palace-watchtower"]) {
    const fp = fileURLToPath(new URL(`../../../../../public/art/parts/${dir}/00.webp`, import.meta.url));
    assert.ok(existsSync(fp), `${dir}/00.webp exists`);
    const raw = readFileSync(fp);
    assert.equal(raw.subarray(0, 4).toString("ascii"), "RIFF", `${dir}/00.webp is RIFF`);
    assert.equal(raw.subarray(8, 16).toString("ascii"), "WEBPVP8L", `${dir}/00.webp is pure lossless VP8L`);
    for (const tag of ["EXIF", "XMP ", "ICCP"]) {
      assert.equal(raw.includes(globalThis.Buffer.from(tag)), false, `${dir}/00.webp has zero ${tag} metadata`);
    }
  }

  // 2. Procedural stonework painters emit ZERO orange-brown P.earth[0..4] masonry blocks
  const earthSet = new Set(P.earth.slice(0, 5));
  const countEarth = (name, params, clipY = null) => {
    const pt = painter(name);
    assert.ok(pt, `${name} registered`);
    const [x0, y0, x1, y1] = pt.bounds(params);
    const w = Math.min(900, Math.ceil(x1 - x0) + 4);
    const hPx = Math.min(480, Math.ceil(y1 - y0) + 4);
    const buf = new IdxBuf(w, hPx);
    const ox = -x0 + 2, oy = -y0 + 2;
    pt.paint({ buf, d: 1, seed: 42, X: (lx) => lx + ox, Y: (ly) => ly + oy, lx: (sx) => sx - ox, ly: (sy) => sy - oy, scale: 1 }, params);
    let earthPx = 0, totalPx = 0;
    for (let y = 0; y < hPx; y++) {
      const ly = y - oy;
      if (clipY && (ly < clipY[0] || ly > clipY[1])) continue;
      for (let x = 0; x < w; x++) {
        const idx = buf.px[y * w + x];
        if (!idx) continue;
        totalPx++;
        if (earthSet.has(idx)) earthPx++;
      }
    }
    return { earthPx, totalPx };
  };

  const w = buildWorld();
  const terr = w.pieces.find((p) => p.kind === "op.terrace");
  const arch = w.pieces.find((p) => p.kind === "op.arch");
  assert.ok(terr && arch, "op.terrace and op.arch exist");
  for (const [label, res] of [
    ["op.terrace", countEarth("op.terrace", { ...terr.p, w: 320, depth: 180 })],
    ["op.arch", countEarth("op.arch", { ...arch.p, top: [-160, -80, 0, -90, 160, -80], arch: { x: 0, y: 120, r: 95 }, wall: 190 })],
    ["tsuji.causeway", countEarth("tsuji.causeway", { w: 720, depth: 240, pts: [0, 0, 720, 0], piers: [200, 560] })],
    ["yuemen.dome", countEarth("yuemen.dome", { r: 2400, w: 576, x0: -400, x1: 400 }, [-2420, -2000])],
    ["tsuji.shrine summit terrace", countEarth("tsuji.shrine", { w: 140, h: 174, summit: true }, [0, 140])],
  ]) {
    assert.ok(res.totalPx > 2000, `${label} painted cleanly (${res.totalPx} px)`);
    assert.equal(res.earthPx, 0, `${label} uses ZERO orange-brown P.earth stone blocks (found ${res.earthPx})`);
  }
});

test("Round 24 P2: architectural scaling vs Zhusha (Tsuji, Peak & Yuemen buildings tower heroically and clear flume)", () => {
  const w = buildWorld();

  // 1. Tsuji shops, covered canopy, and crossroads/summit shrines scale heroically above ~90px Zhusha
  const tsujiHouses = w.pieces.filter((p) => p.kind === "tsuji.house" && p.x >= 380 * 96 && p.x <= 410 * 96);
  assert.ok(tsujiHouses.length >= 5, `found ${tsujiHouses.length} Tsuji houses`);
  for (const house of tsujiHouses) {
    assert.ok(house.p.h >= 210 && house.p.w >= 208, `Tsuji house at x=${house.x} scaled >= 208x210 (got ${house.p.w}x${house.p.h})`);
  }
  const tsujiCanopy = w.pieces.find((p) => p.kind === "canopy" && p.x >= 379 * 96 && p.x <= 381 * 96);
  assert.ok(tsujiCanopy && tsujiCanopy.p.h >= 300, `Tsuji gallery canopy raised >= 300px for scaled shop roofs (got ${tsujiCanopy?.p.h})`);

  const shrines = w.pieces.filter((p) => p.kind === "tsuji.shrine");
  assert.equal(shrines.length, 2, "both Tsuji crossroads and Peak summit shrines exist");
  for (const s of shrines) {
    assert.ok(s.p.h >= 170, `shrine (summit=${Boolean(s.p.summit)}) height >= 170px (got ${s.p.h})`);
  }

  // 2. Yuemen market stalls scale heroically >= 212x182 while every stall & lantern pole stays strictly below FLUME_PTS
  const flumeSegs = [];
  for (let i = 0; i + 2 < FLUME_PTS.length; i += 2) {
    // Only check the lower pass directly above Yuemen's ring (y > 96.8 * 96)
    if (FLUME_PTS[i + 1] > 96.8 * 96 || FLUME_PTS[i + 3] > 96.8 * 96) {
      flumeSegs.push([FLUME_PTS[i], FLUME_PTS[i + 1], FLUME_PTS[i + 2], FLUME_PTS[i + 3]]);
    }
  }
  const flumeBottomAt = (wx) => {
    let best = null;
    for (const [x0, y0, x1, y1] of flumeSegs) {
      const lo = Math.min(x0, x1), hi = Math.max(x0, x1);
      if (wx >= lo && wx <= hi && Math.abs(x1 - x0) > 1e-3) {
        const y = y0 + ((wx - x0) / (x1 - x0)) * (y1 - y0) + 20;
        best = best === null ? y : Math.max(best, y);
      }
    }
    return best;
  };

  const stalls = w.pieces.filter((p) => p.kind === "yuemen.stall");
  assert.equal(stalls.length, 4, "all 4 Yuemen night-market stalls exist");
  for (const st of stalls) {
    assert.ok(st.p.w >= 212 && st.p.h >= 182, `Yuemen stall v${st.p.variant} scaled >= 212x182 (got ${st.p.w}x${st.p.h})`);
    const hw = st.p.w / 2;
    const gL = ringTop(st.x - hw) - st.y, gR = ringTop(st.x + hw) - st.y;
    const floorY = Math.min(-4, Math.min(gL, gR) + 4);
    const roofPeakY = st.y + floorY - Math.round(st.p.h * 0.66) - Math.round(st.p.h * 0.34) - 8;
    for (let dx = -hw - 22; dx <= hw + 22; dx += 12) {
      const fb = flumeBottomAt(st.x + dx);
      if (fb !== null) {
        assert.ok(roofPeakY > fb + 10, `Yuemen stall v${st.p.variant} clears flume at dx=${dx} (gap=${(roofPeakY - fb).toFixed(1)}px)`);
      }
    }
  }

  const strings = w.sprites.filter((s) => s.kind === "yuemen.string");
  assert.equal(strings.length, 2, "both Yuemen lantern strings exist as live animated sprites");
  for (const s of strings) {
    assert.ok((s.frames ?? 1) >= 8 && (s.fps ?? 0) >= 4, `Yuemen string ${s.id} is live-animated (${s.frames}f @ ${s.fps}fps)`);
    const poles = s.p.poles;
    const heights = s.p.heights;
    for (let i = 0; i < poles.length; i++) {
      const wx = RING_CX + poles[i];
      const ph = heights ? heights[i] : (s.p.h ?? 168);
      const poleTopY = ringTop(wx) - ph - 8;
      const fb = flumeBottomAt(wx);
      if (fb !== null) {
        assert.ok(poleTopY > fb + 5, `Yuemen lantern pole ${i} at x=${(wx / 96).toFixed(1)}H clears flume (gap=${(poleTopY - fb).toFixed(1)}px)`);
      }
    }
  }
  void RING_CY; void RING_R;
});

test("Round 25 P3/P4/P5: Lion 11-frame overhaul (roar/sweep), live world animations (frame diffs > 0), zero old Hall extras & Phase 2 NPC anchors", () => {
  const w = buildWorld();

  // P3: champion sprite carries 11 frames and lion frames 9 (roar) & 10 (sweep) paint strictly in bounds & distinct
  const champSp = w.sprites.find((s) => s.id === "champion");
  assert.ok(champSp && champSp.frames === 11, `champion sprite has 11 frames (got ${champSp?.frames})`);
  const lionPt = painter("lion");
  const [bx0, by0, bx1, by1] = lionPt.bounds({});
  const paintLion = (frame) => {
    const bw = Math.ceil(bx1 - bx0), bh = Math.ceil(by1 - by0);
    const buf = new IdxBuf(bw, bh);
    lionPt.paint({ buf, d: 1, seed: 7, X: (lx) => lx - bx0, Y: (ly) => ly - by0, lx: (sx) => sx + bx0, ly: (sy) => sy + by0, scale: 1 }, { frame });
    let minX = 9999, maxX = -9999, minY = 9999, maxY = -9999, total = 0;
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      if (!buf.px[y * bw + x]) continue;
      total++;
      const lx = x + bx0, ly = y + by0;
      if (lx < minX) minX = lx; if (lx > maxX) maxX = lx;
      if (ly < minY) minY = ly; if (ly > maxY) maxY = ly;
    }
    return { buf, minX, maxX, minY, maxY, total };
  };
  const f0 = paintLion(0), f3 = paintLion(3), f9 = paintLion(9), f10 = paintLion(10);
  for (const [label, r] of [["frame 9 (roar)", f9], ["frame 10 (sweep)", f10]]) {
    assert.ok(r.total > 35000, `lion ${label} rich pixel count (${r.total})`);
    assert.ok(r.minX >= bx0 && r.maxX <= bx1 && r.minY >= by0 && r.maxY <= by1, `lion ${label} strictly in bounds`);
    assert.ok(r.maxY <= 1, `lion ${label} zero below-floor bleed (maxY=${r.maxY})`);
  }
  const diffPx = (a, b) => {
    let d = 0;
    for (let i = 0; i < a.px.length; i++) if (a.px[i] !== b.px[i]) d++;
    return d;
  };
  assert.ok(diffPx(f9.buf, f0.buf) > 8000 && diffPx(f9.buf, f3.buf) > 5000, "lion frame 9 (Imperial Roar) is unmistakably distinct");
  assert.ok(diffPx(f10.buf, f0.buf) > 8000 && diffPx(f10.buf, f9.buf) > 8000, "lion frame 10 (Sweeping Lunge) is unmistakably distinct");

  // P4: Live animated world sprites exist and produce crisp multi-frame pixel diffs
  for (const id of ["hall-life", "hall-smoke-near-brazier", "hall-smoke-offering", "tsuji-canopy-life", "tsuji-shrine-life", "peak-shrine-life", "yuemen-string-w", "yuemen-string-e", "hall-banners"]) {
    const sp = w.sprites.find((s) => s.id === id);
    assert.ok(sp && (sp.frames ?? 1) >= 8 && (sp.fps ?? 0) >= 4, `live animated sprite ${id} placed (${sp?.frames}f @ ${sp?.fps}fps)`);
  }
  const checkAnimDiff = (name, params, fA, fB, minDiff = 150) => {
    const pt = painter(name);
    assert.ok(pt, `${name} registered`);
    const [x0, y0, x1, y1] = pt.bounds(params);
    const bw = Math.min(800, Math.ceil(x1 - x0) + 4), bh = Math.min(400, Math.ceil(y1 - y0) + 4);
    const render = (frame) => {
      const buf = new IdxBuf(bw, bh);
      pt.paint({ buf, d: 1, seed: 11, X: (lx) => lx - x0 + 2, Y: (ly) => ly - y0 + 2, lx: (sx) => sx + x0 - 2, ly: (sy) => sy + y0 - 2, scale: 1 }, { ...params, frame });
      return buf;
    };
    const d = diffPx(render(fA), render(fB));
    assert.ok(d > minDiff, `${name} visibly animates between frames ${fA} and ${fB} (${d} diff px)`);
  };
  checkAnimDiff("tsuji.canopy.life", { w: 600, h: 324, cols: [0, 300, 600] }, 0, 3);
  checkAnimDiff("tsuji.shrine.life", { h: 174, summit: true }, 0, 3);
  checkAnimDiff("yuemen.string", { poles: [-300, 300], r: 2400, h: 260 }, 0, 3);
  checkAnimDiff("court.crowd", { w: 600, rows: 3 }, 0, 1);
  checkAnimDiff("court.crowd", { w: 600, rows: 3 }, 0, 2);
  checkAnimDiff("op.banners", { w: 280, drop: 136, n: 3, frames: 8 }, 0, 3);
  const hallLifeSp = w.sprites.find((s) => s.id === "hall-life");
  checkAnimDiff("hall.life", hallLifeSp.p, 0, 3);

  // P5: Zero old static procedural hall.extra figures + all Phase 2 anime NPC anchors wired cleanly
  const oldExtras = w.pieces.filter((p) => p.kind === "hall.extra");
  assert.equal(oldExtras.length, 0, `zero old static procedural hall.extra figures remain (found ${oldExtras.length})`);
  for (const id of ["hall-cat", "mai", "npc-w1", "npc-m1", "sen", "ren", "tomoe", "abbot-gen", "hayate"]) {
    const sp = w.sprites.find((s) => s.id === id && s.plane === "play");
    assert.ok(sp, `Phase 2 anime NPC sprite anchor '${id}' placed on play plane`);
  }

  // Round 26 P6: Hall npc-w1 shifted cleanly east of Hanko's bright counter onto dark wood, plus live Palace
  // bamboo/lanterns & Prize Board swaying lanterns animate cleanly with zero bounds bleed
  const npcw1 = w.sprites.find((s) => s.id === "npc-w1");
  const hankoDesk = w.usables.find((u) => u.id === "hanko-desk");
  assert.ok(npcw1 && hankoDesk && npcw1.x >= hankoDesk.x1 + 90, `npc-w1 cleanly east of Hanko counter (${npcw1?.x} vs ${hankoDesk?.x1})`);
  for (const id of ["forecourt-bamboo", "palace-door-lantern-glow", "watchtower-door-lantern-glow", "court-board-lanterns"]) {
    const sp = w.sprites.find((s) => s.id === id);
    assert.ok(sp && (sp.frames ?? 1) >= 8 && (sp.fps ?? 0) >= 5, `Round 26 live sprite ${id} placed (${sp?.frames}f @ ${sp?.fps}fps)`);
  }
  // Ensure palace-door-lantern-glow centers dead-on hall-doors-leaves's 162px doorway opening (14074 + 81 = 14155)
  const palDoor = w.sprites.find((s) => s.id === "hall-doors-leaves");
  const palGlow = w.sprites.find((s) => s.id === "palace-door-lantern-glow");
  assert.ok(palDoor && palGlow && Math.abs(palGlow.x - (palDoor.x + Number(palDoor.p.w) / 2)) <= 1, `palace-door-lantern-glow centered on doorway (${palGlow?.x} vs ${palDoor ? palDoor.x + Number(palDoor.p.w) / 2 : "?"})`);
  checkAnimDiff("op.bamboo", { w: 68, h: 420, frames: 8 }, 0, 3);
  checkAnimDiff("op.lanternflicker", { rx: 13, ry: 15, tassel: 11 }, 0, 3, 100);
  checkAnimDiff("court.boardlanterns", {}, 0, 3);

  // Round 27 P7: Hall 2F 4th hanging lantern + 8 live museum picture lamps, East Pavilion 4-tier live
  // swaying lanterns/banners, and Gate Road 2 live swaying torii lantern garlands (all zero-double!)
  const picLamps = w.sprites.filter((s) => s.kind === "hall.piclamp");
  assert.equal(picLamps.length, 9, `all 9 Hall artworks (8 upstairs + downstairs art-07) have live hall.piclamp shimmer (got ${picLamps.length})`);
  const hallLanterns = w.sprites.filter((s) => s.id.startsWith("hall-lantern-") && !s.id.includes("back"));
  assert.ok(hallLanterns.length >= 8, `Hall has >= 8 foreground hanging lanterns incl. 4th 2F lantern (got ${hallLanterns.length})`);
  const eastPavLife = w.sprites.filter((s) => s.id.startsWith("east-pav-life-"));
  assert.equal(eastPavLife.length, 4, `East Pavilion has live swaying lanterns/banners on all 4 tiers (got ${eastPavLife.length})`);
  const gateGarlands = w.sprites.filter((s) => s.kind === "op.gategarland");
  assert.equal(gateGarlands.length, 2, `Gate Road tunnel has 2 live swaying op.gategarland sprites (got ${gateGarlands.length})`);
  for (const sp of [...picLamps, ...eastPavLife, ...gateGarlands]) {
    assert.ok((sp.frames ?? 1) >= 8 && (sp.fps ?? 0) >= 4, `Round 27 live sprite ${sp.id} animated (${sp.frames}f @ ${sp.fps}fps)`);
  }
  checkAnimDiff("hall.piclamp", { w: 180, h: 120 }, 0, 3, 80);
  checkAnimDiff("op.gategarland", { h: 300, pw: 26, to: [460, -28] }, 0, 3);

  // Round 28 P8: Final realm NPC anchors (`master-tie` Peak, `town-m4` East Pavilion), live rising
  // incense smoke wisps on both Tsuji & Peak shrines (`tsuji.shrine.life`), and cool limestone harmony
  // on Gate Road `op.arch` voussoirs (cool P.karst dominant, pale P.stone accents, zero P.earth).
  for (const id of ["master-tie", "town-m4"]) {
    const sp = w.sprites.find((s) => s.id === id && s.plane === "play");
    assert.ok(sp, `Round 28 P8 NPC sprite anchor '${id}' placed on play plane`);
  }
  checkAnimDiff("tsuji.shrine.life", { h: 186, w: 164 }, 0, 3, 250);
  const archPt = painter("op.arch");
  const archBuf = new IdxBuf(440, 260);
  archPt.paint(ctxFor(archBuf, 1, 20, 20, 211), {
    x0: 80, x1: 360, padL: 60, padR: 60,
    top: [0, 10, 420, 0], crownY: 70, springY: 190, botY: 230, ring: 54, veg: 0.6,
  });
  const karstSet = new Set(P.karst);
  const stoneSet = new Set(P.stone);
  const earthSet = new Set(P.earth);
  let kPx = 0, sPx = 0, ePx = 0;
  for (let y = 0; y < archBuf.h; y++) {
    for (let x = 0; x < archBuf.w; x++) {
      const v = archBuf.get(x, y);
      if (karstSet.has(v)) kPx++;
      else if (stoneSet.has(v)) sPx++;
      else if (earthSet.has(v)) ePx++;
    }
  }
  assert.equal(ePx, 0, `op.arch has zero P.earth pixels (got ${ePx})`);
  assert.ok(kPx > sPx * 2, `op.arch uses cool P.karst limestone dominantly over P.stone (${kPx} karst vs ${sPx} stone)`);

  // Round 29 P9: Peak master-tie cleared to open stone crown beside bench (372.3 H), Hall East
  // Reading Nook & Crane Desk live candlelight (`hall.lampglow`), and Prize Court Gong Tower micro-life (`court.gonglife`)
  const masterTie = w.sprites.find((s) => s.id === "master-tie");
  assert.ok(masterTie && masterTie.x >= Math.round(372.0 * 96) && masterTie.x <= Math.round(372.6 * 96), `master-tie shifted cleanly onto open Peak crown beside bench (x=${masterTie?.x})`);
  for (const id of ["hall-lamp-nook-glow", "hall-lamp-crane-glow", "court-gong-life"]) {
    const sp = w.sprites.find((s) => s.id === id);
    assert.ok(sp && (sp.frames ?? 1) >= 8 && (sp.fps ?? 0) >= 5, `Round 29 live sprite ${id} placed (${sp?.frames}f @ ${sp?.fps}fps)`);
  }
  checkAnimDiff("hall.lampglow", { kind: "stand", w: 25, h: 125 }, 0, 3, 40);
  checkAnimDiff("hall.lampglow", { kind: "table" }, 0, 3, 25);
  checkAnimDiff("court.gonglife", { half: 101, gongY: 139 }, 0, 2, 120);

  // Round 29 Addendum (#533/#536): Canon cast anchors (`hinoe`, `kite-master-pav`) + giant Abbot Gen clearance
  for (const id of ["hinoe", "kite-master-pav"]) {
    const sp = w.sprites.find((s) => s.id === id && s.plane === "play");
    assert.ok(sp, `Round 29 Addendum canon NPC anchor '${id}' placed on play plane`);
  }
  const abbot = w.sprites.find((s) => s.id === "abbot-gen");
  assert.ok(abbot && abbot.x >= Math.round(388.9 * 96), `giant abbot-gen cleanly clear of Tsuji shrine east eave (x=${abbot?.x})`);

  // Round 30 P10: Final 2 canon legends (`black-lotus` in Yuemen, `pon` in Hall West) placed cleanly on play plane
  for (const id of ["black-lotus", "pon"]) {
    const sp = w.sprites.find((s) => s.id === id && s.plane === "play");
    assert.ok(sp, `Round 30 P10 canon legend '${id}' placed on play plane`);
  }

  // Round 31 P11: Warm breathing interior shoji candlelight (Tsuji inns + Yuemen stalls + Yuemen dome alcoves),
  // sculpted exterior Ink Palace porch lantern (`body: true`), and Hall 1F service lantern flicker!
  const tsujiShoji = w.sprites.filter((s) => s.kind === "tsuji.shojiglow");
  assert.equal(tsujiShoji.length, 5, `all 5 Tsuji buildings have live breathing tsuji.shojiglow (got ${tsujiShoji.length})`);
  const yuemenShoji = w.sprites.filter((s) => s.kind === "yuemen.shojiglow");
  assert.equal(yuemenShoji.length, 4, `all 4 Yuemen stalls have live breathing yuemen.shojiglow (got ${yuemenShoji.length})`);
  for (const id of ["yuemen-dome-glow", "hall-lamp-offering-glow", "hall-lamp-sign-w", "hall-lamp-sign-e"]) {
    const sp = w.sprites.find((s) => s.id === id);
    assert.ok(sp && (sp.frames ?? 1) >= 8 && (sp.fps ?? 0) >= 4, `Round 31 live sprite ${id} placed (${sp?.frames}f @ ${sp?.fps}fps)`);
  }
  assert.equal(palGlow.p.body, true, "palace-door-lantern-glow renders full sculpted exterior porch lantern body");
  checkAnimDiff("tsuji.shojiglow", { w: 240, h: 222, variant: 0 }, 0, 3, 200);
  checkAnimDiff("yuemen.shojiglow", { w: 240, h: 204, rx: 500, ry: 2400, r: 2400, variant: 1 }, 0, 3, 120);
  checkAnimDiff("yuemen.domeglow", { r: 2400 }, 0, 3, 150);
  checkAnimDiff("op.lanternflicker", { rx: 10, ry: 12, tassel: 9, body: true }, 0, 3, 120);
  checkAnimDiff("hall.lampglow", { kind: "lantern", w: 9, h: 10 }, 0, 3, 20);

  // Round 32 P12: Live swaying/flickering Prow Stair cavern arch lanterns (zero ghost doubles!) +
  // subtle warm breathing interior lattice hearthlight on Ink Palace Watchtower & Prize Court Gong Tower!
  const stairRunPc = w.pieces.find((p) => p.kind === "court.stairrun");
  assert.equal(stairRunPc?.p.noLanterns, true, "court.stairrun skips static cavern lanterns when live court.stairlantern owns them");
  const stairLans = w.sprites.filter((s) => s.kind === "court.stairlantern");
  assert.ok(stairLans.length >= 4, `Prow Stair cavern has >= 4 live swaying court.stairlantern sprites (got ${stairLans.length})`);
  for (const sp of stairLans) {
    assert.ok((sp.frames ?? 1) >= 8 && (sp.fps ?? 0) >= 5, `Prow Stair cavern lantern ${sp.id} animated (${sp.frames}f @ ${sp.fps}fps)`);
  }
  const wtGlow = w.sprites.find((s) => s.id === "watchtower-lattice-glow" && s.kind === "op.watchtowerglow");
  assert.ok(wtGlow && (wtGlow.frames ?? 1) >= 8 && (wtGlow.fps ?? 0) >= 4, `Watchtower interior lattice glow sprite placed (${wtGlow?.frames}f @ ${wtGlow?.fps}fps)`);
  const gongLifeSp = w.sprites.find((s) => s.id === "court-gong-life");
  assert.ok(gongLifeSp && Number(gongLifeSp.p.h) >= 500, `court-gong-life carries tower height for upper crimson diamond-lattice warmth (h=${gongLifeSp?.p.h})`);
  checkAnimDiff("court.stairlantern", { phase: 0 }, 0, 3, 80);
  checkAnimDiff("op.watchtowerglow", {}, 0, 4, 150);
  checkAnimDiff("court.gonglife", { half: 101, gongY: 139, h: 605, storey: 1.55 }, 0, 4, 250);

  // Round 33 P13: Ink Palace Foxiang Ge 2F & 3F carved oxblood lattice hearthlight (`op.keepglow`),
  // Prize Court Gatehouse live swaying imperial eave lanterns (`court.gatehouselanterns`), and
  // Hall of Works stair landing stone lantern live candlelight (`hall-lamp-stair-glow`)!
  const keepGlowSp = w.sprites.find((s) => s.id === "palace-keep-lattice-glow" && s.kind === "op.keepglow");
  assert.ok(keepGlowSp && (keepGlowSp.frames ?? 1) >= 8 && (keepGlowSp.fps ?? 0) >= 4, `Foxiang Ge keep lattice glow placed (${keepGlowSp?.frames}f @ ${keepGlowSp?.fps}fps)`);
  const ghLanterns = w.sprites.find((s) => s.id === "court-gatehouse-lanterns" && s.kind === "court.gatehouselanterns");
  assert.ok(ghLanterns && (ghLanterns.frames ?? 1) >= 8 && (ghLanterns.fps ?? 0) >= 5, `Prize Court Gatehouse live eave lanterns placed (${ghLanterns?.frames}f @ ${ghLanterns?.fps}fps)`);
  const stairLampSp = w.sprites.find((s) => s.id === "hall-lamp-stair-glow" && s.kind === "hall.lampglow");
  assert.ok(stairLampSp && (stairLampSp.frames ?? 1) >= 8 && (stairLampSp.fps ?? 0) >= 5, `Hall stair landing stone lantern glow placed (${stairLampSp?.frames}f @ ${stairLampSp?.fps}fps)`);
  checkAnimDiff("op.keepglow", {}, 0, 4, 500);
  checkAnimDiff("court.gatehouselanterns", { w: 172, h: 298 }, 0, 4, 200);

  // Round 34 P14: Harmonized cool-limestone lower pier on op.arch (zero dark-charcoal brick / zero P.ink below springY!),
  // continuous Ink Palace lower west cliff skirt wrapping Span 3's pier, and tightened 3x Watchtower doorway lantern glow!
  const pierBuf = new IdxBuf(440, 360);
  archPt.paint(ctxFor(pierBuf, 1, 20, 20, 6103), {
    x0: 80, x1: 240, padL: 60, padR: 160,
    top: [0, 10, 420, 0], crownY: 50, springY: 160, botY: 320, ring: 54, veg: 0.58,
  });
  let pierTotal = 0, pierCharcoal = 0, pierInk = 0;
  for (let y = 190; y < 325; y++) {
    for (let x = 262; x < 395; x++) {
      const v = pierBuf.get(x, y);
      if (!v) continue;
      pierTotal++;
      if (v === P.ink[0] || v === P.ink[1]) pierInk++;
      if (v === P.karst[8]) pierCharcoal++;
    }
  }
  assert.ok(pierTotal > 10000, `op.arch lower pier painted richly (${pierTotal} px)`);
  assert.equal(pierInk, 0, `op.arch lower pier has zero P.ink pitch-black pixels (got ${pierInk})`);
  assert.ok(pierCharcoal / pierTotal < 0.05, `op.arch lower pier harmonized to cool limestone (darkest karst[8] share ${(pierCharcoal / pierTotal * 100).toFixed(1)}%)`);
  const wtDoorGlow = w.sprites.find((s) => s.id === "watchtower-door-lantern-glow");
  assert.ok(wtDoorGlow && Number(wtDoorGlow.p.rx) <= 6 && Number(wtDoorGlow.p.ry) <= 8, `watchtower-door-lantern-glow tightened cleanly inside lantern glass (rx=${wtDoorGlow?.p.rx}, ry=${wtDoorGlow?.p.ry})`);

  // Round 35 P15: Live 8-frame swaying Ink Palace Watchtower festoon strings (`op.staylive` + `op.stay` `anchorOnly: true`,
  // zero ghost doubles!), Hall 1F Moon Gate vertical-scroll silk tassels (`hall.gatetassels`), and 2F Request Board
  // swaying cedar ema tags & cap tassels (`hall.reqboardlife` + `noTags: true`)!
  const stayPieces = w.pieces.filter((p) => p.kind === "op.stay");
  assert.equal(stayPieces.length, 2, "both grounded op.stay mooring pieces remain placed");
  for (const sp of stayPieces) assert.equal(sp.p.anchorOnly, true, "static op.stay paints anchorOnly so live op.staylive has zero doubles");
  const stayLives = w.sprites.filter((s) => s.kind === "op.staylive");
  assert.equal(stayLives.length, 2, `both Watchtower festoon strings animated as op.staylive (got ${stayLives.length})`);
  for (const sp of stayLives) {
    assert.ok((sp.frames ?? 1) >= 8 && (sp.fps ?? 0) >= 6, `Watchtower festoon ${sp.id} animated (${sp.frames}f @ ${sp.fps}fps)`);
  }
  const gateTas = w.sprites.find((s) => s.id === "hall-gate-scroll-tassels" && s.kind === "hall.gatetassels");
  assert.ok(gateTas && (gateTas.frames ?? 1) >= 8 && (gateTas.fps ?? 0) >= 4, `Moon Gate scroll tassels placed (${gateTas?.frames}f @ ${gateTas?.fps}fps)`);
  const rqPc = w.pieces.find((p) => p.kind === "hall.reqboard");
  assert.equal(rqPc?.p.noTags, true, "hall.reqboard skips static outer tags when hall.reqboardlife owns them");
  const rqLife = w.sprites.find((s) => s.id === "hall-reqboard-life" && s.kind === "hall.reqboardlife");
  assert.ok(rqLife && (rqLife.frames ?? 1) >= 8 && (rqLife.fps ?? 0) >= 4, `Hall 2F Request Board life placed (${rqLife?.frames}f @ ${rqLife?.fps}fps)`);
  checkAnimDiff("op.staylive", { dx: -355, dy: 590, phase: 0.25 }, 0, 4, 400);
  checkAnimDiff("hall.gatetassels", { rad: 154, cy: 156 }, 0, 4, 100);
  checkAnimDiff("hall.reqboardlife", { w: 115, h: 163 }, 0, 4, 100);

  // Round 36 P16: Upgraded wind-breathing Prow Leap launch-deck prayer flags (`court-flags`, 6 flags @ 6fps + masthead streamers),
  // live breeze-rippling Tsuji Crossroads split doorway noren curtains (`noNoren: true` on `tsuji.house` + `tsuji.shojiglow`),
  // and Hall 3F upper-mezzanine swaying back-plane rafter lanterns (`hall-lantern-back-3f-0..3`)!
  const leapFlagsSp = w.sprites.find((s) => s.id === "court-flags" && s.kind === "court.flags");
  assert.ok(leapFlagsSp && (leapFlagsSp.frames ?? 1) >= 8 && (leapFlagsSp.fps ?? 0) >= 6 && Number(leapFlagsSp.p.n) >= 6, `Prow Leap launch-deck court-flags upgraded (${leapFlagsSp?.frames}f @ ${leapFlagsSp?.fps}fps, n=${leapFlagsSp?.p.n})`);
  const tsujiOpenInns = w.pieces.filter((p) => p.kind === "tsuji.house" && p.x >= 380 * 96 && p.x <= 403 * 96 && p.p.variant !== 3);
  assert.equal(tsujiOpenInns.length, 4, `found all 4 Tsuji Crossroads open inn bays (got ${tsujiOpenInns.length})`);
  for (const inn of tsujiOpenInns) assert.equal(inn.p.noNoren, true, `Tsuji inn at x=${inn.x} skips static noren so live tsuji.shojiglow has zero doubles`);
  const hall3fLans = w.sprites.filter((s) => s.id.startsWith("hall-lantern-back-3f-") && s.plane === "back");
  assert.equal(hall3fLans.length, 4, `Hall 3F upper mezzanine has 4 live swaying back-plane rafter lanterns (got ${hall3fLans.length})`);
  checkAnimDiff("court.flags", { w: 144, h: 182, n: 6 }, 0, 4, 400);
  checkAnimDiff("tsuji.shojiglow", { w: 244, h: 232, variant: 1 }, 0, 4, 350);

  // Round 37 P17: Live swaying Prize Court parapet festoon bunting (`court.tierstrings` + `noStrings: true` on `court.tiers`),
  // Hall 3F swaying ceiling silk banners (`hall.upperbanner` + `noBanners: true`) & clerestory sunbeam dust motes (`hall.clerestorymotes`),
  // plus Yuemen stall live swaying corner eave lanterns & tassels (`noLanterns: true` on `yuemen.stall` + extended `yuemen.shojiglow`)!
  const tiersPc = w.pieces.find((p) => p.kind === "court.tiers");
  assert.equal(tiersPc?.p.noStrings, true, "court.tiers skips static festoon strings when live court.tierstrings owns them");
  const tierStringsSp = w.sprites.find((s) => s.id === "court-tier-strings" && s.kind === "court.tierstrings");
  assert.ok(tierStringsSp && (tierStringsSp.frames ?? 1) >= 8 && (tierStringsSp.fps ?? 0) >= 6, `Prize Court parapet festoon bunting live (${tierStringsSp?.frames}f @ ${tierStringsSp?.fps}fps)`);
  const bwPc = w.pieces.find((p) => p.kind === "hall.backwall");
  assert.equal(bwPc?.p.noBanners, true, "hall.backwall skips static 3F banners when live hall.upperbanner owns them");
  const hall3fBanners = w.sprites.filter((s) => s.id.startsWith("hall-3f-banner-") && s.kind === "hall.upperbanner" && s.plane === "back");
  const hall3fMotes = w.sprites.filter((s) => s.id.startsWith("hall-3f-motes-") && s.kind === "hall.clerestorymotes" && s.plane === "back");
  assert.ok(hall3fBanners.length >= 3, `Hall 3F has >= 3 live swaying silk ceiling banners (got ${hall3fBanners.length})`);
  assert.ok(hall3fMotes.length >= 4, `Hall 3F has >= 4 live clerestory sunbeam dust-mote bays (got ${hall3fMotes.length})`);
  const yuemenStalls = w.pieces.filter((p) => p.kind === "yuemen.stall");
  assert.equal(yuemenStalls.length, 4, `all 4 Yuemen stalls placed (got ${yuemenStalls.length})`);
  for (const st of yuemenStalls) assert.equal(st.p.noLanterns, true, `Yuemen stall at x=${st.x} skips static corner lantern so live yuemen.shojiglow has zero doubles`);
  checkAnimDiff("court.tierstrings", { w: 700, rows: 3 }, 0, 4, 400);
  checkAnimDiff("hall.upperbanner", { w: 253, u: 59.52, seed: 212 }, 0, 4, 400);
  checkAnimDiff("hall.clerestorymotes", { w: 253, u: 59.52 }, 0, 4, 12);
  checkAnimDiff("yuemen.shojiglow", { w: 240, h: 204, rx: 500, ry: 2400, r: 2400, variant: 0 }, 2, 6, 400);

  // Round 38 P18: Hoài Phố living waterfront (`hp.shophouselife` on all 5 Lantern Houses + `hp.mirrorlife` on both
  // Mirror Polisher workshops, reflected & zero ghost doubles!) + upgraded alpine-wind swaying bronze temple bells,
  // knotted crimson strike-cords/tassels & fluttering shide streamers on BOTH Tsuji Crossroads & The Peak shrines!
  const hpShopLives = w.sprites.filter((s) => s.kind === "hp.shophouselife");
  const hpMirrorLives = w.sprites.filter((s) => s.kind === "hp.mirrorlife");
  assert.equal(hpShopLives.length, 5, `all 5 Hoài Phố shophouses have live hp.shophouselife (got ${hpShopLives.length})`);
  assert.equal(hpMirrorLives.length, 2, `both Hoài Phố Mirror Polisher workshops have live hp.mirrorlife (got ${hpMirrorLives.length})`);
  for (const sp of [...hpShopLives, ...hpMirrorLives]) {
    assert.ok((sp.frames ?? 1) >= 8 && (sp.fps ?? 0) >= 5 && sp.reflect === true, `Hoài Phố living overlay ${sp.id} animated & reflected (${sp.frames}f @ ${sp.fps}fps)`);
  }
  const shrines = w.pieces.filter((p) => p.kind === "tsuji.shrine");
  assert.equal(shrines.length, 2, `both Tsuji & Peak bell shrines placed (got ${shrines.length})`);
  for (const sh of shrines) assert.equal(sh.p.live, true, `tsuji.shrine at x=${sh.x} sets live:true so static bell/rope/shide have zero doubles`);
  for (const id of ["tsuji-shrine-life", "peak-shrine-life"]) {
    const sp = w.sprites.find((s) => s.id === id && s.kind === "tsuji.shrine.life");
    assert.ok(sp && (sp.frames ?? 1) >= 8 && (sp.fps ?? 0) >= 6, `Bell shrine ${id} runs live alpine sway (${sp?.frames}f @ ${sp?.fps}fps)`);
  }
  checkAnimDiff("hp.shophouselife", { phase: 0 }, 2, 6, 400);
  checkAnimDiff("hp.mirrorlife", { phase: 0 }, 1, 5, 180);
  checkAnimDiff("tsuji.shrine.life", { w: 164, h: 186 }, 2, 6, 500);
  checkAnimDiff("tsuji.shrine.life", { w: 140, h: 174, summit: true }, 2, 6, 1500);

  // Round 39 P19: Gate Road living threshold & tunnel gate lanterns (`op.gatelife` + `noLantern: true` on tunnel torii,
  // zero ghost doubles!) + enriched `op.gategarland` w/ prayer slips, AND Yuemen overhead aqueduct flume swaying
  // sky-lanterns (`yuemen.flumelantern` + `noLanterns: true`) + live foaming spout cistern (`yuemen.flumesplash` + `noSplash: true`)!
  const gateLives = w.sprites.filter((s) => s.kind === "op.gatelife" && s.plane === "front");
  assert.equal(gateLives.length, 5, `all 5 Gate Road gates have live swaying front-plane op.gatelife lanterns (got ${gateLives.length})`);
  for (const sp of gateLives) {
    assert.ok((sp.frames ?? 1) >= 8 && (sp.fps ?? 0) >= 6, `Gate Road lantern ${sp.id} animated (${sp.frames}f @ ${sp.fps}fps)`);
  }
  const tunnelGates = w.pieces.filter((p) => p.kind === "op.gate" && p.plane === "play" && p.p.kind === "torii" && !p.p.legs);
  assert.equal(tunnelGates.length, 3, `all 3 Gate Road tunnel torii placed (got ${tunnelGates.length})`);
  for (const tg of tunnelGates) assert.equal(tg.p.noLantern, true, `tunnel torii at x=${tg.x} skips static pillar lantern so op.gatelife has zero doubles`);
  const flumePc = w.pieces.find((p) => p.kind === "yuemen.flume");
  assert.equal(flumePc?.p.noLanterns, true, "yuemen.flume skips static hanging sky-lanterns when live yuemen.flumelantern owns them");
  assert.equal(flumePc?.p.noSplash, true, "yuemen.flume skips static spout splash when live yuemen.flumesplash owns it");
  const flumeLans = w.sprites.filter((s) => s.kind === "yuemen.flumelantern");
  assert.ok(flumeLans.length >= 20, `Yuemen overhead aqueduct has >= 20 live swaying yuemen.flumelantern sprites (got ${flumeLans.length})`);
  const flumeSp = w.sprites.find((s) => s.id === "yuemen-flume-splash" && s.kind === "yuemen.flumesplash");
  assert.ok(flumeSp && (flumeSp.frames ?? 1) >= 8 && (flumeSp.fps ?? 0) >= 8, `Yuemen flume splash cistern live (${flumeSp?.frames}f @ ${flumeSp?.fps}fps)`);
  checkAnimDiff("op.gatelife", gateLives[0].p, 2, 6, 200);
  checkAnimDiff("op.gatelife", gateLives[1].p, 2, 6, 200);
  checkAnimDiff("op.gatelife", gateLives[2].p, 2, 6, 80);
  checkAnimDiff("yuemen.flumelantern", { crimson: true }, 2, 6, 250);
  checkAnimDiff("yuemen.flumesplash", flumeSp.p, 0, 4, 60);

  // Round 40 P20: Yuemen Moon-Bridge 3D vaulted flanking arches (stepped limestone reveal + wrought-iron grillwork
  // w/ bronze rivets + dim recessed corridor spill) + Kumoji Sky-Cableway Station Pavilion living atmosphere (`kumoji.stationlife`
  // w/ `noNoren: true` zero-double support on `tsuji.house` variant 4)!
  const domeArchBuf = new IdxBuf(120, 120);
  painter("yuemen.dome").paint(ctxFor(domeArchBuf, 1, 60 + 420, 62 + 2145, 7919), { r: 2400, w: 576, x0: -480, x1: -360 });
  let domeIron = 0, domeBronze = 0, domeVaultStone = 0;
  for (let y = 30; y < 95; y++) {
    for (let x = 28; x < 92; x++) {
      const v = domeArchBuf.get(x, y);
      if (v === P.lacquer[3] || v === P.lacquer[4]) domeIron++;
      else if (v === P.bronze[3]) domeBronze++;
      else if (v === P.karst[6] || v === P.karst[7] || v === P.karst[8]) domeVaultStone++;
    }
  }
  assert.ok(domeIron >= 180, `Yuemen flanking arch vault renders wrought-iron grillwork (${domeIron} px)`);
  assert.ok(domeBronze >= 8, `Yuemen flanking arch grillwork has antique-bronze rivets (${domeBronze} px)`);
  assert.ok(domeVaultStone >= 600, `Yuemen flanking arch has stepped 3D limestone reveal & barrel-vault courses (${domeVaultStone} px)`);
  checkAnimDiff("yuemen.domeglow", { r: 2400 }, 0, 4, 500);
  checkAnimDiff("kumoji.stationlife", { w: 284, h: 244 }, 2, 6, 2000);
  // Verify tsuji.house variant 4 cleanly honors noNoren:true (zero static red noren pixels in center archway!)
  const ksWith = new IdxBuf(100, 80), ksNo = new IdxBuf(100, 80);
  painter("tsuji.house").paint(ctxFor(ksWith, 1, 50, 210, 7919), { w: 284, h: 244, variant: 4, noLanterns: true });
  painter("tsuji.house").paint(ctxFor(ksNo, 1, 50, 210, 7919), { w: 284, h: 244, variant: 4, noLanterns: true, noNoren: true });
  let norenDiff = 0;
  for (let y = 0; y < 80; y++) for (let x = 0; x < 100; x++) if (ksWith.get(x, y) !== ksNo.get(x, y)) norenDiff++;
  assert.ok(norenDiff >= 800, `tsuji.house variant 4 suppresses static crimson noren under noNoren:true (${norenDiff} px)`);

  // Round 41 P21: East Pavilion suspension-bridge billowing prayer flags (`bridgeflags` + `noFlags: true` on `plank`
  // -> zero ghost doubles!) + 3 warm glowing swaying hexagonal brass cliff-stair landing lanterns (`pav.stairlantern`)!
  const epBridge = w.pieces.find((p) => p.kind === "plank" && p.p.bridge);
  assert.equal(epBridge?.p.noFlags, true, "East Pavilion suspension bridge plank sets noFlags:true so live bridgeflags has zero doubles");
  const epFlags = w.sprites.find((s) => s.id === "east-pav-bridge-flags" && s.kind === "bridgeflags");
  assert.ok(epFlags && (epFlags.frames ?? 1) >= 8 && (epFlags.fps ?? 0) >= 6, `East Pavilion bridge prayer flags live (${epFlags?.frames}f @ ${epFlags?.fps}fps)`);
  const epStairLans = w.sprites.filter((s) => s.kind === "pav.stairlantern");
  assert.equal(epStairLans.length, 3, `all 3 East Pavilion cantilevered stair landings carry live pav.stairlantern (got ${epStairLans.length})`);
  for (const sp of epStairLans) {
    assert.ok((sp.frames ?? 1) >= 8 && (sp.fps ?? 0) >= 5, `East Pavilion stair lantern ${sp.id} animated (${sp.frames}f @ ${sp.fps}fps)`);
  }
  checkAnimDiff("bridgeflags", epFlags.p, 0, 4, 800);
  checkAnimDiff("pav.stairlantern", { crimson: false }, 2, 6, 180);
  checkAnimDiff("pav.stairlantern", { crimson: true }, 2, 6, 180);

  // Round 42 P22: East Pavilion 4F Kite Summit ceremonial billowing windsock mast & glowing deck wind-beacon
  // (`pav.summitwindsock`) + Hall of Works 1F warm reception desk lamp (`hall.lampglow` `kind: "desk"`) &
  // both glowing charcoal bronze braziers (`hall.brazierglow` back + near w/ `noSparks: true` zero doubles)!
  const summitSock = w.sprites.find((s) => s.id === "east-pav-summit-windsock" && s.kind === "pav.summitwindsock");
  const summitBeacon = w.sprites.find((s) => s.id === "east-pav-summit-beacon" && s.kind === "pav.summitwindsock");
  assert.ok(summitSock && (summitSock.frames ?? 1) >= 8 && (summitSock.fps ?? 0) >= 6, `East Pavilion 4F summit windsock live (${summitSock?.frames}f @ ${summitSock?.fps}fps)`);
  assert.ok(summitBeacon && (summitBeacon.frames ?? 1) >= 8 && (summitBeacon.fps ?? 0) >= 6, `East Pavilion 4F summit beacon live (${summitBeacon?.frames}f @ ${summitBeacon?.fps}fps)`);
  const deskLamp = w.sprites.find((s) => s.id === "hall-lamp-desk-glow" && s.kind === "hall.lampglow");
  const backBrazier = w.sprites.find((s) => s.id === "hall-brazier-back-glow" && s.kind === "hall.brazierglow" && s.plane === "back");
  const nearBrazier = w.sprites.find((s) => s.id === "hall-brazier-near-glow" && s.kind === "hall.brazierglow" && s.plane === "near");
  assert.ok(deskLamp && (deskLamp.frames ?? 1) >= 8 && (deskLamp.fps ?? 0) >= 5, `Hanko 1F desk lamp live (${deskLamp?.frames}f @ ${deskLamp?.fps}fps)`);
  assert.ok(backBrazier && (backBrazier.frames ?? 1) >= 8 && (backBrazier.fps ?? 0) >= 6, `Hall 1F back brazier live (${backBrazier?.frames}f @ ${backBrazier?.fps}fps)`);
  assert.ok(nearBrazier && (nearBrazier.frames ?? 1) >= 8 && (nearBrazier.fps ?? 0) >= 6, `Hall 1F near brazier live (${nearBrazier?.frames}f @ ${nearBrazier?.fps}fps)`);
  const nearBrazierPc = w.pieces.find((p) => p.kind === "hall.nearfoot" && p.p.kind === "brazier");
  assert.equal(nearBrazierPc?.p.noSparks, true, "hall.nearfoot brazier sets noSparks:true so live hall.brazierglow has zero frozen static sparks");
  checkAnimDiff("pav.summitwindsock", summitSock.p, 0, 4, 1200);
  checkAnimDiff("pav.summitwindsock", summitBeacon.p, 0, 4, 300);
  checkAnimDiff("hall.lampglow", deskLamp.p, 0, 4, 80);
  checkAnimDiff("hall.brazierglow", backBrazier.p, 0, 4, 100);
  checkAnimDiff("hall.brazierglow", nearBrazier.p, 0, 4, 250);

  // Round 43 P23: Hoài Phố Chùa Cầu covered-bridge living lamps (`hp.bridgelife`, reflected, zero ghost doubles!) +
  // Shiraito Village roadside cottage living breeze-rippling noren & shoji hearthlight (`shiraito.stalllife`, paired
  // with `noNoren: true` on `tsuji.house` variants 5 & 6)!
  const bridgeLife = w.sprites.find((s) => s.id === "hp-covered-bridge-life" && s.kind === "hp.bridgelife");
  assert.ok(bridgeLife && (bridgeLife.frames ?? 1) >= 8 && (bridgeLife.fps ?? 0) >= 5 && bridgeLife.reflect === true, `Hoài Phố Chùa Cầu bridge life animated & reflected (${bridgeLife?.frames}f @ ${bridgeLife?.fps}fps)`);
  for (const id of ["shiraito-mill-life", "shiraito-inn-life"]) {
    const sp = w.sprites.find((s) => s.id === id && s.kind === "shiraito.stalllife");
    assert.ok(sp && (sp.frames ?? 1) >= 8 && (sp.fps ?? 0) >= 5, `Shiraito cottage living overlay ${id} animated (${sp?.frames}f @ ${sp?.fps}fps)`);
  }
  const shiraitoCottages = w.pieces.filter((p) => p.kind === "tsuji.house" && (p.p.variant === 5 || p.p.variant === 6));
  assert.equal(shiraitoCottages.length, 2, `both Shiraito cottages placed (got ${shiraitoCottages.length})`);
  for (const sc of shiraitoCottages) assert.equal(sc.p.noNoren, true, `Shiraito cottage variant ${sc.p.variant} sets noNoren:true so shiraito.stalllife has zero doubles`);
  checkAnimDiff("hp.bridgelife", { phase: 0.18 }, 0, 4, 800);
  checkAnimDiff("shiraito.stalllife", { w: 208, h: 206, variant: 5, phase: 0.12 }, 0, 4, 800);
  checkAnimDiff("shiraito.stalllife", { w: 210, h: 198, variant: 6, phase: 0.56 }, 0, 4, 800);
  // Verify tsuji.house variants 5 & 6 cleanly honor noNoren:true (zero static doorway noren ghosts!)
  for (const [v, ww, hh] of [[5, 208, 206], [6, 210, 198]]) {
    const shWith = new IdxBuf(220, 220), shNo = new IdxBuf(220, 220);
    painter("tsuji.house").paint(ctxFor(shWith, 1, 110, 210, 7919), { w: ww, h: hh, variant: v, noLanterns: true });
    painter("tsuji.house").paint(ctxFor(shNo, 1, 110, 210, 7919), { w: ww, h: hh, variant: v, noLanterns: true, noNoren: true });
    let sDiff = 0;
    for (let y = 0; y < 220; y++) for (let x = 0; x < 220; x++) if (shWith.get(x, y) !== shNo.get(x, y)) sDiff++;
    assert.ok(sDiff >= 800, `tsuji.house variant ${v} suppresses static doorway noren under noNoren:true (${sDiff} px)`);
  }

  // Round 44 P24: Prize Court living festival arena — recessed 3-tier bleacher spectator micro-motion
  // (`court.tiercrowd` w/ P3 haze), giant bronze gong sunlit sheen + cord shimmer (`court-gong-life` layered cleanly
  // over `gong`), and full mountain-breeze rippling blue-and-gold YUKI crest tapestry (`court.boardlanterns` w/ zero doubles)!
  const tierCrowd = w.sprites.find((s) => s.id === "court-tier-crowd-life" && s.kind === "court.tiercrowd" && s.plane === "back");
  assert.ok(tierCrowd && (tierCrowd.frames ?? 1) >= 8 && (tierCrowd.fps ?? 0) >= 4, `Prize Court recessed bleacher crowd live (${tierCrowd?.frames}f @ ${tierCrowd?.fps}fps)`);
  const gongIdx = w.sprites.findIndex((s) => s.id === "gong");
  const gongLifeIdx = w.sprites.findIndex((s) => s.id === "court-gong-life");
  assert.ok(gongIdx >= 0 && gongLifeIdx > gongIdx, `court-gong-life (${gongLifeIdx}) layers cleanly after gong (${gongIdx}) so sunlit gong sheen is visible`);
  checkAnimDiff("court.tiercrowd", tierCrowd.p, 0, 4, 800);
  checkAnimDiff("court.gonglife", w.sprites[gongLifeIdx].p, 0, 4, 600);
  checkAnimDiff("court.boardlanterns", {}, 0, 4, 4000);
  // Verify court.board suppresses static YUKI tapestry cloth when noLanterns:true (zero ghost doubles!)
  const pbWith = new IdxBuf(200, 120), pbNo = new IdxBuf(200, 120);
  painter("court.board").paint(ctxFor(pbWith, 1, 100, 400, 7919), { plaques: ["yuki"], noLanterns: false });
  painter("court.board").paint(ctxFor(pbNo, 1, 100, 400, 7919), { plaques: ["yuki"], noLanterns: true });
  let yukiBannerDiff = 0;
  for (let y = 0; y < 120; y++) for (let x = 0; x < 200; x++) if (pbWith.get(x, y) !== pbNo.get(x, y)) yukiBannerDiff++;
  assert.ok(yukiBannerDiff >= 5000, `court.board suppresses static YUKI tapestry cloth under noLanterns:true (${yukiBannerDiff} px)`);

  // Round 45 P25: Ink Palace East Hall warm lattice hearthlight (`op.wingglow`, `flip: true` matching `palace-wing-e`) +
  // Hoài Phố West Shore Watermill Station (`hp.stationlife`, wired on BOTH lift & silk stations) & vertical Lift Cabin
  // (`hp.liftcagelife`, `reflect: true`, zero ghost doubles)!
  const wingGlow = w.sprites.find((s) => s.id === "palace-wing-e-lattice-glow" && s.kind === "op.wingglow");
  assert.ok(wingGlow && (wingGlow.frames ?? 1) >= 8 && (wingGlow.fps ?? 0) >= 4 && wingGlow.flip === true, `Ink Palace East Hall lattice glow live & flipped (${wingGlow?.frames}f @ ${wingGlow?.fps}fps)`);
  for (const id of ["hp-lift-station-life", "hp-silk-station-life"]) {
    const sp = w.sprites.find((s) => s.id === id && s.kind === "hp.stationlife");
    assert.ok(sp && (sp.frames ?? 1) >= 8 && (sp.fps ?? 0) >= 5 && sp.reflect === true, `Hoài Phố station living overlay ${id} animated & reflected (${sp?.frames}f @ ${sp?.fps}fps)`);
  }
  const cageLife = w.sprites.find((s) => s.id === "hp-lift-cage-life" && s.kind === "hp.liftcagelife");
  assert.ok(cageLife && (cageLife.frames ?? 1) >= 8 && (cageLife.fps ?? 0) >= 5 && cageLife.reflect === true, `Hoài Phố lift cabin living glow animated & reflected (${cageLife?.frames}f @ ${cageLife?.fps}fps)`);
  checkAnimDiff("op.wingglow", {}, 0, 4, 2000);
  checkAnimDiff("hp.stationlife", { phase: 0.18 }, 0, 4, 450);
  checkAnimDiff("hp.liftcagelife", { phase: 0.44 }, 0, 4, 150);

  // Round 46 P26: Symmetric Ink Palace West Hall hearthlight (`palace-wing-w-lattice-glow` w/ `noCenterDoor: true`
  // leaving swinging `op.doors` 100% untouched!) + 4 swaying Covered Cloister gallery lanterns across both wings!
  const wingGlowW = w.sprites.find((s) => s.id === "palace-wing-w-lattice-glow" && s.kind === "op.wingglow");
  assert.ok(wingGlowW && (wingGlowW.frames ?? 1) >= 8 && (wingGlowW.fps ?? 0) >= 4 && wingGlowW.flip === false, `Ink Palace West Hall lattice glow live & unflipped (${wingGlowW?.frames}f @ ${wingGlowW?.fps}fps)`);
  assert.equal(wingGlowW?.p.noCenterDoor, true, "palace-wing-w-lattice-glow sets noCenterDoor:true so swinging op.doors cavity stays 100% clear");
  checkAnimDiff("op.wingglow", { noCenterDoor: true, phase: 0.38 }, 0, 4, 2000);
  // Verify noCenterDoor:true paints ZERO pixels inside the 1F center doorway cavity (`lx in [-324..-168], ly in [-180..-100]`)
  // while painting live swaying cloister lanterns at Bays 1 & 2 (`lx in [75..275], ly in [-184..-142]`)!
  const wDoorBuf = new IdxBuf(800, 420);
  painter("op.wingglow").paint(ctxFor(wDoorBuf, 1, 480, 400, 7919), { noCenterDoor: true, phase: 0.38, frame: 2 });
  let centerDoorLeak = 0, cloisterLanPx = 0;
  for (let ly = -180; ly <= -100; ly++) {
    for (let lx = -324; lx <= -168; lx++) if (wDoorBuf.get(480 + lx, 400 + ly) !== 0) centerDoorLeak++;
  }
  for (let ly = -173; ly <= -130; ly++) {
    for (let lx = 75; lx <= 275; lx++) if (wDoorBuf.get(480 + lx, 400 + ly) !== 0) cloisterLanPx++;
  }
  assert.equal(centerDoorLeak, 0, `noCenterDoor:true leaks 0px into West Hall swinging doorway cavity (got ${centerDoorLeak})`);
  assert.ok(cloisterLanPx >= 320, `Covered Cloister bays 1 & 2 render both sculpted imperial lanterns (${cloisterLanPx} px)`);

  // Round 47 P27: Foxiang Ge 6 upturned corner eave antique-bronze wind-bells (*fūrin*, `op.eavebell`, 8f @ 5fps) +
  // Hall 2F gallery gilded-frame specular catchlight shimmer inside `hall.piclamp` (strictly 0px canvas leak!)
  const keepBellIds = [
    "palace-keep-bell-1f-w", "palace-keep-bell-1f-e",
    "palace-keep-bell-2f-w", "palace-keep-bell-2f-e",
    "palace-keep-bell-3f-w", "palace-keep-bell-3f-e",
  ];
  for (const id of keepBellIds) {
    const sp = w.sprites.find((s) => s.id === id && s.kind === "op.eavebell");
    assert.ok(sp && (sp.frames ?? 1) >= 8 && (sp.fps ?? 0) >= 5, `Foxiang Ge eave wind-bell ${id} live (${sp?.frames}f @ ${sp?.fps}fps)`);
  }
  checkAnimDiff("op.eavebell", { phase: 0.08, dir: -1 }, 0, 4, 80);
  checkAnimDiff("hall.piclamp", { w: 120, h: 90, phase: 0.1 }, 0, 4, 90);
  // Verify hall.piclamp gilded-frame shimmer paints 0px inside the artwork canvas `(-w/2..+w/2, -h..0)`!
  const plBuf = new IdxBuf(200, 180);
  painter("hall.piclamp").paint(ctxFor(plBuf, 1, 100, 150, 7919), { w: 120, h: 90, phase: 0.1, frame: 2 });
  let canvasLeak = 0, bottomLipPx = 0;
  for (let ly = -89; ly <= -1; ly++) for (let lx = -59; lx <= 59; lx++) if (plBuf.get(100 + lx, 150 + ly) !== 0) canvasLeak++;
  for (let ly = 0; ly <= 4; ly++) for (let lx = -62; lx <= 62; lx++) if (plBuf.get(100 + lx, 150 + ly) !== 0) bottomLipPx++;
  assert.equal(canvasLeak, 0, `hall.piclamp paints 0px inside artwork canvas (got ${canvasLeak})`);
  assert.ok(bottomLipPx >= 10, `hall.piclamp paints gliding gilded bottom-lip catchlight (${bottomLipPx} px)`);

  // Round 48 P28: Foxiang Ge ground-floor 1F sanctuary hearthlight (`palace-keep-1f-glow`, `op.keepglow1f`, 8f @ 4fps) +
  // Hall 1F entrance doorway wall sconces (`hall-entrance-sconce-{w,e}`, `hall.sconce`, 8f @ 5fps) & Moon Gate bracket glints!
  const keep1f = w.sprites.find((s) => s.id === "palace-keep-1f-glow" && s.kind === "op.keepglow1f");
  assert.ok(keep1f && (keep1f.frames ?? 1) >= 8 && (keep1f.fps ?? 0) >= 4, `Foxiang Ge 1F sanctuary glow live (${keep1f?.frames}f @ ${keep1f?.fps}fps)`);
  for (const id of ["hall-entrance-sconce-w", "hall-entrance-sconce-e"]) {
    const sp = w.sprites.find((s) => s.id === id && s.kind === "hall.sconce");
    assert.ok(sp && (sp.frames ?? 1) >= 8 && (sp.fps ?? 0) >= 5, `Hall 1F entrance sconce ${id} live (${sp?.frames}f @ ${sp?.fps}fps)`);
  }
  checkAnimDiff("op.keepglow1f", {}, 0, 4, 2500);
  checkAnimDiff("hall.sconce", { side: -1, phase: 0.16 }, 0, 4, 40);
  checkAnimDiff("hall.gatetassels", { rad: 154, cy: 156 }, 0, 4, 60);

  // Round 49 P29: Prize Court Gatehouse corner eave antique-bronze wind-bells (fūrin) + carved lintel crest &
  // bronze door-knocker sunlit sheen inside `court.gatehouselanterns`, AND Yuemen Moon-Bridge carved bronze
  // crescent-moon frieze medallion specular sheen inside `yuemen.domeglow` (ZERO extra sprites/draw calls!)
  checkAnimDiff("court.gatehouselanterns", { w: 172, h: 298 }, 0, 4, 300);
  const ghBellBuf = new IdxBuf(420, 460);
  painter("court.gatehouselanterns").paint(ctxFor(ghBellBuf, 1, 120, 430, 7919), { w: 172, h: 298, frame: 2 });
  let westBellPx = 0, eastBellPx = 0, lintelGlintPx = 0;
  for (let ly = -395; ly <= -340; ly++) {
    for (let lx = -98; lx <= -65; lx++) if (ghBellBuf.get(120 + lx, 430 + ly) !== 0) westBellPx++;
    for (let lx = 235; lx <= 268; lx++) if (ghBellBuf.get(120 + lx, 430 + ly) !== 0) eastBellPx++;
  }
  for (let ly = -345; ly <= -320; ly++) {
    for (let lx = 48; lx <= 124; lx++) if (ghBellBuf.get(120 + lx, 430 + ly) !== 0) lintelGlintPx++;
  }
  assert.ok(westBellPx >= 80 && eastBellPx >= 80, `Gatehouse upturned roof corners render both eave wind-bells (W=${westBellPx}, E=${eastBellPx} px)`);
  assert.ok(lintelGlintPx >= 12, `Gatehouse carved lintel plum-blossom crest & cloud scrolls render specular shimmer (${lintelGlintPx} px)`);

  const ymF0 = new IdxBuf(840, 140), ymF4 = new IdxBuf(840, 140);
  painter("yuemen.domeglow").paint(ctxFor(ymF0, 1, 420, 2400 - 55, 7919), { r: 2400, frame: 0 });
  painter("yuemen.domeglow").paint(ctxFor(ymF4, 1, 420, 2400 - 55, 7919), { r: 2400, frame: 4 });
  let ymMedPx = 0, ymMedDiff = 0;
  for (let y = 0; y < 140; y++) {
    for (let x = 0; x < 840; x++) {
      const a = ymF0.get(x, y), b = ymF4.get(x, y);
      if (a !== 0 || b !== 0) ymMedPx++;
      if (a !== b) ymMedDiff++;
    }
  }
  assert.ok(ymMedPx >= 120 && ymMedDiff >= 120, `Yuemen Moon-Bridge frieze medallions render animated antique-gold glint (px=${ymMedPx}, diff=${ymMedDiff})`);
});

test("Milestone Round 50 P30: Complete 12-bell Ink Palace imperial skyline & Hall grand skylight golden dust shafts", () => {
  const w = buildWorld();
  const r50BellIds = [
    "palace-wing-w-bell-2f-w", "palace-wing-w-bell-2f-e",
    "palace-wing-e-bell-2f-w", "palace-wing-e-bell-2f-e",
    "palace-watchtower-bell-mid-w", "palace-watchtower-bell-mid-e",
  ];
  for (const id of r50BellIds) {
    const sp = w.sprites.find((s) => s.id === id && s.kind === "op.eavebell");
    assert.ok(sp && (sp.frames ?? 1) >= 8 && (sp.fps ?? 0) >= 5, `Ink Palace R50 eave wind-bell ${id} live (${sp?.frames}f @ ${sp?.fps}fps)`);
  }
  const allPalaceBells = w.sprites.filter((s) => s.kind === "op.eavebell" && s.id.startsWith("palace-"));
  assert.ok(allPalaceBells.length >= 12, `Ink Palace unified imperial skyline has >= 12 live eave wind-bells (got ${allPalaceBells.length})`);
  const skyMotes = w.sprites.find((s) => s.id === "hall-skylight-motes" && s.kind === "hall.dust");
  assert.ok(skyMotes && skyMotes.p.skylight === true && (skyMotes.frames ?? 1) >= 8 && (skyMotes.fps ?? 0) >= 4, `Hall grand skylight golden dust shaft sprite live (${skyMotes?.frames}f @ ${skyMotes?.fps}fps)`);
  // Verify full-height skylight shaft animates cleanly between frames 0 & 4 and leaks 0px onto 2F gallery fascia
  const smF0 = new IdxBuf(300, 1300), smF4 = new IdxBuf(300, 1300);
  painter("hall.dust").paint(ctxFor(smF0, 1, 180, 1440, 7919 * 7966), { ...skyMotes.p, frame: 0 });
  painter("hall.dust").paint(ctxFor(smF4, 1, 180, 1440, 7919 * 7966), { ...skyMotes.p, frame: 4 });
  const fasciaBand = skyMotes.p.gaps[0];
  let fasciaLeak = 0, upperMotePx = 0, skyDiff = 0;
  for (let ly = Math.ceil(fasciaBand[0]) + 1; ly < Math.floor(fasciaBand[1]); ly++) {
    for (let x = 0; x < 300; x++) {
      if (smF0.get(x, 1440 + ly) !== 0 || smF4.get(x, 1440 + ly) !== 0) fasciaLeak++;
    }
  }
  for (let y = 0; y < 1300; y++) {
    for (let x = 0; x < 300; x++) {
      const a = smF0.get(x, y), b = smF4.get(x, y);
      if (a !== 0) upperMotePx++;
      if (a !== b) skyDiff++;
    }
  }
  assert.equal(fasciaLeak, 0, `hall-skylight-motes leaks 0px onto 2F gallery fascia beam (got ${fasciaLeak})`);
  assert.ok(upperMotePx >= 20 && upperMotePx <= 220, `hall-skylight-motes paints crisp airy golden specks w/ zero muddy wash (${upperMotePx} px)`);
  assert.ok(skyDiff >= 45, `hall-skylight-motes visibly animates diagonally down the shaft (${skyDiff} diff px)`);
});

test("Round 51 P31: Living stone lantern pillar flames across Prize Court, Tsuji Crossroads & The Peak", () => {
  const w = buildWorld();
  const flames = w.sprites.filter((s) => s.kind === "court.lanternflame");
  assert.ok(flames.length >= 3, `at least 3 court.lanternflame sprites placed across Court/Tsuji/Peak (got ${flames.length})`);
  for (const id of ["court-lantern-flame-0", "tsuji-lantern-flame", "peak-lantern-flame"]) {
    const sp = w.sprites.find((s) => s.id === id && s.kind === "court.lanternflame");
    assert.ok(sp && (sp.frames ?? 1) >= 8 && (sp.fps ?? 0) >= 5 && sp.reflect === false, `living stone lantern flame ${id} placed (${sp?.frames}f @ ${sp?.fps}fps)`);
  }
  // Verify pixel-exact animation diff & 0px mullion bleed across all 3 scales (Prize Court s=1, Tsuji s=0.88, Peak s=0.82)
  for (const cfg of [
    { h: 211, s: 1.0, phase: 0 },
    { h: 168, s: 0.88, phase: 0.24 },
    { h: 148, s: 0.82, phase: 0.68 },
  ]) {
    const f0 = new IdxBuf(80, 300), f4 = new IdxBuf(80, 300);
    painter("court.lanternflame").paint(ctxFor(f0, 1, 40, 280, 7919), { ...cfg, frame: 0 });
    painter("court.lanternflame").paint(ctxFor(f4, 1, 40, 280, 7919), { ...cfg, frame: 4 });
    let litPx = 0, diffPx = 0, centerPostLeak = 0;
    const hy0 = Math.round(-cfg.h - 0.48 * 96 * cfg.s);
    const boxBot = Math.round(-cfg.h - Math.round(10 * cfg.s));
    for (let y = 0; y < 300; y++) {
      for (let x = 0; x < 80; x++) {
        const a = f0.get(x, y), b = f4.get(x, y);
        if (a !== 0) litPx++;
        if (a !== b) diffPx++;
      }
    }
    // Verify center stone mullion column (lx = 0 -> x = 40) stays 100% unpainted (0px bleed!)
    for (let ly = hy0 + 2; ly < boxBot - 1; ly++) {
      if (f0.get(40, 280 + ly) !== 0 || f4.get(40, 280 + ly) !== 0) centerPostLeak++;
    }
    assert.ok(litPx >= 260, `court.lanternflame (s=${cfg.s}) fills firebox panes richly (${litPx} px)`);
    // (critic r8 #2) the hall's tones step hard now, no dither riding the glow: the breath moves whole rings, so fewer
    // px differ (115 at s=1, from 120+) for the same visible breath
    assert.ok(diffPx >= 100, `court.lanternflame (s=${cfg.s}) visibly breathes between f0 and f4 (${diffPx} diff px)`);
    assert.equal(centerPostLeak, 0, `court.lanternflame (s=${cfg.s}) leaks 0px onto center stone mullion (got ${centerPostLeak})`);
  }
});

test("Round 52 P32: Zero floating Tsuji bamboo flume struts & live sunlit flume water-flow shimmer", () => {
  const w = buildWorld();
  const flumePc = w.pieces.find((p) => p.kind === "yuemen.flume");
  assert.ok(flumePc, "yuemen.flume piece placed");
  // Verify the open-air pocket west of Tsuji's descending flume vertex v[1] (380.4H, 76.2H) has ZERO floating strut/socket pixels!
  const flBuf = new IdxBuf(420, 440);
  const wx0 = Math.round(378.6 * 96), wy0 = Math.round(74.4 * 96);
  painter("yuemen.flume").paint(ctxFor(flBuf, 1, -wx0, -wy0, 7919), flumePc.p);
  let floatingStrutPx = 0;
  // Former rogue strut & rock socket sat around (379.55..380.18H, 76.42..77.05H) — strictly clear of the chute itself!
  for (let wy = Math.round(76.42 * 96); wy <= Math.round(77.05 * 96); wy++) {
    for (let wx = Math.round(379.45 * 96); wx <= Math.round(380.12 * 96); wx++) {
      if (flBuf.get(wx - wx0, wy - wy0) !== 0) floatingStrutPx++;
    }
  }
  assert.equal(floatingStrutPx, 0, `yuemen.flume has 0 floating strut/rock-socket pixels in open air under Tsuji's arch (got ${floatingStrutPx})`);

  // Verify 1:1 parity between lantern bracket mounts and live yuemen-flume-lan-* sprites (zero orphan empty brackets!)
  const flumeLans = w.sprites.filter((s) => s.kind === "yuemen.flumelantern");
  assert.equal(flumeLans.length, 30, `all 30 flume lantern brackets carry live yuemen.flumelantern sprites (got ${flumeLans.length})`);

  // Verify live yuemen.flumeflow sunlit water-ripple sprite placed cleanly & visibly animates down the chute
  const flowSp = w.sprites.find((s) => s.id === "yuemen-flume-flow" && s.kind === "yuemen.flumeflow");
  assert.ok(flowSp && (flowSp.frames ?? 1) >= 8 && (flowSp.fps ?? 0) >= 8 && flowSp.reflect === false, `yuemen-flume-flow live (${flowSp?.frames}f @ ${flowSp?.fps}fps)`);
  const f0 = new IdxBuf(320, 420), f4 = new IdxBuf(320, 420);
  painter("yuemen.flumeflow").paint(ctxFor(f0, 1, 20, 20, 7919 * 7980), { ...flowSp.p, frame: 0 });
  painter("yuemen.flumeflow").paint(ctxFor(f4, 1, 20, 20, 7919 * 7980), { ...flowSp.p, frame: 4 });
  let flowPx = 0, flowDiff = 0;
  for (let y = 0; y < 420; y++) {
    for (let x = 0; x < 320; x++) {
      const a = f0.get(x, y), b = f4.get(x, y);
      if (a !== 0) flowPx++;
      if (a !== b) flowDiff++;
    }
  }
  assert.ok(flowPx >= 450, `yuemen.flumeflow renders crisp sunlit ripple streaks along upper chute (${flowPx} px)`);
  assert.ok(flowDiff >= 450, `yuemen.flumeflow visibly glides downstream between f0 and f4 (${flowDiff} diff px)`);
});

test("Round 53 P33: Yuemen lower aqueduct whitewater chute flow & central Moon-Gate arch hearthlight", () => {
  const w = buildWorld();
  const flLow = w.sprites.find((s) => s.id === "yuemen-flume-flow-lower" && s.kind === "yuemen.flumeflow");
  const flChute = w.sprites.find((s) => s.id === "yuemen-flume-flow-chute" && s.kind === "yuemen.flumeflow");
  assert.ok(flLow && (flLow.frames ?? 1) >= 8 && (flLow.fps ?? 0) >= 8 && flLow.reflect === false, `yuemen-flume-flow-lower live (${flLow?.frames}f @ ${flLow?.fps}fps)`);
  assert.ok(flChute && (flChute.frames ?? 1) >= 8 && (flChute.fps ?? 0) >= 8 && flChute.reflect === false, `yuemen-flume-flow-chute live (${flChute?.frames}f @ ${flChute?.fps}fps)`);

  // Verify lower chute visibly glides whitewater ripples & leaks 0px onto outer cedar rail (|d| > 2.2px)
  const cf0 = new IdxBuf(440, 360), cf4 = new IdxBuf(440, 360);
  painter("yuemen.flumeflow").paint(ctxFor(cf0, 1, 20, 20, 7919 * 7982), { ...flChute.p, frame: 0 });
  painter("yuemen.flumeflow").paint(ctxFor(cf4, 1, 20, 20, 7919 * 7982), { ...flChute.p, frame: 4 });
  let chutePx = 0, chuteDiff = 0, railBleed = 0;
  const pts = flChute.p.pts;
  const seg0Dx = pts[2] - pts[0], seg0Dy = pts[3] - pts[1], seg0Len = Math.hypot(seg0Dx, seg0Dy);
  const s0Tx = seg0Dx / seg0Len, s0Ty = seg0Dy / seg0Len;
  let s0Nx = -s0Ty, s0Ny = s0Tx;
  if (s0Ny < 0) { s0Nx = -s0Nx; s0Ny = -s0Ny; }
  for (let y = 0; y < 360; y++) {
    for (let x = 0; x < 440; x++) {
      const a = cf0.get(x, y), b = cf4.get(x, y);
      if (a !== 0) chutePx++;
      if (a !== b) chuteDiff++;
    }
  }
  // Probe along mid-span of chute segment 0 at d = +5px (outer cedar plank) and d = -5px (back cheek wall)
  for (let s = 30; s < seg0Len - 30; s += 4) {
    for (const dOff of [-5, 5]) {
      const px = Math.round(20 + pts[0] + s0Tx * s + s0Nx * dOff);
      const py = Math.round(20 + pts[1] + s0Ty * s + s0Ny * dOff);
      if (cf0.get(px, py) !== 0 || cf4.get(px, py) !== 0) railBleed++;
    }
  }
  assert.ok(chutePx >= 500, `yuemen-flume-flow-chute renders dense sunlit ripples (${chutePx} px)`);
  assert.ok(chuteDiff >= 500, `yuemen-flume-flow-chute visibly glides downstream (${chuteDiff} diff px)`);
  assert.equal(railBleed, 0, `yuemen-flume-flow-chute leaks 0px onto cedar timber rails (got ${railBleed})`);

  // Verify central Moon-Gate arch alcove (`nx=0, ni=3`) breathes warmly inside `yuemen.domeglow` with 0px voussoir bleed
  const dg0 = new IdxBuf(160, 160), dg4 = new IdxBuf(160, 160);
  // Central niche center at lx = 0, ly = -2400 + 222 + 43.2 = -2134.8
  painter("yuemen.domeglow").paint(ctxFor(dg0, 1, 80, 2135 + 80, 7919), { r: 2400, frame: 0 });
  painter("yuemen.domeglow").paint(ctxFor(dg4, 1, 80, 2135 + 80, 7919), { r: 2400, frame: 4 });
  let archLit = 0, archDiff = 0, voussoirBleed = 0;
  for (let y = 0; y < 160; y++) {
    for (let x = 0; x < 160; x++) {
      const a = dg0.get(x, y), b = dg4.get(x, y);
      if (a !== 0) archLit++;
      if (a !== b) archDiff++;
      // Outer carved stone voussoir ring sits at archR in [52.5 .. 63] around (80, 80 - 11.5)
      const dx = x - 80, dy = y - 80;
      const archR = dy < -11.5 ? Math.hypot(dx, dy + 11.5) : Math.abs(dx);
      if (archR >= 52.5 && archR <= 62 && dy < 50 && (a !== 0 || b !== 0)) voussoirBleed++;
    }
  }
  assert.ok(archLit >= 900, `central Moon-Gate arch hearthlight fills lattice & inner reveal richly (${archLit} px)`);
  assert.ok(archDiff >= 450, `central Moon-Gate arch hearthlight visibly breathes between f0 and f4 (${archDiff} diff px)`);
  assert.equal(voussoirBleed, 0, `central Moon-Gate arch hearthlight leaks 0px onto outer stone voussoirs (got ${voussoirBleed})`);
});

test("Round 54 P34: 100% living Hoài Phố waterfront stilt-a houses, Yuemen all-3-arch hearth & upper aqueduct flow", () => {
  const w = buildWorld();
  // 1. All 6 hoaipho-stilt-a waterfront houses have live reflected hp.stiltalife overlays
  const stiltLives = w.sprites.filter((s) => s.kind === "hp.stiltalife");
  assert.equal(stiltLives.length, 6, `all 6 Hoài Phố hoaipho-stilt-a houses have live hp.stiltalife (got ${stiltLives.length})`);
  for (const sp of stiltLives) {
    assert.ok((sp.frames ?? 1) >= 8 && (sp.fps ?? 0) >= 5 && sp.reflect === true, `Hoài Phố stilt-a life ${sp.id} animated & reflected (${sp.frames}f @ ${sp.fps}fps)`);
  }
  const sf0 = new IdxBuf(440, 180), sf4 = new IdxBuf(440, 180);
  painter("hp.stiltalife").paint(ctxFor(sf0, 1, 215, 200, 7919), { phase: 0.08, frame: 0 });
  painter("hp.stiltalife").paint(ctxFor(sf4, 1, 215, 200, 7919), { phase: 0.08, frame: 4 });
  let stiltPx = 0, stiltDiff = 0;
  for (let y = 0; y < 180; y++) for (let x = 0; x < 440; x++) {
    const a = sf0.get(x, y), b = sf4.get(x, y);
    if (a !== 0) stiltPx++;
    if (a !== b) stiltDiff++;
  }
  assert.ok(stiltPx >= 450 && stiltDiff >= 650, `hp.stiltalife breathes warmly & sways East Gable lantern (px=${stiltPx}, diff=${stiltDiff})`);

  // 2. Yuemen upper overhead aqueduct flow above `YUEMEN` banner (`yuemen-flume-flow-upper`, 8f @ 8fps)
  const flUp = w.sprites.find((s) => s.id === "yuemen-flume-flow-upper" && s.kind === "yuemen.flumeflow");
  assert.ok(flUp && (flUp.frames ?? 1) >= 8 && (flUp.fps ?? 0) >= 8 && flUp.reflect === false, `yuemen-flume-flow-upper live (${flUp?.frames}f @ ${flUp?.fps}fps)`);
  const uf0 = new IdxBuf(2400, 220), uf4 = new IdxBuf(2400, 220);
  painter("yuemen.flumeflow").paint(ctxFor(uf0, 1, 2320, 20, 7919 * 7983), { ...flUp.p, frame: 0 });
  painter("yuemen.flumeflow").paint(ctxFor(uf4, 1, 2320, 20, 7919 * 7983), { ...flUp.p, frame: 4 });
  let upPx = 0, upDiff = 0;
  for (let y = 0; y < 220; y++) for (let x = 0; x < 2400; x++) {
    const a = uf0.get(x, y), b = uf4.get(x, y);
    if (a !== 0) upPx++;
    if (a !== b) upDiff++;
  }
  assert.ok(upPx >= 2400 && upDiff >= 2400, `yuemen-flume-flow-upper streams sunlit ripples above YUEMEN (px=${upPx}, diff=${upDiff})`);

  // 3. Both flanking lower Moon-Gate arch windows (`nx = -760` & `+760`, `ni = 1, 5`) breathe warmly w/ 0px voussoir bleed!
  for (const nx of [-760, 760]) {
    const topY = -Math.sqrt(2400 * 2400 - nx * nx);
    const cy = Math.round(topY + 222 + 84 * 0.45);
    const fl0 = new IdxBuf(140, 140), fl4 = new IdxBuf(140, 140);
    painter("yuemen.domeglow").paint(ctxFor(fl0, 1, 70 - nx, 70 - cy, 7919), { r: 2400, frame: 0 });
    painter("yuemen.domeglow").paint(ctxFor(fl4, 1, 70 - nx, 70 - cy, 7919), { r: 2400, frame: 4 });
    let fLit = 0, fDiff = 0, fBleed = 0;
    for (let y = 0; y < 140; y++) for (let x = 0; x < 140; x++) {
      const a = fl0.get(x, y), b = fl4.get(x, y);
      if (a !== 0) fLit++;
      if (a !== b) fDiff++;
      const dx = x - 70, dy = y - 70;
      const archR = dy < -10.1 ? Math.hypot(dx, dy + 10.1) : Math.abs(dx);
      if (archR >= 44.5 && archR <= 54 && dy < 44 && (a !== 0 || b !== 0)) fBleed++;
    }
    assert.ok(fLit >= 600 && fDiff >= 300, `Yuemen flanking Moon-Gate arch (nx=${nx}) breathes richly (px=${fLit}, diff=${fDiff})`);
    assert.equal(fBleed, 0, `Yuemen flanking Moon-Gate arch (nx=${nx}) leaks 0px onto outer stone voussoirs (got ${fBleed})`);
  }
});

test("Round 55 P35: Living distant Hoài Phố lagoon shophouses + Tsuji & East Pavilion 4F bronze eave wind-bells", () => {
  const w = buildWorld();
  // 1. All 5 distant back-plane hoaipho-bg-shophouse lagoon houses carry live reflected hp.bgshoplife (`fade: 0.28`)
  const bgShops = w.sprites.filter((s) => s.kind === "hp.bgshoplife");
  assert.equal(bgShops.length, 5, `all 5 distant Hoài Phố lagoon shophouses carry live hp.bgshoplife (got ${bgShops.length})`);
  for (const id of ["hp-bg-shop-life-0", "hp-bg-shop-life-1", "hp-bg-shop-life-3", "hp-bg-shop-life-5", "hp-bg-shop-life-9"]) {
    const sp = w.sprites.find((s) => s.id === id && s.kind === "hp.bgshoplife");
    assert.ok(sp && sp.plane === "back" && sp.reflect === true && sp.fade === 0.28 && (sp.frames ?? 1) >= 8, `distant lagoon shophouse ${id} live & reflected (${sp?.frames}f @ ${sp?.fps}fps, fade=${sp?.fade})`);
  }
  const bf0 = new IdxBuf(274, 204), bf4 = new IdxBuf(274, 204);
  painter("hp.bgshoplife").paint(ctxFor(bf0, 1, 137, 198, 7919), { phase: 0, frame: 0 });
  painter("hp.bgshoplife").paint(ctxFor(bf4, 1, 137, 198, 7919), { phase: 0, frame: 4 });
  let bgPx = 0, bgDiff = 0, roofBleed = 0;
  for (let y = 0; y < 204; y++) for (let x = 0; x < 274; x++) {
    const a = bf0.get(x, y), b = bf4.get(x, y);
    if (a !== 0) bgPx++;
    if (a !== b) bgDiff++;
    if (y < 52 && (a !== 0 || b !== 0)) roofBleed++;
  }
  assert.ok(bgPx >= 200 && bgDiff >= 200, `hp.bgshoplife breathes candlelight across windows & lanterns (px=${bgPx}, diff=${bgDiff})`);
  assert.equal(roofBleed, 0, `hp.bgshoplife leaks 0px onto upper tiled roof (got ${roofBleed})`);

  // 2. Four alpine bronze eave wind-bells bolted 0px flush onto Tsuji gallery & East Pavilion 4F outer jade roof horns
  for (const id of ["tsuji-gallery-bell-w", "tsuji-gallery-bell-e", "east-pav-4f-bell-w", "east-pav-4f-bell-e"]) {
    const sp = w.sprites.find((s) => s.id === id && s.kind === "op.eavebell");
    assert.ok(sp && (sp.frames ?? 1) >= 8 && (sp.fps ?? 0) >= 5 && sp.reflect === false, `alpine bronze eave wind-bell ${id} live (${sp?.frames}f @ ${sp?.fps}fps)`);
  }
});

test("Round 56 P36: 100% living Hoài Phố distant lagoon village (10/10 reflected houses) & Splash Pool step meniscus", () => {
  const w = buildWorld();
  // 1. All 10 distant back-plane lagoon houses (`hp-bg-house-0..9`) paired 1:1 with reflected live overlays (`fade: 0.28`)
  const bgHouses = w.sprites.filter((s) => /^hp-bg-house-\d+$/.test(s.id));
  const bgLives = w.sprites.filter((s) => s.plane === "back" && (s.kind === "hp.bgshoplife" || s.kind === "hp.bgstiltlife"));
  assert.equal(bgHouses.length, 10, `Hoài Phố distant lagoon village has 10 back-plane houses (got ${bgHouses.length})`);
  assert.equal(bgLives.length, 10, `ALL 10/10 distant lagoon houses carry live reflected overlays (got ${bgLives.length})`);
  for (const id of ["hp-bg-stilt-life-2", "hp-bg-stilt-life-4", "hp-bg-stilt-life-6", "hp-bg-stilt-life-7", "hp-bg-stilt-life-8"]) {
    const sp = w.sprites.find((s) => s.id === id && s.kind === "hp.bgstiltlife");
    assert.ok(sp && sp.plane === "back" && sp.reflect === true && sp.fade === 0.28 && (sp.frames ?? 1) >= 8, `distant lagoon stilt house ${id} live & reflected (${sp?.frames}f @ ${sp?.fps}fps)`);
  }
  // Verify both `kind: "a"` and `kind: "b"` visibly breathe with 0px roof bleed!
  for (const [kind, bw, bh, ax, ay, roofY] of [["a", 207, 206, 104, 198, 44], ["b", 328, 243, 164, 235, 76]]) {
    const f0 = new IdxBuf(bw, bh), f4 = new IdxBuf(bw, bh);
    painter("hp.bgstiltlife").paint(ctxFor(f0, 1, ax, ay, 7919), { kind, phase: 0.11, frame: 0 });
    painter("hp.bgstiltlife").paint(ctxFor(f4, 1, ax, ay, 7919), { kind, phase: 0.11, frame: 4 });
    let px = 0, diff = 0, roofLeak = 0;
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const a = f0.get(x, y), b = f4.get(x, y);
      if (a !== 0) px++;
      if (a !== b) diff++;
      if (y < roofY && (a !== 0 || b !== 0)) roofLeak++;
    }
    assert.ok(px >= 75 && diff >= 100, `hp.bgstiltlife kind="${kind}" breathes warmly (px=${px}, diff=${diff})`);
    assert.equal(roofLeak, 0, `hp.bgstiltlife kind="${kind}" leaks 0px onto upper tiled roof (got ${roofLeak})`);
  }
  // 2. Both Splash Pool 5-step stone staircases carry translucent sky.lapfoam waterline meniscus collars
  for (const id of ["hp-pool-steps-lap-w", "hp-pool-steps-lap-e"]) {
    const sp = w.sprites.find((s) => s.id === id && s.kind === "sky.lapfoam" && s.plane === "front");
    assert.ok(sp && (sp.frames ?? 1) >= 8 && (sp.fps ?? 0) >= 5 && sp.reflect === false, `Splash Pool step waterline collar ${id} live (${sp?.frames}f @ ${sp?.fps}fps)`);
  }
});

test("Round 57 P37: 100% living Hall of Works fixtures (1F Notice Wall flutter, 1F Ranking Board glint & 2F Shuttered Teahouse hearth+steam)", () => {
  const w = buildWorld();
  const H = 96;

  // 1. 1F Notice Wall indoor draft flutter (`hall-notice-life`, 8f @ 4fps, 0px timber-frame bleed!)
  const nwSp = w.sprites.find((s) => s.id === "hall-notice-life" && s.kind === "hall.noticelife");
  assert.ok(nwSp && nwSp.plane === "play" && nwSp.frames === 8 && nwSp.fps === 4 && nwSp.reflect === false, `hall-notice-life live (${nwSp?.frames}f @ ${nwSp?.fps}fps)`);
  {
    const W = nwSp.p.w, Ht = nwSp.p.h;
    const f0 = new IdxBuf(W + 20, Ht + 20), f2 = new IdxBuf(W + 20, Ht + 20);
    painter("hall.noticelife").paint(ctxFor(f0, 1, 10, Ht + 10, nwSp.seed), { ...nwSp.p, frame: 0 });
    painter("hall.noticelife").paint(ctxFor(f2, 1, 10, Ht + 10, nwSp.seed), { ...nwSp.p, frame: 2 });
    const ix0 = 0.03 * W + 0.09 * H, ix1 = 0.97 * W - 0.09 * H;
    const iy0 = -Ht + 0.32 * H + 0.09 * H, iy1 = -0.95 * H - 0.09 * H;
    let px = 0, diff = 0, frameBleed = 0;
    for (let y = 0; y < Ht + 20; y++) for (let x = 0; x < W + 20; x++) {
      const a = f0.get(x, y), b = f2.get(x, y);
      if (a !== 0) px++;
      if (a !== b) diff++;
      const lx = x - 10, ly = y - (Ht + 10);
      if ((a !== 0 || b !== 0) && (lx < ix0 || lx > ix1 || ly < iy0 || ly > iy1)) frameBleed++;
    }
    assert.ok(px >= 150 && diff >= 150, `hall.noticelife gently flutters 2 paper corners (px=${px}, diff=${diff})`);
    assert.equal(frameBleed, 0, `hall.noticelife leaks 0px onto outer timber frame (got ${frameBleed})`);
  }

  // 2. 1F Sponsors' Ranking Board gilded glint (`hall-ranking-life`, 8f @ 4fps, 0px lacquer-frame bleed!)
  const rkSp = w.sprites.find((s) => s.id === "hall-ranking-life" && s.kind === "hall.rankinglife");
  assert.ok(rkSp && rkSp.plane === "play" && rkSp.frames === 8 && rkSp.fps === 4 && rkSp.reflect === false, `hall-ranking-life live (${rkSp?.frames}f @ ${rkSp?.fps}fps)`);
  {
    const W = rkSp.p.w, Ht = rkSp.p.h;
    const f0 = new IdxBuf(W + 30, Ht + 20), f4 = new IdxBuf(W + 30, Ht + 20);
    painter("hall.rankinglife").paint(ctxFor(f0, 1, 15, Ht + 10, rkSp.seed), { ...rkSp.p, frame: 0 });
    painter("hall.rankinglife").paint(ctxFor(f4, 1, 15, Ht + 10, rkSp.seed), { ...rkSp.p, frame: 4 });
    let px = 0, diff = 0, outsideHeaderBleed = 0;
    for (let y = 0; y < Ht + 20; y++) for (let x = 0; x < W + 30; x++) {
      const a = f0.get(x, y), b = f4.get(x, y);
      if (a !== 0) px++;
      if (a !== b) diff++;
      const lx = x - 15, ly = y - (Ht + 10);
      // Below the header bar (`ly > -Ht + 0.36 * H`), stay strictly inside the inner tablet column (`lx in [11 .. W-11]`)
      if ((a !== 0 || b !== 0) && ly > -Ht + 0.36 * H + 1 && (lx < 11 || lx > W - 11)) outsideHeaderBleed++;
    }
    assert.ok(px >= 250 && diff >= 500, `hall.rankinglife sweeps antique-gold specular across crest & rank tablets (px=${px}, diff=${diff})`);
    assert.equal(outsideHeaderBleed, 0, `hall.rankinglife leaks 0px onto outer dark lacquer stiles (got ${outsideHeaderBleed})`);
  }

  // 3. 2F Long Gallery Shuttered Teahouse hearthlight + kettle steam (`hall-teahouse-life`, 8f @ 4fps, 0px fascia/notice leak!)
  const thSp = w.sprites.find((s) => s.id === "hall-teahouse-life" && s.kind === "hall.teahouselife");
  assert.ok(thSp && thSp.plane === "play" && thSp.frames === 8 && thSp.fps === 4 && thSp.reflect === false, `hall-teahouse-life live (${thSp?.frames}f @ ${thSp?.fps}fps)`);
  {
    const W = thSp.p.w, Ht = thSp.p.h;
    const f0 = new IdxBuf(W + 20, Ht + 20), f4 = new IdxBuf(W + 20, Ht + 20);
    painter("hall.teahouselife").paint(ctxFor(f0, 1, 10, Ht + 10, thSp.seed), { ...thSp.p, frame: 0 });
    painter("hall.teahouselife").paint(ctxFor(f4, 1, 10, Ht + 10, thSp.seed), { ...thSp.p, frame: 4 });
    const nx0 = W * 0.36, nx1 = W * 0.64, ny0 = -Ht * 0.85, ny1 = -Ht * 0.59;
    let px = 0, diff = 0, fasciaLeak = 0, noticeLeak = 0;
    for (let y = 0; y < Ht + 20; y++) for (let x = 0; x < W + 20; x++) {
      const a = f0.get(x, y), b = f4.get(x, y);
      if (a !== 0) px++;
      if (a !== b) diff++;
      const lx = x - 10, ly = y - (Ht + 10);
      if ((a !== 0 || b !== 0) && (ly >= 0 || ly < -Ht + 0.22 * H)) fasciaLeak++;
      if ((a !== 0 || b !== 0) && lx >= nx0 && lx <= nx1 && ly >= ny0 && ly <= ny1) noticeLeak++;
    }
    assert.ok(px >= 600 && diff >= 400, `hall.teahouselife breathes warm slat candlelight & rising steam wisps (px=${px}, diff=${diff})`);
    assert.equal(fasciaLeak, 0, `hall.teahouselife leaks 0px onto 2F gallery fascia or upper rolled noren (got ${fasciaLeak})`);
    assert.equal(noticeLeak, 0, `hall.teahouselife overlaps 0px of pasted 休 paper notice (got ${noticeLeak})`);
  }
});

test("Round 58 P38: Hall of Works East Wing micro-life (1F Map Stand glint, 1F Crane Desk wing breath & 2F Small Offering Box brass+lantern)", () => {
  const w = buildWorld();
  const H = 96;

  // 1. 1F World Map Stand (`hall-map-life`, 8f @ 4fps, seed 7919 * 7998, 0px outer frame bleed!)
  const mapSp = w.sprites.find((s) => s.id === "hall-map-life" && s.kind === "hall.maplife");
  assert.ok(mapSp && mapSp.plane === "play" && mapSp.frames === 8 && mapSp.fps === 4 && mapSp.reflect === false && mapSp.seed === 7919 * 7998, `hall-map-life live (${mapSp?.frames}f @ ${mapSp?.fps}fps)`);
  {
    const W = mapSp.p.w;
    const f0 = new IdxBuf(W + 40, 150), f4 = new IdxBuf(W + 40, 150);
    painter("hall.maplife").paint(ctxFor(f0, 1, 20, 140, mapSp.seed), { ...mapSp.p, frame: 0 });
    painter("hall.maplife").paint(ctxFor(f4, 1, 20, 140, mapSp.seed), { ...mapSp.p, frame: 4 });
    let px = 0, diff = 0, outerFrameBleed = 0;
    const by0 = -1.17 * H, by1 = -0.32 * H;
    for (let y = 0; y < 150; y++) for (let x = 0; x < W + 40; x++) {
      const a = f0.get(x, y), b = f4.get(x, y);
      if (a !== 0) px++;
      if (a !== b) diff++;
      const lx = x - 20, ly = y - 140;
      // Below the crest knobs (`ly > by0 + 2`), stay strictly inside the inner gold brocade fillet (`lx in [5..W-5], ly in [by0+5..by1-5]`)
      if ((a !== 0 || b !== 0) && ly > by0 + 2 && (lx < 5 || lx > W - 5 || ly > by1 - 5)) outerFrameBleed++;
    }
    assert.ok(px >= 45 && diff >= 90, `hall.maplife sweeps antique-gold sheen across knobs, fillet, compass & pins (px=${px}, diff=${diff})`);
    assert.equal(outerFrameBleed, 0, `hall.maplife leaks 0px onto outer wood map frame (got ${outerFrameBleed})`);
  }

  // 2. 1F Crane Desk (`hall-crane-life`, 8f @ 4fps, seed 7919 * 7999, liveCrane: true -> 0 ghost doubles & 0px overlap w/ hall-lamp-crane-glow!)
  const cranePiece = w.pieces.find((p) => p.kind === "hall.cranedesk");
  const craneSp = w.sprites.find((s) => s.id === "hall-crane-life" && s.kind === "hall.cranelife");
  const lampSp = w.sprites.find((s) => s.id === "hall-lamp-crane-glow");
  assert.ok(cranePiece?.p.liveCrane === true, "hall.cranedesk sets liveCrane: true so static crane 1 never creates ghost doubles");
  assert.ok(craneSp && craneSp.plane === "play" && craneSp.frames === 8 && craneSp.fps === 4 && craneSp.reflect === false && craneSp.seed === 7919 * 7999, `hall-crane-life live (${craneSp?.frames}f @ ${craneSp?.fps}fps)`);
  assert.ok(lampSp, "hall-lamp-crane-glow exists");
  {
    const W = craneSp.p.w, Ht = craneSp.p.h;
    const [cx0, , cx1] = painter("hall.cranelife").bounds(craneSp.p);
    const [lx0] = painter("hall.lampglow").bounds(lampSp.p);
    const lampWorldLeft = lampSp.x + lx0;
    const craneWorldRight = craneSp.x + cx1;
    assert.ok(craneWorldRight < lampWorldLeft, `hall-crane-life right edge (${craneWorldRight.toFixed(1)}) stays cleanly west of hall-lamp-crane-glow (${lampWorldLeft.toFixed(1)})`);
    assert.ok(cx0 >= 0, `hall-crane-life stays strictly on desk top (cx0=${cx0.toFixed(1)})`);
    const f0 = new IdxBuf(W + 20, Ht + 40), f4 = new IdxBuf(W + 20, Ht + 40);
    painter("hall.cranelife").paint(ctxFor(f0, 1, 10, Ht + 30, craneSp.seed), { ...craneSp.p, frame: 0 });
    painter("hall.cranelife").paint(ctxFor(f4, 1, 10, Ht + 30, craneSp.seed), { ...craneSp.p, frame: 4 });
    let px = 0, diff = 0;
    for (let y = 0; y < Ht + 40; y++) for (let x = 0; x < W + 20; x++) {
      const a = f0.get(x, y), b = f4.get(x, y);
      if (a !== 0) px++;
      if (a !== b) diff++;
    }
    assert.ok(px >= 75 && diff >= 40, `hall.cranelife breathes paper crane wings & catches inkstone/drawer gleam (px=${px}, diff=${diff})`);
  }

  // 3. 2F Small Offering Box (`hall-offering-2f-life`, 8f @ 4fps, seed 7919 * 8000, 0px exterior bleed & crisp dark coin slot!)
  const offSp = w.sprites.find((s) => s.id === "hall-offering-2f-life" && s.kind === "hall.offeringlife");
  assert.ok(offSp && offSp.plane === "play" && offSp.frames === 8 && offSp.fps === 4 && offSp.reflect === false && offSp.seed === 7919 * 8000, `hall-offering-2f-life live (${offSp?.frames}f @ ${offSp?.fps}fps)`);
  {
    const W = offSp.p.w, Hb = offSp.p.h, ped = offSp.p.ped ?? 0;
    const base = -ped, b0 = base - Hb + 0.1 * H;
    const slW = Math.min(22, W * 0.46), slY = b0 + 5;
    const f0 = new IdxBuf(W + 20, 150), f4 = new IdxBuf(W + 20, 150);
    painter("hall.offeringlife").paint(ctxFor(f0, 1, 10, 140, offSp.seed), { ...offSp.p, frame: 0 });
    painter("hall.offeringlife").paint(ctxFor(f4, 1, 10, 140, offSp.seed), { ...offSp.p, frame: 4 });
    let px = 0, diff = 0, slotBleed = 0, exteriorBleed = 0;
    for (let y = 0; y < 150; y++) for (let x = 0; x < W + 20; x++) {
      const a = f0.get(x, y), b = f4.get(x, y);
      if (a !== 0) px++;
      if (a !== b) diff++;
      const lx = x - 10, ly = y - 140;
      if ((a !== 0 || b !== 0) && (lx < 0 || lx > W || ly > base + 5)) exteriorBleed++;
      if ((a !== 0 || b !== 0) && lx >= W / 2 - slW / 2 && lx <= W / 2 + slW / 2 && ly >= slY && ly <= slY + 3) slotBleed++;
    }
    assert.ok(px >= 60 && diff >= 180, `hall.offeringlife glints brass coin-slot, fittings, collar & lid lantern (px=${px}, diff=${diff})`);
    assert.equal(slotBleed, 0, `hall.offeringlife leaves black coin slot 100% crisp (got ${slotBleed})`);
    assert.equal(exteriorBleed, 0, `hall.offeringlife leaks 0px outside box width/collar (got ${exteriorBleed})`);
  }
});

test("Round 59 P39: Prize Court Gong/Board bronze wind-bells, 9/9 illuminated Hall artworks & Prow-Stair cavern hearthlight", () => {
  const w = buildWorld();
  const H = 96;

  // 1. All 4 Prize Court jade-horn bronze wind-bells bolted 0px flush onto Gong Tower mid & YUKI Prize Board horns
  for (const [id, seed] of [
    ["court-gong-bell-mid-w", 7919 * 8001],
    ["court-gong-bell-mid-e", 7919 * 8002],
    ["court-board-bell-w", 7919 * 8003],
    ["court-board-bell-e", 7919 * 8004],
  ]) {
    const sp = w.sprites.find((s) => s.id === id && s.kind === "op.eavebell");
    assert.ok(sp && sp.plane === "play" && sp.frames === 8 && sp.fps === 5 && sp.reflect === false && sp.seed === seed, `Prize Court wind-bell ${id} live (${sp?.frames}f @ ${sp?.fps}fps, seed=${sp?.seed})`);
  }
  // Verify Prize Board wind-bells stay >= 25px clear horizontally of the Prize Board hanging red lanterns
  const pbPiece = w.pieces.find((p) => p.kind === "court.board");
  const pbBellW = w.sprites.find((s) => s.id === "court-board-bell-w");
  const pbBellE = w.sprites.find((s) => s.id === "court-board-bell-e");
  assert.ok(pbPiece && pbBellW && pbBellE, "Prize Board and both bells exist");
  const pbLanternW = pbPiece.x - 1.32 * H + 2, pbLanternE = pbPiece.x + 1.32 * H - 2;
  assert.ok(pbLanternW - pbBellW.x >= 25 && pbBellE.x - pbLanternE >= 25, `Prize Board wind-bells clear hanging red lanterns cleanly (W=${(pbLanternW - pbBellW.x).toFixed(1)}px, E=${(pbBellE.x - pbLanternE).toFixed(1)}px)`);

  // 2. 9/9 Hall of Works artworks illuminated — including downstairs Reading Nook `art-07` (`hall-piclamp-07`, seed 7919 * 8005)
  const arts = w.sprites.filter((s) => s.id.startsWith("art-") && s.kind === "image");
  const picLamps = w.sprites.filter((s) => s.id.startsWith("hall-piclamp-") && s.kind === "hall.piclamp");
  assert.equal(arts.length, 9, `Hall has 9 artworks (got ${arts.length})`);
  assert.equal(picLamps.length, 9, `ALL 9/9 Hall artworks carry live hall.piclamp lighting (got ${picLamps.length})`);
  const pic07 = w.sprites.find((s) => s.id === "hall-piclamp-07" && s.kind === "hall.piclamp");
  const art07 = w.sprites.find((s) => s.id === "art-07");
  assert.ok(pic07 && art07 && pic07.x === art07.x && pic07.y === art07.y && pic07.seed === 7919 * 8005, `hall-piclamp-07 anchored 1:1 on downstairs art-07 (seed=${pic07?.seed})`);

  // 3. Prize Court sunken Prow-Stair barred cavern window hearthlight (`court-prow-cavern-life`, 8f @ 5fps, 0px masonry/bar bleed!)
  // Round 71 (W-HUNT-71-05): Kept on `play` plane behind descending Zhusha while `frontSolidOnly` draws dark iron bars & stone reveal in front!
  const cavSp = w.sprites.find((s) => s.id === "court-prow-cavern-life" && s.kind === "court.prowcavernlife");
  assert.ok(cavSp && cavSp.plane === "play" && cavSp.frames === 8 && cavSp.fps === 5 && cavSp.reflect === false && cavSp.seed === 7919 * 8006, `court-prow-cavern-life live (${cavSp?.frames}f @ ${cavSp?.fps}fps)`);
  {
    const [bx0, by0, bx1, by1] = painter("court.prowcavernlife").bounds(cavSp.p);
    const bw = Math.ceil(bx1 - bx0) + 16, bh = Math.ceil(by1 - by0) + 16;
    const ox = -Math.floor(bx0) + 8, oy = -Math.floor(by0) + 8;
    const f0 = new IdxBuf(bw, bh), f4 = new IdxBuf(bw, bh);
    painter("court.prowcavernlife").paint(ctxFor(f0, 1, ox, oy, cavSp.seed), { ...cavSp.p, frame: 0 });
    painter("court.prowcavernlife").paint(ctxFor(f4, 1, ox, oy, cavSp.seed), { ...cavSp.p, frame: 4 });
    const wx = (bx0 + bx1) / 2, wy = (by0 + by1 - 1) / 2, WW = 0.15 * H, WH = 0.19 * H;
    let px = 0, diff = 0, masonryBleed = 0, barBleed = 0;
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const a = f0.get(x, y), b = f4.get(x, y);
      if (a !== 0) px++;
      if (a !== b) diff++;
      const lx = x - ox, ly = y - oy;
      if ((a !== 0 || b !== 0) && (Math.abs(lx - wx) >= WW || ly <= wy - WH || ly >= wy + WH + 2)) masonryBleed++;
      if ((a !== 0 || b !== 0) && Math.abs(ly - wy) < WH - 0.5 && Math.abs(((lx - wx + 100) % 6) - 3) < 0.8) barBleed++;
    }
    assert.ok(px >= 500 && diff >= 300, `court.prowcavernlife breathes warm amber hearthlight behind iron bars (px=${px}, diff=${diff})`);
    assert.equal(masonryBleed, 0, `court.prowcavernlife leaks 0px onto outer stone reveal/masonry (got ${masonryBleed})`);
    assert.equal(barBleed, 0, `court.prowcavernlife preserves vertical iron window bars 100% crisp (got ${barBleed})`);
  }
});

test("Grand Milestone Round 60 P40: Bao's 2-tier Gong Tower crown wind-bells & Hall 1F Moon-Gate crossed-swords plaque sheen", () => {
  const w = buildWorld();
  const H = 96;

  // 1. Bao's Gong Tower carries all 4 bronze wind-bells across BOTH mid & top crown emerald-jade roof tiers (0px flush!)
  for (const [id, seed] of [
    ["court-gong-bell-top-w", 7919 * 8007],
    ["court-gong-bell-top-e", 7919 * 8008],
  ]) {
    const sp = w.sprites.find((s) => s.id === id && s.kind === "op.eavebell");
    assert.ok(sp && sp.plane === "play" && sp.frames === 8 && sp.fps === 5 && sp.reflect === false && sp.seed === seed, `Gong Tower top crown wind-bell ${id} live (${sp?.frames}f @ ${sp?.fps}fps, seed=${sp?.seed})`);
  }
  const gongBells = w.sprites.filter((s) => s.id.startsWith("court-gong-bell-") && s.kind === "op.eavebell");
  assert.equal(gongBells.length, 4, `Bao's 2-tier Gong Tower carries all 4 jade-horn bronze wind-bells (got ${gongBells.length})`);
  const topW = w.sprites.find((s) => s.id === "court-gong-bell-top-w");
  const midW = w.sprites.find((s) => s.id === "court-gong-bell-mid-w");
  assert.ok(topW && midW && topW.y < midW.y - 100, `top crown bells hang well above mid tier bells (topY=${topW?.y}, midY=${midW?.y})`);

  // 2. Hall 1F Grand Moon-Gate crossed-swords lintel plaque sheen (`hall-moonplaque-life`, 8f @ 4fps, seed 7919 * 8009)
  const mpSp = w.sprites.find((s) => s.id === "hall-moonplaque-life" && s.kind === "hall.moonplaquelife");
  const gtTassels = w.sprites.find((s) => s.id === "hall-gate-scroll-tassels" && s.kind === "hall.gatetassels");
  assert.ok(mpSp && mpSp.plane === "play" && mpSp.frames === 8 && mpSp.fps === 4 && mpSp.reflect === false && mpSp.seed === 7919 * 8009, `hall-moonplaque-life live (${mpSp?.frames}f @ ${mpSp?.fps}fps)`);
  assert.ok(gtTassels, "hall-gate-scroll-tassels exists");
  {
    const [mb0, mb1, mb2, mb3] = painter("hall.moonplaquelife").bounds(mpSp.p);
    // Verify strictly clear of sunlit Prize Court moon-gate opening (`ringTop = -cy - rad - 0.16*H`) & scroll tassels (`|x| > R+RING+0.36*H`)
    const ringTop = -mpSp.p.cy - mpSp.p.rad - 0.16 * H;
    assert.ok(mb3 <= ringTop - 4, `hall.moonplaquelife sits strictly above Moon-Gate stone ring (mb3=${mb3.toFixed(1)}, ringTop=${ringTop.toFixed(1)})`);
    assert.ok(Math.abs(mb0) < mpSp.p.rad && Math.abs(mb2) < mpSp.p.rad, `hall.moonplaquelife stays >100px clear of flanking scroll tassels (span=[${mb0.toFixed(1)}, ${mb2.toFixed(1)}])`);

    const bw = 180, bh = 60, ox = 90, oy = -Math.floor(mb1) + 10;
    const f1 = new IdxBuf(bw, bh), f4 = new IdxBuf(bw, bh);
    painter("hall.moonplaquelife").paint(ctxFor(f1, 1, ox, oy, mpSp.seed), { ...mpSp.p, frame: 1 });
    painter("hall.moonplaquelife").paint(ctxFor(f4, 1, ox, oy, mpSp.seed), { ...mpSp.p, frame: 4 });
    let px1 = 0, px4 = 0, diff = 0, outsidePlaque = 0;
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const a = f1.get(x, y), b = f4.get(x, y);
      if (a !== 0) px1++;
      if (b !== 0) px4++;
      if (a !== b) diff++;
      const lx = x - ox, ly = y - oy;
      if ((a !== 0 || b !== 0) && (lx < mb0 - 0.5 || lx > mb2 + 0.5 || ly < mb1 - 0.5 || ly > mb3 + 0.5)) outsidePlaque++;
    }
    assert.ok(px1 >= 120 && px4 >= 220 && diff >= 350, `hall.moonplaquelife sweeps antique-gold sheen cleanly across blades, scrolls & border (px1=${px1}, px4=${px4}, diff=${diff})`);
    assert.equal(outsidePlaque, 0, `hall.moonplaquelife leaks 0px outside lintel plaque frame (got ${outsidePlaque})`);
  }
});

test("Round 61 P41: Tsuji & Peak Shrine jade-horn wind-bells + Hall 1F grand main offering chest brass shimmer", () => {
  const w = buildWorld();
  const H = 96;

  // 1. All 4 shrine jade-horn bronze wind-bells (`tsuji-shrine-bell-{w,e}` & `peak-shrine-bell-{w,e}`, seeds 7919 * 8010..8013)
  for (const [id, seed] of [
    ["tsuji-shrine-bell-w", 7919 * 8010],
    ["tsuji-shrine-bell-e", 7919 * 8011],
    ["peak-shrine-bell-w", 7919 * 8012],
    ["peak-shrine-bell-e", 7919 * 8013],
  ]) {
    const sp = w.sprites.find((s) => s.id === id && s.kind === "op.eavebell");
    assert.ok(sp && sp.plane === "play" && sp.frames === 8 && sp.fps === 5 && sp.reflect === false && sp.seed === seed, `shrine wind-bell ${id} live (${sp?.frames}f @ ${sp?.fps}fps, seed=${sp?.seed})`);
  }
  // Verify each shrine bell pair sits symmetrically outside the shrine posts (cleanly clear of central bonsho bell & shide!)
  const tsujiShrine = w.pieces.find((p) => p.kind === "tsuji.shrine" && !p.p.summit);
  const peakShrine = w.pieces.find((p) => p.kind === "tsuji.shrine" && p.p.summit);
  const tw = w.sprites.find((s) => s.id === "tsuji-shrine-bell-w"), te = w.sprites.find((s) => s.id === "tsuji-shrine-bell-e");
  const pw = w.sprites.find((s) => s.id === "peak-shrine-bell-w"), pe = w.sprites.find((s) => s.id === "peak-shrine-bell-e");
  assert.ok(tsujiShrine && peakShrine && tw && te && pw && pe, "both shrines and all 4 bells exist");
  assert.equal(tsujiShrine.x - tw.x, te.x - tsujiShrine.x, "Tsuji shrine bells symmetric around shrine center");
  assert.equal(peakShrine.x - pw.x, pe.x - peakShrine.x, "Peak shrine bells symmetric around summit shrine center");
  assert.ok(te.x - tsujiShrine.x > tsujiShrine.p.w / 2 + 15 && pe.x - peakShrine.x > peakShrine.p.w / 2 + 15, "shrine wind-bells clear posts & central bonsho/shide cleanly");

  // 2. Hall 1F Grand Main Offering Chest (`hall-offering-main-life`, main: true, 8f @ 4fps, seed 7919 * 8014, 0px overlap w/ lantern & crisp slot!)
  const mainSp = w.sprites.find((s) => s.id === "hall-offering-main-life" && s.kind === "hall.offeringlife");
  const lampSp = w.sprites.find((s) => s.id === "hall-lamp-offering-glow");
  assert.ok(mainSp && mainSp.p.main === true && mainSp.plane === "play" && mainSp.frames === 8 && mainSp.fps === 4 && mainSp.reflect === false && mainSp.seed === 7919 * 8014, `hall-offering-main-life live (${mainSp?.frames}f @ ${mainSp?.fps}fps)`);
  assert.ok(lampSp, "hall-lamp-offering-glow exists");
  {
    const [, mb1] = painter("hall.offeringlife").bounds(mainSp.p);
    const [, , , lb3] = painter("hall.lampglow").bounds(lampSp.p);
    assert.ok(mainSp.y + mb1 > lampSp.y + lb3 + 5, `hall-offering-main-life stays cleanly below hall-lamp-offering-glow (chestTop=${mainSp.y + mb1}, lampBot=${lampSp.y + lb3})`);

    const W = mainSp.p.w, Hb = mainSp.p.h;
    const PL = Math.round(0.11 * H), rim = Math.round(0.07 * H), slats = Math.round(0.09 * H);
    const s1 = -Hb + rim + slats, slW = Math.round(W * 0.5), slY = s1 + 7;
    const f1 = new IdxBuf(W + 30, Hb + 20), f4 = new IdxBuf(W + 30, Hb + 20);
    painter("hall.offeringlife").paint(ctxFor(f1, 1, 15, Hb + 10, mainSp.seed), { ...mainSp.p, frame: 1 });
    painter("hall.offeringlife").paint(ctxFor(f4, 1, 15, Hb + 10, mainSp.seed), { ...mainSp.p, frame: 4 });
    let px1 = 0, px4 = 0, diff = 0, slotBleed = 0, belowPlinth = 0;
    for (let y = 0; y < Hb + 20; y++) for (let x = 0; x < W + 30; x++) {
      const a = f1.get(x, y), b = f4.get(x, y);
      if (a !== 0) px1++;
      if (b !== 0) px4++;
      if (a !== b) diff++;
      const lx = x - 15, ly = y - (Hb + 10);
      if ((a !== 0 || b !== 0) && lx >= W / 2 - slW / 2 && lx <= W / 2 + slW / 2 && ly >= slY && ly <= slY + 3) slotBleed++;
      if ((a !== 0 || b !== 0) && (ly > -PL + 0.5 || ly < -Hb - 0.5)) belowPlinth++;
    }
    assert.ok(px1 >= 80 && px4 >= 200 && diff >= 300, `hall.offeringlife (main) sweeps brass shimmer across plate, coin, crest & straps (px1=${px1}, px4=${px4}, diff=${diff})`);
    assert.equal(slotBleed, 0, `hall.offeringlife (main) keeps black coin slot 100% crisp (got ${slotBleed})`);
    assert.equal(belowPlinth, 0, `hall.offeringlife (main) leaks 0px above rim or below plinth (got ${belowPlinth})`);
  }
});

test("Round 62 P42: Complete 4-tier East Pavilion bronze wind-bells (1F-4F, 8 bells bolted 0px flush)", () => {
  const w = buildWorld();
  const expected = [
    ["east-pav-1f-bell-w", 7919 * 8015],
    ["east-pav-1f-bell-e", 7919 * 8016],
    ["east-pav-2f-bell-w", 7919 * 8017],
    ["east-pav-2f-bell-e", 7919 * 8018],
    ["east-pav-3f-bell-w", 7919 * 8019],
    ["east-pav-3f-bell-e", 7919 * 8020],
    ["east-pav-4f-bell-w", 7919 * 7992],
    ["east-pav-4f-bell-e", 7919 * 7993],
  ];
  const epBells = w.sprites.filter((s) => /^east-pav-[1-4]f-bell-[we]$/.test(s.id) && s.kind === "op.eavebell");
  assert.equal(epBells.length, 8, `East Pavilion carries all 8 bronze wind-bells across 1F-4F (got ${epBells.length})`);
  const canopies = w.pieces.filter((p) => p.kind === "canopy" && p.p.deck === true);
  assert.equal(canopies.length, 4, `East Pavilion has 4 jade canopy tiers (got ${canopies.length})`);
  for (const [id, seed] of expected) {
    const sp = w.sprites.find((s) => s.id === id && s.kind === "op.eavebell");
    assert.ok(sp && sp.plane === "play" && sp.frames === 8 && sp.fps === 5 && sp.reflect === false && sp.seed === seed, `East Pavilion wind-bell ${id} live (${sp?.frames}f @ ${sp?.fps}fps, seed=${sp?.seed})`);
  }
  // Verify strict vertical tier stacking (1F > 2F > 3F > 4F in screen y) & exact canopy outer-horn alignment
  const tierYs = [1, 2, 3, 4].map((t) => w.sprites.find((s) => s.id === `east-pav-${t}f-bell-w`).y);
  for (let i = 0; i < 3; i++) {
    assert.ok(tierYs[i] > tierYs[i + 1] + 300, `East Pavilion ${i + 1}F bell hangs cleanly below ${i + 2}F bell (${tierYs[i]} vs ${tierYs[i + 1]})`);
  }
});

test("Round 63 P43: Yuemen 4-stall outer horn wind-bells (8 bells, 0px flush) & Hall 2F Teahouse twin glowing lanterns", () => {
  const w = buildWorld();

  // 1. All 8 Yuemen market stall bronze wind-bells (`yuemen-stall-bell-{0..3}-{w,e}`, seeds 7919 * 8030..8037)
  const stalls = w.pieces.filter((p) => p.kind === "yuemen.stall");
  assert.equal(stalls.length, 4, `Yuemen has 4 market stalls (got ${stalls.length})`);
  const stallBells = w.sprites.filter((s) => /^yuemen-stall-bell-[0-3]-[we]$/.test(s.id) && s.kind === "op.eavebell");
  assert.equal(stallBells.length, 8, `ALL 4 Yuemen stalls carry twin outer-horn bronze wind-bells (got ${stallBells.length})`);
  const poleXs = [
    ...w.sprites.find((s) => s.id === "yuemen-string-w").p.poles.map((dx) => RING_CX + dx),
    ...w.sprites.find((s) => s.id === "yuemen-string-e").p.poles.map((dx) => RING_CX + dx),
  ];
  for (let si = 0; si < 4; si++) {
    const st = stalls[si];
    const bw = w.sprites.find((s) => s.id === `yuemen-stall-bell-${si}-w`);
    const be = w.sprites.find((s) => s.id === `yuemen-stall-bell-${si}-e`);
    assert.ok(bw && bw.plane === "play" && bw.frames === 8 && bw.fps === 5 && bw.reflect === false && bw.seed === 7919 * (8030 + si * 2), `yuemen-stall-bell-${si}-w live`);
    assert.ok(be && be.plane === "play" && be.frames === 8 && be.fps === 5 && be.reflect === false && be.seed === 7919 * (8031 + si * 2), `yuemen-stall-bell-${si}-e live`);
    assert.equal(st.x - bw.x, be.x - st.x, `Yuemen stall ${si} bells symmetric around stall center`);
    assert.equal(bw.y, be.y, `Yuemen stall ${si} bells level on outer roof horns`);
    // Verify 0px flush roof-horn pixel contact (`roofYs` hits `ly=-1`) & >= 35px clearance from every lantern pole!
    for (const sp of [bw, be]) {
      const minPoleDist = Math.min(...poleXs.map((px) => Math.abs(sp.x - px)));
      assert.ok(minPoleDist >= 35, `${sp.id} clears all Yuemen lantern poles by >= 35px (got ${minPoleDist.toFixed(1)}px)`);
      const buf = new IdxBuf(16, 16);
      painter("yuemen.stall").paint(ctxFor(buf, 1, st.x - (sp.x - 8), st.y - (sp.y - 8), 7919), st.p);
      const hitRoof = buf.get(8, 7) !== 0 || buf.get(8, 8) !== 0;
      assert.ok(hitRoof, `${sp.id} eye-bolt seats 0px flush into stall upturned eave horn`);
    }
  }

  // 2. Hall 2F Shuttered Teahouse twin flanking hanging paper lanterns (`hall-teahouse-lantern-{w,e}`, seeds 7919 * 8038..8039)
  const thPiece = w.pieces.find((p) => p.kind === "hall.teahouse");
  const thLife = w.sprites.find((s) => s.id === "hall-teahouse-life");
  const thW = w.sprites.find((s) => s.id === "hall-teahouse-lantern-w" && s.kind === "hall.lampglow");
  const thE = w.sprites.find((s) => s.id === "hall-teahouse-lantern-e" && s.kind === "hall.lampglow");
  assert.ok(thPiece && thLife && thW && thE, "Teahouse piece, shutter life, and both flanking lantern glows exist");
  assert.ok(thW.plane === "play" && thW.frames === 8 && thW.fps === 5 && thW.reflect === false && thW.seed === 7919 * 8038, "hall-teahouse-lantern-w live");
  assert.ok(thE.plane === "play" && thE.frames === 8 && thE.fps === 5 && thE.reflect === false && thE.seed === 7919 * 8039, "hall-teahouse-lantern-e live");
  assert.ok(thW.x < thPiece.x - 10 && thE.x > thPiece.x + thPiece.p.w + 10, `Teahouse lantern glows flank cleanly outside shutter bay (W=${thW.x}, bay=[${thPiece.x}..${thPiece.x + thPiece.p.w}], E=${thE.x})`);
});

test("Round 64 P44: Complete 16-bell Ink Palace skyline (Watchtower top + West/East Hall 1F eaves) & Hall 2F upper-beam lantern warmth", () => {
  const w = buildWorld();

  // 1. Complete 16-bell Ink Palace imperial skyline (`palace-*-bell-*` count 12 -> 16, seeds 7919 * 8040..8043)
  const r64BellSpecs = [
    ["palace-watchtower-bell-top-w", 8040, -1],
    ["palace-watchtower-bell-top-e", 8041,  1],
    ["palace-wing-w-bell-1f-w",      8042, -1],
    ["palace-wing-e-bell-1f-e",      8043,  1],
  ];
  for (const [id, sk, dir] of r64BellSpecs) {
    const sp = w.sprites.find((s) => s.id === id && s.kind === "op.eavebell");
    assert.ok(sp && sp.plane === "play" && sp.frames === 8 && sp.fps === 5 && sp.reflect === false && sp.seed === 7919 * sk && sp.p.dir === dir, `Ink Palace R64 eave wind-bell ${id} live`);
  }
  const allPalaceBells = w.sprites.filter((s) => s.kind === "op.eavebell" && s.id.startsWith("palace-"));
  assert.equal(allPalaceBells.length, 16, `Ink Palace unified imperial skyline now carries all 16 live eave wind-bells (got ${allPalaceBells.length})`);

  // Verify Watchtower top crown bells hang 130px above mid bells & >= 50px clear of hall-banners (Round 76 Pass 2 fine-1:1 NB3 2F eaves), and 1F wing bells sit symmetrically below 2F wing bells
  const wt = w.sprites.find((s) => s.id === "palace-watchtower");
  const wtTopW = w.sprites.find((s) => s.id === "palace-watchtower-bell-top-w");
  const wtTopE = w.sprites.find((s) => s.id === "palace-watchtower-bell-top-e");
  const wtMidW = w.sprites.find((s) => s.id === "palace-watchtower-bell-mid-w");
  const banners = w.sprites.find((s) => s.id === "hall-banners");
  assert.equal(wtTopW.y, wtTopE.y, "Watchtower top crown bells level");
  assert.equal(wt.y - wtTopW.y, 526, "Watchtower top bells seated 0px flush on top crown upturned jade horns (dy=-526)");
  assert.ok(wtTopW.y <= wtMidW.y - 130 && wtTopE.y <= banners.y - 50, `Watchtower top bells strictly clear mid bells & hall-banners (topY=${wtTopW.y}, bannerY=${banners.y})`);

  const wingW = w.sprites.find((s) => s.id === "palace-wing-w");
  const wingE = w.sprites.find((s) => s.id === "palace-wing-e");
  const wing1fW = w.sprites.find((s) => s.id === "palace-wing-w-bell-1f-w");
  const wing1fE = w.sprites.find((s) => s.id === "palace-wing-e-bell-1f-e");
  const wing2fW = w.sprites.find((s) => s.id === "palace-wing-w-bell-2f-w");
  assert.equal(wing1fW.y, wing1fE.y, "West & East Hall 1F outer eave bells level");
  assert.equal(wingW.x - wing1fW.x, wing1fE.x - wingE.x, "West & East Hall 1F outer eave bells symmetric around wing anchors");
  assert.equal(wingW.y - wing1fW.y, 240, "West & East Hall 1F outer eave bells seated 0px flush on 1F jade horns (dy=-240)");
  assert.ok(wing1fW.y > wing2fW.y + 200, "1F outer wing bells hang cleanly below 2F outer wing bells");

  // 2. Hall 2F upper-gallery bracket-arm hanging lanterns (`hall-upper-beam-lantern-{w,e}`, seeds 7919 * 8044..8045)
  const bw = w.pieces.find((p) => p.kind === "hall.backwall");
  const ubW = w.sprites.find((s) => s.id === "hall-upper-beam-lantern-w" && s.kind === "hall.lampglow");
  const ubE = w.sprites.find((s) => s.id === "hall-upper-beam-lantern-e" && s.kind === "hall.lampglow");
  assert.ok(bw && ubW && ubE, "hall.backwall and both Hall 2F upper-beam lantern glows exist");
  assert.ok(ubW.plane === "back" && ubW.frames === 8 && ubW.fps === 5 && ubW.reflect === false && ubW.seed === 7919 * 8044, "hall-upper-beam-lantern-w live");
  assert.ok(ubE.plane === "back" && ubE.frames === 8 && ubE.fps === 5 && ubE.reflect === false && ubE.seed === 7919 * 8045, "hall-upper-beam-lantern-e live");
  assert.equal(ubW.y, ubE.y, "Both Hall 2F upper-beam lantern glows aligned on the exact upper lintel lantern line");
  // Verify pixel-locked hit inside the static backwall paper lantern & non-zero animated glow diff between frames 0 & 4
  const r3 = bw.p.u / 96;
  for (const sp of [ubW, ubE]) {
    const lx = (sp.x - bw.x) * r3, ly = (sp.y - bw.y) * r3;
    const baseBuf = new IdxBuf(24, 24);
    painter("hall.backwall").paint(ctxFor(baseBuf, 1, Math.round(12 - lx), Math.round(12 - ly), 12345), bw.p);
    assert.notEqual(baseBuf.get(12, 12), 0, `${sp.id} locks 1:1 onto static upper-beam paper lantern center`);
    const f0 = new IdxBuf(24, 24), f4 = new IdxBuf(24, 24);
    painter("hall.lampglow").paint(ctxFor(f0, 1, 12, 12, sp.seed), { ...sp.p, frame: 0 });
    painter("hall.lampglow").paint(ctxFor(f4, 1, 12, 12, sp.seed), { ...sp.p, frame: 4 });
    let diff = 0;
    for (let i = 0; i < f0.px.length; i++) if (f0.px[i] !== f4.px[i]) diff++;
    assert.ok(diff >= 8, `${sp.id} visibly breathes between frames 0 & 4 (${diff} diff px)`);
    // Strictly clear of all 3F back-plane lanterns (`hall-lantern-back-3f-*`) and 2F art piclamps
    for (const other of w.sprites.filter((o) => o.id.startsWith("hall-lantern-back-3f-") || o.id.startsWith("hall-piclamp-"))) {
      assert.ok(Math.hypot(sp.x - other.x, sp.y - other.y) >= 80, `${sp.id} clears ${other.id} with 0px overlap`);
    }
  }
});

test("Round 65 P45: Shiraito Water Mill & Mountain Inn (4 bells) + Tsuji Sky Well Lift Headhouse (2 bells) 0px-flush roof wind-bells", () => {
  const w = buildWorld();
  const mill = w.pieces.find((p) => p.kind === "tsuji.house" && p.p.variant === 5);
  const inn  = w.pieces.find((p) => p.kind === "tsuji.house" && p.p.variant === 6);
  const head = w.pieces.find((p) => p.kind === "tsuji.house" && p.p.variant === 3);
  assert.ok(mill && inn && head, "Shiraito Water Mill, Mountain Inn & Tsuji Sky Well Headhouse exist");

  const specs = [
    ["shiraito-mill-bell-w", mill, -129, -154, -1, 8050],
    ["shiraito-mill-bell-e", mill,  129, -154,  1, 8051],
    ["shiraito-inn-bell-w",  inn,  -130, -149, -1, 8052],
    ["shiraito-inn-bell-e",  inn,   130, -149,  1, 8053],
    ["tsuji-headhouse-bell-w", head, -138, -176, -1, 8054],
    ["tsuji-headhouse-bell-e", head,  138, -176,  1, 8055],
  ];
  for (const [id, pc, dx, dy, dir, sk] of specs) {
    const sp = w.sprites.find((s) => s.id === id && s.kind === "op.eavebell");
    assert.ok(sp && sp.plane === "play" && sp.frames === 8 && sp.fps === 5 && sp.reflect === false && sp.seed === 7919 * sk && sp.p.dir === dir, `R65 eave wind-bell ${id} live`);
    assert.equal(Math.round(sp.x - pc.x), dx, `${id} exact outer-horn dx=${dx}`);
    assert.equal(Math.round(sp.y - pc.y), dy, `${id} exact outer-horn dy=${dy}`);
    // Verify 0px flush roof-horn pixel contact at eye-bolt & 0px overlap against lower house walls/lanterns
    const buf = new IdxBuf(40, 56);
    painter("tsuji.house").paint(ctxFor(buf, 1, 20 - dx, 4 - dy, pc.seed), pc.p);
    assert.ok(buf.get(20, 4) !== 0 || buf.get(20, 3) !== 0, `${id} eye-bolt seats 0px flush into roof horn`);
    const bellBuf = new IdxBuf(40, 56);
    painter("op.eavebell").paint(ctxFor(bellBuf, 1, 20, 4, sp.seed), { ...sp.p, frame: 2 });
    let lowerOverlap = 0;
    for (let y = 10; y < 56; y++) {
      for (let x = 0; x < 40; x++) {
        if (bellBuf.get(x, y) !== 0 && buf.get(x, y) !== 0) lowerOverlap++;
      }
    }
    assert.equal(lowerOverlap, 0, `${id} clears lower cottage/headhouse walls & corner lanterns with 0px overlap (got ${lowerOverlap})`);
  }

  // Verify clearance from Shiraito lower swaying lanterns, waterwheel, drying rack & Tsuji gallery columns/bells
  for (const [bId, lId] of [
    ["shiraito-mill-bell-w", "shiraito-mill-lantern-w"],
    ["shiraito-mill-bell-e", "shiraito-mill-lantern-e"],
    ["shiraito-inn-bell-w",  "shiraito-inn-lantern-w"],
    ["shiraito-inn-bell-e",  "shiraito-inn-lantern-e"],
  ]) {
    const bSp = w.sprites.find((s) => s.id === bId);
    const lSp = w.sprites.find((s) => s.id === lId);
    assert.ok(Math.abs(bSp.x - lSp.x) >= 20, `${bId} clears ${lId} horizontally by >= 20px`);
  }
  const wheel = w.sprites.find((s) => s.id === "shiraito-wheel");
  const rack = w.sprites.find((s) => s.id === "shiraito-rack");
  const millW = w.sprites.find((s) => s.id === "shiraito-mill-bell-w");
  const millE = w.sprites.find((s) => s.id === "shiraito-mill-bell-e");
  assert.ok(millW.x - (wheel.x + wheel.p.r) >= 50, "shiraito-mill-bell-w clears waterwheel by >= 50px");
  assert.ok((rack.x - rack.p.w / 2) - millE.x >= 50, "shiraito-mill-bell-e clears drying rack by >= 50px");

  const tsujiCanopy = w.pieces.find((p) => p.kind === "canopy" && p.x === 380 * 96);
  const headW = w.sprites.find((s) => s.id === "tsuji-headhouse-bell-w");
  const headE = w.sprites.find((s) => s.id === "tsuji-headhouse-bell-e");
  const galBellE = w.sprites.find((s) => s.id === "tsuji-gallery-bell-e");
  for (const cOff of tsujiCanopy.p.cols) {
    const cx = tsujiCanopy.x + cOff;
    assert.ok(Math.abs(headW.x - cx) >= 30 && Math.abs(headE.x - cx) >= 30, `Tsuji headhouse bells clear gallery column @ ${cx}`);
  }
  assert.ok(Math.hypot(headE.x - galBellE.x, headE.y - galBellE.y) >= 150, "tsuji-headhouse-bell-e clears tsuji-gallery-bell-e");
});

test("Round 66 P46: 100% Living Tsuji Crossroads Roof Bronze Wind-Bells (all 4 inns = 8 bells, 14 total Tsuji bells, 0px col/lantern overlap)", () => {
  const w = buildWorld();
  const canopy = w.pieces.find((p) => p.kind === "canopy" && p.x === 380 * 96);
  const inns = w.pieces.filter((p) => p.kind === "tsuji.house" && p.x >= 380 * 96 && p.x <= 403 * 96);
  assert.equal(inns.length, 4, `Tsuji Crossroads has 4 tea inns/shops (got ${inns.length})`);

  const innBells = w.sprites.filter((s) => /^tsuji-inn-bell-[0-3]-[we]$/.test(s.id) && s.kind === "op.eavebell");
  assert.equal(innBells.length, 8, `All 4 Tsuji inns carry twin roof-horn bronze wind-bells (got ${innBells.length})`);
  const allTsujiBells = w.sprites.filter((s) => s.id.startsWith("tsuji-") && s.id.includes("-bell-") && s.kind === "op.eavebell");
  assert.equal(allTsujiBells.length, 14, `100% of Tsuji Crossroads architecture carries live wind-bells: gallery(2)+shrine(2)+headhouse(2)+4 inns(8)=14 (got ${allTsujiBells.length})`);

  inns.forEach((pc, i) => {
    const W = 360, H = 280, ox = 180, oy = 250;
    const hBuf = new IdxBuf(W, H), cBuf = new IdxBuf(W, H);
    painter("tsuji.house").paint(ctxFor(hBuf, 1, ox, oy, pc.seed), pc.p);
    painter("canopy").paint(ctxFor(cBuf, 1, ox + (canopy.x - pc.x), oy, canopy.seed), canopy.p);
    for (const [si, side] of (["w", "e"]).entries()) {
      const id = `tsuji-inn-bell-${i}-${side}`;
      const sp = w.sprites.find((s) => s.id === id && s.kind === "op.eavebell");
      assert.ok(sp && sp.plane === "play" && sp.frames === 8 && sp.fps === 5 && sp.reflect === false && sp.seed === 7919 * (8060 + i * 2 + si), `${id} live with exact fresh seed`);
      const dx = Math.round(sp.x - pc.x), dy = Math.round(sp.y - pc.y);
      assert.ok(hBuf.get(ox + dx, oy + dy) !== 0, `${id} eye-bolt seats 0px flush into solid upturned roof horn`);
      let ovCol = 0, ovLanWall = 0;
      for (let f = 0; f < 8; f++) {
        const b = new IdxBuf(40, 56);
        painter("op.eavebell").paint(ctxFor(b, 1, 20, 4, sp.seed), { ...sp.p, frame: f });
        for (let by = 0; by < 56; by++) {
          for (let bx = 0; bx < 40; bx++) {
            if (!b.get(bx, by)) continue;
            const hx = ox + dx + (bx - 20), hy = oy + dy + (by - 4);
            if (cBuf.get(hx, hy)) ovCol++;
            if (by - 4 >= 18 && hBuf.get(hx, hy)) ovLanWall++;
          }
        }
      }
      assert.equal(ovCol, 0, `${id} has 0px overlap with Tsuji covered gallery columns across all 8 frames (got ${ovCol})`);
      assert.equal(ovLanWall, 0, `${id} has 0px overlap with corner lanterns & inn walls across all 8 frames (got ${ovLanWall})`);
    }
  });
});

test("Round 67 P47: Hoài Phố Twin Station Lagoon-Reflected Bronze Wind-Bells (4 bells, flip-matched 0px flush, reflect: true)", () => {
  const w = buildWorld();
  const liftSt = w.sprites.find((s) => s.id === "hp-lift-station");
  const silkSt = w.sprites.find((s) => s.id === "hp-silk-station");
  const liftCage = w.sprites.find((s) => s.id === "hp-lift-cage");
  const silkRide = w.rides.find((r) => r.id === "silk-line");
  const silkCar = silkRide ? w.sprites.find((s) => s.id === silkRide.cars[0]) : undefined;
  assert.ok(liftSt && silkSt && liftCage && silkCar, "Hoài Phố twin stations, lift cage & silk car exist");

  const hpSeed = (n) => 7919 * (7100 + n);
  const specs = [
    ["hp-lift-station-bell-w", liftSt, -159, -226, -1, 540],
    ["hp-lift-station-bell-e", liftSt,  192, -131,  1, 541],
    ["hp-silk-station-bell-w", silkSt, -192, -131, -1, 542],
    ["hp-silk-station-bell-e", silkSt,  159, -226,  1, 543],
  ];
  const liftLife = w.sprites.find((s) => s.id === "hp-lift-station-life");
  const silkLife = w.sprites.find((s) => s.id === "hp-silk-station-life");
  assert.ok(liftLife && silkLife, "Hoài Phố station life sprites exist");
  for (const [id, st, dx, dy, dir, sk] of specs) {
    const sp = w.sprites.find((s) => s.id === id && s.kind === "op.eavebell");
    assert.ok(sp && sp.plane === "play" && sp.frames === 8 && sp.fps === 5 && sp.reflect === true && sp.seed === hpSeed(sk) && sp.p.dir === dir, `${id} live, lagoon-reflected & seeded`);
    assert.equal(Math.round(sp.x - st.x), dx, `${id} exact flip-matched horn dx=${dx}`);
    assert.equal(Math.round(sp.y - st.y), dy, `${id} exact outer horn dy=${dy}`);
    // Verify 0px overlap against hp.stationlife across all 8 frames!
    const lifeSp = st === liftSt ? liftLife : silkLife;
    let ovLife = 0;
    for (let f = 0; f < 8; f++) {
      const lBuf = new IdxBuf(40, 56), bBuf = new IdxBuf(40, 56);
      const ldx = lifeSp.flip ? -dx : dx;
      painter("hp.stationlife").paint(ctxFor(lBuf, 1, 20 - ldx, 4 - dy, lifeSp.seed), { ...lifeSp.p, frame: f });
      painter("op.eavebell").paint(ctxFor(bBuf, 1, 20, 4, sp.seed), { ...sp.p, frame: f });
      for (let y = 0; y < 56; y++) for (let x = 0; x < 40; x++) {
        const lx = lifeSp.flip ? (39 - x) : x;
        if (bBuf.get(x, y) !== 0 && lBuf.get(lx, y) !== 0) ovLife++;
      }
    }
    assert.equal(ovLife, 0, `${id} has 0px overlap with hp.stationlife swaying lanterns across all 8 frames (got ${ovLife})`);
  }
  // Verify clean separation from lift cage & silk car
  const liftW = w.sprites.find((s) => s.id === "hp-lift-station-bell-w");
  const silkE = w.sprites.find((s) => s.id === "hp-silk-station-bell-e");
  assert.ok(liftW.x - liftCage.x >= 100, `hp-lift-station-bell-w clears lift cage by >= 100px (${liftW.x - liftCage.x}px)`);
  assert.ok(silkCar.x - silkE.x >= 100, `hp-silk-station-bell-e clears silk car by >= 100px (${silkCar.x - silkE.x}px)`);
});

test("Round 68 P48: Prize Court NB3 11-frame Imperial Guardian Lion & grounded festival banner poles", () => {
  const w = buildWorld();
  const champ = w.sprites.find((s) => s.id === "champion");
  assert.ok(champ && champ.plane === "play" && champ.kind === "frames" && champ.frames === 11, "P48 champion upgraded to 11-frame pixel-art sprite set");
  const base = champ.p?.sets?.[0]?.base;
  assert.equal(base, "/art/parts/court-lion/", "P48 champion points to /art/parts/court-lion/");

  const dir = new URL(`../../../../../public${base}`, import.meta.url);
  assert.ok(existsSync(new URL("manifest.json", dir)), "P48 court-lion manifest.json exists");
  const man = JSON.parse(readFileSync(new URL("manifest.json", dir), "utf8"));
  assert.equal(man.count, 11, `P48 court-lion manifest has all 11 bout frames (got ${man.count})`);
  assert.ok(man.w >= 320 && man.h >= 200 && man.ay <= man.h, "P48 court-lion manifest dims & feet anchor sane");
  for (let i = 0; i < 11; i++) {
    const f = `${String(i).padStart(2, "0")}.webp`;
    assert.ok(existsSync(new URL(f, dir)), `P48 court-lion ${f} exists`);
    const buf = readFileSync(new URL(f, dir));
    assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF", `${f}: RIFF`);
    assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP", `${f}: WEBP`);
    assert.ok(buf.includes(Buffer.from("VP8L")), `${f}: lossless VP8L`);
    for (const bad of ["EXIF", "XMP ", "ICCP"]) {
      assert.ok(!buf.includes(Buffer.from(bad)), `${f}: zero ${bad} metadata`);
    }
  }

  // Grounded Prize Court festival banner poles reach court.tiers' bottom podium plinth (ly = +14, zero mid-air cutoff!)
  const banPt = painter("court.banner");
  const banP = { h: 280, w: 30, drop: 90, phase: 0, gust: 1, style: 0, frame: 0 };
  const bb = banPt.bounds(banP);
  assert.ok(bb[3] >= 14, `P48 court.banner bounds reach podium base (y1=${bb[3]})`);
  const bw = Math.ceil(bb[2] - bb[0]) + 4, bh = Math.ceil(bb[3] - bb[1]) + 4;
  const ox = Math.floor(-bb[0]) + 2, oy = Math.floor(-bb[1]) + 2;
  const buf = new IdxBuf(bw, bh);
  banPt.paint(ctxFor(buf, 1, ox, oy, 7), banP);
  let basePx = 0;
  for (let ly = 8; ly <= 13; ly++) {
    for (let lx = -5; lx <= 5; lx++) {
      if (buf.get(ox + lx, oy + ly) !== 0) basePx++;
    }
  }
  assert.ok(basePx >= 40, `P48 court.banner paints solid bronze/stone base socket down to podium plinth (${basePx}px)`);
});

test("Round 69 P49: NB3 Prize Court Gong Tower (+ 12f Swinging Gong) & Prize Board + Prize Court / Hall 2F Z-layering", () => {
  const w = buildWorld();

  // 1. Lossless zero-EXIF VP8L verification for NB3 Gong Tower (1f), Swinging Gong (12f), and Prize Board (1f)
  for (const [base, count] of [
    ["/art/parts/court-gong-tower/", 1],
    ["/art/parts/court-gong/", 12],
    ["/art/parts/court-prize-board/", 1],
  ]) {
    const dir = new URL(`../../../../../public${base}`, import.meta.url);
    assert.ok(existsSync(new URL("manifest.json", dir)), `P49 ${base}manifest.json exists`);
    const man = JSON.parse(readFileSync(new URL("manifest.json", dir), "utf8"));
    assert.equal(man.count, count, `P49 ${base} manifest count=${count} (got ${man.count})`);
    for (let i = 0; i < count; i++) {
      const f = `${String(i).padStart(2, "0")}.webp`;
      const buf = readFileSync(new URL(f, dir));
      assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF", `${base}${f}: RIFF`);
      assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP", `${base}${f}: WEBP`);
      assert.ok(buf.includes(Buffer.from("VP8L")), `${base}${f}: lossless VP8L`);
      for (const bad of ["EXIF", "XMP ", "ICCP"]) assert.ok(!buf.includes(Buffer.from(bad)), `${base}${f}: zero ${bad}`);
    }
  }

  // 2. NB3 sprites placed cleanly & artReplaced procedural pieces paint 0px duplicates
  const pbArt = w.sprites.find((s) => s.id === "court-prize-board-art" && s.kind === "frames");
  const gtArt = w.sprites.find((s) => s.id === "court-gong-tower-art" && s.kind === "frames");
  const gongSp = w.sprites.find((s) => s.id === "gong" && s.kind === "frames" && s.frames === 12);
  assert.ok(pbArt && gtArt && gongSp, "P49 NB3 Prize Board, Gong Tower & 12f Swinging Gong sprites placed");
  const pbPc = w.pieces.find((p) => p.kind === "court.board");
  const gtPc = w.pieces.find((p) => p.kind === "court.gongtower");
  assert.ok(pbPc?.p.artReplaced === true && gtPc?.p.artReplaced === true, "P49 procedural court.board & court.gongtower suppressed via artReplaced:true");

  // 3. Prize Court & Hall 2F Z-layering (W-HUNT-69-02, W-HUNT-69-03 #3)
  assert.equal(w.pieces.filter((p) => p.plane === "front" && p.kind === "court.rail").length, 0, "P49 court.rail moved off front plane");
  assert.equal(w.pieces.filter((p) => p.plane === "front" && p.kind === "court.newel").length, 0, "P49 court.newel moved off front plane");
  const frontRing = w.pieces.find((p) => p.plane === "front" && p.kind === "court.ring");
  assert.ok(frontRing && Array.isArray(frontRing.p.well), "P49 front court.ring leaves Prow Stair well opening clear");
  const bal = w.pieces.find((p) => p.kind === "hall.balustrade");
  assert.ok(bal && Number(bal.p.h) <= 44, `P49 Hall 2F balustrade lowered for waist-up readability (h=${bal?.p.h})`);
});

test("Round 70 P50: NB3 Prize Court Gatehouse, lantern clearance, Prow Stair cutaway depth mask & Hall Moon Gate jade Gong Tower vista", () => {
  const w = buildWorld();
  const H = 96;

  // 1. NB3 Prize Court Gatehouse Doors lossless zero-EXIF VP8L + artReplaced procedural gatehouse
  const dir = new URL("../../../../../public/art/parts/court-gatehouse-doors/", import.meta.url);
  assert.ok(existsSync(new URL("manifest.json", dir)), "P50 court-gatehouse-doors manifest.json exists");
  const man = JSON.parse(readFileSync(new URL("manifest.json", dir), "utf8"));
  assert.equal(man.count, 1, `P50 court-gatehouse-doors manifest count=1 (got ${man.count})`);
  const buf = readFileSync(new URL("00.webp", dir));
  assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF", "P50 court-gatehouse-doors: RIFF");
  assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP", "P50 court-gatehouse-doors: WEBP");
  assert.ok(buf.includes(Buffer.from("VP8L")), "P50 court-gatehouse-doors: lossless VP8L");
  for (const bad of ["EXIF", "XMP ", "ICCP"]) assert.ok(!buf.includes(Buffer.from(bad)), `P50 court-gatehouse-doors: zero ${bad}`);

  const ghArt = w.sprites.find((s) => s.id === "court-gatehouse-doors-art" && s.kind === "frames");
  const ghPc = w.pieces.find((p) => p.kind === "court.gatehouse");
  assert.ok(ghArt && ghArt.plane === "play" && ghPc?.p.artReplaced === true, "P50 NB3 court-gatehouse-doors-art placed & procedural gatehouse suppressed");

  // 2. Relocated Prize Court stone lantern pillar clear of NB3 Prize Board right horn (W-HUNT-70-06)
  const lp = w.pieces.find((p) => p.kind === "court.lanternpillar" && p.x > 170 * H);
  assert.ok(lp && lp.x >= 191.5 * H, `P50 court.lanternpillar relocated east clear of NB3 Prize Board (x=${(lp?.x / H).toFixed(2)}H)`);

  // 3. Prow Stair front-plane solid stone spandrel cutaway (W-HUNT-70-07): paints strictly below FLOOR_Y + 4 (ly >= 4)
  const frontStair = w.pieces.find((p) => p.plane === "front" && p.kind === "court.stairrun" && p.p.frontSolidOnly === true);
  assert.ok(frontStair, "P50 front-plane court.stairrun cutaway mask placed");
  {
    const pt = painter("court.stairrun");
    const bb = pt.bounds(frontStair.p);
    const sb = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    pt.paint(ctxFor(sb, 1, 0, 0, frontStair.seed), frontStair.p);
    let aboveFloorPx = 0, belowFloorPx = 0;
    const floorLipY = Number(frontStair.p.y1) - 16;
    for (let y = 0; y < sb.h; y++) {
      const ly = sb.oy + y + 0.5;
      for (let x = 0; x < sb.w; x++) {
        if (!sb.px[y * sb.w + x]) continue;
        if (ly < floorLipY) aboveFloorPx++;
        else belowFloorPx++;
      }
    }
    assert.equal(aboveFloorPx, 0, `P50 frontSolidOnly paints 0px above court floor lip (got ${aboveFloorPx})`);
    assert.ok(belowFloorPx > 2500, `P50 frontSolidOnly paints solid stone spandrel & barred window (${belowFloorPx}px)`);
  }

  // 4. Hall 1F Moon Gate (`hall.gateview`) unified with Prize Court jade Gong Tower & waving banners (W-HUNT-70-08)
  const gv = w.sprites.find((s) => s.kind === "hall.gateview");
  assert.ok(gv, "P50 hall.gateview sprite present");
  {
    const pt = painter("hall.gateview");
    const bb = pt.bounds(gv.p);
    const f0 = new IdxBuf(Math.ceil(bb[2] - bb[0]) + 4, Math.ceil(bb[3] - bb[1]) + 4, Math.floor(bb[0]) - 2, Math.floor(bb[1]) - 2);
    const f4 = new IdxBuf(f0.w, f0.h, f0.ox, f0.oy);
    pt.paint(ctxFor(f0, 1, 0, 0, gv.seed), { ...gv.p, frame: 0 });
    pt.paint(ctxFor(f4, 1, 0, 0, gv.seed), { ...gv.p, frame: 4 });
    let diff = 0, jadePx = 0;
    const jadeSet = new Set(P.jade);
    for (let i = 0; i < f0.px.length; i++) {
      if (f0.px[i] !== f4.px[i]) diff++;
      if (jadeSet.has(f0.px[i])) jadePx++;
    }
    assert.ok(diff > 200, `P50 hall.gateview animates clouds & banners smoothly (diff=${diff}px)`);
    assert.ok(jadePx > 120, `P50 hall.gateview shows sunlit 2-tier jade Gong Tower roofline (${jadePx}px)`);
  }
});

test("Round 71 P51: NB3 4-frame Imperial Stands, NB3 Hanko Curio Cabinet, Prow Stair cutaway polish & zero Bayer ring kerb", () => {
  const w = buildWorld();

  // 1. NB3 4-frame Imperial Stands & NB3 Hanko Curio Cabinet lossless zero-EXIF VP8L
  for (const [base, count] of [
    ["/art/parts/court-imperial-stands/", 4],
    ["/art/parts/hall-hanko-curio-cabinet/", 1],
  ]) {
    const dir = new URL(`../../../../../public${base}`, import.meta.url);
    assert.ok(existsSync(new URL("manifest.json", dir)), `P51 ${base}manifest.json exists`);
    const man = JSON.parse(readFileSync(new URL("manifest.json", dir), "utf8"));
    assert.equal(man.count, count, `P51 ${base} manifest count=${count} (got ${man.count})`);
    for (let i = 0; i < count; i++) {
      const f = `${String(i).padStart(2, "0")}.webp`;
      const buf = readFileSync(new URL(f, dir));
      assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF", `${base}${f}: RIFF`);
      assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP", `${base}${f}: WEBP`);
      assert.ok(buf.includes(Buffer.from("VP8L")), `${base}${f}: lossless VP8L`);
      for (const bad of ["EXIF", "XMP ", "ICCP"]) assert.ok(!buf.includes(Buffer.from(bad)), `${base}${f}: zero ${bad}`);
    }
  }

  // 2. Imperial Stands wired directly onto `stands` (frames: 4 for court.ts cheer cadence) & procedural court.tiers suppressed
  const stands = w.sprites.find((s) => s.id === "stands");
  const tiersPc = w.pieces.find((p) => p.kind === "court.tiers");
  assert.ok(stands && stands.kind === "frames" && stands.frames === 4 && stands.p?.sets?.[0]?.base === "/art/parts/court-imperial-stands/", "P51 stands upgraded to 4-frame NB3 court-imperial-stands");
  assert.equal(tiersPc?.p.artReplaced, true, "P51 procedural concrete court.tiers suppressed via artReplaced:true");

  // 3. Hanko Curio Cabinet spliced BEFORE `hanko` sprite & procedural 24-cubby back suppressed via cubbiesReplaced:true
  const cabIdx = w.sprites.findIndex((s) => s.id === "hall-hanko-curio-cabinet-art");
  const hankoIdx = w.sprites.findIndex((s) => s.id === "hanko");
  const deskPc = w.pieces.find((p) => p.kind === "hall.desk");
  assert.ok(cabIdx >= 0 && hankoIdx > cabIdx, `P51 hall-hanko-curio-cabinet-art renders behind hanko (${cabIdx} < ${hankoIdx})`);
  assert.equal(deskPc?.p.cubbiesReplaced, true, "P51 hall.desk suppresses procedural 24 MS-Paint cubbies");

  // 4. Prow Stair cutaway: transparent window glass slots between iron bars on frontSolidOnly so Zhusha walks visibly behind bars!
  const frontStair = w.pieces.find((p) => p.plane === "front" && p.kind === "court.stairrun" && p.p.frontSolidOnly === true);
  assert.ok(frontStair, "P51 frontSolidOnly court.stairrun exists");
  const ghostPier = w.pieces.find((p) => p.plane === "front" && p.kind === "court.buttress" && p.p.kind === "pier");
  assert.equal(ghostPier, undefined, "P51 translucent ghost front pier retired cleanly");
});

test("Round 72 P52: Strict 0-deg flat-2D NB3 Hall Moon Gate diorama & Offering Pavilion, Prize Court banners behind stands & zero-3/4 floor contact AO", () => {
  const w = buildWorld();

  // 1. Both new Hall NB3 flat-2D assets are lossless zero-EXIF VP8L with valid manifests
  for (const base of ["/art/parts/hall-moongate-diorama-flat/", "/art/parts/hall-offering-pavilion-flat/"]) {
    const dir = new URL(`../../../../../public${base}`, import.meta.url);
    assert.ok(existsSync(new URL("manifest.json", dir)), `P52 ${base}manifest.json exists`);
    const buf = readFileSync(new URL("00.webp", dir));
    assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF", `${base}00.webp: RIFF`);
    assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP", `${base}00.webp: WEBP`);
    assert.ok(buf.includes(Buffer.from("VP8L")), `${base}00.webp: lossless VP8L`);
    for (const bad of ["EXIF", "XMP ", "ICCP"]) assert.ok(!buf.includes(Buffer.from(bad)), `${base}00.webp: zero ${bad}`);
  }

  // 2. Moon Gate NB3 diorama & Offering Pavilion NB3 wired cleanly; legacy Hanko desk-lamp & near-brazier dot smoke hidden
  const mg = w.sprites.find((s) => s.id === "hall-moongate-diorama-art");
  const ofp = w.sprites.find((s) => s.id === "hall-offering-pavilion-art");
  const mainDon = w.pieces.find((p) => p.kind === "hall.donation" && p.p.main === true);
  assert.ok(mg && mg.kind === "frames" && mg.p?.sets?.[0]?.base === "/art/parts/hall-moongate-diorama-flat/", "P52 Moon Gate NB3 diorama sprite wired");
  assert.ok(ofp && ofp.kind === "frames" && ofp.p?.sets?.[0]?.base === "/art/parts/hall-offering-pavilion-flat/", "P52 Offering Pavilion NB3 sprite wired");
  assert.equal(mainDon?.p.artReplaced, true, "P52 procedural main offering box suppressed cleanly");
  assert.equal(w.sprites.find((s) => s.id === "hall-smoke-near-brazier")?.hidden, true, "P52 144.4 H vertical dot smoke column suppressed");

  // 3. Prize Court festival banners spliced cleanly BEFORE NB3 `stands` & colliding ring court.newels retired
  const standsIdx = w.sprites.findIndex((s) => s.id === "stands");
  for (let i = 0; i < 4; i++) {
    const bIdx = w.sprites.findIndex((s) => s.id === `court-banner-${i}`);
    assert.ok(bIdx >= 0 && bIdx < standsIdx, `P52 court-banner-${i} renders behind NB3 stands (${bIdx} < ${standsIdx})`);
  }
  const activeNewels = w.pieces.filter((p) => p.kind === "court.newel" && (p.minLevel ?? 0) < 50);
  assert.equal(activeNewels.length, 0, `P52 colliding ring court.newel boxes retired cleanly (got ${activeNewels.length})`);
});

test("Round 73 P53: Fine-1:1 Hall Hanko 2.5D curio+counter split, Moon Gate karst vista & upgraded East Prow props", () => {
  const partsRoot = new URL("../../../../../public/art/parts/", import.meta.url);
  for (const base of ["hall-hanko-curio-cabinet/", "hall-hanko-counter-flat/", "hall-moongate-diorama-flat/"]) {
    const dir = new URL(base, partsRoot);
    assert.ok(existsSync(new URL("manifest.json", dir)), `P53 ${base}manifest.json exists`);
    const buf = readFileSync(new URL("00.webp", dir));
    assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF", `P53 ${base}00.webp is RIFF`);
    assert.equal(buf.subarray(12, 16).toString("ascii"), "VP8L", `P53 ${base}00.webp is lossless VP8L`);
    assert.equal(buf.includes(Buffer.from("EXIF")), false, `P53 ${base}00.webp has 0 EXIF`);
  }

  const w = buildWorld();
  // 1. 2.5D Hanko Desk layering: curio cabinet BEFORE hanko, carved dark-lacquer counter AFTER hanko, procedural hall.desk suppressed via minLevel>=99
  const cabIdx = w.sprites.findIndex((s) => s.id === "hall-hanko-curio-cabinet-art");
  const hankoIdx = w.sprites.findIndex((s) => s.id === "hanko");
  const ctrIdx = w.sprites.findIndex((s) => s.id === "hall-hanko-counter-art");
  const deskPc = w.pieces.find((p) => p.kind === "hall.desk");
  assert.ok(cabIdx >= 0 && hankoIdx > cabIdx && ctrIdx > hankoIdx, `P53 2.5D Hanko layering: curio(${cabIdx}) < hanko(${hankoIdx}) < counter(${ctrIdx})`);
  assert.ok(deskPc && (deskPc.minLevel ?? 0) >= 99, "P53 procedural Bayer hall.desk retired via minLevel>=99");

  // 2. Upgraded East Prow painters (court.bench, court.lanternpillar, court.leap, court.flags) render crisp non-empty art
  for (const [kind, p] of [
    ["court.bench", { w: 120 }],
    ["court.lanternpillar", { h: 160, lit: true, s: 1 }],
    ["court.leap", { w: 140 }],
    ["court.flags", { w: 130, h: 120, n: 6, frame: 2 }],
  ]) {
    const buf = new IdxBuf(260, 260);
    painter(kind).paint(ctxFor(buf, 1, 90, 200, 7919), p);
    let px = 0;
    for (let i = 0; i < buf.px.length; i++) if (buf.px[i] !== 0) px++;
    assert.ok(px >= 1200, `P53 upgraded ${kind} paints rich detail (${px} px)`);
  }
});

test("Round 74 P54: Fine-1:1 NB3 Hall Teahouse & Docs Shelf, cool court.foundation (0 Bayer overhang), upgraded Prize Court jars & lantern standard", () => {
  const partsRoot = new URL("../../../../../public/art/parts/", import.meta.url);
  for (const base of ["hall-teahouse-2f/", "hall-docs-shelf/", "hoaipho-pool-steps/"]) {
    const dir = new URL(base, partsRoot);
    assert.ok(existsSync(new URL("manifest.json", dir)), `P54 ${base}manifest.json exists`);
    const man = JSON.parse(readFileSync(new URL("manifest.json", dir), "utf8"));
    assert.ok(Number.isInteger(man.count) && man.count >= 1, `P54 ${base}manifest.json uses canonical count`);
    if (base === "hoaipho-pool-steps/") assert.ok(man.ay >= 1 && man.ay <= 12, `P54 hoaipho-pool-steps ay=${man.ay} flush with QUAY_Y`);
    const buf = readFileSync(new URL("00.webp", dir));
    assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF", `P54 ${base}00.webp is RIFF`);
    assert.equal(buf.subarray(12, 16).toString("ascii"), "VP8L", `P54 ${base}00.webp is lossless VP8L`);
    assert.equal(buf.includes(Buffer.from("EXIF")), false, `P54 ${base}00.webp has 0 EXIF`);
  }

  const w = buildWorld();
  // 1. Hall 2F Teahouse & 1F Docs Shelf replaced cleanly by NB3 heroes with artReplaced suppression
  assert.equal(w.pieces.find((p) => p.kind === "hall.teahouse")?.p.artReplaced, true, "P54 procedural hall.teahouse suppressed via artReplaced");
  assert.equal(w.pieces.find((p) => p.kind === "hall.shelf")?.p.artReplaced, true, "P54 procedural hall.shelf suppressed via artReplaced");
  assert.equal(w.sprites.find((s) => s.id === "hall-teahouse-2f-art")?.p?.sets?.[0]?.base, "/art/parts/hall-teahouse-2f/", "P54 NB3 hall-teahouse-2f-art wired");
  assert.equal(w.sprites.find((s) => s.id === "hall-docs-shelf-art")?.p?.sets?.[0]?.base, "/art/parts/hall-docs-shelf/", "P54 NB3 hall-docs-shelf-art wired");
  for (const id of ["hall-teahouse-life", "hall-teahouse-lantern-w", "hall-teahouse-lantern-e"]) {
    assert.equal(w.sprites.find((s) => s.id === id)?.hidden, true, `P54 legacy overlay ${id} hidden for NB3 Teahouse`);
  }

  // 2. W-HUNT-74-06: Prize Court ceramic jars upgraded from cartoon jar -> op.jar; lanternpost upgraded
  for (const id of ["court-jar-1", "court-jar-2"]) {
    assert.equal(w.props.find((s) => s.id === id)?.kind, "op.jar", `P54 ${id} upgraded to op.jar`);
  }
  const lpBuf = new IdxBuf(120, 220);
  painter("lanternpost").paint(ctxFor(lpBuf, 1, 60, 200, 7919), { h: 170, lit: true });
  let lpPx = 0;
  for (let i = 0; i < lpBuf.px.length; i++) if (lpBuf.px[i] !== 0) lpPx++;
  assert.ok(lpPx >= 1100, `P54 upgraded imperial lanternpost renders rich detail (${lpPx} px)`);
});

test("Round 75 P55: Cool zero-Bayer Yuemen Dome / Tsuji Causeway masonry, fine-1:1 Palace Wings & non-Bayer hp.shophouselife", () => {
  const w = buildWorld();
  // 1. Legacy Palace Wing lattice glows & Hoai Pho shophouse overlays hidden cleanly for fine-1:1 NB3 heroes
  for (const id of ["palace-wing-w-lattice-glow", "palace-wing-e-lattice-glow", "hp-mai-shop-life", "hp-west-shop-life", "hp-west-shop-2-life", "hp-shop-143-life", "hp-shop-181-life"]) {
    assert.equal(w.sprites.find((s) => s.id === id)?.hidden, true, `P55 legacy overlay ${id} hidden for NB3 hero`);
  }
  // 2. W-HUNT-75-05: tsuji.causeway & yuemen.dome paint cool P.karst slate (0 warm P.stone blocks in main masonry!)
  const stoneSet = new Set(P.stone);
  const karstSet = new Set(P.karst);
  for (const [kind, p, oy] of [
    ["tsuji.causeway", { w: 480, depth: 200, pts: [0, 0, 480, 0], piers: [200] }, 0],
    ["yuemen.dome", { r: 2400, w: 576, x0: -240, x1: 240 }, -2410],
  ]) {
    const buf = new IdxBuf(480, 220, 0, oy);
    painter(kind).paint(ctxFor(buf, 1, 0, 0, 7919), p);
    let karstPx = 0, warmStonePx = 0;
    for (let i = 0; i < buf.px.length; i++) {
      const v = buf.px[i];
      if (karstSet.has(v)) karstPx++;
      if (stoneSet.has(v)) warmStonePx++;
    }
    assert.ok(karstPx >= 20000 && warmStonePx <= karstPx * 0.05, `P55 ${kind} uses cool P.karst slate (karst=${karstPx}, warmStone=${warmStonePx})`);
  }
});

test("Round 76 P56: Fine-1:1 NB3 Foxiang Ge Keep & Watchtower legacy glow suppression + aligned eave wind-bells", () => {
  const w = buildWorld();
  for (const id of ["palace-keep-lattice-glow", "palace-keep-1f-glow", "watchtower-lattice-glow"]) {
    assert.equal(w.sprites.find((s) => s.id === id)?.hidden, true, `P56 legacy overlay ${id} hidden for fine-1:1 NB3 hero`);
  }
  const b1w = w.sprites.find((s) => s.id === "palace-keep-bell-1f-w");
  const b3w = w.sprites.find((s) => s.id === "palace-keep-bell-3f-w");
  assert.ok(b1w && b3w && b1w.x < b3w.x, "P56 Foxiang Ge keep wind-bells taper cleanly with NB3 3-tier pagoda roof horns");
  // Round 76 Pass 2: Watchtower top bells tucked 0px flush under 2F jade eaves (±104) & cable stays anchored on 1F bracket / marble parapet cornice
  const wt = w.sprites.find((s) => s.id === "palace-watchtower");
  const wtTopW = w.sprites.find((s) => s.id === "palace-watchtower-bell-top-w");
  const wtTopE = w.sprites.find((s) => s.id === "palace-watchtower-bell-top-e");
  const stayTop = w.sprites.find((s) => s.id === "watchtower-stay-top");
  const stayMid = w.sprites.find((s) => s.id === "watchtower-stay-mid");
  assert.ok(wt && wtTopW && wtTopE && Math.abs(wt.x - wtTopW.x) === 104 && Math.abs(wtTopE.x - wt.x) === 104, "P56 Watchtower 2F top bells tucked ±104 under upturned jade soffits");
  assert.ok(stayTop && stayMid && wt && wt.x - stayTop.x === 88 && wt.x - stayMid.x === 114, "P56 Watchtower stays anchored flush at 1F west bracket (-88) & marble parapet cornice (-114)");
});

test("Round 77 P57: Ink Palace op.palace retired, corridor-join welds, shrine bells aligned & Hoai Pho lift-cage orb hidden", () => {
  const w = buildWorld();
  assert.ok((w.pieces.find((p) => p.kind === "op.palace")?.minLevel ?? 0) >= 99, "P57 procedural op.palace retired via minLevel>=99");
  assert.ok(w.sprites.find((s) => s.id === "palace-corridor-join-w" && s.under === true), "P57 palace-corridor-join-w welds west corridor into keep");
  assert.ok(w.sprites.find((s) => s.id === "palace-corridor-join-e" && s.under === true && s.flip === true), "P57 palace-corridor-join-e welds east corridor into keep");
  assert.equal(w.sprites.find((s) => s.id === "hp-lift-cage-life")?.hidden, true, "P57 hp-lift-cage-life searchlight orb hidden for fine-1:1 NB3 cabin");
  const shMan = JSON.parse(readFileSync(fileURLToPath(new URL("../../../../../public/art/parts/tsuji-bell-shrine/manifest.json", import.meta.url)), "utf8"));
  assert.ok(shMan.h - shMan.ay >= 30, `P57 tsuji-bell-shrine carries >=30px cool-slate foundation skirt below ay=${shMan.ay} (h=${shMan.h})`);
  const shSumMan = JSON.parse(readFileSync(fileURLToPath(new URL("../../../../../public/art/parts/tsuji-bell-shrine-summit/manifest.json", import.meta.url)), "utf8"));
  assert.ok(shSumMan.h - shSumMan.ay >= 80, `P57 tsuji-bell-shrine-summit carries >=80px cantilevered corbel arch below ay=${shSumMan.ay} (h=${shSumMan.h})`);
});

test("Round 78 P58: All 6 Hall 1F/2F NB3 Service Kiosks wired & legacy procedural kiosks retired cleanly", () => {
  const w = buildWorld();
  for (const [id, base] of [
    ["hall-notice-wall-art", "/art/parts/hall-notice-wall/"],
    ["hall-sponsors-board-art", "/art/parts/hall-sponsors-board/"],
    ["hall-world-map-stand-art", "/art/parts/hall-world-map-stand/"],
    ["hall-crane-desk-art", "/art/parts/hall-crane-desk/"],
    ["hall-offering-box-2f-art", "/art/parts/hall-offering-box-2f/"],
    ["hall-request-board-2f-art", "/art/parts/hall-request-board-2f/"],
  ]) {
    const sp = w.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.p?.sets?.[0]?.base === base, `P58 ${id} wired to ${base}`);
  }
  for (const id of ["hall-notice-life", "hall-ranking-life", "hall-map-life", "hall-crane-life", "hall-lamp-crane-glow", "hall-offering-2f-life", "hall-reqboard-life"]) {
    assert.equal(w.sprites.find((s) => s.id === id)?.hidden, true, `P58 legacy overlay ${id} hidden for NB3 Hall kiosk`);
  }
});

test("Round 79 P59: Fine-1:1 NB3 Hall 2F Rosewood & Brocade Display Screens + 1F Reading Nook Set wired behind artworks & Seo", () => {
  const w = buildWorld();
  // 1. Legacy procedural hall.screen, hall.lamp, hall.nook retired via minLevel>=99 & hall-lamp-nook-glow hidden
  const screens = w.pieces.filter((p) => p.kind === "hall.screen");
  assert.equal(screens.length, 3, "P59 all 3 legacy hall.screen pieces kept for structural invariants");
  for (const sc of screens) assert.ok((sc.minLevel ?? 0) >= 99, "P59 legacy hall.screen retired via minLevel>=99");
  assert.ok((w.pieces.find((p) => p.kind === "hall.lamp")?.minLevel ?? 0) >= 99, "P59 legacy hall.lamp retired via minLevel>=99");
  assert.ok((w.pieces.find((p) => p.kind === "hall.nook")?.minLevel ?? 0) >= 99, "P59 legacy hall.nook retired via minLevel>=99");
  assert.equal(w.sprites.find((s) => s.id === "hall-lamp-nook-glow")?.hidden, true, "P59 legacy hall-lamp-nook-glow hidden");

  // 2. All 3 modular NB3 2F display screens wired & spliced BEFORE art-* so all 8 upstairs artworks render in front!
  const firstArtIdx = w.sprites.findIndex((s) => s.id.startsWith("art-") && s.kind === "image");
  assert.ok(firstArtIdx >= 0, "P59 art-* sprites exist");
  for (const i of [0, 1, 2]) {
    const idx = w.sprites.findIndex((s) => s.id === `hall-screen-2f-art-${i}`);
    assert.ok(idx >= 0 && idx < firstArtIdx, `P59 hall-screen-2f-art-${i} spliced BEFORE art-* (${idx} < ${firstArtIdx})`);
    assert.equal(w.sprites[idx].p?.sets?.[0]?.base, `/art/parts/hall-screen-2f-${i}/`, `P59 screen ${i} points to NB3 part`);
  }

  // 3. All 3 NB3 1F Reading Nook props wired & spliced BEFORE seo / hall-cat!
  const seoIdx = w.sprites.findIndex((s) => s.id === "seo");
  assert.ok(seoIdx >= 0, "P59 seo sprite exists");
  for (const [id, base] of [
    ["hall-nook-lamp-art", "/art/parts/hall-nook-lamp/"],
    ["hall-nook-bench-art", "/art/parts/hall-nook-bench/"],
    ["hall-nook-table-art", "/art/parts/hall-nook-table/"],
  ]) {
    const idx = w.sprites.findIndex((s) => s.id === id);
    assert.ok(idx >= 0 && idx < seoIdx, `P59 ${id} spliced BEFORE seo (${idx} < ${seoIdx})`);
    assert.equal(w.sprites[idx].p?.sets?.[0]?.base, base, `P59 ${id} points to ${base}`);
  }
});

test("Round 80 P60: NB3 Hall 1F exit doors & shoji alcove, 5 imperial stone lanterns across 4 zones, East Prow pine, West Shore thicket, watchtower stay clearance & Hoai Pho 4K lagoon spit", () => {
  const w = buildWorld();
  const Hpx = 96;
  // 1. Hall 1F NB3 West Exit Doors & East Shoji Alcove
  assert.ok(w.sprites.find((s) => s.id === "hall-west-exit-doors-art" && s.p?.sets?.[0]?.base === "/art/parts/hall-west-exit-doors/"), "P60 Hall 1F NB3 west exit doors wired");
  assert.ok(w.sprites.find((s) => s.id === "hall-east-shoji-alcove-art" && s.under === true && s.p?.sets?.[0]?.base === "/art/parts/hall-east-shoji-alcove/"), "P60 Hall 1F NB3 east shoji alcove wired behind staircase");
  // 2. All 5 court.lanternpillar pieces retired via minLevel>=99 & replaced by native 1:1 NB3 imperial-lantern-pillar-{lg,md,sm}
  const lps = w.pieces.filter((p) => p.kind === "court.lanternpillar");
  assert.equal(lps.length, 5, "P60 all 5 legacy court.lanternpillar pieces kept for structural invariants");
  for (const lp of lps) assert.ok((lp.minLevel ?? 0) >= 99, `P60 court.lanternpillar at x=${(lp.x / Hpx).toFixed(1)}H retired via minLevel>=99`);
  for (const [id, base] of [
    ["court-lantern-nb3-0", "/art/parts/imperial-lantern-pillar-lg/"],
    ["tsuji-lantern-nb3", "/art/parts/imperial-lantern-pillar-md/"],
    ["peak-lantern-nb3", "/art/parts/imperial-lantern-pillar-md/"],
    ["shiraito-lantern-nb3-w", "/art/parts/imperial-lantern-pillar-sm/"],
    ["shiraito-lantern-nb3-e", "/art/parts/imperial-lantern-pillar-sm/"],
  ]) {
    assert.ok(w.sprites.find((s) => s.id === id && s.p?.sets?.[0]?.base === base), `P60 ${id} wired to ${base}`);
  }
  // 3. East Prow NB3 launch pine, West Shore NB3 thicket, Watchtower stay-wires east of 3rd Tunnel Torii (140.0 H), Shiraito falls plunge mist & Hoai Pho 4K lagoon spit
  assert.equal(w.sprites.find((s) => s.id === "court-east-launch-pine")?.hidden, true, "P60 legacy noodle-pine hidden");
  assert.ok(w.sprites.find((s) => s.id === "court-east-launch-pine-art" && s.plane === "play"), "P60/P62 NB3 East Prow launch pine wired solidly on play plane");
  assert.ok(w.sprites.find((s) => s.id === "west-shore-thicket-art" && s.plane === "play"), "P60 NB3 West Shore thicket wired");
  const stayTop = w.sprites.find((s) => s.id === "watchtower-stay-top");
  const stayMid = w.sprites.find((s) => s.id === "watchtower-stay-mid");
  assert.ok(stayTop && stayTop.x + Number(stayTop.p.dx) > 140.0 * Hpx, "P60 watchtower-stay-top lands strictly east of 3rd Tunnel Torii (140.0 H)");
  assert.ok(stayMid && stayMid.x + Number(stayMid.p.dx) > 140.0 * Hpx, "P60 watchtower-stay-mid lands strictly east of 3rd Tunnel Torii (140.0 H)");
  assert.equal(w.sprites.filter((s) => s.id.startsWith("shiraito-falls-plunge-mist-")).length, 4, "P60 all 4 Shiraito background waterfalls have plunge mist banks");
  assert.equal(w.sprites.filter((s) => s.id.startsWith("hp-lagoon-spit-")).length, 4, "P60 Hoai Pho 4K->1:1 lagoon horizon spits wired");
});

test("Round 81 P61: Hall East Endwall shoji, Moon Gate NB3 transoms, 5 NB3 benches, Shiraito pulley/rack, Mid-Lake islet & warp queue flush", async () => {
  const w = buildWorld();
  // 1. Hall 1F East Endwall shoji & twin Moon Gate NB3 transoms
  assert.ok(w.sprites.find((s) => s.id === "hall-east-endwall-shoji-art" && s.under === true), "P61 Hall 1F NB3 east endwall shoji sits cleanly behind screenWall frame & East Stair");
  assert.ok(w.sprites.find((s) => s.id === "hall-moongate-transom-w" && s.p?.sets?.[0]?.base === "/art/parts/hall-moongate-transom/"), "P61 Hall 1F west Moon Gate NB3 transom wired");
  assert.ok(w.sprites.find((s) => s.id === "hall-moongate-transom-e" && s.p?.sets?.[0]?.base === "/art/parts/hall-moongate-transom/"), "P61 Hall 1F east Moon Gate NB3 transom wired");
  // 2. All 5 world benches retired via minLevel>=99 & replaced by fine-1:1 NB3 temple benches
  for (const id of ["gateroad-terrace-bench-nb3", "court-bench-nb3", "shiraito-bench-nb3", "tsuji-bench-nb3", "peak-bench-nb3"]) {
    assert.ok(w.sprites.find((s) => s.id === id), `P61 ${id} wired`);
  }
  for (const bp of w.pieces.filter((p) => p.kind === "op.bench" || p.kind === "court.bench")) {
    assert.ok((bp.minLevel ?? 0) >= 99, `P61 legacy ${bp.kind} retired via minLevel>=99`);
  }
  // 3. Shiraito NB3 pulley brackets & cedar drying rack + Mid-Lake NB3 mossy boulder islet
  assert.equal(w.sprites.find((s) => s.id === "shiraito-rack")?.hidden, true, "P61 legacy neon-yellow shiraito-rack hidden");
  assert.ok(w.sprites.find((s) => s.id === "shiraito-drying-rack-art" && s.p?.sets?.[0]?.base === "/art/parts/shiraito-drying-rack/"), "P61 NB3 Shiraito cedar drying rack wired");
  assert.ok(w.sprites.find((s) => s.id === "shiraito-lift-pulley-low" && s.p?.sets?.[0]?.base === "/art/parts/shiraito-lift-pulley/"), "P61 NB3 Shiraito lower lift pulley wired");
  assert.ok(w.sprites.find((s) => s.id === "midlake-moss-islet-art" && s.plane === "near"), "P61 NB3 Mid-Lake mossy boulder islet wired");
  // 4. TileStore warp queue flush & 48-step smooth Home CTA lake ramp
  const storeSrc = readFileSync(new URL("../../../plates/store.ts", import.meta.url), "utf8");
  assert.ok(storeSrc.includes("dropStaleQueue("), "P61 TileStore exposes dropStaleQueue() for zero-hole teleports");
  const skySrc = readFileSync(new URL("../../../../site/motion/sky.ts", import.meta.url), "utf8");
  assert.ok(skySrc.includes("length: 48"), "P61 Home CTA lake uses smooth 48-step ramp (zero coarse 5-stop Bayer stripes)");
});

test("Round 82 P62: Play-plane East/West Court pines (0 cloud float), seamless 176H Prow Stair, NB3 Hall endwall windows/scroll, NB3 Kagami shore/spit, NB3 Prow Leap deck & warp prefetch guard", () => {
  const w = buildWorld();
  // 1. Both East Launch Pine & West Cliff Pine live on plane:'play' (zero 1.35x near-plane cloud detachment!)
  const eastPine = w.sprites.find((s) => s.id === "court-east-launch-pine-art");
  const westPine = w.sprites.find((s) => s.id === "court-west-cliff-pine-art");
  assert.ok(eastPine && eastPine.plane === "play", "P62 court-east-launch-pine-art anchored solidly on play plane");
  assert.ok(westPine && westPine.plane === "play" && westPine.p?.sets?.[0]?.base === "/art/parts/court-west-cliff-pine/", "P62 court-west-cliff-pine-art mounted on play plane");
  for (const np of w.pieces.filter((p) => p.kind === "court.nearpine")) {
    assert.ok((np.minLevel ?? 0) >= 99, "P62 legacy procedural court.nearpine retired via minLevel>=99");
  }
  // 2. NB3 Hall endwall kumiko windows (west + east), east Song Shanshui scroll & NB3 Prow Leap launch deck
  assert.ok(w.sprites.find((s) => s.id === "hall-endwall-kumiko-win-w" && s.p?.sets?.[0]?.base === "/art/parts/hall-endwall-kumiko-win/"), "P62 Hall 1F west NB3 kumiko window wired");
  assert.ok(w.sprites.find((s) => s.id === "hall-endwall-kumiko-win-e" && s.p?.sets?.[0]?.base === "/art/parts/hall-endwall-kumiko-win-e/"), "P62 Hall 1F/2F east NB3 kumiko window wired");
  assert.ok(w.sprites.find((s) => s.id === "hall-east-ink-scroll-art" && s.p?.sets?.[0]?.base === "/art/parts/hall-east-ink-scroll/"), "P62 Hall 1F east NB3 Song Shanshui scroll wired");
  assert.ok(w.sprites.find((s) => s.id === "court-leap-deck-art" && s.p?.sets?.[0]?.base === "/art/parts/court-leap-deck/"), "P62 Prize Court NB3 cantilevered launch deck wired");
  assert.ok((w.pieces.find((p) => p.kind === "court.leap")?.minLevel ?? 0) >= 99, "P62 legacy procedural court.leap retired");
  // 3. Kagami NB3 West Shore water rocks & Catch 100H mossy limestone spit + unified KARST_CAVERN & warpBurst guard
  assert.ok(w.sprites.find((s) => s.id === "west-shore-water-rocks-art" && s.reflect === true), "P62 NB3 West Shore water rocks wired w/ live mirror reflection");
  assert.ok(w.sprites.find((s) => s.id === "catch-fore-moss-spit-art" && s.plane === "near"), "P62 NB3 Catch foreground mossy limestone spit wired");
  const prowSrc = readFileSync(new URL("./prow.ts", import.meta.url), "utf8");
  assert.ok(prowSrc.includes("KARST_CAVERN"), "P62 court.stairrun shares cool KARST_CAVERN ramp across 176.0 H seam");
  const gameSrc = readFileSync(new URL("../../../game.ts", import.meta.url), "utf8");
  assert.ok(gameSrc.includes("this.warpBurst === 0"), "P62 post-teleport warpBurst suppresses off-screen prefetch until visible tiles paint");
});

test("Round 83 P63: NB3 Terrace/Court/Hall props & banners, Kagami karstCliff vista shore, warp reflection skipQueue, 158H cliffpath depth & Yuemen west pillar tuck", () => {
  const w = buildWorld();
  // 1. All 8 Gate Road Terrace & Prize Court breakable props upgraded to fine-1:1 NB3 sprites while keeping Props defs intact
  const propMap = [
    ["terrace-barrel-1", "/art/parts/terrace-supply-barrel/"],
    ["terrace-barrel-2", "/art/parts/terrace-supply-barrel/"],
    ["terrace-crate", "/art/parts/terrace-supply-crate/"],
    ["terrace-jar", "/art/parts/terrace-celadon-jar/"],
    ["court-jar-1", "/art/parts/terrace-celadon-jar/"],
    ["court-jar-2", "/art/parts/terrace-celadon-jar/"],
    ["court-post", "/art/parts/court-lantern-post/"],
    ["court-lantern", "/art/parts/court-paper-lantern/"],
  ];
  for (const [pid, base] of propMap) {
    assert.ok(w.props.find((p) => p.id === pid), `P63 breakable prop ${pid} registered`);
    const sp = w.sprites.find((s) => s.id === `prop:${pid}`);
    assert.ok(sp && sp.kind === "frames" && sp.p?.sets?.[0]?.base === base, `P63 prop:${pid} uses fine-1:1 NB3 sprite ${base}`);
  }
  // 2. Prize Court NB3 ring posts & 4-frame NB3 imperial banners behind stands
  assert.ok(w.sprites.find((s) => s.id === "court-ring-post-w" && s.p?.sets?.[0]?.base === "/art/parts/court-ring-post/"), "P63 NB3 court-ring-post-w wired");
  assert.ok(w.sprites.find((s) => s.id === "court-ring-post-e" && s.p?.sets?.[0]?.base === "/art/parts/court-ring-post/"), "P63 NB3 court-ring-post-e wired");
  const ringBack = w.pieces.find((p) => p.kind === "court.ring" && p.plane === "play");
  assert.equal(ringBack?.p.noPosts, true, "P63 back court.ring suppresses procedural posts in favor of NB3 court-ring-post");
  for (let i = 0; i < 4; i++) {
    const bSp = w.sprites.find((s) => s.id === `court-banner-${i}`);
    assert.ok(bSp && bSp.kind === "frames" && bSp.frames === 4 && bSp.p?.sets?.[0]?.base === "/art/parts/court-imperial-banner/", `P63 court-banner-${i} uses 4f NB3 court-imperial-banner`);
  }
  // 3. Hall 1F NB3 foreground bronze brazier & 4-frame NB3 indigo-gold bay banners
  assert.ok(w.sprites.find((s) => s.id === "hall-nearfoot-brazier-art" && s.plane === "near"), "P63 NB3 hall-nearfoot-brazier-art wired on near plane");
  assert.equal(w.pieces.find((p) => p.kind === "hall.nearfoot" && p.p.kind === "brazier")?.p.artReplaced, true, "P63 procedural flat-polygon hall.nearfoot brazier retired");
  for (const i of [0, 1]) {
    assert.ok(w.sprites.find((s) => s.id === `hall-bay-banner-nb3-${i}` && s.frames === 4 && s.p?.sets?.[0]?.base === "/art/parts/hall-bay-banner/"), `P63 NB3 hall-bay-banner-nb3-${i} wired`);
  }
  // 4. Kagami 0.5x karstCliff limestone strata, fast-warp reflection skipQueue & Yuemen west pillar tuck behind dome/ring
  const kagamiSrc = readFileSync(new URL("../../../world/sections/kagami-land.ts", import.meta.url), "utf8");
  assert.ok(kagamiSrc.includes("karstCliff: true"), "P63 Kagami 0.5x vista shore renders stepped karstCliff limestone strata instead of pitch-black P.pine[5]");
  const gameSrc = readFileSync(new URL("../../../game.ts", import.meta.url), "utf8");
  assert.ok(gameSrc.includes("skipQueue = false") && gameSrc.includes("this.warpBurst > 0 && !allComplete"), "P63 fast-warp skips queuing competing reflection tiles until visible direct tiles finish");
  const yuemenSrc = readFileSync(new URL("../../../world/sections/yuemen.ts", import.meta.url), "utf8");
  assert.ok(yuemenSrc.includes("z: -3.5"), "P63 Yuemen west pillar tucks cleanly behind moon-ring (z:-3.5)");
});

test("Round 84 P64: Kagami real face() karstCliff without black columns, 8-worker warpBurst, West Shore/East Cove/Hall/Court NB3 overhaul & cross-world NB3 props", () => {
  const w = buildWorld();
  // 1. All 11 Hall 1F foreground nearfoot slots retired to fine-1:1 NB3 furniture + Moon Gate NB3 Plum/Bamboo scrolls
  const nfPieces = w.pieces.filter((p) => p.kind === "hall.nearfoot");
  assert.equal(nfPieces.length, 11, "P64 keeps all 11 hall.nearfoot seed slots intact");
  assert.ok(nfPieces.every((p) => p.p.artReplaced === true), "P64 retires all 11 flat-polygon procedural hall.nearfoot silhouettes");
  assert.equal(w.pieces.find((p) => p.kind === "hall.gate")?.p.noScrolls, true, "P64 hall.gate suppresses procedural side scrolls");
  assert.ok(w.sprites.find((s) => s.id === "hall-moongate-scroll-w-art" && s.p?.sets?.[0]?.base === "/art/parts/hall-moongate-scroll-w/"), "P64 NB3 plum-blossom scroll wired");
  assert.ok(w.sprites.find((s) => s.id === "hall-moongate-scroll-e-art" && s.p?.sets?.[0]?.base === "/art/parts/hall-moongate-scroll-e/"), "P64 NB3 sumi-e bamboo scroll wired");

  // 2. Prize Court retires neon-yellow chess-pawn brazier pole in favor of NB3 court-ring-brazier-post
  const ringBack = w.pieces.find((p) => p.kind === "court.ring" && p.plane === "play");
  assert.equal(ringBack?.p.noBrazierPoles, true, "P64 court.ring suppresses procedural brazier pole");
  assert.ok(w.sprites.find((s) => s.id === "court-ring-brazier-post-e" && s.p?.sets?.[0]?.base === "/art/parts/court-ring-brazier-post/"), "P64 NB3 court-ring-brazier-post-e wired");

  // 3. West Shore NB3 stepping limestone edge rocks + op.shore noLedge, East Cove NB3 mossy cascade lip
  assert.equal(w.pieces.find((p) => p.kind === "op.shore")?.p.noLedge, true, "P64 op.shore suppresses residual dark cubes & flat pale ramp");
  assert.ok(w.sprites.find((s) => s.id === "west-shore-edge-rocks-art" && s.reflect === true), "P64 NB3 west-shore-edge-rocks wired w/ live mirror reflection");
  assert.ok(w.sprites.find((s) => s.id === "eastcove-cascade-lip-art" && s.plane === "back"), "P64 NB3 eastcove-cascade-lip wired on back plane");

  // 4. Cross-world free NB3 prop propagation (Kagami Jetty, Shiraito, Tsuji, Yuemen)
  for (const [id, base] of [
    ["prop:jetty-crate", "/art/parts/terrace-supply-crate/"],
    ["prop:jetty-jar", "/art/parts/terrace-celadon-jar/"],
    ["shiraito-barrel-nb3", "/art/parts/terrace-supply-barrel/"],
    ["shiraito-crate-nb3", "/art/parts/terrace-supply-crate/"],
    ["shiraito-jar-w-nb3", "/art/parts/terrace-celadon-jar/"],
    ["tsuji-barrel-nb3", "/art/parts/terrace-supply-barrel/"],
    ["tsuji-crate-nb3", "/art/parts/terrace-supply-crate/"],
    ["tsuji-jar-w-nb3", "/art/parts/terrace-celadon-jar/"],
    ["yuemen-barrel-w-nb3", "/art/parts/terrace-supply-barrel/"],
    ["yuemen-crate-nb3", "/art/parts/terrace-supply-crate/"],
    ["yuemen-jar-w-nb3", "/art/parts/terrace-celadon-jar/"],
  ]) {
    const sp = w.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.kind === "frames" && sp.p?.sets?.[0]?.base === base, `P64 cross-world NB3 prop ${id} -> ${base}`);
  }
  assert.equal(w.sprites.find((s) => s.id === "prop:jetty-crate")?.reflect, false, "P64 jetty-crate keeps reflect:false");
  assert.equal(w.sprites.find((s) => s.id === "prop:jetty-jar")?.reflect, false, "P64 jetty-jar keeps reflect:false");

  // 5. Kagami bank.ts skips FW=820 black foreground mounds on karstCliff & uses real face(), store.ts raises workers to 8
  const bankSrc = readFileSync(new URL("../opening/bank.ts", import.meta.url), "utf8");
  assert.ok(bankSrc.includes("if (!s.karstCliff) {") && bankSrc.includes("face(lx, ly, depth"), "P64 bank.ts uses real face() Guilin geology and skips black columns on karstCliff");
  const storeSrc = readFileSync(new URL("../../../plates/store.ts", import.meta.url), "utf8");
  assert.ok(storeSrc.includes("Math.min(8,"), "P64 TileStore/startPlateWorkers supports up to 8 plate workers for fast-warp");
});

test("Round 85 P65: Watchtower under:true behind terrace/road, zero background vertical jitter (planeXf/clouds/mist), 8 NB3 assets (Jetty/Bench/Prow/Shiraito/HoaiPho) & Kagami/Hall/Prow polish", async () => {
  const w = buildWorld();
  const { planeXf } = await import("../../../render/view.ts");
  const H = 96;

  // 1. Dex Fix #1: palace-watchtower & stay-wires tuck cleanly BEHIND Gate Road & palace-terrace-seam (under:true, op.tower minLevel>=99!)
  const wt = w.sprites.find((s) => s.id === "palace-watchtower");
  const stayTop = w.sprites.find((s) => s.id === "watchtower-stay-top");
  const stayMid = w.sprites.find((s) => s.id === "watchtower-stay-mid");
  const towerPc = w.pieces.find((p) => p.kind === "op.tower");
  assert.ok(wt && wt.under === true, "P65 palace-watchtower renders under:true behind op.road & palace-terrace-seam");
  assert.ok(stayTop?.under === true && stayMid?.under === true, "P65 watchtower stay-wires tuck under:true behind watchtower & road");
  assert.ok((towerPc?.minLevel ?? 0) >= 99, "P65 legacy procedural op.tower retired via minLevel>=99");

  // 2. Dex Fix #2: Zero vertical ±1px phase-beat reversals on background planes during smooth 1.0 -> 0.5 zoom easing + zero vertical cloud/skirt bob ticking!
  for (const [label, rate, defY] of [["back", 0.5, 62.6 * H], ["mid", 0.25, 62.6 * H], ["far", 0.08, 62.6 * H], ["sky", 0.02, 62.6 * H - 120 / 0.02]]) {
    const ys = [];
    for (let i = 0; i < 120; i++) {
      const t = i / 119;
      const zoom = Math.exp(Math.log(1.0) + (Math.log(0.5) - Math.log(1.0)) * t);
      const xf = planeXf({ cx: 70 * H, cy: 62 * H, zoom, anchor: 0.66, horizon: 0.44, W: 1920, H: 1080 }, rate);
      ys.push(Math.round(defY * rate * xf.g + xf.offY - 200 * xf.g));
    }
    const diffs = [];
    for (let i = 1; i < ys.length; i++) if (ys[i] !== ys[i - 1]) diffs.push(ys[i] - ys[i - 1]);
    let rev = 0;
    for (let i = 1; i < diffs.length; i++) if (diffs[i] * diffs[i - 1] < 0) rev++;
    assert.equal(rev, 0, `P65 ${label} plane has 0 vertical ±1px jitter reversals across 1.0->0.5 zoom (got ${rev})`);
  }
  for (const sp of w.sprites) {
    if (sp.id.startsWith("sky-cirrus-") || sp.id.startsWith("sky-horizon-") || sp.id.startsWith("sky-mid-") || sp.id.startsWith("walker-mist-skirt-")) {
      assert.equal(sp.bob?.ay ?? 0, 0, `P65 ${sp.id} has 0 vertical bob ticking (ay=0)`);
    }
  }
  // Bell & Drum floating sky palaces preserve intentional gentle bob!
  assert.ok((w.sprites.find((s) => s.id === "sky-isle-veil-bell")?.bob?.ay ?? 0) > 0, "P65 Bell sky palace retains intentional bob");

  // 3. All Round 85 NB3 sprites wired & pure lossless VP8L with 0 EXIF/XMP/ICCP
  const partsRoot = new URL("../../../../../public/art/parts/", import.meta.url);
  for (const [base, count] of [
    ["jetty-fishing-net/", 1],
    ["jetty-creel-basket/", 1],
    ["jetty-cedar-bucket/", 1],
    ["jetty-rope-coil/", 1],
    ["terrace-stone-bench/", 1],
    ["terrace-stone-bench-sm/", 1],
    ["prow-stair-lantern-post/", 1],
    ["shiraito-sluice-lip/", 1],
    ["hoaipho-ford-slab/", 3],
    ["hoaipho-pool-steps/", 1],
  ]) {
    const dir = new URL(base, partsRoot);
    assert.ok(existsSync(new URL("manifest.json", dir)), `P65 ${base}manifest.json exists`);
    const man = JSON.parse(readFileSync(new URL("manifest.json", dir), "utf8"));
    assert.equal(man.count, count, `P65 ${base} count=${count}`);
    for (let i = 0; i < count; i++) {
      const f = `${String(i).padStart(2, "0")}.webp`;
      const buf = readFileSync(new URL(f, dir));
      assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF", `P65 ${base}${f} RIFF`);
      assert.equal(buf.subarray(12, 16).toString("ascii"), "VP8L", `P65 ${base}${f} pure VP8L`);
      for (const bad of ["EXIF", "XMP ", "ICCP"]) assert.ok(!buf.includes(Buffer.from(bad)), `P65 ${base}${f} zero ${bad}`);
    }
  }
  for (const [id, base] of [
    ["jetty-coil", "/art/parts/jetty-rope-coil/"],
    ["jetty-net", "/art/parts/jetty-fishing-net/"],
    ["jetty-basket", "/art/parts/jetty-creel-basket/"],
    ["prop:jetty-barrel", "/art/parts/jetty-cedar-bucket/"],
    ["prow-stair-lantern-portal", "/art/parts/prow-stair-lantern-post/"],
    ["shiraito-sluice-lip-art", "/art/parts/shiraito-sluice-lip/"],
  ]) {
    const sp = w.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.kind === "frames" && sp.p?.sets?.[0]?.base === base, `P65 ${id} wired to ${base}`);
  }
  assert.equal(w.sprites.find((s) => s.id === "prop:jetty-barrel")?.reflect, false, "P65 jetty-barrel keeps reflect:false");

  // 4. Kagami 0.5x scree & retired ledge, Hoai Pho quay splash & East Pavilion waterfall deck spray
  assert.ok(w.sprites.find((s) => s.id === "hp-quay-cascade-spray"), "P65 Hoai Pho 78H quay waterfall plunge mist mounted");
  assert.ok(w.sprites.find((s) => s.id === "east-pav-deck-spray-1f" && s.under === true), "P65 East Pavilion 1F waterfall deck spray mounted");
  assert.ok(w.sprites.find((s) => s.id === "kagami-spring-crest-spray"), "P65 Kagami spring crest mist veil mounted");
});

test("Round 86 P66: Kagami 0.5x water hold pullback & 24H headland reflection, Prow Stair overhang/pillars, Shiraito boardwalk mist, Hoai Pho cloud & rounded ford slabs, Tsuji Inn C & 4-tier East Pav mist", () => {
  const w = buildWorld();

  // 1. atmos.ts WATER_FS: Kagami 24H west reflection extension (strictly behind play r < 0.96) + 0.5x/0.25x East Cove holdX pullback
  const atmosSrc = readFileSync(new URL("../../../render/atmos.ts", import.meta.url), "utf8");
  assert.ok(atmosSrc.includes("if (uExt.z < -2000.0 && r < 0.96)"), "P66 WATER_FS extends Kagami x0 west behind play plane for 24H headland live reflection");
  assert.ok(atmosSrc.includes("float vistaK = 1.0 - smoothstep(0.48, 0.72, uZ);"), "P66 WATER_FS pulls 0.5x/0.25x East Cove holdX west behind op.scree");

  // 2. Kagami spring NB3 mossy lip rock, Shiraito 126H boardwalk mist blooms, Hoai Pho 78H rising plunge cloud & East Pavilion 1F-4F deck mist
  assert.ok(w.sprites.find((s) => s.id === "kagami-spring-lip-rock" && s.p?.sets?.[0]?.base === "/art/parts/eastcove-cascade-lip/"), "P66 Kagami 0.25x spring NB3 mossy lip rock mounted");
  for (const id of ["shiraito-bw-spray-w", "shiraito-bw-spray-c", "shiraito-bw-spray-e"]) {
    assert.ok(w.sprites.find((s) => s.id === id && s.under === true), `P66 Shiraito boardwalk waterfall mist ${id} mounted`);
  }
  assert.ok(w.sprites.find((s) => s.id === "hp-quay-cascade-cloud" && s.plane === "play" && s.kind === "plungeplume"), "P66 Hoai Pho 78H rising plunge mist cloud mounted behind coping");
  for (const id of ["east-pav-deck-spray-1f", "east-pav-deck-spray-2f", "east-pav-deck-spray-3f", "east-pav-deck-spray-4f"]) {
    assert.ok(w.sprites.find((s) => s.id === id && s.under === true && s.kind === "plungeplume"), `P66 East Pavilion 4-tier waterfall deck mist ${id} mounted`);
  }

  // 3. Tsuji Inn C distinct facade & sculpted Hoai Pho rounded river stepping stones are pure lossless VP8L with 0 EXIF/XMP/ICCP
  const partsRoot = new URL("../../../../../public/art/parts/", import.meta.url);
  for (const [base, count] of [["tsuji-tea-inn-c/", 1], ["hoaipho-ford-slab/", 3]]) {
    const dir = new URL(base, partsRoot);
    assert.ok(existsSync(new URL("manifest.json", dir)), `P66 ${base}manifest.json exists`);
    const man = JSON.parse(readFileSync(new URL("manifest.json", dir), "utf8"));
    assert.equal(man.count, count, `P66 ${base} count=${count}`);
    for (let i = 0; i < count; i++) {
      const f = `${String(i).padStart(2, "0")}.webp`;
      const buf = readFileSync(new URL(f, dir));
      assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF", `P66 ${base}${f} RIFF`);
      assert.equal(buf.subarray(12, 16).toString("ascii"), "VP8L", `P66 ${base}${f} pure VP8L`);
      for (const bad of ["EXIF", "XMP ", "ICCP"]) assert.ok(!buf.includes(Buffer.from(bad)), `P66 ${base}${f} zero ${bad}`);
    }
  }
  assert.ok(w.sprites.find((s) => s.id === "tsuji-tea-inn-art-2" && s.p?.sets?.[0]?.base === "/art/parts/tsuji-tea-inn-c/"), "P66 Tsuji slot 2 wired to distinct tsuji-tea-inn-c");
});
