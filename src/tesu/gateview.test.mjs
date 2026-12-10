// (critic r7 #12: "the moon-gate vignette is a frozen picture ... while the same flags and clouds outside move")
// The court seen through the Hall of Works' moon gate runs as an 8-frame sprite over the gate's plate, inside the
// opening only: its still frame is the plate's own picture pixel for pixel, its frames move.
import test from "node:test";
import assert from "node:assert/strict";
import { buildWorld } from "./world/index.ts";
import "./art/painters/index.ts";
import { ctxFor, painter } from "./art/painter.ts";
import { IdxBuf } from "./art/raster.ts";
import { PlateIndex, paintRegion } from "./plates/paint.ts";
import { GATE_VIEW_FRAMES, GATE_VIEW_INSET } from "./art/library/hall/services.ts";

const world = buildWorld();
const gate = world.pieces.find((q) => q.kind === "hall.gate");
const sp = world.sprites.find((s) => s.id === "hall-gate-view");
const R = gate.p.rad, CY = -gate.p.cy;
const ox = Math.floor(gate.x - R - 2), oy = Math.floor(gate.y + CY - R - 2), wd = 2 * R + 4, ht = 2 * R + 4;
const paintView = (frame) => {
  const b = new IdxBuf(wd, ht, ox, oy, 1);
  painter("hall.gateview").paint(ctxFor(b, 1, sp.x, sp.y, sp.seed), { ...sp.p, frame });
  return b.px;
};

test("moon gate view: a play-plane sprite on the gate, over the plate, under the scroll tassels", () => {
  assert.ok(gate && sp, "gate and its view placed");
  assert.equal(sp.plane, "play");
  assert.ok(!sp.under, "over the plate: until it paints, the plate's still picture shows");
  assert.equal(sp.frames, GATE_VIEW_FRAMES);
  assert.ok(sp.fps > 0 && sp.fps <= 6, "a slow loop");
  assert.ok(sp.x === gate.x && sp.y === gate.y, "anchored on the gate");
  for (const k of ["l", "r", "top", "rad", "cy"]) assert.equal(sp.p[k], gate.p[k], `${k} as the gate's`);
  const ids = world.sprites.map((s) => s.id);
  assert.ok(ids.indexOf("hall-gate-view") < ids.indexOf("hall-gate-scroll-tassels"), "drawn before the tassels");
});

test("moon gate view: its still frame is the plate's picture, and it never paints the rim or the edge", () => {
  const plate = paintRegion(new PlateIndex(world), "play", 1, ox, oy, wd, ht).px;
  const still = paintView(-1);
  let n = 0;
  for (let y = 0; y < ht; y++) for (let x = 0; x < wd; x++) {
    const i = y * wd + x;
    if (!still[i]) continue;
    n++;
    assert.equal(still[i], plate[i], `pixel ${ox + x},${oy + y}`);
    const d = Math.hypot(ox + x + 0.5 - gate.x, oy + y + 0.5 - gate.y - CY);
    assert.ok(d < R - GATE_VIEW_INSET + 1e-9, `inside the opening (${d.toFixed(1)})`);
  }
  assert.ok(n > Math.PI * R * R * 0.6, `covers the opening (${n} px)`);
});

test("moon gate view: the frames move (clouds, banners, crowd) and stay the same picture", () => {
  const still = paintView(-1);
  const frames = [...Array(GATE_VIEW_FRAMES).keys()].map(paintView);
  const cmp = (a, b) => {
    let n = 0, m = 0;
    for (let i = 0; i < a.length; i++) if (a[i] || b[i]) { n++; if (a[i] !== b[i]) m++; }
    return m / n;
  };
  for (let f = 0; f < GATE_VIEW_FRAMES; f++) {
    const step = cmp(frames[f], frames[(f + 1) % GATE_VIEW_FRAMES]);
    assert.ok(step > 0.002, `frame ${f} to ${(f + 1) % GATE_VIEW_FRAMES} changes ${(step * 100).toFixed(2)}%`);
    assert.ok(cmp(frames[f], still) < 0.2, `frame ${f} is still the court`);
  }
  assert.ok(cmp(frames[0], frames[4]) > 0.01, `half a loop apart they differ ${(cmp(frames[0], frames[4]) * 100).toFixed(2)}%`);
});

// (critic r7 #12: "the long banners barely move (red one at hall-nook 0.00%, blue one at hall-in 1.2-4.5%)") The bay's
// two silk banners swing: the play plate repainted round each one, frame by frame, with only the banner moving.
const { bayBannerBox } = await import("./art/library/hall/services.ts");
const { bannerBoxes, BANNER_FRAMES } = await import("./art/library/hall/bay.ts");
const { gateGeo, headBox, clerestoryBoxes } = await import("./art/library/hall/gate.ts");

test("bay banners: two sprites on the gate's anchor, over the plate, under the room's lanterns", () => {
  const ids = world.sprites.map((s) => s.id);
  const firstLantern = ids.findIndex((id) => id.startsWith("hall-lantern-"));
  for (const i of [0, 1]) {
    const s = world.sprites.find((q) => q.id === `hall-bay-banner-${i}`);
    assert.ok(s, `banner ${i} placed`);
    assert.ok(s.plane === "play" && !s.under && s.frames === BANNER_FRAMES && s.fps > 0 && s.fps <= 6, "a slow loop over the plate");
    assert.ok(s.x === gate.x && s.y === gate.y && s.p.gate === gate.p, "on the gate's anchor, with its params");
    assert.ok(ids.indexOf(s.id) < firstLantern, "drawn before the lanterns, whose cords hang in front");
    assert.ok(s.p.layers.some(([k, dx, dy]) => k === "hall.gate" && dx === 0 && dy === 0), "the gate is one of its layers");
  }
});

test("bay banners: the still frame is the plate pixel for pixel; the frames swing the banner and nothing past its reach", () => {
  const idx = new PlateIndex(world);
  const g = gateGeo(gate.p);
  const boxes = bannerBoxes(headBox(g).cw, clerestoryBoxes(g)[0][1]);
  for (const level of [1, 0.5]) for (const i of [0, 1]) {
    const s = world.sprites.find((q) => q.id === `hall-bay-banner-${i}`);
    const [bx0, by0, bx1, by1] = bayBannerBox(gate.p, i);
    const ox = Math.floor((gate.x + bx0) * level), oy = Math.floor((gate.y + by0) * level);
    const wd = Math.ceil((gate.x + bx1) * level) - ox, ht = Math.ceil((gate.y + by1) * level) - oy;
    const plate = paintRegion(idx, "play", level, ox, oy, wd, ht).px;
    const paint = (frame) => {
      const b = new IdxBuf(wd, ht, ox, oy, level);
      painter("hall.baybanner").paint(ctxFor(b, level, s.x, s.y, s.seed), { ...s.p, frame });
      return b.px;
    };
    const still = paint(-1);
    let diff = 0;
    for (let k = 0; k < plate.length; k++) if (still[k] !== plate[k]) diff++;
    assert.equal(diff, 0, `banner ${i} level ${level}: the still frame repaints the plate exactly`);
    if (level !== 1) continue;
    const [x0, , x1] = boxes[i];
    const frames = [...Array(BANNER_FRAMES).keys()].map(paint);
    let moved = 0, cloth = 0;
    for (let y = 0; y < ht; y++) for (let x = 0; x < wd; x++) {
      const k = y * wd + x, lx = ox + x + 0.5 - gate.x;
      const far = lx < x0 - 6 || lx > x1 + 9;
      for (const f of frames) if (far) assert.equal(f[k], plate[k], `banner ${i}: plaster past its reach stays the plate's`);
      if (!far) { cloth++; if (frames[0][k] !== frames[4][k] || frames[2][k] !== frames[6][k]) moved++; }
    }
    assert.ok(moved > cloth * 0.08, `banner ${i}: half a swing apart ${((moved / cloth) * 100).toFixed(1)}% of it differs`);
  }
});
