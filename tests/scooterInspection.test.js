import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { splitScooterGeometry, createScooterParts } from '../src/scene/scooterParts.js';
import { createScooterInspection, TEARDOWN_STEPS } from '../src/scene/scooterInspection.js';

function loadGeometry() {
  const buf = fs.readFileSync(new URL('../public/models/ola-s1.glb', import.meta.url));
  const jsonLength = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLength).toString());
  const binStart = 20 + jsonLength + 8;
  const read = (i) => {
    const a = json.accessors[i];
    const v = json.bufferViews[a.bufferView];
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type];
    const Type = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[a.componentType];
    const out = new Type(a.count * size);
    const start = binStart + (v.byteOffset || 0) + (a.byteOffset || 0);
    const bytes = Buffer.from(buf.buffer, buf.byteOffset + start, out.byteLength);
    Buffer.from(out.buffer).set(bytes);
    return new THREE.BufferAttribute(out, size);
  };
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', read(0));
  g.setAttribute('normal', read(1));
  g.setAttribute('uv', read(2));
  g.setIndex(read(3));
  return g;
}

function triangles(geometry) {
  const out = [];
  const index = geometry.index;
  const count = index ? index.count : geometry.attributes.position.count;
  for (let i = 0; i < count; i += 3) {
    const corners = [];
    for (let k = 0; k < 3; k++) {
      const v = index ? index.getX(i + k) : i + k;
      for (const name of ['position', 'normal', 'uv']) {
        const a = geometry.attributes[name];
        if (a) for (let c = 0; c < a.itemSize; c++) corners.push(a.getComponent(v, c).toFixed(4));
      }
    }
    out.push(corners.join(','));
  }
  return out;
}

describe('scooter mesh sections', () => {
  it('preserves every triangle and attribute and welds UV seams', () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([
      0, 0, 0, 1, 0, 0, 0, 1, 0,
      1, 0, 0, 1, 1, 0, 0, 1, 0,
      3, 0, 0, 4, 0, 0, 3, 1, 0,
    ], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 9 }, () => [0, 0, 1]).flat(), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: 18 }, (_, i) => i / 18), 2));
    g.setIndex([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    const seenComponents = new Set();
    const result = splitScooterGeometry(g, new THREE.Matrix4(), (component) => {
      seenComponents.add(component);
      return component.center.x < 2 ? 'seat' : 'front';
    });
    expect([...seenComponents].map((c) => c.triangles).sort()).toEqual([1, 2]);
    const all = [...result.values()].flatMap((part) => {
      const restored = part.geometry.clone();
      restored.translate(part.center.x, part.center.y, part.center.z);
      return triangles(restored);
    });
    expect(all.sort()).toEqual(triangles(g).sort());
  });

  it('separates the downloaded scooter and recreates its assembled bounds', () => {
    const scooter = new THREE.Group();
    const model = new THREE.Group();
    model.rotation.y = -Math.PI / 2;
    model.position.set(-0.12, 0.52, -0.22);
    const mesh = new THREE.Mesh(loadGeometry(), new THREE.MeshStandardMaterial());
    model.add(mesh);
    scooter.add(model);
    scooter.updateMatrixWorld(true);
    const original = new THREE.Box3().setFromObject(scooter);
    const parts = createScooterParts(scooter);
    expect(parts).not.toBeNull();
    for (const key of ['seat', 'floorboard', 'front', 'rearLeft', 'rearRight', 'frontWheel', 'rearWheel', 'handlebars']) {
      expect(parts.sections[key], key).toBeTruthy();
    }
    scooter.updateMatrixWorld(true);
    const combined = new THREE.Box3().setFromObject(parts.group);
    expect(combined.min.distanceTo(original.min)).toBeLessThan(0.001);
    expect(combined.max.distanceTo(original.max)).toBeLessThan(0.001);
    expect(parts.sections.seat.children[0].material).toBe(mesh.material);
  });

  it('leaves unsupported geometry unchanged', () => {
    const scooter = new THREE.Group();
    const g = new THREE.BoxGeometry().toNonIndexed();
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial());
    scooter.add(mesh);
    expect(createScooterParts(scooter)).toBeNull();
    expect(mesh.visible).toBe(true);
    expect(mesh.geometry).toBe(g);
  });
});
describe('scooter inspection controller', () => {
  const practice = { mode: 'practice', done: false };

  function setup() {
    const scooter = new THREE.Group();
    const model = new THREE.Group();
    model.rotation.y = -Math.PI / 2;
    model.position.set(-0.12, 0.52, -0.22);
    const mesh = new THREE.Mesh(loadGeometry(), new THREE.MeshStandardMaterial());
    const hidden = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), new THREE.MeshStandardMaterial());
    hidden.visible = false;
    model.add(mesh, hidden);
    scooter.add(model);
    scooter.updateMatrixWorld(true);
    const controller = createScooterInspection({ scooter });
    return { scooter, mesh, hidden, controller };
  }

  function section(controller, key) {
    return controller.getRoot().getObjectByName(`inspection_${key}`);
  }

  it('rejects Test mode and completed rounds without changing the scooter', () => {
    const { mesh, controller } = setup();
    expect(controller.open('teardown', { mode: 'test', done: false })).toBe(false);
    expect(controller.open('gen3', { mode: 'practice', done: true })).toBe(false);
    expect(controller.open('unknown', practice)).toBe(false);
    expect(controller.isActive()).toBe(false);
    expect(mesh.visible).toBe(true);
    expect(controller.getRoot()).toBeNull();
  });

  it('steps through teardown in both directions and reassembles', () => {
    const { controller } = setup();
    const view = Object.freeze({ ...practice });
    expect(controller.open('teardown', view)).toBe(true);
    controller.previous();
    expect(controller.getState().step).toBe(0);
    const seat = section(controller, 'seat');
    const base = seat.position.clone();

    controller.next();
    controller.update(0, true);
    expect(seat.position.y).toBeGreaterThan(base.y);
    controller.select('storage');
    expect(controller.getState().selected?.name).toBe('Under-seat storage');
    controller.previous();
    controller.update(0, true);
    expect(seat.position.distanceTo(base)).toBeLessThan(1e-8);

    for (let i = 1; i < TEARDOWN_STEPS.length; i++) {
      controller.next();
      controller.update(0, true);
      expect(controller.getState().step).toBe(i);
      expect(controller.getState().description.length).toBeGreaterThan(0);
    }
    controller.next();
    expect(controller.getState().step).toBe(TEARDOWN_STEPS.length - 1);
    expect(controller.getState().canNext).toBe(false);

    controller.reassemble();
    controller.update(0, true);
    expect(controller.getState().step).toBe(0);
    for (const key of ['seat', 'floorboard', 'front', 'rearLeft', 'rearRight']) {
      const object = section(controller, key);
      expect(object.visible).toBe(true);
      expect(object.position.distanceTo(object.userData.basePosition)).toBeLessThan(1e-8);
    }
  });

  it('controls explosion, switches views, and excludes hidden parts from picking', () => {
    const { controller } = setup();
    controller.open('teardown', practice);
    controller.setStep(3);
    controller.open('gen3', practice);
    const root = controller.getRoot();
    const seat = section(controller, 'seat');
    const base = seat.userData.basePosition;

    controller.setExplosion(1);
    controller.update(0, true);
    const full = seat.position.clone().sub(base);
    expect(full.length()).toBeGreaterThan(0);

    controller.setExplosion(0.5);
    controller.update(0, true);
    expect(seat.position.clone().sub(base).distanceTo(full.clone().multiplyScalar(0.5))).toBeLessThan(1e-8);

    controller.select('cells');
    expect(controller.getState().selected?.name).toBe('4680 battery cells');

    controller.setExplosion(-2);
    controller.update(0, true);
    expect(controller.getState().explosion).toBe(0);
    expect(seat.position.distanceTo(base)).toBeLessThan(1e-8);
    expect(controller.getState().selected).toBeNull();

    controller.select('cells');
    expect(controller.getState().selected).toBeNull();
    controller.select('seat');
    expect(controller.getState().selected?.key).toBe('seat');

    controller.setExplosion(4);
    expect(controller.getState().explosion).toBe(1);

    const layouts = root.children.filter((child) => child.getObjectByName('battery'));
    expect(layouts).toHaveLength(2);
    expect(layouts.filter((layout) => layout.visible)).toHaveLength(1);
    expect(layouts.find((layout) => layout.visible).getObjectByName('cells')).toBeTruthy();

    controller.setExplosion(0);
    controller.update(0, true);
    root.updateMatrixWorld(true);
    const battery = layouts.find((layout) => layout.visible).getObjectByName('battery');
    const center = battery.getWorldPosition(new THREE.Vector3());
    const raycaster = new THREE.Raycaster(center.clone().add(new THREE.Vector3(0, 3, 0)), new THREE.Vector3(0, -1, 0));
    expect(controller.pick(raycaster)).not.toBe('battery');
    expect(controller.pick(raycaster)).not.toBe('cells');

    controller.open('teardown', practice);
    expect(layouts.filter((layout) => layout.visible)).toHaveLength(1);
    expect(layouts.find((layout) => layout.visible).getObjectByName('controller')).toBeTruthy();
  });

  it('restores original visibility and reuses geometry across repeated sessions', () => {
    const { scooter, mesh, hidden, controller } = setup();
    controller.open('teardown', practice);
    controller.next();
    controller.update(0.1);
    const root = controller.getRoot();
    const count = controller.getPickables().length;
    expect(mesh.visible).toBe(false);
    controller.close();
    expect(mesh.visible).toBe(true);
    expect(hidden.visible).toBe(false);
    expect(root.visible).toBe(false);
    expect(section(controller, 'seat').position.distanceTo(section(controller, 'seat').userData.basePosition)).toBe(0);

    controller.open('gen3', practice);
    controller.close();
    expect(controller.getRoot()).toBe(root);
    expect(controller.getPickables()).toHaveLength(count);
    expect(scooter.children.filter((child) => child.name === 'scooter_inspection')).toHaveLength(1);
    expect(controller.pick(new THREE.Raycaster())).toBeNull();
  });
});
