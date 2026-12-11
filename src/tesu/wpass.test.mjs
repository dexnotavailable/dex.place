// (critic r7 #8) The Western Pass sea: the fog bank's foot is broken over the water instead of ruled along the
// horizon, and the painted open water beside the player carries blinking glints. (critic r8 #5) No light row rules its
// line, and scraps of its bank drift east over it.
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

test("Western Pass sea: no light row rules its line, whatever part of a px the line falls on (critic r8 #5)", () => {
  // the floor starts on the row the line falls in; a 0.8 px floor under its tongues, and the bank's core thinner than a
  // px sitting on the floor, painted that whole row light: "a faint 1 px bright line ... at y=585"
  const light = new Set([P.cloud[0], P.cloud[1], P.cloud[2], P.cloud[3]]);
  for (const fy of [0.15, 0.6, 0.9]) {
    const b = new IdxBuf(W, 8, X0, -4, 1);
    pt.paint(ctxFor(b, 1, 0, fy, sea.seed), sea.p);
    // the row over the line and the row holding it (its part px over the line, the rest under): before, 87 to 100% light
    for (const row of [3, 4]) {
      let n = 0;
      for (let x = 0; x < W; x++) if (light.has(b.px[row * W + x])) n++;
      assert.ok(n / W < 0.8, `line at +${fy}, row ${row - 4}: ${(100 * n / W).toFixed(0)}% light mist`);
    }
  }
});

test("Western Pass fog bank: scraps of it drift east and wrap where nothing shows them (critic r8 #5)", () => {
  const rate = 0.28;
  const scuds = world.sprites.filter((s) => s.id.startsWith("wpass-scud-"));
  assert.ok(scuds.length >= 5, `${scuds.length} scraps`);
  for (const s of scuds) {
    assert.ok(s.kind === "op.scud" && s.plane === "mid" && s.under && s.drift > 1.5 && s.drift < 5, `${s.id}: drifting under the mid plate`);
    const [a, b] = s.path.map((v) => v * rate);
    // west end past the leftmost camera's frame (mid x -690); east end in the Western Pass stacks' great cone (625..775)
    assert.ok(a <= -1400, `${s.id}: wraps in from mid x ${a.toFixed(0)}`);
    assert.ok(b - s.p.w / 2 >= 640 && b + s.p.w / 2 <= 760, `${s.id}: wraps out at mid x ${b.toFixed(0)}, inside the cone`);
  }
});

test("the far Walker wades into a cloud bank the whole length of its wade, never into the haze band's edge (critic r8 #6)", () => {
  const bank = world.sprites.find((s) => s.id === "walker-cloudbank");
  const walker = world.sprites.find((s) => s.kind === "frames" && s.plane === "far" && Array.isArray(s.path) && s.stepMove);
  assert.ok(bank && walker, "the bank and the Walker");
  const rf = 0.08;
  assert.ok(bank.plane === "far" && !bank.under && bank.kind === "op.cloudbank", "on the far plane, over the plate the Walker is drawn under");
  // its legs reach some 130 far px either side of its anchor; the haze band on the line covers up to about 28 px
  const [a, b] = walker.path.map((v) => v * rf);
  const x0 = Math.floor(a - 140 - bank.x * rf), x1 = Math.ceil(b + 140 - bank.x * rf);
  const buf = new IdxBuf(x1 - x0, 1, x0, -31, 1);
  painter("op.cloudbank").paint(ctxFor(buf, 1, 0, 0, bank.seed), bank.p);
  let n = 0;
  for (let i = 0; i < buf.w; i++) if (buf.px[i]) n++;
  assert.equal(n, buf.w, `the bank stands 30 px over the line along far x ${(a - 140).toFixed(0)} to ${(b + 140).toFixed(0)} (${buf.w - n} px short)`);
});
