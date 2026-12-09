// (critic r6 #11: "the waterfall mist is a regular 1 px checkerboard clipped into rectangles") The falls-foot mists and
// the cascade sprays paint in flat steps, solid clusters with one cell of dither only where two steps meet: few of
// their pixels stand alone and few holes stand alone in them (a checker or a lace is nothing but both: 27-99% before).
import test from "node:test";
import assert from "node:assert/strict";
import { buildWorld } from "./world/index.ts";
import "./art/painters/index.ts";
import { ctxFor, painter } from "./art/painter.ts";
import { IdxBuf } from "./art/raster.ts";

const world = buildWorld();
const IDS = ["kagami-lift-falls-mist", "kagami-cove-falls-mist", "kagami-massif-falls-mist", "kagami-massif-shelf-mist-main", "gate-span1-cove-mist", "kagami-lift-falls-spray"];

test("falls mists and cascade sprays: solid clusters, not a screen door", () => {
  for (const id of IDS) {
    const sp = world.sprites.find((s) => s.id === id);
    assert.ok(sp, `${id} placed`);
    const pt = painter(sp.kind);
    for (const frame of [0, 3]) {
      const p = { ...sp.p, frame };
      const [x0, y0, x1, y1] = pt.bounds(p);
      const ox = Math.floor(x0), oy = Math.floor(y0), wd = Math.ceil(x1) - ox, ht = Math.ceil(y1) - oy;
      const b = new IdxBuf(wd, ht, ox, oy, 1);
      pt.paint(ctxFor(b, 1, 0, 0, sp.seed), p);
      const on = (x, y) => x >= 0 && y >= 0 && x < wd && y < ht && b.px[y * wd + x] !== 0;
      let n = 0, lone = 0;
      for (let y = 0; y < ht; y++) for (let x = 0; x < wd; x++) {
        const k = +on(x - 1, y) + +on(x + 1, y) + +on(x, y - 1) + +on(x, y + 1);
        if (on(x, y)) { n++; if (k === 0) lone++; } else if (k === 4) lone++;
      }
      assert.ok(n > 150, `${id} frame ${frame} paints its mist (${n} px)`);
      assert.ok(lone / n < 0.12, `${id} frame ${frame}: lone pixels and pinholes ${((lone / n) * 100).toFixed(1)}% of its pixels`);
    }
  }
});
