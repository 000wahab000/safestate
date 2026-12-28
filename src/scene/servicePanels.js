import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const SCREW_SPECS = [
  {
    id: 'bat_1',
    panel: 'battery',
    label: 'Floorboard M6 Bolt (Front)',
    pos: [-0.34, 0.374, 0.17],
    axis: [0, 1, 0],
    trayPos: [-0.21, 0.79, 0.64],
  },
  {
    id: 'bat_2',
    panel: 'battery',
    label: 'Floorboard M6 Bolt (Rear)',
    pos: [0.00, 0.374, 0.17],
    axis: [0, 1, 0],
    trayPos: [-0.17, 0.79, 0.64],
  },
  {
    id: 'mcu_1',
    panel: 'mcu',
    label: 'MCU Hatch M6 Bolt (Front)',
    pos: [0.15, 0.455, 0.306],
    axis: [0, 0, 1],
    trayPos: [-0.21, 0.79, 0.72],
  },
  {
    id: 'mcu_2',
    panel: 'mcu',
    label: 'MCU Hatch M6 Bolt (Rear)',
    pos: [0.37, 0.36, 0.306],
    axis: [0, 0, 1],
    trayPos: [-0.17, 0.79, 0.72],
  },
];

function buildTorxScrew(steelMat, darkMat) {
  const group = new THREE.Group();

  const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.018, 0.005, 16), steelMat);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.013, 0.011, 14), steelMat);
  head.position.y = 0.007;

  const slotA = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.003, 0.003), darkMat);
  slotA.position.y = 0.0125;
  const slotB = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.003, 0.014), darkMat);
  slotB.position.y = 0.0125;

  const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.028, 12), steelMat);
  shank.position.y = -0.015;

  // Visible thread collars so backing rotation reads cleanly up close
  for (let i = 0; i < 4; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0065, 0.0014, 6, 12), darkMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.006 - i * 0.0055;
    group.add(ring);
  }

  group.add(flange, head, slotA, slotB, shank);
  return { group, pickables: [flange, head, shank] };
}

/**
 * Builds recessed battery/MCU bays, removable service covers, magnetic screw tray,
 * and interactive M6 screws that spin out along their thread axis when unbolted.
 */
export function buildServicePanels({
  worldGroup,
  interactiveMeshes,
  deckY,
  baseZ,
  alloyMat,
  darkTrimMat,
}) {
  const bayMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.82, metalness: 0.12 });
  const coverPlasticMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.6,
    metalness: 0.15,
    transparent: false,
    opacity: 1,
  });
  const coverPaintMat = new THREE.MeshStandardMaterial({
    color: '#9fb8d4',
    roughness: 0.28,
    metalness: 0.3,
    transparent: false,
    opacity: 1,
  });
  const stripeMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.45 });
  const brassInsertMat = new THREE.MeshStandardMaterial({ color: '#d97706', metalness: 0.85, roughness: 0.28 });

  // Magnetic screw tray next to LOTO lock on ESD diagnostic cart
  const magTray = new THREE.Mesh(
    new RoundedBoxGeometry(0.11, 0.018, 0.15, 2, 0.005),
    new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.45, metalness: 0.2 })
  );
  magTray.position.set(-0.19, 0.781, 0.68);
  magTray.castShadow = true;
  worldGroup.add(magTray);

  // Recessed interior enclosures + brass threaded inserts
  const batCavity = new THREE.Mesh(new RoundedBoxGeometry(0.39, 0.09, 0.25, 2, 0.008), bayMat);
  batCavity.position.set(-0.18, deckY + 0.295, baseZ + 0.03);
  const mcuCavity = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.145, 0.05, 2, 0.008), bayMat);
  mcuCavity.position.set(0.26, deckY + 0.405, baseZ + 0.185);
  worldGroup.add(batCavity, mcuCavity);

  for (const s of SCREW_SPECS) {
    const insert = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.008, 12), brassInsertMat);
    insert.position.set(s.pos[0], deckY + s.pos[1] - 0.006, baseZ + s.pos[2] - (s.axis[2] ? 0.006 : 0));
    if (s.axis[2] === 1) insert.rotation.x = Math.PI / 2;
    worldGroup.add(insert);
  }

  // 1. Floorboard Battery Spine Cover (encloses banana pack + HV connector flush)
  const batCoverGroup = new THREE.Group();
  const batClosedPos = new THREE.Vector3(-0.18, deckY + 0.358, baseZ + 0.065);
  const batOpenPos = new THREE.Vector3(-0.18, deckY + 0.02, baseZ - 0.44);
  const batCoverSlab = new THREE.Mesh(new RoundedBoxGeometry(0.43, 0.024, 0.31, 2, 0.007), coverPlasticMat);
  batCoverSlab.castShadow = true;
  const batSideSkirt = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.068, 0.02, 2, 0.005), coverPlasticMat);
  batSideSkirt.position.set(0.06, -0.028, 0.145);
  const batStripe = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.004, 0.032), stripeMat);
  batStripe.position.set(-0.04, 0.013, -0.02);
  batCoverGroup.add(batCoverSlab, batSideSkirt, batStripe);
  batCoverGroup.position.copy(batClosedPos);
  worldGroup.add(batCoverGroup);

  // 2. Right Rear MCU Service Hatch (clears protruding brass busbar terminals)
  const mcuCoverGroup = new THREE.Group();
  const mcuClosedPos = new THREE.Vector3(0.26, deckY + 0.405, baseZ + 0.295);
  const mcuOpenPos = new THREE.Vector3(0.32, deckY + 0.02, baseZ + 0.44);
  const mcuCoverPlate = new THREE.Mesh(new RoundedBoxGeometry(0.29, 0.17, 0.026, 3, 0.008), coverPaintMat);
  mcuCoverPlate.castShadow = true;
  const mcuWrap = new THREE.Mesh(new RoundedBoxGeometry(0.29, 0.165, 0.055, 2, 0.006), coverPaintMat);
  mcuWrap.position.set(0, 0, -0.028);
  const mcuTrim = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.022, 0.008), darkTrimMat);
  mcuTrim.position.set(0, -0.042, 0.012);
  mcuCoverGroup.add(mcuCoverPlate, mcuWrap, mcuTrim);
  mcuCoverGroup.position.copy(mcuClosedPos);
  worldGroup.add(mcuCoverGroup);

  for (const m of [batCoverSlab, batSideSkirt, batStripe]) {
    m.userData.objectKey = 'cover:battery';
    interactiveMeshes.push(m);
  }
  for (const m of [mcuCoverPlate, mcuWrap, mcuTrim]) {
    m.userData.objectKey = 'cover:mcu';
    interactiveMeshes.push(m);
  }

  const panels = {
    battery: {
      group: batCoverGroup,
      closedPos: batClosedPos,
      openPos: batOpenPos,
      closedRotX: 0,
      openRotX: 0,
      openAnim: 0,
      isOpen: false,
    },
    mcu: {
      group: mcuCoverGroup,
      closedPos: mcuClosedPos,
      openPos: mcuOpenPos,
      closedRotX: 0,
      openRotX: -Math.PI / 2,
      openAnim: 0,
      isOpen: false,
    },
  };

  // Build interactive threaded screws
  const screws = {};
  for (const spec of SCREW_SPECS) {
    const { group, pickables } = buildTorxScrew(alloyMat, darkTrimMat);
    const closedPos = new THREE.Vector3(spec.pos[0], deckY + spec.pos[1], baseZ + spec.pos[2]);
    const axis = new THREE.Vector3(...spec.axis).normalize();
    const baseQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
    const trayPos = new THREE.Vector3(...spec.trayPos);

    group.position.copy(closedPos);
    group.quaternion.copy(baseQuat);
    worldGroup.add(group);

    const key = `screw:${spec.id}`;
    for (const m of pickables) {
      m.userData.objectKey = key;
      interactiveMeshes.push(m);
    }

    screws[key] = {
      key,
      id: spec.id,
      panel: spec.panel,
      label: spec.label,
      group,
      closedPos,
      axis,
      baseQuat,
      trayPos,
      removed: false,
      anim: 0, // 0=seated, 0..1 backing out, 1=in magnetic tray
    };
  }

  function remainingFor(panelKey) {
    return Object.values(screws).filter((s) => s.panel === panelKey && !s.removed);
  }

  function refreshPanelState(panelKey) {
    if (remainingFor(panelKey).length === 0) {
      panels[panelKey].isOpen = true;
    }
  }

  function unscrew(screwKey) {
    const s = screws[screwKey];
    if (!s || s.removed) return null;
    s.removed = true;
    s.anim = 0.001;
    refreshPanelState(s.panel);
    return {
      panelKey: s.panel,
      panelOpened: panels[s.panel].isOpen,
      remaining: remainingFor(s.panel).length,
      worldPos: s.closedPos.clone(),
      axis: s.axis.clone(),
    };
  }

  function forceOpen(panelKey) {
    const p = panels[panelKey];
    if (!p) return;
    for (const s of Object.values(screws)) {
      if (s.panel === panelKey && !s.removed) {
        s.removed = true;
        s.anim = 1;
        s.group.position.copy(s.trayPos);
        s.group.rotation.set(Math.PI / 2, 0, 0);
      }
    }
    p.isOpen = true;
  }

  function reset() {
    for (const s of Object.values(screws)) {
      s.removed = false;
      s.anim = 0;
      s.group.position.copy(s.closedPos);
      s.group.quaternion.copy(s.baseQuat);
    }
    for (const p of Object.values(panels)) {
      p.isOpen = false;
      p.openAnim = 0;
      p.group.position.copy(p.closedPos);
      p.group.rotation.x = p.closedRotX;
    }
  }

  function setBlueprint(enabled) {
    for (const mat of [coverPlasticMat, coverPaintMat]) {
      mat.transparent = enabled;
      mat.opacity = enabled ? 0.28 : 1;
      mat.needsUpdate = true;
    }
  }

  function getDisplayInfo(key) {
    if (screws[key]) {
      const s = screws[key];
      const rem = remainingFor(s.panel).length;
      return {
        title: s.label,
        hint: s.removed
          ? 'Bolt removed to magnetic tray'
          : `Click to unscrew M6 bolt (${rem} remaining on cover)`,
      };
    }
    if (key === 'cover:battery' || key === 'cover:mcu') {
      const panelKey = key.split(':')[1];
      const rem = remainingFor(panelKey).length;
      const title = panelKey === 'battery' ? 'Floorboard 54V Cover' : 'MCU Service Hatch';
      return {
        title,
        hint: rem > 0 ? `Bolted shut — unscrew ${rem} M6 bolt${rem > 1 ? 's' : ''} first` : 'Service cover removed',
      };
    }
    return null;
  }

  function getScrewAnchor(screwKey) {
    const s = screws[screwKey];
    return s ? (s.removed ? s.trayPos : s.closedPos) : null;
  }

  function getBlockingScrewKey(panelKey) {
    const rem = remainingFor(panelKey);
    return rem.length ? rem[0].key : null;
  }

  function update(dt) {
    for (const s of Object.values(screws)) {
      if (!s.removed) continue;
      if (s.anim < 1) {
        s.anim = Math.min(1, s.anim + dt * 1.45);
        if (s.anim < 0.7) {
          const u = s.anim / 0.7;
          s.group.position.copy(s.closedPos).addScaledVector(s.axis, u * 0.06);
          const spinQ = new THREE.Quaternion().setFromAxisAngle(s.axis, u * Math.PI * 6);
          s.group.quaternion.copy(spinQ).multiply(s.baseQuat);
        } else {
          const u = (s.anim - 0.7) / 0.3;
          const liftPos = s.closedPos.clone().addScaledVector(s.axis, 0.06);
          s.group.position.lerpVectors(liftPos, s.trayPos, u);
          s.group.rotation.set(u * (Math.PI / 2), 0, 0);
        }
      }
    }

    for (const p of Object.values(panels)) {
      const target = p.isOpen ? 1 : 0;
      p.openAnim += (target - p.openAnim) * Math.min(1, dt * 8);
      if (p.openAnim > 0.001) {
        const arcY = Math.sin(p.openAnim * Math.PI) * 0.14;
        p.group.position.lerpVectors(p.closedPos, p.openPos, p.openAnim);
        p.group.position.y += arcY;
        p.group.rotation.x = THREE.MathUtils.lerp(p.closedRotX, p.openRotX, p.openAnim);
      } else {
        p.group.position.copy(p.closedPos);
        p.group.rotation.x = p.closedRotX;
      }
    }
  }

  return {
    unscrew,
    forceOpen,
    reset,
    setBlueprint,
    isOpen: (panelKey) => Boolean(panels[panelKey]?.isOpen),
    remainingCount: (panelKey) => remainingFor(panelKey).length,
    getBlockingScrewKey,
    getScrewAnchor,
    getDisplayInfo,
    update,
  };
}
