// (critic r6 #6: "a ruler-straight vertical edge" cut Gate Road's arch rings) The two pillars the spans spring from
// keep their rock off the rings: each ring shows whole down to its springing, the rock flaring out under its foot.
import test from "node:test";
import assert from "node:assert/strict";
import { buildWorld } from "./world/index.ts";
import "./art/painters/index.ts";
import { ctxFor, painter } from "./art/painter.ts";
import { IdxBuf } from "./art/raster.ts";
import { ARCH_DEFS } from "./world/sections/gate-road.ts";

const world = buildWorld();
const arches = ARCH_DEFS.map((a) => world.pieces.find((q) => q.kind === "op.arch" && q.seed === a.seed));
const pillars = world.pieces.filter((q) => q.kind === "op.rock" && q.plane === "play" && q.z === -1 && q.p.cap === "bare" && q.p.rough === 20);

function paint(pc, ox, oy, wd, ht) {
  const b = new IdxBuf(wd, ht, ox - pc.x, oy - pc.y, 1);
  painter(pc.kind).paint(ctxFor(b, 1, 0, 0, pc.seed), pc.p);
  return b.px;
}

test("Gate Road: the pillars leave the arch rings whole, down to their springing", () => {
  assert.equal(pillars.length, 3, "three pillars");
  assert.ok(arches.every(Boolean), "the three spans placed");
  // pillar 1 stands between spans 1 and 2, pillar 2 between spans 2 and 3
  for (const [i, side] of [[0, 1], [1, -1], [1, 1], [2, -1]]) {
    const a = ARCH_DEFS[i];
    const cx = (a.x0 + a.x1) / 2, rx = (a.x1 - a.x0) / 2, ry = a.springY - a.crownY, avgR = (rx + ry) / 2;
    const end = side === 1 ? a.x1 : a.x0;
    const ox = Math.round(end - (side === 1 ? 200 : a.ring + 40)), oy = Math.round(a.springY - 320), wd = a.ring + 240, ht = 320;
    const arch = paint(arches[i], ox, oy, wd, ht);
    const rock = pillars.map((pc) => paint(pc, ox, oy, wd, ht));
    let ring = 0, covered = 0;
    for (let y = 0; y < ht; y++) for (let x = 0; x < wd; x++) {
      const k = y * wd + x;
      const r = (Math.hypot((ox + x + 0.5 - cx) / rx, (oy + y + 0.5 - a.springY) / ry) - 1) * avgR;
      if (!arch[k] || r < 2 || r > a.ring - 4) continue;
      ring++;
      if (rock.some((px) => px[k])) covered++;
    }
    assert.ok(ring > 4000, `span ${i + 1}'s ring end in view (${ring} px)`);
    assert.ok(covered <= ring * 0.01, `span ${i + 1}'s ring ${side === 1 ? "east" : "west"} end: ${covered} of ${ring} px under pillar rock`);
  }
});

test("Gate Road: the roadbed's crags over the pillars leave every ring whole, crown to springing (critic r7 #2)", () => {
  const bands = world.pieces.filter((q) => q.kind === "op.rock" && q.plane === "play" && q.z === 0 && q.p.cap === "path" && q.p.capH === 9);
  assert.ok(bands.length >= 2, "the roadbed bands");
  for (let i = 0; i < ARCH_DEFS.length; i++) {
    const a = ARCH_DEFS[i];
    const cx = (a.x0 + a.x1) / 2, rx = (a.x1 - a.x0) / 2, ry = a.springY - a.crownY, avgR = (rx + ry) / 2;
    const ox = Math.round(a.x0 - a.ring - 40), oy = Math.round(a.crownY - a.ring - 40), wd = Math.round(a.x1 - a.x0 + 2 * a.ring + 80), ht = Math.round(a.springY - oy);
    const arch = paint(arches[i], ox, oy, wd, ht);
    const rock = bands.map((pc) => paint(pc, ox, oy, wd, ht));
    for (const side of [-1, 1]) {
      let ring = 0, covered = 0;
      for (let y = 0; y < ht; y++) for (let x = 0; x < wd; x++) {
        if (Math.sign(ox + x + 0.5 - cx) !== side) continue;
        const k = y * wd + x;
        const r = (Math.hypot((ox + x + 0.5 - cx) / rx, (oy + y + 0.5 - a.springY) / ry) - 1) * avgR;
        if (!arch[k] || r < 2 || r > a.ring - 4) continue;
        ring++;
        if (rock.some((px) => px[k])) covered++;
      }
      assert.ok(ring > 4000, `span ${i + 1}'s ${side === 1 ? "east" : "west"} leg in view (${ring} px)`);
      assert.ok(covered <= ring * 0.01, `span ${i + 1}'s ${side === 1 ? "east" : "west"} leg: ${covered} of ${ring} px under the roadbed's rock`);
    }
  }
});
