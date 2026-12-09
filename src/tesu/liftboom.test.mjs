// (critic r7 #17: "the double cable that never reaches an anchor") the waterwheel lift's cable bends down the massif's
// east face hang on timber booms bolted to the rock, not in the air.
import test from "node:test";
import assert from "node:assert/strict";
import { buildWorld } from "./world/index.ts";
import "./art/painters/index.ts";
import { ctxFor, painter } from "./art/painter.ts";
import { IdxBuf } from "./art/raster.ts";
import { P } from "./art/palette.ts";

const world = buildWorld();
const cable = world.pieces.find((q) => q.kind === "liftcable");

test("lift cable: every boomed bend's root sits inside the massif's rock and the boom is painted from root to sheaves", () => {
  const { pts, booms } = cable.p;
  assert.ok(Array.isArray(booms) && booms.length === pts.length / 2 - 2, "one boom entry per bend");
  const mass = world.pieces.find((q) => q.kind === "mass" && q.plane === "play" && q.z === -2 && q.p.bottom.length > 20);
  assert.ok(mass, "the massif's lower body");
  const faceAt = (y) => {
    const b = mass.p.bottom;
    for (let i = 2; i < b.length; i += 2) {
      const y0 = b[i - 1], y1 = b[i + 1];
      if ((y - y0) * (y - y1) <= 0 && y0 !== y1) return b[i - 2] + ((y - y0) / (y1 - y0)) * (b[i] - b[i - 2]);
    }
    return NaN;
  };
  let n = 0;
  for (let i = 1; i < pts.length / 2 - 1; i++) {
    const rx = booms[i - 1];
    if (!rx) continue;
    n++;
    const bx = pts[i * 2], by = pts[i * 2 + 1];
    const face = faceAt(by);
    assert.ok(rx < face && face < bx, `bend ${i}: root ${rx.toFixed(0)} inside the face at ${face.toFixed(0)}, sheaves out at ${bx.toFixed(0)}`);
    assert.ok(bx - rx < 200, `bend ${i}: a short boom (${(bx - rx).toFixed(0)} px)`);
    const ox = Math.floor(rx) - 10, oy = Math.floor(by) - 20, w = Math.ceil(bx - rx) + 30, h = 120;
    const buf = new IdxBuf(w, h, ox, oy, 1);
    painter("liftcable").paint(ctxFor(buf, 1, 0, 0, cable.seed), cable.p);
    const timber = new Set([...P.timber, ...P.bronze, P.umber[5], P.earth[3], P.lacquer[3]]);
    const row = Math.round(by - 1) - oy;
    let gaps = 0;
    for (let x = Math.ceil(rx) - ox; x <= Math.floor(bx) - ox; x++) if (!timber.has(buf.px[row * w + x])) gaps++;
    assert.equal(gaps, 0, `bend ${i}: the beam runs unbroken from the rock to the sheaves`);
  }
  assert.ok(n >= 2, "both bends down the face have booms");
});
