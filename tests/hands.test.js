import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createMechanicHands, stepSpring } from '../src/scene/hands.js';

describe('Mechanic hand responsiveness', () => {
  it('settles a critically damped spring without a frame-rate snap', () => {
    let pos = 0;
    let vel = 0;
    for (let i = 0; i < 30; i++) {
      ({ pos, vel } = stepSpring(pos, vel, 1, 0.07, 1 / 60));
    }
    expect(pos).toBeGreaterThan(0.95);
    expect(Math.abs(vel)).toBeLessThan(0.2);
  });

  it('starts a reach on the click frame and returns without blocking', () => {
    const camera = new THREE.PerspectiveCamera();
    const hands = createMechanicHands(camera);
    const restZ = hands.rightHand.position.z;
    hands.triggerReach();
    hands.update(1 / 60, 0, { moving: false });
    expect(hands.rightHand.position.z).toBeLessThan(restZ - 0.012);

    for (let i = 0; i < 45; i++) hands.update(1 / 60, i / 60, { moving: false });
    expect(hands.rightHand.position.z).toBeGreaterThan(restZ - 0.02);
  });

  it('lags the gloves opposite a look turn, then settles', () => {
    const camera = new THREE.PerspectiveCamera();
    const hands = createMechanicHands(camera);
    hands.update(1 / 60, 0, { lookYaw: 0.08 });
    const swayedX = hands.rightHand.position.x;
    expect(swayedX).toBeLessThan(0.21);

    for (let i = 0; i < 40; i++) hands.update(1 / 60, i / 60, { lookYaw: 0 });
    expect(hands.rightHand.position.x).toBeGreaterThan(swayedX);
  });

  it('hides camera-locked gloves while XR is presenting', () => {
    const camera = new THREE.PerspectiveCamera();
    const hands = createMechanicHands(camera);
    hands.update(1 / 60, 0, { presenting: true });
    expect(hands.root.visible).toBe(false);
    hands.update(1 / 60, 0, { presenting: false });
    expect(hands.root.visible).toBe(true);
  });
});
