import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

function makeDashTexture(anisotropy = 4) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#020617';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 244, 116);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('OLA MoveOS', 20, 36);
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 34px ui-monospace, monospace';
  ctx.fillText('54V HV', 20, 86);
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

function makeWheel(radius, width, metalMat, tireMat) {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.045, 0.048, 16, 32), tireMat);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius - 0.06, radius - 0.06, width * 0.72, 24), metalMat);
  rim.rotation.x = Math.PI / 2;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, width * 0.85, 16), metalMat);
  hub.rotation.x = Math.PI / 2;
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.48, radius * 0.48, 0.008, 24),
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.9, roughness: 0.25 })
  );
  disc.rotation.x = Math.PI / 2;
  disc.position.z = width * 0.38;
  g.add(tire, rim, hub, disc);
  return g;
}

function makeTube(points, radius, color, metalness = 0.2, roughness = 0.45) {
  const curve = new THREE.CatmullRomCurve3(points);
  const m = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 24, radius, 12, false),
    new THREE.MeshStandardMaterial({ color, metalness, roughness })
  );
  m.castShadow = true;
  return m;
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

  const bodyPaintMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.28,
    metalness: 0.15,
    transparent: true,
    opacity: 1,
  });
  const accentPaintMat = new THREE.MeshStandardMaterial({
    color: '#0ea5e9',
    roughness: 0.26,
    metalness: 0.2,
    transparent: true,
    opacity: 1,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.72,
    metalness: 0.12,
  });
  const seatLeatherMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.82,
    metalness: 0.05,
    transparent: true,
    opacity: 1,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#111827',
    roughness: 0.9,
    metalness: 0.05,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughnessMap: brushedRoughness,
    roughness: 0.32,
    metalness: 0.86,
  });
  const blueprintLineMat = new THREE.LineBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.85,
  });

  // 1:1 S1 blueprint anchors around center x = -0.11m (1.359m wheelbase -> -0.7895m to +0.5695m)
  const baseZ = -0.22;
  const deckY = 0.52;
  const frontAxleX = -0.79;
  const rearAxleX = 0.57;
  const wheelR = 0.215;

  // Front & Rear 12-inch wheels
  const frontWheel = makeWheel(wheelR, 0.095, alloyMat, tireMat);
  frontWheel.position.set(frontAxleX, deckY + wheelR, baseZ);
  const rearWheel = makeWheel(wheelR, 0.115, alloyMat, tireMat);
  rearWheel.position.set(rearAxleX, deckY + wheelR, baseZ);
  scooter.add(frontWheel, rearWheel);

  // Center kickstand holding scooter upright on lift
  for (const zSide of [-0.11, 0.11]) {
    const standLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.17, 10), darkTrimMat);
    standLeg.position.set(-0.08, deckY + 0.085, baseZ + zSide);
    scooter.add(standLeg);
  }

  // Front forks (dual telescopic vs Gen 1 single-sided arm)
  const dualForkGroup = new THREE.Group();
  for (const zFork of [-0.072, 0.072]) {
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, 0.48, 14), alloyMat);
    fork.position.set(frontAxleX + 0.07, deckY + 0.43, baseZ + zFork);
    fork.rotation.z = -0.27;
    dualForkGroup.add(fork);
  }
  const singleForkGroup = new THREE.Group();
  const monoArm = new THREE.Mesh(new RoundedBoxGeometry(0.055, 0.48, 0.045, 2, 0.01), alloyMat);
  monoArm.position.set(frontAxleX + 0.06, deckY + 0.43, baseZ + 0.085);
  monoArm.rotation.z = -0.25;
  singleForkGroup.add(monoArm);
  singleForkGroup.visible = false;
  scooter.add(dualForkGroup, singleForkGroup);

  const frontFender = new THREE.Mesh(
    new THREE.CylinderGeometry(0.245, 0.245, 0.13, 24, 1, true, Math.PI * 0.96, Math.PI * 0.56),
    new THREE.MeshStandardMaterial({
      color: accentPaintMat.color,
      roughness: 0.26,
      metalness: 0.2,
      side: THREE.DoubleSide,
    })
  );
  frontFender.rotation.x = Math.PI / 2;
  frontFender.position.set(frontAxleX, deckY + wheelR, baseZ);
  scooter.add(frontFender);

  // Exterior Body Shell group (becomes translucent + wireframe in Blueprint X-Ray mode)
  const shellMeshes = [];
  const wireframeGroup = new THREE.Group();
  wireframeGroup.visible = false;
  scooter.add(wireframeGroup);

  function addShellMesh(mesh) {
    shellMeshes.push(mesh);
    scooter.add(mesh);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 24), blueprintLineMat);
    edges.position.copy(mesh.position);
    edges.rotation.copy(mesh.rotation);
    wireframeGroup.add(edges);
  }

  // Sculpted Ola Front Apron matching ~1899mm overall length silhouette
  const apronShape = new THREE.Shape();
  apronShape.moveTo(-0.74, deckY + 0.28);
  apronShape.quadraticCurveTo(-0.85, deckY + 0.58, -0.66, deckY + 0.87);
  apronShape.lineTo(-0.52, deckY + 0.87);
  apronShape.quadraticCurveTo(-0.63, deckY + 0.58, -0.56, deckY + 0.23);
  apronShape.closePath();
  const frontApron = new THREE.Mesh(
    new THREE.ExtrudeGeometry(apronShape, {
      depth: 0.3,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.025,
      bevelSegments: 3,
    }),
    bodyPaintMat
  );
  frontApron.position.z = baseZ - 0.15;
  frontApron.castShadow = true;
  addShellMesh(frontApron);

  // Signature Ola "Smile" LED Halo Headlight + DRL rings
  const headlightBezel = new THREE.Mesh(
    new RoundedBoxGeometry(0.04, 0.11, 0.22, 2, 0.015),
    darkTrimMat
  );
  headlightBezel.position.set(-0.78, deckY + 0.7, baseZ);
  headlightBezel.rotation.z = -0.22;
  const drlRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.065, 0.009, 10, 28),
    new THREE.MeshBasicMaterial({ color: '#e0f2fe' })
  );
  drlRing.rotation.y = Math.PI / 2;
  drlRing.position.set(-0.805, deckY + 0.7, baseZ);
  scooter.add(headlightBezel, drlRing);

  // Steering stem, 850mm width handlebars, 7" MoveOS touchscreen dash, mirrors (~1288mm top height)
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.042, 0.24, 16), darkTrimMat);
  stem.position.set(-0.6, deckY + 0.9, baseZ);
  stem.rotation.z = -0.2;
  const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.74, 16), alloyMat);
  handleBar.rotation.x = Math.PI / 2;
  handleBar.position.set(-0.58, deckY + 0.99, baseZ);

  const dashHousing = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.11, 0.2, 2, 0.015), darkTrimMat);
  dashHousing.position.set(-0.59, deckY + 1.01, baseZ);
  dashHousing.rotation.z = -0.38;
  const dashScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.16, 0.085),
    new THREE.MeshBasicMaterial({ map: makeDashTexture(anisotropy) })
  );
  dashScreen.rotation.y = Math.PI / 2;
  dashScreen.rotation.x = -0.38;
  dashScreen.position.set(-0.542, deckY + 1.015, baseZ);

  const visor = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.14, 0.22, 2, 0.01), darkTrimMat);
  visor.position.set(-0.65, deckY + 1.06, baseZ);
  visor.rotation.z = -0.32;

  for (const zGrip of [-0.34, 0.34]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.13, 14), darkTrimMat);
    grip.rotation.x = Math.PI / 2;
    grip.position.set(-0.58, deckY + 0.99, baseZ + zGrip);
    const mirrorStem = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.16, 10), darkTrimMat);
    mirrorStem.position.set(-0.58, deckY + 1.07, baseZ + zGrip * 0.88);
    const mirrorHead = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.07, 0.11, 2, 0.01), darkTrimMat);
    mirrorHead.position.set(-0.58, deckY + 1.15, baseZ + zGrip * 0.98);
    scooter.add(grip, mirrorStem, mirrorHead);
  }
  scooter.add(stem, handleBar, dashHousing, dashScreen, visor);

  // Tubular Etergo-derived underfloor cradle frame (160mm clearance above deckY)
  const chassisGroup = new THREE.Group();
  for (const zRail of [-0.17, 0.17]) {
    chassisGroup.add(
      makeTube(
        [
          new THREE.Vector3(-0.58, deckY + 0.62, baseZ + zRail * 0.45),
          new THREE.Vector3(-0.54, deckY + 0.19, baseZ + zRail),
          new THREE.Vector3(-0.04, deckY + 0.18, baseZ + zRail),
          new THREE.Vector3(0.32, deckY + 0.46, baseZ + zRail * 0.9),
          new THREE.Vector3(0.68, deckY + 0.5, baseZ + zRail * 0.7),
        ],
        0.015,
        '#64748b',
        0.65,
        0.4
      )
    );
  }
  scooter.add(chassisGroup);

  // Flat Floorboard shell (160mm ground clearance) + contoured banana-pack lower cradle
  const floorboardFrame = new THREE.Mesh(new RoundedBoxGeometry(0.74, 0.085, 0.4, 3, 0.015), darkTrimMat);
  floorboardFrame.position.set(-0.26, deckY + 0.2, baseZ);
  floorboardFrame.castShadow = true;
  const floorCoverOpen = new THREE.Mesh(new RoundedBoxGeometry(0.54, 0.02, 0.32, 2, 0.006), darkTrimMat);
  floorCoverOpen.position.set(-0.34, deckY + 0.32, baseZ - 0.24);
  floorCoverOpen.rotation.x = -1.1;
  scooter.add(floorboardFrame, floorCoverOpen);

  // Internal DC-DC Converter (HV -> 12V) + Underfloor BMS Busbar detail
  const dcdcBox = new THREE.Mesh(
    new RoundedBoxGeometry(0.11, 0.055, 0.12, 2, 0.008),
    new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.7, roughness: 0.32 })
  );
  dcdcBox.position.set(-0.46, deckY + 0.33, baseZ - 0.04);
  scooter.add(dcdcBox);

  // Variant Powertrains: Gen 3 Chain + Integrated MCU | Gen 2 Belt | Hub Motor
  const midDriveGroup = new THREE.Group();
  const midMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.14, 20), alloyMat);
  midMotor.rotation.x = Math.PI / 2;
  midMotor.position.set(0.18, deckY + 0.26, baseZ);
  const driveGuard = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.08, 0.045, 2, 0.015), darkTrimMat);
  driveGuard.position.set(0.38, deckY + 0.23, baseZ + 0.11);
  driveGuard.rotation.z = -0.1;
  const integratedMcuFin = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.09, 0.16, 2, 0.01), alloyMat);
  integratedMcuFin.position.set(0.24, deckY + 0.37, baseZ - 0.03);
  midDriveGroup.add(midMotor, driveGuard, integratedMcuFin);

  const hubMotorRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.13, 0.12, 24),
    new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.8, roughness: 0.3 })
  );
  hubMotorRing.rotation.x = Math.PI / 2;
  hubMotorRing.position.set(rearAxleX, deckY + wheelR, baseZ);
  hubMotorRing.visible = false;
  scooter.add(midDriveGroup, hubMotorRing);

  // Sculpted Ola Rear Body Shell + 34L Under-Seat Service Bay + Hinged Seat (0.791m closed height)
  // Sculpted Ola Rear Body Fairing (ExtrudeGeometry side silhouette with curved tail & wheel arch)
  const rearShape = new THREE.Shape();
  rearShape.moveTo(0.02, deckY + 0.22);
  rearShape.quadraticCurveTo(-0.02, deckY + 0.48, 0.08, deckY + 0.53);
  rearShape.lineTo(0.68, deckY + 0.51);
  rearShape.quadraticCurveTo(0.84, deckY + 0.49, 0.81, deckY + 0.34);
  rearShape.quadraticCurveTo(0.75, deckY + 0.27, 0.69, deckY + 0.34);
  rearShape.quadraticCurveTo(0.57, deckY + 0.47, 0.44, deckY + 0.31);
  rearShape.quadraticCurveTo(0.32, deckY + 0.22, 0.02, deckY + 0.22);
  rearShape.closePath();

  const rearLowerBody = new THREE.Mesh(
    new THREE.ExtrudeGeometry(rearShape, {
      depth: 0.36,
      bevelEnabled: true,
      bevelThickness: 0.032,
      bevelSize: 0.024,
      bevelSegments: 3,
    }),
    bodyPaintMat
  );
  rearLowerBody.position.z = baseZ - 0.18;
  rearLowerBody.castShadow = true;
  addShellMesh(rearLowerBody);

  const rearAccentStripe = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.038, 0.41, 2, 0.01), accentPaintMat);
  rearAccentStripe.position.set(0.36, deckY + 0.46, baseZ);
  rearAccentStripe.rotation.z = -0.04;
  addShellMesh(rearAccentStripe);

  const tailLight = new THREE.Mesh(
    new RoundedBoxGeometry(0.03, 0.04, 0.2, 2, 0.01),
    new THREE.MeshBasicMaterial({ color: '#ef4444' })
  );
  tailLight.position.set(0.815, deckY + 0.42, baseZ);

  const seatGroup = new THREE.Group();
  seatGroup.position.set(0.04, deckY + 0.56, baseZ);
  seatGroup.rotation.z = 0.72;
  const seatMesh = new THREE.Mesh(new RoundedBoxGeometry(0.66, 0.09, 0.32, 3, 0.028), seatLeatherMat);
  seatMesh.position.set(0.33, 0.04, 0);
  seatMesh.castShadow = true;
  seatGroup.add(seatMesh);
  shellMeshes.push(seatMesh);

  for (const zArm of [-0.09, 0.09]) {
    const swing = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.055, 0.035, 2, 0.008), alloyMat);
    swing.position.set(0.42, deckY + 0.21, baseZ + zArm);
    scooter.add(swing);
  }
  scooter.add(tailLight, seatGroup);

  // HV orange conduit + 12V CAN/LIN auxiliary harness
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

  // Blueprint Dimension Overlay (1359mm Wheelbase + 1899mm Length + 160mm Clearance)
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
    driveGuard.material.color.set(variant === 'gen3' ? '#334155' : '#1e293b');
    accentPaintMat.color.set(
      variant === 'gen3' ? '#0ea5e9' : variant === 'hub' ? '#10b981' : isGen1 ? '#f97316' : '#6366f1'
    );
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
