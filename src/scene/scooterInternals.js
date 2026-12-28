import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export function buildScooterInternals() {
  const mat = (color, metalness = 0.2, roughness = 0.5) =>
    new THREE.MeshStandardMaterial({ color, metalness, roughness });
  const m = {
    aluminum: mat('#b8c1cc', 0.75, 0.32),
    silver: mat('#dce2e8', 0.85, 0.25),
    dark: mat('#202630', 0.35, 0.48),
    black: mat('#11151b', 0.15, 0.65),
    frame: mat('#3b4654', 0.65, 0.4),
    orange: mat('#f97316', 0.05, 0.42),
    copper: mat('#d69a78', 0.8, 0.3),
    pcb: mat('#18794e', 0.15, 0.45),
    blue: mat('#2563a6', 0.3, 0.4),
    yellow: mat('#eab308', 0.05, 0.45),
    green: mat('#16a34a', 0.05, 0.45),
    red: mat('#dc2626', 0.05, 0.45),
  };

  function layout() {
    const group = new THREE.Group();
    const parts = {};
    function part(key, name, description, position, explode, teardown = [0, 0, 0], reveal = 3) {
      const g = new THREE.Group();
      g.name = key;
      g.position.set(...position);
      g.userData = {
        basePosition: new THREE.Vector3(...position),
        explode: new THREE.Vector3(...explode),
        teardown: new THREE.Vector3(...teardown),
        reveal,
        name,
        description,
      };
      group.add(g);
      parts[key] = g;
      return g;
    }
    function add(g, geometry, material, x = 0, y = 0, z = 0) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.inspectionKey = g.name;
      g.add(mesh);
      return mesh;
    }
    function box(g, w, h, d, material, x = 0, y = 0, z = 0, rounded = false) {
      const geometry = rounded
        ? new RoundedBoxGeometry(w, h, d, 2, Math.min(0.012, w / 4, h / 4, d / 4))
        : new THREE.BoxGeometry(w, h, d);
      return add(g, geometry, material, x, y, z);
    }
    function cylinder(g, r, h, material, x = 0, y = 0, z = 0, axis = 'y', segments = 32) {
      const mesh = add(g, new THREE.CylinderGeometry(r, r, h, segments), material, x, y, z);
      if (axis === 'z') mesh.rotation.x = Math.PI / 2;
      if (axis === 'x') mesh.rotation.z = Math.PI / 2;
      return mesh;
    }
    function beam(g, a, b, r, material, flat = false) {
      const start = new THREE.Vector3(...a);
      const end = new THREE.Vector3(...b);
      const dir = end.clone().sub(start);
      const length = dir.length();
      const geometry = flat
        ? new THREE.BoxGeometry(r * 1.5, length, r * 2)
        : new THREE.CylinderGeometry(r, r, length, 16);
      const mesh = add(g, geometry, material);
      mesh.position.copy(start).add(end).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      return mesh;
    }
    function cable(g, points, r, material) {
      const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
      return add(g, new THREE.TubeGeometry(curve, 40, r, 10, false), material);
    }
    function tray(g, w, h, d, material) {
      const t = 0.014;
      box(g, w, t, d, material, 0, -h / 2 + t / 2, 0);
      box(g, w, h, t, material, 0, 0, d / 2 - t / 2);
      box(g, w, h, t, material, 0, 0, -d / 2 + t / 2);
      box(g, t, h, d, material, w / 2 - t / 2, 0, 0);
      box(g, t, h, d, material, -w / 2 + t / 2, 0, 0);
      for (const side of [-1, 1]) {
        for (let i = 0; i < 12; i++) {
          const x = -w / 2 + 0.035 + (i * (w - 0.07)) / 11;
          box(g, 0.012, h * 0.88, 0.012, material, x, 0, side * (d / 2 + 0.004));
        }
      }
    }
    function board(g, w, d) {
      box(g, w, 0.012, d, m.pcb, 0, 0, 0);
      box(g, w * 0.28, 0.018, d * 0.34, m.black, -w * 0.08, 0.014, 0);
      box(g, w * 0.16, 0.014, d * 0.22, m.black, w * 0.25, 0.012, -d * 0.18);
      for (let i = 0; i < 6; i++) {
        box(g, 0.018, 0.01, 0.012, m.dark, -w * 0.36 + i * w * 0.14, 0.01, d * 0.32);
        cylinder(g, 0.009, 0.025, m.aluminum, -w * 0.34 + i * 0.026, 0.018, -d * 0.32, 'y', 12);
      }
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          cylinder(g, 0.009, 0.016, m.silver, sx * (w / 2 - 0.014), 0.003, sz * (d / 2 - 0.014), 'y', 12);
        }
      }
      box(g, 0.035, 0.03, 0.055, m.silver, w / 2 - 0.025, 0.02, d * 0.08);
      box(g, 0.035, 0.03, 0.055, m.black, -w / 2 + 0.025, 0.02, 0);
    }
    function motor(g, radius, width) {
      cylinder(g, radius, width, m.aluminum, 0, 0, 0, 'z', 48);
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const fin = box(g, 0.012, 0.022, width * 0.82, m.aluminum,
          Math.cos(a) * (radius + 0.006), Math.sin(a) * (radius + 0.006), 0);
        fin.rotation.z = a + Math.PI / 2;
      }
      for (const side of [-1, 1]) {
        cylinder(g, radius * 0.78, 0.018, m.frame, 0, 0, side * (width / 2 + 0.008), 'z', 40);
        cylinder(g, radius * 0.25, 0.07, m.silver, 0, 0, side * (width / 2 + 0.025), 'z', 24);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          cylinder(g, 0.008, 0.012, m.silver,
            Math.cos(a) * radius * 0.58, Math.sin(a) * radius * 0.58,
            side * (width / 2 + 0.021), 'z', 6);
        }
      }
    }
    group.visible = false;
    return { group, parts, part, add, box, cylinder, beam, cable, tray, board, motor };
  }

  // Earlier Ola: separate battery, controller, motor, and tubular frame.
  const e = layout();
  const frame = e.part('frame', 'Frame', 'The tubular frame connects the steering head, floor, seat support, and rear suspension.', [0, 0, 0], [0, 0, 0], [0, 0, 0], 3);
  for (const z of [-0.145, 0.145]) {
    e.cable(frame, [[-0.43, 0.96, z * 0.3], [-0.43, 0.55, z * 0.6], [-0.48, 0.18, z], [0.08, 0.17, z], [0.25, 0.34, z], [0.65, 0.53, z]], 0.016, m.frame);
    e.beam(frame, [0.08, 0.17, z], [0.64, 0.21, z], 0.018, m.frame);
    e.beam(frame, [0.12, 0.55, z], [0.66, 0.53, z], 0.013, m.frame);
    e.beam(frame, [0.08, 0.17, z], [0.12, 0.55, z], 0.014, m.frame);
    e.beam(frame, [0.48, 0.19, z], [0.50, 0.53, z], 0.013, m.frame);
    const shock = e.beam(frame, [0.57, 0.23, z * 1.15], [0.46, 0.49, z * 1.15], 0.012, m.silver);
    shock.name = 'rear_shock';
    for (let i = 0; i < 8; i++) {
      const u = 0.15 + i * 0.09;
      const coil = e.add(frame, new THREE.TorusGeometry(0.025, 0.005, 8, 20), m.dark,
        0.57 - 0.11 * u, 0.23 + 0.26 * u, z * 1.15);
      coil.rotation.x = Math.PI / 2;
    }
  }
  e.beam(frame, [-0.46, 0.70, 0], [-0.39, 1.00, 0], 0.032, m.frame);
  for (const [x, y] of [[-0.47, 0.18], [-0.15, 0.17], [0.1, 0.17], [0.15, 0.55], [0.64, 0.53]]) {
    e.beam(frame, [x, y, -0.145], [x, y, 0.145], 0.014, m.frame);
  }

  const battery = e.part('battery', '54V battery pack', 'A separate battery pack sits beneath the floorboard and supplies power through orange high-voltage cables.', [-0.20, 0.235, 0], [0, 0, 0], [-0.08, 0.30, 0.30], 3);
  e.tray(battery, 0.52, 0.105, 0.29, m.dark);
  e.box(battery, 0.52, 0.018, 0.29, m.blue, 0, 0.06, 0, true);
  for (const x of [-0.17, 0, 0.17]) {
    e.box(battery, 0.025, 0.025, 0.30, m.aluminum, x, 0.065, 0);
  }
  e.box(battery, 0.16, 0.008, 0.10, m.yellow, 0.085, 0.073, 0);
  e.box(battery, 0.035, 0.045, 0.10, m.orange, 0.275, 0.015, 0.04, true);

  const controller = e.part('controller', 'Motor controller', 'The separate motor controller regulates power from the battery to the drive motor.', [0.20, 0.43, 0.035], [0, 0, 0], [0.02, 0.16, -0.12], 4);
  e.box(controller, 0.22, 0.12, 0.18, m.aluminum, 0, 0, 0, true);
  for (let i = 0; i < 9; i++) {
    e.box(controller, 0.008, 0.025, 0.17, m.silver, -0.09 + i * 0.0225, 0.07, 0);
  }
  e.box(controller, 0.025, 0.045, 0.07, m.orange, -0.12, 0, 0.035, true);
  e.box(controller, 0.025, 0.045, 0.06, m.black, -0.12, 0, -0.045, true);

  const motor = e.part('motor', 'Drive motor', 'The mid-mounted motor transfers power to the rear wheel through the drive assembly.', [0.32, 0.25, 0], [0, 0, 0], [0.18, 0.08, 0.38], 4);
  e.motor(motor, 0.095, 0.17);

  const wiring = e.part('wiring', 'High-voltage cables and harness', 'Orange cables carry battery power. The darker harness connects the controller, motor, and handlebar electronics.', [0, 0, 0], [0, 0, 0], [0, 0.04, -0.30], 3);
  e.cable(wiring, [[0.13, 0.26, 0.06], [0.17, 0.29, 0.12], [0.08, 0.36, 0.13], [0.075, 0.43, 0.07]], 0.011, m.orange);
  e.cable(wiring, [[0.13, 0.24, 0.02], [0.20, 0.32, 0.02], [0.10, 0.40, 0.00], [0.075, 0.42, 0.045]], 0.009, m.orange);
  [m.blue, m.yellow, m.green].forEach((material, i) => {
    const z = -0.035 + i * 0.025;
    e.cable(wiring, [[0.31, 0.43, z], [0.39, 0.40, z], [0.43, 0.31, z], [0.36, 0.27, z + 0.06]], 0.006, material);
  });
  e.cable(wiring, [[-0.39, 1.00, 0.035], [-0.40, 0.72, 0.06], [-0.46, 0.34, 0.12], [-0.40, 0.18, 0.17], [0.05, 0.19, 0.17], [0.10, 0.36, 0.10], [0.075, 0.43, -0.01]], 0.008, m.black);
  e.cable(wiring, [[0.30, 0.45, -0.05], [0.43, 0.50, -0.08], [0.65, 0.48, -0.06], [0.80, 0.43, 0]], 0.007, m.black);

  const connector = e.part('connector', 'Battery connector', 'The orange connector joins the battery to the high-voltage harness. It is separated before the battery and motor are removed.', [0.095, 0.25, 0.04], [0, 0, 0], [-0.02, 0.16, 0.40], 3);
  e.box(connector, 0.045, 0.05, 0.075, m.orange, 0, 0, 0, true);
  e.box(connector, 0.012, 0.035, 0.055, m.black, -0.026, 0, 0);

  // Gen 3: structural battery joined to cast aluminum front and rear frames.
  const g = layout();
  const pack = g.part('battery', 'Structural battery pack', 'The battery enclosure forms the central structure of the Gen 3 platform and joins the front and rear frames.', [-0.17, 0.235, 0], [0, 0, 0.12]);
  g.tray(pack, 0.64, 0.13, 0.32, m.dark);

  const cells = g.part('cells', '4680 battery cells', 'Cylindrical 4680 cells are arranged in rows inside the structural battery pack.', [-0.17, 0.235, 0], [0, 0.27, 0.12]);
  const cols = 12;
  const rows = 6;
  const cellMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0225, 0.0225, 0.08, 20), m.silver, cols * rows);
  const capMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.009, 0.009, 0.004, 12), m.dark, cols * rows);
  const dummy = new THREE.Object3D();
  let ci = 0;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      dummy.position.set((c - (cols - 1) / 2) * 0.049, 0, (r - (rows - 1) / 2) * 0.048);
      dummy.updateMatrix();
      cellMesh.setMatrixAt(ci, dummy.matrix);
      dummy.position.y = 0.041;
      dummy.updateMatrix();
      capMesh.setMatrixAt(ci, dummy.matrix);
      ci++;
    }
  }
  for (const mesh of [cellMesh, capMesh]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.inspectionKey = 'cells';
    mesh.computeBoundingSphere();
    mesh.computeBoundingBox();
    cells.add(mesh);
  }

  const busbars = g.part('busbars', 'Battery busbars', 'Metal busbars connect the battery cells and distribute current through the pack.', [-0.17, 0.282, 0], [0, 0.43, 0.12]);
  for (let c = 0; c < cols / 2; c++) {
    for (let r = 0; r < rows; r++) {
      const x = (c * 2 - (cols - 1) / 2 + 0.5) * 0.049;
      const z = (r - (rows - 1) / 2) * 0.048;
      g.box(busbars, 0.072, 0.005, 0.022, m.copper, x, 0, z, true);
    }
  }

  const lid = g.part('batteryLid', 'Battery pack cover', 'The upper cover seals the structural battery enclosure.', [-0.17, 0.31, 0], [0, 0.59, -0.10]);
  g.box(lid, 0.65, 0.018, 0.33, m.aluminum, 0, 0, 0, true);
  for (let i = 0; i < 5; i++) {
    g.box(lid, 0.57, 0.012, 0.012, m.silver, 0, 0.014, -0.12 + i * 0.06);
  }

  const frontFrame = g.part('frontFrame', 'Front aluminum frame', 'The cast-aluminum front frame bolts to the battery pack and supports the steering head.', [-0.49, 0.23, 0], [-0.30, 0.05, 0]);
  for (const z of [-0.12, 0.12]) {
    g.beam(frontFrame, [0, -0.04, z], [-0.01, 0.12, z], 0.035, m.aluminum, true);
    g.beam(frontFrame, [-0.01, 0.12, z], [0.07, 0.67, z * 0.35], 0.032, m.aluminum, true);
    g.beam(frontFrame, [0.02, -0.03, z], [0.10, 0.40, z * 0.6], 0.018, m.aluminum, true);
    g.cylinder(frontFrame, 0.045, 0.025, m.silver, 0, 0, z, 'z');
  }
  g.beam(frontFrame, [0.035, 0.52, 0], [0.11, 0.78, 0], 0.045, m.aluminum);
  g.box(frontFrame, 0.05, 0.15, 0.32, m.aluminum, 0, 0, 0, true);

  const rearFrame = g.part('rearFrame', 'Rear aluminum frame', 'The rear aluminum frame attaches to the battery and supports the drive unit, seat, and rear suspension.', [0.16, 0.23, 0], [0.28, 0.04, -0.12]);
  for (const z of [-0.14, 0.14]) {
    g.beam(rearFrame, [0, 0, z], [0.43, 0.29, z], 0.038, m.aluminum, true);
    g.beam(rearFrame, [0, -0.04, z], [0.48, -0.02, z], 0.03, m.aluminum, true);
    g.beam(rearFrame, [0.43, 0.29, z], [0.48, -0.02, z], 0.028, m.aluminum, true);
    g.beam(rearFrame, [0, 0.04, z], [0.10, 0.32, z], 0.028, m.aluminum, true);
    g.beam(rearFrame, [0.10, 0.32, z], [0.43, 0.29, z], 0.025, m.aluminum, true);
    g.cylinder(rearFrame, 0.05, 0.035, m.silver, 0.48, -0.02, z, 'z');
  }
  g.box(rearFrame, 0.05, 0.15, 0.32, m.aluminum, 0, 0, 0, true);
  g.beam(rearFrame, [0.40, 0.29, -0.14], [0.40, 0.29, 0.14], 0.025, m.aluminum);

  const integrated = g.part('motor', 'Integrated drive unit', 'The Gen 3 drive unit combines the motor, transmission, and motor electronics in one assembly.', [0.34, 0.25, 0], [0.25, 0.10, 0.43]);
  g.motor(integrated, 0.105, 0.16);
  g.box(integrated, 0.19, 0.075, 0.17, m.aluminum, -0.025, 0.12, 0, true);
  g.cylinder(integrated, 0.065, 0.05, m.silver, 0.10, -0.015, 0.07, 'z');
  for (let i = 0; i < 6; i++) {
    g.box(integrated, 0.009, 0.018, 0.15, m.silver, -0.10 + i * 0.03, 0.165, 0);
  }

  const compute = g.part('compute', 'Central compute board', 'The central electronics board manages vehicle functions and connects the display, sensors, and drive system.', [0.20, 0.43, 0], [0.02, 0.43, -0.30]);
  g.board(compute, 0.27, 0.19);

  const harness = g.part('wiring', 'Wiring harness', 'The wiring harness links the central electronics, handlebar controls, battery, and drive unit.', [0, 0, 0], [-0.12, 0.18, -0.48]);
  g.cable(harness, [[-0.38, 1.00, 0], [-0.40, 0.73, 0.08], [-0.47, 0.35, 0.15], [-0.35, 0.18, 0.18], [0.10, 0.20, 0.18], [0.20, 0.42, 0.10]], 0.009, m.black);
  g.cable(harness, [[0.15, 0.25, 0.08], [0.22, 0.30, 0.12], [0.32, 0.34, 0.08]], 0.011, m.orange);
  g.cable(harness, [[0.30, 0.43, -0.05], [0.45, 0.48, -0.08], [0.65, 0.46, -0.04]], 0.007, m.black);

  // The downloaded exterior has no under-seat tub, so represent it separately.
  for (const l of [e, g]) {
    const storage = l.part(
      'storage', 'Under-seat storage',
      'The storage compartment sits directly below the seat, above the rear frame.',
      [0.29, 0.65, 0],
      [0.48, 0.57, -0.20],
      [0.20, 0.48, -0.48],
      1
    );
    const w = 0.48, d = 0.25, h = 0.11;
    l.box(storage, w, 0.012, d, m.black, 0, -h / 2, 0, true);
    for (const side of [-1, 1]) {
      l.box(storage, w, h, 0.014, m.dark, 0, 0, side * d / 2, true);
      l.box(storage, 0.014, h, d, m.dark, side * w / 2, 0, 0, true);
    }
    for (const side of [-1, 1]) {
      l.box(storage, w + 0.025, 0.014, 0.025, m.frame, 0, h / 2, side * d / 2, true);
      l.box(storage, 0.025, 0.014, d + 0.025, m.frame, side * w / 2, h / 2, 0, true);
    }
  }

  return {
    teardown: { group: e.group, parts: e.parts },
    gen3: { group: g.group, parts: g.parts },
  };
}
