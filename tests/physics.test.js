import { describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';

describe('Rapier3D gravity simulation', () => {
  it('accelerates a dynamic rigid body downward under -9.81 m/s^2 onto a static deck', async () => {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const floor = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.05, 0));
    world.createCollider(RAPIER.ColliderDesc.cuboid(2, 0.05, 2), floor);

    const tool = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 1.0, 0));
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.1, 0.05, 0.05), tool);

    for (let i = 0; i < 60; i++) world.step();
    const endY = tool.translation().y;
    world.free();

    expect(endY).toBeLessThan(0.25);
    expect(endY).toBeGreaterThanOrEqual(0.0);
  });
});
