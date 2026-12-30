import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const LOOK_HALF_LIFE = 0.07;
const BOB_HALF_LIFE = 0.09;
const REACH_OUT_HALF_LIFE = 0.045;
const REACH_BACK_HALF_LIFE = 0.08;
const GRIP_HALF_LIFE = 0.05;
const HOVER_HALF_LIFE = 0.06;

export function stepSpring(pos, vel, target, halfLife, dt) {
  const step = Math.min(Math.max(dt, 0), 0.05);
  const omega = (2 * Math.LN2) / Math.max(halfLife, 1e-4);
  const x = pos - target;
  const decay = Math.exp(-omega * step);
  const temp = (vel + omega * x) * step;
  return {
    pos: target + (x + temp) * decay,
    vel: (vel - omega * temp) * decay,
  };
}

function addFinger(parent, material, { x, y, z, length, width, curl = 0 }) {
  const knuckle = new THREE.Group();
  knuckle.position.set(x, y, z);
  const proximal = new THREE.Mesh(new RoundedBoxGeometry(width, width * 0.92, length * 0.52, 2, 0.004), material);
  proximal.position.z = -length * 0.26;
  const distal = new THREE.Group();
  distal.position.z = -length * 0.52;
  const tip = new THREE.Mesh(new RoundedBoxGeometry(width * 0.88, width * 0.82, length * 0.48, 2, 0.0035), material);
  tip.position.z = -length * 0.24;
  distal.add(tip);
  knuckle.add(proximal, distal);
  knuckle.userData.distal = distal;
  knuckle.rotation.x = curl;
  parent.add(knuckle);
  return knuckle;
}

function buildGlovedHand(side, matSleeve, matCuff, matGlove, matGrip) {
  const isRight = side === 'right';
  const sign = isRight ? 1 : -1;
  const hand = new THREE.Group();
  hand.name = `${side}_hand`;

  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.044, 0.26, 16), matSleeve);
  forearm.rotation.x = Math.PI / 2.2;
  forearm.position.set(0, -0.05, 0.13);

  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.042, 0.038, 16), matCuff);
  cuff.rotation.x = Math.PI / 2.2;
  cuff.position.set(0, -0.016, 0.028);

  const palm = new THREE.Mesh(new RoundedBoxGeometry(0.074, 0.03, 0.086, 3, 0.012), matGlove);
  palm.position.set(0, 0.002, -0.03);

  const fingers = new THREE.Group();
  fingers.name = `${side}_fingers`;
  const joints = [];

  const thumb = new THREE.Group();
  thumb.position.set(-sign * 0.04, 0.006, -0.028);
  thumb.rotation.y = sign * 0.55;
  thumb.rotation.z = sign * 0.25;
  const thumbJoints = [];
  thumbJoints.push(addFinger(thumb, matGrip, { x: 0, y: 0, z: 0, length: 0.05, width: 0.017 }));
  fingers.add(thumb);
  joints.push(...thumbJoints);

  for (let i = 0; i < 4; i++) {
    const length = i === 1 || i === 2 ? 0.062 : 0.054;
    joints.push(
      addFinger(fingers, matGrip, {
        x: (i - 1.5) * 0.017,
        y: 0.004,
        z: -0.068,
        length,
        width: 0.0145,
      })
    );
  }

  const holdAnchor = new THREE.Group();
  holdAnchor.position.set(-sign * 0.01, 0.028, -0.078);

  hand.add(forearm, cuff, palm, fingers, holdAnchor);
  return { hand, fingers, joints, holdAnchor };
}

function setGrip(handRig, amount) {
  const curl = amount * 0.95;
  for (const joint of handRig.joints) {
    joint.rotation.x = curl;
    if (joint.userData.distal) joint.userData.distal.rotation.x = curl * 0.7;
  }
}

/**
 * First-person HV gloves. Look sway, walk bob, hover lean, grip, and reach
 * are layered with critically damped springs so a click moves the hand on
 * the same frame and never waits for the animation to finish.
 */
export function createMechanicHands(camera) {
  const root = new THREE.Group();
  root.name = 'mechanic_hands';
  camera.add(root);

  const matSleeve = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.78, metalness: 0.08 });
  const matCuff = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.42, metalness: 0.16 });
  const matGlove = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.58, metalness: 0.08 });
  const matGrip = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.5, metalness: 0.12 });

  const left = buildGlovedHand('left', matSleeve, matCuff, matGlove, matGrip);
  const right = buildGlovedHand('right', matSleeve, matCuff, matGlove, matGrip);

  const restLeft = new THREE.Vector3(-0.21, -0.12, -0.35);
  const restRight = new THREE.Vector3(0.21, -0.12, -0.35);
  left.hand.position.copy(restLeft);
  right.hand.position.copy(restRight);
  left.hand.rotation.set(0.08, 0.34, -0.08);
  right.hand.rotation.set(0.08, -0.34, 0.08);
  root.add(left.hand, right.hand);

  const swayX = { pos: 0, vel: 0 };
  const swayY = { pos: 0, vel: 0 };
  const swayRoll = { pos: 0, vel: 0 };
  const bob = { pos: 0, vel: 0 };
  const reach = { pos: 0, vel: 0 };
  const grip = { pos: 0, vel: 0 };
  const hover = { pos: 0, vel: 0 };
  let reachPhase = 'idle';
  let holding = false;
  let bobPhase = 0;

  function triggerReach() {
    reachPhase = 'out';
    reach.pos = Math.max(reach.pos, 0.18);
    reach.vel = Math.min(reach.vel, -4);
  }

  function setHolding(isHolding) {
    holding = Boolean(isHolding);
    if (holding) triggerReach();
  }

  function update(dt, _elapsed, motion = false) {
    const state = typeof motion === 'boolean' ? { moving: motion } : motion || {};
    if (state.presenting) {
      root.visible = false;
      return;
    }
    root.visible = true;

    const step = Math.min(Math.max(dt, 0), 0.05);
    const lookYaw = THREE.MathUtils.clamp(state.lookYaw || 0, -0.12, 0.12);
    const lookPitch = THREE.MathUtils.clamp(state.lookPitch || 0, -0.1, 0.1);
    const swayTargetX = THREE.MathUtils.clamp(-lookYaw * 0.55, -0.035, 0.035);
    const swayTargetY = THREE.MathUtils.clamp(lookPitch * 0.42, -0.028, 0.028);
    const swayTargetRoll = THREE.MathUtils.clamp(-lookYaw * 0.7, -0.08, 0.08);

    Object.assign(swayX, stepSpring(swayX.pos, swayX.vel, swayTargetX, LOOK_HALF_LIFE, step));
    Object.assign(swayY, stepSpring(swayY.pos, swayY.vel, swayTargetY, LOOK_HALF_LIFE, step));
    Object.assign(swayRoll, stepSpring(swayRoll.pos, swayRoll.vel, swayTargetRoll, LOOK_HALF_LIFE, step));

    const moveTarget = state.moving ? 1 : 0;
    Object.assign(bob, stepSpring(bob.pos, bob.vel, moveTarget, BOB_HALF_LIFE, step));
    bobPhase += step * (2.2 + bob.pos * 6.4);

    if (reachPhase === 'out' && reach.pos > 0.78) reachPhase = 'back';
    if (reachPhase === 'back' && reach.pos < 0.04 && Math.abs(reach.vel) < 0.4) reachPhase = 'idle';
    const reachTarget = reachPhase === 'out' ? 1 : 0;
    const reachHalf = reachPhase === 'out' ? REACH_OUT_HALF_LIFE : REACH_BACK_HALF_LIFE;
    Object.assign(reach, stepSpring(reach.pos, reach.vel, reachTarget, reachHalf, step));

    Object.assign(grip, stepSpring(grip.pos, grip.vel, holding ? 1 : 0, GRIP_HALF_LIFE, step));
    Object.assign(hover, stepSpring(hover.pos, hover.vel, state.hovering ? 1 : 0, HOVER_HALF_LIFE, step));

    const bobY = Math.sin(bobPhase) * (0.0035 + bob.pos * 0.011);
    const bobX = Math.cos(bobPhase) * bob.pos * 0.006;
    const reachZ = reach.pos * 0.11;
    const hoverLean = hover.pos * 0.028;

    left.hand.position.set(
      restLeft.x + swayX.pos - bobX,
      restLeft.y + swayY.pos + bobY,
      restLeft.z - reachZ * 0.35 - hoverLean * 0.4
    );
    right.hand.position.set(
      restRight.x + swayX.pos + bobX - hoverLean - grip.pos * 0.04,
      restRight.y + swayY.pos - bobY + grip.pos * 0.022,
      restRight.z - reachZ - hoverLean * 0.5 - grip.pos * 0.028
    );

    left.hand.rotation.set(0.08 + swayY.pos * 1.4, 0.34 + swayX.pos * 1.6, -0.08 + swayRoll.pos);
    right.hand.rotation.set(
      0.08 + swayY.pos * 1.4 - reach.pos * 0.12,
      -0.34 + swayX.pos * 1.6,
      0.08 + swayRoll.pos
    );

    setGrip(left, grip.pos * 0.25);
    setGrip(right, Math.max(grip.pos, reach.pos * 0.35));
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
