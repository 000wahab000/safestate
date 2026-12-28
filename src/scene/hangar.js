import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Text } from 'troika-three-text';

function makeBayFloorTexture(anisotropy = 4) {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#2a3038';
  ctx.fillRect(0, 0, size, size);

  // Subtle concrete tile seams
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 8; i++) {
    const p = (size / 8) * i;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Painted yellow safety perimeter around central service lift
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 10;
  ctx.strokeRect(230, 260, 564, 504);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function makeShutterTexture(anisotropy = 4) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 24) {
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, y, 512, 14);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, y + 14, 512, 4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Builds the EV service hangar bay (walls, trusses, LED light bars, floor),
 * hydraulic scissor lift, and rolling HV diagnostic cart.
 */
export function buildHangarAndLift({
  anisotropy,
  brushedRoughness,
  esdMatMap,
  makeDecalTexture,
}) {
  const roomGroup = new THREE.Group();
  const bayGroup = new THREE.Group();

  const steelMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughnessMap: brushedRoughness,
    roughness: 0.45,
    metalness: 0.78,
  });
  const pillarMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.55,
    metalness: 0.65,
  });
  const liftDeckMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    roughnessMap: brushedRoughness,
    roughness: 0.42,
    metalness: 0.72,
  });
  const hazardYellowMat = new THREE.MeshStandardMaterial({
    color: '#eab308',
    roughness: 0.45,
    metalness: 0.25,
  });
  const cartRedMat = new THREE.MeshStandardMaterial({
    color: '#b91c1c',
    roughness: 0.36,
    metalness: 0.4,
  });

  // 1. Hangar Epoxy Floor
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshStandardMaterial({
      map: makeBayFloorTexture(anisotropy),
      roughness: 0.72,
      metalness: 0.12,
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  roomGroup.add(floor);

  // 2. Hangar Back Wall, Roll-Up Garage Shutter, Side Walls & Steel Columns
  const backWall = new THREE.Mesh(
    new THREE.BoxGeometry(14, 4.4, 0.14),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 })
  );
  backWall.position.set(0, 2.2, -3.0);
  backWall.receiveShadow = true;

  const shutter = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 3.1),
    new THREE.MeshStandardMaterial({ map: makeShutterTexture(anisotropy), roughness: 0.5, metalness: 0.55 })
  );
  shutter.position.set(-1.1, 1.55, -2.91);

  const wallSign = new THREE.Group();
  wallSign.position.set(2.15, 2.08, -2.91);
  const signPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 0.52),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.5 })
  );
  const signHeader = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 0.14),
    new THREE.MeshBasicMaterial({ color: '#eab308' })
  );
  signHeader.position.set(0, 0.19, 0.002);
  const signTitle = new Text();
  signTitle.text = 'EV SERVICE HANGAR';
  signTitle.fontSize = 0.085;
  signTitle.color = '#0f172a';
  signTitle.anchorX = 'center';
  signTitle.anchorY = 'middle';
  signTitle.position.set(0, 0.19, 0.006);
  signTitle.sync();

  const signSub = new Text();
  signSub.text = '54V ISOLATION BAY';
  signSub.fontSize = 0.135;
  signSub.color = '#f8fafc';
  signSub.anchorX = 'center';
  signSub.anchorY = 'middle';
  signSub.position.set(0, -0.05, 0.006);
  signSub.sync();
  wallSign.add(signPlate, signHeader, signTitle, signSub);

  // Side hangar walls
  for (const sx of [-5.8, 5.8]) {
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 4.4, 12),
      new THREE.MeshStandardMaterial({ color: '#1a2436', roughness: 0.88 })
    );
    wall.position.set(sx, 2.2, 0);
    roomGroup.add(wall);
  }

  // Steel I-beam columns & overhead hangar roof trusses + glowing LED shop bars
  for (const zPos of [-2.85, -0.6, 1.65]) {
    for (const xPos of [-5.5, 5.5]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.2, 0.2), pillarMat);
      col.position.set(xPos, 2.1, zPos);
      roomGroup.add(col);
    }
    const truss = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.16, 0.16), pillarMat);
    truss.position.set(0, 4.05, zPos);
    roomGroup.add(truss);

    const ledHousing = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.05, 0.18), steelMat);
    ledHousing.position.set(0, 3.92, zPos);
    const ledStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 0.12),
      new THREE.MeshBasicMaterial({ color: '#f8fafc' })
    );
    ledStrip.rotation.x = Math.PI / 2;
    ledStrip.position.set(0, 3.89, zPos);
    roomGroup.add(ledHousing, ledStrip);
  }

  // Back wall tool pegboard & safety stripes
  const pegboard = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.92, 0.05),
    new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.75 })
  );
  pegboard.position.set(2.2, 1.15, -2.9);
  roomGroup.add(backWall, shutter, wallSign, pegboard);

  // 3. Hydraulic Two-Wheeler Scissor Lift (centered at x=-0.12, z=-0.22, deck top at y=0.52)
  const lift = new THREE.Group();
  lift.name = 'bench';

  const baseFrame = new THREE.Mesh(new RoundedBoxGeometry(2.15, 0.04, 0.82, 2, 0.008), pillarMat);
  baseFrame.position.set(-0.12, 0.02, -0.22);
  baseFrame.receiveShadow = true;

  // Scissor X-arms
  for (const zSide of [-0.46, 0.02]) {
    for (const angle of [0.36, -0.36]) {
      const arm = new THREE.Mesh(new RoundedBoxGeometry(1.15, 0.055, 0.045, 2, 0.006), cartRedMat);
      arm.position.set(-0.12, 0.27, zSide);
      arm.rotation.z = angle;
      arm.castShadow = true;
      lift.add(arm);
    }
  }

  const liftDeck = new THREE.Mesh(new RoundedBoxGeometry(2.28, 0.06, 0.84, 3, 0.012), liftDeckMat);
  liftDeck.position.set(-0.12, 0.49, -0.22);
  liftDeck.castShadow = true;
  liftDeck.receiveShadow = true;

  // Safety yellow edge rails + rear loading ramp
  for (const zEdge of [-0.62, 0.18]) {
    const rail = new THREE.Mesh(new RoundedBoxGeometry(2.24, 0.02, 0.04, 2, 0.004), hazardYellowMat);
    rail.position.set(-0.12, 0.525, zEdge);
    lift.add(rail);
  }
  const ramp = new THREE.Mesh(new RoundedBoxGeometry(0.55, 0.03, 0.72, 2, 0.006), liftDeckMat);
  ramp.position.set(1.22, 0.26, -0.22);
  ramp.rotation.z = -0.82;
  const liftText = new Text();
  liftText.text = 'OLA S1 BAY  ·  1359 MM WHEELBASE';
  liftText.fontSize = 0.042;
  liftText.color = '#94a3b8';
  liftText.anchorX = 'center';
  liftText.anchorY = 'middle';
  liftText.position.set(-0.12, 0.49, 0.21);
  liftText.sync();
  lift.add(baseFrame, liftDeck, ramp, liftText);
  bayGroup.add(lift);

  // 4. Rolling HV Diagnostic Side Cart (in front-right at x=0.45, z=0.68, top at y=0.76)
  const cart = new THREE.Group();
  cart.name = 'diagnostic_cart';
  const cartTop = new THREE.Mesh(new RoundedBoxGeometry(1.18, 0.045, 0.52, 2, 0.01), steelMat);
  cartTop.position.set(0.45, 0.74, 0.68);
  cartTop.castShadow = true;
  cartTop.receiveShadow = true;

  const esdMat = new THREE.Mesh(
    new RoundedBoxGeometry(1.1, 0.012, 0.45, 2, 0.004),
    new THREE.MeshStandardMaterial({ map: esdMatMap, roughness: 0.88 })
  );
  esdMat.position.set(0.45, 0.768, 0.68);
  esdMat.receiveShadow = true;

  const cartDrawer = new THREE.Mesh(new RoundedBoxGeometry(1.08, 0.18, 0.46, 2, 0.01), cartRedMat);
  cartDrawer.position.set(0.45, 0.61, 0.68);
  cartDrawer.castShadow = true;

  const cartShelf = new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.03, 0.46, 2, 0.006), steelMat);
  cartShelf.position.set(0.45, 0.2, 0.68);

  for (const [cx, cz] of [[-0.08, 0.46], [0.98, 0.46], [-0.08, 0.9], [0.98, 0.9]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.68, 12), steelMat);
    post.position.set(cx, 0.4, cz);
    const caster = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 14), pillarMat);
    caster.rotation.x = Math.PI / 2;
    caster.position.set(cx, 0.04, cz);
    cart.add(post, caster);
  }
  cart.add(cartTop, esdMat, cartDrawer, cartShelf);
  bayGroup.add(cart);

  return { roomGroup, bayGroup };
}
