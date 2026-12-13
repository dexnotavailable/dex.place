import { StudioLive2DEngine } from './engine.js';

const glCanvas = document.getElementById('gl-canvas');
const vfxCanvas = document.getElementById('vfx-canvas');
const viewport = document.getElementById('stage-viewport');
const backdrop = document.getElementById('stage-backdrop');
const fpsBadge = document.getElementById('fps-badge');
const partsBadge = document.getElementById('parts-badge');
const reactionBadge = document.getElementById('reaction-badge');
const mobileReactionTag = document.getElementById('mobile-reaction-tag');
const modelSubtitle = document.getElementById('model-subtitle');
const layerListEl = document.getElementById('layer-list');
const layerCountTag = document.getElementById('layer-count-tag');
const rail = document.getElementById('control-rail');
const scrim = document.getElementById('drawer-scrim');
const btnDrawer = document.getElementById('btn-drawer');

const engine = new StudioLive2DEngine(glCanvas, vfxCanvas);
window.__studioEngine = engine;

// Resolve models relative to app.js URL (works on /, /project1, and /project1/ automatically!)
const APP_BASE = new URL('./', import.meta.url).href;

function setStatus(txt) {
  if (reactionBadge) reactionBadge.textContent = txt;
  if (mobileReactionTag) mobileReactionTag.textContent = txt;
}

engine.onReaction = (label, code) => {
  setStatus(`${label} (${code})`);
  if (reactionBadge) {
    reactionBadge.style.borderColor = '#ff6ba9';
    clearTimeout(engine._rTimer);
    engine._rTimer = setTimeout(() => { reactionBadge.style.borderColor = ''; }, 1100);
  }
};

function setDrawerOpen(open) {
  rail.classList.toggle('open', open);
  scrim.classList.toggle('open', open);
  btnDrawer.setAttribute('aria-expanded', String(open));
}
btnDrawer.addEventListener('click', () => setDrawerOpen(!rail.classList.contains('open')));
document.getElementById('btn-drawer-close').addEventListener('click', () => setDrawerOpen(false));
scrim.addEventListener('click', () => setDrawerOpen(false));

async function selectModel(modelId) {
  document.querySelectorAll('.char-pill').forEach(b => b.classList.toggle('active', b.dataset.model === modelId));
  backdrop.className = 'stage-backdrop ' + (modelId === 'scene_pyra' ? 'theme-pyra' : 'theme-nyx');
  setStatus('Loading…');

  const rig = await engine.loadModel(`${APP_BASE}models/${modelId}/rig.json`);
  if (modelSubtitle) modelSubtitle.textContent = `${rig.display_name} · ${rig.parts.length} NB3 RGBA Layers · Zero-SDK WebGL2`;
  if (partsBadge) partsBadge.textContent = `${rig.parts.length} PARTS`;
  if (layerCountTag) layerCountTag.textContent = `${rig.parts.length} layers`;
  setStatus('Live 60 FPS');
  syncSliders();

  layerListEl.innerHTML = '';
  [...rig.parts].sort((a, b) => b.z - a.z).forEach((p) => {
    const row = document.createElement('div');
    const isSoft = p.role && (p.role.startsWith('bust') || p.role.startsWith('thigh'));
    const isCloth = p.role && (p.role.startsWith('cloth') || p.role.startsWith('cape') || p.role === 'ribbons' || p.role.startsWith('hair') || p.role === 'scarf' || p.role === 'tail');
    row.className = 'layer-item' + (isSoft ? ' soft' : isCloth ? ' cloth' : '');
    row.innerHTML = `<span>${String(p.z).padStart(2, '0')} · ${p.id}</span><span class="role-pill">${p.role}</span>`;
    layerListEl.appendChild(row);
  });
}

function syncSliders() {
  for (const [id, key] of [
    ['bust', 'bustJiggle'], ['thigh', 'thighSoftness'], ['hair', 'hairFlow'],
    ['cloth', 'clothFlow'], ['wind', 'windStrength'], ['breath', 'breathDepth']
  ]) {
    const sl = document.getElementById('sl-' + id);
    const out = document.getElementById('out-' + id);
    if (sl && out) { sl.value = engine.tuning[key]; out.textContent = Number(engine.tuning[key]).toFixed(2) + '×'; }
  }
}

document.querySelectorAll('.char-pill').forEach(btn => btn.addEventListener('click', () => selectModel(btn.dataset.model)));

document.getElementById('state-grid').addEventListener('click', (e) => {
  const chip = e.target.closest('.chip'); if (!chip) return;
  document.querySelectorAll('#state-grid .chip').forEach(c => c.classList.remove('active'));
  chip.classList.add('active');
  engine.setState(chip.dataset.state);
  setStatus(`State: ${chip.textContent}`);
});

document.getElementById('expr-grid').addEventListener('click', (e) => {
  const chip = e.target.closest('.chip'); if (!chip) return;
  document.querySelectorAll('#expr-grid .chip').forEach(c => c.classList.remove('active'));
  chip.classList.add('active');
  engine.setExpression(chip.dataset.expr);
  setStatus(`Expr: ${chip.textContent}`);
});

for (const [id, key] of [
  ['bust', 'bustJiggle'], ['thigh', 'thighSoftness'], ['hair', 'hairFlow'],
  ['cloth', 'clothFlow'], ['wind', 'windStrength'], ['breath', 'breathDepth']
]) {
  const sl = document.getElementById('sl-' + id);
  const out = document.getElementById('out-' + id);
  sl.addEventListener('input', () => {
    const v = parseFloat(sl.value);
    engine.tuning[key] = v; out.textContent = v.toFixed(2) + '×';
  });
}

function fireBust() {
  const j = engine.tuning.bustJiggle;
  engine.phys.bustLY.impulse(-2.6 * j); engine.phys.bustRY.impulse(-2.3 * j);
  engine.phys.bustLX.impulse(-1.0 * j); engine.phys.bustRX.impulse(1.0 * j);
  engine.reactions.blush = 0.85;
  setStatus('Bust Physics Impulse');
}
function fireThigh() {
  const s = engine.tuning.thighSoftness;
  engine.phys.thighLY.impulse(-2.3 * s); engine.phys.thighRY.impulse(-2.0 * s);
  engine.phys.thighLX.impulse(-1.4 * s); engine.phys.thighRX.impulse(1.4 * s);
  engine.phys.bustLY.impulse(-0.9 * engine.tuning.bustJiggle);
  engine.phys.bustRY.impulse(-0.85 * engine.tuning.bustJiggle);
  setStatus('Thigh Physics Impulse');
}
function fireGust() {
  const dir = engine.rig?.vfx?.windDir || 0.7;
  engine.phys.clothLeft.impulse(dir * 1.15 * engine.tuning.clothFlow);
  engine.phys.clothRight.impulse(dir * 1.10 * engine.tuning.clothFlow);
  engine.phys.hairBack.impulse(dir * 0.95 * engine.tuning.hairFlow);
  engine.phys.hairSideL.impulse(dir * 0.90 * engine.tuning.hairFlow);
  engine.phys.hairSideR.impulse(dir * 0.90 * engine.tuning.hairFlow);
  engine.phys.hairBangs.impulse(dir * 0.55 * engine.tuning.hairFlow);
  engine.phys.ribbons.impulse(dir * 1.45 * engine.tuning.clothFlow);
  setStatus('Wind Gust');
}

document.getElementById('btn-hop').addEventListener('click', () => { engine.triggerHop(1.05); setStatus('Hop Shockwave'); });
document.getElementById('btn-gust').addEventListener('click', fireGust);
document.getElementById('btn-bust').addEventListener('click', fireBust);
document.getElementById('btn-thigh').addEventListener('click', fireThigh);
document.getElementById('m-btn-bust').addEventListener('click', () => { fireBust(); setDrawerOpen(false); });
document.getElementById('m-btn-thigh').addEventListener('click', () => { fireThigh(); setDrawerOpen(false); });

const btnExplode = document.getElementById('btn-explode');
const btnWire = document.getElementById('btn-wire');
const btnHitbox = document.getElementById('btn-hitbox');
const mBtnWire = document.getElementById('m-btn-wire');
const mBtnHitbox = document.getElementById('m-btn-hitbox');

const toggleExplode = () => { engine.explodedView = !engine.explodedView; btnExplode.classList.toggle('active', engine.explodedView); };
const toggleWire = () => { engine.showWireframe = !engine.showWireframe; btnWire.classList.toggle('active', engine.showWireframe); mBtnWire.classList.toggle('active', engine.showWireframe); };
const toggleHitbox = () => { engine.showHitboxes = !engine.showHitboxes; btnHitbox.classList.toggle('active', engine.showHitboxes); mBtnHitbox.classList.toggle('active', engine.showHitboxes); };

btnExplode.addEventListener('click', toggleExplode);
btnWire.addEventListener('click', toggleWire);
btnHitbox.addEventListener('click', toggleHitbox);
mBtnWire.addEventListener('click', toggleWire);
mBtnHitbox.addEventListener('click', toggleHitbox);
document.getElementById('btn-reset').addEventListener('click', () => engine.resetView());
document.getElementById('m-btn-reset').addEventListener('click', () => { engine.resetView(); setDrawerOpen(false); });

// Multi-touch Pinch-to-Zoom + Pointer Drag/Tap Interactions
const activePointers = new Map();
let lastPinchDist = 0;

viewport.addEventListener('contextmenu', (e) => e.preventDefault());
viewport.addEventListener('pointerdown', (e) => {
  if (e.target !== glCanvas) return;
  viewport.setPointerCapture(e.pointerId);
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (activePointers.size === 1) {
    engine.handlePointerDown(e.clientX, e.clientY, e.button);
  } else if (activePointers.size === 2) {
    const pts = [...activePointers.values()];
    lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    engine.handlePointerUp();
  }
});
viewport.addEventListener('pointermove', (e) => {
  if (activePointers.has(e.pointerId)) {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  if (activePointers.size === 2) {
    const pts = [...activePointers.values()];
    const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (lastPinchDist > 10) {
      engine.zoom = Math.max(0.6, Math.min(2.8, engine.zoom * (d / lastPinchDist)));
    }
    lastPinchDist = d;
    return;
  }
  engine.handlePointerMove(e.clientX, e.clientY);
});
const onPointerEnd = (e) => {
  activePointers.delete(e.pointerId);
  if (activePointers.size < 2) lastPinchDist = 0;
  if (activePointers.size === 0) engine.handlePointerUp();
};
viewport.addEventListener('pointerup', onPointerEnd);
viewport.addEventListener('pointercancel', onPointerEnd);
viewport.addEventListener('wheel', (e) => { e.preventDefault(); engine.handleWheel(e.deltaY); }, { passive: false });

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (k === 'e') toggleExplode();
  else if (k === 'w') toggleWire();
  else if (k === 'h') toggleHitbox();
  else if (k === 'r') engine.resetView();
  else if (k === ' ') { e.preventDefault(); engine.triggerHop(1.05); }
});

// Local Microphone Lip-Sync
let micStream = null, micRaf = null;
const btnMic = document.getElementById('btn-mic');
const micMeterWrap = document.getElementById('mic-meter-wrap');
const micMeter = document.getElementById('mic-meter');
btnMic.addEventListener('click', async () => {
  if (micStream) {
    micStream.getTracks().forEach(t => t.stop()); micStream = null; cancelAnimationFrame(micRaf);
    engine.audioMouth = 0; btnMic.classList.remove('active'); micMeterWrap.hidden = true; return;
  }
  try {
    micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const ac = new AudioContext(); const src = ac.createMediaStreamSource(micStream);
    const analyser = ac.createAnalyser(); analyser.fftSize = 256; src.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);
    btnMic.classList.add('active'); micMeterWrap.hidden = false;
    const poll = () => {
      if (!micStream) return;
      analyser.getByteFrequencyData(data);
      let sum = 0; for (let i = 2; i < 36; i++) sum += data[i];
      const open = Math.min(1, Math.max(0, (sum / (34 * 255) - 0.04) * 3.8));
      engine.audioMouth = engine.audioMouth * 0.55 + open * 0.45;
      micMeter.style.width = `${Math.round(engine.audioMouth * 100)}%`;
      micRaf = requestAnimationFrame(poll);
    };
    poll();
  } catch { setStatus('Mic unavailable'); }
});

// Local MediaPipe ARKit 52 Webcam Face Tracking
let camStream = null, faceLandmarker = null, camRaf = null;
const btnCam = document.getElementById('btn-cam');
const camVideo = document.getElementById('cam-video');
btnCam.addEventListener('click', async () => {
  if (camStream) {
    camStream.getTracks().forEach(t => t.stop()); camStream = null; cancelAnimationFrame(camRaf);
    engine.tracking.active = false; btnCam.classList.remove('active'); setStatus('Tracking Off'); return;
  }
  try {
    setStatus('Loading MediaPipe…');
    camStream = await navigator.mediaDevices.getUserMedia({ video: { width: 480, height: 360 } });
    camVideo.srcObject = camStream; await camVideo.play();
    const vision = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs');
    const fileset = await vision.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm');
    faceLandmarker = await vision.FaceLandmarker.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
        delegate: 'GPU'
      },
      outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true, runningMode: 'VIDEO', numFaces: 1
    });
    engine.tracking.active = true; btnCam.classList.add('active'); setStatus('ARKit 52 Live');
    const track = () => {
      if (!camStream || !faceLandmarker) return;
      const res = faceLandmarker.detectForVideo(camVideo, performance.now());
      if (res.faceBlendshapes?.[0]?.categories) {
        const bs = {}; for (const c of res.faceBlendshapes[0].categories) bs[c.categoryName] = c.score;
        engine.tracking.blinkL = 1 - (bs.eyeBlinkLeft || 0); engine.tracking.blinkR = 1 - (bs.eyeBlinkRight || 0);
        engine.tracking.mouthOpen = Math.min(1, (bs.jawOpen || 0) * 1.6);
        engine.tracking.smile = ((bs.mouthSmileLeft || 0) + (bs.mouthSmileRight || 0)) * 0.5;
      }
      if (res.facialTransformationMatrixes?.[0]?.data) {
        const m = res.facialTransformationMatrixes[0].data;
        engine.tracking.yaw = Math.max(-1, Math.min(1, Math.asin(-m[2]) * 2.2));
        engine.tracking.pitch = Math.max(-1, Math.min(1, Math.atan2(m[6], m[10]) * 2.0));
        engine.tracking.roll = Math.max(-1, Math.min(1, Math.atan2(m[1], m[0]) * 1.8));
      }
      camRaf = requestAnimationFrame(track);
    };
    track();
  } catch {
    if (camStream) { camStream.getTracks().forEach(t => t.stop()); camStream = null; }
    engine.tracking.active = false; btnCam.classList.remove('active'); setStatus('Cam unavailable');
  }
});

setInterval(() => { if (fpsBadge) fpsBadge.textContent = `${engine.fps} FPS`; }, 500);

const initialModel = new URLSearchParams(location.search).get('char') || 'char_nyx';
selectModel(initialModel).then(() => engine.start());
