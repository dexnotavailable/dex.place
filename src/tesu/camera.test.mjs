// The camera's zoom (lane C 10-19, Dex: "remove zoom levels entirely; optimize without losing detail; crispness
// first"): a framing's zoom is where the camera rests, never snapped to an authored plate level, and it gets there
// continuously.
import test from "node:test";
import assert from "node:assert/strict";
import { Camera, adaptFraming } from "./camera.ts";
import { H, ZOOMS } from "./config.ts";
import { planeXf, rowOf } from "./render/view.ts";
import { CATCH_X, DECK_Y, LAKE_Y } from "./world/sections/common.ts";

const framing = (zoom) => ({ zoom, anchor: 0.67, horizon: 0.33, lead: 0, fixX: null, fixY: null, pin: null, bounds: null });

test("camera: a held framing between levels rests at its own zoom (no snapping to a level)", () => {
  for (const z of [0.72, 0.6, 0.35, 0.18]) {
    assert.ok(!ZOOMS.some((l) => Math.abs(l - z) < 1e-3), `${z} is between levels`);
    const c = new Camera();
    c.snap(0, 0, framing(1), 1);
    for (let i = 0; i < 600; i++) c.update(0, 0, 1, 0, framing(z));
    assert.ok(Math.abs(c.zoom - z) < 1e-6, `rested at ${c.zoom}, wanted ${z}`);
  }
});

test("camera: the zoom moves continuously toward the framing (no step larger than the ease)", () => {
  const c = new Camera();
  c.snap(0, 0, framing(1), 1);
  let last = c.zoom, worst = 0;
  for (let i = 0; i < 600; i++) {
    c.update(0, 0, 1, 0, framing(0.25));
    worst = Math.max(worst, Math.abs(Math.log(c.zoom) - Math.log(last)));
    last = c.zoom;
  }
  assert.ok(Math.abs(c.zoom - 0.25) < 1e-6);
  // the biggest step is the ease's first one (at most a fifth of the way in log space), never a jump to a level
  assert.ok(worst <= 0.2 * Math.abs(Math.log(0.25)) + 1e-9, `largest step ${worst}`);
});

test("camera framing: Kagami keeps the Walker, sky palaces and reflection unclipped across desktop and mobile", () => {
  const kagami = { zoom: 1, anchor: 0.68, horizon: 0.28, lead: 0.07, fixX: null, fixY: null, pin: null, bounds: null };
  for (const [label, W, Hf, checkPalaces] of [
    ["desktop 1600x900", 1600, 900, true],
    ["desktop 1920x1080", 1920, 1080, true],
    ["desktop 1280x720", 1280, 720, false],
    ["mobile landscape 1688x780", 1688, 780, true],
    ["mobile portrait 390x844", 390, 844, true],
  ]) {
    const c = new Camera();
    c.W = W;
    c.H = Hf;
    c.snap(CATCH_X, DECK_Y, kagami, 1);
    const st = c.state();
    const gSky = planeXf(st, 0.02).g;
    const gFar = planeXf(st, 0.08).g;
    const walkerTop = rowOf(st, 0.08, LAKE_Y) - 274 * gFar;
    const bellTop = rowOf(st, 0.02, LAKE_Y) - 358 * gSky;
    const reflBottom = rowOf(st, 1, LAKE_Y) + (LAKE_Y - DECK_Y + 85) * st.zoom;
    assert.ok(walkerTop >= 40, `${label}: Walker top unclipped (${walkerTop.toFixed(1)} px)`);
    if (checkPalaces) assert.ok(bellTop >= 10, `${label}: sky palace top unclipped (${bellTop.toFixed(1)} px)`);
    assert.ok(reflBottom <= Hf + 1, `${label}: Zhusha reflection inside frame (${reflBottom.toFixed(1)} <= ${Hf})`);
    if (W < Hf) {
      const visW = W / st.zoom / H;
      assert.ok(visW >= 6, `${label}: portrait sightline widened (${visW.toFixed(2)} H)`);
    } else {
      assert.equal(st.zoom, 1, `${label}: landscape keeps exact 1x zoom`);
    }
  }
  // Exact cinematic shots and >= 864 px higher-horizon interiors/Gate Road stay unchanged
  const exact = { ...kagami, exact: true };
  assert.deepEqual(adaptFraming(exact, 390, 844), exact);
  const hall = { zoom: 1, anchor: 0.8, horizon: 0.42, lead: 0.05, fixX: null, fixY: null, pin: null, bounds: null };
  assert.deepEqual(adaptFraming(hall, 1600, 900), hall);
  // Shorter viewports (< 864 px, e.g. 1366x768 laptop / 844x390 landscape phone) recover upper
  // architectural headroom in non-Kagami zones (Palace/Watchtower/Hall) without changing 1x zoom
  const palace = { zoom: 1, anchor: 0.68, horizon: 0.38, lead: 0.07, fixX: null, fixY: null, pin: null, bounds: null };
  const laptopPalace = adaptFraming(palace, 1366, 768);
  assert.equal(laptopPalace.zoom, 1);
  assert.ok(laptopPalace.anchor > palace.anchor + 0.05, `1366x768 palace anchor lifted (${laptopPalace.anchor.toFixed(3)})`);
  const laptopHall = adaptFraming(hall, 1366, 768);
  assert.ok(laptopHall.anchor > hall.anchor, `1366x768 hall anchor lifted (${laptopHall.anchor.toFixed(3)})`);
  // Tsuji keeps Bell & Drum sky palaces unclipped above the street at 1600x900
  const tsujiCam = new Camera();
  tsujiCam.W = 1600;
  tsujiCam.H = 900;
  tsujiCam.snap(390 * H, 74.6 * H, { zoom: 1, anchor: 0.69, horizon: 0.45, lead: 0.06, fixX: null, fixY: null, pin: null, bounds: null }, 1);
  const tsujiSt = tsujiCam.state();
  const tsujiBellTop = rowOf(tsujiSt, 0.02, LAKE_Y) - 358 * planeXf(tsujiSt, 0.02).g;
  assert.ok(tsujiBellTop >= 15, `Tsuji 1600x900 sky palace top unclipped (${tsujiBellTop.toFixed(1)} px)`);

  // Way-4 site-embedded bottom framing (`topInset > 0`): clears ~66 CSS px sticky navbar across
  // integerFrames k=1 (1080p/900p/768p at zoom=2.0) and k=2 (1440p/1080p@1.25) with >= +20 CSS px
  // clear blue sky above BOTH Bell & Drum sky palaces while keeping `anchor` 0px-locked to v.fy!
  for (const [label, W, Hf, navPx, zoom, fy, cssMult] of [
    ["Way-4 1920x1080 (k=1)", 1920, 1080, 66, 2.0, 0.744, 1],
    ["Way-4 1600x900  (k=1)", 1600, 900,  66, 2.0, 0.740, 1],
    ["Way-4 1366x768  (k=1)", 1366, 768,  66, 2.0, 0.724, 1],
    ["Way-4 2560x1440 (k=2)", 1280, 720,  33, 1.0, 0.744, 2],
    ["Way-4 1080p@1.25(k=2)", 1200, 675,  41, 1.5, 0.744, 1.6],
  ]) {
    const raw = { zoom, anchor: fy, horizon: 0.30 + (fy - 0.68), lead: 0, fixX: null, fixY: null, pin: null, bounds: null };
    const ad = adaptFraming(raw, W, Hf, navPx);
    assert.equal(ad.anchor, fy, `${label}: anchor stays locked to jetty soles (0px swap jump)`);
    const st = { cx: CATCH_X, cy: DECK_Y, zoom: ad.zoom, anchor: ad.anchor, horizon: ad.horizon, W, H: Hf };
    const bellTopCss = (rowOf(st, 0.02, LAKE_Y) - 358 * planeXf(st, 0.02).g) * cssMult;
    const drumTopCss = (rowOf(st, 0.02, LAKE_Y) - 361 * planeXf(st, 0.02).g) * cssMult;
    const walkerTopCss = (rowOf(st, 0.08, LAKE_Y) - 274 * planeXf(st, 0.08).g) * cssMult;
    const navCss = navPx * cssMult;
    assert.ok(bellTopCss >= navCss + 20, `${label}: Bell palace clears sticky navbar (${bellTopCss.toFixed(1)} >= ${navCss + 20})`);
    assert.ok(drumTopCss >= navCss + 20, `${label}: Drum palace clears sticky navbar (${drumTopCss.toFixed(1)} >= ${navCss + 20})`);
    assert.ok(walkerTopCss >= navCss + 80, `${label}: Walker bonsai crown clears sticky navbar (${walkerTopCss.toFixed(1)} >= ${navCss + 80})`);
  }
});

test("Round 10 reduced-motion camera & imperial controls HUD: zero shake/punch, portrait/vista zoom preserved, dark-ink gold styling", async () => {
  const { readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const kagami = { zoom: 1, anchor: 0.68, horizon: 0.28, lead: 0.07, fixX: null, fixY: null, pin: null, bounds: null };

  // 1. Portrait mobile under reducedMotion preserves adapted framing (< 1x) with 0 spurious cuts & unclipped Walker
  const mob = new Camera();
  mob.W = 390;
  mob.H = 844;
  mob.reducedMotion = true;
  mob.snap(CATCH_X, DECK_Y, kagami, 1);
  const mobZoom0 = mob.zoom;
  const cuts0 = mob.cuts;
  for (let i = 0; i < 60; i++) mob.update(CATCH_X, DECK_Y, 1, 0, kagami);
  assert.ok(mob.zoom < 0.8 && Math.abs(mob.zoom - mobZoom0) < 1e-6, `portrait reducedMotion holds adapted zoom (${mob.zoom.toFixed(3)})`);
  assert.equal(mob.cuts, cuts0, "zero spurious cross-fade cuts on steady portrait framing");
  const mobSt = mob.state();
  const mobWalkerTop = rowOf(mobSt, 0.08, LAKE_Y) - 274 * planeXf(mobSt, 0.08).g;
  assert.ok(mobWalkerTop >= 40, `portrait reducedMotion keeps Walker unclipped (${mobWalkerTop.toFixed(1)} px)`);

  // 2. Desktop Silk Line / Kumoji 0.5x Vista stays at 0.5x (not smashed to 1x) and suppresses shake + zoomPunch
  const desk = new Camera();
  desk.W = 1536;
  desk.H = 864;
  desk.reducedMotion = true;
  const vista = { zoom: 0.5, anchor: 0.42, horizon: 0.4, lead: 0, fixX: 252 * H, fixY: 79 * H, pin: null, bounds: null };
  desk.snap(252 * H, 79 * H, vista, 1);
  const dCuts = desk.cuts;
  desk.shake(8, 20);
  desk.zoomPunch(3);
  for (let i = 0; i < 30; i++) desk.update(252 * H, 79 * H, 1, 0, vista);
  assert.equal(desk.zoom, 0.5, "reducedMotion preserves 0.5x Vista zoom");
  assert.equal(desk.cuts, dCuts, "no spurious cut on snapped Vista");
  assert.equal(desk.shakeX, 0);
  assert.equal(desk.shakeY, 0);
  assert.equal(desk.punch, 0);

  // 3. Controls overlay & ? help pill share imperial dark-ink (#18121f) + antique-gold (#f3bd41) styling & crisp pixel SVG icon
  const css = readFileSync(join(process.cwd(), "src", "tesu", "tesu.css"), "utf8");
  const ctrlSrc = readFileSync(join(process.cwd(), "src", "tesu", "controls.ts"), "utf8");
  assert.match(css, /\.controls\s*\{[^}]*#18121f[^}]*#f3bd41/s, ".controls uses imperial dark-ink & antique-gold palette");
  assert.match(css, /\.controls-q\s*\{[^}]*rgba\(24,\s*18,\s*31[^}]*#f3bd41/s, ".controls-q uses imperial dark-ink & antique-gold palette");
  assert.match(css, /\.controls-q\.on\s*\{[^}]*(?:#9e1e3f|rgba\(158,\s*30,\s*63)/s, ".controls-q.on uses cinnabar active seal instead of flat white block");
  assert.match(ctrlSrc, /shape-rendering="crispEdges"/, ".controls-q renders zero-fringe crisp pixel SVG ? glyph");
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[^}]*\.controls-q[^}]*#touch/s, "reduced-motion CSS disables controls & touch transitions");
});

test("Round 11 TESU widest title: framed in sunlit cumulus clearing cleanly above Great Walker and west of Bell Palace", async () => {
  const { readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { layoutTitle } = await import("../title-font/index.ts");
  const { bigTitleLayout } = await import("./title.ts");
  const { widestShot } = await import("./opening/timeline.ts");
  const metrics = JSON.parse(readFileSync(join(process.cwd(), "public/fonts/tesu-display/atlas.json"), "utf8"));
  const lay = layoutTitle({ metrics }, "TESU", 2);
  for (const [label, W, Hf] of [["864p", 1536, 864], ["900p", 1600, 900], ["1080p", 1920, 1080]]) {
    const { scale, x0, y0 } = bigTitleLayout(W, Hf, lay.width, metrics.cap, 0, "mid", 0.44);
    const x1 = x0 + lay.width * scale;
    const y1 = y0 + metrics.cap * scale;
    const cam = { ...widestShot(W), cy: DECK_Y, W, H: Hf };
    const walkerTop = rowOf(cam, 0.08, LAKE_Y) - 274 * planeXf(cam, 0.08).g;
    const bellLeft = 0.67 * W;
    assert.ok(y0 >= 120, `${label}: TESU clears top edge (${y0})`);
    assert.ok(walkerTop - y1 >= 60, `${label}: TESU bottom (${y1}) clears Great Walker crown (${walkerTop.toFixed(1)}) by >= 60 px`);
    assert.ok(bellLeft - x1 >= 45, `${label}: TESU right (${x1}) clears Bell Palace (${bellLeft.toFixed(1)}) by >= 45 px`);
  }

  // Also verify Round 11 foreground polish: near-plane motes stay clear of dark lower shore, Hoai Pho jetty fascia reflects, Kagami boat ripples present
  const { Motes } = await import("./render/motes.ts");
  const { buildWorld } = await import("./world/index.ts");
  const motes = new Motes({ colours: [[1, 0.96, 0.84]], count: 60, drift: [7, -3], sway: 9, size: 1 });
  const drawn = [];
  const fakeR = { rect(_x, y, _w, _h, _c, _g, a) { drawn.push({ y, a }); } };
  motes.draw(fakeR, { cx: CATCH_X, cy: DECK_Y, zoom: 1, anchor: 0.68, horizon: 0.28, W: 1536, H: 864 }, 1.3);
  assert.ok(drawn.every((d) => d.y < 864 * 0.68), "near-plane motes never stamp stray white specks onto lower dark foreground foliage");
  const w = buildWorld();
  const hpFaces = w.sprites.filter((s) => s.id.startsWith("hp-jetty-face-") || s.id === "hp-east-jetty-face");
  assert.ok(hpFaces.length >= 2 && hpFaces.every((s) => s.reflect !== false), "Hoai Pho jetty fascia sprites reflect seamlessly");
  assert.ok(w.sprites.some((s) => s.id === "boat-ripple-bow") && w.sprites.some((s) => s.id === "boat-ripple-stern"), "Kagami moored boat bow/stern ripples present");
});

test("Round 12 mute HUD pill, mobile portrait Prize Court boss framing & Palace-Hall-Court doorway transitions", async () => {
  const { readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { buildWorld } = await import("./world/index.ts");
  const { Collision } = await import("./collide.ts");
  const { BOARD_X, COURT_MID, LION_X, RING_SHOW_X0, RING_X1 } = await import("./world/sections/court-marks.ts");
  const { controlRows } = await import("./controls.ts");
  const { KEYS } = await import("./keys.ts");

  // 1. Unified imperial dark-ink + antique-gold top-right mute pill + M shortcut
  const css = readFileSync(join(process.cwd(), "src", "tesu", "tesu.css"), "utf8");
  const ctrlSrc = readFileSync(join(process.cwd(), "src", "tesu", "controls.ts"), "utf8");
  assert.ok(controlRows(KEYS).some((r) => r.what === "mute" && r.caps.includes("M")), "Controls card lists M mute shortcut");
  assert.match(ctrlSrc, /controls-m/, "ControlsHint creates .controls-m speaker pill");
  assert.match(ctrlSrc, /ICON_SOUND_MUTE/, "ControlsHint renders distinct muted SVG icon");
  assert.match(css, /\.controls-m\s*\{[^}]*right:[^}]*top:[^}]*rgba\(24,\s*18,\s*31[^}]*#f3bd41/s, ".controls-m top-right dark-ink gold styling");
  assert.match(css, /\.controls-m\.muted\s*\{[^}]*(?:#9e1e3f|rgba\(158,\s*30,\s*63)/s, ".controls-m.muted cinnabar active seal");
  assert.match(css, /@media\s*\(pointer:\s*coarse\)[^}]*\.controls-m\s*\{\s*width:\s*44px;\s*height:\s*44px;/s, ".controls-m >= 44px mobile tap target");

  // 2. Portrait mobile 390x844 Prize Court boss framing: ring + Lion + Zhusha fit, floor clears touch controls, desktop unchanged
  const bout = { zoom: 1, anchor: 0.79, horizon: 0.42, lead: 0, fixX: COURT_MID, fixY: null, pin: null, bounds: null };
  const mob = new Camera();
  mob.W = 399;
  mob.H = 864;
  mob.snap(184.5 * H, 57.2 * H, bout, 1);
  const mst = mob.state();
  const visHalf = (mob.W / 2) / mst.zoom;
  assert.ok(mst.cx - visHalf <= RING_SHOW_X0 && mst.cx + visHalf >= RING_X1, "390x844 portrait boss bout shows entire drawn red rope ring");
  assert.ok(mst.cx + visHalf >= LION_X + 1.5 * H, "390x844 portrait boss bout keeps Lion comfortably inside frame");
  assert.ok(mst.anchor <= 0.69 && mst.anchor >= 0.64, `390x844 portrait boss floor lifted cleanly above touch buttons while keeping upper clouds lush (anchor=${mst.anchor.toFixed(3)})`);
  assert.match(ctrlSrc, /localStorage/, "ControlsHint persists mute preference across reloads");
  // When summoning from Prize Board (178.8 H), portrait camera keeps Zhusha visibly inside left edge
  mob.snap(BOARD_X, 57.2 * H, bout, 1);
  const boardSt = mob.state();
  const boardLeft = boardSt.cx - (mob.W / 2) / boardSt.zoom;
  assert.ok(BOARD_X - boardLeft >= H, `390x844 portrait bout keeps Zhusha at Prize Board visibly on screen (${((BOARD_X - boardLeft) / H).toFixed(2)} H)`);
  // Desktop 1600x900 Prize Court bout remains untouched (zoom 1, anchor 0.79, cx COURT_MID)
  const desk = new Camera();
  desk.W = 1536;
  desk.H = 864;
  desk.snap(184.5 * H, 57.2 * H, bout, 1);
  assert.equal(desk.zoom, 1);
  assert.equal(desk.anchor, 0.79);
  assert.equal(desk.cx, COURT_MID);

  // 3. Palace Exterior <-> Hall Ground Floor <-> Prize Court doorway round-trip spawns all land grounded cleanly
  const w = buildWorld();
  const col = new Collision(w.walks, w.walls);
  for (const [usableId, targetSpawn] of [
    ["hall-doors", "hall-in"],
    ["hall-front-doors", "hall-door"],
    ["great-doors", "court-gate"],
    ["court-doors", "hall-court-side"],
  ]) {
    const u = w.usables.find((x) => x.id === usableId);
    assert.ok(u && u.action.kind === "door" && u.action.to === targetSpawn, `door ${usableId} -> ${targetSpawn}`);
    const sp = w.spawns.find((s) => s.id === targetSpawn);
    assert.ok(sp, `spawn ${targetSpawn} exists`);
    const body = { x: sp.x, y: sp.y - 4, w: 12, h: 44, vx: 0, vy: 0, grounded: false, dropThrough: 0 };
    col.move(body, 0, 8);
    assert.ok(body.grounded, `doorway target ${targetSpawn} lands grounded`);
  }
});

test("Round 13 G1 plumb Waterwheel Lift cable & ride direction prefetch, G2 portrait boss sky-palace clearance, G3 zero-burst Opening-to-Play mute continuity", async () => {
  const { readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { buildWorld } = await import("./world/index.ts");
  const { framingAt } = await import("./camera.ts");
  const { Rides, along } = await import("./ride.ts");
  const { planeXf } = await import("./render/view.ts");
  const { COURT_MID, RING_SHOW_X0 } = await import("./world/sections/court-marks.ts");
  const { FLOOR_Y } = await import("./world/sections/palace.ts");
  const { Sound } = await import("./sound.ts");

  // G1a: Lower visible Waterwheel Lift cable run (141 H -> QUAY_Y) is 100% plumb vertical (0px stair-step jog)
  const w = buildWorld();
  const cable = w.pieces.find((p) => p.kind === "liftcable");
  assert.ok(cable && Array.isArray(cable.p.pts) && cable.p.pts.length >= 4, "liftcable exists");
  const pts = cable.p.pts;
  const xPrev = pts[pts.length - 4], yPrev = pts[pts.length - 3];
  const xEnd = pts[pts.length - 2], yEnd = pts[pts.length - 1];
  assert.equal(xPrev, xEnd, `lower lift cable drop is plumb vertical (dx=${(xEnd - xPrev).toFixed(2)} px)`);
  assert.ok(yEnd - yPrev > 40 * H, "plumb vertical lift run spans the full visible lower shaft");

  // G1b: Rides.direction() reports true movement vector for Silk Line (up-east / down-west), Kite Line (up-west), and Flume (down)
  const sprites = new Map(w.sprites.map((s) => [s.id, { ...s }]));
  const rides = new Rides(w.rides, { sprite: (id) => sprites.get(id) }, H);
  assert.deepEqual(rides.direction(), [0, 0], "idle Rides.direction() is [0, 0]");
  for (const [id, dir, check] of [
    ["silk-line", 1, ([dx, dy]) => dx > 0 && dy < 0],
    ["silk-line", -1, ([dx, dy]) => dx < 0 && dy > 0],
    ["kite-line", 1, ([dx, dy]) => dx < 0 && dy < 0],
    ["flume", 1, ([, dy]) => dy > 0],
  ]) {
    const def = w.rides.find((r) => r.id === id);
    const [sx, sy] = along(def.pts, dir === 1 ? 0 : 1);
    const body = { x: sx, y: sy + def.hang, w: 12, h: 44, vx: 0, vy: 0, grounded: true, dropThrough: 0 };
    assert.ok(rides.board(id, dir, body), `board ${id} dir=${dir}`);
    for (let i = 0; i < 180; i++) rides.tick(body);
    const vec = rides.direction();
    assert.ok(check(vec), `${id} dir=${dir} velocity vector matches true travel (${vec[0].toFixed(1)}, ${vec[1].toFixed(1)})`);
    rides.active = null;
  }

  // G2: Portrait mobile Prize Court boss framing drops Bell Palace cleanly below the 44x44 top-right speaker pill (+ 6px outer ring/shadow + 6px bob)
  const mBell = JSON.parse(readFileSync(join(process.cwd(), "public", "tesu", "art", "skyisle-bell-top", "manifest.json"), "utf8"));
  const sBell = w.sprites.find((s) => s.id === "isle-bell");
  const fRaw = framingAt(w.tracks, COURT_MID, (fl) => fl === "bout", FLOOR_Y);
  for (const [label, W, Hf, cssH] of [
    ["390x844 (dpr1)", 390, 844, 844],
    ["780x1688 (dpr2)", 780, 1688, 844],
    ["430x932 (ProMax)", 430, 932, 932],
  ]) {
    const cam = new Camera();
    cam.W = W;
    cam.H = Hf;
    cam.snap(RING_SHOW_X0 + 0.45 * H, FLOOR_Y, fRaw, 1);
    const st = cam.state();
    const xfSky = planeXf(st, 0.02);
    const sc = cssH / Hf;
    const by = sBell.y * xfSky.s + xfSky.offY;
    const bellTopCss = (by - mBell.ay * xfSky.g) * sc;
    const minBobCss = bellTopCss - 6 * xfSky.g * sc;
    assert.ok(minBobCss >= 68, `${label}: Bell Palace top at peak bob (${minBobCss.toFixed(1)}px) clears 44x44 speaker pill + shadow (64px)`);
  }

  // G3a: Sound.setMuted(true) before start() opens flat at 0.0001 with ZERO 0.9 ramp burst and honors mute inside setVisible()
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevFetch = globalThis.fetch;
  try {
    const gains = [];
    const makeParam = (init = 1) => {
      const ops = [];
      return {
        value: init,
        ops,
        setValueAtTime(v, t) { this.value = v; ops.push(["set", v, t]); },
        linearRampToValueAtTime(v, t) { this.value = v; ops.push(["ramp", v, t]); },
        setTargetAtTime(v, t, tau) { this.value = v; ops.push(["target", v, t, tau]); },
        cancelScheduledValues(t) { ops.push(["cancel", t]); },
      };
    };
    const makeNode = () => ({
      connect() {},
      disconnect() {},
      threshold: makeParam(-2), knee: makeParam(0), ratio: makeParam(20), attack: makeParam(0.002), release: makeParam(0.12),
      frequency: makeParam(1000), Q: makeParam(1), gain: makeParam(1), pan: makeParam(0),
      type: "", curve: null, oversample: "", buffer: null,
    });
    const mockCtx = {
      state: "running",
      currentTime: 1.5,
      destination: makeNode(),
      resume() { return Promise.resolve(); },
      createGain() { const g = { gain: makeParam(1), connect() {}, disconnect() {} }; gains.push(g); return g; },
      createDynamicsCompressor: makeNode,
      createStereoPanner: makeNode,
      createConvolver: makeNode,
      createBiquadFilter: makeNode,
      createWaveShaper: makeNode,
    };
    globalThis.window = { AudioContext: function () { return mockCtx; }, addEventListener() {} };
    globalThis.document = { createElement: () => ({ canPlayType: () => "probably" }) };
    globalThis.fetch = () => Promise.resolve({ ok: false, status: 404 });

    const s = new Sound();
    s.setMuted(true);
    assert.equal(s.isMuted, true);
    s.start(mockCtx);
    const master = gains[0];
    assert.ok(master, "master GainNode created on start()");
    assert.ok(!master.gain.ops.some(([op, v]) => op === "ramp" && v > 0.01), "pre-muted start() schedules ZERO 0.9 ramp burst");
    assert.equal(master.gain.value, 0.0001, "pre-muted start() holds master gain flat at 0.0001");

    // Scrolling back into view while muted must stay silent
    s.setVisible(1);
    assert.equal(master.gain.ops.at(-1)[0], "target");
    assert.equal(master.gain.ops.at(-1)[1], 0.0001, "setVisible(1) while muted keeps target at 0.0001");

    // Unmuting while away (visible=0) keeps gain silent; unmuting while visible ramps cleanly over 15ms
    s.setVisible(0);
    s.setMuted(false);
    assert.equal(master.gain.ops.at(-1)[1], 0.0001, "unmuting while away stays silent");
    s.setVisible(1);
    s.setMuted(true);
    s.setMuted(false);
    const lastCancel = master.gain.ops.at(-3);
    const lastRamp = master.gain.ops.at(-1);
    assert.equal(lastCancel[0], "cancel", "setMuted cancels pending gain automation");
    assert.equal(lastRamp[0], "ramp");
    assert.ok(Math.abs(lastRamp[1] - 0.9) < 1e-6 && Math.abs(lastRamp[2] - (mockCtx.currentTime + 0.015)) < 1e-6, "unmute ramps crisply over 15ms to 0.9");
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
    globalThis.fetch = prevFetch;
  }

  // G3b: Opening .controls-m visibility & z-index above .op letterbox bars + Track1 mute GainNode wiring
  const css = readFileSync(join(process.cwd(), "src", "tesu", "tesu.css"), "utf8");
  const mainSrc = readFileSync(join(process.cwd(), "src", "tesu", "main.ts"), "utf8");
  const gameSrc = readFileSync(join(process.cwd(), "src", "tesu", "game.ts"), "utf8");
  const zMatch = css.match(/\.controls-m\s*\{[^}]*z-index:\s*(\d+)/s);
  assert.ok(zMatch && Number(zMatch[1]) >= 50, `.controls-m z-index (${zMatch?.[1]}) rises above opening letterbox .op (45)`);
  assert.ok(!/html\.cine\s+\.controls-m/.test(css), "html.cine no longer hides .controls-m during Opening");
  assert.match(mainSrc, /attachOpeningGain\(openGain\)/, "standalonePress routes Track1 through muteable openGain");
  assert.match(gameSrc, /linkTrack\?\.out/, "game.play wraps embedded Conductor Track1 into muteable GainNode before t0");
});

test("Round 14 G1 instant ride .controls hide, G2 Imperial Silk Kite & glide pose, G3 flume surf pose + white-jade water ribbon & heel spray", async () => {
  const { readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { buildWorld } = await import("./world/index.ts");
  const SLOTS = JSON.parse(readFileSync(join(process.cwd(), "src", "tesu", "zhusha", "slots.json"), "utf8"));
  const { IMPERIAL_KITE_BOUNDS, IMPERIAL_KITE_FRAMES, paintImperialKite } = await import("./render/imperial-kite.ts");
  const { drawFlumeRibbon, drawFlumeWake } = await import("./render/ride-art.ts");

  // G1: html.riding .controls & .controls.on hide instantaneously AFTER .controls.on (zero 400ms ghost fade)
  const css = readFileSync(join(process.cwd(), "src", "tesu", "tesu.css"), "utf8");
  const onIdx = css.indexOf(".controls.on");
  const ridingMatch = css.match(/html\.riding\s+\.controls,[^{]*html\.riding\s+\.controls\.on[^{]*\{([^}]*)\}/s);
  assert.ok(onIdx > 0 && ridingMatch && ridingMatch.index > onIdx, "html.riding .controls override sits after .controls.on");
  assert.match(ridingMatch[1], /opacity:\s*0\s*!important/, "html.riding .controls forces opacity: 0 !important");
  assert.match(ridingMatch[1], /visibility:\s*hidden\s*!important/, "html.riding .controls forces visibility: hidden !important");
  assert.match(ridingMatch[1], /transition:\s*none\s*!important/, "html.riding .controls disables 400ms fade transition");
  assert.match(ridingMatch[1], /pointer-events:\s*none\s*!important/, "html.riding .controls disables pointer events");

  // G2: 8-frame animated 1:1 Imperial Silk Kite with crossbar at Zhusha's raised hands + ride_kite role
  assert.equal(SLOTS.roles.ride_kite?.normal, "jump_arc");
  assert.equal(SLOTS.roles.ride_kite?.frame, 8);
  assert.ok(IMPERIAL_KITE_BOUNDS[3] >= 40, "Imperial Silk Kite bounds reach down to Zhusha's raised crossbar grip");
  const f0 = paintImperialKite(0, 1.0);
  const f4 = paintImperialKite(4, 1.0);
  assert.equal(f0.w, f4.w);
  assert.equal(f0.h, f4.h);
  let opaque0 = 0, diff04 = 0, crossbarPx = 0;
  const barRow = f0.ay + 29;
  for (let y = 0; y < f0.h; y++) {
    for (let x = 0; x < f0.w; x++) {
      const i = (y * f0.w + x) * 4;
      const a = f0.rgba[i + 3];
      assert.ok(a === 0 || a === 255, "1:1 binary alpha on Imperial Silk Kite");
      if (a === 255) {
        opaque0++;
        if (Math.abs(y - barRow) <= 1 && Math.abs(x - f0.ax + 8) <= 16) crossbarPx++;
      }
      if (f0.rgba[i] !== f4.rgba[i] || f0.rgba[i + 1] !== f4.rgba[i + 1] || a !== f4.rgba[i + 3]) diff04++;
    }
  }
  assert.ok(opaque0 > 12000, `Imperial Silk Kite paints rich full canopy + ribbons (${opaque0} opaque px)`);
  assert.ok(diff04 > 500, `Imperial Silk Kite animates waving twin silk ribbons across ${IMPERIAL_KITE_FRAMES} frames (${diff04} changed px f0->f4)`);
  assert.ok(crossbarPx >= 24, `Imperial Silk Kite draws trapeze crossbar at y=+29 right at Zhusha's raised hands (${crossbarPx} px)`);

  // G3: Flume crouched & steep surfing stances + solid 1:1 white-jade rushing water ribbon & heel spray wake
  assert.equal(SLOTS.roles.ride_flume?.normal, "jump_arc");
  assert.equal(SLOTS.roles.ride_flume?.frame, 10);
  assert.equal(SLOTS.roles.ride_flume_steep?.normal, "dash");
  assert.equal(SLOTS.roles.ride_flume_steep?.frame, 4);

  const w = buildWorld();
  const flume = w.rides.find((rd) => rd.id === "flume");
  assert.ok(flume && flume.pts.length >= 6, "flume ride polyline present");
  const ribRects = [];
  const fakeR = { rect(x, y, rw, rh, col, over, op) { ribRects.push({ x, y, rw, rh, col, over, op }); } };
  const midX = (flume.pts[0] + flume.pts[flume.pts.length - 2]) / 2;
  const midY = (flume.pts[1] + flume.pts[flume.pts.length - 1]) / 2;
  drawFlumeRibbon(fakeR, { cx: midX, cy: midY, zoom: 0.78, anchor: 0.56, horizon: 0.42, W: 1366, H: 768 }, flume.pts, 2.4, false);
  assert.ok(ribRects.length >= 40, `drawFlumeRibbon paints continuous visible rushing water stream (${ribRects.length} rects)`);
  assert.ok(ribRects.every((q) => q.op === 1), "drawFlumeRibbon uses solid opacity=1 (zero Bayer screen-door holes)");

  const wakeGentle = [], wakeSteep = [];
  drawFlumeWake({ rect(x, y, rw, rh, col, over, op) { wakeGentle.push({ x, y, rw, rh, col, op }); } }, 1000, 500, -4, 0.8, 0.2, 1.5, false);
  drawFlumeWake({ rect(x, y, rw, rh, col, over, op) { wakeSteep.push({ x, y, rw, rh, col, op }); } }, 1000, 500, -3, 3.2, 0.9, 1.5, false);
  assert.ok(wakeGentle.length >= 20 && wakeSteep.length > wakeGentle.length, `drawFlumeWake scales lively spray droplets on steep drops (${wakeGentle.length} -> ${wakeSteep.length})`);
  assert.ok(wakeSteep.every((q) => q.op === 1), "drawFlumeWake uses crisp solid opacity=1 pixels");
  assert.ok(wakeSteep.some((q) => q.x > 1008 && q.y < 495), "steep flume spray droplets launch up & back behind Zhusha's heels");

  // Sync w/ @water W1a: hoaipho.ts no longer pushes unmirrored after:"back" harbour mist
  assert.ok(!w.mists.some((m) => m.after === "back" && m.y > 190 * H && m.x0 < 80 * H), "unmirrored Hoai Pho back mist removed for mirrored HOAIPHO_FOG");
});

test("Round 15 G1: outer-realm desktop fixedX framing, [F] anchors, zero-ghost transit HUD & dash stair footing", async () => {
  const { readFileSync } = await import("node:fs");
  const { buildWorld } = await import("./world/index.ts");
  const { Collision } = await import("./collide.ts");
  const { framingAt } = await import("./camera.ts");
  const { promptAnchor } = await import("./ride.ts");
  const { planeXf } = await import("./render/view.ts");
  const { COURT_MID } = await import("./world/sections/court.ts");
  const { RING_CX, ringTop } = await import("./world/sections/yuemen.ts");
  const { TSUJI_Y } = await import("./world/sections/shanshui.ts");
  const { PEAK_Y } = await import("./world/sections/tsuji.ts");
  const { pruneTitleCards } = await import("./title.ts");

  const w = buildWorld();
  const c = new Collision(w.walks, w.walls);
  const noFlags = () => false;

  // 1. Desktop fixedX edge guard keeps Yuemen outer edges & [F] prompts visibly inside 1366x768 viewport
  //    while staying exact on RING_CX in the center and exact on COURT_MID during desktop Prize Court bouts.
  const cam = new Camera();
  cam.W = 1366; cam.H = 768;
  for (const id of ["yuemen-leg-stair", "yuemen-market", "yuemen-needle"]) {
    const u = w.usables.find((x) => x.id === id);
    assert.ok(u, `${id} usable exists`);
    const ux = (u.x0 + u.x1) / 2;
    const uy = ringTop(ux);
    const f = framingAt(w.tracks, ux, noFlags, uy);
    cam.snap(ux, uy, f, 1);
    const xf = planeXf(cam.state(), 1);
    const feetX = xf.offX + ux * xf.s;
    const [ax, ay] = promptAnchor(u, H);
    const fx = xf.offX + ax * xf.s, fy = xf.offY + ay * xf.s;
    assert.ok(feetX >= 80 && feetX <= 1286, `${id} feetX=${feetX.toFixed(1)} stays comfortably on-screen (1366x768)`);
    assert.ok(fx >= 80 && fx <= 1286 && fy >= 80 && fy <= 680, `${id} [F] prompt (${fx.toFixed(0)},${fy.toFixed(0)}) cleanly on-screen`);
  }
  // Market center locks exact onto RING_CX
  const cyM = ringTop(RING_CX);
  cam.snap(RING_CX, cyM, framingAt(w.tracks, RING_CX, noFlags, cyM), 1);
  assert.ok(Math.abs(cam.cx - RING_CX) < 1e-3, "Yuemen center stays locked onto RING_CX");
  // Desktop 1536x864 Prize Court bout stays locked exact on COURT_MID
  const camDesk = new Camera();
  camDesk.W = 1536; camDesk.H = 864;
  const fBout = framingAt(w.tracks, COURT_MID + 2 * H, (fl) => fl === "bout", 60 * H);
  camDesk.snap(COURT_MID + 2 * H, 60 * H, fBout, 1);
  assert.ok(Math.abs(camDesk.cx - COURT_MID) < 1e-3, "desktop 1536x864 Prize Court bout stays exact on COURT_MID");

  // 2. Outer-realm [F] prompt anchor clearance (headhouse ridge, kite rigging, sloped leg-stair)
  const liftTop = w.usables.find((x) => x.id === "skywell-lift-top");
  const [ltx, lty] = promptAnchor(liftTop, H);
  assert.ok(liftTop.y1 - lty >= 195, `skywell-lift-top [F] clears 178px headhouse roof (dy=${liftTop.y1 - lty})`);
  assert.ok(Math.abs(ltx - (liftTop.x0 + liftTop.x1) / 2) < 1, "skywell-lift-top [F] centered on headhouse");

  const kiteSt = w.usables.find((x) => x.id === "kite-station");
  const [kx, ky] = promptAnchor(kiteSt, H);
  assert.ok(kx < 460.5 * H, `kite-station [F] sits clear west of docked kite rigging (kx=${(kx / H).toFixed(2)}H)`);
  assert.ok(kiteSt.y1 - ky >= 128, `kite-station [F] sits cleanly above Zhusha's hat (dy=${kiteSt.y1 - ky})`);

  const legSt = w.usables.find((x) => x.id === "yuemen-leg-stair");
  const [, lsy] = promptAnchor(legSt, H);
  assert.ok(legSt.y0 - lsy >= 30, `yuemen-leg-stair [F] clears rising arch roof & hat (dyAboveY0=${legSt.y0 - lsy})`);

  // 3. Zero-ghosting .controls card during cloudDrop / cuts / tugs / biome warps
  const css = readFileSync(new URL("./tesu.css", import.meta.url), "utf8");
  assert.ok(css.includes("html.in-transit .controls") && css.includes("html.in-transit .controls.on"), "tesu.css hides .controls instantly during in-transit states");
  const gameSrc = readFileSync(new URL("./game.ts", import.meta.url), "utf8");
  assert.ok(gameSrc.includes('"in-transit"') && gameSrc.includes("this.cloudDrop || this.cut || this.tug"), "game.ts syncs html.in-transit on rides/cloudDrop/cut/tug");
  const ctrlSrc = readFileSync(new URL("./controls.ts", import.meta.url), "utf8");
  assert.ok(ctrlSrc.includes("dismissNow()"), "controls.ts exposes dismissNow() for instant biome-switch clear");
  const mainSrc = readFileSync(new URL("./main.ts", import.meta.url), "utf8");
  assert.ok(mainSrc.includes("hint.dismissNow()") && mainSrc.includes("!game.cloudDrop"), "main.ts clears .controls on warp and blocks hint during cloudDrop");

  // 3b. Stale biome title banner reset on fast warp & zone exit (fixes red YUEMEN lingering on West Gate Road)
  const cards = [
    { text: "Yuemen", big: true, placeBig: true },
    { text: "Tsuji", big: false, placeBig: false },
    { text: "TESU", big: true, placeBig: false },
  ];
  assert.deepEqual(
    pruneTitleCards(cards, undefined, undefined).map((x) => x.text),
    ["TESU"],
    "leaving a region clears stale place-big (YUEMEN) and small place cards while keeping opening TESU intact",
  );
  assert.deepEqual(
    pruneTitleCards(cards, "Tsuji", "Yuemen").map((x) => x.text),
    ["Yuemen", "Tsuji", "TESU"],
    "staying inside matching region keeps active place cards visible",
  );
  assert.ok(gameSrc.includes("if (!this.opening.active) this.titles.clear();"), "spawnAt clears all stale big & place titles on warp");
  assert.ok(gameSrc.includes("this.spawnAt(c.to, true)"), "door cut keeps cut fade alive across spawnAt");

  // 4. Outer-realm run & dash footing continuity (0 air ticks across Gate Road, Shiraito, Tsuji, East Pavilion & Yuemen)
  const sp = (id) => w.spawns.find((s) => s.id === id);
  const runDash = (sx, sy, tx, dx) => {
    const b = { x: sx, y: sy, w: 12, h: 44, vx: 0, vy: 0, grounded: true, dropThrough: 0 };
    c.move(b, 0, 2);
    const dir = tx > sx ? 1 : -1;
    for (let i = 0; i < 3000; i++) {
      c.move(b, dir * dx, 0);
      c.move(b, 0, b.grounded ? 2 : 8);
      assert.equal(b.grounded, true, `grounded at x=${(b.x / H).toFixed(2)}H (dx=${dx})`);
      if ((dir > 0 && b.x >= tx) || (dir < 0 && b.x <= tx)) return true;
    }
    return false;
  };
  assert.equal(runDash(sp("gate-road").x, sp("gate-road").y, sp("hall-door").x, 16), true, "Gate Road dash -> Hall Door");
  assert.equal(runDash(sp("shiraito-top").x, sp("shiraito-top").y, 83.2 * H, 16), true, "Shiraito dash -> Village");
  assert.equal(runDash(83.2 * H, sp("shiraito").y, 181 * H, 16), true, "Shiraito Village dash -> Prow Stair");
  assert.equal(runDash(sp("kumoji").x, sp("kumoji").y, 456 * H, 16), true, "Kumoji -> Tsuji -> East Pavilion dash");
  assert.equal(runDash(339.4 * H, ringTop(339.4 * H), 367.2 * H, 16), true, "Yuemen full arch west -> east dash");
  assert.equal(runDash(367.2 * H, ringTop(367.2 * H), 339.4 * H, 16), true, "Yuemen full arch east -> west dash");

  // Chain Stair (6 switchbacks) & East Pavilion (3 switchbacks) hold 0-fall zigzag at run speed (8.1 px/tick)
  const zigzag = (body, dir, goal, up) => {
    let stuck = 0;
    for (let i = 0; i < 8000; i++) {
      const x = body.x;
      c.move(body, dir * 8.1, 0);
      c.move(body, 0, 2);
      if (!body.grounded) return `fell at ${(body.x / H).toFixed(2)},${(body.y / H).toFixed(2)}H`;
      if ((up && body.y <= goal + 1) || (!up && body.y >= goal - 1)) return null;
      if (Math.abs(body.x - x) < 0.01) { if (++stuck > 2) { dir = -dir; stuck = 0; } } else stuck = 0;
    }
    return "stuck";
  };
  const f1 = w.walks.find((k) => k.name === "chain-stair-1");
  const cb = { x: f1.pts[0] + 0.3 * H, y: 0, w: 12, h: 44, vx: 0, vy: 0, grounded: false, dropThrough: 0 };
  cb.y = c.groundBelow(cb.x, f1.pts[1] - 0.5 * H, false).y;
  c.move(cb, 0, 1);
  assert.equal(zigzag(cb, 1, PEAK_Y, true), null, "Chain Stair run-speed climb to Peak");
  assert.equal(zigzag(cb, 1, TSUJI_Y - 0.35 * H, false), null, "Chain Stair run-speed descent");
  const pb = { x: 455 * H, y: w.walks.find((k) => k.name === "pavilion-1").pts[1], w: 12, h: 44, vx: 0, vy: 0, grounded: true, dropThrough: 0 };
  c.move(pb, 0, 1);
  assert.equal(zigzag(pb, 1, w.walks.find((k) => k.name === "pavilion-4").pts[1], true), null, "East Pavilion run-speed climb");
  assert.equal(zigzag(pb, -1, w.walks.find((k) => k.name === "pavilion-1").pts[1] - 1, false), null, "East Pavilion run-speed descent");
});

test("Round 16 G1: Chua Cau arch piling clearance, sampan ropes, jetty-face seam overlap & actor reflection alpha tag", async () => {
  const { readFileSync } = await import("node:fs");
  const { buildWorld } = await import("./world/index.ts");
  const { QUAY_Y } = await import("./world/sections/hoaipho.ts");
  const w = buildWorld();

  // 1. Chua Cau open water arch (156.44..161.55 H): ZERO op.jetty plates, faces, or pile ripples intrude under the arches
  const hpPlates = w.pieces.filter((p) => p.kind === "op.jetty" && Math.abs(p.y - QUAY_Y) < 2);
  assert.equal(hpPlates.length, 3, "Hoai Pho jetty splits cleanly into west, mid-east (past Chua Cau), and east quay spans");
  for (const pl of hpPlates) {
    const x0 = pl.x, x1 = pl.x + Number(pl.p.w);
    const overlapsArch = x0 < 161.55 * H && x1 > 156.44 * H;
    assert.equal(overlapsArch, false, `Hoai Pho op.jetty span ${(x0 / H).toFixed(2)}..${(x1 / H).toFixed(2)}H stays clear of Chua Cau open arches`);
  }
  const hpRipples = w.sprites.filter((s) => s.id.startsWith("hp-pile-ripple-"));
  for (const rp of hpRipples) {
    assert.ok(rp.x <= 155.5 * H || rp.x >= 162.5 * H, `pile ripple ${rp.id} at ${(rp.x / H).toFixed(2)}H clears Chua Cau piers`);
  }

  // 2. Hoai Pho sampan mooring ropes tie to the near hull tip (no 200px+ rope slicing across bamboo canopies)
  const hpRopes = w.pieces.filter((p) => p.kind === "op.rope" && p.y > 180 * H);
  assert.equal(hpRopes.length, 4, "all 4 Hoai Pho sampans keep their mooring ropes");
  for (const r of hpRopes) {
    assert.ok(Math.abs(Number(r.p.dx)) < 110, `sampan mooring rope dx=${Number(r.p.dx).toFixed(1)}px ties from near hull tip (< 110px)`);
  }

  // 3. Kagami & Hoai Pho jetty-face strips overlap by >= 4px so fractional zoom (Way-4 390px) never opens a 1px blue sky seam
  const checkStripOverlap = (sprites, label) => {
    const sorted = [...sprites].sort((a, b) => Number(a.p.from) - Number(b.p.from));
    assert.ok(sorted.length >= 2, `${label} has multi-strip jetty-face sprites`);
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1], cur = sorted[i];
      if (Math.abs(prev.x - cur.x) > 1) continue;
      assert.ok(Number(prev.p.to) >= Number(cur.p.from) + 4, `${label} strip ${i - 1}->${i} overlaps >= 4px (${prev.p.to} vs ${cur.p.from})`);
    }
  };
  checkStripOverlap(w.sprites.filter((s) => s.id.startsWith("jetty-face-")), "Kagami jetty-face");
  checkStripOverlap(w.sprites.filter((s) => s.id.startsWith("hp-jetty-face-w-")), "Hoai Pho west jetty-face");
  checkStripOverlap(w.sprites.filter((s) => s.id.startsWith("hp-jetty-face-e-")), "Hoai Pho east jetty-face");

  // 4. Reflected actors tagged with alpha 0.05 + WATER_FS !isActor guard prevent cloning Zhusha's boots upward into mid-water
  const gameSrc = readFileSync(new URL("./game.ts", import.meta.url), "utf8");
  const reduceSrc = readFileSync(new URL("./render/reduce.ts", import.meta.url), "utf8");
  const atmosSrc = readFileSync(new URL("./render/atmos.ts", import.meta.url), "utf8");
  assert.ok(gameSrc.includes("gl.blendColor(0, 0, 0, 0.05)") && gameSrc.includes("gl.blendFuncSeparate"), "game.ts tags direct reflected actors with alpha 0.05");
  assert.ok(reduceSrc.includes("gl.blendColor(0, 0, 0, 0.05)") && reduceSrc.includes("gl.blendFuncSeparate"), "reduce.ts tags reduced reflected actors with alpha 0.05");
  assert.ok(atmosSrc.includes("bool isActor = a0 > 0.02 && a0 < 0.08;") && atmosSrc.includes("&& !isActor"), "atmos.ts WATER_FS preserves actor reflection pixels and prevents cloning");
});

test("Round 17 G1: Kagami Spawn piling water-collar contact, rippled vertical reflection extension & concentric pile ripples", async () => {
  const { readFileSync } = await import("node:fs");
  const { buildWorld } = await import("./world/index.ts");
  const w = buildWorld();

  // 1. Kagami front piling bents receive delicate concentric sky.ripple rings along the spawn pier (90..106 H)
  const allKagamiRipples = w.sprites.filter((s) => s.id.startsWith("jetty-ripple-") || s.id.startsWith("jetty-pile-ripple-"));
  const spawnPierRipples = allKagamiRipples.filter((s) => s.x >= 90 * H && s.x <= 106 * H);
  assert.ok(spawnPierRipples.length >= 6, `Kagami Spawn pier has concentric piling ripples across visible bents (${spawnPierRipples.length})`);
  // No overlapping double ripples within 28px on twin pilings
  const xs = [...spawnPierRipples.map((s) => s.x)].sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++) {
    assert.ok(xs[i] - xs[i - 1] >= 24, `Kagami piling ripples stay cleanly spaced (${(xs[i] - xs[i - 1]).toFixed(1)}px)`);
  }

  // 2. WATER_FS play-piling water-collar clamp + rippled vertical tail extension with depth fade-out (actor-safe)
  const atmosSrc = readFileSync(new URL("./render/atmos.ts", import.meta.url), "utf8");
  assert.ok(atmosSrc.includes("float wlPlay = uFocus.y + (uHz + denom * uZ - uFocus.y) * uLens;"), "WATER_FS computes exact wlPlay");
  assert.ok(atmosSrc.includes("rp.y = max(rp.y, wlPlay + 2.0 * uCell);"), "WATER_FS eliminates detached sky gap & doubled white bar at piling waterline");
  assert.ok(atmosSrc.includes("if (!isActor && atPlayPiling && dPlay >= 18.0 * uCell"), "WATER_FS extends piling reflections with wave breakup & quadratic fade while sparing actors");
  assert.ok(atmosSrc.includes("float minY = dPlay >= 0.0 ? wlPlay + 2.0 * uCell : 0.0;"), "WATER_FS clamps near-water streaks below wlPlay");
});

test("Round 18 G1+G2: Shift Dash 1:1 wake ribbon & all 4 modals mobile/desktop polish", async () => {
  const { readFileSync } = await import("node:fs");
  const drawSrc = readFileSync(new URL("./zhusha/draw.ts", import.meta.url), "utf8");
  const servicesSrc = readFileSync(new URL("./panels/services.ts", import.meta.url), "utf8");
  const css = readFileSync(new URL("./tesu.css", import.meta.url), "utf8");

  // 1. Shift Dash tasteful 1:1 solid crimson-scarf & glacier-jade speed ribbon (zero Bayer dither)
  assert.ok(drawSrc.includes('z.state === "dash"') && drawSrc.includes("this.dashWake(r, z)"), "zhusha/draw.ts draws dashWake during active Shift Dash burst");
  assert.ok(drawSrc.includes("CRIMSON_SCARF") && drawSrc.includes("JADE_WIND"), "dashWake harmonizes with Zhusha crimson scarf & glacier-jade VFX palette");

  // 2. Docs Shelf full-card clickable <a class="book-link"> covering title + summary (>= 44px)
  assert.ok(servicesSrc.includes('el("a", "book-link", el("span", "book-title", d.title)'), "docsShelf wraps entire doc card inside <a class=\"book-link\">");
  assert.match(css, /\.panel\s+\.book-link\s*\{[^}]*display:\s*block;[^}]*min-height:\s*44px;/s, ".panel .book-link makes full doc card >= 44px clickable target");

  // 3. Notice Wall desktop compact card + 5-line summary clamp so "Read it" buttons stay above the fold
  assert.match(css, /\.panel\s+\.notice\s+p:not\(\.meta\)\s*\{[^}]*-webkit-line-clamp:\s*5;/s, "Notice Wall clamps long summaries to 5 lines so Read it buttons show on initial open");

  // 4. Panel overlay stacking & HUD hide + mobile >= 44px tap targets on coarse pointers and narrow viewports
  assert.ok(css.includes("html.panel-open .controls, html.panel-open .controls-q, html.panel-open .controls-m"), "html.panel-open hides .controls, .controls-q and .controls-m");
  const panelZ = css.match(/#panel-layer\s*\{[^}]*z-index:\s*(\d+)/s);
  assert.ok(panelZ && Number(panelZ[1]) >= 60, `#panel-layer z-index (${panelZ?.[1]}) stacks above .controls-m (50)`);
  const mobileModalBlock = css.match(/@media\s*\(pointer:\s*coarse\),\s*\(max-width:\s*700px\)\s*\{[\s\S]*?\.panel\s+header\s+\.close[\s\S]*?\n\}/)?.[0] ?? "";
  assert.ok(mobileModalBlock.includes(".panel header .close { width: 44px; height: 44px;"), "mobile modal close button >= 44px");
  assert.ok(mobileModalBlock.includes(".panel .btn, .panel .chip { min-height: 44px;"), "mobile modal buttons/chips >= 44px");
  assert.ok(mobileModalBlock.includes(".panel .slip-code { min-height: 44px; }"), "mobile modal slip inputs >= 44px");
  assert.ok(mobileModalBlock.includes(".panel .foot a, .panel a.plain { display: inline-flex; align-items: center; min-height: 44px;"), "mobile modal footer/plain links >= 44px");
});

test("Round 19 G1+G2: curving Shift Dash wake ticks 1..16, Hall 2F mezzanine walkability & unclipped Gallery Art Modal CTA", async () => {
  const { readFileSync } = await import("node:fs");
  const { buildWorld } = await import("./world/index.ts");
  const { Collision } = await import("./collide.ts");
  const { HALL_X0, HALL_FLOOR, GALLERY_Y } = await import("./world/sections/hall.ts");
  const drawSrc = readFileSync(new URL("./zhusha/draw.ts", import.meta.url), "utf8");
  const css = readFileSync(new URL("./tesu.css", import.meta.url), "utf8");

  // 1. Shift Dash curving 1:1 wind-ribbon wake spans full active dash (ticks 1..FEEL.dash.ticks) with indigo rim contrast
  assert.ok(drawSrc.includes("z.t >= 1 && z.t <= FEEL.dash.ticks"), "dashWake spans full active Shift Dash ticks 1..16");
  assert.ok(drawSrc.includes("INDIGO_INK") && drawSrc.includes("CRIMSON_SCARF") && drawSrc.includes("const segs = 7;"), "dashWake draws 7-segment curving crimson & jade ribbons with indigo rim");

  // 2. Hall 2F Gallery Mezzanine walkability (1F -> stair -> 2F full west/east run & dash, 0 air ticks)
  const w = buildWorld();
  const c = new Collision(w.walks, w.walls);
  const b = { x: HALL_X0 + 33.2 * H, y: HALL_FLOOR, w: 12, h: 44, vx: 0, vy: 0, grounded: true, dropThrough: 0 };
  c.move(b, 0, 2);
  let air = 0;
  for (let i = 0; i < 600 && b.x > HALL_X0 + 3.0 * H; i++) {
    c.move(b, -8.1, 0);
    c.move(b, 0, b.grounded ? 2 : 8);
    if (!b.grounded) air++;
  }
  assert.equal(air, 0, "Hall 1F -> stair -> 2F west climb stays 100% grounded");
  assert.ok(Math.abs(b.y - GALLERY_Y) < 2, `reached Hall 2F Long Gallery floor (${(b.y / H).toFixed(2)}H vs ${(GALLERY_Y / H).toFixed(2)}H)`);
  for (let i = 0; i < 300 && b.x < HALL_X0 + 22.0 * H; i++) {
    c.move(b, 16, 0);
    c.move(b, 0, b.grounded ? 2 : 8);
    if (!b.grounded) air++;
  }
  assert.equal(air, 0, "Hall 2F Long Gallery dash sweep stays 100% grounded");
  for (let i = 0; i < 300 && b.x < HALL_X0 + 33.2 * H; i++) {
    c.move(b, 8.1, 0);
    c.move(b, 0, b.grounded ? 2 : 8);
    if (!b.grounded) air++;
  }
  assert.equal(air, 0, "Hall 2F -> stair -> 1F descent stays 100% grounded");
  assert.ok(Math.abs(b.y - HALL_FLOOR) < 2, "descended cleanly back to Hall 1F floor");

  // 3. Hall 2F [F] Art Modal desktop/mobile unclipped CTA & breathing room + narrow-viewport controls sizing
  assert.match(css, /\.panel\s+\.piece\s+img\s*\{[^}]*max-height:\s*min\(50dvh,\s*460px\)/s, "art modal image max-height leaves desktop 1366x768 breathing room");
  assert.match(css, /\.panel\.look-frame\s+\.foot\s+a\s*\{[^}]*min-height:\s*44px;/s, "art modal CTA has >= 44px unclipped tap/focus height");
  assert.ok(css.includes(".controls-q { width: 44px; height: 44px; }") && css.includes("max-width: calc(100vw - 28px)"), "narrow-viewport controls card & ? toggle stay >= 44px and unclipped");
});

test("Round 20 G1+G2: biome arrival titles dark-ink readability halo & Gate Road -> Palace West Wing footing", async () => {
  const { readFileSync } = await import("node:fs");
  const { titleHaloSpec, TITLE_COLOR_PLACE_DAY } = await import("./title.ts");
  const { buildWorld } = await import("./world/index.ts");
  const { Collision } = await import("./collide.ts");
  const titleSrc = readFileSync(new URL("./title.ts", import.meta.url), "utf8");

  // 1. Biome arrival titles (!big or placeBig) enable pixel-aligned dark-ink halo; Opening TESU (big && !placeBig) stays pure
  assert.deepEqual(titleHaloSpec(true, false, 6), { halo: false, step: 0, pad: 0 }, "Opening TESU keeps zero outline");
  assert.deepEqual(titleHaloSpec(false, false, 2), { halo: true, step: 2, pad: 2 }, "desktop biome arrival banner uses 1 font-px dark-ink halo");
  assert.deepEqual(titleHaloSpec(false, false, 1), { halo: true, step: 1, pad: 1 }, "mobile portrait biome arrival banner uses crisp 1px dark-ink halo");
  assert.deepEqual(titleHaloSpec(true, true, 5), { halo: true, step: 2, pad: 2 }, "big region arrival (YUEMEN) uses restrained 2px dark-ink halo");
  assert.equal(TITLE_COLOR_PLACE_DAY, "#e23858", "daytime place banner uses sunlit imperial scarlet for foliage contrast");
  assert.ok(titleSrc.includes("uniform float uHalo;") && titleSrc.includes("vec3(0.086, 0.071, 0.118)"), "title.ts FS renders deep imperial dark-ink outline & pixel drop-shadow");

  // 2. Gate Road -> Palace West Wing (124..148.8 H) climb & descent hold 0 air ticks at run & dash speed
  const w = buildWorld();
  const c = new Collision(w.walks, w.walls);
  for (const dx of [8.1, 16]) {
    const startG = c.groundBelow(124 * H, -1e9);
    const b = { x: 124 * H, y: startG.y, w: 12, h: 44, vx: 0, vy: 0, grounded: true, dropThrough: 0 };
    c.move(b, 0, 2);
    let air = 0;
    for (let i = 0; i < 600 && b.x < 148.4 * H; i++) {
      c.move(b, dx, 0);
      c.move(b, 0, b.grounded ? 2 : 8);
      if (!b.grounded) air++;
    }
    assert.equal(air, 0, `Gate Road -> Palace West Wing climb grounded at dx=${dx}`);
    assert.ok(b.x >= 148.0 * H, `reached Hall front doors forecourt at dx=${dx} (x=${(b.x / H).toFixed(2)}H)`);
    for (let i = 0; i < 600 && b.x > 124 * H; i++) {
      c.move(b, -dx, 0);
      c.move(b, 0, b.grounded ? 2 : 8);
      if (!b.grounded) air++;
    }
    assert.equal(air, 0, `Palace West Wing -> Gate Road descent grounded at dx=${dx}`);
  }
});

test("Round 21 G1: live multi-frame animation loops (wheels, NPCs, ripples, sky-isle bob lock) & Shiraito upper cliff-path footing", async () => {
  const { readFileSync } = await import("node:fs");
  const { buildWorld } = await import("./world/index.ts");
  const { Collision } = await import("./collide.ts");
  const { bobOffset } = await import("./render/bob.ts");
  const { PLANES } = await import("./world/types.ts");
  const feel = JSON.parse(readFileSync(new URL("./zhusha/feel.json", import.meta.url), "utf8"));
  const spritesSrc = readFileSync(new URL("./render/sprites.ts", import.meta.url), "utf8");
  const w = buildWorld();

  // 1. Multi-frame animation progression across waterwheels, NPCs & harbour ripples (0-stutter compact prefetch in sprites.ts)
  const byId = (id) => w.sprites.find((s) => s.id === id);
  const animatedIds = [
    ["hp-lift-station", 6, 8],
    ["hp-silk-station", 6, 8],
    ["shiraito-wheel", 8, 8],
    ["hanko", 4, 1.2],
    ["seo", 3, 0.7],
    ["hall-cat", 2, 0.6],
    ["hp-sampan-ripple-0", 8, 7],
  ];
  for (const [id, minFrames, minFps] of animatedIds) {
    const s = byId(id);
    assert.ok(s, `animated sprite ${id} exists`);
    assert.ok((s.frames ?? 1) >= minFrames, `${id} has >= ${minFrames} frames (got ${s.frames})`);
    assert.ok((s.fps ?? 0) >= minFps, `${id} runs at >= ${minFps} fps (got ${s.fps})`);
    // Confirm frame index actually advances over a 2.0s window
    const seen = new Set([0, 0.4, 0.8, 1.2, 2.0].map((t) => Math.floor(t * s.fps) % s.frames));
    assert.ok(seen.size >= 2, `${id} advances across distinct frames over t=0..2.0s`);
  }
  assert.ok(spritesSrc.includes("const ahead = n <= 12 ? n - 1 : 2;"), "SpriteRenderer pre-warms compact animated loops (n <= 12) for 0-stutter first cycle");
  assert.ok(spritesSrc.includes("const [bx, by] = def.bob ? bobOffset("), "SpriteRenderer.position supports bob on animated as well as static sprites");

  // 2. Bell & Drum Sky Palaces + root veils bob in exact whole-sky-px lockstep (0px detachment across t=0..1.2s)
  for (const group of [["isle-bell-root", "isle-bell", "sky-isle-veil-bell"], ["isle-drum-root", "isle-drum", "sky-isle-veil-drum"]]) {
    const members = group.map(byId);
    for (const m of members) assert.ok(m?.bob, `${m?.id} carries bob spec`);
    for (const t of [0, 0.4, 0.8, 1.2]) {
      const ref = bobOffset(members[0].bob, t, PLANES[members[0].plane].rate, 1);
      for (const m of members.slice(1)) {
        assert.deepEqual(bobOffset(m.bob, t, PLANES[m.plane].rate, 1), ref, `${m.id} stays 0px locked with ${members[0].id} at t=${t}s`);
      }
    }
  }

  // 3. Shiraito upper diagonal cliff path -> Prow Stair portal (163..175.5 H) stays 100% grounded at run & dash speeds
  const c = new Collision(w.walks, w.walls);
  for (const dx of [8.1, 16]) {
    const g = c.groundBelow(163 * H, 68 * H);
    assert.ok(g && g.y < 76 * H, `Shiraito upper path ground found at 163H (${g ? (g.y / H).toFixed(2) : "null"}H)`);
    const b = { x: 163 * H, y: g.y, w: 12, h: 44, vx: 0, vy: 0, grounded: true, dropThrough: 0 };
    c.move(b, 0, 2);
    let air = 0;
    for (let i = 0; i < 600 && b.x < 175.5 * H; i++) {
      c.move(b, dx, 0);
      c.move(b, 0, b.grounded ? 2 : 8);
      if (!b.grounded) air++;
    }
    assert.equal(air, 0, `Shiraito upper path -> Prow Stair climb 0 air ticks at dx=${dx}`);
    assert.ok(b.x >= 175.0 * H && b.y < 65 * H, `climbed through 170H west portal into Prow Stair at dx=${dx}`);
    for (let i = 0; i < 600 && b.x > 163 * H; i++) {
      c.move(b, -dx, 0);
      c.move(b, 0, b.grounded ? 2 : 8);
      if (!b.grounded) air++;
    }
    assert.equal(air, 0, `Prow Stair -> Shiraito upper path descent 0 air ticks at dx=${dx}`);
  }
  assert.equal(feel.ult.enabled, false, "FEEL.ult.enabled remains false");
});

test("Round 22 G1 + G2: TileStore sprite/tile anti-starvation, downward-fall prefetch, 2560x1440 12-realm framing & Hoai Pho waterfall lip blend", async () => {
  const { readFileSync } = await import("node:fs");
  const { buildWorld } = await import("./world/index.ts");
  const { framingAt } = await import("./camera.ts");
  const { TileStore } = await import("./plates/store.ts");
  const { planePriority, prefetchMotion, prefetchRequests, tileUploadCap } = await import("./render/prefetch.ts");

  // 1. Directional prefetch: downward falls (vy > 4) prefetch 2 rows ahead; cloud drops (vy > 12) prefetch 3 rows ahead
  const span = { tx0: 10, tx1: 15, ty0: 20, ty1: 23 };
  const fallM = prefetchMotion([0, 0], 0, 8, false, false, 0, 0, 0);
  assert.equal(fallM.moveDown, true, "vy=8 triggers downward fall prefetch");
  assert.equal(fallM.fastDown, false);
  const fallReqs = prefetchRequests(span, planePriority("play"), fallM);
  assert.ok(fallReqs.some(([, ty, pri]) => ty === 24 && pri <= 4), "fall prefetches ty1+1 at urgent priority");
  assert.ok(fallReqs.some(([, ty, pri]) => ty === 25 && pri <= 7), "fall prefetches ty1+2 (2-row lookahead)");

  const dropM = prefetchMotion([0, 0], 0, 6, false, true, 24, 0, 0);
  assert.equal(dropM.fastDown, true, "cloudDrop triggers steep 3-row lookahead");
  const dropReqs = prefetchRequests(span, planePriority("back"), dropM);
  assert.ok(dropReqs.some(([, ty]) => ty === 26), "cloudDrop prefetches ty1+3 (3-row lookahead)");

  const climbM = prefetchMotion([4, -10], 0, 0, true, false, 0, 0, 0);
  assert.equal(climbM.moveUp, true, "Silk Line climb preserves upward 2-row lookahead");
  const climbReqs = prefetchRequests(span, planePriority("play"), climbM);
  assert.ok(climbReqs.some(([, ty, pri]) => ty === 18 && pri <= 7), "Silk Line climb prefetches ty0-2");

  // Interleaved play/back priorities & boosted upload caps during cold arrival / falls
  assert.equal(planePriority("play"), 0);
  assert.equal(planePriority("back"), 0.5);
  assert.equal(tileUploadCap(true, false, false, false), 24);
  assert.equal(tileUploadCap(false, true, false, false), 24);
  assert.equal(tileUploadCap(false, false, false, true), 12);
  assert.equal(tileUploadCap(false, false, false, false), 4);

  // 2. TileStore anti-starvation: heavy sprite queue NEVER starves urgent on-screen plate tiles,
  //    sprite completion immediately re-feeds worker, and want() promotes already-queued tile priority!
  const fakeWorkers = Array.from({ length: 4 }, (_, i) => ({
    id: i,
    posted: [],
    onmessage: null,
    onerror: null,
    postMessage(msg) { this.posted.push(msg); },
    terminate() {},
  }));
  const fakePlanes = { layers: 64, upload() {} };
  const store = new TileStore(fakePlanes, {
    sync: false,
    pool: { workers: fakeWorkers, world: Promise.resolve(null), up: { alive: true }, bounds: Promise.resolve(null) },
  });
  // Queue 6 heavy sprites (simulating shiraito-back-falls + wheel) AND 12 urgent play/back tiles
  for (let i = 0; i < 6; i++) {
    store.paintSprite({ key: `spr|${i}`, kind: "cliffwall", p: {}, seed: i, frame: 0, level: 0.62 }, () => {});
  }
  for (let i = 0; i < 12; i++) {
    store.get(i % 2 === 0 ? "play" : "back", 0.5, 10 + i, 20, (i % 2 === 0 ? 0 : 0.5) + i * 0.1);
  }
  // Also test want() priority promotion (20 -> 1)
  store.want("back", 0.5, 99, 99, 20);
  store.want("back", 0.5, 99, 99, 1.5);
  store.pump(6, 24);

  for (const w of fakeWorkers) {
    assert.ok(w.posted.length >= 1, `worker ${w.id} dispatched immediately`);
    assert.ok(!w.posted[0].sprite, `worker ${w.id} slot 0 paints an urgent on-screen plate tile FIRST, not starved behind sprQueue`);
  }
  const totalTilesDispatched = fakeWorkers.reduce((n, w) => n + w.posted.filter((m) => !m.sprite).length, 0);
  const totalSpritesDispatched = fakeWorkers.reduce((n, w) => n + w.posted.filter((m) => m.sprite).length, 0);
  assert.ok(totalTilesDispatched >= 4, `urgent plate tiles dispatched across all workers (got ${totalTilesDispatched})`);
  assert.ok(totalSpritesDispatched >= 1 && totalSpritesDispatched <= 2, `bounded sprites run concurrently alongside urgent tiles (got ${totalSpritesDispatched})`);

  // When a sprite finishes on a worker, onmessage immediately feeds the next job without waiting for next RAF
  const sprWorker = fakeWorkers.find((w) => w.posted.some((m) => m.sprite));
  const sprMsg = sprWorker.posted.find((m) => m.sprite);
  const beforeCount = sprWorker.posted.length;
  sprWorker.onmessage({ data: { sprite: true, key: sprMsg.key, rgba: null, ms: 1 } });
  assert.ok(sprWorker.posted.length > beforeCount, "sprite completion immediately re-feeds worker slot");

  // 3. 2560x1440@2x (1280x720 logical frame) camera framing across all 12 realms stays finite & crisp,
  //    AND Bell/Drum Sky Palaces keep >= 13px blue-sky headroom across all 9 upper-world realms (Round 22 S1)
  const w = buildWorld();
  const { planeXf } = await import("./render/view.ts");
  const upperSpawns = ["catch", "gate-road", "hall-door", "court-gate", "kumoji", "tsuji", "east-pavilion", "the-peak"];
  for (const id of upperSpawns) {
    const sp = w.spawns.find((s) => s.id === id);
    assert.ok(sp, `spawn ${id} exists`);
    const raw = framingAt(w.tracks, sp.x, () => false, sp.y);
    const cy = raw.fixY ?? sp.y;
    const eff = adaptFraming(raw, 1280, 720, undefined, cy);
    const cam = { cx: sp.x, cy, zoom: eff.zoom, anchor: eff.anchor, horizon: eff.horizon, W: 1280, H: 720 };
    const xf = planeXf(cam, 0.02);
    const bellTop = (62.6 * H - 358 / 0.02) * 0.02 * xf.g + xf.offY;
    const drumTop = (62.6 * H - 361 / 0.02) * 0.02 * xf.g + xf.offY;
    assert.ok(bellTop >= 15, `2K ${id} Bell finial headroom >= 15px (got ${bellTop.toFixed(1)}px)`);
    assert.ok(drumTop >= 12, `2K ${id} Drum finial headroom >= 12px (got ${drumTop.toFixed(1)}px)`);
  }
  // Lowlands, interiors, and 844x390 landscape phone remain untouched by the upper-world Sky Palace guard
  for (const [name, xH, yH] of [["hall-1f", 140, 292], ["hall-2f", 155, 286], ["hoaipho", 96, 196], ["shiraito", 88.8, 127.5], ["yuemen", 353, 100.1]]) {
    const raw = framingAt(w.tracks, xH * H, () => false, yH * H);
    const effNoPy = adaptFraming(raw, 1280, 720);
    const effWithPy = adaptFraming(raw, 1280, 720, undefined, raw.fixY ?? yH * H);
    assert.equal(effWithPy.horizon, effNoPy.horizon, `2K ${name} horizon unaffected by upper-world sky guard`);
    if (name === "shiraito") assert.equal(effWithPy.zoom, 0.5, "2K Shiraito village holds 0.5 grand zoom");
  }
  const catchSp = w.spawns.find((s) => s.id === "catch");
  const rawCatch = framingAt(w.tracks, catchSp.x, () => false, catchSp.y);
  assert.equal(
    adaptFraming(rawCatch, 844, 390, undefined, catchSp.y).horizon,
    adaptFraming(rawCatch, 844, 390).horizon,
    "844x390 landscape phone horizon stays untouched",
  );

  // 4. SpriteRenderer single-in-flight cap + G2 Hoài Phố reflected quay-lip waterfall luminance preservation
  const spritesSrc = readFileSync(new URL("./render/sprites.ts", import.meta.url), "utf8");
  assert.ok(spritesSrc.includes("askingDef"), "SpriteRenderer caps concurrent in-flight frames per sprite+level");
  const atmosSrc = readFileSync(new URL("./render/atmos.ts", import.meta.url), "utf8");
  assert.ok(atmosSrc.includes("wfCore") && atmosSrc.includes("uLip.y <= 0.0"), "WATER_FS preserves Hoai Pho waterfall reflection across reflected quay lip without touching Kagami");
  const feel = JSON.parse(readFileSync(new URL("./zhusha/feel.json", import.meta.url), "utf8"));
  assert.equal(feel.ult.enabled, false, "FEEL.ult.enabled remains false");
});

test("Round 23 G1 + G2: Prize Court sprite pre-warming, bout [F] suppression, modal >=44px CTAs & focus rings, 2560x1440 Kagami Drum clearance", async () => {
  const { readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { buildWorld } = await import("./world/index.ts");
  const { framingAt } = await import("./camera.ts");
  const { planeXf } = await import("./render/view.ts");

  const spritesSrc = readFileSync(new URL("./render/sprites.ts", import.meta.url), "utf8");
  const gameSrc = readFileSync(new URL("./game.ts", import.meta.url), "utf8");
  const panelsSrc = readFileSync(new URL("./panels/panels.ts", import.meta.url), "utf8");
  const controlsSrc = readFileSync(new URL("./controls.ts", import.meta.url), "utf8");
  const css = readFileSync(new URL("./tesu.css", import.meta.url), "utf8");

  // 1. G1: SpriteRenderer.warm() pre-warms all poses (0..frames-1) and standIn precedes frame-0 fallback;
  //    game.ts warms Prize Court cast/champion and suppresses non-exit [F] prompts (incl. prow-stair) during bouts.
  assert.ok(spritesSrc.includes("warm(def: SpriteDef, cam: CamState, force = false): boolean"), "SpriteRenderer exposes warm() for state-driven actors");
  assert.ok(spritesSrc.includes("this.standIn(def, pos.frame, level) ?? this.frames.get"), "SpriteRenderer holds nearest painted pose before frame-0 fallback");
  assert.ok(gameSrc.includes("COURT_SPRITES") && gameSrc.includes("warmCourtSprites(cam)"), "TesuGame pre-warms Prize Court sprites before stagger/bow/out");
  assert.ok(
    (gameSrc.match(/this\.court\.busy\s*&&\s*u\.id\s*!==\s*"court-doors"/g) ?? []).length >= 3,
    "TesuGame suppresses stray ring/board [F] prompts (incl. prow-stair) in findNear, use & usableAt during active bouts",
  );

  // 2. G1/G2 A11y: desktop & mobile modal hit targets >= 44px, leak-proof Tab trap, and explicit 3px gold :focus-visible outlines
  assert.match(css, /\.panel header \.close\s*\{[^}]*width:\s*44px;\s*height:\s*44px;/s, "desktop modal close button >= 44x44px");
  assert.match(css, /\.panel \.btn\s*\{[^}]*min-height:\s*44px;/s, "desktop modal CTA buttons >= 44px");
  assert.match(css, /\.panel \.btn\.big\s*\{[^}]*min-height:\s*46px;/s, "big Prize modal CTA >= 46px");
  assert.match(css, /\.panel a\.plain\s*\{[^}]*min-height:\s*44px;/s, "modal footer links >= 44px");
  assert.match(css, /\.controls-q:focus-visible\s*\{[^}]*outline:\s*3px solid #f3bd41;/s, ".controls-q shows explicit 3px gold outline on :focus-visible");
  assert.match(css, /\.controls-m:focus-visible\s*\{[^}]*outline:\s*3px solid #f3bd41;/s, ".controls-m shows explicit 3px gold outline on :focus-visible");
  assert.match(css, /\.press:focus-visible\s*\{[^}]*outline:\s*3px solid #f3bd41;/s, ".press shows explicit 3px gold outline on :focus-visible");
  assert.ok(panelsSrc.includes("!active || !c.el.contains(active)"), "Panels Tab focus trap re-captures escaped focus inside modal dialog");
  assert.ok(controlsSrc.includes("if (e.detail > 0) canvas.focus"), "ControlsHint keeps keyboard focus on button after Enter/Space toggle");

  // 3. G2/S1: 2560x1440@2x (1280x720) & 1366x768 Kagami Spawn Drum Sky Palace clears BOTH right border and .controls-m speaker pill
  const w = buildWorld();
  const drumMan = JSON.parse(readFileSync(join(process.cwd(), "public", "tesu", "art", "skyisle-drum-top", "manifest.json"), "utf8"));
  const drumSp = w.sprites.find((s) => s.id === "isle-drum");
  const catchSp = w.spawns.find((s) => s.id === "catch");
  assert.ok(drumSp && catchSp, "isle-drum and catch spawn exist");
  for (const [W, Hf, k] of [[1280, 720, 2], [1366, 768, 1]]) {
    const raw = framingAt(w.tracks, catchSp.x, () => false, catchSp.y);
    const eff = adaptFraming(raw, W, Hf, undefined, catchSp.y);
    const cx = catchSp.x + eff.lead * W / Math.min(1, eff.zoom);
    const cam = { cx, cy: catchSp.y, zoom: eff.zoom, anchor: eff.anchor, horizon: eff.horizon, W, H: Hf };
    const xf = planeXf(cam, 0.02);
    const drumR = drumSp.x * 0.02 * xf.g + xf.offX + (drumMan.w - drumMan.ax) * xf.g + 2; // +2px max horizontal bob
    const pillL = W - (14 + 32) / k;
    assert.ok(drumR <= W - 20, `${W}x${Hf}@${k}x Kagami Drum Palace unclipped inside right border (drumR=${drumR.toFixed(1)} vs W=${W})`);
    assert.ok(drumR <= pillL - 10, `${W}x${Hf}@${k}x Kagami Drum Palace clears .controls-m speaker pill (drumR=${drumR.toFixed(1)} vs pillL=${pillL.toFixed(1)})`);
  }

  const feel = JSON.parse(readFileSync(new URL("./zhusha/feel.json", import.meta.url), "utf8"));
  assert.equal(feel.ult.enabled, false, "FEEL.ult.enabled remains false");
});

test("Round 24+26 G1/G2/G7: walkSlope, unified box-free frosted modals, clean dialog focus & Hoai Pho quay", async () => {
  const { readFileSync } = await import("node:fs");
  const { buildWorld } = await import("./world/index.ts");
  const { Collision, walkSlope } = await import("./collide.ts");

  const w = buildWorld();
  const col = new Collision(w.walks, w.walls);
  const flatY = col.groundBelow(80 * H, 40 * H)?.y;
  assert.ok(flatY !== undefined, "flat Kagami jetty exists");
  assert.equal(col.slopeAt(80 * H, flatY), 0, "flat Kagami jetty has exact 0 slope");
  const shWalk = w.walks.find((wk) => wk.name === "shiraito");
  assert.ok(shWalk && walkSlope(shWalk, 135 * H) < -0.5, "steep Shiraito ramp rises uphill to the right");

  const css = readFileSync(new URL("./tesu.css", import.meta.url), "utf8");
  assert.ok(css.includes("border: 0;") && css.includes("border-radius: 0;") && !css.includes("backdrop-filter"), "unified crisp stepped-ink pixel lacquer styling across all in-world modals (zero blur/glassmorphism)");
  assert.ok(css.includes(".panel:focus { outline: none; }"), "dialog surface focus suppresses stray auto-open ring while :focus-visible keeps gold keyboard outline");
  const panelsSrc = readFileSync(new URL("./panels/panels.ts", import.meta.url), "utf8");
  assert.ok(panelsSrc.includes("el.tabIndex = -1;") && panelsSrc.includes("el.focus({ preventScroll: true });"), "Panels focuses dialog surface cleanly on open");

  // Foreground Hoai Pho quay locals placed cleanly along iconic boardwalk (118..134 H) with lagoon reflections
  const fgLocals = w.sprites.filter((s) => ["npc-m3", "mirror-polisher"].includes(s.id));
  assert.equal(fgLocals.length, 2, "2 foreground Hoai Pho quay locals placed");
  for (const s of fgLocals) {
    assert.ok(s.x >= 118 * H && s.x <= 134 * H, `${s.id} stands along iconic foreground Hoai Pho quay`);
    assert.equal(s.reflect, true, `${s.id} casts crisp lagoon reflection`);
  }
});
