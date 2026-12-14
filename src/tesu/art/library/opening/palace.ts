// The Ink Palace 墨宮 (Foxiang Ge 佛香阁 Imperial Mountain Citadel, A.3):
// Procedural painter suite locked strictly to Tesu's live palette (P) matching the modular Foxiang Ge
// WebP citadel assets: glazed jade-emerald curved tiled roofs (P.jade + P.pine), painted teal-and-gold
// dougong eave brackets, gleaming golden lotus-urn finials (P.gold), deep Imperial Crimson colonnades
// (P.red), dark carved rosewood/cedar lattice bays (P.umber + P.timber), carved white hanbaiyu marble
// balustrades (P.paper + P.stone), and dressed limestone retaining masonry fusing into mossy karst crags.
//
// Used for:
//   - The ceremonial West Watchtower (op.tower) flanking the modular Foxiang Ge citadel on Gate Road.
//   - The homepage / Downloads dawn vignette band (windows.ts: op.palace + op.tower, cliff = 0).
//   - The tucked-in structural plate backing under the modular Foxiang Ge sprites in world/sections/palace.ts.
//   - The animated swinging palace doors (op.doors), cable stays (op.stay), and festival banners (op.banners).

import { definePainter, type PaintCtx } from "../../painter.ts";
import { glyph, row } from "./glyphs.ts";
import { P } from "../../palette.ts";
import { bayer4, clamp, hash, hash1, tone, vnoise, vnoise1 } from "../../raster.ts";

function fill(c: PaintCtx, x0: number, y0: number, x1: number, y1: number, col: (x: number, y: number, u: number, v: number) => number): void {
  const X0 = Math.round(c.X(x0)), X1 = Math.max(Math.round(c.X(x0)) + 1, Math.round(c.X(x1)));
  const Y0 = Math.round(c.Y(y0)), Y1 = Math.max(Math.round(c.Y(y0)) + 1, Math.round(c.Y(y1)));
  if (!c.buf.touches(X0, Y0, X1, Y1)) return;
  for (let y = Math.max(Y0, c.buf.oy); y < Math.min(Y1, c.buf.y1); y++) {
    for (let x = Math.max(X0, c.buf.ox); x < Math.min(X1, c.buf.x1); x++) {
      const v = col(x, y, (x - X0 + 0.5) / (X1 - X0), (y - Y0 + 0.5) / (Y1 - Y0));
      if (v) c.buf.set(x, y, v);
    }
  }
}

/** A round lacquered column: sunlit west highlight, core shadow, warm bounce, shade rim. */
const roundT = (u: number, t0: number): number =>
  t0 + (u < 0.16 ? -0.26 : u < 0.38 ? -0.1 : u < 0.68 ? 0.08 : u < 0.88 ? 0.22 : 0.36);

/** Ordered Bayer fade into Shiraito valley mist below startY, dissolving cleanly by endY. */
function mistFaded(x: number, y: number, ly: number, startY: number, endY: number): boolean {
  if (ly <= startY) return false;
  if (ly >= endY) return true;
  const f = (ly - startY) / Math.max(1, endY - startY);
  return bayer4(x, y) < f * f * 0.96 + f * 0.04;
}

export interface RoofOpts {
  /** Sculpted jade-and-gold imperial lotus finial crest at the ridge centre. */
  crest?: boolean;
  /** Gleaming golden lotus-urn baoding finial rising from the ridge centre, px (0: none). */
  spire?: number;
  /** Subtle antique-gold ornament on upturned flying corner tips (default true). */
  hipGold?: boolean;
  /** Upturned flying-eave lift share of rh (default 0.44). */
  liftK?: number;
  /** Horizontal corner wing flare share of half-span (default 0.105). */
  eaveOver?: number;
  /** Optional per-side ridge horn toggles. */
  hornL?: boolean;
  hornR?: boolean;
  /** Depth of the shadowed overhanging soffit & painted teal/gold rafters beneath the eave. */
  soffit?: number;
  /** Subtle damp cliffside moss flecks near the eave (off by default). */
  moss?: boolean;
}

/**
 * Foxiang Ge glazed jade-emerald curved imperial tile roof (liuliwa / xieshan) in side elevation:
 * luminous celadon-jade upper-west sunlight sheen, crisp vertical cylindrical imperial bamboo-tile
 * ribs in P.jade[1..7] & P.pine[3..5], deep shadowed emerald-pine soffit studded with painted
 * teal-and-gold rafter tails, upturned jade flying corners with curling chiwen dragon-tail finials,
 * and an optional gleaming golden lotus-urn baoding crown!
 */
export function roof(
  c: PaintCtx,
  x0: number,
  x1: number,
  y: number,
  rh: number,
  inset: number,
  seed: number,
  horns = true,
  opts: RoofOpts = {},
): void {
  const d = c.d;
  const cx = (x0 + x1) / 2, span = Math.max(1, (x1 - x0) / 2);
  const ridgeH = Math.max(6, rh * 0.11);
  const eaveOver = opts.eaveOver ?? 0.105;
  const liftK = opts.liftK ?? 0.44;
  const spireH = opts.spire ?? 0;
  const crestH = opts.crest ? Math.max(12, ridgeH * 1.75) : 0;
  const hornL = opts.hornL ?? horns;
  const hornR = opts.hornR ?? horns;
  const soffitH = opts.soffit ?? Math.max(8, Math.min(24, rh * 0.13));
  const cornerGold = opts.hipGold ?? true;
  const topExtra = Math.max(ridgeH * 2.6, crestH + ridgeH * 1.3, spireH + ridgeH * 1.25);
  const Y0 = Math.round(c.Y(y - rh - topExtra - 4)), Y1 = Math.round(c.Y(y + soffitH + 8));
  const X0 = Math.round(c.X(x0 - span * (eaveOver + 0.045) - 4)), X1 = Math.round(c.X(x1 + span * (eaveOver + 0.045) + 4));
  if (!c.buf.touches(X0, Y0, X1, Y1)) return;

  const ridgeHalf = Math.max(0.05, 1 - inset);
  const hipBand = Math.max(0.028, 11.5 / span);
  const liftStart = 0.54;

  for (let yy = Math.max(Y0, c.buf.oy); yy < Math.min(Y1, c.buf.y1); yy++) {
    const ly = c.ly(yy + 0.5);
    const u = (y - ly) / rh; // 0 eave .. 1 ridge
    for (let x = Math.max(X0, c.buf.ox); x < Math.min(X1, c.buf.x1); x++) {
      const lx = c.lx(x + 0.5);
      const k = (lx - cx) / span; // -1 .. 1 along eave
      const ak = Math.abs(k);

      const uc = clamp(u, 0, 1);
      const cornerFlare = eaveOver * Math.pow(Math.max(0, 1 - uc * 2.35), 2.05);
      const hw = 1 - inset * Math.pow(uc, 0.62) + cornerFlare;

      const sag = rh * 0.028 * (1 - ak * ak);
      const tipU = clamp((ak - liftStart) / Math.max(0.05, 1 + eaveOver - liftStart), 0, 1);
      const lift = Math.pow(tipU, 2.25) * rh * liftK;
      const eave = y + sag - lift;

      // 1. Above the ridge: gleaming Foxiang Ge golden lotus-urn baoding crown, jade ridge beam & curling chiwen finials
      if (u > 1) {
        const dy = y - rh - ly;
        if (spireH > 0 && dy > ridgeH * 0.45 && dy <= ridgeH + spireH) {
          const sp = (dy - ridgeH * 0.45) / spireH;
          const ax = Math.abs(lx - cx);
          const urnScale = Math.min(26, Math.max(10, span * 0.145), spireH * 0.34);
          let sw = 0;
          if (sp < 0.28) {
            // Sculpted carved golden lotus petal pedestal flaring out at the roof peak
            sw = urnScale * (1.15 - sp * 1.45) + Math.sin(sp * 24) * 1.4;
          } else if (sp < 0.42) {
            // Pinched golden waist collar with lotus rings
            sw = urnScale * (0.58 + 0.12 * Math.sin(((sp - 0.28) / 0.14) * Math.PI));
          } else if (sp < 0.88) {
            // Plump gleaming imperial golden lotus-urn bulb (iconic Foxiang Ge baoding silhouette!)
            const bu = (sp - 0.65) / 0.23;
            sw = urnScale * 0.84 * Math.sqrt(Math.max(0, 1 - bu * bu * 0.82));
          } else {
            // Delicate golden pinnacle jewel bud on top of the urn
            const tu = (sp - 0.88) / 0.12;
            sw = urnScale * 0.32 * Math.sqrt(Math.max(0, 1 - tu * tu));
          }
          if (ax <= Math.max(sw, 0.6 / d)) {
            const relX = (lx - cx) / Math.max(1, sw); // -1 west .. 1 east
            // Specular highlight on upper-west cheek of golden urn, deep antique gold east
            const spec = sp > 0.44 && sp < 0.86 && Math.hypot(relX + 0.36, (sp - 0.68) * 3.4) < 0.36;
            if (spec) {
              c.buf.set(x, yy, P.gold[0]!);
            } else {
              const gt = clamp(0.28 + (relX + 0.45) * 0.36 + (sp < 0.28 ? 0.16 : 0) + (Math.abs(sp - 0.35) < 0.04 ? 0.22 : 0), 0, 1);
              c.buf.set(x, yy, tone(P.gold, gt, x, yy, 0.28));
            }
            continue;
          }
        }
        if (opts.crest && dy > ridgeH * 0.55 && dy <= ridgeH + crestH) {
          const cv = (dy - ridgeH * 0.55) / crestH;
          const ax = Math.abs(lx - cx);
          const cw = (13 * Math.sin(Math.min(1, cv * 1.15) * Math.PI) + 6 * (1 - cv)) * (1 - 0.45 * cv);
          if (ax < cw) {
            c.buf.set(x, yy, tone(P.gold, lx < cx ? 0.18 + cv * 0.2 : 0.52 + cv * 0.2, x, yy, 0.28));
            continue;
          }
        }
        // Sculpted curling jade-glazed chiwen dragon-tail finials at ridge ends
        const showHorn = k < 0 ? hornL : hornR;
        if (showHorn && ak > ridgeHalf - 0.12 && ak < ridgeHalf + 0.13 && dy > ridgeH * 0.2 && dy < ridgeH * 2.35) {
          const hv = (dy - ridgeH * 0.2) / (ridgeH * 2.15);
          const hook = ridgeHalf + 0.022 * Math.sin(hv * Math.PI * 1.15) - 0.052 * hv * hv;
          const thick = (0.032 + 0.016 * (1 - hv)) * (1 - 0.52 * hv * hv) + 2.6 / span;
          if (Math.abs(ak - hook) < thick) {
            const litEdge = (k < 0 ? ak > hook + thick * 0.42 : ak < hook - thick * 0.42) || hv > 0.8;
            const col = litEdge
              ? tone(P.jade, k < 0 ? 0.16 + hv * 0.18 : 0.48 + hv * 0.18, x, yy, 0.28)
              : tone(P.jade, k < 0 ? 0.52 : 0.82, x, yy, 0.28);
            c.buf.set(x, yy, col);
            continue;
          }
        }
        if (ak > ridgeHalf + 0.016) continue;
        const v = dy / ridgeH;
        if (v > 1.02) continue;
        // Glazed jade main ridge beam with sunlit celadon top bevel & deep shadowed base
        let col: number;
        if (v > 0.8) col = tone(P.jade, k < 0 ? 0.1 : 0.34, x, yy, 0.26);
        else if (v < 0.22) col = P.jade[7]!;
        else col = tone(P.jade, k < 0 ? 0.44 : 0.72, x, yy, 0.26);
        c.buf.set(x, yy, col);
        continue;
      }

      if (ly > eave + soffitH || ak > hw + 0.014) continue;

      // 2. Sculpted glazed jade drip caps (wadang) + deep emerald shadowed soffit with painted teal/gold rafters
      if (ly > eave) {
        const ey = ly - eave;
        if (ey > 5 && ak > hw - 0.012 - (ey / soffitH) * 0.025) continue;
        if (ey < 4.2) {
          const capPitch = d < 0.25 ? 10 : 6.2;
          const cap = Math.floor(lx / capPitch);
          const f = lx / capPitch - cap - 0.5;
          const disc = ey < 3.5 * Math.sqrt(Math.max(0, 1 - 4 * f * f));
          if (disc) {
            const litTile = k < 0 ? 0.22 : 0.54;
            c.buf.set(x, yy, tone(P.jade, clamp(litTile + (f > 0 ? 0.22 : -0.1), 0, 1), x, yy, 0.28));
          } else {
            c.buf.set(x, yy, P.pine[5]!);
          }
          continue;
        }
        if (ey < 6.2) {
          c.buf.set(x, yy, P.jade[7]!);
          continue;
        }
        const sv = (ey - 6.2) / Math.max(1, soffitH - 6.2);
        const rafPitch = d < 0.25 ? 15 : 10;
        const rafU = (((lx - cx) / rafPitch) % 1 + 1) % 1;
        if (sv < 0.78 && rafU < 0.42) {
          const isGoldBoss = sv > 0.35 && sv < 0.65 && rafU > 0.12 && rafU < 0.3;
          if (isGoldBoss) {
            c.buf.set(x, yy, tone(P.gold, clamp(0.46 + (k > 0.2 ? 0.2 : 0), 0, 1), x, yy, 0.28));
          } else {
            c.buf.set(x, yy, tone(P.jade, clamp(0.62 + sv * 0.28 + (k > 0.2 ? 0.12 : 0), 0, 1), x, yy, 0.28));
          }
        } else {
          c.buf.set(x, yy, sv > 0.65 ? P.pine[5]! : P.jade[7]!);
        }
        continue;
      }

      // 3. Glazed jade sweeping diagonal hip ridges (chuiji) + subtle gold tip at very upturned corner
      const edgeDist = hw - ak;
      if (edgeDist < hipBand) {
        const hU = edgeDist / hipBand;
        if (cornerGold && tipU > 0.85 && u < 0.15 && hU < 0.5) {
          c.buf.set(x, yy, tone(P.gold, k < 0 ? 0.24 : 0.54, x, yy, 0.28));
          continue;
        }
        if (hU < 0.25) {
          c.buf.set(x, yy, tone(P.jade, k < 0 ? 0.1 + (1 - u) * 0.18 : 0.52 + (1 - u) * 0.22, x, yy, 0.26));
          continue;
        }
        if (hU > 0.76) {
          c.buf.set(x, yy, P.pine[5]!);
          continue;
        }
        c.buf.set(x, yy, tone(P.jade, k < 0 ? 0.36 + (1 - u) * 0.18 : 0.7 + (1 - u) * 0.18, x, yy, 0.26));
        continue;
      }

      // 4. Glazed jade-emerald imperial tile slope (liuliwa): crisp cylindrical bamboo-tile runs catching
      //    bright sunlit celadon sheen on upper-west curve and falling into rich deep emerald-pine east!
      const westLight = clamp((-k + 0.44) / 1.44, 0, 1);
      const concaveSheen = Math.exp(-Math.pow((u - 0.62) / 0.38, 2));
      let t = 0.78 - concaveSheen * (0.32 + 0.24 * westLight) - westLight * 0.2;
      if (u > 0.91) t += 0.14 * ((u - 0.91) / 0.09);
      if (u < 0.12) t += 0.12 * (1 - u / 0.12);

      // Iconic imperial vertical cylindrical jade tile ribs (matching palace-keep & palace-wing)
      const pitch = d < 0.25 ? 11 : 6.4;
      const run = (lx - cx) / pitch;
      const fr = run - Math.floor(run);
      const ribAmp = d < 0.25 ? 0.09 : 0.14;
      t += fr < 0.28 ? -ribAmp : fr > 0.74 ? ribAmp * 1.05 : 0;

      // Subtle overlapping horizontal tile courses curving gently with eave sag
      const coursePitch = d < 0.25 ? 22 : 16;
      const cf = (((y + sag * 0.55 - ly) / coursePitch) % 1 + 1) % 1;
      if (cf < 0.12) t += 0.09;
      else if (cf > 0.88) t -= 0.045;

      // Subtle broad glaze tone variation
      t += (vnoise(lx / 40, ly / 26, seed + 5) - 0.5) * 0.08;

      if (opts.moss && d >= 0.5 && u < 0.15 && vnoise(lx / 14, ly / 9, seed + 9) > 0.78) {
        c.buf.set(x, yy, tone(P.moss, 0.6 + (1 - westLight) * 0.22, x, yy, 0.3));
        continue;
      }
      // Deepest shaded east-lower valleys shift into deep cool pine-emerald
      if (t > 0.94) {
        c.buf.set(x, yy, tone(P.pine, clamp(0.62 + (t - 0.94) * 3.0, 0, 1), x, yy, 0.26));
        continue;
      }
      c.buf.set(x, yy, tone(P.jade, clamp(t, 0.05, 0.99), x, yy, 0.25));
    }
  }
}

/**
 * Painted Foxiang Ge teal-and-gold dougong eave bracket frieze under an imperial jade roof:
 * rich emerald-teal painted bracket arms (P.jade[4..6]), gleaming antique imperial gold bosses &
 * scrollwork trim (P.gold[2..4]), deep pine shadow pockets, and crimson architrave rail.
 */
function brackets(c: PaintCtx, x0: number, x1: number, y: number, h: number, pitch: number): void {
  fill(c, x0, y, x1, y + h, (x, yy, u, v) => {
    const lx = c.lx(x + 0.5);
    const k = (((lx - x0) % pitch) + pitch) % pitch / pitch;
    const eastShade = u * 0.2;
    if (v < 0.18) return P.pine[5]!;
    if (v > 0.86) return v > 0.93 ? tone(P.gold, clamp(0.42 + eastShade, 0, 1), x, yy, 0.28) : P.red[4]!;
    // Painted teal & gold imperial hexihui bracket clusters
    if (k < 0.58) {
      if (v < 0.44) return tone(P.jade, clamp((k < 0.16 ? 0.36 : k < 0.42 ? 0.56 : 0.78) + eastShade, 0, 1), x, yy, 0.28);
      if (v < 0.68 && k > 0.08 && k < 0.5) {
        if (k > 0.2 && k < 0.38 && v > 0.48 && v < 0.64) return tone(P.gold, clamp(0.32 + eastShade, 0, 1), x, yy, 0.28);
        return tone(P.jade, clamp(0.5 + eastShade, 0, 1), x, yy, 0.28);
      }
      if (v >= 0.68 && k > 0.16 && k < 0.42) return tone(P.gold, clamp(0.44 + eastShade, 0, 1), x, yy, 0.28);
      return P.pine[5]!;
    }
    // Deep recessed crimson & gold painted beam cartouche between brackets
    if (v > 0.32 && v < 0.72) {
      if (k > 0.68 && k < 0.86 && Math.abs(v - 0.52) < 0.12) return tone(P.gold, clamp(0.38 + eastShade, 0, 1), x, yy, 0.28);
      return tone(P.red, clamp(0.54 + eastShade, 0, 1), x, yy, 0.28);
    }
    return P.jade[7]!;
  });
}

/**
 * Imperial balustrade in three Foxiang Ge architectural modes:
 *   - "marble": carved white hanbaiyu limestone balustrade (P.paper + P.stone) with cloud-head posts
 *   - "gold": Foxiang Ge's iconic gilded imperial mezzanine belt (P.gold + P.bronze + P.red)
 *   - "crimson": deep imperial crimson lacquered timber gallery rail (P.red + P.jade/P.gold trim)
 */
function balcony(
  c: PaintCtx,
  x0: number,
  x1: number,
  y: number,
  h: number,
  pitch = 94,
  style: "marble" | "gold" | "crimson" = "crimson",
): void {
  if (style === "marble") {
    // Carved white marble plinth cornice + hanbaiyu pierced stone railing
    fill(c, x0 - 6, y, x1 + 6, y + h + 6, (x, yy, u, v) => {
      const lx = c.lx(x + 0.5);
      const eastS = u * 0.2;
      if (v > 0.78) {
        if (v < 0.84) return tone(P.paper, clamp(0.18 + eastS, 0, 1), x, yy, 0.26);
        return tone(P.stone, clamp(0.22 + (v - 0.84) * 2.2 + eastS, 0, 1), x, yy, 0.26);
      }
      const mod = (((lx - x0) % pitch) + pitch) % pitch;
      const postDist = Math.min(mod, pitch - mod);
      const postW = Math.max(4.5, pitch * 0.085);
      if (postDist < postW || lx < x0 + 2 || lx > x1 - 2) {
        const pu = postDist / postW;
        if (v < 0.18) return tone(P.paper, clamp(0.08 + pu * 0.35 + eastS, 0, 1), x, yy, 0.26);
        return tone(P.stone, clamp(0.12 + pu * 0.36 + eastS, 0, 1), x, yy, 0.26);
      }
      if (v < 0.16) return 0;
      if (v < 0.28) return tone(P.paper, clamp(0.14 + eastS, 0, 1), x, yy, 0.26);
      if (v > 0.66) return tone(P.stone, clamp(0.28 + eastS, 0, 1), x, yy, 0.26);
      // Carved cloud-scroll cutout window in each marble panel
      const panelU = mod / pitch;
      const inHole = v > 0.32 && v < 0.54 && panelU > 0.24 && panelU < 0.76 && Math.abs(panelU - 0.5) > 0.07;
      if (inHole) return 0;
      return tone(P.stone, clamp(0.18 + eastS + (v > 0.55 ? 0.14 : 0), 0, 1), x, yy, 0.26);
    });
    return;
  }

  if (style === "gold") {
    // Foxiang Ge's carved antique bronze & gilded imperial mid-keep mezzanine frieze
    fill(c, x0 - 10, y, x1 + 10, y + h + 8, (x, yy, u, v) => {
      const lx = c.lx(x + 0.5);
      const eastS = u * 0.22;
      if (v < 0.10 || v > 0.90) return P.umber[4]!;
      if (v < 0.22) return tone(P.bronze, clamp(0.18 + eastS, 0, 1), x, yy, 0.26);
      if (v > 0.78) return tone(P.bronze, clamp(0.68 + eastShadeOr(eastS), 0, 1), x, yy, 0.26);
      const cell = ((((lx - x0) % 18) + 18) % 18) / 18;
      if (Math.abs(v - 0.5) < 0.24) {
        if (cell < 0.14 || cell > 0.86) return tone(P.bronze, clamp(0.28 + eastS, 0, 1), x, yy, 0.26);
        if (Math.abs(cell - 0.5) < 0.18 && Math.abs(v - 0.5) < 0.13) return tone(P.gold, clamp(0.42 + eastS, 0, 1), x, yy, 0.26);
        return tone(P.umber, clamp(0.32 + eastS, 0, 1), x, yy, 0.26);
      }
      return tone(P.bronze, clamp(0.38 + eastS + (cell > 0.5 ? 0.14 : 0), 0, 1), x, yy, 0.26);
    });
    return;
  }

  // Deep Imperial Crimson timber viewing balcony with jade/gold corbels
  fill(c, x0 - 10, y + h - 7, x1 + 10, y + h + 11, (x, yy, u, v) => {
    const lx = c.lx(x + 0.5);
    const eastS = u * 0.18;
    if (v < 0.26) return tone(P.gold, clamp(0.38 + eastS, 0, 1), x, yy, 0.28);
    if (v < 0.54) return tone(P.jade, clamp(0.62 + eastS, 0, 1), x, yy, 0.28);
    const corbel = ((((lx - x0) % 24) + 24) % 24) / 24;
    if (corbel < 0.34) return tone(P.jade, clamp((corbel < 0.14 ? 0.45 : 0.78) + eastS, 0, 1), x, yy, 0.28);
    return v < 0.68 ? P.pine[5]! : 0;
  });
  fill(c, x0 - 8, y, x1 + 8, y + h - 5, (x, yy, u, v) => {
    const lx = c.lx(x + 0.5);
    const eastS = u * 0.18;
    const mod = (((lx - x0) % pitch) + pitch) % pitch;
    const postDist = Math.min(mod, pitch - mod);
    if (postDist < 5.0 || lx < x0 + 2 || lx > x1 - 2) {
      if (v < 0.2) return tone(P.gold, clamp((postDist < 2 ? 0.2 : 0.52) + eastS, 0, 1), x, yy, 0.28);
      return tone(P.red, clamp((postDist < 2.2 ? 0.26 : 0.64) + eastS, 0, 1), x, yy, 0.28);
    }
    if (v < 0.14) return 0;
    if (v < 0.32) return tone(P.red, clamp((v < 0.21 ? 0.22 : 0.5) + eastS, 0, 1), x, yy, 0.28);
    if (v < 0.38) return P.red[5]!;
    if (v > 0.84) return tone(P.red, clamp(0.62 + eastS, 0, 1), x, yy, 0.28);
    const k = ((((lx - x0) % 14) + 14) % 14) / 14;
    if (Math.abs(v - 0.58) < 0.085 && k > 0.16 && k < 0.84) return tone(P.red, clamp(0.46 + eastS, 0, 1), x, yy, 0.28);
    return k < 0.26 ? tone(P.red, clamp(0.56 + eastS, 0, 1), x, yy, 0.28) : 0;
  });
}
const eastShadeOr = (v: number): number => v;

/** A hanging imperial silk-tasseled vermilion lantern with subtle warm ember heart and gold caps. */
function lantern(c: PaintCtx, x: number, y0: number, drop: number, r: number): void {
  fill(c, x - 1, y0, x + 1, y0 + drop, () => P.ink[0]!);
  const top = y0 + drop, H = r * 2.45;
  fill(c, x - r, top, x + r, top + H, (xx, y, u, v) => {
    const k = Math.abs(u - 0.5) * 2;
    if (v > 0.11 && v < 0.89 && k > Math.sqrt(Math.max(0, 1 - Math.pow(v * 2 - 1, 2))) * 1.04) return 0;
    if (v < 0.11 || v > 0.89) return k > 0.62 ? 0 : tone(P.gold, u < 0.4 ? 0.22 : 0.56, xx, y, 0.28);
    if (c.d >= 0.5 && Math.abs(((v * 6) % 1) - 0.5) < 0.07) return P.red[5]!;
    const core = Math.hypot(u - 0.44, (v - 0.5) * 1.15);
    if (core < 0.24) return tone(P.ember, 0.22 + core * 1.8, xx, y, 0.28);
    return tone(P.red, u < 0.3 ? 0.14 : u < 0.62 ? 0.34 : 0.6, xx, y, 0.28);
  });
  fill(c, x - 1.4, top + H, x + 1.4, top + H + r * 0.9, (xx, y, _u, v) => (v > 0.45 ? tone(P.red, 0.42, xx, y, 0.28) : P.gold[2]!));
}

interface StoreyOpts {
  /** Bay layout: "corridor" opens sky between crimson pillars; "imperial" draws carved rosewood/crimson lattices. */
  openCorridor?: boolean;
  /** Subtle warm interior lantern glow depth (0 = quiet dark carved wood lattice, 0.3..0.8 = recessed warm candlelight). */
  lit?: (bayIndex: number, bayCount: number) => number;
  /** Hanging imperial red silk lanterns under alternating bay eaves. */
  lanterns?: boolean;
  /** Carved crimson railing along bottom of upper stories. */
  rail?: boolean;
}

/**
 * One Foxiang Ge imperial storey from x0 to x1, top y0 to floor y1:
 * deep Imperial Crimson lacquered round columns on pale marble plinths, painted teal-and-gold
 * upper lintel architrave under deep cool eave shadow, and dark carved rosewood/cedar lattice
 * screens (P.umber + P.timber + P.red frames) with dignified restrained interior warmth —
 * or an open-pillared crimson covered corridor showing morning sky cleanly between columns!
 */
function storey(c: PaintCtx, x0: number, x1: number, y0: number, y1: number, bay: number, seed: number, opts: StoreyOpts = {}): void {
  const d = c.d;
  const H = Math.max(1, y1 - y0);
  const n = Math.max(1, Math.round((x1 - x0) / bay));
  const bw = (x1 - x0) / n;
  const colW = Math.max(11, Math.min(24, bw * 0.15));

  fill(c, x0, y0, x1, y1, (x, y, spanU, v) => {
    const lx = c.lx(x + 0.5);
    const i = clamp(Math.floor((lx - x0) / bw), 0, n - 1);
    const bx = lx - x0 - i * bw;
    const eastShade = spanU * 0.22;
    const eaveShade = v < 0.3 ? Math.pow((0.3 - v) / 0.3, 1.2) : 0;

    // 1. Round Imperial Crimson lacquered columns on carved pale limestone plinths
    const cu = (bx + colW / 2) % bw;
    const isEndCol = lx > x1 - colW / 2 || lx < x0 + colW / 2;
    if (cu < colW || isEndCol) {
      const u = lx > x1 - colW / 2
        ? (lx - (x1 - colW / 2)) / colW
        : lx < x0 + colW / 2
          ? (lx - x0) / (colW / 2) * 0.5 + 0.5
          : cu / colW;
      if (v > 0.91) return tone(P.stone, clamp((u < 0.35 ? 0.12 : 0.48) + eastShade, 0, 1), x, y, 0.28);
      if (Math.abs(v - 0.08) < 0.018 || Math.abs(v - 0.88) < 0.014) {
        return tone(P.bronze, clamp((u < 0.4 ? 0.25 : 0.62) + eaveShade * 0.25, 0, 1), x, y, 0.28);
      }
      if (u < 0.09 || u > 0.91) return P.umber[4]!;
      const colT = clamp(roundT(u, 0.72) + eaveShade * 0.24 + eastShade * 0.6, 0.56, 1);
      if (u > 0.78 && eaveShade > 0.35) return tone(P.umber, clamp(0.55 + eastShade, 0, 1), x, y, 0.26);
      return tone(P.red, colT, x, y, 0.26);
    }

    const innerW = Math.max(1, bw - colW);
    const inner = clamp((bx - colW / 2) / innerW, 0, 1);

    // 2. Painted teal-and-gold imperial upper architrave frieze (hexihui beam under the dougong!)
    if (v < 0.145) {
      if (v < 0.04) return P.pine[5]!;
      if (v > 0.125) return tone(P.gold, clamp(0.4 + eastShade, 0, 1), x, y, 0.28);
      const motif = Math.abs(((inner * 3) % 1) - 0.5);
      if (v > 0.06 && v < 0.11 && motif < 0.16) return tone(P.gold, clamp(0.36 + eastShade, 0, 1), x, y, 0.28);
      return tone(P.jade, clamp(0.56 + eaveShade * 0.25 + eastShade, 0, 1), x, y, 0.28);
    }

    // 3. Open-pillared Foxiang Ge crimson covered corridor (morning sky shines cleanly between posts!)
    if (opts.openCorridor) {
      // Delicate pierced upper fretwork valance (gualuo) under the teal lintel
      if (v < 0.24) {
        const fx = (((inner * 8) % 1) + 1) % 1;
        const fy = (v - 0.145) / 0.095;
        if (fy > 0.82 || fx < 0.22 || Math.abs(fy - 0.45) < 0.15) {
          return tone(P.umber, clamp(0.45 + eastShade, 0, 1), x, y, 0.28);
        }
        return 0;
      }
      // Low carved crimson bench railing along bottom of corridor
      if (v > 0.78) {
        if (v < 0.83) return tone(P.red, clamp(0.38 + eastShade, 0, 1), x, y, 0.28);
        if (v > 0.94) return tone(P.stone, clamp(0.28 + eastShade, 0, 1), x, y, 0.28);
        const bal = (((inner * 10) % 1) + 1) % 1;
        return bal < 0.26 || Math.abs(v - 0.89) < 0.03 ? tone(P.red, clamp(0.5 + eastShade, 0, 1), x, y, 0.28) : 0;
      }
      return 0;
    }

    // 4. Lower imperial crimson wainscot dado (carved dark oxblood wood base panels matching palace-wing)
    if (v > 0.77) {
      if (v < 0.8) return tone(P.red, clamp(0.74 + eastShade, 0.68, 1), x, y, 0.26);
      if (v > 0.95) return tone(P.stone, clamp(0.32 + eastShade, 0, 1), x, y, 0.26);
      const ex = Math.min(inner, 1 - inner) * innerW;
      const wv = (v - 0.8) / 0.15;
      if (ex < 6 || wv < 0.16 || wv > 0.84) return tone(P.red, clamp(0.84 + eastShade, 0.78, 1), x, y, 0.26);
      if (d >= 0.5 && (ex < 8.5 || wv < 0.22 || wv > 0.78)) return tone(P.bronze, clamp(0.52 + eastShade, 0, 1), x, y, 0.26);
      return tone(P.umber, clamp(0.52 + eastShade, 0, 1), x, y, 0.26);
    }

    // 5. Recessed dark carved rosewood/cedar geshan lattice bays (authentic Foxiang Ge palace screens!)
    const wy = (v - 0.145) / 0.625;
    const bayH = H * 0.625;
    const fx = Math.min(inner, 1 - inner) * innerW;
    const fy = Math.min(wy, 1 - wy) * bayH;

    // Deep imperial oxblood outer screen frame
    if (fx < 6 || fy < 5) {
      return tone(P.red, clamp(0.80 + eaveShade * 0.18 + eastShade, 0.74, 1), x, y, 0.26);
    }

    const leaves = innerW > 95 ? 3 : 2;
    const leafU = ((inner - 0.06) / 0.88) * leaves;
    const lf = leafU - Math.floor(leafU);
    const majorStile = lf < 0.11 || lf > 0.89;
    const majorTransom = Math.abs(wy - 0.22) < 0.032 || Math.abs(wy - 0.74) < 0.032;

    if (majorStile || majorTransom) {
      return tone(P.red, clamp(0.86 + eaveShade * 0.14 + eastShade, 0.80, 1), x, y, 0.26);
    }

    // Fine carved dark wood geometric lattice fretwork (matching Foxiang Ge's dense carved dark doors!)
    const subX = (((lf * 4) % 1) + 1) % 1;
    const subY = (((wy * 9) % 1) + 1) % 1;
    const inLattice = d >= 0.5
      ? (subX < 0.24 || subY < 0.22)
      : (d >= 0.25 && (Math.abs(lf - 0.5) < 0.09 || Math.abs(wy - 0.5) < 0.04));

    if (inLattice) {
      return tone(P.umber, clamp(0.32 + eaveShade * 0.35 + eastShade, 0, 1), x, y, 0.28);
    }

    // Deep shadowed interior behind carved lattice (quiet dark rosewood, or subtle warm amber depth if lit)
    const warm = clamp(opts.lit ? opts.lit(i, n) : 0, 0, 1);
    const sideShadow = Math.pow(Math.abs(inner - 0.5) * 2, 2.1) * 0.28;
    if (warm > 0.2) {
      const rad = Math.hypot((inner - 0.5) * 1.2, (wy - 0.48) * 1.4);
      const k = clamp(0.38 + rad * 0.72 + eaveShade * 0.48 + sideShadow + (1 - warm) * 0.42, 0, 1);
      if (k < 0.48) return tone(P.ember, clamp(0.58 + k * 0.8, 0, 1), x, y, 0.3);
      return tone(P.umber, clamp(0.28 + (k - 0.48) * 1.25, 0, 1), x, y, 0.3);
    }
    const baseDark = clamp(0.56 + eaveShade * 0.32 + sideShadow + eastShade + (hash(i, Math.floor(wy * 4), seed) - 0.5) * 0.08, 0, 1);
    return tone(P.umber, baseDark, x, y, 0.28);
  });

  if (opts.rail) {
    balcony(c, x0 - 4, x1 + 4, y1 - Math.max(16, H * 0.2), Math.max(16, H * 0.2), Math.max(36, bw * 0.75), "crimson");
  }

  if (opts.lanterns && d >= 0.25) {
    const lr = Math.max(7, Math.min(11, bw * 0.065));
    const step = n >= 6 ? 2 : 1;
    for (let i = 0; i < n; i += step) {
      lantern(c, x0 + (i + 0.5) * bw, y0 + 16, 18, lr);
    }
  }
}

/**
 * Foxiang Ge carved white hanbaiyu marble balustrade + warm dressed limestone retaining terrace +
 * organic mossy dark-karst crag base (matching palace-terrace/00.webp!).
 */
function marbleTerraceFoundation(c: PaintCtx, x0: number, x1: number, seed: number, cliff = 0): void {
  const d = c.d;
  const botY = cliff > 0 ? Math.min(cliff + 20, 480) : 104;
  const mistStart = cliff > 0 ? cliff * 0.72 : 1e6;
  const mistEnd = cliff > 0 ? cliff + 18 : 1e6;

  // 1. Warm dressed cut-limestone retaining masonry + organic jagged mossy crags below
  fill(c, x0 - 22, 0, x1 + 22, botY, (x, y, u, v) => {
    const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
    if (mistFaded(x, y, ly, mistStart, mistEnd)) return 0;
    const batter = 12 * Math.pow(v, 1.4);
    if (lx < x0 - batter || lx > x1 + batter) return 0;

    const footWave = botY - 12 + 12 * vnoise1(lx / 42, seed + 71) + 5 * vnoise1(lx / 14, seed + 73);
    if (ly > footWave) return 0;

    // Top white marble terrace deck cornice directly supporting the hanbaiyu balustrade
    if (ly < 2.2 / d + 1.4) return P.paper[1]!;
    if (ly < 6.5) return tone(P.paper, 0.36 + u * 0.18, x, y, 0.26);
    if (ly < 9.5) return P.stone[5]!;

    // Mossy dark-karst rocky crags rising irregularly up over the lower masonry
    const rockRise = botY * 0.58 + 18 * vnoise1(lx / 48, seed + 77) + 9 * vnoise1(lx / 16, seed + 79);
    if (ly > rockRise) {
      const col = Math.floor(lx / 24);
      const colF = (lx / 24) - col;
      const kt = 0.44 + 0.22 * hash1(col, seed + 81) + (colF > 0.72 ? 0.24 : colF < 0.2 ? -0.14 : 0) + v * 0.18;
      if (ly < rockRise + 8 && vnoise1(lx / 9, seed + 83) > 0.36) {
        return tone(P.pine, clamp(0.28 + v * 0.45, 0, 1), x, y, 0.3);
      }
      if (vnoise(lx / 10, ly / 6, seed + 85) > 0.64) {
        return tone(P.moss, clamp(0.45 + v * 0.32, 0, 1), x, y, 0.3);
      }
      return tone(P.karst, clamp(kt, 0, 1), x, y, 0.28);
    }

    // Warm cut-limestone ashlar masonry courses (matching palace-terrace/00.webp!)
    const courseH = 14;
    const course = Math.floor((ly - 9) / courseH);
    const rowTop = (ly - 9) % courseH;
    const bx = (lx + course * 33) / 52;
    const blockId = Math.floor(bx);
    const joint = (bx - blockId) < 0.034 || rowTop < 1.15 / d;
    let t = 0.28 + 0.18 * hash(blockId, course, seed + 61) + v * 0.22 + u * 0.1;
    if (rowTop < 2.2 && !joint) t -= 0.1;
    if (ly < 22) t += 0.18 * (1 - (ly - 9) / 13);
    if (joint) t = 0.84;
    if (v > 0.44 && vnoise(lx / 12, ly / 6, seed + 63) > 0.68 - v * 0.16) {
      return tone(P.moss, clamp(0.5 + v * 0.28, 0, 1), x, y, 0.3);
    }
    // Unified warm-neutral weathered limestone/karst family (matches palace-terrace/00.webp & Prize Court!)
    const COOL_TERR = [P.stone[0]!, P.stone[1]!, P.stone[2]!, P.karst[3]!, P.karst[5]!, P.karst[6]!, P.karst[7]!];
    return tone(hash(blockId, course, seed + 67) > 0.68 ? COOL_TERR : P.stone, clamp(t, 0, 1), x, y, 0.28);
  });

  // 2. Carved white hanbaiyu marble balustrade running cleanly along the terrace deck (y = -32 .. 0)
  balcony(c, x0, x1, -30, 28, 72, "marble");
}

/**
 * The lit hall seen through the open doors (the plate under the op.doors sprite): warm lamplight,
 * polished boards catching a bright pool, interior red-umber columns, hanging lamp, gold far screen.
 */
function hallBeyond(c: PaintCtx, x0: number, w: number, y1: number, h: number): void {
  fill(c, x0, y1 - h, x0 + w, y1, (x, y, u, v) => {
    const lx = c.lx(x + 0.5) - x0, ly = c.ly(y + 0.5) - (y1 - h);
    const rev = Math.min(u, 1 - u) * w;
    if (rev < 6) return tone(P.umber, rev < 2 ? 0.95 : 0.55 - v * 0.2, x, y, 0.3);
    if (v > 0.84) {
      const pool = 1 - Math.abs(u - 0.5) * 2.2;
      const t = 0.9 - pool * 0.7 - (v - 0.84) * 0.8;
      return tone(P.ember, clamp(t, 0, 1), x, y, 0.35);
    }
    for (const cu of [0.22, 0.78]) if (Math.abs(u - cu) * w < 9) return tone(P.umber, Math.abs(u - cu) * w < 3 ? 0.25 : 0.5, x, y, 0.3);
    const lr = Math.hypot(lx - w / 2, ly - h * 0.24);
    if (lr < 9) return lr < 4 ? P.ember[0]! : tone(P.ember, 0.3 + lr / 20, x, y, 0.3);
    if (Math.abs(lx - w / 2) < 0.8 && ly < h * 0.24) return P.umber[4]!;
    if (v > 0.5 && v <= 0.84 && u > 0.3 && u < 0.7) return tone(P.gold, 0.45 + (v - 0.5) * 0.4 + (bayer4(x, y) < 0.2 ? 0.15 : 0), x, y, 0.3);
    const t = v < 0.12 ? 0.98 : 0.3 + (1 - v) * 0.6 + Math.abs(u - 0.5) * 0.25;
    return tone(v < 0.35 ? P.umber : P.ember, clamp(v < 0.35 ? 0.4 + (0.35 - v) * 1.6 : t, 0, 1), x, y, 0.35);
  });
}

/**
 * Foxiang Ge ceremonial entrance pavilion centered on the crimson doors (dx..dx+dw, dh tall, seated at y = -12):
 * carved white hanbaiyu marble entrance steps, Imperial Crimson columns, dark carved rosewood lattice side bays,
 * carved 墨宮 imperial plaque, painted teal-and-gold dougong frieze, and glazed jade-emerald curved roof.
 */
function gateHall(c: PaintCtx, dx: number, dw: number, dh: number, seed: number, scale = 1): void {
  const d = c.d;
  const gc = dx + dw / 2;
  const cw = Math.max(12, Math.round(24 * scale));
  const sb = Math.max(48, Math.round(108 * scale));
  const half = dw / 2 + cw + sb + cw;
  const x0 = gc - half, x1 = gc + half;
  const fl = -12, doorTop = fl - dh;
  const lintel = doorTop - Math.round(52 * scale);
  const friezeH = Math.max(14, Math.round(30 * scale));
  const frieze = lintel - friezeH;

  // Carved white marble entrance platform & stepped stairs
  fill(c, x0 - 14, fl, x1 + 14, 12, (x, y, u, v) => {
    const lx = c.lx(x + 0.5);
    if (v < 0.18) return tone(P.paper, u < 0.5 ? 0.1 : 0.28, x, y, 0.26);
    const joint = (((lx - x0) / 52) % 1 + 1) % 1 < 0.032;
    return tone(P.stone, clamp(0.24 + v * 0.28 + (joint ? 0.3 : 0) + (u > 0.92 ? 0.18 : 0), 0, 1), x, y, 0.26);
  });
  for (const [sy, ext] of [[-6, 32 * scale], [0, 52 * scale]] as const) {
    fill(c, dx - ext, sy - 6, dx + dw + ext, sy, (x, y, u, v) =>
      tone(P.paper, v < 0.3 ? 0.1 : u > 0.94 ? 0.65 : 0.34, x, y, 0.26));
  }

  // Warm illuminated interior plate behind the swinging doors
  hallBeyond(c, dx, dw, fl, dh);

  // Flanking dark carved rosewood lattice bays framed in Imperial Crimson (matching palace-wing/00.webp!)
  for (const side of [-1, 1]) {
    const b0 = side < 0 ? x0 + cw : dx + dw + cw, b1 = b0 + sb;
    storey(c, b0, b1, lintel, fl, sb, seed + (side < 0 ? 11 : 12), {
      lit: () => 0.15,
    });
  }

  // Painted teal-and-gold lintel spandrel over doorway + carved 墨宮 imperial plaque
  fill(c, dx, lintel, dx + dw, doorTop, (x, y, _u, v) => tone(P.jade, v > 0.84 ? 0.9 : 0.7, x, y, 0.28));
  const pw = Math.min(dw * 0.68, 144 * scale), ph = Math.max(18, 36 * scale);
  fill(c, gc - pw / 2, doorTop - ph - 8 * scale, gc + pw / 2, doorTop - 8 * scale, (x, y, u, v) => {
    const ex = Math.min(u, 1 - u) * pw, ey = Math.min(v, 1 - v) * ph;
    if (ex < 1.2 || ey < 1.2) return P.ink[0]!;
    if (ex < 4 || ey < 4) return tone(P.gold, u < 0.4 ? 0.18 : 0.52, x, y, 0.28);
    if (ex < 6 || ey < 6) return P.red[4]!;
    return tone(P.jade, 0.78, x, y, 0.28);
  });
  if (d >= 0.25 && ph >= 22) {
    const gs = Math.round(ph * 0.66), gx = gc - gs - 4, gy = doorTop - ph - 3 * scale;
    row(c, "墨宮", gx + 1, gy + 1, gs, P.ink[0]!, 0.42, 0.11);
    row(c, "墨宮", gx, gy, gs, P.gold[1]!, 0.42, 0.11);
  }

  // Crimson & antique-gold doorway frame
  fill(c, dx - 8, doorTop - 8, dx + dw + 8, fl, (x, y) => {
    const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
    if (lx > dx && lx < dx + dw && ly > doorTop) return 0;
    const e = Math.min(Math.abs(lx - dx), Math.abs(lx - dx - dw), Math.abs(ly - doorTop));
    if (e < 2.2) return tone(P.gold, 0.34, x, y, 0.28);
    if (e < 4.8) return tone(P.red, 0.44, x, y, 0.28);
    return P.umber[4]!;
  });

  // Four Imperial Crimson lacquered entrance columns on pale carved marble plinths
  const cols = [x0 + cw / 2, dx - cw / 2, dx + dw + cw / 2, x1 - cw / 2];
  cols.forEach((cx, ci) => {
    const eastS = (ci / 3) * 0.18;
    fill(c, cx - cw / 2, lintel, cx + cw / 2, fl, (x, y, u, v) => {
      if (v > 0.93) return tone(P.paper, clamp((u < 0.35 ? 0.14 : 0.48) + eastS, 0, 1), x, y, 0.26);
      if (Math.abs(v - 0.08) < 0.016 || Math.abs(v - 0.89) < 0.015) {
        return tone(P.gold, clamp((u < 0.4 ? 0.22 : 0.56) + eastS, 0, 1), x, y, 0.28);
      }
      const topShade = v < 0.2 ? (0.2 - v) / 0.2 * 0.26 : 0;
      return tone(P.red, clamp(roundT(u, 0.48) + topShade + eastS, 0, 1), x, y, 0.28);
    });
  });

  // Painted teal-and-gold dougong bracket frieze + sweeping glazed jade-emerald roof
  brackets(c, x0 - 12 * scale, x1 + 12 * scale, frieze, friezeH, Math.max(16, Math.round(28 * scale)));
  const eave = frieze - 3;
  roof(c, x0 - 82 * scale, x1 + 82 * scale, eave, Math.max(58, Math.round(158 * scale)), 0.31, seed + 1, true, {
    crest: true,
    liftK: 0.46,
    eaveOver: 0.105,
    soffit: Math.max(10, Math.round(20 * scale)),
  });

  if (d >= 0.25 && scale >= 0.65) {
    for (const side of [-1, 1]) lantern(c, gc + side * (dw / 2 + cw + sb * 0.5), eave + 6, 22 * scale, Math.max(8, 14 * scale));
  }
}

export interface PalaceP {
  /** Length of the hall complex, px; the anchor is the floor line at its west end. */
  w: number;
  /** Ground storey, upper storey and top pavilion heights, px. */
  h0: number;
  h1: number;
  h2: number;
  /** The entrance: x from the west end, width, height, px. */
  door: [number, number, number];
  /** Optional cliff depth below y = 0 (omit/0 on website & tucked backing piece). */
  cliff?: number;
}

export const palace = definePainter<PalaceP>("op.palace", {
  bounds(p) {
    const sc = clamp(p.h0 / 538, 0.35, 1.35);
    const y1 = p.cliff && p.cliff > 0 ? Math.ceil(p.cliff + 40) : 112;
    const xPadL = Math.max(160, Math.round(360 * sc));
    const xPadR = Math.max(120, Math.round(180 * sc));
    return [-xPadL, -(p.h0 + p.h1 + p.h2 + Math.round(1220 * sc)), p.w + xPadR, y1];
  },
  paint(c, p) {
    const w = p.w, seed = c.seed;
    const [dx, dw, dh] = p.door;
    const cliff = p.cliff && p.cliff > 0 ? p.cliff : 0;
    const sc = clamp(p.h0 / 538, 0.35, 1.35);

    // ---------------------------------------------------------------------------------------------
    // MODE A: WIDE FOXING GE IMPERIAL COMPOUND (w >= 2000, e.g. opening.test.mjs w = 2890)
    // Symmetrical-inspired imperial layout matching the Beijing Summer Palace / Foxiang Ge silhouette:
    // carved white hanbaiyu marble terrace + limestone base, soaring 4-tiered jade-roofed central
    // octagonal keep with gilded imperial belt & golden lotus-urn baoding, linked by open-pillared
    // crimson covered corridors to flanking two-story jade-roofed pavilions!
    // ---------------------------------------------------------------------------------------------
    if (w >= 2000) {
      marbleTerraceFoundation(c, -64, w - 18, seed, cliff);

      const keepCx = w * 0.52;
      // 1. Open-pillared Imperial Crimson Covered Corridors linking the central keep to flanking pavilions
      const corrTop = -p.h0 * 0.54;
      const wCorrL = w * 0.16, wCorrR = keepCx - w * 0.175;
      const eCorrL = keepCx + w * 0.175, eCorrR = w * 0.835;
      for (const [cx0, cx1, sOff] of [[wCorrL, wCorrR, 31], [eCorrL, eCorrR, 32]] as const) {
        storey(c, cx0, cx1, corrTop, -6, 118, seed + sOff, { openCorridor: true });
        brackets(c, cx0 - 4, cx1 + 4, corrTop - 14, 16, 22);
        roof(c, cx0 - 22, cx1 + 22, corrTop - 16, 108, 0.12, seed + sOff + 10, false, {
          liftK: 0.2,
          eaveOver: 0.04,
          soffit: 13,
        });
      }

      // 2. Flanking Two-Story Jade-Roofed East Pavilion (matching palace-wing/00.webp!)
      const epL = w * 0.805, epR = w - 98;
      const epH0 = p.h0 * 0.58, epH1 = p.h1 * 0.58;
      storey(c, epL, epR, -epH0, -6, 134, seed + 33, { lit: () => 0.18, lanterns: true });
      brackets(c, epL - 6, epR + 6, -epH0 - 16, 18, 24);
      const ep2L = epL + 26, ep2R = epR - 26;
      const ep2Bot = -epH0 - 82, ep2Top = ep2Bot - epH1;
      storey(c, ep2L, ep2R, ep2Top, ep2Bot + 16, 120, seed + 34, { lit: () => 0.22, rail: true });
      brackets(c, ep2L - 6, ep2R + 6, ep2Top - 14, 16, 22);
      roof(c, ep2L - 74, ep2R + 74, ep2Top - 16, 152, 0.34, seed + 35, true, { liftK: 0.45, eaveOver: 0.1, soffit: 16 });
      roof(c, epL - 62, epR + 62, -epH0 - 18, 136, 0.24, seed + 36, true, { liftK: 0.44, eaveOver: 0.08, hornL: false, soffit: 16 });

      // 3. SOARING 4-TIERED OCTAGONAL FOXING GE CENTRAL KEEP (glazed jade roofs + Imperial Crimson + gold belt + golden baoding urn!)
      const k0L = keepCx - w * 0.205, k0R = keepCx + w * 0.205;
      const g0 = -p.h0 * 0.98;
      const r0 = Math.round(226 * sc);

      const k1L = keepCx - w * 0.165, k1R = keepCx + w * 0.165;
      const g1Bot = g0 - r0 * 0.54;
      const g1 = g1Bot - p.h1 * 0.96;
      const r1 = Math.round(206 * sc);

      const k2L = keepCx - w * 0.125, k2R = keepCx + w * 0.125;
      const g2Bot = g1 - r1 * 0.56;
      const g2 = g2Bot - p.h2 * 0.88;
      const r2 = Math.round(192 * sc);

      const k3L = keepCx - w * 0.082, k3R = keepCx + w * 0.082;
      const g3Bot = g2 - r2 * 0.58;
      const g3 = g3Bot - p.h2 * 0.68;
      const r3 = Math.round(218 * sc);

      // Top-down storeys so each lower sweeping jade roof overlaps upper bases cleanly
      storey(c, k3L, k3R, g3, g3Bot + 22, 118, seed + 41, { lit: () => 0.28, rail: true });
      brackets(c, k3L - 6, k3R + 6, g3 - 16, 18, 22);

      storey(c, k2L, k2R, g2, g2Bot + 24, 124, seed + 42, { lit: () => 0.24, rail: true });
      brackets(c, k2L - 8, k2R + 8, g2 - 20, 22, 24);

      storey(c, k1L, k1R, g1, g1Bot + 26, 134, seed + 43, { lit: () => 0.22, rail: true, lanterns: true });
      brackets(c, k1L - 10, k1R + 10, g1 - 22, 24, 26);

      // Raised carved white marble podium under the Central Keep
      balcony(c, k0L - 22, k0R + 22, -46, 40, 68, "marble");
      storey(c, k0L, k0R, g0, -34, 146, seed + 44, { lit: (i, n) => (Math.abs(i - (n - 1) / 2) <= 1 ? 0.32 : 0.14), lanterns: true });
      brackets(c, k0L - 12, k0R + 12, g0 - 24, 26, 28);

      // Sweeping jade roofs + iconic gilded imperial mezzanine belt + gleaming golden lotus-urn crown!
      roof(c, k3L - 124 * sc, k3R + 124 * sc, g3 - 18, r3, 0.58, seed + 51, true, {
        spire: Math.round(155 * sc),
        liftK: 0.48,
        eaveOver: 0.11,
        soffit: 20,
      });
      balcony(c, k3L - 14, k3R + 14, g3Bot - 16, 26, 76, "crimson");

      roof(c, k2L - 134 * sc, k2R + 134 * sc, g2 - 22, r2, 0.36, seed + 52, true, {
        liftK: 0.46,
        eaveOver: 0.105,
        soffit: 22,
      });
      balcony(c, k2L - 18, k2R + 18, g2Bot - 18, 28, 86, "crimson");

      roof(c, k1L - 144 * sc, k1R + 144 * sc, g1 - 24, r1, 0.28, seed + 53, true, {
        liftK: 0.45,
        eaveOver: 0.105,
        soffit: 24,
      });
      // Iconic carved golden mezzanine frieze belt wrapping the middle of Foxiang Ge!
      balcony(c, k1L - 20, k1R + 20, g1Bot - 22, 34, 92, "gold");

      roof(c, k0L - 138 * sc, k0R + 138 * sc, g0 - 26, r0, 0.24, seed + 54, true, {
        liftK: 0.44,
        eaveOver: 0.105,
        soffit: 26,
      });

      // 4. Ceremonial West Entrance Pavilion centered on op.doors
      gateHall(c, dx, dw, dh, seed + 20, sc);
      return;
    }

    // ---------------------------------------------------------------------------------------------
    // MODE B: COMPACT FOXING GE PAGODA CITADEL (w < 2000, e.g. windows.ts Dawn band w = 1200,
    // AND tucked-in structural plate backing in world/sections/palace.ts w ~ 806)
    // Scales every roof, bracket, spire & overhang cleanly with `sc = clamp(h0 / 538, 0.35, 1.35)`!
    // ---------------------------------------------------------------------------------------------
    marbleTerraceFoundation(c, -Math.round(52 * sc), w - Math.round(14 * sc), seed, cliff);

    const cx = w * 0.5;
    const k0L = cx - w * 0.42, k0R = cx + w * 0.42;
    const g0 = -p.h0 * 0.98;
    const r0 = Math.round(196 * sc);

    const k1L = cx - w * 0.34, k1R = cx + w * 0.34;
    const g1Bot = g0 - r0 * 0.54;
    const g1 = g1Bot - p.h1 * 0.94;
    const r1 = Math.round(182 * sc);

    const k2L = cx - w * 0.24, k2R = cx + w * 0.24;
    const g2Bot = g1 - r1 * 0.56;
    const g2 = g2Bot - p.h2 * 0.9;
    const r2 = Math.round(168 * sc);

    const k3L = cx - w * 0.155, k3R = cx + w * 0.155;
    const g3Bot = g2 - r2 * 0.58;
    const g3 = g3Bot - p.h2 * 0.72;
    const r3 = Math.round(186 * sc);

    const b1 = Math.max(10, Math.round(22 * sc));
    const b2 = Math.max(9, Math.round(20 * sc));
    const b3 = Math.max(8, Math.round(16 * sc));

    storey(c, k3L, k3R, g3, g3Bot + 18 * sc, Math.max(64, 112 * sc), seed + 41, { lit: () => 0.3, rail: true });
    brackets(c, k3L - 6 * sc, k3R + 6 * sc, g3 - b3 + 2, b3, Math.max(12, 22 * sc));

    storey(c, k2L, k2R, g2, g2Bot + 20 * sc, Math.max(70, 122 * sc), seed + 42, { lit: () => 0.24, rail: true });
    brackets(c, k2L - 8 * sc, k2R + 8 * sc, g2 - b2 + 2, b2, Math.max(14, 24 * sc));

    storey(c, k1L, k1R, g1, g1Bot + 22 * sc, Math.max(76, 134 * sc), seed + 43, { lit: () => 0.22, rail: true, lanterns: sc >= 0.7 });
    brackets(c, k1L - 8 * sc, k1R + 8 * sc, g1 - b1 + 2, b1, Math.max(15, 26 * sc));

    balcony(c, k0L - 14 * sc, k0R + 14 * sc, -Math.round(38 * sc), Math.round(34 * sc), Math.max(42, 64 * sc), "marble");
    storey(c, k0L, k0R, g0, -Math.round(28 * sc), Math.max(82, 144 * sc), seed + 44, { lit: () => 0.24, lanterns: sc >= 0.7 });
    brackets(c, k0L - 10 * sc, k0R + 10 * sc, g0 - b1 + 2, b1, Math.max(16, 28 * sc));

    // Draw each roof cleanly followed by the gallery balustrade crowning its upper ridge
    // (top-to-bottom order ensures lower roofs never obscure upper storeys, while the iconic
    // Foxiang Ge gilded mid-belt & crimson upper balustrades gleam cleanly above each jade roof!)
    roof(c, k3L - 98 * sc, k3R + 98 * sc, g3 - b3, r3, 0.58, seed + 51, true, {
      spire: Math.round(138 * sc),
      liftK: 0.48,
      eaveOver: 0.11,
      soffit: Math.max(9, Math.round(18 * sc)),
    });

    roof(c, k2L - 108 * sc, k2R + 108 * sc, g2 - b2, r2, 0.36, seed + 52, true, {
      liftK: 0.46,
      eaveOver: 0.105,
      soffit: Math.max(10, Math.round(20 * sc)),
    });
    balcony(c, k3L - 12 * sc, k3R + 12 * sc, g2 - b2 - r2 - 20 * sc, Math.round(24 * sc), Math.max(36, 70 * sc), "crimson");

    roof(c, k1L - 114 * sc, k1R + 114 * sc, g1 - b1, r1, 0.28, seed + 53, true, {
      liftK: 0.45,
      eaveOver: 0.105,
      soffit: Math.max(11, Math.round(22 * sc)),
    });
    balcony(c, k2L - 14 * sc, k2R + 14 * sc, g1 - b1 - r1 - 22 * sc, Math.round(26 * sc), Math.max(40, 80 * sc), "crimson");

    roof(c, k0L - 108 * sc, k0R + 108 * sc, g0 - b1, r0, 0.24, seed + 54, true, {
      liftK: 0.44,
      eaveOver: 0.105,
      soffit: Math.max(12, Math.round(24 * sc)),
    });
    // Signature Foxiang Ge gilded gold mid-gallery belt crowning the grand first-tier jade roof!
    balcony(c, k1L - 16 * sc, k1R + 16 * sc, g0 - b1 - r0 - 26 * sc, Math.round(30 * sc), Math.max(44, 86 * sc), "gold");

    gateHall(c, dx, dw, dh, seed + 20, sc);
  },
});

export interface DoorsP {
  /** The doorway's width and height, px; the anchor is its foot at the west jamb. */
  w: number;
  h: number;
  /** Frames from shut to open; `frame` is the one shown (code-driven: the driver eases it). */
  frames?: number;
  frame?: number;
}

/**
 * The gate hall's doors (round 7; Dex: "door opening anims should exist"): two leaves hand-matched
 * to Foxiang Ge's West Entrance Pavilion (carved dark rosewood upper latticework matching the
 * flanking colonnade screens, deep imperial dark-crimson lacquer lower panels, and subtle antique
 * bronze studs & ring handles). They swing IN cleanly between the pavilion's crimson columns,
 * revealing the dimly lantern-lit Hall of Works interior behind them.
 */
export const doors = definePainter<DoorsP>("op.doors", {
  bounds(p) {
    return [-64, -p.h - 10, p.w + 64, 14];
  },
  paint(c, p) {
    const d = c.d;
    const n = Math.max(2, p.frames ?? 12);
    const k = clamp((p.frame ?? 0) / (n - 1), 0, 1);
    const ang = k * 1.42;
    const lw = p.w / 2, cos = Math.cos(ang), sin = Math.sin(ang);
    const W = p.w, Hh = p.h;
    // When doors open, paint a clean deeply shadowed dark-cedar Hall of Works interior & crisp
    // warm hanging palace lantern (eliminates concentric Bayer ring halo & raw orange step spill!)
    if (k > 0.03) {
      fill(c, 0, -Hh, W, 0, (x, y, u, v) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5) + Hh;
        // Deep shadowed upper lintel overhang & recessed dark wooden door jambs
        if (v < 0.06 || u < 0.04 || u > 0.96) return P.umber[5]!;
        // Interior ceiling crossbeam & dark recessed hall pillars
        if (v < 0.14 && Math.abs(v - 0.10) < 0.025) return P.umber[4]!;
        const inInnerCol = Math.abs(u - 0.20) < 0.035 || Math.abs(u - 0.80) < 0.035;
        if (inInnerCol && v < 0.86) {
          return Math.abs(u - 0.5) < 0.30 ? P.umber[3]! : P.umber[4]!;
        }
        // Dark polished cedar threshold planks along floor (bottom 15%)
        if (v > 0.85) {
          const plankLine = Math.abs(((v - 0.85) * 24) % 1 - 0.5) > 0.42;
          const seamX = Math.abs(((u * 5) % 1) - 0.5) > 0.46;
          if (plankLine || seamX) return P.umber[5]!;
          const centerPool = clamp(1 - Math.abs(u - 0.5) * 2.1, 0, 1);
          const ft = clamp(0.68 - centerPool * 0.42 + (v - 0.85) * 1.1, 0.20, 0.92);
          return centerPool > 0.35 && v < 0.95 ? tone(P.timber, clamp(ft + 0.18, 0.35, 0.95), x, y, 0.18) : tone(P.umber, ft, x, y, 0.18);
        }
        // Hanging imperial hexagonal palace lantern (crisp cord, bronze frame, glowing silk core, crimson tassel)
        const lanX = W * 0.5, lanY = Hh * 0.31;
        if (Math.abs(lx - lanX) < 1.1 && ly < lanY - 11) return P.ink[0]!;
        const dlx = Math.abs(lx - lanX), dly = ly - lanY;
        if (dly >= -11 && dly <= 12 && dlx <= 8.5) {
          if (dly < -8 || dly > 9) return dlx < 6.5 ? P.bronze[3]! : 0;
          if (dlx > 7.2 || Math.abs(dlx - 3.2) < 0.7) return P.bronze[4]!;
          const core = Math.hypot(dlx / 7, dly / 9);
          return core < 0.38 ? P.ember[0]! : core < 0.72 ? P.ember[1]! : P.ember[2]!;
        }
        if (dly > 12 && dly < 21 && dlx < 2.2) return dly < 15 ? P.bronze[2]! : P.red[4]!;
        // Round 71 (W-HUNT-71-08): Recessed dark-cedar paneled vestibule wall with carved timber stiles, dado rail & subtle
        // wood-grain lantern bounce (replaces the 4 flat concentric brown bullseye circles inside the open Ink Palace doorway!)
        const lintelDark = v < 0.22 ? (0.22 - v) * 1.45 : 0;
        const dist = Math.hypot((lx - lanX) / (W * 0.52), (ly - lanY) / (Hh * 0.56));
        const warm = clamp(1 - dist * 1.05 - lintelDark * 0.65, 0, 1);
        const stile = Math.abs(u - 0.35) < 0.024 || Math.abs(u - 0.65) < 0.024;
        const rail = Math.abs(v - 0.54) < 0.022 || Math.abs(v - 0.82) < 0.022;
        if (stile || rail) {
          return warm > 0.45 ? P.umber[3]! : P.umber[5]!;
        }
        const grainV = (vnoise(lx * 0.28, ly * 0.05, 941) - 0.5) * 0.14;
        const panelShade = v > 0.56 ? 0.10 : 0;
        const wt = clamp(0.84 - warm * 0.34 + lintelDark * 0.35 + panelShade + grainV, 0.36, 0.96);
        return tone(P.umber, wt, x, y, 0.22);
      });
    }
    for (const side of [-1, 1]) {
      const hinge = side < 0 ? 0 : W;
      const span = lw * cos;
      const xa = side < 0 ? 0 : W - span, xb = side < 0 ? span : W;
      if (span < 0.4 / d) continue;
      fill(c, xa, -Hh, xb, 0, (x, y, _u, v) => {
        const lx = c.lx(x + 0.5);
        const sl = (Math.abs(lx - hinge) / Math.max(1e-3, cos)) / lw;
        if (sl > 1.001) return 0;
        const sw = sl * lw;
        const ey = Math.min(v, 1 - v) * Hh;
        // Thin warm lantern rim on the meeting stile only while the leaf swings inward
        if (k > 0.06 && (1 - sl) * lw * cos < 1.3 / d) return tone(P.bronze, 0.42 + (1 - k) * 0.25, x, y, 0.25);
        // Outer & meeting stiles in deep shadowed umber-lacquer + grounded threshold contact line (Round 30 P10)
        if (v > 0.968) return P.umber[5]!;
        if (sw < 3.0 || lw - sw < 2.4 || ey < 3.0) return P.umber[4]!;
        const lintelShade = v < 0.28 ? Math.pow((0.28 - v) / 0.28, 1.15) * 1.25 : 0;
        const inUpperLattice = v >= 0.06 && v < 0.50 && sl >= 0.12 && sl <= 0.88;
        if (inUpperLattice) {
          // Two carved rosewood latticework panels per leaf matching palace-wing's native screens
          const pu = (sl - 0.12) / 0.76;
          const pv = (v - 0.06) / 0.44;
          const isMidMullion = Math.abs(pu - 0.5) < 0.055;
          const isOuterFrame = pu < 0.06 || pu > 0.94 || pv < 0.07 || pv > 0.93;
          if (isOuterFrame || isMidMullion) return tone(P.red, clamp(0.86 + lintelShade * 0.12 + sin * 0.1, 0.75, 1), x, y, 0.2);
          const gx = ((pu * 2) % 1) * 4, gy = pv * 6;
          const onBar = (gx - Math.floor(gx) < 0.24) || (gy - Math.floor(gy) < 0.22);
          return onBar ? P.umber[3]! : P.umber[5]!;
        }
        // Horizontal rail dividing upper lattice from lower imperial crimson panels
        if (v >= 0.50 && v < 0.56) {
          return v < 0.525 ? P.red[4]! : P.umber[4]!;
        }
        // Antique bronze ring handle & escutcheon plate near meeting edge
        const hx = (0.84 - sl) * lw * cos, hy = (v - 0.57) * Hh;
        const rr = Math.hypot(hx / Math.max(0.25, cos), hy - 4);
        if (Math.abs(rr - 5.2) < 1.1) return P.bronze[2]!;
        if (Math.hypot(hx / Math.max(0.25, cos), hy + 2) < 3.8) return P.bronze[3]!;
        // Lower carved imperial crimson panel with recessed dark-umber molding & subtle bronze studs
        const inInset = v >= 0.61 && v <= 0.91 && sl >= 0.14 && sl <= 0.86;
        const onInsetEdge = inInset && (v < 0.635 || v > 0.885 || sl < 0.18 || sl > 0.82);
        if (onInsetEdge) return P.umber[4]!;
        if (d >= 0.5 && inInset && !onInsetEdge) {
          const row = (v - 0.64) / 0.24 * 3.0, col = (sl - 0.20) / 0.60 * 3.0;
          const ry = (row - Math.round(row)) * (Hh * 0.08), rx = (col - Math.round(col)) * (lw * 0.20) * cos;
          if (row > -0.35 && row < 3.35 && col > -0.35 && col < 3.35 && (rx * rx) / Math.max(0.2, cos * cos) + ry * ry < 3.2) {
            return (side < 0 ? rx : -rx) + ry < -0.3 ? P.bronze[2]! : P.bronze[4]!;
          }
        }
        let t = 0.78 + v * 0.10 + lintelShade * 0.18 + sin * 0.16;
        if (sl > 0.92) t += 0.08;
        return tone(P.red, clamp(t, 0.72, 1), x, y, 0.25);
      });
    }
    if (k < 0.04) {
      // Subtle dark meeting seam when shut
      fill(c, W / 2 - 0.7, -Hh + 4, W / 2 + 0.7, 0, () => P.umber[5]!);
      return;
    }
    // Crisp dark cedar sill shadow strictly inside doorway width (no raw orange Bayer strip on marble!)
    fill(c, 1, -1, W - 1, 1.5, () => P.umber[5]!);
  },
});

export interface TowerP {
  /** Height to the tip of the finial, px; the anchor is its foot. */
  h: number;
  /** Width of the main watch-chamber shaft, px. */
  w?: number;
}

/**
 * Foxiang Ge Imperial Gate Pagoda Watchtower (matching the modular Summer Palace aesthetic):
 * battered warm limestone bastion base topped with a carved white hanbaiyu marble balustrade,
 * deep Imperial Crimson colonnades & dark carved rosewood lattice watch-chambers, painted
 * teal-and-gold dougong brackets, gilded imperial mid-belt, sweeping glazed jade-emerald curved
 * pagoda roofs with hanging silk corner lanterns, and a gleaming golden lotus-urn baoding crown!
 */
export const tower = definePainter<TowerP>("op.tower", {
  bounds(p) {
    const w = p.w ?? 72;
    const half = w / 2;
    const ov2 = Math.max(20, half * 1.04);
    const reach = Math.ceil((half * 0.86 + ov2) * 1.25 + 24);
    return [-reach, -p.h - 48, reach, 14];
  },
  paint(c, p) {
    const w = p.w ?? 72, half = w / 2, H = p.h, seed = c.seed;
    const sc = clamp(H / 960, 0.38, 1.35);
    const baseH = H * 0.27;
    const ySkirt = -H * 0.5;
    const yMain = -H * 0.725;
    const yCupola = -H * 0.858;
    const halfMid = half * 0.86;
    const halfTop = half * 0.56;
    const ov1 = Math.max(16, half * 0.86);
    const ov2 = Math.max(20, half * 1.04);
    const ov3 = Math.max(14, half * 0.74);

    // 1. Weathered warm ochre-sandstone battered bastion base (matching palace-terrace-w ashlar!) + dark arched lantern doorway + mossy karst root edge
    const footFlare = Math.max(11, half * 0.44);
    fill(c, -half - footFlare - 12, -baseH - 9 * sc, half + footFlare + 12, 10, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      // White marble coping cornice crowning the stone bastion
      if (ly < -baseH) {
        const capW = half + Math.max(7, 14 * sc);
        if (Math.abs(lx) > capW) return 0;
        const u = (lx + capW) / (2 * capW);
        if (Math.abs(lx) > capW - 1.4) return P.ink[1]!;
        return tone(P.paper, ly < -baseH - 5 * sc ? (u < 0.45 ? 0.14 : 0.36) : (u < 0.3 ? 0.38 : 0.72), x, y, 0.26);
      }
      const bv = clamp((ly + baseH) / baseH, 0, 1);
      const bat = half + Math.max(5, 9 * sc) + footFlare * Math.pow(bv, 1.38);
      if (Math.abs(lx) > bat) return 0;
      const footWave = 3 + 5 * vnoise1(lx / 14, seed + 91) + 2.5 * vnoise1(lx / 5, seed + 92);
      if (ly > footWave) return 0;
      const u = (lx + bat) / (2 * bat);
      // Crisp dark ink pixel contour along outer walls
      if (bat - Math.abs(lx) < 1.35 / Math.max(0.5, c.d)) return P.ink[1]!;

      // Recessed arched stone doorway with warm glowing hanging imperial lantern inside
      const nw = Math.min(16, half * 0.36);
      const nTop = -baseH * 0.44, nBot = -baseH * 0.04;
      if (Math.abs(lx) < nw + 6.5 && ly > nTop - 7 && ly < nBot + 2) {
        const archR = nw;
        const archCy = nTop + archR * 0.75;
        const inArch = ly >= archCy ? Math.abs(lx) <= nw : Math.hypot(lx, (ly - archCy) * 1.15) <= archR;
        const inRing = ly >= archCy ? Math.abs(lx) <= nw + 5.5 : Math.hypot(lx, (ly - archCy) * 1.15) <= archR + 5.5;
        if (inArch && ly <= nBot) {
          // Warm hanging lantern inside dark shadowed stone chamber
          const lanY = archCy + 2;
          const dist = Math.hypot(lx, (ly - lanY) * 0.9);
          if (Math.abs(lx) < 1.0 && ly < lanY - 4) return P.ink[0]!;
          if (Math.abs(lx) < 3.4 && Math.abs(ly - lanY) < 5.5) {
            return dist < 2.2 ? P.ember[0]! : tone(P.ember, clamp(dist / 6, 0.15, 0.85), x, y, 0.25);
          }
          const glow = clamp(dist / (nw * 1.35), 0, 1);
          if (glow < 0.65) return tone(P.umber, clamp(0.18 + glow * 0.95, 0, 1), x, y, 0.28);
          return P.umber[5]!;
        }
        if (inRing && ly <= nBot + 1) {
          const ang = Math.atan2(ly - archCy, lx);
          const vJoint = Math.abs(((ang * 5) % 1 + 1) % 1 - 0.5) > 0.44;
          if (vJoint || (ly < archCy && Math.abs(Math.hypot(lx, (ly - archCy) * 1.15) - archR) < 1.3)) return P.umber[4]!;
          return tone(P.stone, clamp(0.46 + (lx > 0 ? 0.16 : -0.06), 0.2, 0.9), x, y, 0.26);
        }
      }

      // Warm weathered ochre-sandstone ashlar courses matching palace-terrace-w/00.webp!
      const courseH = Math.max(10, Math.round(16 * sc));
      const course = Math.floor(-ly / courseH);
      const ryIn = ((-ly % courseH) + courseH) % courseH;
      const bw = Math.max(18, Math.round(30 * sc));
      const bx = (lx + course * 19 + 400) / bw;
      const bi = Math.floor(bx);
      const bxIn = (bx - bi) * bw;
      const bHash = hash(bi, course, seed + 51);
      const isJoint = ryIn < 1.35 / Math.max(0.5, c.d) || bxIn < 1.35 / Math.max(0.5, c.d);
      const isChipped = ryIn < 3.0 && bxIn < 3.0 && bHash > 0.45;
      let t = (u < 0.18 ? 0.26 : u < 0.64 ? 0.42 : 0.68) + (bHash - 0.5) * 0.24 + bv * 0.14;
      if (ly < -baseH + 9 * sc) t += 0.24; // deep overhang shadow under marble cornice
      if (ryIn > courseH - 2.6 && !isJoint) t -= 0.10; // sunlit top block bevel
      if (isJoint || isChipped) return P.umber[4]!;
      t += (vnoise(lx / 6, ly / 5, seed + 53) - 0.5) * 0.14;
      // Dark-grounded creeping cliff moss & vines wrapping bottom edge organically
      if (bv > 0.74 && vnoise(lx / 8, ly / 6, seed + 57) > 0.60 - (bv - 0.74) * 1.1) {
        return vnoise(lx / 4, ly / 4, seed + 58) > 0.58
          ? tone(P.moss, clamp(0.44 + bv * 0.34, 0, 1), x, y, 0.28)
          : tone(P.pine, clamp(0.32 + bv * 0.45, 0, 1), x, y, 0.28);
      }
      const COOL_WT = [P.stone[0]!, P.stone[1]!, P.stone[2]!, P.karst[3]!, P.karst[5]!, P.karst[6]!, P.karst[7]!];
      const ramp = bHash > 0.64 ? COOL_WT : P.stone;
      return tone(ramp, clamp(t, 0.22, 0.94), x, y, 0.26);
    });
    // Carved white hanbaiyu marble balustrade crowning the stone bastion!
    balcony(c, -half - Math.max(6, 10 * sc), half + Math.max(6, 10 * sc), -baseH - Math.max(12, 22 * sc), Math.max(11, 20 * sc), Math.max(20, half * 0.85), "marble");

    // 2. Lower Watch-Chamber: Imperial Crimson colonnade + carved dark rosewood lattice (Foxiang Ge style!)
    storey(c, -half, half, ySkirt, -baseH - Math.max(6, 10 * sc), w, seed + 19, {
      lit: () => 0.24,
    });

    // 3. Upper Lantern Watch-Chamber: Imperial Crimson posts + painted teal lintel + dark carved lattice
    storey(c, -halfMid, halfMid, yMain, ySkirt + 6 * sc, halfMid * 2, seed + 23, {
      lit: () => 0.3,
    });

    // 4. First sweeping glazed jade skirt roof + painted teal/gold dougong + gilded imperial belt balustrade!
    const brk1 = Math.max(8, 17 * sc);
    const skirtRh = Math.max(24, H * 0.066);
    brackets(c, -half - 4, half + 4, ySkirt - 2, brk1, Math.max(10, 16 * sc));
    roof(c, -half - ov1, half + ov1, ySkirt - 4 * sc, skirtRh, 0.35, seed + 2, true, {
      liftK: 0.45,
      eaveOver: 0.095,
      soffit: Math.max(6, 13 * sc),
    });
    const balH = Math.max(11, 22 * sc);
    balcony(c, -halfMid - 8 * sc, halfMid + 8 * sc, ySkirt - skirtRh * 0.72 - balH * 0.32, balH, Math.max(20, halfMid), "gold");

    // 5. Top Cupola Lantern Chamber (Imperial Crimson columns + dark carved wood lattice + warm candle depth)
    storey(c, -halfTop, halfTop, yCupola, yMain + 5 * sc, halfTop * 2, seed + 29, {
      lit: () => 0.38,
    });

    // 6. Wide sweeping glazed jade main pagoda roof + painted teal/gold dougong + hanging red silk corner lanterns
    const brk2 = Math.max(8, 17 * sc);
    const mainRh = Math.max(30, H * 0.078);
    brackets(c, -halfMid - 4, halfMid + 4, yMain - 2, brk2, Math.max(10, 16 * sc));
    roof(c, -halfMid - ov2, halfMid + ov2, yMain - 4 * sc, mainRh, 0.37, seed + 3, true, {
      liftK: 0.47,
      eaveOver: 0.1,
      soffit: Math.max(7, 15 * sc),
    });
    if (c.d >= 0.25) {
      const tipX = halfMid + ov2 - 2;
      const tipY = yMain - mainRh * 0.34;
      for (const side of [-1, 1]) lantern(c, side * tipX, tipY, Math.max(8, 15 * sc), Math.max(4.5, Math.min(8.5, half * 0.15)));
    }

    // 7. Steep crowning glazed jade pagoda roof + gleaming golden lotus-urn baoding crown reaching -p.h!
    const brk3 = Math.max(6, 13 * sc);
    const topRh = Math.max(22, H * 0.064);
    brackets(c, -halfTop - 3, halfTop + 3, yCupola - 2, brk3, Math.max(9, 14 * sc));
    const spireSpan = Math.max(24, H + (yCupola - 4 * sc - topRh));
    roof(c, -halfTop - ov3, halfTop + ov3, yCupola - 4 * sc, topRh, 0.56, seed + 4, true, {
      spire: spireSpan,
      liftK: 0.48,
      eaveOver: 0.095,
      soffit: Math.max(5, 11 * sc),
    });
  },
});

export interface StayP {
  /** The far end of the cable, px from the anchor (the tower's top). */
  dx: number;
  dy: number;
  /** Paint only the grounded roadbed stone mooring block & tie ring when live `op.staylive` owns the swaying rope/flags (Round 35 P15). */
  anchorOnly?: boolean;
}

/** A cable stay: a heavy rope with a slight sag, lit along its top, prayer pennants along it. */
export const stay = definePainter<StayP>("op.stay", {
  bounds(p) {
    return [Math.min(0, p.dx) - 10, Math.min(0, p.dy) - 10, Math.max(0, p.dx) + 10, Math.max(0, p.dy) + 30];
  },
  paint(c, p) {
    // Weathered stone mooring block & dark wrought-iron tie ring grounding the lower cable end cleanly into the roadbed
    if (c.d >= 0.5) {
      fill(c, p.dx - 5, p.dy - 4, p.dx + 5, p.dy + 4, (xx, yy, u, v) => {
        if (v < 0.35 && Math.abs(u - 0.5) < 0.25) return P.lacquer[3]!;
        if (u < 0.12 || u > 0.88 || v > 0.88) return P.karst[7]!;
        return tone(P.karst, v < 0.5 ? 0.42 : 0.68, xx, yy, 0.25);
      });
    }
    if (p.anchorOnly) return;
    const len = Math.hypot(p.dx, p.dy);
    const n = Math.max(4, Math.ceil(len * c.d * 1.2));
    const at = (t: number): [number, number] => [p.dx * t, p.dy * t + Math.sin(t * Math.PI) * len * 0.035];
    for (let i = 0; i <= n; i++) {
      const [x, y] = at(i / n);
      const X = Math.round(c.X(x)), Y = Math.round(c.Y(y));
      c.buf.set(X, Y, ((i & 3) < 2) ? P.earth[3]! : P.earth[4]!);
      c.buf.set(X, Y + 1, P.umber[3]!);
      if (c.d >= 0.5) c.buf.set(X, Y + 2, P.umber[4]!);
    }
    if (c.d >= 0.25) {
      const k = Math.floor(len / 46);
      for (let i = 1; i < k; i++) {
        const t = i / k;
        const [x, y] = at(t);
        const roll = hash1(i, c.seed);
        const isRed = roll < 0.26;
        const col = isRed ? P.red : roll < 0.66 ? P.paper : P.jade;
        fill(c, x - 5, y + 2, x + 5, y + 18, (xx, yy, u, v) => {
          if (v > 0.75 && Math.abs(u - 0.5) * 2 < (v - 0.75) * 4) return 0;
          if (u < 0.12 || u > 0.88 || v < 0.08) return P.umber[4]!;
          if (isRed) return tone(P.red, u < 0.4 ? 0.68 : 0.88, xx, yy, 0.25);
          return tone(col, u < 0.4 ? 0.24 : 0.56, xx, yy, 0.25);
        });
      }
    }
  },
});

export interface StayLiveP {
  /** Far anchor end of the festoon rope, px from the Watchtower bracket anchor (0, 0). */
  dx: number;
  dy: number;
  /** Phase offset in radians so upper & lower Watchtower festoon strings sway out of lockstep. */
  phase?: number;
  frame?: number;
}

/**
 * Live 8-frame swaying Ink Palace Watchtower festoon rope garlands (Round 35 P15): endpoints stay
 * locked 1:1 to the Watchtower dougong bracket (0, 0) and roadbed stone mooring block (dx, dy),
 * while the catenary rope gently breathes, swallowtail prayer slips flutter in the mountain breeze,
 * and alternating miniature crimson-and-ivory paper lanterns swing & glow warmly!
 */
export const stayLive = definePainter<StayLiveP>("op.staylive", {
  bounds(p) {
    return [Math.min(0, p.dx) - 18, Math.min(0, p.dy) - 14, Math.max(0, p.dx) + 18, Math.max(0, p.dy) + 38];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const off = p.phase ?? 0;
    const ph = (f / 8) * Math.PI * 2 + off;
    const len = Math.hypot(p.dx, p.dy);
    const n = Math.max(4, Math.ceil(len * c.d * 1.2));
    // Both endpoints (t=0 and t=1) stay 100% locked; gentle travelling breeze wave along the span
    const at = (t: number): [number, number] => {
      const env = Math.sin(t * Math.PI);
      const swayY = Math.sin(ph - t * 2.4) * 3.6 * env;
      const swayX = Math.cos(ph - t * 1.8) * 1.8 * env;
      return [p.dx * t + swayX, p.dy * t + env * len * 0.035 + swayY];
    };
    for (let i = 0; i <= n; i++) {
      const [x, y] = at(i / n);
      const X = Math.round(c.X(x)), Y = Math.round(c.Y(y));
      c.buf.set(X, Y, ((i & 3) < 2) ? P.earth[3]! : P.earth[4]!);
      c.buf.set(X, Y + 1, P.umber[3]!);
      if (c.d >= 0.5) c.buf.set(X, Y + 2, P.umber[4]!);
    }
    if (c.d >= 0.25) {
      const k = Math.floor(len / 46);
      for (let i = 1; i < k; i++) {
        const t = i / k;
        const [x, y] = at(t);
        const iph = ph + i * 1.22;
        const swing = Math.sin(iph) * 4.2;
        const isLantern = i % 3 === 2;
        if (isLantern) {
          // Miniature swaying crimson-and-ivory festival lantern with warm breathing candle core & tassel
          const lx0 = x + swing * 0.45;
          const lTop = y + 4, lBot = y + 16;
          const pulse = 0.5 + 0.5 * Math.sin(iph * 2 + i);
          const crimson = (i & 1) === 0;
          fill(c, x - 2, y + 1, lx0 + 2, lTop + 1, (xx, yy) => {
            const tt = clamp((c.ly(yy + 0.5) - (y + 1)) / 3.5, 0, 1);
            return Math.abs(c.lx(xx + 0.5) - (x + (lx0 - x) * tt)) < 0.85 ? P.umber[4]! : 0;
          });
          fill(c, lx0 - 5.5, lTop, lx0 + 5.5, lBot + 1, (xx, yy) => {
            const u = (c.lx(xx + 0.5) - lx0) / 4.8;
            const v = (c.ly(yy + 0.5) - lTop) / (lBot - lTop) * 2 - 1;
            if (Math.abs(v) > 0.78 && Math.abs(u) <= 0.62) return P.umber[5]!;
            const d2 = u * u + v * v;
            if (d2 > 1) return 0;
            if (d2 > 0.76) return P.umber[5]!;
            const core = Math.hypot((u + 0.1) * 1.1, v);
            if (core < 0.42 + pulse * 0.14) return tone(P.ember, clamp(core * 1.5 - pulse * 0.12, 0.05, 0.85), xx, yy, 0.22);
            return crimson
              ? tone(P.red, clamp(0.42 + u * 0.28 + Math.abs(v) * 0.22, 0.28, 0.90), xx, yy, 0.22)
              : tone(P.paper, clamp(0.28 + u * 0.30 + Math.abs(v) * 0.20, 0.18, 0.82), xx, yy, 0.22);
          });
          // Delicate trailing crimson tassel beneath lantern
          fill(c, lx0 - 4, lBot + 1, lx0 + 4, lBot + 8, (xx, yy) => {
            const vv = clamp((c.ly(yy + 0.5) - (lBot + 1)) / 6.5, 0, 1);
            const tx = lx0 + swing * 0.85 * vv;
            const dx = c.lx(xx + 0.5) - tx;
            if (vv < 0.24) return Math.abs(dx) < 1.2 ? P.gold[0]! : 0;
            return Math.abs(dx) < 0.95 ? P.red[3]! : 0;
          });
        } else {
          // Fluttering swallowtail prayer pennant (crimson, aged ivory, or temple jade)
          const roll = hash1(i, c.seed);
          const isRed = roll < 0.34;
          const col = isRed ? P.red : roll < 0.70 ? P.paper : P.jade;
          fill(c, x - 9, y + 2, x + 9, y + 19, (xx, yy) => {
            const ly = c.ly(yy + 0.5) - (y + 2);
            const v = ly / 16.5;
            if (v < 0 || v > 1) return 0;
            const swayAt = swing * v * v + Math.sin(v * 3.8 - iph) * 1.1 * v;
            const u = (c.lx(xx + 0.5) - (x + swayAt)) / 10 + 0.5;
            if (u < 0 || u > 1) return 0;
            if (v > 0.75 && Math.abs(u - 0.5) * 2 < (v - 0.75) * 4) return 0;
            if (u < 0.13 || u > 0.87 || v < 0.08) return P.umber[4]!;
            if (isRed) return tone(P.red, u < 0.42 ? 0.62 : 0.86, xx, yy, 0.22);
            return tone(col, u < 0.42 ? 0.22 : 0.56, xx, yy, 0.22);
          });
        }
      }
    }
  },
});

export interface BannersP {
  /** Span between the two hanging points, px; the anchor is the left one. */
  w: number;
  /** Optional vertical offset of the right hanging point relative to the left one, px. */
  dy?: number;
  /** Banner drop, px. */
  drop: number;
  n?: number;
  /** Sway frame (0..frames-1) for the sprite; omitted for the still plate. */
  frame?: number;
  /** Total frame count for smooth sinusoidal wind loop (default 4). */
  frames?: number;
}

/** The banners' names: the land's places, in its own script (public names only). */
const NAMES = ["墨宮", "山水", "月門", "天井", "白糸"];

/** Festival banners on a rope between watchtower & Ink Palace: aged silk & imperial crimson brocade with antique gold trims and crisp dark contours. */
export const banners = definePainter<BannersP>("op.banners", {
  bounds(p) {
    const dy = p.dy ?? 0;
    return [-10, Math.min(0, dy) - 8, p.w + 10, Math.max(0, dy) + p.drop + p.w * 0.12 + 44];
  },
  paint(c, p) {
    const n = p.n ?? 5;
    const f = p.frame ?? 0;
    const totalF = p.frames ?? 4;
    const dy = p.dy ?? 0;
    const sagAt = (lx: number): number => {
      const t = lx / Math.max(1, p.w);
      return dy * t + Math.sin(t * Math.PI) * p.w * 0.095;
    };
    for (let lx = 0; lx <= p.w; lx += 0.5 / c.d) {
      const X = Math.round(c.X(lx)), Y = Math.round(c.Y(sagAt(lx)));
      c.buf.set(X, Y, ((X & 3) < 2) ? P.earth[3]! : P.earth[4]!);
      c.buf.set(X, Y + 1, P.umber[4]!);
    }
    for (let i = 0; i < n; i++) {
      const bx = ((i + 0.5) / n) * p.w;
      const top = sagAt(bx);
      const bw = Math.min(38, (p.w / n) * 0.48);
      const drop = p.drop * (0.82 + 0.18 * hash(i, 1, c.seed));
      const red = i % 2 === 1;
      const ph = (f / totalF) * Math.PI * 2 + i * 1.3;
      const swing = Math.sin(ph) * 5.2;
      fill(c, bx - bw / 2 - 9, top + 1, bx + bw / 2 + 9, top + drop + 8, (x, y, _u, _v) => {
        const ly = c.ly(y + 0.5) - (top + 2);
        const bv = ly / Math.max(1, drop);
        if (bv < -0.02) return 0;
        const off = swing * clamp(bv, 0, 1) * clamp(bv, 0, 1) + Math.sin(bv * 4.5 - ph) * 2.2 * clamp(bv, 0, 1);
        const lx = c.lx(x + 0.5) - (bx + off);
        const u = lx / bw + 0.5;
        if (u < -0.02 || u > 1.02) return 0;
        // Small carved wood header dowel bar at top of banner
        if (bv < 0.025) return Math.abs(u - 0.5) < 0.54 ? (bv < 0.01 ? P.bronze[2]! : P.umber[4]!) : 0;
        // Silk tassels hanging from the two swallowtail tips
        if (bv > 1.0) {
          if (bv > 1.055) return 0;
          if (Math.abs(u - 0.10) < 0.05 || Math.abs(u - 0.90) < 0.05) return P.bronze[2]!;
          return 0;
        }
        if (u < 0 || u > 1) return 0;
        const hem = Math.abs(u - 0.5) * 2;
        const cutY = 1 - 0.105 * (1 - hem);
        if (bv > cutY) return 0;
        // Crisp 1-px dark pixel-art contour matching Ink Palace linework
        if (u < 0.06 || u > 0.94 || bv > cutY - 0.018) return P.umber[5]!;
        // Subtle woven brocade fold shading across cloth
        const fold = Math.sin(bv * 12 + i * 1.7 + u * 3.1) * 0.06;
        // Antique gold brocade header & footer bands
        if (Math.abs(bv - 0.07) < 0.032 || Math.abs(bv - 0.855) < 0.024) {
          return tone(P.bronze, clamp((u < 0.35 ? 0.22 : u < 0.72 ? 0.38 : 0.62) + fold, 0, 1), x, y, 0.26);
        }
        if (Math.abs(bv - 0.108) < 0.01 || Math.abs(bv - 0.824) < 0.01) {
          return red ? P.umber[4]! : P.bronze[3]!;
        }
        // Subtle inner brocade border stripe
        if (u < 0.12 || u > 0.88) {
          return red ? P.red[5]! : tone(P.paper, 0.62, x, y, 0.26);
        }
        if (red) {
          // Deep weathered imperial crimson matching palace-wing lacquer!
          return tone(P.red, clamp((u < 0.28 ? 0.64 : u < 0.72 ? 0.78 : 0.92) + fold, 0.58, 1), x, y, 0.26);
        }
        // Warm aged cream silk banner
        return tone(P.paper, clamp((u < 0.28 ? 0.18 : u < 0.72 ? 0.34 : 0.58) + fold, 0.12, 0.85), x, y, 0.26);
      });
      if (c.d >= 0.25) {
        const text = NAMES[i % NAMES.length]!;
        const gs = Math.min(21, bw * 0.6);
        let gy = top + 2 + drop * 0.18;
        for (const ch of text) {
          const v = (gy + gs / 2 - top - 2) / drop;
          const gx = bx - gs / 2 + swing * v * v;
          if (red) {
            glyph(c, ch, gx + 1, gy + 1, gs, P.umber[5]!, 0.11);
            glyph(c, ch, gx, gy, gs, P.gold[1]!, 0.11);
          } else {
            glyph(c, ch, gx, gy, gs, P.ink[1]!, 0.11);
          }
          gy += gs * 1.3;
        }
      }
    }
  },
});

export interface LanternFlickerP {
  /** Lantern half-width & half-height, px; anchor at lantern centre. */
  rx?: number;
  ry?: number;
  /** Optional hanging crimson silk tassel length below lantern, px. */
  tassel?: number;
  /** Render a full sculpted bronze-and-crimson exterior porch lantern suspended from the lintel above (Round 31 P11). */
  body?: boolean;
  frame?: number;
}

/**
 * Live 8-frame warm candlelight shimmer & gently swaying silk tassel layered right over
 * Ink Palace's entrance porch lantern & Watchtower's arched entrance lantern (Round 26 P6 + Round 31 P11).
 */
export const lanternFlicker = definePainter<LanternFlickerP>("op.lanternflicker", {
  bounds(p) {
    const rx = p.rx ?? 12, ry = p.ry ?? 14, tas = p.tassel ?? 10;
    return [-rx - 14, -ry - (p.body ? 24 : 12), rx + 14, ry + tas + 12];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const ph = (f / 8) * Math.PI * 2;
    const rx = p.rx ?? 12, ry = p.ry ?? 14, tas = p.tassel ?? 10;
    const pulse = 0.5 + 0.5 * Math.sin(ph) + 0.2 * Math.cos(ph * 2 + 0.7);
    const sway = Math.sin(ph) * 1.6;
    if (p.body) {
      // Sculpted imperial bronze-and-crimson exterior porch lantern hanging cleanly from the doorway lintel soffit
      fill(c, -2, -ry - 22, 2, -ry - 2, (x, y) => {
        const ly = c.ly(y + 0.5);
        const t = clamp((ly - (-ry - 22)) / 20, 0, 1);
        const rodX = sway * 0.45 * t;
        return Math.abs(c.lx(x + 0.5) - rodX) < 1.15 ? P.lacquer[3]! : 0;
      });
      fill(c, -rx - 2, -ry - 4, rx + 2, ry + 4, (x, y) => {
        const lx = c.lx(x + 0.5) - sway * 0.55, ly = c.ly(y + 0.5);
        const u = lx / Math.max(1, rx), v = ly / Math.max(1, ry);
        // Sculpted antique-bronze top & bottom lantern caps
        if (Math.abs(v) > 0.76 && Math.abs(v) <= 1.05 && Math.abs(u) <= 0.68) {
          if (Math.abs(u) > 0.58 || Math.abs(v) > 0.96) return P.umber[5]!;
          return tone(P.bronze, clamp(0.28 + u * 0.36, 0.12, 0.88), x, y, 0.18);
        }
        const d2 = u * u + v * v;
        if (d2 > 1) return 0;
        if (d2 > 0.82) return P.umber[5]!;
        // Curved crimson lacquer lantern ribs framing the glowing oiled-silk panes
        const rib = u / Math.max(0.25, Math.sqrt(Math.max(0.01, 1 - v * v)));
        if (Math.abs(Math.abs(rib) - 0.46) < 0.095) return P.red[4]!;
        const core = Math.hypot((u + 0.12) * 1.1, v * 1.05);
        if (core < 0.42 + pulse * 0.12) return tone(P.ember, clamp(core * 1.5 - pulse * 0.12, 0.02, 0.88), x, y, 0.22);
        return tone(P.red, clamp(0.36 + (u + 0.25) * 0.34 + Math.abs(v) * 0.22 - pulse * 0.08, 0.24, 0.92), x, y, 0.22);
      });
    } else {
      // Soft breathing warm candlelight strictly hugging the painted lantern glass (zero spiky dots over dark stone arch!) (Round 34 P14)
      fill(c, -rx - 3, -ry - 3, rx + 3, ry + 3, (x, y) => {
        const lx = c.lx(x + 0.5) - sway * 0.35, ly = c.ly(y + 0.5);
        const d = Math.hypot(lx / (rx + 2), ly / (ry + 2));
        if (d > 1) return 0;
        if (d < 0.36 + pulse * 0.14) return bayer4(x, y) < 0.55 + pulse * 0.30 ? P.ember[0]! : 0;
        if (d < 0.68 + pulse * 0.10) return bayer4(x, y) < 0.30 + pulse * 0.22 ? P.ember[1]! : 0;
        return bayer4(x, y) < 0.12 + pulse * 0.12 ? P.ember[2]! : 0;
      });
    }
    // Gently swaying crimson & gold tassel beneath lantern cap
    if (tas > 0) {
      fill(c, -6, ry - 1, 6, ry + tas + 1, (x, y) => {
        const ly = c.ly(y + 0.5) - (ry - 1);
        const vv = clamp(ly / tas, 0, 1);
        const tx = sway * 1.3 * vv;
        const dx = c.lx(x + 0.5) - tx;
        if (vv < 0.22) return Math.abs(dx) < 1.5 ? P.gold[1]! : 0;
        if (Math.abs(dx) > 1.2 + vv * 0.9) return 0;
        return dx < 0 ? P.red[3]! : P.red[5]!;
      });
    }
  },
});

export interface WatchtowerGlowP {
  frame?: number;
}

/**
 * Live 8-frame subtle warm interior hearthlight behind Ink Palace West Watchtower's carved
 * upper & middle rosewood lattice windows + breathing candle glint in its twin upper eave
 * lanterns (pixel-locked 1:1 to `palace-watchtower/00.webp` at anchor `ax=106, ay=738`, Round 32 P12).
 * Leaves every carved dark rosewood muntin bar transparent (0) so the hand-pixelled lattice stays razor sharp!
 */
export const watchtowerGlow = definePainter<WatchtowerGlowP>("op.watchtowerglow", {
  bounds() {
    return [-98, -582, 98, -326];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const ph = (f / 8) * Math.PI * 2;
    const pulseU = 0.5 + 0.5 * Math.sin(ph) + 0.16 * Math.cos(ph * 2 + 0.5);
    const pulseM = 0.5 + 0.5 * Math.sin(ph + 1.25) + 0.16 * Math.cos(ph * 2 - 0.8);

    // 1. Upper story twin carved lattice doors (rectangular warm backlit rice-paper panes, preserving 4px rosewood muntins!)
    for (const [x0, x1, side] of [[-24, -5, 0], [3, 22, 1]] as const) {
      const cx = (x0 + x1) * 0.5;
      const hw = (x1 - x0) * 0.5;
      fill(c, x0, -540, x1 + 1, -518, (x, y) => {
        const lx = Math.floor(c.lx(x + 0.5)), ly = Math.floor(c.ly(y + 0.5));
        // Preserve carved dark-rosewood fretwork muntins (4px cell rhythm matching palace-watchtower/00.webp)
        const mx = (((lx - x0) % 4) + 4) % 4;
        const my = (((ly + 540) % 4) + 4) % 4;
        if (mx === 0 || my === 0) return 0;
        const v = clamp((ly - (-540)) / 22, 0, 1); // 0 top under eave -> 1 bottom warm hearth
        const edge = 1 - Math.abs(lx - cx) / Math.max(1, hw) * 0.35;
        // Soft jade eave shadow across top rows + rectangular warm backlit rice paper glowing brighter toward hearth
        const warm = clamp((0.28 + v * 0.52) * edge + (pulseU - 0.5) * 0.24 + (side === 0 ? 0.03 : 0), 0, 1);
        if (v < 0.16 && bayer4(x, y) > warm * 1.4) return 0;
        if (warm > 0.78) return P.ember[1]!;
        if (warm > 0.56) return P.ember[2]!;
        if (warm > 0.36) return P.ember[3]!;
        return P.ember[4]!;
      });
    }

    // 2. Middle story tall carved rosewood lattice window (two rectangular backlit rice-paper fretwork panels!)
    for (const [y0, y1, panelIdx] of [[-384, -360, 0], [-355, -330, 1]] as const) {
      const span = y1 - y0;
      fill(c, -14, y0, 14, y1, (x, y) => {
        const lx = Math.floor(c.lx(x + 0.5)), ly = Math.floor(c.ly(y + 0.5));
        // Match exact 4px carved vertical & horizontal lattice ribs measured in palace-watchtower/00.webp
        const mx = (((lx + 15) % 4) + 4) % 4;
        const my = (((ly - y0) % 4) + 4) % 4;
        if (mx === 0 || my === 0) return 0;
        const v = clamp((ly - y0) / span, 0, 1);
        const edge = 1 - Math.abs(lx + 0.5) / 14.5 * 0.32;
        const base = panelIdx === 0 ? (0.26 + v * 0.48) : (0.44 + (1 - Math.abs(v - 0.42)) * 0.34);
        const warm = clamp(base * edge + (pulseM - 0.5) * 0.26, 0, 1);
        if (panelIdx === 0 && v < 0.18 && bayer4(x, y) > warm * 1.5) return 0;
        if (warm > 0.80) return P.ember[1]!;
        if (warm > 0.58) return P.ember[2]!;
        if (warm > 0.38) return P.ember[3]!;
        return P.ember[4]!;
      });
    }

    // 3. Subtle breathing warm ember glint & delicate tassel breath on Watchtower's twin upper eave lanterns
    for (const [li, ex] of ([-87, 87] as const).entries()) {
      const lp = 0.5 + 0.5 * Math.sin(ph + li * 1.65);
      const sway = Math.sin(ph + li * 1.4) * 1.3;
      fill(c, ex - 6, -576, ex + 7, -564, (x, y) => {
        const lx = c.lx(x + 0.5) - ex, ly = c.ly(y + 0.5) - (-570);
        const d = Math.hypot(lx / 5.4, ly / 5.0);
        if (d > 1) return 0;
        if (d < 0.36 + lp * 0.14) return bayer4(x, y) < 0.42 + lp * 0.36 ? P.ember[0]! : 0;
        if (d < 0.72 + lp * 0.10) return bayer4(x, y) < 0.18 + lp * 0.22 ? P.ember[1]! : 0;
        return 0;
      });
      fill(c, ex - 3, -561, ex + 4, -554, (x, y) => {
        const ly = c.ly(y + 0.5) - (-561);
        const vv = clamp(ly / 7, 0, 1);
        const dx = c.lx(x + 0.5) - (ex + sway * vv);
        return Math.abs(dx) < 0.85 ? (vv < 0.3 ? P.gold[1]! : P.red[3]!) : 0;
      });
    }
  },
});

export interface KeepGlowP {
  frame?: number;
}

/**
 * Live 8-frame subtle warm interior temple-candlelight behind Ink Palace Foxiang Ge's carved
 * 2F grand gallery & 3F upper belfry oxblood lattice windows (pixel-locked 1:1 to
 * `public/tesu/art/palace-keep/00.webp` at anchor `ax=570, ay=1254`, Round 33 P13).
 * Preserves every carved dark-oxblood lattice muntin bar & crimson column while breathing gently!
 */
export const keepGlow = definePainter<KeepGlowP>("op.keepglow", {
  bounds() {
    return [-136, -876, 136, -606];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const ph = (f / 8) * Math.PI * 2;

    // 1. 2F Grand Imperial Story: 6 tall carved oxblood lattice bays above the crimson-and-jade balustrade
    //    (inner-left [-128..-109], 4 grand central leaves [-61..-42], [-28..-9], [5..24], [38..57], inner-right [107..126])
    const bays2F: [number, number, number][] = [
      [-128, -109, 0.4],
      [-61, -42, 0.0],
      [-28, -9, 0.85],
      [5, 24, 1.55],
      [38, 57, 2.3],
      [107, 126, 2.95],
    ];
    for (const [x0, x1, off] of bays2F) {
      const pulse = 0.5 + 0.5 * Math.sin(ph + off) + 0.14 * Math.cos(ph * 2 - off * 0.7);
      const cx = (x0 + x1) * 0.5;
      const hw = (x1 - x0) * 0.5;
      const isCenter = Math.abs(cx) < 70;
      fill(c, x0, -672, x1 + 1, -610, (x, y) => {
        const lx = Math.floor(c.lx(x + 0.5)), ly = Math.floor(c.ly(y + 0.5));
        // Preserve crisp carved dark-oxblood lattice fretwork muntin bars (5px cell rhythm matching palace-keep/00.webp)
        const mx = (((lx - x0) % 5) + 5) % 5;
        const my = (((ly + 672) % 5) + 5) % 5;
        if (mx === 0 || my === 0) return 0;
        const v = clamp((ly - (-672)) / 62, 0, 1); // 0 top under jade eave -> 1 lower hearth warmth
        const edge = 1 - Math.abs(lx - cx) / Math.max(1, hw) * 0.30;
        const centerBoost = isCenter ? 0.06 : -0.02;
        const warm = clamp((0.20 + v * 0.54 + centerBoost) * edge + (pulse - 0.5) * 0.24, 0, 1);
        // Deep teal-eave shadow softens the top rows smoothly into darkness
        if (v < 0.22 && bayer4(x, y) > warm * 1.45) return 0;
        if (warm > 0.78) return P.ember[1]!;
        if (warm > 0.56) return P.ember[2]!;
        if (warm > 0.36) return P.ember[3]!;
        return P.ember[4]!;
      });
    }

    // 2. 3F Upper Octagonal Belfry Story: 5 carved lattice windows (6px cell rhythm matching 3F_CENTER!)
    const bays3F: [number, number, number][] = [
      [-118, -102, 1.9],
      [-59, -27, 1.1],
      [-17, 15, 0.35],
      [25, 57, 2.5],
      [100, 116, 3.1],
    ];
    for (const [x0, x1, off] of bays3F) {
      const pulse = 0.5 + 0.5 * Math.sin(ph + off) + 0.14 * Math.cos(ph * 2 + off * 0.6);
      const cx = (x0 + x1) * 0.5;
      const hw = (x1 - x0) * 0.5;
      fill(c, x0, -873, x1 + 1, -842, (x, y) => {
        const lx = Math.floor(c.lx(x + 0.5)), ly = Math.floor(c.ly(y + 0.5));
        // Exact 6px carved muntin spacing measured from palace-keep/00.webp 3F_CENTER!
        const mx = (((lx - x0) % 6) + 6) % 6;
        const my = (((ly + 873) % 6) + 6) % 6;
        if (mx === 0 || mx === 5 || my === 0 || my === 5) return 0;
        const v = clamp((ly - (-873)) / 31, 0, 1);
        const edge = 1 - Math.abs(lx - cx) / Math.max(1, hw) * 0.28;
        const warm = clamp((0.26 + v * 0.48) * edge + (pulse - 0.5) * 0.24, 0, 1);
        if (v < 0.20 && bayer4(x, y) > warm * 1.45) return 0;
        if (warm > 0.78) return P.ember[1]!;
        if (warm > 0.56) return P.ember[2]!;
        if (warm > 0.36) return P.ember[3]!;
        return P.ember[4]!;
      });
    }
  },
});

/**
 * Live 8-frame subtle warm interior temple-candlelight behind Foxiang Ge's ground-floor 1F carved
 * sanctuary doors and flanking 1F lattice bays (pixel-locked 1:1 to `public/tesu/art/palace-keep/00.webp`
 * at anchor `ax=570, ay=1254`, compact `560x124` sprite keeping 1F/2F empty gap out of VRAM, Round 48 P28).
 * Preserves every 5px carved oxblood lattice rib, horizontal transom, crimson column & marble balustrade!
 */
export const keepGlow1F = definePainter<KeepGlowP>("op.keepglow1f", {
  bounds() {
    return [-280, -282, 280, -158];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const ph = (f / 8) * Math.PI * 2;

    // 12 carved 1F lattice leaves: 4 outer bays, 4 inner bays, and 4 grand central sanctuary doors
    const bays1F: readonly [number, number, number, number, number, boolean][] = [
      // [x0, x1, y0, y1, phaseOff, isCenterDoor]
      [-276, -257, -270, -168, 0.45, false],
      [-247, -228, -270, -168, 1.25, false],
      [-192, -172, -274, -164, 2.05, false],
      [-162, -142, -274, -164, 0.85, false],
      [ -93,  -54, -278, -162, 0.00, true],
      [ -45,   -6, -278, -162, 0.90, true],
      [   4,   43, -278, -162, 1.75, true],
      [  52,   91, -278, -162, 2.60, true],
      [ 140,  160, -274, -164, 1.45, false],
      [ 170,  190, -274, -164, 2.30, false],
      [ 226,  245, -270, -168, 3.05, false],
      [ 255,  274, -270, -168, 0.65, false],
    ];
    for (const [x0, x1, y0, y1, off, isCenter] of bays1F) {
      const pulse = 0.5 + 0.5 * Math.sin(ph + off) + 0.14 * Math.cos(ph * 2 - off * 0.7);
      const cx = (x0 + x1) * 0.5;
      const hw = (x1 - x0) * 0.5;
      const span = y1 - y0;
      fill(c, x0, y0, x1 + 1, y1 + 1, (x, y) => {
        const lx = Math.floor(c.lx(x + 0.5)), ly = Math.floor(c.ly(y + 0.5));
        // Preserve outer door stile borders & horizontal mid-rail transoms in palace-keep/00.webp
        if (lx <= x0 + 1 || lx >= x1 - 1 || ly <= y0 + 1 || ly >= y1 - 1) return 0;
        if (ly >= -220 && ly <= -215) return 0;
        // Preserve crisp 5px carved oxblood lattice fretwork ribs matching 2F/3F & East/West Halls
        const mx = (((lx - x0) % 5) + 5) % 5;
        const my = (((ly - y0) % 5) + 5) % 5;
        if (mx === 0 || my === 0) return 0;
        const v = clamp((ly - y0) / span, 0, 1);
        const edge = 1 - (Math.abs(lx - cx) / Math.max(1, hw)) * 0.34;
        const centerBoost = isCenter ? 0.08 : -0.05;
        const warm = clamp((0.18 + v * 0.44 + centerBoost) * edge + (pulse - 0.5) * 0.22, 0, 1);
        if (v < 0.22 && bayer4(x, y) > warm * 1.45) return 0;
        if (warm > 0.76) return P.ember[1]!;
        if (warm > 0.54) return P.ember[2]!;
        if (warm > 0.34) return P.ember[3]!;
        return P.ember[4]!;
      });
    }
  },
});

export interface WingGlowP {
  /** Skip 1F central 4-leaf door bay on `palace-wing-w` so the open swinging `op.doors` entrance stays 100% untouched (Round 46 P26). */
  noCenterDoor?: boolean;
  /** Optional animation phase offset (0..1) so west & east wings breathe out of sync. */
  phase?: number;
  frame?: number;
}

/**
 * Live 8-frame subtle warm interior temple-candlelight & swaying Covered Cloister palace lanterns
 * for Ink Palace's symmetric West & East Wings (pixel-locked 1:1 to `palace-wing/00.webp` and
 * `palace-wing-west/00.webp` at anchor `ax=559, ay=605`, Round 45 P25 + Round 46 P26).
 * - Preserves every carved dark-oxblood lattice muntin, transom bar & crimson column!
 * - `noCenterDoor: true` leaves `palace-wing-w`'s 1F central swinging `op.doors` entrance 100% clear!
 * - Suspends 2 delicate swaying crimson-and-gold imperial cloister lanterns cleanly beneath the open
 *   connecting cloister beam architraves (`x = 92, 255, y = -182`, 56+ px above Zhusha's head!).
 */
export const wingGlow = definePainter<WingGlowP>("op.wingglow", {
  bounds() {
    return [-464, -384, 276, -94];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const ph = ((f / 8) + (p.phase ?? 0)) * Math.PI * 2;
    const skipCenter = p.noCenterDoor ?? false;

    // 1. 1F Ground-Story Carved Latticework (2 west side panels, optional 4 grand central door leaves, 2 east side panels)
    const bays1F: readonly [number, number, number, number, number, boolean][] = [
      // [x0, x1, y0, y1, phaseOff, isCenterDoor]
      [-454, -419, -176, -105, 0.35, false],
      [-409, -374, -176, -105, 1.10, false],
      [-324, -292, -180, -100, 0.00, true],
      [-283, -251, -180, -100, 0.85, true],
      [-241, -209, -180, -100, 1.65, true],
      [-200, -168, -180, -100, 2.45, true],
      [-126,  -91, -176, -105, 1.95, false],
      [ -81,  -46, -176, -105, 2.85, false],
    ];
    for (const [x0, x1, y0, y1, off, isCenter] of bays1F) {
      if (skipCenter && isCenter) continue;
      const pulse = 0.5 + 0.5 * Math.sin(ph + off) + 0.14 * Math.cos(ph * 2 - off * 0.7);
      const cx = (x0 + x1) * 0.5;
      const hw = (x1 - x0) * 0.5;
      const span = y1 - y0;
      fill(c, x0, y0, x1 + 1, y1 + 1, (x, y) => {
        const lx = Math.floor(c.lx(x + 0.5)), ly = Math.floor(c.ly(y + 0.5));
        // Preserve outer door stile borders & horizontal mid-rail transoms in palace-wing/00.webp
        if (lx <= x0 + 1 || lx >= x1 - 1 || ly <= y0 + 1 || ly >= y1 - 1) return 0;
        if ((ly >= -155 && ly <= -151) || (ly >= -127 && ly <= -123)) return 0;
        // Preserve crisp 5px carved oxblood lattice fretwork ribs
        const mx = (((lx - x0) % 5) + 5) % 5;
        const my = (((ly - y0) % 5) + 5) % 5;
        if (mx === 0 || my === 0) return 0;
        const v = clamp((ly - y0) / span, 0, 1);
        const edge = 1 - (Math.abs(lx - cx) / Math.max(1, hw)) * 0.34;
        const centerBoost = isCenter ? 0.06 : -0.04;
        const warm = clamp((0.16 + v * 0.44 + centerBoost) * edge + (pulse - 0.5) * 0.22, 0, 1);
        if (v < 0.24 && bayer4(x, y) > warm * 1.45) return 0;
        if (warm > 0.76) return P.ember[1]!;
        if (warm > 0.54) return P.ember[2]!;
        if (warm > 0.34) return P.ember[3]!;
        return P.ember[4]!;
      });
    }

    // 2. 2F Upper Balcony Carved Lattice Transoms (flanking windows + 4 central gallery leaves above balustrade)
    const bays2F: readonly [number, number, number, number, number, boolean][] = [
      [-415, -374, -374, -329, 1.40, false],
      [-324, -292, -377, -327, 0.55, true],
      [-283, -251, -377, -327, 1.35, true],
      [-241, -209, -377, -327, 2.15, true],
      [-200, -168, -377, -327, 2.95, true],
      [-125,  -84, -374, -329, 0.20, false],
    ];
    for (const [x0, x1, y0, y1, off, isCenter] of bays2F) {
      const pulse = 0.5 + 0.5 * Math.sin(ph + off) + 0.14 * Math.cos(ph * 2 + off * 0.6);
      const cx = (x0 + x1) * 0.5;
      const hw = (x1 - x0) * 0.5;
      const span = y1 - y0;
      fill(c, x0, y0, x1 + 1, y1 + 1, (x, y) => {
        const lx = Math.floor(c.lx(x + 0.5)), ly = Math.floor(c.ly(y + 0.5));
        if (lx <= x0 + 1 || lx >= x1 - 1 || ly <= y0 + 1 || ly >= y1 - 1) return 0;
        if (ly >= -355 && ly <= -351) return 0;
        const mx = (((lx - x0) % 5) + 5) % 5;
        const my = (((ly - y0) % 5) + 5) % 5;
        if (mx === 0 || my === 0) return 0;
        const v = clamp((ly - y0) / span, 0, 1);
        const edge = 1 - (Math.abs(lx - cx) / Math.max(1, hw)) * 0.32;
        const centerBoost = isCenter ? 0.05 : -0.04;
        const warm = clamp((0.18 + v * 0.42 + centerBoost) * edge + (pulse - 0.5) * 0.22, 0, 1);
        if (v < 0.24 && bayer4(x, y) > warm * 1.45) return 0;
        if (warm > 0.76) return P.ember[1]!;
        if (warm > 0.54) return P.ember[2]!;
        if (warm > 0.34) return P.ember[3]!;
        return P.ember[4]!;
      });
    }

    // 3. Delicate swaying crimson-and-gold imperial palace lanterns tucked cleanly beneath the open Covered
    //    Cloister beam architraves (`x = 92, 255, y = -182`; tassel tip at `-146`, 56+ px above Zhusha's head
    //    while preserving the wide open sunlit cumulus view through the cloister bays! Round 46 P26)
    const cloisterBays: readonly [number, number][] = [
      [92, 0.18],
      [255, 0.64],
    ];
    for (const [ax, cOff] of cloisterBays) {
      const lph = ph + cOff * Math.PI * 2;
      const swing = Math.sin(lph) * 2.1 + Math.sin(lph * 2 + 0.6) * 0.35;
      const flick = clamp(0.5 + 0.5 * Math.sin(lph + 0.5) + 0.15 * Math.cos(lph * 2), 0, 1);
      const ay = -171;
      const cordLen = 6;
      const cx = ax + swing;
      const topY = ay + cordLen;

      // Forged bronze ceiling hook plate & swinging suspension cord (`y = -182..-175`)
      fill(c, ax - 4, ay - 1, ax + 5, topY + 2, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        if (ly < ay + 1.8) return Math.abs(lx - ax) < 3.0 ? (Math.abs(lx - ax) < 1.2 ? P.gold[1]! : P.umber[5]!) : 0;
        const frac = clamp((ly - (ay + 1.8)) / (cordLen - 1.5), 0, 1);
        return Math.abs(lx - (ax + swing * frac * 0.85)) <= 0.85 ? P.umber[5]! : 0;
      });

      // Sculpted hexagonal imperial palace lantern: gilded lotus cap + warm crimson-amber ribbed body + brass foot (`topY..topY+21`)
      fill(c, cx - 9, topY - 1, cx + 9, topY + 22, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const dx = lx - cx, dy = ly - topY;
        // Flared dark-lacquer & antique-gold hexagonal roof cap (0..4.2)
        if (dy >= 0 && dy < 4.2) {
          const hw = 2.2 + (dy / 4.2) * 5.6;
          if (Math.abs(dx) > hw) return 0;
          if (Math.abs(dx) > hw - 1.1 || dy > 3.2) return P.umber[5]!;
          return dx < 0.4 ? P.gold[1]! : P.bronze[2]!;
        }
        // Tapered ribbed crimson-and-gold glowing lantern body (4.2..17.2)
        if (dy >= 4.2 && dy <= 17.2) {
          const bt = (dy - 4.2) / 13.0;
          const hw = 6.2 - Math.abs(bt - 0.46) * 1.6;
          if (Math.abs(dx) > hw) return 0;
          if (Math.abs(dx) > hw - 1.15) return P.umber[5]!;
          // Carved bronze corner struts
          if (Math.abs(Math.abs(dx) - hw * 0.46) < 0.72) return P.bronze[3]!;
          const core = Math.hypot(dx / Math.max(1, hw * 0.85), (bt - 0.50) * 1.65);
          const lit = clamp(0.10 + core * 0.58 - flick * 0.16, 0.04, 0.88);
          if (core < 0.34 && flick > 0.46) return P.paper[0]!;
          if (core < 0.62) return tone(P.ember, clamp(lit * 0.78, 0.06, 0.62), x, y, 0.18);
          return tone(P.red, clamp(lit + 0.08, 0.18, 0.90), x, y, 0.20);
        }
        // Stepped antique-brass foot & pendant ring (17.2..20.5)
        if (dy > 17.2 && dy <= 20.5) {
          const hw = 5.2 * (1 - ((dy - 17.2) / 3.3) * 0.52);
          if (Math.abs(dx) > hw) return 0;
          if (Math.abs(dx) > hw - 1.05 || dy > 19.5) return P.umber[5]!;
          return dx < 0.3 ? P.gold[1]! : P.bronze[2]!;
        }
        return 0;
      });

      // Gold collar bead & gently fluttering crimson silk tassel (`topY+20.5..topY+30`, ends at `-146`)
      const tasY0 = topY + 20.5;
      fill(c, cx - 5, tasY0, cx + 5, tasY0 + 10.5, (x, y) => {
        const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
        const dy = ly - tasY0;
        if (dy < 0 || dy > 9.5) return 0;
        const vt = dy / 9.5;
        const tx = cx + swing * 0.20 + vt * (swing * 0.75 + Math.sin(lph - dy * 0.32) * 1.35);
        const dx = lx - tx;
        if (dy < 1.5) return Math.abs(dx) < 1.4 ? P.gold[0]! : 0;
        if (Math.abs(dx) > (dy < 6.8 ? 1.3 : 0.75)) return 0;
        return dx < 0 ? P.red[1]! : P.red[3]!;
      });
    }
  },
});

export interface EaveBellP {
  /** Optional animation phase offset (0..1) and wind drift direction (-1 west, +1 east). */
  phase?: number;
  dir?: -1 | 1;
  frame?: number;
}

/**
 * Live 8-frame sculpted antique-bronze imperial corner eave wind-bell (*fūrin*) with a fluttering
 * gold-bordered vermilion silk *tanzaku* calligraphy slip (Round 47 P27).
 * Bolted 0px flush onto Foxiang Ge's 6 upturned 1F/2F/3F jade eave tips (`36x50` compact sprite!).
 */
export const eaveBell = definePainter<EaveBellP>("op.eavebell", {
  bounds() {
    return [-16, -2, 16, 46];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const ph = ((f / 8) + (p.phase ?? 0)) * Math.PI * 2;
    const dir = p.dir ?? 1;
    const swing = Math.sin(ph) * 1.9 + Math.sin(ph * 2 + 0.7) * 0.35;
    const glint = 0.5 + 0.5 * Math.cos(ph - 0.5);

    // 1. Forged bronze corner hook ring bolted 0px flush into eave soffit & braided silk cord (`y = -1..8`)
    fill(c, -4, -1, 5, 9, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      if (ly < 1.8) return Math.abs(lx) < 2.6 ? (Math.abs(lx) < 1.1 ? P.gold[1]! : P.umber[5]!) : 0;
      const frac = clamp((ly - 1.8) / 6.2, 0, 1);
      const cx = swing * frac * 0.75;
      return Math.abs(lx - cx) <= 0.85 ? (Math.floor(ly / 2) % 2 === 0 ? P.gold[2]! : P.umber[5]!) : 0;
    });

    // 2. Sculpted flared antique-bronze imperial wind-bell (*fūrin*) body & clapper bead (`y = 7.5..21.5`)
    const bx = swing * 0.85;
    fill(c, bx - 8, 7.5, bx + 8, 22.5, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const dx = lx - bx;
      // Gilded lotus suspension loop crown (7.5..10.2)
      if (ly >= 7.5 && ly < 10.2) {
        const hw = 1.6 + ((ly - 7.5) / 2.7) * 1.5;
        if (Math.abs(dx) > hw) return 0;
        if (Math.abs(dx) > hw - 0.9) return P.umber[5]!;
        return dx < 0.3 ? P.gold[0]! : P.bronze[2]!;
      }
      // Curved flaring bronze bell skirt (10.2..19.4)
      if (ly >= 10.2 && ly <= 19.4) {
        const bt = (ly - 10.2) / 9.2;
        const hw = 2.6 + Math.pow(bt, 1.35) * 4.0;
        if (Math.abs(dx) > hw) return 0;
        // Crisp dark outline & flared lower bronze lip
        if (Math.abs(dx) > hw - 1.05 || ly > 18.4) return P.umber[5]!;
        // Subtle sunlit metallic bronze highlight shifting with bell swing
        const sunPos = -hw * 0.32 + swing * 0.28;
        if (Math.abs(dx - sunPos) < 1.35 && bt > 0.14 && bt < 0.82) {
          return glint > 0.52 ? P.paper[0]! : P.gold[0]!;
        }
        // Decorative cast antique-bronze waist band
        if (Math.abs(bt - 0.62) < 0.10) return dx < 0.4 ? P.gold[1]! : P.bronze[3]!;
        const shade = clamp(0.24 + (dx / Math.max(1, hw)) * 0.34 + bt * 0.16, 0.08, 0.88);
        return tone(P.bronze, shade, x, y, 0.18);
      }
      // Bronze clapper bead & lower silk cord emerging from recessed bell mouth (19.4..22.0)
      if (ly > 19.4 && ly <= 22.0) {
        const cx = bx + swing * 0.25;
        const d = Math.hypot((lx - cx) / 1.9, (ly - 20.6) / 1.4);
        if (d > 1) return 0;
        return d < 0.55 ? P.gold[0]! : P.umber[5]!;
      }
      return 0;
    });

    // 3. Fluttering gold-bordered vermilion silk *tanzaku* wind-bell calligraphy tag (`y = 22..41`)
    const tagY0 = 22.0;
    const tagLen = 18.5;
    fill(c, bx - 10, tagY0, bx + 11, tagY0 + tagLen + 3, (x, y) => {
      const lx = c.lx(x + 0.5), ly = c.ly(y + 0.5);
      const dy = ly - tagY0;
      if (dy < 0 || dy > tagLen) return 0;
      const vt = dy / tagLen;
      // Lively alpine wind flutter & slight curling twist along the silk slip
      const wave = swing * (0.28 + vt * 0.85) + dir * (vt * vt * 3.8) + Math.sin(ph - vt * 4.4) * (2.6 * vt);
      const tx = bx + wave;
      const dx = lx - tx;
      // Slender crimson tie thread connecting clapper to tag top
      if (vt < 0.14) return Math.abs(dx) <= 0.75 ? P.red[3]! : 0;
      const twist = 0.72 + 0.28 * Math.abs(Math.cos(ph * 0.5 - vt * 2.2));
      const hw = 2.6 * twist;
      // Swallowtail V-notch at bottom hem of the silk slip
      if (vt > 0.88 && Math.abs(dx) < (vt - 0.88) * 14 * twist) return 0;
      if (Math.abs(dx) > hw) return 0;
      if (Math.abs(dx) > hw - 0.75 || vt < 0.19) return P.gold[1]!; // delicate gilded brocade edge
      // Tiny abstract gilded ink strokes down the center of the vermilion slip
      if (vt > 0.30 && vt < 0.78 && Math.abs(dx) < 0.75 && Math.floor(vt * 14) % 2 === 0) return P.gold[0]!;
      const lit = clamp(0.24 + (dx / Math.max(1, hw)) * 0.24 + Math.sin(ph - vt * 4.4) * 0.14, 0.10, 0.86);
      return tone(P.red, clamp(lit + 0.10, 0.16, 0.90), x, y, 0.18);
    });
  },
});
