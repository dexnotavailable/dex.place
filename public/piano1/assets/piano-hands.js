// 3D Anatomical Rigged Human Piano Hands (WebXR MIT GLBs + Analytical Clamped Biomechanical IK)
// Round 6: Exact canvas-calibrated millimeter geometry (HAND_SCALE=1.24), zero fallboard overshoot,
//          smooth metacarpal splay (zero ulnar pinch), per-finger active-vs-idle Fresnel glow shader,
//          and physically grounded 3D key-surface contact halos (Ghost) + contact shadows (Solid)!
import * as THREE from './three.module.min.js';
import { GLTFLoader } from './GLTFLoader.js';

const IS_BLACK = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];
const WHITE_IDX_IN_OCT = { 0: 0, 2: 1, 4: 2, 5: 3, 7: 4, 9: 5, 11: 6 };
const BLACK_OFF_IN_OCT = { 1: 0.43, 3: 1.57, 6: 3.41, 8: 4.50, 10: 5.59 };
const WHITE_W_M = 0.0235;    // Real Steinway white-key pitch: 23.5 mm
const HAND_SCALE = 1.24;     // True adult concert pianist scale (~215mm length, comfortable 200mm octave+ span)
const PAD_RADIUS_M = 0.0082; // Fingertip skin pad thickness below bone centerline

const FINGER_NAMES = ['thumb', 'index', 'middle', 'ring', 'pinky'];
const JOINT_CHAINS = {
  thumb:  ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'],
  index:  ['index-finger-metacarpal', 'index-finger-phalanx-proximal', 'index-finger-phalanx-intermediate', 'index-finger-phalanx-distal', 'index-finger-tip'],
  middle: ['middle-finger-metacarpal', 'middle-finger-phalanx-proximal', 'middle-finger-phalanx-intermediate', 'middle-finger-phalanx-distal', 'middle-finger-tip'],
  ring:   ['ring-finger-metacarpal', 'ring-finger-phalanx-proximal', 'ring-finger-phalanx-intermediate', 'ring-finger-phalanx-distal', 'ring-finger-tip'],
  pinky:  ['pinky-finger-metacarpal', 'pinky-finger-phalanx-proximal', 'pinky-finger-phalanx-intermediate', 'pinky-finger-phalanx-distal', 'pinky-finger-tip'],
};

// Exact natural resting finger X offsets from wrist center at HAND_SCALE=1.24 (meters, RH sign; mirrored for LH)
const REST_FINGER_X = { 1: -0.076, 2: -0.028, 3: 0.004, 4: 0.034, 5: 0.064 };

// Strict anatomical human pianist ROM (radians) — 1-DOF hinge at PIP/DIP, splay ONLY at MCP/CMC!
const DEG = Math.PI / 180;
const FINGER_ROM = {
  index:  { abdMin: -24 * DEG, abdMax: 20 * DEG, mcpMin: -6 * DEG, mcpMax: 80 * DEG, pipMin: 12 * DEG, pipMax: 98 * DEG },
  middle: { abdMin: -16 * DEG, abdMax: 16 * DEG, mcpMin: -6 * DEG, mcpMax: 80 * DEG, pipMin: 12 * DEG, pipMax: 98 * DEG },
  ring:   { abdMin: -16 * DEG, abdMax: 18 * DEG, mcpMin: -6 * DEG, mcpMax: 80 * DEG, pipMin: 12 * DEG, pipMax: 98 * DEG },
  pinky:  { abdMin: -14 * DEG, abdMax: 24 * DEG, mcpMin: -6 * DEG, mcpMax: 82 * DEG, pipMin: 12 * DEG, pipMax: 98 * DEG },
};

function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Calibrated to exact 88-key canvas mapping where z=0 is vertical midpoint of keyboard (strikeFromBottomPx = 0.50*keysH):
// Fallboard felt = z ~ -0.059m | Black key bottom = z ~ +0.013m | Bottom of white keys = z ~ +0.059m
// -> Black key strike zone (~74% down black key): z = -0.008m (51mm safely below fallboard!)
// -> White key open pad (~74% down white key):   z = +0.028m (15mm cleanly below black keys, 31mm above bottom!)
function keyWorldXZ(midi, keyLayout) {
  const k = keyLayout.map.get(midi);
  const c4 = keyLayout.map.get(60);
  const isBlk = IS_BLACK[midi % 12] === 1;
  let xM;
  if (k && c4 && keyLayout.ww > 0) {
    const pxCenter = k.x + k.w * 0.5;
    const c4Center = c4.x + c4.w * 0.5;
    xM = ((pxCenter - c4Center) / keyLayout.ww) * WHITE_W_M;
  } else {
    const octv = Math.floor(midi / 12) - 5;
    const pc = midi % 12;
    const u = isBlk ? (octv * 7 + BLACK_OFF_IN_OCT[pc]) : (octv * 7 + WHITE_IDX_IN_OCT[pc]);
    xM = u * WHITE_W_M;
  }
  return { x: xM, z: isBlk ? -0.008 : 0.028, yBase: isBlk ? 0.011 : 0.0, isBlk };
}

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _v5 = new THREE.Vector3();
const _m1 = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _m3 = new THREE.Matrix4();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _e1 = new THREE.Euler(0, 0, 0, 'YXZ');
const _yAxis = new THREE.Vector3(0, 1, 0);

function buildOrthonormalBoneMatrix(pos, nextPos, refUp, outMat) {
  // WebXR GLB bone convention: -Z points distally (pos -> nextPos), +Y is dorsal up!
  const zAxis = _v1.subVectors(pos, nextPos);
  const len = zAxis.length();
  if (len < 1e-6) zAxis.set(0, 0, 1);
  else zAxis.divideScalar(len);

  const yAxis = _v2.copy(refUp).addScaledVector(zAxis, -refUp.dot(zAxis));
  if (yAxis.lengthSq() < 1e-6) yAxis.set(0, 1, 0).addScaledVector(zAxis, -zAxis.y);
  yAxis.normalize();

  const xAxis = _v3.crossVectors(yAxis, zAxis).normalize();
  yAxis.crossVectors(zAxis, xAxis).normalize();
  outMat.makeBasis(xAxis, yAxis, zAxis);
  outMat.setPosition(pos);
  return outMat;
}

// Procedural radial soft-disc texture for crisp fingertip contact halos (Ghost) & contact shadows (Solid)
function createRadialContactTexture(innerRgba, midRgba, outerRgba, isRing = false) {
  const size = 96;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size * 0.5;
  const g = ctx.createRadialGradient(cx, cx, 1, cx, cx, cx);
  if (isRing) {
    g.addColorStop(0.0, innerRgba);
    g.addColorStop(0.45, midRgba);
    g.addColorStop(0.72, innerRgba);
    g.addColorStop(0.84, midRgba);
    g.addColorStop(1.0, outerRgba);
  } else {
    g.addColorStop(0.0, innerRgba);
    g.addColorStop(0.50, midRgba);
    g.addColorStop(1.0, outerRgba);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

class RiggedPianoHand {
  constructor(isRH, ghostMat, solidMat, depthMat, haloTex, shadowTex) {
    this.isRH = isRH;
    this.sign = isRH ? 1 : -1;
    this.loaded = false;
    this.mode = 'ghost';
    this.ghostMat = ghostMat;
    this.solidMat = solidMat;
    this.depthMat = depthMat;

    this.group = new THREE.Group();
    this.depthMesh = null;
    this.visMesh = null;
    this.skeleton = null;
    this.boneByName = new Map();
    this.boneIndexByName = new Map();
    this.bindLocal = new Map();
    this.boneLengths = {};

    // Per-bone glow uniform array (25 joints) for Active-vs-Idle Fresnel modulation!
    this.boneGlowArr = new Float32Array(25);
    this.boneGlowUniform = { value: this.boneGlowArr };

    this.wristPos = new THREE.Vector3(isRH ? 0.14 : -0.14, 0.048, 0.158);
    this.wristYaw = 0;
    this.wristRoll = 0;
    this.wristPitch = -0.04;
    this.fingerStates = {};
    for (let f = 1; f <= 5; f++) {
      this.fingerStates[f] = {
        targetWorld: new THREE.Vector3(isRH ? 0.14 + REST_FINGER_X[f] : -0.14 - REST_FINGER_X[f], 0.022, 0.025),
        press: 0,
        glow: 0,
        activeMidi: null,
      };
    }

    // 5 key-surface contact discs (luminous pad ring in Ghost, grounded cast shadow in Solid!) + palm shadow + 3D fingernail plates!
    this.contactGroup = new THREE.Group();
    this.contactDiscs = {};
    this.nailMeshes = {};
    const discGeo = new THREE.PlaneGeometry(0.024, 0.028);
    discGeo.rotateX(-Math.PI / 2);
    const shadGeo = new THREE.PlaneGeometry(0.036, 0.044);
    shadGeo.rotateX(-Math.PI / 2);
    const palmShadGeo = new THREE.PlaneGeometry(0.135, 0.105);
    palmShadGeo.rotateX(-Math.PI / 2);
    const palmShadMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      depthTest: true,
    });
    this.palmShadow = new THREE.Mesh(palmShadGeo, palmShadMat);
    this.palmShadow.renderOrder = 0;
    this.palmShadow.visible = false;
    this.contactGroup.add(this.palmShadow);

    // Subtle sculpted curved glossy fingernail plates for Solid mode (10 anatomical almond nails!)
    const nailGeo = new THREE.SphereGeometry(0.0052, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.48);
    const nailMat = new THREE.MeshPhysicalMaterial({
      color: 0xf6ddd0,
      emissive: 0x3a1c14,
      emissiveIntensity: 0.08,
      roughness: 0.22,
      metalness: 0.0,
      clearcoat: 0.92,
      clearcoatRoughness: 0.12,
    });

    for (let f = 1; f <= 5; f++) {
      const haloMat = new THREE.MeshBasicMaterial({
        map: haloTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
      });
      const shadMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: true,
      });
      const haloMesh = new THREE.Mesh(discGeo, haloMat);
      const shadMesh = new THREE.Mesh(shadGeo, shadMat);
      haloMesh.renderOrder = 4;
      shadMesh.renderOrder = 1;
      haloMesh.visible = false;
      shadMesh.visible = false;
      this.contactGroup.add(haloMesh);
      this.contactGroup.add(shadMesh);
      this.contactDiscs[f] = { haloMesh, haloMat, shadMesh, shadMat };

      const nailMesh = new THREE.Mesh(nailGeo, nailMat);
      const nw = f === 1 ? 1.22 : (f === 5 ? 0.76 : 0.94);
      const nl = f === 1 ? 1.38 : (f === 5 ? 1.05 : 1.24);
      nailMesh.scale.set(nw, 0.34, nl);
      nailMesh.renderOrder = 3;
      nailMesh.visible = false;
      this.contactGroup.add(nailMesh);
      this.nailMeshes[f] = nailMesh;
    }
    this.group.add(this.contactGroup);

    this.diag = {
      maxBoneLenErrMm: 0,
      maxTipErrMm: 0,
      minInterFingerMm: 999,
      activeTips: {},
    };
  }

  attachGLTF(gltf) {
    const root = gltf.scene;
    let skinned = null;
    root.traverse((obj) => { if (obj.isSkinnedMesh) skinned = obj; });
    if (!skinned || !skinned.skeleton) throw new Error('GLB missing SkinnedMesh/skeleton');

    this.skeleton = skinned.skeleton;
    this.boneByName.clear();
    this.boneIndexByName.clear();
    const bindWorld = new Map();

    this.skeleton.bones.forEach((b, idx) => {
      this.boneByName.set(b.name, b);
      this.boneIndexByName.set(b.name, idx);
      b.matrixAutoUpdate = false;
      const bw = new THREE.Matrix4().copy(this.skeleton.boneInverses[idx]).invert();
      bindWorld.set(b.name, bw);
    });

    const wristBind = bindWorld.get('wrist');
    const wristBindInv = new THREE.Matrix4().copy(wristBind).invert();

    this.bindLocal.clear();
    for (const [name, bw] of bindWorld.entries()) {
      this.bindLocal.set(name, new THREE.Matrix4().multiplyMatrices(wristBindInv, bw));
    }

    const dist = (a, b) => {
      const pa = new THREE.Vector3().setFromMatrixPosition(this.bindLocal.get(a));
      const pb = new THREE.Vector3().setFromMatrixPosition(this.bindLocal.get(b));
      return pa.distanceTo(pb);
    };
    this.boneLengths = {
      thumb:  [dist('thumb-metacarpal', 'thumb-phalanx-proximal'), dist('thumb-phalanx-proximal', 'thumb-phalanx-distal'), dist('thumb-phalanx-distal', 'thumb-tip')],
      index:  [dist('index-finger-phalanx-proximal', 'index-finger-phalanx-intermediate'), dist('index-finger-phalanx-intermediate', 'index-finger-phalanx-distal'), dist('index-finger-phalanx-distal', 'index-finger-tip')],
      middle: [dist('middle-finger-phalanx-proximal', 'middle-finger-phalanx-intermediate'), dist('middle-finger-phalanx-intermediate', 'middle-finger-phalanx-distal'), dist('middle-finger-phalanx-distal', 'middle-finger-tip')],
      ring:   [dist('ring-finger-phalanx-proximal', 'ring-finger-phalanx-intermediate'), dist('ring-finger-phalanx-intermediate', 'ring-finger-phalanx-distal'), dist('ring-finger-phalanx-distal', 'ring-finger-tip')],
      pinky:  [dist('pinky-finger-phalanx-proximal', 'pinky-finger-phalanx-intermediate'), dist('pinky-finger-phalanx-intermediate', 'pinky-finger-phalanx-distal'), dist('pinky-finger-phalanx-distal', 'pinky-finger-tip')],
    };

    this.palmAnchors = {};
    for (const fn of FINGER_NAMES) {
      const ch = JOINT_CHAINS[fn];
      this.palmAnchors[fn] = {
        metaPos: new THREE.Vector3().setFromMatrixPosition(this.bindLocal.get(ch[0])),
        mcpPos:  new THREE.Vector3().setFromMatrixPosition(this.bindLocal.get(ch[1])),
      };
    }

    // Save exact bind-pose thumb directions & dorsal axes for zero-twist swing-only rotation
    this.thumbBindDirs = [];
    this.thumbBindUps = [];
    const tChain = JOINT_CHAINS.thumb;
    for (let k = 0; k < 3; k++) {
      const mA = this.bindLocal.get(tChain[k]);
      const mB = this.bindLocal.get(tChain[k + 1]);
      const pA = new THREE.Vector3().setFromMatrixPosition(mA);
      const pB = new THREE.Vector3().setFromMatrixPosition(mB);
      this.thumbBindDirs.push(pB.clone().sub(pA).normalize());
      this.thumbBindUps.push(new THREE.Vector3().setFromMatrixColumn(mA, 1).normalize());
    }

    skinned.material = this.ghostMat;
    skinned.frustumCulled = false;
    skinned.renderOrder = 2;
    this.visMesh = skinned;

    const depthSkinned = new THREE.SkinnedMesh(skinned.geometry, this.depthMat);
    depthSkinned.bind(this.skeleton, skinned.bindMatrix);
    depthSkinned.frustumCulled = false;
    depthSkinned.renderOrder = 1;
    this.depthMesh = depthSkinned;

    this.group.add(root);
    this.group.add(depthSkinned);
    this.loaded = true;
  }

  setMode(mode) {
    this.mode = mode;
    if (!this.loaded) return;
    if (mode === 'solid') {
      this.visMesh.material = this.solidMat;
      this.depthMesh.visible = false;
      this.group.visible = true;
    } else if (mode === 'ghost') {
      this.visMesh.material = this.ghostMat;
      this.depthMesh.visible = true;
      this.group.visible = true;
    } else {
      this.group.visible = false;
    }
  }

  solveFingerPlanarIK(targetR, targetY, L1, L2, L3, rom) {
    let mcp = 0.42;
    let pip = 0.60;
    const dipRatio = 0.62;

    const evalTip = (a1, a2) => {
      const t1 = a1;
      const t2 = a1 + a2;
      const t3 = t2 + a2 * dipRatio;
      const r = L1 * Math.cos(t1) + L2 * Math.cos(t2) + L3 * Math.cos(t3);
      const y = -(L1 * Math.sin(t1) + L2 * Math.sin(t2) + L3 * Math.sin(t3));
      return [r, y];
    };

    for (let iter = 0; iter < 12; iter++) {
      const [r, y] = evalTip(mcp, pip);
      const er = targetR - r;
      const ey = targetY - y;
      if (er * er + ey * ey < 1e-8) break;

      const t1 = mcp;
      const t2 = mcp + pip;
      const t3 = t2 + pip * dipRatio;
      const s1 = Math.sin(t1), c1 = Math.cos(t1);
      const s2 = Math.sin(t2), c2 = Math.cos(t2);
      const s3 = Math.sin(t3), c3 = Math.cos(t3);

      const dr_d1 = -L1 * s1 - L2 * s2 - L3 * s3;
      const dy_d1 = -L1 * c1 - L2 * c2 - L3 * c3;
      const dr_d2 = -L2 * s2 - L3 * (1 + dipRatio) * s3;
      const dy_d2 = -L2 * c2 - L3 * (1 + dipRatio) * c3;

      const lam = 0.00012;
      const a = dr_d1 * dr_d1 + dy_d1 * dy_d1 + lam;
      const b = dr_d1 * dr_d2 + dy_d1 * dy_d2;
      const d = dr_d2 * dr_d2 + dy_d2 * dy_d2 + lam;
      const det = a * d - b * b;
      if (Math.abs(det) < 1e-12) break;

      const g1 = dr_d1 * er + dy_d1 * ey;
      const g2 = dr_d2 * er + dy_d2 * ey;
      mcp = clamp(mcp + clamp((d * g1 - b * g2) / det, -0.38, 0.38), rom.mcpMin, rom.mcpMax);
      pip = clamp(pip + clamp((-b * g1 + a * g2) / det, -0.38, 0.38), rom.pipMin, rom.pipMax);
    }
    return { mcp, pip, dip: pip * dipRatio };
  }

  solveThumbIK(targetLocal, cmcPos, L0, L1, L2) {
    const toT = _v4.subVectors(targetLocal, cmcPos);
    const totalL = L0 + L1 + L2;
    const dist = clamp(toT.length(), totalL * 0.42, totalL * 0.997);
    const dir = _v5.copy(toT).normalize();
    const radialSign = -this.sign;

    const archDir = new THREE.Vector3(radialSign * 0.36, 0.93, 0.05).normalize();
    archDir.addScaledVector(dir, -archDir.dot(dir));
    if (archDir.lengthSq() < 1e-5) archDir.set(0, 1, 0);
    archDir.normalize();

    const ipBend = 0.14;
    const effB = Math.sqrt(L1 * L1 + L2 * L2 + 2 * L1 * L2 * Math.cos(ipBend));
    const cosA = clamp((L0 * L0 + dist * dist - effB * effB) / (2 * L0 * dist), -0.99, 0.99);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

    const pProx = cmcPos.clone().addScaledVector(dir, L0 * cosA).addScaledVector(archDir, L0 * sinA);

    const toT2 = targetLocal.clone().sub(pProx);
    const d2 = clamp(toT2.length(), (L1 + L2) * 0.48, (L1 + L2) * 0.998);
    const dir2 = toT2.normalize();
    const arch2 = archDir.clone().addScaledVector(dir2, -archDir.dot(dir2));
    if (arch2.lengthSq() < 1e-5) arch2.set(0, 1, 0);
    arch2.normalize();
    const cosB = clamp((L1 * L1 + d2 * d2 - L2 * L2) / (2 * L1 * d2), -0.99, 0.99);
    const sinB = Math.sqrt(Math.max(0, 1 - cosB * cosB));

    const pDist = pProx.clone().addScaledVector(dir2, L1 * cosB).addScaledVector(arch2, L1 * sinB);

    const tipDir = targetLocal.clone().sub(pDist);
    if (tipDir.lengthSq() < 1e-6) tipDir.copy(dir2);
    else tipDir.normalize();
    const pTip = pDist.clone().addScaledVector(tipDir, L2);

    return { p0: cmcPos.clone(), p1: pProx, p2: pDist, p3: pTip };
  }

  update(beat, dtSec, handNotes, keyLayout, activePitchFn, isLearnWait, learnStep) {
    if (!this.loaded) return;
    const isRH = this.isRH;
    const sign = this.sign;

    // 1. Gather currently sounding notes & next upcoming chord (filtering stale passing notes/glissandos!)
    const rawActive = [];
    const nextByF = new Map();
    let nextBeat = Infinity;
    let prevAnchorX = null;
    let latestActiveBeat = -1;

    let lo = 0, hi = handNotes.length;
    const scanFrom = Math.max(0, beat - 4.0);
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (handNotes[mid].b < scanFrom) lo = mid + 1; else hi = mid;
    }

    for (let i = lo; i < handNotes.length; i++) {
      const n = handNotes[i];
      if (n.b > beat + 2.2) break;
      const p = activePitchFn(n);
      const f = clamp(n.f || 1, 1, 5);
      const visDur = Math.max(Math.min(n.d, 0.14), Math.min(n.d, 1.8));
      const isLearnTarget = isLearnWait && learnStep && Math.abs(n.b - learnStep.beat) <= 0.045;
      if ((n.b <= beat + 0.025 && n.b + visDur > beat + 0.005) || isLearnTarget) {
        if (n.b > latestActiveBeat) latestActiveBeat = n.b;
        rawActive.push({ n, p, f, press: isLearnTarget ? 0.85 : 1.0, age: Math.max(0, beat - n.b), dur: visDur });
      } else if (n.b > beat + 0.025) {
        if (n.b < nextBeat - 0.045) {
          nextBeat = n.b;
          nextByF.clear();
          nextByF.set(f, { n, p, f, dt: n.b - beat });
        } else if (Math.abs(n.b - nextBeat) <= 0.045) {
          nextByF.set(f, { n, p, f, dt: n.b - beat });
        }
      } else if (n.b < beat) {
        const kw = keyWorldXZ(p, keyLayout);
        prevAnchorX = kw.x - sign * REST_FINGER_X[f];
      }
    }

    const activeByF = new Map();
    let latestCenterX = 0, latestCnt = 0;
    for (const item of rawActive) {
      if (item.n.b >= latestActiveBeat - 0.045) {
        latestCenterX += keyWorldXZ(item.p, keyLayout).x;
        latestCnt++;
      }
    }
    if (latestCnt > 0) latestCenterX /= latestCnt;

    for (const item of rawActive) {
      const isLatest = item.n.b >= latestActiveBeat - 0.045;
      if (!isLatest) {
        const ix = keyWorldXZ(item.p, keyLayout).x;
        if (item.n.d < 0.45 || Math.abs(ix - latestCenterX) > 0.14) continue;
      }
      const prev = activeByF.get(item.f);
      if (!prev || item.n.b >= prev.n.b) activeByF.set(item.f, item);
    }

    // 2. Compute optimal palm/wrist 3D pose directly calibrated to exact active chord geometry!
    let sumX = 0, sumW = 0, blackCnt = 0, pressCount = 0;
    let activeSpanMin = Infinity, activeSpanMax = -Infinity;
    let tiltMoment = 0;
    let thumbOnBlack = false, pinkyOnBlack = false;
    let hasThumb = false, hasPinky = false;

    for (const [f, info] of activeByF.entries()) {
      const kw = keyWorldXZ(info.p, keyLayout);
      const w = (f === 1 || f === 5) ? 1.55 : 1.0;
      sumX += (kw.x - sign * REST_FINGER_X[f]) * w;
      sumW += w;
      if (kw.isBlk) {
        blackCnt++;
        if (f === 1) thumbOnBlack = true;
        if (f === 5) pinkyOnBlack = true;
      }
      if (f === 1) hasThumb = true;
      if (f === 5) hasPinky = true;
      pressCount++;
      activeSpanMin = Math.min(activeSpanMin, kw.x);
      activeSpanMax = Math.max(activeSpanMax, kw.x);
      tiltMoment += (REST_FINGER_X[f] * sign) * w;
    }

    const chordSpan = pressCount >= 2 ? (activeSpanMax - activeSpanMin) : 0;
    let targetWristX;
    if (pressCount >= 2 && chordSpan >= 0.070) {
      // Wide octaves bias slightly further toward pinky (+11mm) so pinky strikes straight down with ZERO ulnar twist!
      const pinkyBias = chordSpan >= 0.140 ? 0.011 : 0.006;
      const midKeys = (activeSpanMin + activeSpanMax) * 0.5 + sign * pinkyBias;
      targetWristX = midKeys * 0.72 + (sumX / sumW) * 0.28;
    } else if (pressCount > 0) {
      targetWristX = sumX / sumW;
    } else {
      const antBlend = nextBeat < Infinity ? smoothstep(0.85, 0.05, nextBeat - beat) : 0;
      if (nextByF.size > 0 && antBlend > 0.04) {
        let nxSum = 0, nxCnt = 0;
        for (const [f, info] of nextByF.entries()) {
          const kw = keyWorldXZ(info.p, keyLayout);
          nxSum += (kw.x - sign * REST_FINGER_X[f]);
          nxCnt++;
          if (kw.isBlk) blackCnt += 0.5;
        }
        const nextX = nxSum / nxCnt;
        const baseX = prevAnchorX !== null ? prevAnchorX : nextX;
        targetWristX = baseX + (nextX - baseX) * antBlend;
      } else {
        targetWristX = prevAnchorX !== null ? prevAnchorX : (isRH ? 0.08 : -0.22);
      }
    }

    // Calibrated wrist depth for HAND_SCALE=1.24:
    // White chords sit at z ~ 0.160m so thumb hits +0.036m effortlessly AND middle finger never approaches the fallboard (-0.059m)!
    // Black chords slide forward only ~26mm (to 0.132m) while idle fingers curl cleanly away from the fallboard!
    const hasBlack = blackCnt > 0.25;
    const spanForward = smoothstep(0.080, 0.175, chordSpan) * 0.015;
    const blackShift = hasBlack ? ((thumbOnBlack && pinkyOnBlack) ? 0.034 : (thumbOnBlack ? 0.028 : (pinkyOnBlack ? 0.022 : 0.018))) : 0.0;
    const targetWristZ = clamp(0.160 - spanForward - blackShift, 0.120, 0.164);
    const targetWristY = (pressCount > 0 ? 0.044 : 0.052) + (hasBlack ? 0.009 : 0.0) - spanForward * 0.20;
    const targetRoll = pressCount > 0 ? clamp(-tiltMoment / Math.max(1, pressCount) * 1.4, -0.10, 0.10) : 0;
    const targetYaw = (pressCount >= 2 && chordSpan >= 0.09)
      ? 0
      : clamp((targetWristX - this.wristPos.x) * 0.8, -0.13, 0.13);
    const targetPitch = pressCount > 0 ? -0.05 : -0.02;

    const alphaFast = 1 - Math.exp(-Math.min(0.08, Math.max(0.004, dtSec)) * 28.0);
    const alphaMed  = 1 - Math.exp(-Math.min(0.08, Math.max(0.004, dtSec)) * 18.0);
    if (dtSec <= 0 || dtSec > 0.25) {
      this.wristPos.set(targetWristX, targetWristY, targetWristZ);
      this.wristYaw = targetYaw;
      this.wristRoll = targetRoll;
      this.wristPitch = targetPitch;
    } else {
      this.wristPos.x += (targetWristX - this.wristPos.x) * alphaFast;
      this.wristPos.y += (targetWristY - this.wristPos.y) * alphaMed;
      this.wristPos.z += (targetWristZ - this.wristPos.z) * alphaFast;
      this.wristYaw   += (targetYaw   - this.wristYaw)   * alphaMed;
      this.wristRoll  += (targetRoll  - this.wristRoll)  * alphaMed;
      this.wristPitch += (targetPitch - this.wristPitch) * alphaMed;
    }

    _e1.set(this.wristPitch, this.wristYaw, this.wristRoll, 'YXZ');
    _q1.setFromEuler(_e1);
    const handWorldMat = _m1.compose(this.wristPos, _q1, _v1.set(HAND_SCALE, HAND_SCALE, HAND_SCALE));
    const handWorldInv = _m2.copy(handWorldMat).invert();

    const wristBone = this.boneByName.get('wrist');
    wristBone.matrix.copy(handWorldMat);
    wristBone.matrixWorld.copy(handWorldMat);

    this.diag.maxBoneLenErrMm = 0;
    this.diag.maxTipErrMm = 0;
    this.diag.minInterFingerMm = 999;
    this.diag.activeTips = {};

    // Clear per-bone glow array (wrist/palm stay softly dimmed at 0.0 -> wispy silhouette in Ghost!)
    this.boneGlowArr.fill(0);

    // 3. Compute exact fingertip goals + anti-collision monotonic spacing!
    const goals = {};
    const isFixed = {};
    for (let f = 1; f <= 5; f++) {
      const act = activeByF.get(f);
      const nxt = nextByF.get(f);
      const fState = this.fingerStates[f];
      const goal = new THREE.Vector3();
      let wantPress = 0;
      let wantGlow = 0.0;
      let explicit = false;

      if (act) {
        const kw = keyWorldXZ(act.p, keyLayout);
        const attack = smoothstep(0.0, 0.04, act.age);
        const relPhase = act.dur > 0.12 ? smoothstep(act.dur, act.dur - 0.05, act.age) : 1.0;
        const pressDepth = 0.0075 * act.press * (0.65 + 0.35 * attack) * relPhase;
        // White keys struck cleanly on open lower pad (clear of black keys & cleanly inside bottom frame!)
        // Black keys struck cleanly on lower ~74% pad (50mm safely below crimson fallboard!)
        const tipZ = kw.isBlk
          ? (kw.z + (f === 1 ? 0.005 : 0.001))
          : (hasBlack ? (f === 1 ? 0.022 : 0.010) : (f === 1 ? 0.028 : (f === 5 ? 0.026 : 0.029)));
        goal.set(kw.x, kw.yBase + PAD_RADIUS_M - pressDepth, tipZ);
        wantPress = act.press;
        wantGlow = 1.0;
        explicit = true;
        isFixed[f] = true;
        fState.activeMidi = act.p;
      } else if (nxt && nxt.dt <= 0.50) {
        const kw = keyWorldXZ(nxt.p, keyLayout);
        const desc = smoothstep(0.22, 0.0, nxt.dt);
        const hoverY = kw.yBase + PAD_RADIUS_M + 0.015 * (1 - desc * 0.72);
        const tipZ = kw.isBlk
          ? (kw.z + 0.003)
          : (hasBlack ? 0.010 : (f === 1 ? 0.028 : (f === 5 ? 0.026 : 0.029)));
        goal.set(kw.x, hoverY, tipZ);
        wantPress = desc * 0.25;
        wantGlow = 0.22 + desc * 0.32;
        explicit = true;
        isFixed[f] = false;
        fState.activeMidi = nxt.p;
      } else {
        // Gracefully curled Chopin-arch idle fingers tucked well INSIDE keyboard (never near the fallboard!)
        const restX = this.wristPos.x + sign * REST_FINGER_X[f];
        const rawRestZ = this.wristPos.z - (f === 1 ? 0.105 : (f === 5 ? 0.112 : 0.118));
        const restZ = Math.max(hasBlack ? 0.024 : 0.028, rawRestZ);
        const restY = (hasBlack ? 0.024 : 0.022) + (f === 3 ? 0.002 : 0.0);
        goal.set(restX, restY, restZ);
        wantPress = 0;
        wantGlow = 0.0;
        isFixed[f] = false;
        fState.activeMidi = null;
      }
      goals[f] = { goal, wantPress, wantGlow, explicit };
    }

    // Strict anti-clipping monotonic X spacing guardrail (min 20.5mm between adjacent fingertips!)
    const MIN_GAP_M = 0.0205;
    for (let pass = 0; pass < 3; pass++) {
      for (let f = 1; f < 5; f++) {
        const a = goals[f].goal;
        const b = goals[f + 1].goal;
        const gap = (b.x - a.x) * sign;
        if (gap < MIN_GAP_M) {
          const push = MIN_GAP_M - gap;
          if (isFixed[f] && !isFixed[f + 1]) {
            b.x += sign * push;
            b.y = Math.max(b.y, 0.030);
          } else if (!isFixed[f] && isFixed[f + 1]) {
            a.x -= sign * push;
            a.y = Math.max(a.y, 0.030);
          } else if (!isFixed[f] && !isFixed[f + 1]) {
            a.x -= sign * push * 0.5;
            b.x += sign * push * 0.5;
          }
        }
      }
    }

    const solvedTipsWorld = [];

    // 4. Solve clamped constant-length IK for all 5 fingers, drive per-bone glow + contact discs!
    for (let f = 1; f <= 5; f++) {
      const fn = FINGER_NAMES[f - 1];
      const chain = JOINT_CHAINS[fn];
      const fState = this.fingerStates[f];
      const act = activeByF.get(f);
      const { goal, wantPress, wantGlow, explicit } = goals[f];

      if (dtSec <= 0 || dtSec > 0.25) {
        fState.targetWorld.copy(goal);
        fState.press = wantPress;
        fState.glow = wantGlow;
      } else {
        const fAlpha = explicit ? Math.min(1, alphaFast * 1.45) : alphaMed;
        fState.targetWorld.lerp(goal, fAlpha);
        fState.press += (wantPress - fState.press) * fAlpha;
        fState.glow += (wantGlow - fState.glow) * Math.min(1, alphaFast * 1.3);
      }

      // Write per-bone active glow weight for Ghost shader (phalanges & tip light up brightly; metacarpal subtle fade!)
      for (let k = 0; k < chain.length; k++) {
        const bi = this.boneIndexByName.get(chain[k]);
        if (bi !== undefined) {
          const segWeight = k === 0 ? 0.28 : (k === 1 ? 0.78 : 1.0);
          this.boneGlowArr[bi] = fState.glow * segWeight;
        }
      }

      const targetLocal = fState.targetWorld.clone().applyMatrix4(handWorldInv);
      let tipW, distW, dorsalW;

      if (f === 1) {
        const cmcPos = this.palmAnchors.thumb.metaPos;
        const [L0, L1, L2] = this.boneLengths.thumb;
        const sol = this.solveThumbIK(targetLocal, cmcPos, L0, L1, L2);
        const pts = [sol.p0, sol.p1, sol.p2, sol.p3];

        const lens = [L0, L1, L2];
        for (let k = 0; k < 3; k++) {
          const errMm = Math.abs(pts[k].distanceTo(pts[k + 1]) - lens[k]) * HAND_SCALE * 1000;
          if (errMm > this.diag.maxBoneLenErrMm) this.diag.maxBoneLenErrMm = errMm;
        }

        const localMat = new THREE.Matrix4();
        const qSwing = new THREE.Quaternion();
        let lastUp = new THREE.Vector3(0, 1, 0);
        for (let k = 0; k < 4; k++) {
          const b = this.boneByName.get(chain[k]);
          if (k < 3) {
            const posedDir = pts[k + 1].clone().sub(pts[k]).normalize();
            qSwing.setFromUnitVectors(this.thumbBindDirs[k], posedDir);
            lastUp = this.thumbBindUps[k].clone().applyQuaternion(qSwing).normalize();
            buildOrthonormalBoneMatrix(pts[k], pts[k + 1], lastUp, localMat);
          } else {
            buildOrthonormalBoneMatrix(pts[2], pts[3], lastUp, localMat);
            localMat.setPosition(pts[3]);
          }
          b.matrix.multiplyMatrices(handWorldMat, localMat);
          b.matrixWorld.copy(b.matrix);
        }

        tipW = pts[3].clone().applyMatrix4(handWorldMat);
        distW = pts[2].clone().applyMatrix4(handWorldMat);
        dorsalW = lastUp.clone().transformDirection(handWorldMat).normalize();
        solvedTipsWorld.push({ f, pos: tipW });
        if (act) {
          const err = tipW.distanceTo(fState.targetWorld) * 1000;
          if (err > this.diag.maxTipErrMm) this.diag.maxTipErrMm = err;
          this.diag.activeTips[f] = { midi: act.p, errMm: +err.toFixed(1) };
        }
      } else {
        const metaPos = this.palmAnchors[fn].metaPos;
        const mcpPosBase = this.palmAnchors[fn].mcpPos;
        const [L1, L2, L3] = this.boneLengths[fn];
        const rom = FINGER_ROM[fn];

        const dx0 = (targetLocal.x - mcpPosBase.x) * sign;
        const dz0 = -(targetLocal.z - mcpPosBase.z);
        const rawAbd = Math.atan2(dx0, Math.max(0.022, dz0));
        const abd = clamp(rawAbd, rom.abdMin, rom.abdMax);

        // Gentle palm fan (0.07) avoids any ulnar palm bulge on wide octaves while keeping metacarpal tension natural!
        const metaShare = (f === 5 || f === 2) ? 0.07 : 0.04;
        const metaYaw = -abd * sign * metaShare;
        _q2.setFromAxisAngle(_yAxis, metaYaw);

        const metaBone = this.boneByName.get(chain[0]);
        const metaBind = this.bindLocal.get(chain[0]);
        const metaLocal = _m3.copy(metaBind);
        if (Math.abs(metaYaw) > 0.002) {
          // Rotate metacarpal slightly around its proximal base `metaPos`
          const relM = new THREE.Matrix4().makeTranslation(-metaPos.x, -metaPos.y, -metaPos.z);
          const rotM = new THREE.Matrix4().makeRotationFromQuaternion(_q2);
          const backM = new THREE.Matrix4().makeTranslation(metaPos.x, metaPos.y, metaPos.z);
          metaLocal.premultiply(relM).premultiply(rotM).premultiply(backM);
        }
        metaBone.matrix.multiplyMatrices(handWorldMat, metaLocal);
        metaBone.matrixWorld.copy(metaBone.matrix);

        // Compute slightly fanned MCP position matching the rotated metacarpal
        const mcpPos = mcpPosBase.clone().sub(metaPos).applyQuaternion(_q2).add(metaPos);

        const dx = (targetLocal.x - mcpPos.x) * sign;
        const dy = targetLocal.y - mcpPos.y;
        const dz = -(targetLocal.z - mcpPos.z);
        const abdFinal = clamp(Math.atan2(dx, Math.max(0.020, dz)), rom.abdMin, rom.abdMax);

        const cosA = Math.cos(abdFinal), sinA = Math.sin(abdFinal);
        const targetR = Math.max(0.016, dz * cosA + dx * sinA);

        // On idle fingers during black-key chords, enforce gentle curl so knuckles stay safely tucked below fallboard
        const effRom = (!act && !explicit && hasBlack)
          ? { ...rom, pipMin: Math.max(rom.pipMin, 48 * DEG) }
          : rom;
        const { mcp, pip, dip } = this.solveFingerPlanarIK(targetR, dy, L1, L2, L3, effRom);

        // Strictly planar 1-DOF hinge flexion along (fwdX, y, fwdZ) — ZERO sideways banana-bending!
        const fwdX = sinA * sign;
        const fwdZ = -cosA;
        const t1 = mcp;
        const t2 = mcp + pip;
        const t3 = t2 + dip;

        const p0 = mcpPos.clone();
        const p1 = p0.clone().add(new THREE.Vector3(fwdX * L1 * Math.cos(t1), -L1 * Math.sin(t1), fwdZ * L1 * Math.cos(t1)));
        const p2 = p1.clone().add(new THREE.Vector3(fwdX * L2 * Math.cos(t2), -L2 * Math.sin(t2), fwdZ * L2 * Math.cos(t2)));
        const p3 = p2.clone().add(new THREE.Vector3(fwdX * L3 * Math.cos(t3), -L3 * Math.sin(t3), fwdZ * L3 * Math.cos(t3)));
        const pts = [p0, p1, p2, p3];

        const lens = [L1, L2, L3];
        for (let k = 0; k < 3; k++) {
          const errMm = Math.abs(pts[k].distanceTo(pts[k + 1]) - lens[k]) * HAND_SCALE * 1000;
          if (errMm > this.diag.maxBoneLenErrMm) this.diag.maxBoneLenErrMm = errMm;
        }

        const dorsal1 = new THREE.Vector3(fwdX * Math.sin(t1), Math.cos(t1), fwdZ * Math.sin(t1)).normalize();
        const dorsal2 = new THREE.Vector3(fwdX * Math.sin(t2), Math.cos(t2), fwdZ * Math.sin(t2)).normalize();
        const dorsal3 = new THREE.Vector3(fwdX * Math.sin(t3), Math.cos(t3), fwdZ * Math.sin(t3)).normalize();
        const dorsals = [dorsal1, dorsal2, dorsal3, dorsal3];

        const localMat = new THREE.Matrix4();
        for (let k = 0; k < 4; k++) {
          const b = this.boneByName.get(chain[k + 1]);
          if (k < 3) buildOrthonormalBoneMatrix(pts[k], pts[k + 1], dorsals[k], localMat);
          else {
            buildOrthonormalBoneMatrix(pts[2], pts[3], dorsals[2], localMat);
            localMat.setPosition(pts[3]);
          }
          b.matrix.multiplyMatrices(handWorldMat, localMat);
          b.matrixWorld.copy(b.matrix);
        }

        tipW = p3.clone().applyMatrix4(handWorldMat);
        distW = p2.clone().applyMatrix4(handWorldMat);
        dorsalW = dorsal3.clone().transformDirection(handWorldMat).normalize();
        solvedTipsWorld.push({ f, pos: tipW });
        if (act) {
          const err = tipW.distanceTo(fState.targetWorld) * 1000;
          if (err > this.diag.maxTipErrMm) this.diag.maxTipErrMm = err;
          this.diag.activeTips[f] = { midi: act.p, errMm: +err.toFixed(1) };
        }
      }

      // Place anatomical 3D fingernail plate cleanly on the dorsal tip of each finger in Solid mode!
      const nail = this.nailMeshes[f];
      if (nail) {
        if (this.mode === 'solid' && distW && dorsalW) {
          nail.visible = true;
          const nailPos = distW.clone().lerp(tipW, 0.56).addScaledVector(dorsalW, f === 1 ? 0.0072 : (f === 5 ? 0.0056 : 0.0064));
          const mNail = buildOrthonormalBoneMatrix(distW, tipW, dorsalW, _m3);
          nail.position.copy(nailPos);
          nail.quaternion.setFromRotationMatrix(mNail);
        } else {
          nail.visible = false;
        }
      }

      // Update key-surface fingertip contact halo (Ghost) or physically grounded cast AO shadow (Solid)!
      const disc = this.contactDiscs[f];
      const pressStrength = clamp(fState.press, 0, 1);
      if (act && pressStrength > 0.15) {
        const kw = keyWorldXZ(act.p, keyLayout);
        const cy = kw.yBase + 0.0005;
        if (this.mode === 'ghost') {
          disc.haloMesh.visible = true;
          disc.shadMesh.visible = false;
          disc.haloMesh.position.set(tipW.x, cy + 0.0007, tipW.z);
          const sc = kw.isBlk ? 0.66 : 0.86;
          disc.haloMesh.scale.set(sc, 1, sc);
          disc.haloMat.opacity = 0.60 * pressStrength;
        } else if (this.mode === 'solid') {
          disc.haloMesh.visible = false;
          disc.shadMesh.visible = true;
          // Cast realistic soft key-surface studio drop shadow shifted slightly opposite the upper-right key light!
          disc.shadMesh.position.set(tipW.x - 0.0045, cy, tipW.z + 0.0075);
          const sc = kw.isBlk ? 0.78 : 1.05;
          disc.shadMesh.scale.set(sc, 1, sc);
          disc.shadMat.opacity = 0.58 * pressStrength;
        } else {
          disc.haloMesh.visible = false;
          disc.shadMesh.visible = false;
        }
      } else {
        disc.haloMesh.visible = false;
        disc.shadMesh.visible = false;
      }
    }

    // Soft grounded palm ambient shadow cast onto the ivory keys in Solid mode
    if (this.palmShadow) {
      if (this.mode === 'solid') {
        this.palmShadow.visible = true;
        this.palmShadow.position.set(this.wristPos.x - 0.006, 0.0003, this.wristPos.z - 0.088);
      } else {
        this.palmShadow.visible = false;
      }
    }

    for (let i = 0; i < solvedTipsWorld.length; i++) {
      for (let j = i + 1; j < solvedTipsWorld.length; j++) {
        const dMm = solvedTipsWorld[i].pos.distanceTo(solvedTipsWorld[j].pos) * 1000;
        if (dMm < this.diag.minInterFingerMm) this.diag.minInterFingerMm = dMm;
      }
    }

    this.skeleton.update();
  }
}

// Per-Finger Active-vs-Idle Fresnel Crystal-Glass Shader!
// Idle palm & resting fingers drop to a 16-22% wispy silhouette; actively striking fingers glow vividly!
function createFresnelGhostMaterial(baseHex, rimHex, boneGlowUniform) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: baseHex,
    emissive: rimHex,
    emissiveIntensity: 0.10,
    roughness: 0.20,
    metalness: 0.02,
    clearcoat: 0.92,
    clearcoatRoughness: 0.14,
    transparent: true,
    opacity: 0.50,
    depthWrite: false,
    depthTest: true,
  });
  const rimCol = new THREE.Color(rimHex);
  const idleCol = new THREE.Color(0x9ab0c8);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: rimCol };
    shader.uniforms.uIdleColor = { value: idleCol };
    shader.uniforms.uBoneGlow = boneGlowUniform;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      '#include <common>\nuniform float uBoneGlow[25];\nvarying float vFingerGlow;'
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <skinning_vertex>',
      `
      #include <skinning_vertex>
      vFingerGlow = uBoneGlow[int(skinIndex.x)] * skinWeight.x
                  + uBoneGlow[int(skinIndex.y)] * skinWeight.y
                  + uBoneGlow[int(skinIndex.z)] * skinWeight.z
                  + uBoneGlow[int(skinIndex.w)] * skinWeight.w;
      `
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      '#include <common>\nuniform vec3 uRimColor;\nuniform vec3 uIdleColor;\nvarying float vFingerGlow;'
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      vec3 fNorm = normalize(vNormal);
      vec3 fView = normalize(vViewPosition);
      float fresnel = pow(1.0 - abs(dot(fNorm, fView)), 2.0);
      float act = clamp(vFingerGlow, 0.0, 1.0);
      vec3 idleRgb = mix(gl_FragColor.rgb * 0.58, uIdleColor * 0.95, fresnel * 0.65);
      vec3 activeRgb = mix(gl_FragColor.rgb * 1.15, uRimColor * 1.65, fresnel * 0.78);
      gl_FragColor.rgb = mix(idleRgb, activeRgb, act);
      float idleAlpha = clamp(0.11 + fresnel * 0.22, 0.10, 0.34);
      float activeAlpha = clamp(0.42 + fresnel * 0.50, 0.38, 0.92);
      gl_FragColor.a = mix(idleAlpha, activeAlpha, act);
      #include <dithering_fragment>
      `
    );
  };
  return mat;
}

// Sculpted Studio Human Skin Material with warm subsurface wrap-shading & subtle dorsal depth!
function createSolidSkinMaterial(skinHex, subHex) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: skinHex,
    emissive: subHex,
    emissiveIntensity: 0.14,
    roughness: 0.46,
    metalness: 0.0,
    sheen: 0.62,
    sheenRoughness: 0.44,
    sheenColor: new THREE.Color(0xffe7d6),
    clearcoat: 0.16,
    clearcoatRoughness: 0.36,
    transparent: false,
    depthWrite: true,
  });
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      // Warm skin subsurface grazing warmth + gentle dorsal micro-sculpting contrast!
      vec3 sNorm = normalize(vNormal);
      vec3 sView = normalize(vViewPosition);
      float sEdge = pow(1.0 - abs(dot(sNorm, sView)), 2.2);
      float sCrease = clamp(sNorm.y * 0.5 + 0.5, 0.0, 1.0);
      gl_FragColor.rgb *= mix(0.84, 1.05, sCrease);
      gl_FragColor.rgb += vec3(0.11, 0.042, 0.028) * sEdge;
      #include <dithering_fragment>
      `
    );
  };
  return mat;
}

export function createPianoHandOverlay(canvasEl, options = {}) {
  const assetBase = options.assetBase || '/piano1/assets';
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: canvasEl,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
      premultipliedAlpha: true,
    });
  } catch (e) {
    console.warn('[piano-hands] WebGL unavailable:', e);
    return { ready: false, setMode() {}, resize() {}, render() {}, getDiag() { return null; } };
  }

  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();

  const camera = new THREE.OrthographicCamera(-0.6, 0.6, 0.15, -0.15, 0.05, 4.0);
  const CAM_TILT = 22 * DEG;

  // Concert Studio 3-Point + Warm Subsurface Bounce Lighting
  scene.add(new THREE.HemisphereLight(0xf0f7ff, 0x2a1d17, 1.05));

  const keyLight = new THREE.DirectionalLight(0xfff6ea, 1.75);
  keyLight.position.set(0.32, 1.90, 0.65);
  scene.add(keyLight);

  const rimCyan = new THREE.DirectionalLight(0x7be4ff, 0.85);
  rimCyan.position.set(1.2, 0.70, -0.95);
  scene.add(rimCyan);

  const rimWarm = new THREE.DirectionalLight(0xffbb73, 0.80);
  rimWarm.position.set(-1.2, 0.70, -0.95);
  scene.add(rimWarm);

  const depthMat = new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: true,
    depthTest: true,
  });

  const haloTexRH = createRadialContactTexture('rgba(215, 250, 255, 0.95)', 'rgba(62, 198, 255, 0.55)', 'rgba(62, 198, 255, 0)', true);
  const haloTexLH = createRadialContactTexture('rgba(255, 240, 215, 0.95)', 'rgba(245, 154, 78, 0.55)', 'rgba(245, 154, 78, 0)', true);
  const shadowTex = createRadialContactTexture('rgba(4, 7, 14, 0.82)', 'rgba(4, 7, 14, 0.36)', 'rgba(4, 7, 14, 0)', false);

  const rhGlowUni = { value: new Float32Array(25) };
  const lhGlowUni = { value: new Float32Array(25) };

  const ghostRH = createFresnelGhostMaterial(0xc8f0ff, 0x4dd4ff, rhGlowUni);
  const ghostLH = createFresnelGhostMaterial(0xffe4c7, 0xffa652, lhGlowUni);
  const solidRH = createSolidSkinMaterial(0xe7b89a, 0x491f13);
  const solidLH = createSolidSkinMaterial(0xe4b496, 0x4c2113);

  const rh = new RiggedPianoHand(true, ghostRH, solidRH, depthMat, haloTexRH, shadowTex);
  const lh = new RiggedPianoHand(false, ghostLH, solidLH, depthMat, haloTexLH, shadowTex);
  // Link each hand's live Float32Array directly into its material's uniform!
  rh.boneGlowArr = rhGlowUni.value;
  rh.boneGlowUniform = rhGlowUni;
  lh.boneGlowArr = lhGlowUni.value;
  lh.boneGlowUniform = lhGlowUni;

  scene.add(rh.group);
  scene.add(lh.group);

  let mode = options.initialMode || 'ghost';
  let ready = false;
  let lastRenderTime = performance.now();
  let viewW = 1, viewH = 1, keysH = 100;

  const loader = new GLTFLoader();
  const loadWithFallback = (filename) => new Promise((resolve, reject) => {
    loader.load(`${assetBase}/${filename}`, resolve, undefined, () => {
      loader.load(`./assets/${filename}`, resolve, undefined, reject);
    });
  });

  Promise.all([loadWithFallback('hand-right.glb'), loadWithFallback('hand-left.glb')])
    .then(([gR, gL]) => {
      rh.attachGLTF(gR);
      lh.attachGLTF(gL);
      rh.setMode(mode);
      lh.setMode(mode);
      ready = true;
      if (options.onReady) options.onReady();
    })
    .catch((err) => { console.warn('[piano-hands] Failed to load hand GLBs:', err); });

  function updateCameraForLayout(widthPx, heightPx, keysHeightPx, keyLayout) {
    viewW = Math.max(1, widthPx);
    viewH = Math.max(1, heightPx);
    keysH = Math.max(40, keysHeightPx);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    renderer.setPixelRatio(dpr);
    renderer.setSize(viewW, viewH, false);

    if (!keyLayout || !keyLayout.ww) return;
    const c4 = keyLayout.map.get(60);
    const c4Px = c4 ? (c4.x + c4.w * 0.5) : viewW * 0.5;
    const metersPerPx = WHITE_W_M / keyLayout.ww;

    const leftM  = -c4Px * metersPerPx;
    const rightM = (viewW - c4Px) * metersPerPx;

    // Anchor world origin (z=0) at 56% up from keyboard bottom -> keeps octave thumbs completely inside keyboard frame
    // while black keys (-8mm) stay safely below the crimson fallboard!
    const strikeFromBottomPx = keysH * 0.56;
    const strikeFromTopPx = viewH - strikeFromBottomPx;
    camera.left = leftM;
    camera.right = rightM;
    camera.top = strikeFromTopPx * metersPerPx;
    camera.bottom = -strikeFromBottomPx * metersPerPx;
    camera.near = 0.05;
    camera.far = 4.0;

    const camDist = 1.6;
    camera.position.set(0, camDist * Math.cos(CAM_TILT), camDist * Math.sin(CAM_TILT));
    camera.up.set(0, Math.sin(CAM_TILT), -Math.cos(CAM_TILT)).normalize();
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  const api = {
    get ready() { return ready; },
    get mode() { return mode; },
    setMode(newMode) {
      mode = newMode;
      canvasEl.style.display = (mode === 'off') ? 'none' : 'block';
      rh.setMode(mode);
      lh.setMode(mode);
    },
    resize(widthPx, heightPx, keysHeightPx, keyLayout) {
      updateCameraForLayout(widthPx, heightPx, keysHeightPx, keyLayout);
    },
    render(beat, rhNotes, lhNotes, keyLayout, activePitchFn, handMode, isLearnWait, learnStep, forceSnap = false) {
      if (!ready || mode === 'off') return;
      const now = performance.now();
      const dtSec = forceSnap ? 0 : Math.min(0.1, (now - lastRenderTime) / 1000);
      lastRenderTime = now;

      rh.group.visible = (handMode === 'both' || handMode === 'rh');
      lh.group.visible = (handMode === 'both' || handMode === 'lh');

      if (rh.group.visible) rh.update(beat, dtSec, rhNotes, keyLayout, activePitchFn, isLearnWait, learnStep);
      if (lh.group.visible) lh.update(beat, dtSec, lhNotes, keyLayout, activePitchFn, isLearnWait, learnStep);

      renderer.render(scene, camera);
    },
    getDiag() {
      return { ready, mode, rh: rh.diag, lh: lh.diag };
    },
  };

  window.__HAND_RIG_DEBUG__ = api;
  return api;
}
