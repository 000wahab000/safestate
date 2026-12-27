import * as THREE from 'three';

/**
 * Generates clean power-of-two (512x512) procedural PBR textures
 * without harsh scanline striping.
 */
export function makeWoodBenchTextures(anisotropy = 4) {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  // Butcher-block warm oak strips (8 planks across 512px)
  const plankH = size / 8;
  for (let p = 0; p < 8; p++) {
    const tone = (p % 3) * 10 - 10;
    cCtx.fillStyle = `rgb(${182 + tone}, ${134 + Math.round(tone * 0.7)}, ${86 + Math.round(tone * 0.5)})`;
    cCtx.fillRect(0, p * plankH, size, plankH);

    rCtx.fillStyle = `rgb(${145 + (p % 2) * 18}, ${145 + (p % 2) * 18}, ${145 + (p % 2) * 18})`;
    rCtx.fillRect(0, p * plankH, size, plankH);

    // Subtle wood grain streaks + crisp plank seam
    cCtx.fillStyle = 'rgba(92, 58, 28, 0.12)';
    for (let g = 0; g < 18; g++) {
      const gy = p * plankH + ((g * 19 + p * 7) % (plankH - 4));
      cCtx.fillRect(0, gy, size, 1.5);
    }
    cCtx.fillStyle = 'rgba(65, 40, 18, 0.35)';
    cCtx.fillRect(0, p * plankH, size, 2);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  for (const tex of [map, roughnessMap]) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 1);
    tex.anisotropy = anisotropy;
  }
  return { map, roughnessMap };
}

export function makeEsdMatTexture(anisotropy = 4) {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Deep industrial blue-slate ESD mat
  ctx.fillStyle = '#182438';
  ctx.fillRect(0, 0, w, h);

  // Subtle fine pebble speckle
  ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
  for (let i = 0; i < 4500; i++) {
    ctx.fillRect((i * 97) % w, (i * 53) % h, 2, 2);
  }

  // Safety yellow perimeter border + ESD corner stencil
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, w - 28, h - 28);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(32, 32, w - 64, h - 64);

  ctx.fillStyle = 'rgba(250, 204, 21, 0.72)';
  ctx.font = 'bold 20px ui-monospace, monospace';
  ctx.fillText('HV INSULATED WORK ZONE  |  54V DC', 46, h - 38);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;
  return map;
}

export function makeBrushedMetalMap(anisotropy = 4) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgb(122, 122, 122)';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 400; i++) {
    const v = 105 + ((i * 11) % 36);
    ctx.fillStyle = `rgba(${v},${v},${v},0.45)`;
    ctx.fillRect(0, (i * 13) % size, size, 1);
  }
  const roughnessMap = new THREE.CanvasTexture(canvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = anisotropy;
  return roughnessMap;
}
