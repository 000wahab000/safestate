import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

function buildGlovedHand(side, matSleeve, matCuff, matGlove, matGrip) {
  const isRight = side === 'right';
  const sign = isRight ? 1 : -1;
  const hand = new THREE.Group();
  hand.name = `${side}_hand`;

  // Insulated forearm sleeve
  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.24, 14), matSleeve);
  forearm.rotation.x = Math.PI / 2.25;
  forearm.position.set(0, -0.045, 0.12);

  // Amber HV dielectric safety cuff
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.041, 0.035, 16), matCuff);
  cuff.rotation.x = Math.PI / 2.25;
  cuff.position.set(0, -0.015, 0.025);

  // Gloved palm
  const palm = new THREE.Mesh(new RoundedBoxGeometry(0.072, 0.028, 0.082, 2, 0.01), matGlove);
  palm.position.set(0, 0.004, -0.035);

  // Thumb + 4 articulated fingers
  const fingers = new THREE.Group();
  const thumb = new THREE.Mesh(new RoundedBoxGeometry(0.018, 0.018, 0.045, 2, 0.006), matGrip);
  thumb.position.set(-sign * 0.038, 0.008, -0.035);
  thumb.rotation.y = sign * 0.45;
  fingers.add(thumb);

  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new RoundedBoxGeometry(0.014, 0.016, 0.052, 2, 0.005), matGrip);
    f.position.set((i - 1.5) * 0.017, 0.005, -0.09);
    fingers.add(f);
  }

  const holdAnchor = new THREE.Group();
  holdAnchor.position.set(-sign * 0.012, 0.03, -0.075);

  hand.add(forearm, cuff, palm, fingers, holdAnchor);
  return { hand, fingers, holdAnchor };
}

/**
 * First-person left & right HV insulated mechanic hands framed on the sides
 * of the camera, with walk bob, reach animation, and tool-hold anchor.
 */
export function createMechanicHands(camera) {
  const root = new THREE.Group();
  root.name = 'mechanic_hands';
  camera.add(root);

  const matSleeve = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.78, metalness: 0.08 });
  const matCuff = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.45, metalness: 0.15 });
  const matGlove = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.65, metalness: 0.1 });
  const matGrip = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.58, metalness: 0.14 });

  const left = buildGlovedHand('left', matSleeve, matCuff, matGlove, matGrip);
  const right = buildGlovedHand('right', matSleeve, matCuff, matGlove, matGrip);

  const restLeft = new THREE.Vector3(-0.34, -0.24, -0.42);
  const restRight = new THREE.Vector3(0.34, -0.24, -0.42);
  left.hand.position.copy(restLeft);
  right.hand.position.copy(restRight);
  left.hand.rotation.set(0.2, 0.24, -0.14);
  right.hand.rotation.set(0.2, -0.24, 0.14);

  root.add(left.hand, right.hand);

  let reachTimer = 0;
  let holding = false;

  function triggerReach() {
    reachTimer = 0.42;
  }

  function setHolding(isHolding) {
    holding = Boolean(isHolding);
    right.fingers.rotation.x = holding ? 0.55 : 0;
    if (holding) triggerReach();
  }

  function update(dt, elapsed, isMoving = false) {
    if (reachTimer > 0) reachTimer = Math.max(0, reachTimer - dt);
    const reach = Math.sin((reachTimer / 0.42) * Math.PI) * 0.12;
    const freq = isMoving ? 8.5 : 2.1;
    const ampY = isMoving ? 0.012 : 0.004;
    const bobL = Math.sin(elapsed * freq) * ampY;
    const bobR = Math.sin(elapsed * freq + (isMoving ? Math.PI : 0.4)) * ampY;

    left.hand.position.set(restLeft.x, restLeft.y + bobL, restLeft.z);
    right.hand.position.set(
      restRight.x - (holding ? 0.045 : 0),
      restRight.y + bobR + (holding ? 0.025 : 0),
      restRight.z - reach - (holding ? 0.03 : 0)
    );
  }

  return {
    root,
    leftHand: left.hand,
    rightHand: right.hand,
    holdAnchor: right.holdAnchor,
    triggerReach,
    setHolding,
    update,
  };
}
