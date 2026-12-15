// Shiraito 白糸, the great wall behind Gate Road (P3): a sheer karst face below the road's lip,
// strung with a hundred thin falls. Same geology as the road's own rock (rock.ts), so the
// two read as one landform: buttresses, ledges, moss, plants. Wetter and greener: the water
// keeps the ledges planted and leaves long dark stains behind every thread.
//
// The falls: white threads gathered into veils (Shiraito's curtains), a few broad and more
// narrow, with bare wet rock and the odd lone thread between them. A veil's threads cling to the
// face and wander over it together, each a bright core with a cool shaded right edge over a thin
// screen of falling water; where the veil strikes a ledge it splashes and steps out a little;
// lower down it frays and blooms into dithered spray that melts into the valley's mist. Static
// here; their flow is a sprite overlay (op.falls).

import { definePainter, type PaintCtx } from "../../painter.ts";
import { P } from "../../palette.ts";
import { clamp, fbm, hash, hash1, rng, vnoise, vnoise1 } from "../../raster.ts";
import { cached, yAt } from "./kit.ts";
import { paintRock, type RockP } from "./rock.ts";

export interface WallP {
  /** Width and height, level-1 px of its plane; the anchor is the left end of the lip. */
  w: number;
  h: number;
  /** Lip offsets [x, y, ...] along the top (y negative is higher), x from 0 to w. */
  lip?: number[];
  /** Thread falls per 100 px of lip (default 1.6). */
  falls?: number;
  /** The face dissolves into mist from this local y over fadeH px. */
  fadeY?: number;
  fadeH?: number;
  /** Plants, 0..1 (default 0.8). */
  veg?: number;
  /** Column width and ledge spacing at this plane's density (default 16 and 70). */
  col?: number;
  bed?: number;
  /** (loop r027, Dex bug_01) where the face stands in the lake: [x0, x1, y] local px; threads leaving the lip between x0 and x1 stop at y */
  land?: [number, number, number];
}

export interface Thread {
  x: number;
  /** Core width, px. */
  w: number;
  /** Where it frays out (share of the height down to the fade), 0..1. */
  life: number;
  seed: number;
  /** The veil it belongs to (its threads wander together over the face), and that veil's half width. */
  veil?: number;
  vw?: number;
  /** The first thread of its veil paints the veil's ledge splashes and spray bloom. */
  lead?: boolean;
  /** The veil's centre at the lip. */
  vx?: number;
}

function lipOf(p: WallP): number[] {
  const key = `wall-lip|${p.w}|${p.lip ? p.lip.join(",") : ""}`;
  return cached(key, () => {
    const l = p.lip && p.lip.length >= 4 ? p.lip : [0, 0, p.w, 0];
    const out: number[] = [];
    for (let x = 0; x <= p.w; x += 6) out.push(x, yAt(l, x) + (vnoise1(x / 13, 7) - 0.5) * 4);
    if (out[out.length - 2] !== p.w) out.push(p.w, yAt(l, p.w));
    return out;
  });
}

/** Veils leaving the lip east of here start right at it (west of it they are tucked behind Gate Road's parapet). */
const NOTCH_X = 1420;
// Round 83 (W-HUNT-83-03): Shallow, organically eroded spillway channel (kills abrupt square box notches in 02d!).
const NOTCH_D = 7;

/**
 * (critic r7 #18: "the three short cliff spouts still look like glass rods: rounded caps in the middle of the dirt
 * band ... no notch") Where a veil leaves the lip east of NOTCH_X the lip dips in a notch, through the grass cap and
 * the soil under it, a rounded trough as wide as the veil and a little more: the water spills through it.
 */
function notchesOf(all: Thread[]): (readonly [number, number])[] {
  return all.filter((t) => t.lead && (t.vx ?? t.x) >= NOTCH_X).map((t) => [t.vx ?? t.x, (t.vw ?? 2) * 1.1 + 4] as const);
}
function notchedLip(p: WallP, all: Thread[]): number[] {
  const leads = notchesOf(all);
  return cached(`wall-lip-n|${p.w}|${p.lip ? p.lip.join(",") : ""}|${all.length}|${all[0]?.seed ?? 0}`, () => {
    const base = lipOf(p);
    const xs = new Set<number>();
    for (let i = 0; i < base.length; i += 2) xs.add(base[i]!);
    for (const [vx, hw] of leads) for (let x = Math.ceil(vx - hw - 3); x <= vx + hw + 3; x++) if (x >= 0 && x <= p.w) xs.add(x);
    const out: number[] = [];
    for (const x of [...xs].sort((a, b) => a - b)) {
      let dip = 0;
      for (const [vx, hw] of leads) {
        const u = Math.abs(x - vx) / (hw * 1.35);
        if (u < 1) {
          const rockJit = 0.82 + 0.36 * vnoise1(x / 5.5, 41);
          dip = Math.max(dip, NOTCH_D * Math.pow(1 - u * u, 1.35) * rockJit);
        }
      }
      out.push(x, yAt(base, x) + dip);
    }
    return out;
  });
}

export function threadsOf(p: WallP, seed: number): Thread[] {
  return cached(`threads2|${seed}|${p.w}|${p.falls}`, () => {
    const r = rng(seed + 501);
    const per = p.falls ?? 1.6;
    const out: Thread[] = [];
    let vi = 0;
    for (let x = 10 + 30 * r(); x < p.w - 12;) {
      // a veil: a curtain of many threads, of its own width (a few broad, more narrow), and in
      // the gap after it bare wet rock with the odd lone thread
      const v = r();
      const W = v < 0.2 ? 30 + 26 * r() : v < 0.6 ? 14 + 14 * r() : 6 + 8 * r();
      const vs = Math.floor(r() * 1e6);
      const life = 0.55 + 0.45 * r();
      let tx = x;
      let first = true;
      while (tx < x + W) {
        const tw = 0.7 + r() * (r() < 0.3 ? 1.6 : 0.8);
        out.push({ x: tx + tw / 2, w: tw, life: Math.min(1, life * (0.85 + 0.25 * r())), seed: vs + Math.floor(r() * 97), veil: vi, vw: W / 2, lead: first, vx: x + W / 2 });
        first = false;
        tx += tw + 0.6 + r() * 2.2;
      }
      vi++;
      // the gap: wide, set by the wall's falls per 100 px; bare wet rock (no lone ruled threads)
      const gap = (100 / per) * (1.2 + 2.4 * r()) * Math.max(1, W / 18);
      r(); r(); r();
      x = tx + gap;
    }
    out.sort((a, b) => a.x - b.x);
    return out;
  });
}

/** The thread's centre x at depth `below` under the lip: it clings to the face and wanders (a veil's threads together). */
export function threadX(t: Thread, below: number): number {
  const s = t.veil !== undefined ? t.seed - (t.seed % 97) : t.seed;
  return t.x
    + Math.sin(below / 47 + s) * Math.min(2.8, below / 55)
    + (vnoise1(below / 85, s) - 0.5) * Math.min(9.0, below / 28)
    + (t.veil !== undefined ? (vnoise1(below / 22, t.seed) - 0.5) * Math.min(2.4, below / 32) : 0);
}

/** Ledges a veil strikes on its way down: [depth below the lip, how far it steps out]. */
function ledgesOf(t: Thread, H: number): [number, number][] {
  const s = t.seed - (t.seed % 97);
  return cached(`ledges2|${s}|${Math.round(H)}`, () => {
    const out: [number, number][] = [];
    let y = 40 + 60 * hash1(1, s);
    for (let i = 0; y < H && i < 40; i++) {
      if (hash1(i + 3, s) < 0.66) out.push([y, (hash1(i + 5, s) - 0.45) * 12]);
      y += 55 + 105 * hash1(i + 7, s);
    }
    return out;
  });
}

/**
 * Where a veil is at `below` under the lip: smooth rock-hugging lateral deflection across ledges
 * (never a 1px horizontal stair-step shear cut!), its width there, and a smooth symmetric
 * billowing splash factor (0..1) centered on the nearest rock ledge impact.
 */
function dropAt(ledges: [number, number][], below: number, seed: number): [number, number, number] {
  let k = -1;
  let nearLedge = 0;
  for (let i = 0; i < ledges.length; i++) {
    const ly = ledges[i]![0];
    if (below >= ly) k = i;
    const dist = below - ly;
    if (Math.abs(dist) < 34) {
      // Smooth rounded Gaussian splash envelope (asymmetric: slight soft lip swell above, lush billowing mist below)
      const rad = dist < 0 ? 9 : 18;
      const g = Math.exp(-Math.pow(dist / rad, 2)) * (0.65 + 0.35 * hash1(i + 19, seed));
      if (g > nearLedge) nearLedge = g;
    }
  }
  const prevShift = k <= 0 ? 0 : ledges[k - 1]![1];
  const curShift = k < 0 ? 0 : ledges[k]![1];
  const ds = k < 0 ? below : below - ledges[k]![0];
  // Smooth S-curve deflection over 30px so cascades curve organically around rock shelves (zero flat horizontal notches!)
  const tS = k < 0 ? 1 : clamp(ds / 30, 0, 1);
  const smooth = tS * tS * (3 - 2 * tS);
  const shift = k < 0 ? 0 : prevShift + (curShift - prevShift) * smooth;
  const prevW = k <= 0 ? 0.94 : 0.78 + 0.36 * hash1(k + 10, seed);
  const curW = k < 0 ? 0.94 : 0.78 + 0.36 * hash1(k + 11, seed);
  const wk = k < 0 ? 0.88 + 0.08 * Math.min(1, ds / 32) : prevW + (curW - prevW) * smooth;
  return [shift, wk, nearLedge];
}

export function paintThreads(c: PaintCtx, p: WallP, threads: Thread[], frame = -1, flowH = Infinity, all: Thread[] = threads): void {
  const b = c.buf;
  const lip = notchedLip(p, all);
  const wide = c.d <= 0.36;
  const rawFadeY = p.fadeY ?? p.h * 0.6;
  const rawFadeH = p.fadeH ?? p.h * 0.2;
  // At wide-vista LOD (TESU widest reveal, c.d <= 0.36), dissolve waterfalls organically into the
  // valley mist right beneath Gate Road's stone arches (matching kagami-rock.ts's chasm fade depth
  // so zero vertical white stripes stab through the bottom mist, while play/Shiraito c.d >= 0.62 stays full!)
  const fadeY = wide ? Math.min(rawFadeY, 540) : rawFadeY;
  const fadeH = wide ? Math.min(rawFadeH, 300) : rawFadeH;
  const C = P.cloud;
  const J = P.jade;
  // the veils' bodies first (the static plate only), their foaming cascade ribbons over them
  // (Tuck cascades cleanly behind Gate Road's climbing stone parapet & viaduct deck:
  //  - Kagami west shore veil (vx~44): +5px anchored at the cove lip
  //  - West & mid Gate Road climbing parapet (vx 180..1260, incl. Veil 3 at vx=1136 beside gate 130.4 H):
  //    +142px at play zoom (+106px at wide TESU LOD) so 0px white splash stubs peek above the bridge parapet
  //    across 1280x720/2560x1440, 1366x768, 1600x900 & 1920x1080 while still emerging cleanly behind Span 2's arch crown
  //  - East Gate Road Span 3 & Ink Palace west arch (vx >= 1420): +8px tucked directly beneath the overhanging
  //    mossy cliff lip so twin arch waterfalls pour organically over the grass brow (zero mid-cliff horizontal cutoff!))
  const landAt = (x: number): number => (p.land && x >= p.land[0] && x <= p.land[1] ? p.land[2] : Infinity);
  const lipDrop = (x: number): number => {
    // (east of NOTCH_X the notch carries the veil down through the cap: it starts at the notch's floor)
    if (x >= NOTCH_X) return -2;
    if (wide) return x <= 180 ? 5 : x < 920 ? 106 : x < 1060 ? 106 - ((x - 920) / 140) * 98 : 8;
    return x <= 180 ? 5 : x < 1260 ? 142 : 142 - ((x - 1260) / 160) * 134;
  };
  if (frame < 0) for (const t of threads) {
    if (!t.lead || !t.vw) continue;
    const vx = t.vx ?? t.x;
    const top = yAt(lip, vx) + lipDrop(vx);
    const end = wide
      ? Math.min(fadeY + fadeH * 0.85, top + (fadeY + fadeH - top) * (0.45 + 0.45 * t.life))
      : top + (fadeY + fadeH - top) * (0.15 + 0.85 * t.life) + 20;
    paintVeilBody(c, t, top, end, ledgesOf(t, end - top), p.w, landAt(vx));
  }
  for (const t of threads) {
    const cxv = t.vx ?? t.x;
    // (a thread through a notch starts on the notch's floor under it: the floor curves up at the notch's sides)
    const top = cxv >= NOTCH_X ? Math.min(yAt(lip, t.x), yAt(lip, cxv) + 4) + lipDrop(cxv) : yAt(lip, cxv) + lipDrop(cxv);
    const end = wide
      ? Math.min(fadeY + fadeH * 0.85, top + (fadeY + fadeH - top) * (0.45 + 0.45 * t.life))
      : top + (fadeY + fadeH - top) * (0.15 + 0.85 * t.life) + 20;
    const land = landAt(cxv);
    const vw = t.vw ?? 0;
    const uVeil = vw > 0 ? clamp((t.x - cxv) / vw, -1, 1) : 0;
    const reach = t.w + 10 + (t.lead ? vw * 2.6 : 0);
    if (!b.touches(Math.floor(c.X(Math.min(t.x, cxv) - reach)), Math.floor(c.Y(top)), Math.ceil(c.X(Math.max(t.x, cxv) + reach)), Math.ceil(c.Y(end)))) continue;
    const ledges = t.veil !== undefined ? ledgesOf(t, end - top) : [];
    const landStop = land < Infinity ? land + 6 : Infinity;
    const archVault = !wide && cxv > 180 && cxv < 1260;
    const Y0 = Math.max(b.oy, Math.floor(c.Y(top))), Y1 = Math.min(b.y1, Math.ceil(c.Y(Math.min(end, top + flowH, landStop))));
    // Smooth curved entry tucked beneath the overhanging moss lip (zero spiky jagged comb teeth)
    const startBelow = cxv >= NOTCH_X ? 0 : t.veil !== undefined ? 2.5 + 4.5 * uVeil * uVeil + 1.4 * hash1(3, t.seed) : 1;
    // Periodic 4-frame cascade cell length so frames 0..3 loop smoothly downward at 12 fps
    const L = 4 + Math.floor(hash1(t.seed, 3) * 4);
    const phase = (frame >= 0 ? frame : 0) * L;
    const cellOff = hash1(t.seed, 4) * 4;
    for (let y = Y0; y < Y1; y++) {
      const ly = c.ly(y + 0.5);
      const below = ly - top;
      if (below < startBelow) continue;
      const k = below / Math.max(1, end - top);
      // Soft rolling spray dissolution near lake landing (bug_01: never hard-clip on one horizontal row)
      const nearLand = land < Infinity ? clamp(1 - (land - ly) / 26, 0, 1.25) : 0;
      const [shift, wk, nearLedge] = t.veil !== undefined ? dropAt(ledges, below, t.seed - (t.seed % 97)) : [0, 1, 0];
      // Smooth billowing ledge-impact foam burst (rounded Gaussian envelope — zero flat stair-step cuts!)
      const ledgeFoam = below > 28 ? nearLedge : 0;
      const vc = t.veil !== undefined ? threadX({ ...t, x: cxv }, below) : 0;
      // Tuck outer ribbons smoothly inside the veil sheet while keeping individual braids articulated
      const cx = t.veil !== undefined ? vc + (threadX(t, below) - vc) * wk * 0.90 + shift : threadX(t, below);
      // Bounded braided ribbon width (capped so deep chasm threads stay distinct sculpted streams; slightly fuller on Kagami west cove)
      // (a veil through a notch leaves it at full width, a little fuller where it tips over, not a rounded cap)
      const notched = cxv >= NOTCH_X;
      const lipTaper = notched ? 1 + 0.3 * Math.max(0, 1 - (below - startBelow) / 8) : Math.min(1, (below - startBelow + 2) / 9);
      const coveFall = land < Infinity;
      const baseHalf = Math.min(coveFall ? 4.4 : 3.3, Math.max(0.85, (t.w * (coveFall ? 0.82 : 0.58) + (coveFall ? 0.55 : 0.34)) + Math.min(1.3, below * 0.0012))) * (0.75 + 0.25 * lipTaper);
      // Soft billowing mist taper over the bottom 44% of flowH (and wide-LOD end) so animated op.falls
      // sprites & wide chasm veils dissolve organically into mist plumes instead of blunt square tails!
      const flowTail = flowH < Infinity ? clamp((below - flowH * 0.44) / Math.max(1, flowH * 0.42), 0, 1) : 0;
      const wideTail = wide ? clamp((k - 0.46) / 0.50, 0, 1) : 0;
      const tailMix = Math.max(flowTail, wideTail);
      const half = Math.min(7.5, baseHalf * (1 + ledgeFoam * 0.95 + tailMix * 0.48) * (1 + nearLand * nearLand * 0.72));
      const xa = Math.floor(c.X(cx - half - 1.5)), xb = Math.ceil(c.X(cx + half + 1.5));
      for (let x = Math.max(xa, b.ox); x < Math.min(xb, b.x1); x++) {
        const lx = c.lx(x + 0.5);
        const u = (lx - cx) / Math.max(0.5, half);
        if (Math.abs(u) > 1.35) continue;
        // Organic billowy edge noise: 2-phase periodic half-cycle downward crossfade so 4-frame loop wraps 100% seamlessly (zero snap!)
        let mistN: number;
        if (frame >= 0) {
          const pfA = (frame & 3) / 4;
          const pfB = ((frame + 2) & 3) / 4;
          const wA = 0.5 - 0.5 * Math.cos(pfA * Math.PI * 2);
          mistN = wA * fbm(lx / 4.2, (ly - pfA * 2 * L) / 8.5, t.seed + 19, 2)
            + (1 - wA) * fbm(lx / 4.2, (ly - pfB * 2 * L) / 8.5, t.seed + 19, 2);
        } else {
          mistN = fbm(lx / 4.2, ly / 8.5, t.seed + 19, 2);
        }
        const landFade = nearLand > 0 ? clamp(1 - Math.max(0, nearLand - 0.55) * 1.3, 0, 1) * (0.62 + 0.38 * mistN) : 1;
        const frayFade = clamp(1 - Math.max(0, k - 0.58) * 1.9, 0, 1);
        const tailFade = tailMix > 0 ? Math.pow(Math.max(0, 1 - tailMix), 1.35) * (0.58 + 0.72 * mistN) : 1;
        const edgeMask = 1 - Math.abs(u) * (0.76 + 0.42 * (1 - mistN));
        const density = edgeMask * frayFade * landFade * tailFade + ledgeFoam * 0.42 * tailFade + nearLand * 0.28 * landFade;
        if (density < 0.30) continue;
        // Smoothly looping 4-frame vertical foam wave (modulus 4*L guarantees seamless loop!)
        const loopSpan = 4 * L;
        const yScroll = (((ly - phase) % loopSpan) + loopSpan) % loopSpan;
        const wave = Math.sin((yScroll / loopSpan) * Math.PI * 2 + cellOff * 1.57 + vnoise1(lx / 2.8, t.seed + 11) * 2.2);
        const cellI = Math.floor((yScroll / L + cellOff)) & 3;
        const foamCrest = wave > 0.56 || (wave > 0.22 && hash(cellI, Math.floor(lx * 0.85), t.seed) < 0.24);
        const midCrest = wave > 0.08 || mistN > 0.58;
        // Layered painterly cascade palette: crisp sunlit foam crests over translucent turquoise-jade streams & shaded cleft flanks
        // (Round 40 W19: organic noise-feathered stone-arch culvert shadow across Span 2 viaduct veils — zero horizontal step!)
        const vJit = archVault ? (mistN - 0.5) * 26 + uVeil * uVeil * 14 : 0;
        const vaultSh = archVault && below < 138 ? clamp(1 - Math.max(0, below - 46 + vJit) / 68, 0, 1) : 0;
        let col: number;
        if (vaultSh > 0.42 + (mistN - 0.5) * 0.24) {
          col = foamCrest ? J[2]! : midCrest ? J[3]! : (uVeil > 0.20 ? J[5]! : J[4]!);
        } else if (vaultSh > 0.14 + (mistN - 0.5) * 0.22) {
          col = foamCrest ? C[2]! : midCrest ? J[1]! : J[3]!;
        } else if (tailMix > 0.35) {
          col = (density > 0.54 && foamCrest) ? C[1]! : C[2]!;
        } else if (ledgeFoam > 0.28 || nearLand > 0.45) {
          col = (foamCrest && Math.abs(u) < 0.72) ? C[0]! : midCrest ? C[1]! : J[0]!;
        } else if (below - startBelow < 14) {
          // Round 83 (W-HUNT-83-02): Broken rocky cascade crest (cool jade-slate channels between foam strands —
          // kills stark flat white rectangle on East Cove cascade in 01l!)
          const strandBreak = vnoise1(lx / 3.4, t.seed + 23);
          col = (foamCrest && strandBreak > 0.48 && Math.abs(u) < 0.65) ? C[0]!
            : (midCrest && strandBreak > 0.34) ? C[1]!
            : uVeil > 0.15 ? J[2]! : J[1]!;
        } else if (Math.abs(u) > 0.78) {
          // Soft translucent turquoise-mist spray along ribbon margin
          col = (uVeil > 0.20 && u > 0) ? J[3]! : mistN > 0.54 ? C[2]! : J[1]!;
        } else if (uVeil > 0.24 && u > 0.12) {
          // Shaded east side of veil: deep cool turquoise-jade depth
          col = foamCrest ? C[2]! : midCrest ? J[2]! : J[3]!;
        } else if (coveFall) {
          // Silky cohesive painterly curtain on Kagami's west cove veil (soft braided aqua & sunlit foam — zero 1px vertical barcode!)
          col = foamCrest
            ? (u < 0.30 ? C[0]! : C[1]!)
            : midCrest
              ? (uVeil > 0.35 ? J[1]! : C[1]!)
              : (uVeil > 0.25 ? J[1]! : J[0]!);
        } else {
          // Braided core stream: sunlit white crests strictly on peaks over icy foam & translucent turquoise-jade water
          col = foamCrest
            ? (u < 0.22 && uVeil < 0.28 ? C[0]! : C[1]!)
            : midCrest
              ? (uVeil < 0.08 ? J[0]! : J[1]!)
              : (mistN > 0.42 ? J[2]! : J[3]!);
        }
        b.set(x, y, col);
      }
    }
  }
}

/** Cohesive layered foaming cascade sheet with wet rock cleft framing, ledge bursts, and rolling mist plumes. */
function paintVeilBody(c: PaintCtx, t: Thread, top: number, end: number, ledges: [number, number][], w: number, stop = Infinity): void {
  const b = c.buf;
  const C = P.cloud;
  const J = P.jade;
  const vw = t.vw ?? 0, vx = t.vx ?? t.x;
  const lead = { ...t, x: vx };
  if (!b.touches(Math.floor(c.X(vx - vw * 3.5)), Math.floor(c.Y(top)), Math.ceil(c.X(vx + vw * 3.5)), Math.ceil(c.Y(end)))) return;
  const stopEnd = stop < Infinity ? stop + 10 : Infinity;
  const archVault = c.d > 0.36 && vx > 180 && vx < 1260;
  const Y0 = Math.max(b.oy, Math.floor(c.Y(top))), Y1 = Math.min(b.y1, Math.ceil(c.Y(Math.min(end, stopEnd))));
  for (let y = Y0; y < Y1; y++) {
    const ly = c.ly(y + 0.5);
    const below = ly - top;
    const k = below / Math.max(1, end - top);
    const [shift, wk, nearLedge] = dropAt(ledges, below, t.seed - (t.seed % 97));
    const cx = threadX(lead, below) + shift;
    // Rolling splash-spray plume flaring smoothly where the veil lands in Kagami's lake
    const nearStop = stop < Infinity ? clamp(1 - (stop - ly) / 30, 0, 1.3) : 0;
    const stopFade = nearStop > 0.8 ? clamp(1 - (nearStop - 0.8) / 0.5, 0, 1) : 1;
    // Lower valley mist bloom & smooth billowing rock-shelf ledge impact spray bursts
    const bloom = Math.max(clamp((k - 0.52) * 1.9, 0, 1.35), nearStop * 0.95);
    const ledgeSplash = below > 28 ? nearLedge : 0;
    // Natural full-shoulder lip spillover + undulating rock-hugging flank silhouette (never a vertical ruler bar!)
    const lipK = Math.min(1, 0.86 + below / 24);
    const flankWobble = 1 + (vnoise1(below / 34, t.seed + 23) - 0.5) * 0.30 + (vnoise1(below / 13, t.seed + 29) - 0.5) * 0.16;
    const half = vw * (0.98 + 0.18 * k) * flankWobble * (1 + 0.78 * bloom * bloom + 0.48 * ledgeSplash) * wk * lipK;
    const sheet = Math.max(0, 1 - below / 22) * 0.55 + ledgeSplash * 0.78;
    const X0 = Math.max(b.ox, Math.floor(c.X(Math.max(-38, cx - half * 1.18)))), X1 = Math.min(b.x1, Math.ceil(c.X(Math.min(w + 38, cx + half * 1.18))));
    for (let x = X0; x < X1; x++) {
      const lx = c.lx(x + 0.5);
      const su = (lx - cx) / Math.max(1e-3, half);
      const u = Math.abs(su);
      if (u >= 1.16) continue;
      // Smooth curved spillover crest tucked neatly beneath the mossy cliff lip
      const lipCut = 2.5 * u * u + 2.2 * vnoise1(lx / 5.5, t.seed + 3);
      if (below < lipCut) continue;
      // Subtle cool wet rock cleft shading hugging the cascade's immediate flanks + crisp sunlit west lip bevel
      if (u >= 0.94 && u < 1.12 && bloom < 0.35 && nearStop < 0.3) {
        const wetN = vnoise(lx / 4.0, ly / 16, t.seed + 14);
        if (su < -0.98 && wetN > 0.62 && b.get(x, y) !== 0) {
          b.set(x, y, P.karst[3]!);
        } else if (wetN > 0.48 && b.get(x, y) !== 0) {
          b.set(x, y, wetN > 0.74 ? P.karst[7]! : P.karst[6]!);
        }
        continue;
      }
      if (u >= 1) continue;
      // Braided flowing water sheet + rolling cloud spray contours (ZERO flat chalk bars or Bayer screens!)
      const coveFall = stop < Infinity;
      const flow = fbm(lx / (coveFall ? 4.4 : 3.4), ly / 24 - (t.seed % 13), t.seed + 7, 2);
      const billow = fbm(lx / 7.5, ly / 9.5, t.seed + 8, 2);
      const braidFreq = coveFall ? 2.0 : vw > 16 ? 3.4 : vw > 9 ? 2.4 : 1.6;
      const braid = 0.5 + 0.5 * Math.sin(su * Math.PI * braidFreq + vnoise1(below / 38, t.seed + 33) * 3.4);
      // Let wet rock clefts peek gently between braided strands on deep chasm falls (never carve dark 1px barcode stripes on Kagami's short cove veil!)
      if (!coveFall && vw > 10 && braid < 0.16 && flow < 0.44 && ledgeSplash < 0.22 && bloom < 0.25 && nearStop < 0.25 && u < 0.72) {
        if (b.get(x, y) !== 0) b.set(x, y, flow < 0.30 ? P.karst[7]! : P.karst[6]!);
        continue;
      }
      const side = 1 - Math.pow(u, 2.0) * (0.68 + 0.52 * vnoise(lx / 4.2, ly / 16, t.seed + 9));
      const baseCov = bloom > 0.05 ? 0.54 + 0.46 * billow : coveFall ? 0.60 + 0.30 * flow + 0.14 * braid : 0.48 + 0.34 * flow + 0.22 * braid;
      const tailFade = c.d <= 0.36 ? Math.pow(clamp(1 - Math.max(0, k - 0.46) / 0.52, 0, 1), 1.35) * (0.68 + 0.55 * billow) : 1;
      const cov = (baseCov + 0.48 * sheet) * side * stopFade * tailFade * (0.76 + 0.24 * billow);
      if (cov < 0.36) continue;
      // Round 40 W19: organic noise-feathered stone-arch culvert shadow cast across Span 2 waterfall emergence (zero horizontal line!)
      const vJit = archVault ? (flow - 0.5) * 26 + (billow - 0.5) * 14 + u * u * 14 : 0;
      const vaultSh = archVault && below < 138 ? clamp(1 - Math.max(0, below - 46 + vJit) / 68, 0, 1) : 0;
      if (vaultSh > 0.42 + (billow - 0.5) * 0.24) {
        b.set(x, y, flow > 0.64 && braid > 0.50 ? J[2]! : flow > 0.42 ? J[3]! : su > 0.20 ? J[5]! : J[4]!);
        continue;
      }
      if (vaultSh > 0.14 + (billow - 0.5) * 0.22) {
        b.set(x, y, flow > 0.68 && braid > 0.55 ? C[2]! : flow > 0.46 ? J[1]! : flow > 0.28 ? J[2]! : J[3]!);
        continue;
      }
      // Outer soft misty wisp contour
      if (cov < 0.48) {
        b.set(x, y, (bloom > 0.25 || nearStop > 0.25 || ledgeSplash > 0.22) ? C[2]! : (su > 0.12 ? J[2]! : J[1]!));
        continue;
      }
      // Interior painterly waterfall shading: sunlit ledge-burst foam -> silky icy ribbons -> deep turquoise-jade hollows
      if (nearStop > 0.42 || ledgeSplash > 0.34) {
        b.set(x, y, billow > 0.52 ? C[0]! : billow > 0.34 ? C[1]! : J[0]!);
      } else if (coveFall) {
        // Silky cohesive painterly curtain on Kagami's west cove veil (soft braided aqua & foam — zero dark barcode gaps!)
        if (su > 0.45 && flow < 0.54) b.set(x, y, flow < 0.36 ? J[2]! : J[1]!);
        else if (su < -0.25 && flow > 0.50) b.set(x, y, flow > 0.64 ? C[0]! : C[1]!);
        else b.set(x, y, flow > 0.66 ? C[0]! : flow > 0.48 ? C[1]! : flow > 0.34 ? J[0]! : J[1]!);
      } else if (su > 0.36 && flow < 0.62) {
        b.set(x, y, flow < 0.36 ? J[3]! : flow < 0.50 ? J[2]! : J[1]!);
      } else if (su < -0.28 && flow > 0.50 && braid > 0.52) {
        b.set(x, y, flow > 0.68 ? C[0]! : C[1]!);
      } else if (braid < 0.34) {
        b.set(x, y, flow > 0.52 ? J[1]! : J[2]!);
      } else {
        b.set(x, y, flow > 0.74 && braid > 0.64 ? C[0]! : flow > 0.56 ? C[1]! : flow > 0.42 ? J[0]! : flow > 0.30 ? J[1]! : J[2]!);
      }
    }
  }
}

export const wall = definePainter<WallP>("op.wall", {
  bounds(p) {
    let mn = 0;
    for (let i = 1; i < (p.lip?.length ?? 0); i += 2) mn = Math.min(mn, p.lip![i]!);
    return [-40, mn - 20, p.w + 40, p.h + 4];
  },
  paint(c, p) {
    const wide = c.d <= 0.36;
    const rawFadeY = p.fadeY ?? p.h * 0.6;
    const rawFadeH = p.fadeH ?? p.h * 0.2;
    const rpKey = `wall-rock|${c.seed}|${p.w}|${p.h}|${wide ? 1 : 0}|${rawFadeY}|${rawFadeH}|${p.veg ?? ""}|${p.col ?? ""}|${p.bed ?? ""}|${p.lip ? p.lip.join(",") : ""}`;
    const rp = cached<RockP>(rpKey, () => {
      const lip = notchedLip(p, threadsOf(p, c.seed));
      // (round 4, the critic: "a 65 px column with a straight left edge" at the catch's right edge)
      // its west end breaks back up the face block by block, each block's corner stepping in or
      // out by its own amount at its own height, so the wall ends in chunks, never a ruled column
      const west: number[] = [];
      const r = rng(c.seed + 77);
      const ys: number[] = [];
      // Continue rugged stepped karst block profile all the way down into Shiraito; below ly=340
      // (where Kagami's cliff fades into valley mist), step organically with wider craggy recession
      // so zero straight vertical ruler cut ever appears at the west chasm edge!
      for (let yy = lip[1]! + 34 + r() * 24; yy < p.h - 20; yy += 22 + r() * 52) ys.push(yy);
      let x = -14;
      for (let i = ys.length - 1; i >= 0; i--) {
        const yStep = ys[i]!;
        const nx = yStep > 340 ? -18 + 38 * r() : -28 + 24 * r();
        west.push(x, yStep + 2, nx, yStep);
        x = nx;
      }
      // (the top block straight up under the lip's corner)
      west.push(x, lip[1]! + 30);
      return {
        top: lip,
        bottom: [p.w + 20, lip[lip.length - 1]! + 30, p.w + 10, p.h, -10, p.h, ...west, -20, lip[1]! + 30],
        cap: "grass", capH: 9, rough: 10, teeth: 0.15, veg: p.veg ?? 0.72, shade: 0.14, haze: 0.30,
        bare: notchesOf(threadsOf(p, c.seed)).flatMap(([vx, hw]) => [vx - hw - 4, vx + hw + 4]),
        // (round 5, the critic: "the blank lip face") smaller beds, so the face reads as bedded blocks with
        // lit ledges and dark joints even through the haze, not one smooth plate; chasmDepth deepens wet
        // basalt/granite slate contrast below Gate Road's arches so Shiraito Chasm pops dramatically!
        col: p.col ?? 14, bed: p.bed ?? 58, chasmDepth: 240,
        fadeY: wide ? Math.min(rawFadeY, 540) : rawFadeY,
        fadeH: wide ? Math.min(rawFadeH, 300) : rawFadeH,
      };
    });
    paintRock(c, rp);
    paintThreads(c, p, threadsOf(p, c.seed));
  },
});

export interface FallsP extends WallP {
  /** The wall piece's seed (the threads are its threads) and the slice of them this sprite shows. */
  wallSeed: number;
  /** How far below the lip the flow is animated, px (below, the plate's still threads go on). */
  flowH?: number;
  from: number;
  to: number;
  frame?: number;
}

/** The flow of some of the wall's threads, as an animated sprite over the static plate. */
export const falls = definePainter<FallsP>("op.falls", {
  bounds(p) {
    const T = threadsOf(p, p.wallSeed).slice(p.from, p.to);
    let x0 = Infinity, x1 = -Infinity;
    for (const t of T) { x0 = Math.min(x0, t.x - t.w - 20 - (t.vw ?? 0) * 0.3); x1 = Math.max(x1, t.x + t.w + 20 + (t.vw ?? 0) * 0.3); }
    let mn = 0;
    for (let i = 1; i < (p.lip?.length ?? 0); i += 2) mn = Math.min(mn, p.lip![i]!);
    let mx = 0;
    for (let i = 1; i < (p.lip?.length ?? 0); i += 2) mx = Math.max(mx, p.lip![i]!);
    return [x0, mn - 6, x1, Math.min((p.fadeY ?? p.h * 0.6) + (p.fadeH ?? p.h * 0.2) + 24, mx + 150 + (p.flowH ?? Infinity))];
  },
  paint(c, p) {
    const all = threadsOf(p, p.wallSeed);
    paintThreads(c, p, all.slice(p.from, p.to), p.frame ?? 0, p.flowH ?? Infinity, all);
  },
});

export interface SprayP {
  /** Width of the bloom along the wall's foot and its tallest plume, px; anchor at its left foot. */
  w: number;
  h: number;
  /** Where the veils land, [x, half width] along it (the plumes rise there; default spread). */
  at?: [number, number][];
  /** Churn frame (0..3). */
  frame?: number;
  /**
   * Where a rock face stands in the water along it, [x0, x1]: there its foot is wet, a dark band
   * with a broken bright waterline, under the spray (the face itself ends on the water there).
   */
  foot?: [number, number];
  /** Fallen chunks heaped at the foot, [x0, x1]: wet blocks of different sizes standing in the water, foam lapping between. */
  chunks?: [number, number];
}

/** Organic noise-feathered edge threshold (zero 4x4 Bayer checkerboard grid). */
const edgeN = (x: number, y: number, k: number): number => vnoise(x / (k * 1.8 + 0.5), y / (k * 1.8 + 0.5), 4099);

/**
 * A heap of fallen limestone chunks: blocks of very different sizes, hand-wobbly, the nearer
 * (lower) ones bigger, each with a lit top ledge toward the sun, a wet dark face and a dark
 * joint where it sits on the next. `top(lx)` is the heap's top, `bot(lx)` its bottom (local y).
 */
function rubble(c: PaintCtx, x0: number, x1: number, top: (lx: number) => number, bot: (lx: number) => number, seed: number, wet: (ly: number) => number): void {
  const b = c.buf, d = c.d, K = Math.max(1, Math.round(d));
  const X0 = Math.max(b.ox, Math.floor(c.X(x0))), X1 = Math.min(b.x1, Math.ceil(c.X(x1)));
  for (let x = X0; x < X1; x++) {
    const lx = c.lx(x + 0.5);
    const t0 = top(lx), b0 = bot(lx);
    if (b0 <= t0) continue;
    for (let y = Math.max(b.oy, Math.floor(c.Y(t0))); y < Math.min(b.y1, Math.ceil(c.Y(b0))); y++) {
      const ly = c.ly(y + 0.5);
      // which block: rows of blocks, bigger lower down, each row's joints at their own places
      const depth = ly - t0;
      const rowH = 4 + 0.12 * Math.max(0, depth);
      const dd = depth + 2 * vnoise1(lx / 9, seed + 1);
      const row = Math.floor(dd / rowH);
      const inRow = dd - row * rowH;
      const bw = rowH * (1.3 + 1.6 * hash1(row, seed + 2));
      const off = hash1(row, seed + 3) * bw;
      const bi = Math.floor((lx + off) / bw);
      const inB = (lx + off) - bi * bw;
      // (the joints: a dark crack between blocks, a lit lip on each block's top)
      const tone = hash1(bi * 31 + row, seed + 4);
      let col: number;
      if (inB < 0.8 / d + 0.3 || inRow > rowH - 0.9 / d - 0.2) col = P.karst[8]!;
      else if (inRow < 1.1 / d + 0.2 && inB < bw * 0.75) col = tone > 0.5 ? P.karst[4]! : P.karst[5]!;
      else col = inB < 1.8 / d + 0.4 ? P.karst[5]! : tone > 0.6 ? P.karst[6]! : P.karst[7]!;
      // wet and darker toward the water; algae in the wettest cracks
      if (wet(ly) > 0.5 && col !== P.karst[8]) col = vnoise(lx / 2, ly / 4, seed + 5) > 0.7 ? P.moss[6]! : P.karst[7]!;
      // (its outline: organic noise-feathered 1px edge where it meets what is behind it)
      if ((ly - t0) * d < K && edgeN(x, y, K) >= 0.52) continue;
      b.set(x, y, col);
    }
  }
}

/**
 * Spray rising where falls land in water or mist: over each landing a boil of white water on
 * the surface and a plume above it, flaring as it rises and drifting a little east on the
 * wind, lumpy at three scales, solid where it is dense, one cell of dither only on its edges,
 * between the plumes nothing (never a band along the wall). Where a face stands in the water,
 * its wet foot under it, and fallen chunks heaped there with foam lapping between them (the
 * lake mirrors them all, breaking up the face's flat reflection). Its frames churn it slowly.
 */
export const spray = definePainter<SprayP>("op.spray", {
  bounds(p) {
    const x1 = Math.max(p.w + p.h * 0.8 + 2, p.chunks ? p.chunks[1] + 10 : 0);
    const x0 = Math.min(-p.h * 0.8 - 2, p.chunks ? p.chunks[0] - 8 : 0);
    return [x0, -p.h * 1.3 - 2, x1, 2];
  },
  paint(c, p) {
    const b = c.buf, seed = c.seed, d = c.d, K = Math.max(1, Math.round(d));
    const f = (p.frame ?? 0) & 3;
    const C = P.cloud;
    const at = p.at ?? [[p.w * 0.2, p.h * 0.4], [p.w * 0.55, p.h * 0.6], [p.w * 0.85, p.h * 0.35]];
    const X0 = Math.max(b.ox, Math.floor(c.X(-p.h * 0.8))), X1 = Math.min(b.x1, Math.ceil(c.X(p.w + p.h * 0.8)));
    const Y0 = Math.max(b.oy, Math.floor(c.Y(-p.h * 1.3))), Y1 = Math.min(b.y1, Math.ceil(c.Y(0)));
    // Seamless 4-frame periodic phases: 2-phase rising billow crossfade + circular surface-boil orbit (zero loop-wrap snap!)
    const pfA = f / 4;
    const pfB = ((f + 2) & 3) / 4;
    const wA = 0.5 - 0.5 * Math.cos(pfA * Math.PI * 2);
    const wB = 1 - wA;
    const ang = pfA * Math.PI * 2;
    const oxC = Math.cos(ang) * 0.65, oyC = Math.sin(ang) * 0.65;
    // the wet foot of the face standing in the water: a dark band whose top wanders, darker at
    // the waterline, a bright line broken where the water laps it
    if (p.foot) {
      const [fx0, fx1] = p.foot;
      for (let x = Math.max(b.ox, Math.floor(c.X(fx0))); x < Math.min(b.x1, Math.ceil(c.X(fx1))); x++) {
        const lx = c.lx(x + 0.5);
        const wf = (3 + 4 * vnoise1(lx / 6, seed + 6) + 3 * vnoise1(lx / 19, seed + 7)) * Math.min(1, (lx - fx0) / 4 + 0.3);
        for (let y = Math.max(b.oy, Math.floor(c.Y(-wf))); y < Math.min(b.y1, Math.ceil(c.Y(0))); y++) {
          const a = -c.ly(y + 0.5);
          if (a < 1 / c.d) { b.set(x, y, vnoise1(lx / 2.5, seed + 8) > 0.55 ? C[2]! : P.karst[8]!); continue; }
          b.set(x, y, a < wf * 0.45 ? P.karst[8]! : vnoise(lx / 2, a / 4, seed + 9) > 0.7 ? P.moss[6]! : P.karst[7]!);
        }
      }
    }
    // fallen chunks standing in the water at the foot, of very different sizes, foam between
    if (p.chunks) {
      const [cx0, cx1] = p.chunks;
      const hgt = (lx: number): number => {
        // (a few big blocks, more small ones, gaps where the water runs in)
        const q = lx / 9 + vnoise1(lx / 31, seed + 20) * 2;
        const cell = Math.floor(q);
        const v = hash1(cell, seed + 21);
        if (v < 0.22) return 0;
        const big = v > 0.8 ? 14 + 6 * hash1(cell, seed + 22) : 4 + 7 * hash1(cell, seed + 22);
        const fr = q - cell;
        return big * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, fr * 1.15))), 0.35) * (0.85 + 0.3 * vnoise1(lx / 3, seed + 23));
      };
      rubble(c, cx0, cx1, (lx) => -hgt(lx), () => 0.6, seed + 24, (ly) => (ly > -3 ? 1 : 0));
      // foam lapping round them: lumps on the water, brightest at the chunks' feet
      for (let x = Math.max(b.ox, Math.floor(c.X(cx0 - 6))); x < Math.min(b.x1, Math.ceil(c.X(cx1 + 8))); x++) {
        const lx = c.lx(x + 0.5);
        const fh = (0.6 + 2.6 * (0.5 + 0.5 * Math.sin(lx * 0.42 + ang + vnoise1(lx / 7, seed + 25) * 3))) * (hgt(lx) > 0 ? 0.7 : 1.2);
        for (let y = Math.max(b.oy, Math.floor(c.Y(-fh))); y < Math.min(b.y1, Math.ceil(c.Y(0.2))); y++) {
          const a = -c.ly(y + 0.5);
          if (a > fh - 1 / d && edgeN(x, y, K) >= 0.52) continue;
          b.set(x, y, a > fh * 0.5 ? C[0]! : C[1]!);
        }
      }
    }
    for (let x = X0; x < X1; x++) {
      const lx = c.lx(x + 0.5);
      // a plume over each landing (nothing between them: never a band along the wall)
      let top = 0, onBoil = 0;
      for (const [ax, hw] of at) {
        onBoil = Math.max(onBoil, 1 - Math.abs(lx - ax) / (hw * 1.25));
        const u = (lx - ax) / (hw * 1.6 + p.h * 0.3);
        if (u <= -1 || u >= 1) continue;
        top = Math.max(top, p.h * (1 - u * u) ** 1.5 * (0.55 + 0.45 * hash1(Math.round(ax), seed + 2)));
      }
      if (top <= 0.5) continue;
      // its foot wanders and frays: it rises off the water, never sits on a line
      const foot = p.h * 0.12 * vnoise1(lx / (p.h * 0.3), seed + 4);
      for (let y = Y0; y < Y1; y++) {
        const a = -c.ly(y + 0.5);
        if (a > top * 1.25) continue;
        // density: falling with height, broken by seamlessly rising periodic billows across all 4 frames;
        // the boil on the water at the landing solid and bright, its own lumpy top
        const uN = lx / (p.h * 0.35), vN = a / (p.h * 0.25);
        const n = (wA * fbm(uN + oxC * 0.35, vN + oyC * 0.18 - pfA * 1.6, seed + 3, 3)
          + wB * fbm(uN + oxC * 0.35, vN + oyC * 0.18 - pfB * 1.6, seed + 3, 3)) - 0.5;
        const boilWave = 0.5 + 0.5 * Math.sin(lx * 0.45 + ang + vnoise1(lx / 5, seed + 5) * 3.2);
        const boil = onBoil > 0 ? top * (0.1 + 0.16 * Math.sqrt(onBoil) * (0.5 + boilWave)) : 0;
        if (a < boil && a >= 0) { b.set(x, y, a > boil - 1.5 / c.d ? C[0]! : n > 0.05 ? C[1]! : P.jade[0]!); continue; }
        const cov = Math.min((1 - a / top) * 1.25, (a - foot) / (p.h * 0.22)) + n * 1.15;
        if (cov >= 0.84) { b.set(x, y, (n > 0.18 && a < top * 0.58) ? C[0]! : a > top * 0.52 ? P.jade[0]! : C[1]!); continue; }
        // Soft feathery aqua-mist crown tips (replaces jagged solid white triangle spikes!)
        if (cov >= 0.66 && n > -0.06) b.set(x, y, a < top * 0.45 ? C[2]! : P.jade[1]!);
      }
    }
  },
});

/**
 * How many flow groups the wall had when its threads were laid out one by one (before the
 * veils): the same rng sequence and the same grouping by maxW. Gate Road places one flow sprite
 * per group without explicit seeds, so the count must not change, or every section built after
 * it would be reseeded.
 */
function legacyGroupCount(p: WallP, seed: number, maxW: number): number {
  return cached(`legacygroups|${seed}|${p.w}|${p.falls}|${maxW}`, () => {
    const r = rng(seed + 501);
    const per = p.falls ?? 1.6;
    const xs: number[] = [];
    for (let x = 8; x < p.w - 8;) {
      const n = 1 + Math.floor(r() * r() * 7);
      const veil = r() < 0.12;
      let gx = x;
      for (let i = 0; i < n; i++) {
        xs.push(gx);
        // (width, life and seed drew from the sequence in this order)
        if (veil && i === 0) r(); else { r(); r(); }
        if (r() < 0.3) r(); else r();
        r();
        gx += 2.5 + r() * 6;
      }
      x = gx + (100 / per) * (0.3 + 1.4 * r()) * n * 0.5;
    }
    let count = 0, a = 0;
    for (let i = 1; i <= xs.length; i++) {
      if (i === xs.length || xs[i]! - xs[a]! > maxW) { count++; a = i; }
    }
    return count;
  });
}

/**
 * Groups of threads for the flow sprites: [from, to) index ranges, always as many as the wall
 * had before its threads were gathered into veils (see legacyGroupCount), split at the widest
 * gaps so a veil stays in one sprite wherever it can.
 */
export function threadGroups(p: WallP, seed: number, maxW = 60): [number, number][] {
  const T = threadsOf(p, seed);
  const n = legacyGroupCount(p, seed, maxW);
  if (!T.length) return [];
  const gaps: number[] = [];
  for (let i = 1; i < T.length; i++) gaps.push(i);
  gaps.sort((a, b) => (T[b]!.x - T[b - 1]!.x) - (T[a]!.x - T[a - 1]!.x) || a - b);
  const cuts = gaps.slice(0, Math.max(0, Math.min(n, T.length) - 1)).sort((a, b) => a - b);
  const out: [number, number][] = [];
  let a = 0;
  for (const c of cuts) { out.push([a, c]); a = c; }
  out.push([a, T.length]);
  // (fewer threads than groups: the last thread's group repeats, painting the same pixels)
  while (out.length < n) out.push([T.length - 1, T.length]);
  return out;
}
