import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

/**
 * Initializes a Rapier3D physics world (-9.81 m/s^2 gravity) over the hangar floor,
 * hydraulic lift deck, and ESD diagnostic cart. Non-blocking async init.
 */
export function createPhysicsWorld({
  worldGroup,
  lockClamp,
  meterStand,
  redProbe,
  blackProbe,
  wrenchMesh,
  driverMesh,
  onConductiveDrop,
}) {
  let world = null;
  let ready = false;
  let disposed = false;
  let lockFitted = false;
  let probeActive = false;
  let shortCooldown = 0;

  const bodies = {};
  const dynamicList = [];

  function addDynamicBox(key, mesh, halfExtents, pos, { restitution = 0.32, friction = 0.68, rot = null } = {}) {
    const rbDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(pos.x, pos.y, pos.z)
      .setLinearDamping(0.35)
      .setAngularDamping(0.55);
    if (rot) {
      const q = new THREE.Quaternion().setFromEuler(rot);
      rbDesc.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    }
    const body = world.createRigidBody(rbDesc);
    const colDesc = RAPIER.ColliderDesc.cuboid(halfExtents[0], halfExtents[1], halfExtents[2])
      .setRestitution(restitution)
      .setFriction(friction)
      .setDensity(1.5);
    world.createCollider(colDesc, body);
    const entry = { key, mesh, body, homePos: pos.clone(), homeRot: rot ? rot.clone() : new THREE.Euler() };
    bodies[key] = entry;
    dynamicList.push(entry);
    return entry;
  }

  RAPIER.init()
    .then(() => {
      if (disposed) return;
      world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });

      // Static colliders: Floor (y=0), Scissor Lift Deck (top y=0.52), ESD Cart Top (top y=0.774)
      const staticBoxes = [
        { pos: [0, -0.05, 0], half: [7, 0.05, 6] },
        { pos: [-0.12, 0.49, -0.22], half: [1.14, 0.03, 0.42] },
        { pos: [0.45, 0.74, 0.68], half: [0.59, 0.034, 0.26] },
        { pos: [0.45, 0.2, 0.68], half: [0.55, 0.015, 0.23] },
      ];
      for (const s of staticBoxes) {
        const rb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...s.pos));
        world.createCollider(RAPIER.ColliderDesc.cuboid(...s.half).setFriction(0.75).setRestitution(0.2), rb);
      }

      addDynamicBox('lock', lockClamp, [0.07, 0.055, 0.065], new THREE.Vector3(0.1, 0.96, 0.68), {
        restitution: 0.28,
      });
      addDynamicBox('meter', meterStand, [0.11, 0.042, 0.155], new THREE.Vector3(0.45, 0.92, 0.68), {
        restitution: 0.18,
      });
      addDynamicBox('redProbe', redProbe, [0.018, 0.018, 0.085], new THREE.Vector3(0.61, 0.9, 0.68), {
        restitution: 0.35,
      });
      addDynamicBox('blackProbe', blackProbe, [0.018, 0.018, 0.085], new THREE.Vector3(0.66, 0.9, 0.68), {
        restitution: 0.35,
      });
      addDynamicBox('wrench', wrenchMesh, [0.11, 0.012, 0.024], new THREE.Vector3(0.02, 0.92, 0.54), {
        restitution: 0.42,
        rot: new THREE.Euler(0, 0.3, 0.08),
      });
      addDynamicBox('driver', driverMesh, [0.12, 0.016, 0.018], new THREE.Vector3(0.28, 0.92, 0.84), {
        restitution: 0.38,
        rot: new THREE.Euler(0, -0.15, -0.05),
      });

      ready = true;
    })
    .catch((err) => {
      console.warn('Rapier physics disabled:', err);
    });

  function setKinematicPose(entry, pos, euler = null) {
    if (!entry) return;
    if (entry.body.bodyType() !== RAPIER.RigidBodyType.KinematicPositionBased) {
      entry.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
    }
    entry.body.setNextKinematicTranslation({ x: pos.x, y: pos.y, z: pos.z });
    if (euler) {
      const q = new THREE.Quaternion().setFromEuler(euler);
      entry.body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    }
  }

  function ensureDynamic(entry) {
    if (!entry) return;
    if (entry.body.bodyType() !== RAPIER.RigidBodyType.Dynamic) {
      entry.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    }
  }

  function syncLockFitted(fitted, pos) {
    lockFitted = fitted;
    const entry = bodies.lock;
    if (!ready || !entry) return;
    if (fitted) {
      setKinematicPose(entry, pos, new THREE.Euler(0, 0, 0));
    } else if (entry.body.bodyType() !== RAPIER.RigidBodyType.Dynamic) {
      ensureDynamic(entry);
      entry.body.setTranslation({ x: entry.homePos.x, y: entry.homePos.y, z: entry.homePos.z }, true);
      entry.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      entry.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      entry.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
  }

  function syncProbes(isProbing, redPos, blackPos) {
    probeActive = isProbing;
    if (!ready) return;
    if (isProbing) {
      setKinematicPose(bodies.redProbe, redPos);
      setKinematicPose(bodies.blackProbe, blackPos);
    } else {
      ensureDynamic(bodies.redProbe);
      ensureDynamic(bodies.blackProbe);
    }
  }

  let heldKey = null;

  function setHeldPose(key, worldPos, worldQuat = null) {
    heldKey = key;
    if (!ready) return;
    const keys = key === 'meter' ? ['redProbe', 'blackProbe'] : [key];
    for (let i = 0; i < keys.length; i++) {
      const entry = bodies[keys[i]];
      if (!entry) continue;
      const offsetPos = key === 'meter' ? new THREE.Vector3(worldPos.x + (i === 0 ? -0.02 : 0.02), worldPos.y, worldPos.z) : worldPos;
      if (entry.body.bodyType() !== RAPIER.RigidBodyType.KinematicPositionBased) {
        entry.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
      }
      entry.body.setNextKinematicTranslation({ x: offsetPos.x, y: offsetPos.y, z: offsetPos.z });
      if (worldQuat) {
        entry.body.setNextKinematicRotation({ x: worldQuat.x, y: worldQuat.y, z: worldQuat.z, w: worldQuat.w });
      }
    }
  }

  function releaseHeldBody(key, dropPos = null) {
    if (heldKey === key) heldKey = null;
    if (!ready) return;
    const keys = key === 'meter' ? ['redProbe', 'blackProbe'] : [key];
    for (let i = 0; i < keys.length; i++) {
      const entry = bodies[keys[i]];
      if (!entry) continue;
      ensureDynamic(entry);
      if (dropPos && key !== 'meter' && key !== 'lock') {
        entry.body.setTranslation({ x: dropPos.x, y: dropPos.y, z: dropPos.z }, true);
        entry.body.setLinvel({ x: 0, y: -0.25, z: 0 }, true);
      } else {
        entry.body.setTranslation({ x: entry.homePos.x, y: entry.homePos.y + 0.12, z: entry.homePos.z }, true);
        entry.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      }
      entry.body.wakeUp();
    }
  }

  function triggerGravityDrop({ dropWrenchNearWorkPoint = false } = {}) {
    if (!ready) return;
    for (const entry of dynamicList) {
      if (entry.key === 'lock' && lockFitted) continue;
      if (heldKey && (entry.key === heldKey || (heldKey === 'meter' && (entry.key === 'redProbe' || entry.key === 'blackProbe')))) continue;
      if ((entry.key === 'redProbe' || entry.key === 'blackProbe') && probeActive) continue;
      ensureDynamic(entry);
      if (entry.key === 'wrench' && dropWrenchNearWorkPoint) {
        entry.body.setTranslation({ x: 0.36, y: 1.48, z: -0.22 }, true);
        entry.body.setLinvel({ x: (Math.random() - 0.5) * 0.2, y: -0.4, z: (Math.random() - 0.5) * 0.2 }, true);
        entry.body.setAngvel({ x: 2.5, y: 1.4, z: -3.2 }, true);
      } else {
        const dropPos = entry.homePos;
        entry.body.setTranslation({ x: dropPos.x, y: dropPos.y + 0.26, z: dropPos.z }, true);
        const q = new THREE.Quaternion().setFromEuler(entry.homeRot);
        entry.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
        entry.body.setLinvel({ x: (Math.random() - 0.5) * 0.12, y: 0, z: (Math.random() - 0.5) * 0.12 }, true);
        entry.body.setAngvel({ x: (Math.random() - 0.5) * 1.2, y: (Math.random() - 0.5) * 1.2, z: (Math.random() - 0.5) * 1.2 }, true);
      }
      entry.body.wakeUp();
    }
  }

  function step(dt, currentView) {
    if (!ready || !world) return;
    world.timestep = Math.min(dt, 1 / 30);
    world.step();

    if (shortCooldown > 0) shortCooldown = Math.max(0, shortCooldown - dt);

    for (const entry of dynamicList) {
      const t = entry.body.translation();
      const r = entry.body.rotation();
      entry.mesh.position.set(t.x, t.y, t.z);
      entry.mesh.quaternion.set(r.x, r.y, r.z, r.w);

      if (t.y < -0.5) {
        entry.body.setTranslation({ x: entry.homePos.x, y: entry.homePos.y + 0.2, z: entry.homePos.z }, true);
        entry.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      }
    }

    // Conductive wrench near live Work Point triggers arc-flash safety feedback
    const wrench = bodies.wrench;
    if (wrench && currentView && shortCooldown <= 0 && (!currentView.batteryUnplugged || (currentView.voltage && currentView.voltage > 0))) {
      const wp = wrench.body.translation();
      const distSq = (wp.x - 0.36) ** 2 + (wp.z + 0.22) ** 2;
      if (distSq < 0.08 && wp.y > 0.96 && wp.y < 1.25) {
        shortCooldown = 1.6;
        onConductiveDrop?.();
      }
    }
  }

  return {
    isReady: () => ready,
    step,
    syncLockFitted,
    syncProbes,
    setHeldPose,
    releaseHeldBody,
    triggerGravityDrop,
    dispose() {
      disposed = true;
      if (world) {
        world.free();
        world = null;
      }
    },
  };
}
