// Small WebGL2 helpers. Every texture is NEAREST with clamped edges: the lab
// never filters a pixel.

export interface Texture {
  tex: WebGLTexture;
  w: number;
  h: number;
}

interface ParallelShaderCompileExt {
  readonly COMPLETION_STATUS_KHR: number;
}

const parallelExtCache = new WeakMap<WebGL2RenderingContext, ParallelShaderCompileExt | null>();
const pendingPrograms = new WeakMap<WebGL2RenderingContext, ShaderProgram[]>();

function parallelExt(gl: WebGL2RenderingContext): ParallelShaderCompileExt | null {
  let ext = parallelExtCache.get(gl);
  if (ext === undefined) {
    ext = (gl.getExtension("KHR_parallel_shader_compile") as ParallelShaderCompileExt | null) ?? null;
    parallelExtCache.set(gl, ext);
  }
  return ext;
}

/**
 * A shader program compiled and linked asynchronously via KHR_parallel_shader_compile so boot
 * submits every program before querying status (zero serial main-thread GL IPC stalls). Calling
 * `use()` lazily finalizes if `waitShaders(gl)` was not awaited first.
 */
export class ShaderProgram {
  readonly gl: WebGL2RenderingContext;
  readonly prog: WebGLProgram;
  readonly name: string;
  readonly optional: boolean;
  ready = false;
  failed = false;
  u: Record<string, WebGLUniformLocation> = {};
  private vs: WebGLShader | null;
  private fs: WebGLShader | null;

  constructor(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string, name: string, optional = false) {
    this.gl = gl;
    this.name = name;
    this.optional = optional;
    const v = gl.createShader(gl.VERTEX_SHADER)!;
    gl.shaderSource(v, vsSrc);
    gl.compileShader(v);
    const f = gl.createShader(gl.FRAGMENT_SHADER)!;
    gl.shaderSource(f, fsSrc);
    gl.compileShader(f);
    const p = gl.createProgram()!;
    gl.attachShader(p, v);
    gl.attachShader(p, f);
    gl.linkProgram(p);
    this.prog = p;
    this.vs = v;
    this.fs = f;
  }

  /** Non-blocking completion check when KHR_parallel_shader_compile is available. */
  isDone(): boolean {
    if (this.ready) return true;
    const ext = parallelExt(this.gl);
    if (!ext) return false;
    return !!this.gl.getProgramParameter(this.prog, ext.COMPLETION_STATUS_KHR);
  }

  /** Finalizes status check and uniform lookup synchronously. Idempotent. */
  finalize(): WebGLProgram | null {
    if (this.ready) return this.failed ? null : this.prog;
    this.ready = true;
    const gl = this.gl;
    const v = this.vs;
    const f = this.fs;
    this.vs = null;
    this.fs = null;
    const linked = !!gl.getProgramParameter(this.prog, gl.LINK_STATUS);
    if (!linked) {
      let msg = "";
      if (v && !gl.getShaderParameter(v, gl.COMPILE_STATUS)) {
        msg = `${this.name} vertex shader: ${gl.getShaderInfoLog(v)}`;
      } else if (f && !gl.getShaderParameter(f, gl.COMPILE_STATUS)) {
        msg = `${this.name} fragment shader: ${gl.getShaderInfoLog(f)}`;
      } else {
        msg = `${this.name} link: ${gl.getProgramInfoLog(this.prog)}`;
      }
      if (v) gl.deleteShader(v);
      if (f) gl.deleteShader(f);
      gl.deleteProgram(this.prog);
      this.failed = true;
      if (this.optional) {
        console.warn(`[gl] optional shader failed (${this.name}):`, msg);
        return null;
      }
      throw new Error(msg);
    }
    if (v) gl.deleteShader(v);
    if (f) gl.deleteShader(f);
    this.u = uniforms(gl, this.prog);
    return this.prog;
  }

  /** Returns the linked program (finalizing lazily if needed), or null if an optional shader failed. */
  use(): WebGLProgram | null {
    if (!this.ready) this.finalize();
    return this.failed ? null : this.prog;
  }
}

/**
 * Starts compiling and linking a WebGL2 program without blocking on status or uniform queries.
 * Call `await waitShaders(gl)` after queuing all boot shaders to finish them in parallel.
 */
export function beginCompile(
  gl: WebGL2RenderingContext,
  vs: string,
  fs: string,
  name: string,
  opts?: { optional?: boolean },
): ShaderProgram {
  const sp = new ShaderProgram(gl, vs, fs, name, !!opts?.optional);
  let list = pendingPrograms.get(gl);
  if (!list) {
    list = [];
    pendingPrograms.set(gl, list);
  }
  list.push(sp);
  return sp;
}

/**
 * Polls KHR_parallel_shader_compile across short yields so ANGLE compiles every queued program
 * in parallel on background threads without blocking the main thread.
 */
export async function waitShaders(gl: WebGL2RenderingContext): Promise<void> {
  const list = pendingPrograms.get(gl);
  if (!list || !list.length) return;
  const todo = list.splice(0).filter((sp) => !sp.ready);
  if (!todo.length) return;
  const ext = parallelExt(gl);
  const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
  if (!ext) {
    for (const sp of todo) {
      if (!sp.ready) sp.finalize();
      await sleep(4);
    }
    return;
  }
  const deadline = performance.now() + 15000;
  let remaining = todo;
  while (remaining.length) {
    const timedOut = performance.now() >= deadline;
    const next: ShaderProgram[] = [];
    const t0 = performance.now();
    let finalized = 0;
    for (let i = 0; i < remaining.length; i++) {
      const sp = remaining[i]!;
      if (sp.ready) continue;
      if (timedOut || sp.isDone()) {
        // Bound synchronous uniform reflection per tick so finalizing a burst never exceeds frame budget.
        if (finalized > 0 && performance.now() - t0 > 4) {
          for (let j = i; j < remaining.length; j++) if (!remaining[j]!.ready) next.push(remaining[j]!);
          break;
        }
        sp.finalize();
        finalized++;
      } else {
        next.push(sp);
      }
    }
    remaining = next;
    if (remaining.length) await sleep(8);
  }
}

export function compile(gl: WebGL2RenderingContext, vs: string, fs: string, name: string): WebGLProgram {
  const make = (type: number, src: string): WebGLShader => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s);
      gl.deleteShader(s);
      throw new Error(`${name} ${type === gl.VERTEX_SHADER ? "vertex" : "fragment"} shader: ${log}`);
    }
    return s;
  };
  const p = gl.createProgram()!;
  const v = make(gl.VERTEX_SHADER, vs);
  const f = make(gl.FRAGMENT_SHADER, fs);
  gl.attachShader(p, v);
  gl.attachShader(p, f);
  gl.linkProgram(p);
  gl.deleteShader(v);
  gl.deleteShader(f);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${name} link: ${gl.getProgramInfoLog(p)}`);
  return p;
}

export function uniforms(gl: WebGL2RenderingContext, p: WebGLProgram): Record<string, WebGLUniformLocation> {
  const out: Record<string, WebGLUniformLocation> = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    if (!info) continue;
    const name = info.name.replace(/\[0\]$/, "");
    const loc = gl.getUniformLocation(p, info.name);
    if (loc) out[name] = loc;
  }
  return out;
}

export function nearestTexture(
  gl: WebGL2RenderingContext,
  src: TexImageSource | { w: number; h: number; data: Uint8Array | Uint8ClampedArray },
): Texture {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  let w: number;
  let h: number;
  if ("w" in src) {
    w = src.w;
    h = src.h;
    const data = src.data instanceof Uint8Array ? src.data : new Uint8Array(src.data.buffer, src.data.byteOffset, src.data.byteLength);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  } else {
    const s = src as { width: number; height: number };
    w = s.width;
    h = s.height;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
  }
  return { tex, w, h };
}

export function emptyTarget(gl: WebGL2RenderingContext, w: number, h: number): { fbo: WebGLFramebuffer; color: Texture } {
  const tw = Math.max(1, w), th = Math.max(1, h);
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  const fbo = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fbo, color: { tex, w: tw, h: th } };
}

/** Shared quad index buffer: 0 1 2, 0 2 3 per quad. */
export function quadIndices(gl: WebGL2RenderingContext, quads: number): WebGLBuffer {
  const idx = new Uint32Array(quads * 6);
  for (let i = 0; i < quads; i++) {
    const v = i * 4;
    idx.set([v, v + 1, v + 2, v, v + 2, v + 3], i * 6);
  }
  const b = gl.createBuffer()!;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  return b;
}
