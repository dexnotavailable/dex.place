// World effects as pixel sprite animations (lane C 10-19; lanes/engine/EFFECTS-CONTRACT.md): fx.json's rules, the
// player's clock, and every shipped effect checked against the contract.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { checkFxDrawing, fxCells, FX_CELL, FX_FLOOR, FX_GONE, FX_MAX_LIVE, FX_POUR, FX_STRIP, FX_VOID, FxClock, fxClipRows, fxErodeKeep, fxFade, fxFrameAt, FxGround, fxGroundClip, fxGroundEnds, fxGroundStrips, fxMergeLifts, FxWalk, validateFx } from "./fx/contract.ts";
import { Collision } from "./collide.ts";

const good = (o = {}) => ({
  id: "spark", stage: "pixel", px: 1, pivot: [12, 20], layer: "front", attach: "world",
  frames: [{ file: "f000.png", ticks: 2 }, { file: "f001.png", ticks: 3, off: [2, 0] }, { file: "f002.png", ticks: 1, opacity: 0.5 }],
  ...o,
});

test("fx contract: a finished effect validates, with defaults (layer front, attach world, reflect, one-shot)", () => {
  const d = validateFx(good(), "spark");
  assert.equal(d.layer, "front");
  assert.equal(d.attach, "world");
  assert.equal(d.reflect, true);
  assert.equal(d.loop, false);
  const m = validateFx({ id: "m", stage: "pixel", px: 1, pivot: [0, 0], frames: [{ file: "f000.png", ticks: 1 }] }, "m");
  assert.equal(m.layer, "front");
  assert.equal(m.attach, "world");
});

test("fx contract: wrong id, stage, px, pivot, layer, attach, frames are refused and named", () => {
  const bad = [
    [good({ id: "other" }), /folder/],
    [good({ stage: "h3" }), /stage/],
    [good({ px: 5 }), /her art px/],
    [good({ px: 1.5 }), /her art px/],
    [good({ px: 0 }), /her art px/],
    [good({ pivot: [1.5, 2] }), /pivot/],
    [good({ layer: "over" }), /layer/],
    [good({ attach: "blade" }), /attach/],
    [good({ frames: [] }), /no frames/],
    [good({ frames: [{ file: "a.png", ticks: 1 }] }), /fNNN/],
    [good({ frames: [{ file: "f000.png", ticks: 0 }] }), /ticks/],
    [good({ frames: [{ file: "f000.png", ticks: 1, opacity: 2 }] }), /opacity/],
  ];
  for (const [j, re] of bad) assert.throws(() => validateFx(j, "spark"), re);
  assert.throws(() => validateFx(good({ id: "Bad-Id" }), "Bad-Id"), /valid id/);
});

test("fx contract: a big world effect seen pulled out may be drawn at 2-4 art px a drawing px (rfinish 10-21)", () => {
  assert.equal(validateFx(good({ px: 2 }), "spark").px, 2);
  assert.equal(validateFx(good({ px: 4 }), "spark").px, 4);
  assert.equal(validateFx(good(), "spark").px, 1);
});

test("fx clock: a live effect can be moved, sped on and broken up (dithered out), its parts with it", () => {
  const core = validateFx(good({ id: "pall", with: ["pall_p1"], frames: [{ file: "f000.png", ticks: 100 }] }), "pall");
  const part = validateFx(good({ id: "pall_p1", frames: [{ file: "f000.png", ticks: 100 }] }), "pall_p1");
  const c = new FxClock(new Map([["pall", core], ["pall_p1", part]]));
  const h = c.play("pall", { x: 1, y: 2 });
  h.move(30, 40);
  assert.deepEqual(c.live.map((e) => [e.x, e.y]), [[30, 40], [30, 40]], "moved, its part too");
  h.speed(4);
  for (let i = 0; i < 5; i++) c.tick();
  assert.deepEqual(c.live.map((e) => e.t), [20, 20], "4 ticks a tick, one clock");
  h.speed(2.5);
  c.tick();
  c.tick();
  assert.deepEqual(c.live.map((e) => e.t), [25, 25], "a fractional rate keeps its remainder");
  h.fadeOut(4);
  assert.equal(fxFade(c.live[0]), 1);
  c.tick();
  assert.equal(fxFade(c.live[0]), 0.75, "dithering out");
  for (let i = 0; i < 3; i++) c.tick();
  assert.equal(c.live.length, 0, "gone when it has broken up, its part with it");
  assert.equal(h.alive, false);
  // a delay still counts down a tick a tick at any rate
  const d = c.play("pall_p1", { delay: 3 });
  d.speed(4);
  c.tick();
  assert.equal(c.live[0].t, -2);
});

test("ground effects wider than a step are cut at the ground under each part of them (rfinish 10-21)", () => {
  // level ground: one run, cut at the ground
  assert.deepEqual(fxGroundStrips(100, 64, 1, 1, () => 500), [[0, 64, 500]]);
  // a step up at x 132: the strips past it are cut 40 px higher (what is behind the step is hidden)
  const step = (x) => (x < 132 ? 500 : 460);
  assert.deepEqual(fxGroundStrips(100, 64, 1, 1, step), [[0, 32, 500], [32, 64, 460]]);
  // facing left the columns run the other way: column 0 is the cell's right edge
  assert.deepEqual(fxGroundStrips(163, 64, 1, -1, step), [[0, 32, 460], [32, 64, 500]]);
  // no ground near (a ledge): that strip is not cut
  assert.deepEqual(fxGroundStrips(100, 16, 2, 1, (x) => (x < 116 ? 500 : null)), [[0, 8, 500], [8, 16, null]]);
});

test("a draped piece's end where the ground stops tapers off down to the ground, not cut flat (rfinish round 4)", () => {
  // the ground stops at x 150 (a ledge): columns 0-49 over the ground, 50 on over the drop
  const g = (x) => (x < 150 ? 500 : null);
  const runs = fxGroundStrips(100, 96, 1, 1, g);
  const col = (c) => g(100 + c);
  assert.deepEqual(fxGroundEnds(runs, col), [[50, 1]], "the column it stops at, found inside its strip");
  // facing left: column 0 is the right edge; the ground under columns from 46 on
  const runsL = fxGroundStrips(195, 96, 1, -1, g);
  assert.deepEqual(fxGroundEnds(runsL, (c) => g(195 - c)), [[45, -1]]);
  // the same in a gap: both ends
  const gap = (x) => (x >= 130 && x < 170 ? null : 500);
  assert.equal(fxGroundEnds(fxGroundStrips(100, 96, 1, 1, gap), (c) => gap(100 + c)).length, 2);
  // level ground all the way: no ends
  assert.deepEqual(fxGroundEnds(fxGroundStrips(100, 96, 1, 1, () => 500), () => 500), []);
  // the keep (world px): whole away from the end, less and less toward it (a tapered end), nothing at or just past it
  const ends = [[150, 1]];
  assert.equal(fxErodeKeep(110, ends, 30, 8), 1);
  assert.equal(fxErodeKeep(150, ends, 30, 8), 0);
  assert.equal(fxErodeKeep(153, ends, 30, 8), 0);
  const ks = Array.from({ length: 30 }, (_, i) => fxErodeKeep(120.5 + i, ends, 30, 8));
  assert.ok(ks.every((k) => k > 0 && k < 1), "a tapered end over its length");
  assert.ok(ks[0] > 0.8 && ks[ks.length - 1] < 0.1, `from nearly whole down to the ground (${ks[0].toFixed(2)} .. ${ks[ks.length - 1].toFixed(2)})`);
  for (let i = 1; i < ks.length; i++) assert.ok(ks[i] < ks[i - 1] + 1e-9, "lower and lower toward the end");
  // the other way round (the ground from `at` on)
  assert.equal(fxErodeKeep(144, [[145, -1]], 30, 8), 0);
  assert.ok(fxErodeKeep(146.5, [[145, -1]], 30, 8) < 0.15 && fxErodeKeep(180, [[145, -1]], 30, 8) === 1);
  // a gap: past one end, on the ground again beyond the next, whole
  assert.equal(fxErodeKeep(220, [[150, 1], [190, -1]], 20, 8), 1);
  // draped strips lifted the same whole drawing px are drawn as one; over no ground they stay apart
  assert.deepEqual(fxMergeLifts([[0, 2, 500], [2, 4, 500.4], [4, 6, 501.5], [6, 8, null], [8, 10, null]], 500, 1), [[0, 4, 500], [4, 6, 501.5], [6, 8, null], [8, 10, null]]);
});

test("fx contract: drawings are hard pixels within the size limit", () => {
  const px = new Uint8Array(4 * 4 * 4);
  for (let i = 0; i < 16; i++) px[i * 4 + 3] = i % 2 ? 255 : 0;
  assert.deepEqual(checkFxDrawing(px, 4, 4, "f000.png"), []);
  px[3] = 128;
  assert.match(checkFxDrawing(px, 4, 4, "f000.png")[0], /half-transparent/);
  assert.deepEqual(checkFxDrawing(new Uint8Array(0), 4096, 4096, "f001.png"), [], "4096 a side is allowed (10-19 v2)");
  assert.match(checkFxDrawing(new Uint8Array(0), 5000, 10, "f001.png")[0], /over 4096 x 4096/);
});

test("fx cells: a big sparse drawing stores only its painted cells, trimmed; a repeated cell has one key", () => {
  const W = 3000, H = 1200, px = new Uint8Array(W * H * 4);
  const dot = (x, y, c) => { const i = (y * W + x) * 4; px[i] = c; px[i + 1] = 2; px[i + 2] = 3; px[i + 3] = 255; };
  // two identical 3 x 2 strokes in different cells, one different stroke, the rest empty
  for (const [ox, oy] of [[10, 10], [10 + 5 * FX_CELL, 3 * FX_CELL + 10]]) for (let y = 0; y < 2; y++) for (let x = 0; x < 3; x++) dot(ox + x, oy + y, 200);
  dot(2999, 1199, 7);
  const cells = fxCells(px, W, H);
  assert.equal(cells.length, 3);
  const [a, b, c] = cells;
  assert.deepEqual([a.x, a.y, a.w, a.h], [10, 10, 3, 2], "trimmed to the stroke");
  assert.equal(a.key, b.key, "the same pixels: stored once");
  assert.notEqual(a.key, c.key);
  assert.deepEqual([c.x, c.y, c.w, c.h], [2999, 1199, 1, 1]);
  assert.equal(cells.reduce((n, q) => n + q.w * q.h, 0), 13, "13 stored px for a 3000 x 1200 canvas");
});

test("fx parts: an effect's `with` parts start with it (same point, facing, delay, clock) and stop with it", () => {
  const core = validateFx(good({ id: "q_core", with: ["q_smoke"] }), "q_core");
  const smoke = validateFx(good({ id: "q_smoke", loop: true, layer: "back" }), "q_smoke");
  assert.throws(() => validateFx(good({ id: "q_core", with: ["q_core"] }), "q_core"), /with/);
  const c = new FxClock(new Map([["q_core", core], ["q_smoke", smoke]]));
  const h = c.play("q_core", { x: 5, y: 6, facing: -1, delay: 3 });
  assert.equal(c.live.length, 2);
  const [p0, p1] = c.live;
  assert.deepEqual([p1.def.id, p1.x, p1.y, p1.facing, p1.t, p1.layer], ["q_smoke", 5, 6, -1, p0.t, "back"]);
  for (let i = 0; i < 4; i++) { c.tick(); assert.equal(c.live[0].t, c.live[1].t, "one clock"); }
  h.stop();
  c.tick();
  assert.equal(c.live.length, 0, "the looping part stopped with it");
});

test("fx clock: a one-shot shows each drawing for its ticks, then is gone; a delay holds it back", () => {
  const def = validateFx(good(), "spark");
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((t) => fxFrameAt(def, t)), [0, 0, 1, 1, 1, 2, null]);
  const c = new FxClock(new Map([["spark", def]]));
  const h = c.play("spark", { x: 10, y: 20, facing: -1, delay: 2 });
  assert.equal(c.live.length, 1);
  assert.equal(c.live[0].facing, -1);
  assert.equal(c.live[0].t, -2);
  // 2 ticks of delay, then 6 ticks of drawings (t = 0 .. 5)
  for (let i = 0; i < 7; i++) c.tick();
  assert.equal(c.live.length, 1, "on its last drawing");
  assert.equal(fxFrameAt(def, c.live[0].t), 2);
  assert.equal(h.alive, true);
  c.tick();
  assert.equal(c.live.length, 0);
  assert.equal(h.alive, false);
});

test("fx clock: a loop runs until stopped; an unknown id is a dead handle; the oldest one-shot goes past the cap", () => {
  const loop = validateFx(good({ id: "smoke", loop: true }), "smoke");
  const one = validateFx(good(), "spark");
  const c = new FxClock(new Map([["smoke", loop], ["spark", one]]));
  const h = c.play("smoke", { attach: "her" });
  for (let i = 0; i < 100; i++) c.tick();
  assert.equal(c.live.length, 1);
  assert.equal(c.live[0].attach, "her");
  assert.equal(fxFrameAt(loop, 6), 0, "a loop wraps");
  h.stop();
  c.tick();
  assert.equal(c.live.length, 0);
  const dead = c.play("nope");
  assert.equal(dead.alive, false);
  assert.equal(c.live.length, 0);
  c.play("smoke");
  for (let i = 0; i < FX_MAX_LIVE + 5; i++) c.play("spark", { x: i });
  assert.equal(c.live.length, FX_MAX_LIVE);
  assert.ok(c.live.some((e) => e.def.id === "smoke"), "the loop stays; one-shots make room");
});

test("public/assets/fx holds only effects that pass the contract", () => {
  const dir = join(import.meta.dirname, "../../public/assets/fx");
  if (!existsSync(dir)) return;
  for (const id of readdirSync(dir)) {
    const f = join(dir, id, "fx.json");
    if (!existsSync(f)) continue;
    const def = validateFx(JSON.parse(readFileSync(f, "utf8")), id);
    for (const fr of def.frames) assert.ok(existsSync(join(dir, id, fr.file)), `${id}/${fr.file} is missing`);
  }
});

test("ground effects dip into the ground and stop at its line; hits in the air and impact frames are left whole", () => {
  const ids = ["dust_roll_", "ghost_blade_"];
  const floor = () => 500;
  // on the ground: cut at the floor; a hit in the air or an effect not on the list: not cut
  assert.equal(fxGroundClip("dust_roll_s", 10, 500, ids, floor), 500);
  assert.equal(fxGroundClip("ghost_blade_y0_t0", 10, 501.5, ids, floor), 500);
  assert.equal(fxGroundClip("dust_roll_s", 10, 440, ids, floor), null);
  assert.equal(fxGroundClip("q_cut", 10, 500, ids, floor), null);
  assert.equal(fxGroundClip("dust_roll_s", 10, 500, ids, null), null);
  assert.equal(fxGroundClip("dust_roll_s", 10, 500, ids, () => null), null);
  // spawned at her soleY (already dipped 2.64 world px): still on the ground
  assert.equal(fxGroundClip("dust_roll_s", 10, 502.64, ids, floor, 2.64), 500);
  assert.equal(fxGroundClip("dust_roll_s", 10, 502.64, ids, floor), null);
  // a ledge: the ground under the pivot is a floor far below (the effect played in the air past the edge): not cut
  const ledge = (x) => (x < 0 ? 500 : 900);
  assert.equal(fxGroundClip("dust_roll_s", -5, 500, ids, ledge), 500);
  assert.equal(fxGroundClip("dust_roll_s", 5, 500, ids, ledge), null);
  // rows: a 30-row cell whose top is 26 art px above a pivot drawn 4 art px low (a = 0.5 world px per art px) keeps 22 rows
  assert.equal(fxClipRows(30, -26, 502, 500, 0.5), 22);
  assert.equal(fxClipRows(30, -40, 502, 500, 0.5), 30);
  assert.equal(fxClipRows(30, 0, 502, 500, 0.5), 0);
});

test("fx.json ground: follow / anchor with an anchor column, anything else refused", () => {
  assert.deepEqual(validateFx(good({ ground: { mode: "follow" } }), "spark").ground, { mode: "follow", x: 0 });
  assert.deepEqual(validateFx(good({ ground: { mode: "anchor", x: 120 } }), "spark").ground, { mode: "anchor", x: 120 });
  assert.equal(validateFx(good(), "spark").ground, undefined);
  assert.throws(() => validateFx(good({ ground: { mode: "float" } }), "spark"), /ground/);
  assert.throws(() => validateFx(good({ ground: { mode: "anchor", x: 1.5 } }), "spark"), /ground/);
  assert.deepEqual(validateFx(good({ ground: { mode: "follow", air: "spill" } }), "spark").ground, { mode: "follow", x: 0, air: "spill" });
  assert.deepEqual(validateFx(good({ ground: { mode: "anchor", x: 9, air: "burst", airFrames: 15 } }), "spark").ground, { mode: "anchor", x: 9, air: "burst", airFrames: 15 });
  assert.throws(() => validateFx(good({ ground: { mode: "follow", air: "burst" } }), "spark"), /ground.air/);
  assert.throws(() => validateFx(good({ ground: { mode: "anchor", air: "float" } }), "spark"), /ground.air/);
  assert.throws(() => validateFx(good({ ground: { mode: "anchor", air: "burst", airFrames: 0 } }), "spark"), /airFrames/);
  assert.throws(() => validateFx(good({ ground: { mode: "anchor", airFrames: 3 } }), "spark"), /airFrames/);
});

test("FxGround (qdust 10-21 r2): ground effects stand on the floor under each column in few runs, pour / spill off lips, stop at walls", () => {
  const H = 96, a = 0.66, dip = 4, S = FX_STRIP;
  const walk = (surf) => (x, y) => { const g = surf(x); return g === null || g < y - 0.01 ? null : g; };
  const P = (p, x) => p[0] + x * (p[1] + x * p[2]);
  const runAt = (g, c) => g.runs.find((r) => r.c0 <= c && c < r.c1) ?? null;
  const shift = (g, c) => Math.floor(P(runAt(g, c).s, c + 0.5) + 0.5);
  const opts = (o) => ({ px: 1000, py: 500 + dip * a, facing: 1, a, dip, H, mode: "follow", c0: -200, c1: 1800, h: 1100, ...o });

  const flat = new FxGround(opts({ at: walk(() => 500) }));
  assert.ok(Math.abs(flat.base - (500 + dip * a)) < 1e-9);
  assert.equal(flat.runs.length, 1);
  assert.deepEqual([flat.runs[0].c0, flat.runs[0].c1], [-200, 1800]);
  assert.ok(flat.runs[0].s.every((v) => Math.abs(v) < 1e-9));
  assert.ok(Math.abs(P(flat.runs[0].hi, 700) - (500 - Math.round(flat.base)) / a) < 1e-6);
  assert.ok(Math.abs(new FxGround(opts({ py: 400, at: walk(() => 500) })).base - (500 + dip * a)) < 1e-9);
  const high = new FxGround(opts({ py: 0, at: walk(() => 500) }));
  assert.equal(high.base, null);
  assert.equal(high.runs.length, 0);
  const sky = new FxGround(opts({ py: 0, air: "spill", at: walk(() => 500) }));
  assert.equal(sky.base, 0);
  assert.ok(sky.runs.length >= 2 && sky.runs.every((r) => r.dissolve && r.lo), "it spills, thinning");
  assert.ok(Math.min(...sky.runs.map((r) => r.c0)) < 0 && Math.max(...sky.runs.map((r) => r.c1)) > 0, "both ways");
  assert.ok(Math.max(...sky.runs.map((r) => r.c1)) <= (2.6 * H) / a + S && Math.min(...sky.runs.map((r) => r.c0)) >= -200);
  assert.ok(shift(sky, 120) > shift(sky, 10) && shift(sky, -120) > shift(sky, -10), "it droops");
  assert.equal(new FxGround(opts({ py: 0, air: "spill", at: () => null })).base, 0);
  const airBoom = (o) => new FxGround(opts({ mode: "anchor", ax: 300, c0: 0, c1: 600, h: 494, py: 0, air: "burst", airFrames: 15, ...o }));
  const ab = airBoom({ at: walk(() => 2000) });
  assert.equal(ab.base, 0);
  assert.equal(ab.dx, 0);
  assert.equal(ab.frames, 15);
  assert.equal(ab.runs.length, 1);
  const br = ab.runs[0];
  assert.ok(br.dissolve && br.hiBand > 0 && br.s.every((v) => v === 0) && br.op[0] >= 1);
  assert.ok(Math.abs(P(br.hi, 300) - (-dip)) < 1e-6, "its bottom at the line it was played on, under its anchor");
  assert.ok(P(br.hi, 100) < P(br.hi, 250) && P(br.hi, 550) < P(br.hi, 350), "rounded off either side");
  const onPillar = airBoom({ at: walk((x) => (x > 1000 + 250 * a && x < 1000 + 350 * a ? 300 : 2000)) });
  assert.ok(Math.abs(onPillar.base - (300 + dip * a)) < 1e-6 && onPillar.frames === null, "on the pillar top under it, whole");
  assert.ok(runAt(onPillar, 300) && !runAt(onPillar, 300).dissolve);
  assert.equal(airBoom({ air: undefined, at: walk(() => 2000) }).base, null);

  const slopeY = (x) => 500 - Math.max(0, x - 1000) * 0.5;
  const slope = new FxGround(opts({ at: walk(slopeY) }));
  assert.ok(slope.runs.length <= 3, `a straight slope is a run or two, not ${slope.runs.length}`);
  for (const c of [0, 37, 400, 1203, 1790]) {
    const x = 1000 + (c + 0.5) * a;
    assert.ok(Math.abs(shift(slope, c) - (slopeY(x) - 500) / a) <= 1, `column ${c} on the slope`);
  }
  assert.equal(shift(slope, -50), 0);

  const curveY = (x) => 500 - 0.0001 * (x - 1000) ** 2;
  const gridded = new FxGround(opts({ grid: 40, at: walk(curveY) }));
  const fittedOnly = new FxGround(opts({ at: walk(curveY) }));
  assert.ok(gridded.runs.every((r) => ((r.c0 - 40) % 128 === 0 || r.c0 === -200) && ((r.c1 - 40) % 128 === 0 || r.c1 === 1800)), "runs end at cell edges");
  assert.equal(gridded.runs.length, Math.ceil((1800 - 40) / 128) + 2);
  for (const r of gridded.runs.slice(1)) {
    const l = gridded.runs[gridded.runs.indexOf(r) - 1];
    assert.ok(Math.abs(P(l.s, r.c0) - P(r.s, r.c0)) < 1e-6, "no step between cells");
  }
  for (const c of [5, 300, 777, 1500]) assert.ok(Math.abs(shift(gridded, c) - shift(fittedOnly, c)) <= 1, `column ${c} on its floor`);
  const kinked = new FxGround(opts({ grid: 40, at: walk(slopeY) }));
  assert.ok(kinked.runs.filter((r) => r.c0 < 40 && r.c1 > -88).length >= 2, "the kink's column keeps its fit");
  assert.ok(Math.abs(shift(kinked, 20) - (slopeY(1000 + 20.5 * a) - 500) / a) <= 1);

  const stepY = (x) => (x < 1100 ? 500 : 452);
  const step = new FxGround(opts({ at: walk(stepY) }));
  const e0 = Math.ceil(100 / a);
  let prev = shift(step, e0 - 8);
  for (let c = e0 - 4; c < e0 + 120; c += 4) {
    const s = shift(step, c);
    assert.ok(prev - s <= S + 1, `climbs at most a column a column (${c})`);
    assert.ok(s >= Math.round((stepY(1000 + (c + 0.5) * a) - 500) / a) - 1, `never lifted off the floor (${c})`);
    prev = s;
  }
  assert.equal(shift(step, e0 + 200), Math.round(-48 / a));

  const downY = (x) => (x < 1100 ? 500 : 596);
  const down = new FxGround(opts({ at: walk(downY) }));
  prev = shift(down, e0 - 4);
  for (let c = e0; c < e0 + 400; c += 4) {
    const s = shift(down, c);
    assert.ok(s >= prev && s - prev <= 12, `pours down smoothly (${c}: ${prev} -> ${s})`);
    prev = s;
  }
  assert.equal(shift(down, e0 + 600), Math.round(96 / a));
  assert.ok(!down.runs.some((r) => r.dissolve), "a step down is not thinned");

  const ledge = new FxGround(opts({ at: walk((x) => (x <= 1100 ? 500 : 1500)) }));
  const sp = runAt(ledge, e0 + 10);
  assert.ok(sp && sp.dissolve && sp.lo, "the spill thins");
  assert.ok(shift(ledge, e0 + 100) > shift(ledge, e0 + 10), "it droops");
  assert.ok(P(sp.lo, e0 + 100) > P(sp.lo, e0 + 20));
  assert.ok(sp.op[0] + sp.op[1] * (e0 + 300) < 1);
  const end = Math.max(...ledge.runs.map((r) => r.c1));
  assert.ok(end <= e0 + (2.6 * H) / a + S, "gone within the spill");
  const puff = new FxGround(opts({ h: 27, c0: -100, c1: 400, at: walk((x) => (x <= 1100 ? 500 : 1500)) }));
  assert.ok(Math.max(...puff.runs.map((r) => r.c1)) <= e0 + (0.2 * H) / a + S);
  assert.ok(shift(puff, e0 + 20) >= 10, "it drops");
  const left = new FxGround(opts({ facing: -1, at: walk((x) => (x >= 900 ? 500 : 1500)) }));
  assert.ok(runAt(left, 10) && !runAt(left, 10).dissolve);
  assert.ok(runAt(left, e0 + 10).dissolve);

  const blocked = (x0, x1) => Math.min(x0, x1) < 1050 && Math.max(x0, x1) >= 1050;
  const wall = new FxGround(opts({ at: walk(() => 500), blocked }));
  const w0 = Math.ceil(50 / a);
  assert.ok(runAt(wall, w0 - S - 1) && !runAt(wall, w0 - S - 1).dissolve);
  const cr = runAt(wall, w0 + S);
  const opAt = (r, c) => r.op[0] + r.op[1] * c;
  assert.ok(cr && cr.dissolve && opAt(cr, w0 + 1) >= 1, "whole at the wall's face");
  assert.ok(opAt(cr, w0 + 140) < opAt(cr, w0 + 10), "crumbling away from it");
  assert.ok(shift(wall, w0 + S) <= 0 && shift(wall, w0 + S) >= -2 * S, "from the face");
  assert.ok(shift(wall, w0 + 100) < shift(wall, w0 + 50) && shift(wall, w0 + 100) < -(1 * H) / a, "thrown up the face");
  assert.ok(Math.abs(P(cr.hi, w0 + S) - P(runAt(wall, 10).hi, w0 + S)) < 1e-6, "on the floor's line at the wall");
  assert.equal(runAt(wall, w0 + (1.25 * H) / a + S), null);
  assert.equal(runAt(wall, 1500), null);
  const col = (walks, walls = []) => new Collision(walks.map((pts, i) => ({ id: i + 1, pts, surface: "stone", oneWay: false, depth: Infinity })), walls);
  const thru = (c, o = {}) => new FxGround(opts({ at: (x, y) => c.groundBelow(x, y)?.y ?? null, blocked: c.fxBlocked.bind(c), ...o }));
  assert.equal(runAt(thru(col([[0, 500, 1050, 500], [1050, 308, 3000, 308]])), 1500), null);
  assert.ok(runAt(thru(col([[0, 500, 1050, 500], [1050, 452, 3000, 452]])), 1500));
  const wallAt = (reason) => col([[0, 500, 3000, 500]], [{ x: 1050, y0: 500 - 6 * H, y1: 510, reason }]);
  assert.equal(runAt(thru(wallAt("gate")), 1500), null);
  assert.ok(runAt(thru(wallAt("rail")), 1500));
  const plank = new Collision([{ id: 1, pts: [0, 500, 3000, 500], surface: "stone", oneWay: false, depth: Infinity }, { id: 2, pts: [1050, 440, 1300, 440], surface: "wood", oneWay: true, depth: 8 }], []);
  assert.equal(shift(thru(plank), 400), 0);

  const anch = new FxGround(opts({ mode: "anchor", at: walk(slopeY) }));
  assert.ok(anch.runs.every((r) => r.s.every((v) => v === 0)));
  assert.ok(P(runAt(anch, 400).hi, 400.5) < P(runAt(anch, -50).hi, -49.5));
  const over = new FxGround(opts({ mode: "anchor", c0: -300, c1: 600, at: walk((x) => (x <= 1100 ? 500 : 1500)) }));
  const ov = runAt(over, e0 + 50);
  assert.ok(ov && ov.dissolve && ov.hiBand > 0 && P(ov.hi, e0 + 300) < P(ov.hi, e0 + 50), "its bottom rises off the lip, crumbling");
  assert.ok(runAt(over, 590), "the overhang stays");

  const boom = (o) => new FxGround(opts({ mode: "anchor", ax: 300, c0: 0, c1: 600, h: 494, ...o }));
  const up = boom({ at: walk(slopeY) });
  assert.ok(Math.abs(up.base - (slopeY(1000 + 300 * a) + dip * a)) < 2);
  assert.equal(up.dx, 0);
  const atLip = boom({ at: walk((x) => (x <= 1100 ? 500 : 1500)) });
  assert.ok(atLip.base !== null && atLip.dx < 0 && 300 + atLip.dx < e0 && 300 + atLip.dx > e0 - (0.5 * H) / a);
  const atWall = boom({ at: walk(() => 500), blocked });
  assert.ok(atWall.base !== null && atWall.dx < 0 && 300 + atWall.dx < w0);
  assert.ok(590 + atWall.dx > w0, "(a column past the wall's face)");
  const past = runAt(atWall, 590);
  assert.ok(past && !past.dissolve && opAt(past, 590) >= 1 && past.hi, "whole in front of the wall");
  const far = boom({ ax: 1500, c0: 1200, c1: 1800, at: walk((x) => (x <= 1100 ? 500 : 1500)) });
  assert.ok(far.base !== null && 1500 + far.dx < e0 && 1500 + far.dx > e0 - (0.5 * H) / a);

  const hit = new FxGround(opts({ mode: "clip", py: 446, c0: 0, c1: 400, at: walk((x) => (x < 1050 ? 500 : 480)) }));
  assert.equal(hit.base, 446);
  assert.ok(hit.runs.every((r) => r.s.every((v) => v === 0)));
  assert.ok(Math.abs(P(runAt(hit, 10).hi, 10.5) - (500 - 446) / a) < 1e-6);
  assert.ok(Math.abs(P(runAt(hit, 300).hi, 300.5) - (480 - 446) / a) < 1e-6);
  assert.equal(new FxGround(opts({ mode: "clip", c0: 0, c1: 100, at: () => null })).runs[0].hi, null);
});

test("FxWalk (qdust 10-21 r2): floors, steps, lips that land, voids, walls", () => {
  const H = 96, a = 0.66;
  const walk = (surf) => (x, y) => { const g = surf(x); return g === null || g < y - 0.01 ? null : g; };
  const W = (surf, o = {}) => new FxWalk({ px: 1000, py: 500, facing: 1, a, dip: 4, H, at: walk(surf), ...o });
  const k = (x) => Math.floor((x - 1000) / a / FX_STRIP);
  const steps = W((x) => (x < 1100 ? 500 : x < 1300 ? 560 : 1500));
  assert.equal(steps.kind(k(1050)), FX_FLOOR);
  assert.equal(steps.kind(k(1105)), FX_POUR);
  assert.ok(steps.lip(k(1105)).lands);
  assert.equal(steps.kind(k(1200)), FX_FLOOR);
  assert.equal(steps.g(k(1200)), 560);
  assert.equal(steps.kind(k(1350)), FX_VOID);
  assert.ok(!steps.lip(k(1350)).lands);
  const walled = W(() => 500, { blocked: (x0, x1) => Math.min(x0, x1) < 1050 && Math.max(x0, x1) >= 1050 });
  assert.equal(walled.kind(k(1060)), FX_GONE);
  assert.ok(Math.abs(walled.x(walled.wall(k(1060))) - 1050) < FX_STRIP * a);
  assert.equal(W(() => 500, { py: 0 }).g0, null);
});

test("sharpenQWave: strips soft outer white halo, preserves debris & spark needles, keeps strictly binary alpha", async () => {
  const { sharpenQWave } = await import("./fx/sharpen.ts");
  const w = 80, h = 80;
  const px = new Uint8ClampedArray(w * h * 4);
  const put = (x, y, r, g, b, a = 255) => {
    const o = (y * w + x) * 4;
    px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = a;
  };
  // Solid blue flame blob (x=12..52, y=10..74) with white outer halo on right border + tan debris chip + detached spark needle
  for (let y = 10; y <= 74; y++) {
    for (let x = 12; x <= 52; x++) {
      if (x >= 49) put(x, y, 250, 254, 255); // soft white outer halo
      else put(x, y, 42, 74, 240);           // blue body
    }
  }
  put(30, 68, 158, 143, 129); // warm stone debris chip
  for (let i = 0; i < 6; i++) put(68 + (i >> 1), 12 + i, 138, 253, 255); // detached flying spark needle
  sharpenQWave(px, w, h, 72);
  assert.deepEqual(checkFxDrawing(px, w, h, "f000.png"), [], "strictly binary alpha after sharpen");
  // Debris chip preserved unchanged
  const d0 = (68 * w + 30) * 4;
  assert.deepEqual([px[d0], px[d0 + 1], px[d0 + 2], px[d0 + 3]], [158, 143, 129, 255]);
  // Detached spark needle preserved at full bright electric cyan-white
  const s0 = (14 * w + 69) * 4;
  assert.equal(px[s0 + 3], 255);
  assert.ok(px[s0 + 1] >= 240 && px[s0 + 2] === 255);
  // Outer white halo pixels on upper right either trimmed or converted below blinding white
  let blindingOuter = 0;
  for (let y = 14; y <= 40; y++) {
    const o = (y * w + 51) * 4;
    if (px[o + 3] === 255 && px[o] >= 230 && px[o + 1] >= 240) blindingOuter++;
  }
  assert.equal(blindingOuter, 0, "blinding white outer halo stripped from upper silhouette");
});

test("fxDrawPassInfo: q_wave and q_wave_p1 route to back pass and are never dropped on both passes", async () => {
  const { fxDrawPassInfo } = await import("./fx/sharpen.ts");
  const drawnIn = (id, declared, own, ground, wallDemoted = false) => {
    const passes = [];
    for (const layer of ["back", "front"]) {
      const { baseLayer, canDemote } = fxDrawPassInfo(id, declared, own, ground);
      if (!canDemote && baseLayer !== layer) continue;
      const effLayer = !own && canDemote && wallDemoted ? "back" : baseLayer;
      if (effLayer !== layer) continue;
      passes.push(layer);
    }
    return passes;
  };
  const dir = join(import.meta.dirname, "../../public/assets/fx");
  for (const id of ["q_wave", "q_wave_p1"]) {
    const def = validateFx(JSON.parse(readFileSync(join(dir, id, "fx.json"), "utf8")), id);
    assert.deepEqual(drawnIn(def.id, def.layer, false, def.ground), ["back"], `${id} draws on back pass (not dropped)`);
  }
  assert.deepEqual(drawnIn("m1_1", "front", false, undefined), ["front"]);
  assert.deepEqual(drawnIn("q_fire", "front", false, { mode: "follow", x: 0 }), ["front"]);
  assert.deepEqual(drawnIn("q_boom", "front", false, { mode: "anchor", x: 120 }, false), ["front"]);
  assert.deepEqual(drawnIn("q_boom", "front", false, { mode: "anchor", x: 120 }, true), ["back"]);
  assert.deepEqual(drawnIn("r_nuke", "front", true, undefined), ["front"]);
  assert.deepEqual(drawnIn("r_back", "back", true, undefined), ["back"]);
});

test("Round 7 VFX polish: q_wave breaks flat white plank base, cleanETapDischarge tapers flat top/bottom without touching Zhusha, cleanEMuzzle trims below-floor tail", async () => {
  const { sharpenQWave, cleanETapDischarge, cleanEMuzzle } = await import("./fx/sharpen.ts");
  // 1. q_wave: a solid white slab along floorRow = pivotY - 4 must not survive as an unbroken flat white line
  const qw = 180, qh = 80, py = 74, floorRow = py - 4;
  const qpx = new Uint8ClampedArray(qw * qh * 4);
  for (let y = 10; y <= 76; y++) {
    for (let x = 20; x < 160; x++) {
      const o = (y * qw + x) * 4;
      qpx[o] = 248; qpx[o + 1] = 252; qpx[o + 2] = 255; qpx[o + 3] = 255;
    }
  }
  sharpenQWave(qpx, qw, qh, py);
  assert.deepEqual(checkFxDrawing(qpx, qw, qh, "q_wave_base.png"), []);
  let flatWhiteRun = 0, maxFlatWhiteRun = 0, carvedGaps = 0;
  for (let x = 30; x < 150; x++) {
    const o = (floorRow * qw + x) * 4;
    if (qpx[o + 3] === 0) { carvedGaps++; flatWhiteRun = 0; }
    else if (qpx[o] >= 235 && qpx[o + 1] >= 245) { flatWhiteRun++; if (flatWhiteRun > maxFlatWhiteRun) maxFlatWhiteRun = flatWhiteRun; }
    else flatWhiteRun = 0;
  }
  assert.ok(carvedGaps >= 12, `expected organic gaps carved along floorRow (got ${carvedGaps})`);
  assert.ok(maxFlatWhiteRun < 20, `expected zero long flat white bar along floorRow (max run=${maxFlatWhiteRun})`);

  // 2. e_tap: synthetic cropped blue/white discharge wall + red body pixel + muddy grey fringe
  const ew = 220, eh = 168, pvx = 80, pvy = 157;
  const epx = new Uint8ClampedArray(ew * eh * 4);
  const putE = (x, y, r, g, b, a = 255) => {
    const o = (y * ew + x) * 4;
    epx[o] = r; epx[o + 1] = g; epx[o + 2] = b; epx[o + 3] = a;
  };
  // Zhusha red/crimson sleeve & boot on left (lx <= 18) must stay pixel-identical
  for (let y = 60; y <= 155; y++) putE(pvx + 8, y, 210, 34, 42, 255);
  // Flat-topped & flat-bottomed cropped discharge curtain (lx = 55..105, y = 3..157)
  for (let y = 3; y <= 157; y++) {
    for (let x = pvx + 55; x <= pvx + 105; x++) putE(x, y, 160, 235, 255, 255);
  }
  // Muddy grey fringe smudge outside curtain
  putE(pvx + 115, 90, 96, 108, 114, 255);
  cleanETapDischarge(epx, ew, 0, 0, ew, eh, -pvx, -pvy, 8);
  // Body untouched
  const b0 = (100 * ew + (pvx + 8)) * 4;
  assert.deepEqual([epx[b0], epx[b0 + 1], epx[b0 + 2], epx[b0 + 3]], [210, 34, 42, 255]);
  // Muddy grey dot stripped
  assert.equal(epx[(90 * ew + (pvx + 115)) * 4 + 3], 0, "muddy grey smudge stripped");
  // Flat top corner (y=3, lx=56) and flat bottom (y=154, lx=80) cleanly tapered away
  assert.equal(epx[(3 * ew + (pvx + 56)) * 4 + 3], 0, "flat top corner tapered");
  assert.equal(epx[(154 * ew + (pvx + 80)) * 4 + 3], 0, "flat bottom edge tapered above planks");
  // Midsection core preserved
  assert.equal(epx[(80 * ew + (pvx + 80)) * 4 + 3], 255, "midsection discharge core intact");

  // 3. e_muzzle: pixels at/below floorRow = pivotY - 4 trimmed cleanly
  const mw = 40, mh = 40, mpy = 30;
  const mpx = new Uint8ClampedArray(mw * mh * 4);
  for (let y = 5; y < 38; y++) {
    const o = (y * mw + 20) * 4;
    mpx[o] = 90; mpx[o + 1] = 230; mpx[o + 2] = 255; mpx[o + 3] = 255;
  }
  cleanEMuzzle(mpx, mw, mh, mpy);
  assert.equal(mpx[((mpy - 4) * mw + 20) * 4 + 3], 0, "below-floor e_muzzle tail trimmed");
  assert.equal(mpx[(10 * mw + 20) * 4 + 3], 255, "upper e_muzzle arc intact");
});

test("Round 18 G1: Q skill VFX replaces neon-cobalt blob with Tesu indigo/jade/vermilion swept crescent & harmonizes q_fire", async () => {
  const { sharpenQWave, sharpenQFire, fxSharpenSpec } = await import("./fx/sharpen.ts");

  // 1. Wide royal-blue gas-sim wall (x=20..300, y=20..180) with hot right leading crest
  const w = 340, h = 200, py = 186;
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 20; y <= 180; y++) {
    for (let x = 20; x <= 300; x++) {
      const o = (y * w + x) * 4;
      if (x >= 278) { px[o] = 220; px[o + 1] = 248; px[o + 2] = 255; px[o + 3] = 255; }
      else if (x >= 250) { px[o] = 48; px[o + 1] = 178; px[o + 2] = 255; px[o + 3] = 255; }
      else { px[o] = 38; px[o + 1] = 58; px[o + 2] = 226; px[o + 3] = 255; }
    }
  }
  // Trailing blue-shadow dither dot behind wave (must not turn into bright cyan spark artifact)
  const dt = (100 * w + 12) * 4;
  px[dt] = 38; px[dt + 1] = 58; px[dt + 2] = 226; px[dt + 3] = 255;

  sharpenQWave(px, w, h, py);
  assert.deepEqual(checkFxDrawing(px, w, h, "q_wave_r18.png"), [], "strictly binary alpha after Round 18 sharpenQWave");

  let neonCobalt = 0, jadeCrest = 0, rearTotal = 0, rearOpen = 0;
  for (let y = 20; y <= 180; y++) {
    for (let x = 20; x <= 300; x++) {
      const o = (y * w + x) * 4;
      const a = px[o + 3];
      if (x <= 120) {
        rearTotal++;
        if (a === 0) rearOpen++;
      }
      if (a === 255) {
        const r = px[o], g = px[o + 1], b = px[o + 2];
        if (b > 190 && g < 130 && r < 80) neonCobalt++;
        if (x >= 245 && g >= 185 && b >= 200) jadeCrest++;
      }
    }
  }
  assert.equal(neonCobalt, 0, "zero blinding electric neon-cobalt pixels remain in q_wave");
  assert.ok(rearOpen / rearTotal > 0.75, `swept crescent carves open negative space in rear wake (${(rearOpen / rearTotal * 100).toFixed(1)}% open)`);
  assert.ok(jadeCrest > 1500, `leading slashing crescent retains bright glacier-jade / ivory-cyan core (${jadeCrest} px)`);
  assert.equal(px[dt + 3], 0, "trailing dust-zone dither dot behind wave is cleared cleanly");

  // 2. q_fire ground flames route through sharpenQFire with zero electric cobalt remaining
  assert.deepEqual(fxSharpenSpec("q_fire", 186), { mode: "q_fire", pivotY: 186 });
  const fp = new Uint8ClampedArray(16 * 16 * 4);
  for (let i = 0; i < fp.length; i += 4) { fp[i] = 36; fp[i + 1] = 56; fp[i + 2] = 232; fp[i + 3] = 255; }
  sharpenQFire(fp, 16, 16);
  let fireNeon = 0;
  for (let i = 0; i < fp.length; i += 4) {
    if (fp[i + 3] === 255 && fp[i + 2] > 190 && fp[i + 1] < 130 && fp[i] < 80) fireNeon++;
  }
  assert.equal(fireNeon, 0, "q_fire remaps neon-cobalt edges onto Tesu indigo/jade palette");
});

test("Round 19 G1: cleanSkillQBeam strips blunt pale-blue laser box on skill_q into razor glacier-jade lance without touching Zhusha", async () => {
  const { cleanSkillQBeam } = await import("./fx/sharpen.ts");
  const w = 360, h = 171, pvx = 178, pvy = 159;
  const px = new Uint8ClampedArray(w * h * 4);
  const put = (lx, ly, r, g, b, a = 255) => {
    const o = ((pvy + ly) * w + (pvx + lx)) * 4;
    px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = a;
  };
  // Zhusha crimson sweep & dark sleeve must remain pixel-identical
  for (let lx = 0; lx <= 70; lx++) put(lx, -20, 212, 36, 48);
  put(10, -72, 26, 22, 30);
  // Blunt rectangular pale-blue fog box (lx=20..112, ly=-96..-58) + bright cyan spine at ly=-78
  for (let ly = -96; ly <= -58; ly++) {
    for (let lx = 20; lx <= 112; lx++) {
      if (Math.abs(ly + 78) <= 1) put(lx, ly, 195, 248, 255);
      else put(lx, ly, 54, 114, 192);
    }
  }
  cleanSkillQBeam(px, w, 0, 0, w, h, -pvx, -pvy, 6);
  assert.deepEqual(checkFxDrawing(px, w, h, "skill_q_f006.png"), [], "strictly binary alpha after cleanSkillQBeam");
  // Red sweep & dark sleeve preserved
  const redO = ((pvy - 20) * w + (pvx + 40)) * 4;
  assert.deepEqual([px[redO], px[redO + 1], px[redO + 2], px[redO + 3]], [212, 36, 48, 255]);
  const slvO = ((pvy - 72) * w + (pvx + 10)) * 4;
  assert.deepEqual([px[slvO], px[slvO + 1], px[slvO + 2], px[slvO + 3]], [26, 22, 30, 255]);
  // Blunt pale-blue fog box outer corners stripped cleanly
  assert.equal(px[((pvy - 92) * w + (pvx + 80)) * 4 + 3], 0, "upper pale-blue box fog stripped");
  assert.equal(px[((pvy - 64) * w + (pvx + 80)) * 4 + 3], 0, "lower pale-blue box fog stripped");
  // Core glacier-jade lance spine stays intact and luminous
  const coreO = ((pvy - 78) * w + (pvx + 55)) * 4;
  assert.equal(px[coreO + 3], 255, "blade lance spine preserved");
  assert.ok(px[coreO + 1] >= 185 && px[coreO + 2] >= 200, "blade lance uses glacier-jade / ivory-cyan core");

  // Wired into BOTH packed atlas and dev raw frame loader in zhusha/anims.ts
  const animsSrc = readFileSync(new URL("./zhusha/anims.ts", import.meta.url), "utf8");
  assert.ok(animsSrc.includes("cleanSkillQBeam") && animsSrc.includes('group.slots["skill_q"]'), "zhusha/anims.ts wires cleanSkillQBeam for packed atlas & dev frames");
});
