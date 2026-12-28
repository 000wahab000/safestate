import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildServicePanels } from '../src/scene/servicePanels.js';

describe('servicePanels bolt-removal mechanics', () => {
  it('keeps battery and MCU covers closed until both M6 screws are removed, then resets cleanly', () => {
    const worldGroup = new THREE.Group();
    const interactiveMeshes = [];
    const panels = buildServicePanels({
      worldGroup,
      interactiveMeshes,
      deckY: 0.52,
      baseZ: -0.22,
      alloyMat: new THREE.MeshStandardMaterial(),
      darkTrimMat: new THREE.MeshStandardMaterial(),
    });

    expect(panels.isOpen('battery')).toBe(false);
    expect(panels.remainingCount('battery')).toBe(2);

    const r1 = panels.unscrew('screw:bat_1');
    expect(r1.panelOpened).toBe(false);
    expect(r1.remaining).toBe(1);
    expect(panels.isOpen('battery')).toBe(false);

    const r2 = panels.unscrew('screw:bat_2');
    expect(r2.panelOpened).toBe(true);
    expect(r2.remaining).toBe(0);
    expect(panels.isOpen('battery')).toBe(true);

    const m1 = panels.unscrew('screw:mcu_1');
    const m2 = panels.unscrew('screw:mcu_2');
    expect(m1.panelOpened).toBe(false);
    expect(m2.panelOpened).toBe(true);
    expect(panels.isOpen('mcu')).toBe(true);

    panels.reset();
    expect(panels.isOpen('battery')).toBe(false);
    expect(panels.isOpen('mcu')).toBe(false);
    expect(panels.remainingCount('battery')).toBe(2);
    expect(panels.remainingCount('mcu')).toBe(2);
  });
});
