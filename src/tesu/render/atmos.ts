// The sky, the still water and the mist: the three things in Tesu that are not plates.
//
// Still water is the old site's best idea, kept and generalised for a moving, zooming
// camera: every plane is drawn into a reflection target mirrored about its OWN waterline
// (so far shores meet the water higher up the frame), the sky mirrored about the horizon,
// her and the play plane about the play waterline; the water then reads that target at
// its own pixel plus a whole-pixel ripple shear. Each frame row of the lake is a depth
// (a perspective ground plane), so ripples, glints and haze are sized by distance and
// stay put on the water while the camera pans or pulls back.
//
// Everything is stepped and ordered-dithered: no smooth gradients on screen.

import { beginCompile, type ShaderProgram } from "../../lab/engine/gl.ts";
import { FULL_VS } from "../../lab/engine/shaders.ts";
import type { Water } from "../world/types.ts";
import { getMotionScale } from "./bob.ts";
import { planeXf, rowOf, type CamState } from "./view.ts";

const LIB = /* glsl */ `
float bayer4(vec2 p) {
  ivec2 i = ivec2(mod(floor(p), 4.0));
  int k = i.x + i.y * 4;
  const float m[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
  return (m[k] + 0.5) / 16.0;
}
float hash2(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash2(i), b = hash2(i + vec2(1, 0)), c = hash2(i + vec2(0, 1)), d = hash2(i + vec2(1, 1));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
// quantise v (0..1) into n steps, dithering the edge of each step
float stepd(float v, float n, vec2 p) {
  float x = v * n;
  float fl = floor(x);
  return (fl + step(bayer4(p), fract(x))) / n;
}
`;

const SKY_FS = /* glsl */ `#version 300 es
precision highp float;
${LIB}
uniform vec2 uRes;
uniform float uHz;        // horizon row
uniform vec3 uTop, uMid, uLow;
uniform vec3 uSun;        // x, y (frame px), radius; radius 0 = none
uniform float uMirror;    // 1 = drawn mirrored about the horizon (for the reflection)
uniform vec4 uGlow;       // bloom radius (frame px), strength, style (1 = banded with a bloom), dither cell
uniform vec3 uGlowCol;
out vec4 o;
// v (0..1) in n flat bands; only the last stretch of each band dithers into the next (a seam,
// never a screen door across the whole band)
float bandd(float v, float n, vec2 c) {
  float x = clamp(v, 0.0, 1.0) * n;
  float fl = floor(x), fr = fract(x);
  return (fl + step(bayer4(c), (fr - 0.72) / 0.28)) / n;
}
// (round 5) The sun: a small bright core and one smooth bloom falling off from it, a broad warm
// wash under it; fine flat steps ordered-dithered on the art's own cell (no ring edges anywhere)
vec3 sunOver(vec3 col, vec2 q, vec2 c) {
  float r = uSun.z;
  float d = length(q - uSun.xy);
  // the broad wash: the sky warming toward the sun
  float wash = uGlow.y * exp(-d / uGlow.x);
  col = mix(col, uGlowCol, stepd(clamp(wash, 0.0, 1.0), 40.0, c) * 0.8);
  // the bloom: bright close round the core, falling off smoothly
  float e = max(0.0, d - r);
  float bloom = 0.8 * exp(-e / (r * 1.8)) + 0.3 * exp(-e / (r * 6.0));
  col = mix(col, vec3(1.0, 0.975, 0.9), stepd(clamp(bloom, 0.0, 1.0), 40.0, c));
  // the core: crisp, its edge one cell of dither
  float k = clamp((r - d) / max(1.0, uGlow.w) + 0.5, 0.0, 1.0);
  if (k > bayer4(c)) col = vec3(1.0, 0.995, 0.965);
  return col;
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  if (uMirror > 0.5) {
    if (p.y < uHz) discard;
    p.y = 2.0 * uHz - p.y;
  }
  if (uGlow.z > 0.5) {
    // the morning sky (Kagami's): the gradient in flat bands with dithered seams, deepening up to
    // the zenith (style 2, Gate Road's: the plain gradient), and the sun over it
    vec2 c = floor(floor(p) / uGlow.w);
    vec2 q = (c + 0.5) * uGlow.w;
    float h = clamp((uHz - q.y) / uRes.y, -0.2, 1.4);
    vec3 col;
    if (uGlow.z > 1.5) {
      float t = clamp(h / 0.9, 0.0, 1.0);
      float lo = clamp(-h / 0.2, 0.0, 1.0);
      col = mix(uMid, uTop, stepd(pow(t, 0.75), 9.0, c));
      col = mix(col, uLow, stepd(lo, 4.0, c));
    } else {
      float t = clamp(h / 0.95, 0.0, 1.0);
      float lo = clamp(-h / 0.2, 0.0, 1.0);
      col = mix(uMid, uTop, bandd(pow(t, 0.62), 12.0, c));
      col = mix(col, uLow, bandd(lo, 4.0, c));
    }
    if (uSun.z > 0.0) col = sunOver(col, q, c);
    // (kagami9 r1) mirrored, the sky is drawn with alpha 0, so the water can tell land from sky in its mirror
    o = vec4(col, uMirror > 0.5 ? 0.0 : 1.0);
    return;
  }
  p = floor(p);
  // height above the horizon, 0 at the horizon, 1 a frame height up
  float h = clamp((uHz - p.y) / uRes.y, -0.2, 1.4);
  float t = clamp(h / 0.9, 0.0, 1.0);
  float lo = clamp(-h / 0.2, 0.0, 1.0);
  float a = stepd(pow(t, 0.75), 9.0, p);
  vec3 c = mix(uMid, uTop, a);
  c = mix(c, uLow, stepd(lo, 4.0, p));
  if (uSun.z > 0.0) {
    float d = length(p - uSun.xy);
    float glow = clamp(1.0 - d / (uSun.z * 7.0), 0.0, 1.0);
    c = mix(c, vec3(1.0, 0.98, 0.9), stepd(glow * glow * 0.55, 5.0, p));
    if (d < uSun.z) c = vec3(1.0, 0.99, 0.94);
  }
  o = vec4(c, uMirror > 0.5 ? 0.0 : 1.0);
}`;

const MIST_FS = /* glsl */ `#version 300 es
precision highp float;
${LIB}
uniform vec2 uRes;
uniform vec4 uBands[4];   // row centre, half height, density, drift speed (px/s)
uniform int uCount;
uniform vec3 uColour;
uniform float uTime;
uniform float uCamX;      // for drift that stays put on the land
uniform vec2 uSpan;       // frame x range the mist covers (domain-warped organic ends)
out vec4 o;
// (critic r6 #11, r8 #1, Round 69 W-HUNT-69-06) Crisp flat contour steps shaped purely by curl-advected
// multi-octave billows: zero Bayer polka-dot carpets, zero rectangular slab cuts!
float seamm(float v, float n) {
  return floor(clamp(v, 0.0, 1.0) * n + 0.18) / n;
}
void main() {
  vec2 p = floor(vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y));
  // Domain-warped organic lateral feathering so mist spans dissolve in creeping valley tongues, never a box edge
  float eDrift = floor(uCamX * 0.08 + uTime * uBands[0].w + 0.5);
  float eWarp = (vnoise(vec2((p.x + eDrift) / 110.0, p.y / 38.0 + 3.1)) - 0.5) * 145.0
              + (vnoise(vec2((p.x + eDrift) / 38.0,  p.y / 14.0 + 9.4)) - 0.5) * 52.0;
  float ends = smoothstep(0.0, 185.0, min(p.x - uSpan.x, uSpan.y - p.x) + eWarp);
  if (ends <= 0.0) discard;
  float a = 0.0;
  float litAmt = 0.35;
  for (int i = 0; i < 4; i++) {
    if (i >= uCount) break;
    vec4 b = uBands[i];
    // (engine 10-18) whole-px horizontal advection so mist never sub-px boils on camera pan
    float x = p.x + floor(uCamX * (0.08 + 0.1 * float(i)) + uTime * b.w + 0.5);
    // (Round 69) IRL-inspired curl-advected mountain valley mist: incompressible stream-function curl
    // displaces 3-octave billowing plumes that pool in hollows and lift softly along sunlit cliff faces
    float fi = float(i);
    float psi0 = vnoise(vec2(x / 185.0, p.y / 72.0 + fi * 5.3));
    float psiX = vnoise(vec2(x / 185.0 + 0.18, p.y / 72.0 + fi * 5.3));
    float psiY = vnoise(vec2(x / 185.0, p.y / 72.0 + fi * 5.3 + 0.18));
    vec2 curl = vec2(psiY - psi0, psi0 - psiX) * vec2(44.0, 26.0);
    float upLift = (vnoise(vec2(x / 120.0 + 2.1, fi * 4.7)) - 0.42) * 0.48;
    float d = (p.y - b.x + curl.y * 0.45) / b.y - upLift;
    float prof = exp(-d * d * 1.48);
    vec2 qm = vec2(x + curl.x, p.y + curl.y);
    float n1 = vnoise(vec2(qm.x / 150.0, qm.y / 28.0 + fi * 7.0));
    float n2 = vnoise(vec2(qm.x / 54.0,  qm.y / 14.0 + fi * 3.1 + 4.2));
    float n3 = vnoise(vec2(qm.x / 21.0,  qm.y / 7.5  + fi * 1.9 + 8.7));
    float billow = n1 * 0.52 + n2 * 0.32 + n3 * 0.16;
    float bandA = prof * b.z * (0.36 + 1.05 * billow);
    if (bandA > a) {
      a = bandA;
      litAmt = clamp((-d * 0.55 + 0.42) + (billow - 0.48) * 0.72, 0.0, 1.0);
    }
  }
  a *= ends;
  // Crisp flat stepped contour bands (0 Bayer screen-door), warm sunlit upper rim -> cool shadowed valley depth
  float s = seamm(a, 6.0) * 0.94;
  if (s <= 0.0) discard;
  float litStep = floor(clamp(litAmt, 0.0, 1.0) * 3.0) / 2.0;
  vec3 coolDepth = mix(uColour * vec3(0.88, 0.93, 0.99), vec3(0.875, 0.933, 0.976), 0.25);
  vec3 warmRim = mix(uColour, vec3(1.0, 0.965, 0.910), 0.58);
  vec3 col = litStep > 0.75 ? warmRim : (litStep > 0.25 ? mix(uColour, vec3(0.875, 0.933, 0.976), 0.22) : coolDepth);
  o = vec4(col * s, s);
}`;

// Fog lying on the still water at one plane's waterline (a FogLayer): thick on the water,
// thinning up to a heaped top that rolls at three scales and drifts, a short apron out over the
// water in front; curl-advected billowing plumes in crisp flat contour steps (Round 69 W-HUNT-69-06:
// zero Bayer polka-dot carpets, warm sunlit upper cloud-rim scattering into cool valley depth).
// Locked to its plane (it parallaxes with the land it wraps). (Round 5) It lies in pools: thick
// at the karst's feet, torn patches between them over the open water, clear gaps where the lake
// mirrors crisply.
const FOG_FS = /* glsl */ `#version 300 es
precision highp float;
${LIB}
uniform vec2 uRes;
uniform float uWl;        // the plane's waterline row (frame px)
uniform vec3 uXf;         // the plane's art scale g, its x offset (frame px), the drift (art px)
uniform vec4 uFog;        // density, height, apron (art px), roll
uniform vec3 uFog2;       // bank size (art px), cell (frame px), foot (share of the height lying solid)
uniform vec4 uPools[16];  // plane art px x, half width, strength, 0
uniform int uNPools;
uniform float uCover;     // the share of the open water between pools its patches cover (1: all)
uniform vec4 uVeilA[8];   // (round 6) veils: drifting x, half width, height above the line, thickness (art px)
uniform vec4 uVeilB[8];   //   strength, tear (0 whole .. 1 rags), how far its lit top shows (0..1), slope (rise a px)
uniform int uNVeils;
uniform vec3 uColour;
uniform float uMirror;    // 1: drawn mirrored about the waterline (the lake's reflection target)
out vec4 o;
// (Round 69 W-HUNT-69-06) Crisp billow-sculpted contour steps — eliminates wide 4x4 Bayer polka-dot carpets
float seamd(float v, float n) {
  return floor(clamp(v, 0.0, 1.0) * n + 0.18) / n;
}
void main() {
  vec2 f = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  if (uMirror > 0.5) {
    if (f.y < uWl) discard;
    f.y = 2.0 * uWl - f.y;
  }
  vec2 cc = floor(f / uFog2.y);
  vec2 c = (cc + 0.5) * uFog2.y;
  float g = uXf.x;
  float ps = (c.x - uXf.y) / g;
  float px = ps + uXf.z;
  float up = (uWl - c.y) / g;
  float S = uFog2.x;
  // --- the banks lying on the water
  float aBank = 0.0, aFoot = 0.0;
  float litBank = 0.25;
  // where the banks lie (fixed on the land): pools, and torn patches over the open water
  float cov = 1.0;
  if (uNPools > 0 || uCover < 0.999) {
    float pool = 0.0;
    for (int i = 0; i < 16; i++) {
      if (i >= uNPools) break;
      vec4 P = uPools[i];
      float dx = (ps - P.x) / max(1.0, P.y);
      // (a pool's ends tear: its reach wanders with the drifting fog)
      dx *= 1.0 + 0.38 * (vnoise(vec2(px / (S * 0.3), float(i) * 3.1)) - 0.5);
      pool = max(pool, P.z * exp(-dx * dx * 1.8));
    }
    float open = uCover * smoothstep(0.42, 0.78, vnoise(vec2(ps / (S * 1.6), 9.3)) * 0.75 + vnoise(vec2(px / (S * 0.45), 4.4)) * 0.25);
    cov = max(pool, open);
  }
  if (cov >= 0.04 && uFog.y > 0.0) {
    // the banks' top: heaped at three scales, never level for long; lower where the cover thins
    float n1 = vnoise(vec2(px / S, 1.3));
    float n2 = vnoise(vec2(px / (S * 0.36), 4.1));
    float n3 = vnoise(vec2(px / (S * 0.12), 7.7));
    float top = uFog.y * mix(1.0, 0.18 + 1.25 * n1 * n1 + 0.4 * n2 + 0.18 * n3, uFog.w) * min(1.25, 0.25 + 0.75 * cov);
    if (up <= top && top >= 1.0) {
      float a = -1.0;
      if (up >= 0.0) a = pow(1.0 - up / top, 0.45);
      // (round 6: its reach out over the water wanders, so the bank's lower edge is never ruled)
      else if (uFog.z > 0.0) a = clamp(1.0 + up / (uFog.z * min(1.0, cov) * (0.45 + 1.1 * vnoise(vec2(px / (S * 0.55), 6.6)))), 0.0, 1.0);
      if (a >= 0.0) {
        // (Round 69) Curl-advected 3-octave billows inside the fog bank (rolling mountain valley plumes)
        float fScaleX = max(12.0, S * 0.42);
        float fScaleY = max(8.0, uFog.y * 0.65);
        float fPsi0 = vnoise(vec2(px / fScaleX, up / fScaleY + 1.7));
        float fPsiX = vnoise(vec2(px / fScaleX + 0.16, up / fScaleY + 1.7));
        float fPsiY = vnoise(vec2(px / fScaleX, up / fScaleY + 1.86));
        float bpx = px + (fPsiY - fPsi0) * S * 0.14;
        float bup = up + (fPsi0 - fPsiX) * uFog.y * 0.18;
        float bl = vnoise(vec2(bpx / (S * 0.24), bup / (uFog.y * 0.55) + 2.0)) * 0.50
                 + vnoise(vec2(bpx / (S * 0.09), bup / (uFog.y * 0.24) + 5.1)) * 0.32
                 + vnoise(vec2(bpx / (S * 0.04), bup / (uFog.y * 0.11) + 8.3)) * 0.18;
        a = clamp(a * (0.58 + 0.68 * bl) * min(1.0, 0.35 + 0.75 * cov), 0.0, 1.0);
        // the bank's foot (opt-in): solid on the water up to a share of its rolling height, and
        // out over the water in front of the line as far (it swallows the line where land meets
        // water: no ruled foot)
        float covEdge = smoothstep(0.04, 0.14, cov);
        if (uFog2.z > 0.0) {
          float fh = max(top * uFog2.z, 1.0);
          if (up >= 0.0) aFoot = clamp(2.0 - up / fh, 0.0, 1.0) * min(1.0, cov * 1.4) * covEdge;
          else aFoot = clamp(1.0 + up / max(1.0, uFog.z * 0.8 * min(1.0, cov) * (0.45 + 1.1 * vnoise(vec2(px / (S * 0.4), 8.8)))), 0.0, 1.0) * min(1.0, cov * 1.4) * covEdge;
        }
        aBank = a * covEdge;
        // Upper billow ridges catch warm morning sun while lower valley base rests in cool mist shadow
        litBank = clamp((up / max(1.0, top) - 0.22) * 1.18 + (bl - 0.46) * 0.58, 0.0, 1.0);
      }
    }
  }
  // --- veils: torn streamers of the same fog floating at a height (round 6: the weather the far
  // Walker wades through), soft-edged, drifting with the fog, each its own shape
  float aVeil = 0.0;
  float litVeil = 0.25;
  for (int i = 0; i < 8; i++) {
    if (i >= uNVeils) break;
    vec4 A = uVeilA[i], B = uVeilB[i];
    float sd = float(i) * 5.7 + A.x * 0.013;
    float dx = (px - A.x) / max(1.0, A.y);
    // its reach tears: the ends wander
    float reach = 1.0 + 0.4 * (vnoise(vec2(up / max(2.0, A.w * 1.5), sd)) - 0.5);
    float ex = 1.0 - (dx * dx) / (reach * reach);
    if (ex <= 0.0) continue;
    // its centre line wanders up and down along it, its thickness swells and thins
    float cy = A.z + B.w * (px - A.x) + A.w * 2.2 * (vnoise(vec2(px / max(8.0, A.y * 0.45), sd + 1.0)) - 0.5) + A.w * 0.8 * (vnoise(vec2(px / max(4.0, A.y * 0.12), sd + 3.0)) - 0.5);
    float th = A.w * (0.55 + 0.9 * vnoise(vec2(px / max(6.0, A.y * 0.3), sd + 2.0)));
    float dy = (up - cy) / max(1.0, th);
    if (abs(dy) > 1.6) continue;
    float prof = exp(-dy * dy * 1.6);
    // torn: curl-warped rags and holes at the fog's own scale, drifting
    float vWarp = (vnoise(vec2(px / max(8.0, A.w * 2.2), up / max(3.0, A.w * 1.1) + sd + 4.0)) - 0.5) * A.w * 0.55;
    float rag = vnoise(vec2((px + vWarp) / max(5.0, A.w * 1.4), (up - vWarp * 0.4) / max(2.0, A.w * 0.7) + sd)) * 0.65
              + vnoise(vec2((px - vWarp * 0.6) / max(3.0, A.w * 0.5), up / max(1.5, A.w * 0.35) + sd * 2.0)) * 0.35;
    float tear = mix(1.0, smoothstep(0.32, 0.62, rag), B.y);
    float a = B.x * pow(ex, 0.6) * prof * tear;
    if (a > aVeil) {
      aVeil = a;
      litVeil = clamp((dy - (0.75 - B.z) * 0.85) * 0.95 + (rag - 0.48) * 0.55, 0.0, 1.0);
    }
  }
  // Crisp flat contour steps shaped by the curl-advected billows (0 Bayer polka-dot carpets)
  float sB = max(seamd(aBank, 6.0) * uFog.x, seamd(aFoot, 6.0) * 0.98), sV = seamd(aVeil, 6.0);
  float s = max(sB, sV);
  if (s <= 0.0) discard;
  float litAmt = sV > sB ? litVeil : litBank;
  // 3-step atmospheric scatter: warm morning sunlit crest (#fff6e8) -> sky mist (#dfeef9) -> cool shadowed hollow
  float litStep = floor(clamp(litAmt, 0.0, 1.0) * 3.0) / 2.0;
  vec3 coolDepth = mix(uColour * vec3(0.89, 0.94, 0.99), vec3(0.875, 0.933, 0.976), 0.25);
  vec3 warmRim = mix(uColour, vec3(1.0, 0.965, 0.910), 0.62);
  vec3 col = litStep > 0.75 ? warmRim : (litStep > 0.25 ? uColour : coolDepth);
  o = vec4(col * s, s);
}`;

const WATER_FS = /* glsl */ `#version 300 es
precision highp float;
${LIB}
uniform vec2 uRes;
uniform sampler2D uRefl;
uniform float uHz, uEye, uWy, uZ, uCx, uLens;
uniform vec2 uFocus;
uniform vec4 uExt;        // near x0, x1, far x0, x1 (3D world px)
uniform vec2 uDepth;      // near rate, far rate
uniform vec2 uRows;       // draw rows [a, b)
uniform float uTime;
uniform vec3 uDeep, uBody, uShallow, uHaze, uGlint;
uniform vec3 uMirrorTint;             // what it mirrors, multiplied (1: as bright as the sky above)
uniform float uStill;     // 1 = mirror-still (Kagami), less for a harbour
uniform float uCell;      // (round 6) the art's cell, frame px (2 at the catch's 2x)
// (round 6) the near water's look, each 0..1 (0: as before): darker and cooler toward the camera,
// the mirror drawn down in soft streaks under what it mirrors, a few long slow ripple bands (the
// ripples' gaps and glints only in them), the far edge melting into the haze
uniform vec4 uNear;
// (round 7, the water lane) land in front of the play plane holding the lake's east end (up to
// three, nearest last): per hold its frame column (where the water ends, behind the land), its
// frame rows [from, to), the shallow shelf's width before it (3D px at the water's own depth; 0:
// no hold); and the shore's look [shelf strength, lapping lines, the shelf's stone warmth, -]
uniform vec4 uHold[3];
uniform vec4 uShore;
// (round 7) the back and mid planes' waterline rows (0: none), for the contact under their land
uniform vec2 uFeet;
// (kagami9 round 1, worker 1) the lake's look, each 0 = as before:
// uLip   its near edge: [depth where it comes closest, where it reaches furthest, how far along the
//        shore one cove or point runs (3D px), the overhanging near foliage's broken reflections
//        (0..1)]: the water runs on toward the camera past the near plane to a shore that wanders
//        in depth (never a ruled row across the frame), from about 0.3x in
// uSunW  the one sun on the water: [its frame x, its frame y, glitter path strength, haze lift]
// uLook  [fine steps (1: the mirror, the haze and the near dark in fine flat steps with a seam of
//        dither, never a screen door), vertical waver of the mirror (cells), fill (1: the gaps a
//        land's painted underside leaves in its mirror image are filled from the land's own
//        reflection), sparse ripple dashes (1)]
uniform vec4 uLip;
uniform vec4 uSunW;
uniform vec4 uLook;
// uEdge  where the water meets land and haze, each 0 = as before: [how far (frame px at the play
//        plane's scale) the hand-over between two holds wanders up and down along the shore, with
//        the land's dark submerged foot under it; the rate of the plane whose waterline the far
//        haze melts down from (the far shore: the haze lies on the water and thins toward the
//        viewer over a reach that wanders, never a ruled horizon); the near water's extra darkening
//        toward the viewer (0..1); the shade at the feet of the land holding the water (0..1)]
uniform vec4 uEdge;
out vec4 o;
// v (0..1) in n flat steps; only the last stretch of each step dithers into the next (a seam, never
// a screen door across a flat area)
float seamq(float v, float n, vec2 c) {
  float x = clamp(v, 0.0, 1.0) * n;
  float fl = floor(x), fr = fract(x);
  return (fl + step(bayer4(c), (fr - 0.74) / 0.26)) / n;
}
float quant(float v, float n, vec2 c) {
  return uLook.x > 0.5 ? seamq(v, n * 3.0, c) : stepd(v, n, c);
}
// is a texel of the mirror land (or fog), not the sky? (the mirrored sky is drawn with alpha 0)
float landAt(vec2 rp) {
  return texelFetch(uRefl, ivec2(rp.x, uRes.y - 1.0 - clamp(rp.y, 0.0, uRes.y - 1.0)), 0).a;
}
void main() {
  vec2 f = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  if (f.y < uRows.x || f.y >= uRows.y) discard;
  // (the art's own cells: at the catch's 2x every step, ripple and dither sits on a 2 px cell)
  vec2 p = floor(f / uCell) * uCell;
  vec2 pc = floor(f / uCell);
  // undo the lens zoom, then this row is a depth on a flat lake
  vec2 q = uFocus + (p + 0.5 * uCell - uFocus) / uLens;
  float denom = uWy - uEye;
  if (denom <= 0.0) discard;
  float s = (q.y - uHz) / denom;
  if (s <= 0.0) discard;
  float r = 1.0 / (1.0 / s - 1.0 / uZ + 1.0);
  if (r <= 0.0 || r < uDepth.y) discard;
  float u = clamp((1.0 / r - 1.0 / uDepth.x) / (1.0 / uDepth.y - 1.0 / uDepth.x), 0.0, 1.0);
  // (engine 10-18) each row is a depth with its own scale s: its offset is whole px, as a plane's, so a pan moves
  // it by whole px instead of re-sampling its ripples at a new sub-px phase
  float x3 = (q.x - floor(uRes.x * 0.5 - uCx * s + 0.5)) / s;
  // world-anchored dither cell: rides in lockstep with each water row on horizontal pan so seams never boil
  vec2 dpc = pc + vec2(mod(floor(uCx * s / uCell + 0.5), 4.0), 0.0);
  // (loop r011) the widest views only: 1 under 0.18x, 0 from 0.34x in, where every r011 change below
  // is exactly nothing. Out there the rows nearer than the play plane squeeze into a strip a few
  // dozen px tall over the plateau's rim; they carry on the far water's values, their ends bend as
  // banks and their front edge wanders over the stone instead of ruling a dark-blue rectangle.
  float wideK = 1.0 - smoothstep(0.18, 0.34, uZ);
  // (kagami9 r1) the near shore wanders in depth along the lake: coves running in toward the camera,
  // points reaching out (in 1/depth, so it bends as a shore seen in perspective does)
  float nearR = uDepth.x;
  if (uLip.y > 0.0) {
    float wv = vnoise(vec2(x3 / max(1.0, uLip.z), 2.9)) * 0.7 + vnoise(vec2(x3 / max(1.0, uLip.z * 0.31), 5.3)) * 0.3;
    // gentle cove variation even at wide zoom so the near edge never rules a straight line
    float wideR = uDepth.x * (0.9 + 0.22 * smoothstep(0.15, 0.85, wv));
    // (only from about 0.3x in: further out the plateau's rim ends the lake, and the water stays on the plateau)
    nearR = 1.0 / mix(1.0 / wideR, mix(1.0 / uLip.x, 1.0 / uLip.y, smoothstep(0.2, 0.8, wv)), smoothstep(0.26, 0.38, uZ));
  }
  if (r > nearR) discard;
  // (r011) across the near strip: tS 0 at its front edge (nearR) .. 1 from the play plane's row on;
  // eR, frame px this row lies above that front edge; pxS, frame px per 3D px at this row
  float tS = clamp((1.0 / r - 1.0 / nearR) / max(1e-3, 1.0 - 1.0 / nearR), 0.0, 1.0);
  float eR = (1.0 / r - 1.0 / nearR) * s * s * denom * uLens;
  float pxS = s * uLens;
  // (r011) the front edge, wide only: the plateau's rim hides the last few rows of the water, so its
  // edge ruled one row across the frame. Coves now stop the water short of the rim's top (the
  // plateau's stone showing between as a bank), points run on under it; world-anchored, whole cells.
  float lift = 0.0;
  if (wideK > 0.0) {
    float cv = vnoise(vec2(x3 / 180.0, 8.8)) * 0.65 + vnoise(vec2(x3 / 56.0, 2.6)) * 0.35;
    lift = uCell * floor(wideK * 7.0 * smoothstep(0.32, 0.72, cv) / uCell + 0.5);
    if (eR < lift) discard;
  }
  float x0 = mix(uExt.x, uExt.z, u), x1 = mix(uExt.y, uExt.w, u);
  // (Round 86 W-HUNT-86-02) Extend Kagami lake's west shoreline smoothly behind Western Pass's cliff (r < 0.96,
  // strictly behind play-plane op.rock) so wpass-forested-headland-art (24 H, back r=0.62) sits over real mirror
  // water and renders its full live pine & limestone reflection with zero front-of-cliff water bleed!
  if (uExt.z < -2000.0 && r < 0.96) {
    x0 -= 2200.0 * (1.0 - smoothstep(0.58, 0.96, r));
  }
  // an irregular shore: coves and points, more of them the further away
  float span = x1 - x0;
  x0 += ((vnoise(vec2(u * 24.0, 3.1)) - 0.5) * 0.3 + (vnoise(vec2(u * 85.0, 7.7)) - 0.5) * 0.1) * span * u;
  x1 += ((vnoise(vec2(u * 21.0, 9.4)) - 0.5) * 0.3 + (vnoise(vec2(u * 77.0, 1.3)) - 0.5) * 0.1) * span * u;
  // gentle organic cove variation near both west (Western Pass) and east rocky shores so neither rules a diagonal cut
  float nearWestWob = (vnoise(vec2(r * 5.2, 1.9)) - 0.5) * 260.0 + (vnoise(vec2(r * 15.0, 6.4)) - 0.5) * 90.0 + (vnoise(vec2(r * 38.0, 2.7)) - 0.5) * 28.0;
  x0 += nearWestWob * (1.0 - smoothstep(0.05, 0.35, u));
  float nearShoreWob = (vnoise(vec2(r * 7.5, 4.7)) - 0.5) * 95.0 + (vnoise(vec2(r * 23.0, 8.2)) - 0.5) * 28.0;
  x1 += nearShoreWob * (1.0 - smoothstep(0.0, 0.25, u));
  // (r011) wide only: the strip's ends bend as banks, curving in toward the camera, with a jog or two
  // (bands of the strip's rows, fixed in depth), never a ruled vertical; frame px, whole cells
  float endW = 0.0, endE = 0.0;
  if (wideK > 0.0) {
    float sm = wideK * (1.0 - smoothstep(0.85, 1.0, tS));
    float curve = pow(1.0 - tS, 2.5), tb = floor(tS * 7.0);
    endW = uCell * floor(sm * (22.0 * curve + 6.0 * (vnoise(vec2(tS * 6.0, 3.7)) - 0.5) + 3.0 * step(0.7, hash2(vec2(tb, 5.1)))) / uCell + 0.5);
    endE = uCell * floor(sm * (16.0 * curve + 6.0 * (vnoise(vec2(tS * 6.0, 9.2)) - 0.5) + 3.0 * step(0.7, hash2(vec2(tb, 6.3)))) / uCell + 0.5);
    x0 += endW / pxS;
    x1 -= endE / pxS;
  }
  // (round 7) in the rows a land in front holds, the water runs on under that land and ends at the
  // land's own column, behind it: its end never shows as a line of water against the cliff face
  // behind (the near water's depths slide past each other, so a 3D end there drew a ruled diagonal)
  float shelfW = 0.0, dEnd = 1e6, dHoldY = 1e6;
  bool held = false;
  // (kagami9 r1, the critic's W1-2) where one hold hands over to the next (the scree's foot to the
  // near limestone's top) the row wanders along the shore, so the water past the nearer land's
  // column never starts on a ruled row: some way up under the rock here, lower there
  float wob = 0.0, hand = -1.0;
  if (uEdge.x > 0.0) {
    // (only where the next hold's own column lies past the frame's right edge: where it stands in
    // the frame, the water raised past the hand-over ran up between the two lands as a column with
    // a vertical side (the pull-back); there the hand-over stays put and only its dark foot shows)
    if (uHold[1].x > uRes.x) wob = uCell * floor(uEdge.x * s * (0.15 + 0.85 * vnoise(vec2(x3 / 31.0, 6.2)) * (0.55 + 0.45 * vnoise(vec2(x3 / 7.0, 2.4)))) / uCell + 0.5);
    if (uHold[0].y < uHold[0].z && uHold[0].z < uRes.y) hand = uHold[0].z - wob;
  }
  for (int i = 0; i < 3; i++) {
    vec4 hd = uHold[i];
    // (a hold that hands over to the next ends higher by the wander, the next starts there)
    if (hd.y < hd.z) {
      if (i > 0) hd.y -= wob;
      if (hd.z < uRes.y) hd.z -= wob;
    }
    if (hd.y < hd.z && p.y >= hd.y && p.y < hd.z) {
      held = true;
      // (Round 70 W-HUNT-70-04 #1) Never let a nearer foreground hold (i > 0, e.g. sloping EAST_P5 rock)
      // pull the water discard edge WEST of uHold[0].x and carve a pale rectangular hole into open cove water;
      // the near plane draws opaque over the water anyway!
      float holdX = (i > 0 && uHold[0].y < uHold[0].z) ? max(hd.x, uHold[0].x) : hd.x;
      // (Round 80 W-HUNT-80-02) Conversely, when uHold[1].x (near-plane P5 rock) is still OFF-SCREEN right
      // (e.g. exact at=catch 100.0 H), no near-plane rock covers Gate Road's dry play-plane cliff & arch,
      // so clamp holdX back to uHold[0].x (East Cove shore) with subtle craggy rock-shore variation -> ZERO
      // sawtooth blue water-over-cliff bleed and ZERO razor-straight vertical seam!
      if (i > 0 && uHold[0].y < uHold[0].z && hd.x > uRes.x) {
        holdX = uHold[0].x + 16.0 * (vnoise(vec2(r * 9.0, 4.7)) - 0.5);
      }
      // (Round 86 W-HUNT-86-01) At 0.5x / 0.25x vista zoom, pull holdX slightly WEST inside op.scree's rocky
      // cove pier (eliminating the right-angled blue water rectangle overhanging onto Gate Road's sunlit arch!)
      if (uZ < 0.72) {
        float vistaK = 1.0 - smoothstep(0.48, 0.72, uZ);
        holdX += 6.0 * (vnoise(vec2(r * 6.5, 4.7)) - 0.5) - (26.0 * vistaK) * smoothstep(0.06, 0.85, r);
      }
      // (how far short of the end, 3D px at this row's own depth)
      dEnd = (holdX - q.x) / s;
      dHoldY = p.y - hd.y;
      shelfW = hd.w;
      break;
    }
  }
  // (r011) a held end bends the same way (wide only: there every near row is held, so the hold's
  // column drew the east end as one vertical line)
  if (held) dEnd -= endE / pxS;
  if (held ? (dEnd < 0.0 || x3 < x0) : (x3 < x0 || x3 > x1)) discard;
  float westDist = x3 - x0;
  float eastDist = held ? dEnd : (x1 - x3);
  // closeness 0 (horizon) .. 1 (at the play plane and nearer)
  float k = clamp(r, 0.0, 1.0);
  // world-anchored wave coordinates (px on the water's own surface)
  float wx = x3 / 9.0;
  float t = uTime;
  float zz = 600.0 / r;
  // analytical depth-derivative Nyquist filter & low-zoom calm factor so ripples never alias/crawl on zoom-out
  float dzz = 600.0 * uCell / max(4.0, (q.y - uHz) * s);
  float rippleVis = 1.0 / (1.0 + max(0.0, dzz - 3.5) * 0.22);
  float zSoft = smoothstep(0.14, 0.55, uZ);
  // (round 6 + Round 68/72 W-HUNT-72-06) Horizontal perspective breeze patches fixed on the water:
  // strictly ordered smoothstep edges (w >= 0.14 -> w - 0.04 < w + 0.02 always!) with horizontal
  // attenuation applied outside smoothstep so D3D11/ANGLE never hits smoothstep(edge0 >= edge1) UB
  // that caused razor-sharp constant-x3 diagonal/vertical seams in Kagami (02c/03a/03b/04a) & Hoai Pho (13d)!
  float band = 0.0;
  if (uNear.z > 0.0 && r > 0.45) {
    float phase = r * 3.8 + 0.09 * vnoise(vec2(x3 / 360.0 + t * 0.012, 2.3)) + 0.05 * vnoise(vec2(x3 / 120.0 - t * 0.016, 7.1));
    float row = floor(phase);
    float along = vnoise(vec2(x3 / 420.0 + row * 3.7 - t * 0.010, row)) * 0.72
                + vnoise(vec2(x3 / 150.0 + row * 1.9 + t * 0.014, row + 4.3)) * 0.28;
    float alongMask = smoothstep(0.38, 0.78, along);
    float w = 0.14 + 0.10 * hash2(vec2(row, 4.4));
    float fph = fract(phase);
    float bandEnv = smoothstep(0.0, 0.04, fph) * (1.0 - smoothstep(w - 0.04, w + 0.02, fph)) * alongMask;
    band = bandEnv * step(0.45, hash2(vec2(row, 9.1))) * smoothstep(0.48, 0.92, r) * uNear.z * smoothstep(0.18, 0.48, uZ);
  }
  // (Round 71 W-HUNT-71-07 #1) Smooth 2-octave horizontal breeze-ruffle field — replaces coarse stepd(ruff, 3.0)
  // that caused 1px vertical/diagonal blue shade jumps along constant-x3 lines across open Kagami & Hoai Pho water!
  float ruff = vnoise(vec2(x3 / 240.0 + t * 0.03, zz * 0.032)) * 0.62
             + vnoise(vec2(x3 / 85.0  - t * 0.04, zz * 0.095)) * 0.38;
  ruff = smoothstep(0.18, 0.82, ruff) * (1.0 - uStill * 0.62);
  // Exact play-plane waterline row in frame px (y down): at r = 1.0, s = uZ -> q.y = uHz + denom * uZ
  float wlPlay = uFocus.y + (uHz + denom * uZ - uFocus.y) * uLens;
  float dPlay = p.y - wlPlay;
  // (Round 68) Analytical back & mid plane waterlines so every plane's reflection meets its exact waterline
  float sBack = 1.0 / (2.0 + 1.0 / uZ - 1.0);
  float wlBack = uFeet.x > 0.0 ? uFeet.x : (uFocus.y + (uHz + denom * sBack - uFocus.y) * uLens);
  float sMid = 1.0 / (4.0 + 1.0 / uZ - 1.0);
  float wlMid = uFeet.y > 0.0 ? uFeet.y : (uFocus.y + (uHz + denom * sMid - uFocus.y) * uLens);
  float activeWl = dPlay >= 0.0 ? wlPlay : (p.y >= wlBack ? wlBack : (p.y >= wlMid ? wlMid : uHz));
  float dLocal = max(0.0, p.y - activeWl);
  // (Round 78 #1124) Zero vertical reflection jitter + smooth horizontal-only ripple shear starting at 0 at dLocal = 0:
  // Keeps island/karst/piling reflections locked 0px solidly to their rock bases with ZERO up-and-down jumping.
  float depthWave = smoothstep(1.0 * uCell, 32.0 * uCell, dLocal)
                  * (1.0 + 0.42 * smoothstep(32.0 * uCell, 128.0 * uCell, dLocal));
  float nLow = vnoise(vec2(x3 * 0.011 + t * 0.045, zz * 0.055 - t * 0.03));
  float nMid = vnoise(vec2(x3 * 0.036 - t * 0.075, zz * 0.19 + t * 0.06));
  float nCap = vnoise(vec2(x3 * 0.095 + t * 0.14,  zz * 0.48 - t * 0.18)) - 0.5;
  float ph = wx * 0.9 + zz * 0.32 + t * 1.45;
  float wave1 = sin(zz * 0.21 + x3 * 0.024 + t * 0.92 + nLow * 3.4);
  float wave2 = sin(zz * 0.56 - x3 * 0.058 + t * 1.62 + nMid * 4.2);
  float wave3 = sin(ph * 1.35 + nMid * 2.6) * 0.45 + nCap * 1.15;
  float waveMix = wave1 * 0.46 + wave2 * 0.34 + wave3 * 0.20;
  float baseAmp = mix(1.45, 4.4, pow(k, 0.85)) * mix(1.24, 0.80, uStill);
  float amp = baseAmp * depthWave * (0.68 + 0.55 * ruff) * (1.0 + 0.45 * band) * mix(0.28, 1.0, zSoft) * mix(0.38, 1.0, rippleVis);
  float dx = floor(waveMix * amp / uCell + 0.5) * uCell;
  // Lock vertical offset to 0.0 so calm/near-shore reflections NEVER jitter vertically while horizontal ripples shimmer smoothly.
  float dy = 0.0;
  // (round 7) the contact: just under a background plane's waterline what stands on it holds its
  // reflection crisp (the ripples are smallest at the shore), to its own depth along the shore, so
  // where rock meets the water no ruled line of pale water runs under every block
  // (only where a genuine shoreline begins at wlr — never across a continuous mid-plane reflection)
  float foot = 0.0;
  for (int i = 0; i < 2; i++) {
    float wlr = i == 0 ? uFeet.x : uFeet.y;
    float dd = q.y - wlr;
    float kk = uCell * floor(1.0 + 3.4 * vnoise(vec2(x3 / 7.0, 1.9 + float(i) * 4.0)) + 1.2 * hash2(vec2(floor(x3 / 3.0), 2.7 + float(i))));
    if (wlr > 0.0 && dd >= 0.0 && dd < kk) {
      vec4 mbF = texelFetch(uRefl, ivec2(p.x, uRes.y - 1.0 - clamp(wlr + 1.0, 0.0, uRes.y - 1.0)), 0);
      vec4 ma1 = texelFetch(uRefl, ivec2(p.x, uRes.y - 1.0 - clamp(wlr - 1.0, 0.0, uRes.y - 1.0)), 0);
      vec4 ma2 = texelFetch(uRefl, ivec2(p.x, uRes.y - 1.0 - clamp(wlr - 2.0, 0.0, uRes.y - 1.0)), 0);
      bool landBelow = mbF.a > 0.5 && dot(mbF.rgb, vec3(0.3, 0.55, 0.15)) < 0.78;
      bool landAbove = (ma1.a > 0.5 && dot(ma1.rgb, vec3(0.3, 0.55, 0.15)) < 0.78) || (ma2.a > 0.5 && dot(ma2.rgb, vec3(0.3, 0.55, 0.15)) < 0.78);
      if (landBelow && !landAbove) foot = 1.0;
    }
  }
  if (foot > 0.0) {
    vec3 m0 = texelFetch(uRefl, ivec2(p.x, uRes.y - 1.0 - p.y), 0).rgb;
    if (dot(m0, vec3(0.3, 0.55, 0.15)) > 0.42) foot = 0.0;
  }
  if (foot > 0.0) { dx = 0.0; dy = 0.0; }
  // (Round 17 G1) Play-plane wooden piling/pier water-collar contact: eliminate the 1-3px detached sky gap
  // when dy < 0 at wlPlay and skip mirroring the 1px white foam bar back below itself.
  bool atPlayPiling = false;
  if (dPlay >= 0.0 && dPlay < 115.0 * uCell && uZ >= 0.45) {
    float footY = clamp(wlPlay + 3.0 * uCell, 0.0, uRes.y - 1.0);
    vec4 pf0 = texelFetch(uRefl, ivec2(clamp(p.x, 0.0, uRes.x - 1.0), uRes.y - 1.0 - footY), 0);
    atPlayPiling = pf0.a > 0.5 && dot(pf0.rgb, vec3(0.299, 0.587, 0.114)) < 0.46;
    if (!atPlayPiling && dPlay > 20.0 * uCell) {
      vec4 pfL = texelFetch(uRefl, ivec2(clamp(p.x - 3.0 * uCell, 0.0, uRes.x - 1.0), uRes.y - 1.0 - footY), 0);
      vec4 pfR = texelFetch(uRefl, ivec2(clamp(p.x + 3.0 * uCell, 0.0, uRes.x - 1.0), uRes.y - 1.0 - footY), 0);
      atPlayPiling = (pfL.a > 0.5 && dot(pfL.rgb, vec3(0.299, 0.587, 0.114)) < 0.46)
                  || (pfR.a > 0.5 && dot(pfR.rgb, vec3(0.299, 0.587, 0.114)) < 0.46);
    }
    if (atPlayPiling && dPlay < 10.0 * uCell) {
      dx *= mix(0.2, 1.0, smoothstep(0.0, 9.0 * uCell, dPlay));
      dy *= smoothstep(0.0, 6.0 * uCell, dPlay);
    }
  }
  vec2 rp = vec2(p.x + dx, p.y + dy);
  // (Round 68) Strict waterline floor clamp across all planes so negative wave swells NEVER sample sky above waterY
  if (dLocal < 14.0 * uCell && activeWl > uHz + 0.5) {
    rp.y = max(rp.y, activeWl + 0.5 * uCell);
  }
  if (atPlayPiling && dPlay >= 0.0 && dPlay < 8.0 * uCell) {
    rp.y = max(rp.y, wlPlay + 2.0 * uCell);
  }
  rp = clamp(rp, vec2(0.0), uRes - 1.0);
  vec4 reflTap = texelFetch(uRefl, ivec2(rp.x, uRes.y - 1.0 - rp.y), 0);
  vec3 refl = reflTap.rgb;
  // (kagami9 r1) a land's mirror image is one continuous thing: where a painted land stops short of
  // the water behind something nearer (a rock's foot hidden behind the deck), its mirror image
  // showed a band of sky between the two, a seam across the reflection. Sky with land mirrored both
  // nearer the waterline (above) and further (below) within a short reach takes the land's own
  // mirror from below (its foot carried on up under the nearer thing).
  float a0 = reflTap.a;
  bool isActor = a0 > 0.02 && a0 < 0.08;
  // (Round 68) Preserve crisp, naturally rippled character reflections (Zhusha + waterfront NPCs) at ~60% shear
  if (!isActor && dPlay >= 0.0 && dPlay < 160.0 * uCell) {
    vec4 rawTap = texelFetch(uRefl, ivec2(clamp(p.x, 0.0, uRes.x - 1.0), uRes.y - 1.0 - clamp(p.y, wlPlay + 0.5 * uCell, uRes.y - 1.0)), 0);
    if (rawTap.a > 0.02 && rawTap.a < 0.08) {
      float adx = floor(waveMix * amp * 0.58 / uCell + 0.5) * uCell;
      vec2 arp = clamp(vec2(p.x + adx, max(p.y + dy * 0.5, wlPlay + 0.5 * uCell)), vec2(0.0), uRes - 1.0);
      vec4 aTap = texelFetch(uRefl, ivec2(arp.x, uRes.y - 1.0 - arp.y), 0);
      if (aTap.a > 0.02 && aTap.a < 0.08) {
        rp = arp; refl = aTap.rgb; a0 = aTap.a; isActor = true;
      }
    }
  }
  // (Round 70 W-HUNT-70-04 #4) Capture untinted rawRefl BEFORE uNear.y streaking & waterTint so detached
  // open-span jetty deck planks + hanging moss are caught reliably at BOTH 1x and 2x Catch zoom!
  vec3 rawRefl = refl;
  float openSpanDeck = 0.0;
  if (uLip.y > 0.0 && !isActor && !atPlayPiling && a0 > 0.5 && dPlay > 0.0 && wideK < 0.8) {
    float dPlayW = dPlay / max(0.25, uZ * uLens);
    if (dPlayW >= 30.0 && dPlayW <= 88.0) {
      float yN1 = clamp(wlPlay + 6.0 * uCell, 0.0, uRes.y - 1.0);
      float yN2 = clamp(wlPlay + 18.0 * uCell, 0.0, uRes.y - 1.0);
      float aN1 = texelFetch(uRefl, ivec2(clamp(p.x, 0.0, uRes.x - 1.0), uRes.y - 1.0 - yN1), 0).a;
      float aN2 = texelFetch(uRefl, ivec2(clamp(p.x, 0.0, uRes.x - 1.0), uRes.y - 1.0 - yN2), 0).a;
      if (aN1 < 0.5 && aN2 < 0.5) {
        // Warm timber planks (r > b) or hanging olive-green deck moss (g*0.92 > b) — never blue/hazed distant mountains
        float warmDeck = smoothstep(0.03, 0.13, max(rawRefl.r, rawRefl.g * 0.92) - rawRefl.b);
        float spanEnv = smoothstep(30.0, 40.0, dPlayW) * (1.0 - smoothstep(74.0, 88.0, dPlayW));
        openSpanDeck = warmDeck * spanEnv * (1.0 - wideK);
      }
    }
  }
  if (uLook.z > 0.0 && r > 0.4 && a0 < 0.5 && !isActor) {
    float G = uCell * floor(26.0 * clamp(s / max(0.2, uZ), 0.5, 2.5) / uCell + 0.5);
    float upL = 0.0;
    for (int j = 1; j <= 6; j++) upL = max(upL, landAt(rp - vec2(0.0, G * float(j) / 6.0)));
    if (upL > 0.5) {
      for (int j = 1; j <= 8; j++) {
        vec2 bp = rp + vec2(0.0, G * float(j) / 8.0);
        if (landAt(bp) > 0.5) { refl = texelFetch(uRefl, ivec2(bp.x, uRes.y - 1.0 - clamp(bp.y, 0.0, uRes.y - 1.0)), 0).rgb; break; }
      }
    }
  }
  // (round 6 + Round 68) the mirror drawn down in soft wave-rippled streaks (sparing crisp actor reflections)
  if (uNear.y > 0.0 && !isActor) {
    float L = uNear.y * mix(3.0, 26.0, smoothstep(0.35, 1.6, r)) * clamp(uZ, 0.2, 1.0);
    float minY = dPlay >= 0.0 ? wlPlay + 2.0 * uCell : 0.0;
    float clampY = activeWl > uHz + 0.5 ? max(minY, activeWl + 0.5 * uCell) : minY;
    vec3 acc = refl;
    for (int j = 1; j <= 4; j++) {
      float yy = clamp(rp.y - L * float(j) / 4.0, clampY, uRes.y - 1.0);
      float sx = clamp(rp.x + floor(sin(ph * 0.75 + float(j) * 1.45 + nMid * 3.0) * (0.9 + 0.55 * depthWave) + 0.5) * uCell, 0.0, uRes.x - 1.0);
      acc += texelFetch(uRefl, ivec2(sx, uRes.y - 1.0 - yy), 0).rgb;
    }
    acc *= 0.2;
    // (Round 22 G2) Preserve luminous opaque aqua-white waterfall reflections below Hoài Phố's reflected
    // stone quay lip (uLip.y == 0) so dark reflected quay masonry above never smears a dark shadow bar
    // downward across the bright waterfall column, and softly weave broken horizontal water ripples
    // across the reflected quay lip to bridge seamlessly with op.spring canalSpill.
    float curReflLum = dot(refl, vec3(0.299, 0.587, 0.114));
    float wfCore = (uLip.y <= 0.0 && a0 > 0.5 && dPlay >= 75.0 * uCell)
      ? smoothstep(0.54, 0.74, curReflLum) * smoothstep(-0.02, 0.06, refl.b - refl.r * 0.88)
      : 0.0;
    // (darker wins: the masses' reflections reach down, the sky between does not wash them out)
    vec3 lo = min(refl, acc);
    vec3 streakRef = mix(lo, max(refl, acc), wfCore);
    refl = mix(refl, mix(acc, streakRef, 0.5), 0.72 * uNear.y * (1.0 - 0.55 * wfCore));
    if (!isActor && uLip.y <= 0.0 && dPlay >= 84.0 * uCell && dPlay <= 156.0 * uCell) {
      vec3 wfCol = vec3(0.0);
      float wfW = 0.0;
      for (int j = 1; j <= 4; j++) {
        float tj = float(j) / 4.0;
        float sy = clamp(rp.y + (6.0 + 26.0 * tj) * uCell, 0.0, uRes.y - 1.0);
        float sx = clamp(rp.x + floor(sin(zz * 0.34 + float(j) * 1.3 + t * 1.4) * 2.5 + 0.5) * uCell, 0.0, uRes.x - 1.0);
        vec4 st = texelFetch(uRefl, ivec2(sx, uRes.y - 1.0 - sy), 0);
        float sLum = dot(st.rgb, vec3(0.299, 0.587, 0.114));
        float isWf = (st.a > 0.5 ? 1.0 : 0.0) * smoothstep(0.54, 0.72, sLum) * smoothstep(-0.02, 0.06, st.b - st.r * 0.88);
        if (isWf > 0.02) {
          float wj = isWf * (1.15 - 0.65 * tj);
          wfCol += st.rgb * wj;
          wfW += wj;
        }
      }
      if (wfW > 0.05 && wfCore < 0.5) {
        wfCol /= wfW;
        // Soft 1-cell horizontal ripple streaks bridging the reflected quay coping lip into the waterfall pillar
        float lipWave = 0.5 + 0.5 * sin(zz * 0.78 + x3 * 0.03 + t * 1.5);
        float dash = smoothstep(0.32, 0.70, vnoise(vec2(x3 / 24.0 + t * 0.06, zz / 3.2)));
        float lipBand = smoothstep(84.0 * uCell, 108.0 * uCell, dPlay) * (1.0 - smoothstep(116.0 * uCell, 142.0 * uCell, dPlay));
        float blend = clamp(wfW * 0.24, 0.0, 0.48) * lipBand * (0.35 + 0.65 * lipWave * dash);
        refl = mix(refl, max(refl, wfCol * vec3(0.92, 0.98, 1.0)), blend);
      }
    }
    // (Round 17 G1) Softly extend short wooden piling reflections past the flat deck-underside cutoff
    // with sinusoidal horizontal wave break-up and natural depth fade-out into Kagami's deep lake water.
    if (!isActor && atPlayPiling && dPlay >= 18.0 * uCell && dPlay <= 112.0 * uCell) {
      float extSpan = 64.0 * uNear.y * clamp(uZ, 0.45, 1.15);
      vec3 pCol = vec3(0.0);
      float pW = 0.0;
      for (int j = 1; j <= 6; j++) {
        float tj = float(j) / 6.0;
        float sy = rp.y - extSpan * tj;
        if (sy < wlPlay + 2.0 * uCell) continue;
        float waveA = (1.1 + 2.5 * tj) * (0.68 + 0.52 * sin(zz * 0.42 + t * 1.4));
        float sx = rp.x + floor(sin(ph * 0.9 + zz * 0.28 + float(j) * 1.55) * waveA / uCell + 0.5) * uCell;
        vec4 st = texelFetch(uRefl, ivec2(clamp(sx, 0.0, uRes.x - 1.0), uRes.y - 1.0 - sy), 0);
        float sLum = dot(st.rgb, vec3(0.299, 0.587, 0.114));
        if (st.a > 0.5 && sLum < 0.44) {
          float ripBreak = 0.52 + 0.48 * smoothstep(-0.25, 0.55, sin(zz * 0.72 + x3 * 0.05 + float(j) * 0.7 + t * 1.2));
          float wj = pow(1.0 - tj, 1.35) * ripBreak;
          pCol += st.rgb * wj;
          pW += wj;
        }
      }
      if (pW > 0.02) {
        pCol /= pW;
        float curLum = dot(refl, vec3(0.299, 0.587, 0.114));
        float pLum = dot(pCol, vec3(0.299, 0.587, 0.114));
        if (curLum > pLum) {
          float fadeOut = 1.0 - smoothstep(36.0 * uCell, 110.0 * uCell, dPlay);
          float tailMix = clamp(pW * 0.46, 0.0, 0.68) * fadeOut;
          refl = mix(refl, pCol, tailMix);
        }
      }
    }
  }
  // (Round 70 W-HUNT-70-04 #4) Also catch any olive deck-plank streak smeared downward by uNear.y right before waterTint
  if (openSpanDeck < 0.99 && uLip.y > 0.0 && !isActor && !atPlayPiling && dPlay > 0.0 && wideK < 0.8) {
    float dPlayW2 = dPlay / max(0.25, uZ * uLens);
    if (dPlayW2 >= 30.0 && dPlayW2 <= 104.0) {
      float yN1 = clamp(wlPlay + 6.0 * uCell, 0.0, uRes.y - 1.0);
      float yN2 = clamp(wlPlay + 18.0 * uCell, 0.0, uRes.y - 1.0);
      if (texelFetch(uRefl, ivec2(clamp(p.x, 0.0, uRes.x - 1.0), uRes.y - 1.0 - yN1), 0).a < 0.5
       && texelFetch(uRefl, ivec2(clamp(p.x, 0.0, uRes.x - 1.0), uRes.y - 1.0 - yN2), 0).a < 0.5) {
        float warmSmear = smoothstep(0.025, 0.12, max(refl.r, refl.g * 0.92) - refl.b);
        float spanEnv2 = smoothstep(30.0, 40.0, dPlayW2) * (1.0 - smoothstep(82.0, 104.0, dPlayW2));
        openSpanDeck = max(openSpanDeck, warmSmear * spanEnv2 * (1.0 - wideK));
      }
    }
  }
  refl *= uMirrorTint;
  // the water's own colour: pale at the horizon, deep jade near
  // (r011) wide: the depth ramp compressed, so the near strip lands about at the body, not the deep
  float kb = mix(k, k * 0.55, wideK);
  vec3 body = mix(uShallow, uBody, smoothstep(0.0, 0.5, kb));
  body = mix(body, uDeep, smoothstep(0.45, 1.1, kb));
  // how much it mirrors: nearly all far away, still most of it near (a still lake)
  float rs = mix(0.96, mix(0.55, 0.82, uStill), pow(k, 0.8)) * (1.0 - 0.25 * ruff);
  // (r011) wide: the strip mirrors the same pale sky and karst as the water above it
  rs = mix(rs, max(rs, 0.86), wideK);
  // (Round 68 + W-HUNT-03) Natural depth-below-waterline horizontal pixel shimmer slicing & vertical Fresnel/water-tint fade:
  // Reflections stay crisp near y = waterY, then progressively break into horizontal ripple shimmer bands and
  // dissolve deep inverted mountain peaks & pier deck bands smoothly into the lake palette (sparing actor clarity).
  float isObj = (a0 > 0.5 || isActor) ? 1.0 : 0.0;
  float depthFade = smoothstep(6.0 * uCell, 108.0 * uCell, dLocal) * (1.0 - wideK * 0.75);
  if (isObj > 0.5 && depthFade > 0.01) {
    float bandWave = sin(zz * 0.68 + x3 * 0.022 + t * 1.35 + nMid * 3.8) * 0.6
                   + sin(zz * 1.42 - x3 * 0.045 - t * 1.85 + nLow * 2.5) * 0.4;
    float bandNoise = vnoise(vec2(x3 / 28.0 + t * 0.08, zz * 0.34));
    float troughMask = smoothstep(0.15, 0.60, bandWave * 0.5 + 0.5) * smoothstep(0.28, 0.70, bandNoise);
    float sliceAmt = depthFade * mix(0.42, 0.56, 1.0 - uStill) * (isActor ? 0.55 : 1.0) * rippleVis * zSoft;
    rs *= 1.0 - troughMask * sliceAmt;
    vec3 waterTint = mix(body, uDeep, 0.30);
    float tintAmt = depthFade * mix(0.40, 0.52, 1.0 - uStill) * (isActor ? 0.60 : 1.0);
    refl = mix(refl, mix(refl * vec3(0.84, 0.93, 1.0), waterTint, 0.52), quant(tintAmt, 4.0, dpc));
  }
  // (Round 69+70 W-HUNT-70-04 #4) Suppress detached muddy-olive open-span jetty deck reflection between pilings
  // at BOTH 1x and 2x Catch zoom (using pre-tint openSpanDeck mask; pilings, actors, boats & shores stay 100% crisp!)
  if (openSpanDeck > 0.02) {
    vec3 underShade = mix(body, uDeep * vec3(0.80, 0.90, 0.98), 0.30);
    refl = mix(refl, underShade, openSpanDeck * 0.90);
    rs *= 1.0 - openSpanDeck * 0.58;
  }
  float gap;
  if (uLook.w > 0.0) {
    // (kagami9 r1) ripple marks: sparse broken dashes of varied length lying along the water, none
    // in the far mirror, a few more toward the viewer (in the bands, most), calmed on zoom-out
    float lane = floor(zz / max(0.6, 1.2 * r));
    float len = 10.0 + 34.0 * hash2(vec2(lane, 3.3));
    float seg = floor((x3 + 97.0 * hash2(vec2(lane, 7.9)) + t * (1.0 + 2.0 * hash2(vec2(lane, 1.1)))) / len);
    float dens = mix(0.0, 0.06, smoothstep(0.5, 1.5, r)) * (1.0 + 4.0 * band) * smoothstep(0.20, 0.52, uZ) * rippleVis;
    gap = step(1.0 - dens, hash2(vec2(seg, lane))) * smoothstep(0.42, 0.7, r);
  } else {
    // short gaps where a ripple faces the sky (world-anchored in x3 & zz, Nyquist-damped)
    gap = step(0.86 - 0.08 * k, vnoise(vec2(wx * 1.3 + t * 0.4, zz * 0.45))) * rippleVis;
    if (uNear.z > 0.0) gap *= mix(1.0, band, smoothstep(0.4, 0.8, k));
  }
  rs *= 1.0 - gap * 0.35;
  // (round 7) the shallows before the land holding the water: the lake bed rising to it, stone seen
  // through the water, in two steps whose edges wander along the shore (world-anchored: a stretch of
  // depth, so they hold still on the water while the camera moves), the mirror weaker over them
  float ledge = 0.0, w2 = 0.0;
  float dEndW = dEnd + 18.0 * (vnoise(vec2(zz / 6.0, 2.1)) - 0.5) + 7.0 * (vnoise(vec2(zz / 2.2, 8.7)) - 0.5);
  if (shelfW > 0.0) {
    float w1 = shelfW * (0.22 + 0.3 * vnoise(vec2(zz / 9.0, 3.3)) + 0.08 * vnoise(vec2(zz / 2.5, 5.7)));
    w2 = shelfW * (0.6 + 0.45 * vnoise(vec2(zz / 14.0, 4.4)) + 0.1 * vnoise(vec2(zz / 3.0, 6.1)));
    ledge = dEndW < w1 ? 2.0 : dEndW < w2 ? 1.0 : 0.0;
    rs *= 1.0 - 0.12 * ledge * uShore.x;
  }
  float rl = foot > 0.0 ? 1.0 : quant(rs, 5.0, dpc);
  vec3 c = mix(body, refl, rl);
  // (Round 68 + Round 73 + Round 78 #1124) Smooth liquid shoreline entry: organically wobbling wet-rock
  // submerged contact gradient (dLocal = 0..8.6 * uCell) + delicate translucent water-lap ripple highlight
  // across back, mid & play planes so islands, karsts & pilings physically enter translucent water without a ruled cut.
  if (dLocal < 9.5 * uCell && activeWl > uHz + 0.5 && a0 > 0.5 && wideK < 0.85) {
    float menWobble = vnoise(vec2(x3 / 18.0 + t * 0.05, activeWl * 0.05)) * 0.62
                    + vnoise(vec2(x3 / 6.5 - t * 0.09, activeWl * 0.11 + 2.3)) * 0.38;
    float menReach = (3.8 + 4.8 * menWobble) * uCell;
    float menAmt = (1.0 - smoothstep(0.0, menReach, dLocal)) * (0.68 + 0.32 * menWobble) * (1.0 - wideK) * mix(0.46, 0.36, uStill);
    vec3 menCol = mix(c * vec3(0.56, 0.69, 0.79), uDeep * 0.68, 0.38);
    c = mix(c, menCol, quant(menAmt, 5.0, dpc));
    float lapY = (1.1 + 2.4 * menWobble) * uCell;
    float lapBand = (1.0 - smoothstep(0.0, 1.9 * uCell, abs(dLocal - lapY)))
                  * smoothstep(0.38, 0.78, vnoise(vec2(x3 / 12.0 + t * 0.11, activeWl * 0.09 + 6.1)))
                  * (1.0 - wideK);
    c = mix(c, mix(uShallow, uGlint, 0.52), lapBand * 0.24);
    if (dLocal < 1.8 * uCell) {
      float menGlint = (1.0 - smoothstep(0.0, 1.8 * uCell, dLocal)) * smoothstep(0.54, 0.84, vnoise(vec2(x3 / 15.0 - t * 0.08, activeWl * 0.12 + 3.7))) * (1.0 - wideK);
      c = mix(c, mix(uShallow, uGlint, 0.45), menGlint * 0.28);
    }
  }
  if (uLip.y <= 0.0 && !isActor && dPlay >= 2.0 * uCell && dPlay < 48.0 * uCell && a0 > 0.5 && wideK < 0.6) {
    float subEnv = smoothstep(2.0 * uCell, 9.0 * uCell, dPlay) * (1.0 - smoothstep(28.0 * uCell, 48.0 * uCell, dPlay));
    float subWave = smoothstep(0.54, 0.82, vnoise(vec2(x3 / 18.0 + t * 0.12, zz * 0.24)) * 0.6 + vnoise(vec2(x3 / 7.5 - t * 0.16, zz * 0.52 + 2.1)) * 0.4);
    float subLum = dot(refl, vec3(0.299, 0.587, 0.114));
    float subMask = subEnv * subWave * (1.0 - smoothstep(0.46, 0.68, subLum)) * (1.0 - wideK);
    c = mix(c, mix(uShallow, vec3(0.52, 0.84, 0.88), 0.45), subMask * 0.22);
  }
  // (Round 74 W-HUNT-74-05 #3) Hoai Pho 205.0 H East Cliff dark-slate shoreline taper & cool cliff reflection:
  // breaks up the dead-horizontal bright-cliff waterline scissor cut with an organic wet-slate contact shadow!
  if (uLip.y <= 0.0 && !isActor && dPlay >= 0.0 && eastDist < 220.0 && wideK < 0.6) {
    float ecMask = (1.0 - smoothstep(85.0, 220.0, eastDist + (vnoise(vec2(x3 / 18.0, zz * 0.14)) - 0.5) * 42.0)) * (1.0 - wideK);
    float ecReach = (6.0 + 7.5 * vnoise(vec2(x3 / 12.0 + t * 0.03, 4.7)) + 3.0 * vnoise(vec2(x3 / 4.2, 8.1))) * uCell;
    float ecMen = (1.0 - smoothstep(0.0, ecReach, dPlay)) * ecMask;
    if (ecMen > 0.01) {
      c = mix(c, uDeep * vec3(0.38, 0.50, 0.60), quant(ecMen * 0.72, 4.0, dpc));
    }
    if (a0 > 0.5 && ecMask > 0.02) {
      float ecReflShade = ecMask * (1.0 - smoothstep(14.0 * uCell, 128.0 * uCell, dPlay)) * 0.34;
      c = mix(c, c * vec3(0.68, 0.78, 0.88), quant(ecReflShade, 4.0, dpc));
    }
  }
  // (kagami9 r1, the critic's W1-8; reference 4's foreground water) the broken reflections of the
  // near foliage overhanging the water beyond the frame's top: fade out cleanly as the camera pulls
  // back into the sky so zoomed-out water stays clear of sub-pixel canopy specks
  float lipW = uLip.w * smoothstep(0.42, 0.78, uZ);
  if (lipW > 0.0 && r > 1.0) {
    float qBy = uFocus.y + (uRes.y - uFocus.y) / uLens;
    float irB = max(0.0, denom / max(1.0, qBy - uHz) - 1.0 / uZ + 1.0);
    float fR = (1.0 / r - irB) / max(0.05, 1.0 - irB);
    if (fR < 0.5) {
      float laneC = floor(zz / max(0.6, 1.4 * r));
      float X = x3 + (hash2(vec2(laneC, 4.2)) - 0.5) * 10.0 * smoothstep(1.05, 1.8, r);
      float cw = 72.0, j0 = floor(X / cw), top = 0.0;
      for (int kk = -2; kk <= 2; kk++) {
        float j = j0 + float(kk);
        if (hash2(vec2(j, 0.7)) < 0.18) continue;
        float cx = (j + hash2(vec2(j, 1.7))) * cw;
        float tj = smoothstep(0.3, 0.62, vnoise(vec2(cx / 520.0, 3.9)) * 0.7 + vnoise(vec2(cx / 170.0, 6.1)) * 0.3);
        if (tj < 0.05 + 0.5 * hash2(vec2(j, 8.1))) continue;
        float hw = cw * (0.45 + 0.9 * hash2(vec2(j, 2.9)));
        float hh = (0.25 + 0.75 * hash2(vec2(j, 5.3)) * hash2(vec2(j, 6.6))) * mix(0.55, 1.0, tj);
        float uu = (X - cx) / hw;
        if (abs(uu) < 1.0) top = max(top, hh * pow(1.0 - uu * uu, 0.8));
      }
      float cw2 = 17.0, i0 = floor(X / cw2), bump = 0.0;
      for (int kk = -1; kk <= 1; kk++) {
        float j = i0 + float(kk);
        float cx = (j + hash2(vec2(j, 11.7))) * cw2;
        float hw = cw2 * (0.5 + 0.7 * hash2(vec2(j, 12.9)));
        float uu = (X - cx) / hw;
        if (abs(uu) < 1.0) bump = max(bump, (0.3 + 0.7 * hash2(vec2(j, 13.3))) * sqrt(1.0 - uu * uu));
      }
      float cw3 = 6.0, i3 = floor(X / cw3), tuft = 0.0;
      for (int kk = -1; kk <= 1; kk++) {
        float j = i3 + float(kk);
        float cx = (j + hash2(vec2(j, 21.7))) * cw3;
        float hw = cw3 * (0.5 + 0.8 * hash2(vec2(j, 22.9)));
        float uu = (X - cx) / hw;
        if (abs(uu) < 1.0) tuft = max(tuft, hash2(vec2(j, 23.3)) * sqrt(1.0 - uu * uu));
      }
      top = top > 0.02 ? top + 0.3 * bump + 0.1 * tuft - 0.2 + 0.04 * (hash2(vec2(floor(X / 3.0), 9.9)) - 0.5) : top;
      float sprig = step(0.93, hash2(vec2(floor(X / 4.0), 14.1))) * 0.12 * step(0.1, top);
      float reachC = max(top, top + sprig) * 0.36;
      if (fR < reachC) {
        float into = 1.0 - fR / max(0.01, reachC);
        vec3 leaf = mix(uDeep * vec3(0.42, 0.56, 0.5), vec3(0.13, 0.24, 0.21), 0.35);
        float cl = vnoise(vec2(X / 6.0, fR * 40.0)) * 0.6 + vnoise(vec2(X / 2.5, fR * 14.0)) * 0.4;
        leaf *= mix(1.12, 0.84, smoothstep(0.25, 0.75, into)) * (0.9 + 0.2 * step(0.55, cl));
        float hole = step(mix(0.86, 0.975, smoothstep(0.0, 0.5, into)), hash2(vec2(floor(X / 3.0), floor(fR * 120.0))));
        float a = lipW * mix(0.5, 0.9, smoothstep(0.0, 0.3, into)) * (1.0 - 0.8 * hole);
        a *= 1.0 - 0.75 * max(gap, band);
        c = mix(c, leaf, quant(a, 4.0, dpc));
      }
    }
  }
  // (kagami9 r1, W1-2) the land's foot under the water past the hand-over
  if (hand > 0.0 && q.y >= hand) {
    float under = (q.x - uHold[0].x) / max(0.3, s);
    float reachF = 16.0 + 48.0 * vnoise(vec2(x3 / 19.0, 3.7)) + 8.0 * hash2(vec2(floor(x3 / 4.0), 5.5));
    float sub = (1.0 - smoothstep(0.0, reachF, (q.y - hand) / max(0.3, s))) * smoothstep(-36.0, 6.0, under);
    c = mix(c, uDeep * vec3(0.5, 0.58, 0.62), quant(sub * 0.85, 4.0, dpc));
  }
  // (W1-3) under the back plane's waterline the land standing in the lake goes on down under the surface
  // (only where back-plane land actually starts at uFeet.x, never across a continuous mid-plane reflection)
  if (uEdge.x > 0.0 && uFeet.x > 0.0) {
    float dd = q.y - uFeet.x;
    float bw = 7.0 + 9.0 * vnoise(vec2(x3 / 37.0, 2.2));
    float blk = floor(x3 / bw + 0.6 * vnoise(vec2(x3 / 11.0, 3.1)));
    float kS = uCell * floor((1.0 + 13.0 * hash2(vec2(blk, 4.9)) * hash2(vec2(blk, 5.7)) + 3.0 * vnoise(vec2(x3 / 3.0, 1.7))) * clamp(uZ, 0.5, 2.0) / uCell + 0.5);
    if (dd >= 0.0 && dd < kS) {
      vec4 mb = texelFetch(uRefl, ivec2(p.x, uRes.y - 1.0 - clamp(uFeet.x + 1.0, 0.0, uRes.y - 1.0)), 0);
      vec4 ma1 = texelFetch(uRefl, ivec2(p.x, uRes.y - 1.0 - clamp(uFeet.x - 1.0, 0.0, uRes.y - 1.0)), 0);
      vec4 ma2 = texelFetch(uRefl, ivec2(p.x, uRes.y - 1.0 - clamp(uFeet.x - 2.0, 0.0, uRes.y - 1.0)), 0);
      bool landAbove = (ma1.a > 0.5 && dot(ma1.rgb, vec3(0.3, 0.55, 0.15)) < 0.78) || (ma2.a > 0.5 && dot(ma2.rgb, vec3(0.3, 0.55, 0.15)) < 0.78);
      if (!landAbove && mb.a > 0.5 && dot(mb.rgb, vec3(0.3, 0.55, 0.15)) < 0.78) {
        float sub = 1.0 - dd / kS;
        vec3 under = mix(mb.rgb * vec3(0.5, 0.62, 0.68), uDeep * 0.7, 0.25 + 0.45 * (1.0 - sub));
        c = mix(c, under, quant(0.68 * pow(sub, 0.85), 3.0, dpc));
      }
    }
  }
  // (W1-7) the land holding the water shades the water at its feet
  if (uEdge.w > 0.0 && held && dEnd >= 0.0) {
    float wS = 6.0 + 46.0 * vnoise(vec2(zz / 3.0, 1.1)) * vnoise(vec2(zz / 11.0, 7.4));
    float sh = (1.0 - smoothstep(0.0, wS, max(0.0, dEndW))) * uEdge.w;
    c = mix(c, c * vec3(0.56, 0.64, 0.7), quant(sh, 3.0, dpc));
  }
  if (ledge > 0.0) {
    // pale, warm stone seen through the shallows, feathered softly across hold hand-overs (0 rectangular seam!)
    float holdYFade = smoothstep(-4.0 * uCell, 22.0 * uCell, dHoldY + (vnoise(vec2(x3 / 28.0, 5.4)) - 0.5) * 14.0 * uCell);
    vec3 stone = mix(uShallow, vec3(0.74, 0.71, 0.58), uShore.z);
    c = mix(c, stone, uShore.x * holdYFade * (ledge > 1.5 ? 0.22 : 0.11));
  }
  // lapping lines: short, thin, broken, drifting in toward the land, on the shelf and a little out
  if (shelfW > 0.0 && uShore.y > 0.0 && dEnd < w2 * 1.3) {
    float lr = floor(zz / 1.5);
    float on = step(0.72, hash2(vec2(lr, 6.7))) * step(fract(zz / 1.5), 0.45);
    float rare = uEdge.w > 0.0 ? 0.86 : 0.62, sl = uEdge.w > 0.0 ? 0.45 : 1.0;
    float seg = hash2(vec2(lr * 1.9, floor((dEnd + t * 2.5 + 40.0 * hash2(vec2(lr, 8.1))) / ((9.0 + 9.0 * hash2(vec2(lr, 3.9))) * sl))));
    float lap = on * step(rare, seg) * (1.0 - smoothstep(w2 * 0.5, w2 * 1.3, dEnd)) * rippleVis;
    c = mix(c, mix(uShallow, uGlint, 0.4), 0.5 * lap * uShore.y);
  }
  // sun glints on the ripples nearer the viewer (R69 DEX P0: strictly horizontal screen-aligned 1-art-px
  // gentle sideways-drifting sunlit wavelets — dy = 1 art cell, dx = 3..7 art px, ZERO radial camera-dashing lines!)
  float lum = dot(refl, vec3(0.3, 0.55, 0.15));
  float xArt = pc.x + floor(uCx * s / uCell + 0.5);
  // (kagami9 r1, W1-12 + Round 72 W-HUNT-72-06) the one sun's path on the water: wide noise-broken Gaussian falloff
  float sunPath = 0.0;
  if (uSunW.z > 0.0) {
    float sunWave = vnoise(vec2(zz / 6.0, 8.8)) * 0.65 + vnoise(vec2(x3 / 180.0 + t * 0.02, zz / 14.0 + 3.1)) * 0.35;
    float hw = mix(64.0, 340.0, smoothstep(0.05, 1.6, r)) * (0.78 + 0.48 * sunWave);
    float dxs = (q.x - uSunW.x + 0.38 * hw * (vnoise(vec2(zz / 3.5, 4.1)) - 0.5)) / hw;
    sunPath = exp(-dxs * dxs * 1.4) * uSunW.z;
  }
  float glVis = smoothstep(0.24, 0.55, uZ) * rippleVis;
  float sPrev = (q.y - uCell / uLens - uHz) / denom;
  if (glVis > 0.02 && k > 0.15 && sPrev > 0.0) {
    float gz = 8.5;
    float zzPrev = 600.0 * (1.0 / sPrev - 1.0 / uZ + 1.0);
    float dzRow = zzPrev - zz;
    float gcz = floor(zz / gz);
    float laneFade = 1.0 - smoothstep(gz * 0.25, gz * 0.95, dzRow);
    if (dzRow > 0.0 && laneFade > 0.01 && floor(zzPrev / gz) != gcz) {
      float gw = 15.0 + 13.0 * hash2(vec2(gcz * 1.73 + 11.3, 4.17));
      float gxOff = 137.0 * hash2(vec2(gcz * 2.31 + 5.7, 9.43));
      float driftDir = hash2(vec2(gcz * 1.19, 6.1)) < 0.5 ? -1.0 : 1.0;
      float gxU = (xArt + gxOff + t * 1.1 * driftDir) / gw;
      float gcx = floor(gxU);
      float gxf = fract(gxU);
      float glPhase = hash2(vec2(gcx * 1.37 + 19.1, gcz * 3.19 + 7.3));
      float glTick = floor(t * (0.45 + 0.55 * glPhase) + glPhase * 13.0);
      float gl = hash2(vec2(gcx * 2.13 + glTick * 0.71, gcz * 4.37 + glTick * 1.93));
      float dashPx = 3.0 + 4.5 * hash2(vec2(gcx * 3.11 + 2.7, gcz * 1.97));
      float dashW = min(0.55, dashPx / gw);
      float glBand = uNear.z <= 0.0 ? 1.0 : max(smoothstep(0.55, 0.92, band), (1.0 - smoothstep(0.36, 0.62, k)) * 0.65);
      float glOn = mix(1.0, 0.958 - 0.024 * k * lum, glVis);
      if (gl > glOn && glBand > 0.01 && gxf > 0.14 && gxf < 0.14 + dashW) {
        c = mix(c, uGlint, 0.65 * glVis * laneFade * glBand);
      }
    }
  }
  if (sunPath > 0.005) {
    // (Round 71+72 W-HUNT-72-06) Wide organic 2-octave noise-broken sunlit sheen (zero diagonal cone cut in open water)
    float sunWob = 0.68 + 0.32 * (vnoise(vec2(x3 / 72.0 + t * 0.03, zz * 0.06)) * 0.65 + vnoise(vec2(x3 / 28.0 - t * 0.04, zz * 0.16 + 2.4)) * 0.35);
    c = mix(c, vec3(0.96, 0.95, 0.89), 0.12 * sunPath * (1.0 - 0.4 * k) * sunWob);
    if (r > 0.42 && sPrev > 0.0 && glVis > 0.02) {
      float zA = 600.0 * (1.0 / sPrev - 1.0 / uZ + 1.0);
      float dzSun = zA - zz;
      // constant world-depth lane spacing so lanes never slide or strobe as zoom changes
      float LW = 9.0;
      float glFade = (1.0 - smoothstep(LW * 0.25, LW * 0.95, dzSun)) * glVis;
      float lane = floor(zz / LW);
      if (dzSun > 0.0 && glFade > 0.01 && floor(zA / LW) != lane) {
        float lenD = 12.0 + 12.0 * hash2(vec2(lane * 1.43, 5.1)) * hash2(vec2(lane * 2.11, 6.3));
        float su = (xArt + 53.0 * hash2(vec2(lane * 1.87, 2.3)) + t * 1.35 * (hash2(vec2(lane, 7.7)) - 0.5)) / lenD;
        float segD = floor(su);
        float sf = fract(su);
        float tw = floor(t * (0.5 + 0.9 * hash2(vec2(segD, lane))) + 7.0 * hash2(vec2(lane, segD + 0.5)));
        float hG = hash2(vec2(segD * 1.31 + tw * 0.173, lane * 0.71 + tw * 3.1));
        // (in patches where the ripples happen to face the sun, drifting slowly)
        float patchG = smoothstep(0.38, 0.72, vnoise(vec2(x3 / 46.0 + t * 0.04, zz / 14.0)));
        float dens = 0.34 * sunPath * smoothstep(0.42, 0.8, r) * (1.0 - 0.45 * smoothstep(1.2, 2.2, r)) * (1.0 + 1.5 * band) * (0.15 + 1.25 * patchG) * step(0.38, hash2(vec2(lane, 9.9))) * glFade;
        float sDash = min(0.55, (3.0 + 5.0 * hash2(vec2(segD * 2.1, lane + 1.7))) / lenD);
        if (hG > 1.0 - dens && sf > 0.15 && sf < 0.15 + sDash) c = mix(c, vec3(1.0, 0.975, 0.9), mix(0.52, 0.82, hash2(vec2(segD, lane + 0.3))) * glFade);
      }
    }
  }
  // (round 6 + Round 68/72 W-HUNT-72-06) soft horizontal breeze patches (smooth noise, zero hard step cutoff)
  float bandWisp = smoothstep(0.32, 0.74, vnoise(vec2(x3 / 44.0 + t * 0.18, zz * 0.28)));
  c = mix(c, mix(uShallow, uHaze, 0.45), 0.07 * band * bandWisp);
  // graduated azure-to-emerald-cyan shoreline depth transition + painterly wide-zoom water life
  float wideAmt = 1.0 - smoothstep(0.10, 0.44, uZ);
  {
    float shoreDist = min(westDist, eastDist);
    // (Round 71 W-HUNT-71-07 #1) Apply emerald shoreline belt only at wide panoramic zoom (wideAmt > 0.01) so
    // close-zoom open lake/harbour never shows a diagonal shoreDist step cut (02c, 13b).
    if (wideAmt > 0.01) {
      float coveWob = 360.0 * (vnoise(vec2(x3 / 320.0, zz * 0.018 + 1.4)) - 0.5)
                    + 160.0 * (vnoise(vec2(x3 / 110.0, zz * 0.055 + 6.2)) - 0.5)
                    + 56.0  * (vnoise(vec2(x3 / 36.0,  zz * 0.14  + 2.9)) - 0.5);
      float shallowBelt = (1.0 - smoothstep(0.0, 1550.0, shoreDist + coveWob)) * smoothstep(0.16, 0.72, r);
      vec3 emeraldShallow = mix(uShallow, vec3(0.36, 0.84, 0.82), 0.36);
      c = mix(c, mix(c, emeraldShallow, 0.38), quant(shallowBelt * 0.74 * wideAmt, 8.0, dpc));
    }
    // soft feathered shoreline lap & foam near Kagami's east rocky cove (sparing Hoai Pho East Cliff dark-slate taper!)
    float eastWob = 36.0 * (vnoise(vec2(r * 11.0 + t * 0.08, 6.3)) - 0.5);
    float eastLap = (1.0 - smoothstep(0.0, 140.0, eastDist + eastWob)) * smoothstep(0.28, 0.9, r);
    if (uLip.y > 0.0 && eastLap > 0.01) {
      float foamBand = smoothstep(0.52, 0.88, eastLap) * step(0.42, vnoise(vec2(x3 / 38.0 + t * 0.14, r * 14.0)));
      c = mix(c, mix(uDeep * vec3(0.76, 0.88, 0.92), uShallow, 0.35), quant(eastLap * 0.42, 3.0, dpc));
      c = mix(c, mix(uShallow, uGlint, 0.65), foamBand * 0.48);
    }
    // (Round 73 W-HUNT-73-04) Organic wet-cliff contact shade & subtle shoreline lap on West Shore foreground water
    // (r >= 0.95) so water laps darkly into op.rock's stratified base instead of slicing a sharp 90-deg cutoff!
    if (uStill > 0.8 && r >= 0.94 && westDist < 120.0) {
      float westWob = 26.0 * (vnoise(vec2(r * 13.0 + t * 0.06, 2.9)) - 0.5);
      float westLap = (1.0 - smoothstep(0.0, 92.0, westDist + westWob)) * smoothstep(0.94, 1.04, r);
      if (westLap > 0.01) {
        c = mix(c, uDeep * vec3(0.54, 0.68, 0.76), quant(westLap * 0.52, 3.0, dpc));
        float wFoam = smoothstep(0.68, 0.94, westLap) * smoothstep(0.46, 0.78, vnoise(vec2(x3 / 28.0 - t * 0.10, r * 16.0 + 1.3)));
        c = mix(c, mix(uShallow, uGlint, 0.50), wFoam * 0.32);
      }
    }
  }
  if (wideAmt > 0.01) {
    // broad low-frequency world-anchored wind-sheen light lanes & deeper cerulean troughs (zero 1px shimmer)
    float rDepth = 1.0 / max(0.10, r);
    float warpW = 0.42 * (vnoise(vec2(x3 / 1900.0 + t * 0.008, 2.7)) - 0.5);
    float w1 = vnoise(vec2(x3 / 1050.0 + t * 0.014, rDepth * 1.45 + warpW));
    float w2 = vnoise(vec2(x3 / 440.0 - t * 0.020, rDepth * 2.9 + 5.1));
    float laneVal = w1 * 0.64 + w2 * 0.36;
    float waterMask = smoothstep(0.09, 0.36, r);
    float crest = smoothstep(0.52, 0.76, laneVal) * waterMask * wideAmt;
    float trough = (1.0 - smoothstep(0.24, 0.48, laneVal)) * waterMask * wideAmt;
    c = mix(c, mix(uShallow, uGlint, 0.46), quant(crest * 0.42, 4.0, dpc));
    c = mix(c, mix(c * vec3(0.78, 0.89, 1.04), uDeep, 0.36 * (1.0 - 0.8 * wideK)), quant(trough * 0.38, 4.0, dpc));
    // soft luminous sunlit shimmer ribbons drifting gently under the sun
    if (uSunW.z > 0.0) {
      float rib1 = vnoise(vec2(x3 / 360.0 + t * 0.045, rDepth * 4.4 + 1.9));
      float rib2 = vnoise(vec2(x3 / 160.0 - t * 0.06, rDepth * 7.2 + 8.4));
      float rib = smoothstep(0.54, 0.78, rib1 * 0.65 + rib2 * 0.35) * sunPath * smoothstep(0.11, 0.44, r) * wideAmt;
      c = mix(c, mix(uGlint, vec3(1.0, 0.985, 0.93), 0.58), quant(rib * 0.64, 4.0, dpc));
    }
  }
  // (round 6) the near water darker and cooler toward the camera, in a few flat steps
  if (uNear.x > 0.0) {
    float nk = (uLook.x > 0.5 ? smoothstep(0.85, 2.6, r) : smoothstep(1.0, 1.8, r)) * uNear.x;
    c = mix(c, c * vec3(0.66, 0.77, 0.87), quant(nk * (1.0 - 0.8 * wideK), 4.0, dpc));
  }
  // (kagami9 r1, W1-8) the foreground water darkens further toward the viewer, as reference 4's
  if (uEdge.z > 0.0) {
    float nk2 = smoothstep(1.02, 1.85, r);
    if (r > 1.0) {
      float qBy2 = uFocus.y + (uRes.y - uFocus.y) / uLens;
      float irB2 = max(0.0, denom / max(1.0, qBy2 - uHz) - 1.0 / uZ + 1.0);
      float fR2 = (1.0 / r - irB2) / max(0.05, 1.0 - irB2);
      nk2 = max(nk2, 0.8 * (1.0 - smoothstep(0.0, 0.55, fR2)) * smoothstep(0.25, 0.55, uZ));
    }
    c = mix(c, c * vec3(0.6, 0.7, 0.78), quant(nk2 * uEdge.z * (1.0 - 0.8 * wideK), 4.0, dpc));
  }
  // (r011) wide: where the strip meets land. Its ends: the last 2 cells shaded toward the deep (the
  // contact), one broken cell of foam just off the east end; its front edge: a broken wet light
  // just over where the water stops (dashes fixed on the water, never a ruler)
  if (wideK > 0.0) {
    // the strip lifted toward the far water's pale value, most at the play plane's row and less
    // toward the viewer: a gentle darkening on, never a saturated band
    float lift2 = 0.54 * wideK * (0.55 + 0.45 * tS) * smoothstep(0.9, 1.2, r);
    c = mix(c, mix(uShallow, uBody, 0.2), quant(lift2, 4.0, dpc));
  }
  if (wideK > 0.0 && r > 1.0) {
    float wPx = westDist * pxS, ePx = eastDist * pxS;
    if (min(wPx, ePx) < 2.0 * uCell) c = mix(c, uDeep * 0.8, 0.6 * wideK);
    else if (ePx < 3.0 * uCell && hash2(vec2(floor(tS * 9.0), 2.2)) > 0.4) c = mix(c, mix(uShallow, uGlint, 0.6), 0.8 * wideK);
    if (eR < lift + 2.0 * uCell && hash2(vec2(floor(x3 / 26.0), floor(eR / uCell) + 3.0)) > 0.45) c = mix(c, uGlint, 0.5 * wideK);
  }
  // haze with distance, stepped (round 6: the farthest rows melt into the haze, the edge wandering,
  // so the lake's far edge never rules a line across the frame)
  float fog = (1.0 - smoothstep(0.03, 0.9, r)) * 0.7;
  if (uNear.w > 0.0) {
    float rowFar = uHz + denom / (1.0 / uDepth.y + 1.0 / uZ - 1.0);
    float reach = 26.0 + 30.0 * vnoise(vec2(x3 / 2400.0, 1.7)) + 12.0 * vnoise(vec2(x3 / 600.0, 4.2));
    fog = max(fog, uNear.w * (1.0 - smoothstep(0.0, reach, q.y - rowFar)));
  }
  if (uEdge.y > 0.0) {
    float rowF = uHz + denom / (1.0 / uEdge.y + 1.0 / uZ - 1.0);
    float reachH = (16.0 + 64.0 * vnoise(vec2(x3 / 1500.0, 5.1)) + 18.0 * vnoise(vec2(x3 / 330.0, 8.3))) * clamp(uZ, 0.4, 2.0);
    fog = max(fog, 0.92 * (1.0 - smoothstep(-2.0, reachH, q.y - rowF)));
  }
  vec3 haze = uHaze;
  if (uSunW.w > 0.0) {
    float dsx = (q.x - uSunW.x) / (uRes.x * 0.2);
    float under = exp(-dsx * dsx) * uSunW.w;
    haze = mix(haze, vec3(1.0, 0.975, 0.92), under * 0.7);
    fog = min(1.0, fog + 0.22 * under * (1.0 - smoothstep(0.05, 0.6, r)));
  }
  c = mix(c, haze, quant(fog * (1.0 - 0.6 * foot), 6.0, dpc));
  // (Round 4 + Round 70/71/72/73 W-HUNT-73-04, Western Pass & Citadel East-Bay seams) broad organic multi-octave
  // alpha + tint feathers along distant far-west open sea (r < 0.985, where op.sea sits behind water — NEVER
  // semi-transparent over dry op.rock cliff below wlPlay!) and unheld far-east (eastDist < 540, under NB3 Citadel);
  // plus a crisp 16px organic rock-toe taper where foreground water (r >= 0.95) meets West Shore op.rock!
  float wa = 1.0;
  float westGate = 1.0 - smoothstep(0.90, 0.985, r);
  if (uStill > 0.8 && westGate > 0.01 && westDist < 980.0) {
    float wNoise = (vnoise(vec2(x3 / 140.0, r * 5.2)) - 0.5) * 320.0
                 + (vnoise(vec2(x3 / 52.0,  r * 14.5 + 3.1)) - 0.5) * 115.0
                 + (vnoise(vec2(x3 / 18.0,  r * 32.0 + 7.4)) - 0.5) * 34.0;
    float wf = clamp((westDist + wNoise) / 820.0, 0.0, 1.0);
    float wAlpha = mix(1.0, wf * wf * (3.0 - 2.0 * wf), westGate);
    c = mix(mix(uBody, uShallow, 0.52), c, smoothstep(0.08, 0.90, wAlpha));
    wa = wAlpha;
    if (wa <= 0.01) discard;
  } else if (uStill > 0.8 && r >= 0.95 && westDist < 24.0) {
    float wToeN = (vnoise(vec2(x3 / 9.0, r * 36.0)) - 0.5) * 12.0;
    float wToe = smoothstep(0.0, 16.0, westDist + wToeN);
    wa = min(wa, wToe);
    if (wa <= 0.01) discard;
  }
  if (uStill > 0.8 && !held && r < 0.98 && eastDist < 540.0) {
    float eNoise = (vnoise(vec2(x3 / 72.0, r * 8.5 + 3.7)) - 0.5) * 210.0 + (vnoise(vec2(x3 / 22.0, r * 24.0 + 7.1)) - 0.5) * 58.0;
    float ef = clamp((eastDist + eNoise) / 460.0, 0.0, 1.0);
    float eAlpha = ef * ef * (3.0 - 2.0 * ef);
    // Softly lift into pale waterfall-bay mist tone as mirror water feathers into MID_SEA
    c = mix(mix(uHaze, uShallow, 0.35), c, smoothstep(0.12, 0.88, eAlpha));
    wa = min(wa, eAlpha);
    if (wa <= 0.01) discard;
  }
  o = vec4(c * wa, wa);
}`;

export interface MistBand {
  row: number;
  half: number;
  density: number;
  drift: number;
}

export interface WaterDraw {
  hz: number;
  eye: number;
  wy: number;
  z: number;
  cx: number;
  lens: number;
  focus: [number, number];
  ext: [number, number, number, number];
  depth: [number, number];
  rows: [number, number];
  time: number;
  deep: [number, number, number];
  body: [number, number, number];
  shallow: [number, number, number];
  haze: [number, number, number];
  glint: [number, number, number];
  /** Multiplies the mirrored colour (default [1, 1, 1]). */
  mirror?: [number, number, number];
  still: number;
  /** (round 6) The art's cell, frame px (2 at the catch's 2x; default 1). */
  cell?: number;
  /** (round 6) The near water's look [dark, streaks, bands, far edge melt], each 0..1 (default none). */
  near?: [number, number, number, number];
  /**
   * (round 7) Land holding the water's east end, from waterHolds(): per hold [frame column of the
   * end, first frame row, end row, shelf width (3D px)]; up to three.
   */
  hold?: [number, number, number, number][];
  /** (round 7) The shore's look [shelf strength, lapping lines, the shelf's stone warmth, -], each 0..1. */
  shore?: [number, number, number, number];
  /** (round 7) The back and mid planes' waterline rows, for the contact under their land (default none). */
  feet?: [number, number];
  /** (kagami9 r1) The near shore wandering in depth: [closest, furthest depth, cove length (3D px), near foliage reflections 0..1] (default none: `depth[0]`). */
  lip?: [number, number, number, number];
  /** (kagami9 r1) The one sun on the water: [frame x, frame y, glitter path, haze lift] (default none). */
  sun?: [number, number, number, number];
  /** (kagami9 r1) [fine steps, vertical waver (cells), fill the mirror's gaps, sparse ripple dashes] (default none). */
  look?: [number, number, number, number];
  /** (kagami9 r1) [hold hand-over wander (px), far shore's plane rate for the haze, near water's extra dark, the land's feet shade] (default none). */
  edge?: [number, number, number, number];
}

/**
 * (round 7, the water lane) Where land in front of the play plane holds a water's east end
 * (Water.hold) for this camera: each hold's frame column, and the frame rows it holds, from its
 * land's top row (never above the play waterline) down to the next hold's. A hold on a plane in
 * front of the play plane counts only while that plane is drawn (not in the close band, nor while
 * it dissolves in over zoom 1.6 to 1.45).
 */
export function waterHolds(cam: CamState, w: Water): [number, number, number, number][] | undefined {
  if (!w.hold?.length) return undefined;
  const wlPlay = rowOf(cam, 1, w.y);
  const out = w.hold
    .filter((d) => d.rate <= 1 || cam.zoom <= 1.45)
    .slice(0, 3)
    .map((d): [number, number, number, number] => {
      const t = planeXf(cam, d.rate);
      return [d.x * d.rate * t.g + t.offX, Math.max(Math.floor(wlPlay), Math.round(rowOf(cam, d.rate, w.y - d.top))), cam.H + 1, d.shelf];
    });
  for (let i = 0; i + 1 < out.length; i++) out[i]![2] = Math.max(out[i]![1], out[i + 1]![1]);
  return out.length ? out : undefined;
}

/** The sky's banded look and the sun's bloom (an atmos entry's `glow`, in frame px). */
export interface SkyGlow {
  radius: number;
  strength: number;
  colour: [number, number, number];
  /** Dither cell, frame px (2 at the catch's 2x). */
  cell: number;
  /** (round 5) The plain sky gradient, only the sun drawn over it (no flat bands). */
  plain?: boolean;
}

/** One fog bank to draw: its plane's waterline row and transform, and the layer's look (art px). */
export interface FogDraw {
  wl: number;
  g: number;
  offX: number;
  drift: number;
  density: number;
  height: number;
  apron: number;
  roll: number;
  size: number;
  cell: number;
  /** The share of its height lying solid on the water (0, the default: none). */
  foot?: number;
  /** Pools [plane art px x, half width, strength] and the open water's cover (round 5). */
  pools?: readonly (readonly [number, number, number])[];
  cover?: number;
  /** (round 6) Veils floating at a height: [x, half width, height, thickness, strength, tear, lit, slope] (art px). */
  veils?: readonly (readonly number[])[];
  colour: [number, number, number];
  mirrored: boolean;
}

const ZERO2: [number, number] = [0, 0];
const ZERO4: [number, number, number, number] = [0, 0, 0, 0];
const ONE3: [number, number, number] = [1, 1, 1];
const FULL_SPAN: [number, number] = [-1e6, 1e6];

export class Atmos {
  private sky: ShaderProgram;
  private mist: ShaderProgram;
  private water: ShaderProgram;
  private fog: ShaderProgram;
  /** Reused uniform scratch arrays (zero per-frame Float32Array / tuple GC churn across sky, mist, fog & water). */
  private mistArr = new Float32Array(16);
  private poolArr = new Float32Array(64);
  private veilA = new Float32Array(32);
  private veilB = new Float32Array(32);
  private holdArr = new Float32Array(12);
  private waterSamplerBound = false;
  private holdNonZero = true;
  private lastSkyW = -1;
  private lastSkyH = -1;
  private lastMistW = -1;
  private lastMistH = -1;
  private lastFogW = -1;
  private lastFogH = -1;
  private lastWaterW = -1;
  private lastWaterH = -1;

  private gl: WebGL2RenderingContext;
  private vao: WebGLVertexArrayObject;

  constructor(gl: WebGL2RenderingContext, vao: WebGLVertexArrayObject) {
    this.gl = gl;
    this.vao = vao;
    this.sky = beginCompile(gl, FULL_VS, SKY_FS, "tesu-sky");
    this.mist = beginCompile(gl, FULL_VS, MIST_FS, "tesu-mist");
    this.water = beginCompile(gl, FULL_VS, WATER_FS, "tesu-water");
    this.fog = beginCompile(gl, FULL_VS, FOG_FS, "tesu-fog");
  }

  drawSky(w: number, h: number, hz: number, top: number[], mid: number[], low: number[], sun: [number, number, number], mirrored: boolean, glow?: SkyGlow): void {
    const gl = this.gl;
    gl.useProgram(this.sky.use()!);
    const u = this.sky.u;
    gl.disable(gl.BLEND);
    if (w !== this.lastSkyW || h !== this.lastSkyH) {
      gl.uniform2f(u.uRes!, w, h);
      this.lastSkyW = w;
      this.lastSkyH = h;
    }
    gl.uniform1f(u.uHz!, hz);
    gl.uniform3fv(u.uTop!, top);
    gl.uniform3fv(u.uMid!, mid);
    gl.uniform3fv(u.uLow!, low);
    gl.uniform3fv(u.uSun!, sun);
    gl.uniform1f(u.uMirror!, mirrored ? 1 : 0);
    gl.uniform4f(u.uGlow!, glow ? glow.radius : 0, glow ? glow.strength : 0, glow ? (glow.plain ? 2 : 1) : 0, glow ? glow.cell : 1);
    gl.uniform3fv(u.uGlowCol!, glow ? glow.colour : ONE3);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND);
  }

  drawMist(w: number, h: number, bands: MistBand[], colour: number[], time: number, camX: number, span: [number, number] = FULL_SPAN): void {
    const count = Math.min(4, bands.length);
    if (!count) return;
    // Domain-warped organic ends can reach +-98.5px past span; expand scissor so mist tongues never clip flat
    const sx0 = Math.max(0, Math.floor(span[0]) - 104);
    const sx1 = Math.min(w, Math.ceil(span[1]) + 104);
    if (sx1 <= sx0) return;
    let sy0 = h, sy1 = 0;
    const arr = this.mistArr;
    for (let i = 0; i < count; i++) {
      const b = bands[i]!;
      const half = Math.max(1, b.half);
      const o = i * 4;
      arr[o] = b.row;
      arr[o + 1] = half;
      arr[o + 2] = b.density;
      arr[o + 3] = b.drift;
      const reach = half * 3.4 + 32;
      if (b.row - reach < sy0) sy0 = b.row - reach;
      if (b.row + reach > sy1) sy1 = b.row + reach;
    }
    const yTop = Math.max(0, Math.floor(sy0));
    const yBot = Math.min(h, Math.ceil(sy1));
    if (yBot <= yTop) return;
    const gl = this.gl;
    gl.useProgram(this.mist.use()!);
    const u = this.mist.u;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (w !== this.lastMistW || h !== this.lastMistH) {
      gl.uniform2f(u.uRes!, w, h);
      this.lastMistW = w;
      this.lastMistH = h;
    }
    gl.uniform4fv(u.uBands!, arr, 0, count * 4);
    gl.uniform1i(u.uCount!, count);
    gl.uniform3fv(u.uColour!, colour);
    gl.uniform1f(u.uTime!, (time * getMotionScale()) % 4096);
    gl.uniform1f(u.uCamX!, camX % 100000);
    gl.uniform2fv(u.uSpan!, span);
    gl.bindVertexArray(this.vao);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(sx0, h - yBot, sx1 - sx0, yBot - yTop);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
  }

  /** A bank of fog at a plane's waterline (premultiplied over what is drawn). */
  drawFog(w: number, h: number, d: FogDraw): void {
    if (d.density <= 0) return;
    // Exact conservative vertical bounds of FOG_FS (bank + apron + floating veils) for GPU scissor culling
    let maxUp = d.height > 0 ? d.height * (1 + 1.05 * d.roll) * 1.25 : 0;
    let maxDown = d.height > 0 && d.apron > 0 ? d.apron * 1.55 : 0;
    const veils = d.veils;
    const nVeils = veils ? Math.min(8, veils.length) : 0;
    const va = this.veilA, vb = this.veilB;
    for (let i = 0; i < nVeils; i++) {
      const v = veils![i]!;
      const o = i * 4;
      const vx = v[0] ?? 0, hw = Math.max(1, v[1] ?? 1), vh = v[2] ?? 0, th = Math.max(1, v[3] ?? 1), sl = v[7] ?? 0;
      va[o] = vx;
      va[o + 1] = hw;
      va[o + 2] = vh;
      va[o + 3] = th;
      vb[o] = v[4] ?? 0.5;
      vb[o + 1] = v[5] ?? 0.5;
      vb[o + 2] = v[6] ?? 0.3;
      vb[o + 3] = sl;
      const spanV = Math.abs(sl) * 1.2 * hw + 4.0 * th;
      if (vh + spanV > maxUp) maxUp = vh + spanV;
      if (-(vh - spanV) > maxDown) maxDown = -(vh - spanV);
    }
    const pad = d.cell + 4;
    const yTop = d.mirrored ? Math.max(0, Math.floor(d.wl) - 2) : Math.max(0, Math.floor(d.wl - maxUp * d.g - pad));
    const yBot = d.mirrored ? Math.min(h, Math.ceil(d.wl + maxUp * d.g + pad)) : Math.min(h, Math.ceil(d.wl + maxDown * d.g + pad));
    if (yBot <= yTop) return;
    const gl = this.gl;
    gl.useProgram(this.fog.use()!);
    const u = this.fog.u;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (w !== this.lastFogW || h !== this.lastFogH) {
      gl.uniform2f(u.uRes!, w, h);
      this.lastFogW = w;
      this.lastFogH = h;
    }
    gl.uniform1f(u.uWl!, d.wl);
    // (engine 10-18) the drift in whole frame px of the plane, so the fog moves by whole px
    const drift = d.g > 0 ? Math.round((d.drift % 100000) * d.g) / d.g : d.drift % 100000;
    gl.uniform3f(u.uXf!, d.g, d.offX, drift);
    gl.uniform4f(u.uFog!, d.density, d.height, d.apron, d.roll);
    gl.uniform3f(u.uFog2!, d.size, d.cell, d.foot ?? 0);
    const pools = d.pools;
    const nPools = pools ? Math.min(16, pools.length) : 0;
    const arr = this.poolArr;
    for (let i = 0; i < nPools; i++) {
      const q = pools![i]!;
      const o = i * 4;
      arr[o] = q[0];
      arr[o + 1] = q[1];
      arr[o + 2] = q[2];
      arr[o + 3] = 0;
    }
    if (nPools > 0) gl.uniform4fv(u.uPools!, arr, 0, nPools * 4);
    gl.uniform1i(u.uNPools!, nPools);
    gl.uniform1f(u.uCover!, d.cover ?? 1);
    if (nVeils > 0) {
      if (u.uVeilA) gl.uniform4fv(u.uVeilA, va, 0, nVeils * 4);
      if (u.uVeilB) gl.uniform4fv(u.uVeilB, vb, 0, nVeils * 4);
    }
    if (u.uNVeils) gl.uniform1i(u.uNVeils, nVeils);
    gl.uniform3fv(u.uColour!, d.colour);
    gl.uniform1f(u.uMirror!, d.mirrored ? 1 : 0);
    gl.bindVertexArray(this.vao);
    if (yTop > 0 || yBot < h) {
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, h - yBot, w, yBot - yTop);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.SCISSOR_TEST);
    } else {
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }

  drawWater(w: number, h: number, refl: WebGLTexture, d: WaterDraw): void {
    const yTop = Math.max(0, Math.floor(d.rows[0]) - 1);
    const yBot = Math.min(h, Math.ceil(d.rows[1]) + 1);
    if (yBot <= yTop) return;
    const gl = this.gl;
    gl.useProgram(this.water.use()!);
    const u = this.water.u;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (w !== this.lastWaterW || h !== this.lastWaterH) {
      gl.uniform2f(u.uRes!, w, h);
      this.lastWaterW = w;
      this.lastWaterH = h;
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, refl);
    if (!this.waterSamplerBound) {
      gl.uniform1i(u.uRefl!, 0);
      this.waterSamplerBound = true;
    }
    gl.uniform1f(u.uHz!, d.hz);
    gl.uniform1f(u.uEye!, d.eye);
    gl.uniform1f(u.uWy!, d.wy);
    gl.uniform1f(u.uZ!, d.z);
    gl.uniform1f(u.uCx!, d.cx);
    gl.uniform1f(u.uLens!, d.lens);
    gl.uniform2fv(u.uFocus!, d.focus);
    gl.uniform4fv(u.uExt!, d.ext);
    gl.uniform2fv(u.uDepth!, d.depth);
    gl.uniform2fv(u.uRows!, d.rows);
    gl.uniform1f(u.uTime!, (d.time * getMotionScale()) % 4096);
    gl.uniform3fv(u.uDeep!, d.deep);
    gl.uniform3fv(u.uBody!, d.body);
    gl.uniform3fv(u.uShallow!, d.shallow);
    gl.uniform3fv(u.uHaze!, d.haze);
    gl.uniform3fv(u.uGlint!, d.glint);
    gl.uniform3fv(u.uMirrorTint!, d.mirror ?? ONE3);
    gl.uniform1f(u.uStill!, d.still);
    if (u.uCell) gl.uniform1f(u.uCell, d.cell ?? 1);
    if (u.uNear) gl.uniform4fv(u.uNear, d.near ?? ZERO4);
    if (u.uHold) {
      const src = d.hold;
      const n = src ? Math.min(3, src.length) : 0;
      if (n > 0 || this.holdNonZero) {
        const hold = this.holdArr;
        hold.fill(0);
        for (let i = 0; i < n; i++) {
          const v = src![i]!;
          const o = i * 4;
          hold[o] = v[0];
          hold[o + 1] = v[1];
          hold[o + 2] = v[2];
          hold[o + 3] = v[3];
        }
        gl.uniform4fv(u.uHold, hold);
        this.holdNonZero = n > 0;
      }
    }
    if (u.uShore) gl.uniform4fv(u.uShore, d.shore ?? ZERO4);
    if (u.uFeet) gl.uniform2fv(u.uFeet, d.feet ?? ZERO2);
    if (u.uLip) gl.uniform4fv(u.uLip, d.lip ?? ZERO4);
    if (u.uSunW) gl.uniform4fv(u.uSunW, d.sun ?? ZERO4);
    if (u.uLook) gl.uniform4fv(u.uLook, d.look ?? ZERO4);
    if (u.uEdge) gl.uniform4fv(u.uEdge, d.edge ?? ZERO4);
    gl.bindVertexArray(this.vao);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, h - yBot, w, yBot - yTop);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
  }
}
