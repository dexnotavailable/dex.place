#!/usr/bin/env node
// dex.place origin server.
//
// Serves the build that ops/deploy.mjs marked active in <deployRoot>/state.json,
// plus /downloads/* from a directory that is not in git. Zero dependencies:
// node: built-ins only. See ops/README.md for the operating picture.
//
// CLI contract (deploy.mjs smoke tests rely on it, keep it stable):
//   node server.mjs [--port N] [--deploy-root DIR] [--downloads DIR]
//                   [--log FILE | --no-log] [--root DIST_DIR] [--sha SHA]
//                   [--sp13-root DIR] [--coldfront-root DIR]
//   --root serves one fixed directory instead of following state.json.
//   --sp13-root is the SP13 WebGL deploy served at /sp13/ (default below).
//   --coldfront-root is COLDFRONT's public dist served at /coldfront/ (default below).
//   On success prints one JSON line to stdout: {"event":"listening","port":N,...}

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import zlib from 'node:zlib';

const brotliAsync = promisify(zlib.brotliCompress);
const gzipAsync = promisify(zlib.gzip);

export const DEFAULT_DEPLOY_ROOT = 'D:\\Dex\\Servers\\dex.place';
export const DEFAULT_SP13_ROOT = 'D:\\Dex\\GameDev\\Deploy\\SP13\\WebGL';
export const DEFAULT_COLDFRONT_ROOT = 'D:\\Dex\\GameDev\\Deploy\\COLDFRONT\\WebGL';
export const DEFAULT_PIANO_MIRROR_URL = 'http://127.0.0.1:8765/mirror-sse';
const PIANO_MIRROR_MAX_CLIENTS = 64;
const PIANO_MIRROR_CONNECT_TIMEOUT_MS = 3000;
const LISTEN_HOST = '127.0.0.1';
const CANONICAL_ORIGIN = 'https://dex.place';
const REDIRECT_HOSTS = new Set(['www.dex.place']);
const STATE_REFRESH_MS = 100;
const LOG_MAX_BYTES = 10 * 1024 * 1024;
const SHUTDOWN_GRACE_MS = 5000;
const BUILD_NAME = /^[0-9a-f]{7,40}$/;
const WINDOWS_DEVICE = /^(con|prn|aux|nul|com[0-9\u00b9\u00b2\u00b3]|lpt[0-9\u00b9\u00b2\u00b3]|conin\$|conout\$)(\..*)?$/i;

// /sp13/ serves only these files from the SP13 root, the same allowlist as the v2
// origin (serve-production.mjs): four root files, plus release manifests and players.
const SP13_ROOT_FILES = new Set(['index.html', 'sp13-launcher.js', 'sp13.css', 'current.json']);
const SP13_RELEASE_PATH = /^releases\/[a-z0-9][a-z0-9-]{0,159}\/(?:release\.json|player\/.+)$/;
// Unity ships pre-compressed player files (player.wasm.br and so on).
const PRECOMPRESSED = Object.freeze({ '.br': 'br', '.gz': 'gzip' });
// Text/structured/wasm assets eligible for on-the-fly br/gzip compression (already-compressed media/bin formats skipped).
const COMPRESSIBLE_EXT = new Set(['.html', '.htm', '.js', '.mjs', '.css', '.json', '.map', '.webmanifest', '.xml', '.txt', '.md', '.svg', '.wasm', '.gltf']);
const COMPRESS_MIN_BYTES = 512;
const COMPRESS_CACHE_MAX_FILE = 2 * 1024 * 1024;
const COMPRESS_CACHE_MAX_BYTES = 16 * 1024 * 1024;
const STATIC_MEDIA_DIRS = new Set(['site', 'gallery', 'audio', 'fonts']);
const STATIC_MEDIA_EXT = new Set(['.webp', '.png', '.jpg', '.jpeg', '.avif', '.svg', '.woff2', '.woff', '.ttf', '.otf', '.ogg', '.opus', '.mp3', '.wav', '.m4a']);

export const MIME = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.sha256': 'text/plain; charset=utf-8',
  '.sha1': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.otf': 'font/otf',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.vrm': 'model/gltf-binary',
  '.ktx2': 'image/ktx2',
  '.bin': 'application/octet-stream',
  '.data': 'application/octet-stream',
  '.unityweb': 'application/octet-stream',
  '.zip': 'application/zip',
  '.exe': 'application/vnd.microsoft.portable-executable',
});

const SECURITY_HEADERS = Object.freeze({
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
});

export const CACHE = Object.freeze({
  html: 'no-cache, no-transform', // no-transform stops Cloudflare injecting scripts into HTML
  immutable: 'public, max-age=31536000, immutable',
  media: 'public, max-age=86400, stale-while-revalidate=604800',
  revalidate: 'no-cache',
  download: 'private, no-store',
  none: 'no-store',
  redirect: 'public, max-age=3600',
});

const iso = () => new Date().toISOString();

// ---------------------------------------------------------------- logging

class FileLog {
  constructor(file) {
    this.file = file || null;
    this.stream = null;
    this.size = 0;
    this.rotating = false;
    this.pending = [];
    if (!this.file) return;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    try { this.size = fs.statSync(this.file).size; } catch { this.size = 0; }
    this.stream = this.#open();
  }

  #open() {
    const stream = fs.createWriteStream(this.file, { flags: 'a' });
    stream.on('error', () => {});
    return stream;
  }

  write(line) {
    if (!this.file) return;
    const text = `${line}\n`;
    if (this.rotating) { this.pending.push(text); return; }
    this.stream.write(text);
    this.size += Buffer.byteLength(text);
    if (this.size >= LOG_MAX_BYTES) this.#rotate();
  }

  #rotate() {
    this.rotating = true;
    const old = this.stream;
    old.end(() => {
      try {
        fs.rmSync(`${this.file}.1`, { force: true });
        fs.renameSync(this.file, `${this.file}.1`);
      } catch { /* keep appending to the same file */ }
      this.stream = this.#open();
      this.size = 0;
      this.rotating = false;
      const queued = this.pending;
      this.pending = [];
      for (const text of queued) this.write(text.slice(0, -1));
    });
  }

  close() {
    return new Promise((resolve) => {
      if (!this.stream) return resolve();
      const stream = this.stream;
      this.stream = null;
      this.file = null;
      stream.end(resolve);
    });
  }
}

// ------------------------------------------------------- active build state

const stripBom = (text) => text.replace(/^\uFEFF/, '');

class ActiveBuild {
  constructor(deployRoot, onEvent) {
    this.statePath = path.join(deployRoot, 'state.json');
    this.buildsDir = path.join(deployRoot, 'builds');
    this.onEvent = onEvent;
    this.current = null; // { root, build }
    this.state = null; // last parsed state.json
    this.key = null;
    this.lastCheck = 0;
    this.inflight = null;
    this.lastProblem = null;
  }

  async get() {
    if (Date.now() - this.lastCheck >= STATE_REFRESH_MS && !this.inflight) {
      this.inflight = this.#refresh()
        .catch((err) => this.#problem(`state refresh failed: ${err.message}`))
        .finally(() => { this.lastCheck = Date.now(); this.inflight = null; });
    }
    if (this.inflight) await this.inflight;
    return this.current;
  }

  #problem(message) {
    if (message !== this.lastProblem) this.onEvent('warn', message);
    this.lastProblem = message;
  }

  async #refresh() {
    let st;
    try {
      st = await fsp.stat(this.statePath, { bigint: true });
    } catch (err) {
      if (err.code === 'ENOENT') { this.#problem('state.json not found; no build deployed yet'); return; }
      throw err;
    }
    const key = `${st.mtimeNs}:${st.size}:${st.ino}`;
    if (key === this.key) return;

    let parsed;
    try {
      parsed = JSON.parse(stripBom(await fsp.readFile(this.statePath, 'utf8')));
    } catch (err) {
      // Mid-write or locked for a moment; keep serving the current build and retry.
      this.#problem(`state.json unreadable (${err.code || err.name}); keeping current build`);
      return;
    }
    this.state = parsed && typeof parsed === 'object' ? parsed : {};

    const build = this.state.build;
    if (typeof build !== 'string' || !BUILD_NAME.test(build)) {
      this.key = key;
      this.#problem('state.json has no active build');
      return;
    }
    const root = path.join(this.buildsDir, build, 'dist');
    let rootStat = null;
    try { rootStat = await fsp.stat(root); } catch { rootStat = null; }
    if (!rootStat || !rootStat.isDirectory()) {
      // Never switch to a directory that is not there; retry on the next request.
      this.#problem(`active build ${build} has no dist directory; keeping current build`);
      return;
    }
    const changed = !this.current || this.current.root !== root;
    this.current = { root, build };
    this.key = key;
    this.lastProblem = null;
    if (changed) this.onEvent('info', `serving build ${build} (${String(this.state.sha || '').slice(0, 12)})`);
  }
}

class FixedBuild {
  constructor(root, sha) {
    this.current = { root, build: null };
    this.state = { sha: sha || null, deployedAt: null, previousSha: null };
  }

  async get() { return this.current; }
}

// ----------------------------------------------------------- path handling

function splitTarget(raw) {
  if (typeof raw !== 'string' || !raw.startsWith('/')) return null;
  const q = raw.indexOf('?');
  return q === -1 ? { rawPath: raw, search: '' } : { rawPath: raw.slice(0, q), search: raw.slice(q) };
}

// Returns { decoded, segments } or { error: status }.
export function parsePath(rawPath) {
  if (rawPath.length > 2048) return { error: 404 };
  if (rawPath.includes('\\') || /%5c/i.test(rawPath)) return { error: 404 };
  let decoded;
  try { decoded = decodeURIComponent(rawPath); } catch { return { error: 400 }; }
  if (!decoded.startsWith('/')) return { error: 400 };
  // Control characters, backslash and Windows-reserved characters (':' also blocks ADS like ::$DATA).
  if (/[\u0000-\u001f\u007f\\:*?"<>|]/.test(decoded)) return { error: 404 };
  const segments = decoded.slice(1).split('/');
  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    if (seg === '') {
      if (i === segments.length - 1) continue; // trailing slash = directory request
      return { error: 404 }; // empty segment ('//')
    }
    if (
      seg.startsWith('.') || // '.', '..', dotfiles
      seg.endsWith('.') || seg.endsWith(' ') || // Windows silently strips these (aliasing)
      seg.length > 255 ||
      WINDOWS_DEVICE.test(seg)
    ) return { error: 404 };
  }
  return { decoded, segments };
}

function isInside(base, candidate) {
  const rel = path.relative(base, candidate);
  if (rel === '') return true;
  return rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

function hasHiddenSegment(base, candidate) {
  const rel = path.relative(base, candidate);
  // Also catches 8.3 short-name aliases of dotfiles, because realpath returns long names.
  return rel !== '' && rel.split(path.sep).some((seg) => seg.startsWith('.'));
}

const baseRealCache = new Map();
async function realBase(base) {
  const cached = baseRealCache.get(base);
  if (cached) return cached;
  const real = await fsp.realpath(base);
  if (baseRealCache.size > 16) baseRealCache.clear();
  baseRealCache.set(base, real);
  return real;
}

// Resolves request segments to a regular file whose real path stays inside base.
export async function resolveFile(base, segments, allowIndex = true) {
  const parts = segments.filter((seg) => seg !== '');
  let baseReal;
  try { baseReal = await realBase(base); } catch { baseRealCache.delete(base); return null; }
  const candidate = path.join(baseReal, ...parts);
  if (!isInside(baseReal, candidate)) return null;
  let real;
  try { real = await fsp.realpath(candidate); } catch { return null; }
  if (!isInside(baseReal, real) || hasHiddenSegment(baseReal, real)) return null;
  let stat;
  try { stat = await fsp.stat(real); } catch { return null; }
  if (stat.isDirectory()) {
    if (!allowIndex) return null;
    return resolveFile(base, [...parts, 'index.html'], false);
  }
  if (!stat.isFile()) return null;
  return { file: real, stat };
}

// ------------------------------------------------------ conditional + range

const etagFor = (stat, enc = null) => `"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}${enc ? `-${enc}` : ''}"`;
const httpDate = (ms) => new Date(Math.floor(ms / 1000) * 1000).toUTCString();

// Bounded LRU cache of compressed buffers (keyed by file path + mtime + size + encoding).
const compressCache = new Map();
let compressCacheBytes = 0;

export function pickEncoding(req) {
  const raw = req.headers['accept-encoding'];
  if (typeof raw !== 'string' || !raw) return null;
  let br = -1;
  let gzip = -1;
  for (const part of raw.split(',')) {
    const segs = part.trim().toLowerCase().split(';');
    const token = segs[0]?.trim();
    if (!token) continue;
    let q = 1;
    for (let i = 1; i < segs.length; i += 1) {
      const m = /^q\s*=\s*([0-9.]+)$/.exec(segs[i].trim());
      if (m) {
        const v = Number(m[1]);
        if (Number.isFinite(v)) q = v;
      }
    }
    if (q <= 0) continue;
    if (token === 'br') br = Math.max(br, q);
    else if (token === 'gzip' || token === 'x-gzip') gzip = Math.max(gzip, q);
  }
  if (br > 0 && br >= gzip) return 'br';
  if (gzip > 0) return 'gzip';
  return null;
}

async function compressFile(file, stat, enc, ext) {
  const key = `${file}:${Math.floor(stat.mtimeMs)}:${stat.size}:${enc}`;
  const hit = compressCache.get(key);
  if (hit) {
    // Refresh LRU order.
    compressCache.delete(key);
    compressCache.set(key, hit);
    return hit;
  }
  const raw = await fsp.readFile(file);
  let out;
  if (enc === 'br') {
    const mode = ext === '.wasm' ? zlib.constants.BROTLI_MODE_GENERIC : zlib.constants.BROTLI_MODE_TEXT;
    out = await brotliAsync(raw, {
      params: {
        [zlib.constants.BROTLI_PARAM_QUALITY]: 5,
        [zlib.constants.BROTLI_PARAM_MODE]: mode,
        [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length,
      },
    });
  } else {
    out = await gzipAsync(raw, { level: 6 });
  }
  if (out.length <= COMPRESS_CACHE_MAX_BYTES) {
    while (compressCacheBytes + out.length > COMPRESS_CACHE_MAX_BYTES && compressCache.size > 0) {
      const oldestKey = compressCache.keys().next().value;
      const oldest = compressCache.get(oldestKey);
      compressCache.delete(oldestKey);
      compressCacheBytes -= oldest.length;
    }
    compressCache.set(key, out);
    compressCacheBytes += out.length;
  }
  return out;
}

function isNotModified(req, etag, mtimeMs) {
  const inm = req.headers['if-none-match'];
  if (inm !== undefined) {
    if (inm.trim() === '*') return true;
    const bare = etag.replace(/^W\//, '');
    return inm.split(',').map((tag) => tag.trim().replace(/^W\//, '')).includes(bare);
  }
  const ims = req.headers['if-modified-since'];
  if (ims !== undefined) {
    const since = Date.parse(ims);
    if (!Number.isNaN(since) && Math.floor(mtimeMs / 1000) * 1000 <= since) return true;
  }
  return false;
}

function ifRangeAllows(req, etag, lastModified) {
  const value = req.headers['if-range'];
  if (value === undefined) return true;
  const trimmed = value.trim();
  if (trimmed.startsWith('"')) return trimmed === etag; // strong comparison
  return trimmed === lastModified;
}

// Returns null (no/ignored range), 'unsatisfiable', or { start, end }.
export function parseRange(header, size) {
  if (typeof header !== 'string') return null;
  const match = /^\s*bytes\s*=\s*(\d*)\s*-\s*(\d*)\s*$/i.exec(header);
  if (!match) return null; // unknown unit, multiple ranges, junk: serve the full body
  const [, first, last] = match;
  if (first === '' && last === '') return null;
  let start;
  let end;
  if (first === '') {
    const suffix = Number(last);
    if (!Number.isSafeInteger(suffix)) return null;
    if (suffix === 0 || size === 0) return 'unsatisfiable';
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(first);
    if (!Number.isSafeInteger(start)) return null;
    if (last !== '') {
      const lastPos = Number(last);
      if (!Number.isSafeInteger(lastPos) || lastPos < start) return null;
      end = Math.min(lastPos, size - 1);
    } else {
      end = size - 1;
    }
    if (start >= size) return 'unsatisfiable';
  }
  return { start, end };
}

function contentDisposition(name) {
  const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

// ------------------------------------------------------------- responders

function sendBody(req, res, status, type, cache, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', cache);
  res.setHeader('Content-Length', Buffer.byteLength(body));
  res.end(req.method === 'HEAD' ? undefined : body);
}

const sendText = (req, res, status, body, cache) => sendBody(req, res, status, 'text/plain; charset=utf-8', cache, body);

// options.precompressed: a file.<ext>.br / .gz is sent as-is with Content-Encoding and
// the type of <ext>. options.cdnCache: repeat Cache-Control as Cloudflare-CDN-Cache-Control.
async function sendFile(req, res, found, options) {
  const { status = 200, cache, conditional = true, ranges = true, disposition = null, precompressed = false, cdnCache = false } = options;
  const { file, stat } = found;
  let mediaName = file.toLowerCase();
  let encoding = null;
  if (precompressed) {
    encoding = PRECOMPRESSED[path.extname(mediaName)] || null;
    if (encoding) mediaName = mediaName.slice(0, -path.extname(mediaName).length);
  }
  const ext = path.extname(mediaName);
  const type = MIME[ext] || 'application/octet-stream';
  const canCompress = status === 200 && !encoding && !disposition && COMPRESSIBLE_EXT.has(ext);
  const dynEnc = canCompress && req.headers.range === undefined && stat.size >= COMPRESS_MIN_BYTES
    && (stat.size <= COMPRESS_CACHE_MAX_FILE || req.method === 'GET')
    ? pickEncoding(req)
    : null;
  const etag = etagFor(stat, dynEnc);
  const lastModified = httpDate(stat.mtimeMs);

  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', cache);
  if (cdnCache) res.setHeader('Cloudflare-CDN-Cache-Control', cache);
  if (canCompress) res.setHeader('Vary', 'Accept-Encoding');
  if (status === 200) {
    res.setHeader('ETag', etag);
    res.setHeader('Last-Modified', lastModified);
    if (ranges && !dynEnc) res.setHeader('Accept-Ranges', 'bytes');
  }
  if (disposition) res.setHeader('Content-Disposition', disposition);

  if (conditional && status === 200 && isNotModified(req, etag, stat.mtimeMs)) {
    res.statusCode = 304;
    res.removeHeader('Content-Type');
    res.end();
    return;
  }

  if (dynEnc) {
    if (stat.size <= COMPRESS_CACHE_MAX_FILE) {
      const compressed = await compressFile(file, stat, dynEnc, ext);
      if (compressed.length < stat.size) {
        res.statusCode = 200;
        res.setHeader('Content-Encoding', dynEnc);
        res.setHeader('Content-Length', compressed.length);
        res.end(req.method === 'HEAD' ? undefined : compressed);
        return;
      }
      // Incompressible file: fall back to identity with the identity ETag.
      res.setHeader('ETag', etagFor(stat));
      if (ranges) res.setHeader('Accept-Ranges', 'bytes');
    } else if (req.method === 'GET') {
      res.statusCode = 200;
      res.setHeader('Content-Encoding', dynEnc);
      const stream = fs.createReadStream(file);
      const compressor = dynEnc === 'br'
        ? zlib.createBrotliCompress({ params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } })
        : zlib.createGzip({ level: 6 });
      try {
        await pipeline(stream, compressor, res);
      } catch {
        if (!res.destroyed) res.destroy();
      }
      return;
    }
  }

  let start = 0;
  let end = stat.size - 1;
  let code = status;
  if (ranges && status === 200 && req.headers.range !== undefined && ifRangeAllows(req, etag, lastModified)) {
    const range = parseRange(req.headers.range, stat.size);
    if (range === 'unsatisfiable') {
      res.statusCode = 416;
      res.setHeader('Content-Range', `bytes */${stat.size}`);
      res.setHeader('Content-Length', 0);
      res.setHeader('Cache-Control', CACHE.none); // never let a cache keep an error for a year
      res.removeHeader('Cloudflare-CDN-Cache-Control');
      res.removeHeader('Content-Type');
      res.end();
      return;
    }
    if (range) {
      ({ start, end } = range);
      code = 206;
      res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
    }
  }

  const length = stat.size === 0 ? 0 : end - start + 1;
  res.statusCode = code;
  if (encoding) res.setHeader('Content-Encoding', encoding);
  res.setHeader('Content-Length', length);
  if (req.method === 'HEAD' || length === 0) {
    res.end();
    return;
  }
  const stream = fs.createReadStream(file, { start, end });
  try {
    await pipeline(stream, res);
  } catch {
    // Client went away or the file vanished mid-stream; nothing more to send.
    if (!res.destroyed) res.destroy();
  }
}

// ----------------------------------------------------------------- routing

function normalizeHost(value) {
  return String(value || '').trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');
}

async function notFound(ctx, req, res, root) {
  if (root) {
    const page = await resolveFile(root, ['404.html'], false);
    if (page) {
      await sendFile(req, res, page, { status: 404, cache: CACHE.html, conditional: false, ranges: false });
      return;
    }
  }
  sendText(req, res, 404, 'not found\n', CACHE.revalidate);
}

// SP13 WebGL game at /sp13/, served from ctx.sp13Root (outside the build, like
// /downloads). Mirrors the v2 origin: allowlisted paths only, pre-compressed Unity
// files, current.json never cached, releases immutable, and every file response
// (304 too) repeats Cache-Control as Cloudflare-CDN-Cache-Control.
async function routeSp13(ctx, req, res, target, rest, root) {
  if (rest.length === 0) {
    // '/sp13' -> '/sp13/', keeping the query ('?' alone is dropped, as URL.search does).
    res.statusCode = 308;
    res.setHeader('Location', `/sp13/${target.search === '?' ? '' : target.search}`);
    res.setHeader('Cache-Control', CACHE.none);
    res.setHeader('Content-Length', 0);
    res.end();
    return;
  }
  const isRoot = rest.length === 1 && rest[0] === '';
  const relative = isRoot ? 'index.html' : rest.join('/');
  const directory = !isRoot && rest[rest.length - 1] === ''; // no directory listings or indexes below /sp13/
  if (directory || (!SP13_ROOT_FILES.has(relative) && !SP13_RELEASE_PATH.test(relative))) {
    await notFound(ctx, req, res, root);
    return;
  }
  const found = await resolveFile(ctx.sp13Root, relative.split('/'), false);
  if (!found) { await notFound(ctx, req, res, root); return; }
  let cache = CACHE.revalidate;
  let conditional = true;
  if (relative === 'current.json') {
    cache = CACHE.none;
    conditional = false; // the launcher must always see the release it points at
  } else if (rest[0] === 'releases') {
    cache = CACHE.immutable;
  }
  await sendFile(req, res, found, { cache, conditional, precompressed: true, cdnCache: true });
}

// COLDFRONT serves a generated public dist, with isolation for Workers/SAB. The
// existing path resolver guards every file; unknown assets never fall back to HTML.
async function routeColdfront(ctx, req, res, target, rest, root) {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
  if (rest.length === 0) {
    res.statusCode = 308;
    res.setHeader('Location', `/coldfront/${target.search}`);
    res.setHeader('Cache-Control', `${CACHE.none}, no-transform`);
    res.setHeader('Content-Length', 0);
    res.end();
    return;
  }
  const found = await resolveFile(ctx.coldfrontRoot, rest, true);
  if (!found) { await notFound(ctx, req, res, root); return; }
  const ext = path.extname(found.file).toLowerCase();
  // HTML and JSON (including release metadata) always revalidate. Only generated
  // assets with a hash suffix get a year; stable worker/font URLs revalidate too.
  const hashedAsset = rest[0] === 'assets' && /-[A-Za-z0-9_-]{8,}\.[^.]+$/.test(path.basename(found.file));
  const cache = ext !== '.html' && ext !== '.htm' && ext !== '.json' && hashedAsset
    ? `${CACHE.immutable}, no-transform`
    : CACHE.html;
  await sendFile(req, res, found, { cache, cdnCache: true });
}

function parsePianoMirrorUrl(raw) {
  const url = new URL(raw || DEFAULT_PIANO_MIRROR_URL);
  if (url.protocol !== 'http:') throw new Error(`invalid piano mirror protocol: ${url.protocol}`);
  if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') {
    throw new Error(`piano mirror host must be loopback: ${url.hostname}`);
  }
  return url;
}

// Strictly read-only Server-Sent Events proxy for /piano1/live -> local loopback bridge.
// Never accepts writes, never exposes device paths, and fails closed (503) when offline.
function routePianoLive(ctx, req, res) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (req.method === 'HEAD') {
    res.statusCode = 204;
    res.setHeader('Cache-Control', CACHE.none);
    res.setHeader('Content-Length', 0);
    res.end();
    return Promise.resolve();
  }
  if (ctx.closing || ctx.liveStreams.size >= PIANO_MIRROR_MAX_CLIENTS) {
    sendText(req, res, 503, 'piano live stream unavailable\n', CACHE.none);
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    let settled = false;
    let connected = false;
    const url = ctx.pianoMirrorUrl;
    const upReq = http.request({
      host: url.hostname,
      port: url.port ? Number(url.port) : 80,
      path: `${url.pathname}${url.search}`,
      method: 'GET',
      agent: false,
      headers: { Accept: 'text/event-stream' },
    });
    const entry = { upReq, res };
    ctx.liveStreams.add(entry);

    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(connectTimer);
      ctx.liveStreams.delete(entry);
      resolve();
    };

    const failOffline = () => {
      upReq.destroy();
      if (!res.headersSent) {
        sendText(req, res, 503, 'piano live stream offline\n', CACHE.none);
      } else if (!res.writableEnded) {
        res.end();
      }
      done();
    };

    const connectTimer = setTimeout(() => {
      if (!connected) failOffline();
    }, PIANO_MIRROR_CONNECT_TIMEOUT_MS);
    connectTimer.unref();

    upReq.on('response', (upRes) => {
      connected = true;
      clearTimeout(connectTimer);
      if (upRes.statusCode !== 200) {
        upRes.resume();
        failOffline();
        return;
      }
      req.socket?.setTimeout(0);
      res.socket?.setTimeout(0);
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-store, no-transform',
        'Cloudflare-CDN-Cache-Control': 'no-store',
        'X-Accel-Buffering': 'no',
        'X-Robots-Tag': 'noindex, nofollow',
      });
      if (typeof res.flushHeaders === 'function') res.flushHeaders();
      upRes.pipe(res);
      upRes.on('end', done);
      upRes.on('error', () => {
        if (!res.writableEnded) res.end();
        done();
      });
    });

    upReq.on('error', failOffline);
    res.on('close', () => {
      upReq.destroy();
      done();
    });
    upReq.end();
  });
}

async function route(ctx, req, res) {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
  if (ctx.closing) res.setHeader('Connection', 'close');

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    sendText(req, res, 405, 'method not allowed\n', CACHE.none);
    return;
  }

  const target = splitTarget(req.url);
  if (!target) { sendText(req, res, 400, 'bad request\n', CACHE.none); return; }

  if (REDIRECT_HOSTS.has(normalizeHost(req.headers.host))) {
    res.setHeader('Location', `${CANONICAL_ORIGIN}${target.rawPath}${target.search}`);
    sendText(req, res, 301, 'moved permanently\n', CACHE.redirect);
    return;
  }

  const parsed = parsePath(target.rawPath);
  if (parsed.error === 400) { sendText(req, res, 400, 'bad request\n', CACHE.none); return; }

  if (parsed.decoded === '/healthz') {
    const active = await ctx.active.get();
    if (active) sendText(req, res, 200, 'ok', CACHE.none);
    else sendText(req, res, 503, 'no-build', CACHE.none);
    return;
  }

  if (parsed.decoded === '/__deploy') {
    await ctx.active.get();
    const s = ctx.active.state || {};
    const body = { sha: s.sha ?? null, deployedAt: s.deployedAt ?? null, previousSha: s.previousSha ?? null };
    if (s.lastFailedSha) {
      body.lastFailedSha = s.lastFailedSha;
      body.lastFailedAt = s.lastFailedAt ?? null;
    }
    sendBody(req, res, 200, 'application/json; charset=utf-8', CACHE.none, `${JSON.stringify(body)}\n`);
    return;
  }

  if (parsed.decoded === '/piano1/live') {
    await routePianoLive(ctx, req, res);
    return;
  }

  const active = await ctx.active.get();
  const root = active ? active.root : null;

  if (parsed.error) { await notFound(ctx, req, res, root); return; }

  if (parsed.segments[0] === 'downloads') {
    const rest = parsed.segments.slice(1);
    const found = rest.length && rest[rest.length - 1] !== ''
      ? await resolveFile(ctx.downloadsDir, rest, false)
      : null;
    if (found) {
      await sendFile(req, res, found, {
        cache: CACHE.download,
        conditional: false,
        disposition: contentDisposition(path.basename(found.file)),
      });
      return;
    }
    // Not a published file (for example the /downloads/ page itself): the build answers.
  }

  if (parsed.segments[0] === 'sp13') {
    await routeSp13(ctx, req, res, target, parsed.segments.slice(1), root);
    return;
  }

  if (parsed.segments[0] === 'coldfront') {
    await routeColdfront(ctx, req, res, target, parsed.segments.slice(1), root);
    return;
  }

  if (!root) { sendText(req, res, 503, 'no build deployed\n', CACHE.none); return; }

  const found = await resolveFile(root, parsed.segments, true);
  if (!found) { await notFound(ctx, req, res, root); return; }

  const ext = path.extname(found.file).toLowerCase();
  let cache = CACHE.revalidate;
  if (ext === '.html' || ext === '.htm') cache = CACHE.html;
  else if (parsed.segments[0] === 'assets' && parsed.segments.length > 1) cache = CACHE.immutable;
  else if (parsed.segments.length > 1 && STATIC_MEDIA_DIRS.has(parsed.segments[0]) && STATIC_MEDIA_EXT.has(ext)) cache = CACHE.media;
  await sendFile(req, res, found, { cache });
}

function logPath(url) {
  const raw = String(url || '');
  const q = raw.indexOf('?');
  return (q === -1 ? raw : raw.slice(0, q)).slice(0, 200).replace(/[^\x21-\x7e]/g, '?');
}

// ------------------------------------------------------------------ server

export function createOriginServer(options) {
  const log = new FileLog(options.logFile);
  const event = (level, message) => log.write(`${iso()} ${level} ${message}`);
  const active = options.root
    ? new FixedBuild(path.resolve(options.root), options.sha)
    : new ActiveBuild(path.resolve(options.deployRoot), event);
  const ctx = {
    active,
    downloadsDir: path.resolve(options.downloadsDir),
    sp13Root: path.resolve(options.sp13Root ?? DEFAULT_SP13_ROOT),
    coldfrontRoot: path.resolve(options.coldfrontRoot ?? DEFAULT_COLDFRONT_ROOT),
    pianoMirrorUrl: parsePianoMirrorUrl(options.pianoMirrorUrl ?? DEFAULT_PIANO_MIRROR_URL),
    liveStreams: new Set(),
    closing: false,
  };

  const server = http.createServer(async (req, res) => {
    const started = process.hrtime.bigint();
    res.on('close', () => {
      const pathname = logPath(req.url);
      if (pathname === '/healthz') return;
      const ms = Number(process.hrtime.bigint() - started) / 1e6;
      const length = res.getHeader('content-length');
      log.write(`${iso()} req ${res.statusCode} ${req.method} ${pathname} ${length ?? '-'} ${ms.toFixed(1)}ms${res.writableFinished ? '' : ' aborted'}`);
    });
    try {
      await route(ctx, req, res);
    } catch (err) {
      event('error', `${req.method} ${logPath(req.url)}: ${err && err.stack ? err.stack : err}`);
      if (!res.headersSent) sendText(req, res, 500, 'internal error\n', CACHE.none);
      else res.destroy();
    }
  });
  // cloudflared keeps idle origin connections open for up to 90 s; outlive that.
  server.keepAliveTimeout = 120_000;
  server.headersTimeout = 125_000;

  const close = () => new Promise((resolve) => {
    if (ctx.closing) { resolve(); return; }
    ctx.closing = true;
    for (const entry of ctx.liveStreams) {
      try { entry.upReq.destroy(); } catch { /* ignore */ }
      try { entry.res.end(); } catch { /* ignore */ }
    }
    ctx.liveStreams.clear();
    event('info', 'shutting down');
    const timer = setTimeout(() => server.closeAllConnections(), SHUTDOWN_GRACE_MS);
    timer.unref();
    server.close(() => {
      clearTimeout(timer);
      log.close().then(resolve);
    });
    server.closeIdleConnections();
  });

  return { server, ctx, event, close };
}

export function parseOptions(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      port: { type: 'string' },
      'deploy-root': { type: 'string' },
      downloads: { type: 'string' },
      log: { type: 'string' },
      'no-log': { type: 'boolean', default: false },
      root: { type: 'string' },
      sha: { type: 'string' },
      'sp13-root': { type: 'string' },
      'coldfront-root': { type: 'string' },
      'piano-mirror-url': { type: 'string' },
    },
    strict: true,
  });
  const port = Number(values.port ?? process.env.DEX_SITE_PORT ?? 8088);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error(`invalid port: ${values.port}`);
  const deployRoot = path.resolve(values['deploy-root'] ?? process.env.DEX_DEPLOY_ROOT ?? DEFAULT_DEPLOY_ROOT);
  const downloadsDir = path.resolve(values.downloads ?? process.env.DEX_DOWNLOADS_DIR ?? path.join(deployRoot, 'downloads'));
  let logFile = null;
  if (!values['no-log']) logFile = values.log ? path.resolve(values.log) : (values.root ? null : path.join(deployRoot, 'logs', 'server.log'));
  // A missing SP13 root is fine: /sp13/* then answers 404.
  const sp13Root = path.resolve(values['sp13-root'] ?? process.env.DEX_SP13_ROOT ?? DEFAULT_SP13_ROOT);
  const coldfrontRoot = path.resolve(values['coldfront-root'] ?? process.env.DEX_COLDFRONT_ROOT ?? DEFAULT_COLDFRONT_ROOT);
  const pianoMirrorUrl = parsePianoMirrorUrl(values['piano-mirror-url'] ?? process.env.DEX_PIANO_MIRROR_URL ?? DEFAULT_PIANO_MIRROR_URL).toString();
  return { port, deployRoot, downloadsDir, sp13Root, coldfrontRoot, pianoMirrorUrl, logFile, root: values.root ?? null, sha: values.sha ?? null };
}

export async function main(argv = process.argv.slice(2)) {
  let options;
  try {
    options = parseOptions(argv);
  } catch (err) {
    process.stderr.write(`server: ${err.message}\n`);
    process.exit(2);
  }
  if (options.root && !fs.existsSync(options.root)) {
    process.stderr.write(`server: --root does not exist: ${options.root}\n`);
    process.exit(2);
  }

  const origin = createOriginServer(options);
  const { server, event, close } = origin;

  server.on('error', (err) => {
    process.stderr.write(`server: ${err.code || ''} ${err.message}\n`);
    event('error', `listen failed: ${err.message}`);
    process.exitCode = 1;
    close().finally(() => process.exit(1));
  });

  server.listen(options.port, LISTEN_HOST, () => {
    const { port } = server.address();
    event('info', `listening on ${LISTEN_HOST}:${port} pid ${process.pid}${options.root ? ' (fixed root)' : ''}`);
    process.stdout.write(`${JSON.stringify({ event: 'listening', host: LISTEN_HOST, port, pid: process.pid })}\n`);
  });

  const stop = (signal) => {
    event('info', `received ${signal}`);
    close().finally(() => process.exit(0));
  };
  process.on('SIGINT', () => stop('SIGINT'));
  process.on('SIGTERM', () => stop('SIGTERM'));
  process.on('SIGBREAK', () => stop('SIGBREAK'));
  process.on('uncaughtException', (err) => {
    event('error', `uncaught: ${err && err.stack ? err.stack : err}`);
    process.stderr.write(`server: uncaught ${err && err.stack ? err.stack : err}\n`);
    close().finally(() => process.exit(1));
  });
}

function isEntryPoint() {
  try {
    const invoked = fs.realpathSync.native(process.argv[1]);
    const self = fs.realpathSync.native(fileURLToPath(import.meta.url));
    return process.platform === 'win32' ? invoked.toLowerCase() === self.toLowerCase() : invoked === self;
  } catch {
    return false;
  }
}

if (isEntryPoint()) main();
