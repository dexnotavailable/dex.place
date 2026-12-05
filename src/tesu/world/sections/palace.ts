// The Ink Palace 墨宮 (Foxiang Ge 佛香阁 Imperial Mountain Citadel) at て's corner (GDK A.3):
// assembled from strict-Tesu-palette modular head-on pixel-art assets (public/tesu/art/palace-*)
// over the corner cliff massif, flanked on Gate Road by a restyled jade-roofed pagoda watchtower
// (op.tower), festival banners, and the swinging crimson palace doors (op.doors) entering the Hall
// of Works. East of 176 H begins the Prize Court on the prow (env-hall's seam).

import { h } from "../../config.ts";
import type { WorldBuilder } from "../build.ts";
import { HALL_DOOR_X, yOn } from "./common.ts";
import { ROAD } from "./gate-road.ts";

export const HALL_X0 = h(145.9);
export const HALL_X1 = h(176);
export const FLOOR_Y = h(57.2);
/** The entrance: she stands in front of it to go in (F). */
export const DOOR_X0 = h(146.2);
export const DOOR_X1 = h(148.6);

/** Helper for placing a static strict-Tesu-palette modular WebP asset on the play plane. */
function artSprite(
  b: WorldBuilder,
  id: string,
  base: string,
  x: number,
  y: number,
  level: number,
  reach: number,
  flip = false,
): void {
  b.sprite({
    id,
    plane: "play",
    kind: "frames",
    x,
    y,
    p: { sets: [{ level, base }], reach },
    frames: 1,
    fps: 1,
    frame: 0,
    flip,
    reflect: false,
  });
}

export function palace(b: WorldBuilder): void {
  // the corner rock: a solid monumental mountain cliff massif anchoring the Ink Palace deep into
  // the valley mist, with rugged stepped west gorge ledges gripping Gate Road's east viaduct arch
  // and a rich top overhang shadow blending the palace terrace's hanging crags seamlessly into bedrock.
  // (art: env-opening west of 176 H, the hall's east wall; env-hall east of it: the seam)
  const top = [HALL_DOOR_X - h(2.6), FLOOR_Y + h(0.5), h(176.4), FLOOR_Y + h(0.5)];
  const bottom = [
    h(176.8), FLOOR_Y + h(2.4),
    h(176.6), h(79.5),
    h(174), h(82.5),
    h(166), h(83.2),
    h(157), h(82.6),
    h(153.2), h(78.5),
    h(151.6), h(73.8),
    h(149.2), h(70.2),
    h(148.4), h(65.4),
    h(146.6), h(62.2),
    HALL_DOOR_X - h(3.0), FLOOR_Y + h(3.2),
  ];
  b.piece("play", "op.rock", 0, 0, { top, bottom, cap: "grass", capH: 7, rough: 18, teeth: 0.48, veg: 0.58, shade: 0.30, topShade: 0.92, fadeY: h(71), fadeH: h(9.5), joinR: h(3) }, { z: -1 });
  // --- env-hall's block: the prow rock east of the seam (176 H) to the tip. Stand-in params in
  // the opening's rock; env-hall restyles or moves this block (lanes/ENV-OPENING-STATE.md).
  {
    const top = [h(175.8), FLOOR_Y + h(0.5), h(192.4), FLOOR_Y + h(0.5), h(193.3), FLOOR_Y + h(1.3)];
    const bottom = [h(193.7), FLOOR_Y + h(2.4), h(193.2), h(61.5), h(191.4), h(65.5), h(188.6), h(70), h(184), h(74.5), h(179), h(78.5), h(175.6), h(79.5)];
    b.piece("play", "op.rock", 0, 0, { top, bottom, cap: "bare", rough: 12, teeth: 0.5, veg: 0.6, shade: 0.3, fadeY: h(71), fadeH: h(9.5), joinL: h(3) }, { z: -1 });
  }
  // --- end of env-hall's block

  // the forecourt in front of the doors
  b.walk([HALL_DOOR_X + h(0.4), FLOOR_Y, DOOR_X1 + h(0.4), FLOOR_Y], { surface: "stone", depth: h(3), name: "forecourt" });

  // Structural procedural Foxiang Ge backing tucked strictly inside the modular keep silhouette
  // (keeps op.palace placed for manifest/bake invariants and acts as an instant fallback while WebPs fetch)
  b.piece("play", "op.palace", h(156.0), FLOOR_Y, { w: h(8.4), h0: h(2.4), h1: h(1.8), h2: h(1.4), door: [h(3.0), h(2.4), h(1.8)] }, { z: 4 });

  // Ceremonial West Watchtower on Gate Road (restyled in Foxiang Ge jade roofs, Imperial Crimson &
  // white hanbaiyu marble balustrade; stands clear at 142.2 H between the last torii gate at 140 H
  // and forecourt-bamboo at 143.9 H, leaving a crisp open-air span for the festival banners)
  const westTowerH = h(7.6);
  const lx = h(142.2);
  const ly = yOn(ROAD_PTS(), lx);
  const towerMainY = ly + 4 - westTowerH * 0.725;
  const towerSkirtY = ly + 4 - westTowerH * 0.50;
  // Cable stays anchored behind the watchtower (z: 6 < 7) at its west jade eaves down to Gate Road
  b.piece("play", "op.stay", lx - 44, towerMainY, { dx: -h(3.8), dy: ly - towerMainY - h(0.25) }, { z: 6 });
  b.piece("play", "op.stay", lx - 42, towerSkirtY, { dx: -h(2.3), dy: ly - towerSkirtY - h(0.1) }, { z: 6 });
  b.piece("play", "op.tower", lx, ly + 4, { h: westTowerH, w: 96 }, { z: 7 });

  // --- Modular Foxiang Ge 佛香阁 Imperial Citadel ("frames" sprites on play plane, native level 1.0) ---
  // 1. Continuous 3-part seamless limestone & white-marble balustrade terrace (144.50..176.00 H):
  //    Each 1008x356 at native level 1.0 (10.50 H flush steps, zero mixels, 16.5 px architectural stone
  //    courses matching op.tower & op.arch, tapered stone west approach meeting Gate Road smoothly,
  //    and crisp 1x1 shadowed crag tips melting directly into the dark op.rock palace cliff massif!)
  artSprite(b, "palace-terrace-w", "/tesu/art/palace-terrace-w/", h(149.75), FLOOR_Y + 8, 1.0, 800, false);
  artSprite(b, "palace-terrace-m", "/tesu/art/palace-terrace-m/", h(160.25), FLOOR_Y + 8, 1.0, 800, false);
  artSprite(b, "palace-terrace-e", "/tesu/art/palace-terrace-e/", h(170.75), FLOOR_Y + 8, 1.0, 800, false);

  // 2. Soaring 4-tier octagonal Foxiang Ge central pagoda keep (1140x1256 at native level 1.0 =
  //    11.88 H wide x 13.08 H tall, seated flush on the marble terrace deck at FLOOR_Y + 6)
  artSprite(b, "palace-keep", "/tesu/art/palace-keep/", h(160.2), FLOOR_Y + 6, 1.0, 900, false);

  // 3. Flanking two-story jade-roofed pavilions & open-pillared crimson corridors (1118x606 at native
  //    level 1.0 = 11.64 H wide x 6.31 H tall, exact 1:1 pixel match with op.doors, op.tower & Zhusha):
  //    - West Wing (palace-wing-west): 1x1 native candlelit Hall of Works cavity behind animated op.doors
  //    - East Wing (palace-wing, flip: true): mirrors cleanly east, ending flush at HALL_X1 = 176.0 H
  artSprite(b, "palace-wing-w", "/tesu/art/palace-wing-west/", h(150.1), FLOOR_Y + 6, 1.0, 820, false);
  artSprite(b, "palace-wing-e", "/tesu/art/palace-wing/", h(170.2), FLOOR_Y + 6, 1.0, 820, true);

  // 4. Festival banners strung cleanly from the West Watchtower's east main jade eave across the
  //    forecourt bamboo gap directly to the West Pavilion's upturned west upper jade eave (144.48 H)
  const bannerX0 = lx + 46;
  const bannerY = FLOOR_Y - h(4.80);
  b.sprite({ id: "hall-banners", plane: "play", kind: "op.banners", x: bannerX0, y: bannerY, p: { w: h(144.48) - bannerX0, drop: h(1.42), n: 3 }, frames: 4, fps: 6 });

  // 5. Animated swinging imperial crimson & rosewood-lattice doors pixel-locked 1:1 inside West Pavilion's
  //    exact doorway cavity (x = 223..385, y = 427..574 at native level 1.0 -> world x 14074, w 162, h 147)
  b.sprite({
    id: "hall-doors-leaves",
    plane: "play",
    kind: "op.doors",
    x: 14074,
    y: FLOOR_Y - 25,
    p: { w: 162, h: 147, frames: 12 },
    frames: 12,
    frame: 0,
    reflect: false,
    seed: 4741,
    opens: { x0: HALL_DOOR_X - h(1.8), x1: DOOR_X1 + h(1), dy: h(1.5) },
  });
  b.usable({ id: "hall-doors", x0: DOOR_X0, y0: FLOOR_Y - h(2.4), x1: DOOR_X1, y1: FLOOR_Y, label: "go in", action: { kind: "door", to: "hall-in" } });

  // the forecourt ends at the doors: a hard edge with a reason (the hall's wall)
  b.wall({ x: DOOR_X1 + h(0.3), y0: FLOOR_Y - h(6), y1: FLOOR_Y + h(0.1), reason: "wall" });
  b.place({ id: "ink-palace", name: "Ink Palace", x0: HALL_DOOR_X - h(3), x1: HALL_X1, y0: FLOOR_Y - h(15), y1: FLOOR_Y + h(2), title: "place", spawn: "hall-door" });
}

function ROAD_PTS(): number[] {
  return ROAD;
}
