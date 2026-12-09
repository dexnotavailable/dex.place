// (critic r7 #8) The Western Pass sea: the fog bank's foot is broken over the water instead of ruled along the
// horizon, and the painted open water beside the player carries blinking glints.
import test from "node:test";
import assert from "node:assert/strict";
import { buildWorld } from "./world/index.ts";
import "./art/painters/index.ts";
import { ctxFor, painter } from "./art/painter.ts";
import { IdxBuf } from "./art/raster.ts";
import { P } from "./art/palette.ts";
import { GLINT_FRAMES } from "./art/library/opening/sea.ts";

const world = buildWorld();
const glint = world.sprites.find((s) => s.id === "wpass-sea-glints");
const sea = world.pieces.find((q) => q.kind === "op.sea" && glint && q.seed === glint.seed && q.plane === "mid");
const pt = painter("op.sea");
const X0 = 200, W = 1200;
const paint = (p, y0, h) => { const b = new IdxBuf(W, h, X0, y0, 1); pt.paint(ctxFor(b, 1, 0, 0, sea.seed), p); return b.px; };

test("Western Pass sea: the glint layer rides on the sea plate, blinks, and lights only its open water", () => {
  assert.ok(glint && sea, "glint sprite and its sea");
  assert.ok(glint.plane === "mid" && glint.x === sea.x && glint.y === sea.y && glint.frames === GLINT_FRAMES && !glint.under, "over the plate, where it stands");
  const plate = paint(sea.p, 20, 200);
  const frames = [0, 3].map((f) => paint({ ...sea.p, glint: true, frame: f }, 20, 200));
  let lit = 0, off = 0, diff = 0;
  for (let i = 0; i < plate.length; i++) {
    for (const g of frames) if (g[i]) { lit++; if (plate[i] !== P.fallsky[3]) off++; }
    if (frames[0][i] !== frames[1][i]) diff++;
  }
  assert.ok(lit > 400, `glints painted (${lit} px)`);
  assert.equal(off, 0, "glints only on the open water's own tone");
  assert.ok(diff > 300, `the frames differ (${diff} px)`);
});

test("Western Pass sea: under the bank's line its foot is broken (mist tongues and open water, not one ruled edge)", () => {
  const top = paint(sea.p, 0, 12);
  const mist = new Set([P.cloud[2], P.cloud[3]]);
  // column by column: how far down the mist reaches under the line
  const reach = [];
  for (let x = 0; x < W; x++) {
    let r = 0;
    while (r < 12 && mist.has(top[r * W + x])) r++;
    reach.push(r);
  }
  const deep = reach.filter((r) => r >= 6).length / W, shallow = reach.filter((r) => r <= 2).length / W;
  assert.ok(deep > 0.08 && shallow > 0.2, `tongues reach 6+ px on ${(deep * 100).toFixed(0)}% of the line, open water within 2 px on ${(shallow * 100).toFixed(0)}%`);
});
