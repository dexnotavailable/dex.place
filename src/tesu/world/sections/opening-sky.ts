// The sky the opening falls through (the opening director, 10-18; the fall loop, rounds 1-2. Dex 10-16: "author every
// part of the scenery the camera passes: clouds, front fog layers on the camera, wind affecting the ofuda's path").
// Rev 6's camera (opening/beats.ts, lane F's close follow, Dex 10-20): the paper drops out of the black, the world
// below shows for one glimpse (1.35 s, zoom 0.16), then the camera rides down WITH the paper at zoom 4 (2.5-14.6 s)
// past the clouds, through the deck, out under it over the lake, and onto the catch. (The
// fog layers on the lens itself are opening/sky.ts; the sky's deep gradient, opening/fall-sky.ts.)
//
// The clouds are hand-pixelled (round 019b; until then the fall's 3D-rendered CLOUD LIBRARY, cloud-library.ts, which
// read as a second cloud family beside the world's): the same brush, palette and upper-left sun as the TESU world's
// cumulus (kagami-backdrop.ts), so the fall and the world are one sky from T=0 (art/library/opening/pixel-clouds.ts).
// One family: towers, heaps, puffs, far heaps, the deck's chunks, low stratus and high cirrus. Each is placed by WHEN
// and WHERE the camera sees it, composed on Dex's 1920 x 1080 frame (REF): its 3D place is solved from the camera's
// keys, so a change of the camera moves the clouds with it. Distance is in the art (the far ones compressed toward the sky) and the planes'
// parallax; no haze is laid over them (fade 0). They sit above every play frame, and are hidden outside the fall
// (game.ts syncFall). Placed last with explicit seeds: nothing else in the world is reseeded.

import { H } from "../../config.ts";
import type { WorldBuilder } from "../build.ts";
import type { Bob } from "../../render/bob.ts";
import { PLANES, type PlaneId } from "../types.ts";
import { BEATS, keysAt } from "../../opening/timeline.ts";
import { planeScale } from "../../render/view.ts";
import { DECK_Y, LAKE_Y } from "./common.ts";
import { PIXEL_CLOUDS } from "../../art/library/opening/pixel-clouds.ts";

/** The frame the placements are composed on (Dex plays at 1920 x 1080, one art px per screen px). */
export const REF = { W: 1920, H: 1080 } as const;

/**
 * The 3D point on a plane that the opening's camera shows at frame point (fx, fy) (shares of REF) at T: the cloud's
 * base middle lands there.
 */
export function fallPoint(T: number, plane: PlaneId, fx: number, fy: number): [number, number] {
  const herX = BEATS.her.catchXH * H;
  const s0 = keysAt(T, herX, REF.W, REF.H);
  const z = s0.zoom, s = planeScale(PLANES[plane].rate, z);
  const eye = DECK_Y - ((s0.anchor - s0.horizon) * REF.H) / z;
  const hz = s0.horizon * REF.H;
  return [(fx * REF.W - REF.W / 2) / s + s0.cx, (fy * REF.H - hz) / s + eye];
}

export interface FallCloud {
  id: string;
  plane: PlaneId;
  /** When the camera sees its base middle at (fx, fy) (shares of the 1920 x 1080 frame). */
  T: number;
  fx: number;
  fy: number;
  /** Which hand-pixelled cloud (pixel-clouds.ts). */
  cloud: keyof typeof PIXEL_CLOUDS;
  /**
   * Composed low, in the play sky by design (the deck overhead at the break-out; the far heaps and stratus toward the
   * horizon): hidden outside the fall (game.ts syncFall), so only the close band the fall hands off to (the catch, the
   * walk) must never see it.
   */
  low?: boolean;
}

/** A fall cloud's bounds round its anchor (level-1 px of its plane): [x0, y0, x1, y1]. */
export function cloudBounds(id: string): [number, number, number, number] {
  const c = (PIXEL_CLOUDS as Record<string, (typeof PIXEL_CLOUDS)[keyof typeof PIXEL_CLOUDS] | undefined>)[id];
  if (!c) throw new Error(`no cloud ${id} in pixel-clouds.ts`);
  return [-c.ax, -c.ay, c.w - c.ax, c.h - c.ay];
}

/**
 * The fall's clouds, by the moment they are composed for (lanesrtall\KEYFRAMES.md; rev 6, lane F's close follow:
 * the camera rides down WITH the paper at zoom 4 from 2.5 s, so the clouds pass the paper, rising past it, nearer
 * planes faster: the far heaps barely move (~30 px/s), the mid plane's ~125 px/s, the back plane's ~410 px/s). Every
 * cloud is behind the paper (it is drawn near the lens, over every plane), and the paper's column (x 0.40-0.62 of the
 * frame) is kept to open sky or a shaded body, never a lit crown parked behind it. Within a plane the later-placed
 * draws in front.
 */
export const FALL_CLOUDS: readonly FallCloud[] = [
  // --- the drop out of the black (0.64-1.3 s): grand Shinkai towers flanking the drop, 4 unique zenith cirrus forms,
  // and distinct windswept stratus ribbons + distant sunlit far banks (ZERO vertically stacked duplicate silhouettes!)
  { id: "fall-cirrus-drop-a", plane: "far", T: 0.8, fx: 0.68, fy: 0.24, cloud: "px-ci-l" },
  { id: "fall-cirrus-drop-b", plane: "far", T: 0.8, fx: 0.14, fy: 0.34, cloud: "px-ci-l" },
  { id: "fall-wisp-hi-a", plane: "far", T: 1.0, fx: 0.19, fy: 0.44, cloud: "px-ci-w" },
  { id: "fall-wisp-hi-b", plane: "far", T: 1.0, fx: 0.85, fy: 0.62, cloud: "px-ci-w" },
  { id: "fall-cirrus-b", plane: "far", T: 2.94, fx: 0.88, fy: 0.22, cloud: "px-ci-f" },
  { id: "fall-st-drop-a", plane: "far", T: 0.8, fx: 0.24, fy: 0.84, cloud: "px-st-l" },
  { id: "fall-st-drop-b", plane: "far", T: 0.8, fx: 0.78, fy: 0.92, cloud: "px-st-w" },
  { id: "fall-far-field-a", plane: "far", T: 0.8, fx: 0.36, fy: 0.92, cloud: "px-far-s" },
  { id: "fall-far-field-b", plane: "far", T: 0.8, fx: 0.66, fy: 1.04, cloud: "px-far-m" },
  { id: "fall-tower-west", plane: "mid", T: 0.8, fx: 0.10, fy: 0.96, cloud: "px-tower-s" },
  { id: "fall-tower", plane: "mid", T: 0.8, fx: 1.05, fy: 1.32, cloud: "px-tower-l" },
  // --- the ride (2.5-7 s, zoom 4): continuous multi-depth Shinkai skyfall with ZERO stacked or repeated twin stamps —
  // one unique arched px-ci-s on upper-right, S-curved px-ci-f feathering, varied stratus & distinct far crests
  { id: "fall-cirrus-mid-c1", plane: "far", T: 4.2, fx: 0.58, fy: 0.24, cloud: "px-ci-f" },
  { id: "fall-cirrus-mid-c2", plane: "far", T: 4.2, fx: 0.76, fy: 0.43, cloud: "px-ci-s" },
  { id: "fall-st-mid-c1", plane: "far", T: 4.2, fx: 0.25, fy: 0.54, cloud: "px-st-w" },
  { id: "fall-far-mid-c", plane: "far", T: 4.2, fx: 0.63, fy: 0.68, cloud: "px-far-w" },
  { id: "fall-cirrus-mid-hi", plane: "far", T: 6.2, fx: 0.44, fy: 0.18, cloud: "px-ci-w" },
  { id: "fall-st-mid-lo", plane: "far", T: 6.2, fx: 0.72, fy: 0.46, cloud: "px-st-m" },
  { id: "fall-far-heap-a", plane: "far", T: 3.0, fx: 0.08, fy: 1.02, cloud: "px-far-m" },
  { id: "fall-far-heap-b", plane: "far", T: 3.0, fx: 0.74, fy: 1.08, cloud: "px-far-s" },
  { id: "fall-far-heap-c", plane: "far", T: 6.6, fx: 0.94, fy: 1.02, cloud: "px-far-w" },
  { id: "fall-st-ride-a", plane: "far", T: 4.633, fx: 0.14, fy: 0.78, cloud: "px-st-m" },
  { id: "fall-st-ride-b", plane: "far", T: 4.633, fx: 0.86, fy: 0.88, cloud: "px-st-l" },
  { id: "fall-cirrus-ride", plane: "far", T: 4.633, fx: 0.34, fy: 0.16, cloud: "px-ci-l" },
  { id: "fall-tower-b", plane: "mid", T: 8.2, fx: -0.06, fy: 0.9, cloud: "px-tower-m" },
  { id: "fall-puff-e", plane: "back", T: 3.6, fx: 0.97, fy: 0.62, cloud: "px-puff-l" },
  { id: "fall-puff-w", plane: "back", T: 5.6, fx: 0.08, fy: 0.6, cloud: "px-puff-m" },
  // --- the fog and the gust (6-9 s): sunlit puffs rushing past the flanks, sweeping stratus ribbon under the west tower
  { id: "fall-puff-fog-w", plane: "back", T: 6.95, fx: -0.06, fy: 0.8, cloud: "px-puff-l" },
  { id: "fall-puff-fog-e", plane: "back", T: 6.95, fx: 0.86, fy: 0.9, cloud: "px-puff-s" },
  { id: "fall-st-gust", plane: "far", T: 8.2, fx: 0.16, fy: 0.72, cloud: "px-st-w" },
  // --- the deck (7.5-11.6 s): Shinkai cumulus deck canyon parting cleanly around the paper's column
  { id: "fall-cirrus-deck", plane: "far", T: 10.617, fx: 0.78, fy: 0.20, cloud: "px-ci-f" },
  { id: "fall-st-deck", plane: "far", T: 10.617, fx: 0.68, fy: 0.58, cloud: "px-st-l" },
  { id: "fall-deck-e2", plane: "back", T: 10.617, fx: 1.47, fy: 318 / 1080, cloud: "px-deck-l", low: true },
  { id: "fall-deck-e", plane: "back", T: 10.617, fx: 1.37, fy: 343 / 1080, cloud: "px-deck-m", low: true },
  { id: "fall-deck-w", plane: "back", T: 10.617, fx: -0.32, fy: 361 / 1080, cloud: "px-deck-l", low: true },
  { id: "fall-deck-m", plane: "back", T: 10.617, fx: -0.056, fy: 400 / 1080, cloud: "px-deck-s", low: true },
  // --- under the deck (10-12 s): sunlit cumulus billows rushing past the frame's foot
  { id: "fall-bank-deck-e", plane: "back", T: 10.617, fx: 0.87, fy: 1.49, cloud: "px-heap", low: true },
  { id: "fall-bank-deck-m", plane: "back", T: 10.617, fx: 0.5, fy: 1.09, cloud: "px-puff-l", low: true },
  // --- Round 42 S19 mid-dive flanking mid-plane cumulus towers & pre-deck rushing puff (appended last -> 0 reseed!)
  // Closes the T=5.6..7.8s mid-plane parallax gap (continuous far+mid+back 3-plane depth, paper column 0.40..0.62 clear!)
  { id: "fall-tower-mid-w", plane: "mid", T: 4.4, fx: 0.04, fy: 0.96, cloud: "px-tower-m" },
  { id: "fall-tower-mid-e", plane: "mid", T: 7.4, fx: 0.98, fy: 0.96, cloud: "px-tower-s" },
  { id: "fall-puff-deck-e", plane: "back", T: 9.2, fx: 0.96, fy: 0.72, cloud: "px-puff-m" },
];

/**
 * Multi-depth Makoto Shinkai pixel-art sky architecture for the TESU world (plane "sky", native level 1.0).
 * Added with explicit seeds in openingSky() (which runs last in buildWorld, zero reseeding of existing land).
 * Non-"fall-" ids stay active across the entire world (Kagami, widest TESU vista, Sky Palaces, Ink Palace, Shanshui)
 * and transition seamlessly from the opening plunge.
 * - `under: true` layers draw behind the hero cumulus and Bell/Drum sky islands (high zenith cirrus, panoramic
 *   horizon cumulus banks dissolving into the far mist sea via `fadeFoot`, and mid-far sunlit cumulus wings).
 * - `under: false` aerial mist veils bob in lockstep with Bell & Drum sky palaces to soften their dark rocky roots.
 */
function tesuSkyArchitecture(b: WorldBuilder): void {
  const rs = PLANES.sky.rate;
  const wrap: [number, number] = [-2200 / rs, 3000 / rs];
  let idx = 0;
  const skyPart = (
    id: string,
    part: string,
    sx: number,
    up: number,
    opts: { drift?: number; fade?: number; fadeFoot?: [number, number]; under?: boolean; reach?: number; bob?: Bob; frame?: number } = {},
  ): void => {
    b.sprite({
      id,
      plane: "sky",
      kind: "frames",
      x: sx / rs,
      y: LAKE_Y - up / rs,
      p: { sets: [{ level: 1.0, base: `/art/parts/${part}/` }], reach: opts.reach ?? 1100 },
      frames: 1,
      fps: 1,
      ...(opts.frame !== undefined ? { frame: opts.frame } : { path: wrap, drift: opts.drift ?? 0.65 }),
      ...(opts.bob ? { bob: opts.bob } : {}),
      reflect: false,
      under: opts.under ?? true,
      fade: opts.fade ?? 0,
      ...(opts.fadeFoot ? { fadeFoot: opts.fadeFoot } : {}),
      seed: 7919 * (9200 + idx++),
    });
  };

  // Layer 1 (farthest): High-altitude sweeping Shinkai pixel cirrus wisps across the cobalt zenith
  // (Round 68: multi-layer wind shear — serene high-altitude drift 1.55..1.85 px/s + subtle 1px vertical breath,
  // keeping morning sun core + bloom and lifted crimson TESU title zone 100% unobstructed at every zoom)
  skyPart("sky-cirrus-far-w", "sky-cirrus-east", -1040, 395, { drift: 1.55, fade: 0.09, reach: 700, bob: { ay: 1, py: 22.0, ph: 0.4 } });
  skyPart("sky-cirrus-w1", "sky-cirrus-west", 172, 484, { drift: 1.68, fade: 0.08, reach: 700, bob: { ay: 1, py: 24.5, ph: 1.7 } });
  skyPart("sky-cirrus-e1", "sky-cirrus-east", 780, 442, { drift: 1.78, fade: 0.05, reach: 700, bob: { ay: 1, py: 20.5, ph: 3.1 } });
  skyPart("sky-cirrus-tsuji", "sky-cirrus-tsuji", 1095, 294, { drift: 1.72, fade: 0.05, reach: 700, bob: { ay: 1, py: 23.0, ph: 4.5 } });
  skyPart("sky-cirrus-far-e", "sky-cirrus-west", 1480, 420, { drift: 1.62, fade: 0.08, reach: 700, bob: { ay: 1, py: 21.5, ph: 5.6 } });

  // Layer 2 (far horizon): Continuous rolling sunlit distant horizon cumulus banks rising directly out of the far mist sea
  // (Round 68: mid-speed atmospheric drift 2.45..2.92 px/s shearing cleanly past high cirrus + staggered 2px thermal billow)
  skyPart("sky-horizon-far-w", "sky-horizon-east", -1160, -38, { drift: 2.52, fade: 0.11, fadeFoot: [0.46, 0.98], reach: 1050, bob: { ay: 2, py: 17.5, ph: 0.3 } });
  skyPart("sky-horizon-w1", "sky-horizon-west", -600, -40, { drift: 2.74, fade: 0.10, fadeFoot: [0.46, 0.98], reach: 1050, bob: { ay: 2, py: 15.8, ph: 1.4 } });
  skyPart("sky-horizon-bridge-w", "sky-horizon-east", -220, -38, { drift: 2.46, fade: 0.13, fadeFoot: [0.48, 0.99], reach: 1050, bob: { ay: 2, py: 19.2, ph: 2.6 } });
  skyPart("sky-horizon-c1", "sky-horizon-east", 110, -38, { drift: 2.66, fade: 0.11, fadeFoot: [0.46, 0.98], reach: 1050, bob: { ay: 2, py: 16.4, ph: 3.8 } });
  skyPart("sky-horizon-bridge-c", "sky-horizon-west", 475, -30, { drift: 2.58, fade: 0.10, fadeFoot: [0.48, 0.99], reach: 1050, bob: { ay: 2, py: 18.6, ph: 4.9 } });
  skyPart("sky-horizon-e1", "sky-horizon-west", 840, -40, { drift: 2.86, fade: 0.08, fadeFoot: [0.46, 0.98], reach: 1050, bob: { ay: 2, py: 15.2, ph: 0.9 } });
  skyPart("sky-horizon-e2", "sky-horizon-east", 1560, -38, { drift: 2.68, fade: 0.09, fadeFoot: [0.46, 0.98], reach: 1050, bob: { ay: 2, py: 17.0, ph: 2.2 } });
  skyPart("sky-horizon-far-e", "sky-hoaipho-bank", 2160, -32, { drift: 2.54, fade: 0.11, fadeFoot: [0.46, 0.98], reach: 1050, bob: { ay: 2, py: 18.0, ph: 3.5 } });

  // Layer 3 (mid-far cumulus wings): Distinct sunlit Shinkai cumulus banks spanning west, east, Tsuji, and far-east sky
  // (Round 68: livelier nearer-sky wind shear 3.85..4.45 px/s + 3px organic thermal bobbing past horizon & cirrus decks)
  skyPart("sky-mid-west", "sky-cumulus-west", -490, 56, { drift: 4.35, fade: 0.04, fadeFoot: [0.26, 0.60], reach: 950, bob: { ay: 3, py: 12.6, ph: 0.6 } });
  skyPart("sky-mid-east", "sky-fall-deck-l", 730, 50, { drift: 4.10, fade: 0.06, fadeFoot: [0.36, 0.80], reach: 1150, bob: { ay: 3, py: 14.2, ph: 2.1 } });
  skyPart("sky-mid-tsuji-e", "sky-hoaipho-bank", 1085, 66, { drift: 3.88, fade: 0.04, fadeFoot: [0.34, 0.78], reach: 820, bob: { ay: 3, py: 13.4, ph: 3.7 } });
  skyPart("sky-mid-far-east", "sky-hoaipho-tower", 1820, 62, { drift: 4.22, fade: 0.04, fadeFoot: [0.32, 0.76], reach: 950, bob: { ay: 3, py: 11.8, ph: 5.0 } });

  // Layer 4 (sky-isle aerial mist): Unique gossamer blue-white mist veils bobbing in lockstep with Bell & Drum sky palaces
  // Drawn after the island roots (`under: false`) so each isle floats on its own distinct curved Shinkai mist ribbon
  const BELL: Bob = { ay: 6, py: 7.4, ax: 2, px: 11.0, ph: 0 };
  const DRUM: Bob = { ay: 5, py: 6.1, ax: 2, px: 9.3, ph: 2.1 };
  skyPart("sky-isle-veil-bell", "sky-isle-veil", 562, 200, { frame: 0, bob: BELL, under: false, fade: 0.14, fadeFoot: [0.45, 0.72], reach: 380 });
  skyPart("sky-isle-veil-drum", "sky-isle-veil-drum", 744, 223, { frame: 0, bob: DRUM, under: false, fade: 0.12, fadeFoot: [0.42, 0.68], reach: 380 });

  // Layer 5 (Yuemen & Shanshui far-east rolling cloud-sea crests on plane "far", native level 1.0, static so they never
  // drift into Kagami): sit right over `far` `plain`'s flat top (`y = LAKE_Y`, row 114 in Yuemen) with `under: false`
  // while staying strictly behind mid/back Shanshui karst monoliths, turning Yuemen's top edge into an organic sunlit
  // sea of clouds meeting the cobalt-azure sky.
  const rf = PLANES.far.rate;
  const farPart = (
    id: string,
    part: string,
    fx: number,
    baseY: number,
    up: number,
    opts: { fade?: number; fadeFoot?: [number, number]; white?: number; under?: boolean; reach?: number; bob?: Bob } = {},
  ): void => {
    const slot = idx++;
    const isHighCirrus = id.includes("-ci-");
    const cloudBob: Bob = opts.bob ?? {
      ax: isHighCirrus ? 18 + (slot % 3) * 3 : 13 + (slot % 4) * 3,
      px: isHighCirrus ? 38 + (slot % 4) * 4.5 : 30 + (slot % 5) * 4.2,
      ay: isHighCirrus ? 1 : 2,
      py: isHighCirrus ? 19 + (slot % 3) * 2.5 : 13.5 + (slot % 4) * 2.4,
      ph: (slot * 1.19) % (Math.PI * 2),
    };
    b.sprite({
      id,
      plane: "far",
      kind: "frames",
      x: fx / rf,
      y: baseY - up / rf,
      p: { sets: [{ level: 1.0, base: `/art/parts/${part}/` }], reach: opts.reach ?? 900 },
      frames: 1,
      fps: 1,
      frame: 0,
      bob: cloudBob,
      reflect: false,
      under: opts.under ?? true,
      fade: opts.fade ?? 0.2,
      ...(opts.fadeFoot ? { fadeFoot: opts.fadeFoot } : {}),
      ...(opts.white !== undefined ? { white: opts.white } : {}),
      seed: 7919 * (9200 + slot),
    });
  };
  farPart("sky-yuemen-crest-w0", "sky-yuemen-crest", 2080, LAKE_Y, -44, { under: false, fade: 0.30, fadeFoot: [0.48, 0.96], reach: 780 });
  farPart("sky-yuemen-crest-w1", "sky-hoaipho-bank", 2450, LAKE_Y, -14, { under: false, fade: 0.28, fadeFoot: [0.48, 0.96], reach: 820 });
  farPart("sky-yuemen-crest-c",  "sky-yuemen-crest", 2940, LAKE_Y, -16, { under: false, fade: 0.28, fadeFoot: [0.48, 0.96], reach: 780 });
  farPart("sky-yuemen-crest-e1", "sky-hoaipho-bank", 3400, LAKE_Y, -38, { under: false, fade: 0.29, fadeFoot: [0.48, 0.96], reach: 820 });
  farPart("sky-yuemen-crest-e2", "sky-yuemen-crest", 3860, LAKE_Y, -44, { under: false, fade: 0.30, fadeFoot: [0.48, 0.96], reach: 780 });
  farPart("sky-yuemen-crest-e3", "sky-hoaipho-bank", 4340, LAKE_Y, -40, { under: false, fade: 0.30, fadeFoot: [0.48, 0.96], reach: 820 });

  // Layer 5a (Kite Line & The Peak mid-lower sunlit altocumulus bridge on plane "far", up = -162..-170):
  // Bridges the vertical haze gap between Layer 5 (`up = -14..-44`) and Layer 5b (`up = -305..-310`) across
  // Kite Line (`y = 55..78%`), The Peak, Tsuji, Flume, and East Pavilion, while staying 100% off-screen east of
  // Hoài Phố, Kagami, Widest TESU, and Prize Court (`fx >= 2630`, `x0 > 1600`).
  farPart("sky-kite-alto-w",  "sky-horizon-east", 2630, LAKE_Y, -162, { under: false, fade: 0.44, fadeFoot: [0.46, 0.96], white: 0.04, reach: 820 });
  farPart("sky-kite-alto-c",  "sky-hoaipho-bank", 3160, LAKE_Y, -170, { under: false, fade: 0.46, fadeFoot: [0.46, 0.96], white: 0.04, reach: 820 });
  farPart("sky-kite-alto-e1", "sky-horizon-west", 3720, LAKE_Y, -164, { under: false, fade: 0.44, fadeFoot: [0.46, 0.96], white: 0.04, reach: 820 });
  farPart("sky-kite-alto-e2", "sky-horizon-east", 4280, LAKE_Y, -168, { under: false, fade: 0.46, fadeFoot: [0.46, 0.96], white: 0.04, reach: 820 });

  // Layer 5b (Silk Line & Eastern sky-realm mid-chasm Unkai cloud waves on plane "far", up = -322..-305, behind mid/back
  // karst pillars): sweeps luminous high-altitude Makoto Shinkai sea-of-clouds billows across the upper Silk Line climb
  // sky (`t10..t20`, `fx = 1040..1780`, strictly off-screen above `y = 0` in desktop & mobile Hoài Phố!), behind Kumoji
  // Station & Kumoji road (`1232..3035`), beneath The Peak (`y = 635..900`), above East Pavilion's prayer-flag suspension
  // bridge (`y = 400..700`), and behind Tsuji/Yuemen's towering karst spires.
  farPart("sky-eastern-unkai-w2", "sky-unkai-swirl", 1040, LAKE_Y, -322, { under: false, fade: 0.59, fadeFoot: [0.46, 0.96], white: 0.08, reach: 820 });
  farPart("sky-eastern-unkai-w1", "sky-unkai-crest", 1420, LAKE_Y, -318, { under: false, fade: 0.59, fadeFoot: [0.46, 0.96], white: 0.08, reach: 820 });
  farPart("sky-eastern-unkai-w0", "sky-unkai-crest", 1780, LAKE_Y, -310, { under: false, fade: 0.58, fadeFoot: [0.44, 0.96], white: 0.08, reach: 820 });
  farPart("sky-eastern-unkai-w",  "sky-unkai-swirl", 2420, LAKE_Y, -305, { under: false, fade: 0.58, fadeFoot: [0.44, 0.96], white: 0.08, reach: 820 });
  farPart("sky-eastern-unkai-c",  "sky-unkai-crest", 3120, LAKE_Y, -310, { under: false, fade: 0.58, fadeFoot: [0.44, 0.96], white: 0.08, reach: 820 });
  farPart("sky-eastern-unkai-e1", "sky-unkai-swirl", 3840, LAKE_Y, -305, { under: false, fade: 0.58, fadeFoot: [0.44, 0.96], white: 0.08, reach: 820 });
  farPart("sky-eastern-unkai-e2", "sky-unkai-crest", 4480, LAKE_Y, -310, { under: false, fade: 0.58, fadeFoot: [0.44, 0.96], white: 0.08, reach: 820 });

  // Layer 5bc (Flume mid-lower chasm altocumulus/Unkai bridge on plane "far", up = -448..-454):
  // Bridges the pale mid-lower gap between Layer 5b (`up = -310`) and Layer 5c (`up = -585`) behind the Flume
  // karst pillars (`y = 48..74%`), strictly east of Hoài Phố, Kagami, Widest TESU & Prize Court (`fx >= 2630`).
  farPart("sky-flume-band-w",  "sky-horizon-east", 2630, LAKE_Y, -452, { under: false, fade: 0.52, fadeFoot: [0.46, 0.96], white: 0.06, reach: 820 });
  farPart("sky-flume-band-c",  "sky-unkai-swirl",  3140, LAKE_Y, -448, { under: false, fade: 0.52, fadeFoot: [0.46, 0.96], white: 0.06, reach: 820 });
  farPart("sky-flume-band-e1", "sky-horizon-west", 3680, LAKE_Y, -454, { under: false, fade: 0.52, fadeFoot: [0.46, 0.96], white: 0.06, reach: 820 });
  farPart("sky-flume-band-e2", "sky-unkai-crest",  4240, LAKE_Y, -450, { under: false, fade: 0.52, fadeFoot: [0.46, 0.96], white: 0.06, reach: 820 });

  // Layer 5m (Kumoji Upper Station, Kumoji Road, Tsuji, Flume & East Pavilion mid-plane sunlit Shinkai cloud-sea strata
  // on plane "mid", `under: true`): draws AFTER `"sky"` & `"far"` (sealing `far` `plain`'s secondary `farPlainY` edge
  // across Kumoji Upper Station, Kumoji Road, Tsuji & East Pavilion) and BEFORE `"mid"`'s baked plate (`P2` karst
  // pillars, since `MID_SEA` now ends at `mid x = 6300` west of Kumoji Station!) so `fadeFoot` never stamps flat
  // horizontal notches across dark-grey `P2` Zhangjiajie karst pillars! Richer sunlit cream/cobalt contrast (`fade 0.12..0.24`,
  // zero white bleach) separates this nearer mid-plane cloud deck cleanly in front of the mist-veiled far cloud ocean,
  // while staying 100% mathematically off-screen across ALL 17 protected vistas (`x >= 248 H`, `midX left >= 6270 > 6243`).
  const midCloud = (id: string, part: string, xH: number, yH: number, opts: { fade?: number; fadeFoot?: [number, number]; white?: number; reach?: number; bob?: Bob } = {}): void => {
    const slot = idx++;
    const westEdge = xH <= 252;
    const cloudBob: Bob = opts.bob ?? {
      ax: westEdge ? 7 : 10 + (slot % 4) * 2,
      px: 23 + (slot % 5) * 3.4,
      ay: 2,
      py: 11.2 + (slot % 4) * 2.1,
      ph: (slot * 1.37) % (Math.PI * 2),
    };
    b.sprite({
      id,
      plane: "mid",
      kind: "frames",
      x: xH * H,
      y: yH * H,
      p: { sets: [{ level: 1.0, base: `/art/parts/${part}/` }], reach: opts.reach ?? 700 },
      frames: 1,
      fps: 1,
      frame: 0,
      bob: cloudBob,
      reflect: false,
      under: true,
      fade: opts.fade ?? 0.20,
      ...(opts.fadeFoot ? { fadeFoot: opts.fadeFoot } : {}),
      ...(opts.white !== undefined ? { white: opts.white } : {}),
      seed: 7919 * (9200 + slot),
    });
  };
  midCloud("sky-kumoji-mid-w0",    "sky-horizon-east", 248,   74.6, { fade: 0.05, fadeFoot: [0.46, 0.92], reach: 820 });
  midCloud("sky-kumoji-mid-w0b",   "sky-unkai-swirl",  248.5, 79.4, { fade: 0.13, fadeFoot: [0.46, 0.94], reach: 820 });
  midCloud("sky-kumoji-mid-w1",    "sky-yuemen-crest", 263,   73.8, { fade: 0.05, fadeFoot: [0.46, 0.92], reach: 780 });
  midCloud("sky-kumoji-chasm-w0",  "sky-horizon-west", 251,   92.8, { fade: 0.18, fadeFoot: [0.46, 0.96], reach: 820 });
  midCloud("sky-kumoji-chasm-w1",  "sky-hoaipho-bank", 274,   94.0, { fade: 0.18, fadeFoot: [0.46, 0.96], reach: 820 });
  midCloud("sky-kumoji-mid-w",     "sky-yuemen-crest", 278,   73.2, { fade: 0.06, fadeFoot: [0.46, 0.92], reach: 780 });
  midCloud("sky-kumoji-mid-c",     "sky-hoaipho-bank", 294,   73.4, { fade: 0.06, fadeFoot: [0.46, 0.92], reach: 820 });
  midCloud("sky-kumoji-mid-e",     "sky-yuemen-crest", 322,   72.8, { fade: 0.06, fadeFoot: [0.46, 0.92], reach: 780 });
  midCloud("sky-tsuji-mid-w",      "sky-hoaipho-bank", 344,   72.2, { fade: 0.06, fadeFoot: [0.44, 0.90], reach: 820 });
  midCloud("sky-flume-mid-w",      "sky-cirrus-east",  356,   76.8, { fade: 0.11, fadeFoot: [0.44, 0.92], reach: 660 });
  midCloud("sky-flume-mid-c",      "sky-unkai-swirl",  384,   77.6, { fade: 0.13, fadeFoot: [0.48, 0.92], reach: 820 });
  midCloud("sky-flume-mid-e",      "sky-cirrus-west",  408,   77.0, { fade: 0.11, fadeFoot: [0.44, 0.92], reach: 660 });
  midCloud("sky-tsuji-arch-mid-w", "sky-hoaipho-bank", 348,   92.5, { fade: 0.18, fadeFoot: [0.46, 0.96], reach: 820 });
  midCloud("sky-east-pav-mid-w",   "sky-unkai-swirl",  428,   72.2, { fade: 0.06, fadeFoot: [0.46, 0.92], reach: 820 });
  midCloud("sky-east-pav-mid-e",   "sky-yuemen-crest", 454,   73.2, { fade: 0.07, fadeFoot: [0.46, 0.92], reach: 780 });

  // Layer 5c (Tsuji & East Pavilion open viaduct archway chasm mist): luminous high-key cloud-sea billows glowing softly
  // through Tsuji's newly opened vaulted stone viaduct arches (y = 664..934, 100% below deck y = 621) and beneath East
  // Pavilion's cliff catwalk (y = 707..900), while staying strictly east of Prize Court/Prow (left edge >= 2276 > 2269),
  // strictly below Kumoji's bridge deck, off-screen below The Peak, and softly tucked behind Yuemen's stone dome.
  farPart("sky-tsuji-chasm-w",  "sky-yuemen-crest", 2650, LAKE_Y, -590, { under: false, fade: 0.60, fadeFoot: [0.46, 0.96], reach: 780 });
  farPart("sky-tsuji-chasm-c",  "sky-hoaipho-bank", 3220, LAKE_Y, -580, { under: false, fade: 0.60, fadeFoot: [0.46, 0.96], reach: 820 });
  farPart("sky-tsuji-chasm-e1", "sky-yuemen-crest", 3800, LAKE_Y, -590, { under: false, fade: 0.60, fadeFoot: [0.46, 0.96], reach: 780 });
  farPart("sky-tsuji-chasm-e2", "sky-hoaipho-bank", 4360, LAKE_Y, -580, { under: false, fade: 0.60, fadeFoot: [0.46, 0.96], reach: 820 });

  // Layer 5d (Pillar Hop & Prize Court Prow swirling Shinkai Sea of Clouds / Unkai on plane "play", `under: true`):
  // Draws AFTER court.ts:54's solid-white `after: "back"` mist sheet and BEFORE Prize Court's stone cliff, cliff pine,
  // prow plank, Pillar Hop pillars, rope cables, hanging paper charms, and Zhusha — transforming the giant flat white
  // fog void on the right 65% of Pillar Hop (`192..252 H`) into a breathtaking multi-depth sunlit ocean of clouds at
  // exact 1:1 native pixel parity (stays 100% off-screen east of widest/Prize Court and west of Kumoji Station).
  const playUnkai = (
    id: string,
    part: string,
    xH: number,
    yH: number,
    opts: { fade?: number; fadeFoot?: [number, number]; white?: number; reach?: number; bob?: Bob } = {},
  ): void => {
    const slot = idx++;
    const tier = id.includes("-hop-c") ? 2 : id.includes("-hop-b") ? 1 : 0;
    const cloudBob: Bob = opts.bob ?? {
      ax: tier === 2 ? 18 : tier === 1 ? 14 : 10,
      px: (tier === 2 ? 15.5 : tier === 1 ? 19.0 : 23.5) + (slot % 4) * 2.2,
      ay: tier === 0 ? 2 : 3,
      py: (tier === 2 ? 8.8 : tier === 1 ? 10.2 : 11.8) + (slot % 3) * 1.4,
      ph: (slot * 1.29) % (Math.PI * 2),
    };
    b.sprite({
      id,
      plane: "play",
      kind: "frames",
      x: xH * H,
      y: yH * H,
      p: { sets: [{ level: 1.0, base: `/art/parts/${part}/` }], reach: opts.reach ?? 520 },
      frames: 1,
      fps: 1,
      frame: 0,
      bob: cloudBob,
      reflect: false,
      under: true,
      fade: opts.fade ?? 0.2,
      ...(opts.fadeFoot ? { fadeFoot: opts.fadeFoot } : {}),
      ...(opts.white !== undefined ? { white: opts.white } : {}),
      seed: 7919 * (9200 + slot),
    });
  };
  // Band A (upper-abyss sunlit misty Unkai crests emerging softly right beneath the misty Shanshui karst spires)
  playUnkai("sky-unkai-hop-a1", "sky-unkai-crest", 196.2, 61.75, { fade: 0.40, fadeFoot: [0.38, 0.74], white: 0.16 });
  playUnkai("sky-unkai-hop-a2", "sky-unkai-swirl", 203.2, 61.95, { fade: 0.42, fadeFoot: [0.38, 0.76], white: 0.16 });
  playUnkai("sky-unkai-hop-a3", "sky-unkai-crest", 210.8, 63.10, { fade: 0.40, fadeFoot: [0.38, 0.74], white: 0.16 });
  playUnkai("sky-unkai-hop-a4", "sky-unkai-swirl", 219.5, 66.20, { fade: 0.40, fadeFoot: [0.38, 0.74], white: 0.14 });
  playUnkai("sky-unkai-hop-a5", "sky-unkai-crest", 229.0, 69.50, { fade: 0.40, fadeFoot: [0.38, 0.74], white: 0.14 });
  playUnkai("sky-unkai-hop-a6", "sky-unkai-swirl", 238.5, 72.80, { fade: 0.40, fadeFoot: [0.38, 0.74], white: 0.14 });
  playUnkai("sky-unkai-hop-a7", "sky-unkai-crest", 247.2, 75.80, { fade: 0.40, fadeFoot: [0.38, 0.74], white: 0.14 });
  // Band B (mid-abyss sweeping swirling Shinkai cloud-sea billows across the full Pillar Hop chasm)
  playUnkai("sky-unkai-hop-b1", "sky-unkai-swirl", 194.8, 62.90, { fade: 0.16, fadeFoot: [0.30, 0.56], white: 0.06 });
  playUnkai("sky-unkai-hop-b2", "sky-unkai-crest", 201.4, 63.20, { fade: 0.16, fadeFoot: [0.30, 0.56], white: 0.06 });
  playUnkai("sky-unkai-hop-b3", "sky-unkai-swirl", 208.2, 63.80, { fade: 0.16, fadeFoot: [0.30, 0.56], white: 0.06 });
  playUnkai("sky-unkai-hop-b4", "sky-unkai-crest", 217.5, 67.60, { fade: 0.16, fadeFoot: [0.30, 0.56], white: 0.06 });
  playUnkai("sky-unkai-hop-b5", "sky-unkai-swirl", 227.5, 71.10, { fade: 0.16, fadeFoot: [0.30, 0.56], white: 0.06 });
  playUnkai("sky-unkai-hop-b6", "sky-unkai-crest", 237.5, 74.40, { fade: 0.16, fadeFoot: [0.30, 0.56], white: 0.06 });
  playUnkai("sky-unkai-hop-b7", "sky-unkai-swirl", 247.0, 77.50, { fade: 0.16, fadeFoot: [0.30, 0.56], white: 0.06 });
  // Band C (deep lower-abyss sunlit cloud canyon & sweeping billows filling solidly past y = 900+, feathered feet via fadeFoot)
  playUnkai("sky-unkai-hop-c0", "sky-unkai-deep",  199.4, 65.25, { fade: 0.11, fadeFoot: [0.36, 0.88] });
  playUnkai("sky-unkai-hop-c1", "sky-unkai-swirl", 195.4, 64.65, { fade: 0.05, fadeFoot: [0.36, 0.88] });
  playUnkai("sky-unkai-hop-c2", "sky-unkai-swirl", 200.6, 65.50, { fade: 0.05, fadeFoot: [0.36, 0.88] });
  playUnkai("sky-unkai-hop-c3", "sky-unkai-crest", 203.2, 64.85, { fade: 0.05, fadeFoot: [0.36, 0.88] });
  playUnkai("sky-unkai-hop-c4", "sky-unkai-swirl", 210.6, 65.55, { fade: 0.06, fadeFoot: [0.36, 0.88] });
  playUnkai("sky-unkai-hop-c5", "sky-unkai-deep",  222.0, 70.60, { fade: 0.08, fadeFoot: [0.36, 0.88] });
  playUnkai("sky-unkai-hop-c6", "sky-unkai-swirl", 233.5, 74.20, { fade: 0.06, fadeFoot: [0.36, 0.88] });
  playUnkai("sky-unkai-hop-c7", "sky-unkai-crest", 244.5, 77.60, { fade: 0.06, fadeFoot: [0.36, 0.88] });

  // Layer 5e (Lower-chasm valley mist bridging Kagami's cliff chasm & Gate Road's arched valley in Widest TESU):
  // Draws strictly `after: "back"` (softly veiling `op.wall` at `y = 757..900` in Widest TESU without touching Gate Road's
  // `play` stone arches, Shiraito's `play` plank walks, Shiraito Village `115..140 H`, or Kagami jetty `62 H`).
  b.mist({ x0: 72 * H, x1: 204 * H, y: 82.5 * H, half: 10.5 * H, rate: 0.62, after: "back", density: 0.98 });

  // Layer 6 (Hoài Phố & Silk Line Shinkai sky on plane "far" anchored to HARBOUR_Y = 197.2 H):
  // `under: false` draws AFTER the two flat `far` `plain` slabs (while staying strictly BEHIND `mid` Guilin peaks,
  // `back` stilt village & Shanshui karst pillars). Continuous overlapping low rolling mist-skirt banks dissolve
  // cleanly to `fadeFoot: [0.86..0.88, 1.00]` (`uHaze`) right across `HARBOUR_Y` (zero `white` override!) so Silk Line
  // climbs (`t05`/`t14`/`t20`) have ZERO flat horizontal cutoff where the cumulus meets the chasm haze, harmonizing
  // seamlessly behind Shanshui's sweeping horizontal cloud veils while staying clean in Hoài Phố & Yuemen!
  const HARBOUR_Y = 197.2 * H;
  farPart("sky-hoaipho-ci-w", "sky-cirrus-west", 520, HARBOUR_Y, 186, { under: false, fade: 0.06, reach: 660 });
  farPart("sky-hoaipho-ci-c", "sky-cirrus-east", 1180, HARBOUR_Y, 178, { under: false, fade: 0.06, reach: 660 });
  farPart("sky-hoaipho-ci-e", "sky-cirrus-west", 1620, HARBOUR_Y, 162, { under: false, fade: 0.06, reach: 660 });
  farPart("sky-hoaipho-cu-w", "sky-hoaipho-tower", 240, HARBOUR_Y, 12, { under: false, fade: 0.03, fadeFoot: [0.62, 1.0], reach: 900 });
  farPart("sky-hoaipho-cu-c", "sky-cumulus-east", 1040, HARBOUR_Y, 18, { under: false, fade: 0.04, fadeFoot: [0.64, 1.0], reach: 900 });
  farPart("sky-hoaipho-cu-e", "sky-hoaipho-tower", 1540, HARBOUR_Y, 14, { under: false, fade: 0.03, fadeFoot: [0.64, 1.0], reach: 900 });
  farPart("sky-hoaipho-bk-w0", "sky-hoaipho-bank", -180, HARBOUR_Y, -24, { under: false, fade: 0.18, fadeFoot: [0.84, 1.0], reach: 820 });
  farPart("sky-hoaipho-bk-w1", "sky-yuemen-crest", 260, HARBOUR_Y, -26, { under: false, fade: 0.19, fadeFoot: [0.84, 1.0], reach: 780 });
  farPart("sky-hoaipho-bk-w2", "sky-hoaipho-bank", 640, HARBOUR_Y, -24, { under: false, fade: 0.19, fadeFoot: [0.84, 1.0], reach: 820 });
  farPart("sky-hoaipho-bk-m",  "sky-yuemen-crest", 1020, HARBOUR_Y, -26, { under: false, fade: 0.20, fadeFoot: [0.84, 1.0], reach: 780 });
  farPart("sky-hoaipho-bk-c",  "sky-hoaipho-bank", 1420, HARBOUR_Y, -24, { under: false, fade: 0.19, fadeFoot: [0.84, 1.0], reach: 820 });
  farPart("sky-hoaipho-bk-e0", "sky-yuemen-crest", 1820, HARBOUR_Y, -26, { under: false, fade: 0.20, fadeFoot: [0.84, 1.0], reach: 780 });
  farPart("sky-hoaipho-bk-e",  "sky-hoaipho-bank", 2220, HARBOUR_Y, -24, { under: false, fade: 0.19, fadeFoot: [0.84, 1.0], reach: 820 });
  // Mid-climb Silk Line gorge Unkai cloud swirl softly dissolving into chasm haze (`fadeFoot` reaches 1.0, zero white)
  farPart("sky-hoaipho-silk-e", "sky-unkai-swirl", 2060, HARBOUR_Y, 4, { under: false, fade: 0.34, fadeFoot: [0.88, 1.0], reach: 820 });
  // Round 38 S15 — Hoài Phố distant bay-horizon mist veil (`rate: rf = PLANES.far.rate = 0.08`, `after: "far"`,
  // strictly behind `mid` bay peaks, `back` stilt houses & `play` piers): projects dead-center onto `far plain`'s
  // flat horizontal top shelf (`y ~ 382` @ 1600x900 / `312` @ 1280x720) with `half = 14 H` (~54px) across the full
  // harbour span (`x0 = -60 H .. x1 = 380 H`), dissolving the shelf seamlessly into luminous harbour mist!
  b.mist({ x0: -60 * H, x1: 380 * H, y: 196.5 * H, half: 14 * H, rate: rf, after: "far", density: 0.96 });
  // Saddle-bridge bank sealing the `fx = 640..1020` cloud-base dip directly behind Hoài Phố's bay V-gap (0 reseed!)
  b.sprite({
    id: "sky-hoaipho-bk-s1",
    plane: "far",
    kind: "frames",
    x: 830 / rf,
    y: HARBOUR_Y - -28 / rf,
    p: { sets: [{ level: 1.0, base: "/art/parts/sky-hoaipho-bank/" }], reach: 820 },
    frames: 1,
    fps: 1,
    frame: 0,
    bob: { ax: 14, px: 34.0, ay: 2, py: 15.2, ph: 2.05 },
    reflect: false,
    under: false,
    fade: 0.19,
    fadeFoot: [0.84, 1.0],
    seed: 7919 * 9465,
  });

  // Layer 7 (Round 25 S2 — Living Animated Sky): subtle 8-frame crane echelons, soaring mountain swallows,
  // drifting cherry/gold wind petals, and ethereal sun-shaft/air-wisp shimmer across Kagami, Ink Palace,
  // Prize Court, Kumoji, Tsuji, East Pavilion, and Hoài Phố. Placed last with dedicated explicit seeds
  // (9400+) and "air-" ids so ZERO existing cloud seeds or western bleed guards shift!
  let airIdx = 0;
  const airSprite = (
    id: string,
    plane: "sky" | "far",
    kind: "sky.flock" | "sky.petals" | "sky.shimmer",
    px: number,
    baseY: number,
    up: number,
    p: Record<string, unknown>,
    opts: { fps: number; fade: number; under?: boolean; bob?: Bob; patrol?: [number, number]; speed?: number },
  ): void => {
    const r = PLANES[plane].rate;
    b.sprite({
      id,
      plane,
      kind,
      x: px / r,
      y: baseY - up / r,
      p,
      frames: 8,
      fps: opts.fps,
      ...(opts.patrol ? { path: [opts.patrol[0] / r, opts.patrol[1] / r] as [number, number], speed: opts.speed ?? 110 } : {}),
      ...(opts.bob ? { bob: opts.bob } : {}),
      reflect: false,
      under: opts.under ?? false,
      fade: opts.fade,
      seed: 7919 * (9400 + airIdx++),
    });
  };

  // Kagami & upper world high sky: diagonal morning sun-shaft shimmer & silk sunlit air wisps (100% clear of TESU title!)
  airSprite("air-shimmer-sun", "sky", "sky.shimmer", -122, LAKE_Y, 186, { w: 148, h: 66, kind: "rays" }, {
    fps: 5, fade: 0.18, under: true, bob: { ay: 2, py: 7.2, ax: 1, px: 9.8, ph: 1.1 },
  });
  airSprite("air-wisps-bell", "sky", "sky.shimmer", 445, LAKE_Y, 268, { w: 154, h: 42, kind: "wisps" }, {
    fps: 5, fade: 0.36, under: true, bob: { ay: 2, py: 8.4, ax: 3, px: 12.0, ph: 0.7 },
  });
  // Kagami far-plane crane echelon & morning blossom/gold wind petals (cleanly east of morning sun bloom, behind Walker/P2!)
  airSprite("air-cranes-kagami", "far", "sky.flock", 615, LAKE_Y, 266, { variant: "crane", n: 5, w: 146, h: 42, size: 8, dir: 1 }, {
    fps: 6, fade: 0.10, patrol: [550, 880], speed: 108, bob: { ay: 3, py: 6.4, ax: 0, px: 1, ph: 0.4 },
  });
  airSprite("air-petals-kagami", "far", "sky.petals", 640, LAKE_Y, 206, { w: 168, h: 62, n: 9, palette: "mixed", dir: 1 }, {
    fps: 7, fade: 0.06, bob: { ay: 3, py: 6.0, ax: 2, px: 8.6, ph: 0.3 },
  });

  // Gate Road, Ink Palace & Prize Court: agile mountain swallows & sunlit cherry/gold breeze petals
  airSprite("air-swallows-palace", "far", "sky.flock", 970, LAKE_Y, 286, { variant: "swallow", n: 5, w: 128, h: 40, size: 6, dir: -1 }, {
    fps: 7, fade: 0.10, patrol: [840, 1220], speed: 145, bob: { ay: 4, py: 4.8, ax: 0, px: 1, ph: 0.9 },
  });
  airSprite("air-petals-palace", "far", "sky.petals", 1070, LAKE_Y, 222, { w: 168, h: 62, n: 10, palette: "mixed", dir: 1 }, {
    fps: 7, fade: 0.04, bob: { ay: 3, py: 6.2, ax: 2, px: 8.8, ph: 1.5 },
  });
  airSprite("air-swallows-court", "far", "sky.flock", 1840, LAKE_Y, 230, { variant: "swallow", n: 4, w: 118, h: 38, size: 6, dir: 1 }, {
    fps: 7, fade: 0.12, patrol: [1640, 1980], speed: 140, bob: { ay: 4, py: 5.2, ax: 0, px: 1, ph: 1.8 },
  });
  airSprite("air-petals-court", "far", "sky.petals", 1290, LAKE_Y, 232, { w: 164, h: 60, n: 9, palette: "gold", dir: 1 }, {
    fps: 7, fade: 0.04, bob: { ay: 3, py: 5.8, ax: 2, px: 8.0, ph: 2.1 },
  });

  // Kumoji, Tsuji & East Pavilion: high-altitude crane echelons, soaring swallows, petals & drifting air wisps
  // (framed cleanly inside y=10..24% with generous top-edge & .controls-m speaker pill clearance on 1600x900 & 2560x1440!)
  airSprite("air-cranes-kumoji", "far", "sky.flock", 2140, LAKE_Y, 166, { variant: "crane", n: 5, w: 148, h: 42, size: 8, dir: 1 }, {
    fps: 6, fade: 0.12, patrol: [1960, 2440], speed: 105, bob: { ay: 3, py: 6.8, ax: 0, px: 1, ph: 0.5 },
  });
  airSprite("air-petals-kumoji", "far", "sky.petals", 2320, LAKE_Y, 158, { w: 172, h: 64, n: 10, palette: "cherry", dir: 1 }, {
    fps: 7, fade: 0.06, bob: { ay: 3, py: 6.0, ax: 2, px: 8.5, ph: 1.4 },
  });
  airSprite("air-wisps-eastern", "far", "sky.shimmer", 2620, LAKE_Y, 154, { w: 162, h: 44, kind: "wisps" }, {
    fps: 5, fade: 0.34, bob: { ay: 2, py: 7.8, ax: 3, px: 11.4, ph: 1.6 },
  });
  airSprite("air-swallows-tsuji", "far", "sky.flock", 2820, LAKE_Y, 164, { variant: "swallow", n: 5, w: 130, h: 42, size: 6, dir: -1 }, {
    fps: 7, fade: 0.12, patrol: [2620, 3040], speed: 148, bob: { ay: 4, py: 5.0, ax: 0, px: 1, ph: 2.4 },
  });
  airSprite("air-petals-tsuji", "far", "sky.petals", 3210, LAKE_Y, 158, { w: 172, h: 64, n: 10, palette: "mixed", dir: 1 }, {
    fps: 7, fade: 0.06, bob: { ay: 3, py: 6.4, ax: 2, px: 9.0, ph: 0.8 },
  });
  airSprite("air-cranes-east", "far", "sky.flock", 3660, LAKE_Y, 162, { variant: "crane", n: 4, w: 142, h: 40, size: 8, dir: 1 }, {
    fps: 6, fade: 0.14, patrol: [3480, 3860], speed: 110, bob: { ay: 3, py: 6.6, ax: 0, px: 1, ph: 2.9 },
  });

  // Hoài Phố sunny harbour sky (anchored to HARBOUR_Y = 197.2 H, strictly off-screen below upper-world realms)
  airSprite("air-cranes-hoaipho", "far", "sky.flock", 810, HARBOUR_Y, 232, { variant: "crane", n: 4, w: 140, h: 40, size: 8, dir: 1 }, {
    fps: 6, fade: 0.10, patrol: [630, 1080], speed: 112, bob: { ay: 3, py: 6.6, ax: 0, px: 1, ph: 1.2 },
  });
  airSprite("air-swallows-hoaipho", "far", "sky.flock", 1480, HARBOUR_Y, 238, { variant: "swallow", n: 5, w: 126, h: 38, size: 6, dir: -1 }, {
    fps: 7, fade: 0.10, patrol: [1260, 1740], speed: 146, bob: { ay: 4, py: 4.9, ax: 0, px: 1, ph: 2.7 },
  });
  airSprite("air-petals-hoaipho", "far", "sky.petals", 1180, HARBOUR_Y, 224, { w: 172, h: 62, n: 10, palette: "mixed", dir: 1 }, {
    fps: 7, fade: 0.05, bob: { ay: 3, py: 6.0, ax: 2, px: 8.8, ph: 0.6 },
  });

  // Round 27 S4 — Quiet-zone animated sky life (Gate Road, Pillar Hop, Yuemen & The Peak):
  // Delicate far gliding crane pairs & slow sunlit mist wisps placed at the end of Layer 7 (zero reseed!),
  // strictly clear of biome titles (YUEMEN / GATE ROAD / THE PEAK), Sky Palaces, morning sun bloom & .controls-m!
  airSprite("air-cranes-gateroad", "far", "sky.flock", 1090, LAKE_Y, 240, { variant: "crane", n: 2, w: 86, h: 28, size: 7, dir: 1 }, {
    fps: 6, fade: 0.14, patrol: [940, 1260], speed: 96, bob: { ay: 3, py: 6.8, ax: 0, px: 1, ph: 0.7 },
  });
  airSprite("air-wisps-gateroad", "far", "sky.shimmer", 885, LAKE_Y, 228, { w: 150, h: 40, kind: "wisps" }, {
    fps: 5, fade: 0.40, bob: { ay: 2, py: 8.2, ax: 3, px: 11.6, ph: 1.9 },
  });
  airSprite("air-cranes-pillarhop", "far", "sky.flock", 1540, LAKE_Y, 216, { variant: "crane", n: 2, w: 86, h: 28, size: 7, dir: -1 }, {
    fps: 6, fade: 0.14, patrol: [1380, 1720], speed: 98, bob: { ay: 3, py: 7.0, ax: 0, px: 1, ph: 2.3 },
  });
  // Yuemen misty karst corridor: strictly BELOW the crimson YUEMEN title (y=10..27%) & ABOVE lower flume (y=40%)
  airSprite("air-cranes-yuemen", "far", "sky.flock", 2380, LAKE_Y, -202, { variant: "crane", n: 2, w: 88, h: 28, size: 7, dir: 1 }, {
    fps: 6, fade: 0.16, patrol: [2240, 2600], speed: 94, bob: { ay: 3, py: 7.2, ax: 0, px: 1, ph: 1.1 },
  });
  airSprite("air-wisps-yuemen", "far", "sky.shimmer", 3100, LAKE_Y, -206, { w: 156, h: 40, kind: "wisps" }, {
    fps: 5, fade: 0.36, bob: { ay: 2, py: 8.6, ax: 3, px: 12.2, ph: 0.4 },
  });
  // The Peak high-altitude alpine sky: strictly isolated above Kumoji/Tsuji/Yuemen/Pillar Hop AND west of East Pavilion 1F..Summit
  airSprite("air-cranes-peak", "far", "sky.flock", 2490, LAKE_Y, 448, { variant: "crane", n: 2, w: 92, h: 30, size: 7, dir: 1 }, {
    fps: 6, fade: 0.14, patrol: [2360, 2600], speed: 96, bob: { ay: 3, py: 6.9, ax: 0, px: 1, ph: 1.7 },
  });
  airSprite("air-wisps-peak", "far", "sky.shimmer", 2575, LAKE_Y, 448, { w: 156, h: 42, kind: "wisps" }, {
    fps: 5, fade: 0.34, bob: { ay: 2, py: 8.0, ax: 3, px: 11.8, ph: 2.6 },
  });
  // Round 28 S5 — Gate Road -> Kagami Lake distant horizon mist handoff: delicate slow drifting mist veil
  // softly feathering the far lake-to-valley transition seen past Gate Road's left cliff pine (synced w/ @water)
  airSprite("air-mist-gateroad-horizon", "far", "sky.shimmer", 575, LAKE_Y, 10, { w: 220, h: 44, kind: "wisps" }, {
    fps: 4, fade: 0.38, bob: { ay: 1, py: 9.2, ax: 4, px: 14.0, ph: 0.9 },
  });
  // Round 29 S6 — Multi-mile realm-to-realm continuity:
  // 1. Seal Pillar Hop -> Kumoji Upper Station (`254..262 H`) `farPlainY` cloud-sea saddle seamlessly into `sky-yuemen-crest-w0`
  //    (explicit dedicated seed 7919 * 9450 -> zero downstream reseed; strictly behind Kagami's solid P2 massif & above Hoài Phố!)
  b.sprite({
    id: "sky-yuemen-crest-w00",
    plane: "far",
    kind: "frames",
    x: 1530 / rf,
    y: LAKE_Y - -42 / rf,
    p: { sets: [{ level: 1.0, base: "/art/parts/sky-hoaipho-bank/" }], reach: 820 },
    frames: 1,
    fps: 1,
    frame: 0,
    bob: { ax: 14, px: 35.0, ay: 2, py: 15.6, ph: 1.4 },
    reflect: false,
    under: false,
    fade: 0.30,
    fadeFoot: [0.48, 0.96],
    seed: 7919 * 9450,
  });
  // 2. Delicate slow drifting mist wisps along the Silk Line vertical ascent gorge (strictly above Hoài Phố!)
  airSprite("air-wisps-silkline", "far", "sky.shimmer", 1620, LAKE_Y, -380, { w: 170, h: 44, kind: "wisps" }, {
    fps: 4, fade: 0.36, bob: { ay: 2, py: 8.8, ax: 3, px: 12.6, ph: 1.3 },
  });
  // Round 32 S9 — 2K (2560x1440) & desktop warm sunlit horizon scatter across Ink Palace/Prize Court,
  // Kumoji/Tsuji, The Peak, and Hoài Phố (appended last -> zero existing seed shifts; strictly clear
  // of top border, biome titles, Sky Palaces, .controls-m & Hoài Phố/upper-world vertical isolation!)
  airSprite("air-glow-palace", "far", "sky.shimmer", 1210, LAKE_Y, 185, { w: 164, h: 58, kind: "rays" }, {
    fps: 5, fade: 0.24, bob: { ay: 2, py: 7.4, ax: 1, px: 10.2, ph: 0.5 },
  });
  airSprite("air-glow-kumoji", "far", "sky.shimmer", 2560, LAKE_Y, 165, { w: 170, h: 56, kind: "rays" }, {
    fps: 5, fade: 0.26, bob: { ay: 2, py: 7.8, ax: 1, px: 10.6, ph: 1.4 },
  });
  airSprite("air-glow-peak", "far", "sky.shimmer", 2565, LAKE_Y, 454, { w: 168, h: 56, kind: "rays" }, {
    fps: 5, fade: 0.24, bob: { ay: 2, py: 7.6, ax: 1, px: 10.4, ph: 2.2 },
  });
  airSprite("air-glow-hoaipho", "far", "sky.shimmer", 1060, HARBOUR_Y, 182, { w: 176, h: 58, kind: "rays" }, {
    fps: 5, fade: 0.24, bob: { ay: 2, py: 7.5, ax: 1, px: 10.0, ph: 0.9 },
  });
  // Round 33 S10 — Morning Sun-Halo Radiance & 2K Horizon Glow (appended last -> zero existing seed shifts):
  // 1. Warm golden-hour sunlit radiance veil kissing the upper-left cumulus shoulder right beside Kagami &
  //    Gate Road's morning sun (under: true, strictly clear of top border, lifted TESU title, and eastern realms).
  airSprite("air-sun-radiance", "sky", "sky.shimmer", -210, LAKE_Y, 214, { w: 176, h: 74, kind: "halo" }, {
    fps: 4, fade: 0.30, under: true, bob: { ay: 2, py: 8.6, ax: 2, px: 11.8, ph: 0.4 },
  });
  // 2. Subtle warm golden-hour horizon scatter softly warming Kagami & Gate Road's distant cumulus saddle
  //    (plane "far" -> strictly off-screen above Hoài Phố with 0px top-edge bleed at 1600x900 & 2560x1440!).
  airSprite("air-horizon-glow-kagami", "far", "sky.shimmer", 340, LAKE_Y, 62, { w: 184, h: 48, kind: "halo" }, {
    fps: 4, fade: 0.36, under: true, bob: { ay: 1, py: 9.0, ax: 2, px: 12.4, ph: 1.8 },
  });
  // Round 34 S11 — Ink Palace Panorama Horizon Depth & 2K Cloud Warmth (explicit dedicated seeds 9460+ -> 0 reseed!):
  // 1. High sunlit cirrus crowning the open azure sky behind Foxiang Ge Imperial Keep's 3F roof & East Gallery
  //    in zoomed-out Ink Palace panorama & 2560x1440 Prize Court / Kumoji (100% clear of lifted TESU title!).
  b.sprite({
    id: "sky-cirrus-keep-e",
    plane: "sky",
    kind: "frames",
    x: 1090 / rs,
    y: LAKE_Y - 348 / rs,
    p: { sets: [{ level: 1.0, base: "/art/parts/sky-cirrus-east/" }], reach: 700 },
    frames: 1,
    fps: 1,
    path: wrap,
    drift: 1.64,
    bob: { ay: 1, py: 21.0, ph: 1.2 },
    reflect: false,
    under: true,
    fade: 0.05,
    seed: 7919 * 9460,
  });
  // Round 35 S12 — Western panoramic cerulean-zenith cirrus balance (cleanly west of morning sun core, 0 reseed!)
  b.sprite({
    id: "sky-cirrus-west-pan",
    plane: "sky",
    kind: "frames",
    x: -640 / rs,
    y: LAKE_Y - 332 / rs,
    p: { sets: [{ level: 1.0, base: "/art/parts/sky-cirrus-west/" }], reach: 700 },
    frames: 1,
    fps: 1,
    path: wrap,
    drift: 1.58,
    bob: { ay: 1, py: 23.5, ph: 2.8 },
    reflect: false,
    under: true,
    fade: 0.08,
    seed: 7919 * 9462,
  });
  // 2. Distant warm sunlit cumulus bank visible right through Ink Palace's open red-lacquer East Gallery corridor
  //    behind its misty Shanshui karst spires, smoothly bridging into sky-yuemen-crest-w00 (fade 0.28 -> 0.30).
  b.sprite({
    id: "sky-palace-gallery-bk",
    plane: "far",
    kind: "frames",
    x: 1180 / rf,
    y: LAKE_Y - -24 / rf,
    p: { sets: [{ level: 1.0, base: "/art/parts/sky-hoaipho-bank/" }], reach: 820 },
    frames: 1,
    fps: 1,
    frame: 0,
    bob: { ax: 15, px: 36.0, ay: 2, py: 16.2, ph: 2.7 },
    reflect: false,
    under: false,
    fade: 0.28,
    fadeFoot: [0.48, 0.96],
    seed: 7919 * 9461,
  });
  // 3. Subtle warm golden-hour halo shimmer floating through Ink Palace's East Gallery & Foxiang Ge right sky.
  airSprite("air-glow-gallery", "far", "sky.shimmer", 1380, LAKE_Y, 120, { w: 184, h: 52, kind: "halo" }, {
    fps: 4, fade: 0.34, under: true, bob: { ay: 2, py: 8.8, ax: 2, px: 12.2, ph: 1.1 },
  });
  // Round 36 S13 — Floating Sky-Island Cloud-Belt Integration & Pillar Hop Deep-Chasm Billow (appended last -> 0 reseed!):
  // 1. Live 8-frame drifting sunlit cloud-collar mist wraps bobbing in 100% lockstep with Bell & Drum Sky Palaces,
  //    cradling their lower trailing karst fangs cleanly inside luminous Shinkai mist (0 top-edge clips at 1600 & 2560!).
  airSprite("air-collar-bell", "sky", "sky.shimmer", 560, LAKE_Y, 205, { w: 124, h: 26, kind: "collar" }, {
    fps: 4, fade: 0.14, under: false, bob: BELL,
  });
  airSprite("air-collar-drum", "sky", "sky.shimmer", 740, LAKE_Y, 211, { w: 136, h: 18, kind: "collar" }, {
    fps: 4, fade: 0.12, under: false, bob: DRUM,
  });
  // 2. Deep lower-left Pillar Hop chasm Unkai billow enriching the pale abyss beneath spires 1..2 (strictly 222 H,
  //    east of Prize Court prow & west of Kumoji Station -> 0px western/eastern bleed!).
  b.sprite({
    id: "sky-unkai-hop-d1",
    plane: "play",
    kind: "frames",
    x: 222.0 * H,
    y: 83.2 * H,
    p: { sets: [{ level: 1.0, base: "/art/parts/sky-unkai-crest/" }], reach: 520 },
    frames: 1,
    fps: 1,
    frame: 0,
    bob: { ax: 16, px: 16.8, ay: 3, py: 9.6, ph: 1.9 },
    reflect: false,
    under: true,
    fade: 0.24,
    fadeFoot: [0.46, 0.96],
    seed: 7919 * 9464,
  });
  // Round 37 S14 — The Peak Summit Sanctuary & Hoài Phố Harbour Horizon Atmospheric Craft (appended last -> 0 reseed!):
  // 1. The Peak high-altitude alpine cirrus-silk wisp (west flank) & golden-hour summit horizon halo (strictly above
  //    Kumoji/Tsuji/Yuemen/East Pavilion -> 0px bleed into lower realms at 1600x900 & 2560x1440!).
  airSprite("air-wisps-peak-w", "far", "sky.shimmer", 2450, LAKE_Y, 472, { w: 162, h: 40, kind: "wisps" }, {
    fps: 4, fade: 0.34, bob: { ay: 2, py: 8.4, ax: 3, px: 12.2, ph: 0.8 },
  });
  airSprite("air-halo-peak-summit", "far", "sky.shimmer", 2470, LAKE_Y, 454, { w: 186, h: 46, kind: "halo" }, {
    fps: 4, fade: 0.32, under: true, bob: { ay: 2, py: 8.8, ax: 2, px: 12.6, ph: 1.9 },
  });
  // 2. Hoài Phố harbour swept Shinkai cirrus-silk wisp (west bay) & warm sunlit harbour horizon radiance halo
  //    (anchored to HARBOUR_Y = 197.2 H -> strictly off-screen below all upper-world realms!).
  airSprite("air-wisps-w-hoaipho", "far", "sky.shimmer", 640, HARBOUR_Y, 196, { w: 168, h: 42, kind: "wisps" }, {
    fps: 4, fade: 0.34, bob: { ay: 2, py: 8.6, ax: 3, px: 12.0, ph: 1.2 },
  });
  airSprite("air-halo-hoaipho", "far", "sky.shimmer", 1260, HARBOUR_Y, 158, { w: 184, h: 42, kind: "halo" }, {
    fps: 4, fade: 0.44, under: true, bob: { ay: 1, py: 9.0, ax: 2, px: 12.4, ph: 2.3 },
  });
  // Round 39 S16 — Kagami western far-horizon silk mist feathering (strictly above Hoài Phố, 0 reseed!)
  airSprite("air-mist-kagami-west", "far", "sky.shimmer", 210, LAKE_Y, 18, { w: 210, h: 42, kind: "wisps" }, {
    fps: 4, fade: 0.42, under: true, bob: { ay: 1, py: 9.4, ax: 3, px: 13.8, ph: 0.6 },
  });
  // Round 40 S17 — Yuemen luminous distant cumulus/mist stratification behind the tall mid:pillar karst monoliths
  // (plane "mid", under: true -> draws BEHIND all 9 karst pillars & inherits Yuemen's authentic after:"mid" valley mist!
  // Mathematically isolated to Yuemen: top edges strictly below Kumoji 265..362H & Tsuji 364..415H yBot -> 0.0px bleed
  // into Kumoji, Tsuji, East Pavilion, The Peak, or any western realm at 1600x900 & 2560x1440@2x; explicit seeds 9466+!)
  const yuemenMid = (id: string, part: string, xH: number, yH: number, fade: number, reach: number, seedN: number): void => {
    b.sprite({
      id,
      plane: "mid",
      kind: "frames",
      x: xH * H,
      y: yH * H,
      p: { sets: [{ level: 1.0, base: `/art/parts/${part}/` }], reach },
      frames: 1,
      fps: 1,
      frame: 0,
      bob: {
        ax: 10 + (seedN % 4) * 2,
        px: 24 + (seedN % 5) * 3.2,
        ay: 2,
        py: 11.4 + (seedN % 4) * 1.9,
        ph: ((seedN - 9460) * 1.23) % (Math.PI * 2),
      },
      reflect: false,
      under: true,
      fade,
      fadeFoot: [0.46, 0.96],
      seed: 7919 * seedN,
    });
  };
  // Upper-mid sunlit cumulus ridge across Yuemen's pale karst corridor (y ~ 275..525px @ 1600x900 / 213..462px @ 1280x720)
  yuemenMid("sky-yuemen-mid-w", "sky-yuemen-crest", 335.5, 102.3, 0.03, 780, 9466);
  yuemenMid("sky-yuemen-mid-c", "sky-hoaipho-bank", 356.0, 102.2, 0.03, 820, 9467);
  yuemenMid("sky-yuemen-mid-e", "sky-yuemen-crest", 378.5, 100.8, 0.03, 780, 9468);
  // Lower-horizon sunlit Unkai billows tucked smoothly behind lower aqueduct, market roofs & Moon Bridge crest
  yuemenMid("sky-yuemen-low-w", "sky-unkai-crest",  342.0, 107.6, 0.04, 820, 9469);
  yuemenMid("sky-yuemen-low-e", "sky-unkai-swirl",  370.0, 107.8, 0.04, 820, 9470);
  // Subtle living silk mist wisp & distant golden-hour horizon scatter behind Yuemen's karst pillars (strictly isolated!)
  b.sprite({
    id: "air-wisps-yuemen-w",
    plane: "mid",
    kind: "sky.shimmer",
    x: 339 * H,
    y: 97.0 * H,
    p: { w: 192, h: 42, kind: "wisps" },
    frames: 8,
    fps: 4,
    bob: { ay: 2, py: 8.8, ax: 3, px: 12.6, ph: 0.9 },
    reflect: false,
    under: true,
    fade: 0.34,
    seed: 7919 * 9471,
  });
  b.sprite({
    id: "air-halo-yuemen",
    plane: "mid",
    kind: "sky.shimmer",
    x: 364 * H,
    y: 97.8 * H,
    p: { w: 204, h: 46, kind: "halo" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.0, ax: 2, px: 12.8, ph: 1.7 },
    reflect: false,
    under: true,
    fade: 0.34,
    seed: 7919 * 9472,
  });
  // Round 41 S18 — East Pavilion eastern-flank cloud-crest warmth, suspension-bridge lower-chasm Unkai billows,
  // and high-altitude 1F..Summit kite-launch sky craft (strictly 0px Kumoji/Tsuji/Yuemen bleed, explicit seeds 9473+!)
  yuemenMid("sky-east-pav-mid-e2",  "sky-hoaipho-bank", 478.0, 73.8, 0.06, 820, 9473);
  yuemenMid("sky-east-pav-chasm-w", "sky-unkai-crest",  446.0, 86.2, 0.14, 820, 9474);
  yuemenMid("sky-east-pav-chasm-e", "sky-unkai-swirl",  474.0, 86.4, 0.15, 820, 9475);
  b.sprite({
    id: "sky-cirrus-east-pav",
    plane: "sky",
    kind: "frames",
    x: 1740 / rs,
    y: LAKE_Y - 318 / rs,
    p: { sets: [{ level: 1.0, base: "/art/parts/sky-cirrus-east/" }], reach: 700 },
    frames: 1,
    fps: 1,
    path: wrap,
    drift: 1.70,
    bob: { ay: 1, py: 22.4, ph: 3.9 },
    reflect: false,
    under: true,
    fade: 0.06,
    seed: 7919 * 9478,
  });
  b.sprite({
    id: "air-wisps-eastpav",
    plane: "far",
    kind: "sky.shimmer",
    x: 3260 / rf,
    y: LAKE_Y - 266 / rf,
    p: { w: 164, h: 40, kind: "wisps" },
    frames: 8,
    fps: 4,
    bob: { ay: 2, py: 8.6, ax: 3, px: 12.2, ph: 1.5 },
    reflect: false,
    under: true,
    fade: 0.34,
    seed: 7919 * 9476,
  });
  b.sprite({
    id: "air-halo-eastpav",
    plane: "far",
    kind: "sky.shimmer",
    x: 3240 / rf,
    y: LAKE_Y - 216 / rf,
    p: { w: 186, h: 46, kind: "halo" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.0, ax: 2, px: 12.6, ph: 2.1 },
    reflect: false,
    under: true,
    fade: 0.34,
    seed: 7919 * 9477,
  });
  // Round 42 S19 — Ink Palace East & Prize Court Prow drifting distant silk wisp (strictly east of Kagami, 0 reseed!)
  b.sprite({
    id: "air-wisps-court-e",
    plane: "far",
    kind: "sky.shimmer",
    x: 1760 / rf,
    y: LAKE_Y - 176 / rf,
    p: { w: 162, h: 40, kind: "wisps" },
    frames: 8,
    fps: 4,
    bob: { ay: 2, py: 8.6, ax: 3, px: 12.0, ph: 1.4 },
    reflect: false,
    under: true,
    fade: 0.36,
    seed: 7919 * 9479,
  });
  // Round 43 S20 — Hoài Phố West Shore & Chùa Cầu harbour sky completion (72..112 H) + Prize Court Arena horizon saddle
  // (all explicit seeds 9480+ -> 0 existing seed shifts; Hoài Phố air-* ids end with "-hoaipho" for strict vertical isolation!)
  b.sprite({
    id: "sky-hoaipho-ci-w0",
    plane: "far",
    kind: "frames",
    x: -40 / rf,
    y: HARBOUR_Y - 184 / rf,
    p: { sets: [{ level: 1.0, base: "/art/parts/sky-cirrus-east/" }], reach: 660 },
    frames: 1,
    fps: 1,
    frame: 0,
    bob: { ax: 20, px: 42.0, ay: 1, py: 20.5, ph: 0.8 },
    reflect: false,
    under: false,
    fade: 0.06,
    seed: 7919 * 9480,
  });
  b.sprite({
    id: "sky-hoaipho-cu-w0",
    plane: "far",
    kind: "frames",
    x: -260 / rf,
    y: HARBOUR_Y - 14 / rf,
    p: { sets: [{ level: 1.0, base: "/art/parts/sky-cumulus-west/" }], reach: 900 },
    frames: 1,
    fps: 1,
    frame: 0,
    bob: { ax: 16, px: 33.0, ay: 2, py: 14.8, ph: 2.3 },
    reflect: false,
    under: false,
    fade: 0.03,
    fadeFoot: [0.62, 1.0],
    seed: 7919 * 9481,
  });
  b.sprite({
    id: "air-swallows-w-hoaipho",
    plane: "far",
    kind: "sky.flock",
    x: 260 / rf,
    y: HARBOUR_Y - 224 / rf,
    p: { variant: "swallow", n: 4, w: 122, h: 36, size: 6, dir: 1 },
    frames: 8,
    fps: 7,
    path: [80 / rf, 460 / rf],
    speed: 142,
    bob: { ay: 4, py: 5.1, ax: 0, px: 1, ph: 1.6 },
    reflect: false,
    under: false,
    fade: 0.10,
    seed: 7919 * 9482,
  });
  b.sprite({
    id: "air-halo-w-hoaipho",
    plane: "far",
    kind: "sky.shimmer",
    x: 280 / rf,
    y: HARBOUR_Y - 166 / rf,
    p: { w: 180, h: 42, kind: "halo" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.2, ax: 2, px: 12.6, ph: 0.8 },
    reflect: false,
    under: true,
    fade: 0.42,
    seed: 7919 * 9483,
  });
  // Prize Court Arena & Prow sunlit cumulus saddle bridging sky-yuemen-crest-w00 (1530) <-> w0 (2080), strictly east of Kagami!
  b.sprite({
    id: "sky-court-arena-bk",
    plane: "far",
    kind: "frames",
    x: 1930 / rf,
    y: LAKE_Y - -30 / rf,
    p: { sets: [{ level: 1.0, base: "/art/parts/sky-hoaipho-bank/" }], reach: 820 },
    frames: 1,
    fps: 1,
    frame: 0,
    bob: { ax: 14, px: 34.5, ay: 2, py: 15.8, ph: 3.1 },
    reflect: false,
    under: false,
    fade: 0.28,
    fadeFoot: [0.48, 0.96],
    seed: 7919 * 9484,
  });
  // Round 44 S21 — Pillar Hop mid-to-east lower-abyss Unkai cloud-sea continuity (226..251 H, strictly west of
  // Kumoji Station 256.3 H -> 0.0px bleed!) + Prize Court East Launch / Pillar Hop distant golden-hour radiance
  const hopDeep = (id: string, part: string, xH: number, yH: number, fade: number, seedN: number): void => {
    b.sprite({
      id,
      plane: "play",
      kind: "frames",
      x: xH * H,
      y: yH * H,
      p: { sets: [{ level: 1.0, base: `/art/parts/${part}/` }], reach: 520 },
      frames: 1,
      fps: 1,
      frame: 0,
      bob: {
        ax: 16,
        px: 16.0 + (seedN % 4) * 2.0,
        ay: 3,
        py: 9.2 + (seedN % 3) * 1.4,
        ph: ((seedN - 9480) * 1.37) % (Math.PI * 2),
      },
      reflect: false,
      under: true,
      fade,
      fadeFoot: [0.46, 0.96],
      seed: 7919 * seedN,
    });
  };
  hopDeep("sky-unkai-hop-d2", "sky-unkai-swirl", 228.5, 70.1, 0.08, 9485);
  hopDeep("sky-unkai-hop-d3", "sky-unkai-crest", 239.5, 74.2, 0.09, 9486);
  hopDeep("sky-unkai-hop-d4", "sky-unkai-swirl", 251.0, 78.4, 0.10, 9487);
  b.sprite({
    id: "air-halo-pillarhop",
    plane: "far",
    kind: "sky.shimmer",
    x: 1790 / rf,
    y: LAKE_Y - 152 / rf,
    p: { w: 184, h: 46, kind: "halo" },
    frames: 8,
    fps: 4,
    bob: { ay: 2, py: 8.8, ax: 2, px: 12.4, ph: 1.3 },
    reflect: false,
    under: true,
    fade: 0.36,
    seed: 7919 * 9488,
  });
  // Round 45 S22 — Western Pass / Kagami West living sky (cleanly west of Kagami's 20% morning sun core!)
  // & Gate Road western climb atmospheric silk wisp (explicit seeds 9489..9491 -> 0 existing seed shifts!)
  b.sprite({
    id: "air-swallows-westpass",
    plane: "far",
    kind: "sky.flock",
    x: -120 / rf,
    y: LAKE_Y - 228 / rf,
    p: { variant: "swallow", n: 4, w: 120, h: 36, size: 6, dir: 1 },
    frames: 8,
    fps: 7,
    path: [-260 / rf, 20 / rf],
    speed: 138,
    bob: { ay: 4, py: 5.2, ax: 0, px: 1, ph: 0.9 },
    reflect: false,
    under: false,
    fade: 0.12,
    seed: 7919 * 9489,
  });
  b.sprite({
    id: "air-wisps-westpass",
    plane: "far",
    kind: "sky.shimmer",
    x: -240 / rf,
    y: LAKE_Y - 186 / rf,
    p: { w: 164, h: 40, kind: "wisps" },
    frames: 8,
    fps: 4,
    bob: { ay: 2, py: 8.8, ax: 3, px: 12.6, ph: 1.5 },
    reflect: false,
    under: true,
    fade: 0.36,
    seed: 7919 * 9490,
  });
  b.sprite({
    id: "air-wisps-gate-w",
    plane: "far",
    kind: "sky.shimmer",
    x: 340 / rf,
    y: LAKE_Y - 136 / rf,
    p: { w: 146, h: 40, kind: "wisps" },
    frames: 8,
    fps: 4,
    bob: { ay: 2, py: 8.6, ax: 3, px: 12.4, ph: 2.0 },
    reflect: false,
    under: true,
    fade: 0.38,
    seed: 7919 * 9491,
  });
  // Round 46 S23 — Western Pass infinite far-west horizon & zenith cirrus balance (12..58 H & Widest TESU,
  // cleanly west of Kagami's 20% morning sun core & lifted TESU title; explicit seeds 9492..9494 -> 0 reseed!)
  b.sprite({
    id: "sky-mid-far-west",
    plane: "sky",
    kind: "frames",
    x: -1180 / rs,
    y: LAKE_Y - 54 / rs,
    p: { sets: [{ level: 1.0, base: "/art/parts/sky-cumulus-east/" }], reach: 950 },
    frames: 1,
    fps: 1,
    path: wrap,
    drift: 4.18,
    bob: { ay: 3, py: 13.0, ph: 1.4 },
    reflect: false,
    under: true,
    fade: 0.05,
    fadeFoot: [0.30, 0.72],
    seed: 7919 * 9492,
  });
  b.sprite({
    id: "sky-cirrus-west-hi",
    plane: "sky",
    kind: "frames",
    x: -1020 / rs,
    y: LAKE_Y - 296 / rs,
    p: { sets: [{ level: 1.0, base: "/art/parts/sky-cirrus-east/" }], reach: 700 },
    frames: 1,
    fps: 1,
    path: wrap,
    drift: 1.60,
    bob: { ay: 1, py: 21.8, ph: 4.2 },
    reflect: false,
    under: true,
    fade: 0.08,
    seed: 7919 * 9493,
  });
  b.sprite({
    id: "air-cranes-westpass",
    plane: "far",
    kind: "sky.flock",
    x: -410 / rf,
    y: LAKE_Y - 254 / rf,
    p: { variant: "crane", n: 3, w: 112, h: 34, size: 7, dir: 1 },
    frames: 8,
    fps: 6,
    path: [-560 / rf, -220 / rf],
    speed: 102,
    bob: { ay: 3, py: 6.8, ax: 0, px: 1, ph: 1.4 },
    reflect: false,
    under: false,
    fade: 0.14,
    seed: 7919 * 9494,
  });
  // Round 47 S24 — Western Pass distant sea-stack water-horizon mist integration (24..72 H, complements @water's
  // sea-stack wet tide rims & mist skirts without touching Kagami's glassy foreground lake or Hoài Phố; explicit seeds 9495+!)
  b.mist({ x0: 18 * H, x1: 72 * H, y: LAKE_Y, half: 1.5 * H, rate: PLANES.mid.rate, after: "mid", density: 0.46 });
  b.sprite({
    id: "air-mist-westpass-horizon",
    plane: "far",
    kind: "sky.shimmer",
    x: -220 / rf,
    y: LAKE_Y - 14 / rf,
    p: { w: 220, h: 42, kind: "wisps" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.4, ax: 3, px: 13.8, ph: 1.1 },
    reflect: false,
    under: true,
    fade: 0.44,
    seed: 7919 * 9495,
  });
  b.sprite({
    id: "air-mist-seastack-horizon",
    plane: "far",
    kind: "sky.shimmer",
    x: 48 / rf,
    y: LAKE_Y - 12 / rf,
    p: { w: 210, h: 42, kind: "wisps" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.2, ax: 3, px: 13.6, ph: 2.2 },
    reflect: false,
    under: true,
    fade: 0.44,
    seed: 7919 * 9496,
  });
  // Round 48 S25 — Floating Sky-Islands (Bell & Drum) living warm sanctuary hearthlight & swaying eave-lantern glints
  // Locked 1:1 to isle-bell (560, 296, BELL) & isle-drum (740, 282, DRUM) coordinates and bob (explicit seeds 9497..9498!)
  b.sprite({
    id: "isle-bell-glow",
    plane: "sky",
    kind: "sky.isleglow",
    x: 560 / rs,
    y: LAKE_Y - 296 / rs,
    p: { variant: "bell" },
    frames: 8,
    fps: 4,
    bob: BELL,
    reflect: false,
    under: false,
    fade: 0,
    seed: 7919 * 9497,
  });
  b.sprite({
    id: "isle-drum-glow",
    plane: "sky",
    kind: "sky.isleglow",
    x: 740 / rs,
    y: LAKE_Y - 282 / rs,
    p: { variant: "drum" },
    frames: 8,
    fps: 4,
    bob: DRUM,
    reflect: false,
    under: false,
    fade: 0,
    seed: 7919 * 9498,
  });
  // Round 49 S26 + Milestone Round 50 S27 — Giant Walker / Kagami-Gate Road-Ink Palace alpine valley mist-sea & layered back-sky depth
  // 1. Sculpted billowing "seaveil" valley mist-sea banks on plane "far" (`under: false`, strictly <= up 36 < knee 74)
  //    centered dead-on the Giant Walker's hind hooves (far x = 394..490, ax=146) & forward stride (540..665) behind
  //    mid-plane karst massifs (zero body overlap D05, zero flat horizontal cutoff, explicit seeds 9499..9503 -> 0 reseed!)
  b.sprite({
    id: "air-mist-walker-w",
    plane: "far",
    kind: "sky.shimmer",
    x: 452 / rf,
    y: LAKE_Y - 13 / rf,
    p: { w: 236, h: 42, kind: "seaveil" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.6, ax: 3, px: 14.2, ph: 0.5 },
    reflect: false,
    under: false,
    fade: 0.32,
    seed: 7919 * 9499,
  });
  b.sprite({
    id: "air-mist-walker-e",
    plane: "far",
    kind: "sky.shimmer",
    x: 648 / rf,
    y: LAKE_Y - 14 / rf,
    p: { w: 236, h: 42, kind: "seaveil" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 10.2, ax: 3, px: 14.8, ph: 2.1 },
    reflect: false,
    under: false,
    fade: 0.34,
    seed: 7919 * 9500,
  });
  // 2. High-altitude alpine cirrus-silk & warm cloud-shoulder radiance on plane "sky" (`under: true`, strictly BEHIND
  //    the Giant Walker & far karst across Kagami, Gate Road & Ink Palace; 0px TESU title overlap, 0 top-edge clips!)
  b.sprite({
    id: "air-wisps-walker-back",
    plane: "sky",
    kind: "sky.shimmer",
    x: -30 / rs,
    y: LAKE_Y - 152 / rs,
    p: { w: 174, h: 42, kind: "wisps" },
    frames: 8,
    fps: 4,
    bob: { ay: 2, py: 8.8, ax: 3, px: 12.6, ph: 1.2 },
    reflect: false,
    under: true,
    fade: 0.34,
    seed: 7919 * 9501,
  });
  b.sprite({
    id: "air-halo-walker-back",
    plane: "sky",
    kind: "sky.shimmer",
    x: 230 / rs,
    y: LAKE_Y - 148 / rs,
    p: { w: 196, h: 52, kind: "halo" },
    frames: 8,
    fps: 4,
    bob: { ay: 2, py: 9.0, ax: 2, px: 13.0, ph: 2.4 },
    reflect: false,
    under: true,
    fade: 0.34,
    seed: 7919 * 9502,
  });
  // 3. Milestone Round 50 S27: Delicate morning sun-corona air-glint shimmer kissing the sunlit upper-left cloud shoulder
  //    across Western Pass, Kagami, Gate Road, Ink Palace & Prize Court (strictly west of lifted TESU title, 0px bleed!)
  b.sprite({
    id: "air-sun-corona",
    plane: "sky",
    kind: "sky.shimmer",
    x: -290 / rs,
    y: LAKE_Y - 174 / rs,
    p: { w: 152, h: 58, kind: "rays" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 7.8, ax: 1, px: 10.4, ph: 1.7 },
    reflect: false,
    under: true,
    fade: 0.20,
    seed: 7919 * 9503,
  });
  // Round 51 S28 — Pillar Hop, Tsuji Crossroads & East Pavilion High-Altitude Sunlit Depth Polish
  // All 5 sprites sit on plane "far" (`under: true`, explicit seeds 9504..9508 -> 0 reseed, 0px Yuemen/Kagami/Hoài Phố
  // bleed, 0 top-edge clips across all 18 vistas incl. all 5 East Pavilion tower elevations at 1600x900 & 2560x1440@2x!)
  b.sprite({
    id: "air-updraft-pillarhop",
    plane: "far",
    kind: "sky.shimmer",
    x: 1805 / rf,
    y: LAKE_Y - 58 / rf,
    p: { w: 164, h: 62, kind: "rays" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 7.6, ax: 1, px: 10.6, ph: 0.8 },
    reflect: false,
    under: true,
    fade: 0.24,
    seed: 7919 * 9504,
  });
  b.sprite({
    id: "air-mist-pillarhop-abyss",
    plane: "far",
    kind: "sky.shimmer",
    x: 1785 / rf,
    y: LAKE_Y - -24 / rf,
    p: { w: 220, h: 38, kind: "seaveil" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.8, ax: 3, px: 14.4, ph: 1.4 },
    reflect: false,
    under: true,
    fade: 0.36,
    seed: 7919 * 9505,
  });
  b.sprite({
    id: "air-glow-tsuji",
    plane: "far",
    kind: "sky.shimmer",
    x: 2980 / rf,
    y: LAKE_Y - 196 / rf,
    p: { w: 168, h: 56, kind: "rays" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 7.8, ax: 1, px: 10.8, ph: 1.9 },
    reflect: false,
    under: true,
    fade: 0.26,
    seed: 7919 * 9506,
  });
  b.sprite({
    id: "air-updraft-eastpav",
    plane: "far",
    kind: "sky.shimmer",
    x: 3600 / rf,
    y: LAKE_Y - 178 / rf,
    p: { w: 164, h: 60, kind: "rays" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 7.5, ax: 1, px: 10.4, ph: 2.3 },
    reflect: false,
    under: true,
    fade: 0.24,
    seed: 7919 * 9507,
  });
  b.sprite({
    id: "air-wisps-eastpav-e",
    plane: "far",
    kind: "sky.shimmer",
    x: 3940 / rf,
    y: LAKE_Y - 214 / rf,
    p: { w: 164, h: 40, kind: "wisps" },
    frames: 8,
    fps: 4,
    bob: { ay: 2, py: 8.8, ax: 3, px: 12.6, ph: 0.6 },
    reflect: false,
    under: true,
    fade: 0.34,
    seed: 7919 * 9508,
  });
  // Round 52 S29 — Tsuji Viaduct Arch Gorge Mist & Yuemen Moon-Gate Dome Atmospheric Depth
  // Soft sunlit high-gorge seaveil pillows & drifting silk wisps on plane "far" (`under: true`, explicit seeds
  // 7919 * 9509..9513 -> 0 reseed): cradle the dizzying open abyss beneath Tsuji's Zhaozhou viaduct arches and
  // lift gently behind Yuemen's stone Moon-Gate dome strictly below the YUEMEN title (0px Kagami/Hoài Phố bleed!)
  b.sprite({
    id: "air-mist-tsuji-arch-w",
    plane: "far",
    kind: "sky.shimmer",
    x: 2640 / rf,
    y: LAKE_Y - -350 / rf,
    p: { w: 220, h: 38, kind: "seaveil" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.8, ax: 3, px: 14.4, ph: 0.7 },
    reflect: false,
    under: true,
    fade: 0.36,
    seed: 7919 * 9509,
  });
  b.sprite({
    id: "air-mist-tsuji-arch-e",
    plane: "far",
    kind: "sky.shimmer",
    x: 3280 / rf,
    y: LAKE_Y - -350 / rf,
    p: { w: 220, h: 38, kind: "seaveil" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 10.2, ax: 3, px: 14.8, ph: 2.3 },
    reflect: false,
    under: true,
    fade: 0.36,
    seed: 7919 * 9510,
  });
  b.sprite({
    id: "air-mist-yuemen-dome-w",
    plane: "far",
    kind: "sky.shimmer",
    x: 2340 / rf,
    y: LAKE_Y - -320 / rf,
    p: { w: 220, h: 38, kind: "seaveil" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.6, ax: 3, px: 14.0, ph: 1.5 },
    reflect: false,
    under: true,
    fade: 0.36,
    seed: 7919 * 9511,
  });
  b.sprite({
    id: "air-mist-yuemen-dome-e",
    plane: "far",
    kind: "sky.shimmer",
    x: 3020 / rf,
    y: LAKE_Y - -315 / rf,
    p: { w: 220, h: 38, kind: "seaveil" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 10.0, ax: 3, px: 14.6, ph: 3.1 },
    reflect: false,
    under: true,
    fade: 0.36,
    seed: 7919 * 9512,
  });
  b.sprite({
    id: "air-wisps-yuemen-dome",
    plane: "far",
    kind: "sky.shimmer",
    x: 2740 / rf,
    y: LAKE_Y - -288 / rf,
    p: { w: 176, h: 42, kind: "wisps" },
    frames: 8,
    fps: 4,
    bob: { ay: 2, py: 8.8, ax: 3, px: 12.6, ph: 1.1 },
    reflect: false,
    under: true,
    fade: 0.36,
    seed: 7919 * 9513,
  });
  // Round 53 S30 — Shiraito Gorge Mist-Updraft Shimmer & Hoài Phố Twilight East-Bay Glow
  // 1. Cool-ivory waterfall mist-glint motes drifting gently upward in Shiraito Gorge above Shiraito Falls
  //    (plane "play", under: true -> draws IN FRONT of back-plane limestone waterfall curtains and STRICTLY BEHIND
  //    Shiraito cottages, waterwheel, lanterns, pines & Zhusha; 0px overlap with Kagami or Mizuha's wet grotto!)
  const SHIRAITO_Y = 127.51 * H;
  b.sprite({
    id: "air-updraft-shiraito-w",
    plane: "play",
    kind: "sky.shimmer",
    x: 89.4 * H,
    y: SHIRAITO_Y - 3.6 * H,
    p: { w: 280, h: 124, kind: "rays", tone: "cool" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 8.2, ax: 2, px: 11.4, ph: 0.9 },
    reflect: false,
    under: true,
    fade: 0.22,
    seed: 7919 * 9514,
  });
  b.sprite({
    id: "air-updraft-shiraito-e",
    plane: "play",
    kind: "sky.shimmer",
    x: 96.4 * H,
    y: SHIRAITO_Y - 4.2 * H,
    p: { w: 280, h: 124, kind: "rays", tone: "cool" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 8.6, ax: 2, px: 11.8, ph: 2.3 },
    reflect: false,
    under: true,
    fade: 0.22,
    seed: 7919 * 9515,
  });
  // 2. Warm golden-amber twilight horizon shimmer & radiance over Hoài Phố's east bay & East Quay
  //    (plane "far", under: true, HARBOUR_Y = 197.2 H, "-hoaipho" ids -> strictly 0.0px upper-world bleed!)
  b.sprite({
    id: "air-glow-east-hoaipho",
    plane: "far",
    kind: "sky.shimmer",
    x: 1660 / rf,
    y: HARBOUR_Y - 148 / rf,
    p: { w: 176, h: 58, kind: "rays" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 7.6, ax: 1, px: 10.4, ph: 1.4 },
    reflect: false,
    under: true,
    fade: 0.24,
    seed: 7919 * 9516,
  });
  b.sprite({
    id: "air-halo-east-hoaipho",
    plane: "far",
    kind: "sky.shimmer",
    x: 1720 / rf,
    y: HARBOUR_Y - 118 / rf,
    p: { w: 192, h: 46, kind: "halo" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.0, ax: 2, px: 12.6, ph: 2.7 },
    reflect: false,
    under: true,
    fade: 0.40,
    seed: 7919 * 9517,
  });
  // Round 54 S31 — Hoài Phố West Shore Twilight Glow & Kumoji Ropeway Station Alpine Sun-Glint
  // 1. Warm golden-amber twilight horizon glow balancing Hoài Phố's West Shore Watermill & Chùa Cầu bridge
  //    (plane "far", under: true, HARBOUR_Y = 197.2 H, "-hoaipho" ids -> 0.0px upper-world bleed, explicit seeds 9518..9519!)
  b.sprite({
    id: "air-glow-west-hoaipho",
    plane: "far",
    kind: "sky.shimmer",
    x: 190 / rf,
    y: HARBOUR_Y - 64 / rf,
    p: { w: 176, h: 58, kind: "rays" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 7.8, ax: 1, px: 10.6, ph: 0.7 },
    reflect: false,
    under: true,
    fade: 0.24,
    seed: 7919 * 9518,
  });
  b.sprite({
    id: "air-halo-westshore-hoaipho",
    plane: "far",
    kind: "sky.shimmer",
    x: 70 / rf,
    y: HARBOUR_Y - 34 / rf,
    p: { w: 192, h: 46, kind: "halo" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.2, ax: 2, px: 12.8, ph: 1.9 },
    reflect: false,
    under: true,
    fade: 0.40,
    seed: 7919 * 9519,
  });
  // 2. High-altitude morning air-glint motes & sunlit cloud-shoulder radiance over Kumoji Ropeway Station & Kumoji Road
  //    (plane "far", under: true, strictly above Yuemen & east of Kagami/Ink Palace -> 0px bleed, explicit seeds 9520..9521!)
  b.sprite({
    id: "air-glint-kumoji-st",
    plane: "far",
    kind: "sky.shimmer",
    x: 2040 / rf,
    y: LAKE_Y - 192 / rf,
    p: { w: 170, h: 56, kind: "rays" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 7.6, ax: 1, px: 10.4, ph: 1.2 },
    reflect: false,
    under: true,
    fade: 0.24,
    seed: 7919 * 9520,
  });
  b.sprite({
    id: "air-halo-kumoji-st",
    plane: "far",
    kind: "sky.shimmer",
    x: 2240 / rf,
    y: LAKE_Y - 188 / rf,
    p: { w: 186, h: 46, kind: "halo" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.0, ax: 2, px: 12.4, ph: 2.5 },
    reflect: false,
    under: true,
    fade: 0.36,
    seed: 7919 * 9521,
  });
  // Round 55 S32 — Gate Road Span 1/2 Sunlit Canyon Updraft & Valley Mist Depth
  // Delicate sunlit canyon updraft motes & soft billowing seaveil valley mist pillows behind Gate Road's sweeping
  // Span 1 & Span 2 stone viaduct arches (`plane: "far"`, `under: true`, explicit seeds 7919 * 9522..9525 -> 0 reseed,
  // strictly east of Giant Walker's t=0 body <= 665, 0.0px bleed into Shiraito, Hoài Phố, Yuemen, Tsuji or Peak!)
  b.sprite({
    id: "air-updraft-gateroad-w",
    plane: "far",
    kind: "sky.shimmer",
    x: 920 / rf,
    y: LAKE_Y - 108 / rf,
    p: { w: 164, h: 58, kind: "rays" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 7.6, ax: 1, px: 10.6, ph: 1.0 },
    reflect: false,
    under: true,
    fade: 0.24,
    seed: 7919 * 9522,
  });
  b.sprite({
    id: "air-updraft-gateroad-e",
    plane: "far",
    kind: "sky.shimmer",
    x: 1180 / rf,
    y: LAKE_Y - 96 / rf,
    p: { w: 164, h: 58, kind: "rays" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 8.0, ax: 1, px: 11.0, ph: 2.2 },
    reflect: false,
    under: true,
    fade: 0.24,
    seed: 7919 * 9523,
  });
  b.sprite({
    id: "air-mist-gateroad-span1",
    plane: "far",
    kind: "sky.shimmer",
    x: 960 / rf,
    y: LAKE_Y - -12 / rf,
    p: { w: 220, h: 38, kind: "seaveil" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.8, ax: 3, px: 14.2, ph: 0.8 },
    reflect: false,
    under: true,
    fade: 0.36,
    seed: 7919 * 9524,
  });
  b.sprite({
    id: "air-mist-gateroad-span2",
    plane: "far",
    kind: "sky.shimmer",
    x: 1260 / rf,
    y: LAKE_Y - -18 / rf,
    p: { w: 220, h: 38, kind: "seaveil" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 10.2, ax: 3, px: 14.8, ph: 2.4 },
    reflect: false,
    under: true,
    fade: 0.36,
    seed: 7919 * 9525,
  });
  // Round 56 S33 — Western Pass Highland Ridge Sunlit Depth (0..44 H)
  // Delicate sunlit highland air-glint motes, morning ridge radiance & soft billowing seaveil mist pillows softening
  // the far-west alpine massif skyline behind Zhusha's starting stretch (`plane: "far"`, `under: true`, explicit seeds
  // 7919 * 9526..9529 -> 0 reseed, strictly 0.0px bleed into Kagami, Shiraito, Hoài Phố, Gate Road or eastern realms!)
  b.sprite({
    id: "air-glint-westpass-w",
    plane: "far",
    kind: "sky.shimmer",
    x: -490 / rf,
    y: LAKE_Y - 178 / rf,
    p: { w: 164, h: 58, kind: "rays" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 7.8, ax: 1, px: 10.6, ph: 0.6 },
    reflect: false,
    under: true,
    fade: 0.24,
    seed: 7919 * 9526,
  });
  b.sprite({
    id: "air-glint-westpass-e",
    plane: "far",
    kind: "sky.shimmer",
    x: -240 / rf,
    y: LAKE_Y - 134 / rf,
    p: { w: 164, h: 58, kind: "rays" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 8.2, ax: 1, px: 11.0, ph: 1.9 },
    reflect: false,
    under: true,
    fade: 0.24,
    seed: 7919 * 9527,
  });
  b.sprite({
    id: "air-mist-westridge-w",
    plane: "far",
    kind: "sky.shimmer",
    x: -540 / rf,
    y: LAKE_Y - 46 / rf,
    p: { w: 220, h: 38, kind: "seaveil" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.8, ax: 3, px: 14.4, ph: 1.2 },
    reflect: false,
    under: true,
    fade: 0.36,
    seed: 7919 * 9528,
  });
  b.sprite({
    id: "air-halo-westpass",
    plane: "far",
    kind: "sky.shimmer",
    x: -370 / rf,
    y: LAKE_Y - 118 / rf,
    p: { w: 186, h: 46, kind: "halo" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.2, ax: 2, px: 12.6, ph: 2.5 },
    reflect: false,
    under: true,
    fade: 0.38,
    seed: 7919 * 9529,
  });
  // Round 57 S34 — Ink Palace Foxiang Ge High-Sky Sunlit Crown Radiance
  // Subtle sunlit cloud-crown air-glint motes & golden-hour radiance framing Foxiang Ge's pagoda skyline
  // (`plane: "far"`, `under: true`, explicit seeds 7919 * 9530..9532 -> 0 reseed; strictly below Bell & Drum
  // Sky-Islands y > 165, strictly clear of lifted TESU title, 0.0px bleed into Shiraito, Hoài Phố or Yuemen!)
  b.sprite({
    id: "air-crown-palace-w",
    plane: "far",
    kind: "sky.shimmer",
    x: 1360 / rf,
    y: LAKE_Y - 196 / rf,
    p: { w: 164, h: 56, kind: "rays" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 7.6, ax: 1, px: 10.4, ph: 0.8 },
    reflect: false,
    under: true,
    fade: 0.24,
    seed: 7919 * 9530,
  });
  b.sprite({
    id: "air-crown-palace-e",
    plane: "far",
    kind: "sky.shimmer",
    x: 1640 / rf,
    y: LAKE_Y - 178 / rf,
    p: { w: 164, h: 56, kind: "rays" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 8.0, ax: 1, px: 10.8, ph: 2.1 },
    reflect: false,
    under: true,
    fade: 0.24,
    seed: 7919 * 9531,
  });
  b.sprite({
    id: "air-halo-palace-crown",
    plane: "far",
    kind: "sky.shimmer",
    x: 1510 / rf,
    y: LAKE_Y - 166 / rf,
    p: { w: 192, h: 46, kind: "halo" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.0, ax: 2, px: 12.6, ph: 1.5 },
    reflect: false,
    under: true,
    fade: 0.36,
    seed: 7919 * 9532,
  });
  // Round 58 S35 — Prize Court Gong-Tower Horizon Sunlit Radiance (177..193 H)
  // Delicate sunlit air-glint motes, warm horizon radiance & drifting cirrus-silk wisps framing Prize Court's
  // open Gong Tower skyline (`plane: "far"`, `under: true`, explicit seeds 7919 * 9533..9535 -> 0 reseed; strictly
  // below Bell/Drum Sky-Islands, 0.0px bleed into Kagami, Gate Road, Shiraito, Hoài Phố, Tsuji, Yuemen or Peak!)
  b.sprite({
    id: "air-glint-court-gong",
    plane: "far",
    kind: "sky.shimmer",
    x: 1765 / rf,
    y: LAKE_Y - 196 / rf,
    p: { w: 164, h: 56, kind: "rays" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 7.8, ax: 1, px: 10.6, ph: 1.1 },
    reflect: false,
    under: true,
    fade: 0.24,
    seed: 7919 * 9533,
  });
  b.sprite({
    id: "air-halo-court-gong",
    plane: "far",
    kind: "sky.shimmer",
    x: 1795 / rf,
    y: LAKE_Y - 134 / rf,
    p: { w: 186, h: 46, kind: "halo" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.2, ax: 2, px: 12.8, ph: 2.3 },
    reflect: false,
    under: true,
    fade: 0.36,
    seed: 7919 * 9534,
  });
  b.sprite({
    id: "air-wisps-court-gong",
    plane: "far",
    kind: "sky.shimmer",
    x: 1810 / rf,
    y: LAKE_Y - 96 / rf,
    p: { w: 164, h: 40, kind: "wisps" },
    frames: 8,
    fps: 4,
    bob: { ay: 2, py: 8.6, ax: 3, px: 12.2, ph: 0.7 },
    reflect: false,
    under: true,
    fade: 0.36,
    seed: 7919 * 9535,
  });
  // Round 59 S36 — Chain Stair Ascent & The Peak Needle High-Altitude Sunlit Cirrus Radiance
  // Strictly isolated to the upper Chain Stair & Peak summit corridor (`far x = 2505..2568`, strictly east of
  // Prize Court/Pillar Hop and strictly west of East Pavilion 1F..Summit `fxL >= 2672`; explicit seeds 9536..9538!)
  b.sprite({
    id: "air-glint-chainstair",
    plane: "far",
    kind: "sky.shimmer",
    x: 2505 / rf,
    y: LAKE_Y - 456 / rf,
    p: { w: 164, h: 56, kind: "rays" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 7.8, ax: 1, px: 10.6, ph: 0.9 },
    reflect: false,
    under: true,
    fade: 0.24,
    seed: 7919 * 9536,
  });
  b.sprite({
    id: "air-halo-chainstair",
    plane: "far",
    kind: "sky.shimmer",
    x: 2545 / rf,
    y: LAKE_Y - 446 / rf,
    p: { w: 186, h: 46, kind: "halo" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.0, ax: 2, px: 12.6, ph: 2.1 },
    reflect: false,
    under: true,
    fade: 0.34,
    seed: 7919 * 9537,
  });
  b.sprite({
    id: "air-wisps-peak-mid",
    plane: "far",
    kind: "sky.shimmer",
    x: 2568 / rf,
    y: LAKE_Y - 436 / rf,
    p: { w: 164, h: 40, kind: "wisps" },
    frames: 8,
    fps: 4,
    bob: { ay: 2, py: 8.6, ax: 3, px: 12.2, ph: 1.4 },
    reflect: false,
    under: true,
    fade: 0.34,
    seed: 7919 * 9538,
  });
  // Grand Milestone Round 60 S37 — Kagami Mirror-Lake Sunlit Upper-Lake Horizon Air-Glint & Morning Cloud Radiance (55..95 H)
  // Delicate sunlit upper-lake air-glint motes & soft morning cloud-shoulder radiance crowning Kagami's open glassy lake sky
  // (`plane: "far"`, `under: true`, explicit seeds 7919 * 9539..9541 -> 0 reseed; strictly west of Giant Walker far x < 394,
  // strictly below Bell & Drum Sky-Islands, strictly clear of morning sun core & lifted TESU title, 0.0px bleed into Shiraito,
  // Hoài Phố, Prize Court, Pillar Hop, Kumoji, Tsuji, Yuemen, The Peak, or East Pavilion at 1600x900 & 2560x1440@2x!)
  b.sprite({
    id: "air-glint-kagami-horizon",
    plane: "far",
    kind: "sky.shimmer",
    x: 165 / rf,
    y: LAKE_Y - 82 / rf,
    p: { w: 164, h: 56, kind: "rays" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 7.8, ax: 1, px: 10.6, ph: 0.8 },
    reflect: false,
    under: true,
    fade: 0.24,
    seed: 7919 * 9539,
  });
  b.sprite({
    id: "air-halo-kagami-horizon",
    plane: "far",
    kind: "sky.shimmer",
    x: 245 / rf,
    y: LAKE_Y - 108 / rf,
    p: { w: 186, h: 46, kind: "halo" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.0, ax: 2, px: 12.6, ph: 1.9 },
    reflect: false,
    under: true,
    fade: 0.36,
    seed: 7919 * 9540,
  });
  b.sprite({
    id: "air-glint-kagami-crest",
    plane: "far",
    kind: "sky.shimmer",
    x: 295 / rf,
    y: LAKE_Y - 178 / rf,
    p: { w: 156, h: 54, kind: "rays" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 8.2, ax: 1, px: 11.0, ph: 2.4 },
    reflect: false,
    under: true,
    fade: 0.24,
    seed: 7919 * 9541,
  });
  // Round 61 S38 — Hoài Phố East Quay Silk-Line Station Terminus Twilight Glow (198..208 H)
  // Delicate warm twilight air-glint motes & soft horizon halo framing Hoài Phố's eastmost Silk-Line terminus
  // (`plane: "far"`, `under: true`, HARBOUR_Y = 197.2 H, "-hoaipho" ids, explicit seeds 7919 * 9542..9543 -> 0 reseed,
  // 100% framed inside [0..W] at 1600x900 & 2560x1440@2x, 0 top-edge clips, strictly 0.0px upper-world bleed!)
  b.sprite({
    id: "air-glint-eastquay-hoaipho",
    plane: "far",
    kind: "sky.shimmer",
    x: 1960 / rf,
    y: HARBOUR_Y - 134 / rf,
    p: { w: 172, h: 56, kind: "rays" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 7.8, ax: 1, px: 10.6, ph: 1.1 },
    reflect: false,
    under: true,
    fade: 0.24,
    seed: 7919 * 9542,
  });
  b.sprite({
    id: "air-halo-eastquay-hoaipho",
    plane: "far",
    kind: "sky.shimmer",
    x: 2060 / rf,
    y: HARBOUR_Y - 96 / rf,
    p: { w: 192, h: 46, kind: "halo" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.2, ax: 2, px: 12.6, ph: 2.3 },
    reflect: false,
    under: true,
    fade: 0.38,
    seed: 7919 * 9543,
  });
  // Round 62 S39 — Kumoji-East Viaduct Bridge Approach Sunlit Sky Depth (412..446 H)
  // Delicate sunlit air-glint motes & soft cloud-crown radiance bridging Tsuji Crossroads to East Pavilion
  // (`plane: "far"`, `under: true`, explicit seeds 7919 * 9544..9545 -> 0 reseed; 100% framed across 412..446 H at
  // 1600x900 & 2560x1440@2x, strictly 0.0px bleed into Yuemen/Shiraito/Hoài Phố/western realms, 0 top-edge clips!)
  b.sprite({
    id: "air-glint-eastbridge",
    plane: "far",
    kind: "sky.shimmer",
    x: 3440 / rf,
    y: LAKE_Y - 174 / rf,
    p: { w: 164, h: 56, kind: "rays" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 7.8, ax: 1, px: 10.6, ph: 0.9 },
    reflect: false,
    under: true,
    fade: 0.24,
    seed: 7919 * 9544,
  });
  b.sprite({
    id: "air-halo-eastbridge",
    plane: "far",
    kind: "sky.shimmer",
    x: 3685 / rf,
    y: LAKE_Y - 138 / rf,
    p: { w: 186, h: 46, kind: "halo" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.0, ax: 2, px: 12.6, ph: 2.1 },
    reflect: false,
    under: true,
    fade: 0.36,
    seed: 7919 * 9545,
  });
  // Round 63 S40 — Far-East Summit Horizon Sunlit Cloud-Edge Radiance (448..480 H)
  // Delicate sunlit air-glint motes & soft cloud-edge radiance crowning the open sky east of East Pavilion
  // (`plane: "far"`, `under: true`, explicit seeds 7919 * 9546..9547 -> 0 reseed; 100% framed inside [0..W] across
  // 448..480 H & all 5 East Pavilion elevations at 1600x900 & 2560x1440@2x, strictly 0.0px bleed into any western realm!)
  b.sprite({
    id: "air-glint-fareast-summit",
    plane: "far",
    kind: "sky.shimmer",
    x: 3920 / rf,
    y: LAKE_Y - 156 / rf,
    p: { w: 164, h: 56, kind: "rays" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 7.8, ax: 1, px: 10.6, ph: 1.0 },
    reflect: false,
    under: true,
    fade: 0.24,
    seed: 7919 * 9546,
  });
  b.sprite({
    id: "air-halo-fareast-summit",
    plane: "far",
    kind: "sky.shimmer",
    x: 4015 / rf,
    y: LAKE_Y - 116 / rf,
    p: { w: 186, h: 46, kind: "halo" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.0, ax: 2, px: 12.6, ph: 2.2 },
    reflect: false,
    under: true,
    fade: 0.36,
    seed: 7919 * 9547,
  });
  // Round 64 S41 — Western Pass Central Upper-Sky Sunlit Crest & Ridge Radiance (0..38 H)
  // Delicate sunlit upper-sky air-glint motes & soft morning cloud-ridge radiance bridging Western Pass's far-west
  // highland skyline into Kagami's misty sea-stack valley (Shiraito's backdrop is an opaque back-plane cliff wall, so
  // Western Pass 0..38 H is the clearest open far-plane sky gap; explicit seeds 7919 * 9548..9549 -> 0 reseed,
  // 100% framed inside [0..W] across 0..38 H at 1600x900 & 2560x1440@2x, strictly 0.0px bleed into Kagami & all other realms!)
  b.sprite({
    id: "air-glint-westpass-crest",
    plane: "far",
    kind: "sky.shimmer",
    x: -135 / rf,
    y: LAKE_Y - 192 / rf,
    p: { w: 164, h: 56, kind: "rays" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 7.8, ax: 1, px: 10.6, ph: 1.1 },
    reflect: false,
    under: true,
    fade: 0.24,
    seed: 7919 * 9548,
  });
  b.sprite({
    id: "air-halo-westpass-ridge",
    plane: "far",
    kind: "sky.shimmer",
    x: -145 / rf,
    y: LAKE_Y - 88 / rf,
    p: { w: 186, h: 46, kind: "halo" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.0, ax: 2, px: 12.6, ph: 2.3 },
    reflect: false,
    under: true,
    fade: 0.36,
    seed: 7919 * 9549,
  });
  // Round 65 S42 — Kumoji Mid-Viaduct Central Cloud-Sea Sunlit Radiance (288..328 H)
  // Delicate sunlit air-glint motes & soft cloud-sea radiance illuminating the sweeping open sky directly above
  // Kumoji's central stone viaduct arches (`plane: "far"`, `under: true`, explicit seeds 7919 * 9550..9551 -> 0 reseed;
  // 100% framed inside [0..W] across 288..328 H at 1600x900 & 2560x1440@2x, strictly 0.0px bleed into Prize Court,
  // Pillar Hop, Yuemen, Shiraito, Hoài Phố, western realms & East Pavilion, 0 top-edge clips across all 20 vistas!)
  b.sprite({
    id: "air-glint-kumoji-mid",
    plane: "far",
    kind: "sky.shimmer",
    x: 2410 / rf,
    y: LAKE_Y - 196 / rf,
    p: { w: 164, h: 56, kind: "rays" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 7.8, ax: 1, px: 10.6, ph: 1.0 },
    reflect: false,
    under: true,
    fade: 0.24,
    seed: 7919 * 9550,
  });
  b.sprite({
    id: "air-halo-kumoji-mid",
    plane: "far",
    kind: "sky.shimmer",
    x: 2515 / rf,
    y: LAKE_Y - 148 / rf,
    p: { w: 186, h: 46, kind: "halo" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.0, ax: 2, px: 12.6, ph: 2.2 },
    reflect: false,
    under: true,
    fade: 0.36,
    seed: 7919 * 9551,
  });
  // Round 66 S43 — Tsuji Crossroads Upper Cloud-Sea Sunlit Horizon Radiance (378..410 H)
  // Delicate sunlit air-glint motes & soft cloud-sea horizon radiance rising cleanly east of Drum Sky-Island behind
  // Tsuji Crossroads (`plane: "far"`, `under: true`, explicit seeds 7919 * 9552..9553 -> 0 reseed; 100% framed inside
  // [0..W] across 378..410 H at 1600x900 & 2560x1440@2x, 0px Sky-Isle overlap, strictly 0.0px bleed into Yuemen,
  // Kumoji, Kumoji Station, Pillar Hop, Prize Court, Shiraito, Hoài Phố & all western realms, 0 top-edge clips!)
  b.sprite({
    id: "air-glint-tsuji-crest",
    plane: "far",
    kind: "sky.shimmer",
    x: 3290 / rf,
    y: LAKE_Y - 146 / rf,
    p: { w: 160, h: 48, kind: "rays" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 7.8, ax: 1, px: 10.6, ph: 1.2 },
    reflect: false,
    under: true,
    fade: 0.24,
    seed: 7919 * 9552,
  });
  b.sprite({
    id: "air-halo-tsuji-horizon",
    plane: "far",
    kind: "sky.shimmer",
    x: 3350 / rf,
    y: LAKE_Y - 142 / rf,
    p: { w: 180, h: 42, kind: "halo" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.0, ax: 2, px: 12.6, ph: 2.4 },
    reflect: false,
    under: true,
    fade: 0.36,
    seed: 7919 * 9553,
  });
  // Round 67 S44 — Pillar Hop Abyss Cloud-Sea Sunlit Horizon Radiance (214..256 H)
  // Delicate sunlit air-glint motes & soft horizon radiance illuminating the open cloud-sea abyss framing Pillar Hop's
  // karst spires (`plane: "far"`, `under: true`, explicit seeds 7919 * 9554..9555 -> 0 reseed; strictly east of Prize
  // Court farX <= 2173 & strictly above Yuemen upTop <= 116 -> 0.0px bleed into Prize Court, western realms, Yuemen,
  // Shiraito, Hoài Phố & all 5 East Pavilion elevations, 0 top-edge clips across all 20 vistas at 1600 & 2560!)
  b.sprite({
    id: "air-glint-pillarhop-abyss",
    plane: "far",
    kind: "sky.shimmer",
    x: 2258 / rf,
    y: LAKE_Y - 148 / rf,
    p: { w: 160, h: 48, kind: "rays" },
    frames: 8,
    fps: 5,
    bob: { ay: 2, py: 7.8, ax: 1, px: 10.6, ph: 1.0 },
    reflect: false,
    under: true,
    fade: 0.24,
    seed: 7919 * 9554,
  });
  b.sprite({
    id: "air-halo-pillarhop-abyss",
    plane: "far",
    kind: "sky.shimmer",
    x: 2315 / rf,
    y: LAKE_Y - 144 / rf,
    p: { w: 180, h: 42, kind: "halo" },
    frames: 8,
    fps: 4,
    bob: { ay: 1, py: 9.0, ax: 2, px: 12.6, ph: 2.3 },
    reflect: false,
    under: true,
    fade: 0.36,
    seed: 7919 * 9555,
  });
}

export function openingSky(b: WorldBuilder): void {
  tesuSkyArchitecture(b);
  FALL_CLOUDS.forEach((c, i) => {
    const [x, y] = fallPoint(c.T, c.plane, c.fx, c.fy);
    const e = PIXEL_CLOUDS[c.cloud];
    const reach = Math.ceil(Math.max(e.ax, e.w - e.ax) + 40);
    const ax = c.plane === "back" ? 6 : c.plane === "mid" ? 4 : 2;
    const ay = c.plane === "back" ? 2 : 1;
    b.sprite({
      id: c.id, plane: c.plane, kind: "frames", x, y,
      // (r019b) native: the set nearest one art px per frame cell (sprites.ts), so no row of a streak is dropped
      p: { sets: e.sets.map((s) => ({ ...s })), reach, native: true },
      frames: 1, fps: 1,
      bob: { ax, px: 14 + (i % 5) * 2.8, ay, py: 10 + (i % 4) * 2.2, ph: (i * 1.13) % (Math.PI * 2) },
      reflect: false, fade: 0, seed: 7919 * (9100 + i),
    });
  });
}
