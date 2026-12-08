// Constant pixel size on the way out (Dex 10-16: "I'd rather have the pixels be the same size, or at least portrayed
// as such, when the camera pans out for huge scenes"). One frame px is one world px at play zoom (2 screen px on a
// 1440p screen); wider than play zoom, every layer is REDUCED onto that same grid instead of point-sampled:
//
// - each frame px covers a footprint of 1/k art px a side (k = frame px per art px < 1);
// - it is opaque when its opaque texels cover half of it, or a third where the opaque part is thin (clear on both
//   sides of it: a rope or pole never drops out at the in-between scales), else clear;
// - its colour is the one covering most of it, except that a THIN colour (missing from the ring of texels just outside
//   the footprint on both sides in one direction: a line, crack, rope, thread or dot) a clear step lighter or darker
//   than the footprint's background (what covers most of it and of that ring) counts double, so 1 px lines survive at
//   every phase (at most 2 px thick) while the edges of shapes stay where they are (a stud stays a stud);
// - it is always one of the texels' own colours (palette-keeping: no blend, no blur, no new colour).
//
// Footprints are anchored to the layer's own art grid (the frame px minus the layer's whole-px offset), so a pan moves
// every layer by whole pixels with the same picture (no shimmer), whatever the camera's sub-pixel position. At k >= 1
// (an authored level, the 2x close band) nothing changes: one texel per frame px, as before.
//
// Used by the plates (planes.ts, palette indices across a tile and its neighbours), the plane sprites (sprites.ts,
// RGBA frames) and the actor layer below (her, her effects and the talisman at zoom < 1).

import { beginCompile, type ShaderProgram } from "../../lab/engine/gl.ts";
import { FULL_VS } from "../../lab/engine/shaders.ts";
import { makeTarget, type Target, type WorldRenderer } from "../../world/render/renderer.ts";
import { planeXfInto, type CamState, type PlaneXf } from "./view.ts";
import { REDUCE_BOOST, REDUCE_FEATURE, REDUCE_OPAQUE, REDUCE_OPAQUE_EDGE, actorLayerPlan, actorMapInto, type ActorMapOut } from "./grid.ts";

export { REDUCE_BOOST, REDUCE_FEATURE, REDUCE_OPAQUE, REDUCE_OPAQUE_EDGE };

/** Shared constants and luma (GLSL). */
export const REDUCE_CONST_GLSL = /* glsl */ `
const float RED_OPAQUE = ${REDUCE_OPAQUE.toFixed(6)};
const float RED_OPAQUE_EDGE = ${REDUCE_OPAQUE_EDGE.toFixed(6)};
const float RED_FEAT = ${REDUCE_FEATURE.toFixed(6)};
const float RED_BOOST = ${REDUCE_BOOST.toFixed(6)};
float redLum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
`;

/**
 * The reduction rule in GLSL, the same steps as its CPU reference (grid.ts reduceFootprint): `KEY NAME(ARGS, vec2 a0,
 * vec2 a1)` -> the picked key, or NONE when the footprint is clear. FETCH(ivec2 t) gives a texel's key, CLEAR for
 * clear, UNKNOWN (a key, or null) for a texel to leave out; LUMA(k) its luma. Needs REDUCE_CONST_GLSL.
 */
function reduceGlsl(o: { name: string; key: string; args: string; fetch: string; clear: string; unknown: string | null; none: string; luma: string }): string {
  const K = o.key;
  const skip = o.unknown ? `if (c == ${o.unknown}) continue;` : "";
  const isClr = (v: string): string => (o.unknown ? `(${v} == ${o.clear} || ${v} == ${o.unknown})` : `${v} == ${o.clear}`);
  // thin: missing from both opposite sides of the ring in one direction (rows, columns or a diagonal)
  const thin = (c: string): string =>
    `((${c} != g0 && ${c} != g1 && ${c} != g2 && ${c} != g6 && ${c} != g7 && ${c} != g8) || ` +
    `(${c} != g0 && ${c} != g3 && ${c} != g6 && ${c} != g2 && ${c} != g5 && ${c} != g8) || ` +
    `(${c} != g2 && ${c} != g6) || (${c} != g0 && ${c} != g8))`;
  const opThin =
    `((${isClr("g0")} && ${isClr("g1")} && ${isClr("g2")} && ${isClr("g6")} && ${isClr("g7")} && ${isClr("g8")}) || ` +
    `(${isClr("g0")} && ${isClr("g3")} && ${isClr("g6")} && ${isClr("g2")} && ${isClr("g5")} && ${isClr("g8")}) || ` +
    `(${isClr("g2")} && ${isClr("g6")}) || (${isClr("g0")} && ${isClr("g8")}))`;
  const rc = (c: string): string =>
    `(float(${c} == g0) + float(${c} == g1) + float(${c} == g2) + float(${c} == g3) + float(${c} == g5) + float(${c} == g6) + float(${c} == g7) + float(${c} == g8))`;
  const ringNExpr = o.unknown
    ? `float(g0 != ${o.unknown}) + float(g1 != ${o.unknown}) + float(g2 != ${o.unknown}) + float(g3 != ${o.unknown}) + float(g5 != ${o.unknown}) + float(g6 != ${o.unknown}) + float(g7 != ${o.unknown}) + float(g8 != ${o.unknown})`
    : `8.0`;
  return /* glsl */ `
${K} ${o.name}(${o.args}, vec2 a0, vec2 a1) {
  // Runtime-opaque loop bounds (gl_FragCoord.x is always >= 0.5) keep D3D11 FXC from exploding unrolling 16 x 16 loops.
  int lim16 = 16 + int(gl_FragCoord.x < -1.0);
  ${K} ks[16];
  float ws[16];
  int n = 0;
  float total = 0.0, opaque = 0.0;
  vec2 span = a1 - a0;
  bool exact = max(span.x, span.y) <= 3.0;
  vec2 b = floor(a0);
  for (int idx = 0; idx < lim16; idx++) {
    vec2 ij = vec2(float(idx & 3), float(idx >> 2));
    vec2 tc;
    float w;
    if (exact) {
      vec2 cell = b + ij;
      vec2 d = min(a1, cell + 1.0) - max(a0, cell);
      if (d.x <= 0.0 || d.y <= 0.0) continue;
      w = d.x * d.y;
      tc = cell;
    } else {
      tc = floor(a0 + (ij + 0.5) * span * 0.25);
      w = 1.0;
    }
    ${K} c = ${o.fetch.replace(/\$T/g, "ivec2(tc)")};
    ${skip}
    total += w;
    if (c != ${o.clear}) opaque += w;
    int m = -1;
    for (int q = 0; q < n; q++) {
      if (ks[q] == c) { m = q; break; }
    }
    if (m < 0 && n < 16) { ks[n] = c; ws[n] = w; n++; }
    else if (m >= 0) { ws[m] += w; }
  }
  if (total <= 0.0 || opaque <= 0.0) return ${o.none};
  // one colour all over (flat areas, the inside of a shape): nothing to decide
  if (n == 1) return ks[0];
  // the ring, 3 x 3 around it without the middle
  // (the texels just outside its span: the one before its first, its middle one, the one after its last)
  vec3 rx = vec3(floor(a0.x) - 1.0, floor((a0.x + a1.x) * 0.5), floor(a1.x - 1e-4) + 1.0);
  vec3 ry = vec3(floor(a0.y) - 1.0, floor((a0.y + a1.y) * 0.5), floor(a1.y - 1e-4) + 1.0);
  ${K} rg[8];
  const ivec2 RIX[8] = ivec2[8](ivec2(0, 0), ivec2(1, 0), ivec2(2, 0), ivec2(0, 1), ivec2(2, 1), ivec2(0, 2), ivec2(1, 2), ivec2(2, 2));
  int lim8 = 8 + int(gl_FragCoord.x < -1.0);
  for (int q8 = 0; q8 < lim8; q8++) {
    ivec2 ri = RIX[q8];
    float rxx = ri.x == 0 ? rx.x : ri.x == 1 ? rx.y : rx.z;
    float ryy = ri.y == 0 ? ry.x : ri.y == 1 ? ry.y : ry.z;
    rg[q8] = ${o.fetch.replace(/\$T/g, "ivec2(floor(vec2(rxx, ryy)))")};
  }
  ${K} g0 = rg[0], g1 = rg[1], g2 = rg[2], g3 = rg[3], g5 = rg[4], g6 = rg[5], g7 = rg[6], g8 = rg[7];
  // clear under a third (the opaque part thin) or under half (an edge)
  if (opaque < total * (${opThin} ? RED_OPAQUE : RED_OPAQUE_EDGE)) return ${o.none};
  float ringN = ${ringNExpr};
  float invTot = 1.0 / total;
  float invRing = ringN > 0.0 ? 1.0 / ringN : 0.0;
  ${K} bgK = ks[0], mnK = ${o.none};
  float bgS = -1.0, mnW = -1.0;
  int solid = 0;
  for (int q = 0; q < n; q++) {
    ${K} c = ks[q];
    float sc = ws[q] * invTot + ${rc("c")} * invRing;
    if (sc > bgS) { bgS = sc; bgK = c; }
    if (c != ${o.clear}) {
      solid++;
      if (ws[q] > mnW) { mnW = ws[q]; mnK = c; }
    }
  }
  if (solid <= 0) return ${o.none};
  if (solid == 1) return mnK;
  // A ring-only key can beat bgS only when bgS < 1.0 (any core key already scored ws/total + rc/ringN > rc/ringN).
  if (ringN > 0.0 && bgS < 1.0) {
    for (int q8 = 0; q8 < lim8; q8++) {
      ${K} c = q8 == 0 ? g0 : q8 == 1 ? g1 : q8 == 2 ? g2 : q8 == 3 ? g3 : q8 == 4 ? g5 : q8 == 5 ? g6 : q8 == 6 ? g7 : g8;
      ${skip}
      float sc = ${rc("c")} * invRing;
      if (sc > bgS) { bgS = sc; bgK = c; }
    }
  }
  float ref = bgK != ${o.clear} ? ${o.luma.replace(/\$K/g, "bgK")} : ${o.luma.replace(/\$K/g, "mnK")};
  ${K} pick = mnK;
  float ps = -1.0;
  for (int q = 0; q < n; q++) {
    ${K} c = ks[q];
    if (c == ${o.clear}) continue;
    float sc = ws[q] * (abs(${o.luma.replace(/\$K/g, "c")} - ref) > RED_FEAT && ${thin("c")} ? RED_BOOST : 1.0);
    if (sc > ps) { ps = sc; pick = c; }
  }
  return pick;
}
`;
}

/**
 * The reduction of an RGBA texture over the footprint [a0, a1) in texel units (rows as stored): exact area weights
 * when it spans at most 3 texels a side (4 touched), else a 4 x 4 grid of samples. `clearA`: clear below alpha 0.5
 * (painted frames); otherwise clear only where all four channels are 0 (a premultiplied layer with additive light).
 * Texels outside the texture are clear. Returns the picked texel, or vec4(-1) when the footprint is clear.
 * RGBA8 texels are packed into a single uint key (bit-identical, 4x fewer registers and instant integer equality).
 * Needs REDUCE_CONST_GLSL.
 */
export const REDUCE_RGBA_GLSL = /* glsl */ `
uint redPackRGBA(vec4 c) {
  uvec4 u = uvec4(c * 255.0 + 0.5);
  return u.r | (u.g << 8u) | (u.b << 16u) | (u.a << 24u);
}
vec4 redUnpackRGBA(uint k) {
  return vec4(float(k & 255u), float((k >> 8u) & 255u), float((k >> 16u) & 255u), float(k >> 24u)) * (1.0 / 255.0);
}
uint redFetchRGBA(sampler2D tex, ivec2 origin, ivec2 size, ivec2 t, bool clearA) {
  if (t.x < 0 || t.y < 0 || t.x >= size.x || t.y >= size.y) return 0u;
  vec4 c = texelFetch(tex, origin + t, 0);
  if (clearA ? c.a < 0.5 : max(max(c.r, c.g), max(c.b, c.a)) < 0.002) return 0u;
  return redPackRGBA(c);
}
${reduceGlsl({ name: "reduceRGBAKey", key: "uint", args: "sampler2D tex, ivec2 origin, ivec2 size, bool clearA", fetch: "redFetchRGBA(tex, origin, size, $T, clearA)", clear: "0u", unknown: null, none: "0u", luma: "redLum(redUnpackRGBA($K).rgb)" })}
vec4 reduceRGBASub(sampler2D tex, ivec2 origin, ivec2 size, bool clearA, vec2 a0, vec2 a1) {
  uint k = reduceRGBAKey(tex, origin, size, clearA, a0, a1);
  return k == 0u ? vec4(-1.0) : redUnpackRGBA(k);
}
vec4 reduceRGBA(sampler2D tex, ivec2 size, bool clearA, vec2 a0, vec2 a1) {
  return reduceRGBASub(tex, ivec2(0), size, clearA, a0, a1);
}`;

/**
 * The reduction of a plate (palette indices; planes.ts supplies `int tileIdx(ivec2)`, -1 for a texel not painted yet,
 * and `vec3 palC(int)`): the picked index, 0 when clear. Needs REDUCE_CONST_GLSL.
 */
export const REDUCE_INDEX_GLSL = reduceGlsl({ name: "reduceIdx", key: "int", args: "int unused", fetch: "tileIdx($T)", clear: "0", unknown: "-1", none: "0", luma: "redLum(palC($K))" });

const COMPOSITE_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform ivec2 uSize;     // the layer's size (its px = D per world px: her art px)
uniform vec2 uRes;       // the frame
uniform vec4 uMap;       // frame px -> layer px: layer = (frame px - uMap.xy) * uMap.z + uMap.w in x (grid.ts actorMap)
uniform float uPhaseY;   // the anchor phase in y
uniform float uMirror;   // frame row to mirror about, or -1
uniform vec4 uRect;      // the frame rect the layer covers (x0, y0, x1, y1), y down
out vec4 o;
${REDUCE_CONST_GLSL}
${REDUCE_RGBA_GLSL}
void main() {
  float row = uRes.y - gl_FragCoord.y;
  if (uMirror >= 0.0 && row < uMirror) discard;
  float px = floor(gl_FragCoord.x);
  float py = uMirror >= 0.0 ? floor(2.0 * uMirror - row) : floor(row);
  if (px < uRect.x || px >= uRect.z || py < uRect.y || py >= uRect.w) discard;
  float inv = uMap.z;
  vec2 a0 = (vec2(px, py) - uMap.xy) * inv + vec2(uMap.w, uPhaseY);
  // (a render target's rows are stored bottom up)
  float h = float(uSize.y);
  vec4 c = reduceRGBA(uTex, uSize, false, vec2(a0.x, h - a0.y - inv), vec2(a0.x + inv, h - a0.y));
  if (c.r < 0.0) discard;
  o = c;
}`;

/**
 * Her, her effects and the talisman where her art px would land under one px of their grid (zoom < 1; at play zoom
 * on a 1080p screen since her 0.88 size, lane C 10-19): drawn into this layer at her art density (D layer px per world
 * px, 1 layer px = 1 of her art px, so nothing of her is dropped), then reduced onto the frame with the feature-keeping
 * rule (composite), never nearest-neighbour. The reduction grid is anchored to her feet (`anchor`), so her drawing
 * keeps its pixels while she or the camera moves: she moves by whole frame px.
 */
const CLEAR_RGBA: [number, number, number, number] = [0, 0, 0, 0];

export class ActorLayer {
  private target: Target | null = null;
  private prog: ShaderProgram;
  private maxTexSize: number;
  private samplerBound = false;
  private lastSizeW = -1;
  private lastSizeH = -1;
  private lastFrameW = -1;
  private lastFrameH = -1;
  private mapBuf: ActorMapOut = { inv: 1, cx: 0, cy: 0, rect: [0, 0, 0, 0] };
  private xfBuf: PlaneXf = { s: 1, g: 1, offX: 0, offY: 0 };
  private camBuf: CamState = { cx: 0, cy: 0, zoom: 1, anchor: 0.5, horizon: 0.5, W: 1, H: 1 };
  /** The layer's world origin (whole world px) and size. */
  x0 = 0;
  y0 = 0;
  w = 0;
  h = 0;
  /** Layer px per world px, and the play plane's transform on the layer (whole-px offsets). */
  d = 1;
  xf = { s: 1, offX: 0, offY: 0 };
  private saved: [number, number] = [0, 0];

  private gl: WebGL2RenderingContext;
  private vao: WebGLVertexArrayObject;

  constructor(gl: WebGL2RenderingContext, vao: WebGLVertexArrayObject) {
    this.gl = gl;
    this.vao = vao;
    this.maxTexSize = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number);
    this.prog = beginCompile(gl, FULL_VS, COMPOSITE_FS, "tesu-actor-reduce");
  }

  /** Whether the actors go through the layer at this camera: wider than play zoom. */
  static wants(zoom: number): boolean {
    return zoom < 1 - 1e-4;
  }

  /**
   * Binds the layer for drawing (cleared clear) and returns the camera that draws the play plane into it at density d
   * (layer px per world px): its play-plane transform (this.xf) has scale d and offsets about -x0 d, -y0 d. Size,
   * density and centre from grid.ts actorLayerPlan: her art density `artD` covering the view when it fits, else the
   * density that covers the view, else (very wide) her art density centred on her; `fit`: the view covered always
   * (grid.ts actorLayerPlan).
   */
  begin(r: WorldRenderer, cam: CamState, view: { cx: number; cy: number }, her: [number, number], artD = 1, fit = false): CamState {
    const gl = this.gl;
    const plan = actorLayerPlan(cam.W, cam.H, cam.zoom, artD, this.maxTexSize, fit);
    const { w, h, d } = plan;
    if (!this.target || this.target.color.w !== w || this.target.color.h !== h) {
      if (this.target) { gl.deleteFramebuffer(this.target.fbo); gl.deleteTexture(this.target.color.tex); }
      this.target = makeTarget(gl, w, h, false);
    }
    this.w = w;
    this.h = h;
    this.d = d;
    const cx = plan.onView ? view.cx : her[0], cy = plan.onView ? view.cy : her[1];
    this.x0 = Math.floor(cx - w / (2 * d));
    this.y0 = Math.floor(cy - h / (2 * d));
    this.saved[0] = r.iw;
    this.saved[1] = r.ih;
    r.bindTarget(this.target, true, CLEAR_RGBA);
    r.iw = w;
    r.ih = h;
    const anchor = 0.5;
    const c = this.camBuf;
    c.cx = w / (2 * d) + this.x0;
    c.cy = (anchor * h) / d + this.y0;
    c.zoom = d;
    c.anchor = anchor;
    c.horizon = anchor;
    c.W = w;
    c.H = h;
    const xf = planeXfInto(c, 1, this.xfBuf);
    this.xf.s = xf.s;
    this.xf.offX = xf.offX;
    this.xf.offY = xf.offY;
    return c;
  }

  /** Ends drawing into the layer; the renderer is back on its frame size (the caller rebinds its target). */
  end(r: WorldRenderer): void {
    r.flush();
    r.iw = this.saved[0];
    r.ih = this.saved[1];
  }

  /**
   * Reduces the layer onto the bound frame target (premultiplied over). `xf`: the play plane's transform on the
   * frame (scale s, whole-px offsets); `anchor`: the world point the reduction grid is anchored to (her feet), so her
   * drawing keeps its pixels as she moves; `mirror`: a frame row to mirror about (the reflection target).
   */
  composite(frameW: number, frameH: number, xf: { s: number; offX: number; offY: number }, anchor: [number, number], mirror: number | null = null): void {
    if (!this.target) return;
    const gl = this.gl;
    const p = this.prog.use()!;
    const u = this.prog.u;
    // frame px n reads the layer's footprint [(n - off) inv + c, ...), inv = d / s, phased so that her anchor starts one
    const m = actorMapInto(this.xf, xf, this.w, this.h, anchor, this.mapBuf);
    const fx0 = m.rect[0], fy0 = m.rect[1], fx1 = m.rect[2], fy1 = m.rect[3];
    // GPU scissor culling over the exact actor/reflection rect skips 85–95% of discarded full-screen fragments.
    const r0 = mirror !== null ? Math.max(mirror, 2 * mirror - fy1) : fy0;
    const r1 = mirror !== null ? 2 * mirror - fy0 : fy1;
    const sx0 = Math.max(0, Math.floor(fx0) - 1);
    const sx1 = Math.min(frameW, Math.ceil(fx1) + 1);
    const sy0 = Math.max(0, Math.floor(frameH - r1) - 1);
    const sy1 = Math.min(frameH, Math.ceil(frameH - r0) + 1);
    if (sx1 <= sx0 || sy1 <= sy0) return;
    gl.useProgram(p);
    gl.enable(gl.BLEND);
    if (mirror !== null) {
      // Tag reflected actor texels with alpha 0.05 (distinct from sky 0.0 and land/fog > 0.08) so WATER_FS's
      // land-gap filler never clones Zhusha's boots upward into open water and never overwrites her reflection.
      gl.blendColor(0, 0, 0, 0.05);
      gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.CONSTANT_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    } else {
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.target.color.tex);
    if (!this.samplerBound) {
      gl.uniform1i(u.uTex!, 0);
      this.samplerBound = true;
    }
    if (this.w !== this.lastSizeW || this.h !== this.lastSizeH) {
      gl.uniform2i(u.uSize!, this.w, this.h);
      this.lastSizeW = this.w;
      this.lastSizeH = this.h;
    }
    if (frameW !== this.lastFrameW || frameH !== this.lastFrameH) {
      gl.uniform2f(u.uRes!, frameW, frameH);
      this.lastFrameW = frameW;
      this.lastFrameH = frameH;
    }
    gl.uniform4f(u.uMap!, xf.offX, xf.offY, m.inv, m.cx);
    gl.uniform1f(u.uPhaseY!, m.cy);
    gl.uniform1f(u.uMirror!, mirror ?? -1);
    gl.uniform4f(u.uRect!, fx0, fy0, fx1, fy1);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(sx0, sy0, sx1 - sx0, sy1 - sy0);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
    if (mirror !== null) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
}
