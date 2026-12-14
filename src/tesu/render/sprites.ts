// Things that move on a background plane (a Walker wading the far shore, kites, a boat):
// animated frames drawn with their plane's transform, haze and mirror, so they parallax,
// fade and reflect exactly like the plate they stand on. Frames are painted on demand at
// the level the camera needs (or loaded from a render later) and kept as RGBA textures.

import { beginCompile, type ShaderProgram } from "../../lab/engine/gl.ts";
import { hasPainter, painter } from "../art/painter.ts";
import type { SpriteDone, SpriteJob } from "../plates/store.ts";
import { PLANES, type SpriteDef } from "../world/types.ts";
import { bobOffset, getMotionScale, setMotionScale } from "./bob.ts";
import { IMPERIAL_KITE_BOUNDS, IMPERIAL_KITE_FPS, IMPERIAL_KITE_FRAMES, paintImperialKite } from "./imperial-kite.ts";
import type { SpritePixels } from "./sprite-paint.ts";
import { SHOW_GLSL, type PlaneLook } from "./planes.ts";
import { REDUCE_CONST_GLSL, REDUCE_RGBA_GLSL } from "./reduce.ts";
import { levelFor, planeLevels, planeXf, planeXfInto, type CamState, type PlaneXf } from "./view.ts";

const VS = /* glsl */ `#version 300 es
precision highp float;
uniform vec4 uRect;     // x0, y0, x1, y1 frame px
uniform vec2 uRes;
uniform float uMirror;
uniform vec2 uSize;     // texture size
uniform float uFlip;
out vec2 vUV;
out float vS;
const vec2 C[6] = vec2[6](vec2(0,0), vec2(1,0), vec2(1,1), vec2(0,0), vec2(1,1), vec2(0,1));
void main() {
  vec2 c = C[gl_VertexID];
  vec2 p = mix(uRect.xy, uRect.zw, c);
  if (uMirror >= 0.0) p.y = 2.0 * uMirror - p.y;
  vUV = vec2(uFlip > 0.5 ? 1.0 - c.x : c.x, c.y) * uSize;
  vS = c.x;
  gl_Position = vec4(p.x / uRes.x * 2.0 - 1.0, 1.0 - p.y / uRes.y * 2.0, 0.0, 1.0);
}`;

const FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUV;
in float vS;
uniform sampler2D uTex;
uniform vec2 uSize;
uniform vec2 uOrigin;                   // sub-rect origin inside a packed sprite sheet (0,0 for standalone frames)
uniform float uReveal;
uniform float uWhite;
uniform vec3 uHaze;
uniform float uFade;
uniform vec3 uInk;
uniform float uInkAmt;
uniform float uMirror;
uniform vec2 uRes;
uniform vec4 uGrade;                  // rgb multiply, amount (the place's light, as on the planes)
uniform vec4 uRectF;                  // the drawn rect, frame px (y down), unmirrored
uniform float uCell;                  // (round 5) frame px per art cell: 2 at the catch's 2x for sky and far
uniform vec2 uFoot;                   // (round 5) haze thickening to its foot: share of its height, haze there
uniform float uFlip;
uniform float uShow;                  // (round 6) share of the plane shown: a dissolve below 1 (as on the plates; round 7: in clumps)
uniform vec3 uShowAt;                 // (round 7) the plane's frame offset and scale (render/planes.ts SHOW_GLSL)
uniform float uSolid;                 // (loop r002) a solid mass in the distance: cooler, darker haze; flat foot steps
out vec4 o;
float bayer4(vec2 p) {
  ivec2 i = ivec2(mod(floor(p), 4.0));
  int k = i.x + i.y * 4;
  const float m[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
  return (m[k] + 0.5) / 16.0;
}
${SHOW_GLSL}
${REDUCE_CONST_GLSL}
${REDUCE_RGBA_GLSL}
void main() {
  if (hiddenByShow()) discard;
  if (uMirror >= 0.0 && uRes.y - gl_FragCoord.y < uMirror) discard;
  if (vS > uReveal) discard;
  vec2 uv = vUV;
  vec2 cell = floor(vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uCell);
  if (uCell > 1.5) {
    // snapped to the frame's art cells: the texel under each cell's centre fills the cell
    vec2 f = (cell + 0.5) * uCell;
    if (uMirror >= 0.0) f.y = 2.0 * uMirror - f.y;
    vec2 k = vec2((f.x - uRectF.x) / (uRectF.z - uRectF.x), (f.y - uRectF.y) / (uRectF.w - uRectF.y));
    uv = vec2(uFlip > 0.5 ? 1.0 - k.x : k.x, k.y) * uSize;
  }
  vec4 c;
  vec2 inv = uSize / max(uRectF.zw - uRectF.xy, vec2(1.0));
  if (uCell <= 1.5 && inv.x > 1.001) {
    // (engine 10-18) drawn smaller than its own density (zoomed out between levels, or a set at a coarser level):
    // the palette-keeping reduction of the texels each frame px covers (render/reduce.ts), anchored to the drawn rect
    float row = uRes.y - gl_FragCoord.y;
    float cy = uMirror >= 0.0 ? 2.0 * uMirror - row : row;
    vec2 a0 = (vec2(floor(gl_FragCoord.x), floor(cy)) - uRectF.xy) * inv;
    if (uFlip > 0.5) a0.x = uSize.x - a0.x - inv.x;
    c = reduceRGBASub(uTex, ivec2(uOrigin), ivec2(uSize), true, a0, a0 + inv);
    if (c.r < 0.0) discard;
    uv = a0 + inv * 0.5;
  } else {
    ivec2 t = clamp(ivec2(floor(uv)), ivec2(0), ivec2(uSize) - 1);
    c = texelFetch(uTex, ivec2(uOrigin) + t, 0);
    if (c.a < 0.5) discard;
  }
  vec3 col = mix(c.rgb, c.rgb * uGrade.rgb, uGrade.a);
  float fade = uFade;
  if (uFoot.x > 0.0) {
    // the haze thickening down to its foot: one continuous falloff in fine flat steps, each
    // step's edge ordered-dithered on the cell (no strata across the legs)
    float k = clamp(1.0 - (uSize.y - uv.y) / (uSize.y * uFoot.x), 0.0, 1.0);
    float v = k * k * (3.0 - 2.0 * k) * 12.0;
    // (engine 10-18) the dither rides on the sprite (its rect's whole-px origin), not the screen: it moves with it
    vec2 dcell = floor((vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) - uRectF.xy) / max(uCell, 1.0));
    // (loop r002) a solid mass takes flat steps, no ordered dither (it read as a checker on the legs)
    float st = uSolid > 0.5 ? floor(v) / 12.0 : (floor(v) + step(bayer4(dcell), fract(v))) / 12.0;
    fade = mix(uFade, uFoot.y, st);
  }
  if (uSolid > 0.5) {
    // (loop r002) distance without turning to glass: a little less colour, and a haze cooler and darker
    // than the sky's, so the mass stays a value step below the sky instead of melting into it
    // (loop r013: the tint a touch cooler and closer to the sky's, (0.80, 0.86, 0.95) -> (0.84, 0.90, 1.0): far
    // layers cool and compress toward the haze without a value collapse; only the Walker is solid)
    float L = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(col, vec3(L), 0.22);
    col = mix(col, uHaze * vec3(0.84, 0.90, 1.0), fade);
  } else col = mix(col, uHaze, fade);
  col = mix(col, uInk, uInkAmt);
  col = mix(col, vec3(1.0), uWhite);
  o = vec4(col, 1.0);
}`;

interface Frame {
  tex: WebGLTexture;
  w: number;
  h: number;
  /** Sub-rect origin in texture px (0,0 for standalone textures; col*w, row*h for packed sheets). */
  ox?: number;
  oy?: number;
  /** Anchor offset in this frame's px (where the def's 3D point is). */
  ax: number;
  ay: number;
  /** (round 7) Its frame index and level (a stand-in drawn at its own density while another paints). */
  f?: number;
  lv?: number;
}

/** A rendered frame set (kind "frames"): files `${base}NN.webp` (or packed sheets) and `${base}manifest.json`. */
interface FrameSet {
  /** Art density of this set (1: the plane's play-zoom density; 0.5 half of it). */
  level: number;
  base: string;
}

interface SheetInfo {
  cols: number;
  rows: number;
  files: string[];
}

interface SetManifest {
  count: number;
  w: number;
  h: number;
  /** The anchor (the body's centre on the ground row) in the frame. */
  ax: number;
  ay: number;
  /** Optional packed WebP sprite sheets: eliminates per-frame HTTP churn & texture eviction. */
  sheet?: SheetInfo;
}

interface Stream {
  man: SetManifest | null;
  manLoading: boolean;
  tex: Map<number, { fr: Frame; used: number }>;
  pending: Set<number>;
  /** Packed sheet textures (sheet index -> WebGLTexture), kept GPU-resident with zero eviction. */
  sheets: Map<number, WebGLTexture>;
  /** Cached per-frame descriptors for packed sheets (avoids allocating a Frame object on every sprite every frame). */
  sheetFrames: Map<number, Frame>;
  sheetsPending: Set<number>;
  failed: boolean;
}

/** Decoded frames kept on the GPU per non-sheet set (the rest stay as small files in the browser cache). */
const STREAM_KEEP = 64;
const DEFAULT_SHOW_AT: [number, number, number] = [0, 0, 1];
const ZERO_BOB: readonly [number, number] = [0, 0];

export class SpriteRenderer {
  private streams = new Map<string, Stream>();
  private xfBuf: PlaneXf = { s: 1, g: 1, offX: 0, offY: 0 };
  private samplerBound = false;
  private lastResW = -1;
  private lastResH = -1;
  private lastMirror = NaN;
  private lastShow = NaN;
  private lastShowAt0 = NaN;
  private lastShowAt1 = NaN;
  private lastShowAt2 = NaN;
  /** Cached descending-level copies of `def.p.sets` (eliminates per-frame `.slice().sort()` allocations). */
  private sortedSets = new WeakMap<object, FrameSet[]>();
  /** Reused scratch buffers for zero-allocation per-sprite position & frame resolution inside `draw()`. */
  private posBuf = { x: 0, y: 0, frame: 0, flip: false };
  private frameResBuf = { fr: null as unknown as Frame, level: 1, pos: { x: 0, y: 0, frame: 0, flip: false }, snap: false };
  private useTick = 0;

  /**
   * A rendered frame set's frame (the Walker's wade, or modular pixel-art assets): fetched and
   * decoded on demand, with packed WebP sprite-sheet support so animated giants stay 100%
   * GPU-resident at full frame rate with zero eviction or decode stalls.
   */
  private streamed(def: SpriteDef, f: number, g: number, cell = 1): { fr: Frame; level: number } | null {
    const rawSets = def.p.sets as FrameSet[] | undefined;
    if (!rawSets?.length) return null;
    let sets = this.sortedSets.get(rawSets);
    if (!sets) {
      sets = rawSets.slice().sort((a, b) => b.level - a.level);
      this.sortedSets.set(rawSets, sets);
    }
    let set = sets[0]!;
    if (def.p.native) {
      // (r019b, the fall's hand-pixelled clouds) the set whose art px is nearest one frame cell (g / cell), so a
      // set drawn on the 2 px cells never has every other row dropped (a thin streak's barcode banding)
      const want = Math.log(g / cell);
      for (const s of sets) if (Math.abs(Math.log(s.level) - want) < Math.abs(Math.log(set.level) - want)) set = s;
    } else for (const s of sets) if (s.level >= g - 1e-3) set = s;
    let st = this.streams.get(set.base);
    if (!st) {
      st = { man: null, manLoading: false, tex: new Map(), pending: new Set(), sheets: new Map(), sheetFrames: new Map(), sheetsPending: new Set(), failed: false };
      this.streams.set(set.base, st);
    }
    const s = st;
    if (s.failed) return null;
    if (!s.man) {
      if (!s.manLoading) {
        s.manLoading = true;
        fetch(`${set.base}manifest.json`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${r.status}`)))).then(
          (m: SetManifest) => { s.man = m; },
          () => { s.failed = true; },
        );
      }
      return null;
    }
    const n = s.man.count;
    const want = ((f % n) + n) % n;

    // Fast path: packed WebP sprite sheets (zero per-frame fetches, zero eviction!)
    if (s.man.sheet) {
      const sh = s.man.sheet;
      const perSheet = sh.cols * sh.rows;
      const loadSheet = (si: number): void => {
        if (si < 0 || si >= sh.files.length || s.sheets.has(si) || s.sheetsPending.has(si)) return;
        s.sheetsPending.add(si);
        fetch(`${set.base}${sh.files[si]!}`)
          .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(`${r.status}`))))
          .then((b) => createImageBitmap(b))
          .then((bmp) => {
            const gl = this.gl;
            const tex = gl.createTexture()!;
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
            bmp.close();
            s.sheets.set(si, tex);
            s.sheetsPending.delete(si);
            this.landed++;
          })
          .catch(() => { s.sheetsPending.delete(si); });
      };
      const wantSi = Math.floor(want / perSheet);
      loadSheet(wantSi);
      // Warm all sheets in cyclic order so once loaded there is NEVER a hitch across loop boundaries
      for (let k = 1; k < sh.files.length; k++) loadSheet((wantSi + k) % sh.files.length);
      const makeFrame = (fi: number): Frame | null => {
        const cached = s.sheetFrames.get(fi);
        if (cached) return cached;
        const si = Math.floor(fi / perSheet);
        const tex = s.sheets.get(si);
        if (!tex) return null;
        const local = fi - si * perSheet;
        const col = local % sh.cols, row = Math.floor(local / sh.cols);
        const fr: Frame = { tex, w: s.man!.w, h: s.man!.h, ox: col * s.man!.w, oy: row * s.man!.h, ax: s.man!.ax, ay: s.man!.ay };
        s.sheetFrames.set(fi, fr);
        return fr;
      };
      let fr = makeFrame(want);
      if (!fr) {
        for (let d = 1; d < n && !fr; d++) fr = makeFrame(((want - d) % n + n) % n);
      }
      return fr ? { fr, level: set.level } : null;
    }

    const load = (i: number): void => {
      if (s.tex.has(i) || s.pending.has(i)) return;
      s.pending.add(i);
      fetch(`${set.base}${String(i).padStart(2, "0")}.webp`)
        .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(`${r.status}`))))
        .then((b) => createImageBitmap(b))
        .then((bmp) => {
          const gl = this.gl;
          const tex = gl.createTexture()!;
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
          bmp.close();
          s.tex.set(i, { fr: { tex, w: s.man!.w, h: s.man!.h, ax: s.man!.ax, ay: s.man!.ay }, used: this.useTick });
          s.pending.delete(i);
          this.landed++;
          if (s.tex.size > STREAM_KEEP) {
            let old = -1, oldUse = Infinity;
            for (const [k, v] of s.tex) if (v.used < oldUse && k !== want) { old = k; oldUse = v.used; }
            if (old >= 0) { gl.deleteTexture(s.tex.get(old)!.fr.tex); s.tex.delete(old); }
          }
        })
        .catch(() => { s.pending.delete(i); });
    };
    load(want);
    if (n > 1) {
      // Compact animated loops (e.g. 6-frame Hoài Phố waterwheel) warm all frames on sight for 0-stutter loop entry
      const ahead = n <= 12 ? n - 1 : 2;
      for (let k = 1; k <= ahead; k++) load((want + k) % n);
    }
    this.useTick++;
    let got = s.tex.get(want);
    if (!got) {
      for (let d = 1; d < n && !got; d++) got = s.tex.get(((want - d) % n + n) % n);
    }
    if (!got) return null;
    got.used = this.useTick;
    return { fr: got.fr, level: set.level };
  }
  private prog: ShaderProgram;
  private frames = new Map<string, Frame | null>();
  private paintedThisFrame = 0;
  /**
   * (round 7, performance) Paints a frame off the main thread (the plate workers): false when it
   * cannot. A painted sprite's frame cost the page 1-170 ms on its main thread, and every sprite in
   * view needed a new one at once whenever the camera's zoom crossed a level (the opening's
   * pull-back, the postcard): the walk's long frames were all this. Unset for deterministic captures
   * (?manual) and when there are no workers: frames are then painted here, as before.
   */
  async: ((job: SpriteJob, done: (r: SpriteDone | null) => void) => boolean) | null = null;
  private asking = new Set<string>();
  /** Number of in-flight async frames per `${def.id}|${level}` so one heavy animated sprite never floods all workers. */
  private askingDef = new Map<string, number>();
  /** State-driven sprites already pre-warmed across all frames at a level (`${def.id}|${level}|${force}`). */
  private warmed = new Set<string>();
  private noAsync = new Set<string>();
  /** A sprite's painted frames (its stand-ins while one it needs is being painted). */
  private byDef = new Map<string, Frame[]>();
  /** Frames that arrived from the workers and the frame sets since the page began (tools read it). */
  landed = 0;

  private gl: WebGL2RenderingContext;
  private vao: WebGLVertexArrayObject;

  constructor(gl: WebGL2RenderingContext, vao: WebGLVertexArrayObject) {
    this.gl = gl;
    this.vao = vao;
    this.prog = beginCompile(gl, VS, FS, "tesu-sprites");
  }

  /** Rendered frame sets drawn last frame that had nothing decoded yet (the world waits for them). */
  waiting = 0;
  private waitingNow = 0;

  newFrame(): void {
    this.paintedThisFrame = 0;
    this.waiting = this.waitingNow;
    this.waitingNow = 0;
  }

  private images = new Map<string, HTMLImageElement | null>();

  /**
   * A picture (the gallery's previews): the image fitted into p.w x p.h level-1 px without
   * cropping, resampled down like the website's smaller copies, then shown as pixels.
   */
  private imageFrame(def: SpriteDef, level: number, key: string): Frame | null {
    const src = String(def.p.src);
    let img = this.images.get(src);
    if (img === undefined) {
      const im = new Image();
      im.decoding = "async";
      this.images.set(src, null);
      im.onload = () => this.images.set(src, im);
      im.src = src;
      return null;
    }
    if (!img) return null;
    const bw = Number(def.p.w) * level, bh = Number(def.p.h) * level;
    const k = Math.min(bw / img.naturalWidth, bh / img.naturalHeight);
    const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d")!;
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(img, 0, 0, w, h);
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    const fr: Frame = { tex, w, h, ax: w / 2, ay: h };
    this.frames.set(key, fr);
    return fr;
  }

  /**
   * (engine, perf) The page does not load the world's painters (plates/worker.ts paints): the world's painted
   * sprites' bounds come from a worker at boot (main.ts, by sprite id), and a frame painted on the page (?manual,
   * no workers, a frame a worker could not paint) uses painters loaded on demand (paintSync).
   */
  static bootBounds = new Map<string, [number, number, number, number]>();
  static paintSync: ((kind: string, p: Record<string, unknown>, seed: number, f: number, level: number) => SpritePixels) | null = null;
  private static loadingPainters: Promise<void> | null = null;
  static loadPainters(): Promise<void> {
    return (SpriteRenderer.loadingPainters ??= import("./sprite-paint.ts").then((m) => { SpriteRenderer.paintSync = m.paintSpriteFrame; }));
  }

  /** A painted frame of a sprite at a level (painted now if the budget allows, else null). */
  private bounds = new Map<SpriteDef, { p: Record<string, unknown>; b: [number, number, number, number] }>();
  /** A painted sprite's bounds in level-1 px around its anchor (kept until its params change). */
  private boundsOf(def: SpriteDef): [number, number, number, number] {
    if (def.kind === "kite") return IMPERIAL_KITE_BOUNDS;
    const have = this.bounds.get(def);
    if (have && have.p === def.p) return have.b;
    // its painter here (the props', or all of them once loaded), else the boot's bounds, else no culling
    const b = hasPainter(def.kind) ? painter(def.kind).bounds({ ...def.p, frame: 0 }) : SpriteRenderer.bootBounds.get(def.id) ?? [-1e6, -1e6, 1e6, 1e6];
    this.bounds.set(def, { p: def.p, b });
    if (b[0] > -1e5 && !SpriteRenderer.bootBounds.has(def.id)) SpriteRenderer.bootBounds.set(def.id, b);
    return b;
  }

  /**
   * Pre-warms every frame (`0..frames-1`) of a compact state-driven sprite (e.g. Prize Court's
   * `champion`, `bao`, `gong`, `stands`, `glint`, `champion-hp`) at the camera's active level
   * so dramatic pose switches (`stagger`, `bow`, `out`) render immediately with zero fallback-to-0.
   */
  warm(def: SpriteDef, cam: CamState, force = false): boolean {
    if (def.kind === "frames" || def.kind === "image") return false;
    const n = Math.max(1, def.frames ?? 1);
    const rate = PLANES[def.plane].rate;
    const xf = planeXf(cam, rate);
    const snap = cam.zoom >= 1.9 && (def.plane === "sky" || def.plane === "far" || def.plane === "mid" || def.plane === "back");
    const level = levelFor(planeLevels(rate), xf.g) / (snap ? 2 : 1);
    const wk = `${def.id}|${level}|${force ? 1 : 0}`;
    if (this.warmed.has(wk)) return false;
    this.warmed.add(wk);
    for (let f = 0; f < n; f++) this.frame(def, f, level, force, true);
    return true;
  }

  private frame(def: SpriteDef, f: number, level: number, force: boolean, eager = false): Frame | null {
    const key = `${def.id}|${f}|${level}`;
    const have = this.frames.get(key);
    if (have !== undefined) return have;
    if (def.kind === "kite") return this.keep(def, key, this.upload(paintImperialKite(f, level), f, level));
    if (def.kind === "image") return this.imageFrame(def, level, key);
    if (!force && this.async && !this.noAsync.has(key)) {
      const defKey = `${def.id}|${level}`;
      if (!this.asking.has(key)) {
        // Keep at most one frame in flight per sprite+level during lazy streaming so heavy multi-frame
        // sprites (e.g. Shiraito waterfall bands) never flood workers, while explicit `warm()` queues all poses.
        if (!eager && (this.askingDef.get(defKey) ?? 0) > 0) return null;
        const ok = this.async({ key, kind: def.kind, p: def.p, seed: def.seed, frame: f, level }, (res) => {
          this.asking.delete(key);
          const rem = (this.askingDef.get(defKey) ?? 1) - 1;
          if (rem <= 0) this.askingDef.delete(defKey);
          else this.askingDef.set(defKey, rem);
          if (!res) { this.noAsync.add(key); return; }
          if (!this.frames.has(key)) this.keep(def, key, this.upload(res, f, level));
          this.landed++;
        });
        if (ok) {
          this.asking.add(key);
          this.askingDef.set(defKey, (this.askingDef.get(defKey) ?? 0) + 1);
        } else {
          this.noAsync.add(key);
        }
      }
      if (this.asking.has(key)) return null;
    }
    const paint = SpriteRenderer.paintSync;
    if (!paint) {
      // (the painters load first: the frame waits for them, as a worker's frame would)
      void SpriteRenderer.loadPainters();
      return null;
    }
    if (!force && this.paintedThisFrame >= 1) return null;
    this.paintedThisFrame++;
    return this.keep(def, key, this.upload(paint(def.kind, def.p, def.seed, f, level), f, level));
  }

  private keep(def: SpriteDef, key: string, fr: Frame): Frame {
    this.frames.set(key, fr);
    const a = this.byDef.get(def.id);
    if (a) a.push(fr);
    else this.byDef.set(def.id, [fr]);
    return fr;
  }

  private upload(px: SpritePixels | SpriteDone, f: number, level: number): Frame {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, px.w, px.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, px.rgba);
    return { tex, w: px.w, h: px.h, ax: px.ax, ay: px.ay, f, lv: level };
  }

  /**
   * (round 7) While a frame is being painted in a worker: the nearest frame of the same sprite already
   * painted, at this level first (the frame before it in its cycle), else the same frame at the level
   * nearest this one (drawn at its own density for a moment), else any.
   */
  private standIn(def: SpriteDef, f: number, level: number): Frame | null {
    const a = this.byDef.get(def.id);
    if (!a?.length) return null;
    const n = Math.max(1, def.frames ?? 1);
    let best: Frame | null = null, score = Infinity;
    for (const fr of a) {
      const back = ((f - (fr.f ?? 0)) % n + n) % n;
      const sc = (fr.lv === level ? 0 : 1000 + Math.abs(Math.log((fr.lv ?? level) / level)) * 100) + back;
      if (sc < score) { score = sc; best = fr; }
    }
    return best;
  }

  /** Where a sprite stands now (its 3D x drifts along its path). */
  /** Drift speed share (reduced motion drifts at a quarter speed; synced with bob.ts motionScale for water waves). */
  static get driftScale(): number { return getMotionScale(); }
  static set driftScale(v: number) { setMotionScale(v); }

  static position(def: SpriteDef, time: number): { x: number; y: number; frame: number; flip: boolean } {
    const out = { x: 0, y: 0, frame: 0, flip: false };
    SpriteRenderer.positionInto(def, time, out);
    return out;
  }

  private static positionInto(def: SpriteDef, time: number, out: { x: number; y: number; frame: number; flip: boolean }): void {
    if (def.frame !== undefined) {
      if (!def.bob) {
        out.x = def.x; out.y = def.y; out.frame = def.frame; out.flip = !!def.flip;
        return;
      }
      // (r025c) a sky isle floats: whole sky px, the same for its root and top
      const [dx, dy] = bobOffset(def.bob, time, PLANES[def.plane].rate, SpriteRenderer.driftScale);
      out.x = def.x + dx; out.y = def.y + dy; out.frame = def.frame; out.flip = !!def.flip;
      return;
    }
    // a rendered cycle moves only when its frame changes, so its planted feet stay planted
    if (def.stepMove && def.fps) time = Math.floor(time * def.fps) / def.fps;
    let x = def.x;
    let flip = !!def.flip;
    if (def.drift && def.path) {
      // the wind: always east, wrapping off screen, never turning round (with optional thermal vertical/lateral bob)
      const [a, b] = def.path;
      const span = Math.max(1, b - a);
      const v = (def.drift * SpriteRenderer.driftScale) / Math.max(1e-3, PLANES[def.plane].rate);
      x = a + ((((def.x - a + time * v) % span) + span) % span);
      const [bx, by] = def.bob ? bobOffset(def.bob, time, PLANES[def.plane].rate, SpriteRenderer.driftScale) : ZERO_BOB;
      out.x = x + bx; out.y = def.y + by;
      out.frame = SpriteRenderer.driftScale < 1 ? 0 : Math.floor(time * (def.fps ?? 0)) % Math.max(1, def.frames ?? 1);
      out.flip = flip;
      return;
    }
    if (def.path) {
      const [a, b] = def.path;
      const span = b - a;
      const d = (time * Math.abs(def.speed ?? 0)) % (span * 2);
      // walks one way along the shore, then back
      if (d < span) x = a + d;
      else {
        x = b - (d - span);
        flip = true;
      }
      if ((def.speed ?? 0) < 0) flip = !flip;
    }
    const [bx, by] = def.bob ? bobOffset(def.bob, time, PLANES[def.plane].rate, SpriteRenderer.driftScale) : ZERO_BOB;
    if (def.kind === "kite") {
      out.x = def.x + bx; out.y = def.y + by;
      out.frame = SpriteRenderer.driftScale < 1 ? 0 : Math.floor(time * IMPERIAL_KITE_FPS) % IMPERIAL_KITE_FRAMES;
      out.flip = !!def.flip;
      return;
    }
    out.x = x + bx; out.y = def.y + by;
    out.frame = Math.floor(time * (def.fps ?? 0)) % Math.max(1, def.frames ?? 1);
    out.flip = flip;
  }

  /** Draws the sprites of one plane (mirrored about `mirror` for the reflection target). */
  /**
   * `dry` (engine 10-18, loading): only ask for what the frame needs (frames painted, sets fetched) and count what it
   * still waits on, drawing nothing: the world loading out of sight costs no drawing.
   */
  /** Asks for these sprites' drawings in this frame without drawing them, and without counting them as waited for (a
   *  warm-up ahead of the frame: game.ts warmSpritesAhead, warmJettySprites). */
  ask(defs: readonly SpriteDef[], cam: CamState, look: PlaneLook, time: number): void {
    const w = this.waitingNow;
    this.draw(defs, cam, look, time, null, false, true);
    this.waitingNow = w;
  }

  draw(defs: readonly SpriteDef[], cam: CamState, look: PlaneLook, time: number, mirror: number | null, force = false, dry = false): void {
    if (!defs.length) return;
    const gl = this.gl;
    let bound = false;
    const u = this.prog.u;
    let lastPlane: SpriteDef["plane"] | null = null;
    let rate = 1;
    const xf = planeXfInto(cam, 1, this.xfBuf);
    let snapPlane = false;
    let baseLevel = 1;
    let lastTex: WebGLTexture | null = null;
    let lastFlip = -1, lastReveal = -1, lastFade = look.fade, lastWhite = -1, lastCell = -1, lastSolid = 0;
    let lastOx = -1, lastOy = -1, lastW = -1, lastH = -1, lastFoot0 = -1, lastFoot1 = -1;
    for (let i = 0; i < defs.length; i++) {
      const def = defs[i]!;
      if (def.hidden) continue;
      // (Round 69 W-HUNT-69-07) Region-cull Kagami's far Walker, wake & mist skirts east of Ink Palace (165 H = 15840)
      // so the Walker's chin/tendrils never photobomb Prize Court's top-left sky while staying 100% untouched west of 165 H.
      if (cam.cx > 15840 && (def.id.startsWith("walker") || def.kind === "op.wade")) continue;
      if (def.plane !== lastPlane) {
        lastPlane = def.plane;
        rate = PLANES[def.plane].rate;
        planeXfInto(cam, rate, xf);
        snapPlane = cam.zoom >= 1.9 && (def.plane === "sky" || def.plane === "far" || def.plane === "mid" || def.plane === "back");
        baseLevel = levelFor(planeLevels(rate), xf.g);
      }
      const got = this.frameFor(def, cam, rate, xf, snapPlane, baseLevel, time, mirror, force);
      if (!got || dry) continue;
      const { fr, level, pos, snap } = got;
      const k = xf.g / level;
      // (r025c) a bob lands in whole screen px on top of the sprite's resting place, so a sky isle's
      // root and top (rounded each on its own below) always move by the same px: the seam never shears
      const staticBob = !!def.bob && !def.path;
      const bx = staticBob ? Math.round((pos.x - def.x) * rate * xf.g) : 0, by = def.bob ? Math.round((pos.y - def.y) * rate * xf.g) : 0;
      const ax = (staticBob ? def.x : pos.x) * rate * xf.g + xf.offX + bx, ay = (def.bob ? def.y : pos.y) * rate * xf.g + xf.offY + by;
      const x0 = ax - (pos.flip ? fr.w - fr.ax : fr.ax) * k, y0 = ay - fr.ay * k;
      const x1 = x0 + fr.w * k, y1 = y0 + fr.h * k;
      if (x1 < 0 || x0 > cam.W) continue;
      if (mirror === null) {
        if (y1 < 0 || y0 > cam.H) continue;
      } else if (y0 >= mirror || 2 * mirror - y1 >= cam.H) {
        continue;
      }
      if (!bound) {
        this.bindFor(cam, look, mirror);
        bound = true;
      }
      if (fr.tex !== lastTex) {
        gl.bindTexture(gl.TEXTURE_2D, fr.tex);
        lastTex = fr.tex;
      }
      if (fr.w !== lastW || fr.h !== lastH) {
        gl.uniform2f(u.uSize!, fr.w, fr.h);
        lastW = fr.w; lastH = fr.h;
      }
      if (u.uOrigin) {
        const ox = fr.ox ?? 0, oy = fr.oy ?? 0;
        if (ox !== lastOx || oy !== lastOy) {
          gl.uniform2f(u.uOrigin, ox, oy);
          lastOx = ox; lastOy = oy;
        }
      }
      const flipV = pos.flip ? 1 : 0;
      if (flipV !== lastFlip) { gl.uniform1f(u.uFlip!, flipV); lastFlip = flipV; }
      const revV = def.reveal ?? 1;
      if (revV !== lastReveal) { gl.uniform1f(u.uReveal!, revV); lastReveal = revV; }
      // (a giant set deep in the distance takes its own haze; everything else its plane's)
      const fadeV = def.fade ?? look.fade;
      if (fadeV !== lastFade) { gl.uniform1f(u.uFade!, fadeV); lastFade = fadeV; }
      const whiteV = def.white ?? 0;
      if (whiteV !== lastWhite) { gl.uniform1f(u.uWhite!, whiteV); lastWhite = whiteV; }
      const rx0 = Math.round(x0), ry0 = Math.round(y0), rx1 = rx0 + Math.round(fr.w * k);
      let ry1 = ry0 + Math.round(fr.h * k);
      // (Round 68) Snap bottom-waterline sprites flush onto `mirror` in reflection passes so
      // fractional anchor rounding never leaves a 1px sky gap between base and water reflection.
      if (mirror !== null && y1 >= mirror - 1.5 && y1 <= mirror + 2.0 && ry1 < Math.ceil(mirror)) {
        ry1 = Math.ceil(mirror);
      }
      gl.uniform4f(u.uRect!, rx0, ry0, rx1, ry1);
      if (u.uRectF) gl.uniform4f(u.uRectF, rx0, ry0, rx1, ry1);
      if (u.uCell) {
        const cellV = snap ? 2 : 1;
        if (cellV !== lastCell) { gl.uniform1f(u.uCell, cellV); lastCell = cellV; }
      }
      if (u.uFoot) {
        const f0 = def.fadeFoot?.[0] ?? 0, f1 = def.fadeFoot?.[1] ?? 0;
        if (f0 !== lastFoot0 || f1 !== lastFoot1) { gl.uniform2f(u.uFoot, f0, f1); lastFoot0 = f0; lastFoot1 = f1; }
      }
      if (u.uSolid) {
        const solidV = def.solid ? 1 : 0;
        if (solidV !== lastSolid) { gl.uniform1f(u.uSolid, solidV); lastSolid = solidV; }
      }
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    if (!bound) return;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  private bindFor(cam: CamState, look: PlaneLook, mirror: number | null): void {
    const gl = this.gl;
    gl.useProgram(this.prog.use()!);
    const u = this.prog.u;
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0);
    if (!this.samplerBound) {
      gl.uniform1i(u.uTex!, 0);
      this.samplerBound = true;
    }
    if (cam.W !== this.lastResW || cam.H !== this.lastResH) {
      gl.uniform2f(u.uRes!, cam.W, cam.H);
      this.lastResW = cam.W;
      this.lastResH = cam.H;
    }
    const mirrorV = mirror ?? -1;
    if (mirrorV !== this.lastMirror) {
      gl.uniform1f(u.uMirror!, mirrorV);
      this.lastMirror = mirrorV;
    }
    gl.uniform3fv(u.uHaze!, look.haze);
    if (u.uGrade) gl.uniform4fv(u.uGrade, look.grade);
    gl.uniform1f(u.uFade!, look.fade);
    if (u.uSolid) gl.uniform1f(u.uSolid, 0);
    gl.uniform3fv(u.uInk!, look.ink);
    gl.uniform1f(u.uInkAmt!, look.inkAmt);
    const showV = look.show ?? 1;
    if (showV !== this.lastShow) {
      gl.uniform1f(u.uShow!, showV);
      this.lastShow = showV;
    }
    if (u.uShowAt) {
      const sa = look.showAt ?? DEFAULT_SHOW_AT;
      if (sa[0] !== this.lastShowAt0 || sa[1] !== this.lastShowAt1 || sa[2] !== this.lastShowAt2) {
        gl.uniform3fv(u.uShowAt, sa);
        this.lastShowAt0 = sa[0];
        this.lastShowAt1 = sa[1];
        this.lastShowAt2 = sa[2];
      }
    }
    gl.bindVertexArray(this.vao);
  }

  /** The frame a sprite shows now (asked for, painted or fetched as needed), or null (counted as waiting). */
  private frameFor(
    def: SpriteDef,
    cam: CamState,
    rate: number,
    xf: ReturnType<typeof planeXf>,
    snap: boolean,
    baseLevel: number,
    time: number,
    mirror: number | null,
    force: boolean,
  ): { fr: Frame; level: number; pos: { x: number; y: number; frame: number; flip: boolean }; snap: boolean } | null {
    {
      // (round 5; round 6: and the mid plane's, like its plates) at the catch's 2x the sky's and the far plane's sprites sit on the frame's 2 px
      // art cells like everything near (painted ones are painted at half the density for it)
      // (round 7, density: and the back plane's, as its plates)
      let level = baseLevel / (snap && def.kind !== "frames" && def.kind !== "image" ? 2 : 1);
      const pos = this.posBuf;
      SpriteRenderer.positionInto(def, time, pos);
      let fr: Frame | null;
      if (def.kind === "frames") {
        // nothing is fetched or decoded for a giant out of the frame (its reach in level-1 px)
        const reach = Number(def.p.reach ?? 700) * xf.g;
        const sx = pos.x * rate * xf.g + xf.offX;
        if (sx + reach < 0 || sx - reach > cam.W) return null;
        const got = this.streamed(def, pos.frame, xf.g, snap ? 2 : 1);
        fr = got?.fr ?? null;
        if (got) level = got.level;
        else this.waitingNow++;
      } else if (def.kind === "image") {
        // a picture is fetched only once it comes near the frame (the hall's art, far from the start)
        const sx = pos.x * rate * xf.g + xf.offX, sy = pos.y * rate * xf.g + xf.offY;
        const pw = Number(def.p.w) * xf.g, ph = Number(def.p.h) * xf.g;
        if (sx + pw < -cam.W * 0.5 || sx - pw > cam.W * 1.5 || sy < -cam.H * 0.5 || sy - ph > cam.H * 1.5) return null;
        fr = this.frame(def, pos.frame, level, force);
      } else {
        // a painted sprite well off the frame is not painted at all (its painter's bounds, a
        // quarter-frame margin): many small animated sprites cost nothing until they come near
        const [bx0, by0, bx1, by1] = this.boundsOf(def);
        const g = xf.g, ax = pos.x * rate * g + xf.offX, ay = pos.y * rate * g + xf.offY;
        const sx0 = pos.flip ? ax - bx1 * g : ax + bx0 * g, sx1 = pos.flip ? ax - bx0 * g : ax + bx1 * g;
        const mx = cam.W * 0.25, my = cam.H * 0.25;
        if (sx1 < -mx || sx0 > cam.W + mx) return null;
        if (mirror === null) {
          if (ay + by1 * g < -my || ay + by0 * g > cam.H + my) return null;
        } else if (ay + by0 * g >= mirror + 8 || ay + by1 * g <= 2 * mirror - cam.H - my) {
          return null;
        }
        fr = this.frame(def, pos.frame, level, force);
        if (!fr) {
          if (force || !this.async) fr = this.frame(def, 0, level, true);
          else {
            // (round 7 + R22/R23) Hold the nearest preceding painted pose (`standIn`) before falling back to
            // frame 0, without queuing a second duplicate worker job alongside `pos.frame`.
            fr = this.standIn(def, pos.frame, level) ?? this.frames.get(`${def.id}|0|${level}`) ?? null;
            if (!fr) this.waitingNow++;
            else if (fr.lv !== undefined) level = fr.lv;
          }
        }
      }
      if (!fr) return null;
      const out = this.frameResBuf;
      out.fr = fr;
      out.level = level;
      out.pos = pos;
      out.snap = snap;
      return out;
    }
  }
}
