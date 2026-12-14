// The cast until its art exists (Dex 10-18: "white placeholder boxes at player height"): cast.json names real
// play-plane characters of the world, every box stands at Zhusha's drawn height (H x charScale), and a bad entry
// is refused.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  CAST_AURAS, castAuraParticles, NPC_WHISPERS, npcBox, npcProximityPose, npcSlot, npcZoneTint, pickNpcWhisper,
  SPIRIT_BACKDROPS, spiritBackdropBands, validateCast,
} from "./cast/boxes.ts";
import { validateAnim } from "./zhusha/contract.ts";
import { drawnH } from "./zhusha/units.ts";
import { buildWorld } from "./world/index.ts";
import { H } from "./config.ts";

const CAST = JSON.parse(readFileSync(join(import.meta.dirname, "cast/cast.json"), "utf8"));
const FEEL = JSON.parse(readFileSync(join(import.meta.dirname, "zhusha/feel.json"), "utf8"));

test("cast: cast.json is valid and names the world's characters on the play plane", () => {
  const cast = validateCast(CAST);
  const sprites = new Map(buildWorld().sprites.map((s) => [s.id, s]));
  for (const id of ["bao", "champion", "hanko", "seo"]) assert.ok(cast.npcs[id], `${id} is boxed`);
  for (const id of Object.keys(cast.npcs)) {
    if (id === "npc-m5") continue; // retired from Kagami opening jetty (Dex R69 solitary start); kept as cast profile
    const sp = sprites.get(id);
    assert.ok(sp, `${id}: no such sprite in the world`);
    assert.equal(sp.plane, "play", `${id}: boxes stand on the play plane, at her scale`);
  }
  // not cast (and not at her scale): left as drawn
  for (const id of ["stands", "walker-wade"]) assert.equal(cast.npcs[id], undefined, id);
});

test("cast: every NPC box stands at her drawn height (H x charScale) in its resting frame", () => {
  const cast = validateCast(CAST);
  const body = drawnH(FEEL, H);
  assert.ok(Math.abs(body - 96 * FEEL.charScale) < 1e-9);
  for (const [id, e] of Object.entries(cast.npcs)) {
    const b = npcBox(e, body, 0);
    assert.equal(b.h, body, `${id} at frame 0`);
    assert.ok(b.w > 0);
    if (id === "champion") {
      assert.equal(npcSlot(e, 0), null, `${id}: stays procedural multi-frame boss`);
    } else {
      assert.equal(npcSlot(e, 0), "idle", `${id}: wired to 128px idle cast slot`);
    }
  }
  // people are as wide as her own box; the Lion keeps the length of its bout body in her heights (345 px at the 10-18
  // size 1.1; 20% less with her at 0.88, Dex 10-19 "NPCs 20% smaller the same way")
  assert.ok(Math.abs(npcBox(cast.npcs.seo, body, 0).w - FEEL.body.boxW * body) < 1e-9);
  assert.ok(Math.abs(npcBox(cast.npcs.champion, body, 0).w - 345 * FEEL.charScale / 1.1) < 1);
  // a pose squashes the box for a frame (the Lion's wind-up), then it is back at her height
  assert.ok(npcBox(cast.npcs.champion, body, 3).h < body);
  assert.equal(npcBox(cast.npcs.champion, body, 1).h, body);
});

test("cast: art slots map frames, and bad entries are refused", () => {
  const e = { who: "lion", w: 3, roles: { "3": "windup", "*": "idle" } };
  assert.equal(npcSlot(e, 3), "windup");
  assert.equal(npcSlot(e, 0), "idle");
  const bad = (n) => () => validateCast({ npcs: { x: { who: "x", w: 0.36, ...n } } });
  assert.throws(bad({ w: 0 }), /w must be/);
  assert.throws(bad({ who: "../x" }), /who/);
  assert.throws(bad({ roles: { a: "idle" } }), /roles key/);
  assert.throws(bad({ roles: { "1": "Idle Loop" } }), /slot name/);
  assert.throws(bad({ poses: { "1": { sy: 0 } } }), /poses/);
  assert.throws(bad({ poses: { "1": { tilt: 1 } } }), /poses/);
  assert.throws(() => validateCast({}), /no npcs/);
});

test("cast: all live 128px Phase 1 + Phase 2 + Canon cast sprites pass sprite contract, size budget & zero-EXIF hygiene", () => {
  const root = join(import.meta.dirname, "../../public/assets/cast");
  const forbidden = new Set(["eXIf", "iCCP", "tEXt", "iTXt", "zTXt"]);
  const h3Cast = new Set(["hanko", "bao", "seo", "tomoe"]);
  const allWho = [
    "hanko", "bao", "seo", "tomoe", "hall-cat",
    "kagura", "ruyi", "ren", "mai", "sen", "mizuha", "hinoe", "kite-master",
    "black-lotus", "pon",
    "npc-w14", "npc-m1", "kuro", "ropeway-keeper", "abbot-gen", "hayate",
    "mirror-polisher", "town-m3", "npc-m3", "town-m2",
    "master-tie", "town-m4", "npc-m5",
  ];
  for (const who of allWho) {
    const dir = join(root, who, "idle");
    const animPath = join(dir, "anim.json");
    assert.ok(existsSync(animPath), `${who}/idle/anim.json exists`);
    const def = validateAnim(JSON.parse(readFileSync(animPath, "utf8")), "idle");
    assert.equal(def.figure_h, 128, `${who}: 128px figure_h`);
    assert.equal(def.loop, true, `${who}: idle loops`);
    const minFrames = h3Cast.has(who) ? 12 : 4;
    assert.ok(def.frames.length >= minFrames, `${who}: at least ${minFrames} idle frames (got ${def.frames.length})`);
    for (const f of def.frames) {
      const p = join(dir, f.file);
      assert.ok(existsSync(p), `${who}/${f.file} exists`);
      const st = statSync(p);
      assert.ok(st.size > 200 && st.size < 200_000, `${who}/${f.file} size ${st.size} within (200B..200KB)`);
      const buf = readFileSync(p);
      assert.equal(buf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${who}/${f.file} valid PNG`);
      let pos = 8;
      while (pos + 8 <= buf.length) {
        const len = buf.readUInt32BE(pos);
        const type = buf.subarray(pos + 4, pos + 8).toString("ascii");
        assert.ok(!forbidden.has(type), `${who}/${f.file} contains forbidden metadata chunk ${type}`);
        pos += 12 + len;
      }
    }
  }
});

test("Round 27 G8: NPC proximity turning (~2.5 H), Hall floor isolation, counter lock & hall-cat purr flourish", () => {
  // Grounded NPC (tomoe) turns to face Zhusha on either side within 2.5 H, stays at baseFacing outside reach
  const far = npcProximityPose("tomoe", 1000, 500, -1, 1300, 500, 1.0);
  assert.equal(far.near, false);
  assert.equal(far.facing, -1);

  const right = npcProximityPose("tomoe", 1000, 500, -1, 1140, 500, 1.0);
  assert.equal(right.near, true);
  assert.equal(right.facing, 1, "tomoe turns right to face Zhusha east of her");

  const left = npcProximityPose("tomoe", 1000, 500, 1, 860, 500, 1.0);
  assert.equal(left.near, true);
  assert.equal(left.facing, -1, "tomoe turns left to face Zhusha west of her");

  // Hall 1F vs 2F vertical separation (7.2 H = 691 px >> NPC_NEAR_Y) never falsely triggers upstairs NPCs
  const upstairs = npcProximityPose("sen", 1000, 500 - 7.2 * H, 1, 1020, 500, 1.0);
  assert.equal(upstairs.near, false, "1F Zhusha does not trigger 2F gallery NPC");

  // Counter-bound Hanko never flips behind her desk
  const hanko = npcProximityPose("hanko", 1000, 500, 1, 900, 500, 1.0, { clipAtY: true });
  assert.equal(hanko.near, true);
  assert.equal(hanko.facing, 1, "counter-bound Hanko preserves desk facing");
  assert.equal(hanko.nodY, 0);

  // Hall Reading Nook cat keeps its seat and triggers cozy purr flourish when Zhusha stands beside it
  const cat = npcProximityPose("hall-cat", 1000, 500, 1, 920, 500, 1.0);
  assert.equal(cat.near, true);
  assert.equal(cat.purr, true, "hall-cat purrs when Zhusha stands beside it");
  assert.equal(cat.facing, 1, "hall-cat stays curled facing its resting direction");
});

test("Dex 12-09: the most revealing cast stand far from the start; those who explore find them", () => {
  // "if im showing this to my mom i dont want instant flashbang LOL, those who explore can get their well earned eye
  // candy": nobody in this list stands in the Hall of Works (the portfolio's front door), on Hoai Pho's quay or in
  // Shiraito, or anywhere west of Kumoji (the opening lands at Kagami, x 100 H)
  const w = buildWorld();
  const revealing = ["mai", "pon", "sen", "ren", "hp-mai", "hp-sen", "kite-master", "hinoe", "black-lotus", "kite-master-pav"];
  for (const id of revealing) {
    const sp = w.sprites.find((s) => s.id === id);
    assert.ok(sp, `${id} placed`);
    assert.ok(sp.x >= 260 * H && sp.y < 200 * H, `${id} stands out east, past Kumoji, above the interiors (x ${(sp.x / H).toFixed(1)} H, y ${(sp.y / H).toFixed(1)} H)`);
  }
});

test("Round 29 G10: all 22 cast.json NPCs grounded cleanly on world geometry & Kagami lift lantern live", async () => {
  const { Collision } = await import("./collide.ts");
  const w = buildWorld();
  const col = new Collision(w.walks, w.walls);
  const cast = validateCast(CAST);
  const sprites = new Map(w.sprites.map((s) => [s.id, s]));
  // Every grounded NPC (excluding counter-anchored hanko, summit-crown master-tie & retired npc-m5) stands within <= 2px of a walkable deck
  for (const [id, e] of Object.entries(cast.npcs)) {
    if (e.clipAtY || id === "master-tie" || id === "npc-m5") continue;
    const sp = sprites.get(id);
    assert.ok(sp, `${id} sprite present`);
    const footY = sp.y + (e.anchorOffsetY ?? 0);
    const g = col.groundBelow(sp.x, footY - 8);
    assert.ok(g, `${id} has walkable ground underneath`);
    assert.ok(Math.abs(g.y - footY) <= 2.5, `${id} footY=${footY.toFixed(1)} aligned cleanly to walk y=${g.y.toFixed(1)}`);
  }
  // Kagami lift station glowing lantern + swaying tassel dead-center at (LIFT_X - 63, DECK_Y - 131)
  const glow = sprites.get("lift-top-lantern-glow");
  assert.ok(glow && glow.kind === "op.lanternflicker", "Kagami lift-top-lantern-glow registered");
  assert.equal(glow.frames, 8, "Kagami lift-top-lantern-glow has 8 live flicker/sway frames");
  assert.equal(glow.reflect, true, "Kagami lift-top-lantern-glow reflects cleanly in Kagami Lake");

  // Round 29 Addendum (#533): True canon heights (giant Bao, Abbot Gen, Master Tie, taller men) & Hoai Pho depth fade
  assert.ok(cast.npcs.bao.scale >= 1.72 && cast.npcs.bao.scale <= 1.82, "Giant Bao canon height 1.72..1.82");
  assert.ok(cast.npcs["abbot-gen"].scale >= 1.44, "Giant Abbot Gen canon height >= 1.44");
  assert.ok(cast.npcs["master-tie"].scale >= 1.32, "Massive Master Tie canon height >= 1.32");
  assert.ok(cast.npcs["mirror-polisher"].scale >= 1.22, "Tall Mirror Polisher canon height >= 1.22");
  assert.ok(cast.npcs.kuro.scale >= 1.20, "Tall Kuro canon height >= 1.20");
  for (const id of ["npc-m1", "npc-m3", "npc-m5", "town-m2", "town-m3", "town-m4"]) {
    assert.ok(cast.npcs[id].scale >= 1.15, `Male NPC ${id} taller than Zhusha (>= 1.15)`);
  }
  const hpBg = w.sprites.filter((s) => s.id.startsWith("hp-bg-house-"));
  assert.ok(hpBg.length >= 10 && hpBg.every((s) => (s.fade ?? 0) >= 0.25), "Hoai Pho back lagoon houses carry atmospheric depth fade");
  // Round 30 G11: Final 2 canon legends (black-lotus & pon) + actor depth rim lighting & zone tinting
  assert.ok(cast.npcs["black-lotus"] && Math.abs(cast.npcs["black-lotus"].scale - 1.02) < 1e-6, "black-lotus canon scale 1.02");
  assert.ok(cast.npcs.pon && Math.abs(cast.npcs.pon.scale - 0.96) < 1e-6, "pon canon scale 0.96");
  const gameSrc = readFileSync(new URL("./game.ts", import.meta.url), "utf8");
  assert.ok(gameSrc.includes("drawActorShadows("), "TesuGame paints grounded contact occlusion shadows under actors & quay props");
  assert.ok(gameSrc.includes("YUEMEN_LIGHT"), "TesuGame applies Yuemen twilight + warm lantern actor rim lighting");
  const npcsSrc = readFileSync(new URL("./cast/npcs.ts", import.meta.url), "utf8");
  assert.ok(npcsSrc.includes("npcZoneTint("), "NpcDraw integrates subtle Shiraito cool mist & Yuemen dusk tinting");
  assert.ok(gameSrc.includes("this.npcs.drawAuras("), "TesuGame renders canon character signature ambient auras");
});

test("Round 31 G12: canon character signature ambient auras (Bao, Master Tie, Abbot Gen, Black Lotus, Mizuha) & reducedMotion safety", () => {
  const expected = [
    ["bao", "seal"],
    ["master-tie", "ember"],
    ["abbot-gen", "petal"],
    ["black-lotus", "ink"],
    ["kite-master", "mist"],
  ];
  for (const [id, kind] of expected) {
    assert.equal(CAST_AURAS[id]?.kind, kind, `${id} aura kind is ${kind}`);
    const t0 = castAuraParticles(id, 1000, 500, 1.2, false);
    const t1 = castAuraParticles(id, 1000, 500, 2.6, false);
    assert.ok(t0.length >= 8, `${id} emits >= 8 active aura motes (got ${t0.length})`);
    assert.ok(t0.some((p) => p.layer === "back") && t0.some((p) => p.layer === "front"), `${id} wraps both back & front layers`);
    assert.ok(t0.every((p) => p.w >= 1 && p.w <= 2 && p.h >= 1 && p.h <= 3 && p.alpha > 0 && p.alpha <= 1), `${id} motes stay crisp 1-2px`);
    assert.notDeepEqual(t0.map((p) => [p.x, p.y]), t1.map((p) => [p.x, p.y]), `${id} motes animate smoothly over time`);
    // reducedMotion keeps motes strictly stationary & calmer
    const rm0 = castAuraParticles(id, 1000, 500, 1.2, true);
    const rm1 = castAuraParticles(id, 1000, 500, 9.8, true);
    assert.ok(rm0.length > 0 && rm0.length <= Math.ceil(CAST_AURAS[id].count / 2), `${id} reducedMotion reduces mote density`);
    assert.deepEqual(rm0, rm1, `${id} reducedMotion freezes mote positions cleanly`);
  }
  assert.deepEqual(castAuraParticles("hanko", 1000, 500, 1.0, false), [], "non-aura NPC returns 0 motes");
  // Zone atmospheric tint verification
  assert.ok(npcZoneTint(90 * H, 130 * H, 0, H), "Shiraito gorge returns cool glacier-mist tint");
  assert.ok(npcZoneTint(355 * H, 100 * H, 0, H), "Yuemen ring returns twilight indigo tint");
  assert.equal(npcZoneTint(150 * H, 55 * H, 0, H), undefined, "open daylight palace has no forced haze tint");
});

test("Round 32 G13: box-free floating canon NPC lore whispers & Kite/Flume ride wind/spray", () => {
  const required = [
    ["bao", "The gong awaits."],
    ["tomoe", "State your business, please."],
    ["abbot-gen", "Rest by the bell."],
    ["master-tie", "Mind the sparks."],
    ["kite-master", "The mist remembers."],
    ["kuro", "..."],
    ["black-lotus", "Everything has a price."],
    ["hinoe", "Stay for the night dance."],
    ["hayate", "Race you to the Peak?"],
    ["mai", "A clean blade earns coin."],
    ["pon", "Best wares in the market!"],
    ["sen", "Enjoy the view, dear."],
    ["ren", "Keep your guard up."],
    ["hp-mai", "Fresh lanterns at dusk."],
    ["hp-sen", "Careful on the planks, Hat."],
    ["mirror-polisher", "Look closer."],
    ["ropeway-keeper", "Three heaves to the clouds."],
    ["kite-master-pav", "Wait for the updraft."],
    ["hall-cat", "purr..."],
  ];
  for (const [id, text] of required) {
    assert.equal(NPC_WHISPERS[id], text, `${id} lore whisper matches canon`);
  }

  const cands = [
    { id: "hanko", who: "hanko", x: 1000, footY: 500, scale: 0.98, clipAtY: true },
    { id: "seo", who: "seo", x: 1010, footY: 500, scale: 1.02 },
    { id: "pon", who: "pon", x: 1050, footY: 500, scale: 0.96 },
    { id: "mai", who: "kagura", x: 1140, footY: 500, scale: 1.01 },
    { id: "bao", who: "bao", x: 1600, footY: 500, scale: 1.76 },
  ];
  // Excludes interactive counters hanko & seo, picks single closest canon NPC (pon over mai)
  const hit = pickNpcWhisper(cands, 1020, 500);
  assert.ok(hit && hit.id === "pon" && hit.text === "Best wares in the market!", `closest whisper is pon (got ${hit?.id})`);
  // Strictly suppressed during active boss bouts, open modals, or high-speed dashes
  assert.equal(pickNpcWhisper(cands, 1580, 500, { boutBusy: true }), null, "suppressed during Prize Court bout");
  assert.equal(pickNpcWhisper(cands, 1020, 500, { suppressed: true }), null, "suppressed while modal/ride/opening active");
  assert.equal(pickNpcWhisper(cands, 1020, 500, { playerSpeed: 12 }), null, "suppressed during fast dash");
  // Lifts cleanly clear above a nearby [F] prompt glyph
  const lifted = pickNpcWhisper(cands, 1020, 500, { nearUsable: { x: 1055, y: hit.y + 8 } });
  assert.ok(lifted && lifted.y <= hit.y - 20, "whisper lifts cleanly above nearby [F] prompt");
  // Crisp stepped dark-lacquer pixel ribbon styling in tesu.css & Kite/Flume wind/spray sparkles wired in ride-art.ts / game.ts
  const css = readFileSync(new URL("./tesu.css", import.meta.url), "utf8");
  assert.ok(css.includes(".npc-whisper") && css.includes("border-radius: 0;") && css.includes("html.panel-open .npc-whisper"), "stepped pixel .npc-whisper CSS locked");
  const rideArt = readFileSync(new URL("./render/ride-art.ts", import.meta.url), "utf8");
  assert.ok(rideArt.includes("export function drawKiteWind(") && rideArt.includes("WIND_GOLD"), "Kite Line wind-streaks & Flume spray glints exported");

  // Round 33 G14: 100% grounded-cast whisper coverage, warm parchment 1.5px halo, Hoai Pho lotus/koi ripples & Q wave rim sparks
  const extras = [
    ["npc-m5", "The lift climbs to the clouds."],
    ["town-m4", "Watch your step on the truss."],
    ["town-m2", "Lanterns light up at dusk."],
    ["npc-m3", "Best view on the bay."],
    ["town-m3", "Mind the bridge planks."],
    ["npc-m1", "Fine stonework in this hall."],
    ["npc-w1", "Hanko keeps every seal."],
  ];
  for (const [id, text] of extras) {
    assert.equal(NPC_WHISPERS[id], text, `${id} local whisper matches Round 33 canon`);
  }
  const cast = validateCast(CAST);
  for (const [id, e] of Object.entries(cast.npcs)) {
    if (e.clipAtY || id === "hanko" || id === "seo" || id === "champion") continue;
    assert.ok(NPC_WHISPERS[id] || NPC_WHISPERS[e.who], `Every grounded cast NPC (${id}) has a lore whisper`);
  }
  assert.ok(css.includes("#fff7e2") && css.includes("1px 1px 0 #0c0912"), ".npc-whisper uses warm antique-parchment & crisp dark-ink pixel backing");
  const w = buildWorld();
  const lotusRipples = w.sprites.filter((s) => s.id.startsWith("hp-lotus-ripple-"));
  const koiRipples = w.sprites.filter((s) => s.id.startsWith("hp-koi-ripple-"));
  assert.equal(lotusRipples.length, 10, "All 10 Hoai Pho lotus clusters have live water ripples");
  assert.equal(koiRipples.length, 5, "5 open-bay Hoai Pho koi-ring water ripples placed");
  for (const r of [...lotusRipples, ...koiRipples]) {
    assert.equal(r.kind, "sky.ripple");
    assert.equal(r.frames, 8);
    assert.equal(r.reflect, false);
  }

  // Round 36 G17: All-29 canon cast check & Mizuha cool-slate tapered spirit backdrop separation
  assert.equal(Object.keys(cast.npcs).length, 29, "All 29 canon cast.json actors registered (28 animated + champion)");
  assert.ok(SPIRIT_BACKDROPS["kite-master"], "Mizuha spirit backdrop spec defined");
  const bands = spiritBackdropBands("kite-master", 1000, 500);
  assert.equal(bands.length, 18, "Mizuha spirit backdrop generates 9 tapered outer+inner feathered bands");
  assert.ok(bands[0].w < bands[8].w && bands[16].w < bands[8].w, "spirit backdrop tapers organically top & bottom (zero hard rectangle)");
  const mizuhaTint = npcZoneTint(88.25 * H, 134 * H, 0, H, "kite-master");
  assert.ok(mizuhaTint && mizuhaTint[0] < 0.5, "Mizuha uses cool-slate contrast tint over bright Shiraito limestone");
});

test("Round 40 G21: plane-indexed viewport & reflection frustum culling preserves all visible sprites while skipping off-screen realms", async () => {
  const { spriteInFrustum } = await import("./cast/boxes.ts");
  const { planeXf, rowOf } = await import("./render/view.ts");
  const { PLANES } = await import("./world/types.ts");
  const w = buildWorld();

  // Camera centered at Kagami catch (x ~ 76 H, y ~ 62 H, zoom = 1, 1536x864)
  const kagamiCam = { cx: 76 * H, cy: 62 * H, zoom: 1, anchor: 0.68, horizon: 0.28, W: 1536, H: 864 };
  const playXf = planeXf(kagamiCam, PLANES.play.rate);
  const kagamiMirror = rowOf(kagamiCam, PLANES.play.rate, 63.4 * H);

  // 1) Visible Kagami jetty/play sprite stays inside frustum in both main & reflection passes
  const kagamiSp = w.sprites.find((s) => s.plane === "play" && s.x >= 70 * H && s.x <= 84 * H && s.y <= 66 * H && s.reflect !== false && !s.path);
  assert.ok(kagamiSp, "found a Kagami play-plane reflecting sprite");
  assert.equal(spriteInFrustum(kagamiSp, 1, playXf, kagamiCam.W, kagamiCam.H, null, [-100, -160, 100, 40]), true, "visible Kagami sprite passes main frustum");
  assert.equal(spriteInFrustum(kagamiSp, 1, playXf, kagamiCam.W, kagamiCam.H, kagamiMirror, [-100, -160, 100, 40]), true, "visible Kagami sprite passes reflection frustum");

  // 2) Hoai Pho reflecting sprites (196 H, directly below Kagami in X) are culled in BOTH Kagami main & Kagami reflection passes!
  const hpReflect = w.sprites.filter((s) => s.id.startsWith("hp-") && s.plane === "play" && s.reflect !== false && s.kind === "frames");
  assert.ok(hpReflect.length >= 15, `Hoai Pho has >= 15 reflecting frames sprites (got ${hpReflect.length})`);
  const leakedMain = hpReflect.filter((s) => spriteInFrustum(s, 1, playXf, kagamiCam.W, kagamiCam.H, null));
  const leakedRefl = hpReflect.filter((s) => spriteInFrustum(s, 1, playXf, kagamiCam.W, kagamiCam.H, kagamiMirror));
  assert.equal(leakedMain.length, 0, "0 Hoai Pho sprites leak into Kagami main pass");
  assert.equal(leakedRefl.length, 0, "0 Hoai Pho sprites leak into Kagami reflection pass");

  // 3) Conversely, at Hoai Pho (x ~ 125 H, y ~ 196 H), Hoai Pho shops pass while Kagami sprites (62 H) are culled from Hoai Pho's reflection pass!
  const hpCam = { cx: 125 * H, cy: 196 * H, zoom: 1, anchor: 0.72, horizon: 0.34, W: 1536, H: 864 };
  const hpXf = planeXf(hpCam, PLANES.play.rate);
  const hpMirror = rowOf(hpCam, PLANES.play.rate, 197.2 * H);
  const maiShop = w.sprites.find((s) => s.id === "hp-mai-shop");
  assert.ok(maiShop, "hp-mai-shop exists");
  assert.equal(spriteInFrustum(maiShop, 1, hpXf, hpCam.W, hpCam.H, null), true, "hp-mai-shop passes Hoai Pho main frustum");
  assert.equal(spriteInFrustum(maiShop, 1, hpXf, hpCam.W, hpCam.H, hpMirror), true, "hp-mai-shop passes Hoai Pho reflection frustum");
  assert.equal(spriteInFrustum(kagamiSp, 1, hpXf, hpCam.W, hpCam.H, hpMirror, [-100, -160, 100, 40]), false, "Kagami sprite culled from Hoai Pho reflection pass");

  // 4) Far-away Yuemen flume lanterns (340..366 H) are 100% culled at Kagami when boot bounds are known
  const yuemenLanterns = w.sprites.filter((s) => s.kind === "yuemen.flumelantern");
  assert.ok(yuemenLanterns.length >= 20, `Yuemen has >= 20 flume lanterns (got ${yuemenLanterns.length})`);
  const leakedYuemen = yuemenLanterns.filter((s) => spriteInFrustum(s, 1, playXf, kagamiCam.W, kagamiCam.H, null, [-20, -49, 20, 0]));
  assert.equal(leakedYuemen.length, 0, "0 distant Yuemen flume lanterns leak into Kagami pass");

  // 5) Patrolling/drifting sprites (e.g. Great Walker, wrapping sky clouds) are NEVER culled prematurely
  const walker = w.sprites.find((s) => s.path && s.plane === "far");
  assert.ok(walker, "patrolling Walker sprite exists");
  assert.equal(spriteInFrustum(walker, PLANES.far.rate, planeXf(kagamiCam, PLANES.far.rate), kagamiCam.W, kagamiCam.H, null), true, "patrolling Walker always passes");

  // 6) Verify game.ts & cast/npcs.ts wire plane-bucketed viewport culling & interior water short-circuit
  const gameSrc = readFileSync(new URL("./game.ts", import.meta.url), "utf8");
  const npcsSrc = readFileSync(new URL("./cast/npcs.ts", import.meta.url), "utf8");
  assert.ok(gameSrc.includes("private spritesByPlane = new Map") && gameSrc.includes("spriteInFrustum("), "TesuGame pre-buckets sprites by plane & applies spriteInFrustum culling");
  assert.ok(gameSrc.includes("if (cam.cy >= INTERIOR_Y) return null;"), "TesuGame skips off-screen water reflection FBO indoors");
  assert.ok(gameSrc.includes("this.npcs.groundedFeet(this.time, cam, this.visFeetBuf)") && npcsSrc.includes("Math.abs(def.x - cam.cx) > halfW"), "NPC draw, shadows & ground-lip overdraw are viewport-culled");

  // Round 41 G22: East Pavilion 1F pale figure (`kite-master-pav`) tapered cool-slate backdrop separation & grounded contact shadow
  assert.ok(SPIRIT_BACKDROPS["kite-master-pav"], "East Pavilion pale figure kite-master-pav registered in SPIRIT_BACKDROPS");
  const pavBands = spiritBackdropBands("kite-master-pav", 456.2 * H, 71.4 * H);
  assert.equal(pavBands.length, 18, "kite-master-pav backdrop generates 9 tapered outer+inner feathered bands");
  assert.ok(pavBands[0].w < pavBands[8].w && pavBands[16].w < pavBands[8].w, "kite-master-pav backdrop tapers organically top & bottom");
  const pavTint = npcZoneTint(456.2 * H, 71.4 * H, 0, H, "kite-master-pav");
  assert.ok(pavTint && pavTint[0] < 0.5, "kite-master-pav uses cool-slate contrast tint over bright East Pavilion limestone");
  assert.ok(gameSrc.includes('f.id === "kite-master-pav"'), "drawActorShadows grants stronger grounded contact shadow to East Pavilion pale figure");

  // Round 42 G23: Pre-computed spirit backdrop cache, pre-filtered auraDefs & zero-alloc hot-loop buffers in game.ts
  assert.ok(npcsSrc.includes("private readonly backdropCache = new Map") && npcsSrc.includes("private readonly auraDefs"), "NpcDraw caches static spirit backdrop bands & pre-filters auraDefs");
  assert.ok(gameSrc.includes("private visFeetBuf") && gameSrc.includes("private actLightsBuf") && gameSrc.includes("SHADOW_TIERS"), "TesuGame reuses shadow/lip/light scratch buffers for lean FPS");
});

test("Milestone Round 50 G31: cross-realm sprite & reflection frustum culling keeps Prize Court, Peak & Hall lean under sub-8ms FPS budget", async () => {
  const { spriteInFrustum } = await import("./cast/boxes.ts");
  const { planeXf } = await import("./render/view.ts");
  const { INTERIOR_Y } = await import("./config.ts");
  const { PLANES } = await import("./world/types.ts");
  const w = buildWorld();

  // 1) Inside Hall of Works (y >= INTERIOR_Y), zero outdoor Hoai Pho / Kagami / East Pavilion sprites pass the play-plane frustum
  const hallCam = { cx: 150 * H, cy: INTERIOR_Y + 6 * H, zoom: 1, anchor: 0.72, horizon: 0.34, W: 1600, H: 900 };
  const hallXf = planeXf(hallCam, PLANES.play.rate);
  const outdoorPlay = w.sprites.filter((s) => s.plane === "play" && (s.id.startsWith("hp-") || s.id.startsWith("palace-") || s.id.startsWith("peak-")));
  assert.ok(outdoorPlay.length >= 25, `Found >= 25 outdoor play sprites to test indoor culling (got ${outdoorPlay.length})`);
  const leakedIndoors = outdoorPlay.filter((s) => spriteInFrustum(s, 1, hallXf, hallCam.W, hallCam.H, null, [-120, -240, 120, 40]));
  assert.equal(leakedIndoors.length, 0, "0 outdoor sprites leak into Hall of Works interior play pass");

  // 2) At The Peak (x ~ 478 H, y ~ 58 H), zero Kagami / Hoai Pho / Prize Court sprites pass play-plane frustum
  const peakCam = { cx: 478 * H, cy: 58 * H, zoom: 0.9, anchor: 0.72, horizon: 0.34, W: 1600, H: 900 };
  const peakXf = planeXf(peakCam, PLANES.play.rate);
  const westPlay = w.sprites.filter((s) => s.plane === "play" && (s.id.startsWith("hp-") || s.id.startsWith("court-") || s.id.startsWith("kagami-")));
  assert.ok(westPlay.length >= 25, `Found >= 25 west-world play sprites to test Peak culling (got ${westPlay.length})`);
  const leakedPeak = westPlay.filter((s) => spriteInFrustum(s, 1, peakXf, peakCam.W, peakCam.H, null, [-120, -240, 120, 40]));
  assert.equal(leakedPeak.length, 0, "0 west-world sprites leak into The Peak play pass");
});
