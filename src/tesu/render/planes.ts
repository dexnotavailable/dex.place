// Draws plate tiles: one instanced draw per plane. Tiles live in one R8 texture array
// (palette indices, 64 KB a tile), so the whole visible land costs a few draws and a
// small fraction of the memory RGBA plates would. The palette and the plane's haze are
// applied in the shader; sampling is exact (texelFetch): one texel per frame px at a level
// or magnified, and between levels (zoomed out) the palette-keeping reduction of the
// texels each frame px covers (render/reduce.ts), across the tile's edges into its neighbours.

import { beginCompile, type ShaderProgram } from "../../lab/engine/gl.ts";
import { TILE } from "../config.ts";
import { paletteRGBA } from "../art/palette.ts";
import { REDUCE_CONST_GLSL, REDUCE_INDEX_GLSL } from "./reduce.ts";

/**
 * (round 7, the integration) The plane's dissolve below show 1 (the near plane coming into the opening's
 * pull-back), shared by the plates and the sprites so every pixel of the plane agrees. Round 6 used an
 * ordered dither on 2 px frame cells: half-way it read as a 50% checker mesh over the lake (the critic's
 * m-pullback-180). Now the plane rises in from the frame's foot (to half its height) behind a ragged edge
 * of its own art cells (2 plane px, smooth noise at two sizes), anchored to the plane (uShowAt: its frame
 * offset and scale) so the edge never swims as the camera moves: the near rise grows up into the frame.
 * Needs uRes, uShow and uShowAt.
 */
export const SHOW_GLSL = /* glsl */ `
uint showHash(uvec2 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u;
  v ^= v >> 16u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u;
  v ^= v >> 16u;
  return v.x;
}
float showCell(vec2 c) { return float(showHash(uvec2(ivec2(c) + ivec2(1 << 20)))) / 4294967295.0; }
float showNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(showCell(i), showCell(i + vec2(1.0, 0.0)), f.x), mix(showCell(i + vec2(0.0, 1.0)), showCell(i + vec2(1.0, 1.0)), f.x), f.y);
}
bool hiddenByShow() {
  if (uShow >= 1.0) return false;
  if (uShow <= 0.0) return true;
  float yDown = uRes.y - gl_FragCoord.y;
  vec2 q = (vec2(gl_FragCoord.x, yDown) - uShowAt.xy) / max(uShowAt.z, 0.001);
  vec2 c = floor(q / 2.0);
  float n = 0.6 * showNoise(c / 7.0) + 0.4 * showNoise(c / 2.4 + 31.0);
  float v = clamp((uRes.y - yDown) / (0.5 * uRes.y), 0.0, 1.0);
  float t = 0.84 * v + 0.16 * n;
  return t >= uShow;
}
`;

const VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec4 aRect;   // x0, y0, x1, y1 in frame px (y down)
layout(location = 1) in vec4 aLayers; // this tile's layer, then its right, lower and lower-right neighbours' (-1 not painted, -2 empty)
layout(location = 2) in vec4 aArt;    // the tile's origin in its level's art px (x, y), k = frame px per art px, 0
layout(location = 3) in vec2 aOff;    // the plane's whole-px frame offset
uniform vec2 uRes;
uniform float uMirror;                // frame row to mirror about, or -1
flat out vec4 vL;
flat out vec4 vA;
flat out vec2 vOff;
const vec2 C[6] = vec2[6](vec2(0,0), vec2(1,0), vec2(1,1), vec2(0,0), vec2(1,1), vec2(0,1));
void main() {
  vec2 c = C[gl_VertexID];
  vec4 r = aRect;
  // reduced (k < 1): a frame px belongs to the tile its footprint starts in, which can lie up to a px past the quad
  if (aArt.z < 0.999) r += vec4(-1.0, -1.0, 1.0, 1.0);
  vec2 p = mix(r.xy, r.zw, c);
  if (uMirror >= 0.0) p.y = 2.0 * uMirror - p.y;
  vL = aLayers;
  vA = aArt;
  vOff = aOff;
  gl_Position = vec4(p.x / uRes.x * 2.0 - 1.0, 1.0 - p.y / uRes.y * 2.0, 0.0, 1.0);
}`;

const FS = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2DArray;
flat in vec4 vL;
flat in vec4 vA;
flat in vec2 vOff;
uniform sampler2DArray uTiles;
uniform sampler2D uPal;
uniform vec3 uHaze;
uniform float uFade;
uniform vec3 uInk;
uniform float uInkAmt;
uniform float uMirror;
uniform vec2 uRes;
uniform vec4 uGrade;                  // rgb multiply, amount
uniform float uShow;                  // (round 6) share of the plane shown: a dissolve below 1 (round 7: in clumps)
uniform vec3 uShowAt;                 // (round 7) the plane's frame offset and scale (the clumps sit on its art)
out vec4 o;
${SHOW_GLSL}
${REDUCE_CONST_GLSL}
const int T = ${TILE};
// palette index at texel t of this tile; t may run past its right / lower edge into the neighbours. -1: not painted.
int tileIdx(ivec2 t) {
  float L = vL.x;
  if (t.x >= T && t.y >= T) { L = vL.w; t -= ivec2(T); }
  else if (t.x >= T) { L = vL.y; t.x -= T; }
  else if (t.y >= T) { L = vL.z; t.y -= T; }
  if (L < -1.5) return 0;
  if (L < -0.5) return -1;
  return int(texelFetch(uTiles, ivec3(t, int(L + 0.5)), 0).r * 255.0 + 0.5);
}
vec3 palC(int i) { return texelFetch(uPal, ivec2(i, 0), 0).rgb; }
// (engine 10-18) the plate reduced onto the frame's grid (render/reduce.ts, the rule in grid.ts): 0 = clear
${REDUCE_INDEX_GLSL}
void main() {
  if (hiddenByShow()) discard;
  float row = uRes.y - gl_FragCoord.y;
  // only what stands above the waterline shows below it
  if (uMirror >= 0.0 && row < uMirror) discard;
  // the row of the plane this frame px shows (y down; mirrored about the waterline in the reflection)
  float cy = uMirror >= 0.0 ? 2.0 * uMirror - row : row;
  // (Round 3) never mirror off-screen upper-world plates (e.g. Kagami's far plain 133 H above Hoai Pho)
  // down into a lower zone's water reflection when the plane waterline sits in the upper half of the frame
  if (uMirror >= 0.0 && cy < -8.0 && uMirror < uRes.y * 0.48) discard;
  float px = floor(gl_FragCoord.x);
  float k = vA.z;
  int idx;
  if (k >= 0.999) {
    // at a level or magnified: the texel under the px's centre, as always
    vec2 uv = (vec2(px + 0.5, cy) - vOff) / k - vA.xy;
    ivec2 t = clamp(ivec2(floor(uv)), ivec2(0), ivec2(T - 1));
    idx = int(texelFetch(uTiles, ivec3(t, int(vL.x + 0.5)), 0).r * 255.0 + 0.5);
  } else {
    // reduced: the footprint anchored to the plane's art grid (whole-px offsets: a pan never changes the picture)
    vec2 a0 = (vec2(px, floor(cy)) - vOff) / k - vA.xy;
    if (a0.x < 0.0 || a0.y < 0.0 || a0.x >= float(T) || a0.y >= float(T)) discard;
    idx = reduceIdx(0, a0, a0 + 1.0 / k);
  }
  if (idx == 0) discard;
  vec3 c = palC(idx);
  c = mix(c, c * uGrade.rgb, uGrade.a);
  c = mix(c, uHaze, uFade);
  c = mix(c, uInk, uInkAmt);
  o = vec4(c, 1.0);
}`;

export interface TileQuad {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  layer: number;
  /**
   * (engine 10-18, the reduction) The tile's origin in its level's art px, k (frame px per art px), the plane's
   * whole-px offset, and the layers of its right, lower and lower-right neighbours (-1 not painted, -2 empty), which
   * a reduced footprint can reach into. Defaults: derived from the rect, no neighbours.
   */
  ax?: number;
  ay?: number;
  k?: number;
  off?: [number, number];
  right?: number;
  down?: number;
  diag?: number;
}

export interface PlaneLook {
  haze: [number, number, number];
  fade: number;
  ink: [number, number, number];
  inkAmt: number;
  /** Colour grade (time of day, a storm): multiply rgb by amount. */
  grade: [number, number, number, number];
  /**
   * (round 6) The share of the plane shown, 0..1 (default 1): below 1 it dissolves in (the near plane
   * coming into the opening's pull-back; round 7: by clumps of its art cells, SHOW_GLSL).
   */
  show?: number;
  /** (round 7) With show: the plane's frame offset x, y and scale g (render/view.ts planeXf), the clumps' anchor. */
  showAt?: [number, number, number];
}

const ZERO_OFF: [number, number] = [0, 0];
const DEFAULT_SHOW_AT: [number, number, number] = [0, 0, 1];

export class PlaneRenderer {
  readonly gl: WebGL2RenderingContext;
  readonly tiles: WebGLTexture;
  readonly layers: number;
  private pal: WebGLTexture;
  private prog: ShaderProgram;
  private vao: WebGLVertexArrayObject;
  private instBuf: WebGLBuffer;
  private inst: Float32Array;
  private maxQuads = 4096;
  private samplersBound = false;
  private lastW = -1;
  private lastH = -1;
  private lastMirror = NaN;
  private lastShow = NaN;
  private lastShowAt0 = NaN;
  private lastShowAt1 = NaN;
  private lastShowAt2 = NaN;
  drawCalls = 0;

  constructor(gl: WebGL2RenderingContext, layers: number) {
    this.gl = gl;
    this.layers = layers;
    this.prog = beginCompile(gl, VS, FS, "planes");
    this.tiles = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tiles);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.R8, TILE, TILE, layers);
    this.pal = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.pal);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, paletteRGBA());
    // Interleaved per-instance buffer (14 floats = 56 bytes/quad): cuts 4 GL bufferSubData calls/draw down to 1.
    this.inst = new Float32Array(this.maxQuads * 14);
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    this.instBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.inst.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 56, 0);
    gl.vertexAttribDivisor(0, 1);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 56, 16);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 56, 32);
    gl.vertexAttribDivisor(2, 1);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 56, 48);
    gl.vertexAttribDivisor(3, 1);
    gl.bindVertexArray(null);
  }

  /** Writes one painted tile (TILE x TILE palette indices) into a layer. */
  upload(layer: number, px: Uint8Array): void {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tiles);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, TILE, TILE, 1, gl.RED, gl.UNSIGNED_BYTE, px);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }

  /** Draws tile quads into the bound target (size w x h), optionally mirrored about a frame row. */
  draw(quads: readonly TileQuad[], look: PlaneLook, w: number, h: number, mirror: number | null = null): void {
    if (!quads.length) return;
    const gl = this.gl;
    const n = Math.min(quads.length, this.maxQuads);
    const inst = this.inst;
    for (let i = 0; i < n; i++) {
      const q = quads[i]!;
      const o = i * 14;
      inst[o] = q.x0;
      inst[o + 1] = q.y0;
      inst[o + 2] = q.x1;
      inst[o + 3] = q.y1;
      inst[o + 4] = q.layer;
      inst[o + 5] = q.right ?? -1;
      inst[o + 6] = q.down ?? -1;
      inst[o + 7] = q.diag ?? -1;
      const k = q.k ?? (q.x1 - q.x0) / TILE;
      const off = q.off ?? ZERO_OFF;
      inst[o + 8] = q.ax ?? (q.x0 - off[0]) / k;
      inst[o + 9] = q.ay ?? (q.y0 - off[1]) / k;
      inst[o + 10] = k;
      inst[o + 11] = 0;
      inst[o + 12] = off[0];
      inst[o + 13] = off[1];
    }
    gl.useProgram(this.prog.use()!);
    gl.disable(gl.BLEND);
    const u = this.prog.u;
    if (w !== this.lastW || h !== this.lastH) {
      gl.uniform2f(u.uRes!, w, h);
      this.lastW = w;
      this.lastH = h;
    }
    const mirrorV = mirror ?? -1;
    if (mirrorV !== this.lastMirror) {
      gl.uniform1f(u.uMirror!, mirrorV);
      this.lastMirror = mirrorV;
    }
    gl.uniform3fv(u.uHaze!, look.haze);
    gl.uniform1f(u.uFade!, look.fade);
    gl.uniform3fv(u.uInk!, look.ink);
    gl.uniform1f(u.uInkAmt!, look.inkAmt);
    gl.uniform4fv(u.uGrade!, look.grade);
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
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tiles);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.pal);
    if (!this.samplersBound) {
      gl.uniform1i(u.uTiles!, 0);
      gl.uniform1i(u.uPal!, 1);
      this.samplersBound = true;
    }
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst, 0, n * 14);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.drawCalls++;
  }
}
