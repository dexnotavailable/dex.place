// Painterly 8-frame 1:1 pixel-art Imperial Festival Silk Kite (Round 14 G2).
// Painted purely in Tesu's P palette (no external assets, zero EXIF, deterministic at any level)
// with a swept swallow-winged silk canopy, smoked-bamboo spars, gilded sun/cloud seal medallion,
// waving twin crimson-and-gold silk ribbon tails, wingtip tassels, and a taut 4-line bridle
// descending to a carved cedar & antique-gold trapeze crossbar aligned 0px to Zhusha's raised
// hands during Kite Line flight (`ride_kite` -> `jump_arc[8]`).

import { P, paletteRGBA } from "../art/palette.ts";
import { IdxBuf, tone } from "../art/raster.ts";
import type { SpritePixels } from "./sprite-paint.ts";

export const IMPERIAL_KITE_FRAMES = 8;
export const IMPERIAL_KITE_FPS = 10;
/** Level-1 bounds relative to anchor (0, 0) = b.y - kh (105.6 px above Zhusha's soles). */
export const IMPERIAL_KITE_BOUNDS: [number, number, number, number] = [-108, -242, 178, 48];

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

let pal: Uint8Array | null = null;

/** Signed half-width of the sculpted imperial swallow-winged silk canopy at local y relative to cy. */
function wingHalfWidth(dy: number): number {
  // Top crown: dy = -82 (arch finial), broad swept wings: dy = -12..+8 (hw ~ 86),
  // waisted swallowtail lower keel: dy = +8..+78 (tapers smoothly to twin tail-lobe tips)
  if (dy < -82 || dy > 78) return -1;
  if (dy < -10) {
    // Graceful concave-to-convex imperial pagoda-eave shoulder curve from crown to wingtips
    const t = (dy + 82) / 72; // 0 at crown, 1 at wingtip
    const arch = Math.pow(t, 0.72) * 86;
    const crownBulb = Math.sin(t * Math.PI) * 10;
    return Math.max(0, arch + crownBulb * (1 - t * 0.45));
  }
  // Scalloped lower wing edge sweeping inward into a graceful tapering diamond-swallowtail keel
  const t = (dy + 10) / 88; // 0 at wingtip, 1 at keel tip
  const base = 86 * Math.pow(1 - t, 1.18);
  const scallop = Math.sin(t * Math.PI * 2) * 5.5 * (1 - t * 0.5);
  return Math.max(0, base + scallop);
}

/** Paints frame `f` (0..7) of the Imperial Silk Kite at density `level` into RGBA SpritePixels. */
export function paintImperialKite(f: number, level: number): SpritePixels {
  const frame = ((f % IMPERIAL_KITE_FRAMES) + IMPERIAL_KITE_FRAMES) % IMPERIAL_KITE_FRAMES;
  const ph = (frame / IMPERIAL_KITE_FRAMES) * Math.PI * 2;
  const [x0, y0, x1, y1] = IMPERIAL_KITE_BOUNDS;
  const ox = Math.floor(x0 * level);
  const oy = Math.floor(y0 * level);
  const w = Math.max(1, Math.ceil(x1 * level) - ox);
  const h = Math.max(1, Math.ceil(y1 * level) - oy);
  const buf = new IdxBuf(w, h, ox, oy, level);

  const X = (lx: number): number => Math.round(lx * level);
  const Y = (ly: number): number => Math.round(ly * level);
  const setL = (lx: number, ly: number, col: number): void => {
    buf.set(Math.round(lx * level), Math.round(ly * level), col);
  };

  /** Shaded 2-pixel braided cord line (dark umber edge + sunlit hemp/timber highlight). */
  const cord = (ax: number, ay: number, bx: number, by: number, light = P.timber[2]!, dark = P.umber[5]!): void => {
    buf.line(X(ax), Y(ay), X(bx), Y(by), dark);
    buf.line(X(ax) - 1, Y(ay), X(bx) - 1, Y(by), light);
  };

  const cy = -152;
  const billow = Math.sin(ph) * 1.8;

  // --- 1. Taut 4-line silk bridle + swivel toggle + carved cedar/gold trapeze crossbar (aligned 0px to Zhusha's raised hands)
  const swX = -6, swY = -32;
  // Upper & lower bridle cords converging cleanly onto the swivel ring
  cord(-46, cy - 12, swX, swY, P.timber[1]!, P.umber[5]!);
  cord(44, cy - 12, swX, swY, P.timber[2]!, P.umber[5]!);
  cord(-20, cy + 44, swX, swY, P.timber[2]!, P.umber[5]!);
  cord(20, cy + 44, swX, swY, P.timber[3]!, P.umber[5]!);

  // Twin taut harness lines descending from swivel toggle down to trapeze crossbar ends (-26, +29) and (+12, +29)
  const barY = 29, barX0 = -28, barX1 = 12;
  cord(swX - 2, swY + 4, barX0 + 3, barY - 1, P.timber[1]!, P.umber[5]!);
  cord(swX + 2, swY + 4, barX1 - 3, barY - 1, P.timber[2]!, P.umber[5]!);

  // Carved bronze swivel toggle & tiny crimson wind-knot at (swX, swY)
  for (let py = Math.floor((swY - 6) * level); py <= Math.ceil((swY + 6) * level); py++) {
    for (let px = Math.floor((swX - 6) * level); px <= Math.ceil((swX + 6) * level); px++) {
      const lx = (px + 0.5) / level - swX, ly = (py + 0.5) / level - swY;
      const d = Math.hypot(lx, ly);
      if (d > 4.6) continue;
      if (d > 3.2) buf.set(px, py, P.lacquer[4]!);
      else if (d < 1.5) buf.set(px, py, P.red[2]!);
      else buf.set(px, py, lx - ly < 0 ? P.gold[0]! : P.bronze[2]!);
    }
  }

  // Carved dark-cedar trapeze crossbar with antique-gold end caps & twin crimson hand-grip wraps
  for (let py = Math.floor((barY - 3) * level); py <= Math.ceil((barY + 4) * level); py++) {
    for (let px = Math.floor((barX0 - 2) * level); px <= Math.ceil((barX1 + 2) * level); px++) {
      const lx = (px + 0.5) / level, ly = (py + 0.5) / level - barY;
      if (lx < barX0 - 1.2 || lx > barX1 + 1.2 || Math.abs(ly) > 2.6) continue;
      if (lx < barX0 || lx > barX1 || Math.abs(ly) > 1.7) {
        buf.set(px, py, P.lacquer[4]!);
        continue;
      }
      // Antique-gold end ferrules
      if (lx < barX0 + 3.5 || lx > barX1 - 3.5) {
        buf.set(px, py, ly < 0 ? P.gold[0]! : P.gold[3]!);
        continue;
      }
      // Crimson silk grip wraps right where Zhusha's raised hands hold (-18 and -2)
      if (Math.abs(lx + 18) < 3.6 || Math.abs(lx + 2) < 3.6) {
        buf.set(px, py, ly < 0 ? P.red[1]! : P.red[4]!);
        continue;
      }
      buf.set(px, py, ly < 0 ? P.timber[2]! : P.timber[5]!);
    }
  }
  // Subtle crimson silk hand-loops tucked under both grip positions
  for (const gx of [-18, -2]) {
    for (let t = 0; t <= 1; t += 0.1) {
      const ang = t * Math.PI;
      const lx = gx + Math.cos(ang) * 3.2;
      const ly = barY + 2.2 + Math.sin(ang) * 4.0;
      setL(lx, ly, t < 0.5 ? P.red[3]! : P.red[4]!);
    }
  }

  // --- 2. Waving twin crimson-and-gold silk ribbon tails & wingtip tassels (drawn behind/from kite tips)
  const drawRibbon = (
    sx: number, sy: number, lenX: number, dropY: number,
    phaseOff: number, amp: number, freq: number, halfW0: number, bows: boolean,
  ): void => {
    const steps = Math.max(48, Math.ceil(Math.hypot(lenX, dropY) * level * 1.4));
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const wave = Math.sin(u * Math.PI * freq - ph + phaseOff) * amp * Math.pow(u, 0.72);
      const rx = sx + lenX * u + Math.cos(u * Math.PI * freq - ph + phaseOff) * 2.5 * u;
      const ry = sy + dropY * Math.pow(u, 0.92) + wave;
      const hw = halfW0 * (1 - u * 0.45);
      // Swallowtail notch at the very tip
      if (u > 0.94 && Math.abs(hw) < 1.2) continue;
      const r0 = Math.floor((ry - hw - 1.2) * level);
      const r1 = Math.ceil((ry + hw + 1.2) * level);
      const cx = Math.round(rx * level);
      for (let py = r0; py <= r1; py++) {
        const d = ((py + 0.5) / level) - ry;
        if (Math.abs(d) > hw + 1.0) continue;
        if (Math.abs(d) > hw) {
          buf.set(cx, py, P.lacquer[4]!);
        } else if (d < -hw + 1.1 || d > hw - 1.1) {
          buf.set(cx, py, d < 0 ? P.gold[0]! : P.gold[3]!);
        } else {
          const fold = Math.cos(u * Math.PI * freq - ph + phaseOff) * 0.22;
          buf.set(cx, py, tone(P.red, clamp(0.36 + (d / Math.max(1, hw)) * 0.24 - fold, 0.16, 0.88), cx, py, 0.18));
        }
      }
    }
    // Tied gilded-paper kite bows fluttering along the primary tail ribbon
    if (bows) {
      for (let b = 0; b < 5; b++) {
        const u = 0.16 + b * 0.175;
        const wave = Math.sin(u * Math.PI * freq - ph + phaseOff) * amp * Math.pow(u, 0.72);
        const bx = sx + lenX * u;
        const by = sy + dropY * Math.pow(u, 0.92) + wave;
        const tilt = Math.cos(u * Math.PI * freq - ph + phaseOff) * 0.35;
        for (let py = Math.floor((by - 7) * level); py <= Math.ceil((by + 7) * level); py++) {
          for (let px = Math.floor((bx - 9) * level); px <= Math.ceil((bx + 9) * level); px++) {
            const lx = (px + 0.5) / level - bx;
            const ly = (py + 0.5) / level - by - lx * tilt;
            const bowH = 1.6 + Math.abs(lx) * 0.42;
            if (Math.abs(lx) > 7.2 || Math.abs(ly) > bowH) continue;
            if (Math.abs(lx) > 6.0 || Math.abs(ly) > bowH - 1.0) {
              buf.set(px, py, P.lacquer[4]!);
            } else if (Math.abs(lx) < 1.8) {
              buf.set(px, py, P.red[3]!);
            } else {
              buf.set(px, py, b % 2 === 0 ? (ly < 0 ? P.gold[0]! : P.gold[2]!) : (ly < 0 ? P.paper[0]! : P.paper[2]!));
            }
          }
        }
      }
    }
  };

  // Two long waving twin imperial silk ribbon tails trailing back-east behind the flight direction
  drawRibbon(4, cy + 72, 152, 74, 0.0, 12.0, 2.3, 4.2, true);
  drawRibbon(-10, cy + 68, 126, 92, 1.85, 10.5, 2.6, 3.3, false);

  // Two visible waving wingtip silk tassels drooping cleanly clear below both left & right wingtips
  drawRibbon(-84, cy - 8, 14, 42, 0.9, 4.0, 1.8, 2.1, false);
  drawRibbon(84, cy - 8, 42, 22, 2.4, 4.8, 2.2, 2.2, false);

  // --- 3. Sculpted Imperial Swallow-Winged Silk Canopy (warm ivory, vermilion lacquer, antique gold brocade)
  const py0 = Math.floor((cy - 86) * level), py1 = Math.ceil((cy + 82) * level);
  const px0 = Math.floor(-94 * level), px1 = Math.ceil(94 * level);
  for (let py = py0; py <= py1; py++) {
    for (let px = px0; px <= px1; px++) {
      const lx = (px + 0.5) / level;
      const ly = (py + 0.5) / level - cy;
      // Subtle wind-billow flexure on outer wingtips across frames
      const flexY = ly + Math.pow(Math.abs(lx) / 86, 1.8) * billow;
      const hw = wingHalfWidth(flexY);
      if (hw <= 0) continue;
      // Twin-pointed swallowtail notch at the very bottom keel
      const keelCut = flexY > 64 && Math.abs(lx) < (flexY - 64) * 0.72;
      if (keelCut) continue;
      const adx = Math.abs(lx);
      if (adx > hw) continue;

      // Signed edge distance to canopy boundary (for crisp ink contour + brocade gold piping)
      const edgeX = hw - adx;
      const edgeTop = flexY + 82;
      const edgeBot = 78 - flexY;
      const edgeKeel = flexY > 60 ? Math.max(0, adx - Math.max(0, flexY - 64) * 0.72) : 99;
      const edge = Math.min(edgeX, edgeTop * 1.4, edgeBot * 1.2, edgeKeel);

      // 1. Crisp deep lacquer outer ink contour
      if (edge < 1.8) {
        buf.set(px, py, P.lacquer[4]!);
        continue;
      }

      // 2. Antique-gold brocade border piping & tiny inner hairline
      if (edge < 5.6) {
        const sun = clamp(0.32 + (lx / 140) + (flexY / 160), 0.06, 0.84);
        if (edge > 4.6) buf.set(px, py, P.bronze[4]!);
        else buf.set(px, py, tone(P.gold, sun, px, py, 0.16));
        continue;
      }

      // 3. Curved bowed bamboo wing-spar & central vertical spine (visible through taut translucent silk!)
      const bowY = -14 + Math.pow(lx / 86, 2) * 20;
      const lowBowY = 26 + Math.pow(lx / 54, 2) * 14;
      const onSpine = adx < 2.2;
      const onMainBow = Math.abs(flexY - bowY) < 2.1;
      const onLowBow = adx < 46 && Math.abs(flexY - lowBowY) < 1.5;

      // 4. Central Imperial Sun & Cloud-Scroll Seal Medallion (centered at 0, -8)
      const mdx = lx, mdy = flexY + 8;
      const md = Math.hypot(mdx, mdy);
      if (md < 22) {
        if (md > 20.5) { buf.set(px, py, P.lacquer[4]!); continue; }
        if (md > 16.2) {
          // Warm continuous antique-gold carved lotus bezel (subtle petal bevel, zero harsh checkerboard!)
          const ang = Math.atan2(mdy, mdx);
          const petal = Math.cos(ang * 8) * 0.10;
          const gLit = clamp(0.24 + (mdx * 0.4 + mdy * 0.5) / 36 + petal, 0.04, 0.72);
          buf.set(px, py, tone(P.gold, gLit, px, py, 0.14));
          continue;
        }
        if (md > 14.8) { buf.set(px, py, P.bronze[4]!); continue; }
        if (md > 12.4) {
          // Delicate celadon-jade inner inlay ring
          buf.set(px, py, mdx - mdy < 0 ? P.jade[1]! : P.jade[4]!);
          continue;
        }
        // Deep cinnabar-vermilion imperial seal disk with stylized gold seal glyph
        const inGlyph =
          (Math.abs(mdx) < 1.5 && Math.abs(mdy) < 7.2) ||
          (Math.abs(mdy + 3.5) < 1.4 && Math.abs(mdx) < 6.4) ||
          (Math.abs(mdy - 3.5) < 1.4 && Math.abs(mdx) < 5.6) ||
          (Math.abs(Math.abs(mdx) - 5.2) < 1.3 && mdy > -3.5 && mdy < 4.5);
        if (inGlyph) {
          buf.set(px, py, mdx - mdy < 0 ? P.gold[0]! : P.gold[2]!);
        } else {
          const litM = clamp(0.40 + (mdx * 0.4 + mdy * 0.5) / 28, 0.16, 0.88);
          buf.set(px, py, tone(P.red, litM, px, py, 0.16));
        }
        continue;
      }

      // Bamboo ribs & crimson lashing knots
      if (onSpine || onMainBow || onLowBow) {
        if ((onSpine && (onMainBow || onLowBow)) || (Math.abs(adx - 44) < 3.2 && onMainBow)) {
          buf.set(px, py, P.red[3]!);
        } else {
          buf.set(px, py, (onSpine ? lx < 0 : flexY < (onMainBow ? bowY : lowBowY)) ? P.timber[2]! : P.timber[5]!);
        }
        continue;
      }

      // 5. Painted silk panels: unbroken sweeping vermilion upper canopy + lower keel framing luminous warm ivory
      //    wing bands with gilded auspicious cloud-scroll spirals & delicate upper-dome gold collar arch!
      const wingShoulder = flexY < bowY - 2;
      const lowerChevron = flexY > lowBowY + 2 && adx < (76 - flexY) * 0.65;
      // Arched antique-gold cloud-collar filigree crowning above the sun medallion on the vermilion upper silk
      const archR = Math.hypot(lx * 0.85, flexY + 12);
      const onCrownArch = wingShoulder && Math.abs(archR - 31) < 1.7;
      // Gilded cloud-scroll curls on the swept outer ivory panels
      const clx = adx - 42, cly = flexY - 6;
      const cr = Math.hypot(clx, cly);
      const cAng = Math.atan2(cly, clx);
      const onCloudScroll =
        cr > 4.2 && cr < 14.5 &&
        Math.abs((((cr / 4.8 + cAng / (Math.PI * 2)) % 1) + 1) % 1 - 0.5) < 0.15;

      // 3D wind-billowed silk illumination: sun from upper-left, gentle concave rib shade beside bamboo spars
      const ribShade = (Math.abs(flexY - bowY) < 6 ? 0.08 : 0) + (adx < 6 ? 0.06 : 0);
      const billowLight = -0.10 * Math.cos((adx / Math.max(1, hw)) * Math.PI * 0.85) + (lx / 160) * 0.18 + (flexY / 150) * 0.16;

      if (onCrownArch || (onCloudScroll && !wingShoulder)) {
        buf.set(px, py, lx < 0 ? P.gold[0]! : P.gold[2]!);
      } else if (wingShoulder || lowerChevron) {
        // Vermilion lacquer silk wing panels with subtle diagonal brocade diamond micro-pattern
        const broc = (((Math.floor(lx + flexY) % 10) + 10) % 10 === 0 || ((Math.floor(lx - flexY) % 10) + 10) % 10 === 0) ? -0.05 : 0;
        const lit = clamp(0.42 + billowLight + ribShade + broc, 0.14, 0.90);
        buf.set(px, py, tone(P.red, lit, px, py, 0.16));
      } else {
        // Sunlit warm cream-ivory painted silk field with soft turquoise-jade inner border accent
        const jadeAccent = Math.abs(flexY - (bowY + 4.5)) < 1.3 && adx > 22 && adx < 72;
        if (jadeAccent) {
          buf.set(px, py, P.jade[2]!);
        } else {
          const lit = clamp(0.24 + billowLight + ribShade, 0.04, 0.80);
          buf.set(px, py, tone(P.paper, lit, px, py, 0.16));
        }
      }
    }
  }

  // --- 4. Gilded lacquer crown finial bead atop the kite arch (0, cy - 83)
  for (let py = Math.floor((cy - 88) * level); py <= Math.ceil((cy - 78) * level); py++) {
    for (let px = Math.floor(-5 * level); px <= Math.ceil(5 * level); px++) {
      const lx = (px + 0.5) / level, ly = (py + 0.5) / level - (cy - 83);
      const d = Math.hypot(lx, ly);
      if (d > 4.2) continue;
      if (d > 2.9) buf.set(px, py, P.lacquer[4]!);
      else buf.set(px, py, lx - ly < 0 ? P.gold[0]! : P.gold[3]!);
    }
  }

  pal ??= paletteRGBA();
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const c = buf.px[i]!;
    if (!c) continue;
    rgba[i * 4] = pal[c * 4]!;
    rgba[i * 4 + 1] = pal[c * 4 + 1]!;
    rgba[i * 4 + 2] = pal[c * 4 + 2]!;
    rgba[i * 4 + 3] = 255;
  }
  return { rgba, w, h, ax: -ox, ay: -oy };
}
