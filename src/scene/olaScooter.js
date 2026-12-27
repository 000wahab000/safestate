import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

function makeDashTexture(anisotropy = 4) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#020617';
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillText('OLA  MoveOS', 28, 48);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 72px ui-monospace, monospace';
  ctx.fillText('0', 28, 140);
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillText('km/h', 92, 140);
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 32px ui-monospace, monospace';
  ctx.fillText('54V HV', 28, 210);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '24px system-ui, sans-serif';
  ctx.fillText('PARK', 360, 210);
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

function makeWheel(radius, width, metalMat, tireMat, accentMat) {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.038, 0.052, 18, 40), tireMat);
  const sidewall = new THREE.Mesh(
    new THREE.TorusGeometry(radius - 0.07, 0.018, 10, 36),
    new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.85 })
  );
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius - 0.078, radius - 0.078, width * 0.55, 28), metalMat);
  rim.rotation.x = Math.PI / 2;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, width * 0.9, 18), metalMat);
  hub.rotation.x = Math.PI / 2;
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(new RoundedBoxGeometry(radius * 0.72, 0.018, 0.022, 1, 0.004), metalMat);
    spoke.rotation.z = (i / 5) * Math.PI * 2;
    spoke.position.z = width * 0.12;
    g.add(spoke);
  }
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.42, radius * 0.42, 0.007, 28),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.92, roughness: 0.22 })
  );
  disc.rotation.x = Math.PI / 2;
  disc.position.z = width * 0.34;
  const decal = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.09, 0.006, 8, 32), accentMat);
  decal.position.z = width * 0.3;
  g.add(tire, sidewall, rim, hub, disc, decal);
  return g;
}

function makeTube(points, radius, color, metalness = 0.2, roughness = 0.45) {
  const curve = new THREE.CatmullRomCurve3(points);
  const m = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 28, radius, 12, false),
    new THREE.MeshStandardMaterial({ color, metalness, roughness })
  );
  m.castShadow = true;
  return m;
}

function extrudeSide(shape, depth, material, z) {
  const mesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.014,
      bevelSegments: 4,
      curveSegments: 18,
    }),
    material
  );
  mesh.position.z = z;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds a 1:1 true-scale Ola S1 EV scooter on the hydraulic lift
 * (Length 1.899m, Wheelbase 1.359m, Ground Clearance 0.160m, Seat 0.791m).
 * Supports live model variant switching ('gen3' | 'gen2' | 'gen1' | 'hub')
 * and a toggleable CAD Blueprint X-Ray cutaway mode.
 */
export function buildOlaScooter({ anisotropy, brushedRoughness }) {
  const scooter = new THREE.Group();
  scooter.name = 'ola_scooter';

  const bodyPaintMat = new THREE.MeshPhysicalMaterial({
    color: '#f1f5f9',
    roughness: 0.22,
    metalness: 0.18,
    clearcoat: 0.72,
    clearcoatRoughness: 0.18,
    transparent: true,
    opacity: 1,
  });
  const accentPaintMat = new THREE.MeshPhysicalMaterial({
    color: '#2563eb',
    roughness: 0.24,
    metalness: 0.22,
    clearcoat: 0.6,
    clearcoatRoughness: 0.2,
    transparent: true,
    opacity: 1,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.62,
    metalness: 0.18,
  });
  const seatLeatherMat = new THREE.MeshStandardMaterial({
    color: '#111827',
    roughness: 0.78,
    metalness: 0.04,
    transparent: true,
    opacity: 1,
  });
  const seatAccentMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughness: 0.7,
    metalness: 0.06,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#0b1220',
    roughness: 0.92,
    metalness: 0.04,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: '#d6dee8',
    roughnessMap: brushedRoughness,
    roughness: 0.28,
    metalness: 0.88,
  });
  const lampMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe' });
  const blueprintLineMat = new THREE.LineBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.85,
  });

  const baseZ = -0.22;
  const deckY = 0.52;
  const frontAxleX = -0.79;
  const rearAxleX = 0.57;
  const wheelR = 0.215;

  const frontWheel = makeWheel(wheelR, 0.1, alloyMat, tireMat, accentPaintMat);
  frontWheel.position.set(frontAxleX, deckY + wheelR, baseZ);
  const rearWheel = makeWheel(wheelR, 0.12, alloyMat, tireMat, accentPaintMat);
  rearWheel.position.set(rearAxleX, deckY + wheelR, baseZ);
  scooter.add(frontWheel, rearWheel);

  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.2, 10), darkTrimMat);
  stand.position.set(-0.02, deckY + 0.1, baseZ + 0.16);
  stand.rotation.z = 0.18;
  const standFoot = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.012, 0.04, 1, 0.004), darkTrimMat);
  standFoot.position.set(0.02, deckY + 0.01, baseZ + 0.16);
  scooter.add(stand, standFoot);

  const dualForkGroup = new THREE.Group();
  for (const zFork of [-0.068, 0.068]) {
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.5, 16), alloyMat);
    fork.position.set(frontAxleX + 0.055, deckY + 0.42, baseZ + zFork);
    fork.rotation.z = -0.24;
    const slider = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.18, 16), darkTrimMat);
    slider.position.set(frontAxleX + 0.03, deckY + 0.28, baseZ + zFork);
    slider.rotation.z = -0.24;
    dualForkGroup.add(fork, slider);
  }
  const forkBrace = new THREE.Mesh(new RoundedBoxGeometry(0.04, 0.03, 0.16, 1, 0.006), darkTrimMat);
  forkBrace.position.set(frontAxleX + 0.08, deckY + 0.58, baseZ);
  dualForkGroup.add(forkBrace);
  const singleForkGroup = new THREE.Group();
  const monoArm = new THREE.Mesh(new RoundedBoxGeometry(0.055, 0.48, 0.045, 2, 0.01), alloyMat);
  monoArm.position.set(frontAxleX + 0.06, deckY + 0.43, baseZ + 0.085);
  monoArm.rotation.z = -0.25;
  singleForkGroup.add(monoArm);
  singleForkGroup.visible = false;
  scooter.add(dualForkGroup, singleForkGroup);

  const frontFender = new THREE.Mesh(
    new THREE.CylinderGeometry(0.248, 0.248, 0.145, 28, 1, true, Math.PI * 0.92, Math.PI * 0.62),
    new THREE.MeshPhysicalMaterial({
      color: accentPaintMat.color,
      roughness: 0.24,
      metalness: 0.2,
      clearcoat: 0.55,
      side: THREE.DoubleSide,
    })
  );
  frontFender.rotation.x = Math.PI / 2;
  frontFender.position.set(frontAxleX, deckY + wheelR, baseZ);
  scooter.add(frontFender);

  const shellMeshes = [];
  const wireframeGroup = new THREE.Group();
  wireframeGroup.visible = false;
  scooter.add(wireframeGroup);

  function addShellMesh(mesh) {
    shellMeshes.push(mesh);
    scooter.add(mesh);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 18), blueprintLineMat);
    edges.position.copy(mesh.position);
    edges.rotation.copy(mesh.rotation);
    wireframeGroup.add(edges);
  }

  const apronShape = new THREE.Shape();
  apronShape.moveTo(-0.8, deckY + 0.24);
  apronShape.bezierCurveTo(-0.92, deckY + 0.46, -0.9, deckY + 0.74, -0.72, deckY + 0.94);
  apronShape.lineTo(-0.52, deckY + 0.96);
  apronShape.bezierCurveTo(-0.6, deckY + 0.72, -0.58, deckY + 0.44, -0.48, deckY + 0.26);
  apronShape.lineTo(-0.64, deckY + 0.2);
  apronShape.closePath();
  addShellMesh(extrudeSide(apronShape, 0.32, bodyPaintMat, baseZ - 0.16));

  const apronAccent = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.42, 0.08, 2, 0.01), accentPaintMat);
  apronAccent.position.set(-0.72, deckY + 0.52, baseZ);
  apronAccent.rotation.z = -0.18;
  addShellMesh(apronAccent);

  const headlightHousing = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.13, 0.24, 3, 0.02), darkTrimMat);
  headlightHousing.position.set(-0.8, deckY + 0.72, baseZ);
  headlightHousing.rotation.z = -0.2;
  const drlRing = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.008, 12, 36), lampMat);
  drlRing.rotation.y = Math.PI / 2;
  drlRing.position.set(-0.828, deckY + 0.72, baseZ);
  const projector = new THREE.Mesh(new THREE.CircleGeometry(0.038, 24), lampMat);
  projector.rotation.y = Math.PI / 2;
  projector.position.set(-0.83, deckY + 0.72, baseZ);
  scooter.add(headlightHousing, drlRing, projector);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.038, 0.24, 16), darkTrimMat);
  stem.position.set(-0.57, deckY + 0.94, baseZ);
  stem.rotation.z = -0.16;
  const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.7, 16), alloyMat);
  handleBar.rotation.x = Math.PI / 2;
  handleBar.position.set(-0.54, deckY + 1.03, baseZ);
  const barCowl = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.045, 0.28, 2, 0.012), bodyPaintMat);
  barCowl.position.set(-0.55, deckY + 1.05, baseZ);
  barCowl.rotation.z = -0.18;
  addShellMesh(barCowl);

  const dashHousing = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.11, 0.2, 3, 0.016), darkTrimMat);
  dashHousing.position.set(-0.56, deckY + 1.06, baseZ);
  dashHousing.rotation.z = -0.38;
  const dashScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.18, 0.095),
    new THREE.MeshBasicMaterial({ map: makeDashTexture(anisotropy) })
  );
  dashScreen.rotation.y = Math.PI / 2;
  dashScreen.rotation.x = -0.38;
  dashScreen.position.set(-0.52, deckY + 1.065, baseZ);

  for (const zGrip of [-0.34, 0.34]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, 0.11, 16), darkTrimMat);
    grip.rotation.x = Math.PI / 2;
    grip.position.set(-0.54, deckY + 1.03, baseZ + zGrip);
    const lever = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.012, 0.018, 1, 0.003), alloyMat);
    lever.position.set(-0.5, deckY + 1.015, baseZ + zGrip * 0.78);
    const mirrorStem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.14, 10), alloyMat);
    mirrorStem.position.set(-0.54, deckY + 1.12, baseZ + zGrip * 0.92);
    const mirrorHead = new THREE.Mesh(new RoundedBoxGeometry(0.022, 0.07, 0.11, 2, 0.012), bodyPaintMat);
    mirrorHead.position.set(-0.54, deckY + 1.2, baseZ + zGrip);
    scooter.add(grip, lever, mirrorStem, mirrorHead);
  }
  scooter.add(stem, handleBar, dashHousing, dashScreen);

  const chassisGroup = new THREE.Group();
  for (const zRail of [-0.16, 0.16]) {
    chassisGroup.add(
      makeTube(
        [
          new THREE.Vector3(-0.56, deckY + 0.6, baseZ + zRail * 0.4),
          new THREE.Vector3(-0.52, deckY + 0.18, baseZ + zRail),
          new THREE.Vector3(-0.02, deckY + 0.17, baseZ + zRail),
          new THREE.Vector3(0.34, deckY + 0.44, baseZ + zRail * 0.9),
          new THREE.Vector3(0.66, deckY + 0.48, baseZ + zRail * 0.7),
        ],
        0.014,
        '#64748b',
        0.65,
        0.4
      )
    );
  }
  scooter.add(chassisGroup);

  const floorboard = new THREE.Mesh(new RoundedBoxGeometry(0.78, 0.07, 0.42, 3, 0.018), darkTrimMat);
  floorboard.position.set(-0.24, deckY + 0.195, baseZ);
  floorboard.castShadow = true;
  const floorInset = new THREE.Mesh(
    new RoundedBoxGeometry(0.7, 0.012, 0.34, 2, 0.006),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.85 })
  );
  floorInset.position.set(-0.24, deckY + 0.232, baseZ);
  const floorCoverOpen = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.018, 0.3, 2, 0.006), accentPaintMat);
  floorCoverOpen.position.set(-0.32, deckY + 0.34, baseZ - 0.22);
  floorCoverOpen.rotation.x = -1.05;
  scooter.add(floorboard, floorInset, floorCoverOpen);

  const dcdcBox = new THREE.Mesh(
    new RoundedBoxGeometry(0.11, 0.055, 0.12, 2, 0.008),
    new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.7, roughness: 0.32 })
  );
  dcdcBox.position.set(-0.46, deckY + 0.33, baseZ - 0.04);
  scooter.add(dcdcBox);

  const midDriveGroup = new THREE.Group();
  const midMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.14, 22), alloyMat);
  midMotor.rotation.x = Math.PI / 2;
  midMotor.position.set(0.18, deckY + 0.26, baseZ);
  const chainCover = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.1, 0.05, 2, 0.016), darkTrimMat);
  chainCover.position.set(0.38, deckY + 0.24, baseZ + 0.12);
  chainCover.rotation.z = -0.08;
  const integratedMcuFin = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.09, 0.16, 2, 0.01), alloyMat);
  integratedMcuFin.position.set(0.24, deckY + 0.37, baseZ - 0.03);
  midDriveGroup.add(midMotor, chainCover, integratedMcuFin);

  const hubMotorRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.13, 0.12, 24),
    new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.8, roughness: 0.3 })
  );
  hubMotorRing.rotation.x = Math.PI / 2;
  hubMotorRing.position.set(rearAxleX, deckY + wheelR, baseZ);
  hubMotorRing.visible = false;
  scooter.add(midDriveGroup, hubMotorRing);

  const rearShape = new THREE.Shape();
  rearShape.moveTo(-0.02, deckY + 0.24);
  rearShape.bezierCurveTo(-0.04, deckY + 0.52, 0.08, deckY + 0.62, 0.2, deckY + 0.6);
  rearShape.lineTo(0.56, deckY + 0.58);
  rearShape.bezierCurveTo(0.76, deckY + 0.54, 0.88, deckY + 0.44, 0.84, deckY + 0.32);
  rearShape.quadraticCurveTo(0.78, deckY + 0.22, 0.7, deckY + 0.28);
  rearShape.quadraticCurveTo(0.56, deckY + 0.46, 0.42, deckY + 0.28);
  rearShape.quadraticCurveTo(0.28, deckY + 0.2, -0.02, deckY + 0.24);
  rearShape.closePath();
  addShellMesh(extrudeSide(rearShape, 0.38, bodyPaintMat, baseZ - 0.19));

  const rearAccent = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.03, 0.4, 2, 0.01), accentPaintMat);
  rearAccent.position.set(0.34, deckY + 0.48, baseZ);
  rearAccent.rotation.z = -0.05;
  addShellMesh(rearAccent);

  const tailLight = new THREE.Mesh(
    new RoundedBoxGeometry(0.028, 0.045, 0.22, 2, 0.01),
    new THREE.MeshBasicMaterial({ color: '#ef4444' })
  );
  tailLight.position.set(0.845, deckY + 0.4, baseZ);
  const grabRail = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.012, 10, 20, Math.PI), alloyMat);
  grabRail.rotation.y = Math.PI / 2;
  grabRail.rotation.z = Math.PI;
  grabRail.position.set(0.72, deckY + 0.58, baseZ);
  scooter.add(tailLight, grabRail);

  const seatGroup = new THREE.Group();
  seatGroup.position.set(0.04, deckY + 0.6, baseZ);
  seatGroup.rotation.z = 0.04;
  const seatMesh = new THREE.Mesh(new RoundedBoxGeometry(0.6, 0.07, 0.28, 4, 0.028), seatLeatherMat);
  seatMesh.position.set(0.3, 0.035, 0);
  seatMesh.castShadow = true;
  const seatInsert = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.022, 0.18, 2, 0.01), seatAccentMat);
  seatInsert.position.set(0.26, 0.078, 0);
  seatGroup.add(seatMesh, seatInsert);
  shellMeshes.push(seatMesh);

  const rearShock = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 12), alloyMat);
  rearShock.position.set(0.42, deckY + 0.34, baseZ - 0.12);
  rearShock.rotation.z = 0.35;
  scooter.add(rearShock);

  for (const zArm of [-0.1, 0.1]) {
    const swing = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.045, 0.03, 2, 0.008), alloyMat);
    swing.position.set(0.4, deckY + 0.2, baseZ + zArm);
    scooter.add(swing);
  }
  scooter.add(seatGroup);

  scooter.add(
    makeTube(
      [
        new THREE.Vector3(-0.08, deckY + 0.24, baseZ + 0.16),
        new THREE.Vector3(0.06, deckY + 0.26, baseZ + 0.16),
        new THREE.Vector3(0.24, deckY + 0.36, baseZ + 0.14),
        new THREE.Vector3(0.34, deckY + 0.5, baseZ + 0.08),
      ],
      0.014,
      '#f97316'
    ),
    makeTube(
      [
        new THREE.Vector3(-0.46, deckY + 0.33, baseZ - 0.04),
        new THREE.Vector3(-0.56, deckY + 0.52, baseZ + 0.04),
        new THREE.Vector3(-0.58, deckY + 0.84, baseZ + 0.06),
      ],
      0.009,
      '#38bdf8'
    ),
    makeTube(
      [
        new THREE.Vector3(-0.48, deckY + 0.24, baseZ + 0.16),
        new THREE.Vector3(-0.56, deckY + 0.48, baseZ + 0.16),
        new THREE.Vector3(-0.58, deckY + 0.72, baseZ + 0.14),
      ],
      0.011,
      '#ea580c'
    )
  );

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
    chainCover.material.color.set(variant === 'gen3' ? '#334155' : '#1e293b');
    const accent = variant === 'gen3' ? '#2563eb' : variant === 'hub' ? '#10b981' : isGen1 ? '#f97316' : '#6366f1';
    accentPaintMat.color.set(accent);
    frontFender.material.color.set(accent);
  }

  return {
    scooter,
    deckY,
    baseZ,
    alloyMat,
    darkTrimMat,
    setBlueprintMode,
    setVariant,
  };
}
