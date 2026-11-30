import * as THREE from 'three';

/**
 * High-Resolution Procedural PBR Material & Texture Factory (512x512–1024x1024).
 * Enforces explicit color spaces (SRGBColorSpace for Albedo/UI, NoColorSpace for Normal/Roughness/Alpha).
 */

function seededRand(seedInit: number): () => number {
  let seed = seedInit;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function makeNormalFromHeight(
  heightCanvas: HTMLCanvasElement,
  strength = 2.2,
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sampleH = (x: number, y: number) => {
    const cx = ((x % w) + w) % w;
    const cy = ((y % h) + h) % h;
    return src[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const l = sampleH(x - 1, y);
      const r = sampleH(x + 1, y);
      const t = sampleH(x, y - 1);
      const b = sampleH(x, y + 1);
      const dx = (l - r) * strength;
      const dy = (t - b) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  const tex = new THREE.CanvasTexture(outCanvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface BrushedMetalMaps {
  roughnessMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createBrushedMetalMaps(size = 512): BrushedMetalMaps {
  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const ctx = hCanvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  const rand = seededRand(1337);
  for (let i = 0; i < 1800; i++) {
    const y = rand() * size;
    const x = rand() * size;
    const len = 40 + rand() * 220;
    const shade = Math.floor(96 + rand() * 68);
    ctx.fillStyle = `rgba(${shade},${shade},${shade},0.35)`;
    ctx.fillRect(x, y, len, 1 + rand() * 1.4);
  }

  const roughnessMap = new THREE.CanvasTexture(hCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.colorSpace = THREE.NoColorSpace;

  const normalMap = makeNormalFromHeight(hCanvas, 1.4);

  return {
    roughnessMap,
    normalMap,
    dispose: () => {
      roughnessMap.dispose();
      normalMap.dispose();
    },
  };
}

export interface FullPbrMaps {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

/** Warm planked oak wood albedo, recessed seam + pore normal map, and satin varnish roughness map */
export function createOakWoodMaps(size = 512): FullPbrMaps {
  const aCanvas = document.createElement('canvas');
  aCanvas.width = size;
  aCanvas.height = size;
  const aCtx = aCanvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  const rand = seededRand(2026);
  const planks = 6;
  const plankH = size / planks;

  for (let p = 0; p < planks; p++) {
    const y0 = p * plankH;
    const toneShift = (rand() - 0.5) * 18;
    const baseR = Math.round(142 + toneShift);
    const baseG = Math.round(92 + toneShift * 0.7);
    const baseB = Math.round(52 + toneShift * 0.45);
    aCtx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
    aCtx.fillRect(0, y0, size, plankH);

    hCtx.fillStyle = '#B8B8B8';
    hCtx.fillRect(0, y0, size, plankH);

    const roughBase = Math.round(115 + rand() * 35);
    rCtx.fillStyle = `rgb(${roughBase},${roughBase},${roughBase})`;
    rCtx.fillRect(0, y0, size, plankH);

    // Longitudinal grain fibers & subtle annual rings
    for (let g = 0; g < 160; g++) {
      const gy = y0 + rand() * plankH;
      const dark = rand() > 0.45;
      aCtx.strokeStyle = dark
        ? `rgba(68, 36, 16, ${0.08 + rand() * 0.14})`
        : `rgba(210, 160, 102, ${0.06 + rand() * 0.1})`;
      aCtx.lineWidth = 0.8 + rand() * 1.8;
      aCtx.beginPath();
      aCtx.moveTo(0, gy);
      const wave = (rand() - 0.5) * 8;
      aCtx.bezierCurveTo(size * 0.33, gy + wave, size * 0.66, gy - wave, size, gy);
      aCtx.stroke();

      hCtx.strokeStyle = dark ? 'rgba(120,120,120,0.35)' : 'rgba(205,205,205,0.22)';
      hCtx.lineWidth = 1;
      hCtx.beginPath();
      hCtx.moveTo(0, gy);
      hCtx.bezierCurveTo(size * 0.33, gy + wave, size * 0.66, gy - wave, size, gy);
      hCtx.stroke();
    }

    // Horizontal bevel seam & random vertical butt-joint
    aCtx.fillStyle = 'rgba(34, 18, 8, 0.72)';
    aCtx.fillRect(0, y0, size, 2.5);
    hCtx.fillStyle = '#202020';
    hCtx.fillRect(0, y0, size, 3);
    rCtx.fillStyle = '#E8E8E8';
    rCtx.fillRect(0, y0, size, 3);

    const jointX = Math.floor(((p * 0.37 + 0.21) % 1) * size);
    aCtx.fillRect(jointX, y0, 2.5, plankH);
    hCtx.fillRect(jointX, y0, 3, plankH);
  }

  const map = new THREE.CanvasTexture(aCanvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.colorSpace = THREE.NoColorSpace;

  const normalMap = makeNormalFromHeight(hCanvas, 2.0);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export interface FeatherMaps {
  map: THREE.CanvasTexture;
  alphaMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

/** High-craft procedural avian feather texture: central rachis shaft, angled barbs, wispy silhouette edge */
export function createFeatherMaps(size = 512): FeatherMaps {
  const cAlb = document.createElement('canvas');
  cAlb.width = size;
  cAlb.height = size;
  const ctx = cAlb.getContext('2d')!;

  const cAlpha = document.createElement('canvas');
  cAlpha.width = size;
  cAlpha.height = size;
  const aCtx = cAlpha.getContext('2d')!;

  const cHeight = document.createElement('canvas');
  cHeight.width = size;
  cHeight.height = size;
  const hCtx = cHeight.getContext('2d')!;

  ctx.fillStyle = '#EAE6DC';
  ctx.fillRect(0, 0, size, size);
  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#303030';
  hCtx.fillRect(0, 0, size, size);

  const rand = seededRand(7741);
  const cx = size * 0.44; // Asymmetric primary vane ratio (narrower leading edge, wider trailing edge)

  // Draw dense individual angled feather barbs radiating from central rachis
  const steps = 220;
  for (let i = 0; i < steps; i++) {
    const v = i / steps; // 0 = base calamus, 1 = feather tip
    const y = size * (1 - v);
    const widthEnvelope = Math.sin(Math.pow(v, 0.68) * Math.PI) * (0.94 - v * 0.22);
    const leftSpan = size * 0.34 * widthEnvelope * (0.92 + rand() * 0.08);
    const rightSpan = size * 0.46 * widthEnvelope * (0.90 + rand() * 0.10);

    // Subtle fluffy down near quill base (v < 0.18)
    const barbDensity = v < 0.14 ? 0.55 : 0.96;
    const isNotch = rand() > 0.94 && v > 0.25 && v < 0.85; // Natural micro-split between barbules
    const shade = Math.round(218 + (rand() - 0.5) * 34 - v * 12);

    // Left (leading) vane barb
    if (leftSpan > 4) {
      const tipY = Math.max(2, y - leftSpan * 0.58);
      ctx.strokeStyle = `rgb(${shade},${shade - 2},${shade - 6})`;
      ctx.lineWidth = 2.0 + rand() * 1.4;
      ctx.beginPath();
      ctx.moveTo(cx, y);
      ctx.quadraticCurveTo(cx - leftSpan * 0.55, y - leftSpan * 0.35, cx - leftSpan, tipY);
      ctx.stroke();

      aCtx.strokeStyle = isNotch ? 'rgba(180,180,180,0.45)' : `rgba(255,255,255,${barbDensity})`;
      aCtx.lineWidth = isNotch ? 1.4 : 2.6;
      aCtx.beginPath();
      aCtx.moveTo(cx, y);
      aCtx.quadraticCurveTo(cx - leftSpan * 0.55, y - leftSpan * 0.35, cx - leftSpan, tipY);
      aCtx.stroke();

      hCtx.strokeStyle = `rgb(${155 + (i % 3) * 20},${155 + (i % 3) * 20},${155 + (i % 3) * 20})`;
      hCtx.lineWidth = 2.2;
      hCtx.beginPath();
      hCtx.moveTo(cx, y);
      hCtx.quadraticCurveTo(cx - leftSpan * 0.55, y - leftSpan * 0.35, cx - leftSpan, tipY);
      hCtx.stroke();
    }

    // Right (trailing) vane barb
    if (rightSpan > 4) {
      const tipY = Math.max(2, y - rightSpan * 0.52);
      ctx.strokeStyle = `rgb(${shade - 6},${shade - 8},${shade - 10})`;
      ctx.lineWidth = 2.0 + rand() * 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, y);
      ctx.quadraticCurveTo(cx + rightSpan * 0.55, y - rightSpan * 0.32, cx + rightSpan, tipY);
      ctx.stroke();

      aCtx.strokeStyle = isNotch ? 'rgba(165,165,165,0.4)' : `rgba(255,255,255,${barbDensity})`;
      aCtx.lineWidth = isNotch ? 1.4 : 2.7;
      aCtx.beginPath();
      aCtx.moveTo(cx, y);
      aCtx.quadraticCurveTo(cx + rightSpan * 0.55, y - rightSpan * 0.32, cx + rightSpan, tipY);
      aCtx.stroke();

      hCtx.strokeStyle = `rgb(${145 + (i % 4) * 18},${145 + (i % 4) * 18},${145 + (i % 4) * 18})`;
      hCtx.lineWidth = 2.2;
      hCtx.beginPath();
      hCtx.moveTo(cx, y);
      hCtx.quadraticCurveTo(cx + rightSpan * 0.55, y - rightSpan * 0.32, cx + rightSpan, tipY);
      hCtx.stroke();
    }
  }

  // Central tapered glossy Rachis (quill shaft)
  const rachisGrad = ctx.createLinearGradient(cx - 8, size, cx + 8, 0);
  rachisGrad.addColorStop(0, '#FFFDF7');
  rachisGrad.addColorStop(0.6, '#E2DAC9');
  rachisGrad.addColorStop(1, '#C5BA9E');
  ctx.fillStyle = rachisGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 7, size);
  ctx.lineTo(cx + 7, size);
  ctx.lineTo(cx + 1.5, size * 0.04);
  ctx.lineTo(cx - 1.5, size * 0.04);
  ctx.closePath();
  ctx.fill();

  aCtx.fillStyle = '#FFFFFF';
  aCtx.beginPath();
  aCtx.moveTo(cx - 7, size);
  aCtx.lineTo(cx + 7, size);
  aCtx.lineTo(cx + 2, size * 0.04);
  aCtx.lineTo(cx - 2, size * 0.04);
  aCtx.closePath();
  aCtx.fill();

  hCtx.fillStyle = '#FFFFFF';
  hCtx.beginPath();
  hCtx.moveTo(cx - 6, size);
  hCtx.lineTo(cx + 6, size);
  hCtx.lineTo(cx + 1.5, size * 0.04);
  hCtx.lineTo(cx - 1.5, size * 0.04);
  hCtx.closePath();
  hCtx.fill();

  const map = new THREE.CanvasTexture(cAlb);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const alphaMap = new THREE.CanvasTexture(cAlpha);
  alphaMap.colorSpace = THREE.NoColorSpace;

  const roughnessMap = new THREE.CanvasTexture(cHeight);
  roughnessMap.colorSpace = THREE.NoColorSpace;

  const normalMap = makeNormalFromHeight(cHeight, 2.4);

  return {
    map,
    alphaMap,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      alphaMap.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/** Fractured deep-sea glacial ice & dark volcanic basalt cracks (for S22 underwater icebergs) */
export function createIceBasaltMaps(size = 512): FullPbrMaps {
  const cAlb = document.createElement('canvas');
  cAlb.width = size;
  cAlb.height = size;
  const ctx = cAlb.getContext('2d')!;

  const cH = document.createElement('canvas');
  cH.width = size;
  cH.height = size;
  const hCtx = cH.getContext('2d')!;

  const cR = document.createElement('canvas');
  cR.width = size;
  cR.height = size;
  const rCtx = cR.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#3B6F99');
  grad.addColorStop(0.55, '#1B3B5A');
  grad.addColorStop(1, '#0F1F33');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  hCtx.fillStyle = '#909090';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#5C5C5C';
  rCtx.fillRect(0, 0, size, size);

  const rand = seededRand(9921);
  // Angular crystalline facets and fracture striations
  for (let i = 0; i < 180; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const dx = (rand() - 0.5) * 140;
    const dy = (rand() - 0.5) * 140;
    const bright = rand() > 0.5;
    ctx.strokeStyle = bright ? 'rgba(186, 230, 253, 0.25)' : 'rgba(7, 18, 34, 0.45)';
    ctx.lineWidth = 1 + rand() * 3.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx, y + dy);
    ctx.stroke();

    hCtx.strokeStyle = bright ? 'rgba(220,220,220,0.45)' : 'rgba(30,30,30,0.55)';
    hCtx.lineWidth = 2 + rand() * 3;
    hCtx.beginPath();
    hCtx.moveTo(x, y);
    hCtx.lineTo(x + dx, y + dy);
    hCtx.stroke();

    rCtx.strokeStyle = bright ? 'rgba(40,40,40,0.5)' : 'rgba(180,180,180,0.45)';
    rCtx.lineWidth = 2.5;
    rCtx.beginPath();
    rCtx.moveTo(x, y);
    rCtx.lineTo(x + dx, y + dy);
    rCtx.stroke();
  }

  const map = new THREE.CanvasTexture(cAlb);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(cR);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.colorSpace = THREE.NoColorSpace;

  const normalMap = makeNormalFromHeight(cH, 2.8);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/** Matte architectural lab floor / cleanroom grid tiles with beveled seam normals */
export function createLabFloorMaps(size = 512, baseHex = '#EEF2F7', lineHex = '#CBD5E1'): FullPbrMaps {
  const cAlb = document.createElement('canvas');
  cAlb.width = size;
  cAlb.height = size;
  const ctx = cAlb.getContext('2d')!;

  const cH = document.createElement('canvas');
  cH.width = size;
  cH.height = size;
  const hCtx = cH.getContext('2d')!;

  const cR = document.createElement('canvas');
  cR.width = size;
  cR.height = size;
  const rCtx = cR.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#D8D8D8';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#7A7A7A';
  rCtx.fillRect(0, 0, size, size);

  const rand = seededRand(4419);
  for (let i = 0; i < 600; i++) {
    const shade = Math.round(230 + rand() * 25);
    ctx.fillStyle = `rgba(${shade},${shade},${shade},0.08)`;
    ctx.fillRect(rand() * size, rand() * size, 12 + rand() * 32, 12 + rand() * 32);
  }

  const cells = 4;
  const step = size / cells;
  ctx.strokeStyle = lineHex;
  ctx.lineWidth = 2;
  hCtx.strokeStyle = '#404040';
  hCtx.lineWidth = 3;
  rCtx.strokeStyle = '#C8C8C8';
  rCtx.lineWidth = 3;

  for (let i = 0; i <= cells; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();

    hCtx.beginPath();
    hCtx.moveTo(p, 0);
    hCtx.lineTo(p, size);
    hCtx.moveTo(0, p);
    hCtx.lineTo(size, p);
    hCtx.stroke();

    rCtx.beginPath();
    rCtx.moveTo(p, 0);
    rCtx.lineTo(p, size);
    rCtx.moveTo(0, p);
    rCtx.lineTo(size, p);
    rCtx.stroke();
  }

  // Subtle registration micro-dots at grid corners
  ctx.fillStyle = lineHex;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      ctx.beginPath();
      ctx.arc(x * step + step * 0.5, y * step + step * 0.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const map = new THREE.CanvasTexture(cAlb);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(cR);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.colorSpace = THREE.NoColorSpace;

  const normalMap = makeNormalFromHeight(cH, 1.8);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export function createSoftContactShadowTexture(size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const r = size * 0.5;
  const grad = ctx.createRadialGradient(r, r, r * 0.08, r, r, r);
  grad.addColorStop(0.0, 'rgba(12, 16, 24, 0.55)');
  grad.addColorStop(0.45, 'rgba(12, 16, 24, 0.24)');
  grad.addColorStop(1.0, 'rgba(12, 16, 24, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
