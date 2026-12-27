import * as THREE from 'three';

/**
 * Generates power-of-two (512x512) brushed/textured roughness and metalness maps
 * so MeshStandardMaterial surfaces catch environment lighting realistically.
 */
export function makeSurfaceMaps(anisotropy = 4, { mode = 'brushed' } = {}) {
  const size = 512;
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = size;
  metalCanvas.height = size;
  const mCtx = metalCanvas.getContext('2d');

  if (mode === 'rubber') {
    rCtx.fillStyle = 'rgb(218, 218, 218)';
    rCtx.fillRect(0, 0, size, size);
    mCtx.fillStyle = 'rgb(12, 12, 12)';
    mCtx.fillRect(0, 0, size, size);
    for (let i = 0; i < 6500; i++) {
      const x = (i * 73) % size;
      const y = (i * 137) % size;
      const v = 190 + ((i * 29) % 55);
      rCtx.fillStyle = `rgb(${v},${v},${v})`;
      rCtx.fillRect(x, y, 2, 2);
    }
  } else {
    rCtx.fillStyle = 'rgb(108, 108, 108)';
    rCtx.fillRect(0, 0, size, size);
    mCtx.fillStyle = 'rgb(215, 215, 215)';
    mCtx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 2) {
      const v = 86 + ((y * 17) % 44);
      rCtx.fillStyle = `rgb(${v},${v},${v})`;
      rCtx.fillRect(0, y, size, 1);
      const mv = 195 + ((y * 13) % 45);
      mCtx.fillStyle = `rgb(${mv},${mv},${mv})`;
      mCtx.fillRect(0, y, size, 1);
    }
  }

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  const metalnessMap = new THREE.CanvasTexture(metalCanvas);
  for (const tex of [roughnessMap, metalnessMap]) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.anisotropy = anisotropy;
  }
  return { roughnessMap, metalnessMap };
}
