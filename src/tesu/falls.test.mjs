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
