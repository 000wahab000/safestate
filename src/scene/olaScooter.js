import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createScooterParts } from './scooterParts.js';
import { createFallbackInspectionParts } from './scooterInspection.js';

function makeDashTexture(anisotropy = 4) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 0, 512, 384);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('OLA', 256, 42);
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(256, 200, 92, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d4ed8';
  ctx.font = 'bold 84px ui-monospace, monospace';
  ctx.fillText('0', 256, 214);
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('km/h', 256, 248);
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 26px ui-monospace, monospace';
  ctx.fillText('54V HV', 110, 340);
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('PARK', 400, 340);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function makeOlaBadge(anisotropy = 4) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 64);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 42px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('OLA', 128, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function makeBlueprintTag(text, anisotropy = 4) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
  ctx.fillRect(4, 4, 504, 88);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 88);
  ctx.fillStyle = '#7dd3fc';
  ctx.font = 'bold 30px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 48);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  sprite.scale.set(0.56, 0.105, 1);
  sprite.renderOrder = 14;
  return sprite;
}

function roundedRectShape(width, height, radius) {
  const w = width / 2;
  const h = height / 2;
  const r = Math.min(radius, w, h);
  const s = new THREE.Shape();
  s.moveTo(-w + r, -h);
  s.lineTo(w - r, -h);
  s.quadraticCurveTo(w, -h, w, -h + r);
  s.lineTo(w, h - r);
  s.quadraticCurveTo(w, h, w - r, h);
  s.lineTo(-w + r, h);
  s.quadraticCurveTo(-w, h, -w, h - r);
  s.lineTo(-w, -h + r);
  s.quadraticCurveTo(-w, -h, -w + r, -h);
  return s;
}

function loftHull(stations, segs, material) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const stride = segs + 1;

  for (let i = 0; i < stations.length; i++) {
    const s = stations[i];
    const n = s.n ?? 2.35;
    const z0 = s.z ?? 0;
    for (let j = 0; j <= segs; j++) {
      const a = (j / segs) * Math.PI * 2;
      const c = Math.cos(a);
      const si = Math.sin(a);
      const sy = Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
      const sz = Math.sign(si) * Math.pow(Math.abs(si), 2 / n);
      positions.push(s.x, s.y + sy * s.h, z0 + sz * s.w);
      uvs.push(i / Math.max(1, stations.length - 1), j / segs);
    }
  }

  for (let i = 0; i < stations.length - 1; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * stride + j;
      const b = a + stride;
      indices.push(a, b, a + 1);
      indices.push(b, b + 1, a + 1);
    }
  }

  const cap = (stationIndex, reverse) => {
    const s = stations[stationIndex];
    const center = positions.length / 3;
    positions.push(s.x, s.y, s.z ?? 0);
    uvs.push(0.5, 0.5);
    const base = stationIndex * stride;
    for (let j = 0; j < segs; j++) {
      if (reverse) indices.push(center, base + j, base + j + 1);
      else indices.push(center, base + j + 1, base + j);
    }
  };
  cap(0, true);
  cap(stations.length - 1, false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeWheel(radius, width, rimMat, tireMat, discMat) {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.034, 0.046, 16, 40), tireMat);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius - 0.072, radius - 0.072, width * 0.42, 28), rimMat);
  rim.rotation.x = Math.PI / 2;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, width * 0.7, 16), rimMat);
  hub.rotation.x = Math.PI / 2;
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(new RoundedBoxGeometry(0.026, radius * 0.62, width * 0.2, 1, 0.006), rimMat);
    spoke.position.y = radius * 0.28;
    const holder = new THREE.Group();
    holder.rotation.z = (i / 5) * Math.PI * 2;
    holder.add(spoke);
    g.add(holder);
  }
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.46, radius * 0.46, 0.006, 28), discMat);
  disc.rotation.x = Math.PI / 2;
  disc.position.z = width * 0.38;
  const discHole = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.28, 0.005, 8, 24),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.7, roughness: 0.35 })
  );
  discHole.position.z = width * 0.39;
  g.add(tire, rim, hub, disc, discHole);
  g.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  return g;
}

function extrudeSide(shape, depth, material, z) {
  const mesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.024,
      bevelSegments: 5,
      curveSegments: 22,
    }),
    material
  );
  mesh.position.z = z;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeTube(points, radius, color, metalness = 0.2, roughness = 0.45) {
  const curve = new THREE.CatmullRomCurve3(points);
  const m = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 28, radius, 10, false),
    new THREE.MeshStandardMaterial({ color, metalness, roughness })
  );
  m.castShadow = true;
  return m;
}

/**
 * True-scale Ola S1 Pro Gen 3 training scooter.
 * Length 1.899 m, wheelbase 1.359 m, 12-inch alloys, pill LED + DRL, tall apron.
 */
export function buildOlaScooter({ anisotropy, brushedRoughness }) {
  const scooter = new THREE.Group();
  scooter.name = 'ola_scooter';

  const bodyPaintMat = new THREE.MeshPhysicalMaterial({
    color: '#1b6fd0',
    roughness: 0.18,
    metalness: 0.12,
    clearcoat: 0.92,
    clearcoatRoughness: 0.12,
    transparent: true,
    opacity: 1,
  });
  const accentPaintMat = new THREE.MeshPhysicalMaterial({
    color: '#1d6fd4',
    roughness: 0.2,
    metalness: 0.16,
    clearcoat: 0.8,
    clearcoatRoughness: 0.14,
    transparent: true,
    opacity: 1,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: '#151a22',
    roughness: 0.58,
    metalness: 0.22,
  });
  const glossBlackMat = new THREE.MeshPhysicalMaterial({
    color: '#0b0f16',
    roughness: 0.28,
    metalness: 0.35,
    clearcoat: 0.55,
    clearcoatRoughness: 0.2,
  });
  const seatLeatherMat = new THREE.MeshStandardMaterial({
    color: '#111318',
    roughness: 0.82,
    metalness: 0.04,
    transparent: true,
    opacity: 1,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#0a0d12',
    roughness: 0.94,
    metalness: 0.04,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: '#1c212b',
    roughnessMap: brushedRoughness,
    roughness: 0.38,
    metalness: 0.78,
  });
  const discMat = new THREE.MeshStandardMaterial({
    color: '#d6dee8',
    metalness: 0.92,
    roughness: 0.22,
  });
  const lampMat = new THREE.MeshBasicMaterial({ color: '#f8fbff' });
  const drlMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe' });
  const blueprintLineMat = new THREE.LineBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.85,
  });

  const baseZ = -0.22;
  const deckY = 0.52;
  const frontAxleX = -0.79;
  const rearAxleX = 0.569;
  const wheelR = 0.228;
  const axleY = deckY + wheelR;

  const frontWheel = makeWheel(wheelR, 0.1, alloyMat, tireMat, discMat);
  frontWheel.position.set(frontAxleX, axleY, baseZ);
  const rearWheel = makeWheel(wheelR, 0.118, alloyMat, tireMat, discMat);
  rearWheel.position.set(rearAxleX, axleY, baseZ);
  scooter.add(frontWheel, rearWheel);

  const dualForkGroup = new THREE.Group();
  for (const zFork of [-0.062, 0.062]) {
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.42, 14), alloyMat);
    fork.position.set(frontAxleX + 0.04, deckY + 0.4, baseZ + zFork);
    fork.rotation.z = -0.22;
    const slider = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 14), glossBlackMat);
    slider.position.set(frontAxleX + 0.018, deckY + 0.28, baseZ + zFork);
    slider.rotation.z = -0.22;
    dualForkGroup.add(fork, slider);
  }
  const reflector = new THREE.Mesh(
    new RoundedBoxGeometry(0.012, 0.055, 0.028, 1, 0.004),
    new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.35, metalness: 0.2 })
  );
  reflector.position.set(frontAxleX + 0.03, deckY + 0.34, baseZ + 0.078);
  dualForkGroup.add(reflector);
  const singleForkGroup = new THREE.Group();
  const monoArm = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.42, 0.04, 2, 0.01), alloyMat);
  monoArm.position.set(frontAxleX + 0.05, deckY + 0.4, baseZ + 0.08);
  monoArm.rotation.z = -0.22;
  singleForkGroup.add(monoArm);
  singleForkGroup.visible = false;
  scooter.add(dualForkGroup, singleForkGroup);

  const frontFender = new THREE.Mesh(
    new THREE.CylinderGeometry(0.242, 0.242, 0.11, 24, 1, true, Math.PI * 1.18, Math.PI * 0.38),
    bodyPaintMat
  );
  frontFender.rotation.x = Math.PI / 2;
  frontFender.position.set(frontAxleX, axleY, baseZ);
  scooter.add(frontFender);

  const shellMeshes = [];
  const wireframeGroup = new THREE.Group();
  wireframeGroup.visible = false;
  scooter.add(wireframeGroup);

  function addShellMesh(mesh) {
    shellMeshes.push(mesh);
    scooter.add(mesh);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 22), blueprintLineMat);
    wireframeGroup.add(edges);
    edges.position.copy(mesh.position);
    edges.rotation.copy(mesh.rotation);
    return mesh;
  }

  addShellMesh(
    loftHull(
      [
        { x: -0.92, y: deckY + 0.48, h: 0.06, w: 0.11, z: baseZ, n: 5.4 },
        { x: -0.86, y: deckY + 0.6, h: 0.16, w: 0.148, z: baseZ, n: 5.2 },
        { x: -0.78, y: deckY + 0.74, h: 0.24, w: 0.162, z: baseZ, n: 5.0 },
        { x: -0.68, y: deckY + 0.84, h: 0.22, w: 0.155, z: baseZ, n: 4.8 },
        { x: -0.58, y: deckY + 0.86, h: 0.14, w: 0.14, z: baseZ, n: 4.6 },
        { x: -0.5, y: deckY + 0.7, h: 0.1, w: 0.135, z: baseZ, n: 4.4 },
      ],
      36,
      bodyPaintMat
    )
  );

  addShellMesh(
    loftHull(
      [
        { x: -0.52, y: deckY + 0.78, h: 0.1, w: 0.11, z: baseZ + 0.01, n: 3.6 },
        { x: -0.48, y: deckY + 0.58, h: 0.2, w: 0.118, z: baseZ + 0.01, n: 3.5 },
        { x: -0.5, y: deckY + 0.38, h: 0.14, w: 0.115, z: baseZ + 0.01, n: 3.4 },
        { x: -0.58, y: deckY + 0.26, h: 0.06, w: 0.11, z: baseZ + 0.01, n: 3.3 },
      ],
      28,
      darkTrimMat
    )
  );

  addShellMesh(
    loftHull(
      [
        { x: -0.56, y: deckY + 0.18, h: 0.05, w: 0.195, z: baseZ, n: 4.4 },
        { x: -0.28, y: deckY + 0.16, h: 0.042, w: 0.21, z: baseZ, n: 4.6 },
        { x: 0.02, y: deckY + 0.17, h: 0.048, w: 0.215, z: baseZ, n: 4.4 },
        { x: 0.16, y: deckY + 0.24, h: 0.09, w: 0.205, z: baseZ, n: 4.0 },
        { x: 0.28, y: deckY + 0.34, h: 0.14, w: 0.2, z: baseZ, n: 3.6 },
      ],
      32,
      bodyPaintMat
    )
  );

  addShellMesh(
    loftHull(
      [
        { x: 0.04, y: deckY + 0.36, h: 0.18, w: 0.198, z: baseZ, n: 3.6 },
        { x: 0.18, y: deckY + 0.48, h: 0.28, w: 0.226, z: baseZ, n: 3.4 },
        { x: 0.36, y: deckY + 0.54, h: 0.3, w: 0.236, z: baseZ, n: 3.25 },
        { x: 0.54, y: deckY + 0.52, h: 0.26, w: 0.226, z: baseZ, n: 3.3 },
        { x: 0.7, y: deckY + 0.46, h: 0.18, w: 0.19, z: baseZ, n: 3.4 },
        { x: 0.82, y: deckY + 0.4, h: 0.1, w: 0.13, z: baseZ, n: 3.55 },
        { x: 0.9, y: deckY + 0.36, h: 0.04, w: 0.075, z: baseZ, n: 3.7 },
      ],
      36,
      bodyPaintMat
    )
  );

  const floorboard = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.028, 0.34, 2, 0.01), darkTrimMat);
  floorboard.position.set(-0.22, deckY + 0.214, baseZ);
  floorboard.castShadow = true;
  const floorInset = new THREE.Mesh(
    new RoundedBoxGeometry(0.54, 0.01, 0.28, 2, 0.006),
    new THREE.MeshStandardMaterial({ color: '#0b1018', roughness: 0.88 })
  );
  floorInset.position.set(-0.22, deckY + 0.228, baseZ);
  scooter.add(floorboard, floorInset);

  const badge = new THREE.Mesh(
    new THREE.PlaneGeometry(0.07, 0.018),
    new THREE.MeshBasicMaterial({ map: makeOlaBadge(anisotropy), transparent: true })
  );
  badge.position.set(-0.78, deckY + 0.86, baseZ + 0.168);
  badge.rotation.y = 0.2;
  scooter.add(badge);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.04, 0.14, 16), glossBlackMat);
  stem.position.set(-0.52, deckY + 0.9, baseZ);
  stem.rotation.z = -0.1;
  const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.64, 14), darkTrimMat);
  handleBar.rotation.x = Math.PI / 2;
  handleBar.position.set(-0.5, deckY + 0.99, baseZ);
  const barCowl = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.09, 0.38, 4, 0.03), accentPaintMat);
  barCowl.position.set(-0.54, deckY + 1.0, baseZ);
  barCowl.rotation.z = -0.06;
  addShellMesh(barCowl);

  const lampHousing = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.1, 0.3, 4, 0.04), glossBlackMat);
  lampHousing.position.set(-0.61, deckY + 0.995, baseZ);
  const drlRing = new THREE.Mesh(new RoundedBoxGeometry(0.022, 0.078, 0.255, 4, 0.034), drlMat);
  drlRing.position.set(-0.655, deckY + 0.995, baseZ);
  const lampWell = new THREE.Mesh(new RoundedBoxGeometry(0.024, 0.052, 0.2, 3, 0.02), glossBlackMat);
  lampWell.position.set(-0.662, deckY + 0.995, baseZ);
  const lampLens = new THREE.Mesh(new RoundedBoxGeometry(0.026, 0.032, 0.15, 2, 0.012), lampMat);
  lampLens.position.set(-0.67, deckY + 0.995, baseZ);
  scooter.add(lampHousing, drlRing, lampWell, lampLens);

  const dashHousing = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.13, 0.18, 3, 0.018), glossBlackMat);
  dashHousing.position.set(-0.46, deckY + 1.035, baseZ);
  dashHousing.rotation.z = -0.38;
  const dashScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.15, 0.11),
    new THREE.MeshBasicMaterial({ map: makeDashTexture(anisotropy) })
  );
  dashScreen.rotation.y = Math.PI / 2;
  dashScreen.rotation.z = -0.38;
  dashScreen.position.set(-0.432, deckY + 1.032, baseZ);
  scooter.add(stem, handleBar, dashHousing, dashScreen);

  for (const zGrip of [-0.3, 0.3]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.1, 14), glossBlackMat);
    grip.rotation.x = Math.PI / 2;
    grip.position.set(-0.5, deckY + 0.99, baseZ + zGrip);
    const lever = new THREE.Mesh(new RoundedBoxGeometry(0.085, 0.01, 0.016, 1, 0.003), alloyMat);
    lever.position.set(-0.46, deckY + 0.975, baseZ + zGrip * 0.78);
    const mirrorStem = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.006, 0.14, 8), glossBlackMat);
    mirrorStem.position.set(-0.5, deckY + 1.08, baseZ + zGrip * 0.9);
    mirrorStem.rotation.z = zGrip > 0 ? -0.18 : 0.18;
    const mirrorHead = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.05, 0.085, 2, 0.016), bodyPaintMat);
    mirrorHead.position.set(-0.5, deckY + 1.16, baseZ + zGrip);
    scooter.add(grip, lever, mirrorStem, mirrorHead);
  }

  const midDriveGroup = new THREE.Group();
  const midMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.13, 20), alloyMat);
  midMotor.rotation.x = Math.PI / 2;
  midMotor.position.set(0.2, deckY + 0.26, baseZ);
  const chainCover = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.11, 0.045, 2, 0.016), glossBlackMat);
  chainCover.position.set(0.38, deckY + 0.24, baseZ + 0.145);
  chainCover.rotation.z = -0.06;
  const swing = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.04, 0.028, 2, 0.008), glossBlackMat);
  swing.position.set(0.38, deckY + 0.2, baseZ - 0.1);
  const integratedMcuFin = new THREE.Mesh(new RoundedBoxGeometry(0.13, 0.08, 0.14, 2, 0.01), alloyMat);
  integratedMcuFin.position.set(0.22, deckY + 0.36, baseZ - 0.02);
  midDriveGroup.add(midMotor, chainCover, swing, integratedMcuFin);

  const hubMotorRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 0.11, 22),
    new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.8, roughness: 0.3 })
  );
  hubMotorRing.rotation.x = Math.PI / 2;
  hubMotorRing.position.set(rearAxleX, axleY, baseZ);
  hubMotorRing.visible = false;
  scooter.add(midDriveGroup, hubMotorRing);

  const rearFender = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.25, 0.12, 20, 1, true, Math.PI * 0.15, Math.PI * 0.45),
    glossBlackMat
  );
  rearFender.rotation.x = Math.PI / 2;
  rearFender.position.set(rearAxleX, axleY, baseZ);
  const plate = new THREE.Mesh(new RoundedBoxGeometry(0.02, 0.08, 0.16, 1, 0.004), glossBlackMat);
  plate.position.set(0.9, deckY + 0.26, baseZ);
  const tailLight = new THREE.Mesh(
    new RoundedBoxGeometry(0.02, 0.028, 0.14, 2, 0.008),
    new THREE.MeshBasicMaterial({ color: '#ef4444' })
  );
  tailLight.position.set(0.86, deckY + 0.34, baseZ);
  scooter.add(rearFender, plate, tailLight);

  const seatGroup = new THREE.Group();
  const seatMesh = new THREE.Mesh(new RoundedBoxGeometry(0.58, 0.075, 0.3, 4, 0.03), seatLeatherMat);
  seatMesh.position.set(0.34, deckY + 0.82, baseZ);
  seatMesh.rotation.z = 0.02;
  seatMesh.castShadow = true;
  const seatStep = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.04, 0.28, 3, 0.016), seatLeatherMat);
  seatStep.position.set(0.54, deckY + 0.84, baseZ);
  const grabRail = makeTube(
    [
      new THREE.Vector3(0.58, deckY + 0.78, baseZ - 0.12),
      new THREE.Vector3(0.7, deckY + 0.82, baseZ - 0.13),
      new THREE.Vector3(0.76, deckY + 0.8, baseZ),
      new THREE.Vector3(0.7, deckY + 0.82, baseZ + 0.13),
      new THREE.Vector3(0.58, deckY + 0.78, baseZ + 0.12),
    ],
    0.012,
    '#111318',
    0.35,
    0.45
  );
  seatGroup.add(seatMesh, seatStep, grabRail);
  shellMeshes.push(seatMesh);
  scooter.add(seatGroup);

  const rearShock = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.2, 10), alloyMat);
  rearShock.position.set(0.44, deckY + 0.34, baseZ - 0.12);
  rearShock.rotation.z = 0.32;
  scooter.add(rearShock);

  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.18, 8), darkTrimMat);
  stand.position.set(-0.04, deckY + 0.09, baseZ + 0.15);
  stand.rotation.z = 0.2;
  scooter.add(stand);

  const blueprintOverlay = new THREE.Group();
  blueprintOverlay.visible = false;
  const wbLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(frontAxleX, deckY + 0.04, baseZ + 0.28),
      new THREE.Vector3(rearAxleX, deckY + 0.04, baseZ + 0.28),
    ]),
    blueprintLineMat
  );
  const wbTag = makeBlueprintTag('WB 1359 mm | LEN 1899 mm', anisotropy);
  wbTag.position.set(-0.11, deckY + 0.14, baseZ + 0.34);
  const gcTag = makeBlueprintTag('CLR 160 mm | 14S / 4680 PACK', anisotropy);
  gcTag.position.set(-0.26, deckY + 0.4, baseZ - 0.34);
  blueprintOverlay.add(wbLine, wbTag, gcTag);
  scooter.add(blueprintOverlay);

  function setBlueprintMode(enabled) {
    wireframeGroup.visible = Boolean(enabled);
    blueprintOverlay.visible = Boolean(enabled);
    bodyPaintMat.opacity = enabled ? 0.22 : 1;
    accentPaintMat.opacity = enabled ? 0.28 : 1;
    seatLeatherMat.opacity = enabled ? 0.32 : 1;
  }

  function setVariant(variant = 'gen3') {
    const isGen1 = variant === 'gen1';
    const isHub = variant === 'hub';
    dualForkGroup.visible = !isGen1;
    singleForkGroup.visible = isGen1;
    midDriveGroup.visible = !isHub;
    hubMotorRing.visible = isHub;
    integratedMcuFin.visible = variant === 'gen3';
    const paints = {
      gen3: '#1b6fd0',
      gen2: '#c5ced8',
      gen1: '#e07a5f',
      hub: '#3d8bfd',
    };
    const accents = {
      gen3: '#1558b0',
      gen2: '#64748b',
      gen1: '#f97316',
      hub: '#0f766e',
    };
    bodyPaintMat.color.set(paints[variant] || paints.gen3);
    accentPaintMat.color.set(accents[variant] || accents.gen3);
    barCowl.material = accentPaintMat;
  }

  setVariant('gen3');

  return {
    scooter,
    deckY,
    baseZ,
    alloyMat,
    darkTrimMat,
    setBlueprintMode,
    setVariant,
    createInspectionParts: () => createFallbackInspectionParts(scooter),
  };
}

export async function loadHeroScooter({ anisotropy = 4, brushedRoughness } = {}) {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(`${import.meta.env.BASE_URL}models/ola-s1.glb`);
  const scooter = new THREE.Group();
  scooter.name = 'ola_scooter';

  const deckY = 0.52;
  const baseZ = -0.22;
  const model = gltf.scene;
  // Packed mesh is Y-up with the nose at +Z; hangar front is -X.
  model.rotation.y = -Math.PI / 2;
  model.position.set(-0.12, deckY, baseZ);

  const materials = [];
  model.traverse((child) => {
    if (!child.isMesh) return;
    child.castShadow = true;
    child.receiveShadow = true;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const mat of mats) {
      if (!mat) continue;
      mat.envMapIntensity = 1.08;
      if (mat.map) {
        mat.map.colorSpace = THREE.SRGBColorSpace;
        mat.map.anisotropy = anisotropy;
      }
      if (mat.normalMap) mat.normalMap.anisotropy = anisotropy;
      if (mat.metalnessMap) mat.metalnessMap.anisotropy = anisotropy;
      if (mat.roughnessMap) mat.roughnessMap.anisotropy = anisotropy;
      materials.push(mat);
    }
  });
  scooter.add(model);

  const alloyMat = new THREE.MeshStandardMaterial({
    color: '#1c212b',
    roughnessMap: brushedRoughness,
    roughness: 0.38,
    metalness: 0.78,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: '#151a22',
    roughness: 0.58,
    metalness: 0.22,
  });

  function setBlueprintMode(enabled) {
    const on = Boolean(enabled);
    for (const mat of materials) {
      mat.transparent = on;
      mat.opacity = on ? 0.28 : 1;
      mat.wireframe = on;
      mat.depthWrite = !on;
      mat.needsUpdate = true;
    }
  }

  function setVariant() {
    // Catalog cards still switch HUD copy; the hangar hero is the real Ola mesh.
  }

  return {
    scooter,
    deckY,
    baseZ,
    alloyMat,
    darkTrimMat,
    setBlueprintMode,
    setVariant,
    createInspectionParts: () => createScooterParts(scooter),
  };
}
