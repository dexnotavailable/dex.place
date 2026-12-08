// World renderer: the lab's sprite + VFX renderer (same shaders, same lighting
// model, same whole-pixel rules), resized to the world view from config.ts and
// extended for the world:
//
// - one GL context shared with the backdrop engine; everything lands in one
//   world target (FRAME, config.ts), which the presenter shows (presenter.ts);
// - a draw transform: zoom about a focus for the close-up overlay, and a
//   mirror about a waterline for the reflection pass;
// - an overlay target for the close-up path: during combat zoom the world is
//   upscaled, and the player and her effects are drawn again from the 144 px
//   close-up bake at native pixel size on top.
//
// API-compatible with src/lab/engine/renderer.ts where the lab's Player and
// Vfx call it (sprite, vfx, rect, box, flush, dim, texture, flatNormal, iw,
// ih, camX, camY), so they draw through it unchanged.

import { beginCompile, nearestTexture, quadIndices, type ShaderProgram, type Texture } from "../../lab/engine/gl.ts";
import { DIM_FS, FULL_VS, FX_SPRITE_FS, FX_SPRITE_VS, MAX_LIGHTS, SPRITE_FS, SPRITE_VS, VFX_FS, VFX_VS } from "../../lab/engine/shaders.ts";
import type { Lighting, PointLight, RGB, SpriteDraw, SpriteSheet, VfxQuad } from "../../lab/engine/renderer.ts";
import { FRAME, frameWidthFor } from "../config.ts";
import { Presenter, type PresentOpts } from "./presenter.ts";

export type { Lighting, PointLight, RGB, SpriteDraw, VfxQuad };
export { VFX_TYPE } from "../../lab/engine/renderer.ts";

export interface Target {
  fbo: WebGLFramebuffer;
  color: Texture;
}

const SPRITE_FLOATS = 12;
const VFX_FLOATS = 28;
/** Per effect quad (one instance): its rect, its atlas corners, shift, lo, hi, opacity / rows. */
const FX_FLOATS = 24;
const MAX_QUADS = 4096;

/**
 * (qdust 10-21 r2) One quad of a sprite effect (src/tesu/fx): atlas columns [sx, sx + sw) at transform x (art px), its
 * drawn rows [vy, vy + vh) (atlas rows, already shifted: a column moved s rows down shows its source row v - s there) at
 * transform y, its source rows [y0, y1). Per atlas column centre c: shift = round(s0 + s1 c + s2 c^2); source rows above
 * lo0 + lo1 c + lo2 c^2 gone (loBand rows under it thinning in); drawn rows from hi0 + hi1 c + hi2 c^2 down hidden (hiBand
 * rows over it thinning out); opacity clamp(op0 + op1 c) x opacity, a dither, or a clumpy noise fixed to the texels
 * (dissolve).
 * Its edges land where the transform puts them, so quads side by side meet with no seam under any zoom.
 */
export interface FxQuad {
  sheet: SpriteSheet;
  sx: number; sw: number; vy: number; vh: number;
  x: number; y: number;
  flip: boolean;
  y0: number; y1: number;
  s0: number; s1: number; s2: number;
  lo0: number; lo1: number; lo2: number; loBand: number;
  hi0: number; hi1: number; hi2: number; hiBand: number;
  op0: number; op1: number;
  /** The whole effect's opacity (a fade), times op. */
  opacity: number;
  dissolve: boolean;
}

export function makeTarget(gl: WebGL2RenderingContext, w: number, h: number, linear = false): Target {
  const tw = Math.max(1, w), th = Math.max(1, h);
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  const filt = linear ? gl.LINEAR : gl.NEAREST;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filt);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filt);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  const fbo = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fbo, color: { tex, w: tw, h: th } };
}

/** World-to-target transform: screen = (world - cam) * z + off, optionally mirrored about y = mirror. */
interface Xf {
  z: number;
  fx: number;
  fy: number;
  mirror: number | null;
}

export class WorldRenderer {
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGL2RenderingContext;
  /** Kept for lab code that reads it; the world has one view size. */
  mode: "near" | "far" = "near";
  /** The frame's size; its width follows the window's shape (config.ts FRAME_W), see layout(). */
  iw: number = FRAME.w;
  ih: number = FRAME.h;
  /**
   * Whole-number presentation (Tesu): the frame's size follows the window so it is always
   * shown at an integer scale of at least 1x, with its height kept as close as that allows
   * to FRAME_TARGET_H. The old world keeps its fixed 864-tall frame (false).
   */
  integerFrames = false;
  frameTargetH = FRAME.h;
  /** Called after the frame's width changes (targets already rebuilt), so others can follow. */
  onFrame: (() => void) | null = null;
  camX = 0;
  camY = 0;
  lightCount = 0;
  drawCalls = 0;
  readonly presenter: Presenter;
  /** The world target (sampled LINEAR by the presenter only; everything else uses texelFetch). */
  main: Target;
  /** Close-up overlay (transparent, same size), drawn over the zoomed world. */
  over: Target;
  private current: Target;

  private spriteProg: ShaderProgram;
  private vfxProg: ShaderProgram;
  private fxProg: ShaderProgram;
  private fxVao: WebGLVertexArrayObject;
  private fxBuf: WebGLBuffer;
  private fxData = new Float32Array(MAX_QUADS * FX_FLOATS);
  private fxCount = 0;
  private fxRes: [number, number] = [0, 0];
  private fxBound = false;
  private dimProg: ShaderProgram;
  private spriteVao: WebGLVertexArrayObject;
  private spriteBuf: WebGLBuffer;
  private vfxVao: WebGLVertexArrayObject;
  private vfxBuf: WebGLBuffer;
  readonly emptyVao: WebGLVertexArrayObject;
  private spriteData = new Float32Array(MAX_QUADS * 4 * SPRITE_FLOATS);
  private vfxData = new Float32Array(MAX_QUADS * 4 * VFX_FLOATS);
  private spriteCount = 0;
  private vfxCount = 0;
  private pending: "sprite" | "vfx" | "fx" | null = null;
  private sheet: SpriteDraw["sheet"] | null = null;
  private lights0 = new Float32Array(MAX_LIGHTS * 4);
  private lights1 = new Float32Array(MAX_LIGHTS * 4);
  private lighting: Lighting | null = null;
  private lightList: PointLight[] = [];
  readonly flatNormal: Texture;
  readonly white: Texture;
  private xf: Xf = { z: 1, fx: 0, fy: 0, mirror: null };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext("webgl2", {
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      powerPreference: "high-performance",
    });
    if (!gl) throw new Error("WebGL2 is not available");
    this.gl = gl;
    this.spriteProg = beginCompile(gl, SPRITE_VS, SPRITE_FS, "sprite");
    this.vfxProg = beginCompile(gl, VFX_VS, VFX_FS, "vfx");
    this.dimProg = beginCompile(gl, FULL_VS, DIM_FS, "dim");
    this.fxProg = beginCompile(gl, FX_SPRITE_VS, FX_SPRITE_FS, "fx sprite");

    const idx = quadIndices(gl, MAX_QUADS);
    this.spriteVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.spriteVao);
    this.spriteBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.spriteData.byteLength, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
    const sStride = SPRITE_FLOATS * 4;
    for (const [loc, size, off] of [[0, 2, 0], [1, 2, 2], [2, 4, 4], [3, 4, 8]] as const) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, sStride, off * 4);
    }
    this.vfxVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vfxVao);
    this.vfxBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vfxBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.vfxData.byteLength, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
    const vStride = VFX_FLOATS * 4;
    for (const [loc, size, off] of [[0, 2, 0], [1, 2, 2], [2, 4, 4], [3, 4, 8], [4, 4, 12], [5, 4, 16], [6, 4, 20], [7, 4, 24]] as const) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, vStride, off * 4);
    }
    this.fxVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.fxVao);
    this.fxBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf);
    for (let loc = 0; loc < 6; loc++) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, FX_FLOATS * 4, loc * 16);
      gl.vertexAttribDivisor(loc, 1);
    }
    this.emptyVao = gl.createVertexArray()!;
    gl.bindVertexArray(null);

    this.flatNormal = nearestTexture(gl, { w: 1, h: 1, data: new Uint8Array([128, 128, 255, 255]) });
    this.white = nearestTexture(gl, { w: 1, h: 1, data: new Uint8Array([255, 255, 255, 255]) });
    this.main = makeTarget(gl, this.iw, this.ih, true);
    this.over = makeTarget(gl, this.iw, this.ih, true);
    this.current = this.main;
    this.presenter = new Presenter(gl, this.emptyVao);
  }

  /** Kept for lab code; the world always has one size. */
  get out(): { x: number; y: number; scale: number } {
    const r = this.presenter.rect;
    return { x: r.x, y: r.y, scale: r.scale };
  }

  texture(src: TexImageSource | { w: number; h: number; data: Uint8Array | Uint8ClampedArray }): Texture {
    return nearestTexture(this.gl, src);
  }

  /**
   * Fits the frame to the window: the frame's width follows the canvas's shape (so the view
   * extends sideways instead of leaving black side borders), then the presenter places it.
   */
  layout(): void {
    const cw = this.canvas.width, ch = this.canvas.height;
    if (this.integerFrames && cw > 0 && ch > 0) {
      const [w, h, k] = this.frameFor(cw, ch);
      this.setFrameSize(w, h);
      this.presenter.layout(cw, ch, k);
      return;
    }
    if (cw > 0 && ch > 0) this.setFrameWidth(frameWidthFor(cw / ch));
    this.presenter.layout(cw, ch);
  }

  /**
   * The frame a canvas of cw x ch device px gets with whole-number presentation, and its scale: the
   * whole-number scale that brings the frame's height nearest the target.
   */
  frameFor(cw: number, ch: number): [number, number, number] {
    let k = 1, best = Infinity;
    for (let i = 1; i <= 8; i++) {
      const d = Math.abs(ch / i - this.frameTargetH);
      if (d < best) { best = d; k = i; }
    }
    return [Math.max(1, Math.floor(cw / k)), Math.max(1, Math.floor(ch / k)), k];
  }

  /** Rebuilds the targets at a new frame size (both dimensions; whole-number presentation). */
  setFrameSize(w: number, h: number): void {
    if (w === this.iw && h === this.ih) return;
    this.flush();
    const gl = this.gl;
    for (const t of [this.main, this.over]) {
      gl.deleteFramebuffer(t.fbo);
      gl.deleteTexture(t.color.tex);
    }
    FRAME.w = w;
    FRAME.h = h;
    this.iw = w;
    this.ih = h;
    this.main = makeTarget(gl, w, h, true);
    this.over = makeTarget(gl, w, h, true);
    this.current = this.main;
    this.onFrame?.();
  }

  /** Rebuilds the world and close-up targets at a new frame width (a window-shape change, never per frame). */
  setFrameWidth(w: number): void {
    if (w === this.iw) return;
    this.flush();
    const gl = this.gl;
    for (const t of [this.main, this.over]) {
      gl.deleteFramebuffer(t.fbo);
      gl.deleteTexture(t.color.tex);
    }
    FRAME.w = w;
    this.iw = w;
    this.main = makeTarget(gl, w, this.ih, true);
    this.over = makeTarget(gl, w, this.ih, true);
    this.current = this.main;
    this.onFrame?.();
  }

  /** Binds a target for drawing (the backdrop engine draws into the same one). */
  bindTarget(t: Target, clear: boolean, clearColour: [number, number, number, number] = [0, 0, 0, 1]): void {
    this.flush();
    const gl = this.gl;
    this.current = t;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
    gl.viewport(0, 0, t.color.w, t.color.h);
    gl.disable(gl.SCISSOR_TEST);
    if (clear) {
      gl.clearColor(...clearColour);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
  }

  /** Transform for the following draws: zoom z about the low-res focus, and/or mirror about screen row m. */
  setTransform(z = 1, focus: [number, number] = [0, 0], mirror: number | null = null, keepLights = false): void {
    this.flush();
    this.xf = { z, fx: focus[0], fy: focus[1], mirror };
    if (this.lighting && !keepLights) this.uploadLights();
  }

  /** Starts the world pass: camera, lighting and effect lights. Does not clear (the backdrop is already there). */
  begin(camX: number, camY: number, lighting: Lighting, lights: PointLight[]): void {
    this.camX = Math.round(camX);
    this.camY = Math.round(camY);
    this.drawCalls = 0;
    this.lighting = lighting;
    this.lightList = lights;
    const gl = this.gl;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.SCISSOR_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.uploadLights();
  }

  /** Change the lighting and effect lights mid-pass (flushes what was drawn under the old ones). */
  relight(lighting: Lighting, lights: PointLight[]): void {
    this.flush();
    this.lighting = lighting;
    this.lightList = lights;
    this.uploadLights();
  }

  private sx(x: number): number {
    const { z, fx } = this.xf;
    return z === 1 ? x : Math.round((x - fx) * z + fx);
  }

  private sy(y: number): number {
    const { z, fy, mirror } = this.xf;
    const v = z === 1 ? y : Math.round((y - fy) * z + fy);
    return mirror === null ? v : 2 * mirror - v;
  }

  private uploadLights(): void {
    const L = this.lighting!;
    const gl = this.gl;
    const { z } = this.xf;
    const scored = this.lightList
      .map((l) => {
        const lx = this.sx(Math.round(l.x) - this.camX);
        const ly = this.sy(Math.round(l.y) - this.camY);
        const rad = l.radius * z;
        return { l, lx, ly, rad };
      })
      .filter(({ l, lx, ly, rad }) => l.intensity > 0.01 && lx >= -rad && lx <= this.iw + rad && ly >= -rad && ly <= this.ih + rad)
      .sort((a, b) => b.l.intensity * b.l.radius - a.l.intensity * a.l.radius)
      .slice(0, MAX_LIGHTS);
    this.lightCount = scored.length;
    this.lights0.fill(0);
    this.lights1.fill(0);
    scored.forEach(({ l, lx, ly, rad }, i) => {
      this.lights0.set([lx, ly, l.height * z, rad], i * 4);
      this.lights1.set([l.colour[0], l.colour[1], l.colour[2], l.intensity], i * 4);
    });
    gl.useProgram(this.spriteProg.use()!);
    const u = this.spriteProg.u;
    gl.uniform2f(u.uRes!, this.iw, this.ih);
    gl.uniform1i(u.uAlbedo!, 0);
    gl.uniform1i(u.uNormal!, 1);
    gl.uniform3fv(u.uAmbient!, L.ambient);
    const kd = L.keyDir;
    const kl = Math.hypot(kd[0], kd[1], kd[2]) || 1;
    // mirrored: the key light comes from below in the reflection
    const my = this.xf.mirror === null ? 1 : -1;
    gl.uniform3f(u.uKeyDir!, kd[0] / kl, (my * kd[1]) / kl, kd[2] / kl);
    gl.uniform3fv(u.uKeyCol!, L.keyColour);
    gl.uniform3fv(u.uRimCol!, L.rimColour);
    const rl = Math.hypot(L.rimDir[0], L.rimDir[1]) || 1;
    gl.uniform2f(u.uRimDir!, L.rimDir[0] / rl, (my * L.rimDir[1]) / rl);
    gl.uniform4f(u.uRim!, L.rimIntensity, L.rimBoost, L.rimPointGain, L.rimThreshold);
    gl.uniform3f(u.uTone!, L.lightRoom, L.lightTint, L.lightCap);
    gl.uniform1f(u.uBands!, L.bands);
    gl.uniform1i(u.uCount!, this.lightCount);
    if (u.uL0) gl.uniform4fv(u.uL0, this.lights0);
    if (u.uL1) gl.uniform4fv(u.uL1, this.lights1);
    gl.useProgram(this.vfxProg.use()!);
    gl.uniform2f(this.vfxProg.u.uRes!, this.iw, this.ih);
  }

  /** Multiplies everything drawn so far by `mul` (a real darken, no dither). */
  dim(mul: RGB): void {
    this.flush();
    const gl = this.gl;
    gl.useProgram(this.dimProg.use()!);
    gl.uniform3fv(this.dimProg.u.uMul!, mul);
    gl.bindVertexArray(this.emptyVao);
    gl.blendFunc(gl.DST_COLOR, gl.ZERO);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.drawCalls++;
  }

  /**
   * Multiply a world-space rect by `mul` (a true darken, not dithered): contact shadows. Each
   * rect is one scissored full-frame draw, so keep them few and whole-pixel. Rects go through the
   * current setTransform (the zoomed actor passes), like sprites and rects do; at z 1 it is a no-op.
   */
  shade(rects: readonly [number, number, number, number, number][], n = rects.length): void {
    if (!n) return;
    this.flush();
    const gl = this.gl;
    gl.useProgram(this.dimProg.use()!);
    const uMul = this.dimProg.u.uMul!;
    gl.bindVertexArray(this.emptyVao);
    gl.blendFunc(gl.DST_COLOR, gl.ZERO);
    gl.enable(gl.SCISSOR_TEST);
    const z = this.xf.z;
    for (let i = 0; i < n; i++) {
      const [x, y, w, h, m] = rects[i]!;
      const rw = Math.max(1, Math.round(w * z)), rh = Math.max(1, Math.round(h * z));
      const sx = this.sx(Math.round(x) - this.camX);
      let sy = this.sy(Math.round(y) - this.camY);
      if (this.xf.mirror !== null) sy -= rh;
      const x0 = Math.max(0, sx), y0 = Math.max(0, sy), x1 = Math.min(this.iw, sx + rw), y1 = Math.min(this.ih, sy + rh);
      if (x1 <= x0 || y1 <= y0) continue;
      gl.scissor(x0, this.ih - y1, x1 - x0, y1 - y0);
      gl.uniform3f(uMul, m, m, m);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.drawCalls++;
    }
    gl.disable(gl.SCISSOR_TEST);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  sprite(d: SpriteDraw): void {
    if (this.pending !== "sprite" || this.sheet !== d.sheet || this.spriteCount >= MAX_QUADS) {
      this.flush();
      this.pending = "sprite";
      this.sheet = d.sheet;
    }
    const bx = d.screen ? Math.round(d.x) : Math.round(d.x) - this.camX;
    const by = d.screen ? Math.round(d.y) : Math.round(d.y) - this.camY;
    const z = d.screen ? 1 : this.xf.z;
    const mir = !d.screen && this.xf.mirror !== null;
    let x0 = d.screen ? bx : this.sx(bx);
    let y0 = d.screen ? by : this.sy(by);
    const tile = !!d.tile && !d.screen;
    let x1 = tile ? this.sx(bx + d.sw) : x0 + d.sw * z;
    let y1 = tile ? this.sy(by + d.sh) : d.screen || !mir ? y0 + d.sh * z : y0 - d.sh * z;
    let u0 = d.sx;
    let u1 = d.sx + d.sw;
    if (d.flip) [u0, u1] = [u1, u0];
    let v0 = d.sy;
    let v1 = d.sy + d.sh;
    const t = d.tint ?? [0, 0, 0, 0];
    const flip = d.flip ? -1 : 1;
    const lit = d.lit ?? 1;
    const op = d.opacity ?? 1;
    const k = d.sheet.keyInfluence;
    const a = this.spriteData;
    let o = this.spriteCount * 4 * SPRITE_FLOATS;
    const put = (x: number, y: number, u: number, v: number): void => {
      a[o++] = x; a[o++] = y; a[o++] = u; a[o++] = v;
      a[o++] = t[0]; a[o++] = t[1]; a[o++] = t[2]; a[o++] = t[3];
      a[o++] = flip; a[o++] = lit; a[o++] = k; a[o++] = op;
    };
    if (d.rot) {
      const px = d.pivot ? (d.screen ? Math.round(d.pivot[0]) : this.sx(Math.round(d.pivot[0]) - this.camX)) : (x0 + x1) * 0.5;
      const py = d.pivot ? (d.screen ? Math.round(d.pivot[1]) : this.sy(Math.round(d.pivot[1]) - this.camY)) : (y0 + y1) * 0.5;
      const ang = mir ? -d.rot : d.rot;
      const c = Math.cos(ang), s = Math.sin(ang);
      const rc = (x: number, y: number): [number, number] => {
        const dx = x - px, dy = y - py;
        return [px + dx * c - dy * s, py + dx * s + dy * c];
      };
      const p0 = rc(x0, y0), p1 = rc(x1, y0), p2 = rc(x1, y1), p3 = rc(x0, y1);
      const minX = Math.min(p0[0], p1[0], p2[0], p3[0]), maxX = Math.max(p0[0], p1[0], p2[0], p3[0]);
      const minY = Math.min(p0[1], p1[1], p2[1], p3[1]), maxY = Math.max(p0[1], p1[1], p2[1], p3[1]);
      if (minX > this.iw || minY > this.ih || maxX < 0 || maxY < 0) return;
      put(p0[0], p0[1], u0, v0);
      put(p1[0], p1[1], u1, v0);
      put(p2[0], p2[1], u1, v1);
      put(p3[0], p3[1], u0, v1);
      this.spriteCount++;
      return;
    }
    if (y1 < y0) [y0, y1] = [y1, y0];
    if (x0 > this.iw || y0 > this.ih || x1 < 0 || y1 < 0) return;
    if (mir) [v0, v1] = [v1, v0];
    x0 = Math.round(x0); x1 = Math.round(x1);
    put(x0, y0, u0, v0);
    put(x1, y0, u1, v0);
    put(x1, y1, u1, v1);
    put(x0, y1, u0, v1);
    this.spriteCount++;
  }

  /** (qdust 10-21 r2) One quad of a sprite effect through the effects' program (FxQuad). */
  fxQuad(d: FxQuad): void {
    if (this.pending !== "fx" || this.sheet !== d.sheet || this.fxCount >= MAX_QUADS) {
      this.flush();
      this.pending = "fx";
      this.sheet = d.sheet;
    }
    const bx = Math.round(d.x) - this.camX;
    const by = Math.round(d.y) - this.camY;
    const x0 = this.sx(bx), x1 = this.sx(bx + d.sw);
    let y0 = this.sy(by), y1 = this.sy(by + d.vh);
    if (y1 < y0) [y0, y1] = [y1, y0];
    if (x0 > this.iw || y0 > this.ih || x1 < 0 || y1 < 0 || x1 <= x0 || y1 <= y0) return;
    let u0 = d.sx, u1 = d.sx + d.sw;
    if (d.flip) [u0, u1] = [u1, u0];
    let v0 = d.vy, v1 = d.vy + d.vh;
    if (this.xf.mirror !== null) [v0, v1] = [v1, v0];
    const a = this.fxData;
    let o = this.fxCount * FX_FLOATS;
    a[o++] = x0; a[o++] = y0; a[o++] = x1; a[o++] = y1;
    a[o++] = u0; a[o++] = v0; a[o++] = u1; a[o++] = v1;
    a[o++] = d.s0; a[o++] = d.s1; a[o++] = d.s2; a[o++] = Math.max(1e-3, d.opacity) * (d.dissolve ? -1 : 1);
    a[o++] = d.lo0; a[o++] = d.lo1; a[o++] = d.lo2; a[o++] = d.loBand;
    a[o++] = d.hi0; a[o++] = d.hi1; a[o++] = d.hi2; a[o++] = d.hiBand;
    a[o++] = d.op0; a[o++] = d.op1; a[o++] = d.y0; a[o] = d.y1;
    this.fxCount++;
  }

  vfx(q: VfxQuad): void {
    if (this.pending !== "vfx" || this.vfxCount >= MAX_QUADS) {
      this.flush();
      this.pending = "vfx";
    }
    const z = q.screen ? 1 : this.xf.z;
    const mir = !q.screen && this.xf.mirror !== null;
    const cx = q.screen ? Math.round(q.x) : this.sx(Math.round(q.x) - this.camX);
    const cy = q.screen ? Math.round(q.y) : this.sy(Math.round(q.y) - this.camY);
    const rot = mir ? -q.rot : q.rot;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const qsx = q.sx * z;
    const qsy = q.sy * z * (mir ? -1 : 1);
    const [ex0, ey0, ex1, ey1] = q.ext;
    const a = this.vfxData;
    let o = this.vfxCount * 4 * VFX_FLOATS;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const corners: [number, number][] = [[ex0, ey0], [ex1, ey0], [ex1, ey1], [ex0, ey1]];
    const start = o;
    for (const [lx, ly] of corners) {
      const px = lx * qsx;
      const py = ly * qsy;
      const x = cx + px * c - py * s;
      const y = cy + px * s + py * c;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      a[o++] = x; a[o++] = y; a[o++] = lx; a[o++] = ly;
      a[o++] = q.type; a[o++] = q.t; a[o++] = q.seed; a[o++] = q.over;
      a.set(q.p0, o); o += 4;
      a.set(q.p1, o); o += 4;
      a[o++] = q.core[0]; a[o++] = q.core[1]; a[o++] = q.core[2]; a[o++] = 1;
      a[o++] = q.main[0]; a[o++] = q.main[1]; a[o++] = q.main[2]; a[o++] = 1;
      a[o++] = q.edge[0]; a[o++] = q.edge[1]; a[o++] = q.edge[2]; a[o++] = 1;
    }
    if (maxX < 0 || maxY < 0 || minX > this.iw || minY > this.ih) {
      a.fill(0, start, o);
      return;
    }
    this.vfxCount++;
  }

  /** Solid pixel rect (particles, debug boxes, tiny UI). Integer pixels only. */
  rect(x: number, y: number, w: number, h: number, colour: RGB, over = 1, opacity = 1, screen = false): void {
    this.vfx({
      type: 0, t: 0, seed: 0, over,
      p0: [opacity, 0, 0, 0], p1: [0, 0, 0, 0],
      core: colour, main: colour, edge: colour,
      x: Math.round(x), y: Math.round(y), rot: 0, sx: 1, sy: 1, ext: [0, 0, Math.max(1, Math.round(w)), Math.max(1, Math.round(h))], screen,
    });
  }

  /** 1px outline box (debug). */
  box(x: number, y: number, w: number, h: number, colour: RGB, screen = false): void {
    const X = Math.round(x), Y = Math.round(y), W = Math.max(1, Math.round(w)), H = Math.max(1, Math.round(h));
    this.rect(X, Y, W, 1, colour, 1, 1, screen);
    this.rect(X, Y + H - 1, W, 1, colour, 1, 1, screen);
    this.rect(X, Y, 1, H, colour, 1, 1, screen);
    this.rect(X + W - 1, Y, 1, H, colour, 1, 1, screen);
  }

  flush(): void {
    const gl = this.gl;
    if (this.pending === "sprite" && this.spriteCount > 0 && this.sheet) {
      gl.useProgram(this.spriteProg.use()!);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.sheet.albedo.tex);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.sheet.normal.tex);
      gl.bindVertexArray(this.spriteVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.spriteData, 0, this.spriteCount * 4 * SPRITE_FLOATS);
      gl.drawElements(gl.TRIANGLES, this.spriteCount * 6, gl.UNSIGNED_INT, 0);
      this.drawCalls++;
    } else if (this.pending === "vfx" && this.vfxCount > 0) {
      gl.useProgram(this.vfxProg.use()!);
      gl.bindVertexArray(this.vfxVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vfxBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.vfxData, 0, this.vfxCount * 4 * VFX_FLOATS);
      gl.drawElements(gl.TRIANGLES, this.vfxCount * 6, gl.UNSIGNED_INT, 0);
      this.drawCalls++;
    } else if (this.pending === "fx" && this.fxCount > 0 && this.sheet) {
      gl.useProgram(this.fxProg.use()!);
      const fxU = this.fxProg.u;
      if (!this.fxBound) {
        gl.uniform1i(fxU.uAlbedo!, 0);
        this.fxBound = true;
      }
      // (the frame's size only when it changed: a flush is a handful of GL calls, effects flush often)
      if (this.fxRes[0] !== this.iw || this.fxRes[1] !== this.ih) {
        gl.uniform2f(fxU.uRes!, this.iw, this.ih);
        this.fxRes = [this.iw, this.ih];
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.sheet.albedo.tex);
      gl.bindVertexArray(this.fxVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf);
      // fresh storage each time (sized to what is drawn): never waits on the GPU still drawing the last batch from it
      gl.bufferData(gl.ARRAY_BUFFER, this.fxData.subarray(0, this.fxCount * FX_FLOATS), gl.STREAM_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.fxCount);
      this.drawCalls++;
    }
    this.spriteCount = 0;
    this.vfxCount = 0;
    this.fxCount = 0;
    this.pending = null;
  }

  /** Shows the world target (and the close-up overlay when used) on the canvas. */
  present(o: PresentOpts): void {
    this.flush();
    this.presenter.draw(this.main, o.overlay ? this.over : null, this.canvas.width, this.canvas.height, o);
    this.drawCalls++;
    this.current = this.main;
  }

  get target(): Target {
    return this.current;
  }
}
