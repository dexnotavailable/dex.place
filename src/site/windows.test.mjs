// The side windows' layering and sky (site loop r006): the fore layer (.band__fore, z5, over the whole band) holds only
// atmosphere and never sits in a place with buildings; the sky and the lake are smooth gradients, not stripes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { SCENES, backdropColumn, mistMask, mistTones } = await import("./motion/windows.ts");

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

// r008: the mist at the art's own pixel size (the 4 px cell mist read as grey squares over crisp sprites: mixed pixel sizes)
const W = 960, depth = 76;

test("mistMask: one tone per art px, deterministic per seed, solid to the foot of a band with no lake", () => {
  const rows = 140;
  const a = mistMask(W, rows, 461, { depth, dens: 0.68 });
  assert.equal(a.length, W * rows);
  assert.deepEqual(mistMask(W, rows, 461, { depth, dens: 0.68 }), a, "deterministic");
  assert.notDeepEqual(mistMask(W, rows, 462, { depth, dens: 0.68 }), a, "another seed, another mist");
  assert.ok(a.every((t) => t <= 3));
  for (const [seed, d] of [[461, 0.68], [421, 0.76], [464, 0.58], [442, 0.42]]) {
    const m = mistMask(W, rows, seed, { depth, dens: d });
    for (let x = 0; x < W; x++) assert.equal(m[(rows - 1) * W + x], 3, `seed ${seed}: the last row is the opaque body (x ${x})`);
  }
});

/** The bank's top per column: the first row of the run that reaches the band's last row (wisps float above it). */
const contour = (m, rows) => Array.from({ length: W }, (_, x) => {
  let y = rows - 1;
  while (y > 0 && m[(y - 1) * W + x]) y--;
  return y;
});

test("mistMask: its top contour moves at 1 px, not on a 4 px cell grid", () => {
  const rows = 140, m = mistMask(W, rows, 461, { depth, dens: 0.68 });
  const top = contour(m, rows);
  let ones = 0, offGrid = 0, steps = 0;
  for (let x = 1; x < W; x++) {
    const d = Math.abs(top[x] - top[x - 1]);
    if (d === 1) ones++;
    if (d) { steps++; if (x % 4) offGrid++; }
  }
  assert.ok(ones > 0, "the contour steps by exactly 1 px somewhere");
  assert.ok(offGrid / steps > 0.5, `its steps fall anywhere, not on every 4th column (${offGrid}/${steps} off the grid)`);
  // and the tone edges inside the bank too: a row's changes of tone are not all on 4 px boundaries
  let changes = 0, aligned = 0;
  for (let y = 0; y < rows; y++) for (let x = 1; x < W; x++) if (m[y * W + x] !== m[y * W + x - 1]) { changes++; if (x % 4 === 0) aligned++; }
  assert.ok(aligned / changes < 0.5, `tone edges are not cell-aligned (${aligned}/${changes})`);
});

test("mistMask: the shred zone is wisps 1-2 px tall, never 4 x 4 blocks tiled in a row; no dither", () => {
  const rows = 140;
  for (const seed of [461, 421, 405]) {
    const m = mistMask(W, rows, seed, { depth, dens: 0.68 });
    const top = contour(m, rows);
    // the shred zone: the rows above the bank's highest billow (only wisps live there)
    const zone = Math.min(...top);
    let wisp = 0;
    for (let y = 0; y < zone; y++) for (let x = 0; x < W; x++) if (m[y * W + x]) { wisp++; assert.equal(m[y * W + x], 1, "wisps are the thinnest tone"); }
    assert.ok(wisp > 0, `seed ${seed}: wisps float over the bank`);
    for (let by = 0; by + 4 <= zone; by += 4) {
      let run = 0;
      for (let bx = 0; bx + 4 <= W; bx += 4) {
        const t = m[by * W + bx];
        let uniform = t > 0;
        for (let j = 0; j < 4 && uniform; j++) for (let i = 0; i < 4 && uniform; i++) uniform = m[(by + j) * W + bx + i] === t;
        run = uniform ? run + 1 : 0;
        assert.ok(run < 3, `seed ${seed}: a 4 x 4 block tiled across 3 blocks at (${bx}, ${by})`);
      }
    }
    // no checker: inside the bank, a pixel's tone never differs from both its left and right neighbours the same way
    let flips = 0;
    for (let y = zone; y < rows; y++) for (let x = 1; x + 1 < W; x++) {
      const t = m[y * W + x];
      if (t && t !== m[y * W + x - 1] && m[y * W + x - 1] === m[y * W + x + 1] && m[y * W + x - 1]) flips++;
    }
    assert.ok(flips < W * 0.02, `seed ${seed}: no dither in the bank (${flips} lone pixels)`);
  }
});

test("mistMask over a lake: it keeps its depth and frays at its foot (the water shows below)", () => {
  const m = mistMask(W, depth, 389, { depth, dens: 0.52, fray: true });
  let clearFoot = 0;
  for (let x = 0; x < W; x++) if (!m[(depth - 1) * W + x]) clearFoot++;
  assert.ok(clearFoot > W * 0.5, "its last row is mostly clear (a ragged foot, not a solid edge)");
  assert.ok(m.some((t) => t === 3), "with an opaque body above it");
  // it wraps with no seam: the band is periodic across W (it drifts by whole px and draws twice)
  const top = contour(mistMask(W, 140, 389, { depth }), 140);
  assert.ok(Math.abs(top[0] - top[W - 1]) <= 2, "its contour meets itself across the wrap");
});

test("mist tones are tinted from the scene's sky: the body opaque, the thinner steps 150 and 210", () => {
  const dusk = mistTones(SCENES.pine.sky), noon = mistTones(SCENES.isles.sky);
  const rgba = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, v >>> 24];
  assert.equal(dusk[0], 0);
  assert.deepEqual(dusk.slice(1).map((v) => rgba(v)[3]), [150, 210, 255]);
  const [r, g, b] = rgba(dusk[3]), [nr, ng, nb] = rgba(noon[3]);
  assert.ok(r > b, "dusk mist is peach-white");
  assert.ok(nb > nr, "noon mist is blue-white");
});

test("the window seams are hard pixel steps: no tone glow beside the spine, no soft or radial shade", () => {
  const css = readFileSync(new URL("./styles/bands.css", import.meta.url), "utf8");
  assert.doesNotMatch(css, /\.band__paper::before/, "the 28 px tone glow is gone");
  assert.match(css, /\.band__spine \{ position: absolute; top: 0; bottom: 0; right: 0; width: 6px;/, "the 6 px spine stays");
  // every rule on the shade (bands.css only: choreo.css just animates it)
  const shade = (css.match(/[^{}]*band__shade[^{}]*\{[^}]*\}/g) ?? []).join("\n");
  assert.ok(shade.includes("band__shade::before") && shade.includes("band__shade::after"));
  assert.doesNotMatch(shade, /radial-gradient|box-shadow|filter|blur/, "no ellipse, blur or shadow on a window edge");
  // every stop is a hard edge: a colour holds a px range, never fades out to a percentage
  assert.doesNotMatch(shade, /(?:var\(--panel-shade-[c2]\)|transparent)\s+\d+(?:\.\d+)?%/, "no soft falloff in the shade");
  assert.match(shade, /var\(--panel-shade-c\) 0 32px, var\(--panel-shade-2\) 32px 40px/, "16 px of shade past the seam, then 8 px at 45%");
});
