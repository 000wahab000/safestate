import { describe, expect, it } from 'vitest';
import {
  HANGAR_BOUNDS,
  applyMove,
  applyStickMove,
  applyStickTurn,
  clampToHangar,
  createLocomotionState,
  teleportToLook,
} from '../src/scene/locomotion.js';

describe('Hangar first-person locomotion', () => {
  it('walks forward on the floor plane without changing height', () => {
    const state = createLocomotionState({ yaw: 0, z: 2.95 });
    applyMove(state, { KeyW: true }, 0.5);
    expect(state.z).toBeLessThan(2.95);
    expect(state.y).toBeCloseTo(1.62, 5);
  });

  it('clamps the camera inside the hangar', () => {
    const state = createLocomotionState({ x: 40, z: -40 });
    clampToHangar(state);
    expect(state.x).toBe(HANGAR_BOUNDS.maxX);
    expect(state.z).toBe(HANGAR_BOUNDS.minZ);
  });

  it('teleports to a preset look without leaving the hangar', () => {
    const state = createLocomotionState();
    teleportToLook(state, { x: 0.64, y: 1.48, z: 1.72 }, { x: 0.54, y: 0.92, z: 0.34 });
    expect(state.x).toBeCloseTo(0.64, 5);
    expect(state.z).toBeGreaterThanOrEqual(HANGAR_BOUNDS.minZ);
    expect(state.z).toBeLessThanOrEqual(HANGAR_BOUNDS.maxZ);
  });

  it('walks forward on a Quest left-stick push without changing height', () => {
    const state = createLocomotionState({ yaw: 0, z: 2.95 });
    applyStickMove(state, 0, -1, 0.5);
    expect(state.z).toBeLessThan(2.95);
    expect(state.y).toBeCloseTo(1.62, 5);
  });

  it('turns yaw from the right stick', () => {
    const state = createLocomotionState({ yaw: 0 });
    applyStickTurn(state, 1, 0.4);
    expect(state.yaw).toBeLessThan(0);
  });
});
