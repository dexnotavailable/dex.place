// The build's bake (engine, perf 10-18): the baked world and tiles are the game's own, byte for byte.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";
import { buildWorld } from "./world/index.ts";
import { PlateIndex, paintTile } from "./plates/paint.ts";
import { bakeKeys, parseKey, worldFromJson, worldToJson, BAKE_SIZES } from "./plates/bake.ts";
import { TileStore, startPlateWorkers } from "./plates/store.ts";
import { openingTiles, planeLevelTable } from "./plates/span.ts";
import { Collision } from "./collide.ts";

test("bake: the world survives the JSON trip exactly (infinite depths, undefined fields)", () => {
  const w = buildWorld();
  assert.deepStrictEqual(worldFromJson(worldToJson(w)), w);
});

test("bake: it covers every tile the opening draws at each baked frame size", () => {
  const w = buildWorld();
  const keys = new Set(bakeKeys(w));
  const c = new Collision(w.walks, w.walls);
  c.minX = 0; c.maxX = w.w;
  for (const [fw, fh] of BAKE_SIZES) {
    const { span } = openingTiles(w, c, fw, fh, false, planeLevelTable());
    for (const k of span.keys()) assert.ok(keys.has(k), `${fw}x${fh}: ${k} not baked`);
  }
  assert.deepEqual(bakeKeys(w), [...keys], "the same keys every time");
});

test("bake: a baked tile is the painter's tile, byte for byte", () => {
  const dir = mkdtempSync(join(tmpdir(), "tesu-bake-test-"));
  try {
    execFileSync(process.execPath, [fileURLToPath(new URL("./tools/bake.mjs", import.meta.url)), dir, "--limit", "120", "--threads", "2"], { stdio: "ignore" });
    const index = JSON.parse(readFileSync(join(dir, "plates.json"), "utf8"));
    const idx = new PlateIndex(buildWorld());
    const packs = index.packs.map((f) => readFileSync(join(dir, f)));
    let n = 0;
    for (const [k, [pi, off, len]] of Object.entries(index.tiles)) {
      const { plane, level, tx, ty } = parseKey(k);
      const baked = inflateRawSync(packs[pi].subarray(off, off + len));
      const painted = paintTile(idx, plane, level, tx, ty);
      assert.ok(painted, `${k} paints something`);
      assert.ok(Buffer.from(painted).equals(baked), `${k} differs`);
      n++;
    }
    assert.ok(n > 10, `compared ${n} tiles`);
    assert.deepStrictEqual(worldFromJson(readFileSync(join(dir, "world.json"), "utf8")), buildWorld());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("bake deduplication: world.json, plates.json and each pack are fetched strictly once across a 4-worker pool", async () => {
  const fetches = new Map();
  const sampleWorld = { w: 100, h: 100, pieces: [], walks: [], walls: [], spawns: [], places: [], sprites: [], props: [], usables: [], rides: [], charms: [], voids: [], atmos: [], tracks: [], water: [] };
  const worldText = worldToJson(sampleWorld);
  // Two packs, pack 0 has 6 tiles, pack 1 has 4 tiles (each tile 8 distinct bytes)
  const p0 = new Uint8Array(6 * 8);
  for (let i = 0; i < p0.length; i++) p0[i] = (i + 1) & 0xff;
  const p1 = new Uint8Array(4 * 8);
  for (let i = 0; i < p1.length; i++) p1[i] = (100 + i) & 0xff;
  const tiles = {};
  for (let i = 0; i < 6; i++) tiles[`play|1|${i}|0`] = [0, i * 8, 8];
  for (let i = 0; i < 4; i++) tiles[`play|1|${10 + i}|0`] = [1, i * 8, 8];
  const indexObj = { v: 1, tile: 256, packs: ["/assets/plates-p0.bin", "/assets/plates-p1.bin"], tiles };

  const origFetch = globalThis.fetch;
  const origWorker = globalThis.Worker;
  const origNav = globalThis.navigator;
  const spawned = [];
  class FakeWorker {
    constructor() {
      this.id = spawned.length;
      this.received = [];
      this.listeners = new Map();
      this.onmessage = null;
      this.onerror = null;
      spawned.push(this);
      queueMicrotask(() => this.emit({ alive: true }));
    }
    addEventListener(type, fn) {
      (this.listeners.get(type) ?? this.listeners.set(type, []).get(type)).push(fn);
    }
    removeEventListener(type, fn) {
      const list = this.listeners.get(type);
      if (list) this.listeners.set(type, list.filter((x) => x !== fn));
    }
    emit(data) {
      const ev = { data };
      for (const fn of [...(this.listeners.get("message") ?? [])]) fn(ev);
      this.onmessage?.(ev);
    }
    postMessage(msg, transfer = []) {
      this.received.push({ msg, transfer });
      if (msg.bounds) queueMicrotask(() => this.emit({ spriteBounds: {} }));
      if (msg.key) {
        // Echo back a dummy 256x256 buffer to simulate inflation finishing
        queueMicrotask(() => this.emit({ key: msg.key, px: new Uint8Array(4).buffer, ms: 1 }));
      }
    }
    terminate() {}
  }

  try {
    globalThis.Worker = FakeWorker;
    globalThis.fetch = async (url) => {
      fetches.set(url, (fetches.get(url) ?? 0) + 1);
      if (url === "/assets/world.json") return { ok: true, status: 200, text: async () => worldText };
      if (url === "/assets/plates.json") return { ok: true, status: 200, text: async () => JSON.stringify(indexObj) };
      if (url === "/assets/plates-p0.bin") return { ok: true, status: 200, arrayBuffer: async () => p0.slice().buffer };
      if (url === "/assets/plates-p1.bin") return { ok: true, status: 200, arrayBuffer: async () => p1.slice().buffer };
      return { ok: false, status: 404 };
    };

    const pool = startPlateWorkers(4, { index: "/assets/plates.json", world: "/assets/world.json" });
    const [w, bounds, ix] = await Promise.all([pool.world, pool.bounds, pool.bakeIndex]);
    assert.deepStrictEqual(w, sampleWorld);
    assert.deepEqual(bounds, {});
    assert.equal(ix.packs.length, 2);
    assert.equal(spawned.length, 4);
    assert.equal(fetches.get("/assets/world.json"), 1, "world.json fetched strictly once (not 5x)");
    assert.equal(fetches.get("/assets/plates.json"), 1, "plates.json fetched strictly once (not 4x)");
    for (const fw of spawned) {
      assert.ok(fw.received.some((r) => "expectWorld" in r.msg), `worker ${fw.id} told to expect broadcast world`);
      assert.ok(fw.received.some((r) => "bakeWorld" in r.msg), `worker ${fw.id} received broadcast world`);
      assert.ok(!fw.received.some((r) => "bake" in r.msg), `worker ${fw.id} never told to fetch bake itself`);
    }

    const store = new TileStore({ layers: 32, upload() {} }, { pool });
    for (let i = 0; i < 6; i++) store.get("play", 1, i, 0, i);
    for (let i = 0; i < 4; i++) store.get("play", 1, 10 + i, 0, 10 + i);
    store.pump();
    // Wait for async pack fetches + microtask worker completions
    for (let step = 0; step < 20 && store.painted < 10; step++) {
      await new Promise((r) => setTimeout(r, 5));
      store.pump();
    }
    assert.equal(store.painted, 10, "all 10 baked tiles completed");
    assert.equal(fetches.get("/assets/plates-p0.bin"), 1, "pack 0 fetched strictly once across 4 workers");
    assert.equal(fetches.get("/assets/plates-p1.bin"), 1, "pack 1 fetched strictly once across 4 workers");

    // Verify each worker tile message received the exact sliced tile bytes as a transferred ArrayBuffer
    const tileMsgs = spawned.flatMap((fw) => fw.received.filter((r) => r.msg.key));
    assert.equal(tileMsgs.length, 10);
    for (const { msg, transfer } of tileMsgs) {
      assert.ok(msg.baked instanceof ArrayBuffer, `${msg.key} carries sliced baked ArrayBuffer`);
      assert.equal(transfer.length, 1, `${msg.key} transfers its slice`);
      assert.equal(transfer[0], msg.baked);
      const [pi, off, len] = tiles[msg.key];
      const expected = (pi === 0 ? p0 : p1).subarray(off, off + len);
      assert.deepEqual(new Uint8Array(msg.baked), expected, `${msg.key} exact tile bytes`);
    }
  } finally {
    globalThis.fetch = origFetch;
    if (origWorker === undefined) delete globalThis.Worker;
    else globalThis.Worker = origWorker;
    void origNav;
  }
});
