// Build-time lossless Zhusha atlas verification: Phase 1/Phase 2 slot partitioning, exact opaqueBox/headOf parity
// with contract.ts, 1 px gutter isolation, pure-Node PNG round-trip, and bit-for-bit visible RGBA pixel identity.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { headOf, opaqueBox } from "./contract.ts";
import { PHASE1_SLOTS } from "./atlas-types.ts";
import { decodePng, discoverActiveZhushaSlots, encodeAtlasPages, encodePng, packSlotsIntoPages } from "./atlas-plugin.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const PUBLIC_DIR = join(ROOT, "public");
const ZHUSHA_DIR = join(PUBLIC_DIR, "assets", "zhusha");

test("zhusha atlas: Phase 1 is essential opening + locomotion; Phase 2 holds remaining active non-ult slots", () => {
  const { phase1, phase2 } = discoverActiveZhushaSlots(ROOT, PUBLIC_DIR);
  assert.deepEqual(phase1, [...PHASE1_SLOTS]);
  assert.equal(phase2.length, 15, `expected 15 Phase 2 active slots, got ${phase2.length}`);
  for (const id of [...phase1, ...phase2]) {
    assert.ok(!id.startsWith("uf_") && !["r_call", "r_flurry", "r_reveal", "transform", "guard_to_rest"].includes(id), `inactive slot leaked: ${id}`);
  }
  // Core combat/movement slots come first so page 0 goes live first
  assert.equal(phase2[0], "jump_arc");
  assert.equal(phase2[1], "dash");
});

test("zhusha atlas: packed frames preserve exact opaqueBox, headOf, 1 px gutters and bit-for-bit RGBA pixels across all 19 active slots", () => {
  const { phase1, phase2 } = discoverActiveZhushaSlots(ROOT, PUBLIC_DIR);
  const p1 = packSlotsIntoPages(ZHUSHA_DIR, phase1);
  const p2 = packSlotsIntoPages(ZHUSHA_DIR, phase2);

  assert.equal(p1.pages.length, 1, "Phase 1 fits in a single compact atlas page");
  assert.ok(p2.pages.length <= 2, `Phase 2 fits in <= 2 atlas pages (got ${p2.pages.length})`);
  assert.equal(p1.frameCount + p2.frameCount, 263);

  const verifyGroup = (group, label) => {
    for (const [id, packed] of Object.entries(group.slots)) {
      // Every slot should live atomically on a single page
      const usedPages = new Set(packed.drawings.map((d) => d.p));
      assert.equal(usedPages.size, 1, `${label}/${id}: kept atomic on 1 atlas page`);

      const [pvx, pvy] = [Math.round(packed.def.pivot[0]), Math.round(packed.def.pivot[1])];
      for (let i = 0; i < packed.def.frames.length; i++) {
        const fr = packed.def.frames[i];
        const pd = packed.drawings[i];
        const orig = decodePng(readFileSync(join(ZHUSHA_DIR, id, fr.file)));
        const box = opaqueBox(orig.data, orig.width, orig.height) ?? [pvx, pvy, pvx + 1, pvy + 1];
        const [x0, y0, x1, y1] = box;
        const bw = x1 - x0, bh = y1 - y0;
        const hd = headOf(orig.data, orig.width, orig.height, pvx, packed.def.figure_h);

        assert.deepEqual(pd.o, [x0 - pvx, y0 - pvy], `${id} f${i}: exact offset`);
        assert.deepEqual([pd.r[2], pd.r[3]], [bw, bh], `${id} f${i}: exact trimmed size`);
        assert.deepEqual(pd.h, hd ? [hd[0] - pvx, hd[1] - pvy] : null, `${id} f${i}: exact head`);

        // Bit-for-bit pixel check for every pixel in the trimmed rect
        const page = group.pages[pd.p];
        const [ax, ay] = pd.r;
        for (let sy = 0; sy < bh; sy++) {
          for (let sx = 0; sx < bw; sx++) {
            const si = ((y0 + sy) * orig.width + (x0 + sx)) * 4;
            const di = ((ay + sy) * page.width + (ax + sx)) * 4;
            const oa = orig.data[si + 3];
            assert.equal(page.rgba[di + 3], oa, `${id} f${i} (${sx},${sy}): alpha exact`);
            if (oa > 0) {
              assert.equal(page.rgba[di], orig.data[si], `${id} f${i} (${sx},${sy}): R exact`);
              assert.equal(page.rgba[di + 1], orig.data[si + 1], `${id} f${i} (${sx},${sy}): G exact`);
              assert.equal(page.rgba[di + 2], orig.data[si + 2], `${id} f${i} (${sx},${sy}): B exact`);
            }
          }
        }
        // Check 1 px transparent gutter to the right / bottom when inside page bounds
        if (ax + bw < page.width) {
          for (let sy = 0; sy < bh; sy++) {
            assert.equal(page.rgba[((ay + sy) * page.width + (ax + bw)) * 4 + 3], 0, `${id} f${i}: right gutter clear`);
          }
        }
        if (ay + bh < page.height) {
          for (let sx = 0; sx < bw; sx++) {
            assert.equal(page.rgba[((ay + bh) * page.width + (ax + sx)) * 4 + 3], 0, `${id} f${i}: bottom gutter clear`);
          }
        }
      }
    }
  };

  verifyGroup(p1, "phase1");
  verifyGroup(p2, "phase2");
});

test("zhusha atlas: pure-Node PNG encoder and lossless WebP encoder both round-trip bit-for-bit identically", () => {
  const { phase1 } = discoverActiveZhushaSlots(ROOT, PUBLIC_DIR);
  const p1 = packSlotsIntoPages(ZHUSHA_DIR, phase1);
  const page = p1.pages[0];

  // 1. Pure-Node PNG encode -> decode bit-for-bit equality
  const pngBuf = encodePng(page.width, page.height, page.rgba);
  const decodedPng = decodePng(pngBuf);
  assert.equal(decodedPng.width, page.width);
  assert.equal(decodedPng.height, page.height);
  assert.ok(Buffer.from(decodedPng.data).equals(Buffer.from(page.rgba)), "PNG round-trip is bit-for-bit identical");

  // 2. Default build encoder (lossless WebP via Pillow when available, else PNG)
  const { ext, buffers } = encodeAtlasPages([page]);
  assert.equal(buffers.length, 1);
  assert.ok(buffers[0].length < 400_000, `Phase 1 ${ext} atlas is compact (${buffers[0].length} bytes)`);
  if (ext === "webp") {
    const localAppData = process.env.LOCALAPPDATA;
    const py = [
      process.env.PYTHON,
      process.platform === "win32" && localAppData ? join(localAppData, "Programs", "Python", "Python313", "python.exe") : null,
      "python3",
      "python",
    ].find((c) => c && (!(c.includes("\\") || c.includes("/")) || existsSync(c)));
    if (py) {
      const dir = mkdtempSync(join(tmpdir(), "tesu-webp-check-"));
      try {
        const webpPath = join(dir, "p1.webp");
        const rawPath = join(dir, "p1.rgba");
        writeFileSync(webpPath, buffers[0]);
        execFileSync(py, ["-c", "import sys; from PIL import Image; open(sys.argv[2],'wb').write(Image.open(sys.argv[1]).convert('RGBA').tobytes())", webpPath, rawPath]);
        const decoded = readFileSync(rawPath);
        assert.equal(decoded.length, page.rgba.length);
        // Every visible pixel (alpha > 0) and every alpha value is 100% bit-for-bit identical
        for (let i = 0; i < decoded.length; i += 4) {
          assert.equal(decoded[i + 3], page.rgba[i + 3]);
          if (page.rgba[i + 3] > 0) {
            assert.equal(decoded[i], page.rgba[i]);
            assert.equal(decoded[i + 1], page.rgba[i + 1]);
            assert.equal(decoded[i + 2], page.rgba[i + 2]);
          }
        }
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  }
});
