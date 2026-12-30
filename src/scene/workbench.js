import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ARButton } from 'three/examples/jsm/webxr/ARButton.js';
import { N8AOPass } from 'n8ao';
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from 'three-mesh-bvh';
import { ACTIONS } from './actions.js';
import { playClick, playLockClack, playMeterBeep, playSparkZap } from './audio.js';
import { makeBrushedMetalMap, makeEsdMatTexture } from './materials.js';
import { buildHangarAndLift } from './hangar.js';
import { buildOlaScooter, loadHeroScooter } from './olaScooter.js';
import { createPhysicsWorld } from './physics.js';
import { createMechanicHands } from './hands.js';
import {
  applyCamera,
  applyLook,
  applyMove,
  applyStickMove,
  applyStickTurn,
  applyXrRig,
  createLocomotionState,
  teleportToLook,
} from './locomotion.js';
import { computeVRTSS } from '../ui/assessment.js';

THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

// 3/4 eye-level mechanic camera looking into the EV Hangar & Ola scooter lift
const CAMERA_PRESETS = {
  overview: { pos: new THREE.Vector3(-1.72, 1.26, 1.38), target: new THREE.Vector3(-0.16, 0.88, -0.16) },
  isolation: { pos: new THREE.Vector3(-0.55, 1.32, 1.18), target: new THREE.Vector3(-0.42, 0.95, -0.12) },
  meter: { pos: new THREE.Vector3(0.64, 1.48, 1.72), target: new THREE.Vector3(0.54, 0.92, 0.34) },
};

const OBJECT_DISPLAY = {
  switch: { title: 'Scooter Key Switch', hint: 'Click to turn scooter ignition OFF' },
  charger_connector: { title: 'AC Charger Plug', hint: 'Click to unplug charger from scooter' },
  battery_connector: { title: 'Main Battery Plug (54V)', hint: 'Click to disconnect 54V pack' },
  lock: { title: 'LOTO Lockout Device', hint: 'Click to fit / verify lockout' },
  known_source: { title: 'Known 54V Proving Unit', hint: 'Click to prove multimeter (Live)' },
  work_point: { title: 'MCU Busbars (Work Point)', hint: 'Click to probe for 0 V (Dead)' },
  meter: { title: 'Digital Multimeter & Probes', hint: 'Click / press E to pick up test probes' },
  wrench: { title: 'Insulated Torque Wrench', hint: 'Pick Up (E) or Drop onto bay' },
  driver: { title: 'HV Insulated Screwdriver', hint: 'Pick Up (E) or Drop onto bay' },
};

function drawLabelCanvas(canvas, text, done = false) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = done ? 'rgba(6, 78, 59, 0.92)' : 'rgba(15, 23, 42, 0.9)';
  ctx.beginPath();
  ctx.roundRect(10, 14, canvas.width - 20, canvas.height - 28, 22);
  ctx.fill();
  ctx.strokeStyle = done ? '#22c55e' : 'rgba(148, 163, 184, 0.55)';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = done ? '#86efac' : '#f8fafc';
  ctx.font = 'bold 36px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(done ? `✓ ${text}` : text, canvas.width / 2, canvas.height / 2);
}

function makeLabelSprite(text, anisotropy) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  drawLabelCanvas(canvas, text, false);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: true }));
  sprite.scale.set(0.26, 0.064, 1);
  sprite.renderOrder = 10;

  return {
    sprite,
    setDone(done) {
      drawLabelCanvas(canvas, text, done);
      texture.needsUpdate = true;
    },
  };
}

function makeErrorSprite() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.fillStyle = '#dc2626';
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#fecaca';
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 62px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('✕', 64, 66);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false }));
  sprite.scale.set(0.13, 0.13, 1);
  sprite.renderOrder = 15;
  return sprite;
}

function makeDecalTexture(title, subtitle, bg, accent, anisotropy) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 512, 54);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 38);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 44px ui-monospace, monospace';
  ctx.fillText(subtitle, 256, 166);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

function makeMeterScreen(anisotropy) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return { ctx: canvas.getContext('2d'), texture };
}

function drawMeterScreen(screen, reading) {
  const { ctx, texture } = screen;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = reading && reading !== '---' && reading !== '0.0 V' ? '#fde047' : '#a3e635';
  ctx.fillRect(12, 12, 488, 232);
  ctx.fillStyle = '#020617';
  ctx.font = 'bold 118px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(reading || '---', 256, 132);
  texture.needsUpdate = true;
}

function makeSpatialBoard(anisotropy) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.35, 0.72),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true })
  );
  return { mesh, ctx, texture };
}

function drawSpatialBoard(board, view) {
  const { ctx, texture } = board;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fillRect(0, 0, 1024, 640);
  ctx.strokeStyle = view.done ? (view.verdict === 'SAFE' ? '#22c55e' : '#ef4444') : '#38bdf8';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 1008, 624);

  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(`SAFESTATE  |  ${view.mode.toUpperCase()}  |  ${view.elapsedSeconds}s`, 40, 70);

  ctx.fillStyle = view.voltage && view.voltage > 0 ? '#facc15' : '#a3e635';
  ctx.font = 'bold 68px ui-monospace, monospace';
  ctx.fillText(`METER: ${view.meterReading}`, 40, 168);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '28px system-ui, sans-serif';
  const wrap = (text) => {
    const lines = [];
    let line = '';
    for (const word of text.split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(candidate).width > 944) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) lines.push(line);
    return lines;
  };
  let textY = 220;
  for (const line of wrap(view.message || '')) {
    ctx.fillText(line, 40, textY);
    textY += 32;
  }
  if (view.hintText) {
    ctx.fillStyle = '#fde68a';
    textY += 8;
    for (const line of wrap(`HINT: ${view.hintText}`)) {
      ctx.fillText(line, 40, textY);
      textY += 32;
    }
  }
  if (view.done) {
    const score = view.report ? computeVRTSS(view.report) : null;
    ctx.fillStyle = view.verdict === 'SAFE' ? '#86efac' : '#fca5a5';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText(`${view.verdict || ''}  ${view.grade || ''}`, 40, 360);
    if (score) {
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText(`VRTSS ${Math.round(score.vrtss * 100)}%`, 40, 414);
    }
  } else {
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(40, 430, 280, 58);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 32px system-ui, sans-serif';
    ctx.fillText('SAFE TO WORK', 68, 470);
    if (view.mode === 'practice') {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(360, 430, 240, 58);
      ctx.strokeStyle = '#94a3b8';
      ctx.strokeRect(360, 430, 240, 58);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText('NEED HINT', 400, 470);
    }
  }

  ctx.fillStyle = view.mode === 'practice' ? '#0284c7' : '#1e293b';
  ctx.fillRect(40, 546, 220, 58);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('PRACTICE', 78, 584);
  ctx.fillStyle = view.mode === 'test' ? '#0284c7' : '#1e293b';
  ctx.fillRect(280, 546, 180, 58);
  ctx.fillStyle = '#f8fafc';
  ctx.fillText('TEST', 332, 584);
  ctx.fillStyle = '#334155';
  ctx.fillRect(480, 546, 200, 58);
  ctx.fillStyle = '#f8fafc';
  ctx.fillText('RESET', 530, 584);
  texture.needsUpdate = true;
}

function makeTube(points, radius, color) {
  const curve = new THREE.CatmullRomCurve3(points);
  const m = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 24, radius, 12, false),
    new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.1 })
  );
  m.castShadow = true;
  return m;
}

export async function createWorkbench(
  canvas,
  xrMount,
  { onAction, onHover, onRequestHint, onStartRound, onHeldChange }
) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  let currentDpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(currentDpr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.xr.enabled = true;

  const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const esdMatMap = makeEsdMatTexture(maxAnisotropy);
  const brushedRoughness = makeBrushedMetalMap(maxAnisotropy);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1b2430');
  scene.fog = new THREE.Fog('#1b2430', 11, 24);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 1.05;
  scene.add(new THREE.HemisphereLight(0xf8fafc, 0x334155, 0.55));

  const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 45);
  const playerRig = new THREE.Group();
  playerRig.name = 'player_rig';
  scene.add(playerRig);
  playerRig.add(camera);
  const hands = createMechanicHands(camera);
  const locomotion = createLocomotionState();
  teleportToLook(locomotion, CAMERA_PRESETS.overview.pos, CAMERA_PRESETS.overview.target);
  applyCamera(camera, locomotion, playerRig);
  const pressedKeys = Object.create(null);
  let pointerLocked = false;
  const xrVignette = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 1.6),
    new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0, depthTest: false })
  );
  xrVignette.position.set(0, 0, -0.6);
  xrVignette.renderOrder = 20;
  camera.add(xrVignette);

  // Hangar key light + cool side fill
  const keyLight = new THREE.DirectionalLight(0xfff7e8, 2.05);
  keyLight.position.set(2.5, 4.6, 3.0);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.bias = -0.0004;
  const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.42);
  rimLight.position.set(-2.8, 2.8, -2.5);
  scene.add(keyLight, rimLight);

  // MSAA + crisp N8AO + ACES OutputPass
  const msaaTarget = new THREE.WebGLRenderTarget(
    Math.max(1, Math.floor(window.innerWidth * currentDpr)),
    Math.max(1, Math.floor(window.innerHeight * currentDpr)),
    { samples: 4, type: THREE.HalfFloatType }
  );
  const composer = new EffectComposer(renderer, msaaTarget);
  const n8aoPass = new N8AOPass(scene, camera, window.innerWidth, window.innerHeight);
  n8aoPass.configuration.aoRadius = 0.36;
  n8aoPass.configuration.distanceFalloff = 0.65;
  n8aoPass.configuration.intensity = 1.45;
  n8aoPass.configuration.gammaCorrection = false;
  n8aoPass.setQualityMode('Medium');

  const outputPass = new OutputPass();
  composer.addPass(n8aoPass);
  composer.addPass(outputPass);

  let ppEnabled = true;

  // Build Hangar + Hydraulic Lift + Side Diagnostic Cart + Ola EV Scooter
  const { roomGroup, bayGroup } = buildHangarAndLift({
    anisotropy: maxAnisotropy,
    brushedRoughness,
    esdMatMap,
    makeDecalTexture,
  });
  scene.add(roomGroup);

  const worldGroup = new THREE.Group();
  worldGroup.add(bayGroup);
  scene.add(worldGroup);

  let hero;
  try {
    hero = await loadHeroScooter({
      anisotropy: maxAnisotropy,
      brushedRoughness,
    });
  } catch (err) {
    console.warn('Ola GLB failed to load, using fallback mesh', err);
    hero = buildOlaScooter({
      anisotropy: maxAnisotropy,
      brushedRoughness,
    });
  }
  const { scooter, deckY, baseZ, alloyMat, darkTrimMat, setBlueprintMode, setVariant } = hero;
  scooter.visible = true;
  worldGroup.add(scooter);

  const heroBlueprint = setBlueprintMode;
  const heroVariant = setVariant;
  heroVariant('gen3');

  const interactiveMeshes = [];
  const anchors = {};
  const labelControllers = {};

  function registerPart(key, group, labelText, labelPos, anchorPos, clickMeshes) {
    group.name = key;
    const labelCtrl = makeLabelSprite(labelText, maxAnisotropy);
    labelCtrl.sprite.position.copy(labelPos);
    group.add(labelCtrl.sprite);
    worldGroup.add(group);
    anchors[key] = anchorPos;
    labelCtrl.sprite.visible = false;
    labelControllers[key] = labelCtrl;
    for (const m of clickMeshes) {
      m.userData.objectKey = key;
      interactiveMeshes.push(m);
    }
  }

  // 1. 54V Battery recessed flush into the scooter's center floorboard bay
  const battery = new THREE.Group();
  battery.name = 'battery';
  const floorTray = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.024, 0.24, 2, 0.008), darkTrimMat);
  floorTray.position.set(-0.22, deckY + 0.26, baseZ);
  const packMesh = new THREE.Mesh(
    new RoundedBoxGeometry(0.32, 0.08, 0.2, 2, 0.012),
    new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.42, metalness: 0.35 })
  );
  packMesh.position.set(-0.22, deckY + 0.305, baseZ);
  packMesh.castShadow = true;
  const decal = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.1),
    new THREE.MeshBasicMaterial({ map: makeDecalTexture('HIGH VOLTAGE', '54V Li-ION', '#0f172a', '#facc15', maxAnisotropy) })
  );
  decal.rotation.x = -Math.PI / 2;
  decal.position.set(-0.22, deckY + 0.348, baseZ);
  const batLabel = makeLabelSprite('Battery (54V)', maxAnisotropy);
  batLabel.sprite.position.set(-0.22, deckY + 0.5, baseZ + 0.08);
  batLabel.sprite.visible = false;
  battery.add(floorTray, packMesh, decal, batLabel.sprite);
  worldGroup.add(battery);

  // 2. Ignition Key Switch mounted on upper inner apron below steering neck
  const switchGroup = new THREE.Group();
  const switchBase = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.044, 0.028, 20), alloyMat);
  switchBase.rotation.z = -Math.PI / 2;
  switchBase.position.set(-0.52, 1.24, -0.10);
  const switchRotor = new THREE.Group();
  switchRotor.position.set(-0.50, 1.24, -0.10);
  const keyBlade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.016, 0.01), alloyMat);
  keyBlade.position.x = 0.025;
  const keyFob = new THREE.Mesh(
    new RoundedBoxGeometry(0.036, 0.036, 0.018, 2, 0.005),
    new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.4 })
  );
  keyFob.position.x = 0.056;
  switchRotor.add(keyBlade, keyFob);
  switchGroup.add(switchBase, switchRotor);
  registerPart(
    'switch',
    switchGroup,
    'Key Switch',
    new THREE.Vector3(-0.56, 1.38, 0.02),
    new THREE.Vector3(-0.50, 1.24, -0.10),
    [switchBase, keyBlade, keyFob]
  );

  // 3. Main Battery Connector flush on right (+Z) edge of floorboard battery bay
  const batConnGroup = new THREE.Group();
  const batSocket = new THREE.Mesh(new RoundedBoxGeometry(0.075, 0.065, 0.06, 2, 0.008), darkTrimMat);
  batSocket.position.set(-0.12, deckY + 0.305, baseZ + 0.11);
  const batPlug = new THREE.Mesh(
    new RoundedBoxGeometry(0.088, 0.065, 0.095, 2, 0.01),
    new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.35 })
  );
  batPlug.position.set(-0.12, deckY + 0.305, baseZ + 0.16);
  batPlug.castShadow = true;
  batConnGroup.add(batSocket, batPlug);
  registerPart(
    'battery_connector',
    batConnGroup,
    'Battery Plug',
    new THREE.Vector3(-0.12, deckY + 0.48, baseZ + 0.22),
    new THREE.Vector3(-0.12, deckY + 0.305, baseZ + 0.16),
    [batPlug, batSocket]
  );

  // 4. Charger Brick solid on lift + Blue Plug in rear right-side charge port recess
  const chargerGroup = new THREE.Group();
  const chargerBrick = new THREE.Mesh(
    new RoundedBoxGeometry(0.24, 0.1, 0.16, 3, 0.012),
    new THREE.MeshStandardMaterial({ color: '#0369a1', roughness: 0.4, metalness: 0.15 })
  );
  chargerBrick.position.set(0.84, deckY + 0.05, baseZ + 0.30);
  chargerBrick.castShadow = true;
  const chargerLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.015, 12, 12),
    new THREE.MeshBasicMaterial({ color: '#ef4444' })
  );
  chargerLed.position.set(0.90, deckY + 0.104, baseZ + 0.33);
  const chargerPlug = new THREE.Mesh(
    new RoundedBoxGeometry(0.08, 0.06, 0.085, 2, 0.01),
    new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.35 })
  );
  chargerPlug.position.set(0.44, deckY + 0.40, baseZ + 0.21);
  const chargerCord = makeTube(
    [
      new THREE.Vector3(0.84, deckY + 0.07, baseZ + 0.26),
      new THREE.Vector3(0.70, deckY + 0.20, baseZ + 0.29),
      new THREE.Vector3(0.50, deckY + 0.36, baseZ + 0.25),
    ],
    0.011,
    '#0284c7'
  );
  chargerGroup.add(chargerBrick, chargerLed, chargerPlug, chargerCord);
  registerPart(
    'charger_connector',
    chargerGroup,
    'Charger Feed',
    new THREE.Vector3(0.48, deckY + 0.56, baseZ + 0.28),
    new THREE.Vector3(0.44, deckY + 0.40, baseZ + 0.21),
    [chargerBrick, chargerPlug, chargerCord]
  );

  // 5. LOTO Lock in yellow tray on Diagnostic Cart (x=0.14, y=0.78, z=0.68); snaps onto Battery Plug when fitted
  const lotoTray = new THREE.Mesh(
    new RoundedBoxGeometry(0.22, 0.02, 0.2, 2, 0.006),
    new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.55 })
  );
  lotoTray.position.set(0.1, 0.782, 0.68);
  worldGroup.add(lotoTray);

  const lockGroup = new THREE.Group();
  const lockClamp = new THREE.Group();
  const lockBody = new THREE.Mesh(
    new RoundedBoxGeometry(0.14, 0.1, 0.13, 3, 0.012),
    new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35 })
  );
  lockBody.castShadow = true;
  const lockShackle = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.01, 10, 20, Math.PI), alloyMat);
  lockShackle.position.y = 0.055;
  lockClamp.add(lockBody, lockShackle);
  lockClamp.position.set(0.1, 0.84, 0.68);
  lockGroup.add(lockClamp);
  registerPart(
    'lock',
    lockGroup,
    'LOTO Lock',
    new THREE.Vector3(0.04, 0.96, 0.82),
    new THREE.Vector3(0.1, 0.84, 0.68),
    [lockBody, lockShackle]
  );

  // 6. Tilted Multimeter + Probes on Diagnostic Cart (x=0.45, y=0.83, z=0.68)
  const meterGroup = new THREE.Group();
  const meterStand = new THREE.Group();
  meterStand.position.set(0.45, 0.825, 0.68);
  meterStand.rotation.x = -0.35;
  const meterBody = new THREE.Mesh(
    new RoundedBoxGeometry(0.22, 0.055, 0.31, 3, 0.012),
    new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.42 })
  );
  meterBody.castShadow = true;
  const meterScreen = makeMeterScreen(maxAnisotropy);
  drawMeterScreen(meterScreen, '---');
  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.165, 0.092),
    new THREE.MeshBasicMaterial({ map: meterScreen.texture })
  );
  screenMesh.rotation.x = -Math.PI / 2;
  screenMesh.position.set(0, 0.03, -0.065);
  const meterDial = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.018, 20), darkTrimMat);
  meterDial.position.set(0, 0.033, 0.04);
  meterStand.add(meterBody, screenMesh, meterDial);
  meterGroup.add(meterStand);
  registerPart(
    'meter',
    meterGroup,
    'Multimeter',
    new THREE.Vector3(0.62, 1.08, 0.78),
    new THREE.Vector3(0.45, 0.83, 0.68),
    [meterBody, meterDial, screenMesh]
  );

  function makeProbe(color, x) {
    const g = new THREE.Group();
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.016, 0.13, 12),
      new THREE.MeshStandardMaterial({ color, roughness: 0.4 })
    );
    handle.rotation.x = Math.PI / 2;
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.005, 0.055, 10), alloyMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = -0.09;
    g.add(handle, tip);
    g.position.set(x, 0.79, 0.68);
    worldGroup.add(g);
    return g;
  }
  const probeRestRed = new THREE.Vector3(0.61, 0.79, 0.68);
  const probeRestBlack = new THREE.Vector3(0.66, 0.79, 0.68);
  const redProbe = makeProbe('#ef4444', probeRestRed.x);
  const blackProbe = makeProbe('#1e293b', probeRestBlack.x);

  // 7. Known 54V Proving Unit on Diagnostic Cart (x=0.84, y=0.84, z=0.66)
  const knownGroup = new THREE.Group();
  const knownBox = new THREE.Mesh(
    new RoundedBoxGeometry(0.24, 0.12, 0.2, 3, 0.012),
    new THREE.MeshStandardMaterial({ color: '#5b21b6', roughness: 0.4 })
  );
  knownBox.position.set(0.84, 0.835, 0.66);
  knownBox.castShadow = true;
  const knownPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.2, 0.13),
    new THREE.MeshBasicMaterial({ map: makeDecalTexture('PROVING UNIT', '54V LIVE', '#3b0764', '#a855f7', maxAnisotropy) })
  );
  knownPlate.rotation.x = -Math.PI / 2;
  knownPlate.position.set(0.84, 0.897, 0.66);
  knownGroup.add(knownBox, knownPlate);
  registerPart(
    'known_source',
    knownGroup,
    'Known Source (54V)',
    new THREE.Vector3(0.86, 1.01, 0.8),
    new THREE.Vector3(0.84, 0.86, 0.66),
    [knownBox]
  );

  // 8. Controller / MCU Work Point on open right-side service hatch (visible & aligned to GLB chassis)
  const workGroup = new THREE.Group();
  const workBase = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.11, 0.055, 3, 0.01), darkTrimMat);
  workBase.position.set(0.22, deckY + 0.41, baseZ + 0.21);
  workBase.castShadow = true;
  const termMat = new THREE.MeshStandardMaterial({
    color: '#d97706',
    roughnessMap: brushedRoughness,
    metalness: 0.9,
    roughness: 0.22,
  });
  const termPos = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.042, 16), termMat);
  termPos.rotation.x = Math.PI / 2;
  termPos.position.set(0.18, deckY + 0.41, baseZ + 0.255);
  const termNeg = termPos.clone();
  termNeg.position.set(0.26, deckY + 0.41, baseZ + 0.255);
  const hvBusCable = makeTube(
    [
      new THREE.Vector3(-0.12, deckY + 0.305, baseZ + 0.13),
      new THREE.Vector3(0.05, deckY + 0.32, baseZ + 0.18),
      new THREE.Vector3(0.18, deckY + 0.39, baseZ + 0.21),
    ],
    0.012,
    '#f97316'
  );
  workGroup.add(workBase, termPos, termNeg, hvBusCable);
  registerPart(
    'work_point',
    workGroup,
    'Work Point',
    new THREE.Vector3(0.22, deckY + 0.56, baseZ + 0.32),
    new THREE.Vector3(0.22, deckY + 0.41, baseZ + 0.24),
    [workBase, termPos, termNeg]
  );

  // Verstraete-compliant non-tinting scaffolds
  const hintRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.07, 0.008, 12, 36),
    new THREE.MeshBasicMaterial({ color: '#f59e0b' })
  );
  hintRing.rotation.x = Math.PI / 2;
  hintRing.visible = false;
  worldGroup.add(hintRing);

  const hoverRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.14, 0.008, 10, 32),
    new THREE.MeshBasicMaterial({ color: '#38bdf8' })
  );
  hoverRing.rotation.x = Math.PI / 2;
  hoverRing.visible = false;
  worldGroup.add(hoverRing);

  const hintSpot = new THREE.SpotLight(0xfef08a, 4.0, 2.8, Math.PI / 7, 0.5);
  hintSpot.position.set(0, 2.5, 0);
  hintSpot.visible = false;
  worldGroup.add(hintSpot, hintSpot.target);

  const hintArrow = new THREE.Group();
  const arrowHead = new THREE.Mesh(
    new THREE.ConeGeometry(0.032, 0.07, 16),
    new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.7 })
  );
  arrowHead.rotation.x = Math.PI;
  const arrowShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.01, 0.01, 0.07, 12),
    new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.7 })
  );
  arrowShaft.position.y = 0.095;
  hintArrow.add(arrowHead, arrowShaft);
  hintArrow.visible = false;
  worldGroup.add(hintArrow);

  // Arc-flash sparks + AutoVRse hazard contour ring
  const sparkCount = 26;
  const sparkMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
  const sparkMeshes = [];
  const sparkVel = [];
  for (let i = 0; i < sparkCount; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.02), sparkMat);
    m.visible = false;
    worldGroup.add(m);
    sparkMeshes.push(m);
    sparkVel.push(new THREE.Vector3());
  }
  const sparkLight = new THREE.PointLight(0x60a5fa, 0, 2.8);
  sparkLight.position.set(0.30, 1.08, -0.08);
  worldGroup.add(sparkLight);
  let sparkLife = 0;

  const errorBadge = makeErrorSprite();
  errorBadge.visible = false;
  worldGroup.add(errorBadge);
  let errorBadgeLife = 0;
  let lastActionKey = null;

  const hazardContour = new THREE.Mesh(
    new THREE.RingGeometry(0.24, 0.31, 40),
    new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
  );
  hazardContour.rotation.x = -Math.PI / 2;
  hazardContour.position.set(0.30, 0.98, -0.08);
  hazardContour.visible = false;
  worldGroup.add(hazardContour);

  // Spatial 3D board for XR mode
  const spatialBoard = makeSpatialBoard(maxAnisotropy);
  spatialBoard.mesh.position.set(1.15, 1.45, 0.15);
  spatialBoard.mesh.rotation.y = -0.55;
  spatialBoard.mesh.visible = false;
  worldGroup.add(spatialBoard.mesh);

  function makeBoardHit(key, x, y, w, h) {
    const hit = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 })
    );
    hit.position.set(x, y, 0.01);
    hit.userData.objectKey = key;
    return hit;
  }
  const xrDeclareHit = makeBoardHit('xr_declare', -0.34, -0.04, 0.38, 0.08);
  const xrHintHit = makeBoardHit('xr_hint', 0.14, -0.04, 0.32, 0.08);
  const xrPracticeHit = makeBoardHit('xr_practice', -0.48, -0.29, 0.3, 0.08);
  const xrTestHit = makeBoardHit('xr_test', -0.19, -0.29, 0.24, 0.08);
  const xrResetHit = makeBoardHit('xr_reset', 0.09, -0.29, 0.27, 0.08);
  spatialBoard.mesh.add(xrDeclareHit, xrHintHit, xrPracticeHit, xrTestHit, xrResetHit);
  interactiveMeshes.push(xrDeclareHit, xrHintHit, xrPracticeHit, xrTestHit, xrResetHit);

  if (xrMount) {
    const arBtn = ARButton.createButton(renderer, { optionalFeatures: ['local-floor', 'hit-test'] });
    arBtn.className = 'xr-btn';
    xrMount.appendChild(arBtn);
  }

  const wrenchGroup = new THREE.Group();
  const wrenchShaft = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.012, 0.024, 2, 0.004), alloyMat);
  const wrenchJaw = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.014, 16), alloyMat);
  wrenchJaw.position.x = 0.1;
  wrenchShaft.userData.objectKey = 'wrench';
  wrenchJaw.userData.objectKey = 'wrench';
  interactiveMeshes.push(wrenchShaft, wrenchJaw);
  wrenchGroup.add(wrenchShaft, wrenchJaw);
  wrenchGroup.position.set(0.02, 0.8, 0.54);
  wrenchGroup.castShadow = true;

  const driverGroup = new THREE.Group();
  const driverHandle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.015, 0.11, 14),
    new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.45 })
  );
  driverHandle.rotation.z = Math.PI / 2;
  driverHandle.position.x = -0.055;
  const driverTip = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.12, 10), alloyMat);
  driverTip.rotation.z = Math.PI / 2;
  driverTip.position.x = 0.06;
  driverHandle.userData.objectKey = 'driver';
  driverTip.userData.objectKey = 'driver';
  interactiveMeshes.push(driverHandle, driverTip);
  driverGroup.add(driverHandle, driverTip);
  driverGroup.position.set(0.28, 0.8, 0.84);
  worldGroup.add(wrenchGroup, driverGroup);

  const physics = createPhysicsWorld({
    worldGroup,
    lockClamp,
    meterStand,
    redProbe,
    blackProbe,
    wrenchMesh: wrenchGroup,
    driverMesh: driverGroup,
    onConductiveDrop: () => triggerHazardFlash(),
  });

  // Precompute BVH bounds trees for O(log N) triangle raycasting
  for (const m of interactiveMeshes) {
    if (m.geometry && !m.geometry.boundsTree) {
      m.geometry.computeBoundsTree();
    }
  }
  scooter.traverse((child) => {
    if (child.isMesh && child.geometry && !child.geometry.boundsTree) {
      child.geometry.computeBoundsTree();
    }
  });

  const xrRaycaster = new THREE.Raycaster();
  xrRaycaster.firstHitOnly = true;
  const xrControllers = [0, 1].map((idx) => {
    const ctrl = renderer.xr.getController(idx);
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -3),
    ]);
    ctrl.add(new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0x38bdf8 })));
    ctrl.addEventListener('selectstart', () => {
      xrRaycaster.setFromXRController(ctrl);
      const hits = xrRaycaster.intersectObjects(interactiveMeshes, false);
      const key = firstVisibleKey(hits);
      if (key === 'xr_declare') {
        dispatchWithEffects(ACTIONS.DECLARE_SAFE);
        return;
      }
      if (key === 'xr_hint') {
        if (currentView?.mode === 'practice' && !currentView.done) onRequestHint?.();
        return;
      }
      if (key === 'xr_practice' || key === 'xr_test' || key === 'xr_reset') {
        const trap = currentView?.selectedTrap || currentView?.trap || 'charger';
        const mode = key === 'xr_test' ? 'test' : key === 'xr_practice' ? 'practice' : currentView?.mode || 'practice';
        onStartRound?.(mode, trap);
        return;
      }
      const action = resolveAction(key);
      if (action) dispatchWithEffects(action);
    });
    scene.add(ctrl);
    return ctrl;
  });

  const stageGroup = new THREE.Group();
  scene.add(stageGroup);
  stageGroup.add(roomGroup);
  stageGroup.add(worldGroup);

  renderer.xr.addEventListener('sessionstart', () => {
    roomGroup.visible = true;
    spatialBoard.mesh.visible = true;
    worldGroup.position.set(0, 0, 0);
    stageGroup.position.set(0, 0, 0);
    teleportToLook(locomotion, CAMERA_PRESETS.overview.pos, CAMERA_PRESETS.overview.target);
    applyXrRig(playerRig, camera, locomotion);
    const session = renderer.xr.getSession();
    session?.requestReferenceSpace?.('local-floor')?.then((space) => {
      renderer.xr.setReferenceSpace(space);
    }).catch(() => {});
  });
  renderer.xr.addEventListener('sessionend', () => {
    roomGroup.visible = true;
    spatialBoard.mesh.visible = false;
    worldGroup.position.set(0, 0, 0);
    stageGroup.position.set(0, 0, 0);
    xrVignette.material.opacity = 0;
    applyCamera(camera, locomotion, playerRig);
  });

  let currentView = null;
  let hoveredKey = null;
  let heldItem = null;
  let probeAnim = 0;
  let probeTarget = new THREE.Vector3();
  let plugTargetZ = baseZ + 0.16;
  let chargerTargetZ = baseZ + 0.21;

  const PICKABLE_LABELS = {
    lock: 'LOTO Lock',
    meter: 'Test Probes',
    wrench: 'Steel Wrench',
    driver: 'HV Driver',
  };

  function setHeldItem(nextKey) {
    heldItem = nextKey;
    hands.setHolding(Boolean(heldItem));
    onHeldChange?.(heldItem ? PICKABLE_LABELS[heldItem] || heldItem : null);
  }

  function pickUpOrDrop() {
    if (heldItem) {
      const dropPos = new THREE.Vector3();
      hands.holdAnchor.getWorldPosition(dropPos);
      worldGroup.worldToLocal(dropPos);
      physics.releaseHeldBody(heldItem, dropPos);
      playClick();
      setHeldItem(null);
      return null;
    }

    let candidate = hoveredKey;
    if (!PICKABLE_LABELS[candidate]) {
      if (currentView && !currentView.lockFitted) candidate = 'lock';
      else if (currentView && (!currentView.provenBefore || !currentView.testedWork || !currentView.provenAfter)) candidate = 'meter';
      else candidate = 'wrench';
    }
    if (candidate === 'lock' && currentView?.lockFitted) {
      candidate = 'meter';
    }
    playClick();
    setHeldItem(candidate);
    return candidate;
  }

  const raycaster = new THREE.Raycaster();
  raycaster.firstHitOnly = true;
  const pointer = new THREE.Vector2();
  let downPos = null;

  function firstVisibleKey(hits) {
    const visibleHit = hits.find((h) => {
      let obj = h.object;
      while (obj) {
        if (!obj.visible) return false;
        obj = obj.parent;
      }
      return true;
    });
    return visibleHit ? visibleHit.object.userData.objectKey : null;
  }

  function resolveAction(objectKey) {
    if (!currentView) return null;
    switch (objectKey) {
      case 'switch':
        return ACTIONS.SWITCH_OFF;
      case 'battery_connector':
        if (heldItem === 'lock' && currentView.batteryUnplugged && !currentView.lockFitted) {
          return ACTIONS.FIT_LOCK;
        }
        return ACTIONS.UNPLUG_BATTERY;
      case 'charger_connector':
        return ACTIONS.UNPLUG_CHARGER;
      case 'lock':
        if (currentView.needsLockClose) return ACTIONS.CLOSE_LOCK;
        return currentView.lockFitted ? ACTIONS.CHECK_LOCK : ACTIONS.FIT_LOCK;
      case 'meter':
        return currentView.needsMeterReplacement ? ACTIONS.REPLACE_METER : null;
      case 'known_source':
        return ACTIONS.CHECK_KNOWN_SOURCE;
      case 'work_point':
        return ACTIONS.TEST_WORK_POINT;
      case 'xr_declare':
        return ACTIONS.DECLARE_SAFE;
      default:
        return null;
    }
  }

  function triggerHazardFlash() {
    sparkLife = 0.9;
    sparkLight.intensity = 10;
    xrVignette.material.opacity = 0.42;
    playSparkZap();
    for (let i = 0; i < sparkCount; i++) {
      const m = sparkMeshes[i];
      m.visible = true;
      m.position.set(0.28, deckY + 0.68, baseZ + 0.1);
      sparkVel[i].set((Math.random() - 0.5) * 1.9, 0.8 + Math.random() * 1.5, (Math.random() - 0.5) * 1.9);
    }
  }

  function dispatchWithEffects(action) {
    lastActionKey = hoveredKey;
    hands.triggerReach();
    if (action === ACTIONS.SWITCH_OFF || action === ACTIONS.UNPLUG_BATTERY || action === ACTIONS.UNPLUG_CHARGER || action === ACTIONS.REPLACE_METER) {
      playClick();
    } else if (action === ACTIONS.FIT_LOCK || action === ACTIONS.CHECK_LOCK || action === ACTIONS.CLOSE_LOCK) {
      if (action === ACTIONS.FIT_LOCK && heldItem === 'lock') setHeldItem(null);
      playLockClack();
    } else if (action === ACTIONS.CHECK_KNOWN_SOURCE || action === ACTIONS.TEST_WORK_POINT) {
      const key = action === ACTIONS.CHECK_KNOWN_SOURCE ? 'known_source' : 'work_point';
      probeTarget.copy(anchors[key]);
      probeAnim = 0.85;
    }
    onAction(action, hoveredKey);
  }

  function pickAtClient(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    return firstVisibleKey(raycaster.intersectObjects(interactiveMeshes, false));
  }

  function pickCenter() {
    pointer.set(0, 0);
    raycaster.setFromCamera(pointer, camera);
    return firstVisibleKey(raycaster.intersectObjects(interactiveMeshes, false));
  }

  function hoverFromKey(key, clientX, clientY) {
    hoveredKey = key;
    const actionable = key && resolveAction(key);
    canvas.style.cursor = pointerLocked ? 'none' : actionable ? 'pointer' : 'grab';
    if (onHover) {
      let hint = OBJECT_DISPLAY[key]?.hint;
      if (key === 'lock' && currentView?.needsLockClose) hint = 'Click to close the open lockout latch';
      if (key === 'meter' && currentView?.needsMeterReplacement) hint = 'Click to replace the faulty multimeter';
      onHover(key && OBJECT_DISPLAY[key] ? { key, ...OBJECT_DISPLAY[key], hint, clientX, clientY } : null);
    }
    for (const [partKey, ctrl] of Object.entries(labelControllers)) {
      ctrl.sprite.visible = partKey === key;
    }
    batLabel.sprite.visible = key === 'battery_connector' || key === 'meter';
  }

  canvas.addEventListener('pointerdown', (e) => {
    downPos = { x: e.clientX, y: e.clientY };
    if (!renderer.xr.isPresenting && !pointerLocked) {
      canvas.requestPointerLock?.();
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (renderer.xr.isPresenting) return;
    if (pointerLocked) {
      applyLook(locomotion, e.movementX, e.movementY);
      applyCamera(camera, locomotion, playerRig);
      hoverFromKey(pickCenter(), window.innerWidth / 2, window.innerHeight / 2);
      return;
    }
    hoverFromKey(pickAtClient(e.clientX, e.clientY), e.clientX, e.clientY);
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!downPos || renderer.xr.isPresenting) return;
    const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    downPos = null;
    if (dist > 6) return;
    const key = pointerLocked ? pickCenter() : pickAtClient(e.clientX, e.clientY);
    if (key === 'wrench' || key === 'driver') {
      hoveredKey = key;
      pickUpOrDrop();
      return;
    }
    const action = resolveAction(key);
    if (action) dispatchWithEffects(action);
  });

  canvas.addEventListener('pointerleave', () => {
    if (!pointerLocked && onHover) onHover(null);
  });

  document.addEventListener('pointerlockchange', () => {
    pointerLocked = document.pointerLockElement === canvas;
    canvas.style.cursor = pointerLocked ? 'none' : 'grab';
    if (!pointerLocked && onHover) onHover(null);
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.code === 'KeyE' && !e.repeat) {
      pickUpOrDrop();
    }
    pressedKeys[e.code] = true;
  });
  window.addEventListener('keyup', (e) => {
    pressedKeys[e.code] = false;
  });

  function updateViewportSize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(currentDpr);
    renderer.setSize(w, h);
    composer.setPixelRatio(currentDpr);
    composer.setSize(w, h);
    n8aoPass.setSize(w, h);
  }
  window.addEventListener('resize', updateViewportSize);

  let tabHidden = typeof document !== 'undefined' ? document.hidden : false;
  function onVisibilityChange() {
    tabHidden = document.hidden;
  }
  document.addEventListener('visibilitychange', onVisibilityChange);

  const dprMedia = typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`)
    : null;
  function onDprChange() {
    currentDpr = Math.min(window.devicePixelRatio || 1, 2);
    updateViewportSize();
  }
  dprMedia?.addEventListener?.('change', onDprChange);

  function setCameraPreset(name) {
    const preset = CAMERA_PRESETS[name];
    if (!preset || renderer.xr.isPresenting) return;
    teleportToLook(locomotion, preset.pos, preset.target);
    applyCamera(camera, locomotion, playerRig);
  }

  let prevView = null;
  function applyView(view) {
    if (prevView && view !== prevView) {
      if (view.done && view.verdict === 'NOT_SAFE') {
        triggerHazardFlash();
      } else if (view.wrongActions > prevView.wrongActions && lastActionKey && anchors[lastActionKey]) {
        const errPos = anchors[lastActionKey];
        errorBadge.position.set(errPos.x, errPos.y + 0.28, errPos.z);
        errorBadge.visible = true;
        errorBadgeLife = 1.3;
      } else if (
        (view.testedWork && !prevView.testedWork && view.voltage > 0) ||
        (view.voltage !== null && view.voltage !== prevView.voltage && view.testedWork)
      ) {
        playMeterBeep(view.voltage > 0);
        if (view.voltage > 0) triggerHazardFlash();
      } else if (view.provenBefore && !prevView.provenBefore) {
        playMeterBeep(true);
      } else if (view.provenAfter && !prevView.provenAfter) {
        playMeterBeep(true);
      }
    }
    prevView = view;
    currentView = view;

    drawMeterScreen(meterScreen, view.meterReading);
    drawSpatialBoard(spatialBoard, view);

    // Ignition key rotation
    switchRotor.rotation.x = view.switchOff ? Math.PI / 2.4 : 0;
    keyFob.material.color.set(view.switchOff ? '#f59e0b' : '#22c55e');

    // Battery plug & charger unplug outward along +Z toward mechanic
    plugTargetZ = view.batteryUnplugged ? baseZ + 0.25 : baseZ + 0.16;
    chargerGroup.visible = Boolean(view.chargerConnected || view.trap === 'charger');
    chargerTargetZ = view.chargerConnected ? baseZ + 0.21 : baseZ + 0.34;
    chargerLed.material.color.set(view.chargerConnected ? '#ef4444' : '#475569');

    if (view.lockFitted) {
      if (heldItem === 'lock') setHeldItem(null);
      const fittedPos = new THREE.Vector3(-0.12, deckY + 0.305, baseZ + 0.28);
      physics.syncLockFitted(true, fittedPos);
      if (!physics.isReady()) {
        lockClamp.position.copy(fittedPos);
      }
      anchors.lock.copy(fittedPos);
      labelControllers.lock.sprite.position.set(-0.12, deckY + 0.50, baseZ + 0.38);
      lockBody.material.color.set(view.lockClosed ? '#16a34a' : '#dc2626');
    } else if (heldItem !== 'lock') {
      physics.syncLockFitted(false);
      if (!physics.isReady()) {
        lockClamp.position.set(0.1, 0.84, 0.68);
      }
      anchors.lock.set(0.1, 0.84, 0.68);
      labelControllers.lock.sprite.position.set(0.04, 0.96, 0.82);
      lockBody.material.color.set('#dc2626');
    }

    labelControllers.switch.setDone(view.switchOff);
    labelControllers.charger_connector.setDone(view.trap === 'charger' && !view.chargerConnected);
    labelControllers.battery_connector.setDone(view.batteryUnplugged);
    labelControllers.lock.setDone(view.lockClosed);
    labelControllers.known_source.setDone(view.provenAfter);
    labelControllers.work_point.setDone(view.testedWork && view.voltage === 0);

    hazardContour.visible = Boolean((view.testedWork && view.voltage > 0) || (view.done && view.verdict === 'NOT_SAFE'));
  }

  const clock = new THREE.Clock();
  let fpsTimer = 0;
  let fpsFrames = 0;
  let lowFpsStreak = 0;

  renderer.setAnimationLoop(() => {
    if (tabHidden && !renderer.xr.isPresenting) return;

    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    fpsTimer += dt;
    fpsFrames += 1;
    if (fpsTimer >= 1.0) {
      const fps = fpsFrames / fpsTimer;
      if (fps < 28 && !renderer.xr.isPresenting) {
        lowFpsStreak += 1;
        if (lowFpsStreak >= 2 && ppEnabled) {
          ppEnabled = false;
          currentDpr = Math.max(1, currentDpr * 0.8);
          updateViewportSize();
        }
      } else {
        lowFpsStreak = 0;
      }
      fpsTimer = 0;
      fpsFrames = 0;
    }

    batPlug.position.z += (plugTargetZ - batPlug.position.z) * Math.min(1, dt * 10);
    chargerPlug.position.z += (chargerTargetZ - chargerPlug.position.z) * Math.min(1, dt * 10);

    if (probeAnim > 0) {
      probeAnim = Math.max(0, probeAnim - dt);
      const lift = Math.sin((probeAnim / 0.85) * Math.PI);
      const posRed = new THREE.Vector3().lerpVectors(
        probeRestRed,
        new THREE.Vector3(probeTarget.x - 0.04, probeTarget.y + 0.08, probeTarget.z + 0.06),
        lift
      );
      const posBlack = new THREE.Vector3().lerpVectors(
        probeRestBlack,
        new THREE.Vector3(probeTarget.x + 0.04, probeTarget.y + 0.08, probeTarget.z + 0.06),
        lift
      );
      physics.syncProbes(true, posRed, posBlack);
      if (!physics.isReady()) {
        redProbe.position.copy(posRed);
        blackProbe.position.copy(posBlack);
      }
    } else if (heldItem !== 'meter') {
      physics.syncProbes(false);
      if (!physics.isReady()) {
        redProbe.position.copy(probeRestRed);
        blackProbe.position.copy(probeRestBlack);
      }
    }

    const isMoving = Boolean(
      pressedKeys.KeyW || pressedKeys.KeyS || pressedKeys.KeyA || pressedKeys.KeyD ||
      pressedKeys.ArrowUp || pressedKeys.ArrowDown || pressedKeys.ArrowLeft || pressedKeys.ArrowRight
    );
    hands.update(dt, t, isMoving);

    if (heldItem) {
      const holdPos = new THREE.Vector3();
      const holdQuat = new THREE.Quaternion();
      hands.holdAnchor.getWorldPosition(holdPos);
      hands.holdAnchor.getWorldQuaternion(holdQuat);
      worldGroup.worldToLocal(holdPos);
      physics.setHeldPose(heldItem, holdPos, holdQuat);
      if (!physics.isReady()) {
        const directMesh =
          heldItem === 'lock' ? lockClamp : heldItem === 'wrench' ? wrenchGroup : heldItem === 'driver' ? driverGroup : null;
        if (directMesh) {
          directMesh.position.copy(holdPos);
          directMesh.quaternion.copy(holdQuat);
        }
      }
    }

    physics.step(dt, currentView);

    if (!renderer.xr.isPresenting) {
      applyMove(locomotion, pressedKeys, dt);
      applyCamera(camera, locomotion, playerRig);
    } else {
      const session = renderer.xr.getSession();
      if (session) {
        for (const source of session.inputSources) {
          const axes = source.gamepad?.axes;
          if (!axes || axes.length < 4) continue;
          if (source.handedness === 'left') applyStickMove(locomotion, axes[2], axes[3], dt);
          if (source.handedness === 'right') applyStickTurn(locomotion, axes[2], dt);
        }
      }
      applyXrRig(playerRig, camera, locomotion);
    }

    if (sparkLife > 0) {
      sparkLife = Math.max(0, sparkLife - dt);
      sparkLight.intensity = sparkLife * 12;
      xrVignette.material.opacity = sparkLife * 0.45;
      for (let i = 0; i < sparkCount; i++) {
        const m = sparkMeshes[i];
        sparkVel[i].y -= 4.2 * dt;
        m.position.addScaledVector(sparkVel[i], dt);
        m.visible = sparkLife > 0.02;
      }
      if (!renderer.xr.isPresenting) {
        camera.position.x += (Math.random() - 0.5) * 0.015 * sparkLife;
      }
    } else {
      sparkLight.intensity = 0;
      xrVignette.material.opacity = 0;
    }

    const hintKey = currentView && currentView.hintLevel >= 1 ? currentView.hintTarget : null;
    const hintPos = hintKey ? anchors[hintKey] : null;
    if (hintPos) {
      hintRing.visible = true;
      if (hintKey === 'switch') {
        hintRing.rotation.set(0, Math.PI / 2, 0);
        hintRing.position.set(hintPos.x + 0.03, hintPos.y, hintPos.z);
      } else {
        hintRing.rotation.set(Math.PI / 2, 0, 0);
        hintRing.position.set(hintPos.x, hintPos.y - 0.04, hintPos.z);
      }
      const pulse = 1 + 0.12 * Math.sin(t * 6);
      hintRing.scale.set(pulse, pulse, 1);

      hintSpot.visible = true;
      hintSpot.position.set(hintPos.x, 2.3, hintPos.z);
      hintSpot.target.position.copy(hintPos);
      hintSpot.target.updateMatrixWorld();
    } else {
      hintRing.visible = false;
      hintSpot.visible = false;
    }

    if (currentView && currentView.hintLevel >= 2 && hintPos) {
      hintArrow.visible = true;
      hintArrow.position.set(hintPos.x, hintPos.y + 0.28 + Math.sin(t * 5) * 0.04, hintPos.z);
      hintArrow.rotation.z = hintKey === 'switch' ? Math.sin(t * 4) * 0.35 : 0;
    } else {
      hintArrow.visible = false;
    }

    const hoverPos = hoveredKey ? anchors[hoveredKey] : null;
    if (hoverPos && resolveAction(hoveredKey)) {
      hoverRing.visible = true;
      if (hoveredKey === 'switch') {
        hoverRing.rotation.set(0, Math.PI / 2, 0);
        hoverRing.position.set(hoverPos.x + 0.03, hoverPos.y, hoverPos.z);
      } else {
        hoverRing.rotation.set(Math.PI / 2, 0, 0);
        hoverRing.position.set(hoverPos.x, hoverPos.y - 0.04, hoverPos.z);
      }
    } else {
      hoverRing.visible = false;
    }

    if (errorBadgeLife > 0) {
      errorBadgeLife = Math.max(0, errorBadgeLife - dt);
      errorBadge.visible = errorBadgeLife > 0;
    }
    if (hazardContour.visible) {
      const s = 1 + 0.1 * Math.sin(t * 7);
      hazardContour.scale.set(s, s, 1);
    }

    if (!renderer.xr.isPresenting) {
      if (ppEnabled) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
    } else {
      renderer.render(scene, camera);
    }
  });

  function focusComponent(key) {
    const target = anchors[key];
    if (!target || renderer.xr.isPresenting) return;
    hoveredKey = key;
    teleportToLook(
      locomotion,
      { x: target.x + 0.52, y: 1.62, z: target.z + 1.02 },
      target
    );
    applyCamera(camera, locomotion, playerRig);
  }

  return {
    applyView,
    setCameraPreset,
    setBlueprintMode: (enabled) => heroBlueprint(enabled),
    setScooterVariant: (variant) => heroVariant(variant),
    focusComponent,
    pickUpOrDrop,
    dropTools: () => {
      if (heldItem) pickUpOrDrop();
      else physics.triggerGravityDrop({ dropWrenchNearWorkPoint: true });
    },
    triggerHazardFlash,
    getControllers: () => xrControllers,
    async exitXrSession() {
      const session = renderer.xr.getSession?.();
      if (session) {
        try {
          await session.end();
        } catch {
          // Ignore errors if the XR session is already ending.
        }
      }
    },
    dispose() {
      window.removeEventListener('resize', updateViewportSize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      dprMedia?.removeEventListener?.('change', onDprChange);
      renderer.setAnimationLoop(null);
      physics.dispose();
      composer.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
