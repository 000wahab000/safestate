import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ARButton } from 'three/examples/jsm/webxr/ARButton.js';
import { ACTIONS } from './actions.js';
import { playClick, playLockClack, playMeterBeep, playSparkZap } from './audio.js';

const CAMERA_PRESETS = {
  overview: { pos: new THREE.Vector3(0.08, 2.25, 2.35), target: new THREE.Vector3(0, 0.9, -0.02) },
  isolation: { pos: new THREE.Vector3(-0.45, 1.75, 1.48), target: new THREE.Vector3(-0.42, 0.92, 0.02) },
  meter: { pos: new THREE.Vector3(0.55, 1.72, 1.45), target: new THREE.Vector3(0.54, 0.92, -0.04) },
};

const OBJECT_DISPLAY = {
  switch: { title: 'Key Switch', hint: 'Click to turn ignition OFF' },
  charger_connector: { title: 'AC Charger Plug', hint: 'Click to unplug charger feed' },
  battery_connector: { title: 'Main Battery Plug (54V)', hint: 'Click to disconnect battery' },
  lock: { title: 'LOTO Lockout Device', hint: 'Click to fit / verify lock' },
  known_source: { title: 'Known 54V Proving Unit', hint: 'Click to prove multimeter (Live)' },
  work_point: { title: 'Controller Busbars (Work Point)', hint: 'Click to probe for 0 V (Dead)' },
  meter: { title: 'Digital Multimeter', hint: 'Shows live probe voltage' },
};

function makeLabelSprite(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 340;
  canvas.height = 68;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.beginPath();
  ctx.roundRect(6, 8, 328, 52, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.5)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 170, 34);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false }));
  sprite.scale.set(0.52, 0.105, 1);
  sprite.renderOrder = 10;
  return sprite;
}

function makeBadgeSprite(symbol, bg, border) {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.beginPath();
  ctx.arc(48, 48, 38, 0, Math.PI * 2);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = border;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, 48, 50);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false }));
  sprite.scale.set(0.14, 0.14, 1);
  sprite.renderOrder = 14;
  return sprite;
}

function makeDecalTexture(title, subtitle, bg, accent) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 256, 26);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 128, 19);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 24px ui-monospace, monospace';
  ctx.fillText(subtitle, 128, 82);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeMeterScreen() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { ctx: canvas.getContext('2d'), texture };
}

function drawMeterScreen(screen, reading) {
  const { ctx, texture } = screen;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = reading && reading !== '---' && reading !== '0.0 V' ? '#fde047' : '#a3e635';
  ctx.fillRect(10, 10, 236, 108);
  ctx.fillStyle = '#020617';
  ctx.font = 'bold 48px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(reading || '---', 128, 66);
  texture.needsUpdate = true;
}

function makeSpatialBoard() {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 240;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.35, 0.5),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true })
  );
  return { mesh, ctx, texture };
}

function drawSpatialBoard(board, view) {
  const { ctx, texture } = board;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fillRect(0, 0, 640, 240);
  ctx.strokeStyle = view.done ? (view.verdict === 'SAFE' ? '#22c55e' : '#ef4444') : '#38bdf8';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 632, 232);

  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(`SAFESTATE  |  ${view.mode.toUpperCase()}  |  ${view.elapsedSeconds}s`, 24, 38);

  ctx.fillStyle = view.voltage && view.voltage > 0 ? '#facc15' : '#a3e635';
  ctx.font = 'bold 44px ui-monospace, monospace';
  ctx.fillText(`METER: ${view.meterReading}`, 24, 102);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '24px system-ui, sans-serif';
  ctx.fillText((view.message || '').slice(0, 48), 24, 158);
  if (view.hintText) {
    ctx.fillStyle = '#fde68a';
    ctx.fillText(`HINT: ${view.hintText.slice(0, 48)}`, 24, 202);
  }
  texture.needsUpdate = true;
}

function makeTube(points, radius, color) {
  const curve = new THREE.CatmullRomCurve3(points);
  const mesh = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 24, radius, 10, false),
    new THREE.MeshStandardMaterial({ color, roughness: 0.55 })
  );
  mesh.castShadow = true;
  return mesh;
}

export function createWorkbench(canvas, xrMount, { onAction, onHover }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.xr.enabled = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0b1120');

  const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.05, 40);
  camera.position.copy(CAMERA_PRESETS.overview.pos);

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(CAMERA_PRESETS.overview.target);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.47;
  controls.minDistance = 1.1;
  controls.maxDistance = 4.5;
  controls.update();

  scene.add(new THREE.HemisphereLight(0xe2e8f0, 0x1e293b, 0.95));
  const dirLight = new THREE.DirectionalLight(0xffffff, 1.35);
  dirLight.position.set(2.2, 4.4, 2.4);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  scene.add(dirLight);

  // Room floor (hidden during AR passthrough)
  const roomGroup = new THREE.Group();
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 16),
    new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.95 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const grid = new THREE.GridHelper(12, 24, 0x334155, 0x1e293b);
  grid.position.y = 0.002;
  roomGroup.add(floor, grid);
  scene.add(roomGroup);

  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  // Workbench & HV insulated rubber mat
  const bench = new THREE.Group();
  bench.name = 'bench';
  const benchTop = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.08, 1.35),
    new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.72, metalness: 0.2 })
  );
  benchTop.position.set(0, 0.8, 0);
  benchTop.castShadow = true;
  benchTop.receiveShadow = true;
  bench.add(benchTop);

  const hvMat = new THREE.Mesh(
    new THREE.BoxGeometry(2.38, 0.014, 1.15),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.92 })
  );
  hvMat.position.set(0, 0.847, 0);
  hvMat.receiveShadow = true;
  bench.add(hvMat);

  const legMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.5, roughness: 0.6 });
  for (const [lx, lz] of [[-1.18, -0.55], [1.18, -0.55], [-1.18, 0.55], [1.18, 0.55]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.76, 0.08), legMat);
    leg.position.set(lx, 0.38, lz);
    leg.castShadow = true;
    bench.add(leg);
  }
  const benchLabel = makeLabelSprite('HV Service Bench');
  benchLabel.position.set(-0.98, 0.96, 0.56);
  bench.add(benchLabel);
  worldGroup.add(bench);

  // Partial EV Scooter Chassis / Rear Swingarm Silhouette on the bench
  const scooterFrame = new THREE.Group();
  const tubeMat = new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.65, roughness: 0.35 });
  for (const zOff of [-0.28, 0.14]) {
    const rail = makeTube(
      [
        new THREE.Vector3(-0.95, 0.89, zOff),
        new THREE.Vector3(-0.25, 0.89, zOff),
        new THREE.Vector3(0.42, 0.96, zOff * 0.6),
        new THREE.Vector3(1.02, 0.96, zOff * 0.45),
      ],
      0.018,
      '#64748b'
    );
    scooterFrame.add(rail);
  }
  // Rear hub motor wheel silhouette
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.21, 0.21, 0.09, 28),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.9 })
  );
  tire.rotation.x = Math.PI / 2;
  tire.position.set(1.05, 1.05, -0.26);
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 0.096, 20),
    tubeMat
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.copy(tire.position);
  scooterFrame.add(tire, rim);
  worldGroup.add(scooterFrame);

  // Routed HV orange wiring harness (Battery -> Switch -> Plug -> Controller Work Point)
  worldGroup.add(
    makeTube(
      [
        new THREE.Vector3(-0.55, 0.94, 0.14),
        new THREE.Vector3(-0.72, 0.9, 0.26),
        new THREE.Vector3(-0.72, 0.88, 0.34),
      ],
      0.012,
      '#ea580c'
    ),
    makeTube(
      [
        new THREE.Vector3(-0.28, 0.93, 0.02),
        new THREE.Vector3(-0.08, 0.88, 0.02),
        new THREE.Vector3(0.32, 0.88, -0.02),
        new THREE.Vector3(0.7, 0.92, -0.02),
      ],
      0.014,
      '#f97316'
    )
  );

  const interactiveMeshes = [];
  const anchors = {};

  function registerPart(key, group, labelText, labelPos, anchorPos, clickMeshes) {
    group.name = key;
    const label = makeLabelSprite(labelText);
    label.position.copy(labelPos);
    group.add(label);
    worldGroup.add(group);
    anchors[key] = anchorPos;
    for (const m of clickMeshes) {
      m.userData.objectKey = key;
      interactiveMeshes.push(m);
    }
  }

  // 1. Battery pack with HV decal
  const battery = new THREE.Group();
  battery.name = 'battery';
  const packMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 0.24, 0.38),
    new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.42, metalness: 0.25 })
  );
  packMesh.position.set(-0.56, 0.98, -0.06);
  packMesh.castShadow = true;
  const decal = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.18),
    new THREE.MeshBasicMaterial({ map: makeDecalTexture('HIGH VOLTAGE', '54V Li-ION', '#0f172a', '#facc15') })
  );
  decal.rotation.x = -Math.PI / 2;
  decal.position.set(-0.56, 1.102, -0.06);
  battery.add(packMesh, decal);
  const batLabel = makeLabelSprite('Battery (54V)');
  batLabel.position.set(-0.56, 1.28, -0.06);
  battery.add(batLabel);
  worldGroup.add(battery);

  // 2. Key switch + fob
  const switchGroup = new THREE.Group();
  const switchBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.065, 0.05, 24),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.6, roughness: 0.35 })
  );
  switchBase.position.set(-0.72, 0.88, 0.34);
  const switchRotor = new THREE.Group();
  switchRotor.position.set(-0.72, 0.91, 0.34);
  const keyBlade = new THREE.Mesh(
    new THREE.BoxGeometry(0.022, 0.08, 0.015),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.8, roughness: 0.2 })
  );
  keyBlade.position.y = 0.04;
  const keyFob = new THREE.Mesh(
    new THREE.BoxGeometry(0.045, 0.045, 0.022),
    new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.4 })
  );
  keyFob.position.y = 0.085;
  switchRotor.add(keyBlade, keyFob);
  switchGroup.add(switchBase, switchRotor);
  registerPart(
    'switch',
    switchGroup,
    'Key Switch',
    new THREE.Vector3(-0.72, 1.13, 0.34),
    new THREE.Vector3(-0.72, 0.91, 0.34),
    [switchBase, keyBlade, keyFob]
  );

  // 3. Battery connector (Anderson plug)
  const batConnGroup = new THREE.Group();
  const batSocket = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.09, 0.1),
    new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.55 })
  );
  batSocket.position.set(-0.25, 0.93, 0.02);
  const batPlug = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.08, 0.11),
    new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.35 })
  );
  batPlug.position.set(-0.14, 0.93, 0.02);
  batPlug.castShadow = true;
  batConnGroup.add(batSocket, batPlug);
  registerPart(
    'battery_connector',
    batConnGroup,
    'Battery Plug',
    new THREE.Vector3(-0.14, 1.14, 0.02),
    new THREE.Vector3(-0.14, 0.93, 0.02),
    [batPlug, batSocket]
  );

  // 4. Charger connector trap (blue brick + curved cord + plug)
  const chargerGroup = new THREE.Group();
  const chargerBrick = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.11, 0.17),
    new THREE.MeshStandardMaterial({ color: '#0369a1', roughness: 0.4 })
  );
  chargerBrick.position.set(-0.98, 0.91, -0.34);
  chargerBrick.castShadow = true;
  const chargerLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.016, 12, 12),
    new THREE.MeshBasicMaterial({ color: '#ef4444' })
  );
  chargerLed.position.set(-0.9, 0.97, -0.3);
  const chargerPlug = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.075, 0.09),
    new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.35 })
  );
  chargerPlug.position.set(-0.76, 0.94, -0.22);
  const chargerCord = makeTube(
    [
      new THREE.Vector3(-0.88, 0.91, -0.32),
      new THREE.Vector3(-0.83, 0.89, -0.27),
      new THREE.Vector3(-0.76, 0.93, -0.22),
    ],
    0.013,
    '#0284c7'
  );
  chargerGroup.add(chargerBrick, chargerLed, chargerPlug, chargerCord);
  registerPart(
    'charger_connector',
    chargerGroup,
    'Charger Feed',
    new THREE.Vector3(-0.84, 1.15, -0.28),
    new THREE.Vector3(-0.78, 0.94, -0.24),
    [chargerBrick, chargerPlug, chargerCord]
  );

  // 5. Lockout hasp & padlock
  const lockGroup = new THREE.Group();
  const lockBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.11, 0.13),
    new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.38, transparent: true, opacity: 0.5 })
  );
  lockBody.position.set(-0.14, 0.91, 0.32);
  const lockShackle = new THREE.Mesh(
    new THREE.TorusGeometry(0.04, 0.01, 10, 20, Math.PI),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.75, roughness: 0.25 })
  );
  lockShackle.position.set(-0.14, 0.97, 0.32);
  lockGroup.add(lockBody, lockShackle);
  registerPart(
    'lock',
    lockGroup,
    'LOTO Lock',
    new THREE.Vector3(-0.14, 1.16, 0.32),
    new THREE.Vector3(-0.14, 0.94, 0.32),
    [lockBody, lockShackle]
  );

  // 6. Digital Multimeter + Animated Probes
  const meterGroup = new THREE.Group();
  const meterBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.065, 0.34),
    new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.42 })
  );
  meterBody.position.set(0.32, 0.885, 0.28);
  meterBody.castShadow = true;
  const meterScreen = makeMeterScreen();
  drawMeterScreen(meterScreen, '---');
  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.18, 0.095),
    new THREE.MeshBasicMaterial({ map: meterScreen.texture })
  );
  screenMesh.rotation.x = -Math.PI / 2;
  screenMesh.position.set(0.32, 0.919, 0.2);
  meterGroup.add(meterBody, screenMesh);
  registerPart(
    'meter',
    meterGroup,
    'Multimeter',
    new THREE.Vector3(0.32, 1.09, 0.28),
    new THREE.Vector3(0.32, 0.9, 0.28),
    [meterBody]
  );

  function makeProbe(color, x) {
    const g = new THREE.Group();
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.018, 0.14, 12),
      new THREE.MeshStandardMaterial({ color, roughness: 0.4 })
    );
    handle.rotation.x = Math.PI / 2;
    const tip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.002, 0.005, 0.06, 10),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.85, roughness: 0.2 })
    );
    tip.rotation.x = Math.PI / 2;
    tip.position.z = -0.095;
    g.add(handle, tip);
    g.position.set(x, 0.875, 0.28);
    worldGroup.add(g);
    return g;
  }
  const probeRestRed = new THREE.Vector3(0.49, 0.88, 0.28);
  const probeRestBlack = new THREE.Vector3(0.55, 0.88, 0.28);
  const redProbe = makeProbe('#ef4444', probeRestRed.x);
  const blackProbe = makeProbe('#1e293b', probeRestBlack.x);

  // 7. Known 54V Proving Unit
  const knownGroup = new THREE.Group();
  const knownBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.25, 0.13, 0.21),
    new THREE.MeshStandardMaterial({ color: '#5b21b6', roughness: 0.42 })
  );
  knownBox.position.set(0.36, 0.92, -0.28);
  knownBox.castShadow = true;
  const knownPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.21, 0.13),
    new THREE.MeshBasicMaterial({ map: makeDecalTexture('PROVING UNIT', '54V LIVE', '#3b0764', '#a855f7') })
  );
  knownPlate.rotation.x = -Math.PI / 2;
  knownPlate.position.set(0.36, 0.986, -0.28);
  knownGroup.add(knownBox, knownPlate);
  registerPart(
    'known_source',
    knownGroup,
    'Known Source (54V)',
    new THREE.Vector3(0.36, 1.15, -0.28),
    new THREE.Vector3(0.36, 0.96, -0.28),
    [knownBox]
  );

  // 8. Controller Work Point (copper busbars)
  const workGroup = new THREE.Group();
  const workBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.35, 0.14, 0.28),
    new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.45, metalness: 0.4 })
  );
  workBase.position.set(0.84, 0.92, -0.02);
  workBase.castShadow = true;
  const termMat = new THREE.MeshStandardMaterial({ color: '#d97706', metalness: 0.85, roughness: 0.2 });
  const termPos = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.055, 16), termMat);
  termPos.position.set(0.78, 1.01, -0.02);
  const termNeg = termPos.clone();
  termNeg.position.set(0.9, 1.01, -0.02);
  workGroup.add(workBase, termPos, termNeg);
  registerPart(
    'work_point',
    workGroup,
    'Work Point',
    new THREE.Vector3(0.84, 1.2, -0.02),
    new THREE.Vector3(0.84, 0.98, -0.02),
    [workBase, termPos, termNeg]
  );

  // Verstraete-compliant non-tinting scaffolds (ring outline + overhead spotlight + directional 3D arrow)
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

  // Arc-flash spark particles + flash light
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
  sparkLight.position.set(0.84, 1.12, -0.02);
  worldGroup.add(sparkLight);
  let sparkLife = 0;

  // AutoVRse-style floating checkmarks, error cross, and hazard contour ring
  const checkBadges = {};
  for (const key of ['switch', 'charger_connector', 'battery_connector', 'lock', 'known_source', 'work_point']) {
    const b = makeBadgeSprite('✓', '#16a34a', '#bbf7d0');
    b.visible = false;
    worldGroup.add(b);
    checkBadges[key] = b;
  }
  const errorBadge = makeBadgeSprite('✕', '#dc2626', '#fecaca');
  errorBadge.visible = false;
  worldGroup.add(errorBadge);
  let errorBadgeLife = 0;
  let lastActionKey = null;

  const hazardContour = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.36, 40),
    new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
  );
  hazardContour.rotation.x = -Math.PI / 2;
  hazardContour.position.set(0.84, 0.858, -0.02);
  hazardContour.visible = false;
  worldGroup.add(hazardContour);

  // Spatial 3D board for XR mode
  const spatialBoard = makeSpatialBoard();
  spatialBoard.mesh.position.set(0, 1.52, -0.62);
  spatialBoard.mesh.visible = false;
  worldGroup.add(spatialBoard.mesh);

  // WebXR AR button & controllers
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
    worldGroup.position.set(0, -0.32, -1.25);
  });
  renderer.xr.addEventListener('sessionend', () => {
    roomGroup.visible = true;
    spatialBoard.mesh.visible = false;
    worldGroup.position.set(0, 0, 0);
  });

  // Interaction & animation state
  let currentView = null;
  let hoveredKey = null;
  let probeAnim = 0;
  let probeTarget = new THREE.Vector3();
  let camTween = null;
  let plugTargetX = -0.14;
  let chargerTargetX = -0.76;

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
      m.position.set(0.84, 1.03, -0.02);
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

  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', onResize);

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
    // Trigger meter beep or hazard arc when state transitions
    if (prevView && view !== prevView) {
      if (view.done && view.verdict === 'NOT_SAFE') {
        triggerHazardFlash();
      } else if (view.wrongActions > prevView.wrongActions && lastActionKey && anchors[lastActionKey]) {
        const errPos = anchors[lastActionKey];
        errorBadge.position.set(errPos.x, errPos.y + 0.32, errPos.z);
        errorBadge.visible = true;
        errorBadgeLife = 1.4;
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

    // Update AutoVRse floating checkmarks & hazard contour
    const doneMap = {
      switch: view.switchOff,
      charger_connector: view.trap === 'charger' && !view.chargerConnected,
      battery_connector: view.batteryUnplugged,
      lock: view.lockClosed,
      known_source: view.provenAfter,
      work_point: view.testedWork && view.voltage === 0,
    };
    for (const [key, badge] of Object.entries(checkBadges)) {
      const pos = anchors[key];
      badge.visible = Boolean(doneMap[key] && pos);
      if (badge.visible) badge.position.set(pos.x + 0.14, pos.y + 0.24, pos.z);
    }
    hazardContour.visible = Boolean((view.testedWork && view.voltage > 0) || (view.done && view.verdict === 'NOT_SAFE'));

    drawMeterScreen(meterScreen, view.meterReading);
    drawSpatialBoard(spatialBoard, view);

    // Switch rotation & key fob color
    switchRotor.rotation.z = view.switchOff ? Math.PI / 2.3 : 0;
    keyFob.material.color.set(view.switchOff ? '#f59e0b' : '#22c55e');

    // Battery & charger connector slide targets
    plugTargetX = view.batteryUnplugged ? 0.08 : -0.14;
    chargerGroup.visible = Boolean(view.chargerConnected || view.trap === 'charger');
    chargerTargetX = view.chargerConnected ? -0.76 : -0.94;
    chargerLed.material.color.set(view.chargerConnected ? '#ef4444' : '#475569');

    // Lock position & closed state
    if (view.lockFitted) {
      lockBody.position.set(-0.12, 0.94, 0.02);
      lockShackle.position.set(-0.12, 1.0, 0.02);
      lockBody.material.opacity = 1;
      lockBody.material.color.set(view.lockClosed ? '#16a34a' : '#dc2626');
    } else {
      lockBody.position.set(-0.14, 0.91, 0.32);
      lockShackle.position.set(-0.14, 0.97, 0.32);
      lockBody.material.opacity = 0.52;
      lockBody.material.color.set('#dc2626');
    }
  }

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    batPlug.position.x += (plugTargetX - batPlug.position.x) * Math.min(1, dt * 10);
    chargerPlug.position.x += (chargerTargetX - chargerPlug.position.x) * Math.min(1, dt * 10);

    // Probe animation toward proving unit or work point
    if (probeAnim > 0) {
      probeAnim = Math.max(0, probeAnim - dt);
      const lift = Math.sin((probeAnim / 0.85) * Math.PI);
      redProbe.position.lerpVectors(probeRestRed, new THREE.Vector3(probeTarget.x - 0.04, probeTarget.y + 0.08, probeTarget.z + 0.1), lift);
      blackProbe.position.lerpVectors(probeRestBlack, new THREE.Vector3(probeTarget.x + 0.04, probeTarget.y + 0.08, probeTarget.z + 0.1), lift);
    } else {
      redProbe.position.copy(probeRestRed);
      blackProbe.position.copy(probeRestBlack);
    }

    // Arc-flash particle update + subtle jolt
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

    // Non-tinting Verstraete hint scaffolds (ring + spotlight + floating directional arrow)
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
      hintArrow.position.set(hintPos.x, hintPos.y + 0.28 + Math.sin(t * 5) * 0.045, hintPos.z);
      hintArrow.rotation.z = hintKey === 'switch' ? Math.sin(t * 4) * 0.35 : 0;
    } else {
      hintArrow.visible = false;
    }

    // Hover outline ring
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

    // Smooth camera preset tween
    if (camTween && !renderer.xr.isPresenting) {
      camTween.alpha = Math.min(1, camTween.alpha + dt * 3);
      camera.position.lerp(camTween.pos, camTween.alpha);
      controls.target.lerp(camTween.target, camTween.alpha);
      if (camTween.alpha >= 1) camTween = null;
    }

    if (!renderer.xr.isPresenting) controls.update();
    renderer.render(scene, camera);
  });

  return {
    applyView,
    setCameraPreset,
    triggerHazardFlash,
    getControllers: () => xrControllers,
    dispose() {
      window.removeEventListener('resize', onResize);
      renderer.setAnimationLoop(null);
      renderer.dispose();
    },
  };
}
