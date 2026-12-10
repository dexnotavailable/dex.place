// (Dex 12-09: "some are hard and not animated") Waterfalls painted into a plate run as a flow layer: the plate leaves
// the water out across a cut, and a flowOnly sprite of the same painter, drawn under the plate, paints the same water
// there with foam dashes running down it, so whatever stands in front of the fall on that plate stays in front.
import test from "node:test";
import assert from "node:assert/strict";
import { buildWorld } from "./world/index.ts";
import "./art/painters/index.ts";
import { ctxFor, painter } from "./art/painter.ts";
import { IdxBuf } from "./art/raster.ts";
import { FALL_FRAMES, pillarFallSpan } from "./art/painters/shanshui.ts";
import { EP_FALL_SPAN } from "./world/sections/tsuji.ts";

const world = buildWorld();
const flow = world.sprites.find((s) => s.id === "east-pav-fall-flow");
const pc = world.pieces.find((q) => q.kind === "pillar" && q.p.noCrownPines);

test("East Pavilion fall: its flow layer sits under the play plate, on the pillar's own seed, over the plate's cut", () => {
  assert.ok(flow && pc, "flow layer and pillar placed");
  assert.equal(flow.plane, "play");
  assert.equal(flow.under, true, "under the plate: the galleries and stairs in front of the fall stay in front");
  assert.equal(flow.seed, pc.seed, "the pillar's seed: the same waterfall");
  assert.equal(flow.frames, FALL_FRAMES);
  assert.deepEqual(flow.p.fallCut, pc.p.fallCut);
  assert.ok(flow.x === pc.x && flow.y === pc.y, "anchored where the pillar is");
});

test("East Pavilion fall: EP_FALL_SPAN holds all the water across the cut", () => {
  const { fallCut, ...still } = pc.p;
  const span = pillarFallSpan(still, pc.seed, fallCut[0], fallCut[1]);
  assert.ok(span, "the pillar has a waterfall");
  assert.ok(span[0] >= EP_FALL_SPAN[0] && span[1] <= EP_FALL_SPAN[1], `water spans ${span}, inside ${EP_FALL_SPAN}`);
});

test("East Pavilion fall: the flow layer covers every pixel the plate leaves out, and only its foam dashes differ from the still fall", () => {
  const pt = painter("pillar");
  const [ly0] = pc.p.fallCut;
  const [fx0, fx1] = EP_FALL_SPAN;
  // a band of the cut (the whole cut paints in seconds; a band through the galleries is enough to catch drift)
  const oy = ly0 + 900, ht = 500, ox = fx0, wd = fx1 - fx0;
  const paint = (p) => { const b = new IdxBuf(wd, ht, ox, oy, 1); pt.paint(ctxFor(b, 1, 0, 0, pc.seed), p); return b.px; };
  const { fallCut, ...still } = pc.p;
  const full = paint(still), cut = paint(pc.p);
  for (const f of [0, 5]) {
    const fl = paint({ ...flow.p, frame: f });
    let holes = 0, uncovered = 0, dashed = 0;
    for (let i = 0; i < full.length; i++) {
      if (cut[i] === full[i]) continue;
      assert.equal(cut[i], 0, "the cut only leaves water out");
      holes++;
      if (!fl[i]) uncovered++;
      else if (fl[i] !== full[i]) dashed++;
    }
    assert.ok(holes > 10000, `the cut leaves the water out (${holes} px)`);
    assert.equal(uncovered, 0, "no hole in the fall");
    assert.ok(dashed > holes * 0.03 && dashed < holes * 0.2, `foam dashes on ${((dashed / holes) * 100).toFixed(1)}% of the water`);
  }
});

test("Kumoji's mid crown pillars: each waterfall runs, its flow layer covering every pixel the plate leaves out (critic r8 #4)", () => {
  const pt = painter("pillar");
  const flows = world.sprites.filter((s) => s.id.startsWith("kumoji-pillar-fall-"));
  assert.ok(flows.length >= 4, `the mid pillars with waterfalls have flow layers (${flows.length})`);
  for (const fs of flows) {
    const pp = world.pieces.find((q) => q.kind === "pillar" && q.plane === "mid" && q.seed === fs.seed);
    assert.ok(pp && fs.plane === "mid" && fs.under && fs.frames === FALL_FRAMES, `${fs.id}: under its own pillar's mid plate`);
    assert.ok(fs.x === pp.x && fs.y === pp.y, `${fs.id}: anchored on the pillar`);
    const ox = Math.floor(-pp.p.w / 2), wd = Math.ceil(pp.p.w), oy = 0, ht = pp.p.fallCut[1];
    const paint = (p) => { const b = new IdxBuf(wd, ht, ox, oy, 1); pt.paint(ctxFor(b, 1, 0, 0, pp.seed), p); return b.px; };
    const { fallCut, ...still } = pp.p;
    const full = paint(still), cut = paint(pp.p), f0 = paint({ ...fs.p, frame: 0 }), f4 = paint({ ...fs.p, frame: 4 });
    let holes = 0, uncovered = 0, moved = 0;
    for (let i = 0; i < full.length; i++) {
      if (cut[i] === full[i]) continue;
      assert.equal(cut[i], 0, `${fs.id}: the cut only leaves water out`);
      holes++;
      if (!f0[i]) uncovered++;
      if (f0[i] !== f4[i]) moved++;
    }
    assert.ok(holes > 200, `${fs.id}: the cut leaves the water out (${holes} px)`);
    assert.equal(uncovered, 0, `${fs.id}: no hole in the fall`);
    assert.ok(moved > holes * 0.04, `${fs.id}: half a loop apart ${((moved / holes) * 100).toFixed(1)}% of the water differs`);
  }
});

test("Kagami massif veils: their flow layers cover every pixel the mid plate leaves out, at the plate's levels", async () => {
  const { MASSIF_VEIL_BOX } = await import("./world/sections/kagami-backdrop.ts");
  const { VEIL_FRAMES } = await import("./art/library/opening/karst.ts");
  const pt = painter("op.karst");
  for (const planeX of Object.keys(MASSIF_VEIL_BOX)) {
    const sp = world.sprites.find((s) => s.id === `kagami-massif-veil-${planeX}`);
    assert.ok(sp, `flow layer for the massif at mid x ${planeX}`);
    const pc = world.pieces.find((q) => q.kind === "op.karst" && q.plane === "mid" && q.seed === sp.seed);
    assert.ok(pc && pc.p.fallCut === true, "its massif leaves the veils out");
    assert.ok(sp.under === true && sp.reflect === true && sp.frames === VEIL_FRAMES && sp.x === pc.x && sp.y === pc.y, "under the plate, mirrored with it, where it stands");
    const { fallCut, ...still } = pc.p;
    for (const level of [1, 2]) {
      const [x0, y0, x1, y1] = pt.bounds(still);
      const ox = Math.floor(x0 * level), oy = Math.floor(y0 * level), wd = Math.ceil(x1 * level) - ox, ht = Math.ceil(y1 * level) - oy;
      const paint = (p) => { const b = new IdxBuf(wd, ht, ox, oy, level); pt.paint(ctxFor(b, level, 0, 0, pc.seed), p); return b.px; };
      const full = paint(still), cut = paint(pc.p);
      for (const f of [0, 5]) {
        const fl = paint({ ...sp.p, frame: f });
        let holes = 0, uncovered = 0, dashed = 0, loose = 0;
        for (let i = 0; i < full.length; i++) {
          if (cut[i] === full[i]) { if (fl[i] && !full[i]) loose++; continue; }
          assert.equal(cut[i], 0, "the cut only clears the veils");
          holes++;
          if (!fl[i]) uncovered++;
          else if (fl[i] !== full[i]) dashed++;
        }
        assert.ok(holes > 200, `the veils at mid x ${planeX} are left out (${holes} px)`);
        assert.equal(uncovered, 0, `no hole in the veils (level ${level})`);
        assert.equal(loose, 0, "the flow layer paints nothing the plate does not cover or leave out for it");
        assert.ok(dashed > holes * 0.03, `foam dashes on ${((dashed / holes) * 100).toFixed(1)}% of the veils`);
      }
    }
  }
});

test("Shiraito wall falls: each flow band has a band over its falls' tops, up to the lip, joined without a line", () => {
  const pt = painter("cliffwall");
  for (const id of ["shiraito-back-falls-w", "shiraito-back-falls-c", "shiraito-back-falls-e"]) {
    const lo = world.sprites.find((s) => s.id === id), hi = world.sprites.find((s) => s.id === `${id}-top`);
    assert.ok(lo && hi, `${id} and its top band`);
    assert.ok(lo.p.joinTop && hi.p.joinBottom && hi.p.y1 === lo.p.y0 && hi.p.x0 === lo.p.x0 && hi.p.x1 === lo.p.x1, "the top band meets it edge to edge");
    assert.ok(hi.frames === lo.frames && hi.fps === lo.fps && hi.plane === lo.plane && hi.x === lo.x && hi.y === lo.y, "in step with it");
    const lipMin = Math.min(...[lo.p.x0, (lo.p.x0 + lo.p.x1) / 2, lo.p.x1].map((x) => {
      const l = lo.p.lip; for (let i = 2; i < l.length; i += 2) if (l[i] >= x) return l[i - 1] + ((x - l[i - 2]) / (l[i] - l[i - 2])) * (l[i + 1] - l[i - 1]); return l[l.length - 1];
    }));
    assert.ok(hi.p.y0 <= lipMin, `the top band reaches the lip (${hi.p.y0} <= ${lipMin.toFixed(0)})`);
    // across the join the two paint what one band over both would
    const J = lo.p.y0, ox = lo.p.x0, wd = lo.p.x1 - lo.p.x0, oy = J - 48, ht = 96;
    const paint = (p) => { const b = new IdxBuf(wd, ht, ox, oy, 1); pt.paint(ctxFor(b, 1, 0, 0, lo.seed), p); return b.px; };
    for (const f of [0, 2]) {
      const a = paint({ ...hi.p, frame: f }), b = paint({ ...lo.p, frame: f });
      const { joinTop, ...rest } = lo.p;
      const one = paint({ ...rest, y0: hi.p.y0, frame: f });
      let water = 0;
      for (let i = 0; i < one.length; i++) {
        assert.equal(b[i] || a[i], one[i], `pixel ${i % wd},${oy + Math.floor(i / wd)} of ${id} frame ${f}`);
        if (one[i]) water++;
      }
      assert.ok(water > 200, `falls cross the join (${water} px)`);
    }
  }
});

test("Shiraito wall falls: the loop's four frames are four, not a two-frame flip (critic r7 #10)", () => {
  const pt = painter("cliffwall");
  for (const id of ["shiraito-back-falls-w", "shiraito-back-falls-c", "shiraito-back-falls-e"]) {
    const sp = world.sprites.find((s) => s.id === id);
    const ox = Math.round(sp.p.x0), wd = Math.round(sp.p.x1 - sp.p.x0), oy = Math.round(sp.p.y0) + 40, ht = 200;
    const paint = (f) => { const b = new IdxBuf(wd, ht, ox, oy, 1); pt.paint(ctxFor(b, 1, 0, 0, sp.seed), { ...sp.p, frame: f }); return b.px; };
    const [f0, f1, f2, f3] = [0, 1, 2, 3].map(paint);
    for (const [a, b, what] of [[f0, f2, "0 and 2"], [f1, f3, "1 and 3"]]) {
      let n = 0, m = 0;
      for (let i = 0; i < a.length; i++) if (a[i] || b[i]) { n++; if (a[i] !== b[i]) m++; }
      assert.ok(n > 500 && m > n * 0.25, `${id}: frames ${what} differ on ${((m / n) * 100).toFixed(1)}% of the water`);
    }
  }
});

test("the Shiraito cascade's flow layers: four frames, not a two-frame flip (critic r8 #3)", () => {
  const pt = painter("op.spring");
  for (const id of ["shiraito-cascade-lip-flow", "shiraito-cascade-foot-flow"]) {
    const sp = world.sprites.find((s) => s.id === id);
    const wd = 2 * sp.p.w + 40, ox = Math.round(sp.x - wd / 2), oy = Math.round(sp.y + 200), ht = 300;
    const paint = (f) => { const b = new IdxBuf(wd, ht, ox, oy, 1); pt.paint(ctxFor(b, 1, sp.x, sp.y, sp.seed), { ...sp.p, frame: f }); return b.px; };
    const [f0, f1, f2, f3] = [0, 1, 2, 3].map(paint);
    for (const [a, b, what] of [[f0, f2, "0 and 2"], [f1, f3, "1 and 3"]]) {
      let n = 0, m = 0;
      for (let i = 0; i < a.length; i++) if (a[i] || b[i]) { n++; if (a[i] !== b[i]) m++; }
      assert.ok(n > 500 && m > n * 0.25, `${id}: frames ${what} differ on ${((m / n) * 100).toFixed(1)}% of the foam`);
    }
  }
});

test("crown pillar falls spring from a cleft in the moss, not from under it (critic r7 #17)", async () => {
  const { P } = await import("./art/palette.ts");
  const pt = painter("pillar");
  const green = new Set([...P.moss, ...P.pine]);
  const water = new Set([...P.cloud, ...P.jade]);
  let falls = 0, cols = 0, clear = 0;
  for (const q of world.pieces.filter((r) => r.kind === "pillar" && r.p.crown && !r.p.crownPinesOnly)) {
    const { fallCut, ...still } = q.p;
    const span = pillarFallSpan({ ...still }, q.seed, 30, 31);
    if (!span) continue;
    falls++;
    const [x0, x1] = span, top = -80;
    const b = new IdxBuf(x1 - x0, 31 - top, x0, top, 1);
    pt.paint(ctxFor(b, 1, 0, 0, q.seed), { ...still, noCrownPines: true });
    const W = x1 - x0, H = 31 - top;
    for (let x = 0; x < W; x++) {
      if (!water.has(b.px[(H - 1) * W + x])) continue; // a column of the water 30 px down
      cols++;
      let y = H - 1;
      while (y > 0 && water.has(b.px[y * W + x])) y--; // up the water to its top
      let mossy = false;
      for (let k = 0; k < 6 && y - k >= 0 && b.px[(y - k) * W + x]; k++) if (green.has(b.px[(y - k) * W + x])) mossy = true;
      if (!mossy) clear++;
    }
  }
  assert.ok(falls >= 6, `crown pillars with falls (${falls})`);
  assert.ok(clear > cols * 0.85, `the water's top meets rock, not moss, in ${clear} of ${cols} columns`);
});
