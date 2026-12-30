import * as THREE from 'three';
import { createScooterParts, classifyScooterPart, SCOOTER_ORIGIN } from './scooterParts.js';
import { buildScooterInternals } from './scooterInternals.js';

export const TEARDOWN_STEPS = [
  { title: 'Assembled scooter', text: 'This demonstration shows a shortened teardown of an earlier Ola S1. Complete battery isolation before disassembling a real scooter.' },
  { title: 'Lift the seat', text: 'Lift the seat to expose the storage compartment underneath.' },
  { title: 'Remove under-seat storage', text: 'Remove the storage compartment to access the upper frame and wiring.' },
  { title: 'Remove the floorboard', text: 'Remove the floorboard to reveal the battery pack beneath the rider’s feet.' },
  { title: 'Remove front and rear panels', text: 'Move the front apron and both rear side panels away to expose the motor, controller, and wiring.' },
  { title: 'Disconnect the connectors', text: 'Separate the orange battery connector from the battery pack before removing the electrical components.' },
  { title: 'Separate battery and motor', text: 'Move the separate battery and drive motor away from the frame. Use Reassemble to put every section back.' },
];

const EXTERIOR = {
  seat: ['Seat', 'The seat covers the under-seat storage compartment and is the first section lifted during teardown.'],
  storage: ['Under-seat storage', 'The storage compartment sits directly below the seat, above the rear frame.'],
  floorboard: ['Floorboard', 'The floorboard is the rider’s foot platform and covers the battery area.'],
  front: ['Front apron', 'The front apron covers the steering column and the wiring that runs to the handlebars.'],
  rearLeft: ['Rear side panel', 'This side panel covers the rear frame and electrical components.'],
  rearRight: ['Opposite rear side panel', 'This side panel covers the opposite side of the rear frame.'],
  handlebars: ['Handlebars and display', 'The handlebar assembly carries the display, mirrors, and rider controls.'],
  frontWheel: ['Front wheel', 'The front wheel is supported by the front suspension.'],
  rearWheel: ['Rear wheel', 'The rear wheel receives power from the drive motor.'],
  body: ['Suspension and drive components', 'The remaining suspension and drive components support the wheels.'],
};

// Offsets in inspection coordinates: front -X, viewer side +Z.
const GEN3_OFFSETS = {
  seat: [0.30, 0.78, -0.05],
  storage: [0.48, 0.48, -0.20],
  floorboard: [-0.10, 0.62, 0.38],
  front: [-0.43, 0.20, 0.20],
  rearLeft: [0.12, 0.43, 0.62],
  rearRight: [0.32, 0.12, -0.62],
  handlebars: [-0.30, 0.38, 0],
  frontWheel: [-0.30, 0, 0],
  rearWheel: [0.35, 0, 0],
  body: [0, 0, 0],
};

const TEARDOWN_REMOVAL = {
  seat: 1,
  floorboard: 3,
  front: 4,
  rearLeft: 4,
  rearRight: 4,
};

function teardownOffset(key, step, out) {
  out.set(0, 0, 0);
  if (key === 'seat' && step >= 1) {
    if (step === 1) out.set(0.12, 0.36, 0);
    else out.set(0.62, 0.65, -0.28);
  } else if (key === 'storage' && step >= 2) {
    out.set(0.20, 0.48, -0.48);
  } else if (key === 'floorboard' && step >= 3) {
    out.set(-0.30, 0.48, 0.40);
  } else if (step >= 4) {
    if (key === 'front') out.set(-0.55, 0.12, 0.10);
    if (key === 'rearLeft') out.set(0.30, 0.78, 0.20);
    if (key === 'rearRight') out.set(0.40, 0.10, -0.58);
  }
  return out;
}

export function createFallbackInspectionParts(scooter) {
  const group = new THREE.Group();
  group.name = 'scooter_inspection_parts';
  group.position.copy(SCOOTER_ORIGIN);
  scooter.updateMatrixWorld(true);
  const sections = {};
  const originals = [...scooter.children];

  for (const child of originals) {
    if (!child.visible) continue;
    const box = new THREE.Box3().setFromObject(child);
    if (box.isEmpty()) continue;
    const local = box.clone().translate(SCOOTER_ORIGIN.clone().negate());
    const center = local.getCenter(new THREE.Vector3());
    const size = local.getSize(new THREE.Vector3());
    let key = classifyScooterPart({ box: local, center, size }, center);
    if (center.y > 0.76 && center.x > 0) key = 'seat';
    let pivot = sections[key];
    if (!pivot) {
      pivot = new THREE.Group();
      pivot.position.copy(center);
      pivot.userData.basePosition = center.clone();
      group.add(pivot);
      sections[key] = pivot;
    }
    const clone = child.clone(true);
    clone.position.sub(SCOOTER_ORIGIN).sub(pivot.position);
    clone.traverse((o) => {
      if (o.isMesh) o.userData.inspectionKey = key;
    });
    pivot.add(clone);
  }
  group.visible = false;
  scooter.add(group);
  return { group, sections, originals };
}

const inspectionArea = {
  width: 0, height: 0, left: 0, right: 0, top: 0, bottom: 0,
  columns: 4, labelHeight: 24, topRows: 1, bottomRows: 1, band: 30,
};

export function getInspectionArea() {
  const a = inspectionArea;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const panel = document.getElementById('inspection-panel');
  const ribbon = document.querySelector('.status-ribbon');
  a.width = w;
  a.height = h;
  a.left = 0;
  a.right = w;
  a.top = ribbon ? ribbon.getBoundingClientRect().bottom : 0;
  a.bottom = h;
  if (panel) {
    const rect = panel.getBoundingClientRect();
    if (w <= 700) a.bottom = rect.top;
    else a.right = rect.left;
  }
  a.right = Math.max(w * 0.45, a.right);
  a.bottom = Math.max(a.top + h * 0.35, a.bottom);
  a.columns = a.right < 480 ? 3 : a.right < 1000 ? 4 : 5;
  a.labelHeight = a.right < 480 ? 21 : 24;
  a.band = a.labelHeight + 8;
  return a;
}

function isVisible(object) {
  for (let o = object; o; o = o.parent) {
    if (!o.visible) return false;
  }
  return true;
}

function makeLabel(text) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const font = '600 48px system-ui, sans-serif';
  ctx.font = font;
  canvas.width = Math.min(1024, Math.ceil(ctx.measureText(text).width) + 48);
  const width = canvas.width;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
  ctx.beginPath();
  ctx.roundRect(2, 2, width - 4, 92, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.8)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, width / 2, 49, width - 32);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture, depthTest: false, depthWrite: false, transparent: true, sizeAttenuation: false,
  }));
  sprite.userData.aspect = width / 96;
  sprite.scale.set(0.056 * width / 96, 0.056, 1);
  sprite.renderOrder = 20;
  sprite.raycast = () => {};
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(6, 3));
  const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({
    color: 0xbae6fd, transparent: true, opacity: 0.8, depthTest: false, depthWrite: false,
  }));
  line.frustumCulled = false;
  line.renderOrder = 19;
  line.raycast = () => {};
  line.visible = false;
  sprite.userData.line = line;
  return sprite;
}

export function createScooterInspection({ scooter, createParts, onChange } = {}) {
  let parts = null;
  let internals = null;
  let root = null;
  let active = null;
  let step = 0;
  let explosion = 0;
  let selected = null;
  let savedVisibility = [];
  const labels = new Map();
  const pickables = [];
  const target = new THREE.Vector3();
  const targetQuaternion = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const anchor = new THREE.Vector3();

  const reducedMotion = () =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  function initialize() {
    if (root) return true;
    let built;
    try {
      built = createParts ? createParts() : createScooterParts(scooter);
    } catch (error) {
      console.warn('Scooter inspection could not split the model', error);
      return false;
    }
    if (!built) return false;
    parts = built;
    root = new THREE.Group();
    root.name = 'scooter_inspection';
    root.position.copy(SCOOTER_ORIGIN);
    scooter.add(root);
    parts.group.position.set(0, 0, 0);
    root.add(parts.group);
    parts.group.visible = true;
    internals = buildScooterInternals();
    root.add(internals.teardown.group, internals.gen3.group);
    root.traverse((o) => {
      if (o.isMesh && o.userData.inspectionKey) pickables.push(o);
    });
    root.visible = false;
    return true;
  }

  function componentInfo(key) {
    if (!key || !active) return null;
    const internal = internals?.[active].parts[key];
    if (internal) return { key, name: internal.userData.name, description: internal.userData.description };
    const exterior = EXTERIOR[key];
    return exterior ? { key, name: exterior[0], description: exterior[1] } : null;
  }

  function getState() {
    const isTeardown = active === 'teardown';
    const current = TEARDOWN_STEPS[step];
    return {
      active: Boolean(active),
      view: active,
      step,
      stepCount: TEARDOWN_STEPS.length,
      explosion,
      title: !active ? '' : isTeardown ? current.title : 'Gen 3 exploded view',
      generation: !active ? '' : isTeardown ? 'Earlier Ola S1' : 'Ola S1 Gen 3',
      description: !active ? '' : isTeardown ? current.text
        : 'The structural battery pack joins the aluminum front and rear frames. Use the slider to separate or assemble the platform.',
      notice: 'Internal components are illustrative.',
      selected: componentInfo(selected),
      canPrevious: isTeardown ? step > 0 : active === 'gen3' && explosion > 0,
      canNext: isTeardown ? step < TEARDOWN_STEPS.length - 1 : active === 'gen3' && explosion < 1,
    };
  }

  function labelKeys() {
    if (active === 'gen3') {
      return explosion > 0.05 ? ['battery', 'cells', 'busbars', 'frontFrame', 'rearFrame', 'motor', 'compute'] : ['seat', 'front', 'floorboard'];
    }
    if (step === 0) return ['seat', 'floorboard', 'front'];
    if (step === 1) return ['seat', 'storage'];
    if (step === 2) return ['storage', 'frame'];
    if (step === 3) return ['floorboard', 'battery', 'connector'];
    if (step === 4) return ['battery', 'controller', 'motor', 'wiring'];
    if (step === 5) return ['connector', 'battery', 'wiring', 'controller'];
    return ['battery', 'motor', 'controller', 'frame', 'wiring'];
  }

  function objectFor(key) {
    return internals?.[active]?.parts[key] || parts?.sections[key] || null;
  }

  function refresh() {
    if (!active) return;
    for (const [name, layout] of Object.entries(internals)) {
      layout.group.visible = name === active;
      for (const object of Object.values(layout.parts)) {
        object.visible = name === 'gen3' ? explosion > 0.001 : step >= object.userData.reveal;
      }
    }
    if (selected) {
      const object = objectFor(selected);
      if (!object || !isVisible(object)) selected = null;
    }
    const keys = labelKeys();
    if (typeof window !== 'undefined' && window.innerWidth < 480 && keys.length > 6) keys.length = 6;
    if (selected && !keys.includes(selected)) {
      if (typeof window !== 'undefined' && window.innerWidth < 480 && keys.length >= 6) keys.pop();
      keys.push(selected);
    }
    for (const label of labels.values()) {
      label.visible = false;
      label.userData.line.visible = false;
    }
    for (const key of keys) {
      const object = objectFor(key);
      if (!object || !isVisible(object)) continue;
      const id = `${internals[active].parts[key] ? active : 'exterior'}:${key}`;
      if (!labels.has(id)) {
        const label = makeLabel(key === 'wiring' && active === 'teardown' ? 'Cables and harness' : componentInfo(key).name);
        if (!label) continue;
        label.userData.componentKey = key;
        label.userData.layout = internals[active].parts[key] ? active : null;
        labels.set(id, label);
        root.add(label, label.userData.line);
      }
      labels.get(id).visible = true;
    }
    updateLabels();
  }

  const projected = new THREE.Vector3();
  const placed = [];
  let labelCamera = null;

  function placeLabelRow(start, end, y, top, area, worldPerPixel, camera) {
    for (let i = start + 1; i < end; i++) {
      const item = placed[i];
      let j = i - 1;
      while (j >= start && placed[j].x > item.x) {
        placed[j + 1] = placed[j];
        j--;
      }
      placed[j + 1] = item;
    }
    const count = end - start;
    const available = area.right - area.left - 12;
    const slot = available / Math.max(1, count);
    for (let i = start; i < end; i++) {
      const item = placed[i];
      const label = item.label;
      const aspect = label.userData.aspect;
      const pixelHeight = Math.min(area.labelHeight, (slot - 6) / aspect);
      const pixelWidth = pixelHeight * aspect;
      const x = area.left + 6 + slot * (i - start + 0.5);
      label.scale.set(pixelWidth * worldPerPixel, pixelHeight * worldPerPixel, 1);

      projected.set(x / area.width * 2 - 1, 1 - y / area.height * 2, item.z).unproject(camera);
      label.position.copy(root.worldToLocal(projected));

      const line = label.userData.line;
      const positions = line.geometry.attributes.position;
      positions.setXYZ(0, item.anchor.x, item.anchor.y, item.anchor.z);
      const edgeY = y + (top ? 1 : -1) * pixelHeight / 2;
      projected.set(x / area.width * 2 - 1, 1 - edgeY / area.height * 2, item.z).unproject(camera);
      root.worldToLocal(projected);
      positions.setXYZ(1, projected.x, projected.y, projected.z);
      positions.needsUpdate = true;
      line.visible = true;
      line.material.color.set(label.userData.componentKey === selected ? 0xfbbf24 : 0xbae6fd);
    }
  }

  function updateLabels(camera = labelCamera) {
    if (!active) return;
    placed.length = 0;
    for (const label of labels.values()) {
      const line = label.userData.line;
      line.visible = false;
      if (!label.visible) continue;
      const key = label.userData.componentKey;
      const object = objectFor(key);
      if (!object) continue;
      anchor.copy(object.position);
      if (key === 'frame' && label.userData.layout) anchor.set(0.48, 0.53, 0);
      if (key === 'wiring' && label.userData.layout) {
        anchor.x -= 0.42;
        anchor.y += 0.65;
        anchor.z += 0.08;
      }
      if (!camera) {
        label.position.copy(anchor);
        label.position.y += 0.12;
        label.scale.set(0.056 * label.userData.aspect, 0.056, 1);
        continue;
      }
      if (!label.userData.placement) {
        label.userData.placement = { label, anchor: new THREE.Vector3(), x: 0, y: 0, z: 0 };
      }
      const item = label.userData.placement;
      item.anchor.copy(anchor);
      placed.push(item);
    }
    if (!camera || !placed.length) return;

    root.updateMatrixWorld(true);
    camera.updateMatrixWorld();
    const area = getInspectionArea();
    const worldPerPixel = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / area.height;
    for (const item of placed) {
      projected.copy(item.anchor);
      root.localToWorld(projected).project(camera);
      item.x = (projected.x * 0.5 + 0.5) * area.width;
      item.y = (-projected.y * 0.5 + 0.5) * area.height;
      item.z = projected.z;
    }
    placed.sort((a, b) => a.y - b.y);
    // Keep labels above and below the scooter so they do not cover its components.
    const count = placed.length;
    const topCount = count === 1 ? 0 : Math.ceil(count / 2);
    const bottomCount = count - topCount;
    const topRows = Math.ceil(topCount / area.columns);
    const bottomRows = Math.ceil(bottomCount / area.columns);

    let start = 0;
    for (let row = 0; row < topRows; row++) {
      const end = start + Math.ceil((topCount - start) / (topRows - row));
      placeLabelRow(start, end, area.top + 4 + area.labelHeight / 2 + row * area.band, true, area, worldPerPixel, camera);
      start = end;
    }
    for (let row = 0; row < bottomRows; row++) {
      const end = start + Math.ceil((count - start) / (bottomRows - row));
      const y = area.bottom - 4 - area.labelHeight / 2 - (bottomRows - 1 - row) * area.band;
      placeLabelRow(start, end, y, false, area, worldPerPixel, camera);
      start = end;
    }
  }

  function notify() {
    refresh();
    onChange?.(getState());
  }

  function update(dt = 0, immediate = false, camera = null) {
    if (!active) return;
    const snap = immediate || reducedMotion();
    const alpha = snap ? 1 : 1 - Math.exp(-Math.max(0, dt) * (active === 'gen3' ? 12 : 6));
    const move = (object, rotation = 0) => {
      object.position.lerp(target, alpha);
      if (object.position.distanceToSquared(target) < 1e-10) object.position.copy(target);
      euler.set(0, 0, rotation);
      targetQuaternion.setFromEuler(euler);
      object.quaternion.slerp(targetQuaternion, alpha);
    };
    for (const [key, object] of Object.entries(parts.sections)) {
      if (active === 'gen3') {
        const offset = GEN3_OFFSETS[key] || [0, 0, 0];
        target.set(offset[0], offset[1], offset[2]).multiplyScalar(explosion);
      } else {
        teardownOffset(key, step, target);
      }
      target.add(object.userData.basePosition);
      const rotation = key === 'seat'
        ? (active === 'gen3' ? -0.12 * explosion : step >= 1 ? -0.28 : 0)
        : 0;
      move(object, rotation);
      const removedAt = TEARDOWN_REMOVAL[key];
      object.visible = !(
        active === 'teardown' &&
        removedAt !== undefined &&
        step > removedAt &&
        (snap || object.position.distanceToSquared(target) < 0.0025 || !object.visible)
      );
    }
    for (const object of Object.values(internals[active].parts)) {
      const data = object.userData;
      if (active === 'gen3') target.copy(data.explode).multiplyScalar(explosion);
      else if (object.name === 'connector' && step >= 5) target.copy(data.teardown);
      else if (object.name === 'storage' && step >= 2) target.copy(data.teardown);
      else if (step >= 6) target.copy(data.teardown);
      else target.set(0, 0, 0);
      target.add(data.basePosition);
      move(object);
      if (active === 'teardown' && object.name === 'storage') {
        object.visible = step >= data.reveal && !(
          step > 2 &&
          (snap || object.position.distanceToSquared(target) < 0.0025 || !object.visible)
        );
      }
    }
    labelCamera = camera;
    updateLabels(camera);
  }

  function resetTransforms() {
    if (!parts) return;
    const objects = [
      ...Object.values(parts.sections),
      ...Object.values(internals.teardown.parts),
      ...Object.values(internals.gen3.parts),
    ];
    for (const object of objects) {
      object.position.copy(object.userData.basePosition);
      object.quaternion.identity();
    }
    for (const object of Object.values(parts.sections)) object.visible = true;
  }

  function open(view = 'teardown', logicView = null) {
    if (view !== 'teardown' && view !== 'gen3') return false;
    if (!logicView || logicView.mode !== 'practice' || logicView.done) return false;
    if (!initialize()) return false;
    if (!active) {
      savedVisibility = parts.originals.map((object) => [object, object.visible]);
      for (const object of parts.originals) object.visible = false;
      resetTransforms();
    }
    active = view;
    step = 0;
    explosion = view === 'gen3' ? 1 : 0;
    selected = null;
    root.visible = true;
    notify();
    update(0, reducedMotion());
    return true;
  }

  function close() {
    if (!active) return;
    active = null;
    labelCamera = null;
    step = 0;
    explosion = 0;
    selected = null;
    root.visible = false;
    resetTransforms();
    for (const [object, visible] of savedVisibility) object.visible = visible;
    savedVisibility = [];
    onChange?.(getState());
  }

  function setStep(value) {
    if (active !== 'teardown') return;
    step = THREE.MathUtils.clamp(Math.round(value), 0, TEARDOWN_STEPS.length - 1);
    selected = null;
    notify();
  }

  function setExplosion(value) {
    if (active !== 'gen3' || !Number.isFinite(Number(value))) return;
    explosion = THREE.MathUtils.clamp(Number(value), 0, 1);
    notify();
  }

  function next() {
    if (active === 'teardown') setStep(step + 1);
    else if (active === 'gen3') setExplosion(Math.round((explosion + 0.25) * 100) / 100);
  }

  function previous() {
    if (active === 'teardown') setStep(step - 1);
    else if (active === 'gen3') setExplosion(Math.round((explosion - 0.25) * 100) / 100);
  }

  function reassemble() {
    if (active === 'teardown') setStep(0);
    else if (active === 'gen3') setExplosion(0);
  }

  function select(key) {
    if (!active) return;
    const object = objectFor(key);
    selected = object && isVisible(object) ? key : null;
    notify();
  }

  function pick(raycaster) {
    if (!active) return null;
    const hits = raycaster.intersectObjects(pickables, false);
    const hit = hits.find((h) => isVisible(h.object));
    return hit ? hit.object.userData.inspectionKey : null;
  }

  return {
    open, close, next, previous, reassemble, setStep, setExplosion, select, pick, update, getState,
    isActive: () => Boolean(active),
    getPickables: () => pickables,
    getRoot: () => root,
  };
}
