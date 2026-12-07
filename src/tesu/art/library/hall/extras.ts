// The hall's ambient people (hall loop round 3, W1-5: "zero people apart from the cast boxes; a guildhall with an
// empty gallery reads as a museum after hours"). Not cast: nobody here talks or moves on its own, nothing is usable,
// and they stand off the services' F zones. Patrons at the Long Gallery's rail looking at the art, a clerk on the
// stair's landing with an armful of scrolls, someone reading the Notice Wall, a paper-crane artisan seated by her
// desk lamp under the stair, a queue at Hanko's counter, a child at the TESU map, a porter with an archive crate.
//
// Round 11 1:1 painterly craft parity with Seo, Hanko & Bao: smooth sculptural hanfu drapery folds, layered cream
// cross-collars & inner sleeve cuffs, under-robe hem peeks, expressive side-profile faces with sculpted nose/brow/
// eye/chin & swept hair/caps/hairpins, warm coherent lantern & desk-lamp lighting (zero flat blobs or neon strips).
//
// Coordinates: local px of the plane, the anchor between the feet on the floor; `s` is the plane's px per H.

import { definePainter } from "../../painter.ts";
import { P } from "../../palette.ts";
import { HALL_LIGHT } from "./lights.ts";
import { M, LitField, clamp, face, hash, mt, rect, tn, type At, type Ramp } from "./kit.ts";

export interface ExtraP {
  /** What they are doing: looking at something, carrying scrolls, reading a board above them, leaning on a rail,
   *  holding a wrapped bundle while they wait, carrying a crate in both arms, pointing up at something, or seated
   *  at the Crane Desk folding a paper crane under the scholar's table lamp ("doze" slot). */
  pose: "look" | "scrolls" | "read" | "lean" | "bundle" | "crate" | "point" | "doze";
  /** Their size against an adult's (a child about 0.68). */
  k?: number;
  /** The robe's dye by index into ROBES (else from the seed), and how much of the light they take (1 all of it;
   *  less for one who stands in a strong light and must stay a figure against it, not a lamp). */
  robe?: number;
  dim?: number;
  /** 1 faces right, -1 left. */
  facing: 1 | -1;
  /** The plane's px per H (96 on the play plane). */
  s: number;
  seed: number;
  at?: At;
}

type Pt = readonly [number, number];

/** Point in polygon (even-odd), in figure units. */
function inPoly(pts: readonly Pt[], u: number, v: number): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ui, vi] = pts[i]!, [uj, vj] = pts[j]!;
    if ((vi > v) !== (vj > v) && u < ((uj - ui) * (v - vi)) / (vj - vi) + ui) inside = !inside;
  }
  return inside;
}

/** Distance from (u, v) to the segment a-b (figure units). */
function segD(u: number, v: number, a: Pt, b: Pt): number {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = clamp(((u - a[0]) * dx + (v - a[1]) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(u - a[0] - dx * t, v - a[1] - dy * t);
}

// Gracefully tailored standing hanfu robe silhouette: softly flared hem, tucked waist, rounded shoulders
const ROBE: Pt[] = [
  [-0.148, 0.032], [0.162, 0.032], [0.136, 0.16], [0.112, 0.31], [0.098, 0.44],
  [0.116, 0.56], [0.112, 0.642], [0.072, 0.692], [-0.072, 0.692],
  [-0.106, 0.645], [-0.112, 0.51], [-0.098, 0.44], [-0.108, 0.30], [-0.128, 0.15],
];

// Paper-Crane Artisan seated gently forward over the Crane Desk (v <= 0.86 clears the lower stair stringer by 13+ px!)
const ARTISAN_TORSO: Pt[] = [
  [-0.092, 0.355], [0.095, 0.355], [0.128, 0.445], [0.154, 0.565],
  [0.140, 0.662], [0.088, 0.695], [0.022, 0.688], [-0.042, 0.632],
  [-0.084, 0.525], [-0.098, 0.425],
];
const ARTISAN_SKIRT: Pt[] = [
  [-0.094, 0.375], [0.118, 0.398], [0.228, 0.382], [0.258, 0.335],
  [0.252, 0.175], [0.242, 0.042], [0.128, 0.042], [0.112, 0.258],
  [0.068, 0.302], [-0.068, 0.312],
];
// Origami paper crane held between the artisan's hands just above the Crane Desk surface
const HELD_CRANE: Pt[] = [
  [0.296, 0.684], [0.334, 0.654], [0.346, 0.734], [0.368, 0.672],
  [0.394, 0.724], [0.394, 0.664], [0.434, 0.704], [0.446, 0.690],
  [0.412, 0.650], [0.338, 0.642],
];

type Part =
  | "none" | "robe" | "lapel" | "hem" | "sleeve" | "cuff" | "skin" | "cheek"
  | "eye" | "hair" | "ribbon" | "collar" | "sash" | "sashTie" | "toggle"
  | "shoe" | "scroll" | "scrollEnd" | "scrollRibbon" | "pin" | "jadePin"
  | "cloth" | "clothFold" | "knot" | "crate" | "crateEdge" | "crateBrass"
  | "stool" | "stoolEdge" | "stoolBrass" | "crane" | "craneFold";

/** Sculpted 1:1 side-profile head, rounded cheek/jaw/ear, hair, cap/bun, nose tip, brow & eye (facing +u). */
function headPart(hu: number, hv: number, cap: boolean, isChild: boolean, lookDown: boolean): Part {
  // Headwear / bun tucked neatly behind & atop the rounded cranium
  if (cap) {
    // Traditional stepped Tang/Song scholar's futou official cap with subtle rear silk ties & gold trim
    if (hv > 0.036 && hv < 0.114 && hu > -0.072 && hu < 0.060) {
      const stepBack = hv > 0.072 && hu < -0.004;
      const hwFront = 0.056 - Math.max(0, hv - 0.062) * 0.88;
      if ((stepBack && hu > -0.068 && hv < 0.110) || (hv <= 0.078 && hu < hwFront && hu > -0.064)) {
        if (Math.abs(hv - 0.044) < 0.007 && hu > -0.022 && hu < 0.048) return "pin";
        return "hair";
      }
    }
    if (hv > 0.038 && hv < 0.072 && hu <= -0.062 && hu > -0.098) {
      if (Math.abs(hv - (0.056 - (-0.062 - hu) * 0.25)) < 0.010) return "hair";
    }
  } else {
    // Rounded high hair bun tucked snugly against back-crown, tied with silk cord & sleek hairpin
    const bu = hu + (lookDown ? 0.060 : 0.042), bv = hv - (lookDown ? 0.052 : 0.066);
    const br = isChild ? 0.032 : 0.035;
    if (!isChild && segD(hu, hv, [lookDown ? -0.088 : -0.064, lookDown ? 0.072 : 0.084], [lookDown ? -0.036 : -0.018, lookDown ? 0.032 : 0.048]) < 0.0062) {
      if (Math.hypot(bu, bv) >= br * 0.85) return lookDown ? "jadePin" : "pin";
    }
    if (Math.hypot(bu, bv) < br) {
      if (bv < -br * 0.48 && Math.abs(bu) < br * 0.65) return "ribbon";
      if (!isChild && Math.abs(bu + bv * 0.85) < 0.006) return lookDown ? "jadePin" : "pin";
      return "hair";
    }
  }

  // Natural rounded side-profile cranium + delicate nose tip + softly curved chin (museum 1:1 portrait!)
  const noseBump = Math.exp(-Math.pow((hv - (lookDown ? -0.008 : -0.003)) / 0.014, 2)) * 0.0045;
  const chinRound = hv < -0.040 ? (-0.040 - hv) * 0.22 : 0;
  const rx = 0.060 + (hu > 0 ? noseBump - chinRound : 0);
  const ry = 0.066;
  const hd = Math.hypot(hu / Math.max(0.044, rx), hv / ry);
  if (hd < 1) {
    // Clean curved hairline sweeping softly across forehead & framing the back of cheek/nape
    const bangY = lookDown ? 0.026 + hu * 0.20 : 0.032 - Math.max(0, hu) * 0.14;
    const backHair = hu < -0.016 + (hv > -0.008 ? hv * 0.26 : -hv * 0.14);
    const napeHair = hv < -0.026 && hu < -0.008;
    if (hv > bangY || backHair || napeHair) return "hair";
    // Crisp delicate 1x1 eye dot, subtle soft cheek blush & warm shaded jaw contour (matching Seo & Hanko!)
    const eu = lookDown ? 0.034 : 0.032;
    const ev = lookDown ? -0.006 : -0.001;
    if (Math.abs(hu - eu) < 0.0052 && Math.abs(hv - ev) < 0.0052) return "eye";
    if (Math.hypot((hu - (eu - 0.016)) / 0.013, (hv - (ev - 0.015)) / 0.011) < 1) return "cheek";
    return "skin";
  }
  return "none";
}

/** Which part of the figure a point is (figure units, facing +u). Later parts sit in front. */
function part(pose: ExtraP["pose"], cap: boolean, isChild: boolean, u0: number, v: number): Part {
  // Leaning on a rail / counter: upper body tilts forward gently from the hips
  const u = pose === "lean" && v > 0.36 ? u0 - (v - 0.36) * 0.22 : u0;
  const headUp = pose === "read" ? 0.014 : 0;

  // --- PAPER-CRANE ARTISAN (seated at Crane Desk under the scholar's table lamp, actively folding a crane!) ---
  if (pose === "doze") {
    // 1. Crisp white origami paper crane held delicately in her fingertips above the desk surface
    if (inPoly(HELD_CRANE, u, v)) {
      // inner wing crease & folded body ridge
      const crease = Math.abs(u - 0.367) < 0.007 || (v > 0.662 && Math.abs((u - 0.347) * 0.85 - (v - 0.662) * 0.5) < 0.007);
      return crease ? "craneFold" : "crane";
    }
    // 2. Articulated warm hands & fingertips folding/creasing the paper crane
    if (segD(u, v, [0.285, 0.625], [0.334, 0.644]) < 0.015) return "skin";
    if (Math.hypot((u - 0.292) / 0.025, (v - 0.624) / 0.021) < 1) return "skin";
    if (Math.hypot((u - 0.354) / 0.018, (v - 0.628) / 0.014) < 1) return "skin";
    // 3. Flowing draped hanfu sleeve reaching gently forward from shoulder onto the desk edge + cream silk cuff
    if (segD(u, v, [0.055, 0.635], [0.165, 0.585]) < 0.044
      || segD(u, v, [0.155, 0.585], [0.268, 0.622]) < 0.036
      || inPoly([[0.055, 0.605], [0.258, 0.608], [0.232, 0.542], [0.155, 0.502], [0.072, 0.515]], u, v)) {
      if (u > 0.240 && v > 0.592 && v < 0.656) return "cuff";
      return "sleeve";
    }
    // 4. Sculpted tilted side-profile head looking gently DOWN at the crane, high bun + crimson tie + jade hairpin
    const hpt = headPart(u - 0.125, v - 0.768, false, false, true);
    if (hpt !== "none") return hpt;
    // 5. Slender warm neck meeting the layered cross-collar
    if (v > 0.674 && v < 0.716 && u > 0.078 && u < 0.118) return "skin";
    // 6. Gently leaning seated scholar torso with crisp cream cross-collar, dark outer lapel trim & crimson-gold sash
    if (inPoly(ARTISAN_TORSO, u, v)) {
      const colU = 0.118 + (0.688 - v) * 0.24;
      if (v > 0.578 && Math.abs(u - colU) < 0.016) return "collar";
      if (v > 0.560 && v < 0.675 && Math.abs(u - (colU - 0.018)) < 0.010) return "lapel";
      if (Math.abs(v - (0.432 + u * 0.08)) < 0.020) return "sash";
      return "robe";
    }
    // 7. Gracefully draped pleated hanfu skirt over seated thighs & shins, cream under-hem & dark cloth shoe
    if (inPoly(ARTISAN_SKIRT, u, v)) {
      if (u > 0.082 && u < 0.108 && v > 0.285 && v < 0.425) return "sashTie";
      if (v < 0.062 && u > 0.132 && u < 0.238) return "hem";
      return "robe";
    }
    if (v >= 0 && v < 0.042 && u > 0.124 && u < 0.278) return "shoe";
    // 8. Carved lacquered rosewood stool with beveled seat, carved apron, bronze pins, splayed legs & stretcher
    if (v > 0.312 && v < 0.354 && u > -0.142 && u < 0.088) return "stool";
    if (v > 0.286 && v <= 0.312 && u > -0.122 && u < 0.068) {
      if (Math.abs(u + 0.106) < 0.011 || Math.abs(u - 0.052) < 0.011) return "stoolBrass";
      return "stoolEdge";
    }
    const legL = -0.114 - (0.295 - v) * 0.055;
    const legR = 0.056 + (0.295 - v) * 0.055;
    if ((Math.abs(u - legL) < 0.016 || Math.abs(u - legR) < 0.016) && v >= 0 && v <= 0.295) return "stoolEdge";
    if (v > 0.105 && v < 0.132 && u > legL && u < legR) return "stoolEdge";
    return "none";
  }

  // --- STANDING / INTERACTING HALL PATRONS & CLERKS (foreground arms & props drawn cleanly over body) ---
  if (pose === "bundle") {
    // Softly pleated woven furoshiki cloth parcel with knotted rabbit-ears & cradling hand
    if (Math.hypot((u - 0.104) / 0.025, (v - 0.550) / 0.028) < 1 || Math.hypot((u - 0.142) / 0.022, (v - 0.544) / 0.024) < 1) return "knot";
    if (inPoly([[0.005, 0.382], [0.218, 0.382], [0.240, 0.485], [0.205, 0.532], [0.022, 0.532], [-0.012, 0.485]], u, v)) {
      if (Math.abs((v - 0.455) - (u - 0.112) * 0.52) < 0.011 || Math.abs((v - 0.455) + (u - 0.112) * 0.52) < 0.011) return "clothFold";
      return "cloth";
    }
    if (Math.hypot(u - 0.214, v - 0.436) < 0.021) return "skin";
    if (segD(u, v, [-0.005, 0.632], [0.104, 0.462]) < 0.044 || inPoly([[-0.01, 0.58], [0.11, 0.46], [0.075, 0.425], [-0.025, 0.49]], u, v)) {
      return v < 0.476 && u > 0.072 ? "cuff" : "sleeve";
    }
  } else if (pose === "crate") {
    // Slatted cedar archive crate with bronze corner brackets, hemp twine strapping & articulated cradling hands
    if (Math.hypot(u - 0.068, v - 0.456) < 0.022 || Math.hypot(u - 0.254, v - 0.382) < 0.018) return "skin";
    if (u > 0.042 && u < 0.322 && v > 0.362 && v < 0.598) {
      const e = Math.min(u - 0.042, 0.322 - u, v - 0.362, 0.598 - v);
      const corner = (u < 0.088 || u > 0.276) && (v < 0.408 || v > 0.552) && e < 0.028;
      if (corner) return "crateBrass";
      if (Math.abs(u - 0.182) < 0.011) return "sashTie"; // braided hemp twine strap
      if (e < 0.020 || Math.abs(v - 0.440) < 0.008 || Math.abs(v - 0.520) < 0.008) return "crateEdge";
      return "crate";
    }
    if (segD(u, v, [-0.008, 0.632], [0.068, 0.495]) < 0.043) return u > 0.048 && v < 0.506 ? "cuff" : "sleeve";
  } else if (pose === "point") {
    // Lively child pointing eagerly up at the TESU map, natural bent elbow & fluttering sleeve
    if (segD(u, v, [0.242, 0.788], [0.290, 0.816]) < 0.013) return "skin";
    if (Math.hypot(u - 0.244, v - 0.788) < 0.022) return "skin";
    if (segD(u, v, [0.028, 0.630], [0.135, 0.688]) < 0.042
      || segD(u, v, [0.135, 0.688], [0.228, 0.774]) < 0.036
      || inPoly([[0.055, 0.62], [0.165, 0.695], [0.135, 0.595], [0.045, 0.565]], u, v)) {
      return u > 0.204 && v > 0.745 ? "cuff" : "sleeve";
    }
  } else if (pose === "scrolls") {
    // Armful of cylinder-shaded parchment scrolls with dark timber roller knobs & crimson silk ties
    const rolls: [number, number, number][] = [
      [-0.004, 0.528, 0.275], [-0.022, 0.568, 0.312], [0.024, 0.608, 0.252], [0.008, 0.488, 0.226],
    ];
    for (const [a, b, len] of rolls) {
      const vv = b + (u - a) * 0.14;
      if (u > a && u < a + len && Math.abs(v - vv) < 0.021) {
        if (u > a + len - 0.027 || u < a + 0.019) return "scrollEnd";
        if (Math.abs(u - (a + len * 0.52)) < 0.013) return "scrollRibbon";
        return "scroll";
      }
    }
    if (Math.hypot(u - 0.206, v - 0.514) < 0.022) return "skin";
    if (segD(u, v, [0.015, 0.632], [0.145, 0.518]) < 0.045 || inPoly([[0.11, 0.56], [0.20, 0.502], [0.185, 0.455], [0.075, 0.475]], u, v)) {
      return u > 0.168 ? "cuff" : "sleeve";
    }
  } else if (pose === "read") {
    // Gently bent elbow raising a graceful hand toward the board/art above, wide draped hanfu sleeve below
    if (Math.hypot(u - 0.224, v - 0.822) < 0.022) return "skin";
    if (segD(u, v, [0.172, 0.768], [0.218, 0.812]) < 0.018) return "skin";
    if (segD(u, v, [0.018, 0.635], [0.115, 0.685]) < 0.045
      || segD(u, v, [0.115, 0.685], [0.176, 0.762]) < 0.038
      || inPoly([[0.042, 0.635], [0.172, 0.742], [0.145, 0.575], [0.032, 0.545]], u, v)) {
      return u > 0.156 && v > 0.728 ? "cuff" : "sleeve";
    }
  } else if (pose === "lean") {
    // Forearms laid comfortably along the rail/counter, wide sleeves draping organically below
    if (Math.hypot(u0 - 0.258, v - 0.585) < 0.021) return "skin";
    if (inPoly([[-0.005, 0.646], [0.238, 0.604], [0.258, 0.568], [0.192, 0.478], [0.035, 0.518]], u0, v)) {
      return u0 > 0.222 && v > 0.556 ? "cuff" : "sleeve";
    }
  } else if (pose === "look") {
    // Calm scholar stance with hands tucked inside wide layered hanfu sleeves across the waist
    if (inPoly([[-0.022, 0.645], [0.128, 0.602], [0.174, 0.498], [0.166, 0.388], [0.114, 0.360], [0.044, 0.376], [-0.005, 0.462]], u, v)) {
      return u > 0.144 && v > 0.422 && v < 0.518 ? "cuff" : "sleeve";
    }
  }

  // Head & hair
  const hpt = headPart(u - 0.018, v - 0.776 - headUp, cap, isChild, false);
  if (hpt !== "none") return hpt;

  // Slender sculpted neck, layered cream cross-collar + dark outer lapel trim, embroidered sash + bronze toggle, draped robe, hem & shoes
  if (v > 0.668 && v < 0.714 && u > -0.014 && u < 0.028) return "skin";
  if (inPoly(ROBE, u, v)) {
    const cx = 0.032 + (0.692 - v) * 0.48;
    if (v > 0.556 && Math.abs(u - cx) < 0.017) return "collar";
    if (v > 0.556 && v < 0.685 && Math.abs(u - (cx - 0.018)) < 0.010) return "lapel";
    if (Math.abs(v - 0.442 + Math.sin(u * 14) * 0.005) < 0.021) {
      if (Math.abs(u - 0.056) < 0.014) return "toggle";
      return "sash";
    }
    if (u > 0.048 && u < 0.072 && v > 0.255 && v < 0.428) {
      if (v < 0.295) return "toggle"; // dangling jade/bronze scholar belt pendant!
      return "sashTie";
    }
    if (v < 0.056 && u > -0.125 && u < 0.135) return "hem";
    return "robe";
  }
  if (v >= 0 && v < 0.038 && ((u > -0.105 && u < -0.010) || (u > 0.028 && u < 0.136))) return "shoe";
  return "none";
}

// Rich imperial guildhall scholar dyes (harmonized with Seo, Hanko & Bao — zero flat neon!)
const INDIGO_ROBE: Ramp = [P.blue[1]!, P.blue[2]!, P.blue[3]!, P.dusk[2]!, P.dusk[3]!, P.dusk[4]!, P.dusk[5]!];
const JADE_ROBE: Ramp = [P.jade[2]!, P.jade[3]!, P.jade[4]!, P.jade[5]!, P.jade[6]!, P.jade[7]!, P.pine[5]!];
const MAUVE_ROBE: Ramp = [P.mauve[1]!, P.mauve[2]!, P.mauve[3]!, P.mauve[4]!, P.dusk[3]!, P.dusk[4]!, P.dusk[5]!];
const ROBES: Ramp[] = [JADE_ROBE, INDIGO_ROBE, M.verm, P.earth, MAUVE_ROBE, P.timber];
const SASHES: Ramp[] = [M.gold, M.verm, P.paper, INDIGO_ROBE];

export const extra = definePainter<ExtraP>("hall.extra", {
  bounds(p) {
    return [-0.48 * p.s, -1.0 * p.s, 0.48 * p.s, 4];
  },
  paint(c, p) {
    const s = p.s * (p.k ?? 1), f = p.facing;
    const isChild = (p.k ?? 1) < 0.8;
    const isArtisan = p.pose === "doze";
    const lf = new LitField(HALL_LIGHT, p.at, 8);
    const robe = ROBES[p.robe ?? Math.floor(hash(p.seed, 1, 71) * ROBES.length)]!;
    const dim = p.dim ?? 1;
    // Artisan wears a woven crimson-vermilion scholar sash harmonizing with her slate-indigo robe (never a stark white stripe!)
    const sash = isArtisan ? M.verm : SASHES[Math.floor(hash(p.seed, 2, 71) * SASHES.length)]!;
    const cap = !isArtisan && hash(p.seed, 3, 71) < 0.45 && !isChild;
    const cloth = SASHES[Math.floor(hash(p.seed, 4, 71) * SASHES.length)] === INDIGO_ROBE ? JADE_ROBE : INDIGO_ROBE;
    const at = (lx: number, ly: number): Part => part(p.pose, cap, isChild, (lx / s) * f, -ly / s);
    const step = 1 / c.d;

    rect(c, -0.48 * s, -1.0 * s, 0.48 * s, 2, (X, Y, lx, ly) => {
      // Soft floor contact shadow grounded under shoes & stool legs
      if (ly >= 0) {
        const uF = (lx / s) * f;
        const onFloor = isArtisan ? (uF > -0.15 && uF < 0.29) : Math.abs(uF) < 0.17;
        return onFloor && ly < 1.3 ? P.umber[5]! : 0;
      }
      const pt = at(lx, ly);
      if (pt === "none") return 0;

      const uF = (lx / s) * f;
      const vv = -ly / s;
      const l = lf.get(lx, ly);

      // Local light vector: for the Paper-Crane Artisan, the Crane Desk table lamp sits directly in front (+u=0.54, v=0.73)!
      let sx = Math.sign(l.dx) || 1;
      let sy = Math.abs(l.dy) > 0.35 ? Math.sign(l.dy) : 0;
      let lampBoost = 0;
      if (isArtisan) {
        sx = f; // +u (desk lamp side) in local lx coords
        sy = vv < 0.73 ? -1 : 0;
        const lampD = Math.hypot((uF - 0.52) / 0.72, (vv - 0.72) / 0.62);
        lampBoost = clamp(1 - lampD, 0, 1) * 0.48;
      }

      const rim = at(lx + sx * step, ly + sy * step) === "none";
      const back = at(lx - sx * step, ly) === "none";
      const topEdge = at(lx, ly - step) === "none";
      const under = at(lx, ly + step);
      const side = isArtisan ? f * 0.95 : clamp(l.dx * 1.6, -1, 1);
      const nx = clamp((lx / s) * 5.2, -1, 1) * 0.65;
      const deep = dim < 0.85;
      const robeLo = deep ? 0.22 : 0.10;

      // Smooth 3D sculptural shading (NO harsh 1px neon cutout bars — matches Seo & Hanko!)
      const rimGain = rim ? (isArtisan ? 0.26 + lampBoost * 0.32 : 0.20 * Math.min(1, dim + 0.25)) : 0;
      const lit = clamp(
        face(l.k, side, nx, topEdge ? -0.35 : 0) * 0.64 * dim
        + (deep ? 0.08 : 0.18)
        + lampBoost
        + rimGain
        - (back ? 0.14 : 0),
        0.04,
        1.0,
      );

      // Soft material-tinted separation crease ONLY along outer sleeve/prop underside against the robe
      const above = at(lx, ly - step);
      const sleeveSeam = (pt === "sleeve" || pt === "cloth" || pt === "scroll") && (under === "robe" || under === "sash") && above === pt;
      if (sleeveSeam) return isArtisan ? P.dusk[5]! : P.umber[5]!;

      switch (pt) {
        case "eye": return P.ink[0]!;
        case "cheek": return P.skin[2]!;
        case "skin": {
          const chinSh = under === "collar" || under === "robe" || under === "sleeve" || under === "none" ? -0.22 : 0;
          const browSh = above === "hair" ? -0.16 : 0;
          const craneSh = above === "crane" || above === "craneFold" ? -0.22 : 0;
          const handWarm = isArtisan && vv < 0.68 ? -0.10 : 0;
          const neckSh = vv > 0.665 && vv < 0.716 ? -0.16 : 0;
          const jawSh = back ? -0.14 : 0;
          return mt(P.skin, clamp(lit + 0.16 + chinSh + browSh + craneSh + handWarm + neckSh + jawSh, 0.06, 0.94), X, Y, 0.08, 0.88, 0);
        }
        case "lapel": return mt(robe, clamp(lit - 0.22, 0.04, 0.86), X, Y, 0.34, 0.98, 0.12);
        case "toggle": return mt(M.bronze, clamp(lit + 0.22, 0.22, 0.98), X, Y, 0.06, 0.88, 0.10);
        case "hair": {
          // Sculpted dark lacquer hair with soft warm crown sheen on top/lamp side
          const sheen = (topEdge || (rim && vv > 0.72)) ? 0.24 : 0;
          return mt(P.lacquer, clamp(lit * 0.42 + sheen, 0.08, 0.76), X, Y, 0.34, 1.0, 0.12);
        }
        case "ribbon": return mt(M.verm, clamp(lit + 0.12, 0.15, 0.92), X, Y, 0.14, 0.92, 0.10);
        case "pin": return mt(M.gold, clamp(lit + 0.24, 0.30, 1.0), X, Y, 0.05, 0.85, 0.10);
        case "jadePin": return mt(P.jade, clamp(lit + 0.28, 0.28, 0.98), X, Y, 0.06, 0.86, 0.10);
        case "collar":
        case "cuff":
        case "hem": {
          const hemDim = pt === "hem" ? -0.14 : 0.06;
          return mt(M.paper, clamp(lit + hemDim + (deep ? 0.04 : 0.10), 0.10, 0.98), X, Y, deep ? 0.22 : 0.08, 0.88, 0.12);
        }
        case "crane": {
          // Luminous warm white folded origami paper crane glowing in the Crane Desk table lamp!
          const wingHi = topEdge || rim ? 0.22 : 0;
          return mt(M.paper, clamp(0.76 + lampBoost * 0.45 + wingHi, 0.55, 1.0), X, Y, 0.0, 0.58, 0.10);
        }
        case "craneFold": return mt(M.paper, clamp(0.46 + lampBoost * 0.25, 0.25, 0.78), X, Y, 0.24, 0.78, 0.10);
        case "sash":
        case "sashTie": {
          const tieSh = pt === "sashTie" ? -0.08 : 0.04;
          const trimGold = isArtisan && pt === "sash" && Math.abs(vv - (0.432 + uF * 0.08)) < 0.006 && uF > 0.02;
          if (trimGold) return mt(M.gold, clamp(lit + 0.15, 0.20, 0.95), X, Y, 0.08, 0.90, 0.10);
          return mt(sash, clamp(lit + tieSh, 0.08, 0.96), X, Y, deep ? 0.28 : 0.14, 0.94, 0.12);
        }
        case "shoe": return tn(P.lacquer, back ? 0.92 : 0.78, X, Y, 0);
        case "scroll": {
          // Cylinder-shaded parchment scroll roll catching warm top light & crisp tube-to-tube seam
          const rollLit = (topEdge ? 0.16 : 0) - (under === "scrollEnd" || under === "sleeve" ? 0.18 : 0);
          const tubeSeam = Math.abs((((vv - uF * 0.14) - 0.508) % 0.04 + 0.04) % 0.04 - 0.02) > 0.017 ? -0.26 : 0;
          return mt(M.paper, clamp(lit + 0.14 + rollLit + tubeSeam, 0.10, 0.96), X, Y, 0.06, 0.86, 0.10);
        }
        case "scrollRibbon": return mt(M.verm, clamp(lit + 0.08, 0.14, 0.94), X, Y, 0.16, 0.90, 0.12);
        case "scrollEnd": return tn(M.wood, rim ? 0.34 : 0.70, X, Y, 0);
        case "sleeve": {
          const armTop = topEdge ? 0.12 : 0;
          const drapeSh = vv < 0.54 ? -0.10 : 0;
          const innerCrease = Math.exp(-Math.pow((vv - 0.58) / 0.03, 2)) * -0.10;
          // Warm candlelit rim highlight on the artisan's desk-facing forearm/sleeve edge!
          if (isArtisan && (topEdge || rim) && uF > 0.12 && vv > 0.58 && vv < 0.65) {
            return P.ember[2]!;
          }
          return mt(robe, clamp(lit + armTop + drapeSh + innerCrease, 0.06, 0.96), X, Y, robeLo, 0.96, 0.12);
        }
        case "cloth": return mt(cloth, clamp(lit + 0.08 - (vv < 0.42 ? 0.10 : 0), 0.08, 0.94), X, Y, deep ? 0.22 : 0.10, 0.92, 0.12);
        case "clothFold": return mt(cloth, clamp(lit - 0.16, 0.04, 0.88), X, Y, 0.34, 0.98, 0.12);
        case "knot": return mt(cloth, clamp(lit + 0.18, 0.16, 0.96), X, Y, deep ? 0.16 : 0.06, 0.86, 0.10);
        case "stool": return mt(M.wood, clamp(lit + (topEdge ? 0.20 : -0.06), 0.12, 0.96), X, Y, 0.14, 0.94, 0.12);
        case "stoolEdge": return mt(M.wood, clamp(lit - 0.14, 0.06, 0.90), X, Y, 0.28, 1.0, 0.12);
        case "stoolBrass": return mt(M.bronze, clamp(lit + 0.18, 0.20, 0.96), X, Y, 0.08, 0.88, 0.10);
        case "crate": {
          // Warm cedar planks slightly brighter than porter's dark timber robe so crate reads cleanly
          const plank = Math.abs(Math.sin((ly / s) * 68)) > 0.90 ? -0.14 : 0;
          return mt(M.wood, clamp(lit + 0.16 + plank + (topEdge ? 0.12 : 0), 0.14, 0.96), X, Y, 0.10, 0.90, 0.12);
        }
        case "crateEdge": return mt(M.wood, clamp(lit - 0.10, 0.06, 0.92), X, Y, 0.26, 0.98, 0.12);
        case "crateBrass": return mt(M.bronze, clamp(lit + 0.16, 0.18, 0.96), X, Y, 0.08, 0.88, 0.10);
        default: {
          // Sculpted vertical hanfu skirt pleats & seated knee folds matching Seo's rich drapery!
          let fold = 0;
          if (isArtisan) {
            // Curved lap/thigh drapery & vertical shin pleats over the seated legs
            const thighCrease = vv > 0.28 && vv < 0.42 ? Math.exp(-Math.pow((vv - 0.34 - (uF - 0.08) * 0.18) / 0.025, 2)) * -0.16 : 0;
            const shinPleat = vv < 0.32 ? Math.exp(-Math.pow((uF - 0.18) / 0.025, 2)) * -0.16 : 0;
            const backPleat = vv > 0.44 && vv < 0.64 ? Math.exp(-Math.pow((uF + 0.035) / 0.028, 2)) * -0.12 : 0;
            fold = thighCrease + shinPleat + backPleat;
          } else if (vv < 0.43) {
            const p1 = Math.exp(-Math.pow((uF + 0.055) / 0.022, 2)) * -0.16;
            const p2 = Math.exp(-Math.pow((uF - 0.008) / 0.020, 2)) * -0.13;
            const p3 = Math.exp(-Math.pow((uF - 0.068) / 0.022, 2)) * -0.15;
            fold = p1 + p2 + p3;
          }
          const sashSh = vv > 0.385 && vv < 0.422 ? -0.13 : 0;
          const hemSh = vv < 0.09 ? -0.08 : 0;
          const shoulderHi = topEdge && vv > 0.62 ? 0.10 : 0;
          return mt(robe, clamp(lit + fold + sashSh + hemSh + shoulderHi, 0.06, 0.96), X, Y, robeLo, 0.96, 0.12);
        }
      }
    });
  },
});
