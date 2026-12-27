import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ACTIONS } from './actions.js';

function makeLabelSprite(text, bg = 'rgba(15, 23, 42, 0.86)') {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 72;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(6, 8, 308, 56, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 160, 36);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, depthTest: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(0.56, 0.13, 1);
  sprite.renderOrder = 10;
  return sprite;
}

function makeMeterScreenTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { canvas, ctx: canvas.getContext('2d'), texture };
}

function drawMeterScreen(screen, reading) {
  const { ctx, texture } = screen;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#a3e635';
  ctx.fillRect(12, 12, 232, 104);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 46px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(reading || '---', 128, 66);
  texture.needsUpdate = true;
}

export function createWorkbench(canvas, onAction) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0f172a');

  const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 40);
  camera.position.set(0.1, 2.35, 2.45);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 0.88, 0);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.46;
  controls.minDistance = 1.4;
  controls.maxDistance = 4.6;
  controls.update();

  scene.add(new THREE.HemisphereLight(0xe2e8f0, 0x334155, 0.9));
  const dirLight = new THREE.DirectionalLight(0xffffff, 1.3);
  dirLight.position.set(2.4, 4.2, 2.6);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  scene.add(dirLight);

  // Floor
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.92 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.name = 'floor';
  scene.add(floor);

  // Workbench
  const bench = new THREE.Group();
  bench.name = 'bench';
  const benchTop = new THREE.Mesh(
    new THREE.BoxGeometry(2.5, 0.08, 1.25),
    new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.75 })
  );
  benchTop.position.set(0, 0.8, 0);
  benchTop.castShadow = true;
  benchTop.receiveShadow = true;
  bench.add(benchTop);

  const legGeo = new THREE.BoxGeometry(0.08, 0.76, 0.08);
  const legMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.8 });
  for (const [lx, lz] of [[-1.12, -0.5], [1.12, -0.5], [-1.12, 0.5], [1.12, 0.5]]) {
    const leg = new THREE.Mesh(legGeo, legMat);
    leg.position.set(lx, 0.38, lz);
    leg.castShadow = true;
    bench.add(leg);
  }
  const benchLabel = makeLabelSprite('Workbench');
  benchLabel.position.set(-0.98, 0.95, 0.48);
  bench.add(benchLabel);
  scene.add(bench);

  const interactiveMeshes = [];
  const targets = {};

  function registerPart(key, group, labelText, labelOffset, clickTargets) {
    group.name = key;
    const label = makeLabelSprite(labelText);
    label.position.copy(labelOffset);
    group.add(label);
    scene.add(group);

    const meshes = [];
    for (const mesh of clickTargets) {
      mesh.userData.objectKey = key;
      interactiveMeshes.push(mesh);
      meshes.push(mesh);
    }
    targets[key] = { group, meshes };
  }

  // 1. Battery pack (non-clickable reference body)
  const battery = new THREE.Group();
  battery.name = 'battery';
  const packMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.24, 0.42),
    new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.45, metalness: 0.2 })
  );
  packMesh.position.set(-0.55, 0.96, -0.05);
  packMesh.castShadow = true;
  battery.add(packMesh);
  const batLabel = makeLabelSprite('Battery (54V)');
  batLabel.position.set(-0.55, 1.24, -0.05);
  battery.add(batLabel);
  scene.add(battery);

  // 2. Key switch
  const switchGroup = new THREE.Group();
  const switchBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.05, 24),
    new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.4, roughness: 0.4 })
  );
  switchBase.position.set(-0.72, 0.87, 0.34);
  const switchLever = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, 0.09, 0.025),
    new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.35 })
  );
  switchLever.position.set(-0.72, 0.92, 0.34);
  switchGroup.add(switchBase, switchLever);
  registerPart('switch', switchGroup, 'Key Switch', new THREE.Vector3(-0.72, 1.09, 0.34), [switchBase, switchLever]);

  // 3. Main Battery Connector
  const batConnGroup = new THREE.Group();
  const batSocket = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.09, 0.09),
    new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.6 })
  );
  batSocket.position.set(-0.23, 0.93, 0.04);
  const batPlug = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.08, 0.1),
    new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.4 })
  );
  batPlug.position.set(-0.14, 0.93, 0.04);
  batPlug.castShadow = true;
  batConnGroup.add(batSocket, batPlug);
  registerPart('battery_connector', batConnGroup, 'Battery Plug', new THREE.Vector3(-0.14, 1.11, 0.04), [batPlug, batSocket]);

  // 4. Charger Connector (hidden unless trap === 'charger')
  const chargerGroup = new THREE.Group();
  const chargerBrick = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.11, 0.16),
    new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.45 })
  );
  chargerBrick.position.set(-0.98, 0.895, -0.34);
  chargerBrick.castShadow = true;
  const chargerPlug = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.07, 0.09),
    new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.35 })
  );
  chargerPlug.position.set(-0.76, 0.92, -0.26);
  const chargerCord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.24, 12),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.8 })
  );
  chargerCord.rotation.z = Math.PI / 2;
  chargerCord.rotation.y = -0.35;
  chargerCord.position.set(-0.87, 0.91, -0.3);
  chargerGroup.add(chargerBrick, chargerPlug, chargerCord);
  registerPart('charger_connector', chargerGroup, 'Charger Cable', new THREE.Vector3(-0.88, 1.12, -0.32), [chargerBrick, chargerPlug, chargerCord]);

  // 5. Lockout device
  const lockGroup = new THREE.Group();
  const lockBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.11, 0.13),
    new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4, transparent: true, opacity: 0.45 })
  );
  lockBody.position.set(-0.14, 0.90, 0.32);
  const lockShackle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.08, 12),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.7, roughness: 0.25 })
  );
  lockShackle.position.set(-0.14, 0.98, 0.32);
  lockGroup.add(lockBody, lockShackle);
  registerPart('lock', lockGroup, 'Lockout', new THREE.Vector3(-0.14, 1.14, 0.32), [lockBody, lockShackle]);

  // 6. Multimeter
  const meterGroup = new THREE.Group();
  const meterBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.06, 0.32),
    new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.45 })
  );
  meterBody.position.set(0.32, 0.87, 0.28);
  meterBody.castShadow = true;
  const meterScreen = makeMeterScreenTexture();
  drawMeterScreen(meterScreen, '---');
  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.17, 0.09),
    new THREE.MeshBasicMaterial({ map: meterScreen.texture })
  );
  screenMesh.rotation.x = -Math.PI / 2;
  screenMesh.position.set(0.32, 0.902, 0.22);
  meterGroup.add(meterBody, screenMesh);
  registerPart('meter', meterGroup, 'Meter', new THREE.Vector3(0.32, 1.07, 0.28), [meterBody]);

  // 7. Known live source
  const knownGroup = new THREE.Group();
  const knownBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.14, 0.2),
    new THREE.MeshStandardMaterial({ color: '#7c3aed', roughness: 0.45 })
  );
  knownBox.position.set(0.36, 0.91, -0.28);
  knownBox.castShadow = true;
  knownGroup.add(knownBox);
  registerPart('known_source', knownGroup, 'Known Source (54V)', new THREE.Vector3(0.36, 1.12, -0.28), [knownBox]);

  // 8. Work point (controller terminals)
  const workGroup = new THREE.Group();
  const workBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.14, 0.28),
    new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5, metalness: 0.3 })
  );
  workBase.position.set(0.84, 0.91, -0.02);
  workBase.castShadow = true;
  const termPos = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 0.05, 16),
    new THREE.MeshStandardMaterial({ color: '#d97706', metalness: 0.75, roughness: 0.25 })
  );
  termPos.position.set(0.78, 1.0, -0.02);
  const termNeg = termPos.clone();
  termNeg.position.set(0.9, 1.0, -0.02);
  workGroup.add(workBase, termPos, termNeg);
  registerPart('work_point', workGroup, 'Work Point', new THREE.Vector3(0.84, 1.18, -0.02), [workBase, termPos, termNeg]);

  // Floating 3D hint arrow (shown at hintLevel >= 2)
  const hintArrow = new THREE.Group();
  const arrowHead = new THREE.Mesh(
    new THREE.ConeGeometry(0.055, 0.12, 16),
    new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.6 })
  );
  arrowHead.rotation.x = Math.PI;
  const arrowShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 0.12, 12),
    new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.6 })
  );
  arrowShaft.position.y = 0.11;
  hintArrow.add(arrowHead, arrowShaft);
  hintArrow.visible = false;
  scene.add(hintArrow);

  const hintWorldAnchor = {
    switch: new THREE.Vector3(-0.72, 1.28, 0.34),
    charger_connector: new THREE.Vector3(-0.82, 1.28, -0.28),
    battery_connector: new THREE.Vector3(-0.14, 1.28, 0.04),
    lock: new THREE.Vector3(-0.14, 1.28, 0.18),
    known_source: new THREE.Vector3(0.36, 1.28, -0.28),
    work_point: new THREE.Vector3(0.84, 1.32, -0.02),
  };

  let currentView = null;
  let hoveredKey = null;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downPos = null;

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

  function pickObject(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(interactiveMeshes, false);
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

  canvas.addEventListener('pointerdown', (e) => {
    downPos = { x: e.clientX, y: e.clientY };
  });

  canvas.addEventListener('pointermove', (e) => {
    const key = pickObject(e.clientX, e.clientY);
    hoveredKey = key;
    canvas.style.cursor = key && resolveAction(key) ? 'pointer' : 'grab';
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!downPos) return;
    const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    downPos = null;
    if (dist > 6) return;
    const key = pickObject(e.clientX, e.clientY);
    const action = resolveAction(key);
    if (action) onAction(action);
  });

  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', onResize);

  // Target animated transforms
  let plugTargetX = -0.14;
  let chargerTargetX = -0.76;

  function applyView(view) {
    currentView = view;
    drawMeterScreen(meterScreen, view.meterReading);

    // Switch rotation & color
    switchLever.rotation.z = view.switchOff ? Math.PI / 2.2 : 0;
    switchLever.material.color.set(view.switchOff ? '#f59e0b' : '#22c55e');

    // Battery plug position
    plugTargetX = view.batteryUnplugged ? 0.04 : -0.14;

    // Charger trap cable visibility and unplugged position
    chargerGroup.visible = view.trap === 'charger';
    chargerTargetX = view.chargerConnected ? -0.76 : -0.92;

    // Lock position, opacity, and latch status
    if (view.lockFitted) {
      lockBody.position.set(-0.12, 0.94, 0.04);
      lockShackle.position.set(-0.12, 1.02, 0.04);
      lockBody.material.opacity = 1;
      lockBody.material.color.set(view.lockClosed ? '#16a34a' : '#ef4444');
    } else {
      lockBody.position.set(-0.14, 0.9, 0.32);
      lockShackle.position.set(-0.14, 0.98, 0.32);
      lockBody.material.opacity = 0.48;
      lockBody.material.color.set('#ef4444');
    }
  }

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    // Smooth connector unplug animations
    batPlug.position.x += (plugTargetX - batPlug.position.x) * Math.min(1, dt * 10);
    chargerPlug.position.x += (chargerTargetX - chargerPlug.position.x) * Math.min(1, dt * 10);

    // Update hint highlight + arrow
    const hintKey = currentView && currentView.hintLevel >= 1 ? currentView.hintTarget : null;
    for (const [key, entry] of Object.entries(targets)) {
      const isHinted = hintKey === key;
      const isHovered = hoveredKey === key && resolveAction(key) !== null;
      for (const mesh of entry.meshes) {
        if (!mesh.material || !('emissive' in mesh.material)) continue;
        if (isHinted) {
          mesh.material.emissive.set('#f59e0b');
          mesh.material.emissiveIntensity = 0.45 + 0.35 * Math.sin(t * 6);
        } else if (isHovered) {
          mesh.material.emissive.set('#38bdf8');
          mesh.material.emissiveIntensity = 0.3;
        } else {
          mesh.material.emissive.set('#000000');
          mesh.material.emissiveIntensity = 0;
        }
      }
    }

    if (currentView && currentView.hintLevel >= 2 && hintWorldAnchor[hintKey]) {
      hintArrow.visible = true;
      const anchor = hintWorldAnchor[hintKey];
      hintArrow.position.set(anchor.x, anchor.y + Math.sin(t * 5) * 0.05, anchor.z);
    } else {
      hintArrow.visible = false;
    }

    controls.update();
    renderer.render(scene, camera);
  });

  return {
    applyView,
    dispose() {
      window.removeEventListener('resize', onResize);
      renderer.setAnimationLoop(null);
      renderer.dispose();
    },
  };
}
