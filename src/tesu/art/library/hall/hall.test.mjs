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
import { existsSync } from "node:fs";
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
