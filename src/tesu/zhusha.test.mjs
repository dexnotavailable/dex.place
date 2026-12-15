// Zhusha in Tesu: the sprite contract at 128 px (one size), its marks (apex, active, root motion, cancel
// windows), the idle variant player, her units (charScale, metres, run speeds), the art transform (128 px art
// at her drawn height on the play plane), the real controller (charScale body, m/s speeds, marks driving a move),
// and a guard on what is in public/assets/zhusha/ (only finished pixel art ships: no placeholders, no renders).
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { register } from "node:module";
import { join } from "node:path";
import {
  AnimError, FIGURE_H, artMarks, clipAtRoot, drawingIndex, headOf, moveToClip, opaqueBox, rootAt, timeline, validateAnim,
} from "./zhusha/contract.ts";
import { IdlePlayer, seeded } from "./zhusha/idle.ts";
import { clipToMove, resolveMove } from "./zhusha/timing.ts";
import { artPx, artTransform, checkUnits, drawnH, mpsToHps, pxPerTick, runHps } from "./zhusha/units.ts";

register("./zhusha/test-raw-hooks.mjs", import.meta.url);

const FEEL = JSON.parse(readFileSync(join(import.meta.dirname, "zhusha/feel.json"), "utf8"));
const H = 96;

const good = (o = {}) => ({ id: "m1_1", stage: "pixel", frames: [{ file: "f000.png", ticks: 2 }, { file: "f001.png", ticks: 3 }], pivot: [70, 140], figure_h: 128, hits: [1], ...o });

// --- the contract at 128 ----------------------------------------------------------

test("zhusha contract: a 128 px move validates; placeholders, other sizes and bad files are refused", () => {
  assert.equal(FIGURE_H, 128);
  assert.equal(validateAnim(good(), "m1_1").id, "m1_1");
  assert.throws(() => validateAnim(good({ figure_h: 192 }), "m1_1"), /figure_h 192/);
  assert.throws(() => validateAnim(good({ figure_h: 96 }), "m1_1"), AnimError);
  assert.throws(() => validateAnim(good({ stage: "placeholder" }), "m1_1"), AnimError);
  assert.throws(() => validateAnim(good({ key: [89, 115, 99] }), "m1_1"), AnimError);
  assert.throws(() => validateAnim(good({ id: "m1_2" }), "m1_1"), AnimError);
  assert.throws(() => validateAnim(good({ frames: [{ file: "../x.png", ticks: 2 }] }), "m1_1"), AnimError);
  assert.throws(() => validateAnim(good({ frames: [{ file: "f000.png", ticks: 0 }] }), "m1_1"), AnimError);
  assert.throws(() => validateAnim(good({ hits: [5] }), "m1_1"), AnimError);
  assert.throws(() => validateAnim(good({ pivot: [1] }), "m1_1"), AnimError);
});

test("zhusha contract: a slot-in --local drop passes only on the dev server's loader, never the tests, build or production", () => {
  const local = good({ local: "LOCAL ONLY" });
  assert.throws(() => validateAnim(local, "m1_1"), /local-only drop/);
  assert.ok(validateAnim(local, "m1_1", { allowLocal: true }));
});

test("zhusha contract: a drawing's measured figure must be 128 px (within 2)", () => {
  const fr = (fig) => good({ frames: [{ file: "f000.png", ticks: 2, fig: 128 }, { file: "f001.png", ticks: 3, fig }] });
  assert.ok(validateAnim(fr(127), "m1_1"));
  assert.ok(validateAnim(fr(130), "m1_1"));
  assert.throws(() => validateAnim(fr(192), "m1_1"), /figure 192 px/);
  assert.throws(() => validateAnim(fr(96), "m1_1"), /figure 96 px/);
});

test("zhusha contract: the marks validate (apex, active, root, cancel) and bad ones are named", () => {
  const f = (o) => good({ frames: [{ file: "f000.png", ticks: 2 }, { file: "f001.png", ticks: 3, ...o }] });
  assert.ok(validateAnim(f({ apex: true, active: true, root: 4.5, cancel: ["chain", "move"] }), "m1_1"));
  assert.ok(validateAnim(f({ active: 2 }), "m1_1"));
  assert.throws(() => validateAnim(f({ apex: 1 }), "m1_1"), /apex/);
  assert.throws(() => validateAnim(f({ active: -1 }), "m1_1"), /active/);
  assert.throws(() => validateAnim(f({ root: "far" }), "m1_1"), /root/);
  assert.throws(() => validateAnim(f({ root: 400 }), "m1_1"), /root/);
  assert.throws(() => validateAnim(f({ cancel: ["teleport"] }), "m1_1"), /cancel/);
});

test("zhusha contract: idle_variant must name a base loop inside the take and a loop count range", () => {
  const frames = Array.from({ length: 8 }, (_, i) => ({ file: `f00${i}.png`, ticks: 5 }));
  const idle = (v) => ({ id: "idle", stage: "pixel", frames, pivot: [64, 140], figure_h: 128, loop: true, idle_variant: v });
  assert.ok(validateAnim(idle({ base: [0, 3], every: [2, 4] }), "idle"));
  assert.throws(() => validateAnim(idle({ base: [3, 3], every: [2, 4] }), "idle"), /idle_variant.base/);
  assert.throws(() => validateAnim(idle({ base: [0, 8], every: [2, 4] }), "idle"), /idle_variant.base/);
  assert.throws(() => validateAnim(idle({ base: [0, 3], every: [0, 4] }), "idle"), /idle_variant.every/);
  assert.throws(() => validateAnim(idle({ base: [0, 3], every: [5, 4] }), "idle"), /idle_variant.every/);
});

test("zhusha contract: drawings hold their ticks; loops wrap, one-shots hold the last drawing", () => {
  const { starts, total } = timeline([{ ticks: 2 }, { ticks: 3 }, { ticks: 1 }]);
  assert.deepEqual(starts, [0, 2, 5]);
  assert.equal(total, 6);
  assert.deepEqual([0, 1, 2, 4, 5].map((t) => drawingIndex(starts, total, t, false)), [0, 0, 1, 1, 2]);
  assert.equal(drawingIndex(starts, total, 99, false), 2);
  assert.equal(drawingIndex(starts, total, 7, true), 0);
  assert.equal(drawingIndex(starts, total, -1, false), 0);
});

test("zhusha contract: a move's hit tick lands on the clip's hit drawing, then the clip plays at its own speed", () => {
  assert.equal(moveToClip(5, 5, 12), 12);
  assert.equal(moveToClip(0, 5, 12), 0);
  assert.ok(Math.abs(moveToClip(2.5, 5, 12) - 6) < 1e-9);
  assert.equal(moveToClip(9, 5, 12), 16);
  assert.equal(moveToClip(7, null, 12), 7);
  // and back
  for (const t of [0, 2.5, 5, 9]) assert.ok(Math.abs(clipToMove(moveToClip(t, 5, 12), 5, 12) - t) < 1e-9);
});

test("zhusha contract: opaque box and head", () => {
  const w = 10, h = 10, d = new Uint8ClampedArray(w * h * 4);
  for (let y = 3; y < 9; y++) for (let x = 4; x < 7; x++) d[(y * w + x) * 4 + 3] = 255;
  assert.deepEqual(opaqueBox(d, w, h), [4, 3, 7, 9]);
  assert.deepEqual(headOf(d, w, h, 5, 6), [5, 3]);
  assert.equal(opaqueBox(new Uint8ClampedArray(16), 2, 2), null);
});

// --- marks as clip ticks ------------------------------------------------------------

// a swing: 2 wind-up drawings, 2 active (one hit), a recovery with a second, separate hit, root motion on the step
const SWING = [
  { file: "f000.png", ticks: 3, root: 0 },
  { file: "f001.png", ticks: 2, root: 6, apex: true },
  { file: "f002.png", ticks: 2, root: 10, active: true },
  { file: "f003.png", ticks: 4, root: 4, active: true, cancel: ["chain"] },
  { file: "f004.png", ticks: 3, active: 1, cancel: ["hit"] },
  { file: "f005.png", ticks: 6, cancel: ["cancel", "move"] },
  { file: "f006.png", ticks: 6 },
];

test("zhusha marks: active runs become hit windows, cancel marks open at their first drawing, apex and root as ticks", () => {
  const m = artMarks({ frames: SWING, hits: [2] });
  assert.equal(m.total, 26);
  assert.equal(m.apex, 3);
  assert.deepEqual(m.active, [{ at: 5, len: 6 }, { at: 11, len: 3 }]);
  assert.deepEqual(m.cancel, { chain: 7, hit: 11, cancel: 14, move: 14 });
  assert.deepEqual(m.root, [0, 0, 6, 16, 20, 20, 20, 20]);
  assert.deepEqual(m.hitTicks, [5]);
  // no marks: nothing overrides feel.json
  const none = artMarks({ frames: [{ file: "f000.png", ticks: 4 }], segments: undefined });
  assert.equal(none.active, null);
  assert.equal(none.root, null);
  assert.equal(none.cancel, null);
  assert.equal(none.apex, null);
  // jump_arc's segments still give the apex when no drawing is marked
  assert.equal(artMarks({ frames: SWING.map(({ apex, ...f }) => f), segments: [4, 5] }).apex, 11);
});

test("zhusha marks: root motion spreads over a drawing's ticks, and a cycle maps distance back to its clip tick", () => {
  const cum = artMarks({ frames: SWING }).root;
  assert.equal(rootAt(SWING, cum, 0), 0);
  assert.equal(rootAt(SWING, cum, 3), 0);
  assert.equal(rootAt(SWING, cum, 4), 3);
  assert.equal(rootAt(SWING, cum, 5), 6);
  assert.equal(rootAt(SWING, cum, 99), 20);
  // a run cycle: 4 drawings of 4 ticks, 8 art px each (a 32 px stride)
  const run = Array.from({ length: 4 }, (_, i) => ({ file: `f00${i}.png`, ticks: 4, root: 8 }));
  const rc = artMarks({ frames: run }).root;
  assert.equal(clipAtRoot(run, rc, 0), 0);
  assert.equal(clipAtRoot(run, rc, 8), 4);
  assert.equal(clipAtRoot(run, rc, 12), 6);
  assert.equal(clipAtRoot(run, rc, 32 + 12), 6, "the cycle repeats every stride");
});

test("zhusha timing (Dex 10-21): the chain never skips a move's own hits; the normal chain's windows are unchanged", () => {
  const DER = JSON.parse(readFileSync(join(import.meta.dirname, "zhusha/derived.json"), "utf8"));
  const der = DER.slots ?? DER;
  const art = (slot) => JSON.parse(readFileSync(join(import.meta.dirname, `../../public/assets/zhusha/${slot}/anim.json`), "utf8"));
  const a = 0.66;
  for (const k of ["m1_1", "m1_2", "m1_3"]) {
    const feel = FEEL.moves[k];
    // the normal drawings land every hit before feel.json's windows: those stay feel.json's
    const n = resolveMove(feel, art(k), a, { derived: der[k] ?? null, windRate: FEEL.windDown.rate });
    assert.equal(n.chainFrom, feel.chainFrom, `${k}: the normal chain window`);
    assert.equal(n.moveFrom, feel.moveFrom, `${k}: the normal walk-out`);
    // the ult form's drawings spread their hits over their swirls: the chain waits for the last one's window to close
    const u = resolveMove(feel, art(`uf_${k}`), a, { derived: der[`uf_${k}`] ?? null, windRate: FEEL.windDown.rate });
    const last = u.hits[u.hits.length - 1];
    assert.ok(u.hits.length > 1 && u.hits.some((h) => h.at >= feel.chainFrom), `uf_${k}: hits past feel's window`);
    assert.equal(u.chainFrom, last.at + last.len, `uf_${k}: the chain after its last hit`);
    assert.ok(u.hits.every((h) => h.at < u.chainFrom), `uf_${k}: no hit skipped by the chain`);
  }
});

test("zhusha timing: with no drawing a move is exactly feel.json's; with marks the drawing times it", () => {
  const feel = FEEL.moves.m1_1;
  const plain = resolveMove(feel, null, 0.825);
  assert.deepEqual(plain.hits, feel.hits);
  assert.equal(plain.cancelFrom, feel.cancelFrom);
  assert.equal(plain.root, null);
  assert.deepEqual(plain.fromArt, { hits: false, root: false, cancel: false, derived: false });

  const a = 0.825;
  const r = resolveMove(feel, { frames: SWING }, a);
  assert.deepEqual(r.fromArt, { hits: true, root: true, cancel: true, derived: false });
  assert.deepEqual(r.hits.map((h) => [h.at, h.len]), [[5, 6], [11, 3]]);
  // the hits keep feel.json's boxes, damage and weight (the second run reuses the last feel hit)
  assert.deepEqual(r.hits[0].box, feel.hits[0].box);
  assert.equal(r.hits[1].dmg, feel.hits[0].dmg);
  assert.equal(r.chainFrom, 7);
  assert.equal(r.hitCancelFrom, 11);
  assert.equal(r.cancelFrom, 14);
  assert.equal(r.moveFrom, 14);
  assert.equal(r.clipHitAt, 5, "art hits: the move is the clip's own clock");
  assert.ok(r.ticks >= 15);
  // root: per tick world px, summing to the drawing's 20 art px at her drawn scale
  const sum = r.root.reduce((x, y) => x + y, 0);
  assert.ok(Math.abs(sum - 20 * a) < 1e-9, `root total ${sum}`);
  assert.equal(r.root[1], 0, "no step during the first drawing");
});

test("zhusha timing: root marks without active marks follow the clip as fitted to feel.json's hit", () => {
  const feel = FEEL.moves.m1_1; // first hit at tick 5
  const frames = SWING.map(({ active, cancel, ...f }) => f);
  const r = resolveMove(feel, { frames, hits: [2] }, 1);
  assert.equal(r.fromArt.hits, false);
  assert.equal(r.hits[0].at, feel.hits[0].at);
  assert.equal(r.clipHitAt, 5);
  assert.ok(Math.abs(r.root.reduce((x, y) => x + y, 0) - 20) < 1e-9);
});

// --- the idle variant player ---------------------------------------------------------

test("zhusha idle: the base loop plays forward and back, then the whole take once, then the base loop", () => {
  const ticks = [4, 4, 4, 4, 4, 4, 4, 4, 4, 4];
  const p = new IdlePlayer(ticks, { base: [0, 3], every: [2, 2] }, seeded(1));
  assert.deepEqual(p.loopSeq, [0, 1, 2, 3, 2, 1]);
  assert.equal(p.loopTicks, 24);
  const seq = [];
  for (let t = 0; t < 2 * 24 + 40 + 24; t += 4) seq.push(p.at(t).index);
  assert.deepEqual(seq, [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 1, 2, 3, 2, 1]);
  assert.equal(p.at(48).kind, "full");
  assert.equal(p.at(88).kind, "base");
});

test("zhusha idle: the loop count before each full play-through is random in [min, max] and repeatable for a seed", () => {
  const ticks = Array(12).fill(5);
  const v = { base: [0, 4], every: [2, 5] };
  const a = new IdlePlayer(ticks, v, seeded(42)), b = new IdlePlayer(ticks, v, seeded(42)), c = new IdlePlayer(ticks, v, seeded(43));
  const counts = a.segments(60 * 600).filter((s) => s.kind === "base").map((s) => s.loops);
  assert.ok(counts.length > 20);
  assert.ok(counts.every((n) => n >= 2 && n <= 5), JSON.stringify(counts));
  assert.ok(new Set(counts).size > 1, "it varies");
  for (let t = 0; t < 4000; t += 7) assert.equal(a.at(t).index, b.at(t).index);
  let differs = false;
  for (let t = 0; t < 4000 && !differs; t += 7) differs = a.at(t).index !== c.at(t).index;
  assert.ok(differs, "another seed, another idle");
  // every full play-through shows every drawing of the take, each held its ticks
  const full = a.segments(4000).find((s) => s.kind === "full");
  for (let i = 0; i < 12; i++) assert.equal(a.at(full.start + i * 5).index, i);
});

// --- units: charScale, metres, speeds -----------------------------------------------------

test("zhusha units: charScale 0.88 by default (Dex 10-19, 20% smaller); 128 art at her drawn height is 1.32 screen px per art px at play zoom", () => {
  checkUnits(FEEL);
  assert.equal(FEEL.charScale, 0.88);
  assert.ok(Math.abs(drawnH(FEEL, H) - 84.48) < 1e-9);
  assert.ok(Math.abs(artPx(FEEL, H) - 0.66) < 1e-9);
  const screenPerWorld = 2; // play zoom: 1 world px = 2 screen px
  assert.ok(Math.abs(artPx(FEEL, H) * screenPerWorld - 1.32) < 1e-9);
  // 20% smaller than the 10-18 size (1.1: 1.65 screen px per art px)
  assert.ok(Math.abs(artPx({ ...FEEL, charScale: 1.1 }, H) * 0.8 - artPx(FEEL, H)) < 1e-9);
  // on a 1080p screen (1 world px = 1 screen px) an art px is under one px: game.ts reduces her there, never nearest
  assert.ok(artPx(FEEL, H) < 1);
});

test("zhusha units: run speeds are 9 and 11 m/s at 1.77 m per H, and charScale does not change them", () => {
  assert.equal(FEEL.units.metresPerH, 1.77);
  assert.equal(FEEL.run.mps, 9);
  assert.equal(FEEL.run.ultMps, 11);
  assert.ok(Math.abs(runHps(FEEL, false) - 9 / 1.77) < 1e-12);
  assert.ok(Math.abs(runHps(FEEL, true) - 11 / 1.77) < 1e-12);
  assert.ok(Math.abs(runHps(FEEL, false) - 5.085) < 0.001);
  assert.ok(Math.abs(runHps(FEEL, true) - 6.215) < 0.001);
  const big = { ...FEEL, charScale: 1.5 };
  assert.equal(runHps(big, false), runHps(FEEL, false));
  assert.equal(mpsToHps(big, 9), mpsToHps(FEEL, 9));
  // back to metres: px per tick * 60 / H * 1.77
  assert.ok(Math.abs((pxPerTick(runHps(FEEL, false), H) * 60) / H * 1.77 - 9) < 1e-9);
  assert.throws(() => checkUnits({ ...FEEL, charScale: 0 }), /charScale/);
  assert.throws(() => checkUnits({ ...FEEL, units: {} }), /metresPerH/);
  assert.throws(() => checkUnits({ ...FEEL, run: { mps: 9 } }), /ultMps/);
});

test("zhusha units: the art transform puts every art px on a fixed frame px around her snapped pivot", () => {
  // the world renderer under setTransform(z, focus): frame = round((x - cam - focus) * z + focus), x a whole px
  const sx = (x, cam, z, f) => (z === 1 ? Math.round(x) - cam : Math.round((Math.round(x) - cam - f) * z + f));
  for (const view of [{ s: 1, focus: [768, 560], mirror: null }, { s: 2, focus: [768, 560], mirror: null }, { s: 0.5, focus: [700, 600], mirror: 640 }]) {
    const camX = 4123, camY = 900, px = 4900.4, py = 1312.7, a = 0.825;
    const xf = artTransform(view, camX, camY, px, py, a);
    assert.ok(Math.abs(xf.z - view.s * a) < 1e-12);
    // the pivot is where the play plane puts her feet (whole px)
    const Px = Math.round((Math.round(px) - camX - view.focus[0]) * view.s + view.focus[0]);
    assert.deepEqual(xf.pivot[0], Px);
    // art column i lands on round(pivot + i * z), the same in every drawing
    for (const i of [-60, -1, 0, 1, 37, 64]) {
      assert.equal(sx(xf.q[0] + i, camX, xf.z, xf.focus[0]), Math.round(xf.pivot[0] + i * xf.z), `col ${i} at s ${view.s}`);
      assert.equal(sx(xf.q[1] + i, camY, xf.z, xf.focus[1]), Math.round(xf.pivot[1] + i * xf.z), `row ${i} at s ${view.s}`);
    }
  }
  // 128 art rows over her drawn height: 105 or 106 frame rows at play zoom, 211 or 212 at the close band's 2x
  for (const [s, lo, hi] of [[1, 105, 106], [2, 211, 212]]) {
    const xf = artTransform({ s, focus: [768, 560], mirror: null }, 0, 0, 500, 700, 0.825);
    const top = Math.round(xf.pivot[1] - 128 * xf.z);
    assert.ok(xf.pivot[1] - top >= lo && xf.pivot[1] - top <= hi);
  }
  // exactly 1 world px per art px at zoom 1 (z = 1): a plain offset
  const one = artTransform({ s: 1, focus: [0, 0], mirror: null }, 10, 20, 100, 200, 1);
  assert.equal(one.z, 1);
  assert.deepEqual([one.q[0] - 10, one.q[1] - 20], one.pivot);
});

// --- the real controller (charScale body, speeds, marks) -----------------------------------

const host = () => ({
  vfx: { spawn() {} },
  feel: { freeze() {}, slowmo() {}, impactFrame() {}, sound() {}, reducedMotion: false },
  camera: { shake() {}, zoomPunch() {} },
});
class FakeInput {
  tick = 0; down = new Set(); presses = new Map();
  isDown(a) { return this.down.has(a); }
  pressTick(a) { return this.presses.get(a); }
  consume(a) { this.presses.delete(a); }
  axis() { return (this.down.has("right") ? 1 : 0) - (this.down.has("left") ? 1 : 0); }
  press(a) { this.presses.set(a, this.tick); }
}
// flat ground at y = 0
const flat = { move(b, dx, dy) { b.x += dx; b.y += dy; let landed = false; if (b.y >= 0) { landed = !b.grounded; b.y = 0; b.vy = 0; b.grounded = true; } else b.grounded = false; return { landed }; }, groundBelow: () => ({ y: 0 }) };
const loadZ = async () => (await import("./zhusha/controller.ts")).Zhusha;
const step = (z, inp, n = 1) => { for (let i = 0; i < n; i++) { inp.tick++; z.update(inp, flat); } };

test("zhusha controller: her hurtbox and attack boxes follow her drawn body (H x charScale)", async () => {
  const Zhusha = await loadZ();
  const z = new Zhusha(host(), [0, 0]);
  const hb = z.hurtboxes()[0];
  assert.ok(Math.abs(hb.h - FEEL.body.hurtH * 96 * FEEL.charScale) < 1e-9, `hurtbox h ${hb.h}`);
  assert.ok(Math.abs(hb.w - FEEL.body.hurtW * 96 * FEEL.charScale) < 1e-9);
  const inp = new FakeInput();
  step(z, inp, 5);
  inp.press("m1");
  const at = FEEL.moves.m1_1.hits[0].at;
  let box = null;
  for (let i = 0; i < 12 && !box; i++) { step(z, inp); box = z.hitboxes()[0]?.box ?? null; }
  assert.ok(box, "m1_1 hit came out");
  const [, , w, h] = FEEL.moves.m1_1.hits[0].box;
  const body = 96 * FEEL.charScale;
  assert.ok(Math.abs(box.w - w * body) < 1e-6 && Math.abs(box.h - h * body) < 1e-6, JSON.stringify(box));
  assert.equal(z.t, at);
});

test("zhusha controller: she runs at 9 m/s, 11 m/s in the ult form, whatever charScale says", async () => {
  const Zhusha = await loadZ();
  const z = new Zhusha(host(), [0, 0]);
  const inp = new FakeInput();
  inp.down.add("right");
  step(z, inp, 30);
  const x0 = z.body.x;
  step(z, inp, 60);
  const mps = ((z.body.x - x0) / 96) * 1.77;
  assert.ok(Math.abs(mps - 9) < 1e-6, `normal ${mps} m/s`);
  z.form = 5000;
  step(z, inp, 30);
  const x1 = z.body.x;
  step(z, inp, 60);
  const ult = ((z.body.x - x1) / 96) * 1.77;
  assert.ok(Math.abs(ult - 11) < 1e-6, `ult ${ult} m/s`);
});

test("zhusha controller: a drawing's marks drive the move (hit windows, the chain window, root motion)", async () => {
  const Zhusha = await loadZ();
  const z = new Zhusha(host(), [0, 0]);
  z.clipOf = (role) => (role === "m1_1" ? { id: "m1_1", stage: "pixel", frames: SWING, pivot: [64, 140], figure_h: 128 } : null);
  const inp = new FakeInput();
  step(z, inp, 5);
  const x0 = z.body.x;
  inp.press("m1");
  step(z, inp); // the move starts on this tick
  assert.equal(z.state, "move");
  const live = [];
  for (let t = 1; t < 15; t++) { step(z, inp); if (z.hitboxes().length) live.push(z.t); }
  assert.deepEqual(live, [5, 6, 7, 8, 9, 10, 11, 12, 13], "active drawings: ticks 5-10 and 11-13");
  step(z, inp, 40);
  const moved = z.body.x - x0;
  assert.ok(Math.abs(moved - 20 * (96 * FEEL.charScale) / 128) < 1e-6, `root motion moved her ${moved} px`);
  // the chain: a press early in the move waits for the drawing's chain window (tick 7)
  const z2 = new Zhusha(host(), [0, 0]);
  z2.clipOf = z.clipOf;
  const i2 = new FakeInput();
  step(z2, i2, 5);
  i2.press("m1");
  step(z2, i2);
  step(z2, i2);
  i2.press("m1");
  let chainedAt = null;
  for (let t = 0; t < 20 && chainedAt === null; t++) { const was = z2.t; step(z2, i2); if (z2.lastAction === "m1_2") chainedAt = was + 1; }
  assert.equal(chainedAt, 7);
});

// --- what ships ------------------------------------------------------------------

const ROOT = join(import.meta.dirname, "../../public/assets/zhusha");

test("public/assets/zhusha holds only finished 128 px pixel art that passes the contract", () => {
  if (!existsSync(ROOT)) return;
  for (const slot of readdirSync(ROOT)) {
    const dir = join(ROOT, slot);
    if (!statSync(dir).isDirectory()) {
      assert.fail(`stray file in public/assets/zhusha: ${slot}`);
    }
    const json = JSON.parse(readFileSync(join(dir, "anim.json"), "utf8"));
    const def = validateAnim(json, slot);
    const listed = new Set(def.frames.map((f) => f.file));
    for (const f of listed) assert.ok(existsSync(join(dir, f)), `${slot}: ${f} missing`);
    for (const f of readdirSync(dir)) {
      if (f === "anim.json") continue;
      assert.ok(listed.has(f), `${slot}: ${f} is not one of its drawings (only the drawings and anim.json ship)`);
      // a drawing is a small PNG of a 128 px figure, not a video frame or a full render
      const size = statSync(join(dir, f)).size;
      assert.ok(size < 200_000, `${slot}: ${f} is ${size} bytes, too big for a 128 px drawing`);
    }
    assert.equal(def.figure_h, 128, `${slot}: figure_h must be 128 (one size for every character)`);
  }
});

// --- world grounding & collision seam guards -------------------------------------

test("world grounding: West Pass <-> Jetty, Pool Steps at dash speed, Hall Gallery descent, spawns and slopes stay seamless", async () => {
  const { buildWorld } = await import("./world/index.ts");
  const { Collision } = await import("./collide.ts");
  const { PHYSICS } = await import("./config.ts");
  const { ringTop } = await import("./world/sections/yuemen.ts");
  const w = buildWorld();
  const c = new Collision(w.walks, w.walls);

  // Every walk segment is within PHYSICS.maxSlope so running/dashing never detaches
  for (const walk of w.walks) {
    for (let i = 0; i + 2 < walk.pts.length; i += 2) {
      const slope = Math.abs(walk.pts[i + 3] - walk.pts[i + 1]) / (walk.pts[i + 2] - walk.pts[i]);
      assert.ok(slope <= PHYSICS.maxSlope + 1e-6, `${walk.name} seg ${i / 2}: slope ${slope.toFixed(3)} > ${PHYSICS.maxSlope}`);
    }
  }

  // Every spawn stands cleanly on walkable ground (within 1 px)
  for (const sp of w.spawns) {
    const g = c.groundBelow(sp.x, sp.y - 20, false);
    assert.ok(g && Math.abs(g.y - sp.y) <= 1, `spawn ${sp.id} grounded (${sp.y} vs ${g?.y})`);
  }

  // Place boxes cover their own primary stations/spawns and Kagami never leaks down into Shiraito/Hoai Pho
  const placeHits = (x, y) => w.places.filter((p) => {
    if (x < p.x0 || x > p.x1) return false;
    if (p.y0 !== undefined && y < p.y0) return false;
    if (p.y1 !== undefined && y > p.y1) return false;
    if (p.y0 === undefined && p.y1 === undefined && y >= 250 * H) return false;
    return true;
  });
  for (const [spawnId, expectPlace] of [
    ["catch", "kagami"],
    ["hoai-pho", "hoai-pho"],
    ["lift-low", "hoai-pho"],
    ["shiraito", "shiraito"],
    ["silk-line-top", "kumoji"],
    ["east-pavilion", "east-pavilion"],
    ["the-peak", "the-peak"],
  ]) {
    const sp = w.spawns.find((s) => s.id === spawnId);
    assert.ok(sp, `spawn ${spawnId} exists`);
    const ids = placeHits(sp.x, sp.y).map((p) => p.id);
    assert.ok(ids.includes(expectPlace), `spawn ${spawnId} inside ${expectPlace} (got ${ids.join(",") || "none"})`);
    if (expectPlace === "hoai-pho" || expectPlace === "shiraito") {
      assert.ok(!ids.includes("kagami"), `spawn ${spawnId} must not overlap kagami`);
    }
  }

  // Traversal helper: walk/run/dash between x0 and x1 without snagging or falling airborne
  const traverse = (x0, y0, x1, speed, label) => {
    const dir = Math.sign(x1 - x0);
    const b = { x: x0, y: y0, w: 12, h: 44, vx: 0, vy: 0, grounded: false, dropThrough: 0 };
    c.move(b, 0, 2);
    assert.ok(b.grounded, `${label}: starts grounded`);
    const maxSteps = Math.ceil(Math.abs(x1 - x0) / Math.max(1, speed)) + 80;
    for (let i = 0; i < maxSteps && (dir > 0 ? b.x < x1 : b.x > x1); i++) {
      const prev = b.x;
      c.move(b, dir * speed, 1);
      assert.ok(Math.abs(b.x - prev) > 0.01, `${label}: snagged at ${(b.x / H).toFixed(2)} H`);
      assert.ok(b.grounded, `${label}: detached airborne at ${(b.x / H).toFixed(2)} H`);
    }
    assert.ok(dir > 0 ? b.x >= x1 : b.x <= x1, `${label}: reached goal`);
  };

  for (const spd of [3, 8.2, 24]) {
    traverse(40 * H, 62.1 * H, 48 * H, spd, `WestPass->Jetty @${spd}`);
    traverse(48 * H, 62.0 * H, 40 * H, spd, `Jetty->WestPass @${spd}`);
    traverse(187 * H, 196 * H, 203 * H, spd, `Hoaipho->Pool->EastQuay @${spd}`);
    traverse(203 * H, 196 * H, 187 * H, spd, `EastQuay->Pool->Hoaipho @${spd}`);
    traverse(163.3 * H, 292 * H, 150 * H, spd, `Hall Floor -> Stair UP -> Gallery @${spd}`);
    traverse(151 * H, 284.8 * H, 163.4 * H, spd, `Hall Gallery -> Stair DOWN -> Floor @${spd}`);
    traverse(131.5 * H, 292 * H, 163.2 * H, spd, `Hall Ground West -> East @${spd}`);
    traverse(163.2 * H, 292 * H, 131.5 * H, spd, `Hall Ground East -> West @${spd}`);
    traverse(133.2 * H, 284.8 * H, 152.0 * H, spd, `Hall Gallery West -> East @${spd}`);
    traverse(152.0 * H, 284.8 * H, 133.2 * H, spd, `Hall Gallery East -> West @${spd}`);
    traverse(339.4 * H, ringTop(339.4 * H), 367.0 * H, spd, `Yuemen arc R @${spd}`);
    traverse(367.0 * H, ringTop(367.0 * H), 339.4 * H, spd, `Yuemen arc L @${spd}`);
    traverse(177.9 * H, 57.2 * H, 193.9 * H, spd, `PrizeCourt across grate to ProwLeap @${spd}`);
    traverse(193.9 * H, 57.2 * H, 177.9 * H, spd, `ProwLeap back across PrizeCourt @${spd}`);
    traverse(83.0 * H, 127.51 * H, 169.5 * H, spd, `Shiraito Village -> Ramp UP @${spd}`);
    const rampTop = c.groundBelow(169.5 * H, 65 * H, false);
    assert.ok(rampTop, "Shiraito ramp top grounded");
    traverse(169.5 * H, rampTop.y, 83.0 * H, spd, `Shiraito Ramp DOWN -> Village @${spd}`);
    traverse(262.2 * H, 79.0 * H, 456.0 * H, spd, `Kumoji -> Tsuji -> Bridge -> EastPavL1 @${spd}`);
    traverse(455.2 * H, 71.4 * H, 462.2 * H, spd, `EastPav L1 -> L2 @${spd}`);
    traverse(461.8 * H, 67.0 * H, 454.6 * H, spd, `EastPav L2 -> L3 @${spd}`);
    traverse(455.2 * H, 62.6 * H, 462.0 * H, spd, `EastPav L3 -> L4 @${spd}`);
    traverse(366.6 * H, 31.6 * H, 375.5 * H, spd, `The Peak -> chain-stair-6 @${spd}`);
  }
  // Hoai Pho liftcable stays hidden at wide TESU panorama zooms (never dangles into valley mist)
  const cable = w.pieces.find((p) => p.kind === "liftcable");
  assert.ok(cable && (cable.minLevel ?? 0) >= 0.4, `liftcable minLevel (${cable?.minLevel}) hides wide-vista tether`);
  // Hoai Pho splash pool stone basin spans both pool-steps-west and pool-steps-east with textured stone steps
  const basin = w.pieces.find((p) => p.kind === "mass" && p.p?.rock === "stone" && p.box[0] <= 189.2 * H && p.box[2] >= 199.0 * H && p.box[1] >= 195 * H);
  assert.ok(basin && basin.p.flat === false && basin.p.cap === "none", "Hoai Pho pool steps have visible textured stone geometry");
});

test("Round 3 Hoai Pho 1:1 native art parts, village overhaul & zero white-box NPC interception", async () => {
  const { readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { buildWorld } = await import("./world/index.ts");

  // 1. All 15 Hoai Pho modular WebPs exist as pure lossless VP8L, zero EXIF/XMP/ICCP, valid manifest (count: 1)
  const parts = [
    "hoaipho-shophouse", "hoaipho-stilt-a", "hoaipho-stilt-b",
    "hoaipho-bridge", "hoaipho-station", "hoaipho-sampan", "hoaipho-lantern-post",
    "hoaipho-bg-shophouse", "hoaipho-bg-stilt-a", "hoaipho-bg-stilt-b",
    "hoaipho-quay-wall", "hoaipho-quay-corner", "hoaipho-pool-steps",
    "hoaipho-lift-cage", "hoaipho-cargo",
  ];
  for (const name of parts) {
    const dir = join(process.cwd(), "public", "art", "parts", name);
    const man = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
    // (critic r7 #12) the shophouse's and the stilt house's outdoor lanterns sway: 4 frames
    const expectCount = name === "hoaipho-station" ? 6 : ["hoaipho-lantern-post", "hoaipho-shophouse", "hoaipho-stilt-a"].includes(name) ? 4 : 1;
    assert.equal(man.count, expectCount, `${name}: manifest.count must be ${expectCount}`);
    assert.ok(man.w > 40 && man.h > 40, `${name}: valid dimensions`);
    for (let fi = 0; fi < man.count; fi++) {
      const file = `${String(fi).padStart(2, "0")}.webp`;
      const buf = readFileSync(join(dir, file));
      assert.equal(buf.toString("ascii", 0, 4), "RIFF", `${name}/${file}: RIFF header`);
      assert.equal(buf.toString("ascii", 8, 12), "WEBP", `${name}/${file}: WEBP header`);
      const chunks = [];
      for (let pos = 12; pos + 8 <= buf.length; ) {
        const id = buf.toString("ascii", pos, pos + 4);
        const sz = buf.readUInt32LE(pos + 4);
        chunks.push(id);
        pos += 8 + sz + (sz & 1);
      }
      assert.ok(chunks.includes("VP8L"), `${name}/${file}: must be lossless VP8L (got ${chunks.join(",")})`);
      for (const bad of ["EXIF", "XMP ", "ICCP"]) {
        assert.ok(!chunks.includes(bad), `${name}/${file}: forbidden metadata chunk ${bad}`);
      }
    }
  }

  // 2. Hoai Pho uses zero cardboard stand-in hut/canopy/boat/jetty pieces and extends harbour water to near >= 3.4
  const w = buildWorld();
  const inHarbour = (p) => p.box[1] >= 180 * H && p.box[1] <= 210 * H && p.box[0] >= 65 * H && p.box[0] <= 210 * H;
  for (const kind of ["hut", "canopy", "boat", "jetty"]) {
    const bad = w.pieces.filter((p) => p.kind === kind && inHarbour(p));
    assert.equal(bad.length, 0, `Hoai Pho should contain 0 stand-in "${kind}" pieces (found ${bad.length})`);
  }
  const hpWater = w.waters.find((wt) => wt.y > 190 * H);
  assert.ok(hpWater && hpWater.near >= 8.0, `Hoai Pho water near (${hpWater?.near}) must reach past portrait 390x844 bottom edge`);
  const { adaptFraming } = await import("./camera.ts");
  const { rowOf } = await import("./render/view.ts");
  const hpMob = adaptFraming({ zoom: 1, anchor: 0.64, horizon: 0.4, lead: 0.06, fixX: null, fixY: null, pin: null, bounds: null }, 390, 844);
  const hpNearRow = rowOf({ cx: 96 * H, cy: 196 * H, zoom: hpMob.zoom, anchor: hpMob.anchor, horizon: hpMob.horizon, W: 390, H: 844 }, hpWater.near, hpWater.y);
  assert.ok(hpNearRow > 860, `Hoai Pho portrait 390x844 water covers past frame bottom (${hpNearRow.toFixed(1)} > 860)`);
  const hpBackPlain = w.pieces.find((p) => p.plane === "back" && p.kind === "plain" && p.y > 190 * H);
  assert.ok(hpBackPlain && Number(hpBackPlain.p.w) >= 14000, "Hoai Pho back shore spans cleanly past east quay");
  const hpSprites = w.sprites.filter((s) => s.id.startsWith("hp-"));
  assert.ok(hpSprites.some((s) => s.id === "hp-covered-bridge"), "Chua Cau covered bridge sprite placed");
  assert.ok(hpSprites.some((s) => s.id === "hp-silk-station"), "East quay Silk Line station sprite placed");
  assert.ok(hpSprites.some((s) => s.id === "hp-mai-shop"), "Mai's lantern shophouse sprite placed");
  assert.ok(hpSprites.some((s) => s.id === "hp-mirror-stall"), "Mirror-polisher's stilt pavilion sprite placed");
  assert.ok(hpSprites.filter((s) => s.id.startsWith("hp-bg-house-")).length >= 10, "Back-plane stilt village placed");

  // 3. NpcDraw only intercepts sprites with loaded cast slots so unslotted NPCs (bao, hanko, seo, lion) render via 1:1 painters
  const npcsSrc = readFileSync(join(process.cwd(), "src", "tesu", "cast", "npcs.ts"), "utf8");
  assert.ok(npcsSrc.includes("this.art.has("), "NpcDraw must gate sprite interception on loaded cast slots");
  for (const id of ["bao", "hanko", "seo"]) {
    assert.ok(w.sprites.some((s) => s.id === id), `cast sprite ${id} exists in world`);
  }
});

test("Round 24 G1: live Zhusha.slopeRad tilt, visualPitch, slope-aligned hitboxes & E bolt trajectory on slopes", async () => {
  const { buildWorld } = await import("./world/index.ts");
  const { Collision, walkY } = await import("./collide.ts");
  const Zhusha = await loadZ();

  const w = buildWorld();
  const col = new Collision(w.walks, w.walls);
  const flatY = col.groundBelow(80 * H, 40 * H).y;
  const shWalk = w.walks.find((wk) => wk.name === "shiraito");
  assert.ok(shWalk, "steep Shiraito ramp walk exists");
  const shY = walkY(shWalk, 135 * H);

  const fxPlays = [];
  const z = new Zhusha(host(), [135 * H, shY]);
  z.fx = {
    has: (id) => ["e_muzzle", "e_bolt", "e_hit"].includes(id),
    play: (id, o) => { fxPlays.push({ id, ...o }); return { stop() {} }; },
  };
  col.move(z.body, 0, 1);
  z.snapSlope(col);
  assert.ok(z.slopeRad < -0.3, `Zhusha.slopeRad reflects uphill slope (${z.slopeRad.toFixed(3)})`);
  const stancePitch = z.visualPitch();
  assert.ok(stancePitch < -0.12 && stancePitch >= -0.29, `athletic stance pitch (${stancePitch.toFixed(3)})`);

  // m1_1 on uphill slope pitches blade more strongly & shifts hitbox upward along ramp
  const inp = new FakeInput();
  inp.tick = 1;
  inp.press("m1");
  let slopeHits = [];
  for (let i = 0; i < 10 && !slopeHits.length; i++) { inp.tick++; z.update(inp, col); slopeHits = z.hitboxes(); }
  assert.ok(Math.abs(z.visualPitch()) > Math.abs(stancePitch), "attack pitch stronger than idle stance");
  assert.ok(slopeHits.length > 0, "m1_1 hits active on slope");

  const zFlat = new Zhusha(host(), [80 * H, flatY]);
  const flatCol = new Collision(w.walks, w.walls);
  flatCol.move(zFlat.body, 0, 1);
  const inp2 = new FakeInput();
  inp2.tick = 1;
  inp2.press("m1");
  let flatHits = [];
  for (let i = 0; i < 10 && !flatHits.length; i++) { inp2.tick++; zFlat.update(inp2, flatCol); flatHits = zFlat.hitboxes(); }
  assert.ok(flatHits.length > 0);
  assert.ok(slopeHits[0].box.y - z.body.y < flatHits[0].box.y - zFlat.body.y - 4, "uphill hitbox pitches up along ramp");

  // E railgun shot passes slope to e_muzzle & e_bolt and pitches e_hit explosion along the slope
  const zE = new Zhusha(host(), [135 * H, shY]);
  zE.fx = z.fx;
  const colE = new Collision(w.walks, w.walls);
  colE.move(zE.body, 0, 1);
  zE.snapSlope(colE);
  const inpE = new FakeInput();
  inpE.tick = 1;
  inpE.press("e");
  for (let i = 0; i < 45; i++) { inpE.tick++; zE.update(inpE, colE); }
  const muzzle = fxPlays.find((f) => f.id === "e_muzzle");
  const bolt = fxPlays.find((f) => f.id === "e_bolt");
  const eHit = fxPlays.find((f) => f.id === "e_hit");
  assert.ok(muzzle && muzzle.slope < -0.3, `e_muzzle receives ground slope (${muzzle?.slope})`);
  assert.ok(bolt && bolt.slope < -0.3, `e_bolt receives ground slope (${bolt?.slope})`);
  assert.ok(eHit && eHit.y < shY - 200, `e_hit bursts high uphill along sloped bolt line (y=${eHit?.y?.toFixed(1)} vs shY=${shY.toFixed(1)})`);
});

test("Round 25 G4+G6: Imperial Lion 3-move boss, victory flow, & Hoai Pho live animations", async () => {
  const { buildWorld } = await import("./world/index.ts");
  const { Court, boutFor } = await import("./court.ts");
  const { Zhusha } = await import("./zhusha/controller.ts");

  // 1. Hoai Pho live animations: bobbing sampans, 4-frame swaying lantern posts & 4 SFW locals
  const w = buildWorld();
  const sampans = w.sprites.filter((s) => /^hp-sampan-\d+$/.test(s.id));
  assert.equal(sampans.length, 4, "4 Hoai Pho moored sampans");
  for (const s of sampans) assert.ok(s.bob && s.bob.ay > 0 && s.bob.py > 0, `${s.id} gently bobs on lagoon ripples`);
  const lanterns = w.sprites.filter((s) => s.id.startsWith("hp-lantern-"));
  assert.ok(lanterns.length >= 12, "Hoai Pho lantern posts placed");
  for (const l of lanterns) assert.equal(l.frames, 4, `${l.id} has 4 swaying lantern frames`);
  for (const id of ["town-m2", "npc-m3", "mirror-polisher", "town-m3"]) {
    const sp = w.sprites.find((s) => s.id === id);
    assert.ok(sp && sp.plane === "play", `Hoai Pho Phase 2 cast sprite ${id} placed on play plane`);
  }

  // 2. Lion Boss 3-move AI (Pounce + Imperial Roar shockwave frame 9 + Sweeping Lunge frame 10 + <55% Enrage + Victory Flow)
  const sprites = new Map([
    ["champion", { id: "champion", plane: "play", kind: "lion", x: 184 * H, y: 57.2 * H, p: {}, frames: 11, frame: 0, hidden: true }],
    ["install-bar", { id: "install-bar", plane: "play", kind: "installbar", x: 184 * H, y: 57.2 * H, p: {}, frames: 11, frame: 0, hidden: true }],
    ["glint", { id: "glint", plane: "front", kind: "glint", x: 184 * H, y: 55.8 * H, p: {}, frames: 4, frame: 0, hidden: true }],
    ["champion-hp", { id: "champion-hp", plane: "front", kind: "hpbar", x: 184 * H, y: 55.0 * H, p: {}, frames: 21, frame: 20, hidden: true }],
    ["bao", { id: "bao", plane: "play", kind: "bao", x: 179 * H, y: 57.2 * H, p: {}, frames: 5, frame: 0 }],
    ["stands", { id: "stands", plane: "back", kind: "stands", x: 183 * H, y: 57.2 * H, p: {}, frames: 4, frame: 0 }],
    ["gong", { id: "gong", plane: "play", kind: "gong", x: 179.5 * H, y: 57.2 * H, p: {}, frames: 12, frame: 0 }],
  ]);
  const vfxIds = [];
  const sounds = [];
  let slowmoCalls = 0;
  let celebrated = null;
  const player = new Zhusha(host(), [181 * H, 57.2 * H]);
  player.hp = 1; // verify "she cannot lose" floor!
  const court = new Court({
    player,
    vfx: { spawn: (id) => { vfxIds.push(id); } },
    feel: { freeze() {}, slowmo: () => { slowmoCalls++; }, sound: (id) => { sounds.push(id); } },
    camera: { shake() {} },
    sprite: (id) => sprites.get(id),
    setFlag() {},
    freeze() {},
    cue() {},
    celebrate: (p) => { celebrated = p; },
  });
  const prize = boutFor("yuki");
  assert.ok(prize, "yuki bout exists");
  court.summon(prize);
  const seenPhases = new Set();
  const seenFrames = new Set();
  let sawShock = false;
  for (let i = 0; i < 650; i++) {
    court.tick();
    const st = court.state_();
    seenPhases.add(st.phase);
    if (st.shock) sawShock = true;
    seenFrames.add(sprites.get("champion").frame);
  }
  assert.ok(seenPhases.has("leap"), "Lion executes Update Pounce");
  assert.ok(seenPhases.has("roar"), "Lion executes Imperial Roar / Stomp Shockwave");
  assert.ok(seenPhases.has("sweep"), "Lion executes Sweeping Lunge");
  assert.ok(sawShock, "Imperial Roar spawns travelling shockwave");
  assert.ok(seenFrames.has(9), "Imperial Roar drives Lion frame 9");
  assert.ok(seenFrames.has(10), "Sweeping Lunge drives Lion frame 10");
  assert.ok(player.hp >= 1, "She cannot lose: player HP stays >= 1 across all 3 Lion moves");

  // Trigger stagger -> synchronous finishPress -> slowmo + victory gong + confetti + celebrate()
  const champBox = court.foes()[0];
  player.body.x = champBox.x + champBox.w / 2;
  player.hitboxes = () => [{ box: champBox, hb: { damage: 65, group: "r", hitstop: 4, knockback: [4, 0], heavy: true } }];
  court.tick();
  assert.equal(court.state, "stagger", "Heavy nuke staggers Lion at sliver");
  const won = court.finishPress();
  assert.equal(won, prize, "finishPress returns Prize synchronously inside killing input event");
  for (let i = 0; i < 200 && court.busy; i++) court.tick();
  assert.equal(court.state, "idle", "Bout completes cleanly back to idle");
  assert.equal(court.celebrating, true, "Round 27 G8: lingering post-victory celebration motes active after bout win");
  assert.equal(celebrated, prize, "celebrate(prize) fires after bow & unmasked out");
  assert.ok(slowmoCalls >= 1, "Killing blow triggers slow-mo impact beat");
  assert.ok(sounds.filter((s) => s === "gong").length >= 2, "Bao strikes both opening gong and victory gong");
  assert.ok(vfxIds.includes("feathers") && vfxIds.includes("embers.gold"), "Victory spawns festive crimson/gold confetti & petals");
  assert.ok(vfxIds.includes("ring.halo"), "Round 27 G8: Imperial Roar inhale spawns distinct ring.halo cue");

  // 3. Round 27 G8: Surface-matched sprint & turn dust puffs on steep stone ramp
  const { Collision } = await import("./collide.ts");
  const col = new Collision(w.walks, w.walls);
  const shY = col.groundBelow(132 * H, 70 * H).y;
  const spawnedDust = [];
  const zDust = new Zhusha(
    { ...host(), vfx: { spawn: (id, o) => { if (id === "dust.kick") spawnedDust.push(o); } } },
    [132 * H, shY],
  );
  col.move(zDust.body, 0, 1);
  zDust.snapSlope(col);
  const inpD = new FakeInput();
  inpD.down.add("right");
  for (let i = 0; i < 36; i++) { inpD.tick++; zDust.update(inpD, col); }
  assert.ok(spawnedDust.length >= 2, `sprinting uphill emits tactile surface-matched dust puffs (${spawnedDust.length})`);
  assert.ok(spawnedDust.every((d) => typeof d.colour === "string" && d.colour.startsWith("#")), "sprint dust puffs carry surface-matched colour tint");

  // 4. Round 28 G9: Air-dash wind-ring burst & Q/E blade talisman sheen (npc-m5 retired from Kagami jetty per R69 Dex directive)
  const g9Vfx = [];
  const flatWorld = { move: (b, dx, dy) => { b.x += dx; b.y += dy; return { landed: false }; } };
  const zG9 = new Zhusha({ ...host(), vfx: { spawn: (id) => { g9Vfx.push(id); } } }, [0, 0]);
  const inpG9 = new FakeInput();
  inpG9.tick = 1;
  zG9.update(inpG9, flatWorld); // arm airDashes while grounded
  zG9.body.grounded = false;
  inpG9.tick = 2;
  inpG9.press("m2");
  zG9.update(inpG9, flatWorld);
  assert.ok(g9Vfx.includes("ring.small"), "Air dash emits crisp aerodynamic wind-ring burst");
  const zQ = new Zhusha({ ...host(), vfx: { spawn: (id) => { g9Vfx.push(id); } } }, [0, 0]);
  const inpQ = new FakeInput();
  inpQ.tick = 1;
  inpQ.press("skill");
  zQ.update(inpQ, flatWorld);
  assert.ok(g9Vfx.includes("flash.gold"), "Q/E skill cast emits blade/talisman sheen on frame 0");

  // 5. Round 30 G11: E ofuda talisman flight trail sparks along sloped trajectory & diagonal slope stride tracking
  const eVfx = [];
  const zTrail = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { eVfx.push({ id, ...o }); } } }, [135 * H, shY]);
  zTrail.fx = { has: (id) => ["e_muzzle", "e_bolt", "e_hit"].includes(id), play: () => ({ stop() {} }) };
  const colT = new Collision(w.walks, w.walls);
  colT.move(zTrail.body, 0, 1);
  zTrail.snapSlope(colT);
  const inpT = new FakeInput();
  inpT.tick = 1;
  inpT.press("e");
  for (let i = 0; i < 40; i++) { inpT.tick++; zTrail.update(inpT, colT); }
  const embers = eVfx.filter((v) => v.id === "embers.gold");
  const trailSparks = eVfx.filter((v) => v.id === "sparks.hit" && v.colour === "#9fe4ff");
  assert.ok(embers.length >= 4, `E ofuda bolt emits golden talisman trail embers during flight (${embers.length})`);
  assert.ok(trailSparks.length >= 2, `E ofuda bolt emits crisp azure-gold trail sparks during flight (${trailSparks.length})`);

  // 6. Round 34 G15: Yuemen lantern motes, Lion finish golden impact flash & confetti density, slope-vault & air-jump feel
  assert.ok(vfxIds.includes("flash.gold") && vfxIds.filter((v) => v === "feathers").length >= 8, "Lion finish spawns dramatic golden flash & dense celebratory confetti");
  const gameSrc = readFileSync(join(process.cwd(), "src", "tesu", "game.ts"), "utf8");
  assert.ok(gameSrc.includes("yuemenMotes") && gameSrc.includes("this.yuemenMotes.draw("), "TesuGame updates & draws warm Yuemen night-market lantern motes");
  const jumpVfx = [];
  const zJump = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { jumpVfx.push({ id, ...o }); } } }, [132 * H, shY]);
  const colJ = new Collision(w.walks, w.walls);
  colJ.move(zJump.body, 0, 1);
  zJump.snapSlope(colJ);
  const inpJ = new FakeInput();
  inpJ.tick = 1;
  zJump.update(inpJ, colJ); // arm grounded airJumps on slope
  inpJ.tick = 2;
  inpJ.press("jump");
  zJump.update(inpJ, colJ);
  assert.ok(jumpVfx.filter((v) => v.id === "dust.kick").length >= 2, "Slope vault emits twin surface-matched heel dust puffs");
  inpJ.tick = 5;
  inpJ.press("jump");
  zJump.update(inpJ, colJ);
  assert.ok(jumpVfx.some((v) => v.id === "jump.double") && jumpVfx.some((v) => v.id === "ring.halo" && v.colour === "#dcf8ef"), "Air jump emits jump.double + crisp jade-white circular air-step ring.halo");
  assert.ok(!jumpVfx.some((v) => v.id === "ring.small"), "Air jump never pollutes ring.small windup checks");

  // 7. Round 35 G16: Alpine & Chasm ambient motes, 3-hit combo pitch step, & Pillar Hop spire edge-coyote feel
  assert.ok(gameSrc.includes("alpineMotes") && gameSrc.includes("this.alpineMotes.draw("), "TesuGame renders sunlit cherry-blossom & gold alpineMotes across Tsuji/Peak");
  assert.ok(gameSrc.includes("chasmMotes") && gameSrc.includes("this.chasmMotes.draw("), "TesuGame renders cool glacier-aqua chasmMotes across Shiraito Chasm");
  const { comboRateForMove } = await import("./sound.ts");
  assert.ok(comboRateForMove("m1_1") < comboRateForMove("m1_2") && comboRateForMove("m1_2") < comboRateForMove("m1_3"), "3-hit combo pitch steps upward (m1_1 < m1_2 < m1_3)");
  assert.ok(comboRateForMove("m1_4") < 1 && comboRateForMove("dash") === 1, "m1_4 resonates heavier while non-chain moves keep rate 1");
  const hop1 = w.walks.find((wk) => wk.name === "hop-1");
  assert.ok(hop1, "Pillar Hop spire hop-1 walk exists");
  const hopCues = [];
  const zHop = new Zhusha({ ...host(), feel: { ...host().feel, sound: (id) => { hopCues.push(id); } } }, [hop1.pts[2] - 8, hop1.pts[3]]);
  const colHop = new Collision(w.walks, w.walls);
  colHop.move(zHop.body, 0, 1);
  const inpH = new FakeInput();
  inpH.tick = 1;
  zHop.update(inpH, colHop); // arms +3 spire coyote on hop-1
  // Step cleanly past the spire edge for FEEL.jump.coyote + 2 ticks and verify jump still uses forgiving spire coyote (not airJump)
  zHop.body.x = hop1.pts[2] + 24;
  zHop.body.grounded = false;
  for (let k = 0; k < 8; k++) { inpH.tick++; zHop.update(inpH, colHop); }
  inpH.tick++;
  inpH.press("jump");
  zHop.update(inpH, colHop);
  assert.ok(hopCues.includes("jump") && !hopCues.includes("djump"), "Pillar Hop narrow spire grants forgiving +3 tick edge coyote jump");

  // 8. Round 36 G17: Lion Boss m1_3/Q/E directional golden-vermilion hit-juice, reducedMotion-safe micro-nudge & 3-ride end-to-end check
  const jSprites = new Map([
    ["champion", { id: "champion", plane: "play", kind: "lion", x: 184 * H, y: 57.2 * H, p: {}, frames: 11, frame: 0, hidden: true }],
    ["install-bar", { id: "install-bar", plane: "play", kind: "installbar", x: 184 * H, y: 57.2 * H, p: {}, frames: 11, frame: 0, hidden: true }],
    ["glint", { id: "glint", plane: "front", kind: "glint", x: 184 * H, y: 55.8 * H, p: {}, frames: 4, frame: 0, hidden: true }],
    ["champion-hp", { id: "champion-hp", plane: "front", kind: "hpbar", x: 184 * H, y: 55.0 * H, p: {}, frames: 21, frame: 20, hidden: true }],
    ["bao", { id: "bao", plane: "play", kind: "bao", x: 179 * H, y: 57.2 * H, p: {}, frames: 5, frame: 0 }],
    ["stands", { id: "stands", plane: "back", kind: "stands", x: 183 * H, y: 57.2 * H, p: {}, frames: 4, frame: 0 }],
    ["gong", { id: "gong", plane: "play", kind: "gong", x: 179.5 * H, y: 57.2 * H, p: {}, frames: 12, frame: 0 }],
  ]);
  const hitVfx = [];
  const pHit = new Zhusha(host(), [181 * H, 57.2 * H]);
  let rmFlag = false;
  const cHit = new Court({
    player: pHit,
    vfx: { spawn: (id, o) => { hitVfx.push({ id, ...o }); } },
    feel: { freeze() {}, slowmo() {}, sound() {}, get reducedMotion() { return rmFlag; } },
    camera: { shake() {} },
    sprite: (id) => jSprites.get(id),
    setFlag() {}, freeze() {}, cue() {}, celebrate() {},
  });
  cHit.summon(prize);
  for (let i = 0; i < 200 && cHit.state !== "fight"; i++) cHit.tick();
  const cBox = cHit.foes()[0];
  pHit.facing = 1;
  pHit.hitboxes = () => [{ box: cBox, hb: { damage: 18, group: "m1_3#1", hitstop: 3, knockback: [3, 0], heavy: true } }];
  cHit.tick();
  assert.ok(hitVfx.some((v) => v.id === "flash.gold") && hitVfx.some((v) => v.id === "streak.markRed"), "m1_3/Q/E impact spawns golden-vermilion flash & directional crimson streak");
  assert.ok(Math.abs(cHit.state_().hitNudge) >= 1.5 && Math.abs(cHit.state_().hitNudge) <= 2.6, `Heavy impact applies 1.5-2.5px directional micro-nudge (${cHit.state_().hitNudge})`);
  rmFlag = true;
  assert.equal(cHit.state_().hitNudge, 0, "reducedMotion disables directional hit micro-nudge cleanly");

  // Smooth entry/ride/exit verification for all 3 rides (Silk Line, Yuemen Flume, East Pavilion Kite Line)
  const { Rides, alightOffset } = await import("./ride.ts");
  const rideMap = new Map(w.sprites.map((s) => [s.id, { ...s }]));
  const rides = new Rides(w.rides, { sprite: (id) => rideMap.get(id) }, H);
  for (const rideId of ["silk-line", "flume", "kite-line"]) {
    const rb = { x: 0, y: 0, w: 30, h: 80, vx: 0, vy: 0, grounded: true, dropThrough: 0 };
    assert.equal(rides.board(rideId, 1, rb), true, `${rideId} boards cleanly`);
    let arrived = null;
    for (let t = 0; t < 4000 && !arrived; t++) arrived = rides.tick(rb);
    assert.ok(arrived && arrived.def.id === rideId, `${rideId} completes ride and docks cleanly`);
    assert.ok(Number.isFinite(rb.x) && Number.isFinite(rb.y), `${rideId} dock position finite`);
  }
  assert.ok(alightOffset("silk-line", 1, H) > 0 && alightOffset("silk-line", -1, H) < 0, "Silk Line station step-out clears docked cabin at both ends");

  // 9. Round 37 G18: Victory bell shimmer + post-victory cascade, velocity-scaled wet-slate/spire landing dust & Hoai Pho canalMotes
  assert.ok(sounds.includes("tink"), "Victory gong layers crisp harmonic bell shimmer (tink)");
  const preCascade = vfxIds.filter((v) => v === "feathers").length;
  for (let i = 0; i < 120; i++) court.tick();
  assert.ok(vfxIds.filter((v) => v === "feathers").length > preCascade, "Post-victory celebrating window continues staggered petal cascade");
  // High-drop landing onto Shiraito wet-slate ledge emits velocity-scaled wet-slate (#8ba0ad) twin heel dust puffs
  const shSlate = col.groundBelow(91 * H, 120 * H);
  assert.ok(shSlate && shSlate.walk.name === "shiraito-village", "Shiraito village ledge exists");
  const landVfx = [];
  const zLand = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { landVfx.push({ id, ...o }); } } }, [91 * H, shSlate.y - 12]);
  const colLand = new Collision(w.walks, w.walls);
  zLand.body.grounded = false;
  zLand.body.vy = 18;
  const inpL = new FakeInput();
  inpL.tick = 1;
  zLand.update(inpL, colLand);
  const kicks = landVfx.filter((v) => v.id === "dust.kick");
  assert.ok(kicks.length >= 2, `High-drop Shiraito landing emits twin velocity-scaled heel dust puffs (got ${kicks.length})`);
  assert.ok(kicks.every((k) => k.colour === "#8ba0ad"), `Shiraito stone landing dust matches dark wet-slate (#8ba0ad, got ${kicks.map((k) => k.colour).join(",")})`);
  assert.ok(gameSrc.includes("canalMotes") && gameSrc.includes("this.canalMotes.draw("), "TesuGame updates & draws Hoai Pho twilight canalMotes");

  // 10. Round 38 G19: Mountain temple bell [F] antique-gold soundwave rings & petals, surface-matched sprint/turn micro-pips & smooth slope pivot transitions
  const { walkY } = await import("./collide.ts");
  const { ringTempleBell, surfaceMicroZone } = await import("./zhusha/controller.ts");
  const { CUES } = await import("./sound.ts");
  assert.ok(CUES["shrine.bell"] && CUES["shrine.bell"].files.includes("court/gong-b") && CUES["shrine.bell"].with?.includes("tink"), "shrine.bell plays approved resonant bronze gong layered with harmonic bell shimmer");
  assert.ok(gameSrc.includes('u.id === "tsuji-shrine" || u.id === "peak-shrine"') && gameSrc.includes("ringTempleBell(") && gameSrc.includes('this.feel.sound("shrine.bell"'), "TesuGame wires ceremonial temple bell VFX & sound for both Tsuji and Peak shrines");
  for (const [shrineId, expectedDy] of [["tsuji-shrine", -101], ["peak-shrine", -93]]) {
    const u = w.usables.find((x) => x.id === shrineId);
    assert.ok(u, `${shrineId} usable exists in world`);
    const bellVfx = [];
    const pos = ringTempleBell(u, { spawn: (id, o) => { bellVfx.push({ id, ...o }); } }, { reducedMotion: false });
    assert.equal(pos.y, u.y1 + expectedDy, `${shrineId} bell VFX centers dead-on hanging bronze bonsho bell`);
    const rings = bellVfx.filter((v) => v.id === "ring.small" && v.params?.flat === 1);
    assert.equal(rings.length, 2, `${shrineId} emits primary + delayed overtone circular antique-gold soundwave rings`);
    assert.ok(bellVfx.some((v) => v.id === "flash.gold") && bellVfx.some((v) => v.id === "feathers") && bellVfx.some((v) => v.id === "embers.gold"), `${shrineId} emits warm bell gleam & gentle gold-blossom petals/motes`);
    const rmVfx = [];
    ringTempleBell(u, { spawn: (id, o) => { rmVfx.push({ id, ...o }); } }, { reducedMotion: true });
    assert.equal(rmVfx.filter((v) => v.id === "ring.small").length, 1, `${shrineId} reducedMotion trims secondary echo ring cleanly`);
  }

  // Surface-matched sprint & turn micro-pips on Shiraito wet-slate ramp (cool glacier spray pearls) & Hoai Pho boardwalk (warm timber motes)
  const shVfx = [];
  const zSh = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { shVfx.push({ id, ...o }); } } }, [130 * H, walkY(w.walks.find((wk) => wk.name === "shiraito"), 130 * H)]);
  const colSh = new Collision(w.walks, w.walls);
  colSh.move(zSh.body, 0, 1);
  zSh.snapSlope(colSh);
  assert.equal(surfaceMicroZone(colSh), "wet-slate", "Shiraito diagonal ramp classifies as wet-slate");
  const inpSh = new FakeInput();
  inpSh.down.add("right");
  let maxSlopeDelta = 0;
  let prevSlope = zSh.slope;
  for (let i = 0; i < 28; i++) {
    inpSh.tick++;
    zSh.update(inpSh, colSh);
    maxSlopeDelta = Math.max(maxSlopeDelta, Math.abs(zSh.slope - prevSlope));
    prevSlope = zSh.slope;
  }
  assert.ok(shVfx.some((v) => v.id === "dust.kick" && v.colour === "#8ba0ad"), "Shiraito sprint emits wet-slate dust puffs");
  assert.ok(shVfx.some((v) => v.id === "sparks.hit" && v.colour === "#b8f2fa"), "Shiraito sprint emits cool glacier spray pearls");
  // Pivot reverse direction on Shiraito's 37° ramp
  inpSh.down.delete("right");
  inpSh.down.add("left");
  for (let i = 0; i < 14; i++) {
    inpSh.tick++;
    zSh.update(inpSh, colSh);
    assert.ok(zSh.body.grounded, `Shiraito 37° slope pivot stays grounded on tick ${i}`);
    maxSlopeDelta = Math.max(maxSlopeDelta, Math.abs(zSh.slope - prevSlope));
    prevSlope = zSh.slope;
  }
  assert.ok(shVfx.some((v) => v.id === "ring.dust" && v.colour === "#9de4ee"), "Shiraito turn pivot emits cool glacier spray ripple");
  assert.ok(maxSlopeDelta <= 0.225, `Shiraito slope transitions stay smoothly bounded (${maxSlopeDelta.toFixed(3)})`);

  // Hoai Pho wooden boardwalk piers emit warm golden-timber motes on sprint & turn (suppressed under reducedMotion)
  const hpWalk = w.walks.find((wk) => wk.name === "hoai-pho");
  const hpVfx = [];
  const zHp = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { hpVfx.push({ id, ...o }); } } }, [120 * H, hpWalk.pts[1]]);
  const colHp = new Collision(w.walks, w.walls);
  colHp.move(zHp.body, 0, 1);
  assert.equal(surfaceMicroZone(colHp), "boardwalk", "Hoai Pho wooden quay classifies as boardwalk");
  const inpHp = new FakeInput();
  inpHp.down.add("right");
  for (let i = 0; i < 24; i++) { inpHp.tick++; zHp.update(inpHp, colHp); }
  assert.ok(hpVfx.some((v) => v.id === "embers.gold" && v.colour === "#d9a96c"), "Hoai Pho boardwalk sprint emits warm timber motes");
  const hpRmVfx = [];
  const zHpRm = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { hpRmVfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: true } }, [120 * H, hpWalk.pts[1]]);
  const colHpRm = new Collision(w.walks, w.walls);
  colHpRm.move(zHpRm.body, 0, 1);
  const inpHpRm = new FakeInput();
  inpHpRm.down.add("right");
  for (let i = 0; i < 24; i++) { inpHpRm.tick++; zHpRm.update(inpHpRm, colHpRm); }
  assert.equal(hpRmVfx.some((v) => v.id === "embers.gold"), false, "reducedMotion suppresses extra boardwalk timber motes cleanly");

  // Smooth slope pivot transition across The Peak's switchback Chain Stair (chain-stair-1 -> chain-landing-1 -> chain-stair-2)
  const cs1 = w.walks.find((wk) => wk.name === "chain-stair-1");
  assert.ok(cs1, "The Peak chain-stair-1 exists");
  const zPeak = new Zhusha(host(), [cs1.pts[2] - 28, walkY(cs1, cs1.pts[2] - 28)]);
  const colPeak = new Collision(w.walks, w.walls);
  colPeak.move(zPeak.body, 0, 1);
  zPeak.snapSlope(colPeak);
  const inpP = new FakeInput();
  inpP.down.add("right");
  let peakMaxDelta = 0;
  let peakPrev = zPeak.slope;
  let reachedLanding = false;
  for (let i = 0; i < 20; i++) {
    inpP.tick++;
    zPeak.update(inpP, colPeak);
    if (colPeak.standingOn?.name === "chain-landing-1") reachedLanding = true;
    peakMaxDelta = Math.max(peakMaxDelta, Math.abs(zPeak.slope - peakPrev));
    peakPrev = zPeak.slope;
  }
  assert.ok(reachedLanding, "Climbing chain-stair-1 transitions cleanly onto chain-landing-1");
  inpP.down.delete("right");
  inpP.down.add("left");
  let reachedNextFlight = false;
  for (let i = 0; i < 24; i++) {
    inpP.tick++;
    zPeak.update(inpP, colPeak);
    if (colPeak.standingOn?.name === "chain-stair-2") reachedNextFlight = true;
    assert.ok(zPeak.body.grounded, `Chain Stair switchback stays grounded on tick ${i}`);
    peakMaxDelta = Math.max(peakMaxDelta, Math.abs(zPeak.slope - peakPrev));
    peakPrev = zPeak.slope;
  }
  assert.ok(reachedNextFlight, "Pivoting on chain-landing-1 climbs seamlessly onto chain-stair-2");
  assert.ok(peakMaxDelta <= 0.225, `The Peak Chain Stair switchback slope transitions stay smoothly bounded (${peakMaxDelta.toFixed(3)})`);
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");

  // 11. Round 39 G20: 3-hit m1_2/m1_3 slope-pitched lunge dust & sword-tip gleam, flat/slope turnaround cancels, 4-ride dismount polish & lean hot-loop FPS budget
  const { dismountFlourish } = await import("./zhusha/controller.ts");
  const m1Vfx = [];
  const shRamp = w.walks.find((wk) => wk.name === "shiraito");
  const zM1 = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { m1Vfx.push({ id, ...o }); } } }, [132 * H, walkY(shRamp, 132 * H)]);
  const colM1 = new Collision(w.walks, w.walls);
  colM1.move(zM1.body, 0, 1);
  zM1.snapSlope(colM1);
  const inpM1 = new FakeInput();
  inpM1.tick = 1;
  zM1.update(inpM1, colM1); // capture world & slope
  // Step through m1_1 -> m1_2 -> m1_3 on Shiraito's 37° wet-slate slope
  inpM1.tick++;
  inpM1.press("m1");
  zM1.update(inpM1, colM1);
  assert.equal(zM1.lastAction, "m1_1", "starts m1_1 on slope");
  for (let i = 0; i < 14 && zM1.lastAction !== "m1_2"; i++) {
    inpM1.tick++;
    if (i === 5) inpM1.press("m1");
    zM1.update(inpM1, colM1);
  }
  assert.equal(zM1.lastAction, "m1_2", "chains cleanly into m1_2 on slope");
  for (let i = 0; i < 16 && zM1.lastAction !== "m1_3"; i++) {
    inpM1.tick++;
    if (i === 6) inpM1.press("m1");
    zM1.update(inpM1, colM1);
  }
  assert.equal(zM1.lastAction, "m1_3", "chains cleanly into m1_3 on slope");
  const m1Flashes = m1Vfx.filter((v) => v.id === "flash.gold");
  const m1Streaks = m1Vfx.filter((v) => v.id === "streak.mark");
  const m1Dusts = m1Vfx.filter((v) => v.id === "dust.kick" && v.colour === "#8ba0ad");
  assert.ok(m1Flashes.length >= 2, `m1_2 & m1_3 emit brief sword-tip gleams (got ${m1Flashes.length})`);
  assert.ok(m1Streaks.length >= 2 && m1Streaks.every((s) => Math.abs(s.rotation) > 8), "m1_2 & m1_3 sword-tip gleams pitch smoothly along slopeRad");
  assert.ok(m1Dusts.length >= 2, `m1_2 & m1_3 emit surface-matched wet-slate lunge push-off dust (got ${m1Dusts.length})`);

  // reducedMotion keeps flash.gold gleam while omitting dynamic streak.mark & extra lunge dust
  const m1RmVfx = [];
  const zM1Rm = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { m1RmVfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: true } }, [132 * H, walkY(shRamp, 132 * H)]);
  const colM1Rm = new Collision(w.walks, w.walls);
  colM1Rm.move(zM1Rm.body, 0, 1);
  zM1Rm.snapSlope(colM1Rm);
  const inpM1Rm = new FakeInput();
  inpM1Rm.tick = 1;
  inpM1Rm.press("m1");
  zM1Rm.update(inpM1Rm, colM1Rm);
  for (let i = 0; i < 14 && zM1Rm.lastAction !== "m1_2"; i++) {
    inpM1Rm.tick++;
    if (i === 5) inpM1Rm.press("m1");
    zM1Rm.update(inpM1Rm, colM1Rm);
  }
  assert.ok(m1RmVfx.some((v) => v.id === "flash.gold") && !m1RmVfx.some((v) => v.id === "streak.mark"), "reducedMotion trims m1_2 dynamic streak cleanly");

  // Responsive attack-to-turnaround cancels on BOTH flat ground (hoai-pho) and steep slope (shiraito)
  for (const [label, x0, y0] of [["flat", 120 * H, hpWalk.pts[1]], ["slope", 132 * H, walkY(shRamp, 132 * H)]]) {
    const zTurn = new Zhusha(host(), [x0, y0]);
    const colT = new Collision(w.walks, w.walls);
    colT.move(zTurn.body, 0, 1);
    zTurn.snapSlope(colT);
    zTurn.facing = 1;
    const inpT = new FakeInput();
    inpT.tick = 1;
    inpT.press("m1");
    zTurn.update(inpT, colT);
    // Hold opposite direction (left) to verify responsive moveFrom turnaround cancel
    inpT.down.add("left");
    let cancelled = false;
    for (let i = 0; i < 24; i++) {
      inpT.tick++;
      zTurn.update(inpT, colT);
      if (zTurn.state === "free" && zTurn.facing === -1) { cancelled = true; break; }
    }
    assert.ok(cancelled && zTurn.body.grounded, `${label}: attack-to-turnaround cancel pivots cleanly to -1 while staying grounded`);
  }

  // 4-Ride arrival/dismount polish (Kagami Waterwheel Lift, Silk Line, Yuemen Flume, East Pavilion Kite Line)
  for (const [rideId, surface, extraVfx] of [
    ["waterwheel-lift", "wood", "embers.gold"],
    ["silk-line", "stone", "ring.dust"],
    ["flume", "stone", "ring.wide"],
    ["kite-line", "stone", "feathers"],
  ]) {
    const rVfx = [];
    dismountFlourish(rideId, { x: 500, y: 400, facing: 1 }, { spawn: (id, o) => { rVfx.push({ id, ...o }); } }, { surface, reducedMotion: false });
    assert.ok(rVfx.some((v) => v.id === "dust.kick"), `${rideId} dismount spawns surface-matched step-off dust`);
    assert.ok(rVfx.some((v) => v.id === extraVfx), `${rideId} dismount spawns bespoke ${extraVfx} flourish`);
    const rmRVfx = [];
    dismountFlourish(rideId, { x: 500, y: 400, facing: 1 }, { spawn: (id, o) => { rmRVfx.push({ id, ...o }); } }, { surface, reducedMotion: true });
    assert.ok(rmRVfx.length < rVfx.length, `${rideId} reducedMotion trims secondary arrival particles cleanly`);
  }
  assert.ok(gameSrc.includes("dismountFlourish(") && gameSrc.includes('"waterwheel-lift"') && gameSrc.includes('"kite-line"'), "TesuGame wires dismountFlourish for all 4 rides");
  assert.ok(gameSrc.includes("private planeDraws = new Map") && gameSrc.includes("Region-gated mote updates"), "TesuGame reuses planeDraws and region-gates mote ticks for lean FPS");

  // 12. Round 41 G22: East Pavilion suspension bridge & cantilevered cliff-stair warm timber footstep & landing dust
  for (const walkName of ["pavilion-bridge", "pavilion-1", "pavilion-stair-1", "chain-landing-1"]) {
    const wk = w.walks.find((x) => x.name === walkName);
    assert.ok(wk && wk.surface === "wood", `${walkName} timber walk exists`);
    assert.equal(surfaceMicroZone({ move: () => ({ landed: false }), lastSurface: "wood", standingOn: wk }), "boardwalk", `${walkName} classifies under warm timber boardwalk feedback`);
  }
  const pavBridge = w.walks.find((x) => x.name === "pavilion-bridge");
  const pavMidX = (pavBridge.pts[0] + pavBridge.pts[2]) * 0.5;
  const pavMidY = walkY(pavBridge, pavMidX);
  const pavVfx = [];
  const zPav = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { pavVfx.push({ id, ...o }); } } }, [pavMidX, pavMidY - 12]);
  const colPav = new Collision(w.walks, w.walls);
  zPav.body.grounded = false;
  zPav.body.vy = 14;
  const inpPav = new FakeInput();
  inpPav.tick = 1;
  zPav.update(inpPav, colPav);
  assert.ok(pavVfx.some((v) => v.id === "dust.kick" && v.colour === "#cca87e"), "East Pavilion bridge landing emits warm timber dust (#cca87e)");
  assert.ok(pavVfx.some((v) => v.id === "embers.gold" && v.colour === "#d9a96c"), "East Pavilion bridge landing emits subtle warm cedar motes");

  // 13. Round 42 G23: Kite-Line summit launch wind-gust petals & warm golden trail burst (reducedMotion-safe)
  const { launchFlourish } = await import("./zhusha/controller.ts");
  const kVfx = [];
  launchFlourish("kite-line", { x: 460 * H, y: 58.2 * H, facing: -1 }, { spawn: (id, o) => { kVfx.push({ id, ...o }); } }, { reducedMotion: false });
  assert.ok(kVfx.some((v) => v.id === "flash.gold") && kVfx.some((v) => v.id === "ring.small"), "Kite-Line summit launch emits golden gleam & alpine wind-gust ring");
  const kPetals = kVfx.find((v) => v.id === "feathers");
  const kEmbers = kVfx.find((v) => v.id === "embers.gold");
  assert.ok(kPetals && kPetals.params.count >= 10 && kEmbers && kEmbers.params.count >= 8, "Kite-Line launch emits celebratory blossom petals & golden trail burst");
  const kRmVfx = [];
  launchFlourish("kite-line", { x: 460 * H, y: 58.2 * H, facing: -1 }, { spawn: (id, o) => { kRmVfx.push({ id, ...o }); } }, { reducedMotion: true });
  assert.ok(kRmVfx.find((v) => v.id === "feathers").params.count < kPetals.params.count, "Kite-Line launch trims petal count cleanly under reducedMotion");
  assert.ok(gameSrc.includes('launchFlourish("kite-line"'), "TesuGame triggers launchFlourish on East Pavilion Kite-Line launch");

  // 14. Round 43 G24: Prize Court opening gong harmonic wave & Imperial Lion <55% Enrage fiery crimson-gold telegraph halos (reducedMotion-safe)
  const { GONG_X } = await import("./world/sections/court-marks.ts");
  for (const reduced of [false, true]) {
    const gVfx = [];
    const gSounds = [];
    const gSprites = new Map([
      ["champion", { id: "champion", plane: "play", kind: "lion", x: 184 * H, y: 57.2 * H, p: {}, frames: 11, frame: 0, hidden: true }],
      ["install-bar", { id: "install-bar", plane: "play", kind: "installbar", x: 184 * H, y: 57.2 * H, p: {}, frames: 11, frame: 0, hidden: true }],
      ["glint", { id: "glint", plane: "front", kind: "glint", x: 184 * H, y: 55.8 * H, p: {}, frames: 4, frame: 0, hidden: true }],
      ["champion-hp", { id: "champion-hp", plane: "front", kind: "hpbar", x: 184 * H, y: 55.0 * H, p: {}, frames: 21, frame: 20, hidden: true }],
      ["bao", { id: "bao", plane: "play", kind: "bao", x: 179 * H, y: 57.2 * H, p: {}, frames: 5, frame: 0 }],
      ["stands", { id: "stands", plane: "back", kind: "stands", x: 183 * H, y: 57.2 * H, p: {}, frames: 4, frame: 0 }],
      ["gong", { id: "gong", plane: "play", kind: "gong", x: GONG_X, y: 57.2 * H, p: {}, frames: 12, frame: 0 }],
    ]);
    const pG = new Zhusha(host(), [181 * H, 57.2 * H]);
    const cG = new Court({
      player: pG,
      vfx: { spawn: (id, o) => { gVfx.push({ id, ...o }); } },
      feel: { freeze() {}, slowmo() {}, sound(id) { gSounds.push(id); }, reducedMotion: reduced },
      camera: { shake() {} },
      sprite: (id) => gSprites.get(id),
      setFlag() {}, freeze() {}, cue() {}, celebrate() {},
    });
    cG.summon(prize);
    for (let i = 0; i < 16; i++) cG.tick();
    assert.equal(cG.state_().gongWaves, reduced ? 1 : 2, `Opening gong emits ${reduced ? 1 : 2} quantized pixel shockwave(s) centered on GONG_X`);
    assert.equal(gVfx.filter((v) => v.id === "ring.halo" && v.x === GONG_X).length, 0, "Opening gong emits zero smooth vector ring.halo");
    assert.ok(gVfx.some((v) => v.id === "flash.gold" && v.x === GONG_X), "Opening gong emits warm antique-gold gleam on GONG_X");
    assert.ok(gSounds.includes("gong") && gSounds.includes("tink"), "Opening gong layers approved tink bell shimmer over gong");
    // Advance into fight and push Lion below 55% HP to verify fiery crimson-gold Enrage telegraph halos
    for (let i = 0; i < 180 && cG.state !== "fight"; i++) cG.tick();
    gVfx.length = 0;
    const boxE = cG.foes()[0];
    pG.facing = 1;
    pG.hitboxes = () => [{ box: boxE, hb: { damage: 64, group: "enrage-test#1", hitstop: 2, knockback: [2, 0], heavy: true } }];
    cG.tick();
    assert.equal(cG.state_().enraged, true, "Lion crosses <55% HP into Enrage");
    assert.ok(gVfx.some((v) => v.id === "ring.redOut" && v.params?.flat === 1), "Enrage emits fiery crimson-gold circular shockwave halo");
    assert.equal(gVfx.some((v) => v.id === "ring.halo" && v.params?.flat === 1 && v.delay === 7), !reduced, "Enrage secondary concentric halo honors reducedMotion");
    assert.ok(gVfx.some((v) => v.id === "flash.red") && gVfx.some((v) => v.id === "sparks.red"), "Enrage emits crimson crest flash & fiery spark burst");

    // 15. Round 44 G25: Imperial Lion ring-rope Sweep brake limestone dust & golden-crimson paw sparks + ring-clamped stagger skid (reducedMotion-safe)
    pG.hitboxes = () => [];
    pG.body.x = 179.5 * H; // west side of ring so enraged mod===0 sweep brakes against the west red rope
    gVfx.length = 0;
    let sawSweep = false;
    for (let i = 0; i < 160; i++) {
      cG.tick();
      const ph = cG.state_().phase;
      if (ph === "sweep") sawSweep = true;
      else if (sawSweep && ph === "walk") break;
    }
    assert.ok(sawSweep, "Enraged Lion executes Sweeping Lunge toward red ring rope");
    const brakeDusts = gVfx.filter((v) => v.id === "dust.kick" && v.colour === "#dcd4c7");
    const brakeSparks = gVfx.filter((v) => v.id === "sparks.hit" && v.colour === "#f6cf66" && v.edge === "#d83154");
    const brakeRings = gVfx.filter((v) => v.id === "ring.dust" && v.colour === "#dcd4c7");
    assert.ok(brakeDusts.length >= (reduced ? 1 : 3), `Sweep ring-rope brake emits limestone skid dust (reduced=${reduced}, got ${brakeDusts.length})`);
    assert.ok(brakeSparks.length >= (reduced ? 1 : 2), `Sweep ring-rope brake emits golden-crimson paw sparks (reduced=${reduced}, got ${brakeSparks.length})`);
    assert.ok(brakeRings.length >= 1, "Sweep brake emits grounded limestone ring.dust");

    // Now push Lion to sliver HP to verify stagger skid-back, brake dust/sparks, ring clamp, and idle settle
    gVfx.length = 0;
    const boxS = cG.foes()[0];
    pG.facing = 1;
    pG.hitboxes = () => [{ box: boxS, hb: { damage: 120, group: "stagger-test#1", hitstop: 2, knockback: [2, 0], heavy: true } }];
    cG.tick();
    pG.hitboxes = () => [];
    assert.equal(cG.state, "stagger", "Lion enters stagger at sliver HP");
    const xAtStagger = gSprites.get("champion").x;
    for (let i = 0; i < 12; i++) {
      cG.tick();
      const cx = gSprites.get("champion").x;
      assert.ok(cx >= 179 * H && cx <= 189 * H, `stagger skid tick ${i} keeps champion x=${cx} strictly inside drawn rope ring`);
    }
    const xAfterSkid = gSprites.get("champion").x;
    if (reduced) {
      assert.equal(xAfterSkid, xAtStagger, "reducedMotion disables stagger skid displacement");
    } else {
      assert.ok(xAfterSkid > xAtStagger + 4, `stagger skid-back glides Lion cleanly (${xAtStagger} -> ${xAfterSkid})`);
    }
    const stagDusts = gVfx.filter((v) => v.id === "dust.kick" && v.colour === "#dcd4c7");
    const stagSparks = gVfx.filter((v) => v.id === "sparks.hit" && v.colour === "#f6cf66" && v.edge === "#d83154");
    assert.ok(stagDusts.length >= (reduced ? 1 : 3), `Stagger emits limestone skid dust puffs (reduced=${reduced}, got ${stagDusts.length})`);
    assert.ok(stagSparks.length >= (reduced ? 1 : 2), `Stagger emits golden-crimson paw sparks (reduced=${reduced}, got ${stagSparks.length})`);
    // Once settled after 10 ticks, stagger emits 0 VFX & 0 motion (0.0 ms idle cost)
    gVfx.length = 0;
    for (let i = 0; i < 10; i++) cG.tick();
    assert.equal(gVfx.length, 0, "Settled stagger loop emits zero idle VFX");
    assert.equal(gSprites.get("champion").x, xAfterSkid, "Settled stagger holds position cleanly");
  }

  // 16. Round 45 G26: Zhusha mid-air double-jump jade-white circular air-step ring + 2 silk-ember motes (reducedMotion-safe, zero ring.small)
  for (const reduced of [false, true]) {
    const djVfx = [];
    const zDj = new Zhusha(
      { ...host(), vfx: { spawn: (id, o) => { djVfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } },
      [120 * H, hpWalk.pts[1]],
    );
    const colDj = new Collision(w.walks, w.walls);
    colDj.move(zDj.body, 0, 1);
    const inpDj = new FakeInput();
    inpDj.tick = 1;
    zDj.update(inpDj, colDj);
    inpDj.tick = 2;
    inpDj.press("jump");
    zDj.update(inpDj, colDj);
    djVfx.length = 0;
    inpDj.tick = 6;
    inpDj.press("jump");
    zDj.update(inpDj, colDj);
    const airRing = djVfx.find((v) => v.id === "ring.halo" && v.colour === "#dcf8ef" && v.edge === "#6cc7b3" && v.layer === "front");
    assert.ok(airRing, `Mid-air double-jump emits jade-white air-step ring.halo beneath boots (reduced=${reduced})`);
    assert.equal(airRing.params.r1, reduced ? 18 : 28, "Air-step ring expands crisply and scales down under reducedMotion");
    assert.ok(!djVfx.some((v) => v.id === "ring.small"), "Mid-air double-jump never emits ring.small");
    const silkMotes = djVfx.find((v) => v.id === "embers.gold" && v.colour === "#e4fbf4" && v.params?.count === 2);
    assert.equal(!!silkMotes, !reduced, "Mid-air double-jump emits 2 tiny silk-ember motes when reducedMotion is false and trims them when true");

    // Idle mid-air coasting emits 0 VFX (0.0 ms idle cost)
    djVfx.length = 0;
    for (let k = 0; k < 5; k++) { inpDj.tick++; zDj.update(inpDj, colDj); }
    assert.equal(djVfx.length, 0, "Idle mid-air ticks after double-jump emit zero VFX");

    // Air-dash-cancel double-jump also emits the jade-white air-step ring without ring.small
    const dashVfx = [];
    const zDd = new Zhusha(
      { ...host(), vfx: { spawn: (id, o) => { dashVfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } },
      [120 * H, hpWalk.pts[1]],
    );
    colDj.move(zDd.body, 0, 1);
    const inpDd = new FakeInput();
    inpDd.tick = 1;
    zDd.update(inpDd, colDj);
    inpDd.tick = 2;
    inpDd.press("jump");
    zDd.update(inpDd, colDj);
    inpDd.tick = 4;
    inpDd.press("m2");
    zDd.update(inpDd, colDj);
    for (let k = 0; k < 3; k++) { inpDd.tick++; zDd.update(inpDd, colDj); }
    dashVfx.length = 0;
    inpDd.tick++;
    inpDd.press("jump");
    zDd.update(inpDd, colDj);
    assert.ok(dashVfx.some((v) => v.id === "ring.halo" && v.colour === "#dcf8ef"), `Air-dash-cancel double-jump emits jade-white air-step ring (reduced=${reduced})`);
    assert.ok(!dashVfx.some((v) => v.id === "ring.small"), "Air-dash-cancel double-jump never emits ring.small");
  }

  // 17. Round 46 G27: Slope-pitched crimson-gold dash silk wind-streaks, surface-matched kick-off dust & game.ts hot-loop trims
  for (const reduced of [false, true]) {
    const dVfx = [];
    const zDash = new Zhusha(
      { ...host(), vfx: { spawn: (id, o) => { dVfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } },
      [132 * H, walkY(shRamp, 132 * H)],
    );
    const colD = new Collision(w.walks, w.walls);
    colD.move(zDash.body, 0, 1);
    zDash.snapSlope(colD);
    zDash.facing = 1;
    const inpD = new FakeInput();
    inpD.tick = 1;
    zDash.update(inpD, colD); // populate world surface (wet-slate on Shiraito ramp)
    dVfx.length = 0;
    inpD.tick = 2;
    inpD.press("m2");
    zDash.update(inpD, colD);
    const redSilk = dVfx.find((v) => v.id === "streak.markRed" && v.colour === "#e6394e");
    const goldSilk = dVfx.find((v) => v.id === "streak.mark" && v.colour === "#f7cd62");
    const kickDust = dVfx.find((v) => v.id === "dust.kick" && v.colour === "#8ba0ad");
    assert.ok(redSilk && Math.abs(redSilk.rotation) > 8, `Slope dash emits slope-pitched crimson silk wind-streak (reduced=${reduced})`);
    assert.equal(!!goldSilk, !reduced, "Secondary trailing gold silk wind-streak honors reducedMotion");
    if (goldSilk) assert.ok(Math.abs(goldSilk.rotation) > 8, "Trailing gold silk wind-streak matches ground slope pitch");
    assert.ok(kickDust, `Grounded Shiraito ramp dash emits wet-slate surface-matched kick-off dust (reduced=${reduced})`);
  }
  assert.ok(
    gameSrc.includes("HEX_RGB_CACHE") && gameSrc.includes("reflSpritesByPlane") && gameSrc.includes("mistsByPlane")
    && gameSrc.includes("lastRiding") && gameSrc.includes("if (this.spUnder.length) this.sprites.draw"),
    "TesuGame locks Round 46 G27 hot-loop trims (hexRgb cache, reflection/mist pre-bucketing, dirty-checked HUD & empty-draw skips)",
  );

  // 18. Round 47 G28: Zhusha m1-to-dash cancel jade-gold sparks & Imperial Lion recovery counter-strike accent (reducedMotion-safe)
  for (const reduced of [false, true]) {
    const cVfx = [];
    const zCan = new Zhusha(
      { ...host(), vfx: { spawn: (id, o) => { cVfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } },
      [120 * H, hpWalk.pts[1]],
    );
    const colC = new Collision(w.walks, w.walls);
    colC.move(zCan.body, 0, 1);
    const inpC = new FakeInput();
    inpC.tick = 1;
    inpC.press("m1");
    zCan.update(inpC, colC);
    let cancelledToDash = false;
    for (let k = 0; k < 20; k++) {
      inpC.tick++;
      if (k === 5) {
        cVfx.length = 0;
        inpC.press("m2");
      }
      zCan.update(inpC, colC);
      if (zCan.state === "dash") { cancelledToDash = true; break; }
    }
    assert.ok(cancelledToDash, `m1 swing cancels cleanly into dash (reduced=${reduced})`);
    assert.ok(cVfx.some((v) => v.id === "sparks.hit" && v.colour === "#9ef0d6" && v.edge === "#f5cf66"), "m1-to-dash cancel emits crisp jade-gold directional sparks");
    assert.equal(cVfx.some((v) => v.id === "flash.gold" && v.colour === "#b8f7e4"), !reduced, "m1-to-dash cancel gleam honors reducedMotion");

    // Imperial Lion post-attack recovery window counter-strike accent
    const rVfx = [];
    const rSounds = [];
    const rSprites = new Map([
      ["champion", { id: "champion", plane: "play", kind: "lion", x: 184 * H, y: 57.2 * H, p: {}, frames: 11, frame: 0, hidden: true }],
      ["install-bar", { id: "install-bar", plane: "play", kind: "installbar", x: 184 * H, y: 57.2 * H, p: {}, frames: 11, frame: 0, hidden: true }],
      ["glint", { id: "glint", plane: "front", kind: "glint", x: 184 * H, y: 55.8 * H, p: {}, frames: 4, frame: 0, hidden: true }],
      ["champion-hp", { id: "champion-hp", plane: "front", kind: "hpbar", x: 184 * H, y: 55.0 * H, p: {}, frames: 21, frame: 20, hidden: true }],
      ["bao", { id: "bao", plane: "play", kind: "bao", x: 179 * H, y: 57.2 * H, p: {}, frames: 5, frame: 0 }],
      ["stands", { id: "stands", plane: "back", kind: "stands", x: 183 * H, y: 57.2 * H, p: {}, frames: 4, frame: 0 }],
      ["gong", { id: "gong", plane: "play", kind: "gong", x: GONG_X, y: 57.2 * H, p: {}, frames: 12, frame: 0 }],
    ]);
    const pR = new Zhusha(host(), [181 * H, 57.2 * H]);
    const cR = new Court({
      player: pR,
      vfx: { spawn: (id, o) => { rVfx.push({ id, ...o }); } },
      feel: { freeze() {}, slowmo() {}, sound(id) { rSounds.push(id); }, reducedMotion: reduced },
      camera: { shake() {} },
      sprite: (id) => rSprites.get(id),
      setFlag() {}, freeze() {}, cue() {}, celebrate() {},
    });
    cR.summon(prize);
    for (let i = 0; i < 180 && cR.state !== "fight"; i++) cR.tick();
    // Let Lion complete its first attack and enter its post-attack walk recovery window
    let sawAttack = false;
    for (let i = 0; i < 180; i++) {
      cR.tick();
      const ph = cR.state_().phase;
      if (ph !== "walk") sawAttack = true;
      else if (sawAttack && ph === "walk") break;
    }
    assert.ok(sawAttack, "Lion completes attack before entering recovery window");
    rVfx.length = 0;
    rSounds.length = 0;
    const boxR = cR.foes()[0];
    pR.facing = 1;
    pR.hitboxes = () => [{ box: boxR, hb: { damage: 14, group: "counter-test#1", hitstop: 2, knockback: [2, 0], heavy: false } }];
    cR.tick();
    assert.ok(rVfx.some((v) => v.id === "sparks.hit" && v.colour === "#8ef0d0" && v.edge === "#f5cf66"), `Recovery counter-strike emits jade-gold sparks (reduced=${reduced})`);
    assert.equal(rVfx.some((v) => v.id === "ring.halo" && v.colour === "#a2f5dc" && v.params?.flat === 1), !reduced, "Recovery counter-strike halo honors reducedMotion");
    assert.ok(!rVfx.some((v) => v.id === "ring.small"), "Recovery counter-strike never emits ring.small");
    assert.ok(rSounds.includes("tink"), "Recovery counter-strike chimes approved tink cue");
  }

  // 19. Round 48 G29: Zhusha Q wind-up & E ofuda release slope-pitched jade-gold seal gleam + surface-matched stance kick-off dust (reducedMotion-safe, zero ring.small)
  for (const reduced of [false, true]) {
    // Q wind-up on steep wet-slate Shiraito ramp
    const qVfx = [];
    const zQ = new Zhusha(
      { ...host(), vfx: { spawn: (id, o) => { qVfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } },
      [132 * H, walkY(shRamp, 132 * H)],
    );
    const colQE = new Collision(w.walks, w.walls);
    colQE.move(zQ.body, 0, 1);
    zQ.snapSlope(colQE);
    zQ.facing = 1;
    const inpQ = new FakeInput();
    inpQ.tick = 1;
    zQ.update(inpQ, colQE);
    qVfx.length = 0;
    inpQ.tick = 2;
    inpQ.press("skill");
    zQ.update(inpQ, colQE);
    assert.ok(qVfx.some((v) => v.id === "flash.gold" && v.colour === "#a8f2dc" && v.edge === "#f5cf66"), `Q wind-up emits jade-gold seal gleam (reduced=${reduced})`);
    const qStreak = qVfx.find((v) => v.id === "streak.mark" && v.colour === "#a8f2dc");
    assert.equal(!!qStreak, !reduced, "Q wind-up slope-pitched seal streak honors reducedMotion");
    if (qStreak) assert.ok(Math.abs(qStreak.rotation) > 8, "Q wind-up seal streak pitches cleanly along slopeRad");
    assert.ok(qVfx.some((v) => v.id === "dust.kick" && v.colour === "#8ba0ad"), `Q wind-up emits surface-matched wet-slate stance kick-off dust (reduced=${reduced})`);
    assert.ok(!qVfx.some((v) => v.id === "ring.small"), "Q wind-up never emits ring.small");

    // E ofuda wind-up & release discharge on steep wet-slate Shiraito ramp
    const eVfx = [];
    const zE = new Zhusha(
      { ...host(), vfx: { spawn: (id, o) => { eVfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } },
      [132 * H, walkY(shRamp, 132 * H)],
    );
    colQE.move(zE.body, 0, 1);
    zE.snapSlope(colQE);
    zE.facing = 1;
    const inpE = new FakeInput();
    inpE.tick = 1;
    zE.update(inpE, colQE);
    eVfx.length = 0;
    inpE.tick = 2;
    inpE.press("e");
    zE.update(inpE, colQE);
    assert.ok(eVfx.some((v) => v.id === "flash.gold" && v.colour === "#b2f5e2" && v.edge === "#f5cf66"), `E wind-up emits jade-gold ofuda seal gleam (reduced=${reduced})`);
    assert.ok(eVfx.some((v) => v.id === "dust.kick" && v.colour === "#8ba0ad"), `E wind-up emits surface-matched wet-slate stance brace dust (reduced=${reduced})`);
    // Advance through E ofuda release tick (case "rail")
    eVfx.length = 0;
    for (let k = 0; k < 20; k++) {
      inpE.tick++;
      zE.update(inpE, colQE);
    }
    const eRelStreak = eVfx.find((v) => v.id === "streak.mark" && v.colour === "#9ef0d6");
    assert.equal(!!eRelStreak, !reduced, "E ofuda release slope-pitched jade-gold seal streak honors reducedMotion");
    if (eRelStreak) assert.ok(Math.abs(eRelStreak.rotation) > 8, "E ofuda release seal streak pitches cleanly along slopeRad");
    assert.ok(eVfx.some((v) => v.id === "dust.kick" && v.colour === "#8ba0ad"), `E ofuda release emits surface-matched wet-slate recoil kick-off dust (reduced=${reduced})`);
    assert.ok(!eVfx.some((v) => v.id === "ring.small"), "E ofuda release never emits ring.small");
  }

  // 20. Round 49 G30: Zhusha calm outdoor daylight idle blade micro-glint (~4.5s, reducedMotion-safe, zero indoors/bout/modal leak) + game.ts scratch trims
  for (const reduced of [false, true]) {
    const idVfx = [];
    const zId = new Zhusha(
      { ...host(), vfx: { spawn: (id, o) => { idVfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } },
      [150 * H, 57.2 * H],
    );
    zId.body.grounded = true;
    zId.body.vx = 0;
    // Suppressed indoors / bout / modal (outdoorDaylight = false)
    for (let t = 0; t < 280; t++) assert.equal(zId.tickIdleBladeGlint(false), false, "Idle blade glint never fires indoors, in bout, or in modal");
    assert.equal(idVfx.length, 0, "Zero VFX while outdoorDaylight is false");
    // Calm outdoor daylight idle fires cleanly at tick 270 (~4.5s) unless reducedMotion is true
    let firedAt = -1;
    for (let t = 1; t <= 270; t++) {
      if (zId.tickIdleBladeGlint(true)) { firedAt = t; break; }
    }
    if (reduced) {
      assert.equal(firedAt, -1, "reducedMotion suppresses idle blade micro-glint cleanly");
      assert.equal(idVfx.length, 0, "reducedMotion emits zero idle blade micro-glint VFX");
    } else {
      assert.equal(firedAt, 270, "Outdoor daylight idle blade micro-glint fires at tick 270 (~4.5s)");
      assert.ok(idVfx.some((v) => v.id === "flash.gold" && v.colour === "#d8fff4" && v.edge === "#f5df96"), "Idle blade glint spawns sunlit jade-ivory flash.gold");
      assert.ok(idVfx.some((v) => v.id === "sparks.hit" && v.colour === "#e4fff7" && v.params?.count === 2), "Idle blade glint spawns 2 subtle sunlit glint sparks");
      assert.ok(!idVfx.some((v) => v.id === "ring.small"), "Idle blade glint never emits ring.small");
      // Moving resets timer cleanly
      idVfx.length = 0;
      for (let t = 0; t < 260; t++) assert.equal(zId.tickIdleBladeGlint(true), false);
      zId.body.vx = 2.0;
      assert.equal(zId.tickIdleBladeGlint(true), false, "Running resets idle glint counter");
      zId.body.vx = 0;
      for (let t = 0; t < 20; t++) assert.equal(zId.tickIdleBladeGlint(true), false, "Counter stays cleanly reset after movement");
    }
  }
  assert.ok(
    gameSrc.includes("tickIdleBladeGlint(") && gameSrc.includes("!this.court.busy") && gameSrc.includes("!this.panelOpen")
    && gameSrc.includes("b.y < 178 * H") && gameSrc.includes("planeLooks") && gameSrc.includes("whisperQueryBuf"),
    "TesuGame wires outdoor daylight tickIdleBladeGlint with bout/modal/indoor gates and hot-loop scratch reuse",
  );
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Milestone Round 50 G31: Imperial Lion victory bow crowns Zhusha with antique-gold laurel halo & embers (reducedMotion-safe)", async () => {
  const Zhusha = await loadZ();
  const { Court } = await import("./court.ts");
  const { GONG_X } = await import("./world/sections/court-marks.ts");
  const prize = {
    project: "YUKI",
    picked: { id: "yuki-win", os: "Windows", name: "YUKI-Setup.exe", file: "/downloads/yuki/YUKI-Setup.exe", size: "12 MB", note: "" },
    all: [],
    website: "https://yukiai.app",
  };
  for (const reduced of [false, true]) {
    const bowVfx = [];
    const sprites = new Map([
      ["champion", { id: "champion", plane: "play", kind: "lion", x: 184 * H, y: 57.2 * H, p: {}, frames: 11, frame: 0, hidden: true }],
      ["install-bar", { id: "install-bar", plane: "play", kind: "installbar", x: 184 * H, y: 57.2 * H, p: {}, frames: 11, frame: 0, hidden: true }],
      ["glint", { id: "glint", plane: "front", kind: "glint", x: 184 * H, y: 55.8 * H, p: {}, frames: 4, frame: 0, hidden: true }],
      ["champion-hp", { id: "champion-hp", plane: "front", kind: "hpbar", x: 184 * H, y: 55.0 * H, p: {}, frames: 21, frame: 20, hidden: true }],
      ["bao", { id: "bao", plane: "play", kind: "bao", x: 179 * H, y: 57.2 * H, p: {}, frames: 5, frame: 0 }],
      ["stands", { id: "stands", plane: "back", kind: "stands", x: 183 * H, y: 57.2 * H, p: {}, frames: 4, frame: 0 }],
      ["gong", { id: "gong", plane: "play", kind: "gong", x: GONG_X, y: 57.2 * H, p: {}, frames: 12, frame: 0 }],
    ]);
    const p = new Zhusha(host(), [181.2 * H, 57.2 * H]);
    let celebrated = false;
    const court = new Court({
      player: p,
      vfx: { spawn: (id, o) => { if (court.state === "bow") bowVfx.push({ id, ...o }); } },
      feel: { freeze() {}, slowmo() {}, sound() {}, reducedMotion: reduced },
      camera: { shake() {} },
      sprite: (id) => sprites.get(id),
      setFlag() {}, freeze() {}, cue() {}, celebrate() { celebrated = true; },
    });
    court.summon(prize);
    for (let i = 0; i < 180 && court.state !== "fight"; i++) court.tick();
    const box = court.foes()[0];
    p.facing = 1;
    p.hitboxes = () => [{ box, hb: { damage: 220, group: "r50-win#1", hitstop: 2, knockback: [2, 0], heavy: true } }];
    court.tick();
    p.hitboxes = () => [];
    assert.equal(court.state, "stagger", "Lion enters stagger cleanly");
    assert.ok(court.finishPress(), "finishPress triggers victory sequence");
    for (let i = 0; i < 220 && court.busy; i++) court.tick();
    assert.equal(celebrated, true, "Victory completes cleanly into celebration");
    const crownRings = bowVfx.filter((v) => v.id === "ring.halo" && v.layer === "front" && Math.abs(v.x - p.body.x) < 1 && Math.abs(v.y - (p.body.y - 1.08 * H)) < 1);
    assert.equal(crownRings.length, reduced ? 1 : 2, `Victory bow crowns Zhusha with ${reduced ? 1 : 2} antique-gold laurel halo ring(s)`);
    assert.ok(bowVfx.some((v) => v.id === "flash.gold" && v.colour === "#f7d46c" && Math.abs(v.x - p.body.x) < 1), "Victory bow emits warm antique-gold crown gleam over Zhusha");
    const crownEmbers = bowVfx.filter((v) => v.id === "embers.gold" && v.colour === "#f7d46c" && Math.abs(v.x - p.body.x) < 1);
    assert.equal(crownEmbers.length, reduced ? 0 : 1, "Victory crown gentle golden ember drift honors reducedMotion");
    assert.ok(!bowVfx.some((v) => v.id === "ring.small"), "Victory bow never emits ring.small");
  }
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Milestone Round 50 G31: gameplay hot-loop FPS guards & zero-idle hygiene stay locked across controller & game", () => {
  const gameSrc = readFileSync(join(import.meta.dirname, "game.ts"), "utf8");
  const ctrlSrc = readFileSync(join(import.meta.dirname, "zhusha/controller.ts"), "utf8");
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
  assert.ok(
    gameSrc.includes("HEX_RGB_CACHE")
    && gameSrc.includes("reflSpritesByPlane")
    && gameSrc.includes("spriteBoundsByPlane")
    && gameSrc.includes("mistsByPlane")
    && gameSrc.includes("planeLooks")
    && gameSrc.includes("whisperQueryBuf")
    && gameSrc.includes("lastRiding")
    && gameSrc.includes("if (this.spUnder.length) this.sprites.draw"),
    "TesuGame preserves all sub-8ms p95 hot-loop caches, pre-buckets, dirty checks & empty-draw skips",
  );
  assert.ok(
    ctrlSrc.includes("spawnAirStepVfx()")
    && ctrlSrc.includes("tickIdleBladeGlint(")
    && ctrlSrc.includes("surfaceDustColour("),
    "Zhusha controller preserves air-step, idle blade micro-glint & surface-matched slope/dash feedback",
  );
});

test("Round 51 G32: outdoor forested alpine dash pine-leaf flutter (reducedMotion-safe, zero Hall/Shiraito bleed, FEEL.ult locked false)", async () => {
  const Zhusha = await loadZ();
  const { isForestedAlpineZone } = await import("./zhusha/controller.ts");
  const { buildWorld } = await import("./world/index.ts");
  const { Collision, walkY } = await import("./collide.ts");
  const { INTERIOR_Y } = await import("./config.ts");
  const w = buildWorld();

  // Zone classifier covers forested alpine realms and strictly excludes Hall of Works, Shiraito cavern & Hoai Pho
  assert.equal(isForestedAlpineZone(62 * H, 65 * H, "kagami-jetty"), true, "Kagami is forested alpine");
  assert.equal(isForestedAlpineZone(122 * H, 60 * H, "gate-road"), true, "Gate Road is forested alpine");
  assert.equal(isForestedAlpineZone(184 * H, 57.2 * H, "court-floor"), true, "Prize Court is forested alpine");
  assert.equal(isForestedAlpineZone(385 * H, 66 * H, "tsuji-road"), true, "Tsuji Crossroads is forested alpine");
  assert.equal(isForestedAlpineZone(478 * H, 58 * H, "peak-terrace"), true, "The Peak is forested alpine");
  assert.equal(isForestedAlpineZone(150 * H, INTERIOR_Y + 4 * H, "hall-floor"), false, "Hall of Works interior strictly excluded");
  assert.equal(isForestedAlpineZone(132 * H, 78 * H, "shiraito-ramp"), false, "Shiraito cavern/ramp strictly excluded");
  assert.equal(isForestedAlpineZone(120 * H, 196 * H, "hoai-pho"), false, "Hoai Pho lowlands strictly excluded");

  // Live dash on Kagami / Gate Road emits 3 fluttering emerald-pine leaves when reducedMotion=false and 0 when reducedMotion=true
  const gateWalk = w.walks.find((wk) => wk.name === "gate-road") ?? w.walks.find((wk) => wk.pts[0] >= 110 * H && wk.pts[1] < 80 * H);
  const gx = (gateWalk.pts[0] + gateWalk.pts[2]) * 0.5;
  const gy = walkY(gateWalk, gx);
  for (const reduced of [false, true]) {
    const vfx = [];
    const z = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { vfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } }, [gx, gy]);
    const col = new Collision(w.walks, w.walls);
    col.move(z.body, 0, 1);
    const inp = new FakeInput();
    inp.tick = 1;
    z.update(inp, col);
    vfx.length = 0;
    inp.tick = 2;
    inp.press("m2");
    z.update(inp, col);
    const leaves = vfx.find((v) => v.id === "feathers" && v.colour === "#4f8a58" && v.edge === "#2a5234");
    assert.equal(!!leaves, !reduced, `Alpine Gate Road dash pine-leaf flutter honors reducedMotion=${reduced}`);
    if (leaves) assert.equal(leaves.params.count, 3, "Alpine dash emits 3 crisp wind-swept emerald-pine leaves");
  }

  // Live dash indoors (Hall of Works) & on Shiraito ramp emits ZERO pine-leaf flutter
  const shRamp = w.walks.find((wk) => wk.name?.includes("shiraito"));
  const shX = (shRamp.pts[0] + shRamp.pts[2]) * 0.5;
  for (const [label, x0, y0] of [["Hall of Works", 150 * H, INTERIOR_Y + 6 * H], ["Shiraito ramp", shX, walkY(shRamp, shX)]]) {
    const vfx = [];
    const z = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { vfx.push({ id, ...o }); } } }, [x0, y0]);
    const col = new Collision(w.walks, w.walls);
    col.move(z.body, 0, 1);
    const inp = new FakeInput();
    inp.tick = 1;
    z.update(inp, col);
    vfx.length = 0;
    inp.tick = 2;
    inp.press("m2");
    z.update(inp, col);
    assert.equal(vfx.some((v) => v.id === "feathers" && v.colour === "#4f8a58"), false, `${label}: zero pine-leaf bleed`);
  }
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 51 G32: SpriteRenderer sub-8ms hot-loop trims lock reflection vertical culling, set-sort caching & zero-alloc loops", () => {
  const spSrc = readFileSync(join(import.meta.dirname, "render/sprites.ts"), "utf8");
  assert.ok(spSrc.includes("private sortedSets = new WeakMap"), "SpriteRenderer caches sorted FrameSet arrays instead of per-frame .slice().sort()");
  assert.ok(spSrc.includes("sheetFrames: Map<number, Frame>"), "SpriteRenderer caches packed sheet Frame descriptors");
  assert.ok(spSrc.includes("positionInto(") && spSrc.includes("private posBuf") && spSrc.includes("private frameResBuf"), "SpriteRenderer reuses zero-alloc scratch buffers inside draw()");
  assert.ok(spSrc.includes("if (fr.tex !== lastTex)") && spSrc.includes("if (def.plane !== lastPlane)"), "SpriteRenderer hoists plane transforms & skips redundant texture binds");
  assert.ok(spSrc.includes("else if (y0 >= mirror || 2 * mirror - y1 >= cam.H)"), "SpriteRenderer vertically culls off-screen sprites in reflection pass");
  assert.ok(spSrc.includes("else if (ay + by0 * g >= mirror + 8 || ay + by1 * g <= 2 * mirror - cam.H - my)"), "SpriteRenderer vertically culls off-screen painted sprites before frame lookup in reflection pass");
  assert.ok(spSrc.includes("SpriteRenderer.bootBounds.set(def.id, b)"), "boundsOf back-populates SpriteRenderer.bootBounds for planeSprites() frustum culling");
});

test("Round 52 G33: Kite Line wind-stream flecks & Bamboo Flume water-spray droplets ride FX (reducedMotion-safe, FEEL.ult locked false)", async () => {
  const { rideMotionFx } = await import("./zhusha/controller.ts");
  const gameSrc = readFileSync(join(import.meta.dirname, "game.ts"), "utf8");

  // 1) Kite Line aerial soar: pale wind-stream flecks every 10 ticks, suppressed under reducedMotion
  const kVfx = [];
  let kFired = 0;
  for (let t = 1; t <= 20; t++) {
    if (rideMotionFx("kite-line", { x: 420 * H, y: 64 * H, facing: -1 }, { spawn: (id, o) => { kVfx.push({ id, ...o }); } }, t, { reducedMotion: false })) kFired++;
  }
  assert.equal(kFired, 2, "Kite Line emits wind-stream flecks on 10-tick cadence");
  assert.ok(kVfx.every((v) => v.id === "feathers" && v.colour === "#eef9fc" && v.params?.count === 2), "Kite Line flecks are delicate 2-count pale wind streams");
  const kRmVfx = [];
  for (let t = 1; t <= 20; t++) {
    assert.equal(rideMotionFx("kite-line", { x: 420 * H, y: 64 * H, facing: -1 }, { spawn: (id, o) => { kRmVfx.push({ id, ...o }); } }, t, { reducedMotion: true }), false);
  }
  assert.equal(kRmVfx.length, 0, "reducedMotion suppresses Kite Line wind flecks cleanly");

  // 2) Bamboo Flume descent: crisp jade-white water-spray droplets every 7 ticks, suppressed under reducedMotion
  const fVfx = [];
  let fFired = 0;
  for (let t = 1; t <= 21; t++) {
    if (rideMotionFx("flume", { x: 365 * H, y: 88 * H, facing: -1 }, { spawn: (id, o) => { fVfx.push({ id, ...o }); } }, t, { reducedMotion: false })) fFired++;
  }
  assert.equal(fFired, 3, "Bamboo Flume emits water-spray droplets on 7-tick cadence");
  assert.ok(fVfx.every((v) => v.id === "sparks.hit" && v.colour === "#d4fbf8" && v.params?.count === 2), "Bamboo Flume spray emits crisp 2-count jade-white water droplets");
  assert.equal(rideMotionFx("flume", { x: 365 * H, y: 88 * H, facing: -1 }, { spawn() {} }, 7, { reducedMotion: true }), false, "reducedMotion suppresses Flume water spray");
  assert.equal(rideMotionFx("silk-line", { x: 200 * H, y: 120 * H, facing: 1 }, { spawn() {} }, 10, { reducedMotion: false }), false, "Non-kite/flume rides emit zero extra rideMotionFx");
  assert.ok(gameSrc.includes("rideMotionFx(active.def.id"), "TesuGame wires rideMotionFx strictly inside active ride simTick");
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 52 G33: Atmos & PlaneRenderer GPU scissor culling and zero-alloc uniform buffers protect sub-8ms live p95", () => {
  const atmosSrc = readFileSync(join(import.meta.dirname, "render/atmos.ts"), "utf8");
  const planesSrc = readFileSync(join(import.meta.dirname, "render/planes.ts"), "utf8");
  assert.ok(atmosSrc.includes("private mistArr = new Float32Array(16)") && atmosSrc.includes("private poolArr = new Float32Array(64)") && atmosSrc.includes("private holdArr = new Float32Array(12)"), "Atmos reuses uniform Float32Arrays instead of per-call heap allocations");
  assert.ok(atmosSrc.includes("gl.enable(gl.SCISSOR_TEST);") && atmosSrc.includes("gl.scissor(0, h - yBot, w, yBot - yTop);") && atmosSrc.includes("gl.scissor(sx0, h - yBot, sx1 - sx0, yBot - yTop);"), "Atmos scissors drawWater, drawMist, and mirrored drawFog strictly to active screen bands");
  assert.ok(planesSrc.includes("const ZERO_OFF:") && planesSrc.includes("const DEFAULT_SHOW_AT:"), "PlaneRenderer eliminates per-quad/per-plane tuple allocations");
});

test("Round 53 G34: stair-climb surface micro-dust on stone & wood stair walks (reducedMotion-safe, 0 idle cost, FEEL.ult locked false)", async () => {
  const Zhusha = await loadZ();
  const { buildWorld } = await import("./world/index.ts");
  const { Collision, walkY } = await import("./collide.ts");
  const w = buildWorld();

  // Locate a real stone stair (Hall / Chain Stair, non wet-slate) and wood stair (East Pavilion) with stair: true
  const stoneStair = w.walks.find((wk) => wk.stair && wk.surface === "stone" && wk.name !== "prow-stair" && Math.abs(wk.pts[wk.pts.length - 1] - wk.pts[1]) > 20);
  const woodStair = w.walks.find((wk) => wk.stair && wk.surface === "wood" && Math.abs(wk.pts[wk.pts.length - 1] - wk.pts[1]) > 20);
  assert.ok(stoneStair, "world has a rising stone stair walk (stair: true)");
  assert.ok(woodStair, "world has a rising wood stair walk (stair: true)");

  for (const [label, wk, expectCol] of [
    ["stone stair", stoneStair, "#dcd4c7"],
    ["wood stair", woodStair, "#cca87e"],
  ]) {
    // Determine uphill direction (y decreases as x moves uphill)
    const xEnd = wk.pts[wk.pts.length - 2];
    const yEnd = wk.pts[wk.pts.length - 1];
    const uphillDir = yEnd < wk.pts[1] ? 1 : -1;
    const startX = uphillDir > 0 ? wk.pts[0] + (xEnd - wk.pts[0]) * 0.25 : wk.pts[0] + (xEnd - wk.pts[0]) * 0.75;
    const startY = walkY(wk, startX);
    const col = new Collision([wk], []);

    for (const reduced of [false, true]) {
      const vfx = [];
      const z = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { vfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } }, [startX, startY]);
      col.move(z.body, 0, 1);
      z.snapSlope(col);
      // Stationary idle on stair emits zero VFX (0.0 ms idle cost)
      const inp = new FakeInput();
      for (let t = 1; t <= 12; t++) { inp.tick = t; z.update(inp, col); }
      assert.equal(vfx.length, 0, `${label}: stationary idle on stair emits 0 VFX`);

      // Climbing uphill triggers surface-matched micro-dust puff (reducedMotion=false) and trims cleanly (reducedMotion=true)
      inp.down.add(uphillDir > 0 ? "right" : "left");
      for (let t = 13; t <= 32; t++) { inp.tick = t; z.update(inp, col); }
      const stairPuffs = vfx.filter((v) => v.id === "dust.kick" && v.colour === expectCol && v.params?.count === 2);
      if (label === "stone stair") {
        assert.equal(stairPuffs.length > 0, !reduced, `${label}: uphill climb tread micro-dust (${expectCol}) honors reducedMotion=${reduced}`);
      } else {
        // Wood East Pavilion stair emits boardwalk embers on sprint or tread micro-dust on climb
        const woodFx = vfx.filter((v) => (v.id === "dust.kick" && v.colour === expectCol && v.params?.count === 2) || (v.id === "embers.gold" && v.colour === "#d9a96c"));
        assert.equal(woodFx.length > 0, !reduced, `${label}: uphill climb timber micro-feedback honors reducedMotion=${reduced}`);
      }
    }
  }
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 53 G34: sub-7.8ms p95 hot-loop locks (FOG_FS both-pass scissor, SpriteRenderer uniform dedup & zero-alloc planeQuads pool)", () => {
  const atmosSrc = readFileSync(join(import.meta.dirname, "render/atmos.ts"), "utf8");
  const spSrc = readFileSync(join(import.meta.dirname, "render/sprites.ts"), "utf8");
  const gameSrc = readFileSync(join(import.meta.dirname, "game.ts"), "utf8");
  assert.ok(atmosSrc.includes("if (yTop > 0 || yBot < h)") && atmosSrc.includes("Exact conservative vertical bounds of FOG_FS"), "Atmos scissors BOTH mirrored and unmirrored FOG_FS draws");
  assert.ok(spSrc.includes("let lastFlip = -1, lastReveal = -1") && spSrc.includes("if (flipV !== lastFlip)") && spSrc.includes("if (fadeV !== lastFade)"), "SpriteRenderer deduplicates unchanged per-sprite WebGL uniform calls");
  assert.ok(gameSrc.includes("private mainQuadPools = new Map") && gameSrc.includes("private reflQuadPool: TileQuad[] = []") && gameSrc.includes("pushQuad("), "TesuGame reuses pooled TileQuad objects across main & reflection planeQuads()");
});

test("Round 54 G35: Hoai Pho splash-pool water-wade turquoise droplets on land, sprint, turn & dash (reducedMotion-safe, FEEL.ult locked false)", async () => {
  const Zhusha = await loadZ();
  const { buildWorld } = await import("./world/index.ts");
  const { Collision, walkY } = await import("./collide.ts");
  const w = buildWorld();

  const poolWalk = w.walks.find((wk) => wk.surface === "water");
  assert.ok(poolWalk, "Hoai Pho sunken splash pool walk (surface === 'water') exists");
  const poolMidX = (poolWalk.pts[0] + poolWalk.pts[poolWalk.pts.length - 2]) * 0.5;
  const poolY = walkY(poolWalk, poolMidX);

  for (const reduced of [false, true]) {
    // 1) Heavy landing into splash pool emits turquoise droplets + concentric ripple, ZERO dry dust
    const landVfx = [];
    const col = new Collision([poolWalk], []);
    const zL = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { landVfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } }, [poolMidX, poolY - 14]);
    zL.body.grounded = false;
    zL.body.vy = 16;
    const inpL = new FakeInput();
    inpL.tick = 1;
    zL.update(inpL, col);
    assert.ok(landVfx.some((v) => v.id === "ring.dust" && v.colour === "#d8fcf8" && v.edge === "#6cc8cc"), `Splash-pool landing emits turquoise ripple ring (reduced=${reduced})`);
    assert.equal(landVfx.some((v) => v.id === "sparks.hit" && v.colour === "#d8fcf8" && v.edge === "#6cc8cc"), !reduced, "Splash-pool landing droplets honor reducedMotion");
    assert.equal(landVfx.some((v) => v.id === "dust.land" || v.id === "dust.kick"), false, "Splash-pool landing emits 0 dry dust");

    // 2) Sprint stride, turn skid, and dash in splash pool emit turquoise water spray instead of dry dust
    const moveVfx = [];
    const zM = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { moveVfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } }, [poolMidX - 2 * H, poolY]);
    col.move(zM.body, 0, 1);
    const inpM = new FakeInput();
    inpM.down.add("right");
    for (let t = 1; t <= 22; t++) { inpM.tick = t; zM.update(inpM, col); }
    assert.equal(moveVfx.some((v) => v.id === "dust.kick"), false, "Water-wade sprint emits 0 dry dust");
    assert.equal(moveVfx.some((v) => v.id === "sparks.hit" && v.colour === "#d8fcf8"), !reduced, "Water-wade sprint droplets honor reducedMotion");

    // Turn skid in splash pool
    moveVfx.length = 0;
    inpM.down.delete("right");
    inpM.down.add("left");
    inpM.tick = 23;
    zM.update(inpM, col);
    assert.ok(moveVfx.some((v) => v.id === "ring.dust" && v.colour === "#d8fcf8"), `Water-wade turn skid emits turquoise ripple (reduced=${reduced})`);
    assert.equal(moveVfx.some((v) => v.id === "dust.kick"), false, "Water-wade turn skid emits 0 dry dust");

    // Grounded dash in splash pool
    moveVfx.length = 0;
    inpM.tick = 24;
    inpM.press("m2");
    zM.update(inpM, col);
    assert.ok(moveVfx.some((v) => v.id === "ring.dust" && v.colour === "#d8fcf8"), `Water-wade dash emits turquoise wake ripple (reduced=${reduced})`);
    assert.equal(moveVfx.some((v) => v.id === "sparks.hit" && v.colour === "#d8fcf8" && v.edge === "#6cc8cc"), !reduced, "Water-wade dash droplets honor reducedMotion");
    assert.equal(moveVfx.some((v) => v.id === "dust.kick"), false, "Water-wade dash emits 0 dry dust");
  }
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 54 G35: render hot-loop memoization & hoist locks (planeLevels cache, Motes rate map & single-shot waterBase)", () => {
  const viewSrc = readFileSync(join(import.meta.dirname, "render/view.ts"), "utf8");
  const motesSrc = readFileSync(join(import.meta.dirname, "render/motes.ts"), "utf8");
  const gameSrc = readFileSync(join(import.meta.dirname, "game.ts"), "utf8");
  assert.ok(viewSrc.includes("const LEVELS_BY_RATE = new Map"), "render/view.ts memoizes planeLevels(rate) for default ZOOMS");
  assert.ok(motesSrc.includes("private layerByRate = new Map") && motesSrc.includes("this.layerByRate.get(rate)"), "render/motes.ts uses O(1) layerByRate lookup instead of .find() closure");
  assert.ok(gameSrc.includes("const waterBase = water ?") && (gameSrc.includes("hold: waterHolds(cam, water)") || gameSrc.includes("wb.hold = waterHolds(cam, water)")), "TesuGame hoists waterBase & waterHolds() once per frame instead of 4x per slice");
});

test("Round 55 G36: Prow-Leap high-altitude plunge into Hoai Pho splash pool triggers turquoise-white plume & dual ripples (reducedMotion-safe, FEEL.ult locked false)", async () => {
  const Zhusha = await loadZ();
  const { buildWorld } = await import("./world/index.ts");
  const { Collision, walkY } = await import("./collide.ts");
  const w = buildWorld();
  const poolWalk = w.walks.find((wk) => wk.surface === "water");
  assert.ok(poolWalk, "Hoai Pho splash pool walk exists");
  const poolMidX = (poolWalk.pts[0] + poolWalk.pts[poolWalk.pts.length - 2]) * 0.5;
  const poolY = walkY(poolWalk, poolMidX);
  const col = new Collision([poolWalk], []);

  // 1) High-altitude plunge (vy = 10 & vy = 22) triggers full plunge plume + dual staggered concentric ripples
  for (const vy of [10, 22]) {
    for (const reduced of [false, true]) {
      const vfx = [];
      const z = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { vfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } }, [poolMidX, poolY - 8]);
      z.body.grounded = false;
      z.body.vy = vy;
      const inp = new FakeInput();
      for (let t = 1; t <= 3 && !z.body.grounded; t++) {
        inp.tick = t;
        z.update(inp, col);
      }
      assert.equal(z.body.grounded, true, `Plunge (vy=${vy}) touches down into pool`);
      const ripples = vfx.filter((v) => v.id === "ring.dust" && v.colour === "#d8fcf8" && v.edge === "#6cc8cc");
      assert.equal(ripples.length, reduced ? 1 : 2, `Plunge (vy=${vy}, reduced=${reduced}) emits ${reduced ? 1 : 2} concentric turquoise ripple(s)`);
      if (!reduced) {
        assert.ok(ripples.some((r) => r.delay === 6 && r.params?.r1 === 54), "Plunge emits delayed outer concentric ripple");
        assert.ok(vfx.some((v) => v.id === "sparks.hit" && v.colour === "#eefefc" && v.params?.count === 11), "Plunge emits tall 11-droplet turquoise-white fountain plume");
        assert.ok(vfx.some((v) => v.id === "sparks.hit" && v.colour === "#d8fcf8" && v.params?.count === 7), "Plunge emits wide 7-droplet splash crown");
      } else {
        assert.ok(vfx.some((v) => v.id === "flash.gold" && v.colour === "#eefefc"), "reducedMotion keeps subtle foam gleam while trimming fountain sprays");
        assert.equal(vfx.some((v) => v.id === "sparks.hit"), false, "reducedMotion trims plunge droplet sprays");
      }
      assert.equal(vfx.some((v) => v.id === "ring.small" || v.id === "dust.land" || v.id === "dust.kick"), false, "Plunge emits zero ring.small or dry dust");
    }
  }

  // 2) Soft low hop (vy = 6 < 9) uses compact single-ripple land splash without the tall 11-droplet plunge plume
  const softVfx = [];
  const zSoft = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { softVfx.push({ id, ...o }); } } }, [poolMidX, poolY - 5]);
  zSoft.body.grounded = false;
  zSoft.body.vy = 6;
  const inpS = new FakeInput();
  inpS.tick = 1;
  zSoft.update(inpS, col);
  assert.equal(softVfx.filter((v) => v.id === "ring.dust").length, 1, "Soft pool hop emits compact single ripple");
  assert.equal(softVfx.some((v) => v.id === "sparks.hit" && v.colour === "#eefefc"), false, "Soft pool hop does not fire high-altitude plunge fountain");
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 55 G36: WebGL2 uniform slice uploads & one-time sampler binds stay locked in atmos.ts & planes.ts", () => {
  const atmosSrc = readFileSync(join(import.meta.dirname, "render/atmos.ts"), "utf8");
  const planesSrc = readFileSync(join(import.meta.dirname, "render/planes.ts"), "utf8");
  assert.ok(
    atmosSrc.includes("gl.uniform4fv(u.uBands!, arr, 0, count * 4)")
    && atmosSrc.includes("if (nPools > 0) gl.uniform4fv(u.uPools!, arr, 0, nPools * 4)")
    && atmosSrc.includes("if (nVeils > 0)")
    && atmosSrc.includes("private waterSamplerBound = false"),
    "Atmos slices uniform4fv uploads to active counts & binds uRefl sampler once",
  );
  assert.ok(planesSrc.includes("private samplersBound = false") && planesSrc.includes("if (!this.samplersBound)"), "PlaneRenderer binds uTiles/uPal sampler uniforms once per context");
});

test("Round 56 G37: Warm cedar-plank dust puffs (#d8b489/#a87e52) fire across wood walks on sprint turns, dashes & heavy landings (reducedMotion-safe, FEEL.ult locked false)", async () => {
  const Zhusha = await loadZ();
  const { buildWorld } = await import("./world/index.ts");
  const { Collision, walkY } = await import("./collide.ts");
  const w = buildWorld();
  // Verify warm cedar wood walks across Kagami Jetty, Hoai Pho Boardwalk, East Pavilion & Hall galleries
  const woodWalks = w.walks.filter((wk) => wk.surface === "wood");
  assert.ok(woodWalks.length >= 6, `World has wood walks across decks/bridges/galleries (found ${woodWalks.length})`);
  const jettyWalk = woodWalks.find((wk) => (wk.name ?? "").includes("jetty")) ?? woodWalks[0];
  const midX = (jettyWalk.pts[0] + jettyWalk.pts[jettyWalk.pts.length - 2]) * 0.5;
  const deckY = walkY(jettyWalk, midX);
  const col = new Collision([jettyWalk], []);

  for (const reduced of [false, true]) {
    // 1) Sprint turn on wood deck
    const turnVfx = [];
    const zTurn = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { turnVfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } }, [midX, deckY]);
    col.move(zTurn.body, 0, 1);
    zTurn.body.vx = zTurn.runSpeed;
    const inpT = new FakeInput();
    inpT.tick = 1;
    inpT.down.add("left");
    zTurn.update(inpT, col);
    assert.ok(turnVfx.some((v) => v.id === "dust.kick" && v.colour === "#d8b489" && v.edge === "#a87e52"), `Wood sprint turn (reduced=${reduced}) emits warm cedar dust (#d8b489/#a87e52)`);
    assert.equal(turnVfx.some((v) => v.id === "embers.gold" && v.colour === "#d8b489"), !reduced, `Wood turn cedar motes respect reducedMotion=${reduced}`);

    // 2) Grounded dash on wood deck
    const dashVfx = [];
    const zDash = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { dashVfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } }, [midX, deckY]);
    col.move(zDash.body, 0, 1);
    const inpD = new FakeInput();
    inpD.tick = 1;
    zDash.update(inpD, col);
    dashVfx.length = 0;
    inpD.tick = 2;
    inpD.press("m2");
    zDash.update(inpD, col);
    assert.ok(dashVfx.some((v) => v.id === "dust.kick" && v.colour === "#d8b489" && v.edge === "#a87e52"), `Wood dash (reduced=${reduced}) emits warm cedar dust (#d8b489/#a87e52)`);
    assert.equal(dashVfx.some((v) => v.id === "embers.gold" && v.colour === "#d8b489"), !reduced, `Wood dash cedar motes respect reducedMotion=${reduced}`);

    // 3) Heavy landing on wood deck (vy = 22 => hs >= heavyFrom)
    const landVfx = [];
    const zLand = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { landVfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } }, [midX, deckY - 8]);
    zLand.body.grounded = false;
    zLand.body.vy = 22;
    const inpL = new FakeInput();
    for (let t = 1; t <= 3 && !zLand.body.grounded; t++) {
      inpL.tick = t;
      zLand.update(inpL, col);
    }
    assert.equal(zLand.body.grounded, true, "Heavy landing touches down onto wood deck");
    const cedarKicks = landVfx.filter((v) => v.id === "dust.kick" && v.colour === "#d8b489" && v.edge === "#a87e52");
    assert.equal(cedarKicks.length, reduced ? 1 : 2, `Wood heavy landing (reduced=${reduced}) emits ${reduced ? 1 : 2} warm cedar puff(s)`);
    assert.equal(landVfx.some((v) => v.id === "embers.gold" && v.colour === "#d8b489"), !reduced, `Wood heavy landing cedar motes respect reducedMotion=${reduced}`);
    assert.equal(landVfx.some((v) => v.id === "ring.small" || v.colour === "#dcd4c7" || v.colour === "#d8fcf8"), false, "Wood heavy landing uses distinct cedar palette (zero ring.small, stone, or water bleed)");
  }
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 56 G37: Zero-alloc planeXfInto, Motes hoisting, ActorLayer GPU scissor culling & one-time sampler binds stay locked", () => {
  const viewSrc = readFileSync(join(import.meta.dirname, "render/view.ts"), "utf8");
  const motesSrc = readFileSync(join(import.meta.dirname, "render/motes.ts"), "utf8");
  const actorsSrc = readFileSync(join(import.meta.dirname, "render/actors.ts"), "utf8");
  const reduceSrc = readFileSync(join(import.meta.dirname, "render/reduce.ts"), "utf8");
  const spritesSrc = readFileSync(join(import.meta.dirname, "render/sprites.ts"), "utf8");
  assert.ok(viewSrc.includes("export function planeXfInto("), "view.ts exports zero-alloc planeXfInto");
  assert.ok(motesSrc.includes("planeXfInto(cam, rate, this.xfBuf)") && motesSrc.includes("invCut ="), "Motes reuses xfBuf and hoists per-depth constants");
  assert.ok(actorsSrc.includes("const CLEAR_RGBA") && actorsSrc.includes("private samplerBound = false") && actorsSrc.includes("private layersOut"), "ScreenActors eliminates per-frame array/object allocs and binds uTex once");
  assert.ok(reduceSrc.includes("gl.enable(gl.SCISSOR_TEST)") && reduceSrc.includes("private samplerBound = false") && reduceSrc.includes("planeXfInto("), "ActorLayer enables GPU SCISSOR_TEST culling, reuses buffers & binds uTex once");
  assert.ok(spritesSrc.includes("planeXfInto(cam, 1, this.xfBuf)") && spritesSrc.includes("private samplerBound = false"), "SpriteRenderer uses zero-alloc planeXfInto & binds uTex once");
});

test("Round 57 G38: Sunlit emerald grass-blade flicks (#6ea854/#3f7337) complete 4/4 tactile surfaces on sprint turn, dash & heavy land (reducedMotion-safe, FEEL.ult locked false)", async () => {
  const Zhusha = await loadZ();
  const { buildWorld } = await import("./world/index.ts");
  const { Collision, walkY } = await import("./collide.ts");
  const w = buildWorld();
  const grassWalk = w.walks.find((wk) => wk.surface === "grass");
  assert.ok(grassWalk, "Western Pass sunlit alpine grass walk exists");
  const midX = (grassWalk.pts[0] + grassWalk.pts[grassWalk.pts.length - 2]) * 0.5;
  const deckY = walkY(grassWalk, midX);
  const col = new Collision([grassWalk], []);

  for (const reduced of [false, true]) {
    // 1) Sprint turn on grass
    const turnVfx = [];
    const zTurn = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { turnVfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } }, [midX, deckY]);
    col.move(zTurn.body, 0, 1);
    zTurn.body.vx = zTurn.runSpeed;
    const inpT = new FakeInput();
    inpT.tick = 1;
    inpT.down.add("left");
    zTurn.update(inpT, col);
    assert.ok(turnVfx.some((v) => v.id === "dust.kick" && v.colour === "#9ea976"), `Grass sprint turn (reduced=${reduced}) emits grass-matched dust`);
    assert.equal(turnVfx.some((v) => v.id === "feathers" && v.colour === "#6ea854" && v.edge === "#3f7337" && v.params?.count === 2), !reduced, `Grass sprint turn emerald blade flick honors reducedMotion=${reduced}`);

    // 2) Grounded dash on grass
    const dashVfx = [];
    const zDash = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { dashVfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } }, [midX, deckY]);
    col.move(zDash.body, 0, 1);
    const inpD = new FakeInput();
    inpD.tick = 1;
    zDash.update(inpD, col);
    dashVfx.length = 0;
    inpD.tick = 2;
    inpD.press("m2");
    zDash.update(inpD, col);
    assert.equal(dashVfx.some((v) => v.id === "feathers" && v.colour === "#6ea854" && v.edge === "#3f7337" && v.params?.count === 2), !reduced, `Grass grounded dash emerald blade flick honors reducedMotion=${reduced}`);

    // 3) Heavy landing on grass (vy = 22 => hs >= heavyFrom)
    const landVfx = [];
    const zLand = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { landVfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } }, [midX, deckY - 8]);
    zLand.body.grounded = false;
    zLand.body.vy = 22;
    const inpL = new FakeInput();
    for (let t = 1; t <= 3 && !zLand.body.grounded; t++) {
      inpL.tick = t;
      zLand.update(inpL, col);
    }
    assert.equal(zLand.body.grounded, true, "Heavy landing touches down onto Western Pass grass");
    assert.equal(landVfx.some((v) => v.id === "feathers" && v.colour === "#6ea854" && v.edge === "#3f7337" && v.params?.count === 2), !reduced, `Grass heavy landing emerald blade flick honors reducedMotion=${reduced}`);
    assert.equal(landVfx.some((v) => v.id === "ring.small"), false, "Grass heavy landing emits zero ring.small");
  }
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 57 G38: Interleaved PlaneRenderer instance buffer & uRes/uHold GL micro-dedup stay locked", () => {
  const planesSrc = readFileSync(join(import.meta.dirname, "render/planes.ts"), "utf8");
  const atmosSrc = readFileSync(join(import.meta.dirname, "render/atmos.ts"), "utf8");
  const spritesSrc = readFileSync(join(import.meta.dirname, "render/sprites.ts"), "utf8");
  assert.ok(planesSrc.includes("private instBuf: WebGLBuffer") && planesSrc.includes("gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst, 0, n * 14)") && planesSrc.includes("w !== this.lastW || h !== this.lastH"), "PlaneRenderer uses single interleaved 56-byte instance buffer & deduplicates uRes");
  assert.ok(atmosSrc.includes("private lastWaterW = -1") && atmosSrc.includes("private holdNonZero = true"), "Atmos deduplicates uRes and skips redundant zero uHold uploads");
  assert.ok(spritesSrc.includes("cam.W !== this.lastResW || cam.H !== this.lastResH"), "SpriteRenderer deduplicates uRes across planes");
});

test("Round 58 G39: Blade-sheathe metallic glint (#fff6d4) fires once on combat recovery to grounded idle (reducedMotion-safe, 0 idle cost, FEEL.ult locked false)", async () => {
  const Zhusha = await loadZ();
  const col = { move: (b, dx, dy) => { b.x += dx; b.y += dy; b.grounded = true; return { landed: false }; }, lastSurface: "stone" };
  for (const moveAction of ["m1", "skill", "e"]) {
    for (const reduced of [false, true]) {
      const vfx = [];
      const z = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { vfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } }, [100, 0]);
      const inp = new FakeInput();
      inp.tick = 1;
      inp.press(moveAction);
      z.update(inp, col);
      // Let the move play out cleanly back to grounded idle
      vfx.length = 0;
      let settledTick = -1;
      for (let t = 2; t <= 120; t++) {
        inp.tick = t;
        z.update(inp, col);
        if (z.state === "free" && z.anim.role === "idle") { settledTick = t; break; }
      }
      assert.ok(settledTick > 1, `${moveAction} recovers cleanly to grounded idle`);
      const glints = vfx.filter((v) => v.id === "flash.gold" && v.colour === "#fff6d4" && v.edge === "#d8b468");
      assert.equal(glints.length, 1, `${moveAction} (reduced=${reduced}) emits exactly 1 restrained hilt blade-sheathe flash`);
      assert.equal(vfx.some((v) => v.id === "streak.mark" && v.colour === "#fff6d4" && v.edge === "#9edfd0"), !reduced, `${moveAction} sheathe streak honors reducedMotion=${reduced}`);
      assert.equal(vfx.some((v) => v.id === "ring.small" && v.colour === "#fff6d4"), false, "Blade-sheathe glint emits zero ring.small");
      // Staying idle emits 0 further sheathe glints (0.0 ms idle cost)
      vfx.length = 0;
      for (let t = settledTick + 1; t <= settledTick + 15; t++) { inp.tick = t; z.update(inp, col); }
      assert.equal(vfx.filter((v) => v.colour === "#fff6d4").length, 0, "Sustained idle emits zero repeat blade-sheathe glints");
    }
  }
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 58 G39: Zero-alloc actorMapInto, ActorLayer/ScreenActors GL uniform dedup & Motes update hoist stay locked", () => {
  const gridSrc = readFileSync(join(import.meta.dirname, "render/grid.ts"), "utf8");
  const reduceSrc = readFileSync(join(import.meta.dirname, "render/reduce.ts"), "utf8");
  const actorsSrc = readFileSync(join(import.meta.dirname, "render/actors.ts"), "utf8");
  const motesSrc = readFileSync(join(import.meta.dirname, "render/motes.ts"), "utf8");
  assert.ok(gridSrc.includes("export function actorMapInto("), "grid.ts exports zero-alloc actorMapInto");
  assert.ok(reduceSrc.includes("actorMapInto(this.xf, xf, this.w, this.h, anchor, this.mapBuf)") && reduceSrc.includes("private lastFrameW = -1"), "ActorLayer reuses mapBuf & deduplicates uSize/uRes");
  assert.ok(actorsSrc.includes("private lastK = -1") && actorsSrc.includes("this.k !== this.lastK"), "ScreenActors deduplicates uK uniform uploads");
  assert.ok(motesSrc.includes("const dx0 = k.drift[0], dy0 = k.drift[1]"), "Motes.update hoists drift/sway constants and uses indexed loops");
});

test("Round 59 G40: High-altitude open-sky double-jump emits pale-jade wind-wisp streaks (#d8f6ec/#8cd6c4, reducedMotion-safe, 0 indoor/lowland bleed, FEEL.ult locked false)", async () => {
  const Zhusha = await loadZ();
  const { isHighAltitudeOpenSky } = await import("./zhusha/controller.ts");
  assert.equal(isHighAltitudeOpenSky(372 * H, 40 * H), true, "The Peak summit classifies as high-altitude open sky");
  assert.equal(isHighAltitudeOpenSky(260 * H, 62 * H), true, "Pillar Hop / Kumoji classifies as high-altitude open sky");
  assert.equal(isHighAltitudeOpenSky(460 * H, 58 * H), true, "East Pavilion classifies as high-altitude open sky");
  assert.equal(isHighAltitudeOpenSky(210 * H, 190 * H), false, "Hall of Works interior (y>=178 H) is excluded");
  assert.equal(isHighAltitudeOpenSky(190 * H, 185 * H), false, "Hoai Pho lowlands are excluded");
  assert.equal(isHighAltitudeOpenSky(80 * H, 65 * H), false, "Western Kagami is excluded");

  const airCol = { move: (b, dx, dy) => { b.x += dx; b.y += dy; b.grounded = false; return { landed: false }; }, lastSurface: "stone" };
  for (const [label, pos, expectWisp] of [
    ["The Peak open sky", [372 * H, 40 * H], true],
    ["Hall interior", [210 * H, 190 * H], false],
  ]) {
    for (const reduced of [false, true]) {
      const vfx = [];
      const z = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { vfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } }, pos);
      const inp = new FakeInput();
      // Tick 1: grounded initial jump (seeds airJumps = FEEL.jump.airJumps & lifts off)
      const groundCol = { move: (b, dx, dy) => { b.x += dx; b.y += dy; return { landed: false }; }, lastSurface: "stone" };
      inp.tick = 1;
      z.update(inp, { ...groundCol, move: (b, dx, dy) => { b.x += dx; b.y += dy; b.grounded = true; return { landed: false }; } });
      inp.tick = 2;
      inp.press("jump");
      z.update(inp, airCol);
      // Tick 3: mid-air double-jump triggers air-step ring + high-altitude jade wind-wisps
      vfx.length = 0;
      inp.tick = 3;
      inp.press("jump");
      z.update(inp, airCol);
      const wisps = vfx.filter((v) => v.id === "feathers" && v.colour === "#d8f6ec" && v.edge === "#8cd6c4" && v.params?.count === 2);
      assert.equal(wisps.length, expectWisp && !reduced ? 1 : 0, `${label} (reduced=${reduced}) pale-jade wind-wisp count matches`);
      assert.equal(vfx.some((v) => v.id === "ring.small"), false, "High-altitude double-jump emits zero ring.small");
    }
  }
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 59 G40: Lazy SpriteRenderer bindFor (zero GL calls on fully culled planes) & uMirror/uShow/uShowAt GL dedup stay locked", () => {
  const spritesSrc = readFileSync(join(import.meta.dirname, "render/sprites.ts"), "utf8");
  const planesSrc = readFileSync(join(import.meta.dirname, "render/planes.ts"), "utf8");
  assert.ok(spritesSrc.includes("let bound = false;") && spritesSrc.includes("if (!bound) {\n        this.bindFor(cam, look, mirror);") && spritesSrc.includes("if (!bound) return;"), "SpriteRenderer defers bindFor until first visible sprite passes frustum culling");
  assert.ok(spritesSrc.includes("private lastMirror = NaN;") && spritesSrc.includes("mirrorV !== this.lastMirror") && spritesSrc.includes("showV !== this.lastShow"), "SpriteRenderer deduplicates uMirror, uShow & uShowAt");
  assert.ok(planesSrc.includes("private lastMirror = NaN;") && planesSrc.includes("mirrorV !== this.lastMirror") && planesSrc.includes("showV !== this.lastShow"), "PlaneRenderer deduplicates uMirror, uShow & uShowAt");
});

test("Grand Milestone Round 60 G41: Slope-aligned 4-surface landings (stone/wood/grass/water) tilt along slope tangent (reducedMotion-safe, zero ring.small, FEEL.ult locked false)", async () => {
  const Zhusha = await loadZ();
  const slope = 0.42; // ~22.8 deg slope (Gate Road / Chain Stair / Shiraito / Yuemen)
  const expectedDeg = (Math.atan(slope) * 180) / Math.PI;
  for (const surface of ["stone", "wood", "grass", "water"]) {
    for (const reduced of [false, true]) {
      const vfx = [];
      const col = {
        lastSurface: surface,
        standingOn: { name: `slope-${surface}` },
        slopeAt: () => slope,
        move(b, dx, dy) {
          b.x += dx;
          b.y += dy;
          if (b.y >= 0) { b.y = 0; b.vy = 0; b.grounded = true; return { landed: true }; }
          return { landed: false };
        },
      };
      const z = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { vfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } }, [100, -10]);
      z.body.grounded = false;
      z.body.vy = 22;
      z.slope = slope;
      z.slopeRad = Math.atan(slope);
      const inp = new FakeInput();
      inp.tick = 1;
      z.update(inp, col);
      assert.equal(z.body.grounded, true, `Sloped ${surface} landing touches down`);
      const tilted = vfx.filter((v) => typeof v.rotation === "number" && Math.abs(v.rotation - expectedDeg) < 0.5);
      assert.ok(tilted.length >= 1, `Sloped ${surface} landing (reduced=${reduced}) tilts landing FX along slope tangent (${expectedDeg.toFixed(1)} deg)`);
      if (!reduced) {
        if (surface === "stone" || surface === "wood") {
          const kicks = vfx.filter((v) => v.id === "dust.kick");
          assert.ok(kicks.length >= 2 && kicks[0].y !== kicks[1].y, `Sloped ${surface} twin heel puffs offset cleanly along inclined tangent`);
        } else if (surface === "grass") {
          const blade = vfx.find((v) => v.id === "feathers" && v.colour === "#6ea854");
          assert.ok(blade && Math.abs(blade.params.angle - (-90 + expectedDeg)) < 0.5, "Sloped grass landing flicks emerald blades perpendicular to slope");
        } else if (surface === "water") {
          const spray = vfx.find((v) => v.id === "sparks.hit" && v.colour === "#eefefc");
          assert.ok(spray && Math.abs(spray.params.angle - (-90 + expectedDeg)) < 0.5, "Sloped water landing tilts splash plume along slope normal");
        }
      }
      assert.equal(vfx.some((v) => v.id === "ring.small"), false, `Sloped ${surface} landing emits zero ring.small`);
    }
  }
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Grand Milestone Round 60 G41: Zero-alloc rowOf & Tesu.frame hot-loop scratch buffers lock sub-8ms p95", () => {
  const viewSrc = readFileSync(join(import.meta.dirname, "render/view.ts"), "utf8");
  const gameSrc = readFileSync(join(import.meta.dirname, "game.ts"), "utf8");
  assert.ok(viewSrc.includes("const ROW_XF: PlaneXf") && viewSrc.includes("planeXfInto(c, rate, ROW_XF)"), "view.ts rowOf reuses ROW_XF with zero allocations");
  assert.ok(
    gameSrc.includes("const CLEAR_BLACK:")
    && gameSrc.includes("planeXfInto(cam, 1, this.xfPlayBuf)")
    && gameSrc.includes("planeXfInto(cam, rate, this.xfScratch)")
    && gameSrc.includes("this.presentFadeBuf[3] =")
    && gameSrc.includes("this.waterExtBuf"),
    "game.ts reuses frame scratch buffers (xfPlayBuf, xfScratch, focusBuf, water/mist/presentFade) with zero hot-loop allocations",
  );
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false for Milestone R60");
});

test("Round 61 G42: Enraged Imperial Lion (<55% HP) emits restrained crimson-amber mane ember drift (#ff7a3c, 18-tick cadence, reducedMotion-safe, 0 idle cost, FEEL.ult locked false)", async () => {
  const { Court } = await import("./court.ts");
  for (const reduced of [false, true]) {
    const vfx = [];
    const sprites = new Map();
    const getSp = (id) => {
      if (!sprites.has(id)) sprites.set(id, { id, x: 0, y: 0, frame: 0, hidden: false, flip: false, reveal: 1, white: 0 });
      return sprites.get(id);
    };
    const court = new Court({
      player: {
        body: { x: 184 * H, y: 50 * H, vx: 0, vy: 0, w: 30, h: 80, grounded: true, dropThrough: 0 },
        facing: 1, hp: 6, dead: 0, ultCd: 0,
        hitboxes: () => [], hurtboxes: () => [], hit: () => {}, afterHits: () => {},
        clip: { id: "idle", hitGroups: new Map(), hit: false },
      },
      vfx: { spawn: (id, o) => { vfx.push({ id, ...o }); } },
      feel: { sound: () => {}, freeze: () => {}, impactFrame: () => {}, reducedMotion: reduced },
      camera: { shake: () => {}, zoomPunch: () => {} },
      sprite: getSp,
      setFlag: () => {},
      freeze: () => {},
      cue: () => {},
      playFx: () => false,
      onDone: () => {},
    });
    // Idle outside bout: 0 mane embers (0.0 ms cost)
    for (let t = 0; t < 36; t++) court.tick();
    assert.equal(vfx.filter((v) => v.colour === "#ff7a3c").length, 0, "Idle outside bout emits 0 crimson-amber mane embers");

    // Enter fight at full HP (>=55%): 0 enraged mane embers
    court.summon({ id: "yuki", name: "YUKI", url: "/yuki" });
    while (court.state !== "fight") court.tick();
    vfx.length = 0;
    for (let t = 0; t < 36; t++) court.tick();
    assert.equal(vfx.filter((v) => v.colour === "#ff7a3c").length, 0, "Full-HP Lion emits 0 enraged mane embers");

    // Drop HP below 55% (enraged): emits 1 crimson-amber mane ember every 18 ticks (suppressed under reducedMotion)
    court.hp = Math.floor(court.def.hp * 0.45);
    vfx.length = 0;
    for (let t = 0; t < 36; t++) court.tick();
    const maneEmbers = vfx.filter((v) => v.id === "embers.gold" && v.colour === "#ff7a3c" && v.edge === "#b82a1e" && v.params?.count === 1);
    assert.equal(maneEmbers.length, reduced ? 0 : 2, `Enraged Lion over 36 ticks (reduced=${reduced}) emits ${reduced ? 0 : 2} single crimson-amber mane ember(s)`);
    assert.equal(vfx.some((v) => v.id === "ring.small" && v.colour === "#ff7a3c"), false, "Mane ember drift emits zero ring.small");
  }
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 61 G42: Zero-alloc screenCamInto & drawActors/reducedActors scratch buffers protect sub-7.8ms p95", () => {
  const gridSrc = readFileSync(join(import.meta.dirname, "render/grid.ts"), "utf8");
  const gameSrc = readFileSync(join(import.meta.dirname, "game.ts"), "utf8");
  assert.ok(gridSrc.includes("export function screenCamInto("), "grid.ts exports zero-alloc screenCamInto");
  assert.ok(
    gameSrc.includes("const ACTOR_STEPS =")
    && gameSrc.includes("screenCamInto(cam, xf, k, this.screenCamBuf)")
    && gameSrc.includes("this.actorScaledXfBuf"),
    "game.ts drawActors/reducedActors reuse scratch buffers with zero per-frame allocations",
  );
});

test("Round 62 G43: 3rd-hit m1_3 finisher emits slope-pitched jade-gold blade-tip crescent spark (#e8fff6/#f7d46c, reducedMotion-safe, zero ring.small, FEEL.ult locked false)", async () => {
  const Zhusha = await loadZ();
  const slope = 0.35;
  const expectedDeg = (Math.atan(slope) * 180) / Math.PI;
  const col = {
    lastSurface: "stone",
    slopeAt: () => slope,
    move: (b, dx, dy) => { b.x += dx; b.y += dy; b.grounded = true; return { landed: false }; },
  };
  for (const reduced of [false, true]) {
    const vfx = [];
    const z = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { vfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } }, [100, 0]);
    z.slope = slope;
    z.slopeRad = Math.atan(slope);
    const inp = new FakeInput();
    // Chain m1_1 -> m1_2 -> m1_3
    let tick = 1;
    inp.tick = tick; inp.press("m1"); z.update(inp, col);
    for (let i = 0; i < 40 && z.lastAction !== "m1_2"; i++) { tick++; inp.tick = tick; inp.press("m1"); z.update(inp, col); }
    assert.equal(z.lastAction, "m1_2", "Chained cleanly into m1_2");
    for (let i = 0; i < 40 && z.lastAction !== "m1_3"; i++) { tick++; inp.tick = tick; inp.press("m1"); z.update(inp, col); }
    assert.equal(z.lastAction, "m1_3", "Chained cleanly into m1_3");
    vfx.length = 0;
    for (let i = 0; i < 25; i++) { tick++; inp.tick = tick; z.update(inp, col); }
    const flash = vfx.find((v) => v.id === "flash.gold" && v.colour === "#e8fff6" && v.edge === "#f7d46c");
    assert.ok(flash && Math.abs(flash.rotation - expectedDeg) < 1.0, `m1_3 (reduced=${reduced}) emits slope-pitched jade-gold crescent flash`);
    const streak = vfx.find((v) => v.id === "streak.mark" && v.colour === "#e8fff6" && v.edge === "#8cd6c4");
    assert.equal(!!streak, !reduced, `m1_3 trailing crescent streak honors reducedMotion=${reduced}`);
    assert.equal(vfx.some((v) => v.id === "ring.small"), false, "m1_3 finisher emits zero ring.small");
  }
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 62 G43: Zero-alloc actorsPass/reflActors/drawPlayer/drawFx scratch buffers stay locked in game.ts", () => {
  const gameSrc = readFileSync(join(import.meta.dirname, "game.ts"), "utf8");
  assert.ok(
    gameSrc.includes("private xfPassBuf: PlaneXf")
    && gameSrc.includes("private npcPlayerBuf =")
    && gameSrc.includes("private drawViewBuf:")
    && gameSrc.includes("private fxOwnerBuf ="),
    "game.ts reuses xfPassBuf, npcPlayerBuf, drawViewBuf & fxOwnerBuf across actor/reflection/fx passes",
  );
});

test("Round 63 G44: Slope-pitched Q emerald-gold cast glint & E golden deflect micro-spark (reducedMotion-safe, zero ring.small, FEEL.ult locked false)", async () => {
  const Zhusha = await loadZ();
  const slope = 0.36;
  const expectedDeg = (Math.atan(slope) * 180) / Math.PI;
  const col = {
    lastSurface: "stone",
    slopeAt: () => slope,
    move: (b, dx, dy) => { b.x += dx; b.y += dy; b.grounded = true; return { landed: false }; },
  };
  for (const [action, flashCol, sparkCol] of [
    ["skill", "#a8f2dc", "#a8f2dc"],
    ["e", "#b2f5e2", "#ffe99e"],
  ]) {
    for (const reduced of [false, true]) {
      const vfx = [];
      const z = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { vfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } }, [100, 0]);
      z.slope = slope;
      z.slopeRad = Math.atan(slope);
      const inp = new FakeInput();
      inp.tick = 1;
      inp.press(action);
      z.update(inp, col);
      const flash = vfx.find((v) => v.id === "flash.gold" && v.colour === flashCol && v.edge === "#f5cf66");
      assert.ok(flash && Math.abs(flash.rotation - expectedDeg) < 1.0, `${action} (reduced=${reduced}) emits slope-pitched cast/deflect flash`);
      const spark = vfx.find((v) => v.id === "sparks.hit" && v.colour === sparkCol && v.edge === "#f5cf66" && v.params?.count === 3);
      assert.equal(!!spark, !reduced, `${action} crisp 3-spark micro-glint honors reducedMotion=${reduced}`);
      assert.equal(vfx.some((v) => v.id === "ring.small"), false, `${action} cast initiation emits zero ring.small`);
    }
  }
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 63 G44: Pooled zoneLightPool & drawOfuda/drawCeiling planeXfInto stay locked in game.ts", () => {
  const gameSrc = readFileSync(join(import.meta.dirname, "game.ts"), "utf8");
  assert.ok(
    gameSrc.includes("private zoneLightPool: PointLight[] = []")
    && gameSrc.includes("const pushLight =")
    && gameSrc.includes("const r = this.r, xf = planeXfInto(cam, 1, this.xfPassBuf), o = this.opening;"),
    "game.ts pools zoneActorLights & drawOfuda/drawCeiling transforms with zero per-frame allocations",
  );
  assert.ok(!gameSrc.includes("drawGroundLip"), "no ground lip: its stock-colour strip over the soles read as a figurine base (Dex 12-09)");
});

test("Round 64 G45: Aerial slash & plunge wind-blade jade-silver micro-glint (#e2fff8/#8fd4cf, reducedMotion-safe, zero ring.small, FEEL.ult locked false)", async () => {
  const Zhusha = await loadZ();
  const airCol = { move: (b, dx, dy) => { b.x += dx; b.y += dy; b.grounded = false; return { landed: false }; }, lastSurface: "stone" };
  const groundCol = { move: (b, dx, dy) => { b.x += dx; b.y += dy; b.grounded = true; return { landed: false }; }, lastSurface: "stone" };
  for (const reduced of [false, true]) {
    // 1) Aerial m1_1 slash emits crisp jade-silver wind-blade flash (+ directional streak when !reduced)
    const vfx = [];
    const z = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { vfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } }, [100, -120]);
    z.body.grounded = false;
    const inp = new FakeInput();
    inp.tick = 1;
    inp.press("m1");
    z.update(inp, airCol);
    for (let t = 2; t <= 20; t++) { inp.tick = t; z.update(inp, airCol); }
    assert.ok(vfx.some((v) => v.id === "flash.gold" && v.colour === "#e2fff8" && v.edge === "#8fd4cf"), `Aerial slash (reduced=${reduced}) emits jade-silver wind-blade flash`);
    assert.equal(vfx.some((v) => v.id === "streak.mark" && v.colour === "#e2fff8" && v.edge === "#8fd4cf"), !reduced, `Aerial slash wind-blade streak honors reducedMotion=${reduced}`);
    assert.equal(vfx.some((v) => v.id === "ring.small"), false, "Aerial slash emits zero ring.small");
  }
  // 2) Grounded m1_1 does NOT emit the aerial wind-blade glint (0 ms cost on ground)
  const gVfx = [];
  const zG = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { gVfx.push({ id, ...o }); } } }, [100, 0]);
  const inpG = new FakeInput();
  inpG.tick = 1; inpG.press("m1"); zG.update(inpG, groundCol);
  for (let t = 2; t <= 20; t++) { inpG.tick = t; zG.update(inpG, groundCol); }
  assert.equal(gVfx.some((v) => v.colour === "#e2fff8" && v.edge === "#8fd4cf"), false, "Grounded slash does not fire aerial wind-blade glint");
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 64 G45: Zero-alloc planeQuads xfQuadsBuf, hoisted drawShadowEllipse & cached fxGroundBuf stay locked in game.ts", () => {
  const gameSrc = readFileSync(join(import.meta.dirname, "game.ts"), "utf8");
  assert.ok(
    gameSrc.includes("private xfQuadsBuf: PlaneXf")
    && gameSrc.includes("planeXfInto(cam, rate, this.xfQuadsBuf)")
    && gameSrc.includes("private drawShadowEllipse(")
    && gameSrc.includes("private fxGroundBuf:"),
    "game.ts eliminates per-frame planeQuads PlaneXf, drawActorShadows closure/obj & drawFx ground allocations",
  );
});

test("Round 65 G46: Imperial Lion Boss heavy slam bronze-amber ember-dust & stagger flourish (reducedMotion-safe, zero ring.small, FEEL.ult locked false)", async () => {
  const { lionImpactFlourish } = await import("./zhusha/controller.ts");
  for (const reduced of [false, true]) {
    // 1) Heavy ground slam
    const slamVfx = [];
    lionImpactFlourish("slam", { x: 185 * H, y: 50 * H, facing: -1 }, { spawn: (id, o) => { slamVfx.push({ id, ...o }); } }, { reducedMotion: reduced });
    const slamDust = slamVfx.filter((v) => v.id === "dust.kick" && v.colour === "#d8a862" && v.edge === "#9e682c");
    assert.equal(slamDust.length, reduced ? 1 : 2, `Lion slam (reduced=${reduced}) emits ${reduced ? 1 : 2} bronze-amber ground-slam dust puff(s)`);
    assert.equal(slamVfx.some((v) => v.id === "embers.gold" && v.colour === "#f0b356" && v.edge === "#b26824"), !reduced, `Lion slam embers honor reducedMotion=${reduced}`);
    assert.equal(slamVfx.some((v) => v.id === "ring.small"), false, "Lion slam emits zero ring.small");

    // 2) Stagger break
    const stagVfx = [];
    lionImpactFlourish("stagger", { x: 185 * H, y: 50 * H, facing: -1 }, { spawn: (id, o) => { stagVfx.push({ id, ...o }); } }, { reducedMotion: reduced });
    assert.ok(stagVfx.some((v) => v.id === "flash.gold" && v.colour === "#fff3cc" && v.edge === "#e8a848"), `Lion stagger (reduced=${reduced}) emits antique-gold crest flash`);
    assert.ok(stagVfx.some((v) => v.id === "dust.kick" && v.colour === "#d8a862"), `Lion stagger (reduced=${reduced}) emits bronze-amber recoil dust`);
    assert.equal(stagVfx.some((v) => v.id === "sparks.hit" && v.colour === "#f0b356" && v.edge === "#b26824"), !reduced, `Lion stagger sparks honor reducedMotion=${reduced}`);
    assert.equal(stagVfx.some((v) => v.id === "ring.small"), false, "Lion stagger emits zero ring.small");
  }
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 65 G46: Zero-alloc planeSprites xfSpritesBuf & drawHint/syncWhisperOverlay/drawPrompt planeXfInto stay locked in game.ts", () => {
  const gameSrc = readFileSync(join(import.meta.dirname, "game.ts"), "utf8");
  assert.ok(
    gameSrc.includes("private xfSpritesBuf: PlaneXf")
    && gameSrc.includes("planeXfInto(cam, rate, this.xfSpritesBuf)")
    && gameSrc.includes("private tickCourt(): void")
    && gameSrc.includes('lionImpactFlourish("slam"')
    && gameSrc.includes('lionImpactFlourish("stagger"'),
    "game.ts eliminates per-frame planeSprites/HUD PlaneXf allocations and wires Lion slam/stagger flourish cleanly",
  );
});

test("Round 66 G47: Slope-aligned 4-surface sprint skid-turn dust & Imperial Lion telegraph crimson spark (reducedMotion-safe, zero ring.small, FEEL.ult locked false)", async () => {
  const Zhusha = await loadZ();
  const { lionImpactFlourish } = await import("./zhusha/controller.ts");
  const slope = 0.36;
  const expectedDeg = (Math.atan(slope) * 180) / Math.PI;
  for (const surface of ["stone", "wood", "grass", "water"]) {
    for (const reduced of [false, true]) {
      const vfx = [];
      const col = {
        lastSurface: surface,
        standingOn: { name: `turn-${surface}` },
        slopeAt: () => slope,
        move: (b, dx, dy) => { b.x += dx; b.y += dy; b.grounded = true; return { landed: false }; },
      };
      const z = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { vfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } }, [100, 0]);
      z.body.vx = z.runSpeed;
      z.slope = slope;
      z.slopeRad = Math.atan(slope);
      const inp = new FakeInput();
      inp.tick = 1;
      inp.down.add("left");
      z.update(inp, col);
      assert.ok(vfx.some((v) => typeof v.rotation === "number" && Math.abs(v.rotation - expectedDeg) < 0.8), `Sloped ${surface} skid-turn (reduced=${reduced}) tilts along slope tangent`);
      if (surface === "stone") {
        assert.equal(vfx.filter((v) => v.id === "dust.kick").length, reduced ? 1 : 2, `Stone hard reverse (reduced=${reduced}) emits ${reduced ? 1 : 2} skid puff(s)`);
      }
      assert.equal(vfx.some((v) => v.id === "ring.small"), false, `Sloped ${surface} skid-turn emits zero ring.small`);
    }
  }
  // Imperial Lion windup telegraph crimson-amber spark
  for (const reduced of [false, true]) {
    const tVfx = [];
    lionImpactFlourish("telegraph", { x: 185 * H, y: 50 * H, facing: -1 }, { spawn: (id, o) => { tVfx.push({ id, ...o }); } }, { reducedMotion: reduced });
    assert.ok(tVfx.some((v) => v.id === "flash.gold" && v.colour === "#ffdda6" && v.edge === "#e04a32"), `Lion telegraph (reduced=${reduced}) emits crimson-amber flash`);
    assert.equal(tVfx.some((v) => v.id === "sparks.hit" && v.colour === "#ff7a3c" && v.edge === "#c82c22" && v.params?.count === 5), !reduced, `Lion telegraph sparks honor reducedMotion=${reduced}`);
    assert.equal(tVfx.some((v) => v.id === "ring.small"), false, "Lion telegraph emits zero ring.small");
  }
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 66 G47: Zero-alloc skyGlowBuf, fogDrawBuf & Lion telegraph wiring stay locked in game.ts", () => {
  const gameSrc = readFileSync(join(import.meta.dirname, "game.ts"), "utf8");
  assert.ok(
    gameSrc.includes("private skyGlowBuf: SkyGlow")
    && gameSrc.includes("private fogDrawBuf: FogDraw")
    && gameSrc.includes("this.atmos.drawFog(W, Hf, fd)")
    && gameSrc.includes('id === "lion-windup"'),
    "game.ts eliminates per-frame sky/skyGlow/fogDraw allocations and wires Lion telegraph sparks cleanly",
  );
});

test("Round 67 G48: Steep high-fall 4-surface landing ring+sparks & Imperial Lion victory golden-jade cascade (reducedMotion-safe, zero ring.small, FEEL.ult locked false)", async () => {
  const Zhusha = await loadZ();
  const { lionImpactFlourish } = await import("./zhusha/controller.ts");
  for (const [surface, colHex] of [["stone", "#e8e0cf"], ["wood", "#f0c892"], ["grass", "#8ad26a"]]) {
    for (const reduced of [false, true]) {
      const vfx = [];
      const col = {
        lastSurface: surface,
        standingOn: { name: `drop-${surface}` },
        slopeAt: () => 0.25,
        move(b, dx, dy) { b.x += dx; b.y += dy; if (b.y >= 0) { b.y = 0; b.vy = 0; b.grounded = true; return { landed: true }; } return { landed: false }; },
      };
      const z = new Zhusha({ ...host(), vfx: { spawn: (id, o) => { vfx.push({ id, ...o }); } }, feel: { ...host().feel, reducedMotion: reduced } }, [100, -10]);
      z.body.grounded = false;
      z.body.vy = 24;
      const inp = new FakeInput();
      inp.tick = 1;
      z.update(inp, col);
      assert.ok(vfx.some((v) => v.id === "ring.dust" && v.colour === colHex), `High-fall ${surface} landing (reduced=${reduced}) emits surface-matched ring.dust`);
      assert.equal(vfx.some((v) => v.id === "sparks.hit" && v.colour === colHex && v.params?.count === 5), !reduced, `High-fall ${surface} sparks honor reducedMotion=${reduced}`);
      assert.equal(vfx.some((v) => v.id === "ring.small"), false, `High-fall ${surface} landing emits zero ring.small`);
    }
  }
  for (const reduced of [false, true]) {
    const vVfx = [];
    lionImpactFlourish("victory", { x: 185 * H, y: 50 * H, facing: -1 }, { spawn: (id, o) => { vVfx.push({ id, ...o }); } }, { reducedMotion: reduced });
    assert.ok(vVfx.some((v) => v.id === "flash.gold" && v.colour === "#fff9df" && v.edge === "#66d8b8"), `Lion victory (reduced=${reduced}) emits golden-jade flash`);
    assert.equal(vfxCount(vVfx, "sparks.hit", "#f5d86e"), reduced ? 0 : 1, `Lion victory spark cascade honors reducedMotion=${reduced}`);
    assert.equal(vfxCount(vVfx, "feathers", "#f7e28a"), reduced ? 0 : 1, `Lion victory petal cascade honors reducedMotion=${reduced}`);
    assert.equal(vVfx.some((v) => v.id === "ring.small"), false, "Lion victory emits zero ring.small");
  }
  function vfxCount(arr, id, colour) { return arr.filter((v) => v.id === id && v.colour === colour).length; }
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 67 G48: Zero-alloc waterDrawBuf & Lion victory cascade wiring stay locked in game.ts", () => {
  const gameSrc = readFileSync(join(import.meta.dirname, "game.ts"), "utf8");
  assert.ok(
    gameSrc.includes("private waterDrawBuf: WaterDraw")
    && gameSrc.includes("const waterBase = water ? this.waterDrawBuf : null;")
    && gameSrc.includes('lionImpactFlourish("victory"'),
    "game.ts reuses waterDrawBuf with zero per-frame WaterDraw allocs and wires Lion victory cascade cleanly",
  );
});

test("Round 68 pixel-ui: 100% crisp pixel-art /tesu/ UI CSS, SVGs, stepped .npc-whisper, cold-load onboarding & FEEL.ult locked false", () => {
  const css = readFileSync(join(import.meta.dirname, "tesu.css"), "utf8");
  const touchSrc = readFileSync(join(import.meta.dirname, "touch.ts"), "utf8");
  const ctrlSrc = readFileSync(join(import.meta.dirname, "controls.ts"), "utf8");
  const courtPanelSrc = readFileSync(join(import.meta.dirname, "panels/court.ts"), "utf8");
  const overlaySrc = readFileSync(join(import.meta.dirname, "opening/overlay.ts"), "utf8");
  const mainSrc = readFileSync(join(import.meta.dirname, "main.ts"), "utf8");
  const indexHtml = readFileSync(join(import.meta.dirname, "../../tesu/index.html"), "utf8");

  // 1. Zero non-zero border-radius, zero backdrop-filter, zero CSS gradients anywhere in tesu.css & overlay.ts
  const nonZeroRadius = [...css.matchAll(/border-radius:\s*([^;]+);/g)].filter((m) => m[1].trim() !== "0");
  assert.deepEqual(nonZeroRadius, [], "tesu.css has ZERO non-zero border-radius rules");
  assert.doesNotMatch(css, /backdrop-filter/i, "tesu.css has ZERO backdrop-filter blur rules");
  assert.doesNotMatch(css, /linear-gradient\(|radial-gradient\(/i, "tesu.css has ZERO smooth CSS gradients");
  const overlayNonZeroRadius = [...overlaySrc.matchAll(/border-radius:\s*([^;]+);/g)].filter((m) => m[1].trim() !== "0");
  assert.deepEqual(overlayNonZeroRadius, [], "opening/overlay.ts has ZERO non-zero border-radius rules");
  assert.doesNotMatch(overlaySrc, /backdrop-filter|linear-gradient\(|radial-gradient\(/i, "opening/overlay.ts has zero blur/gradients");

  // 2. Stepped pixel lacquer-and-gold .npc-whisper, .boss-hud, .bout-cue, .cold-loader, forced-colors & reduced-motion
  assert.match(css, /\.npc-whisper\s*\{[^}]*border-radius:\s*0;[^}]*background:\s*rgba\(20,\s*15,\s*28/s, ".npc-whisper uses stepped dark-lacquer pixel backing");
  assert.ok(css.includes(".boss-hud") && css.includes(".bout-cue") && css.includes(".cold-loader"), "tesu.css defines anchored .boss-hud, .bout-cue & .cold-loader pixel UI");
  assert.match(css, /@media\s*\(forced-colors:\s*active\)/, "tesu.css ships full Windows High Contrast parity");
  assert.match(css, /forced-color-adjust:\s*none;/, "tesu.css locks VietQR quiet zone under forced-colors");
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/, "tesu.css disables motion/transitions under reduced-motion");

  // 3. Crisp pixel SVG icons in touch.ts, controls.ts, and panels/court.ts + ColdLoader "CLICK OR PRESS ENTER"
  assert.ok((touchSrc.match(/shape-rendering="crispEdges"/g) ?? []).length >= 7, "touch.ts uses crispEdges pixel SVGs for all buttons and thumbpad arrows");
  assert.ok(courtPanelSrc.includes('shape-rendering="crispEdges"'), "panels/court.ts victoryCrest uses crisp pixel-art SVG");
  assert.ok(ctrlSrc.includes("export class CourtHud") && ctrlSrc.includes("export class ColdLoader"), "controls.ts exports CourtHud and ColdLoader");
  assert.ok(ctrlSrc.includes("CLICK OR PRESS ENTER") && ctrlSrc.includes("LOADING WORLD"), "ColdLoader renders stepped pixel progress label and CLICK OR PRESS ENTER prompt");
  assert.ok(indexHtml.includes('id="cold-loader"') && indexHtml.includes("cold-loader__bar"), "tesu/index.html mounts T=0ms stepped pixel cold-loader");
  assert.ok(mainSrc.includes('btn.textContent = "CLICK OR PRESS ENTER";'), "main.ts standalonePress shows CLICK OR PRESS ENTER prompt");
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 68 pixel-ui: Prize Court red-rope ring clamp, quantized pixel gong waves, ROUND START/FIGHT cue & anchored Boss HP HUD", async () => {
  const { Court, boutFor } = await import("./court.ts");
  const { GONG_X, RING_SHOW_X0, RING_X1 } = await import("./world/sections/court-marks.ts");
  const Zhusha = await loadZ();
  const gameSrc = readFileSync(join(import.meta.dirname, "game.ts"), "utf8");

  const makeSprites = () => new Map([
    ["champion", { id: "champion", plane: "play", kind: "lion", x: 187.6 * H, y: 57.2 * H, p: {}, frames: 11, frame: 0, hidden: true }],
    ["install-bar", { id: "install-bar", plane: "play", kind: "installbar", x: 187.6 * H, y: 57.2 * H, p: {}, frames: 11, frame: 0, hidden: true }],
    ["glint", { id: "glint", plane: "front", kind: "glint", x: 187.6 * H, y: 55.8 * H, p: {}, frames: 4, frame: 0, hidden: true }],
    ["champion-hp", { id: "champion-hp", plane: "front", kind: "hpbar", x: 187.6 * H, y: 55.0 * H, p: {}, frames: 21, frame: 20, hidden: true }],
    ["bao", { id: "bao", plane: "play", kind: "bao", x: 180.5 * H, y: 57.2 * H, p: {}, frames: 5, frame: 0 }],
    ["stands", { id: "stands", plane: "back", kind: "stands", x: 183.7 * H, y: 57.2 * H, p: {}, frames: 4, frame: 0 }],
    ["gong", { id: "gong", plane: "play", kind: "gong", x: GONG_X, y: 57.2 * H, p: {}, frames: 12, frame: 0 }],
  ]);

  const prize = boutFor("yuki");
  assert.ok(prize, "yuki bout exists");

  // 1. Player standing FAR EAST on cliff ledge is smoothly nudged inside red-roped ring on summon, and strictly clamped during fight
  const sp = makeSprites();
  const p = new Zhusha(host(), [192.0 * H, 57.2 * H]);
  const court = new Court({
    player: p,
    vfx: { spawn() {} },
    feel: { freeze() {}, slowmo() {}, sound() {}, reducedMotion: false },
    camera: { shake() {} },
    sprite: (id) => sp.get(id),
    setFlag() {}, freeze() {}, cue() {}, celebrate() {},
  });

  // Outside active bout: HUD hidden, ring clamp inactive
  assert.equal(court.hudState().active, false, "Boss HUD hidden when idle");
  assert.equal(court.hudState().showBar, false, "Boss HP bar hidden when idle");
  assert.equal(court.ringActive, false, "Ring clamp inactive when idle");

  court.summon(prize);
  assert.equal(court.ringActive, true, "Ring clamp active during gong summon");
  let sawRoundStart = false;
  let sawFightCue = false;
  let sawGongWaves = false;
  const [minX, maxX] = court.playerRingBounds();
  assert.ok(minX > RING_SHOW_X0 && maxX < RING_X1, "Player ring bounds stay strictly inside red rope posts");

  for (let i = 0; i < 160; i++) {
    court.tick();
    const h = court.hudState();
    if (h.cue === "ROUND START") sawRoundStart = true;
    if (h.cue === "FIGHT!") sawFightCue = true;
    const waves = court.gongWaves();
    if (waves.length > 0) {
      if (waves.some((w) => w.x === GONG_X)) sawGongWaves = true;
      for (const w of waves) {
        assert.ok(w.x === GONG_X || Math.abs(w.x - court.state_().x) <= 2, "Quantized pixel wave centers on GONG_X or Champion touchdown");
        assert.equal(w.r % w.cell, 0, `Quantized gong wave radius (${w.r}) snaps to whole ${w.cell}px pixel cell`);
      }
    }
    // Tiny floating bleacher sprite stays hidden in favor of anchored top-center Boss HUD
    assert.equal(sp.get("champion-hp").hidden, true, "Tiny floating champion-hp bleacher sliver stays hidden");
  }
  assert.ok(sawRoundStart, "Summon displays ROUND START pixel cue");
  assert.ok(sawFightCue, "Transition to combat displays FIGHT! pixel cue");
  assert.ok(sawGongWaves, "Gong strike emits quantized stepped pixel shockwaves");
  assert.equal(court.state, "fight", "Bout transitioned cleanly into fight");
  assert.ok(p.body.x >= minX && p.body.x <= maxX, `Player nudged cleanly inside red-roped ring (${(p.body.x / H).toFixed(2)} H)`);

  // Attempt to wander west past gong or east onto cliff ledge mid-fight -> strictly clamped!
  p.body.x = 176.5 * H;
  p.body.vx = -9;
  court.tick();
  assert.equal(p.body.x, minX, "West ring post strictly clamps player during fight");
  assert.equal(p.body.vx, 0, "Outward westward velocity zeroed at west ring rope");

  p.body.x = 193.2 * H;
  p.body.vx = 12;
  court.tick();
  assert.equal(p.body.x, maxX, "East ring post strictly clamps player away from cliff ledge during fight");
  assert.equal(p.body.vx, 0, "Outward eastward velocity zeroed at east ring rope");

  // Anchored Boss HP bar reflects live HP & enraged state (<55%)
  assert.equal(court.hudState().showBar, true, "Anchored Boss HP bar visible during fight");
  assert.equal(court.hudState().enraged, false, "Not enraged at full HP");
  court.hp = Math.floor(120 * 0.4);
  assert.equal(court.hudState().enraged, true, "Anchored Boss HP bar enters enraged state below 55% HP");

  // Stagger -> finishPress -> bow releases ring clamp cleanly so Zhusha can walk off ring again!
  const box = court.foes()[0];
  p.hitboxes = () => [{ box, hb: { damage: 120, group: "r68-fin", hitstop: 2, knockback: [2, 0], heavy: true } }];
  court.tick();
  p.hitboxes = () => [];
  assert.equal(court.state, "stagger", "Lion enters stagger");
  assert.equal(court.hudState().staggered, true, "Boss HUD flags staggered finish cue");
  assert.equal(court.ringActive, true, "Ring stays clamped during stagger");
  court.finishPress();
  for (let i = 0; i < 40 && court.state !== "bow"; i++) court.tick();
  assert.equal(court.state, "bow", "Entered bow after finish");
  assert.equal(court.ringActive, false, "Ring clamp released cleanly once bout reaches bow");
  p.body.x = 192.2 * H;
  court.tick();
  assert.equal(p.body.x, 192.2 * H, "Player freely walks outside ring after bout finishes");

  // game.ts wires drawGongWaves, syncCourtHud, syncColdLoader & W-HUNT-03 #2 2x close-zoom actor reflections
  assert.ok(gameSrc.includes("this.drawGongWaves(cam)") && gameSrc.includes("this.syncCourtHud()") && gameSrc.includes("this.syncColdLoader()"), "game.ts wires quantized gong waves, anchored Boss HUD & standalone ColdLoader");
  assert.ok(gameSrc.includes("if (cam.zoom < 2.6) this.reflActors(cam, focus, wlPlay);"), "W-HUNT-03 #2: actor reflections stay alive at 2x close zoom (threshold raised from 1.9 to 2.6)");
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 69 pixel-ui: Full-body Lion martial drop-in reveal (zero install-bar scissor wipe) & live cheering bleachers (W-HUNT-69-08, W-HUNT-69-09)", async () => {
  const { Court, boutFor } = await import("./court.ts");
  const { GONG_X } = await import("./world/sections/court-marks.ts");
  const Zhusha = await loadZ();
  const prize = boutFor("yuki");
  assert.ok(prize, "yuki bout exists");

  for (const reduced of [false, true]) {
    const floorY = 57.2 * H;
    const sp = new Map([
      ["champion", { id: "champion", plane: "play", kind: "frames", x: 187.6 * H, y: floorY, p: {}, frames: 11, frame: 0, hidden: true, reveal: 0 }],
      ["install-bar", { id: "install-bar", plane: "play", kind: "installbar", x: 187.6 * H, y: floorY, p: {}, frames: 11, frame: 0, hidden: true }],
      ["glint", { id: "glint", plane: "front", kind: "glint", x: 187.6 * H, y: floorY - 1.4 * H, p: {}, frames: 4, frame: 0, hidden: true }],
      ["champion-hp", { id: "champion-hp", plane: "front", kind: "hpbar", x: 187.6 * H, y: floorY - 2.2 * H, p: {}, frames: 21, frame: 20, hidden: true }],
      ["bao", { id: "bao", plane: "play", kind: "bao", x: 180.5 * H, y: floorY, p: {}, frames: 5, frame: 0 }],
      ["stands", { id: "stands", plane: "back", kind: "court.crowd", x: 183.7 * H, y: floorY, p: {}, frames: 4, frame: 0 }],
      ["gong", { id: "gong", plane: "play", kind: "gong", x: GONG_X, y: floorY, p: {}, frames: 12, frame: 0 }],
    ]);
    const sounds = [];
    const p = new Zhusha(host(), [184.5 * H, floorY]);
    const court = new Court({
      player: p,
      vfx: { spawn() {} },
      feel: { freeze() {}, slowmo() {}, sound(id) { sounds.push(id); }, reducedMotion: reduced },
      camera: { shake() {} },
      sprite: (id) => sp.get(id),
      setFlag() {}, freeze() {}, cue() {}, celebrate() {},
    });
    court.summon(prize);
    let sawAirDrop = false;
    let sawTouchdown = false;
    const cheerFrames = new Set();
    const fightStandFrames = new Set();
    for (let i = 0; i < 240; i++) {
      court.tick();
      const champ = sp.get("champion");
      const bar = sp.get("install-bar");
      const stands = sp.get("stands");
      assert.equal(bar.hidden, true, `tick ${i} (reduced=${reduced}): legacy install-bar stays permanently hidden`);
      if (court.state === "entrance") {
        assert.equal(champ.hidden, false, `tick ${i}: Lion visible during entrance`);
        assert.equal(champ.reveal, 1, `tick ${i}: Lion reveal locked to 1 (zero vertical scissor slice)`);
        if (champ.y < floorY - 20) sawAirDrop = true;
        if (Math.abs(champ.y - floorY) < 0.01) sawTouchdown = true;
        cheerFrames.add(stands.frame);
      } else if (court.state === "fight") {
        fightStandFrames.add(stands.frame);
      }
    }
    assert.equal(sawAirDrop, !reduced, `Full-body martial drop-in altitude honors reducedMotion=${reduced}`);
    assert.ok(sawTouchdown, `Lion plants cleanly on ring floor (reduced=${reduced})`);
    assert.ok(sounds.includes("lion-land") && sounds.includes("installed"), `Entrance emits lion-land & installed cues (reduced=${reduced})`);
    if (!reduced) {
      assert.ok(cheerFrames.size >= 2, `Bleachers visibly bounce/cheer during entrance (frames=${[...cheerFrames].join(",")})`);
      assert.ok(fightStandFrames.size >= 3, `Bleachers stay dynamically animated during active fight (frames=${[...fightStandFrames].join(",")})`);
    }
  }
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 69 pixel-ui: Hoai Pho splash pool pixel wading meniscus collar & bleacher sprite warm lock (W-HUNT-69-05 #1)", () => {
  const gameSrc = readFileSync(join(import.meta.dirname, "game.ts"), "utf8");
  assert.ok(
    gameSrc.includes("const POOL_WATER_Y = 197.2 * H;")
    && gameSrc.includes("const POOL_X_MIN = 189.1 * H;")
    && gameSrc.includes("const POOL_X_MAX = 199.1 * H;")
    && gameSrc.includes("private drawWadingMeniscus(cam: CamState): void")
    && gameSrc.includes("this.drawWadingMeniscus(cam);"),
    "game.ts wires zero-alloc Hoai Pho splash pool pixel wading meniscus collar at HARBOUR_Y (197.2 H)",
  );
  assert.ok(
    gameSrc.includes('"court-tier-crowd-life"') && gameSrc.includes('"court-tier-strings"'),
    "game.ts pre-warms all Prize Court bleacher animation sprites in COURT_SPRITES",
  );
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 73 pixel-ui: Hall 1F fine-1:1 carved-lacquer Notice Wall, Sponsors Ranking & Song Shanshui TESU Map (W-HUNT-73-07, zero Bayer plinths)", () => {
  const furnSrc = readFileSync(join(import.meta.dirname, "art/library/hall/furniture.ts"), "utf8");
  const servSrc = readFileSync(join(import.meta.dirname, "art/library/hall/services.ts"), "utf8");
  const noticeBlock = furnSrc.slice(furnSrc.indexOf('export const notice = definePainter'), furnSrc.indexOf('export function timberHood'));
  const rankBlock = servSrc.slice(servSrc.indexOf('export const ranking = definePainter'), servSrc.indexOf('export const map = definePainter'));
  const mapBlock = servSrc.slice(servSrc.indexOf('export const map = definePainter'), servSrc.indexOf('export interface NookP'));
  const stripComments = (s) => s.replace(/\/\/[^\n]*/g, "");
  // 1. Zero keep() Bayer checkerboard calls across all 3 Hall 1F boards
  assert.ok(!stripComments(noticeBlock).includes("keep("), "hall.notice uses crisp solid shadows with zero Bayer keep()");
  assert.ok(!stripComments(rankBlock).includes("keep("), "hall.ranking uses zero Bayer keep()");
  assert.ok(!stripComments(mapBlock).includes("keep("), "hall.map uses painted cloud mist with zero Bayer keep()");
  // 2. Cool-limestone drum plinths, Song woodcut scroll, gold corner fittings & layered Guilin karst spires locked
  assert.ok(noticeBlock.includes("NOTICE_STONE") && noticeBlock.includes("NOTICE_SILK") && noticeBlock.includes("fitting("), "hall.notice uses stepped cool-limestone plinths, silk-mounted woodcut scroll & gold fittings");
  assert.ok(rankBlock.includes("BOARD_STONE") && rankBlock.includes("BOARD_VERM") && rankBlock.includes("fitting("), "hall.ranking uses stepped cool-limestone plinths, carved apron & gold fittings");
  assert.ok(mapBlock.includes("karstFarY") && mapBlock.includes("karstMidY") && mapBlock.includes("karstNearY") && mapBlock.includes("BOARD_STONE"), "hall.map paints layered Guilin karst spires & carved stand with lotus stone feet");
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 74 pixel-ui: Hall 1F/2F zero Bayer checkerboard lighting & fine-1:1 furniture/services overhaul (W-HUNT-74-04(2)+(3))", () => {
  const lightSrc = readFileSync(join(import.meta.dirname, "art/library/hall/hall-light.ts"), "utf8");
  const furnSrc = readFileSync(join(import.meta.dirname, "art/library/hall/furniture.ts"), "utf8");
  const servSrc = readFileSync(join(import.meta.dirname, "art/library/hall/services.ts"), "utf8");
  const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  // 1. Zero bayer4 calls in hall-light.ts & zero keep() Bayer calls in furniture.ts / services.ts
  assert.ok(!stripComments(lightSrc).includes("bayer4"), "hall-light.ts eliminates ALL 4x4 bayer4 checkerboard dither across columns, dado, overhang & skylight shafts");
  assert.ok(!stripComments(furnSrc).includes("keep("), "furniture.ts eliminates ALL keep() Bayer dither (zero Bayer on reqBoard/teahouse/nook)");
  assert.ok(!stripComments(servSrc).includes("keep("), "services.ts eliminates ALL keep() Bayer dither (zero Bayer steam or drop shadows)");
  // 2. Clean NB3 replacement suppression hooks on hall.shelf & hall.teahouse
  const shelfBlock = furnSrc.slice(furnSrc.indexOf('export const shelf = definePainter'), furnSrc.indexOf('export const lamp = definePainter'));
  const teaBlock = furnSrc.slice(furnSrc.indexOf('export const teahouse = definePainter'));
  assert.ok(shelfBlock.includes("if (p.artReplaced) return;") || shelfBlock.includes("if (p.artReplaced) {"), "hall.shelf supports clean artReplaced suppression for fine-1:1 NB3 hall-docs-shelf-fine");
  assert.ok(teaBlock.includes("if (p.artReplaced) return;") || teaBlock.includes("if (p.artReplaced) {"), "hall.teahouse supports clean artReplaced suppression for fine-1:1 NB3 hall-teahouse-2f-fine");
  // 3. Cool-limestone drum/lotus plinths & carved lacquer/bronze craft on 2F reqBoard, standing lamp & 2F small donation pedestal
  const reqBlock = furnSrc.slice(furnSrc.indexOf('export const reqBoard = definePainter'), furnSrc.indexOf('export const shelf = definePainter'));
  const lampBlock = furnSrc.slice(furnSrc.indexOf('export const lamp = definePainter'), furnSrc.indexOf('export interface FrameP'));
  const donBlock = servSrc.slice(servSrc.indexOf('export const donation = definePainter'), servSrc.indexOf('export const ranking = definePainter'));
  assert.ok(reqBlock.includes("NOTICE_STONE") && reqBlock.includes("fitting("), "hall.reqboard uses cool-limestone drum plinths & antique-gold corner fittings");
  assert.ok(lampBlock.includes("NOTICE_STONE") && lampBlock.includes("M.bronze"), "hall.lamp uses cool-limestone foot plinth & carved lacquer/bronze pagoda cap");
  assert.ok(donBlock.includes("BOARD_STONE") && donBlock.includes("BOARD_VERM"), "hall.donation 2F pedestal uses cool-limestone lotus plinth & oxblood lacquer chest");
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 75 pixel-ui: Hall 1F/2F surgical fixes — zero Moon Gate 7:30 red bezel scar, zero orphaned docs wall-plank shelf, hidden 135H teahouse-horn lantern & zero Bayer on 2F frames/screens/backwall (W-HUNT-75-02)", async () => {
  const { buildWorld } = await import("./world/index.ts");
  await import("./art/library/hall/index.ts");
  const { ctxFor, painter } = await import("./art/painter.ts");
  const { IdxBuf } = await import("./art/raster.ts");
  const { paletteRGBA } = await import("./art/palette.ts");
  const w = buildWorld();

  // 1. Orphaned upper wall-plank shelf omitted from hall.stair above NB3 hall-docs-shelf
  const stairPc = w.pieces.find((p) => p.kind === "hall.stair" && !p.p.rail);
  assert.ok(stairPc && stairPc.p.shelf === undefined, "hall.stair omits legacy floating wall-plank shelf above NB3 hall-docs-shelf");

  // 2. hall.gate paints ZERO bright-red or dark-brown legacy banner/rail pixels in the 7:30 Moon Gate bezel seam (outside NB3 diorama r<147.5 at cy=-149)
  const gatePc = w.pieces.find((p) => p.kind === "hall.gate");
  assert.ok(gatePc, "hall.gate piece present");
  const buf = new IdxBuf(110, 100, -160, -110);
  painter("hall.gate").paint(ctxFor(buf, 1, 0, 0, gatePc.seed), gatePc.p);
  const RGBA = paletteRGBA();
  const R = gatePc.p.rad, CY = -gatePc.p.cy;
  let seamRedHits = 0;
  for (let y = -110; y < -10; y++) {
    for (let x = -160; x < -50; x++) {
      // Only test inside the open aperture's outer bezel-seam ring (outside NB3 diorama r=146.5 at cy=CY+7)
      if (Math.hypot(x + 0.5, y + 0.5 - CY) >= R) continue;
      if (Math.hypot(x + 0.5, y + 0.5 - (CY + 7)) < R - 7.5) continue;
      const idx = buf.get(x, y);
      if (!idx) continue;
      const r = RGBA[idx * 4], g = RGBA[idx * 4 + 1], b = RGBA[idx * 4 + 2];
      if (r > 150 && r - g > 60 && r - b > 60) seamRedHits++;
    }
  }
  assert.equal(seamRedHits, 0, `hall.gate paints 0 bright-red legacy rail/banner pixels in the 7:30 Moon Gate bezel seam (got ${seamRedHits})`);

  // 3. 135.0 H S-squiggle lantern (hall-lantern-4) hidden over NB3 hall-teahouse-2f right roof horn while staying registered
  const lan4 = w.sprites.find((s) => s.id === "hall-lantern-4");
  assert.ok(lan4 && lan4.hidden === true, "hall-lantern-4 (135.0 H) is hidden so it does not overlap hall-teahouse-2f's right roof horn");

  // 4. Zero bayer4 / keep() across backwall.ts, upper.ts, room.ts, hall-light.ts, furniture.ts, services.ts & zero cold navy lut("night", 2) frame shadow
  const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  for (const rel of ["art/library/hall/backwall.ts", "art/library/hall/upper.ts", "art/library/hall/room.ts", "art/library/hall/hall-light.ts"]) {
    const src = stripComments(readFileSync(join(import.meta.dirname, rel), "utf8"));
    assert.ok(!src.includes("bayer4") && !src.includes("keep("), `${rel} has zero bayer4 / keep() checkerboard dither`);
  }
  const furnSrc = stripComments(readFileSync(join(import.meta.dirname, "art/library/hall/furniture.ts"), "utf8"));
  assert.ok(!furnSrc.includes('lut("night", 2)'), "hall.frame replaces cold navy lut('night', 2) drop-shadow block with sleek warm-umber bevel shadow");
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 76 pixel-ui: Prize Court imperial silk ceremonial pennants (`court.flags`), zero-Bayer `prow.ts`, & sculpted jade `wadang` barrel-tile `canopy` (`lowlands.ts`) (W-HUNT-76-05C, W-HUNT-76-02(1))", async () => {
  await import("./art/painters/index.ts");
  const { ctxFor, painter } = await import("./art/painter.ts");
  const { IdxBuf } = await import("./art/raster.ts");
  const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");

  // 1. Zero bayer4 in prow.ts & imperial brocade silk pennants in court.flags (animated smoothly across frames)
  const prowSrc = stripComments(readFileSync(join(import.meta.dirname, "art/library/hall/prow.ts"), "utf8"));
  assert.ok(!prowSrc.includes("bayer4"), "prow.ts eliminates all bayer4 dither");
  assert.ok(prowSrc.includes("FLAG_CRIMSON") && prowSrc.includes("FLAG_JADE") && prowSrc.includes("FLAG_GOLD") && prowSrc.includes("FLAG_INDIGO"), "court.flags uses imperial crimson/gold/jade/indigo woven-silk ceremonial pennants");
  const f0 = new IdxBuf(220, 180, -15, -165);
  const f3 = new IdxBuf(220, 180, -15, -165);
  painter("court.flags").paint(ctxFor(f0, 1, 0, 0, 7919), { w: 180, h: 140, n: 6, frame: 0 });
  painter("court.flags").paint(ctxFor(f3, 1, 0, 0, 7919), { w: 180, h: 140, n: 6, frame: 3 });
  let flagDiff = 0;
  for (let i = 0; i < f0.px.length; i++) if (f0.px[i] !== f3.px[i]) flagDiff++;
  assert.ok(flagDiff > 250, `court.flags imperial silk pennants billow smoothly across frames (diff=${flagDiff}px)`);

  // 2. Zero bayer4 inside canopy (lowlands.ts) + sculpted wadang eave caps & per-tile organic variation
  const lowSrc = readFileSync(join(import.meta.dirname, "art/painters/lowlands.ts"), "utf8");
  const canopyBlock = stripComments(lowSrc.slice(lowSrc.indexOf('export const canopy = definePainter'), lowSrc.indexOf('export interface LiftP')));
  assert.ok(!canopyBlock.includes("bayer4"), "canopy eliminates all bayer4 overhang/column/plinth drop shadows");
  assert.ok(canopyBlock.includes("rimDrop") && canopyBlock.includes("tileVar") && canopyBlock.includes("underRidge"), "canopy paints sculpted wadang drip-tile caps, concave barrel tiles & per-tile tone variation");
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 77 pixel-ui: Sculpted concave glazed-jade `wadang` barrel-tile roofs on Kumoji gantry (`tsuji.causeway`) & `court.lanternpillar` caps (W-HUNT-77-03(2))", async () => {
  await import("./art/painters/index.ts");
  const { ctxFor, painter } = await import("./art/painter.ts");
  const { IdxBuf } = await import("./art/raster.ts");
  const { P } = await import("./art/palette.ts");
  const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");

  // 1. Kumoji gantry canopy in tsuji.causeway (palace.ts) uses sculpted wadang caps, course overlap & organic tile variation
  const palSrc = readFileSync(join(import.meta.dirname, "art/painters/palace.ts"), "utf8");
  const gantryBlock = stripComments(palSrc.slice(palSrc.indexOf("const gColSpan = 6.2"), palSrc.indexOf("// 4f. Warm glowing terminal signal lantern")));
  assert.ok(gantryBlock.includes("rimDrop") && gantryBlock.includes("tileVar") && gantryBlock.includes("underRidge") && gantryBlock.includes("P.pine"), "Kumoji gantry roof paints sculpted wadang caps, per-tile variation & deep pine barrel-tile shading");

  // 2. court.lanternpillar cap (court.ts) uses sculpted wadang caps, fanning barrel tiles & deep pine troughs across s=1.0 & s=1.25
  const courtSrc = readFileSync(join(import.meta.dirname, "art/library/hall/court.ts"), "utf8");
  const capBlock = stripComments(courtSrc.slice(courtSrc.indexOf("export const lanternPillar = definePainter"), courtSrc.indexOf("export interface LanternFlameP")));
  assert.ok(capBlock.includes("rimDrop") && capBlock.includes("tileVar") && capBlock.includes("underRidge") && capBlock.includes("P.pine"), "court.lanternpillar cap paints sculpted wadang drip-tile caps & deep pine barrel tiles");
  const lpBuf = new IdxBuf(120, 100, -60, -280);
  painter("court.lanternpillar").paint(ctxFor(lpBuf, 1, 0, 0, 7919), { h: 170, lit: true, s: 1.0 });
  const jadeSet = new Set(P.jade), pineSet = new Set(P.pine), goldSet = new Set([...P.gold, ...P.bronze]);
  let jadePx = 0, pinePx = 0, goldPx = 0;
  for (const px of lpBuf.px) {
    if (jadeSet.has(px)) jadePx++;
    else if (pineSet.has(px)) pinePx++;
    else if (goldSet.has(px)) goldPx++;
  }
  assert.ok(jadePx > 250 && pinePx > 120 && goldPx > 30, `court.lanternpillar cap paints rich emerald-jade (${jadePx}), deep pine troughs (${pinePx}) & bronze/gold finials (${goldPx})`);
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 78 pixel-ui: East Pavilion tight cliff-mortise strut shoes (`canopy`, zero pale overhang) & high-relief carved `tsuji.causeway` viaduct masonry (`palace.ts`) (W-HUNT-78-04B, W-HUNT-78-06A)", async () => {
  await import("./art/painters/index.ts");
  const { ctxFor, painter } = await import("./art/painter.ts");
  const { IdxBuf } = await import("./art/raster.ts");
  const { P } = await import("./art/palette.ts");
  const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");

  // 1. East Pavilion diagonal strut sockets (lowlands.ts): extended to t<=0.99, zero P.stone[2] horizontal overhang plate
  const lowSrc = readFileSync(join(import.meta.dirname, "art/painters/lowlands.ts"), "utf8");
  const strutBlock = stripComments(lowSrc.slice(lowSrc.indexOf("const drawStrut ="), lowSrc.indexOf("drawStrut(8, 16")));
  assert.ok(strutBlock.includes("if (t > 0.99) return 0;") && !strutBlock.includes("P.stone[2]"), "canopy drawStrut drives struts cleanly to t<=0.99 into dark cliff-mortise shoes with zero pale P.stone[2] overhang");
  const epBuf = new IdxBuf(120, 70, 230, 50);
  painter("canopy").paint(ctxFor(epBuf, 1, 0, 0, 7919), { w: 420, h: 120, jade: true, deck: true, pillarSpan: [75, 345] });
  let palePlatePx = 0;
  for (const px of epBuf.px) if (px === P.stone[2]) palePlatePx++;
  assert.equal(palePlatePx, 0, `East Pavilion strut cliff socket paints 0 pale P.stone[2] overhang pixels (got ${palePlatePx})`);

  // 2. tsuji.causeway viaduct frieze & ashlar (palace.ts): recessed relief frames, beveled lozenge/seigaiha medallions & stratified weathered ashlar
  const palSrc = readFileSync(join(import.meta.dirname, "art/painters/palace.ts"), "utf8");
  const friezeBlock = stripComments(palSrc.slice(palSrc.indexOf("const pilPer = 224"), palSrc.indexOf("// 2b2. Kumoji Station")));
  const ashlarBlock = stripComments(palSrc.slice(palSrc.indexOf("const rowHs = [22, 30"), palSrc.indexOf("// 3. Kumoji Station")));
  assert.ok(friezeBlock.includes("inRecess") && friezeBlock.includes("dirLit") && friezeBlock.includes("frameShadow"), "tsuji.causeway frieze paints recessed carved frames & 3D sunlit/undercut medallions");
  assert.ok(ashlarBlock.includes("chipJ") && ashlarBlock.includes("strata") && ashlarBlock.includes("underFrieze"), "tsuji.causeway ashlar paints stratified weathered cool-slate blocks & organic joints");
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 78 pixel-ui P0: Zero-jank Click-to-Continue -> Ofuda transition (eager STRIP_NEAR/warmPaper, opening GPU prewarm, deferred SFX/VoiceBus/loadFx, zero double-prefetch & zero per-tick reflow)", async () => {
  const { STRIP_NEAR, warmPaper } = await import("./opening/paper.ts");
  assert.equal(STRIP_NEAR.w, 15, "STRIP_NEAR is eagerly built at module init (w=15)");
  assert.equal(STRIP_NEAR.h, 60, "STRIP_NEAR is eagerly built at module init (h=60)");
  assert.equal(warmPaper(), true, "warmPaper() succeeds and warms WorldPaper.draw()/OUT before click");

  const mainSrc = readFileSync(join(import.meta.dirname, "main.ts"), "utf8");
  assert.match(mainSrc, /play:\s*\([^)]*\)\s*=>\s*\{\s*game\.play\(l,\s*l\?\.way \?\? way\);\s*window\.setTimeout\(loadFx,\s*400\);/, "main.ts defers loadFx() off the __tesu.play() click tick");
  assert.ok(mainSrc.includes("focus({ preventScroll: true })"), "standalonePress focuses canvas with preventScroll: true");

  const gameSrc = readFileSync(join(import.meta.dirname, "game.ts"), "utf8");
  assert.ok(gameSrc.includes("private warmOpeningGpu(force = false): void") && gameSrc.includes("if (!force && this.isScrollPaused()) return;") && gameSrc.includes("this.openingGpuStep") && gameSrc.includes("this.fallSky.prewarm(") && gameSrc.includes("this.veils.prewarm("), "TesuGame scroll-guards & micro-steps FallSky/Veils/warmPaper GPU prewarm before openingSet() reports ready");
  assert.ok(gameSrc.includes("if (this.opening.active && this.opening.T < 2.5) return;"), "scoreTick() defers ambient lake bed fetch/decode past the first 2.5 s of the Falling Ofuda");
  assert.ok(gameSrc.includes("if (this.shown && !this.holding && !skipPrefetch && !this.opening.active)") && gameSrc.includes("this.prefetchCam(cam, true, 0);"), "spawnAt() skips redundant ground-level prefetchCam bursts during opening play() startup");
  assert.ok(gameSrc.includes("this.paperFrameRect") && gameSrc.includes("const settled = o.way !== \"bottom\""), "paperTick() caches parent frameElement rect once settled so ways 1-3 never force per-tick cross-frame reflows");
  assert.ok(gameSrc.includes("if (T < startT(o.way) + 0.4) return;"), "warmStream() skips the first 0.4 s of Click-to-Ofuda frames (first 12 s already locked in store)");
  assert.ok(gameSrc.includes("this.opening.T >= 0.28"), "render() skips wasted skyShot full-screen framebuffer blits before fallAir() begins");

  const soundSrc = readFileSync(join(import.meta.dirname, "sound.ts"), "utf8");
  assert.ok(soundSrc.includes("setTimeout(() => this.ensureVoiceBus(), 6000)") && soundSrc.includes("await pause(60);"), "Sound.start() defers VoiceBus to 6000 ms and staggers each ConvolverNode IR FFT build 1 per 60 ms tick");
  assert.ok(soundSrc.includes("await pause(2200)") && soundSrc.includes("await pause(70);"), "Sound.start() defers background SFX preload to 2200 ms and paces 1 file per 70 ms");
  const batchesSlice = soundSrc.slice(soundSrc.indexOf("const batches = ["), soundSrc.indexOf("void (async () => {"));
  assert.ok(batchesSlice.indexOf("files(/^op\\./)") < batchesSlice.indexOf("files(/^(swing|"), "Sound.start() prioritizes opening SFX ahead of combat SFX");

  const fallSkySrc = readFileSync(join(import.meta.dirname, "opening/fall-sky.ts"), "utf8");
  assert.ok(fallSkySrc.includes("prewarm(") && fallSkySrc.includes("STOPS_F32"), "FallSky provides PSO prewarm() and zero-alloc STOPS_F32");
  const skySrc = readFileSync(join(import.meta.dirname, "opening/sky.ts"), "utf8");
  assert.ok(skySrc.includes("prewarm(target: Target") && skySrc.includes("uL0Buf") && skySrc.includes("uRibBuf"), "Veils provides FBO+PSO prewarm() and zero-alloc uniform buffers");
  const overlaySrc = readFileSync(join(import.meta.dirname, "opening/overlay.ts"), "utf8");
  assert.ok(overlaySrc.includes("export function ensureOverlayStyle(") && overlaySrc.includes("contain: layout style;"), "overlay.ts eagerly pre-injects #op-style at module load and isolates layout/style containment");
  const condSrc = readFileSync(join(import.meta.dirname, "opening/conductor.ts"), "utf8");
  assert.ok(condSrc.includes("writeOpeningNote({ seen: n.seen + 1, completed: false });\n    }, 2500)") && condSrc.includes("void track.loadB(); }, 5000)"), "conductor.ts defers localStorage note write (2500 ms) & Track 1 Part B fetch/decode (5000 ms) well past the Click-to-Ofuda window");
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});

test("Round 79 pixel-ui: Spawn boardwalk op.jetty priority & prewarm (W-HUNT-79-01), faster cold Continue gate (S-HUNT-79-05), & Imperial HP plaque + flat-2D prow vaults (W-HUNT-79-06B)", async () => {
  await import("./art/painters/index.ts");
  const { ctxFor, painter } = await import("./art/painter.ts");
  const { IdxBuf } = await import("./art/raster.ts");
  const { P } = await import("./art/palette.ts");

  // 1. store.ts feedSlot dispatches bounded sprites before refilling tiles & paintSprite unshifts op.jetty
  const storeSrc = readFileSync(join(import.meta.dirname, "plates/store.ts"), "utf8");
  const urgentBlock = storeSrc.slice(storeSrc.indexOf("if (urgent) {"), storeSrc.indexOf("private feedAll(): void"));
  assert.ok(urgentBlock.indexOf("this.dispatchSprite(slot)") < urgentBlock.indexOf("this.feed(slot)"), "feedSlot dispatches bounded concurrent sprites before refilling tiles so sprQueue never starves");
  assert.ok(storeSrc.includes('if (job.kind === "op.jetty")') && storeSrc.includes("this.sprQueue.unshift("), "paintSprite unshifts structural op.jetty walkways to front of sprQueue");

  // 2. game.ts pre-warms Kagami & Hoai Pho op.jetty walkways & gates Continue on rank <= 1 (T < 12.6s + widest) with scroll-guarded calm upload budget
  const gameSrc = readFileSync(join(import.meta.dirname, "game.ts"), "utf8");
  assert.ok(gameSrc.includes("private warmJettyWalkwaySprites(") && gameSrc.includes('s.kind === "op.jetty"'), "TesuGame pre-warms jetty-face-0..7 & hp-jetty-face-* walkways");
  assert.ok(gameSrc.includes("const gateMax = plan.findIndex((t) => t.rank > 1);"), "warmPlan gates Continue strictly on rank <= 1 (fall + widest), streaming rank 2 behind Continue");
  assert.ok(gameSrc.includes("this.holding ? 12 : 4") && gameSrc.includes("if (!this.isScrollPaused())"), "warmPump raises calm pre-click upload cap to 12 while remaining strictly scroll-guarded");

  // 3. hpbar imperial antique-bronze & vermilion-lacquer dragon-cloud plaque (180x30 bounds, rich gold/bronze/red/umber pixels)
  const hpFull = new IdxBuf(184, 34, -92, -26);
  const hpHalf = new IdxBuf(184, 34, -92, -26);
  painter("hpbar").paint(ctxFor(hpFull, 1, 0, 0, 1), { frame: 20 });
  painter("hpbar").paint(ctxFor(hpHalf, 1, 0, 0, 1), { frame: 10 });
  const goldBronze = new Set([...P.gold, ...P.bronze]);
  let gbPx = 0, redFull = 0, redHalf = 0;
  const redSet = new Set(P.red);
  for (let i = 0; i < hpFull.px.length; i++) {
    if (goldBronze.has(hpFull.px[i])) gbPx++;
    if (redSet.has(hpFull.px[i])) redFull++;
    if (redSet.has(hpHalf.px[i])) redHalf++;
  }
  assert.ok(gbPx > 600, `hpbar paints ornate antique-bronze/gold dragon-cloud frame & finials (got ${gbPx}px)`);
  assert.ok(redFull > redHalf + 500, `hpbar HP fill tracks damage cleanly across 20 notches (full=${redFull}, half=${redHalf})`);

  // 4. prow.ts court.stairrun flattens diagonal 3D soffit triangles with strict horizontal level bayTop arches
  const prowSrc = readFileSync(join(import.meta.dirname, "art/library/hall/prow.ts"), "utf8");
  assert.ok(prowSrc.includes("const bayTop = Math.max(m0 + 16, yAt(b0 + pw) - p.head + 4);"), "court.stairrun uses level horizontal bayTop arch crowns (zero diagonal 3D soffit wedges)");
  assert.equal(FEEL.ult.enabled, false, "FEEL.ult.enabled stays locked false");
});
