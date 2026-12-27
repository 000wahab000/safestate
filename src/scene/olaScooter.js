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
 * Builds an Ola S1-style EV electric scooter standing upright on the hydraulic lift
 * (lift surface y=0.52, center z=-0.22, facing -X).
 * Returns interactive part mounts + dash screen handle.
 */
export function buildOlaScooter({ anisotropy, brushedRoughness }) {
  const scooter = new THREE.Group();
  scooter.name = 'ola_scooter';

  // Signature Ola Matte Porcelain White + Midnight Anthracite + Mint-Teal trim
  const bodyPaintMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.28,
    metalness: 0.15,
  });
  const accentPaintMat = new THREE.MeshStandardMaterial({
    color: '#0ea5e9',
    roughness: 0.26,
    metalness: 0.2,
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

  const baseZ = -0.22;
  const deckY = 0.52;

  // Front & Rear 12-inch wheels
  const frontWheel = makeWheel(0.2, 0.095, alloyMat, tireMat);
  frontWheel.position.set(-0.84, deckY + 0.2, baseZ);
  const rearWheel = makeWheel(0.2, 0.11, alloyMat, tireMat);
  rearWheel.position.set(0.62, deckY + 0.2, baseZ);
  scooter.add(frontWheel, rearWheel);

  // Center kickstand holding scooter upright on lift
  for (const zSide of [-0.11, 0.11]) {
    const standLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 10), darkTrimMat);
    standLeg.position.set(-0.08, deckY + 0.1, baseZ + zSide);
    scooter.add(standLeg);
  }

  // Front telescopic fork & front fender
  for (const zFork of [-0.07, 0.07]) {
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.46, 14), alloyMat);
    fork.position.set(-0.76, deckY + 0.41, baseZ + zFork);
    fork.rotation.z = -0.28;
    scooter.add(fork);
  }
  const frontFender = new THREE.Mesh(
    new THREE.CylinderGeometry(0.23, 0.23, 0.13, 20, 1, false, -0.4, 1.8),
    accentPaintMat
  );
  frontFender.rotation.x = Math.PI / 2;
  frontFender.position.set(-0.84, deckY + 0.21, baseZ);
  scooter.add(frontFender);

  // Sculpted Ola Front Apron (ExtrudeGeometry silhouette)
  const apronShape = new THREE.Shape();
  apronShape.moveTo(-0.78, deckY + 0.26);
  apronShape.quadraticCurveTo(-0.88, deckY + 0.56, -0.68, deckY + 0.84);
  apronShape.lineTo(-0.54, deckY + 0.84);
  apronShape.quadraticCurveTo(-0.66, deckY + 0.56, -0.58, deckY + 0.22);
  apronShape.closePath();
  const frontApron = new THREE.Mesh(
    new THREE.ExtrudeGeometry(apronShape, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 3 }),
    bodyPaintMat
  );
  frontApron.position.z = baseZ - 0.15;
  frontApron.castShadow = true;
  scooter.add(frontApron);

  // Signature Ola "Smile" LED Halo Headlight + Twin DRL rings
  const headlightBezel = new THREE.Mesh(
    new RoundedBoxGeometry(0.04, 0.11, 0.22, 2, 0.015),
    darkTrimMat
  );
  headlightBezel.position.set(-0.81, deckY + 0.68, baseZ);
  headlightBezel.rotation.z = -0.22;
  const drlRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.065, 0.009, 10, 28),
    new THREE.MeshBasicMaterial({ color: '#e0f2fe' })
  );
  drlRing.rotation.y = Math.PI / 2;
  drlRing.position.set(-0.835, deckY + 0.68, baseZ);
  scooter.add(headlightBezel, drlRing);

  // Steering stem, handlebar cowl, 7" touchscreen dash, grips, & mirrors
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.042, 0.22, 16), darkTrimMat);
  stem.position.set(-0.62, deckY + 0.88, baseZ);
  stem.rotation.z = -0.2;
  const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.68, 16), alloyMat);
  handleBar.rotation.x = Math.PI / 2;
  handleBar.position.set(-0.6, deckY + 0.96, baseZ);

  const dashHousing = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.11, 0.2, 2, 0.015), darkTrimMat);
  dashHousing.position.set(-0.61, deckY + 0.98, baseZ);
  dashHousing.rotation.z = -0.38;
  const dashScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.16, 0.085),
    new THREE.MeshBasicMaterial({ map: makeDashTexture(anisotropy) })
  );
  dashScreen.rotation.y = Math.PI / 2;
  dashScreen.rotation.x = -0.38;
  dashScreen.position.set(-0.562, deckY + 0.985, baseZ);

  const visor = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.14, 0.22, 2, 0.01), darkTrimMat);
  visor.position.set(-0.67, deckY + 1.03, baseZ);
  visor.rotation.z = -0.32;

  for (const zGrip of [-0.31, 0.31]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.13, 14), darkTrimMat);
    grip.rotation.x = Math.PI / 2;
    grip.position.set(-0.6, deckY + 0.96, baseZ + zGrip);
    const mirrorStem = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.14, 10), darkTrimMat);
    mirrorStem.position.set(-0.6, deckY + 1.03, baseZ + zGrip * 0.85);
    const mirrorHead = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.065, 0.1, 2, 0.01), darkTrimMat);
    mirrorHead.position.set(-0.6, deckY + 1.1, baseZ + zGrip * 0.95);
    scooter.add(grip, mirrorStem, mirrorHead);
  }
  scooter.add(stem, handleBar, dashHousing, dashScreen, visor);

  // Flat Scooter Floorboard Chassis (Battery bay recessed with open hinged service lid!)
  const floorboardFrame = new THREE.Mesh(new RoundedBoxGeometry(0.76, 0.09, 0.42, 3, 0.015), darkTrimMat);
  floorboardFrame.position.set(-0.26, deckY + 0.16, baseZ);
  floorboardFrame.castShadow = true;
  const floorCoverOpen = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.02, 0.34, 2, 0.006), darkTrimMat);
  floorCoverOpen.position.set(-0.34, deckY + 0.3, baseZ - 0.24);
  floorCoverOpen.rotation.x = -1.1; // propped open toward back so battery is exposed
  scooter.add(floorboardFrame, floorCoverOpen);

  // Sculpted Ola Rear Body Shell + Open Under-Seat Service Bay + Hinged Seat
  const rearLowerBody = new THREE.Mesh(new RoundedBoxGeometry(0.74, 0.28, 0.42, 4, 0.045), bodyPaintMat);
  rearLowerBody.position.set(0.38, deckY + 0.36, baseZ);
  rearLowerBody.castShadow = true;
  const rearAccentStripe = new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.06, 0.43, 2, 0.01), accentPaintMat);
  rearAccentStripe.position.set(0.38, deckY + 0.28, baseZ);
  const tailLight = new THREE.Mesh(
    new RoundedBoxGeometry(0.03, 0.045, 0.22, 2, 0.01),
    new THREE.MeshBasicMaterial({ color: '#ef4444' })
  );
  tailLight.position.set(0.755, deckY + 0.42, baseZ);

  // Hinged Seat propped open (42 deg) exposing the controller Work Point
  const seatGroup = new THREE.Group();
  seatGroup.position.set(0.06, deckY + 0.52, baseZ);
  seatGroup.rotation.z = 0.72;
  const seatMesh = new THREE.Mesh(new RoundedBoxGeometry(0.64, 0.09, 0.32, 3, 0.028), seatLeatherMat);
  seatMesh.position.set(0.32, 0.04, 0);
  seatMesh.castShadow = true;
  seatGroup.add(seatMesh);

  // Rear swingarm connecting body to rear hub motor
  for (const zArm of [-0.09, 0.09]) {
    const swing = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.055, 0.035, 2, 0.008), alloyMat);
    swing.position.set(0.46, deckY + 0.2, baseZ + zArm);
    scooter.add(swing);
  }
  scooter.add(rearLowerBody, rearAccentStripe, tailLight, seatGroup);

  // Internal HV orange conduit routing from Floorboard Battery -> Controller Work Point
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
        new THREE.Vector3(-0.48, deckY + 0.24, baseZ + 0.16),
        new THREE.Vector3(-0.56, deckY + 0.48, baseZ + 0.16),
        new THREE.Vector3(-0.58, deckY + 0.72, baseZ + 0.14),
      ],
      0.011,
      '#ea580c'
    )
  );

  return { scooter, deckY, baseZ, alloyMat, darkTrimMat };
}
