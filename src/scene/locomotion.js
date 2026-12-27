const EYE_HEIGHT = 1.62;
const WALK_SPEED = 2.15;
const LOOK_SENS = 0.0022;
const PITCH_LIMIT = 1.15;

export const HANGAR_BOUNDS = {
  minX: -5.4,
  maxX: 5.4,
  minZ: -1.6,
  maxZ: 5.2,
};

const KEEP_OUT = [
  { minX: -1.15, maxX: 1.15, minZ: -0.85, maxZ: 0.55 },
  { minX: -0.2, maxX: 1.15, minZ: 0.38, maxZ: 1.02 },
];

export function createLocomotionState({
  x = 0.32,
  y = EYE_HEIGHT,
  z = 2.95,
  yaw = 0,
  pitch = -0.12,
} = {}) {
  return { x, y, z, yaw, pitch };
}

export function clampToHangar(state) {
  state.x = Math.min(HANGAR_BOUNDS.maxX, Math.max(HANGAR_BOUNDS.minX, state.x));
  state.z = Math.min(HANGAR_BOUNDS.maxZ, Math.max(HANGAR_BOUNDS.minZ, state.z));
  state.y = EYE_HEIGHT;
  for (const box of KEEP_OUT) {
    const inside = state.x > box.minX && state.x < box.maxX && state.z > box.minZ && state.z < box.maxZ;
    if (!inside) continue;
    const left = state.x - box.minX;
    const right = box.maxX - state.x;
    const near = state.z - box.minZ;
    const far = box.maxZ - state.z;
    const smallest = Math.min(left, right, near, far);
    if (smallest === left) state.x = box.minX;
    else if (smallest === right) state.x = box.maxX;
    else if (smallest === near) state.z = box.minZ;
    else state.z = box.maxZ;
  }
  return state;
}

export function applyLook(state, movementX, movementY) {
  state.yaw -= movementX * LOOK_SENS;
  state.pitch -= movementY * LOOK_SENS;
  state.pitch = Math.min(PITCH_LIMIT, Math.max(-PITCH_LIMIT, state.pitch));
  return state;
}

const STICK_DEADZONE = 0.18;
const TURN_SPEED = 1.55;

function applyPlanarMove(state, forward, strafe, dt) {
  if (!forward && !strafe) return state;
  const sin = Math.sin(state.yaw);
  const cos = Math.cos(state.yaw);
  state.x += (strafe * cos - forward * sin) * WALK_SPEED * dt;
  state.z += (-strafe * sin - forward * cos) * WALK_SPEED * dt;
  return clampToHangar(state);
}

export function applyMove(state, keys, dt) {
  const forward = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const strafe = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  return applyPlanarMove(state, forward, strafe, dt);
}

export function applyStickMove(state, axisX, axisY, dt) {
  const mag = Math.hypot(axisX, axisY);
  if (mag < STICK_DEADZONE) return state;
  const scale = (mag - STICK_DEADZONE) / (1 - STICK_DEADZONE);
  const strafe = (axisX / mag) * scale;
  const forward = (-axisY / mag) * scale;
  return applyPlanarMove(state, forward, strafe, dt);
}

export function applyStickTurn(state, axisX, dt) {
  if (Math.abs(axisX) < STICK_DEADZONE) return state;
  state.yaw -= axisX * TURN_SPEED * dt;
  return state;
}

export function teleportToLook(state, pos, target) {
  state.x = pos.x;
  state.y = Math.max(EYE_HEIGHT, pos.y);
  state.z = pos.z;
  const dx = target.x - pos.x;
  const dy = target.y - pos.y;
  const dz = target.z - pos.z;
  state.yaw = Math.atan2(-dx, -dz);
  state.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  return clampToHangar(state);
}

export function applyCamera(camera, state, rig = null) {
  if (rig) {
    rig.position.set(state.x, 0, state.z);
    rig.rotation.order = 'YXZ';
    rig.rotation.y = state.yaw;
    rig.rotation.x = 0;
    rig.rotation.z = 0;
    camera.position.set(0, state.y, 0);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = 0;
    camera.rotation.x = state.pitch;
    camera.rotation.z = 0;
    return;
  }
  camera.position.set(state.x, state.y, state.z);
  camera.rotation.order = 'YXZ';
  camera.rotation.y = state.yaw;
  camera.rotation.x = state.pitch;
  camera.rotation.z = 0;
}

export function applyXrRig(rig, camera, state) {
  rig.position.set(state.x, 0, state.z);
  rig.rotation.set(0, state.yaw, 0);
  camera.position.set(0, 0, 0);
  camera.rotation.set(0, 0, 0);
}

export { EYE_HEIGHT };
