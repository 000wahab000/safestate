import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ARButton } from 'three/examples/jsm/webxr/ARButton.js';
import { N8AOPass } from 'n8ao';
import { ACTIONS } from './actions.js';
import { playClick, playLockClack, playMeterBeep, playSparkZap } from './audio.js';
import { makeSurfaceMaps } from './materials.js';

const CAMERA_PRESETS = {
  overview: { pos: new THREE.Vector3(0.0, 2.0, 2.65), target: new THREE.Vector3(0, 0.92, 0.02) },
  isolation: { pos: new THREE.Vector3(-0.56, 1.68, 1.58), target: new THREE.Vector3(-0.56, 0.94, 0.06) },
  meter: { pos: new THREE.Vector3(0.62, 1.68, 1.56), target: new THREE.Vector3(0.64, 0.94, -0.04) },
};

const OBJECT_DISPLAY = {
  switch: { title: 'Key Switch', hint: 'Click to turn ignition OFF' },
  charger_connector: { title: 'AC Charger Plug', hint: 'Click to unplug charger feed' },
  battery_connector: { title: 'Main Battery Plug (54V)', hint: 'Click to disconnect battery' },
  lock: { title: 'LOTO Lockout Device', hint: 'Click to fit / verify lock' },
  known_source: { title: 'Known 54V Proving Unit', hint: 'Click to prove multimeter (Live)' },
  work_point: { title: 'Controller Busbars (Work Point)', hint: 'Click to probe for 0 V (Dead)' },
  meter: { title: 'Digital Multimeter', hint: 'Displays live probe voltage' },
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
  ctx.font = 'bold 38px system-ui, -apple-system, sans-serif';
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
  sprite.scale.set(0.36, 0.088, 1);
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
  ctx.font = 'bold 46px ui-monospace, monospace';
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
  ctx.fillRect(18, 18, 476, 220);
  ctx.fillStyle = '#020617';
  ctx.font = 'bold 92px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(reading || '---', 256, 132);
  texture.needsUpdate = true;
}

function makeSpatialBoard(anisotropy) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.35, 0.5),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true })
  );
  return { mesh, ctx, texture };
}

function drawSpatialBoard(board, view) {
  const { ctx, texture } = board;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fillRect(0, 0, 1024, 512);
  ctx.strokeStyle = view.done ? (view.verdict === 'SAFE' ? '#22c55e' : '#ef4444') : '#38bdf8';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 1008, 496);

  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(`SAFESTATE  |  ${view.mode.toUpperCase()}  |  ${view.elapsedSeconds}s`, 40, 76);

  ctx.fillStyle = view.voltage && view.voltage > 0 ? '#facc15' : '#a3e635';
  ctx.font = 'bold 76px ui-monospace, monospace';
  ctx.fillText(`METER: ${view.meterReading}`, 40, 198);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '38px system-ui, sans-serif';
  ctx.fillText((view.message || '').slice(0, 48), 40, 326);
  if (view.hintText) {
    ctx.fillStyle = '#fde68a';
    ctx.fillText(`HINT: ${view.hintText.slice(0, 48)}`, 40, 424);
  }
  texture.needsUpdate = true;
}

function makeTube(points, radius, color, metalness = 0.08, roughness = 0.55) {
  const curve = new THREE.CatmullRomCurve3(points);
  const mesh = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 24, radius, 12, false),
    new THREE.MeshStandardMaterial({ color, metalness, roughness })
  );
  mesh.castShadow = true;
  return mesh;
}

export function createWorkbench(canvas, xrMount, { onAction, onHover }) {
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
  renderer.toneMappingExposure = 1.05;
  renderer.xr.enabled = true;

  const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const brushedMaps = makeSurfaceMaps(maxAnisotropy, { mode: 'brushed' });
  const rubberMaps = makeSurfaceMaps(maxAnisotropy, { mode: 'rubber' });

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0b1120');

  // Environment map lighting (replaces flat ambient fill)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.82;

  const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.05, 40);
  camera.position.copy(CAMERA_PRESETS.overview.pos);

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(CAMERA_PRESETS.overview.target);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.47;
  controls.minDistance = 1.1;
  controls.maxDistance = 4.8;
  controls.update();

  // Directional key + subtle rim light (no flat AmbientLight)
  const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.5);
  keyLight.position.set(2.4, 4.2, 2.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.bias = -0.0005;
  const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.5);
  rimLight.position.set(-2.5, 2.4, -2.5);
  scene.add(keyLight, rimLight);

  // Post-processing pipeline (MSAA target + N8AO + subtle Depth of Field + ACES OutputPass)
  const msaaTarget = new THREE.WebGLRenderTarget(
    Math.max(1, Math.floor(window.innerWidth * currentDpr)),
    Math.max(1, Math.floor(window.innerHeight * currentDpr)),
    { samples: 4, type: THREE.HalfFloatType }
  );
  const composer = new EffectComposer(renderer, msaaTarget);
  const n8aoPass = new N8AOPass(scene, camera, window.innerWidth, window.innerHeight);
  n8aoPass.configuration.aoRadius = 0.45;
  n8aoPass.configuration.distanceFalloff = 0.6;
  n8aoPass.configuration.intensity = 2.1;
  n8aoPass.configuration.gammaCorrection = false;
  n8aoPass.setQualityMode('Medium');

  const bokehPass = new BokehPass(scene, camera, {
    focus: camera.position.distanceTo(controls.target),
    aperture: 0.00014,
    maxblur: 0.0035,
  });
  const outputPass = new OutputPass();
  composer.addPass(n8aoPass);
  composer.addPass(bokehPass);
  composer.addPass(outputPass);

  let ppEnabled = true;

  // Room floor (hidden during AR passthrough)
  const roomGroup = new THREE.Group();
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 16),
    new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.9, metalness: 0.05 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const grid = new THREE.GridHelper(12, 24, 0x334155, 0x1e293b);
  grid.position.y = 0.002;
  roomGroup.add(floor, grid);
  scene.add(roomGroup);

  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  // Shared procedural PBR materials
  const metalMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    roughnessMap: brushedMaps.roughnessMap,
    metalnessMap: brushedMaps.metalnessMap,
    roughness: 0.55,
    metalness: 0.85,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughnessMap: brushedMaps.roughnessMap,
    metalnessMap: brushedMaps.metalnessMap,
    roughness: 0.65,
    metalness: 0.65,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: '#172033',
    roughnessMap: rubberMaps.roughnessMap,
    metalnessMap: rubberMaps.metalnessMap,
    roughness: 0.92,
    metalness: 0.06,
  });

  // Wide 3.1m x 1.5m workbench & insulated HV mat
  const bench = new THREE.Group();
  bench.name = 'bench';
  const benchTop = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.08, 1.5), darkMetalMat);
  benchTop.position.set(0, 0.8, 0);
  benchTop.castShadow = true;
  benchTop.receiveShadow = true;

  const hvMat = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.014, 1.28), rubberMat);
  hvMat.position.set(0, 0.847, 0);
  hvMat.receiveShadow = true;

  for (const [lx, lz] of [[-1.4, -0.62], [1.4, -0.62], [-1.4, 0.62], [1.4, 0.62]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.76, 0.08), darkMetalMat);
    leg.position.set(lx, 0.38, lz);
    leg.castShadow = true;
    bench.add(leg);
  }
  const benchLabel = makeLabelSprite('HV Service Bench', maxAnisotropy);
  benchLabel.sprite.position.set(1.12, 0.92, 0.62);
  bench.add(benchTop, hvMat, benchLabel.sprite);
  worldGroup.add(bench);

  // Scooter Rear Chassis Frame & Hub Wheel (cleanly behind the bench stations)
  const scooterFrame = new THREE.Group();
  scooterFrame.add(
    makeTube(
      [
        new THREE.Vector3(-0.92, 0.9, -0.64),
        new THREE.Vector3(0.0, 0.9, -0.64),
        new THREE.Vector3(0.86, 0.96, -0.6),
        new THREE.Vector3(1.18, 1.05, -0.52),
      ],
      0.02,
      '#64748b',
      0.7,
      0.35
    )
  );
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.21, 0.21, 0.09, 28),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughnessMap: rubberMaps.roughnessMap, roughness: 0.92 })
  );
  tire.rotation.x = Math.PI / 2;
  tire.position.set(1.18, 1.05, -0.54);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.096, 20), metalMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.copy(tire.position);
  scooterFrame.add(tire, rim);
  worldGroup.add(scooterFrame);

  // Routed HV orange wiring harness along the mat
  worldGroup.add(
    makeTube(
      [
        new THREE.Vector3(-0.78, 0.89, 0.12),
        new THREE.Vector3(-0.92, 0.87, 0.28),
        new THREE.Vector3(-1.05, 0.87, 0.44),
      ],
      0.012,
      '#ea580c'
    ),
    makeTube(
      [
        new THREE.Vector3(-0.46, 0.92, -0.02),
        new THREE.Vector3(-0.28, 0.92, -0.02),
      ],
      0.014,
      '#f97316'
    ),
    makeTube(
      [
        new THREE.Vector3(-0.08, 0.92, -0.02),
        new THREE.Vector3(0.12, 0.87, -0.02),
        new THREE.Vector3(0.88, 0.87, -0.04),
      ],
      0.014,
      '#f97316'
    )
  );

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
    labelControllers[key] = labelCtrl;
    for (const m of clickMeshes) {
      m.userData.objectKey = key;
      interactiveMeshes.push(m);
    }
  }

  // 1. Battery pack (-0.72, -0.02)
  const battery = new THREE.Group();
  battery.name = 'battery';
  const packMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.52, 0.23, 0.36),
    new THREE.MeshStandardMaterial({
      color: '#1e3a5f',
      roughnessMap: brushedMaps.roughnessMap,
      metalnessMap: brushedMaps.metalnessMap,
      roughness: 0.48,
      metalness: 0.45,
    })
  );
  packMesh.position.set(-0.72, 0.97, -0.02);
  packMesh.castShadow = true;
  const packHandle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.04), metalMat);
  packHandle.position.set(-0.72, 1.1, -0.14);
  const decal = new THREE.Mesh(
    new THREE.PlaneGeometry(0.4, 0.16),
    new THREE.MeshBasicMaterial({ map: makeDecalTexture('HIGH VOLTAGE', '54V Li-ION', '#0f172a', '#facc15', maxAnisotropy) })
  );
  decal.rotation.x = -Math.PI / 2;
  decal.position.set(-0.72, 1.087, 0.02);
  const batLabel = makeLabelSprite('Battery (54V)', maxAnisotropy);
  batLabel.sprite.position.set(-0.72, 1.24, -0.02);
  battery.add(packMesh, packHandle, decal, batLabel.sprite);
  worldGroup.add(battery);

  // 2. Key switch (-1.05, +0.44)
  const switchGroup = new THREE.Group();
  const switchPad = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.18), darkMetalMat);
  switchPad.position.set(-1.05, 0.87, 0.44);
  const switchBase = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.05, 24), metalMat);
  switchBase.position.set(-1.05, 0.9, 0.44);
  const switchRotor = new THREE.Group();
  switchRotor.position.set(-1.05, 0.93, 0.44);
  const keyBlade = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.075, 0.014), metalMat);
  keyBlade.position.y = 0.038;
  const keyFob = new THREE.Mesh(
    new THREE.BoxGeometry(0.045, 0.045, 0.022),
    new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.4 })
  );
  keyFob.position.y = 0.082;
  switchRotor.add(keyBlade, keyFob);
  switchGroup.add(switchPad, switchBase, switchRotor);
  registerPart(
    'switch',
    switchGroup,
    'Key Switch',
    new THREE.Vector3(-1.05, 1.14, 0.44),
    new THREE.Vector3(-1.05, 0.92, 0.44),
    [switchPad, switchBase, keyBlade, keyFob]
  );

  // 3. Main Battery Connector (-0.18, -0.02)
  const batConnGroup = new THREE.Group();
  const batSocket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.1), darkMetalMat);
  batSocket.position.set(-0.28, 0.92, -0.02);
  const batPlug = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.08, 0.11),
    new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.35 })
  );
  batPlug.position.set(-0.16, 0.92, -0.02);
  batPlug.castShadow = true;
  batConnGroup.add(batSocket, batPlug);
  registerPart(
    'battery_connector',
    batConnGroup,
    'Battery Plug',
    new THREE.Vector3(-0.18, 1.15, -0.02),
    new THREE.Vector3(-0.18, 0.92, -0.02),
    [batPlug, batSocket]
  );

  // 4. Charger connector trap (-1.18, -0.38)
  const chargerGroup = new THREE.Group();
  const chargerBrick = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.11, 0.17),
    new THREE.MeshStandardMaterial({ color: '#0369a1', roughness: 0.4, metalness: 0.15 })
  );
  chargerBrick.position.set(-1.18, 0.91, -0.4);
  chargerBrick.castShadow = true;
  const chargerLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.016, 12, 12),
    new THREE.MeshBasicMaterial({ color: '#ef4444' })
  );
  chargerLed.position.set(-1.1, 0.97, -0.36);
  const chargerPlug = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.075, 0.09),
    new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.35 })
  );
  chargerPlug.position.set(-0.98, 0.94, -0.22);
  const chargerCord = makeTube(
    [
      new THREE.Vector3(-1.12, 0.91, -0.34),
      new THREE.Vector3(-1.05, 0.89, -0.28),
      new THREE.Vector3(-0.98, 0.93, -0.22),
    ],
    0.013,
    '#0284c7'
  );
  chargerGroup.add(chargerBrick, chargerLed, chargerPlug, chargerCord);
  registerPart(
    'charger_connector',
    chargerGroup,
    'Charger Feed',
    new THREE.Vector3(-1.18, 1.15, -0.4),
    new THREE.Vector3(-1.08, 0.94, -0.32),
    [chargerBrick, chargerPlug, chargerCord]
  );

  // 5. LOTO Lockout device in dedicated front-center tray (-0.18, +0.46)
  const lotoTray = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.02, 0.22),
    new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.65 })
  );
  lotoTray.position.set(-0.18, 0.864, 0.46);
  worldGroup.add(lotoTray);

  const lockGroup = new THREE.Group();
  const lockClamp = new THREE.Group();
  const lockBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.11, 0.14),
    new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35 })
  );
  lockBody.castShadow = true;
  const lockShackle = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.01, 10, 20, Math.PI), metalMat);
  lockShackle.position.y = 0.06;
  lockClamp.add(lockBody, lockShackle);
  lockClamp.position.set(-0.18, 0.925, 0.46);
  lockGroup.add(lockClamp);
  registerPart(
    'lock',
    lockGroup,
    'LOTO Lock',
    new THREE.Vector3(-0.18, 1.12, 0.46),
    new THREE.Vector3(-0.18, 0.93, 0.46),
    [lockBody, lockShackle]
  );

  // 6. Tilted Digital Multimeter + Animated Probes (+0.44, +0.34)
  const meterGroup = new THREE.Group();
  const meterStand = new THREE.Group();
  meterStand.position.set(0.44, 0.91, 0.34);
  meterStand.rotation.x = -0.32;
  const meterBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.06, 0.34),
    new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.45 })
  );
  meterBody.castShadow = true;
  const meterScreen = makeMeterScreen(maxAnisotropy);
  drawMeterScreen(meterScreen, '---');
  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.18, 0.095),
    new THREE.MeshBasicMaterial({ map: meterScreen.texture })
  );
  screenMesh.rotation.x = -Math.PI / 2;
  screenMesh.position.set(0, 0.032, -0.075);
  const meterDial = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.02, 20), darkMetalMat);
  meterDial.position.set(0, 0.036, 0.04);
  meterStand.add(meterBody, screenMesh, meterDial);
  meterGroup.add(meterStand);
  registerPart(
    'meter',
    meterGroup,
    'Multimeter',
    new THREE.Vector3(0.44, 1.16, 0.34),
    new THREE.Vector3(0.44, 0.92, 0.34),
    [meterBody, meterDial]
  );

  function makeProbe(color, x) {
    const g = new THREE.Group();
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.018, 0.14, 12),
      new THREE.MeshStandardMaterial({ color, roughness: 0.4 })
    );
    handle.rotation.x = Math.PI / 2;
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.005, 0.06, 10), metalMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = -0.095;
    g.add(handle, tip);
    g.position.set(x, 0.88, 0.34);
    worldGroup.add(g);
    return g;
  }
  const probeRestRed = new THREE.Vector3(0.62, 0.88, 0.34);
  const probeRestBlack = new THREE.Vector3(0.68, 0.88, 0.34);
  const redProbe = makeProbe('#ef4444', probeRestRed.x);
  const blackProbe = makeProbe('#1e293b', probeRestBlack.x);

  // 7. Known 54V Proving Unit (+0.48, -0.44)
  const knownGroup = new THREE.Group();
  const knownBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.13, 0.22),
    new THREE.MeshStandardMaterial({ color: '#5b21b6', roughness: 0.42 })
  );
  knownBox.position.set(0.48, 0.92, -0.44);
  knownBox.castShadow = true;
  const knownPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.22, 0.14),
    new THREE.MeshBasicMaterial({ map: makeDecalTexture('PROVING UNIT', '54V LIVE', '#3b0764', '#a855f7', maxAnisotropy) })
  );
  knownPlate.rotation.x = -Math.PI / 2;
  knownPlate.position.set(0.48, 0.987, -0.44);
  knownGroup.add(knownBox, knownPlate);
  registerPart(
    'known_source',
    knownGroup,
    'Known Source (54V)',
    new THREE.Vector3(0.48, 1.16, -0.44),
    new THREE.Vector3(0.48, 0.96, -0.44),
    [knownBox]
  );

  // 8. Controller Work Point (+1.06, -0.04)
  const workGroup = new THREE.Group();
  const workBase = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.28), darkMetalMat);
  workBase.position.set(1.06, 0.92, -0.04);
  workBase.castShadow = true;
  const termMat = new THREE.MeshStandardMaterial({
    color: '#d97706',
    roughnessMap: brushedMaps.roughnessMap,
    metalness: 0.9,
    roughness: 0.22,
  });
  const termPos = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.055, 16), termMat);
  termPos.position.set(1.0, 1.01, -0.04);
  const termNeg = termPos.clone();
  termNeg.position.set(1.12, 1.01, -0.04);
  workGroup.add(workBase, termPos, termNeg);
  registerPart(
    'work_point',
    workGroup,
    'Work Point',
    new THREE.Vector3(1.06, 1.2, -0.04),
    new THREE.Vector3(1.06, 0.98, -0.04),
    [workBase, termPos, termNeg]
  );

  // Verstraete-compliant non-tinting scaffolds
  const hintRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.18, 0.012, 12, 36),
    new THREE.MeshBasicMaterial({ color: '#f59e0b' })
  );
  hintRing.rotation.x = Math.PI / 2;
  hintRing.visible = false;
  worldGroup.add(hintRing);

  const hoverRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.16, 0.008, 10, 32),
    new THREE.MeshBasicMaterial({ color: '#38bdf8' })
  );
  hoverRing.rotation.x = Math.PI / 2;
  hoverRing.visible = false;
  worldGroup.add(hoverRing);

  const hintSpot = new THREE.SpotLight(0xfef08a, 3.5, 2.4, Math.PI / 7, 0.5);
  hintSpot.position.set(0, 2.1, 0);
  hintSpot.visible = false;
  worldGroup.add(hintSpot, hintSpot.target);

  const hintArrow = new THREE.Group();
  const arrowHead = new THREE.Mesh(
    new THREE.ConeGeometry(0.05, 0.11, 16),
    new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.7 })
  );
  arrowHead.rotation.x = Math.PI;
  const arrowShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.016, 0.11, 12),
    new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.7 })
  );
  arrowShaft.position.y = 0.1;
  hintArrow.add(arrowHead, arrowShaft);
  hintArrow.visible = false;
  worldGroup.add(hintArrow);

  // Arc-flash spark particles + flash light + AutoVRse hazard contour ring
  const sparkCount = 26;
  const sparkMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
  const sparkMeshes = [];
  const sparkVel = [];
  for (let i = 0; i < sparkCount; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.022), sparkMat);
    m.visible = false;
    worldGroup.add(m);
    sparkMeshes.push(m);
    sparkVel.push(new THREE.Vector3());
  }
  const sparkLight = new THREE.PointLight(0x60a5fa, 0, 2.6);
  sparkLight.position.set(1.06, 1.12, -0.04);
  worldGroup.add(sparkLight);
  let sparkLife = 0;

  const errorBadge = makeErrorSprite();
  errorBadge.visible = false;
  worldGroup.add(errorBadge);
  let errorBadgeLife = 0;
  let lastActionKey = null;

  const hazardContour = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.36, 40),
    new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
  );
  hazardContour.rotation.x = -Math.PI / 2;
  hazardContour.position.set(1.06, 0.858, -0.04);
  hazardContour.visible = false;
  worldGroup.add(hazardContour);

  // Spatial 3D board for XR mode
  const spatialBoard = makeSpatialBoard(maxAnisotropy);
  spatialBoard.mesh.position.set(0, 1.54, -0.7);
  spatialBoard.mesh.visible = false;
  worldGroup.add(spatialBoard.mesh);

  if (xrMount) {
    const arBtn = ARButton.createButton(renderer, { optionalFeatures: ['local-floor', 'hit-test'] });
    arBtn.className = 'xr-btn';
    xrMount.appendChild(arBtn);
  }

  const xrRaycaster = new THREE.Raycaster();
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
      const action = resolveAction(key);
      if (action) dispatchWithEffects(action);
    });
    scene.add(ctrl);
    return ctrl;
  });

  renderer.xr.addEventListener('sessionstart', () => {
    roomGroup.visible = false;
    spatialBoard.mesh.visible = true;
    worldGroup.position.set(0, -0.32, -1.35);
  });
  renderer.xr.addEventListener('sessionend', () => {
    roomGroup.visible = true;
    spatialBoard.mesh.visible = false;
    worldGroup.position.set(0, 0, 0);
  });

  let currentView = null;
  let hoveredKey = null;
  let probeAnim = 0;
  let probeTarget = new THREE.Vector3();
  let camTween = null;
  let plugTargetX = -0.16;
  let chargerTargetX = -0.98;

  const raycaster = new THREE.Raycaster();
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
        return ACTIONS.UNPLUG_BATTERY;
      case 'charger_connector':
        return ACTIONS.UNPLUG_CHARGER;
      case 'lock':
        return currentView.lockFitted ? ACTIONS.CHECK_LOCK : ACTIONS.FIT_LOCK;
      case 'known_source':
        return ACTIONS.CHECK_KNOWN_SOURCE;
      case 'work_point':
        return ACTIONS.TEST_WORK_POINT;
      default:
        return null;
    }
  }

  function triggerHazardFlash() {
    sparkLife = 0.9;
    sparkLight.intensity = 10;
    playSparkZap();
    for (let i = 0; i < sparkCount; i++) {
      const m = sparkMeshes[i];
      m.visible = true;
      m.position.set(1.06, 1.03, -0.04);
      sparkVel[i].set((Math.random() - 0.5) * 1.9, 0.8 + Math.random() * 1.5, (Math.random() - 0.5) * 1.9);
    }
  }

  function dispatchWithEffects(action) {
    lastActionKey = hoveredKey;
    if (action === ACTIONS.SWITCH_OFF || action === ACTIONS.UNPLUG_BATTERY || action === ACTIONS.UNPLUG_CHARGER) {
      playClick();
    } else if (action === ACTIONS.FIT_LOCK || action === ACTIONS.CHECK_LOCK) {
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

  canvas.addEventListener('pointerdown', (e) => {
    downPos = { x: e.clientX, y: e.clientY };
    camTween = null;
  });

  canvas.addEventListener('pointermove', (e) => {
    if (renderer.xr.isPresenting) return;
    const key = pickAtClient(e.clientX, e.clientY);
    hoveredKey = key;
    const actionable = key && resolveAction(key);
    canvas.style.cursor = actionable ? 'pointer' : 'grab';
    if (onHover) {
      onHover(key ? { key, ...OBJECT_DISPLAY[key], clientX: e.clientX, clientY: e.clientY } : null);
    }
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!downPos || renderer.xr.isPresenting) return;
    const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    downPos = null;
    if (dist > 6) return;
    const key = pickAtClient(e.clientX, e.clientY);
    const action = resolveAction(key);
    if (action) dispatchWithEffects(action);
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
    bokehPass.uniforms['aspect'].value = camera.aspect;
  }
  window.addEventListener('resize', updateViewportSize);

  // Suspend rendering when tab is hidden & adapt to DPR changes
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
    camTween = {
      pos: preset.pos.clone(),
      target: preset.target.clone(),
      alpha: 0,
    };
  }

  let prevView = null;
  function applyView(view) {
    if (prevView && view !== prevView) {
      if (view.done && view.verdict === 'NOT_SAFE') {
        triggerHazardFlash();
      } else if (view.wrongActions > prevView.wrongActions && lastActionKey && anchors[lastActionKey]) {
        const errPos = anchors[lastActionKey];
        errorBadge.position.set(errPos.x, errPos.y + 0.3, errPos.z);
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

    switchRotor.rotation.z = view.switchOff ? Math.PI / 2.3 : 0;
    keyFob.material.color.set(view.switchOff ? '#f59e0b' : '#22c55e');

    plugTargetX = view.batteryUnplugged ? 0.06 : -0.16;
    chargerGroup.visible = Boolean(view.chargerConnected || view.trap === 'charger');
    chargerTargetX = view.chargerConnected ? -0.98 : -1.16;
    chargerLed.material.color.set(view.chargerConnected ? '#ef4444' : '#475569');

    if (view.lockFitted) {
      lockClamp.position.set(0.06, 0.935, -0.02);
      anchors.lock.set(0.06, 0.935, -0.02);
      labelControllers.lock.sprite.position.set(0.06, 1.16, 0.12);
      lockBody.material.color.set(view.lockClosed ? '#16a34a' : '#dc2626');
    } else {
      lockClamp.position.set(-0.18, 0.925, 0.46);
      anchors.lock.set(-0.18, 0.93, 0.46);
      labelControllers.lock.sprite.position.set(-0.18, 1.12, 0.46);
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

    // Adaptive performance fallback (Codrops PerformanceMonitor pattern)
    fpsTimer += dt;
    fpsFrames += 1;
    if (fpsTimer >= 1.0) {
      const fps = fpsFrames / fpsTimer;
      if (fps < 28 && !renderer.xr.isPresenting) {
        lowFpsStreak += 1;
        if (lowFpsStreak === 2 && bokehPass.enabled) {
          bokehPass.enabled = false;
        } else if (lowFpsStreak >= 3 && ppEnabled) {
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

    batPlug.position.x += (plugTargetX - batPlug.position.x) * Math.min(1, dt * 10);
    chargerPlug.position.x += (chargerTargetX - chargerPlug.position.x) * Math.min(1, dt * 10);

    if (probeAnim > 0) {
      probeAnim = Math.max(0, probeAnim - dt);
      const lift = Math.sin((probeAnim / 0.85) * Math.PI);
      redProbe.position.lerpVectors(probeRestRed, new THREE.Vector3(probeTarget.x - 0.04, probeTarget.y + 0.08, probeTarget.z + 0.1), lift);
      blackProbe.position.lerpVectors(probeRestBlack, new THREE.Vector3(probeTarget.x + 0.04, probeTarget.y + 0.08, probeTarget.z + 0.1), lift);
    } else {
      redProbe.position.copy(probeRestRed);
      blackProbe.position.copy(probeRestBlack);
    }

    if (sparkLife > 0) {
      sparkLife = Math.max(0, sparkLife - dt);
      sparkLight.intensity = sparkLife * 12;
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
    }

    const hintKey = currentView && currentView.hintLevel >= 1 ? currentView.hintTarget : null;
    const hintPos = hintKey ? anchors[hintKey] : null;
    if (hintPos) {
      hintRing.visible = true;
      hintRing.position.set(hintPos.x, 0.86, hintPos.z);
      const pulse = 1 + 0.12 * Math.sin(t * 6);
      hintRing.scale.set(pulse, pulse, 1);

      hintSpot.visible = true;
      hintSpot.position.set(hintPos.x, 2.0, hintPos.z);
      hintSpot.target.position.copy(hintPos);
      hintSpot.target.updateMatrixWorld();
    } else {
      hintRing.visible = false;
      hintSpot.visible = false;
    }

    if (currentView && currentView.hintLevel >= 2 && hintPos) {
      hintArrow.visible = true;
      hintArrow.position.set(hintPos.x, hintPos.y + 0.34 + Math.sin(t * 5) * 0.04, hintPos.z);
      hintArrow.rotation.z = hintKey === 'switch' ? Math.sin(t * 4) * 0.35 : 0;
    } else {
      hintArrow.visible = false;
    }

    const hoverPos = hoveredKey ? anchors[hoveredKey] : null;
    if (hoverPos && resolveAction(hoveredKey)) {
      hoverRing.visible = true;
      hoverRing.position.set(hoverPos.x, 0.858, hoverPos.z);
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

    if (camTween && !renderer.xr.isPresenting) {
      camTween.alpha = Math.min(1, camTween.alpha + dt * 3);
      camera.position.lerp(camTween.pos, camTween.alpha);
      controls.target.lerp(camTween.target, camTween.alpha);
      if (camTween.alpha >= 1) camTween = null;
    }

    if (!renderer.xr.isPresenting) {
      controls.update();
      if (ppEnabled) {
        if (bokehPass.enabled) {
          bokehPass.uniforms['focus'].value = camera.position.distanceTo(controls.target);
        }
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
    } else {
      renderer.render(scene, camera);
    }
  });

  return {
    applyView,
    setCameraPreset,
    triggerHazardFlash,
    getControllers: () => xrControllers,
    dispose() {
      window.removeEventListener('resize', updateViewportSize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      dprMedia?.removeEventListener?.('change', onDprChange);
      renderer.setAnimationLoop(null);
      composer.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
