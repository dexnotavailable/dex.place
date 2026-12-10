// (critic r7 #18: "the three short cliff spouts still look like glass rods: rounded caps in the middle of the dirt
// band ... no notch") Shiraito's wall veils east of Gate Road's parapet leave the lip through a notch in its grass cap,
// at full width from the notch's floor.
import test from "node:test";
import assert from "node:assert/strict";
import { buildWorld } from "./world/index.ts";
import "./art/painters/index.ts";
import { ctxFor, painter } from "./art/painter.ts";
import { IdxBuf } from "./art/raster.ts";
import { P } from "./art/palette.ts";
import { threadsOf } from "./art/library/opening/wall.ts";

const world = buildWorld();
const wall = world.pieces.find((q) => q.kind === "op.wall");

test("Shiraito wall: each veil east of the parapet spills through a notch, water from its floor up to the sky", () => {
  const leads = threadsOf(wall.p, wall.seed).filter((t) => t.lead && (t.vx ?? t.x) >= 1420 && (t.vx ?? t.x) < wall.p.w - 40);
  assert.ok(leads.length >= 3, `veils east of the parapet (${leads.length})`);
  const water = new Set([...P.cloud.slice(0, 3), ...P.jade]);
  const grass = new Set([...P.moss, ...P.pine]);
  for (const t of leads.slice(0, 6)) {
    const vx = Math.round(t.vx ?? t.x);
    const buf = new IdxBuf(1, 140, vx, -70, 1);
    painter("op.wall").paint(ctxFor(buf, 1, 0, 0, wall.seed), wall.p);
    let top = -1, rock = -1;
    for (let y = 0; y < buf.h; y++) { const v = buf.px[y]; if (v && rock < 0) rock = y; if (water.has(v)) { top = y; break; } }
    assert.ok(top >= 0, `veil at ${vx}: water in its column`);
    let g = 0;
    for (let y = rock; y < top; y++) if (grass.has(buf.px[y])) g++;
    assert.ok(top - rock <= 3, `veil at ${vx}: the water starts at the top of its column (${top - rock} px of rock above it, ${g} of grass), through the notch`);
  }
});
