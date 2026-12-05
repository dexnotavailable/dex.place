// The side windows' layering and sky (site loop r006): the fore layer (.band__fore, z5, over the whole band) holds only
// atmosphere and never sits in a place with buildings; the sky and the lake are smooth gradients, not stripes.
import { test } from "node:test";
import assert from "node:assert/strict";

const { SCENES, backdropColumn } = await import("./motion/windows.ts");

// what may float in front of the paper: things that move through the air
const ATMOSPHERE = new Set(["op.cloud", "op.birds"]);
// buildings: anything in the fore lands in front of their roofs (r006 D01: a cloud hid the pagoda's middle tier)
const BUILDING = new Set(["op.palace", "op.tower", "op.doors"]);

test("the fore layer holds atmosphere only: no building, rock or tree in front of the paper", () => {
  for (const [id, sc] of Object.entries(SCENES)) {
    for (const pc of sc.fore ?? []) {
      assert.ok(ATMOSPHERE.has(pc.kind), `${id}: ${pc.kind} in the fore (only clouds and birds; landmarks stay in the place, rooted)`);
    }
    const built = [...sc.pieces, ...(sc.wide?.pieces ?? [])].some((pc) => BUILDING.has(pc.kind));
    if (built) assert.equal(sc.fore?.length ?? 0, 0, `${id}: a place with buildings has nothing in front of them (clouds stay behind the roofline)`);
  }
  // the two r006 strays are gone: the cloud over the pagoda, the pine with no rock under it
  assert.equal(SCENES.palace.fore, undefined);
  assert.equal(SCENES.pine.fore, undefined);
  assert.ok(SCENES.pine.pieces.some((pc) => pc.kind === "op.pine"), "the rooted pine on the rock stays");
});

/** The column's row r as floats: the mean of its 2 x 2 dither cell's two pixels (the colour the eye reads). */
const rowMean = (col, r) => [0, 1, 2].map((c) => (col[r * 8 + c] + col[r * 8 + 4 + c]) / 2);

test("the sky and the lake are smooth gradients (no flat stripes), faintly dithered, painted the same every time", () => {
  const H = 540, M = 12;
  for (const [id, sc] of Object.entries(SCENES)) {
    for (const water of new Set([sc.water, sc.wide?.water])) {
      const col = backdropColumn(sc.sky, water, H, M);
      assert.equal(col.length, 2 * (H + 2 * M) * 4, `${id}: a 2 px column, margin above and below`);
      assert.deepEqual(backdropColumn(sc.sky, water, H, M), col, `${id}: deterministic`);
      const lakeTop = water ? Math.round(water.y * H) : H;
      // every pixel solid; the dither faint: the two pixels of a row differ by at most a level or so
      for (let i = 0; i < col.length; i += 8) {
        assert.equal(col[i + 3], 255);
        for (let c = 0; c < 3; c++) assert.ok(Math.abs(col[i + c] - col[i + 4 + c]) <= 2, `${id}: faint dither (row ${i / 8})`);
      }
      // sample the column down the sky and the lake: no jump between neighbouring rows (the stepped sky jumped 10-30
      // levels every ~30 rows), and many colours, not a handful of stripes
      for (const [a, b, what] of [[0, lakeTop, "sky"], [lakeTop, H, "lake"]]) {
        if (b - a < 8) continue;
        const seen = new Set();
        let worst = 0;
        for (let r = M + a; r < M + b; r++) {
          const m = rowMean(col, r);
          seen.add(m.join());
          if (r + 1 < M + b) {
            const n = rowMean(col, r + 1);
            worst = Math.max(worst, ...m.map((v, c) => Math.abs(n[c] - v)));
          }
        }
        assert.ok(worst <= 2.5, `${id} ${what}: no stripe edge (worst row-to-row step ${worst} levels)`);
        assert.ok(seen.size >= Math.min(60, (b - a) / 3), `${id} ${what}: a gradient, not bands (${seen.size} colours over ${b - a} rows)`);
      }
      // it runs from the top key to the bottom one (sky: zenith to horizon; lake: shore to depth)
      const top = rowMean(col, M), last = rowMean(col, M + H - 1);
      const bottomKey = water ? water.tones.at(-1) : sc.sky.at(-1);
      for (let c = 0; c < 3; c++) {
        assert.ok(Math.abs(top[c] - sc.sky[0][c]) <= 3, `${id}: the sky starts at its zenith colour`);
        assert.ok(Math.abs(last[c] - bottomKey[c]) <= 3, `${id}: it ends at its last colour`);
      }
    }
  }
});
