// The Prize Court's edges: the Prow Stair's last run up through the rock and the court's
// foundation to its mouth (with the grate across the mouth), and at the tip the Prow Leap with
// its prayer flags in the wind. Daylight from the upper left.

import { definePainter, type PaintCtx } from "../../painter.ts";
import { chain2, lut, tint } from "./tint.ts";
import { P } from "../../palette.ts";
import { M, clamp, cyl, face, fbm, grain, hash, lathe, mt, rect, tn, vnoise, type Ramp } from "./kit.ts";
import { face as karstFace } from "../opening/face.ts";

const H = 96;
const SIDE = -1;
/** Round 82 (W-HUNT-82-03): Exact cool weathered slate-limestone cavern ramp shared bit-for-bit with
 *  `painters/shiraito.ts` `stairgallery` so ZERO grey-vs-brown vertical guillotine cuts across 176.0 H! */
const KARST_CAVERN: Ramp = [P.karst[1]!, P.karst[2]!, P.karst[3]!, P.karst[4]!, P.karst[5]!, P.karst[6]!, P.karst[7]!, P.karst[8]!];

// ---------------------------------------------------------------------------
// The stair's last run (play): a recess cut along the stair, lined in ashlar where it passes the
// masonry, rough rock below; treads with lit noses; lanterns from its ceiling; the grate across
// the mouth with the stair's light showing between its slats
// ---------------------------------------------------------------------------
export interface StairRunP {
  /** The stair's line (local px): from its lower end at the anchor up to the mouth (x1, y1). */
  x1: number;
  y1: number;
  /** The recess's height above the treads (px); where the foundation's masonry starts (local y,
   *  the floor line) and how deep it runs (px). */
  head: number;
  masonry: number;
  found: number;
  /** The grate across the mouth: local x range. */
  grate: [number, number];
  /** Skip static hanging corridor lanterns so live swaying `court.stairlantern` sprites replace them with zero ghost doubles (Round 32 P12). */
  noLanterns?: boolean;
  /** Round 70 (W-HUNT-70-07 / Dex #957): Paint ONLY the exterior solid stone spandrel & iron-barred cellar window on `front` (`ly >= m0 + 4`) so descending Zhusha walks inside the vaulted cliff! */
  frontSolidOnly?: boolean;
}

export const stairRun = definePainter<StairRunP>("court.stairrun", {
  bounds(p) {
    return [-4, p.y1 - p.head - 10, Math.max(p.x1, p.grate[1]) + 6, 16];
  },
  paint(c, p) {
    const slope = p.y1 / p.x1;
    const yAt = (lx: number): number => lx * slope;
    // (round 3, W1-9: the run's lit nose line and the band under it were two ruled diagonals across the foundation)
    // the treads as steps: each a level tread with a lit nose and a riser, so its edge is a stair, never a line
    const RUN = 15;
    const stepTop = (lx: number): number => yAt((Math.floor(lx / RUN) + 0.5) * RUN);
    // the foundation's masonry runs from the floor line (local y = masonry) down `found` px
    const m0 = p.masonry, m1 = p.masonry + p.found;
    const PIER = 0.24 * H;
    // (round 1, L15: no ruled arcade) the bays: uneven, a landing block a third of the way down where the
    // arcade stops for a solid stretch with a small window, the piers thicker low down where they carry more
    const bays: [number, number, boolean][] = []; // [x0, x1, solid landing block]
    const landAt = ((m0 + m1) / 2) / slope; // the middle of the run's stretch through the masonry
    for (let x = 0, i = 0; x < p.x1; i++) {
      const landing = x <= landAt && x + 1.2 * H > landAt;
      const w = landing ? 1.5 * H : (0.85 + 0.6 * ((Math.sin(i * 2.3 + 0.7) + 1) / 2)) * H;
      bays.push([x, x + w, landing]);
      x += w;
    }
    const bayAt = (lx: number): [number, number, boolean] => bays.find((b) => lx >= b[0] && lx < b[1]) ?? bays[bays.length - 1]!;
    // Hanging Song lantern centers & recessed timber/stone tunnel rib bents matching painters/shiraito.ts `stairgallery` across 176 H!
    const lanternXs: number[] = [];
    for (let lx = 70 + 0.57 * H; lx < p.x1 - 40; lx += 2 * 1.15 * H) lanternXs.push(lx);
    const ribXs: number[] = [];
    for (let rx = 24.5; rx < p.x1 - 60; rx += 220.8) {
      if (yAt(rx) - p.head > m1 + 14) ribXs.push(rx);
    }
    rect(c, 0, p.y1 - p.head - 4, p.x1 + 10, 14, (X, Y, lx, ly) => {
      if (ly < (p.frontSolidOnly ? m0 - 16 : m0 + 1)) return 0; // nothing above the floor line (frontSolidOnly shields the 16px ring kerb over solid bay)
      // Seal tiny east well-lip gap directly under the top step & grate's east apron (m0+6..m0+18)
      if (!p.frontSolidOnly && lx >= p.x1 - 14 && lx <= p.x1 + 10 && ly >= m0 + 6 && ly <= m0 + 18) {
        return mt(M.stone, ly < m0 + 9 ? 0.36 : 0.62 + (fbm(lx * 0.16, ly * 0.16, 327, 2) - 0.5) * 0.14, X, Y, 0.15, 1);
      }
      const ty = stepTop(lx), line = yAt(lx);
      // in the rock the cut's head is rough-hewn, never a ruled line
      const rough = ty - p.head > m1 ? (fbm(lx * 0.03, 3.1, 17, 3) - 0.5) * 0.5 * H + Math.abs(Math.sin(lx * 0.045)) * 0.12 * H : 0;
      const top = line - p.head + rough;
      // the steps' stone runs on down into the rock or the masonry in a broken edge (no second ruled line)
      const foot = ty + 10 + (fbm(lx * 0.08, 7.3, 19, 2) - 0.3) * 10;
      const inMasonry = ly < m1;
      // Round 71 (W-HUNT-71-05): Seal the un-painted #dbd5c9 beige spandrel triangle above the vaulted arch
      // (`ly >= m0 + 1 && ly < top - 3`) across the stair well with matching coursed ashlar stone!
      if (!p.frontSolidOnly && inMasonry && ly >= m0 + 1 && ly < top - 3 && lx >= p.grate[0] - 110 && lx <= p.grate[1] + 8) {
        const course = Math.floor((ly - m0) / 16);
        const inY = (((ly - m0) % 16) + 16) % 16;
        const bx = Math.floor((lx + (course % 2) * 22) / 44);
        const inX = (((lx + (course % 2) * 22) % 44) + 44) % 44;
        const joint = inY < 1.2 || inX < 1.2;
        const bTone = (hash(bx, course, 309) - 0.5) * 0.20;
        const rgh = (fbm(lx * 0.14, ly * 0.14, 313, 2) - 0.5) * 0.14;
        if (joint) return mt(M.stone, 0.34, X, Y, 0.18, 1);
        return mt(M.stone, face(0.95, SIDE, 0, inY < 2.4 ? -0.45 : 0) * 0.86 + bTone + rgh, X, Y, 0.08, 1);
      }
      if (!p.frontSolidOnly && (ly < top - 3 || ly > foot + (rough > 0 ? rough * 0.4 : 0))) return 0;
      if (p.frontSolidOnly) {
        if (ly < m0 - 16 || !inMasonry || ly > ty + 8) return 0;
        const [b0, b1, solid] = bayAt(lx);
        if (!solid) return 0;
        // Round 71 Pass 2 (W-HUNT-71-05): Shield the ring-platform kerb band (`m0 - 16 .. m0 + 9`) strictly over
        // the solid bay so descending Zhusha's scalp never pokes above the floor like whack-a-mole!
        if (ly < m0 + 1) {
          const v = (ly - (m0 - 16)) / 17;
          if (v < 0.14) return mt(P.earth, 0.88, X, Y, 0.05, 1);
          if (v > 0.86) return mt(P.earth, 0.34, X, Y, 0.2, 1);
          return mt(P.earth, 0.72 + (fbm(lx * 0.05, ly * 0.2, 101, 2) - 0.5) * 0.12 - v * 0.08, X, Y, 0.04, 1);
        }
        if (ly < m0 + 9) {
          return ly < m0 + 3 ? mt(M.stone, 0.42, X, Y, 0.18, 1) : tn(M.dark, 0.46, X, Y, 0.12);
        }
        if (ly < top - 3) return 0;
        const k = lx - b0, BAY = b1 - b0;
        const wx = (b0 + b1) / 2 + 6, wy = yAt(wx) - p.head * 0.46;
        const ex = Math.abs(lx - wx), ey = ly - wy, WW = 0.15 * H, WH = 0.19 * H;
        if (ex < WW + 3 && Math.abs(ey) < WH + 3) {
          if (ey >= WH && ey < WH + 3) return mt(M.stone, face(0.95, SIDE, 0, ey < WH + 1.5 ? -0.9 : 0.4) * 0.95, X, Y, 0.1, 1);
          if (ex >= WW || Math.abs(ey) >= WH) return mt(M.stone, ey < -WH ? 0.5 : 0.36, X, Y, 0.2, 1);
          // Iron bars stay opaque on `front`, while glass slots between bars stay transparent (0) so descending
          // Zhusha walks VISIBLY behind the dark iron bars against `play`-plane `court-prow-cavern-life` glow!
          if (Math.abs(((lx - wx + 100) % 6) - 3) < 1) return mt(M.stone, 0.22, X, Y, 0.3, 1);
          return 0;
        }
        const course = Math.floor((ly - m0) / 16);
        const inY = (((ly - m0) % 16) + 16) % 16;
        const bx = Math.floor((lx + (course % 2) * 22) / 44);
        const inX = (((lx + (course % 2) * 22) % 44) + 44) % 44;
        const joint = inY < 1.2 || inX < 1.2;
        const bTone = (hash(bx, course, 309) - 0.5) * 0.22;
        const rgh = (fbm(lx * 0.14, ly * 0.14, 313, 2) - 0.5) * 0.14;
        const damp = clamp((ly - (m1 - 0.7 * H)) / (0.7 * H), 0, 1) * 0.14;
        if (joint) return mt(M.stone, 0.34 - damp * 0.4, X, Y, 0.18, 1);
        return mt(M.stone, face(0.95, SIDE, k < 2 ? -0.7 : BAY - k < 2 ? 0.7 : 0, inY < 2.4 ? -0.45 : 0) * 0.86 + bTone + rgh - damp, X, Y, 0.08, 1);
      }
      // in the masonry the gallery's outer face is an arcade stepping down with the stair:
      // piers between arched openings, so the cut reads as built, not hacked through
      if (inMasonry && ly <= ty) {
        const [b0, b1, solid] = bayAt(lx);
        const k = lx - b0, BAY = b1 - b0;
        const pw = PIER * (1 + (ly - m0) / Math.max(1, p.found) * 0.5);
        if (solid) {
          // the landing's solid stretch: coursed stone, a small barred window lit from inside
          // (round 4, director: its box followed the slope's head line per column, so with the pier's head lowered
          // (W1-g) it showed as a sheared orange-and-black striped parallelogram) an upright window, its centre on the
          // slope at the bay's middle: a dark stone reveal round it, a lit sill under it, the bars dark against a lamp
          // inside that is brighter low down
          const wx = (b0 + b1) / 2 + 6, wy = yAt(wx) - p.head * 0.46;
          const ex = Math.abs(lx - wx), ey = ly - wy, WW = 0.15 * H, WH = 0.19 * H;
          // Round 86 (W-HUNT-86-04): Arched carved stone embrasure with warm muted shoji lattice (no stark flat orange box!)
          const archR = WW;
          const archDy = ey + WH - archR * 0.65;
          const inArch = archDy < 0 ? Math.hypot(ex, archDy) < archR : ex < WW && ey < WH;
          const inFrame = archDy < 0 ? Math.hypot(ex, archDy) < archR + 3.8 : ex < WW + 3.8 && ey < WH + 3.8;
          if (inFrame) {
            if (ey >= WH && ey < WH + 3.8 && ex < WW + 3.8) return mt(M.stone, face(0.95, SIDE, 0, ey < WH + 1.6 ? -0.9 : 0.4) * 0.92, X, Y, 0.12, 1);
            if (!inArch) return mt(M.stone, ey < 0 ? 0.56 : 0.34, X, Y, 0.2, 1);
            const innerRim = archDy < 0 ? Math.hypot(ex, archDy) > archR - 2.2 : ex > WW - 2.2 || ey > WH - 2.2;
            const vMul = Math.abs(((lx - wx + 100) % 6.5) - 3.25) < 1.15;
            const hMul = Math.abs(((ly - wy + 100) % 7.5) - 3.75) < 1.05;
            if (innerRim || vMul || hMul) return mt(M.wood, innerRim ? 0.20 : 0.28, X, Y, 0.28, 1);
            const core = Math.hypot((ex / WW) * 0.85, ((ey - WH * 0.15) / WH) * 0.9);
            const warm = clamp(0.68 - core * 0.42, 0.16, 0.72);
            return tn(M.glow, warm, X, Y, 0.32);
          }
          const course = Math.floor((ly - m0) / 16);
          const inY = (((ly - m0) % 16) + 16) % 16;
          const bx = Math.floor((lx + (course % 2) * 22) / 44);
          const inX = (((lx + (course % 2) * 22) % 44) + 44) % 44;
          const joint = inY < 1.2 || inX < 1.2;
          const bTone = (hash(bx, course, 309) - 0.5) * 0.22;
          const rough = (fbm(lx * 0.14, ly * 0.14, 313, 2) - 0.5) * 0.14;
          const damp = clamp((ly - (m1 - 0.7 * H)) / (0.7 * H), 0, 1) * 0.14;
          if (joint) return mt(M.stone, 0.34 - damp * 0.4, X, Y, 0.18, 1);
          return mt(M.stone, face(0.95, SIDE, k < 2 ? -0.7 : BAY - k < 2 ? 0.7 : 0, inY < 2.4 ? -0.45 : 0) * 0.86 + bTone + rough - damp, X, Y, 0.08, 1);
        }
        const pier = k < pw;
        const openW = Math.max(8, BAY - pw);
        // W-HUNT-79-06B: Strict 0-deg level arch crown per bay (`bayTop` constant across the bay, >= sloping `top`),
        // flattening the sheared diagonal 3D grey soffit triangles into clean flat-2D symmetrical semicircular vaults!
        const bayTop = Math.max(m0 + 16, yAt(b0 + pw) - p.head + 4);
        const arch = Math.max(0, (ly - bayTop) / (0.22 * H));
        const ax = (k - pw - openW / 2) / (openW / 2);
        const archDist = !pier && arch < 1 ? Math.hypot(ax, 1 - arch) : 0;
        const shoulder = !pier && (ly < bayTop + 2 || (arch < 1 && archDist > 1));
        if (pier || shoulder || ly < top + 2) {
          // coursed weathered ashlar blocks + level symmetrical carved arch voussoirs matching court.foundation!
          const course = Math.floor((ly - m0) / 18);
          const inY = (((ly - m0) % 18) + 18) % 18;
          const bw = 34 + (course % 2) * 10;
          const bx = Math.floor((lx + (course % 2) * 17) / bw);
          const inX = (((lx + (course % 2) * 17) % bw) + bw) % bw;
          const isVous = !pier && ly >= bayTop - 5 && arch < 1 && archDist >= 1 && archDist < 1.24;
          const vousJoint = isVous && Math.abs((((Math.atan2(1 - arch, ax) * 6) % 1) + 1) % 1 - 0.5) > 0.42;
          const joint = isVous ? (vousJoint || archDist < 1.04) : (inY < 1.3 || inX < 1.3);
          const bTone = (hash(bx, course, 311) - 0.5) * 0.24;
          const rough = (fbm(lx * 0.14, ly * 0.14, 317, 2) - 0.5) * 0.14;
          const edge = pier && (k < 2.2 || k > pw - 2.2);
          const damp = clamp((ly - (m1 - 0.55 * H)) / (0.55 * H), 0, 1) * 0.18;
          if (damp > 0.09 && fbm(lx * 0.22, ly * 0.22, 319, 2) > 0.64) return tn(P.pine, 0.36 + damp, X, Y, 0.25);
          if (joint) return mt(M.stone, 0.32 - damp * 0.4, X, Y, 0.18, 1);
          return mt(M.stone, face(0.95, SIDE, edge ? (k < 2.2 ? -0.75 : 0.75) : 0, inY < 2.5 ? -0.5 : 0) * 0.86 + bTone + rough - damp, X, Y, 0.08, 1);
        }
      }
      if (ly < top) return mt(inMasonry ? M.stone : KARST_CAVERN, face(0.95, SIDE, 0, -0.8) * 0.85, X, Y, 0.1, 1, 0);
      if (ly > ty) {
        const k = ((lx % RUN) + RUN) % RUN;
        // the tread's lit nose along its top, the riser at its east end a step darker, wear on the tread's middle
        const nose = ly - ty < 2.2;
        const riser = k > RUN - 2.2;
        const worn = nose && k > 4 && k < 10 && fbm(lx * 0.4, 1.7, 23, 1) > 0.6 ? -0.12 : 0;
        const grainS = (fbm(lx * 0.2, ly * 0.2, 29, 2) - 0.5) * 0.14;
        return mt(inMasonry ? M.stone : KARST_CAVERN, nose ? 0.94 + worn : riser ? 0.36 : 0.52 - (ly - ty) * 0.025 + grainS, X, Y, 0.1, 1, 0);
      }
      // inside: the back wall lit warm by the lanterns, darker toward the top
      const dCeil = ly - top;
      const dFloor = ty - ly;
      const v = dCeil / p.head;
      let glow = 0.16 + 0.42 * v;
      if (inMasonry) {
        // Round 85 (W-HUNT-85-05): Deep recessed vaulted stone arch interiors with curved soffit shadow,
        // subtle shadowed interior descending stair treads & recessed coursed masonry (eliminates flat grey cutout!)
        const [b0, b1] = bayAt(lx);
        const BAY = b1 - b0;
        const pw = PIER * (1 + (ly - m0) / Math.max(1, p.found) * 0.5);
        const openW = Math.max(8, BAY - pw);
        const uOpen = clamp((lx - (b0 + pw)) / openW, 0, 1);
        const bayTop = Math.max(m0 + 16, yAt(b0 + pw) - p.head + 4);
        const arch = Math.max(0, (ly - bayTop) / (0.22 * H));
        const ax = (uOpen - 0.5) * 2;
        const archRim = arch < 1 ? Math.hypot(ax, 1 - arch) : Math.abs(ax);
        const soffitShade = archRim > 0.78 ? (1 - clamp((archRim - 0.78) / 0.22, 0, 1)) * 0.55 + 0.45 : 1;
        const levelV = clamp((ly - bayTop) / Math.max(1, p.head * 0.88), 0, 1);
        // Subtle recessed inner vault stair silhouette stepping downward behind the arch opening
        const stepDiag = (ty - ly) - (1 - uOpen) * 18;
        const inInnerStep = stepDiag < 16 && stepDiag > 0;
        const stepEdge = inInnerStep && (((lx + 1000) % 14) < 1.5 || (((ty - ly) + 1000) % 8) < 1.4);
        const flatGlow = (0.12 + 0.32 * levelV + (inInnerStep ? 0.08 : 0)) * soffitShade;
        const course = Math.floor((ly - m0) / 16);
        const joint = ((((ly - m0) % 16) + 16) % 16) < 1.3 || ((((lx + (course % 2) * 22) % 44) + 44) % 44) < 1.3;
        const bt = (hash(Math.floor(lx / 44), course, 323) - 0.5) * 0.16;
        return mt(M.stone, (flatGlow + bt) * (stepEdge ? 0.85 : joint ? 0.36 : 0.64), X, Y, 0.44, 1);
      }
      // Rock-cut cavern section (ly >= m1): bit-matched to painters/shiraito.ts `stairgallery` across 176 H!
      let nearRib = -1e9;
      for (const rx of ribXs) if (Math.abs(lx - rx) < Math.abs(lx - nearRib)) nearRib = rx;
      const dxR = lx - nearRib;
      const adxR = Math.abs(dxR);
      if (adxR <= 23) {
        // Carved stone footing plinth anchoring the rib post flush on the stair step
        if (adxR <= 7.5 && dFloor <= 13) {
          if (adxR > 6.3 || dFloor > 11.7) return P.umber[5]!;
          const pLit = clamp(0.56 - dxR * 0.025 + (dFloor > 9.5 ? 0.14 : 0), 0.20, 0.80);
          return mt(M.stone, pLit, X, Y, 0.24, 1);
        }
        // Heavy vertical weathered timber tunnel post
        if (adxR <= 5.2) {
          if (adxR > 4.1) return P.umber[5]!;
          const grainT = (vnoise(lx * 0.5, ly * 0.09, 613) - 0.5) * 0.16;
          if (Math.abs(dCeil - 10) < 1.3 && adxR < 1.6) return P.bronze[2]!;
          return tn(P.timber, clamp(0.62 + (dxR / 5.2) * 0.24 + grainT, 0.38, 0.94), X, Y, 0.18);
        }
        // Horizontal timber bolster head beam wedged tightly against the rough cavern roof
        if (dCeil <= 7.5 && adxR <= 22) {
          if (dCeil > 6.3 || adxR > 20.8) return P.umber[5]!;
          return tn(P.timber, clamp(0.60 + dCeil * 0.035, 0.42, 0.92), X, Y, 0.18);
        }
        // Angled timber ceiling knee-braces locking post to bolster beam
        const braceY = 26 - (adxR - 5.2) * 1.15;
        if (adxR <= 21 && dCeil >= braceY - 5.2 && dCeil <= braceY + 1.2) {
          if (dCeil < braceY - 4.0 || dCeil > braceY) return P.umber[5]!;
          return tn(P.timber, clamp(0.66 + (dxR > 0 ? 0.10 : -0.06), 0.44, 0.92), X, Y, 0.18);
        }
      }
      // Radial warm glow behind hanging Song lanterns + subtle east rib-post shadow
      for (const llx of lanternXs) {
        const lRough = (fbm(llx * 0.03, 3.1, 17, 3) - 0.5) * 0.5 * H + Math.abs(Math.sin(llx * 0.045)) * 0.12 * H;
        const lly = yAt(llx) - p.head + lRough + 22;
        const dist = Math.hypot((lx - llx) * 0.82, ly - lly);
        if (dist < 78) glow += (1 - dist / 78) * (1 - dist / 78) * 0.38;
      }
      if (dxR > 5.2 && dxR < 11) glow *= 0.72 + ((dxR - 5.2) / 5.8) * 0.28;
      const stWarp = (fbm(lx * 0.025, 4.3, 41, 2) - 0.5) * 8;
      const stY = ly + stWarp;
      const course = Math.floor(stY / 17);
      const inC = ((stY % 17) + 17) % 17;
      const bCol = Math.floor((lx + (course % 2) * 26) / 52);
      const inX = (((lx + (course % 2) * 26) % 52) + 52) % 52;
      const seam = inC < 1.6 || (inX < 1.4 && hash(bCol, course, 47) > 0.35);
      const ledgeLip = !seam && inC < 3.8 ? 0.22 : 0;
      const blockTone = (hash(bCol, course, 53) - 0.5) * 0.26;
      const n = fbm(lx * 0.06, ly * 0.06, 13, 3);
      const relief = seam ? 0.22 : clamp(0.60 + (n - 0.5) * 0.48 + blockTone + ledgeLip, 0.24, 1.0);
      return mt(KARST_CAVERN, glow * relief, X, Y, 0.34, 1, 0);
    });
    // Sculpted timber-and-paper corridor hanging lanterns (skipped when live `court.stairlantern` sprites own them!)
    if (!p.noLanterns) {
      for (let lx = 70 + 0.57 * H; lx < p.x1 - 40; lx += 2 * 1.15 * H) {
        const cy = yAt(lx) - p.head + 4;
        if (cy < p.masonry + 2) continue;
        // iron hanging rod + bronze hook cap
        rect(c, lx - 0.8, cy, lx + 0.8, cy + 12, (X, Y) => tn(M.ink, 0.1, X, Y, 0));
        rect(c, lx - 4.5, cy + 11, lx + 4.5, cy + 14, (X, Y, x) => (Math.abs(x - lx) > 3.5 ? P.umber[5]! : tn(M.bronze, x < lx ? 0.25 : 0.55, X, Y, 0)));
        // dark lacquer wood frame lantern box with vertical ribs, glowing ember core & crimson tassel
        rect(c, lx - 6.5, cy + 14, lx + 6.5, cy + 31, (X, Y, x, y) => {
          const u = (x - (lx - 6.5)) / 13, v = (y - (cy + 14)) / 17;
          const ax = Math.abs(u - 0.5) * 2;
          if (ax > 0.78 + Math.sin(v * Math.PI) * 0.22) return 0;
          if (ax > 0.68 + Math.sin(v * Math.PI) * 0.16 || v < 0.12 || v > 0.88) return P.umber[5]!;
          if (Math.abs(ax - 0.36) < 0.08) return tn(M.lacq, 0.45, X, Y, 0);
          const core = Math.hypot((u - 0.45) * 1.4, (v - 0.52) * 1.2);
          return core < 0.42 ? tn(M.glow, clamp(core * 1.4, 0, 0.85), X, Y, 0.25) : tn(P.red, clamp(0.45 + core * 0.45, 0.35, 0.92), X, Y, 0.25);
        });
        rect(c, lx - 1, cy + 31, lx + 1, cy + 36, (X, Y) => tn(P.red, 0.72, X, Y, 0));
      }
    }
    if (!p.frontSolidOnly) {
      const [g0, g1] = p.grate;
      rect(c, g0, p.y1 - 2, g1, p.y1 + 9, (X, Y, lx, ly) => {
        const k = (((lx - g0) % 12) + 12) % 12;
        const strap = Math.abs(lx - g0 - (g1 - g0) * 0.25) < 1.5 || Math.abs(lx - g0 - (g1 - g0) * 0.75) < 1.5;
        if (strap) return tn(M.dark, 0.5, X, Y, 0);
        if (k < 2) return ly > p.y1 + 1 ? tn(M.glow, 0.45, X, Y, 0) : 0;
        return mt(M.wood, face(0.92, SIDE, 0, ly < p.y1 ? -0.8 : 0.3) * 0.9 + grain(lx, ly, 3, false) * 0.08, X, Y, 0.1, 1);
      });
    }
  },
});

export interface StairLanternP {
  /** Phase offset in radians so adjacent cavern lanterns sway & breathe organically out of lockstep. */
  phase?: number;
  frame?: number;
}

/**
 * Live 8-frame Prow Stair rock-hewn cavern arch lantern (Round 32 P12): suspended from its forged iron
 * ceiling hook at anchor (0, 0), gently swaying in the stair draft with breathing warm amber candlelight,
 * soft cavern wall aura, sculpted antique-bronze cap, carved dark lacquer ribs & fluttering crimson tassel!
 */
export const stairLantern = definePainter<StairLanternP>("court.stairlantern", {
  bounds() {
    return [-24, -4, 24, 46];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const off = p.phase ?? 0;
    const ph = (f / 8) * Math.PI * 2 + off;
    const sway = Math.sin(ph) * 2.5;
    const pulse = 0.5 + 0.5 * Math.sin(ph * 2 + off * 0.7) + 0.2 * Math.cos(ph - off * 0.4);
    const bx = sway * 0.72; // lantern belly center x

    // 1. Tight warm candle halo strictly around the lantern belly (ly >= 11, zero Bayer dots!)
    rect(c, bx - 10, 11, bx + 10, 34, (_X, _Y, lx, ly) => {
      const d = Math.hypot((lx - bx) / 9.2, (ly - 22.5) / 9.8);
      if (d > 0.72 + pulse * 0.14 || d < 0.42) return 0;
      return d < 0.56 + pulse * 0.10 ? P.ember[2]! : P.ember[3]!;
    });

    // 2. Gently pivoting iron suspension rod tucked cleanly into the cavern rock ceiling (3..12 px)
    rect(c, Math.min(0, bx) - 2, 3, Math.max(0, bx) + 2, 12, (X, Y, lx, ly) => {
      const t = clamp((ly - 3) / 9, 0, 1);
      const rx = bx * 0.78 * t;
      return Math.abs(lx - rx) < 0.9 ? tn(M.ink, 0.12, X, Y, 0) : 0;
    });

    // 3. Sculpted antique-bronze lantern crown cap & lower collar
    rect(c, bx - 5.5, 11, bx + 5.5, 14.5, (X, Y, lx) => {
      const dx = lx - bx;
      if (Math.abs(dx) > 4.6) return 0;
      if (Math.abs(dx) > 3.7) return P.umber[5]!;
      return tn(M.bronze, dx < 0 ? 0.22 : 0.58, X, Y, 0.08);
    });
    rect(c, bx - 4.5, 30, bx + 4.5, 32.5, (X, Y, lx) => {
      const dx = lx - bx;
      if (Math.abs(dx) > 3.6) return 0;
      if (Math.abs(dx) > 2.8) return P.umber[5]!;
      return tn(M.bronze, dx < 0 ? 0.30 : 0.65, X, Y, 0.08);
    });

    // 4. Sculpted timber-and-paper corridor lantern box with carved ribs & breathing ember core
    rect(c, bx - 7.5, 14, bx + 7.5, 31, (X, Y, lx, ly) => {
      const u = (lx - (bx - 6.5)) / 13, v = (ly - 14) / 17;
      if (u < 0 || u > 1 || v < 0 || v > 1) return 0;
      const ax = Math.abs(u - 0.5) * 2;
      if (ax > 0.78 + Math.sin(v * Math.PI) * 0.22) return 0;
      if (ax > 0.68 + Math.sin(v * Math.PI) * 0.16 || v < 0.11 || v > 0.89) return P.umber[5]!;
      if (Math.abs(ax - 0.36) < 0.085) return tn(M.lacq, 0.42, X, Y, 0);
      const core = Math.hypot((u - 0.46) * 1.38, (v - 0.50) * 1.18);
      if (core < 0.36 + pulse * 0.14) return tn(M.glow, clamp(core * 1.45 - pulse * 0.18, 0.0, 0.85), X, Y, 0.22);
      return tn(P.red, clamp(0.42 + core * 0.46 - pulse * 0.10, 0.28, 0.92), X, Y, 0.22);
    });

    // 5. Gently trailing gold-collared crimson silk tassel (32..41 px)
    rect(c, bx - 6, 32, bx + 6, 42, (X, Y, lx, ly) => {
      const vv = clamp((ly - 32) / 9, 0, 1);
      const tx = bx + sway * 1.15 * vv;
      const dx = lx - tx;
      if (vv < 0.22) return Math.abs(dx) < 1.5 ? P.gold[0]! : 0;
      if (Math.abs(dx) > 1.05 + vv * 0.85) return 0;
      return tn(P.red, dx < 0 ? 0.34 : 0.66, X, Y, 0.12);
    });
  },
});

export interface ProwCavernLifeP {
  /** Matches `court.stairrun` geometry; anchor at `(sx0, sy0)`. */
  x1: number;
  y1: number;
  head: number;
  masonry: number;
  found: number;
  frame?: number;
}

/** Exact barred cavern window rect inside `court.stairrun`'s solid masonry landing bay. */
function prowCavernWindow(p: ProwCavernLifeP): { wx: number; wy: number; ww: number; wh: number } {
  const slope = p.y1 / p.x1;
  const m0 = p.masonry, m1 = p.masonry + p.found;
  const landAt = ((m0 + m1) / 2) / slope;
  let b0 = 0, b1 = 1.5 * H;
  for (let x = 0, i = 0; x < p.x1; i++) {
    const landing = x <= landAt && x + 1.2 * H > landAt;
    const w = landing ? 1.5 * H : (0.85 + 0.6 * ((Math.sin(i * 2.3 + 0.7) + 1) / 2)) * H;
    if (landing) { b0 = x; b1 = x + w; break; }
    x += w;
  }
  const wx = (b0 + b1) / 2 + 6;
  const wy = wx * slope - p.head * 0.46;
  return { wx, wy, ww: 0.15 * H, wh: 0.19 * H };
}

/**
 * Live 8-frame Prize Court sunken Prow-Stair cavern hearthlight (Round 59 P39):
 * subtle warm amber candlelight breathing strictly behind the vertical iron bars of the
 * recessed landing window (`0px` stone reveal/masonry bleed, `0` ghost doubles) plus a soft
 * golden hearth catchlight on the upper stone sill lip!
 */
export const prowCavernLife = definePainter<ProwCavernLifeP>("court.prowcavernlife", {
  bounds(p) {
    const { wx, wy, ww, wh } = prowCavernWindow(p);
    return [wx - ww - 2, wy - wh - 2, wx + ww + 2, wy + wh + 3];
  },
  paint(c, p) {
    const { wx, wy, ww, wh } = prowCavernWindow(p);
    const f = (p.frame ?? 0) % 8;
    const ph = (f / 8) * Math.PI * 2;
    const breath = clamp(0.5 + 0.42 * Math.cos(ph) + 0.12 * Math.sin(ph * 2 + 0.7), 0, 1);
    const swayX = Math.sin(ph + 0.5) * 2.2;

    // 1. Breathing warm amber lantern hearth strictly inside the barred window pane (iron bars untouched!)
    rect(c, wx - ww + 0.5, wy - wh + 0.5, wx + ww - 0.5, wy + wh - 0.5, (X, Y, lx, ly) => {
      const ex = Math.abs(lx - wx), ey = ly - wy;
      if (ex >= ww - 0.5 || Math.abs(ey) >= wh - 0.5) return 0;
      // Preserve every dark vertical iron bar pixel-exact (exact court.stairrun bar pitch `6px` + 0.15px guard!)
      if (Math.abs(((lx - wx + 100) % 6) - 3) < 1.15) return 0;
      const v = clamp((ey + wh) / (2 * wh), 0, 1); // 0 top .. 1 sill
      const dFlame = Math.hypot((lx - (wx + swayX)) / (ww * 0.95), (v - (0.74 - breath * 0.08)) * 1.35);
      // Warm cozy amber candle hearth (soft golden-ember core, never a stark white bulb!)
      if (dFlame < 0.22 + breath * 0.10) return P.ember[0]!;
      const toneV = clamp(0.16 + dFlame * (0.70 - breath * 0.22) + (1 - v) * 0.20, 0.12, 0.92);
      return tn(M.glow, toneV, X, Y, 0.28);
    });

    // 2. Subtle warm amber hearth catchlight along the carved stone sill's inner top lip (zero Bayer!)
    rect(c, wx - ww + 1.0, wy + wh, wx + ww - 1.0, wy + wh + 1.6, (_X, _Y, lx) => {
      const u = Math.abs(lx - wx) / Math.max(1, ww - 1);
      if (u > 0.92) return 0;
      const str = (1 - u * u) * (0.45 + breath * 0.52);
      if (str < 0.38) return 0;
      return str > 0.72 ? P.gold[0]! : P.gold[1]!;
    });
  },
});

// ---------------------------------------------------------------------------
// (round 3, W1-9) What stands in front of the Prow Stair's run (front plane: she passes behind them), so its long
// diagonal never runs more than ~3 H unbroken: a masonry buttress where the run climbs through the foundation and a
// rock outcrop where it is cut through the cliff. The anchor is the thing's top centre; it runs down `h` px (out of the
// frame for the outcrop).
// (round 4, W1-g: "a brick pillar on a pale sloped plinth" and "a straight-sided column with a pine on top", both
// primitives) The pier is now a buttress of the foundation's own masonry: the same stone, the same course heights on
// the same lines as the wall behind it (court-found.ts), long and short blocks by turns, rising from under the frieze
// with a weathering at its head and two set-offs stepping it out as it goes down, its foot swallowed by the rock's
// chunks (no plinth). The outcrop is a stack of Dex's terrain chunks (his sketch in the Kagami loop's dex-feedback):
// blocky, hand-wobbly blocks of the cliff's karst, overlapping, each a flat top with moss on that ledge only, a lit
// west edge, a face darkening downward, a dark east edge; the ones in front shade the ones behind; an irregular
// skyline; the lowest run out of the frame into the rock below.
// ---------------------------------------------------------------------------
export interface ButtressP {
  kind: "pier" | "outcrop";
  w: number;
  h: number;
  seed: number;
  /** (pier) its anchor's depth below the court's floor (px), so its courses lie on the foundation's lines. */
  dy?: number;
}

/** A sculpted sloping karst crag rib: [x0, x1, topL, topR, bot, peakU, z] (px from anchor; z in 0..1 forwardness). */
type Crag = [number, number, number, number, number, number, number];

/**
 * Paints layered, craggy natural karst rock spurs matching opening/face.ts (stratified P.karst limestone,
 * oblique fractured ridges, feathered organic pine-moss pockets in crevices — ZERO flat-topped rectangular
 * Tetris blocks, ZERO 1px black box borders, ZERO horizontal neon-green top stripes). Listed back to front.
 * When `taperBot` is true (e.g. pier footing boulders), the bottom silhouette narrows and fractures organically
 * into the cliff face with zero straight horizontal cutoff.
 */
function craggyKarst(c: PaintCtx, crags: Crag[], seed: number, dark = 0.08, taperBot = false): void {
  const L = (k: number, y: number): number => {
    const [x0, , tL, tR, bot] = crags[k]!;
    const t = clamp((y - Math.min(tL, tR)) / Math.max(16, bot - Math.min(tL, tR)), 0, 1);
    const flare = taperBot ? (t < 0.62 ? t * 11 : 6.8 - (t - 0.62) * 26) : t * 9;
    return x0 - flare + (fbm(y * 0.045, k * 3.1, seed + 11, 2) - 0.5) * 14 + (vnoise(y * 0.14, k + 7, seed + 13) - 0.5) * 4;
  };
  const R = (k: number, y: number): number => {
    const [, x1, tL, tR, bot] = crags[k]!;
    const t = clamp((y - Math.min(tL, tR)) / Math.max(16, bot - Math.min(tL, tR)), 0, 1);
    const flare = taperBot ? (t < 0.62 ? t * 13 : 8.0 - (t - 0.62) * 28) : t * 11;
    return x1 + flare + (fbm(y * 0.045, k * 4.3 + 19, seed + 17, 2) - 0.5) * 14 + (vnoise(y * 0.14, k + 23, seed + 19) - 0.5) * 4;
  };
  const T = (k: number, x: number): number => {
    const [x0, x1, tL, tR, , peakU] = crags[k]!;
    const u = clamp((x - x0) / Math.max(1, x1 - x0), 0, 1);
    // Natural sloped/peaked karst ridge crest + multi-octave craggy notches (NEVER a ruler-flat top!)
    const ridge = tL + (tR - tL) * u - Math.sin(clamp(1 - Math.abs(u - peakU) / Math.max(0.25, peakU, 1 - peakU), 0, 1) * Math.PI * 0.5) * 14;
    const jagged = (fbm(x * 0.055, k * 2.7, seed + 29, 3) - 0.5) * 18 + (vnoise(x * 0.22, k + 5, seed + 31) - 0.5) * 5;
    return ridge + jagged;
  };
  const B = (k: number, x: number): number => {
    const [x0, x1, , , bot] = crags[k]!;
    const u = clamp((x - x0) / Math.max(1, x1 - x0), 0, 1);
    const taper = taperBot ? -Math.pow(Math.abs(u - 0.5) * 2, 1.5) * 24 : 0;
    return bot + taper + (fbm(x * 0.045, k * 3.7, seed + 37, 3) - 0.5) * (taperBot ? 28 : 14) + (vnoise(x * 0.16, k + 11, seed + 39) - 0.5) * 6;
  };
  const inside = (k: number, x: number, y: number): boolean => y >= T(k, x) && y <= B(k, x) && x >= L(k, y) && x <= R(k, y);
  const x0 = Math.min(...crags.map((k) => k[0])) - 28;
  const x1 = Math.max(...crags.map((k) => k[1])) + 28;
  const y0 = Math.min(...crags.map((k) => Math.min(k[2], k[3]))) - 28;
  const y1 = Math.max(...crags.map((k) => k[4])) + 24;

  rect(c, x0, y0, x1, y1, (X, Y, lx, ly) => {
    let k = -1;
    for (let i = crags.length - 1; i >= 0; i--) if (inside(i, lx, ly)) { k = i; break; }
    if (k < 0) return 0;
    const l = L(k, ly), r = R(k, ly), t = T(k, lx), b = B(k, lx);
    const w = Math.max(1, r - l), d = ly - t, u = (lx - l) / w;
    const z = crags[k]![6];

    // Organic feathered alpine moss/fern pockets strictly tucked along angled upper ledges (zero flat green bars!)
    const slope = Math.abs(T(k, lx + 3) - T(k, lx - 3)) / 6;
    const shelf = clamp(1 - slope * 0.75, 0, 1);
    const mossDepth = shelf * (2.5 + 7.5 * fbm(lx * 0.09, k * 5.1, seed + 41, 2));
    if (d < mossDepth && fbm(lx * 0.16, ly * 0.16 + k, seed + 43, 2) > 0.36) {
      const mt0 = clamp(0.18 + (d / Math.max(2, mossDepth)) * 0.58 + u * 0.24, 0.12, 0.96);
      return d < 2.2 && u < 0.58 ? tn(P.moss, clamp(0.46 + u * 0.32, 0.38, 0.88), X, Y, 0.22) : tn(P.pine, mt0, X, Y, 0.22);
    }

    // Stratified weathered karst face matching @water's opening/face.ts directly behind Prize Court
    const fo = karstFace(lx + k * 73, ly + k * 37, d, { bed: 64, col: 20, veg: 0.36, shade: dark + (1 - z) * 0.14 }, seed + 101 + k * 17, c.d);
    if (fo.mat === "moss") {
      return tn(P.pine, clamp(0.24 + fo.t * 0.62, 0.16, 0.94), X, Y, 0.20);
    }
    let val = fo.t;
    // Soft directional crag volume: sunlit fractured west rim, cool deep east cliff face, soft inter-crag cast shadow
    if (d < 4.5 && u < 0.72) val -= 0.14 * (1 - d / 4.5);
    if (u < 0.14) val -= 0.16 * (1 - u / 0.14);
    else if (u > 0.78) val += 0.20 * ((u - 0.78) / 0.22);
    // Feather lower rock contour naturally into the cliff's horizontal fracture shadow when taperBot is enabled
    if (taperBot && b - ly < 9) {
      val += (1 - (b - ly) / 9) * 0.18;
    }
    // Cast shadow where a nearer crag stands in front of this one (down and right, matching upper-left daylight)
    for (let j = k + 1; j < crags.length; j++) {
      if (inside(j, lx - 6, ly - 5)) { val = Math.max(val + 0.24, 0.74); break; }
    }
    // Crisp dark crevice strictly on shaded east flank (never a cartoon 1px black box outline!)
    if (r - lx < 1.2) val = Math.max(val + 0.22, 0.82);
    const ramp = fo.mat === "warm" && val < 0.44 ? P.stone : P.karst;
    return tn(ramp, clamp(val, 0.08, 0.94), X, Y, 0.16);
  });
}

export const buttress = definePainter<ButtressP>("court.buttress", {
  bounds(p) {
    if (p.kind === "pier") {
      return [-p.w / 2 - 1.0 * H, -0.9 * H, p.w / 2 + 1.0 * H, p.h + 0.56 * H];
    }
    return [-p.w / 2 - 0.5 * H, -0.9 * H, p.w / 2 + 0.5 * H, p.h + 0.24 * H];
  },
  paint(c, p) {
    const W = p.w / 2;
    if (p.kind === "pier") {
      const dy = p.dy ?? Math.round(0.14 * H);
      const GREEN_FOOT: Ramp = [P.karst[2]!, P.karst[3]!, P.karst[4]!, P.karst[5]!, P.karst[6]!, P.karst[7]!, P.pine[4]!];
      const F1 = 14 + 0.62 * H;
      const HEIGHTS = [0.2, 0.42, 0.24, 0.17, 0.36, 0.28, 0.46, 0.2];
      const rows: [number, number][] = [];
      for (let y = F1, k = 0; y < p.h + dy + H; k++) {
        const hh = Math.round((HEIGHTS[k % HEIGHTS.length]! + 0.06 * hash(k, 1, 23)) * H);
        rows.push([y - dy, y + hh - dy]);
        y += hh;
      }
      const t0 = F1 - dy - 4, len = Math.max(24, p.h - t0);
      const waterTables = [t0, t0 + Math.round(len * 0.34), t0 + Math.round(len * 0.66)];
      // continuous graceful outward batter (concave flared stone slope, widest at the cliff foot)
      const halfAt = (ly: number): number => {
        const t = clamp((ly - t0) / len, 0, 1);
        return W * 0.86 + (t ** 1.35) * 0.36 * H;
      };
      // Irregular rock-seated pier bottom contour so the masonry NEVER ends in a straight horizontal cut!
      const pierSeatAt = (lx: number): number => {
        const u = lx / Math.max(1, W + 0.45 * H);
        const step = Math.round((fbm(lx * 0.065, 2.1, p.seed + 51, 2) - 0.5) * 22)
          - Math.abs(u) * 18
          + (u > 0.15 ? 8 : -5);
        return p.h - 10 + step;
      };
      // east cast shadow slanting cleanly down the battered profile onto the weathered foundation ashlar
      // (textured with matching courses, mottling & karst-damp GREEN_FOOT so it never looks like a flat tan stripe!)
      const SH = 0.22 * H;
      const dampElev = (ly: number): number => clamp((ly - (p.h - 1.72 * H)) / (1.05 * H), 0, 1);
      rect(c, W * 0.7, t0 + 4, W + 0.48 * H + SH, p.h + 10, (X, Y, lx, ly) => {
        const half = halfAt(ly);
        const e = lx - half;
        const shBot = pierSeatAt(half) + 4 - e * 0.35 + (fbm(lx * 0.14, 7.1, p.seed + 53, 2) - 0.5) * 8;
        if (e < 0 || e > SH || ly < t0 + 6 + e * 0.8 || ly > shBot) return 0;
        let ri = 0;
        while (ri + 1 < rows.length && ly >= rows[ri]![1]) ri++;
        const inY = ly - rows[ri]![0];
        const joint = inY < 1.5;
        const mottle = (fbm(lx * 0.12, ly * 0.14, p.seed + 71, 2) - 0.5) * 0.18;
        const low = dampElev(ly);
        const vSh = (joint ? 0.26 : 0.46 + (hash(ri, Math.floor(lx / 36), p.seed + 9) - 0.5) * 0.18 + mottle) - (e > SH - 3 ? -0.06 : 0) - low * 0.12;
        if (low > 0.14 && fbm(lx * 0.065, ly * 0.09, p.seed + 73, 3) < low * 0.84) {
          return mt(GREEN_FOOT, vSh - 0.04, X, Y, 0.15, 1, 0.15);
        }
        return mt(M.stone, vSh, X, Y, 0.18, 1);
      });
      rect(c, -W - 0.52 * H, t0 - 2, W + 0.52 * H, p.h + 12, (X, Y, lx, ly) => {
        const half = halfAt(ly);
        // subtle arched corbel shoulder projecting west just under the top coping to tie into the stair arcade
        const corbelT = clamp((ly - t0) / (0.45 * H), 0, 1);
        const corbelW = ly >= t0 && ly < t0 + 0.45 * H ? (1 - corbelT) ** 1.6 * 0.16 * H : 0;
        const leftEdge = -half - corbelW;
        const seatY = pierSeatAt(lx);
        if (lx < leftEdge || lx > half || ly > seatY || ly < t0) return 0;
        const low = dampElev(ly);
        // sloped beveled water-table weatherings: richly weathered stone drip ledges harmonized with court.foundation
        for (const sy of waterTables) {
          const e = ly - sy;
          if (e >= 0 && e < 6.5) {
            if (e > 5.0) return mt(low > 0.45 ? GREEN_FOOT : M.stone, 0.30, X, Y, 0.2, 1);
            const wtMoss = sy > t0 && e < 2.8 && fbm(lx * 0.22, sy, p.seed + 13, 2) > (sy > t0 + len * 0.5 ? 0.44 : 0.52);
            if (wtMoss) return tn(P.pine, clamp(0.26 + e * 0.18, 0.18, 0.86), X, Y, 0.24);
            const wtChip = fbm(lx * 0.26, ly * 0.35, p.seed + 77, 2) > 0.72 ? -0.18 : 0;
            const wtRough = (fbm(lx * 0.15, ly * 0.2, p.seed + 79, 2) - 0.5) * 0.16;
            const wtVal = face(0.88, SIDE, lx < leftEdge + 3.5 ? -0.6 : lx > half - 3.5 ? 0.65 : 0, e < 2.2 ? -0.78 : -0.25) * (0.92 - e * 0.045) + wtRough + wtChip - low * 0.14;
            if (low > 0.25 && fbm(lx * 0.08, ly * 0.10, p.seed + 81, 2) < low * 0.78) {
              return mt(GREEN_FOOT, wtVal - 0.06, X, Y, 0.08, 1, 0.15);
            }
            return mt(M.stone, wtVal, X, Y, 0.08, 1);
          }
        }
        // subtle dark rainwater runoff streaks dripping beneath each water-table weathering ledge
        let wtDrip = 0;
        for (const sy of waterTables) {
          const dyW = ly - (sy + 6.5);
          if (dyW >= 0 && dyW < 28) {
            const streak = vnoise(lx * 0.16, sy * 0.07, p.seed + 83);
            if (streak > 0.48) wtDrip = Math.max(wtDrip, (1 - dyW / 28) * (streak - 0.48) * 0.42);
          }
        }
        // multi-block staggered ashlar courses aligned with court.foundation behind (2-3 blocks per course!)
        let ri = 0;
        while (ri + 1 < rows.length && ly >= rows[ri]![1]) ri++;
        const [r0, r1] = rows[ri]!;
        const inY = ly - r0;
        const bw = half > 42 ? (ri % 2 === 0 ? 34 : 42) : (ri % 2 === 0 ? 32 : 38);
        const shift = (ri % 2) * (bw * 0.48) + (hash(ri, 3, p.seed + 19) - 0.5) * 10;
        const bxPos = lx + shift + 200;
        const bi = Math.floor(bxPos / bw);
        const inX = ((bxPos % bw) + bw) % bw;
        const isVJoint = inX < 1.35 && lx > leftEdge + 5 && lx < half - 5;
        if (inY < 1.5 || isVJoint) {
          if ((low > 0.18 || wtDrip > 0.06) && fbm(lx * 0.20, ly * 0.20, p.seed + 3, 2) > 0.48) {
            return tn(P.pine, clamp(0.34 + low * 0.26, 0.24, 0.84), X, Y, 0.24);
          }
          return mt(low > 0.42 ? GREEN_FOOT : M.stone, 0.34 - low * 0.08, X, Y, 0.18, 1);
        }
        // hairline diagonal weathering fissures on occasional stone blocks (matches court-found.ts:408!)
        if (hash(bi, ri, p.seed + 85) > 0.80 && Math.abs(inX - bw * 0.52 - Math.sin(inY * 0.28) * 2.4 - inY * 0.24) < 0.85) {
          return mt(low > 0.35 ? GREEN_FOOT : M.stone, 0.26, X, Y, 0.2, 1);
        }
        // weathered sunlit battered west bevel vs shadowed east return face (chipped, never neon white!)
        const edgeChip = fbm(lx * 0.28, ly * 0.22, p.seed + 87, 2) > 0.72 ? -0.18 : 0;
        if (lx < leftEdge + 2.4) return mt(low > 0.52 ? GREEN_FOOT : M.stone, 0.88 + edgeChip - low * 0.12, X, Y, 0.04, 1);
        if (lx > half - 2.6) return mt(low > 0.42 ? GREEN_FOOT : M.stone, 0.36 - low * 0.08, X, Y, 0.2, 1);
        const nx = lx < leftEdge + 6 ? -0.78 : lx > half - 7 ? 0.86 : -0.12;
        const courseShift = (hash(ri, 7, p.seed + 13) - 0.5) * 0.14;
        const toneV = (hash(bi, ri, p.seed + 15) - 0.5) * 0.36 + courseShift;
        const rough = (fbm(lx * 0.11, ly * 0.13, p.seed + 43, 3) - 0.5) * 0.22;
        const chipped = fbm(lx * 0.28, ly * 0.28, p.seed + 17, 2) > 0.74 ? -0.16 : 0;
        const edge = inY < 2.8 ? 0.11 : inX < 3.0 ? 0.07 : bw - inX < 3.0 ? -0.08 : r1 - ly < 2.8 ? -0.08 : 0;
        const nearSeat = clamp((ly - (seatY - 52)) / 52, 0, 1);
        const baseDamp = low * 0.14 + nearSeat * 0.16 + wtDrip;
        // subtle moss strictly tucked along wet horizontal joints & lowest cliff footing (NEVER heavy green smear across mid-pier face!)
        const nearJoint = inY < 4.5 || r1 - ly < 3.5;
        if ((nearJoint && low > 0.25 && fbm(lx * 0.18, ly * 0.20, p.seed + 89, 2) > 0.66) || (ly > seatY - 22 && fbm(lx * 0.16, ly * 0.18, p.seed + 89, 2) > 0.62)) {
          return tn(P.pine, clamp(0.32 + low * 0.32, 0.22, 0.88), X, Y, 0.24);
        }
        const v0 = face(0.92, SIDE, nx, 0) * 0.80 + toneV + edge + rough + chipped - baseDamp;
        if ((low > 0.14 && fbm(lx * 0.06, ly * 0.09, p.seed + 57, 3) < low * 0.84) || (nearSeat > 0.20 && fbm(lx * 0.09, ly * 0.11, p.seed + 59, 2) < nearSeat * 0.82)) {
          return mt(GREEN_FOOT, v0 - low * 0.10, X, Y, 0.05, 1, 0.15);
        }
        return mt(M.stone, v0, X, Y, 0.08, 1, 0.14);
      });

      // Three asymmetric, organically tapered craggy karst shoulders surging up around the battered pier flanks
      // (taperBot = true + generous bounds => ZERO flat horizontal bottom cut, ZERO clipped side walls!)
      const RW = W + 0.45 * H, q = (n: number): number => Math.round(n * H);
      craggyKarst(c, [
        [-RW - q(0.24), q(0.06), p.h - q(0.48), p.h - q(0.22), p.h + q(0.34), 0.32, 0.62],
        [-q(0.20), RW + q(0.26), p.h - q(0.24), p.h - q(0.46), p.h + q(0.36), 0.68, 0.78],
        [-q(0.52), q(0.48), p.h - q(0.26), p.h - q(0.20), p.h + q(0.30), 0.46, 0.92],
      ], p.seed + 21, 0.10, true);

      // Irregular stepped weathered foundation rubble stones + dark mossy crevice seating stepping unevenly into karst
      const rubbleStones: [number, number, number, number, number][] = [
        [-RW + 2, -24, p.h - 46, p.h - 24, p.seed + 61],
        [-28, 6, p.h - 38, p.h - 18, p.seed + 63],
        [4, 34, p.h - 42, p.h - 22, p.seed + 65],
        [30, RW + 6, p.h - 48, p.h - 26, p.seed + 67],
      ];
      for (const [rx0, rx1, ry0, ry1, rsd] of rubbleStones) {
        rect(c, rx0 - 3, ry0 - 3, rx1 + 3, ry1 + 5, (X, Y, lx, ly) => {
          const wobL = rx0 + (vnoise(ly * 0.22, 1, rsd) - 0.5) * 4;
          const wobR = rx1 + (vnoise(ly * 0.22, 2, rsd) - 0.5) * 4;
          const wobT = ry0 + (vnoise(lx * 0.18, 3, rsd) - 0.5) * 4;
          const wobB = ry1 + (vnoise(lx * 0.18, 4, rsd) - 0.5) * 5;
          if (lx < wobL || lx > wobR || ly < wobT || ly > wobB) return 0;
          const inL = lx - wobL, inR = wobR - lx, inT = ly - wobT, inB = wobB - ly;
          if (inB < 1.6 || inR < 1.3) return P.karst[7]!;
          if (inT < 1.6 && fbm(lx * 0.26, ly * 0.26, rsd + 7, 2) > 0.44) return tn(P.pine, 0.30, X, Y, 0.22);
          const bev = inT < 2.8 ? 0.12 : inL < 2.4 ? 0.09 : inR < 2.6 ? -0.14 : -0.05;
          const rough = (fbm(lx * 0.16, ly * 0.16, rsd + 11, 2) - 0.5) * 0.18;
          const ramp = hash(rsd, 3, 19) > 0.38 ? GREEN_FOOT : M.stone;
          return mt(ramp, clamp(0.58 + bev + rough - (ly - ry0) * 0.010, 0.18, 0.90), X, Y, 0.12, 1);
        });
      }

      // Soft cast contact occlusion shadow + nestled dark-pine moss pockets right along the uneven rubble-to-karst seam
      rect(c, -RW - 14, p.h - 46, RW + 18, p.h + 6, (X, Y, lx, ly) => {
        const seamY = p.h - 24 + (fbm(lx * 0.08, 3.1, p.seed + 75, 2) - 0.5) * 16 - Math.abs(lx / Math.max(1, RW)) * 12;
        const d = ly - seamY;
        if (d < -3 || d > 12) return 0;
        const edgeFade = clamp(1 - Math.abs(lx) / (RW + 14), 0, 1);
        if (edgeFade < 0.08) return 0;
        const m = fbm(lx * 0.22, ly * 0.24, p.seed + 77, 2);
        if (d >= -2 && d < 6 && m > 0.46) {
          return tn(P.pine, clamp(0.22 + (d + 2) * 0.09, 0.14, 0.92), X, Y, 0.22);
        }
        if (d >= 1 && d < 10 && m > 0.30 && m < 0.56) {
          return tn(P.karst, clamp(0.76 + (d / 11) * 0.16, 0.68, 0.94), X, Y, 0.22);
        }
        return 0;
      });
      return;
    }
    // Natural multi-ribbed craggy Zhangjiajie karst spur cradling the Prow Stair's rocky cut (matches opening/face.ts!)
    const q = (n: number): number => Math.round(n * H * (p.w / (1.9 * H)));
    const crags: Crag[] = [
      [q(-0.42), q(0.36), q(0.16), q(0.34), q(1.25), 0.36, 0.52],
      [q(-0.92), q(-0.18), q(0.56), q(0.40), q(1.75), 0.58, 0.64],
      [q(0.14), q(0.86), q(0.54), q(0.76), q(1.92), 0.34, 0.68],
      [q(-0.98), q(0.16), q(0.96), q(1.16), p.h + 10, 0.42, 0.80],
      [q(-0.08), q(0.96), q(1.20), q(1.02), p.h + 10, 0.64, 0.90],
    ];
    craggyKarst(c, crags, p.seed, 0.08);
    // Subtle windswept alpine grass tufts nestled organically into two angled rock clefts
    for (const [k, fx] of [[0, 0.42], [2, 0.38]] as const) {
      const [a0, a1, tL, tR] = crags[k]!;
      const cx = a0 + (a1 - a0) * fx;
      const top = tL + (tR - tL) * fx - 4;
      rect(c, cx - 7, top - 8, cx + 7, top + 2, (X, Y, lx, ly) => {
        const dx = lx - cx;
        const blades = Math.sin(dx * 1.35 + k) > 0.05;
        const h2 = 6.5 - Math.abs(dx) * 0.72 + (fbm(lx * 0.55, 3, p.seed + k, 2) - 0.5) * 3.5;
        if (!blades || top - ly > h2 || Math.abs(dx) > 6.5) return 0;
        return tn(P.pine, clamp(0.16 + ((ly - (top - h2)) / 8) * 0.52 + (dx > 0 ? 0.14 : 0), 0.10, 0.92), X, Y, 0.22);
      });
    }
  },
});

// ---------------------------------------------------------------------------
// The Prow Leap: a weathered plank out past the rail on two brackets braced to the foundation
// ---------------------------------------------------------------------------
export const leap = definePainter<{ w: number }>("court.leap", {
  bounds(p) {
    return [-0.6 * H, -8, p.w + 8, 0.95 * H];
  },
  paint(c, p) {
    // Round 73 (W-HUNT-73-08): Crafted cantilevered cedar & bronze temple diving platform with double-timber
    // decking, carved end fascia, iron bolt straps, cross-tie beam & recessed carved granite corbel pockets!
    // 1. Structural lower stringer beam + cross-tie brace under the cantilevered deck
    rect(c, 0, 5, p.w - 4, 12, (X, Y, lx, ly) => {
      if (ly > 10.8 || lx > p.w - 5.2) return P.umber[5]!;
      const g = grain(lx, ly, 11, false) * 0.16;
      const shade = ly < 6.4 ? -0.18 : 0;
      return mt(M.wood, clamp(0.56 + shade + g - (lx / p.w) * 0.08, 0.18, 0.86), X, Y, 0.06, 1);
    });
    // 2. Heavy weathered cedar deck planks with individual board joints, sunlit bevel & forged bronze end cap
    rect(c, -2, -3.5, p.w + 2, 6, (X, Y, lx, ly) => {
      const end = lx > p.w - 6;
      const plankJoint = ((lx + 12) % 34 + 34) % 34 < 1.3;
      if (ly < -2.6) return lx > p.w - 6 ? P.bronze[1]! : P.timber[1]!;
      if (ly > 4.8 || lx > p.w + 0.8) return P.umber[5]!;
      if (end) {
        // Forged bronze end-band with twin rivets
        if (lx < p.w - 4.8) return P.umber[5]!;
        const rivet = Math.abs(lx - (p.w - 2)) < 1.2 && Math.abs(ly - 1) < 1.2;
        return rivet ? P.gold[1]! : mt(M.bronze, clamp(0.76 - (ly + 3) * 0.06, 0.25, 0.94), X, Y, 0.08, 1);
      }
      const nail = plankJoint && Math.abs(ly - 1.5) < 1.3;
      if (nail) return P.ink[1]!;
      return mt(M.wood, face(0.92, SIDE, 0, ly < 0 ? -0.85 : 0.25) * (plankJoint ? 0.56 : 0.94) + grain(lx, ly, 9, false) * 0.16 - (lx / p.w) * 0.08, X, Y, 0.04, 1);
    });
    // 3. Twin braced diagonal timber knee-struts with carved granite wall corbels & bolted bronze collar shoes
    for (const bx of [p.w * 0.22, p.w * 0.52]) {
      const sx = bx - 0.42 * H, sy = 10 + 0.64 * H;
      // Stepped carved granite wall corbel block housing the strut heel
      rect(c, sx - 8, sy - 7, sx + 8, sy + 9, (X, Y, lx, ly) => {
        const v = (ly - (sy - 7)) / 16;
        const hw = v > 0.65 ? 8 - (v - 0.65) * 9 : 8;
        if (Math.abs(lx - sx) > hw) return 0;
        if (Math.abs(lx - sx) > hw - 1.3 || v > 0.90) return P.karst[8]!;
        if (v < 0.14) return P.stone[1]!;
        const rough = (fbm(lx * 0.3, ly * 0.3, 41, 2) - 0.5) * 0.16;
        return mt(M.stone, clamp(0.72 - ((lx - sx) / 8) * 0.22 - v * 0.18 + rough, 0.20, 0.92), X, Y, 0.08, 1, 0.10);
      });
      // Chamfered diagonal cedar knee-brace with sunlit upper arris & shaded underside
      for (let t = 0; t <= 1; t += 0.012) {
        const x = bx - t * 0.42 * H, y = 10 + t * 0.64 * H;
        rect(c, x - 4.2, y - 3.0, x + 4.2, y + 3.0, (X, Y, lx, ly) => {
          const dPerp = ((lx - x) * 0.64 + (ly - y) * 0.42) / 0.765;
          if (Math.abs(dPerp) > 3.2) return 0;
          if (dPerp > 2.0) return P.umber[5]!;
          const lit = dPerp < -1.2 ? 0.16 : -dPerp * 0.08;
          return mt(M.wood, clamp(0.68 + lit + grain(lx, ly, 13, false) * 0.14, 0.22, 0.90), X, Y, 0.08, 1);
        });
      }
      // Forged bronze bracket shoe bolting knee-brace to deck stringer (with gold bolt head!)
      rect(c, bx - 6, 6, bx + 6, 15, (X, Y, lx, ly) => {
        if (Math.abs(lx - bx) > 5 || ly > 14 || ly < 6.8) return P.umber[5]!;
        if (Math.abs(lx - bx) < 1.3 && Math.abs(ly - 10.5) < 1.3) return P.gold[1]!;
        return mt(M.bronze, clamp(0.72 - ((lx - bx) / 6) * 0.24 - (ly - 6) * 0.04, 0.22, 0.92), X, Y, 0.08, 1);
      });
    }
  },
});

/** Prayer flags on a wind-breathing line slung cleanly between the root mast and a shorter mast anchored at the leap plank's tip (8 frames, Round 36 P16). */
export const flags = definePainter<{ w: number; h: number; n: number; frame?: number }>("court.flags", {
  bounds(p) {
    return [-10, -p.h - 14, p.w + 26, 4];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const ph = (f / 8) * Math.PI * 2;
    const xEnd = p.w * 0.86;
    const hEnd = Math.round(p.h * 0.56);
    // Round 83 (W-HUNT-83-04): Aged dark-cedar & antique-bronze temple prayer masts harmonizing with NB3
    // `court-leap-deck` (replacing bright tomato-red poles) + carved stepped bronze collars & lotus finials!
    for (const [mx, mh, baseR, shaftR] of [[0, p.h, 6.2, 3.8], [xEnd, hEnd, 5.2, 3.2]] as const) {
      lathe(c, mx, -mh, 0, (ly) => {
        if (ly > -7) return baseR;
        if (ly > -14) return baseR * 0.78;
        if (Math.abs(ly + mh * 0.48) < 3.5) return shaftR + 0.9;
        return shaftR;
      }, (X, Y, u, _lx, ly) => {
        if (Math.abs(u) > 0.84) return P.umber[5]!;
        if (ly > -14 || Math.abs(ly + mh * 0.48) < 3.5) {
          return mt(M.bronze, cyl(0.86, u, SIDE, 0.24), X, Y, 0.08, 1);
        }
        return mt(M.wood, cyl(0.76, u, SIDE, 0.20) + grain(_lx, ly, 43) * 0.08, X, Y, 0.12, 1);
      });
      // Sculpted tiered lotus gold finial cap
      lathe(c, mx, -mh - 9, -mh, (ly) => {
        const vt = (-mh - ly) / 9; // 0 bottom .. 1 tip
        return vt < 0.25 ? shaftR + 1.4 : Math.max(1.2, (shaftR + 0.8) * Math.sin(vt * Math.PI));
      }, (X, Y, u) => mt(M.gold, cyl(0.88, u, SIDE), X, Y, 0.08, 1));
    }

    // Twin aged-oxblood & antique-gold brocade masthead streamers whipping eastward off both mast finials
    // Round 84 (W-HUNT-84-05): Weathered imperial Song silk pennant ramps (deep oxblood, aged celadon-pine,
    // burnished bronze-gold, deep slate-indigo — retires bright primary toy colors to match NB3 court banners!)
    const FLAG_CRIMSON: Ramp = [P.red[3]!, P.red[4]!, P.red[5]!, P.umber[3]!, P.umber[5]!];
    const FLAG_JADE: Ramp = [P.pine[2]!, P.pine[3]!, P.pine[4]!, P.dusk[4]!, P.dusk[6]!];
    const FLAG_GOLD: Ramp = [P.gold[2]!, P.bronze[1]!, P.bronze[2]!, P.bronze[3]!, P.umber[4]!];
    const FLAG_INDIGO: Ramp = [P.dusk[2]!, P.dusk[3]!, P.dusk[4]!, P.dusk[5]!, P.ink[1]!];
    for (const [si, mx, my, sLen] of [[0, 2, -p.h + 1, 22], [1, xEnd + 2, -hEnd + 1, 18]] as const) {
      const sPh = ph + si * 1.5;
      rect(c, mx, my - 7, mx + sLen + 2, my + 9, (X, Y, lx, ly) => {
        const u = (lx - mx) / sLen;
        if (u < 0 || u > 1) return 0;
        const cy = my + Math.sin(u * 5.2 - sPh) * (2.6 * u + 0.6) + u * 1.1;
        const hw = Math.max(0.9, 2.6 * (1 - u * 0.55));
        const dy = ly - cy;
        if (Math.abs(dy) > hw + 0.8) return 0;
        if (Math.abs(dy) > hw - 0.1 || u > 0.94) return P.umber[5]!;
        if (u < 0.18) return P.gold[0]!;
        return mt(si === 0 ? FLAG_CRIMSON : FLAG_GOLD, 0.88 - Math.cos(u * 5.2 - sPh) * 0.18 - (dy > 0 ? 0.16 : 0), X, Y, 0.06, 0.92);
      });
    }

    // Braided bronze-and-umber catenary halyard line (both mast tie-points stay 100% locked!)
    const y0 = -p.h + 6, y1 = -hEnd + 6;
    const lineY = (t: number): number => {
      const env = Math.sin(t * Math.PI);
      return y0 + (y1 - y0) * t + env * (14 + Math.sin(ph - t * 2.6) * 3.4);
    };
    const cols: Ramp[] = [FLAG_CRIMSON, FLAG_GOLD, FLAG_JADE, FLAG_CRIMSON, FLAG_INDIGO];
    const n = Math.ceil(xEnd * c.d);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = t * xEnd, y = lineY(t);
      const X = Math.round(c.X(x)), Y = Math.round(c.Y(y));
      c.buf.set(X, Y, (i % 5 === 0) ? P.bronze[2]! : P.umber[3]!);
      c.buf.set(X, Y + 1, P.umber[5]!);
    }

    // Round 76 (W-HUNT-76-05C): Refined imperial woven-silk ceremonial pennants with gold-piped borders,
    // woven diamond-cloud brocade emblems, graceful billowing cloth folds, gilded tie rings & corner tassels!
    const count = Math.max(5, p.n);
    for (let k = 0; k < count; k++) {
      const t = (k + 0.55) / (count + 0.1);
      const x = t * xEnd, y = lineY(t);
      const ramp = cols[k % cols.length]!;
      const isGold = ramp === FLAG_GOLD;
      const kPh = ph - k * 0.85;
      const fw = 13, fh = 19;
      // Forged brass attachment ring securing each pennant to the halyard
      c.buf.set(Math.round(c.X(x)), Math.round(c.Y(y - 1)), P.gold[0]!);
      c.buf.set(Math.round(c.X(x)), Math.round(c.Y(y)), P.gold[1]!);
      rect(c, x - 7, y + 1, x + fw + 9, y + fh + 5, (X, Y, lx, ly) => {
        const v = (ly - (y + 1)) / fh;
        if (v < 0 || v > 1.18) return 0;
        const wind = Math.sin(v * 4.2 - kPh) * (3.4 * v) + v * v * (2.6 + Math.sin(kPh) * 1.6);
        const u = (lx - (x - 4.5 + wind)) / fw;
        if (u < 0 || u > 1) return 0;
        // Delicate silk tip tassels hanging from both lower swallowtail points (v: 1.0..1.18)
        if (v > 1.0) {
          const onLeftTip = Math.abs(u - 0.14) < 0.09;
          const onRightTip = Math.abs(u - 0.86) < 0.09;
          if (!onLeftTip && !onRightTip) return 0;
          return v < 1.06 ? P.gold[1]! : (isGold ? P.red[3]! : P.gold[2]!);
        }
        // Crisp swallowtail notch at bottom of each silk pennant
        const notch = v > 0.76 ? (v - 0.76) * 3.8 : 0;
        const centerDist = Math.abs(u - 0.5) * 2;
        if (notch > 0 && centerDist < notch) return 0;
        // Crisp 1px dark lacquer outer contour & swallowtail notch outline
        const nearNotch = notch > 0 && centerDist < notch + 0.16;
        if (u < 0.08 || u > 0.92 || v < 0.06 || nearNotch || (v > 0.94 && centerDist >= notch)) return P.umber[5]!;
        // Gold-piped silk brocade top header & side borders (oxblood trim on gold pennants)
        if (v < 0.16 || u < 0.17 || u > 0.83) {
          return isGold ? (u < 0.5 ? P.red[3]! : P.red[5]!) : (u < 0.5 ? P.bronze[1]! : P.bronze[3]!);
        }
        // Woven central diamond-cloud brocade motif
        const emblem = Math.abs(u - 0.5) * 2.4 + Math.abs(v - 0.44) * 2.6;
        if (emblem < 0.42 && emblem > 0.16) {
          return isGold ? P.red[4]! : P.gold[2]!;
        }
        const fold = Math.cos(v * 4.2 - kPh + u * 1.6) * 0.22;
        return mt(ramp, clamp(0.74 - fold - u * 0.16 - v * 0.10, 0.18, 0.88), X, Y, 0.08, 0.86);
      });
    }
  },
});

// ---------------------------------------------------------------------------
// The spectators' tiers (P3), under the stands sprite's paper spectators (tiers: false): stone
// steps rising behind the arena, a vermilion rail on each, lacquer posts carrying the lantern
// strings, the whole on a masonry base that runs down behind the floor. Geometry matches the
// stands painter (rows 34 px apart, inset 26 per row, first row 20 px up).
// ---------------------------------------------------------------------------
export interface TiersP {
  w: number;
  rows: number;
  /** Skip static festoon lantern strings so live swaying `court.tierstrings` replaces them with zero doubles (Round 37 P17). */
  noStrings?: boolean;
  /** Round 71 (W-HUNT-71-01): Skip procedural concrete bleachers when replaced by 4-frame NB3 `court-imperial-stands` sprite. */
  artReplaced?: boolean;
}

export const tiers = definePainter<TiersP>("court.tiers", {
  bounds(p) {
    return [-p.w / 2 - 10, -p.rows * 34 - 80, p.w / 2 + 10, 18];
  },
  paint(c, p) {
    if (p.artReplaced) return;
    const hw = p.w / 2;
    const WARM_TIER: Ramp = [P.stone[0]!, P.stone[1]!, P.stone[2]!, P.stone[3]!, P.stone[4]!, P.karst[6]!, P.karst[7]!];
    const COOL_TIER: Ramp = [P.karst[1]!, P.karst[2]!, P.karst[3]!, P.karst[4]!, P.karst[5]!, P.karst[6]!, P.karst[7]!];
    // compact weathered stone plinth ending cleanly at y = +4 (seated behind the Prize Court podium, NEVER jutting past the cliff!)
    rect(c, -hw, -20, hw, 6, (X, Y, lx, ly) => {
      const taper = ly > -4 ? (ly + 4) * 1.2 : 0;
      if (Math.abs(lx) > hw - taper) return 0;
      if (Math.abs(lx) > hw - taper - 1.5 || ly > 4.4) return P.karst[7]!;
      const course = Math.floor((ly + 20) / 12);
      const inY = (((ly + 20) % 12) + 12) % 12;
      const bw = 42;
      const bi = Math.floor((lx + (course % 2) * 21) / bw);
      const inX = ((((lx + (course % 2) * 21) % bw) + bw) % bw);
      if (inY < 1.2 || inX < 1.2) return P.karst[6]!;
      const bt = (hash(bi, course, 411) - 0.5) * 0.16;
      const ramp = hash(bi, course, 413) > 0.45 ? WARM_TIER : COOL_TIER;
      return mt(ramp, clamp(0.56 + bt + (inY < 2.2 ? 0.08 : 0) - (ly > -2 ? 0.08 : 0), 0.22, 0.88), X, Y, 0.12, 1, 0.10);
    });
    for (let r = p.rows - 1; r >= 0; r--) {
      const top = -r * 34 - 20, inset = r * 26;
      const x0 = -hw + inset, x1 = hw - inset;
      // weathered stepped warm-limestone & cool-karst bleacher risers (ZERO flat 4x4 grey Bayer static!)
      rect(c, x0, top, x1, top + 34, (X, Y, lx, ly) => {
        if (ly < top + 2.6) return mt(WARM_TIER, 0.84, X, Y, 0.08, 1, 0.10); // crisp sunlit upper bench nosing
        if (ly < top + 4.0) return P.karst[6]!;
        const bw = 46;
        const bi = Math.floor((lx - x0 + r * 17) / bw);
        const k = (((lx - x0 + r * 17) % bw) + bw) % bw;
        if (k < 1.3) return P.karst[6]!;
        const bt = (hash(bi, r, 419) - 0.5) * 0.18;
        const ramp = hash(bi, r, 421) > 0.46 ? WARM_TIER : COOL_TIER;
        const vShade = ((ly - top) / 34) * 0.14;
        return mt(ramp, clamp(0.62 + bt - vShade + (k < 2.6 ? 0.06 : 0), 0.24, 0.88), X, Y, 0.12, 1, 0.10);
      });
      // carved aged oxblood-and-timber tier railing with crisp posts
      rect(c, x0, top - 9, x1, top - 1, (X, Y, lx, ly) => {
        const k = (((lx - x0) % 46) + 46) % 46;
        if (k < 3) return mt(M.verm, face(0.88, SIDE, -0.5, 0) * 0.72, X, Y, 0.24, 1, 0.10);
        if (ly < top - 6.8) return mt(M.verm, face(0.88, SIDE, 0, -0.8) * 0.80, X, Y, 0.22, 1, 0.10);
        if (Math.abs(ly - (top - 3.5)) < 0.8) return P.umber[4]!;
        return 0;
      });
      // sculpted stepped masonry end-buttress corner piers capping both flanks of each tier cleanly (zero raw cut edges!)
      for (const sx of [x0, x1 - 12]) {
        const isEast = sx > 0;
        rect(c, sx - 1, top - 11, sx + 13, top + 34, (X, Y, lx, ly) => {
          const d = lx - sx;
          if (ly < top - 5) {
            // carved stepped lotus-cap finial atop each tier's end newel pier
            const u = (d - 6) / 6;
            const v = (ly - (top - 11)) / 6;
            const wCap = v < 0.35 ? 0.32 + v * 1.1 : 0.92;
            if (Math.abs(u) > wCap) return 0;
            if (Math.abs(u) > wCap - 0.18 || v < 0.16) return P.karst[7]!;
            return mt(WARM_TIER, face(0.92, SIDE, u < 0 ? -0.6 : 0.6, -0.7) * 0.84, X, Y, 0.08, 1, 0.10);
          }
          if (d < 0 || d > 12) return 0;
          if (d < 1.2 || d > 10.8 || ly < top - 3.8) return P.karst[7]!;
          const cJoint = Math.abs(((ly - top) % 14 + 14) % 14) < 1.2;
          if (cJoint) return P.karst[6]!;
          const lit = d < 4.2 ? -0.7 : d > 8.2 ? 0.75 : (isEast ? 0.2 : -0.15);
          return mt(WARM_TIER, face(0.9, SIDE, lit, ly < top - 1 ? -0.5 : 0) * 0.72, X, Y, 0.14, 1, 0.10);
        });
      }
    }
    // lacquer posts carrying the lantern strings, and the strings themselves sagging between (skipped when live `court.tierstrings` owns them!)
    const ptop = -p.rows * 34 - 60;
    const posts = [-hw + 4, -hw / 3, hw / 3, hw - 4];
    for (const px of posts) lathe(c, px, ptop, -20, () => 2.2, (X, Y, u) => mt(M.lacqDay, cyl(0.9, u, SIDE, 0.2), X, Y, 0.05, 1));
    if (!p.noStrings) {
      for (let i = 0; i + 1 < posts.length; i++) {
        const a = posts[i]!, b = posts[i + 1]!;
        const n = Math.ceil((b - a) * c.d);
        for (let k = 0; k <= n; k++) {
          const t = k / n;
          const x = a + (b - a) * t, y = ptop + 4 + 14 * Math.sin(t * Math.PI);
          c.buf.set(Math.round(c.X(x)), Math.round(c.Y(y)), P.umber[3]!);
        }
        for (let k = 1; k < 7; k++) {
          const t = k / 7;
          const x = a + (b - a) * t, y = ptop + 4 + 14 * Math.sin(t * Math.PI);
          rect(c, x - 4, y + 2, x + 4, y + 12, (X, Y, lx, ly) => {
            const q = Math.hypot((lx - x) / 4, (ly - y - 7) / 5);
            return q > 1 ? 0 : mt(k % 3 === 0 ? M.stone : M.verm, face(0.9, SIDE, (lx - x) / 4, (ly - y - 7) / 5) * 0.86, X, Y, 0.2, 1);
          });
        }
      }
    }
    // Round 29 Directive 3: Layered cool atmospheric depth recession across all 3 back bleacher tiers
    // so the P3 grandstand steps back cleanly behind the crisp foreground ring, giant Bao & gong tower!
    tint(c, -hw - 10, -p.rows * 34 - 80, hw + 10, 6, (_X, _Y, _lx, ly) => {
      if (ly < -88) return TIER_FAR;
      if (ly < -20) return HAZE1;
      return TIER_BASE;
    });
  },
});

/**
 * Live 8-frame Prize Court P3 grandstand parapet festoon lantern strings (Round 37 P17):
 * wind-breathing catenary garlands locked 1:1 to all 4 lacquer posts with 18 gently swaying
 * crimson & warm-ivory round festoon lanterns, tiny fluttering tassels & matching P3 atmospheric haze!
 */
export const tierStrings = definePainter<TiersP & { frame?: number }>("court.tierstrings", {
  bounds(p) {
    const ptop = -p.rows * 34 - 60;
    return [-p.w / 2 - 8, ptop - 2, p.w / 2 + 8, ptop + 42];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const ph = (f / 8) * Math.PI * 2;
    const hw = p.w / 2;
    const ptop = -p.rows * 34 - 60;
    const posts = [-hw + 4, -hw / 3, hw / 3, hw - 4];
    for (let i = 0; i + 1 < posts.length; i++) {
      const a = posts[i]!, b = posts[i + 1]!;
      const sPh = ph + i * 1.15;
      const yAt = (t: number): number => ptop + 4 + Math.sin(t * Math.PI) * (14 + Math.sin(sPh - t * 2.2) * 2.6);
      const n = Math.ceil((b - a) * c.d);
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const x = a + (b - a) * t, y = yAt(t);
        c.buf.set(Math.round(c.X(x)), Math.round(c.Y(y)), P.umber[3]!);
      }
      for (let k = 1; k < 7; k++) {
        const t = k / 7;
        const ax = a + (b - a) * t, ay = yAt(t);
        const lPh = sPh + k * 0.95;
        const sway = Math.sin(lPh) * 2.2;
        const cx = ax + sway * 0.7;
        const isPaper = k % 3 === 0;
        // Pivoting tiny hanging cord
        c.buf.set(Math.round(c.X(ax)), Math.round(c.Y(ay + 1)), P.umber[4]!);
        c.buf.set(Math.round(c.X((ax + cx) * 0.5)), Math.round(c.Y(ay + 2)), P.umber[4]!);
        // Gently swaying festoon lantern globe with subtle breathing sheen
        const pulse = 0.5 + 0.5 * Math.sin(lPh * 2);
        rect(c, cx - 4.5, ay + 2, cx + 4.5, ay + 12.5, (X, Y, lx, ly) => {
          const dx = (lx - cx) / 4.2, dy = (ly - (ay + 7.2)) / 5.0;
          const q = Math.hypot(dx, dy);
          if (q > 1) return 0;
          if (Math.abs(dy) > 0.78) return P.umber[5]!;
          if (q < 0.34 && pulse > 0.42) return isPaper ? P.paper[0]! : P.ember[1]!;
          return mt(isPaper ? M.stone : M.verm, face(0.92, SIDE, dx, dy) * (0.84 + pulse * 0.08), X, Y, 0.18, 1);
        });
        // Tiny fluttering crimson silk tassel beneath each festoon lantern
        const tx = cx + sway * 1.15;
        c.buf.set(Math.round(c.X(cx)), Math.round(c.Y(ay + 13)), P.gold[2]!);
        c.buf.set(Math.round(c.X((cx + tx) * 0.5)), Math.round(c.Y(ay + 14)), P.red[3]!);
        c.buf.set(Math.round(c.X(tx)), Math.round(c.Y(ay + 15)), P.red[4]!);
      }
    }
    // Match P3 bleacher upper atmospheric haze so live festoons blend 1:1 into court.tiers!
    tint(c, -hw - 6, ptop - 2, hw + 6, ptop + 40, () => TIER_FAR);
  },
});

/**
 * Live 8-frame recessed Prize Court 3-tier bleacher spectator micro-motion (Round 44 P24):
 * staggered waving crimson/gold folding fans, fluttering festival pennants on slender bamboo poles,
 * and gently bobbing oiled-paper parasols across all 3 tiers — tinted with exact progressive
 * `TIER_BASE` / `HAZE1` / `TIER_FAR` atmospheric recession so the crowd stays softly behind the duel!
 */
export const tierCrowdLife = definePainter<TiersP & { frame?: number }>("court.tiercrowd", {
  bounds(p) {
    const rows = p.rows ?? 3;
    return [-p.w / 2 - 12, -rows * 34 - 58, p.w / 2 + 12, -16];
  },
  paint(c, p) {
    const f = (p.frame ?? 0) % 8;
    const ph = (f / 8) * Math.PI * 2;
    const rows = p.rows ?? 3;
    const hw = p.w / 2;

    for (let r = rows - 1; r >= 0; r--) {
      const top = -r * 34 - 20;
      const inset = r * 26;
      const x0 = -hw + inset + 26;
      const x1 = hw - inset - 26;
      const span = Math.max(40, x1 - x0);
      const count = r === 0 ? 11 : r === 1 ? 9 : 7;

      for (let i = 0; i < count; i++) {
        const u = (i + 0.5) / count;
        const jit = (hash(i, r * 17 + 3, 911) - 0.5) * (span / count) * 0.52;
        const gx = x0 + u * span + jit;
        const gy = top - 16 - (hash(i, r * 17 + 7, 911) * 3);
        const phase = ph + hash(i, r * 17 + 11, 911) * Math.PI * 2;
        const kind = (i + r) % 4; // 0,2: folding fan; 1: pennant; 3: bobbing parasol (rows 0-1) or fan
        const bobBody = Math.sin(phase) * 0.7;
        const robeRamp: Ramp = i % 3 === 0 ? P.blue : i % 3 === 1 ? P.timber : P.earth;

        // Grounded recessed spectator head & shoulders seated cleanly behind the bleacher rail (`y = gy..top - 8`)
        // so ZERO waving fans, pennants, or parasols ever float in midair over an empty seat!
        rect(c, gx - 4.2, gy - 2 + bobBody, gx + 4.2, top - 8, (X, Y, lx, ly) => {
          const t = (ly - (gy - 2 + bobBody)) / Math.max(1, (top - 8) - (gy - 2 + bobBody));
          const hwBody = 3.1 + t * 1.1;
          const dx = lx - gx;
          if (Math.abs(dx) > hwBody) return 0;
          return tn(robeRamp, dx < 0 ? 0.28 : 0.58, X, Y, 0.2);
        });
        // Spectator head & hair bun/straw hat
        rect(c, gx - 2.6, gy - 6.8 + bobBody, gx + 2.6, gy - 1.6 + bobBody, (X, Y, lx, ly) => {
          const dx = (lx - gx) / 2.4, dy = (ly - (gy - 4.2 + bobBody)) / 2.5;
          if (dx * dx + dy * dy > 1) return 0;
          return dy < -0.2 ? P.ink[1]! : tn(P.skin, dx < 0 ? 0.20 : 0.48, X, Y, 0);
        });

        if (kind === 3 && r < 2) {
          // Gently bobbing & tilting oiled-paper festival parasol held cleanly by the spectator below
          const bob = Math.sin(phase) * 1.4;
          const tilt = Math.cos(phase) * 1.3;
          const px = gx + 2.5 + tilt * 0.6;
          const py = gy - 11 + bob;
          const pr: Ramp = i % 2 === 0 ? M.verm : P.blue;
          // slender bamboo shaft descending into spectator's hand
          rect(c, px - 0.5, py, px + 0.6, gy + 4, () => P.umber[4]!);
          // curved ribbed parasol canopy
          rect(c, px - 8.5, py - 2, px + 8.5, py + 4, (X, Y, lx, ly) => {
            const uu = (lx - px) / 8.5;
            if (Math.abs(uu) > 1) return 0;
            const crown = py - 1.5 + uu * uu * 4.2 + uu * tilt * 0.55;
            if (ly < crown || ly > py + 3.2 + uu * tilt * 0.45) return 0;
            const rib = Math.abs((((uu * 2.5) % 1) + 1) % 1 - 0.5) < 0.09;
            return tn(pr, clamp((uu < -0.15 ? 0.14 : uu < 0.45 ? 0.34 : 0.56) + (rib ? 0.18 : 0), 0, 1), X, Y, 0.2);
          });
        } else if (kind === 1) {
          // Slender bamboo pole held in spectator's hand + briskly fluttering crimson/gold triangular festival pennant
          const sway = Math.sin(phase) * 1.5;
          const topY = gy - 14 + Math.cos(phase) * 0.8;
          const poleX = gx - 3.2 + sway * 0.45;
          rect(c, poleX - 0.5, topY, poleX + 0.6, gy + 3, () => P.umber[4]!);
          const isGold = (i + r) % 2 === 0;
          const len = 10.5;
          rect(c, poleX, topY - 3, poleX + len + 2, topY + 9, (X, Y, lx, ly) => {
            const t = (lx - poleX) / len;
            if (t < 0 || t > 1) return 0;
            const wave = Math.sin(phase - t * 3.8) * (1.8 * t);
            const mid = topY + 2.8 + wave;
            const half = 3.1 * (1 - t * 0.85);
            if (Math.abs(ly - mid) > half) return 0;
            return tn(isGold ? M.gold : M.verm, t < 0.45 ? 0.24 : 0.52, X, Y, 0.2);
          });
        } else {
          // Raised spectator arm & staggered waving crimson or gold pleated silk folding fan arcing softly above shoulder
          const ang = Math.sin(phase) * 0.52;
          const fx = gx + 3.8 + Math.sin(phase) * 1.8;
          const fy = gy - 5.2 - Math.abs(Math.sin(phase)) * 1.4;
          // Raised sleeve connecting shoulder to fan pivot
          rect(c, Math.min(gx + 1.5, fx) - 0.8, Math.min(gy - 1, fy + 1), Math.max(gx + 1.5, fx) + 0.8, gy + 1.5, (X, Y, lx, ly) => {
            const t = clamp((ly - (fy + 1)) / Math.max(1, (gy + 1) - (fy + 1)), 0, 1);
            const ax = fx + (gx + 1.5 - fx) * t;
            return Math.abs(lx - ax) < 1.15 ? tn(robeRamp, 0.42, X, Y, 0) : 0;
          });
          const isRed = (i + r) % 3 !== 0;
          rect(c, fx - 5.5, fy - 5.5, fx + 5.5, fy + 2.5, (X, Y, lx, ly) => {
            const dx = lx - fx, dy = ly - (fy + 1.5);
            const dist = Math.hypot(dx, dy);
            if (dist < 1.3 || dist > 5.0 || dy > 0.4) return 0;
            const a = Math.atan2(dx, -dy) - ang;
            if (Math.abs(a) > 0.86) return 0;
            if (dist < 2.1) return P.umber[4]!; // dark bamboo fan ribs at pivot
            const pleat = Math.abs(Math.sin(a * 6.5)) < 0.22 ? 0.18 : 0;
            return tn(isRed ? M.verm : M.gold, clamp((dx < 0 ? 0.18 : 0.42) + pleat, 0, 1), X, Y, 0.18);
          });
        }
      }

      // Exact progressive P3 atmospheric haze matching `court.crowd` & `court.tiers`
      const lutRow = r >= 2 ? TIER_FAR : r === 1 ? HAZE1 : TIER_BASE;
      tint(c, -hw - 8, top - 44, hw + 8, top + 2, () => lutRow);
    }
  },
});
const HAZE1 = lut("haze", 1);
const TIER_BASE = lut("day", 1);
const TIER_FAR = chain2(HAZE1, TIER_BASE);
