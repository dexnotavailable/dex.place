// Kagami's spring: the lake drains through the karst and bursts out of the plateau's cliff below
// it, a white fall pouring from a dark cave mouth down the face into the valley's mist (karst
// springs come out of cliffs like this). It gives the wide frames a bright vertical under the
// lake and says where the water goes.
//
// The mouth: a ragged dark hollow in the rock, mossy at its lip, wet streaks under it. The fall:
// it leaves the mouth with a little arc, a bright core broken by flow streaks, a cool shaded
// right edge, widening and fraying as it drops, then a dithered column of spray where it meets
// the mist. `frame` (0..3) moves the streaks for the flow; frame -1 paints the static plate.
// Anchor: the mouth's lip (where the water leaves the rock).

import { definePainter } from "../../painter.ts";
import { P } from "../../palette.ts";
import { clamp, fbm, hash1, vnoise1 } from "../../raster.ts";

export interface SpringP {
  /** Mouth width and height, px. */
  mw: number;
  mh: number;
  /** Fall width at the mouth and its drop to the mist, px. */
  w: number;
  drop: number;
  /** Paint only the fall (for the animated overlay), not the mouth. */
  fallOnly?: boolean;
  /** Multi-strand foaming Shanshui cascade mode (Shiraito mill race behind Hoai Pho quay). */
  cascade?: boolean;
  /** Local y where billowing splash mist plumes erupt (e.g. behind Hoai Pho's quay parapet). */
  splashY?: number;
  /** Animated downward foam-streak overlay only (compact periodic 4-frame sprite over static cascade plate). */
  flowOnly?: boolean;
  /** World y offset from cascade lip when flowOnly overlays a lower section (keeps strand drift aligned!). */
  yOff?: number;
  /** Full cascade drop height when flowOnly overlays a sub-range (keeps flare exact with static plate!). */
  totalDrop?: number;
  /** Front-plane delicate mist veil spilling over Hoai Pho's quay parapet + shimmering canal reflection outflow. */
  canalSpill?: boolean;
  /** Vertical drop from quay parapet top (ly = 0) down to canal waterline (HARBOUR_Y - QUAY_Y), px. */
  quayH?: number;
  /** canalSpill: x of the culvert in the quay pier's foot the fall drains through, px from the anchor. */
  outletX?: number;
  frame?: number;
}

/** (critic r8 #3: "the biggest, brightest fall in the Lift-low view has only two animation frames ... it shimmers in
 * place") The loops crossfade two noise fields scrolling down; with one noise for both, frame 2 (A scrolled half a loop)
 * was frame 0 (B at the same place) and frame 3 frame 1. The second field has its own seed, as the far falls' do. */
const FLOW_B = 5003;

/** canalSpill's culvert: the arch's radius and its ring of voussoirs, px. */
const CUL_R = 7, CUL_RING = 3;

export const spring = definePainter<SpringP>("op.spring", {
  bounds(p) {
    if (p.canalSpill) {
      const qh = p.quayH ?? 115;
      return [-p.w - 64, -26, p.w + 64, qh + 202];
    }
    if (p.cascade && p.flowOnly) {
      const xPad = p.splashY !== undefined ? 104 : 48;
      return [-p.w - xPad, -12, p.w + xPad, p.drop + 20];
    }
    if (p.cascade) return [-p.w - 110, -16, p.w + 120, p.drop + 48];
    return [-p.mw / 2 - 30, -p.mh - 6, p.mw / 2 + p.w * 2 + 40, p.drop + 30];
  },
  paint(c, p) {
    const b = c.buf, d = c.d, seed = c.seed;
    const frame = p.frame ?? -1;
    if (p.canalSpill) {
      // Hoài Phố's quay under the giant waterfall, 4 frames: the culvert the fall drains through, its boil at the
      // waterline, and the pale-jade outflow and reflected-fall shimmer on the canal below it.
      const qh = p.quayH ?? 115;
      const ox = p.outletX ?? 0;
      const culSill = qh - 1, culSpring = qh - 10;
      const f = frame >= 0 ? (frame & 3) : 0;
      const pfA = f / 4;
      const pfB = ((f + 2) & 3) / 4;
      const wA = 0.5 - 0.5 * Math.cos(pfA * Math.PI * 2);
      const ang = pfA * Math.PI * 2;
      const X0 = Math.max(b.ox, Math.floor(c.X(-96)));
      const X1 = Math.min(b.x1, Math.ceil(c.X(96)));
      const Y0 = Math.max(b.oy, Math.floor(c.Y(qh - 24)));
      const Y1 = Math.min(b.y1, Math.ceil(c.Y(qh + 196)));
      for (let y = Y0; y < Y1; y++) {
        const ly = c.ly(y + 0.5);
        for (let x = X0; x < X1; x++) {
          const lx = c.lx(x + 0.5);
          // (critic r7 #7: "the big fall lands on the walkway in a hard-edged checker splash, and a second splash
          // appears on the water 100 px lower") The fall lands behind the parapet: its plume (the play plane's cascade
          // foot) stops at the coping, and nothing of it lies on the walkway or runs down the dry wall. It drains
          // through an arched culvert in the foot of the quay's pier, and that gush is what boils at the waterline.
          const dxo = lx - ox;
          if (Math.abs(dxo) <= CUL_R + CUL_RING && ly >= culSpring - CUL_R - CUL_RING && ly < culSill) {
            const yy = ly - culSpring;
            const rr = yy < 0 ? Math.hypot(dxo, yy) : Math.abs(dxo);
            if (rr < CUL_R) {
              // the opening: dark inside, the water running out over its sill in the bottom rows
              if (ly >= culSill - 4) {
                const run = wA * fbm((dxo - pfA * 12) / 3.5, ly / 2, seed + 61, 2) + (1 - wA) * fbm((dxo - pfB * 12) / 3.5, ly / 2, seed + 61 + FLOW_B, 2);
                b.set(x, y, ly >= culSill - 2 && run > 0.5 ? P.cloud[0]! : run > 0.42 ? P.jade[0]! : P.jade[2]!);
              } else b.set(x, y, rr > CUL_R - 1.5 || ly < culSpring - CUL_R + 3 ? P.ink[1]! : P.ink[0]!);
              continue;
            }
            if (rr < CUL_R + CUL_RING) {
              // the ring: voussoirs round the arch (a joint every fifth of the half-turn), plain jamb blocks under it
              const k = yy < 0 ? Math.floor(((Math.atan2(-yy, dxo) / Math.PI) * 5) + 0.5) : Math.floor((ly - culSpring) / 5);
              const kd = yy < 0 ? Math.abs(((Math.atan2(-yy, dxo) / Math.PI) * 5) - Math.round((Math.atan2(-yy, dxo) / Math.PI) * 5)) : ((ly - culSpring) % 5 + 5) % 5;
              const joint = yy < 0 ? kd < 0.09 : kd < 0.6;
              const outer = rr > CUL_R + CUL_RING - 1;
              b.set(x, y, joint ? P.stone[5]! : outer && yy < 0 ? P.paper[3]! : (k & 1) ? P.stone[3]! : P.stone[4]!);
              continue;
            }
          }
          // 3. Boiling pale-jade/whitewater spillway foam cushion at the canal waterline + horizontal pixel-art
          //    water-reflection shimmer streaks bridging smoothly ACROSS the reflected stone quay lip (dy = qh)
          //    into the luminous reflected waterfall pillar below (ly = qh-6 .. qh+192, zero horizontal break!)
          if (ly >= qh - 6 && ly <= qh + 192) {
            const dy = ly - qh; // 0 right at HARBOUR_Y waterline; dy === qh (~115) is the reflected quay lip
            const spread = dy < 0 ? 54 : Math.max(36, 76 - dy * 0.17);
            if (dy <= 16) {
              // (Round 68) Domain-warped 3-octave turbulent culvert boil with swirling foam tongues
              const bw = CUL_R + 3.5 + Math.max(0, dy) * 0.95;
              const eddy = (fbm((lx - ox) / 9 + Math.cos(ang) * 0.4, (dy + 4) / 7 + Math.sin(ang) * 0.4, seed + 37, 2) - 0.5) * 5.2;
              const envB = Math.max(0, 1 - Math.abs(lx - ox + eddy * 0.45) / bw);
              const boil = wA * fbm((lx - ox + eddy) / 5.5, (dy - pfA * 16) / 3.0, seed + 41, 3)
                + (1 - wA) * fbm((lx - ox + eddy) / 5.5, (dy - pfB * 16) / 3.0, seed + 41 + FLOW_B, 3);
              const envY = dy < 0 ? clamp((dy + 2) / 2, 0, 1) : clamp(1 - dy / 15, 0, 1);
              const bCov = envB * envY * (0.58 + 0.78 * boil);
              if (bCov > 0.33) {
                b.set(x, y, bCov > 0.67 ? P.cloud[0]! : bCov > 0.49 ? P.jade[0]! : P.jade[1]!);
                continue;
              }
            }
            if (Math.abs(lx) > spread + 14) continue;
            if (dy > 5) {
              // Smooth dual-zone vertical attenuation: bright frothy outflow near the waterline (dy 5..36)
              // easing gracefully across the reflected quay stone (dy 36..qh) and carrying delicate
              // translucent aqua-jade & sunlit shimmer strokes ~75px past the reflected quay lip (dy qh..192)
              // so the reflected waterfall column dissolves optically with zero y=88% cutoff!
              const nearBoil = Math.pow(clamp(1 - (dy - 5) / 48, 0, 1), 1.35);
              const longTail = Math.pow(clamp(1 - (dy - 5) / 188, 0, 1), 1.05);
              // Gentle shimmer bridge weaving directly across the reflected quay lip (dy ~ qh-14 .. qh+56)
              const lipDist = (dy - (qh + 18)) / 44;
              const lipBridge = Math.exp(-lipDist * lipDist) * 0.38 * clamp(1 - Math.max(0, dy - qh) / 82, 0, 1);
              const fadeY = clamp(nearBoil * 0.36 + longTail * 0.66 + lipBridge, 0, 1);
              const rowI = Math.floor(dy);
              // (Round 68) 2-octave natural wave interference leaving irregular dark mirror-water troughs
              const rowPhase = hash1(rowI, seed + 51);
              const w1 = Math.sin(dy * 0.78 - ang + rowPhase * 4.5);
              const w2 = Math.sin(dy * 1.48 - ang * 2 + lx * 0.055 + rowPhase * 2.1);
              const waveBeat = 0.5 + 0.32 * w1 + 0.18 * w2;
              if (waveBeat < 0.40 + (1 - fadeY) * 0.24) continue;
              const sway = Math.sin(dy * 0.21 + ang + rowPhase * 6.28) * (3.6 + dy * 0.045)
                + Math.cos(dy * 0.43 - ang + rowPhase * 3.1) * (1.2 + dy * 0.015);
              const rx = (lx - sway) / Math.max(14, spread * (0.76 + 0.16 * Math.sin(dy * 0.13)));
              const core = Math.max(0, 1 - rx * rx);
              if (core <= 0.05) continue;
              // Continuous horizontal dash runs (periodic 2-phase crossfade with 3-octave noise for 0-pop 4-frame loop!)
              const seg = wA * fbm((lx - sway) / 20, (dy - pfA * 18) / 2.3, seed + 59, 3)
                + (1 - wA) * fbm((lx - sway) / 20, (dy - pfB * 18) / 2.3, seed + 59 + FLOW_B, 3);
              const sCov = core * fadeY * clamp((seg - 0.27) / 0.45, 0, 1);
              if (sCov > 0.15) {
                // Keep pure white P.cloud[0] strictly near the waterline boil; across the reflected quay & lip,
                // shift smoothly into soft luminous P.cloud[1] & translucent P.jade[0]/P.jade[1] matching WATER_FS!
                const allowPureWhite = dy < 44 && Math.abs(rx) < 0.46;
                const col = (allowPureWhite && sCov > 0.56) ? P.cloud[0]!
                  : (sCov > 0.39 && dy < qh + 44) ? P.cloud[1]!
                  : sCov > 0.24 ? P.jade[0]! : P.jade[1]!;
                b.set(x, y, col);
              }
            }
          }
        }
      }
      void d;
      return;
    }
    if (p.cascade) {
      // Multi-strand foaming pixel-art mountain waterfall (braided turquoise-jade & whitewater ribbons,
      // lacy irregular edges, misty tumbling spray, and a billowing splash-foam bloom at its foot).
      // Periodic 2-phase downward flow crossfade guarantees 0-pop seamless 4-frame animation loops!
      const end = p.drop;
      const yOff = p.yOff ?? 0;
      const totalDrop = p.totalDrop ?? (p.flowOnly ? Math.max(end + yOff, 6800) : end);
      const splashCenter = p.splashY ?? end;
      const f = frame >= 0 ? (frame & 3) : -1;
      const pfA = f >= 0 ? f / 4 : 0;
      const pfB = f >= 0 ? ((f + 2) & 3) / 4 : 0;
      const wA = f >= 0 ? 0.5 - 0.5 * Math.cos(pfA * Math.PI * 2) : 1;
      const ang = pfA * Math.PI * 2;
      const Y0 = Math.max(b.oy, Math.floor(c.Y(p.flowOnly ? 0 : -8)));
      const Y1 = Math.min(b.y1, Math.ceil(c.Y(end + (p.flowOnly ? 4 : 36))));
      const nStrands = 5;
      const strands = Array.from({ length: nStrands }, (_, i) => ({
        u0: -0.68 + (1.36 * i) / (nStrands - 1) + (hash1(i + 3, seed + 17) - 0.5) * 0.14,
        sw: 0.22 + 0.14 * hash1(i + 11, seed + 19),
        ph: hash1(i + 23, seed + 29) * Math.PI * 2,
        sp: 0.7 + 0.6 * hash1(i + 31, seed + 37),
      }));
      for (let y = Y0; y < Y1; y++) {
        const ly = c.ly(y + 0.5);
        const absY = ly + yOff;
        const k = clamp(absY / Math.max(1, totalDrop), 0, 1.12);
        const flare = 1 + 0.42 * k * k;
        const hw = (p.w * 0.5) * flare;
        const drift = Math.sin(absY / 68 + seed) * 3.5 + (vnoise1(absY / 110, seed + 5) - 0.5) * 8;
        // Billowing whitewater splash spray & rising mist plumes erupting ABOVE splashCenter (e.g. Hoai Pho quay parapet!)
        const aboveSplash = splashCenter - ly; // > 0 above wall/plunge line
        const hasSplash = p.splashY !== undefined;
        const splashBand = hasSplash && aboveSplash >= -24 && aboveSplash <= 156;
        const splashH = clamp(1 - Math.max(0, aboveSplash) / 150, 0, 1);
        const footK = p.flowOnly ? 0 : clamp((ly - (end - 85)) / 95, 0, 1);
        const xSpread = splashBand ? Math.max(hw + 16, 98) : hw + (p.flowOnly ? 10 : 28);
        const X0 = Math.max(b.ox, Math.floor(c.X(drift - xSpread))), X1 = Math.min(b.x1, Math.ceil(c.X(drift + xSpread)));
        for (let x = X0; x < X1; x++) {
          const lx = c.lx(x + 0.5);
          const rx = lx - drift;
          const u = rx / Math.max(4, hw);
          // Evaluate braided water strands + turbulent periodic downward foam streaks
          let strandVal = 0;
          if (Math.abs(u) < 1.45) {
            for (const st of strands) {
              const scx = st.u0 * hw + Math.sin(absY / (42 * st.sp) + st.ph) * (3.5 + 4 * k);
              const shw = Math.max(2.6, st.sw * hw * (0.85 + 0.35 * vnoise1(absY / 26 + st.ph, seed + 41)));
              const du = Math.abs(rx - scx) / shw;
              if (du < 1.25) strandVal = Math.max(strandVal, Math.pow(Math.max(0, 1 - du / 1.25), 0.72));
            }
          }
          const streak = f >= 0
            ? wA * fbm(lx / 4.2, (absY - pfA * 64) / 26, seed + 53, 2) + (1 - wA) * fbm(lx / 4.2, (absY - pfB * 64) / 26, seed + 53 + FLOW_B, 2)
            : fbm(lx / 4.2, absY / 28, seed + 53, 2);
          if (p.flowOnly) {
            // 1. (Round 68) Live domain-warped turbulent billowing aqua+whitewater splash plume above quay parapet
            //    (strictly inside +-92 px, organic curl advection + ballistic droplets, zero frozen blob!)
            if (splashBand && Math.abs(rx) <= 94) {
              const dir = rx < 0 ? -1 : 1;
              const curl = (fbm(lx / 24 + Math.cos(ang) * 0.35, absY / 18 + Math.sin(ang) * 0.35, seed + 67, 2) - 0.5) * 9.5;
              const wxP = lx + curl * (0.35 + 0.65 * (1 - splashH)) - dir * (1 - splashH) * 5.0;
              const wyP = absY - Math.abs(curl) * 0.3;
              const billow = f >= 0
                ? wA * fbm(wxP / 16, (wyP + pfA * 50) / 12.5, seed + 71, 3) + (1 - wA) * fbm(wxP / 16, (wyP + pfB * 50) / 12.5, seed + 71 + FLOW_B, 3)
                : fbm(wxP / 16, wyP / 12.5, seed + 71, 3);
              const wisp = f >= 0
                ? wA * fbm(wxP / 24 + Math.cos(ang) * 0.26, (wyP + pfA * 38) / 9.5, seed + 79, 3) + (1 - wA) * fbm(wxP / 24 + Math.cos(ang) * 0.26, (wyP + pfB * 38) / 9.5, seed + 79 + FLOW_B, 3)
                : fbm(wxP / 24, wyP / 9.5, seed + 79, 3);
              const swayC = Math.sin(ang) * 4.5, swayS = Math.cos(ang) * 3.8;
              const lobeR = (68 + 22 * splashH) * (0.74 + 0.40 * billow);
              const lobeCenter = Math.max(0, 1 - Math.hypot((rx - swayC * 0.6) / Math.max(12, lobeR), Math.max(0, aboveSplash) / (136 * (0.74 + 0.40 * billow))));
              const lobeLeft = Math.max(0, 1 - Math.hypot((rx + 42 + swayS) / 52, Math.max(0, aboveSplash - 6) / (96 * (0.72 + 0.40 * wisp))));
              const lobeRight = Math.max(0, 1 - Math.hypot((rx - 44 - swayS) / 54, Math.max(0, aboveSplash - 5) / (100 * (0.72 + 0.40 * wisp))));
              const lowBoil = aboveSplash >= -14 && aboveSplash <= 44
                ? Math.max(0, 1 - Math.abs(rx) / (86 + 8 * wisp)) * Math.max(0, 1 - Math.max(0, aboveSplash) / 44) * (0.56 + 0.66 * wisp)
                : 0;
              const plume = Math.max(Math.max(lobeCenter, lobeLeft * 0.92, lobeRight * 0.94) * (0.56 + 0.72 * billow), lowBoil);
              // Keep plume safely tucked inside +-90px so it never touches adjacent storefront props
              const margin = clamp((92 - Math.abs(rx)) / 14, 0, 1);
              const pCov = plume * margin;
              if (pCov > 0.35) {
                const col = pCov > 0.71 ? P.cloud[0]! : pCov > 0.55 ? P.cloud[1]! : pCov > 0.43 ? P.cloud[2]! : P.jade[1]!;
                b.set(x, y, col);
                continue;
              }
            }
            // 2. Animated downward-rushing whitewater foam crests & shimmering jade streaks along waterfall shaft
            // Organic noise-feathered top/bottom blend + crest-only feathering so ZERO straight horizontal grey/jade
            // boundary line can ever cut across the bright static waterfall plate!
            if (strandVal < 0.32) continue;
            const topOff = 24 + vnoise1(lx / 6.5, seed + 59) * 36;
            const botOff = 10 + (vnoise1(lx / 6.5, seed + 67) - 0.5) * 44;
            const endFadeRaw = clamp((ly - topOff) / 84, 0, 1) * clamp((end - ly - botOff) / 56, 0, 1);
            const endFade = endFadeRaw * endFadeRaw * (3 - 2 * endFadeRaw);
            if (endFade <= 0.02) continue;
            const foam = strandVal * (0.50 + 0.62 * streak) * endFade;
            // Round 83 (W-HUNT-83-06): Fine translucent whitewater & misty slate-foam strands (retires chunky cyan P.jade[1] bands!)
            if (foam > 0.75) b.set(x, y, P.cloud[0]!);
            else if (endFade > 0.76 && foam > 0.60 && Math.abs(u) < 0.84) b.set(x, y, u > 0.35 ? P.cloud[2]! : P.cloud[1]!);
            else if (endFade > 0.88 && foam > 0.49 && Math.abs(u) < 0.68 && ((x + y) & 1) === 0) b.set(x, y, P.jade[0]!);
            continue;
          }
          const mist = fbm(lx / 14, absY / 16, seed + 61, 2);
          // Soft rounded rocky-crest lip at the top so the cascade spills naturally over mossy rock
          // (zero ruler-flat horizontal top cutoff!) + fine 1:1 sunlit crest spray foam curls & lacy bottom plunge
          const crestStart = -1 + 11 * u * u + (mist - 0.5) * 6;
          const topFade = ly < crestStart + 10 ? clamp((ly - crestStart) / 10, 0, 1) : 1;
          const crestCurl = ly >= crestStart - 3 && ly < crestStart + 20
            ? fbm(lx / 6.5, (ly - crestStart) / 5.5, seed + 63, 3)
            : 0;
          const crestFoam = ly >= crestStart - 3 && ly < crestStart + 18
            ? Math.max(0, 1 - Math.abs(ly - (crestStart + 5)) / 10) * Math.max(0, 1 - Math.abs(u) / 1.18) * (0.52 + 0.72 * crestCurl)
            : 0;
          const botFade = ly > end - 14 ? clamp(1 - (ly - (end - 14)) / (26 + 18 * mist), 0, 1) : 1;
          // Rising billowing mist/foam clouds near the splash base + multi-lobe spray plumes above quay parapet
          let plume = 0;
          if (splashBand) {
            const billow = fbm(lx / 20, absY / 15, seed + 71, 3);
            const wisp = fbm(lx / 36, absY / 9, seed + 79, 2);
            // 3 swirling splash lobes rising from the plunge base (tallest center + asymmetric side plumes)
            const lobeR = (96 + 34 * splashH) * (0.72 + 0.42 * billow);
            const lobeCenter = Math.max(0, 1 - Math.hypot(rx / Math.max(12, lobeR), Math.max(0, aboveSplash) / (155 * (0.76 + 0.38 * billow))));
            const lobeLeft = Math.max(0, 1 - Math.hypot((rx + 54) / 68, Math.max(0, aboveSplash - 10) / (108 * (0.75 + 0.35 * wisp))));
            const lobeRight = Math.max(0, 1 - Math.hypot((rx - 58) / 72, Math.max(0, aboveSplash - 8) / (114 * (0.75 + 0.35 * wisp))));
            const lobeVal = Math.max(lobeCenter, lobeLeft * 0.90, lobeRight * 0.92);
            // Low drifting lateral mist veil skimming just above the stone quay parapet
            const lowVeil = aboveSplash >= -14 && aboveSplash <= 58
              ? Math.max(0, 1 - Math.abs(rx) / (112 + 24 * wisp)) * Math.max(0, 1 - Math.max(0, aboveSplash) / 58) * (0.48 + 0.72 * wisp)
              : 0;
            plume = Math.max(lobeVal * (0.58 + 0.68 * billow), lowVeil);
          }
          const bloom = Math.max(
            footK > 0 ? footK * Math.max(0, 1 - Math.abs(u) / (1.35 + 0.35 * mist)) * (0.45 + 0.85 * mist) : 0,
            plume,
          );
          const cov = Math.max(strandVal * (0.58 + 0.56 * streak) * topFade, crestFoam * 0.92, bloom) * botFade;
          if (cov < 0.34) continue;
          // Layered translucent jade edges -> cool cloud foam -> bright sunlit whitewater core
          let col: number;
          if (bloom > strandVal * 0.82 && (footK > 0.25 || plume > 0.34)) {
            col = cov > 0.74 ? P.cloud[0]! : cov > 0.56 ? P.cloud[1]! : cov > 0.44 ? P.cloud[2]! : P.jade[1]!;
          } else if (cov < 0.44) {
            col = u > 0.15 ? P.jade[3]! : P.jade[2]!;
          } else if (cov < 0.58) {
            col = u > 0.25 ? P.jade[2]! : streak > 0.5 ? P.jade[0]! : P.jade[1]!;
          } else if (cov < 0.76) {
            col = u > 0.3 ? P.cloud[3]! : streak > 0.48 ? P.cloud[1]! : P.cloud[2]!;
          } else {
            col = P.cloud[0]!;
          }
          b.set(x, y, col);
        }
      }
      void d;
      return;
    }
    if (!p.fallOnly) {
      // the mouth: a ragged hollow, darkest at its back, a mossy lip over it, wet rock below
      const X0 = Math.max(b.ox, Math.floor(c.X(-p.mw / 2 - 4))), X1 = Math.min(b.x1, Math.ceil(c.X(p.mw / 2 + 4)));
      for (let x = X0; x < X1; x++) {
        const lx = c.lx(x + 0.5);
        const u = lx / (p.mw / 2);
        if (Math.abs(u) > 1.05) continue;
        const arch = p.mh * Math.sqrt(Math.max(0, 1 - u * u)) * (0.85 + 0.25 * vnoise1(lx / 4, seed));
        for (let y = Math.max(b.oy, Math.floor(c.Y(-arch - 4))); y < Math.min(b.y1, Math.ceil(c.Y(2))); y++) {
          const ly = c.ly(y + 0.5);
          const up = -ly;
          if (up > arch + 2.5) continue;
          if (up > arch - 0.5) { b.set(x, y, P.moss[up > arch + 1 ? 4 : 5]!); continue; }
          // Round 81 (W-HUNT-81-02): Recessed cool-slate wet karst cleft shadow instead of flat pitch-black cartoon mouse-hole!
          const k = up / Math.max(1, arch);
          const crag = fbm(lx / 4.5, ly / 3.5, seed + 17, 2);
          b.set(x, y, k > 0.72 ? P.karst[6]! : (k > 0.36 || crag > 0.54) ? P.karst[7]! : P.karst[8]!);
        }
      }
    }
    // (Round 68) Natural 2-phase crossfaded multi-octave downward karst spring fall + organic spray dispersion
    const top = 0;
    const end = p.drop;
    const f = frame >= 0 ? (frame & 3) : -1;
    const pfA = f >= 0 ? f / 4 : 0;
    const pfB = f >= 0 ? ((f + 2) & 3) / 4 : 0;
    const wA = f >= 0 ? 0.5 - 0.5 * Math.cos(pfA * Math.PI * 2) : 1;
    const Y0 = Math.max(b.oy, Math.floor(c.Y(top - 1))), Y1 = Math.min(b.y1, Math.ceil(c.Y(end + 20)));
    const C = P.cloud;
    for (let y = Y0; y < Y1; y++) {
      const ly = c.ly(y + 0.5);
      const k = ly / end;
      // a short arc out of the mouth, then straight down, wandering a little
      const arc = Math.min(1, ly / 14);
      const cx = p.w * 0.6 * Math.sqrt(arc) + Math.sin(ly / 37 + seed) * Math.min(2, ly / 40) + (vnoise1(ly / 80, seed + 3) - 0.5) * Math.min(6, ly / 20);
      const half = p.w / 2 * (0.75 + 0.25 * arc) + ly * 0.03;
      const keep = 1 - clamp((k - 0.62) * 2.2, 0, 1);
      for (let x = Math.max(b.ox, Math.floor(c.X(cx - half - 4))); x < Math.min(b.x1, Math.ceil(c.X(cx + half + 4))); x++) {
        const lx = c.lx(x + 0.5);
        const u = (lx - cx) / half;
        // Continuous 2-phase downward turbulent ribbon noise (distinct FLOW_B seed -> 0 shimmer-in-place!)
        const flow = f >= 0
          ? wA * fbm((lx - cx) / 3.4, (ly - pfA * 38) / 14, seed + 83, 3) + (1 - wA) * fbm((lx - cx) / 3.4, (ly - pfB * 38) / 14, seed + 83 + FLOW_B, 3)
          : fbm((lx - cx) / 3.4, ly / 14, seed + 83, 3);
        // Round 75 (W-HUNT-75-04 #3): Fine 1:1 multi-octave organic sunlit spray foam & mist puffs (0 Bayer4 disks!)
        const puff = f >= 0
          ? wA * fbm((lx - cx) / 5.8, (ly - pfA * 26) / 6.4, seed + 97, 3) + (1 - wA) * fbm((lx - cx) / 5.8, (ly - pfB * 26) / 6.4, seed + 97 + FLOW_B, 3)
          : fbm((lx - cx) / 5.8, ly / 6.4, seed + 97, 3);
        if (Math.abs(u) > 1) {
          // Organic sunlit mist puffs & fine 1px spray pearls billowing off the lower fall (zero 4x4 Bayer grid!)
          if (k > 0.42 && Math.abs(u) < 1.85) {
            const sprayEnv = clamp((k - 0.42) * 1.15, 0, 1) * clamp((1.85 - Math.abs(u)) / 0.85, 0, 1);
            const mistCov = sprayEnv * (0.44 + 0.82 * puff);
            if (mistCov > 0.50) {
              b.set(x, y, mistCov > 0.72 && flow > 0.54 ? C[0]! : mistCov > 0.60 ? C[1]! : C[2]!);
            } else if (mistCov > 0.36 && flow > 0.66 && hash1(Math.floor(lx * 2) * 17 + Math.floor(ly * 2), seed + 109 + Math.max(0, f)) > 0.72) {
              b.set(x, y, C[0]!);
            }
          }
          continue;
        }
        const edgeBreak = keep + (1 - Math.abs(u)) * 0.18 + (flow - 0.5) * 0.32 + (puff - 0.5) * 0.24;
        if (edgeBreak < 0.52) {
          if (k > 0.48 && edgeBreak > 0.34 && puff > 0.54) b.set(x, y, puff > 0.68 ? C[1]! : C[2]!);
          continue;
        }
        let col: number;
        if (u > 0.54) col = flow > 0.58 ? C[2]! : C[3]!;
        else if (u < -0.58) col = flow > 0.44 ? P.paper[0]! : C[0]!;
        else col = flow < 0.36 ? C[3]! : flow > 0.62 ? P.paper[0]! : C[0]!;
        b.set(x, y, col);
      }
    }
    void d;
  },
});
