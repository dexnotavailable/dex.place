// Build-time lossless Zhusha sprite atlas packer (Vite plugin).
//
// At `vite build` time:
// 1. Discovers every active Zhusha slot under public/assets/zhusha/<slot>/ using the same feel.json filter as anims.ts.
// 2. Validates every anim.json via contract.ts validateAnim() and decodes every frame PNG in pure Node.
// 3. Computes opaqueBox() and headOf() with the EXACT contract.ts functions (zero main-thread getImageData at runtime).
// 4. Shelf-packs trimmed opaque frames (with 1 px transparent gutter) into tight lossless pages split into:
//    - Phase 1 (boot-blocking): opening_ofuda, idle, walk, run -> 1 compact atlas page (~116 KB lossless WebP).
//    - Phase 2 (background streaming): remaining active combat/reaction slots -> 2 pages + manifest JSON.
// 5. Encodes pages as lossless WebP via Python Pillow when available, with a zero-dependency pure-Node lossless PNG
//    fallback so builds work on any machine. Pixel art remains 100% lossless and bit-for-bit identical for every
//    visible pixel.
//
// On the dev server (command !== "build"), virtual:tesu-zhusha-atlas exports null and anims.ts loads raw PNGs live.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateSync, inflateSync } from "node:zlib";
import type { Plugin } from "vite";
import { headOf, opaqueBox, validateAnim, type AnimDef } from "./contract.ts";
import {
  PHASE1_SLOTS,
  PHASE2_PRIORITY,
  isUltSlot,
  type PackedDrawing,
  type PackedGroup,
  type PackedSlot,
  type ZhushaAtlasBundle,
} from "./atlas-types.ts";

const ID = "virtual:tesu-zhusha-atlas";
const RESOLVED = "\0" + ID;
const ATLAS_MAX = 2048;

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/** Pure-Node PNG decoder supporting 8-bit non-interlaced PNGs (color types 0, 2, 3, 4, 6) into RGBA Uint8Array. */
export function decodePng(buf: Buffer): { width: number; height: number; data: Uint8Array } {
  if (buf.length < 33 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error("not a valid PNG");
  }
  let pos = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  let plte: Buffer | null = null;
  let trns: Buffer | null = null;
  const idat: Buffer[] = [];

  while (pos + 12 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString("ascii", pos + 4, pos + 8);
    const body = buf.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === "IHDR") {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      bitDepth = body[8]!;
      colorType = body[9]!;
      interlace = body[12]!;
    } else if (type === "PLTE") {
      plte = body;
    } else if (type === "tRNS") {
      trns = body;
    } else if (type === "IDAT") {
      idat.push(body);
    } else if (type === "IEND") {
      break;
    }
  }

  if (bitDepth !== 8 || interlace !== 0) {
    throw new Error(`unsupported PNG format: bitDepth=${bitDepth} interlace=${interlace}`);
  }
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 4 ? 2 : colorType === 0 || colorType === 3 ? 1 : 0;
  if (!channels) throw new Error(`unsupported PNG colorType=${colorType}`);

  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const recon = new Uint8Array(height * stride);
  const bpp = channels;
  let src = 0;

  for (let y = 0; y < height; y++) {
    const filter = raw[src++]!;
    const rowOff = y * stride;
    const prevOff = (y - 1) * stride;
    for (let x = 0; x < stride; x++) {
      const v = raw[src++]!;
      const a = x >= bpp ? recon[rowOff + x - bpp]! : 0;
      const b = y > 0 ? recon[prevOff + x]! : 0;
      const c = x >= bpp && y > 0 ? recon[prevOff + x - bpp]! : 0;
      let out: number;
      if (filter === 0) out = v;
      else if (filter === 1) out = (v + a) & 0xff;
      else if (filter === 2) out = (v + b) & 0xff;
      else if (filter === 3) out = (v + ((a + b) >>> 1)) & 0xff;
      else if (filter === 4) out = (v + paeth(a, b, c)) & 0xff;
      else throw new Error(`invalid PNG filter ${filter}`);
      recon[rowOff + x] = out;
    }
  }

  if (colorType === 6) return { width, height, data: recon };

  const rgba = new Uint8Array(width * height * 4);
  const n = width * height;
  if (colorType === 2) {
    const tR = trns && trns.length >= 6 ? trns.readUInt16BE(0) : -1;
    const tG = trns && trns.length >= 6 ? trns.readUInt16BE(2) : -1;
    const tB = trns && trns.length >= 6 ? trns.readUInt16BE(4) : -1;
    for (let i = 0; i < n; i++) {
      const r = recon[i * 3]!, g = recon[i * 3 + 1]!, b = recon[i * 3 + 2]!;
      rgba[i * 4] = r;
      rgba[i * 4 + 1] = g;
      rgba[i * 4 + 2] = b;
      rgba[i * 4 + 3] = r === tR && g === tG && b === tB ? 0 : 255;
    }
  } else if (colorType === 3) {
    if (!plte) throw new Error("indexed PNG missing PLTE");
    for (let i = 0; i < n; i++) {
      const idx = recon[i]!;
      rgba[i * 4] = plte[idx * 3] ?? 0;
      rgba[i * 4 + 1] = plte[idx * 3 + 1] ?? 0;
      rgba[i * 4 + 2] = plte[idx * 3 + 2] ?? 0;
      rgba[i * 4 + 3] = trns && idx < trns.length ? trns[idx]! : 255;
    }
  } else if (colorType === 4) {
    for (let i = 0; i < n; i++) {
      const g = recon[i * 2]!;
      rgba[i * 4] = g;
      rgba[i * 4 + 1] = g;
      rgba[i * 4 + 2] = g;
      rgba[i * 4 + 3] = recon[i * 2 + 1]!;
    }
  } else if (colorType === 0) {
    const tG = trns && trns.length >= 2 ? trns.readUInt16BE(0) : -1;
    for (let i = 0; i < n; i++) {
      const g = recon[i]!;
      rgba[i * 4] = g;
      rgba[i * 4 + 1] = g;
      rgba[i * 4 + 2] = g;
      rgba[i * 4 + 3] = g === tG ? 0 : 255;
    }
  }
  return { width, height, data: rgba };
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, body: Buffer): Buffer {
  const out = Buffer.allocUnsafe(12 + body.length);
  out.writeUInt32BE(body.length, 0);
  out.write(type, 4, 4, "ascii");
  body.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + body.length)), 8 + body.length);
  return out;
}

/** Pure-Node lossless 8-bit RGBA PNG encoder with adaptive per-row filtering and zlib level 9. */
export function encodePng(width: number, height: number, rgba: Uint8Array): Buffer {
  const stride = width * 4;
  const raw = Buffer.allocUnsafe(height * (stride + 1));
  const cand = [
    new Uint8Array(stride),
    new Uint8Array(stride),
    new Uint8Array(stride),
    new Uint8Array(stride),
  ];
  const filterId = [0, 1, 2, 4] as const;

  for (let y = 0; y < height; y++) {
    const rowOff = y * stride;
    const prevOff = (y - 1) * stride;
    const scores = [0, 0, 0, 0];
    for (let x = 0; x < stride; x++) {
      const v = rgba[rowOff + x]!;
      const a = x >= 4 ? rgba[rowOff + x - 4]! : 0;
      const b = y > 0 ? rgba[prevOff + x]! : 0;
      const c = x >= 4 && y > 0 ? rgba[prevOff + x - 4]! : 0;

      const f0 = v;
      const f1 = (v - a) & 0xff;
      const f2 = (v - b) & 0xff;
      const f4 = (v - paeth(a, b, c)) & 0xff;

      cand[0]![x] = f0;
      cand[1]![x] = f1;
      cand[2]![x] = f2;
      cand[3]![x] = f4;

      scores[0]! += f0 < 128 ? f0 : 256 - f0;
      scores[1]! += f1 < 128 ? f1 : 256 - f1;
      scores[2]! += f2 < 128 ? f2 : 256 - f2;
      scores[3]! += f4 < 128 ? f4 : 256 - f4;
    }
    let best = 0;
    for (let k = 1; k < 4; k++) if (scores[k]! < scores[best]!) best = k;
    const dst = y * (stride + 1);
    raw[dst] = filterId[best]!;
    raw.set(cand[best]!, dst + 1);
  }

  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    PNG_SIG,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

export interface RawAtlasPage {
  width: number;
  height: number;
  rgba: Uint8Array;
}

export interface PackedRawGroup {
  pages: RawAtlasPage[];
  slots: Record<string, PackedSlot>;
  frameCount: number;
}

interface TrimmedFrame {
  rgba: Uint8Array;
  srcW: number;
  srcH: number;
  x0: number;
  y0: number;
  bw: number;
  bh: number;
  off: [number, number];
  head: [number, number] | null;
}

interface Placement {
  page: number;
  ax: number;
  ay: number;
  frame: TrimmedFrame;
}

/** Shelf-packs slots into tight pages (<= 2048x2048) with 1 px transparent gutters, keeping each slot on one page when possible. */
export function packSlotsIntoPages(zhushaDir: string, slotIds: readonly string[]): PackedRawGroup {
  interface PageState {
    x: number;
    y: number;
    row: number;
    maxX: number;
    maxY: number;
    items: Placement[];
  }
  const pageStates: PageState[] = [];
  const newPage = (): PageState => {
    const p: PageState = { x: 0, y: 0, row: 0, maxX: 0, maxY: 0, items: [] };
    pageStates.push(p);
    return p;
  };

  /** Tests whether all frames of a slot fit on `cur` without spilling to a new page. */
  const fitsOnPage = (cur: PageState, frames: TrimmedFrame[]): boolean => {
    let x = cur.x;
    let y = cur.y;
    let row = cur.row;
    for (const fr of frames) {
      if (x + fr.bw > ATLAS_MAX) {
        x = 0;
        y += row;
        row = 0;
      }
      if (y + fr.bh > ATLAS_MAX) return false;
      x += fr.bw + 1;
      row = Math.max(row, fr.bh + 1);
    }
    return true;
  };

  const slots: Record<string, PackedSlot> = {};
  let frameCount = 0;

  for (const id of slotIds) {
    const dir = join(zhushaDir, id);
    const json = JSON.parse(readFileSync(join(dir, "anim.json"), "utf8")) as unknown;
    const def: AnimDef = validateAnim(json, id, { allowLocal: false });
    const [pvx, pvy] = [Math.round(def.pivot[0]), Math.round(def.pivot[1])];

    const frames: TrimmedFrame[] = def.frames.map((fr) => {
      const img = decodePng(readFileSync(join(dir, fr.file)));
      const [x0, y0, x1, y1] = opaqueBox(img.data, img.width, img.height) ?? [pvx, pvy, pvx + 1, pvy + 1];
      const bw = x1 - x0;
      const bh = y1 - y0;
      const hd = headOf(img.data, img.width, img.height, pvx, def.figure_h);
      return {
        rgba: img.data,
        srcW: img.width,
        srcH: img.height,
        x0,
        y0,
        bw,
        bh,
        off: [x0 - pvx, y0 - pvy],
        head: hd ? [hd[0] - pvx, hd[1] - pvy] : null,
      };
    });

    if (!pageStates.length) newPage();
    let cur = pageStates[pageStates.length - 1]!;
    // Keep a slot atomic on one page whenever it fits cleanly on a fresh page (so Phase 2 page 0 slots go live together).
    if (cur.items.length > 0 && !fitsOnPage(cur, frames)) {
      cur = newPage();
    }

    const drawings: PackedDrawing[] = [];
    for (const fr of frames) {
      if (cur.x + fr.bw > ATLAS_MAX) {
        cur.x = 0;
        cur.y += cur.row;
        cur.row = 0;
      }
      if (cur.y + fr.bh > ATLAS_MAX) {
        cur = newPage();
      }
      const pageIdx = pageStates.length - 1;
      const ax = cur.x;
      const ay = cur.y;
      cur.items.push({ page: pageIdx, ax, ay, frame: fr });
      cur.maxX = Math.max(cur.maxX, ax + fr.bw);
      cur.maxY = Math.max(cur.maxY, ay + fr.bh);
      cur.x += fr.bw + 1;
      cur.row = Math.max(cur.row, fr.bh + 1);
      drawings.push({ p: pageIdx, r: [ax, ay, fr.bw, fr.bh], o: fr.off, h: fr.head });
      frameCount++;
    }
    slots[id] = { def, drawings };
  }

  const pages: RawAtlasPage[] = pageStates.map((st) => {
    const width = Math.max(1, st.maxX);
    const height = Math.max(1, st.maxY);
    const rgba = new Uint8Array(width * height * 4);
    for (const { ax, ay, frame } of st.items) {
      for (let sy = 0; sy < frame.bh; sy++) {
        const fy = frame.y0 + sy;
        if (fy < 0 || fy >= frame.srcH) continue;
        const dstRow = ((ay + sy) * width + ax) * 4;
        const srcRow = fy * frame.srcW * 4;
        for (let sx = 0; sx < frame.bw; sx++) {
          const fx = frame.x0 + sx;
          if (fx < 0 || fx >= frame.srcW) continue;
          const si = srcRow + fx * 4;
          const a = frame.rgba[si + 3]!;
          if (a === 0) continue; // SPRITE_FS discards a < 0.5; clean zeros compress much better with zero visible change
          const di = dstRow + sx * 4;
          rgba[di] = frame.rgba[si]!;
          rgba[di + 1] = frame.rgba[si + 1]!;
          rgba[di + 2] = frame.rgba[si + 2]!;
          rgba[di + 3] = a;
        }
      }
    }
    return { width, height, rgba };
  });

  return { pages, slots, frameCount };
}

function findPillowPython(): string | null {
  if (process.env.TESU_ATLAS_FORMAT === "png") return null;
  const localAppData = process.env.LOCALAPPDATA;
  const candidates = [
    process.env.PYTHON,
    process.platform === "win32" && localAppData ? join(localAppData, "Programs", "Python", "Python313", "python.exe") : null,
    process.platform === "win32" && localAppData ? join(localAppData, "Programs", "Python", "Python312", "python.exe") : null,
    "python3",
    "python",
  ].filter((c): c is string => !!c);

  for (const py of candidates) {
    if (py.includes("\\") || py.includes("/")) {
      if (!existsSync(py)) continue;
    }
    try {
      execFileSync(py, ["-c", "from PIL import Image, features; assert features.check('webp')"], {
        stdio: "ignore",
        timeout: 5000,
      });
      return py;
    } catch {
      /* try next */
    }
  }
  return null;
}

/** Encodes raw RGBA atlas pages as lossless WebP (via Pillow when available) or pure-Node lossless PNG. */
export function encodeAtlasPages(pages: readonly RawAtlasPage[]): { ext: "webp" | "png"; buffers: Buffer[] } {
  if (!pages.length) return { ext: "png", buffers: [] };
  const py = findPillowPython();
  if (py) {
    const dir = mkdtempSync(join(tmpdir(), "tesu-zhusha-atlas-"));
    try {
      const jobs = pages.map((p, i) => {
        const rawPath = join(dir, `p${i}.rgba`);
        const outPath = join(dir, `p${i}.webp`);
        writeFileSync(rawPath, p.rgba);
        return { raw: rawPath, out: outPath, w: p.width, h: p.height };
      });
      const manifestPath = join(dir, "jobs.json");
      writeFileSync(manifestPath, JSON.stringify(jobs));
      const script = [
        "import json, sys",
        "from PIL import Image",
        "for j in json.load(open(sys.argv[1])):",
        "    im = Image.frombytes('RGBA', (j['w'], j['h']), open(j['raw'], 'rb').read())",
        "    im.save(j['out'], format='WEBP', lossless=True, quality=100, method=4)",
      ].join("\n");
      execFileSync(py, ["-c", script, manifestPath], { stdio: "ignore", timeout: 60_000 });
      return { ext: "webp", buffers: jobs.map((j) => readFileSync(j.out)) };
    } catch {
      /* fall through to pure-Node lossless PNG */
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  return {
    ext: "png",
    buffers: pages.map((p) => encodePng(p.width, p.height, p.rgba)),
  };
}

/** Discovers active Zhusha slot directories in the exact same way anims.ts activeSlots() does. */
export function discoverActiveZhushaSlots(root: string, publicDir: string): { phase1: string[]; phase2: string[] } {
  const zhushaDir = join(publicDir, "assets", "zhusha");
  if (!existsSync(zhushaDir)) return { phase1: [], phase2: [] };
  const feel = JSON.parse(readFileSync(join(root, "src/tesu/zhusha/feel.json"), "utf8")) as {
    ult?: { enabled?: boolean };
    windDown?: { finisherReturn?: boolean };
  };
  const present = readdirSync(zhushaDir)
    .filter((name) => {
      const d = join(zhushaDir, name);
      return statSync(d).isDirectory() && existsSync(join(d, "anim.json"));
    })
    .sort();
  const active = present.filter((id) => {
    if (feel.ult?.enabled === false && isUltSlot(id)) return false;
    if (!feel.windDown?.finisherReturn && id === "guard_to_rest") return false;
    return true;
  });
  const activeSet = new Set(active);
  const phase1 = PHASE1_SLOTS.filter((id) => activeSet.has(id));
  const phase1Set = new Set<string>(phase1);
  const phase2Rank = new Map<string, number>(PHASE2_PRIORITY.map((id, i) => [id, i]));
  const phase2 = active
    .filter((id) => !phase1Set.has(id))
    .sort((a, b) => (phase2Rank.get(a) ?? 999) - (phase2Rank.get(b) ?? 999) || (a < b ? -1 : 1));
  return { phase1, phase2 };
}

export function tesuZhushaAtlas(): Plugin {
  let build = false;
  let root = process.cwd();
  let publicDir = join(process.cwd(), "public");
  let bundle: ZhushaAtlasBundle | null = null;

  return {
    name: "tesu-zhusha-atlas",
    configResolved(c) {
      build = c.command === "build" && process.env.TESU_ATLAS !== "0";
      root = c.root;
      publicDir = c.publicDir || join(c.root, "public");
    },
    resolveId(id) {
      return id === ID ? RESOLVED : null;
    },
    buildStart() {
      bundle = null;
      if (!build) return;
      const t0 = performance.now();
      const { phase1, phase2 } = discoverActiveZhushaSlots(root, publicDir);
      if (!phase1.length && !phase2.length) return;
      const zhushaDir = join(publicDir, "assets", "zhusha");
      const raw1 = packSlotsIntoPages(zhushaDir, phase1);
      const raw2 = phase2.length ? packSlotsIntoPages(zhushaDir, phase2) : { pages: [], slots: {}, frameCount: 0 };

      const allPages = [...raw1.pages, ...raw2.pages];
      const { ext, buffers } = encodeAtlasPages(allPages);
      const hash = (b: Buffer): string => createHash("sha256").update(b).digest("hex").slice(0, 10);

      const p1Urls: string[] = [];
      let p1Bytes = 0;
      for (let i = 0; i < raw1.pages.length; i++) {
        const b = buffers[i]!;
        p1Bytes += b.length;
        const fileName = `assets/zhusha-atlas/p1-${i}-${hash(b)}.${ext}`;
        this.emitFile({ type: "asset", fileName, source: b });
        p1Urls.push("/" + fileName);
      }

      let phase2Manifest: string | null = null;
      let p2Bytes = 0;
      if (raw2.pages.length) {
        const p2Urls: string[] = [];
        for (let i = 0; i < raw2.pages.length; i++) {
          const b = buffers[raw1.pages.length + i]!;
          p2Bytes += b.length;
          const fileName = `assets/zhusha-atlas/p2-${i}-${hash(b)}.${ext}`;
          this.emitFile({ type: "asset", fileName, source: b });
          p2Urls.push("/" + fileName);
        }
        const p2Group: PackedGroup = { pages: p2Urls, slots: raw2.slots };
        const mb = Buffer.from(JSON.stringify(p2Group));
        const manifestName = `assets/zhusha-atlas/phase2-${hash(mb)}.json`;
        this.emitFile({ type: "asset", fileName: manifestName, source: mb });
        phase2Manifest = "/" + manifestName;
      }

      bundle = {
        phase1: { pages: p1Urls, slots: raw1.slots },
        phase2Manifest,
      };
      const secs = ((performance.now() - t0) / 1000).toFixed(2);
      process.stdout.write(
        `[zhusha-atlas] ${phase1.length}+${phase2.length} slots (${raw1.frameCount}+${raw2.frameCount} frames) -> ${raw1.pages.length}+${raw2.pages.length} ${ext} pages, ${(p1Bytes / 1024).toFixed(1)}+${(p2Bytes / 1024).toFixed(1)} KB, ${secs} s\n`,
      );
    },
    load(id) {
      if (id !== RESOLVED) return null;
      return `export default ${JSON.stringify(bundle)};`;
    },
  };
}
