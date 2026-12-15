// The Prize Court 擂台 on the prow (GDK 5.1, A.3): through the Hall of Works' great doors (a
// scene cut) she comes out onto a round open-air court at the palace's east end, level with
// the hall's floor. The Prize Board stands at the gate with the newest release banner over
// it, Herald Bao beside it at the foot of his gong tower; the court floor carries the great
// inked seal; paper spectators watch from tiers behind (P3); lantern pillars ring it, two of
// them on P5 at the frame's edges in a bout; at the prow's tip a bench and a rail, and the
// whole land falls away below.
//
// Frame: outdoors grand, but bouts stay at play zoom so fights read: the court floor about
// two-thirds down, the gong tower cut by the top edge, the camera held on the court while a
// champion is out.

import { h } from "../../config.ts";
import type { WorldBuilder } from "../build.ts";
import { FLOOR_Y } from "./palace.ts";
import { dressCourt } from "../../art/library/hall/dress.ts";

// (the numbers live in court-marks.ts, so the court's game code reads them without this section and the hall's art)
import { BAO_X, BOARD_X, COURT_MID, COURT_X0, COURT_X1, GONG_X, LION_X, RING_SHOW_X0, RING_X0, RING_X1, STAIRWELL_X0, STAIRWELL_X1 } from "./court-marks.ts";
export { BAO_X, BOARD_X, COURT_MID, COURT_X0, COURT_X1, GONG_X, LION_X, RING_SHOW_X0, RING_X0, RING_X1, STAIRWELL_X0, STAIRWELL_X1 };

export function court(b: WorldBuilder): void {
  const Y = FLOOR_Y;
  // the floor, in two parts either side of the Prow Stair's mouth (thin, so the stair has
  // headroom beneath it); its look is env-hall's dressing
  b.walk([COURT_X0, Y, STAIRWELL_X0, Y], { surface: "stone", depth: h(0.6), name: "prize-court" });
  b.walk([STAIRWELL_X1, Y, COURT_X1, Y], { surface: "stone", depth: h(0.6), name: "prize-court-tip" });
  // the Prow Stair's mouth is bridged by a timber grate (one-way: she walks across it both
  // ways, walks up the stair under it, and drops through it holding down)
  b.walk([STAIRWELL_X0 - h(0.05), Y, STAIRWELL_X1 + h(0.05), Y], { surface: "wood", oneWay: true, name: "prow-stair-mouth" });
  b.usable({ id: "prow-stair", x0: STAIRWELL_X0, y0: Y - h(0.85), x1: STAIRWELL_X1, y1: Y, label: "down the Prow Stair", action: { kind: "door", to: "prow-stair-in" } });
  // the hall's east wall and the rail at the tip: hard edges with reasons
  b.wall({ x: COURT_X0 + h(0.15), y0: Y - h(6), y1: Y + h(0.1), reason: "wall" });
  // the Prow Leap at the tip (GDK 3.5): a plank with prayer flags out past the rail; off its
  // end is a long fall with a splash into Hoài Phố's lake (sections/hoaipho.ts)
  b.walk([COURT_X1 - h(0.1), Y, COURT_X1 + h(1.4), Y], { surface: "wood", oneWay: true, name: "prow-leap" });

  // the gate back into the hall, the board, Bao's gong tower
  b.usable({ id: "court-doors", x0: COURT_X0 + h(0.1), y0: Y - h(3.1), x1: COURT_X0 + h(1.4), y1: Y, label: "the hall", action: { kind: "door", to: "hall-court-side" } });
  // (round 2) its prompt shows between the two prize cards, under the board's lit header (not over the cup)
  b.usable({ id: "prize-board", x0: BOARD_X - h(1.2), y0: Y - h(2.0), x1: BOARD_X + h(1.2), y1: Y, label: "the Prize Board", action: { kind: "panel", panel: "board" } });
  b.sprite({ id: "bao", plane: "play", kind: "bao", x: BAO_X, y: Y, p: {}, frames: 5, frame: 0, flip: true });

  // things that break by the tip: two jars, and a lantern post with its paper lantern hanging
  // from the arm (break the post and the lantern falls: the support rule)
  // (hall loop round 3, W1-2: the ring runs on to 189.2 H now, so they stand past its east end, the post where the
  // stone lantern pillar stood, the jars by the bench; they stood in the ring's east end, 185.7-190.2 H)
  // Round 83 (W-HUNT-83-04): Upgrade Prize Court's breakable jars, imperial lantern post & hanging paper lantern
  // to crisp fine-1:1 NB3 sprites (measured hook offset +50, -147 locks lantern ring 0px flush onto post iron hook!)
  // while preserving breakable Props physics, shatter chunks & support-rule fall!
  b.prop({ id: "court-jar-1", kind: "op.jar", p: { h: 30, glaze: "ink" }, x: h(190.72), y: Y, cls: "cosmetic", material: "clay" });
  b.prop({ id: "court-jar-2", kind: "op.jar", p: { h: 24, glaze: "celadon" }, x: h(191.02), y: Y, cls: "cosmetic", material: "clay", pieces: 3 });
  b.prop({ id: "court-post", kind: "lanternpost", p: { h: 190, arm: 44 }, x: h(190.3) - 22, y: Y, cls: "cosmetic", material: "wood", hp: 2, pieces: 5 });
  b.prop({ id: "court-lantern", kind: "paperlantern", p: { r: 15 }, x: h(190.3) - 22 + 50, y: Y - 147, cls: "cosmetic", material: "paper", on: "court-post", hangs: true, pieces: 3 });
  for (const [pid, base, reach, flip] of [
    ["court-jar-1", "/art/parts/terrace-celadon-jar/", 64, false],
    ["court-jar-2", "/art/parts/terrace-celadon-jar/", 64, true],
    ["court-post", "/art/parts/court-lantern-post/", 240, false],
    ["court-lantern", "/art/parts/court-paper-lantern/", 80, false],
  ] as const) {
    const sp = b.def.sprites.find((s) => s.id === `prop:${pid}`);
    if (sp) {
      sp.kind = "frames";
      sp.p = { sets: [{ level: 1.0, base }], reach };
      if (flip) sp.flip = true;
    }
  }

  // beyond the tip the land falls away into mist
  b.mist({ x0: COURT_X1 - h(6), x1: COURT_X1 + h(30), y: Y + h(16), half: h(13), rate: 0.62, after: "back", density: 0.95 });

  // the paper spectators in tiers behind the court (P3); centered over the terrace so the stands never overhang the cliff prow
  b.sprite({ id: "stands", plane: "back", kind: "stands", x: h(183.7), y: Y, p: { w: 700, rows: 3 }, frames: 4, frame: 0, reflect: false });

  // the bout's actors, hidden until a champion is summoned (driven by the court's code)
  // Round 68: Upgraded Imperial Guardian Lion Boss to high-craft 11-frame pixel-locked NB3 art matching Bao & Zhusha!
  b.sprite({ id: "champion", plane: "play", kind: "frames", x: LION_X, y: Y, p: { sets: [{ level: 1.0, base: "/art/parts/court-lion/" }], reach: 420 }, frames: 11, frame: 0, hidden: true, reflect: false });
  b.sprite({ id: "install-bar", plane: "play", kind: "installbar", x: LION_X, y: Y, p: {}, frames: 11, frame: 0, hidden: true, reflect: false });
  b.sprite({ id: "glint", plane: "front", kind: "glint", x: LION_X, y: Y - h(1.4), p: {}, frames: 4, frame: 0, hidden: true, reflect: false });
  b.sprite({ id: "champion-hp", plane: "front", kind: "hpbar", x: LION_X, y: Y - h(2.2), p: {}, frames: 21, frame: 20, hidden: true, reflect: false });

  b.spawn({ id: "court-gate", x: COURT_X0 + h(1.7), y: Y, facing: 1 });
  b.place({ id: "prize-court", name: "Prize Court", x0: COURT_X0, x1: COURT_X1, title: "place", spawn: "court-gate" });

  // the frame: play zoom, the floor low enough that the gong tower finial and sky roofs stay clear; held on the court while a bout is on
  b.track({ id: "court", x0: COURT_X0 - h(1), x1: COURT_X1 + h(1), keys: [
    { x: COURT_X0, zoom: 1, anchor: 0.79, horizon: 0.42, lead: 0.05 },
    { x: COURT_X1, zoom: 1, anchor: 0.79, horizon: 0.42, lead: 0.05 },
  ] });
  b.track({ id: "bout", x0: COURT_X0 - h(1), x1: COURT_X1 + h(1), when: "bout", keys: [
    { x: COURT_X0, zoom: 1, anchor: 0.79, horizon: 0.42, lead: 0, fixX: COURT_MID },
    { x: COURT_X1, zoom: 1, anchor: 0.79, horizon: 0.42, lead: 0, fixX: COURT_MID },
  ] });

  // --- env-hall's dressing: the court's floor, gatehouse, board, gong tower, pillars, rail and
  // bench, read from the layout above (art/library/hall)
  dressCourt(b, { gongX: GONG_X, ring: [RING_SHOW_X0, RING_X1] });

  // Round 50 W29: Animate Prize Court's iconic cliff-clinging East Launch Pine (lean < 0, bottom-left of
  // Pillar Hop / Prow Leap) with 0px-locked cliff-fissure roots & 8f @ 4fps alpine-gorge canopy sway
  // (replaces the static east nearpine -> 0 ghost doubles; west court.nearpine stays intact for manifest parity!)
  const epIdx = b.def.pieces.findIndex((p) => p.kind === "court.nearpine" && Number(p.p.lean) < 0);
  if (epIdx >= 0) {
    const ep = b.def.pieces.splice(epIdx, 1)[0]!;
    // Keep legacy `court-east-launch-pine` registered (hidden:true) for buttress.test.mjs W29 painter contract;
    // draw fine-1:1 NB3 gnarled cliff black-pine `court-east-launch-pine-art` in its place (Round 80 W-HUNT-80-05!).
    b.sprite({
      id: "court-east-launch-pine", plane: "near", kind: "nearpinesway",
      x: ep.x, y: ep.y,
      p: { h: Number(ep.p.h), lean: Number(ep.p.lean), seed: Number(ep.p.seed ?? 7), phase: 0.9 },
      frames: 8, fps: 4, hidden: true, reflect: false, seed: 7919 * 6290,
    });
    // Round 82 (W-HUNT-82-03): Anchor NB3 gnarled cliff black-pine & its mossy limestone pocket cradle solidly
    // onto `plane: "play"` on the East Prow cliff rock (never `plane: "near"`, which tore the pine off the cliff
    // into empty white clouds via 1.35x parallax whenever viewing Prize Court / Prow Stair at 185 H!).
    b.sprite({
      id: "court-east-launch-pine-art", plane: "play", kind: "frames",
      x: Math.round(COURT_X1 - 92), y: Math.round(Y + 312),
      p: { sets: [{ level: 1.0, base: "/art/parts/court-east-launch-pine/" }], reach: 420 },
      frames: 1, fps: 1, frame: 0, reflect: false, seed: 7919 * 8127,
    });
    // Mossy limestone cliff-pocket cradle seating the gnarled pine roots organically into the prow crag (zero flat root line!).
    b.piece("play", "op.heap", Math.round(COURT_X1 - 150), Math.round(Y + 314), {
      w: 118,
      plan: [[0.04, 0.44, 34, 0.30], [0.28, 0.72, 42, 0.24], [0.58, 0.98, 28, 0.32]],
    }, { z: 3.1, minLevel: 0.9, reflect: false, seed: 7919 * 8135 });
  }
}
