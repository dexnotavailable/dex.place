// Tsuji 辻, the Chain Stair and the Peak, Kumoji's east stretch and the East Pavilion (GDK A.3,
// Shanshui; the clock's 5:40 to 7:20). Layout and systems first, neutral stand-ins (flat values,
// simple silhouettes) for the region's owner to dress later.
//
// - Tsuji: the post town where す's crossbar meets its vertical: a street of houses on the
//   rampart, a rest shrine at the crossroads, the bamboo flume's dry mouth and the Sky Well lift's
//   top station (both shortcuts that open from their far ends, later), and the needle.
// - The Chain Stair: switchback flights cut up the needle's face from the street (hop onto the
//   first step) to the Peak, a summit shrine on its top, the highest walkable point. Going down,
//   each landing leads on down the next flight.
// - Kumoji's east stretch on to the East Pavilion: a viewing pavilion wrapped round a lone pillar,
//   its galleries stacked up its sides, reached by a plank bridge; the kite station at its top
//   (the Kite Line to the Peak comes later).

import { h } from "../../config.ts";
import type { WorldBuilder } from "../build.ts";
import { FALL_FRAMES } from "../../art/painters/shanshui.ts";
import { KUMOJI_X1, TSUJI_Y } from "./shanshui.ts";

/** Where the East Pavilion pillar's waterfall runs across its flow layer's depths (local px; see the pillar below). */
export const EP_FALL_SPAN: [number, number] = [26, 186];
import { ringTop } from "./yuemen.ts";

/**
 * Open-arcade imperial viaduct stretch: registers the exact same stone walk and supporting
 * Zhangjiajie monolith pillars as shanshui's rampart, WITHOUT placing a solid flat-grey `mass`
 * slab behind `tsuji.causeway` so its carved barrel-vault archways open cleanly onto the gorge.
 */
function viaductRampart(b: WorldBuilder, road: number[], name: string, pillars: [number, number][]): (x: number) => number {
  b.walk(road, { surface: "stone", depth: h(2.6), name });
  const x0 = road[0]!, x1 = road[road.length - 2]!;
  const yAt = (x: number): number => {
    for (let i = 2; i < road.length; i += 2) {
      if (x <= road[i]! || i === road.length - 2) {
        return road[i - 1]! + ((x - road[i - 2]!) / (road[i]! - road[i - 2]!)) * (road[i + 1]! - road[i - 1]!);
      }
    }
    return road[1]!;
  };
  for (const [x, w] of pillars) {
    // Seat monolith tops cleanly behind the lower viaduct deck sill (h(2.42) < h(2.6) deck depth)
    // so there is zero gap beneath the viaduct and zero horizontal slab cutting across open arches.
    const top = yAt(Math.min(x1, Math.max(x0, h(x)))) + h(2.42);
    b.piece("play", "pillar", h(x), top, { w: h(w), h: h(226) - top, shoulder: true }, { z: -2 });
  }
  return yAt;
}

/** Tsuji's street, and where Kumoji goes on east of it. */
export const TSUJI_X1 = h(410);
/** The needle (the vertical's top): its sides, and the Peak on its top. */
export const NEEDLE_X0 = h(367.6), NEEDLE_X1 = h(376.4);
export const PEAK_Y = h(31.6);
/** The East Pavilion's lone pillar, and the bridge's ends. */
const PAV_X0 = h(454.4), PAV_X1 = h(462.4), PAV_Y = h(71.4);

export function tsuji(b: WorldBuilder): void {
  // --- the street: weathered imperial sky-causeway masonry, carved back stone parapet, crossroads
  // tea pavilions & wayside rest shrine, and covered glazed-jade gallery arcade aligned cleanly between bays
  const yT = viaductRampart(b, [KUMOJI_X1, TSUJI_Y, TSUJI_X1, TSUJI_Y], "tsuji", [[386, 4.2], [399, 3.6]]);
  // One continuous weathered-stone imperial sky-causeway spanning Tsuji's flat crossroads AND the climbing
  // kumoji-east ramp (362..448 H) so the 410 H transition has 0 seam, 0 sliced arch, and 0 beige cutoff!
  // Round 39 W18: include 340.4 H (Yuemen west column), 372.0 H (Peak Needle), and 446.0 H (east bridgehead karst spur)
  // so 340.4..372.0 H & 372.0..386.0 H span cleanly as sweeping Song Zhaozhou stone arches with ZERO floating piers!
  b.piece("play", "tsuji.causeway", KUMOJI_X1, TSUJI_Y, {
    w: h(448) - KUMOJI_X1,
    depth: h(2.6),
    pts: [0, 0, TSUJI_X1 - KUMOJI_X1, 0, h(430) - KUMOJI_X1, -h(1.4), h(448) - KUMOJI_X1, h(71.6) - TSUJI_Y],
    piers: [340.4, 372.0, 386, 399, 416, 429, 442, 446.0].map((x) => h(x) - KUMOJI_X1),
  }, { z: -0.5 });
  // crossroads tea inns, lantern/scroll merchant shops & Sky Well lift headhouse (scaled heroically vs Zhusha!)
  const tsujiInns: [number, number, number, number][] = [
    [382.0, 240, 222, 0],
    [393.0, 244, 232, 1],
    [397.8, 208, 210, 2],
    [401.7, 224, 212, 0],
  ];
  // Round 66 P46: 0px-flush outer roof-horn bronze wind-bells for all 4 Tsuji Crossroads inns (`tsuji-inn-bell-{0..3}-{w,e}`,
  // explicit fresh seeds 7919 * 8060..8067 -> 0 reseed; strictly 0px overlap w/ gallery columns, corner lanterns & walls!)
  const tsujiInnBells: readonly [[number, number, -1 | 1], [number, number, -1 | 1]][] = [
    [[-141, -170, -1], [140, -170,  1]],
    [[-139, -175,  1], [139, -176, -1]],
    [[-120, -159,  1], [119, -159, -1]],
    [[-133, -162, -1], [129, -161, -1]],
  ];
  // Round 76 (W-HUNT-76-02 #1): Replace all 4 procedural fillRect Tsuji Crossroads inns with fine-1:1 NB3 `tsuji-tea-inn-{a,b}`!
  // Mounted under: true behind Tsuji's covered canopy columns & NPCs; legacy pieces (minLevel: 99) & overlays (hidden: true) kept for tests!
  tsujiInns.forEach(([xh, w, hh, variant], i) => {
    const ix = h(xh), iy = yT(ix);
    b.piece("play", "tsuji.house", ix, iy, { w, h: hh, variant, noNoren: true }, { z: 0, minLevel: 99 });
    b.sprite({
      id: `tsuji-tea-inn-art-${i}`, plane: "play", under: true, kind: "frames",
      x: ix, y: iy,
      p: { sets: [{ level: 1.0, base: i === 2 ? "/art/parts/tsuji-tea-inn-c/" : i % 2 === 0 ? "/art/parts/tsuji-tea-inn-a/" : "/art/parts/tsuji-tea-inn-b/" }], reach: 300 },
      frames: 1, fps: 1, frame: 0, flip: i === 1, reflect: false, seed: 7919 * (7750 + i),
    });
    b.sprite({ id: `tsuji-shoji-${i}`, plane: "play", kind: "tsuji.shojiglow", x: ix, y: iy, p: { w, h: hh, variant, phase: (i * 0.27) % 1 }, frames: 8, fps: 4, hidden: true, reflect: false, seed: 7919 * (7700 + i) });
    const [[dxW, dyW, dirW], [dxE, dyE, dirE]] = tsujiInnBells[i]!;
    b.sprite({ id: `tsuji-inn-bell-${i}-w`, plane: "play", kind: "op.eavebell", x: ix + dxW, y: iy + dyW, p: { phase: (0.10 + i * 0.21) % 1, dir: dirW }, frames: 8, fps: 5, hidden: true, reflect: false, seed: 7919 * (8060 + i * 2) });
    b.sprite({ id: `tsuji-inn-bell-${i}-e`, plane: "play", kind: "op.eavebell", x: ix + dxE, y: iy + dyE, p: { phase: (0.58 + i * 0.21) % 1, dir: dirE }, frames: 8, fps: 5, hidden: true, reflect: false, seed: 7919 * (8061 + i * 2) });
  });
  // imperial glazed-jade covered gallery canopy raised to h(3.38) (~324px) with oxblood columns cleanly BETWEEN shop bays;
  // hanging lanterns & billowing crimson/gold silk banners run as live 8-frame sprite `tsuji-canopy-life`!
  const tsujiCols = [0, 3.8, 6.2, 8.6, 11.4, 14.6, 16.4, 19.2, 23.2, 26.8].map((v) => h(v));
  b.piece("play", "canopy", h(380), TSUJI_Y, { w: h(26.8), h: h(3.38), cols: tsujiCols, jade: true, lanterns: false, banners: false }, { z: 2 });
  b.sprite({ id: "tsuji-canopy-life", plane: "play", kind: "tsuji.canopy.life", x: h(380), y: TSUJI_Y, p: { w: h(26.8), h: h(3.38), cols: tsujiCols }, frames: 8, fps: 5, reflect: false });
  // Round 55 P35: Twin antique-bronze eave wind-bells bolted 0px flush onto Tsuji covered gallery outer west & east jade horns!
  b.sprite({ id: "tsuji-gallery-bell-w", plane: "play", kind: "op.eavebell", x: h(380) - 27, y: TSUJI_Y - h(3.38) - 12, p: { phase: 0.14, dir: -1 }, frames: 8, fps: 5, reflect: false, seed: 7919 * 7990 });
  b.sprite({ id: "tsuji-gallery-bell-e", plane: "play", kind: "op.eavebell", x: h(380) + h(26.8) + 27, y: TSUJI_Y - h(3.38) - 12, p: { phase: 0.62, dir: 1 }, frames: 8, fps: 5, reflect: false, seed: 7919 * 7991 });
  // crossroads rest shrine (bench, live swaying antique bronze bell, rainwater stone basin, shide rope)
  b.usable({ id: "tsuji-shrine", x0: h(386.6), y0: TSUJI_Y - h(1.8), x1: h(388.2), y1: TSUJI_Y, label: "the rest shrine", action: { kind: "say", text: "A rest shrine at the crossroads: a bench, a bell, a bowl of rainwater. You sit a moment and catch your breath." } });
  // Round 77 (W-HUNT-77-03 #1): Replace procedural fillRect `tsuji.shrine` w/ fine-1:1 NB3 `tsuji-bell-shrine` (32px cool-slate plinth skirt);
  // keep legacy `tsuji-shrine-life` hidden (exact ID/seed preserved) & align twin jade-horn wind-bells 0px flush (±110, -140)!
  b.piece("play", "tsuji.shrine", h(387.4), TSUJI_Y, { w: 164, h: 186, live: true }, { z: 1, minLevel: 99 });
  b.sprite({
    id: "tsuji-bell-shrine-art", plane: "play", under: true, kind: "frames",
    x: h(387.4), y: TSUJI_Y,
    p: { sets: [{ level: 1.0, base: "/art/parts/tsuji-bell-shrine/" }], reach: 280 },
    frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 8090,
  });
  b.sprite({ id: "tsuji-shrine-life", plane: "play", kind: "tsuji.shrine.life", x: h(387.4), y: TSUJI_Y, p: { w: 164, h: 186 }, frames: 8, fps: 6, hidden: true, reflect: false });
  // Round 61 P41 / Round 77: Twin bronze wind-bells bolted 0px flush onto NB3 Tsuji Crossroads shrine jade roof horns (explicit seeds -> 0 reseed!)
  b.sprite({ id: "tsuji-shrine-bell-w", plane: "play", kind: "op.eavebell", x: h(387.4) - 110, y: TSUJI_Y - 140, p: { phase: 0.18, dir: -1 }, frames: 8, fps: 5, reflect: false, seed: 7919 * 8010 });
  b.sprite({ id: "tsuji-shrine-bell-e", plane: "play", kind: "op.eavebell", x: h(387.4) + 110, y: TSUJI_Y - 140, p: { phase: 0.66, dir: 1 }, frames: 8, fps: 5, reflect: false, seed: 7919 * 8011 });
  // Giant Abbot Gen (`1.46x` canon monk) beside the crossroads rest shrine, nudged cleanly clear of shrine east eave (Round 29 Addendum)
  b.sprite({ id: "abbot-gen", plane: "play", kind: "seo", x: h(388.95), y: TSUJI_Y, p: {}, frames: 1, flip: true, reflect: false, seed: 7919 * 7506 });
  // (Dex 12-09, the revealing cast away from the start) Ren from the Hall's Long Gallery, by the flume's mouth, and
  // Mizuha (id "kite-master"), the shrine maiden, from Shiraito, on the street east of the rest shrine
  b.sprite({ id: "ren", plane: "play", kind: "seo", x: h(382.2), y: TSUJI_Y, p: {}, frames: 1, flip: false, reflect: false, seed: 7919 * 7504 });
  b.sprite({ id: "kite-master", plane: "play", kind: "seo", x: h(392.7), y: TSUJI_Y, p: {}, frames: 1, flip: true, reflect: false, seed: 7919 * 7510 });
  // Round 80 (W-HUNT-80-05): Upgrade Tsuji Crossroads stone lantern to fine-1:1 NB3 `imperial-lantern-pillar-md`!
  b.piece("play", "court.lanternpillar", h(384.9), TSUJI_Y, { h: 168, lit: true, s: 0.88 }, { z: 1, minLevel: 99 });
  b.sprite({ id: "tsuji-lantern-nb3", plane: "play", kind: "frames", x: h(384.9), y: TSUJI_Y, p: { sets: [{ level: 1.0, base: "/art/parts/imperial-lantern-pillar-md/" }], reach: 220 }, frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 8128 });
  // Kept hidden for hall.test.mjs P31 flame-contract parity while NB3 lantern owns its firebox glow!
  b.sprite({ id: "tsuji-lantern-flame", plane: "play", kind: "court.lanternflame", x: h(384.9), y: TSUJI_Y, p: { h: 168, s: 0.88, phase: 0.24 }, frames: 8, fps: 5, hidden: true, reflect: false, seed: 7919 * 7974 });
  // Round 84 (W-HUNT-84-06): Cross-world free propagation of R83 fine-1:1 NB3 cedar barrel, crate & celadon jars (minLevel: 99 keeps exact seed slots!)
  b.piece("play", "op.barrel", h(383.35), TSUJI_Y, { h: 36, ladle: true }, { z: 1, minLevel: 99 });
  b.piece("play", "crate", h(395.3), TSUJI_Y, { w: 36, h: 32 }, { z: 1, minLevel: 99 });
  b.piece("play", "jar", h(395.8), TSUJI_Y, { h: 28, glaze: "celadon" }, { z: 1, minLevel: 99 });
  b.piece("play", "jar", h(396.15), TSUJI_Y, { h: 22, glaze: "ink" }, { z: 1, minLevel: 99 });
  b.sprite({ id: "tsuji-barrel-nb3", plane: "play", kind: "frames", x: h(383.35), y: TSUJI_Y, p: { sets: [{ level: 1.0, base: "/art/parts/terrace-supply-barrel/" }], reach: 80 }, frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 8184 });
  b.sprite({ id: "tsuji-crate-nb3", plane: "play", kind: "frames", x: h(395.3), y: TSUJI_Y, p: { sets: [{ level: 1.0, base: "/art/parts/terrace-supply-crate/" }], reach: 64 }, frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 8185 });
  b.sprite({ id: "tsuji-jar-w-nb3", plane: "play", kind: "frames", x: h(395.8), y: TSUJI_Y, p: { sets: [{ level: 1.0, base: "/art/parts/terrace-celadon-jar/" }], reach: 64 }, frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 8186 });
  b.sprite({ id: "tsuji-jar-e-nb3", plane: "play", kind: "frames", x: h(396.18), y: TSUJI_Y + 4, p: { sets: [{ level: 1.0, base: "/art/parts/terrace-celadon-jar/" }], reach: 64 }, frames: 1, fps: 1, frame: 0, flip: true, reflect: false, seed: 7919 * 8187 });
  // Round 81 (W-HUNT-81-05): Upgrade Tsuji Crossroads bench to fine-1:1 NB3 `terrace-stone-bench-sm`!
  b.piece("play", "op.bench", h(399.5), TSUJI_Y, { w: 86 }, { z: 1, minLevel: 99 });
  b.sprite({
    id: "tsuji-bench-nb3", plane: "play", kind: "frames",
    x: Math.round(h(399.5) + 43), y: TSUJI_Y,
    p: { sets: [{ level: 1.0, base: "/art/parts/terrace-stone-bench-sm/" }], reach: 140 },
    frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 8147,
  });
  // the bamboo flume's mouth: the way down to Yuemen, one way (sections/yuemen.ts)
  b.usable({ id: "tsuji-flume", x0: h(378.8), y0: TSUJI_Y - h(1.4), x1: h(380.4), y1: TSUJI_Y, label: "ride the flume down", action: { kind: "ride", ride: "flume", dir: 1 } });
  // Round 76 (W-HUNT-76-02 #1): Replace procedural Sky Well lift headhouse with fine-1:1 NB3 `tsuji-headhouse-pavilion`!
  b.piece("play", "tsuji.house", h(405.0), TSUJI_Y, { w: 236, h: 232, variant: 3 }, { z: 0, minLevel: 99 });
  b.sprite({
    id: "tsuji-headhouse-pavilion-art", plane: "play", under: true, kind: "frames",
    x: h(405.0), y: TSUJI_Y,
    p: { sets: [{ level: 1.0, base: "/art/parts/tsuji-headhouse-pavilion/" }], reach: 320 },
    frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 7755,
  });
  b.sprite({ id: "tsuji-shoji-4", plane: "play", kind: "tsuji.shojiglow", x: h(405.0), y: TSUJI_Y, p: { w: 236, h: 232, variant: 3, phase: 0.58 }, frames: 8, fps: 4, hidden: true, reflect: false, seed: 7919 * 7704 });
  b.sprite({ id: "tsuji-headhouse-bell-w", plane: "play", kind: "op.eavebell", x: h(405.0) - 138, y: TSUJI_Y - 176, p: { phase: 0.22, dir: -1 }, frames: 8, fps: 5, hidden: true, reflect: false, seed: 7919 * 8054 });
  b.sprite({ id: "tsuji-headhouse-bell-e", plane: "play", kind: "op.eavebell", x: h(405.0) + 138, y: TSUJI_Y - 176, p: { phase: 0.70, dir: 1 },  frames: 8, fps: 5, hidden: true, reflect: false, seed: 7919 * 8055 });
  b.usable({ id: "skywell-lift-top", x0: h(404.0), y0: TSUJI_Y - h(2.0), x1: h(406.0), y1: TSUJI_Y, label: "the Sky Well lift", action: { kind: "say", text: "The Sky Well lift's cage is down at the bottom of the well, chained. It opens from the floor." } });
  b.spawn({ id: "tsuji", x: h(390), y: TSUJI_Y, facing: 1 });
  b.place({ id: "tsuji", name: "Tsuji", x0: KUMOJI_X1 + h(2), x1: TSUJI_X1, y0: h(66), y1: h(90), title: "place", spawn: "tsuji" });

  chainStair(b);
  eastward(b);

  // --- the frames: the town narrow at play zoom (horizon lifted so Bell & Drum sky palaces stay unclipped);
  // the stair a little wide, looking up the needle
  b.track({ id: "tsuji", x0: KUMOJI_X1, x1: TSUJI_X1, y0: h(70), y1: h(100), bounds: [h(240), h(480)], keys: [
    { x: KUMOJI_X1, zoom: 1, anchor: 0.69, horizon: 0.45, lead: 0.06 },
    { x: TSUJI_X1, zoom: 1, anchor: 0.69, horizon: 0.45, lead: 0.06 },
  ] });
  b.track({ id: "chain-stair", x0: NEEDLE_X0 - h(3), x1: NEEDLE_X1 + h(3), y0: h(25), y1: TSUJI_Y - h(0.8), keys: [
    { x: NEEDLE_X0 - h(3), zoom: 0.78, anchor: 0.55, horizon: 0.4, lead: 0, fixX: (NEEDLE_X0 + NEEDLE_X1) / 2 },
    { x: NEEDLE_X1 + h(3), zoom: 0.78, anchor: 0.55, horizon: 0.4, lead: 0, fixX: (NEEDLE_X0 + NEEDLE_X1) / 2 },
  ] });
}

/** The Chain Stair: [x of the foot, y of the foot, x of the top, y of the top] for each flight, in px. */
export function chainFlights(): [number, number, number, number][] {
  const n = 6, rise = (TSUJI_Y - PEAK_Y) / n;
  const out: [number, number, number, number][] = [];
  for (let k = 0; k < n; k++) {
    const y0 = TSUJI_Y - rise * k, y1 = y0 - rise;
    // odd flights rise to the right from the needle's left side, even ones back to the left;
    // the first step is a hop above the street (passers-by walk on under it); each later foot
    // sits a hair above its landing so the way down passes it
    const lift = k === 0 ? h(0.3) : h(0.02);
    out.push(k % 2 === 0 ? [h(368), y0 - lift, h(375.6), y1] : [h(376), y0 - lift, h(368.4), y1]);
  }
  return out;
}

function chainStair(b: WorldBuilder): void {
  // the needle: a tall pillar standing on Yuemen's ring up to the Peak, the street passing in front
  b.piece("play", "pillar", (NEEDLE_X0 + NEEDLE_X1) / 2, PEAK_Y, { w: NEEDLE_X1 - NEEDLE_X0, h: ringTop(NEEDLE_X0) + h(1.5) - PEAK_Y }, { z: -3 });
  const flights = chainFlights();
  flights.forEach(([fx, fy, tx, ty], k) => {
    const pts = fx < tx ? [fx, fy, tx, ty] : [tx, ty, fx, fy];
    b.walk(pts, { surface: "stone", stair: true, name: `chain-stair-${k + 1}` });
    b.piece("play", "plank", pts[0]!, pts[1]! - 2, { w: pts[2]! - pts[0]!, y1: pts[3]! - pts[1]!, stair: true }, { z: 2 });
    if (k === flights.length - 1) return;
    // the landing at its top, a rail on its outer side
    const right = tx > fx;
    const lx0 = right ? h(375.6) : h(367.6), lx1 = right ? h(376.4) : h(368.4);
    b.walk([lx0, ty, lx1, ty], { surface: "wood", oneWay: true, name: `chain-landing-${k + 1}` });
    b.piece("play", "plank", lx0 - h(0.05), ty, { w: lx1 - lx0 + h(0.1) }, { z: 2 });
    b.wall(right ? { x: lx1 + h(0.05), y0: ty - h(3), y1: ty + h(0.1), reason: "rail", from: "left" } : { x: lx0 - h(0.05), y0: ty - h(3), y1: ty + h(0.1), reason: "rail", from: "right" });
    b.piece("front", "rail", 0, 0, { pts: right ? [lx1 - h(0.25), ty + 2, lx1 + h(0.05), ty + 2] : [lx0 - h(0.05), ty + 2, lx0 + h(0.25), ty + 2], h: 46, every: 30 }, { z: 1 });
  });
  // Round 63 W42: Natural swaying alpine cliff vines draping beneath The Peak Chain Stair switchback landing ledges
  // (play plane, 6f @ 6fps, 0 P.ink, strictly below landings -> 0px stair/walk/shrine/pine obstruction; explicit seeds 7919 * 6289..6291!)
  b.sprite({ id: "chain-stair-vines-0", plane: "play", kind: "swayvine", x: h(368.15), y: flights[1]![3] + 10, p: { w: 74, h: 46, count: 3, phase: 0.7 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 6289 });
  b.sprite({ id: "chain-stair-vines-1", plane: "play", kind: "swayvine", x: h(375.85), y: flights[2]![3] + 10, p: { w: 76, h: 48, count: 3, phase: 2.5 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 6290 });
  b.sprite({ id: "chain-stair-vines-2", plane: "play", kind: "swayvine", x: h(375.85), y: flights[4]![3] + 10, p: { w: 72, h: 44, count: 3, phase: 4.3 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 6291 });
  // the Peak: a small summit ledge where the last flight comes out, the shrine on it
  b.walk([h(366.4), PEAK_Y, h(368.4), PEAK_Y], { surface: "stone", oneWay: true, name: "the-peak" });
  b.wall({ x: h(366.35), y0: PEAK_Y - h(3), y1: PEAK_Y + h(0.1), reason: "rail", from: "right" });
  b.piece("front", "rail", 0, 0, { pts: [h(366.3), PEAK_Y + 2, h(366.7), PEAK_Y + 2], h: 46, every: 30 }, { z: 1 });
  // Round 77 (W-HUNT-77-03 #1 / Pass 2): Replace procedural summit `tsuji.shrine` w/ fine-1:1 NB3 `tsuji-bell-shrine-summit`
  // carrying a sculpted cool-slate cantilevered curved stone corbel arch bracing deep into the Needle's west rock face (367.6 H)!
  b.piece("play", "tsuji.shrine", h(367.3), PEAK_Y, { w: 140, h: 174, summit: true, live: true }, { z: 1, minLevel: 99 });
  b.sprite({
    id: "peak-bell-shrine-art", plane: "play", under: true, kind: "frames",
    x: h(367.3), y: PEAK_Y,
    p: { sets: [{ level: 1.0, base: "/art/parts/tsuji-bell-shrine-summit/" }], reach: 300 },
    frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 8091,
  });
  b.sprite({ id: "peak-shrine-life", plane: "play", kind: "tsuji.shrine.life", x: h(367.3), y: PEAK_Y, p: { w: 140, h: 174, summit: true }, frames: 8, fps: 6, hidden: true, reflect: false });
  // Round 61 P41 / Round 77: Twin bronze wind-bells bolted 0px flush onto NB3 Peak summit shrine jade roof horns (explicit seeds -> 0 reseed!)
  b.sprite({ id: "peak-shrine-bell-w", plane: "play", kind: "op.eavebell", x: h(367.3) - 110, y: PEAK_Y - 140, p: { phase: 0.32, dir: -1 }, frames: 8, fps: 5, reflect: false, seed: 7919 * 8012 });
  b.sprite({ id: "peak-shrine-bell-e", plane: "play", kind: "op.eavebell", x: h(367.3) + 110, y: PEAK_Y - 140, p: { phase: 0.80, dir: 1 }, frames: 8, fps: 5, reflect: false, seed: 7919 * 8013 });
  // Round 49 W28: Chiseled mossy karst rock corbels grounding The Peak's eastern stone terrace lip (z: 0 behind deck -> 0px floating corner!)
  // & both summit pine root flares (z: 2 clasping cliff brow directly under trunks; explicit seeds -> 0 downstream reseed!)
  b.piece("play", "cliffcorbel", h(376.16), PEAK_Y + 30, { w: 108, h: 34, solid: true }, { z: 0, seed: 7919 * 6280 });
  b.piece("play", "cliffcorbel", h(371.40), PEAK_Y + 28, { w: 108, h: 28 }, { z: 2, seed: 7919 * 6281 });
  b.piece("play", "cliffcorbel", h(375.55), PEAK_Y + 28, { w: 112, h: 28 }, { z: 2, seed: 7919 * 6282 });
  b.sprite({ id: "peak-east-cliff-vines", plane: "play", kind: "swayvine", x: h(376.05), y: PEAK_Y + 24, p: { w: 78, h: 46, count: 3, phase: 1.4 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 6283 });
  // Round 49 W28 / Round 78 (W-HUNT-78-06C): Upgrade Peak Summit's 2 polygon stick pines (whose wire roots drew over front rock)
  // to fine-1:1 NB3 `shiraito-bonsai-pine` (`under: true` behind Master Tie & bench; legacy `peakpine` sprites kept hidden for tests!)
  b.sprite({ id: "peak-pine-center", plane: "play", kind: "peakpine", x: h(371.4), y: PEAK_Y + 10, p: { h: 174, dir: 1, bend: 0.72, armsFrom: 0.44, roots: 50, grip: 32, sway: 1.0, phase: 0.2 }, frames: 8, fps: 4, hidden: true, reflect: false, seed: 711 });
  b.sprite({ id: "peak-pine-east", plane: "play", kind: "peakpine", x: h(375.5), y: PEAK_Y + 12, p: { h: 214, dir: 1, arm: [148, 0.56], bend: 1.05, armsFrom: 0.36, roots: 58, grip: 38, sway: 1.15, phase: 1.85 }, frames: 8, fps: 4, hidden: true, reflect: false, seed: 719 });
  b.sprite({
    id: "peak-bonsai-pine-center", plane: "play", under: true, kind: "frames",
    x: h(371.4), y: PEAK_Y + 2,
    p: { sets: [{ level: 1.0, base: "/art/parts/shiraito-bonsai-pine/" }], reach: 260 },
    frames: 1, fps: 1, frame: 0, flip: false, reflect: false, seed: 7919 * 8105,
  });
  b.sprite({
    id: "peak-bonsai-pine-east", plane: "play", under: true, kind: "frames",
    x: h(375.3), y: PEAK_Y + 2,
    p: { sets: [{ level: 1.0, base: "/art/parts/shiraito-bonsai-pine/" }], reach: 260 },
    frames: 1, fps: 1, frame: 0, flip: true, reflect: false, seed: 7919 * 8106,
  });
  // Round 59 W38: Windswept alpine meadow grass & wildflowers along The Peak's open summit terrace (under: true behind Master Tie, bench & lantern; explicit seeds 7919 * 6285..6286 -> 0 reseed!)
  b.sprite({ id: "peak-meadow-0", plane: "play", under: true, kind: "alpinegrass", x: h(370.5), y: PEAK_Y, p: { w: 76, h: 18, blades: 19, slope: 0, flowers: 2, phase: 0.8 }, frames: 8, fps: 5, reflect: false, seed: 7919 * 6285 });
  b.sprite({ id: "peak-meadow-1", plane: "play", under: true, kind: "alpinegrass", x: h(374.2), y: PEAK_Y, p: { w: 74, h: 18, blades: 19, slope: 0, flowers: 2, phase: 3.3 }, frames: 8, fps: 5, reflect: false, seed: 7919 * 6286 });
  // Master Tie welcoming climbers on The Peak's open Needle stone crown beside the bench, cleanly clear of banner & pines (Round 29 P9)
  b.sprite({ id: "master-tie", plane: "play", kind: "seo", x: h(372.3), y: PEAK_Y, p: {}, frames: 1, flip: true, reflect: false, seed: 7919 * 7520 });
  // (Dex 12-09, the revealing cast away from the start) Kagura (id "mai"), the blade for hire, from the Hall's notice
  // wall: up here with the swordsmith, in the summit gazebo (the crown's walkable deck is only 366.4..368.4 H)
  b.sprite({ id: "mai", plane: "play", kind: "seo", x: h(366.75), y: PEAK_Y, p: {}, frames: 1, flip: false, reflect: false, seed: 7919 * 7500 });
  // Round 80 (W-HUNT-80-05): Upgrade Peak summit stone lantern to fine-1:1 NB3 `imperial-lantern-pillar-md`!
  b.piece("play", "court.lanternpillar", h(369.5), PEAK_Y, { h: 148, lit: true, s: 0.82 }, { z: 0, minLevel: 99 });
  b.sprite({ id: "peak-lantern-nb3", plane: "play", kind: "frames", x: h(369.5), y: PEAK_Y, p: { sets: [{ level: 1.0, base: "/art/parts/imperial-lantern-pillar-md/" }], reach: 220 }, frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 8129 });
  b.sprite({ id: "peak-lantern-flame", plane: "play", kind: "court.lanternflame", x: h(369.5), y: PEAK_Y, p: { h: 148, s: 0.82, phase: 0.68 }, frames: 8, fps: 5, hidden: true, reflect: false, seed: 7919 * 7975 });
  // Round 81 (W-HUNT-81-05): Upgrade Peak summit bench to fine-1:1 NB3 `terrace-stone-bench-sm`!
  b.piece("play", "op.bench", h(373.0), PEAK_Y, { w: 74 }, { z: 1, minLevel: 99 });
  b.sprite({
    id: "peak-bench-nb3", plane: "play", kind: "frames",
    x: Math.round(h(373.0) + 37), y: PEAK_Y,
    p: { sets: [{ level: 1.0, base: "/art/parts/terrace-stone-bench-sm/" }], reach: 140 },
    frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 8148,
  });
  b.usable({ id: "peak-shrine", x0: h(366.6), y0: PEAK_Y - h(1.4), x1: h(368.0), y1: PEAK_Y, label: "the summit shrine", action: { kind: "say", text: "The summit shrine on the needle: a bell rope, a bowl of coins, the whole land below. Beside it the Kite Line's post, its line strung down to the East Pavilion." } });
  b.spawn({ id: "the-peak", x: h(367.6), y: PEAK_Y, facing: 1 });
  b.place({ id: "the-peak", name: "The Peak", x0: h(366), x1: h(378), y0: h(25), y1: h(36), title: "place", spawn: "the-peak" });
}

function eastward(b: WorldBuilder): void {
  // --- Kumoji's east stretch, rising gently to the pavilion's bridge (dressed by the continuous tsuji.causeway above)
  const yE = viaductRampart(b, [TSUJI_X1, TSUJI_Y, h(430), TSUJI_Y - h(1.4), h(448), h(71.6)], "kumoji-east", [[416, 4.0], [429, 3.6], [442, 4.4]]);
  // Round 39 W18: flared mossy karst rock spur grounding Kumoji-East's final east bridgehead pier (446.0 H, explicit seed -> 0 reseed!)
  b.piece("play", "pillar", h(446.0), yE(h(446.0)) + h(2.50), { w: h(2.4), h: h(226) - (yE(h(446.0)) + h(2.50)), spur: true }, { z: -2, seed: 7919 * 6310 });
  // the arched cedar & hemp suspension footbridge to the East Pavilion (grounded onto both bridgeheads + live billowing prayer flags!)
  b.walk([h(448), h(71.6), PAV_X0, PAV_Y], { surface: "wood", oneWay: true, name: "pavilion-bridge" });
  b.piece("play", "plank", h(448), h(71.6), { w: PAV_X0 - h(448), y1: PAV_Y - h(71.6), bridge: true, noFlags: true }, { z: 2 });
  b.sprite({ id: "east-pav-bridge-flags", plane: "play", kind: "bridgeflags", x: h(448), y: h(71.6), p: { w: PAV_X0 - h(448), y1: PAV_Y - h(71.6) }, frames: 8, fps: 6, reflect: false, seed: 7919 * 7890 });
  // --- the East Pavilion: galleries stacked up a lone pillar, stairs zigzagging between them
  // (each flight comes out on a small landing at a side, never under a floor, so the way down
  // leads on too: up the east side, back west, up east to the top gallery and the kite station)
  const floors = [PAV_Y, h(67.0), h(62.6), h(58.2)];
  const crown = h(54.4);
  // Round 53 W32: Keep East Pavilion's karst peak & moss scrub static while its 2 windswept summit pines above 4F sway live (8f @ 4fps, 0 ghost doubles, same seed!)
  // (Dex 12-09: "some are hard and not animated") the pillar's waterfall runs: down to the cloud sea (EP_FALL_CUT) the plate
  // leaves it out and its flow layer, drawn under the plate, paints the same water with foam dashes running down it; the
  // galleries and stairs in front of it stay in front. EP_FALL_SPAN is where the water runs across that cut (checked
  // against pillarFallSpan in falls.test.mjs; worked out at build time it would cost a third of a second)
  const epFallCut: [number, number] = [0, h(80) - crown];
  const epPillar = b.piece("play", "pillar", (PAV_X0 + PAV_X1) / 2, crown, { w: PAV_X1 - PAV_X0 - h(1.4), h: h(226) - crown, crown: true, noCrownPines: true, fallCut: epFallCut }, { z: -2 });
  b.sprite({
    id: "east-pav-fall-flow", plane: "play", under: true, kind: "pillar", x: (PAV_X0 + PAV_X1) / 2, y: crown,
    p: { ...epPillar.p, flowOnly: true, fx0: EP_FALL_SPAN[0], fx1: EP_FALL_SPAN[1] },
    frames: FALL_FRAMES, fps: 12, reflect: false, seed: epPillar.seed,
  });
  // Round 85/86 (W-HUNT-86-07): Clearly readable billowing plunge-mist plumes at ALL 4 East Pavilion cantilevered
  // deck waterfall crossings (1F-4F at 459.5 H, under: true so decks, NPCs & Kite Line stay 100% crisp in front!).
  b.sprite({ id: "east-pav-deck-spray-1f", plane: "play", under: true, kind: "plungeplume", x: h(459.60), y: PAV_Y - 6,      p: { w: 124, h: 72, mode: "mid" },   frames: 6, fps: 8, reflect: false, seed: 7919 * 6291 });
  b.sprite({ id: "east-pav-deck-spray-2f", plane: "play", under: true, kind: "plungeplume", x: h(459.50), y: floors[1]! - 6, p: { w: 118, h: 68, mode: "mid" },   frames: 6, fps: 8, reflect: false, seed: 7919 * 6292 });
  b.sprite({ id: "east-pav-deck-spray-3f", plane: "play", under: true, kind: "plungeplume", x: h(459.55), y: floors[2]! - 6, p: { w: 112, h: 66, mode: "mid" },   frames: 6, fps: 8, reflect: false, seed: 7919 * 6293 });
  b.sprite({ id: "east-pav-deck-spray-4f", plane: "play", under: true, kind: "plungeplume", x: h(459.50), y: floors[3]! - 6, p: { w: 128, h: 76, mode: "cloud" }, frames: 6, fps: 8, reflect: false, seed: 7919 * 6294 });
  b.sprite({ id: "east-pav-crown-pines", plane: "play", kind: "pillar", x: (PAV_X0 + PAV_X1) / 2, y: crown, p: { w: PAV_X1 - PAV_X0 - h(1.4), h: h(226) - crown, crown: true, crownPinesOnly: true, phase: 0.7 }, frames: 8, fps: 4, reflect: false, seed: epPillar.seed });
  // Round 59 W38: Windswept alpine meadow grass atop East Pavilion's grassy monolith cap flanking its swaying summit pines (under: true -> roots tuck 0px flush behind crown dome; explicit seeds 7919 * 6287..6288!)
  b.sprite({ id: "east-pav-crown-meadow-0", plane: "play", under: true, kind: "alpinegrass", x: (PAV_X0 + PAV_X1) / 2 - 168, y: crown - 22, p: { w: 72, h: 19, blades: 18, slope: -0.20, flowers: 2, phase: 1.1 }, frames: 8, fps: 5, reflect: false, seed: 7919 * 6287 });
  b.sprite({ id: "east-pav-crown-meadow-1", plane: "play", under: true, kind: "alpinegrass", x: (PAV_X0 + PAV_X1) / 2 + 42, y: crown - 35, p: { w: 74, h: 19, blades: 19, slope: -0.04, flowers: 2, phase: 3.9 }, frames: 8, fps: 5, reflect: false, seed: 7919 * 6288 });
  b.walk([PAV_X0, PAV_Y, PAV_X1, PAV_Y], { surface: "wood", depth: h(1), name: "pavilion-1" });
  b.wall({ x: PAV_X1 + h(0.05), y0: crown - h(2), y1: PAV_Y + h(1), reason: "rail", from: "left" });
  floors.forEach((y, i) => {
    const ch = h(i === floors.length - 1 ? 2.6 : 2.2);
    const cw = PAV_X1 - PAV_X0 + h(0.8);
    b.piece("play", "canopy", PAV_X0 - h(0.4), y, { w: cw, h: ch, jade: true, lanterns: false, banners: false, deck: true, pillarSpan: [h(1.1), h(7.7)] }, { z: 3 });
    b.sprite({ id: `east-pav-life-${i}`, plane: "play", kind: "tsuji.canopy.life", x: PAV_X0 - h(0.4), y, p: { w: cw, h: ch, yOff: 18, noBanners: i < floors.length - 1 }, frames: 8, fps: 5, reflect: false, seed: 7919 * (7620 + i) });
    // Round 55 P35 + Round 62 P42: Complete 4-tier antique-bronze eave wind-bells bolted 0px flush onto all 1F–4F East Pavilion outer jade horns!
    const tier = i + 1;
    const bellSeedW = i === floors.length - 1 ? 7919 * 7992 : 7919 * (8015 + i * 2);
    const bellSeedE = i === floors.length - 1 ? 7919 * 7993 : 7919 * (8016 + i * 2);
    const phaseW = i === floors.length - 1 ? 0.28 : (0.12 + i * 0.23) % 1;
    const phaseE = i === floors.length - 1 ? 0.78 : (0.58 + i * 0.23) % 1;
    b.sprite({ id: `east-pav-${tier}f-bell-w`, plane: "play", kind: "op.eavebell", x: PAV_X0 - h(0.4) - 27, y: y - ch - 12, p: { phase: phaseW, dir: -1 }, frames: 8, fps: 5, reflect: false, seed: bellSeedW });
    b.sprite({ id: `east-pav-${tier}f-bell-e`, plane: "play", kind: "op.eavebell", x: PAV_X0 - h(0.4) + cw + 27, y: y - ch - 12, p: { phase: phaseE, dir: 1 }, frames: 8, fps: 5, reflect: false, seed: bellSeedE });
  });
  // Armored mountain sentinel + canon hooded Kite Master resting on East Pavilion's lower cedar deck (Round 28/29 sync #536)
  b.sprite({ id: "kite-master-pav", plane: "play", kind: "seo", x: h(456.2), y: PAV_Y, p: {}, frames: 1, flip: false, reflect: false, seed: 7919 * 7523 });
  // (Dex 12-09, the revealing cast away from the start) Ruyi (id "sen"), the Hall's gallery hostess, now the
  // pavilion's: on the deck where the bridge comes in, west of the first flight
  b.sprite({ id: "sen", plane: "play", kind: "seo", x: h(454.8), y: PAV_Y, p: {}, frames: 1, flip: true, reflect: false, seed: 7919 * 7503 });
  b.sprite({ id: "town-m4", plane: "play", kind: "seo", x: h(458.4), y: PAV_Y, p: {}, frames: 1, flip: true, reflect: false, seed: 7919 * 7521 });
  const flights: [number[], number[]][] = [
    // [the flight (x increasing), the landing at its top]
    [[h(455.0), floors[0]! - h(0.02), h(461.6), floors[1]!], [h(461.6), floors[1]!, PAV_X1, floors[1]!]],
    [[h(455.4), floors[2]!, h(462.0), floors[1]! - h(0.02)], [PAV_X0, floors[2]!, h(455.4), floors[2]!]],
    [[h(455.0), floors[2]! - h(0.02), h(459.4), floors[3]!], [h(459.4), floors[3]!, PAV_X1, floors[3]!]],
  ];
  flights.forEach(([pts, landing], i) => {
    b.walk(pts, { surface: "wood", stair: true, name: `pavilion-stair-${i + 1}` });
    b.piece("play", "plank", pts[0]!, pts[1]! - 2, { w: pts[2]! - pts[0]!, y1: pts[3]! - pts[1]!, stair: true }, { z: 1 });
    b.walk(landing, { surface: "wood", oneWay: true, name: `pavilion-${i + 2}` });
    b.piece("play", "plank", landing[0]! - h(0.05), landing[1]!, { w: landing[2]! - landing[0]! + h(0.1) }, { z: 2 });
    // Live glowing swaying brass-and-crimson cliff lantern tucked cleanly beneath each cantilevered stair landing (Round 41 P21)
    const lx = (landing[0]! + landing[2]!) * 0.5;
    b.sprite({ id: `east-pav-stair-lantern-${i}`, plane: "play", kind: "pav.stairlantern", x: lx, y: landing[1]! + 7, p: { crimson: i === 1, phase: (i * 0.34) % 1 }, frames: 8, fps: 5, reflect: false, seed: 7919 * (7891 + i) });
  });
  b.wall({ x: PAV_X0 - h(0.05), y0: floors[2]! - h(3), y1: floors[2]! + h(0.1), reason: "rail", from: "right" });
  // --- the Kite Line: a big kite on its line from the kite station up over the land to the
  // Peak, one way, about 22 s; it waits at the station again after
  // Ceremonial 4F Kite Summit launch windsock mast (open west prow) & glowing deck wind-beacon post (Round 42 P22)
  b.sprite({ id: "east-pav-summit-windsock", plane: "play", kind: "pav.summitwindsock", x: h(455.02), y: floors[3]!, p: { variant: "mast", dir: -1, phase: 0.12 }, frames: 8, fps: 6, reflect: false, seed: 7919 * 7910 });
  b.sprite({ id: "east-pav-summit-beacon", plane: "play", kind: "pav.summitwindsock", x: h(458.55), y: floors[3]!, p: { variant: "beacon", dir: -1, phase: 0.54 }, frames: 8, fps: 6, reflect: false, seed: 7919 * 7911 });
  b.usable({ id: "kite-station", x0: PAV_X1 - h(2.6), y0: floors[3]! - h(1.6), x1: PAV_X1 - h(0.4), y1: floors[3]!, label: "fly the Kite Line", action: { kind: "ride", ride: "kite-line", dir: 1 } });
  const kh = h(1.1);
  const kp: number[] = [];
  const K = [h(461.0), floors[3]! - kh, h(452), h(38), h(410), h(20), h(367.4), PEAK_Y - kh];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24, u = 1 - t;
    kp.push(u * u * u * K[0]! + 3 * u * u * t * K[2]! + 3 * u * t * t * K[4]! + t * t * t * K[6]!, u * u * u * K[1]! + 3 * u * u * t * K[3]! + 3 * u * t * t * K[5]! + t * t * t * K[7]!);
  }
  // Round 77 (W-HUNT-77-04): Replace 4x4-Bayer procedural kite polygon with 8-frame fine-1:1 NB3 `shanshui-imperial-kite`
  // (anchor ay=216 locked 0px flush to dark-cedar trapeze grip bar at kh=h(1.1)=105.6px; 0 Bayer, 0 ride regression!)
  b.sprite({
    id: "kite", plane: "play", kind: "frames", x: kp[0]!, y: kp[1]!,
    p: { sets: [{ level: 1.0, base: "/art/parts/shanshui-imperial-kite/" }], reach: 320 },
    frames: 8, fps: 6, reflect: false,
  });
  b.ride({ id: "kite-line", pts: kp, secs: 22, cars: ["kite"], hang: kh, oneWay: true, top: { x: h(372), y: PEAK_Y, anchor: 0.42, secs: 4 } });
  b.track({ id: "kite-line", x0: h(362), x1: h(464), y0: h(14), y1: h(62), when: "ride:kite-line", keys: [
    { x: h(362), zoom: 0.62, anchor: 0.5, horizon: 0.42, lead: -0.06 },
    { x: h(464), zoom: 0.62, anchor: 0.5, horizon: 0.42, lead: -0.06 },
  ] });
  b.spawn({ id: "east-pavilion", x: h(446), y: yE(h(446)), facing: 1 });
  b.place({ id: "east-pavilion", name: "East Pavilion", x0: h(445), x1: PAV_X1, y0: h(50), y1: h(80), title: "place", spawn: "east-pavilion" });
  // framed from low on its bridge: the bridge leads in, the pavilion rises out of the top edge
  b.track({ id: "kumoji-east", x0: TSUJI_X1, x1: PAV_X1 + h(2), y0: h(50), y1: h(90), bounds: [h(240), h(480)], keys: [
    { x: TSUJI_X1, zoom: 1, anchor: 0.66, horizon: 0.45, lead: 0.06 },
    { x: h(440), zoom: 1, anchor: 0.66, horizon: 0.45, lead: 0.06 },
    { x: h(449), zoom: 0.82, anchor: 0.84, horizon: 0.46, lead: 0, fixX: h(453.5) },
    { x: PAV_X1, zoom: 0.82, anchor: 0.7, horizon: 0.46, lead: 0, fixX: h(456.5) },
  ] });
}
