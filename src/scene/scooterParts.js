import * as THREE from 'three';

// Inspection coordinates: origin under the scooter center, front toward -X.
export const SCOOTER_ORIGIN = new THREE.Vector3(-0.12, 0.52, -0.22);

export function splitScooterGeometry(geometry, matrix, classify) {
  if (!geometry?.index || !geometry.attributes?.position) return null;

  const pos = geometry.attributes.position;
  const index = geometry.index;
  const normal = geometry.attributes.normal;
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix);
  const count = pos.count;
  const points = new Float32Array(count * 3);
  const normals = normal ? new Float32Array(count * 3) : null;
  const parent = new Int32Array(count);
  const welded = new Map();
  const v = new THREE.Vector3();

  function find(i) {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  }
  function union(a, b) {
    a = find(a);
    b = find(b);
    if (a !== b) parent[b] = a;
  }

  for (let i = 0; i < count; i++) {
    parent[i] = i;
    v.fromBufferAttribute(pos, i).applyMatrix4(matrix);
    v.toArray(points, i * 3);
    if (normals) {
      v.fromBufferAttribute(normal, i).applyMatrix3(normalMatrix).normalize();
      v.toArray(normals, i * 3);
    }
    const key = `${Math.round(points[i * 3] * 10000)},${Math.round(points[i * 3 + 1] * 10000)},${Math.round(points[i * 3 + 2] * 10000)}`;
    const previous = welded.get(key);
    if (previous === undefined) welded.set(key, i);
    else union(previous, i);
  }

  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    union(a, index.getX(i + 1));
    union(a, index.getX(i + 2));
  }

  const components = new Map();
  for (let i = 0; i < index.count; i += 3) {
    const root = find(index.getX(i));
    let c = components.get(root);
    if (!c) {
      c = { box: new THREE.Box3(), triangles: 0, start: [] };
      components.set(root, c);
    }
    c.triangles++;
    c.start.push(i);
    for (let k = 0; k < 3; k++) {
      c.box.expandByPoint(v.fromArray(points, index.getX(i + k) * 3));
    }
  }

  const buckets = new Map();
  const centroid = new THREE.Vector3();
  for (const c of components.values()) {
    c.center = c.box.getCenter(new THREE.Vector3());
    c.size = c.box.getSize(new THREE.Vector3());
    for (const i of c.start) {
      centroid.set(0, 0, 0);
      for (let k = 0; k < 3; k++) {
        const vi = index.getX(i + k) * 3;
        centroid.x += points[vi] / 3;
        centroid.y += points[vi + 1] / 3;
        centroid.z += points[vi + 2] / 3;
      }
      const key = classify(c, centroid);
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { indices: [], remap: new Map(), vertices: [], box: new THREE.Box3() };
        buckets.set(key, bucket);
      }
      for (let k = 0; k < 3; k++) {
        const vi = index.getX(i + k);
        let mapped = bucket.remap.get(vi);
        if (mapped === undefined) {
          mapped = bucket.vertices.length;
          bucket.remap.set(vi, mapped);
          bucket.vertices.push(vi);
          bucket.box.expandByPoint(v.fromArray(points, vi * 3));
        }
        bucket.indices.push(mapped);
      }
    }
  }

  const result = new Map();
  for (const [key, bucket] of buckets) {
    const center = bucket.box.getCenter(new THREE.Vector3());
    const out = new THREE.BufferGeometry();
    const n = bucket.vertices.length;
    const p = new Float32Array(n * 3);
    const nn = normals ? new Float32Array(n * 3) : null;
    for (let j = 0; j < n; j++) {
      const vi = bucket.vertices[j];
      p[j * 3] = points[vi * 3] - center.x;
      p[j * 3 + 1] = points[vi * 3 + 1] - center.y;
      p[j * 3 + 2] = points[vi * 3 + 2] - center.z;
      if (nn) {
        nn[j * 3] = normals[vi * 3];
        nn[j * 3 + 1] = normals[vi * 3 + 1];
        nn[j * 3 + 2] = normals[vi * 3 + 2];
      }
    }
    out.setAttribute('position', new THREE.BufferAttribute(p, 3));
    if (nn) out.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
    for (const [name, attr] of Object.entries(geometry.attributes)) {
      if (name === 'position' || name === 'normal') continue;
      const Type = attr.array.constructor;
      const arr = new Type(n * attr.itemSize);
      for (let j = 0; j < n; j++) {
        const vi = bucket.vertices[j];
        for (let c = 0; c < attr.itemSize; c++) {
          arr[j * attr.itemSize + c] = attr.array[attr.isInterleavedBufferAttribute ? vi * attr.data.stride + attr.offset + c : vi * attr.itemSize + c];
        }
      }
      out.setAttribute(name, new THREE.BufferAttribute(arr, attr.itemSize, attr.normalized));
    }
    out.setIndex(bucket.indices);
    out.computeBoundingBox();
    out.computeBoundingSphere();
    result.set(key, { geometry: out, center });
  }
  return result;
}

function bodyRegion({ x, y, z }) {
  const side = z >= 0 ? 'rearLeft' : 'rearRight';
  const frontBoundary = -0.46 + Math.max(0, y - 0.34) * 0.42;
  if (x < frontBoundary) return 'front';
  const rearBoundary = y <= 0.34 ? 0.02 : Math.max(-0.10, 0.02 - (y - 0.34) * 1.2);
  if (x < rearBoundary) return 'floorboard';
  return side;
}

export function classifyScooterPart(c, p) {
  const { min, max } = c.box;
  const { x, y, z } = c.center;
  const size = c.size;

  // Wheels, including rims and brake discs.
  if (min.y < 0.36 && max.y < 0.43 && size.z < 0.14) {
    if (x < -0.55 && Math.abs(x + 0.725) < 0.12 && (min.y < 0.11 || (size.x > 0.18 && size.y > 0.18 && y < 0.23))) {
      return 'frontWheel';
    }
    if (x > 0.48 && Math.abs(x - 0.645) < 0.12 && (min.y < 0.11 || (size.x > 0.18 && size.y > 0.18 && y < 0.23))) {
      return 'rearWheel';
    }
  }

  if (min.y > 0.92) return 'handlebars';

  // The downloaded seat is a single component; the grab rail moves with it.
  if (min.y > 0.55 && max.y < 0.90 && min.x > -0.12 && max.x < 0.80) {
    return 'seat';
  }

  // Main painted shell and the lower floor cover span several sections.
  if ((size.x > 1.2 && size.y > 0.5) || (min.x < -0.6 && max.x > 0 && max.y < 0.6)) {
    return bodyRegion(p);
  }
  if (min.x < -0.45 && max.x > 0 && min.y > 0.24 && max.y < 0.52) {
    return bodyRegion(p);
  }

  // Front suspension remains with the wheels.
  if (x < -0.55 && max.y < 0.48 && Math.abs(z) < 0.12 && size.z < 0.2) return 'body';

  // Decorative trim on the rear side panel.
  if (min.y > 0.29 && max.y < 0.50 && min.x > 0.25 && max.x < 0.85 && min.z > 0.07 && size.x > 0.12) return 'rearLeft';

  // Rear drive cover and swingarm.
  if (x > 0.30 && max.y < 0.38 && z > 0.04 && min.z > 0.04) return 'body';

  if (x < -0.34) return 'front';
  if (x < 0.02 && y < 0.52) return 'floorboard';
  if (x >= -0.1) return z >= 0 ? 'rearLeft' : 'rearRight';
  return 'body';
}

function relativeMatrix(object, root) {
  const matrix = new THREE.Matrix4();
  let current = object;
  while (current && current !== root) {
    current.updateMatrix();
    matrix.premultiply(current.matrix);
    current = current.parent;
  }
  return matrix;
}

export function createScooterParts(scooter) {
  const meshes = [];
  scooter.traverse((child) => {
    if (child.isMesh) meshes.push(child);
  });
  if (!meshes.length || meshes.some((m) => !m.geometry?.index || !m.geometry.attributes?.position)) {
    return null;
  }

  const group = new THREE.Group();
  group.name = 'scooter_inspection_parts';
  group.position.copy(SCOOTER_ORIGIN);
  const toInspection = new THREE.Matrix4().makeTranslation(-SCOOTER_ORIGIN.x, -SCOOTER_ORIGIN.y, -SCOOTER_ORIGIN.z);
  const sections = {};

  for (const mesh of meshes) {
    const matrix = toInspection.clone().multiply(relativeMatrix(mesh, scooter));
    const split = splitScooterGeometry(mesh.geometry, matrix, classifyScooterPart);
    if (!split) return null;
    for (const [key, part] of split) {
      let pivot = sections[key];
      const sectionMesh = new THREE.Mesh(part.geometry, mesh.material);
      sectionMesh.castShadow = mesh.castShadow;
      sectionMesh.receiveShadow = mesh.receiveShadow;
      sectionMesh.userData.inspectionKey = key;
      if (!pivot) {
        pivot = new THREE.Group();
        pivot.name = `inspection_${key}`;
        pivot.position.copy(part.center);
        pivot.userData.basePosition = part.center.clone();
        group.add(pivot);
        sections[key] = pivot;
      } else {
        sectionMesh.position.copy(part.center).sub(pivot.position);
      }
      pivot.add(sectionMesh);
    }
  }
  group.visible = false;
  scooter.add(group);
  return { group, sections, originals: meshes };
}
