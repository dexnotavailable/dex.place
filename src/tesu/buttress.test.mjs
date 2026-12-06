// (loop r021, Dex steer #1 / D04) One stone under Kagami: the cliff's karst buttresses never repeat an
// outline (each placement its own art, none mirrored) and every part they reference is on disk.

import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { buildWorld } from "./world/index.ts";

const buttresses = () => buildWorld().sprites.filter((s) => s.id.startsWith("kagami-buttress-"));

test("every kagami buttress has its own art and none is mirrored (r021)", () => {
  const parts = buttresses();
  assert.ok(parts.length >= 7, `expected the seven buttresses, found ${parts.length}`);
  const seen = new Map();
  for (const s of parts) {
    assert.ok(!s.flip, `${s.id}: mirrored (a mirrored repeat still reads as the same outline)`);
    const bases = s.p.sets.map((set) => set.base);
    assert.equal(bases.length, 1, `${s.id}: one art set`);
    const base = bases[0];
    assert.match(base, /^\/tesu\/art\/kagami-buttress-[a-z]\/$/, `${s.id}: a kagami-buttress part`);
    assert.ok(!seen.has(base), `${s.id}: ${base} already used by ${seen.get(base)}`);
    seen.set(base, s.id);
  }
});

test("every kagami buttress part is on disk: one lossless frame and its manifest (r021)", () => {
  for (const s of buttresses()) {
    for (const set of s.p.sets) {
      const dir = new URL(`../../public${set.base}`, import.meta.url);
      assert.ok(existsSync(new URL("00.webp", dir)), `${set.base}00.webp missing`);
      assert.ok(existsSync(new URL("manifest.json", dir)), `${set.base}manifest.json missing`);
      const m = JSON.parse(readFileSync(new URL("manifest.json", dir), "utf8"));
      assert.equal(m.count, 1, `${set.base}: one frame`);
      assert.ok(m.w > 0 && m.h > 0 && m.ay > 0 && m.ay <= m.h, `${set.base}: a sane size and anchor`);
    }
  }
});
