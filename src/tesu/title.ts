// Titles (GDK 3.9, Dex's notes: titles appear suddenly; big titles dead centre, written
// into the landscape). Big titles (TESU, SHANSHUI ...) and place names slam in on the hit,
// all at once, bold, then hold and fade; the build-up lives in the music and the camera
// before them. A big title sits IN the depth stack (drawn after a background plane, so the
// nearer planes pass in front of it, like a word written into the land), dead centre and
// big; place names lie over everything, small, lower left on desktop and upper-left safe sky
// on touch / compact mobile screens (clear of touch buttons). The face is the title lane's Tesu Display
// (src/title-font): drawn at whole-number scales into a small canvas each frame it shows
// and laid over the frame. Scarlet over daytime skies, paper white at night.

import { beginCompile, type ShaderProgram } from "../lab/engine/gl.ts";
import { drawTitle, layoutTitle, loadTitleFont, TITLE_BIG, TITLE_COLOR_DAY, TITLE_COLOR_NIGHT, TITLE_PLACE, type TitleFont, type TitlePreset } from "../title-font/index.ts";

const VS = /* glsl */ `#version 300 es
precision highp float;
uniform vec4 uRect;
uniform vec2 uRes;
out vec2 vUV;
const vec2 C[6] = vec2[6](vec2(0,0), vec2(1,0), vec2(1,1), vec2(0,0), vec2(1,1), vec2(0,1));
void main() {
  vec2 c = C[gl_VertexID];
  vec2 p = mix(uRect.xy, uRect.zw, c);
  vUV = c;
  gl_Position = vec4(p.x / uRes.x * 2.0 - 1.0, 1.0 - p.y / uRes.y * 2.0, 0.0, 1.0);
}`;

const FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uTex;
uniform vec2 uSize;
uniform float uHalo;
uniform float uStep;
out vec4 o;
vec4 tap(ivec2 p) {
  if (p.x < 0 || p.y < 0 || p.x >= int(uSize.x) || p.y >= int(uSize.y)) return vec4(0.0);
  return texelFetch(uTex, p, 0);
}
void main() {
  ivec2 t = ivec2(floor(vUV * uSize));
  vec4 c = tap(t);
  if (c.a >= 0.01) {
    o = vec4(c.rgb * c.a, c.a);
    return;
  }
  if (uHalo < 0.5) discard;
  int st = max(1, int(uStep + 0.5));
  float aOut = max(max(tap(t + ivec2(-st, 0)).a, tap(t + ivec2(st, 0)).a),
                   max(tap(t + ivec2(0, -st)).a, tap(t + ivec2(0, st)).a));
  float aDiag = max(max(tap(t + ivec2(-st, -st)).a, tap(t + ivec2(st, -st)).a),
                    max(tap(t + ivec2(-st, st)).a, tap(t + ivec2(st, st)).a));
  float aDrop = max(tap(t + ivec2(-st, -st)).a,
                    max(tap(t + ivec2(-st, -2 * st)).a * 0.72, tap(t + ivec2(-2 * st, -2 * st)).a * 0.65));
  float ha = max(max(aOut * 0.88, aDiag * 0.62), aDrop * 0.92);
  if (ha < 0.01) discard;
  vec3 ink = vec3(0.086, 0.071, 0.118);
  o = vec4(ink * ha, ha);
}`;

/** Slightly brighter sunlit imperial scarlet for daytime biome place banners so crimson separates cleanly over dark cliff foliage. */
export const TITLE_COLOR_PLACE_DAY = "#e23858";

/** Returns pixel-aligned dark-ink halo config for a title card (biome arrivals get crisp halo; Opening TESU stays pure). */
export function titleHaloSpec(big: boolean, placeBig: boolean, scale: number): { halo: boolean; step: number; pad: number } {
  const halo = !big || placeBig;
  if (!halo) return { halo: false, step: 0, pad: 0 };
  const step = big ? Math.max(1, Math.min(2, Math.round(scale * 0.4))) : Math.max(1, scale);
  return { halo: true, step, pad: step };
}

/** A title's letters the font lacks (tone marks, accents) become their base letters. */
function forFont(font: TitleFont, text: string): string {
  let out = "";
  for (const ch of text.toUpperCase()) {
    if (ch === " " || font.metrics.glyphs[ch]) out += ch;
    else out += ch.normalize("NFD").replace(/\p{M}/gu, "");
  }
  return out;
}

interface Card {
  text: string;
  big: boolean;
  t: number;
  night: boolean;
  /** The plane a big title is written after (nearer planes pass in front). */
  after: string;
  /** The most of the frame's width it may span (its moment's clear sky). */
  maxFrac: number;
  /** Its timing (the preset, or the moment's own: TESU holds two bars of Track 1). */
  preset: TitlePreset;
  /** Fades in over this long (reduced motion: no flash, a 0.3 s fade); 0 slams in. */
  fadeIn: number;
  /** True for big region titles triggered by place entry (clear when leaving that place). */
  placeBig?: boolean;
}

/** Keeps only title cards that belong to the current place (opening / ride big titles stay unless explicitly cleared). */
export function pruneTitleCards<T extends { text: string; big: boolean; placeBig?: boolean }>(
  cards: readonly T[],
  keep?: string,
  keepBig?: string,
): T[] {
  return cards.filter((c) => {
    if (!c.big) return keep !== undefined && c.text === keep;
    if (c.placeBig) return keepBig !== undefined && c.text === keepBig;
    return true;
  });
}

/**
 * Computes integer scale and frame-pixel `[x0, y0]` placement for a big landscape title.
 * - `TESU` (`after === "mid"`): sits majestically in the sunlit upper cumulus clearing centered over
 *   the Great Walker, safely clear above the Walker's bonsai crown and safely west of Bell Palace.
 * - Region arrivals (`YUEMEN` / `SHANSHUI`, `after === "back"` & `maxFrac <= 0.65`): float cleanly
 *   in the upper sky band between aqueducts / karst spires.
 */
export function bigTitleLayout(
  W: number,
  H: number,
  layWidth: number,
  cap: number,
  up: number,
  after: string,
  maxFrac: number,
): { scale: number; x0: number; y0: number } {
  const highSkyBig = after === "back" && maxFrac <= 0.65;
  const widestHero = after === "mid";
  const byH = Math.max(4, Math.round(H / (highSkyBig ? 124 : widestHero ? 122 : 100)));
  const scale = Math.max(1, Math.min(byH, Math.floor((W * maxFrac) / Math.max(1, layWidth))));
  const w = Math.max(1, layWidth * scale);
  const cxFrac = widestHero && W / Math.max(1, H) >= 1.45 ? 0.455 : 0.5;
  const x0 = Math.round(W * cxFrac - w / 2);
  const y0 = highSkyBig
    ? Math.max(18, Math.round(H * 0.188 - (cap * scale) / 2) - up * scale)
    : widestHero
      ? Math.max(24, Math.round(H * 0.252 - (cap * scale) / 2) - up * scale)
      : Math.round((H - cap * scale) / 2) - up * scale;
  return { scale, x0, y0 };
}

export class Titles {
  private prog: ShaderProgram;
  private cards: Card[] = [];
  private font: TitleFont | null = null;
  /** The title face is in (the opening set waits for it). */
  readonly ready: Promise<boolean>;
  private canvas = document.createElement("canvas");
  private tex: WebGLTexture;
  reducedMotion = false;

  private gl: WebGL2RenderingContext;
  private vao: WebGLVertexArrayObject;

  constructor(gl: WebGL2RenderingContext, vao: WebGLVertexArrayObject) {
    this.gl = gl;
    this.vao = vao;
    this.prog = beginCompile(gl, VS, FS, "tesu-title");
    this.tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.ready = loadTitleFont().then((f) => { this.font = f; return true; }, (e: unknown) => { console.warn("title font", e); return false; });
  }

  /** A big title (TESU, SHANSHUI ...) or a place name, slamming in now (replaces any prior card so titles never stack). */
  show(text: string, big: boolean, night = false, after = "mid", maxFrac = 0.9, timing?: { hold: number; out: number; fadeIn?: number }, placeBig = false): void {
    this.cards = [];
    const base = big ? TITLE_BIG : TITLE_PLACE;
    const preset = timing ? { ...base, hold: timing.hold, out: timing.out } : base;
    this.cards.push({ text, big, t: 0, night, after: big ? after : "overlay", maxFrac: big ? maxFrac : 0.6, preset, fadeIn: timing?.fadeIn ?? 0, placeBig: big && placeBig });
  }

  /** Clears every active title card immediately (used on biome warps / spawns outside the opening). */
  clear(): void {
    this.cards = [];
  }

  /** Clears any active place card (small or place-triggered big) that no longer matches the current zone. */
  clearPlace(keep?: string, keepBig?: string): void {
    this.cards = pruneTitleCards(this.cards, keep, keepBig);
  }

  /** Sets a card's own time (the opening locks TESU to the music's clock). */
  setTime(big: boolean, t: number): void {
    for (const c of this.cards) if (c.big === big) c.t = t;
  }

  get showing(): boolean {
    return this.cards.length > 0;
  }

  update(dt: number): void {
    for (const c of this.cards) c.t += dt;
    this.cards = this.cards.filter((c) => c.t < c.preset.hold + c.preset.out);
  }

  /**
   * Draws the cards that belong at this point of the frame: `layer` is a plane id (big titles
   * written after it) or "overlay" (on top of everything).
   */
  draw(W: number, H: number, layer = "overlay"): void {
    if (!this.cards.length || !this.font) return;
    const gl = this.gl;
    const prog = this.prog.use()!;
    const u = this.prog.u;
    const font = this.font;
    for (const c of this.cards) {
      if (c.after !== layer) continue;
      const text = forFont(font, c.text);
      const lay = layoutTitle(font, text, c.big ? 2 : 1);
      const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
      const compact = !c.big && (coarse || W < 700 || (typeof window !== "undefined" && (window.innerWidth < 700 || window.innerHeight < 520)));
      const cap = font.metrics.cap, desc = font.metrics.descent;
      // accents (HOÀI PHỐ) rise above the cap line: the card makes room, the caps stay put
      const up = lay.letters.reduce((m, L) => Math.max(m, L.glyph.up ?? 0), 0);
      const maxFrac = compact ? (W < 540 ? 0.62 : 0.42) : c.maxFrac;
      let scale: number, x0: number, y0: number;
      if (c.big) {
        ({ scale, x0, y0 } = bigTitleLayout(W, H, lay.width, cap, up, c.after, maxFrac));
      } else {
        const byH = compact && W < 540 ? 1 : Math.max(2, Math.round((H * 2) / 860));
        scale = Math.max(1, Math.min(byH, Math.floor((W * maxFrac) / Math.max(1, lay.width))));
        x0 = compact
          ? Math.round(Math.max(W < 540 ? 16 : 24, W * (W < 540 ? 0.05 : 0.035)))
          : Math.round(W * 0.045);
        y0 = compact
          ? Math.round(Math.max(20, H * (W < 540 ? 0.032 : 0.038)))
          : Math.round(H * 0.945 - (up + cap + desc) * scale);
      }
      const { halo, step, pad } = titleHaloSpec(c.big, !!c.placeBig, scale);
      const w = Math.max(1, lay.width * scale) + (halo ? pad * 3 : 0);
      const h = (up + cap + desc) * scale + (halo ? pad * 3 : 0);
      const cv = this.canvas;
      if (cv.width !== w || cv.height !== h) {
        cv.width = w;
        cv.height = h;
      }
      const g = cv.getContext("2d")!;
      g.clearRect(0, 0, w, h);
      g.globalAlpha = c.fadeIn > 0 ? Math.min(1, c.t / c.fadeIn) : 1;
      const color = c.night ? TITLE_COLOR_NIGHT : !c.big ? TITLE_COLOR_PLACE_DAY : TITLE_COLOR_DAY;
      drawTitle(g, font, text, pad, pad + (up + cap) * scale, {
        scale, color, tracking: c.big ? 2 : 1,
        time: c.t, preset: c.preset, reducedMotion: this.reducedMotion,
      });
      g.globalAlpha = 1;
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cv);
      gl.useProgram(prog);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform2f(u.uRes!, W, H);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.uniform1i(u.uTex!, 0);
      gl.uniform2f(u.uSize!, w, h);
      gl.uniform1f(u.uHalo!, halo ? 1 : 0);
      gl.uniform1f(u.uStep!, step);
      gl.uniform4f(u.uRect!, x0 - pad, y0 - pad, x0 - pad + w, y0 - pad + h);
      gl.bindVertexArray(this.vao);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  }
}
