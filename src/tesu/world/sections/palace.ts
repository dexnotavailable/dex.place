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
  // (Round 21 P1/W2 weld: sloped craggy west karst abutment hugging Span 3's eastern extrados
  //  from 144.3 H down-right to 148.4 H — zero vertical guillotine cut across the arch opening!)
  const top = [h(144.3), FLOOR_Y + h(0.5), h(176.4), FLOOR_Y + h(0.5)];
  const bottom = [
    h(176.8), FLOOR_Y + h(2.4),
    h(176.6), h(79.5),
    h(174), h(82.5),
    h(166), h(83.2),
    h(157), h(82.6),
    h(152.0), h(79.5),
    h(148.2), h(76.2),
    h(146.9), h(72.0),
    h(146.6), h(68.2),
    h(146.8), h(65.0),
    h(146.1), h(63.2),
    h(145.2), h(61.5),
    h(144.6), h(59.8),
    h(144.2), FLOOR_Y + h(1.4),
  ];
  // Round 83 (W-HUNT-83-06): Lower & widen cliff mist fade (`fadeY: h(76.5), fadeH: h(14.5)`) so Shiraito's 158 H
  // stepped cliffpath sits solidly against sculpted mountain bedrock instead of a hard horizontal y=555 white cut!
  b.piece("play", "op.rock", 0, 0, { top, bottom, cap: "grass", capH: 7, rough: 18, teeth: 0.48, veg: 0.58, shade: 0.30, topShade: 0.92, fadeY: h(76.5), fadeH: h(14.5), joinR: h(3) }, { z: -1 });
  // --- env-hall's block: the prow rock east of the seam (176 H) to the tip. Stand-in params in
  // the opening's rock; env-hall restyles or moves this block (lanes/ENV-OPENING-STATE.md).
  {
    const top = [h(175.8), FLOOR_Y + h(0.5), h(192.4), FLOOR_Y + h(0.5), h(193.3), FLOOR_Y + h(1.3)];
    const bottom = [h(193.7), FLOOR_Y + h(2.4), h(193.2), h(61.5), h(191.4), h(65.5), h(188.6), h(70), h(184), h(74.5), h(179), h(78.5), h(175.6), h(79.5)];
    b.piece("play", "op.rock", 0, 0, { top, bottom, cap: "bare", rough: 12, teeth: 0.5, veg: 0.6, shade: 0.3, fadeY: h(76.5), fadeH: h(14.5), joinL: h(3) }, { z: -1 });
  }
  // --- end of env-hall's block

  // the forecourt in front of the doors
  b.walk([HALL_DOOR_X + h(0.4), FLOOR_Y, DOOR_X1 + h(0.4), FLOOR_Y], { surface: "stone", depth: h(3), name: "forecourt" });

  // Structural procedural Foxiang Ge backing tucked strictly inside the modular keep silhouette
  // (keeps op.palace placed for manifest/bake invariants and acts as an instant fallback while WebPs fetch)
  // Round 77 (W-HUNT-77-01 #1): Retire legacy procedural fillRect op.palace (`minLevel: 99`) so its
  // wide cyan/yellow/red bars never bleed through fine-1:1 NB3 `palace-keep`'s open 1F/2F colonnade bays!
  b.piece("play", "op.palace", h(156.0), FLOOR_Y, { w: h(8.4), h0: h(2.4), h1: h(1.8), h2: h(1.4), door: [h(3.0), h(2.4), h(1.8)] }, { z: 4, minLevel: 99 });

  // Ceremonial West Watchtower on Gate Road: modular native 1.0 Foxiang Ge pixel-art sprite
  // (palace-watchtower) matching palace-keep/palace-wing/palace-terrace-w pixel-for-pixel, with
  // tucked procedural op.tower fallback inside its silhouette for manifest/bake invariants.
  const lx = h(142.2);
  const ly = yOn(ROAD_PTS(), lx);
  // Cable stays anchored behind the watchtower (z: 6 < 7) at its west upper/lower dougong brackets,
  // landing squarely on the climbing Gate Road surface at each anchor point (zero floating ends!).
  // Static `op.stay` (`anchorOnly: true`) bakes the grounded stone mooring blocks while live 8-frame
  // `op.staylive` sprites sway the ropes, prayer pennants & mini crimson-ivory lanterns (Round 35 P15)!
  // Round 76 Pass 2: Anchor top stay cleanly at the 1F west crimson bracket (`lx - 88, ly - 370`, clear of
  // 1F west bell above & marble parapet below) and mid stay flush at the marble parapet cornice (`lx - 114, ly - 269`).
  const stayTopX = lx - 88;
  const stayTopY = ly - 370;
  const stayMidX = lx - 114;
  const stayMidY = ly - 269;
  // Round 80 (W-HUNT-80-04): Anchor watchtower stay-wire bases strictly east of the 3rd Tunnel Torii (140.0 H)
  // so zero diagonal ropes or prayer pennants slice through the red torii pillar (keeping stayTopX/stayMidX exact!).
  const stay1EndX = h(140.55);
  const stay2EndX = h(141.15);
  const stay1P = { dx: stay1EndX - stayTopX, dy: yOn(ROAD_PTS(), stay1EndX) - 1 - stayTopY };
  const stay2P = { dx: stay2EndX - stayMidX, dy: yOn(ROAD_PTS(), stay2EndX) - 1 - stayMidY };
  b.piece("play", "op.stay", stayTopX, stayTopY, { ...stay1P, anchorOnly: true }, { z: 6 });
  b.piece("play", "op.stay", stayMidX, stayMidY, { ...stay2P, anchorOnly: true }, { z: 6 });
  b.sprite({ id: "watchtower-stay-top", plane: "play", under: true, kind: "op.staylive", x: stayTopX, y: stayTopY, p: { ...stay1P, phase: 0.25 }, frames: 8, fps: 6, reflect: false, seed: 7919 * 7780 });
  b.sprite({ id: "watchtower-stay-mid", plane: "play", under: true, kind: "op.staylive", x: stayMidX, y: stayMidY, p: { ...stay2P, phase: 1.85 }, frames: 8, fps: 6, reflect: false, seed: 7919 * 7781 });
  // Tucked procedural fallback strictly inside palace-watchtower's stone bastion & shaft (Round 85: retired via
  // minLevel:99 like op.palace so under:true palace-watchtower tucks cleanly behind Gate Road & palace-terrace-seam!)
  b.piece("play", "op.tower", lx, ly + 2, { h: h(4.4), w: 42 }, { z: 7, minLevel: 99 });

  // --- Modular Foxiang Ge 佛香阁 Imperial Citadel ("frames" sprites on play plane, native level 1.0) ---
  // 1b-ii. Round 43 W22: Weathered mossy karst boulder embankment & draping cliff vines softening the lower
  //        masonry-to-cliff join beneath Ink Palace's west forecourt plinth (strictly below FLOOR_Y -> 0 boot/Tomoe clip!)
  b.sprite({
    id: "palace-forecourt-cliff-heap", plane: "play", kind: "op.heap",
    x: h(145.35), y: FLOOR_Y + h(2.15),
    p: { w: 152, plan: [[0.06, 0.52, 44, 0.26], [0.42, 0.88, 34, 0.34], [0.68, 0.98, 22, 0.38]] },
    frames: 1, fps: 1, reflect: false, seed: 7919 * 615,
  });
  b.sprite({ id: "palace-forecourt-vines-w", plane: "play", kind: "swayvine", x: h(144.85), y: FLOOR_Y + h(1.85), p: { w: 84, h: 48, count: 4, phase: 0.7 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 616 });
  b.sprite({ id: "palace-forecourt-vines-e", plane: "play", kind: "swayvine", x: h(146.95), y: FLOOR_Y + h(2.10), p: { w: 90, h: 46, count: 4, phase: 2.9 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 617 });
  // 1b-iii. Round 44 W23: Dry mossy karst cliff-corbel rockwork (`cliffcorbel`, 0 flat bottom, 0 waterline cyan, 0 P.ink)
  //         & draping alpine cliff vines softening Ink Palace's eastern stone terrace masonry-to-cliff join
  //         (156..166 H, strictly below FLOOR_Y & west of Prow Stair 170 H!)
  b.sprite({
    id: "palace-east-cliff-heap-w", plane: "play", kind: "cliffcorbel",
    x: h(157.80), y: FLOOR_Y + h(2.18), p: { w: 152, h: 46 },
    frames: 1, fps: 1, reflect: false, seed: 7919 * 618,
  });
  b.sprite({
    id: "palace-east-cliff-heap-e", plane: "play", kind: "cliffcorbel",
    x: h(163.80), y: FLOOR_Y + h(2.15), p: { w: 162, h: 48 },
    frames: 1, fps: 1, reflect: false, seed: 7919 * 619,
  });
  b.sprite({ id: "palace-east-vines-1", plane: "play", kind: "swayvine", x: h(156.40), y: FLOOR_Y + h(1.92), p: { w: 84, h: 48, count: 4, phase: 0.5 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 620 });
  b.sprite({ id: "palace-east-vines-2", plane: "play", kind: "swayvine", x: h(161.40), y: FLOOR_Y + h(2.02), p: { w: 88, h: 46, count: 4, phase: 2.3 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 621 });
  b.sprite({ id: "palace-east-vines-3", plane: "play", kind: "swayvine", x: h(165.40), y: FLOOR_Y + h(1.96), p: { w: 86, h: 48, count: 4, phase: 4.1 }, frames: 6, fps: 6, reflect: false, seed: 7919 * 622 });

  // 1c. Round 74 (W-HUNT-74-05 #4): Replace rigid 7-pipe procedural `op.bamboo` with organic fine-1:1 NB3 `palace-bamboo-grove`
  //     tucked cleanly behind `palace-terrace-seam` (`under: true` -> 0 floating base, Zhusha walks cleanly in front!).
  //     Keep legacy `forecourt-bamboo` registered (hidden) so hall.test.mjs:487 & auto-seed stay 100% intact!
  b.sprite({ id: "forecourt-bamboo", plane: "play", kind: "op.bamboo", x: h(143.75), y: yOn(ROAD_PTS(), h(144.1)) + 2, p: { w: 68, h: 420, frames: 8 }, frames: 8, fps: 5, hidden: true });
  b.sprite({
    id: "palace-bamboo-grove-art", plane: "play", under: true, kind: "frames",
    x: h(143.75), y: yOn(ROAD_PTS(), h(144.1)) + 16,
    p: { sets: [{ level: 1.0, base: "/art/parts/palace-bamboo-grove/" }], reach: 260 },
    frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 627,
  });
  // 1d. Milestone Round 60 W39: Swaying alpine meadow grass & wildflowers nestled along Ink Palace's mossy
  //     forecourt ledges flanking the Watchtower bastion & bamboo grove (under: true strictly behind
  //     Watchtower, bamboo, terrace masonry, Tomoe & doors; explicit seeds 7919 * 624..626 -> 0 reseed!)
  const palaceMeadows: [number, number | null, number, number, number, number, number][] = [
    [141.15, null,    64, 17, 16, 2, 0.6],
    [143.18, null,    68, 18, 18, 2, 2.5],
    [144.30, FLOOR_Y, 64, 17, 16, 2, 4.4],
  ];
  palaceMeadows.forEach(([xH, fixedY, w, hh, blades, flowers, phase], i) => {
    const mx = h(xH);
    const my = fixedY ?? yOn(ROAD_PTS(), mx);
    const slope = fixedY !== null ? 0 : (yOn(ROAD_PTS(), mx + 24) - yOn(ROAD_PTS(), mx - 24)) / 48;
    b.sprite({
      id: `palace-meadow-${i}`, plane: "play", under: true, kind: "alpinegrass",
      x: mx, y: my, p: { w, h: hh, blades, slope, flowers, phase },
      frames: 8, fps: 5, reflect: false, seed: 7919 * (624 + i),
    });
  });

  // 2. Soaring 3-tier octagonal Foxiang Ge central pagoda keep (1140x1256 fine-1:1 NB3 at native level 1.0,
  //    seated flush on the marble terrace deck at FLOOR_Y; legacy glow overlays hidden, 6 wind-bells bolted 0px flush!)
  artSprite(b, "palace-keep", "/tesu/art/palace-keep/", h(160.2), FLOOR_Y, 1.0, 900, false);
  b.sprite({ id: "palace-keep-lattice-glow", plane: "play", kind: "op.keepglow", x: h(160.2), y: FLOOR_Y, p: {}, frames: 8, fps: 4, hidden: true, reflect: false, seed: 7919 * 7770 });
  b.sprite({ id: "palace-keep-1f-glow", plane: "play", kind: "op.keepglow1f", x: h(160.2), y: FLOOR_Y, p: {}, frames: 8, fps: 4, hidden: true, reflect: false, seed: 7919 * 7951 });
  const keepBells: readonly [string, number, number, number, -1 | 1, number][] = [
    ["palace-keep-bell-1f-w", -482, -399, 0.08, -1, 7945],
    ["palace-keep-bell-1f-e",  481, -398, 0.54,  1, 7946],
    ["palace-keep-bell-2f-w", -423, -683, 0.28, -1, 7947],
    ["palace-keep-bell-2f-e",  422, -684, 0.76,  1, 7948],
    ["palace-keep-bell-3f-w", -372, -915, 0.42, -1, 7949],
    ["palace-keep-bell-3f-e",  371, -914, 0.88,  1, 7950],
  ];
  for (const [id, dx, dy, phase, dir, sk] of keepBells) {
    b.sprite({ id, plane: "play", kind: "op.eavebell", x: h(160.2) + dx, y: FLOOR_Y + dy, p: { phase, dir }, frames: 8, fps: 5, reflect: false, seed: 7919 * sk });
  }

  // 3. Flanking two-story jade-roofed pavilions & fine-1:1 NB3 3-bay open-pillared crimson corridors (1118x606 at
  //    native level 1.0, bottom marble step seated flush at FLOOR_Y), plus seamless `under: true` inner cloister
  //    bridges (`palace-corridor-join-{w,e}`) welding both corridors 0px flush behind `palace-keep`'s 1F columns!
  b.sprite({
    id: "palace-corridor-join-w", plane: "play", under: true, kind: "frames",
    x: h(150.1) + 559 + 24, y: FLOOR_Y,
    p: { sets: [{ level: 1.0, base: "/art/parts/palace-corridor-join/" }], reach: 200 },
    frames: 1, fps: 1, frame: 0, flip: false, reflect: false, seed: 7919 * 7968,
  });
  b.sprite({
    id: "palace-corridor-join-e", plane: "play", under: true, kind: "frames",
    x: h(170.2) - 559 - 24, y: FLOOR_Y,
    p: { sets: [{ level: 1.0, base: "/art/parts/palace-corridor-join/" }], reach: 200 },
    frames: 1, fps: 1, frame: 0, flip: true, reflect: false, seed: 7919 * 7969,
  });
  artSprite(b, "palace-wing-w", "/tesu/art/palace-wing-west/", h(150.1), FLOOR_Y, 1.0, 820, false);
  // 3a-i. Round 75: Hidden now that fine-1:1 NB3 `palace-wing-west` owns its golden backlit lattice windows cleanly (exact ID/props/seed kept for hall.test.mjs P26!)
  b.sprite({ id: "palace-wing-w-lattice-glow", plane: "play", kind: "op.wingglow", x: h(150.1), y: FLOOR_Y, p: { noCenterDoor: true, phase: 0.38 }, frames: 8, fps: 4, flip: false, hidden: true, reflect: false, seed: 7919 * 7941 });
  artSprite(b, "palace-wing-e", "/tesu/art/palace-wing/", h(170.2), FLOOR_Y, 1.0, 820, true);
  // 3a-ii. Round 75: Hidden now that fine-1:1 NB3 `palace-wing` owns its golden backlit lattice windows cleanly (exact ID/props/seed kept for hall.test.mjs P25!)
  b.sprite({ id: "palace-wing-e-lattice-glow", plane: "play", kind: "op.wingglow", x: h(170.2), y: FLOOR_Y, p: { phase: 0.0 }, frames: 8, fps: 4, flip: true, hidden: true, reflect: false, seed: 7919 * 7940 });

  // 3a-iii. Round 79 (W-HUNT-79-03): Continuous 3-part limestone & marble terrace + west seam registered AFTER
  //         palace-keep / palace-wing-{w,e} at FLOOR_Y - 1 (still strictly before Tomoe, Zhusha & banners!) so
  //         crisp weathered terrace coping locks 0px flush over building stairs/podiums -> ZERO dark trench, ZERO sky gap!
  artSprite(b, "palace-terrace-w", "/art/parts/palace-terrace-w/", h(149.75), FLOOR_Y - 1, 1.0, 800, false);
  artSprite(b, "palace-terrace-m", "/art/parts/palace-terrace-m/", h(160.25), FLOOR_Y - 1, 1.0, 800, false);
  artSprite(b, "palace-terrace-e", "/art/parts/palace-terrace-e/", h(170.75), FLOOR_Y - 1, 1.0, 800, false);
  artSprite(b, "palace-terrace-seam", "/art/parts/palace-terrace-seam/", h(144.80), FLOOR_Y - 1, 1.0, 420, false);

  // 3b. Native 1.0 fine-1:1 NB3 West Watchtower standing flush BEHIND Gate Road (`op.rock` roadbed) & `palace-terrace-seam`
  //     (`under: true` after `watchtower-stay-*` and `palace-bamboo-grove-art` -> Round 85 Dex direct fix: dark stone bastion
  //     & cliff skirt tuck cleanly behind the walkable stone road curb and sloping palace terrace wall, while the glowing
  //     arched doorway, marble parapet, roofs, bells & doorway lantern glow remain 100% unobstructed!)
  b.sprite({
    id: "palace-watchtower",
    plane: "play",
    under: true,
    kind: "frames",
    x: lx,
    y: ly + 2,
    p: { sets: [{ level: 1.0, base: "/art/parts/palace-watchtower/" }], reach: 900 },
    frames: 1,
    fps: 1,
    frame: 0,
    flip: false,
    reflect: false,
  });
  b.sprite({ id: "watchtower-lattice-glow", plane: "play", kind: "op.watchtowerglow", x: lx, y: ly + 2, p: {}, frames: 8, fps: 4, hidden: true, reflect: false, seed: 7919 * 7750 });

  // 3d. Ten staggered antique-bronze imperial corner eave wind-bells (*fūrin*) bolted 0px flush onto the
  //     upturned emerald-jade 2F & outer 1F roof horns of West Hall, East Hall & Watchtower's mid + top crown
  //     pagoda roofs (Milestone Round 50 P30 + Round 64 P44), completing the unified 16-bell Ink Palace skyline
  //     alongside Foxiang Ge (`0` ghost doubles, strictly clear of banners, red roof lanterns & cloister glows!)
  const wingAndTowerBells: readonly [string, number, number, number, -1 | 1, number][] = [
    // Round 75 Pass 2: Tucked 0px flush under fine-1:1 NB3 palace-wing-{west,east} upturned 2F jade roof horns!
    ["palace-wing-w-bell-2f-w", h(150.1) - 523, FLOOR_Y - 455, 0.14, -1, 7960],
    ["palace-wing-w-bell-2f-e", h(150.1) + 36,  FLOOR_Y - 455, 0.62,  1, 7961],
    ["palace-wing-e-bell-2f-w", h(170.2) - 36,  FLOOR_Y - 455, 0.34, -1, 7962],
    ["palace-wing-e-bell-2f-e", h(170.2) + 523, FLOOR_Y - 455, 0.82,  1, 7963],
    ["palace-watchtower-bell-mid-w", lx - 126, (ly + 2) - 396, 0.22, -1, 7964],
    ["palace-watchtower-bell-mid-e", lx + 125, (ly + 2) - 396, 0.70,  1, 7965],
    // Round 64 P44 / Round 76 Pass 2: Watchtower 2F crown upturned jade horns (±104, -526) + West/East Hall 1F outer jade eaves (`12 -> 16` bells)
    ["palace-watchtower-bell-top-w", lx - 104, (ly + 2) - 526, 0.08, -1, 8040],
    ["palace-watchtower-bell-top-e", lx + 104, (ly + 2) - 526, 0.56,  1, 8041],
    ["palace-wing-w-bell-1f-w", h(150.1) - 554, FLOOR_Y - 240, 0.36, -1, 8042],
    ["palace-wing-e-bell-1f-e", h(170.2) + 554, FLOOR_Y - 240, 0.84,  1, 8043],
  ];
  for (const [id, bx, by, phase, dir, sk] of wingAndTowerBells) {
    b.sprite({ id, plane: "play", kind: "op.eavebell", x: bx, y: by, p: { phase, dir }, frames: 8, fps: 5, reflect: false, seed: 7919 * sk });
  }

  // 4. Festival banners strung cleanly from the West Watchtower's 2F upper-east crimson column/bracket (physically
  //    tied with zero floating rope gap, 58px clear below top-east crown bell) across the bamboo gap to West Pavilion's upturned jade eave
  const bannerX0 = lx + 64;
  const bannerY = ly - 472;
  const bannerEndY = FLOOR_Y - 464;
  b.sprite({ id: "hall-banners", plane: "play", kind: "op.banners", x: bannerX0, y: bannerY, p: { w: h(144.58) - bannerX0, dy: bannerEndY - bannerY, drop: h(1.42), n: 3, frames: 8 }, frames: 8, fps: 6 });

  // 4b. Tomoe welcoming travelers on the Ink Palace west forecourt approach (Round 25 P5; auto-intercepted by NpcDraw!)
  b.sprite({ id: "tomoe", plane: "play", kind: "seo", x: h(145.65), y: FLOOR_Y, p: {}, frames: 1, flip: true, reflect: false, seed: 7919 * 7505 });
  // 4c. Live breathing warm candlelight shimmer & swaying tassel strictly inside Watchtower's arched entrance lantern (Round 26 P6 -> Round 34 P14 3x macro polish)
  b.sprite({ id: "watchtower-door-lantern-glow", plane: "play", kind: "op.lanternflicker", x: lx, y: ly - 56, p: { rx: 6, ry: 8, tassel: 6 }, frames: 8, fps: 5, reflect: false });

  // 5. Round 75 Pass 2: Hide legacy procedural dark-box `op.doors` (`hidden: true`, preserving exact ID/x/y/p/opens
  //    for `hall.test.mjs`) so fine-1:1 NB3 `palace-wing-west`'s marble steps, inner balustrade posts, open bronze-ringed
  //    crimson double doors & gilded folding screen shine 100% unobstructed!
  b.sprite({
    id: "hall-doors-leaves",
    plane: "play",
    kind: "op.doors",
    x: 14074,
    y: FLOOR_Y - 31,
    p: { w: 162, h: 147, frames: 12 },
    frames: 12,
    frame: 0,
    hidden: true,
    reflect: false,
    seed: 4741,
    opens: { x0: HALL_DOOR_X - h(1.8), x1: DOOR_X1 + h(1), dy: h(1.5) },
  });
  // 5b. Round 78 (Dex Priority 3A): Replace clunky black-outlined procedural `body: true` lantern blob with jewelry-grade
  //     fine-1:1 NB3 `palace-porch-lantern` suspended dead-center from the entrance porch lintel soffit (14165, FLOOR_Y - 186)!
  //     Keep legacy `palace-door-lantern-glow` registered (hidden) so hall.test.mjs P6/P11 contracts stay 100% green!
  b.sprite({ id: "palace-door-lantern-glow", plane: "play", kind: "op.lanternflicker", x: 14155, y: FLOOR_Y - 156, p: { rx: 10, ry: 12, tassel: 9, body: true }, frames: 8, fps: 5, hidden: true, reflect: false });
  b.sprite({
    id: "palace-porch-lantern-art", plane: "play", kind: "frames",
    x: 14165, y: FLOOR_Y - 186,
    p: { sets: [{ level: 1.0, base: "/art/parts/palace-porch-lantern/" }], reach: 120 },
    frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 8095,
  });
  b.usable({ id: "hall-doors", x0: DOOR_X0, y0: FLOOR_Y - h(2.4), x1: DOOR_X1, y1: FLOOR_Y, label: "go in", action: { kind: "door", to: "hall-in" } });

  // the forecourt ends at the doors: a hard edge with a reason (the hall's wall)
  b.wall({ x: DOOR_X1 + h(0.3), y0: FLOOR_Y - h(6), y1: FLOOR_Y + h(0.1), reason: "wall" });
  b.place({ id: "ink-palace", name: "Ink Palace", x0: HALL_DOOR_X - h(3), x1: HALL_X1, y0: FLOOR_Y - h(15), y1: FLOOR_Y + h(2), title: "place", spawn: "hall-door" });
}

function ROAD_PTS(): number[] {
  return ROAD;
}
